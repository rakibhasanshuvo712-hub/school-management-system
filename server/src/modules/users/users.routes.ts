import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/prisma';
import { asyncHandler, AppError } from '../../middleware/errorHandler';
import { requireAuth, requireRole } from '../../middleware/auth';
import { validate } from '../../middleware/validate';
import { createImageUpload, publicUploadUrl } from '../../middleware/upload';
import { generateTemporaryPassword, hashPassword } from '../../utils/crypto';
import { writeAuditLog } from '../../utils/audit';

const router = Router();
const studentPhotoUpload = createImageUpload('students', 2);

router.use(requireAuth);

// ---------------------------------------------------------------------------
// STUDENT SELF PROFILE
// ---------------------------------------------------------------------------
router.get(
  '/me/student-profile',
  requireRole('STUDENT'),
  asyncHandler(async (req, res) => {
    const student = await prisma.student.findUnique({
      where: { id: req.user!.studentId! },
      include: {
        user: { select: { username: true, email: true, emailVerifiedAt: true, mustChangePassword: true } },
        enrollments: {
          orderBy: { createdAt: 'desc' },
          include: {
            academicYear: true,
            schoolClass: {
              include: {
                classSubjects: { include: { subject: true } },
              },
            },
            section: {
              include: {
                teacherAssignments: {
                  include: {
                    teacher: { include: { user: { select: { name: true, email: true } } } },
                    subject: true,
                  },
                },
              },
            },
          },
        },
      },
    });
    if (!student) throw new AppError('শিক্ষার্থীর প্রোফাইল পাওয়া যায়নি।', 404, 'NOT_FOUND');
    res.json({ success: true, student });
  })
);

// ---------------------------------------------------------------------------
// TEACHER SELF ASSIGNMENTS & STUDENTS
// ---------------------------------------------------------------------------
router.get(
  '/me/teacher-assignments',
  requireRole('TEACHER'),
  asyncHandler(async (req, res) => {
    const assignments = await prisma.teacherAssignment.findMany({
      where: { teacherId: req.user!.teacherId! },
      include: {
        academicYear: true,
        schoolClass: true,
        section: true,
        subject: true,
      },
      orderBy: [{ academicYearId: 'desc' }, { classId: 'asc' }],
    });
    res.json({ success: true, assignments });
  })
);

router.get(
  '/me/teacher-students',
  requireRole('TEACHER'),
  asyncHandler(async (req, res) => {
    const assignments = await prisma.teacherAssignment.findMany({
      where: { teacherId: req.user!.teacherId! },
      select: { academicYearId: true, classId: true, sectionId: true },
    });

    if (assignments.length === 0) {
      res.json({ success: true, enrollments: [] });
      return;
    }

    const enrollments = await prisma.enrollment.findMany({
      where: {
        status: 'ACTIVE',
        OR: assignments.map((a) => ({
          academicYearId: a.academicYearId,
          classId: a.classId,
          sectionId: a.sectionId,
        })),
      },
      include: {
        student: {
          select: {
            id: true,
            studentCode: true,
            fullName: true,
            banglaName: true,
            gender: true,
            guardianName: true,
            guardianPhone: true,
            photoUrl: true,
            status: true,
          },
        },
        schoolClass: { select: { id: true, name: true, banglaName: true } },
        section: { select: { id: true, name: true } },
        academicYear: { select: { id: true, name: true } },
      },
      orderBy: [{ classId: 'asc' }, { rollNumber: 'asc' }],
    });

    res.json({ success: true, enrollments });
  })
);

