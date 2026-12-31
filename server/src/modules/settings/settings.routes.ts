import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/prisma';
import { asyncHandler } from '../../middleware/errorHandler';
import { requireAuth, requireRole } from '../../middleware/auth';
import { validate } from '../../middleware/validate';
import { createImageUpload, publicUploadUrl } from '../../middleware/upload';
import { writeAuditLog } from '../../utils/audit';

const router = Router();
const logoUpload = createImageUpload('branding', 2);

const settingsSchema = z.object({
  schoolName: z.string().trim().min(2).max(180),
  banglaName: z.string().trim().min(2).max(180),
  tagline: z.string().trim().max(255).optional().or(z.literal('')),
  address: z.string().trim().max(500).optional().or(z.literal('')),
  phone: z.string().trim().max(40).optional().or(z.literal('')),
  email: z.string().trim().email().optional().or(z.literal('')),
  officeHours: z.string().trim().max(120).optional().or(z.literal('')),
  eiin: z.string().trim().max(40).optional().or(z.literal('')),
  bkashNumber: z.string().trim().max(30).optional().or(z.literal('')),
  bkashAccountType: z.string().trim().max(40).optional().or(z.literal('')),
  bkashInstructions: z.string().trim().max(1000).optional().or(z.literal('')),
  admissionNotice: z.string().trim().max(1500).optional().or(z.literal('')),
  aboutText: z.string().trim().max(2500).optional().or(z.literal('')),
  showGpa: z.boolean().optional(),
  showClassPosition: z.boolean().optional(),
});

// GET /api/settings (authenticated users get payment info; admin gets all)
router.get(
  '/',
  requireAuth,
  asyncHandler(async (_req, res) => {
    const settings = await prisma.schoolSetting.findUnique({ where: { id: 'default' } });
    res.json({ success: true, settings });
  })
);

// PUT /api/settings (ADMIN only)
router.put(
  '/',
  requireAuth,
  requireRole('ADMIN'),
  validate({ body: settingsSchema }),
  asyncHandler(async (req, res) => {
    const data = req.body as z.infer<typeof settingsSchema>;
    const settings = await prisma.schoolSetting.upsert({
      where: { id: 'default' },
      create: {
        id: 'default',
        schoolName: data.schoolName,
        banglaName: data.banglaName,
        tagline: data.tagline || null,
        address: data.address || null,
        phone: data.phone || null,
        email: data.email || null,
        officeHours: data.officeHours || null,
        eiin: data.eiin || null,
        bkashNumber: data.bkashNumber || null,
        bkashAccountType: data.bkashAccountType || null,
        bkashInstructions: data.bkashInstructions || null,
        admissionNotice: data.admissionNotice || null,
        aboutText: data.aboutText || null,
        showGpa: data.showGpa ?? true,
        showClassPosition: data.showClassPosition ?? false,
      },
      update: {
        schoolName: data.schoolName,
        banglaName: data.banglaName,
        tagline: data.tagline || null,
        address: data.address || null,
        phone: data.phone || null,
        email: data.email || null,
        officeHours: data.officeHours || null,
        eiin: data.eiin || null,
        bkashNumber: data.bkashNumber || null,
        bkashAccountType: data.bkashAccountType || null,
        bkashInstructions: data.bkashInstructions || null,
        admissionNotice: data.admissionNotice || null,
        aboutText: data.aboutText || null,
        showGpa: data.showGpa,
        showClassPosition: data.showClassPosition,
      },
    });

    await writeAuditLog({
      actorId: req.user!.id,
      actorName: req.user!.name,
      action: 'SETTINGS_UPDATED',
      entityType: 'SCHOOL_SETTING',
      entityId: 'default',
      summary: 'স্কুল সেটিংস ও পেমেন্ট তথ্য আপডেট করা হয়েছে।',
      ipAddress: req.ip,
    });

    res.json({ success: true, message: 'স্কুল সেটিংস সফলভাবে সংরক্ষণ করা হয়েছে।', settings });
  })
);

// POST /api/settings/logo (ADMIN only)
router.post(
  '/logo',
  requireAuth,
  requireRole('ADMIN'),
  logoUpload.single('logo'),
  asyncHandler(async (req, res) => {
    if (!req.file) {
      res.status(400).json({ success: false, message: 'লোগো ফাইল নির্বাচন করুন।' });
      return;
    }
    const logoUrl = publicUploadUrl('branding', req.file.filename);
    const settings = await prisma.schoolSetting.update({
      where: { id: 'default' },
      data: { logoUrl },
    });
    res.json({ success: true, message: 'স্কুল লোগো আপলোড সম্পন্ন হয়েছে।', logoUrl: settings.logoUrl });
  })
);

export default router;
