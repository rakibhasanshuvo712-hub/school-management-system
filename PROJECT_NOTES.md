# School Management App — Project Notes

## Design Direction & Identity
- **Style Mix:** Editorial academic ledger + Swiss grid precision + warm Bangladeshi schoolhouse heritage.
- **Brand Name (Editable in Admin Settings):** সবুজপাতা বিদ্যাপীঠ / Sobujpata Biddyapith (Nursery, KG, Class 1–8).
- **Logo:** Classic circular institutional crest (`client/src/components/brand/SchoolLogo.tsx`, `client/public/favicon.svg`).
- **Color Palette (Locked 60-30-10, 3 Core Colors):**
  - Dominant (60% — Warm Paper): `#F7F5F0`
  - Secondary (30% — Deep Chalkboard Green): `#144535` (dark bands `#0E3327`, ink `#12201B`, muted `#4A5953`)
  - Accent (10% — Brass/Ochre Amber): `#B4690E` (CTAs, active markers, brush underline, focus ring)
- **Typography (Locked 2 Fonts):** `Noto Serif Bengali` (display headings, tight 1.12 line-height) + `Hind Siliguri` (body/UI, tabular numbers, `max-width: 65ch`).
- **Spacing Scale:** 8-point grid (`8 / 16 / 24 / 32 / 48 / 64 / 96px`).
- **Animation:** Interactive cursor-reactive 3D-tilting School Ledger Hero with dynamic warm spotlight sheen (pauses off-screen, simplifies on mobile/`prefers-reduced-motion`) + **Lenis** smooth scrolling synced with **GSAP ScrollTrigger** + smooth mobile drawer transition.

## Active Production Architecture
- **Frontend:** React + Vite deployed publicly on **Vercel** (`https://sobujpata-biddyapith.vercel.app`, `ssoProtection: false`).
- **API:** **Supabase Edge Function** (`supabase/functions/school-api/index.ts`), proxied same-origin via `vercel.json` (`/api/(.*)`).
- **Database:** **Supabase PostgreSQL** (`gejdsslopwvcblufbafz`, region `ap-southeast-1`, 32 tables, RLS enabled on 19 sensitive tables).
- **No Neon / No Paid Railway:** Switched to permanent free-tier Supabase PostgreSQL + Edge Functions + public Vercel frontend.
- **Legacy/Optional Express Server (`server/`):** Retained for local development or standalone Node.js/cPanel deployment (`provider = "postgresql"` in `server/prisma/schema.prisma`).

## Key Architectural Decisions
- **Auth:** Custom DB-backed `httpOnly; Secure; SameSite=Lax` session cookies (`sessions` table storing SHA-256 hashes of random tokens) and `bcryptjs` password hashing.
- **Password Policy (Relaxed):** Minimum **6 characters** across frontend validation, Supabase Edge Function (`school-api`), Express routes, and `create-admin.ts` — no mandatory uppercase, digit, or symbol rules. Every password field includes an accessible eye show/hide toggle.
- **Payments:** Manual bKash verification (`01319124986`, editable in School Settings). Duplicate `trxId` blocked; approval allocates to oldest unpaid invoices first and generates PDF receipts.
- **Admit Cards:** Auto-generated printable PDF admit cards via `pdf-lib` (no manual PDF upload needed). Admin creates exams (`/admin/exams`), publishes admit card settings (`/admin/admit-cards` → `+ নতুন প্রবেশপত্র প্রকাশ`), and bulk-approves eligible students or grants written exceptions.
- **Email:** Resend API (`RESEND_API_KEY`, `EMAIL_FROM`). Safe fallback when unconfigured; admin manual password reset always works.

## Build & Verification Status
- [x] Milestones 1–8 implemented (Academic, Admissions + Teacher Applications, Fees/bKash, Exams/Marks, Admit Cards PDF, Auth/Settings, Attendance/Routine, Notices, Audit Logs, SEO)
- [x] Live Supabase PostgreSQL schema migrated + RLS on 19 sensitive tables + clean production seed (`admin`, `01319124986`, 10 classes, 20 fee structures)
- [x] Live Supabase Edge Function `school-api` active
- [x] Live Vercel production frontend deployed (`https://sobujpata-biddyapith.vercel.app`, `ssoProtection: false`)
- [x] Password change form added to `/admin/settings` and `duesByClass` mismatch fixed on `/admin`
- [x] Password condition relaxed to minimum **6 characters** across client, Edge Function, Express server, and docs
- [ ] Optional: Enable RLS on remaining 13 config/reference tables (`classes`, `sections`, `subjects`, etc.)
- [ ] Optional: Add `RESEND_API_KEY` + `EMAIL_FROM` in Supabase Edge Function secrets to enable live email verification/reset
- [ ] Optional: Add Supabase Storage bucket for permanent photo/bKash screenshot uploads
