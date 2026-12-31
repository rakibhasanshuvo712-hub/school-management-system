import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/prisma';
import { asyncHandler, AppError } from '../../middleware/errorHandler';
import { requireAuth, requireRole } from '../../middleware/auth';
import { validate } from '../../middleware/validate';
import { writeAuditLog } from '../../utils/audit';

const router = Router();

router.use(requireAuth);

// GET /api/academics/overview (All authenticated roles can read structure)
router.get(
  '/overview',
  asyncHandler(async (_req, res) => {
    const [academicYears, classes, subjects, teacherAssignments] = await Promise.all([
      prisma.academicYear.findMany({ orderBy: { startDate: 'desc' } }),
      prisma.schoolClass.findMany({
        orderBy: { order: 'asc' },
        include: {
          sections: { orderBy: { name: 'asc' } },
          classSubjects: { include: { subject: true } },
        },
      }),
      prisma.subject.findMany({ orderBy: { name: 'asc' } }),
      prisma.teacherAssignment.findMany({
        include: {
          academicYear: { select: { id: true, name: true } },
          teacher: { include: { user: { select: { name: true, username: true } } } },
          schoolClass: { select: { id: true, name: true, banglaName: true } },
          section: { select: { id: true, name: true } },
          subject: { select: { id: true, name: true, banglaName: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    res.json({
      success: true,
      academicYears,
      classes,
      subjects,
      teacherAssignments,
    });
  })
);

// POST /api/academics/years (ADMIN)
router.post(
  '/years',
  requireRole('ADMIN'),
  validate({
    body: z.object({
      name: z.string().trim().min(4).max(50),
      startDate: z.string().min(1),
      endDate: z.string().min(1),
      isCurrent: z.boolean().optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const { name, startDate, endDate, isCurrent } = req.body;
    const year = await prisma.$transaction(async (tx) => {
      if (isCurrent) {
        await tx.academicYear.updateMany({ where: { isCurrent: true }, data: { isCurrent: false } });
      }
      return tx.academicYear.create({
        data: {
          name,
          startDate: new Date(startDate),
          endDate: new Date(endDate),
          isCurrent: Boolean(isCurrent),
        },
      });
    });

    await writeAuditLog({
      actorId: req.user!.id,
      actorName: req.user!.name,
      action: 'ACADEMIC_YEAR_CREATED',
      entityType: 'ACADEMIC_YEAR',
      entityId: year.id,
      summary: `শিক্ষাবর্ষ "${year.name}" তৈরি করা হয়েছে।`,
      ipAddress: req.ip,
    });

    res.status(201).json({ success: true, message: 'নতুন শিক্ষাবর্ষ তৈরি হয়েছে।', academicYear: year });
  })
);

// PATCH /api/academics/years/:id/current (ADMIN)
router.patch(
  '/years/:id/current',
  requireRole('ADMIN'),
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const target = await prisma.academicYear.findUnique({ where: { id } });
    if (!target) throw new AppError('শিক্ষাবর্ষ পাওয়া যায়নি।', 404, 'NOT_FOUND');

    const updated = await prisma.$transaction(async (tx) => {
      await tx.academicYear.updateMany({ data: { isCurrent: false } });
      return tx.academicYear.update({ where: { id }, data: { isCurrent: true, isArchived: false } });
    });

    res.json({ success: true, message: `"${updated.name}" এখন বর্তমান শিক্ষাবর্ষ।`, academicYear: updated });
  })
);

// POST /api/academics/sections (ADMIN)
router.post(
  '/sections',
  requireRole('ADMIN'),
  validate({
    body: z.object({
      classId: z.string().min(1),
      name: z.string().trim().min(1).max(40),
      capacity: z.coerce.number().int().min(1).max(200).default(40),
    }),
  }),
  asyncHandler(async (req, res) => {
    const section = await prisma.section.create({ data: req.body });
    res.status(201).json({ success: true, message: 'নতুন শাখা যোগ হয়েছে।', section });
  })
);

// POST /api/academics/subjects (ADMIN)
router.post(
  '/subjects',
  requireRole('ADMIN'),
  validate({
    body: z.object({
      name: z.string().trim().min(2).max(100),
      banglaName: z.string().trim().max(120).optional().or(z.literal('')),
      code: z.string().trim().min(2).max(30).toUpperCase(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const subject = await prisma.subject.create({
      data: {
        name: req.body.name,
        banglaName: req.body.banglaName || null,
        code: req.body.code,
      },
    });
    res.status(201).json({ success: true, message: 'নতুন বিষয় যোগ হয়েছে।', subject });
  })
);

// POST /api/academics/class-subjects (ADMIN)
router.post(
  '/class-subjects',
  requireRole('ADMIN'),
  validate({
    body: z.object({
      classId: z.string().min(1),
      subjectId: z.string().min(1),
      fullMarks: z.coerce.number().int().min(10).max(200).default(100),
      passMarks: z.coerce.number().int().min(1).max(150).default(33),
    }),
  }),
  asyncHandler(async (req, res) => {
    const { classId, subjectId, fullMarks, passMarks } = req.body;
    if (passMarks > fullMarks) {
      throw new AppError('পাশ নম্বর পূর্ণ নম্বরের বেশি হতে পারে না।', 400, 'INVALID_MARKS');
    }
    const item = await prisma.classSubject.upsert({
      where: { classId_subjectId: { classId, subjectId } },
      create: { classId, subjectId, fullMarks, passMarks },
      update: { fullMarks, passMarks },
    });
    res.status(201).json({ success: true, message: 'শ্রেণিতে বিষয় যুক্ত করা হয়েছে।', classSubject: item });
  })
);

// POST /api/academics/assignments (ADMIN)
router.post(
  '/assignments',
  requireRole('ADMIN'),
  validate({
    body: z.object({
      academicYearId: z.string().min(1),
      teacherId: z.string().min(1),
      classId: z.string().min(1),
      sectionId: z.string().min(1),
      subjectId: z.string().min(1),
      isClassTeacher: z.boolean().default(false),
    }),
  }),
  asyncHandler(async (req, res) => {
    const assignment = await prisma.teacherAssignment.upsert({
      where: {
        academicYearId_classId_sectionId_subjectId: {
          academicYearId: req.body.academicYearId,
          classId: req.body.classId,
          sectionId: req.body.sectionId,
          subjectId: req.body.subjectId,
        },
      },
      create: req.body,
      update: {
        teacherId: req.body.teacherId,
        isClassTeacher: req.body.isClassTeacher,
      },
      include: {
        teacher: { include: { user: { select: { name: true } } } },
        schoolClass: { select: { name: true, banglaName: true } },
        section: { select: { name: true } },
        subject: { select: { name: true, banglaName: true } },
      },
    });

    await writeAuditLog({
      actorId: req.user!.id,
      actorName: req.user!.name,
      action: 'TEACHER_ASSIGNED',
      entityType: 'TEACHER_ASSIGNMENT',
      entityId: assignment.id,
      summary: `${assignment.teacher.user.name} কে ${assignment.schoolClass.name}-${assignment.section.name} (${assignment.subject.name}) এ দায়িত্ব দেওয়া হয়েছে।`,
      ipAddress: req.ip,
    });

    res.status(201).json({ success: true, message: 'শিক্ষকের দায়িত্ব সফলভাবে নির্ধারণ করা হয়েছে।', assignment });
  })
);

// DELETE /api/academics/assignments/:id (ADMIN)
router.delete(
  '/assignments/:id',
  requireRole('ADMIN'),
  asyncHandler(async (req, res) => {
    await prisma.teacherAssignment.delete({ where: { id: String(req.params.id) } });
    res.json({ success: true, message: 'দায়িত্বটি বাতিল করা হয়েছে।' });
  })
);

// POST /api/academics/promote (ADMIN — Year-end promotion & archive)
router.post(
  '/promote',
  requireRole('ADMIN'),
  validate({
    body: z.object({
      fromYearId: z.string().min(1),
      toYearId: z.string().min(1),
      fromClassId: z.string().min(1),
      toClassId: z.string().min(1).optional(),
      toSectionId: z.string().min(1).optional(),
      graduate: z.boolean().default(false),
    }),
  }),
  asyncHandler(async (req, res) => {
    const { fromYearId, toYearId, fromClassId, toClassId, toSectionId, graduate } = req.body;
    if (!graduate && (!toClassId || !toSectionId)) {
      throw new AppError('পরবর্তী শ্রেণি ও শাখা নির্বাচন করুন।', 400, 'MISSING_TARGET_CLASS');
    }

    const result = await prisma.$transaction(async (tx) => {
      const enrollments = await tx.enrollment.findMany({
        where: { academicYearId: fromYearId, classId: fromClassId, status: 'ACTIVE' },
        orderBy: { rollNumber: 'asc' },
      });

      if (enrollments.length === 0) {
        throw new AppError('এই শ্রেণিতে কোনো সক্রিয় শিক্ষার্থী পাওয়া যায়নি।', 400, 'NO_STUDENTS');
      }

      let count = 0;
      if (graduate) {
        for (const enr of enrollments) {
          await tx.enrollment.update({ where: { id: enr.id }, data: { status: 'GRADUATED' } });
          await tx.student.update({ where: { id: enr.studentId }, data: { status: 'GRADUATED' } });
          count++;
        }
      } else {
        const lastRollAgg = await tx.enrollment.aggregate({
          where: { academicYearId: toYearId, classId: toClassId!, sectionId: toSectionId! },
          _max: { rollNumber: true },
        });
        let nextRoll = (lastRollAgg._max.rollNumber ?? 0) + 1;

        for (const enr of enrollments) {
          const exists = await tx.enrollment.findUnique({
            where: { studentId_academicYearId: { studentId: enr.studentId, academicYearId: toYearId } },
          });
          if (exists) continue;
          await tx.enrollment.update({ where: { id: enr.id }, data: { status: 'PROMOTED' } });
          await tx.enrollment.create({
            data: {
              studentId: enr.studentId,
              academicYearId: toYearId,
              classId: toClassId!,
              sectionId: toSectionId!,
              rollNumber: nextRoll++,
              status: 'ACTIVE',
            },
          });
          count++;
        }
      }

      await writeAuditLog(
        {
          actorId: req.user!.id,
          actorName: req.user!.name,
          action: graduate ? 'STUDENTS_GRADUATED' : 'STUDENTS_PROMOTED',
          entityType: 'ACADEMIC_YEAR',
          entityId: fromYearId,
          summary: `${count} জন শিক্ষার্থীকে ${graduate ? 'গ্র্যাজুয়েট/আর্কাইভ' : 'পরবর্তী শ্রেণিতে উত্তীর্ণ'} করা হয়েছে।`,
          ipAddress: req.ip,
        },
        tx
      );

      return count;
    });

    res.json({
      success: true,
      message: `${result} জন শিক্ষার্থীকে সফলভাবে ${graduate ? 'গ্র্যাজুয়েট' : 'প্রোমোট'} করা হয়েছে।`,
      count: result,
    });
  })
);

export default router;