// ---------------------------------------------------------------------------
// ADMIN: STUDENTS LIST / CREATE / UPDATE / STATUS
// ---------------------------------------------------------------------------
router.get(
  '/students',
  requireRole('ADMIN'),
  asyncHandler(async (req, res) => {
    const search = (req.query.search as string | undefined)?.trim();
    const classId = req.query.classId as string | undefined;
    const status = req.query.status as string | undefined;
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 25)));

    const where = {
      ...(status ? { status: status as 'ACTIVE' | 'INACTIVE' | 'BANNED' | 'LEFT' | 'GRADUATED' | 'ARCHIVED' } : {}),
      ...(search
        ? {
            OR: [
              { fullName: { contains: search } },
              { studentCode: { contains: search } },
              { guardianPhone: { contains: search } },
              { guardianName: { contains: search } },
            ],
          }
        : {}),
      ...(classId
        ? {
            enrollments: {
              some: { classId, status: 'ACTIVE' as const },
            },
          }
        : {}),
    };

    const [total, students] = await Promise.all([
      prisma.student.count({ where }),
      prisma.student.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          user: { select: { id: true, username: true, email: true, status: true, lastLoginAt: true } },
          enrollments: {
            orderBy: { createdAt: 'desc' },
            take: 1,
            include: {
              academicYear: { select: { id: true, name: true } },
              schoolClass: { select: { id: true, name: true, banglaName: true } },
              section: { select: { id: true, name: true } },
            },
          },
        },
      }),
    ]);

    res.json({
      success: true,
      students,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  })
);

router.post(
  '/students/:id/photo',
  requireRole('ADMIN'),
  studentPhotoUpload.single('photo'),
  asyncHandler(async (req, res) => {
    if (!req.file) throw new AppError('ছবি নির্বাচন করুন।', 400, 'NO_FILE');
    const url = publicUploadUrl('students', req.file.filename);
    const student = await prisma.student.update({
      where: { id: String(req.params.id) },
      data: { photoUrl: url },
    });
    res.json({ success: true, message: 'শিক্ষার্থীর ছবি আপডেট হয়েছে।', photoUrl: student.photoUrl });
  })
);

