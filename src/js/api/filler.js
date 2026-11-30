// Anime filler episodes (like NuvioCodeineXO): animefillerlist.com first (filler + mixed canon),
// then Jikan (MyAnimeList) as a fallback. Episode numbers there are absolute (1, 2, ... 500).
// animefillerlist.com has no CORS: it goes through the TV service (/api/fetch) or the PC server.
import { getJSON, getText, cachedJSON } from '../lib/http.js';
import { fetchUrl as phoneFetchUrl } from '../lib/phone.js';
import { corsProxyUrl } from './server.js';
import * as store from '../lib/store.js';
import { log } from '../lib/log.js';

const AFL = 'https://www.animefillerlist.com/shows/';
const JIKAN = 'https://api.jikan.moe/v4/anime/';
const ARM = 'https://arm.haglund.dev/api/v2/';
const TTL = 7 * 24 * 3600 * 1000;

export function enabled() {
  return store.settings().animeFiller !== false;
}
export function hideFillers() {
  return enabled() && store.settings().hideFiller === true;
}

function getTextViaProxy(url) {
  const o = { timeout: 12000, quiet: true };
  return getText(phoneFetchUrl(url), o).catch((e) => {
    const p = corsProxyUrl(url);
    if (!p || (e.status && e.status !== 0 && e.status !== 502)) throw e;
    return getText(p, o);
  });
}

function slugify(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/\s*\([^)]*\)/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function addRange(set, text) {
  String(text)
    .replace(/<[^>]+>/g, ' ')
    .split(',')
    .forEach((part) => {
      const m = /(\d+)\s*(?:-\s*(\d+))?/.exec(part);
      if (!m) return;
      const a = parseInt(m[1], 10);
      const b = m[2] ? parseInt(m[2], 10) : a;
      for (let i = a; i <= b && i - a < 3000; i++) set[i] = 1;
    });
}

// Exported for testing: the condensed lists at the top of a show page.
export function parseAfl(html) {
  const filler = {};
  const mixed = {};
  const re = /<div class="([^"]*(?:filler|mixed)[^"]*)"[^>]*>[\s\S]*?<span class="Episodes">([\s\S]*?)<\/span>/g;
  let m;
  while ((m = re.exec(html))) addRange(/mixed/i.test(m[1]) ? mixed : filler, m[2]);
  Object.keys(mixed).forEach((k) => delete filler[k]);
  return { filler: Object.keys(filler).map(Number), mixed: Object.keys(mixed).map(Number) };
}

function fromAfl(slugs) {
  let chain = Promise.reject(new Error('none'));
  slugs.forEach((slug) => {
    chain = chain.catch(() =>
      getTextViaProxy(AFL + slug).then((html) => {
        const r = parseAfl(html || '');
        if (!r.filler.length && !r.mixed.length) throw new Error('empty');
        return r;
      })
    );
  });
  return chain;
}

function fromJikan(mal) {
  const filler = [];
  const page = (n) =>
    getJSON(JIKAN + mal + '/episodes?page=' + n, { timeout: 12000, quiet: true }).then((r) => {
      ((r && r.data) || []).forEach((e) => e.filler && filler.push(e.mal_id));
      // Jikan allows ~3 requests a second; long shows have several pages.
      if (r && r.pagination && r.pagination.has_next_page && n < 15) return new Promise((ok) => setTimeout(ok, 450)).then(() => page(n + 1));
    });
  return page(1).then(() => ({ filler: filler, mixed: [] }));
}

// arm.haglund.dev entry for the title: MAL id, anime-planet slug (usually the same as animefillerlist),
// and whether this MAL entry covers just one TVDB season.
function armEntry(meta, season) {
  const id = String(meta.id || '');
  const a = /^(kitsu|mal|anilist):(\d+)/.exec(id);
  if (a) {
    const src = a[1] === 'mal' ? 'myanimelist' : a[1];
    return cachedJSON(ARM + 'ids?source=' + src + '&id=' + a[2], 24 * 3600000, { quiet: true }).then((r) => ({ entry: r || {}, perSeason: false }));
  }
  const imdb = (/^tt\d+/.exec(meta.imdb_id || id) || [])[0];
  if (!imdb) return Promise.resolve(null);
  return cachedJSON(ARM + 'imdb?id=' + imdb, 24 * 3600000, { quiet: true }).then((list) => {
    const arr = (Array.isArray(list) ? list : []).filter((x) => x.media === 'TV' || !x.media);
    const bySeason = arr.find((x) => x['thetvdb-season'] === season || x['themoviedb-season'] === season);
    if (bySeason) return { entry: bySeason, perSeason: true };
    const whole = arr.find((x) => x['thetvdb-season'] == null && x['themoviedb-season'] == null) || arr[0];
    return whole ? { entry: whole, perSeason: false } : null;
  });
}

const mem = {};
function load(key, info, name) {
  if (mem[key]) return mem[key];
  const saved = store.get('filler.' + key, null);
  if (saved && Date.now() - saved.t < TTL) return (mem[key] = Promise.resolve(saved.d));
  const e = info.entry;
  const slugs = [];
  [e['anime-planet'], slugify(name)].forEach((s) => s && slugs.indexOf(s) < 0 && slugs.push(s));
  mem[key] = fromAfl(slugs)
    .catch(() => (e.myanimelist ? fromJikan(e.myanimelist) : { filler: [], mixed: [] }))
    .catch(() => ({ filler: [], mixed: [] }))
    .then((d) => {
      store.set('filler.' + key, { t: Date.now(), d: d });
      if (d.filler.length || d.mixed.length) log.info('Filler: ' + name + ' ' + d.filler.length + ' filler, ' + d.mixed.length + ' mixed');
      return d;
    });
  return mem[key];
}

// Absolute episode number as animefillerlist counts it.
function absoluteNumber(meta, video, perSeason, sorted) {
  if (/^(kitsu|mal|anilist):/.test(String(meta.id)) || perSeason) return video.episode;
  const list = sorted.filter((v) => (v.season || 0) > 0);
  const i = list.findIndex((v) => v.id === video.id);
  return i >= 0 ? i + 1 : video.episode;
}

// Map of video id → 'filler' | 'mixed' for every episode of an anime. Empty when off or unknown.
const result = {};
export function statusMap(meta, sorted) {
  if (!enabled() || !meta || !sorted || !sorted.length) return Promise.resolve({});
  const seasons = [];
  sorted.forEach((v) => (v.season || 0) > 0 && seasons.indexOf(v.season) < 0 && seasons.push(v.season));
  return Promise.all(
    seasons.map((s) =>
      armEntry(meta, s)
        .then((info) => {
          if (!info || !info.entry) return null;
          const key = info.entry.myanimelist || info.entry.anilist || info.entry['anime-planet'];
          if (!key) return null;
          return load(String(key), info, info.entry['anime-planet'] || meta.name).then((d) => ({ s: s, info: info, d: d }));
        })
        .catch(() => null)
    )
  ).then((parts) => {
    const map = {};
    parts.forEach((p) => {
      if (!p) return;
      sorted
        .filter((v) => v.season === p.s)
        .forEach((v) => {
          const n = absoluteNumber(meta, v, p.info.perSeason, sorted);
          if (p.d.mixed.indexOf(n) >= 0) map[v.id] = 'mixed';
          else if (p.d.filler.indexOf(n) >= 0) map[v.id] = 'filler';
        });
    });
    result[meta.id] = map;
    return map;
  });
}

// Synchronous lookup for the player (filled once the details page loaded the map).
export function isFiller(metaId, videoId) {
  const m = result[metaId];
  return !!(m && m[videoId] === 'filler');
}
