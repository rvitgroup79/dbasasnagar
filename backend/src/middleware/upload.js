// File uploads. Public files (forms, photos, notice PDFs) are served from
// /uploads/...; private files (enrolment certificates) only through an
// authenticated admin route.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { config } from '../config/env.js';
import { HttpError } from '../lib/http.js';

export const UPLOAD_ROOT = path.resolve(config.uploadDir);
export const PUBLIC_DIR = path.join(UPLOAD_ROOT, 'public');
export const PRIVATE_DIR = path.join(UPLOAD_ROOT, 'private');

const MB = 1024 * 1024;
const KINDS = {
  image: { exts: ['.jpg', '.jpeg', '.png', '.webp'], max: 8 * MB },
  pdf: { exts: ['.pdf'], max: 10 * MB },
  document: { exts: ['.pdf', '.jpg', '.jpeg', '.png'], max: 5 * MB },
  sheet: { exts: ['.xlsx', '.csv'], max: 5 * MB },
};

function folderFor(folder, isPrivate) {
  const dir = path.join(isPrivate ? PRIVATE_DIR : PUBLIC_DIR, folder);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}
const randomName = (_req, file, cb) =>
  cb(null, `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${path.extname(file.originalname).toLowerCase()}`);
const storageFor = (folder, isPrivate) => multer.diskStorage({ destination: folderFor(folder, isPrivate), filename: randomName });

/** Refuse a file whose type is not in the rule's list. */
function checkType(rule, file, cb) {
  const ext = path.extname(file.originalname).toLowerCase();
  if (rule.exts.includes(ext)) return cb(null, true);
  const hint = ext === '.xls' ? ' Old .xls files are not supported — save the sheet as .xlsx.' : '';
  return cb(new HttpError(400, `Only ${rule.exts.join(', ')} files are allowed.${hint}`));
}

/**
 * upload({ folder: 'forms', kind: 'pdf' }).single('file')
 * memory: true keeps the file in RAM (used for Excel imports that are parsed, not stored).
 */
export function upload({ folder = 'misc', kind, isPrivate = false, memory = false }) {
  const rule = KINDS[kind];
  return multer({
    storage: memory ? multer.memoryStorage() : storageFor(folder, isPrivate),
    limits: { fileSize: rule.max, files: 20 },
    fileFilter: (_req, file, cb) => checkType(rule, file, cb),
  });
}

/**
 * Different files in one form, one of each, every one with its own folder and rules:
 * uploadFields({ document: { folder, kind, isPrivate }, photo: { folder, kind } }) → req.files.document[0] …
 */
export function uploadFields(fields) {
  const rules = Object.fromEntries(Object.entries(fields).map(([name, f]) => [name, { ...KINDS[f.kind], dir: folderFor(f.folder, f.isPrivate) }]));
  const receive = multer({
    storage: multer.diskStorage({ destination: (_req, file, cb) => cb(null, rules[file.fieldname].dir), filename: randomName }),
    limits: { fileSize: Math.max(...Object.values(rules).map((r) => r.max)) },
    fileFilter: (_req, file, cb) => checkType(rules[file.fieldname], file, cb),
  }).fields(Object.keys(rules).map((name) => ({ name, maxCount: 1 })));
  const checkSizes = async (req, _res, next) => {
    const big = uploaded(req).find((f) => f.size > rules[f.fieldname].max);
    if (!big) return next();
    await discardUploads(req);
    throw new HttpError(400, 'The file is too large.', [{ field: big.fieldname, message: `The file is larger than ${rules[big.fieldname].max / MB} MB.` }]);
  };
  return [receive, checkSizes];
}

const uploaded = (req) => Object.values(req.files ?? {}).flat();
/** Delete what uploadFields() stored for this request: it was refused, so nothing uses the files. */
export const discardUploads = (req) => Promise.all(uploaded(req).map((f) => fs.promises.unlink(f.path).catch(() => {})));

/** Public URL for a file saved by upload(). */
export const fileUrl = (file, folder) => `/uploads/${folder}/${file.filename}`;

/** Delete a previously uploaded public file (ignores seed images under /images). */
export function removePublicFile(url) {
  if (!url?.startsWith('/uploads/')) return;
  const target = path.join(PUBLIC_DIR, url.slice('/uploads/'.length));
  if (!target.startsWith(PUBLIC_DIR)) return;
  fs.promises.unlink(target).catch(() => {});
}
