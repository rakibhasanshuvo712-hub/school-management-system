import multer from 'multer';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { env } from '../config/env';
import { AppError } from './errorHandler';

const ALLOWED_MIME: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

function ensureDir(dir: string): void {
  try {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  } catch {
    // Read-only serverless filesystem fallback handled gracefully
  }
}

export function createImageUpload(category: 'students' | 'payments' | 'admissions' | 'branding', maxMb = 2) {
  const targetDir = path.join(env.uploadRoot, category);
  ensureDir(targetDir);

  const storage = multer.diskStorage({
    destination: (_req, _file, cb) => {
      ensureDir(targetDir);
      cb(null, targetDir);
    },
    filename: (_req, file, cb) => {
      const ext = ALLOWED_MIME[file.mimetype];
      if (!ext) {
        cb(new AppError('শুধুমাত্র JPG, PNG বা WebP ছবি আপলোড করা যাবে।', 400, 'INVALID_FILE_TYPE'), '');
        return;
      }
      const unique = `${Date.now()}-${crypto.randomBytes(12).toString('hex')}${ext}`;
      cb(null, unique);
    },
  });

  return multer({
    storage,
    limits: {
      fileSize: maxMb * 1024 * 1024,
      files: 1,
    },
    fileFilter: (_req, file, cb) => {
      if (!ALLOWED_MIME[file.mimetype]) {
        cb(new AppError('শুধুমাত্র JPG, PNG বা WebP ছবি আপলোড করা যাবে।', 400, 'INVALID_FILE_TYPE'));
        return;
      }
      cb(null, true);
    },
  });
}

export function publicUploadUrl(category: string, filename: string): string {
  return `/uploads/${category}/${filename}`;
}
