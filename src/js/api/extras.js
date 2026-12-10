// Metadados extras no estilo do Kai (Metadata/ e details-enhancer):
// - notas de várias fontes (IMDb do Cinemeta; MDBList com chave; AniList para animes, sem chave);
// - sinopse/título em PT-BR, logo e elenco com fotos via TMDB (com chave).
import { getJSON, postJSON, cachedJSON } from '../lib/http.js';
import * as store from '../lib/store.js';
import { getJSONViaProxy } from './server.js';
import { t, apiLang, current } from '../lib/i18n.js';

const TMDB = 'https://api.themoviedb.org/3/';
const TMDB_IMG = 'https://image.tmdb.org/t/p/';
const ARM = 'https://arm.haglund.dev/api/v2/';

function imdbOf(id) {
  const m = String(id || '').match(/^tt\d+/);
  return m ? m[0] : null;
}

function tmdbKey() {
  return (store.settings().tmdbKey || '').trim();
}

// Awards line from OMDb ("Won 3 Oscars. 45 wins & 120 nominations total"), with your own free key.
export function awards(imdb) {
  const key = String(store.settings().omdbKey || '').trim();
  if (!key || !/^tt\d+$/.test(imdb || '')) return Promise.resolve(null);
  return cachedJSON('https://www.omdbapi.com/?i=' + imdb + '&apikey=' + encodeURIComponent(key), 24 * 3600000, { quiet: true })
    .then((r) => {
      const a = r && r.Awards;
      return a && a !== 'N/A' ? String(a) : null;
    })
    .catch(() => null);
}

export function hasTmdb() {
  return !!tmdbKey();
}

function tmdb(path, params) {
  const q = ['api_key=' + encodeURIComponent(tmdbKey())];
  Object.keys(params || {}).forEach((k) => q.push(k + '=' + encodeURIComponent(params[k])));
  return cachedJSON(TMDB + path + '?' + q.join('&'), 6 * 3600000, { quiet: true });
}

// Movies whose digital (streaming / rent / buy) release in `region` falls on `ymd` (YYYY-MM-DD).
export function digitalReleases(ymd, region) {
  if (!tmdbKey()) return Promise.resolve(null);
  return tmdb('discover/movie', {
    with_release_type: 4,
    'release_date.gte': ymd,
    'release_date.lte': ymd,
    region: region,
    sort_by: 'popularity.desc',
    include_adult: 'false',
    language: apiLang(),
  }).then((r) =>
    ((r && r.results) || []).map((m) => ({
      tmdb: m.id,
      name: m.title,
      poster: m.poster_path ? TMDB_IMG + 'w342' + m.poster_path : null,
      score: m.vote_average ? Math.round(m.vote_average * 10) : 0,
    }))
  );
}

// IMDb → { id, type: 'movie' | 'tv', overview, title } em PT-BR.
export function tmdbFind(imdb) {
  if (!tmdbKey() || !imdb) return Promise.resolve(null);
  return tmdb('find/' + imdb, { external_source: 'imdb_id', language: apiLang() }).then((r) => {
    const m = (r.movie_results || [])[0];
    const tv = (r.tv_results || [])[0];
    const hit = m || tv;
    if (!hit) return null;
    return { id: hit.id, type: m ? 'movie' : 'tv', overview: hit.overview || '', title: hit.title || hit.name || '' };
  });
}

function pickLogo(logos) {
  const pref = current() === 'ar' ? ['ar', 'en', null] : ['en', null];
  for (let i = 0; i < pref.length; i++) {
    const l = (logos || []).find((x) => x.iso_639_1 === pref[i]);
    if (l) return TMDB_IMG + 'w500' + l.file_path;
  }
  return null;
}

