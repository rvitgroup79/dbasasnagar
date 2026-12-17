// Enrolment numbers (Bar Council of Punjab & Haryana): P/12345 for those enrolled before 2021, PH/12345 from 2021:
// up to 5 digits, the year apart. Numbers saved before with the year (P/7890/2015) are still accepted.
// The API has the same rule (backend/src/lib/members.js enrolmentProblem).
export const PH_FROM_YEAR = 2021;
export const ENROLMENT_DIGITS = 5;
const ENROLMENT_RE = /^(P|PH)\/\d{1,5}$/;
const OLD_ENROLMENT_RE = /^(P|PH)\/\d{1,6}\/(\d{4})$/;

/** As typed → as stored: capitals, no spaces ("ph / 12345" → "PH/12345"). */
export const normaliseEnrolment = (s) => String(s ?? '').toUpperCase().replace(/\s+/g, '');

/** The P / PH list and the box beside it → one number: 'PH' + '12345' → 'PH/12345'. A prefix typed in the box counts. */
export function joinEnrolment(prefix, number) {
  const n = normaliseEnrolment(number);
  return !n || /^PH?\//.test(n) ? n : `${prefix}/${n}`;
}

/** The box beside the P / PH list, as it is typed: digits only, at most 5. */
export const formatEnrolmentNumber = (typed) => String(typed ?? '').replace(/\D/g, '').slice(0, ENROLMENT_DIGITS);

/** What is wrong with an enrolment number, or null when it is right. year: the year of enrolment, if known. */
export function enrolmentProblem(value, year) {
  const s = normaliseEnrolment(value);
  const m = s.match(ENROLMENT_RE) ?? s.match(OLD_ENROLMENT_RE);
  if (!m) return `Enter it as P/12345 (enrolled before ${PH_FROM_YEAR}) or PH/12345 (from ${PH_FROM_YEAR}): up to 5 digits.`;
  const y = m[2] ? Number(m[2]) : (Number.isInteger(year) ? year : null);
  if (!y) return null;
  const prefix = y >= PH_FROM_YEAR ? 'PH' : 'P';
  if (m[1] !== prefix) return `Enrolled in ${y}: the number starts with ${prefix}/, e.g. ${prefix}/12345.`;
  return null;
}
