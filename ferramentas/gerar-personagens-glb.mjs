// Gerador procedural dos 5 personagens do Capotou em GLB (glTF 2.0 binário).
// Node puro, sem dependências: geometria, rig, texturas PBR (PNG via zlib)
// e o container GLB são escritos aqui. Definições vêm de
// src/three/archetypes.js (ARCHETYPES) — nada é duplicado.
//
// Uso:  node ferramentas/gerar-personagens-glb.mjs [id ...]
// Saída: assets/personagens/{bartender,regular,businessman,old_woman,punk}.glb
//        + assets/personagens/README.md (tabela regenerada a cada execução)
//
// Cada modelo: T-pose (braços horizontais), de frente para +Z, pés em y=0,
// altura total = archetype.height, rig humanoid nomeado
// (Hips/Spine/Chest/Neck/Head/Shoulder/UpperArm/Forearm/Hand/UpperLeg/
// LowerLeg/Foot, .L/.R), skin com inverseBindMatrices e JOINTS_0/WEIGHTS_0,
// materiais PBR com baseColor/normal/metallicRoughness embutidos.

import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ARCHETYPES } from '../src/three/archetypes.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = join(ROOT, 'assets', 'personagens');

// ---------------------------------------------------------------- utils
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const TAU = Math.PI * 2;

function mulberry32(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hashStr(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

// cor hex sRGB -> [r,g,b] 0..255 ; shade/mix em espaço sRGB (para textura)
function hexRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const shade = (c, k) => c.map((v) => clamp(Math.round(v * k), 0, 255));
const mixc = (a, b, t) => a.map((v, i) => Math.round(lerp(v, b[i], t)));
// hex sRGB -> fator linear (baseColorFactor do glTF é linear)
function hexLinear(hex) {
  return hexRgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
}

// value-noise tileável (lattice com wrap no período)
function makeNoise(seed) {
  const rand = mulberry32(seed);
  const perm = new Uint8Array(512);
  const p = [...Array(256).keys()];
  for (let i = 255; i > 0; i--) { const j = (rand() * (i + 1)) | 0; [p[i], p[j]] = [p[j], p[i]]; }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  const lat = (ix, iy, period) => {
    const x = ((ix % period) + period) % period;
    const y = ((iy % period) + period) % period;
    return perm[(perm[x & 255] + y) & 255] / 255;
  };
  // x,y em [0,1); period = células no tile
  function noise(x, y, period) {
    const fx = x * period, fy = y * period;
    const ix = Math.floor(fx), iy = Math.floor(fy);
    let tx = fx - ix, ty = fy - iy;
    tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
    const a = lat(ix, iy, period), b = lat(ix + 1, iy, period);
    const c = lat(ix, iy + 1, period), d = lat(ix + 1, iy + 1, period);
    return lerp(lerp(a, b, tx), lerp(c, d, tx), ty);
  }
  function fbm(x, y, period, oct = 4) {
    let sum = 0, amp = 0.5, per = period;
    for (let o = 0; o < oct; o++) { sum += amp * noise(x, y, per); per *= 2; amp *= 0.5; }
    return sum / (1 - Math.pow(0.5, oct));
  }
  return { noise, fbm, rand };
}

// ---------------------------------------------------------------- PNG
const CRC_TABLE = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function pngChunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
// pixels: Uint8Array RGB ou RGBA, w*h*channels. Filtro por linha (heurística).
function encodePNG(w, h, pixels, channels = 3) {
  const stride = w * channels;
  const raw = Buffer.alloc(h * (stride + 1));
  const paeth = (a, b, c) => {
    const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
    return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
  };
  for (let y = 0; y < h; y++) {
    const rowOff = y * (stride + 1);
    let bestFilter = 0, bestScore = Infinity, bestRow = null;
    for (let f = 0; f <= 4; f++) {
      const row = new Uint8Array(stride);
      let score = 0;
      for (let x = 0; x < stride; x++) {
        const cur = pixels[y * stride + x];
        const left = x >= channels ? pixels[y * stride + x - channels] : 0;
        const up = y > 0 ? pixels[(y - 1) * stride + x] : 0;
        const upLeft = y > 0 && x >= channels ? pixels[(y - 1) * stride + x - channels] : 0;
        let pred = 0;
        if (f === 1) pred = left; else if (f === 2) pred = up;
        else if (f === 3) pred = (left + up) >> 1; else if (f === 4) pred = paeth(left, up, upLeft);
        const v = (cur - pred) & 255;
        row[x] = v;
        score += v < 128 ? v : 256 - v;
      }
      if (score < bestScore) { bestScore = score; bestFilter = f; bestRow = row; }
    }
    raw[rowOff] = bestFilter;
    raw.set(bestRow, rowOff + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = channels === 4 ? 6 : 2; // 8-bit RGBA/RGB
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', deflateSync(raw, { level: 9 })),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

// ---------------------------------------------------------------- texturas
// Cada tipo devolve { albedo, normal, mr } como Buffers PNG.
// albedo "cinza" (luminância ~0.7..1) é tingido pelo baseColorFactor;
// tipos coloridos (plaid/floral/graphic/patch/skin/hair/denim) já trazem a
// cor e usam fator branco. mr: G = roughness absoluto, B = 255 (metalness
// vem do metallicFactor).
const textureCache = new Map();

function mrTexture(rough) {
  const bucket = Math.round(rough / 0.05) * 0.05;
  const key = 'mr|' + bucket.toFixed(2);
  if (textureCache.has(key)) return textureCache.get(key);
  const w = 64, h = 64, N = makeNoise(hashStr(key));
  const px = new Uint8Array(w * h * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    const n = N.fbm(x / w, y / h, 8, 3);
    px[i * 3] = 255;
    px[i * 3 + 1] = Math.round(clamp(bucket + (n - 0.5) * 0.12, 0.03, 1) * 255 / 4) * 4;
    px[i * 3 + 2] = 255;
  }
  const img = { key, png: encodePNG(w, h, px) };
  textureCache.set(key, img);
  return img;
}

function textureSet(type, opts = {}) {
  const { rough: _rough, ...patternOpts } = opts;
  const key = type + '|' + JSON.stringify(patternOpts);
  if (textureCache.has(key)) return textureCache.get(key);

  const size = opts.size || ({ plaid: 192, floral: 192, graphic: 192, patch: 192, flat: 32, metal: 32, lip: 64 }[type] || 96);
  const w = size, h = size;
  const N = makeNoise(hashStr(key));
  const base = opts.color ? hexRgb(opts.color) : [235, 235, 235];
  const roughBase = opts.rough ?? 0.8;
  const albedo = new Uint8Array(w * h * 3);
  const height = new Float32Array(w * h);

  // arranhões pré-gerados (couro riscado)
  let scratches = null;
  if (type === 'leather' && opts.scratched) {
    scratches = [];
    for (let i = 0; i < 26; i++) {
      const x = N.rand(), y = N.rand(), ang = N.rand() * TAU, len = 0.08 + N.rand() * 0.3;
      scratches.push([x, y, x + Math.cos(ang) * len, y + Math.sin(ang) * len]);
    }
  }
  const segDist = (px, py, s) => {
    // distância com wrap de tile (testa 9 cópias só no eixo que importa: usa clamp simples)
    const dx = s[2] - s[0], dy = s[3] - s[1];
    const t = clamp(((px - s[0]) * dx + (py - s[1]) * dy) / (dx * dx + dy * dy || 1), 0, 1);
    const ex = s[0] + dx * t - px, ey = s[1] + dy * t - py;
    return Math.hypot(ex, ey);
  };
  // flores do floral (centros em grade com jitter, wrap)
  let flowers = null;
  if (type === 'floral') {
    flowers = [];
    const cell = 4;
    for (let gy = 0; gy < cell; gy++) for (let gx = 0; gx < cell; gx++) {
      flowers.push({
        x: (gx + 0.25 + N.rand() * 0.5) / cell, y: (gy + 0.25 + N.rand() * 0.5) / cell,
        r: 0.045 + N.rand() * 0.03, hue: N.rand(),
      });
    }
  }

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const u = x / w, v = y / h, i = y * w + x;
      let col = base, ht = 0.5, rg = roughBase;
      switch (type) {
        case 'skin': {
          const blotch = N.fbm(u, v, 6, 3);
          const pore = N.noise(u, v, 28);
          col = shade(base, 0.98 + blotch * 0.04);
          col = mixc(col, shade(base, 1.03), Math.max(0, pore - 0.72) * 0.5);
          // rugas: linhas horizontais onduladas, intensidade = ageK
          const age = opts.ageK ?? 0.4;
          const wr = Math.abs(Math.sin((v * 26 + N.fbm(u, v, 4, 2) * 1.6) * Math.PI));
          const wrinkle = Math.pow(1 - wr, 14) * age;
          col = shade(col, 1 - wrinkle * 0.06);
          // manchas de idade
          const spot = N.fbm(u + 0.37, v + 0.11, 14, 3);
          if (spot > 0.78) col = mixc(col, shade(base, 0.93), (spot - 0.78) * 0.7 * age);
          ht = 0.5 + (pore - 0.5) * 0.05 - wrinkle * 0.18;
          rg = roughBase + (blotch - 0.5) * 0.14;
          break;
        }
        case 'hair': {
          // fios ao longo de v, variação forte em u; mistura grisalha por fio
          const strand = N.noise(u, v * 0.25, 128);
          const strand2 = N.noise(u + 0.5, v * 0.2, 64);
          const grey = opts.greyMix ?? 0;
          const isGrey = strand2 > 1 - grey * 0.85;
          col = shade(base, 0.88 + strand * 0.30);
          if (isGrey) col = mixc(col, [205, 200, 192], 0.6);
          ht = 0.5 + (strand - 0.5) * 0.35;
          rg = roughBase + (strand - 0.5) * 0.18;
          break;
        }
        case 'leather': {
          const grain = N.fbm(u, v, 24, 4);
          const crack = 1 - Math.abs(2 * N.fbm(u + 0.21, v + 0.43, 10, 3) - 1);
          const pore = N.noise(u, v, 110);
          let lum = 0.90 + grain * 0.16 - Math.pow(crack, 9) * 0.12 + (pore - 0.5) * 0.06;
          if (opts.worn) { // couro gasto: áreas claras de desgaste
            const wear = N.fbm(u + 0.6, v + 0.2, 5, 3);
            lum += Math.max(0, wear - 0.58) * 0.35;
            rg = roughBase + Math.max(0, wear - 0.58) * 0.3;
          }
          if (scratches) {
            let d = 9;
            for (const s of scratches) d = Math.min(d, segDist(u, v, s));
            const sc = Math.max(0, 1 - d * 160);
            lum += sc * 0.25; ht -= sc * 0.25;
          }
          col = [lum * 255, lum * 250, lum * 242];
          ht += (grain - 0.5) * 0.25 - Math.pow(crack, 9) * 0.25;
          rg += (grain - 0.5) * 0.16;
          break;
        }
        case 'cotton': {
          const weave = ((x >> 1) + (y >> 1)) % 2 ? 0.965 : 1.0;
          const n = N.fbm(u, v, 18, 3);
          const lum = (0.94 + n * 0.09) * weave;
          col = [lum * 255, lum * 253, lum * 248];
          ht = 0.5 + (weave - 0.98) * 0.8 + (n - 0.5) * 0.12;
          rg = roughBase + (n - 0.5) * 0.08;
          break;
        }
        case 'plaid': { // xadrez desbotado (cores reais)
          const band = (t, period, width) => {
            const f = ((t % period) + period) % period;
            return f < width ? 1 : 0;
          };
          const dark = shade(base, 0.55), light = mixc(base, [242, 227, 198], 0.55);
          col = shade(base, 0.94 + N.fbm(u, v, 8, 3) * 0.12);
          if (band(u, 0.25, 0.085)) col = mixc(col, dark, 0.72);
          if (band(v, 0.25, 0.085)) col = mixc(col, dark, 0.55);
          if (band(u + 0.125, 0.25, 0.018)) col = mixc(col, light, 0.85);
          if (band(v + 0.125, 0.25, 0.018)) col = mixc(col, light, 0.7);
          const fade = N.fbm(u + 0.3, v + 0.7, 5, 3);
          col = mixc(col, [226, 216, 200], Math.max(0, fade - 0.6) * 0.5); // desbotado
          const weave = ((x >> 1) + (y >> 1)) % 2 ? 0.97 : 1.0;
          col = shade(col, weave);
          ht = 0.5 + (weave - 0.985) * 0.7;
          rg = roughBase;
          break;
        }
        case 'denim': {
          const twill = 0.94 + 0.09 * Math.sin((x + y * 2) * Math.PI / 2.2);
          const streak = N.noise(u, v * 0.12, 72);
          const fade = N.fbm(u, v, 6, 3);
          col = shade(base, twill * (0.90 + streak * 0.18));
          col = mixc(col, mixc(base, [235, 240, 245], 0.65), Math.max(0, fade - 0.62) * 0.6);
          ht = 0.5 + (twill - 0.985) * 0.7;
          rg = roughBase + (fade - 0.5) * 0.1;
          break;
        }
        case 'wool': {
          const n = N.fbm(u, v, 32, 4);
          const fleck = N.noise(u, v, 160);
          let lum = 0.93 + n * 0.15 + (fleck > 0.93 ? 0.12 : fleck < 0.07 ? -0.1 : 0);
          if (opts.stripe && (x % 16 === 0)) lum += 0.13; // risca de giz sutil
          col = [lum * 255, lum * 254, lum * 252];
          ht = 0.5 + (n - 0.5) * 0.18;
          rg = roughBase;
          break;
        }
        case 'knit': { // tricô com relevo (pontos em V)
          const colW = 11, rowH = 9;
          const cx = (x % colW) / colW, cy = (y % rowH) / rowH;
          const vShape = Math.abs(Math.abs(cx - 0.5) * 2 - cy); // sulco do V
          const stitch = 1 - Math.min(1, vShape * 2.4);
          const n = N.fbm(u, v, 20, 3);
          const lum = (0.88 + stitch * 0.16) * (0.96 + n * 0.07);
          col = [lum * 255, lum * 250, lum * 240];
          ht = 0.35 + stitch * 0.45;
          rg = roughBase;
          break;
        }
        case 'floral': { // floral desbotado (cores reais)
          const n = N.fbm(u, v, 10, 3);
          col = shade(base, 0.92 + n * 0.14);
          // folhinhas
          const leaf = N.noise(u + 0.13, v + 0.29, 28);
          if (leaf > 0.78) col = mixc(col, [86, 118, 84], 0.55);
          for (const f of flowers) {
            let dx = Math.abs(u - f.x); dx = Math.min(dx, 1 - dx);
            let dy = Math.abs(v - f.y); dy = Math.min(dy, 1 - dy);
            const d = Math.hypot(dx, dy);
            if (d < f.r) {
              const ang = Math.atan2(dy * Math.sign(v - f.y || 1), dx * Math.sign(u - f.x || 1));
              const petal = 0.72 + 0.28 * Math.sin(ang * 5 + f.hue * 9);
              if (d < f.r * petal) {
                const petalCol = f.hue > 0.5 ? [232, 183, 200] : [240, 226, 205];
                col = mixc(col, petalCol, 0.88);
                if (d < f.r * 0.3) col = mixc(col, [214, 164, 92], 0.9); // miolo
              }
            }
          }
          col = mixc(col, [232, 226, 210], 0.16 + Math.max(0, n - 0.62) * 0.4); // desbotado
          ht = 0.5 + (n - 0.5) * 0.2;
          rg = roughBase;
          break;
        }
        case 'graphic': case 'patch': {
          // estampa de banda / patch: fundo = cor da peça, desenho central
          col = shade(base, 0.95 + N.fbm(u, v, 14, 3) * 0.1);
          const cx = u - 0.5, cy = v - 0.46;
          const d = Math.hypot(cx, cy * 1.12);
          const accent = opts.accent ? hexRgb(opts.accent) : [255, 95, 162];
          if (d < 0.30 && d > 0.265) col = accent; // anel
          if (d <= 0.265) col = shade(base, 1.25);
          // raio central
          const bolt = Math.abs(cx + cy * 0.55) < 0.045 - Math.abs(cy) * 0.12 && Math.abs(cy) < 0.19;
          if (bolt) col = [245, 220, 120];
          // "texto" da banda: barras irregulares sob o círculo
          if (v > 0.80 && v < 0.90) {
            const seg = Math.floor(u * 14);
            const on = mulberry32(seg * 7 + 3)() > 0.3 && u > 0.18 && u < 0.82;
            const within = (u * 14) % 1 > 0.18 && (u * 14) % 1 < 0.82;
            if (on && within) col = mixc(col, [238, 234, 226], 0.9);
          }
          if (type === 'patch') { // borda costurada do patch
            const edge = Math.min(u, 1 - u, v, 1 - v);
            if (edge < 0.035) col = accent;
            else if (edge < 0.055 && ((x + y) % 6 < 3)) col = [240, 238, 230];
          }
          ht = 0.5 + (d < 0.30 ? 0.06 : 0);
          rg = roughBase;
          break;
        }
        case 'cap': { // boné: gomos com costura
          const seam = (u * 6) % 1;
          const n = N.fbm(u, v, 16, 3);
          let lum = 0.9 + n * 0.14;
          if (seam < 0.02 || seam > 0.98) lum *= 0.72;
          col = [lum * 255, lum * 253, lum * 250];
          ht = 0.5 - (seam < 0.02 || seam > 0.98 ? 0.35 : 0) + (n - 0.5) * 0.2;
          rg = roughBase;
          break;
        }
        case 'rubber': {
          const n = N.fbm(u, v, 40, 3);
          const lum = 0.82 + n * 0.3;
          col = [lum * 255, lum * 255, lum * 255];
          ht = 0.5 + (n - 0.5) * 0.25;
          rg = roughBase;
          break;
        }
        case 'metal': {
          const brush = N.noise(u * 0.2, v, 90);
          const lum = 0.9 + brush * 0.16;
          col = [lum * 255, lum * 255, lum * 255];
          ht = 0.5 + (brush - 0.5) * 0.12;
          rg = roughBase + (brush - 0.5) * 0.12;
          break;
        }
        case 'lip': {
          const lines = Math.abs(Math.sin(u * 90 + N.fbm(u, v, 6, 2) * 4));
          col = shade(base, 0.9 + lines * 0.16);
          ht = 0.5 - Math.pow(1 - lines, 6) * 0.4;
          rg = roughBase;
          break;
        }
        default: { // flat: quase liso, leve variação
          const n = N.fbm(u, v, 10, 3);
          const lum = 0.94 + n * 0.1;
          col = [lum * 255, lum * 255, lum * 255];
          ht = 0.5 + (n - 0.5) * 0.15;
          rg = roughBase;
        }
      }
      // quantização leve ajuda o PNG a comprimir
      albedo[i * 3] = clamp(Math.round(col[0] / 4) * 4, 0, 255);
      albedo[i * 3 + 1] = clamp(Math.round(col[1] / 4) * 4, 0, 255);
      albedo[i * 3 + 2] = clamp(Math.round(col[2] / 4) * 4, 0, 255);
      height[i] = ht;
    }
  }

  // normal map a partir do height (Sobel com wrap), em meia resolução:
  // o detalhe fino fica no albedo e o PNG do normal comprime muito melhor
  const strength = (opts.normalStrength ?? 1.6) * 0.55;
  const nw = Math.max(32, w >> 1), nh = Math.max(32, h >> 1);
  const hSmall = new Float32Array(nw * nh);
  for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) {
    const sx = Math.floor(x * w / nw), sy = Math.floor(y * h / nh);
    hSmall[y * nw + x] = (height[sy * w + sx] + height[sy * w + (sx + 1) % w]
      + height[((sy + 1) % h) * w + sx] + height[((sy + 1) % h) * w + (sx + 1) % w]) / 4;
  }
  const normal = new Uint8Array(nw * nh * 3);
  for (let y = 0; y < nh; y++) {
    for (let x = 0; x < nw; x++) {
      const i = y * nw + x;
      const xl = hSmall[y * nw + ((x - 1 + nw) % nw)], xr = hSmall[y * nw + ((x + 1) % nw)];
      const yu = hSmall[((y - 1 + nh) % nh) * nw + x], yd = hSmall[((y + 1) % nh) * nw + x];
      let nx = (xl - xr) * strength, ny = (yd - yu) * strength, nz = 1;
      const inv = 1 / Math.hypot(nx, ny, nz);
      normal[i * 3] = Math.round((nx * inv * 0.5 + 0.5) * 255 / 4) * 4;
      normal[i * 3 + 1] = Math.round((ny * inv * 0.5 + 0.5) * 255 / 4) * 4;
      normal[i * 3 + 2] = Math.round((nz * inv * 0.5 + 0.5) * 255 / 4) * 4;
    }
  }

  const set = {
    albedo: { key: key + ':a', png: encodePNG(w, h, albedo) },
    normal: { key: key + ':n', png: encodePNG(nw, nh, normal) },
    mr: mrTexture(opts.rough ?? 0.8),
  };
  textureCache.set(key, set);
  return set;
}

// ---------------------------------------------------------------- geometria
// Matrizes 4x4 column-major (convenção glTF).
const IDENT = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
function matMul(a, b) {
  const o = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    let s = 0;
    for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
    o[c * 4 + r] = s;
  }
  return o;
}
function compose(pos = [0, 0, 0], euler = [0, 0, 0], scale = [1, 1, 1]) {
  const [rx, ry, rz] = euler;
  const cx = Math.cos(rx), sx = Math.sin(rx), cy = Math.cos(ry), sy = Math.sin(ry), cz = Math.cos(rz), sz = Math.sin(rz);
  const Rx = [1, 0, 0, 0, 0, cx, sx, 0, 0, -sx, cx, 0, 0, 0, 0, 1];
  const Ry = [cy, 0, -sy, 0, 0, 1, 0, 0, sy, 0, cy, 0, 0, 0, 0, 1];
  const Rz = [cz, sz, 0, 0, -sz, cz, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  const S = [scale[0], 0, 0, 0, 0, scale[1], 0, 0, 0, 0, scale[2], 0, 0, 0, 0, 1];
  const T = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, pos[0], pos[1], pos[2], 1];
  return matMul(T, matMul(Ry, matMul(Rx, matMul(Rz, S))));
}
const xformPoint = (m, p) => [
  m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12],
  m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13],
  m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14],
];
function xformNormal(m, n) {
  // inversa transposta da 3x3 superior (via cofatores)
  const a = m[0], b = m[4], c = m[8], d = m[1], e = m[5], f = m[9], g = m[2], h = m[6], i = m[10];
  const A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g;
  const det = a * A + b * B + c * C || 1;
  const inv = [
    A / det, -(b * i - c * h) / det, (b * f - c * e) / det,
    B / det, (a * i - c * g) / det, -(a * f - c * d) / det,
    C / det, -(a * h - b * g) / det, (a * e - b * d) / det,
  ];
  // normal' = inv^T * n
  const x = inv[0] * n[0] + inv[3] * n[1] + inv[6] * n[2];
  const y = inv[1] * n[0] + inv[4] * n[1] + inv[7] * n[2];
  const z = inv[2] * n[0] + inv[5] * n[1] + inv[8] * n[2];
  const l = Math.hypot(x, y, z) || 1;
  return [x / l, y / l, z / l];
}
const vsub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const vadd = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const vscale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const vdot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const vcross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const vnorm = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

