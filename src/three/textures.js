// Texturas desenhadas por canvas — nenhum arquivo externo.
// Identidade visual própria do Capotou! (nada de outro jogo).
// v1.4.0/v1.5.0: conjuntos PBR procedurais (cor + normal + roughness)
// gerados em código — técnica adaptada do Claude of Duty (tudo
// procedural, MIT), reimplementada aqui sem copiar código dele.
import * as THREE from 'three';

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}
function tex(c, { srgb = true } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
// Ruído determinístico (mesma textura a cada abertura, sem Math.random).
const clamp01 = (v) => Math.max(0, Math.min(1, v));
function hashNoise(x, y, seed = 0) {
  let h = (x * 374761393 + y * 668265263 + seed * 974634211) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
// Normal map procedural a partir de uma função de altura h(u,v)->0..1
// (Sobel com wrap, pra repetir sem emenda).
export function normalFromHeight(size, heightFn, strength = 2.2) {
  const [c, x] = canvas(size, size);
  const img = x.createImageData(size, size);
  const hAt = (i, j) => heightFn(((i % size) + size) % size / size, ((j % size) + size) % size / size);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const dx = (hAt(i + 1, j) - hAt(i - 1, j)) * strength;
    const dy = (hAt(i, j + 1) - hAt(i, j - 1)) * strength;
    const inv = 1 / Math.hypot(dx, dy, 1);
    const o = (j * size + i) * 4;
    img.data[o] = (-dx * inv * 0.5 + 0.5) * 255;
    img.data[o + 1] = (dy * inv * 0.5 + 0.5) * 255;
    img.data[o + 2] = (inv * 0.5 + 0.5) * 255;
    img.data[o + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  const t = tex(c, { srgb: false });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
// Roughness map procedural (cinza: claro = áspero, escuro = brilhante).
export function roughnessFromFn(size, fn) {
  const [c, x] = canvas(size, size);
  const img = x.createImageData(size, size);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const v = Math.max(0, Math.min(1, fn(i / size, j / size))) * 255;
    const o = (j * size + i) * 4;
    img.data[o] = img.data[o + 1] = img.data[o + 2] = v;
    img.data[o + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  const t = tex(c, { srgb: false });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
// Sombra de contato suave (disco radial) — AO "baked" barato sob mesa,
// bolas, cadeiras e balcão, em todas as qualidades.
let _contactTex = null;
export function contactShadowTexture() {
  if (_contactTex) return _contactTex;
  const [c, x] = canvas(128, 128);
  const g = x.createRadialGradient(64, 64, 4, 64, 64, 62);
  g.addColorStop(0, 'rgba(0,0,0,0.85)');
  g.addColorStop(0.55, 'rgba(0,0,0,0.45)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  _contactTex = tex(c, { srgb: false });
  _contactTex.userData.shared = true;
  return _contactTex;
}
// Tecido genérico (camisa/calça): trama fina em cinza, tingido pela cor
// do material. Normal leve pra luz rasante revelar a trama.
let _fabricTex = null, _fabricNormal = null;
export function fabricMaps() {
  if (!_fabricTex) {
    const [c, x] = canvas(128, 128);
    x.fillStyle = '#e8e8e8'; x.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 128; i += 2) {
      x.fillStyle = i % 4 === 0 ? 'rgba(0,0,0,0.16)' : 'rgba(255,255,255,0.10)';
      x.fillRect(i, 0, 1, 128); x.fillRect(0, i, 128, 1);
    }
    for (let i = 0; i < 500; i++) {
      x.fillStyle = i % 2 ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.08)';
      x.fillRect((i * 37) % 128, (i * 61) % 128, 3, 1);
    }
    _fabricTex = tex(c);
    _fabricTex.wrapS = _fabricTex.wrapT = THREE.RepeatWrapping;
    _fabricTex.repeat.set(3, 3);
    _fabricTex.userData.shared = true;
    _fabricNormal = normalFromHeight(128,
      (u, v) => 0.5 + 0.5 * Math.sin(u * Math.PI * 64) * Math.sin(v * Math.PI * 64), 0.7);
    _fabricNormal.repeat.set(3, 3);
    _fabricNormal.userData.shared = true;
  }
  return { map: _fabricTex, normalMap: _fabricNormal };
}
// Couro (caçapas, banquinhos): grão irregular + brilho gasto nas bordas.
let _leatherMaps = null;
export function leatherMaps() {
  if (!_leatherMaps) {
    const [c, x] = canvas(256, 256);
    x.fillStyle = '#f0e6da'; x.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2600; i++) {
      const px = (i * 73) % 256, py = (i * 149) % 256, r = 2 + (i % 4);
      x.fillStyle = i % 3 ? 'rgba(90,60,35,0.13)' : 'rgba(255,255,255,0.16)';
      x.beginPath(); x.ellipse(px, py, r * 1.5, r, (i % 7) * 0.4, 0, 7); x.fill();
    }
    const map = tex(c);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    const normalMap = normalFromHeight(128,
      (u, v) => hashNoise(Math.floor(u * 42), Math.floor(v * 42), 7) * 0.6
        + hashNoise(Math.floor(u * 110), Math.floor(v * 110), 3) * 0.4, 1.1);
    const roughnessMap = roughnessFromFn(128,
      (u, v) => 0.55 + hashNoise(Math.floor(u * 30), Math.floor(v * 30), 11) * 0.35);
    for (const t of [map, normalMap, roughnessMap]) t.userData.shared = true;
    _leatherMaps = { map, normalMap, roughnessMap };
  }
  return _leatherMaps;
}

// ---------- Personagens v1.5.0 ----------
// Pele, cabelo e figurino procedurais por frequentador. As texturas são
// compartilhadas/cacheadas (userData.shared) e nunca descartadas ao trocar
// quem senta na mesa; a geometria esculpida fica em characters.js.
const _skinCache = new Map();
export function skinMaps(member) {
  const key = member.id || member.name;
  if (_skinCache.has(key)) return _skinCache.get(key);
  const age = member.look?.age ?? 0.4;
  const seed = [...String(key)].reduce((a, ch) => a + ch.charCodeAt(0) * 17, 11);
  const [c, x] = canvas(256, 256);
  x.fillStyle = '#f4e7dc'; x.fillRect(0, 0, 256, 256);
  // variação larga de tom + rubor muito sutil (tingido pela cor da pele)
  for (let i = 0; i < 90; i++) {
    const px = hashNoise(i, seed, 1) * 256, py = hashNoise(seed, i, 2) * 256;
    const r = 14 + hashNoise(i, seed, 3) * 38;
    const g = x.createRadialGradient(px, py, 0, px, py, r);
    const warm = i % 3 !== 0;
    g.addColorStop(0, warm ? 'rgba(214,132,96,0.10)' : 'rgba(255,255,255,0.10)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.beginPath(); x.arc(px, py, r, 0, 7); x.fill();
  }
  // poros e microtextura determinísticos
  for (let i = 0; i < 5200; i++) {
    const px = hashNoise(i, seed, 4) * 256, py = hashNoise(seed, i, 5) * 256;
    x.fillStyle = i % 4 ? 'rgba(105,62,38,0.075)' : 'rgba(255,255,255,0.09)';
    x.fillRect(px, py, 1.15, 1.15);
  }
  // sardas/manchinhas próprias, mais visíveis com a idade
  for (let i = 0; i < 70; i++) {
    const px = hashNoise(i, seed, 6) * 256, py = hashNoise(seed, i, 7) * 256;
    x.fillStyle = `rgba(105,58,34,${0.05 + age * 0.10})`;
    x.beginPath(); x.ellipse(px, py, 1 + (i % 3), 0.8 + (i % 2), i, 0, 7); x.fill();
  }
  const map = tex(c);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 2); map.userData.shared = true;
  const normalMap = normalFromHeight(160, (u, v) => {
    const pore = hashNoise(Math.floor(u * 150), Math.floor(v * 150), seed);
    const wrinkle = age > 0.55
      ? Math.max(0, Math.sin((u * 3 + v * 19) * Math.PI * 2)) * (age - 0.5) * 0.35 : 0;
    return 0.48 + pore * 0.22 + wrinkle
      + Math.sin(u * Math.PI * 90) * Math.sin(v * Math.PI * 90) * 0.025;
  }, 0.85);
  normalMap.repeat.set(2, 2); normalMap.userData.shared = true;
  const roughnessMap = roughnessFromFn(128, (u, v) =>
    0.46 + hashNoise(Math.floor(u * 90), Math.floor(v * 90), seed + 2) * 0.18
    + Math.max(0, Math.sin(v * Math.PI)) * 0.05);
  roughnessMap.repeat.set(2, 2); roughnessMap.userData.shared = true;
  const out = { map, normalMap, roughnessMap };
  _skinCache.set(key, out);
  return out;
}

let _hairStrandTex = null;
export function hairStrandTexture() {
  if (_hairStrandTex) return _hairStrandTex;
  const [c, x] = canvas(128, 256);
  x.clearRect(0, 0, 128, 256);
  x.lineCap = 'round';
  for (let i = 0; i < 92; i++) {
    const sx = 5 + hashNoise(i, 31, 1) * 118;
    const drift = (hashNoise(i, 31, 2) - 0.5) * 22;
    const light = i % 5 === 0;
    x.strokeStyle = light ? 'rgba(255,255,255,0.72)' : 'rgba(255,255,255,0.42)';
    x.lineWidth = i % 7 === 0 ? 2.2 : 1.25;
    x.beginPath(); x.moveTo(sx, -4);
    x.bezierCurveTo(sx + drift * 0.25, 72, sx + drift * 0.75, 168, sx + drift, 258);
    x.stroke();
  }
  // pontas irregulares: o alpha some antes da borda do card
  const fade = x.createLinearGradient(0, 190, 0, 256);
  fade.addColorStop(0, 'rgba(0,0,0,0)'); fade.addColorStop(1, 'rgba(0,0,0,1)');
  x.globalCompositeOperation = 'destination-out';
  x.fillStyle = fade; x.fillRect(0, 190, 128, 66);
  x.globalCompositeOperation = 'source-over';
  _hairStrandTex = tex(c);
  _hairStrandTex.wrapS = _hairStrandTex.wrapT = THREE.RepeatWrapping;
  _hairStrandTex.userData.shared = true;
  return _hairStrandTex;
}

const _clothCache = new Map();
export function clothingMaps(member) {
  const pattern = member.look?.pattern || 'liso';
  // O mapa é multiplicado pela cor da camisa; compensa o accent para ele
  // aparecer perto da cor declarada no cast.js.
  const accentRaw = new THREE.Color(member.look?.accent || '#ffffff');
  const shirtCol = new THREE.Color(member.shirt || '#ffffff');
  const accent = '#' + accentRaw.clone().setRGB(
    clamp01(accentRaw.r / Math.max(0.08, shirtCol.r)),
    clamp01(accentRaw.g / Math.max(0.08, shirtCol.g)),
    clamp01(accentRaw.b / Math.max(0.08, shirtCol.b)),
  ).getHexString();
  const key = `${pattern}|${member.shirt}|${accent}`;
  if (_clothCache.has(key)) return _clothCache.get(key);
  const [c, x] = canvas(256, 256);
  x.fillStyle = '#ece7df'; x.fillRect(0, 0, 256, 256);
  // trama base
  for (let i = 0; i < 256; i += 2) {
    x.fillStyle = i % 4 ? 'rgba(0,0,0,0.045)' : 'rgba(255,255,255,0.07)';
    x.fillRect(i, 0, 1, 256); x.fillRect(0, i, 256, 1);
  }
  x.globalAlpha = 0.5;
  if (pattern === 'listras') {
    x.fillStyle = accent;
    for (let i = 0; i < 256; i += 42) x.fillRect(i, 0, 9, 256);
  } else if (pattern === 'xadrez') {
    x.fillStyle = accent;
    for (let i = 0; i < 256; i += 52) { x.fillRect(i, 0, 13, 256); x.fillRect(0, i, 256, 13); }
    x.globalAlpha = 0.22; x.fillStyle = '#201812';
    for (let i = 26; i < 256; i += 52) { x.fillRect(i, 0, 4, 256); x.fillRect(0, i, 256, 4); }
  } else if (pattern === 'floral') {
    for (let i = 0; i < 42; i++) {
      const px = hashNoise(i, 71, 1) * 256, py = hashNoise(71, i, 2) * 256;
      x.fillStyle = i % 3 ? accent : '#ffffff';
      for (let p = 0; p < 5; p++) {
        const a = p / 5 * Math.PI * 2;
        x.beginPath();
        x.ellipse(px + Math.cos(a) * 6, py + Math.sin(a) * 6, 5.5, 3.2, a, 0, 7);
        x.fill();
      }
      x.fillStyle = '#f4c542'; x.beginPath(); x.arc(px, py, 2.6, 0, 7); x.fill();
      x.strokeStyle = 'rgba(46,125,91,0.55)'; x.lineWidth = 2;
      x.beginPath(); x.moveTo(px, py + 5); x.quadraticCurveTo(px + 8, py + 16, px + 15, py + 20); x.stroke();
    }
  } else if (pattern === 'faixa') {
    x.fillStyle = accent; x.fillRect(0, 92, 256, 34); x.fillRect(0, 140, 256, 10);
  } else if (pattern === 'grafico') {
    x.strokeStyle = accent; x.lineWidth = 7;
    for (let i = 0; i < 7; i++) {
      x.beginPath(); x.arc(36 + (i % 3) * 88, 44 + Math.floor(i / 3) * 86, 24 + (i % 2) * 8, 0, 7); x.stroke();
    }
    x.fillStyle = accent;
    for (let i = 0; i < 28; i++) x.fillRect(hashNoise(i, 91, 1) * 256, hashNoise(91, i, 2) * 256, 5, 5);
  } else if (pattern === 'militar') {
    const cols = [accent, '#42502e', '#77683f', '#2f3a24'];
    for (let i = 0; i < 95; i++) {
      x.fillStyle = cols[i % cols.length];
      const px = hashNoise(i, 101, 1) * 256, py = hashNoise(101, i, 2) * 256;
      x.beginPath();
      x.ellipse(px, py, 13 + hashNoise(i, 101, 3) * 25, 7 + hashNoise(i, 101, 4) * 15, i * 0.7, 0, 7);
      x.fill();
    }
  }
  x.globalAlpha = 1;
  const map = tex(c);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 2); map.userData.shared = true;
  const fabric = fabricMaps();
  const out = { map, normalMap: fabric.normalMap };
  _clothCache.set(key, out);
  return out;
}

const _irisCache = new Map();
export function irisTexture(color = '#4a2c17') {
  if (_irisCache.has(color)) return _irisCache.get(color);
  const [c, x] = canvas(128, 128);
  const g = x.createRadialGradient(64, 64, 5, 64, 64, 62);
  g.addColorStop(0, '#120b06'); g.addColorStop(0.34, color);
  g.addColorStop(0.78, color); g.addColorStop(1, '#160d07');
  x.fillStyle = g; x.beginPath(); x.arc(64, 64, 62, 0, 7); x.fill();
  for (let i = 0; i < 110; i++) {
    const a = hashNoise(i, 17, 1) * Math.PI * 2;
    const r0 = 17 + hashNoise(i, 17, 2) * 10, r1 = 48 + hashNoise(i, 17, 3) * 12;
    x.strokeStyle = i % 4 ? 'rgba(255,230,190,0.20)' : 'rgba(0,0,0,0.28)';
    x.lineWidth = 1.1;
    x.beginPath();
    x.moveTo(64 + Math.cos(a) * r0, 64 + Math.sin(a) * r0);
    x.lineTo(64 + Math.cos(a + 0.05) * r1, 64 + Math.sin(a + 0.05) * r1);
    x.stroke();
  }
  x.fillStyle = '#050505'; x.beginPath(); x.arc(64, 64, 19, 0, 7); x.fill();
  x.fillStyle = 'rgba(255,255,255,0.95)';
  x.beginPath(); x.arc(82, 43, 8, 0, 7); x.fill();
  x.fillStyle = 'rgba(255,255,255,0.5)';
  x.beginPath(); x.arc(46, 84, 4.5, 0, 7); x.fill();
  x.strokeStyle = 'rgba(0,0,0,0.75)'; x.lineWidth = 5;
  x.beginPath(); x.arc(64, 64, 59, 0, 7); x.stroke();
  const t = tex(c); t.userData.shared = true;
  _irisCache.set(color, t);
  return t;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// ---------- Cartas ----------
export const SUITS = {
  espadas: { glyph: '♠', color: '#14181f', name: 'Espadas' },
  copas: { glyph: '♥', color: '#b02030', name: 'Copas' },
  ouros: { glyph: '♦', color: '#b02030', name: 'Ouros' },
  paus: { glyph: '♣', color: '#14181f', name: 'Paus' },
  // aliases comuns que a lógica pode mandar
  spades: null, hearts: null, diamonds: null, clubs: null,
};
SUITS.spades = SUITS.espadas; SUITS.hearts = SUITS.copas;
SUITS.diamonds = SUITS.ouros; SUITS.clubs = SUITS.paus;

function suitOf(card) {
  const s = String(card.suit || '').toLowerCase();
  if (SUITS[s]) return SUITS[s];
  if (s.includes('♠')) return SUITS.espadas;
  if (s.includes('♥')) return SUITS.copas;
  if (s.includes('♦')) return SUITS.ouros;
  if (s.includes('♣')) return SUITS.paus;
  return SUITS.espadas;
}

// v1.11.0: cada especial do Capote tem arte e rótulo próprios e
// legíveis (antes caíam no rótulo genérico com o nome da chave).
const SPECIAL_ART = {
  espelho: { label: 'ESPELHO', sub: 'do banheiro', color: '#1f6f8b', accent: '#bfe8f7' },
  anula: { label: 'FECHA', sub: 'a conta!', color: '#8b1f2d', accent: '#ffd84a' },
  dobro: { label: 'DOSE', sub: 'dupla', color: '#7b2d8b', accent: '#f4c542' },
  viravira: { label: 'VIRA-', sub: 'vira do garçom', color: '#1e6e46', accent: '#ffd84a' },
  capote: { label: 'CAPOTE!', sub: '', color: '#7b2d8b', accent: '#f4c542' },
  coringa: { label: 'CORINGA', sub: '', color: '#b03a8c', accent: '#37c8b4' },
  vira: { label: 'VIRA', sub: '', color: '#1f6f8b', accent: '#f4c542' },
  manilha: { label: 'MANILHA', sub: '', color: '#8b1f2d', accent: '#f4c542' },
};

// Ícone próprio de cada especial, desenhado em coordenadas 256×384
// centrado em (128,150). Nada de imagem externa.
function drawSpecialIcon(x, key, accent) {
  x.save();
  x.translate(128, 150);
  x.lineCap = 'round'; x.lineJoin = 'round';
  const cup = (dx, dy, s, rot = 0) => {
    x.save(); x.translate(dx, dy); x.rotate(rot); x.scale(s, s);
    x.fillStyle = 'rgba(220,240,255,0.92)';
    x.beginPath(); x.moveTo(-34, -52); x.lineTo(34, -52); x.lineTo(26, 52); x.lineTo(-26, 52); x.closePath(); x.fill();
    x.fillStyle = '#f0a832';
    x.beginPath(); x.moveTo(-30, -18); x.lineTo(30, -18); x.lineTo(26, 48); x.lineTo(-26, 48); x.closePath(); x.fill();
    x.fillStyle = '#fff6e0'; x.fillRect(-32, -34, 64, 16);
    x.restore();
  };
  if (key === 'espelho') {
    // espelho de banheiro: moldura, vidro com brilho diagonal, pé
    x.fillStyle = '#f4c542'; roundRect(x, -52, -78, 104, 138, 20); x.fill();
    const g = x.createLinearGradient(-44, -70, 44, 52);
    g.addColorStop(0, '#dff4ff'); g.addColorStop(0.55, '#8fc7e8'); g.addColorStop(1, '#4a86b8');
    x.fillStyle = g; roundRect(x, -42, -68, 84, 118, 14); x.fill();
    x.save(); roundRect(x, -42, -68, 84, 118, 14); x.clip();
    x.fillStyle = 'rgba(255,255,255,0.55)';
    x.beginPath(); x.moveTo(-42, 20); x.lineTo(6, -68); x.lineTo(34, -68); x.lineTo(-14, 20); x.closePath(); x.fill();
    x.beginPath(); x.moveTo(-20, 50); x.lineTo(42, -34); x.lineTo(42, -8); x.lineTo(2, 50); x.closePath(); x.fill();
    x.restore();
    x.fillStyle = '#f4c542'; x.fillRect(-8, 60, 16, 14); x.fillRect(-34, 74, 68, 10);
  } else if (key === 'anula') {
    // conta fechada: comanda de papel com linhas e carimbo de X
    x.rotate(-0.06);
    x.fillStyle = '#fffdf5'; roundRect(x, -50, -80, 100, 160, 8); x.fill();
    x.strokeStyle = '#c9bfa4'; x.lineWidth = 3; roundRect(x, -50, -80, 100, 160, 8); x.stroke();
    x.fillStyle = '#8b1f2d'; x.font = '900 24px system-ui, sans-serif';
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText('CONTA', 0, -56);
    x.strokeStyle = '#9a8f74'; x.lineWidth = 5;
    for (const ly of [-28, -4, 20]) { x.beginPath(); x.moveTo(-36, ly); x.lineTo(36, ly); x.stroke(); }
    x.strokeStyle = '#b02030'; x.lineWidth = 11;
    x.beginPath(); x.arc(0, 46, 30, 0, 7); x.stroke();
    x.beginPath();
    x.moveTo(-17, 29); x.lineTo(17, 63); x.moveTo(17, 29); x.lineTo(-17, 63);
    x.stroke();
  } else if (key === 'dobro') {
    // dose dupla: dois copos brindando
    cup(-42, 6, 0.92, -0.16);
    cup(42, 6, 0.92, 0.16);
    x.fillStyle = accent;
    for (const [dx, dy, r] of [[0, -72, 8], [-26, -56, 6], [26, -56, 6], [0, -44, 5]]) {
      x.beginPath(); x.arc(dx, dy, r, 0, 7); x.fill();
    }
  } else if (key === 'viravira') {
    // vira-vira: copo capotado com setas circulares em volta
    x.strokeStyle = accent; x.lineWidth = 13;
    for (const a0 of [-0.4, Math.PI - 0.4]) {
      x.beginPath(); x.arc(0, 0, 74, a0, a0 + 2.0); x.stroke();
      const ae = a0 + 2.0;
      const px = Math.cos(ae) * 74, py = Math.sin(ae) * 74;
      x.save(); x.translate(px, py); x.rotate(ae + Math.PI / 2);
      x.fillStyle = accent;
      x.beginPath(); x.moveTo(0, 20); x.lineTo(-15, -10); x.lineTo(15, -10); x.closePath(); x.fill();
      x.restore();
    }
    cup(0, 4, 0.95, 2.5);
  } else {
    cup(0, 0, 1, 2.25); // copo capotado genérico (arte antiga)
    x.fillStyle = accent;
    for (const [dx, dy, r] of [[-58, 66, 7], [62, 52, 9], [44, 96, 6], [-40, 108, 5]]) {
      x.beginPath(); x.arc(dx, dy - 30, r, 0, 7); x.fill();
    }
  }
  x.restore();
}

export function cardFaceTexture(card) {
  // v1.11.0: textura 1,5× maior (384×576) desenhada nas mesmas
  // coordenadas lógicas 256×384 — cantos e rótulos nítidos na mesa
  const [c, x] = canvas(384, 576);
  x.scale(1.5, 1.5);
  const suit = suitOf(card);
  const rank = String(card.rank ?? '?').toUpperCase();
  const special = card.special ? String(card.special).toLowerCase() : null;
  // fundo branco limpo, sem ruído: contraste máximo pro valor/naipe
  x.fillStyle = '#fffef8'; roundRect(x, 2, 2, 252, 380, 22); x.fill();
  x.strokeStyle = '#a89a7c'; x.lineWidth = 4; roundRect(x, 4, 4, 248, 376, 20); x.stroke();
  x.strokeStyle = 'rgba(160,130,80,0.6)'; x.lineWidth = 2;
  roundRect(x, 13, 13, 230, 358, 15); x.stroke();

  if (special) {
    const art = SPECIAL_ART[special] || { label: special.toUpperCase(), color: '#5a3d99', accent: '#f4c542' };
    const g = x.createLinearGradient(0, 0, 0, 384);
    g.addColorStop(0, art.color); g.addColorStop(1, '#241433');
    x.fillStyle = g; roundRect(x, 12, 12, 232, 360, 16); x.fill();
    // raios
    x.save(); x.translate(128, 168);
    x.fillStyle = 'rgba(255,255,255,0.10)';
    for (let i = 0; i < 12; i++) {
      x.rotate(Math.PI / 6);
      x.beginPath(); x.moveTo(0, 0); x.lineTo(150, -18); x.lineTo(150, 18); x.closePath(); x.fill();
    }
    x.restore();
    drawSpecialIcon(x, special, art.accent);
    // rótulo próprio grande, com contorno escuro pra ler de longe
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = '800 27px system-ui, sans-serif'; x.fillStyle = art.accent;
    x.fillText('✦ ESPECIAL ✦', 128, 46);
    let labelSize = 52;
    x.font = `900 ${labelSize}px system-ui, sans-serif`;
    while (x.measureText(art.label).width > 222 && labelSize > 30) {
      labelSize -= 4;
      x.font = `900 ${labelSize}px system-ui, sans-serif`;
    }
    x.lineWidth = 8; x.strokeStyle = 'rgba(10,6,20,0.85)'; x.lineJoin = 'round';
    x.strokeText(art.label, 128, art.sub ? 288 : 312);
    x.fillStyle = '#ffffff';
    x.fillText(art.label, 128, art.sub ? 288 : 312);
    if (art.sub) {
      let subSize = 38;
      x.font = `900 ${subSize}px system-ui, sans-serif`;
      while (x.measureText(art.sub).width > 222 && subSize > 24) {
        subSize -= 3;
        x.font = `900 ${subSize}px system-ui, sans-serif`;
      }
      x.lineWidth = 7;
      x.strokeText(art.sub, 128, 336);
      x.fillStyle = art.accent;
      x.fillText(art.sub, 128, 336);
    }
    return tex(c);
  }

  const col = suit.color;
  x.fillStyle = col; x.textAlign = 'center'; x.textBaseline = 'middle';
  // cantos grandes (v1.11.0): valor+naipe legíveis na mesa e na mão
  for (const flip of [false, true]) {
    x.save();
    if (flip) { x.translate(256, 384); x.rotate(Math.PI); }
    x.font = '900 60px system-ui, sans-serif';
    x.fillText(rank, 42, 46);
    x.font = '54px system-ui, sans-serif';
    x.fillText(suit.glyph, 42, 102);
    x.restore();
  }
  const faceCard = ['J', 'Q', 'K'].includes(rank);
  if (faceCard) {
    // figura geométrica própria: coroa + manto
    const robe = rank === 'K' ? '#33526e' : rank === 'Q' ? '#c63d5e' : '#2e7d5b';
    x.fillStyle = robe; roundRect(x, 68, 128, 120, 150, 18); x.fill();
    x.fillStyle = 'rgba(255,255,255,0.22)';
    x.beginPath(); x.moveTo(128, 128); x.lineTo(188, 278); x.lineTo(68, 278); x.closePath(); x.fill();
    x.fillStyle = '#f0c8a8'; x.beginPath(); x.arc(128, 104, 34, 0, 7); x.fill();
    x.fillStyle = '#f4c542';
    x.beginPath();
    x.moveTo(96, 82); x.lineTo(100, 48); x.lineTo(116, 70); x.lineTo(128, 42);
    x.lineTo(140, 70); x.lineTo(156, 48); x.lineTo(160, 82); x.closePath(); x.fill();
    x.fillStyle = '#23272e';
    x.beginPath(); x.arc(116, 102, 4, 0, 7); x.arc(140, 102, 4, 0, 7); x.fill();
    x.strokeStyle = '#23272e'; x.lineWidth = 4; x.lineCap = 'round';
    x.beginPath(); x.arc(128, 112, 12, 0.25, Math.PI - 0.25); x.stroke();
    x.fillStyle = '#ffffff'; x.font = '72px system-ui, sans-serif';
    x.fillText(suit.glyph, 128, 205);
    x.font = '900 34px system-ui, sans-serif';
    x.fillText(rank === 'K' ? 'REI' : rank === 'Q' ? 'DAMA' : 'VALETE', 128, 320);
  } else if (rank === 'A') {
    x.font = '215px system-ui, sans-serif';
    x.fillText(suit.glyph, 128, 200);
  } else {
    const n = parseInt(rank, 10);
    const spots = {
      2: [[0, -1], [0, 1]], 3: [[0, -1], [0, 0], [0, 1]],
      4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
      5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]],
      6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]],
      7: [[-1, -1], [1, -1], [0, -0.5], [-1, 0], [1, 0], [-1, 1], [1, 1]],
      8: [[-1, -1], [1, -1], [-1, -0.33], [1, -0.33], [-1, 0.33], [1, 0.33], [-1, 1], [1, 1]],
      9: [[-1, -1], [1, -1], [-1, -0.33], [1, -0.33], [0, 0], [-1, 0.33], [1, 0.33], [-1, 1], [1, 1]],
      10: [[-1, -1], [1, -1], [0, -0.66], [-1, -0.33], [1, -0.33], [-1, 0.33], [1, 0.33], [0, 0.66], [-1, 1], [1, 1]],
    }[n] || [[0, 0]];
    x.font = '70px system-ui, sans-serif';
    for (const [sx, sy] of spots) x.fillText(suit.glyph, 128 + sx * 50, 192 + sy * 102);
  }
  return tex(c);
}

