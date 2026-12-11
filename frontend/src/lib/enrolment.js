// Enrolment numbers (Bar Council of Punjab & Haryana): P/7890/2015 for those enrolled before 2021,
// PH/7890/2022 from 2021. The API has the same rule (backend/src/lib/members.js enrolmentProblem).
export const PH_FROM_YEAR = 2021;
const ENROLMENT_RE = /^(P|PH)\/\d{1,6}\/(\d{4})$/;

/** As typed → as stored: capitals, no spaces ("ph / 7890 / 2022" → "PH/7890/2022"). */
export const normaliseEnrolment = (s) => String(s ?? '').toUpperCase().replace(/\s+/g, '');

/** The P / PH list and the box beside it → one number: 'PH' + '7890/2022' → 'PH/7890/2022'. A prefix typed in the box counts. */
export function joinEnrolment(prefix, number) {
  const n = normaliseEnrolment(number);
  return !n || /^PH?\//.test(n) ? n : `${prefix}/${n}`;
}

const isYear = (y) => /^\d{4}$/.test(y) && Number(y) >= 1950 && Number(y) <= new Date().getFullYear();
const startsYear = (y) => /^([12]?|(19|20)\d{0,2})$/.test(y); // '', 2, 20, 201, 2015

/**
 * The box beside the P / PH list, as it is typed → 7890/2015: only digits, and the "/" is added after
 * the fourth digit. A number with fewer or more digits works too: 7892015 → 789/2015, or type the "/".
 * adding: text was added at the end, not corrected or deleted. done: the person has left the box.
 */
export function formatEnrolmentNumber(typed, { adding = true, done = false } = {}) {
  const s = String(typed ?? '')
    .replace(/[-–.,\\]/g, '/').replace(/[^\d/]/g, '') // number keypads have no "/", but may have - . or ,
    .replace(/^(\d+\/(?:19|20)\d\d)\/+$/, '$1'); // a "/" typed after the whole number
  const cut = s.lastIndexOf('/');
  const number = cut < 0 ? s.slice(0, 4) : s.slice(0, cut).replaceAll('/', '');
  const year = cut < 0 ? s.slice(4) : s.slice(cut + 1);

  // The "/" came too early or too late: 7892/015 → 789/2015, 7890/12015 → 78901/2015.
  const digits = number + year;
  const [first, last] = [digits.slice(0, -4), digits.slice(-4)];
  const misplaced = adding && first.length >= 2 && !startsYear(year);
  const unfinished = done && first.length >= 1 && first.length <= 2; // 1220/19 → 12/2019
  if (first.length <= 6 && !isYear(year) && isYear(last) && (misplaced || unfinished)) return `${first}/${last}`;

  if (!digits) return '';
  return cut < 0 && !year ? number : `${number}/${year.slice(0, 4)}`;
}

/** What is wrong with an enrolment number, or null when it is right. */
export function enrolmentProblem(value) {
  const m = normaliseEnrolment(value).match(ENROLMENT_RE);
  if (!m) return `Enter it as P/7890/2015 (enrolled before ${PH_FROM_YEAR}) or PH/7890/2022 (from ${PH_FROM_YEAR}).`;
  const year = Number(m[2]);
  const prefix = year >= PH_FROM_YEAR ? 'PH' : 'P';
  if (m[1] !== prefix) return `Enrolled in ${year}: the number starts with ${prefix}/, e.g. ${prefix}/7890/${year}.`;
  return null;
}