// primitiva indexada {pos, uv, idx}; normais suaves calculadas e soldadas
// por posição (fecha costuras de UV e polos).
function finalize(pos, uv, idx, weld = true) {
  const nor = new Float32Array(pos.length);
  for (let t = 0; t < idx.length; t += 3) {
    const [ia, ib, ic] = [idx[t], idx[t + 1], idx[t + 2]];
    const a = pos.slice(ia * 3, ia * 3 + 3), b = pos.slice(ib * 3, ib * 3 + 3), c = pos.slice(ic * 3, ic * 3 + 3);
    const n = vcross(vsub(b, a), vsub(c, a));
    for (const i of [ia, ib, ic]) { nor[i * 3] += n[0]; nor[i * 3 + 1] += n[1]; nor[i * 3 + 2] += n[2]; }
  }
  if (weld) {
    const groups = new Map();
    for (let i = 0; i < pos.length / 3; i++) {
      const k = `${pos[i * 3].toFixed(5)},${pos[i * 3 + 1].toFixed(5)},${pos[i * 3 + 2].toFixed(5)}`;
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(i);
    }
    for (const g of groups.values()) {
      if (g.length < 2) continue;
      let sx = 0, sy = 0, sz = 0;
      for (const i of g) { sx += nor[i * 3]; sy += nor[i * 3 + 1]; sz += nor[i * 3 + 2]; }
      for (const i of g) { nor[i * 3] = sx; nor[i * 3 + 1] = sy; nor[i * 3 + 2] = sz; }
    }
  }
  for (let i = 0; i < nor.length; i += 3) {
    const l = Math.hypot(nor[i], nor[i + 1], nor[i + 2]) || 1;
    nor[i] /= l; nor[i + 1] /= l; nor[i + 2] /= l;
  }
  return { pos, nor: [...nor], uv, idx };
}

// elipsoide paramétrico (φ=0 na frente +Z, θ=0 no topo). deform recebe o
// vetor unitário da esfera e devolve o vetor deformado (antes dos raios).
function ellipsoid(rx, ry, rz, opts = {}) {
  const segU = opts.segU || 20, segV = opts.segV || 14;
  const phi0 = opts.phiStart || 0, phiLen = opts.phiLength ?? TAU;
  const th0 = opts.thetaStart || 0, thLen = opts.thetaLength ?? Math.PI;
  const exp = opts.exp || 1; // <1 => superelipsoide "quadrado"
  const spow = (v) => Math.sign(v) * Math.pow(Math.abs(v), exp);
  const pos = [], uv = [], idx = [];
  for (let j = 0; j <= segV; j++) {
    const th = th0 + (j / segV) * thLen;
    for (let i = 0; i <= segU; i++) {
      const ph = phi0 + (i / segU) * phiLen;
      let unit = [Math.sin(th) * Math.sin(ph), Math.cos(th), Math.sin(th) * Math.cos(ph)];
      if (opts.deform) unit = opts.deform(unit, th, ph);
      pos.push(spow(unit[0]) * rx, spow(unit[1]) * ry, spow(unit[2]) * rz);
      uv.push(i / segU, j / segV);
    }
  }
  for (let j = 0; j < segV; j++) for (let i = 0; i < segU; i++) {
    const a = j * (segU + 1) + i, b = a + 1, c = a + segU + 1, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  return finalize(pos, uv, idx);
}

// varredura de anéis elípticos ao longo de pontos (tronco, membros, tubos).
// radii[i] = [raio no eixo A, raio no eixo B] do frame (transporte paralelo).
function sweep(points, radii, opts = {}) {
  const seg = opts.seg || 20;
  let pts = points.map((p) => [...p]), rads = radii.map((r) => [...r]);
  const capLen = (r) => Math.max(r[0], r[1]) * 0.95;
  if (opts.capStart) {
    const t = vnorm(vsub(pts[0], pts[1]));
    const r = rads[0];
    pts = [vadd(pts[0], vscale(t, capLen(r))), vadd(pts[0], vscale(t, capLen(r) * 0.55)), ...pts];
    rads = [[r[0] * 0.22, r[1] * 0.22], [r[0] * 0.72, r[1] * 0.72], ...rads];
  }
  if (opts.capEnd) {
    const n = pts.length;
    const t = vnorm(vsub(pts[n - 1], pts[n - 2]));
    const r = rads[n - 1];
    pts = [...pts, vadd(pts[n - 1], vscale(t, capLen(r) * 0.55)), vadd(pts[n - 1], vscale(t, capLen(r)))];
    rads = [...rads, [r[0] * 0.72, r[1] * 0.72], [r[0] * 0.22, r[1] * 0.22]];
  }
  // frames por transporte paralelo
  const tangents = pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    return vnorm(vsub(b, a));
  });
  let A;
  {
    const t = tangents[0];
    const ref = Math.abs(t[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0];
    A = vnorm(vcross(ref, t));
  }
  const frames = tangents.map((t) => {
    A = vnorm(vsub(A, vscale(t, vdot(A, t))));
    const B = vcross(t, A);
    return [A, B];
  });
  // coordenada v: comprimento acumulado ou explícita
  let vs;
  if (opts.vCoords && !opts.capStart && !opts.capEnd) vs = opts.vCoords;
  else {
    vs = [0];
    for (let i = 1; i < pts.length; i++) vs.push(vs[i - 1] + Math.hypot(...vsub(pts[i], pts[i - 1])));
  }
  const [us, vsc] = opts.uvScale || [1, 1];
  const pos = [], uv = [], idx = [];
  pts.forEach((p, j) => {
    const [fa, fb] = frames[j];
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * TAU;
      const mod = opts.radiusMod ? opts.radiusMod(a, j / (pts.length - 1)) : 1;
      const off = vadd(vscale(fa, Math.cos(a) * rads[j][0] * mod), vscale(fb, Math.sin(a) * rads[j][1] * mod));
      pos.push(p[0] + off[0], p[1] + off[1], p[2] + off[2]);
      uv.push((i / seg) * us, vs[j] * vsc);
    }
  });
  for (let j = 0; j < pts.length - 1; j++) for (let i = 0; i < seg; i++) {
    const a = j * (seg + 1) + i, b = a + 1, c = a + seg + 1, d = c + 1;
    idx.push(a, b, c, b, d, c);
  }
  return finalize(pos, uv, idx);
}

// tubo entre dois pontos com perfil de raio (bulge no meio opcional)
function tubeBetween(a, b, r0, r1, opts = {}) {
  const steps = opts.steps || 3;
  const pts = [], rads = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    pts.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]);
    const bulge = 1 + (opts.bulge || 0) * Math.sin(t * Math.PI);
    const r = lerp(r0, r1, t) * bulge;
    const flat = opts.flat || 1;
    rads.push([r, r * flat]);
  }
  return sweep(pts, rads, { seg: opts.seg || 10, capStart: opts.capStart, capEnd: opts.capEnd, uvScale: opts.uvScale || [2, 3] });
}

// folha paramétrica (avental, painéis de jaqueta, cabelo, saia...)
function sheet(fn, nu, nv, opts = {}) {
  const pos = [], uv = [], idx = [];
  const [us, vsc] = opts.uvScale || [1, 1];
  for (let j = 0; j <= nv; j++) {
    for (let i = 0; i <= nu; i++) {
      const u = i / nu, v = j / nv;
      const p = fn(u, v);
      pos.push(p[0], p[1], p[2]);
      uv.push(u * us, v * vsc);
    }
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
    if (opts.flip) idx.push(a, b, c, b, d, c);
    else idx.push(a, c, b, b, c, d);
  }
  return finalize(pos, uv, idx, opts.weld !== false);
}

// folha quadrilateral bilinear com abaulamento em +Z local
function quadSheet(p00, p10, p11, p01, bulge = 0, nu = 6, nv = 6) {
  return sheet((u, v) => {
    const top = [lerp(p00[0], p10[0], u), lerp(p00[1], p10[1], u), lerp(p00[2], p10[2], u)];
    const bot = [lerp(p01[0], p11[0], u), lerp(p01[1], p11[1], u), lerp(p01[2], p11[2], u)];
    return [lerp(top[0], bot[0], v), lerp(top[1], bot[1], v),
      lerp(top[2], bot[2], v) + bulge * Math.sin(u * Math.PI) * Math.sin(v * Math.PI)];
  }, nu, nv, { uvScale: [1, 1] });
}

function torus(R, r, opts = {}) {
  const segU = opts.segU || 24, segV = opts.segV || 8;
  const arc = opts.arc ?? TAU, arc0 = opts.arcStart || 0;
  const pos = [], uv = [], idx = [];
  for (let j = 0; j <= segV; j++) {
    const v = (j / segV) * TAU;
    for (let i = 0; i <= segU; i++) {
      const u = arc0 + (i / segU) * arc;
      const ring = R + r * Math.cos(v);
      pos.push(ring * Math.cos(u), ring * Math.sin(u), r * Math.sin(v));
      uv.push(i / segU * (opts.uvU || 4), j / segV);
    }
  }
  for (let j = 0; j < segV; j++) for (let i = 0; i < segU; i++) {
    const a = j * (segU + 1) + i, b = a + 1, c = a + segU + 1, d = c + 1;
    idx.push(a, b, c, b, d, c);
  }
  return finalize(pos, uv, idx);
}

function disc(rx, ry, opts = {}) {
  const seg = opts.seg || 20;
  const pos = [0, 0, 0], uv = [0.5, 0.5], idx = [];
  for (let i = 0; i <= seg; i++) {
    const a = (i / seg) * TAU;
    pos.push(Math.cos(a) * rx, Math.sin(a) * ry, 0);
    uv.push(0.5 + Math.cos(a) * 0.5, 0.5 + Math.sin(a) * 0.5);
  }
  for (let i = 1; i <= seg; i++) idx.push(0, i, i + 1);
  return finalize(pos, uv, idx, false);
}

function box(w, h, d) {
  const x = w / 2, y = h / 2, z = d / 2;
  const faces = [
    [[-x, -y, z], [x, -y, z], [x, y, z], [-x, y, z]],       // +Z
    [[x, -y, -z], [-x, -y, -z], [-x, y, -z], [x, y, -z]],   // -Z
    [[x, -y, z], [x, -y, -z], [x, y, -z], [x, y, z]],       // +X
    [[-x, -y, -z], [-x, -y, z], [-x, y, z], [-x, y, -z]],   // -X
    [[-x, y, z], [x, y, z], [x, y, -z], [-x, y, -z]],       // +Y
    [[-x, -y, -z], [x, -y, -z], [x, -y, z], [-x, -y, z]],   // -Y
  ];
  const pos = [], uv = [], idx = [];
  faces.forEach((f, fi) => {
    const base = fi * 4;
    f.forEach((p, i) => { pos.push(...p); uv.push([0, 0, 1, 0, 1, 1, 0, 1][i * 2], [0, 0, 1, 0, 1, 1, 0, 1][i * 2 + 1]); });
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  });
  return finalize(pos, uv, idx, false);
}

