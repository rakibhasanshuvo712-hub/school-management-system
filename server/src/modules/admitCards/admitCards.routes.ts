import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/prisma';
import { asyncHandler, AppError } from '../../middleware/errorHandler';
import { requireAuth, requireRole } from '../../middleware/auth';
import { validate } from '../../middleware/validate';
import { generateVerificationCode } from '../../utils/crypto';
import { calculateDue } from '../../utils/money';
import { writeAuditLog } from '../../utils/audit';
import { streamAdmitCardPdf } from '../../utils/pdf';

const router = Router();
router.use(requireAuth);

async function getStudentTotalDue(studentId: string): Promise<number> {
  const invoices = await prisma.invoice.findMany({
    where: { studentId, status: { in: ['UNPAID', 'PARTIALLY_PAID', 'OVERDUE'] } },
  });
  return Number(
    invoices.reduce((sum, inv) => sum + calculateDue(inv.totalAmount, inv.paidAmount), 0).toFixed(2)
  );
}

// GET /api/admit-cards/settings (ADMIN)
router.get(
  '/settings',
  requireRole('ADMIN'),
  asyncHandler(async (_req, res) => {
    const settings = await prisma.admitCardSetting.findMany({
      include: {
        exam: { select: { id: true, name: true, banglaName: true } },
        academicYear: { select: { id: true, name: true } },
        schoolClass: { select: { id: true, name: true, banglaName: true } },
        section: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ success: true, settings });
  })
);

// POST /api/admit-cards/settings (ADMIN)
router.post(
  '/settings',
  requireRole('ADMIN'),
  validate({
    body: z.object({
      examId: z.string().min(1),
      academicYearId: z.string().min(1),
      classId: z.string().min(1),
      sectionId: z.string().min(1),
      downloadStartAt: z.string().min(1),
      downloadEndAt: z.string().min(1),
      feeClearDeadline: z.string().optional().or(z.literal('')),
      isPublished: z.boolean().default(false),
      blockOnDues: z.boolean().default(true),
    }),
  }),
  asyncHandler(async (req, res) => {
    const d = req.body;
    const setting = await prisma.admitCardSetting.upsert({
      where: {
        examId_classId_sectionId: {
          examId: d.examId,
          classId: d.classId,
          sectionId: d.sectionId,
        },
      },
      create: {
        examId: d.examId,
        academicYearId: d.academicYearId,
        classId: d.classId,
        sectionId: d.sectionId,
        downloadStartAt: new Date(d.downloadStartAt),
        downloadEndAt: new Date(d.downloadEndAt),
        feeClearDeadline: d.feeClearDeadline ? new Date(d.feeClearDeadline) : null,
        isPublished: d.isPublished,
        blockOnDues: d.blockOnDues,
      },
      update: {
        downloadStartAt: new Date(d.downloadStartAt),
        downloadEndAt: new Date(d.downloadEndAt),
        feeClearDeadline: d.feeClearDeadline ? new Date(d.feeClearDeadline) : null,
        isPublished: d.isPublished,
        blockOnDues: d.blockOnDues,
      },
    });
    res.status(201).json({ success: true, message: 'প্রবেশপত্র সেটিংস সংরক্ষিত হয়েছে।', setting });
  })
);

// GET /api/admit-cards/eligibility?settingId=... (ADMIN)
router.get(
  '/eligibility',
  requireRole('ADMIN'),
  asyncHandler(async (req, res) => {
    const settingId = req.query.settingId as string;
    const setting = await prisma.admitCardSetting.findUnique({
      where: { id: settingId },
      include: { exam: true, schoolClass: true, section: true, academicYear: true },
    });
    if (!setting) throw new AppError('সেটিংস পাওয়া যায়নি।', 404, 'NOT_FOUND');

    const enrollments = await prisma.enrollment.findMany({
      where: {
        academicYearId: setting.academicYearId,
        classId: setting.classId,
        sectionId: setting.sectionId,
        status: 'ACTIVE',
      },
      include: { student: true },
      orderBy: { rollNumber: 'asc' },
    });

    const admitCards = await prisma.admitCard.findMany({
      where: { examId: setting.examId, studentId: { in: enrollments.map((e) => e.studentId) } },
    });
    const cardMap = new Map(admitCards.map((c) => [c.studentId, c]));

    const rows = await Promise.all(
      enrollments.map(async (enr) => {
        const dueAmount = await getStudentTotalDue(enr.studentId);
        const card = cardMap.get(enr.studentId);
        const blockedByDues = setting.blockOnDues && dueAmount > 0 && !card?.isException;
        const blockedByStatus = enr.student.status !== 'ACTIVE';
        return {
          studentId: enr.studentId,
          studentCode: enr.student.studentCode,
          studentName: enr.student.fullName,
          rollNumber: enr.rollNumber,
          studentStatus: enr.student.status,
          dueAmount,
          eligible: !blockedByDues && !blockedByStatus,
          reason: blockedByStatus
            ? `অ্যাকাউন্ট ${enr.student.status}`
            : blockedByDues
            ? `বকেয়া ৳${dueAmount}`
            : card?.isException
            ? `ব্যতিক্রম অনুমোদিত`
            : 'যোগ্য',
          admitCard: card ?? null,
        };
      })
    );

    res.json({ success: true, setting, rows });
  })
);

// POST /api/admit-cards/bulk-approve (ADMIN)
router.post(
  '/bulk-approve',
  requireRole('ADMIN'),
  validate({ body: z.object({ settingId: z.string().min(1) }) }),
  asyncHandler(async (req, res) => {
    const { settingId } = req.body as { settingId: string };
    const setting = await prisma.admitCardSetting.findUnique({ where: { id: settingId } });
    if (!setting) throw new AppError('সেটিংস পাওয়া যায়নি।', 404, 'NOT_FOUND');

    const enrollments = await prisma.enrollment.findMany({
      where: {
        academicYearId: setting.academicYearId,
        classId: setting.classId,
        sectionId: setting.sectionId,
        status: 'ACTIVE',
        student: { status: 'ACTIVE' },
      },
    });

    let approvedCount = 0;
    for (const enr of enrollments) {
      const due = await getStudentTotalDue(enr.studentId);
      if (setting.blockOnDues && due > 0) continue;

      await prisma.admitCard.upsert({
        where: { examId_studentId: { examId: setting.examId, studentId: enr.studentId } },
        create: {
          examId: setting.examId,
          studentId: enr.studentId,
          status: 'APPROVED',
          verificationCode: generateVerificationCode(),
          approvedById: req.user!.id,
          approvedAt: new Date(),
        },
        update: {
          status: 'APPROVED',
          approvedById: req.user!.id,
          approvedAt: new Date(),
          revokedReason: null,
        },
      });
      approvedCount++;
    }

    await writeAuditLog({
      actorId: req.user!.id,
      actorName: req.user!.name,
      action: 'ADMIT_BULK_APPROVED',
      entityType: 'ADMIT_CARD_SETTING',
      entityId: setting.id,
      summary: `${approvedCount} জন যোগ্য শিক্ষার্থীর প্রবেশপত্র অনুমোদন করা হয়েছে।`,
      ipAddress: req.ip,
    });

    res.json({ success: true, message: `${approvedCount} জন শিক্ষার্থীর প্রবেশপত্র অনুমোদিত হয়েছে।`, approvedCount });
  })
);

// POST /api/admit-cards/exception (ADMIN)
router.post(
  '/exception',
  requireRole('ADMIN'),
  validate({
    body: z.object({
      examId: z.string().min(1),
      studentId: z.string().min(1),
      reason: z.string().trim().min(5, 'ব্যতিক্রমের কারণ উল্লেখ করুন').max(400),
    }),
  }),
  asyncHandler(async (req, res) => {
    const { examId, studentId, reason } = req.body;
    const card = await prisma.admitCard.upsert({
      where: { examId_studentId: { examId, studentId } },
      create: {
        examId,
        studentId,
        status: 'APPROVED',
        isException: true,
        exceptionReason: reason,
        verificationCode: generateVerificationCode(),
        approvedById: req.user!.id,
        approvedAt: new Date(),
      },
      update: {
        status: 'APPROVED',
        isException: true,
        exceptionReason: reason,
        approvedById: req.user!.id,
        approvedAt: new Date(),
        revokedReason: null,
      },
    });

    await writeAuditLog({
      actorId: req.user!.id,
      actorName: req.user!.name,
      action: 'ADMIT_EXCEPTION_APPROVED',
      entityType: 'ADMIT_CARD',
      entityId: card.id,
      summary: `বকেয়া থাকা সত্ত্বেও বিশেষ বিবেচনায় প্রবেশপত্র অনুমোদন।`,
      metadata: { reason, studentId, examId },
      ipAddress: req.ip,
    });

    res.json({ success: true, message: 'বিশেষ বিবেচনায় প্রবেশপত্র অনুমোদিত হয়েছে।', admitCard: card });
  })
);

// POST /api/admit-cards/revoke (ADMIN)
router.post(
  '/revoke',
  requireRole('ADMIN'),
  validate({
    body: z.object({
      examId: z.string().min(1),
      studentId: z.string().min(1),
      reason: z.string().trim().min(3, 'বাতিলের কারণ লিখুন').max(400),
    }),
  }),
  asyncHandler(async (req, res) => {
    const { examId, studentId, reason } = req.body;
    const card = await prisma.admitCard.update({
      where: { examId_studentId: { examId, studentId } },
      data: { status: 'REVOKED', revokedReason: reason },
    });

    await writeAuditLog({
      actorId: req.user!.id,
      actorName: req.user!.name,
      action: 'ADMIT_REVOKED',
      entityType: 'ADMIT_CARD',
      entityId: card.id,
      summary: `প্রবেশপত্র অনুমোদন বাতিল করা হয়েছে।`,
      metadata: { reason, studentId, examId },
      ipAddress: req.ip,
    });

    res.json({ success: true, message: 'প্রবেশপত্র অনুমোদন বাতিল করা হয়েছে।', admitCard: card });
  })
);

// GET /api/admit-cards/my (STUDENT only)
router.get(
  '/my',
  requireRole('STUDENT'),
  asyncHandler(async (req, res) => {
    const studentId = req.user!.studentId!;
    const enrollment = await prisma.enrollment.findFirst({
      where: { studentId, status: 'ACTIVE' },
      orderBy: { createdAt: 'desc' },
    });
    if (!enrollment) {
      res.json({ success: true, items: [], dueAmount: 0 });
      return;
    }

    const dueAmount = await getStudentTotalDue(studentId);
    const settings = await prisma.admitCardSetting.findMany({
      where: {
        academicYearId: enrollment.academicYearId,
        classId: enrollment.classId,
        sectionId: enrollment.sectionId,
        isPublished: true,
      },
      include: {
        exam: true,
        schoolClass: true,
        section: true,
      },
      orderBy: { downloadStartAt: 'desc' },
    });

    const cards = await prisma.admitCard.findMany({
      where: { studentId, examId: { in: settings.map((s) => s.examId) } },
    });
    const cardMap = new Map(cards.map((c) => [c.examId, c]));
    const now = new Date();

    const items = settings.map((s) => {
      const card = cardMap.get(s.examId);
      const inWindow = now >= s.downloadStartAt && now <= s.downloadEndAt;
      const blockedByDues = s.blockOnDues && dueAmount > 0 && !card?.isException;
      const approved = card?.status === 'APPROVED';
      const canDownload = Boolean(inWindow && approved && !blockedByDues);

      let blockReason: string | null = null;
      if (!inWindow) blockReason = 'ডাউনলোডের সময়সীমা এখনো শুরু হয়নি বা শেষ হয়ে গেছে।';
      else if (card?.status === 'REVOKED') blockReason = 'প্রবেশপত্রটি বাতিল (Revoked) করা হয়েছে।';
      else if (blockedByDues) blockReason = `বকেয়া ৳${dueAmount} পরিশোধ না করা পর্যন্ত প্রবেশপত্র ডাউনলোড করা যাবে না।`;
      else if (!approved) blockReason = 'প্রবেশপত্রটি এখনো অ্যাডমিন কর্তৃক অনুমোদিত হয়নি।';

      return {
        settingId: s.id,
        examId: s.examId,
        examName: s.exam.banglaName || s.exam.name,
        downloadStartAt: s.downloadStartAt,
        downloadEndAt: s.downloadEndAt,
        blockOnDues: s.blockOnDues,
        dueAmount,
        status: card?.status ?? 'PENDING',
        isException: card?.isException ?? false,
        canDownload,
        blockReason,
      };
    });

    res.json({ success: true, items, dueAmount });
  })
);

// GET /api/admit-cards/:examId/download (Server re-checks EVERYTHING on every request)
router.get(
  '/:examId/download',
  requireRole('STUDENT', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const examId = String(req.params.examId);
    const isAdmin = req.user!.role === 'ADMIN';
    const studentId = isAdmin ? (req.query.studentId as string) : req.user!.studentId!;
    if (!studentId) throw new AppError('শিক্ষার্থী নির্ধারিত নয়।', 400, 'BAD_REQUEST');

    const student = await prisma.student.findUnique({
      where: { id: studentId },
      include: {
        user: true,
        enrollments: {
          where: { status: 'ACTIVE' },
          orderBy: { createdAt: 'desc' },
          take: 1,
          include: { academicYear: true, schoolClass: true, section: true },
        },
      },
    });
    if (!student) throw new AppError('শিক্ষার্থী পাওয়া যায়নি।', 404, 'NOT_FOUND');

    const enr = student.enrollments[0];
    if (!enr) throw new AppError('শিক্ষার্থীর সক্রিয় এনরোলমেন্ট নেই।', 400, 'NO_ENROLLMENT');

    const setting = await prisma.admitCardSetting.findUnique({
      where: {
        examId_classId_sectionId: {
          examId,
          classId: enr.classId,
          sectionId: enr.sectionId,
        },
      },
      include: {
        exam: {
          include: {
            examSubjects: {
              include: { subject: true },
              orderBy: { examDate: 'asc' },
            },
          },
        },
      },
    });

    if (!setting || (!isAdmin && !setting.isPublished)) {
      throw new AppError('এই পরীক্ষার প্রবেশপত্র এখনো প্রকাশিত হয়নি।', 403, 'NOT_PUBLISHED');
    }

    const card = await prisma.admitCard.findUnique({
      where: { examId_studentId: { examId, studentId } },
    });

    if (!isAdmin) {
      if (student.user.status !== 'ACTIVE' || student.status !== 'ACTIVE') {
        throw new AppError('আপনার অ্যাকাউন্টটি সক্রিয় নয়।', 403, 'ACCOUNT_INACTIVE');
      }
      const now = new Date();
      if (now < setting.downloadStartAt || now > setting.downloadEndAt) {
        throw new AppError('বর্তমানে প্রবেশপত্র ডাউনলোডের সময়সীমা চালু নেই।', 403, 'OUTSIDE_WINDOW');
      }
      if (!card || card.status !== 'APPROVED') {
        throw new AppError('আপনার প্রবেশপত্রটি এখনো অনুমোদিত হয়নি।', 403, 'NOT_APPROVED');
      }
      const dueAmount = await getStudentTotalDue(studentId);
      if (setting.blockOnDues && dueAmount > 0 && !card.isException) {
        throw new AppError(
          `বকেয়া ৳${dueAmount} থাকায় প্রবেশপত্র ডাউনলোড করা যাবে না। অনুগ্রহ করে ফি পরিশোধ করুন।`,
          403,
          'DUES_REMAINING',
          { dueAmount }
        );
      }
    }

    const verificationCode = card?.verificationCode || generateVerificationCode();
    if (card) {
      await prisma.admitCard.update({
        where: { id: card.id },
        data: { downloadCount: { increment: 1 } },
      });
    }

    const school = await prisma.schoolSetting.findUnique({ where: { id: 'default' } });

    await streamAdmitCardPdf(res, {
      schoolName: school?.schoolName || 'Sobujpata Biddyapith',
      schoolAddress: school?.address,
      schoolPhone: school?.phone,
      examName: setting.exam.name,
      academicYear: enr.academicYear.name,
      studentName: student.fullName,
      studentCode: student.studentCode,
      rollNumber: enr.rollNumber,
      className: enr.schoolClass.name,
      sectionName: enr.section.name,
      guardianName: student.guardianName,
      photoUrl: student.photoUrl,
      verificationCode,
      isException: Boolean(card?.isException),
      routine: setting.exam.examSubjects.map((es) => ({
        subjectName: es.subject.name,
        examDate: es.examDate,
        examTime: es.examTime,
        roomNumber: es.roomNumber,
      })),
    });
  })
);

export default router;
