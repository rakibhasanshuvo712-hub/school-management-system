import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/prisma';
import { env, isResendConfigured } from '../../config/env';
import { asyncHandler, AppError } from '../../middleware/errorHandler';
import { validate } from '../../middleware/validate';
import { requireAuth, SESSION_COOKIE_NAME } from '../../middleware/auth';
import { authEmailLimiter, loginLimiter } from '../../middleware/rateLimit';
import {
  generateOpaqueToken,
  hashPassword,
  hashToken,
  verifyPassword,
} from '../../utils/crypto';
import { sendPasswordResetEmail, sendVerificationEmail } from '../../utils/email';
import { writeAuditLog } from '../../utils/audit';

const router = Router();

const loginSchema = z.object({
  identifier: z.string().trim().min(1, 'ইমেইল বা আইডি দিন'),
  password: z.string().min(1, 'পাসওয়ার্ড দিন'),
  expectedRole: z.enum(['ADMIN', 'TEACHER', 'STUDENT']).optional(),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'বর্তমান পাসওয়ার্ড দিন'),
  newPassword: z.string().min(8, 'নতুন পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে'),
});

const forgotPasswordSchema = z.object({
  identifier: z.string().trim().min(1, 'ইমেইল বা ইউজার আইডি দিন'),
});

const resetPasswordSchema = z.object({
  token: z.string().min(10, 'রিসেট টোকেন সঠিক নয়'),
  newPassword: z.string().min(8, 'নতুন পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে'),
});

const verifyEmailSchema = z.object({
  token: z.string().min(10, 'যাচাই টোকেন সঠিক নয়'),
});

function setSessionCookie(res: import('express').Response, token: string, expiresAt: Date): void {
  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.isProd,
    expires: expiresAt,
    path: '/',
  });
}

// POST /api/auth/login
router.post(
  '/login',
  loginLimiter,
  validate({ body: loginSchema }),
  asyncHandler(async (req, res) => {
    const { identifier, password, expectedRole } = req.body as z.infer<typeof loginSchema>;
    const normalized = identifier.trim();

    const user = await prisma.user.findFirst({
      where: {
        OR: [{ username: normalized }, { email: normalized.toLowerCase() }],
      },
      include: {
        student: { select: { id: true, studentCode: true, status: true, photoUrl: true } },
        teacher: { select: { id: true, employeeCode: true, status: true, photoUrl: true } },
      },
    });

    if (!user) {
      throw new AppError('ইউজার আইডি/ইমেইল অথবা পাসওয়ার্ড সঠিক নয়।', 401, 'INVALID_CREDENTIALS');
    }

    if (expectedRole && user.role !== expectedRole) {
      const roleBn =
        expectedRole === 'ADMIN' ? 'অ্যাডমিন' : expectedRole === 'TEACHER' ? 'শিক্ষক' : 'শিক্ষার্থী';
      throw new AppError(
        `এই অ্যাকাউন্টটি "${roleBn}" রোলের নয়। সঠিক লগইন ট্যাব নির্বাচন করুন।`,
        403,
        'ROLE_MISMATCH'
      );
    }

    if (user.status === 'BANNED') {
      throw new AppError(
        'আপনার অ্যাকাউন্টটি স্থগিত (Banned) করা হয়েছে। স্কুল অফিসে যোগাযোগ করুন।',
        403,
        'ACCOUNT_BANNED'
      );
    }
    if (user.status !== 'ACTIVE') {
      throw new AppError(
        'আপনার অ্যাকাউন্টটি নিষ্ক্রিয় রয়েছে। স্কুল অফিসে যোগাযোগ করুন।',
        403,
        'ACCOUNT_INACTIVE'
      );
    }

    const valid = await verifyPassword(password, user.passwordHash);
    if (!valid) {
      throw new AppError('ইউজার আইডি/ইমেইল অথবা পাসওয়ার্ড সঠিক নয়।', 401, 'INVALID_CREDENTIALS');
    }

    const rawToken = generateOpaqueToken(32);
    const expiresAt = new Date(Date.now() + env.SESSION_DAYS * 24 * 60 * 60 * 1000);

    await prisma.$transaction([
      prisma.session.create({
        data: {
          userId: user.id,
          tokenHash: hashToken(rawToken),
          userAgent: String(req.headers['user-agent'] || '').slice(0, 250),
          ipAddress: req.ip || null,
          expiresAt,
        },
      }),
      prisma.user.update({
        where: { id: user.id },
        data: { lastLoginAt: new Date() },
      }),
    ]);

    setSessionCookie(res, rawToken, expiresAt);

    res.json({
      success: true,
      message: 'সফলভাবে লগইন হয়েছে।',
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        name: user.name,
        role: user.role,
        emailVerifiedAt: user.emailVerifiedAt,
        mustChangePassword: user.mustChangePassword,
        studentId: user.student?.id ?? null,
        studentCode: user.student?.studentCode ?? null,
        teacherId: user.teacher?.id ?? null,
        employeeCode: user.teacher?.employeeCode ?? null,
        photoUrl: user.student?.photoUrl ?? user.teacher?.photoUrl ?? null,
      },
    });
  })
);

