import { NextFunction, Request, Response } from 'express';
import { Prisma } from '@prisma/client';
import { ZodError } from 'zod';
import { env } from '../config/env';

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(message: string, statusCode = 400, code = 'BAD_REQUEST', details?: unknown) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    Object.setPrototypeOf(this, AppError.prototype);
  }
}

export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>
) {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

export function notFoundHandler(_req: Request, res: Response): void {
  res.status(404).json({
    success: false,
    code: 'NOT_FOUND',
    message: 'অনুরোধকৃত রিসোর্সটি পাওয়া যায়নি।',
  });
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      success: false,
      code: err.code,
      message: err.message,
      ...(err.details !== undefined ? { details: err.details } : {}),
    });
    return;
  }

  if (err instanceof ZodError) {
    res.status(400).json({
      success: false,
      code: 'VALIDATION_ERROR',
      message: 'প্রদত্ত তথ্য সঠিক নয়। অনুগ্রহ করে ফর্মটি পুনরায় যাচাই করুন।',
      details: err.flatten().fieldErrors,
    });
    return;
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      const target = Array.isArray(err.meta?.target) ? err.meta.target.join(', ') : 'রেকর্ড';
      const isTrx = String(target).toLowerCase().includes('trxid');
      res.status(409).json({
        success: false,
        code: isTrx ? 'DUPLICATE_TRX_ID' : 'DUPLICATE_ENTRY',
        message: isTrx
          ? 'এই bKash TrxID ইতিমধ্যেই জমা দেওয়া হয়েছে। অনুগ্রহ করে সঠিক TrxID দিন।'
          : 'একই তথ্য দিয়ে ইতিমধ্যেই একটি রেকর্ড রয়েছে।',
      });
      return;
    }
    if (err.code === 'P2025') {
      res.status(404).json({
        success: false,
        code: 'NOT_FOUND',
        message: 'সংশ্লিষ্ট তথ্যটি পাওয়া যায়নি।',
      });
      return;
    }
  }

  if (!env.isProd) {
    console.error('[ServerError]', err);
  }

  res.status(500).json({
    success: false,
    code: 'INTERNAL_ERROR',
    message: 'সার্ভারে একটি সমস্যা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।',
  });
}