// ---------------------------------------------------------------- builder
// Acumula geometria por material, já em espaço do modelo (T-pose), com
// JOINTS_0/WEIGHTS_0 por vértice.
class Builder {
  constructor(boneIndex) {
    this.boneIndex = boneIndex; // nome -> índice no skin.joints
    this.buckets = new Map();   // material -> {pos,nor,uv,joints,weights,idx}
  }
  bucket(mat) {
    if (!this.buckets.has(mat)) {
      this.buckets.set(mat, { pos: [], nor: [], uv: [], joints: [], weights: [], idx: [] });
    }
    return this.buckets.get(mat);
  }
  // skin: nome do bone, ou função(pMundo) -> [[bone, peso], ...] (até 4)
  add(mat, prim, matrix = IDENT, skin = 'Hips', opts = {}) {
    const b = this.bucket(mat);
    const base = b.pos.length / 3;
    const [us, vs] = opts.uvScale || [1, 1];
    const [uo, vo] = opts.uvOffset || [0, 0];
    const n = prim.pos.length / 3;
    for (let i = 0; i < n; i++) {
      const p = xformPoint(matrix, prim.pos.slice(i * 3, i * 3 + 3));
      const nr = xformNormal(matrix, prim.nor.slice(i * 3, i * 3 + 3));
      b.pos.push(...p);
      b.nor.push(...nr);
      b.uv.push(prim.uv[i * 2] * us + uo, prim.uv[i * 2 + 1] * vs + vo);
      const pairs = typeof skin === 'function' ? skin(p) : [[skin, 1]];
      const total = pairs.reduce((s, [, w]) => s + w, 0) || 1;
      for (let k = 0; k < 4; k++) {
        if (k < pairs.length) {
          b.joints.push(this.boneIndex[pairs[k][0]]);
          b.weights.push(pairs[k][1] / total);
        } else { b.joints.push(0); b.weights.push(0); }
      }
    }
    for (const i of prim.idx) b.idx.push(base + i);
  }
  // atalhos
  ell(mat, center, radii, skin, opts = {}) {
    // peças pequenas não precisam de muitos segmentos
    const rMax = Math.max(...radii);
    const capU = rMax < 0.008 ? 7 : rMax < 0.014 ? 10 : rMax < 0.02 ? 12 : rMax < 0.035 ? 15 : 34;
    const capV = rMax < 0.008 ? 5 : rMax < 0.014 ? 8 : rMax < 0.02 ? 9 : rMax < 0.035 ? 11 : 26;
    opts = { ...opts, segU: Math.min(opts.segU || capU, capU), segV: Math.min(opts.segV || capV, capV) };
    const prim = ellipsoid(radii[0], radii[1], radii[2], opts);
    this.add(mat, prim, compose(center, opts.rot || [0, 0, 0], opts.scale || [1, 1, 1]), skin, opts);
  }
  tube(mat, a, b, r0, r1, skin, opts = {}) {
    this.add(mat, tubeBetween(a, b, r0, r1, opts), IDENT, skin, opts);
  }
  sweep(mat, points, radii, skin, opts = {}) {
    this.add(mat, sweep(points, radii, opts), IDENT, skin, opts);
  }
  sheet(mat, fn, nu, nv, skin, opts = {}) {
    this.add(mat, sheet(fn, nu, nv, opts), IDENT, skin, opts);
  }
  torusAt(mat, center, R, r, skin, opts = {}) {
    const capU = R < 0.012 ? 14 : R < 0.03 ? 20 : 28;
    const capV = R < 0.012 ? 6 : 7;
    opts = { ...opts, segU: Math.min(opts.segU || capU, capU), segV: Math.min(opts.segV || capV, capV) };
    this.add(mat, torus(R, r, opts), compose(center, opts.rot || [0, 0, 0], opts.scale || [1, 1, 1]), skin, opts);
  }
  boxAt(mat, center, size, skin, opts = {}) {
    this.add(mat, box(size[0], size[1], size[2]), compose(center, opts.rot || [0, 0, 0]), skin, opts);
  }
  discAt(mat, center, rx, ry, skin, opts = {}) {
    this.add(mat, disc(rx, ry, opts), compose(center, opts.rot || [0, 0, 0]), skin, opts);
  }
}

// ---------------------------------------------------------------- materiais
// Registro por personagem: nome -> definição PBR. `colored: true` quando a
// textura já traz a cor (fator branco); senão a textura é luminância e o
// baseColorFactor tinge.
class Materials {
  constructor() { this.defs = new Map(); }
  def(name, d) { this.defs.set(name, d); return name; }
  // helpers comuns
  skin(color, ageK) {
    return this.def('skin', { tex: 'skin', texOpts: { color, ageK, rough: 0.62, normalStrength: 0.35 }, colored: true, rough: 0.62 });
  }
  hair(color, greyMix, rough = 0.55) {
    return this.def('hair', { tex: 'hair', texOpts: { color, greyMix, rough, normalStrength: 2.0 }, colored: true, rough });
  }
}
function materialDef(name, d) { return [name, d]; }

// ---------------------------------------------------------------- corpo
// Landmarks a partir do arquétipo (frações da altura, proporção ~7,5 cabeças)
function landmarks(a) {
  const H = a.height;
  const hairAllowance = { slicked: 1.08, gelled: 0.97, cap: 1.16, bun: 1.09, 'pink-shaved': 1.28 }[a.hairStyle] || 1.06;
  const headRy = 0.068 * H * a.face[1];
  const headRx = 0.0455 * H * a.face[0];
  const headRz = 0.056 * H * a.face[2];
  const headCY = H - headRy * hairAllowance;
  const hunch = a.hunch || 0;
  const hunchZ = (yFrac) => hunch * 0.13 * H * smoothstep(0.52, 0.88, yFrac);
  const shoulderY = 0.812 * H;
  const shoulderX = 0.105 * H * (0.75 + 0.25 * a.build[0]);
  const upperLen = 0.160 * H, foreLen = 0.140 * H;
  const hipX = 0.052 * H * (0.8 + 0.2 * a.build[0]);
  return {
    H, headRx, headRy, headRz, headCY, chinY: headCY - headRy,
    headZ: hunchZ(0.93), neckZ: hunchZ(0.85), shoulderZ: hunchZ(0.812),
    shoulderY, shoulderX, upperLen, foreLen,
    elbowX: shoulderX + upperLen, wristX: shoulderX + upperLen + foreLen,
    hipY: 0.53 * H, hipX, kneeY: 0.29 * H, kneeX: hipX * 1.03,
    ankleY: 0.055 * H, ankleX: hipX * 1.1,
    hunchZ, taper: { waist: 1, chest: 1, hip: 1 },
    armK: 0.82 + 0.18 * a.build[0],
  };
}

// perfil do tronco: raios elípticos + centro (barriga/curvatura) por altura
const TORSO_PROFILE = [
  // [yFrac, rxFrac, rzFrac]
  [0.44, 0.082, 0.056], [0.50, 0.100, 0.064], [0.545, 0.098, 0.062],
  [0.585, 0.088, 0.054], [0.64, 0.090, 0.057], [0.70, 0.100, 0.063],
  [0.76, 0.109, 0.066], [0.81, 0.106, 0.060], [0.838, 0.080, 0.051],
  [0.858, 0.050, 0.042],
];
function profAt(ctx, yFrac, pad = 0) {
  const { a, L } = ctx, H = L.H;
  const t = TORSO_PROFILE;
  let rx, rz;
  if (yFrac <= t[0][0]) [rx, rz] = [t[0][1], t[0][2]];
  else if (yFrac >= t[t.length - 1][0]) [rx, rz] = [t[t.length - 1][1], t[t.length - 1][2]];
  else {
    for (let i = 0; i < t.length - 1; i++) {
      if (yFrac >= t[i][0] && yFrac <= t[i + 1][0]) {
        const k = (yFrac - t[i][0]) / (t[i + 1][0] - t[i][0]);
        rx = lerp(t[i][1], t[i + 1][1], k); rz = lerp(t[i][2], t[i + 1][2], k);
        break;
      }
    }
  }
  const taper = L.taper;
  const taperK = yFrac < 0.56 ? taper.hip
    : yFrac < 0.67 ? lerp(taper.hip, taper.waist, smoothstep(0.56, 0.63, yFrac)) * (yFrac > 0.63 ? lerp(1, taper.chest / taper.waist, smoothstep(0.63, 0.72, yFrac)) : 1)
    : taper.chest;
  rx *= a.build[0] * taperK;
  rz *= a.build[1];
  const bellyBell = Math.exp(-Math.pow((yFrac - 0.625) / 0.08, 2));
  rz += a.belly * 0.026 * bellyBell;
  rx += a.belly * 0.014 * bellyBell;
  const cz = a.belly * 0.058 * H * bellyBell + L.hunchZ(yFrac);
  return { rx: rx * H + pad, rz: rz * H + pad, cz, y: yFrac * H };
}
const frontZ = (ctx, yFrac, pad = 0) => { const p = profAt(ctx, yFrac, pad); return p.cz + p.rz; };

function torsoSkin(ctx) {
  const H = ctx.L.H;
  return (p) => {
    const yF = p[1] / H;
    const wChest = smoothstep(0.64, 0.76, yF);
    const wHips = 1 - smoothstep(0.52, 0.62, yF);
    const wSpine = Math.max(0, 1 - wChest - wHips);
    return [['Hips', wHips], ['Spine', wSpine], ['Chest', wChest]].filter(([, w]) => w > 0.002);
  };
}

// tronco base (camisa/terno/vestido...) como sweep de anéis do perfil
function torsoBase(ctx, mat, opts = {}) {
  const { b, L } = ctx, H = L.H;
  const hemY = opts.hemY ?? 0.50, topY = opts.topY ?? 0.852, pad = opts.pad ?? 0;
  const ys = [];
  for (let y = hemY; y < topY; y += 0.032) ys.push(y);
  ys.push(topY);
  const pts = ys.map((yF) => { const p = profAt(ctx, yF, pad); return [0, p.y, p.cz]; });
  const rads = ys.map((yF) => { const p = profAt(ctx, yF, pad); return [p.rx, p.rz]; });
  if (opts.neckSlope !== false) { // fecha em direção ao pescoço
    pts.push([0, (topY + 0.016) * H, L.neckZ]);
    rads.push([0.036 * H, 0.032 * H]);
  }
  b.sweep(mat, pts, rads, torsoSkin(ctx), { seg: 24, uvScale: opts.uvScale || [3, 2.2] });
  if (opts.hemRim) ellipseRim(ctx, opts.hemRim, hemY, pad + 0.002, 0.007 * H, torsoSkin(ctx));
}

// aro elíptico (barra de jaqueta, cinto, gola...) seguindo o perfil
function ellipseRim(ctx, mat, yFrac, pad, r, skin, thetaFrom = 0, thetaTo = TAU) {
  const { b } = ctx;
  const p = profAt(ctx, yFrac, pad);
  const pts = [], rads = [];
  const n = 24;
  for (let i = 0; i <= n; i++) {
    const th = lerp(thetaFrom, thetaTo, i / n);
    pts.push([Math.sin(th) * p.rx, p.y, p.cz + Math.cos(th) * p.rz]);
    rads.push([r, r]);
  }
  b.sweep(mat, pts, rads, skin, { seg: 6, uvScale: [6, 1] });
}

// camada aberta na frente (colete/jaqueta/cardigã/camisa xadrez): folha que
// envolve o tronco deixando uma abertura frontal cuja largura varia com a altura
function shellOverlay(ctx, mat, opts = {}) {
  const { b, L } = ctx, H = L.H;
  const hemY = opts.hemY ?? 0.52, topY = opts.topY ?? 0.848, pad = opts.pad ?? 0.009 * H;
  const gapBot = opts.gapBot ?? 0.5, gapTop = opts.gapTop ?? 0.7;
  const gapAt = (v) => lerp(gapBot, gapTop, v);
  const pointAt = (theta, v) => {
    const yF = lerp(hemY, topY, v);
    const p = profAt(ctx, yF, pad);
    // ombro: acima de 0.82 o painel fecha em direção ao pescoço
    const shoulderK = 1 - smoothstep(0.82, 0.855, yF) * 0.35;
    return [Math.sin(theta) * p.rx * shoulderK, p.y, p.cz + Math.cos(theta) * p.rz];
  };
  b.sheet(mat, (u, v) => {
    const gap = gapAt(v);
    return pointAt(lerp(gap, TAU - gap, u), v);
  }, 32, 11, torsoSkin(ctx), { uvScale: opts.uvScale || [3, 2] });
  // bordas frontais com espessura (tubo fino) + barra
  if (opts.edgeMat !== null) {
    for (const s of [1, -1]) {
      const pts = [], rads = [];
      for (let i = 0; i <= 10; i++) {
        const v = i / 10;
        pts.push(pointAt(s * gapAt(v), v));
        rads.push([0.006 * H, 0.006 * H]);
      }
      b.sweep(opts.edgeMat || mat, pts, rads, torsoSkin(ctx), { seg: 8, uvScale: [1, 3] });
    }
  }
  if (opts.hemRim !== false) {
    ellipseRim(ctx, opts.edgeMat || mat, hemY, pad, 0.0065 * H, torsoSkin(ctx), gapBot, TAU - gapBot);
  }
  return { pointAt, gapAt };
}

// faixa de gola ao redor do pescoço
function collarBand(ctx, mat, opts = {}) {
  const { b, L } = ctx, H = L.H;
  const y0 = (opts.y ?? 0.842) * H, hgt = (opts.h ?? 0.026) * H;
  const rx = (opts.rx ?? 0.052) * H, rz = (opts.rz ?? 0.046) * H;
  const gap = opts.gap ?? 0.55;
  b.sheet(mat, (u, v) => {
    const th = lerp(gap, TAU - gap, u);
    const flare = 1 + v * (opts.flare ?? 0.25);
    return [Math.sin(th) * rx * flare, y0 + v * hgt, L.neckZ + Math.cos(th) * rz * flare - 0.004 * H];
  }, 24, 4, 'Chest', { uvScale: [3, 1] });
}

function button(ctx, mat, pos, r, skin = 'Chest') {
  const { b } = ctx;
  b.ell(mat, pos, [r, r, r * 0.45], skin, { segU: 14, segV: 10 });
}
function pocket(ctx, mat, center, w, h, skin = 'Chest', rot = [0, 0, 0]) {
  const { b, L } = ctx;
  b.boxAt(mat, center, [w, h, 0.008 * L.H], skin, { rot });
  b.boxAt(mat, [center[0], center[1] + h * 0.52, center[2] + 0.002 * L.H],
    [w * 1.04, h * 0.22, 0.010 * L.H], skin, { rot });
}
function belt(ctx, mat, buckleMat, yFrac = 0.572) {
  const { b, L } = ctx, H = L.H;
  ellipseRim(ctx, mat, yFrac, 0.003 * H, 0.0105 * H, torsoSkin(ctx));
  const z = frontZ(ctx, yFrac, 0.008 * H);
  b.boxAt(buckleMat, [0, yFrac * H, z], [0.034 * H, 0.026 * H, 0.008 * H], 'Hips');
  b.boxAt(mat, [0, yFrac * H, z + 0.003 * H], [0.022 * H, 0.015 * H, 0.006 * H], 'Hips');
}

// pelve da calça/saia base
function pelvis(ctx, mat, opts = {}) {
  const { b, L } = ctx, H = L.H;
  const ys = [0.452, 0.50, 0.545, opts.topY ?? 0.575];
  const pts = ys.map((yF) => { const p = profAt(ctx, yF, opts.pad ?? 0.002 * H); return [0, p.y, p.cz * 0.7]; });
  const ringK = [0.86, 0.96, 1.0, 0.93];
  const rads = ys.map((yF, i) => { const p = profAt(ctx, yF, opts.pad ?? 0.002 * H); return [p.rx * 0.95 * ringK[i], p.rz * 0.95 * ringK[i]]; });
  b.sweep(mat, pts, rads, (p) => [['Hips', 1]], { seg: 24, capStart: true, uvScale: [3, 1.4] });
}

// ---------------------------------------------------------------- cabeça
function surfZ(ctx, x, y) {
  const { L } = ctx;
  const k = 1 - Math.pow(x / L.headRx, 2) - Math.pow((y - L.headCY) / L.headRy, 2);
  return L.headZ + L.headRz * Math.sqrt(Math.max(0.02, k));
}

