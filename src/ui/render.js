// City Empire — renderização isométrica em Canvas 2D (sem assets externos)
// Melhoria de gráficos (pós-1.25, aguardando aprovação visual): paleta com
// gradientes, fachadas detalhadas, calçadas, terreno com variação, céu com
// sol/vinheta e culling de viewport. Só camada visual: nenhuma regra muda.
import { BUILDINGS, REGIONS, CITY_THEMES } from '../data/buildings.js';
import { isReady, regionAt, isRegionUnlocked } from '../core/sim.js';
import { ERA_PALETTES } from '../core/world.js';
import { futureVisual } from '../core/future.js';

export const TILE_W = 72;
export const TILE_H = 36;

export function isoToWorld(x, y) {
  return { x: (x - y) * (TILE_W / 2), y: (x + y) * (TILE_H / 2) };
}

export function worldToTile(wx, wy) {
  const x = (wx / (TILE_W / 2) + wy / (TILE_H / 2)) / 2;
  const y = (wy / (TILE_H / 2) - wx / (TILE_W / 2)) / 2;
  return { x: Math.floor(x), y: Math.floor(y) };
}

// Nível de detalhe visual por zoom/qualidade (testável): longe ou no modo
// Economia desenha o essencial; perto e em qualidade alta, o detalhe fino.
export function visualDetailLevel(zoom, quality) {
  if (quality === 'baixa' || zoom < 0.55) return 0;
  if (quality === 'media') return zoom >= 1.25 ? 2 : 1;
  return zoom >= 0.9 ? 2 : 1;
}

