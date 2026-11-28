// Kids mode: the whole app shows only content for children.
// On when Settings → Kids mode is on (whole TV, optional PIN) or the active profile is a kids profile.
// Lists keep only titles whose genres look safe; opening a title also checks its age rating (TMDB key needed).
import * as store from './store.js';
import { hasTmdb, ageRating } from '../api/extras.js';

// Tabs that have no reliable age info (manga, comics, books, live TV...) are hidden.
export const HIDDEN_TABS = ['manga', 'comics', 'books', 'live', 'calendar', 'collections', 'discover'];

const FAMILY = ['family', 'kids', 'children', 'infantil', 'familia', 'família'];
const SAFE = ['animation', 'adventure', 'comedy', 'family', 'fantasy', 'musical', 'music', 'kids', 'children', 'short', 'animação', 'aventura', 'comédia', 'fantasia'];
const BLOCKED = ['horror', 'thriller', 'crime', 'war', 'erotic', 'adult', 'hentai', 'ecchi', 'reality-tv', 'talk-show', 'news', 'terror', 'suspense', 'guerra'];
// Well-known animated shows for adults that only carry Animation/Comedy genres.
const ADULT_IDS = [
  'tt0121955', // South Park
  'tt0182576', // Family Guy
  'tt0397306', // American Dad!
  'tt2861424', // Rick and Morty
  'tt0149460', // Futurama
  'tt0096697', // The Simpsons
  'tt1561755', // Bob's Burgers
  'tt3398228', // BoJack Horseman
  'tt1486217', // Archer
  'tt5363918', // Disenchantment
];

export function on() {
  const s = store.settings();
  const p = store.activeProfile();
  return s.kidsMode === true || !!(p && p.isKids);
}

export function maxAge() {
  const n = parseInt(store.settings().kidsMaxAge, 10);
  return isFinite(n) ? n : 10;
}

function genresOf(m) {
  return (m.genres || m.genre || []).map((g) => String(g).toLowerCase());
}

// Quick check from what a catalog card already carries.
export function safeMeta(m) {
  if (!m) return false;
  const id = String(m.imdb_id || m.id || '');
  if (ADULT_IDS.indexOf(id) >= 0) return false;
  const g = genresOf(m);
  if (!g.length) return false;
  if (g.some((x) => BLOCKED.indexOf(x) >= 0)) return false;
  if (g.some((x) => FAMILY.indexOf(x) >= 0)) return true;
  // Animation with only light genres (no action, drama...): cartoons, not adult anime.
  return g.indexOf('animation') >= 0 && g.every((x) => SAFE.indexOf(x) >= 0);
}

// Titles that passed the full check, so Continue watching can keep them.
function okList() {
  const l = store.get('kidsOk', []);
  return Array.isArray(l) ? l : [];
}
function markOk(id) {
  if (!id) return;
  const l = okList().filter((x) => x !== id);
  l.unshift(id);
  store.set('kidsOk', l.slice(0, 300));
}
export function isOk(id) {
  return okList().indexOf(id) >= 0;
}

export function filter(list) {
  if (!on() || !Array.isArray(list)) return list;
  return list.filter(safeMeta);
}

// Full check before a title opens: genres, then the age rating when a TMDB key is set.
export function allowed(meta) {
  if (!on()) return Promise.resolve(true);
  if (!safeMeta(meta)) return Promise.resolve(false);
  const imdb = (/^tt\d+/.exec(String(meta.imdb_id || meta.id || '')) || [])[0];
  const id = meta.id || imdb;
  const pass = (ok) => {
    if (ok) markOk(id);
    return ok;
  };
  if (!imdb || !hasTmdb()) return Promise.resolve(pass(true));
  return ageRating(imdb)
    .then((r) => pass(!(r && r.age != null && r.age > maxAge())))
    .catch(() => pass(true));
}
