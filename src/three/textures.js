// Texturas desenhadas por canvas — nenhum arquivo externo.
// Identidade visual própria do Capotou! (nada de outro jogo).
import * as THREE from 'three';

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}
function tex(c, { srgb = true } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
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
  espadas: { glyph: '♠', color: '#23272e', name: 'Espadas' },
  copas: { glyph: '♥', color: '#c62f3b', name: 'Copas' },
  ouros: { glyph: '♦', color: '#c62f3b', name: 'Ouros' },
  paus: { glyph: '♣', color: '#23272e', name: 'Paus' },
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

const SPECIAL_ART = {
  capote: { label: 'CAPOTE!', color: '#7b2d8b', accent: '#f4c542' },
  coringa: { label: 'CORINGA', color: '#b03a8c', accent: '#37c8b4' },
  vira: { label: 'VIRA', color: '#1f6f8b', accent: '#f4c542' },
  manilha: { label: 'MANILHA', color: '#8b1f2d', accent: '#f4c542' },
};

export function cardFaceTexture(card) {
  const [c, x] = canvas(256, 384);
  const suit = suitOf(card);
  const rank = String(card.rank ?? '?').toUpperCase();
  const special = card.special ? String(card.special).toLowerCase() : null;
  // fundo
  x.fillStyle = '#fffdf5'; roundRect(x, 2, 2, 252, 380, 22); x.fill();
  x.strokeStyle = '#d8d2c2'; x.lineWidth = 3; roundRect(x, 4, 4, 248, 376, 20); x.stroke();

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
    // copo capotado (arte própria: copo virado derramando)
    x.save(); x.translate(128, 150); x.rotate(2.25);
    x.fillStyle = 'rgba(220,240,255,0.9)';
    x.beginPath(); x.moveTo(-34, -52); x.lineTo(34, -52); x.lineTo(26, 52); x.lineTo(-26, 52); x.closePath(); x.fill();
    x.fillStyle = '#f0a832';
    x.beginPath(); x.moveTo(-30, -20); x.lineTo(30, -20); x.lineTo(26, 48); x.lineTo(-26, 48); x.closePath(); x.fill();
    x.fillStyle = '#fff6e0'; x.fillRect(-32, -34, 64, 16);
    x.restore();
    x.fillStyle = art.accent;
    for (const [dx, dy, r] of [[-58, 66, 7], [62, 52, 9], [44, 96, 6], [-40, 108, 5]]) {
      x.beginPath(); x.arc(128 + dx, 120 + dy, r, 0, 7); x.fill();
    }
    x.fillStyle = '#ffffff';
    x.font = '900 40px system-ui, sans-serif';
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(art.label, 128, 312);
    x.font = '700 30px system-ui, sans-serif'; x.fillStyle = art.accent;
    x.fillText(`${rank} ${suit.glyph}`, 128, 48);
    return tex(c);
  }

  const col = suit.color;
  x.fillStyle = col; x.textAlign = 'center'; x.textBaseline = 'middle';
  // cantos
  for (const flip of [false, true]) {
    x.save();
    if (flip) { x.translate(256, 384); x.rotate(Math.PI); }
    x.font = '900 46px system-ui, sans-serif';
    x.fillText(rank, 36, 40);
    x.font = '40px system-ui, sans-serif';
    x.fillText(suit.glyph, 36, 84);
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
    x.fillStyle = '#ffffff'; x.font = '64px system-ui, sans-serif';
    x.fillText(suit.glyph, 128, 205);
    x.font = '900 30px system-ui, sans-serif';
    x.fillText(rank === 'K' ? 'REI' : rank === 'Q' ? 'DAMA' : 'VALETE', 128, 316);
  } else if (rank === 'A') {
    x.font = '190px system-ui, sans-serif';
    x.fillText(suit.glyph, 128, 196);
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
    x.font = '62px system-ui, sans-serif';
    for (const [sx, sy] of spots) x.fillText(suit.glyph, 128 + sx * 52, 192 + sy * 104);
  }
  return tex(c);
}

export const CARD_BACKS = ['classico', 'vermelho', 'dourado', 'praia', 'azulejo', 'neon', 'junina'];
export function cardBackTexture(style = 'classico') {
  const [c, x] = canvas(256, 384);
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
    x.fillStyle = '#fff6e0'; x.beginPath(); x.arc(128, 192, 52, 0, 7); x.fill();
    x.fillStyle = '#a81f2d'; x.font = '900 30px system-ui, sans-serif'; x.textAlign = 'center';
    x.fillText('C!', 128, 204);
  } else {
    throw new Error(`verso de carta desconhecido: ${style}`);
  }
  x.restore();
  return tex(c);
}

