// Titles hidden for good (detail page → Hide). They never show in lists, search, the hero or
// Continue watching. Kept for the whole TV; with Kids mode on they cannot be opened either.
import * as store from './store.js';

export function list() {
  const l = store.settings().blockedTitles;
  return Array.isArray(l) ? l : [];
}

export function isBlocked(id) {
  if (!id) return false;
  const s = String(id);
  return list().some((x) => x.id === s || s.indexOf(x.id + ':') === 0);
}

export function block(meta) {
  if (!meta || !meta.id || isBlocked(meta.id)) return;
  store.saveSettings({ blockedTitles: list().concat([{ id: meta.id, name: meta.name || meta.id, type: meta.type || '' }]) });
}

export function unblock(id) {
  store.saveSettings({ blockedTitles: list().filter((x) => x.id !== id) });
}

export function filter(items) {
  if (!Array.isArray(items) || !list().length) return items;
  return items.filter((m) => !isBlocked(m && (m.id || m.imdb_id || m._id)));
}
