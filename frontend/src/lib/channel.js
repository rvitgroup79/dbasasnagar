// The Association's free WhatsApp Channel (its link is saved in Admin → Site Settings). A website cannot
// post on a channel, so the app writes the message and the Secretary pastes it there.
import { fmtDate } from './dates';

/** The channel link in what was pasted (WhatsApp's own share text has words around it), or null. The server has the same rule. */
export function channelLink(text) {
  const id = /(?:^|[/\s.])whatsapp\.com\/channel\/([\w-]{10,64})/i.exec(String(text ?? ''))?.[1];
  return id ? `https://whatsapp.com/channel/${id}` : null;
}

const SHORT = 500; // a notice with a link is cut to about this many letters; the rest is on the website

/** The start of the text, cut at the end of a line or a word. */
function shorten(text) {
  if (text.length <= SHORT) return text;
  const cut = text.slice(0, SHORT);
  const at = Math.max(cut.lastIndexOf('\n'), cut.lastIndexOf(' '));
  return `${cut.slice(0, at > SHORT / 2 ? at : SHORT).trimEnd()}…`;
}

/**
 * The message for the channel, in WhatsApp's own formatting (*bold*): title, number and date, text, links.
 * n: { no, tag, title, body, date }; url: the notice on the website and pdfUrl: its PDF, either can be empty.
 * Without a url the whole text is used, as there is nowhere else to read it.
 */
export function channelMessage(n, { url, pdfUrl } = {}) {
  const body = String(n.body ?? '').trim();
  const kind = n.tag === 'Resolution' ? 'Resolution' : 'Notice';
  return [
    `*${String(n.title ?? '').replaceAll('*', '').trim()}*`,
    [n.no && `${kind} no. ${n.no}`, n.date && fmtDate(n.date)].filter(Boolean).join(' · '),
    '',
    url ? shorten(body) : body,
    ...(url || pdfUrl ? [''] : []),
    ...(url ? [`Read the full notice: ${url}`] : []),
    ...(pdfUrl ? [`PDF: ${pdfUrl}`] : []),
  ].join('\n').replace(/\n{3,}/g, '\n\n').trim();
}