function buildHead(ctx, collarMat) {
  const { b, a, L } = ctx, H = L.H;
  const cy = L.headCY, cz = L.headZ;
  // pescoço + trapézio
  const neckSkin = (p) => {
    const w = smoothstep(0.80 * H, 0.855 * H, p[1]);
    return [['Chest', 1 - w], ['Neck', w]].filter(([, x]) => x > 0.002);
  };
  b.sweep('skin', [[0, 0.795 * H, L.neckZ - 0.004 * H], [0, 0.835 * H, L.neckZ], [0, L.chinY + 0.018 * H, cz - 0.004 * H]],
    [[0.034 * H, 0.032 * H], [0.030 * H, 0.029 * H], [0.028 * H, 0.027 * H]], neckSkin, { seg: 20, uvScale: [2, 1] });
  b.ell(collarMat, [0, 0.832 * H, L.neckZ - 0.012 * H],
    [0.078 * H * a.build[0], 0.030 * H, 0.048 * H], 'Chest', { segU: 18, segV: 11 });

  // crânio esculpido: mandíbula afunilada, maçãs, testa, nuca, papada por idade
  const ageK = a.ageK;
  b.ell('skin', [0, cy, cz], [L.headRx, L.headRy, L.headRz], 'Head', {
    segU: 30, segV: 22, uvScale: [2, 1.4],
    deform: (u) => {
      let [x, y, z] = u;
      if (y < 0) x *= 1 + y * 0.30;                       // mandíbula
      if (y > -0.38 && y < 0.06) x *= 1.045;              // maçãs do rosto
      if (y < -0.72 && z > 0) z *= 1 - (-y - 0.72) * 0.55; // queixo recua
      if (y > 0.35 && z > 0) z *= 0.965;                  // testa
      if (z < 0) z *= 1.03;                               // nuca
      if (y > 0.06 && y < 0.30 && z > 0.55) z *= 1.025;   // arco superciliar
      if (ageK > 0.55 && y < -0.25 && y > -0.75) { x *= 1.05; y -= 0.018 * ageK; } // papada
      return [x, y, z];
    },
  });

  const eyeY = cy + 0.010 * H, eyeX = L.headRx * 0.46;
  for (const s of [1, -1]) {
    // orelha
    b.ell('skin', [s * L.headRx * 0.94, cy - 0.004 * H, cz - 0.008 * H],
      [0.008 * H, 0.019 * H, 0.013 * H], 'Head', { segU: 12, segV: 9 });
    b.ell('skinShadow', [s * L.headRx * 1.0, cy - 0.004 * H, cz - 0.006 * H],
      [0.006 * H, 0.012 * H, 0.009 * H], 'Head', { segU: 12, segV: 10 });
    // olho: branco, íris, pupila, brilho, pálpebra, linha de cílios
    const ez = surfZ(ctx, s * eyeX, eyeY);
    b.ell('eyeWhite', [s * eyeX, eyeY, ez - 0.0025 * H],
      [0.0088 * H, 0.0058 * H, 0.0046 * H], 'Head', { segU: 16, segV: 11 });
    b.discAt('iris', [s * eyeX, eyeY, ez + 0.0024 * H], 0.0042 * H, 0.0042 * H, 'Head');
    b.discAt('pupil', [s * eyeX, eyeY, ez + 0.0028 * H], 0.0020 * H, 0.0020 * H, 'Head');
    b.ell('eyeWhite', [s * eyeX - 0.0014 * H, eyeY + 0.0016 * H, ez + 0.0036 * H],
      [0.0011 * H, 0.0011 * H, 0.0008 * H], 'Head', { segU: 8, segV: 6 });
    const lidDrop = ageK > 0.7 ? 0.0018 * H : 0;
    b.ell('skin', [s * eyeX, eyeY + 0.0052 * H - lidDrop, ez + 0.0005 * H],
      [0.0102 * H, 0.0042 * H, 0.0046 * H], 'Head', { segU: 14, segV: 10 });
    const lashR = a.outfit === 'punk' ? 0.0019 * H : 0.0011 * H;
    b.torusAt(a.outfit === 'punk' ? 'eyeliner' : 'brow', [s * eyeX, eyeY + 0.0008 * H, ez + 0.0022 * H],
      0.0088 * H, lashR, 'Head', { arc: Math.PI, scale: [1, 0.74, 1], segU: 20, segV: 6 });
    if (a.outfit === 'punk') { // delineado gatinho
      b.tube('eyeliner', [s * (eyeX + 0.008 * H), eyeY + 0.002 * H, ez + 0.001 * H],
        [s * (eyeX + 0.015 * H), eyeY + 0.006 * H, ez - 0.002 * H], 0.0016 * H, 0.0006 * H, 'Head', { seg: 6 });
    }
    // sobrancelha
    const browY = cy + 0.024 * H;
    const browPts = [[s * 0.007 * H, browY - 0.001 * H], [s * eyeX, browY + 0.0035 * H], [s * (eyeX + 0.015 * H), browY - 0.0005 * H]]
      .map(([x, y]) => [x, y, surfZ(ctx, x, y) + 0.0015 * H]);
    b.sweep('brow', browPts, browPts.map(() => [0.0030 * H * a.brow, 0.0022 * H * a.brow]), 'Head',
      { seg: 8, capStart: true, capEnd: true, uvScale: [2, 1] });
    // sulco nasolabial (idade)
    if (ageK > 0.45) {
      const pts = [[s * 0.013 * H, cy - 0.024 * H], [s * 0.018 * H, cy - 0.034 * H], [s * 0.016 * H, cy - 0.042 * H]]
        .map(([x, y]) => [x, y, surfZ(ctx, x, y) + 0.0006 * H]);
      b.sweep('skinShadow', pts, pts.map(() => [0.0016 * H, 0.0012 * H]), 'Head', { seg: 6, uvScale: [1, 2] });
    }
    // bochecha corada (senhorinha/punk)
    if (a.outfit === 'old_woman' || a.outfit === 'punk') {
      const bx = s * L.headRx * 0.62, by = cy - 0.020 * H;
      b.ell('blush', [bx, by, surfZ(ctx, bx, by) - 0.001 * H],
        [0.013 * H, 0.0085 * H, 0.0035 * H], 'Head', { segU: 16, segV: 10, rot: [0, s * -0.55, 0] });
    }
  }

  // nariz: ponte, ponta, base, narinas
  const noseTipY = cy - 0.017 * H, noseTipZ = cz + L.headRz + 0.011 * H * a.nose[1];
  b.tube('skin', [0, eyeY + 0.007 * H, surfZ(ctx, 0, eyeY) - 0.003 * H], [0, noseTipY, noseTipZ - 0.004 * H],
    0.0068 * H * a.nose[0], 0.0088 * H * a.nose[0], 'Head', { seg: 14, bulge: 0.12 });
  b.ell('skin', [0, noseTipY, noseTipZ - 0.003 * H],
    [0.0092 * H * a.nose[0], 0.0076 * H, 0.0082 * H], 'Head', { segU: 14, segV: 10 });
  b.ell('skin', [0, cy - 0.025 * H, cz + L.headRz * 0.93],
    [0.0135 * H * a.nose[0], 0.0062 * H, 0.0075 * H], 'Head', { segU: 14, segV: 10 });
  for (const s of [1, -1]) {
    b.ell('dark', [s * 0.0062 * H * a.nose[0], cy - 0.0275 * H, cz + L.headRz * 0.985],
      [0.0032 * H, 0.0022 * H, 0.0022 * H], 'Head', { segU: 10, segV: 8 });
  }

  // boca: lábios + linha (sorriso leve; senhorinha neutra)
  const mouthY = cy - 0.040 * H;
  const mz = surfZ(ctx, 0, mouthY);
  b.ell('lip', [0, mouthY + 0.0034 * H, mz - 0.0005 * H],
    [0.0148 * H, 0.0036 * H * a.lips, 0.0042 * H], 'Head', { segU: 16, segV: 10 });
  b.ell('lip', [0, mouthY - 0.0042 * H, mz - 0.0002 * H],
    [0.0128 * H, 0.0044 * H * a.lips, 0.0046 * H], 'Head', { segU: 16, segV: 10 });
  const smile = a.outfit === 'old_woman' ? -0.0012 * H : 0.0024 * H;
  const linePts = [];
  for (let i = 0; i <= 8; i++) {
    const t = i / 8, x = lerp(-0.0155, 0.0155, t) * H;
    const y = mouthY + smile * Math.pow(Math.abs(t - 0.5) * 2, 2);
    linePts.push([x, y, surfZ(ctx, x, y) + 0.0028 * H]);
  }
  b.sweep('mouthLine', linePts, linePts.map(() => [0.0012 * H, 0.001 * H]), 'Head', { seg: 6, uvScale: [3, 1] });

  // barba / barba por fazer
  if (a.beard) {
    const mat = a.beard === 'stubble' ? 'stubble' : 'beard';
    const grow = a.beard === 'stubble' ? 1.018 : 1.05;
    b.sheet(mat, (u, v) => {
      const theta = lerp(-1.15, 1.15, u);
      const topPolar = lerp(2.48, 1.78, Math.pow(Math.abs(Math.sin(theta)), 1.4));
      const polar = lerp(topPolar, 2.98, v);
      let x = Math.sin(polar) * Math.sin(theta) * L.headRx * grow;
      const y = cy + Math.cos(polar) * L.headRy * grow;
      let z = cz + Math.sin(polar) * Math.cos(theta) * L.headRz * grow;
      if (y < cy) x *= 1 - (cy - y) / L.headRy * 0.30; // acompanha mandíbula
      return [x, y, z];
    }, 24, 9, 'Head', { uvScale: [3, 1.5] });
    if (a.beard !== 'stubble') { // bigode
      for (const s of [1, -1]) {
        b.ell(mat, [s * 0.008 * H, mouthY + 0.0075 * H, mz + 0.002 * H],
          [0.0095 * H, 0.0038 * H, 0.0042 * H], 'Head', { segU: 14, segV: 10, rot: [0, 0, s * -0.28] });
      }
    }
  }

  buildHair(ctx);
  if (a.glasses === 'round') buildGlasses(ctx);
  if (a.piercing) { // piercing na sobrancelha esquerda
    const px = eyeX + 0.010 * H, py = cy + 0.026 * H;
    b.torusAt('silver', [px, py, surfZ(ctx, px, py) + 0.002 * H], 0.0042 * H, 0.0011 * H, 'Head',
      { rot: [0.35, 0, 0], segU: 18, segV: 8 });
    b.ell('silver', [px, py + 0.0045 * H, surfZ(ctx, px, py) + 0.003 * H],
      [0.0018 * H, 0.0018 * H, 0.0018 * H], 'Head', { segU: 10, segV: 8 });
  }
}

function buildGlasses(ctx) {
  const { b, L } = ctx, H = L.H;
  const eyeY = L.headCY + 0.010 * H, eyeX = L.headRx * 0.46;
  const gz = surfZ(ctx, eyeX, eyeY) + 0.011 * H;
  for (const s of [1, -1]) {
    b.torusAt('glassesFrame', [s * eyeX, eyeY, gz], 0.0155 * H, 0.0016 * H, 'Head',
      { scale: [1, 1.06, 1], segU: 32, segV: 8 });
    b.discAt('lens', [s * eyeX, eyeY, gz], 0.0148 * H, 0.0158 * H, 'Head', { seg: 28 });
    b.tube('glassesFrame', [s * (eyeX + 0.0165 * H), eyeY + 0.004 * H, gz],
      [s * L.headRx * 0.98, eyeY + 0.002 * H, L.headZ - 0.006 * H], 0.0014 * H, 0.0014 * H, 'Head', { seg: 6 });
  }
  b.tube('glassesFrame', [-eyeX + 0.015 * H, eyeY + 0.006 * H, gz],
    [eyeX - 0.015 * H, eyeY + 0.006 * H, gz], 0.0014 * H, 0.0014 * H, 'Head', { seg: 6 });
}

// casca de cabelo: grade θ×polar sobre o elipsoide da cabeça; a borda
// (linha do cabelo) varia: testa alta, laterais/nuca mais baixas.
function hairShell(ctx, mat, opts = {}) {
  const { b, L } = ctx, H = L.H;
  const edgeF = opts.edgeFront ?? 1.0, edgeS = opts.edgeSide ?? 1.7, edgeB = opts.edgeBack ?? 1.95;
  const [sx, sy, sz] = opts.scale || [1.05, 1.05, 1.06];
  const off = opts.offset || [0, 0, 0];
  const edgeAt = (theta) => {
    const c = Math.cos(theta);
    return edgeS + (edgeF - edgeS) * Math.pow(Math.max(0, c), 1.5)
      + (edgeB - edgeS) * Math.pow(Math.max(0, -c), 1.5);
  };
  const pointAt = (theta, polar) => {
    let p = [
      Math.sin(polar) * Math.sin(theta) * L.headRx * sx + off[0],
      L.headCY + Math.cos(polar) * L.headRy * sy + off[1],
      L.headZ + Math.sin(polar) * Math.cos(theta) * L.headRz * sz + off[2],
    ];
    if (opts.deform) p = opts.deform(p, theta, polar);
    return p;
  };
  const th0 = opts.thetaStart ?? 0, th1 = opts.thetaEnd ?? TAU;
  b.sheet(mat, (u, v) => {
    const theta = lerp(th0, th1, u);
    const polar = lerp(opts.polarStart ? opts.polarStart(theta) : 0, edgeAt(theta), v);
    return pointAt(theta, polar);
  }, opts.nu || 30, opts.nv || 10, 'Head', { uvScale: opts.uvScale || [6, 1.6] });
  if (opts.rim !== false) {
    const pts = [], rads = [];
    const n = 26;
    for (let i = 0; i <= n; i++) {
      const theta = lerp(th0, th1, i / n);
      pts.push(pointAt(theta, edgeAt(theta)));
      rads.push([0.0032 * H, 0.0032 * H]);
    }
    b.sweep(mat, pts, rads, 'Head', { seg: 5, uvScale: [8, 1] });
  }
  return { pointAt, edgeAt };
}

function buildHair(ctx) {
  const { b, a, L } = ctx, H = L.H;
  const cy = L.headCY, cz = L.headZ;
  switch (a.hairStyle) {
    case 'slicked': { // penteado para trás, grisalho
      hairShell(ctx, 'hair', {
        edgeFront: 0.98, edgeSide: 1.66, edgeBack: 1.90,
        scale: [1.07, 1.08, 1.09], offset: [0, 0.003 * H, -0.003 * H],
        deform: (p, theta, polar) => { // varre para trás sem afundar no crânio
          if (polar < 0.9) { p[1] -= (0.9 - polar) * 0.002 * H; p[2] -= (0.9 - polar) * 0.004 * H; }
          return p;
        },
      });
      for (const s of [1, -1]) { // costeletas
        b.ell('hair', [s * L.headRx * 0.94, cy - 0.010 * H, cz + L.headRz * 0.38],
          [0.006 * H, 0.018 * H, 0.010 * H], 'Head', { segU: 12, segV: 10 });
      }
      break;
    }
    case 'gelled': { // topete com gel, brilhante
      hairShell(ctx, 'hair', {
        edgeFront: 1.02, edgeSide: 1.58, edgeBack: 1.86,
        scale: [1.10, 1.05, 1.09], offset: [0, 0.002 * H, -0.003 * H],
        deform: (p, theta, polar) => {
          if (polar < 0.8) p[1] -= (0.8 - polar) * 0.010 * H; // topo achatado, sem cone
          if (polar > 0.6 && polar < 1.45) p[0] *= 1.04;      // laterais cheias
          const front = Math.max(0, Math.cos(theta));
          if (front > 0.5 && polar > 0.45 && polar < 1.12) {  // topete discreto
            const k = front * Math.sin((polar - 0.45) / 0.67 * Math.PI);
            p[1] += k * 0.008 * H; p[2] += k * 0.004 * H;
          }
          return p;
        },
      });
      break;
    }
    case 'cap': { // boné + cabelo grisalho nas laterais
      hairShell(ctx, 'hair', {
        edgeFront: 1.30, edgeSide: 1.82, edgeBack: 1.95,
        scale: [1.03, 1.03, 1.04], offset: [0, -0.002 * H, -0.002 * H], rim: false,
      });
      hairShell(ctx, 'cap', {
        edgeFront: 1.22, edgeSide: 1.52, edgeBack: 1.58,
        scale: [1.10, 1.08, 1.12], offset: [0, 0.004 * H, -0.002 * H],
        uvScale: [1, 1],
      });
      // aba do boné
      const brimY = cy + L.headRy * Math.cos(1.22) * 1.08 + 0.004 * H;
      const brimZ = cz + L.headRz * Math.sin(1.22) * 1.12;
      b.sheet('cap', (u, v) => {
        const t = u * 2 - 1;
        return [
          t * 0.054 * H * (1 - v * 0.18),
          brimY - v * 0.014 * H - t * t * 0.010 * H,
          brimZ - t * t * 0.020 * H + v * 0.058 * H,
        ];
      }, 18, 8, 'Head', { uvScale: [1, 1] });
      b.ell('cap', [0, cy + L.headRy * 1.08 + 0.002 * H, cz - 0.002 * H],
        [0.010 * H, 0.005 * H, 0.010 * H], 'Head', { segU: 14, segV: 10 });
      break;
    }
    case 'bun': { // coque branco
      hairShell(ctx, 'hair', {
        edgeFront: 1.12, edgeSide: 1.84, edgeBack: 2.02,
        scale: [1.055, 1.05, 1.07], offset: [0, 0.001 * H, -0.004 * H],
      });
      const bunC = [0, cy + L.headRy * 0.64, cz - L.headRz * 0.92];
      b.ell('hair', bunC, [0.028 * H, 0.026 * H, 0.028 * H], 'Head',
        { segU: 18, segV: 14, uvScale: [3, 2] });
      b.torusAt('accent', [0, cy + L.headRy * 0.50, cz - L.headRz * 0.86],
        0.020 * H, 0.005 * H, 'Head', { rot: [1.05, 0, 0], segU: 24, segV: 8 });
      for (const s of [1, -1]) { // fiozinhos soltos na testa
        b.tube('hair', [s * 0.030 * H, cy + 0.038 * H, surfZ(ctx, s * 0.030 * H, cy + 0.038 * H)],
          [s * 0.034 * H, cy + 0.012 * H, surfZ(ctx, s * 0.034 * H, cy + 0.012 * H) + 0.002 * H],
          0.0018 * H, 0.0012 * H, 'Head', { seg: 6 });
      }
      break;
    }
    case 'pink-shaved': { // rosa curto, raspado nas laterais
      // laterais raspadas (casca fina rente ao crânio, tom escurecido)
      hairShell(ctx, 'shaved', {
        edgeFront: 1.0, edgeSide: 1.80, edgeBack: 1.90,
        scale: [1.018, 1.018, 1.022], rim: false,
        thetaStart: 0.85, thetaEnd: TAU - 0.85,
        polarStart: (theta) => {
          const c = Math.cos(theta);
          const top = 0.95 + (1.04 - 0.95) * Math.pow(Math.max(0, c), 1.5)
            + (1.50 - 0.95) * Math.pow(Math.max(0, -c), 1.5);
          return top;
        },
        uvScale: [6, 1], nu: 26, nv: 8,
      });
      // topo rosa com volume e pontas
      hairShell(ctx, 'hair', {
        edgeFront: 1.04, edgeSide: 0.95, edgeBack: 1.52,
        scale: [1.12, 1.16, 1.10], offset: [0, 0.002 * H, -0.002 * H],
        deform: (p, theta, polar) => {
          if (polar < 1.0) { // textura de pontas curtas
            const spike = 1 + 0.03 * Math.sin(theta * 16) * Math.sin(polar * 4.2);
            p[0] *= spike;
            p[1] = cy + (p[1] - cy) * spike;
          }
          const front = Math.max(0, Math.cos(theta));
          if (front > 0.5 && polar < 1.1) p[1] += front * (1.1 - polar) * 0.007 * H; // franja levantada
          return p;
        },
      });
      break;
    }
  }
}

