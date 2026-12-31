import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/prisma';
import { isResendConfigured } from '../../config/env';
import { asyncHandler, AppError } from '../../middleware/errorHandler';
import { requireAuth, requireRole } from '../../middleware/auth';
import { validate } from '../../middleware/validate';
import {
  generateOpaqueToken,
  generateTemporaryPassword,
  hashPassword,
  hashToken,
} from '../../utils/crypto';
import { sendAdmissionWelcomeEmail } from '../../utils/email';
import { writeAuditLog } from '../../utils/audit';

const router = Router();
router.use(requireAuth, requireRole('ADMIN'));

// GET /api/admissions
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const status = req.query.status as string | undefined;
    const search = (req.query.search as string | undefined)?.trim();

    const applications = await prisma.admissionApplication.findMany({
      where: {
        ...(status && ['PENDING', 'APPROVED', 'REJECTED'].includes(status)
          ? { status: status as 'PENDING' | 'APPROVED' | 'REJECTED' }
          : {}),
        ...(search
          ? {
              OR: [
                { studentName: { contains: search } },
                { guardianName: { contains: search } },
                { guardianPhone: { contains: search } },
              ],
            }
          : {}),
      },
      include: {
        desiredClass: { select: { id: true, name: true, banglaName: true } },
        academicYear: { select: { id: true, name: true } },
        reviewedBy: { select: { name: true } },
      },
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
    });

    res.json({ success: true, applications });
  })
);

