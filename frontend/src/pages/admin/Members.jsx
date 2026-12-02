import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { NoPhoto } from '../../components/PersonCard';
import { Check, Download, FileSpreadsheet, FileText, MessageCircle, Search, Upload, UserPlus, Users, X } from 'lucide-react';
import { api, download, formData, openFile, qs, useApi } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { adv } from '../../lib/format';
import { PRACTICE_AREAS, BLOOD_GROUPS } from '../../config/constants';
import { AppHead, Async, Drawer, Modal, StatusBadge, useToast } from '../../components/ui';
import { fmtDate } from '../../lib/dates';

/** Provisional / Regular badge. `type` comes from member.membership.type. */
export const TypeBadge = ({ type }) => (
  type ? <span className={`badge badge--plain badge--${type === 'Regular' ? 'green' : 'gold'}`}>{type}</span> : null
);

/** One-time password shown after a reset / new account. */
export function TempPasswordModal({ title = 'Temporary password', who, password, onClose }) {
  const toast = useToast();
  const copy = async () => {
    try { await navigator.clipboard.writeText(password); toast('Copied.'); } catch { toast.error('Could not copy — select the password and copy it.'); }
  };
  return (
    <Modal title={title} subtitle={who} onClose={onClose} footer={<><button className="btn" onClick={copy}>Copy</button><button className="btn btn--primary" onClick={onClose}>Done</button></>}>
      <p style={{ marginTop: 0 }}>Give this password to the person. It is shown <strong>only once</strong>; they should change it after signing in.</p>
      <div className="mono strong" style={{ fontSize: '1.4rem', padding: '12px 16px', background: 'var(--paper-2, #f4efe6)', borderRadius: 8, userSelect: 'all', textAlign: 'center' }}>{password}</div>
    </Modal>
  );
}

const TABS = [
  ['all', 'All members', { status: 'current' }],
  ['dues', 'Dues pending', { dues: 'pending' }],
  ['prov', 'Provisional', { status: 'current', type: 'Provisional' }],
  ['suspended', 'Suspended', { status: 'SUSPENDED' }],
  ['rejected', 'Rejected', { status: 'REJECTED' }],
];

function useDebounced(value, ms = 300) {
  const [v, setV] = useState(value);
  useEffect(() => { const t = setTimeout(() => setV(value), ms); return () => clearTimeout(t); }, [value, ms]);
  return v;
}

