// Preview dos GLB de assets/personagens/ em T-pose (fundo neutro, luz uniforme).
// Uso: node ferramentas/preview-personagens-glb.mjs [id ...]
// Saída: capturas-3d/personagens-glb/preview-<id>.png
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join, extname, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { homedir } from 'node:os';
import { chromium } from 'playwright-core';
import { ARCHETYPES } from '../src/three/archetypes.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'capturas-3d', 'personagens-glb');
const MIME = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.glb': 'model/gltf-binary', '.html': 'text/html', '.json': 'application/json' };

const PAGE = `<!doctype html><html><head><meta charset="utf-8">
<style>html,body{margin:0;height:100%;background:#d9d9d9}canvas{display:block}</style>
<script type="importmap">{"imports":{
  "three":"/node_modules/three/build/three.module.js",
  "three/addons/":"/node_modules/three/examples/jsm/"
}}</script></head><body>
<script type="module">
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const model = new URLSearchParams(location.search).get('model');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(innerWidth, innerHeight);
renderer.setPixelRatio(1);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xd9d9d9);
scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8a8a, 1.15));
const key = new THREE.DirectionalLight(0xffffff, 2.0);
key.position.set(1.6, 2.6, 2.4);
key.castShadow = true;
key.shadow.mapSize.set(1024, 1024);
key.shadow.camera.left = -1.4; key.shadow.camera.right = 1.4;
key.shadow.camera.top = 2.2; key.shadow.camera.bottom = -0.2;
key.shadow.radius = 4;
scene.add(key);
const fill = new THREE.DirectionalLight(0xdfe8ff, 0.55);
fill.position.set(-2.2, 1.2, 1.6);
scene.add(fill);
const rim = new THREE.DirectionalLight(0xffffff, 0.5);
rim.position.set(-0.6, 2.0, -2.4);
scene.add(rim);

const ground = new THREE.Mesh(
  new THREE.CircleGeometry(1.5, 48),
  new THREE.ShadowMaterial({ opacity: 0.22 }),
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);
const disc = new THREE.Mesh(
  new THREE.CircleGeometry(1.5, 48),
  new THREE.MeshStandardMaterial({ color: 0xc9c9c9, roughness: 1 }),
);
disc.rotation.x = -Math.PI / 2;
disc.position.y = -0.002;
disc.receiveShadow = true;
scene.add(disc);

try {
  const gltf = await new GLTFLoader().loadAsync('/assets/personagens/' + model + '.glb');
  gltf.scene.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; } });
  scene.add(gltf.scene);
  const box = new THREE.Box3().setFromObject(gltf.scene);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const camera = new THREE.PerspectiveCamera(32, innerWidth / innerHeight, 0.05, 50);
  const fitH = (size.y / 2) / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const fitW = (size.x / 2) / (Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect);
  const dist = Math.max(fitH, fitW) * 1.10;
  camera.position.set(center.x + dist * 0.16, center.y + dist * 0.07, center.z + dist);
  camera.lookAt(center.x, center.y, center.z);
  let tris = 0;
  gltf.scene.traverse((o) => {
    if (o.isMesh) tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3;
  });
  window.__info = {
    size: [size.x, size.y, size.z].map((v) => +v.toFixed(3)),
    minY: +box.min.y.toFixed(3), tris,
    bones: gltf.scene.getObjectByName('Hips') ? 'ok' : 'sem Hips',
  };
  for (let i = 0; i < 4; i++) {
    renderer.render(scene, camera);
    await new Promise((r) => requestAnimationFrame(r));
  }
  window.__ready = true;
} catch (err) {
  window.__error = String(err && err.stack || err);
}
</script></body></html>`;

async function main() {
  const ids = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(ARCHETYPES);
  await mkdir(OUT, { recursive: true });
  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      if (url.pathname === '/__preview') {
        res.writeHead(200, { 'content-type': 'text/html' });
        res.end(PAGE);
        return;
      }
      const path = normalize(join(ROOT, decodeURIComponent(url.pathname)));
      if (!path.startsWith(ROOT)) { res.writeHead(403); res.end(); return; }
      const data = await readFile(path);
      res.writeHead(200, { 'content-type': MIME[extname(path)] || 'application/octet-stream' });
      res.end(data);
    } catch {
      res.writeHead(404); res.end('not found');
    }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;

  const exe = join(homedir(), '.cache/ms-playwright/chromium-1148/chrome-linux/chrome');
  const browser = await chromium.launch({
    executablePath: existsSync(exe) ? exe : undefined,
    args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader'],
  });
  try {
    const page = await browser.newPage({ viewport: { width: 760, height: 960 } });
    page.on('console', (m) => { if (m.type() === 'error') console.error('[console]', m.text()); });
    page.on('pageerror', (e) => console.error('[pageerror]', e.message));
    for (const id of ids) {
      await page.goto(`http://127.0.0.1:${port}/__preview?model=${id}`, { waitUntil: 'load' });
      await page.waitForFunction(() => window.__ready || window.__error, null, { timeout: 30000 });
      const err = await page.evaluate(() => window.__error || null);
      if (err) throw new Error(`${id}: ${err}`);
      const info = await page.evaluate(() => window.__info);
      const file = join(OUT, `preview-${id}.png`);
      await page.screenshot({ path: file });
      console.log(`✓ preview-${id}.png`, JSON.stringify(info));
    }
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((err) => { console.error(err); process.exit(1); });
