import React, { Suspense, lazy, useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useAuth, UserRole } from './lib/auth';
import { roleHomePath } from './lib/format';
import {
  AboutPage,
  AdmissionPage,
  ClassesPage,
  ContactPage,
  HomePage,
  NoticesPage,
  TeacherApplyPage,
} from './pages/public/PublicPages';
import {
  ForgotPasswordPage,
  LoginPage,
  ResetPasswordPage,
  VerifyEmailPage,
} from './pages/public/AuthPages';

// Lazy-load authenticated portals so the public site loads fast on 4G mobile
const AdminOverviewPage = lazy(() =>
  import('./pages/admin/AdminOverview').then((m) => ({ default: m.AdminOverviewPage }))
);
const AdminAdmissionsPage = lazy(() =>
  import('./pages/admin/AdminPeople').then((m) => ({ default: m.AdminAdmissionsPage }))
);
const AdminStudentsPage = lazy(() =>
  import('./pages/admin/AdminPeople').then((m) => ({ default: m.AdminStudentsPage }))
);
const AdminTeachersPage = lazy(() =>
  import('./pages/admin/AdminPeople').then((m) => ({ default: m.AdminTeachersPage }))
);
const AdminFeesPage = lazy(() =>
  import('./pages/admin/AdminFinance').then((m) => ({ default: m.AdminFeesPage }))
);
const AdminInvoicesPage = lazy(() =>
  import('./pages/admin/AdminFinance').then((m) => ({ default: m.AdminInvoicesPage }))
);
const AdminPaymentsPage = lazy(() =>
  import('./pages/admin/AdminFinance').then((m) => ({ default: m.AdminPaymentsPage }))
);
const AdminAcademicsPage = lazy(() =>
  import('./pages/admin/AdminAcademics').then((m) => ({ default: m.AdminAcademicsPage }))
);
const AdminExamsPage = lazy(() =>
  import('./pages/admin/AdminAcademics').then((m) => ({ default: m.AdminExamsPage }))
);
const AdminAdmitCardsPage = lazy(() =>
  import('./pages/admin/AdminAcademics').then((m) => ({ default: m.AdminAdmitCardsPage }))
);
const AdminNoticesPage = lazy(() =>
  import('./pages/admin/AdminAcademics').then((m) => ({ default: m.AdminNoticesPage }))
);
const AdminPromotionPage = lazy(() =>
  import('./pages/admin/AdminAcademics').then((m) => ({ default: m.AdminPromotionPage }))
);
const AdminAuditLogsPage = lazy(() =>
  import('./pages/admin/AdminAcademics').then((m) => ({ default: m.AdminAuditLogsPage }))
);
const AdminSettingsPage = lazy(() =>
  import('./pages/admin/AdminAcademics').then((m) => ({ default: m.AdminSettingsPage }))
);
const TeacherOverviewPage = lazy(() =>
  import('./pages/teacher/TeacherPages').then((m) => ({ default: m.TeacherOverviewPage }))
);
const TeacherStudentsPage = lazy(() =>
  import('./pages/teacher/TeacherPages').then((m) => ({ default: m.TeacherStudentsPage }))
);
const TeacherMarksPage = lazy(() =>
  import('./pages/teacher/TeacherPages').then((m) => ({ default: m.TeacherMarksPage }))
);
const PortalNoticesPage = lazy(() =>
  import('./pages/teacher/TeacherPages').then((m) => ({ default: m.PortalNoticesPage }))
);
const StudentOverviewPage = lazy(() =>
  import('./pages/student/StudentPages').then((m) => ({ default: m.StudentOverviewPage }))
);
const StudentFeesPage = lazy(() =>
  import('./pages/student/StudentPages').then((m) => ({ default: m.StudentFeesPage }))
);
const StudentResultsPage = lazy(() =>
  import('./pages/student/StudentPages').then((m) => ({ default: m.StudentResultsPage }))
);
const StudentAdmitCardPage = lazy(() =>
  import('./pages/student/StudentPages').then((m) => ({ default: m.StudentAdmitCardPage }))
);
const AccountSettingsPage = lazy(() =>
  import('./pages/AccountSettingsPage').then((m) => ({ default: m.AccountSettingsPage }))
);
const AttendanceManagePage = lazy(() =>
  import('./pages/PortalExtras').then((m) => ({ default: m.AttendanceManagePage }))
);
const StudentAttendancePage = lazy(() =>
  import('./pages/PortalExtras').then((m) => ({ default: m.StudentAttendancePage }))
);
const ClassRoutinePage = lazy(() =>
  import('./pages/PortalExtras').then((m) => ({ default: m.ClassRoutinePage }))
);

