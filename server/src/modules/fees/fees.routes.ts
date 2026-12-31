import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/prisma';
import { asyncHandler, AppError } from '../../middleware/errorHandler';
import { requireAuth, requireRole } from '../../middleware/auth';
import { validate } from '../../middleware/validate';
import { calculateDue, toNumber } from '../../utils/money';
import { writeAuditLog } from '../../utils/audit';
import { generateMonthlyInvoices } from './fees.service';

const router = Router();
router.use(requireAuth);

// GET /api/fees/structures (ADMIN)
router.get(
  '/structures',
  requireRole('ADMIN'),
  asyncHandler(async (_req, res) => {
    const [feeTypes, structures, academicYears, classes] = await Promise.all([
      prisma.feeType.findMany({ orderBy: { name: 'asc' } }),
      prisma.feeStructure.findMany({
        include: {
          academicYear: { select: { id: true, name: true } },
          schoolClass: { select: { id: true, name: true, banglaName: true, order: true } },
          feeType: true,
        },
        orderBy: [{ schoolClass: { order: 'asc' } }],
      }),
      prisma.academicYear.findMany({ orderBy: { startDate: 'desc' } }),
      prisma.schoolClass.findMany({ orderBy: { order: 'asc' } }),
    ]);

    res.json({
      success: true,
      feeTypes,
      structures: structures.map((s) => ({ ...s, amount: toNumber(s.amount) })),
      academicYears,
      classes,
    });
  })
);

// POST /api/fees/structures (ADMIN)
router.post(
  '/structures',
  requireRole('ADMIN'),
  validate({
    body: z.object({
      academicYearId: z.string().min(1),
      classId: z.string().min(1),
      feeTypeId: z.string().min(1),
      amount: z.coerce.number().positive('ফি-এর পরিমাণ ০-এর বেশি হতে হবে').max(500000),
      dueDayOfMonth: z.coerce.number().int().min(1).max(28).default(10),
    }),
  }),
  asyncHandler(async (req, res) => {
    const { academicYearId, classId, feeTypeId, amount, dueDayOfMonth } = req.body;
    const structure = await prisma.feeStructure.upsert({
      where: { academicYearId_classId_feeTypeId: { academicYearId, classId, feeTypeId } },
      create: { academicYearId, classId, feeTypeId, amount, dueDayOfMonth },
      update: { amount, dueDayOfMonth, isActive: true },
      include: { schoolClass: true, feeType: true },
    });

    await writeAuditLog({
      actorId: req.user!.id,
      actorName: req.user!.name,
      action: 'FEE_STRUCTURE_UPDATED',
      entityType: 'FEE_STRUCTURE',
      entityId: structure.id,
      summary: `${structure.schoolClass.name} এর ${structure.feeType.name} নির্ধারণ: ৳${amount}`,
      ipAddress: req.ip,
    });

    res.status(201).json({
      success: true,
      message: 'ফি কাঠামো সংরক্ষিত হয়েছে।',
      structure: { ...structure, amount: toNumber(structure.amount) },
    });
  })
);

// POST /api/fees/generate-monthly (ADMIN)
router.post(
  '/generate-monthly',
  requireRole('ADMIN'),
  validate({
    body: z.object({
      academicYearId: z.string().min(1),
      billingPeriod: z.string().regex(/^\d{4}-\d{2}$/, 'মাসের ফরম্যাট YYYY-MM হতে হবে'),
      classId: z.string().optional().or(z.literal('')),
    }),
  }),
  asyncHandler(async (req, res) => {
    const { academicYearId, billingPeriod, classId } = req.body;
    const result = await generateMonthlyInvoices({
      academicYearId,
      billingPeriod,
      classId: classId || undefined,
      actorId: req.user!.id,
      actorName: req.user!.name,
      ipAddress: req.ip,
    });
    res.json({
      success: true,
      message: `${result.billingPeriod} মাসের ${result.createdCount}টি ইনভয়েস তৈরি হয়েছে (${result.skippedCount}টি ইতিমধ্যেই ছিল বা বাদ পড়েছে)।`,
      ...result,
    });
  })
);

