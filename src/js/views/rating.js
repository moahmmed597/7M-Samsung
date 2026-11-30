// Rate after watching: asked once when a film is watched to the end. Saved on the TV and,
// when Trakt or Simkl is linked, sent there too (better recommendations).
import * as store from '../lib/store.js';
import { menu, toast } from '../ui.js';
import { t } from '../lib/i18n.js';
import * as tracker from '../api/tracker.js';

export function ratingOf(id) {
  return (store.get('myRatings', {}) || {})[id] || 0;
}

export function askRating(meta) {
  if (!meta || !meta.id || store.settings().askRating === false || ratingOf(meta.id)) return;
  const LABELS = { 10: t('Obra-prima'), 9: t('Excelente'), 8: t('Muito bom'), 7: t('Bom'), 6: t('Ok'), 5: t('Mais ou menos'), 3: t('Ruim'), 1: t('Péssimo') };
  const opts = [10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((n) => ({ label: '★ ' + n + (LABELS[n] ? '  ·  ' + LABELS[n] : ''), value: n }));
  opts.push({ label: t('Agora não'), value: 0 });
  menu(t('Que nota você dá para {name}?', { name: meta.name || '' }), opts, {
    center: true,
    onPick: (v) => {
      if (!v) return;
      const all = store.get('myRatings', {}) || {};
      all[meta.id] = v;
      store.set('myRatings', all);
      tracker.rate(meta, v);
      toast(t('Nota {n} salva', { n: v }));
    },
  });
}