// ---------------------------------------------------------------------------
// ADMIN: TEACHERS LIST / CREATE
// ---------------------------------------------------------------------------
router.get(
  '/teachers',
  requireRole('ADMIN'),
  asyncHandler(async (_req, res) => {
    const teachers = await prisma.teacher.findMany({
      include: {
        user: { select: { id: true, name: true, username: true, email: true, status: true, lastLoginAt: true } },
        assignments: {
          include: {
            academicYear: { select: { name: true } },
            schoolClass: { select: { name: true, banglaName: true } },
            section: { select: { name: true } },
            subject: { select: { name: true, banglaName: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ success: true, teachers });
  })
);

router.post(
  '/teachers',
  requireRole('ADMIN'),
  validate({
    body: z.object({
      name: z.string().trim().min(2).max(150),
      email: z.string().trim().email('সঠিক ইমেইল দিন'),
      phone: z.string().trim().min(10).max(30),
      designation: z.string().trim().max(100).optional().or(z.literal('')),
      qualification: z.string().trim().max(150).optional().or(z.literal('')),
    }),
  }),
  asyncHandler(async (req, res) => {
    const { name, email, phone, designation, qualification } = req.body;
    const tempPassword = generateTemporaryPassword();
    const passwordHash = await hashPassword(tempPassword);

    const teacher = await prisma.$transaction(async (tx) => {
      const count = await tx.teacher.count();
      const employeeCode = `TCH-${String(count + 1).padStart(3, '0')}`;

      const user = await tx.user.create({
        data: {
          username: employeeCode,
          email: email.toLowerCase(),
          passwordHash,
          name,
          role: 'TEACHER',
          status: 'ACTIVE',
          mustChangePassword: true,
        },
      });

      const created = await tx.teacher.create({
        data: {
          userId: user.id,
          employeeCode,
          phone,
          designation: designation || 'Assistant Teacher',
          qualification: qualification || null,
          status: 'ACTIVE',
        },
        include: { user: { select: { id: true, name: true, email: true, username: true } } },
      });

      await writeAuditLog(
        {
          actorId: req.user!.id,
          actorName: req.user!.name,
          action: 'TEACHER_CREATED',
          entityType: 'TEACHER',
          entityId: created.id,
          summary: `নতুন শিক্ষক ${name} (${employeeCode}) যুক্ত করা হয়েছে।`,
          ipAddress: req.ip,
        },
        tx
      );

      return created;
    });

    res.status(201).json({
      success: true,
      message: 'নতুন শিক্ষক সফলভাবে তৈরি হয়েছে।',
      teacher,
      temporaryPassword: tempPassword,
    });
  })
);

// ---------------------------------------------------------------------------
// ADMIN: USER STATUS (BAN / UNBAN / INACTIVE) & MANUAL PASSWORD RESET
// ---------------------------------------------------------------------------
router.patch(
  '/:userId/status',
  requireRole('ADMIN'),
  validate({
    body: z.object({
      status: z.enum(['ACTIVE', 'INACTIVE', 'BANNED']),
      reason: z.string().trim().max(300).optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const userId = String(req.params.userId);
    const { status, reason } = req.body as { status: 'ACTIVE' | 'INACTIVE' | 'BANNED'; reason?: string };

    if (userId === req.user!.id && status !== 'ACTIVE') {
      throw new AppError('নিজের অ্যাডমিন অ্যাকাউন্টটি নিষ্ক্রিয় করা যাবে না।', 400, 'SELF_LOCKOUT');
    }

    const updated = await prisma.$transaction(async (tx) => {
      const user = await tx.user.update({
        where: { id: userId },
        data: { status },
      });

      if (user.role === 'STUDENT') {
        await tx.student.updateMany({ where: { userId }, data: { status } });
      } else if (user.role === 'TEACHER') {
        await tx.teacher.updateMany({ where: { userId }, data: { status } });
      }

      if (status !== 'ACTIVE') {
        await tx.session.deleteMany({ where: { userId } });
      }

      await writeAuditLog(
        {
          actorId: req.user!.id,
          actorName: req.user!.name,
          action: status === 'BANNED' ? 'USER_BANNED' : status === 'ACTIVE' ? 'USER_ACTIVATED' : 'USER_DEACTIVATED',
          entityType: 'USER',
          entityId: userId,
          summary: `${user.name} (${user.username}) এর স্ট্যাটাস ${status} করা হয়েছে।`,
          metadata: reason ? { reason } : undefined,
          ipAddress: req.ip,
        },
        tx
      );

      return user;
    });

    res.json({
      success: true,
      message: `ব্যবহারকারীর স্ট্যাটাস ${updated.status} করা হয়েছে।`,
    });
  })
);

router.post(
  '/:userId/manual-reset-password',
  requireRole('ADMIN'),
  asyncHandler(async (req, res) => {
    const userId = String(req.params.userId);
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new AppError('ব্যবহারকারী পাওয়া যায়নি।', 404, 'NOT_FOUND');

    const tempPassword = generateTemporaryPassword();
    const passwordHash = await hashPassword(tempPassword);

    await prisma.$transaction([
      prisma.user.update({
        where: { id: userId },
        data: { passwordHash, mustChangePassword: true },
      }),
      // Kill all old sessions immediately
      prisma.session.deleteMany({ where: { userId } }),
      prisma.auditLog.create({
        data: {
          actorId: req.user!.id,
          actorName: req.user!.name,
          action: 'MANUAL_PASSWORD_RESET',
          entityType: 'USER',
          entityId: userId,
          summary: `${user.name} (${user.username}) এর পাসওয়ার্ড অ্যাডমিন কর্তৃক রিসেট করা হয়েছে।`,
          ipAddress: req.ip,
        },
      }),
    ]);

    res.json({
      success: true,
      message: 'অস্থায়ী পাসওয়ার্ড তৈরি হয়েছে। এটি শুধুমাত্র একবার দেখানো হচ্ছে।',
      username: user.username,
      temporaryPassword: tempPassword,
    });
  })
);

export default router;
