import { Router } from 'express';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { asyncHandler, AppError } from '../../middleware/errorHandler';
import { requireAuth, requireRole } from '../../middleware/auth';
import { validate } from '../../middleware/validate';
import { paymentSubmitLimiter } from '../../middleware/rateLimit';
import { createImageUpload, publicUploadUrl } from '../../middleware/upload';
import { calculateDue, fromPaisa, toNumber, toPaisa } from '../../utils/money';
import { writeAuditLog } from '../../utils/audit';
import { streamReceiptPdf } from '../../utils/pdf';

const router = Router();
const screenshotUpload = createImageUpload('payments', 3);

router.use(requireAuth);

async function allocatePaymentToInvoices(
  tx: Prisma.TransactionClient,
  studentId: string,
  paymentId: string,
  amountPaisa: number,
  selectedInvoiceIds?: string[]
): Promise<{ allocatedPaisa: number; allocations: Array<{ invoiceId: string; amount: number }> }> {
  const unpaidInvoices = await tx.invoice.findMany({
    where: {
      studentId,
      status: { in: ['UNPAID', 'PARTIALLY_PAID', 'OVERDUE'] },
      ...(selectedInvoiceIds && selectedInvoiceIds.length > 0 ? { id: { in: selectedInvoiceIds } } : {}),
    },
    orderBy: [{ dueDate: 'asc' }, { createdAt: 'asc' }],
  });

  const totalDuePaisa = unpaidInvoices.reduce(
    (sum, inv) => sum + Math.max(0, toPaisa(inv.totalAmount) - toPaisa(inv.paidAmount)),
    0
  );

  if (totalDuePaisa === 0) {
    throw new AppError('এই শিক্ষার্থীর কোনো বকেয়া ইনভয়েস নেই।', 400, 'NO_DUES');
  }

  // Chosen v1 policy: block overpayment clearly rather than creating unallocated advance liability
  if (amountPaisa > totalDuePaisa) {
    throw new AppError(
      `জমাকৃত টাকা মোট বকেয়ার (৳${(totalDuePaisa / 100).toFixed(2)}) চেয়ে বেশি হতে পারবে না। অনুগ্রহ করে সঠিক পরিমাণ যাচাই করুন।`,
      400,
      'OVERPAYMENT_NOT_ALLOWED'
    );
  }

  let remainingPaisa = amountPaisa;
  const allocations: Array<{ invoiceId: string; amount: number }> = [];

  for (const inv of unpaidInvoices) {
    if (remainingPaisa <= 0) break;
    const invTotalPaisa = toPaisa(inv.totalAmount);
    const invPaidPaisa = toPaisa(inv.paidAmount);
    const invDuePaisa = invTotalPaisa - invPaidPaisa;
    if (invDuePaisa <= 0) continue;

    const allocPaisa = Math.min(remainingPaisa, invDuePaisa);
    const newPaidPaisa = invPaidPaisa + allocPaisa;
    const newStatus = newPaidPaisa >= invTotalPaisa ? 'PAID' : 'PARTIALLY_PAID';

    await tx.paymentAllocation.create({
      data: {
        paymentId,
        invoiceId: inv.id,
        amount: fromPaisa(allocPaisa),
      },
    });

    await tx.invoice.update({
      where: { id: inv.id },
      data: {
        paidAmount: fromPaisa(newPaidPaisa),
        status: newStatus,
      },
    });

    allocations.push({ invoiceId: inv.id, amount: Number((allocPaisa / 100).toFixed(2)) });
    remainingPaisa -= allocPaisa;
  }

  return { allocatedPaisa: amountPaisa - remainingPaisa, allocations };
}

