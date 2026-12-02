// Role-based access, from the client brief.
//   President  — super admin: everything, final approval of members
//   Secretary  — new member approval (recommend), judges' leave, view accounts, resolutions
//   Treasurer  — view/manage accounts, Excel upload, e-tickets
//   Office staff — day-to-day data entry
// The President is allowed everything, so is not listed below.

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
  'members.recommend': [S],
  'members.approve': [], // President only — final approval
  'members.import': [],
  'notices.post': [S, O],
  'notices.resolution': [S],
  'whatsapp.send': [S],
  'content.edit': [S, O],
  'calendar.edit': [S, O], // holidays, forms, events, gallery, Lok Adalat
  'judges.edit': [S], // judicial officers list and judges' leave
  'accounts.view': [S, T],
  'accounts.manage': [T],
  'subscriptions.view': [S, T],
  'subscriptions.record': [T, O],
  'etickets.view': [S, T, O],
  'etickets.record': [T, O],
  'etickets.manage': [T], // ticket types and prices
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
  TREASURER: 'Accounts, subscriptions, e-tickets',
  OFFICE_STAFF: 'Day-to-day data entry',
};

export const PERMISSION_INFO = {
  'dashboard.view': { group: 'Overview', label: 'Admin dashboard' },
  'members.view': { group: 'Members', label: 'View members and reports' },
  'members.edit': { group: 'Members', label: 'Edit member details, reset passwords' },
  'members.recommend': { group: 'Members', label: 'Recommend new members' },
  'members.approve': { group: 'Members', label: 'Final approval of new members' },
  'members.import': { group: 'Members', label: 'Import members from Excel' },
  'notices.post': { group: 'Notices', label: 'Post notices' },
  'notices.resolution': { group: 'Notices', label: 'Post resolutions' },
  'whatsapp.send': { group: 'Notices', label: 'Send notices on WhatsApp' },
  'content.edit': { group: 'Website', label: 'Edit website content' },
  'calendar.edit': { group: 'Website', label: 'Holidays, forms, events, gallery, Lok Adalat' },
  'judges.edit': { group: 'Website', label: 'Judicial officers and judges’ leave' },
  'accounts.view': { group: 'Accounts', label: 'View income and expenses' },
  'accounts.manage': { group: 'Accounts', label: 'Manage accounts, Excel upload' },
  'subscriptions.view': { group: 'Accounts', label: 'View subscription fees' },
  'subscriptions.record': { group: 'Accounts', label: 'Record subscription payments' },
  'etickets.view': { group: 'E-Tickets', label: 'View e-ticket sales' },
  'etickets.record': { group: 'E-Tickets', label: 'Record e-ticket sales' },
  'etickets.manage': { group: 'E-Tickets', label: 'Ticket types and prices' },
  'contact.view': { group: 'Office', label: 'Contact-form messages' },
  'activity.view': { group: 'Office', label: 'Activity log' },
  'users.manage': { group: 'Office', label: 'Admin users and roles' },
  'settings.edit': { group: 'Office', label: 'Site settings' },
};

const undescribed = Object.keys(PERMISSIONS).filter((p) => !PERMISSION_INFO[p]);
if (undescribed.length) throw new Error(`Add PERMISSION_INFO for: ${undescribed.join(', ')} (config/permissions.js)`);

export function can(role, permission) {
  if (!PERMISSIONS[permission]) throw new Error(`Unknown permission ${permission}`);
  return role === 'PRESIDENT' || PERMISSIONS[permission].includes(role);
}

export const permissionsFor = (role) => Object.keys(PERMISSIONS).filter((p) => can(role, p));
export const isAdminRole = (role) => ADMIN_ROLES.includes(role);
