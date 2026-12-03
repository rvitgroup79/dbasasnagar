// Roles & permissions seeder — fills RoleDefinition, Permission and RolePermission
// from the defaults in src/config/permissions.js. Touches only those three tables.
//   npm run db:seed:roles              add roles/permissions that are new; grants already in the database are kept
//   npm run db:seed:roles -- --reset   set every role's permissions back to the defaults
// Safe to run again at any time (also run by `npm run db:seed:admin`).
import { pathToFileURL } from 'node:url';
import { ADMIN_ROLES, PERMISSIONS, can } from '../src/config/permissions.js';
import { prisma } from '../src/lib/prisma.js'; // also loads backend/.env
import { loadPermissions, syncRolesAndPermissions } from '../src/services/permissions.js';

export async function seedRoles({ reset = false } = {}) {
  const r = await syncRolesAndPermissions(prisma, { reset });
  await loadPermissions(prisma);

  console.log(`\n✓ Roles & permissions: ${r.roles} roles, ${r.permissions} permissions${reset ? ' — every role set back to the defaults' : ''}`);
  if (!reset && r.added.length) console.log(`  Added with their default roles: ${r.added.length === r.permissions ? 'all permissions (first run)' : r.added.join(', ')}`);
  if (!reset && !r.added.length) console.log('  No new permissions — the roles already in the database were kept (use --reset to restore the defaults).');
  if (r.removed.length) console.log(`  Removed (no longer in src/config/permissions.js): ${r.removed.join(', ')}`);
  await printRoles();
  return r;
}

/** The "what each role can do" table, as the API will apply it (read from the database). */
export async function printRoles() {
  const [roles, perms] = await Promise.all([
    prisma.roleDefinition.findMany({ orderBy: { sortOrder: 'asc' } }),
    prisma.permission.findMany({ orderBy: { sortOrder: 'asc' } }),
  ]);
  const admin = roles.filter((r) => ADMIN_ROLES.includes(r.role));
  const width = Math.max(...perms.map((p) => p.label.length)) + 2;

  console.log('\nRoles (RoleDefinition):');
  for (const r of roles) console.log(`  ${r.label.padEnd(14)} ${r.description ?? ''}`);

  console.log('\nPermissions (RolePermission)   ✓ allowed   · not allowed');
  console.log(`    ${''.padEnd(width)}${admin.map((r) => r.label.padEnd(14)).join('')}`);
  let group = null;
  for (const p of perms.filter((x) => PERMISSIONS[x.key])) {
    if (p.group !== group) console.log(`  ${(group = p.group)}`);
    console.log(`    ${p.label.padEnd(width)}${admin.map((r) => (can(r.role, p.key) ? '✓' : '·').padEnd(14)).join('')}`);
  }
  console.log('  The President is always allowed everything. Advocates have no admin permissions.');
}

// Run directly: `npm run db:seed:roles` (not when imported by seed-admin.js).
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  seedRoles({ reset: process.argv.includes('--reset') })
    .catch((err) => {
      console.error(err);
      process.exit(1);
    })
    .finally(() => prisma.$disconnect());
}