export const CARD_BACKS = ['classico', 'vermelho', 'dourado', 'praia', 'azulejo', 'neon', 'junina'];
export function cardBackTexture(style = 'classico') {
  const [c, x] = canvas(384, 576);
  x.scale(1.5, 1.5);
  x.fillStyle = '#fffdf5'; roundRect(x, 2, 2, 252, 380, 22); x.fill();
  x.save(); roundRect(x, 14, 14, 228, 356, 14); x.clip();
  if (style === 'azulejo') {
    x.fillStyle = '#eaf2fb'; x.fillRect(0, 0, 256, 384);
    x.strokeStyle = '#2a5fa8'; x.lineWidth = 3;
    for (let i = 0; i <= 4; i++) {
      x.beginPath(); x.moveTo(i * 64, 0); x.lineTo(i * 64, 384); x.stroke();
      x.beginPath(); x.moveTo(0, i * 64); x.lineTo(256, i * 64); x.stroke();
    }
    x.fillStyle = '#2a5fa8';
    for (let i = 0; i < 4; i++) for (let j = 0; j < 6; j++) {
      const cx = i * 64 + 32, cy = j * 64 + 32;
      x.save(); x.translate(cx, cy); x.rotate(Math.PI / 4);
      x.fillRect(-13, -13, 26, 26); x.restore();
      x.fillStyle = '#7fb0e0'; x.beginPath(); x.arc(cx, cy, 6, 0, 7); x.fill();
      x.fillStyle = '#2a5fa8';
    }
  } else if (style === 'neon') {
    x.fillStyle = '#160f26'; x.fillRect(0, 0, 256, 384);
    x.strokeStyle = '#ff4fa3'; x.lineWidth = 5;
    x.shadowColor = '#ff4fa3'; x.shadowBlur = 18;
    roundRect(x, 26, 26, 204, 332, 12); x.stroke();
    x.fillStyle = '#37e0c8'; x.shadowColor = '#37e0c8';
    x.font = '900 34px system-ui, sans-serif'; x.textAlign = 'center';
    x.save(); x.translate(128, 192); x.rotate(-Math.PI / 2);
    x.fillText('CAPOTOU!', 0, 12); x.restore();
    x.shadowBlur = 0; x.fillStyle = '#f4c542';
    for (const [px, py] of [[48, 52], [208, 70], [52, 330], [204, 318], [128, 44], [128, 344]]) {
      x.beginPath(); x.arc(px, py, 5, 0, 7); x.fill();
    }
  } else if (style === 'junina') {
    x.fillStyle = '#27355e'; x.fillRect(0, 0, 256, 384);
    const cols = ['#e84a5f', '#f4c542', '#37c8b4', '#ff8c42', '#c63d9e'];
    for (let row = 0; row < 5; row++) {
      const y0 = 30 + row * 72;
      x.strokeStyle = 'rgba(255,255,255,0.5)'; x.lineWidth = 2;
      x.beginPath(); x.moveTo(0, y0); x.quadraticCurveTo(128, y0 + 26, 256, y0); x.stroke();
      for (let i = 0; i < 6; i++) {
        const fx = 14 + i * 42, fy = y0 + 8 + Math.sin((i / 5) * Math.PI) * 12;
        x.fillStyle = cols[(i + row) % cols.length];
        x.beginPath(); x.moveTo(fx, fy); x.lineTo(fx + 30, fy + 3); x.lineTo(fx + 15, fy + 34); x.closePath(); x.fill();
      }
    }
  } else if (style === 'vermelho') {
    const grad = x.createLinearGradient(0, 0, 256, 384);
    grad.addColorStop(0, '#d92b3a'); grad.addColorStop(1, '#8f1420');
    x.fillStyle = grad; x.fillRect(0, 0, 256, 384);
    x.strokeStyle = '#ffd98a'; x.lineWidth = 6;
    roundRect(x, 22, 22, 212, 340, 14); x.stroke();
    x.fillStyle = '#fff6e0'; x.beginPath(); x.arc(128, 192, 46, 0, 7); x.fill();
    x.fillStyle = '#b02030'; x.font = '900 40px system-ui, sans-serif'; x.textAlign = 'center';
    x.fillText('C!', 128, 206);
  } else if (style === 'dourado') {
    const grad = x.createLinearGradient(0, 0, 256, 384);
    grad.addColorStop(0, '#f4c542'); grad.addColorStop(0.5, '#d99a26'); grad.addColorStop(1, '#a96f10');
    x.fillStyle = grad; x.fillRect(0, 0, 256, 384);
    x.strokeStyle = 'rgba(122,74,8,0.55)'; x.lineWidth = 3;
    for (let i = 0; i < 6; i++) for (let j = 0; j < 9; j++) {
      x.save(); x.translate(24 + i * 42, 26 + j * 42); x.rotate(Math.PI / 4);
      x.strokeRect(-11, -11, 22, 22); x.restore();
    }
    x.fillStyle = '#5a3a08'; x.beginPath(); x.arc(128, 192, 48, 0, 7); x.fill();
    x.fillStyle = '#ffe9b0'; x.font = '900 36px system-ui, sans-serif'; x.textAlign = 'center';
    x.fillText('C!', 128, 205);
  } else if (style === 'praia') {
    x.fillStyle = '#bfe8f7'; x.fillRect(0, 0, 256, 384);
    const cols = ['#37a8d8', '#2470c9', '#37c8b4', '#1d6e9e'];
    for (let row = 0; row < 7; row++) {
      x.strokeStyle = cols[row % cols.length]; x.lineWidth = 13; x.lineCap = 'round';
      x.beginPath();
      for (let px = -10; px <= 266; px += 6) {
        const py = 46 + row * 50 + Math.sin((px / 256) * Math.PI * 3 + row) * 13;
        if (px === -10) x.moveTo(px, py); else x.lineTo(px, py);
      }
      x.stroke();
    }
    x.fillStyle = '#f4c542'; x.beginPath(); x.arc(204, 58, 30, 0, 7); x.fill();
    x.fillStyle = '#fff6e0'; x.beginPath(); x.arc(128, 196, 42, 0, 7); x.fill();
    x.fillStyle = '#2470c9'; x.font = '900 34px system-ui, sans-serif'; x.textAlign = 'center';
    x.fillText('C!', 128, 208);
  } else if (style === 'classico') {
    x.fillStyle = '#a81f2d'; x.fillRect(0, 0, 256, 384);
    x.strokeStyle = 'rgba(255,255,255,0.35)'; x.lineWidth = 2;
    for (let i = -8; i < 9; i++) {
      x.beginPath(); x.moveTo(i * 32, 0); x.lineTo(i * 32 + 192, 384); x.stroke();
      x.beginPath(); x.moveTo(i * 32 + 192, 0); x.lineTo(i * 32, 384); x.stroke();
    }
    x.strokeStyle = '#f4c542'; x.lineWidth = 4;
    roundRect(x, 24, 24, 208, 336, 12); x.stroke();
    x.fillStyle = '#fff6e0'; x.beginPath(); x.arc(128, 192, 54, 0, 7); x.fill();
    x.strokeStyle = '#f4c542'; x.lineWidth = 4;
    x.beginPath(); x.arc(128, 192, 54, 0, 7); x.stroke();
    x.fillStyle = '#a81f2d'; x.font = '900 34px system-ui, sans-serif'; x.textAlign = 'center';
    x.fillText('C!', 128, 196);
    x.font = '800 15px system-ui, sans-serif';
    x.fillText('BOTECO', 128, 222);
  } else {
    throw new Error(`verso de carta desconhecido: ${style}`);
  }
  x.restore();
  return tex(c);
}

