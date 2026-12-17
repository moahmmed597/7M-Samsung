// Colour themes & Interface styles (100% Chrome 38 / Samsung Tizen safe, zero CSS vars).
export const THEMES = [
  { id: 'graphite', label: 'Grafite (escuro)', main: '#2f5bd3', light: '#e6e8ee', pale: '#ffffff' },
  { id: 'purple', label: 'Roxo', main: '#7b5bf5', light: '#9d85ff', pale: '#c9bbff' },
  { id: 'gold', label: 'Dourado', main: '#c9961a', light: '#e0b54a', pale: '#f2dca0' },
  { id: 'teal', label: 'Verde-água', main: '#14958c', light: '#3fc9bf', pale: '#a8ebe6' },
  { id: 'red', label: 'Vermelho', main: '#d6334a', light: '#f0596c', pale: '#f7b8c1' },
  { id: 'blue', label: 'Azul', main: '#2f6fe0', light: '#5b93f5', pale: '#b9d0fb' },
  { id: 'green', label: 'Verde', main: '#2e9e57', light: '#4fc27a', pale: '#b6e8c8' },
  { id: 'pink', label: 'Rosa', main: '#d43f8d', light: '#ec6aae', pale: '#f7bcdb' },
  { id: 'orange', label: 'Laranja', main: '#e0661f', light: '#f58c4c', pale: '#fbcfae' },
  { id: 'cyan', label: 'Ciano', main: '#1595b8', light: '#3ec0e0', pale: '#a9e5f4' },
  { id: 'indigo', label: 'Índigo', main: '#4652d6', light: '#6f7af0', pale: '#c3c8fa' },
  { id: 'silver', label: 'Prata', main: '#6f7a8c', light: '#9aa5b8', pale: '#d5dbe6' },
  { id: 'crimson', label: 'Carmim', main: '#e6194b', light: '#f25278', pale: '#f9a8b8' },
  { id: 'emerald', label: 'Esmeralda', main: '#059669', light: '#10b981', pale: '#6ee7b7' },
  { id: 'amber', label: 'Âmbar', main: '#d97706', light: '#f59e0b', pale: '#fcd34d' },
  { id: 'violet', label: 'Violeta real', main: '#6d28d9', light: '#8b5cf6', pale: '#c4b5fd' },
  { id: 'fuchsia', label: 'Fúcsia neon', main: '#c026d3', light: '#d946ef', pale: '#f0abfc' },
  { id: 'rose', label: 'Rosa rubi', main: '#e11d48', light: '#f43f5e', pale: '#fda4af' },
  { id: 'sky', label: 'Azul céu', main: '#0284c7', light: '#0ea5e9', pale: '#7dd3fc' },
  { id: 'lime', label: 'Lima neon', main: '#65a30d', light: '#84cc16', pale: '#bef264' },
  { id: 'slate', label: 'Ardósia', main: '#475569', light: '#64748b', pale: '#94a3b8' },
  { id: 'netflix', label: 'Vermelho Netflix', main: '#e50914', light: '#ff3b47', pale: '#ff999f' },
  { id: 'samsung', label: 'Azul Samsung', main: '#1428a0', light: '#2b50d6', pale: '#8ea7ff' },
  { id: 'cyberpunk', label: 'Cyberpunk neon', main: '#00c8d7', light: '#00f0ff', pale: '#a5faff' },
  { id: 'sunset', label: 'Pôr do sol', main: '#ea580c', light: '#f97316', pale: '#fdba74' },
];

