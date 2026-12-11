// Where a member's subscription stands, from GET /payments/mine: the same answer on the e-Diary
// home page and on the Subscription page.
import { iso, today } from './dates';

const STATES = {
  life: { tag: 'Life member', tone: 'gold' },
  active: { tag: 'Active membership', tone: 'ok' },
  waiting: { tag: 'Payment being verified', tone: 'info' }, // paid for today; the Treasurer has not confirmed it yet
  expired: { tag: 'Expired', tone: 'bad', canPay: true },
  due: { tag: 'Dues pending', tone: 'warn', canPay: true }, // nothing paid yet
};

/** The payments of `mine` that cover today and have this status (PAID or SUBMITTED). */
export const coversToday = (mine, status) => {
  const t = iso(today());
  return mine.payments.filter((x) => x.statusCode === status && x.periodStart <= t && x.periodEnd >= t);
};

/** → { id, tag, tone, canPay }. The plans and the Pay button are shown only with canPay: nothing is asked while the membership is active. */
export function subscriptionState(mine) {
  const id = mine.lifeMember ? 'life'
    : !mine.duesPending ? 'active'
      : coversToday(mine, 'SUBMITTED').length ? 'waiting'
        : mine.paidUntil ? 'expired' : 'due';
  return { id, ...STATES[id] };
}
