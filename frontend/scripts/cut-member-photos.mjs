// Cuts the members' profile photos out of the sheets in image-sources/members-*.png
// → public/images/members/first-last-name.webp. Run from frontend/: node scripts/cut-member-photos.mjs
//
// A sheet is a grid of photos, each with the member's name on a dark blue plate under it. Two kinds:
//   photos in gold rings   only the names are needed, in reading order
//   photos on square cards also where the cards are: cols = the middle of each column, rows = [top of the photo,
//                          top of the name plate], trim = rows left out above the plate (its gold edge),
//                          marks = [left, top, right, bottom] of spots to paint over with the background above them
// Adding a sheet: save it in image-sources/, list it below, add the same names to PHOTO_NAMES in
// backend/prisma/seed-data/members.js, then run `npm run db:seed:member-photos` in backend/.
import fs from 'node:fs';
import sharp from 'sharp';

const OUT = 'public/images/members/';
const SHEETS = {
  'members-1.png': {
    cols: [137, 388, 641, 896, 1150, 1401], rows: [[165, 316], [362, 512], [559, 708], [754, 898]], trim: 8,
    marks: [[1452, 864, 1476, 880]], // a grey spot behind Balwinder Singh Grewal's shoulder
    names: [
      'Aarti Saini', 'Ajay Gupta', 'Ajay Rana', 'Ajay Saini', 'Ajay Verma', 'Amandeep Kaur Bajwa',
      'Amandeep Kaur Cheema', 'Amanpreet Singh Sandhu', 'Amrik Singh Gill', 'Amrik Singh Sohal', 'Amrik Singh Virk', 'Anil Kumar Goyal',
      'Anjali Sharma', 'Anjali Sood', 'Ankita Mehta', 'Arun Sharma', 'Ashok Bhardwaj', 'Baljinder Singh Bedi',
      'Baljinder Singh Bhullar', 'Baljinder Singh Gill', 'Baljinder Singh Mann', 'Baljinder Singh Sekhon', 'Baljinder Singh Sidhu', 'Balwinder Singh Grewal',
    ],
  },
  'members-2.png': {
    names: [
      'Charanjit Singh Brar', 'Charanjit Singh Mann', 'Charanjit Singh Sidhu', 'Charanjit Singh Virk', 'Davinder Singh Bhullar',
      'Davinder Singh Kahlon', 'Deepak Arora', 'Deepika Goyal', 'Deepika Gupta', 'Deepika Malhotra',
      'Deepika Sood', 'Divya Verma', 'Gagandeep Singh Bajwa', 'Gagandeep Singh Brar', 'Gagandeep Singh Randhawa',
      'Gaurav Bansal', 'Gurinder Singh Dhillon', 'Gurleen Kaur', 'Gurpreet Singh Kahlon', 'Gurpreet Singh Walia',
      'Harjit Singh Sekhon', 'Harjit Singh Sidhu', 'Harleen Kaur Gill', 'Harpreet Kaur Brar',
    ],
  },
  'members-3.png': {
    names: [
      'Harpreet Kaur Kahlon', 'Harpreet Kaur Randhawa', 'Harpreet Singh Chahal', 'Inderjit Singh Gill', 'Inderjit Singh Mann', 'Inderjit Singh Randhawa',
      'Inderjit Singh Sandhu', 'Inderjit Singh Walia', 'Isha Thakur', 'Jagdeep Singh Aulakh', 'Jagdeep Singh Grewal', 'Jasleen Kaur',
      'Jaspreet Kaur', 'Jaspreet Singh Randhawa', 'Jasvir Singh Kahlon', 'Kamaljeet Kaur', 'Kuldeep Singh Aulakh', 'Kunal Bhardwaj',
      'Kunal Malhotra', 'Lakhwinder Singh Kahlon', 'Mandeep Singh Bhullar', 'Mandeep Singh Cheema', 'Manjit Kaur Sekhon', 'Manjit Kaur Sidhu',
    ],
  },
  'members-4.png': {
    cols: [136, 390, 642, 895, 1148, 1401], rows: [[170, 320], [361, 509], [550, 699], [743, 892]], trim: 2,
    names: [
      'Manpreet Singh Brar', 'Meenakshi Jindal', 'Mehak Verma', 'Mehar Kaur', 'Mehar Kaur Dhillon', 'Mohit Bhardwaj',
      'Mohit Chopra', 'Mohit Garg', 'Mohit Gupta', 'Monika Chopra', 'Monika Sood', 'Monika Verma',
      'Navdeep Singh Bains', 'Naveen Arora', 'Naveen Gupta', 'Navjot Singh Virk', 'Navneet Kaur', 'Navneet Kaur Sohal',
      'Neha Bansal', 'Nidhi Garg', 'Nidhi Kaushal', 'Nisha Goyal', 'Nisha Mittal', 'Nitin Chopra',
    ],
  },
  'members-5.png': {
    cols: [136, 389, 643, 898, 1153, 1404], rows: [[161, 307], [386, 514], [595, 722], [802, 925]], trim: 3,
    names: [
      'Nitin Kaushal', 'Pankaj Arora', 'Pankaj Chopra', 'Pankaj Gupta', 'Pankaj Mittal', 'Paramjit Singh Bedi',
      'Paramjit Singh Grewal', 'Parminder Kaur', 'Payal Jindal', 'Payal Sharma', 'Pooja Verma', 'Prabhleen Kaur',
      'Prabhleen Kaur Aulakh', 'Prabhleen Kaur Bedi', 'Prabhleen Kaur Grewal', 'Pradeep Bansal', 'Pradeep Garg', 'Preeti Bansal',
      'Preeti Kapoor', 'Preeti Verma', 'Priya Bhardwaj', 'Rahul Gupta', 'Rajiv Sharma', 'Ravinder Pal Singh',
    ],
  },
  'members-6.png': {
    cols: [136, 389, 642, 896, 1150, 1402], rows: [[177, 299], [395, 508], [601, 702], [795, 888]], trim: 2,
    names: [
      'Ritika Sood', 'Ritu Sood', 'Ritu Thakur', 'Rohit Arora', 'Rohit Kapoor', 'Rohit Sharma',
      'Rupinder Singh Sidhu', 'Sakshi Kapoor', 'Sandeep Kaur Cheema', 'Sanjeev Bhardwaj', 'Sanjeev Chopra', 'Sanjeev Malhotra',
      'Sanjeev Saini', 'Sarabjit Singh Bhullar', 'Sarabjit Singh Sohal', 'Shalini Kapoor', 'Shruti Bansal', 'Shruti Mittal',
      'Simranjit Kaur', 'Sonia Sood', 'Sukhdev Singh Virk', 'Sukhwinder Kaur Toor', 'Sumit Bansal', 'Sumit Rana',
    ],
  },
  'members-7.png': {
    cols: [193, 577, 960, 1344], rows: [[163, 311], [439, 585], [711, 845]], trim: 3,
    names: [
      'Swati Kaushal', 'Tanvi Kapoor', 'Taranjit Singh Sohal', 'Taranjit Singh Virk',
      'Tavleen Kaur Sekhon', 'Tejinder Singh Sidhu', 'Varinder Singh Mann', 'Varinder Singh Sohal',
      'Vikram Malhotra', 'Vinay Saini', 'Vivek Bhardwaj', 'Yadwinder Singh Aulakh',
    ],
  },
};
const HEADROOM = 0.11; // empty space above the head, as a share of the photo's height
const CARD_HEADROOM = 0.15; // the same for photos on cards
const SCALE = 2; // saved larger than on the sheet, for sharp screens and the printed ID card