// 9 structural TV Interface Layouts (real shape/navigation/card architecture differences — 60fps, 100% nav.js safe).
export const UI_LAYOUTS = [
  { id: 'cinema', label: 'Cinema Minimal (barra lateral)', sub: 'Barra lateral flutuante, Hero equilibrado e pôsteres limpos (padrão)', topNav: false },
  { id: 'topbar', label: 'Apple TV+ (barra no topo)', sub: 'Menu em cápsula no topo — 100% de largura para o Hero e os filmes', topNav: true },
  { id: 'spotlight', label: 'Spotlight Theater (Hero 80%)', sub: 'Estilo Netflix/PS5: filme em destaque quase em tela cheia', topNav: false },
  { id: 'landscape', label: 'Widescreen Cinema (16:9)', sub: 'Estilo Infuse: cartões largos 16:9 com cenas reais dos filmes', topNav: true },
  { id: 'compact', label: 'Pro Compact (mais filmes)', sub: 'Estilo Plex/Kodi: banner fino e 2,5 fileiras visíveis de imediato', topNav: false },
  { id: 'editorial', label: 'Editorial Center Stage', sub: 'Hero centralizado e simétrico com barra em cápsula no topo', topNav: true },
  { id: 'zen', label: 'Zen Poster Wall (sem Hero)', sub: 'Mural de pôsteres direto na tela — entrada instantânea nos filmes', topNav: true },
  { id: 'split', label: 'Split-View (prévia ao lado)', sub: 'Fileiras à esquerda e cartão fixo com sinopse e nota à direita', topNav: false },
  { id: 'classic', label: 'Classic 7M', sub: 'O layout clássico original do Stremio 7M', topNav: false },
];

export function isTopNavLayout(s) {
  const id = (s && s.uiLayout) || 'cinema';
  const lay = UI_LAYOUTS.find((x) => x.id === id);
  return !!(lay && lay.topNav);
}

