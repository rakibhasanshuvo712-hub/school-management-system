import { Router } from 'express';
import { prisma } from '../../config/prisma';
import { asyncHandler } from '../../middleware/errorHandler';
import { requireAuth, requireRole } from '../../middleware/auth';
import { calculateDue, toNumber } from '../../utils/money';

const router = Router();
router.use(requireAuth);

// GET /api/reports/admin-overview (ADMIN)
router.get(
  '/admin-overview',
  requireRole('ADMIN'),
  asyncHandler(async (_req, res) => {
    const startOfMonth = new Date();
    startOfMonth.setDate(1);
    startOfMonth.setHours(0, 0, 0, 0);

    const [
      activeStudents,
      activeTeachers,
      pendingAdmissions,
      pendingPaymentsCount,
      approvedThisMonth,
      openInvoices,
      recentPayments,
    ] = await Promise.all([
      prisma.student.count({ where: { status: 'ACTIVE' } }),
      prisma.teacher.count({ where: { status: 'ACTIVE' } }),
      prisma.admissionApplication.count({ where: { status: 'PENDING' } }),
      prisma.payment.count({ where: { status: 'PENDING' } }),
      prisma.payment.aggregate({
        where: { status: 'APPROVED', reviewedAt: { gte: startOfMonth } },
        _sum: { amount: true },
      }),
      prisma.invoice.findMany({
        where: { status: { in: ['UNPAID', 'PARTIALLY_PAID', 'OVERDUE'] } },
        include: {
          student: {
            include: {
              enrollments: {
                where: { status: 'ACTIVE' },
                take: 1,
                include: { schoolClass: { select: { name: true, banglaName: true, order: true } } },
              },
            },
          },
        },
      }),
      prisma.payment.findMany({
        take: 6,
        orderBy: { createdAt: 'desc' },
        include: { student: { select: { fullName: true, studentCode: true } } },
      }),
    ]);

    const totalDues = openInvoices.reduce(
      (sum, inv) => sum + calculateDue(inv.totalAmount, inv.paidAmount),
      0
    );

    const duesByClassMap = new Map<string, { label: string; order: number; due: number; count: number }>();
    for (const inv of openInvoices) {
      const cls = inv.student.enrollments[0]?.schoolClass;
      const key = cls?.name || 'Other';
      const label = cls?.banglaName || cls?.name || 'অন্যান্য';
      const order = cls?.order ?? 99;
      if (!duesByClassMap.has(key)) {
        duesByClassMap.set(key, { label, order, due: 0, count: 0 });
      }
      const entry = duesByClassMap.get(key)!;
      entry.due = Number((entry.due + calculateDue(inv.totalAmount, inv.paidAmount)).toFixed(2));
      entry.count += 1;
    }

    const duesByClass = Array.from(duesByClassMap.values()).sort((a, b) => a.order - b.order);

    res.json({
      success: true,
      metrics: {
        activeStudents,
        activeTeachers,
        pendingAdmissions,
        pendingPaymentsCount,
        collectedThisMonth: toNumber(approvedThisMonth._sum.amount),
        totalDues: Number(totalDues.toFixed(2)),
      },
      duesByClass,
      recentPayments: recentPayments.map((p) => ({
        id: p.id,
        studentName: p.student.fullName,
        studentCode: p.student.studentCode,
        amount: toNumber(p.amount),
        method: p.method,
        trxId: p.trxId,
        status: p.status,
        createdAt: p.createdAt,
      })),
    });
  })
);

// GET /api/reports/audit-logs (ADMIN)
router.get(
  '/audit-logs',
  requireRole('ADMIN'),
  asyncHandler(async (req, res) => {
    const action = (req.query.action as string | undefined)?.trim();
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 30)));

    const where = action ? { action: { contains: action } } : {};
    const [total, logs] = await Promise.all([
      prisma.auditLog.count({ where }),
      prisma.auditLog.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    res.json({
      success: true,
      logs,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  })
);

export default router;