// Streaming services that carry the title in the user's region (Settings → Appearance → Region).
export const REGIONS = ['SA', 'AE', 'KW', 'QA', 'BH', 'OM', 'EG', 'US', 'GB', 'BR'];
export function region() {
  const r = String(store.settings().region || '').toUpperCase();
  if (REGIONS.indexOf(r) >= 0) return r;
  const m = /-([A-Z]{2})$/i.exec(navigator.language || '');
  return m && REGIONS.indexOf(m[1].toUpperCase()) >= 0 ? m[1].toUpperCase() : 'SA';
}
function providersOf(wp) {
  const r = wp && wp.results && wp.results[region()];
  if (!r) return [];
  const seen = {};
  const out = [];
  [['flatrate', ''], ['free', 'free'], ['ads', 'ads'], ['rent', 'rent'], ['buy', 'buy']].forEach((k) =>
    (r[k[0]] || []).forEach((p) => {
      if (seen[p.provider_id] || out.length >= 6) return;
      seen[p.provider_id] = 1;
      out.push({ name: p.provider_name, logo: p.logo_path ? TMDB_IMG + 'w92' + p.logo_path : null, kind: k[1] });
    })
  );
  return out;
}

// Detalhes localizados: título, sinopse, logo e elenco com fotos.
export function localized(meta) {
  const imdb = imdbOf(meta.id);
  return tmdbFind(imdb).then((f) => {
    if (!f) return null;
    return tmdb(f.type + '/' + f.id, { language: apiLang(), append_to_response: 'credits,images,watch/providers', include_image_language: 'en,ar,null' }).then((d) => ({
      providers: providersOf(d['watch/providers']),
      tmdbId: f.id,
      tmdbType: f.type,
      title: d.title || d.name || f.title,
      overview: d.overview || f.overview,
      tagline: d.tagline || '',
      // TMDB's own collection (any film series): { id, name }
      collection: d.belongs_to_collection ? { id: d.belongs_to_collection.id, name: d.belongs_to_collection.name } : null,
      logo: pickLogo(d.images && d.images.logos),
      cast: ((d.credits && d.credits.cast) || []).slice(0, 14).map((c) => ({
        id: c.id,
        name: c.name,
        character: c.character || '',
        photo: c.profile_path ? TMDB_IMG + 'w185' + c.profile_path : null,
      })),
    }));
  });
}

// Actor profile: photo, dates, birthplace, biography in the app's language (English when TMDB
// has none in Arabic) and their films and series, most popular first.
export function person(id) {
  return tmdb('person/' + id, { language: apiLang(), append_to_response: 'combined_credits' }).then((p) => {
    const bio = p.biography
      ? Promise.resolve(p.biography)
      : current() === 'ar'
      ? tmdb('person/' + id, { language: 'en-US' }).then((e) => (e && e.biography) || '')
      : Promise.resolve('');
    return bio.then((biography) => {
      const seen = {};
      const credits = ((p.combined_credits && p.combined_credits.cast) || [])
        .concat(((p.combined_credits && p.combined_credits.crew) || []).filter((c) => c.job === 'Director'))
        .filter((c) => {
          const key = c.media_type + c.id;
          if (!c.poster_path || seen[key] || (c.media_type !== 'movie' && c.media_type !== 'tv')) return false;
          // Talk shows and award ceremonies where the actor appears as themselves aren't their work.
          if (c.media_type === 'tv' && /^(Self|Himself|Herself|Host)\\b/i.test(c.character || '')) return false;
          seen[key] = true;
          return true;
        })
        .sort((a, b) => (b.popularity || 0) - (a.popularity || 0))
        .map((c) => ({
          tmdb: c.id,
          type: c.media_type,
          name: c.title || c.name,
          poster: TMDB_IMG + 'w342' + c.poster_path,
          year: String(c.release_date || c.first_air_date || '').slice(0, 4),
          role: c.character || c.job || '',
        }));
      return {
        name: p.name,
        photo: p.profile_path ? TMDB_IMG + 'h632' + p.profile_path : null,
        birthday: p.birthday,
        deathday: p.deathday,
        place: p.place_of_birth || '',
        department: p.known_for_department || '',
        biography: biography,
        credits: credits,
      };
    });
  });
}

// People matching a search (actors and directors with a photo), most popular first.
export function searchPeople(query) {
  if (!tmdbKey()) return Promise.resolve([]);
  return tmdb('search/person', { query: query, include_adult: 'false', language: apiLang() }).then((r) =>
    ((r && r.results) || [])
      .filter((p) => p.profile_path && (p.known_for_department === 'Acting' || p.known_for_department === 'Directing') && p.popularity > 1)
      .slice(0, 12)
      .map((p) => ({ id: p.id, name: p.name, photo: TMDB_IMG + 'w185' + p.profile_path }))
  );
}