function PageFallback() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center bg-[#F7F5F0]">
      <Loader2 className="h-7 w-7 animate-spin text-[#144535]" />
    </div>
  );
}

function ProtectedRoute({
  roles,
  children,
}: {
  roles: UserRole[];
  children: React.ReactNode;
}) {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return <PageFallback />;
  }
  if (!user) return <Navigate to="/login" replace />;
  if (!roles.includes(user.role)) return <Navigate to={roleHomePath(user.role)} replace />;
  return <>{children}</>;
}

const BASE_URL = 'https://school-management-smoky-alpha.vercel.app';

const ROUTE_SEO: Record<string, { title: string; description: string; noindex?: boolean }> = {
  '/': {
    title: 'সবুজপাতা বিদ্যাপীঠ — নার্সারি থেকে ৮ম শ্রেণি | স্কুল ম্যানেজমেন্ট পোর্টাল',
    description:
      'নার্সারি, কেজি ও ১ম–৮ম শ্রেণির অনলাইন ভর্তি আবেদন, শিক্ষক আবেদন, দৈনিক হাজিরা, ক্লাস রুটিন, বিকাশ ফি পরিশোধ, ফলাফল ও QR প্রবেশপত্র ডাউনলোড।',
  },
  '/about': {
    title: 'বিদ্যালয় পরিচিতি — সবুজপাতা বিদ্যাপীঠ',
    description: 'সবুজপাতা বিদ্যাপীঠের লক্ষ্য, শিক্ষা পদ্ধতি ও প্রতিষ্ঠানের পরিচিতি।',
  },
  '/classes': {
    title: 'শ্রেণি, শাখা ও বিষয়সমূহ — সবুজপাতা বিদ্যাপীঠ',
    description: 'নার্সারি, কেজি এবং ১ম থেকে ৮ম শ্রেণি পর্যন্ত সকল শাখা ও পাঠ্যবিষয়ের তালিকা।',
  },
  '/admission': {
    title: 'অনলাইন ভর্তি আবেদন — সবুজপাতা বিদ্যাপীঠ',
    description: 'নতুন শিক্ষাবর্ষে নার্সারি, কেজি ও ১ম–৮ম শ্রেণিতে অনলাইনে ভর্তি আবেদন জমা দিন।',
  },
  '/teacher-apply': {
    title: 'শিক্ষক হিসেবে আবেদন — সবুজপাতা বিদ্যাপীঠ',
    description: 'সবুজপাতা বিদ্যাপীঠে শিক্ষক হিসেবে যোগদানের জন্য অনলাইনে আবেদন করুন।',
  },
  '/notices': {
    title: 'নোটিশ বোর্ড — সবুজপাতা বিদ্যাপীঠ',
    description: 'বিদ্যালয়ের সর্বশেষ বিজ্ঞপ্তি, পরীক্ষার সময়সূচি ও গুরুত্বপূর্ণ নোটিশসমূহ।',
  },
  '/contact': {
    title: 'যোগাযোগ — সবুজপাতা বিদ্যাপীঠ',
    description: 'বিদ্যালয় অফিসের ঠিকানা, ফোন নম্বর, বিকাশ নম্বর ও অফিস সময়সূচি।',
  },
  '/login': {
    title: 'রোল-ভিত্তিক লগইন — সবুজপাতা বিদ্যাপীঠ',
    description: 'অ্যাডমিন, শিক্ষক ও শিক্ষার্থী পোর্টালে লগইন করুন।',
  },
  '/forgot-password': {
    title: 'পাসওয়ার্ড পুনরুদ্ধার — সবুজপাতা বিদ্যাপীঠ',
    description: 'নিবন্ধিত ইমেইল বা আইডির মাধ্যমে পাসওয়ার্ড রিসেট লিংক সংগ্রহ করুন।',
    noindex: true,
  },
  '/reset-password': {
    title: 'নতুন পাসওয়ার্ড সেট করুন — সবুজপাতা বিদ্যাপীঠ',
    description: 'নিরাপদ নতুন পাসওয়ার্ড সেট করুন।',
    noindex: true,
  },
  '/verify-email': {
    title: 'ইমেইল যাচাই — সবুজপাতা বিদ্যাপীঠ',
    description: 'আপনার অ্যাকাউন্টের ইমেইল যাচাইকরণ।',
    noindex: true,
  },
};

