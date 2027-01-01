# Deployment & Local Setup Guide

This guide covers:
1. The **current live production architecture** (Vercel + Supabase PostgreSQL + Supabase Edge Function)
2. **Local development setup**
3. **Resend email configuration** (optional)
4. **Optional self-hosted Node.js / cPanel deployment**

---

## 1. Live Production Setup (Active)

| Layer | Service | Details |
|---|---|---|
| **Frontend + `/api/*` Proxy** | Vercel (`sobujpata-biddyapith`) | Public URL: https://sobujpata-biddyapith.vercel.app (`ssoProtection: false`) |
| **Backend API** | Supabase Edge Function (`school-api`) | Source: `supabase/functions/school-api/index.ts` (`verify_jwt: false`) |
| **Database** | Supabase PostgreSQL (`gejdsslopwvcblufbafz`) | Region: `ap-southeast-1`, 32 tables, RLS enabled on 19 sensitive tables |
| **bKash Number** | Editable in Admin → School Settings | Default: `01319124986` |

### How Routing Works
`vercel.json` rewrites `/api/(.*)` to `https://gejdsslopwvcblufbafz.supabase.co/functions/v1/school-api/$1`, keeping browser requests **same-origin** so `HttpOnly; Secure; SameSite=Lax` session cookies work reliably without cross-site cookie blocking.

### Password Policy
- Minimum **6 characters** for user password changes, password resets, and CLI admin creation (`create-admin.ts`).
- No mandatory uppercase, lowercase, digit, or symbol requirements.
- Passwords are always stored as `bcryptjs` hashes; every password input has an accessible show/hide eye toggle.
- Admin login username is `admin` (change the one-time password immediately from `/admin/settings`). **Never commit real passwords to Git.**

### Redeploying Frontend (Windows PowerShell)
If `vercel --prod` hits a Windows `EPERM: symlink` error in `builders-vlt`, build `client/` locally and deploy the static bundle with a BOM-free `vercel.json`:
```powershell
npm run build --prefix client
# Copy client/dist/* and BOM-free vercel.json into a clean staging folder, then:
vercel deploy <staging-folder> --prod --yes
```

---

## 2. Local Setup

1. Install **Node.js 20+**.
2. Copy `.env.example` to `.env`:
   ```powershell
   Copy-Item .env.example .env
   ```
3. Set `DATABASE_URL` in `.env` to your **PostgreSQL** connection string (do not commit `.env`).
4. Install dependencies:
   ```powershell
   npm install
   npm install --prefix server
   npm install --prefix client
   ```
5. Generate Prisma Client and run schema sync:
   ```powershell
   npm run prisma:generate
   npm run prisma:migrate:dev -- --name init
   ```
6. Start dev servers (backend on `:5000`, frontend on `:5173`):
   ```powershell
   npm run dev
   ```

### Create or Reset Real Admin Account (Express/Prisma CLI)
```bash
ADMIN_USERNAME=admin \
ADMIN_EMAIL=you@yourdomain.com \
ADMIN_NAME="Principal Name" \
ADMIN_PASSWORD="YourPassword6+" \
npm run create-admin --prefix server
```
`ADMIN_PASSWORD` must be at least **6 characters**.

---

## 3. Resend Email Setup (Optional)

Email verification and forgot-password emails use **Resend**. When unconfigured, the app runs safely and falls back to Admin manual password reset.

1. Create an account at [resend.com](https://resend.com).
2. Add and verify your sender domain.
3. Generate an API key.
4. Set `RESEND_API_KEY` and `EMAIL_FROM` in:
   - **Supabase Edge Function Secrets** (for the live Vercel + Supabase deployment), or
   - `.env` (for local / Express Node.js deployment).
5. Verify `GET /api/health` returns `"emailConfigured": true`.

---

## 4. Optional Self-Hosted Node.js / cPanel Deployment

If you later move the backend off Supabase Edge Functions to a standalone Node.js host:
1. Build both apps from the repo root:
   ```bash
   npm run build
   ```
   Express serves `client/dist/` on `process.env.PORT` so the app runs on one domain.
2. Upload `app.js`, `package.json`, `client/dist/`, `server/package.json`, `server/dist/`, and `server/prisma/` (exclude `node_modules` and `.env`).
3. Configure environment variables (`NODE_ENV=production`, `APP_URL`, `CORS_ORIGINS`, `DATABASE_URL` for PostgreSQL, `SESSION_SECRET`, `SESSION_DAYS`, `UPLOAD_DIR`, optional `RESEND_API_KEY` and `EMAIL_FROM`).
4. Run inside the Node.js virtual environment:
   ```bash
   cd server
   npm install --omit=dev
   npx prisma generate
   npx prisma migrate deploy
   ```
5. Restart the app, enable SSL, and verify `/api/health`.

---

## 5. Manual QA Checklist

1. Public pages (`/`, `/about`, `/classes`, `/admission`, `/teacher-apply`, `/notices`, `/contact`, `/login`, `/robots.txt`, `/sitemap.xml`) return `HTTP 200`.
2. Unauthenticated calls to protected APIs (including admit card PDFs & receipts) return `HTTP 401`.
3. Wrong-role login attempt returns `HTTP 403` (`ROLE_MISMATCH`).
4. Admin can change password from `/admin/settings` using a password of **6+ characters**.
5. Admin can create an exam (`/admin/exams`), publish admit card settings (`/admin/admit-cards` → `+ নতুন প্রবেশপত্র প্রকাশ`), approve eligible students or exceptions, and download PDF admit cards.
6. Teacher cannot enter marks for an unassigned subject (`HTTP 403`).
7. Pending bKash payment does not reduce due; approval allocates to oldest unpaid invoices and unlocks PDF receipt; duplicate `trxId` is rejected.
8. Logout clears session and subsequent `/api/auth/me` returns `HTTP 401`.
9. No console errors and clean mobile (390px) layout.