// 12 complete TV Color Moods (pure CSS palette skins — work on EVERY layout model!).
export const UI_STYLES = [
  {
    id: 'minimal',
    label: 'Cinema Minimal (Apple TV+)',
    sub: 'Obsidiana profunda, botões brancos limpos e foco suave (padrão)',
    swatch: '#ffffff',
    bg: '#050608', bgRgb: '5,6,8', panel: 'rgba(10,12,17,0.92)', modal: '#0e1118', rail: 'rgba(13,15,21,0.92)',
    surface: 'rgba(255,255,255,0.065)', surfaceHi: 'rgba(255,255,255,0.14)', border: 'rgba(255,255,255,0.13)',
    accent: '#ffffff', accentFg: '#080a0f', accentSoft: 'rgba(255,255,255,0.16)', focusRing: '#ffffff',
    aura: 'rgba(255,255,255,0.07)', buf: 'rgba(110,231,183,0.48)', usbBg: 'rgba(52,211,153,0.16)', usbFg: '#7ff0bf',
    radius: 16,
  },
  {
    id: 'oledgold',
    label: 'Midnight OLED Gold',
    sub: 'Preto puro OLED com dourado champagne suave para salas escuras',
    swatch: '#e5b85c',
    bg: '#000000', bgRgb: '0,0,0', panel: 'rgba(8,8,10,0.94)', modal: '#0b0b0e', rail: 'rgba(9,9,11,0.94)',
    surface: 'rgba(255,255,255,0.05)', surfaceHi: 'rgba(229,184,92,0.18)', border: 'rgba(229,184,92,0.22)',
    accent: '#e5b85c', accentFg: '#141005', accentSoft: 'rgba(229,184,92,0.22)', focusRing: '#f4d58d',
    aura: 'rgba(229,184,92,0.12)', buf: 'rgba(229,184,92,0.46)', usbBg: 'rgba(229,184,92,0.18)', usbFg: '#f4d58d',
    radius: 14,
  },
  {
    id: 'aurora',
    label: 'Aurora Modern',
    sub: 'Azul-noite moderno com halo suave e cartões bem arredondados',
    swatch: '#3b82f6',
    bg: '#070b14', bgRgb: '7,11,20', panel: 'rgba(10,16,30,0.92)', modal: '#0e1629', rail: 'rgba(11,17,32,0.92)',
    surface: 'rgba(148,176,255,0.08)', surfaceHi: 'rgba(59,130,246,0.24)', border: 'rgba(148,176,255,0.18)',
    accent: '#3b82f6', accentFg: '#ffffff', accentSoft: 'rgba(59,130,246,0.26)', focusRing: '#bfdbfe',
    aura: 'rgba(59,130,246,0.20)', buf: 'rgba(52,211,153,0.50)', usbBg: 'rgba(52,211,153,0.16)', usbFg: '#6ee7b7',
    radius: 18,
  },
  {
    id: 'crimson',
    label: 'Crimson Theater',
    sub: 'Carvão escuro com vermelho cinema marcante e foco preciso',
    swatch: '#e50914',
    bg: '#08080a', bgRgb: '8,8,10', panel: 'rgba(14,12,14,0.93)', modal: '#141114', rail: 'rgba(14,12,14,0.93)',
    surface: 'rgba(255,255,255,0.06)', surfaceHi: 'rgba(229,9,20,0.24)', border: 'rgba(255,255,255,0.12)',
    accent: '#e50914', accentFg: '#ffffff', accentSoft: 'rgba(229,9,20,0.28)', focusRing: '#ff525c',
    aura: 'rgba(229,9,20,0.16)', buf: 'rgba(255,107,115,0.45)', usbBg: 'rgba(229,9,20,0.20)', usbFg: '#ff8a90',
    radius: 10,
  },
  {
    id: 'emerald',
    label: 'Emerald Velvet',
    sub: 'Verde-floresta profundo com brilho esmeralda calmo e elegante',
    swatch: '#10b981',
    bg: '#040b08', bgRgb: '4,11,8', panel: 'rgba(7,17,13,0.93)', modal: '#0a1813', rail: 'rgba(8,18,14,0.92)',
    surface: 'rgba(167,243,208,0.06)', surfaceHi: 'rgba(16,185,129,0.22)', border: 'rgba(110,231,183,0.18)',
    accent: '#10b981', accentFg: '#03150e', accentSoft: 'rgba(16,185,129,0.24)', focusRing: '#6ee7b7',
    aura: 'rgba(16,185,129,0.16)', buf: 'rgba(110,231,183,0.52)', usbBg: 'rgba(16,185,129,0.20)', usbFg: '#6ee7b7',
    radius: 16,
  },
  {
    id: 'amethyst',
    label: 'Royal Amethyst',
    sub: 'Veludo cósmico com violeta suave inspirado no Stremio clássico',
    swatch: '#8b5cf6',
    bg: '#080612', bgRgb: '8,6,18', panel: 'rgba(14,11,28,0.92)', modal: '#141026', rail: 'rgba(14,11,28,0.92)',
    surface: 'rgba(196,181,253,0.07)', surfaceHi: 'rgba(139,92,246,0.24)', border: 'rgba(196,181,253,0.18)',
    accent: '#8b5cf6', accentFg: '#ffffff', accentSoft: 'rgba(139,92,246,0.26)', focusRing: '#ddd6fe',
    aura: 'rgba(139,92,246,0.20)', buf: 'rgba(167,139,250,0.48)', usbBg: 'rgba(139,92,246,0.22)', usbFg: '#c4b5fd',
    radius: 16,
  },
  {
    id: 'nord',
    label: 'Nordic Frost',
    sub: 'Ardósia fria escandinava com azul-gelo limpo e arejado',
    swatch: '#38bdf8',
    bg: '#0b1017', bgRgb: '11,16,23', panel: 'rgba(15,22,31,0.92)', modal: '#131c28', rail: 'rgba(15,22,31,0.92)',
    surface: 'rgba(186,230,253,0.07)', surfaceHi: 'rgba(56,189,248,0.22)', border: 'rgba(186,230,253,0.17)',
    accent: '#38bdf8', accentFg: '#061520', accentSoft: 'rgba(56,189,248,0.24)', focusRing: '#bae6fd',
    aura: 'rgba(56,189,248,0.16)', buf: 'rgba(125,211,252,0.48)', usbBg: 'rgba(56,189,248,0.18)', usbFg: '#7dd3fc',
    radius: 16,
  },
  {
    id: 'amber',
    label: 'Warm Amber Cinema',
    sub: 'Café escuro acolhedor com luz âmbar quente para assistir à noite',
    swatch: '#f59e0b',
    bg: '#0b0806', bgRgb: '11,8,6', panel: 'rgba(19,14,10,0.93)', modal: '#18120d', rail: 'rgba(18,13,10,0.93)',
    surface: 'rgba(253,230,138,0.06)', surfaceHi: 'rgba(245,158,11,0.22)', border: 'rgba(252,211,77,0.19)',
    accent: '#f59e0b', accentFg: '#1a1002', accentSoft: 'rgba(245,158,11,0.24)', focusRing: '#fde68a',
    aura: 'rgba(245,158,11,0.15)', buf: 'rgba(251,191,36,0.46)', usbBg: 'rgba(245,158,11,0.20)', usbFg: '#fcd34d',
    radius: 15,
  },
  {
    id: 'rose',
    label: 'Velvet Rose',
    sub: 'Ameixa escura sofisticada com destaque rosa-rubi moderno',
    swatch: '#f43f5e',
    bg: '#0b060a', bgRgb: '11,6,10', panel: 'rgba(19,11,17,0.93)', modal: '#180e16', rail: 'rgba(18,10,16,0.92)',
    surface: 'rgba(253,164,175,0.065)', surfaceHi: 'rgba(244,63,94,0.22)', border: 'rgba(253,164,175,0.18)',
    accent: '#f43f5e', accentFg: '#ffffff', accentSoft: 'rgba(244,63,94,0.26)', focusRing: '#fecdd3',
    aura: 'rgba(244,63,94,0.17)', buf: 'rgba(251,113,133,0.46)', usbBg: 'rgba(244,63,94,0.20)', usbFg: '#fda4af',
    radius: 16,
  },
  {
    id: 'cyber',
    label: 'Cyber Neon',
    sub: 'Noite elétrica com contornos ciano nítidos e barra futurista',
    swatch: '#06b6d4',
    bg: '#04070e', bgRgb: '4,7,14', panel: 'rgba(7,14,26,0.93)', modal: '#091324', rail: 'rgba(7,14,26,0.93)',
    surface: 'rgba(103,232,249,0.065)', surfaceHi: 'rgba(6,182,212,0.24)', border: 'rgba(34,211,238,0.24)',
    accent: '#06b6d4', accentFg: '#031318', accentSoft: 'rgba(6,182,212,0.26)', focusRing: '#67e8f9',
    aura: 'rgba(6,182,212,0.20)', buf: 'rgba(34,211,238,0.50)', usbBg: 'rgba(6,182,212,0.22)', usbFg: '#67e8f9',
    radius: 12,
  },
  {
    id: 'monochrome',
    label: 'Pure Monochrome OLED',
    sub: 'Preto puro e prata minimalista — foco 100% na arte do filme',
    swatch: '#d4d4d8',
    bg: '#000000', bgRgb: '0,0,0', panel: 'rgba(10,10,10,0.94)', modal: '#0e0e10', rail: 'rgba(10,10,10,0.94)',
    surface: 'rgba(255,255,255,0.055)', surfaceHi: 'rgba(255,255,255,0.16)', border: 'rgba(255,255,255,0.15)',
    accent: '#e4e4e7', accentFg: '#09090b', accentSoft: 'rgba(255,255,255,0.18)', focusRing: '#ffffff',
    aura: 'rgba(255,255,255,0.05)', buf: 'rgba(228,228,231,0.44)', usbBg: 'rgba(255,255,255,0.14)', usbFg: '#f4f4f5',
    radius: 12,
  },
  {
    id: 'classic',
    label: 'Classic 7M',
    sub: 'O visual clássico original do Stremio 7M',
    swatch: '#2f5bd3',
    classic: true,
  },
];

