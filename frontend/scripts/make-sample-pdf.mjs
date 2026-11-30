// Writes public/forms/sample-form.pdf — a one-page placeholder used until
// the Bar office uploads the real PDF forms. Run: node scripts/make-sample-pdf.mjs
import { writeFileSync } from 'node:fs';
const lines = [
  ['F2', 20, 'District Bar Association, SAS Nagar (Mohali)'],
  ['F1', 12, 'Advocate e-Diary  -  Important Forms'],
  ['F1', 11, ''],
  ['F1', 11, 'SAMPLE FILE'],
  ['F1', 11, 'This is a placeholder. The Bar office will upload the actual'],
  ['F1', 11, 'form (Vakalatnama, bail bond, affidavit, etc.) from the admin panel.'],
];
let y = 760, text = 'BT\n';
for (const [f, s, t] of lines) { text += `/${f} ${s} Tf 1 0 0 1 72 ${y} Tm (${t}) Tj\n`; y -= s + 14; }
text += 'ET\n0.635 0.271 0.176 RG 2 w 72 700 m 523 700 l S\n';
const objs = [
  '<< /Type /Catalog /Pages 2 0 R >>',
  '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
  '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> >>',
  `<< /Length ${text.length} >>\nstream\n${text}endstream`,
  '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  '<< /Type /Font /Subtype /Type1 /BaseFont /Times-Bold >>',
];
let pdf = '%PDF-1.4\n'; const offs = [];
objs.forEach((o, i) => { offs.push(pdf.length); pdf += `${i + 1} 0 obj\n${o}\nendobj\n`; });
const xref = pdf.length;
pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offs.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('');
pdf += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
writeFileSync('public/forms/sample-form.pdf', pdf, 'latin1');
console.log('wrote public/forms/sample-form.pdf', pdf.length, 'bytes');
