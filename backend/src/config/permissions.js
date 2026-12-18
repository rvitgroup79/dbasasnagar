// Role-based access, from the client brief.
//   President  — super admin: everything, approval of new members (second step)
//   Secretary  — new member approval (first step), judges' leave, view accounts, resolutions
//   Treasurer  — verify new members' payments (last step: they become members), view/manage accounts, Excel upload, e-tickets
//   Office staff — day-to-day data entry
// The President is allowed everything, so is not listed below.
//
// The lists below are the DEFAULTS. `npm run db:seed:roles` copies them into the
// database (RoleDefinition, Permission, RolePermission), and from then on the
// database decides: services/permissions.js loads it into can() at start-up and
// every minute. A new permission added here keeps its default until the seeder
// is run again.

export const ROLE_LABEL = {
  PRESIDENT: 'President',
  SECRETARY: 'Secretary',
  TREASURER: 'Treasurer',
  OFFICE_STAFF: 'Office staff',
  ADVOCATE: 'Advocate',
};

export const ADMIN_ROLES = ['PRESIDENT', 'SECRETARY', 'TREASURER', 'OFFICE_STAFF'];

const S = 'SECRETARY';
const T = 'TREASURER';
const O = 'OFFICE_STAFF';

export const PERMISSIONS = {
  'dashboard.view': [S, T, O],
  'members.view': [S, T, O],
  'members.edit': [S, O],
  // The three steps of a new registration (services/registration.js), in order:
  'members.recommend': [S], // the Secretary's approval
  'members.approve': [], // President only — the President's approval: the member is then asked to pay
  'members.verifyPayment': [T], // confirm or reject the membership fee (confirmed: they are a member) — also of a renewal (services/renewal.js)
  'members.import': [],
  'members.delete': [], // President only by default — delete (archive) members and restore them
  'cases.view': [], // President only by default — members' e-Diary cases (never the private notes)
  'notices.post': [S, O],
  'notices.resolution': [S],
  'whatsapp.send': [S], // the WhatsApp Channel, by email, and Send to WhatsApp
  'content.edit': [S, O],
  'calendar.edit': [S, O], // holidays, forms, events, gallery, Lok Adalat
  'judges.edit': [S], // judicial officers list and judges' leave
  'accounts.view': [S, T],
  'accounts.manage': [T],
  'subscriptions.view': [S, T],
  'subscriptions.record': [T, O],
  'etickets.view': [S, T, O],
  'etickets.record': [T, O],
  'etickets.create': [], // President only — ticket types, prices, new stock, and giving it to the Treasurers (or taking it back)
  'etickets.manage': [T], // delete a wrong sales entry
  'donations.view': [S, T, O], // Donation & Tickets page: what visitors sent
  'donations.verify': [T], // verify or reject those payments, hand over the tickets
  'contact.view': [S, O],
  'activity.view': [S],
  'users.manage': [],
  'settings.edit': [],
};

// How the Admin Users page ("What each role can do") describes roles and permissions.
// Every permission above needs an entry here; the check below stops the server otherwise.
export const ROLE_NOTE = {
  PRESIDENT: 'Super admin — everything',
  SECRETARY: 'Member approval, judges’ leave, resolutions',
  TREASURER: 'New members’ payments, accounts, subscriptions, e-tickets',
  OFFICE_STAFF: 'Day-to-day data entry',
  ADVOCATE: 'Member — own e-Diary, profile and subscription; no admin panel',
};

export const PERMISSION_INFO = {
  'dashboard.view': { group: 'Overview', label: 'Admin dashboard' },
  'members.view': { group: 'Members', label: 'View members and reports' },
  'members.edit': { group: 'Members', label: 'Edit member details, reset passwords' },
  'members.recommend': { group: 'Members', label: 'Approve new registrations (step 1: Secretary)' },
  'members.approve': { group: 'Members', label: 'Approve new members (step 2: President)' },
  'members.verifyPayment': { group: 'Members', label: 'Verify new members’ payments (step 3: Treasurer) and renewals' },
  'members.import': { group: 'Members', label: 'Import members from Excel' },
  'members.delete': { group: 'Members', label: 'Delete members (archived, can be restored)' },
  'cases.view': { group: 'Members', label: 'View members’ e-Diary cases (not their private notes)' },
  'notices.post': { group: 'Notices', label: 'Post notices' },
  'notices.resolution': { group: 'Notices', label: 'Post resolutions' },
  'whatsapp.send': { group: 'Notices', label: 'Send WhatsApp messages, post on the WhatsApp Channel and email notices' },
  'content.edit': { group: 'Website', label: 'Edit website content' },
  'calendar.edit': { group: 'Website', label: 'Holidays, forms, events, gallery, Lok Adalat' },
  'judges.edit': { group: 'Website', label: 'Judicial officers and judges’ leave' },
  'accounts.view': { group: 'Accounts', label: 'View income and expenses' },
  'accounts.manage': { group: 'Accounts', label: 'Manage accounts, Excel upload' },
  'subscriptions.view': { group: 'Accounts', label: 'View subscription fees' },
  'subscriptions.record': { group: 'Accounts', label: 'Record subscription payments' },
  'etickets.view': { group: 'E-Tickets', label: 'View e-ticket sales' },
  'etickets.record': { group: 'E-Tickets', label: 'Record e-ticket sales' },
  'etickets.create': { group: 'E-Tickets', label: 'Create tickets: types, prices, stock, and give them to the Treasurers' },
  'etickets.manage': { group: 'E-Tickets', label: 'Delete wrong e-ticket sales entries' },
  'donations.view': { group: 'E-Tickets', label: 'View online donations and ticket orders' },
  'donations.verify': { group: 'E-Tickets', label: 'Verify online donations and ticket orders, hand over tickets' },
  'contact.view': { group: 'Office', label: 'Contact-form messages' },
  'activity.view': { group: 'Office', label: 'Activity log' },
  'users.manage': { group: 'Office', label: 'Admin users and roles' },
  'settings.edit': { group: 'Office', label: 'Site settings' },
};

const undescribed = Object.keys(PERMISSIONS).filter((p) => !PERMISSION_INFO[p]);
if (undescribed.length) throw new Error(`Add PERMISSION_INFO for: ${undescribed.join(', ')} (config/permissions.js)`);

/** The default rule from PERMISSIONS above, ignoring the database (used by the seeder). */
export function defaultCan(role, permission) {
  if (!PERMISSIONS[permission]) throw new Error(`Unknown permission ${permission}`);
  return role === 'PRESIDENT' || PERMISSIONS[permission].includes(role);
}

// Live grants from the database: Map(permission → Set(role)), set by
// services/permissions.js. null = not loaded (tables empty or unreadable) → defaults.
let liveGrants = null;
export function setLiveGrants(map) {
  liveGrants = map;
}

export function can(role, permission) {
  if (!PERMISSIONS[permission]) throw new Error(`Unknown permission ${permission}`);
  if (role === 'PRESIDENT') return true; // super admin — can never be locked out
  if (!ADMIN_ROLES.includes(role)) return false; // members (Advocate) never get admin permissions
  const roles = liveGrants?.get(permission);
  return roles ? roles.has(role) : PERMISSIONS[permission].includes(role);
}

export const permissionsFor = (role) => Object.keys(PERMISSIONS).filter((p) => can(role, p));
export const isAdminRole = (role) => ADMIN_ROLES.includes(role);
