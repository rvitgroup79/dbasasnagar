import { useState } from 'react';
import { Link } from 'react-router';
import { Check, Copy, ExternalLink } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { channelMessage } from '../lib/channel';
import { useToast } from './ui';

/**
 * Posting one notice on the WhatsApp Channel, by hand: copy the message, open the channel and paste it,
 * then mark it as posted. n: the notice as the admin API returns it (n.channel says where it stands);
 * onChanged gets its new { channel, sentVia }.
 */
export default function ChannelPost({ n, channelUrl, siteUrl, onChanged }) {
  const toast = useToast();
  const { can } = useAuth();
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const message = channelMessage(n, { url: n.onWebsite ? `${siteUrl}/notices/${n.id}` : null, pdfUrl: n.attachment ? `${siteUrl}${n.attachment}` : null });
  const posted = n.channel?.posted;

  const copy = async () => {
    try { await navigator.clipboard.writeText(message); setCopied(true); toast('Message copied. Now paste it in the channel.'); } catch { toast.error('Could not copy. Select the message and copy it yourself.'); }
  };
  const mark = async (status, said) => {
    setBusy(true);
    try { onChanged(await api.post(`/notices/${n.id}/channel`, { status })); toast(said); } catch (err) { toast.error(err); } finally { setBusy(false); }
  };

  if (posted) {
    return (
      <div className="channel-post__done">
        <Check /> <span>Posted{n.channel.by ? ` by ${n.channel.by}` : ''} on <span className="mono">{n.channel.at}</span></span>
        <button type="button" className="btn btn--ghost btn--sm" disabled={busy} onClick={() => mark('WAITING', 'Marked as not posted yet.')}>Not posted? Undo</button>
      </div>
    );
  }
  return (
    <ol className="channel-post">
      <li>
        <label htmlFor={`cp-${n.id}`}>Copy the message</label>
        <textarea id={`cp-${n.id}`} className="textarea" readOnly rows={Math.min(13, message.split('\n').length + 3)} value={message} onFocus={(e) => e.target.select()} />
        <button type="button" className={`btn${copied ? '' : ' btn--whatsapp'}`} onClick={copy}>{copied ? <Check /> : <Copy />} {copied ? 'Copied' : 'Copy message'}</button>
      </li>
      <li>
        <span>Paste it in the WhatsApp Channel and send</span>
        {channelUrl
          ? <a className={`btn${copied ? ' btn--whatsapp' : ''}`} href={channelUrl} target="_blank" rel="noreferrer"><ExternalLink /> Open channel</a>
          : <p className="field__hint">Open your channel in WhatsApp. For an “Open channel” button here, save the channel’s link in {can('settings.edit') ? <Link to="/admin/settings">Site Settings</Link> : 'Site Settings (the President can do this)'}.</p>}
      </li>
      <li>
        <span>Come back and mark it as posted</span>
        <div className="toolbar">
          <button type="button" className="btn btn--primary" disabled={busy} onClick={() => mark('POSTED', 'Marked as posted on the WhatsApp Channel.')}><Check /> Mark as posted</button>
          {n.channel && <button type="button" className="btn btn--ghost" disabled={busy} onClick={() => mark('NONE', 'Taken off the WhatsApp Channel list.')}>Don’t post this one</button>}
        </div>
      </li>
    </ol>
  );
}
