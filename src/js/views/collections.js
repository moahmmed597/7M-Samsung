// Collections: film series (MCU, X-Men, The Lord of the Rings...) in one place, in release order
// or in story order, with what you've already watched marked. Built-in list plus any TMDB
// collection (search, or the "Collection" button on a film's page).
import { h, clear, loadVisibleImages } from '../lib/dom.js';
import * as nav from '../lib/nav.js';
import * as store from '../lib/store.js';
import * as stremio from '../api/stremio.js';
import * as extras from '../api/extras.js';
import * as watched from '../lib/watched.js';
import { topbar, card, spinnerLine, toast, menu, confirmDialog, promptText } from '../ui.js';
import * as router from '../router.js';
import { openDetails } from './details.js';
import { t, current } from '../lib/i18n.js';
import { FRANCHISES, CATS, catOf, franchisesOf, findFranchise } from '../data/franchises.js';
import { withLive, refresh } from '../data/franchiseLive.js';

export const POSTER = (imdb) => 'https://images.metahub.space/poster/small/' + imdb + '/img';
const ORDER_KEY = 'franchiseOrder';

export function displayName(f) {
  return current() === 'ar' && f.ar ? f.ar : f.name;
}

// ---------- Favorites: pinned to the top of the Collections tab (per profile) ----------
const FAV_KEY = 'franchiseFavs';

function favs() {
  return store.get(FAV_KEY, []) || [];
}

function isFav(id) {
  return favs().some((x) => x.id === id);
}

// Built-in ones are stored by id only; a TMDB collection keeps what's needed to show its card.
function toggleFav(f) {
  const list = favs();
  const i = list.findIndex((x) => x.id === f.id);
  if (i >= 0) list.splice(i, 1);
  else list.push(findFranchise(f.id) ? { id: f.id } : { id: f.id, name: f.name, poster: f.items[0][0] });
  store.set(FAV_KEY, list);
  return i < 0;
}

// Favorites in the order they were pinned, as { f (built-in) | stub, tmdbId }.
function favEntries() {
  return favs()
    .map((x) => {
      const f = findFranchise(x.id);
      if (f) return { f: withLive(f) };
      const m = /^tmdb:(\d+)$/.exec(x.id);
      return m ? { f: { id: x.id, name: x.name, ar: x.name, items: [[x.poster]] }, tmdbId: Number(m[1]) } : null;
    })
    .filter(Boolean);
}

// ---------- Collections the user makes (per profile), like Nuvio's folders ----------
const MINE_KEY = 'myCollections';

export function myCollections() {
  return store.get(MINE_KEY, []) || [];
}

function saveMine(list) {
  store.set(MINE_KEY, list);
}

function newCollection(name, first) {
  const list = myCollections();
  const c = { id: 'my' + Date.now().toString(36), name: name, items: first ? [first] : [] };
  list.push(c);
  saveMine(list);
  return c;
}

function toggleInCollection(id, item) {
  const list = myCollections();
  const c = list.find((x) => x.id === id);
  if (!c) return false;
  const i = c.items.findIndex((x) => x.id === item.id);
  if (i >= 0) c.items.splice(i, 1);
  else c.items.push(item);
  saveMine(list);
  return i < 0;
}

// Details page "Collection" button: built-in/TMDB collections plus the user's own.
export function collectionMenu(meta, tmdbCollection) {
  const item = { id: meta.id, type: meta.type, name: meta.name, poster: meta.poster || '' };
  const opts = [];
  franchisesOf(meta.id).forEach((f) => opts.push({ label: displayName(f), sub: t('{n} títulos', { n: f.items.length }), value: { f: f } }));
  if (tmdbCollection && !franchisesOf(meta.id).some((f) => normalize(f.name) === normalize(tmdbCollection.name))) {
    opts.push({ label: tmdbCollection.name, sub: 'TMDB', value: { tmdb: tmdbCollection.id } });
  }
  myCollections().forEach((c) => {
    const inside = c.items.some((x) => x.id === meta.id);
    opts.push({ label: (inside ? '✓ ' : '+ ') + c.name, sub: inside ? t('Toque para tirar desta coleção') : t('Adicionar a esta coleção'), value: { mine: c.id } });
  });
  opts.push({ label: '+ ' + t('Nova coleção...'), value: { create: true } });
  menu(t('Coleções'), opts, {
    onPick: (v) => {
      if (v.f) return openFranchise(v.f);
      if (v.tmdb) return openTmdbCollection(v.tmdb);
      if (v.mine) {
        const c = myCollections().find((x) => x.id === v.mine);
        const added = toggleInCollection(v.mine, item);
        return toast(added ? t('Adicionado a "{name}"', { name: c.name }) : t('Removido de "{name}"', { name: c.name }));
      }
      promptText(t('Nome da nova coleção'), '', t('Ex.: Para ver no fim de semana'), (name) => {
        newCollection(name, item);
        toast(t('Coleção "{name}" criada', { name: name }));
      });
    },
  });
}

