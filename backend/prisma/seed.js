// Demo data — the SAMPLE records from the original design (prisma/seed-data/),
// loaded into the database for the demo. Their dates are fixed, the same as the design
// site (written for 3 December 2026 — SAMPLE_DAY in seed-data/dates.js).
//   npm run db:seed        (replaces all data with the demo — development only)
// Kept, so the seed can run after `npm run db:seed:admin`:
//   - President logins that are not members (the super admin), with their own password
//   - the roles & permissions tables, including grants changed in the database
//   - the practice areas table
//   - the subscription plans table (amounts changed in the admin panel stay)
//   - the legal links table (the Legal Resources page links, as edited in Admin → Legal Links)
// Logins (password: SEED_PASSWORD, default Demo@1234):
//   president / secretary / treasurer / office      → admin panel (a kept super admin replaces "president")
//   P/1337/2015 (Harleen Kaur Gill Adv)             → Advocate e-Diary
import bcrypt from 'bcryptjs';
import { config } from '../src/config/env.js';
import { prisma } from '../src/lib/prisma.js';
import { feeCategory, normaliseMobile, plainName } from '../src/lib/members.js';
import { DEFAULT_PLANS } from '../src/config/plans.js';
import { financialYear, toDate } from '../src/lib/dates.js';
import { syncRolesAndPermissions } from '../src/services/permissions.js';
import { syncPracticeAreas } from '../src/services/practiceAreas.js';
import { syncPlans } from '../src/services/plans.js';
import { syncCourts } from '../src/services/courts.js';
import { syncFormCategories } from '../src/services/formCategories.js';
import { syncCourtStations } from '../src/services/courtStations.js';
import { syncCourtGroups } from '../src/services/courtGroups.js';
import { fillLegalLinks } from '../src/services/legalLinks.js';

// SAMPLE data (copied from the original frontend design files).
import * as association from './seed-data/association.js';
import { DEFAULT_POLICIES } from '../src/config/policies.js';
import * as adminData from './seed-data/admin.js';
import { SAMPLE_DAY } from './seed-data/dates.js';
import { cases } from './seed-data/cases.js';
import { holidays } from './seed-data/holidays.js';
import { judicialOfficers, officersSource, officersUpdated, stationOf } from './seed-data/judicialOfficers.js';
import { members } from './seed-data/members.js';
import { forms, ledger, myPayments, notices } from './seed-data/misc.js';

// Same SAMPLE contact/UPI values as frontend/src/config/site.js (which needs Vite to load).
const site = {
  upi: { id: 'dbasasnagar@sbi', name: 'District Bar Association SAS Nagar' },
  phone: '+91 172 000 0000',
  whatsapp: '+91 90000 00000',
  email: 'dba.sasnagar@gmail.com',
};

if (config.isProd && process.env.SEED_FORCE !== 'true') {
  console.error('Refusing to seed a production database (it replaces all data with the demo). Set SEED_FORCE=true if you really mean it.');
  process.exit(1);
}

const PASSWORD = process.env.SEED_PASSWORD || 'Demo@1234';
const d = (s) => (s ? toDate(s) : null);
// A date and time in India, 'YYYY-MM-DD HH:MM'. Sample times are fixed, like the dates
// (seed-data/dates.js): nothing is stamped with the time the seed is run.
const ist = (s) => (s ? new Date(`${s.replace(' ', 'T')}:00+05:30`) : null);

// What survives a re-seed (see the top of this file). Everything else is demo data.
const KEEP_TABLES = ['_prisma_migrations', 'User', 'RoleDefinition', 'Permission', 'RolePermission', 'PracticeArea', 'SubscriptionPlan', 'Court', 'FormCategory', 'CourtStation', 'CourtGroup', 'LegalLink'];
const KEEP_USERS = { role: 'PRESIDENT', enrolmentNo: null }; // super admin logins (not members)

