// Local "Watch later" list per profile: a quick queue separate from the Stremio Library
// (which mixes watched history and saved items). Works offline and without Trakt.
import * as store from './store.js';

const KEY = 'watchLater';
const MAX = 100;

export function list() {
  const l = store.get(KEY, []);
  return Array.isArray(l) ? l : [];
}

export function has(id) {
  return !!id && list().some((x) => x.id === id);
}

export function toggle(meta) {
  if (!meta || !meta.id) return false;
  const cur = list();
  const exists = cur.some((x) => x.id === meta.id);
  let next;
  if (exists) {
    next = cur.filter((x) => x.id !== meta.id);
  } else {
    next = [
      {
        id: meta.id,
        type: meta.type || 'movie',
        name: meta.name || '',
        poster: meta.poster || '',
        background: meta.background || '',
        at: Date.now(),
      },
    ]
      .concat(cur)
      .slice(0, MAX);
  }
  store.set(KEY, next);
  return !exists;
}
