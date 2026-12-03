// Seek previews like YouTube (idea and API from NuvioCodeineXO): Seekr.tv keeps ready-made picture
// strips (sprite sheets) for films and episodes. One lookup by IMDb id (+ season/episode) and the
// length gives a VTT list "time → part of a picture", so the preview shows instantly while seeking.
// Needs the user's own free key from app.seekr.tv (kept only on this TV).
import { getJSON, getText } from '../lib/http.js';
import { fetchUrl as phoneFetchUrl } from '../lib/phone.js';
import * as store from '../lib/store.js';
import { log } from '../lib/log.js';

const BASE = 'https://api.seekr.tv';

export function key() {
  return (store.settings().seekrKey || '').trim();
}

function viaService(url, opts, text) {
  const fn = text ? getText : getJSON;
  return fn(url, opts).catch((e) => {
    if (e.status && e.status !== 0) throw e;
    // CORS blocked: the TV service fetches it (it forwards the key only to seekr.tv).
    return fn(phoneFetchUrl(url), opts);
  });
}

function seconds(t) {
  const p = String(t).trim().split(' ')[0].split(':');
  let s = 0;
  p.forEach((x) => (s = s * 60 + parseFloat(x)));
  return isFinite(s) ? s : 0;
}

// Exported for tests: "00:00:10.000 --> 00:00:20.000" then "sheet.jpg#xywh=0,0,160,90".
export function parseVtt(text, baseUrl) {
  const lines = String(text || '').split(/\r?\n/);
  const cues = [];
  const dir = String(baseUrl || '').split('?')[0].replace(/\/[^/]*$/, '');
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].indexOf('-->') < 0) continue;
    const parts = lines[i].split('-->');
    let j = i + 1;
    while (j < lines.length && !lines[j].trim()) j++;
    const payload = (lines[j] || '').trim();
    const hash = payload.lastIndexOf('#xywh=');
    if (hash < 0) continue;
    let url = payload.slice(0, hash);
    if (!/^https?:\/\//.test(url)) url = dir + '/' + url.replace(/^\//, '');
    const c = payload.slice(hash + 6).split(',').map((x) => parseInt(x, 10));
    if (c.length < 4 || c.some((x) => !isFinite(x))) continue;
    cues.push({ start: seconds(parts[0]), end: seconds(parts[1]), url: url, x: c[0], y: c[1], w: c[2], h: c[3] });
  }
  return cues.sort((a, b) => a.start - b.start);
}

// meta/video from the player; durationSec from the video. Resolves to [] when there are none.
export function lookup(meta, video, isSeries, durationSec) {
  const k = key();
  if (!k || !(durationSec > 0)) return Promise.resolve([]);
  const id = String((meta && (meta.imdb_id || meta.id)) || '');
  const imdb = (/tt\d+/.exec(id) || [])[0];
  const kitsu = /^kitsu:(\d+)(?::(\d+))?/.exec(String((video && video.id) || id));
  const q = ['duration_ms=' + Math.round(durationSec * 1000)];
  if (imdb && isSeries && video && video.season > 0 && video.episode > 0) q.push('show_imdb_id=' + imdb, 'season=' + video.season, 'episode=' + video.episode);
  else if (imdb && !isSeries) q.push('imdb_id=' + imdb);
  else if (kitsu) {
    q.push('kitsu_id=' + kitsu[1]);
    const ep = kitsu[2] || (video && video.episode);
    if (ep) q.push('episode=' + ep);
  } else return Promise.resolve([]);
  const opts = { timeout: 10000, quiet: true, headers: { 'X-API-Key': k } };
  return viaService(BASE + '/sprites?' + q.join('&'), opts, false)
    .then((r) => {
      if (!r || !r.vtt_url) return [];
      const vtt = r.vtt_url + (r.vtt_url.indexOf('?') >= 0 ? '&' : '?') + 'st=1';
      return viaService(vtt, { timeout: 10000, quiet: true }, true).then((txt) => parseVtt(txt, vtt));
    })
    .then((cues) => {
      if (cues.length) log.info('Seekr: ' + cues.length + ' previews');
      return cues;
    })
    .catch((e) => {
      log.info('Seekr: no previews (' + (e.status || e.message) + ')');
      return [];
    });
}

export function cueAt(cues, sec) {
  if (!cues || !cues.length) return null;
  let lo = 0;
  let hi = cues.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (cues[mid].start <= sec) lo = mid;
    else hi = mid - 1;
  }
  return cues[lo];
}
