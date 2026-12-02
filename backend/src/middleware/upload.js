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

function storageFor(folder, isPrivate) {
  const dir = path.join(isPrivate ? PRIVATE_DIR : PUBLIC_DIR, folder);
  fs.mkdirSync(dir, { recursive: true });
  return multer.diskStorage({
    destination: dir,
    filename: (_req, file, cb) =>
      cb(null, `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${path.extname(file.originalname).toLowerCase()}`),
  });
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
    fileFilter: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      if (rule.exts.includes(ext)) return cb(null, true);
      const hint = ext === '.xls' ? ' Old .xls files are not supported — save the sheet as .xlsx.' : '';
      cb(new HttpError(400, `Only ${rule.exts.join(', ')} files are allowed.${hint}`));
    },
  });
}

/** Public URL for a file saved by upload(). */
export const fileUrl = (file, folder) => `/uploads/${folder}/${file.filename}`;

/** Delete a previously uploaded public file (ignores seed images under /images). */
export function removePublicFile(url) {
  if (!url?.startsWith('/uploads/')) return;
  const target = path.join(PUBLIC_DIR, url.slice('/uploads/'.length));
  if (!target.startsWith(PUBLIC_DIR)) return;
  fs.promises.unlink(target).catch(() => {});
}
