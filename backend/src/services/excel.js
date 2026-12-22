// Excel / CSV import and export (Treasurer's income & expenditure sheets,
// bulk member import). Column names are matched loosely so the Treasurer's
// existing sheets work without renaming every header.
import { Readable } from 'node:stream';
import ExcelJS from 'exceljs';
import { HttpError } from '../lib/http.js';
import { placeOf } from '../lib/ledger.js';
import { plainName } from '../lib/members.js';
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
    // A name ending in * matches the start of a header: Google Form questions carry hints, e.g.
    // "Enrolment No. (e.g., P/12345/yyyy or PH/12345/yyyy)" → "enrolmentno*".
    const matches = (h, name) => (name.endsWith('*') ? h.startsWith(name.slice(0, -1)) : h === name);
    for (const [key, names] of Object.entries(spec)) {
      const idx = headers.findIndex((h) => h && names.some((name) => matches(h, name)));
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
  cashAmount: ['cashpart', 'cashamount', 'cashpartrs', 'cashamountrs'], // optional: only for a mode like "UPI/Cash"
};

/** → { entries: [{date, head, particulars, amount, mode, voucher, cashAmount}], errors: [{row, message}] } */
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
    const mode = text(get('mode'));
    const both = placeOf(mode) === 'both' && text(get('cashAmount')) !== null; // otherwise the column is ignored
    const cashAmount = both ? parseAmountCell(get('cashAmount')) : null;
    const problems = [];
    if (!date) problems.push('date is missing or not a date');
    if (!headText) problems.push('head is empty');
    if (amount == null || amount <= 0) problems.push('amount must be a number above 0');
    else if (both && (cashAmount == null || cashAmount < 0 || cashAmount > amount)) problems.push('cash part must be a number from 0 to the amount');
    if (problems.length) {
      errors.push({ row: rowNumber, message: problems.join('; ') });
      continue;
    }
    entries.push({
      date, head: headText, amount,
      particulars: text(get('particulars')), mode, voucher: text(get('voucher')), cashAmount,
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
    { header: 'Cash part', key: 'cash', width: 14, style: { numFmt: '#,##0' } }, // only for a mode like "UPI/Cash"
  ];
  styleHeader(ws);
  ws.addRow({ date: new Date(Date.UTC(2026, 3, 5)), head: heads[0], particulars: 'Example row — delete before uploading', amount: 1000, mode: 'UPI/Cash', voucher: kind === 'income' ? 'R-001' : 'V-001', cash: 400 });
  const help = wb.addWorksheet('Heads');
  help.columns = [{ header: `${kind === 'income' ? 'Income' : 'Expenditure'} heads in use`, key: 'h', width: 40 }];
  styleHeader(help);
  heads.forEach((h) => help.addRow({ h }));
  return wb.xlsx.writeBuffer();
}

// `type` tells the printable (PDF) report how to show a value: 'date', 'money' or 'number'.
const LEDGER_COLUMNS = [
  { header: 'Date', key: 'date', width: 12, type: 'date' },
  { header: 'Type', key: 'kind', width: 12 },
  { header: 'Head', key: 'head', width: 30 },
  { header: 'Particulars', key: 'particulars', width: 44 },
  { header: 'Income', key: 'income', width: 14, type: 'money' },
  { header: 'Expenditure', key: 'expense', width: 14, type: 'money' },
  { header: 'Mode', key: 'mode', width: 16 },
  { header: 'Voucher', key: 'voucher', width: 12 },
];

/**
 * The income & expenditure statement as a table: the entries, then the Total and Balance lines.
 * The Excel file (below) and the printable PDF on the Reports page are both made from it.
 */
export function ledgerTable(entries) {
  let inc = 0;
  let exp = 0;
  const rows = entries.map((e) => {
    const isInc = e.kind === 'income';
    if (isInc) inc += e.amount; else exp += e.amount;
    return { date: e.date, kind: isInc ? 'Income' : 'Expenditure', head: e.head, particulars: e.particulars, income: isInc ? e.amount : null, expense: isInc ? null : e.amount, mode: e.mode, voucher: e.voucher };
  });
  const totals = [{ particulars: 'Total', income: inc, expense: exp }, { particulars: 'Balance (income − expenditure)', income: inc - exp }];
  return { columns: LEDGER_COLUMNS, rows, totals };
}

export async function ledgerExport(entries) {
  const { columns, rows, totals } = ledgerTable(entries);
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Accounts');
  ws.columns = columns.map(({ header, key, width, type }) => ({ header, key, width, ...(type === 'money' && { style: { numFmt: '#,##0' } }) }));
  styleHeader(ws);
  rows.forEach((r) => ws.addRow(r));
  totals.forEach((t) => { ws.addRow(t).font = { bold: true }; });
  return wb.xlsx.writeBuffer();
}

// ── Members (bulk import of the existing register) ───────────

