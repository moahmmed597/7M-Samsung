// "What should I watch tonight?": pick how much time you have and a mood, get one film that fits.
import { cachedJSON } from '../lib/http.js';
import { menu, toast } from '../ui.js';
import { t } from '../lib/i18n.js';
import * as kids from '../lib/kids.js';
import * as watched from '../lib/watched.js';
import { openDetails } from './details.js';

const CINEMETA = 'https://cinemeta-catalogs.strem.io/top/catalog/movie/';
const MOODS = [
  { id: 'Comedy', label: 'Rir' },
  { id: 'Action', label: 'Ação' },
  { id: 'Horror', label: 'Terror' },
  { id: 'Thriller', label: 'Suspense' },
  { id: 'Drama', label: 'Drama' },
  { id: 'Sci-Fi', label: 'Ficção científica' },
  { id: 'Romance', label: 'Romance' },
  { id: 'Adventure', label: 'Aventura' },
  { id: 'Animation', label: 'Animação' },
  { id: 'Family', label: 'Família' },
  { id: 'any', label: 'Me surpreenda' },
];

function minutes(m) {
  const r = String(m.runtime || '');
  const h = /(\d+)\s*h/.exec(r);
  const mm = /(\d+)\s*min/.exec(r);
  return (h ? +h[1] * 60 : 0) + (mm ? +mm[1] : 0) || 0;
}

function pick(genre, maxMin) {
  const g = genre === 'any' ? MOODS[Math.floor(Math.random() * (MOODS.length - 1))].id : genre;
  const urls = [CINEMETA + 'top/genre=' + encodeURIComponent(g) + '.json', CINEMETA + 'imdbRating/genre=' + encodeURIComponent(g) + '.json'];
  return Promise.all(urls.map((u) => cachedJSON(u, 6 * 3600000, { quiet: true }).then((r) => (r && r.metas) || []).catch(() => []))).then((lists) => {
    const seen = {};
    let all = [].concat(lists[0], lists[1]).filter((m) => m && m.id && !seen[m.id] && (seen[m.id] = 1));
    all = kids.filter(all).filter((m) => !watched.isWatched(m.id));
    const fits = all.filter((m) => {
      const n = minutes(m);
      return !maxMin || (n > 0 && n <= maxMin);
    });
    const good = fits.filter((m) => +m.imdbRating >= 6.5);
    const pool = good.length >= 3 ? good : fits;
    return pool.length ? pool[Math.floor(Math.random() * pool.length)] : null;
  });
}

export function openTonight() {
  const TIMES = [
    { label: t('Menos de 1h30'), value: 90 },
    { label: t('Até 2 horas'), value: 120 },
    { label: t('Até 2h30'), value: 150 },
    { label: t('Tenho tempo'), value: 0 },
  ];
  menu(t('Quanto tempo você tem?'), TIMES, {
    onPick: (maxMin) =>
      menu(t('Qual é o clima?'), MOODS.map((m) => ({ label: t(m.label), value: m.id })), {
        onPick: (genre) => {
          toast(t('Procurando um filme...'));
          pick(genre, maxMin).then((m) => {
            if (!m) return toast(t('Não achei um filme assim. Tente outro clima.'));
            toast('🌙 ' + m.name + (m.runtime ? ' · ' + m.runtime : ''), 3000);
            openDetails('movie', m.id);
          });
        },
      }),
  });
}