// Shapes and sizes (Settings → Appearance), applied as classes on <body>.
export const SHAPES = [
  { id: 'rounded', label: 'Arredondado' },
  { id: 'square', label: 'Reto' },
  { id: 'soft', label: 'Bem redondo' },
];
export const SIZES = [
  { id: 'small', label: 'Pequeno' },
  { id: 'medium', label: 'Médio' },
  { id: 'large', label: 'Grande' },
];
export const FOCUS = [
  { id: 'glow', label: 'Contorno e aumento' },
  { id: 'outline', label: 'Só contorno' },
  { id: 'lift', label: 'Só aumento' },
];
export const BACKGROUNDS = [
  { id: 'default', label: 'Escuro (padrão)' },
  { id: 'oled', label: 'Preto puro (OLED)' },
  { id: 'glow', label: 'Escuro com brilho da cor' },
];

export const FONTS = [
  { id: 'samsung', label: 'Samsung (da TV)' },
  { id: 'montserrat', label: 'Montserrat (Kai)' },
];

function buildUiStyleCss(st, bgMode, customTheme) {
  const isOled = bgMode === 'oled';
  const bg = isOled ? '#000000' : st.bg;
  const bgRgb = isOled ? '0,0,0' : st.bgRgb;
  const r = st.radius;
  const accent = customTheme ? customTheme.main : st.accent;
  const accentFg = customTheme ? '#ffffff' : st.accentFg;
  const focusRing = customTheme ? customTheme.light : st.focusRing;
  const accentSoft = customTheme ? 'rgba(' + rgb(customTheme.main) + ',0.26)' : st.accentSoft;
  const surfaceHi = customTheme ? 'rgba(' + rgb(customTheme.main) + ',0.24)' : st.surfaceHi;
  const aura = customTheme ? 'rgba(' + rgb(customTheme.main) + ',0.18)' : st.aura;
  const viewBg = isOled
    ? '#000000'
    : 'radial-gradient(1250px 720px at 82% -8%, ' + aura + ', rgba(' + bgRgb + ',0) 62%), ' + bg;
  return [
    'html, body { background: ' + bg + '; }',
    '.view:not(.player):not(.reader):not(.listen):not(.bk-view) { background: ' + viewBg + '; }',
    '.hero-shade-left { background: linear-gradient(to right, ' + bg + ' 22%, rgba(' + bgRgb + ',0.84) 48%, rgba(' + bgRgb + ',0) 100%); }',
    '.hero-shade-bottom { background: linear-gradient(to top, ' + bg + ' 4%, rgba(' + bgRgb + ',0) 100%); }',
    '.details-shade { background: linear-gradient(to right, ' + bg + ' 24%, rgba(' + bgRgb + ',0.74) 55%, rgba(' + bgRgb + ',0.38) 100%); }',
    '.details-panel { background: ' + st.panel + '; border-left: 1px solid ' + st.border + '; }',
    '[dir="rtl"] .details-panel { border-left: 0; border-right: 1px solid ' + st.border + '; }',
    '.franchise-head .fh-shade { background: linear-gradient(to right, ' + bg + ' 18%, rgba(' + bgRgb + ',0.64) 55%, rgba(' + bgRgb + ',0.16)), linear-gradient(to top, ' + bg + ', rgba(' + bgRgb + ',0) 60%); }',
    '.sidebar { background: ' + st.rail + '; border-right: 1px solid ' + st.border + '; }',
    '[dir="rtl"] .sidebar { border-right: 0; border-left: 1px solid ' + st.border + '; }',
    'body.layout-topnav .sidebar { background: ' + st.rail + '; border: 1px solid ' + st.border + '; }',
    '.sidebar .nav-ico { background: ' + st.surface + '; border-color: ' + st.border + '; }',
    '.sidebar .tab.active .nav-ico { background: ' + accentSoft + '; border-color: ' + focusRing + '; color: ' + focusRing + '; }',
    '.sidebar .tab.focused .nav-ico { background: ' + accent + '; color: ' + accentFg + '; border-color: ' + focusRing + '; }',
    '.sidebar.open .tab.focused { background: ' + surfaceHi + '; border-radius: 16px; }',
    'body.layout-topnav .sidebar .tab.active { background: ' + accentSoft + '; color: #ffffff; border-color: ' + focusRing + '; }',
    'body.layout-topnav .sidebar .tab.focused, body.layout-topnav .sidebar .tab.active.focused { background: ' + accent + '; color: ' + accentFg + '; border-color: ' + focusRing + '; }',
    '.btn { background: ' + st.surface + '; border: 1px solid ' + st.border + '; }',
    '.btn.primary { background: ' + accent + '; color: ' + accentFg + '; border-color: transparent; }',
    '.btn.focused, .btn.primary.focused, .chip.focused, .rail-item.focused, .profile-chip.focused { background: ' + accent + '; color: ' + accentFg + '; border-color: ' + focusRing + '; box-shadow: 0 10px 28px rgba(0,0,0,0.55); }',
    '.chip { background: ' + st.surface + '; border: 1px solid ' + st.border + '; }',
    '.chip.active { background: ' + accentSoft + '; border-color: ' + focusRing + '; color: #ffffff; }',
    '.chip.primary-chip { background: ' + accent + '; color: ' + accentFg + '; border-color: transparent; }',
    '.card .poster-wrap, .coll-tile .ct-art { border-radius: ' + r + 'px; border-width: 2px; border-color: ' + st.border + '; background: ' + st.surface + '; }',
    '.card.focused .poster-wrap, .coll-tile.focused .ct-art { border-color: ' + focusRing + '; box-shadow: 0 12px 32px rgba(0,0,0,0.65); }',
    '.card .progress i, .coll-tile .ct-bar, .p-bar .pos, .load-bar i, .hero-dots span.on, .resume-bar i { background: ' + accent + '; }',
    '.p-bar.has-usb .buf { background: ' + st.buf + '; }',
    '.ui-usb-pill .p-buf-badge { background: ' + st.usbBg + '; color: ' + st.usbFg + '; border-color: ' + st.border + '; }',
    '.set-row { background: ' + st.surface + '; border: 1px solid ' + st.border + '; border-radius: ' + r + 'px; }',
    '.set-row.focused, .episode.focused { background: ' + surfaceHi + '; border-color: ' + focusRing + '; }',
    '.stream { background: ' + st.surface + '; border: 1px solid ' + st.border + '; border-radius: ' + r + 'px; }',
    '.stream.focused { background: ' + surfaceHi + '; border-color: ' + focusRing + '; }',
    '.modal-box { background: ' + st.modal + '; border: 1px solid ' + st.border + '; border-radius: 24px; box-shadow: 0 24px 64px rgba(0,0,0,0.82); }',
    '.opt.focused { background: ' + surfaceHi + '; border-left-color: ' + accent + '; }',
    '[dir="rtl"] .opt.focused { border-right-color: ' + accent + '; }',
    '.toast { background: ' + st.modal + '; border: 1px solid ' + st.border + '; border-radius: 999px; box-shadow: 0 16px 40px rgba(0,0,0,0.78); }',
    '.resume-card { background: ' + st.modal + '; border: 1px solid ' + st.border + '; border-radius: 20px; }',
    '.toggle.on { background: ' + accent + '; }',
    '.toggle.on i { background: ' + accentFg + '; }',
    '.spinner { border-top-color: ' + accent + '; }',
    '.home-search { background: ' + st.panel + '; border: 1px solid ' + st.border + '; }',
    '.home-search.focused { background: ' + accent + '; color: ' + accentFg + '; border-color: ' + focusRing + '; }',
    '.p-age { border-left-color: ' + accent + '; }',
    '[dir="rtl"] .p-age { border-right-color: ' + accent + '; }',
    // Always preserve Samsung AVPlay hardware video transparency!
    'html.av-playing, html.av-playing body, html.av-playing .view.player { background: transparent !important; }',
  ].join('\n');
}

