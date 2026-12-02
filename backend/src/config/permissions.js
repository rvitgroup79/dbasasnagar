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

export function can(role, permission) {
  if (!PERMISSIONS[permission]) throw new Error(`Unknown permission ${permission}`);
  return role === 'PRESIDENT' || PERMISSIONS[permission].includes(role);
}

export const permissionsFor = (role) => Object.keys(PERMISSIONS).filter((p) => can(role, p));
export const isAdminRole = (role) => ADMIN_ROLES.includes(role);