// Hash determinístico 0..1 (variação visual estável entre quadros/saves).
export function gfxHash(a, b, c = 0) {
  let h = Math.imul((a | 0) + 374761393, 668265263)
    ^ Math.imul((b | 0) + 2246822519, 3266489917)
    ^ Math.imul((c | 0) + 3266489917, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function gfxRgb(color) {
  if (typeof color !== 'string') return [204, 204, 204];
  if (color[0] === '#') {
    const n = parseInt(color.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  const m = color.match(/[\d.]+/g);
  return m ? [Number(m[0]), Number(m[1]), Number(m[2])] : [204, 204, 204];
}
function gfxCss(r, g, b, a = 1) {
  return `rgba(${Math.round(r)},${Math.round(g)},${Math.round(b)},${a})`;
}
const gfxColorCache = new Map();
// Mistura duas cores (t=0 → a, t=1 → b), com alfa opcional.
export function gfxMix(a, b, t, alpha = 1) {
  const key = a + '>' + b + '|' + t.toFixed(2) + '|' + alpha;
  let v = gfxColorCache.get(key);
  if (!v) {
    if (gfxColorCache.size > 600) gfxColorCache.clear();
    const ca = gfxRgb(a); const cb = gfxRgb(b);
    v = gfxCss(ca[0] + (cb[0] - ca[0]) * t, ca[1] + (cb[1] - ca[1]) * t,
      ca[2] + (cb[2] - ca[2]) * t, alpha);
    gfxColorCache.set(key, v);
  }
  return v;
}
function shade(color, f) {
  const key = color + '|' + f.toFixed(3);
  let v = gfxColorCache.get(key);
  if (!v) {
    if (gfxColorCache.size > 600) gfxColorCache.clear();
    const c = gfxRgb(color);
    v = gfxCss(Math.min(255, c[0] * f), Math.min(255, c[1] * f),
      Math.min(255, c[2] * f));
    gfxColorCache.set(key, v);
  }
  return v;
}

function diamond(ctx, cx, cy, w, h) {
  ctx.beginPath();
  ctx.moveTo(cx, cy - h / 2);
  ctx.lineTo(cx + w / 2, cy);
  ctx.lineTo(cx, cy + h / 2);
  ctx.lineTo(cx - w / 2, cy);
  ctx.closePath();
}
function poly(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
}
const lerpPt = (p, q, t) => ({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t });

// Cache de gradientes verticais por cor/altura (evita recriar a cada quadro).
const gfxGradCache = new Map();
function gfxFaceGrad(ctx, color, yTop, yBot, light) {
  const key = `${color}|${light}|${Math.round((yBot - yTop) / 24)}`;
  let stops = gfxGradCache.get(key);
  if (!stops) {
    if (gfxGradCache.size > 240) gfxGradCache.clear();
    stops = [shade(color, light * 1.10), shade(color, light * 0.92)];
    gfxGradCache.set(key, stops);
  }
  const g = ctx.createLinearGradient(0, yTop, 0, yBot);
  g.addColorStop(0, stops[0]);
  g.addColorStop(1, stops[1]);
  return g;
}

function drawTree(ctx, cx, cy, s, seed = 0) {
  // sombra suave
  ctx.fillStyle = 'rgba(20,60,30,0.22)';
  ctx.beginPath(); ctx.ellipse(cx + 3 * s, cy + 2 * s, 11 * s, 4 * s, 0, 0, Math.PI * 2); ctx.fill();
  // tronco afunilado
  ctx.fillStyle = '#7c4a26';
  ctx.beginPath();
  ctx.moveTo(cx - 2.4 * s, cy + 1 * s); ctx.lineTo(cx - 1.2 * s, cy - 9 * s);
  ctx.lineTo(cx + 1.2 * s, cy - 9 * s); ctx.lineTo(cx + 2.4 * s, cy + 1 * s);
  ctx.closePath(); ctx.fill();
  const pine = gfxHash(seed, 77) > 0.72;
  if (pine) {
    for (let i = 0; i < 3; i++) {
      const w = (15 - i * 3.4) * s; const y = cy - (8 + i * 7) * s;
      ctx.fillStyle = ['#1e7a3c', '#23934a', '#2cab57'][i];
      ctx.beginPath();
      ctx.moveTo(cx - w, y); ctx.lineTo(cx, y - 13 * s); ctx.lineTo(cx + w, y);
      ctx.closePath(); ctx.fill();
    }
    return;
  }
  const greens = ['#1f8a3d', '#27a34a', '#35bd5c'];
  const blobs = [[0, -17, 10.5], [-6.5, -12, 7.5], [6.5, -12, 7.5], [0, -11, 8]];
  blobs.forEach(([dx, dy, r], i) => {
    ctx.fillStyle = greens[Math.min(2, i)];
    ctx.beginPath(); ctx.arc(cx + dx * s, cy + dy * s, r * s, 0, Math.PI * 2); ctx.fill();
  });
  // brilho do sol na copa
  ctx.fillStyle = 'rgba(255,255,220,0.35)';
  ctx.beginPath(); ctx.arc(cx - 3.5 * s, cy - 20 * s, 4.2 * s, 0, Math.PI * 2); ctx.fill();
  if (gfxHash(seed, 78) > 0.55) { // frutinhas/flores
    ctx.fillStyle = '#ff8fab';
    for (let i = 0; i < 4; i++) {
      const a = gfxHash(seed, 80 + i) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * 7 * s, cy - 15 * s + Math.sin(a) * 5 * s, 1.5 * s, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawLamp(ctx, cx, cy, lit) {
  ctx.strokeStyle = '#4a5568'; ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx, cy - 17); ctx.stroke();
  ctx.fillStyle = lit ? '#ffe066' : '#e8f4ff';
  ctx.beginPath(); ctx.arc(cx, cy - 19, 3.2, 0, Math.PI * 2); ctx.fill();
  if (lit) {
    ctx.fillStyle = 'rgba(255,224,102,0.28)';
    ctx.beginPath(); ctx.arc(cx, cy - 19, 8, 0, Math.PI * 2); ctx.fill();
  }
}

let activeTheme = null; // definido em drawScene (CITY_THEMES[0] na 1ª chamada)
let activeWindowColor = 'rgba(70,130,190,0.85)';
let activeDetail = 1;
let activeEraIndex = 1;
let activeZoom = 1;
let activeLod = false;
let gfxSkyCache = { key: '', canvas: null };
let gfxVignetteCache = { key: '', canvas: null };

// Caixa isométrica detalhada: footprint size x size, altura h (px de mundo).
function drawBox(ctx, b, def, h, alpha) {
  const size = def.size;
  const top = isoToWorld(b.x, b.y);
  const right = isoToWorld(b.x + size, b.y);
  const bottom = isoToWorld(b.x + size, b.y + size);
  const left = isoToWorld(b.x, b.y + size);
  const cx = (top.x + bottom.x) / 2, cy = (top.y + bottom.y) / 2;
  const inset = 0.13;
  const shrink = (p) => ({ x: cx + (p.x - cx) * (1 - inset), y: cy + (p.y - cy) * (1 - inset) });
  const T = shrink(top), R = shrink(right), B = shrink(bottom), L = shrink(left);
  const seed = (b.id || 0) * 31 + b.x * 7 + b.y * 13;
  const detail = activeDetail;
  const base = def.color.startsWith('#') ? def.color : '#cccccc';
  // variação sutil de tom por prédio (rua menos "clonada")
  const tone = 0.96 + gfxHash(seed, 1) * 0.09;
  const wall = shade(base, tone);
  const roofBase = activeTheme && activeTheme.id !== 'classico' ? activeTheme.roofTint : def.roof;

  if (alpha < 1) { ctx.save(); ctx.globalAlpha = alpha; }
  // calçada/praça sob o prédio (quarteirão urbano)
  if (!activeLod) {
    ctx.fillStyle = 'rgba(233,226,210,0.95)';
    diamond(ctx, cx, cy, TILE_W * size * 1.0, TILE_H * size * 1.0); ctx.fill();
    ctx.strokeStyle = 'rgba(160,150,130,0.55)'; ctx.lineWidth = 1; ctx.stroke();
  }
  if (detail >= 2) { // juntas da calçada
    ctx.strokeStyle = 'rgba(170,160,140,0.4)';
    ctx.beginPath();
    ctx.moveTo(cx - TILE_W * size * 0.25, cy - TILE_H * size * 0.25);
    ctx.lineTo(cx + TILE_W * size * 0.25, cy + TILE_H * size * 0.25);
    ctx.moveTo(cx + TILE_W * size * 0.25, cy - TILE_H * size * 0.25);
    ctx.lineTo(cx - TILE_W * size * 0.25, cy + TILE_H * size * 0.25);
    ctx.stroke();
  }
  // sombra suave projetada (duas camadas)
  if (detail >= 2) {
    ctx.fillStyle = 'rgba(15,45,25,0.16)';
    diamond(ctx, cx + 7, cy + 6, TILE_W * size * 0.98, TILE_H * size * 0.98); ctx.fill();
  }
  ctx.fillStyle = 'rgba(15,45,25,0.18)';
  diamond(ctx, cx + 4, cy + 4, TILE_W * size * 0.92, TILE_H * size * 0.92); ctx.fill();

  const faceL = [{ x: L.x, y: L.y - h }, { x: B.x, y: B.y - h }, B, L];
  const faceR = [{ x: B.x, y: B.y - h }, { x: R.x, y: R.y - h }, R, B];
  // faces com gradiente vertical (luz do céu em cima, base mais escura)
  ctx.fillStyle = detail >= 2 ? gfxFaceGrad(ctx, wall, cy - h, cy, 0.80) : shade(wall, 0.80);
  poly(ctx, faceL); ctx.fill();
  ctx.fillStyle = detail >= 2 ? gfxFaceGrad(ctx, wall, cy - h, cy, 1.02) : wall;
  poly(ctx, faceR); ctx.fill();
  // contorno suave para definição cartoon
  if (detail >= 2) {
    ctx.strokeStyle = 'rgba(40,35,60,0.20)'; ctx.lineWidth = 1;
    poly(ctx, faceL); ctx.stroke();
    poly(ctx, faceR); ctx.stroke();
  }
  // aresta central iluminada
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.beginPath(); ctx.moveTo(B.x, B.y - h); ctx.lineTo(B.x, B.y); ctx.stroke();

  // ----- janelas com moldura, vidro variado e peitoril -----
  const floors = Math.min(activeLod ? 4 : 99, Math.max(1, Math.round(h / 22)));
  const cols = size >= 2 && detail >= 2 ? [0.22, 0.5, 0.78] : [0.3, 0.64];
  const night = activeEraIndex >= 6;
  const winFrame = [], winLit = [], winGlass = [], winRefl = [];
  for (let f = 0; f < floors; f++) {
    const wy = -h + 9 + f * 20;
    if (wy > -14) break;
    const groundFloor = wy > -34;
    for (const [face, p, q] of [['L', L, B], ['R', B, R]]) {
      for (let ci = 0; ci < cols.length; ci++) {
        const t = cols[ci];
        const px = p.x + (q.x - p.x) * t;
        const py = p.y + (q.y - p.y) * t + wy;
        const lit = gfxHash(seed, f * 10 + ci + (face === 'R' ? 5 : 0)) > (night ? 0.35 : 0.78);
        const glass = lit ? '#ffd95e' : activeWindowColor;
        if (detail >= 2) winFrame.push([px - 4, py - 1, 8, 11]);
        (lit ? winLit : winGlass).push([px - 3, py, 6, 9]);
        if (detail >= 2) winRefl.push([px, py]);
        // varanda em moradias (detalhe fino, andares acima do térreo)
        if (detail >= 2 && def.category === 'Residencial' && !groundFloor
          && gfxHash(seed, 50 + f) > 0.45) {
          ctx.fillStyle = 'rgba(120,90,70,0.9)';
          ctx.fillRect(px - 6, py + 11, 12, 2);
          ctx.strokeStyle = 'rgba(90,70,55,0.8)'; ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(px - 6, py + 11); ctx.lineTo(px - 6, py + 6);
          ctx.moveTo(px + 6, py + 11); ctx.lineTo(px + 6, py + 6);
          ctx.moveTo(px - 6, py + 6); ctx.lineTo(px + 6, py + 6);
          ctx.stroke();
        }
      }
    }
  }

  // janelas desenhadas em lote por cor (moldura → vidro → reflexo)
  const fillRects = (rects, color) => {
    if (!rects.length) return;
    ctx.fillStyle = color;
    ctx.beginPath();
    for (const [rx, ry, rw, rh] of rects) ctx.rect(rx, ry, rw, rh);
    ctx.fill();
  };
  fillRects(winFrame, 'rgba(255,255,255,0.85)');
  fillRects(winGlass, activeWindowColor);
  fillRects(winLit, '#ffd95e');
  if (winRefl.length) {
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.beginPath();
    for (const [px, py] of winRefl) {
      ctx.moveTo(px - 3, py + 9); ctx.lineTo(px + 1, py);
      ctx.lineTo(px + 3, py); ctx.lineTo(px - 1, py + 9);
      ctx.closePath();
    }
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath();
    for (const [px, py] of winRefl) ctx.rect(px - 4, py + 10, 8, 1.6);
    ctx.fill();
  }

  // ----- térreo comercial: vitrine + placa colorida -----
  if (def.category === 'Comercial' && detail >= 1 && !activeLod) {
    for (const [p, q] of [[L, B], [B, R]]) {
      const a = lerpPt(p, q, 0.14), c2 = lerpPt(p, q, 0.86);
      ctx.fillStyle = night ? 'rgba(255,214,110,0.95)' : 'rgba(140,210,245,0.92)';
      poly(ctx, [{ x: a.x, y: a.y - 15 }, { x: c2.x, y: c2.y - 15 }, c2, a]); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 1.4;
      for (const t of [0.14, 0.38, 0.62, 0.86]) {
        const m = lerpPt(p, q, t);
        ctx.beginPath(); ctx.moveTo(m.x, m.y - 15); ctx.lineTo(m.x, m.y); ctx.stroke();
      }
      // placa
      if (!activeLod) { ctx.fillStyle = shade(roofBase, 1.0);
      poly(ctx, [{ x: a.x, y: a.y - 22 }, { x: c2.x, y: c2.y - 22 },
        { x: c2.x, y: c2.y - 16 }, { x: a.x, y: a.y - 16 }]); ctx.fill(); }
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      for (let i = 0; i < (detail >= 2 ? 4 : 0); i++) {
        const m = lerpPt(a, c2, 0.18 + i * 0.21);
        ctx.beginPath(); ctx.arc(m.x, m.y - 19, 1.7, 0, Math.PI * 2); ctx.fill();
      }
    }
  }

  // faixa decorativa por nível + plinto
  if (b.level >= 3) {
    ctx.fillStyle = b.level >= 4 ? '#ffd43b' : 'rgba(255,255,255,0.55)';
    poly(ctx, [{ x: L.x, y: L.y - h + 12 }, { x: B.x, y: B.y - h + 12 },
      { x: B.x, y: B.y - h + 17 }, { x: L.x, y: L.y - h + 17 }]); ctx.fill();
    poly(ctx, [{ x: B.x, y: B.y - h + 12 }, { x: R.x, y: R.y - h + 12 },
      { x: R.x, y: R.y - h + 17 }, { x: B.x, y: B.y - h + 17 }]); ctx.fill();
  }
  if (b.level >= 4) {
    ctx.fillStyle = 'rgba(90,70,50,0.55)';
    poly(ctx, [{ x: L.x, y: L.y - 5 }, { x: B.x, y: B.y - 5 }, B, L]); ctx.fill();
    poly(ctx, [{ x: B.x, y: B.y - 5 }, { x: R.x, y: R.y - 5 }, R, B]); ctx.fill();
  }

  // porta conforme rotação + degrau e caminho
  const rot = ((b.rotation || 0) % 4 + 4) % 4;
  const doorPos = [lerpPt(L, B, 0.82), lerpPt(L, B, 0.3), lerpPt(B, R, 0.7), lerpPt(B, R, 0.18)][rot];
  ctx.fillStyle = 'rgba(200,190,170,0.9)';
  ctx.beginPath(); ctx.ellipse(doorPos.x, doorPos.y + 2, 8, 3, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#6b4a2b';
  ctx.beginPath();
  ctx.moveTo(doorPos.x - 5, doorPos.y); ctx.lineTo(doorPos.x - 5, doorPos.y - 15);
  ctx.quadraticCurveTo(doorPos.x, doorPos.y - 20, doorPos.x + 5, doorPos.y - 15);
  ctx.lineTo(doorPos.x + 5, doorPos.y); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.fillRect(doorPos.x - 3.4, doorPos.y - 14, 2.2, 12);
  ctx.fillStyle = '#ffd43b';
  ctx.beginPath(); ctx.arc(doorPos.x + 2.5, doorPos.y - 7, 1.4, 0, Math.PI * 2); ctx.fill();
  // bandeirinha no canto da rotação
  const corner = [B, L, R, T][rot];
  if (!activeLod) {
  ctx.strokeStyle = '#5a4632'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(corner.x, corner.y - h); ctx.lineTo(corner.x, corner.y - h - 12); ctx.stroke();
  ctx.fillStyle = ['#e03131', '#1971c2', '#2b8a3e', '#f08c00'][rot];
  ctx.beginPath();
  ctx.moveTo(corner.x, corner.y - h - 12); ctx.lineTo(corner.x + 9, corner.y - h - 9);
  ctx.lineTo(corner.x, corner.y - h - 6); ctx.closePath(); ctx.fill();
  }

  // ----- telhado -----
  const roofPts = [{ x: T.x, y: T.y - h }, { x: R.x, y: R.y - h },
    { x: B.x, y: B.y - h }, { x: L.x, y: L.y - h }];
  if (def.shape === 'house') {
    const peakY = cy - h - 15 - b.level * 2;
    // águas do telhado com gradiente + cumeeira
    ctx.fillStyle = detail >= 2 ? gfxFaceGrad(ctx, roofBase, peakY, cy - h, 1.14) : shade(roofBase, 1.12);
    poly(ctx, [{ x: L.x, y: L.y - h }, { x: cx, y: peakY }, { x: B.x, y: B.y - h }]); ctx.fill();
    ctx.fillStyle = detail >= 2 ? gfxFaceGrad(ctx, roofBase, peakY, cy - h, 0.86) : shade(roofBase, 0.88);
    poly(ctx, [{ x: B.x, y: B.y - h }, { x: cx, y: peakY }, { x: R.x, y: R.y - h }]); ctx.fill();
    ctx.strokeStyle = 'rgba(60,30,20,0.35)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(L.x, L.y - h); ctx.lineTo(cx, peakY); ctx.lineTo(R.x, R.y - h); ctx.stroke();
    if (detail >= 2) { // telhas: linhas seguindo as águas
      ctx.strokeStyle = 'rgba(0,0,0,0.14)'; ctx.lineWidth = 1;
      for (const t of [0.33, 0.66]) {
        const a = lerpPt({ x: L.x, y: L.y - h }, { x: cx, y: peakY }, t);
        const c2 = lerpPt({ x: B.x, y: B.y - h }, { x: cx, y: peakY }, t);
        const d = lerpPt({ x: R.x, y: R.y - h }, { x: cx, y: peakY }, t);
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(c2.x, c2.y); ctx.lineTo(d.x, d.y); ctx.stroke();
      }
      // chaminézinha de casa
      if (gfxHash(seed, 9) > 0.4) {
        ctx.fillStyle = '#a9714b';
        ctx.fillRect(cx + 9, peakY + 2, 6, 11);
        ctx.fillStyle = '#8a5a33'; ctx.fillRect(cx + 8, peakY, 8, 3);
      }
    }
  } else {
    ctx.fillStyle = detail >= 2 ? gfxFaceGrad(ctx, roofBase, cy - h - 18, cy - h + 18, 1.05) : roofBase;
    poly(ctx, roofPts); ctx.fill();
    ctx.strokeStyle = 'rgba(40,35,60,0.22)'; ctx.lineWidth = 1.2;
    poly(ctx, roofPts); ctx.stroke();
    if (detail >= 1 && !activeLod) {
      // platibanda interna (losango menor) + equipamento de telhado
      const inner = roofPts.map((p) => ({ x: cx + (p.x - cx) * 0.72, y: (cy - h) + (p.y - (cy - h)) * 0.72 }));
      ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2;
      poly(ctx, inner); ctx.stroke();
      if (detail >= 2 && gfxHash(seed, 11) > 0.35) {
        const ax = cx + (gfxHash(seed, 12) - 0.5) * 26 * size;
        const ay = cy - h + (gfxHash(seed, 13) - 0.5) * 10 * size;
        ctx.fillStyle = 'rgba(210,218,228,0.95)';
        ctx.fillRect(ax - 6, ay - 6, 12, 7);
        ctx.fillStyle = 'rgba(120,135,155,0.9)';
        ctx.beginPath(); ctx.arc(ax, ay - 2.5, 2.6, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
  if (alpha < 1) ctx.restore();
  return { cx, cy, topY: cy - h };
}

function drawBuilding(ctx, b, now, timeMs, fx = { animations: true, quality: 'alta' }) {
  const def = BUILDINGS[b.type];
  if (!def) return;
  const center = isoToWorld(b.x + def.size / 2, b.y + def.size / 2);
  const constructing = !isReady(b, now);
  const alpha = constructing ? 0.6 : 1;
  const h = def.height + (b.level - 1) * 14;
  const detail = activeDetail;

  if (def.shape === 'park') {
    ctx.save(); ctx.globalAlpha = alpha;
    // gramado com variação + caminho em cruz + lago
    ctx.fillStyle = '#5ecb6e';
    diamond(ctx, center.x, center.y, TILE_W * 0.96, TILE_H * 0.96); ctx.fill();
    ctx.strokeStyle = 'rgba(30,110,50,0.35)'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.strokeStyle = 'rgba(240,230,200,0.95)'; ctx.lineWidth = 7; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(center.x - 26, center.y + 13); ctx.lineTo(center.x + 26, center.y - 13);
    ctx.moveTo(center.x - 26, center.y - 13); ctx.lineTo(center.x + 26, center.y + 13);
    ctx.stroke();
    ctx.lineCap = 'butt';
    if (b.level >= 2) {
      ctx.fillStyle = '#5cc8f5';
      ctx.beginPath(); ctx.ellipse(center.x + 13, center.y + 6, 11, 5.5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.beginPath(); ctx.ellipse(center.x + 9, center.y + 4, 4.5, 2, -0.4, 0, Math.PI * 2); ctx.fill();
    }
    const rot = ((b.rotation || 0) % 4 + 4) % 4;
    const rp = (dx, dy) => {
      const p = [[dx, dy], [-dy * 2, dx / 2], [-dx, -dy], [dy * 2, -dx / 2]][rot];
      return [center.x + p[0], center.y + p[1]];
    };
    let [tx, ty] = rp(-15, 0); drawTree(ctx, tx, ty, 1.05, b.id || 1);
    [tx, ty] = rp(15, -6); drawTree(ctx, tx, ty, 0.85, (b.id || 1) + 5);
    if (!activeLod) { [tx, ty] = rp(-2, 10); drawTree(ctx, tx, ty, 0.7, (b.id || 1) + 9); }
    if (b.level >= 3) { [tx, ty] = rp(2, -10); drawTree(ctx, tx, ty, 0.95, (b.id || 1) + 13); }
    const [bx, by] = rp(0, 8);
    ctx.fillStyle = '#b06a35';
    if (rot % 2 === 0) { ctx.fillRect(bx - 8, by - 3, 16, 3); ctx.fillRect(bx - 8, by + 1, 16, 2.4); }
    else { ctx.fillRect(bx - 2, by - 7, 4, 13); }
    // canteiros de flores coloridas
    const flowerColors = ['#ff6b9d', '#ffd43b', '#ff8787', '#b197fc'];
    for (let i = 0; i < (activeLod ? 0 : detail >= 1 ? 8 : 3); i++) {
      const fx2 = center.x + (gfxHash(b.id || 1, 100 + i) - 0.5) * 52;
      const fy2 = center.y + (gfxHash(b.id || 1, 120 + i) - 0.5) * 24;
      ctx.fillStyle = flowerColors[i % flowerColors.length];
      ctx.beginPath(); ctx.arc(fx2, fy2, 2.3, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff3bf';
      ctx.beginPath(); ctx.arc(fx2, fy2, 0.9, 0, Math.PI * 2); ctx.fill();
    }
    if (detail >= 2) drawLamp(ctx, center.x - 24, center.y + 4, activeEraIndex >= 6);
    ctx.restore();
  } else {
    const info = drawBox(ctx, b, def, h, alpha);
    ctx.save(); ctx.globalAlpha = alpha;
    if (b.type === 'prefeitura') {
      // colunas da fachada + cúpula com gradiente + bandeira ondulando
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      for (const t of [0.25, 0.5, 0.75]) {
        const px = info.cx + (t - 0.5) * TILE_W * def.size * 0.58;
        ctx.fillRect(px - 2.5, info.cy - 30, 5, 28);
      }
      const dome = ctx.createLinearGradient(0, info.topY - 22, 0, info.topY);
      dome.addColorStop(0, '#a5d8ff'); dome.addColorStop(1, '#4dabf7');
      ctx.fillStyle = dome;
      ctx.strokeStyle = '#1971c2'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(info.cx, info.topY - 2, 17, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.beginPath(); ctx.ellipse(info.cx - 6, info.topY - 13, 5, 8, 0.5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#5a4632'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(info.cx, info.topY - 19); ctx.lineTo(info.cx, info.topY - 36); ctx.stroke();
      const wave = fx.animations ? Math.sin(timeMs / 300) * 2 : 0;
      ctx.fillStyle = '#e03131';
      ctx.beginPath();
      ctx.moveTo(info.cx, info.topY - 34);
      ctx.quadraticCurveTo(info.cx + 8, info.topY - 33 + wave, info.cx + 15, info.topY - 30 + wave);
      ctx.quadraticCurveTo(info.cx + 8, info.topY - 28 + wave, info.cx, info.topY - 26);
      ctx.closePath(); ctx.fill();
    } else if (def.detail === 'chimney') {
      ctx.fillStyle = '#9c6b4f';
      ctx.fillRect(info.cx + 10, info.topY - 26, 9, 26);
      ctx.fillStyle = '#7c5238'; ctx.fillRect(info.cx + 9, info.topY - 28, 11, 4);
      for (let i = 0; i < (fx.animations && detail >= 1 ? 4 : 0); i++) {
        const t = ((timeMs / 1400) + i / 4) % 1;
        ctx.fillStyle = `rgba(255,255,255,${0.75 * (1 - t)})`;
        ctx.beginPath();
        ctx.arc(info.cx + 14 + t * 16, info.topY - 32 - t * 30, 4 + t * 8, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (def.detail === 'awning') {
      const rot = ((b.rotation || 0) % 4 + 4) % 4;
      const offX = [-4, -20, 12, -4][rot];
      const offY = [0, -6, -6, -14][rot];
      for (let i = 0; i < 5; i++) {
        ctx.fillStyle = i % 2 ? '#ffffff' : '#e04b5a';
        const x0 = info.cx + offX - 20 + i * 8;
        ctx.beginPath();
        ctx.moveTo(x0, info.cy - 19 + offY); ctx.lineTo(x0 + 8, info.cy - 15 + offY);
        ctx.lineTo(x0 + 8, info.cy - 8 + offY);
        ctx.quadraticCurveTo(x0 + 4, info.cy - 5 + offY, x0, info.cy - 8 + offY);
        ctx.closePath(); ctx.fill();
      }
    } else if (def.detail === 'cross') {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(info.cx, info.topY + 14, 11, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#e04b5a';
      const y = info.topY + 14;
      ctx.fillRect(info.cx - 3, y - 8, 6, 16);
      ctx.fillRect(info.cx - 8, y - 3, 16, 6);
    } else if (def.detail === 'solar') {
      for (let i = -1; i <= 1; i++) {
        const px = info.cx + i * 22;
        const g = ctx.createLinearGradient(px - 10, info.topY + 8, px + 10, info.topY - 6);
        g.addColorStop(0, '#1c7ed6'); g.addColorStop(0.5, '#74c0fc'); g.addColorStop(1, '#1864ab');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(px - 10, info.topY + 8); ctx.lineTo(px, info.topY - 5);
        ctx.lineTo(px + 10, info.topY + 8); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 1; ctx.stroke();
      }
    } else if (detail >= 1 && activeZoom >= 0.72) {
      // ícone do edifício em selo branco no telhado (some de longe: menos ruído)
      const big = ['obelisk', 'statue', 'clocktower', 'tower', 'watertower'].includes(def.detail);
      const r = big ? 14 : 11;
      const iy = info.topY - (big ? 16 : 10);
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.strokeStyle = 'rgba(40,60,90,0.18)'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(info.cx, iy, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.font = `${big ? 19 : 15}px sans-serif`; ctx.textAlign = 'center';
      ctx.fillText(def.emoji, info.cx, iy + (big ? 7 : 5.5));
      if (b.level >= 5) {
        const blink = fx.animations && Math.sin(timeMs / 300) > 0;
        ctx.fillStyle = blink ? '#ff4757' : '#ffa8b3';
        ctx.beginPath(); ctx.arc(info.cx + r - 2, iy - r + 2, 3.2, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.restore();
  }

  if (b.level > 1 && !constructing && detail >= 1 && activeZoom >= 0.72) {
    ctx.font = '10px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('⭐'.repeat(Math.min(b.level - 1, 4)), center.x, center.y - h - 30);
  }

  if (constructing) {
    const halfW = TILE_W * def.size * 0.42;
    ctx.strokeStyle = 'rgba(150,105,60,0.85)'; ctx.lineWidth = 2;
    for (const sx of [-halfW, 0, halfW]) {
      ctx.beginPath(); ctx.moveTo(center.x + sx, center.y + 6); ctx.lineTo(center.x + sx, center.y - h - 8); ctx.stroke();
    }
    for (const fy of [0.25, 0.55, 0.85]) {
      const yy = center.y + 6 - (h + 14) * fy;
      ctx.beginPath(); ctx.moveTo(center.x - halfW, yy + 5); ctx.lineTo(center.x + halfW, yy - 5); ctx.stroke();
    }
    if (detail >= 1) { // guindaste
      const topY = center.y - h - 34;
      ctx.strokeStyle = '#e8a13a'; ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(center.x + halfW + 8, center.y + 8); ctx.lineTo(center.x + halfW + 8, topY);
      ctx.lineTo(center.x - halfW - 4, topY);
      ctx.stroke();
      ctx.lineWidth = 1.4; ctx.strokeStyle = 'rgba(90,70,40,0.8)';
      const hookX = center.x - halfW * 0.3 + (fx.animations ? Math.sin(timeMs / 1600) * 8 : 0);
      ctx.beginPath(); ctx.moveTo(hookX, topY); ctx.lineTo(hookX, topY + 20); ctx.stroke();
      ctx.fillStyle = '#b08968'; ctx.fillRect(hookX - 6, topY + 20, 12, 8);
    }
    ctx.fillStyle = 'rgba(210,190,160,0.5)';
    for (let i = 0; i < (fx.animations && detail >= 2 ? 4 : 0); i++) {
      const t = ((timeMs / 1100) + i / 4 + (b.id || 0) * 0.17) % 1;
      ctx.beginPath();
      ctx.arc(center.x - halfW + t * halfW * 2, center.y + 8 - t * 14, 3 + t * 6, 0, Math.PI * 2);
      ctx.fill();
    }
    const total = Math.max(1, b.readyAt - b.placedAt);
    const frac = Math.min(1, Math.max(0, 1 - (b.readyAt - now) / total));
    const remaining = Math.max(0, Math.ceil((b.readyAt - now) / 1000));
    const bw = 46;
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath(); ctx.roundRect(center.x - bw / 2, center.y - h - 34, bw, 9, 4); ctx.fill();
    ctx.fillStyle = '#ffd43b';
    ctx.beginPath(); ctx.roundRect(center.x - bw / 2 + 1, center.y - h - 33, (bw - 2) * frac, 7, 3); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(`🔨 ${remaining}s`, center.x, center.y - h - 40);
  } else if (b.stored >= 5) {
    // moeda de coleta com brilho e anel pulsante
    const bounce = fx.animations ? Math.sin(timeMs / 280 + (b.id || 0)) * 3 : 0;
    const by = center.y - h - 36 + bounce;
    if (fx.animations && detail >= 1 && !activeLod) {
      const pulse = (timeMs / 900 + (b.id || 0) * 0.13) % 1;
      ctx.strokeStyle = `rgba(255,212,59,${0.55 * (1 - pulse)})`; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.arc(center.x, by, 13 + pulse * 10, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.fillStyle = '#ffd43b';
    ctx.strokeStyle = '#d98e00'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(center.x, by, 13, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.beginPath(); ctx.ellipse(center.x - 4.5, by - 5.5, 4, 2.6, -0.6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#8a6100'; ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('$', center.x, by + 5);
  }
}

export function drawScene(ctx, view, state, camera, opts) {
  const { width, height } = view;
  const now = opts.now;
  const fx = { animations: opts.animations !== false, quality: opts.quality || 'alta' };
  const animTime = fx.animations ? opts.timeMs : 0;
  const detail = visualDetailLevel(camera.zoom || 1, fx.quality);
  activeLod = state.buildings.length > 170;
  activeDetail = activeLod ? Math.min(detail, 1) : detail;
  activeZoom = camera.zoom || 1;
  if (!activeTheme) activeTheme = CITY_THEMES[0];
  // céu / fundo — paleta gradual por era (tema clássico mantém a original)
  const eraIndex = state.world && state.world.visualTheme !== 'classico'
    ? Math.max(0, Math.min(ERA_PALETTES.length - 1, state.world.eraIndex || 0)) : 1;
  activeEraIndex = eraIndex;
  const futVisual = state.world && state.world.visualTheme !== 'classico'
    ? futureVisual(state) : null;
  const palette = futVisual ? futVisual.palette : ERA_PALETTES[eraIndex];
  activeWindowColor = palette.window;
  // Céu + sol/lua cacheados fora de tela (gradiente de tela cheia é caro
  // em canvas de software; o cache é refeito só quando paleta/tamanho mudam).
  const dprScale = Math.min(2, Math.max(1, ctx.getTransform ? ctx.getTransform().a : 1));
  const skyKey = [palette.skyTop, palette.skyMid, palette.skyBot, eraIndex, width, height, dprScale].join('|');
  if (gfxSkyCache.key !== skyKey && typeof document !== 'undefined') {
    const off = document.createElement('canvas');
    off.width = Math.max(1, width * dprScale); off.height = Math.max(1, height * dprScale);
    const octx = off.getContext('2d');
    octx.scale(dprScale, dprScale);
    const grad = octx.createLinearGradient(0, 0, 0, height);
    grad.addColorStop(0, palette.skyTop);
    grad.addColorStop(0.55, palette.skyMid);
    grad.addColorStop(1, palette.skyBot);
    octx.fillStyle = grad;
    octx.fillRect(0, 0, width, height);
    const sunX = width * 0.82, sunY = 74;
    const halo = octx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 90);
    halo.addColorStop(0, eraIndex >= 6 ? 'rgba(220,230,255,0.85)' : 'rgba(255,244,180,0.95)');
    halo.addColorStop(0.35, eraIndex >= 6 ? 'rgba(180,200,255,0.35)' : 'rgba(255,230,150,0.45)');
    halo.addColorStop(1, 'rgba(255,240,180,0)');
    octx.fillStyle = halo;
    octx.beginPath(); octx.arc(sunX, sunY, 90, 0, Math.PI * 2); octx.fill();
    octx.fillStyle = eraIndex >= 6 ? '#eef2ff' : '#fff3a6';
    octx.beginPath(); octx.arc(sunX, sunY, eraIndex >= 6 ? 15 : 19, 0, Math.PI * 2); octx.fill();
    if (eraIndex >= 6) {
      octx.fillStyle = 'rgba(170,185,220,0.7)';
      octx.beginPath(); octx.arc(sunX - 5, sunY - 3, 3.4, 0, Math.PI * 2); octx.fill();
      octx.beginPath(); octx.arc(sunX + 6, sunY + 5, 2.4, 0, Math.PI * 2); octx.fill();
    }
    gfxSkyCache = { key: skyKey, canvas: off };
  }
  if (gfxSkyCache.canvas) ctx.drawImage(gfxSkyCache.canvas, 0, 0, width, height);
  else { ctx.fillStyle = palette.skyMid; ctx.fillRect(0, 0, width, height); }
  if (eraIndex >= 6 && fx.quality !== 'baixa') {
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    for (let i = 0; i < 26; i++) {
      const sx = ((i * 137) % Math.max(1, width));
      const sy = 18 + ((i * 53) % 130);
      const tw = fx.animations ? 0.6 + 0.4 * Math.sin(animTime / 500 + i * 1.7) : 1;
      ctx.globalAlpha = tw;
      ctx.beginPath(); ctx.arc(sx, sy, i % 5 === 0 ? 1.8 : 1.1, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    const satX = ((animTime / 60) % (width + 120)) - 60;
    ctx.font = '18px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('🛰️', satX, 64 + Math.sin(animTime / 900) * 8);
  }
  // nuvens com sombra suave embaixo
  const cloudCount = fx.quality === 'baixa' ? 0 : fx.quality === 'media' ? 2 : 4;
  for (let i = 0; i < cloudCount; i++) {
    const cx = ((i * 173 + animTime / 90) % (width + 160)) - 80;
    const cy = 46 + i * 34;
    ctx.fillStyle = 'rgba(120,160,200,0.20)';
    ctx.beginPath();
    ctx.arc(cx, cy + 7, 20, 0, Math.PI * 2);
    ctx.arc(cx + 22, cy + 11, 15, 0, Math.PI * 2);
    ctx.arc(cx - 22, cy + 12, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.beginPath();
    ctx.arc(cx, cy, 20, 0, Math.PI * 2);
    ctx.arc(cx + 22, cy + 4, 15, 0, Math.PI * 2);
    ctx.arc(cx - 22, cy + 5, 14, 0, Math.PI * 2);
    ctx.arc(cx + 2, cy - 8, 14, 0, Math.PI * 2);
    ctx.fill();
  }
  // passarinhos distantes (detalhe, eras diurnas)
  if (fx.animations && detail >= 1 && eraIndex < 6) {
    ctx.strokeStyle = 'rgba(50,80,110,0.55)'; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const bx = ((animTime / 55 + i * 150) % (width + 80)) - 40;
      const by = 92 + i * 26 + Math.sin(animTime / 600 + i * 2) * 5;
      const flap = Math.sin(animTime / 160 + i) * 3;
      ctx.beginPath();
      ctx.moveTo(bx - 7, by + flap); ctx.quadraticCurveTo(bx - 2, by - 3, bx, by);
      ctx.quadraticCurveTo(bx + 2, by - 3, bx + 7, by + flap);
      ctx.stroke();
    }
    ctx.lineCap = 'butt';
  }
  if (futVisual && fx.quality !== 'baixa') {
    ctx.strokeStyle = futVisual.accent;
    ctx.globalAlpha = 0.25 + futVisual.intensity * 0.35;
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.ellipse(width / 2, 92 + i * 26, width * (0.32 + i * 0.1),
        18 + i * 7, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.font = '16px sans-serif'; ctx.textAlign = 'center';
    const vehicles = 1 + Math.min(3, futVisual.automatedTransport);
    for (let i = 0; i < vehicles; i++) {
      const vx = ((animTime / 45 + i * 190) % (width + 140)) - 70;
      ctx.fillText(i % 2 ? '🛸' : '🚀', vx, 58 + i * 24
        + Math.sin(animTime / 700 + i) * 5);
    }
  }

  ctx.save();
  ctx.translate(camera.x, camera.y);
  ctx.scale(camera.zoom, camera.zoom);
  // limites visíveis em coordenadas de mundo (culling de viewport)
  const viewL = -camera.x / camera.zoom - 90;
  const viewR = (width - camera.x) / camera.zoom + 90;
  const viewT = -camera.y / camera.zoom - 190;
  const viewB = (height - camera.y) / camera.zoom + 60;
  const visible = (x, y) => x >= viewL && x <= viewR && y >= viewT && y <= viewB;

  const g = state.gridSize;
  const margin = 3;
  // sombra da "ilha" sobre o fundo
  const islandC = isoToWorld(g / 2, g / 2);
  ctx.fillStyle = 'rgba(30,70,50,0.12)';
  ctx.beginPath();
  ctx.ellipse(islandC.x, islandC.y + TILE_H * g * 0.52, TILE_W * g * 0.56, TILE_H * g * 0.30, 0, 0, Math.PI * 2);
  ctx.fill();

  // ocupação (decoração só em terreno livre)
  const occupied = new Set();
  for (const b of (activeLod ? [] : state.buildings)) {
    const def = BUILDINGS[b.type];
    if (!def) continue;
    for (let dx = 0; dx < def.size; dx++) for (let dy = 0; dy < def.size; dy++) {
      occupied.add(`${b.x + dx},${b.y + dy}`);
    }
  }
  const regionById = {};
  for (const r of REGIONS) regionById[r.id] = r;

  // Terreno em lote por cor (um fill por cor: quadro bem mais barato).
  const tileFills = new Map();
  const tintFills = new Map();
  const lockedTiles = [];
  const strokeTiles = [];
  const decor = [];
  const unlockedRegions = new Set(state.regionsUnlocked || ['centro']);
  const pushTile = (map, color, c) => {
    let arr = map.get(color);
    if (!arr) { arr = []; map.set(color, arr); }
    arr.push(c);
  };
  for (let y = -margin; y < g + margin; y++) {
    for (let x = -margin; x < g + margin; x++) {
      const c = isoToWorld(x + 0.5, y + 0.5);
      if (!visible(c.x, c.y)) continue;
      const inside = x >= 0 && y >= 0 && x < g && y < g;
      const variation = gfxHash(x, y, 3);
      if (inside) {
        const even = (x + y) % 2 === 0;
        // variação orgânica quantizada (poucas cores → lote eficiente)
        const q = Math.round((0.18 + variation * 0.30) * 6) / 6;
        pushTile(tileFills, gfxMix(even ? palette.groundA : palette.groundB,
          even ? palette.groundB : palette.groundA, q), c);
        const rid = regionAt(x, y);
        const region = regionById[rid];
        if (region) pushTile(tintFills, region.tint, c);
        if (!unlockedRegions.has(rid)) lockedTiles.push(c);
        strokeTiles.push(c);
        if (detail >= 1 && state.buildings.length <= 170 && !occupied.has(`${x},${y}`)) {
          decor.push([x, y, c, variation]);
        }
      } else {
        const q = Math.round(variation * 0.8 * 5) / 5;
        pushTile(tileFills, gfxMix('#4e9e5f', '#3d8a52', q), c);
        if (detail >= 1 && gfxHash(x, y, 31) > 0.78) decor.push([x, y, c, variation, true]);
      }
    }
  }
  for (const [color, tiles] of tileFills) {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (const c of tiles) {
      ctx.moveTo(c.x, c.y - TILE_H / 2);
      ctx.lineTo(c.x + TILE_W / 2, c.y);
      ctx.lineTo(c.x, c.y + TILE_H / 2);
      ctx.lineTo(c.x - TILE_W / 2, c.y);
      ctx.closePath();
    }
    ctx.fill();
  }
  ctx.save(); ctx.globalAlpha = 0.55;
  for (const [color, tiles] of tintFills) {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (const c of tiles) {
      ctx.moveTo(c.x, c.y - TILE_H / 2);
      ctx.lineTo(c.x + TILE_W / 2, c.y);
      ctx.lineTo(c.x, c.y + TILE_H / 2);
      ctx.lineTo(c.x - TILE_W / 2, c.y);
      ctx.closePath();
    }
    ctx.fill();
  }
  ctx.restore();
  if (lockedTiles.length) {
    ctx.fillStyle = 'rgba(30,50,40,0.34)';
    ctx.beginPath();
    for (const c of lockedTiles) {
      ctx.moveTo(c.x, c.y - TILE_H / 2);
      ctx.lineTo(c.x + TILE_W / 2, c.y);
      ctx.lineTo(c.x, c.y + TILE_H / 2);
      ctx.lineTo(c.x - TILE_W / 2, c.y);
      ctx.closePath();
    }
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.16)'; ctx.lineWidth = 1;
  ctx.beginPath();
  for (const c of (activeLod ? [] : strokeTiles)) {
    ctx.moveTo(c.x, c.y - TILE_H / 2);
    ctx.lineTo(c.x + TILE_W / 2, c.y);
    ctx.lineTo(c.x, c.y + TILE_H / 2);
    ctx.lineTo(c.x - TILE_W / 2, c.y);
    ctx.closePath();
  }
  ctx.stroke();
  // decoração de terreno livre (árvores, arbustos, tufos)
  for (const [x, y, c, variation, outside] of decor) {
    if (outside) { drawTree(ctx, c.x, c.y + 4, 0.8 + variation * 0.4, x * 100 + y); continue; }
    const r = gfxHash(x, y, 21);
    if (r > 0.93) {
      drawTree(ctx, c.x, c.y + 4, 0.55 + variation * 0.2, x * 100 + y);
    } else if (r > 0.72) {
      ctx.fillStyle = '#2f9e4f';
      ctx.beginPath(); ctx.arc(c.x - 8, c.y + 3, 5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(c.x + 2, c.y + 5, 4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = ['#ff8fab', '#ffd43b', '#ffffff'][Math.floor(variation * 3) % 3];
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(c.x - 10 + gfxHash(x, y, 30 + i) * 16, c.y + gfxHash(x, y, 40 + i) * 7, 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (detail >= 2) {
      ctx.strokeStyle = 'rgba(30,120,55,0.32)'; ctx.lineWidth = 1.1;
      for (let i = 0; i < 2; i++) {
        const gx = c.x + (gfxHash(x, y, 50 + i) - 0.5) * 40;
        const gy = c.y + (gfxHash(x, y, 60 + i) - 0.5) * 18;
        ctx.beginPath();
        ctx.moveTo(gx, gy); ctx.lineTo(gx - 2, gy - 5);
        ctx.moveTo(gx + 2, gy); ctx.lineTo(gx + 3, gy - 6);
        ctx.stroke();
      }
    }
  }
  // borda do território
  const corners = [isoToWorld(0, 0), isoToWorld(g, 0), isoToWorld(g, g), isoToWorld(0, g)];
  ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 3; ctx.setLineDash([8, 6]);
  ctx.beginPath();
  ctx.moveTo(corners[0].x, corners[0].y);
  for (let i = 1; i < 4; i++) ctx.lineTo(corners[i].x, corners[i].y);
  ctx.closePath(); ctx.stroke();
  ctx.setLineDash([]);
  // nomes das regiões + cadeado
  ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'center';
  for (const region of REGIONS) {
    const bounds = { centro: [2, 6.5], residencial: [13, 1], comercial: [1, 13.5], industrial: [13, 14] }[region.id];
    if (!bounds || bounds[0] > g || bounds[1] > g) continue;
    const c = isoToWorld(Math.min(bounds[0], g - 1), Math.min(bounds[1], g - 1));
    if (!visible(c.x, c.y)) continue;
    const unlocked = isRegionUnlocked(state, region.id);
    const label = `${region.emoji} ${region.name}${unlocked ? '' : ' 🔒'}`;
    ctx.fillStyle = 'rgba(20,50,30,0.5)';
    const w = ctx.measureText(label).width + 16;
    ctx.beginPath(); ctx.roundRect(c.x - w / 2, c.y - 30, w, 20, 10); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillText(label, c.x, c.y - 16);
  }

  // terreno procedural: rio com brilho animado, floresta, montanha, litoral, jazida
  activeTheme = CITY_THEMES.find((t) => t.id === state.cityTheme) || CITY_THEMES[0];
  const terrain = state.terrain || { features: [] };
  for (const f of terrain.features || []) {
    const c = isoToWorld(f.x + 0.5, f.y + 0.5);
    if (!visible(c.x, c.y)) continue;
    if (f.kind === 'river' || f.kind === 'coast') {
      if (f.kind === 'river') {
        const wg = ctx.createLinearGradient(c.x - 30, c.y - 15, c.x + 30, c.y + 15);
        wg.addColorStop(0, '#4dabf7'); wg.addColorStop(0.5, '#74c0fc'); wg.addColorStop(1, '#339af0');
        ctx.fillStyle = wg;
      } else ctx.fillStyle = 'rgba(255,224,150,0.6)';
      diamond(ctx, c.x, c.y, TILE_W * 0.98, TILE_H * 0.98); ctx.fill();
      if (f.kind === 'river' && detail >= 1) {
        ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 1.8; ctx.lineCap = 'round';
        for (let i = 0; i < 2; i++) {
          const off = fx.animations ? ((animTime / 700 + i * 0.5 + gfxHash(f.x, f.y)) % 1) : 0.3 + i * 0.3;
          const sx = c.x - 22 + off * 36;
          const sy = c.y - 6 + off * 10 + (i - 0.5) * 9;
          ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + 11, sy + 3); ctx.stroke();
        }
        ctx.lineCap = 'butt';
      }
    } else if (f.kind === 'forest') {
      drawTree(ctx, c.x - 9, c.y + 4, 0.8, f.x * 100 + f.y);
      drawTree(ctx, c.x + 10, c.y - 1, 0.65, f.x * 100 + f.y + 3);
      if (detail >= 1) drawTree(ctx, c.x + 1, c.y + 8, 0.55, f.x * 100 + f.y + 7);
    } else if (f.kind === 'mountain') {
      ctx.fillStyle = 'rgba(20,50,40,0.2)';
      ctx.beginPath(); ctx.ellipse(c.x + 4, c.y + 8, 22, 6, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#7d8aa0';
      ctx.beginPath(); ctx.moveTo(c.x - 21, c.y + 7); ctx.lineTo(c.x, c.y - 27); ctx.lineTo(c.x + 2, c.y + 7); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#9fb0c4';
      ctx.beginPath(); ctx.moveTo(c.x, c.y - 27); ctx.lineTo(c.x + 21, c.y + 7); ctx.lineTo(c.x + 2, c.y + 7); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.moveTo(c.x - 7, c.y - 16); ctx.lineTo(c.x, c.y - 27); ctx.lineTo(c.x + 7, c.y - 16);
      ctx.lineTo(c.x + 3, c.y - 13); ctx.lineTo(c.x, c.y - 16); ctx.lineTo(c.x - 3, c.y - 13);
      ctx.closePath(); ctx.fill();
    } else if (f.kind === 'deposit') {
      ctx.font = '16px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('💎', c.x, c.y + 4);
      if (fx.animations && detail >= 1) {
        const tw = 0.5 + 0.5 * Math.sin(animTime / 350 + f.x);
        ctx.fillStyle = `rgba(255,255,255,${0.8 * tw})`;
        ctx.beginPath(); ctx.arc(c.x + 8, c.y - 8, 1.8, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
  if (terrain.feature && terrain.feature !== 'planicie') {
    const labels = { rio: '🌊 Rio', floresta: '🌲 Floresta', montanha: '⛰️ Montanhas', litoral: '🏖️ Litoral', jazida: '💎 Jazida' };
    ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center';
    const c = isoToWorld(1, g - 0.4);
    const label = labels[terrain.feature] || terrain.feature;
    ctx.fillStyle = 'rgba(20,50,30,0.5)';
    const w = ctx.measureText(label).width + 14;
    ctx.beginPath(); ctx.roundRect(c.x - w / 2, c.y - 26, w, 18, 9); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.fillText(label, c.x, c.y - 13);
  }

  // fantasma de posicionamento
  if (opts.ghost) {
    const def = BUILDINGS[opts.ghost.type];
    const c = isoToWorld(opts.ghost.x + def.size / 2, opts.ghost.y + def.size / 2);
    ctx.fillStyle = opts.ghost.valid ? 'rgba(46,204,113,0.5)' : 'rgba(231,76,60,0.5)';
    diamond(ctx, c.x, c.y, TILE_W * def.size, TILE_H * def.size);
    ctx.fill();
    ctx.strokeStyle = opts.ghost.valid ? '#27ae60' : '#c0392b'; ctx.lineWidth = 2.4; ctx.stroke();
    if (opts.ghost.valid) {
      drawBuilding(ctx, { type: opts.ghost.type, x: opts.ghost.x, y: opts.ghost.y, level: 1, rotation: opts.ghost.rotation || 0, stored: 0, placedAt: now - 1000, readyAt: now - 1 }, now, animTime, fx);
    }
  }
  if (opts.highlight) {
    for (const h of opts.highlight) {
      const c = isoToWorld(h.x + (h.size || 1) / 2, h.y + (h.size || 1) / 2);
      const pulse = 0.75 + Math.sin(animTime / 280) * 0.25;
      ctx.fillStyle = `rgba(255,212,59,${0.35 * pulse})`;
      diamond(ctx, c.x, c.y, TILE_W * (h.size || 1), TILE_H * (h.size || 1));
      ctx.fill();
      ctx.strokeStyle = '#f08c00'; ctx.lineWidth = 3; ctx.stroke();
      ctx.font = '20px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('📍', c.x, c.y - 14);
    }
  }

  // edifícios por profundidade, só os visíveis
  const sorted = [...state.buildings].sort((a, b) => (a.x + a.y) - (b.x + b.y));
  for (const b of sorted) {
    const def = BUILDINGS[b.type];
    if (!def) continue;
    const c = isoToWorld(b.x + def.size / 2, b.y + def.size / 2);
    if (!visible(c.x, c.y - def.height)) continue;
    if (opts.selectedId === b.id) {
      ctx.strokeStyle = '#ffd43b'; ctx.lineWidth = 3;
      diamond(ctx, c.x, c.y, TILE_W * def.size * 1.04, TILE_H * def.size * 1.04);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,212,59,0.45)'; ctx.lineWidth = 7;
      diamond(ctx, c.x, c.y, TILE_W * def.size * 1.1, TILE_H * def.size * 1.1);
      ctx.stroke();
    }
    drawBuilding(ctx, b, now, animTime, fx);
  }

  // moradores com sombra e balanço de andar
  if (state.buildings.length >= 2 && fx.animations && detail >= 1) {
    const peopleColors = ['#e04b5a', '#3b6ea5', '#f2b63c', '#8e5bb5', '#2e9e6b', '#e8833a'];
    const skin = ['#f2c79b', '#c68863', '#8d5a3b', '#f7d7b5'];
    const residentCount = fx.quality === 'media' ? 4 : 7;
    for (let i = 0; i < residentCount; i++) {
      const t = (animTime / 9000 + i / residentCount) % 1;
      const px = 0.5 + t * (g - 1);
      const py = ((i * 2.3) % g) + Math.sin(animTime / 400 + i) * 0.08;
      const c = isoToWorld(px, py);
      if (!visible(c.x, c.y)) continue;
      const bob = Math.abs(Math.sin(animTime / 180 + i * 2)) * 1.6;
      ctx.fillStyle = 'rgba(20,60,30,0.25)';
      ctx.beginPath(); ctx.ellipse(c.x, c.y + 5, 5, 2, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = peopleColors[i % peopleColors.length];
      ctx.beginPath(); ctx.roundRect(c.x - 3.2, c.y - 6 - bob, 6.4, 9, 2.6); ctx.fill();
      ctx.fillStyle = skin[i % skin.length];
      ctx.beginPath(); ctx.arc(c.x, c.y - 10 - bob, 3.6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(60,40,25,0.9)';
      ctx.beginPath(); ctx.arc(c.x, c.y - 11.4 - bob, 3.4, Math.PI, 0); ctx.fill();
    }
    // carrinhos contornando o território (rua perimetral)
    if (detail >= 2 || fx.quality === 'alta') {
      const carColors = ['#e03131', '#1971c2', '#f5b301'];
      const per = [isoToWorld(-0.7, -0.7), isoToWorld(g + 0.7, -0.7),
        isoToWorld(g + 0.7, g + 0.7), isoToWorld(-0.7, g + 0.7)];
      const segLen = per.map((p, i) => {
        const q = per[(i + 1) % 4];
        return Math.hypot(q.x - p.x, q.y - p.y);
      });
      const totalLen = segLen.reduce((a, b2) => a + b2, 0);
      for (let i = 0; i < 3; i++) {
        let d = ((animTime / 26 + i * totalLen / 3) % totalLen);
        let seg = 0;
        while (d > segLen[seg]) { d -= segLen[seg]; seg = (seg + 1) % 4; }
        const p = per[seg], q = per[(seg + 1) % 4];
        const pos = lerpPt(p, q, d / segLen[seg]);
        if (!visible(pos.x, pos.y)) continue;
        const dir = Math.atan2(q.y - p.y, q.x - p.x);
        ctx.save();
        ctx.translate(pos.x, pos.y);
        ctx.rotate(dir);
        ctx.fillStyle = 'rgba(20,40,30,0.3)';
        ctx.beginPath(); ctx.ellipse(1, 3, 11, 4, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = carColors[i];
        ctx.beginPath(); ctx.roundRect(-10, -5, 20, 9, 4); ctx.fill();
        ctx.fillStyle = 'rgba(190,230,255,0.95)';
        ctx.beginPath(); ctx.roundRect(-4, -4, 9, 7, 3); ctx.fill();
        ctx.fillStyle = '#263238';
        for (const wx of [-6, 6]) {
          ctx.beginPath(); ctx.arc(wx, 4.5, 2.6, 0, Math.PI * 2); ctx.fill();
        }
        ctx.restore();
      }
    }
  }

  ctx.restore();

  // vinheta sutil (foco no centro, sem escurecer a HUD)
  if (fx.quality !== 'baixa' && !activeLod && typeof document !== 'undefined') {
    const vKey = width + 'x' + height + 'x' + dprScale;
    if (gfxVignetteCache.key !== vKey) {
      const off = document.createElement('canvas');
      off.width = Math.max(1, width * dprScale); off.height = Math.max(1, height * dprScale);
      const octx = off.getContext('2d');
      octx.scale(dprScale, dprScale);
      const vg = octx.createRadialGradient(width / 2, height * 0.46, height * 0.34,
        width / 2, height * 0.52, height * 0.78);
      vg.addColorStop(0, 'rgba(15,35,65,0)');
      vg.addColorStop(1, 'rgba(15,35,65,0.20)');
      octx.fillStyle = vg;
      octx.fillRect(0, 0, width, height);
      gfxVignetteCache = { key: vKey, canvas: off };
    }
    ctx.drawImage(gfxVignetteCache.canvas, 0, 0, width, height);
  }
}
