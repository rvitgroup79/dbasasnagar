// Excel / CSV import and export (Treasurer's income & expenditure sheets,
// bulk member import). Column names are matched loosely so the Treasurer's
// existing sheets work without renaming every header.
import { Readable } from 'node:stream';
import ExcelJS from 'exceljs';
import { HttpError } from '../lib/http.js';
import { isDateString, ymd } from '../lib/dates.js';

/** First worksheet → array of rows (each an array of plain cell values). */
export async function readSheet(buffer, fileName) {
  const wb = new ExcelJS.Workbook();
  try {
    // Keep CSV cells as text: ExcelJS would otherwise turn "2026-12-04" into a
    // local-time Date, which lands on the previous day in IST. parseDateCell()
    // and parseAmountCell() handle the text.
    if (/\.csv$/i.test(fileName)) await wb.csv.read(Readable.from(buffer), { map: (v) => (v === '' ? null : v) });
    else await wb.xlsx.load(buffer);
  } catch {
    throw new HttpError(400, 'Could not read the file. Please upload an .xlsx or .csv sheet.');
  }
  const ws = wb.worksheets[0];
  if (!ws) throw new HttpError(400, 'The file has no sheets.');
  const rows = [];
  ws.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    const values = [];
    for (let c = 1; c <= ws.columnCount; c += 1) values.push(cellValue(row.getCell(c).value));
    rows.push({ rowNumber, values });
  });
  return rows;
}

function cellValue(v) {
  if (v == null) return null;
  if (v instanceof Date) return v;
  if (typeof v === 'object') {
    if ('result' in v) return cellValue(v.result); // formula
    if ('richText' in v) return v.richText.map((t) => t.text).join('');
    if ('text' in v) return v.text; // hyperlink
    return null;
  }
  return typeof v === 'string' ? v.trim() || null : v;
}

const norm = (s) => String(s ?? '').toLowerCase().replace(/[^a-z]/g, '');

/**
 * Find the header row and map spec keys to column indexes.
 * spec: { date: ['date'], amount: ['amount', 'amountrs'] … } — names already normalised.
 */
function mapColumns(rows, spec, requiredKeys) {
  for (const row of rows.slice(0, 10)) {
    const headers = row.values.map(norm);
    const map = {};
    for (const [key, names] of Object.entries(spec)) {
      const idx = headers.findIndex((h) => names.includes(h));
      if (idx >= 0) map[key] = idx;
    }
    if (requiredKeys.every((k) => k in map)) return { map, headerRow: row.rowNumber };
  }
  const want = requiredKeys.map((k) => spec[k][0]).join(', ');
  throw new HttpError(400, `Could not find the header row. The sheet needs columns: ${want}. Download the template to see the format.`);
}

const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const pad = (n) => String(n).padStart(2, '0');

/** Excel date / serial number / "05-04-2026" / "2026-04-05" / "5 Apr 2026" → "YYYY-MM-DD". Day-first, as used in India. */
export function parseDateCell(v) {
  if (v == null || v === '') return null;
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : ymd(v);
  if (typeof v === 'number') return v > 20000 && v < 80000 ? ymd(new Date(Math.round((v - 25569) * 86400000))) : null;
  const s = String(v).trim();
  if (isDateString(s)) return s;
  let m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})$/);
  if (m) {
    const y = m[3].length === 2 ? `20${m[3]}` : m[3];
    const out = `${y}-${pad(m[2])}-${pad(m[1])}`;
    return isDateString(out) ? out : null;
  }
  m = s.match(/^(\d{1,2})[\s-]([a-z]{3})[a-z]*[\s-,]+(\d{4})$/i);
  if (m && MONTHS[m[2].toLowerCase()]) {
    const out = `${m[3]}-${pad(MONTHS[m[2].toLowerCase()])}-${pad(m[1])}`;
    return isDateString(out) ? out : null;
  }
  return null;
}

export function parseAmountCell(v) {
  if (typeof v === 'number') return Math.round(v);
  if (v == null) return null;
  const n = Number(String(v).replace(/[₹,\s]|rs\.?/gi, ''));
  return Number.isFinite(n) ? Math.round(n) : null;
}

const text = (v) => (v == null ? null : String(v instanceof Date ? ymd(v) : v).trim() || null);

// ── Income & expenditure ─────────────────────────────────────

const LEDGER_SPEC = {
  date: ['date', 'txndate', 'transactiondate', 'voucherdate'],
  head: ['head', 'accounthead', 'category', 'ledgerhead', 'heading'],
  particulars: ['particulars', 'description', 'narration', 'details', 'remarks'],
  amount: ['amount', 'amountrs', 'amountinrs', 'amountinr', 'rs', 'inr'],
  mode: ['mode', 'paymentmode', 'modeofpayment', 'paidby', 'receivedby'],
  voucher: ['voucher', 'voucherno', 'vouchernumber', 'receipt', 'receiptno', 'ref', 'refno'],
};

/** → { entries: [{date, head, particulars, amount, mode, voucher}], errors: [{row, message}] } */
export function parseLedgerRows(rows) {
  const { map, headerRow } = mapColumns(rows, LEDGER_SPEC, ['date', 'head', 'amount']);
  const entries = [];
  const errors = [];
  for (const { rowNumber, values } of rows) {
    if (rowNumber <= headerRow) continue;
    const get = (k) => (k in map ? values[map[k]] : null);
    if (values.every((v) => v == null || v === '')) continue;
    const headText = text(get('head'));
    // Skip a "Total" line at the bottom of the sheet.
    if (!parseDateCell(get('date')) && /total/i.test(values.filter(Boolean).join(' '))) continue;
    const date = parseDateCell(get('date'));
    const amount = parseAmountCell(get('amount'));
    const problems = [];
    if (!date) problems.push('date is missing or not a date');
    if (!headText) problems.push('head is empty');
    if (amount == null || amount <= 0) problems.push('amount must be a number above 0');
    if (problems.length) {
      errors.push({ row: rowNumber, message: problems.join('; ') });
      continue;
    }
    entries.push({
      date, head: headText, amount,
      particulars: text(get('particulars')), mode: text(get('mode')), voucher: text(get('voucher')),
    });
  }
  return { entries, errors };
}

