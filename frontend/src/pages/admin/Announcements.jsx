import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Clock, FileText, Globe, Info, Mail, Megaphone, MessageCircle, Paperclip, Pencil, Send, Trash2, X } from 'lucide-react';
import { api, formData, qs, useApi } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { channelMessage } from '../../lib/channel';
import { fmtDate, iso, today } from '../../lib/dates';
import { NOTICE_TAGS } from '../../config/constants';
import ChannelPost from '../../components/ChannelPost';
import { AppHead, Async, Drawer, Loading, Modal, StatusBadge, useConfirm, useToast } from '../../components/ui';

// Where a notice can go: the website, email, and the Association's free WhatsApp Channel, which is posted
// by hand (components/ChannelPost.jsx). Sending on WhatsApp through Meta's paid Business API is not used:
// its option only shows when its keys are set on the server (`live`).

const DRAFT_KEY = 'dba:notice-draft';
const BLANK = { tag: 'General', title: '', body: '', date: '' };

const members = (n) => `${n} ${n === 1 ? 'member' : 'members'}`;

const readDraft = () => {
  try { return { ...BLANK, ...JSON.parse(localStorage.getItem(DRAFT_KEY) || '{}') }; } catch { return BLANK; }
};

const CHANNEL = { WHATSAPP: 'WhatsApp', EMAIL: 'Email' };
/** "WhatsApp, email and website" from the parts that are set. */
const listOf = (parts) => parts.filter(Boolean).join(', ').replace(/, ([^,]*)$/, ' and $1');

/** Status of a broadcast, on WhatsApp or by email, in words. */
function sendStatus(b) {
  if (b.status === 'DRY_RUN') return { label: 'Recorded, not sent', tone: 'ink', title: 'WhatsApp is not connected yet — the message was recorded but not sent.' };
  if (b.status === 'SENDING') return { label: 'Sending…', tone: 'info' };
  if (b.status === 'SENT') return { label: b.channel === 'EMAIL' ? 'Sent' : 'Delivered', tone: 'ok' };
  if (b.status === 'PARTIAL') return { label: 'Partly sent', tone: 'warn', title: b.error };
  return { label: 'Failed', tone: 'bad', title: b.error };
}

/** Still going out: the list and the open notice refresh themselves until it is finished. */
const isSending = (n) => Boolean(n.broadcasts?.some((b) => b.status === 'SENDING'));
const anySending = (d) => d.items.some(isSending);

const sentOf = (b) => (b.status === 'DRY_RUN' ? `0 / ${b.recipients}` : `${b.sent} / ${b.recipients}`);

/** Where the notice stands on the WhatsApp Channel. */
const channelStatus = (c) => (c.posted
  ? { label: 'Posted', tone: 'ok', title: `${c.by ? `By ${c.by}, ` : ''}${c.at}` }
  : { label: 'Waiting to be posted', tone: 'warn', title: 'Open the notice to copy the message and post it.' });

/** One line for each place the notice was sent to (the latest time), and one for the WhatsApp Channel. */
const linesOf = (n) => [
  ...(n.channel ? [{ key: 'channel', name: 'Channel', sent: '—', ...channelStatus(n.channel) }] : []),
  ...(n.broadcasts ?? []).map((b) => ({ key: b.id, name: CHANNEL[b.channel], sent: sentOf(b), ...sendStatus(b) })),
];

function NoticeStatus({ n }) {
  const lines = linesOf(n);
  if (!lines.length) return n.onWebsite ? <StatusBadge status="Published" /> : <StatusBadge status="Draft" />;
  return lines.map((l) => (
    <div key={l.key} className="send-line"><span className={`badge badge--${l.tone}`} title={l.title}>{lines.length > 1 || l.key === 'channel' ? `${l.name}: ${l.label}` : l.label}</span></div>
  ));
}

/** An audience with how many people it reaches: by email, or on WhatsApp through the API. */
const audienceLabel = (a, wa, email) => `${a.label} (${wa && email ? `${a.count} WhatsApp · ${a.emailCount} email` : wa ? a.count : a.emailCount})`;