// Films and shows based on a comic (TMDB keyword "based on comic"): the hero's name to look for in
// the Comics tab (the collection name without "Collection", else the title before ":"), or ''.
const COMIC_KEYWORDS = { 9717: 1, 180547: 1, 229266: 1, 9715: 1 };
export function comicHero(imdb) {
  return tmdbFind(imdb).then((f) => {
    if (!f) return '';
    return tmdb(f.type + '/' + f.id, { append_to_response: 'keywords', language: 'en-US' }).then((d) => {
      const kw = (d.keywords && (d.keywords.keywords || d.keywords.results)) || [];
      if (!kw.some((k) => COMIC_KEYWORDS[k.id])) return '';
      const coll = d.belongs_to_collection && d.belongs_to_collection.name;
      const base = (coll ? coll.replace(/\s*(\(.*\)|collection|saga|series)\s*$/i, '') : d.title || d.name || '').split(':')[0];
      return base.replace(/^the\s+(amazing\s+)?/i, '').replace(/\s+\d+$/, '').trim();
    });
  });
}

// Films and shows based on a book (TMDB keyword "based on novel or book" and its kin).
const BOOK_KW = /^based on (a |an )?(novel|book|short story|young adult novel|children's book|memoir|play)/i;
const isFromBook = (d) => ((d.keywords && (d.keywords.keywords || d.keywords.results)) || []).some((k) => k.id === 818 || BOOK_KW.test(k.name || ''));
const simple = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9؀-ۿ]+/g, ' ').trim();

// The book's title to look for in the Books tab, or '' when the title is not from a book.
export function bookOf(imdb) {
  return tmdbFind(imdb).then((f) => {
    if (!f) return '';
    return tmdb(f.type + '/' + f.id, { append_to_response: 'keywords', language: 'en-US' }).then((d) => {
      if (!isFromBook(d)) return '';
      const coll = d.belongs_to_collection && d.belongs_to_collection.name;
      const base = coll ? coll.replace(/\s*(\(.*\)|collection|saga|series|trilogy)\s*$/i, '') : d.title || d.name;
      return String(base || '').split(':')[0].replace(/\s*[-–]\s*part\s+\w+$/i, '').replace(/\s+\d+$/, '').trim();
    });
  });
}

// The films and shows made from this book / manga: same title (or the title then more), checked against
// the TMDB "based on ..." keyword. kind: 'book' (default) or 'manga'; liveOnly drops the animated ones
// (the anime come from AniList). [{ id, media_type, title|name, poster_path, release_date|first_air_date }]
const MANGA_KW = /^based on (a )?(manga|light novel|manhwa|webtoon|anime)/i;
export function adaptationsOf(title, kind, liveOnly) {
  const n = simple(title);
  if (!tmdbKey() || n.length < 2) return Promise.resolve([]);
  const ok = kind === 'manga' ? (k) => ((k.keywords || k.results) || []).some((w) => MANGA_KW.test(w.name || '')) : (k) => isFromBook({ keywords: k });
  return tmdb('search/multi', { query: title, include_adult: 'false', language: apiLang() }).then((r) => {
    const cands = ((r && r.results) || [])
      .filter((x) => (x.media_type === 'movie' || x.media_type === 'tv') && x.poster_path)
      .filter((x) => !liveOnly || (x.genre_ids || []).indexOf(16) < 0)
      .filter((x) => [x.title, x.name, x.original_title, x.original_name].some((s) => {
        const m = simple(s);
        return m === n || m.indexOf(n + ' ') === 0;
      }))
      .slice(0, 8);
    return Promise.all(
      cands.map((x) =>
        tmdb(x.media_type + '/' + x.id + '/keywords', {})
          .then((k) => (ok(k) ? x : null))
          .catch(() => null)
      )
    ).then((l) => l.filter(Boolean).sort((a, b) => (b.popularity || 0) - (a.popularity || 0)));
  });
}

