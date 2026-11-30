// Watch time: the "My stats" page (per profile) and the daily limit of Kids mode (whole TV).
import * as store from './store.js';
import * as kids from './kids.js';

function dayKey(d) {
  const x = d || new Date();
  return x.getFullYear() + '-' + ('0' + (x.getMonth() + 1)).slice(-2) + '-' + ('0' + x.getDate()).slice(-2);
}

// ---------- Stats (per profile) ----------
function stats() {
  const s = store.get('watchStats', null);
  return s && s.days ? s : { days: {}, titles: {}, genres: {} };
}

// Called by the player every few seconds while a video plays.
export function add(meta, seconds) {
  if (!meta || !(seconds > 0) || seconds > 120) return;
  const s = stats();
  const d = dayKey();
  s.days[d] = (s.days[d] || 0) + seconds;
  const id = meta.id || meta.imdb_id;
  if (id) {
    const t = s.titles[id] || { name: meta.name || '', type: meta.type || '', sec: 0 };
    t.sec += seconds;
    t.name = meta.name || t.name;
    t.last = Date.now();
    s.titles[id] = t;
  }
  (meta.genres || meta.genre || []).slice(0, 3).forEach((g) => (s.genres[g] = (s.genres[g] || 0) + seconds));
  // Keep it small: 120 days and the 150 most recent titles.
  const days = Object.keys(s.days).sort();
  while (days.length > 120) delete s.days[days.shift()];
  const ids = Object.keys(s.titles).sort((a, b) => (s.titles[a].last || 0) - (s.titles[b].last || 0));
  while (ids.length > 150) delete s.titles[ids.shift()];
  store.set('watchStats', s);
  addKids(seconds);
}

function sumDays(s, from) {
  let total = 0;
  Object.keys(s.days).forEach((k) => {
    if (k >= from) total += s.days[k];
  });
  return total;
}

export function summary() {
  const s = stats();
  const now = new Date();
  const week = new Date(now.getTime() - 6 * 86400000);
  const month = new Date(now.getFullYear(), now.getMonth(), 1);
  const top = (obj, n, val) =>
    Object.keys(obj)
      .map((k) => ({ k: k, v: val(obj[k]), o: obj[k] }))
      .sort((a, b) => b.v - a.v)
      .slice(0, n);
  return {
    today: s.days[dayKey()] || 0,
    week: sumDays(s, dayKey(week)),
    month: sumDays(s, dayKey(month)),
    total: sumDays(s, ''),
    genres: top(s.genres, 5, (x) => x),
    titles: top(s.titles, 5, (x) => x.sec),
    days: Object.keys(s.days).length,
  };
}

export function reset() {
  store.set('watchStats', null);
}

// ---------- Kids daily limit (whole TV) ----------
export function kidsLimitMin() {
  return +store.settings().kidsLimitMin || 0;
}

function usage() {
  const u = store.settings().kidsUsage;
  return u && u.day === dayKey() ? u : { day: dayKey(), sec: 0, bonus: 0 };
}

function addKids(seconds) {
  if (!kids.on() || !kidsLimitMin()) return;
  const u = usage();
  u.sec += seconds;
  store.saveSettings({ kidsUsage: u });
}

export function kidsUsedMin() {
  return Math.floor(usage().sec / 60);
}

export function kidsLimitReached() {
  if (!kids.on() || !kidsLimitMin()) return false;
  const u = usage();
  return u.sec >= (kidsLimitMin() + (u.bonus || 0)) * 60;
}

// A parent typed the PIN: 30 more minutes today.
export function kidsAddBonus(min) {
  const u = usage();
  u.bonus = (u.bonus || 0) + (min || 30);
  store.saveSettings({ kidsUsage: u });
}
