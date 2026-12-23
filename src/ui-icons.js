// ui-icons.js — ícones minimalistas próprios (grade 24×24, traço
// arredondado, currentColor) + formas originais do Late Night UI Kit
// Vol.1 (CC0, sem o comentário com o nome do estúdio, que fica fora da
// CC0) em SVG inline recolorível: toggle, checkbox, radio e barra.
// O glow de filtro feGaussianBlur do kit é caro em dezenas de elementos
// no celular; aqui o brilho vem de drop-shadow/box-shadow em CSS.
const P = {
  home: '<path d="M4 11 12 4l8 7"/><path d="M6 9.5V20h12V9.5"/><path d="M10 20v-5h4v5"/>',
  gear: '<path d="M19.2 9.6L19.5 10.8L22.5 10.6L22.5 13.4L19.5 13.2L19.2 14.4L18.8 15.4L18.2 16.4L20.4 18.5L18.5 20.4L16.4 18.2L15.4 18.8L14.4 19.2L13.2 19.5L13.4 22.5L10.6 22.5L10.8 19.5L9.6 19.2L8.6 18.8L7.6 18.2L5.5 20.4L3.6 18.5L5.8 16.4L5.2 15.4L4.8 14.4L4.5 13.2L1.5 13.4L1.5 10.6L4.5 10.8L4.8 9.6L5.2 8.6L5.8 7.6L3.6 5.5L5.5 3.6L7.6 5.8L8.6 5.2L9.6 4.8L10.8 4.5L10.6 1.5L13.4 1.5L13.2 4.5L14.4 4.8L15.4 5.2L16.4 5.8L18.5 3.6L20.4 5.5L18.2 7.6L18.8 8.6Z"/><circle cx="12" cy="12" r="3.4"/>',
  close: '<path d="M5 5l14 14M19 5L5 19"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  shop: '<path d="M5 8h14l-1.2 12H6.2L5 8Z"/><path d="M8.5 10V6.5a3.5 3.5 0 0 1 7 0V10"/>',
  profile: '<circle cx="12" cy="8" r="4"/><path d="M4.5 20.5c1.4-3.4 4.2-5 7.5-5s6.1 1.6 7.5 5"/>',
  trophy: '<path d="M7 4h10v5a5 5 0 0 1-10 0V4Z"/><path d="M7 5H4a3 3 0 0 0 3.4 4M17 5h3a3 3 0 0 1-3.4 4"/><path d="M12 14v3M8.5 20.5h7M10 17h4l.6 3.5H9.4L10 17Z"/>',
  book: '<path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5v-15Z"/><path d="M5 18V4.5"/><path d="M9 7.5h6"/>',
  scroll: '<path d="M7 4h11a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H7"/><path d="M7 4a2 2 0 0 0-2 2v1h4V4"/><path d="M10 9h6M10 13h6"/>',
  cap: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.6"/><path d="M12 3.5v2M12 18.5v2M3.5 12h2M18.5 12h2M6 6l1.4 1.4M16.6 16.6 18 18M18 6l-1.4 1.4M7.4 16.6 6 18"/>',
  card: '<rect x="6" y="3.5" width="12" height="17" rx="2"/><path d="M12 8l2.6 4L12 16l-2.6-4L12 8Z"/>',
  flame: '<path d="M12 3c.6 3.2-.8 4.8-2.2 6.4C8.4 11 7 12.4 7 15a5 5 0 0 0 10 0c0-1.8-.8-3.2-1.8-4.6-.4 1-1 1.7-2 2.2.4-3.2-.2-6.8-1.2-9.6Z"/>',
  spade: '<path d="M12 3.5c2.8 3.6 6.5 6.3 6.5 9.7a3.6 3.6 0 0 1-6 2.7c.2 1.7.8 3.1 1.8 4.1H9.7c1-1 1.6-2.4 1.8-4.1a3.6 3.6 0 0 1-6-2.7c0-3.4 3.7-6.1 6.5-9.7Z"/>',
  ball8: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="10" r="3.4"/><path d="M10.8 8.8h2.4M10.8 11.2h2.4"/>',
  globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.4 2.3 3.6 5.2 3.6 8.5s-1.2 6.2-3.6 8.5c-2.4-2.3-3.6-5.2-3.6-8.5S9.6 5.8 12 3.5Z"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4.5A1.5 1.5 0 0 1 3 13.5v-9A1.5 1.5 0 0 1 4.5 3h9A1.5 1.5 0 0 1 15 4.5V5"/>',
  crown: '<path d="M4 18h16M4.5 16 3.5 7l5.5 4L12 5l3 6 5.5-4-1 9h-15Z"/>',
  bot: '<rect x="5" y="9" width="14" height="10" rx="2.5"/><path d="M12 9V5M8.5 5h7"/><circle cx="9.3" cy="13.5" r=".4" fill="currentColor"/><circle cx="14.7" cy="13.5" r=".4" fill="currentColor"/><path d="M9.5 16.8h5"/>',
  sound: '<path d="M4 9.5v5h3.5L13 19V5L7.5 9.5H4Z"/><path d="M16 9.5a4 4 0 0 1 0 5M18.5 7a7.5 7.5 0 0 1 0 10"/>',
  soundOff: '<path d="M4 9.5v5h3.5L13 19V5L7.5 9.5H4Z"/><path d="m16.5 9.5 5 5M21.5 9.5l-5 5"/>',
  music: '<path d="M9.5 18V5.5L20 3.5V16"/><circle cx="6.8" cy="18" r="2.7"/><circle cx="17.3" cy="16" r="2.7"/>',
  vibrate: '<rect x="8" y="3.5" width="8" height="17" rx="2"/><path d="M4.5 8v8M19.5 8v8M2 10v4M22 10v4"/>',
  camera: '<path d="M4 8.5h3l1.8-2.8h6.4L17 8.5h3a1.5 1.5 0 0 1 1.5 1.5v9A1.5 1.5 0 0 1 20 20.5H4A1.5 1.5 0 0 1 2.5 19v-9A1.5 1.5 0 0 1 4 8.5Z"/><circle cx="12" cy="14" r="3.6"/>',
  zoomIn: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5M10.5 7.8v5.4M7.8 10.5h5.4"/>',
  zoomOut: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5M7.8 10.5h5.4"/>',
  chevL: '<path d="M14.5 5 8 12l6.5 7"/>',
  chevR: '<path d="m9.5 5 6.5 7-6.5 7"/>',
  arrowL: '<path d="M20 12H4.5M10 5.5 3.5 12 10 18.5"/>',
  arrowR: '<path d="M4 12h15.5M14 5.5 20.5 12 14 18.5"/>',
  arrowU: '<path d="M12 20V4.5M5.5 10 12 3.5 18.5 10"/>',
  arrowD: '<path d="M12 4v15.5M5.5 14 12 20.5 18.5 14"/>',
  target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.8"/><circle cx="12" cy="12" r="1.1" fill="currentColor"/>',
  backpack: '<path d="M6 20.5V10a6 6 0 0 1 12 0v10.5H6Z"/><path d="M9 20.5v-5h6v5M9.5 6.5a2.5 2.5 0 0 1 5 0"/>',
  heart: '<path d="M12 20s-7.5-4.6-9.3-9A5 5 0 0 1 12 6.4 5 5 0 0 1 21.3 11C19.5 15.4 12 20 12 20Z"/>',
  cup: '<path d="M6 4h12l-1.6 15.2a1.6 1.6 0 0 1-1.6 1.3H9.2a1.6 1.6 0 0 1-1.6-1.3L6 4Z"/><path d="M6.8 9.5h10.4"/>',
  moon: '<path d="M19.5 15.5A8.5 8.5 0 1 1 8.5 4.5a7 7 0 0 0 11 11Z"/>',
  emote: '<circle cx="12" cy="12" r="8.5"/><circle cx="8.8" cy="10" r=".5" fill="currentColor"/><circle cx="15.2" cy="10" r=".5" fill="currentColor"/><path d="M8 14.5c1.1 1.5 2.4 2.2 4 2.2s2.9-.7 4-2.2"/>',
  lock: '<rect x="5.5" y="10.5" width="13" height="9.5" rx="2"/><path d="M8.5 10.5V7.8a3.5 3.5 0 0 1 7 0v2.7"/><circle cx="12" cy="15.2" r="1.4"/>',
  check: '<path d="m4.5 12.8 5 5L19.5 6.5"/>',
  alert: '<path d="M12 4 21.5 20h-19L12 4Z"/><path d="M12 10v4.5"/><circle cx="12" cy="17.2" r=".5" fill="currentColor"/>',
  play: '<path d="M7 4.8v14.4L19 12 7 4.8Z"/>',
  exit: '<path d="M14 4h4.5a1.5 1.5 0 0 1 1.5 1.5v13A1.5 1.5 0 0 1 18.5 20H14"/><path d="M3.5 12h11M10.5 7.5 15 12l-4.5 4.5"/>',
  sparkles: '<path d="M11 4l1.5 4.5L17 10l-4.5 1.5L11 16l-1.5-4.5L5 10l4.5-1.5L11 4Z"/><path d="M18.5 14.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8.8-2.2Z"/>',
  eye: '<path d="M2.8 12S6 5.5 12 5.5 21.2 12 21.2 12 18 18.5 12 18.5 2.8 12 2.8 12Z"/><circle cx="12" cy="12" r="3.2"/>',
  hand: '<path d="M8 12.5V6a1.6 1.6 0 0 1 3.2 0V5a1.6 1.6 0 0 1 3.2 0v1a1.6 1.6 0 0 1 3.2 0v7.5c0 4-2.6 7-6.3 7S6 17.8 4.6 14.6L3.4 12a1.7 1.7 0 0 1 3-1.6L8 12.5Z"/>',
  beer: '<path d="M6 5h11v13.5a1.5 1.5 0 0 1-1.5 1.5h-8A1.5 1.5 0 0 1 6 18.5V5Z"/><path d="M17 9h1.8a2.7 2.7 0 0 1 0 5.4H17M6 9.5h11"/>',
  cue: '<path d="M4 20 17.5 6.5"/><path d="m15.8 4.8 3.4 3.4-2 2-3.4-3.4 2-2Z"/><circle cx="5" cy="19" r="1.4"/>',
  table: '<rect x="3" y="7" width="18" height="9" rx="2"/><path d="M6 16v4M18 16v4"/><circle cx="6.5" cy="10.5" r="1"/><circle cx="17.5" cy="10.5" r="1"/><circle cx="12" cy="11.5" r="1.3"/>',
  felt: '<circle cx="12" cy="12" r="8.5"/><path d="M4.8 8.5c4.5 2 10 2 14.4 0M4.8 15.5c4.5-2 10-2 14.4 0"/>',
  scenario: '<circle cx="17.5" cy="6.5" r="2.8"/><path d="M3 20c3-4.5 6-6.5 9-6.5S18 15.5 21 20"/><path d="M3 20h18"/>',
  medal: '<circle cx="12" cy="14.5" r="5.5"/><path d="m8.8 9.8-2.3-6h4l1.5 3.4 1.5-3.4h4l-2.3 6"/><path d="m12 11.8.9 1.8 2 .3-1.4 1.4.3 2-1.8-1-1.8 1 .3-2-1.4-1.4 2-.3.9-1.8Z"/>',
  star: '<path d="m12 3.8 2.5 5.2 5.7.8-4.1 4 1 5.7-5.1-2.7-5.1 2.7 1-5.7-4.1-4 5.7-.8L12 3.8Z"/>',
  users: '<circle cx="9" cy="8.5" r="3.6"/><path d="M2.8 20c.9-3.2 3.2-4.8 6.2-4.8s5.3 1.6 6.2 4.8"/><path d="M15.5 5.3a3.6 3.6 0 0 1 0 6.4M18.3 15.5c1.5.7 2.5 2.2 2.9 4.5"/>',
  refresh: '<path d="M20 12a8 8 0 1 1-2.3-5.7"/><path d="M20.5 3.5v4h-4"/>',
  umbrella: '<path d="M12 3a8.5 8.5 0 0 1 8.5 8.5H3.5A8.5 8.5 0 0 1 12 3Z"/><path d="M12 11.5V19a2.2 2.2 0 0 0 4.4 0"/>',
  dice: '<rect x="4" y="4" width="16" height="16" rx="3.5"/><circle cx="8.5" cy="8.5" r=".7" fill="currentColor"/><circle cx="15.5" cy="8.5" r=".7" fill="currentColor"/><circle cx="12" cy="12" r=".7" fill="currentColor"/><circle cx="8.5" cy="15.5" r=".7" fill="currentColor"/><circle cx="15.5" cy="15.5" r=".7" fill="currentColor"/>',
  flag: '<path d="M5 21V4"/><path d="M5 4.5c4-2 7 2 12 0v8c-5 2-8-2-12 0"/>',
  wifi: '<path d="M3 10a13 13 0 0 1 18 0M6 13.5a8.5 8.5 0 0 1 12 0M9 17a4 4 0 0 1 6 0"/><circle cx="12" cy="19.8" r=".7" fill="currentColor"/>',
};
export const ICON_NAMES = Object.keys(P);
export function icon(name, cls = '') {
  const body = P[name] || P.star;
  return `<svg class="ic ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${body}</svg>`;
}

