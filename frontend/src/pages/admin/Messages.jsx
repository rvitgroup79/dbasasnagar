import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Inbox, Mail, MessageCircle, Phone, Reply, RotateCcw, Search } from 'lucide-react';
import { api, qs, useApi } from '../../lib/api';
import { fmtDate } from '../../lib/dates';
import { AppHead, Async, Drawer, useToast } from '../../components/ui';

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

const ORG = 'District Bar Association, SAS Nagar';
const SUBJECT_MAX = 200;
const REPLY_MAX = 5000;
const REPLY_FIELDS = ['subject', 'message'];
const hasWords = (s) => /[\p{L}\p{N}]/u.test(s);
const replyStart = (m) => `Dear ${m.name},\n\n`;
const replyEnd = `\n\nWith regards,\nBar office\n${ORG}`;

/** The same rules the server applies; `blank` is the untouched starting text (greeting and sign-off only). */
function checkReply({ subject, message }, blank) {
  const errs = {};
  if (!subject || !hasWords(subject)) errs.subject = 'Enter a subject.';
  else if (subject.length > SUBJECT_MAX) errs.subject = `Use at most ${SUBJECT_MAX} characters.`;
  if (!message || !hasWords(message) || message === blank.trim()) errs.message = 'Write your reply.';
  else if (message.length > REPLY_MAX) errs.message = `Use at most ${REPLY_MAX} characters.`;
  return errs;
}

/** Write a reply and send it by email from the server (the Bar office's email address). */
function ReplyForm({ m, emailReady, onClose, onSent }) {
  const toast = useToast();
  const blank = replyStart(m) + replyEnd;
  const [fieldErrors, setFieldErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const formRef = useRef(null);
  const textRef = useRef(null);

  // Start typing between the greeting and the sign-off.
  useEffect(() => {
    const t = textRef.current;
    if (!t) return;
    t.focus();
    t.setSelectionRange(replyStart(m).length, replyStart(m).length);
  }, [m]);

  const clearError = (k) => fieldErrors[k] && setFieldErrors((errs) => { const n = { ...errs }; delete n[k]; return n; });
  const showFieldErrors = (errs) => {
    setFieldErrors(errs);
    const first = REPLY_FIELDS.find((k) => errs[k]);
    requestAnimationFrame(() => formRef.current?.elements.namedItem(first)?.focus());
  };
  const invalid = (k) => (fieldErrors[k] ? { 'aria-invalid': true, 'aria-describedby': `rp-err-${k}` } : {});
  const errorFor = (k) => fieldErrors[k] && <span id={`rp-err-${k}`} className="field__error">{fieldErrors[k]}</span>;
  const close = () => { if (!busy) onClose(); };

  const submit = async (e) => {
    e.preventDefault();
    if (!emailReady) return;
    const f = new FormData(e.target);
    const body = { subject: f.get('subject').trim().replace(/\s+/g, ' '), message: f.get('message').trim(), markHandled: f.get('markHandled') === 'on' };
    const errs = checkReply(body, blank);
    if (Object.keys(errs).length) { showFieldErrors(errs); return; }
    setBusy(true);
    try {
      const saved = await api.post(`/contact/${m.id}/reply`, body);
      toast(saved.handled && !m.handled ? `Reply sent to ${m.email}. Marked as handled.` : `Reply sent to ${m.email}.`);
      onSent();
    } catch (err) {
      const details = Array.isArray(err.details) ? err.details : [];
      if (details.length && details.every((d) => REPLY_FIELDS.includes(d.field))) {
        const errs2 = {};
        details.forEach((d) => { errs2[d.field] ??= d.message; });
        showFieldErrors(errs2);
      } else {
        toast.error(err);
      }
    } finally {
      setBusy(false);
    }
  };

  const req = <span className="req" aria-hidden="true">*</span>;
  return (
    <Drawer title="Reply by email" subtitle="Fields marked * are required" onClose={close}
      footer={<><button className="btn" type="button" onClick={close} disabled={busy}>Cancel</button><button className="btn btn--primary" type="submit" form="rp-form" disabled={busy || !emailReady}><Mail /> {busy ? 'Sending…' : 'Send reply'}</button></>}>
      {!emailReady && (
        <div className="note" role="alert" style={{ marginBottom: 16 }}>
          <AlertTriangle /> <span>Email is not set up on the server (MAIL_HOST in backend/.env), so replies can't be sent yet. Reply by phone or WhatsApp for now.</span>
        </div>
      )}
      <form id="rp-form" ref={formRef} className="form-grid" onSubmit={submit} noValidate>
        <div className="field span-2"><span className="field__label">To</span>
          <p className="reply-to"><strong>{m.name}</strong> <span>&lt;{m.email}&gt;</span></p>
        </div>
        <div className="field span-2"><label htmlFor="rp-s">Subject{req}</label>
          <input id="rp-s" name="subject" className="input" required maxLength={SUBJECT_MAX} defaultValue={`Re: ${m.subject || `Your message to the ${ORG}`}`} onChange={() => clearError('subject')} {...invalid('subject')} />
          {errorFor('subject')}
        </div>
        <div className="field span-2"><label htmlFor="rp-m">Your reply{req}</label>
          <textarea id="rp-m" ref={textRef} name="message" className="textarea" rows={11} required maxLength={REPLY_MAX} defaultValue={blank} onChange={() => clearError('message')} {...invalid('message')} />
          {errorFor('message')}
          <span className="field__hint">Sent from the Bar office email address. Their message is added below your reply.</span>
        </div>
        <div className="field span-2"><span className="field__label">Their message · {fmtDate(m.createdAt.slice(0, 10))} at {m.createdAt.slice(11)}</span>
          <blockquote className="reply-quote">{m.subject && <strong>{m.subject}</strong>}{m.message}</blockquote>
        </div>
        {!m.handled && <label className="check span-2"><input type="checkbox" name="markHandled" defaultChecked /> Mark this message handled after sending</label>}
      </form>
    </Drawer>
  );
}

function Message({ m, busy, onToggle, onReply }) {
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
        {m.email && <button type="button" className="btn btn--sm" onClick={() => onReply(m)}><Reply /> Reply by email</button>}
        {m.email && <span className="msg__email"><Mail /> {m.email}</span>}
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
  const [replying, setReplying] = useState(null);
  const dq = useDebounced(q.trim());
  const list = useApi(`/contact${qs({ status: tab === 'all' ? '' : tab, q: dq, page })}`);
  const counts = list.data?.counts;
  useEffect(() => setPage(1), [tab, dq]);
  // Marking the last message on a page handled empties it: step back a page.
  useEffect(() => { if (list.data && !list.data.items.length && page > 1) setPage((p) => p - 1); }, [list.data, page]);

  const changed = () => {
    list.reload();
    window.dispatchEvent(new Event('dba:messages-changed')); // updates the menu counter
  };

  const toggle = async (m) => {
    setBusy(m.id);
    try {
      await api.patch(`/contact/${m.id}`, { handled: !m.handled });
      toast(m.handled ? 'Moved back to new messages.' : 'Marked as handled.');
      changed();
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
                  {d.items.map((m) => <Message key={m.id} m={m} busy={busy === m.id} onToggle={toggle} onReply={setReplying} />)}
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
      {replying && <ReplyForm m={replying} emailReady={list.data?.emailReady !== false} onClose={() => setReplying(null)} onSent={() => { setReplying(null); changed(); }} />}
    </>
  );
}