function syncNavBars(topNav) {
  const bars = document.querySelectorAll('.sidebar');
  for (let i = 0; i < bars.length; i++) {
    const side = bars[i];
    const sn = side.querySelector('.side-nav');
    if (topNav) {
      side.removeAttribute('data-vertical');
      side.classList.remove('open');
      if (sn) {
        sn.removeAttribute('data-scroll-y');
        sn.setAttribute('data-scroll-x', '');
        sn.setAttribute('data-pad', '48');
      }
    } else {
      side.setAttribute('data-vertical', '');
      if (sn) {
        sn.removeAttribute('data-scroll-x');
        sn.setAttribute('data-scroll-y', '');
        sn.setAttribute('data-pad-y', '90');
      }
    }
  }
}

function applyUiStyle(s) {
  const layoutId = s.uiLayout || 'cinema';
  const styleId = s.uiStyle || 'minimal';
  const st = UI_STYLES.find((x) => x.id === styleId) || UI_STYLES[0];
  const old = document.getElementById('ui-style-css');
  const b = document.body;
  if (layoutId === 'classic' || st.classic) {
    if (old) old.parentNode.removeChild(old);
    b.classList.remove('ui-modern');
    return;
  }
  b.classList.add('ui-modern');
  const bgMode = s.bgStyle || (s.oled ? 'oled' : 'default');
  const customTheme = s.themePicked ? THEMES.find((x) => x.id === s.theme) : null;
  let el = old;
  if (!el) {
    el = document.createElement('style');
    el.id = 'ui-style-css';
    document.head.appendChild(el);
  }
  el.textContent = buildUiStyleCss(st, bgMode, customTheme);
}

