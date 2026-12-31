import dotenv from 'dotenv';
import path from 'path';
import { z } from 'zod';

// Load root .env first, then server/.env as fallback
dotenv.config({ path: path.resolve(process.cwd(), '.env') });
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  APP_URL: z.string().default('http://localhost:5173'),
  DATABASE_URL: z.string().min(1).default('postgresql://postgres:postgres@localhost:5432/school_management'),
  SESSION_SECRET: z.string().min(16).default('dev-only-change-me-in-production-secret'),
  SESSION_DAYS: z.coerce.number().int().positive().max(90).default(7),
  CORS_ORIGINS: z.string().optional(),
  UPLOAD_DIR: z.string().default('./uploads'),
  RESEND_API_KEY: z.string().optional(),
  EMAIL_FROM: z.string().optional(),
  SMS_PROVIDER: z.string().optional(),
  SMS_API_KEY: z.string().optional(),
  SMS_SENDER_ID: z.string().optional(),
  CRON_SECRET: z.string().optional(),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = {
  ...parsed.data,
  isProd: parsed.data.NODE_ENV === 'production' || Boolean(process.env.VERCEL),
  uploadRoot: process.env.VERCEL
    ? '/tmp/school-uploads'
    : path.resolve(process.cwd(), parsed.data.UPLOAD_DIR || './uploads'),
  allowedOrigins: (parsed.data.CORS_ORIGINS || parsed.data.APP_URL || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean),
};

export function isResendConfigured(): boolean {
  const key = env.RESEND_API_KEY?.trim();
  const from = env.EMAIL_FROM?.trim();
  return Boolean(
    key &&
      key !== 'your_resend_api_key_here' &&
      from &&
      from.includes('@')
  );
}
