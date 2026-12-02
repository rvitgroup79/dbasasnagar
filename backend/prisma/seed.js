// Demo data — the SAMPLE records from the original design (prisma/seed-data/),
// loaded into the database for the demo.
//   npm run db:seed        (wipes and refills every table — development only)
// Logins (password: SEED_PASSWORD, default Demo@1234):
//   president / secretary / treasurer / office      → admin panel
//   P/1337/2015 (Adv. Harleen Kaur Gill)            → Advocate e-Diary
import bcrypt from 'bcryptjs';
import { config } from '../src/config/env.js';
import { prisma } from '../src/lib/prisma.js';
import { normaliseMobile } from '../src/lib/members.js';
import { financialYear, toDate, today } from '../src/lib/dates.js';

// SAMPLE data (copied from the original frontend design files).
import * as association from './seed-data/association.js';
import * as adminData from './seed-data/admin.js';
import { cases } from './seed-data/cases.js';
import { holidays } from './seed-data/holidays.js';
import { judicialOfficers, officersSource, officersUpdated, stationOf } from './seed-data/judicialOfficers.js';
import { members } from './seed-data/members.js';
import { forms, ledger, myPayments, notices, plans } from './seed-data/misc.js';

// Same SAMPLE contact/UPI values as frontend/src/config/site.js (which needs Vite to load).
const site = {
  upi: { id: 'dbasasnagar@sbi', name: 'District Bar Association SAS Nagar' },
  phone: '+91 172 000 0000',
  whatsapp: '+91 90000 00000',
  email: 'dba.sasnagar@gmail.com',
};

if (config.isProd && process.env.SEED_FORCE !== 'true') {
  console.error('Refusing to seed a production database (it wipes every table). Set SEED_FORCE=true if you really mean it.');
  process.exit(1);
}

const PASSWORD = process.env.SEED_PASSWORD || 'Demo@1234';
const d = (s) => (s ? toDate(s) : null);
const stripAdv = (n) => n.replace(/^Adv\.\s*/, '');