export function applyLook(s) {
  document.body.classList.toggle('font-samsung', (s.appFont || 'samsung') === 'samsung');
  const b = document.body;
  const set = (prefix, value, all) => all.forEach((x) => b.classList.toggle(prefix + x.id, x.id === value));
  set('shape-', s.cardShape || 'rounded', SHAPES);
  set('cards-', s.cardSize || 'medium', SIZES);
  set('focus-', s.focusStyle || 'glow', FOCUS);
  const layoutId = s.uiLayout || 'cinema';
  set('layout-', layoutId, UI_LAYOUTS);
  const topNav = isTopNavLayout(s);
  b.classList.toggle('layout-topnav', topNav);
  syncNavBars(topNav);
  const bg = s.bgStyle || (s.oled ? 'oled' : 'default');
  b.classList.toggle('oled', bg === 'oled');
  b.classList.toggle('bg-glow', bg === 'glow');
  b.classList.toggle('glow-on', s.posterGlow === true);
  // Visual polish toggles (smooth 60fps CSS-only enhancements; safe on all layouts)
  b.classList.toggle('ui-circle-search', s.uiCircleSearch !== false);
  b.classList.toggle('ui-float-rail', !topNav && s.uiFloatRail !== false);
  b.classList.toggle('ui-usb-pill', s.uiUsbPill !== false);
  b.classList.toggle('ui-clean-sources', s.uiCleanSources !== false);
  b.classList.toggle('ui-quiet-titles', s.uiQuietTitles === true);
  // Creative opt-in modes (ALL off by default -> 0ms overhead unless user enables them)
  b.classList.toggle('ui-live-backdrop', s.uiLiveBackdrop === true);
  b.classList.toggle('ui-spotlight-focus', s.uiSpotlightFocus === true);
  b.classList.toggle('ui-autohide-top', topNav && s.uiAutoHideTop === true);
  if (s.uiLiveBackdrop !== true) {
    const lb = document.getElementById('live-backdrop');
    if (lb && lb.parentNode) lb.parentNode.removeChild(lb);
  }
  if (layoutId !== 'split') {
    const sp = document.getElementById('split-preview');
    if (sp && sp.parentNode) sp.parentNode.removeChild(sp);
  }
  applyUiStyle(s);
  // Interface size: zoom the whole page and widen it back so it still fills the 1920x1080 screen.
  const z = (+s.uiScale || 100) / 100;
  b.style.zoom = z === 1 ? '' : String(z);
  b.style.width = z === 1 ? '' : Math.round(1920 / z) + 'px';
  b.style.height = z === 1 ? '' : Math.round(1080 / z) + 'px';
}

