// Courts for the e-Diary case form and the My Cases filter, from the database:
// GET /api/courts (Court table). Loaded once per visit and shared.
// The list is edited in Admin → Website Content → Courts.
import { useEffect, useState } from 'react';
import { api } from './api';

let loaded = null; // string[] once loaded
let request = null; // the request in flight, shared

function load() {
  request ??= api.get('/courts')
    .then((d) => (loaded = d.courts ?? []))
    .finally(() => { request = null; });
  return request;
}

/** After the list was changed in the admin panel: load it again when it is next needed. */
export function forgetCourts() { loaded = null; }

/** → { courts: string[] — [] until loaded, ready: true once loaded (or failed), failed: true if it could not load } */
export function useCourtList() {
  const [state, setState] = useState(() => (loaded ? { courts: loaded, failed: false } : null));
  useEffect(() => {
    if (state) return undefined;
    let current = true;
    load().then(
      (list) => { if (current) setState({ courts: list, failed: false }); },
      () => { if (current) setState({ courts: [], failed: true }); }, // the next visit tries again
    );
    return () => { current = false; };
  }, [state]);
  return { courts: state?.courts ?? [], ready: state !== null, failed: Boolean(state?.failed) };
}
