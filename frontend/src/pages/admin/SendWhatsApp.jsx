import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Info, Loader2, MessageCircle, Paperclip, Play, QrCode as QrIcon, RotateCcw, Search, Send, Smartphone, Square, Unlink, User, Users, X } from 'lucide-react';
import { api, formData, qs, useApi } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { adv } from '../../lib/format';
import { splitMobiles } from '../../lib/mobiles';
import { PersonPhoto } from '../../components/PersonCard';
import QrCode from '../../components/QrCode';
import { AppHead, Async, Drawer, ErrorState, Loading, useConfirm, useToast } from '../../components/ui';

// Messages from the Bar office's own WhatsApp number, linked by QR code (backend/src/services/whatsappWeb.js).
// Notices on the website, by email and on the WhatsApp Channel are on their own page (Announcements.jsx).

const MAX_TEXT = 4000; // the API's limits
const MAX_FILE_MB = 5;
const MAX_NUMBERS = 500;
const STILL_OPEN_MS = 30_000; // tells the server the page is still open, so the connection stays on

const peopleText = (n) => `${n} ${n === 1 ? 'person' : 'people'}`;
const numbersText = (n) => `${n} ${n === 1 ? 'number' : 'numbers'}`;
const prettyMobile = (m) => `+91 ${m.slice(0, 5)} ${m.slice(5)}`;
const groupsText = (n) => `${n} ${n === 1 ? 'group' : 'groups'}`;
const connecting = (c) => ['STARTING', 'QR', 'CONNECTING'].includes(c.state);
const isSending = (s) => s.status === 'SENDING';
const anySending = (d) => d.items.some(isSending);
const leftOf = (s) => s.waiting + s.failed;

const SEND_STATUS = {
  SENDING: ['Sending…', 'info'], SENT: ['Sent', 'ok'], PARTIAL: ['Partly sent', 'warn'], FAILED: ['Not sent', 'bad'], STOPPED: ['Stopped', 'warn'],
};
const PERSON_STATUS = {
  WAITING: ['Waiting', 'ink'], SENT: ['Sent', 'ok'], NO_WHATSAPP: ['Not on WhatsApp', 'warn'], FAILED: ['Failed', 'bad'],
};
const Badge = ({ of: [label, tone], title }) => <span className={`badge badge--${tone}`} title={title || undefined}>{label}</span>;

/** "about 2 minutes" for a number of messages, sent one after the other. */
function timeFor(count, gapSeconds) {
  const minutes = Math.ceil((count * (gapSeconds + 2)) / 60);
  return minutes <= 1 ? 'about a minute' : `about ${minutes} minutes`;
}

/** WhatsApp's own formatting, for the preview: *bold*, _italic_ and ~struck~. */
const formatted = (text) => text.split(/(\*[^*\n]+\*|_[^_\n]+_|~[^~\n]+~)/).map((part, i) => {
  if (i % 2 === 0) return part;
  const Tag = { '*': 'b', _: 'i', '~': 's' }[part[0]];
  return <Tag key={i}>{part.slice(1, -1)}</Tag>;
});

function useDebounced(value, ms = 300) {
  const [v, setV] = useState(value);
  useEffect(() => { const t = setTimeout(() => setV(value), ms); return () => clearTimeout(t); }, [value, ms]);
  return v;
}