// POST /api/auth/logout
router.post(
  '/logout',
  asyncHandler(async (req, res) => {
    const rawToken = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    if (rawToken) {
      await prisma.session
        .deleteMany({ where: { tokenHash: hashToken(rawToken) } })
        .catch(() => undefined);
    }
    res.clearCookie(SESSION_COOKIE_NAME, { path: '/' });
    res.json({ success: true, message: 'লগআউট সম্পন্ন হয়েছে।' });
  })
);

// GET /api/auth/me
router.get(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    res.json({
      success: true,
      user: req.user,
      emailConfigured: isResendConfigured(),
    });
  })
);

// POST /api/auth/change-password
router.post(
  '/change-password',
  requireAuth,
  validate({ body: changePasswordSchema }),
  asyncHandler(async (req, res) => {
    const { currentPassword, newPassword } = req.body as z.infer<typeof changePasswordSchema>;
    const userId = req.user!.id;

    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new AppError('ব্যবহারকারী পাওয়া যায়নি।', 404, 'NOT_FOUND');

    const ok = await verifyPassword(currentPassword, user.passwordHash);
    if (!ok) {
      throw new AppError('বর্তমান পাসওয়ার্ডটি সঠিক নয়।', 400, 'INVALID_PASSWORD');
    }

    const newHash = await hashPassword(newPassword);
    const newSessionToken = generateOpaqueToken(32);
    const expiresAt = new Date(Date.now() + env.SESSION_DAYS * 24 * 60 * 60 * 1000);

    await prisma.$transaction([
      prisma.user.update({
        where: { id: userId },
        data: { passwordHash: newHash, mustChangePassword: false },
      }),
      // Invalidate all prior sessions
      prisma.session.deleteMany({ where: { userId } }),
      // Issue a fresh session for current device
      prisma.session.create({
        data: {
          userId,
          tokenHash: hashToken(newSessionToken),
          userAgent: String(req.headers['user-agent'] || '').slice(0, 250),
          ipAddress: req.ip || null,
          expiresAt,
        },
      }),
    ]);

    setSessionCookie(res, newSessionToken, expiresAt);

    res.json({
      success: true,
      message: 'পাসওয়ার্ড সফলভাবে পরিবর্তন করা হয়েছে।',
    });
  })
);

// POST /api/auth/forgot-password
router.post(
  '/forgot-password',
  authEmailLimiter,
  validate({ body: forgotPasswordSchema }),
  asyncHandler(async (req, res) => {
    const { identifier } = req.body as z.infer<typeof forgotPasswordSchema>;
    const normalized = identifier.trim();

    // Always return a generic message so account existence is never revealed
    const genericMessage =
      'যদি এই তথ্যটি আমাদের সিস্টেমে থাকে এবং ইমেইল যুক্ত থাকে, তবে পাসওয়ার্ড রিসেট লিংক পাঠানো হয়েছে।';

    const user = await prisma.user.findFirst({
      where: {
        status: 'ACTIVE',
        OR: [{ email: normalized.toLowerCase() }, { username: normalized }],
      },
    });

    if (!user || !user.email) {
      res.json({ success: true, message: genericMessage });
      return;
    }

    if (!isResendConfigured()) {
      res.status(503).json({
        success: false,
        code: 'EMAIL_NOT_CONFIGURED',
        message:
          'ইমেইল সার্ভিস এখনো কনফিগার করা হয়নি। জরুরি প্রয়োজনে স্কুল অ্যাডমিনের মাধ্যমে পাসওয়ার্ড রিসেট করুন।',
      });
      return;
    }

    const rawToken = generateOpaqueToken(32);
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000); // 30 minutes

    await prisma.$transaction([
      prisma.passwordResetToken.updateMany({
        where: { userId: user.id, usedAt: null },
        data: { usedAt: new Date() },
      }),
      prisma.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash: hashToken(rawToken),
          expiresAt,
        },
      }),
    ]);

    const settings = await prisma.schoolSetting.findUnique({ where: { id: 'default' } });
    await sendPasswordResetEmail({
      to: user.email,
      name: user.name,
      token: rawToken,
      schoolName: settings?.banglaName || settings?.schoolName,
    });

    res.json({ success: true, message: genericMessage });
  })
);

