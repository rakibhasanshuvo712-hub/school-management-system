/**
 * Cron-ready monthly tuition invoice generator.
 * Usage: node server/dist/scripts/monthly-invoices.js [YYYY-MM]
 */
import '../config/env';
import { prisma } from '../config/prisma';
import { generateMonthlyInvoices } from '../modules/fees/fees.service';

async function run() {
  const billingPeriod = process.argv[2] || new Date().toISOString().slice(0, 7);
  const currentYear = await prisma.academicYear.findFirst({
    where: { isCurrent: true, isArchived: false },
  });
  if (!currentYear) {
    console.log('No active academic year found. Exiting.');
    return;
  }

  const result = await generateMonthlyInvoices({
    academicYearId: currentYear.id,
    billingPeriod,
    actorName: 'CRON_JOB',
  });
  console.log(
    `[MonthlyInvoices] ${result.billingPeriod}: created=${result.createdCount}, skipped=${result.skippedCount}`
  );
}

run()
  .catch((err) => {
    console.error('[MonthlyInvoices] Error:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