// ---------------------------------------------------------------- braços/mãos
function buildHand(ctx, side, wrist) {
  const { b, L } = ctx, H = L.H;
  const bone = side > 0 ? 'Hand.L' : 'Hand.R';
  const [wx, wy, wz] = wrist;
  // palma (de frente para +Z), superelipsoide achatado
  b.ell('skin', [wx + side * 0.030 * H, wy, wz], [0.033 * H, 0.029 * H, 0.011 * H], bone,
    { segU: 16, segV: 11, exp: 0.55, uvScale: [1.5, 1.5] });
  // dedos: indicador no topo, mindinho embaixo; dois segmentos + ponta
  const fingers = [
    { dy: 0.019, len: 0.037 }, { dy: 0.0065, len: 0.042 },
    { dy: -0.006, len: 0.039 }, { dy: -0.0175, len: 0.030 },
  ];
  fingers.forEach((f, fi) => {
    const base = [wx + side * 0.056 * H, wy + f.dy * H, wz];
    const mid = [wx + side * (0.056 + f.len * 0.55) * H, wy + f.dy * 1.10 * H, wz + 0.001 * H];
    const tip = [wx + side * (0.056 + f.len) * H, wy + f.dy * 1.18 * H, wz + 0.002 * H];
    const r = (fi === 3 ? 0.0052 : 0.0060) * H;
    b.ell('skin', base, [r * 1.15, r * 1.15, r * 1.05], bone, { segU: 8, segV: 6 }); // nó
    b.tube('skin', base, mid, r, r * 0.88, bone, { seg: 8 });
    b.tube('skin', mid, tip, r * 0.88, r * 0.62, bone, { seg: 8, capEnd: true });
  });
  // polegar para cima (palma para frente em T-pose)
  const tBase = [wx + side * 0.014 * H, wy + 0.020 * H, wz + 0.005 * H];
  const tMid = [wx + side * 0.026 * H, wy + 0.042 * H, wz + 0.006 * H];
  const tTip = [wx + side * 0.036 * H, wy + 0.054 * H, wz + 0.005 * H];
  b.tube('skin', tBase, tMid, 0.0072 * H, 0.0062 * H, bone, { seg: 10 });
  b.tube('skin', tMid, tTip, 0.0062 * H, 0.0048 * H, bone, { seg: 10, capEnd: true });
}

// sleeve: { deltoid, upper, fore, cuffAt: 'elbow'|'threequarter'|'wrist'|null, cuffMat, cuffR }
function buildArm(ctx, side, sleeve) {
  const { b, L } = ctx, H = L.H;
  const suf = side > 0 ? '.L' : '.R';
  const S = [side * L.shoulderX, L.shoulderY, L.shoulderZ];
  const E = [side * L.elbowX, L.shoulderY, L.shoulderZ];
  const W = [side * L.wristX, L.shoulderY, L.shoulderZ];
  const k = L.armK;
  // deltoide/ombro
  const deltSkin = (p) => {
    const w = smoothstep(L.shoulderX - 0.03 * H, L.shoulderX + 0.035 * H, Math.abs(p[0]));
    return [['Chest', 1 - w], ['UpperArm' + suf, w]].filter(([, x]) => x > 0.002);
  };
  b.ell(sleeve.deltoid, [S[0] + side * 0.014 * H, S[1] + 0.006 * H, S[2]],
    [0.036 * H * k, 0.044 * H * k, 0.044 * H * k], deltSkin, { segU: 16, segV: 12, uvScale: [2, 2] });
  // braço (manga ou pele); raios [profundidade z, altura y]
  const upperPts = [S,
    [lerp(S[0], E[0], 0.38), S[1] + 0.002 * H, S[2]],
    [lerp(S[0], E[0], 0.75), S[1], S[2]], E];
  const upperR = [[0.036, 0.039], [0.037, 0.041], [0.031, 0.033], [0.027, 0.029]]
    .map(([x, y]) => [x * H * k, y * H * k]);
  b.sweep(sleeve.upper, upperPts, upperR, 'UpperArm' + suf, { seg: 16, uvScale: [2.5, 2] });
  b.ell(sleeve.upper, E, [0.028 * H * k, 0.029 * H * k, 0.029 * H * k], 'Forearm' + suf,
    { segU: 14, segV: 10 });
  // antebraço, com possível troca manga->pele (manga arregaçada / 3/4)
  const foreSkin = (p) => {
    const t = (Math.abs(p[0]) - L.elbowX) / L.foreLen;
    const w = smoothstep(0, 0.18, t);
    return [['UpperArm' + suf, 1 - w], ['Forearm' + suf, w]].filter(([, x]) => x > 0.002);
  };
  const forePts = (t0, t1) => {
    const pts = [], rads = [];
    const steps = 4;
    for (let i = 0; i <= steps; i++) {
      const t = lerp(t0, t1, i / steps);
      pts.push([lerp(E[0], W[0], t), S[1], S[2]]);
      const bulge = 1 + 0.16 * Math.exp(-Math.pow((t - 0.22) / 0.22, 2));
      const r = lerp(0.027, 0.0165, Math.pow(t, 0.8)) * bulge * H * k;
      rads.push([r, r * 1.04]);
    }
    return [pts, rads];
  };
  const splitT = sleeve.cuffAt === 'elbow' ? 0.02 : sleeve.cuffAt === 'threequarter' ? 0.52 : 1;
  if (splitT > 0.03) {
    const [pts, rads] = forePts(0, splitT);
    b.sweep(sleeve.fore, pts, rads, foreSkin, { seg: 16, uvScale: [2.5, 2] });
  }
  if (splitT < 1) {
    const [pts, rads] = forePts(Math.max(0, splitT - 0.04), 1);
    b.sweep('skin', pts, rads, foreSkin, { seg: 16, uvScale: [2, 2] });
  }
  // punho / manga arregaçada
  if (sleeve.cuffAt) {
    const t = sleeve.cuffAt === 'elbow' ? 0.04 : sleeve.cuffAt === 'threequarter' ? 0.52 : 0.94;
    const cx = lerp(E[0], W[0], t);
    const rAt = lerp(0.027, 0.0165, Math.pow(t, 0.8)) * H * k;
    b.torusAt(sleeve.cuffMat || sleeve.fore, [cx, S[1], S[2]], rAt + 0.002 * H,
      (sleeve.cuffR ?? 0.008) * H, 'Forearm' + suf, { rot: [0, Math.PI / 2, 0], segU: 24, segV: 10 });
  }
  buildHand(ctx, side, W);
  return { S, E, W };
}

// ---------------------------------------------------------------- pernas/sapatos
function buildShoe(ctx, side, mat, soleMat, style = 'shoe') {
  const { b, L } = ctx, H = L.H;
  const x = side * L.ankleX;
  const bone = side > 0 ? 'Foot.L' : 'Foot.R';
  const soleH = style === 'boot' ? 0.020 * H : 0.015 * H;
  // sola
  b.ell(soleMat, [x, soleH * 0.98, 0.026 * H], [0.037 * H, soleH, 0.078 * H], bone,
    { segU: 18, segV: 10, exp: 0.5, uvScale: [2, 2] });
  if (style === 'dress' || style === 'sensible') { // saltinho
    b.boxAt(soleMat, [x, 0.011 * H, -0.040 * H], [0.052 * H, 0.022 * H, 0.034 * H], bone);
  }
  // cabedal: sweep do calcanhar à ponta
  const zs = [-0.050, -0.032, -0.002, 0.038, 0.074, 0.098];
  const ys = [0.030, 0.035, 0.033, 0.026, 0.020, 0.014];
  const ws = [0.029, 0.034, 0.036, 0.038, 0.034, 0.021];
  const hs = [0.026, 0.033, 0.032, 0.025, 0.018, 0.011];
  const pts = zs.map((z, i) => [x, (ys[i] + soleH / H * 0.4) * H, z * H]);
  const rads = ws.map((w, i) => [w * H, hs[i] * H]);
  b.sweep(mat, pts, rads, bone, { seg: 18, capStart: true, capEnd: true, uvScale: [2.5, 2] });
  if (style === 'dress') { // costura da biqueira
    b.torusAt(soleMat, [x, 0.027 * H, 0.058 * H], 0.035 * H, 0.0022 * H, bone,
      { scale: [1, 0.62, 1], arc: Math.PI, segU: 22, segV: 6 });
  }
  if (style === 'sensible') { // tira sobre o peito do pé + fivela
    b.torusAt(mat, [x, 0.038 * H, 0.012 * H], 0.035 * H, 0.005 * H, bone,
      { scale: [1, 0.7, 1], arc: Math.PI, segU: 22, segV: 8 });
    b.boxAt('gold', [x + side * 0.035 * H, 0.042 * H, 0.012 * H],
      [0.006 * H, 0.014 * H, 0.018 * H], bone);
  }
}

// spec: { thigh, shin, radiusK, hemMat, bootMat, shoe, sole, shoeStyle, rips }
function buildLeg(ctx, side, spec) {
  const { b, L } = ctx, H = L.H;
  const suf = side > 0 ? '.L' : '.R';
  const k = spec.radiusK ?? 1;
  const hip = [side * L.hipX, 0.565 * H, 0];
  const knee = [side * L.kneeX, L.kneeY, 0.006 * H];
  const ankle = [side * L.ankleX, L.ankleY, -0.004 * H];
  const thighSkin = (p) => {
    const yF = p[1] / H;
    const wLow = 1 - smoothstep(0.27, 0.34, yF);
    const wHips = smoothstep(0.50, 0.565, yF);
    return [['Hips', wHips], ['UpperLeg' + suf, Math.max(0, 1 - wLow - wHips)], ['LowerLeg' + suf, wLow]]
      .filter(([, w]) => w > 0.002);
  };
  const bx = 0.8 + 0.2 * ctx.a.build[0], bz = 0.85 + 0.15 * ctx.a.build[1];
  b.sweep(spec.thigh, [hip,
    [lerp(hip[0], knee[0], 0.45), lerp(hip[1], knee[1], 0.45), 0.004 * H], knee],
    [[0.054 * H * bx * k, 0.058 * H * bz * k], [0.047 * H * bx * k, 0.050 * H * bz * k],
     [0.037 * H * k, 0.039 * H * k]],
    thighSkin, { seg: 18, uvScale: [2.5, 2.5] });
  b.ell(spec.thigh, knee, [0.037 * H * k, 0.038 * H * k, 0.039 * H * k], 'LowerLeg' + suf,
    { segU: 14, segV: 10 });
  const shinMat = spec.bootMat || spec.shin;
  const shinTop = spec.bootMat ? 0.20 * H : L.kneeY;
  if (spec.bootMat) { // cano do coturno + cadarços
    b.sweep(spec.shin, [knee, [lerp(knee[0], ankle[0], 0.5), lerp(knee[1], ankle[1], 0.5), 0.002 * H],
      [ankle[0], shinTop, -0.002 * H]],
      [[0.037 * H * k, 0.039 * H * k], [0.036 * H * k, 0.038 * H * k], [0.034 * H * k, 0.036 * H * k]],
      'LowerLeg' + suf, { seg: 18, uvScale: [2.5, 2] });
    b.sweep(spec.bootMat, [[ankle[0], 0.215 * H, -0.002 * H], [ankle[0], 0.13 * H, -0.003 * H],
      [ankle[0], 0.045 * H, -0.004 * H]],
      [[0.037 * H, 0.039 * H], [0.034 * H, 0.036 * H], [0.031 * H, 0.033 * H]],
      'LowerLeg' + suf, { seg: 18, uvScale: [2.5, 2] });
    for (let i = 0; i < 5; i++) { // cadarços cruzados na frente do cano
      const y = (0.185 - i * 0.026) * H;
      const z = 0.036 * H;
      b.tube('lace', [ankle[0] - 0.020 * H, y, z], [ankle[0] + 0.020 * H, y - 0.014 * H, z],
        0.0028 * H, 0.0028 * H, 'LowerLeg' + suf, { seg: 5 });
      b.tube('lace', [ankle[0] + 0.020 * H, y, z], [ankle[0] - 0.020 * H, y - 0.014 * H, z],
        0.0028 * H, 0.0028 * H, 'LowerLeg' + suf, { seg: 5 });
    }
  } else {
    b.sweep(spec.shin, [knee,
      [lerp(knee[0], ankle[0], 0.3), lerp(knee[1], ankle[1], 0.3), 0.0],
      [lerp(knee[0], ankle[0], 0.68), lerp(knee[1], ankle[1], 0.68), -0.003 * H], ankle],
      [[0.037 * H * k, 0.039 * H * k], [0.038 * H * k, 0.042 * H * k],
       [0.027 * H * k, 0.029 * H * k], [0.021 * H * k, 0.023 * H * k]],
      'LowerLeg' + suf, { seg: 18, uvScale: [2.5, 2.5] });
    if (spec.hemMat) { // barra da calça
      b.torusAt(spec.hemMat, [ankle[0], 0.075 * H, -0.004 * H], 0.024 * H * k, 0.007 * H,
        'LowerLeg' + suf, { rot: [Math.PI / 2, 0, 0], scale: [1, 1, 1.08], segU: 24, segV: 8 });
    }
  }
  if (spec.rips) { // rasgos da skinny: pele + fiapos claros
    const ripAt = (cx, cy, cz2, rx, ry) => {
      b.ell('skin', [cx, cy, cz2], [rx, ry, 0.006 * H], 'UpperLeg' + suf, { segU: 16, segV: 12 });
      b.torusAt('fray', [cx, cy, cz2 + 0.002 * H], rx, 0.0024 * H, 'UpperLeg' + suf,
        { scale: [1, ry / rx, 1], segU: 16, segV: 5 });
    };
    ripAt(knee[0], knee[1] + 0.01 * H, 0.036 * H, 0.024 * H, 0.018 * H);
    ripAt(lerp(hip[0], knee[0], 0.55), lerp(hip[1], knee[1], 0.55), 0.044 * H, 0.020 * H, 0.013 * H);
  }
  buildShoe(ctx, side, spec.shoe, spec.sole, spec.shoeStyle);
}

// ---------------------------------------------------------------- materiais
function mat(ctx, name, d) {
  const rough = d.rough ?? 0.8;
  return ctx.M.def(name, { ...d, rough, texOpts: { ...(d.texOpts || {}), rough } });
}
const cotton = (ctx, name, color, rough = 0.86, extra = {}) =>
  mat(ctx, name, { tex: 'cotton', color, rough, ...extra });
