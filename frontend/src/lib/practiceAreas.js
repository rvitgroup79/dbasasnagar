// Practice areas for the forms (sign-up, profile, admin member forms, directory),
// from the database: GET /api/practice-areas (PracticeArea table). Loaded once per
// visit and shared by every form that asks for it.
import { useEffect, useState } from 'react';
import { api } from './api';

let loaded = null; // string[] once loaded
let request = null; // the request in flight, shared

function load() {
  request ??= api.get('/practice-areas')
    .then((d) => (loaded = d.areas ?? []))
    .finally(() => { request = null; });
  return request;
}

/** → { areas: string[] — [] until loaded, ready: true once loaded (or failed) } */
export function usePracticeAreas() {
  const [areas, setAreas] = useState(loaded);
  useEffect(() => {
    if (areas) return undefined;
    let current = true;
    (loaded ? Promise.resolve(loaded) : load()).then(
      (list) => { if (current) setAreas(list); },
      () => { if (current) setAreas([]); }, // a failed load leaves the forms with no list; the next visit tries again
    );
    return () => { current = false; };
  }, [areas]);
  return { areas: areas ?? [], ready: areas !== null };
}