// GET /api/fees/invoices (ADMIN sees all; STUDENT sees own only)
router.get(
  '/invoices',
  requireRole('ADMIN', 'STUDENT'),
  asyncHandler(async (req, res) => {
    const status = req.query.status as string | undefined;
    const search = (req.query.search as string | undefined)?.trim();
    const isStudent = req.user!.role === 'STUDENT';

    const invoices = await prisma.invoice.findMany({
      where: {
        ...(isStudent ? { studentId: req.user!.studentId! } : {}),
        ...(status && ['UNPAID', 'PARTIALLY_PAID', 'PAID', 'OVERDUE', 'CANCELLED'].includes(status)
          ? { status: status as 'UNPAID' | 'PARTIALLY_PAID' | 'PAID' | 'OVERDUE' | 'CANCELLED' }
          : {}),
        ...(search && !isStudent
          ? {
              OR: [
                { invoiceNumber: { contains: search } },
                { student: { fullName: { contains: search } } },
                { student: { studentCode: { contains: search } } },
              ],
            }
          : {}),
      },
      include: {
        student: {
          select: {
            id: true,
            studentCode: true,
            fullName: true,
            guardianPhone: true,
          },
        },
        feeType: { select: { name: true, banglaName: true } },
        academicYear: { select: { name: true } },
      },
      orderBy: [{ dueDate: 'asc' }, { createdAt: 'desc' }],
      take: 200,
    });

    const formatted = invoices.map((inv) => ({
      ...inv,
      totalAmount: toNumber(inv.totalAmount),
      paidAmount: toNumber(inv.paidAmount),
      dueAmount: calculateDue(inv.totalAmount, inv.paidAmount),
    }));

    const totalDue = formatted
      .filter((i) => i.status !== 'CANCELLED')
      .reduce((sum, i) => sum + i.dueAmount, 0);

    res.json({
      success: true,
      invoices: formatted,
      totalDue: Number(totalDue.toFixed(2)),
    });
  })
);

// GET /api/fees/my-summary (STUDENT only)
router.get(
  '/my-summary',
  requireRole('STUDENT'),
  asyncHandler(async (req, res) => {
    const studentId = req.user!.studentId!;
    const [invoices, pendingPayments, settings] = await Promise.all([
      prisma.invoice.findMany({
        where: { studentId, status: { not: 'CANCELLED' } },
      }),
      prisma.payment.findMany({
        where: { studentId, status: 'PENDING' },
      }),
      prisma.schoolSetting.findUnique({
        where: { id: 'default' },
        select: { bkashNumber: true, bkashAccountType: true, bkashInstructions: true },
      }),
    ]);

    const totalBilled = invoices.reduce((s, i) => s + toNumber(i.totalAmount), 0);
    const totalPaid = invoices.reduce((s, i) => s + toNumber(i.paidAmount), 0);
    const totalDue = Math.max(0, Number((totalBilled - totalPaid).toFixed(2)));
    const pendingAmount = pendingPayments.reduce((s, p) => s + toNumber(p.amount), 0);

    res.json({
      success: true,
      summary: {
        totalBilled: Number(totalBilled.toFixed(2)),
        totalPaid: Number(totalPaid.toFixed(2)),
        totalDue,
        pendingAmount: Number(pendingAmount.toFixed(2)),
        pendingCount: pendingPayments.length,
      },
      bkash: settings,
    });
  })
);

// POST /api/fees/invoices/:id/cancel (ADMIN)
router.post(
  '/invoices/:id/cancel',
  requireRole('ADMIN'),
  asyncHandler(async (req, res) => {
    const inv = await prisma.invoice.findUnique({ where: { id: String(req.params.id) } });
    if (!inv) throw new AppError('ইনভয়েস পাওয়া যায়নি।', 404, 'NOT_FOUND');
    if (toNumber(inv.paidAmount) > 0) {
      throw new AppError('আংশিক বা সম্পূর্ণ পরিশোধিত ইনভয়েস বাতিল করা যাবে না।', 400, 'ALREADY_PAID');
    }
    const updated = await prisma.invoice.update({
      where: { id: inv.id },
      data: { status: 'CANCELLED' },
    });
    res.json({ success: true, message: 'ইনভয়েস বাতিল করা হয়েছে।', invoice: updated });
  })
);

export default router;