// ---------- Ambiente ----------
export function floorMaps() {
  const [c, x] = canvas(512, 512);
  x.fillStyle = '#8a5a34'; x.fillRect(0, 0, 512, 512);
  const rows = 6;
  for (let r = 0; r < rows; r++) {
    const y = (r * 512) / rows;
    const tone = ['#9c6a3e', '#7e512c', '#96653c', '#85562f'][r % 4];
    const grad = x.createLinearGradient(0, y, 0, y + 512 / rows);
    grad.addColorStop(0, tone); grad.addColorStop(1, '#6e4525');
    x.fillStyle = grad; x.fillRect(0, y, 512, 512 / rows - 3);
    // veios longos com variação e nós ocasionais
    for (let i = 0; i < 16; i++) {
      const gy = y + 4 + ((r * 37 + i * 29) % 76);
      x.strokeStyle = i % 4 === 0 ? 'rgba(46,26,10,0.4)' : 'rgba(60,35,15,0.18)';
      x.lineWidth = i % 4 === 0 ? 2.4 : 1.3;
      x.beginPath(); x.moveTo(0, gy);
      x.bezierCurveTo(150, gy + 5, 340, gy - 5, 512, gy + 2); x.stroke();
    }
    if (r % 2 === 0) {
      const kx = (r * 197 + 90) % 512, ky = y + 42;
      x.strokeStyle = 'rgba(46,26,10,0.55)';
      for (let rr = 3; rr < 14; rr += 3) {
        x.beginPath(); x.ellipse(kx, ky, rr * 1.7, rr, 0.2, 0, 7); x.stroke();
      }
    }
    // desgaste: manchas claras de uso + junta escura entre tábuas
    for (let i = 0; i < 26; i++) {
      x.fillStyle = 'rgba(255,226,180,0.05)';
      x.beginPath();
      x.ellipse((i * 83 + r * 41) % 512, y + ((i * 31) % 78), 26, 5, 0, 0, 7); x.fill();
    }
    x.fillStyle = 'rgba(30,17,6,0.9)';
    x.fillRect((r * 197) % 512, y, 4, 512 / rows - 3);
    x.fillRect(0, y + 512 / rows - 3, 512, 3);
  }
  const map = tex(c);
  map.wrapS = map.wrapT = THREE.RepeatWrapping; map.repeat.set(4, 3);
  const normalMap = normalFromHeight(256, (u, v) => {
    const row = Math.floor(v * 6);
    const grain = Math.sin((v * 512 + Math.sin(u * 22 + row * 3) * 3) * 0.55) * 0.12;
    const joint = (v * 6) % 1 > 0.965 ? -0.9 : 0;
    return 0.5 + grain + joint + hashNoise(Math.floor(u * 90), Math.floor(v * 90), 5) * 0.08;
  }, 1.6);
  normalMap.repeat.set(4, 3);
  const roughnessMap = roughnessFromFn(256, (u, v) =>
    0.42 + hashNoise(Math.floor(u * 24), Math.floor(v * 24), 9) * 0.3
    + (((v * 6) % 1) > 0.96 ? 0.3 : 0));
  roughnessMap.repeat.set(4, 3);
  return { map, normalMap, roughnessMap };
}
export function floorTexture() { return floorMaps().map; }

