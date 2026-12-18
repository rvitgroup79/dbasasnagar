// Admin → Income & Expenses → one entry: everything about it, and where it came from
// (a member's payment, an online donation, an Excel upload or added by hand).
import { Fragment, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { ArrowLeft, FileText, Pencil, Trash2 } from 'lucide-react';
import { fmtDate, inr } from '../../lib/dates';
import { api, openFile, useApi } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { Async, useConfirm, useToast } from '../../components/ui';
import { EntryDrawer } from './Accounts';

const SOURCE = {
  payment: 'Member’s payment (made by the system when the payment was confirmed)',
  order: 'Online donation (made by the system when the payment was verified)',
  import: 'Excel upload',
  manual: 'Added by hand',
};

function Group({ title, rows }) {
  return (
    <section className="detail-group">
      <h4>{title}</h4>
      <dl className="kv">
        {rows.filter(Boolean).map(([label, value]) => <Fragment key={label}><dt>{label}</dt><dd>{value ?? value === 0 ? value : '—'}</dd></Fragment>)}
      </dl>
    </section>
  );
}

const mono = (v) => v && <span className="mono">{v}</span>;
/** "2026-12-18 16:23" → "18 Dec 2026 · 16:23" */
const when = (s) => s && `${fmtDate(s.slice(0, 10))} · ${s.slice(11)}`;

export default function AccountEntry() {
  const { id } = useParams();
  const q = useApi(`/admin/accounts/${id}`);
  const heads = useApi('/admin/accounts/heads');
  const { can } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const canManage = can('accounts.manage');

  const open = async (path) => { try { await openFile(path); } catch (err) { toast.error(err); } };
  const remove = async (e) => {
    if (!(await confirm({ message: `Delete ${e.head} ${inr(e.amount)} on ${fmtDate(e.date)}?`, confirmLabel: 'Delete', danger: true }))) return;
    setBusy(true);
    try { await api.del(`/admin/accounts/${e.id}`); toast('Entry deleted.'); navigate('/admin/accounts'); } catch (err) { toast.error(err); setBusy(false); }
  };

  return (
    <>
      <Link to="/admin/accounts" className="link-arrow" style={{ color: 'var(--muted)', marginBottom: 18 }}><ArrowLeft /> All entries</Link>
      <Async state={q}>
        {(e) => {
          const income = e.kind === 'income';
          const p = e.payment;
          const o = e.order;
          return (
            <>
              <div className="app-head">
                <div>
                  <span className={`badge badge--${income ? 'ok' : 'bad'}`}>{income ? 'Income' : 'Expenditure'}</span>
                  <h1 style={{ marginTop: 8 }}>{e.head}</h1>
                  <p>{[fmtDate(e.date), e.voucher, e.mode].filter(Boolean).join(' · ')}</p>
                </div>
                {canManage && (
                  <div className="toolbar">
                    <button className="btn" onClick={() => remove(e)} disabled={busy}><Trash2 /> Delete</button>
                    <button className="btn btn--primary" onClick={() => setEditing(true)}><Pencil /> Edit</button>
                  </div>
                )}
              </div>

              <div className="totals">
                <div><span>Amount</span><b className={income ? 'amount-in' : 'amount-out'}>{inr(e.amount)}</b></div>
                {e.paidBothWays && <div><span>Cash</span><b>{e.cashAmount === null ? '—' : inr(e.cashAmount)}</b></div>}
                {e.paidBothWays && <div><span>Bank</span><b>{e.cashAmount === null ? '—' : inr(e.amount - e.cashAmount)}</b></div>}
              </div>

              <div className="split" style={{ marginTop: 20 }}>
                <div className="grid">
                  {p && (
                    <div className="card">
                      <div className="card__head"><h3>Payment</h3>{p.hasSlip && <button className="btn btn--sm" onClick={() => open(`/admin/subscriptions/payments/${p.id}/slip`)}><FileText /> Payment receipt</button>}</div>
                      <div className="card__pad">
                        <Group title="Member" rows={[
                          ['Name', <Link to={`/admin/members/${p.member.id}`} className="row-link">{p.member.name}</Link>],
                          ['BAR ID', mono(p.member.barMemberId)],
                          ['Enrolment no.', mono(p.member.enrolment)],
                          ['Mobile', mono(p.member.mobile)],
                          ['Email', p.member.email],
                        ]} />
                        <Group title="Payment" rows={[
                          ['For', p.what],
                          ['Receipt no.', mono(p.receiptNo)],
                          ['Plan', p.plan],
                          ['Period', `${p.period} (${fmtDate(p.periodStart)} – ${fmtDate(p.periodEnd)})`],
                          ['Total paid', <span className="mono">{inr(p.amount)}</span>],
                          p.fund > 0 && ['Split', `${inr(p.amount - p.fund)} fee + ${inr(p.fund)} deposit`],
                          ['Method', p.method],
                          ['UTR / reference', mono(p.reference)],
                          ['Paid on', when(p.paidAt)],
                          ['Confirmed by', p.recordedBy],
                          p.note && ['Note', p.note],
                        ]} />
                        {p.entries.length > 1 && (
                          <section className="detail-group">
                            <h4>Entries from this payment</h4>
                            <div className="table-wrap">
                              <table className="table">
                                <tbody>
                                  {p.entries.map((x) => (
                                    <tr key={x.id}>
                                      <td>{x.id === e.id ? <strong>{x.head}</strong> : <Link to={`/admin/accounts/${x.id}`} className="row-link">{x.head}</Link>}</td>
                                      <td className="right mono amount-in">{inr(x.amount)}</td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </section>
                        )}
                      </div>
                    </div>
                  )}

                  {o && (
                    <div className="card">
                      <div className="card__head"><h3>Online {o.kind.toLowerCase()}</h3>{can('donations.view') && <button className="btn btn--sm" onClick={() => open(`/admin/online-orders/${o.id}/slip`)}><FileText /> Payment receipt</button>}</div>
                      <div className="card__pad">
                        <Group title="Given by" rows={[
                          ['Name', o.name],
                          ['Mobile', mono(o.mobile)],
                          ['Email', o.email],
                          o.purpose && ['Purpose', o.purpose],
                        ]} />
                        <Group title="Payment" rows={[
                          ['Reference no.', can('donations.view') ? <Link to="/admin/donations" className="row-link mono">{o.refNo}</Link> : mono(o.refNo)],
                          ['Status', o.status],
                          ['Amount', <span className="mono">{inr(o.amount)}</span>],
                          ['Method', o.method],
                          ['UTR / reference', mono(o.reference)],
                          ['Sent on', when(o.sentAt)],
                          ['Verified by', o.verifiedBy],
                          ['Verified on', when(o.verifiedAt)],
                        ]} />
                      </div>
                    </div>
                  )}

                  <div className="card">
                    <div className="card__head"><h3>History</h3></div>
                    <div className="card__pad">
                      <ol className="timeline">
                        {e.history.map((h, i) => (
                          <li key={`${h.at}${i}`} className={i === 0 ? 'is-latest' : undefined}><time>{when(h.at)}</time><strong>{h.action}</strong><p>{h.detail} — by {h.by}</p></li>
                        ))}
                        {e.upload && <li className={!e.history.length ? 'is-latest' : undefined}><time>{when(e.upload.at)}</time><strong>Uploaded from Excel</strong><p>{e.upload.fileName}{e.upload.by ? ` — by ${e.upload.by}` : ''}</p></li>}
                        {!e.upload && <li className={!e.history.length ? 'is-latest' : undefined}><time>{when(e.createdAt)}</time><strong>Entry recorded</strong><p>{SOURCE[e.source]}</p></li>}
                      </ol>
                    </div>
                  </div>
                </div>

                <div className="card">
                  <div className="card__head"><h3>Details</h3></div>
                  <div className="card__pad">
                    <Group title="Entry" rows={[
                      ['Type', income ? 'Income' : 'Expenditure'],
                      ['Date', fmtDate(e.date)],
                      ['Head', e.head],
                      ['Particulars', e.particulars],
                      ['Amount', <span className={`mono ${income ? 'amount-in' : 'amount-out'}`}>{inr(e.amount)}</span>],
                      ['Mode', e.mode || <span style={{ color: 'var(--bad)' }}>Mode missing</span>],
                      e.paidBothWays && ['Cash / bank', e.cashAmount === null ? <span style={{ color: 'var(--bad)' }}>Cash part missing</span> : `Cash ${inr(e.cashAmount)} · Bank ${inr(e.amount - e.cashAmount)}`],
                      ['Voucher no.', mono(e.voucher)],
                    ]} />
                    <Group title="Record" rows={[
                      ['Source', SOURCE[e.source]],
                      ['Recorded', when(e.createdAt)],
                      e.upload && ['Excel file', e.upload.fileName],
                      e.upload && ['Uploaded by', e.upload.by],
                      e.upload && ['Rows in the file', e.upload.rows],
                    ]} />
                  </div>
                </div>
              </div>

              {editing && <EntryDrawer entry={e} heads={heads.data} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); q.reload(); }} />}
            </>
          );
        }}
      </Async>
    </>
  );
}
