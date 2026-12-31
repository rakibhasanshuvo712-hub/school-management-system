import { Prisma } from '@prisma/client';

/**
 * Converts a Prisma Decimal, number, or string into a safe rounded 2-decimal number
 * for JSON responses and arithmetic via integer paisa.
 */
export function toNumber(value: Prisma.Decimal | number | string | null | undefined): number {
  if (value === null || value === undefined) return 0;
  if (typeof value === 'number') return Number(value.toFixed(2));
  return Number(new Prisma.Decimal(value).toFixed(2));
}

export function toPaisa(value: Prisma.Decimal | number | string): number {
  return Math.round(toNumber(value) * 100);
}

export function fromPaisa(paisa: number): Prisma.Decimal {
  return new Prisma.Decimal((paisa / 100).toFixed(2));
}

export function calculateDue(
  totalAmount: Prisma.Decimal | number | string,
  paidAmount: Prisma.Decimal | number | string
): number {
  const diffPaisa = Math.max(0, toPaisa(totalAmount) - toPaisa(paidAmount));
  return Number((diffPaisa / 100).toFixed(2));
}

export function formatBDT(value: Prisma.Decimal | number | string): string {
  return `৳${toNumber(value).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function calculateGrade(marks: number, fullMarks: number, passMarks: number): {
  grade: string;
  gpa: number;
  isPassed: boolean;
} {
  if (marks < passMarks) {
    return { grade: 'F', gpa: 0.0, isPassed: false };
  }
  const pct = fullMarks > 0 ? (marks / fullMarks) * 100 : 0;
  if (pct >= 80) return { grade: 'A+', gpa: 5.0, isPassed: true };
  if (pct >= 70) return { grade: 'A', gpa: 4.0, isPassed: true };
  if (pct >= 60) return { grade: 'A-', gpa: 3.5, isPassed: true };
  if (pct >= 50) return { grade: 'B', gpa: 3.0, isPassed: true };
  if (pct >= 40) return { grade: 'C', gpa: 2.0, isPassed: true };
  return { grade: 'D', gpa: 1.0, isPassed: true };
}
