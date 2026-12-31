import { execSync } from 'child_process';
import '../config/env';

function run(cmd: string) {
  console.log(`[Boot] Running: ${cmd}`);
  execSync(cmd, { stdio: 'inherit', env: process.env });
}

async function boot() {
  // Retry prisma db push briefly in case MySQL container is still warming up
  let pushed = false;
  for (let attempt = 1; attempt <= 6; attempt++) {
    try {
      run('npx prisma db push --skip-generate');
      pushed = true;
      break;
    } catch {
      console.log(`[Boot] Database not ready yet (attempt ${attempt}/6). Retrying in 4s...`);
      await new Promise((r) => setTimeout(r, 4000));
    }
  }

  if (!pushed) {
    console.error('[Boot] Failed to push Prisma schema to MySQL.');
    process.exit(1);
  }

  if (process.env.RUN_DEMO_SEED === 'true') {
    try {
      run('npx tsx prisma/seed.ts');
    } catch (err) {
      console.error('[Boot] Demo seed warning:', err);
    }
  }

  console.log('[Boot] Starting Express server...');
  await import('../server');
}

boot().catch((err) => {
  console.error('[Boot] Fatal error:', err);
  process.exit(1);
});
