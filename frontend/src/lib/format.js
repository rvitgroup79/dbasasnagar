/** "Adv. Harleen Kaur Gill" → "HK" */
export const initials = (name = '') =>
  name
    .replace(/^Adv\.\s*/, '')
    .split(' ')
    .filter(Boolean)
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

/** Names are stored without the "Adv." prefix; add it for display. */
export const adv = (name = '') => (/^Adv\./.test(name) ? name : `Adv. ${name}`);