// ---------- Rosto ----------
export function faceTexture(member) {
  const [c, x] = canvas(256, 256);
  x.clearRect(0, 0, 256, 256);
  const ink = '#26201c';
  // sobrancelhas
  x.strokeStyle = ink; x.lineWidth = 9; x.lineCap = 'round';
  x.beginPath(); x.moveTo(58, 92); x.quadraticCurveTo(84, 80, 108, 90); x.stroke();
  x.beginPath(); x.moveTo(148, 90); x.quadraticCurveTo(172, 80, 198, 92); x.stroke();
  // olhos
  x.fillStyle = '#ffffff';
  x.beginPath(); x.ellipse(83, 118, 19, 14, 0, 0, 7); x.fill();
  x.beginPath(); x.ellipse(173, 118, 19, 14, 0, 0, 7); x.fill();
  x.fillStyle = ink;
  x.beginPath(); x.arc(86, 119, 10, 0, 7); x.fill();
  x.beginPath(); x.arc(170, 119, 10, 0, 7); x.fill();
  x.fillStyle = '#fff';
  x.beginPath(); x.arc(89, 116, 3, 0, 7); x.arc(173, 116, 3, 0, 7); x.fill();
  // nariz
  x.strokeStyle = 'rgba(90,55,30,0.75)'; x.lineWidth = 6;
  x.beginPath(); x.moveTo(128, 124); x.quadraticCurveTo(138, 146, 126, 154); x.stroke();
  // bochechas
  x.fillStyle = 'rgba(232,110,90,0.35)';
  x.beginPath(); x.ellipse(56, 158, 20, 12, 0, 0, 7); x.fill();
  x.beginPath(); x.ellipse(200, 158, 20, 12, 0, 0, 7); x.fill();
  if (member.beard) {
    x.fillStyle = member.hair.color;
    x.beginPath();
    x.moveTo(44, 132);
    x.quadraticCurveTo(50, 238, 128, 246);
    x.quadraticCurveTo(206, 238, 212, 132);
    x.quadraticCurveTo(186, 188, 128, 192);
    x.quadraticCurveTo(70, 188, 44, 132);
    x.fill();
    // boca dentro da barba
    x.strokeStyle = '#7a3b2e'; x.lineWidth = 8;
    x.beginPath(); x.arc(128, 184, 20, 0.3, Math.PI - 0.3); x.stroke();
  } else {
    x.strokeStyle = '#8a4632'; x.lineWidth = 9;
    x.beginPath(); x.arc(128, 168, 30, 0.35, Math.PI - 0.35); x.stroke();
    x.fillStyle = '#ffffff';
    x.beginPath(); x.arc(128, 172, 24, 0.45, Math.PI - 0.45); x.lineTo(128, 172); x.fill();
  }
  if (member.glasses) {
    x.strokeStyle = '#2b2b33'; x.lineWidth = 8;
    roundRect(x, 48, 96, 72, 52, 16); x.stroke();
    roundRect(x, 136, 96, 72, 52, 16); x.stroke();
    x.beginPath(); x.moveTo(120, 112); x.lineTo(136, 112); x.stroke();
    x.beginPath(); x.moveTo(48, 108); x.lineTo(22, 100); x.stroke();
    x.beginPath(); x.moveTo(208, 108); x.lineTo(234, 100); x.stroke();
  }
  const t = tex(c);
  return t;
}