const leather = (ctx, name, color, rough = 0.66, extra = {}) =>
  mat(ctx, name, { tex: 'leather', texOpts: { worn: extra.worn, scratched: extra.scratched }, color, rough, double: extra.double });
const flat = (ctx, name, color, rough = 0.6, extra = {}) =>
  mat(ctx, name, { tex: 'flat', color, rough, ...extra });
const metal = (ctx, name, color, rough = 0.32) =>
  mat(ctx, name, { tex: 'metal', color, rough, metal: 1 });

function defineCommonMaterials(ctx) {
  const { a } = ctx;
  const skinRgb = hexRgb(a.skin), hairRgb = hexRgb(a.hair);
  const greyMix = { bartender: 0.42, regular: 0.6, businessman: 0, old_woman: 0, punk: 0 }[a.outfit] || 0;
  mat(ctx, 'skin', { tex: 'skin', texOpts: { color: a.skin, ageK: a.ageK, normalStrength: 0.35 }, colored: true, rough: 0.62 });
  flat(ctx, 'skinShadow', '#' + shade(skinRgb, 0.8).map((v) => v.toString(16).padStart(2, '0')).join(''), 0.68);
  mat(ctx, 'hair', {
    tex: 'hair', texOpts: { color: a.hair, greyMix, normalStrength: 1.0 }, colored: true,
    rough: a.hairStyle === 'gelled' ? 0.28 : a.hairStyle === 'pink-shaved' ? 0.5 : 0.58, double: true,
  });
  mat(ctx, 'brow', {
    tex: 'hair', texOpts: { color: '#' + shade(hairRgb, 0.62).map((v) => v.toString(16).padStart(2, '0')).join(''), greyMix: greyMix * 0.7 },
    colored: true, rough: 0.7,
  });
  if (a.beard === 'short-grey') {
    mat(ctx, 'beard', { tex: 'hair', texOpts: { color: a.hair, greyMix: 0.78, normalStrength: 1.1 }, colored: true, rough: 0.78, double: true });
  }
  if (a.beard === 'stubble') {
    const c = mixc(skinRgb, hairRgb, 0.38);
    flat(ctx, 'stubble', '#' + c.map((v) => v.toString(16).padStart(2, '0')).join(''), 0.85, { double: true });
  }
  if (a.hairStyle === 'pink-shaved') {
    const c = mixc(hairRgb, skinRgb, 0.45);
    mat(ctx, 'shaved', {
      tex: 'hair', texOpts: { color: '#' + shade(c, 0.72).map((v) => v.toString(16).padStart(2, '0')).join(''), greyMix: 0 },
      colored: true, rough: 0.8, double: true,
    });
  }
  const lipColor = { old_woman: '#a96a62', punk: '#b83a68' }[a.outfit] || '#96543f';
  mat(ctx, 'lip', { tex: 'lip', texOpts: { color: lipColor }, colored: true, rough: 0.48 });
  flat(ctx, 'mouthLine', '#5a3428', 0.6);
  flat(ctx, 'dark', '#2a1c14', 0.7);
  flat(ctx, 'eyeWhite', '#f6f2ea', 0.22);
  flat(ctx, 'iris', a.eye, 0.18);
  flat(ctx, 'pupil', '#14100c', 0.15);
  flat(ctx, 'blush', '#e89a8a', 0.72);
  flat(ctx, 'eyeliner', '#181216', 0.5);
  metal(ctx, 'gold', '#c9a15e', 0.3);
  metal(ctx, 'silver', '#c8ccd2', 0.28);
  mat(ctx, 'sole', { tex: 'rubber', color: '#2b2320', rough: 0.95 });
}

// ---------------------------------------------------------------- figurinos
function outfitBartender(ctx) {
  const { b, a, L } = ctx, H = L.H, c = a.colors;
  L.taper = { waist: 0.94, chest: 1.03, hip: 0.97 };
  cotton(ctx, 'shirt', c.shirt, 0.84, { double: true });
  mat(ctx, 'vest', { tex: 'wool', color: c.vest, rough: 0.82, double: true });
  leather(ctx, 'apron', c.apron, 0.72, { worn: true, double: true });
  leather(ctx, 'apronDark', '#' + shade(hexRgb(c.apron), 0.72).map((v) => v.toString(16).padStart(2, '0')).join(''), 0.76, { worn: true });
  mat(ctx, 'pants', { tex: 'wool', color: c.pants, rough: 0.88 });
  leather(ctx, 'shoe', c.shoes, 0.5, { worn: true });
  cotton(ctx, 'towel', '#f0ece0', 0.92, { double: true });
  cotton(ctx, 'towelStripe', c.accent, 0.9, { double: true });

  buildLeg(ctx, 1, { thigh: 'pants', shin: 'pants', hemMat: 'pants', shoe: 'shoe', sole: 'sole' });
  buildLeg(ctx, -1, { thigh: 'pants', shin: 'pants', hemMat: 'pants', shoe: 'shoe', sole: 'sole' });
  pelvis(ctx, 'pants');
  torsoBase(ctx, 'shirt', { hemY: 0.50 });
  const vest = shellOverlay(ctx, 'vest', { hemY: 0.545, topY: 0.848, gapBot: 0.30, gapTop: 0.55, pad: 0.008 * H });
  for (let i = 0; i < 3; i++) { // botões do colete
    const v = 0.18 + i * 0.22;
    const p = vest.pointAt(vest.gapAt(v), v);
    button(ctx, 'dark', [p[0], p[1], p[2] + 0.004 * H], 0.0075 * H);
  }
  collarBand(ctx, 'shirt', { gap: 0.72, y: 0.840, h: 0.020 });
  for (const s of [1, -1]) { // gola da camisa aberta
    quadSheetHelper(ctx, 'shirt',
      [s * 0.016 * H, 0.852 * H, frontZ(ctx, 0.852, 0.004 * H)],
      [s * 0.052 * H, 0.838 * H, frontZ(ctx, 0.838, 0.006 * H) - 0.008 * H],
      [s * 0.058 * H, 0.800 * H, frontZ(ctx, 0.80, 0.010 * H) - 0.010 * H],
      [s * 0.020 * H, 0.792 * H, frontZ(ctx, 0.792, 0.012 * H)], 0.004 * H);
  }
  // avental de couro: peitilho + saia até acima do joelho
  const hangZ = frontZ(ctx, 0.56, 0.020 * H);
  b.sheet('apron', (u, v) => {
    const t = u * 2 - 1;
    const yF = lerp(0.798, 0.355, v);
    const halfW = (0.056 + 0.040 * smoothstep(0.15, 0.5, v) - 0.008 * Math.exp(-Math.pow((v - 0.42) / 0.12, 2))) * H;
    const zSurf = yF > 0.52 ? frontZ(ctx, yF, 0.017 * H) : hangZ + (0.52 - yF) * 0.012 * H;
    return [t * halfW, yF * H, zSurf - t * t * 0.020 * H];
  }, 18, 16, torsoSkin(ctx), { uvScale: [1.6, 2.2] });
  // alça do pescoço + amarra da cintura + bolso com caneta
  for (const s of [1, -1]) {
    b.tube('apronDark', [s * 0.058 * H, 0.792 * H, frontZ(ctx, 0.792, 0.018 * H)],
      [s * 0.034 * H, 0.850 * H, L.neckZ + 0.010 * H], 0.006 * H, 0.006 * H, 'Chest', { seg: 8 });
  }
  ellipseRim(ctx, 'apronDark', 0.565, 0.012 * H, 0.0075 * H, torsoSkin(ctx));
  b.boxAt('apron', [0.0, 0.435 * H, hangZ + 0.008 * H], [0.080 * H, 0.076 * H, 0.007 * H], 'Hips');
  b.boxAt('apronDark', [0.0, 0.472 * H, hangZ + 0.009 * H], [0.082 * H, 0.012 * H, 0.008 * H], 'Hips');
  b.tube('towelStripe', [0.028 * H, 0.462 * H, hangZ + 0.014 * H], [0.032 * H, 0.505 * H, hangZ + 0.012 * H],
    0.0035 * H, 0.0035 * H, 'Hips', { seg: 8 });
  // toalha no ombro esquerdo
  const tx = L.shoulderX * 0.92;
  b.sheet('towel', (u, v) => {
    const th = lerp(-1.15, Math.PI + 0.72, v);
    return [
      tx + (u - 0.5) * 0.064 * H,
      L.shoulderY + 0.012 * H + Math.sin(th) * 0.064 * H,
      L.shoulderZ + Math.cos(th) * 0.080 * H,
    ];
  }, 6, 14, 'Chest', { uvScale: [1, 2] });
  b.tube('towelStripe', [tx - 0.032 * H, L.shoulderY - 0.058 * H, L.shoulderZ + 0.032 * H],
    [tx + 0.032 * H, L.shoulderY - 0.058 * H, L.shoulderZ + 0.032 * H], 0.005 * H, 0.005 * H, 'Chest', { seg: 6 });

  const sleeve = { deltoid: 'shirt', upper: 'shirt', fore: 'shirt', cuffAt: 'elbow', cuffMat: 'shirt', cuffR: 0.011 };
  buildArm(ctx, 1, sleeve); buildArm(ctx, -1, sleeve);
  buildHead(ctx, 'shirt');
}

function quadSheetHelper(ctx, matName, p00, p10, p11, p01, bulge) {
  ctx.b.add(matName, quadSheet(p00, p10, p11, p01, bulge), IDENT, 'Chest');
}

function outfitRegular(ctx) {
  const { b, a, L } = ctx, H = L.H, c = a.colors;
  L.taper = { waist: 1.08, chest: 0.97, hip: 1.04 };
  cotton(ctx, 'tee', c.tee, 0.88);
  mat(ctx, 'plaid', { tex: 'plaid', texOpts: { color: c.shirt }, colored: true, rough: 0.9, double: true });
  cotton(ctx, 'plaidDark', '#' + shade(hexRgb(c.shirt), 0.62).map((v) => v.toString(16).padStart(2, '0')).join(''), 0.9, { double: true });
  mat(ctx, 'jeans', { tex: 'denim', texOpts: { color: c.pants }, colored: true, rough: 0.84 });
  mat(ctx, 'jeansCuff', { tex: 'denim', texOpts: { color: '#' + mixc(hexRgb(c.pants), [230, 238, 245], 0.4).map((v) => v.toString(16).padStart(2, '0')).join('') }, colored: true, rough: 0.86 });
  leather(ctx, 'shoe', c.shoes, 0.62, { worn: true });
  mat(ctx, 'cap', { tex: 'cap', color: c.cap, rough: 0.86, double: true });
  cotton(ctx, 'capLogo', c.accent, 0.85);

  const leg = { thigh: 'jeans', shin: 'jeans', radiusK: 1.24, hemMat: 'jeansCuff', shoe: 'shoe', sole: 'sole' };
  buildLeg(ctx, 1, leg); buildLeg(ctx, -1, leg);
  pelvis(ctx, 'jeans');
  torsoBase(ctx, 'tee', { hemY: 0.485 });
  const shirt = shellOverlay(ctx, 'plaid', {
    hemY: 0.478, topY: 0.845, gapBot: 0.84, gapTop: 0.68, pad: 0.011 * H, edgeMat: 'plaidDark',
    uvScale: [4, 2.4],
  });
  collarBand(ctx, 'plaid', { gap: 0.92, y: 0.838, h: 0.024 });
  for (const s of [1, -1]) {
    quadSheetHelper(ctx, 'plaid',
      [s * 0.020 * H, 0.850 * H, frontZ(ctx, 0.85, 0.008 * H)],
      [s * 0.062 * H, 0.834 * H, frontZ(ctx, 0.834, 0.010 * H) - 0.010 * H],
      [s * 0.070 * H, 0.792 * H, frontZ(ctx, 0.792, 0.014 * H) - 0.012 * H],
      [s * 0.030 * H, 0.786 * H, frontZ(ctx, 0.786, 0.016 * H)], 0.004 * H);
  }
  for (let i = 0; i < 4; i++) { // botões da camisa aberta
    const v = 0.16 + i * 0.24;
    const p = shirt.pointAt(-shirt.gapAt(v), v);
    button(ctx, 'dark', [p[0], p[1], p[2] + 0.004 * H], 0.007 * H);
  }
  // bolso no peito (painel esquerdo)
  const pp = shirt.pointAt(1.02, 0.66);
  pocket(ctx, 'plaidDark', [pp[0], pp[1], pp[2] + 0.004 * H], 0.046 * H, 0.050 * H, 'Chest', [0, 0.45, 0]);

  const sleeve = { deltoid: 'plaid', upper: 'plaid', fore: 'plaid', cuffAt: 'wrist', cuffMat: 'plaidDark', cuffR: 0.007 };
  buildArm(ctx, 1, sleeve); buildArm(ctx, -1, sleeve);
  buildHead(ctx, 'tee');
  // logo do boné
  b.discAt('capLogo', [0, L.headCY + 0.040 * H, L.headZ + L.headRz * 1.10], 0.013 * H, 0.010 * H, 'Head',
    { rot: [-0.42, 0, 0] });
}

function outfitBusinessman(ctx) {
  const { b, a, L } = ctx, H = L.H, c = a.colors;
  L.taper = { waist: 0.90, chest: 1.05, hip: 0.96 };
  mat(ctx, 'suit', { tex: 'wool', texOpts: { stripe: true }, color: c.suit, rough: 0.86, double: true });
  mat(ctx, 'suitDark', { tex: 'wool', color: '#' + shade(hexRgb(c.suit), 0.74).map((v) => v.toString(16).padStart(2, '0')).join(''), rough: 0.86, double: true });
  cotton(ctx, 'shirt', c.shirt, 0.8, { double: true });
  mat(ctx, 'pants', { tex: 'wool', texOpts: { stripe: true }, color: c.pants, rough: 0.87 });
  leather(ctx, 'shoe', c.shoes, 0.30); // couro polido
  flat(ctx, 'watchFace', '#f2eee2', 0.25);

  const leg = { thigh: 'pants', shin: 'pants', radiusK: 0.98, hemMat: 'pants', shoe: 'shoe', sole: 'sole', shoeStyle: 'dress' };
  buildLeg(ctx, 1, leg); buildLeg(ctx, -1, leg);
  for (const s of [1, -1]) { // vinco da calça social
    b.tube('suitDark', [s * L.hipX, 0.53 * H, 0.056 * H], [s * L.ankleX, 0.10 * H, 0.026 * H],
      0.0020 * H, 0.0016 * H, 'UpperLeg' + (s > 0 ? '.L' : '.R'), { seg: 6 });
  }
  pelvis(ctx, 'pants');
  torsoBase(ctx, 'suit', { hemY: 0.485 });
  // camisa branca em V (colarinho aberto, sem gravata)
  b.sheet('shirt', (u, v) => {
    const t = u * 2 - 1;
    const yF = lerp(0.848, 0.578, v);
    const halfW = lerp(0.048, 0.005, Math.pow(v, 0.8)) * H;
    return [t * halfW, yF * H, frontZ(ctx, yF, 0.006 * H) - t * t * 0.012 * H];
  }, 12, 12, torsoSkin(ctx), { uvScale: [1, 2] });
  for (const s of [1, -1]) { // lapelas
    quadSheetHelper(ctx, 'suitDark',
      [s * 0.020 * H, 0.850 * H, frontZ(ctx, 0.85, 0.009 * H)],
      [s * 0.088 * H, 0.802 * H, frontZ(ctx, 0.802, 0.008 * H) - 0.012 * H],
      [s * 0.058 * H, 0.655 * H, frontZ(ctx, 0.655, 0.011 * H) - 0.006 * H],
      [s * 0.008 * H, 0.598 * H, frontZ(ctx, 0.598, 0.013 * H)], 0.006 * H);
    // gola da camisa aberta
    quadSheetHelper(ctx, 'shirt',
      [s * 0.012 * H, 0.856 * H, frontZ(ctx, 0.856, 0.002 * H)],
      [s * 0.048 * H, 0.846 * H, frontZ(ctx, 0.846, 0.005 * H) - 0.008 * H],
      [s * 0.052 * H, 0.812 * H, frontZ(ctx, 0.812, 0.009 * H) - 0.008 * H],
      [s * 0.018 * H, 0.818 * H, frontZ(ctx, 0.818, 0.010 * H)], 0.003 * H);
    // bolsos com aba
    const prof = profAt(ctx, 0.56, 0.008 * H);
    pocket(ctx, 'suitDark', [s * prof.rx * 0.62, 0.555 * H, prof.cz + prof.rz * 0.80],
      0.056 * H, 0.020 * H, 'Hips', [0, s * -0.62, 0]);
  }
  collarBand(ctx, 'suitDark', { gap: 0.95, y: 0.842, h: 0.022 });
  button(ctx, 'dark', [0, 0.592 * H, frontZ(ctx, 0.592, 0.015 * H)], 0.0085 * H);
  // bolso do peito + lenço
  const bp = profAt(ctx, 0.738, 0.008 * H);
  pocket(ctx, 'suitDark', [bp.rx * 0.60, 0.732 * H, bp.cz + bp.rz * 0.82], 0.044 * H, 0.016 * H, 'Chest', [0, -0.6, 0]);
  b.boxAt('shirt', [bp.rx * 0.60, 0.752 * H, bp.cz + bp.rz * 0.84], [0.030 * H, 0.018 * H, 0.006 * H],
    'Chest', { rot: [0, -0.6, 0.18] });

  const sleeve = { deltoid: 'suit', upper: 'suit', fore: 'suit', cuffAt: 'wrist', cuffMat: 'shirt', cuffR: 0.006 };
  buildArm(ctx, 1, sleeve); buildArm(ctx, -1, sleeve);
  // relógio dourado no pulso esquerdo
  const wx = L.wristX - 0.016 * H;
  b.torusAt('gold', [wx, L.shoulderY, L.shoulderZ], 0.020 * H, 0.005 * H, 'Forearm.L',
    { rot: [0, Math.PI / 2, 0], segU: 26, segV: 8 });
  b.discAt('gold', [wx, L.shoulderY + 0.022 * H, L.shoulderZ], 0.0145 * H, 0.0145 * H, 'Forearm.L',
    { rot: [-Math.PI / 2, 0, 0] });
  b.discAt('watchFace', [wx, L.shoulderY + 0.0235 * H, L.shoulderZ], 0.0115 * H, 0.0115 * H, 'Forearm.L',
    { rot: [-Math.PI / 2, 0, 0] });
  buildHead(ctx, 'shirt');
}

