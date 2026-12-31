# School Management App — Project Notes

## Design Direction & Identity
- **Style Mix:** Editorial academic ledger + Swiss grid precision + warm Bangladeshi schoolhouse heritage.
- **Brand Name (Editable Draft):** সবুজপাতা বিদ্যাপীঠ / Sobujpata Biddyapith (Nursery, KG, Class 1–8) — admin can update name, tagline, address, phone, and bKash number from School Settings.
- **Color Palette (WCAG AA Checked):**
  - Primary (Deep Chalkboard Green): `#144535` (white text contrast ~10.8:1)
  - Primary Hover: `#0F3528`
  - Secondary (Warm Ink Navy): `#1D2B3A` (headings, sidebar rail contrast ~13.9:1)
  - Accent (Brass/Ochre Amber): `#B4690E` (sparing ~10% — key actions, due warnings, seal accents; dark text on light tint `#FEF3C7` -> `#78350F`)
  - Background (Warm Paper): `#F7F5F0`
  - Surface (Crisp Card/Table): `#FFFFFF`
  - Border (Notebook Rule): `#E2DDD3`
  - Text (Primary Ink): `#1B2420` (on `#F7F5F0` contrast ~14.1:1; on `#FFFFFF` ~15.8:1)
  - Muted Text: `#525F59` (on `#FFFFFF` contrast ~6.5:1; on `#F7F5F0` ~5.9:1)
  - Success: `#166534` (bg `#DCFCE7`)
  - Warning: `#92400E` (bg `#FEF3C7`)
  - Error: `#991B1B` (bg `#FEE2E2`)
- **Typography:**
  - Display Headings: `Noto Serif Bengali` + `Georgia` fallback (tight line-height 1.15–1.25)
  - Body & UI: `Hind Siliguri` (Bengali) + `Inter` (Latin/tabular numbers via `font-variant-numeric: tabular-nums`)
  - Scale: `12 / 14 / 16 / 20 / 28 / 40 / 56px`
- **Spacing Scale:** `4 / 8 / 12 / 16 / 24 / 32 / 48 / 64 / 96px`
- **Visual Signature:** Fine notebook-rule borders (`1px solid #E2DDD3`), subtle vertical emerald/brass index rail, and clean academic stamp/seal badges. No purple gradients, no glassmorphism, no emoji icons.
- **Animation Metaphor:** *Opening a neatly bound school register / ledger* — pages settle crisply into alignment with calm authority.
- **Animation System:** `gsap` + `ScrollTrigger` + `lenis` for the homepage pinned scroll hero (an illustrated school admission ledger unfolding from Nursery → KG → Class 8 with progress markers) and subtle scroll reveals; CSS transitions (150–250ms) for micro-interactions (hover, press, focus, modal/drawer). Full `prefers-reduced-motion` support.

## Key Architectural Decisions
- **Auth:** Custom DB-backed `httpOnly` session cookies (`sessions` table storing SHA-256 hash of random tokens, `bcryptjs` password hashing, `mustChangePassword` enforcement, single-use hashed verification/reset tokens). Chosen over BetterAuth to eliminate adapter/ESM friction with Prisma + MySQL + Express on cPanel Node.js shared hosting while keeping RBAC and session invalidation transparent for a Programming Hero Batch 14 developer.
- **Database:** MySQL via Prisma ORM (`Decimal(12,2)` for all monetary fields — never floating point). No hard deletes of academic/financial records.
- **Payments:** Manual bKash verification flow (no SSLCommerz/gateway). Duplicate `trxId` blocked at DB level. Overpayments are blocked with a clear message showing the maximum payable amount so ledger accounting stays unambiguous in v1.
- **Single-Domain Deployment:** Express serves `client/dist` in production on `process.env.PORT`. `app.js` at repo root serves as the cPanel Setup Node.js App startup file.
- **Email:** Resend API (`RESEND_API_KEY`, `EMAIL_FROM`). Safe graceful degradation when unconfigured.

## Build Progress
- [x] Architecture blueprint & design system defined
- [x] Milestone 1: Setup, Prisma schema, auth/RBAC, layout, animation foundation
- [x] Milestone 2: Academic structure, users, admissions, enrollment
- [x] Milestone 3: Fees, invoices, manual bKash approval, receipts
- [x] Milestone 4: Teacher assignments, exams, marks, results
- [x] Milestone 5: Admit cards and server-side PDF generation
- [x] Milestone 6: Resend email verification, forgot/reset password, UX polish
- [x] Milestone 7: Reports, notices, audit logs, academic-year promotion/archive
- [x] Milestone 8: QA, production build, cPanel deployment package

## Verification Status
- `prisma generate`: Passed (Prisma Client v6.19.3)
- `npm run typecheck` (server + client): Passed (0 errors)
- `npm test` (vitest): Passed (3/3 tests in `server/src/utils/money.test.ts`)
- `npm run build` (client Vite + server tsc): Passed
- Live MySQL migrations/seed & browser visual QA: Not run in this environment because no local MySQL/XAMPP server is installed (`mysql` CLI not present). Run locally following `DEPLOYMENT.md`.