export function tileMaps() {
  const [c, x] = canvas(512, 512);
  x.fillStyle = '#cfd8cc'; x.fillRect(0, 0, 512, 512); // rejunte
  const n = 4, s = 512 / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const cx = i * s + s / 2, cy = j * s + s / 2;
    // azulejo esmaltado com leve variação de tom e brilho diagonal
    const base = (i + j) % 2 ? '#eef4ea' : '#e4efe6';
    const grad = x.createLinearGradient(i * s, j * s, (i + 1) * s, (j + 1) * s);
    grad.addColorStop(0, '#ffffff'); grad.addColorStop(0.35, base); grad.addColorStop(1, '#c9d8c8');
    x.fillStyle = grad;
    roundRect(x, i * s + 3, j * s + 3, s - 6, s - 6, 7); x.fill();
    x.strokeStyle = 'rgba(90,120,100,0.35)'; x.lineWidth = 2;
    roundRect(x, i * s + 12, j * s + 12, s - 24, s - 24, 5); x.stroke();
    x.fillStyle = (i + j) % 2 ? '#1f7a4d' : '#1d5f9e';
    x.save(); x.translate(cx, cy); x.rotate(Math.PI / 4);
    x.fillRect(-24, -24, 48, 48); x.restore();
    x.fillStyle = '#f4f8f2'; x.beginPath(); x.arc(cx, cy, 11, 0, 7); x.fill();
    x.fillStyle = (i + j) % 2 ? '#1d5f9e' : '#1f7a4d';
    x.beginPath(); x.arc(cx, cy, 5.5, 0, 7); x.fill();
    // cantinhos pintados
    x.fillStyle = 'rgba(31,122,77,0.75)';
    for (const [dx, dy] of [[-44, -44], [44, -44], [-44, 44], [44, 44]]) {
      x.save(); x.translate(cx + dx, cy + dy); x.rotate(Math.PI / 4);
      x.fillRect(-6, -6, 12, 12); x.restore();
    }
  }
  const map = tex(c);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  const normalMap = normalFromHeight(256, (u, v) => {
    const gu = (u * 4) % 1, gv = (v * 4) % 1;
    const grout = (gu < 0.035 || gu > 0.965 || gv < 0.035 || gv > 0.965) ? -1 : 0;
    return 0.55 + grout + Math.sin(u * 40) * Math.sin(v * 40) * 0.02;
  }, 2.4);
  const roughnessMap = roughnessFromFn(128, (u, v) => {
    const gu = (u * 4) % 1, gv = (v * 4) % 1;
    return (gu < 0.04 || gu > 0.96 || gv < 0.04 || gv > 0.96) ? 0.95 : 0.16;
  });
  return { map, normalMap, roughnessMap };
}
export function tileTexture() { return tileMaps().map; }

