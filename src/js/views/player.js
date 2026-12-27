// Player: <video> nativo da TV (decodificação por hardware), legendas próprias, faixas via Luna.
import { h, clear, loadVisibleImages } from '../lib/dom.js';
import * as nav from '../lib/nav.js';
import { KEY } from '../lib/nav.js';
import { luna, hasLuna, closeHeavyBackgroundApps } from '../lib/luna.js';
import { timingMenu, styleMenu, releaseInfo, delayLabel } from '../lib/subtitleTools.js';
import * as subs from '../lib/subs.js';
import * as substyle from '../lib/substyle.js';
import * as store from '../lib/store.js';
import { log } from '../lib/log.js';
import { getText, getJSON } from '../lib/http.js';
import * as server from '../api/server.js';
import * as addons from '../api/addons.js';
import * as stremio from '../api/stremio.js';
import * as skip from '../api/skip.js';
import { menu, toast, fmtTime, timeHM, card, closeMenus } from '../ui.js';
import * as extras from '../api/extras.js';
import * as parental from '../api/parental.js';
import * as router from '../router.js';
import { sortedVideos, openDetails } from './details.js';
import * as filler from '../api/filler.js';
import { t, epLabel } from '../lib/i18n.js';
import * as watched from '../lib/watched.js';
import * as phone from '../lib/phone.js';
import * as avvideo from '../lib/avvideo.js';
import * as tracker from '../api/tracker.js';
import * as chapters from '../lib/chapters.js';
import * as subdl from '../api/subdl.js';
import { align, rescale } from '../lib/subAlign.js';
import * as watchtime from '../lib/watchtime.js';
import * as seekr from '../api/seekr.js';
import { pinDialog } from './profiles.js';
import { askRating } from './rating.js';

const HIDE_MS = 5000;
const SAVE_MS = 15000;
const LANG_NAMES = {
  por: 'Português', pob: 'Português (BR)', pt: 'Português', 'pt-br': 'Português (BR)', eng: 'Inglês', en: 'Inglês',
  spa: 'Espanhol', es: 'Espanhol', jpn: 'Japonês', ja: 'Japonês', fre: 'Francês', fra: 'Francês', fr: 'Francês',
  ger: 'Alemão', deu: 'Alemão', de: 'Alemão', ita: 'Italiano', it: 'Italiano', kor: 'Coreano', ko: 'Coreano',
  chi: 'Chinês', zho: 'Chinês', zh: 'Chinês', rus: 'Russo', ru: 'Russo', ara: 'Árabe', ar: 'Árabe', arabic: 'Árabe',
  hin: 'Hindi', hi: 'Hindi', tur: 'Turco', tr: 'Turco', per: 'Persa', fas: 'Persa', fa: 'Persa',
  urd: 'Urdu', ur: 'Urdu', ind: 'Indonésio', id: 'Indonésio', may: 'Malaio', msa: 'Malaio', ms: 'Malaio',
  ukr: 'Ucraniano', uk: 'Ucraniano', pol: 'Polonês', pl: 'Polonês', dut: 'Holandês', nld: 'Holandês', nl: 'Holandês',
  gre: 'Grego', ell: 'Grego', el: 'Grego', swe: 'Sueco', sv: 'Sueco', vie: 'Vietnamita', vi: 'Vietnamita',
  tha: 'Tailandês', th: 'Tailandês', heb: 'Hebraico', he: 'Hebraico', ron: 'Romeno', rum: 'Romeno', ro: 'Romeno',
  hun: 'Húngaro', hu: 'Húngaro', ces: 'Tcheco', cze: 'Tcheco', cs: 'Tcheco', fil: 'Filipino', tgl: 'Filipino', tl: 'Filipino',
  und: 'Indefinido',
};

