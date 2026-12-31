import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/prisma';
import { asyncHandler, AppError } from '../../middleware/errorHandler';
import { validate } from '../../middleware/validate';
import { admissionLimiter } from '../../middleware/rateLimit';
import { createImageUpload, publicUploadUrl } from '../../middleware/upload';

const router = Router();
const admissionPhotoUpload = createImageUpload('admissions', 2);

const admissionSchema = z.object({
  desiredClassId: z.string().min(1, 'শ্রেণি নির্বাচন করুন'),
  studentName: z.string().trim().min(2, 'শিক্ষার্থীর নাম লিখুন').max(150),
  banglaName: z.string().trim().max(150).optional().or(z.literal('')),
  dateOfBirth: z.string().min(1, 'জন্মতারিখ দিন'),
  gender: z.enum(['MALE', 'FEMALE', 'OTHER']),
  guardianName: z.string().trim().min(2, 'অভিভাবকের নাম লিখুন').max(150),
  guardianPhone: z.string().trim().min(10, 'সঠিক মোবাইল নম্বর দিন').max(20),
  guardianEmail: z.string().trim().email('সঠিক ইমেইল দিন').optional().or(z.literal('')),
  address: z.string().trim().min(5, 'পূর্ণ ঠিকানা লিখুন').max(500),
  previousSchool: z.string().trim().max(150).optional().or(z.literal('')),
});

// GET /api/public/school-info
router.get(
  '/school-info',
  asyncHandler(async (_req, res) => {
    const [settings, currentYear, classes] = await Promise.all([
      prisma.schoolSetting.findUnique({ where: { id: 'default' } }),
      prisma.academicYear.findFirst({ where: { isCurrent: true, isArchived: false } }),
      prisma.schoolClass.findMany({
        where: { isActive: true },
        orderBy: { order: 'asc' },
        include: {
          sections: { where: { isActive: true }, select: { id: true, name: true, capacity: true } },
          classSubjects: { include: { subject: { select: { name: true, banglaName: true } } } },
        },
      }),
    ]);

    res.json({
      success: true,
      settings: settings
        ? {
            schoolName: settings.schoolName,
            banglaName: settings.banglaName,
            tagline: settings.tagline,
            address: settings.address,
            phone: settings.phone,
            email: settings.email,
            officeHours: settings.officeHours,
            eiin: settings.eiin,
            admissionNotice: settings.admissionNotice,
            aboutText: settings.aboutText,
            logoUrl: settings.logoUrl,
            showGpa: settings.showGpa,
            showClassPosition: settings.showClassPosition,
          }
        : null,
      currentYear: currentYear ? { id: currentYear.id, name: currentYear.name } : null,
      classes,
    });
  })
);

// GET /api/public/notices
router.get(
  '/notices',
  asyncHandler(async (_req, res) => {
    const notices = await prisma.notice.findMany({
      where: {
        isPublished: true,
        audience: { in: ['ALL', 'PUBLIC'] },
      },
      orderBy: [{ isPinned: 'desc' }, { publishedAt: 'desc' }],
      take: 30,
      select: {
        id: true,
        title: true,
        body: true,
        isPinned: true,
        publishedAt: true,
      },
    });
    res.json({ success: true, notices });
  })
);

