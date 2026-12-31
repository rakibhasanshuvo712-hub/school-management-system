import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/prisma';
import { asyncHandler, AppError } from '../../middleware/errorHandler';
import { requireAuth, requireRole } from '../../middleware/auth';
import { validate } from '../../middleware/validate';
import { calculateGrade, toNumber } from '../../utils/money';
import { writeAuditLog } from '../../utils/audit';

const router = Router();
router.use(requireAuth);

// GET /api/exams (ADMIN sees all; TEACHER sees exams matching assigned classes)
router.get(
  '/',
  requireRole('ADMIN', 'TEACHER'),
  asyncHandler(async (req, res) => {
    let classFilter: string[] | undefined;
    if (req.user!.role === 'TEACHER') {
      const assignments = await prisma.teacherAssignment.findMany({
        where: { teacherId: req.user!.teacherId! },
        select: { classId: true, subjectId: true },
      });
      classFilter = [...new Set(assignments.map((a) => a.classId))];
      if (classFilter.length === 0) {
        res.json({ success: true, exams: [] });
        return;
      }
    }

    const exams = await prisma.exam.findMany({
      where: classFilter ? { classId: { in: classFilter } } : undefined,
      include: {
        academicYear: { select: { id: true, name: true } },
        schoolClass: { select: { id: true, name: true, banglaName: true } },
        section: { select: { id: true, name: true } },
        examSubjects: {
          include: { subject: { select: { id: true, name: true, banglaName: true } } },
          orderBy: { examDate: 'asc' },
        },
      },
      orderBy: { startDate: 'desc' },
    });

    res.json({ success: true, exams });
  })
);

// POST /api/exams (ADMIN)
router.post(
  '/',
  requireRole('ADMIN'),
  validate({
    body: z.object({
      academicYearId: z.string().min(1),
      classId: z.string().min(1),
      sectionId: z.string().optional().or(z.literal('')),
      name: z.string().trim().min(2).max(120),
      banglaName: z.string().trim().max(120).optional().or(z.literal('')),
      termCode: z.string().trim().min(2).max(40),
      startDate: z.string().min(1),
      endDate: z.string().min(1),
    }),
  }),
  asyncHandler(async (req, res) => {
    const data = req.body;
    const exam = await prisma.$transaction(async (tx) => {
      const created = await tx.exam.create({
        data: {
          academicYearId: data.academicYearId,
          classId: data.classId,
          sectionId: data.sectionId || null,
          name: data.name,
          banglaName: data.banglaName || null,
          termCode: data.termCode,
          startDate: new Date(data.startDate),
          endDate: new Date(data.endDate),
          status: 'DRAFT',
        },
      });

      // Automatically seed exam subjects from class_subjects
      const classSubjects = await tx.classSubject.findMany({ where: { classId: data.classId } });
      if (classSubjects.length > 0) {
        await tx.examSubject.createMany({
          data: classSubjects.map((cs) => ({
            examId: created.id,
            subjectId: cs.subjectId,
            fullMarks: cs.fullMarks,
            passMarks: cs.passMarks,
          })),
        });
      }

      return created;
    });

    res.status(201).json({ success: true, message: 'পরীক্ষা তৈরি করা হয়েছে।', exam });
  })
);

// PATCH /api/exams/:id/status (ADMIN — DRAFT / LOCKED / PUBLISHED)
router.patch(
  '/:id/status',
  requireRole('ADMIN'),
  validate({
    body: z.object({
      status: z.enum(['DRAFT', 'LOCKED', 'PUBLISHED']),
    }),
  }),
  asyncHandler(async (req, res) => {
    const { status } = req.body as { status: 'DRAFT' | 'LOCKED' | 'PUBLISHED' };
    const updated = await prisma.exam.update({
      where: { id: String(req.params.id) },
      data: {
        status,
        publishedAt: status === 'PUBLISHED' ? new Date() : undefined,
      },
    });

    await writeAuditLog({
      actorId: req.user!.id,
      actorName: req.user!.name,
      action: status === 'PUBLISHED' ? 'RESULT_PUBLISHED' : status === 'LOCKED' ? 'RESULT_LOCKED' : 'RESULT_UNLOCKED',
      entityType: 'EXAM',
      entityId: updated.id,
      summary: `${updated.name} পরীক্ষার স্ট্যাটাস ${status} করা হয়েছে।`,
      ipAddress: req.ip,
    });

    res.json({ success: true, message: `পরীক্ষার স্ট্যাটাস ${status} করা হয়েছে।`, exam: updated });
  })
);

