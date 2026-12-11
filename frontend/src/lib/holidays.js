// The court holiday calendar (GET /api/holidays, Admin → Court Holidays).
import { parse } from './dates';

/** 'association' entries are events, not court holidays, e.g. "National Lok Adalat (courts working)". */
export const isCourtHoliday = (h) => h.type !== 'association';

/** Why the courts are closed on a date ('YYYY-MM-DD'): the holiday's name or "Sunday"; null when they are open. */
export function closedReason(date, holidays = []) {
  const names = holidays.filter((h) => isCourtHoliday(h) && h.date <= date && date <= (h.end || h.date)).map((h) => h.name);
  return names.join(', ') || (parse(date).getDay() === 0 ? 'Sunday' : null);
}