// ---------- Ambiente ----------
export function floorTexture() {
  const [c, x] = canvas(512, 512);
  x.fillStyle = '#8a5a34'; x.fillRect(0, 0, 512, 512);
  const rows = 6;
  for (let r = 0; r < rows; r++) {
    const y = (r * 512) / rows;
    const tone = ['#96653c', '#7e512c', '#8f5f36', '#85562f'][r % 4];
    x.fillStyle = tone; x.fillRect(0, y, 512, 512 / rows - 3);
    x.strokeStyle = 'rgba(60,35,15,0.16)'; x.lineWidth = 2;
    for (let i = 0; i < 7; i++) {
      const gy = y + 10 + ((r * 37 + i * 53) % 60);
      x.beginPath(); x.moveTo(0, gy);
      x.bezierCurveTo(150, gy + 4, 340, gy - 4, 512, gy + 2); x.stroke();
    }
    x.fillStyle = 'rgba(40,22,8,0.8)';
    x.fillRect((r * 197) % 512, y, 4, 512 / rows - 3);
  }
  const t = tex(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(4, 3);
  return t;
}

export function tileTexture() {
  const [c, x] = canvas(256, 256);
  x.fillStyle = '#e9f0e8'; x.fillRect(0, 0, 256, 256);
  const n = 4, s = 256 / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const cx = i * s + s / 2, cy = j * s + s / 2;
    x.strokeStyle = '#b9c8ba'; x.lineWidth = 3;
    x.strokeRect(i * s + 2, j * s + 2, s - 4, s - 4);
    x.fillStyle = (i + j) % 2 ? '#2e7d5b' : '#2a6ea8';
    x.save(); x.translate(cx, cy); x.rotate(Math.PI / 4);
    x.fillRect(-13, -13, 26, 26); x.restore();
    x.fillStyle = '#e9f0e8'; x.beginPath(); x.arc(cx, cy, 6, 0, 7); x.fill();
  }
  const t = tex(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export function wallTexture() {
  const [c, x] = canvas(256, 256);
  x.fillStyle = '#e8d9b8'; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) {
    x.fillStyle = `rgba(${150 + (i * 37) % 60},${115 + (i * 53) % 45},70,0.05)`;
    x.fillRect((i * 97) % 256, (i * 61) % 256, 5, 5);
  }
  const t = tex(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(6, 2);
  return t;
}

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
  const [c, x] = canvas(256, 256);
  x.fillStyle = '#eed9a4'; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1600; i++) {
    x.fillStyle = i % 3 ? 'rgba(190,150,80,0.35)' : 'rgba(255,250,230,0.5)';
    x.fillRect((i * 71) % 256, (i * 113) % 256, 3, 3);
  }
  const t = tex(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(10, 10);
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
export const BALL_COLORS = [
  '#ffffff', '#f4c542', '#2a5fa8', '#d23b3b', '#6b3fa0', '#ef7d2a', '#1f7a4d',
  '#8b2f2f', '#1c1c22', '#f4c542', '#2a5fa8', '#d23b3b', '#6b3fa0', '#ef7d2a',
  '#1f7a4d', '#8b2f2f',
];
export function ballTexture(id) {
  const [c, x] = canvas(256, 128);
  const col = BALL_COLORS[id] || '#cccccc';
  x.fillStyle = '#fdfdf8'; x.fillRect(0, 0, 256, 128);
  if (id > 8) { x.fillStyle = col; x.fillRect(0, 34, 256, 60); }
  else if (id > 0) { x.fillStyle = col; x.fillRect(0, 0, 256, 128); }
  if (id > 0) {
    for (const cx of [64, 192]) {
      x.fillStyle = '#ffffff'; x.beginPath(); x.arc(cx, 64, 27, 0, 7); x.fill();
      x.fillStyle = '#1c1c22'; x.font = '900 34px system-ui, sans-serif';
      x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText(String(id), cx, 66);
    }
  } else {
    x.fillStyle = '#d23b3b';
    for (const cx of [64, 192]) { x.beginPath(); x.arc(cx, 64, 7, 0, 7); x.fill(); }
  }
  return tex(c);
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
export function feltTexture() {
  const [c, x] = canvas(256, 256);
  x.fillStyle = '#f2f2f2'; x.fillRect(0, 0, 256, 256);
  // trama do tecido: linhas finas cruzadas + ruído de fibras
  for (let i = 0; i < 256; i += 2) {
    x.fillStyle = `rgba(0,0,0,${0.05 + (i % 4 === 0 ? 0.05 : 0)})`;
    x.fillRect(i, 0, 1, 256);
    x.fillRect(0, i, 256, 1);
  }
  for (let i = 0; i < 2600; i++) {
    const px = (i * 73) % 256, py = (i * 149) % 256;
    x.fillStyle = i % 2 ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.08)';
    x.fillRect(px, py, 2, 1);
  }
  const t = tex(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// ---------- Madeira com veios ----------
export function woodTexture(base = '#8a5a34', dark = '#5f3c20') {
  const [c, x] = canvas(256, 256);
  x.fillStyle = base; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 46; i++) {
    const y0 = (i * 37) % 256;
    x.strokeStyle = i % 3 ? 'rgba(60,36,16,0.35)' : dark;
    x.lineWidth = 1 + (i % 4);
    x.beginPath();
    for (let px = 0; px <= 256; px += 8) {
      const py = y0 + Math.sin(px / 34 + i * 1.7) * 3.2;
      if (px === 0) x.moveTo(px, py); else x.lineTo(px, py);
    }
    x.stroke();
  }
  for (let i = 0; i < 5; i++) {
    const kx = (i * 61 + 30) % 256, ky = (i * 97 + 40) % 256;
    x.strokeStyle = 'rgba(50,30,12,0.6)';
    for (let r = 3; r < 13; r += 3) {
      x.beginPath(); x.ellipse(kx, ky, r * 1.6, r, 0.3, 0, 7); x.stroke();
    }
  }
  const t = tex(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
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
