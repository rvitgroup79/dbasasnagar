// Optional settings (backend/.env):
//   SUPER_ADMIN_USERNAME   sign-in name                (default: president)
//   SUPER_ADMIN_NAME       name shown in the panel     (default: Ranjodh Singh Sarao Adv, with the President's photo;
//                          "Adv. Name" is saved as "Name Adv")
//   SUPER_ADMIN_PASSWORD   at least 8 characters (default: Demo@1234 — required in production)
//   SUPER_ADMIN_EMAIL      optional; can also be used to sign in
//   SUPER_ADMIN_MOBILE     optional; 10-digit mobile, can also be used to sign in
import bcrypt from 'bcryptjs';
import { Prisma } from '@prisma/client';
import { config } from '../src/config/env.js';
import { ROLE_LABEL } from '../src/config/permissions.js';
import { normaliseMobile, titleAfter } from '../src/lib/members.js';
import { prisma } from '../src/lib/prisma.js'; // also loads backend/.env
import { officeBearers } from './seed-data/association.js';
import { seedCourtGroups } from './seed-court-groups.js';
import { seedCourtStations } from './seed-court-stations.js';
import { seedCourts } from './seed-courts.js';
import { seedFormCategories } from './seed-form-categories.js';
import { seedForms } from './seed-forms.js';
import { seedLegalLinks } from './seed-legal-links.js';
import { seedPlans } from './seed-plans.js';
import { seedPolicies } from './seed-policies.js';
import { seedPracticeAreas } from './seed-practice-areas.js';
import { seedRoles } from './seed-roles.js';

const env = process.env;
const username = (env.SUPER_ADMIN_USERNAME || 'president').trim().toLowerCase();
// Default: the President from the office bearers list — name, and photo (frontend/public).
const DEFAULT_NAME = officeBearers[0].name; // Ranjodh Singh Sarao Adv
const DEFAULT_PHOTO = officeBearers[0].photo; // only used with the default name
const name = titleAfter((env.SUPER_ADMIN_NAME || DEFAULT_NAME).trim()); // "Adv" after the name, as in the panel
const email = env.SUPER_ADMIN_EMAIL?.trim().toLowerCase() || null;
const mobile = env.SUPER_ADMIN_MOBILE?.trim() ? normaliseMobile(env.SUPER_ADMIN_MOBILE) : null;
const DEFAULT_PASSWORD = 'Demo@1234';
const givenPassword = env.SUPER_ADMIN_PASSWORD || '';
const password = givenPassword || DEFAULT_PASSWORD;
const resetPassword = process.argv.includes('--reset-password');

function fail(message) {
  console.error(`\n✗ ${message}\n`);
  process.exit(1);
}

// Same rules as Admin → Admin Users (routes/admin/index.js) and sign-up.
if (!/^[a-z0-9._-]{3,30}$/.test(username)) fail('SUPER_ADMIN_USERNAME: use 3–30 letters, numbers, dot, dash or underscore.');
if (!name || name.length > 120) fail('SUPER_ADMIN_NAME: give a name of up to 120 characters.');
if (password.length < 8 || password.length > 200) fail('SUPER_ADMIN_PASSWORD: use at least 8 characters.');
// The default password is public (it is in this file and the README), so never use it on the live site.
if (config.isProd && !givenPassword) fail('Set SUPER_ADMIN_PASSWORD in .env — the default password is not allowed in production.');
if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail('SUPER_ADMIN_EMAIL is not a valid email address.');
if (env.SUPER_ADMIN_MOBILE?.trim() && !mobile) fail('SUPER_ADMIN_MOBILE: enter a 10-digit mobile number.');

async function main() {
  await seedRoles(); // roles & permissions tables first (keeps grants already changed in the database)
  await seedPracticeAreas(); // practice areas for the forms (adds missing ones, keeps the rest)
  await seedPlans(); // subscription plans (adds missing ones, keeps amounts changed in the admin panel)
  await seedCourts(); // courts for the e-Diary case form (only if there are none yet)
  await seedFormCategories(); // categories for Admin → Forms (adds missing ones, keeps the rest)
  await seedForms(); // the official court forms on the Forms (PDF) page (keeps forms uploaded in the admin panel)
  await seedCourtStations(); // stations for Admin → Judicial Officers (adds missing ones, keeps the rest)
  await seedCourtGroups(); // officer groups for Admin → Judicial Officers (adds missing ones, keeps the rest)
  await seedPolicies(); // Website policies page text (adds it if missing, keeps text already saved)
  await seedLegalLinks(); // Legal Resources page links (adds them if the table is empty, keeps links already saved)

  const existing = await prisma.user.findUnique({ where: { username } });
  if (existing) {
    if (existing.role !== 'PRESIDENT') {
      fail(`A user "${username}" already exists as ${ROLE_LABEL[existing.role]}. Choose another SUPER_ADMIN_USERNAME, or change their role in Admin → Admin Users.`);
    }
    if (resetPassword) {
      await prisma.user.update({ where: { id: existing.id }, data: { passwordHash: await bcrypt.hash(password, 10) } });
      await prisma.activityLog.create({
        data: { userId: existing.id, userName: existing.name, role: ROLE_LABEL.PRESIDENT, module: 'Admin users', action: 'Reset super admin password', detail: `${existing.name} (${username}) — npm run db:seed:admin -- --reset-password` },
      });
      console.log(`\n✓ Password reset for super admin "${username}" (${existing.name})`);
      console.log(givenPassword ? '  Password: the SUPER_ADMIN_PASSWORD from .env' : `  Password: ${DEFAULT_PASSWORD}`);
    } else {
      console.log(`\n✓ Super admin "${username}" (${existing.name}) already exists — nothing changed, password kept.`);
      console.log('  To set the password again: npm run db:seed:admin -- --reset-password');
    }
    if (existing.status !== 'APPROVED') console.log(`  Note: this account is ${existing.status.toLowerCase()}, so it cannot sign in.`);
    return;
  }

  const presidents = await prisma.user.findMany({ where: { role: 'PRESIDENT' }, select: { name: true, username: true, enrolmentNo: true } });
  if (presidents.length) {
    console.log(`\n! Note: ${presidents.map((p) => `${p.name} (${p.username ?? p.enrolmentNo})`).join(', ')} already has the President role. Adding "${username}" as another.`);
  }

  let user;
  try {
    user = await prisma.user.create({
      data: {
        name, username, email, mobile,
        passwordHash: await bcrypt.hash(password, 10),
        role: 'PRESIDENT',
        status: 'APPROVED',
        photoUrl: name === DEFAULT_NAME ? DEFAULT_PHOTO : null,
        showInDirectory: false, // a Bar office login, not an e-Directory member
      },
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      fail('Another user already has this email or mobile. Change SUPER_ADMIN_EMAIL / SUPER_ADMIN_MOBILE.');
    }
    throw err;
  }
  // Activity log: who created the first admin, and how.
  await prisma.activityLog.create({
    data: { userId: user.id, userName: user.name, role: ROLE_LABEL.PRESIDENT, module: 'Admin users', action: 'Created super admin', detail: `${user.name} (${username}) — npm run db:seed:admin` },
  });

  console.log('\n✓ Super admin created');
  console.log(`  Sign in at /login → "Bar office (admin)" tab`);
  console.log(`  Username: ${username}${email ? `  (or ${email})` : ''}`);
  console.log(givenPassword ? '  Password: the SUPER_ADMIN_PASSWORD from .env' : `  Password: ${DEFAULT_PASSWORD}`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