/** The office's WhatsApp: connect it by QR code, see that it is on, or unlink it. */
function Connection({ conn }) {
  const toast = useToast();
  const confirm = useConfirm();
  const [busy, setBusy] = useState(false);
  const c = conn.data;

  const run = async (path, said) => {
    setBusy(true);
    try { conn.setData(await api.post(`/admin/whatsapp/${path}`)); if (said) toast(said); } catch (err) { toast.error(err); } finally { setBusy(false); }
  };
  const connect = () => run('connect');
  const newCode = async () => { await run('unlink'); await run('connect'); };
  const unlink = async () => {
    if (await confirm({ title: 'Unlink this WhatsApp?', message: 'The website can no longer send from this number until you scan the QR code again. Messages already sent stay.', confirmLabel: 'Unlink', danger: true })) run('unlink', 'WhatsApp unlinked.');
  };

  // Linked before: connect again by itself, without a QR code, when the page opens or after the server restarted.
  const tried = useRef(false);
  useEffect(() => {
    if (c?.state === 'READY') tried.current = false;
    if (tried.current || c?.state !== 'OFF' || !c.saved) return;
    tried.current = true;
    connect();
  });

  if (!c) return conn.error ? <ErrorState error={conn.error} onRetry={conn.reload} /> : <Loading />;

  if (c.state === 'READY') {
    return (
      <div className="wa-link wa-link--on">
        <CheckCircle2 />
        <div><strong>WhatsApp is connected</strong><span>Messages go from {c.number ? <b className="mono">{c.number}</b> : 'the linked number'}{c.name ? ` (${c.name})` : ''}.</span></div>
        <button type="button" className="btn btn--sm" disabled={busy} onClick={unlink}><Unlink /> {busy ? 'Unlinking…' : 'Unlink'}</button>
      </div>
    );
  }
  if (c.state === 'QR') {
    return (
      <div className="wa-scan">
        <QrCode text={c.qr} label="WhatsApp QR code to link this website" size={232} />
        <div>
          <h4>Scan this QR code with the office phone</h4>
          <ol>
            <li>Open <b>WhatsApp</b> on the phone.</li>
            <li>Android: tap <b>⋮</b> at the top. iPhone: tap <b>Settings</b>.</li>
            <li>Tap <b>Linked devices</b>, then <b>Link a device</b>.</li>
            <li>Point the camera at this code.</li>
          </ol>
          <p className="field__hint">The code changes by itself every few seconds. You scan it only once.</p>
        </div>
      </div>
    );
  }
  if (connecting(c)) {
    return (
      <div className="wa-link">
        <Loader2 className="spin" />
        <div><strong>{c.state === 'STARTING' ? 'Starting WhatsApp…' : `Connecting…${c.percent ? ` ${c.percent}%` : ''}`}</strong><span>{c.state === 'STARTING' ? 'This can take a minute or two.' : 'WhatsApp is loading its chats. The first time can take a few minutes.'}</span></div>
      </div>
    );
  }
  return (
    <div className="wa-link">
      <Smartphone />
      <div>
        <strong>WhatsApp is not connected</strong>
        <span>{c.error || (c.saved ? `It was linked to ${c.number || 'the office phone'}.` : 'Link the Bar office’s WhatsApp number once, by scanning a QR code.')}</span>
      </div>
      <div className="toolbar" style={{ flex: 'none' }}>
        {c.error && c.saved && <button type="button" className="btn" disabled={busy} onClick={newCode}><QrIcon /> New QR code</button>}
        <button type="button" className="btn btn--whatsapp" disabled={busy} onClick={connect}><MessageCircle /> {c.error ? 'Try again' : 'Connect WhatsApp'}</button>
      </div>
    </div>
  );
}

/** Search approved members and add them one by one. `chosen`: [{ id, name }] */
function MemberPicker({ chosen, onChange }) {
  const [q, setQ] = useState('');
  const dq = useDebounced(q.trim());
  const found = useApi(dq.length >= 2 ? `/admin/members${qs({ status: 'APPROVED', q: dq, pageSize: 8 })}` : null);
  const items = (found.data?.items ?? []).filter((m) => !chosen.some((c) => c.id === m.id));
  return (
    <div className="field span-2">
      <label htmlFor="w-q">Choose members</label>
      {chosen.length > 0 && (
        <div className="toolbar">
          {chosen.map((m) => <button type="button" key={m.id} className="chip" aria-label={`Remove ${adv(m.name)}`} onClick={() => onChange(chosen.filter((c) => c.id !== m.id))}>{adv(m.name)} <X size={14} /></button>)}
        </div>
      )}
      <div className="input-icon"><Search /><input id="w-q" className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, enrolment no. or mobile" autoComplete="off" /></div>
      {dq.length >= 2 && found.data && (
        <ul className="wa-found">
          {items.map((m) => (
            <li key={m.id}>
              <button type="button" disabled={!m.phone} onClick={() => { onChange([...chosen, { id: m.id, name: m.name }]); setQ(''); }}>
                <PersonPhoto name={m.name} photo={m.photo} className="mini-portrait" />
                <span><b>{adv(m.name)}</b><span className="mono">{m.phone || 'No mobile number'}</span></span>
              </button>
            </li>
          ))}
          {!items.length && <li className="muted">{found.loading ? 'Searching…' : 'No other member matches.'}</li>}
        </ul>
      )}
      {found.error && <span className="field__error">{found.error.message}</span>}
    </div>
  );
}

