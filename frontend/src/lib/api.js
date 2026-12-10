// Talks to the Node.js API. Every path is relative to /api, which Vite (dev)
// or Nginx / Vercel rewrites (production) forward to the backend.
// The session is an httpOnly cookie, so nothing is stored in the browser.
import { useCallback, useEffect, useState } from 'react';

export class ApiError extends Error {
  constructor(message, status, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

/** Build "?a=1&b=2" from an object, skipping empty values. */
export function qs(params = {}) {
  const p = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '' && v !== false) p.set(k, String(v));
  });
  const s = p.toString();
  return s ? `?${s}` : '';
}

/** API field name → words for messages: "practiceArea" → "Practice area", "rows.2.amount" → "Amount (row 3)". */
export function fieldLabel(path) {
  const parts = String(path).split('.');
  const name = [...parts].reverse().find((p) => !/^\d+$/.test(p)) ?? String(path);
  const words = name.replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase();
  const row = parts.find((p) => /^\d+$/.test(p));
  return words.charAt(0).toUpperCase() + words.slice(1) + (row === undefined ? '' : ` (row ${Number(row) + 1})`);
}

const sentence = (s) => (/[.!?]$/.test(s) ? s : `${s}.`);

async function request(method, path, body, { signal } = {}) {
  const opts = { method, credentials: 'same-origin', headers: { Accept: 'application/json' }, signal };
  if (body instanceof FormData) opts.body = body;
  else if (body !== undefined) {
    opts.headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(body);
  }
  let res;
  try {
    res = await fetch(`/api${path}`, opts);
  } catch (err) {
    if (err.name === 'AbortError') throw err;
    throw new ApiError('Cannot reach the server. Check your internet connection and try again.', 0);
  }
  const isJson = (res.headers.get('content-type') || '').includes('application/json');
  const data = isJson ? await res.json().catch(() => null) : null;
  if (!res.ok) {
    if (res.status === 401) window.dispatchEvent(new Event('dba:unauthorized'));
    // "Please correct the details below. Chamber: Use at most 20 characters."
    const detail = res.status === 400 && data?.details?.length && data.details[0]?.message
      ? ` ${data.details.slice(0, 3).map((d) => (d.field ? `${fieldLabel(d.field)}: ${sentence(d.message)}` : sentence(d.message))).join(' ')}`
      : '';
    throw new ApiError((data?.error || `Request failed (${res.status})`) + detail, res.status, data?.details);
  }
  return data;
}

export const api = {
  get: (path, opts) => request('GET', path, undefined, opts),
  post: (path, body) => request('POST', path, body ?? {}),
  put: (path, body) => request('PUT', path, body),
  patch: (path, body) => request('PATCH', path, body),
  del: (path) => request('DELETE', path),
};

/** Turn a plain object into FormData for file uploads (skips undefined/null). */
export function formData(fields = {}) {
  const fd = new FormData();
  Object.entries(fields).forEach(([k, v]) => {
    if (v === undefined || v === null) return;
    if (Array.isArray(v) && v[0] instanceof Blob) v.forEach((f) => fd.append(k, f));
    else fd.append(k, v instanceof Blob ? v : typeof v === 'object' ? JSON.stringify(v) : String(v));
  });
  return fd;
}

/**
 * Download a file (Excel export, templates, private documents) with the session cookie.
 * The file is named as the server says (else `fallbackName`); `{ name }` names it here instead.
 */
export async function download(path, fallbackName = 'download', { name: fileName } = {}) {
  const res = await fetch(`/api${path}`, { credentials: 'same-origin' });
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw new ApiError(data?.error || `Download failed (${res.status})`, res.status);
  }
  const name = fileName || /filename="?([^"]+)"?/.exec(res.headers.get('content-disposition') || '')?.[1] || fallbackName;
  const url = URL.createObjectURL(await res.blob());
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Open a private file (e.g. enrolment certificate) in a new tab. */
export async function openFile(path) {
  const res = await fetch(`/api${path}`, { credentials: 'same-origin' });
  if (!res.ok) throw new ApiError('File not available', res.status);
  const url = URL.createObjectURL(await res.blob());
  window.open(url, '_blank', 'noopener');
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

const REFRESH_MS = 2000;

/**
 * Load data for a screen.
 *   const { data, loading, error, reload, setData } = useApi('/notices?tag=Courts');
 * Pass null as the path to skip loading (e.g. until an id is known).
 * Re-fetches whenever the path changes.
 * refreshWhile(data): as long as it returns true, quietly asks again every 2 seconds (no loading
 * state), e.g. until a notice has finished sending.
 */
export function useApi(path, { keepPrevious = true, refreshWhile } = {}) {
  const [state, setState] = useState({ data: undefined, loading: Boolean(path), error: null });
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!path) {
      setState({ data: undefined, loading: false, error: null });
      return undefined;
    }
    // When the screen closes or the path changes, the old request is left to finish and its
    // result is ignored (not aborted). Aborting made React StrictMode's dev-only double mount
    // show up in DevTools as a red "canceled" copy of every request.
    let current = true;
    setState((s) => ({ data: keepPrevious ? s.data : undefined, loading: true, error: null }));
    api.get(path)
      .then((data) => { if (current) setState({ data, loading: false, error: null }); })
      .catch((error) => { if (current) setState((s) => ({ ...s, loading: false, error })); });
    return () => { current = false; };
  }, [path, tick, keepPrevious]);

  const unfinished = Boolean(path && !state.loading && state.data !== undefined && refreshWhile?.(state.data));
  useEffect(() => {
    if (!unfinished) return undefined;
    let current = true;
    // Each answer is a new state, which starts the next wait. A failed try keeps the data and tries again.
    const timer = setTimeout(() => {
      api.get(path)
        .then((data) => { if (current) setState({ data, loading: false, error: null }); })
        .catch(() => { if (current) setState((s) => ({ ...s })); });
    }, REFRESH_MS);
    return () => { current = false; clearTimeout(timer); };
  }, [unfinished, path, state]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  const setData = useCallback((fn) => setState((s) => ({ ...s, data: typeof fn === 'function' ? fn(s.data) : fn })), []);
  return { ...state, reload, setData };
}
