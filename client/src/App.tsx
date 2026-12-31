import React, { useEffect } from 'react';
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
import { AdminOverviewPage } from './pages/admin/AdminOverview';
import {
  AdminAdmissionsPage,
  AdminStudentsPage,
  AdminTeachersPage,
} from './pages/admin/AdminPeople';
import {
  AdminFeesPage,
  AdminInvoicesPage,
  AdminPaymentsPage,
} from './pages/admin/AdminFinance';
import {
  AdminAcademicsPage,
  AdminAdmitCardsPage,
  AdminAuditLogsPage,
  AdminExamsPage,
  AdminNoticesPage,
  AdminPromotionPage,
  AdminSettingsPage,
} from './pages/admin/AdminAcademics';
import {
  PortalNoticesPage,
  TeacherMarksPage,
  TeacherOverviewPage,
  TeacherStudentsPage,
} from './pages/teacher/TeacherPages';
import {
  StudentAdmitCardPage,
  StudentFeesPage,
  StudentOverviewPage,
  StudentResultsPage,
} from './pages/student/StudentPages';
import { AccountSettingsPage } from './pages/AccountSettingsPage';
import {
  AttendanceManagePage,
  ClassRoutinePage,
  StudentAttendancePage,
} from './pages/PortalExtras';

function ProtectedRoute({
  roles,
  children,
}: {
  roles: UserRole[];
  children: React.ReactNode;
}) {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F7F5F0]">
        <Loader2 className="h-7 w-7 animate-spin text-[#144535]" />
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  if (!roles.includes(user.role)) return <Navigate to={roleHomePath(user.role)} replace />;
  return <>{children}</>;
}

const ROUTE_TITLES: Record<string, string> = {
  '/': 'সবুজপাতা বিদ্যাপীঠ — নার্সারি থেকে ৮ম শ্রেণি | স্কুল ম্যানেজমেন্ট পোর্টাল',
  '/about': 'বিদ্যালয় পরিচিতি — সবুজপাতা বিদ্যাপীঠ',
  '/classes': 'শ্রেণি, শাখা ও বিষয়সমূহ — সবুজপাতা বিদ্যাপীঠ',
  '/admission': 'অনলাইন ভর্তি আবেদন — সবুজপাতা বিদ্যাপীঠ',
  '/teacher-apply': 'শিক্ষক হিসেবে আবেদন — সবুজপাতা বিদ্যাপীঠ',
  '/notices': 'নোটিশ বোর্ড — সবুজপাতা বিদ্যাপীঠ',
  '/contact': 'যোগাযোগ — সবুজপাতা বিদ্যাপীঠ',
  '/login': 'রোল-ভিত্তিক লগইন — সবুজপাতা বিদ্যাপীঠ',
  '/forgot-password': 'পাসওয়ার্ড পুনরুদ্ধার — সবুজপাতা বিদ্যাপীঠ',
};

export default function App() {
  const { pathname } = useLocation();

  useEffect(() => {
    document.title = ROUTE_TITLES[pathname] || 'সবুজপাতা বিদ্যাপীঠ — পোর্টাল';
  }, [pathname]);

  return (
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
  );
}