// Also reads the responses sheet of the Bar's Google Form (Timestamp, Name of Advocate, Email, Phone Number,
// Mobile (WhatsApp), Enrolment No. (e.g. …), Residential Address, Office address (Required),
// Chamber no. of the advocate, Upload Your Photo); the Timestamp column is not used.
const MEMBER_SPEC = {
  name: ['name', 'fullname', 'advocatename', 'nameofadvocate*', 'nameoftheadvocate*'],
  enrolmentNo: ['enrolmentno*', 'enrollmentno*', 'enrolment', 'enrollment', 'enrolmentnumber*', 'enrollmentnumber*', 'regno'],
  enrolmentYear: ['enrolmentyear', 'enrollmentyear', 'yearofenrolment', 'yearofenrollment', 'year'],
  memberSince: ['membersince', 'dateofjoining', 'joiningdate', 'dbamembersince', 'membershipdate'],
  mobile: ['mobile', 'mobileno', 'mobilenumber', 'mobilewhatsapp*', 'whatsapp', 'whatsappno', 'whatsappnumber'],
  phone: ['phone', 'phoneno', 'phonenumber', 'contact', 'contactno', 'contactnumber'], // used when Mobile is empty or not valid
  email: ['email', 'emailid', 'emailaddress', 'mail'],
  chamber: ['chamber', 'chamberno*', 'seat', 'seatno'],
  practiceArea: ['practicearea', 'area', 'practice', 'specialisation', 'specialization'],
  bloodGroup: ['bloodgroup', 'blood'],
  address: ['address', 'officeaddress*'],
  residence: ['residence', 'residentialaddress*', 'residenceaddress*', 'homeaddress*'],
  photo: ['photo', 'photourl', 'photolink', 'uploadyourphoto*', 'uploadphoto*', 'yourphoto*', 'picture', 'image'],
};

// "Same as above" in the Office address column: the residential address is the office too.
const SAME_AS_ABOVE = /^(same|same as above|as above|same as residential( address)?|same as residence)\.?$/i;

/**
 * Rows of the register → { members: [{ row, name, enrolmentNo (as typed), enrolmentYear, memberSince, mobile, phone,
 * email, chamber, practiceArea, bloodGroup, address, residence, photo }], errors: [{ row, message }] }.
 * Values are only read here; the import route checks them.
 */
export function parseMemberRows(rows) {
  const { map, headerRow } = mapColumns(rows, MEMBER_SPEC, ['name']);
  const members = [];
  const errors = [];
  for (const { rowNumber, values } of rows) {
    if (rowNumber <= headerRow || values.every((v) => v == null || v === '')) continue;
    const get = (k) => (k in map ? values[map[k]] : null);
    const name = plainName(text(get('name')) ?? ''); // "Adv. X" / "X Adv" → "X": the site adds the title
    if (!name) {
      errors.push({ row: rowNumber, message: 'name is empty' });
      continue;
    }
    const sinceRaw = get('memberSince');
    const since = typeof sinceRaw === 'number' && sinceRaw < 3000 ? `${sinceRaw}-01-01` : parseDateCell(sinceRaw);
    const yearText = text(get('enrolmentYear'));
    const residence = text(get('residence'));
    const office = text(get('address'));
    members.push({
      row: rowNumber,
      name,
      enrolmentNo: text(get('enrolmentNo')),
      enrolmentYear: yearText,
      memberSince: since,
      memberSinceText: sinceRaw == null ? null : text(sinceRaw),
      mobile: text(get('mobile')),
      phone: text(get('phone')),
      email: text(get('email'))?.toLowerCase() ?? null,
      chamber: text(get('chamber')),
      practiceArea: text(get('practiceArea')),
      bloodGroup: text(get('bloodGroup'))?.toUpperCase().replace(/\s+/g, '') ?? null,
      address: office && SAME_AS_ABOVE.test(office) ? residence : office,
      residence,
      photo: text(get('photo')),
    });
  }
  return { members, errors };
}

// ── Court holidays (the High Court's yearly list) ────────────

const HOLIDAY_SPEC = {
  date: ['date', 'dates', 'fromdate', 'from', 'startdate', 'holidaydate', 'dateofholiday', 'dated'],
  end: ['enddate', 'todate', 'to', 'till', 'upto', 'until', 'lastdate'],
  name: ['holiday', 'holidays', 'name', 'holidayname', 'nameofholiday', 'nameoftheholiday', 'occasion', 'festival', 'festivaloccasion', 'description', 'particulars'],
  type: ['type', 'holidaytype', 'kind', 'category'],
};
export const HOLIDAY_TYPE_NAMES = ['Gazetted', 'Court', 'Vacation', 'Association'];

/** "Gazetted holiday" / "court" / "Vacation" … → the HolidayType; undefined when empty; null when not recognised. */
function holidayType(v) {
  const s = norm(v);
  if (!s) return undefined;
  if (s.startsWith('gaz')) return 'gazetted';
  if (s.startsWith('court') || s.startsWith('local')) return 'court';
  if (s.startsWith('vacation') || s.endsWith('break')) return 'vacation';
  if (s.startsWith('assoc') || s === 'dba') return 'association';
  return null;
}

