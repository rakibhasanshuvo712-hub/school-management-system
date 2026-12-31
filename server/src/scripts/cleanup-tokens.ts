/**
 * Cron-ready cleanup for expired sessions and single-use tokens.
 * Academic, student, result, and financial records are NEVER deleted here.
 */
import '../config/env';
import { prisma } from '../config/prisma';

async function run() {
  const now = new Date();
  const [sessions, resets, verifications] = await Promise.all([
    prisma.session.deleteMany({ where: { expiresAt: { lt: now } } }),
    prisma.passwordResetToken.deleteMany({
      where: { OR: [{ expiresAt: { lt: now } }, { usedAt: { not: null } }] },
    }),
    prisma.emailVerificationToken.deleteMany({
      where: { OR: [{ expiresAt: { lt: now } }, { usedAt: { not: null } }] },
    }),
  ]);
  console.log(
    `[Cleanup] Removed sessions=${sessions.count}, resetTokens=${resets.count}, verifyTokens=${verifications.count}`
  );
}

run()
  .catch((err) => {
    console.error('[Cleanup] Error:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