// GET /api/exams/:examId/subjects/:subjectId/marks (ADMIN or assigned TEACHER)
router.get(
  '/:examId/subjects/:subjectId/marks',
  requireRole('ADMIN', 'TEACHER'),
  asyncHandler(async (req, res) => {
    const examId = String(req.params.examId);
    const subjectId = String(req.params.subjectId);
    const exam = await prisma.exam.findUnique({ where: { id: examId } });
    if (!exam) throw new AppError('পরীক্ষা পাওয়া যায়নি।', 404, 'NOT_FOUND');

    const examSubject = await prisma.examSubject.findUnique({
      where: { examId_subjectId: { examId, subjectId } },
      include: { subject: true },
    });
    if (!examSubject) throw new AppError('এই পরীক্ষায় বিষয়টি যুক্ত নেই।', 404, 'NOT_FOUND');

    // Enforce strict teacher assignment check
    let allowedSectionIds: string[] | undefined;
    if (req.user!.role === 'TEACHER') {
      const assignments = await prisma.teacherAssignment.findMany({
        where: {
          teacherId: req.user!.teacherId!,
          academicYearId: exam.academicYearId,
          classId: exam.classId,
          subjectId,
        },
        select: { sectionId: true },
      });
      if (assignments.length === 0) {
        throw new AppError(
          'এই শ্রেণি ও বিষয়ে নম্বর দেখার বা এন্ট্রি করার অনুমতি আপনার নেই।',
          403,
          'NOT_ASSIGNED'
        );
      }
      allowedSectionIds = assignments.map((a) => a.sectionId);
    }

    const enrollments = await prisma.enrollment.findMany({
      where: {
        academicYearId: exam.academicYearId,
        classId: exam.classId,
        status: 'ACTIVE',
        ...(exam.sectionId ? { sectionId: exam.sectionId } : {}),
        ...(allowedSectionIds ? { sectionId: { in: allowedSectionIds } } : {}),
      },
      include: {
        student: { select: { id: true, studentCode: true, fullName: true } },
        section: { select: { name: true } },
      },
      orderBy: [{ sectionId: 'asc' }, { rollNumber: 'asc' }],
    });

    const results = await prisma.result.findMany({
      where: { examSubjectId: examSubject.id },
    });
    const resultMap = new Map(results.map((r) => [r.studentId, r]));

    res.json({
      success: true,
      exam: { id: exam.id, name: exam.name, status: exam.status },
      examSubject,
      rows: enrollments.map((enr) => {
        const resRow = resultMap.get(enr.studentId);
        return {
          studentId: enr.student.id,
          studentCode: enr.student.studentCode,
          studentName: enr.student.fullName,
          sectionName: enr.section.name,
          rollNumber: enr.rollNumber,
          marksObtained: resRow ? toNumber(resRow.marksObtained) : null,
          grade: resRow?.grade ?? null,
          gpa: resRow ? toNumber(resRow.gpa) : null,
          isPassed: resRow?.isPassed ?? null,
          remarks: resRow?.remarks ?? '',
        };
      }),
    });
  })
);

