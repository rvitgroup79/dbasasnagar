// Roles & permissions in the database (RoleDefinition, Permission, RolePermission).
//   syncRolesAndPermissions() — the seeder: copies the defaults from config/permissions.js into the tables.
//   loadPermissions()         — reads the tables into can() (config/permissions.js).
//   startPermissionSync()     — the API: load at start-up, then again every minute.
import {
  ADMIN_ROLES, PERMISSIONS, PERMISSION_INFO, ROLE_LABEL, ROLE_NOTE, defaultCan, setLiveGrants,
} from '../config/permissions.js';
import { prisma } from '../lib/prisma.js';

/** Every value of the Role enum, in the order the admin panel lists them. */
export const ALL_ROLES = [...ADMIN_ROLES, 'ADVOCATE'];
const KEYS = Object.keys(PERMISSIONS);

/**
 * Copy roles and permissions from config/permissions.js into the database.
 * Role names/descriptions and permission labels are refreshed every time. Grants
 * (which role has which permission) are added only for permissions new to the
 * database, so changes made in the database are kept — unless reset: true, which
 * sets every role back to the defaults. Permissions no longer in the code are removed.
 */
export async function syncRolesAndPermissions(db = prisma, { reset = false } = {}) {
  return db.$transaction(async (tx) => {
    for (const [sortOrder, role] of ALL_ROLES.entries()) {
      const fields = { label: ROLE_LABEL[role], description: ROLE_NOTE[role] ?? null, sortOrder };
      await tx.roleDefinition.upsert({ where: { role }, update: fields, create: { role, ...fields } });
    }

    const before = new Set((await tx.permission.findMany({ select: { key: true } })).map((p) => p.key));
    for (const [sortOrder, key] of KEYS.entries()) {
      const fields = { group: PERMISSION_INFO[key].group, label: PERMISSION_INFO[key].label, sortOrder };
      await tx.permission.upsert({ where: { key }, update: fields, create: { key, ...fields } });
    }
    const removed = [...before].filter((key) => !PERMISSIONS[key]);
    if (removed.length) await tx.permission.deleteMany({ where: { key: { in: removed } } }); // grants go with them
    const added = KEYS.filter((key) => !before.has(key));

    if (reset) await tx.rolePermission.deleteMany({});
    const rows = (reset ? KEYS : added).flatMap((key) => ALL_ROLES.filter((role) => defaultCan(role, key)).map((role) => ({ role, permissionKey: key })));
    if (rows.length) await tx.rolePermission.createMany({ data: rows, skipDuplicates: true });

    return { roles: ALL_ROLES.length, permissions: KEYS.length, added, removed, granted: rows.length, reset };
  });
}

/**
 * Read the grants into can(). If the Permission table is empty (seeder not run),
 * the defaults in config/permissions.js stay in force.
 * → { source: 'database' | 'defaults', grants, missing: [keys the database doesn't have yet] }
 */
export async function loadPermissions(db = prisma) {
  const [perms, grants] = await Promise.all([
    db.permission.findMany({ select: { key: true } }),
    db.rolePermission.findMany({ select: { role: true, permissionKey: true } }),
  ]);
  if (!perms.length) {
    setLiveGrants(null);
    return { source: 'defaults', grants: 0, missing: KEYS };
  }
  const map = new Map(perms.filter((p) => PERMISSIONS[p.key]).map((p) => [p.key, new Set()]));
  for (const g of grants) map.get(g.permissionKey)?.add(g.role);
  setLiveGrants(map);
  return { source: 'database', grants: grants.length, missing: KEYS.filter((key) => !map.has(key)) };
}

/**
 * For the API: load now, then every `everyMs`, so a change in the database applies
 * within a minute without a restart. If the database can't be read, the last
 * loaded grants (or, at start-up, the defaults) stay in force.
 */
export async function startPermissionSync({ everyMs = 60_000 } = {}) {
  let failing = false;
  const run = async (first) => {
    try {
      const r = await loadPermissions();
      if (first || failing) {
        if (r.source === 'defaults') console.warn('Permissions: the database has none yet — using the defaults in src/config/permissions.js. Run `npm run db:seed:roles`.');
        else console.log(`Permissions: loaded from the database (${r.grants} grants).`);
        if (r.source === 'database' && r.missing.length) console.warn(`Permissions: not in the database yet, using defaults for ${r.missing.join(', ')}. Run \`npm run db:seed:roles\`.`);
      }
      failing = false;
    } catch (err) {
      if (!failing) console.error(`Permissions: could not read the database (${err.message}) — ${first ? 'using the defaults' : 'keeping the last loaded set'}.`);
      failing = true;
    }
  };
  await run(true);
  setInterval(() => run(false), everyMs).unref();
}
