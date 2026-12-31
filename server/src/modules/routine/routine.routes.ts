import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/prisma';
import { asyncHandler, AppError } from '../../middleware/errorHandler';
import { requireAuth, requireRole } from '../../middleware/auth';
import { validate } from '../../middleware/validate';

const router = Router();
router.use(requireAuth);

// GET /api/routine (ADMIN sees all/filtered; TEACHER sees own; STUDENT sees own class/section)
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const role = req.user!.role;
    const classId = req.query.classId ? String(req.query.classId) : undefined;
    const sectionId = req.query.sectionId ? String(req.query.sectionId) : undefined;

    let where: Record<string, unknown> = {};

    if (role === 'STUDENT') {
      const enr = await prisma.enrollment.findFirst({
        where: { studentId: req.user!.studentId!, status: 'ACTIVE' },
        orderBy: { createdAt: 'desc' },
      });
      if (!enr) {
        res.json({ success: true, slots: [] });
        return;
      }
      where = { academicYearId: enr.academicYearId, classId: enr.classId, sectionId: enr.sectionId };
    } else if (role === 'TEACHER') {
      where = { teacherId: req.user!.teacherId! };
    } else {
      if (classId) where.classId = classId;
      if (sectionId) where.sectionId = sectionId;
    }

    const slots = await prisma.routineSlot.findMany({
      where,
      include: {
        schoolClass: { select: { id: true, name: true, banglaName: true } },
        section: { select: { id: true, name: true } },
        subject: { select: { id: true, name: true, banglaName: true } },
        teacher: { include: { user: { select: { name: true } } } },
      },
      orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
    });

    res.json({ success: true, slots });
  })
);

// POST /api/routine (ADMIN only)
router.post(
  '/',
  requireRole('ADMIN'),
  validate({
    body: z.object({
      academicYearId: z.string().min(1),
      classId: z.string().min(1),
      sectionId: z.string().min(1),
      subjectId: z.string().min(1),
      teacherId: z.string().optional().or(z.literal('')),
      dayOfWeek: z.enum(['SUN', 'MON', 'TUE', 'WED', 'THU']),
      startTime: z.string().trim().min(2).max(20),
      endTime: z.string().trim().min(2).max(20),
      roomNumber: z.string().trim().max(40).optional().or(z.literal('')),
    }),
  }),
  asyncHandler(async (req, res) => {
    const d = req.body;
    const slot = await prisma.routineSlot.create({
      data: {
        academicYearId: d.academicYearId,
        classId: d.classId,
        sectionId: d.sectionId,
        subjectId: d.subjectId,
        teacherId: d.teacherId || null,
        dayOfWeek: d.dayOfWeek,
        startTime: d.startTime,
        endTime: d.endTime,
        roomNumber: d.roomNumber || null,
      },
    });
    res.status(201).json({ success: true, message: 'ক্লাস রুটিনে পিরিয়ড যোগ হয়েছে।', slot });
  })
);

// DELETE /api/routine/:id (ADMIN only)
router.delete(
  '/:id',
  requireRole('ADMIN'),
  asyncHandler(async (req, res) => {
    const exists = await prisma.routineSlot.findUnique({ where: { id: String(req.params.id) } });
    if (!exists) throw new AppError('রুটিন স্লট পাওয়া যায়নি।', 404, 'NOT_FOUND');
    await prisma.routineSlot.delete({ where: { id: String(req.params.id) } });
    res.json({ success: true, message: 'রুটিন স্লট মুছে ফেলা হয়েছে।' });
  })
);

export default router;