export default function Announcements() {
  const toast = useToast();
  const { can } = useAuth();
  const canRes = can('notices.resolution');
  const canWa = can('whatsapp.send'); // the WhatsApp Channel, and email to members
  const tags = NOTICE_TAGS.filter((t) => t !== 'Resolution' || canRes);

  const meta = useApi('/notices/audiences');
  const [page, setPage] = useState(1);
  const list = useApi(`/notices${qs({ all: 1, page, pageSize: 15 })}`, { refreshWhile: anySending });

  const [draft, setDraft] = useState(readDraft);
  const { tag, title, body, date } = draft;
  const set = (k) => (v) => setDraft((d) => ({ ...d, [k]: v }));
  const [file, setFile] = useState(null);
  const [aud, setAud] = useState('all');
  const [web, setWeb] = useState(true);
  const [channelPick, setChannelPick] = useState(null); // null: not touched — on once the channel's link is saved
  const [wa, setWa] = useState(false);
  const [email, setEmail] = useState(false); // off until chosen: it goes out at once, to every member
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [openId, setOpenId] = useState(null);
  const [posting, setPosting] = useState(null); // the notice just published, to post on the channel

  useEffect(() => { if (!canWa) { setWa(false); setEmail(false); } }, [canWa]);
  useEffect(() => { if (tag === 'Resolution' && !canRes) set('tag')('General'); }, [tag, canRes]);

  const audiences = meta.data?.audiences ?? [];
  const live = Boolean(meta.data?.whatsappLive);
  const channelUrl = meta.data?.channelUrl;
  const siteUrl = meta.data?.siteUrl ?? '';
  const channel = canWa && (channelPick ?? Boolean(channelUrl));
  const mailReady = Boolean(meta.data?.emailReady);
  const { count = 0, emailCount = 0 } = audiences.find((a) => a.id === aud) ?? {};
  // A channel with nobody to send to in this group is left out: then the notice only goes on the website.
  const sendWa = wa && live && count > 0;
  const sendEmail = email && mailReady && emailCount > 0;
  const nobody = Boolean(meta.data) && (wa || email) && !sendWa && !sendEmail;
  const contact = wa && email ? 'a mobile number or an email address' : email ? 'an email address' : 'a mobile number';
  const toText = listOf([sendWa && `WhatsApp to ${members(count)}`, sendEmail && `email to ${members(emailCount)}`, web && 'website notice board', channel && 'WhatsApp Channel (you post it in the next step)']);
  const ready = title.trim() && body.trim() && (web || channel || sendWa || sendEmail);

  const saveDraft = () => {
    try { localStorage.setItem(DRAFT_KEY, JSON.stringify(draft)); toast('Draft saved on this device.'); } catch { toast.error('Could not save the draft in this browser.'); }
  };

  const send = async () => {
    setBusy(true);
    try {
      const fields = { tag, title: title.trim(), body: body.trim(), date: date || undefined, onWebsite: web, viaChannel: channel, viaWhatsApp: sendWa, viaEmail: sendEmail, audience: aud };
      const res = await api.post('/notices', file ? formData({ ...fields, attachment: file }) : fields);
      const b = res.broadcast;
      const done = listOf([
        web && 'published on the website',
        b && `being sent to ${members(b.recipients)} on WhatsApp`,
        res.emailBroadcast && `being emailed to ${members(res.emailBroadcast.recipients)}`,
      ]);
      toast(`${res.no} ${done || 'saved'}.`);
      if (res.channel) setPosting(res);
      setConfirm(false);
      setDraft(BLANK);
      setFile(null);
      try { localStorage.removeItem(DRAFT_KEY); } catch { /* ignore */ }
      setPage(1);
      list.reload();
    } catch (err) {
      toast.error(err);
    } finally {
      setBusy(false);
    }
  };

  // The message as it will look on the channel; the number and links are made when it is published.
  const [previewTitle, ...previewText] = channelMessage(
    { tag, title: title || 'Notice title', body: body || 'The text of the notice…', date: date || iso(today()) },
    { url: web ? 'dbasasnagar…/notices/…' : null, pdfUrl: file ? file.name : null },
  ).split('\n');

  return (
    <>
      <AppHead title="Send WhatsApp / Notice" sub="Compose once — publish on the website notice board, email members and post on the WhatsApp Channel." />

      <div className="composer">
        <div className="grid">
          <div className="card">
            <div className="card__head"><h3>New announcement</h3></div>
            <div className="card__pad form-grid">
              <div className="field span-2"><span className="field__label">Type</span>
                <div className="toolbar" role="group" aria-label="Type">{tags.map((t) => <button type="button" key={t} className="chip" aria-pressed={tag === t} onClick={() => set('tag')(t)}>{t}</button>)}</div>
              </div>
              <div className="field span-2"><label htmlFor="a-t">Title</label><input id="a-t" className="input" maxLength={200} value={title} onChange={(e) => set('title')(e.target.value)} placeholder="e.g. Annual General Meeting on 19 December" /></div>
              <div className="field span-2">
                <label htmlFor="a-b">Message</label>
                <textarea id="a-b" className="textarea" rows={8} maxLength={10000} value={body} onChange={(e) => set('body')(e.target.value)} placeholder="Full text of the notice, as it should appear on the website." />
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                  <label className="btn btn--ghost btn--sm" style={{ cursor: 'pointer' }}>
                    <input type="file" accept="application/pdf" className="sr-only" onChange={(e) => { setFile(e.target.files?.[0] || null); e.target.value = ''; }} />
                    <Paperclip /> {file ? file.name : 'Attach PDF (optional)'}
                  </label>
                  {file && <button type="button" className="btn btn--ghost btn--icon btn--sm" style={{ width: 34 }} aria-label="Remove attachment" onClick={() => setFile(null)}><X /></button>}
                  <span className="field__hint mono" style={{ marginLeft: 'auto' }}>{body.length} / 10000</span>
                </div>
              </div>
              <div className="field"><label htmlFor="a-aud">{live ? 'Send to' : 'Send email to'}</label>
                <select id="a-aud" className="select" value={aud} onChange={(e) => setAud(e.target.value)} disabled={!wa && !email} title={wa || email ? undefined : 'Tick Email below to choose who gets it.'}>
                  {meta.loading && !audiences.length && <option>Loading…</option>}
                  {audiences.map((a) => <option key={a.id} value={a.id}>{audienceLabel(a, wa, email)}</option>)}
                </select>
                {nobody && (
                  <span className="field__hint">{aud === 'all' ? 'There are no members to send to yet.' : 'There is nobody in this group yet.'} Only approved members with {contact} are counted.{can('members.view') && <> <Link to="/admin/members">Open Members</Link></>}</span>
                )}
              </div>
              <div className="field"><label htmlFor="a-when">Notice date</label>
                <input id="a-when" type="date" className="input" value={date} onChange={(e) => set('date')(e.target.value)} placeholder={iso(today())} />
                <span className="field__hint">Leave blank for today. Sent immediately.</span>
              </div>
              <div className="field span-2">
                <span className="field__label">Channels</span>
                <label className="check"><input type="checkbox" checked={web} onChange={(e) => setWeb(e.target.checked)} /> <Globe size={16} /> Publish on website notice board, and notify members who turned notifications on</label>
                <label className="check" title={canWa ? undefined : 'Only the Secretary or President can post on the WhatsApp Channel.'}>
                  <input type="checkbox" checked={channel} disabled={!canWa} onChange={(e) => setChannelPick(e.target.checked)} /> <Megaphone size={16} /> WhatsApp Channel{!canWa && ' — Secretary / President only'}
                </label>
                {live && (
                  <label className="check" title={canWa ? undefined : 'Only the Secretary or President can send WhatsApp messages.'}>
                    <input type="checkbox" checked={wa} disabled={!canWa} onChange={(e) => setWa(e.target.checked)} /> <MessageCircle size={16} /> WhatsApp to each member (WhatsApp Business API, paid)
                  </label>
                )}
                <label className="check" title={canWa ? undefined : 'Only the Secretary or President can email members.'}>
                  <input type="checkbox" checked={email} disabled={!canWa || !mailReady} onChange={(e) => setEmail(e.target.checked)} /> <Mail size={16} /> Email{!canWa ? ' — Secretary / President only' : meta.data && !mailReady ? ' — not set up on the server' : ''}
                </label>
              </div>
              {meta.error && <div className="note span-2"><Info /><span>Could not load member counts: {meta.error.message}</span></div>}
              {channel && <div className="note note--info span-2"><Megaphone /><span>After you publish, the message is ready to copy: you paste it in the WhatsApp Channel yourself. The channel is <b>public</b>, so don’t post anything meant only for members.{meta.data && !channelUrl && <> The channel’s link is not saved yet{can('settings.edit') ? <>: add it in <Link to="/admin/settings">Site Settings</Link>.</> : '; the President can add it in Site Settings.'}</>}</span></div>}
              {sendWa && <div className="note note--info span-2"><Info /><span>WhatsApp sends use a pre-approved message template: the notice title and a link to the full notice on the website. Each message counts against the provider's plan — this one will use about <b>{count}</b> {count === 1 ? 'conversation' : 'conversations'}.</span></div>}
              {sendEmail && <div className="note note--info span-2"><Mail /><span>Each member gets their own email with the full notice{file ? ' and a link to the PDF' : ''}. It goes to <b>{members(emailCount)}</b> with an email address. The mail account’s daily sending limit applies.</span></div>}
            </div>
            <div className="drawer__foot" style={{ borderRadius: '0 0 var(--r-lg) var(--r-lg)' }}>
              <button className="btn" type="button" onClick={saveDraft}><Clock /> Save draft</button>
              <button className="btn btn--whatsapp" disabled={!ready || busy} onClick={() => setConfirm(true)}>
                <Send /> {!sendWa && !sendEmail ? (channel ? (web ? 'Publish' : 'Prepare channel post') : 'Publish on website') : !meta.data || (sendWa && sendEmail && count !== emailCount) ? 'Send' : `Send to ${members(sendEmail ? emailCount : count)}`}
              </button>
            </div>
          </div>

          <div className="card">
            <div className="card__head"><h3>Sent announcements</h3></div>
            <Async state={list}>
              {(d) => (d.items.length === 0 ? (
                <div className="empty"><p>Nothing sent yet. Notices you publish or send will appear here.</p></div>
              ) : (
                <>
                  <div className="table-wrap">
                    <table className="table table--stack">
                      <thead><tr><th>Date</th><th>Title</th><th>Channel</th><th className="right">Sent</th><th>Status</th></tr></thead>
                      <tbody>
                        {d.items.map((n) => (
                          <tr key={n.id} onClick={() => setOpenId(n.id)} style={{ cursor: 'pointer' }}>
                            <td data-label="Date" className="mono">{fmtDate(n.date)}</td>
                            <td data-label="Title"><span className="strong">{n.title}</span><span className="sub">{n.no} · {n.tag}</span></td>
                            <td data-label="Channel">{n.sentVia}</td>
                            <td data-label="Sent" className="right mono">{linesOf(n).length ? linesOf(n).map((l) => <div key={l.key} className="send-line">{l.sent}</div>) : '—'}</td>
                            <td data-label="Status"><NoticeStatus n={n} /></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {d.pages > 1 && (
                    <div className="pagination">
                      <span>Page {d.page} of {d.pages} · {d.total} notices</span>
                      <span style={{ display: 'flex', gap: 6 }}>
                        <button className="btn btn--sm" disabled={page <= 1 || list.loading} onClick={() => setPage((p) => p - 1)}>Previous</button>
                        <button className="btn btn--sm" disabled={page >= d.pages || list.loading} onClick={() => setPage((p) => p + 1)}>Next</button>
                      </span>
                    </div>
                  )}
                </>
              ))}
            </Async>
          </div>
        </div>

        <div style={{ position: 'sticky', top: 84 }}>
          <div className="field__label" style={{ textAlign: 'center', marginBottom: 12 }}>WhatsApp Channel preview</div>
          <div className="phone">
            <div className="phone__bar">
              <span className="avatar">DBA</span>
              <div><strong>DBA SAS Nagar</strong><span>Channel</span></div>
            </div>
            <div className="phone__body">
              <div className="bubble">
                <b>{previewTitle.replaceAll('*', '')}</b>{'\n'}{previewText.join('\n')}
                <time>{new Date().toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}</time>
              </div>
            </div>
          </div>
        </div>
      </div>

      {confirm && (
        <Modal title={sendWa || sendEmail ? 'Send announcement?' : web ? 'Publish announcement?' : 'Prepare the channel post?'} subtitle={toText.charAt(0).toUpperCase() + toText.slice(1)} onClose={() => !busy && setConfirm(false)}
          footer={<><button className="btn" disabled={busy} onClick={() => setConfirm(false)}>Cancel</button><button className="btn btn--whatsapp" disabled={busy} onClick={send}><Send /> {sendWa || sendEmail ? (busy ? 'Sending…' : 'Send now') : busy ? 'Saving…' : web ? 'Publish now' : 'Continue'}</button></>}>
          <p style={{ margin: 0 }}><b>{title}</b></p>
          {file && <p className="muted" style={{ fontSize: 'var(--fs-sm)', marginTop: 6 }}><Paperclip size={14} /> {file.name}</p>}
          {(sendWa || sendEmail) && <p className="muted" style={{ fontSize: 'var(--fs-sm)', marginTop: 6 }}>Messages cannot be recalled once sent.</p>}
        </Modal>
      )}

      {posting && (
        <Modal title="Post it on the WhatsApp Channel" subtitle={`${posting.no} — ${posting.title}`} onClose={() => setPosting(null)}
          footer={<button className="btn" onClick={() => setPosting(null)}>{posting.channel?.posted ? 'Close' : 'Do it later'}</button>}>
          <ChannelPost n={posting} channelUrl={channelUrl} siteUrl={siteUrl}
            onChanged={(c) => { if (c.channel) setPosting((p) => ({ ...p, ...c })); else setPosting(null); list.reload(); }} />
        </Modal>
      )}

      {openId && (
        <NoticeDrawer id={openId} audiences={audiences} live={live} mailReady={mailReady} channelUrl={channelUrl} siteUrl={siteUrl} canRes={canRes} canWa={canWa}
          onClose={() => setOpenId(null)} onChanged={list.reload} onDeleted={() => { setOpenId(null); list.reload(); }} />
      )}
    </>
  );
}

function NoticeDrawer({ id, audiences, live, mailReady, channelUrl, siteUrl, canRes, canWa, onClose, onChanged, onDeleted }) {
  const toast = useToast();
  const confirm = useConfirm();
  const q = useApi(`/notices/${encodeURIComponent(id)}`, { refreshWhile: isSending });
  const [edit, setEdit] = useState(null);
  const [file, setFile] = useState(null);
  const [aud, setAud] = useState('all');
  const [busy, setBusy] = useState('');
  const n = q.data;
  const locked = n?.tag === 'Resolution' && !canRes;
  const { count = 0, emailCount = 0 } = audiences.find((a) => a.id === aud) ?? {};

  const run = async (what, fn) => {
    setBusy(what);
    try { await fn(); } catch (err) { toast.error(err); } finally { setBusy(''); }
  };

  const save = () => run('save', async () => {
    const fields = { tag: edit.tag, title: edit.title.trim(), body: edit.body.trim(), date: edit.date, onWebsite: edit.onWebsite };
    const res = await api.patch(`/notices/${n.id}`, file ? formData({ ...fields, attachment: file }) : fields);
    q.setData((d) => ({ ...d, ...res, broadcasts: d.broadcasts, channel: d.channel }));
    setEdit(null);
    setFile(null);
    toast('Notice updated.');
    onChanged();
  });

  const resend = () => run('wa', async () => {
    const b = await api.post(`/notices/${n.id}/whatsapp`, { audience: aud });
    toast(`Sending to ${members(b.recipients)} on WhatsApp.`);
    q.reload();
    onChanged();
  });

  const email = async () => {
    if (!(await confirm({ title: 'Send by email?', message: `${n.no} will be emailed to ${members(emailCount)} now. Emails cannot be recalled once sent.`, confirmLabel: 'Send now' }))) return;
    run('email', async () => {
      const b = await api.post(`/notices/${n.id}/email`, { audience: aud });
      toast(`Being emailed to ${members(b.recipients)}.`);
      q.reload();
      onChanged();
    });
  };

  const remove = async () => {
    if (!(await confirm({ message: `Delete ${n.no}? It will be removed from the website notice board.`, confirmLabel: 'Delete', danger: true }))) return;
    run('del', async () => {
      await api.del(`/notices/${n.id}`);
      toast('Notice deleted.');
      onDeleted();
    });
  };

  const tags = NOTICE_TAGS.filter((t) => t !== 'Resolution' || canRes);

  return (
    <Drawer title={n ? n.no : 'Notice'} subtitle={n ? `${n.tag} · ${fmtDate(n.date)}${n.postedBy ? ` · posted by ${n.postedBy}` : ''}` : undefined} onClose={onClose}
      footer={n && (edit ? (
        <><button className="btn" disabled={!!busy} onClick={() => { setEdit(null); setFile(null); }}>Cancel</button>
          <button className="btn btn--primary" disabled={!!busy || !edit.title.trim() || !edit.body.trim()} onClick={save}>{busy === 'save' ? 'Saving…' : 'Save changes'}</button></>
      ) : (
        <><button className="btn" disabled={!!busy || locked} onClick={remove}><Trash2 /> {busy === 'del' ? 'Deleting…' : 'Delete'}</button>
          <button className="btn btn--primary" disabled={!!busy || locked} onClick={() => setEdit({ tag: n.tag, title: n.title, body: n.body, date: n.date, onWebsite: n.onWebsite })}><Pencil /> Edit</button></>
      ))}>
      <Async state={q}>
        {() => (edit ? (
          <div className="form-grid">
            <div className="field"><label htmlFor="e-tag">Type</label>
              <select id="e-tag" className="select" value={edit.tag} onChange={(e) => setEdit({ ...edit, tag: e.target.value })}>{tags.map((t) => <option key={t}>{t}</option>)}</select>
            </div>
            <div className="field"><label htmlFor="e-date">Date</label><input id="e-date" type="date" className="input" value={edit.date} onChange={(e) => setEdit({ ...edit, date: e.target.value })} /></div>
            <div className="field span-2"><label htmlFor="e-t">Title</label><input id="e-t" className="input" value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} /></div>
            <div className="field span-2"><label htmlFor="e-b">Message</label><textarea id="e-b" className="textarea" rows={8} value={edit.body} onChange={(e) => setEdit({ ...edit, body: e.target.value })} /></div>
            <label className="check span-2"><input type="checkbox" checked={edit.onWebsite} onChange={(e) => setEdit({ ...edit, onWebsite: e.target.checked })} /> <Globe size={16} /> Show on website notice board</label>
            <label className="dropzone span-2">
              <input type="file" accept="application/pdf" className="sr-only" onChange={(e) => setFile(e.target.files?.[0] || null)} />
              <Paperclip /><strong>{file ? file.name : n.attachment ? 'Replace attached PDF' : 'Attach a PDF'}</strong><span>PDF only · up to 10 MB</span>
            </label>
          </div>
        ) : (
          <div className="grid" style={{ gap: 16 }}>
            <div>
              <h3 style={{ margin: '0 0 8px' }}>{n.title}</h3>
              <p style={{ whiteSpace: 'pre-line', margin: 0 }}>{n.body}</p>
              {n.attachment && <p style={{ marginTop: 10 }}><a href={n.attachment} target="_blank" rel="noreferrer" className="link-arrow"><FileText /> Attached PDF</a></p>}
              <p className="muted" style={{ fontSize: 'var(--fs-sm)', marginTop: 10 }}>Channels: {n.sentVia || 'none'}{n.reach ? ` · reach ${n.reach}` : ''}</p>
              {locked && <p className="muted" style={{ fontSize: 'var(--fs-sm)' }}>Only the Secretary or President can edit or delete resolutions.</p>}
            </div>

            {(canWa || n.channel) && (
              <div className="card card__pad">
                <div className="field__label" style={{ marginBottom: 12 }}>WhatsApp Channel{n.channel && !n.channel.posted && <> <span className="badge badge--warn" style={{ marginLeft: 6 }}>Waiting to be posted</span></>}</div>
                {canWa
                  ? <ChannelPost n={n} channelUrl={channelUrl} siteUrl={siteUrl} onChanged={(c) => { q.setData((d) => ({ ...d, ...c })); onChanged(); }} />
                  : <p className="muted" style={{ margin: 0 }}>{n.channel.posted ? `Posted${n.channel.by ? ` by ${n.channel.by}` : ''} on ${n.channel.at}.` : 'The Secretary or President will post it.'}</p>}
              </div>
            )}

            <div>
              <div className="field__label" style={{ marginBottom: 8 }}>Sent to members</div>
              {!n.broadcasts?.length ? <p className="muted" style={{ margin: 0 }}>Not sent by email.</p> : (
                <div className="table-wrap">
                  <table className="table table--stack">
                    <thead><tr><th>Sent to</th><th className="right">Sent / Failed</th><th>Status</th></tr></thead>
                    <tbody>
                      {n.broadcasts.map((b) => {
                        const s = sendStatus(b);
                        return (
                          <tr key={b.id}>
                            <td data-label="Sent to"><div><strong>{CHANNEL[b.channel]}</strong><div className="muted">{audiences.find((a) => a.id === b.audience)?.label || b.audience} ({b.recipients})</div><div className="muted mono">{b.at}</div></div></td>
                            <td data-label="Sent / Failed" className="right mono">{b.sent} / {b.failed}</td>
                            <td data-label="Status"><span className={`badge badge--${s.tone}`} title={s.title}>{s.label}</span></td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {canWa && (
              <div className="card card__pad" style={{ display: 'grid', gap: 10 }}>
                <div className="field"><label htmlFor="r-aud">{live ? 'Send to' : 'Send email to'}{n.broadcasts?.length ? ' (again)' : ''}</label>
                  <select id="r-aud" className="select" value={aud} onChange={(e) => setAud(e.target.value)}>
                    {audiences.map((a) => <option key={a.id} value={a.id}>{audienceLabel(a, live, mailReady || !live)}</option>)}
                  </select>
                </div>
                {!emailCount && !(live && count) && <span className="field__hint">There is nobody to send to yet. Only approved members with {live ? 'a mobile number or an email address' : 'an email address'} are counted.</span>}
                {!mailReady && <span className="field__hint">Email is not set up on the server.</span>}
                <div className="toolbar">
                  {live && <button className="btn btn--whatsapp" disabled={!!busy || !count} onClick={resend}><MessageCircle /> {busy === 'wa' ? 'Sending…' : 'Send on WhatsApp'}</button>}
                  <button className="btn" disabled={!!busy || !mailReady || !emailCount} onClick={email}><Mail /> {busy === 'email' ? 'Sending…' : 'Send by email'}</button>
                </div>
              </div>
            )}
            {q.loading && <Loading inline />}
          </div>
        ))}
      </Async>
    </Drawer>
  );
}
