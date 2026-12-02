import { z } from 'zod';
import { isDateString } from './dates.js';

export class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

export const notFound = (what = 'Record') => new HttpError(404, `${what} not found`);

// Plain-English validation messages for every schema. A message written in a
// schema itself (e.g. 'Use at least 8 characters') still takes priority.
const units = { string: 'characters', array: 'items', set: 'items', file: 'bytes' };
z.config({
  customError: (iss) => {
    const unit = units[iss.origin];
    if (iss.code === 'too_big') return unit ? `Use at most ${iss.maximum} ${unit}.` : `Must be ${iss.maximum} or less.`;
    if (iss.code === 'too_small') {
      if (iss.origin === 'string' && iss.minimum === 1) return 'This field is required.';
      return unit ? `Use at least ${iss.minimum} ${unit}.` : `Must be ${iss.minimum} or more.`;
    }
    if (iss.code === 'invalid_type') return iss.input === undefined || iss.input === null ? 'This field is required.' : iss.expected === 'number' ? 'Enter a number.' : undefined;
    if (iss.code === 'invalid_format' && iss.format === 'email') return 'Enter a valid email address.';
    return undefined; // zod's default message
  },
});

/** Validate input with a zod schema; throws a 400 listing each bad field. */
export function parse(schema, data) {
  const r = schema.safeParse(data);
  if (r.success) return r.data;
  throw new HttpError(
    400,
    'Please correct the details below.',
    r.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message })),
  );
}

// Reusable field types. Multipart forms send everything as strings, so
// numbers and booleans are coerced.
export const zDate = z.string().refine(isDateString, 'Use the format YYYY-MM-DD');
export const zOptDate = z.union([zDate, z.literal(''), z.null()]).optional().transform((v) => v || null);
export const zBool = z.union([z.boolean(), z.enum(['true', 'false', '1', '0', 'on'])]).transform((v) => v === true || v === 'true' || v === '1' || v === 'on');
export const zInt = z.coerce.number().int();
export const zRupees = z.coerce.number().int().min(0).max(100_000_000);
export const zText = (max = 200) => z.string().trim().min(1).max(max);
export const zOptText = (max = 200) => z.string().trim().max(max).optional().nullable().transform((v) => v || null);

/** ?page=&pageSize= → Prisma skip/take, plus a helper to shape the response. */
export function paging(query, { defaultSize = 25, maxSize = 200 } = {}) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const pageSize = Math.min(maxSize, Math.max(1, Number.parseInt(query.pageSize, 10) || defaultSize));
  return {
    skip: (page - 1) * pageSize,
    take: pageSize,
    wrap: (items, total) => ({ items, total, page, pageSize, pages: Math.ceil(total / pageSize) }),
  };
}

/** Case-insensitive "contains" filter for Prisma. */
export const ilike = (q) => ({ contains: q, mode: 'insensitive' });