const slug = (name) => name.toLowerCase().replace(/\s+/g, '-');

async function readSheet(file, marks) {
  const { data, info } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const at = (x, y) => { const i = (y * info.width + x) * 3; return [data[i], data[i + 1], data[i + 2]]; };
  for (const [left, top, right, bottom] of marks) {
    for (let y = top; y < bottom; y++) for (let x = left; x < right; x++) if (Math.max(...at(x, y)) > 60) data.set(at(x, top - 2), (y * info.width + x) * 3); // not the black coat
  }
  return { at, width: info.width, height: info.height };
}
const isNavy = ([r, g, b]) => r < 45 && g < 60 && b > 32 && b < 125 && b - r > 28;
const isGold = ([r, g, b]) => r > 120 && g > 80 && r - b > 22;

/** The name plates, in reading order: { top, cx }. The top of a plate is a few rows of one long dark blue line. */
function findPlates({ at, width, height }) {
  const GAP = 8; // a few lighter points don't end the line
  const plates = [];
  for (let y = 0; y < height - 40; y++) {
    for (let x = 0, start = -1, last = -1; x <= width + GAP; x++) {
      if (x < width && isNavy(at(x, y))) { if (start < 0) start = x; last = x; continue; }
      if (start < 0 || x - last <= GAP) continue;
      const line = { top: y, wide: last - start + 1, cx: Math.round((start + last) / 2) };
      start = -1;
      if (line.wide < 195 || line.wide > 250) continue;
      const known = plates.find((p) => Math.abs(p.cx - line.cx) < 60 && y - p.top < 60);
      if (!known) plates.push({ ...line, rows: 1 });
      else { known.rows++; if (line.wide > known.wide) Object.assign(known, { wide: line.wide, cx: line.cx }); }
    }
  }
  const found = plates.filter((p) => p.rows >= 3).sort((a, b) => a.top - b.top);
  const rows = [];
  for (const p of found) { const row = rows.at(-1); if (row && p.top - row[0].top < 60) row.push(p); else rows.push([p]); }
  return rows.flatMap((row) => row.sort((a, b) => a.cx - b.cx));
}

