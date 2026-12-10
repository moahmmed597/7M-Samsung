// Detalhes: informações à esquerda; à direita, episódios (séries) ou fontes (streams).
import * as blocked from '../lib/blocked.js';
import { h, clear, loadVisibleImages } from '../lib/dom.js';
import * as nav from '../lib/nav.js';
import * as addons from '../api/addons.js';
import * as stremio from '../api/stremio.js';
import * as store from '../lib/store.js';
import * as server from '../api/server.js';
import * as hero from '../api/hero.js';
import { toast, spinnerLine, menu, fmtTime, timeHM, confirmDialog } from '../ui.js';
import * as router from '../router.js';
import { openPlayer } from './player.js';
import { PersonView } from './person.js';
import * as watched from '../lib/watched.js';
import { trailerIds, openTrailer } from './trailer.js';
import * as extras from '../api/extras.js';
import { smallThumb } from '../lib/img.js';
import { isAnime } from '../api/skip.js';
import { t, epLabel } from '../lib/i18n.js';
import { collectionMenu } from './collections.js';
import * as parental from '../api/parental.js';
import * as debrid from '../api/debrid.js';
import { streamBadgeSettings } from '../lib/badges.js';
import * as animeLink from '../lib/animeLink.js';
import { openMangaDetails } from './mangaDetails.js';
import { openComicsFor } from './comics.js';
import { openBookFor } from './books.js';
import * as links2 from '../lib/crossLinks.js';
import * as cv from '../api/comicvine.js';
import * as kids from '../lib/kids.js';
import * as filler from '../api/filler.js';
import * as tracker from '../api/tracker.js';
import * as watchlist from '../lib/watchlist.js';

export function openDetails(type, id, opts) {
  router.push(DetailsView(type, id, opts || {}));
}

// Quality of a source from its name/title: '4k', '1080', '720', '480' or '' when it doesn't say.
export function qualityOf(s) {
  const text = (s.name || '') + ' ' + (s.title || s.description || '') + ' ' + ((s.behaviorHints && s.behaviorHints.filename) || '');
  if (/2160p|4k|uhd/i.test(text)) return '4k';
  if (/1080p|fhd|full.?hd/i.test(text)) return '1080';
  if (/720p|hd/i.test(text)) return '720';
  if (/480p|576p|360p|sd/i.test(text)) return '480';
  return '';
}

// Arabic dubbed / Arabic audio sources (Settings → Player → Arabic dub first).
export function isArabicDub(s) {
  const txt = [s.name, s.title, s.description].filter(Boolean).join(' ');
  return /(^|[^a-z])(arabic|arab|ara)([^a-z]|$)|عربي|مدبلج/i.test(txt);
}

export function sortedVideos(meta) {
  return (meta.videos || [])
    .filter((v) => v && v.id)
    .slice()
    .sort((a, b) => {
      const sa = a.season === 0 ? 9999 : a.season || 0;
      const sb = b.season === 0 ? 9999 : b.season || 0;
      return sa - sb || (a.episode || 0) - (b.episode || 0);
    });
}

// Smart Choice waits at most this long for slower add-ons, and keeps this many runners-up
// for the player to fall back on if a source won't play.
const SMART_WAIT_MS = 10000;
const SMART_FALLBACKS = 4;

function parseRuntimeMinutes(val) {
  if (!val) return 0;
  if (typeof val === 'number') return val > 0 ? val : 0;
  const s = String(val).trim();
  let mins = 0;
  const hMatch = s.match(/(\d+)\s*h(?:our|ours|r)?/i);
  const mMatch = s.match(/(\d+)\s*m(?:in|inute|inutes)?/i);
  if (hMatch) mins += parseInt(hMatch[1], 10) * 60;
  if (mMatch) mins += parseInt(mMatch[1], 10);
  if (!mins) {
    const rawNum = parseInt(s, 10);
    if (!isNaN(rawNum) && rawNum > 0) mins = rawNum;
  }
  return mins;
}

function finishTimeStr(mins) {
  if (!mins || mins <= 0) return '';
  return timeHM(new Date(Date.now() + mins * 60000));
}