// POST /api/payments/bkash-claim (STUDENT only)
router.post(
  '/bkash-claim',
  requireRole('STUDENT'),
  paymentSubmitLimiter,
  screenshotUpload.single('screenshot'),
  validate({
    body: z.object({
      amount: z.coerce.number().positive('টাকার পরিমাণ ০-এর বেশি হতে হবে').max(500000),
      senderNumber: z.string().trim().min(11, 'সঠিক bKash নম্বর দিন (কমপক্ষে ১১ ডিজিট)').max(20),
      trxId: z
        .string()
        .trim()
        .min(5, 'সঠিক bKash TrxID দিন')
        .max(60)
        .transform((v) => v.toUpperCase()),
      paidAt: z.string().optional(),
      referenceNote: z.string().trim().max(200).optional().or(z.literal('')),
    }),
  }),
  asyncHandler(async (req, res) => {
    const studentId = req.user!.studentId!;
    const { amount, senderNumber, trxId, paidAt, referenceNote } = req.body;

    // Friendly early check for duplicate TrxID (DB unique constraint also enforces this)
    const duplicate = await prisma.payment.findUnique({ where: { trxId } });
    if (duplicate) {
      throw new AppError(
        'এই bKash TrxID ইতিমধ্যেই জমা দেওয়া হয়েছে। অনুগ্রহ করে সঠিক TrxID দিন।',
        409,
        'DUPLICATE_TRX_ID'
      );
    }

    const screenshotUrl = req.file ? publicUploadUrl('payments', req.file.filename) : null;

    const payment = await prisma.payment.create({
      data: {
        studentId,
        method: 'BKASH_MANUAL',
        amount,
        senderNumber,
        trxId,
        paidAt: paidAt ? new Date(paidAt) : new Date(),
        screenshotUrl,
        referenceNote: referenceNote || null,
        status: 'PENDING',
      },
    });

    if (req.file && screenshotUrl) {
      await prisma.uploadedFile.create({
        data: {
          originalName: req.file.originalname.slice(0, 190),
          storedName: req.file.filename,
          mimeType: req.file.mimetype,
          sizeBytes: req.file.size,
          category: 'payments',
          url: screenshotUrl,
          uploadedById: req.user!.id,
        },
      });
    }

    res.status(201).json({
      success: true,
      message:
        'আপনার bKash পেমেন্ট তথ্য জমা হয়েছে (Pending)। অ্যাডমিন যাচাই করে অনুমোদন করলে বকেয়া কমে যাবে।',
      payment: { ...payment, amount: toNumber(payment.amount) },
    });
  })
);