// POST /api/public/admissions
router.post(
  '/admissions',
  admissionLimiter,
  admissionPhotoUpload.single('photo'),
  validate({ body: admissionSchema }),
  asyncHandler(async (req, res) => {
    const data = req.body as z.infer<typeof admissionSchema>;
    const currentYear = await prisma.academicYear.findFirst({
      where: { isCurrent: true, isArchived: false },
    });
    if (!currentYear) {
      throw new AppError('বর্তমানে কোনো সক্রিয় শিক্ষাবর্ষ নেই।', 400, 'NO_ACTIVE_YEAR');
    }

    const schoolClass = await prisma.schoolClass.findUnique({
      where: { id: data.desiredClassId },
    });
    if (!schoolClass || !schoolClass.isActive) {
      throw new AppError('নির্বাচিত শ্রেণিটি পাওয়া যায়নি।', 404, 'CLASS_NOT_FOUND');
    }

    const photoUrl = req.file ? publicUploadUrl('admissions', req.file.filename) : null;

    const application = await prisma.admissionApplication.create({
      data: {
        academicYearId: currentYear.id,
        desiredClassId: schoolClass.id,
        studentName: data.studentName,
        banglaName: data.banglaName || null,
        dateOfBirth: new Date(data.dateOfBirth),
        gender: data.gender,
        guardianName: data.guardianName,
        guardianPhone: data.guardianPhone,
        guardianEmail: data.guardianEmail ? data.guardianEmail.toLowerCase() : null,
        address: data.address,
        previousSchool: data.previousSchool || null,
        photoUrl,
        status: 'PENDING',
      },
      select: {
        id: true,
        studentName: true,
        status: true,
        createdAt: true,
        desiredClass: { select: { name: true, banglaName: true } },
      },
    });

    if (req.file && photoUrl) {
      await prisma.uploadedFile.create({
        data: {
          originalName: req.file.originalname.slice(0, 190),
          storedName: req.file.filename,
          mimeType: req.file.mimetype,
          sizeBytes: req.file.size,
          category: 'admissions',
          url: photoUrl,
        },
      });
    }

    res.status(201).json({
      success: true,
      message: 'ভর্তি আবেদন সফলভাবে জমা হয়েছে। অনুমোদনের পর আপনার সাথে যোগাযোগ করা হবে।',
      application,
    });
  })
);

const teacherApplicationSchema = z.object({
  fullName: z.string().trim().min(2, 'পূর্ণ নাম লিখুন').max(150),
  banglaName: z.string().trim().max(150).optional().or(z.literal('')),
  email: z.string().trim().email('সঠিক ইমেইল দিন'),
  phone: z.string().trim().min(10, 'সঠিক মোবাইল নম্বর দিন').max(30),
  qualification: z.string().trim().min(2, 'শিক্ষাগত যোগ্যতা লিখুন').max(150),
  preferredSubjects: z.string().trim().min(2, 'পছন্দের বিষয় লিখুন').max(255),
  experience: z.string().trim().max(150).optional().or(z.literal('')),
  bio: z.string().trim().max(1000).optional().or(z.literal('')),
});

// POST /api/public/teacher-applications
router.post(
  '/teacher-applications',
  admissionLimiter,
  validate({ body: teacherApplicationSchema }),
  asyncHandler(async (req, res) => {
    const data = req.body as z.infer<typeof teacherApplicationSchema>;
    const normalizedEmail = data.email.toLowerCase();

    const existingUser = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (existingUser) {
      throw new AppError(
        'এই ইমেইল দিয়ে ইতিমধ্যেই একটি অ্যাকাউন্ট রয়েছে। অনুগ্রহ করে লগইন করুন।',
        409,
        'EMAIL_EXISTS'
      );
    }

    const existingPending = await prisma.teacherApplication.findFirst({
      where: { email: normalizedEmail, status: 'PENDING' },
    });
    if (existingPending) {
      throw new AppError(
        'এই ইমেইল দিয়ে ইতিমধ্যেই একটি আবেদন অপেক্ষমাণ (Pending) রয়েছে।',
        409,
        'DUPLICATE_APPLICATION'
      );
    }

    const application = await prisma.teacherApplication.create({
      data: {
        fullName: data.fullName,
        banglaName: data.banglaName || null,
        email: normalizedEmail,
        phone: data.phone,
        qualification: data.qualification,
        preferredSubjects: data.preferredSubjects,
        experience: data.experience || null,
        bio: data.bio || null,
        status: 'PENDING',
      },
      select: { id: true, fullName: true, email: true, status: true, createdAt: true },
    });

    res.status(201).json({
      success: true,
      message:
        'শিক্ষক হিসেবে আপনার আবেদন সফলভাবে জমা হয়েছে। অ্যাডমিন অনুমোদন করলে লগইন তথ্য প্রদান করা হবে।',
      application,
    });
  })
);

export default router;
