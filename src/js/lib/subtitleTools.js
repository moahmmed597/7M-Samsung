import { h } from './dom.js';
import * as nav from './nav.js';
import { KEY } from './nav.js';
import { t } from './i18n.js';
import { menu, fmtTime, toast } from '../ui.js';
import * as store from './store.js';
import * as substyle from './substyle.js';

export function releaseInfo(s) {
  const idLabel = /^\[\d{1,3}%\]/.test(s.id) ? s.id : '';
  const label = String(s.label || s.title || s.name || s.filename || s.release_name || s.release || idLabel);
  const source = String(s.addon || 'Addon');
  const match = (label + ' ' + source).match(/\[\s*(\d{1,3})\s*%\s*\]/);
  const score = match ? Number(match[1]) : parseFloat(s.matchPercentage);
  return {
    score: score >= 0 && score <= 100 ? score : -1,
    source: source.replace(/\[\s*\d+%\s*\]/, '').trim(),
    label: label.replace(/\[\s*\d+%\s*\]/, '').trim(),
  };
}

export function delayLabel(value) {
  return (value > 0 ? '+' : '') + value.toFixed(3) + ' s';
}

export function timingMenu(video, renderer, setDelay, toggle) {
  const readout = h('b', { dir: 'ltr' });
  const marker = h('i');
  const slider = h('div.sync-slider', null, [readout, h('div.sync-scale', null, marker)]);
  const rows = [
    { label: slider, value: 'done', sub: t('← Adiantar · Atrasar → · OK para concluir') },
    { label: t('Sincronizar por frase'), sub: t('Pressione OK ao ouvir o início da frase'), value: 'line' },
    { label: t('Zerar atraso'), value: 'reset' },
    { label: t('Repetir a última frase'), value: 'replay' },
  ];
  const track = renderer.timeline();
  const dialog = menu(t('Atraso da legenda'), rows, {
    onKey(e) {
      const k = e.keyCode;
      if (k === KEY.PLAYPAUSE || k === KEY.PLAY || k === KEY.PAUSE) {
        if (k === KEY.PLAYPAUSE || (k === KEY.PLAY) === video.paused) toggle();
        return true;
      }
      if (k !== KEY.LEFT && k !== KEY.RIGHT) return false;
      nav.focus(slider.parentNode);
      const step = e.repeat ? 1 : 0.1;
      setDelay(renderer.offset() + (k === KEY.LEFT ? -step : step));
      paint();
      return true;
    },
    onPick(action) {
      if (action === 'reset') setDelay(0);
      if (action === 'replay') {
        const time = video.currentTime - renderer.offset();
        for (let i = track.length - 1; i >= 0; i--) {
          if (track[i].start <= time) {
            video.currentTime = Math.max(0, track[i].start + renderer.offset() - 0.5);
            if (video.paused) toggle(true);
            return;
          }
        }
        return toast(t('Nenhuma frase próxima. Tente outra posição.'));
      }
      if (action !== 'line') return;
      const now = video.currentTime;
      const target = Math.max(0, now - (video.paused ? 0 : 0.3));
      const nearby = track.filter(c => c.text && Math.abs(c.start - target) <= 180);
      if (!nearby.length) return toast(t('Nenhuma frase próxima. Tente outra posição.'));
      let focus = 0;
      const distance = c => Math.abs(c.start + renderer.offset() - target);
      nearby.forEach((c, i) => {
        if (distance(c) < distance(nearby[focus])) focus = i;
      });
      const start = Math.max(0, Math.min(focus - 45, nearby.length - 90));
      const choices = nearby.slice(start, start + 90).map((cue, i) => ({
        label: h('span', { dir: 'auto', html: cue.text.replace(/\n/g, ' ') }),
        sub: fmtTime(cue.start) + '   ·   ' + delayLabel(target - cue.start),
        value: cue.start,
        checked: start + i === focus,
      }));
      menu(t('Escolha a frase ouvida em {time}', { time: fmtTime(now) }), choices, {
        center: true,
        onPick(sec) {
          if (renderer.timeline() !== track) return;
          toast(t('Atraso da legenda: {n}s', { n: setDelay(target - sec).toFixed(3) }));
        },
      });
    },
  });
  dialog.el.classList.add('sync-dialog');
  function paint() {
    const value = renderer.offset();
    readout.textContent = delayLabel(value);
    // Zoom in near zero while keeping the full +/- 3 minute range visible.
    const position = Math.log(1 + Math.abs(value)) / Math.log(181);
    marker.style.left = (50 + Math.sign(value) * position * 50) + '%';
  }
  paint();
}

export function styleMenu(apply) {
  const offOn = [t('Desligada'), t('Ligada')];
  const controls = [
    ['subtitleSize', t('Tamanho da legenda'), [70, 85, 100, 115, 130, 150], v => v + '%'],
    ['subtitleStripSDH', t('Ocultar sons e música (SDH)'), [false, true], v => offOn[+v]],
    ['subtitleBold', t('Negrito'), [false, true], v => offOn[+v]],
    ['subtitleColor', t('Cor do texto'), substyle.COLORS.map(c => c.id), v => v],
    ['subtitleOpacity', t('Opacidade do texto'), [30, 40, 50, 60, 70, 80, 90, 100], v => v + '%'],
  ];
  let settings = store.settings();
  const labels = controls.map(() => h('span', { dir: 'ltr' }));
  function draw(i) {
    const [key, , , format] = controls[i];
    labels[i].textContent = '−   ' + format(settings[key]) + '   +';
  }
  function adjust(i, dir) {
    const [key, , values] = controls[i];
    const pos = Math.max(0, Math.min(values.length - 1, values.indexOf(settings[key]) + dir));
    settings = store.saveSettings({ [key]: values[pos] });
    apply(settings);
    draw(i);
  }
  const rows = controls.map((control, i) => {
    draw(i);
    return { label: h('div.style-control', null, [control[1], labels[i]]) };
  });
  const panel = menu(t('Estilo da legenda'), rows, {
    onKey(e) {
      if (e.keyCode !== KEY.LEFT && e.keyCode !== KEY.RIGHT) return false;
      const i = labels.findIndex(label => nav.current().contains(label));
      if (i >= 0) adjust(i, e.keyCode === KEY.LEFT ? -1 : 1);
      return true;
    },
  });
  panel.el.classList.add('sync-dialog');
}