function MyCollectionView(id) {
  const el = h('div.view');
  const scroller = h('div.scroll-y', { 'data-scroll-y': '' });
  const head = h('div.franchise-head');
  const filters = h('div.filters', { 'data-group': '' });
  const grid = h('div.grid');
  scroller.appendChild(head);
  scroller.appendChild(filters);
  scroller.appendChild(grid);
  el.appendChild(scroller);

  function render() {
    const c = myCollections().find((x) => x.id === id);
    if (!c) return router.pop();
    clear(head);
    head.appendChild(h('h1', { text: c.name }));
    head.appendChild(h('div.franchise-sub', { text: t('{n} títulos', { n: c.items.length }) + '  ·  ' + t('Coleção sua') }));
    clear(filters);
    filters.appendChild(
      h('div.chip', {
        focusable: true,
        text: t('Renomear'),
        onSelect: () =>
          promptText(t('Renomear'), c.name, '', (name) => {
            const list = myCollections();
            const x = list.find((y) => y.id === id);
            if (x) x.name = name;
            saveMine(list);
            render();
          }),
      })
    );
    filters.appendChild(
      h('div.chip', {
        focusable: true,
        text: t('Apagar coleção'),
        onSelect: () =>
          confirmDialog(t('Apagar a coleção "{name}"?', { name: c.name }), t('Apagar'), () => {
            saveMine(myCollections().filter((x) => x.id !== id));
            router.pop();
          }),
      })
    );
    clear(grid);
    c.items.forEach((it) =>
      grid.appendChild(
        card(
          { id: it.id, name: it.name, poster: it.poster || POSTER(it.id) },
          {
            watched: watched.isWatched(it.id),
            onSelect: () =>
              menu(it.name, [
                { label: t('Abrir'), value: 'open' },
                { label: t('Tirar desta coleção'), value: 'remove' },
              ], {
                onPick: (v) => {
                  if (v === 'open') return openDetails(it.type, it.id);
                  toggleInCollection(id, it);
                  render();
                },
              }),
          }
        )
      )
    );
    if (!c.items.length) grid.appendChild(h('div.hint', { text: t('Vazia. Na página de um filme ou série, use o botão Coleção para adicionar.') }));
    loadVisibleImages(el, 400);
  }
  render();
  return { el: el, onShow: () => render() };
}

function isSeriesItem(it) {
  return it[3] === 's';
}

// Watched here (this TV / Trakt / Simkl) or flagged watched in the Stremio account.
function itemWatched(it) {
  if (isSeriesItem(it)) return false;
  if (watched.isWatched(it[0])) return true;
  const li = stremio.libraryItem(it[0]);
  return !!(li && li.state && (li.state.timesWatched > 0 || li.state.flaggedWatched));
}

function itemProgress(it) {
  const li = stremio.libraryItem(it[0]);
  if (li && li.state && li.state.timeOffset > 0 && li.state.duration > 0) return li.state.timeOffset / li.state.duration;
  return isSeriesItem(it) ? 0 : watched.progress(it[0]);
}

export function watchedCount(f) {
  return f.items.filter(itemWatched).length;
}

function orderOf(f) {
  const all = store.get(ORDER_KEY, {}) || {};
  return f.chrono && all[f.id] === 'chrono' ? 'chrono' : 'release';
}

function setOrder(f, order) {
  const all = store.get(ORDER_KEY, {}) || {};
  all[f.id] = order;
  store.set(ORDER_KEY, all);
}