// A film or show based on a manga (live action, e.g. One Piece): the title to look for on AniList, or ''.
export function mangaOf(imdb) {
  return tmdbFind(imdb).then((f) => {
    if (!f) return '';
    return tmdb(f.type + '/' + f.id, { append_to_response: 'keywords', language: 'en-US' }).then((d) => {
      const kw = (d.keywords && (d.keywords.keywords || d.keywords.results)) || [];
      if (!kw.some((k) => MANGA_KW.test(k.name || ''))) return '';
      return String(d.title || d.name || '').split(':')[0].trim();
    });
  });
}

// The next film of the same saga (TMDB collection, release order): { imdb, name, year, poster } or null.
export function nextInSaga(imdb) {
  return tmdbFind(imdb).then((f) => {
    if (!f || f.type !== 'movie') return null;
    return tmdb('movie/' + f.id, { language: apiLang() }).then((d) => {
      const c = d && d.belongs_to_collection;
      if (!c) return null;
      return tmdb('collection/' + c.id, { language: apiLang() }).then((col) => {
        const today = new Date().toISOString().slice(0, 10);
        const parts = ((col && col.parts) || []).filter((x) => x.release_date && x.release_date <= today).sort((a, b) => String(a.release_date).localeCompare(String(b.release_date)));
        const i = parts.findIndex((x) => x.id === f.id);
        const nx = i >= 0 ? parts[i + 1] : null;
        if (!nx) return null;
        return tmdbImdb('movie', nx.id).then((id) =>
          id ? { imdb: id, name: nx.title, year: parseInt(nx.release_date, 10), poster: nx.poster_path ? TMDB_IMG + 'w342' + nx.poster_path : null } : null
        );
      });
    });
  });
}

// The age rating (US first, else your country's): { label: 'PG-13', age: 13 } or null.
const AGES = { G: 0, PG: 8, 'PG-13': 13, R: 17, 'NC-17': 18, 'TV-Y': 0, 'TV-Y7': 7, 'TV-G': 0, 'TV-PG': 10, 'TV-14': 14, 'TV-MA': 17 };
export function ageRating(imdb) {
  return tmdbFind(imdb).then((f) => {
    if (!f) return null;
    const path = f.type === 'movie' ? 'movie/' + f.id + '/release_dates' : 'tv/' + f.id + '/content_ratings';
    return tmdb(path, {}).then((r) => {
      const list = (r && r.results) || [];
      const pick = (cc) => {
        const x = list.find((y) => y.iso_3166_1 === cc);
        if (!x) return '';
        if (x.rating != null) return x.rating;
        const rd = (x.release_dates || []).find((y) => y.certification);
        return rd ? rd.certification : '';
      };
      const label = pick('US') || pick(region());
      if (!label) return null;
      const n = AGES[label] != null ? AGES[label] : parseInt(String(label).replace(/\D/g, ''), 10);
      return { label: label, age: isFinite(n) ? n : null };
    });
  });
}

// Any TMDB v3 path (for the imported Nuvio collections); rejects without a key.
export function tmdbGet(path, params) {
  if (!tmdbKey()) return Promise.reject(new Error('no TMDB key'));
  return tmdb(path, Object.assign({ language: apiLang() }, params || {}));
}

// TMDB movie/tv id → IMDb id, which Stremio's catalogs use.
export function tmdbImdb(type, id) {
  return tmdb(type + '/' + id + '/external_ids', {}).then((r) => (r && r.imdb_id) || null);
}

// Episódios de uma temporada em PT-BR: { [número]: { name, overview, still } }
export function seasonPt(tmdbId, season) {
  if (!tmdbKey()) return Promise.resolve({});
  return tmdb('tv/' + tmdbId + '/season/' + season, { language: apiLang() }).then((r) => {
    const map = {};
    (r.episodes || []).forEach((e) => {
      map[e.episode_number] = { name: e.name, overview: e.overview, still: e.still_path ? TMDB_IMG + 'w300' + e.still_path : null };
    });
    return map;
  });
}

