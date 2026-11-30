// Tiny in-memory store so the design preview feels real (add/edit a case and
// it shows everywhere). Replace these functions with API calls later:
//   GET/POST/PATCH /api/diary/cases
import { useSyncExternalStore } from 'react';
import { cases as seed } from '../data/cases';

let state = seed;
const subs = new Set();
const emit = () => subs.forEach((f) => f());

export const caseStore = {
  subscribe: (f) => (subs.add(f), () => subs.delete(f)),
  get: () => state,
  upsert(c) {
    state = state.some((x) => x.id === c.id) ? state.map((x) => (x.id === c.id ? c : x)) : [c, ...state];
    emit();
  },
  remove(id) {
    state = state.filter((x) => x.id !== id);
    emit();
  },
};

export const useCases = () => useSyncExternalStore(caseStore.subscribe, caseStore.get);