export function wallMaps() {
  const [c, x] = canvas(512, 512);
  const grad = x.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, '#efdfba'); grad.addColorStop(1, '#e0c99c');
  x.fillStyle = grad; x.fillRect(0, 0, 512, 512);
  // reboco: manchas grandes suaves + grão fino + marcas de uso perto do chão
  for (let i = 0; i < 90; i++) {
    x.fillStyle = `rgba(${168 + (i * 37) % 50},${128 + (i * 53) % 40},78,0.055)`;
    x.beginPath();
    x.ellipse((i * 97) % 512, (i * 61) % 512, 30 + (i % 5) * 16, 18 + (i % 4) * 10, i * 0.7, 0, 7);
    x.fill();
  }
  for (let i = 0; i < 5200; i++) {
    x.fillStyle = i % 2 ? 'rgba(120,90,50,0.07)' : 'rgba(255,248,225,0.09)';
    x.fillRect((i * 73) % 512, (i * 149) % 512, 3, 2);
  }
  const map = tex(c);
  map.wrapS = map.wrapT = THREE.RepeatWrapping; map.repeat.set(6, 2);
  const normalMap = normalFromHeight(256, (u, v) =>
    hashNoise(Math.floor(u * 70), Math.floor(v * 70), 13) * 0.5
    + hashNoise(Math.floor(u * 18), Math.floor(v * 18), 17) * 0.5, 0.9);
  normalMap.repeat.set(6, 2);
  const roughnessMap = roughnessFromFn(128, (u, v) =>
    0.88 + hashNoise(Math.floor(u * 20), Math.floor(v * 20), 19) * 0.12);
  roughnessMap.repeat.set(6, 2);
  return { map, normalMap, roughnessMap };
}
export function wallTexture() { return wallMaps().map; }