function styleHeader(ws) {
  const row = ws.getRow(1);
  row.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  row.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF16202A' } };
  ws.views = [{ state: 'frozen', ySplit: 1 }];
}

export async function ledgerTemplate(kind, heads) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(kind === 'income' ? 'Income' : 'Expenditure');
  ws.columns = [
    { header: 'Date', key: 'date', width: 14, style: { numFmt: 'dd-mm-yyyy' } },
    { header: 'Head', key: 'head', width: 30 },
    { header: 'Particulars', key: 'particulars', width: 44 },
    { header: 'Amount', key: 'amount', width: 14, style: { numFmt: '#,##0' } },
    { header: 'Mode', key: 'mode', width: 16 },
    { header: 'Voucher', key: 'voucher', width: 12 },
  ];
  styleHeader(ws);
  ws.addRow({ date: new Date(Date.UTC(2026, 3, 5)), head: heads[0], particulars: 'Example row — delete before uploading', amount: 1000, mode: 'UPI', voucher: kind === 'income' ? 'R-001' : 'V-001' });
  const help = wb.addWorksheet('Heads');
  help.columns = [{ header: `${kind === 'income' ? 'Income' : 'Expenditure'} heads in use`, key: 'h', width: 40 }];
  styleHeader(help);
  heads.forEach((h) => help.addRow({ h }));
  return wb.xlsx.writeBuffer();
}

export async function ledgerExport(entries) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Accounts');
  ws.columns = [
    { header: 'Date', key: 'date', width: 12 },
    { header: 'Type', key: 'kind', width: 12 },
    { header: 'Head', key: 'head', width: 30 },
    { header: 'Particulars', key: 'particulars', width: 44 },
    { header: 'Income', key: 'income', width: 14, style: { numFmt: '#,##0' } },
    { header: 'Expenditure', key: 'expense', width: 14, style: { numFmt: '#,##0' } },
    { header: 'Mode', key: 'mode', width: 16 },
    { header: 'Voucher', key: 'voucher', width: 12 },
  ];
  styleHeader(ws);
  let inc = 0;
  let exp = 0;
  for (const e of entries) {
    const isInc = e.kind === 'income';
    if (isInc) inc += e.amount; else exp += e.amount;
    ws.addRow({ date: e.date, kind: isInc ? 'Income' : 'Expenditure', head: e.head, particulars: e.particulars, income: isInc ? e.amount : null, expense: isInc ? null : e.amount, mode: e.mode, voucher: e.voucher });
  }
  const total = ws.addRow({ particulars: 'Total', income: inc, expense: exp });
  total.font = { bold: true };
  ws.addRow({ particulars: 'Balance (income − expenditure)', income: inc - exp }).font = { bold: true };
  return wb.xlsx.writeBuffer();
}

// ── Members (bulk import of the existing register) ───────────

const MEMBER_SPEC = {
  name: ['name', 'fullname', 'advocatename', 'nameofadvocate'],
  enrolmentNo: ['enrolmentno', 'enrollmentno', 'enrolment', 'enrollment', 'enrolmentnumber', 'enrollmentnumber', 'regno'],
  enrolmentYear: ['enrolmentyear', 'enrollmentyear', 'yearofenrolment', 'yearofenrollment', 'year'],
  memberSince: ['membersince', 'dateofjoining', 'joiningdate', 'dbamembersince', 'membershipdate'],
  mobile: ['mobile', 'mobileno', 'phone', 'phoneno', 'contact', 'contactno', 'whatsapp'],
  email: ['email', 'emailid', 'mail'],
  chamber: ['chamber', 'chamberno', 'seat', 'seatno'],
  practiceArea: ['practicearea', 'area', 'practice', 'specialisation', 'specialization'],
  bloodGroup: ['bloodgroup', 'blood'],
  address: ['address', 'officeaddress'],
};

export function parseMemberRows(rows) {
  const { map, headerRow } = mapColumns(rows, MEMBER_SPEC, ['name']);
  const members = [];
  const errors = [];
  for (const { rowNumber, values } of rows) {
    if (rowNumber <= headerRow || values.every((v) => v == null || v === '')) continue;
    const get = (k) => (k in map ? values[map[k]] : null);
    const name = text(get('name'));
    if (!name) {
      errors.push({ row: rowNumber, message: 'name is empty' });
      continue;
    }
    const sinceRaw = get('memberSince');
    const since = typeof sinceRaw === 'number' && sinceRaw < 3000 ? `${sinceRaw}-01-01` : parseDateCell(sinceRaw);
    const year = Number.parseInt(get('enrolmentYear'), 10);
    members.push({
      row: rowNumber,
      name,
      enrolmentNo: text(get('enrolmentNo'))?.toUpperCase() ?? null,
      enrolmentYear: Number.isFinite(year) ? year : null,
      memberSince: since,
      mobile: text(get('mobile')),
      email: text(get('email'))?.toLowerCase() ?? null,
      chamber: text(get('chamber')),
      practiceArea: text(get('practiceArea')),
      bloodGroup: text(get('bloodGroup')),
      address: text(get('address')),
    });
  }
  return { members, errors };
}