// "01-06-2027 to 30-06-2027" in the Date cell, with no End date column.
const DATE_RANGE = /^(.+?)\s+(?:to|till|upto|until|-|–|—)\s+(.+)$/i;

/**
 * Rows of the holiday sheet → { holidays: [{ row, date, end, name, type }], errors: [{ row, message }] }.
 * thisYear limits the years accepted (last year to two years ahead), to catch typing mistakes.
 */
export function parseHolidayRows(rows, thisYear) {
  const { map, headerRow } = mapColumns(rows, HOLIDAY_SPEC, ['date', 'name']);
  const holidays = [];
  const errors = [];
  for (const { rowNumber, values } of rows) {
    if (rowNumber <= headerRow || values.every((v) => v == null || v === '')) continue;
    const get = (k) => (k in map ? values[map[k]] : null);
    const name = text(get('name'));
    let rawDate = get('date');
    let rawEnd = get('end');
    const range = typeof rawDate === 'string' && rawEnd == null ? DATE_RANGE.exec(rawDate) : null;
    if (range && parseDateCell(range[1]) && parseDateCell(range[2])) [rawDate, rawEnd] = [range[1], range[2]];
    const date = parseDateCell(rawDate);
    const end = rawEnd == null ? null : parseDateCell(rawEnd);
    const type = holidayType(get('type'));

    const problems = [];
    if (!name) problems.push('the holiday name is empty');
    else if (name.length > 160) problems.push('the holiday name is longer than 160 characters');
    if (rawDate == null) problems.push('the date is empty');
    else if (!date) problems.push(`“${text(rawDate)}” is not a real date (use DD-MM-YYYY)`);
    if (rawEnd != null && !end) problems.push(`end date “${text(rawEnd)}” is not a real date (use DD-MM-YYYY)`);
    if (date && end && end < date) problems.push('the end date is before the date');
    const year = date ? Number(date.slice(0, 4)) : null;
    if (year && (year < thisYear - 1 || year > thisYear + 2)) problems.push(`the year ${year} looks wrong`);
    if (type === null) problems.push(`type “${text(get('type'))}” is not one of: ${HOLIDAY_TYPE_NAMES.join(', ')}`);
    if (problems.length) {
      errors.push({ row: rowNumber, message: `${problems.join('; ')}.` });
      continue;
    }
    const until = end && end !== date ? end : null; // an end date on the same day is a one-day holiday
    holidays.push({ row: rowNumber, date, end: until, name, type: type ?? (until ? 'vacation' : 'gazetted') });
  }
  return { holidays, errors };
}

/** Blank sheet for the High Court's list: Holidays (imported) + How to fill (never imported). */
export async function holidayTemplate(year) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Holidays');
  ws.columns = [
    { header: 'Date', key: 'date', width: 14, style: { numFmt: 'dd-mm-yyyy' } },
    { header: 'End date', key: 'end', width: 14, style: { numFmt: 'dd-mm-yyyy' } },
    { header: 'Holiday', key: 'name', width: 46 },
    { header: 'Type', key: 'type', width: 16 },
  ];
  styleHeader(ws);
  ws.dataValidations.add('D2:D500', {
    type: 'list', allowBlank: true, formulae: [`"${HOLIDAY_TYPE_NAMES.join(',')}"`],
    showErrorMessage: true, errorTitle: 'Type', error: `Choose ${HOLIDAY_TYPE_NAMES.join(', ')}.`,
  });

  const help = wb.addWorksheet('How to fill');
  help.columns = [{ header: 'How to fill the Holidays sheet (this sheet is not imported)', key: 'a', width: 110 }];
  styleHeader(help);
  [
    'Copy the High Court’s holiday notification into the Holidays sheet: one row per holiday.',
    `Date — the day of the holiday, as DD-MM-YYYY (e.g. 26-01-${year}).`,
    'End date — only for vacations and breaks that run over several days (e.g. Date 01-06, End date 30-06). Leave it empty otherwise.',
    'Holiday — the name as in the notification (e.g. Republic Day).',
    'Type — Gazetted, Court (court / local holidays), Vacation or Association. If empty: Vacation when there is an end date, otherwise Gazetted.',
    'Holidays already in the calendar (same date and name) are skipped, so the same sheet can be uploaded again.',
    'Admin → Court Holidays → Import High Court list → Check sheet shows every row, and any problem, before anything is added.',
    '',
    'Examples:',
    `26-01-${year}  |  (empty)  |  Republic Day  |  Gazetted`,
    `01-06-${year}  |  30-06-${year}  |  Summer vacation (civil courts)  |  Vacation`,
  ].forEach((a) => help.addRow({ a }));
  return wb.xlsx.writeBuffer();
}
