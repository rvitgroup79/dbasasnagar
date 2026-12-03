import { useEffect, useState } from 'react';
import { CheckCircle2, Inbox, Mail, MessageCircle, Phone, RotateCcw, Search } from 'lucide-react';
import { api, qs, useApi } from '../../lib/api';
import { fmtDate } from '../../lib/dates';
import { AppHead, Async, useToast } from '../../components/ui';

// Messages sent from the public Contact page (/contact). The office replies by
// phone, WhatsApp or email, then marks the message handled.

const TABS = [['open', 'New'], ['handled', 'Handled'], ['all', 'All']];

function useDebounced(value, ms = 300) {
  const [v, setV] = useState(value);
  useEffect(() => { const t = setTimeout(() => setV(value), ms); return () => clearTimeout(t); }, [value, ms]);
  return v;
}

/** Indian mobile → WhatsApp chat link (last 10 digits, country code 91). */
const whatsappLink = (phone) => {
  const digits = String(phone || '').replace(/\D/g, '');
  return digits.length >= 10 ? `https://wa.me/91${digits.slice(-10)}` : null;
};

const mailLink = (email) => `mailto:${email}?subject=${encodeURIComponent('Your message to the District Bar Association, SAS Nagar')}`;

function Message({ m, busy, onToggle }) {
  const wa = whatsappLink(m.phone);
  return (
    <li className={`msg${m.handled ? ' msg--handled' : ''}`}>
      <div className="msg__head">
        <div>
          <strong className="msg__name">{m.name}</strong>
          {m.handled ? <span className="badge badge--ok">Handled</span> : <span className="badge badge--warn">New</span>}
          <span className="msg__when">{fmtDate(m.createdAt.slice(0, 10))} at {m.createdAt.slice(11)}</span>
        </div>
        <button type="button" className="btn btn--sm" disabled={busy} onClick={() => onToggle(m)}>
          {m.handled ? <><RotateCcw /> Mark as new</> : <><CheckCircle2 /> Mark handled</>}
        </button>
      </div>
      {m.subject && <p className="msg__subject">{m.subject}</p>}
      <p className="msg__body">{m.message}</p>
      <div className="msg__reply">
        {m.phone && <a className="btn btn--sm" href={`tel:${m.phone.replace(/[^\d+]/g, '')}`}><Phone /> {m.phone}</a>}
        {wa && <a className="btn btn--sm btn--whatsapp" href={wa} target="_blank" rel="noreferrer"><MessageCircle /> WhatsApp</a>}
        {m.email && <a className="btn btn--sm" href={mailLink(m.email)}><Mail /> {m.email}</a>}
      </div>
    </li>
  );
}

export default function Messages() {
  const toast = useToast();
  const [tab, setTab] = useState('open');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(null);
  const dq = useDebounced(q.trim());
  const list = useApi(`/contact${qs({ status: tab === 'all' ? '' : tab, q: dq, page })}`);
  const counts = list.data?.counts;
  useEffect(() => setPage(1), [tab, dq]);
  // Marking the last message on a page handled empties it: step back a page.
  useEffect(() => { if (list.data && !list.data.items.length && page > 1) setPage((p) => p - 1); }, [list.data, page]);

  const toggle = async (m) => {
    setBusy(m.id);
    try {
      await api.patch(`/contact/${m.id}`, { handled: !m.handled });
      toast(m.handled ? 'Moved back to new messages.' : 'Marked as handled.');
      list.reload();
      window.dispatchEvent(new Event('dba:messages-changed')); // updates the menu counter
    } catch (err) {
      toast.error(err);
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <AppHead title="Contact Messages" sub="Messages sent from the Contact page of the website. Reply by phone, WhatsApp or email, then mark the message handled." />
      <div className="card">
        <div className="tabs" style={{ padding: '0 12px' }} role="tablist">
          {TABS.map(([k, label]) => (
            <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{label}{counts && <span className="count">{counts[k]}</span>}</button>
          ))}
        </div>
        <div className="toolbar" style={{ padding: 16, borderBottom: '1px solid var(--line)' }}>
          <div className="input-icon grow"><Search /><input className="input input--sm" placeholder="Search name, phone, email or message" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search messages" /></div>
        </div>
        <Async state={list}>
          {(d) => (
            <>
              {d.items.length ? (
                <ul className="msg-list">
                  {d.items.map((m) => <Message key={m.id} m={m} busy={busy === m.id} onToggle={toggle} />)}
                </ul>
              ) : (
                <div className="empty"><Inbox /><p>{dq ? 'No messages match this search.' : tab === 'open' ? 'No new messages.' : 'No messages here.'}</p></div>
              )}
              <div className="pagination">
                <span>{list.loading ? 'Loading…' : `Showing ${d.items.length} of ${d.total} messages`}</span>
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
    </>
  );
}