const BASE = THEMES[0];

function rgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].join(',');
}

function recolor(css, th) {
  const swap = [
    [BASE.main, th.main],
    [BASE.light, th.light],
    [BASE.pale, th.pale],
    ['rgba(' + rgb(BASE.main) + ',', 'rgba(' + rgb(th.main) + ','],
    ['rgba(' + rgb(BASE.light) + ',', 'rgba(' + rgb(th.light) + ','],
  ];
  swap.forEach((p) => {
    css = css.split(p[0]).join(p[1]).split(p[0].toUpperCase()).join(p[1]);
  });
  return css;
}

export function apply(id) {
  const old = document.getElementById('theme-css');
  if (old) old.parentNode.removeChild(old);
  const th = THEMES.find((x) => x.id === id);
  if (!th || th === BASE) return;
  const x = new XMLHttpRequest();
  x.open('GET', (window.__KAI_BASE__ || '') + 'app.css'); // where loader.js took it from
  x.onload = () => {
    if (x.status !== 200) return;
    const style = document.createElement('style');
    style.id = 'theme-css';
    style.textContent = recolor(x.responseText, th);
    // Insert BEFORE #ui-style-css so Interface Style palette stays consistent when active.
    const uiEl = document.getElementById('ui-style-css');
    if (uiEl && uiEl.parentNode) uiEl.parentNode.insertBefore(style, uiEl);
    else document.head.appendChild(style);
  };
  x.send();
}

