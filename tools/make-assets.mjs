// City Empire — gera ícone e gráfico de destaque por código (Fase 4).
// Arte 100% própria, desenhada programaticamente: sem assets de terceiros.
// Uso: node tools/make-assets.mjs
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

// ---------- PNG mínimo (RGBA, sem dependências) ----------
const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
export function encodePng(width, height, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; ihdr[9] = 6; // 8 bits, RGBA
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0;
    rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ---------- Desenho ----------
function hex(h) {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 255];
}
class Canvas {
  constructor(w, h) { this.w = w; this.h = h; this.data = Buffer.alloc(w * h * 4); }
  set(x, y, color) {
    x = Math.round(x); y = Math.round(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 4;
    this.data[i] = color[0]; this.data[i + 1] = color[1];
    this.data[i + 2] = color[2]; this.data[i + 3] = color[3];
  }
  rect(x, y, w, h, color) {
    for (let yy = Math.floor(y); yy < y + h; yy++) {
      for (let xx = Math.floor(x); xx < x + w; xx++) this.set(xx, yy, color);
    }
  }
  gradient(top, bottom) {
    const a = hex(top), b = hex(bottom);
    for (let y = 0; y < this.h; y++) {
      const f = y / this.h;
      const c = [0, 1, 2].map((i) => Math.round(a[i] + (b[i] - a[i]) * f)).concat(255);
      this.rect(0, y, this.w, 1, c);
    }
  }
  circle(cx, cy, r, color) {
    for (let y = cy - r; y <= cy + r; y++) {
      for (let x = cx - r; x <= cx + r; x++) {
        if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) this.set(x, y, color);
      }
    }
  }
  polygon(points, color) {
    const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]);
    const minX = Math.floor(Math.min(...xs)), maxX = Math.ceil(Math.max(...xs));
    const minY = Math.floor(Math.min(...ys)), maxY = Math.ceil(Math.max(...ys));
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        let inside = false;
        for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
          const [xi, yi] = points[i], [xj, yj] = points[j];
          if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
        }
        if (inside) this.set(x, y, color);
      }
    }
  }
  // Prédio isométrico simples: base em losango, duas faces e telhado.
  building(cx, baseY, w, h, wall, roof) {
    const hw = w / 2, hh = w / 4;
    const top = [cx, baseY - hh], right = [cx + hw, baseY],
      bottom = [cx, baseY + hh], left = [cx - hw, baseY];
    this.polygon([[left[0], left[1] - h], [bottom[0], bottom[1] - h], bottom, left],
      hex(wall).map((v, i) => (i < 3 ? Math.round(v * 0.78) : v)));
    this.polygon([[bottom[0], bottom[1] - h], [right[0], right[1] - h], right, bottom], hex(wall));
    this.polygon([[top[0], top[1] - h], [right[0], right[1] - h],
      [bottom[0], bottom[1] - h], [left[0], left[1] - h]], hex(roof));
    // janelas
    const win = hex('#bfe3ff');
    const cols = Math.max(1, Math.floor(w / 46));
    const rows = Math.max(1, Math.floor(h / 52));
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const fx = (c + 0.5) / cols;
        const lx = left[0] + (bottom[0] - left[0]) * fx;
        const ly = left[1] + (bottom[1] - left[1]) * fx - h + 18 + r * 48;
        this.rect(lx - 5, ly, 10, 14, win);
        const rx = bottom[0] + (right[0] - bottom[0]) * fx;
        const ry = bottom[1] + (right[1] - bottom[1]) * fx - h + 18 + r * 48;
        this.rect(rx - 5, ry, 10, 14, win);
      }
    }
  }
  tree(cx, baseY, s) {
    this.rect(cx - 3 * s, baseY - 16 * s, 6 * s, 16 * s, hex('#8a5a33'));
    this.circle(cx, baseY - 30 * s, 17 * s, hex('#2f9e44'));
    this.circle(cx - 11 * s, baseY - 20 * s, 12 * s, hex('#40c057'));
    this.circle(cx + 11 * s, baseY - 20 * s, 12 * s, hex('#37b24d'));
  }
  // Cola outro canvas por cima (usado no ícone maskable do PWA).
  blit(other, offsetX, offsetY) {
    for (let y = 0; y < other.h; y++) {
      for (let x = 0; x < other.w; x++) {
        const i = (y * other.w + x) * 4;
        this.set(offsetX + x, offsetY + y,
          [other.data[i], other.data[i + 1], other.data[i + 2], other.data[i + 3]]);
      }
    }
  }
}