function ApprovalQueue({ onChange }) {
  const toast = useToast();
  const { can } = useAuth();
  const queue = useApi('/admin/members?status=queue&pageSize=100');
  const [busy, setBusy] = useState(null);
  const [rejecting, setRejecting] = useState(null);
  const [reason, setReason] = useState('');

  const act = async (p, step) => {
    setBusy(p.id);
    try {
      const m = await api.post(`/admin/members/${p.id}/${step}`);
      toast(step === 'recommend'
        ? `${adv(p.name)} recommended — sent to the President for final approval.`
        : `${adv(p.name)} approved. Membership: ${m.membership?.type}. They can now sign in.`);
      queue.reload();
      onChange?.();
    } catch (err) { toast.error(err); } finally { setBusy(null); }
  };
  const reject = async (e) => {
    e.preventDefault();
    setBusy(rejecting.id);
    try {
      await api.post(`/admin/members/${rejecting.id}/reject`, { reason });
      toast(`${adv(rejecting.name)}'s registration rejected.`);
      setRejecting(null); setReason('');
      queue.reload();
    } catch (err) { toast.error(err); } finally { setBusy(null); }
  };
  const viewDoc = async (p) => { try { await openFile(`/admin/members/${p.id}/document`); } catch (err) { toast.error(err); } };

  if (queue.error && !queue.data) return <Async state={queue}>{() => null}</Async>;
  const items = queue.data?.items ?? [];
  if (!items.length) return null;
  return (
    <div className="card" style={{ marginBottom: 20 }}>
      <div className="card__head"><h3>Registrations awaiting approval <span className="badge badge--warn" style={{ marginLeft: 8 }}>{items.length}</span></h3><span className="muted" style={{ fontSize: 'var(--fs-sm)' }}>Step 1: Secretary recommends · Step 2: President (Super admin) gives final approval</span></div>
      <div className="table-wrap">
        <table className="table table--stack">
          <thead><tr><th>Applicant</th><th>Enrolment no.</th><th>Member since</th><th>Document</th><th>Stage</th><th className="right">Decision</th></tr></thead>
          <tbody>
            {items.map((p) => {
              const canAct = p.stage === 'secretary' ? can('members.recommend') : can('members.approve');
              return (
                <tr key={p.id}>
                  <td data-label=""><div className="member-cell"><NoPhoto name={p.name} className="mini-portrait" /><span><span className="strong">{adv(p.name)}</span><span className="sub">{p.phone}{p.email ? ` · ${p.email}` : ''}</span></span></div></td>
                  <td data-label="Enrolment" className="mono">{p.enrolment}</td>
                  <td data-label="Member since">{fmtDate(p.memberSinceDate)}<span className="sub"><TypeBadge type={p.membership?.type} /></span></td>
                  <td data-label="Document">
                    {p.hasDocument
                      ? <a href="#doc" onClick={(e) => { e.preventDefault(); viewDoc(p); }}><FileText size={14} /> Enrolment certificate</a>
                      : <span className="muted">Not uploaded</span>}
                    <span className="sub">Submitted {p.submitted}</span>
                  </td>
                  <td data-label="Stage">{p.stage === 'secretary'
                    ? <span className="badge badge--warn">1 · Awaiting Secretary</span>
                    : <><span className="badge badge--info">2 · Awaiting President</span><span className="sub">Recommended by {p.recommendedBy || 'Secretary'}{p.recommendedAt ? ` · ${p.recommendedAt}` : ''}</span></>}</td>
                  <td data-label="" className="right" style={{ whiteSpace: 'nowrap' }}>
                    {can('members.recommend') && <button className="btn btn--sm btn--ghost" disabled={busy === p.id} onClick={() => { setRejecting(p); setReason(''); }}><X /> Reject</button>}{' '}
                    {canAct
                      ? <button className="btn btn--sm btn--dark" disabled={busy === p.id} onClick={() => act(p, p.stage === 'secretary' ? 'recommend' : 'approve')}><Check /> {p.stage === 'secretary' ? 'Recommend' : 'Final approval'}</button>
                      : <span className="muted" style={{ fontSize: 'var(--fs-sm)' }}>{p.stage === 'secretary' ? 'Waiting for Secretary' : 'Waiting for President'}</span>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {rejecting && (
        <Modal title="Reject registration" subtitle={`${adv(rejecting.name)} · ${rejecting.enrolment}`} onClose={() => setRejecting(null)}
          footer={<><button className="btn" onClick={() => setRejecting(null)}>Cancel</button><button className="btn btn--primary" form="reject-form" type="submit" disabled={busy === rejecting.id || !reason.trim()}><X /> Reject</button></>}>
          <form id="reject-form" onSubmit={reject} className="field">
            <label htmlFor="rj-r">Reason (shown to the applicant)</label>
            <textarea id="rj-r" className="input" rows={3} maxLength={300} required value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Enrolment certificate is not readable" />
          </form>
        </Modal>
      )}
    </div>
  );
}

function AddMember({ onClose, onDone }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const save = async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    setBusy(true);
    try {
      const res = await api.post('/admin/members', {
        ...f, enrolmentYear: f.enrolmentYear || undefined, lifeMember: Boolean(f.lifeMember), showInDirectory: true,
      });
      toast(`${adv(res.member.name)} added.`);
      onDone(res);
    } catch (err) { toast.error(err); } finally { setBusy(false); }
  };
  return (
    <Drawer title="Add member" subtitle="An existing DBA member — added directly, no approval queue." onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn btn--primary" form="add-member" type="submit" disabled={busy}><UserPlus /> Add member</button></>}>
      <form id="add-member" className="form-grid" onSubmit={save}>
        <div className="field span-2"><label htmlFor="am-n">Full name (without “Adv.”)</label><input id="am-n" name="name" className="input" required /></div>
        <div className="field"><label htmlFor="am-e">Enrolment no.</label><input id="am-e" name="enrolmentNo" className="input mono" placeholder="P/1234/2015" required /></div>
        <div className="field"><label htmlFor="am-y">Enrolment year</label><input id="am-y" name="enrolmentYear" className="input mono" type="number" min="1950" max="2100" /></div>
        <div className="field"><label htmlFor="am-s">Member since</label><input id="am-s" name="memberSince" className="input" type="date" required /></div>
        <div className="field"><label htmlFor="am-m">Mobile</label><input id="am-m" name="mobile" className="input" type="tel" required placeholder="+91" /></div>
        <div className="field span-2"><label htmlFor="am-em">Email</label><input id="am-em" name="email" className="input" type="email" /></div>
        <div className="field"><label htmlFor="am-c">Chamber</label><input id="am-c" name="chamber" className="input" /></div>
        <div className="field"><label htmlFor="am-a">Practice area</label><select id="am-a" name="practiceArea" className="select" defaultValue=""><option value="">—</option>{PRACTICE_AREAS.map((a) => <option key={a}>{a}</option>)}</select></div>
        <div className="field"><label htmlFor="am-b">Blood group</label><select id="am-b" name="bloodGroup" className="select" defaultValue=""><option value="">—</option>{BLOOD_GROUPS.map((b) => <option key={b}>{b}</option>)}</select></div>
        <label className="check span-2"><input type="checkbox" name="lifeMember" /> Life member</label>
      </form>
    </Drawer>
  );
}

function ImportMembers({ onClose, onDone }) {
  const toast = useToast();
  const [file, setFile] = useState(null);
  const [check, setCheck] = useState(null);
  const [busy, setBusy] = useState(false);
  const run = async (dryRun) => {
    setBusy(true);
    try {
      const res = await api.post(`/admin/members/import${dryRun ? '?dryRun=1' : ''}`, formData({ file }));
      if (dryRun) setCheck(res);
      else { toast(`${res.created} members imported, ${res.skipped.length} skipped.`); onDone(); }
    } catch (err) { toast.error(err); } finally { setBusy(false); }
  };
  const template = async () => { try { await download('/admin/members/import/template', 'dba-members-template.xlsx'); } catch (err) { toast.error(err); } };
  return (
    <Modal title="Import members from Excel" subtitle="Load the existing member register" onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Cancel</button>
        {!check ? <button className="btn btn--primary" disabled={!file || busy} onClick={() => run(true)}><FileSpreadsheet /> Check sheet</button>
          : <button className="btn btn--primary" disabled={busy || !check.created} onClick={() => run(false)}><Upload /> Import {check.created} members</button>}</>}>
      <label className="dropzone">
        <input type="file" accept=".xlsx,.xls,.csv" className="sr-only" onChange={(e) => { setFile(e.target.files?.[0] ?? null); setCheck(null); }} />
        <FileSpreadsheet />
        <strong>{file ? file.name : 'Click to choose the Excel file'}</strong>
        <span>Name · Enrolment No · Enrolment Year · Member Since · Mobile · Email · Chamber · Practice Area · Blood Group</span>
      </label>
      <button className="btn btn--ghost btn--sm" style={{ marginTop: 10 }} onClick={template}><Download /> Download blank template</button>
      {check && (
        <div className="upload-preview">
          <div className="upload-preview__head"><Check /> {check.created} new · {check.skipped.length} already registered · {check.errors.length} rows with problems</div>
          {[...check.errors.map((x) => `Row ${x.row}: ${x.message || x.error || JSON.stringify(x)}`), ...check.skipped.map((x) => `Row ${x.row}: ${x.name} — ${x.reason}`)].slice(0, 20).map((t) => <div key={t} className="muted" style={{ fontSize: 'var(--fs-xs)' }}>{t}</div>)}
        </div>
      )}
    </Modal>
  );
}

export default function Members() {
  const toast = useToast();
  const { can } = useAuth();
  const [tab, setTab] = useState('all');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [adding, setAdding] = useState(false);
  const [importing, setImporting] = useState(false);
  const [temp, setTemp] = useState(null);
  const [exporting, setExporting] = useState(false);
  const dq = useDebounced(q.trim());
  const filters = { ...TABS.find((t) => t[0] === tab)[2], q: dq };
  const list = useApi(`/admin/members${qs({ ...filters, page })}`);
  const tabs = list.data?.tabs;
  const counts = list.data?.counts ?? {};
  useEffect(() => setPage(1), [tab, dq]);

  const exportXlsx = async () => {
    setExporting(true);
    try { await download(`/admin/members/export${qs(filters)}`, 'dba-members.xlsx'); } catch (err) { toast.error(err); } finally { setExporting(false); }
  };
  const tabCount = (k) => (k === 'all' ? tabs?.all : k === 'dues' ? tabs?.duesPending : k === 'prov' ? tabs?.provisional : k === 'suspended' ? counts.SUSPENDED : counts.REJECTED);

  return (
    <>
      <AppHead
        title="Members"
        sub="Approve registrations, keep the directory accurate and track dues."
        actions={<>
          <button className="btn" onClick={exportXlsx} disabled={exporting}><Download /> Export Excel</button>
          {can('members.import') && <button className="btn" onClick={() => setImporting(true)}><Upload /> Import</button>}
          {can('members.import') && <button className="btn btn--primary" onClick={() => setAdding(true)}><UserPlus /> Add member</button>}
        </>}
      />

      <ApprovalQueue onChange={list.reload} />

      <div className="card">
        <div className="tabs" style={{ padding: '0 12px' }} role="tablist">
          {TABS.filter(([k]) => !['suspended', 'rejected'].includes(k) || tabCount(k) || tab === k).map(([k, label]) => (
            <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{label}{tabCount(k) !== undefined && <span className="count">{tabCount(k)}</span>}</button>
          ))}
        </div>
        <div className="toolbar" style={{ padding: 16, borderBottom: '1px solid var(--line)' }}>
          <div className="input-icon grow"><Search /><input className="input input--sm" placeholder="Search name, enrolment no., mobile or email" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search members" /></div>
          {tab === 'dues' && can('notices.post') && <Link to="/admin/announcements" className="btn btn--sm btn--whatsapp"><MessageCircle /> Send reminder to all</Link>}
        </div>
        <Async state={list}>
          {(d) => (
            <>
              <div className="table-wrap">
                <table className="table table--stack">
                  <thead><tr><th>Member</th><th>Enrolment</th><th>Membership</th><th>Chamber</th><th>Subscription</th><th /></tr></thead>
                  <tbody>
                    {d.items.map((m) => (
                      <tr key={m.id}>
                        <td data-label=""><div className="member-cell"><NoPhoto name={m.name} className="mini-portrait" /><span><Link to={`/admin/members/${m.id}`} className="row-link">{adv(m.name)}</Link><span className="sub">{m.email || m.phone}</span></span></div></td>
                        <td data-label="Enrolment" className="mono">{m.enrolment}</td>
                        <td data-label="Membership"><TypeBadge type={m.membership?.type} /><span className="sub">since {fmtDate(m.memberSinceDate)}</span></td>
                        <td data-label="Chamber">{m.chamber || '—'}</td>
                        <td data-label="Subscription">
                          {m.status === 'APPROVED'
                            ? <><StatusBadge status={m.duesPending ? 'Overdue' : 'Paid'} />{m.paidUntil && <span className="sub">till {fmtDate(m.paidUntil)}</span>}{m.lifeMember && <span className="sub">Life member</span>}</>
                            : <span className={`badge badge--${m.status === 'SUSPENDED' || m.status === 'REJECTED' ? 'bad' : 'warn'}`}>{m.statusLabel}</span>}
                        </td>
                        <td data-label="" className="right"><Link to={`/admin/members/${m.id}`} className="btn btn--ghost btn--sm">Open</Link></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!d.items.length && <div className="empty"><Users /><p>{dq ? 'No members match this search.' : 'No members here.'}</p></div>}
              </div>
              <div className="pagination">
                <span>{list.loading ? 'Loading…' : `Showing ${d.items.length} of ${d.total} members`}</span>
                {d.pages > 1 && (
                  <div className="pages">
                    {Array.from({ length: d.pages }, (_, i) => i + 1)
                      .filter((n) => n === 1 || n === d.pages || Math.abs(n - d.page) <= 2)
                      .map((n) => <button key={n} aria-current={d.page === n ? 'page' : undefined} onClick={() => setPage(n)}>{n}</button>)}
                  </div>
                )}
              </div>
            </>
          )}
        </Async>
      </div>

      {adding && <AddMember onClose={() => setAdding(false)} onDone={(res) => { setAdding(false); setTemp({ who: adv(res.member.name), password: res.temporaryPassword }); list.reload(); }} />}
      {importing && <ImportMembers onClose={() => setImporting(false)} onDone={() => { setImporting(false); list.reload(); }} />}
      {temp && <TempPasswordModal title="Member added — temporary password" who={temp.who} password={temp.password} onClose={() => setTemp(null)} />}
    </>
  );
}