// ---------- Notas ----------
function mdblist(meta) {
  const key = (store.settings().mdblistKey || '').trim();
  const imdb = imdbOf(meta.id);
  if (!key || !imdb) return Promise.resolve([]);
  const type = meta.type === 'series' ? 'show' : 'movie';
  return getJSONViaProxy('https://api.mdblist.com/imdb/' + type + '/' + imdb + '?apikey=' + encodeURIComponent(key), { timeout: 12000 })
    .then((d) => {
      const out = [];
      (d.ratings || []).forEach((r) => {
        const v = r.value;
        if (v === null || v === undefined || v === 0) return;
        const src = String(r.source || '').toLowerCase();
        if (src === 'tomatoes') out.push({ cls: 'rt', label: 'RT', value: v + '%' });
        else if (src === 'popcorn' || src === 'tomatoesaudience') out.push({ cls: 'rt', label: t('Público'), value: v + '%' });
        else if (src === 'metacritic') out.push({ cls: 'mc', label: 'MC', value: String(v) });
        else if (src === 'trakt') out.push({ cls: 'trakt', label: 'Trakt', value: v + '%' });
        else if (src === 'letterboxd') out.push({ cls: 'lb', label: 'LB', value: Number(v).toFixed(1) });
        else if (src === 'tmdb') out.push({ cls: 'tmdb', label: 'TMDB', value: v + '%' });
      });
      return out;
    })
    .catch(() => []);
}

function anilistScore(meta) {
  const m = String(meta.id).match(/^(kitsu|mal|anilist):(\d+)/);
  let idPromise;
  if (m && m[1] === 'anilist') idPromise = Promise.resolve({ anilist: parseInt(m[2], 10) });
  else if (m) idPromise = getJSON(ARM + 'ids?source=' + (m[1] === 'mal' ? 'myanimelist' : m[1]) + '&id=' + m[2], { quiet: true });
  else if (imdbOf(meta.id)) idPromise = getJSON(ARM + 'imdb?id=' + imdbOf(meta.id), { quiet: true }).then((l) => (Array.isArray(l) && l[0]) || null);
  else return Promise.resolve([]);
  return idPromise
    .then((ids) => {
      if (!ids || !ids.anilist) return [];
      return postJSON('https://graphql.anilist.co', { query: 'query($id:Int){Media(id:$id,type:ANIME){averageScore}}', variables: { id: ids.anilist } }, { quiet: true }).then((r) => {
        const sc = r && r.data && r.data.Media && r.data.Media.averageScore;
        return sc ? [{ cls: 'al', label: 'AniList', value: sc + '%' }] : [];
      });
    })
    .catch(() => []);
}

export function ratings(meta, anime) {
  const base = meta.imdbRating ? [{ cls: 'imdb', label: 'IMDb', value: String(meta.imdbRating) }] : [];
  return Promise.all([mdblist(meta), anime ? anilistScore(meta) : Promise.resolve([])]).then((r) => base.concat(r[0], r[1]));
}

// ---------- Collections (film series) from TMDB ----------
export function searchCollections(query) {
  if (!tmdbKey()) return Promise.resolve([]);
  return tmdb('search/collection', { query: query, language: apiLang() }).then((r) =>
    ((r && r.results) || []).slice(0, 20).map((c) => ({
      id: c.id,
      name: c.name,
      poster: c.poster_path ? TMDB_IMG + 'w342' + c.poster_path : null,
    }))
  );
}

// A TMDB collection as a franchise: { id: 'tmdb:<id>', name, items: [[imdb, title, year]] } in
// release order. Parts without an IMDb id (not out yet, very obscure) are left out.
const collectionCache = {};
export function tmdbCollection(id) {
  if (collectionCache[id]) return collectionCache[id];
  const p = tmdb('collection/' + id, { language: apiLang() }).then((c) => {
    const parts = ((c && c.parts) || []).filter((x) => x.release_date).sort((a, b) => String(a.release_date).localeCompare(String(b.release_date)));
    return Promise.all(parts.map((x) => tmdbImdb('movie', x.id).catch(() => null))).then((ids) => ({
      id: 'tmdb:' + id,
      name: c.name,
      ar: c.name,
      items: parts.map((x, i) => (ids[i] ? [ids[i], x.title, parseInt(x.release_date, 10)] : null)).filter(Boolean),
    }));
  });
  collectionCache[id] = p;
  p.catch(() => delete collectionCache[id]);
  return p;
}