// Any language label ("en", "eng", "English", "en-US") → a 2-letter code, so preferences match
// whatever the TV or the add-on reports.
const LANG2 = {
  eng: 'en', english: 'en', ara: 'ar', arabic: 'ar', ar: 'ar', rus: 'ru', russian: 'ru', jpn: 'ja', japanese: 'ja', spa: 'es', spanish: 'es',
  fre: 'fr', fra: 'fr', french: 'fr', ger: 'de', deu: 'de', german: 'de', ita: 'it', italian: 'it', por: 'pt', pob: 'pt', portuguese: 'pt',
  tur: 'tr', turkish: 'tr', hin: 'hi', hindi: 'hi', kor: 'ko', korean: 'ko', chi: 'zh', zho: 'zh', chinese: 'zh', per: 'fa', fas: 'fa', persian: 'fa',
  urd: 'ur', urdu: 'ur', heb: 'he', hebrew: 'he', ind: 'id', indonesian: 'id', may: 'ms', msa: 'ms', malay: 'ms', tha: 'th', thai: 'th',
  ukr: 'uk', ukrainian: 'uk', pol: 'pl', polish: 'pl', dut: 'nl', nld: 'nl', dutch: 'nl', gre: 'el', ell: 'el', greek: 'el', swe: 'sv', swedish: 'sv',
  vie: 'vi', vietnamese: 'vi', ron: 'ro', rum: 'ro', romanian: 'ro', hun: 'hu', hungarian: 'hu', ces: 'cs', cze: 'cs', czech: 'cs', fil: 'tl', tgl: 'tl', filipino: 'tl',
};
export function lang2(x) {
  const v = String(x || '').toLowerCase().trim().split(/[-_ (]/)[0];
  return LANG2[v] || v;
}

function detectLang(code, label) {
  const c = String(code || '').toLowerCase().trim();
  const l = String(label || '').toLowerCase().trim();
  if (c && c !== 'und' && c !== 'undefined' && c !== 'null' && c !== 'unknown') {
    return c;
  }
  if (/arabic|عربي|العربية|\bara\b|\bar\b/i.test(l) || /arabic|عربي|العربية|\bara\b|\bar\b/i.test(c)) return 'ara';
  if (/english|ingl[eê]s|\beng\b|\ben\b/i.test(l) || /english|ingl[eê]s|\beng\b|\ben\b/i.test(c)) return 'eng';
  if (/japanese|japon[eê]s|ياباني|\bjpn\b|\bja\b/i.test(l) || /japanese|japon[eê]s|ياباني|\bjpn\b|\bja\b/i.test(c)) return 'jpn';
  if (/french|franc[eê]s|français|\bfra\b|\bfre\b|\bfr\b/i.test(l) || /french|franc[eê]s|français|\bfra\b|\bfre\b|\bfr\b/i.test(c)) return 'fre';
  if (/spanish|espanhol|español|\bspa\b|\bes\b/i.test(l) || /spanish|espanhol|español|\bspa\b|\bes\b/i.test(c)) return 'spa';
  if (/portuguese|portugu[eê]s|\bpor\b|\bpob\b|\bpt\b/i.test(l) || /portuguese|portugu[eê]s|\bpor\b|\bpob\b|\bpt\b/i.test(c)) return 'por';
  if (/german|alem[aã]o|deutsch|\bger\b|\bdeu\b|\bde\b/i.test(l) || /german|alem[aã]o|deutsch|\bger\b|\bdeu\b|\bde\b/i.test(c)) return 'ger';
  if (/italian|italiano|\bita\b|\bit\b/i.test(l) || /italian|italiano|\bita\b|\bit\b/i.test(c)) return 'ita';
  if (/russian|russo|русский|\brus\b|\bru\b/i.test(l) || /russian|russo|русский|\brus\b|\bru\b/i.test(c)) return 'rus';
  return c || 'und';
}

// Name of a track whose language the TV does not report: "Track 2", or the language read from its title.
function trackName(code, label, i) {
  const guess = detectLang(code, label);
  if (guess && guess !== 'und') return langName(guess);
  return t('Faixa {n}', { n: i + 1 });
}

function langName(code) {
  if (!code || code === 'und') return t('Desconhecido');
  const name = LANG_NAMES[String(code).toLowerCase()];
  return name ? t(name) : code;
}

export function openPlayer(opts) {
  router.push(PlayerView(opts));
}

function PlayerView(opts) {
  const meta = opts.meta;
  let video = opts.video;
  let stream = opts.stream;
  const settings = store.settings();
  // Live TV: nothing is saved (no progress, no history, no Continue watching, no Trakt).
  const isLive = !!opts.live || /^live:/.test(String((meta && meta.id) || ''));

  // Samsung: AVPlay (switches audio tracks); elsewhere or if turned off: the page's <video>.
  const useAV = settings.playerEngine !== 'html5' && avvideo.available();
  const videoEl = useAV ? avvideo.create({ live: isLive }) : h('video', { preload: 'auto' });
  const videoNode = useAV ? videoEl.node : videoEl;
  if (useAV) document.documentElement.classList.add('av-playing');
  const subsEl = h('div.subs');
  const titleEl = h('div.p-title');
  const clockEl = h('div.p-clock.p-clock-fixed'); // top right; the Time button picks always / with the controls / off
  const posEl = h('div.pos');
  const bufEl = h('div.buf');
  const knobEl = h('div.knob');
  const seekLabel = h('div.seek-label');
  // Picture of the spot you're seeking to (a second, muted copy of the video), above the time label.
  const prevBox = h('div.seek-preview');
  const bar = h('div.p-bar', { focusable: true, onSelect: () => togglePlay() }, [bufEl, posEl, knobEl, prevBox, seekLabel]);
  const curTimeEl = h('span');
  const bufBadgeEl = h('span.p-buf-badge');
  const durEl = h('span');
  const playBtn = h('div.btn', { focusable: true, onSelect: () => togglePlay() });
  const audioBtn = h('div.btn', { focusable: true, html: '<span class="ico">♫</span>' + t('Áudio'), onSelect: () => audioMenu() });
  const subsBtn = h('div.btn', { focusable: true, html: '<span class="ico">≡</span>' + t('Legendas'), onSelect: () => subsMenu() });
  const srcBtn = h('div.btn', { focusable: true, html: '<span class="ico">⇄</span>' + t('Fontes'), onSelect: () => sourcesMenu() });
  const lockBtn = h('div.btn', { focusable: true, html: '<span class="ico">🔒</span>' + t('Modo limpo'), onSelect: () => enableCleanLock() });
  const nextBtn = h('div.btn', { focusable: true, html: '<span class="ico">⏭</span>' + t('Próximo'), onSelect: () => playNext() });
  const chapBtn = h('div.btn', { focusable: true, html: '<span class="ico">☰</span>' + t('Capítulos'), onSelect: () => chaptersMenu() });
  const sleepBtn = h('div.btn', { focusable: true, html: '<span class="ico">☾</span>' + t('Dormir'), onSelect: () => sleepMenu() });
  const clockBtn = h('div.btn', { focusable: true, html: '<span class="ico">◷</span>' + t('Hora'), onSelect: () => clockMenu() });
  const statsBtn = h('div.btn', { focusable: true, html: '<span class="ico">ℹ</span>' + t('Info'), onSelect: () => toggleStats() });
  const fitBtn = h('div.btn', { focusable: true, html: '<span class="ico">⛶</span>' + t('Tela'), onSelect: () => fitMenu() });
  // Screen, chapters, sleep, clock, info and the time display live together under "More".
  const moreBtn = h('div.btn', { focusable: true, html: '<span class="ico">⋯</span>' + t('Mais'), onSelect: () => moreMenu() });
  const buttons = h('div.p-buttons', { 'data-group': '' }, [playBtn, audioBtn, subsBtn, srcBtn, lockBtn, moreBtn, nextBtn]);
  const spinner = h('div.p-center', null, h('div.spinner'));
  const msgEl = h('div.p-msg');
  const skipFill = h('i');
  const skipBtn = h('div.btn', { focusable: true, onSelect: () => doSkip() });
  const skipBox = h('div.p-skip', null, [skipBtn, h('div.bar', null, skipFill)]);
  const undoSkipBtn = h('div.btn', { focusable: true, html: '<span class="ico">↩</span>' + t('Desfazer pulo'), onSelect: () => doUndoSkip() });
  const undoSkipBox = h('div.p-undo-skip', null, [undoSkipBtn]);
  const overlay = h('div.p-overlay', null, [
    h('div.p-top', null, [titleEl]),
    h('div.p-bottom', null, [bar, h('div.p-times', null, [curTimeEl, bufBadgeEl, h('div.spacer'), durEl]), buttons]),
  ]);
  // "Up next": a countdown card near the end of an episode.
  const upNextTitle = h('div.un-title');
  const upNextCount = h('div.un-count');
  const upNextPlay = h('div.btn.primary', { focusable: true, onSelect: () => upNextGo() }, [h('span.ico', { text: '▶' }), t('Assistir agora')]);
  const upNextCancel = h('div.btn', { focusable: true, onSelect: () => upNextStop(true) }, t('Cancelar'));
  const upNextLabel = h('div.un-label', { text: t('A seguir') });
  const upNextBox = h('div.p-upnext', null, [
    upNextLabel,
    upNextTitle,
    upNextCount,
    h('div.un-buttons', { 'data-group': '' }, [upNextPlay, upNextCancel]),
  ]);
  // After a film (or the last episode): "More like this", like Nuvio's post-play screen.
  const postTrack = h('div.row-track', { 'data-scroll-x': '', 'data-group': '' });
  const postClose = h('div.btn', { focusable: true, onSelect: () => router.pop() }, t('Fechar'));
  const postBox = h('div.p-postplay', null, [h('div.un-label', { text: t('Mais como este') }), postTrack, h('div.un-buttons', { 'data-group': '' }, [postClose])]);
  // Age notice as a film starts (like Netflix): the rating and, with the parental guide on, why.
  const ageEl = h('div.p-age');
  // Night filter (Settings → Player): a dim or warm layer over the picture, off by default.
  const nightEl = h('div.p-night');
  (function () {
    const nf = settings.nightFilter || 'off';
    if (nf === 'off') return (nightEl.style.display = 'none');
    const a = (+settings.nightStrength || 30) / 100;
    nightEl.style.backgroundColor = nf === 'warm' ? 'rgba(255,140,30,' + a * 0.6 + ')' : nf === 'both' ? 'rgba(90,40,0,' + a + ')' : 'rgba(0,0,0,' + a + ')';
  })();
  const statsEl = h('div.p-stats');
  statsEl.style.display = 'none';
  const el = h('div.view.player', null, [videoNode, nightEl, subsEl, statsEl, overlay, clockEl, skipBox, undoSkipBox, upNextBox, postBox, spinner, msgEl, ageEl]);

  const renderer = subs.Renderer(subsEl);
  renderer.stripSDH(settings.subtitleStripSDH);
  substyle.apply(subsEl, settings);

  // ---------- Picture size ----------
  const FITS = [
    { id: 'original', label: 'Original' },
    { id: 'fill', label: 'Esticar na tela' },
    { id: 'zoom', label: 'Ampliar (corta as bordas)' },
  ];
  function applyFit(mode) {
    if (useAV) return videoEl.setFit && videoEl.setFit(mode);
    videoNode.style.objectFit = mode === 'fill' ? 'fill' : mode === 'zoom' ? 'cover' : 'contain';
  }
  function fitMenu() {
    const cur = store.settings().pictureSize || 'original';
    menu(t('Tamanho da imagem'), FITS.map((f) => ({ label: t(f.label), value: f.id, checked: f.id === cur })), {
      onPick: (v) => {
        store.saveSettings({ pictureSize: v });
        applyFit(v);
      },
    });
  }
  applyFit(settings.pictureSize || 'original');

  // ---------- Next film of the saga and the age notice (films and shows, not live) ----------
  let nextFilm = null;
  let filmCardShown = false;
  const imdbOf = () => meta.imdb_id || (/^tt\d+/.exec(String(meta.id || '')) || [])[0];
  if (!isLive && !opts.isSeries && extras.hasTmdb() && settings.nextInSaga !== false)
    extras
      .nextInSaga(imdbOf())
      .then((x) => (nextFilm = x))
      .catch(() => {});
  let ageShown = false;
  function showAge() {
    if (ageShown || isLive || settings.ageNotice === false || (opts.startTime || 0) > 120 || !extras.hasTmdb()) return;
    ageShown = true;
    const g = settings.parentalGuide ? parental.guide(imdbOf()).catch(() => []) : Promise.resolve([]);
    Promise.all([extras.ageRating(imdbOf()).catch(() => null), g]).then(([r, list]) => {
      if (!alive || !r) return;
      const LV = { mild: t('Leve'), moderate: t('Moderado'), severe: t('Forte') };
      const why = (list || []).filter((x) => x.level !== 'mild').map((x) => t(x.label) + ' (' + (LV[x.level] || x.level) + ')');
      clear(ageEl);
      ageEl.appendChild(h('b', { text: r.age != null ? (r.age ? r.age + '+' : t('Livre')) : r.label }));
      ageEl.appendChild(h('div', null, [h('span', { text: r.label }), why.length ? h('small', { text: why.join(' · ') }) : null]));
      ageEl.classList.add('show');
      setTimeout(() => ageEl.classList.remove('show'), 8000);
    });
  }

  let alive = true;
  let controlsOn = false;
  let cleanLock = false;
  let upTaps = [];
  let hideTimer = null;
  let ticker = null;
  let saveTimer = null;
  let watchTimer = null;
  let statusTimer = null;
  let mediaUrl = '';
  let playSrc = '';
  let viaServer = false;
  let cacheSid = '';
  let cacheTimer = null;
  let cacheInfo = null;
  let cacheFallbackDone = false;

  // ---------- Local TV 4K Disk Ring-Buffer Proxy (service/remote-service.js v10+) ----------
  function cacheLimitMB() {
    const v = store.settings().streamCacheMB;
    return v === undefined ? 0 : +v || 0;
  }
  function stopCache() {
    clearInterval(cacheTimer);
    cacheTimer = null;
    cacheInfo = null;
    bufBadgeEl.textContent = '';
    if (!cacheSid) return;
    const sid = cacheSid;
    cacheSid = '';
    try {
      const x = new XMLHttpRequest();
      x.open('POST', 'http://127.0.0.1:' + phone.PORT + '/api/cache-stop?id=' + encodeURIComponent(sid));
      x.onerror = () => {};
      x.send();
    } catch (e) {}
  }
  function pollCache() {
    if (!alive || !cacheSid) return;
    const session = cacheSid;
    getJSON('http://127.0.0.1:' + phone.PORT + '/api/cache-status?id=' + encodeURIComponent(cacheSid), { timeout: 4000, quiet: true })
      .then((r) => {
        if (!alive || cacheSid !== session || !r) return;
        cacheInfo = r;
        if (controlsOn && !cleanLock) updateTimes();
      })
      .catch(() => {});
  }
  function startCachePoll() {
    clearInterval(cacheTimer);
    cacheTimer = setInterval(pollCache, 1500);
    setTimeout(pollCache, 800);
  }
  function makePlayUrl(rawUrl, retryDirect = false) {
    stopCache();
    const limit = cacheLimitMB();
    // Automatic: direct AVPlay first. Only use a local cache after a failed open.
    if (limit === -1 && videoEl.isAVPlay && !retryDirect) return rawUrl;
    const mb = limit === -1 ? 512 : limit;
    const useUsb = store.settings().cacheUseUsb === false ? '0' : '1';
    if (!viaServer && !isLive && !cacheFallbackDone && mb > 0 && phone.serviceVersion() >= 10 && /^https?:\/\//i.test(rawUrl) && !/\.(m3u8|mpd)([?#]|$)/i.test(rawUrl)) {
      cacheSid = 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      startCachePoll();
      const extM = /\.(mkv|mp4|mov|avi|ts|m4v|webm)(?:[?#]|$)/i.exec(rawUrl);
      const ext = extM ? extM[1].toLowerCase() : 'mkv';
      return 'http://127.0.0.1:' + phone.PORT + '/api/cache-stream/video.' + ext + '?id=' + encodeURIComponent(cacheSid) + '&mb=' + mb + '&usb=' + useUsb + '&url=' + encodeURIComponent(rawUrl);
    }
    return rawUrl;
  }
  function cacheMenu() {
    const OPTS = [
      { id: -1, label: t('Automático · direto primeiro') },
      { id: 0, label: t('Desligado') },
      { id: 256, label: '256 MB' },
      { id: 512, label: '512 MB' },
      { id: 1024, label: '1 GB' },
      { id: 2048, label: '2 GB' },
      { id: 4096, label: '4 GB (USB)' },
      { id: 8192, label: '8 GB (USB)' },
      { id: 12288, label: '12 GB (USB)' },
      { id: 16384, label: '16 GB (USB)' },
      { id: 32768, label: '32 GB (USB)' },
      { id: 65536, label: '64 GB (USB)' },
    ];
    const cur = cacheLimitMB();
    menu(
      t('Pré-carregamento 4K na TV'),
      OPTS.map((x) => ({ label: x.label, value: x.id, checked: x.id === cur })),
      {
        onPick: (v) => {
          store.saveSettings({ streamCacheMB: v });
          toast(v === -1 ? t('Automático · direto primeiro') : v ? t('Pré-carregamento: {n} MB (vale no próximo vídeo)', { n: v }) : t('Pré-carregamento desligado'), 3500);
        },
      }
    );
  }

  // ---------- Playback speed (0.5x to 3x) ----------
  const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3];
  let playSpeed = 1;
  function applySpeed(rate) {
    const r = Number(rate) || 1;
    if (videoEl.isAVPlay) {
      if (videoEl.setPlaybackRate && videoEl.setPlaybackRate(r)) {
        playSpeed = r;
        toast(t('Velocidade: {n}x', { n: r }), 1800);
      } else {
        toast(t('Esta TV não suporta {n}x no player AVPlay (tente 2x ou HTML5).', { n: r }), 4500);
      }
      return;
    }
    try {
      videoEl.playbackRate = r;
      playSpeed = r;
      toast(t('Velocidade: {n}x', { n: r }), 1800);
    } catch (e) {
      toast(t('Não foi possível mudar a velocidade.'), 3000);
    }
  }
  function speedMenu() {
    menu(
      t('Velocidade de reprodução'),
      SPEEDS.map((r) => ({ label: r + 'x' + (r === 1 ? '  ·  ' + t('Normal') : ''), value: r, checked: playSpeed === r })),
      { onPick: (r) => applySpeed(r) }
    );
  }

  // ---------- Clean Lock Mode (spoiler-free: hides all HUD even during pause/seek) ----------
  function enableCleanLock() {
    cleanLock = true;
    upTaps = [];
    el.classList.add('clean-lock');
    closeMenus();
    hideControls();
    hidePreview();
    hideSkip();
    hideUndoSkip();
    upNextStop(false);
    updateClock();
    toast(t('Modo limpo ligado: aperte ▲ 3x ou Voltar para mostrar o menu'), 3500);
  }
  function disableCleanLock() {
    if (!cleanLock) return;
    cleanLock = false;
    upTaps = [];
    el.classList.remove('clean-lock');
    updateClock();
    showControls(bar);
    toast(t('Menus visíveis novamente'), 2000);
  }
  let lastTick = 0;
  let watchedDelta = 0;
  let pendingStart = opts.startTime || 0;
  let lastResumeMs = opts.startTime || 0;
  let seekTarget = null;
  let seekCommitTimer = null;
  let seekRepeats = 0;
  let embedded = null; // { audio: [], subs: [] } do servidor
  let addonSubs = null;
  let currentSub = { kind: 'off' };
  let currentAudio = null;
  let triedTranscode = false;

  const seriesInfo = () => (opts.isSeries ? { season: video.season, episode: video.episode } : null);
  // Played fraction 0..1 (for Trakt/Simkl).
  const frac = () => {
    const d = videoEl.duration;
    return d > 0 && isFinite(d) ? Math.min(1, (videoEl.currentTime || 0) / d) : 0;
  };

  function setTitle() {
    clear(titleEl);
    titleEl.appendChild(document.createTextNode(meta.name || ''));
    if (opts.isSeries) titleEl.appendChild(h('small', { text: epLabel(video.season, video.episode) + ' · ' + (video.name || video.title || '') }));
    nextBtn.style.display = opts.isSeries && nextVideo() ? '' : 'none';
  }

  function nextVideo() {
    const vids = sortedVideos(meta);
    let i = vids.findIndex((v) => v.id === video.id);
    if (i < 0) return null;
    // "Hide filler" also skips pure filler episodes when the next one plays.
    while (i + 1 < vids.length && filler.hideFillers() && filler.isFiller(meta.id, vids[i + 1].id)) i++;
    return i + 1 < vids.length ? vids[i + 1] : null;
  }

  // ---------- Carregamento ----------
  let playbackRequest = 0;
  function start() {
    const request = ++playbackRequest;
    stopCache();
    playSpeed = 1;
    filmCardShown = false;
    hideUndoSkip();
    setTitle();
    showSpinner(true);
    message('');
    embedded = null;
    tracksPromise = null;
    addonSubs = null;
    renderer.clear();
    renderer.setOffset(0);
    currentCues = null;
    syncRequest++;
    stalls = 0;
    waitingSince = 0;
    waitingMs = 0;
    currentSub = { kind: 'off' };
    segments = [];
    segmentsLoaded = false;
    if (typeof upNextStop === 'function') upNextStop(false);
    upNextCancelled = false;
    nativeOffDone = false;
    hideSkip();
    server
      .toPlayable(stream, seriesInfo())
      .then((res) => {
        if (!alive || request !== playbackRequest) return;
        destroyPreview();
        copyBroken = false;
        cacheFallbackDone = false;
        mediaUrl = res.url;
        viaServer = res.viaServer;
        playSrc = makePlayUrl(mediaUrl);
        log.info('Tocando', mediaUrl);
        // Só src + autoplay, como o player oficial do Stremio no webOS: load()/play() extras
        // faziam a TV abrir o stream duas vezes.
        hasPlayed = false;
        videoEl.autoplay = true;
        videoEl.src = playSrc;
        freeBackgroundMemory();
        loadSubtitles();
        // Faixas embutidas só quando o usuário abre o menu: o ffprobe do servidor lê o arquivo
        // e, num torrent, rouba prioridade do trecho que está tocando.
      })
      .catch((e) => alive && request === playbackRequest && fail(e.message));
  }

  let tracksPromise = null;
  function loadEmbeddedTracks() {
    if (!server.isAvailable()) return Promise.resolve(null);
    if (!tracksPromise) {
      const forUrl = mediaUrl;
      tracksPromise = server
        .tracks(mediaUrl)
        .then((tracks) => {
          if (!alive || !tracks || forUrl !== mediaUrl) return null;
          embedded = tracks;
          log.info('Faixas embutidas', JSON.stringify(tracks));
          return tracks;
        })
        .catch(() => {
          tracksPromise = null;
          return null;
        });
    }
    return tracksPromise;
  }

  function loadSubtitles() {
    const forVideo = video;
    const forStream = stream;
    addonSubs = null;
    if (stream && Array.isArray(stream.subtitles)) {
      const stSubs = stream.subtitles.map((s, idx) => ({
        id: s.id || s.url || ('stream_' + idx),
        url: s.url,
        lang: s.lang || s.language || 'und',
        addon: s.addon || t('Transmissão'),
        label: s.label || s.title || s.name || s.filename || '',
        matchPercentage: s.matchPercentage,
      }));
      addonSubs = (addonSubs || []).concat(stSubs);
    }
    const hints = (stream && stream.behaviorHints) || {};
    const extra = { filename: hints.filename, videoSize: hints.videoSize, videoHash: hints.videoHash };
    addons
      .fetchSubtitles(meta.type, video.id, extra, (list) => {
        if (!alive || forVideo !== video || forStream !== stream) return;
        addonSubs = (addonSubs || []).concat(list);
        autoPick();
      })
      .catch(() => {
        if (!alive || forVideo !== video || forStream !== stream) return;
        if (!addonSubs) addonSubs = [];
      });
    // SubDL (Settings → Subtitles), when the user has a key.
    if (subdl.key())
      subdl.search(meta.type, video.id, meta, video).then((list) => {
        if (!alive || forVideo !== video || forStream !== stream || !list.length) return;
        addonSubs = (addonSubs || []).concat(list);
        autoPick();
      });
  }

  // Seleção automática no estilo do Smart Track Selector do Kai (versão leve).
  // Legenda: prefere a dos addons (arquivo pequeno à parte, não mexe no vídeo). Faixas embutidas
  // só são lidas se o usuário pediu um áudio preferido, e só depois de o vídeo estar rodando.
  let autoDone = { sub: false, audio: false };
  // Remembered per series (Settings → Subtitles: remember per series): what was picked by hand.
  const TRACKS_KEY = 'seriesTracks';
  function rememberedTracks() {
    if (!opts.isSeries || settings.rememberTracks === false) return {};
    return (store.get(TRACKS_KEY, {}) || {})[meta.id] || {};
  }
  function rememberTrack(kind, lang) {
    if (!opts.isSeries || settings.rememberTracks === false || !lang) return;
    const all = store.get(TRACKS_KEY, {}) || {};
    const ids = Object.keys(all);
    if (ids.length > 200) delete all[ids[0]];
    all[meta.id] = Object.assign({}, all[meta.id], { [kind]: String(lang).toLowerCase() });
    store.set(TRACKS_KEY, all);
  }

  function preferredAudioLangs() {
    const s = store.settings();
    if (skip.isAnime(meta)) {
      const a = s.animeAudioLangs === undefined ? ['jpn', 'ja'] : s.animeAudioLangs;
      return (a || []).map((x) => String(x).toLowerCase());
    }
    return (s.audioLangs || []).map((x) => String(x).toLowerCase());
  }
  function preferredSubLangs() {
    const s = store.settings();
    return (s.subtitleLangs || []).concat(s.subtitleLang2 || []).map((x) => String(x).toLowerCase());
  }
  function allowedSubCodes2() {
    const out = [];
    preferredSubLangs().forEach((c) => {
      const k = lang2(c);
      if (k && out.indexOf(k) < 0) out.push(k);
    });
    return out;
  }

  function autoPick() {
    const mem = rememberedTracks();
    if (mem.sub === 'off') autoDone.sub = true;
    const primarySubs = (store.settings().subtitleLangs || []).map((x) => String(x).toLowerCase());
    const prefSubs = (mem.sub ? [mem.sub] : []).concat(primarySubs);
    const prefAudio = mem.audio ? [mem.audio] : preferredAudioLangs();
    const avList = videoEl.isAVPlay ? videoEl.audioTrackList().map((x) => ({ lang: detectLang(x.language, x.label) })) : [];
    const audioList = avList.length > 1 ? avList : embedded ? embedded.audio.map((x) => ({ lang: detectLang(x.lang, x.label) })) : [];
    if (!autoDone.audio && prefAudio.length && audioList.length > 1) {
      autoDone.audio = true;
      const want = prefAudio.map(lang2);
      // The track playing now (AVPlay marks it), else the file's first one.
      const avNow = videoEl.isAVPlay ? videoEl.audioTrackList().findIndex((x) => x.enabled) : 0;
      const nowIdx = avNow >= 0 ? avNow : 0;
      const already = audioList[nowIdx] && want.indexOf(lang2(audioList[nowIdx].lang)) >= 0;
      if (!already) {
        let idx = -1;
        for (let w = 0; w < want.length && idx < 0; w++) idx = audioList.findIndex((tr) => lang2(tr.lang) === want[w]);
        if (idx >= 0 && idx !== nowIdx) selectEmbeddedAudio(idx, true);
      }
    }
    if (autoDone.sub || !(settings.subtitlesAuto || mem.sub) || !prefSubs.length) return;
    if (addonSubs) {
      for (let p = 0; p < prefSubs.length; p++) {
        const s = addonSubs.filter(x => lang2(x.lang) === lang2(prefSubs[p]))
          .sort((a, b) => releaseInfo(b).score - releaseInfo(a).score)[0];
        if (s) {
          autoDone.sub = true;
          selectAddonSub(s, true);
          return;
        }
      }
    }
    if (videoEl.isAVPlay) {
      const avText = videoEl.textTrackList();
      for (let p = 0; p < prefSubs.length; p++) {
        const target = lang2(prefSubs[p]);
        const idx = avText.findIndex((tr) => {
          const l = detectLang(tr.language, tr.label);
          return lang2(l) === target;
        });
        if (idx >= 0) {
          autoDone.sub = true;
          selectAvText(idx);
          return;
        }
      }
    }
  }

  // Áudio preferido configurado: lê as faixas uma vez, 20s depois de o vídeo começar.
  function scheduleAudioPick() {
    // AVPlay knows both audio & embedded subtitle tracks itself once playing: always run autoPick once.
    if (videoEl.isAVPlay) {
      setTimeout(() => alive && hasPlayed && autoPick(), 1500);
      return;
    }
    if (!preferredAudioLangs().length && !rememberedTracks().audio) return;
    if (!server.isAvailable()) return;
    setTimeout(() => {
      if (alive && hasPlayed) loadEmbeddedTracks().then(() => autoPick());
    }, 20000);
  }

  // ---------- Eventos do vídeo ----------
  videoEl.addEventListener('loadedmetadata', () => {
    if (pendingStart > 0) {
      try {
        videoEl.currentTime = pendingStart / 1000;
        autoResume = true;
      } catch (e) {
        /* ignore */
      }
      pendingStart = 0;
    }
    updateTimes();
    loadSegments();
  });
  videoEl.addEventListener('playing', () => {
    wantPlaying = true;
    if (!hasPlayed) scheduleAudioPick();
    if (!hasPlayed) showAge();
    if (pendingRestoreAudio !== null) {
      const aIdx = pendingRestoreAudio;
      pendingRestoreAudio = null;
      setTimeout(() => alive && selectEmbeddedAudio(aIdx, true), 400);
    }
    hasPlayed = true;
    if (meta.id !== 'dev' && !isLive) tracker.onPlay(meta, video, frac());
    showSpinner(false);
    message('');
    updatePlayBtn();
    scheduleHide();
  });
  videoEl.addEventListener('pause', () => {
    wantPlaying = false;
    pausedAt = Date.now();
    clearTimeout(unstickTimer);
    unstickTimer = null;
    if (!videoEl.ended && !isLive) tracker.onPause(frac());
    updatePlayBtn();
    if (!cleanLock) showControls();
    saveProgress();
  });
  let stalls = 0;
  let waitingSince = 0;
  let waitingMs = 0;
  function finishWait() {
    if (waitingSince) waitingMs += Date.now() - waitingSince;
    waitingSince = 0;
  }
  videoEl.addEventListener('playing', finishWait);
  videoEl.addEventListener('waiting', () => {
    showSpinner(true);
    if (hasPlayed && !waitingSince && wantPlaying && seekTarget === null) {
      stalls++;
      waitingSince = Date.now();
    }
  });
  videoEl.addEventListener('canplay', () => {
    finishWait();
    showSpinner(false);
    message('');
  });
  videoEl.addEventListener('timeupdate', () => {
    const now = Date.now();
    if (!videoEl.paused && lastTick) {
      const d = now - lastTick;
      if (d > 0 && d < 3000) watchedDelta += d;
    }
    lastTick = now;
    renderer.update(videoEl.currentTime);
    if (controlsOn) updateTimes();
    checkUpNext();
  });
  videoEl.addEventListener('ended', () => {
    saveProgress();
    if (!isLive) {
      watched.record(video.id, 1);
      tracker.onStop(1);
    }
    if (sleepAt === -1) {
      sleepAt = 0;
      toast(t('Boa noite!'), 5000);
      return router.pop();
    }
    if (!opts.isSeries && nextFilm && !upNextCancelled) return filmCardShown ? nav.focus(upNextPlay, { noScroll: true }) : showFilmCard();
    if (opts.isSeries && nextVideo() && !upNextCancelled && settings.autoNext !== false) playNext();
    else if (!(opts.isSeries && nextVideo()) && store.settings().postPlay !== false) showPostPlay();
    else router.pop();
  });

  let postPlayOn = false;
  function showPostPlay() {
    const genre = (meta.genres || meta.genre || [])[0];
    const type = meta.type === 'series' ? 'series' : 'movie';
    const url = 'https://v3-cinemeta.strem.io/catalog/' + type + '/top' + (genre ? '/genre=' + encodeURIComponent(genre) : '') + '.json';
    getJSON(url, { timeout: 10000, quiet: true })
      .then((r) => {
        if (!alive) return;
        const list = ((r && r.metas) || []).filter((m) => m.id !== meta.id && !watched.isWatched(m.id)).slice(0, 10);
        if (!list.length) return router.pop();
        clear(postTrack);
        list.forEach((m) =>
          postTrack.appendChild(
            card(m, {
              onSelect: () => {
                router.pop();
                openDetails(m.type || type, m.id);
              },
            })
          )
        );
        closeMenus();
        hideControls();
        postPlayOn = true;
        postBox.classList.add('show');
        loadVisibleImages(postBox);
        nav.focus(postTrack.firstChild, { noScroll: true });
      })
      .catch(() => alive && router.pop());
  }

  // ---------- Playback stats ("Stats for nerds", idea from NuvioCodeineXO) ----------
  let statsTimer = null;
  let lastBuf = { t: 0, end: 0 };
  function toggleStats() {
    if (statsTimer) {
      clearInterval(statsTimer);
      statsTimer = null;
      statsEl.style.display = 'none';
      statsBtn.classList.remove('on');
      return;
    }
    statsBtn.classList.add('on');
    statsEl.style.display = '';
    drawStats();
    statsTimer = setInterval(drawStats, 1000);
  }
  function fmtRate(bps) {
    if (!(bps > 0)) return '';
    return bps >= 1e6 ? (bps / 1e6).toFixed(1) + ' Mb/s' : Math.round(bps / 1e3) + ' kb/s';
  }
  function drawStats() {
    if (!alive) return;
    const lines = [];
    const add = (k, v) => v && lines.push([k, String(v)]);
    let st = {};
    if (videoEl.isAVPlay && videoEl.stats) st = videoEl.stats();
    const w = st.width || videoEl.videoWidth;
    const hh = st.height || videoEl.videoHeight;
    add(t('Player'), videoEl.isAVPlay ? 'Samsung AVPlay' : 'HTML5');
    add(t('Resolução'), w && hh ? w + '×' + hh + (hh >= 2000 ? ' (4K)' : hh >= 1000 ? ' (1080p)' : hh >= 700 ? ' (720p)' : '') : '');
    const waited = waitingMs + (waitingSince ? Date.now() - waitingSince : 0);
    add(t('Rebufferizações'), stalls + ' · ' + (waited / 1000).toFixed(1) + ' s');
    add(t('Codec'), st.codec);
    add('FPS', st.fps ? Math.round(st.fps * 100) / 100 : '');
    add(t('Taxa do vídeo'), fmtRate(st.bitrate));
    add(t('Banda da rede'), fmtRate(st.bandwidth));
    // Buffer ahead and download speed from the buffered ranges (HTML5 player).
    try {
      const b = videoEl.buffered;
      for (let i = 0; i < b.length; i++) {
        if (b.start(i) <= videoEl.currentTime + 1 && b.end(i) >= videoEl.currentTime) {
          const ahead = b.end(i) - videoEl.currentTime;
          add(t('Carregado à frente'), Math.round(ahead) + ' s');
          const now = Date.now();
          if (lastBuf.t && b.end(i) > lastBuf.end) add(t('Carregando'), ((b.end(i) - lastBuf.end) / ((now - lastBuf.t) / 1000)).toFixed(1) + '× ' + t('a velocidade do vídeo'));
          lastBuf = { t: now, end: b.end(i) };
        }
      }
    } catch (e) {
      /* ignore */
    }
    try {
      const q = videoEl.getVideoPlaybackQuality && videoEl.getVideoPlaybackQuality();
      if (q && q.totalVideoFrames) add(t('Quadros perdidos'), q.droppedVideoFrames + ' / ' + q.totalVideoFrames);
    } catch (e) {
      /* ignore */
    }
    if (cacheInfo && cacheInfo.active) {
      const aheadMB = Math.round((cacheInfo.cachedAheadBytes || 0) / 1048576);
      const backMB = Math.round((cacheInfo.cachedBackBytes || 0) / 1048576);
      const where = cacheInfo.storage === 'usb' ? 'USB' : cacheInfo.storage === 'ram' ? 'RAM' : 'TV';
      add(t('Cache 4K na TV'), where + ' · +' + aheadMB + ' MB / -' + backMB + ' MB (' + Math.round((cacheInfo.maxBytes || 0) / 1048576) + ' MB)');
      if (cacheInfo.httpReqs != null) add('Cache I/O', 'req:' + cacheInfo.httpReqs + ' rst:' + (cacheInfo.upResets || 0) + ' ram:' + (cacheInfo.ramHits || 0) + ' usb:' + (cacheInfo.usbHits || 0));
      if (cacheInfo.speedBps > 0) add(t('Download'), fmtRate(cacheInfo.speedBps * 8) + (cacheInfo.workers > 1 ? ' (' + cacheInfo.workers + 'x)' : ''));
    }
    add(t('Fonte'), viaServer ? t('Torrent pelo PC') : cacheSid ? t('Direto + Cache TV') : t('Direto'));
    add(t('Arquivo'), String((stream && (stream.title || stream.name)) || '').split(String.fromCharCode(10))[0].slice(0, 70));
    clear(statsEl);
    lines.forEach((l) => statsEl.appendChild(h('div', null, [h('b', { text: l[0] + ': ' }), l[1]])));
    // Torrent through the PC server: peers and download speed.
    if (viaServer) {
      const m = String(mediaUrl || '').match(/\/([a-f0-9]{40})\/(\d+)/i);
      if (m && server.baseUrl())
        getJSON(server.baseUrl() + m[1] + '/' + m[2] + '/stats.json', { timeout: 3000, quiet: true })
          .then((r) => {
            if (!r || !statsTimer) return;
            const extra = [];
            if (r.downloadSpeed) extra.push([t('Download'), fmtRate(r.downloadSpeed * 8)]);
            if (r.peers != null) extra.push([t('Peers'), r.peers + (r.unchoked != null ? ' (' + r.unchoked + ' ' + t('ativos') + ')' : '')]);
            if (typeof r.streamProgress === 'number') extra.push([t('Baixado'), Math.round(r.streamProgress * 100) + '%']);
            extra.forEach((l) => statsEl.appendChild(h('div', null, [h('b', { text: l[0] + ': ' }), l[1]])));
          })
          .catch(() => {});
    }
  }

  // ---------- Sleep timer ----------
  let sleepTimer = null;
  let sleepAt = 0; // ms timestamp, or -1 = at the end of this episode/film
  function sleepNow() {
    clearTimeout(sleepTimer);
    sleepTimer = null;
    sleepAt = 0;
    saveProgress();
    videoEl.pause();
    toast(t('Boa noite! O vídeo foi pausado.'), 6000);
    setTimeout(() => alive && videoEl.paused && close(), 60000);
  }
  function sleepMenu() {
    const left = sleepAt > 0 ? Math.max(1, Math.round((sleepAt - Date.now()) / 60000)) : 0;
    const opts2 = [
      { label: t('Desligado'), value: 0, checked: !sleepAt },
      { label: t('{n} minutos', { n: 15 }), value: 15 },
      { label: t('{n} minutos', { n: 30 }), value: 30 },
      { label: t('{n} minutos', { n: 60 }), value: 60 },
      { label: t('{n} minutos', { n: 90 }), value: 90 },
      { label: t('No fim deste vídeo'), value: -1, checked: sleepAt === -1 },
    ];
    menu(t('Dormir') + (left ? ' · ' + t('faltam {n} min', { n: left }) : ''), opts2, {
      onPick: (v) => {
        clearTimeout(sleepTimer);
        sleepTimer = null;
        sleepAt = 0;
        sleepBtn.classList.remove('on');
        if (!v) return toast(t('Timer desligado'));
        sleepBtn.classList.add('on');
        if (v === -1) {
          sleepAt = -1;
          return toast(t('O vídeo para no fim deste episódio'));
        }
        sleepAt = Date.now() + v * 60000;
        sleepTimer = setTimeout(sleepNow, v * 60000);
        toast(t('O vídeo para em {n} minutos', { n: v }));
      },
    });
  }

  // ---------- Chapters (Matroska files) ----------
  let chapterList = null;
  function chaptersMenu() {
    const forUrl = mediaUrl;
    const open = (list) => {
      if (!list.length) return toast(t('Este arquivo não tem capítulos.'));
      const now = videoEl.currentTime || 0;
      let cur = 0;
      list.forEach((c, i) => c.start <= now + 0.5 && (cur = i));
      menu(
        t('Capítulos'),
        list.map((c, i) => ({ label: (c.title || t('Capítulo {n}', { n: i + 1 })), sub: fmtTime(c.start), value: i, checked: i === cur })),
        {
          onPick: (i) => {
            videoEl.currentTime = Math.max(0, list[i].start);
            showControls();
          },
        }
      );
    };
    if (chapterList && chapterList.url === forUrl) return open(chapterList.list);
    toast(t('Procurando capítulos...'));
    chapters.load(forUrl).then((list) => {
      if (!alive || forUrl !== mediaUrl) return;
      chapterList = { url: forUrl, list: list };
      open(list);
    });
  }

  // ---------- Now playing on the phone remote ----------
  function sendNowPlaying() {
    const d = videoEl.duration;
    phone.nowPlaying({
      title: meta.name || '',
      episode: opts.isSeries ? epLabel(video.season, video.episode) + (video.name || video.title ? ' · ' + (video.name || video.title) : '') : '',
      poster: meta.poster || '',
      position: Math.floor(videoEl.currentTime || 0),
      duration: d > 0 && isFinite(d) ? Math.floor(d) : 0,
      paused: videoEl.paused,
    });
  }
  phone.onSeek((sec) => {
    if (!alive || !(videoEl.duration > 0)) return;
    videoEl.currentTime = Math.max(0, Math.min(sec, videoEl.duration - 2));
    showControls();
    sendNowPlaying();
  });
  ['play', 'pause', 'seeked', 'loadedmetadata'].forEach((ev) => videoEl.addEventListener(ev, sendNowPlaying));
  const nowTimer = setInterval(() => alive && !videoEl.paused && sendNowPlaying(), 15000);
  // Watch time for "My stats" and the Kids mode daily limit, every 10 s of playback.
  let lockShown = false;
  const timeTimer = setInterval(() => {
    if (!alive || videoEl.paused || isLive) return;
    watchtime.add(meta, 10);
    if (!lockShown && watchtime.kidsLimitReached()) kidsLock();
  }, 10000);
  function kidsLock() {
    lockShown = true;
    videoEl.pause();
    const pin = store.settings().kidsPin;
    toast(t('Acabou o tempo de hoje ({n} min).', { n: watchtime.kidsLimitMin() }), 6000);
    if (!pin) {
      router.pop();
      return;
    }
    pinDialog(
      t('Acabou o tempo de hoje. PIN dos pais para +30 min'),
      (v) => {
        if (v !== pin) return false;
        watchtime.kidsAddBonus(30);
        lockShown = false;
        videoEl.play();
        return true;
      },
      t('PIN errado'),
      () => router.pop()
    );
  }

  // ---------- Up next ----------
  // Starts at the credits (the outro segment, when known) or UP_NEXT_SECONDS before the end.
  const UP_NEXT_SECONDS = 25;
  const UP_NEXT_COUNT = Math.max(3, +settings.upNextSeconds || 10); // Settings → Playback
  let upNextTimer = null;
  let upNextLeft = 0;
  let upNextCancelled = false;

  function upNextStart() {
    const outro = segments.find((s) => s.type === 'outro');
    const d = videoEl.duration;
    return outro ? outro.start : d - UP_NEXT_SECONDS;
  }

  // A film: at the credits, the next one of its saga (no countdown: a new film is your choice).
  function checkNextFilm() {
    if (cleanLock || filmCardShown || upNextCancelled || !nextFilm || seekTarget !== null || videoEl.paused) return;
    const d = videoEl.duration;
    if (!(d > 1200) || !isFinite(d)) return;
    const outro = segments.find((s) => s.type === 'outro');
    if (videoEl.currentTime < (outro ? outro.start : d - Math.max(180, d * 0.06))) return;
    showFilmCard();
  }
  function showFilmCard() {
    if (cleanLock) return;
    closeMenus();
    filmCardShown = true;
    hideSkip();
    upNextLabel.textContent = t('Próximo filme da saga');
    upNextTitle.textContent = nextFilm.name + (nextFilm.year ? ' (' + nextFilm.year + ')' : '');
    upNextCount.textContent = '';
    upNextBox.classList.add('show');
    nav.focus(upNextPlay, { noScroll: true });
  }

  function checkUpNext() {
    if (cleanLock) return;
    if (!opts.isSeries) return checkNextFilm();
    if (upNextTimer || upNextCancelled || !opts.isSeries || seekTarget !== null || videoEl.paused || settings.autoNext === false || sleepAt === -1) return;
    const d = videoEl.duration;
    const nv = nextVideo();
    if (!nv || !(d > 300) || !isFinite(d) || videoEl.currentTime < upNextStart()) return;
    closeMenus();
    hideSkip();
    upNextTitle.textContent = epLabel(nv.season, nv.episode) + (nv.name || nv.title ? ' · ' + (nv.name || nv.title) : '');
    upNextLeft = UP_NEXT_COUNT;
    upNextCount.textContent = t('Começa em {n}s', { n: upNextLeft });
    upNextBox.classList.add('show');
    nav.focus(upNextPlay, { noScroll: true });
    upNextTimer = setInterval(() => {
      upNextLeft--;
      upNextCount.textContent = t('Começa em {n}s', { n: upNextLeft });
      if (upNextLeft <= 0) upNextGo();
    }, 1000);
  }

  function upNextStop(cancelled) {
    clearInterval(upNextTimer);
    upNextTimer = null;
    upNextBox.classList.remove('show');
    if (cancelled) {
      upNextCancelled = true;
      nav.focus(bar, { noScroll: true });
    }
  }

  function upNextGo() {
    if (!opts.isSeries && nextFilm) {
      upNextStop(false);
      saveProgress();
      watched.record(video.id, 1);
      tracker.onStop(frac());
      const nf = nextFilm;
      router.pop();
      return openDetails('movie', nf.imdb, { autoStreams: true });
    }
    upNextStop(false);
    watched.record(video.id, 1); // reached the credits
    upNextCancelled = false;
    playNext();
  }

  // ---------- Subtitle sync shortcut ----------
  // Channel up/down (or yellow/blue, or the phone remote) move add-on subtitles by SUB_STEP
  // seconds while playing; the value is remembered per episode/film.
  const SUB_STEP = 0.1;
  let syncRequest = 0;
  const SUB_DELAYS = 'subDelays';
  // The old automatic sync could save wrong delays: they are cleared once more.
  if (!store.get('subDelaysFixed2', false)) {
    store.set(SUB_DELAYS, {});
    store.set('subDelaysFixed2', true);
  }

  function savedDelay() {
    const saved = store.get(SUB_DELAYS, {}) || {};
    return saved[currentSub.delayKey || video.id] || 0;
  }

  function rememberDelay(v) {
    const all = store.get(SUB_DELAYS, {}) || {};
    const key = currentSub.delayKey || video.id;
    delete all[key];
    if (v) all[key] = v;
    const keys = Object.keys(all);
    if (keys.length > 200) delete all[keys[0]]; // oldest first (insertion order)
    store.set(SUB_DELAYS, all);
  }

  function setSubDelay(v) {
    v = Math.round(Math.max(-180, Math.min(180, v)) * 1000) / 1000;
    syncRequest++;
    autoSyncedId = '';
    renderer.setOffset(v);
    renderer.update(videoEl.currentTime);
    rememberDelay(v);
    return v;
  }

  function nudgeSubs(dir) {
    if (currentSub.kind === 'off') return toast(t('Ligue uma legenda primeiro.'));
    if ((currentSub.kind !== 'addon' && !currentSub.extracted) || !renderer.active()) return toast(t('O ajuste funciona com legendas de addons (OpenSubtitles etc.).'), 4000);
    const v = setSubDelay(renderer.offset() + dir * SUB_STEP);
    toast(t('Atraso da legenda: {n}s', { n: (v > 0 ? '+' : '') + v.toFixed(2) }) + '  ·  ' + (v < 0 ? t('Legenda aparece antes') : v > 0 ? t('Legenda aparece depois') : t('Sem ajuste')), 1800);
  }
  videoEl.addEventListener('error', () => {
    const err = videoEl.error;
    log.warn('Erro de vídeo', err && err.code, err && err.message, mediaUrl);
    if (!alive) return;
    if (videoEl.isAVPlay && !hasPlayed && !cacheSid && mediaUrl && !cacheFallbackDone && cacheLimitMB() === -1) {
      const retryUrl = makePlayUrl(mediaUrl, true);
      if (cacheSid) {
        cacheFallbackDone = true;
        if (!pendingStart && lastResumeMs > 0) pendingStart = lastResumeMs;
        playSrc = retryUrl;
        videoEl.autoplay = true;
        videoEl.src = retryUrl;
        return;
      }
    }
    // Local disk cache proxy failed before playback started: fall back transparently to direct URL.
    if (cacheSid && !hasPlayed && !cacheFallbackDone && mediaUrl) {
      cacheFallbackDone = true;
      if (!pendingStart && lastResumeMs > 0) pendingStart = lastResumeMs;
      stopCache();
      playSrc = mediaUrl;
      videoEl.autoplay = true;
      videoEl.src = mediaUrl;
      return;
    }
    // AVPlay itself unusable on this TV (not just this file): use the browser player from now on.
    if (videoEl.isAVPlay && !hasPlayed && err && /^open:/.test(err.message || '')) {
      store.saveSettings({ playerEngine: 'html5' });
      toast(t('Usando o player do navegador nesta TV.'));
      router.pop();
      openPlayer(Object.assign({}, opts, { stream: stream, video: video, startTime: pendingStart }));
      return;
    }
    // Smart Choice: before giving up, try its next-best source.
    if (!hasPlayed && cacheSid) stopCache();
    if (!hasPlayed && opts.fallbacks && opts.fallbacks.length) {
      stream = opts.fallbacks.shift();
      toast(t('Essa fonte não tocou. Tentando outra...'));
      triedTranscode = false;
      autoDone = { sub: false, audio: false };
      start();
      return;
    }
    if (!triedTranscode && server.isAvailable()) {
      fail(t('A TV não conseguiu tocar este arquivo diretamente.'), true);
    } else fail(t('A TV não conseguiu tocar este arquivo (formato ou codec não suportado).'));
  });

  // ---------- Pular abertura / recapitulação / encerramento ----------
  let segments = [];
  let segmentsLoaded = false;
  let activeSeg = null;
  const doneSegs = {};

  function loadSegments() {
    if (segmentsLoaded || store.settings().skipMode === 'off') return;
    segmentsLoaded = true;
    const forVideo = video;
    skip
      .getSegments(meta, video, videoEl.duration)
      .then((list) => {
        if (alive && forVideo === video) segments = list;
      })
      .catch(() => {});
  }

  function segLabel(seg) {
    if (seg.type === 'intro') return t('Pular abertura');
    if (seg.type === 'recap') return t('Pular recapitulação');
    return opts.isSeries && nextVideo() ? t('Próximo episódio') : t('Pular encerramento');
  }

  function segKey(seg) {
    return video.id + ':' + seg.type + ':' + seg.start;
  }

  function checkSkip() {
    if (cleanLock || !segments.length || seekTarget !== null) return;
    const pos = videoEl.currentTime;
    const seg = segments.find((x) => pos >= x.start && pos < x.end - 0.5) || null;
    if (seg !== activeSeg) {
      activeSeg = seg;
      if (!seg || doneSegs[segKey(seg)]) {
        hideSkip();
        if (seg) activeSeg = null;
        return;
      }
      // Auto mode skips intros and recaps; the credits of a series are left to the Up next card.
      if (store.settings().skipMode === 'auto' && !(seg.type === 'outro' && opts.isSeries && nextVideo())) {
        doSkip();
        return;
      }
      skipBtn.innerHTML = '<span class="ico">⏭</span>' + segLabel(seg);
      skipBox.classList.add('show');
      if (controlsOn) nav.focus(skipBtn, { noScroll: true });
    }
    if (activeSeg) skipFill.style.width = Math.max(0, Math.min(100, ((pos - activeSeg.start) / (activeSeg.end - activeSeg.start)) * 100)) + '%';
  }

  function hideSkip() {
    skipBox.classList.remove('show');
    if (nav.current() === skipBtn) nav.focus(bar, { noScroll: true });
  }

  function dismissSkip() {
    if (activeSeg) doneSegs[segKey(activeSeg)] = true;
    activeSeg = null;
    hideSkip();
  }

  let undoSkipPos = null;
  let undoSkipTimer = null;
  function hideUndoSkip() {
    clearTimeout(undoSkipTimer);
    undoSkipTimer = null;
    undoSkipPos = null;
    undoSkipBox.classList.remove('show');
    if (nav.current() === undoSkipBtn) nav.focus(bar, { noScroll: true });
  }
  function showUndoSkip(prevPos) {
    if (cleanLock || !(prevPos >= 0)) return;
    undoSkipPos = prevPos;
    undoSkipBox.classList.add('show');
    clearTimeout(undoSkipTimer);
    undoSkipTimer = setTimeout(hideUndoSkip, 6000);
  }
  function doUndoSkip() {
    const pos = undoSkipPos;
    hideUndoSkip();
    if (pos === null) return;
    try {
      videoEl.currentTime = Math.max(0, pos);
    } catch (e) {}
    toast(t('Voltou para antes do pulo'), 2000);
  }

  function doSkip() {
    const seg = activeSeg;
    if (!seg) return;
    doneSegs[segKey(seg)] = true;
    activeSeg = null;
    hideSkip();
    if (seg.type === 'outro' && opts.isSeries && nextVideo()) {
      playNext();
      return;
    }
    const prevPos = videoEl.currentTime;
    const d = videoEl.duration;
    try {
      videoEl.currentTime = Math.min(seg.end, isFinite(d) ? d - 1 : seg.end);
    } catch (e) {
      /* ignore */
    }
    showUndoSkip(prevPos);
    if (store.settings().skipMode === 'auto') toast(seg.type === 'intro' ? t('Abertura pulada') : seg.type === 'recap' ? t('Recapitulação pulada') : t('Encerramento pulado'));
  }

  // ---------- Diagnóstico e recuperação de travamentos ----------
  function bufferedInfo() {
    try {
      const b = videoEl.buffered;
      const out = [];
      for (let i = 0; i < b.length; i++) out.push(b.start(i).toFixed(0) + '-' + b.end(i).toFixed(0));
      return out.join(',');
    } catch (e) {
      return '?';
    }
  }

  function diag(ev) {
    log.info(
      'video',
      ev,
      't=' + videoEl.currentTime.toFixed(1),
      'dur=' + (isFinite(videoEl.duration) ? videoEl.duration.toFixed(0) : '?'),
      'ready=' + videoEl.readyState,
      'net=' + videoEl.networkState,
      'buf=' + bufferedInfo()
    );
  }
  ['waiting', 'stalled', 'suspend', 'abort', 'emptied', 'seeking', 'seeked', 'ended', 'loadeddata'].forEach((ev) =>
    videoEl.addEventListener(ev, () => diag(ev))
  );

  // O player do webOS às vezes para de pedir dados no meio de arquivos longos via HTTP
  // e fica "carregando" para sempre. Se o tempo não anda por 15s sem pausa, reabre o stream no mesmo ponto.
  let lastT = -1;
  let hasPlayed = false; // só vigia depois que o vídeo começou (o torrent pode demorar a iniciar)
  let gaveUp = false;
  let autoResume = false;
  videoEl.addEventListener('seeked', () => {
    message('');
    if (autoResume) {
      autoResume = false;
      const p = videoEl.play();
      if (p && p.catch) p.catch(() => {});
    }
  });

  // Error menus: only over the player while it is the screen on top, one at a time. If something
  // else is on top (profile picker, another screen) it waits and opens when the player shows again.
  let errMenu = null;
  let pendingErr = null;
  function playerMenu(title, items, cfg) {
    if (!alive) return;
    const top = nav.topLayer();
    if (!top || top.root !== el) {
      pendingErr = () => playerMenu(title, items, cfg);
      return;
    }
    if (errMenu) errMenu.close();
    errMenu = menu(title, items, Object.assign({}, cfg, { onClose: () => (errMenu = null) }));
  }

  function stuckMenu(pos) {
    showSpinner(false);
    playerMenu(
      t('O vídeo parou de carregar'),
      [
        { label: t('Tentar de novo'), sub: t('Reabre o vídeo em {time}', { time: fmtTime(pos) }), value: 'retry', checked: true },
        { label: t('Escolher outra fonte'), value: 'src' },
        { label: t('Voltar'), value: 'back' },
      ],
      {
        center: true,
        onPick: (v) => {
          if (v === 'retry') {
            gaveUp = false;
            recoveries = 0;
            reopenAt(pos);
          } else if (v === 'src') sourcesMenu();
          else router.pop();
        },
      }
    );
  }

  // Memória: fecha apps pesados que o webOS deixa em segundo plano (ex.: Netflix ~80 MB)
  // e pede para a tela inicial soltar as fileiras enquanto o vídeo toca.
  function freeBackgroundMemory() {
    closeHeavyBackgroundApps().then((closed) => closed.length && log.info('Apps fechados em segundo plano: ' + closed.join(', ')));
    const home = router.tabView('home');
    if (home && home.freeMemory) home.freeMemory();
  }
  let stuckSince = 0;
  let recoveries = 0;
  let lastRecoveryAt = 0;
  function watchdog() {
    if (!alive || gaveUp || !hasPlayed || !mediaUrl || videoEl.paused || seekTarget !== null || videoEl.ended) {
      stuckSince = 0;
      return;
    }
    const pos = videoEl.currentTime;
    if (Math.abs(pos - lastT) > 0.05) {
      lastT = pos;
      stuckSince = 0;
      if (Date.now() - lastRecoveryAt > 120000) recoveries = 0;
      return;
    }
    if (!stuckSince) {
      stuckSince = Date.now();
      return;
    }
    const stuckFor = Date.now() - stuckSince;
    // Give slow 4K lines more time while the TV cache is actively downloading instead of resetting the buffer.
    const stallLimit = cacheInfo && cacheInfo.speedBps > 50000 ? 40000 : 25000;
    if (stuckFor > stallLimit) {
      stuckSince = 0;
      if (recoveries >= 3) {
        diag('travado-desisti');
        gaveUp = true; // para de vigiar até o usuário escolher (antes reabria o aviso sem parar)
        stuckMenu(pos);
        return;
      }
      recoveries++;
      lastRecoveryAt = Date.now();
      diag('travado-recuperando#' + recoveries);
      reopenAt(pos);
    }
  }

  function reopenAt(pos) {
    showSpinner(true);
    toast(t('Reconectando ao vídeo...'));
    wantPlaying = true;
    if (currentAudio !== null && currentAudio > 0) pendingRestoreAudio = currentAudio;
    pendingStart = Math.max(0, pos) * 1000;
    lastResumeMs = pendingStart;
    if (recoveries >= 2 && cacheSid && mediaUrl) {
      cacheFallbackDone = true;
      stopCache();
      playSrc = mediaUrl;
    }
    const src = playSrc || videoEl.currentSrc || mediaUrl;
    try {
      videoEl.pause();
      videoEl.removeAttribute('src');
      videoEl.load();
    } catch (e) {
      /* ignore */
    }
    // Reabre do zero: o ponto certo é aplicado no loadedmetadata e o play vem depois do seek.
    setTimeout(() => {
      if (!alive) return;
      hasPlayed = false;
      videoEl.autoplay = true;
      videoEl.src = src;
      nativeOffDone = false;
      // Legenda embutida nativa precisa ser reaplicada no novo mediaId.
      if (currentSub.kind === 'embedded' && !currentSub.extracted) {
        const idx = currentSub.index;
        setTimeout(() => alive && selectEmbeddedSub(idx), 2500);
      }
    }, 300);
  }

  function fail(text, offerTranscode) {
    showSpinner(false);
    const box = h('div', null, [text, h('small', { text: t('Tente outra fonte (de preferência MP4/MKV com H.264 ou HEVC e áudio AAC/AC3).') })]);
    clear(msgEl);
    msgEl.appendChild(box);
    const opts2 = [{ label: t('Escolher outra fonte'), value: 'src' }];
    if (offerTranscode) opts2.unshift({ label: t('Converter no PC (experimental)'), sub: t('O servidor converte para HLS que a TV aceita'), value: 'hls' });
    opts2.push({ label: t('Voltar'), value: 'back' });
    playerMenu(t('Problema na reprodução'), opts2, {
      center: true,
      onPick: (v) => {
        if (v === 'hls') transcode();
        else if (v === 'src') sourcesMenu();
        else router.pop();
      },
    });
  }

  function transcode() {
    triedTranscode = true;
    const base = server.baseUrl();
    const id = Math.random().toString(36).slice(2) + Date.now().toString(36);
    const q = ['mediaURL=' + encodeURIComponent(mediaUrl)];
    ['h264', 'h265', 'hevc'].forEach((c) => q.push('videoCodecs=' + c));
    ['aac', 'mp3', 'ac3', 'eac3'].forEach((c) => q.push('audioCodecs=' + c));
    q.push('maxAudioChannels=6');
    const url = base + 'hlsv2/' + id + '/master.m3u8?' + q.join('&');
    pendingStart = videoEl.currentTime * 1000 || pendingStart;
    showSpinner(true);
    message('');
    log.info('Transcodificando', url);
    videoEl.src = url;
    videoEl.load();
    videoEl.play();
  }

  // ---------- Controles ----------
  let pausedAt = 0;
  let wantPlaying = false;
  let pendingRestoreAudio = null;
  let unstickTimer = null;
  function resumePlay(replaying = false) {
    const wasPausedMs = pausedAt ? Date.now() - pausedAt : 0;
    pausedAt = 0;
    wantPlaying = true;
    const backSec = +store.settings().pauseRewindSec || 0;
    if (!replaying && backSec > 0 && wasPausedMs >= 4000 && !isLive && videoEl.currentTime > backSec) {
      try {
        videoEl.currentTime = Math.max(0, videoEl.currentTime - backSec);
      } catch (e) {}
    }
    videoEl.play();
    // Safety net after any pause (>=1.5s) with USB cache: check wantPlaying (NOT videoEl.paused!)
    // so even if Samsung AVPlay stays stuck in PAUSED or frozen in PLAYING on resume, after 3.5s
    // we cleanly reopen straight from the already-cached USB buffer (resyncing audio + video)!
    clearTimeout(unstickTimer);
    if (cacheSid && wasPausedMs >= 1500 && !isLive) {
      const startPos = videoEl.currentTime;
      unstickTimer = setTimeout(() => {
        unstickTimer = null;
        if (!alive || !wantPlaying || seekTarget !== null) return;
        if (Math.abs(videoEl.currentTime - startPos) < 0.05) {
          reopenAt(startPos);
        }
      }, 3500);
    }
  }
  function togglePlay(replaying = false) {
    if (videoEl.paused) resumePlay(replaying === true);
    else {
      wantPlaying = false;
      videoEl.pause();
    }
    if (!cleanLock) showControls();
  }

  function moreMenu() {
    const s = store.settings();
    const sleepOn = sleepBtn.classList.contains('on');
    const cMb = cacheLimitMB();
    const items = [
      { label: '⏩  ' + t('Velocidade de reprodução') + ': ' + playSpeed + 'x', value: 'speed' },
      { label: '⚡  ' + t('Pré-carregamento 4K na TV') + ': ' + (cMb === -1 ? t('Automático · direto primeiro') : cMb ? (cMb >= 1024 ? cMb / 1024 + ' GB' : cMb + ' MB') : t('Desligado')), value: 'cache' },
      { label: '⛶  ' + t('Tela'), value: 'fit' },
      { label: '☰  ' + t('Capítulos'), value: 'chap' },
      { label: '☾  ' + t('Dormir') + (sleepOn ? '  ·  ' + t('Ligado') : ''), value: 'sleep' },
      { label: '◷  ' + t('Hora'), value: 'clock' },
      { label: '⏱  ' + t('Tempo no fim da barra') + ': ' + (s.timeDisplay === 'remaining' ? t('quanto falta') : t('duração total')), value: 'time' },
      { label: '🖼  ' + t('Prévia ao avançar') + ': ' + (s.seekPreview === false ? t('Desligado') : t('Ligado')), value: 'preview' },
      { label: 'ℹ  ' + t('Info') + (statsTimer ? '  ·  ' + t('Ligado') : ''), value: 'info' },
    ];
    menu(t('Mais'), items, {
      onPick: (v) => {
        if (v === 'speed') speedMenu();
        else if (v === 'cache') cacheMenu();
        else if (v === 'fit') fitMenu();
        else if (v === 'chap') chaptersMenu();
        else if (v === 'sleep') sleepMenu();
        else if (v === 'clock') clockMenu();
        else if (v === 'info') toggleStats();
        else if (v === 'time') {
          store.saveSettings({ timeDisplay: store.settings().timeDisplay === 'remaining' ? 'total' : 'remaining' });
          updateTimes();
        } else if (v === 'preview') {
          const on = store.settings().seekPreview !== false;
          store.saveSettings({ seekPreview: !on });
          if (on) destroyPreview();
          toast(on ? t('Prévia desligada') : t('Prévia ligada'));
        }
      },
    });
  }

  // ---------- Seek preview (no second copy of the video, so nothing extra for the TV) ----------
  // 1) Seekr.tv picture strips when the user has a key and Seekr knows the title;
  // 2) frames grabbed from what was already watched (browser player only), instant when going back;
  // 3) otherwise the video itself jumps as you press, so the screen shows the spot.
  let prevTimer = null;
  let liveTimer = null;
  let frameTimer = null;
  function previewOn() {
    return store.settings().seekPreview !== false && !isLive;
  }
  function destroyPreview() {
    clearTimeout(prevTimer);
    clearTimeout(liveTimer);
    clearTimeout(copyFree);
    prevBox.classList.remove('show');
    if (!copyVid) return;
    try {
      copyVid.removeAttribute('src');
      copyVid.load();
    } catch (e) {
      /* ignore */
    }
    if (copyVid.parentNode) copyVid.parentNode.removeChild(copyVid);
    copyVid = null;
  }

  // Optional and very heavy (Settings → Player): a second, muted copy of the video shows the spot.
  let copyVid = null;
  let copyFree = null;
  let copyBroken = false;
  let copyWant = 0;
  function copyOn() {
    return !(videoEl.isAVPlay && cacheLimitMB() === -1) && store.settings().seekPreviewCopy === true && !copyBroken && !!mediaUrl;
  }
  function showCopy(sec, pct) {
    clearTimeout(copyFree);
    if (!copyVid) {
      copyVid = document.createElement('video');
      copyVid.muted = true;
      copyVid.preload = 'auto';
      copyVid.addEventListener('error', () => {
        copyBroken = true;
        destroyPreview();
      });
      copyVid.addEventListener('loadedmetadata', () => {
        try {
          if (copyVid) copyVid.currentTime = copyWant;
        } catch (e) {
          /* ignore */
        }
      });
      copyVid.src = mediaUrl;
    }
    copyWant = sec;
    showOnly(copyVid);
    placePreview(pct);
    prevBox.classList.add('show');
    clearTimeout(prevTimer);
    prevTimer = setTimeout(() => {
      try {
        if (copyVid && copyVid.readyState >= 1) copyVid.currentTime = sec;
      } catch (e) {
        /* ignore */
      }
    }, 180);
  }
  // Seekr.tv picture strips (when the user has a key): instant, no second copy of the video.
  let seekrCues = null;
  let seekrFor = null;
  let seekrNone = false;
  const tileEl = h('div.seek-tile');
  function loadSeekr() {
    const d = videoEl.duration;
    if (seekrFor === video || !seekr.key() || isLive || !(d > 0) || !isFinite(d)) return;
    seekrFor = video;
    seekrCues = null;
    seekrNone = false;
    const forVideo = video;
    seekr.lookup(meta, video, opts.isSeries, d).then((cues) => {
      if (!alive || forVideo !== video) return;
      seekrNone = !cues.length;
      if (!cues.length) return;
      seekrCues = cues;
      // Warm up the first picture sheets so the first seek isn't a black box.
      const seen = {};
      cues.forEach((c) => {
        if (seen[c.url] || Object.keys(seen).length >= 3) return;
        seen[c.url] = 1;
        new Image().src = c.url;
      });
    });
  }
  // Keeps the 320 px box on screen near the start and the end of the bar.
  function placePreview(pct) {
    const w = bar.offsetWidth || 1;
    const x = Math.max(160, Math.min(w - 160, (pct / 100) * w));
    prevBox.style.left = x + 'px';
  }
  function showOnly(el) {
    Array.prototype.forEach.call(prevBox.children, (c) => c !== el && prevBox.removeChild(c));
    if (el.parentNode !== prevBox) prevBox.appendChild(el);
  }
  function showTile(sec, pct) {
    const c = seekr.cueAt(seekrCues, sec);
    if (!c) return false;
    showOnly(tileEl);
    tileEl.style.width = c.w + 'px';
    tileEl.style.height = c.h + 'px';
    tileEl.style.backgroundImage = 'url("' + c.url + '")';
    tileEl.style.backgroundPosition = -c.x + 'px ' + -c.y + 'px';
    tileEl.style.transform = tileEl.style.webkitTransform = 'scale(' + 320 / c.w + ',' + 180 / c.h + ')';
    placePreview(pct);
    prevBox.classList.add('show');
    return true;
  }

  // 2) Frames of the parts already watched: one small picture every 10 s, taken from the playing
  // video (the browser player only; Samsung's player draws on its own layer, out of reach).
  const FRAME_STEP = 10;
  const FRAME_MAX = 300; // 128x72 each: about 11 MB at most
  let frames = {};
  let frameCount = 0;
  let framesFor = null;
  let framesBroken = false;
  const frameView = document.createElement('canvas');
  frameView.width = 320;
  frameView.height = 180;
  frameView.className = 'seek-frame';
  function grabFrame() {
    if (framesBroken || videoEl.isAVPlay || isLive || videoEl.paused || seekTarget !== null) return;
    if (framesFor !== video) {
      frames = {};
      frameCount = 0;
      framesFor = video;
    }
    const w = videoEl.videoWidth;
    if (!w) return;
    const slot = Math.floor(videoEl.currentTime / FRAME_STEP);
    if (frames[slot]) return;
    try {
      const c = document.createElement('canvas');
      c.width = 128;
      c.height = 72;
      c.getContext('2d').drawImage(videoEl, 0, 0, 128, 72);
      frames[slot] = c;
      frameCount++;
      if (frameCount > FRAME_MAX) {
        // Drop the one farthest from where we are now.
        let far = null;
        Object.keys(frames).forEach((k) => {
          if (far === null || Math.abs(k - slot) > Math.abs(far - slot)) far = k;
        });
        delete frames[far];
        frameCount--;
      }
    } catch (e) {
      framesBroken = true; // this TV's browser can't draw the video
    }
  }
  function showFrame(sec, pct) {
    if (framesFor !== video) return false;
    const slot = Math.floor(sec / FRAME_STEP);
    const f = frames[slot] || frames[slot - 1] || frames[slot + 1];
    if (!f) return false;
    try {
      frameView.getContext('2d').drawImage(f, 0, 0, 320, 180);
    } catch (e) {
      return false;
    }
    showOnly(frameView);
    placePreview(pct);
    prevBox.classList.add('show');
    return true;
  }

  // 3) No picture anywhere: the video itself goes to the spot while you press (one video, no copy).
  function liveSeek(sec) {
    prevBox.classList.remove('show');
    clearTimeout(liveTimer);
    liveTimer = setTimeout(() => {
      if (seekTarget === null) return;
      try {
        videoEl.currentTime = sec;
      } catch (e) {
        /* ignore */
      }
    }, 350);
  }

  function showPreview(sec, pct) {
    if (!previewOn()) return;
    if (seekrCues && showTile(sec, pct)) return;
    if (showFrame(sec, pct)) return;
    if (copyOn()) return showCopy(sec, pct);
    if (!videoEl.isAVPlay) liveSeek(sec);
  }
  function hidePreview() {
    clearTimeout(prevTimer);
    clearTimeout(liveTimer);
    prevBox.classList.remove('show');
    // Free the copy a little later (seeking again soon reuses it).
    clearTimeout(copyFree);
    if (copyVid) copyFree = setTimeout(destroyPreview, 8000);
  }

  function updatePlayBtn() {
    playBtn.innerHTML = videoEl.paused ? '<span class="ico">▶</span>' + t('Tocar') : '<span class="ico">❚❚</span>' + t('Pausar');
  }

  function updateTimes() {
    const d = videoEl.duration;
    try {
      if (seekrFor !== video) loadSeekr();
    } catch (e) {
      /* set up below; first call can come before */
    }
    const pos = seekTarget !== null ? seekTarget : videoEl.currentTime;
    const pct = d > 0 && isFinite(d) ? Math.min(100, (pos / d) * 100) : 0;
    posEl.style.width = pct + '%';
    knobEl.style.left = pct + '%';
    seekLabel.style.left = pct + '%';
    curTimeEl.textContent = fmtTime(pos);
    // End of the bar: the full length, or what is left (Settings via the More menu).
    if (!isFinite(d)) durEl.textContent = '--:--';
    else if (store.settings().timeDisplay === 'remaining') durEl.textContent = '−' + fmtTime(Math.max(0, d - pos));
    else durEl.textContent = fmtTime(d);
    let bufPct = 0;
    try {
      const b = videoEl.buffered;
      for (let i = 0; i < b.length; i++) {
        if (b.start(i) <= videoEl.currentTime + 1 && b.end(i) >= videoEl.currentTime) {
          bufPct = d > 0 ? Math.min(100, (b.end(i) / d) * 100) : 0;
        }
      }
    } catch (e) {
      /* ignore */
    }
    const curPct = d > 0 && isFinite(d) ? Math.min(100, ((videoEl.currentTime || 0) / d) * 100) : pct;
    if (cacheInfo && cacheInfo.active && cacheInfo.totalBytes > 0) {
      const ahead = cacheInfo.cachedAheadBytes || 0;
      const aheadPct = (ahead / cacheInfo.totalBytes) * 100;
      // Anchor the YouTube-style light buffer bar right ahead of the current playback position
      // (so VBR byte vs time skew never hides the shaded buffer behind the played bar).
      const cachePct = Math.min(100, curPct + aheadPct);
      if (cachePct > bufPct) bufPct = cachePct;
      bar.classList.toggle('has-usb', ahead > 0);
      const mb = Math.round(ahead / 1048576);
      const sz = mb >= 1024 ? (mb / 1024).toFixed(1) + ' GB' : mb + ' MB';
      let mins = '';
      if (d > 0 && isFinite(d) && ahead > 0) {
        const m = (ahead / cacheInfo.totalBytes) * (d / 60);
        if (m >= 0.5) mins = ' (~' + (m >= 10 ? Math.round(m) : m.toFixed(1)) + 'm)';
      }
      const where = cacheInfo.storage === 'usb' ? 'USB ' : cacheInfo.storage === 'ram' ? 'RAM ' : '';
      const rate = cacheInfo.speedBps > 50000 ? ' · ' + ((cacheInfo.speedBps * 8) / 1e6).toFixed(0) + ' Mb/s' : '';
      const spd = playSpeed !== 1 ? ' · ' + playSpeed + 'x' : '';
      bufBadgeEl.textContent = '⚡ ' + where + '+' + sz + mins + rate + spd;
    } else {
      bar.classList.remove('has-usb');
      bufBadgeEl.textContent = (cacheSid ? '⚡ USB ...' : '') + (playSpeed !== 1 ? ' ⏩ ' + playSpeed + 'x' : '');
    }
    bufEl.style.width = bufPct + '%';
    updateClock();
  }

  // Clock + end time (player-clock-eta of Kai); drawn only when the minute changes.
  // clockMode: always | controls (only while the controls/seek bar are up) | off.
  function clockMode() {
    const m = store.settings().clockMode;
    if (m === 'always' || m === 'controls' || m === 'off') return m;
    return settings.playerClock === false ? 'off' : 'always';
  }
  function clockMenu() {
    const cur = clockMode();
    const list = [
      { label: t('Sempre visível'), value: 'always' },
      { label: t('Só ao avançar ou voltar'), value: 'controls' },
      { label: t('Escondido'), value: 'off' },
    ];
    menu(t('Hora e "Termina às"'), list.map((x) => Object.assign({ checked: x.value === cur }, x)), {
      onPick: (v) => {
        store.saveSettings({ clockMode: v });
        updateClock();
      },
    });
  }
  let clockKey = '';
  function updateClock() {
    if (cleanLock) {
      clockEl.style.display = 'none';
      return;
    }
    const mode = clockMode();
    clockBtn.classList.toggle('on', mode !== 'off');
    if (mode === 'off' || (mode === 'controls' && !controlsOn)) {
      clockEl.style.display = 'none';
      return;
    }
    clockEl.style.display = '';
    const now = new Date();
    const d = videoEl.duration;
    const end = d > 0 && isFinite(d) ? new Date(now.getTime() + Math.max(0, d - videoEl.currentTime) * 1000) : null;
    const text = timeHM(now) + (end ? '|' + timeHM(end) : '');
    if (text === clockKey) return;
    clockKey = text;
    clear(clockEl);
    clockEl.appendChild(document.createTextNode(timeHM(now)));
    if (end) clockEl.appendChild(h('small', { text: t('Termina às {time}', { time: timeHM(end) }) }));
  }

  function showControls(focusEl) {
    if (cleanLock) return;
    if (!controlsOn) {
      controlsOn = true;
      el.classList.add('controls-on');
      updateTimes();
      updatePlayBtn();
      if (!nav.current() || !overlay.contains(nav.current())) nav.focus(focusEl || bar);
    } else if (focusEl) nav.focus(focusEl);
    scheduleHide();
  }

  function hideControls() {
    controlsOn = false;
    el.classList.remove('controls-on');
    clearTimeout(hideTimer);
    updateClock();
  }

  function scheduleHide() {
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => {
      if (!videoEl.paused && seekTarget === null && nav.topLayer() && nav.topLayer().root === el) hideControls();
    }, HIDE_MS);
  }

  function showSpinner(on) {
    spinner.style.display = on ? '' : 'none';
  }

  function message(text) {
    msgEl.textContent = text;
  }

  // Busca acumulada: segurar a seta acelera (10s → 30s → 60s).
  function seekBy(dir) {
    const d = videoEl.duration;
    if (!(d > 0) || !isFinite(d)) return;
    if (seekTarget === null) {
      seekTarget = videoEl.currentTime;
      seekRepeats = 0;
    }
    seekRepeats++;
    // Step from Settings → Player (1, 3, 5 or 10 s); holding the key still speeds up.
    const base = +settings.seekStep || 10;
    const step = seekRepeats > 20 ? 60 : seekRepeats > 10 ? 30 : seekRepeats > 5 ? Math.max(base, 10) : base;
    seekTarget = Math.max(0, Math.min(d - 2, seekTarget + dir * step));
    if (!cleanLock) {
      bar.classList.add('seeking');
      seekLabel.textContent = fmtTime(seekTarget);
      showPreview(seekTarget, Math.min(100, (seekTarget / d) * 100));
      showControls(bar);
      updateTimes();
    }
    clearTimeout(seekCommitTimer);
    seekCommitTimer = setTimeout(commitSeek, 700);
  }

  function commitSeek() {
    if (seekTarget === null) return;
    // Already there when the preview moved the video itself (no second seek).
    try {
      if (Math.abs(videoEl.currentTime - seekTarget) > 1) videoEl.currentTime = seekTarget;
    } catch (e) {
      /* ignore */
    }
    seekTarget = null;
    bar.classList.remove('seeking');
    hidePreview();
    if (videoEl.paused) videoEl.play();
    scheduleHide();
  }

  function cancelSeek() {
    clearTimeout(seekCommitTimer);
    seekTarget = null;
    bar.classList.remove('seeking');
    hidePreview();
    updateTimes();
  }

  // ---------- Faixas ----------
  function mediaId() {
    const id = String(videoEl.mediaId || '').trim();
    return id && id !== '<invalid mediaId>' ? id : null;
  }

  function selectEmbeddedAudio(index, silent) {
    if (videoEl.isAVPlay) {
      if (videoEl.selectAudio(index)) {
        currentAudio = index;
        if (!silent) toast(t('Áudio: {lang}', { lang: audioName(index) }));
      } else toast(t('Troca de áudio indisponível agora.'));
      return;
    }
    const native = videoEl.audioTracks;
    if (native && native.length > index) {
      for (let i = 0; i < native.length; i++) native[i].enabled = i === index;
      currentAudio = index;
      // The TV's player keeps the old track's buffered audio: a tiny seek flushes it so the new one is heard now.
      try {
        if (!videoEl.paused) videoEl.currentTime = Math.max(0, videoEl.currentTime - 0.2);
      } catch (e) {
        /* ignore */
      }
      return;
    }
    const id = mediaId();
    if (!id || !hasLuna()) return toast(avvideo.available() ? t('Troca de áudio indisponível agora.') : t('Para trocar o áudio, o app precisa do player da Samsung (AVPlay), que não carregou. Veja Ajustes → Reprodução.'), 6000);
    luna('luna://com.webos.media', 'selectTrack', { mediaId: id, type: 'audio', index: index })
      .then(() => (currentAudio = index))
      .catch((e) => toast(t('Falha ao trocar áudio: {msg}', { msg: e.message })));
  }

  // O player da TV às vezes liga sozinho a legenda padrão do MKV; desliga assim que houver mediaId.
  let nativeOffDone = false;
  function nativeSubsOff() {
    const id = mediaId();
    if (!id || !hasLuna()) return;
    nativeOffDone = true;
    luna('luna://com.webos.media', 'setSubtitleEnable', { mediaId: id, enable: false }).catch(() => {});
  }

  // Legenda embutida: se o arquivo já está 100% no PC, o servidor extrai a faixa (WebVTT, blocos
  // de 10s) e o app desenha no estilo Kai, sem os códigos ASS crus ({\an8}) do player da TV.
  // Com o torrent ainda baixando, não extrai: o ffmpeg leria o arquivo e roubaria a prioridade do download.
  function selectEmbeddedSub(index) {
    renderer.clear();
    server.streamProgress(mediaUrl).then((p) => {
      if (!alive) return;
      if (p !== null && p >= 0.999) extractedSub(index);
      else nativeEmbeddedSub(index);
    });
  }

  function extractedSub(index) {
    nativeSubsOff();
    const cs = { kind: 'embedded', index: index, extracted: true, sid: 'kai' + Math.random().toString(36).slice(2), segs: {}, cues: [], busy: false };
    currentSub = cs;
    renderer.setOffset(savedDelay());
    ensureSegments();
  }

  function ensureSegments() {
    const cs = currentSub;
    if (!cs.extracted || cs.busy || !alive) return;
    const n = Math.floor(videoEl.currentTime / 10) + 1;
    const k = !cs.segs[n] ? n : !cs.segs[n + 1] ? n + 1 : 0;
    if (!k) return;
    cs.segs[k] = 'loading';
    cs.busy = true; // um bloco por vez
    const url = server.baseUrl() + 'hlsv2/' + cs.sid + '/subtitle' + cs.index + '/segment' + k + '.vtt?mediaURL=' + encodeURIComponent(mediaUrl);
    getText(url, { timeout: 30000, quiet: true })
      .then((txt) => {
        if (currentSub !== cs) return;
        const seen = {};
        cs.cues.forEach((c) => (seen[c.start + '|' + c.text] = true));
        subs.parse(txt).forEach((c) => {
          if (!seen[c.start + '|' + c.text]) cs.cues.push(c);
        });
        cs.cues.sort((a, b) => a.start - b.start);
        renderer.set(cs.cues);
        renderer.update(videoEl.currentTime);
      })
      .catch(() => delete cs.segs[k])
      .then(() => (cs.busy = false));
  }

  function nativeEmbeddedSub(index) {
    const id = mediaId();
    if (!id || !hasLuna()) {
      // mediaId pode demorar a existir logo após abrir o vídeo.
      setTimeout(() => alive && mediaId() && nativeEmbeddedSub(index), 1200);
      return;
    }
    substyle.applyNative(id, store.settings());
    luna('luna://com.webos.media', 'setSubtitleEnable', { mediaId: id, enable: true })
      .then(() => luna('luna://com.webos.media', 'selectTrack', { mediaId: id, type: 'text', index: index }))
      .then(() => {
        currentSub = { kind: 'embedded', index: index };
      })
      .catch((e) => toast(t('Falha na legenda embutida: {msg}', { msg: e.message })));
  }

  function nthIndex(str, pat, n) {
    let i = -1;
    while (n-- > 0 && (i = str.indexOf(pat, i + 1)) !== -1) {}
    return i;
  }

  // Cleans what the Samsung player gives for ASS/SSA/SRT: tags, line breaks, or a whole "Dialogue:" line.
  function cleanAvText(raw) {
    if (!raw) return '';
    let x = '';
    if (typeof raw === 'object' && raw !== null) {
      x = String(raw.text || raw.subtitle || raw.data || '').trim();
    } else {
      x = String(raw || '').trim();
    }
    if (!x) return '';
    if (/^\s*\{.*\}\s*$/.test(x)) {
      try {
        const parsed = JSON.parse(x);
        if (parsed && (parsed.text || parsed.subtitle || parsed.data)) {
          x = String(parsed.text || parsed.subtitle || parsed.data).trim();
        }
      } catch (e) {}
    }
    if (/^Dialogue:\s*/i.test(x)) {
      x = x.replace(/^Dialogue:\s*/i, '');
      const idx9 = nthIndex(x, ',', 9);
      if (idx9 >= 0) x = x.slice(idx9 + 1);
      else {
        const idx8 = nthIndex(x, ',', 8);
        if (idx8 >= 0) x = x.slice(idx8 + 1);
      }
    } else if (/^\d+,\d*,/i.test(x)) {
      // Raw Matroska ASS packet: ReadOrder, Layer, Style, Name, MarginL, MarginR, MarginV, Effect, Text
      const idx8 = nthIndex(x, ',', 8);
      if (idx8 >= 0) x = x.slice(idx8 + 1);
    }
    return x
      .replace(/^\d+\s*\r?\n/gm, '')
      .replace(/\d+:\d+:\d+[,.]\d+\s*-->\s*\d+:\d+:\d+[,.]\d+[^\r\n]*\r?\n?/g, '')
      .replace(/\{\\[^}]*\}/g, '')
      .replace(/\{[^}]*\}/g, '')
      .replace(/\\[Nn]/g, '\n')
      .replace(/\\h/g, ' ')
      .replace(/\r/g, '')
      .trim();
  }

  function selectAvText(index) {
    disableEmbeddedSubs();
    renderer.clear();
    renderer.setOffset(0);
    currentSub = { kind: 'avtext', index: index };
    videoEl.onSubtitle((s) => {
      if (currentSub.kind !== 'avtext') return;
      const text = cleanAvText(s.text);
      const now = videoEl.currentTime || 0;
      if (!text) {
        renderer.clear();
        return;
      }
      const durSec = s.duration > 100 ? s.duration / 1000 : (s.duration > 0 ? s.duration : 3);
      renderer.add({ start: now, end: now + Math.max(1.5, durSec), text: subs.sanitize(text) });
      renderer.update(now);
    });
    if (!videoEl.selectText(index)) toast(t('Não foi possível ligar esta legenda.'));
  }

  function disableEmbeddedSubs() {
    if (videoEl.isAVPlay && currentSub.kind === 'avtext') videoEl.disableText();
    const id = mediaId();
    if (id && hasLuna() && currentSub.kind === 'embedded' && !currentSub.extracted) {
      luna('luna://com.webos.media', 'setSubtitleEnable', { mediaId: id, enable: false }).catch(() => {});
    }
  }

  let currentCues = null;
  function selectAddonSub(s, silent) {
    disableEmbeddedSubs();
    const selection = { kind: 'addon', id: s.url || s.id };
    currentSub = selection;
    renderer.clear();
    currentCues = null;
    syncedBefore = null;
    autoSyncedId = '';
    syncRequest++;
    renderer.setOffset(savedDelay());
    subs
      .load(s.url, server.subtitlesProxy(s.url))
      .then((cues) => {
        if (!alive || currentSub !== selection) return;
        if (!cues.length) throw new Error('Empty subtitle');
        // Identify the timing without retaining provider URLs or credentials.
        const signature = [cues.length, cues[0].start, cues[Math.floor(cues.length / 2)].start, cues[cues.length - 1].start];
        selection.delayKey = video.id + '|' + signature.join(',');
        const saved = store.get(SUB_DELAYS, {}) || {};
        if (saved[video.id] && !saved[selection.delayKey]) {
          saved[selection.delayKey] = saved[video.id];
          delete saved[video.id];
          store.set(SUB_DELAYS, saved);
        }
        renderer.setOffset(savedDelay());
        currentCues = cues;
        renderer.set(cues);
        // Automatic sync (like Nuvio): lined up with the film's own subtitle timing; applied only when sure.
        // A delay you set by hand for this film wins.
        if (settings.subAutoSync !== false && !savedDelay()) fileSync(true);
        if (!silent) toast(t('Legenda: {lang}', { lang: langName(s.lang) }));
      })
      .catch(() => {
        if (!alive || selection !== currentSub) return;
        currentSub = { kind: 'off' };
        toast(t('Não foi possível baixar a legenda.'));
      });
  }

  // Menus de faixas: lê as faixas embutidas só agora, quando o usuário pede.
  function withTracks(open) {
    if (embedded || !server.isAvailable()) return open();
    toast(t('Lendo as faixas do arquivo...'), 2500);
    loadEmbeddedTracks().then(() => alive && open());
  }

  function audioMenu() {
    if (videoEl.isAVPlay && videoEl.audioTrackList().length) return openAudioMenu();
    withTracks(openAudioMenu);
  }

  function audioName(i) {
    const av = videoEl.isAVPlay ? videoEl.audioTrackList() : [];
    const tr = av[i] || (embedded && embedded.audio[i]);
    return tr ? trackName(tr.language || tr.lang, tr.label, i) : '#' + (i + 1);
  }

  function openAudioMenu(showAll) {
    const native = videoEl.audioTracks;
    const av = videoEl.isAVPlay ? videoEl.audioTrackList() : [];
    let list = [];
    if (av.length) {
      list = av.map((tr, i) => {
        const info = embedded && embedded.audio[i];
        const rawL = (info && info.lang) || tr.language || '';
        const rawLb = [info && info.label, tr.label].filter(Boolean).join(' ');
        return {
          label: trackName(rawL, rawLb, i) + (i === 0 ? ' · ' + t('Original') : '') + (info && info.label ? ' · ' + info.label : tr.label ? ' · ' + tr.label : ''),
          sub: [(info && info.codec) || tr.codec, tr.channels || (info && info.channels) ? t('{n} canais', { n: tr.channels || info.channels }) : '', tr.sampleRate ? tr.sampleRate / 1000 + ' kHz' : ''].filter(Boolean).join(' · '),
          value: i,
          checked: tr.enabled,
          _lang: lang2(detectLang(rawL, rawLb)),
        };
      });
    } else if (native && native.length) {
      for (let i = 0; i < native.length; i++) {
        list.push({
          label: trackName(native[i].language, native[i].label, i) + (i === 0 ? ' · ' + t('Original') : '') + (native[i].label ? ' · ' + native[i].label : ''),
          value: i,
          checked: native[i].enabled,
          _lang: lang2(detectLang(native[i].language, native[i].label)),
        });
      }
    } else if (embedded && embedded.audio.length) {
      list = embedded.audio.map((tr, i) => ({
        label: trackName(tr.lang, tr.label, i) + (i === 0 ? ' · ' + t('Original') : '') + (tr.label ? ' · ' + tr.label : ''),
        sub: [tr.codec, tr.channels ? t('{n} canais', { n: tr.channels }) : ''].filter(Boolean).join(' · '),
        value: i,
        checked: currentAudio === null ? i === 0 : currentAudio === i,
        _lang: lang2(detectLang(tr.lang, tr.label)),
      }));
    }
    // Filter out unrelated extra dubs while always keeping track 0 (original audio), the active track,
    // and the user's preferred audio / anime / subtitle languages.
    const filterOn = store.settings().onlyMySubLangs !== false && !showAll && list.length > 2;
    let shown = list;
    if (filterOn) {
      const keep = [];
      preferredAudioLangs().concat(allowedSubCodes2()).forEach((c) => {
        const k = lang2(c);
        if (k && keep.indexOf(k) < 0) keep.push(k);
      });
      const filtered = list.filter((item) => item.value === 0 || item.checked || !item._lang || item._lang === 'und' || keep.indexOf(item._lang) >= 0);
      const hidden = list.length - filtered.length;
      if (hidden > 0) {
        shown = filtered.concat([{ label: '🌐 ' + t('Mostrar todas as faixas ({n})', { n: list.length }), value: '__all' }]);
      }
    }
    if (videoEl.isAVPlay) {
      shown = shown.concat([{ label: t('Amplificação PCM indisponível'), sub: t('O AVPlay controla o áudio nesta TV.'), value: '__pcm' }]);
    }
    menu(t('Áudio'), shown, {
      center: true,
      empty: server.isAvailable() || videoEl.isAVPlay ? t('Só uma faixa de áudio.') : t('Para listar as faixas, conecte o servidor do PC em Ajustes.'),
      onPick: (i) => {
        if (i === '__pcm') return toast(t('O AVPlay controla o áudio nesta TV.'));
        if (i === '__all') return openAudioMenu(true);
        selectEmbeddedAudio(i);
        const av2 = videoEl.isAVPlay ? videoEl.audioTrackList() : [];
        const tr = (embedded && embedded.audio[i]) || av2[i] || (native && native[i]);
        rememberTrack('audio', tr && (tr.lang || tr.language));
      },
    });
  }

  function subsMenu() {
    withTracks(() => openSubsMenu(false));
  }

  function openSubsMenu(showAll) {
    const opts2 = [{ label: t('Desligada'), value: { kind: 'off' }, checked: currentSub.kind === 'off' }];
    const allow = allowedSubCodes2();
    const filterOn = store.settings().onlyMySubLangs !== false && !showAll && allow.length > 0;
    let hiddenCount = 0;
    const langAllowed = (code, isCurrent) => {
      if (!filterOn || isCurrent) return true;
      const k = lang2(code);
      return !!k && allow.indexOf(k) >= 0;
    };
    // Samsung player: the file's own text tracks, drawn by the app (works without the PC server).
    const avText = videoEl.isAVPlay ? videoEl.textTrackList() : [];
    avText.forEach((tr, i) => {
      const info = embedded && embedded.subs.length === avText.length ? embedded.subs[i] : null;
      const codec = (info && info.codec) || tr.codec || '';
      if (/PGS|VOBSUB|DVD/i.test(codec)) return; // picture subtitles can't be drawn as text
      const rawLang = (info && info.lang) || tr.language || '';
      const rawLabel = (info && info.label) || tr.label || '';
      const detected = detectLang(rawLang, rawLabel);
      const isCur = currentSub.kind === 'avtext' && currentSub.index === i;
      if (!langAllowed(detected, isCur)) {
        hiddenCount++;
        return;
      }
      let title = '';
      if (detected && detected !== 'und') {
        const lName = langName(detected);
        title = lName + (rawLabel && !rawLabel.toLowerCase().includes(lName.toLowerCase()) ? ' · ' + rawLabel : '');
      } else if (rawLabel) {
        title = rawLabel;
      } else {
        title = t('Faixa {n}', { n: i + 1 });
      }
      opts2.push({
        label: title,
        sub: t('Embutida no arquivo') + (codec ? ' · ' + codec : ''),
        value: { kind: 'avtext', index: i },
        checked: isCur,
      });
    });
    if (!avText.length && embedded && embedded.subs.length) {
      embedded.subs.forEach((tr, i) => {
        if (/PGS|VOBSUB|DVD/i.test(tr.codec || '')) return;
        const detected = detectLang(tr.lang, tr.label);
        const isCur = currentSub.kind === 'embedded' && currentSub.index === i;
        if (!langAllowed(detected, isCur)) {
          hiddenCount++;
          return;
        }
        let title = '';
        if (detected && detected !== 'und') {
          const lName = langName(detected);
          title = lName + (tr.label && !tr.label.toLowerCase().includes(lName.toLowerCase()) ? ' · ' + tr.label : '');
        } else if (tr.label) {
          title = tr.label;
        } else {
          title = t('Faixa {n}', { n: i + 1 });
        }
        opts2.push({
          label: title,
          sub: t('Embutida no arquivo') + (tr.codec ? ' · ' + tr.codec : ''),
          value: { kind: 'embedded', index: i },
          checked: isCur,
        });
      });
    }
    const pref = preferredSubLangs();
    const groups = [];
    (addonSubs || []).forEach(s => {
      const active = currentSub.kind === 'addon' && currentSub.id === (s.url || s.id);
      if (!langAllowed(s.lang, active)) {
        hiddenCount++;
        return;
      }
      const lang = lang2(s.lang) || s.lang || 'und';
      let group = groups.find(g => g.lang === lang);
      if (!group) {
        const rank = pref.findIndex(p => lang2(p) === lang);
        group = { lang, rank: rank < 0 ? 99 : rank, items: [], active: false };
        groups.push(group);
      }
      const info = releaseInfo(s);
      const score = info.score >= 0 ? info.score + '%  ·  ' : '';
      group.active = group.active || active;
      group.items.push({
        label: score + info.source,
        sub: info.label || langName(s.lang),
        score: info.score, checked: active, value: s,
      });
    });
    groups.sort((a, b) => a.rank - b.rank || a.lang.localeCompare(b.lang));
    const tracks = opts2.splice(1);
    groups.forEach(group => {
      const title = langName(group.items[0].value.lang) + '  (' + group.items.length + ')';
      opts2.push({ label: title, checked: group.active, value: { kind: 'group', group, title } });
    });
    opts2.push(...tracks);
    if (hiddenCount > 0) {
      opts2.push({ label: '🌐 ' + t('Mostrar todos os idiomas (+{n})', { n: hiddenCount }), value: { kind: 'all' } });
    }
    if (currentSub.kind === 'addon' && currentCues) {
      opts2.push({ label: '🔄 ' + t('Sincronizar com o filme'), sub: autoSyncedId === currentSub.id ? t('Sincronizada automaticamente') : t('Usa o tempo da legenda que vem dentro do arquivo'), value: { kind: 'autosync' } });
      if (syncedBefore !== null) opts2.push({ label: '↩ ' + t('Desfazer sincronização'), sub: t('Volta ao atraso de antes'), value: { kind: 'undosync' } });
    }
    if ((currentSub.kind === 'addon' || currentSub.extracted) && renderer.active()) {
      opts2.unshift({ label: t('Sincronizar por frase') + '  ·  ' + delayLabel(renderer.offset()), sub: t('Ajustar sincronia'), value: { kind: 'delay' } });
    }
    opts2.splice(1, 0, { label: t('Estilo da legenda'), sub: t('Tamanho: {n}%', { n: store.settings().subtitleSize || 100 }), value: { kind: 'size' } });
    menu(t('Legendas'), opts2, {
      empty: addonSubs === null ? t('Carregando legendas...') : t('Nenhuma legenda.'),
      onPick: (v) => {
        if (v.kind === 'group') {
          const items = v.group.items.sort((a, b) => b.score - a.score);
          const pageSize = 40;
          function showPage(start) {
            const page = items.slice(start, start + pageSize);
            if (start > 0) page.unshift({ label: t('Página anterior'), value: 'prev' });
            if (start + pageSize < items.length) page.push({ label: t('Próximo'), value: 'next' });
            const files = menu(v.title, page, {
              center: true,
              onPick(s) {
                if (s === 'prev') return showPage(start - pageSize);
                if (s === 'next') return showPage(start + pageSize);
                autoDone.sub = true;
                rememberTrack('sub', s.lang);
                selectAddonSub(s);
              },
            });
            files.el.classList.add('subtitle-files');
            if (start && !page.some(item => item.checked)) nav.focus(files.el.querySelectorAll('.opt')[1]);
            else nav.focusFirst(files.el);
          }
          const selected = Math.max(0, items.findIndex(item => item.checked));
          showPage(Math.floor(selected / pageSize) * pageSize);
          return;
        }
        if (v.kind === 'all') return openSubsMenu(true);
        if (v.kind === 'off' || v.kind === 'embedded' || v.kind === 'avtext') autoDone.sub = true;
        if (v.kind === 'off') rememberTrack('sub', 'off');
        else if (v.kind === 'embedded') rememberTrack('sub', embedded.subs[v.index] && embedded.subs[v.index].lang);
        else if (v.kind === 'avtext') rememberTrack('sub', avText[v.index] && avText[v.index].language);
        if (v.kind === 'off') {
          disableEmbeddedSubs();
          renderer.clear();
          currentSub = { kind: 'off' };
        } else if (v.kind === 'embedded') selectEmbeddedSub(v.index);
        else if (v.kind === 'avtext') selectAvText(v.index);
        else if (v.kind === 'delay') {
          syncRequest++;
          timingMenu(videoEl, renderer, setSubDelay, togglePlay);
        } else if (v.kind === 'autosync') fileSync(false);
        else if (v.kind === 'undosync') undoSync();
        else if (v.kind === 'size') sizeMenu();
      },
    });
  }

  // ---- Automatic subtitle sync (like Nuvio) ----
  // The TV service reads the timing of every line of the film's own subtitle from the video file's
  // index (MKV), and the add-on subtitle is lined up with it: one shift for the whole film, and a
  // stretch when it was made for another frame rate. Nothing changes unless the match is clear.
  let syncedBefore = null;
  let autoSyncedId = '';
  let timeline = null; // { url, data } for this file
  const LANG3 = { en: 'eng', ar: 'ara', pt: 'por', es: 'spa', fr: 'fre', de: 'ger', it: 'ita', tr: 'tur', ru: 'rus', ja: 'jpn', ko: 'kor', zh: 'chi' };
  const sameLang = (a, b) => {
    const x = String(a || '').toLowerCase().split('-')[0];
    const y = String(b || '').toLowerCase().split('-')[0];
    return !!x && !!y && (x === y || LANG3[x] === y || LANG3[y] === x || (x === 'fre' && y === 'fra') || (x === 'ger' && y === 'deu'));
  };
  function fileTimeline() {
    const urls = [stream && stream.url, mediaUrl].filter((u, i, a) => /^https?:\/\//i.test(u || '') && a.indexOf(u) === i);
    if (!urls.length) return Promise.reject(new Error('no link'));
    if (timeline && urls.indexOf(timeline.url) >= 0) return Promise.resolve(timeline.data);
    const tryAt = (i) =>
      getJSON('http://127.0.0.1:8095/api/subtimeline?url=' + encodeURIComponent(urls[i]), { timeout: 45000, quiet: true }).then((r) => {
        if (r && r.tracks && r.tracks.length) {
          timeline = { url: urls[i], data: r };
          return r;
        }
        if (i + 1 < urls.length) return tryAt(i + 1);
        throw new Error((r && r.error) || 'no timeline');
      });
    return tryAt(0);
  }
  function undoSync() {
    if (syncedBefore === null) return toast(t('Nada para desfazer.'));
    if (currentCues) renderer.set(currentCues);
    const v = setSubDelay(syncedBefore);
    syncedBefore = null;
    autoSyncedId = '';
    toast(t('Atraso da legenda: {n}s', { n: (v > 0 ? '+' : '') + v.toFixed(2) }));
  }
  // quiet: started by the app when a subtitle is loaded (a message only when it worked).
  function fileSync(quiet) {
    if (currentSub.kind !== 'addon' || !currentCues || !currentCues.length) return quiet ? null : toast(t('Ligue uma legenda de addon primeiro.'));
    const request = ++syncRequest;
    const mine = currentSub.id;
    const cues = currentCues;
    const lang = ((addonSubs || []).find((x) => (x.url || x.id) === mine) || {}).lang;
    if (!quiet) toast(t('Sincronizando com o filme...'), 3000);
    fileTimeline()
      .then((tl) => {
        if (!alive || request !== syncRequest || currentSub.id !== mine) return;
        // The film's subtitle in the same language first (most alike), then the others.
        const tracks = tl.tracks.slice().sort((a, b) => (sameLang(b.lang, lang) ? 1 : 0) - (sameLang(a.lang, lang) ? 1 : 0) || (a.forced ? 1 : 0) - (b.forced ? 1 : 0));
        let best = null;
        tracks.slice(0, 4).forEach((tr) => {
          if (best) return;
          const r = align(tr.cues, cues);
          if (r && r.score > 0) best = r;
        });
        if (!best) return !quiet && toast(t('Não deu para sincronizar com segurança: a legenda não bate com a do filme. Tente outra legenda.'), 6000);
        syncedBefore = renderer.offset();
        renderer.set(rescale(cues, best.scale));
        // Applied, not saved: it is worked out again each time (a delay you set by hand is saved).
        renderer.setOffset(Math.round(best.offset * 100) / 100);
        autoSyncedId = mine;
        const v = renderer.offset();
        if (Math.abs(v) < 0.15 && best.scale === 1) return !quiet && toast(t('A legenda já está sincronizada com o filme.'), 4000);
        toast(t('Legenda sincronizada com o filme: {n}s', { n: (v > 0 ? '+' : '') + v.toFixed(2) }) + (best.scale !== 1 ? ' · ' + t('taxa de quadros corrigida') : ''), 4500);
      })
      .catch((e) => {
        if (quiet || !alive) return;
        const m = String((e && e.message) || '');
        toast(
          /Matroska|no index|index|no text subtitles|no subtitle/i.test(m)
            ? t('Este arquivo não traz legenda própria para comparar. Ajuste o atraso à mão.')
            : /no link/.test(m)
              ? t('A sincronização automática funciona com arquivos tocados por link.')
              : t('Não consegui ler o arquivo agora.'),
          6000
        );
      });
  }

  function sizeMenu() {
    styleMenu(next => {
      substyle.apply(subsEl, next);
      renderer.stripSDH(next.subtitleStripSDH);
      renderer.update(videoEl.currentTime);
      if (currentSub.kind === 'embedded') substyle.applyNative(mediaId(), next);
    });
  }

  function sourcesMenu() {
    const list = (opts.streams || []).map((s, i) => ({
      label: ((s.name || s.addon || '') + '').replace(/\n/g, ' '),
      sub: ((s.title || s.description || '') + '').replace(/\n/g, ' · '),
      value: i,
      checked: s === stream,
    }));
    menu(t('Fontes'), list, {
      onPick: (i) => {
        const s = opts.streams[i];
        if (!s || s === stream) return;
        if (server.needsServer(s) && !server.isAvailable()) return toast(t('Essa fonte precisa do servidor do PC.'));
        saveProgress();
        pendingStart = videoEl.currentTime * 1000;
        stream = s;
        triedTranscode = false;
        autoDone = { sub: false, audio: false };
        start();
      },
    });
  }

  // Próximo episódio: mantém o mesmo "bingeGroup" (mesma qualidade/fonte) quando possível.
  function playNext() {
    const nv = nextVideo();
    if (!nv) return;
    saveProgress();
    tracker.onStop(frac());
    const group = stream.behaviorHints && stream.behaviorHints.bingeGroup;
    showSpinner(true);
    message(t('Procurando o próximo episódio...'));
    addons.fetchStreams(meta.type, nv.id).then((list) => {
      if (!alive) return;
      const match = group ? list.find((s) => s.behaviorHints && s.behaviorHints.bingeGroup === group) : null;
      if (match && (!server.needsServer(match) || server.isAvailable())) {
        video = nv;
        stream = match;
        opts.streams = list;
        pendingStart = 0;
        triedTranscode = false;
        autoDone = { sub: false, audio: false };
        start();
      } else {
        router.pop();
        openDetails(meta.type, meta.id, { videoId: nv.id, autoStreams: true });
      }
    });
  }

  // ---------- Progresso ----------
  function saveProgress() {
    const d = videoEl.duration;
    if (!(d > 0) || !isFinite(d) || !videoEl.currentTime) return;
    const delta = watchedDelta;
    watchedDelta = 0;
    if (meta.id === 'dev' || isLive) return; // test / live TV: the library is not touched
    watched.record(video.id, videoEl.currentTime / d);
    tracker.onProgress(videoEl.currentTime / d);
    stremio.saveProgress(meta, video.id, videoEl.currentTime * 1000, d * 1000, delta);
  }

  // ---------- Teclas ----------
  function onKey(e) {
    const k = e.keyCode;
    const cur = nav.current();
    // Clean Lock Mode: allow silent play/pause & seek; unlock with 3 quick UP taps or Back.
    if (cleanLock) {
      if (k === KEY.BACK || k === KEY.ESC || k === KEY.BACKSPACE) {
        disableCleanLock();
        return true;
      }
      if (k === KEY.UP) {
        const now = Date.now();
        upTaps = upTaps.filter((t0) => now - t0 < 1800);
        upTaps.push(now);
        if (upTaps.length >= 3) disableCleanLock();
        return true;
      }
      if (k === KEY.LEFT || k === KEY.RW) {
        seekBy(-1);
        return true;
      }
      if (k === KEY.RIGHT || k === KEY.FF) {
        seekBy(1);
        return true;
      }
      if (k === KEY.ENTER || k === KEY.PLAYPAUSE) {
        togglePlay();
        return true;
      }
      if (k === KEY.PLAY) {
        resumePlay();
        return true;
      }
      if (k === KEY.PAUSE) {
        videoEl.pause();
        return true;
      }
      if (k === KEY.STOP) {
        close();
        return true;
      }
      if (k === KEY.CH_UP || k === KEY.YELLOW) {
        nudgeSubs(1);
        return true;
      }
      if (k === KEY.CH_DOWN || k === KEY.BLUE) {
        nudgeSubs(-1);
        return true;
      }
      return true;
    }
    const upNextOpen = upNextBox.classList.contains('show');
    if (upNextOpen && (k === KEY.BACK || k === KEY.ESC || k === KEY.BACKSPACE)) {
      upNextStop(true);
      return true;
    }
    if (upNextOpen && cur && upNextBox.contains(cur)) return false; // arrows/OK on the card
    if (postPlayOn) {
      if (k === KEY.BACK || k === KEY.ESC || k === KEY.BACKSPACE) {
        router.pop();
        return true;
      }
      return false; // the cards and Close button take the arrows/OK
    }
    if (k === KEY.CH_UP || k === KEY.YELLOW) {
      nudgeSubs(1);
      return true;
    }
    if (k === KEY.CH_DOWN || k === KEY.BLUE) {
      nudgeSubs(-1);
      return true;
    }
    switch (k) {
      case KEY.PLAY:
        resumePlay();
        showControls();
        return true;
      case KEY.PAUSE:
        videoEl.pause();
        return true;
      case KEY.PLAYPAUSE:
        togglePlay();
        return true;
      case KEY.STOP:
        close();
        return true;
      case KEY.FF:
        seekBy(1);
        return true;
      case KEY.RW:
        seekBy(-1);
        return true;
      case KEY.BACK:
      case KEY.ESC:
      case KEY.BACKSPACE:
        if (seekTarget !== null) cancelSeek();
        else if (undoSkipPos !== null && !controlsOn) hideUndoSkip();
        else if (activeSeg && !controlsOn) dismissSkip();
        else if (controlsOn && !videoEl.paused) hideControls();
        else close();
        return true;
    }
    if (!controlsOn && undoSkipPos !== null) {
      if (k === KEY.ENTER) {
        doUndoSkip();
        return true;
      }
      if (k === KEY.BACK || k === KEY.ESC || k === KEY.BACKSPACE) {
        hideUndoSkip();
        return true;
      }
    }
    if (!controlsOn && activeSeg) {
      if (k === KEY.ENTER) {
        doSkip();
        return true;
      }
    }
    // Skip button on screen: Up always lands on it (from the hidden controls, the seek bar or the
    // buttons), instead of having to walk right along the button row.
    if (activeSeg && k === KEY.UP && cur !== skipBtn) {
      showControls(skipBtn);
      nav.focus(skipBtn, { noScroll: true });
      return true;
    }
    if (!controlsOn) {
      if (k === KEY.LEFT) seekBy(-1);
      else if (k === KEY.RIGHT) seekBy(1);
      else if (k === KEY.ENTER) togglePlay();
      else if (k === KEY.DOWN) showControls(playBtn);
      else showControls(bar);
      return true;
    }
    scheduleHide();
    if (cur === bar) {
      if (k === KEY.LEFT) {
        seekBy(-1);
        return true;
      }
      if (k === KEY.RIGHT) {
        seekBy(1);
        return true;
      }
      if (k === KEY.UP) {
        hideControls();
        return true;
      }
    }
    return false;
  }

  function close() {
    saveProgress();
    router.pop();
  }

  return {
    el: el,
    onKey: onKey,
    onShow: () => {
      if (!ticker) {
        start();
        ticker = setInterval(() => {
          if (controlsOn) updateTimes();
          renderer.update(videoEl.currentTime);
          checkSkip();
          updateClock();
          if (!nativeOffDone && !(currentSub.kind === 'embedded' && !currentSub.extracted)) nativeSubsOff();
          if (currentSub.extracted) ensureSegments();
        }, 250);
        saveTimer = setInterval(() => {
          if (!videoEl.paused) saveProgress();
        }, SAVE_MS);
        watchTimer = setInterval(watchdog, 2000);
        if (!videoEl.isAVPlay && !isLive) frameTimer = setInterval(grabFrame, 2000);
        // Build de desenvolvimento: estado do buffer a cada 10s no log remoto.
        if (__KAI_DEVLOG__) statusTimer = setInterval(() => !videoEl.paused && diag('status'), 10000);
      }
      showControls(bar);
      if (!lockShown && watchtime.kidsLimitReached()) setTimeout(kidsLock, 300);
      if (pendingErr) {
        const f = pendingErr;
        pendingErr = null;
        setTimeout(f, 0);
      }
    },
    onBack: () => {
      close();
      return true;
    },
    destroy: () => {
      alive = false;
      pendingErr = null;
      stopCache();
      clearTimeout(undoSkipTimer);
      clearTimeout(unstickTimer);
      if (errMenu) errMenu.close();
      clearInterval(timeTimer);
      destroyPreview();
      // Rate after watching: a film watched to the end (once per film).
      try {
        const d = videoEl.duration;
        if (!opts.isSeries && !isLive && d > 0 && videoEl.currentTime / d >= 0.9) setTimeout(() => askRating(meta), 500);
      } catch (e) {
        /* ignore */
      }
      clearTimeout(sleepTimer);
      clearInterval(statsTimer);
      clearInterval(nowTimer);
      phone.onSeek(null);
      phone.nowPlaying(null);
      clearInterval(ticker);
      clearInterval(saveTimer);
      clearInterval(watchTimer);
      clearInterval(frameTimer);
      clearInterval(statusTimer);
      clearTimeout(hideTimer);
      clearTimeout(seekCommitTimer);
      disableEmbeddedSubs();
      tracker.stop();
      try {
        videoEl.pause();
        videoEl.removeAttribute('src');
        videoEl.load();
      } catch (e) {
        /* ignore */
      }
      if (videoEl.isAVPlay) {
        videoEl.destroy();
        document.documentElement.classList.remove('av-playing');
      }
    },
  };
}
