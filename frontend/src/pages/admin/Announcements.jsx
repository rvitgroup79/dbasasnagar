import { useState } from 'react';
import { Clock, Globe, Info, MessageCircle, Send } from 'lucide-react';
import { notices } from '../../data/misc';
import { fmtDate } from '../../lib/dates';
import { AppHead, Modal, StatusBadge, useToast } from '../../components/ui';

const AUDIENCES = [
  ['all', 'All registered members', 648],
  ['dues', 'Members with dues pending', 142],
  ['new', 'Joined in the last 90 days', 31],
];
const VARS = ['{name}', '{enrolment}', '{due_amount}'];
const TYPES = ['Notice', 'Resolution', 'News & Events', 'Holiday', 'General'];

export default function Announcements() {
  const toast = useToast();
  const [title, setTitle] = useState('Annual General Meeting on 19 December');
  const [body, setBody] = useState('Dear {name},\n\nThe AGM of the Association will be held in the Bar Room at 2:00 pm on 19 December. Members are requested to clear pending subscription before the meeting.\n\n— Secretary, DBA SAS Nagar');
  const [aud, setAud] = useState('all');
  const [type, setType] = useState('Notice');
  const [web, setWeb] = useState(true);
  const [wa, setWa] = useState(true);
  const [confirm, setConfirm] = useState(false);
  const count = AUDIENCES.find((a) => a[0] === aud)[2];
  const preview = body.replaceAll('{name}', 'Adv. Harleen Kaur Gill').replaceAll('{enrolment}', 'P/1337/2015').replaceAll('{due_amount}', '₹200');

  return (
    <>
      <AppHead title="Send WhatsApp / Notice" sub="Compose once — publish to the website notice board and send to members on WhatsApp." />

      <div className="composer">
        <div className="grid">
          <div className="card">
            <div className="card__head"><h3>New announcement</h3></div>
            <div className="card__pad form-grid">
              <div className="field span-2"><span className="field__label">Type</span>
                <div className="toolbar" role="group" aria-label="Type">{TYPES.map((t) => <button type="button" key={t} className="chip" aria-pressed={type === t} onClick={() => setType(t)}>{t}</button>)}</div>
              </div>
              <div className="field span-2"><label htmlFor="a-t">Title</label><input id="a-t" className="input" value={title} onChange={(e) => setTitle(e.target.value)} /></div>
              <div className="field span-2">
                <label htmlFor="a-b">Message</label>
                <textarea id="a-b" className="textarea" rows={8} value={body} onChange={(e) => setBody(e.target.value)} />
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                  <div className="var-chips">{VARS.map((v) => <button type="button" key={v} onClick={() => setBody((b) => `${b}${v}`)}>{v}</button>)}</div>
                  <span className="field__hint mono">{body.length} / 1024</span>
                </div>
              </div>
              <div className="field"><label htmlFor="a-aud">Send to</label>
                <select id="a-aud" className="select" value={aud} onChange={(e) => setAud(e.target.value)}>
                  {AUDIENCES.map(([k, l, n]) => <option key={k} value={k}>{l} ({n})</option>)}
                </select>
              </div>
              <div className="field"><label htmlFor="a-when">When</label>
                <select id="a-when" className="select"><option>Send now</option><option>Schedule…</option></select>
              </div>
              <div className="field span-2">
                <span className="field__label">Channels</span>
                <label className="check"><input type="checkbox" checked={wa} onChange={(e) => setWa(e.target.checked)} /> <MessageCircle size={16} /> WhatsApp (via WhatsApp Business API)</label>
                <label className="check"><input type="checkbox" checked={web} onChange={(e) => setWeb(e.target.checked)} /> <Globe size={16} /> Publish on website notice board</label>
              </div>
              <div className="note note--info span-2"><Info /><span>WhatsApp sends use a pre-approved message template. Each message counts against the provider's plan — this one will use about <b>{wa ? count : 0}</b> conversations.</span></div>
            </div>
            <div className="drawer__foot" style={{ borderRadius: '0 0 var(--r-lg) var(--r-lg)' }}>
              <button className="btn"><Clock /> Save draft</button>
              <button className="btn btn--whatsapp" disabled={!wa && !web} onClick={() => setConfirm(true)}><Send /> Send to {count} members</button>
            </div>
          </div>

          <div className="card">
            <div className="card__head"><h3>Sent announcements</h3></div>
            <div className="table-wrap">
              <table className="table table--stack">
                <thead><tr><th>Date</th><th>Title</th><th>Channel</th><th className="right">Delivered</th><th>Status</th></tr></thead>
                <tbody>
                  {notices.map((n) => (
                    <tr key={n.id}>
                      <td data-label="Date" className="mono">{fmtDate(n.date)}</td>
                      <td data-label="Title" className="strong">{n.title}</td>
                      <td data-label="Channel">{n.sentVia}</td>
                      <td data-label="Delivered" className="right mono">{n.reach ? `${n.reach} / 648` : '—'}</td>
                      <td data-label="Status"><StatusBadge status="Delivered" /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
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
                <b>{title}</b>{'\n\n'}{preview}
                <time>10:42 am</time>
              </div>
            </div>
          </div>
        </div>
      </div>

      {confirm && (
        <Modal title="Send announcement?" subtitle={`${wa ? `WhatsApp to ${count} members` : ''}${wa && web ? ' and ' : ''}${web ? 'website notice board' : ''}`} onClose={() => setConfirm(false)}
          footer={<><button className="btn" onClick={() => setConfirm(false)}>Cancel</button><button className="btn btn--whatsapp" onClick={() => { setConfirm(false); toast(`Announcement queued for ${count} members.`); }}><Send /> Send now</button></>}>
          <p style={{ margin: 0 }}><b>{title}</b></p>
          <p className="muted" style={{ fontSize: 'var(--fs-sm)', marginTop: 6 }}>Messages cannot be recalled once sent.</p>
        </Modal>
      )}
    </>
  );
}
