// Accounts: which part of an entry is cash in hand and which is in the bank.
import { HttpError } from './http.js';

/** Heads of the two entries made when the Treasurer confirms a new member's payment (services/registration.js). */
export const MEMBERSHIP_HEAD = 'Membership fee';
export const DEPOSIT_HEAD = 'Security deposit / Fund';

/**
 * From the entry's mode (free text): 'cash' | 'bank' (UPI, cheque, transfer, online…) | 'both' ("UPI/Cash") |
 * null (no mode). The entry form has the same rule for 'both' (frontend pages/admin/Accounts.jsx).
 */
export function placeOf(mode) {
  if (!mode?.trim()) return null;
  if (!/\b(cash|hand)\b/i.test(mode)) return 'bank';
  return /\b(upi|bank|cheque|check|online|card|transfer|neft|rtgs|imps|draft|dd)\b/i.test(mode) ? 'both' : 'cash';
}

/** The cash part to save: only for a mode that is both, and never more than the amount. Null: not given. */
export function cashPart({ mode, amount, cashAmount }) {
  if (placeOf(mode) !== 'both' || cashAmount == null) return null;
  if (cashAmount > amount) {
    const message = 'The cash part can’t be more than the amount.';
    throw new HttpError(400, message, [{ field: 'cashAmount', message }]);
  }
  return cashAmount;
}
