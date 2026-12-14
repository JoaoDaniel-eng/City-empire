// City Empire — renderização isométrica em Canvas 2D (sem assets externos)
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

function diamond(ctx, cx, cy, w, h) {
  ctx.beginPath();
  ctx.moveTo(cx, cy - h / 2);
  ctx.lineTo(cx + w / 2, cy);
  ctx.lineTo(cx, cy + h / 2);
  ctx.lineTo(cx - w / 2, cy);
  ctx.closePath();
}

function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.round(((n >> 16) & 255) * f));
  const g = Math.min(255, Math.round(((n >> 8) & 255) * f));
  const b = Math.min(255, Math.round((n & 255) * f));
  return `rgb(${r},${g},${b})`;
}

function drawTree(ctx, cx, cy, s) {
  ctx.fillStyle = '#8a5a33';
  ctx.fillRect(cx - 2 * s, cy - 8 * s, 4 * s, 9 * s);
  ctx.fillStyle = '#2f9e44';
  ctx.beginPath(); ctx.arc(cx, cy - 16 * s, 10 * s, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#40c057';
  ctx.beginPath(); ctx.arc(cx - 6 * s, cy - 11 * s, 7 * s, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(cx + 6 * s, cy - 11 * s, 7 * s, 0, Math.PI * 2); ctx.fill();
}

// Caixa isométrica: footprint size x size tiles, altura h (px de mundo)
function drawBox(ctx, b, def, h, alpha) {
  const size = def.size;
  const top = isoToWorld(b.x, b.y);           // canto norte (topo do losango)
  const right = isoToWorld(b.x + size, b.y);  // canto leste
  const bottom = isoToWorld(b.x + size, b.y + size);
  const left = isoToWorld(b.x, b.y + size);
  const inset = 0.12;
  const cx = (top.x + bottom.x) / 2, cy = (top.y + bottom.y) / 2;
  const shrink = (p) => ({ x: cx + (p.x - cx) * (1 - inset), y: cy + (p.y - cy) * (1 - inset) });
  const T = shrink(top), R = shrink(right), B = shrink(bottom), L = shrink(left);
  ctx.save();
  ctx.globalAlpha = alpha;
  // sombra
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  diamond(ctx, cx + 4, cy + 5, TILE_W * size * 0.95, TILE_H * size * 0.95); ctx.fill();
  // face esquerda (sudoeste)
  ctx.fillStyle = shade(def.color.startsWith('#') ? def.color : '#cccccc', 0.82);
  ctx.beginPath();
  ctx.moveTo(L.x, L.y - h); ctx.lineTo(B.x, B.y - h); ctx.lineTo(B.x, B.y); ctx.lineTo(L.x, L.y);
  ctx.closePath(); ctx.fill();
  // face direita (sudeste)
  ctx.fillStyle = def.color;
  ctx.beginPath();
  ctx.moveTo(B.x, B.y - h); ctx.lineTo(R.x, R.y - h); ctx.lineTo(R.x, R.y); ctx.lineTo(B.x, B.y);
  ctx.closePath(); ctx.fill();
  // janelas nas duas faces (mais andares conforme o nível)
  const floors = Math.max(1, Math.round(h / 22));
  ctx.fillStyle = activeWindowColor;
  for (let f = 0; f < floors; f++) {
    const wy = -h + 8 + f * 20;
    if (wy > -12) break;
    for (const t of [0.3, 0.62]) {
      const lx = L.x + (B.x - L.x) * t, ly = L.y + (B.y - L.y) * t + wy;
      ctx.fillRect(lx - 3, ly, 6, 8);
      const rx = B.x + (R.x - B.x) * t, ry = B.y + (R.y - B.y) * t + wy;
      ctx.fillRect(rx - 3, ry, 6, 8);
    }
  }
  // faixa decorativa por faixa de nível (evolução visual perceptível)
  if (b.level >= 3) {
    ctx.fillStyle = b.level >= 4 ? '#ffd43b' : 'rgba(255,255,255,0.75)';
    ctx.beginPath();
    ctx.moveTo(L.x, L.y - h + 12); ctx.lineTo(B.x, B.y - h + 12); ctx.lineTo(B.x, B.y - h + 17); ctx.lineTo(L.x, L.y - h + 17);
    ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(B.x, B.y - h + 12); ctx.lineTo(R.x, R.y - h + 12); ctx.lineTo(R.x, R.y - h + 17); ctx.lineTo(B.x, B.y - h + 17);
    ctx.closePath(); ctx.fill();
  }
  if (b.level >= 4) { // rodapé/plinto
    ctx.fillStyle = 'rgba(90,70,50,0.55)';
    ctx.beginPath();
    ctx.moveTo(L.x, L.y - 5); ctx.lineTo(B.x, B.y - 5); ctx.lineTo(B.x, B.y); ctx.lineTo(L.x, L.y);
    ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(B.x, B.y - 5); ctx.lineTo(R.x, R.y - 5); ctx.lineTo(R.x, R.y); ctx.lineTo(B.x, B.y);
    ctx.closePath(); ctx.fill();
  }
  // Porta na face conforme a rotação (0=sul/B, 1=sudoeste, 2=sudeste, 3=norte
  // indicado por bandeira no canto) — girar muda o visual de forma clara.
  const rot = ((b.rotation || 0) % 4 + 4) % 4;
  const doorAt = (p, q, t) => ({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t });
  const doorPos = [doorAt(L, B, 0.82), doorAt(L, B, 0.3), doorAt(B, R, 0.7), doorAt(B, R, 0.18)][rot];
  ctx.fillStyle = '#6b4a2b';
  ctx.beginPath();
  ctx.moveTo(doorPos.x - 5, doorPos.y); ctx.lineTo(doorPos.x - 5, doorPos.y - 15);
  ctx.quadraticCurveTo(doorPos.x, doorPos.y - 20, doorPos.x + 5, doorPos.y - 15);
  ctx.lineTo(doorPos.x + 5, doorPos.y); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffd43b';
  ctx.beginPath(); ctx.arc(doorPos.x + 2.5, doorPos.y - 7, 1.4, 0, Math.PI * 2); ctx.fill();
  // bandeirinha no canto da rotação
  const corner = [B, L, R, T][rot];
  ctx.strokeStyle = '#5a4632'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(corner.x, corner.y - h); ctx.lineTo(corner.x, corner.y - h - 12); ctx.stroke();
  ctx.fillStyle = ['#e03131', '#1971c2', '#2b8a3e', '#f08c00'][rot];
  ctx.beginPath();
  ctx.moveTo(corner.x, corner.y - h - 12); ctx.lineTo(corner.x + 9, corner.y - h - 9);
  ctx.lineTo(corner.x, corner.y - h - 6); ctx.closePath(); ctx.fill();
  // telhado: losango superior + cumeeira para casas
  ctx.fillStyle = activeTheme.id !== 'classico' ? activeTheme.roofTint : def.roof;
  ctx.beginPath();
  ctx.moveTo(T.x, T.y - h); ctx.lineTo(R.x, R.y - h); ctx.lineTo(B.x, B.y - h); ctx.lineTo(L.x, L.y - h);
  ctx.closePath(); ctx.fill();
  if (def.shape === 'house') {
    const peakY = cy - h - 14 - b.level * 2;
    ctx.fillStyle = shade(activeTheme.id !== 'classico' ? activeTheme.roofTint : def.roof, 1.12);
    ctx.beginPath();
    ctx.moveTo(L.x, L.y - h); ctx.lineTo(cx, peakY); ctx.lineTo(B.x, B.y - h); ctx.closePath(); ctx.fill();
    ctx.fillStyle = shade(activeTheme.id !== 'classico' ? activeTheme.roofTint : def.roof, 0.88);
    ctx.beginPath();
    ctx.moveTo(B.x, B.y - h); ctx.lineTo(cx, peakY); ctx.lineTo(R.x, R.y - h); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  return { cx, cy, topY: cy - h };
}

let activeTheme = CITY_THEMES[0];
let activeWindowColor = 'rgba(70,130,190,0.85)';
function drawBuilding(ctx, b, now, timeMs, fx = { animations: true, quality: 'alta' }) {
  const def = BUILDINGS[b.type];
  const center = isoToWorld(b.x + def.size / 2, b.y + def.size / 2);
  const constructing = !isReady(b, now);
  const alpha = constructing ? 0.55 : 1;
  const h = def.height + (b.level - 1) * 14;

  if (def.shape === 'park') {
    ctx.save(); ctx.globalAlpha = alpha;
    ctx.fillStyle = '#69db7c';
    diamond(ctx, center.x, center.y, TILE_W * 0.92, TILE_H * 0.92); ctx.fill();
    const rot = ((b.rotation || 0) % 4 + 4) % 4;
    const rp = (dx, dy) => {
      const p = [[dx, dy], [-dy * 2, dx / 2], [-dx, -dy], [dy * 2, -dx / 2]][rot];
      return [center.x + p[0], center.y + p[1]];
    };
    let [tx, ty] = rp(-14, 2); drawTree(ctx, tx, ty, 1);
    [tx, ty] = rp(14, -4); drawTree(ctx, tx, ty, 0.8);
    [tx, ty] = rp(2, 9); drawTree(ctx, tx, ty, 0.65);
    if (b.level >= 3) { [tx, ty] = rp(-4, -8); drawTree(ctx, tx, ty, 0.9); }
    // banquinho + flores (banquinho gira com a rotação)
    const [bx, by] = rp(0, 7);
    ctx.fillStyle = '#e8590c';
    if (rot % 2 === 0) ctx.fillRect(bx - 8, by, 16, 3); else ctx.fillRect(bx - 2, by - 6, 4, 12);
    ctx.fillStyle = '#ff6b9d';
    for (const [fx, fy] of [[-22, 6], [20, 8], [-4, -8]]) { ctx.beginPath(); ctx.arc(center.x + fx, center.y + fy, 2.4, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
  } else {
    const info = drawBox(ctx, b, def, h, alpha);
    ctx.save(); ctx.globalAlpha = alpha;
    if (b.type === 'prefeitura') {
      // cúpula + bandeira
      ctx.fillStyle = '#74c0fc';
      ctx.strokeStyle = '#1971c2'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(info.cx, info.topY - 2, 17, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#5a4632'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(info.cx, info.topY - 19); ctx.lineTo(info.cx, info.topY - 36); ctx.stroke();
      const wave = Math.sin(timeMs / 300) * 2;
      ctx.fillStyle = '#e03131';
      ctx.beginPath();
      ctx.moveTo(info.cx, info.topY - 34); ctx.lineTo(info.cx + 14, info.topY - 30 + wave); ctx.lineTo(info.cx, info.topY - 26);
      ctx.closePath(); ctx.fill();
    } else if (def.detail === 'chimney') {
      ctx.fillStyle = '#9c6b4f';
      ctx.fillRect(info.cx + 10, info.topY - 26, 9, 26);
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      for (let i = 0; i < (fx.animations && fx.quality !== 'baixa' ? 3 : 0); i++) {
        const t = ((timeMs / 900) + i / 3) % 1;
        ctx.beginPath();
        ctx.arc(info.cx + 14 + t * 10, info.topY - 30 - t * 26, 4 + t * 6, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (def.detail === 'awning') {
      const rot = ((b.rotation || 0) % 4 + 4) % 4;
      const offX = [-4, -20, 12, -4][rot];
      const offY = [0, -6, -6, -14][rot];
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = i % 2 ? '#ffffff' : '#e04b5a';
        ctx.beginPath();
        const x0 = info.cx + offX - 16 + i * 8;
        ctx.moveTo(x0, info.cy - 18 + offY); ctx.lineTo(x0 + 8, info.cy - 14 + offY);
        ctx.lineTo(x0 + 8, info.cy - 7 + offY); ctx.lineTo(x0, info.cy - 11 + offY);
        ctx.closePath(); ctx.fill();
      }
    } else if (def.detail === 'cross') {
      ctx.fillStyle = '#e04b5a';
      const y = info.topY + 16;
      ctx.fillRect(info.cx - 3, y - 9, 6, 18);
      ctx.fillRect(info.cx - 9, y - 3, 18, 6);
    } else if (def.detail === 'solar') {
      ctx.fillStyle = '#1864ab';
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(info.cx + i * 22 - 10, info.topY + 8);
        ctx.lineTo(info.cx + i * 22, info.topY - 4);
        ctx.lineTo(info.cx + i * 22 + 10, info.topY + 8);
        ctx.closePath(); ctx.fill();
      }
    } else if (def.detail === 'obelisk' || def.detail === 'statue' || def.detail === 'clocktower' || def.detail === 'tower' || def.detail === 'watertower') {
      ctx.font = '22px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(def.emoji, info.cx, info.topY - 14);
    } else if (b.level >= 5) {
      ctx.strokeStyle = '#5a4632'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(info.cx, info.topY - 8); ctx.lineTo(info.cx, info.topY - 26); ctx.stroke();
      ctx.fillStyle = Math.sin(timeMs / 300) > 0 ? '#ff4757' : '#ffa8b3';
      ctx.beginPath(); ctx.arc(info.cx, info.topY - 28, 3.4, 0, Math.PI * 2); ctx.fill();
    } else {
      // ícone próprio do edifício no topo (catálogo Fase 2)
      ctx.font = '17px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(def.emoji, info.cx, info.topY - 6);
    }
    ctx.restore();
  }

  // nível (estrelas) para nível > 1
  if (b.level > 1 && !constructing) {
    ctx.font = '11px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('⭐'.repeat(Math.min(b.level - 1, 4)), center.x, center.y - h - 26);
  }

  if (constructing) {
    // andaime ao redor + poeira animada na base
    const halfW = TILE_W * def.size * 0.42;
    ctx.strokeStyle = 'rgba(150,105,60,0.8)'; ctx.lineWidth = 2;
    for (const sx of [-halfW, 0, halfW]) {
      ctx.beginPath(); ctx.moveTo(center.x + sx, center.y + 6); ctx.lineTo(center.x + sx, center.y - h - 8); ctx.stroke();
    }
    for (const fy of [0.25, 0.55, 0.85]) {
      const yy = center.y + 6 - (h + 14) * fy;
      ctx.beginPath(); ctx.moveTo(center.x - halfW, yy + 5); ctx.lineTo(center.x + halfW, yy - 5); ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(center.x - halfW, center.y - (h + 14) * 0.25); ctx.lineTo(center.x, center.y - (h + 14) * 0.55);
    ctx.moveTo(center.x + halfW, center.y - (h + 14) * 0.55); ctx.lineTo(center.x, center.y - (h + 14) * 0.85);
    ctx.stroke();
    ctx.fillStyle = 'rgba(210,190,160,0.55)';
    for (let i = 0; i < (fx.animations && fx.quality === 'alta' ? 4 : 0); i++) {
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
    // balão de coleta
    const bounce = fx.animations ? Math.sin(timeMs / 280) * 3 : 0;
    const by = center.y - h - 34 + bounce;
    ctx.fillStyle = '#ffd43b';
    ctx.strokeStyle = '#e0a800'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(center.x, by, 13, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#8a6100'; ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('$', center.x, by + 5);
  }
}

export function drawScene(ctx, view, state, camera, opts) {
  const { width, height } = view;
  const now = opts.now;
  const fx = { animations: opts.animations !== false, quality: opts.quality || 'alta' };
  const animTime = fx.animations ? opts.timeMs : 0;
  // céu / fundo — Fase 9: paleta gradual por era (tema clássico opcional
  // mantém a paleta da Era Moderna, o visual original do jogo).
  const eraIndex = state.world && state.world.visualTheme !== 'classico'
    ? Math.max(0, Math.min(ERA_PALETTES.length - 1, state.world.eraIndex || 0)) : 1;
  // Fase 18: transformação visual gradual das novas eras (clássico opcional
  // devolve null e mantém a paleta original das eras existentes).
  const futVisual = state.world && state.world.visualTheme !== 'classico'
    ? futureVisual(state) : null;
  const palette = futVisual ? futVisual.palette : ERA_PALETTES[eraIndex];
  activeWindowColor = palette.window;
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, palette.skyTop);
  grad.addColorStop(0.55, palette.skyMid);
  grad.addColorStop(1, palette.skyBot);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);
  if (eraIndex >= 6 && fx.quality !== 'baixa') {
    // Era espacial: estrelas e um satélite cruzando o céu (detalhe urbano).
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    for (let i = 0; i < 26; i++) {
      const sx = ((i * 137) % Math.max(1, width));
      const sy = 18 + ((i * 53) % 130);
      ctx.beginPath(); ctx.arc(sx, sy, i % 5 === 0 ? 1.8 : 1.1, 0, Math.PI * 2); ctx.fill();
    }
    const satX = ((animTime / 60) % (width + 120)) - 60;
    ctx.font = '18px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('🛰️', satX, 64 + Math.sin(animTime / 900) * 8);
  }
  // nuvens decorativas (espaço de tela)
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (let i = 0; i < (fx.quality === 'baixa' ? 0 : fx.quality === 'media' ? 2 : 4); i++) {
    const cx = ((i * 173 + animTime / 90) % (width + 160)) - 80;
    const cy = 46 + i * 34;
    ctx.beginPath();
    ctx.arc(cx, cy, 20, 0, Math.PI * 2);
    ctx.arc(cx + 22, cy + 4, 15, 0, Math.PI * 2);
    ctx.arc(cx - 22, cy + 5, 14, 0, Math.PI * 2);
    ctx.fill();
  }

  if (futVisual && fx.quality !== 'baixa') {
    // Fase 18: anéis/distritos luminosos e veículos automatizados no céu.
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

  const g = state.gridSize;
  const margin = 3;
  // terreno ao redor (bloqueado) + grade desbloqueada
  for (let y = -margin; y < g + margin; y++) {
    for (let x = -margin; x < g + margin; x++) {
      const c = isoToWorld(x + 0.5, y + 0.5);
      const inside = x >= 0 && y >= 0 && x < g && y < g;
      if (inside) ctx.fillStyle = (x + y) % 2 === 0 ? palette.groundA : palette.groundB;
      else ctx.fillStyle = (x + y) % 2 === 0 ? '#4e9e5f' : '#478f56';
      diamond(ctx, c.x, c.y, TILE_W, TILE_H);
      ctx.fill();
      if (inside) {
        const region = REGIONS.find((r) => r.id === regionAt(x, y));
        if (region) { ctx.fillStyle = region.tint; diamond(ctx, c.x, c.y, TILE_W, TILE_H); ctx.fill(); }
        if (!isRegionUnlocked(state, regionAt(x, y))) {
          ctx.fillStyle = 'rgba(30,50,40,0.38)'; diamond(ctx, c.x, c.y, TILE_W, TILE_H); ctx.fill();
        }
        ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 1; ctx.stroke();
      }
    }
  }
  // borda do território
  const corners = [isoToWorld(0, 0), isoToWorld(g, 0), isoToWorld(g, g), isoToWorld(0, g)];
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3; ctx.setLineDash([8, 6]);
  ctx.beginPath();
  ctx.moveTo(corners[0].x, corners[0].y);
  for (let i = 1; i < 4; i++) ctx.lineTo(corners[i].x, corners[i].y);
  ctx.closePath(); ctx.stroke();
  ctx.setLineDash([]);
  // nomes das regiões (quadrantes) + cadeado nas bloqueadas
  ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'center';
  for (const region of REGIONS) {
    const bounds = { centro: [2, 6.5], residencial: [13, 1], comercial: [1, 13.5], industrial: [13, 14] }[region.id];
    if (!bounds || bounds[0] > g || bounds[1] > g) continue;
    const c = isoToWorld(Math.min(bounds[0], g - 1), Math.min(bounds[1], g - 1));
    const unlocked = isRegionUnlocked(state, region.id);
    const label = `${region.emoji} ${region.name}${unlocked ? '' : ' 🔒'}`;
    ctx.fillStyle = 'rgba(20,50,30,0.45)';
    const w = ctx.measureText(label).width + 16;
    ctx.beginPath(); ctx.roundRect(c.x - w / 2, c.y - 30, w, 20, 10); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillText(label, c.x, c.y - 16);
  }
  // árvores decorativas fora do território
  const treeSpots = [[-2, 1], [-1, -2], [g + 1, 2], [2, g + 1], [g + 1, g - 1], [-2, g - 2], [g - 2, -2]];
  for (const [tx, ty] of (fx.quality === 'baixa' ? treeSpots.slice(0, 2) : treeSpots)) {
    const c = isoToWorld(tx + 0.5, ty + 0.5);
    drawTree(ctx, c.x, c.y, 1.1);
  }

  // terreno procedural (semente da cidade): rio, floresta, montanha,
  // litoral e jazida desenhados sem bloquear construção
  activeTheme = CITY_THEMES.find((t) => t.id === state.cityTheme) || CITY_THEMES[0];
  const terrain = state.terrain || { features: [] };
  for (const f of terrain.features || []) {
    const c = isoToWorld(f.x + 0.5, f.y + 0.5);
    if (f.kind === 'river' || f.kind === 'coast') {
      ctx.fillStyle = f.kind === 'river' ? 'rgba(64,156,255,0.8)' : 'rgba(255,224,150,0.55)';
      diamond(ctx, c.x, c.y, TILE_W * 0.96, TILE_H * 0.96); ctx.fill();
    } else if (f.kind === 'forest') {
      drawTree(ctx, c.x - 8, c.y + 3, 0.75); drawTree(ctx, c.x + 9, c.y - 2, 0.6);
    } else if (f.kind === 'mountain') {
      ctx.fillStyle = '#8d99ae';
      ctx.beginPath(); ctx.moveTo(c.x - 20, c.y + 6); ctx.lineTo(c.x, c.y - 26); ctx.lineTo(c.x + 20, c.y + 6); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.moveTo(c.x - 7, c.y - 15); ctx.lineTo(c.x, c.y - 26); ctx.lineTo(c.x + 7, c.y - 15); ctx.closePath(); ctx.fill();
    } else if (f.kind === 'deposit') {
      ctx.font = '16px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('💎', c.x, c.y + 4);
    }
  }
  if (terrain.feature && terrain.feature !== 'planicie') {
    const labels = { rio: '🌊 Rio', floresta: '🌲 Floresta', montanha: '⛰️ Montanhas', litoral: '🏖️ Litoral', jazida: '💎 Jazida' };
    ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center';
    const c = isoToWorld(1, g - 0.4);
    const label = labels[terrain.feature] || terrain.feature;
    ctx.fillStyle = 'rgba(20,50,30,0.45)';
    const w = ctx.measureText(label).width + 14;
    ctx.beginPath(); ctx.roundRect(c.x - w / 2, c.y - 26, w, 18, 9); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.fillText(label, c.x, c.y - 13);
  }
  // fantasma de posicionamento
  if (opts.ghost) {
    const def = BUILDINGS[opts.ghost.type];
    const c = isoToWorld(opts.ghost.x + def.size / 2, opts.ghost.y + def.size / 2);
    ctx.fillStyle = opts.ghost.valid ? 'rgba(46,204,113,0.55)' : 'rgba(231,76,60,0.55)';
    diamond(ctx, c.x, c.y, TILE_W * def.size, TILE_H * def.size);
    ctx.fill();
    ctx.strokeStyle = opts.ghost.valid ? '#27ae60' : '#c0392b'; ctx.lineWidth = 2; ctx.stroke();
    if (opts.ghost.valid) {
      drawBuilding(ctx, { type: opts.ghost.type, x: opts.ghost.x, y: opts.ghost.y, level: 1, rotation: opts.ghost.rotation || 0, stored: 0, placedAt: now - 1000, readyAt: now - 1 }, now, animTime, fx);
    }
  }

  // Fase 8: destaque opcional do terreno sugerido pelo planejamento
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

  // edifícios ordenados por profundidade
  const sorted = [...state.buildings].sort((a, b) => (a.x + a.y) - (b.x + b.y));
  for (const b of sorted) {
    if (opts.selectedId === b.id) {
      const def = BUILDINGS[b.type];
      const c = isoToWorld(b.x + def.size / 2, b.y + def.size / 2);
      ctx.strokeStyle = '#ffd43b'; ctx.lineWidth = 3;
      diamond(ctx, c.x, c.y, TILE_W * def.size * 1.02, TILE_H * def.size * 1.02);
      ctx.stroke();
    }
    drawBuilding(ctx, b, now, animTime, fx);
  }

  // moradores animados (simplificados, conforme GDD)
  if (state.buildings.length >= 2) {
    const peopleColors = ['#e04b5a', '#3b6ea5', '#f2b63c', '#8e5bb5', '#2e9e6b'];
    const residentCount = !fx.animations || fx.quality === 'baixa' ? 0 : fx.quality === 'media' ? 3 : 6;
    for (let i = 0; i < residentCount; i++) {
      const t = (animTime / 6000 + i / 6) % 1;
      const px = 0.5 + t * (g - 1);
      const py = ((i * 2.3) % g) + Math.sin(animTime / 400 + i) * 0.08;
      const c = isoToWorld(px, py);
      ctx.fillStyle = peopleColors[i % peopleColors.length];
      ctx.beginPath(); ctx.arc(c.x, c.y - 7, 4, 0, Math.PI * 2); ctx.fill();
      ctx.fillRect(c.x - 3, c.y - 4, 6, 8);
    }
  }

  ctx.restore();
}