/** Empty every table except KEEP_TABLES, and remove every user except KEEP_USERS. Returns the kept users. */
async function wipe() {
  const tables = (await prisma.$queryRaw`SELECT tablename FROM pg_tables WHERE schemaname = 'public'`)
    .map((t) => t.tablename)
    .filter((t) => !KEEP_TABLES.includes(t));
  await prisma.$transaction([
    prisma.$executeRawUnsafe(`TRUNCATE ${tables.map((t) => `"${t}"`).join(', ')} RESTART IDENTITY CASCADE`),
    prisma.user.updateMany({ where: KEEP_USERS, data: { recommendedById: null, approvedById: null } }), // may point at users about to go
    prisma.user.deleteMany({ where: { NOT: KEEP_USERS } }),
  ]);
  return prisma.user.findMany({ where: KEEP_USERS, orderBy: { createdAt: 'asc' } });
}

async function main() {
  console.log('Removing the old data…');
  const kept = await wipe();
  console.log(kept.length ? `Kept super admin login: ${kept.map((u) => `${u.name} (${u.username ?? u.email ?? u.mobile})`).join(', ')}` : 'No super admin login to keep — creating the demo "president".');
  // Roles & permissions: adds any that are missing; grants already in the database are kept.
  await syncRolesAndPermissions(prisma);
  await syncPracticeAreas(prisma); // the demo members use these areas
  await syncPlans(prisma); // the demo payments use the "monthly" and "yearly" plans
  await syncCourts(prisma); // the demo cases use these courts
  await syncFormCategories(prisma); // the demo forms use these categories
  await syncCourtStations(prisma); // the demo judicial officers use these stations
  await syncCourtGroups(prisma); // … and these groups
  await fillLegalLinks(prisma); // the Legal Resources page links (only if the table is still empty)
  const hash = await bcrypt.hash(PASSWORD, 10);

  // ── Settings & plans ──
  await prisma.setting.createMany({
    data: [
      { key: 'payment', value: { upiId: site.upi.id, payeeName: site.upi.name } },
      { key: 'office', value: { address: 'Bar Room, Judicial Courts Complex, Sector 76, SAS Nagar (Mohali)', phone: site.phone, whatsapp: site.whatsapp, email: site.email } },
      { key: 'judgesSource', value: { url: officersSource, updated: officersUpdated } },
    ],
  });

  // ── Bar office logins ──
  const ob = association.officeBearers;
  const staff = [
    { username: 'president', name: plainName(ob[0].name), role: 'PRESIDENT', photoUrl: ob[0].photo, lastLoginAt: ist('2026-12-03 09:42') },
    { username: 'secretary', name: plainName(ob[2].name), role: 'SECRETARY', photoUrl: ob[2].photo, lastLoginAt: ist('2026-12-03 10:15') },
    { username: 'treasurer', name: plainName(ob[4].name), role: 'TREASURER', photoUrl: ob[4].photo, lastLoginAt: ist('2026-12-02 17:05') },
    { username: 'office', name: 'Bar office clerk', role: 'OFFICE_STAFF', lastLoginAt: ist('2026-12-03 11:02') },
  ];
  const admins = {};
  if (kept.length) admins.PRESIDENT = kept.find((u) => u.username === 'president') ?? kept[0]; // instead of the demo "president"
  for (const s of staff) {
    if (admins[s.role]) continue;
    admins[s.role] = await prisma.user.create({
      data: { ...s, passwordHash: hash, status: 'APPROVED', showInDirectory: false, memberSince: d('2010-04-01'), createdAt: d('2010-04-01') },
    });
  }

  // ── e-Directory members ──
  console.log(`Members: ${members.length}`);
  const emails = new Set(kept.map((u) => u.email).filter(Boolean)); // a kept login's email/mobile is never reused
  const mobiles = new Set(kept.map((u) => u.mobile).filter(Boolean));
  const memberIds = {};
  // Bar member IDs (BAM/0001…) in the order members joined the DBA, as the migration numbers them.
  const barNo = new Map([...members].sort((a, b) => a.memberSinceDate.localeCompare(b.memberSinceDate) || a.enrolment.localeCompare(b.enrolment)).map((m, i) => [m.id, i + 1]));
  for (const m of members) {
    let email = m.email;
    if (emails.has(email)) email = email.replace('@', `.${m.id}@`);
    emails.add(email);
    const mobile = normaliseMobile(m.phone);
    const u = await prisma.user.create({
      data: {
        name: m.name,
        enrolmentNo: m.enrolment,
        barMemberNo: barNo.get(m.id),
        enrolmentYear: m.enrolledYear,
        mobile: mobiles.has(mobile) ? null : mobile,
        email,
        passwordHash: hash,
        role: 'ADVOCATE',
        status: 'APPROVED',
        memberSince: d(m.memberSinceDate),
        lifeMember: m.lifeMember,
        chamber: m.chamber.replace(/^Chamber\s*/, ''),
        practiceArea: m.area,
        focus: m.focus,
        address: m.address,
        residence: m.residence,
        bloodGroup: m.bloodGroup,
        languages: m.languages,
        photoUrl: m.photo,
        approvedById: admins.PRESIDENT.id,
        approvedAt: d(m.memberSinceDate),
        createdAt: d(m.memberSinceDate),
      },
    });
    memberIds[m.id] = { id: u.id, duesPending: m.status === 'Dues pending', category: feeCategory(u, SAMPLE_DAY) };
  }
  const demo = await prisma.user.findUnique({ where: { enrolmentNo: 'P/1337/2015' } });
  // The demo payments use each member's own fee category plan, at its default amount.
  const planOf = (category, period) => DEFAULT_PLANS.find((p) => p.category === category && p.period === period);

  // ── Approval queue (Secretary → payment → Treasurer → President) ──
  const newMemberPlan = planOf('PROVISIONAL', 'YEARLY'); // the plan they all chose when registering
  const verified = []; // with the President: their membership fee is paid (added to the payments below)
  for (const [i, p] of adminData.pendingMembers.entries()) {
    const atPresident = p.stage === 'president';
    const u = await prisma.user.create({
      data: {
        name: p.name,
        enrolmentNo: p.enrolment,
        registrationNo: i + 1, // the Bar member ID comes with the final approval
        enrolmentYear: Number(p.enrolment.split('/').pop()),
        memberSince: d(p.since),
        mobile: `+9190000${String(90000 + i).slice(-5)}`,
        email: `${p.name.toLowerCase().replace(/\s+/g, '.')}@example.in`,
        passwordHash: hash,
        status: atPresident ? 'PAYMENT_VERIFIED' : 'PENDING',
        registrationPlanId: newMemberPlan.id,
        registrationFee: atPresident ? newMemberPlan.amount : null,
        recommendedById: atPresident ? admins.SECRETARY.id : null,
        recommendedAt: atPresident ? ist(p.recommended) : null,
        practiceArea: 'Civil',
        createdAt: ist(p.submitted),
      },
    });
    if (atPresident) verified.push({ id: u.id, at: ist(p.recommended) });
  }

  // ── Subscriptions: most members paid for the year; some have dues ──
  const fy = financialYear(SAMPLE_DAY); // 2026–27
  let receipt = 1;
  const rcpt = () => `TXN-${SAMPLE_DAY.slice(2, 4)}-${String(receipt++).padStart(5, '0')}`;
  const paymentRows = [];
  for (const { id, duesPending, category } of Object.values(memberIds)) {
    if (duesPending || id === demo.id) continue;
    const plan = planOf(category, 'YEARLY');
    paymentRows.push({
      receiptNo: rcpt(), userId: id, planId: plan.id, amount: plan.amount, periodLabel: `Year ${fy.label}`,
      periodStart: d(fy.start), periodEnd: d(fy.end), method: receipt % 3 ? 'UPI' : 'CASH', status: 'PAID', paidAt: d(fy.start), createdAt: d(fy.start),
      recordedById: receipt % 3 ? null : admins.TREASURER.id,
    });
  }
  for (const v of verified) {
    paymentRows.push({
      receiptNo: rcpt(), userId: v.id, planId: newMemberPlan.id, amount: newMemberPlan.amount, periodLabel: `Year ${fy.label}`,
      periodStart: d(fy.start), periodEnd: d(fy.end), method: 'UPI', status: 'PAID', paidAt: v.at, createdAt: v.at,
      forRegistration: true, recordedById: admins.TREASURER.id,
    });
  }
  const METHOD = { UPI: 'UPI', Card: 'CARD', 'Cash (office)': 'CASH' };
  const demoMonthly = planOf(feeCategory(demo, SAMPLE_DAY), 'MONTHLY');
  for (const p of myPayments) {
    const [mon, yr] = p.period.split(' ');
    const mm = String(new Date(`${mon} 1, ${yr}`).getMonth() + 1).padStart(2, '0');
    const end = new Date(Date.UTC(Number(yr), Number(mm), 0)).toISOString().slice(0, 10);
    paymentRows.push({
      receiptNo: p.id, userId: demo.id, planId: demoMonthly.id, amount: demoMonthly.amount, periodLabel: p.period,
      periodStart: d(`${yr}-${mm}-01`), periodEnd: d(end), method: METHOD[p.method] ?? 'UPI', status: 'PAID', paidAt: d(p.date), createdAt: d(p.date),
    });
  }
  await prisma.payment.createMany({ data: paymentRows });

  // ── Demo advocate's case diary ──
  for (const c of cases) {
    await prisma.case.create({
      data: {
        userId: demo.id, caseNo: c.caseNo, caseType: c.type, title: c.title, client: c.client, court: c.court,
        prDate: d(c.prDate), nextDate: d(c.nextDate), stage: c.stage, status: c.status.toUpperCase(),
        hearings: { create: (c.history ?? []).map((h) => ({ date: d(h.date), purpose: h.purpose, proceedings: h.proceedings })) },
      },
    });
  }

  // ── Notices & resolutions ──
  for (const n of notices) {
    await prisma.notice.create({
      data: {
        id: n.id, number: n.no, date: d(n.date), tag: n.tag, title: n.title, body: n.body,
        onWebsite: n.sentVia.includes('Website'), viaWhatsApp: n.sentVia.includes('WhatsApp'), reach: n.reach,
        createdById: n.tag === 'Resolution' ? admins.SECRETARY.id : admins.OFFICE_STAFF.id,
      },
    });
  }

  // ── Events, gallery, holidays, Lok Adalat, forms ──
  await prisma.event.createMany({
    data: association.events.map((e) => ({ id: e.id, date: d(e.date), title: e.title, place: e.place, kind: e.kind, cover: e.cover, summary: e.summary, body: e.body ?? [] })),
  });
  for (const [i, a] of association.albums.entries()) {
    await prisma.galleryAlbum.create({
      data: {
        id: a.id, title: a.title, date: a.date || null, cover: a.cover, credit: a.credit, sortOrder: i,
        photos: { create: a.photos.map((p, j) => ({ src: p.src, title: p.title, sortOrder: j })) },
      },
    });
  }
  await prisma.holiday.createMany({ data: holidays.map((h) => ({ date: d(h.date), endDate: d(h.end), name: h.name, type: h.type })) });
  await prisma.lokAdalat.createMany({ data: association.lokAdalat.map((l) => ({ no: l.no, date: d(l.date) })) });
  const formCategoryIds = new Map((await prisma.formCategory.findMany({ select: { id: true, name: true } })).map((c) => [c.name, c.id]));
  await prisma.form.createMany({
    data: forms.map((f) => {
      const categoryId = formCategoryIds.get(f.category);
      if (!categoryId) throw new Error(`Sample form "${f.name}": category "${f.category}" is not in the FormCategory table (add it to src/config/formCategories.js).`);
      return { name: f.name, categoryId, fileUrl: '/forms/sample-form.pdf', sizeBytes: Number.parseInt(f.size, 10) * 1024, pages: f.pages };
    }),
  });

  // ── Judicial officers & leave ──
  const stationIds = Object.fromEntries((await prisma.courtStation.findMany({ select: { id: true, name: true } })).map((s) => [s.name, s.id]));
  const groupIds = Object.fromEntries((await prisma.courtGroup.findMany({ select: { id: true, name: true } })).map((x) => [x.name, x.id]));
  let order = 0;
  for (const g of judicialOfficers) {
    const station = stationOf(g.group);
    const stationId = stationIds[station];
    if (!stationId) throw new Error(`Judicial officers "${g.group}": station "${station}" is not in the CourtStation table (add it to src/config/courtStations.js).`);
    const groupId = groupIds[g.group];
    if (!g.group) throw new Error(`Judicial officers: a group has no name — check its GROUP key in prisma/seed-data/judicialOfficers.js (the keys are in src/config/courtGroups.js).`);
    if (!groupId) throw new Error(`Judicial officers: group "${g.group}" is not in the CourtGroup table (run npm run db:seed:court-groups, or add it to src/config/courtGroups.js).`);
    for (const o of g.officers) {
      await prisma.judicialOfficer.create({
        data: { id: o.id, name: o.name, designation: o.designation, room: o.room, location: o.location, photo: o.photo, groupId, stationId, sortOrder: order++ },
      });
    }
  }
  for (const l of adminData.judgeLeaves) {
    await prisma.judgeLeave.create({ data: { officerId: l.officer, from: d(l.from), to: d(l.to), note: l.note, postedById: admins.SECRETARY.id } });
  }

  // ── Page content ──
  const content = {
    about: association.about,
    presidentMessage: association.presidentMessage,
    officeBearers: association.officeBearers,
    executiveCommittee: association.executiveCommittee,
    pastOfficeBearers: association.pastOfficeBearers,
    ticker: association.ticker,
    facilities: association.facilities,
    rules: association.rules,
    photoCredits: association.photoCredits,
    policies: DEFAULT_POLICIES,
  };
  await prisma.contentBlock.createMany({ data: Object.entries(content).map(([key, data]) => ({ key, data })) });

  // ── Accounts ──
  const imports = {};
  const uploaded = { income: '2026-12-02 17:12', expense: '2026-12-02 17:20' }; // as in the activity log
  for (const kind of ['income', 'expense']) {
    const rows = ledger.filter((l) => l.kind === kind).length;
    if (!rows) continue; // no sample entries of this kind: no import record either
    imports[kind] = await prisma.ledgerImport.create({
      data: { kind, fileName: `${kind === 'income' ? 'income' : 'expenditure'}-${fy.start.slice(0, 4)}-${fy.end.slice(2, 4)}.xlsx`, rows, uploadedById: admins.TREASURER.id, createdAt: ist(uploaded[kind]) },
    });
  }
  await prisma.ledgerEntry.createMany({
    data: ledger.map((l) => ({ date: d(l.date), kind: l.kind, head: l.head, particulars: l.particulars, amount: l.amount, mode: l.mode, voucher: l.voucher, importId: imports[l.kind].id })),
  });

  // ── e-Tickets ──
  await prisma.ticketType.createMany({ data: adminData.ticketTypes.map((t) => ({ id: t.id, name: t.name, short: t.short, price: t.price })) });
  const sales = [];
  for (const day of adminData.ticketSales) {
    const recorded = ist(`${day.date} ${day.date === SAMPLE_DAY ? '11:05' : '17:30'}`); // the sample day's sale: as in the activity log
    for (const t of adminData.ticketTypes) {
      if (day[t.id] > 0) sales.push({ date: d(day.date), typeId: t.id, quantity: day[t.id], amount: day[t.id] * t.price, recordedById: admins.OFFICE_STAFF.id, createdAt: recorded });
    }
  }
  await prisma.ticketSale.createMany({ data: sales });

  // ── Activity log ──
  const byRole = { President: admins.PRESIDENT, Secretary: admins.SECRETARY, Treasurer: admins.TREASURER, 'Office staff': admins.OFFICE_STAFF };
  await prisma.activityLog.createMany({
    data: adminData.activityLog.map((a) => ({
      at: ist(a.at),
      userId: byRole[a.role]?.id ?? null,
      userName: byRole[a.role]?.name ?? plainName(a.user),
      role: a.role, module: a.type, action: a.action, detail: a.detail,
    })),
  });

  const keptPresident = kept.includes(admins.PRESIDENT);
  console.log(`Done. Password for every demo login: ${PASSWORD}`);
  console.log(`  Admin: ${admins.PRESIDENT.username ?? admins.PRESIDENT.email}${keptPresident ? ' (kept — its own password)' : ''} / secretary / treasurer / office`);
  console.log('  Advocate: P/1337/2015 (Harleen Kaur Gill Adv)');
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
