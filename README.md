# Sobujpata Biddyapith — School Management System (Nursery, KG, Class 1–8)

Production **School Management Web App** built for a kindergarten/school in Bangladesh (**সবুজপাতা বিদ্যাপীঠ**), covering Nursery, KG, and Class 1 to Class 8.

- **Live Website:** https://sobujpata-biddyapith.vercel.app
- **API Health Check:** https://sobujpata-biddyapith.vercel.app/api/health
- **bKash Payment Number (Settings):** `01319124986`

## Tech Stack
- **Frontend:** TypeScript, React + Vite, React Router, Tailwind CSS, TanStack Query, React Hook Form + Zod, Sonner, Lucide Icons, GSAP + ScrollTrigger + Lenis.
- **Live Production Backend:** **Supabase Edge Function** (`supabase/functions/school-api/index.ts`), proxied same-origin via Vercel rewrites (`/api/*`).
- **Database:** **Supabase PostgreSQL** (`provider = "postgresql"` in Prisma schema, RLS enabled on sensitive tables).
- **Local / Self-Hosted Backend Option:** Node.js + Express + Prisma (`server/`) for local development or single-domain Node.js hosting (e.g. cPanel).
- **PDF Generation:** Server-side `pdf-lib` admit cards and approved payment receipts.
- **Email (Optional):** Resend API (`RESEND_API_KEY`, `EMAIL_FROM`) for verification and password-reset emails.

## Features
- **Public Website:** Home (with pinned ledger scroll animation, marquee, counters, and role portal cards), About, Classes (Nursery–Class 8), Online Student Admission Application, Online Teacher Application, Notices, Contact, SEO (`robots.txt`, `sitemap.xml`, Open Graph, JSON-LD `School` schema).
- **Role-Based Auth (3 Roles: `ADMIN`, `TEACHER`, `STUDENT`):**
  - DB-backed `httpOnly; Secure; SameSite=Lax` session cookies, `bcryptjs` hashing, eye show/hide toggle on every password field.
  - **Password Policy:** Minimum **6 characters** (no mandatory uppercase, digit, or symbol rules).
  - Admin can change their own password from `/admin/settings` and reset teacher/student passwords manually (one-time temporary password + `mustChangePassword`).
- **Admin Panel:**
  - Overview metrics, real `duesByClass` breakdown, and recent payments.
  - Student Admission Approval (auto-creates user, student ID, enrollment, roll, and initial invoices) & Teacher Application Approval (auto-creates `TCH-xxx` ID + optional initial course assignment).
  - Students & Teachers management (search, ban/activate, manual password reset).
  - Academic Years, Classes, Sections, Subjects, Teacher Assignments, Daily Attendance, and Weekly Class Routine.
  - Fee Structures, idempotent Monthly Invoice Generation, Manual bKash (`01319124986`) verification, Cash Payments, oldest-first invoice allocation, and PDF receipts.
  - Exams (create, lock, publish), **Admit Card Settings & Publish modal** (`/admin/admit-cards`), eligibility check, bulk approval, exception approval with reason, revoke, and server-side PDF download.
  - Notices (with empty state), Year-end Promotion/Archive, Audit Logs, and School Settings.
- **Teacher Portal:** Assigned classes/sections/subjects only, students list, daily attendance, routine, marks entry (strict server-side assignment check), notices, and account settings.
- **Student Portal:** Profile & assigned teachers/subjects, invoices & dues, manual bKash claim (`01319124986`), approved payment receipt PDFs, published results, daily attendance, routine, and exam admit card PDF download (strict server-side dues & approval re-check).

## Documentation
- See [DEPLOYMENT.md](./DEPLOYMENT.md) for the live **Vercel + Supabase** architecture, local setup, Resend email setup, and optional Node.js/cPanel deployment instructions.
- See [PROJECT_NOTES.md](./PROJECT_NOTES.md) for design tokens, architecture decisions, and verification status.

## Quick Start (Local Frontend + Backend)
```bash
cp .env.example .env
npm install && npm install --prefix server && npm install --prefix client
npm run prisma:generate
npm run dev
```

*(Never commit `.env`, API keys, or real production passwords to Git.)*
