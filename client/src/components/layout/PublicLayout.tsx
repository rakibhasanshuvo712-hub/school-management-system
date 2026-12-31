import React, { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { SchoolLogo } from '../brand/SchoolLogo';
import { useAuth } from '../../lib/auth';
import { roleHomePath } from '../../lib/format';
import { Button } from '../ui';

const NAV_LINKS = [
  { to: '/', label: 'মূল পাতা' },
  { to: '/about', label: 'পরিচিতি' },
  { to: '/classes', label: 'শ্রেণিসমূহ' },
  { to: '/admission', label: 'ভর্তি' },
  { to: '/teacher-apply', label: 'শিক্ষক আবেদন' },
  { to: '/notices', label: 'নোটিশ' },
  { to: '/contact', label: 'যোগাযোগ' },
];

export function PublicLayout({
  children,
  schoolName = 'সবুজপাতা বিদ্যাপীঠ',
  address,
  phone,
  email,
  officeHours,
}: {
  children: React.ReactNode;
  schoolName?: string;
  address?: string | null;
  phone?: string | null;
  email?: string | null;
  officeHours?: string | null;
}) {
  const { user } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div className="flex min-h-screen flex-col overflow-x-hidden bg-[#F7F5F0] text-[#1B2420]">
      <header className="sticky top-0 z-40 border-b border-[#E2DDD3] bg-[#FFFFFF]/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-4 sm:px-6">
          <Link to="/" className="flex min-w-0 items-center gap-2.5" onClick={() => setMenuOpen(false)}>
            <SchoolLogo size={36} className="shrink-0" />
            <div className="min-w-0 leading-tight">
              <p className="truncate font-display text-base font-bold text-[#144535] sm:text-lg">
                {schoolName}
              </p>
              <p className="truncate text-[11px] text-[#525F59]">নার্সারি – ৮ম শ্রেণি</p>
            </div>
          </Link>

          <nav className="hidden items-center gap-1 lg:flex" aria-label="Main navigation">
            {NAV_LINKS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  `whitespace-nowrap rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-[#ECE8DF] text-[#144535]'
                      : 'text-[#525F59] hover:bg-[#F7F5F0] hover:text-[#1B2420]'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="hidden shrink-0 items-center gap-2 lg:flex">
            {user ? (
              <Link to={roleHomePath(user.role)}>
                <Button size="sm" variant="primary">
                  ড্যাশবোর্ড
                </Button>
              </Link>
            ) : (
              <Link to="/login">
                <Button size="sm" variant="primary">
                  লগইন
                </Button>
              </Link>
            )}
          </div>

          <button
            type="button"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md border border-[#E2DDD3] bg-white lg:hidden cursor-pointer"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-label={menuOpen ? 'মেনু বন্ধ করুন' : 'মেনু খুলুন'}
            aria-expanded={menuOpen}
          >
            {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {/* Mobile / Tablet menu */}
        {menuOpen && (
          <div className="border-t border-[#E2DDD3] bg-white px-4 py-3 shadow-lg lg:hidden">
            <nav className="flex flex-col gap-1" aria-label="Mobile navigation">
              {NAV_LINKS.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  onClick={() => setMenuOpen(false)}
                  className={({ isActive }) =>
                    `flex min-h-[44px] items-center rounded-md px-3 py-2 text-sm font-medium ${
                      isActive ? 'bg-[#ECE8DF] text-[#144535]' : 'text-[#1B2420] hover:bg-[#F7F5F0]'
                    }`
                  }
                >
                  {item.label}
                </NavLink>
              ))}
              <Link
                to={user ? roleHomePath(user.role) : '/login'}
                onClick={() => setMenuOpen(false)}
                className="mt-2"
              >
                <Button className="w-full" size="lg" variant="primary">
                  {user ? 'ড্যাশবোর্ডে যান' : 'পোর্টালে লগইন'}
                </Button>
              </Link>
            </nav>
          </div>
        )}
      </header>

      <main className="flex-1">{children}</main>

      <footer className="border-t border-[#E2DDD3] bg-[#1D2B3A] text-[#E5E7EB]">
        <div className="mx-auto grid max-w-6xl grid-cols-1 gap-8 px-4 py-10 sm:px-6 md:grid-cols-3">
          <div>
            <div className="flex items-center gap-2.5">
              <SchoolLogo size={32} />
              <span className="font-display text-lg font-bold text-white">{schoolName}</span>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-[#CBD5E1]">
              {address || 'ঠিকানা অ্যাডমিন প্যানেল থেকে আপডেট করা যাবে।'}
            </p>
          </div>
          <div>
            <h3 className="text-sm font-semibold text-white">দ্রুত লিংক</h3>
            <ul className="mt-3 space-y-2 text-sm text-[#CBD5E1]">
              {NAV_LINKS.map((item) => (
                <li key={item.to}>
                  <Link to={item.to} className="hover:text-white">
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="text-sm font-semibold text-white">অফিস যোগাযোগ</h3>
            <div className="mt-3 space-y-1.5 text-sm text-[#CBD5E1]">
              {phone && <p className="tabular-nums">ফোন: {phone}</p>}
              {email && <p>ইমেইল: {email}</p>}
              {officeHours && <p>সময়: {officeHours}</p>}
            </div>
          </div>
        </div>
        <div className="border-t border-white/10 py-4 text-center text-xs text-[#94A3B8]">
          © {new Date().getFullYear()} {schoolName} — সর্বস্বত্ব সংরক্ষিত।
        </div>
      </footer>
    </div>
  );
}