// POST /api/exams/:examId/subjects/:subjectId/marks (ADMIN or assigned TEACHER)
router.post(
  '/:examId/subjects/:subjectId/marks',
  requireRole('ADMIN', 'TEACHER'),
  validate({
    body: z.object({
      entries: z.array(
        z.object({
          studentId: z.string().min(1),
          marksObtained: z.coerce.number().min(0, 'নম্বর ০-এর কম হতে পারে না'),
          remarks: z.string().max(150).optional().or(z.literal('')),
        })
      ),
    }),
  }),
  asyncHandler(async (req, res) => {
    const examId = String(req.params.examId);
    const subjectId = String(req.params.subjectId);
    const { entries } = req.body as {
      entries: Array<{ studentId: string; marksObtained: number; remarks?: string }>;
    };

    const exam = await prisma.exam.findUnique({ where: { id: examId } });
    if (!exam) throw new AppError('পরীক্ষা পাওয়া যায়নি।', 404, 'NOT_FOUND');

    if (exam.status !== 'DRAFT' && req.user!.role === 'TEACHER') {
      throw new AppError('পরীক্ষার নম্বর লক বা প্রকাশিত হয়েছে। এখন পরিবর্তন করা যাবে না।', 403, 'EXAM_LOCKED');
    }

    const examSubject = await prisma.examSubject.findUnique({
      where: { examId_subjectId: { examId, subjectId } },
      include: { subject: true },
    });
    if (!examSubject) throw new AppError('বিষয়টি এই পরীক্ষায় নেই।', 404, 'NOT_FOUND');

    // STRICT server-side teacher assignment check
    if (req.user!.role === 'TEACHER') {
      const assignment = await prisma.teacherAssignment.findFirst({
        where: {
          teacherId: req.user!.teacherId!,
          academicYearId: exam.academicYearId,
          classId: exam.classId,
          subjectId,
        },
      });
      if (!assignment) {
        throw new AppError(
          'এই শ্রেণি ও বিষয়ে নম্বর এন্ট্রি করার অনুমতি আপনার নেই।',
          403,
          'NOT_ASSIGNED'
        );
      }
    }

    for (const e of entries) {
      if (e.marksObtained > examSubject.fullMarks) {
        throw new AppError(
          `নম্বর পূর্ণ নম্বরের (${examSubject.fullMarks}) বেশি হতে পারে না।`,
          400,
          'MARKS_EXCEED_FULL'
        );
      }
    }

    await prisma.$transaction(async (tx) => {
      for (const e of entries) {
        const calc = calculateGrade(e.marksObtained, examSubject.fullMarks, examSubject.passMarks);
        await tx.result.upsert({
          where: { examSubjectId_studentId: { examSubjectId: examSubject.id, studentId: e.studentId } },
          create: {
            examSubjectId: examSubject.id,
            studentId: e.studentId,
            marksObtained: e.marksObtained,
            grade: calc.grade,
            gpa: calc.gpa,
            isPassed: calc.isPassed,
            remarks: e.remarks || null,
            enteredById: req.user!.id,
            subjectName: examSubject.subject.banglaName || examSubject.subject.name,
            fullMarks: examSubject.fullMarks,
            passMarks: examSubject.passMarks,
          },
          update: {
            marksObtained: e.marksObtained,
            grade: calc.grade,
            gpa: calc.gpa,
            isPassed: calc.isPassed,
            remarks: e.remarks || null,
            enteredById: req.user!.id,
          },
        });
      }
    });

    res.json({
      success: true,
      message: `${entries.length} জন শিক্ষার্থীর নম্বর সফলভাবে সংরক্ষিত হয়েছে।`,
    });
  })
);

// GET /api/exams/my-results (STUDENT only — PUBLISHED exams only)
router.get(
  '/my-results',
  requireRole('STUDENT'),
  asyncHandler(async (req, res) => {
    const studentId = req.user!.studentId!;
    const settings = await prisma.schoolSetting.findUnique({ where: { id: 'default' } });

    const results = await prisma.result.findMany({
      where: {
        studentId,
        examSubject: { exam: { status: 'PUBLISHED' } },
      },
      include: {
        examSubject: {
          include: {
            exam: { include: { academicYear: true, schoolClass: true } },
            subject: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    const grouped = new Map<
      string,
      {
        examId: string;
        examName: string;
        academicYear: string;
        className: string;
        publishedAt: Date | null;
        subjects: Array<{
          subjectName: string;
          marksObtained: number;
          fullMarks: number;
          passMarks: number;
          grade: string;
          gpa: number;
          isPassed: boolean;
        }>;
      }
    >();

    for (const r of results) {
      const ex = r.examSubject.exam;
      if (!grouped.has(ex.id)) {
        grouped.set(ex.id, {
          examId: ex.id,
          examName: ex.banglaName || ex.name,
          academicYear: ex.academicYear.name,
          className: ex.schoolClass.banglaName || ex.schoolClass.name,
          publishedAt: ex.publishedAt,
          subjects: [],
        });
      }
      grouped.get(ex.id)!.subjects.push({
        subjectName: r.subjectName,
        marksObtained: toNumber(r.marksObtained),
        fullMarks: r.fullMarks,
        passMarks: r.passMarks,
        grade: r.grade,
        gpa: toNumber(r.gpa),
        isPassed: r.isPassed,
      });
    }

    const examResults = Array.from(grouped.values()).map((ex) => {
      const totalObtained = ex.subjects.reduce((s, sub) => s + sub.marksObtained, 0);
      const totalFull = ex.subjects.reduce((s, sub) => s + sub.fullMarks, 0);
      const allPassed = ex.subjects.every((sub) => sub.isPassed);
      const avgGpa =
        ex.subjects.length > 0 && allPassed
          ? Number((ex.subjects.reduce((s, sub) => s + sub.gpa, 0) / ex.subjects.length).toFixed(2))
          : 0;
      return {
        ...ex,
        totalObtained: Number(totalObtained.toFixed(2)),
        totalFull,
        gpa: settings?.showGpa ? avgGpa : null,
        overallPassed: allPassed,
      };
    });

    res.json({ success: true, examResults });
  })
);

export default router;