function outfitOldWoman(ctx) {
  const { b, a, L } = ctx, H = L.H, c = a.colors;
  L.taper = { waist: 1.02, chest: 0.99, hip: 1.06 };
  mat(ctx, 'dress', { tex: 'floral', texOpts: { color: c.dress }, colored: true, rough: 0.88, double: true });
  mat(ctx, 'cardigan', { tex: 'knit', texOpts: { normalStrength: 1.3 }, color: c.cardigan, rough: 0.96, double: true });
  mat(ctx, 'cardiganDark', {
    tex: 'knit', texOpts: { normalStrength: 1.3 },
    color: '#' + shade(hexRgb(c.cardigan), 0.8).map((v) => v.toString(16).padStart(2, '0')).join(''), rough: 0.96, double: true,
  });
  cotton(ctx, 'leggings', c.pants, 0.9);
  leather(ctx, 'shoe', c.shoes, 0.55, { worn: true });
  leather(ctx, 'bag', c.bag, 0.6, { worn: true });
  leather(ctx, 'bagDark', '#' + shade(hexRgb(c.bag), 0.7).map((v) => v.toString(16).padStart(2, '0')).join(''), 0.64, { worn: true });
  flat(ctx, 'accent', c.accent, 0.55);
  metal(ctx, 'glassesFrame', '#4a3a2a', 0.38);
  mat(ctx, 'lens', { tex: 'flat', color: '#ffffff', rough: 0.08, alpha: 0.16, double: true });
  flat(ctx, 'pearl', '#f2ead8', 0.32);

  const leg = { thigh: 'leggings', shin: 'leggings', radiusK: 0.88, shoe: 'shoe', sole: 'sole', shoeStyle: 'sensible' };
  buildLeg(ctx, 1, leg); buildLeg(ctx, -1, leg);
  torsoBase(ctx, 'dress', { hemY: 0.545 });
  // saia floral plissada abaixo do joelho
  const waist = profAt(ctx, 0.585, 0.006 * H);
  b.sheet('dress', (u, v) => {
    const th = u * TAU;
    const flare = Math.pow(v, 0.75);
    const pleat = 1 + 0.05 * Math.sin(th * 12 + v * 1.5) * (0.3 + v);
    const rx = lerp(waist.rx, 0.168 * H * (0.8 + 0.2 * a.build[0]), flare) * pleat;
    const rz = lerp(waist.rz, 0.138 * H, flare) * pleat;
    const y = lerp(0.592, 0.245, v) * H + Math.sin(th * 12) * 0.004 * H * v;
    const cz = lerp(waist.cz, 0.004 * H, v);
    return [Math.sin(th) * rx, y, cz + Math.cos(th) * rz];
  }, 40, 11, (p) => [['Hips', 1]], { uvScale: [5, 2.2] });
  const cardigan = shellOverlay(ctx, 'cardigan', {
    hemY: 0.505, topY: 0.845, gapBot: 0.48, gapTop: 0.64, pad: 0.011 * H, edgeMat: 'cardiganDark',
    uvScale: [4, 2.6],
  });
  collarBand(ctx, 'cardigan', { gap: 0.82, y: 0.840, h: 0.022, flare: 0.4 });
  for (let i = 0; i < 4; i++) {
    const v = 0.14 + i * 0.24;
    const p = cardigan.pointAt(cardigan.gapAt(v), v);
    button(ctx, 'accent', [p[0], p[1], p[2] + 0.004 * H], 0.008 * H);
  }
  // colar de pérolas + broche
  for (let i = 0; i <= 12; i++) {
    const th = lerp(-1.05, 1.05, i / 12);
    b.ell('pearl', [Math.sin(th) * 0.046 * H, 0.848 * H - Math.cos(th) * 0.030 * H,
      L.neckZ + Math.cos(th) * 0.044 * H], [0.0042 * H, 0.0042 * H, 0.0042 * H], 'Chest', { segU: 10, segV: 8 });
  }
  const brooch = cardigan.pointAt(1.05, 0.78);
  b.ell('accent', [brooch[0], brooch[1], brooch[2] + 0.006 * H], [0.011 * H, 0.011 * H, 0.005 * H], 'Chest',
    { segU: 16, segV: 12 });
  b.ell('gold', [brooch[0], brooch[1], brooch[2] + 0.010 * H], [0.005 * H, 0.005 * H, 0.004 * H], 'Chest',
    { segU: 12, segV: 10 });

  const sleeve = { deltoid: 'cardigan', upper: 'cardigan', fore: 'cardigan', cuffAt: 'threequarter', cuffMat: 'cardiganDark', cuffR: 0.009 };
  buildArm(ctx, 1, sleeve); buildArm(ctx, -1, sleeve);
  // anel dourado (mão direita, dedo anelar)
  b.torusAt('gold', [-(L.wristX + 0.064 * H), L.shoulderY - 0.007 * H, L.shoulderZ],
    0.0068 * H, 0.0017 * H, 'Hand.R', { rot: [0, Math.PI / 2, 0], segU: 18, segV: 6 });
  // bolsa no ombro: alça diagonal + corpo no quadril esquerdo
  const strapPts = [
    [-0.082 * H, 0.838 * H, frontZ(ctx, 0.838, 0.012 * H) - 0.010 * H],
    [-0.040 * H, 0.760 * H, frontZ(ctx, 0.76, 0.020 * H)],
    [0.030 * H, 0.672 * H, frontZ(ctx, 0.672, 0.022 * H)],
    [0.108 * H, 0.592 * H, 0.045 * H],
    [0.148 * H, 0.560 * H, 0.030 * H],
  ];
  b.sweep('bagDark', strapPts, strapPts.map(() => [0.0075 * H, 0.0045 * H]), torsoSkin(ctx),
    { seg: 10, uvScale: [1, 4] });
  b.ell('bag', [0.158 * H, 0.498 * H, 0.028 * H], [0.058 * H, 0.068 * H, 0.031 * H], 'Hips',
    { segU: 20, segV: 15, exp: 0.45, uvScale: [2, 2] });
  b.boxAt('bagDark', [0.158 * H, 0.542 * H, 0.056 * H], [0.096 * H, 0.052 * H, 0.009 * H], 'Hips',
    { rot: [0.12, 0, 0] });
  b.boxAt('gold', [0.158 * H, 0.518 * H, 0.062 * H], [0.018 * H, 0.014 * H, 0.007 * H], 'Hips');
  buildHead(ctx, 'cardigan');
}

function outfitPunk(ctx) {
  const { b, a, L } = ctx, H = L.H, c = a.colors;
  L.taper = { waist: 0.92, chest: 0.97, hip: 0.94 };
  cotton(ctx, 'tee', c.tee, 0.88);
  mat(ctx, 'graphic', { tex: 'graphic', texOpts: { color: c.tee, accent: c.accent }, colored: true, rough: 0.86, double: true });
  leather(ctx, 'jacket', c.jacket, 0.58, { scratched: true, double: true });
  leather(ctx, 'jacketDark', '#' + shade(hexRgb(c.jacket), 0.7).map((v) => v.toString(16).padStart(2, '0')).join(''), 0.62, { scratched: true, double: true });
  mat(ctx, 'patch', { tex: 'patch', texOpts: { color: '#2a2a30', accent: c.accent }, colored: true, rough: 0.85 });
  mat(ctx, 'patchAlt', { tex: 'patch', texOpts: { color: '#23262b', accent: '#e8b93c' }, colored: true, rough: 0.85 });
  mat(ctx, 'jeans', { tex: 'denim', texOpts: { color: c.pants }, colored: true, rough: 0.84 });
  mat(ctx, 'fray', { tex: 'denim', texOpts: { color: '#9db4c8' }, colored: true, rough: 0.9 });
  leather(ctx, 'boot', c.shoes, 0.52, { scratched: true });
  cotton(ctx, 'lace', '#1c1c20', 0.9);

  const leg = {
    thigh: 'jeans', shin: 'jeans', radiusK: 0.90, bootMat: 'boot',
    shoe: 'boot', sole: 'sole', shoeStyle: 'boot', rips: true,
  };
  buildLeg(ctx, 1, leg); buildLeg(ctx, -1, leg);
  pelvis(ctx, 'jeans');
  belt(ctx, 'jacketDark', 'silver', 0.558);
  { // tachinhas do cinto
    const p = profAt(ctx, 0.558, 0.010 * H);
    for (let i = 0; i <= 8; i++) {
      const th = lerp(-1.7, 1.7, i / 8);
      b.ell('silver', [Math.sin(th) * p.rx, p.y, p.cz + Math.cos(th) * p.rz],
        [0.0042 * H, 0.0042 * H, 0.0042 * H], 'Hips', { segU: 10, segV: 8 });
    }
  }
  torsoBase(ctx, 'tee', { hemY: 0.515 });
  // estampa da banda no peito
  b.sheet('graphic', (u, v) => {
    const t = u * 2 - 1;
    const yF = lerp(0.795, 0.595, v);
    return [t * 0.070 * H, yF * H, frontZ(ctx, yF, 0.007 * H) - t * t * 0.016 * H];
  }, 14, 12, torsoSkin(ctx), { uvScale: [1, 1] });
  const jacket = shellOverlay(ctx, 'jacket', {
    hemY: 0.53, topY: 0.848, gapBot: 0.66, gapTop: 0.56, pad: 0.011 * H, edgeMat: 'jacketDark',
    uvScale: [3, 2.2],
  });
  collarBand(ctx, 'jacket', { gap: 0.62, y: 0.844, h: 0.036, flare: 0.12 });
  // zíperes nas bordas frontais + puxador
  for (const s of [1, -1]) {
    const pts = [];
    for (let i = 0; i <= 10; i++) {
      const v = i / 10;
      const p = jacket.pointAt(s * jacket.gapAt(v), v);
      pts.push([p[0] + s * 0.004 * H, p[1], p[2] + 0.004 * H]);
    }
    b.sweep('silver', pts, pts.map(() => [0.0028 * H, 0.0028 * H]), torsoSkin(ctx), { seg: 6, uvScale: [1, 6] });
  }
  const zp = jacket.pointAt(-jacket.gapAt(0.06), 0.06);
  b.boxAt('silver', [zp[0], zp[1] - 0.016 * H, zp[2] + 0.006 * H], [0.009 * H, 0.020 * H, 0.004 * H], 'Hips',
    { rot: [0.2, 0, 0.15] });
  // patches: peito, manga e costas
  const cp = jacket.pointAt(0.95, 0.70);
  b.boxAt('patch', [cp[0], cp[1], cp[2] + 0.005 * H], [0.048 * H, 0.048 * H, 0.005 * H], 'Chest', { rot: [0, 0.62, -0.06] });
  b.boxAt('patchAlt', [-(L.shoulderX + 0.072 * H), L.shoulderY + 0.012 * H, L.shoulderZ + 0.040 * H],
    [0.052 * H, 0.042 * H, 0.005 * H], 'UpperArm.R', { rot: [0.15, 0, 0.08] });
  {
    const pTop = profAt(ctx, 0.79, 0.013 * H), pBot = profAt(ctx, 0.60, 0.013 * H);
    b.add('patch', quadSheet(
      [-0.068 * H, 0.79 * H, pTop.cz - pTop.rz], [0.068 * H, 0.79 * H, pTop.cz - pTop.rz],
      [0.062 * H, 0.60 * H, pBot.cz - pBot.rz], [-0.062 * H, 0.60 * H, pBot.cz - pBot.rz], -0.008 * H),
      IDENT, 'Chest');
  }
  // tachinhas na gola e nos ombros
  for (let i = 0; i <= 8; i++) {
    const th = lerp(0.75, TAU - 0.75, i / 8);
    b.ell('silver', [Math.sin(th) * 0.058 * H, 0.882 * H, L.neckZ + Math.cos(th) * 0.052 * H - 0.004 * H],
      [0.0038 * H, 0.0038 * H, 0.0038 * H], 'Chest', { segU: 10, segV: 8 });
  }
  for (const s of [1, -1]) {
    for (let i = 0; i < 3; i++) {
      b.ell('silver', [s * (L.shoulderX + (0.005 + i * 0.028) * H), L.shoulderY + 0.044 * H, L.shoulderZ],
        [0.0038 * H, 0.0038 * H, 0.0038 * H], 'UpperArm' + (s > 0 ? '.L' : '.R'), { segU: 10, segV: 8 });
    }
  }
  // gargantilha com pingente
  b.torusAt('jacketDark', [0, 0.852 * H, L.neckZ], 0.034 * H, 0.006 * H, 'Neck',
    { rot: [Math.PI / 2, 0, 0], scale: [1, 0.92, 1], segU: 26, segV: 8 });
  b.discAt('silver', [0, 0.838 * H, L.neckZ + 0.034 * H], 0.008 * H, 0.010 * H, 'Neck');

  const sleeve = { deltoid: 'jacket', upper: 'jacket', fore: 'jacket', cuffAt: 'wrist', cuffMat: 'jacketDark', cuffR: 0.007 };
  buildArm(ctx, 1, sleeve); buildArm(ctx, -1, sleeve);
  // pulseira de tachas (direita) + bracelete (esquerda)
  b.torusAt('jacketDark', [-(L.wristX - 0.014 * H), L.shoulderY, L.shoulderZ], 0.020 * H, 0.008 * H, 'Forearm.R',
    { rot: [0, Math.PI / 2, 0], segU: 24, segV: 8 });
  for (let i = 0; i < 6; i++) {
    const th = (i / 6) * TAU;
    b.ell('silver', [-(L.wristX - 0.014 * H), L.shoulderY + Math.cos(th) * 0.026 * H,
      L.shoulderZ + Math.sin(th) * 0.026 * H], [0.0034 * H, 0.0034 * H, 0.0034 * H], 'Forearm.R', { segU: 8, segV: 6 });
  }
  b.torusAt('silver', [L.wristX - 0.014 * H, L.shoulderY, L.shoulderZ], 0.0195 * H, 0.0032 * H, 'Forearm.L',
    { rot: [0, Math.PI / 2, 0], segU: 24, segV: 8 });
  buildHead(ctx, 'tee');
  // brinco argola (orelha esquerda)
  b.torusAt('silver', [L.headRx * 0.98, L.headCY - 0.026 * H, L.headZ - 0.008 * H],
    0.007 * H, 0.0016 * H, 'Head', { rot: [0, Math.PI / 2, 0], segU: 18, segV: 6 });
}

const OUTFITS = {
  bartender: outfitBartender, regular: outfitRegular, businessman: outfitBusinessman,
  old_woman: outfitOldWoman, punk: outfitPunk,
};

// ---------------------------------------------------------------- rig
function boneDefs(L) {
  const H = L.H;
  const defs = [
    ['Hips', null, [0, L.hipY, 0]],
    ['Spine', 'Hips', [0, 0.605 * H, L.hunchZ(0.605)]],
    ['Chest', 'Spine', [0, 0.71 * H, L.hunchZ(0.71)]],
    ['Neck', 'Chest', [0, 0.828 * H, L.neckZ]],
    ['Head', 'Neck', [0, L.chinY + 0.012 * H, L.headZ]],
  ];
  for (const [suf, s] of [['.L', 1], ['.R', -1]]) {
    defs.push(
      ['Shoulder' + suf, 'Chest', [s * 0.055 * H, L.shoulderY + 0.008 * H, L.shoulderZ]],
      ['UpperArm' + suf, 'Shoulder' + suf, [s * L.shoulderX, L.shoulderY, L.shoulderZ]],
      ['Forearm' + suf, 'UpperArm' + suf, [s * L.elbowX, L.shoulderY, L.shoulderZ]],
      ['Hand' + suf, 'Forearm' + suf, [s * L.wristX, L.shoulderY, L.shoulderZ]],
      ['UpperLeg' + suf, 'Hips', [s * L.hipX, L.hipY, 0]],
      ['LowerLeg' + suf, 'UpperLeg' + suf, [s * L.kneeX, L.kneeY, 0.006 * H]],
      ['Foot' + suf, 'LowerLeg' + suf, [s * L.ankleX, L.ankleY, -0.004 * H]],
    );
  }
  return defs.map(([name, parent, pos], i) => ({ name, parent, pos, index: i }));
}