function updateMeta(selector: string, attr: string, value: string) {
  const el = document.querySelector(selector);
  if (el) el.setAttribute(attr, value);
}

export default function App() {
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });

    const isPrivate =
      pathname.startsWith('/admin') ||
      pathname.startsWith('/teacher') ||
      pathname.startsWith('/student');
    const seo = ROUTE_SEO[pathname] || {
      title: 'সবুজপাতা বিদ্যাপীঠ — পোর্টাল',
      description: 'সবুজপাতা বিদ্যাপীঠের স্কুল ম্যানেজমেন্ট পোর্টাল।',
      noindex: isPrivate,
    };

    document.title = seo.title;
    updateMeta('meta[name="description"]', 'content', seo.description);
    updateMeta('meta[property="og:title"]', 'content', seo.title);
    updateMeta('meta[property="og:description"]', 'content', seo.description);
    updateMeta('meta[name="twitter:title"]', 'content', seo.title);
    updateMeta('meta[name="twitter:description"]', 'content', seo.description);
    updateMeta('link[rel="canonical"]', 'href', `${BASE_URL}${pathname === '/' ? '/' : pathname}`);
    updateMeta(
      'meta[name="robots"]',
      'content',
      seo.noindex || isPrivate ? 'noindex, nofollow' : 'index, follow'
    );
  }, [pathname]);

  return (
    <Suspense fallback={<PageFallback />}>
      <Routes>
        {/* Public routes */}
        <Route path="/" element={<HomePage />} />
        <Route path="/about" element={<AboutPage />} />
        <Route path="/classes" element={<ClassesPage />} />
        <Route path="/admission" element={<AdmissionPage />} />
        <Route path="/teacher-apply" element={<TeacherApplyPage />} />
        <Route path="/notices" element={<NoticesPage />} />
        <Route path="/contact" element={<ContactPage />} />

        {/* Auth routes */}
        <Route path="/login" element={<LoginPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/verify-email" element={<VerifyEmailPage />} />

        {/* Admin routes */}
        <Route path="/admin" element={<ProtectedRoute roles={['ADMIN']}><AdminOverviewPage /></ProtectedRoute>} />
        <Route path="/admin/admissions" element={<ProtectedRoute roles={['ADMIN']}><AdminAdmissionsPage /></ProtectedRoute>} />
        <Route path="/admin/students" element={<ProtectedRoute roles={['ADMIN']}><AdminStudentsPage /></ProtectedRoute>} />
        <Route path="/admin/teachers" element={<ProtectedRoute roles={['ADMIN']}><AdminTeachersPage /></ProtectedRoute>} />
        <Route path="/admin/academics" element={<ProtectedRoute roles={['ADMIN']}><AdminAcademicsPage /></ProtectedRoute>} />
        <Route path="/admin/attendance" element={<ProtectedRoute roles={['ADMIN']}><AttendanceManagePage /></ProtectedRoute>} />
        <Route path="/admin/routine" element={<ProtectedRoute roles={['ADMIN']}><ClassRoutinePage /></ProtectedRoute>} />
        <Route path="/admin/fees" element={<ProtectedRoute roles={['ADMIN']}><AdminFeesPage /></ProtectedRoute>} />
        <Route path="/admin/invoices" element={<ProtectedRoute roles={['ADMIN']}><AdminInvoicesPage /></ProtectedRoute>} />
        <Route path="/admin/payments" element={<ProtectedRoute roles={['ADMIN']}><AdminPaymentsPage /></ProtectedRoute>} />
        <Route path="/admin/exams" element={<ProtectedRoute roles={['ADMIN']}><AdminExamsPage /></ProtectedRoute>} />
        <Route path="/admin/admit-cards" element={<ProtectedRoute roles={['ADMIN']}><AdminAdmitCardsPage /></ProtectedRoute>} />
        <Route path="/admin/notices" element={<ProtectedRoute roles={['ADMIN']}><AdminNoticesPage /></ProtectedRoute>} />
        <Route path="/admin/promotion" element={<ProtectedRoute roles={['ADMIN']}><AdminPromotionPage /></ProtectedRoute>} />
        <Route path="/admin/audit-logs" element={<ProtectedRoute roles={['ADMIN']}><AdminAuditLogsPage /></ProtectedRoute>} />
        <Route path="/admin/settings" element={<ProtectedRoute roles={['ADMIN']}><AdminSettingsPage /></ProtectedRoute>} />

        {/* Teacher routes */}
        <Route path="/teacher" element={<ProtectedRoute roles={['TEACHER']}><TeacherOverviewPage /></ProtectedRoute>} />
        <Route path="/teacher/students" element={<ProtectedRoute roles={['TEACHER']}><TeacherStudentsPage /></ProtectedRoute>} />
        <Route path="/teacher/attendance" element={<ProtectedRoute roles={['TEACHER']}><AttendanceManagePage /></ProtectedRoute>} />
        <Route path="/teacher/routine" element={<ProtectedRoute roles={['TEACHER']}><ClassRoutinePage /></ProtectedRoute>} />
        <Route path="/teacher/marks" element={<ProtectedRoute roles={['TEACHER']}><TeacherMarksPage /></ProtectedRoute>} />
        <Route path="/teacher/notices" element={<ProtectedRoute roles={['TEACHER']}><PortalNoticesPage /></ProtectedRoute>} />
        <Route path="/teacher/settings" element={<ProtectedRoute roles={['TEACHER']}><AccountSettingsPage /></ProtectedRoute>} />

        {/* Student routes */}
        <Route path="/student" element={<ProtectedRoute roles={['STUDENT']}><StudentOverviewPage /></ProtectedRoute>} />
        <Route path="/student/fees" element={<ProtectedRoute roles={['STUDENT']}><StudentFeesPage /></ProtectedRoute>} />
        <Route path="/student/attendance" element={<ProtectedRoute roles={['STUDENT']}><StudentAttendancePage /></ProtectedRoute>} />
        <Route path="/student/routine" element={<ProtectedRoute roles={['STUDENT']}><ClassRoutinePage /></ProtectedRoute>} />
        <Route path="/student/results" element={<ProtectedRoute roles={['STUDENT']}><StudentResultsPage /></ProtectedRoute>} />
        <Route path="/student/admit-card" element={<ProtectedRoute roles={['STUDENT']}><StudentAdmitCardPage /></ProtectedRoute>} />
        <Route path="/student/notices" element={<ProtectedRoute roles={['STUDENT']}><PortalNoticesPage /></ProtectedRoute>} />
        <Route path="/student/settings" element={<ProtectedRoute roles={['STUDENT']}><AccountSettingsPage /></ProtectedRoute>} />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}
