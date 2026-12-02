// Talks to the Node.js API. Every path is relative to /api, which Vite (dev)
// or Nginx / Vercel rewrites (production) forward to the backend.
// The session is an httpOnly cookie, so nothing is stored in the browser.
import { useCallback, useEffect, useRef, useState } from 'react';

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
    const detail = data?.details?.length && data.details[0]?.message ? ` (${data.details.map((d) => (d.field ? `${d.field}: ${d.message}` : d.message)).slice(0, 3).join('; ')})` : '';
    throw new ApiError((data?.error || `Request failed (${res.status})`) + (res.status === 400 ? detail : ''), res.status, data?.details);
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

/** Download a file (Excel export, templates, private documents) with the session cookie. */
export async function download(path, fallbackName = 'download') {
  const res = await fetch(`/api${path}`, { credentials: 'same-origin' });
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw new ApiError(data?.error || `Download failed (${res.status})`, res.status);
  }
  const name = /filename="?([^"]+)"?/.exec(res.headers.get('content-disposition') || '')?.[1] || fallbackName;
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

/**
 * Load data for a screen.
 *   const { data, loading, error, reload, setData } = useApi('/notices?tag=Courts');
 * Pass null as the path to skip loading (e.g. until an id is known).
 * Re-fetches whenever the path changes.
 */
export function useApi(path, { keepPrevious = true } = {}) {
  const [state, setState] = useState({ data: undefined, loading: Boolean(path), error: null });
  const [tick, setTick] = useState(0);
  const mounted = useRef(true);
  useEffect(() => () => { mounted.current = false; }, []);

  useEffect(() => {
    if (!path) {
      setState({ data: undefined, loading: false, error: null });
      return undefined;
    }
    const ctrl = new AbortController();
    setState((s) => ({ data: keepPrevious ? s.data : undefined, loading: true, error: null }));
    api.get(path, { signal: ctrl.signal })
      .then((data) => { if (mounted.current) setState({ data, loading: false, error: null }); })
      .catch((error) => { if (error.name !== 'AbortError' && mounted.current) setState((s) => ({ ...s, loading: false, error })); });
    return () => ctrl.abort();
  }, [path, tick, keepPrevious]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  const setData = useCallback((fn) => setState((s) => ({ ...s, data: typeof fn === 'function' ? fn(s.data) : fn })), []);
  return { ...state, reload, setData };
}