// ---------------------------------------------------------------- GLB
function buildGLB(id, a) {
  const L = landmarks(a);
  const bones = boneDefs(L);
  const boneIndex = Object.fromEntries(bones.map((b) => [b.name, b.index]));
  const ctx = { a, L, M: new Materials(), b: new Builder(boneIndex) };
  defineCommonMaterials(ctx);
  OUTFITS[a.outfit](ctx);

  for (const name of ctx.b.buckets.keys()) {
    if (!ctx.M.defs.has(name)) throw new Error(`${id}: material sem definição: ${name}`);
  }
  const matNames = [...ctx.M.defs.keys()].filter((n) => ctx.b.buckets.has(n));

  const binParts = [];
  const bufferViews = [], accessors = [], images = [], textures = [], materials = [];
  let binLen = 0;
  const addBlob = (buf) => {
    const pad = (4 - (binLen % 4)) % 4;
    if (pad) { binParts.push(Buffer.alloc(pad)); binLen += pad; }
    const view = bufferViews.length;
    bufferViews.push({ buffer: 0, byteOffset: binLen, byteLength: buf.length });
    binParts.push(buf); binLen += buf.length;
    return view;
  };
  const addAccessor = (buf, componentType, type, count, extra = {}) => {
    const view = addBlob(buf);
    accessors.push({ bufferView: view, byteOffset: 0, componentType, count, type, ...extra });
    return accessors.length - 1;
  };

  // imagens/texturas (dedupe por chave)
  const texIndexByKey = new Map();
  const textureFor = (img) => {
    if (texIndexByKey.has(img.key)) return texIndexByKey.get(img.key);
    const view = addBlob(img.png);
    images.push({ bufferView: view, mimeType: 'image/png', name: img.key.split('|')[0] });
    textures.push({ sampler: 0, source: images.length - 1 });
    const idx = textures.length - 1;
    texIndexByKey.set(img.key, idx);
    return idx;
  };

  const primitives = [];
  let totalTris = 0, totalVerts = 0;
  const bboxMin = [Infinity, Infinity, Infinity], bboxMax = [-Infinity, -Infinity, -Infinity];

  matNames.forEach((name, matIdx) => {
    const def = ctx.M.defs.get(name);
    const set = textureSet(def.tex, def.texOpts);
    const baseColor = def.colored || !def.color
      ? [1, 1, 1, def.alpha ?? 1]
      : [...hexLinear(def.color), def.alpha ?? 1];
    materials.push({
      name,
      pbrMetallicRoughness: {
        baseColorFactor: baseColor,
        baseColorTexture: { index: textureFor(set.albedo) },
        metallicFactor: def.metal ?? 0,
        roughnessFactor: 1,
        metallicRoughnessTexture: { index: textureFor(set.mr) },
      },
      normalTexture: { index: textureFor(set.normal), scale: def.normalScale ?? 1 },
      ...(def.double ? { doubleSided: true } : {}),
      ...(def.alpha !== undefined ? { alphaMode: 'BLEND' } : {}),
    });

    const bk = ctx.b.buckets.get(name);
    const nv = bk.pos.length / 3;
    totalVerts += nv;
    totalTris += bk.idx.length / 3;
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    const posBuf = Buffer.alloc(nv * 12);
    for (let i = 0; i < nv; i++) {
      for (let k = 0; k < 3; k++) {
        const v = bk.pos[i * 3 + k];
        posBuf.writeFloatLE(v, (i * 3 + k) * 4);
        min[k] = Math.min(min[k], v); max[k] = Math.max(max[k], v);
        bboxMin[k] = Math.min(bboxMin[k], v); bboxMax[k] = Math.max(bboxMax[k], v);
      }
    }
    const norBuf = Buffer.alloc(nv * 3);
    for (let i = 0; i < nv * 3; i++) norBuf.writeInt8(clamp(Math.round(bk.nor[i] * 127), -127, 127), i);
    const uvBuf = Buffer.alloc(nv * 8);
    for (let i = 0; i < nv * 2; i++) uvBuf.writeFloatLE(bk.uv[i], i * 4);
    const jointBuf = Buffer.from(bk.joints);
    const weightBuf = Buffer.alloc(nv * 4);
    for (let i = 0; i < nv; i++) {
      const ws = bk.weights.slice(i * 4, i * 4 + 4).map((w) => Math.round(w * 255));
      const diff = 255 - ws.reduce((s, w) => s + w, 0);
      const maxI = ws.indexOf(Math.max(...ws));
      ws[maxI] = clamp(ws[maxI] + diff, 0, 255);
      ws.forEach((w, k) => { weightBuf[i * 4 + k] = w; });
    }
    let idxBuf, idxType;
    if (nv < 65536) {
      idxType = 5123;
      idxBuf = Buffer.alloc(bk.idx.length * 2);
      bk.idx.forEach((v, i) => idxBuf.writeUInt16LE(v, i * 2));
    } else {
      idxType = 5125;
      idxBuf = Buffer.alloc(bk.idx.length * 4);
      bk.idx.forEach((v, i) => idxBuf.writeUInt32LE(v, i * 4));
    }
    primitives.push({
      attributes: {
        POSITION: addAccessor(posBuf, 5126, 'VEC3', nv, { min, max }),
        NORMAL: addAccessor(norBuf, 5120, 'VEC3', nv, { normalized: true }),
        TEXCOORD_0: addAccessor(uvBuf, 5126, 'VEC2', nv),
        JOINTS_0: addAccessor(jointBuf, 5121, 'VEC4', nv),
        WEIGHTS_0: addAccessor(weightBuf, 5121, 'VEC4', nv, { normalized: true }),
      },
      indices: addAccessor(idxBuf, idxType, 'SCALAR', bk.idx.length),
      material: matIdx,
    });
  });

  // inverse bind matrices (bind pose = T-pose, rotações identidade)
  const ibmBuf = Buffer.alloc(bones.length * 64);
  bones.forEach((bone, i) => {
    const m = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -bone.pos[0], -bone.pos[1], -bone.pos[2], 1];
    m.forEach((v, k) => ibmBuf.writeFloatLE(v, (i * 16 + k) * 4));
  });
  const ibmAccessor = addAccessor(ibmBuf, 5126, 'MAT4', bones.length);

  const childrenOf = new Map(bones.map((b) => [b.name, []]));
  bones.forEach((b) => { if (b.parent) childrenOf.get(b.parent).push(b.index); });
  const posOf = Object.fromEntries(bones.map((b) => [b.name, b.pos]));
  const nodes = bones.map((b) => ({
    name: b.name,
    translation: b.parent ? vsub(b.pos, posOf[b.parent]) : b.pos,
    ...(childrenOf.get(b.name).length ? { children: childrenOf.get(b.name) } : {}),
  }));
  const meshNode = nodes.length;
  nodes.push({ name: a.label, mesh: 0, skin: 0 });

  const gltf = {
    asset: { version: '2.0', generator: 'Capotou ferramentas/gerar-personagens-glb.mjs' },
    scene: 0,
    scenes: [{ name: a.label, nodes: [0, meshNode] }],
    nodes,
    meshes: [{ name: a.label, primitives }],
    skins: [{
      name: 'Rig', joints: bones.map((b) => b.index), skeleton: 0,
      inverseBindMatrices: ibmAccessor,
    }],
    materials, textures, images,
    samplers: [{ magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 }],
    accessors, bufferViews,
    buffers: [{ byteLength: binLen }],
    extras: { archetype: id, height: a.height, pose: 'T-pose', forward: '+Z' },
  };

  const jsonBuf = Buffer.from(JSON.stringify(gltf), 'utf8');
  const jsonPad = (4 - (jsonBuf.length % 4)) % 4;
  const binBuf = Buffer.concat(binParts);
  const binPad = (4 - (binBuf.length % 4)) % 4;
  const totalLen = 12 + 8 + jsonBuf.length + jsonPad + 8 + binBuf.length + binPad;
  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0); header.writeUInt32LE(2, 4); header.writeUInt32LE(totalLen, 8);
  const jsonHead = Buffer.alloc(8);
  jsonHead.writeUInt32LE(jsonBuf.length + jsonPad, 0); jsonHead.writeUInt32LE(0x4e4f534a, 4);
  const binHead = Buffer.alloc(8);
  binHead.writeUInt32LE(binBuf.length + binPad, 0); binHead.writeUInt32LE(0x004e4942, 4);
  const glb = Buffer.concat([
    header, jsonHead, jsonBuf, Buffer.alloc(jsonPad, 0x20),
    binHead, binBuf, Buffer.alloc(binPad),
  ]);

  return {
    glb,
    stats: {
      tris: totalTris, verts: totalVerts, materials: materials.length,
      textures: images.length, bones: bones.length,
      bboxMin, bboxMax, height: bboxMax[1] - bboxMin[1],
    },
  };
}

// ---------------------------------------------------------------- validação
const EXPECTED_BONES = ['Hips', 'Spine', 'Chest', 'Neck', 'Head',
  'Shoulder.L', 'UpperArm.L', 'Forearm.L', 'Hand.L',
  'Shoulder.R', 'UpperArm.R', 'Forearm.R', 'Hand.R',
  'UpperLeg.L', 'LowerLeg.L', 'Foot.L', 'UpperLeg.R', 'LowerLeg.R', 'Foot.R'];
const COMP_SIZE = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };
const TYPE_COUNT = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };

function validateGLB(path, a) {
  const buf = readFileSync(path);
  const errors = [];
  if (buf.readUInt32LE(0) !== 0x46546c67) errors.push('magic inválido');
  if (buf.readUInt32LE(4) !== 2) errors.push('versão != 2');
  if (buf.readUInt32LE(8) !== buf.length) errors.push('length do header != tamanho do arquivo');
  const jsonLen = buf.readUInt32LE(12);
  if (buf.readUInt32LE(16) !== 0x4e4f534a) errors.push('chunk JSON ausente');
  const gltf = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'));
  const binOff = 20 + jsonLen;
  const binLen = buf.readUInt32LE(binOff);
  if (buf.readUInt32LE(binOff + 4) !== 0x004e4942) errors.push('chunk BIN ausente');
  if (binOff + 8 + binLen !== buf.length) errors.push('BIN não fecha o arquivo');
  if (gltf.buffers[0].byteLength > binLen) errors.push('buffers[0] maior que o chunk BIN');

  gltf.bufferViews.forEach((bv, i) => {
    if ((bv.byteOffset || 0) + bv.byteLength > gltf.buffers[0].byteLength) {
      errors.push(`bufferView ${i} fora do buffer`);
    }
  });
  gltf.accessors.forEach((acc, i) => {
    const bv = gltf.bufferViews[acc.bufferView];
    const need = acc.count * COMP_SIZE[acc.componentType] * TYPE_COUNT[acc.type];
    if ((acc.byteOffset || 0) + need > bv.byteLength) errors.push(`accessor ${i} estoura a bufferView`);
  });
  gltf.images.forEach((img, i) => {
    const bv = gltf.bufferViews[img.bufferView];
    const sig = buf.subarray(binOff + 8 + bv.byteOffset, binOff + 8 + bv.byteOffset + 4);
    if (!(sig[0] === 137 && sig[1] === 80 && sig[2] === 78 && sig[3] === 71)) {
      errors.push(`imagem ${i} não é PNG`);
    }
  });

  const skin = gltf.skins[0];
  const jointNames = skin.joints.map((n) => gltf.nodes[n].name);
  for (const name of EXPECTED_BONES) {
    if (!jointNames.includes(name)) errors.push(`bone ausente: ${name}`);
  }
  const ibm = gltf.accessors[skin.inverseBindMatrices];
  if (ibm.count !== skin.joints.length) errors.push('inverseBindMatrices != nº de joints');

  let tris = 0;
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const prim of gltf.meshes[0].primitives) {
    tris += gltf.accessors[prim.indices].count / 3;
    const pos = gltf.accessors[prim.attributes.POSITION];
    for (let k = 0; k < 3; k++) {
      min[k] = Math.min(min[k], pos.min[k]);
      max[k] = Math.max(max[k], pos.max[k]);
    }
    for (const attr of ['NORMAL', 'TEXCOORD_0', 'JOINTS_0', 'WEIGHTS_0']) {
      if (prim.attributes[attr] === undefined) errors.push(`primitiva sem ${attr}`);
    }
  }
  gltf.materials.forEach((m, i) => {
    const pbr = m.pbrMetallicRoughness;
    if (!pbr.baseColorTexture || !pbr.metallicRoughnessTexture || !m.normalTexture) {
      errors.push(`material ${i} (${m.name}) sem mapa PBR completo`);
    }
  });
  const height = max[1] - min[1];
  if (Math.abs(height - a.height) > 0.02) errors.push(`altura ${height.toFixed(3)} != ${a.height}`);
  if (min[1] < -0.01 || min[1] > 0.015) errors.push(`pés fora de y=0: minY=${min[1].toFixed(3)}`);

  return {
    errors, tris, height, minY: min[1], bboxMin: min, bboxMax: max,
    materials: gltf.materials.length, textures: gltf.images.length,
    bones: jointNames.length, sizeKB: statSync(path).size / 1024,
  };
}

// ---------------------------------------------------------------- main
function main() {
  const ids = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(ARCHETYPES);
  mkdirSync(OUT_DIR, { recursive: true });
  const rows = [];
  for (const id of ids) {
    const a = ARCHETYPES[id];
    if (!a) throw new Error(`arquétipo desconhecido: ${id}`);
    const { glb } = buildGLB(id, a);
    const path = join(OUT_DIR, a.file);
    writeFileSync(path, glb);
    const v = validateGLB(path, a);
    if (v.errors.length) {
      console.error(`✗ ${a.file}: ${v.errors.join('; ')}`);
      process.exitCode = 1;
    } else {
      console.log(`✓ ${a.file}: altura ${v.height.toFixed(3)}m (alvo ${a.height}), `
        + `${v.tris} tris, ${v.materials} materiais, ${v.textures} texturas, `
        + `${v.bones} bones, ${v.sizeKB.toFixed(0)} KB, minY ${v.minY.toFixed(3)}`);
    }
    rows.push({ id, a, v });
  }
  if (ids.length === Object.keys(ARCHETYPES).length) writeReadme(rows);
}

function writeReadme(rows) {
  const lines = [
    '# Personagens GLB do Capotou',
    '',
    'Modelos procedurais gerados por `ferramentas/gerar-personagens-glb.mjs`',
    'a partir das definições de `src/three/archetypes.js`. Não edite os `.glb`',
    'na mão: ajuste o arquétipo/gerador e regenere.',
    '',
    '## Como regenerar',
    '',
    '```sh',
    'node ferramentas/gerar-personagens-glb.mjs            # os 5 modelos + esta tabela',
    'node ferramentas/gerar-personagens-glb.mjs punk       # só um modelo',
    'node ferramentas/preview-personagens-glb.mjs          # previews em capturas-3d/personagens-glb/',
    '```',
    '',
    '## Modelos',
    '',
    '| Arquivo | Personagem | Altura (m) | Triângulos | Materiais | Texturas | Bones | Tamanho (KB) |',
    '|---|---|---:|---:|---:|---:|---:|---:|',
    ...rows.map(({ a, v }) => `| \`${a.file}\` | ${a.label} | ${v.height.toFixed(2)} | ${v.tris} | ${v.materials} | ${v.textures} | ${v.bones} | ${v.sizeKB.toFixed(0)} |`),
    '',
    '## Convenções',
    '',
    '- T-pose (braços horizontais), corpo inteiro, de frente para **+Z**, pés em `y = 0`,',
    '  altura total = `archetype.height`.',
    '- Rig humanoid: `Hips, Spine, Chest, Neck, Head, Shoulder.L/R, UpperArm.L/R,',
    '  Forearm.L/R, Hand.L/R, UpperLeg.L/R, LowerLeg.L/R, Foot.L/R`, com skin,',
    '  `inverseBindMatrices`, `JOINTS_0`/`WEIGHTS_0` (suavizados nas juntas).',
    '- Materiais PBR glTF 2.0 com `baseColorTexture`, `normalTexture` e',
    '  `metallicRoughnessTexture` embutidas (PNG procedural: couro gasto/polido/',
    '  arranhado, algodão, xadrez desbotado, jeans, lã, tricô, floral, pele).',
    '- O gerador valida cada arquivo relendo o GLB (chunks, accessors dentro dos',
    '  buffers, bones, texturas PNG, bounding box/altura) e falha se algo sair do alvo.',
    '',
  ];
  writeFileSync(join(OUT_DIR, 'README.md'), lines.join('\n'));
}

main();