function drawCity(cv, scale = 1) {
  cv.gradient('#4dabf7', '#b8ecb0');
  // sol e nuvens
  cv.circle(cv.w * 0.82, cv.h * 0.16, 34 * scale, hex('#ffd43b'));
  for (const [x, y, r] of [[0.18, 0.14, 26], [0.24, 0.16, 19], [0.62, 0.1, 21]]) {
    cv.circle(cv.w * x, cv.h * y, r * scale, hex('#ffffff'));
  }
  // terreno isométrico
  const gy = cv.h * 0.78;
  cv.polygon([[cv.w * 0.5, gy - cv.h * 0.2], [cv.w * 0.98, gy], [cv.w * 0.5, gy + cv.h * 0.2], [cv.w * 0.02, gy]],
    hex('#71cf4e'));
  cv.polygon([[cv.w * 0.5, gy - cv.h * 0.13], [cv.w * 0.82, gy], [cv.w * 0.5, gy + cv.h * 0.13], [cv.w * 0.18, gy]],
    hex('#7ed957'));
  // prédios (de trás para frente)
  cv.building(cv.w * 0.3, gy - cv.h * 0.05, 120 * scale, 150 * scale, '#dbe4ff', '#4c6ef5');
  cv.building(cv.w * 0.7, gy - cv.h * 0.05, 120 * scale, 185 * scale, '#e5dbff', '#7048e8');
  cv.building(cv.w * 0.5, gy + cv.h * 0.02, 190 * scale, 210 * scale, '#f4e3c1', '#3b6ea5');
  // cúpula da prefeitura + bandeira
  cv.circle(cv.w * 0.5, gy + cv.h * 0.02 - 210 * scale - 8 * scale, 34 * scale, hex('#74c0fc'));
  cv.rect(cv.w * 0.5 - 2 * scale, gy - 210 * scale - 78 * scale, 4 * scale, 42 * scale, hex('#5a4632'));
  cv.polygon([[cv.w * 0.5, gy - 210 * scale - 78 * scale],
    [cv.w * 0.5 + 34 * scale, gy - 210 * scale - 68 * scale],
    [cv.w * 0.5, gy - 210 * scale - 56 * scale]], hex('#ffd43b'));
  cv.building(cv.w * 0.24, gy + cv.h * 0.09, 105 * scale, 78 * scale, '#ffe3b3', '#e2603f');
  cv.building(cv.w * 0.76, gy + cv.h * 0.09, 105 * scale, 92 * scale, '#d7f0ff', '#2e9e6b');
  cv.tree(cv.w * 0.1, gy + cv.h * 0.1, 1.2 * scale);
  cv.tree(cv.w * 0.9, gy + cv.h * 0.1, 1.2 * scale);
  cv.tree(cv.w * 0.62, gy + cv.h * 0.15, 0.9 * scale);
}

function save(cv, path) {
  writeFileSync(path, encodePng(cv.w, cv.h, cv.data));
  console.log('asset:', path, `${cv.w}x${cv.h}`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  mkdirSync(join(root, 'store'), { recursive: true });
  mkdirSync(join(root, 'assets'), { recursive: true });
  const icon = new Canvas(512, 512); drawCity(icon, 1);
  save(icon, join(root, 'store', 'icone-512.png'));
  save(icon, join(root, 'assets', 'icon-512.png'));
  const icon192 = new Canvas(192, 192); drawCity(icon192, 0.375);
  save(icon192, join(root, 'assets', 'icon-192.png'));
  // Fase 7 (PWA): ícone maskable com zona segura (arte em ~80% do centro
  // sobre fundo sólido) e apple-touch-icon 180×180.
  const maskable = new Canvas(512, 512);
  maskable.gradient('#4dabf7', '#1971c2');
  const inner = new Canvas(410, 410); drawCity(inner, 410 / 512);
  maskable.blit(inner, 51, 51);
  save(maskable, join(root, 'assets', 'icon-maskable-512.png'));
  const apple = new Canvas(180, 180); drawCity(apple, 180 / 512);
  save(apple, join(root, 'assets', 'apple-touch-icon.png'));
  const feature = new Canvas(1024, 500); drawCity(feature, 1.15);
  save(feature, join(root, 'store', 'grafico-destaque-1024x500.png'));
}
