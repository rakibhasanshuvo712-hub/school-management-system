# School Management System (Nursery, KG, Class 1–8)

Production-ready School Management Web App built for a kindergarten/school in Bangladesh using **TypeScript, React + Vite, Tailwind CSS, TanStack Query, GSAP + ScrollTrigger + Lenis, Node.js + Express, Prisma, and MySQL**.

## Features
- **Public Website:** Home (with pinned ledger scroll animation), About, Classes (Nursery–Class 8), Online Admission Application (with photo upload), Notices, Contact, Auth pages.
- **Admin Panel:** Overview metrics & dues by class, Admission approval (atomic transaction), Students & Teachers management (status/ban & manual password reset), Class/Section/Subject & Teacher Assignments, Fee Structures, Idempotent Monthly Invoice Generation, Manual bKash Verification & Cash Entry, Exams/Lock/Publish, Admit Cards (eligibility, bulk approve, exception, revoke), Notices, Year-end Promotion/Archive, Audit Logs, School Settings.
- **Teacher Portal:** Assigned classes/subjects only, students list, marks entry (strict server-side assignment verification).
- **Student Portal:** Profile & subjects/teachers, invoices/dues, manual bKash payment claim, approved payment receipt PDFs, published results, QR-verified admit card PDF download (strict server re-check).
- **Security & Email:** DB-backed `httpOnly` sessions, `bcryptjs` hashing, eye show/hide toggles on all password fields, single-use hashed email verification & password reset tokens via **Resend**, rate limiting, Helmet, CORS, Zod validation, and safe image uploads.

## Quick Start (Local)
See [DEPLOYMENT.md](./DEPLOYMENT.md) for full local XAMPP/MySQL setup, Resend configuration, cPanel deployment steps, cron jobs, and backup/restore instructions.

```bash
cp .env.example .env
npm install && npm install --prefix server && npm install --prefix client
npm run prisma:generate
npm run prisma:migrate:dev -- --name init
npm run prisma:seed
npm run dev
```
