// The Legal Resources page (/resources): its sections and the icons a link card can have.
// The links themselves are in the database (GET /api/legal-links), edited in Admin → Legal Links.
// Section keys and icon names match the backend (src/config/legalLinks.js).
import { BookMarked, Building2, FileText, Gavel, Globe, IndianRupee, Landmark, Newspaper, Scale, Search, ShieldCheck, Users } from 'lucide-react';

/** The page's sections, in page order. `cards`: shown as cards with a note and an icon; otherwise plain lists under group headings. */
export const LINK_SECTIONS = [
  { key: 'search', name: 'Judgments & statutes', eyebrow: 'Legal search', cards: true },
  { key: 'courts', name: 'Court portals & case status', eyebrow: 'Courts', cards: true },
  {
    key: 'fees', name: 'Pay court fee online', eyebrow: 'Court fee', cards: true,
    intro: 'Punjab accepts e-court fee through Stock Holding Corporation of India (SHCIL). eCourts ePay covers fines and deposits.',
  },
  { key: 'quick', name: 'All important links', eyebrow: 'Quick links', cards: false },
];

export const LINK_ICONS = { Landmark, Gavel, Scale, BookMarked, Search, IndianRupee, Globe, FileText, Building2, Users, ShieldCheck, Newspaper };
export const linkIcon = (name) => LINK_ICONS[name] || Globe;

/** "https://www.sci.gov.in/" → "sci.gov.in" */
export const host = (url) => {
  try {
    return new URL(url).host.replace(/^www\./, '');
  } catch {
    return url;
  }
};

/** A card linking to Indian Kanoon is drawn with its search box (in the Judgments & statutes section). */
export const isKanoon = (url) => host(url) === 'indiankanoon.org';

/** Quick links → [{ title, items }]: each group where its first link is, links in order. */
export function byGroup(links) {
  const groups = new Map();
  for (const l of [...links].sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id)) {
    const g = groups.get(l.group) ?? groups.set(l.group, { title: l.group, items: [] }).get(l.group);
    g.items.push(l);
  }
  return [...groups.values()];
}
