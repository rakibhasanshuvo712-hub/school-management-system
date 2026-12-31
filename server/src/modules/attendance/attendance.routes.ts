import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/prisma';
import { asyncHandler, AppError } from '../../middleware/errorHandler';
import { requireAuth, requireRole } from '../../middleware/auth';
import { validate } from '../../middleware/validate';

const router = Router();
router.use(requireAuth);

// GET /api/attendance?classId=...&sectionId=...&date=YYYY-MM-DD (ADMIN or assigned TEACHER)
router.get(
  '/',
  requireRole('ADMIN', 'TEACHER'),
  asyncHandler(async (req, res) => {
    const classId = String(req.query.classId || '');
    const sectionId = String(req.query.sectionId || '');
    const dateStr = String(req.query.date || new Date().toISOString().slice(0, 10));

    if (!classId || !sectionId) {
      throw new AppError('শ্রেণি ও শাখা নির্বাচন করুন।', 400, 'MISSING_FILTERS');
    }

    const currentYear = await prisma.academicYear.findFirst({
      where: { isCurrent: true, isArchived: false },
    });
    if (!currentYear) {
      res.json({ success: true, date: dateStr, rows: [] });
      return;
    }

    if (req.user!.role === 'TEACHER') {
      const assigned = await prisma.teacherAssignment.findFirst({
        where: {
          teacherId: req.user!.teacherId!,
          academicYearId: currentYear.id,
          classId,
          sectionId,
        },
      });
      if (!assigned) {
        throw new AppError(
          'এই শ্রেণি ও শাখার হাজিরা দেখার অনুমতি আপনার নেই।',
          403,
          'NOT_ASSIGNED'
        );
      }
    }

    const targetDate = new Date(`${dateStr}T00:00:00.000Z`);

    const enrollments = await prisma.enrollment.findMany({
      where: {
        academicYearId: currentYear.id,
        classId,
        sectionId,
        status: 'ACTIVE',
      },
      include: {
        student: { select: { id: true, studentCode: true, fullName: true, banglaName: true } },
      },
      orderBy: { rollNumber: 'asc' },
    });

    const records = await prisma.attendanceRecord.findMany({
      where: {
        academicYearId: currentYear.id,
        classId,
        sectionId,
        date: targetDate,
      },
    });
    const recordMap = new Map(records.map((r) => [r.studentId, r]));

    res.json({
      success: true,
      date: dateStr,
      rows: enrollments.map((enr) => {
        const rec = recordMap.get(enr.studentId);
        return {
          studentId: enr.student.id,
          studentCode: enr.student.studentCode,
          studentName: enr.student.banglaName || enr.student.fullName,
          rollNumber: enr.rollNumber,
          status: rec?.status ?? 'PRESENT',
          remarks: rec?.remarks ?? '',
          isSaved: Boolean(rec),
        };
      }),
    });
  })
);

// POST /api/attendance/mark (ADMIN or assigned TEACHER)
router.post(
  '/mark',
  requireRole('ADMIN', 'TEACHER'),
  validate({
    body: z.object({
      classId: z.string().min(1),
      sectionId: z.string().min(1),
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'তারিখের ফরম্যাট YYYY-MM-DD হতে হবে'),
      entries: z.array(
        z.object({
          studentId: z.string().min(1),
          status: z.enum(['PRESENT', 'ABSENT', 'LATE', 'LEAVE']),
          remarks: z.string().max(150).optional().or(z.literal('')),
        })
      ),
    }),
  }),
  asyncHandler(async (req, res) => {
    const { classId, sectionId, date, entries } = req.body as {
      classId: string;
      sectionId: string;
      date: string;
      entries: Array<{ studentId: string; status: 'PRESENT' | 'ABSENT' | 'LATE' | 'LEAVE'; remarks?: string }>;
    };

    const currentYear = await prisma.academicYear.findFirst({
      where: { isCurrent: true, isArchived: false },
    });
    if (!currentYear) {
      throw new AppError('কোনো সক্রিয় শিক্ষাবর্ষ নেই।', 400, 'NO_ACTIVE_YEAR');
    }

    if (req.user!.role === 'TEACHER') {
      const assigned = await prisma.teacherAssignment.findFirst({
        where: {
          teacherId: req.user!.teacherId!,
          academicYearId: currentYear.id,
          classId,
          sectionId,
        },
      });
      if (!assigned) {
        throw new AppError(
          'এই শ্রেণি ও শাখার হাজিরা নেওয়ার অনুমতি আপনার নেই।',
          403,
          'NOT_ASSIGNED'
        );
      }
    }

    const targetDate = new Date(`${date}T00:00:00.000Z`);

    await prisma.$transaction(async (tx) => {
      for (const e of entries) {
        await tx.attendanceRecord.upsert({
          where: { studentId_date: { studentId: e.studentId, date: targetDate } },
          create: {
            studentId: e.studentId,
            academicYearId: currentYear.id,
            classId,
            sectionId,
            date: targetDate,
            status: e.status,
            remarks: e.remarks || null,
            markedById: req.user!.id,
          },
          update: {
            status: e.status,
            remarks: e.remarks || null,
            markedById: req.user!.id,
          },
        });
      }
    });

    res.json({
      success: true,
      message: `${date} তারিখের ${entries.length} জন শিক্ষার্থীর হাজিরা সংরক্ষিত হয়েছে।`,
    });
  })
);

// GET /api/attendance/my (STUDENT only)
router.get(
  '/my',
  requireRole('STUDENT'),
  asyncHandler(async (req, res) => {
    const studentId = req.user!.studentId!;
    const records = await prisma.attendanceRecord.findMany({
      where: { studentId },
      orderBy: { date: 'desc' },
      take: 90,
    });

    const summary = {
      total: records.length,
      present: records.filter((r) => r.status === 'PRESENT').length,
      absent: records.filter((r) => r.status === 'ABSENT').length,
      late: records.filter((r) => r.status === 'LATE').length,
      leave: records.filter((r) => r.status === 'LEAVE').length,
      percentage: 0,
    };
    if (summary.total > 0) {
      summary.percentage = Math.round(((summary.present + summary.late) / summary.total) * 100);
    }

    res.json({ success: true, summary, records });
  })
);

export default router;
