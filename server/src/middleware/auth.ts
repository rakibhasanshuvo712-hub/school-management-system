import { NextFunction, Request, Response } from 'express';
import { Role, UserStatus } from '@prisma/client';
import { prisma } from '../config/prisma';
import { hashToken } from '../utils/crypto';
import { AppError } from './errorHandler';

export const SESSION_COOKIE_NAME = 'school_session';

export interface AuthUser {
  id: string;
  username: string;
  email: string | null;
  name: string;
  role: Role;
  status: UserStatus;
  emailVerifiedAt: Date | null;
  mustChangePassword: boolean;
  studentId: string | null;
  teacherId: string | null;
  studentCode: string | null;
  employeeCode: string | null;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
      sessionId?: string;
    }
  }
}

export async function requireAuth(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const rawToken = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    if (!rawToken) {
      throw new AppError('অনুগ্রহ করে প্রথমে লগইন করুন।', 401, 'UNAUTHORIZED');
    }

    const tokenHash = hashToken(rawToken);
    const session = await prisma.session.findUnique({
      where: { tokenHash },
      include: {
        user: {
          include: {
            student: { select: { id: true, studentCode: true, status: true } },
            teacher: { select: { id: true, employeeCode: true, status: true } },
          },
        },
      },
    });

    if (!session || session.expiresAt < new Date()) {
      if (session) {
        await prisma.session.delete({ where: { id: session.id } }).catch(() => undefined);
      }
      throw new AppError('আপনার সেশনের মেয়াদ শেষ হয়েছে। অনুগ্রহ করে আবার লগইন করুন।', 401, 'SESSION_EXPIRED');
    }

    if (session.user.status !== 'ACTIVE') {
      throw new AppError(
        'আপনার অ্যাকাউন্টটি নিষ্ক্রিয় বা স্থগিত করা হয়েছে। কর্তৃপক্ষের সাথে যোগাযোগ করুন।',
        403,
        'ACCOUNT_INACTIVE'
      );
    }

    req.sessionId = session.id;
    req.user = {
      id: session.user.id,
      username: session.user.username,
      email: session.user.email,
      name: session.user.name,
      role: session.user.role,
      status: session.user.status,
      emailVerifiedAt: session.user.emailVerifiedAt,
      mustChangePassword: session.user.mustChangePassword,
      studentId: session.user.student?.id ?? null,
      teacherId: session.user.teacher?.id ?? null,
      studentCode: session.user.student?.studentCode ?? null,
      employeeCode: session.user.teacher?.employeeCode ?? null,
    };

    next();
  } catch (err) {
    next(err);
  }
}

export function requireRole(...roles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError('অনুগ্রহ করে প্রথমে লগইন করুন।', 401, 'UNAUTHORIZED'));
      return;
    }
    if (!roles.includes(req.user.role)) {
      next(new AppError('এই কাজটি করার অনুমতি আপনার নেই।', 403, 'FORBIDDEN'));
      return;
    }
    next();
  };
}