/* ---- Formas originais do kit (CC0) em SVG inline ----
   Geometria idêntica aos SVG do pacote (viewBox e traços 8 + núcleo 3),
   sem o filtro de glow e sem o comentário do estúdio; cor via
   currentColor e núcleo claro fixo, como no original. */
const core = '#effeff';
export function kitToggle(on) {
  const cx = on ? 260 : 100;
  const knob = on
    ? `<circle cx="${cx}" cy="100" r="32" fill="currentColor"/><circle cx="${cx}" cy="100" r="32" fill="${core}" fill-opacity="0.45"/>`
    : `<circle cx="${cx}" cy="100" r="32" fill="none" stroke="currentColor" stroke-width="8"/><circle cx="${cx}" cy="100" r="32" fill="none" stroke="${core}" stroke-width="3"/>`;
  return `<svg class="kit-toggle" viewBox="0 0 360 200" aria-hidden="true" focusable="false"><rect x="50" y="50" width="260" height="100" rx="50" fill="none" stroke="currentColor" stroke-width="8"/><rect x="50" y="50" width="260" height="100" rx="50" fill="none" stroke="${core}" stroke-width="3"/>${knob}</svg>`;
}
export function kitCheckbox(on) {
  const tick = on
    ? `<path d="M80 122 L110 152 L162 92" fill="none" stroke="currentColor" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/><path d="M80 122 L110 152 L162 92" fill="none" stroke="${core}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`
    : '';
  return `<svg class="kit-check" viewBox="0 0 240 240" aria-hidden="true" focusable="false"><rect x="50" y="50" width="140" height="140" rx="22" fill="none" stroke="currentColor" stroke-width="8"/><rect x="50" y="50" width="140" height="140" rx="22" fill="none" stroke="${core}" stroke-width="3"/>${tick}</svg>`;
}
export function kitRadio(on) {
  const dot = on
    ? `<circle cx="120" cy="120" r="34" fill="currentColor"/><circle cx="120" cy="120" r="34" fill="${core}" fill-opacity="0.45"/>`
    : '';
  return `<svg class="kit-radio" viewBox="0 0 240 240" aria-hidden="true" focusable="false"><circle cx="120" cy="120" r="70" fill="none" stroke="currentColor" stroke-width="8"/><circle cx="120" cy="120" r="70" fill="none" stroke="${core}" stroke-width="3"/>${dot}</svg>`;
}
/* Barra contínua a partir da geometria de bar-* do kit (moldura
   900×180, preenchimento interno com largura proporcional — o kit só
   traz 0/25/50/75/100 estáticos; aqui o % é qualquer). */
export function kitBar(pct, cls = '') {
  const p = Math.max(0, Math.min(100, pct));
  const w = Math.round(772 * p / 100);
  const fill = w > 0
    ? `<rect x="64" y="74" width="${w}" height="32" rx="16" fill="currentColor"/><rect x="64" y="74" width="${w}" height="32" rx="16" fill="${core}" fill-opacity="0.45"/>`
    : '';
  return `<svg class="kit-bar ${cls}" viewBox="0 0 900 180" preserveAspectRatio="none" aria-hidden="true" focusable="false"><rect x="50" y="60" width="800" height="60" rx="30" fill="none" stroke="currentColor" stroke-width="8"/><rect x="50" y="60" width="800" height="60" rx="30" fill="none" stroke="${core}" stroke-width="3"/>${fill}</svg>`;
}