// ---------- Opt-in Creative Modes: PS5 Live Backdrop & Split-View Quick Preview ----------
// Zero runtime cost when disabled; 240ms debounced so rapid remote scrolling never lags!
let previewTimer = null;
let previewToken = 0;

function bgUrlFor(item) {
  if (!item) return '';
  const id = String(item.id || item.imdb_id || '');
  const raw = item.background || (/^tt\d+/.test(id) ? 'https://images.metahub.space/background/medium/' + id + '/img' : '') || item.poster || '';
  if (!raw || !/^https?:\/\//i.test(raw)) return raw;
  return 'https://wsrv.nl/?url=' + encodeURIComponent(raw) + '&w=960&h=540&fit=cover&output=jpg&q=68';
}

function ensureLiveBackdrop() {
  let el = document.getElementById('live-backdrop');
  if (!el) {
    el = document.createElement('div');
    el.id = 'live-backdrop';
    const app = document.getElementById('app');
    if (app && app.parentNode) app.parentNode.insertBefore(el, app);
    else document.body.appendChild(el);
  }
  return el;
}

function ensureSplitPanel() {
  let el = document.getElementById('split-preview');
  if (!el) {
    el = document.createElement('div');
    el.id = 'split-preview';
    el.innerHTML = '<div class="sp-art"></div><div class="sp-shade"></div><div class="sp-body"><div class="sp-title"></div><div class="sp-meta"></div><div class="sp-desc"></div></div>';
    document.body.appendChild(el);
  }
  return el;
}

export function previewItem(item) {
  const b = document.body;
  const wantLive = b.classList.contains('ui-live-backdrop');
  const wantSplit = b.classList.contains('layout-split');
  if (!wantLive && !wantSplit) return;
  if (!item || !b.classList.contains('on-browse-tab')) return;
  clearTimeout(previewTimer);
  const tok = ++previewToken;
  previewTimer = setTimeout(() => {
    if (tok !== previewToken) return;
    const imgUrl = bgUrlFor(item);
    if (wantSplit) {
      const sp = ensureSplitPanel();
      const art = sp.querySelector('.sp-art');
      const title = sp.querySelector('.sp-title');
      const meta = sp.querySelector('.sp-meta');
      const desc = sp.querySelector('.sp-desc');
      if (title) title.textContent = item.name || '';
      const parts = [];
      if (item.imdbRating) parts.push('★ ' + item.imdbRating);
      if (item.releaseInfo || item.year) parts.push(String(item.releaseInfo || item.year).slice(0, 4));
      if (item.runtime) parts.push(item.runtime);
      if (Array.isArray(item.genres) && item.genres.length) parts.push(item.genres.slice(0, 3).join(', '));
      if (meta) meta.textContent = parts.join(' · ');
      if (desc) desc.textContent = item.description || '';
      if (art && imgUrl) art.style.backgroundImage = 'url("' + imgUrl + '")';
      sp.classList.add('ready');
    }
    if (wantLive && imgUrl) {
      const lb = ensureLiveBackdrop();
      const pre = new Image();
      pre.onload = () => {
        if (tok !== previewToken) return;
        lb.style.backgroundImage = 'url("' + imgUrl + '")';
        lb.classList.add('show');
      };
      pre.src = imgUrl;
    }
  }, 240);
}