// POST /api/payments/cash (ADMIN only — instant approval + allocation)
router.post(
  '/cash',
  requireRole('ADMIN'),
  validate({
    body: z.object({
      studentId: z.string().min(1),
      amount: z.coerce.number().positive('টাকার পরিমাণ ০-এর বেশি হতে হবে').max(500000),
      referenceNote: z.string().trim().max(200).optional().or(z.literal('')),
      invoiceIds: z.array(z.string()).optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const { studentId, amount, referenceNote, invoiceIds } = req.body;
    const amountPaisa = toPaisa(amount);

    const payment = await prisma.$transaction(async (tx) => {
      const student = await tx.student.findUnique({ where: { id: studentId } });
      if (!student) throw new AppError('শিক্ষার্থী পাওয়া যায়নি।', 404, 'NOT_FOUND');

      const count = await tx.payment.count({ where: { status: 'APPROVED' } });
      const receiptNumber = `RCP-${new Date().getFullYear()}-${String(count + 1).padStart(5, '0')}`;

      const created = await tx.payment.create({
        data: {
          studentId,
          method: 'CASH',
          amount: fromPaisa(amountPaisa),
          referenceNote: referenceNote || 'অফিস ক্যাশ পেমেন্ট',
          status: 'APPROVED',
          receiptNumber,
          reviewedById: req.user!.id,
          reviewedAt: new Date(),
        },
      });

      await allocatePaymentToInvoices(tx, studentId, created.id, amountPaisa, invoiceIds);

      await writeAuditLog(
        {
          actorId: req.user!.id,
          actorName: req.user!.name,
          action: 'CASH_PAYMENT_RECORDED',
          entityType: 'PAYMENT',
          entityId: created.id,
          summary: `${student.fullName} (${student.studentCode}) এর ৳${amount} ক্যাশ পেমেন্ট এন্ট্রি করা হয়েছে। রসিদ: ${receiptNumber}`,
          ipAddress: req.ip,
        },
        tx
      );

      return created;
    });

    res.status(201).json({
      success: true,
      message: 'ক্যাশ পেমেন্ট সফলভাবে এন্ট্রি এবং অনুমোদিত হয়েছে।',
      payment: { ...payment, amount: toNumber(payment.amount) },
    });
  })
);

// GET /api/payments (ADMIN sees all; STUDENT sees own only)
router.get(
  '/',
  requireRole('ADMIN', 'STUDENT'),
  asyncHandler(async (req, res) => {
    const status = req.query.status as string | undefined;
    const search = (req.query.search as string | undefined)?.trim();
    const isStudent = req.user!.role === 'STUDENT';

    const payments = await prisma.payment.findMany({
      where: {
        ...(isStudent ? { studentId: req.user!.studentId! } : {}),
        ...(status && ['PENDING', 'APPROVED', 'REJECTED'].includes(status)
          ? { status: status as 'PENDING' | 'APPROVED' | 'REJECTED' }
          : {}),
        ...(search && !isStudent
          ? {
              OR: [
                { trxId: { contains: search } },
                { senderNumber: { contains: search } },
                { receiptNumber: { contains: search } },
                { student: { fullName: { contains: search } } },
                { student: { studentCode: { contains: search } } },
              ],
            }
          : {}),
      },
      include: {
        student: { select: { id: true, studentCode: true, fullName: true, guardianPhone: true } },
        reviewedBy: { select: { name: true } },
        allocations: {
          include: { invoice: { select: { invoiceNumber: true, title: true } } },
        },
      },
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
      take: 200,
    });

    res.json({
      success: true,
      payments: payments.map((p) => ({
        ...p,
        amount: toNumber(p.amount),
        allocations: p.allocations.map((a) => ({ ...a, amount: toNumber(a.amount) })),
      })),
    });
  })
);

// POST /api/payments/:id/approve (ADMIN)
router.post(
  '/:id/approve',
  requireRole('ADMIN'),
  validate({
    body: z.object({
      invoiceIds: z.array(z.string()).optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const paymentId = String(req.params.id);
    const invoiceIds = (req.body as { invoiceIds?: string[] } | undefined)?.invoiceIds;

    const updated = await prisma.$transaction(async (tx) => {
      const payment = await tx.payment.findUnique({
        where: { id: paymentId },
        include: { student: true },
      });
      if (!payment) throw new AppError('পেমেন্ট রেকর্ড পাওয়া যায়নি।', 404, 'NOT_FOUND');
      if (payment.status !== 'PENDING') {
        throw new AppError('এই পেমেন্টটি ইতিমধ্যেই যাচাই করা হয়েছে।', 400, 'ALREADY_REVIEWED');
      }

      const amountPaisa = toPaisa(payment.amount);
      await allocatePaymentToInvoices(tx, payment.studentId, payment.id, amountPaisa, invoiceIds);

      const approvedCount = await tx.payment.count({ where: { status: 'APPROVED' } });
      const receiptNumber = `RCP-${new Date().getFullYear()}-${String(approvedCount + 1).padStart(5, '0')}`;

      const approved = await tx.payment.update({
        where: { id: payment.id },
        data: {
          status: 'APPROVED',
          receiptNumber,
          reviewedById: req.user!.id,
          reviewedAt: new Date(),
        },
      });

      await writeAuditLog(
        {
          actorId: req.user!.id,
          actorName: req.user!.name,
          action: 'PAYMENT_APPROVED',
          entityType: 'PAYMENT',
          entityId: payment.id,
          summary: `${payment.student.fullName} এর ৳${toNumber(payment.amount)} পেমেন্ট অনুমোদিত (TrxID: ${payment.trxId || 'N/A'}, রসিদ: ${receiptNumber})।`,
          ipAddress: req.ip,
        },
        tx
      );

      return approved;
    });

    res.json({
      success: true,
      message: `পেমেন্ট অনুমোদিত হয়েছে এবং রসিদ নম্বর ${updated.receiptNumber} তৈরি হয়েছে।`,
      payment: { ...updated, amount: toNumber(updated.amount) },
    });
  })
);

// POST /api/payments/:id/reject (ADMIN)
router.post(
  '/:id/reject',
  requireRole('ADMIN'),
  validate({
    body: z.object({
      reason: z.string().trim().min(3, 'বাতিলের কারণ লিখুন').max(500),
    }),
  }),
  asyncHandler(async (req, res) => {
    const paymentId = String(req.params.id);
    const { reason } = req.body as { reason: string };

    const payment = await prisma.payment.findUnique({
      where: { id: paymentId },
      include: { student: true },
    });
    if (!payment) throw new AppError('পেমেন্ট রেকর্ড পাওয়া যায়নি।', 404, 'NOT_FOUND');
    if (payment.status !== 'PENDING') {
      throw new AppError('এই পেমেন্টটি ইতিমধ্যেই যাচাই করা হয়েছে।', 400, 'ALREADY_REVIEWED');
    }

    await prisma.$transaction([
      prisma.payment.update({
        where: { id: paymentId },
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
          action: 'PAYMENT_REJECTED',
          entityType: 'PAYMENT',
          entityId: paymentId,
          summary: `${payment.student.fullName} এর ৳${toNumber(payment.amount)} পেমেন্ট বাতিল করা হয়েছে।`,
          metadata: { reason, trxId: payment.trxId },
          ipAddress: req.ip,
        },
      }),
    ]);

    res.json({ success: true, message: 'পেমেন্টটি বাতিল করা হয়েছে। বকেয়া অপরিবর্তিত রয়েছে।' });
  })
);

// GET /api/payments/:id/receipt (PDF — ADMIN or owning STUDENT, APPROVED only)
router.get(
  '/:id/receipt',
  requireRole('ADMIN', 'STUDENT'),
  asyncHandler(async (req, res) => {
    const payment = await prisma.payment.findUnique({
      where: { id: String(req.params.id) },
      include: {
        student: {
          include: {
            enrollments: {
              orderBy: { createdAt: 'desc' },
              take: 1,
              include: { schoolClass: true, section: true },
            },
          },
        },
        allocations: {
          include: { invoice: { select: { invoiceNumber: true, title: true } } },
        },
      },
    });

    if (!payment) throw new AppError('পেমেন্ট পাওয়া যায়নি।', 404, 'NOT_FOUND');
    if (req.user!.role === 'STUDENT' && payment.studentId !== req.user!.studentId) {
      throw new AppError('আপনি অন্য শিক্ষার্থীর রসিদ ডাউনলোড করতে পারবেন না।', 403, 'FORBIDDEN');
    }
    if (payment.status !== 'APPROVED' || !payment.receiptNumber) {
      throw new AppError('শুধুমাত্র অনুমোদিত পেমেন্টের রসিদ ডাউনলোড করা যায়।', 400, 'RECEIPT_UNAVAILABLE');
    }

    const settings = await prisma.schoolSetting.findUnique({ where: { id: 'default' } });
    const latestEnr = payment.student.enrollments[0];

    await streamReceiptPdf(res, {
      schoolName: settings?.schoolName || 'Sobujpata Biddyapith',
      schoolAddress: settings?.address,
      schoolPhone: settings?.phone,
      receiptNumber: payment.receiptNumber,
      studentName: payment.student.fullName,
      studentCode: payment.student.studentCode,
      className: latestEnr?.schoolClass.name,
      sectionName: latestEnr?.section.name,
      method: payment.method,
      amount: toNumber(payment.amount),
      senderNumber: payment.senderNumber,
      trxId: payment.trxId,
      paidAt: payment.paidAt,
      approvedAt: payment.reviewedAt,
      allocations: payment.allocations.map((a) => ({
        invoiceNumber: a.invoice.invoiceNumber,
        title: a.invoice.title,
        amount: toNumber(a.amount),
      })),
    });
  })
);

export default router;
