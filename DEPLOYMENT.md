# Deployment & Local Setup Guide (cPanel + MySQL + Resend)

This guide covers running the **School Management App** locally with XAMPP/MySQL and deploying it as a **single Node.js application on cPanel**.

---

## 1. Local Setup (Windows + XAMPP / MySQL)

1. Install **Node.js 20+** and **XAMPP** (or any MySQL 8/MariaDB server).
2. Start **MySQL** in XAMPP Control Panel.
3. Open **phpMyAdmin** (`http://localhost/phpmyadmin`) and create a database named:
   ```sql
   CREATE DATABASE school_management CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   ```
4. Copy `.env.example` to `.env` in the project root:
   ```powershell
   Copy-Item .env.example .env
   ```
5. Fill in `.env`:
   - `DATABASE_URL=mysql://root:@localhost:3306/school_management`
   - `SESSION_SECRET=` (generate with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`)
   - `APP_URL=http://localhost:5173`
   - Leave `RESEND_API_KEY` blank until you want to test real emails.
6. Install dependencies:
   ```powershell
   npm install
   npm install --prefix server
   npm install --prefix client
   ```
7. Generate Prisma client, push/migrate database schema, and seed **demo data**:
   ```powershell
   npm run prisma:generate
   npm run prisma:migrate:dev -- --name init
   npm run prisma:seed
   ```
8. Start dev servers (backend on `:5000`, frontend on `:5173`):
   ```powershell
   npm run dev
   ```

### Local Demo Logins (DO NOT use in production)
| Role    | Username        | Password (default)   |
|---------|-----------------|----------------------|
| Admin   | `admin`         | `DemoAdmin@2026`     |
| Teacher | `TCH-001`       | `DemoTeacher@2026`   |
| Student | `STU-2026-0001` | `DemoStudent@2026`   |

### Production Real Admin Creation (NO Demo Passwords)
Do **NOT** run `npm run prisma:seed` with demo credentials on a live production database. Instead, create your real Admin account safely via environment variables:
```bash
ADMIN_USERNAME=your_admin_id \
ADMIN_EMAIL=you@yourdomain.com \
ADMIN_NAME="Principal Name" \
ADMIN_PASSWORD="YourStrongPassword#2026" \
npm run create-admin --prefix server
```
This creates (or resets) your real Admin account with bcrypt hashing and invalidates any old sessions without ever committing a password to Git.

---

## 2. Resend Email Setup

1. Create an account at [resend.com](https://resend.com).
2. Add and verify your school domain (or use Resend's testing sender only for your own verified test email).
3. Create an API key with sending permission.
4. Put the values in `.env` (never commit `.env` or paste keys into source code):
   ```env
   RESEND_API_KEY=re_xxxxxxxxxxxxx
   EMAIL_FROM="Sobujpata Biddyapith <noreply@yourdomain.com>"
   ```
5. Restart the Node.js server. Check `GET /api/health` — `emailConfigured` should be `true`.
6. Test:
   - Log in → Account Settings → click **যাচাই ইমেইল পাঠান**.
   - On `/login`, click **পাসওয়ার্ড ভুলে গেছেন?** and test the reset link (valid for 30 minutes, single-use).

---

## 3. Production Build

From the project root:
```bash
npm run build
```
This builds:
- `client/dist/` (static React app)
- `server/dist/` (compiled Express + TypeScript backend)

In production, Express automatically serves `client/dist` on `process.env.PORT` so the entire app runs on **one domain**.

---

## 4. cPanel Deployment Steps (Setup Node.js App + MySQL)

1. **Create MySQL Database & User**
   - cPanel → **MySQL® Databases** → create database (e.g. `user_school`).
   - Create database user with a strong password.
   - Add user to database with **ALL PRIVILEGES**.
2. **Prepare Upload Archive (exclude `node_modules`, `.env`, `uploads/*`)**
   - Upload: `app.js`, `package.json`, `client/dist/`, `server/package.json`, `server/dist/`, `server/prisma/`.
   - Upload into a folder outside `public_html`, e.g. `/home/<cpaneluser>/school-app`.
3. **Create Node.js Application**
   - cPanel → **Setup Node.js App** → **Create Application**:
     - Node.js version: **20.x** (or latest LTS supported by your host)
     - Application mode: **Production**
     - Application root: `school-app`
     - Application URL: `yourdomain.com`
     - Application startup file: `app.js`
4. **Configure Environment Variables**
   - Create `/home/<cpaneluser>/school-app/.env` (or add via cPanel Node.js App env panel):
     ```env
     NODE_ENV=production
     APP_URL=https://yourdomain.com
     CORS_ORIGINS=https://yourdomain.com
     DATABASE_URL=mysql://cpaneluser_dbuser:STRONG_PASSWORD@localhost:3306/cpaneluser_school
     SESSION_SECRET=64_char_random_hex
     SESSION_DAYS=7
     UPLOAD_DIR=/home/cpaneluser/school-uploads
     RESEND_API_KEY=your_live_resend_key
     EMAIL_FROM="Your School <noreply@yourdomain.com>"
     ```
   - Do **NOT** hardcode `PORT`; cPanel Passenger injects `process.env.PORT`.
5. **Install Dependencies & Migrate**
   - Click **Enter virtual environment** command in cPanel Terminal / SSH:
     ```bash
     cd ~/school-app/server
     npm install --omit=dev
     npx prisma generate
     npx prisma migrate deploy
     ```
6. **Restart App & Enable SSL**
   - Click **Restart** in cPanel Setup Node.js App.
   - cPanel → **SSL/TLS Status** → Run **AutoSSL** for `yourdomain.com`.
   - Verify `https://yourdomain.com/api/health` returns `{"success":true,"status":"ok",...}`.

---

## 5. Optional Cron Jobs (cPanel → Cron Jobs)

Monthly invoice generator (runs on the 1st of every month at 2:00 AM, idempotent — no duplicates):
```bash
0 2 1 * * cd /home/<cpaneluser>/school-app && node server/dist/scripts/monthly-invoices.js >> /home/<cpaneluser>/cron-invoices.log 2>&1
```

Daily expired session/token cleanup (runs daily at 3:00 AM — never deletes student, result, or fee records):
```bash
0 3 * * * cd /home/<cpaneluser>/school-app && node server/dist/scripts/cleanup-tokens.js >> /home/<cpaneluser>/cron-cleanup.log 2>&1
```

---

## 6. Backup & Restore

- **Database backup:**
  ```bash
  mysqldump -u DB_USER -p DB_NAME > school-backup-$(date +%F).sql
  ```
- **Uploaded files backup:**
  ```bash
  tar -czf school-uploads-$(date +%F).tar.gz /home/<cpaneluser>/school-uploads
  ```
- **Restore:**
  ```bash
  mysql -u DB_USER -p DB_NAME < school-backup-YYYY-MM-DD.sql
  tar -xzf school-uploads-YYYY-MM-DD.tar.gz -C /
  ```

---

## 7. Manual QA Checklist

1. Teacher cannot access or submit marks for an unassigned subject (API returns `403`).
2. Admission approval creates User, Student, Enrollment, Student ID, Roll, and Invoices in one transaction.
3. Running monthly invoice generation twice creates zero duplicates.
4. Pending bKash payment does NOT decrease due; approval does; rejection does not.
5. Duplicate `trxId` is rejected with a clear Bangla error message.
6. Partial payment leaves the exact remaining due.
7. Student cannot read another student's invoices, receipts, results, or admit card.
8. Admit card is blocked with dues, unlocked after payment approval, and unlocked with admin exception.
9. Verification & password-reset links expire and cannot be reused.
10. Password reset invalidates all previous sessions.
11. Banned/inactive user cannot log in.
12. Every password field has an accessible eye show/hide toggle.
13. Toasts appear for all key success/error actions and never expose tokens.
14. Mobile 390px layout, forms, tables, and `prefers-reduced-motion` work cleanly.
15. `npm run typecheck`, `npm test`, and `npm run build` pass with zero errors.
