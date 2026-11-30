import { useState } from 'react';
import { Link } from 'react-router';
import { NoPhoto } from '../../components/PersonCard';
import { Check, Download, MessageCircle, Search, UserPlus, X } from 'lucide-react';
import { members } from '../../data/members';
import { AppHead, StatusBadge, useToast } from '../../components/ui';

const pending = [
  { id: 'p1', name: 'Gaurav Bhatia', enrolment: 'P/2291/2026', mobile: '+91 98••• ••310', submitted: 'Today, 10:42 am', doc: 'enrolment-certificate.pdf' },
  { id: 'p2', name: 'Prabhjot Kaur', enrolment: 'P/2307/2026', mobile: '+91 97••• ••118', submitted: 'Yesterday', doc: 'bci-id-card.jpg' },
  { id: 'p3', name: 'Nitin Saini', enrolment: 'P/1980/2024', mobile: '+91 99••• ••642', submitted: '2 days ago', doc: 'enrolment.pdf' },
];

export default function Members() {
  const toast = useToast();
  const [tab, setTab] = useState('all');
  const [q, setQ] = useState('');
  const [queue, setQueue] = useState(pending);
  const [page, setPage] = useState(1);
  const PER = 20;
  const all = members.filter((m) => (tab === 'all' || (tab === 'dues' && m.status !== 'Active')) && `${m.name} ${m.enrolment}`.toLowerCase().includes(q.toLowerCase()));
  const pages = Math.max(1, Math.ceil(all.length / PER));
  const list = all.slice((Math.min(page, pages) - 1) * PER, Math.min(page, pages) * PER);

  const act = (p, ok) => { setQueue((x) => x.filter((y) => y.id !== p.id)); toast(ok ? `${p.name} approved. Login details sent on WhatsApp.` : `${p.name}'s registration rejected.`); };

  return (
    <>
      <AppHead
        title="Members"
        sub="Approve registrations, keep the directory accurate and track dues."
        actions={<><button className="btn"><Download /> Export Excel</button><button className="btn btn--primary"><UserPlus /> Add member</button></>}
      />

      {queue.length > 0 && (
        <div className="card" style={{ marginBottom: 20 }}>
          <div className="card__head"><h3>Registrations awaiting approval <span className="badge badge--warn" style={{ marginLeft: 8 }}>{queue.length}</span></h3></div>
          <div className="table-wrap">
            <table className="table table--stack">
              <thead><tr><th>Applicant</th><th>Enrolment no.</th><th>Mobile</th><th>Document</th><th>Submitted</th><th className="right">Decision</th></tr></thead>
              <tbody>
                {queue.map((p) => (
                  <tr key={p.id}>
                    <td data-label=""><div className="member-cell"><NoPhoto name={p.name} className="mini-portrait" /><span className="strong">Adv. {p.name}</span></div></td>
                    <td data-label="Enrolment" className="mono">{p.enrolment}</td>
                    <td data-label="Mobile" className="mono">{p.mobile}</td>
                    <td data-label="Document"><a href="#doc" onClick={(e) => e.preventDefault()}>{p.doc}</a></td>
                    <td data-label="Submitted">{p.submitted}</td>
                    <td data-label="" className="right" style={{ whiteSpace: 'nowrap' }}>
                      <button className="btn btn--sm btn--ghost" onClick={() => act(p, false)}><X /> Reject</button>{' '}
                      <button className="btn btn--sm btn--dark" onClick={() => act(p, true)}><Check /> Approve</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="card">
        <div className="tabs" style={{ padding: '0 12px' }} role="tablist">
          <button role="tab" aria-selected={tab === 'all'} onClick={() => setTab('all')}>All members<span className="count">{members.length}</span></button>
          <button role="tab" aria-selected={tab === 'dues'} onClick={() => setTab('dues')}>Dues pending<span className="count">{members.filter((m) => m.status !== 'Active').length}</span></button>
        </div>
        <div className="toolbar" style={{ padding: 16, borderBottom: '1px solid var(--line)' }}>
          <div className="input-icon grow"><Search /><input className="input input--sm" placeholder="Search name or enrolment no." value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search members" /></div>
          {tab === 'dues' && <button className="btn btn--sm btn--whatsapp" onClick={() => toast('Payment reminder sent on WhatsApp.')}><MessageCircle /> Send reminder to all</button>}
        </div>
        <div className="table-wrap">
          <table className="table table--stack">
            <thead><tr><th>Member</th><th>Enrolment</th><th>Chamber</th><th>Practice</th><th>Subscription</th><th /></tr></thead>
            <tbody>
              {list.map((m) => (
                <tr key={m.id}>
                  <td data-label=""><div className="member-cell"><NoPhoto name={m.name} className="mini-portrait" /><span><Link to={`/admin/members/${m.id}`} className="row-link">Adv. {m.name}</Link><span className="sub">{m.email}</span></span></div></td>
                  <td data-label="Enrolment" className="mono">{m.enrolment}</td>
                  <td data-label="Chamber">{m.chamber}</td>
                  <td data-label="Practice">{m.area}</td>
                  <td data-label="Subscription"><StatusBadge status={m.status === 'Active' ? 'Paid' : 'Overdue'} /></td>
                  <td data-label="" className="right"><Link to={`/admin/members/${m.id}`} className="btn btn--ghost btn--sm">Open</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="pagination"><span>Showing {list.length} of {all.length} members</span><div className="pages">{Array.from({ length: pages }, (_, i) => <button key={i} aria-current={page === i + 1 ? 'page' : undefined} onClick={() => setPage(i + 1)}>{i + 1}</button>)}</div></div>
      </div>
    </>
  );
}