function DetailsView(type, id, opts) {
  const el = h('div.view');
  const bg = h('img.details-bg', { alt: '' });
  // Scrolls with the focus, so a last row of buttons never ends up below the screen.
  const info = h('div.details-info', { 'data-scroll-y': '', 'data-pad-y': '60' }, spinnerLine(t('Carregando...')));
  const panel = h('div.details-panel');
  el.appendChild(bg);
  el.appendChild(h('div.details-shade'));
  el.appendChild(info);
  el.appendChild(panel);

  let meta = null;
  let mode = 'none';
  let season = null;
  let streamsVideo = null;
  let alive = true;
  let comicHero = '';
  let watchBtn = null;
  let libBtn = null;
  let laterBtn = null;
  let tmdbInfo = null;
  let ui_collBtn = null;
  let fillerMap = {};

  const isSeries = () => meta && sortedVideos(meta).length > 0 && meta.type !== 'movie';

  function movieVideoId() {
    return (meta.behaviorHints && meta.behaviorHints.defaultVideoId) || meta.id;
  }

  function openMangaFromEpisode() {
    const v = isSeries() ? nextUpVideo() : null;
    const vids = sortedVideos(meta).filter((x) => x.season !== 0);
    const idx = v ? vids.findIndex((x) => x.id === v.id) : 0;
    const ep = v && /^kitsu:|^mal:|^anilist:/.test(meta.id) ? v.episode || idx + 1 : idx + 1;
    toast(t('Procurando o mangá...'));
    animeLink
      .anilistIdOf(meta.id)
      .then((al) => (al ? animeLink.episodeToChapter(al, ep) : null))
      .then((r) => {
        if (!r) return toast(t('Não achei o mangá deste anime.'));
        const mm = animeLink.mangaMeta(r.manga);
        mm.focusChapter = r.chapter;
        toast(r.approx ? t('Capítulo {n} (aproximado)', { n: r.chapter }) : t('Capítulo {n}', { n: r.chapter }));
        openMangaDetails(mm);
      })
      .catch(() => toast(t('Não achei o mangá deste anime.')));
  }

  function nextUpVideo() {
    const vids = sortedVideos(meta);
    const li = stremio.libraryItem(meta.id);
    if (li && li.state && li.state.video_id) {
      const i = vids.findIndex((v) => v.id === li.state.video_id);
      if (i >= 0) return vids[i];
    }
    return vids.filter((v) => v.season !== 0)[0] || vids[0];
  }

  function renderInfo() {
    clear(info);
    const logo = h('img.details-logo', { alt: '' });
    const title = h('div.details-title', { text: meta.name });
    title.style.display = 'none';
    logo.onerror = () => {
      logo.style.display = 'none';
      title.style.display = '';
    };
    logo.src = meta.logo || hero.logo(meta.id);
    const parts = [];
    if (meta.releaseInfo || meta.year) parts.push(meta.releaseInfo || meta.year);
    if (meta.runtime) {
      parts.push(meta.runtime);
      const mins = parseRuntimeMinutes(meta.runtime);
      if (mins > 0) parts.push(t('Termina às {time}', { time: finishTimeStr(mins) }));
    }
    if (isSeries()) {
      const seasons = uniqueSeasons().filter((s) => s !== 0);
      if (seasons.length) parts.push(t(seasons.length > 1 ? '{n} temporadas' : '{n} temporada', { n: seasons.length }));
      // Countdown to the next episode that has not come out yet.
      const now = Date.now();
      const next = sortedVideos(meta).filter((v) => v.season !== 0 && v.released && Date.parse(v.released) > now)[0];
      if (next) {
        const days = Math.ceil((Date.parse(next.released) - now) / 86400000);
        const when = days <= 1 ? t('amanhã') : t('em {n} dias', { n: days });
        parts.push(t('Próximo episódio {ep} {when} ({date})', { ep: epLabel(next.season, next.episode), when: when, date: formatDate(next.released) }));
      }
    }
    const metaLine = h('div.details-meta', { text: parts.join('  ·  ') });
    const ratingsEl = h('div.ratings');
    renderRatings(ratingsEl, meta.imdbRating ? [{ cls: 'imdb', label: 'IMDb', value: String(meta.imdbRating) }] : []);
    const genres = h(
      'div.details-genres',
      null,
      (meta.genres || meta.genre || []).slice(0, 5).map((g) => h('span', { text: g }))
    );
    const desc = h('div.details-desc', { text: meta.description || '' });
    const provEl = h('div.providers');
    provEl.style.display = 'none';
    const cast = (meta.cast || []).slice(0, 5);
    const director = (meta.director || []).slice(0, 2);
    // Texto vindo do addon entra como texto, nunca como HTML (um addon malicioso não injeta código).
    const castLine = h('div.details-cast', null, [
      director.length ? h('b', { text: t('Direção: ') }) : null,
      director.length ? director.join(', ') + '   ' : null,
      cast.length ? h('b', { text: t('Elenco: ') }) : null,
      cast.length ? cast.join(', ') : null,
    ]);

    watchBtn = h('div.btn.primary', { focusable: true, 'data-autofocus': '', onSelect: () => onWatch(smartOn()) });
    libBtn = h('div.btn', { focusable: true, onSelect: toggleLibrary });
    laterBtn = h('div.btn', { focusable: true, onSelect: toggleWatchLater });
    // With Smart Choice on, Watch plays straight away; this opens the full source list instead.
    const sourcesBtn = smartOn() ? h('div.btn', { focusable: true, onSelect: () => onWatch(false) }, [h('span.ico', { text: '☰' }), t('Fontes')]) : null;
    const trailers = trailerIds(meta);
    const trailerBtn = trailers.length
      ? h('div.btn', { focusable: true, onSelect: () => openTrailer(trailers, meta.name) }, [h('span.ico', { text: '🎬' }), t('Trailer')])
      : null;
    // Episodes: jump straight to a season and episode (long anime) instead of scrolling the list.
    const epPickBtn = isSeries() ? h('div.btn', { focusable: true, onSelect: pickEpisode }, [h('span.ico', { text: '#' }), t('Episódios')]) : null;
    // Collection: built-in franchises right away; a TMDB collection appears once TMDB answers.
    // Collection: built-in franchises, a TMDB collection, and the user's own collections.
    const collBtn = h('div.btn', { focusable: true, onSelect: () => collectionMenu(meta, tmdbInfo && tmdbInfo.collection) }, [h('span.ico', { text: '🎞' }), t('Coleção')]);
    ui_collBtn = collBtn;
    updateButtons();
    info.appendChild(logo);
    info.appendChild(title);
    info.appendChild(metaLine);
    info.appendChild(ratingsEl);
    info.appendChild(genres);
    // Parental guide (Settings → Integrations), off by default.
    if (store.settings().parentalGuide) {
      const guideEl = h('div.details-guide');
      guideEl.style.display = 'none';
      info.appendChild(guideEl);
      parental.guide(meta.imdb_id || meta.id).then((list) => {
        if (!list.length) return;
        const LV = { mild: t('Leve'), moderate: t('Moderado'), severe: t('Forte') };
        list.forEach((g) => guideEl.appendChild(h('span', { cls: 'lv-' + g.level }, [h('b', { text: t(g.label) }), ' ' + (LV[g.level] || g.level)])));
        guideEl.style.display = '';
      });
    }
    info.appendChild(provEl);
    info.appendChild(desc);
    info.appendChild(castLine);
    const mangaBtn = isAnime(meta) ? h('div.btn', { focusable: true, onSelect: openMangaFromEpisode }, [h('span.ico', { text: '📖' }), t('Ler o mangá')]) : null;
    const comicBtn = h('div.btn', { focusable: true, onSelect: () => openComicsFor(comicHero) }, [h('span.ico', { text: '🦸' }), t('Ler os quadrinhos')]);
    comicBtn.style.display = 'none';
    let bookTitle = '';
    const bookBtn = h('div.btn', { focusable: true, onSelect: () => openBookFor(bookTitle) }, [h('span.ico', { text: '📕' }), t('Ler o livro')]);
    bookBtn.style.display = 'none';
    let linked = [];
    const linkBtn = h('div.btn', { focusable: true, onSelect: () => (linked.length === 1 ? linked[0].open() : links2.linkedMenu(linked)) }, [h('span.ico', { text: '🔗' }), h('span')]);
    linkBtn.style.display = 'none';
    const showLinked = (l) => {
      if (!alive || !l || !l.length) return;
      linked = l;
      linkBtn.lastChild.textContent = t('Ligado ({n})', { n: l.length });
      linkBtn.style.display = '';
    };
    // Hide this title for good (off unless Settings → Kids mode → "Hide button" is on).
    const hideBtn = store.settings().hideButton !== true ? null : h('div.btn', {
      focusable: true,
      onSelect: () =>
        confirmDialog(t('Esconder {name} de todas as listas?', { name: meta.name || '' }), t('Esconder'), () => {
          blocked.block(meta);
          router.dropTab('home');
          toast(t('Escondido. Dá para mostrar de novo em Ajustes → Modo infantil.'), 5000);
          router.pop();
        }),
    }, [h('span.ico', { text: '🚫' }), t('Esconder')]);
    info.appendChild(h('div.details-buttons', { 'data-group': '' }, [watchBtn, sourcesBtn, epPickBtn, trailerBtn, mangaBtn, comicBtn, bookBtn, linkBtn, collBtn, laterBtn, libBtn, hideBtn]));
    // Everything of the same story: for an anime its AniList relations (manga, light novel, live action);
    // for a live-action film / show based on a manga, that manga and its anime.
    if (isAnime(meta))
      animeLink
        .anilistIdOf(meta.id)
        .then((al) => (al ? links2.forAnime(al, meta.name) : []))
        .then(showLinked)
        .catch(() => {});
    else if (extras.hasTmdb())
      extras
        .mangaOf(meta.imdb_id || (/^tt\d+/.exec(meta.id) || [])[0])
        .then((title) => (title ? links2.findAniList(title, 'MANGA') : null))
        .then((n) => (n ? links2.fromAniList(n.id).then((l) => [links2.alItem(n)].concat(l)) : []))
        .then(showLinked)
        .catch(() => {});
    // Based on a book (TMDB keyword)? Offer the book in the Books tab.
    if (extras.hasTmdb() && !isAnime(meta))
      extras
        .bookOf(meta.imdb_id || (/^tt\d+/.exec(meta.id) || [])[0])
        .then((b) => {
          if (!alive || !b) return;
          bookTitle = b;
          bookBtn.style.display = '';
        })
        .catch(() => {});
    // Based on a comic (TMDB keyword)? Offer the comics of the same hero.
    if (cv.hasKey() && !isAnime(meta))
      extras
        .comicHero(meta.imdb_id || (/^tt\d+/.exec(meta.id) || [])[0])
        .then((hero) => {
          if (!alive || !hero) return;
          comicHero = hero;
          comicBtn.style.display = '';
        })
        .catch(() => {});
    loadExtras({ logo: logo, title: title, desc: desc, castLine: castLine, ratingsEl: ratingsEl, provEl: provEl });
  }

  function renderRatings(el, list) {
    clear(el);
    list.forEach((r) => el.appendChild(h('span.rating', { cls: r.cls }, [h('b', { text: r.label }), r.value])));
    el.style.display = list.length ? '' : 'none';
  }

  // Notas extras e dados em PT-BR (TMDB/MDBList opcionais, AniList sem chave).
  function loadExtras(ui) {
    extras
      .ratings(meta, isAnime(meta))
      .then((list) => alive && renderRatings(ui.ratingsEl, list))
      .catch(() => {});
    // Award laurels (idea from Harbor): Oscars, Emmys, wins and nominations.
    extras.awards(meta.imdb_id || (/^tt\d+/.exec(meta.id) || [])[0]).then((a) => {
      if (!alive || !a || !ui.ratingsEl.parentNode) return;
      const big = /Won (\d+) (Oscars?|Primetime Emmys?|Golden Globes?|BAFTA Film Awards?)/i.exec(a);
      const tot = /(\d+) wins?/i.exec(a);
      const nom = /(\d+) nominations?/i.exec(a);
      const chip = h('div.awards', null, [
        h('span.laurel', { text: '🏆' }),
        big ? h('b', { text: t('{n} × {award}', { n: big[1], award: big[2].replace(/s$/, '') }) }) : null,
        h('span', { text: [tot ? t('{n} prêmios', { n: tot[1] }) : '', nom ? t('{n} indicações', { n: nom[1] }) : ''].filter(Boolean).join(' · ') || a }),
      ]);
      ui.ratingsEl.parentNode.insertBefore(chip, ui.ratingsEl.nextSibling);
    });
    if (!extras.hasTmdb()) return;
    extras
      .localized(meta)
      .then((loc) => {
        if (!alive || !loc) return;
        tmdbInfo = loc;
        if (loc.collection && ui_collBtn) ui_collBtn.style.display = '';
        if (loc.overview) ui.desc.textContent = loc.overview;
        // Where to watch (idea from Harbor): the services that carry it in your region.
        if (loc.providers && loc.providers.length && ui.provEl) {
          clear(ui.provEl);
          ui.provEl.appendChild(h('span.prov-label', { text: t('Disponível em') }));
          loc.providers.forEach((p) =>
            ui.provEl.appendChild(
              h('span.prov', null, [p.logo ? h('img', { src: p.logo, alt: '' }) : null, h('span', { text: p.name + (p.kind === 'rent' ? ' · ' + t('aluguel') : p.kind === 'buy' ? ' · ' + t('compra') : p.kind === 'free' || p.kind === 'ads' ? ' · ' + t('grátis') : '') })])
            )
          );
          ui.provEl.style.display = '';
        }
        if (loc.title) ui.title.textContent = loc.title;
        if (loc.logo) {
          ui.logo.style.display = '';
          ui.title.style.display = 'none';
          ui.logo.src = loc.logo;
        }
        if (loc.cast.length) {
          // Each cast member opens their profile (photo, biography, films and series).
          const row = h(
            'div.cast-row',
            { 'data-group': '' },
            loc.cast.slice(0, 7).map((c) =>
              h('div.cast', { focusable: true, onSelect: () => router.push(PersonView(c.id, c.name)) }, [
                h('div.ph', null, c.photo ? h('img', { src: c.photo, alt: '' }) : null),
                h('div.nm', { text: c.name }),
                h('div.ch', { text: c.character }),
              ])
            )
          );
          ui.castLine.parentNode.replaceChild(row, ui.castLine);
        }
        if (mode === 'episodes') localizeEpisodes();
      })
      .catch(() => {});
  }

  // Troca títulos/sinopses dos episódios visíveis pelos do TMDB em PT-BR.
  function localizeEpisodes() {
    if (!tmdbInfo || tmdbInfo.tmdbType !== 'tv' || season === null) return;
    const forSeason = season;
    extras
      .seasonPt(tmdbInfo.tmdbId, season)
      .then((map) => {
        if (!alive || mode !== 'episodes' || forSeason !== season) return;
        Array.prototype.forEach.call(panel.querySelectorAll('.episode'), (row) => {
          const ep = map[row.__episode];
          if (!ep) return;
          if (ep.name) row.querySelector('.ep-title').textContent = row.__episode + '. ' + ep.name;
          if (ep.overview) row.querySelector('.ep-desc').textContent = ep.overview;
        });
      })
      .catch(() => {});
  }

  function updateButtons() {
    const li = stremio.libraryItem(meta.id);
    let label = t('Assistir');
    if (li && li.state && li.state.timeOffset > 0) {
      const ep = isSeries() ? sortedVideos(meta).find((v) => v.id === li.state.video_id) : null;
      label = t('Continuar') + (ep ? ' ' + epLabel(ep.season, ep.episode) : '');
    }
    watchBtn.innerHTML = '<span class="ico">▶</span>' + label;
    libBtn.innerHTML = stremio.isInLibrary(meta.id) ? '<span class="ico">✓</span>' + t('Na biblioteca') : '<span class="ico">＋</span>' + t('Biblioteca');
    if (laterBtn) laterBtn.innerHTML = watchlist.has(meta.id) ? '<span class="ico">🔖</span>' + t('Na lista Ver depois') : '<span class="ico">🔖</span>' + t('Ver depois');
  }

  function toggleWatchLater() {
    const added = watchlist.toggle(meta);
    updateButtons();
    toast(added ? t('Salvo em Ver depois') : t('Removido de Ver depois'));
  }

  function smartOn() {
    return store.settings().smartChoice !== false;
  }

  function onWatch(smart) {
    if (isSeries()) {
      const v = nextUpVideo();
      if (v) showStreams(v, true, smart);
    } else {
      showStreams({ id: movieVideoId(), title: meta.name }, true, smart);
    }
  }

  function toggleLibrary() {
    const inLib = stremio.isInLibrary(meta.id);
    stremio.setInLibrary(meta, !inLib).then(() => {
      updateButtons();
      toast(inLib ? t('Removido da biblioteca') : t('Adicionado à biblioteca'));
    });
  }

  function fillerTag(v) {
    const f = fillerMap[v.id];
    return f === 'filler' ? ' · ' + t('Filler') : f === 'mixed' ? ' · ' + t('Misto') : '';
  }

  // Season menu, then an episode menu (current one checked); opens the sources of the picked episode.
  function pickEpisode() {
    const seasons = uniqueSeasons();
    const nu = nextUpVideo();
    const openSeason = (s) => {
      const vids = sortedVideos(meta).filter((v) => (v.season || 0) === s && !(filler.hideFillers() && fillerMap[v.id] === 'filler'));
      menu(
        s === 0 ? t('Especiais') : t('Temporada {n}', { n: s }),
        vids.map((v) => ({
          label: (v.episode ? v.episode + '. ' : '') + (v.name || v.title || t('Episódio')) + fillerTag(v) + (watched.isWatched(v.id) ? '  ✓' : ''),
          value: v.id,
          checked: !!(nu && nu.id === v.id),
        })),
        {
          onPick: (id) => {
            const v = vids.find((x) => x.id === id);
            if (!v) return;
            season = v.season || 0;
            showStreams(v, true);
          },
        }
      );
    };
    if (seasons.length === 1) return openSeason(seasons[0]);
    const cur = nu ? nu.season || 0 : seasons[0];
    menu(
      t('Escolha a temporada'),
      seasons.map((s) => ({ label: s === 0 ? t('Especiais') : t('Temporada {n}', { n: s }), value: s, checked: s === cur })),
      { onPick: (s) => openSeason(s) }
    );
  }

  // Filler / mixed badges on the episode rows (and hides pure filler when the setting is on).
  function applyFiller(list) {
    Array.prototype.forEach.call(list.querySelectorAll('.episode'), (row) => {
      const f = row.__vid && fillerMap[row.__vid.id];
      if (!f || row.__fillerDone) return;
      row.__fillerDone = true;
      if (f === 'filler' && filler.hideFillers()) {
        row.parentNode.removeChild(row);
        return;
      }
      const title = row.querySelector('.ep-title');
      if (title) title.insertBefore(h('span.ep-badge', { cls: f, text: f === 'filler' ? t('Filler') : t('Misto') }), title.firstChild);
    });
  }

  function uniqueSeasons() {
    const out = [];
    sortedVideos(meta).forEach((v) => {
      const s = v.season || 0;
      if (out.indexOf(s) < 0) out.push(s);
    });
    return out;
  }

  // ---------- Episódios ----------
  function showEpisodes(focusVideoId) {
    mode = 'episodes';
    clear(panel);
    const seasons = uniqueSeasons();
    if (season === null) {
      const nu = nextUpVideo();
      season = nu ? nu.season || 0 : seasons[0];
    }
    panel.appendChild(h('div.panel-head', null, h('h2', { text: t('Episódios') })));
    const chips = h(
      'div.seasons',
      { 'data-scroll-x': '', 'data-group': '', 'data-pad': '60' },
      seasons.map((s) =>
        h('div.chip', {
          focusable: true,
          cls: s === season ? 'active' : '',
          text: s === 0 ? t('Especiais') : t('Temporada {n}', { n: s }),
          onSelect: () => {
            season = s;
            showEpisodes();
            const first = panel.querySelector('.episode');
            if (first) nav.focus(first);
          },
        })
      )
    );
    // Whole season watched / not watched in one press (also sent to Trakt/Simkl when linked).
    const seasonVids = sortedVideos(meta).filter((v) => (v.season || 0) === season);
    const allDone = seasonVids.length > 0 && seasonVids.every((v) => watched.isWatched(v.id));
    chips.appendChild(
      h('div.chip.season-mark', {
        focusable: true,
        text: allDone ? '↺ ' + t('Desmarcar a temporada') : '✓ ' + t('Assisti à temporada inteira'),
        onSelect: () => {
          const label = season === 0 ? t('Especiais') : t('Temporada {n}', { n: season });
          if (allDone) {
            watched.unmarkMany(seasonVids.map((v) => v.id));
            toast(t('{s}: marcada como não assistida', { s: label }));
          } else {
            watched.markWatchedMany(seasonVids.map((v) => v.id));
            tracker.markSeasonWatched(meta, seasonVids);
            toast(t('{s}: marcada como assistida', { s: label }));
          }
          showEpisodes();
          const m = panel.querySelector('.season-mark');
          if (m) nav.focus(m);
        },
      })
    );
    panel.appendChild(chips);
    const list = h('div.list', { 'data-scroll-y': '', 'data-pad-y': '120', 'data-group': '', 'data-vertical': '' });
    list.style.top = '190px';
    const li = stremio.libraryItem(meta.id);
    let focusEl = null;
    sortedVideos(meta)
      .filter((v) => (v.season || 0) === season)
      .forEach((v) => {
        const thumb = h('div.thumb');
        if (v.thumbnail) {
          const im = h('img', { alt: '' });
          im.setAttribute('data-lazy', smallThumb(v.thumbnail));
          im.onerror = () => (im.style.display = 'none');
          thumb.appendChild(im);
        }
        let sub = t('Episódio {n}', { n: v.episode || '?' });
        if (v.released) sub += ' · ' + formatDate(v.released);
        const epMins = parseRuntimeMinutes(v.runtime || meta.runtime);
        if (epMins > 0) sub += ' · ' + t('Termina às {time}', { time: finishTimeStr(epMins) });
        const inProgress = li && li.state && li.state.video_id === v.id && li.state.timeOffset > 0;
        if (inProgress) sub += ' · ' + t('parou em {time}', { time: fmtTime(li.state.timeOffset / 1000) });
        // Watched markers: a check on finished episodes, a bar on half-watched ones.
        const done = watched.isWatched(v.id);
        const part = done ? 0 : watched.progress(v.id) || (inProgress && li.state.duration ? li.state.timeOffset / li.state.duration : 0);
        if (done) thumb.appendChild(h('div.ep-watched'));
        else if (part > 0) thumb.appendChild(h('div.progress', null, h('i', { style: { width: Math.round(part * 100) + '%' } })));
        // No spoilers: the picture and summary of an episode you haven't watched are blurred (Settings → Appearance).
        const spoiler = !done && !inProgress && !(part > 0) && store.settings().spoilerBlur !== false;
        const row = h('div.episode', { focusable: true, cls: (done ? 'watched' : '') + (spoiler ? ' spoiler' : ''), onSelect: () => showStreams(v, true) }, [
          thumb,
          h('div.ep-info', null, [
            h('div.ep-title', { text: (v.episode ? v.episode + '. ' : '') + (v.name || v.title || t('Episódio')) }),
            h('div.ep-sub', { text: sub }),
            h('div.ep-desc', { text: v.overview || v.description || '' }),
          ]),
        ]);
        row.__episode = v.episode;
        row.__vid = v;
        if (v.id === focusVideoId || (!focusVideoId && inProgress)) focusEl = row;
        list.appendChild(row);
      });
    panel.appendChild(list);
    // Ao entrar na lista, cai no episódio em andamento (ou no primeiro), não no mais próximo.
    list.__last = focusEl || list.firstChild;
    localizeEpisodes();
    applyFiller(list);
    loadVisibleImages(panel, 300);
    if (focusEl && focusVideoId) setTimeout(() => nav.focus(focusEl), 0);
  }

  // ---------- Fontes (como no Kai do PC: filtro por addon, debrid primeiro) ----------
  function addonRank(a) {
    const n = (a.manifest.name || '') + ' ' + a.transportUrl;
    if (/realdebrid|alldebrid|premiumize|debridlink|torbox|easydebrid|offcloud|\bRD\b/i.test(n)) return 0;
    if (/torrentio/i.test(n)) return 1;
    return 2;
  }

  function runtimeMinutes() {
    const r = String(meta.runtime || '');
    const hMatch = r.match(/(\d+)\s*h/i);
    const mMatch = r.match(/(\d+)\s*min/i);
    const mins = (hMatch ? parseInt(hMatch[1], 10) * 60 : 0) + (mMatch ? parseInt(mMatch[1], 10) : 0);
    return mins || (isSeries() ? 45 : 110);
  }

  // Estimativa da taxa do arquivo (tamanho ÷ duração): avisa o que pesa no Wi-Fi da TV (~34 Mbps medidos).
  // Look-alike dots (U+2024 one dot leader, U+FF0E...) become real dots: the TV font has no glyph for them.
  const dots = (x) => String(x || '').replace(/[\u2024\u2027\uFE52\uFF0E\u2E31]/g, '.');
  // ---- Size and packs ----
  // Some add-on chains lose the decimal point ("48.71 GB" shows as "4871 GB") or use Arabic digits and
  // separators. Read both, and repair a single film or episode that claims more than 1000 GB.
  const PACK_RE = /(collection|cole[cç][aã]o|complete\s*(series|saga|collection|pack)|\bsaga\b|anthology|trilogy|quadrilogy|filmography|\b(19|20)\d{2}\s*[-–]\s*(19|20)\d{2}\b|\bMCU\b|all\s+seasons)/i;
  function sizeInfo(text) {
    const norm = String(text || '')
      .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632))
      .replace(/٫/g, '.')
      .replace(/٬/g, '');
    const m = norm.match(/(\d+(?:[.,]\d{1,3})?)\s*(TB|GB|MB)\b/i);
    if (!m) return null;
    const v = parseFloat(m[1].replace(',', '.'));
    const unit = m[2].toUpperCase();
    return { raw: m[0], v: v, unit: unit, hasSep: /[.,]/.test(m[1]), gb: unit === 'TB' ? v * 1024 : unit === 'GB' ? v : v / 1024 };
  }
  function formatSize(gb) {
    if (!(gb > 0)) return '';
    if (gb < 1) return Math.round(gb * 1024) + ' MB';
    if (gb >= 10) return Math.round(gb) + ' GB';
    const r = Math.round(gb * 10) / 10;
    return (r % 1 === 0 ? String(Math.round(r)) : r.toFixed(1)) + ' GB';
  }
  function streamText(s) {
    return dots((s.name || '') + ' ' + (s.title || s.description || '') + ' ' + ((s.behaviorHints && s.behaviorHints.filename) || ''));
  }
  // { gb, fixed, shown } for a stream: repairs lost decimal points (e.g. "801 GB" -> 8.01 GB,
  // "4871 GB" -> 48.71 GB) and formats sizes cleanly for TV readability ("8 GB", "4.5 GB", "49 GB").
  function streamSize(s) {
    const text = streamText(s);
    const si = sizeInfo(text);
    if (!si) return null;
    if (si.unit === 'GB' && !si.hasSep && si.v >= 150 && si.v < 10000 && !PACK_RE.test(text)) {
      const gb = si.v / 100;
      return { gb: gb, fixed: true, raw: si.raw, shown: formatSize(gb) };
    }
    return { gb: si.gb, fixed: false, raw: si.raw, shown: formatSize(si.gb) };
  }
  function isPack(s) {
    const sz = streamSize(s);
    return PACK_RE.test(streamText(s)) || !!(sz && sz.gb > 150);
  }

  // Settings → Stream badges turns each kind on or off (hide). Warnings (Dolby Vision, REMUX, very
  // high bitrate) still steer Smart Choice when hidden.
  function streamBadges(s) {
    const text = (s.name || '') + ' ' + (s.title || s.description || '') + ' ' + ((s.behaviorHints && s.behaviorHints.filename) || '');
    const on = streamBadgeSettings();
    const out = [];
    const add = (kind, b) => out.push(Object.assign({ kind: kind, hide: on[kind] === false }, b));
    if (/2160p|\b4k\b|uhd/i.test(text)) add('quality', { t: '4K' });
    else if (/1080p/i.test(text)) add('quality', { t: '1080p' });
    else if (/720p/i.test(text)) add('quality', { t: '720p' });
    if (/dolby.?vision|\bdovi\b|\bdv\b/i.test(text)) add('hdr', { t: 'Dolby Vision', warn: true });
    else if (/hdr/i.test(text)) add('hdr', { t: 'HDR' });
    if (/remux/i.test(text)) add('remux', { t: 'REMUX', warn: true });
    if (/\b(hevc|x265|h\.?265)\b/i.test(text)) add('codec', { t: 'HEVC' });
    else if (/\bav1\b/i.test(text)) add('codec', { t: 'AV1' });
    if (/atmos/i.test(text)) add('audio', { t: 'Atmos' });
    else if (/truehd/i.test(text)) add('audio', { t: 'TrueHD' });
    else if (/\bdts/i.test(text)) add('audio', { t: 'DTS' });
    if (/\b7[ .]1\b/.test(text)) add('audio', { t: '7.1' });
    else if (/\b5[ .]1\b/.test(text)) add('audio', { t: '5.1' });
    if (/arabic|\bara\b|عربي/i.test(text)) add('lang', { t: t('Árabe') });
    else if (/\bmulti\b/i.test(text)) add('lang', { t: 'Multi' });
    const sz = streamSize(s);
    if (sz) {
      const mb = sz.gb * 1024;
      add('size', { t: sz.shown });
      const mbps = Math.round((mb * 8) / (runtimeMinutes() * 60));
      const measured = +store.settings().lastSpeedMbps || 0;
      const limit = measured > 0 ? Math.max(10, Math.round(measured * 0.85)) : 30;
      if (mbps > 0) add('bitrate', { t: '~' + mbps + ' Mbps', warn: mbps > limit });
    }
    return out;
  }

  function showStreams(video, focusFirst, smart) {
    mode = 'streams';
    streamsVideo = video;
    clear(panel);
    const head = isSeries() ? epLabel(video.season, video.episode) + ' · ' + (video.name || video.title || '') : t('Fontes');
    const filterBtn = h('div.btn.small', { focusable: true, text: t('Todos ▾'), onSelect: () => filterMenu() });
    // Quality filter next to it (remembered): Recommended for your connection, 4K, 1080p, 720p, 480p or all.
    const qualBtn = h('div.btn.small.qual-btn', { focusable: true, text: '', onSelect: () => qualityMenu() });
    const sortBtn = h('div.btn.small.qual-btn', { focusable: true, text: '', onSelect: () => sortMenu() });
    panel.appendChild(h('div.panel-head', { 'data-group': '' }, [h('h2', { text: head }), sortBtn, qualBtn, filterBtn]));
    const sub = h('div.panel-sub');
    const barFill = h('i');
    panel.appendChild(sub);
    panel.appendChild(h('div.load-bar', null, barFill));
    const list = h('div.list', { 'data-scroll-y': '', 'data-pad-y': '120', 'data-group': '', 'data-vertical': '' });
    list.style.top = '178px';
    panel.appendChild(list);
    const srcs = addons
      .withResource('stream', meta.type, video.id)
      .map((a, i) => ({ a: a, i: i }))
      .sort((x, y) => addonRank(x.a) - addonRank(y.a) || x.i - y.i)
      .map((x) => x.a);
    if (!srcs.length) {
      list.appendChild(h('div.loading-line', { text: t('Nenhum addon de streams instalado (ex.: Torrentio). Instale pela sua conta Stremio.') }));
      return;
    }
    // Um grupo por addon, já na ordem de prioridade; os streams entram no grupo certo ao chegar.
    const groups = srcs.map((a) => {
      const el = h('div.stream-group');
      list.appendChild(el);
      return { addon: a, el: el, count: 0, done: false };
    });
    const loadingLine = spinnerLine(t('Buscando fontes nos addons...'));
    list.appendChild(loadingLine);
    let filter = 'all';
    let qual = store.settings().sourceQuality || 'all';
    let sortBy = store.settings().sourceSort || 'default';
    let pendingCount = srcs.length;
    const all = [];
    let autoFocused = null;
    let serverOk = server.isAvailable();
    // Smart Choice: picks a source once the debrid add-ons answer (or after SMART_WAIT_MS),
    // unless the user moves the focus first.
    let smartActive = !!smart;
    const smartTimer = smartActive ? setTimeout(() => decideSmart(true), SMART_WAIT_MS) : null;

    function stopSmart() {
      smartActive = false;
      clearTimeout(smartTimer);
    }

    // Candidates in list order (add-on priority, then each add-on's own order), with the ones
    // that play best on the TV first: direct links before torrents, then Dolby Vision, REMUX and
    // very high bitrates (the badges marked as warnings) last, and 4K/HDR after 1080p (over Wi-Fi
    // the 2017 TVs break up on them).
    const preferArabic = store.settings().preferArabicDub === true;
    function smartCandidates() {
      const out = [];
      groups.forEach((g, gi) => {
        (g.streams || []).forEach((s, si) => {
          if (!server.isPlayableType(s)) return;
          const needs = server.needsServer(s);
          if (needs && !serverOk) return;
          const badges = streamBadges(s);
          const warn = badges.some((b) => b.warn);
          const heavy = badges.some((b) => b.t === '4K' || b.t === 'HDR');
          out.push({ s: s, key: [qual === 'all' || qualityOf(s) === qual ? 0 : 1, preferArabic && isArabicDub(s) ? 0 : 1, isPack(s) ? 1 : 0, needs ? 1 : 0, warn ? 1 : 0, heavy ? 1 : 0, gi, si] });
        });
      });
      out.sort((x, y) => {
        for (let i = 0; i < 8; i++) if (x.key[i] !== y.key[i]) return x.key[i] - y.key[i];
        return 0;
      });
      return out.map((c) => c.s);
    }

    function decideSmart(timedOut) {
      if (!smartActive || !alive || streamsVideo !== video) return;
      if (focusFirst && autoFocused && nav.current() !== autoFocused) return stopSmart(); // user took over
      const list = smartCandidates();
      const debridPending = groups.some((g) => addonRank(g.addon) === 0 && !g.done);
      const best = list[0];
      const clean = best && !server.needsServer(best) && !streamBadges(best).some((b) => b.warn);
      if (!best) {
        if (pendingCount <= 0 || timedOut) {
          stopSmart();
          if (pendingCount <= 0) toast(t('Escolha inteligente: nenhuma fonte que a TV toque. Escolha na lista.'), 5000);
        }
        return;
      }
      if (pendingCount > 0 && !timedOut && (debridPending || !clean)) return;
      stopSmart();
      play(video, best, all, list.slice(1, 1 + SMART_FALLBACKS));
    }

    function status() {
      if (smartActive) {
        sub.textContent = t('Escolha inteligente: procurando a melhor fonte...') + '  ·  ' + t('aperte uma seta para escolher você');
        barFill.style.width = Math.round(((srcs.length - pendingCount) / srcs.length) * 100) + '%';
        return;
      }
      const srv = serverOk ? t('Servidor do PC conectado') : t('Servidor do PC não conectado: só links diretos');
      sub.textContent = srv + (pendingCount > 0 ? '  ·  ' + t('{n} addon(s) ainda carregando', { n: pendingCount }) : '  ·  ' + t('{n} fontes', { n: all.length }));
      barFill.style.width = Math.round(((srcs.length - pendingCount) / srcs.length) * 100) + '%';
      const g = groups.find((x) => x.addon.transportUrl === filter);
      filterBtn.textContent = (g ? g.addon.manifest.name : t('Todos')) + ' ▾';
      qualBtn.textContent = ({ all: t('Qualidade'), fit: '⚡ ' + t('Para sua internet'), '4k': '4K', '1080': '1080p', '720': '720p', '480': '480p' }[qual] || t('Qualidade')) + ' ▾';
      sortBtn.textContent = ({ default: t('Ordenar'), light: t('Mais leve'), quality: t('Maior qualidade'), size: t('Menor tamanho'), seeds: t('Mais seeds') }[sortBy] || t('Ordenar')) + ' ▾';
    }

    function streamMbps(s) {
      const sz = streamSize(s);
      if (!sz) return 0;
      return Math.round(((sz.gb * 1024) * 8) / (runtimeMinutes() * 60));
    }
    function streamSeeds(s) {
      const m = /(?:👤|👥|seeds?[: ]+)(\d+)/i.exec(streamText(s));
      return m ? parseInt(m[1], 10) : 0;
    }
    function netLimitMbps() {
      const measured = +store.settings().lastSpeedMbps || 0;
      return measured > 0 ? Math.max(8, Math.round(measured * 0.85)) : 25;
    }
    function fitsConnection(s) {
      if (!server.isPlayableType(s) || (server.needsServer(s) && !serverOk) || isPack(s)) return false;
      const mbps = streamMbps(s);
      const limit = netLimitMbps();
      if (mbps > 0 && mbps > limit) return false;
      if (/remux/i.test(streamText(s)) && limit < 55) return false;
      return true;
    }
    function qualRank(q) {
      return q === '4k' ? 4 : q === '1080' ? 3 : q === '720' ? 2 : q === '480' ? 1 : 0;
    }
    function sortStreamsList(arr) {
      if (sortBy === 'default' && qual !== 'fit') return arr;
      const mode = sortBy === 'default' && qual === 'fit' ? 'fit' : sortBy;
      return arr
        .map((s, i) => ({ s: s, i: i, sz: streamSize(s), mbps: streamMbps(s), q: qualRank(qualityOf(s)), seeds: streamSeeds(s) }))
        .sort((a, b) => {
          if (mode === 'fit') return b.q - a.q || (b.mbps || 0) - (a.mbps || 0) || b.seeds - a.seeds || a.i - b.i;
          if (mode === 'light') return (a.mbps || 9999) - (b.mbps || 9999) || ((a.sz && a.sz.gb) || 9999) - ((b.sz && b.sz.gb) || 9999) || a.i - b.i;
          if (mode === 'quality') return b.q - a.q || ((b.sz && b.sz.gb) || 0) - ((a.sz && a.sz.gb) || 0) || a.i - b.i;
          if (mode === 'size') return ((a.sz && a.sz.gb) || 9999) - ((b.sz && b.sz.gb) || 9999) || a.i - b.i;
          if (mode === 'seeds') return b.seeds - a.seeds || a.i - b.i;
          return a.i - b.i;
        })
        .map((x) => x.s);
    }
    function renderGroupStreams(g) {
      clear(g.el);
      const sorted = sortStreamsList(g.streams || []);
      sorted.forEach((s) => {
        const item = streamItem(s, video, serverOk, all);
        item.__q = qualityOf(s);
        item.__fit = fitsConnection(s);
        if (!qualityShown(item)) item.style.display = 'none';
        g.el.appendChild(item);
      });
    }

    function firstVisibleItem() {
      const items = list.querySelectorAll('.stream');
      for (let i = 0; i < items.length; i++) if (items[i].offsetParent !== null && !items[i].classList.contains('disabled')) return items[i];
      return null;
    }

    function qualityShown(el) {
      if (qual === 'fit') return !!el.__fit;
      return qual === 'all' || el.__q === qual;
    }
    function applyQuality(root) {
      Array.prototype.forEach.call(root.querySelectorAll('.stream'), (el) => (el.style.display = qualityShown(el) ? '' : 'none'));
    }
    function sortMenu() {
      const S = [
        { id: 'default', label: t('Padrão (ordem do addon)') },
        { id: 'light', label: t('Mais leve para a internet'), sub: t('Menor taxa (Mbps) primeiro') },
        { id: 'quality', label: t('Maior qualidade primeiro'), sub: '4K → 1080p → 720p' },
        { id: 'size', label: t('Menor tamanho primeiro'), sub: 'GB / MB' },
        { id: 'seeds', label: t('Mais seeds primeiro') },
      ];
      menu(
        t('Ordenar fontes'),
        S.map((x) => ({ label: x.label, sub: x.sub, value: x.id, checked: x.id === sortBy })),
        {
          onPick: (v) => {
            sortBy = v;
            store.saveSettings({ sourceSort: v });
            groups.forEach((g) => g.done && renderGroupStreams(g));
            applyFilter();
          },
        }
      );
    }
    function qualityMenu() {
      const count = (q) => all.filter((s) => (q === 'fit' ? fitsConnection(s) : q === 'all' || qualityOf(s) === q)).length;
      const measured = +store.settings().lastSpeedMbps || 0;
      const fitSub = t('{n} fontes', { n: count('fit') }) + ' · ' + (measured > 0 ? t('até ~{m} Mbps (sua internet: {s} Mbps)', { m: netLimitMbps(), s: measured }) : t('até ~{m} Mbps (teste a internet em Ajustes)', { m: netLimitMbps() }));
      const Q = [
        { id: 'all', label: t('Todas as qualidades') },
        { id: 'fit', label: '⚡ ' + t('Recomendado para sua internet'), sub: fitSub },
        { id: '4k', label: '4K' },
        { id: '1080', label: '1080p (Full HD)' },
        { id: '720', label: '720p' },
        { id: '480', label: '480p' },
      ];
      menu(t('Qualidade'), Q.map((x) => ({ label: x.label, sub: x.sub || t('{n} fontes', { n: count(x.id) }), value: x.id, checked: x.id === qual })), {
        onPick: (v) => {
          qual = v;
          store.saveSettings({ sourceQuality: v });
          groups.forEach((g) => g.done && renderGroupStreams(g));
          applyFilter();
        },
      });
    }

    function applyFilter() {
      groups.forEach((g) => (g.el.style.display = filter === 'all' || filter === g.addon.transportUrl ? '' : 'none'));
      applyQuality(list);
      list.scrollTop = 0;
      status();
      const first = firstVisibleItem();
      if (first) nav.focus(first);
    }

    function filterMenu() {
      const opts = [{ label: t('Todos'), sub: t('{n} fontes', { n: all.length }), value: 'all', checked: filter === 'all' }].concat(
        groups.map((g) => ({
          label: g.addon.manifest.name || g.addon.manifest.id,
          sub: g.done ? t('{n} fontes', { n: g.count }) : t('carregando...'),
          value: g.addon.transportUrl,
          checked: filter === g.addon.transportUrl,
        }))
      );
      menu(t('Mostrar fontes de'), opts, {
        onPick: (v) => {
          filter = v;
          applyFilter();
        },
      });
    }

    status();
    (serverOk ? Promise.resolve() : server.check().then((r) => (serverOk = r.ok)))
      .then(() => {
        status();
        return addons.fetchStreams(meta.type, video.id, (addon, streams) => {
          if (!alive || streamsVideo !== video) return;
          pendingCount--;
          const g = groups.find((x) => x.addon === addon);
          if (g) {
            g.done = true;
            g.count = streams.length;
            // Whole-collection packs go to the end of their add-on's list (stable order otherwise).
            streams = streams.filter((x) => !isPack(x)).concat(streams.filter((x) => isPack(x)));
            // Arabic dub first (Settings → Player), keeping each add-on's own order otherwise.
            if (preferArabic) streams = streams.filter(isArabicDub).concat(streams.filter((x) => !isArabicDub(x)));
            g.streams = streams;
            streams.forEach((s) => all.push(s));
            renderGroupStreams(g);
          }
          // Mantém o foco na primeira fonte (a de maior prioridade) enquanto o usuário não mexer.
          if (focusFirst && (!autoFocused || nav.current() === autoFocused)) {
            const first = firstVisibleItem();
            if (first) {
              autoFocused = first;
              nav.focus(first);
            }
          }
          if (pendingCount <= 0) {
            if (loadingLine.parentNode) list.removeChild(loadingLine);
            if (!all.length) list.appendChild(h('div.loading-line', { text: t('Nenhuma fonte encontrada.') }));
          }
          status();
          decideSmart(false);
        });
      })
      .catch(() => {});
  }

  function streamItem(s, video, serverOk, all) {
    const playableType = server.isPlayableType(s);
    const needs = server.needsServer(s);
    const disabled = !playableType || (needs && !serverOk);
    const tags = [];
    if (!playableType) tags.push(h('span.s-tag.warn', { text: t('Não suportado na TV') }));
    else if (needs) tags.push(h('span.s-tag', { cls: serverOk ? '' : 'warn', text: serverOk ? t('Torrent · via PC') : t('Torrent · precisa do PC') }));
    else if (server.isTorrent(s) && debrid.active()) tags.push(h('span.s-tag.ok', { text: t('Torrent · via {name}', { name: debrid.active().name }) }));
    else tags.push(h('span.s-tag.ok', { text: t('Direto') }));
    if (isPack(s)) tags.push(h('span.s-tag.warn', { text: t('Pacote') }));
    streamBadges(s)
      .filter((b) => !b.hide)
      .forEach((b) => tags.push(h('span.s-tag', { cls: b.warn ? 'warn' : '', text: b.t })));
    if (store.settings().preferArabicDub === true && isArabicDub(s)) tags.unshift(h('span.s-tag.ok', { text: t('Árabe') }));
    // The title as the add-on sent it, with the size formatted cleanly for TV distance.
    let shownTitle = dots(s.title || s.description || '').trim();
    const fixedSize = streamSize(s);
    if (fixedSize && fixedSize.raw && fixedSize.shown) shownTitle = shownTitle.replace(fixedSize.raw, fixedSize.shown);
    return h(
      'div.stream',
      {
        focusable: true,
        cls: disabled ? 'disabled' : '',
        onSelect: () => {
          if (!playableType) return toast(t('Esse tipo de fonte não abre na TV.'));
          if (needs && !serverOk) return toast(t('Torrent precisa do stremio-service rodando no PC. Configure em Ajustes.'), 5000);
          play(video, s, all);
        },
      },
      [
        h('div.s-addon', { text: (s.name || s.addon || '').trim() }),
        h('div.s-body', null, [h('div.s-title', { text: shownTitle }), h('div.s-tags', null, tags)]),
      ]
    );
  }

  function play(video, stream, all, fallbacks) {
    // Auto fallback (Settings → Player, off by default): a source picked by hand that fails moves on to the next ones.
    if (!fallbacks && store.settings().autoFallback === true && Array.isArray(all)) {
      const i = all.indexOf(stream);
      fallbacks = all.slice(i + 1).concat(i > 0 ? all.slice(0, i) : []).filter((x) => server.isPlayableType(x) && (!server.needsServer(x) || server.isAvailable())).slice(0, 5);
    }
    const li = stremio.libraryItem(meta.id);
    const resumeMs = li && li.state && li.state.video_id === video.id ? li.state.timeOffset : 0;
    const start = (ms) =>
      openPlayer({ meta: meta, video: video, stream: stream, streams: all, startTime: ms, isSeries: isSeries(), fallbacks: fallbacks || [] });
    if (resumeMs > 30000) {
      menu(
        t('Continuar de onde parou?'),
        [
          { label: t('Continuar de {time}', { time: fmtTime(resumeMs / 1000) }), value: resumeMs, checked: true },
          { label: t('Começar do início'), value: 0 },
        ],
        { center: true, onPick: (v) => start(v) }
      );
    } else start(0);
  }

  function formatDate(iso) {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return ('0' + d.getDate()).slice(-2) + '/' + ('0' + (d.getMonth() + 1)).slice(-2) + '/' + d.getFullYear();
  }

  addons
    .load()
    .then(() => addons.fetchMeta(type, id))
    .then((m) =>
      kids.allowed(m).then((ok) => {
        if (!ok || (kids.on() && blocked.isBlocked(m.id))) throw new Error(t('Este título não está disponível no modo infantil.'));
        return m;
      })
    )
    .then((m) => {
      if (!alive) return;
      meta = m;
      if (!meta.type) meta.type = type;
      bg.onerror = () => (bg.style.display = 'none');
      // Fundo como imagem sob demanda: é liberado quando o player abre por cima.
      bg.setAttribute('data-lazy', meta.background || hero.background(meta.id));
      if (isAnime(meta) && filler.enabled())
        filler
          .statusMap(meta, sortedVideos(meta))
          .then((map) => {
            if (!alive) return;
            fillerMap = map;
            const l = panel.querySelector('.list');
            if (mode === 'episodes' && l) applyFiller(l);
          })
          .catch(() => {});
      loadVisibleImages(el);
      renderInfo();
      if (isSeries()) {
        if (opts.videoId) {
          const v = sortedVideos(meta).find((x) => x.id === opts.videoId);
          if (v) season = v.season || 0;
          if (v && opts.autoStreams) {
            showStreams(v, true);
            return;
          }
        }
        showEpisodes(opts.videoId);
        if (opts.autoStreams) {
          const v = nextUpVideo();
          if (v) showStreams(v, true);
          return;
        }
      } else {
        showStreams({ id: movieVideoId(), title: meta.name }, !!opts.autoStreams);
      }
      if (!opts.autoStreams) nav.focus(watchBtn);
    })
    .catch((e) => {
      clear(info);
      info.appendChild(h('div.details-title', { text: t('Não foi possível abrir') }));
      info.appendChild(h('div.details-desc', { text: e.message }));
      info.appendChild(h('div.btn', { focusable: true, 'data-autofocus': '', text: t('Voltar'), onSelect: () => router.pop() }));
      nav.focusFirst(el);
    });

  return {
    el: el,
    onShow: () => {
      if (meta && watchBtn) updateButtons();
      loadVisibleImages(panel, 300);
    },
    onBack: () => {
      if (mode === 'streams' && isSeries()) {
        const v = streamsVideo;
        showEpisodes(v && v.id);
        return true;
      }
      return false;
    },
    destroy: () => {
      alive = false;
    },
  };
}
