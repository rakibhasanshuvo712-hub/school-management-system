import { prisma } from '../../config/prisma';
import { writeAuditLog } from '../../utils/audit';

export interface GenerateMonthlyInvoicesInput {
  academicYearId: string;
  billingPeriod: string; // "YYYY-MM"
  classId?: string;
  actorId?: string | null;
  actorName?: string | null;
  ipAddress?: string | null;
}

export interface GenerateMonthlyInvoicesResult {
  billingPeriod: string;
  createdCount: number;
  skippedCount: number;
}

/**
 * Idempotent monthly tuition invoice generator.
 * Reusable by both the Admin UI button and the cPanel cron script.
 * Running it twice for the same month will NOT create duplicate invoices.
 */
export async function generateMonthlyInvoices(
  input: GenerateMonthlyInvoicesInput
): Promise<GenerateMonthlyInvoicesResult> {
  const [yearStr, monthStr] = input.billingPeriod.split('-');
  const yearNum = Number(yearStr);
  const monthNum = Number(monthStr);

  const monthlyFeeType = await prisma.feeType.findUnique({
    where: { code: 'MONTHLY_TUITION' },
  });
  if (!monthlyFeeType) {
    throw new Error('MONTHLY_TUITION fee type is missing.');
  }

  const feeStructures = await prisma.feeStructure.findMany({
    where: {
      academicYearId: input.academicYearId,
      feeTypeId: monthlyFeeType.id,
      isActive: true,
      ...(input.classId ? { classId: input.classId } : {}),
    },
    include: { schoolClass: true },
  });

  const feeByClass = new Map(feeStructures.map((fs) => [fs.classId, fs]));

  const enrollments = await prisma.enrollment.findMany({
    where: {
      academicYearId: input.academicYearId,
      status: 'ACTIVE',
      student: { status: 'ACTIVE' },
      ...(input.classId ? { classId: input.classId } : {}),
    },
    include: {
      student: { select: { id: true, studentCode: true } },
    },
  });

  let createdCount = 0;
  let skippedCount = 0;

  await prisma.$transaction(async (tx) => {
    for (const enr of enrollments) {
      const fee = feeByClass.get(enr.classId);
      if (!fee) {
        skippedCount++;
        continue;
      }

      const existing = await tx.invoice.findUnique({
        where: {
          studentId_academicYearId_feeTypeId_billingPeriod: {
            studentId: enr.studentId,
            academicYearId: input.academicYearId,
            feeTypeId: monthlyFeeType.id,
            billingPeriod: input.billingPeriod,
          },
        },
      });

      if (existing) {
        skippedCount++;
        continue;
      }

      const dueDate = new Date(yearNum, monthNum - 1, Math.min(28, fee.dueDayOfMonth));
      const shortCode = enr.student.studentCode.replace(/[^A-Za-z0-9]/g, '').slice(-6);
      const invoiceNumber = `INV-${input.billingPeriod.replace('-', '')}-${shortCode}`;

      await tx.invoice.create({
        data: {
          invoiceNumber,
          studentId: enr.studentId,
          academicYearId: input.academicYearId,
          feeTypeId: monthlyFeeType.id,
          billingPeriod: input.billingPeriod,
          title: `মাসিক বেতন (${input.billingPeriod})`,
          totalAmount: fee.amount,
          paidAmount: 0,
          status: 'UNPAID',
          dueDate,
          items: {
            create: {
              feeTypeId: monthlyFeeType.id,
              description: `${monthlyFeeType.banglaName || monthlyFeeType.name} — ${input.billingPeriod}`,
              amount: fee.amount,
            },
          },
        },
      });
      createdCount++;
    }

    await writeAuditLog(
      {
        actorId: input.actorId ?? null,
        actorName: input.actorName ?? 'SYSTEM_CRON',
        action: 'MONTHLY_INVOICES_GENERATED',
        entityType: 'INVOICE',
        entityId: input.billingPeriod,
        summary: `${input.billingPeriod} মাসের ${createdCount}টি নতুন ইনভয়েস তৈরি হয়েছে (${skippedCount}টি স্কিপড)।`,
        ipAddress: input.ipAddress ?? null,
      },
      tx
    );
  });

  return { billingPeriod: input.billingPeriod, createdCount, skippedCount };
}
