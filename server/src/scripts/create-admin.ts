import { z } from 'zod';
import '../config/env';
import { prisma } from '../config/prisma';
import { hashPassword } from '../utils/crypto';
import { writeAuditLog } from '../utils/audit';

/**
 * Production-safe one-time real Admin account creator.
 * Never hardcodes or commits a password.
 *
 * Usage:
 *   ADMIN_USERNAME=principal ADMIN_EMAIL=principal@school.edu.bd ADMIN_NAME="Head Teacher" ADMIN_PASSWORD="StrongPassword#2026" npm run create-admin --prefix server
 */
const schema = z.object({
  ADMIN_USERNAME: z.string().trim().min(3, 'ADMIN_USERNAME must be at least 3 chars').max(60),
  ADMIN_EMAIL: z.string().trim().email('ADMIN_EMAIL must be a valid email'),
  ADMIN_NAME: z.string().trim().min(2, 'ADMIN_NAME is required').max(150),
  ADMIN_PASSWORD: z
    .string()
    .min(10, 'ADMIN_PASSWORD must be at least 10 characters for production safety'),
});

async function run() {
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    console.error('[CreateAdmin] Missing or invalid environment variables:');
    console.error(parsed.error.flatten().fieldErrors);
    console.error(
      '\nExample:\n  ADMIN_USERNAME=admin ADMIN_EMAIL=you@yourdomain.com ADMIN_NAME="Principal" ADMIN_PASSWORD="YourStrongPassword123" node server/dist/scripts/create-admin.js'
    );
    process.exit(1);
  }

  const { ADMIN_USERNAME, ADMIN_EMAIL, ADMIN_NAME, ADMIN_PASSWORD } = parsed.data;
  const passwordHash = await hashPassword(ADMIN_PASSWORD);

  const existing = await prisma.user.findFirst({
    where: { OR: [{ username: ADMIN_USERNAME }, { email: ADMIN_EMAIL.toLowerCase() }] },
  });

  if (existing) {
    const updated = await prisma.user.update({
      where: { id: existing.id },
      data: {
        username: ADMIN_USERNAME,
        email: ADMIN_EMAIL.toLowerCase(),
        name: ADMIN_NAME,
        role: 'ADMIN',
        status: 'ACTIVE',
        passwordHash,
        emailVerifiedAt: new Date(),
        mustChangePassword: false,
      },
    });
    await prisma.session.deleteMany({ where: { userId: updated.id } });
    await writeAuditLog({
      actorId: updated.id,
      actorName: updated.name,
      action: 'ADMIN_UPDATED_CLI',
      entityType: 'USER',
      entityId: updated.id,
      summary: `Real admin account (${updated.username}) password/details updated via CLI.`,
    });
    console.log(`[CreateAdmin] Updated existing admin account: ${updated.username} (${updated.email})`);
  } else {
    const created = await prisma.user.create({
      data: {
        username: ADMIN_USERNAME,
        email: ADMIN_EMAIL.toLowerCase(),
        name: ADMIN_NAME,
        role: 'ADMIN',
        status: 'ACTIVE',
        passwordHash,
        emailVerifiedAt: new Date(),
        mustChangePassword: false,
      },
    });
    await writeAuditLog({
      actorId: created.id,
      actorName: created.name,
      action: 'ADMIN_CREATED_CLI',
      entityType: 'USER',
      entityId: created.id,
      summary: `Real admin account (${created.username}) created via CLI.`,
    });
    console.log(`[CreateAdmin] Created real admin account: ${created.username} (${created.email})`);
  }
}

run()
  .catch((err) => {
    console.error('[CreateAdmin] Error:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