function ordered(f, order) {
  if (order !== 'chrono' || !f.chrono) return f.items.slice();
  const byId = {};
  f.items.forEach((it) => (byId[it[0]] = it));
  const inChrono = {};
  f.chrono.forEach((id) => (inChrono[id] = 1));
  // Titles added after the story order was written go at the end.
  return f.chrono.map((id) => byId[id]).filter(Boolean).concat(f.items.filter((it) => !inChrono[it[0]]));
}

export function openFranchise(f) {
  const view = FranchiseView(withLive(f));
  router.push(view);
  // Newer titles from TMDB (checked every few days): the page updates when they arrive.
  refresh(f).then((f2) => view.__update(f2));
}

export function openTmdbCollection(id) {
  toast(t('Carregando coleção...'), 2500);
  extras
    .tmdbCollection(id)
    .then((f) => {
      if (!f.items.length) return toast(t('Nenhum título encontrado nesta coleção.'));
      openFranchise(f);
    })
    .catch(() => toast(t('Não foi possível carregar a coleção.')));
}

// Details page: the built-in franchise(s) this title is in (the MCU and Spider-Man share films).
export function openCollectionsFor(imdb, tmdbCollection) {
  const list = franchisesOf(imdb);
  if (list.length === 1 && !tmdbCollection) return openFranchise(list[0]);
  const opts = list.map((f) => ({ label: displayName(f), sub: t('{n} títulos', { n: f.items.length }), value: f }));
  if (tmdbCollection && !list.some((f) => normalize(f.name) === normalize(tmdbCollection.name))) {
    opts.push({ label: tmdbCollection.name, sub: 'TMDB', value: { tmdb: tmdbCollection.id } });
  }
  if (opts.length === 1 && opts[0].value.tmdb) return openTmdbCollection(opts[0].value.tmdb);
  menu(t('Coleções'), opts, { onPick: (v) => (v.tmdb ? openTmdbCollection(v.tmdb) : openFranchise(v)) });
}

export function hasCollection(imdb) {
  return franchisesOf(imdb).length > 0;
}

function normalize(s) {
  return String(s || '').toLowerCase().replace(/collection|coleção|سلسلة|[^a-z0-9]/g, '');
}

// ---------- Tab: every collection ----------
// Laid out like the Anime tab: rows you scroll sideways with wide picture tiles. At the top what is
// yours (sagas you are in the middle of, favourites, your own collections), then each category.
// The backdrop at the tile's own size (a full-size one is ~400 KB; this is ~25 KB).
const BACKDROP = (imdb) => 'https://wsrv.nl/?url=' + encodeURIComponent('https://images.metahub.space/background/medium/' + imdb + '/img') + '&w=420&h=236&fit=cover&output=jpg&q=72';

// A wide tile: the backdrop of a film of the saga, its name, how many titles and how far you got.
function collTile(o) {
  const art = h('div.ct-art');
  const im = h('img', { alt: '' });
  im.setAttribute('data-lazy', o.art);
  im.onerror = () => {
    if (o.fallback && im.src !== o.fallback) im.src = o.fallback;
    else im.style.display = 'none';
  };
  art.appendChild(im);
  art.appendChild(h('div.ct-shade'));
  if (o.star) art.appendChild(h('div.ct-star', { text: '★' }));
  art.appendChild(h('div.ct-name', { text: o.name }));
  art.appendChild(h('div.ct-sub', { text: o.sub || '' }));
  if (o.progress) {
    const bar = h('div.ct-bar');
    bar.style.width = Math.round(Math.min(1, o.progress) * 100) + '%';
    art.appendChild(bar);
  }
  return h('div.card.coll-tile', { focusable: true, onSelect: o.onSelect }, [art]);
}

// The film whose backdrop stands for the saga: the most famous is usually the first one.
function artOf(f) {
  const it = f.items.find((x) => /^tt\d+/.test(x[0])) || f.items[0];
  return it ? it[0] : '';
}

