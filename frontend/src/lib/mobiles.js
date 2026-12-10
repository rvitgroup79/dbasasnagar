// Several mobile numbers typed or pasted in one box: one on each line, or with commas between them.

/** A mobile number as people write it → its 10 digits, or null: "98765 43210", "+91-98765-43210", "098765 43210". */
export function mobileDigits(text) {
  const t = String(text).trim();
  return /^[+\d\s().-]+$/.test(t) ? /^(?:91|0)?([6-9]\d{9})$/.exec(t.replace(/\D/g, ''))?.[1] ?? null : null;
}

/** { mobiles: each different number once, wrong: the pieces that are not a mobile number }. */
export function parseMobiles(text) {
  const mobiles = new Set();
  const wrong = [];
  for (const piece of String(text).split(/[\n,;]+/).map((p) => p.trim()).filter(Boolean)) {
    const one = mobileDigits(piece);
    const several = one ? [one] : piece.split(/\s+/).map(mobileDigits); // "9876543210 9876543211"
    if (several.every(Boolean)) several.forEach((m) => mobiles.add(m));
    else wrong.push(piece);
  }
  return { mobiles: [...mobiles], wrong };
}