/**
 * Mobile numbers as tags: type one and press Enter, a space or a comma, or paste a whole list. `items`: the tags,
 * { text, mobile } with mobile null for one that is not a mobile number (shown in red; click it to correct it).
 * `draft`: what is typed in the box and not added yet; the page counts and sends it too, so it is never left out
 * (it is not turned into a tag when the box loses focus: the box would grow and move the Send button under the click).
 */
function NumberPicker({ items, onChange, draft, onDraft, count, invalid }) {
  const box = useRef(null);
  const [note, setNote] = useState('');
  const wrong = items.filter((i) => !i.mobile);

  const add = (text, keep = items) => {
    const next = [...keep];
    let twice = 0;
    for (const piece of splitMobiles(text)) {
      if (piece.mobile && next.some((i) => i.mobile === piece.mobile)) twice += 1;
      else next.push(piece);
    }
    onChange(next);
    onDraft('');
    setNote(twice ? `${numbersText(twice)} ${twice === 1 ? 'was' : 'were'} already in the list.` : '');
  };
  const edit = (i) => { // a tag back into the box, to correct it (what was typed there becomes a tag first)
    add(draft, items.filter((_, k) => k !== i));
    onDraft(items[i].text);
    setNote('');
    box.current?.focus();
  };
  const remove = (i) => { onChange(items.filter((_, k) => k !== i)); setNote(''); box.current?.focus(); };

  const onKeyDown = (e) => {
    if ((e.key === 'Enter' || e.key === ',' || e.key === ';') && draft.trim()) { e.preventDefault(); add(draft); }
    else if (e.key === 'Enter') e.preventDefault();
    else if (e.key === 'Backspace' && !draft && items.length) { e.preventDefault(); edit(items.length - 1); }
  };
  const onType = (value) => {
    const pieces = splitMobiles(value);
    // a comma or a new line, or a space after whole numbers: they become tags ("98765 " waits for the rest)
    if (/[\n,;]/.test(value) || (/\s$/.test(value) && pieces.length && pieces.every((p) => p.mobile))) add(value);
    else { onDraft(value); setNote(''); }
  };
  const onPaste = (e) => { // a list: every number in it becomes a tag at once
    const text = e.clipboardData.getData('text');
    if (!/[\n,;]/.test(text.trim()) && splitMobiles(text).length < 2) return; // one number: typed into the box as usual
    e.preventDefault();
    add(`${draft}\n${text}`);
  };
  const typed = splitMobiles(draft);
  const typedWrong = typed.filter((p) => !p.mobile).map((p) => `“${p.text}”`);

  return (
    <div className="field span-2">
      <div className="wa-numbers__head">
        <label htmlFor="w-n" className="field__label">Mobile numbers</label>
        {items.length > 0 && (
          <span><b>{numbersText(count)}</b> <button type="button" className="link-btn" onClick={() => { onChange([]); onDraft(''); setNote(''); }}>Clear all</button></span>
        )}
      </div>
      <div className={`wa-numbers${invalid ? ' is-invalid' : ''}`} onClick={(e) => { if (e.target === e.currentTarget) box.current?.focus(); }}>
        {items.map((it, i) => (it.mobile ? (
          <span key={`${it.mobile}-${i}`} className="wa-number">
            {prettyMobile(it.mobile)}
            <button type="button" aria-label={`Remove ${prettyMobile(it.mobile)}`} onClick={() => remove(i)}><X /></button>
          </span>
        ) : (
          <span key={`${it.text}-${i}`} className="wa-number wa-number--bad">
            <button type="button" className="wa-number__fix" title="Not a 10-digit mobile number. Click to correct it." onClick={() => edit(i)}>{it.text}</button>
            <button type="button" aria-label={`Remove ${it.text}`} onClick={() => remove(i)}><X /></button>
          </span>
        )))}
        <input ref={box} id="w-n" className="wa-numbers__input" inputMode="tel" autoComplete="off" spellCheck={false}
          value={draft} onChange={(e) => onType(e.target.value)} onKeyDown={onKeyDown} onPaste={onPaste}
          placeholder={items.length ? 'Add another number' : 'Type a mobile number and press Enter'} aria-invalid={invalid || undefined} aria-describedby="w-n-note" />
      </div>
      <span id="w-n-note">
        {wrong.length > 0 && <span className="field__error">{wrong.length === 1 ? 'The number in red is' : `${wrong.length} numbers in red are`} not a 10-digit mobile number. Click it to correct it, or × to remove it.</span>}
        {count > MAX_NUMBERS && <span className="field__error">Use at most {MAX_NUMBERS} numbers for one message.</span>}
        {typedWrong.length > 0 && (typed.length === 1
          ? <span className="field__hint">Not a full 10-digit mobile number yet.</span>
          : <span className="field__error">{typedWrong.join(', ')} {typedWrong.length === 1 ? 'is' : 'are'} not a 10-digit mobile number.</span>)}
        {note && <span className="field__hint">{note}</span>}
        <span className="field__hint">Press Enter or a space after each number, or paste a whole list (from Excel, or one on each line). +91 is added for you, and a number added twice gets the message once.</span>
      </span>
    </div>
  );
}

