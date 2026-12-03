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

// Numbers in words, Indian style (lakh, crore) — for receipts.
const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve',
  'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
const upTo99 = (n) => (n < 20 ? ONES[n] : `${TENS[Math.floor(n / 10)]}${n % 10 ? ` ${ONES[n % 10]}` : ''}`);
const upTo999 = (n) => [n >= 100 && `${ONES[Math.floor(n / 100)]} Hundred`, n % 100 && upTo99(n % 100)].filter(Boolean).join(' ');

/** 125000 → "One Lakh Twenty Five Thousand" */
export function numberInWords(num) {
  let n = Math.floor(Math.abs(Number(num) || 0));
  if (n === 0) return 'Zero';
  const crore = Math.floor(n / 1e7); n %= 1e7;
  const lakh = Math.floor(n / 1e5); n %= 1e5;
  const thousand = Math.floor(n / 1e3); n %= 1e3;
  return [crore && `${numberInWords(crore)} Crore`, lakh && `${upTo99(lakh)} Lakh`, thousand && `${upTo99(thousand)} Thousand`, n && upTo999(n)]
    .filter(Boolean).join(' ');
}

/** 2000 → "Rupees Two Thousand Only"; 150.5 → "Rupees One Hundred Fifty and Fifty Paise Only" */
export function rupeesInWords(amount) {
  const paise = Math.round(Math.abs(Number(amount) || 0) * 100);
  const rupees = Math.floor(paise / 100);
  return `Rupees ${numberInWords(rupees)}${paise % 100 ? ` and ${upTo99(paise % 100)} Paise` : ''} Only`;
}
