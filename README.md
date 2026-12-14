# District Bar Association, SAS Nagar (Mohali) — website & Advocate e-Diary

Website for **dbasasnagar.com**: the Association's public website, a private **Advocate e-Diary** for every member, and an **admin panel** for the Bar office.

This repository contains both the **frontend** (`frontend/`, React + Vite) and the **backend** (`backend/`, Node.js + PostgreSQL API — see [backend/README.md](backend/README.md)). Every screen loads and saves through the API: real sign-in with roles, member registration with approval by the Secretary, Treasurer and President, e-Diary, payments (UPI QR + UTR verification; Razorpay when keys are set), notices with WhatsApp broadcasts (recorded as a dry run until WhatsApp API keys are set), accounts with Excel upload, e-tickets and the activity log.

Run both: `cd backend && npm run dev` (API on :8000) and `cd frontend && npm run dev` (site on :5173). Add `-- --host` to the frontend command to open it from other devices on the same network.

## Run it

```bash
cd frontend
npm install
npm run dev        # http://localhost:5173
npm run build      # production files in frontend/dist
npm run preview    # serve the production build on http://localhost:4173
```

**Tour for the client demo**
1. Open `/` — the Association's homepage (President, about, office bearers, notices, links, map).
2. Open `/sitemap` — every page in three columns (public, e-Diary, admin) plus common user journeys. Every box is a link.
3. Go to `/login` and sign in as the advocate **P/1337/2015** → the e-Diary.
4. Sign in as **president**, **secretary**, **treasurer** or **office** → the admin panel; each role sees only its own menu.

Demo password for every account: `Demo@1234` (created by `npm run db:seed` in `backend/`).

## Pages (49 routes)