// POST /api/admissions/:id/approve
router.post(
  '/:id/approve',
  validate({
    body: z.object({
      sectionId: z.string().min(1, 'শাখা নির্বাচন করুন'),
      createFirstMonthInvoice: z.boolean().default(true),
      billingMonth: z.string().regex(/^\d{4}-\d{2}$/).optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const applicationId = String(req.params.id);
    const { sectionId, createFirstMonthInvoice, billingMonth } = req.body as {
      sectionId: string;
      createFirstMonthInvoice: boolean;
      billingMonth?: string;
    };

    const tempPassword = generateTemporaryPassword();
    const passwordHash = await hashPassword(tempPassword);
    const verifyRawToken = generateOpaqueToken(32);
    const currentMonth = billingMonth || new Date().toISOString().slice(0, 7);

    const outcome = await prisma.$transaction(async (tx) => {
      const app = await tx.admissionApplication.findUnique({
        where: { id: applicationId },
        include: {
          desiredClass: true,
          academicYear: true,
        },
      });
      if (!app) throw new AppError('ভর্তি আবেদনটি পাওয়া যায়নি।', 404, 'NOT_FOUND');
      if (app.status !== 'PENDING') {
        throw new AppError('এই আবেদনটি ইতিমধ্যেই প্রক্রিয়াকরণ করা হয়েছে।', 400, 'ALREADY_PROCESSED');
      }

      const section = await tx.section.findFirst({
        where: { id: sectionId, classId: app.desiredClassId },
      });
      if (!section) {
        throw new AppError('নির্বাচিত শাখাটি এই শ্রেণির অন্তর্গত নয়।', 400, 'INVALID_SECTION');
      }

      // Generate unique student ID (e.g. STU-2026-0001)
      const yearNum = app.academicYear.name.replace(/\D/g, '').slice(0, 4) || String(new Date().getFullYear());
      const existingCount = await tx.student.count();
      const studentCode = `STU-${yearNum}-${String(existingCount + 1).padStart(4, '0')}`;

      // Roll number = max roll in this year/class/section + 1
      const lastRoll = await tx.enrollment.aggregate({
        where: {
          academicYearId: app.academicYearId,
          classId: app.desiredClassId,
          sectionId: section.id,
        },
        _max: { rollNumber: true },
      });
      const rollNumber = (lastRoll._max.rollNumber ?? 0) + 1;

      // Ensure email uniqueness if guardian email is already in use
      let accountEmail: string | null = app.guardianEmail?.toLowerCase() ?? null;
      if (accountEmail) {
        const emailTaken = await tx.user.findUnique({ where: { email: accountEmail } });
        if (emailTaken) {
          accountEmail = null; // Still allow student account creation using unique studentCode username
        }
      }

      // 1. Create User
      const user = await tx.user.create({
        data: {
          username: studentCode,
          email: accountEmail,
          passwordHash,
          name: app.studentName,
          role: 'STUDENT',
          status: 'ACTIVE',
          mustChangePassword: true,
        },
      });

      // 2. Create Student profile
      const student = await tx.student.create({
        data: {
          userId: user.id,
          studentCode,
          fullName: app.studentName,
          banglaName: app.banglaName,
          dateOfBirth: app.dateOfBirth,
          gender: app.gender,
          guardianName: app.guardianName,
          guardianPhone: app.guardianPhone,
          guardianEmail: app.guardianEmail,
          address: app.address,
          previousSchool: app.previousSchool,
          photoUrl: app.photoUrl,
          status: 'ACTIVE',
        },
      });

      // 3. Create Enrollment
      const enrollment = await tx.enrollment.create({
        data: {
          studentId: student.id,
          academicYearId: app.academicYearId,
          classId: app.desiredClassId,
          sectionId: section.id,
          rollNumber,
          status: 'ACTIVE',
        },
      });

      // 4. Create email verification token if email exists
      if (accountEmail) {
        await tx.emailVerificationToken.create({
          data: {
            userId: user.id,
            email: accountEmail,
            tokenHash: hashToken(verifyRawToken),
            expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
          },
        });
      }

      // 5. Generate Admission Fee Invoice & Optional First Monthly Invoice
      const feeStructures = await tx.feeStructure.findMany({
        where: {
          academicYearId: app.academicYearId,
          classId: app.desiredClassId,
          isActive: true,
        },
        include: { feeType: true },
      });

      const createdInvoices: string[] = [];
      const admissionFee = feeStructures.find((fs) => fs.feeType.code === 'ADMISSION_FEE');
      if (admissionFee) {
        const invNo = `INV-${yearNum}-ADM-${studentCode.slice(-4)}`;
        const inv = await tx.invoice.create({
          data: {
            invoiceNumber: invNo,
            studentId: student.id,
            academicYearId: app.academicYearId,
            feeTypeId: admissionFee.feeTypeId,
            billingPeriod: 'ADMISSION',
            title: `ভর্তি ফি (${app.desiredClass.banglaName || app.desiredClass.name})`,
            totalAmount: admissionFee.amount,
            paidAmount: 0,
            status: 'UNPAID',
            dueDate: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
            items: {
              create: {
                feeTypeId: admissionFee.feeTypeId,
                description: admissionFee.feeType.banglaName || admissionFee.feeType.name,
                amount: admissionFee.amount,
              },
            },
          },
        });
        createdInvoices.push(inv.invoiceNumber);
      }

      if (createFirstMonthInvoice) {
        const monthlyFee = feeStructures.find((fs) => fs.feeType.code === 'MONTHLY_TUITION');
        if (monthlyFee) {
          const invNo = `INV-${currentMonth.replace('-', '')}-TUI-${studentCode.slice(-4)}`;
          const [yStr, mStr] = currentMonth.split('-');
          const dueDate = new Date(Number(yStr), Number(mStr) - 1, monthlyFee.dueDayOfMonth);
          const inv = await tx.invoice.create({
            data: {
              invoiceNumber: invNo,
              studentId: student.id,
              academicYearId: app.academicYearId,
              feeTypeId: monthlyFee.feeTypeId,
              billingPeriod: currentMonth,
              title: `মাসিক বেতন (${currentMonth})`,
              totalAmount: monthlyFee.amount,
              paidAmount: 0,
              status: 'UNPAID',
              dueDate,
              items: {
                create: {
                  feeTypeId: monthlyFee.feeTypeId,
                  description: `${monthlyFee.feeType.banglaName || monthlyFee.feeType.name} — ${currentMonth}`,
                  amount: monthlyFee.amount,
                },
              },
            },
          });
          createdInvoices.push(inv.invoiceNumber);
        }
      }

      // 6. Mark application approved
      await tx.admissionApplication.update({
        where: { id: app.id },
        data: {
          status: 'APPROVED',
          reviewedById: req.user!.id,
          reviewedAt: new Date(),
        },
      });

      // 7. Audit log
      await writeAuditLog(
        {
          actorId: req.user!.id,
          actorName: req.user!.name,
          action: 'ADMISSION_APPROVED',
          entityType: 'ADMISSION_APPLICATION',
          entityId: app.id,
          summary: `${app.studentName} এর ভর্তি অনুমোদিত। আইডি: ${studentCode}, রোল: ${rollNumber}।`,
          ipAddress: req.ip,
        },
        tx
      );

      return { app, student, enrollment, accountEmail, createdInvoices };
    });

    // Send welcome email outside transaction if configured and email exists
    let emailStatus: string = 'NO_EMAIL';
    if (outcome.accountEmail) {
      if (isResendConfigured()) {
        const settings = await prisma.schoolSetting.findUnique({ where: { id: 'default' } });
        const sent = await sendAdmissionWelcomeEmail({
          to: outcome.accountEmail,
          studentName: outcome.student.fullName,
          studentCode: outcome.student.studentCode,
          tempPassword,
          schoolName: settings?.banglaName || settings?.schoolName,
          verificationToken: verifyRawToken,
        });
        emailStatus = sent.sent ? 'SENT' : 'FAILED';
      } else {
        emailStatus = 'RESEND_NOT_CONFIGURED';
      }
    }

    res.json({
      success: true,
      message: 'ভর্তি আবেদন অনুমোদিত হয়েছে এবং শিক্ষার্থী অ্যাকাউন্ট তৈরি হয়েছে।',
      student: {
        id: outcome.student.id,
        studentCode: outcome.student.studentCode,
        fullName: outcome.student.fullName,
        rollNumber: outcome.enrollment.rollNumber,
      },
      // Shown ONCE to admin so they can share it if email is unavailable
      temporaryPassword: tempPassword,
      createdInvoices: outcome.createdInvoices,
      emailStatus,
    });
  })
);

// POST /api/admissions/:id/reject
router.post(
  '/:id/reject',
  validate({
    body: z.object({
      reason: z.string().trim().min(3, 'বাতিলের কারণ উল্লেখ করুন').max(500),
    }),
  }),
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const { reason } = req.body as { reason: string };

    const app = await prisma.admissionApplication.findUnique({ where: { id } });
    if (!app) throw new AppError('আবেদনটি পাওয়া যায়নি।', 404, 'NOT_FOUND');
    if (app.status !== 'PENDING') {
      throw new AppError('এই আবেদনটি ইতিমধ্যেই প্রক্রিয়াকরণ করা হয়েছে।', 400, 'ALREADY_PROCESSED');
    }

    await prisma.$transaction([
      prisma.admissionApplication.update({
        where: { id },
        data: {
          status: 'REJECTED',
          rejectReason: reason,
          reviewedById: req.user!.id,
          reviewedAt: new Date(),
        },
      }),
      prisma.auditLog.create({
        data: {
          actorId: req.user!.id,
          actorName: req.user!.name,
          action: 'ADMISSION_REJECTED',
          entityType: 'ADMISSION_APPLICATION',
          entityId: id,
          summary: `${app.studentName} এর ভর্তি আবেদন বাতিল করা হয়েছে।`,
          metadata: { reason },
          ipAddress: req.ip,
        },
      }),
    ]);

    res.json({ success: true, message: 'ভর্তি আবেদনটি বাতিল করা হয়েছে।' });
  })
);

export default router;
