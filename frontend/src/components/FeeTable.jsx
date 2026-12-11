// What a new member pays, as one total. The membership fee and the security deposit / fund inside it are
// shown to the Bar office only (admin pages, accounts). Used on the registration form, and on the page where they pay.
import { inr } from '../lib/dates';

export default function FeeTable({ amount }) {
  return (
    <dl className="fee-table">
      <div><dt>Total payment</dt><dd>{inr(amount)}</dd></div>
    </dl>
  );
}
