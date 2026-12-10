// "Continue?" card when the app opens (Settings → Appearance, on by default): the last title in
// Continue watching, bottom right, for 12 seconds. OK resumes it, Back or any wait closes it.
import { h } from '../lib/dom.js';
import * as nav from '../lib/nav.js';
import * as store from '../lib/store.js';
import * as stremio from '../api/stremio.js';
import * as hero from '../api/hero.js';
import { smallBackground } from '../lib/img.js';
import { t, epLabel } from '../lib/i18n.js';
import { fmtTime } from '../ui.js';
import { openDetails } from './details.js';
import * as kids from '../lib/kids.js';
import * as blocked from '../lib/blocked.js';

const SHOW_MS = 15000;
let shownThisLaunch = false;
let box = null;
let timer = null;
let before = null;
let host = null;

export function isOpen() {
  return !!box;
}

// Keys while the card is up: it holds the focus (OK continues). Up, Left or Back closes it and
// returns to the page; Down and Right stay on the card.
export function onKey(e, KEY) {
  if (!box) return false;
  const k = e.keyCode;
  const onCard = box.contains(nav.current());
  if (k === KEY.BACK || k === KEY.ESC || k === KEY.BACKSPACE) {
    close();
    return true;
  }
  if (!onCard) return false;
  if (k === KEY.UP) {
    close();
    return true;
  }
  const btns = box.querySelectorAll('[data-focus]');
  const rtl = document.documentElement.dir === 'rtl';
  const cur = nav.current();
  if (rtl) {
    if (k === KEY.RIGHT && cur === btns[0]) {
      close();
      return true;
    }
    if (k === KEY.LEFT && cur === btns[btns.length - 1]) return true;
  } else {
    if (k === KEY.LEFT && cur === btns[0]) {
      close();
      return true;
    }
    if (k === KEY.RIGHT && cur === btns[btns.length - 1]) return true;
  }
  if (k === KEY.DOWN) return true;
  return false;
}

export function close() {
  clearTimeout(timer);
  if (!box) return;
  const wasFocused = box.contains(nav.current());
  if (box.parentNode) box.parentNode.removeChild(box);
  box = null;
  if (!wasFocused) return;
  // Back to the page: visible previous focus, else visible hero Watch button, else first visible item.
  const heroBtn = host && host.querySelector('.btn.primary');
  const target =
    (before && document.body.contains(before) && before.offsetParent !== null ? before : null) ||
    (heroBtn && heroBtn.offsetParent !== null ? heroBtn : null);
  if (target) nav.focus(target, { noScroll: true });
  else if (host) nav.focusFirst(host);
}

// parent: the home view's element, so the remote's arrows can reach the card (they only move inside the view).
export function maybeShow(parent) {
  if (shownThisLaunch || store.settings().resumePrompt === false) return;
  if (parent && (!nav.topLayer() || nav.topLayer().root !== parent)) return;
  shownThisLaunch = true;
  const kidsOn = kids.on();
  const it = stremio
    .continueWatching()
    .filter((x) => !blocked.isBlocked(x._id) && (!kidsOn || kids.isOk(x._id)))[0];
  if (!it || !it.state) return;
  const s = it.state;
  const m = String(s.video_id || '').match(/:(\d+):(\d+)$/);
  const ep = s.video_id && s.video_id !== it._id && m ? epLabel(m[1], m[2]) : '';
  const img = /^tt\d+/.test(it._id) ? hero.background(it._id) : it.poster;
  const go = () => {
    close();
    openDetails(it.type, it._id, { videoId: s.video_id, autoStreams: true });
  };
  const btn = h('div.btn.primary', { focusable: true, onSelect: go }, [h('span.ico', { text: '▶' }), t('Continuar')]);
  const closeBtn = h('div.btn.small', { focusable: true, onSelect: close }, '✕ ' + t('Fechar'));
  const fill = h('i');
  box = h('div.resume-card', { 'data-group': '' }, [
    h('div.resume-img', null, img ? h('img', { src: smallBackground(img) || img, alt: '' }) : null),
    h('div.resume-info', null, [
      h('div.resume-q', { text: t('Continuar de onde parou?') }),
      h('div.resume-title', { text: it.name + (ep ? ' · ' + ep : '') }),
      h('div.resume-time', { text: s.timeOffset ? t('parou em {time}', { time: fmtTime(s.timeOffset / 1000) }) : '' }),
      h('div.resume-actions', { 'data-group': '' }, [btn, closeBtn]),
    ]),
    h('div.resume-bar', null, fill),
  ]);
  host = parent || null;
  (parent || document.body).appendChild(box);
  before = nav.current();
  nav.focus(btn, { noScroll: true });
  // The bar empties while the card waits.
  setTimeout(() => {
    fill.style.transition = 'width ' + SHOW_MS / 1000 + 's linear';
    fill.style.webkitTransition = 'width ' + SHOW_MS / 1000 + 's linear';
    fill.style.width = '0%';
  }, 50);
  timer = setTimeout(close, SHOW_MS);
}