function franchiseTile(f, tmdbId) {
  const done = tmdbId ? 0 : watchedCount(f);
  const id = artOf(f);
  const isUrl = /^https?:/.test(id);
  return collTile({
    name: displayName(f),
    art: isUrl ? id : BACKDROP(id),
    fallback: isUrl ? '' : POSTER(id),
    sub: tmdbId ? t('Coleção do TMDB') : done ? t('Assistidos: {done} de {n}', { done: done, n: f.items.length }) : t('{n} títulos', { n: f.items.length }),
    progress: done ? done / f.items.length : 0,
    star: isFav(f.id),
    onSelect: () => (tmdbId ? openTmdbCollection(tmdbId) : openFranchise(f)),
  });
}

export function CollectionsView() {
  const el = h('div.view');
  const scroller = h('div.scroll-y', { 'data-scroll-y': '' });
  const bar = topbar('collections', router.goTab);
  const head = h('div.coll-head');
  const catBar = h('div.filters.coll-cats', { 'data-group': '' });
  const results = h('div');
  const rows = h('div.rows');
  scroller.appendChild(bar);
  scroller.appendChild(head);
  scroller.appendChild(catBar);
  scroller.appendChild(results);
  scroller.appendChild(rows);
  el.appendChild(scroller);

  let activeCat = 'all';

  function addRow(title, count, tiles) {
    if (!tiles.length) return;
    const track = h('div.row-track.coll-track', { 'data-scroll-x': '', 'data-group': '' }, tiles);
    rows.appendChild(h('div.row', { 'data-anchor': '30' }, [h('div.row-title', null, [title, count ? h('small', { text: count }) : null]), track]));
  }

  function newCollectionPrompt() {
    promptText(t('Nome da nova coleção'), '', t('Ex.: Para ver no fim de semana'), (name) => {
      const c = newCollection(name);
      router.push(MyCollectionView(c.id));
    });
  }

  function drawHead() {
    clear(head);
    head.appendChild(h('div.row-title.catalog-title', { text: t('Coleções') }));
    head.appendChild(
      h('div.details-buttons', { 'data-group': '' }, [
        h('div.btn', { focusable: true, onSelect: searchPrompt }, [h('span.ico', { text: '🔍' }), t('Buscar coleção')]),
        h('div.btn', { focusable: true, onSelect: newCollectionPrompt }, [h('span.ico', { text: '＋' }), t('Nova coleção')]),
      ])
    );
  }

  function drawCatBar(keepKey) {
    clear(catBar);
    const makeChip = (id, label) => {
      const c = h('div.chip', {
        focusable: true,
        cls: activeCat === id ? 'active' : '',
        text: label,
        onSelect: () => {
          if (activeCat === id) return;
          activeCat = id;
          clear(results);
          render(id);
        },
      });
      c.__key = id;
      catBar.appendChild(c);
    };
    makeChip('all', t('Todos') + ' (' + FRANCHISES.length + ')');
    CATS.forEach((c) => {
      const n = FRANCHISES.filter((f) => catOf(f) === c.id).length;
      if (n) makeChip(c.id, t(c.label) + ' (' + n + ')');
    });
    if (keepKey) {
      const target = Array.prototype.find.call(catBar.children, (x) => x.__key === keepKey);
      if (target) nav.focus(target, { noScroll: true });
    }
  }

  function searchPrompt() {
    promptText(t('Buscar coleção'), '', t('Ex.: Blade, 007, Star Wars, Hunger Games'), (q) => search(q));
  }

  let token = 0;
  function search(q) {
    const query = (q || '').trim();
    clear(results);
    if (query.length < 2) return;
    const my = ++token;
    const ql = query.toLowerCase();
    const qn = normalize(query);
    // 1) Instant search across all built-in collections (names, Arabic names, and titles inside each saga).
    const local = FRANCHISES.map(withLive).filter((f) => {
      if (String(f.name || '').toLowerCase().indexOf(ql) >= 0) return true;
      if (String(f.ar || '').toLowerCase().indexOf(ql) >= 0) return true;
      if (qn && normalize(f.name).indexOf(qn) >= 0) return true;
      if (qn && String(f.id || '').toLowerCase().indexOf(qn) >= 0) return true;
      return f.items.some((it) => String(it[1] || '').toLowerCase().indexOf(ql) >= 0);
    });
    if (local.length) {
      const track = h('div.row-track.coll-track', { 'data-scroll-x': '', 'data-group': '' }, local.map((f) => franchiseTile(f)));
      results.appendChild(
        h('div.row', { 'data-anchor': '30' }, [
          h('div.row-title', null, [t('Coleções integradas'), h('small', { text: t('Resultados para "{q}"', { q: query }) })]),
          track,
        ])
      );
      loadVisibleImages(el, 400);
      const first = track.querySelector('.card');
      if (first) nav.focus(first);
    }
    // 2) Also search TMDB collections when a key is configured.
    if (!extras.hasTmdb()) {
      if (!local.length) results.appendChild(h('div.hint', { text: t('Nenhuma coleção encontrada.') }));
      return;
    }
    const spin = spinnerLine(t('Buscando "{q}"...', { q: query }));
    results.appendChild(spin);
    extras
      .searchCollections(query)
      .then((list) => {
        if (my !== token) return;
        if (spin.parentNode) spin.parentNode.removeChild(spin);
        const filtered = (list || []).filter((c) => !local.some((f) => normalize(f.name) === normalize(c.name)));
        if (!filtered.length) {
          if (!local.length) results.appendChild(h('div.hint', { text: t('Nenhuma coleção encontrada.') }));
          return;
        }
        const track = h('div.row-track', { 'data-scroll-x': '', 'data-group': '' });
        filtered.forEach((c) => track.appendChild(card({ name: c.name, poster: c.poster }, { onSelect: () => openTmdbCollection(c.id) })));
        results.appendChild(
          h('div.row', { 'data-anchor': '30' }, [
            h('div.row-title', { text: local.length ? t('Mais resultados no TMDB') : t('Resultados para "{q}"', { q: query }) }),
            track,
          ])
        );
        loadVisibleImages(el, 400);
        if (!local.length) {
          const first = track.querySelector('.card');
          if (first) nav.focus(first);
        }
      })
      .catch(() => {
        if (my !== token) return;
        if (spin.parentNode) spin.parentNode.removeChild(spin);
        if (!local.length) results.appendChild(h('div.hint', { text: t('Não foi possível buscar agora.') }));
      });
  }

  const sig = () => JSON.stringify([activeCat, FRANCHISES.map(watchedCount), favs(), myCollections().map((c) => [c.id, c.name, c.items.length])]);
  let lastSig = '';
  function render(keepCatFocus) {
    lastSig = sig();
    drawCatBar(keepCatFocus);
    clear(rows);
    const ALL = FRANCHISES.map(withLive);
    if (activeCat !== 'all') {
      const cat = CATS.find((c) => c.id === activeCat);
      const list = ALL.filter((f) => catOf(f) === activeCat);
      if (cat) {
        rows.appendChild(h('div.row-title', { style: { padding: '8px 96px 0' } }, [t(cat.label), h('small', { text: t('{n} coleções', { n: list.length }) })]));
      }
      const grid = h('div.coll-grid', null, list.map((f) => franchiseTile(f)));
      rows.appendChild(grid);
      loadVisibleImages(el, 400);
      return;
    }
    // Sagas you are in the middle of: the next film is one tap away.
    const going = ALL.map((f) => ({ f: f, done: watchedCount(f) }))
      .filter((x) => x.done > 0 && x.done < x.f.items.length)
      .sort((a, b) => b.done / b.f.items.length - a.done / a.f.items.length)
      .slice(0, 20);
    addRow(t('Continue a saga'), '', going.map((x) => franchiseTile(x.f)));
    const pinned = favEntries();
    addRow('★ ' + t('Favoritas'), '', pinned.map((e) => franchiseTile(e.f, e.tmdbId)));
    // Your own collections, and a tile to make a new one.
    const mine = myCollections().map((c) => {
      const first = c.items[0];
      const id = first ? first.id : '';
      return collTile({
        name: c.name,
        art: /^tt\d+/.test(id) ? BACKDROP(id) : (first && first.poster) || '',
        fallback: first ? first.poster || POSTER(id) : '',
        sub: t('{n} títulos', { n: c.items.length }) + '  ·  ' + t('Coleção sua'),
        onSelect: () => router.push(MyCollectionView(c.id)),
      });
    });
    mine.push(
      h('div.card.coll-tile.coll-new', { focusable: true, onSelect: newCollectionPrompt }, [
        h('div.ct-art', null, [h('div.ct-plus', { text: '+' }), h('div.ct-name', { text: t('Nova coleção') })]),
      ])
    );
    addRow(t('Minhas coleções'), '', mine);
    CATS.forEach((c) => {
      const list = ALL.filter((f) => catOf(f) === c.id);
      addRow(t(c.label), t('{n} coleções', { n: list.length }), list.map((f) => franchiseTile(f)));
    });
    loadVisibleImages(el, 400);
  }

  drawHead();
  render();

  return {
    el: el,
    onShow: () => {
      // Back from a collection: redraw only when something changed (keeps your place otherwise).
      if (sig() !== lastSig) render();
      loadVisibleImages(el, 400);
    },
    onScroll: () => loadVisibleImages(el, 400),
    destroy: () => bar.__destroy && bar.__destroy(),
  };
}