export function neonTexture() {
  const [c, x] = canvas(1024, 256);
  x.clearRect(0, 0, 1024, 256);
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = '900 148px system-ui, sans-serif';
  x.shadowColor = '#ff4fa3'; x.shadowBlur = 42;
  x.strokeStyle = '#ff77bb'; x.lineWidth = 7;
  x.strokeText('CAPOTOU!', 512, 118);
  x.shadowBlur = 22; x.strokeStyle = '#ffd7ec'; x.lineWidth = 3;
  x.strokeText('CAPOTOU!', 512, 118);
  x.shadowColor = '#37e0c8'; x.shadowBlur = 26;
  x.strokeStyle = '#7df0dd'; x.lineWidth = 5;
  x.beginPath(); x.moveTo(150, 208); x.lineTo(874, 208); x.stroke();
  x.font = '700 44px system-ui, sans-serif'; x.fillStyle = '#b8fff2';
  x.shadowBlur = 18;
  x.fillText('B O T E C O', 512, 66 - 44);
  return tex(c);
}

export function chalkboardTexture() {
  const [c, x] = canvas(512, 640);
  x.fillStyle = '#26332c'; x.fillRect(0, 0, 512, 640);
  for (let i = 0; i < 500; i++) {
    x.fillStyle = 'rgba(255,255,255,0.045)';
    x.fillRect((i * 83) % 512, (i * 47) % 640, 26, 4);
  }
  x.strokeStyle = 'rgba(255,255,255,0.65)'; x.lineWidth = 4;
  roundRect(x, 22, 22, 468, 596, 12); x.stroke();
  x.fillStyle = '#fff8e6'; x.textAlign = 'center';
  x.font = '900 58px Georgia, serif';
  x.fillText('CARDÁPIO', 256, 96);
  x.font = '400 34px Georgia, serif'; x.fillStyle = '#f4e3b2';
  x.fillText('— do Zé —', 256, 142);
  x.textAlign = 'left'; x.font = '400 37px Georgia, serif'; x.fillStyle = '#ffffff';
  const items = [
    ['Pastel da Cida', '8'], ['Bolinho de aipim', '10'],
    ['Torresmo crocante', '14'], ['Caldinho do dia', '9'],
    ['Suco da fruta', '7'], ['Açaí da casa', '15'],
    ['Café passado', '4'], ['Bolo de fubá', '6'],
  ];
  items.forEach(([name, price], i) => {
    const y = 212 + i * 52;
    x.fillText(name, 48, y);
    x.textAlign = 'right'; x.fillText(price, 464, y); x.textAlign = 'left';
    x.fillStyle = 'rgba(255,255,255,0.35)';
    x.fillText('. . . . . . . .', 330, y);
    x.fillStyle = '#ffffff';
  });
  x.textAlign = 'center'; x.font = 'italic 400 32px Georgia, serif'; x.fillStyle = '#f4e3b2';
  x.fillText('perdeu, capotou!', 256, 596);
  return tex(c);
}

const POSTERS = [
  { bg: '#b8432f', fg: '#fff3d6', title: 'SEXTA', lines: ['DO CAPOTE', 'mesa aberta', 'pra todo mundo'] },
  { bg: '#1f6f8b', fg: '#e8fbff', title: 'SINUCA', lines: ['DO NESTOR', 'desafie o mestre', 'se tiver coragem'] },
  { bg: '#e8b93c', fg: '#4a2c10', title: 'AÇAÍ', lines: ['DA CASA', 'geladinho', 'com granola'] },
  { bg: '#2e7d5b', fg: '#eafff2', title: '21', lines: ['NA MESA', 'chega perto', 'sem estourar'] },
];
export function posterTexture(i) {
  const p = POSTERS[i % POSTERS.length];
  const [c, x] = canvas(320, 440);
  x.fillStyle = p.bg; x.fillRect(0, 0, 320, 440);
  x.strokeStyle = p.fg; x.lineWidth = 6; roundRect(x, 16, 16, 288, 408, 10); x.stroke();
  x.fillStyle = p.fg; x.textAlign = 'center';
  x.beginPath(); x.arc(160, 118, 58, 0, 7); x.fill();
  x.fillStyle = p.bg; x.font = '900 52px system-ui, sans-serif'; x.textBaseline = 'middle';
  x.fillText(p.title.length > 3 ? 'C!' : p.title, 160, 122);
  x.fillStyle = p.fg;
  x.font = '900 54px system-ui, sans-serif';
  x.fillText(p.title, 160, 224);
  x.font = '700 34px system-ui, sans-serif';
  p.lines.forEach((l, j) => x.fillText(l, 160, 282 + j * 46));
  return tex(c);
}

export function skyTexture() {
  const [c, x] = canvas(64, 512);
  const g = x.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, '#2a7fd4'); g.addColorStop(0.45, '#6fc3ee');
  g.addColorStop(0.75, '#cdeffd'); g.addColorStop(1, '#fff3d6');
  x.fillStyle = g; x.fillRect(0, 0, 64, 512);
  return tex(c);
}