/** The WhatsApp groups of the linked number, to tick the ones to send to. `chosen`: their ids. */
function GroupPicker({ groups, ready, chosen, onChange }) {
  const toast = useToast();
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const refresh = async () => {
    setBusy(true);
    try {
      const d = await api.get('/admin/whatsapp/groups?refresh=1');
      groups.setData(d);
      onChange(chosen.filter((id) => d.items.some((g) => g.id === id && g.canSend)));
      toast(`${groupsText(d.items.length)} found.`);
    } catch (err) { toast.error(err); } finally { setBusy(false); }
  };
  if (!ready) return <div className="field span-2"><span className="field__hint">Connect WhatsApp to see its groups here.</span></div>;
  return (
    <div className="field span-2" role="group" aria-labelledby="w-groups">
      <div className="wa-groups__head">
        <span className="field__label" id="w-groups">WhatsApp groups of this number</span>
        <button type="button" className="btn btn--ghost btn--sm" disabled={busy || groups.loading} onClick={refresh}><RotateCcw className={busy ? 'spin' : undefined} /> {busy ? 'Refreshing…' : 'Refresh list'}</button>
      </div>
      <Async state={groups} loading={<Loading inline label="Getting the groups from WhatsApp…" />}>
        {({ items }) => {
          const words = q.trim().toLowerCase();
          const shown = items.filter((g) => g.name.toLowerCase().includes(words));
          if (!items.length) return <span className="field__hint">This number is not in any WhatsApp group yet. Add it to a group on the phone, then click Refresh list.</span>;
          return (
            <>
              {items.length > 8 && <div className="input-icon"><Search /><input className="input input--sm" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search groups" aria-label="Search groups" autoComplete="off" /></div>}
              <ul className="wa-found wa-found--list">
                {shown.map((g) => (
                  <li key={g.id}>
                    <label className={g.canSend ? undefined : 'is-off'}>
                      <input type="checkbox" checked={chosen.includes(g.id)} disabled={!g.canSend} onChange={(e) => onChange(e.target.checked ? [...chosen, g.id] : chosen.filter((id) => id !== g.id))} />
                      <span><b>{g.name}</b><span>{peopleText(g.people)}{g.canSend ? '' : ' · only admins can send here'}</span></span>
                    </label>
                  </li>
                ))}
                {!shown.length && <li className="muted">No group matches this search.</li>}
              </ul>
            </>
          );
        }}
      </Async>
    </div>
  );
}

function Composer({ ready, onSent }) {
  const toast = useToast();
  const confirm = useConfirm();
  const { can } = useAuth();
  const meta = useApi('/admin/whatsapp/audiences');
  const groups = useApi(ready ? '/admin/whatsapp/groups' : null);
  const [kind, setKind] = useState('members'); // members | groups | number
  const [pick, setPick] = useState('all'); // of the members: a group of them, or 'selected'
  const [chosen, setChosen] = useState([]);
  const [groupIds, setGroupIds] = useState([]);
  const [numbers, setNumbers] = useState([]); // the mobile numbers added as tags (NumberPicker)
  const [draft, setDraft] = useState(''); // a number typed and not added yet
  const [text, setText] = useState('');
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);

  const to = kind === 'members' ? pick : kind;
  const audiences = meta.data?.audiences ?? [];
  const audience = audiences.find((a) => a.id === to);
  const chosenGroups = (groups.data?.items ?? []).filter((g) => groupIds.includes(g.id));
  const typed = [...numbers, ...splitMobiles(draft)];
  const mobiles = [...new Set(typed.filter((n) => n.mobile).map((n) => n.mobile))];
  const wrong = typed.filter((n) => !n.mobile);
  const tooMany = mobiles.length > MAX_NUMBERS;
  const count = to === 'selected' ? chosen.length : to === 'groups' ? chosenGroups.length : to === 'number' ? mobiles.length : audience?.count ?? 0;
  const countText = to === 'groups' ? groupsText(count) : to === 'number' ? numbersText(count) : peopleText(count);
  const numbersWrong = to === 'number' && (wrong.length > 0 || tooMany);

  const pickFile = (e) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    if (!/\.(pdf|jpe?g|png)$/i.test(f.name)) toast.error('Choose a PDF, JPG or PNG file.');
    else if (f.size > MAX_FILE_MB * 1024 * 1024) toast.error(`The file is too large. Use one up to ${MAX_FILE_MB} MB.`);
    else setFile(f);
  };

  const send = async () => {
    const name = to === 'number' && count === 1 ? prettyMobile(mobiles[0]) : to === 'selected' && count === 1 ? adv(chosen[0].name) : to === 'groups' ? (count === 1 ? `the group “${chosenGroups[0].name}”` : countText) : countText;
    const seenBy = to === 'groups' ? ` ${peopleText(chosenGroups.reduce((n, g) => n + g.people, 0))} can see it there.` : '';
    const message = `It goes to ${name} now${count > 1 ? `, one after the other. This takes ${timeFor(count, meta.data?.gapSeconds ?? 6)}` : ''}.${seenBy} Sent messages cannot be taken back from here.${count > 50 ? ' Sending to this many people makes it more likely that WhatsApp blocks the number.' : ''}`;
    if (!(await confirm({ title: 'Send on WhatsApp?', message, confirmLabel: 'Send now' }))) return;
    setBusy(true);
    try {
      await api.post('/admin/whatsapp/sends', formData({ text: text.trim(), audience: to, members: to === 'selected' ? chosen.map((m) => m.id) : undefined, groups: to === 'groups' ? groupIds : undefined, numbers: to === 'number' ? mobiles : undefined, file }));
      toast(`Sending to ${name}.`);
      setText('');
      setFile(null);
      setChosen([]);
      setGroupIds([]);
      setNumbers([]);
      setDraft('');
      onSent();
    } catch (err) { toast.error(err); } finally { setBusy(false); }
  };

  return (
    <div className="composer">
      <div className="card">
        <div className="card__head"><h3>New message</h3></div>
        <div className="card__pad form-grid">
          <div className="field span-2"><span className="field__label">Send to</span>
            <div className="toolbar" role="group" aria-label="Send to">
              <button type="button" className="chip" aria-pressed={kind === 'members'} onClick={() => setKind('members')}><User size={15} /> Members</button>
              <button type="button" className="chip" aria-pressed={kind === 'groups'} onClick={() => setKind('groups')}><Users size={15} /> WhatsApp groups{groups.data ? ` (${groups.data.items.length})` : ''}</button>
              <button type="button" className="chip" aria-pressed={kind === 'number'} onClick={() => setKind('number')}><Smartphone size={15} /> Mobile numbers</button>
            </div>
          </div>
          {kind === 'members' && (
            <div className="field span-2">
              <label htmlFor="w-to">Which members</label>
              <select id="w-to" className="select" value={pick} onChange={(e) => setPick(e.target.value)}>
                {!audiences.length && <option value="all">{meta.error ? 'Could not load the members' : 'Loading…'}</option>}
                {audiences.map((a) => <option key={a.id} value={a.id}>{a.label} ({a.count})</option>)}
                {can('members.view') && <option value="selected">Choose members one by one…</option>}
              </select>
              {audience && !audience.count && <span className="field__hint">There is nobody here yet. Only approved members with a mobile number are counted.</span>}
            </div>
          )}
          {kind === 'groups' && <GroupPicker groups={groups} ready={ready} chosen={groupIds} onChange={setGroupIds} />}
          {to === 'number' && (
            <NumberPicker items={numbers} onChange={setNumbers} draft={draft} onDraft={setDraft} count={mobiles.length} invalid={numbers.some((n) => !n.mobile) || tooMany} />
          )}
          {to === 'selected' && <MemberPicker chosen={chosen} onChange={setChosen} />}
          <div className="field span-2">
            <label htmlFor="w-t">Message</label>
            <textarea id="w-t" className="textarea" rows={8} maxLength={MAX_TEXT} value={text} onChange={(e) => setText(e.target.value)} placeholder="Write the message. Put *stars* around words to make them bold." />
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
              <label className="btn btn--ghost btn--sm" style={{ cursor: 'pointer' }}>
                <input type="file" accept=".pdf,.jpg,.jpeg,.png" className="sr-only" onChange={pickFile} />
                <Paperclip /> {file ? file.name : 'Attach PDF or photo (optional)'}
              </label>
              {file && <button type="button" className="btn btn--ghost btn--icon btn--sm" style={{ width: 34 }} aria-label="Remove attachment" onClick={() => setFile(null)}><X /></button>}
              <span className="field__hint mono" style={{ marginLeft: 'auto' }}>{text.length} / {MAX_TEXT}</span>
            </div>
          </div>
          <div className="note span-2"><Info /><span>This is <b>not an official WhatsApp service</b>, and WhatsApp can block a number that sends many messages this way. Use a separate office number, not a personal one, and send only what members expect. For many people, one message to a WhatsApp group, email or the WhatsApp Channel is safer than a message to each.</span></div>
        </div>
        <div className="drawer__foot" style={{ borderRadius: '0 0 var(--r-lg) var(--r-lg)' }}>
          {!ready && <span className="field__hint" style={{ marginRight: 'auto' }}>Connect WhatsApp first.</span>}
          <button type="button" className="btn btn--whatsapp" disabled={!ready || busy || !count || numbersWrong || (!text.trim() && !file)} onClick={send}>
            <Send /> {busy ? 'Sending…' : count > 1 ? `Send to ${countText}` : 'Send'}
          </button>
        </div>
      </div>

      <div style={{ position: 'sticky', top: 84 }}>
        <div className="field__label" style={{ textAlign: 'center', marginBottom: 12 }}>Preview</div>
        <div className="phone">
          <div className="phone__bar"><span className="avatar">DBA</span><div><strong>DBA SAS Nagar</strong><span>WhatsApp</span></div></div>
          <div className="phone__body">
            <div className="bubble">
              {file && <div className="wa-file"><Paperclip size={14} /> {file.name}</div>}
              {text.trim() ? formatted(text.trim()) : !file && 'Your message…'}
              <time>{new Date().toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}</time>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function SendDrawer({ id, ready, onClose, onChanged }) {
  const toast = useToast();
  const confirm = useConfirm();
  const q = useApi(`/admin/whatsapp/sends/${id}`, { refreshWhile: isSending });
  const [busy, setBusy] = useState(false);
  const s = q.data;
  const run = async (what, said) => {
    setBusy(true);
    try { await api.post(`/admin/whatsapp/sends/${id}/${what}`); toast(said); q.reload(); onChanged(); } catch (err) { toast.error(err); } finally { setBusy(false); }
  };
  const resume = async () => {
    const message = `It goes to the ${leftOf(s)} who did not get it.${s.failed ? ' For those marked “Failed”, check on the phone first: some may have got it.' : ''}`;
    if (await confirm({ title: 'Send to the rest?', message, confirmLabel: 'Send now' })) run('resume', `Sending to the remaining ${leftOf(s)}.`);
  };
  return (
    <Drawer title="WhatsApp message" subtitle={s && `${s.at}${s.by ? ` · by ${s.by}` : ''}`} onClose={onClose}
      footer={s && (isSending(s)
        ? <button type="button" className="btn" disabled={busy} onClick={() => run('stop', 'Stopping after the current message.')}><Square /> Stop sending</button>
        : leftOf(s) > 0 && <button type="button" className="btn btn--whatsapp" disabled={busy || !ready} title={ready ? undefined : 'Connect WhatsApp first.'} onClick={resume}><Play /> Send to the rest ({leftOf(s)})</button>)}>
      <Async state={q}>
        {() => (
          <div className="grid" style={{ gap: 16 }}>
            {s.text && <p style={{ whiteSpace: 'pre-line', margin: 0, overflowWrap: 'anywhere' }}>{formatted(s.text)}</p>}
            {s.fileName && <p className="muted" style={{ margin: 0, overflowWrap: 'anywhere' }}><Paperclip size={14} /> {s.fileName}</p>}
            <p style={{ margin: 0 }}><Badge of={SEND_STATUS[s.status]} /> <span className="muted">{s.sent} of {s.recipients} sent · {s.audience}</span></p>
            {s.error && <div className="note"><Info /><span>{s.error}</span></div>}
            <div className="table-wrap">
              <table className="table table--stack">
                <thead><tr><th>{s.people.some((p) => p.group) ? 'Group' : 'Person'}</th><th>Status</th></tr></thead>
                <tbody>
                  {s.people.map((p) => (
                    <tr key={p.id}>
                      <td data-label=""><span className="strong">{p.name}</span>{p.group ? <span className="sub">WhatsApp group</span> : <span className="sub mono">{p.mobile}</span>}</td>
                      <td data-label="Status"><Badge of={PERSON_STATUS[p.status]} />{(p.error || p.at) && <span className="sub">{p.error || p.at}</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Async>
    </Drawer>
  );
}

function SentMessages({ list, page, setPage, onOpen }) {
  return (
    <div className="card">
      <div className="card__head"><h3>Sent messages</h3></div>
      <Async state={list}>
        {(d) => (d.items.length === 0 ? <div className="empty"><p>Nothing sent yet. Messages you send will appear here.</p></div> : (
          <>
            <div className="table-wrap">
              <table className="table table--stack">
                <thead><tr><th>Date</th><th>Message</th><th>Sent to</th><th className="right">Sent</th><th>Status</th></tr></thead>
                <tbody>
                  {d.items.map((s) => (
                    <tr key={s.id} onClick={() => onOpen(s.id)} style={{ cursor: 'pointer' }}>
                      <td data-label="Date" className="mono">{s.at}</td>
                      <td data-label="Message"><button type="button" className="row-link wa-clip" onClick={(e) => { e.stopPropagation(); onOpen(s.id); }}>{s.text || s.fileName}</button>{s.by && <span className="sub">by {s.by}</span>}</td>
                      <td data-label="Sent to">{s.audience}</td>
                      <td data-label="Sent" className="right mono">{s.sent} / {s.recipients}</td>
                      <td data-label="Status"><Badge of={SEND_STATUS[s.status]} title={s.error} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {d.pages > 1 && (
              <div className="pagination">
                <span>Page {d.page} of {d.pages} · {d.total} messages</span>
                <span style={{ display: 'flex', gap: 6 }}>
                  <button type="button" className="btn btn--sm" disabled={page <= 1 || list.loading} onClick={() => setPage((p) => p - 1)}>Previous</button>
                  <button type="button" className="btn btn--sm" disabled={page >= d.pages || list.loading} onClick={() => setPage((p) => p + 1)}>Next</button>
                </span>
              </div>
            )}
          </>
        ))}
      </Async>
    </div>
  );
}

export default function SendWhatsApp() {
  const conn = useApi('/admin/whatsapp/connection', { refreshWhile: connecting });
  const [page, setPage] = useState(1);
  const list = useApi(`/admin/whatsapp/sends${qs({ page })}`, { refreshWhile: anySending });
  const [openId, setOpenId] = useState(null);
  const ready = conn.data?.state === 'READY';

  const { reload } = conn;
  useEffect(() => { const t = setInterval(reload, STILL_OPEN_MS); return () => clearInterval(t); }, [reload]);

  return (
    <>
      <AppHead title="Send to WhatsApp" sub="Send a WhatsApp message to members, WhatsApp groups or mobile numbers from the Bar office’s own number." />
      <div className="grid">
        <div className="card card__pad"><Connection conn={conn} /></div>
        <Composer ready={ready} onSent={() => { setPage(1); list.reload(); }} />
        <SentMessages list={list} page={page} setPage={setPage} onOpen={setOpenId} />
      </div>
      {openId && <SendDrawer id={openId} ready={ready} onClose={() => setOpenId(null)} onChanged={list.reload} />}
    </>
  );
}
