// The Bar office's contact details (address, phone, WhatsApp, email, hours) for
// the public website. The President edits them in Admin → Site Settings; they
// arrive with GET /api/settings/public and are loaded once by <OfficeProvider>
// (in PublicLayout), so every public page shows the same details.
import { createContext, useContext, useMemo } from 'react';
import { site } from '../config/site';
import { useApi } from './api';

/**
 * Built-in details from config/site.js, used for any field never saved in Site
 * Settings (and if the API cannot be reached). Same shape as the saved setting.
 */
export const DEFAULT_OFFICE = {
  address: [site.address.line1, site.address.line2, site.address.city].join('\n'),
  phone: site.phone,
  whatsapp: site.whatsapp,
  email: site.email,
  hours: site.officeHours.map((h) => `${h.days}: ${h.time}`).join('\n'),
};

/** Saved values win field by field — a field saved blank stays blank (hidden on the site). */
export const mergeOffice = (saved) => ({ ...DEFAULT_OFFICE, ...(saved ?? {}) });

const lines = (s) => String(s ?? '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

/** "Monday – Friday: 9:00 am – 5:00 pm" → { days, time }. A line without ": " is kept whole in `days`. */
const hoursRow = (line) => {
  const i = line.indexOf(': ');
  return i > 0 ? { days: line.slice(0, i).trim(), time: line.slice(i + 2).trim() } : { days: line, time: null };
};

/** What the pages render. Empty fields are '' / [] so pages can simply skip them. */
function view(o) {
  const phone = o.phone?.trim() || '';
  return {
    addressLines: lines(o.address),
    phone,
    phoneHref: phone ? `tel:${phone.replace(/[^\d+]/g, '')}` : '',
    whatsapp: o.whatsapp?.trim() || '',
    email: o.email?.trim() || '',
    hours: lines(o.hours).map(hoursRow),
  };
}

/** Same as what the website shows, e.g. for the live preview on Site Settings. */
export const officeView = view;

const LOADING = view({});
const OfficeCtx = createContext(null);

export function OfficeProvider({ children }) {
  const q = useApi('/settings/public');
  const value = useMemo(() => {
    if (q.data) return { ...view(mergeOffice(q.data.office)), channelUrl: q.data.channelUrl || '' };
    if (q.error) return view(DEFAULT_OFFICE);
    return LOADING; // nothing shown for the moment it takes to load, rather than the wrong number
  }, [q.data, q.error]);
  return <OfficeCtx.Provider value={value}>{children}</OfficeCtx.Provider>;
}

/** const { addressLines, phone, phoneHref, whatsapp, email, hours, channelUrl } = useOffice(); — channelUrl: the WhatsApp Channel, '' when there is none */
export const useOffice = () => useContext(OfficeCtx) ?? view(DEFAULT_OFFICE);
