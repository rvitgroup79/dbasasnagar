import { useEffect, useState } from 'react';
import { Clock, FileText, Globe, Info, MessageCircle, Paperclip, Pencil, Send, Trash2, X } from 'lucide-react';
import { api, formData, qs, useApi } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { fmtDate, iso, today } from '../../lib/dates';
import { NOTICE_TAGS } from '../../config/constants';
import { AppHead, Async, Drawer, Loading, Modal, StatusBadge, useConfirm, useToast } from '../../components/ui';

const DRAFT_KEY = 'dba:notice-draft';
const BLANK = { tag: 'General', title: '', body: '', date: '' };

const readDraft = () => {
  try { return { ...BLANK, ...JSON.parse(localStorage.getItem(DRAFT_KEY) || '{}') }; } catch { return BLANK; }
};

/** Status of the latest WhatsApp broadcast, in words. */
function waStatus(b) {
  if (!b) return null;
  if (b.status === 'DRY_RUN') return { label: 'Recorded, not sent', tone: 'ink', title: 'WhatsApp is not connected yet — the message was recorded but not sent.' };
  if (b.status === 'SENDING') return { label: 'Sending…', tone: 'info' };
  if (b.status === 'SENT') return { label: 'Delivered', tone: 'ok' };
  if (b.status === 'PARTIAL') return { label: 'Partly sent', tone: 'warn', title: b.error };
  return { label: 'Failed', tone: 'bad', title: b.error };
}

function NoticeStatus({ n }) {
  const s = waStatus(n.broadcasts?.[0]);
  if (s) return <span className={`badge badge--${s.tone}`} title={s.title}>{s.label}</span>;
  return n.onWebsite ? <StatusBadge status="Published" /> : <StatusBadge status="Draft" />;
}

