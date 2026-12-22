// Member photos from Google Drive links: the "Upload Your Photo" column of the Bar's Google Form responses
// sheet (Admin → Members → Import). Each photo is downloaded once and saved in uploads/photos, so the site
// shows our copy and never links to Drive.
//
// Google Form uploads are private: the owner of the form must share its upload folder (or the files) as
// "Anyone with the link — Viewer", otherwise Drive answers with its sign-in page.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { PUBLIC_DIR } from '../middleware/upload.js';

const MAX_BYTES = 8 * 1024 * 1024; // as for photos uploaded on the site
const FOLDER = 'photos';

/** "https://drive.google.com/open?id=X", ".../file/d/X/view", ".../uc?id=X" → X; null when not a Drive file link. */
export function driveFileId(link) {
  let u;
  try { u = new URL(String(link).trim().split(/[\s,]+/)[0]); } catch { return null; } // a form can hold several files: the first
  if (!/(^|\.)(drive|docs)\.google\.com$/.test(u.hostname)) return null;
  const id = u.searchParams.get('id') ?? u.pathname.match(/\/d\/([\w-]+)/)?.[1];
  return id && /^[\w-]{10,}$/.test(id) ? id : null;
}

export class PhotoError extends Error {}

/** The kind of image from its first bytes (the Content-Type from Drive is not always right). */
function imageType(buf) {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return '.jpg';
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return '.png';
  if (buf.toString('latin1', 0, 4) === 'RIFF' && buf.toString('latin1', 8, 12) === 'WEBP') return '.webp';
  return null;
}

/** Downloads the file behind a Drive link → { buffer, ext }. Throws a PhotoError saying what is wrong. */
export async function fetchDrivePhoto(link) {
  const id = driveFileId(link);
  if (!id) throw new PhotoError('not a Google Drive file link');
  let res;
  try {
    // Only Drive's own address is fetched: the id is all that comes from the sheet.
    res = await fetch(`https://drive.google.com/uc?export=download&id=${encodeURIComponent(id)}`, { redirect: 'follow', signal: AbortSignal.timeout(30_000) });
  } catch {
    throw new PhotoError('Google Drive could not be reached');
  }
  if (res.status === 404) throw new PhotoError('the file is not on Google Drive any more');
  if (!res.ok) throw new PhotoError(`Google Drive answered ${res.status}`);
  if (Number(res.headers.get('content-length')) > MAX_BYTES) throw new PhotoError('the photo is larger than 8 MB');
  const buffer = Buffer.from(await res.arrayBuffer());
  if (buffer.length > MAX_BYTES) throw new PhotoError('the photo is larger than 8 MB');
  const ext = imageType(buffer);
  if (!ext) {
    if (/text\/html/.test(res.headers.get('content-type') ?? '')) throw new PhotoError('the photo is private on Google Drive (share it as “Anyone with the link”)');
    if (buffer.toString('latin1', 4, 8) === 'ftyp') throw new PhotoError('the photo is HEIC (iPhone) — only JPG, PNG or WebP can be shown');
    throw new PhotoError('the file is not a JPG, PNG or WebP photo');
  }
  return { buffer, ext };
}

/** Downloads the photo and saves it in uploads/photos → its public URL ("/uploads/photos/…"). */
export async function saveDrivePhoto(link) {
  const { buffer, ext } = await fetchDrivePhoto(link);
  const dir = path.join(PUBLIC_DIR, FOLDER);
  await fs.promises.mkdir(dir, { recursive: true });
  const file = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;
  await fs.promises.writeFile(path.join(dir, file), buffer);
  return `/uploads/${FOLDER}/${file}`;
}

/**
 * Runs jobs a few at a time: worker(job) → result. Returns the results in the order of the jobs
 * (a failed job → { error }).
 */
export async function eachLimited(jobs, limit, worker) {
  const out = new Array(jobs.length);
  let next = 0;
  const run = async () => {
    while (next < jobs.length) {
      const i = next++;
      try { out[i] = await worker(jobs[i]); } catch (err) { out[i] = { error: err }; }
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, jobs.length) }, run));
  return out;
}
