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
npm run db:seed               # load the frontend's sample data (replaces all data; keeps the super admin and roles & permissions)
#   …or, for an empty database: npm run db:seed:admin   (roles, permissions, practice areas, subscription plans and the President login only)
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
| `P/1337/2015` | Advocate (Harleen Kaur Gill Adv) | e-Diary |

Advocates can sign in with their enrolment no., mobile or email.

| Script | What it does |
|---|---|
| `npm run dev` / `npm start` | Start the API (dev with auto-restart / production) |
| `npm run db:migrate` | Create a migration after editing `prisma/schema.prisma` and apply it |
| `npm run db:deploy` | Apply migrations on the server (no prompts) |
| `npm run db:seed` | Replace all data with the sample data — **refuses in production**. Keeps the super admin login(s) (President logins that are not members, e.g. from `db:seed:admin`, with their own password) and the roles & permissions, practice areas, subscription plans, courts, form categories and legal links tables (an empty legal links table is filled with the defaults), so it can run after `db:seed:admin`; the kept super admin is used as the demo President |
| `npm run db:seed:roles` | Fill the roles & permissions tables (`RoleDefinition`, `Permission`, `RolePermission`) from the defaults in `src/config/permissions.js` and print who can do what. Touches only those three tables. Re-running adds new permissions with their default roles and keeps grants already changed in the database; add `-- --reset` to set every role back to the defaults |
| `npm run db:seed:practice-areas` | Fill the `PracticeArea` table (the practice areas offered in the e-Directory’s filter, served by `GET /api/practice-areas`) from the defaults in `src/config/practiceAreas.js`. Touches only that table. Re-running adds missing areas and keeps the ones in the database, including changes made there (order, `active = false` to stop offering one, extra areas). While the table is empty the API uses the defaults |
| `npm run db:seed:plans` | Fill the `SubscriptionPlan` table (a Monthly and a Yearly plan for each fee category: Existing members, Provisional period and After retirement — what members pay on the Register and Payments pages) from the defaults in `src/config/plans.js`. Touches only that table. Re-running adds missing plans and keeps the ones in the database, including amounts and notes changed in the admin panel (Subscriptions). The admin panel can edit plans but not add them, so a new database needs this once |
| `npm run db:seed:courts` | Fill the `Court` table (the courts offered in the e-Diary case form and the My Cases filter, served by `GET /api/courts`) from the defaults in `src/config/courts.js`. Touches only that table. Re-running adds missing courts and keeps the ones in the database, including changes made there (order, `active = false` to stop offering one, extra courts). A case stores the court's name, so renaming or hiding a court never changes existing cases. While the table is empty the API uses the defaults |
| `npm run db:seed:form-categories` | Fill the `FormCategory` table (the categories offered when uploading a form in Admin → Forms, served by `GET /api/form-categories`) from the defaults in `src/config/formCategories.js`. Touches only that table. Re-running adds missing categories and keeps the ones in the database, including changes made there (order, `active = false` to stop offering one, extra categories). Every form links to its category (`Form.categoryId`): renaming a category renames it on all its forms, and a category that forms use can't be deleted (hide it with `active = false`). If the table is empty it is filled with the defaults the first time it is needed |
| `npm run db:seed:court-stations` | Fill the `CourtStation` table (SAS Nagar, Dera Bassi, Kharar: the Station list when adding an officer in Admin → Judicial Officers, and the station tabs and address lines of the public List of Judicial Officers, served by `GET /api/judges/stations`) from the defaults in `src/config/courtStations.js`. Touches only that table. Re-running adds missing stations, gives a default station its address if it has none, and keeps everything else in the database, including changes made there (order, address, `active = false` to stop offering one, extra stations). Every officer links to its station (`JudicialOfficer.stationId`): renaming a station renames it for all its officers, and a station that officers use can't be deleted (hide it with `active = false`). If the table is empty it is filled with the defaults the first time it is needed |
| `npm run db:seed:court-groups` | Fill the `CourtGroup` table (the groups of judicial officers — District and Sessions Judge, Civil Judge (Junior Division)…: the Group dropdown when adding an officer in Admin → Judicial Officers and the headings officers are listed under, in this order; served by `GET /api/judges/groups`) from the defaults in `src/config/courtGroups.js` (`GROUP`), which are the headings of the official list. Each name is written only there: the demo officers in `prisma/seed-data/judicialOfficers.js` use the constants (`"group": GROUP.CJM`). Touches only that table. Re-running adds missing groups and keeps the ones in the database, including changes made there (`sortOrder` to change the order, `active = false` to stop offering one, extra groups). Every officer links to its group (`JudicialOfficer.groupId`): renaming a group renames it for all its officers, and a group that officers use can't be deleted. If the table is empty it is filled with the defaults the first time it is needed |
| `npm run db:seed:policies` | Put the Website policies page text (Disclaimer, Privacy policy, Terms of use and the line above the photo credits, shown at `/policies`) into the `ContentBlock` table as `policies`, from the defaults in `src/config/policies.js`. Adds it only if it is not there yet; text already saved (edited in Admin → Website Content → Website policies) is kept. Until it is in the database the website shows the defaults. Add `-- --reset` to put the defaults back, replacing the saved text. In the text, `[office email]` is shown as the Bar office email from Site Settings |
| `npm run db:seed:legal-links` | Fill the `LegalLink` table (the links on the public Legal Resources page `/resources`: the Judgments & statutes, Court portals and Court fee cards and the grouped All important links, served by `GET /api/legal-links`) from the defaults in `src/config/legalLinks.js`. Touches only that table. Adds the links only if the table is empty: links already there, and everything changed in Admin → Legal Links (added, edited, hidden, reordered or deleted links), are kept. Add `-- --reset` to replace every link with the defaults. A link to indiankanoon.org in Judgments & statutes is shown with the Indian Kanoon search box |
| `npm run db:seed:member-photos` | Set the profile photos of the sample members (`prisma/seed-data/members.js`, files in `frontend/public/images/members/`) in a database that already has them. Changes only `User.photoUrl`, only where the name and enrolment number match, and keeps photos uploaded on the website. Safe to run again at any time. |
| `npm run db:seed:admin` | Run `db:seed:roles`, `db:seed:practice-areas`, `db:seed:plans`, `db:seed:courts`, `db:seed:form-categories`, `db:seed:court-stations`, `db:seed:court-groups`, `db:seed:policies` and `db:seed:legal-links`, then create only the super admin (President) login and print the roles & permissions table. Wipes nothing, safe to re-run and safe in production. Settings: `SUPER_ADMIN_*` in `.env`; password defaults to `Demo@1234` in development (production requires `SUPER_ADMIN_PASSWORD`). Add `-- --reset-password` to set an existing account's password again |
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
src/config/permissions.js← roles & permissions: the defaults, copied to the database by db:seed:roles
src/config/practiceAreas.js← practice areas: the defaults, copied to the database by db:seed:practice-areas
src/config/plans.js      ← subscription plans: the defaults, copied to the database by db:seed:plans
src/config/courts.js     ← courts for the case form: the defaults, copied to the database by db:seed:courts
src/config/formCategories.js ← form categories (Admin → Forms): the defaults, copied to the database by db:seed:form-categories
src/config/courtStations.js  ← court stations (judicial officers): the defaults, copied to the database by db:seed:court-stations
src/config/courtGroups.js    ← groups of judicial officers (the official list's headings) as GROUP constants: the defaults, copied to the database by db:seed:court-groups
src/config/policies.js       ← Website policies page text (Disclaimer, Privacy, Terms): the defaults, copied to the database by db:seed:policies
src/config/legalLinks.js     ← Legal Resources page links, sections and card icons: the defaults, copied to the database by db:seed:legal-links
src/routes/              ← auth, me, directory, diary, notices, judges, payments, legalLinks, site
src/routes/admin/        ← dashboard, users, activity, settings, members, subscriptions, accounts, etickets, whatsapp
src/workers/             ← the WhatsApp Web connection, in its own process
src/services/            ← permissions (database → can()), practice areas, subscription plans, courts, form categories, court stations, officer groups, activity log, WhatsApp, payments (Razorpay/UPI), Excel, reCAPTCHA
src/lib/                 ← Prisma client, dates (IST), membership rules, validation helpers
uploads/public|private   ← uploaded files (git-ignored; back them up)
```

## Client brief → where it lives

| Requirement | Implementation |
|---|---|
| **Reference no. (REF/0001…) and Bar member ID (BAM/0001…)** | Registering on the website gives a reference no. (`User.registrationNo`), shown on the registration page, in the emails and in the approval queue. The Bar member ID (`User.barMemberNo`) comes with the President's final approval; Admin → Add member and the Excel import give it at once, as those members need no approval. Both are in `src/services/barMemberNo.js` (a database lock stops two people getting the same number) and are never reused. Registrations from before reference numbers existed keep the Bar member ID they got when registering. Not in the public directory. |
| **Enrolment no. format** | `P/7890/2015` for those enrolled before 2021, `PH/7890/2022` from 2021 (`enrolmentProblem()` in `src/lib/members.js`, and `frontend/src/lib/enrolment.js`). Checked on Register and Admin → Add member. Editing a member and the Excel import keep the number as entered. |
| **Member since → Provisional / Regular** | `membershipType()` in `src/lib/members.js`: Provisional for 2 years from `memberSince`, then Regular. Worked out on every read, so it changes on its own. Returned only to signed-in users and admins. `/api/directory` never includes it for visitors. |
| **New member registration: Secretary → payment → Treasurer → President** | `src/services/registration.js`. `PENDING` → Secretary approves (`POST /api/admin/members/:id/recommend`, permission `members.recommend`) → `AWAITING_PAYMENT` → the member uploads the receipt (`POST /api/registration/:token/payment`) → `PAYMENT_SUBMITTED` → Treasurer confirms (`POST /api/admin/subscriptions/payments/:id/verify`, `members.verifyPayment`) → `PAYMENT_VERIFIED` → President (`…/members/:id/approve`, `members.approve`) → `APPROVED`. A payment the Treasurer rejects goes back to `AWAITING_PAYMENT`. The Secretary (until the payment) and the President (at the end) can reject the registration: `REJECTED`. Each step works only from the status before it, so it can't be skipped or done twice. The fee is fixed when the Secretary approves (`User.registrationFee`), so a later price change doesn't affect it. The Secretary can't approve until the UPI ID is set in Site Settings. Members can't sign in until `APPROVED`. |
| **Registration emails** | `src/services/registrationEmails.js`: to the Bar office when someone registers (address: Admin → Site Settings → New registrations, setting `alerts`; empty = `MAIL_FROM_ADDRESS`), and to the member: welcome, how to pay (with the QR code), receipt received, payment rejected (with the reason), payment verified, membership confirmed, registration rejected. They need `MAIL_*` and `SITE_URL` (used in the links). Each one is written to the activity log as sent or not sent; Admin → Members can send it again. The link in them (`/registration/<id>-<signature>`) is signed with `JWT_SECRET`, so changing the secret makes links already sent stop working: send the email again. |
| **Roles** | Tables `RoleDefinition`, `Permission`, `RolePermission`, filled by `npm run db:seed:roles` from the defaults in `src/config/permissions.js`. The API loads them at start-up and again every minute, so a change in the database applies without a restart; if the tables are empty it uses the defaults. The President always has every permission and Advocates never get admin permissions, whatever the tables say. **Changing them:** the President ticks what the Secretary, Treasurer and Office staff may do in Admin → Admin Users → What each role can do → Edit permissions (`PUT /api/admin/roles/permissions`, President only); it applies at once and is written to the activity log. "Admin users and roles" (`users.manage`) can't be given away there, because it lets a role change anyone's access. `npm run db:seed:roles -- --reset` puts every role back to the defaults. A new permission needs code (`PERMISSIONS` and `PERMISSION_INFO`) and then `db:seed:roles`. Defaults: President = everything. Secretary: approve new registrations (step 1), judges' leave, resolutions, WhatsApp, view accounts, activity log. Treasurer: verify new members' payments (step 2), manage accounts, Excel upload, e-tickets, subscriptions. Office staff: notices, holidays, forms, content, cash entries, ticket sales. |
| **Advocate e-Diary** | `/api/diary/*`. Each advocate sees only their own cases. Columns Pr. Date · Court · Case Title · Case Status · Next Date. "Update next date" records the hearing in the case history and moves the dates on. |
| **Subscription (monthly / yearly) + UPI QR** | `/api/payments/*`. Razorpay checkout when keys are set. Otherwise a UPI QR link → the member submits the UTR, with the payment receipt if they like → the Treasurer/office verifies it. The office can also record cash/cheque payments. Yearly = Indian financial year (April–March). Three fee categories, each with its own plans: Provisional period (first two years from “member since”), Existing members (after that) and After retirement (ticked on the member’s record); a member sees and pays only their own. |
| **Renewing an expired membership without signing in** | `src/services/renewal.js`, used by the Online Payment page. `POST /api/renewals/search` (enrolment no., Bar member ID or mobile; exact match, reCAPTCHA) → the member (mobile and email masked), previous subscriptions, the plans of their fee category, the months that are due at the monthly fee (the last 3, and all of them when there are more; up to the current month), and a token valid for 3 hours. `POST /api/renewals/:token/payment` → a `SUBMITTED` payment with `forRenewal = true` and the private receipt. The Treasurer decides it (`POST /api/admin/subscriptions/payments/:id/verify`, `members.verifyPayment`): confirmed → `PAID`, with the period counted from that day (months that were due keep their own period); rejected (reason required) → `FAILED`, and the member can send it again. Only for approved members whose paid period is over or who never paid: new registrations, suspended, life and still valid memberships are refused. Bank transfer is offered once the account is filled in under Site Settings. |
| **Notifications (website + WhatsApp Channel + email)** | `POST /api/notices` with `viaChannel: true` and / or `viaEmail: true` (email: and an audience — all / regular / provisional / dues-pending / office). WhatsApp Channel (`src/services/channel.js`): nothing is sent, as WhatsApp has no way for a website to post on a channel; the notice waits until the office has pasted it there and marks it with `POST /api/notices/:id/channel` `{ status: POSTED \| WAITING \| NONE }`. The channel's link is the `channel` setting. Email (`src/services/noticeEmail.js`): the full notice, one email to each member with an email address, over the `MAIL_*` account in the background; refused while `MAIL_HOST` is empty. Both need `whatsapp.send` (Secretary, President), and each email send is a `WhatsAppBroadcast` row with its `channel` and the sent / failed counts. Sending to each member through Meta's paid WhatsApp Cloud API (`viaWhatsApp`, `src/services/whatsapp.js`) is not used: the admin screens only show it when the `WHATSAPP_*` keys are set. |
| **Send to WhatsApp (members, WhatsApp groups or mobile numbers)** | `/api/admin/whatsapp/*`, permission `whatsapp.send`. The office's own number is linked by QR code (`POST /connect`, `GET /connection`) and messages go out one by one (`POST /sends`, with an optional PDF or photo; `/sends/:id/stop` and `/resume`). `GET /groups` lists the number's WhatsApp groups. Uses `whatsapp-web.js`, which is **not an official WhatsApp product: WhatsApp may block the number**. It drives WhatsApp Web in a hidden Chrome, in its own process (`src/workers/whatsappWeb.js`, started and stopped by `src/services/whatsappWeb.js`), so a crash there doesn't affect the API. Tables `WhatsAppSend` and `WhatsAppSendRecipient`. Incoming messages are not read or saved. |
| **Resolutions, notices, news & events, holidays** | `/api/notices` (tag `Resolution` = Secretary/President only), `/api/events`, `/api/holidays`, `/api/lok-adalat` |
| **Accounts + Excel upload + filters** | `/api/admin/accounts`. Upload Income or Expenditure `.xlsx`/`.csv` (with a preview first), filter by type/head/date/financial year, export to Excel, undo an upload. Column names are matched loosely ("Amount (Rs)", "Narration", "Voucher No" all work). The balance is also split into bank and cash in hand by each entry’s mode (`src/lib/ledger.js`). An entry paid both ways (“UPI/Cash”) has a cash part (`cashAmount`, also an optional “Cash part” column in the sheet) and the rest is bank; until it is given, or while an entry has no mode, the amount is shown as “not split”. Members see the entries in their e-Diary, view only: `/api/accounts`, with the same filters and no way to change or export. |
| **Important forms (PDF)** | `/api/forms` — upload/replace/delete PDFs; categories from `/api/form-categories` |
| **Legal Resources links** | `/api/legal-links` — the public list; add, edit, hide (`active`), delete, and `PUT /api/legal-links/order` to reorder a section (Admin → Legal Links, permission `content.edit`) |
| **Judicial officers + judges' leave** | `/api/judges`, `/api/judges/leaves` (Secretary); stations from `/api/judges/stations`, groups from `/api/judges/groups` |
| **Activity log** | `logActivity()` is called by every admin action and every sign-in. `GET /api/admin/activity` filters by type/user/date. |
| **E-Tickets** | `/api/admin/etickets`: ticket types and prices, daily sales entry, totals today / this month / all time |
| **Super Admin dashboard** | `GET /api/admin/dashboard`. Each block appears only if the role may see it. |
| **Bulk member import** | `POST /api/admin/members/import` (President): load the existing register from Excel. `?dryRun=1` checks the sheet first. |

## API overview

All JSON, under `/api`. Errors look like `{ "error": "message", "details": [{ "field", "message" }] }`.
Field names match the frontend's sample data (`enrolment`, `caseNo`, `prDate`, `no`, `sentVia`…), so each screen can swap its sample import for a `fetch` call.

| Area | Endpoints |
|---|---|
| Auth | `POST /auth/login` `{identifier, password}` · `POST /auth/logout` · `GET /auth/me` · `POST /auth/register` (multipart + `document`, `photo` (optional)) · `POST /auth/change-password` |
| Registration (private link, no sign-in) | `GET /registration/:token` · `POST /registration/:token/payment` (multipart: `slip`, optional `utr`) |
| Renewal of an expired membership (no sign-in) | `POST /renewals/search` `{q, recaptchaToken}` · `POST /renewals/:token/payment` (multipart: `planId`, `months` (default 1), `method: UPI\|BANK_TRANSFER`, `reference`, `slip`) |
| My profile | `GET/PATCH /me` · `POST /me/photo` |
| e-Directory | `GET /directory?q&area&letter&blood&sort&page` · `GET /directory/filters` · `GET /directory/:id` |
| e-Diary | `GET /diary/overview` · `GET/POST /diary/cases` · `GET/PATCH/DELETE /diary/cases/:id` · `POST /diary/cases/:id/next-date` · `GET /diary/calendar?month=2026-12` · `GET /diary/courts` |
| Payments | `GET /payments/plans` · `GET /payments/mine` · `POST /payments/order` `{planId, method: upi\|razorpay}` · `POST /payments/:id/utr` `{utr}`, or multipart: `utr`, optional `slip` · `POST /payments/verify` · `POST /payments/webhook` (Razorpay) |
| Accounts (members, view only) | `GET /accounts?fy&kind&head&mode&from&to&q&page` · `GET /accounts/summary?fy` · `GET /accounts/heads` |
| Notices | `GET /notices?tag&q&year` · `GET /notices/:id` · `GET /notices/audiences` · `POST/PATCH/DELETE /notices` · `POST /notices/:id/channel` · `POST /notices/:id/email` · `POST /notices/:id/whatsapp` |
| Website | `/events`, `/gallery` (+ `/gallery/:id/photos`), `/holidays`, `/lok-adalat`, `/forms`, `/form-categories`, `/legal-links` (+ `/legal-links/order`), `/judges`, `/judges/groups`, `/judges/stations`, `/judges/leaves`, `GET /content`, `PUT /content/:key`, `POST /content-images`, `GET /settings/public`, `POST /contact` |
| Admin | `GET /admin/dashboard` · `/admin/members` (+ `recommend`, `approve`, `reject`, `resend-email`, `status`, `reset-password`, `photo`, `document`, `import`) · `/admin/subscriptions` (`summary`, `payments`, `dues`, `record`, `payments/:id/verify`, `payments/:id/slip`, `plans/:id`) · `/admin/accounts` (`summary`, `heads`, `template`, `import`, `imports`, `export`) · `/admin/etickets` (`types`, `summary`, `sales`) · `/admin/activity` · `/admin/users` · `PUT /admin/roles/permissions` · `/admin/settings/:key` · `GET /contact` |

## Production

1. **Server:** one small VPS (Mumbai region) with Node 22 and PostgreSQL 14+, or a managed Postgres.
2. Set `NODE_ENV=production`, a strong `JWT_SECRET`, `TRUST_PROXY=true`, `SITE_URL=https://dbasasnagar.com`, the `RECAPTCHA_V3_SECRET` (with `VITE_RECAPTCHA_V3_SITE_KEY` in the frontend: both or neither), the `MAIL_*` email settings (used for the registration emails, and to send sign-in details to a member added in Admin → Members → Add member; without them new members don't get their payment instructions) and (when ready) the Razorpay and WhatsApp keys.
3. `npm ci && npm run db:deploy && npm run db:seed:admin && npm start`. Keep it running with PM2 or systemd. `db:seed:admin` fills the roles & permissions, practice areas and subscription plans tables and creates the first login (the President); check the plan amounts in the admin panel (Subscriptions). Run `npm run db:seed:roles` again after a deploy that adds permissions.
4. **Same domain for site and API (recommended):** Nginx serves the frontend build (`frontend/dist`), proxies `/api` and `/uploads` to port 8000 (with `client_max_body_size 20m;`, as Nginx refuses uploads over 1 MB otherwise), and adds SSL (Let's Encrypt). If the frontend stays on Vercel, add a rewrite there from `/api/*` and `/uploads/*` to the API server, so the session cookie remains first-party.
5. **Back up** the database (`pg_dump` nightly) and the `uploads/` folder.
6. **Razorpay:** add a webhook to `https://dbasasnagar.com/api/payments/webhook` for `payment.captured` and `order.paid`, using `RAZORPAY_WEBHOOK_SECRET`.
7. **WhatsApp Channel:** save the channel's link in Admin → Site Settings. Only if the paid WhatsApp Cloud API is ever used instead: set the `WHATSAPP_*` keys and create the `dba_notice` template in Meta Business Manager. The body uses `{{1}}` (title) and `{{2}}` (link), for example: "District Bar Association, SAS Nagar: {{1}}. Read: {{2}}".
8. **Send to WhatsApp (optional):** install Google Chrome on the server (`google-chrome-stable`, or Chromium; allow 600 MB or more of free memory while it is connected) and run one API process, not a PM2 cluster. The link to the phone is kept in `uploads/private/whatsapp-web`: whoever has that folder can use the office's WhatsApp, so keep backups of it private. `whatsapp-web.js` is an optional package: if it can't be installed, only this page stops working. WhatsApp changes its site from time to time; if connecting stops working, update the package.
9. Don't run `db:seed` on production. To load the real member register, use the Excel import or `POST /api/admin/members`.

## Not done yet

- No password reset by OTP/email yet. The office resets a password and tells the member (`POST /api/admin/members/:id/reset-password`).
- WhatsApp and email sending runs inside the API process: a restart stops a broadcast that is still going out. For thousands of messages a day, move it to a job queue. Mail accounts also have a daily limit (Gmail: about 500 emails).