// POST /api/auth/reset-password
router.post(
  '/reset-password',
  authEmailLimiter,
  validate({ body: resetPasswordSchema }),
  asyncHandler(async (req, res) => {
    const { token, newPassword } = req.body as z.infer<typeof resetPasswordSchema>;
    const tokenHash = hashToken(token);

    const record = await prisma.passwordResetToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (!record || record.usedAt || record.expiresAt < new Date()) {
      throw new AppError(
        'রিসেট লিংকটির মেয়াদ শেষ হয়েছে অথবা এটি ইতিমধ্যেই ব্যবহৃত হয়েছে। অনুগ্রহ করে নতুন লিংক নিন।',
        400,
        'TOKEN_INVALID_OR_EXPIRED'
      );
    }

    if (record.user.status !== 'ACTIVE') {
      throw new AppError(
        'এই অ্যাকাউন্টটি নিষ্ক্রিয় বা স্থগিত। স্কুল অফিসে যোগাযোগ করুন।',
        403,
        'ACCOUNT_INACTIVE'
      );
    }

    const passwordHash = await hashPassword(newPassword);

    await prisma.$transaction([
      prisma.user.update({
        where: { id: record.userId },
        data: { passwordHash, mustChangePassword: false },
      }),
      prisma.passwordResetToken.update({
        where: { id: record.id },
        data: { usedAt: new Date() },
      }),
      // Invalidate ALL existing sessions after password reset
      prisma.session.deleteMany({ where: { userId: record.userId } }),
    ]);

    await writeAuditLog({
      actorId: record.userId,
      actorName: record.user.name,
      action: 'PASSWORD_RESET_SELF',
      entityType: 'USER',
      entityId: record.userId,
      summary: `${record.user.username} ইমেইল লিংকের মাধ্যমে পাসওয়ার্ড রিসেট করেছেন।`,
      ipAddress: req.ip,
    });

    res.clearCookie(SESSION_COOKIE_NAME, { path: '/' });
    res.json({
      success: true,
      message: 'পাসওয়ার্ড সফলভাবে রিসেট হয়েছে। এখন নতুন পাসওয়ার্ড দিয়ে লগইন করুন।',
    });
  })
);

// POST /api/auth/resend-verification
router.post(
  '/resend-verification',
  requireAuth,
  authEmailLimiter,
  asyncHandler(async (req, res) => {
    const user = await prisma.user.findUnique({ where: { id: req.user!.id } });
    if (!user || !user.email) {
      throw new AppError('এই অ্যাকাউন্টে কোনো ইমেইল যুক্ত নেই।', 400, 'NO_EMAIL');
    }
    if (user.emailVerifiedAt) {
      res.json({ success: true, message: 'আপনার ইমেইল ইতিমধ্যেই যাচাইকৃত।' });
      return;
    }

    if (!isResendConfigured()) {
      throw new AppError(
        'Resend ইমেইল সার্ভিস এখনো কনফিগার করা হয়নি। অ্যাডমিন .env ফাইলে RESEND_API_KEY ও EMAIL_FROM সেট করুন।',
        503,
        'EMAIL_NOT_CONFIGURED'
      );
    }

    const rawToken = generateOpaqueToken(32);
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

    await prisma.$transaction([
      prisma.emailVerificationToken.updateMany({
        where: { userId: user.id, usedAt: null },
        data: { usedAt: new Date() },
      }),
      prisma.emailVerificationToken.create({
        data: {
          userId: user.id,
          email: user.email,
          tokenHash: hashToken(rawToken),
          expiresAt,
        },
      }),
    ]);

    const settings = await prisma.schoolSetting.findUnique({ where: { id: 'default' } });
    const result = await sendVerificationEmail({
      to: user.email,
      name: user.name,
      token: rawToken,
      schoolName: settings?.banglaName || settings?.schoolName,
    });

    if (!result.sent) {
      throw new AppError(result.message, 502, 'EMAIL_SEND_FAILED');
    }

    res.json({ success: true, message: 'যাচাই ইমেইল পাঠানো হয়েছে। অনুগ্রহ করে ইনবক্স দেখুন।' });
  })
);

// POST /api/auth/verify-email
router.post(
  '/verify-email',
  authEmailLimiter,
  validate({ body: verifyEmailSchema }),
  asyncHandler(async (req, res) => {
    const { token } = req.body as z.infer<typeof verifyEmailSchema>;
    const tokenHash = hashToken(token);

    const record = await prisma.emailVerificationToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (!record || record.usedAt || record.expiresAt < new Date()) {
      throw new AppError(
        'ইমেইল যাচাই লিংকটির মেয়াদ শেষ হয়েছে অথবা এটি ইতিমধ্যেই ব্যবহৃত হয়েছে।',
        400,
        'TOKEN_INVALID_OR_EXPIRED'
      );
    }

    await prisma.$transaction([
      prisma.emailVerificationToken.update({
        where: { id: record.id },
        data: { usedAt: new Date() },
      }),
      prisma.user.update({
        where: { id: record.userId },
        data: { emailVerifiedAt: new Date(), email: record.email },
      }),
    ]);

    res.json({
      success: true,
      message: 'আপনার ইমেইল সফলভাবে যাচাই করা হয়েছে।',
    });
  })
);

export default router;
