// Enrolment numbers (Bar Council of Punjab & Haryana): P/7890/2015 for those enrolled before 2021,
// PH/7890/2022 from 2021. The API has the same rule (backend/src/lib/members.js enrolmentProblem).
export const PH_FROM_YEAR = 2021;
const ENROLMENT_RE = /^(P|PH)\/\d{1,6}\/(\d{4})$/;

/** As typed → as stored: capitals, no spaces ("ph / 7890 / 2022" → "PH/7890/2022"). */
export const normaliseEnrolment = (s) => String(s ?? '').toUpperCase().replace(/\s+/g, '');

/** What is wrong with an enrolment number, or null when it is right. */
export function enrolmentProblem(value) {
  const m = normaliseEnrolment(value).match(ENROLMENT_RE);
  if (!m) return `Enter it as P/7890/2015 (enrolled before ${PH_FROM_YEAR}) or PH/7890/2022 (from ${PH_FROM_YEAR}).`;
  const year = Number(m[2]);
  const prefix = year >= PH_FROM_YEAR ? 'PH' : 'P';
  if (m[1] !== prefix) return `Enrolled in ${year}: the number starts with ${prefix}/, e.g. ${prefix}/7890/${year}.`;
  return null;
}