export default function Announcements() {
  const toast = useToast();
  const { can } = useAuth();
  const canRes = can('notices.resolution');
  const canWa = can('whatsapp.send');
  const tags = NOTICE_TAGS.filter((t) => t !== 'Resolution' || canRes);

  const meta = useApi('/notices/audiences');
  const [page, setPage] = useState(1);
  const list = useApi(`/notices${qs({ all: 1, page, pageSize: 15 })}`);

  const [draft, setDraft] = useState(readDraft);
  const { tag, title, body, date } = draft;
  const set = (k) => (v) => setDraft((d) => ({ ...d, [k]: v }));
  const [file, setFile] = useState(null);
  const [aud, setAud] = useState('all');
  const [web, setWeb] = useState(true);
  const [wa, setWa] = useState(canWa);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [openId, setOpenId] = useState(null);

  useEffect(() => { if (!canWa) setWa(false); }, [canWa]);
  useEffect(() => { if (tag === 'Resolution' && !canRes) set('tag')('General'); }, [tag, canRes]);

  const audiences = meta.data?.audiences ?? [];
  const live = meta.data?.whatsappLive;
  const count = audiences.find((a) => a.id === aud)?.count ?? 0;
  const ready = title.trim() && body.trim() && (web || wa);

  const saveDraft = () => {
    try { localStorage.setItem(DRAFT_KEY, JSON.stringify(draft)); toast('Draft saved on this device.'); } catch { toast.error('Could not save the draft in this browser.'); }
  };

  const send = async () => {
    setBusy(true);
    try {
      const fields = { tag, title: title.trim(), body: body.trim(), date: date || undefined, onWebsite: web, viaWhatsApp: wa, audience: aud };
      const res = await api.post('/notices', file ? formData({ ...fields, attachment: file }) : fields);
      const b = res.broadcast;
      toast(b
        ? b.status === 'DRY_RUN'
          ? `${res.no} saved${web ? ' and published on the website' : ''}. WhatsApp not connected yet — recorded for ${b.recipients} members, not sent.`
          : `${res.no} sent to ${b.recipients} members on WhatsApp${web ? ' and published on the website' : ''}.`
        : `${res.no} published on the website notice board.`);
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

  const preview = `${title || 'Notice title'}`;

  return (
    <>
      <AppHead title="Send WhatsApp / Notice" sub="Compose once — publish to the website notice board and send to members on WhatsApp." />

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
              <div className="field"><label htmlFor="a-aud">Send to</label>
                <select id="a-aud" className="select" value={aud} onChange={(e) => setAud(e.target.value)} disabled={!wa}>
                  {meta.loading && !audiences.length && <option>Loading…</option>}
                  {audiences.map((a) => <option key={a.id} value={a.id}>{a.label} ({a.count})</option>)}
                </select>
              </div>
              <div className="field"><label htmlFor="a-when">Notice date</label>
                <input id="a-when" type="date" className="input" value={date} onChange={(e) => set('date')(e.target.value)} placeholder={iso(today())} />
                <span className="field__hint">Leave blank for today. Sent immediately.</span>
              </div>
              <div className="field span-2">
                <span className="field__label">Channels</span>
                <label className="check" title={canWa ? undefined : 'Only the Secretary or President can send WhatsApp messages.'}>
                  <input type="checkbox" checked={wa} disabled={!canWa} onChange={(e) => setWa(e.target.checked)} /> <MessageCircle size={16} /> WhatsApp (via WhatsApp Business API){!canWa && ' — Secretary / President only'}
                </label>
                <label className="check"><input type="checkbox" checked={web} onChange={(e) => setWeb(e.target.checked)} /> <Globe size={16} /> Publish on website notice board</label>
              </div>
              {meta.error && <div className="note span-2"><Info /><span>Could not load member counts: {meta.error.message}</span></div>}
              {wa && meta.data && !live && (
                <div className="note span-2"><Info /><span><b>WhatsApp not connected yet.</b> The broadcast will be recorded for {count} members but no message will actually be sent until the WhatsApp Business account is connected.</span></div>
              )}
              <div className="note note--info span-2"><Info /><span>WhatsApp sends use a pre-approved message template: the notice title and a link to the full notice on the website. Each message counts against the provider's plan — this one will use about <b>{wa ? count : 0}</b> conversations.</span></div>
            </div>
            <div className="drawer__foot" style={{ borderRadius: '0 0 var(--r-lg) var(--r-lg)' }}>
              <button className="btn" type="button" onClick={saveDraft}><Clock /> Save draft</button>
              <button className="btn btn--whatsapp" disabled={!ready || busy} onClick={() => setConfirm(true)}>
                <Send /> {wa ? `Send to ${count} members` : 'Publish on website'}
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
                      <thead><tr><th>Date</th><th>Title</th><th>Channel</th><th className="right">Delivered</th><th>Status</th></tr></thead>
                      <tbody>
                        {d.items.map((n) => {
                          const b = n.broadcasts?.[0];
                          return (
                            <tr key={n.id} onClick={() => setOpenId(n.id)} style={{ cursor: 'pointer' }}>
                              <td data-label="Date" className="mono">{fmtDate(n.date)}</td>
                              <td data-label="Title"><span className="strong">{n.title}</span><span className="sub">{n.no} · {n.tag}</span></td>
                              <td data-label="Channel">{n.sentVia}</td>
                              <td data-label="Delivered" className="right mono">{b ? (b.status === 'DRY_RUN' ? `0 / ${b.recipients}` : `${b.sent} / ${b.recipients}`) : '—'}</td>
                              <td data-label="Status"><NoticeStatus n={n} /></td>
                            </tr>
                          );
                        })}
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
          <div className="field__label" style={{ textAlign: 'center', marginBottom: 12 }}>WhatsApp preview</div>
          <div className="phone">
            <div className="phone__bar">
              <span className="avatar">DBA</span>
              <div><strong>DBA SAS Nagar</strong><span>Business account</span></div>
            </div>
            <div className="phone__body">
              <div className="bubble">
                <b>{tag}</b>{'\n\n'}{preview}{'\n\n'}Read the full notice on the Association website:{'\n'}<u>dbasasnagar…/notices/…</u>
                <time>{new Date().toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}</time>
              </div>
            </div>
          </div>
        </div>
      </div>

      {confirm && (
        <Modal title="Send announcement?" subtitle={`${wa ? `WhatsApp to ${count} members` : ''}${wa && web ? ' and ' : ''}${web ? 'website notice board' : ''}`} onClose={() => !busy && setConfirm(false)}
          footer={<><button className="btn" disabled={busy} onClick={() => setConfirm(false)}>Cancel</button><button className="btn btn--whatsapp" disabled={busy} onClick={send}><Send /> {busy ? 'Sending…' : 'Send now'}</button></>}>
          <p style={{ margin: 0 }}><b>{title}</b></p>
          {file && <p className="muted" style={{ fontSize: 'var(--fs-sm)', marginTop: 6 }}><Paperclip size={14} /> {file.name}</p>}
          {wa && !live && <p className="muted" style={{ fontSize: 'var(--fs-sm)', marginTop: 6 }}>WhatsApp is not connected yet — the broadcast will be recorded, not sent.</p>}
          <p className="muted" style={{ fontSize: 'var(--fs-sm)', marginTop: 6 }}>Messages cannot be recalled once sent.</p>
        </Modal>
      )}

      {openId && (
        <NoticeDrawer id={openId} audiences={audiences} live={live} canRes={canRes} canWa={canWa}
          onClose={() => setOpenId(null)} onChanged={list.reload} onDeleted={() => { setOpenId(null); list.reload(); }} />
      )}
    </>
  );
}

function NoticeDrawer({ id, audiences, live, canRes, canWa, onClose, onChanged, onDeleted }) {
  const toast = useToast();
  const confirm = useConfirm();
  const q = useApi(`/notices/${encodeURIComponent(id)}`);
  const [edit, setEdit] = useState(null);
  const [file, setFile] = useState(null);
  const [aud, setAud] = useState('all');
  const [busy, setBusy] = useState('');
  const n = q.data;
  const locked = n?.tag === 'Resolution' && !canRes;

  const run = async (what, fn) => {
    setBusy(what);
    try { await fn(); } catch (err) { toast.error(err); } finally { setBusy(''); }
  };

  const save = () => run('save', async () => {
    const fields = { tag: edit.tag, title: edit.title.trim(), body: edit.body.trim(), date: edit.date, onWebsite: edit.onWebsite };
    const res = await api.patch(`/notices/${n.id}`, file ? formData({ ...fields, attachment: file }) : fields);
    q.setData((d) => ({ ...d, ...res, broadcasts: d.broadcasts }));
    setEdit(null);
    setFile(null);
    toast('Notice updated.');
    onChanged();
  });

  const resend = () => run('wa', async () => {
    const b = await api.post(`/notices/${n.id}/whatsapp`, { audience: aud });
    toast(b.status === 'DRY_RUN' ? `WhatsApp not connected yet — recorded for ${b.recipients} members, not sent.` : `Sending to ${b.recipients} members on WhatsApp.`);
    q.reload();
    onChanged();
  });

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

            <div>
              <div className="field__label" style={{ marginBottom: 8 }}>WhatsApp broadcasts</div>
              {!n.broadcasts?.length ? <p className="muted" style={{ margin: 0 }}>Not sent on WhatsApp.</p> : (
                <div className="table-wrap">
                  <table className="table table--stack">
                    <thead><tr><th>When</th><th>Audience</th><th className="right">Sent / Failed</th><th>Status</th></tr></thead>
                    <tbody>
                      {n.broadcasts.map((b) => {
                        const s = waStatus(b);
                        return (
                          <tr key={b.id}>
                            <td data-label="When" className="mono">{b.at}</td>
                            <td data-label="Audience">{audiences.find((a) => a.id === b.audience)?.label || b.audience} ({b.recipients})</td>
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
                <div className="field"><label htmlFor="r-aud">{n.broadcasts?.length ? 'Send again on WhatsApp to' : 'Send on WhatsApp to'}</label>
                  <select id="r-aud" className="select" value={aud} onChange={(e) => setAud(e.target.value)}>
                    {audiences.map((a) => <option key={a.id} value={a.id}>{a.label} ({a.count})</option>)}
                  </select>
                </div>
                {!live && <span className="field__hint">WhatsApp not connected yet — the broadcast will be recorded, not sent.</span>}
                <div><button className="btn btn--whatsapp" disabled={!!busy} onClick={resend}><Send /> {busy === 'wa' ? 'Sending…' : 'Send on WhatsApp'}</button></div>
              </div>
            )}
            {q.loading && <Loading inline />}
          </div>
        ))}
      </Async>
    </Drawer>
  );
}