function cut(sheet, plate) {
  const { at } = sheet;
  // Up from the plate: first its light or gold edge, then the black coat.
  const coat = (y) => [-60, -50, -40, 40, 50, 60].filter((d) => at(plate.cx + d, y).every((v) => v < 85)).length >= 5;
  let bottom = plate.top - 1;
  while (coat(bottom) && plate.top - bottom < 8) bottom--;
  while (!coat(bottom) && plate.top - bottom < 16) bottom--;
  bottom--;
  // The ring: its highest point is a thin gold line with a light background above and below (so not skin, hair, a
  // turban or the plate above). Then it is followed column by column to both sides.
  const light = (x, y) => at(x, y).every((v) => v > 190);
  const warm = (x, y) => at(x, y)[0] - at(x, y)[2];
  const thinLine = (x, y) => {
    const line = Math.max(warm(x, y - 1), warm(x, y), warm(x, y + 1));
    return line > 22 && light(x, y - 4) && light(x, y + 5) && line - warm(x, y - 4) > 15 && warm(x, y + 5) < 15;
  };
  let top = Math.max(plate.top - 190, 5);
  while (!(isGold(at(plate.cx, top)) && [-10, -5, 0, 5, 10].every((d) => thinLine(plate.cx + d, top)))) {
    if (++top > plate.top - 120) throw new Error(`No ring found above the name plate at ${plate.cx}, ${plate.top}.`);
  }
  const half = 90;
  const ring = new Map([[plate.cx, top]]);
  for (const dir of [-1, 1]) {
    for (let d = 1, y = top; d <= half; d++) {
      const x = plate.cx + dir * d;
      const near = [0, 1, 2, 3, 4, 5, 6, -1].map((n) => y + n).filter((n) => isGold(at(x, n)));
      if (near.length) y = near.at(0);
      ring.set(x, y);
    }
  }
  const inside = (x) => { let y = ring.get(x); while (isGold(at(x, y)) || isGold(at(x, y + 1))) y++; return y + 2; };
  const edge = new Map([...ring.keys()].map((x) => [x, inside(x)]));
  // The head: the first row with something clearly darker than the background.
  const back = at(plate.cx, edge.get(plate.cx));
  const solid = (x, y) => back.reduce((sum, v, i) => sum + Math.abs(v - at(x, y)[i]), 0) > 150;
  let head = top + 5;
  const headSpan = (y) => { const xs = []; for (let x = plate.cx - 60; x <= plate.cx + 60; x++) if (y > edge.get(x) && solid(x, y)) xs.push(x); return xs; };
  while (headSpan(head).length < 12) head++;
  const span = headSpan(head + 35);
  const cx = Math.round((plate.cx + (span[0] + span.at(-1)) / 2) / 2);

  let height, width, left, start;
  const measure = () => {
    height = Math.round((bottom - head) / (1 - HEADROOM));
    width = Math.round((height * 6) / 7); // the shape photos have on the site
    left = cx - Math.round(width / 2);
    start = bottom - height;
  };
  // The ring comes in again at the bottom corners: stop above it.
  const isRing = ([r, g, b]) => r > 150 && g > 110 && r - b > 30;
  const ringInCorners = () => {
    for (let y = bottom - 25; y < bottom; y++) for (let d = 0; d < 12; d++) if (isRing(at(left + d, y)) || isRing(at(left + width - 1 - d, y))) return true;
    return false;
  };
  for (measure(); ringInCorners() && plate.top - bottom < 30; measure()) bottom--;
  // Above the inside of the ring: the photo's own background, carried on upwards.
  const fill = new Map();
  for (let x = left; x < left + width; x++) {
    const sum = [0, 0, 0]; let n = 0;
    for (let k = x - 14; k <= x + 14; k++) { if (!edge.has(k) || solid(k, edge.get(k))) continue; at(k, edge.get(k)).forEach((v, i) => { sum[i] += v; }); n++; }
    fill.set(x, sum.map((v) => Math.round(v / n)));
  }
  const px = Buffer.alloc(width * height * 3);
  for (let j = 0; j < height; j++) {
    for (let i = 0; i < width; i++) {
      const x = left + i, y = start + j;
      px.set(y < edge.get(x) ? fill.get(x) : at(x, y), (j * width + i) * 3);
    }
  }
  return { px, width, height };
}

