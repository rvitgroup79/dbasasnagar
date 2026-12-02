# DBA SAS Nagar — API (Node.js + PostgreSQL)

Backend for the District Bar Association, SAS Nagar website, Advocate e-Diary and admin panel. The frontend is in `../frontend` in the same repository:

```
dbasasnagar/
  backend/     ← this API (Node.js + PostgreSQL)
  frontend/    ← React website (Vite)
```

**Stack:** Node.js 22 · Express 5 · PostgreSQL · Prisma 7 · JWT session cookie · zod · multer · ExcelJS

## Run it locally

```bash
cd backend
cp .env.example .env          # set DATABASE_URL and JWT_SECRET
npm install                   # also generates the Prisma client
createdb dbasasnagar          # or create the database any other way
npm run db:migrate            # create the tables
npm run db:seed               # load the frontend's sample data (wipes all tables)
npm run dev                   # http://localhost:8000  (restarts on file changes)
```

Then run the frontend (`cd ../frontend && npm run dev`; add `-- --host` to open it from other devices on the network). Vite forwards `/api` and `/uploads` to `VITE_API_URL` in `frontend/.env` (default `http://localhost:8000`; keep it in step with `PORT` here).

**Demo logins** (password `Demo@1234`, or `SEED_PASSWORD`):

| Login | Role | Lands on |
|---|---|---|
| `president` | President (super admin) | Admin panel |
| `secretary` | Secretary | Admin panel |
| `treasurer` | Treasurer | Admin panel |
| `office` | Office staff | Admin panel |
| `P/1337/2015` | Advocate (Adv. Harleen Kaur Gill) | e-Diary |

Advocates can sign in with their enrolment no., mobile or email.

| Script | What it does |
|---|---|
| `npm run dev` / `npm start` | Start the API (dev with auto-restart / production) |
| `npm run db:migrate` | Create a migration after editing `prisma/schema.prisma` and apply it |
| `npm run db:deploy` | Apply migrations on the server (no prompts) |
| `npm run db:seed` | Wipe and reload sample data — **refuses in production** |
| `npm run db:reset` | Drop everything, re-run migrations and the seed |
| `npm run db:studio` | Browse the database in the browser |

## Folder map

```
prisma/schema.prisma     ← every table, with comments
prisma/migrations/       ← SQL migrations (commit these)
prisma/seed.js           ← demo data (sample records in prisma/seed-data/)
src/server.js            ← starts the HTTP server
src/app.js               ← middleware and route mounting
src/config/env.js        ← all environment variables
src/config/permissions.js← who can do what (one table — edit here)
src/routes/              ← auth, me, directory, diary, notices, judges, payments, site
src/routes/admin/        ← dashboard, users, activity, settings, members, subscriptions, accounts, etickets
src/services/            ← activity log, WhatsApp, payments (Razorpay/UPI), Excel, reCAPTCHA
src/lib/                 ← Prisma client, dates (IST), membership rules, validation helpers
uploads/public|private   ← uploaded files (git-ignored; back them up)
```

## Client brief → where it lives

| Requirement | Implementation |
|---|---|
| **Member since → Provisional / Regular** | `membershipType()` in `src/lib/members.js`: Provisional for 2 years from `memberSince`, then Regular. Worked out on every read, so it changes on its own. Returned only to signed-in users and admins. `/api/directory` never includes it for visitors. |
| **Approval: Secretary → President** | `POST /api/admin/members/:id/recommend` (Secretary) moves `PENDING → RECOMMENDED`. `…/approve` (President only) moves `RECOMMENDED → APPROVED`. Members can't sign in until approved. |
| **Roles** | `src/config/permissions.js`. President = everything. Secretary: recommend members, judges' leave, resolutions, WhatsApp, view accounts, activity log. Treasurer: manage accounts, Excel upload, e-tickets, subscriptions. Office staff: notices, holidays, forms, content, cash entries, ticket sales. |
| **Advocate e-Diary** | `/api/diary/*`. Each advocate sees only their own cases. Columns Pr. Date · Court · Case Title · Case Status · Next Date. "Update next date" records the hearing in the case history and moves the dates on. |
| **Subscription (monthly / yearly) + UPI QR** | `/api/payments/*`. Razorpay checkout when keys are set. Otherwise a UPI QR link → the member submits the UTR → the Treasurer/office verifies it. The office can also record cash/cheque payments. Yearly = Indian financial year (April–March). |
| **Notifications (website + WhatsApp)** | `POST /api/notices` with `viaWhatsApp: true` and an audience (all / regular / provisional / dues-pending / office). Sent through Meta's WhatsApp Cloud API with an approved template. Without keys it is stored as `DRY_RUN`. |
| **Resolutions, notices, news & events, holidays** | `/api/notices` (tag `Resolution` = Secretary/President only), `/api/events`, `/api/holidays`, `/api/lok-adalat` |
| **Accounts + Excel upload + filters** | `/api/admin/accounts`. Upload Income or Expenditure `.xlsx`/`.csv` (with a preview first), filter by type/head/date/financial year, export to Excel, undo an upload. Column names are matched loosely ("Amount (Rs)", "Narration", "Voucher No" all work). |
| **Important forms (PDF)** | `/api/forms` — upload/replace/delete PDFs |
| **Judicial officers + judges' leave** | `/api/judges`, `/api/judges/leaves` (Secretary) |
| **Activity log** | `logActivity()` is called by every admin action and every sign-in. `GET /api/admin/activity` filters by type/user/date. |
| **E-Tickets** | `/api/admin/etickets`: ticket types and prices, daily sales entry, totals today / this month / all time |
| **Super Admin dashboard** | `GET /api/admin/dashboard`. Each block appears only if the role may see it. |
| **Bulk member import** | `POST /api/admin/members/import` (President): load the existing register from Excel. `?dryRun=1` checks the sheet first. |

