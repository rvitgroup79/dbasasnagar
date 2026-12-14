// Several mobile numbers typed or pasted in one box: one on each line, or with commas or spaces between them.

/** A mobile number as people write it → its 10 digits, or null: "98765 43210", "+91-98765-43210", "098765 43210". */
export function mobileDigits(text) {
  const t = String(text).trim();
  return /^[+\d\s().-]+$/.test(t) ? /^(?:91|0)?([6-9]\d{9})$/.exec(t.replace(/\D/g, ''))?.[1] ?? null : null;
}

const MOST_WORDS = 5; // one number written in at most this many parts: "+91 98765 43210" is 3

/**
 * Each number in the text, in order: { text: as written, mobile: its 10 digits, or null when it is not a
 * mobile number }. Lines, commas and semicolons separate numbers. Within a line, spaces separate them too,
 * but the parts of one number stay together: "9950285526 58598989 +91 98765 43210" is 9950285526, then
 * 58598989 (not a mobile number), then 9876543210. Parts that do not make a number stay together, so a
 * mistyped "98765 4321" shows as it was written.
 */
export function splitMobiles(text) {
  const out = [];
  for (const line of String(text).split(/[\n,;]+/).map((p) => p.trim()).filter(Boolean)) {
    const words = line.split(/\s+/);
    // at each word, the fewest words from there that make a mobile number: [how many, digits], or null
    const at = words.map((_, i) => {
      for (let n = 1; n <= MOST_WORDS && i + n <= words.length; n += 1) {
        const mobile = mobileDigits(words.slice(i, i + n).join(' '));
        if (mobile) return [n, mobile];
      }
      return null;
    });
    let bad = [];
    for (let i = 0; i < words.length;) {
      if (at[i]) {
        if (bad.length) { out.push({ text: bad.join(' '), mobile: null }); bad = []; }
        out.push({ text: words.slice(i, i + at[i][0]).join(' '), mobile: at[i][1] });
        i += at[i][0];
      } else {
        bad.push(words[i]);
        i += 1;
      }
    }
    if (bad.length) out.push({ text: bad.join(' '), mobile: null });
  }
  return out;
}