/** A photo on a square card: a square cut, because the heads are large and the cards have room at the sides. */
function cutCard({ at }, cx, [top, plateTop], trim) {
  const bottom = plateTop - trim;
  const first = top + 1; // below the card's edge
  const back = at(cx - 80, first + 6);
  const solid = (x, y) => back.reduce((sum, v, i) => sum + Math.abs(v - at(x, y)[i]), 0) > 80; // also a light blue turban
  const span = (y) => { const xs = []; for (let x = cx - 70; x <= cx + 70; x++) if (solid(x, y)) xs.push(x); return xs; };
  let head = first;
  while (span(head).length < 10) head++;
  const wide = span(head + 30);
  const size = Math.round((bottom - head) / (1 - CARD_HEADROOM));
  const left = Math.round((wide[0] + wide.at(-1)) / 2 - size / 2);
  const start = bottom - size;
  // Above the card: its own background, carried on upwards (over the head: between the colours at its two sides).
  const [l, r] = [wide[0] - 4, wide.at(-1) + 4];
  const fill = (x) => {
    if (x <= l || x >= r) return at(x, first + 1);
    return at(l, first + 1).map((v, i) => v + ((at(r, first + 1)[i] - v) * (x - l)) / (r - l));
  };
  const raw = Array.from({ length: size + 24 }, (_, i) => fill(left - 12 + i));
  const px = Buffer.alloc(size * size * 3);
  for (let i = 0; i < size; i++) {
    const near = raw.slice(i, i + 25); // 12 columns to each side
    const smooth = [0, 1, 2].map((c) => Math.round(near.reduce((sum, v) => sum + v[c], 0) / near.length));
    for (let j = 0; j < size; j++) px.set(start + j < first ? smooth : at(left + i, start + j), (j * size + i) * 3);
  }
  return { px, width: size, height: size };
}

fs.mkdirSync(OUT, { recursive: true });
for (const [file, { names, cols, rows, trim, marks = [] }] of Object.entries(SHEETS)) {
  const sheet = await readSheet(`image-sources/${file}`, marks);
  const photos = cols
    ? rows.flatMap((row) => cols.map((cx) => () => cutCard(sheet, cx, row, trim)))
    : findPlates(sheet).map((plate) => () => cut(sheet, plate));
  if (photos.length !== names.length) throw new Error(`${file}: ${photos.length} photos found, ${names.length} names listed.`);
  for (const [i, name] of names.entries()) {
    const { px, width, height } = photos[i]();
    await sharp(px, { raw: { width, height, channels: 3 } }).resize({ width: width * SCALE, kernel: 'lanczos3' }).webp({ quality: 84 }).toFile(`${OUT}${slug(name)}.webp`);
    console.log(`${OUT}${slug(name)}.webp`);
  }
}
