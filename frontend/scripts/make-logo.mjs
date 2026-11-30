// Generates the association seal:
//   public/logo.svg       — full seal with lettering (header, documents, print)
//   public/logo-mark.svg  — simplified mark without lettering (favicon, small sizes)
// Run: node scripts/make-logo.mjs
import { writeFileSync } from 'node:fs';

const NAVY = '#16202A';
const GOLD = '#C9A45C';
const CREAM = '#F5ECDC';
const RED = '#A2452D';

// Laurel: leaves placed along two arcs inside the inner circle.
function laurel(cx, cy, r, from, to, side) {
  let out = '';
  const n = 9;
  for (let i = 0; i < n; i++) {
    const a = ((from + ((to - from) * i) / (n - 1)) * Math.PI) / 180;
    const x = cx + r * Math.cos(a);
    const y = cy + r * Math.sin(a);
    const rot = (a * 180) / Math.PI + (side === "l" ? -25 : 25);
    out += `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="2.6" ry="6.2" transform="rotate(${rot.toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)})" fill="${GOLD}"/>`;
  }
  return out;
}

// Advocate bands — the white neck bands worn by advocates in India.
const bands = (fill) => `
  <path d="M74 74 Q100 83 126 74 L124 84 Q100 92 76 84 Z" fill="${fill}"/>
  <path d="M87 86 L99 90 L97.5 139 L80 134.5 Z" fill="${fill}"/>
  <path d="M113 86 L101 90 L102.5 139 L120 134.5 Z" fill="${fill}"/>`;

const star = (x, y, s = 5) => {
  let p = '';
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? s * 0.42 : s;
    const a = (Math.PI / 5) * i - Math.PI / 2;
    p += `${(x + r * Math.cos(a)).toFixed(2)},${(y + r * Math.sin(a)).toFixed(2)} `;
  }
  return `<polygon points="${p.trim()}" fill="${GOLD}"/>`;
};

const full = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 200 200" role="img" aria-label="District Bar Association, S.A.S. Nagar (Mohali) — seal">
  <defs>
    <path id="top" d="M 29.3 133.0 A 78 78 0 1 1 170.7 133.0"/>
    <path id="bottom" d="M 16.9 122.3 A 86 86 0 0 0 183.1 122.3"/>
  </defs>
  <circle cx="100" cy="100" r="99" fill="${NAVY}"/>
  <circle cx="100" cy="100" r="94" fill="none" stroke="${GOLD}" stroke-width="1.6"/>
  <circle cx="100" cy="100" r="64" fill="none" stroke="${GOLD}" stroke-width="1.6"/>
  <text font-family="Georgia, 'Times New Roman', serif" font-weight="700" font-size="14.5" letter-spacing="1.3" fill="${CREAM}">
    <textPath href="#top" xlink:href="#top" startOffset="50%" text-anchor="middle">DISTRICT BAR ASSOCIATION</textPath>
  </text>
  <text font-family="Georgia, 'Times New Roman', serif" font-weight="700" font-size="12.5" letter-spacing="1" fill="${CREAM}">
    <textPath href="#bottom" xlink:href="#bottom" startOffset="50%" text-anchor="middle">S.A.S. NAGAR (MOHALI)</textPath>
  </text>
  ${star(19.7, 124.6, 5)}${star(180.3, 124.6, 5)}
  <circle cx="100" cy="100" r="61" fill="${RED}"/>
  <circle cx="100" cy="100" r="57" fill="none" stroke="${CREAM}" stroke-opacity="0.25" stroke-width="1"/>
  ${laurel(100, 100, 47, 112, 212, "l")}
  ${laurel(100, 100, 47, 68, -32, "r")}
  ${bands('#FFFFFF')}
  ${star(100, 60, 4)}
</svg>
`;

const mark = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" role="img" aria-label="DBA SAS Nagar">
  <circle cx="100" cy="100" r="99" fill="${NAVY}"/>
  <circle cx="100" cy="100" r="88" fill="none" stroke="${GOLD}" stroke-width="5"/>
  <circle cx="100" cy="100" r="76" fill="${RED}"/>
  <g transform="translate(100 104) scale(1.25) translate(-100 -104)">${bands('#FFFFFF')}</g>
</svg>
`;

writeFileSync('public/logo.svg', full);
writeFileSync('public/logo-mark.svg', mark);
writeFileSync('public/favicon.svg', mark);
console.log('wrote public/logo.svg, public/logo-mark.svg, public/favicon.svg');
