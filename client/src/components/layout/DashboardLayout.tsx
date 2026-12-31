import React, { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  UserPlus,
  Users,
  GraduationCap,
  BookOpen,
  Wallet,
  Receipt,
  CreditCard,
  ClipboardCheck,
  FileBadge2,
  Bell,
  Settings,
  ShieldCheck,
  ArrowUpRight,
  LogOut,
  Menu,
  X,
  AlertTriangle,
  KeyRound,
  CalendarCheck,
  CalendarClock,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth, UserRole } from '../../lib/auth';
import { SchoolLogo } from '../brand/SchoolLogo';
import { Badge } from '../ui';

interface NavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  end?: boolean;
}

const NAV_BY_ROLE: Record<UserRole, NavItem[]> = {
  ADMIN: [
    { to: '/admin', label: 'ওভারভিউ', icon: LayoutDashboard, end: true },
    { to: '/admin/admissions', label: 'ভর্তি আবেদন', icon: UserPlus },
    { to: '/admin/students', label: 'শিক্ষার্থী', icon: GraduationCap },
    { to: '/admin/teachers', label: 'শিক্ষক', icon: Users },
    { to: '/admin/academics', label: 'শ্রেণি ও বিষয়', icon: BookOpen },
    { to: '/admin/attendance', label: 'দৈনিক হাজিরা', icon: CalendarCheck },
    { to: '/admin/routine', label: 'ক্লাস রুটিন', icon: CalendarClock },
    { to: '/admin/fees', label: 'ফি কাঠামো', icon: Wallet },
    { to: '/admin/invoices', label: 'ইনভয়েস ও বকেয়া', icon: Receipt },
    { to: '/admin/payments', label: 'পেমেন্ট যাচাই', icon: CreditCard },
    { to: '/admin/exams', label: 'পরীক্ষা ও ফলাফল', icon: ClipboardCheck },
    { to: '/admin/admit-cards', label: 'প্রবেশপত্র', icon: FileBadge2 },
    { to: '/admin/notices', label: 'নোটিশ', icon: Bell },
    { to: '/admin/promotion', label: 'প্রোমোশন ও আর্কাইভ', icon: ArrowUpRight },
    { to: '/admin/audit-logs', label: 'অডিট লগ', icon: ShieldCheck },
    { to: '/admin/settings', label: 'স্কুল সেটিংস', icon: Settings },
  ],
  TEACHER: [
    { to: '/teacher', label: 'ওভারভিউ', icon: LayoutDashboard, end: true },
    { to: '/teacher/students', label: 'আমার শিক্ষার্থী', icon: GraduationCap },
    { to: '/teacher/attendance', label: 'দৈনিক হাজিরা', icon: CalendarCheck },
    { to: '/teacher/routine', label: 'ক্লাস রুটিন', icon: CalendarClock },
    { to: '/teacher/marks', label: 'নম্বর এন্ট্রি', icon: ClipboardCheck },
    { to: '/teacher/notices', label: 'নোটিশ', icon: Bell },
    { to: '/teacher/settings', label: 'পাসওয়ার্ড ও সেটিংস', icon: KeyRound },
  ],
  STUDENT: [
    { to: '/student', label: 'ওভারভিউ', icon: LayoutDashboard, end: true },
    { to: '/student/fees', label: 'ফি ও পেমেন্ট', icon: Wallet },
    { to: '/student/attendance', label: 'আমার হাজিরা', icon: CalendarCheck },
    { to: '/student/routine', label: 'ক্লাস রুটিন', icon: CalendarClock },
    { to: '/student/results', label: 'ফলাফল', icon: ClipboardCheck },
    { to: '/student/admit-card', label: 'প্রবেশপত্র', icon: FileBadge2 },
    { to: '/student/notices', label: 'নোটিশ', icon: Bell },
    { to: '/student/settings', label: 'পাসওয়ার্ড ও প্রোফাইল', icon: KeyRound },
  ],
};

const ROLE_LABEL: Record<UserRole, string> = {
  ADMIN: 'অ্যাডমিন প্যানেল',
  TEACHER: 'শিক্ষক পোর্টাল',
  STUDENT: 'শিক্ষার্থী পোর্টাল',
};

export function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  if (!user) return null;
  const items = NAV_BY_ROLE[user.role];

  const handleLogout = async () => {
    await logout();
    toast.success('সফলভাবে লগআউট হয়েছে।');
    navigate('/login');
  };

  const settingsPath =
    user.role === 'ADMIN'
      ? '/admin/settings'
      : user.role === 'TEACHER'
      ? '/teacher/settings'
      : '/student/settings';

  const SidebarContent = (
    <div className="flex h-full flex-col bg-[#1D2B3A] text-white">
      <div className="flex h-16 items-center justify-between border-b border-white/10 px-4">
        <Link to="/" className="flex items-center gap-2.5">
          <SchoolLogo size={36} />
          <div className="leading-tight">
            <p className="font-display text-sm font-bold text-white">সবুজপাতা বিদ্যাপীঠ</p>
            <p className="text-[11px] text-[#CBD5E1]">{ROLE_LABEL[user.role]}</p>
          </div>
        </Link>
        <button
          type="button"
          className="rounded p-1 text-white/70 hover:text-white lg:hidden cursor-pointer"
          onClick={() => setSidebarOpen(false)}
          aria-label="সাইডবার বন্ধ করুন"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-4" aria-label="Dashboard navigation">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-[#144535] text-white'
                    : 'text-[#CBD5E1] hover:bg-white/10 hover:text-white'
                }`
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      <div className="border-t border-white/10 p-3">
        <div className="mb-2.5 px-2">
          <p className="truncate text-sm font-semibold text-white">{user.name}</p>
          <p className="truncate text-xs text-[#94A3B8] tabular-nums">{user.username}</p>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-sm font-medium text-[#FCA5A5] hover:bg-white/10 cursor-pointer"
        >
          <LogOut className="h-4 w-4" />
          লগআউট
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen overflow-x-hidden bg-[#F7F5F0]">
      {/* Desktop sidebar */}
      <aside className="hidden w-64 shrink-0 lg:block">{SidebarContent}</aside>

      {/* Mobile drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#1B2420]/55"
            onClick={() => setSidebarOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-64 max-w-[82vw]">{SidebarContent}</aside>
        </div>
      )}

      {/* Main area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-[#E2DDD3] bg-white px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="মেনু খুলুন"
              className="flex h-9 w-9 items-center justify-center rounded-md border border-[#E2DDD3] lg:hidden cursor-pointer"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="text-sm font-medium text-[#525F59]">{ROLE_LABEL[user.role]}</span>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="neutral">{user.role}</Badge>
            <Link to="/" className="text-xs font-medium text-[#144535] hover:underline">
              মূল ওয়েবসাইট
            </Link>
          </div>
        </header>

        {user.mustChangePassword && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#FDE68A] bg-[#FEF3C7] px-4 py-2.5 text-sm text-[#92400E] sm:px-6">
            <span className="flex items-center gap-2 font-medium">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              নিরাপত্তার জন্য অনুগ্রহ করে আপনার অস্থায়ী পাসওয়ার্ড পরিবর্তন করুন।
            </span>
            <Link to={settingsPath} className="font-semibold underline">
              এখনই পরিবর্তন করুন
            </Link>
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6 animate-page-enter">
          <div className="mx-auto max-w-6xl">{children}</div>
        </main>
      </div>
    </div>
  );
}