// ---------- One collection ----------
function FranchiseView(f) {
  const el = h('div.view');
  const scroller = h('div.scroll-y', { 'data-scroll-y': '' });
  const head = h('div.franchise-head');
  const filters = h('div.filters', { 'data-group': '' });
  const grid = h('div.grid');
  scroller.appendChild(head);
  scroller.appendChild(filters);
  scroller.appendChild(grid);
  el.appendChild(scroller);

  let order = orderOf(f);
  let hideWatched = false;
  let mediaFilter = 'all'; // 'all' | 'movies' | 'series'
  let sagaFilter = 'all';

  function subFilters() {
    return Array.isArray(f.filters) && f.filters.length > 1 ? f.filters : null;
  }

  function activeSubFilter() {
    const list = subFilters();
    if (!list) return null;
    return list.find((x) => x.id === sagaFilter) || list[0];
  }

  function matchSub(it, flt) {
    if (!flt) return true;
    const id = it[0];
    if (flt.ids && flt.ids.indexOf(id) < 0) return false;
    if (flt.excludeIds && flt.excludeIds.indexOf(id) >= 0) return false;
    if (flt.kind === 'movie' && isSeriesItem(it)) return false;
    if (flt.kind === 'series' && !isSeriesItem(it)) return false;
    return true;
  }

  function matchAll(it, flt) {
    if (!matchSub(it, flt)) return false;
    if (!flt || !flt.kind) {
      if (mediaFilter === 'movies' && isSeriesItem(it)) return false;
      if (mediaFilter === 'series' && !isSeriesItem(it)) return false;
    }
    return true;
  }

  function open(it) {
    openDetails(isSeriesItem(it) ? 'series' : 'movie', it[0]);
  }

  function render(keepFocus) {
    const list = ordered(f, order);
    const flts = subFilters();
    const curFlt = activeSubFilter();
    const subMatched = list.filter((it) => matchSub(it, curFlt));
    const filtered = list.filter((it) => matchAll(it, curFlt));
    const done = filtered.filter(itemWatched).length;
    clear(head);
    const art = ((filtered[0] && /^tt\d+/.test(filtered[0][0]) ? filtered[0] : list.find((it) => /^tt\d+/.test(it[0]))) || [])[0];
    if (art) {
      const im = h('img.fh-art', { alt: '' });
      im.onerror = () => im.parentNode && im.parentNode.removeChild(im);
      im.src = 'https://wsrv.nl/?url=' + encodeURIComponent('https://images.metahub.space/background/medium/' + art + '/img') + '&w=1280&h=420&fit=cover&output=jpg&q=70';
      head.appendChild(im);
      head.appendChild(h('div.fh-shade'));
    }
    head.appendChild(h('h1', { text: displayName(f) }));
    const countLabel =
      filtered.length !== list.length
        ? t('{shown} de {total} títulos', { shown: filtered.length, total: list.length })
        : t('{n} títulos', { n: list.length });
    head.appendChild(
      h('div.franchise-sub', {
        text:
          countLabel +
          '  ·  ' +
          t('Assistidos: {done} de {n}', { done: done, n: filtered.length }) +
          (order === 'chrono' ? '  ·  ' + t('Ordem da história') : '  ·  ' + t('Ordem de lançamento')),
      })
    );

    clear(filters);
    // One tidy row: "Next" first, then each choice as one button that opens its menu.
    const next = filtered.find((it) => !itemWatched(it)) || null;
    if (next) filters.appendChild(h('div.chip.primary-chip', { focusable: true, onSelect: () => open(next) }, '▶ ' + t('Próximo: {title}', { title: next[1] })));
    const btn = (key, label, onSelect, active) => {
      const c = h('div.chip', { focusable: true, cls: active ? 'active' : '', text: label, onSelect: onSelect });
      c.__key = key;
      filters.appendChild(c);
    };
    const choose = (key, title, options, cur, set) =>
      menu(
        title,
        options.map((o) => ({ label: o[1], sub: o[2] || '', value: o[0], checked: o[0] === cur })),
        {
          onPick: (v) => {
            set(v);
            render(key);
          },
        }
      );
    if (flts && curFlt) {
      const opts = flts.map((x) => {
        const n = list.filter((it) => matchSub(it, x)).length;
        return [x.id, t(x.label), t('{n} títulos', { n: n })];
      });
      btn(
        'saga',
        t('Filtro') + ': ' + t(curFlt.label) + ' ▾',
        () =>
          choose('saga', t('Filtro'), opts, curFlt.id, (v) => {
            sagaFilter = v;
            mediaFilter = 'all';
          }),
        curFlt.id !== flts[0].id
      );
    }
    const hasMovies = subMatched.some((it) => !isSeriesItem(it));
    const hasSeries = subMatched.some((it) => isSeriesItem(it));
    if (hasMovies && hasSeries && !(curFlt && curFlt.kind)) {
      const KINDS = [['all', t('Todos')], ['movies', t('Só filmes')], ['series', t('Só séries')]];
      btn('type', t('Mostrar') + ': ' + KINDS.find((x) => x[0] === mediaFilter)[1] + ' ▾', () => choose('type', t('Mostrar'), KINDS, mediaFilter, (v) => (mediaFilter = v)), mediaFilter !== 'all');
    }
    if (f.chrono) {
      const ORDERS = [['release', t('Ordem de lançamento')], ['chrono', t('Ordem da história')]];
      btn('order', ORDERS.find((x) => x[0] === order)[1] + ' ▾', () =>
        choose('order', t('Ordem'), ORDERS, order, (v) => {
          order = v;
          setOrder(f, v);
        })
      );
    }
    btn('hide', (hideWatched ? '☑ ' : '☐ ') + t('Esconder assistidos'), () => {
      hideWatched = !hideWatched;
      render('hide');
    }, hideWatched);
    btn('fav', isFav(f.id) ? '★ ' + t('Fixada no topo') : '☆ ' + t('Fixar no topo'), () => {
      const on = toggleFav(f);
      toast(on ? t('Fixada no topo da aba Coleções') : t('Removida das favoritas'));
      render('fav');
    }, isFav(f.id));
    const rel = (f.related || []).map(findFranchise).filter(Boolean);
    if (rel.length)
      btn('rel', '🔗 ' + t('Relacionadas') + ' ▾', () =>
        menu(t('Coleções ligadas'), rel.map((r) => ({ label: displayName(r), sub: t('{n} títulos', { n: r.items.length }), value: r })), { onPick: (r) => openFranchise(r) })
      );

    clear(grid);
    filtered.forEach((it, idx) => {
      const seen = itemWatched(it);
      if (hideWatched && seen) return;
      grid.appendChild(
        card(
          { name: it[1], poster: POSTER(it[0]) },
          {
            title: idx + 1 + '. ' + it[1] + (isSeriesItem(it) ? ' · ' + t('série') : '') + ' (' + it[2] + ')',
            badge: seen ? '✓ ' + (idx + 1) : String(idx + 1),
            progress: seen ? 0 : itemProgress(it),
            onSelect: () => open(it),
          }
        )
      );
    });
    if (!grid.firstChild) grid.appendChild(h('div.hint', { text: t('Você já assistiu tudo desta coleção.') }));
    if (keepFocus) {
      const c = Array.prototype.find.call(filters.children, (x) => x.__key === keepFocus);
      if (c) nav.focus(c);
    }
    loadVisibleImages(el, 400);
  }

  render();

  return {
    el: el,
    onShow: () => render(),
    __update: (f2) => {
      if (!f2 || f2.items.length === f.items.length) return;
      f = f2;
      render(true);
    },
  };
}