| Area | Pages |
|---|---|
| **Home** | `/` — news strip, hero photo; main column (about, President's message, office bearers) with a right column of 4 boxes (Notice board, Latest news & events, Coming court holidays, e-Diary login); then gallery, and contact + Google Map with a “Quick links for advocates” box (High Court, District Court, eCourts, Supreme Court, Indian Kanoon, Bar Council, court fee, DBA Chandigarh) |
| **About Us** | `/about` (with timeline), `/presidents-message`, `/office-bearers`, `/executive-committee`, `/past-office-bearers`, `/rules`, `/facilities` |
| **Members** | `/directory` (156 sample members, search, practice area, A–Z, blood group, cards/list, pages), `/directory/:id` |
| **Notices** | `/notices` (numbered DBA/SAS/2026/0xx, search, PDF), `/notices/:id` (printable letterhead), `/events`, `/events/:id` |
| **Courts & legal** | `/resources` (Indian Kanoon search, SCI, court fee, grouped quick links), `/judges`, `/lok-adalat` (NALSA 2026 schedule) |
| **Other** | `/calendar`, `/forms`, `/gallery` (albums), `/gallery/:id` (lightbox), `/contact` (map + form + reCAPTCHA), `/help`, `/policies` (disclaimer, privacy, photo credits), `/sitemap`, `/login`, `/register` |
| **Advocate e-Diary** | `/diary`, `/diary/cases` (Pr. Date · Court · Case Title · Case Status · Next Date), `/diary/cases/:id`, `/diary/calendar`, `/diary/payments`, `/diary/profile`, `/diary/accounts` (the Association’s income and expenses, view only) |
| **Admin** | `/admin` (dashboard + quick actions), `/admin/reports`, `/admin/members`, `/admin/members/:id`, `/admin/announcements` (notices on the website, by email and for the WhatsApp Channel, with a phone preview), `/admin/subscriptions`, `/admin/whatsapp` (Send to WhatsApp: members, WhatsApp groups or mobile numbers, from the office’s own number), `/admin/content` (office bearers, President, news strip, about, executive, and the courts offered in the e-Diary case form), `/admin/events`, `/admin/gallery`, `/admin/courts` (judges, Lok Adalat), `/admin/holidays`, `/admin/forms`, `/admin/accounts` (filters + Excel upload), `/admin/users` (roles), `/admin/settings` |

## Stack and why

| Part | Choice | Reason |
|---|---|---|
| UI | React 19 + Vite | What the client asked for; fast builds; widely known, so easy to hand over |
| Routing | react-router | Plain URL-per-page structure (`src/App.jsx`). e-Diary and admin load on demand. |
| Styling | Plain CSS with design tokens | No framework lock-in. Colours and fonts live in `src/styles/tokens.css` |
| Icons | lucide-react | Consistent line icons |
| Fonts | Source Serif 4, IBM Plex Sans/Mono, Noto Sans Gurmukhi (self-hosted) | No third-party font calls; Punjabi supported |
| Backend | Node.js 22 + Express 5, PostgreSQL with Prisma (`backend/`) | One language across the stack; Vite proxies `/api` and `/uploads` → `VITE_API_URL` in `frontend/.env` (default `http://localhost:8000`) |

## Folder map

```
frontend/
  src/
    config/site.js          ← address, phone, email, map, links, link groups, reCAPTCHA key
    data/association.js     ← about, President, office bearers, committee, past bearers, events,
                              gallery albums, judges, Lok Adalat dates, facilities, rules, photo credits
    data/members.js         ← sample e-Directory (156 advocates)
    data/cases.js, misc.js, holidays.js  ← e-Diary cases, notices, forms, payments, accounts, holidays
    lib/store.js            ← in-memory case store; swap for /api/diary/cases
    components/             ← layouts, Brand (logo), AdvocateAvatar, PersonCard, reCAPTCHA, modal/drawer, toasts
    pages/public|advocate|admin/
    styles/                 ← tokens, base, components, layout, pages, pages2
  public/logo.svg, logo-mark.svg, favicon.svg   ← seal (regenerate: node scripts/make-logo.mjs)
  public/images/            ← optimised .webp photos (regenerate: node scripts/optimize-images.mjs)
  image-sources/            ← original photos
  public/forms/             ← placeholder PDF (regenerate: node scripts/make-sample-pdf.mjs)
```

## Logo

`public/logo.svg` is an original circular seal: navy ring with “DISTRICT BAR ASSOCIATION” and “S.A.S. NAGAR (MOHALI)”, gold rules and stars, and the white **advocate bands** with a laurel on a red-sandstone field (the colour of the Sector 76 courts complex). `logo-mark.svg` is the simplified version used as the favicon and at small sizes. Edit colours or wording in `scripts/make-logo.mjs` and run it again. If the Association already has an official seal, replace both files.

## Easy navigation (for members who rarely use websites)

- Full-width menu bar in plain words; menus open on click, each item has a one-line description; external links are marked ↗.
- About Us pages share a tab bar so people can move between them without the menu.
- Homepage right column: Notice board, Latest news & events, Coming court holidays, e-Diary login.
- **Text size** buttons (A− A A+ A++) on every page; the choice is remembered.
- On phones: a labelled **Menu** button (grouped by section) and a fixed bottom bar (Home, e-Diary, Directory, Notices, Menu); directory filters fold behind a “Show filters” button.
- Members' area uses everyday words: Home, My Cases, My Calendar, Update next date, Subscription, My Profile, Help.
- Admin sidebar labels match page titles (e.g. “Send Notice”, “Income & Expenses”).
- A **Help** page with numbered steps for every common task.

## Client brief features (meeting notes)

- **Install as an app** — `public/manifest.webmanifest`, `public/sw.js`, icons in `public/icons/`. Chrome/Edge/Android show an “Install app” button in the header and menu; iPhone users use Share → Add to Home Screen (Help page).
- **Push notifications** (Firebase Cloud Messaging; off until its keys are in `frontend/.env` and `backend/.env`, see both `.env.example` files) — turned on by each person for each phone or computer (Home page, My Profile, My Account). New notices, news and events go to every approved member, once, when they are first on the website; office bearers are also told about the steps of new registrations. Needs HTTPS (or localhost); on an iPhone, the installed app. Server side: `backend/README.md`.
- **Member since → Provisional / Regular** — registration asks “Member of DBA since”. Members are *Provisional* for 2 years, then *Regular* (`membershipType()` in `src/data/admin.js`). Shown only in the admin panel and the member's own e-Diary profile, never on public pages.
- **Registration and approval** — the member registers and chooses a plan → the Secretary approves → the member pays by UPI QR code and uploads the receipt → the Treasurer verifies the payment → the President (Super admin) gives final approval. The member has a reference number (`REF/0001`) until then; the Bar member ID (`BAM/0001`) is given with the final approval. The President, the Secretary and the Bar office are emailed about each new registration (office address: Admin → Site Settings → New registrations). The member gets an email at every step, follows it on a private page (`/registration/…`), and can sign in only after the final approval. Officers work from `/admin/members`; the buttons of each step are also on the member’s own page.
- **Roles** — President (Super admin), Secretary (approvals, judges' leave, resolutions, view accounts), Treasurer (verifies new members’ payments, accounts, Excel upload, e-tickets), Office staff (`/admin/users`).
- **Judges on leave** — posted by the Secretary in `/admin/courts`, shown on `/judges`.
- **Resolutions** — a notice type (`/notices?tag=Resolution`) and a type in Send Notice.
- **Renewing an expired membership** (`/online-payment`, no sign-in) — an existing member searches with their enrolment number, Bar member ID or mobile number, sees their membership and previous subscriptions, selects the months to pay for (the months due and up to 12 months ahead), pays by UPI QR code or bank transfer, and sends the reference number with the receipt → the Treasurer confirms (the membership is renewed) or rejects it with a reason, in `/admin/subscriptions`. The member is emailed each time. The page is public, so the mobile number and email are partly hidden.
- **UPI QR code** on Subscription, when the membership has expired or dues are pending (sample UPI ID `site.upi` in `src/config/site.js`).
- **E-Tickets** (`/admin/etickets`) — ticket stock (total, given, sold, left) and tickets sold per day, month, amount. Only the President creates tickets. They choose which Treasurer gets them, and can take unsold ones back. Each Treasurer’s account has its own stock: a Treasurer sees and sells only their own, and office staff choose whose tickets were sold. Ticket types and prices are samples.
- **Activity log** (`/admin/activity`) — who did what, with date and time.

## SAMPLE content — replace before go-live

- **People**: the President (**Adv. Ranjodh Singh Sarao**, with his photo), Vice President (**Adv. Punia**) and Secretary (**Adv. Harpreet Singh**) are real. All other office bearers, executive members, past office bearers and the 156 directory members are **fictional sample names**. Team pages show a neutral “No photo” placeholder until real photos are added (`photo` field in `data/association.js`); directory members use generated illustrations (`components/AdvocateAvatar.jsx`).
- **Hon'ble Judges**: court names and rooms are typical for the complex; Presiding Officers show “Name to be updated”.
- **Rules & bye-laws**, facilities text, events, notices, accounts and payments are sample text.
- **Event photos** are freely licensed stand-ins from Wikimedia Commons (credits on `/policies#credits`). The courts-complex and High Court photos are real.
- **Contact details**: the email (dba.sasnagar@gmail.com) is the Association's; the phone, WhatsApp, UPI ID and exact office address are placeholders. The President sets the real ones in **Admin → Site Settings** (address, phone, WhatsApp, email and office hours appear across the website; a field left empty is hidden). `src/config/site.js` only holds the built-in defaults for fields never saved there.
- **Figures**: “650+ members”, “20+ courts”, subscription amounts (new members ₹4,200 once, when joining; existing members ₹100/month, after retirement ₹11,000/year) are to be confirmed by the association.
- **Holidays** are indicative; National Lok Adalat dates follow NALSA's 2026 schedule (14 Mar, 9 May, 12 Sep, 12 Dec).
- **reCAPTCHA v3** (no tick box) protects sign-in, registration, the contact form and the renewal search. It is **off until both keys are set**: register the domain at google.com/recaptcha/admin (type “Score based (v3)”; v2 keys don't work), put the site key in `frontend/.env` as `VITE_RECAPTCHA_V3_SITE_KEY` and the secret key in `backend/.env` as `RECAPTCHA_V3_SECRET`, then rebuild the frontend and restart the API.
- **Forms / notice PDFs** all point to one placeholder PDF.
- **Payment gateway** is not chosen yet; the screens work with any of them.
- **WhatsApp Channel**: create the channel in WhatsApp, then save its link in **Admin → Site Settings** for the “Follow our channel” button. The option to post a notice on the channel is hidden in Send Notice (since 14 Dec 2026); a notice marked for the channel before still shows the copy-and-paste steps when opened. No paid WhatsApp API is used.

## Photo credits

| Photo | By | Licence |
|---|---|---|
| Judicial Courts Complex, Mohali | Biswarup Ganguly | CC BY 3.0 |
| Punjab & Haryana High Court | Eduardo Guiot | CC BY 2.0 |
| Lok Adalat; Law Day (sample) | Hpsatapathy | CC BY-SA 3.0 |
| National flag (sample) | Deepakcool.mnnit | CC BY-SA 3.0 |
| Blood donation camp (sample) | PriyankaBerry18; Chigurupati Vimala | CC BY-SA 4.0; CC BY 4.0 |
| Tree plantation (sample, cropped) | Indian Navy | GODL-India |
| Lohri (sample) | Satish Krishnamurthy; Amritpal Singh | CC BY 2.0 |
| President's photograph | Supplied by the Association | — |

All Wikimedia Commons images. Credits also appear on `/policies#credits`, as the licences require.
