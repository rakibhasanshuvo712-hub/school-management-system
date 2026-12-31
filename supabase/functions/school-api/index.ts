import { createClient } from 'npm:@supabase/supabase-js@2';
import bcrypt from 'npm:bcryptjs@3.0.2';
import { PDFDocument, StandardFonts, rgb } from 'npm:pdf-lib@1.17.1';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const db = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const COOKIE_NAME = 'school_session';
const SESSION_DAYS = 7;

function uid(prefix: string) {
  return `${prefix}-${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
}

function randomToken(bytes = 32) {
  const arr = new Uint8Array(bytes);
  crypto.getRandomValues(arr);
  return btoa(String.fromCharCode(...arr)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function sha256(str: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

function tempPassword(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  const arr = new Uint8Array(10);
  crypto.getRandomValues(arr);
  let s = '';
  for (let i = 0; i < 10; i++) s += chars[arr[i] % chars.length];
  return `Sch@${s}`;
}

function parseCookies(req: Request): Record<string, string> {
  const header = req.headers.get('cookie') || '';
  const out: Record<string, string> = {};
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > 0) {
      out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
    }
  }
  return out;
}

function json(data: unknown, status = 200, extraHeaders?: Record<string, string>) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...extraHeaders,
    },
  });
}

function fail(message: string, status = 400, code = 'BAD_REQUEST') {
  return json({ success: false, code, message }, status);
}

function sessionCookie(token: string, expiresAt: Date) {
  return `${COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; Expires=${expiresAt.toUTCString()}; HttpOnly; Secure; SameSite=Lax`;
}

function clearCookie() {
  return `${COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`;
}

function safePdfText(val: unknown): string {
  return String(val ?? '')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

async function readBody(req: Request): Promise<Record<string, any>> {
  const ct = req.headers.get('content-type') || '';
  if (ct.includes('multipart/form-data')) {
    const fd = await req.formData();
    const obj: Record<string, any> = {};
    for (const [k, v] of fd.entries()) {
      if (typeof v === 'string') obj[k] = v;
    }
    return obj;
  }
  if (ct.includes('application/json')) {
    return (await req.json().catch(() => ({}))) as Record<string, any>;
  }
  return {};
}

async function audit(
  actor: any,
  action: string,
  entityType: string,
  entityId: string | null,
  summary: string,
  metadata?: unknown
) {
  await db.from('audit_logs').insert({
    id: uid('aud'),
    actorId: actor?.id ?? null,
    actorName: actor?.name ?? null,
    action,
    entityType,
    entityId,
    summary: summary.slice(0, 255),
    metadata: metadata ?? null,
  });
}

function gradeOf(marks: number, full: number, pass: number) {
  if (marks < pass) return { grade: 'F', gpa: 0, isPassed: false };
  const pct = full > 0 ? (marks / full) * 100 : 0;
  if (pct >= 80) return { grade: 'A+', gpa: 5, isPassed: true };
  if (pct >= 70) return { grade: 'A', gpa: 4, isPassed: true };
  if (pct >= 60) return { grade: 'A-', gpa: 3.5, isPassed: true };
  if (pct >= 50) return { grade: 'B', gpa: 3, isPassed: true };
  if (pct >= 40) return { grade: 'C', gpa: 2, isPassed: true };
  return { grade: 'D', gpa: 1, isPassed: true };
}

async function calcStudentDue(studentId: string): Promise<number> {
  const { data: invs } = await db
    .from('invoices')
    .select('totalAmount, paidAmount, status')
    .eq('studentId', studentId)
    .neq('status', 'CANCELLED');
  return Number(
    (invs || [])
      .reduce((sum: number, i: any) => sum + Math.max(0, Number(i.totalAmount) - Number(i.paidAmount)), 0)
      .toFixed(2)
  );
}

async function allocatePaymentToInvoices(paymentId: string, studentId: string, amount: number) {
  let remaining = Number(amount);
  if (remaining <= 0) return;

  const { data: openInvoices } = await db
    .from('invoices')
    .select('id, totalAmount, paidAmount, dueDate')
    .eq('studentId', studentId)
    .in('status', ['UNPAID', 'PARTIALLY_PAID', 'OVERDUE'])
    .order('dueDate', { ascending: true });

  for (const inv of openInvoices || []) {
    if (remaining <= 0) break;
    const total = Number(inv.totalAmount);
    const paid = Number(inv.paidAmount);
    const due = Number((total - paid).toFixed(2));
    if (due <= 0) continue;

    const alloc = Number(Math.min(remaining, due).toFixed(2));
    if (alloc <= 0) continue;

    await db.from('payment_allocations').upsert(
      {
        id: uid('pal'),
        paymentId,
        invoiceId: inv.id,
        amount: alloc,
      },
      { onConflict: 'paymentId,invoiceId' }
    );

    const newPaid = Number((paid + alloc).toFixed(2));
    const newStatus = newPaid >= total ? 'PAID' : 'PARTIALLY_PAID';
    await db
      .from('invoices')
      .update({ paidAmount: newPaid, status: newStatus, updatedAt: new Date().toISOString() })
      .eq('id', inv.id);

    remaining = Number((remaining - alloc).toFixed(2));
  }
}

async function getAuthUser(req: Request) {
  const cookies = parseCookies(req);
  const authHeader = req.headers.get('authorization') || '';
  const rawToken = cookies[COOKIE_NAME] || (authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '');
  if (!rawToken) return null;

  const tokenHash = await sha256(rawToken);
  const { data: session } = await db
    .from('sessions')
    .select('id, userId, expiresAt')
    .eq('tokenHash', tokenHash)
    .maybeSingle();

  if (!session || new Date(session.expiresAt) < new Date()) return null;

  const { data: user } = await db
    .from('users')
    .select('id, username, email, name, role, status, emailVerifiedAt, mustChangePassword')
    .eq('id', session.userId)
    .maybeSingle();

  if (!user || user.status !== 'ACTIVE') return null;

  const [{ data: student }, { data: teacher }] = await Promise.all([
    db.from('students').select('id, studentCode, photoUrl').eq('userId', user.id).maybeSingle(),
    db.from('teachers').select('id, employeeCode, photoUrl').eq('userId', user.id).maybeSingle(),
  ]);

  return {
    ...user,
    studentId: student?.id ?? null,
    studentCode: student?.studentCode ?? null,
    teacherId: teacher?.id ?? null,
    employeeCode: teacher?.employeeCode ?? null,
    photoUrl: student?.photoUrl ?? teacher?.photoUrl ?? null,
    sessionId: session.id,
  };
}

function normalizePath(pathname: string): string {
  let p = pathname.replace(/^\/functions\/v1\/school-api/, '').replace(/^\/school-api/, '');
  if (p.startsWith('/api')) p = p.slice(4);
  if (!p.startsWith('/')) p = '/' + p;
  if (p.length > 1 && p.endsWith('/')) p = p.slice(0, -1);
  return p;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': req.headers.get('origin') || '*',
        'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization',
        'Access-Control-Allow-Credentials': 'true',
      },
    });
  }

  try {
    const url = new URL(req.url);
    const path = normalizePath(url.pathname);
    const method = req.method;

    // -----------------------------------------------------------------------
    // HEALTH
    // -----------------------------------------------------------------------
    if (method === 'GET' && path === '/health') {
      return json({
        success: true,
        status: 'ok',
        runtime: 'supabase-edge-function',
        database: 'supabase-postgresql',
        emailConfigured: Boolean(Deno.env.get('RESEND_API_KEY') && Deno.env.get('EMAIL_FROM')),
        timestamp: new Date().toISOString(),
      });
    }

    // -----------------------------------------------------------------------
    // PUBLIC
    // -----------------------------------------------------------------------
    if (method === 'GET' && path === '/public/school-info') {
      const [{ data: settings }, { data: currentYear }, { data: classes }, { data: sections }, { data: cs }] =
        await Promise.all([
          db.from('school_settings').select('*').eq('id', 'default').maybeSingle(),
          db.from('academic_years').select('id, name').eq('isCurrent', true).eq('isArchived', false).maybeSingle(),
          db.from('classes').select('*').eq('isActive', true).order('order', { ascending: true }),
          db.from('sections').select('id, classId, name, capacity').eq('isActive', true),
          db.from('class_subjects').select('classId, subject:subjects(name, banglaName)'),
        ]);

      const enriched = (classes || []).map((c: any) => ({
        ...c,
        sections: (sections || []).filter((s: any) => s.classId === c.id),
        classSubjects: (cs || []).filter((x: any) => x.classId === c.id),
      }));

      return json({ success: true, settings, currentYear, classes: enriched });
    }

    if (method === 'GET' && path === '/public/notices') {
      const { data: notices } = await db
        .from('notices')
        .select('id, title, body, isPinned, publishedAt')
        .eq('isPublished', true)
        .in('audience', ['ALL', 'PUBLIC'])
        .order('isPinned', { ascending: false })
        .order('publishedAt', { ascending: false })
        .limit(30);
      return json({ success: true, notices: notices || [] });
    }

    if (method === 'POST' && path === '/public/admissions') {
      const b = await readBody(req);
      if (!b.desiredClassId || !b.studentName || !b.dateOfBirth || !b.guardianName || !b.guardianPhone || !b.address) {
        return fail('সকল প্রয়োজনীয় তথ্য পূরণ করুন।', 400);
      }
      const { data: year } = await db.from('academic_years').select('id').eq('isCurrent', true).maybeSingle();
      if (!year) return fail('বর্তমানে কোনো সক্রিয় শিক্ষাবর্ষ নেই।', 400);

      const id = uid('adm');
      const { data: app, error } = await db
        .from('admission_applications')
        .insert({
          id,
          academicYearId: year.id,
          desiredClassId: b.desiredClassId,
          studentName: String(b.studentName).trim(),
          banglaName: b.banglaName || null,
          dateOfBirth: new Date(b.dateOfBirth).toISOString(),
          gender: b.gender || 'MALE',
          guardianName: String(b.guardianName).trim(),
          guardianPhone: String(b.guardianPhone).trim(),
          guardianEmail: b.guardianEmail ? String(b.guardianEmail).trim().toLowerCase() : null,
          address: String(b.address).trim(),
          previousSchool: b.previousSchool || null,
          status: 'PENDING',
          updatedAt: new Date().toISOString(),
        })
        .select('id, studentName, status, createdAt')
        .single();
      if (error) return fail('আবেদন জমা দেওয়া যায়নি। সঠিক শ্রেণি নির্বাচন করুন।', 400);
      return json({ success: true, message: 'ভর্তি আবেদন সফলভাবে জমা হয়েছে।', application: app }, 201);
    }

    if (method === 'POST' && path === '/public/teacher-applications') {
      const b = await readBody(req);
      const email = String(b.email || '').trim().toLowerCase();
      if (!b.fullName || !email || !b.phone || !b.qualification || !b.preferredSubjects) {
        return fail('সকল প্রয়োজনীয় তথ্য পূরণ করুন।', 400);
      }
      const { data: existingUser } = await db.from('users').select('id').eq('email', email).maybeSingle();
      if (existingUser) return fail('এই ইমেইল দিয়ে ইতিমধ্যেই অ্যাকাউন্ট রয়েছে।', 409);

      const { data: app, error } = await db
        .from('teacher_applications')
        .insert({
          id: uid('tapp'),
          fullName: String(b.fullName).trim(),
          banglaName: b.banglaName || null,
          email,
          phone: String(b.phone).trim(),
          qualification: String(b.qualification).trim(),
          preferredSubjects: String(b.preferredSubjects).trim(),
          experience: b.experience || null,
          bio: b.bio || null,
          status: 'PENDING',
          updatedAt: new Date().toISOString(),
        })
        .select('id, fullName, email, status, createdAt')
        .single();
      if (error) return fail('আবেদন জমা দেওয়া যায়নি।', 400);
      return json(
        {
          success: true,
          message: 'শিক্ষক হিসেবে আপনার আবেদন সফলভাবে জমা হয়েছে। অ্যাডমিন অনুমোদন করলে লগইন তথ্য প্রদান করা হবে।',
          application: app,
        },
        201
      );
    }

    // -----------------------------------------------------------------------
    // AUTH (PUBLIC)
    // -----------------------------------------------------------------------
    if (method === 'POST' && path === '/auth/login') {
      const b = await readBody(req);
      const identifier = String(b.identifier || '').trim();
      const password = String(b.password || '');
      const expectedRole = b.expectedRole ? String(b.expectedRole) : undefined;
      if (!identifier || !password) return fail('ইউজার আইডি ও পাসওয়ার্ড দিন।', 400);

      const { data: user } = await db
        .from('users')
        .select('*')
        .or(`username.eq.${identifier},email.eq.${identifier.toLowerCase()}`)
        .maybeSingle();

      if (!user) return fail('ইউজার আইডি/ইমেইল অথবা পাসওয়ার্ড সঠিক নয়।', 401, 'INVALID_CREDENTIALS');
      if (expectedRole && user.role !== expectedRole) {
        const label = expectedRole === 'ADMIN' ? 'অ্যাডমিন' : expectedRole === 'TEACHER' ? 'শিক্ষক' : 'শিক্ষার্থী';
        return fail(`এই অ্যাকাউন্টটি "${label}" রোলের নয়। সঠিক লগইন ট্যাব নির্বাচন করুন।`, 403, 'ROLE_MISMATCH');
      }
      if (user.status === 'BANNED') return fail('আপনার অ্যাকাউন্টটি স্থগিত করা হয়েছে।', 403);
      if (user.status !== 'ACTIVE') return fail('আপনার অ্যাকাউন্টটি নিষ্ক্রিয় রয়েছে।', 403);

      const valid = await bcrypt.compare(password, user.passwordHash);
      if (!valid) return fail('ইউজার আইডি/ইমেইল অথবা পাসওয়ার্ড সঠিক নয়।', 401, 'INVALID_CREDENTIALS');

      const rawToken = randomToken(32);
      const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
      await db.from('sessions').insert({
        id: uid('ses'),
        userId: user.id,
        tokenHash: await sha256(rawToken),
        userAgent: (req.headers.get('user-agent') || '').slice(0, 250),
        expiresAt: expiresAt.toISOString(),
      });
      await db.from('users').update({ lastLoginAt: new Date().toISOString() }).eq('id', user.id);

      const [{ data: student }, { data: teacher }] = await Promise.all([
        db.from('students').select('id, studentCode, photoUrl').eq('userId', user.id).maybeSingle(),
        db.from('teachers').select('id, employeeCode, photoUrl').eq('userId', user.id).maybeSingle(),
      ]);

      return json(
        {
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
            studentId: student?.id ?? null,
            studentCode: student?.studentCode ?? null,
            teacherId: teacher?.id ?? null,
            employeeCode: teacher?.employeeCode ?? null,
            photoUrl: student?.photoUrl ?? teacher?.photoUrl ?? null,
          },
        },
        200,
        { 'Set-Cookie': sessionCookie(rawToken, expiresAt) }
      );
    }

    if (method === 'POST' && path === '/auth/logout') {
      const cookies = parseCookies(req);
      const authHeader = req.headers.get('authorization') || '';
      const raw = cookies[COOKIE_NAME] || (authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '');
      if (raw) await db.from('sessions').delete().eq('tokenHash', await sha256(raw));
      return json({ success: true, message: 'লগআউট সম্পন্ন হয়েছে।' }, 200, { 'Set-Cookie': clearCookie() });
    }

    if (method === 'POST' && path === '/auth/forgot-password') {
      return json({
        success: true,
        message: 'ইমেইল সার্ভিস (Resend) এখনো কনফিগার করা হয়নি। জরুরি প্রয়োজনে অ্যাডমিনের মাধ্যমে পাসওয়ার্ড রিসেট করুন।',
      });
    }

    if (method === 'POST' && path === '/auth/reset-password') {
      return fail('রিসেট লিংকটি অবৈধ বা মেয়াদোত্তীর্ণ। ইমেইল সার্ভিস কনফিগার না থাকলে অ্যাডমিনের সাথে যোগাযোগ করুন।', 400);
    }

    if (method === 'POST' && path === '/auth/verify-email') {
      return fail('ইমেইল যাচাই লিংকটি অবৈধ বা মেয়াদোত্তীর্ণ।', 400);
    }

    // -----------------------------------------------------------------------
    // PROTECTED ROUTES BELOW
    // -----------------------------------------------------------------------
    const user = await getAuthUser(req);
    if (!user) return fail('অনুগ্রহ করে প্রথমে লগইন করুন।', 401, 'UNAUTHORIZED');

    if (method === 'GET' && path === '/auth/me') {
      return json({
        success: true,
        user,
        emailConfigured: Boolean(Deno.env.get('RESEND_API_KEY') && Deno.env.get('EMAIL_FROM')),
      });
    }

    if (method === 'POST' && path === '/auth/resend-verification') {
      const configured = Boolean(Deno.env.get('RESEND_API_KEY') && Deno.env.get('EMAIL_FROM'));
      if (!configured) {
        return fail('ইমেইল সার্ভিস (Resend) এখনো কনফিগার করা হয়নি। পরে আবার চেষ্টা করুন।', 503);
      }
      return json({ success: true, message: 'যাচাই ইমেইল পাঠানো হয়েছে।' });
    }

    if (method === 'POST' && path === '/auth/change-password') {
      const b = await readBody(req);
      const currentPassword = String(b.currentPassword || '');
      const newPassword = String(b.newPassword || '');
      if (newPassword.length < 8) return fail('নতুন পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।', 400);

      const { data: fullUser } = await db.from('users').select('passwordHash').eq('id', user.id).single();
      if (!fullUser || !(await bcrypt.compare(currentPassword, fullUser.passwordHash))) {
        return fail('বর্তমান পাসওয়ার্ডটি সঠিক নয়।', 400);
      }
      const passwordHash = await bcrypt.hash(newPassword, 10);
      await db
        .from('users')
        .update({ passwordHash, mustChangePassword: false, updatedAt: new Date().toISOString() })
        .eq('id', user.id);
      await db.from('sessions').delete().eq('userId', user.id);

      const rawToken = randomToken(32);
      const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
      await db.from('sessions').insert({
        id: uid('ses'),
        userId: user.id,
        tokenHash: await sha256(rawToken),
        expiresAt: expiresAt.toISOString(),
      });
      return json({ success: true, message: 'পাসওয়ার্ড সফলভাবে পরিবর্তন করা হয়েছে।' }, 200, {
        'Set-Cookie': sessionCookie(rawToken, expiresAt),
      });
    }

    // -----------------------------------------------------------------------
    // SETTINGS
    // -----------------------------------------------------------------------
    if (method === 'GET' && path === '/settings') {
      const { data: settings } = await db.from('school_settings').select('*').eq('id', 'default').maybeSingle();
      return json({ success: true, settings });
    }

    if (method === 'PUT' && path === '/settings') {
      if (user.role !== 'ADMIN') return fail('অনুমতি নেই।', 403);
      const b = await readBody(req);
      const { data: settings, error } = await db
        .from('school_settings')
        .upsert({
          id: 'default',
          schoolName: b.schoolName || 'Sobujpata Biddyapith',
          banglaName: b.banglaName || 'সবুজপাতা বিদ্যাপীঠ',
          tagline: b.tagline || null,
          address: b.address || null,
          phone: b.phone || null,
          email: b.email || null,
          officeHours: b.officeHours || null,
          eiin: b.eiin || null,
          bkashNumber: b.bkashNumber || null,
          bkashAccountType: b.bkashAccountType || null,
          bkashInstructions: b.bkashInstructions || null,
          admissionNotice: b.admissionNotice || null,
          aboutText: b.aboutText || null,
          showGpa: b.showGpa ?? true,
          showClassPosition: b.showClassPosition ?? false,
          updatedAt: new Date().toISOString(),
        })
        .select('*')
        .single();
      if (error) return fail('সেটিংস সংরক্ষণ করা যায়নি।', 400);
      await audit(user, 'SETTINGS_UPDATED', 'SCHOOL_SETTING', 'default', 'স্কুল সেটিংস আপডেট করা হয়েছে।');
      return json({ success: true, message: 'স্কুল সেটিংস সফলভাবে সংরক্ষণ করা হয়েছে।', settings });
    }

    // -----------------------------------------------------------------------
    // REPORTS
    // -----------------------------------------------------------------------
    if (method === 'GET' && path === '/reports/admin-overview') {
      if (user.role !== 'ADMIN') return fail('অনুমতি নেই।', 403);
      const [stCnt, tCnt, pAdm, pPay, openInvs, enrs, recentPays] = await Promise.all([
        db.from('students').select('*', { count: 'exact', head: true }).eq('status', 'ACTIVE'),
        db.from('teachers').select('*', { count: 'exact', head: true }).eq('status', 'ACTIVE'),
        db.from('admission_applications').select('*', { count: 'exact', head: true }).eq('status', 'PENDING'),
        db.from('payments').select('*', { count: 'exact', head: true }).eq('status', 'PENDING'),
        db.from('invoices').select('studentId, totalAmount, paidAmount').in('status', ['UNPAID', 'PARTIALLY_PAID', 'OVERDUE']),
        db.from('enrollments').select('studentId, schoolClass:classes(name, banglaName, order)').eq('status', 'ACTIVE'),
        db
          .from('payments')
          .select('id, amount, method, trxId, status, createdAt, student:students(fullName, studentCode)')
          .order('createdAt', { ascending: false })
          .limit(6),
      ]);

      const classByStudent = new Map<string, { name: string; order: number }>();
      for (const e of (enrs.data || []) as any[]) {
        classByStudent.set(e.studentId, {
          name: e.schoolClass?.banglaName || e.schoolClass?.name || 'অন্যান্য',
          order: e.schoolClass?.order || 99,
        });
      }

      const duesMap = new Map<string, { className: string; dueAmount: number; order: number }>();
      let totalDues = 0;
      for (const i of (openInvs.data || []) as any[]) {
        const due = Math.max(0, Number(i.totalAmount) - Number(i.paidAmount));
        totalDues += due;
        const cls = classByStudent.get(i.studentId) || { name: 'অন্যান্য', order: 99 };
        const prev = duesMap.get(cls.name) || { className: cls.name, dueAmount: 0, order: cls.order };
        prev.dueAmount = Number((prev.dueAmount + due).toFixed(2));
        duesMap.set(cls.name, prev);
      }

      const startOfMonth = new Date();
      startOfMonth.setDate(1);
      startOfMonth.setHours(0, 0, 0, 0);
      const { data: monthPays } = await db
        .from('payments')
        .select('amount')
        .eq('status', 'APPROVED')
        .gte('reviewedAt', startOfMonth.toISOString());
      const collectedThisMonth = (monthPays || []).reduce((s: number, p: any) => s + Number(p.amount), 0);

      return json({
        success: true,
        metrics: {
          activeStudents: stCnt.count || 0,
          activeTeachers: tCnt.count || 0,
          pendingAdmissions: pAdm.count || 0,
          pendingPaymentsCount: pPay.count || 0,
          collectedThisMonth: Number(collectedThisMonth.toFixed(2)),
          totalDues: Number(totalDues.toFixed(2)),
        },
        duesByClass: Array.from(duesMap.values())
          .sort((a, b) => a.order - b.order)
          .map(({ className, dueAmount }) => ({ className, dueAmount })),
        recentPayments: (recentPays.data || []).map((p: any) => ({
          id: p.id,
          studentName: p.student?.fullName || '',
          studentCode: p.student?.studentCode || '',
          amount: Number(p.amount),
          method: p.method,
          trxId: p.trxId,
          status: p.status,
          createdAt: p.createdAt,
        })),
      });
    }

    if (method === 'GET' && path === '/reports/audit-logs') {
      if (user.role !== 'ADMIN') return fail('অনুমতি নেই।', 403);
      const { data: logs } = await db.from('audit_logs').select('*').order('createdAt', { ascending: false }).limit(80);
      return json({ success: true, logs: logs || [] });
    }

    // -----------------------------------------------------------------------
    // ACADEMICS
    // -----------------------------------------------------------------------
    if (method === 'GET' && path === '/academics/overview') {
      const [{ data: academicYears }, { data: classes }, { data: sections }, { data: subjects }, { data: assignments }] =
        await Promise.all([
          db.from('academic_years').select('*').order('startDate', { ascending: false }),
          db.from('classes').select('*').order('order', { ascending: true }),
          db.from('sections').select('*').order('name', { ascending: true }),
          db.from('subjects').select('*').order('name', { ascending: true }),
          db
            .from('teacher_assignments')
            .select(
              '*, academicYear:academic_years(id, name), schoolClass:classes(id, name, banglaName), section:sections(id, name), subject:subjects(id, name, banglaName), teacher:teachers(id, employeeCode, user:users(name, username))'
            ),
        ]);
      const classesWithSections = (classes || []).map((c: any) => ({
        ...c,
        sections: (sections || []).filter((s: any) => s.classId === c.id),
      }));
      return json({
        success: true,
        academicYears: academicYears || [],
        classes: classesWithSections,
        subjects: subjects || [],
        teacherAssignments: assignments || [],
      });
    }

    if (method === 'POST' && path === '/academics/assignments') {
      if (user.role !== 'ADMIN') return fail('অনুমতি নেই।', 403);
      const b = await readBody(req);
      const { data: assignment, error } = await db
        .from('teacher_assignments')
        .upsert(
          {
            id: uid('ta'),
            academicYearId: b.academicYearId,
            teacherId: b.teacherId,
            classId: b.classId,
            sectionId: b.sectionId,
            subjectId: b.subjectId,
            isClassTeacher: Boolean(b.isClassTeacher),
          },
          { onConflict: 'academicYearId,classId,sectionId,subjectId' }
        )
        .select('*')
        .single();
      if (error) return fail('দায়িত্ব নির্ধারণ করা যায়নি।', 400);
      await audit(user, 'TEACHER_ASSIGNED', 'TEACHER_ASSIGNMENT', assignment.id, 'শিক্ষকের বিষয় দায়িত্ব নির্ধারণ করা হয়েছে।');
      return json({ success: true, message: 'শিক্ষকের দায়িত্ব নির্ধারণ করা হয়েছে।', assignment }, 201);
    }

    const delAssign = path.match(/^\/academics\/assignments\/([^/]+)$/);
    if (method === 'DELETE' && delAssign) {
      if (user.role !== 'ADMIN') return fail('অনুমতি নেই।', 403);
      await db.from('teacher_assignments').delete().eq('id', delAssign[1]);
      return json({ success: true, message: 'দায়িত্বটি বাতিল করা হয়েছে।' });
    }

    if (method === 'POST' && path === '/academics/promote') {
      if (user.role !== 'ADMIN') return fail('অনুমতি নেই।', 403);
      const b = await readBody(req);
      if (!b.fromYearId || !b.fromClassId) return fail('বর্তমান শিক্ষাবর্ষ ও শ্রেণি নির্বাচন করুন।', 400);
      const { data: enrollments } = await db
        .from('enrollments')
        .select('*')
        .eq('academicYearId', b.fromYearId)
        .eq('classId', b.fromClassId)
        .eq('status', 'ACTIVE')
        .order('rollNumber', { ascending: true });

      if (!enrollments || enrollments.length === 0) {
        return fail('এই শ্রেণিতে কোনো সক্রিয় শিক্ষার্থী পাওয়া যায়নি।', 400);
      }

      if (b.graduate) {
        for (const e of enrollments) {
          await db.from('enrollments').update({ status: 'GRADUATED', updatedAt: new Date().toISOString() }).eq('id', e.id);
          await db.from('students').update({ status: 'GRADUATED', updatedAt: new Date().toISOString() }).eq('id', e.studentId);
        }
        await audit(user, 'STUDENTS_GRADUATED', 'ENROLLMENT', b.fromClassId, `${enrollments.length} জন শিক্ষার্থী গ্র্যাজুয়েট করা হয়েছে।`);
        return json({ success: true, message: `${enrollments.length} জন শিক্ষার্থী গ্র্যাজুয়েট / আর্কাইভ হিসেবে চিহ্নিত হয়েছে।` });
      }

      if (!b.toYearId || !b.toClassId || !b.toSectionId) {
        return fail('পরবর্তী শিক্ষাবর্ষ, শ্রেণি ও শাখা নির্বাচন করুন।', 400);
      }
      const { data: maxRolls } = await db
        .from('enrollments')
        .select('rollNumber')
        .eq('academicYearId', b.toYearId)
        .eq('classId', b.toClassId)
        .eq('sectionId', b.toSectionId)
        .order('rollNumber', { ascending: false })
        .limit(1);
      let nextRoll = (maxRolls?.[0]?.rollNumber || 0) + 1;
      let promoted = 0;
      for (const e of enrollments) {
        const { data: exists } = await db
          .from('enrollments')
          .select('id')
          .eq('studentId', e.studentId)
          .eq('academicYearId', b.toYearId)
          .maybeSingle();
        if (exists) continue;
        await db.from('enrollments').update({ status: 'PROMOTED', updatedAt: new Date().toISOString() }).eq('id', e.id);
        await db.from('enrollments').insert({
          id: uid('enr'),
          studentId: e.studentId,
          academicYearId: b.toYearId,
          classId: b.toClassId,
          sectionId: b.toSectionId,
          rollNumber: nextRoll++,
          status: 'ACTIVE',
          updatedAt: new Date().toISOString(),
        });
        promoted++;
      }
      await audit(user, 'STUDENTS_PROMOTED', 'ENROLLMENT', b.toClassId, `${promoted} জন শিক্ষার্থী পরবর্তী শ্রেণিতে উত্তীর্ণ হয়েছে।`);
      return json({ success: true, message: `${promoted} জন শিক্ষার্থী সফলভাবে পরবর্তী শ্রেণিতে উত্তীর্ণ হয়েছে।` });
    }

    // -----------------------------------------------------------------------
    // ADMISSIONS (STUDENTS + TEACHERS)
    // -----------------------------------------------------------------------
    if (method === 'GET' && path === '/admissions') {
      if (user.role !== 'ADMIN') return fail('অনুমতি নেই।', 403);
      const status = url.searchParams.get('status');
      let q = db
        .from('admission_applications')
        .select('*, desiredClass:classes(id, name, banglaName), academicYear:academic_years(id, name)')
        .order('createdAt', { ascending: false });
      if (status) q = q.eq('status', status);
      const { data: applications } = await q;
      return json({ success: true, applications: applications || [] });
    }

    const admApprove = path.match(/^\/admissions\/([^/]+)\/approve$/);
    if (method === 'POST' && admApprove) {
      if (user.role !== 'ADMIN') return fail('অনুমতি নেই।', 403);
      const b = await readBody(req);
      const { data: app } = await db
        .from('admission_applications')
        .select('*, desiredClass:classes(*), academicYear:academic_years(*)')
        .eq('id', admApprove[1])
        .maybeSingle();
      if (!app || app.status !== 'PENDING') return fail('আবেদনটি পাওয়া যায়নি বা ইতিমধ্যেই প্রক্রিয়াকৃত।', 400);

      const { count } = await db.from('students').select('*', { count: 'exact', head: true });
      const studentCode = `STU-2026-${String((count || 0) + 1).padStart(4, '0')}`;
      const { data: existingRolls } = await db
        .from('enrollments')
        .select('rollNumber')
        .eq('academicYearId', app.academicYearId)
        .eq('classId', app.desiredClassId)
        .eq('sectionId', b.sectionId)
        .order('rollNumber', { ascending: false })
        .limit(1);
      const rollNumber = (existingRolls?.[0]?.rollNumber || 0) + 1;
      const pw = tempPassword();
      const userId = uid('usr');
      const studentId = uid('stu');

      await db.from('users').insert({
        id: userId,
        username: studentCode,
        email: app.guardianEmail || null,
        passwordHash: await bcrypt.hash(pw, 10),
        name: app.studentName,
        role: 'STUDENT',
        status: 'ACTIVE',
        mustChangePassword: true,
        updatedAt: new Date().toISOString(),
      });
      await db.from('students').insert({
        id: studentId,
        userId,
        studentCode,
        fullName: app.studentName,
        banglaName: app.banglaName,
        dateOfBirth: app.dateOfBirth,
        gender: app.gender,
        guardianName: app.guardianName,
        guardianPhone: app.guardianPhone,
        guardianEmail: app.guardianEmail,
        address: app.address,
        status: 'ACTIVE',
        updatedAt: new Date().toISOString(),
      });
      await db.from('enrollments').insert({
        id: uid('enr'),
        studentId,
        academicYearId: app.academicYearId,
        classId: app.desiredClassId,
        sectionId: b.sectionId,
        rollNumber,
        status: 'ACTIVE',
        updatedAt: new Date().toISOString(),
      });

      // Automatically create Admission Fee + current month Tuition Fee invoices if configured
      const { data: feeTypes } = await db.from('fee_types').select('id, code');
      const admFt = (feeTypes || []).find((f: any) => f.code === 'ADMISSION_FEE');
      const monFt = (feeTypes || []).find((f: any) => f.code === 'MONTHLY_TUITION');
      const { data: structs } = await db
        .from('fee_structures')
        .select('*')
        .eq('academicYearId', app.academicYearId)
        .eq('classId', app.desiredClassId);
      if (admFt) {
        const fs = (structs || []).find((s: any) => s.feeTypeId === admFt.id);
        if (fs && Number(fs.amount) > 0) {
          await db.from('invoices').insert({
            id: uid('inv'),
            invoiceNumber: `INV-ADM-${studentCode.slice(-4)}`,
            studentId,
            academicYearId: app.academicYearId,
            feeTypeId: admFt.id,
            billingPeriod: 'ADMISSION',
            title: 'ভর্তি ফি',
            totalAmount: fs.amount,
            paidAmount: 0,
            status: 'UNPAID',
            dueDate: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          });
        }
      }
      if (monFt) {
        const fs = (structs || []).find((s: any) => s.feeTypeId === monFt.id);
        const bp = new Date().toISOString().slice(0, 7);
        if (fs && Number(fs.amount) > 0) {
          await db.from('invoices').insert({
            id: uid('inv'),
            invoiceNumber: `INV-${bp.replace('-', '')}-${studentCode.slice(-4)}`,
            studentId,
            academicYearId: app.academicYearId,
            feeTypeId: monFt.id,
            billingPeriod: bp,
            title: `মাসিক বেতন (${bp})`,
            totalAmount: fs.amount,
            paidAmount: 0,
            status: 'UNPAID',
            dueDate: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          });
        }
      }

      await db
        .from('admission_applications')
        .update({ status: 'APPROVED', reviewedById: user.id, reviewedAt: new Date().toISOString(), updatedAt: new Date().toISOString() })
        .eq('id', app.id);
      await audit(user, 'ADMISSION_APPROVED', 'ADMISSION_APPLICATION', app.id, `${app.studentName} ভর্তি অনুমোদিত (${studentCode})`);

      return json({
        success: true,
        message: 'ভর্তি আবেদন অনুমোদিত হয়েছে এবং শিক্ষার্থী অ্যাকাউন্ট তৈরি হয়েছে।',
        student: { id: studentId, studentCode, fullName: app.studentName, rollNumber },
        temporaryPassword: pw,
      });
    }

    const admReject = path.match(/^\/admissions\/([^/]+)\/reject$/);
    if (method === 'POST' && admReject) {
      if (user.role !== 'ADMIN') return fail('অনুমতি নেই।', 403);
      const b = await readBody(req);
      await db
        .from('admission_applications')
        .update({ status: 'REJECTED', rejectReason: b.reason || 'বাতিল', reviewedById: user.id, reviewedAt: new Date().toISOString() })
        .eq('id', admReject[1]);
      return json({ success: true, message: 'ভর্তি আবেদনটি বাতিল করা হয়েছে।' });
    }

    if (method === 'GET' && path === '/admissions/teachers') {
      if (user.role !== 'ADMIN') return fail('অনুমতি নেই।', 403);
      const status = url.searchParams.get('status');
      let q = db.from('teacher_applications').select('*').order('createdAt', { ascending: false });
      if (status) q = q.eq('status', status);
      const { data: applications } = await q;
      return json({ success: true, applications: applications || [] });
    }

    const tAdmApprove = path.match(/^\/admissions\/teachers\/([^/]+)\/approve$/);
    if (method === 'POST' && tAdmApprove) {
      if (user.role !== 'ADMIN') return fail('অনুমতি নেই।', 403);
      const b = await readBody(req);
      const { data: app } = await db.from('teacher_applications').select('*').eq('id', tAdmApprove[1]).maybeSingle();
      if (!app || app.status !== 'PENDING') return fail('আবেদনটি পাওয়া যায়নি।', 400);

      const { count } = await db.from('teachers').select('*', { count: 'exact', head: true });
      const employeeCode = `TCH-${String((count || 0) + 1).padStart(3, '0')}`;
      const pw = tempPassword();
      const userId = uid('usr');
      const teacherId = uid('tch');

      await db.from('users').insert({
        id: userId,
        username: employeeCode,
        email: app.email.toLowerCase(),
        passwordHash: await bcrypt.hash(pw, 10),
        name: app.fullName,
        role: 'TEACHER',
        status: 'ACTIVE',
        mustChangePassword: true,
        updatedAt: new Date().toISOString(),
      });
      await db.from('teachers').insert({
        id: teacherId,
        userId,
        employeeCode,
        phone: app.phone,
        qualification: app.qualification,
        designation: b.designation || 'Assistant Teacher',
        status: 'ACTIVE',
        updatedAt: new Date().toISOString(),
      });
      if (b.classId && b.sectionId && b.subjectId) {
        const { data: year } = await db.from('academic_years').select('id').eq('isCurrent', true).maybeSingle();
        if (year) {
          await db.from('teacher_assignments').upsert(
            {
              id: uid('ta'),
              academicYearId: year.id,
              teacherId,
              classId: b.classId,
              sectionId: b.sectionId,
              subjectId: b.subjectId,
              isClassTeacher: Boolean(b.isClassTeacher),
            },
            { onConflict: 'academicYearId,classId,sectionId,subjectId' }
          );
        }
      }
      await db
        .from('teacher_applications')
        .update({ status: 'APPROVED', reviewedById: user.id, reviewedAt: new Date().toISOString() })
        .eq('id', app.id);
      await audit(user, 'TEACHER_APP_APPROVED', 'TEACHER_APPLICATION', app.id, `${app.fullName} শিক্ষক আবেদন অনুমোদিত (${employeeCode})`);
      return json({
        success: true,
        message: 'শিক্ষক আবেদন অনুমোদিত হয়েছে।',
        teacher: { id: teacherId, employeeCode },
        temporaryPassword: pw,
      });
    }

    const tAdmReject = path.match(/^\/admissions\/teachers\/([^/]+)\/reject$/);
    if (method === 'POST' && tAdmReject) {
      if (user.role !== 'ADMIN') return fail('অনুমতি নেই।', 403);
      const b = await readBody(req);
      await db
        .from('teacher_applications')
        .update({ status: 'REJECTED', rejectReason: b.reason || 'বাতিল', reviewedById: user.id, reviewedAt: new Date().toISOString() })
        .eq('id', tAdmReject[1]);
      return json({ success: true, message: 'শিক্ষক আবেদনটি বাতিল করা হয়েছে।' });
    }

    // -----------------------------------------------------------------------
    // USERS (ADMIN + SELF)
    // -----------------------------------------------------------------------
    if (method === 'GET' && path === '/users/students') {
      if (user.role !== 'ADMIN') return fail('অনুমতি নেই।', 403);
      const search = (url.searchParams.get('search') || '').trim().toLowerCase();
      const status = url.searchParams.get('status') || '';
      const limit = Math.min(200, Number(url.searchParams.get('limit') || 100));
      let q = db
        .from('students')
        .select('*, user:users(id, username, email, status, lastLoginAt), enrollments(rollNumber, schoolClass:classes(name, banglaName), section:sections(name))')
        .order('createdAt', { ascending: false })
        .limit(limit);
      if (status) q = q.eq('status', status);
      const { data: students } = await q;
      const filtered = search
        ? (students || []).filter(
            (s: any) =>
              String(s.fullName || '').toLowerCase().includes(search) ||
              String(s.studentCode || '').toLowerCase().includes(search) ||
              String(s.guardianPhone || '').toLowerCase().includes(search)
          )
        : students || [];
      return json({ success: true, students: filtered });
    }

    if (method === 'GET' && path === '/users/teachers') {
      if (user.role !== 'ADMIN') return fail('অনুমতি নেই।', 403);
      const { data: teachers } = await db
        .from('teachers')
        .select('*, user:users(id, name, username, email, status), assignments:teacher_assignments(schoolClass:classes(name), section:sections(name), subject:subjects(name))')
        .order('createdAt', { ascending: false });
      return json({ success: true, teachers: teachers || [] });
    }

    if (method === 'POST' && path === '/users/teachers') {
      if (user.role !== 'ADMIN') return fail('অনুমতি নেই।', 403);
      const b = await readBody(req);
      const { count } = await db.from('teachers').select('*', { count: 'exact', head: true });
      const employeeCode = `TCH-${String((count || 0) + 1).padStart(3, '0')}`;
      const pw = tempPassword();
      const userId = uid('usr');
      const teacherId = uid('tch');
      await db.from('users').insert({
        id: userId,
        username: employeeCode,
        email: String(b.email).toLowerCase(),
        passwordHash: await bcrypt.hash(pw, 10),
        name: b.name,
        role: 'TEACHER',
        status: 'ACTIVE',
        mustChangePassword: true,
        updatedAt: new Date().toISOString(),
      });
      const { data: teacher } = await db
        .from('teachers')
        .insert({
          id: teacherId,
          userId,
          employeeCode,
          phone: b.phone,
          designation: b.designation || 'Assistant Teacher',
          status: 'ACTIVE',
          updatedAt: new Date().toISOString(),
        })
        .select('*, user:users(id, name, email, username)')
        .single();
      await audit(user, 'TEACHER_CREATED', 'TEACHER', teacherId, `নতুন শিক্ষক তৈরি (${employeeCode})`);
      return json({ success: true, message: 'নতুন শিক্ষক তৈরি হয়েছে।', teacher, temporaryPassword: pw }, 201);
    }

    const userStatus = path.match(/^\/users\/([^/]+)\/status$/);
    if (method === 'PATCH' && userStatus) {
      if (user.role !== 'ADMIN') return fail('অনুমতি নেই।', 403);
      const b = await readBody(req);
      await db.from('users').update({ status: b.status }).eq('id', userStatus[1]);
      await db.from('students').update({ status: b.status }).eq('userId', userStatus[1]);
      await db.from('teachers').update({ status: b.status }).eq('userId', userStatus[1]);
      if (b.status !== 'ACTIVE') await db.from('sessions').delete().eq('userId', userStatus[1]);
      await audit(user, 'USER_STATUS_CHANGED', 'USER', userStatus[1], `ব্যবহারকারীর স্ট্যাটাস ${b.status} করা হয়েছে।`);
      return json({ success: true, message: `স্ট্যাটাস ${b.status} করা হয়েছে।` });
    }

    const userReset = path.match(/^\/users\/([^/]+)\/manual-reset-password$/);
    if (method === 'POST' && userReset) {
      if (user.role !== 'ADMIN') return fail('অনুমতি নেই।', 403);
      const pw = tempPassword();
      const { data: u } = await db
        .from('users')
        .update({ passwordHash: await bcrypt.hash(pw, 10), mustChangePassword: true })
        .eq('id', userReset[1])
        .select('username')
        .single();
      await db.from('sessions').delete().eq('userId', userReset[1]);
      await audit(user, 'MANUAL_PASSWORD_RESET', 'USER', userReset[1], `অ্যাডমিন কর্তৃক পাসওয়ার্ড রিসেট (${u?.username})`);
      return json({ success: true, message: 'অস্থায়ী পাসওয়ার্ড তৈরি হয়েছে।', username: u?.username, temporaryPassword: pw });
    }

    if (method === 'GET' && path === '/users/me/student-profile') {
      if (user.role !== 'STUDENT') return fail('অনুমতি নেই।', 403);
      const { data: student } = await db
        .from('students')
        .select('*, enrollments(*, schoolClass:classes(name, banglaName), section:sections(name, teacherAssignments:teacher_assignments(id, subject:subjects(name, banglaName), teacher:teachers(user:users(name)))))')
        .eq('id', user.studentId)
        .maybeSingle();
      return json({ success: true, student });
    }

    if (method === 'GET' && path === '/users/me/teacher-assignments') {
      if (user.role !== 'TEACHER') return fail('অনুমতি নেই।', 403);
      const { data: assignments } = await db
        .from('teacher_assignments')
        .select('*, academicYear:academic_years(name), schoolClass:classes(name, banglaName), section:sections(name), subject:subjects(name, banglaName)')
        .eq('teacherId', user.teacherId);
      return json({ success: true, assignments: assignments || [] });
    }

    if (method === 'GET' && path === '/users/me/teacher-students') {
      if (user.role !== 'TEACHER') return fail('অনুমতি নেই।', 403);
      const { data: asg } = await db.from('teacher_assignments').select('classId, sectionId').eq('teacherId', user.teacherId);
      if (!asg || asg.length === 0) return json({ success: true, enrollments: [] });
      const allowed = new Set(asg.map((a: any) => `${a.classId}:${a.sectionId}`));
      const classIds = [...new Set(asg.map((a: any) => a.classId))];
      const { data: enrollments } = await db
        .from('enrollments')
        .select('*, student:students(id, studentCode, fullName, guardianName, guardianPhone), schoolClass:classes(name, banglaName), section:sections(name)')
        .in('classId', classIds)
        .eq('status', 'ACTIVE');
      const filtered = (enrollments || []).filter((e: any) => allowed.has(`${e.classId}:${e.sectionId}`));
      return json({ success: true, enrollments: filtered });
    }

    // -----------------------------------------------------------------------
    // FEES & INVOICES
    // -----------------------------------------------------------------------
    if (method === 'GET' && path === '/fees/structures') {
      if (user.role !== 'ADMIN') return fail('অনুমতি নেই।', 403);
      const [{ data: feeTypes }, { data: structures }, { data: academicYears }, { data: classes }] = await Promise.all([
        db.from('fee_types').select('*'),
        db.from('fee_structures').select('*, academicYear:academic_years(id, name), schoolClass:classes(id, name, banglaName, order), feeType:fee_types(*)'),
        db.from('academic_years').select('*').order('startDate', { ascending: false }),
        db.from('classes').select('*').order('order', { ascending: true }),
      ]);
      return json({
        success: true,
        feeTypes: feeTypes || [],
        structures: structures || [],
        academicYears: academicYears || [],
        classes: classes || [],
      });
    }

    if (method === 'POST' && path === '/fees/structures') {
      if (user.role !== 'ADMIN') return fail('অনুমতি নেই।', 403);
      const b = await readBody(req);
      const { data: structure, error } = await db
        .from('fee_structures')
        .upsert(
          {
            id: uid('fs'),
            academicYearId: b.academicYearId,
            classId: b.classId,
            feeTypeId: b.feeTypeId,
            amount: Number(b.amount),
            dueDayOfMonth: Number(b.dueDayOfMonth || 10),
            isActive: true,
            updatedAt: new Date().toISOString(),
          },
          { onConflict: 'academicYearId,classId,feeTypeId' }
        )
        .select('*')
        .single();
      if (error) return fail('ফি কাঠামো সংরক্ষণ করা যায়নি।', 400);
      await audit(user, 'FEE_STRUCTURE_UPDATED', 'FEE_STRUCTURE', structure.id, `ফি কাঠামো আপডেট (${b.amount} টাকা)`);
      return json({ success: true, message: 'ফি কাঠামো সংরক্ষিত হয়েছে।', structure }, 201);
    }

    if (method === 'POST' && path === '/fees/generate-monthly') {
      if (user.role !== 'ADMIN') return fail('অনুমতি নেই।', 403);
      const b = await readBody(req);
      const billingPeriod = String(b.billingPeriod || new Date().toISOString().slice(0, 7));
      const { data: feeType } = await db.from('fee_types').select('id').eq('code', 'MONTHLY_TUITION').single();
      const { data: structs } = await db
        .from('fee_structures')
        .select('*')
        .eq('academicYearId', b.academicYearId)
        .eq('feeTypeId', feeType.id);
      const { data: enrs } = await db
        .from('enrollments')
        .select('studentId, classId, student:students(studentCode)')
        .eq('academicYearId', b.academicYearId)
        .eq('status', 'ACTIVE');
      let created = 0;
      let skipped = 0;
      for (const e of (enrs || []) as any[]) {
        const fs = (structs || []).find((s: any) => s.classId === e.classId);
        if (!fs) {
          skipped++;
          continue;
        }
        const { data: ex } = await db
          .from('invoices')
          .select('id')
          .eq('studentId', e.studentId)
          .eq('academicYearId', b.academicYearId)
          .eq('feeTypeId', feeType.id)
          .eq('billingPeriod', billingPeriod)
          .maybeSingle();
        if (ex) {
          skipped++;
          continue;
        }
        await db.from('invoices').insert({
          id: uid('inv'),
          invoiceNumber: `INV-${billingPeriod.replace('-', '')}-${String(e.student?.studentCode || uid('x')).slice(-6)}`,
          studentId: e.studentId,
          academicYearId: b.academicYearId,
          feeTypeId: feeType.id,
          billingPeriod,
          title: `মাসিক বেতন (${billingPeriod})`,
          totalAmount: fs.amount,
          paidAmount: 0,
          status: 'UNPAID',
          dueDate: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });
        created++;
      }
      await audit(user, 'MONTHLY_INVOICES_GENERATED', 'INVOICE', billingPeriod, `${billingPeriod} মাসের ${created}টি ইনভয়েস তৈরি`);
      return json({
        success: true,
        message: `${billingPeriod} মাসের ${created}টি ইনভয়েস তৈরি হয়েছে (${skipped}টি স্কিপড)।`,
        createdCount: created,
        skippedCount: skipped,
      });
    }

    if (method === 'GET' && path === '/fees/invoices') {
      const status = url.searchParams.get('status') || '';
      let q = db
        .from('invoices')
        .select('*, student:students(id, studentCode, fullName)')
        .order('createdAt', { ascending: false })
        .limit(200);
      if (user.role === 'STUDENT') q = q.eq('studentId', user.studentId);
      if (status) q = q.eq('status', status);
      const { data: invoices } = await q;
      const formatted = (invoices || []).map((i: any) => ({
        ...i,
        totalAmount: Number(i.totalAmount),
        paidAmount: Number(i.paidAmount),
        dueAmount: Math.max(0, Number(i.totalAmount) - Number(i.paidAmount)),
      }));
      const totalDue = formatted.reduce((s: number, i: any) => s + (i.status === 'CANCELLED' ? 0 : i.dueAmount), 0);
      return json({ success: true, invoices: formatted, totalDue });
    }

    if (method === 'GET' && path === '/fees/my-summary') {
      if (user.role !== 'STUDENT') return fail('অনুমতি নেই।', 403);
      const [{ data: invs }, { data: bkash }] = await Promise.all([
        db.from('invoices').select('totalAmount, paidAmount, status').eq('studentId', user.studentId).neq('status', 'CANCELLED'),
        db.from('school_settings').select('bkashNumber, bkashAccountType, bkashInstructions').eq('id', 'default').maybeSingle(),
      ]);
      const totalBilled = (invs || []).reduce((s: number, i: any) => s + Number(i.totalAmount), 0);
      const totalPaid = (invs || []).reduce((s: number, i: any) => s + Number(i.paidAmount), 0);
      return json({
        success: true,
        summary: { totalBilled, totalPaid, totalDue: Math.max(0, totalBilled - totalPaid) },
        bkash,
      });
    }

    // -----------------------------------------------------------------------
    // PAYMENTS
    // -----------------------------------------------------------------------
    if (method === 'GET' && path === '/payments') {
      const status = url.searchParams.get('status') || '';
      let q = db
        .from('payments')
        .select('*, student:students(id, studentCode, fullName)')
        .order('createdAt', { ascending: false })
        .limit(150);
      if (user.role === 'STUDENT') q = q.eq('studentId', user.studentId);
      if (status) q = q.eq('status', status);
      const { data: payments } = await q;
      return json({ success: true, payments: (payments || []).map((p: any) => ({ ...p, amount: Number(p.amount) })) });
    }

    if (method === 'POST' && path === '/payments/bkash-claim') {
      if (user.role !== 'STUDENT') return fail('অনুমতি নেই।', 403);
      const b = await readBody(req);
      const trxId = String(b.trxId || '').trim().toUpperCase();
      const amount = Number(b.amount);
      if (!trxId || !amount || amount <= 0 || !b.senderNumber) {
        return fail('সকল প্রয়োজনীয় পেমেন্ট তথ্য দিন।', 400);
      }
      const { data: dup } = await db.from('payments').select('id').eq('trxId', trxId).maybeSingle();
      if (dup) return fail('এই bKash TrxID ইতিমধ্যেই জমা দেওয়া হয়েছে।', 409, 'DUPLICATE_TRXID');
      const { data: payment, error } = await db
        .from('payments')
        .insert({
          id: uid('pay'),
          studentId: user.studentId,
          method: 'BKASH_MANUAL',
          amount,
          senderNumber: String(b.senderNumber).trim(),
          trxId,
          referenceNote: b.referenceNote ? String(b.referenceNote).slice(0, 200) : null,
          status: 'PENDING',
          updatedAt: new Date().toISOString(),
        })
        .select('*')
        .single();
      if (error) return fail('পেমেন্ট তথ্য জমা দেওয়া যায়নি। TrxID পূর্বে ব্যবহৃত হতে পারে।', 400);
      return json({ success: true, message: 'আপনার bKash পেমেন্ট তথ্য জমা হয়েছে (Pending)। অ্যাডমিন যাচাইয়ের পর বকেয়া কমবে।', payment }, 201);
    }

    if (method === 'POST' && path === '/payments/cash') {
      if (user.role !== 'ADMIN') return fail('অনুমতি নেই।', 403);
      const b = await readBody(req);
      const amount = Number(b.amount);
      if (!b.studentId || !amount || amount <= 0) return fail('শিক্ষার্থী ও সঠিক টাকার পরিমাণ দিন।', 400);
      const receiptNumber = `RCP-2026-${String(Math.floor(10000 + Math.random() * 89999))}`;
      const payId = uid('pay');
      const { data: payment, error } = await db
        .from('payments')
        .insert({
          id: payId,
          studentId: b.studentId,
          method: 'CASH',
          amount,
          referenceNote: b.referenceNote || 'অফিসে ক্যাশ গ্রহণ',
          status: 'APPROVED',
          receiptNumber,
          reviewedById: user.id,
          reviewedAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        })
        .select('*')
        .single();
      if (error) return fail('ক্যাশ পেমেন্ট সংরক্ষণ করা যায়নি।', 400);
      await allocatePaymentToInvoices(payId, b.studentId, amount);
      await audit(user, 'CASH_PAYMENT_RECORDED', 'PAYMENT', payId, `ক্যাশ পেমেন্ট গৃহীত (${receiptNumber}, ${amount} টাকা)`);
      return json({ success: true, message: `ক্যাশ পেমেন্ট গৃহীত হয়েছে (রসিদ: ${receiptNumber})।`, payment }, 201);
    }

    const payApprove = path.match(/^\/payments\/([^/]+)\/approve$/);
    if (method === 'POST' && payApprove) {
      if (user.role !== 'ADMIN') return fail('অনুমতি নেই।', 403);
      const { data: pay } = await db.from('payments').select('*').eq('id', payApprove[1]).maybeSingle();
      if (!pay || pay.status !== 'PENDING') return fail('পেমেন্ট পাওয়া যায়নি বা ইতিমধ্যেই যাচাইকৃত।', 400);
      const receiptNumber = `RCP-2026-${String(Math.floor(10000 + Math.random() * 89999))}`;
      await db
        .from('payments')
        .update({ status: 'APPROVED', receiptNumber, reviewedById: user.id, reviewedAt: new Date().toISOString(), updatedAt: new Date().toISOString() })
        .eq('id', pay.id);
      await allocatePaymentToInvoices(pay.id, pay.studentId, Number(pay.amount));
      await audit(user, 'PAYMENT_APPROVED', 'PAYMENT', pay.id, `পেমেন্ট অনুমোদিত (${receiptNumber}, ${pay.amount} টাকা)`);
      return json({ success: true, message: `পেমেন্ট অনুমোদিত হয়েছে ও বকেয়া সমন্বয় করা হয়েছে (রসিদ: ${receiptNumber})।` });
    }

    const payReject = path.match(/^\/payments\/([^/]+)\/reject$/);
    if (method === 'POST' && payReject) {
      if (user.role !== 'ADMIN') return fail('অনুমতি নেই।', 403);
      const b = await readBody(req);
      await db
        .from('payments')
        .update({ status: 'REJECTED', rejectReason: b.reason || 'বাতিল', reviewedById: user.id, reviewedAt: new Date().toISOString() })
        .eq('id', payReject[1]);
      await audit(user, 'PAYMENT_REJECTED', 'PAYMENT', payReject[1], `পেমেন্ট বাতিল: ${b.reason || 'তথ্য মেলেনি'}`);
      return json({ success: true, message: 'পেমেন্টটি বাতিল করা হয়েছে।' });
    }

    const payReceipt = path.match(/^\/payments\/([^/]+)\/receipt$/);
    if (method === 'GET' && payReceipt) {
      const { data: pay } = await db
        .from('payments')
        .select('*, student:students(id, studentCode, fullName, guardianName)')
        .eq('id', payReceipt[1])
        .maybeSingle();
      if (!pay) return fail('রসিদ পাওয়া যায়নি।', 404);
      if (user.role === 'STUDENT' && pay.studentId !== user.studentId) return fail('অনুমতি নেই।', 403);
      if (user.role === 'TEACHER') return fail('অনুমতি নেই।', 403);
      if (pay.status !== 'APPROVED') return fail('শুধুমাত্র অনুমোদিত পেমেন্টের রসিদ পাওয়া যায়।', 400);

      const { data: school } = await db.from('school_settings').select('schoolName, bkashNumber, phone').eq('id', 'default').maybeSingle();
      const pdfDoc = await PDFDocument.create();
      const page = pdfDoc.addPage([595, 420]);
      const bold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
      const reg = await pdfDoc.embedFont(StandardFonts.Helvetica);

      page.drawRectangle({ x: 24, y: 24, width: 547, height: 372, borderColor: rgb(0.08, 0.27, 0.21), borderWidth: 1.8 });
      page.drawText(safePdfText(school?.schoolName || 'Sobujpata Biddyapith').toUpperCase(), { x: 46, y: 356, size: 17, font: bold, color: rgb(0.08, 0.27, 0.21) });
      page.drawText('OFFICIAL PAYMENT RECEIPT', { x: 46, y: 334, size: 11, font: reg, color: rgb(0.32, 0.37, 0.35) });
      page.drawLine({ start: { x: 46, y: 322 }, end: { x: 549, y: 322 }, thickness: 1, color: rgb(0.88, 0.86, 0.82) });

      const lines = [
        ['Receipt Number', pay.receiptNumber || '-'],
        ['Student Name', pay.student?.fullName || '-'],
        ['Student ID', pay.student?.studentCode || '-'],
        ['Guardian', pay.student?.guardianName || '-'],
        ['Payment Method', pay.method === 'BKASH_MANUAL' ? 'bKash (Manual Verified)' : 'Cash'],
        ['bKash TrxID', pay.trxId || 'N/A'],
        ['Amount Paid', `BDT ${Number(pay.amount).toFixed(2)}`],
        ['Approved Date', new Date(pay.reviewedAt || pay.createdAt).toISOString().slice(0, 10)],
      ];
      let y = 290;
      for (const [label, val] of lines) {
        page.drawText(label + ':', { x: 46, y, size: 11, font: bold, color: rgb(0.11, 0.14, 0.13) });
        page.drawText(safePdfText(val), { x: 200, y, size: 11, font: reg, color: rgb(0.11, 0.14, 0.13) });
        y -= 26;
      }
      page.drawText(`Contact: ${safePdfText(school?.phone || '01319124986')}  |  Verified electronically`, {
        x: 46,
        y: 48,
        size: 9,
        font: reg,
        color: rgb(0.4, 0.45, 0.42),
      });

      const pdfBytes = await pdfDoc.save();
      return new Response(pdfBytes, {
        status: 200,
        headers: {
          'Content-Type': 'application/pdf',
          'Content-Disposition': `attachment; filename="receipt-${safePdfText(pay.receiptNumber || pay.id)}.pdf"`,
        },
      });
    }

    // -----------------------------------------------------------------------
    // EXAMS & MARKS
    // -----------------------------------------------------------------------
    if (method === 'GET' && path === '/exams') {
      const { data: exams } = await db
        .from('exams')
        .select('*, academicYear:academic_years(id, name), schoolClass:classes(id, name, banglaName), examSubjects:exam_subjects(*, subject:subjects(id, name, banglaName))')
        .order('startDate', { ascending: false });
      return json({ success: true, exams: exams || [] });
    }

    if (method === 'POST' && path === '/exams') {
      if (user.role !== 'ADMIN') return fail('অনুমতি নেই।', 403);
      const b = await readBody(req);
      if (!b.academicYearId || !b.classId || !b.name || !b.termCode || !b.startDate || !b.endDate) {
        return fail('পরীক্ষার সকল তথ্য পূরণ করুন।', 400);
      }
      const examId = uid('exm');
      const { data: exam, error } = await db
        .from('exams')
        .insert({
          id: examId,
          academicYearId: b.academicYearId,
          classId: b.classId,
          name: String(b.name).trim(),
          banglaName: b.banglaName || b.name,
          termCode: String(b.termCode).trim().toUpperCase(),
          startDate: new Date(b.startDate).toISOString(),
          endDate: new Date(b.endDate).toISOString(),
          status: 'DRAFT',
          updatedAt: new Date().toISOString(),
        })
        .select('*')
        .single();
      if (error) return fail('পরীক্ষা তৈরি করা যায়নি।', 400);

      // Auto-attach class subjects
      const { data: cs } = await db.from('class_subjects').select('*').eq('classId', b.classId);
      for (const c of cs || []) {
        await db.from('exam_subjects').insert({
          id: uid('exs'),
          examId,
          subjectId: c.subjectId,
          fullMarks: c.fullMarks || 100,
          passMarks: c.passMarks || 33,
        });
      }
      await audit(user, 'EXAM_CREATED', 'EXAM', examId, `নতুন পরীক্ষা তৈরি: ${b.name}`);
      return json({ success: true, message: 'পরীক্ষা সফলভাবে তৈরি হয়েছে।', exam }, 201);
    }

    const examStatus = path.match(/^\/exams\/([^/]+)\/status$/);
    if (method === 'PATCH' && examStatus) {
      if (user.role !== 'ADMIN') return fail('অনুমতি নেই।', 403);
      const b = await readBody(req);
      const status = String(b.status || '').toUpperCase();
      if (!['DRAFT', 'LOCKED', 'PUBLISHED'].includes(status)) return fail('অবৈধ স্ট্যাটাস।', 400);
      await db
        .from('exams')
        .update({
          status,
          publishedAt: status === 'PUBLISHED' ? new Date().toISOString() : null,
          updatedAt: new Date().toISOString(),
        })
        .eq('id', examStatus[1]);
      await audit(user, `EXAM_${status}`, 'EXAM', examStatus[1], `পরীক্ষার অবস্থা ${status} করা হয়েছে।`);
      return json({ success: true, message: `পরীক্ষার অবস্থা ${status} করা হয়েছে।` });
    }

    const marksMatch = path.match(/^\/exams\/([^/]+)\/subjects\/([^/]+)\/marks$/);
    if (marksMatch) {
      const examId = marksMatch[1];
      const subjectId = marksMatch[2];
      if (!['ADMIN', 'TEACHER'].includes(user.role)) return fail('অনুমতি নেই।', 403);

      const { data: exam } = await db.from('exams').select('*').eq('id', examId).maybeSingle();
      if (!exam) return fail('পরীক্ষা পাওয়া যায়নি।', 404);
      const { data: examSubject } = await db
        .from('exam_subjects')
        .select('*, subject:subjects(id, name, banglaName)')
        .eq('examId', examId)
        .eq('subjectId', subjectId)
        .maybeSingle();
      if (!examSubject) return fail('এই পরীক্ষায় এই বিষয়টি যুক্ত নেই।', 404);

      if (user.role === 'TEACHER') {
        const { data: asg } = await db
          .from('teacher_assignments')
          .select('id')
          .eq('teacherId', user.teacherId)
          .eq('academicYearId', exam.academicYearId)
          .eq('classId', exam.classId)
          .eq('subjectId', subjectId)
          .limit(1);
        if (!asg || asg.length === 0) {
          return fail('এই বিষয়ে নম্বর দেখার বা এন্ট্রি করার অনুমতি আপনার নেই।', 403, 'FORBIDDEN_SUBJECT');
        }
      }

      if (method === 'GET') {
        const { data: enrs } = await db
          .from('enrollments')
          .select('studentId, rollNumber, student:students(id, studentCode, fullName, banglaName)')
          .eq('academicYearId', exam.academicYearId)
          .eq('classId', exam.classId)
          .eq('status', 'ACTIVE')
          .order('rollNumber', { ascending: true });
        const { data: results } = await db.from('results').select('*').eq('examSubjectId', examSubject.id);
        const rMap = new Map((results || []).map((r: any) => [r.studentId, r]));
        return json({
          success: true,
          exam,
          examSubject,
          rows: (enrs || []).map((e: any) => {
            const r = rMap.get(e.studentId);
            return {
              studentId: e.studentId,
              studentCode: e.student?.studentCode,
              studentName: e.student?.banglaName || e.student?.fullName,
              rollNumber: e.rollNumber,
              marksObtained: r ? Number(r.marksObtained) : null,
              grade: r?.grade ?? null,
              gpa: r ? Number(r.gpa) : null,
            };
          }),
        });
      }

      if (method === 'POST') {
        if (exam.status !== 'DRAFT') return fail('পরীক্ষাটি লক বা প্রকাশিত হয়েছে; নম্বর পরিবর্তন করা যাবে না।', 400);
        const b = await readBody(req);
        const entries = Array.isArray(b.entries) ? b.entries : [];
        for (const entry of entries) {
          const marks = Number(entry.marksObtained);
          if (Number.isNaN(marks) || marks < 0 || marks > Number(examSubject.fullMarks)) {
            return fail(`নম্বর ০ থেকে ${examSubject.fullMarks} এর মধ্যে হতে হবে।`, 400);
          }
          const g = gradeOf(marks, Number(examSubject.fullMarks), Number(examSubject.passMarks));
          await db.from('results').upsert(
            {
              id: uid('res'),
              examSubjectId: examSubject.id,
              studentId: entry.studentId,
              marksObtained: marks,
              grade: g.grade,
              gpa: g.gpa,
              isPassed: g.isPassed,
              enteredById: user.id,
              subjectName: examSubject.subject?.name || 'Subject',
              fullMarks: Number(examSubject.fullMarks),
              passMarks: Number(examSubject.passMarks),
              updatedAt: new Date().toISOString(),
            },
            { onConflict: 'examSubjectId,studentId' }
          );
        }
        return json({ success: true, message: `${entries.length} জন শিক্ষার্থীর নম্বর সংরক্ষিত হয়েছে।` });
      }
    }

    if (method === 'GET' && path === '/exams/my-results') {
      if (user.role !== 'STUDENT') return fail('অনুমতি নেই।', 403);
      const { data: rows } = await db
        .from('results')
        .select('*, examSubject:exam_subjects(exam:exams(id, name, banglaName, status, academicYear:academic_years(name), schoolClass:classes(name, banglaName)))')
        .eq('studentId', user.studentId);
      const published = (rows || []).filter((r: any) => r.examSubject?.exam?.status === 'PUBLISHED');
      const grouped = new Map<string, any>();
      for (const r of published as any[]) {
        const ex = r.examSubject.exam;
        if (!grouped.has(ex.id)) {
          grouped.set(ex.id, {
            examId: ex.id,
            examName: ex.banglaName || ex.name,
            className: ex.schoolClass?.banglaName || ex.schoolClass?.name || '',
            academicYear: ex.academicYear?.name || '',
            subjects: [],
            totalMarks: 0,
            totalFullMarks: 0,
            allPassed: true,
          });
        }
        const g = grouped.get(ex.id);
        g.subjects.push({
          subjectName: r.subjectName,
          marksObtained: Number(r.marksObtained),
          fullMarks: Number(r.fullMarks),
          passMarks: Number(r.passMarks),
          grade: r.grade,
          gpa: Number(r.gpa),
          isPassed: Boolean(r.isPassed),
        });
        g.totalMarks += Number(r.marksObtained);
        g.totalFullMarks += Number(r.fullMarks);
        if (!r.isPassed) g.allPassed = false;
      }
      return json({
        success: true,
        examResults: Array.from(grouped.values()).map((g) => ({
          ...g,
          gpa: g.allPassed && g.subjects.length ? Number((g.subjects.reduce((s: number, x: any) => s + x.gpa, 0) / g.subjects.length).toFixed(2)) : 0,
        })),
      });
    }

    // -----------------------------------------------------------------------
    // ADMIT CARDS
    // -----------------------------------------------------------------------
    if (method === 'GET' && path === '/admit-cards/settings') {
      const { data: settings } = await db
        .from('admit_card_settings')
        .select('*, exam:exams(id, name, banglaName), schoolClass:classes(id, name, banglaName), section:sections(id, name)');
      return json({ success: true, settings: settings || [] });
    }

    if (method === 'POST' && path === '/admit-cards/settings') {
      if (user.role !== 'ADMIN') return fail('অনুমতি নেই।', 403);
      const b = await readBody(req);
      const { data: setting, error } = await db
        .from('admit_card_settings')
        .upsert(
          {
            id: uid('acs'),
            examId: b.examId,
            academicYearId: b.academicYearId,
            classId: b.classId,
            sectionId: b.sectionId,
            downloadStartAt: new Date(b.downloadStartAt).toISOString(),
            downloadEndAt: new Date(b.downloadEndAt).toISOString(),
            isPublished: Boolean(b.isPublished),
            blockOnDues: b.blockOnDues !== false,
            updatedAt: new Date().toISOString(),
          },
          { onConflict: 'examId,classId,sectionId' }
        )
        .select('*')
        .single();
      if (error) return fail('প্রবেশপত্র সেটিংস সংরক্ষণ করা যায়নি।', 400);
      return json({ success: true, message: 'প্রবেশপত্র সেটিংস সংরক্ষিত হয়েছে।', setting }, 201);
    }

    if (method === 'GET' && path === '/admit-cards/eligibility') {
      if (user.role !== 'ADMIN') return fail('অনুমতি নেই।', 403);
      const settingId = url.searchParams.get('settingId');
      const { data: setting } = await db
        .from('admit_card_settings')
        .select('*, exam:exams(id, name), schoolClass:classes(id, name), section:sections(id, name)')
        .eq('id', settingId)
        .maybeSingle();
      if (!setting) return fail('সেটিংস পাওয়া যায়নি।', 404);

      const { data: enrs } = await db
        .from('enrollments')
        .select('studentId, rollNumber, student:students(id, studentCode, fullName, banglaName, status)')
        .eq('academicYearId', setting.academicYearId)
        .eq('classId', setting.classId)
        .eq('sectionId', setting.sectionId)
        .eq('status', 'ACTIVE')
        .order('rollNumber', { ascending: true });

      const { data: cards } = await db.from('admit_cards').select('*').eq('examId', setting.examId);
      const cardMap = new Map((cards || []).map((c: any) => [c.studentId, c]));

      const rows = [];
      for (const e of (enrs || []) as any[]) {
        const dueAmount = await calcStudentDue(e.studentId);
        const card = cardMap.get(e.studentId) || null;
        const active = e.student?.status === 'ACTIVE';
        const eligible = active && (!setting.blockOnDues || dueAmount <= 0 || Boolean(card?.isException));
        rows.push({
          studentId: e.studentId,
          studentCode: e.student?.studentCode,
          studentName: e.student?.banglaName || e.student?.fullName,
          rollNumber: e.rollNumber,
          dueAmount,
          eligible,
          reason: !active
            ? 'শিক্ষার্থী সক্রিয় নয়'
            : card?.isException
            ? `বিশেষ অনুমোদন: ${card.exceptionReason || ''}`
            : dueAmount > 0 && setting.blockOnDues
            ? `বকেয়া রয়েছে (${dueAmount} টাকা)`
            : 'যোগ্য (বকেয়া পরিশোধিত)',
          admitCard: card,
        });
      }
      return json({ success: true, setting, rows });
    }

    if (method === 'POST' && path === '/admit-cards/bulk-approve') {
      if (user.role !== 'ADMIN') return fail('অনুমতি নেই।', 403);
      const b = await readBody(req);
      const { data: setting } = await db.from('admit_card_settings').select('*').eq('id', b.settingId).maybeSingle();
      if (!setting) return fail('সেটিংস পাওয়া যায়নি।', 404);
      const { data: enrs } = await db
        .from('enrollments')
        .select('studentId, student:students(status)')
        .eq('academicYearId', setting.academicYearId)
        .eq('classId', setting.classId)
        .eq('sectionId', setting.sectionId)
        .eq('status', 'ACTIVE');

      let count = 0;
      for (const e of (enrs || []) as any[]) {
        if (e.student?.status !== 'ACTIVE') continue;
        const due = await calcStudentDue(e.studentId);
        if (setting.blockOnDues && due > 0) continue;
        await db.from('admit_cards').upsert(
          {
            id: uid('adc'),
            examId: setting.examId,
            studentId: e.studentId,
            status: 'APPROVED',
            verificationCode: `AC-${crypto.randomUUID().replace(/-/g, '').slice(0, 12).toUpperCase()}`,
            approvedById: user.id,
            approvedAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          },
          { onConflict: 'examId,studentId' }
        );
        count++;
      }
      return json({ success: true, message: `${count} জন যোগ্য শিক্ষার্থীর প্রবেশপত্র অনুমোদিত হয়েছে।` });
    }

    if (method === 'POST' && path === '/admit-cards/exception') {
      if (user.role !== 'ADMIN') return fail('অনুমতি নেই।', 403);
      const b = await readBody(req);
      if (!b.examId || !b.studentId || !b.reason) return fail('ব্যতিক্রমের কারণ উল্লেখ করুন।', 400);
      await db.from('admit_cards').upsert(
        {
          id: uid('adc'),
          examId: b.examId,
          studentId: b.studentId,
          status: 'APPROVED',
          isException: true,
          exceptionReason: String(b.reason).trim(),
          verificationCode: `AC-${crypto.randomUUID().replace(/-/g, '').slice(0, 12).toUpperCase()}`,
          approvedById: user.id,
          approvedAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
        { onConflict: 'examId,studentId' }
      );
      await audit(user, 'ADMIT_CARD_EXCEPTION', 'ADMIT_CARD', b.studentId, `ব্যতিক্রমী প্রবেশপত্র অনুমোদন: ${b.reason}`);
      return json({ success: true, message: 'বিশেষ বিবেচনায় প্রবেশপত্র অনুমোদিত হয়েছে।' });
    }

    if (method === 'POST' && path === '/admit-cards/revoke') {
      if (user.role !== 'ADMIN') return fail('অনুমতি নেই।', 403);
      const b = await readBody(req);
      await db
        .from('admit_cards')
        .update({ status: 'REVOKED', revokedReason: b.reason || 'অ্যাডমিন কর্তৃক বাতিল', updatedAt: new Date().toISOString() })
        .eq('examId', b.examId)
        .eq('studentId', b.studentId);
      await audit(user, 'ADMIT_CARD_REVOKED', 'ADMIT_CARD', b.studentId, `প্রবেশপত্র অনুমোদন বাতিল`);
      return json({ success: true, message: 'প্রবেশপত্র অনুমোদন বাতিল করা হয়েছে।' });
    }

    if (method === 'GET' && path === '/admit-cards/my') {
      if (user.role !== 'STUDENT') return fail('অনুমতি নেই।', 403);
      const { data: enr } = await db
        .from('enrollments')
        .select('academicYearId, classId, sectionId')
        .eq('studentId', user.studentId)
        .eq('status', 'ACTIVE')
        .maybeSingle();
      const dueAmount = await calcStudentDue(user.studentId);
      if (!enr) return json({ success: true, items: [], dueAmount });

      const { data: settings } = await db
        .from('admit_card_settings')
        .select('*, exam:exams(id, name, banglaName)')
        .eq('academicYearId', enr.academicYearId)
        .eq('classId', enr.classId)
        .eq('sectionId', enr.sectionId)
        .eq('isPublished', true);
      const { data: cards } = await db.from('admit_cards').select('*').eq('studentId', user.studentId);
      const cardMap = new Map((cards || []).map((c: any) => [c.examId, c]));
      const now = new Date();

      const items = (settings || []).map((s: any) => {
        const card = cardMap.get(s.examId);
        const inWindow = now >= new Date(s.downloadStartAt) && now <= new Date(s.downloadEndAt);
        let blockReason: string | null = null;
        if (!inWindow) blockReason = 'ডাউনলোডের সময়সীমা এখনো শুরু হয়নি বা শেষ হয়ে গেছে।';
        else if (s.blockOnDues && dueAmount > 0 && !card?.isException) blockReason = `আপনার ${dueAmount} টাকা বকেয়া রয়েছে। ফি পরিশোধের পর প্রবেশপত্র ডাউনলোড করতে পারবেন।`;
        else if (!card || card.status !== 'APPROVED') blockReason = 'অ্যাডমিন অনুমোদনের অপেক্ষায় রয়েছে।';
        return {
          settingId: s.id,
          examId: s.examId,
          examName: s.exam?.banglaName || s.exam?.name || 'Exam',
          downloadStartAt: s.downloadStartAt,
          downloadEndAt: s.downloadEndAt,
          status: card?.status || 'PENDING',
          canDownload: !blockReason,
          blockReason,
        };
      });
      return json({ success: true, items, dueAmount });
    }

    const admitDl = path.match(/^\/admit-cards\/([^/]+)\/download$/);
    if (method === 'GET' && admitDl) {
      const examId = admitDl[1];
      const studentId = user.role === 'ADMIN' ? url.searchParams.get('studentId') : user.studentId;
      if (!studentId) return fail('শিক্ষার্থী নির্ধারিত নয়।', 400);
      if (user.role === 'TEACHER') return fail('অনুমতি নেই।', 403);

      const [{ data: st }, { data: exam }, { data: enr }, { data: card }, { data: school }] = await Promise.all([
        db.from('students').select('fullName, studentCode, status').eq('id', studentId).maybeSingle(),
        db.from('exams').select('name, academicYear:academic_years(name), schoolClass:classes(name), examSubjects:exam_subjects(examDate, examTime, subject:subjects(name))').eq('id', examId).maybeSingle(),
        db.from('enrollments').select('rollNumber, classId, sectionId, section:sections(name)').eq('studentId', studentId).eq('status', 'ACTIVE').maybeSingle(),
        db.from('admit_cards').select('*').eq('examId', examId).eq('studentId', studentId).maybeSingle(),
        db.from('school_settings').select('schoolName, phone').eq('id', 'default').maybeSingle(),
      ]);
      if (!st || !exam) return fail('শিক্ষার্থী বা পরীক্ষা পাওয়া যায়নি।', 404);

      if (user.role === 'STUDENT') {
        if (st.status !== 'ACTIVE') return fail('আপনার অ্যাকাউন্টটি সক্রিয় নয়।', 403);
        const { data: setting } = await db
          .from('admit_card_settings')
          .select('*')
          .eq('examId', examId)
          .eq('classId', enr?.classId)
          .eq('sectionId', enr?.sectionId)
          .maybeSingle();
        if (!setting || !setting.isPublished) return fail('প্রবেশপত্র এখনো প্রকাশিত হয়নি।', 403);
        const now = new Date();
        if (now < new Date(setting.downloadStartAt) || now > new Date(setting.downloadEndAt)) {
          return fail('প্রবেশপত্র ডাউনলোডের সময়সীমা শেষ বা শুরু হয়নি।', 403);
        }
        const due = await calcStudentDue(studentId);
        if (setting.blockOnDues && due > 0 && !card?.isException) {
          return fail(`আপনার ${due} টাকা বকেয়া রয়েছে। বকেয়া পরিশোধ ছাড়া প্রবেশপত্র ডাউনলোড করা যাবে না।`, 403, 'DUES_PENDING');
        }
        if (!card || card.status !== 'APPROVED') return fail('প্রবেশপত্র এখনো অনুমোদিত হয়নি।', 403);
      }

      const pdfDoc = await PDFDocument.create();
      const page = pdfDoc.addPage([595, 440]);
      const bold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
      const reg = await pdfDoc.embedFont(StandardFonts.Helvetica);

      page.drawRectangle({ x: 22, y: 22, width: 551, height: 396, borderColor: rgb(0.08, 0.27, 0.21), borderWidth: 2 });
      page.drawRectangle({ x: 22, y: 356, width: 551, height: 62, color: rgb(0.08, 0.27, 0.21) });
      page.drawText(safePdfText(school?.schoolName || 'SOBUJPATA BIDDYAPITH').toUpperCase(), {
        x: 42, y: 390, size: 17, font: bold, color: rgb(1, 1, 1),
      });
      page.drawText(`EXAM ADMIT CARD  |  ${safePdfText(exam.name)}`, {
        x: 42, y: 370, size: 10.5, font: reg, color: rgb(0.85, 0.92, 0.89),
      });

      const info = [
        ['Student Name', st.fullName],
        ['Student ID', st.studentCode],
        ['Class & Section', `${exam.schoolClass?.name || '-'}  (Section ${enr?.section?.name || '-'})`],
        ['Roll Number', String(enr?.rollNumber ?? '-')],
        ['Academic Year', exam.academicYear?.name || '-'],
        ['Verification Code', card?.verificationCode || `ADMIN-${examId.slice(-6).toUpperCase()}`],
      ];
      let y = 324;
      for (const [k, v] of info) {
        page.drawText(`${k}:`, { x: 42, y, size: 11, font: bold, color: rgb(0.11, 0.14, 0.13) });
        page.drawText(safePdfText(v), { x: 185, y, size: 11, font: reg, color: rgb(0.11, 0.14, 0.13) });
        y -= 24;
      }

      const subjects = (exam.examSubjects || []).map((es: any) => safePdfText(es.subject?.name)).filter(Boolean);
      if (subjects.length > 0) {
        page.drawLine({ start: { x: 42, y: y - 4 }, end: { x: 553, y: y - 4 }, thickness: 0.8, color: rgb(0.84, 0.82, 0.77) });
        page.drawText('Exam Subjects:', { x: 42, y: y - 24, size: 10.5, font: bold, color: rgb(0.08, 0.27, 0.21) });
        page.drawText(subjects.join(', ').slice(0, 95), { x: 42, y: y - 42, size: 10, font: reg, color: rgb(0.2, 0.24, 0.22) });
      }

      page.drawText('Bring a printed copy of this admit card to enter the examination hall.', {
        x: 42, y: 66, size: 9.5, font: reg, color: rgb(0.35, 0.4, 0.37),
      });
      page.drawText('Authorized Signature (Principal)', {
        x: 380, y: 42, size: 9.5, font: bold, color: rgb(0.08, 0.27, 0.21),
      });

      const pdfBytes = await pdfDoc.save();
      return new Response(pdfBytes, {
        status: 200,
        headers: {
          'Content-Type': 'application/pdf',
          'Content-Disposition': `attachment; filename="admit-card-${safePdfText(st.studentCode)}.pdf"`,
        },
      });
    }

    // -----------------------------------------------------------------------
    // NOTICES
    // -----------------------------------------------------------------------
    if (method === 'GET' && path === '/notices') {
      const { data: notices } = await db
        .from('notices')
        .select('*')
        .order('isPinned', { ascending: false })
        .order('publishedAt', { ascending: false });
      return json({ success: true, notices: notices || [] });
    }
    if (method === 'POST' && path === '/notices') {
      if (user.role !== 'ADMIN') return fail('অনুমতি নেই।', 403);
      const b = await readBody(req);
      const { data: notice } = await db
        .from('notices')
        .insert({
          id: uid('ntc'),
          title: b.title,
          body: b.body,
          audience: b.audience || 'ALL',
          isPinned: Boolean(b.isPinned),
          isPublished: true,
          authorId: user.id,
          updatedAt: new Date().toISOString(),
        })
        .select('*')
        .single();
      return json({ success: true, message: 'নোটিশ প্রকাশিত হয়েছে।', notice }, 201);
    }
    const delNotice = path.match(/^\/notices\/([^/]+)$/);
    if (method === 'DELETE' && delNotice) {
      if (user.role !== 'ADMIN') return fail('অনুমতি নেই।', 403);
      await db.from('notices').delete().eq('id', delNotice[1]);
      return json({ success: true, message: 'নোটিশ মুছে ফেলা হয়েছে।' });
    }

    // -----------------------------------------------------------------------
    // ATTENDANCE
    // -----------------------------------------------------------------------
    if (method === 'GET' && path === '/attendance') {
      if (!['ADMIN', 'TEACHER'].includes(user.role)) return fail('অনুমতি নেই।', 403);
      const classId = url.searchParams.get('classId');
      const sectionId = url.searchParams.get('sectionId');
      const date = url.searchParams.get('date') || new Date().toISOString().slice(0, 10);
      const { data: enrs } = await db
        .from('enrollments')
        .select('studentId, rollNumber, student:students(id, studentCode, fullName, banglaName)')
        .eq('classId', classId)
        .eq('sectionId', sectionId)
        .eq('status', 'ACTIVE')
        .order('rollNumber', { ascending: true });
      const { data: recs } = await db
        .from('attendance_records')
        .select('*')
        .eq('classId', classId)
        .eq('sectionId', sectionId)
        .eq('date', date);
      const rMap = new Map((recs || []).map((r: any) => [r.studentId, r]));
      return json({
        success: true,
        date,
        rows: (enrs || []).map((e: any) => ({
          studentId: e.studentId,
          studentCode: e.student?.studentCode,
          studentName: e.student?.banglaName || e.student?.fullName,
          rollNumber: e.rollNumber,
          status: rMap.get(e.studentId)?.status || 'PRESENT',
        })),
      });
    }
    if (method === 'POST' && path === '/attendance/mark') {
      if (!['ADMIN', 'TEACHER'].includes(user.role)) return fail('অনুমতি নেই।', 403);
      const b = await readBody(req);
      const { data: year } = await db.from('academic_years').select('id').eq('isCurrent', true).single();
      for (const e of b.entries || []) {
        await db.from('attendance_records').upsert(
          {
            id: uid('att'),
            studentId: e.studentId,
            academicYearId: year.id,
            classId: b.classId,
            sectionId: b.sectionId,
            date: b.date,
            status: e.status,
            markedById: user.id,
            updatedAt: new Date().toISOString(),
          },
          { onConflict: 'studentId,date' }
        );
      }
      return json({ success: true, message: `${b.date} তারিখের হাজিরা সংরক্ষিত হয়েছে।` });
    }
    if (method === 'GET' && path === '/attendance/my') {
      if (user.role !== 'STUDENT') return fail('অনুমতি নেই।', 403);
      const { data: records } = await db
        .from('attendance_records')
        .select('*')
        .eq('studentId', user.studentId)
        .order('date', { ascending: false })
        .limit(90);
      const list = records || [];
      const present = list.filter((r: any) => r.status === 'PRESENT').length;
      const late = list.filter((r: any) => r.status === 'LATE').length;
      return json({
        success: true,
        summary: {
          total: list.length,
          present,
          absent: list.filter((r: any) => r.status === 'ABSENT').length,
          late,
          leave: list.filter((r: any) => r.status === 'LEAVE').length,
          percentage: list.length ? Math.round(((present + late) / list.length) * 100) : 0,
        },
        records: list,
      });
    }

    // -----------------------------------------------------------------------
    // ROUTINE
    // -----------------------------------------------------------------------
    if (method === 'GET' && path === '/routine') {
      const { data: slots } = await db
        .from('routine_slots')
        .select('*, schoolClass:classes(name, banglaName), section:sections(name), subject:subjects(name, banglaName), teacher:teachers(user:users(name))');
      return json({ success: true, slots: slots || [] });
    }
    if (method === 'POST' && path === '/routine') {
      if (user.role !== 'ADMIN') return fail('অনুমতি নেই।', 403);
      const b = await readBody(req);
      const { data: slot } = await db
        .from('routine_slots')
        .insert({
          id: uid('rtn'),
          academicYearId: b.academicYearId,
          classId: b.classId,
          sectionId: b.sectionId,
          subjectId: b.subjectId,
          teacherId: b.teacherId || null,
          dayOfWeek: b.dayOfWeek,
          startTime: b.startTime,
          endTime: b.endTime,
          roomNumber: b.roomNumber || null,
        })
        .select('*')
        .single();
      return json({ success: true, message: 'ক্লাস রুটিনে পিরিয়ড যোগ হয়েছে।', slot }, 201);
    }
    const delRoutine = path.match(/^\/routine\/([^/]+)$/);
    if (method === 'DELETE' && delRoutine) {
      if (user.role !== 'ADMIN') return fail('অনুমতি নেই।', 403);
      await db.from('routine_slots').delete().eq('id', delRoutine[1]);
      return json({ success: true, message: 'রুটিন স্লট মুছে ফেলা হয়েছে।' });
    }

    return fail(`রুট পাওয়া যায়নি: ${method} ${path}`, 404, 'NOT_FOUND');
  } catch (err) {
    console.error('[school-api]', err);
    return fail('সার্ভারে একটি সমস্যা হয়েছে। আবার চেষ্টা করুন।', 500, 'INTERNAL_ERROR');
  }
});
