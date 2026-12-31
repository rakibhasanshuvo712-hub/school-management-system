import crypto from 'crypto';
import '../config/env';
import { prisma } from '../config/prisma';
import { hashPassword } from '../utils/crypto';
import { writeAuditLog } from '../utils/audit';

/**
 * Production bootstrap:
 * - Creates School Settings (bKash: 01319124986), Academic Year 2026,
 *   Classes (Nursery, KG, 1-8), Sections, Subjects, ClassSubjects, FeeTypes, FeeStructures.
 * - Creates NO demo teachers/students and NO hardcoded passwords.
 * - If no ADMIN exists yet, creates one using ADMIN_* env vars or a fresh random
 *   one-time password (printed once, mustChangePassword = true).
 */
async function main() {
  await prisma.schoolSetting.upsert({
    where: { id: 'default' },
    create: {
      id: 'default',
      schoolName: 'Sobujpata Biddyapith',
      banglaName: 'সবুজপাতা বিদ্যাপীঠ',
      tagline: 'নার্সারি থেকে ৮ম শ্রেণি — যত্ন, শৃঙ্খলা ও প্রকৃত শিক্ষার ভিত্তি',
      address: '[অ্যাডমিন সেটিংস থেকে ঠিকানা আপডেট করুন]',
      phone: '01319124986',
      email: 'office@school.local',
      officeHours: 'রবি–বৃহঃ, সকাল ৮:০০ – দুপুর ২:০০',
      bkashNumber: '01319124986',
      bkashAccountType: 'Personal / Send Money',
      bkashInstructions:
        'উপরের নম্বরে (01319124986) Send Money করুন। Reference হিসেবে শিক্ষার্থীর আইডি লিখুন। এরপর নিচের ফর্মে পরিমাণ, প্রেরক নম্বর ও TrxID জমা দিন।',
      admissionNotice:
        'নতুন শিক্ষাবর্ষে নার্সারি, কেজি এবং ১ম থেকে ৮ম শ্রেণিতে অনলাইনে ভর্তি আবেদন চলছে।',
      aboutText:
        'সবুজপাতা বিদ্যাপীঠ একটি আধুনিক প্রাথমিক ও নিম্ন-মাধ্যমিক বিদ্যালয়। (অ্যাডমিন প্যানেলের "স্কুল সেটিংস" থেকে এই তথ্য সম্পাদনা করা যাবে।)',
      showGpa: true,
      showClassPosition: false,
    },
    update: {
      bkashNumber: '01319124986',
    },
  });

  const year = await prisma.academicYear.upsert({
    where: { name: '2026' },
    create: {
      name: '2026',
      startDate: new Date('2026-01-01'),
      endDate: new Date('2026-12-31'),
      isCurrent: true,
      isArchived: false,
    },
    update: { isCurrent: true },
  });

  const classDefs = [
    { name: 'Nursery', banglaName: 'নার্সারি', code: 'NUR', order: 1 },
    { name: 'KG', banglaName: 'কেজি', code: 'KG', order: 2 },
    { name: 'Class 1', banglaName: '১ম শ্রেণি', code: 'C1', order: 3 },
    { name: 'Class 2', banglaName: '২য় শ্রেণি', code: 'C2', order: 4 },
    { name: 'Class 3', banglaName: '৩য় শ্রেণি', code: 'C3', order: 5 },
    { name: 'Class 4', banglaName: '৪র্থ শ্রেণি', code: 'C4', order: 6 },
    { name: 'Class 5', banglaName: '৫ম শ্রেণি', code: 'C5', order: 7 },
    { name: 'Class 6', banglaName: '৬ষ্ঠ শ্রেণি', code: 'C6', order: 8 },
    { name: 'Class 7', banglaName: '৭ম শ্রেণি', code: 'C7', order: 9 },
    { name: 'Class 8', banglaName: '৮ম শ্রেণি', code: 'C8', order: 10 },
  ];

  const classMap = new Map<string, string>();
  for (const c of classDefs) {
    const cls = await prisma.schoolClass.upsert({
      where: { code: c.code },
      create: c,
      update: {},
    });
    classMap.set(c.code, cls.id);
    await prisma.section.upsert({
      where: { classId_name: { classId: cls.id, name: 'A' } },
      create: { classId: cls.id, name: 'A', capacity: 40 },
      update: {},
    });
  }

  const subjectDefs = [
    { name: 'Bangla', banglaName: 'বাংলা', code: 'BAN' },
    { name: 'English', banglaName: 'ইংরেজি', code: 'ENG' },
    { name: 'Mathematics', banglaName: 'গণিত', code: 'MATH' },
    { name: 'Science', banglaName: 'বিজ্ঞান', code: 'SCI' },
    { name: 'Religion & Moral Studies', banglaName: 'ধর্ম ও নৈতিক শিক্ষা', code: 'REL' },
    { name: 'Bangladesh & Global Studies', banglaName: 'বাংলাদেশ ও বিশ্বপরিচয়', code: 'BGS' },
  ];

  const subjectMap = new Map<string, string>();
  for (const s of subjectDefs) {
    const sub = await prisma.subject.upsert({
      where: { code: s.code },
      create: s,
      update: {},
    });
    subjectMap.set(s.code, sub.id);
  }

  for (const c of classDefs) {
    const cid = classMap.get(c.code)!;
    const codes =
      c.order <= 2
        ? ['BAN', 'ENG', 'MATH']
        : c.order <= 7
        ? ['BAN', 'ENG', 'MATH', 'SCI', 'REL']
        : ['BAN', 'ENG', 'MATH', 'SCI', 'REL', 'BGS'];
    for (const sc of codes) {
      await prisma.classSubject.upsert({
        where: { classId_subjectId: { classId: cid, subjectId: subjectMap.get(sc)! } },
        create: { classId: cid, subjectId: subjectMap.get(sc)!, fullMarks: 100, passMarks: 33 },
        update: {},
      });
    }
  }

  const feeTypeDefs = [
    { code: 'ADMISSION_FEE', name: 'Admission Fee', banglaName: 'ভর্তি ফি', frequency: 'ONE_TIME' as const },
    { code: 'MONTHLY_TUITION', name: 'Monthly Tuition', banglaName: 'মাসিক বেতন', frequency: 'MONTHLY' as const },
    { code: 'EXAM_FEE', name: 'Exam Fee', banglaName: 'পরীক্ষার ফি', frequency: 'EXAM' as const },
    { code: 'SESSION_FEE', name: 'Session Fee', banglaName: 'সেশন ফি', frequency: 'ANNUAL' as const },
  ];
  const feeTypeMap = new Map<string, string>();
  for (const ft of feeTypeDefs) {
    const created = await prisma.feeType.upsert({
      where: { code: ft.code },
      create: ft,
      update: {},
    });
    feeTypeMap.set(ft.code, created.id);
  }

  for (const c of classDefs) {
    const cid = classMap.get(c.code)!;
    await prisma.feeStructure.upsert({
      where: {
        academicYearId_classId_feeTypeId: {
          academicYearId: year.id,
          classId: cid,
          feeTypeId: feeTypeMap.get('MONTHLY_TUITION')!,
        },
      },
      create: {
        academicYearId: year.id,
        classId: cid,
        feeTypeId: feeTypeMap.get('MONTHLY_TUITION')!,
        amount: 600 + c.order * 150,
        dueDayOfMonth: 10,
      },
      update: {},
    });
    await prisma.feeStructure.upsert({
      where: {
        academicYearId_classId_feeTypeId: {
          academicYearId: year.id,
          classId: cid,
          feeTypeId: feeTypeMap.get('ADMISSION_FEE')!,
        },
      },
      create: {
        academicYearId: year.id,
        classId: cid,
        feeTypeId: feeTypeMap.get('ADMISSION_FEE')!,
        amount: 2000 + c.order * 200,
        dueDayOfMonth: 10,
      },
      update: {},
    });
  }

  const existingAdmin = await prisma.user.findFirst({ where: { role: 'ADMIN' } });
  if (!existingAdmin) {
    const username = process.env.ADMIN_USERNAME || 'admin';
    const email = process.env.ADMIN_EMAIL || 'rakibhasanshuvo7171@gmail.com';
    const name = process.env.ADMIN_NAME || 'Principal (Admin)';
    const generatedPass =
      process.env.ADMIN_PASSWORD || `Spb@${crypto.randomBytes(6).toString('base64url')}9`;

    const admin = await prisma.user.create({
      data: {
        username,
        email: email.toLowerCase(),
        name,
        role: 'ADMIN',
        status: 'ACTIVE',
        passwordHash: await hashPassword(generatedPass),
        emailVerifiedAt: new Date(),
        mustChangePassword: true,
      },
    });

    await writeAuditLog({
      actorId: admin.id,
      actorName: admin.name,
      action: 'ADMIN_BOOTSTRAPPED',
      entityType: 'USER',
      entityId: admin.id,
      summary: `Initial production admin (${username}) bootstrapped.`,
    });

    console.log('CREATED_ADMIN_USER:', username);
    console.log('CREATED_ADMIN_EMAIL:', email);
    console.log('CREATED_ADMIN_ONE_TIME_PASSWORD:', generatedPass);
  } else {
    console.log('EXISTING_ADMIN_FOUND:', existingAdmin.username);
  }

  console.log('Bootstrap complete (classes, sections, subjects, fee structures, bKash 01319124986).');
}

main()
  .catch((err) => {
    console.error('[Bootstrap] Error:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