async function wipe() {
  const tables = await prisma.$queryRaw`SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  await prisma.$executeRawUnsafe(`TRUNCATE ${tables.map((t) => `"${t.tablename}"`).join(', ')} RESTART IDENTITY CASCADE`);
}

async function main() {
  console.log('Wiping tables…');
  await wipe();
  const hash = await bcrypt.hash(PASSWORD, 10);

  // ── Settings & plans ──
  await prisma.setting.createMany({
    data: [
      { key: 'payment', value: { upiId: site.upi.id, payeeName: site.upi.name } },
      { key: 'office', value: { address: 'Bar Room, Judicial Courts Complex, Sector 76, SAS Nagar (Mohali)', phone: site.phone, whatsapp: site.whatsapp, email: site.email } },
      { key: 'judgesSource', value: { url: officersSource, updated: officersUpdated } },
    ],
  });
  await prisma.subscriptionPlan.createMany({
    data: plans.map((p) => ({ id: p.id, name: p.name, amount: p.amount, period: p.period === 'month' ? 'MONTHLY' : 'YEARLY', note: p.note, featured: Boolean(p.featured) })),
  });

  // ── Bar office logins ──
  const ob = association.officeBearers;
  const staff = [
    { username: 'president', name: stripAdv(ob[0].name), role: 'PRESIDENT', photoUrl: ob[0].photo },
    { username: 'secretary', name: stripAdv(ob[2].name), role: 'SECRETARY' },
    { username: 'treasurer', name: stripAdv(ob[4].name), role: 'TREASURER' },
    { username: 'office', name: 'Bar office clerk', role: 'OFFICE_STAFF' },
  ];
  const admins = {};
  for (const s of staff) {
    admins[s.role] = await prisma.user.create({
      data: { ...s, passwordHash: hash, status: 'APPROVED', showInDirectory: false, memberSince: d('2010-04-01'), lastLoginAt: new Date() },
    });
  }

  // ── e-Directory members ──
  console.log(`Members: ${members.length}`);
  const emails = new Set();
  const memberIds = {};
  for (const m of members) {
    let email = m.email;
    if (emails.has(email)) email = email.replace('@', `.${m.id}@`);
    emails.add(email);
    const u = await prisma.user.create({
      data: {
        name: m.name,
        enrolmentNo: m.enrolment,
        enrolmentYear: m.enrolledYear,
        mobile: normaliseMobile(m.phone),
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
        approvedById: admins.PRESIDENT.id,
        approvedAt: d(m.memberSinceDate),
      },
    });
    memberIds[m.id] = { id: u.id, duesPending: m.status === 'Dues pending' };
  }
  const demo = await prisma.user.findUnique({ where: { enrolmentNo: 'P/1337/2015' } });

  // ── Approval queue (Secretary → President) ──
  for (const [i, p] of adminData.pendingMembers.entries()) {
    await prisma.user.create({
      data: {
        name: p.name,
        enrolmentNo: p.enrolment,
        enrolmentYear: Number(p.enrolment.split('/').pop()),
        memberSince: d(p.since),
        mobile: `+9190000${String(90000 + i).slice(-5)}`,
        email: `${p.name.toLowerCase().replace(/\s+/g, '.')}@example.in`,
        passwordHash: hash,
        status: p.stage === 'president' ? 'RECOMMENDED' : 'PENDING',
        recommendedById: p.stage === 'president' ? admins.SECRETARY.id : null,
        recommendedAt: p.stage === 'president' ? new Date() : null,
        practiceArea: 'Civil',
      },
    });
  }

  // ── Subscriptions: most members paid for the year; some have dues ──
  const fy = financialYear(today());
  let receipt = 1;
  const rcpt = () => `TXN-${today().slice(2, 4)}-${String(receipt++).padStart(5, '0')}`;
  const paymentRows = [];
  for (const { id, duesPending } of Object.values(memberIds)) {
    if (duesPending || id === demo.id) continue;
    paymentRows.push({
      receiptNo: rcpt(), userId: id, planId: 'yearly', amount: 2000, periodLabel: `Year ${fy.label}`,
      periodStart: d(fy.start), periodEnd: d(fy.end), method: receipt % 3 ? 'UPI' : 'CASH', status: 'PAID', paidAt: d(fy.start),
      recordedById: receipt % 3 ? null : admins.TREASURER.id,
    });
  }
  const METHOD = { UPI: 'UPI', Card: 'CARD', 'Cash (office)': 'CASH' };
  for (const p of myPayments) {
    const [mon, yr] = p.period.split(' ');
    const mm = String(new Date(`${mon} 1, ${yr}`).getMonth() + 1).padStart(2, '0');
    const end = new Date(Date.UTC(Number(yr), Number(mm), 0)).toISOString().slice(0, 10);
    paymentRows.push({
      receiptNo: p.id, userId: demo.id, planId: 'monthly', amount: p.amount, periodLabel: p.period,
      periodStart: d(`${yr}-${mm}-01`), periodEnd: d(end), method: METHOD[p.method] ?? 'UPI', status: 'PAID', paidAt: d(p.date),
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
  await prisma.form.createMany({
    data: forms.map((f) => ({ name: f.name, category: f.category, fileUrl: '/forms/sample-form.pdf', sizeBytes: Number.parseInt(f.size, 10) * 1024, pages: f.pages })),
  });

  // ── Judicial officers & leave ──
  let order = 0;
  for (const g of judicialOfficers) {
    for (const o of g.officers) {
      await prisma.judicialOfficer.create({
        data: { id: o.id, name: o.name, designation: o.designation, room: o.room, location: o.location, photo: o.photo, group: g.group, station: stationOf(g.group), sortOrder: order++ },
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
  };
  await prisma.contentBlock.createMany({ data: Object.entries(content).map(([key, data]) => ({ key, data })) });

  // ── Accounts ──
  const imports = {};
  for (const kind of ['income', 'expense']) {
    imports[kind] = await prisma.ledgerImport.create({
      data: { kind, fileName: `${kind === 'income' ? 'income' : 'expenditure'}-2026-27.xlsx`, rows: ledger.filter((l) => l.kind === kind).length, uploadedById: admins.TREASURER.id },
    });
  }
  await prisma.ledgerEntry.createMany({
    data: ledger.map((l) => ({ date: d(l.date), kind: l.kind, head: l.head, particulars: l.particulars, amount: l.amount, mode: l.mode, voucher: l.voucher, importId: imports[l.kind].id })),
  });

  // ── e-Tickets ──
  await prisma.ticketType.createMany({ data: adminData.ticketTypes.map((t) => ({ id: t.id, name: t.name, short: t.short, price: t.price })) });
  const sales = [];
  for (const day of adminData.ticketSales) {
    for (const t of adminData.ticketTypes) {
      if (day[t.id] > 0) sales.push({ date: d(day.date), typeId: t.id, quantity: day[t.id], amount: day[t.id] * t.price, recordedById: admins.OFFICE_STAFF.id });
    }
  }
  await prisma.ticketSale.createMany({ data: sales });

  // ── Activity log ──
  const byRole = { President: admins.PRESIDENT, Secretary: admins.SECRETARY, Treasurer: admins.TREASURER, 'Office staff': admins.OFFICE_STAFF };
  await prisma.activityLog.createMany({
    data: adminData.activityLog.map((a) => ({
      at: new Date(`${a.at.replace(' ', 'T')}:00+05:30`),
      userId: byRole[a.role]?.id ?? null,
      userName: byRole[a.role]?.name ?? stripAdv(a.user),
      role: a.role, module: a.type, action: a.action, detail: a.detail,
    })),
  });

  console.log(`Done. Password for every demo login: ${PASSWORD}`);
  console.log('  Admin: president / secretary / treasurer / office');
  console.log('  Advocate: P/1337/2015 (Adv. Harleen Kaur Gill)');
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
