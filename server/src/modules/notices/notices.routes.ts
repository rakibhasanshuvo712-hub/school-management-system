import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/prisma';
import { asyncHandler } from '../../middleware/errorHandler';
import { requireAuth, requireRole } from '../../middleware/auth';
import { validate } from '../../middleware/validate';

const router = Router();
router.use(requireAuth);

// GET /api/notices (filtered by role)
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const role = req.user!.role;
    const where =
      role === 'ADMIN'
        ? {}
        : {
            isPublished: true,
            audience: {
              in:
                role === 'TEACHER'
                  ? (['ALL', 'TEACHERS', 'PUBLIC'] as const)
                  : (['ALL', 'STUDENTS', 'PUBLIC'] as const),
            },
          };

    const notices = await prisma.notice.findMany({
      where: role === 'ADMIN' ? undefined : {
        isPublished: true,
        audience: {
          in: role === 'TEACHER' ? ['ALL', 'TEACHERS', 'PUBLIC'] : ['ALL', 'STUDENTS', 'PUBLIC'],
        },
      },
      include: { author: { select: { name: true } } },
      orderBy: [{ isPinned: 'desc' }, { publishedAt: 'desc' }],
    });
    void where;
    res.json({ success: true, notices });
  })
);

// POST /api/notices (ADMIN)
router.post(
  '/',
  requireRole('ADMIN'),
  validate({
    body: z.object({
      title: z.string().trim().min(3).max(200),
      body: z.string().trim().min(5).max(3000),
      audience: z.enum(['ALL', 'PUBLIC', 'TEACHERS', 'STUDENTS']).default('ALL'),
      isPinned: z.boolean().default(false),
      isPublished: z.boolean().default(true),
    }),
  }),
  asyncHandler(async (req, res) => {
    const notice = await prisma.notice.create({
      data: {
        ...req.body,
        authorId: req.user!.id,
      },
    });
    res.status(201).json({ success: true, message: 'নোটিশ প্রকাশিত হয়েছে।', notice });
  })
);

// DELETE /api/notices/:id (ADMIN)
router.delete(
  '/:id',
  requireRole('ADMIN'),
  asyncHandler(async (req, res) => {
    await prisma.notice.delete({ where: { id: String(req.params.id) } });
    res.json({ success: true, message: 'নোটিশ মুছে ফেলা হয়েছে।' });
  })
);

export default router;