export function sandTexture() {
  const [c, x] = canvas(512, 512);
  const grad = x.createLinearGradient(0, 0, 512, 512);
  grad.addColorStop(0, '#f0dcab'); grad.addColorStop(1, '#e6cc92');
  x.fillStyle = grad; x.fillRect(0, 0, 512, 512);
  // ondulações suaves da areia + grão fino (sem padrão quadriculado)
  for (let i = 0; i < 46; i++) {
    x.strokeStyle = i % 2 ? 'rgba(196,158,92,0.20)' : 'rgba(255,246,220,0.22)';
    x.lineWidth = 5 + (i % 4) * 2;
    x.beginPath();
    for (let px = 0; px <= 512; px += 16) {
      const py = (i * 47) % 512 + Math.sin(px / 60 + i * 1.3) * 9;
      if (px === 0) x.moveTo(px, py); else x.lineTo(px, py);
    }
    x.stroke();
  }
  for (let i = 0; i < 9000; i++) {
    x.fillStyle = i % 3 ? 'rgba(190,150,80,0.28)' : 'rgba(255,250,230,0.42)';
    x.fillRect((i * 71) % 512, (i * 113) % 512, 2, 2);
  }
  const t = tex(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(9, 9);
  return t;
}

export function umbrellaTexture() {
  const [c, x] = canvas(512, 128);
  const cols = ['#e84a5f', '#fff6e0'];
  for (let i = 0; i < 12; i++) {
    x.fillStyle = cols[i % 2];
    x.fillRect((i * 512) / 12, 0, 512 / 12, 128);
  }
  const t = tex(c);
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

// ---------- Bolas de sinuca ----------
// v1.10.2: visual das bolas do standalone sinuca-capote-threejs (Daniel
// aprovou a mesa e as bolas de lá): cor sólida chapada e viva, círculo
// branco com número dos dois lados, branca lisa #f7f4ec, preta #151515,
// vermelha #c62f22 e azul #2456b8 exatas de lá; os demais matizes do
// conjunto bola 8 do Capotou na mesma saturação. Listradas (9-15)
// mantêm a faixa pra leitura lisas × listradas das regras daqui — lá o
// conjunto é vermelho/azul sólido (capote), regra que NÃO foi importada.
export const BALL_COLORS = [
  '#f7f4ec', '#f2b705', '#2456b8', '#c62f22', '#6d2fa0', '#ef6c12', '#128a43',
  '#8a2b2b', '#151515', '#f2b705', '#2456b8', '#c62f22', '#6d2fa0', '#ef6c12',
  '#128a43', '#8a2b2b',
];
const _ballCache = new Map();
export function ballTexture(id) {
  if (_ballCache.has(id)) return _ballCache.get(id);
  const [c, x] = canvas(512, 256);
  const col = BALL_COLORS[id] || '#cccccc';
  x.fillStyle = '#f7f4ec'; x.fillRect(0, 0, 512, 256);
  if (id > 8) {
    x.fillStyle = col; x.fillRect(0, 68, 512, 120);
  } else if (id > 0) {
    x.fillStyle = col; x.fillRect(0, 0, 512, 256);
  }
  if (id > 0) {
    for (const cx of [128, 384]) {
      x.fillStyle = '#f7f4ec';
      x.beginPath(); x.arc(cx, 128, 54, 0, 7); x.fill();
      x.fillStyle = '#151515';
      x.font = `bold ${id > 9 ? 62 : 72}px system-ui, sans-serif`;
      x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText(String(id), cx, 132);
    }
  }
  const t = tex(c);
  _ballCache.set(id, t);
  return t;
}

// ---------- Balão de fala ----------
export function speechTexture(text) {
  const [c, x] = canvas(512, 256);
  x.clearRect(0, 0, 512, 256);
  // quebra de linha simples
  x.font = '700 44px system-ui, sans-serif';
  const words = String(text).split(/\s+/);
  const lines = []; let line = '';
  for (const w of words) {
    if (x.measureText(`${line} ${w}`).width > 420 && line) { lines.push(line); line = w; }
    else line = line ? `${line} ${w}` : w;
    if (lines.length >= 2) break;
  }
  if (line && lines.length < 3) lines.push(line);
  const shown = lines.slice(0, 3);
  const bh = 62 + shown.length * 52;
  const by = 128 - bh / 2;
  x.fillStyle = 'rgba(255,253,245,0.97)';
  x.strokeStyle = '#3a2c1c'; x.lineWidth = 6;
  roundRect(x, 36, by, 440, bh, 34); x.fill(); x.stroke();
  // rabicho
  x.beginPath();
  x.moveTo(226, by + bh - 4); x.lineTo(256, by + bh + 34); x.lineTo(282, by + bh - 4);
  x.closePath(); x.fill();
  x.strokeStyle = '#3a2c1c';
  x.beginPath(); x.moveTo(226, by + bh - 2); x.lineTo(256, by + bh + 34); x.lineTo(282, by + bh - 2); x.stroke();
  x.fillStyle = '#2b2118'; x.textAlign = 'center'; x.textBaseline = 'middle';
  shown.forEach((l, i) => x.fillText(l, 256, by + 44 + i * 52));
  return tex(c);
}

// ---------- Ícones de emote (desenhados, sem emoji) ----------
export function emoteTexture(key) {
  const [c, x] = canvas(128, 128);
  x.clearRect(0, 0, 128, 128);
  x.translate(64, 64);
  if (key === 'coracao') {
    x.fillStyle = '#e84a6f';
    x.beginPath();
    x.moveTo(0, 38);
    x.bezierCurveTo(-52, 2, -34, -40, -12, -40);
    x.bezierCurveTo(-2, -40, 0, -30, 0, -24);
    x.bezierCurveTo(0, -30, 2, -40, 12, -40);
    x.bezierCurveTo(34, -40, 52, 2, 0, 38);
    x.fill();
  } else if (key === 'sono') {
    x.fillStyle = '#7fb0e0'; x.font = '900 62px system-ui, sans-serif';
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText('Z', -14, 14);
    x.font = '900 42px system-ui, sans-serif'; x.fillText('Z', 22, -18);
    x.font = '900 28px system-ui, sans-serif'; x.fillText('Z', 42, -40);
  } else if (key === 'brinde') {
    x.fillStyle = 'rgba(220,240,255,0.95)';
    x.beginPath(); x.moveTo(-38, -34); x.lineTo(-8, -34); x.lineTo(-13, 34); x.lineTo(-33, 34); x.closePath(); x.fill();
    x.beginPath(); x.moveTo(38, -34); x.lineTo(8, -34); x.lineTo(13, 34); x.lineTo(33, 34); x.closePath(); x.fill();
    x.fillStyle = '#f0a832';
    x.fillRect(-35, -16, 24, 46); x.fillRect(11, -16, 24, 46);
    x.fillStyle = '#fff6e0'; x.fillRect(-37, -26, 28, 12); x.fillRect(9, -26, 28, 12);
    x.strokeStyle = '#f4c542'; x.lineWidth = 5; x.lineCap = 'round';
    for (const [sx, sy] of [[0, -44], [-16, -36], [16, -36]]) {
      x.beginPath(); x.moveTo(sx, sy); x.lineTo(sx, sy - 12); x.stroke();
    }
  } else if (key === 'provocacao') {
    x.fillStyle = '#f4c542';
    x.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
      const r = i % 2 ? 20 : 46;
      const px = Math.cos(a) * r, py = Math.sin(a) * r;
      if (i === 0) x.moveTo(px, py); else x.lineTo(px, py);
    }
    x.closePath(); x.fill();
    x.fillStyle = '#7a3b10'; x.font = '900 44px system-ui, sans-serif';
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('!', 0, 3);
  } else if (key === 'palmas') {
    x.fillStyle = '#f0c8a8';
    for (const s of [-1, 1]) {
      x.save(); x.rotate(s * 0.35); x.translate(s * 20, 0);
      x.beginPath(); x.ellipse(0, 6, 17, 30, 0, 0, 7); x.fill();
      for (let f = 0; f < 4; f++) {
        x.beginPath(); x.ellipse(-12 + f * 8, -28, 4.5, 13, 0, 0, 7); x.fill();
      }
      x.restore();
    }
    x.strokeStyle = '#37c8b4'; x.lineWidth = 5; x.lineCap = 'round';
    for (const sx of [-44, 0, 44]) {
      x.beginPath(); x.moveTo(sx, -40); x.lineTo(sx, -54); x.stroke();
    }
  } else if (key === 'blefe') {
    x.fillStyle = '#552f92'; x.beginPath(); x.arc(0, 0, 47, 0, 7); x.fill();
    x.strokeStyle = '#2a1608'; x.lineWidth = 5; x.stroke();
    x.fillStyle = '#fff6e0'; x.font = '900 44px system-ui, sans-serif';
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('?', 0, 3);
  } else if (key === 'calma') {
    x.fillStyle = '#37c8b4'; x.beginPath(); x.arc(0, 0, 47, 0, 7); x.fill();
    x.strokeStyle = '#17603a'; x.lineWidth = 5; x.stroke();
    x.strokeStyle = '#0d3d33'; x.lineWidth = 6; x.lineCap = 'round';
    x.beginPath(); x.arc(-17, -8, 10, Math.PI * 0.15, Math.PI * 0.85); x.stroke();
    x.beginPath(); x.arc(17, -8, 10, Math.PI * 0.15, Math.PI * 0.85); x.stroke();
    x.beginPath(); x.arc(0, 14, 16, Math.PI * 0.2, Math.PI * 0.8); x.stroke();
  } else if (key === 'vem') {
    x.fillStyle = '#ff8c42'; x.beginPath(); x.arc(0, 0, 47, 0, 7); x.fill();
    x.strokeStyle = '#a64a08'; x.lineWidth = 5; x.stroke();
    x.fillStyle = '#fff6e0'; x.font = '900 30px system-ui, sans-serif';
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('VEM!', 0, 3);
  } else if (key === 'trofeu') {
    x.fillStyle = '#f4c542';
    x.beginPath(); x.moveTo(-30, -42); x.lineTo(30, -42); x.lineTo(24, 2);
    x.quadraticCurveTo(0, 22, -24, 2); x.closePath(); x.fill();
    x.strokeStyle = '#a96f10'; x.lineWidth = 6;
    x.beginPath(); x.arc(-36, -24, 13, Math.PI * 0.5, Math.PI * 1.6); x.stroke();
    x.beginPath(); x.arc(36, -24, 13, Math.PI * 1.4, Math.PI * 0.5, true); x.stroke();
    x.fillStyle = '#a96f10'; x.fillRect(-6, 16, 12, 18); x.fillRect(-24, 34, 48, 9);
  } else if (key === 'rei') {
    x.fillStyle = '#f4c542';
    x.beginPath();
    x.moveTo(-44, 30); x.lineTo(-44, -16); x.lineTo(-22, 8); x.lineTo(0, -36);
    x.lineTo(22, 8); x.lineTo(44, -16); x.lineTo(44, 30); x.closePath(); x.fill();
    x.fillStyle = '#a96f10'; x.fillRect(-44, 30, 88, 10);
    x.fillStyle = '#e84a6f';
    for (const px of [-44, 0, 44]) { x.beginPath(); x.arc(px, px === 0 ? -42 : -22, 8, 0, 7); x.fill(); }
  } else if (key === 'festa') {
    const cols = ['#e84a5f', '#f4c542', '#37c8b4', '#ff8c42', '#c63d9e'];
    for (let i = 0; i < 26; i++) {
      x.fillStyle = cols[i % cols.length];
      x.save();
      x.translate(-48 + (i * 37) % 96, -48 + (i * 53) % 96);
      x.rotate(i * 0.9); x.fillRect(-7, -2.5, 14, 5);
      x.restore();
    }
  } else if (key === 'risada') { // gargalhada escrita + estrelas
    x.fillStyle = '#ffd23c';
    x.beginPath(); x.arc(0, 0, 47, 0, 7); x.fill();
    x.strokeStyle = '#e8a812'; x.lineWidth = 5; x.stroke();
    x.fillStyle = '#7a3b10';
    x.font = '900 40px system-ui, sans-serif';
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.save(); x.rotate(-0.12); x.fillText('HA!', 0, 3); x.restore();
    x.fillStyle = '#37c8b4';
    for (const [sx, sy] of [[-50, -34], [50, -30], [-54, 26], [54, 30]]) {
      x.beginPath(); x.arc(sx, sy, 6, 0, 7); x.fill();
    }
  } else {
    throw new Error(`emote desconhecido: ${key}`);
  }
  return tex(c);
}

// ---------- Feltro de sinuca (tecido) ----------
let _feltCache = null;
export function feltMaps() {
  if (_feltCache) return _feltCache;
  const [c, x] = canvas(512, 512);
  x.fillStyle = '#f4f4f0'; x.fillRect(0, 0, 512, 512);
  // trama do tecido: fios cruzados + fibras + desgaste sutil em manchas
  for (let i = 0; i < 512; i += 2) {
    x.fillStyle = `rgba(0,0,0,${0.045 + (i % 4 === 0 ? 0.05 : 0)})`;
    x.fillRect(i, 0, 1, 512);
    x.fillRect(0, i, 512, 1);
  }
  for (let i = 0; i < 9000; i++) {
    const px = (i * 73) % 512, py = (i * 149) % 512;
    x.fillStyle = i % 2 ? 'rgba(255,255,255,0.13)' : 'rgba(0,0,0,0.09)';
    x.fillRect(px, py, 3, 1);
  }
  for (let i = 0; i < 34; i++) {
    x.fillStyle = 'rgba(255,255,255,0.045)';
    x.beginPath();
    x.ellipse((i * 113) % 512, (i * 167) % 512, 42 + (i % 4) * 20, 16 + (i % 3) * 9, i * 0.9, 0, 7);
    x.fill();
  }
  const map = tex(c);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  const normalMap = normalFromHeight(256, (u, v) =>
    0.5 + 0.32 * Math.sin(u * Math.PI * 128) * Math.sin(v * Math.PI * 128)
    + hashNoise(Math.floor(u * 160), Math.floor(v * 160), 23) * 0.18, 0.85);
  const roughnessMap = roughnessFromFn(128, (u, v) =>
    0.94 + hashNoise(Math.floor(u * 26), Math.floor(v * 26), 29) * 0.06);
  _feltCache = { map, normalMap, roughnessMap };
  return _feltCache;
}
export function feltTexture() { return feltMaps().map; }

// ---------- Madeira com veios ----------
const _woodCache = new Map();
export function woodMaps(base = '#8a5a34', dark = '#5f3c20') {
  const cacheKey = base + '|' + dark;
  if (_woodCache.has(cacheKey)) return _woodCache.get(cacheKey);
  const [c, x] = canvas(512, 512);
  const grad = x.createLinearGradient(0, 0, 512, 0);
  grad.addColorStop(0, base); grad.addColorStop(0.5, '#9c6a3e'); grad.addColorStop(1, base);
  x.fillStyle = grad; x.fillRect(0, 0, 512, 512);
  // veios: faixas onduladas de tons + linhas finas escuras + poros
  for (let i = 0; i < 90; i++) {
    const y0 = (i * 37) % 512;
    x.strokeStyle = i % 3 ? 'rgba(60,36,16,0.30)' : dark;
    x.lineWidth = 1 + (i % 4) * 0.9;
    x.beginPath();
    for (let px = 0; px <= 512; px += 8) {
      const py = y0 + Math.sin(px / 46 + i * 1.7) * 4.5 + Math.sin(px / 13 + i) * 1.2;
      if (px === 0) x.moveTo(px, py); else x.lineTo(px, py);
    }
    x.stroke();
  }
  for (let i = 0; i < 40; i++) {
    x.fillStyle = 'rgba(255,214,160,0.06)';
    x.beginPath();
    x.ellipse((i * 97) % 512, (i * 61) % 512, 60, 4, 0, 0, 7); x.fill();
  }
  for (let i = 0; i < 7; i++) {
    const kx = (i * 61 + 30) % 512, ky = (i * 97 + 40) % 512;
    x.strokeStyle = 'rgba(50,30,12,0.6)';
    for (let r = 3; r < 16; r += 3) {
      x.beginPath(); x.ellipse(kx, ky, r * 1.7, r, 0.3, 0, 7); x.stroke();
    }
    x.fillStyle = 'rgba(40,22,8,0.75)';
    x.beginPath(); x.ellipse(kx, ky, 4.5, 3, 0.3, 0, 7); x.fill();
  }
  const map = tex(c);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  const normalMap = normalFromHeight(256, (u, v) =>
    0.5 + Math.sin((v * 512 + Math.sin(u * 30) * 6) * 0.42) * 0.16
    + hashNoise(Math.floor(u * 120), Math.floor(v * 120), 31) * 0.06, 1.15);
  // verniz gasto: brilho varia com o veio (áspero nos sulcos)
  const roughnessMap = roughnessFromFn(256, (u, v) =>
    0.34 + 0.22 * (0.5 + 0.5 * Math.sin((v * 512 + Math.sin(u * 30) * 6) * 0.42))
    + hashNoise(Math.floor(u * 40), Math.floor(v * 40), 37) * 0.12);
  const set = { map, normalMap, roughnessMap };
  _woodCache.set(cacheKey, set);
  return set;
}
export function woodTexture(base = '#8a5a34', dark = '#5f3c20') {
  return woodMaps(base, dark).map;
}

// ---------- Madeira da mesa de sinuca (standalone, v1.10.2) ----------
// Porte fiel do materialPBR(cor, 'couro', 0.55) do sinuca-capote-threejs
// (src/texturas.js de lá): canvas 64x64, ruído semeado (LCG seed 7),
// grão n = sin(x*0,35)*sin(y*0,4)*0,3 + ruído*0,7, albedo = cor *
// (0,82 + n*0,36) com os componentes lineares de THREE.Color, normal
// do grão (força 1,6) e roughness 0,55 ± 0,125 pelo mesmo grão.
// A mesa clássica usa 0x5a3a20 exato de lá; a rústica (cosmético) usa o
// mesmo algoritmo numa madeira clara pra continuar trocando de verdade.
const _poolWoodCache = new Map();
export function poolWoodMaps(corHex = 0x5a3a20) {
  if (_poolWoodCache.has(corHex)) return _poolWoodCache.get(corHex);
  const size = 64;
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const cor = new THREE.Color(corHex);
  const [alb, actx] = canvas(size, size);
  const altura = new Float32Array(size * size);
  const [rough, rctx] = canvas(size, size);
  const rimg = rctx.createImageData(size, size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const n = Math.sin(x * 0.35) * Math.sin(y * 0.4) * 0.3
      + (rnd() * 0.5 + rnd() * 0.5) * 0.7;
    altura[y * size + x] = n;
    const luz = 0.82 + n * 0.36;
    actx.fillStyle = `rgb(${Math.min(255, cor.r * 255 * luz)},${Math.min(255, cor.g * 255 * luz)},${Math.min(255, cor.b * 255 * luz)})`;
    actx.fillRect(x, y, 1, 1);
    const rv = Math.max(0, Math.min(255, (0.55 + (n - 0.5) * 0.25) * 255));
    const i = (y * size + x) * 4;
    rimg.data[i] = rimg.data[i + 1] = rimg.data[i + 2] = rv; rimg.data[i + 3] = 255;
  }
  rctx.putImageData(rimg, 0, 0);
  const map = tex(alb);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  const normalMap = normalFromHeight(size,
    (u, v) => altura[Math.floor(v * size) * size + Math.floor(u * size)], 1.6);
  const roughnessMap = tex(rough, { srgb: false });
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  const set = { map, normalMap, roughnessMap };
  _poolWoodCache.set(corHex, set);
  return set;
}

// ---------- Ambiente procedural p/ reflexo nas bolas (cube map leve) ----------
export function envCubeTexture() {
  const faces = [];
  for (let f = 0; f < 6; f++) {
    const [c, x] = canvas(64, 64);
    const grad = x.createLinearGradient(0, 0, 0, 64);
    if (f === 2) { grad.addColorStop(0, '#fff3d0'); grad.addColorStop(1, '#c9a15e'); }
    else if (f === 3) { grad.addColorStop(0, '#1e7a4a'); grad.addColorStop(1, '#0d3d24'); }
    else {
      grad.addColorStop(0, '#6e4a2a');
      grad.addColorStop(0.55, '#3a2818');
      grad.addColorStop(1, '#1e7a4a');
    }
    x.fillStyle = grad; x.fillRect(0, 0, 64, 64);
    // janela/luminária brilhante pra dar o ponto de reflexo
    x.fillStyle = 'rgba(255,244,200,0.95)';
    x.beginPath(); x.arc(20 + f * 5, 16, 7, 0, 7); x.fill();
    faces.push(c);
  }
  const t = new THREE.CubeTexture(faces);
  t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}
