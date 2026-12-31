import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';

/**
 * LOCAL DEVELOPMENT SEED SCRIPT ONLY.
 * All accounts, bKash numbers, and records below are clearly marked DEMO placeholders.
 * NEVER run this seed with demo passwords on a live production database.
 */
const prisma = new PrismaClient();

async function hash(pw: string) {
  return bcrypt.hash(pw, 10);
}

async function main() {
  console.log('Seeding school management database (DEMO data)...');

  // 1. School Settings
  await prisma.schoolSetting.upsert({
    where: { id: 'default' },
    create: {
      id: 'default',
      schoolName: 'Sobujpata Biddyapith',
      banglaName: 'সবুজপাতা বিদ্যাপীঠ',
      tagline: 'নার্সারি থেকে ৮ম শ্রেণি — যত্ন, শৃঙ্খলা ও প্রকৃত শিক্ষার ভিত্তি',
      address: '[আপনার স্কুলের ঠিকানা অ্যাডমিন সেটিংস থেকে পরিবর্তন করুন]',
      phone: '01700-000000',
      email: 'office@example.com',
      officeHours: 'রবি–বৃহঃ, সকাল ৮:০০ – দুপুর ২:০০',
      eiin: 'DEMO-EIIN',
      bkashNumber: '01700-000000',
      bkashAccountType: 'Merchant / Personal (Placeholder)',
      bkashInstructions:
        'উপরের নম্বরে Send Money / Payment করুন। Reference হিসেবে শিক্ষার্থীর আইডি (যেমন STU-2026-0001) ব্যবহার করুন। এরপর নিচের ফর্মে পরিমাণ, প্রেরক নম্বর ও TrxID জমা দিন।',
      admissionNotice:
        'নতুন শিক্ষাবর্ষে নার্সারি, কেজি এবং ১ম থেকে ৮ম শ্রেণিতে সীমিত আসনে ভর্তি আবেদন চলছে। অনলাইনে আবেদন জমা দিয়ে অফিস থেকে অনুমোদন নিশ্চিত করুন।',
      aboutText:
        'সবুজপাতা বিদ্যাপীঠ একটি আদর্শ প্রাথমিক ও নিম্ন-মাধ্যমিক বিদ্যালয়। আমরা মুখস্থবিদ্যার বদলে হাতে-কলমে শেখা, নৈতিক শিক্ষা ও নিয়মিত মূল্যায়নের ওপর গুরুত্ব দিই। (এই তথ্যগুলো অ্যাডমিন প্যানেল থেকে পরিবর্তনযোগ্য।)',
      showGpa: true,
      showClassPosition: false,
    },
    update: {},
  });

  // 2. Academic Year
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

  // 3. Classes: Nursery, KG, Class 1 to Class 8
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
  const sectionMap = new Map<string, string>();

  for (const c of classDefs) {
    const cls = await prisma.schoolClass.upsert({
      where: { code: c.code },
      create: c,
      update: {},
    });
    classMap.set(c.code, cls.id);

    const sec = await prisma.section.upsert({
      where: { classId_name: { classId: cls.id, name: 'A' } },
      create: { classId: cls.id, name: 'A', capacity: 40 },
      update: {},
    });
    sectionMap.set(c.code, sec.id);
  }

  // 4. Common Subjects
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

  // Map subjects to classes
  for (const c of classDefs) {
    const cid = classMap.get(c.code)!;
    const codes = c.order <= 2 ? ['BAN', 'ENG', 'MATH'] : ['BAN', 'ENG', 'MATH', 'SCI', 'REL'];
    for (const sc of codes) {
      await prisma.classSubject.upsert({
        where: { classId_subjectId: { classId: cid, subjectId: subjectMap.get(sc)! } },
        create: { classId: cid, subjectId: subjectMap.get(sc)!, fullMarks: 100, passMarks: 33 },
        update: {},
      });
    }
  }

  // 5. Fee Types & Structures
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
    const baseTuition = 600 + c.order * 150;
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
        amount: baseTuition,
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

  // 6. Demo Accounts (LOCAL TESTING ONLY)
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || 'DemoAdmin@2026';
  const teacherPassword = process.env.SEED_TEACHER_PASSWORD || 'DemoTeacher@2026';
  const studentPassword = process.env.SEED_STUDENT_PASSWORD || 'DemoStudent@2026';

  const adminUser = await prisma.user.upsert({
    where: { username: 'admin' },
    create: {
      username: 'admin',
      email: 'admin@demo.local',
      passwordHash: await hash(adminPassword),
      name: 'Demo Principal (Admin)',
      role: 'ADMIN',
      status: 'ACTIVE',
      emailVerifiedAt: new Date(),
    },
    update: {},
  });

  const teacherUser = await prisma.user.upsert({
    where: { username: 'TCH-001' },
    create: {
      username: 'TCH-001',
      email: 'teacher@demo.local',
      passwordHash: await hash(teacherPassword),
      name: 'Farhana Akter (Demo Teacher)',
      role: 'TEACHER',
      status: 'ACTIVE',
      emailVerifiedAt: new Date(),
    },
    update: {},
  });

  const teacher = await prisma.teacher.upsert({
    where: { userId: teacherUser.id },
    create: {
      userId: teacherUser.id,
      employeeCode: 'TCH-001',
      phone: '01711-000001',
      designation: 'Assistant Teacher',
      qualification: 'B.A (Honours), Demo Data',
    },
    update: {},
  });

  // Assign Teacher to Class 5 Section A -> Bangla & Mathematics
  const c5Id = classMap.get('C5')!;
  const c5SecId = sectionMap.get('C5')!;
  for (const subCode of ['BAN', 'MATH']) {
    await prisma.teacherAssignment.upsert({
      where: {
        academicYearId_classId_sectionId_subjectId: {
          academicYearId: year.id,
          classId: c5Id,
          sectionId: c5SecId,
          subjectId: subjectMap.get(subCode)!,
        },
      },
      create: {
        academicYearId: year.id,
        teacherId: teacher.id,
        classId: c5Id,
        sectionId: c5SecId,
        subjectId: subjectMap.get(subCode)!,
        isClassTeacher: subCode === 'BAN',
      },
      update: {},
    });
  }

  // Demo Students
  const demoStudents = [
    { code: 'STU-2026-0001', name: 'Nusrat Jahan (Demo)', roll: 1, gender: 'FEMALE' as const, email: 'student1@demo.local' },
    { code: 'STU-2026-0002', name: 'Rafiqul Islam (Demo)', roll: 2, gender: 'MALE' as const, email: 'student2@demo.local' },
    { code: 'STU-2026-0003', name: 'Tania Sultana (Demo)', roll: 3, gender: 'FEMALE' as const, email: null },
  ];

  const createdStudentIds: string[] = [];
  for (const ds of demoStudents) {
    const u = await prisma.user.upsert({
      where: { username: ds.code },
      create: {
        username: ds.code,
        email: ds.email,
        passwordHash: await hash(studentPassword),
        name: ds.name,
        role: 'STUDENT',
        status: 'ACTIVE',
      },
      update: {},
    });
    const st = await prisma.student.upsert({
      where: { studentCode: ds.code },
      create: {
        userId: u.id,
        studentCode: ds.code,
        fullName: ds.name,
        gender: ds.gender,
        guardianName: `Guardian of ${ds.name.split(' ')[0]}`,
        guardianPhone: '01800-000000',
        guardianEmail: ds.email,
        address: 'Demo Address, Dhaka',
      },
      update: {},
    });
    createdStudentIds.push(st.id);

    await prisma.enrollment.upsert({
      where: { studentId_academicYearId: { studentId: st.id, academicYearId: year.id } },
      create: {
        studentId: st.id,
        academicYearId: year.id,
        classId: c5Id,
        sectionId: c5SecId,
        rollNumber: ds.roll,
        status: 'ACTIVE',
      },
      update: {},
    });
  }

  // Sample Invoices & One Pending bKash Payment for Student 1
  const firstStudentId = createdStudentIds[0];
  const monthlyFeeId = feeTypeMap.get('MONTHLY_TUITION')!;
  const billingPeriod = new Date().toISOString().slice(0, 7);

  await prisma.invoice.upsert({
    where: {
      studentId_academicYearId_feeTypeId_billingPeriod: {
        studentId: firstStudentId,
        academicYearId: year.id,
        feeTypeId: monthlyFeeId,
        billingPeriod,
      },
    },
    create: {
      invoiceNumber: `INV-${billingPeriod.replace('-', '')}-DEMO01`,
      studentId: firstStudentId,
      academicYearId: year.id,
      feeTypeId: monthlyFeeId,
      billingPeriod,
      title: `মাসিক বেতন (${billingPeriod})`,
      totalAmount: 1650,
      paidAmount: 0,
      status: 'UNPAID',
      dueDate: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000),
      items: {
        create: {
          feeTypeId: monthlyFeeId,
          description: `মাসিক বেতন — ${billingPeriod}`,
          amount: 1650,
        },
      },
    },
    update: {},
  });

  await prisma.payment.upsert({
    where: { trxId: 'DEMO9X7K2M' },
    create: {
      studentId: firstStudentId,
      method: 'BKASH_MANUAL',
      amount: 1000,
      senderNumber: '01700-111222',
      trxId: 'DEMO9X7K2M',
      referenceNote: 'STU-2026-0001 (Demo Pending Claim)',
      status: 'PENDING',
    },
    update: {},
  });

  // Sample Exam, Results & Admit Card Setting
  let exam = await prisma.exam.findFirst({ where: { termCode: 'DEMO-FIRST-TERM', classId: c5Id } });
  if (!exam) {
    exam = await prisma.exam.create({
      data: {
        academicYearId: year.id,
        classId: c5Id,
        sectionId: c5SecId,
        name: 'First Term Examination (Demo)',
        banglaName: 'প্রথম সাময়িক পরীক্ষা (ডেমো)',
        termCode: 'DEMO-FIRST-TERM',
        startDate: new Date('2026-04-10'),
        endDate: new Date('2026-04-20'),
        status: 'PUBLISHED',
        publishedAt: new Date(),
      },
    });
  }

  for (const subCode of ['BAN', 'ENG', 'MATH']) {
    const es = await prisma.examSubject.upsert({
      where: { examId_subjectId: { examId: exam.id, subjectId: subjectMap.get(subCode)! } },
      create: {
        examId: exam.id,
        subjectId: subjectMap.get(subCode)!,
        fullMarks: 100,
        passMarks: 33,
        examDate: new Date('2026-04-12'),
        examTime: '10:00 AM',
        roomNumber: '101',
      },
      update: {},
    });

    await prisma.result.upsert({
      where: { examSubjectId_studentId: { examSubjectId: es.id, studentId: firstStudentId } },
      create: {
        examSubjectId: es.id,
        studentId: firstStudentId,
        marksObtained: subCode === 'MATH' ? 84 : subCode === 'BAN' ? 78 : 72,
        grade: subCode === 'MATH' ? 'A+' : 'A',
        gpa: subCode === 'MATH' ? 5.0 : 4.0,
        isPassed: true,
        subjectName: subCode === 'MATH' ? 'গণিত' : subCode === 'BAN' ? 'বাংলা' : 'ইংরেজি',
        fullMarks: 100,
        passMarks: 33,
        enteredById: teacherUser.id,
      },
      update: {},
    });
  }

  await prisma.admitCardSetting.upsert({
    where: {
      examId_classId_sectionId: { examId: exam.id, classId: c5Id, sectionId: c5SecId },
    },
    create: {
      examId: exam.id,
      academicYearId: year.id,
      classId: c5Id,
      sectionId: c5SecId,
      downloadStartAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
      downloadEndAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      isPublished: true,
      blockOnDues: true,
    },
    update: {},
  });

  await prisma.admitCard.upsert({
    where: { examId_studentId: { examId: exam.id, studentId: firstStudentId } },
    create: {
      examId: exam.id,
      studentId: firstStudentId,
      status: 'APPROVED',
      verificationCode: crypto.randomBytes(6).toString('hex').toUpperCase(),
      approvedById: adminUser.id,
      approvedAt: new Date(),
    },
    update: {},
  });

  // Sample Public Notice
  const existingNotice = await prisma.notice.findFirst({
    where: { title: 'নতুন শিক্ষাবর্ষে ভর্তি চলছে (ডেমো নোটিশ)' },
  });
  if (!existingNotice) {
    await prisma.notice.create({
      data: {
        title: 'নতুন শিক্ষাবর্ষে ভর্তি চলছে (ডেমো নোটিশ)',
        body: 'নার্সারি, কেজি এবং ১ম থেকে ৮ম শ্রেণিতে অনলাইন ভর্তি আবেদন গ্রহণ করা হচ্ছে। প্রয়োজনীয় তথ্যসহ ভর্তি ফর্ম পূরণ করুন।',
        audience: 'PUBLIC',
        isPinned: true,
        isPublished: true,
        authorId: adminUser.id,
      },
    });
  }

  console.log('Seed completed cleanly.');
  console.log('Demo logins (LOCAL ONLY):');
  console.log(`  ADMIN:   admin / ${adminPassword}`);
  console.log(`  TEACHER: TCH-001 / ${teacherPassword}`);
  console.log(`  STUDENT: STU-2026-0001 / ${studentPassword}`);
}

main()
  .catch((e) => {
    console.error('Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