## API overview

All JSON, under `/api`. Errors look like `{ "error": "message", "details": [{ "field", "message" }] }`.
Field names match the frontend's sample data (`enrolment`, `caseNo`, `prDate`, `no`, `sentVia`…), so each screen can swap its sample import for a `fetch` call.

| Area | Endpoints |
|---|---|
| Auth | `POST /auth/login` `{identifier, password}` · `POST /auth/logout` · `GET /auth/me` · `POST /auth/register` (multipart + `document`) · `POST /auth/change-password` |
| My profile | `GET/PATCH /me` · `POST /me/photo` |
| e-Directory | `GET /directory?q&area&letter&blood&sort&page` · `GET /directory/filters` · `GET /directory/:id` |
| e-Diary | `GET /diary/overview` · `GET/POST /diary/cases` · `GET/PATCH/DELETE /diary/cases/:id` · `POST /diary/cases/:id/next-date` · `GET /diary/calendar?month=2026-12` · `GET /diary/courts` |
| Payments | `GET /payments/plans` · `GET /payments/mine` · `POST /payments/order` `{planId, method: upi\|razorpay}` · `POST /payments/:id/utr` · `POST /payments/verify` · `POST /payments/webhook` (Razorpay) |
| Notices | `GET /notices?tag&q&year` · `GET /notices/:id` · `GET /notices/audiences` · `POST/PATCH/DELETE /notices` · `POST /notices/:id/whatsapp` |
| Website | `/events`, `/gallery` (+ `/gallery/:id/photos`), `/holidays`, `/lok-adalat`, `/forms`, `/judges`, `/judges/leaves`, `GET /content`, `PUT /content/:key`, `POST /content-images`, `GET /settings/public`, `POST /contact` |
| Admin | `GET /admin/dashboard` · `/admin/members` (+ `recommend`, `approve`, `reject`, `status`, `reset-password`, `document`, `import`) · `/admin/subscriptions` (`summary`, `payments`, `dues`, `record`, `payments/:id/verify`, `plans/:id`) · `/admin/accounts` (`summary`, `heads`, `template`, `import`, `imports`, `export`) · `/admin/etickets` (`types`, `summary`, `sales`) · `/admin/activity` · `/admin/users` · `/admin/settings/:key` · `GET /contact` |

## Production

1. **Server:** one small VPS (Mumbai region) with Node 22 and PostgreSQL 14+, or a managed Postgres.
2. Set `NODE_ENV=production`, a strong `JWT_SECRET`, `TRUST_PROXY=true`, `SITE_URL=https://dbasasnagar.com`, the `RECAPTCHA_SECRET` and (when ready) the Razorpay and WhatsApp keys.
3. `npm ci && npm run db:deploy && npm start`. Keep it running with PM2 or systemd.
4. **Same domain for site and API (recommended):** Nginx serves the frontend build (`frontend/dist`), proxies `/api` and `/uploads` to port 8000, and adds SSL (Let's Encrypt). If the frontend stays on Vercel, add a rewrite there from `/api/*` and `/uploads/*` to the API server, so the session cookie remains first-party.
5. **Back up** the database (`pg_dump` nightly) and the `uploads/` folder.
6. **Razorpay:** add a webhook to `https://dbasasnagar.com/api/payments/webhook` for `payment.captured` and `order.paid`, using `RAZORPAY_WEBHOOK_SECRET`.
7. **WhatsApp:** create the `dba_notice` template in Meta Business Manager. The body uses `{{1}}` (title) and `{{2}}` (link), for example: "District Bar Association, SAS Nagar: {{1}}. Read: {{2}}".
8. Don't run `db:seed` on production. To load the real member register, use the Excel import or `POST /api/admin/members`.

## Not done yet

- No password reset by OTP/email yet. The office resets a password and tells the member (`POST /api/admin/members/:id/reset-password`).
- WhatsApp sending runs inside the API process. For thousands of messages a day, move it to a job queue.
