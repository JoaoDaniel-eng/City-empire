// Cena 3D do Capotou! Boteco Mobile — boteco detalhado + quintal-praia,
// personagens low-poly próprios, cartas em leque, sinuca 3D.
// Sem arquivos externos: toda textura é desenhada por canvas (textures.js).
//
// MAPEAMENTO DA SINUCA (lógica -> 3D):
//   lógica: mesa W=100, H=200; x em [-50,50], y em [-100,100]
//   3D:     feltro de 1.14 x 2.28 m centrado em POOL_CENTER
//   x3d = cx + (x/50) * 0.57      z3d = cz + (y/100) * 1.14
//   (y positivo da lógica = lado do jogador/câmera, +z no 3D)
//   poolAim(x, y, angle): x,y = posição da branca na lógica;
//   angle em radianos na lógica (dx=cos, dy=sin). Bola id 0 = branca.
//
// ÍNDICES: seatPlayers(ids) define os assentos 0..n-1 (sentido horário a
// partir da esquerda do jogador). -1 = jogador (câmera). O adversário do
// 21 (seatOpponent) responde pelo índice n (logo após os assentos da mesa)
// e também pelo índice 0 quando o modo de câmera é 'vinteum'.
import * as THREE from 'three';
import { CAST } from './cast.js';
import {
  cardFaceTexture, cardBackTexture, faceTexture, floorTexture, tileTexture,
  wallTexture, neonTexture, chalkboardTexture, posterTexture, skyTexture,
  sandTexture, umbrellaTexture, ballTexture, speechTexture, emoteTexture,
} from './textures.js';

const TABLE = { x: 0, z: 1.0, r: 1.12, topY: 0.80 };          // mesa redonda de cartas
const VINTEUM = { x: -4.6, z: 3.05, topY: 0.78 };               // mesinha do 21
const POOL = { x: 4.9, z: 0.15, w: 1.14, l: 2.28, topY: 0.84 }; // sinuca
const BALL_R = 0.033;
const FELTS = { verde: 0x1e6e46, vinho: 0x6e1e2e, azul: 0x1e4a7a, roxo: 0x4a2a6e, preto: 0x23262b };
export const FELT_COLORS = Object.keys(FELTS);
export const CARD_BACK_STYLES = ['classico', 'azulejo', 'neon', 'junina'];
const easeOut = (k) => 1 - Math.pow(1 - k, 3);
const easeInOut = (k) => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, k) => a + (b - a) * k;

export class BotecoWorld {
  constructor(canvas, { onFps } = {}) {
    this.canvas = canvas;
    this.onFps = onFps || null;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x1a120c);
    this.camera = new THREE.PerspectiveCamera(66, 0.5, 0.05, 120);
    this.camera.position.set(0, 1.7, 4.6);
    this.scene.add(this.camera);

    this.clock = new THREE.Clock();
    this.time = 0;
    this.fps = 45; this._fpsFrames = 0; this._fpsTimer = 0;
    this.quality = 'auto'; this._autoTier = 'media'; this._autoTimer = 0; this._goodWindows = 0;
    this.scenario = 'boteco';
    this.mode = 'lobby';
    this.yaw = 0; this.pitch = 0;
    this.camPos = new THREE.Vector3(3.4, 2.1, 5.2);
    this.camTarget = new THREE.Vector3(0, 1.0, 0.6);
    this.tweens = [];
    this.players = [];        // personagens da mesa de cartas
    this.opponent = null;     // adversário do 21
    this.hand = [];           // {id, mesh, card}
    this.handOnTap = null;
    this.playable = null;
    this.hoverId = null;
    this.tableCards = [];
    this.viraMesh = null;
    this.doseGroups = new Map();
    this.oppCardGroup = null;
    this.poolBalls = new Map();
    this.particles = [];
    this.cardBackStyle = 'classico';
    this._backTex = cardBackTexture(this.cardBackStyle);
    this._faceTexCache = new Map();
    this._disposed = false;

    this._buildLights();
    this.botecoGroup = new THREE.Group(); this.scene.add(this.botecoGroup);
    this.praiaGroup = new THREE.Group(); this.praiaGroup.visible = false; this.scene.add(this.praiaGroup);
    this._buildBoteco();
    this._buildPraia();
    this._buildMainTable();
    this._buildVinteumTable();
    this._buildPoolTable();
    this.handGroup = new THREE.Group();
    this.camera.add(this.handGroup);

    this._applyQualityTier('media');
    this._resize();
    this._ro = new ResizeObserver(() => this._resize());
    if (canvas.parentElement) this._ro.observe(canvas.parentElement);
    this._onWinResize = () => this._resize();
    window.addEventListener('resize', this._onWinResize);
    this._bindPointer();
    this._raf = requestAnimationFrame(() => this._loop());
  }

  // ---------- infra ----------
  _mat(color, rough = 0.85, extra = {}) {
    return new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0.02, ...extra });
  }
  _box(parent, w, h, d, mat, x, y, z, ry = 0) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z); m.rotation.y = ry; parent.add(m); return m;
  }
  _cyl(parent, rt, rb, h, mat, x, y, z, seg = 14) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
    m.position.set(x, y, z); parent.add(m); return m;
  }
  _sph(parent, r, mat, x, y, z, seg = 16) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, seg, Math.max(10, seg - 4)), mat);
    m.position.set(x, y, z); parent.add(m); return m;
  }
  _tween(dur, fn, ease = easeInOut) {
    return new Promise((resolve) => {
      this.tweens.push({ t: 0, dur: Math.max(0.01, dur), fn, ease, resolve });
    });
  }
  _resize() {
    const w = this.canvas.clientWidth || this.canvas.parentElement?.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || this.canvas.parentElement?.clientHeight || window.innerHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // Retrato na mesa/duelo: FOV vertical maior abre o campo horizontal e
    // mantém os oponentes das laterais dentro do enquadramento.
    const portrait = this.camera.aspect < 0.75;
    this.camera.fov = portrait ? ((this.mode === 'mesa' || this.mode === 'vinteum') ? 82 : 74) : 56;
    this.camera.updateProjectionMatrix();
  }
  getFps() { return Math.round(this.fps); }
  getDrawCalls() { return this.renderer.info.render.calls; }

  setQuality(q) {
    this.quality = q;
    if (q !== 'auto') this._applyQualityTier(q);
    else { this._autoTier = 'media'; this._applyQualityTier('media'); }
  }
  _applyQualityTier(tier) {
    this._tier = tier;
    const dpr = window.devicePixelRatio || 1;
    const pr = tier === 'baixa' ? 1 : tier === 'media' ? Math.min(dpr, 1.5) : Math.min(dpr, 2);
    this.renderer.setPixelRatio(pr);
    const shadows = tier !== 'baixa';
    if (this.renderer.shadowMap.enabled !== shadows) {
      this.renderer.shadowMap.enabled = shadows;
      this.scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; });
    }
    this.sun.castShadow = shadows;
    const size = tier === 'alta' ? 2048 : 1024;
    if (this.sun.shadow.mapSize.x !== size) {
      this.sun.shadow.mapSize.set(size, size);
      if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; }
    }
    this._resize();
  }
  _autoQuality(dt) {
    if (this.quality !== 'auto') return;
    this._autoTimer += dt;
    if (this._autoTimer < 1.4) return;
    this._autoTimer = 0;
    const tiers = ['baixa', 'media', 'alta'];
    const i = tiers.indexOf(this._autoTier);
    if (this.fps < 32 && i > 0) {
      this._autoTier = tiers[i - 1]; this._goodWindows = 0;
      this._applyQualityTier(this._autoTier);
    } else if (this.fps > 55 && i < 2) {
      if (++this._goodWindows >= 2) {
        this._autoTier = tiers[i + 1]; this._goodWindows = 0;
        this._applyQualityTier(this._autoTier);
      }
    } else this._goodWindows = 0;
  }

  setScenario(name) {
    this.scenario = name === 'praia' ? 'praia' : 'boteco';
    const praia = this.scenario === 'praia';
    this.botecoGroup.visible = !praia;
    this.praiaGroup.visible = praia;
    this.poolGroup.visible = !praia || this.mode === 'sinuca';
    this.vinteumGroup.visible = !praia || this.mode === 'vinteum';
    this.scene.background = new THREE.Color(praia ? 0x87c8ee : 0x1a120c);
    this.scene.fog = praia ? new THREE.Fog(0xcdeffd, 26, 70) : null;
    this.hemi.intensity = praia ? 1.05 : 0.55;
    this.sun.intensity = praia ? 2.4 : 1.5;
    this.sun.color.set(praia ? 0xfff2d8 : 0xffd9a8);
    this.lampLight.intensity = praia ? 0 : 14;
    this.poolLight.intensity = praia ? 0 : 10;
  }

  setCameraMode(mode) {
    this.mode = mode;
    if (!this._modeSet) {
      this._modeSet = true;
      const [p, t] = this._cameraGoal();
      this.camPos.copy(p); this.camTarget.copy(t);
    }
    this.yaw = 0; this.pitch = 0;
    this._resize(); // FOV depende do modo (mesa/duelo mais aberto no retrato)
    if (this.scenario === 'praia') {
      this.poolGroup.visible = mode === 'sinuca';
      this.vinteumGroup.visible = mode === 'vinteum';
    }
  }
  look(dx, dy) {
    if (this.mode === 'lobby') return;
    this.yaw = clamp(this.yaw - dx * 0.0032, -0.9, 0.9);
    this.pitch = clamp(this.pitch - dy * 0.0032, -0.5, 0.55);
  }

  _cameraGoal() {
    const t = this.time;
    switch (this.mode) {
      case 'mesa':
        // um pouco mais longe/alto: os 3 oponentes da mesa de 4 cabem no retrato
        return [new THREE.Vector3(TABLE.x, 2.05, TABLE.z + 3.18),
                new THREE.Vector3(TABLE.x, 0.92, TABLE.z - 0.55)];
      case 'vinteum':
        // recuada: adversário em tamanho parecido com o da mesa de Capote
        return [new THREE.Vector3(VINTEUM.x, 1.88, VINTEUM.z + 2.85),
                new THREE.Vector3(VINTEUM.x, 0.9, VINTEUM.z - 0.3)];
      case 'sinuca':
        return [new THREE.Vector3(POOL.x, 2.85, POOL.z + 3.15),
                new THREE.Vector3(POOL.x, 0.78, POOL.z - 0.25)];
      default: { // lobby passeando
        if (this.scenario === 'praia') {
          const a = t * 0.07;
          return [new THREE.Vector3(Math.sin(a) * 4.6, 2.0 + Math.sin(t * 0.13) * 0.25, TABLE.z + Math.cos(a) * 4.6),
                  new THREE.Vector3(TABLE.x, 1.0, TABLE.z)];
        }
        const a = t * 0.055;
        const px = Math.sin(a) * 3.6, pz = 1.4 + Math.cos(a * 0.9) * 2.9;
        const lookCounter = Math.sin(t * 0.045) > 0.55;
        return [new THREE.Vector3(px, 1.95 + Math.sin(t * 0.11) * 0.22, pz),
                lookCounter ? new THREE.Vector3(-2.4, 1.5, -5.2)
                            : new THREE.Vector3(TABLE.x, 0.95, TABLE.z)];
      }
    }
  }

  _buildLights() {
    this.hemi = new THREE.HemisphereLight(0xffe6c4, 0x4a3421, 0.55);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xffd9a8, 1.5);
    this.sun.position.set(4.5, 7.5, 4.5);
    this.sun.shadow.camera.left = -9; this.sun.shadow.camera.right = 9;
    this.sun.shadow.camera.top = 9; this.sun.shadow.camera.bottom = -9;
    this.sun.shadow.camera.far = 26;
    this.sun.shadow.bias = -0.0006;
    this.scene.add(this.sun);
    this.scene.add(this.sun.target);
    this.lampLight = new THREE.PointLight(0xffb45e, 14, 9, 1.8);
    this.lampLight.position.set(TABLE.x, 2.45, TABLE.z);
    this.scene.add(this.lampLight);
    this.poolLight = new THREE.PointLight(0xffc98a, 10, 8, 1.8);
    this.poolLight.position.set(POOL.x, 2.3, POOL.z);
    this.scene.add(this.poolLight);
    const counter = new THREE.PointLight(0xff9d5c, 8, 8, 1.8);
    counter.position.set(-2.4, 2.6, -4.4);
    this.scene.add(counter);
    this.counterLight = counter;
  }

  _loop() {
    if (this._disposed) return;
    this._raf = requestAnimationFrame(() => this._loop());
    const rawDt = this.clock.getDelta();
    const dt = Math.min(0.1, rawDt);
    this.time += dt;
    // FPS
    this._fpsFrames++; this._fpsTimer += rawDt;
    if (this._fpsTimer >= 0.5) {
      const inst = this._fpsFrames / this._fpsTimer;
      this.fps = this.fps * 0.35 + inst * 0.65;
      this._fpsFrames = 0; this._fpsTimer = 0;
      if (this.onFps) this.onFps(Math.round(this.fps));
    }
    this._autoQuality(rawDt);
    // tweens
    for (let i = this.tweens.length - 1; i >= 0; i--) {
      const tw = this.tweens[i];
      tw.t += dt;
      const k = clamp(tw.t / tw.dur, 0, 1);
      tw.fn(tw.ease(k), k);
      if (k >= 1) { this.tweens.splice(i, 1); tw.resolve(); }
    }
    // câmera suave
    const [goalPos, goalTarget] = this._cameraGoal();
    const ck = 1 - Math.exp(-dt * (this.mode === 'lobby' ? 1.6 : 3.4));
    this.camPos.lerp(goalPos, ck);
    this.camTarget.lerp(goalTarget, ck);
    this.camera.position.copy(this.camPos);
    const dir = this.camTarget.clone().sub(this.camPos).normalize();
    dir.applyAxisAngle(new THREE.Vector3(0, 1, 0), this.yaw);
    const right = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0)).normalize();
    dir.applyAxisAngle(right, this.pitch);
    this.camera.lookAt(this.camPos.clone().add(dir));
    // vida da cena
    if (this.fan) this.fan.rotation.y += dt * 7;
    if (this.neonMat) this.neonMat.opacity = 0.92 + Math.sin(this.time * 23) * 0.03 + (Math.sin(this.time * 1.7) > 0.985 ? -0.35 : 0);
    if (this.seaTex) this.seaTex.offset.y -= dt * 0.015;
    if (this.foam) {
      this.foam.position.z = -8.6 + Math.sin(this.time * 0.7) * 0.35;
      this.foam.material.opacity = 0.55 + Math.sin(this.time * 0.7) * 0.2;
    }
    for (const palm of this.palms || []) palm.rotation.z = Math.sin(this.time * 0.8 + palm.userData.phase) * 0.02;
    this._tickCharacters(dt);
    this._tickSpeech();
    this._tickParticles(dt);
    this._tickPoolRoll(dt);
    this.renderer.render(this.scene, this.camera);
  }

  // ---------- cenário: boteco ----------
  _buildBoteco() {
    const g = this.botecoGroup;
    const wood = this._mat(0x6e4525, 0.8);
    const woodDark = this._mat(0x4a2e18, 0.85);
    // piso
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(16.4, 12.9),
      new THREE.MeshStandardMaterial({ map: floorTexture(), roughness: 0.75 }));
    floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, 0.25);
    floor.receiveShadow = true; g.add(floor);
    // teto
    const ceil = this._box(g, 16.4, 0.15, 12.9, this._mat(0x8a6f4d, 0.95), 0, 4.32, 0.25);
    ceil.receiveShadow = true;
    for (let i = 0; i < 5; i++) this._box(g, 16.4, 0.16, 0.22, woodDark, 0, 4.18, -5 + i * 2.6);
    // paredes: parte alta reboco + lambril de azulejo
    const wallMat = new THREE.MeshStandardMaterial({ map: wallTexture(), roughness: 0.95 });
    const tileTex = tileTexture(); tileTex.repeat.set(10, 1);
    const tileMat = new THREE.MeshStandardMaterial({ map: tileTex, roughness: 0.35 });
    const walls = [
      // [w,h,d,x,y,z] fundo, frente (atrás da câmera), esquerda, direita
      [16.4, 4.3, 0.2, 0, 2.15, -6.1], [16.4, 4.3, 0.2, 0, 2.15, 6.6],
      [0.2, 4.3, 12.9, -8.1, 2.15, 0.25], [0.2, 4.3, 12.9, 8.1, 2.15, 0.25],
    ];
    for (const [w, h, d, x, y, z] of walls) {
      const m = this._box(g, w, h, d, wallMat, x, y, z);
      m.receiveShadow = true;
    }
    const tiles = [
      [16.4, 1.25, 0.06, 0, 0.625, -5.97], [0.06, 1.25, 12.9, -7.97, 0.625, 0.25],
      [0.06, 1.25, 12.9, 7.97, 0.625, 0.25],
    ];
    for (const [w, h, d, x, y, z] of tiles) this._box(g, w, h, d, tileMat, x, y, z);
    // faixa pintada
    this._box(g, 16.4, 0.14, 0.05, this._mat(0xb8432f), 0, 3.55, -5.98);

    // ----- balcão -----
    const counter = new THREE.Group(); counter.position.set(-2.4, 0, -5.35); g.add(counter);
    this._box(counter, 8.2, 1.08, 0.85, wood, 0, 0.54, 0).castShadow = true;
    this._box(counter, 8.5, 0.09, 1.05, this._mat(0x8a5a34, 0.45), 0, 1.12, 0);
    for (let i = 0; i < 6; i++) this._box(counter, 1.05, 0.8, 0.05, woodDark, -3.4 + i * 1.36, 0.52, 0.45);
    // prateleiras com garrafas (instanced)
    const bottleGeo = new THREE.CylinderGeometry(0.045, 0.05, 0.3, 8);
    const bottleMat = new THREE.MeshStandardMaterial({ roughness: 0.15, metalness: 0.1 });
    const bottleCols = [0x1f5c40, 0x7a2a20, 0xa87a24, 0x1f4a6e, 0x4a2a5e, 0x9c5a20, 0x27685a];
    const bottles = new THREE.InstancedMesh(bottleGeo, bottleMat, 84);
    const dummy = new THREE.Object3D(); const col = new THREE.Color();
    let bi = 0;
    for (let shelf = 0; shelf < 3; shelf++) {
      const sy = 1.85 + shelf * 0.52;
      this._box(g, 7.6, 0.06, 0.34, woodDark, -2.4, sy - 0.18, -5.78);
      for (let i = 0; i < 28 && bi < 84; i++) {
        dummy.position.set(-6.0 + i * 0.27 + ((i * 37 + shelf * 13) % 5) * 0.012, sy, -5.78);
        dummy.scale.set(1, 0.85 + ((i * 29 + shelf) % 4) * 0.14, 1);
        dummy.rotation.set(0, 0, 0); dummy.updateMatrix();
        bottles.setMatrixAt(bi, dummy.matrix);
        bottles.setColorAt(bi, col.setHex(bottleCols[(i + shelf * 3) % bottleCols.length]));
        bi++;
      }
    }
    bottles.count = bi; g.add(bottles);
    const neckGeo = new THREE.CylinderGeometry(0.016, 0.038, 0.13, 8);
    const necks = new THREE.InstancedMesh(neckGeo, bottleMat, 84);
    let ni = 0;
    for (let shelf = 0; shelf < 3; shelf++) {
      const sy = 1.85 + shelf * 0.52;
      for (let i = 0; i < 28 && ni < 84; i++) {
        const hScale = 0.85 + ((i * 29 + shelf) % 4) * 0.14;
        dummy.position.set(-6.0 + i * 0.27 + ((i * 37 + shelf * 13) % 5) * 0.012,
          sy + 0.15 * hScale + 0.055, -5.78);
        dummy.scale.set(1, 1, 1); dummy.rotation.set(0, 0, 0); dummy.updateMatrix();
        necks.setMatrixAt(ni, dummy.matrix);
        necks.setColorAt(ni, col.setHex(bottleCols[(i + shelf * 3) % bottleCols.length]));
        ni++;
      }
    }
    necks.count = ni; g.add(necks);
    // copos no balcão + garrafa aberta
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0xd8ecf5, roughness: 0.1, transparent: true, opacity: 0.45,
    });
    for (let i = 0; i < 7; i++) {
      this._cyl(counter, 0.04, 0.032, 0.11, glassMat, -3.4 + i * 1.05, 1.22, 0.22, 10);
    }
    this._makeBottle(counter, 1.8, 1.17, -0.1, 0x2e7d5b);
    this._makeBottle(counter, -1.2, 1.17, 0.05, 0xb8432f);
    // banquinhos do balcão
    for (let i = 0; i < 5; i++) {
      const sx = -5.6 + i * 1.6;
      this._cyl(g, 0.21, 0.21, 0.07, this._mat(0xa83a2e, 0.6), sx, 0.78, -4.35, 16).castShadow = true;
      this._cyl(g, 0.035, 0.035, 0.75, woodDark, sx, 0.38, -4.35, 8);
      this._cyl(g, 0.17, 0.19, 0.04, woodDark, sx, 0.03, -4.35, 12);
    }
    // neon
    this.neonMat = new THREE.MeshBasicMaterial({
      map: neonTexture(), transparent: true, depthWrite: false,
    });
    const neonBack = new THREE.Mesh(new THREE.PlaneGeometry(4.9, 1.3),
      new THREE.MeshStandardMaterial({ color: 0x241428, roughness: 0.9 }));
    neonBack.position.set(-1.9, 3.62, -5.97); g.add(neonBack);
    const neon = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 1.15), this.neonMat);
    neon.position.set(-1.9, 3.62, -5.94); g.add(neon);
    const neonGlow = new THREE.PointLight(0xff4fa3, 5, 7, 2);
    neonGlow.position.set(-2.4, 3.5, -5.2); g.add(neonGlow);

    // janela com noite lá fora (parede do fundo, direita)
    const win = new THREE.Group(); win.position.set(4.9, 2.35, -5.96); g.add(win);
    const nightCanvas = document.createElement('canvas');
    nightCanvas.width = 384; nightCanvas.height = 240;
    const nctx = nightCanvas.getContext('2d');
    const ngrad = nctx.createLinearGradient(0, 0, 0, 240);
    ngrad.addColorStop(0, '#0e1e38'); ngrad.addColorStop(1, '#274a72');
    nctx.fillStyle = ngrad; nctx.fillRect(0, 0, 384, 240);
    nctx.fillStyle = '#fff6d8';
    for (let i = 0; i < 70; i++) {
      nctx.globalAlpha = 0.4 + ((i * 37) % 60) / 100;
      nctx.fillRect((i * 53) % 384, (i * 37) % 240, 3, 3);
    }
    nctx.globalAlpha = 1;
    nctx.fillStyle = '#f7ead0';
    nctx.beginPath(); nctx.arc(310, 58, 26, 0, 7); nctx.fill();
    nctx.fillStyle = '#e3d0ac';
    nctx.beginPath(); nctx.arc(300, 50, 6, 0, 7); nctx.arc(320, 68, 4, 0, 7); nctx.fill();
    nctx.fillStyle = '#0a1626';
    nctx.beginPath();
    nctx.moveTo(0, 240); nctx.lineTo(0, 196); nctx.lineTo(70, 196); nctx.lineTo(70, 172);
    nctx.lineTo(150, 172); nctx.lineTo(150, 206); nctx.lineTo(240, 206); nctx.lineTo(240, 182);
    nctx.lineTo(384, 182); nctx.lineTo(384, 240); nctx.closePath(); nctx.fill();
    nctx.fillStyle = '#ffd98a';
    for (let i = 0; i < 16; i++) nctx.fillRect(14 + ((i * 67) % 350), 190 + ((i * 29) % 38), 7, 9);
    const nightTex = new THREE.CanvasTexture(nightCanvas);
    nightTex.colorSpace = THREE.SRGBColorSpace;
    const night = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 1.9),
      new THREE.MeshBasicMaterial({ map: nightTex }));
    win.add(night);
    this._box(win, 3.3, 0.12, 0.1, woodDark, 0, 1.0, 0.05);
    this._box(win, 3.3, 0.12, 0.1, woodDark, 0, -1.0, 0.05);
    this._box(win, 0.12, 2.1, 0.1, woodDark, -1.62, 0, 0.05);
    this._box(win, 0.12, 2.1, 0.1, woodDark, 1.62, 0, 0.05);
    this._box(win, 0.07, 1.9, 0.07, woodDark, 0, 0, 0.05);
    this._box(win, 3.1, 0.07, 0.07, woodDark, 0, 0, 0.05);

    // lousa de cardápio (parede esquerda)
    const board = new THREE.Group(); board.position.set(-7.94, 2.15, -1.6); board.rotation.y = Math.PI / 2; g.add(board);
    this._box(board, 1.5, 1.86, 0.07, woodDark, 0, 0, -0.02);
    const boardFace = new THREE.Mesh(new THREE.PlaneGeometry(1.34, 1.68),
      new THREE.MeshStandardMaterial({ map: chalkboardTexture(), roughness: 0.9 }));
    boardFace.position.z = 0.025; board.add(boardFace);

    // pôsteres próprios
    const posterSpots = [
      [-7.94, 2.3, 2.6, Math.PI / 2], [7.94, 2.35, -3.4, -Math.PI / 2],
      [7.94, 2.3, 4.3, -Math.PI / 2], [1.9, 2.45, -5.96, 0],
    ];
    posterSpots.forEach(([x, y, z, ry], i) => {
      const p = new THREE.Group(); p.position.set(x, y, z); p.rotation.y = ry;
      p.rotation.z = (i % 2 ? 1 : -1) * 0.02; g.add(p);
      this._box(p, 0.92, 1.24, 0.04, woodDark, 0, 0, -0.015);
      const face = new THREE.Mesh(new THREE.PlaneGeometry(0.84, 1.16),
        new THREE.MeshStandardMaterial({ map: posterTexture(i), roughness: 0.9 }));
      face.position.z = 0.012; p.add(face);
    });

    // mesas extras com cadeiras e copos
    const extraTables = [[-6.3, -2.6], [-6.2, 1.1], [2.6, -3.6], [6.7, 4.9]];
    for (const [tx, tz] of extraTables) {
      const t = new THREE.Group(); t.position.set(tx, 0, tz); g.add(t);
      this._box(t, 0.95, 0.06, 0.95, this._mat(0x9c6a3d, 0.6), 0, 0.76, 0).castShadow = true;
      this._box(t, 0.09, 0.74, 0.09, woodDark, 0, 0.38, 0);
      this._makeBottle(t, 0.18, 0.79, -0.12, 0xe8b93c);
      this._cyl(t, 0.04, 0.032, 0.11, glassMat, -0.15, 0.85, 0.14, 10);
      this._cyl(t, 0.04, 0.032, 0.11, glassMat, 0.05, 0.85, 0.22, 10);
      for (const a of [0.4, 2.5, 4.4]) {
        const ch = this._makeChair(0x7a4a28);
        ch.position.set(tx + Math.cos(a) * 0.78, 0, tz + Math.sin(a) * 0.78);
        ch.rotation.y = Math.atan2(-Math.cos(a), -Math.sin(a));
        g.add(ch);
      }
    }

    // luminárias penduradas
    for (const [lx, lz] of [[TABLE.x, TABLE.z], [POOL.x, POOL.z], [VINTEUM.x, VINTEUM.z], [-2.4, -4.2]]) {
      const lamp = new THREE.Group(); lamp.position.set(lx, 0, lz); g.add(lamp);
      this._cyl(lamp, 0.015, 0.015, 1.5, this._mat(0x222222), 0, 3.55, 0, 6);
      const shade = this._cyl(lamp, 0.08, 0.27, 0.26, this._mat(0x1f6e4a, 0.4, { metalness: 0.35 }), 0, 2.92, 0, 20);
      shade.castShadow = false;
      const bulb = this._sph(lamp, 0.065, new THREE.MeshBasicMaterial({ color: 0xffd9a0 }), 0, 2.8, 0, 14);
      bulb.material.color.multiplyScalar(1.0);
    }
    // ventilador de teto girando
    const fanBase = new THREE.Group(); fanBase.position.set(-2.6, 4.24, -0.6); g.add(fanBase);
    this._cyl(fanBase, 0.03, 0.03, 0.42, woodDark, 0, -0.2, 0, 8);
    this.fan = new THREE.Group(); this.fan.position.y = -0.44; fanBase.add(this.fan);
    this._sph(this.fan, 0.13, this._mat(0x8a8f96, 0.4, { metalness: 0.5 }), 0, 0, 0, 14);
    for (let i = 0; i < 4; i++) {
      const blade = this._box(this.fan, 1.05, 0.025, 0.24, this._mat(0xa8763e, 0.7), 0.62, 0, 0);
      const holder = new THREE.Group(); holder.rotation.y = (i * Math.PI) / 2;
      this.fan.remove(blade); holder.add(blade); blade.rotation.z = 0.16;
      this.fan.add(holder);
    }
    // bandeirinhas de festa junina (instanced)
    const flagGeo = new THREE.BufferGeometry();
    flagGeo.setAttribute('position', new THREE.Float32BufferAttribute(
      [-0.11, 0, 0, 0.11, 0, 0, 0, -0.26, 0], 3));
    flagGeo.computeVertexNormals();
    const flagMat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.9 });
    const flagCols = [0xe84a5f, 0xf4c542, 0x37c8b4, 0xff8c42, 0xc63d9e, 0x4a90d9];
    const strings = [
      [new THREE.Vector3(-7.9, 3.7, -3.4), new THREE.Vector3(7.9, 3.7, -1.2)],
      [new THREE.Vector3(-7.9, 3.75, 3.6), new THREE.Vector3(7.9, 3.75, 5.2)],
      [new THREE.Vector3(-5.5, 3.8, -5.9), new THREE.Vector3(3.5, 3.8, 6.4)],
    ];
    const perString = 26;
    const flags = new THREE.InstancedMesh(flagGeo, flagMat, strings.length * perString);
    let fi = 0;
    for (const [a, b] of strings) {
      const dir = b.clone().sub(a);
      const yaw = Math.atan2(dir.x, dir.z) + Math.PI / 2;
      for (let i = 0; i < perString; i++) {
        const k = i / (perString - 1);
        const p = a.clone().lerp(b, k);
        p.y -= Math.sin(k * Math.PI) * 0.42;
        dummy.position.copy(p);
        dummy.rotation.set(0, yaw, Math.sin(k * 20) * 0.06);
        dummy.scale.set(1, 1, 1); dummy.updateMatrix();
        flags.setMatrixAt(fi, dummy.matrix);
        flags.setColorAt(fi, col.setHex(flagCols[fi % flagCols.length]));
        fi++;
      }
    }
    g.add(flags);
    // plantinha no canto + caixa de som
    const plant = new THREE.Group(); plant.position.set(7.3, 0, -5.2); g.add(plant);
    this._cyl(plant, 0.3, 0.23, 0.5, this._mat(0xb85a32, 0.9), 0, 0.25, 0, 14);
    for (let i = 0; i < 7; i++) {
      const leaf = this._sph(plant, 0.3, this._mat(0x2e7d4f, 0.9, { flatShading: true }),
        Math.cos(i * 2.4) * 0.24, 0.85 + (i % 3) * 0.22, Math.sin(i * 2.4) * 0.24, 8);
      leaf.scale.set(0.55, 1.25, 0.55);
      leaf.rotation.z = Math.cos(i * 2.4) * 0.5;
    }
    const speaker = new THREE.Group(); speaker.position.set(-7.5, 2.9, -5.4); speaker.rotation.y = 0.6; g.add(speaker);
    this._box(speaker, 0.55, 0.85, 0.45, this._mat(0x23262b, 0.7), 0, 0, 0);
    this._cyl(speaker, 0.17, 0.17, 0.05, this._mat(0x3a3f47, 0.6), 0, -0.14, 0.24, 20).rotation.x = Math.PI / 2;
    this._cyl(speaker, 0.08, 0.08, 0.05, this._mat(0x3a3f47, 0.6), 0, 0.24, 0.24, 16).rotation.x = Math.PI / 2;
  }

  _makeBottle(parent, x, y, z, color) {
    const b = new THREE.Group(); b.position.set(x, y, z); b.scale.setScalar(0.82); parent.add(b);
    const glass = new THREE.MeshStandardMaterial({ color, roughness: 0.15, metalness: 0.05 });
    this._cyl(b, 0.05, 0.055, 0.24, glass, 0, 0.12, 0, 12);
    this._cyl(b, 0.018, 0.045, 0.13, glass, 0, 0.3, 0, 10);
    this._cyl(b, 0.052, 0.052, 0.09, this._mat(0xf2e3c6, 0.9), 0, 0.12, 0, 12);
    return b;
  }

  _makeChair(color = 0x7a4a28) {
    const ch = new THREE.Group();
    const mat = this._mat(color, 0.75);
    this._box(ch, 0.46, 0.06, 0.44, mat, 0, 0.47, 0).castShadow = true;
    const back = this._box(ch, 0.46, 0.52, 0.055, mat, 0, 0.79, -0.21);
    back.castShadow = true;
    for (const s of [-1, 1]) {
      this._box(ch, 0.055, 0.47, 0.4, mat, s * 0.19, 0.235, 0);
    }
    return ch;
  }

  // ---------- cenário: praia ----------
  _buildPraia() {
    const g = this.praiaGroup;
    const sky = new THREE.Mesh(new THREE.SphereGeometry(55, 24, 14),
      new THREE.MeshBasicMaterial({ map: skyTexture(), side: THREE.BackSide, fog: false }));
    g.add(sky);
    const sand = new THREE.Mesh(new THREE.CircleGeometry(34, 36),
      new THREE.MeshStandardMaterial({ map: sandTexture(), roughness: 1 }));
    sand.rotation.x = -Math.PI / 2; sand.receiveShadow = true; g.add(sand);
    // mar
    const [seaCanvas, sx] = [document.createElement('canvas'), null];
    seaCanvas.width = 256; seaCanvas.height = 256;
    const sctx = seaCanvas.getContext('2d');
    const grad = sctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, '#1b7fa8'); grad.addColorStop(1, '#3fc4c8');
    sctx.fillStyle = grad; sctx.fillRect(0, 0, 256, 256);
    sctx.strokeStyle = 'rgba(255,255,255,0.5)'; sctx.lineWidth = 3;
    for (let i = 0; i < 9; i++) {
      sctx.beginPath();
      for (let px = 0; px <= 256; px += 16) {
        const py = i * 30 + Math.sin(px * 0.08 + i) * 5;
        if (px === 0) sctx.moveTo(px, py); else sctx.lineTo(px, py);
      }
      sctx.stroke();
    }
    this.seaTex = new THREE.CanvasTexture(seaCanvas);
    this.seaTex.colorSpace = THREE.SRGBColorSpace;
    this.seaTex.wrapS = this.seaTex.wrapT = THREE.RepeatWrapping;
    this.seaTex.repeat.set(6, 3);
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(90, 30),
      new THREE.MeshStandardMaterial({ map: this.seaTex, roughness: 0.25, metalness: 0.1 }));
    sea.rotation.x = -Math.PI / 2; sea.position.set(0, 0.04, -23.5); g.add(sea);
    this.foam = new THREE.Mesh(new THREE.PlaneGeometry(60, 1.1),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7, depthWrite: false }));
    this.foam.rotation.x = -Math.PI / 2; this.foam.position.set(0, 0.06, -8.6); g.add(this.foam);
    // ilha distante + nuvens + sol
    const island = this._sph(g, 4.5, this._mat(0x3a8a5f, 1, { flatShading: true }), -17, -1.6, -34, 10);
    island.scale.set(1.6, 0.55, 1);
    const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true });
    for (const [cx, cy, cz, s] of [[-11, 9.5, -26, 1.6], [8, 11, -30, 2.1], [16, 8.5, -20, 1.2], [-19, 12, -18, 1.4]]) {
      const cloud = new THREE.Group(); cloud.position.set(cx, cy, cz); g.add(cloud);
      for (let i = 0; i < 4; i++) {
        const puff = this._sph(cloud, s * (0.55 + (i % 3) * 0.22), cloudMat, (i - 1.5) * s * 0.85, (i % 2) * s * 0.3, 0, 9);
        puff.scale.y = 0.55;
      }
    }
    const sunBall = this._sph(g, 1.7, new THREE.MeshBasicMaterial({ color: 0xfff0b8, fog: false }), 15, 13, -34, 20);
    sunBall.material.fog = false;
    // palmeiras
    this.palms = [];
    for (const [px, pz, lean, s] of [[-4.6, -2.6, 0.22, 1.15], [4.8, -3.2, -0.18, 1.0], [-6.4, 2.8, 0.12, 0.9], [6.6, 3.4, -0.25, 1.25], [-3.2, -5.6, 0.3, 0.85]]) {
      const palm = this._makePalm(lean, s);
      palm.position.set(px, 0, pz);
      palm.userData.phase = px * 1.7;
      g.add(palm); this.palms.push(palm);
    }
    // guarda-sol sobre a mesa principal
    const umb = new THREE.Group(); umb.position.set(1.45, 0, -0.25); umb.rotation.z = 0.1; g.add(umb);
    this._cyl(umb, 0.035, 0.035, 2.9, this._mat(0xe8e0cc, 0.6), 0, 1.45, 0, 10);
    const umbTex = umbrellaTexture();
    const canopy = new THREE.Mesh(new THREE.ConeGeometry(2.15, 0.62, 18, 1, true),
      new THREE.MeshStandardMaterial({
        map: umbTex, emissive: 0x8a8a8a, emissiveMap: umbTex,
        roughness: 0.85, side: THREE.DoubleSide,
      }));
    canopy.position.set(-0.55, 2.82, 0.35); canopy.castShadow = true; umb.add(canopy);
    this._sph(umb, 0.07, this._mat(0xe84a5f), -0.55, 3.18, 0.35, 10);
    // cooler, toalha, bola, cadeira de praia
    const cooler = new THREE.Group(); cooler.position.set(-1.9, 0, 2.5); cooler.rotation.y = 0.5; g.add(cooler);
    this._box(cooler, 0.62, 0.44, 0.42, this._mat(0x2a6ea8, 0.5), 0, 0.22, 0).castShadow = true;
    this._box(cooler, 0.66, 0.09, 0.46, this._mat(0xffffff, 0.5), 0, 0.48, 0);
    const towel = this._box(g, 1.7, 0.03, 0.85, this._mat(0xe84a5f, 1), 3.1, 0.03, 3.2, 0.4);
    towel.receiveShadow = true;
    this._box(g, 1.7, 0.035, 0.18, this._mat(0xffffff, 1), 3.1, 0.035, 3.2, 0.4);
    const ball = this._sph(g, 0.24, this._mat(0xf4c542, 0.5), 2.2, 0.24, 4.1, 18);
    ball.castShadow = true;
    this._sph(g, 0.245, this._mat(0x2a6ea8, 0.5), 2.2, 0.24, 4.1, 18).scale.set(0.45, 1, 1);
    // segundo guarda-sol ao fundo
    const umb2 = new THREE.Group(); umb2.position.set(-5.4, 0, -4.6); umb2.rotation.z = -0.14; g.add(umb2);
    this._cyl(umb2, 0.03, 0.03, 2.4, this._mat(0xe8e0cc, 0.6), 0, 1.2, 0, 8);
    const canopy2 = new THREE.Mesh(new THREE.ConeGeometry(1.7, 0.5, 16, 1, true),
      new THREE.MeshStandardMaterial({ color: 0x37c8b4, roughness: 0.85, side: THREE.DoubleSide }));
    canopy2.position.y = 2.35; canopy2.castShadow = true; umb2.add(canopy2);
    // grama baixa / arbustos
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const bush = this._sph(g, 0.4 + (i % 3) * 0.14,
        this._mat(0x3f9e5f, 1, { flatShading: true }),
        Math.cos(a) * (8.5 + (i % 4)), 0.25, 1 + Math.sin(a) * 7.5, 8);
      bush.scale.y = 0.65;
    }
  }

  _makePalm(lean, s) {
    const palm = new THREE.Group();
    const trunkMat = this._mat(0x8a6a42, 0.95, { flatShading: true });
    let x = 0, y = 0;
    for (let i = 0; i < 6; i++) {
      const seg = this._cyl(palm, 0.13 - i * 0.012, 0.15 - i * 0.012, 0.72, trunkMat, x, y + 0.36, 0, 8);
      seg.rotation.z = -lean * (0.4 + i * 0.16);
      x += Math.sin(lean * (0.4 + i * 0.16)) * 0.68;
      y += Math.cos(lean * (0.4 + i * 0.16)) * 0.68;
    }
    const top = new THREE.Group(); top.position.set(x, y + 0.1, 0); palm.add(top);
    const leafMat = this._mat(0x2e9e5b, 0.9, { flatShading: true, side: THREE.DoubleSide });
    for (let i = 0; i < 8; i++) {
      const holder = new THREE.Group();
      holder.rotation.y = (i / 8) * Math.PI * 2 + 0.3;
      top.add(holder);
      const frond = new THREE.Mesh(new THREE.ConeGeometry(0.34, 2.3, 5), leafMat);
      frond.scale.set(1, 1, 0.16);
      frond.position.set(1.0, 0.28, 0);
      frond.rotation.z = -1.85;
      frond.castShadow = true;
      holder.add(frond);
    }
    for (let i = 0; i < 3; i++) {
      this._sph(top, 0.13, this._mat(0x6e4a22, 0.9), Math.cos(i * 2.2) * 0.18, -0.14, Math.sin(i * 2.2) * 0.18, 10);
    }
    palm.scale.setScalar(s);
    return palm;
  }

  // ---------- mesas de jogo ----------
  _buildMainTable() {
    const g = new THREE.Group(); g.position.set(TABLE.x, 0, TABLE.z); this.scene.add(g);
    this.tableGroup = g;
    const woodDark = this._mat(0x4a2e18, 0.8);
    this.feltMat = new THREE.MeshStandardMaterial({ color: FELTS.verde, roughness: 0.95 });
    const top = this._cyl(g, TABLE.r, TABLE.r, 0.09, woodDark, 0, TABLE.topY - 0.045, 0, 36);
    top.castShadow = true; top.receiveShadow = true;
    const felt = this._cyl(g, TABLE.r - 0.13, TABLE.r - 0.13, 0.03, this.feltMat, 0, TABLE.topY + 0.005, 0, 36);
    felt.receiveShadow = true;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(TABLE.r - 0.02, 0.045, 10, 40),
      this._mat(0x8a5a34, 0.55));
    rim.rotation.x = Math.PI / 2; rim.position.y = TABLE.topY + 0.01; g.add(rim);
    this._cyl(g, 0.13, 0.17, TABLE.topY - 0.1, woodDark, 0, (TABLE.topY - 0.1) / 2, 0, 14).castShadow = true;
    this._cyl(g, 0.52, 0.58, 0.07, woodDark, 0, 0.035, 0, 24);
    // garrafa + copos decorativos no centro-lado
    this._makeBottle(g, -0.62, TABLE.topY + 0.02, -0.55, 0x2e7d5b);
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0xd8ecf5, roughness: 0.1, transparent: true, opacity: 0.45,
    });
    this._cyl(g, 0.042, 0.034, 0.12, glassMat, 0.68, TABLE.topY + 0.08, -0.42, 10);
    this._cyl(g, 0.042, 0.034, 0.12, glassMat, -0.78, TABLE.topY + 0.08, 0.3, 10);
    // baralho parado na mesa
    const deck = this._makeCardMesh({ id: 'deck', rank: 'A', suit: 'espadas' }, true);
    deck.position.set(0.62, TABLE.topY + 0.035, 0.48);
    deck.rotation.set(Math.PI / 2, 0, -0.5);
    deck.scale.setScalar(0.9);
    g.add(deck);
    // cadeiras (até 7 bots + jogador), visibilidade conforme assentos
    this.chairs = [];
    for (let i = 0; i < 8; i++) {
      const ch = this._makeChair(i === 0 ? 0x8a4a2a : 0x7a4a28);
      this.scene.add(ch);
      this.chairs.push(ch);
    }
    this._layoutChairs(0);
  }

  _seatAngle(index, count) {
    // Oponentes em arco no lado oposto ao jogador (não no círculo inteiro):
    // em retrato, assentos a 90° caíam fora do campo de visão. Mesa de 4
    // (3 bots): ±50° e frente — todos visíveis olhando reto. Mesas de 5–6:
    // vizinhos e frente visíveis; os das pontas aparecem arrastando a câmera.
    const spreadDeg = { 1: 0, 2: 34, 3: 50, 4: 66, 5: 78, 6: 86, 7: 92 }[count] ?? 78;
    if (count <= 1) return 0;
    const spread = (spreadDeg * Math.PI) / 180;
    return -spread + (2 * spread * index) / (count - 1);
  }
  _seatPos(index, count, radius = 1.52) {
    const a = this._seatAngle(index, count);
    return new THREE.Vector3(
      TABLE.x + Math.sin(a) * radius, 0, TABLE.z - Math.cos(a) * radius);
  }
  _layoutChairs(count) {
    // cadeira do jogador
    const pc = this.chairs[0];
    pc.visible = true;
    pc.position.set(TABLE.x, 0, TABLE.z + 1.58);
    pc.rotation.y = Math.PI;
    for (let i = 0; i < 7; i++) {
      const ch = this.chairs[i + 1];
      if (i < count) {
        const p = this._seatPos(i, count, 1.58);
        ch.visible = true;
        ch.position.copy(p);
        ch.rotation.y = Math.atan2(TABLE.x - p.x, TABLE.z - p.z);
      } else ch.visible = false;
    }
  }

  _buildVinteumTable() {
    const g = new THREE.Group(); g.position.set(VINTEUM.x, 0, VINTEUM.z); this.scene.add(g);
    this.vinteumGroup = g;
    const woodDark = this._mat(0x4a2e18, 0.8);
    this.vinteumFeltMat = new THREE.MeshStandardMaterial({ color: FELTS.verde, roughness: 0.95 });
    this._box(g, 1.3, 0.08, 1.05, woodDark, 0, VINTEUM.topY - 0.04, 0).castShadow = true;
    const felt = this._box(g, 1.16, 0.03, 0.91, this.vinteumFeltMat, 0, VINTEUM.topY + 0.005, 0);
    felt.receiveShadow = true;
    for (const [lx, lz] of [[-0.56, -0.44], [0.56, -0.44], [-0.56, 0.44], [0.56, 0.44]]) {
      this._box(g, 0.08, VINTEUM.topY - 0.06, 0.08, woodDark, lx, (VINTEUM.topY - 0.06) / 2, lz);
    }
    const chOpp = this._makeChair(0x7a4a28);
    chOpp.position.set(0, 0, -0.92); chOpp.rotation.y = 0; g.add(chOpp);
    const chPlayer = this._makeChair(0x8a4a2a);
    chPlayer.position.set(0, 0, 0.98); chPlayer.rotation.y = Math.PI; g.add(chPlayer);
    this._makeBottle(g, -0.48, VINTEUM.topY + 0.02, -0.32, 0xb8432f);
  }

  setFelt(colorKey) {
    const c = FELTS[colorKey] ?? (typeof colorKey === 'number' ? colorKey : FELTS.verde);
    this.feltMat.color.setHex(c);
    this.vinteumFeltMat.color.setHex(c);
  }
  setCardBack(styleKey) {
    this.cardBackStyle = styleKey;
    const old = this._backTex;
    this._backTex = cardBackTexture(styleKey);
    // atualiza versos já em cena (mão, mesa, deck)
    this.scene.traverse((o) => {
      if (o.userData.isCardBack) { o.material.map = this._backTex; o.material.needsUpdate = true; }
    });
    if (old) old.dispose();
  }

  // ---------- personagens ----------
  _member(id) {
    return CAST.find((m) => m.id === id) || CAST[0];
  }
  _buildCharacter(member) {
    const skin = this._mat(new THREE.Color(member.skin).getHex(), 0.65);
    const shirt = this._mat(new THREE.Color(member.shirt).getHex(), 0.9);
    const pants = this._mat(new THREE.Color(member.pants).getHex(), 0.9);
    const hairMat = this._mat(new THREE.Color(member.hair.color).getHex(), 0.95);
    const group = new THREE.Group();
    // pernas sentado: coxa horizontal, canela vertical, sapato
    for (const s of [-1, 1]) {
      const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.105, 0.3, 4, 10), pants);
      thigh.position.set(s * 0.16, 0.47, 0.22);
      thigh.rotation.x = Math.PI / 2 - 0.12;
      thigh.castShadow = true; group.add(thigh);
      const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.28, 4, 10), pants);
      shin.position.set(s * 0.17, 0.24, 0.44);
      group.add(shin);
      this._box(group, 0.13, 0.08, 0.27, this._mat(0x2b2118, 0.7), s * 0.17, 0.04, 0.52);
    }
    // tronco (upper = pivô no quadril, p/ capotar/comemorar)
    const upper = new THREE.Group(); upper.position.y = 0.5; group.add(upper);
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.285, 0.34, 6, 16), shirt);
    torso.position.y = 0.3; torso.scale.set(1.08, 1, 0.8);
    torso.castShadow = true; upper.add(torso);
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.035, 8, 18),
      this._mat(new THREE.Color(member.shirt).multiplyScalar(0.75).getHex(), 0.9));
    collar.position.y = 0.62; collar.rotation.x = Math.PI / 2 - 0.25; upper.add(collar);
    // cabeça
    const head = new THREE.Group(); head.position.y = 0.86; upper.add(head);
    const skull = this._sph(head, 0.215, skin, 0, 0, 0, 22);
    skull.scale.set(0.94, 1.05, 0.98); skull.castShadow = true;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.33, 0.33),
      new THREE.MeshStandardMaterial({ map: faceTexture(member), transparent: true, roughness: 0.7 }));
    // à frente da superfície do crânio, senão o centro do rosto fica escondido
    face.position.set(0, -0.015, 0.215); head.add(face);
    // cabelo / chapéu (inclinado pra trás, sem cobrir o rosto)
    const style = member.hair.style;
    if (style === 'curto' || style === 'coque') {
      const cap = new THREE.Mesh(
        new THREE.SphereGeometry(0.228, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.4), hairMat);
      cap.position.set(0, 0.075, -0.045);
      cap.rotation.x = 0.3;
      cap.scale.set(0.96, 1.02, 1);
      head.add(cap);
    }
    if (style === 'coque') this._sph(head, 0.11, hairMat, 0, 0.2, -0.17, 14);
    if (style === 'bone') {
      // boné virado: aba pra trás, rosto livre
      const brim = this._cyl(head, 0.16, 0.18, 0.03, this._mat(0x27355e, 0.85), 0, 0.13, -0.25, 16);
      brim.scale.z = 1.25; brim.rotation.x = -0.1;
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.232, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.37),
        this._mat(0x27355e, 0.85));
      dome.position.set(0, 0.09, -0.045); dome.rotation.x = 0.3; head.add(dome);
    }
    if (style === 'chapeu') {
      this._cyl(head, 0.34, 0.36, 0.035, this._mat(0xc9a15e, 0.9), 0, 0.13, 0, 24);
      this._cyl(head, 0.185, 0.21, 0.19, this._mat(0xc9a15e, 0.9), 0, 0.23, 0, 20);
      this._cyl(head, 0.215, 0.215, 0.06, this._mat(0x6e3b2a, 0.85), 0, 0.16, 0, 20);
    }
    if (style === 'moicano') {
      const mohawk = this._box(head, 0.07, 0.24, 0.42, hairMat, 0, 0.24, -0.02);
      mohawk.rotation.x = -0.1;
      const tip = this._box(head, 0.07, 0.17, 0.2, hairMat, 0, 0.22, 0.16);
      tip.rotation.x = 0.35;
    }
    // braços com ombro/cotovelo articulados
    const makeArm = (side) => {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.315, 0.5, 0.02);
      upper.add(shoulder);
      const sleeve = this._sph(shoulder, 0.125, shirt, 0, -0.02, 0, 14);
      sleeve.scale.y = 1.15;
      const upperArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.082, 0.2, 4, 10), skin);
      upperArm.position.y = -0.19; upperArm.castShadow = true; shoulder.add(upperArm);
      const elbow = new THREE.Group(); elbow.position.y = -0.34; shoulder.add(elbow);
      const fore = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.18, 4, 10), skin);
      fore.position.y = -0.15; elbow.add(fore);
      const hand = this._sph(elbow, 0.082, skin, 0, -0.32, 0, 12);
      hand.scale.set(0.9, 1.1, 0.9);
      shoulder.rotation.x = -0.52;
      shoulder.rotation.z = side * 0.14;
      elbow.rotation.x = -0.55;
      return { shoulder, elbow, hand };
    };
    const armL = makeArm(-1);
    const armR = makeArm(1);
    // copinho na mão direita
    const cup = new THREE.Group(); cup.position.set(0, -0.36, 0.03); armR.elbow.add(cup);
    this._cyl(cup, 0.045, 0.036, 0.11, new THREE.MeshStandardMaterial({
      color: 0xd8ecf5, roughness: 0.1, transparent: true, opacity: 0.5,
    }), 0, 0.03, 0, 12);
    this._cyl(cup, 0.04, 0.033, 0.07, this._mat(0xf0a832, 0.3), 0, 0.015, 0, 12);
    this._cyl(cup, 0.043, 0.043, 0.025, this._mat(0xfff6e0, 0.9), 0, 0.065, 0, 12);

    group.scale.setScalar(member.scale || 1);
    return {
      member, group, upper, head, face, armL, armR,
      phase: Math.random() * Math.PI * 2,
      slumped: false, busy: false, blinkT: 2 + Math.random() * 3,
      zzzT: 0, speechSprite: null, baseUpperX: 0,
    };
  }
  _disposeCharacter(ch) {
    if (!ch) return;
    this.scene.remove(ch.group);
    ch.group.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        if (o.material.map) o.material.map.dispose();
        o.material.dispose();
      }
    });
  }
  seatPlayers(castIds) {
    this._clearSpeech();
    for (const p of this.players) this._disposeCharacter(p);
    this.players = [];
    const ids = (castIds || []).slice(0, 7);
    ids.forEach((id, i) => {
      const ch = this._buildCharacter(this._member(id));
      const pos = this._seatPos(i, ids.length, 1.5);
      ch.group.position.copy(pos);
      ch.group.rotation.y = Math.atan2(TABLE.x - pos.x, TABLE.z - pos.z);
      ch.seatIndex = i;
      this.scene.add(ch.group);
      this.players.push(ch);
    });
    this._layoutChairs(ids.length);
    // doses antigas saem (assentos mudaram)
    for (const key of [...this.doseGroups.keys()]) {
      if (key >= 0) { this.scene.remove(this.doseGroups.get(key)); this.doseGroups.delete(key); }
    }
  }
  seatOpponent(castId) {
    this._clearSpeech();
    this._disposeCharacter(this.opponent);
    this.opponent = null;
    if (!castId) return;
    const ch = this._buildCharacter(this._member(castId));
    ch.group.position.set(VINTEUM.x, 0, VINTEUM.z - 0.88);
    ch.group.rotation.y = 0; // de frente pro jogador
    ch.seatIndex = -2;
    this.scene.add(ch.group);
    this.opponent = ch;
  }
  _charAt(index) {
    if (this.mode === 'vinteum' && index === 0 && this.opponent) return this.opponent;
    if (this.players[index]) return this.players[index];
    if (index === this.players.length && this.opponent) return this.opponent;
    return null;
  }

  animateCharacter(index, action) {
    const ch = this._charAt(index);
    if (!ch) return Promise.resolve();
    if (action === 'idle') return Promise.resolve(); // idle é o loop ambiente
    const { upper, head, armL, armR } = ch;
    const rest = { ux: 0, hx: 0, hz: 0, ls: -0.52, le: -0.55, rs: -0.52, re: -0.55 };
    const snap = () => ({
      ux: upper.rotation.x, hx: head.rotation.x, hz: head.rotation.z,
      ls: armL.shoulder.rotation.x, le: armL.elbow.rotation.x,
      rs: armR.shoulder.rotation.x, re: armR.elbow.rotation.x,
    });
    const apply = (p) => {
      upper.rotation.x = p.ux; head.rotation.x = p.hx; head.rotation.z = p.hz;
      armL.shoulder.rotation.x = p.ls; armL.elbow.rotation.x = p.le;
      armR.shoulder.rotation.x = p.rs; armR.elbow.rotation.x = p.re;
    };
    const poseTo = (target, dur) => {
      const from = snap();
      return this._tween(dur, (k) => {
        const p = {};
        for (const key of Object.keys(rest)) p[key] = lerp(from[key], target[key] ?? from[key], k);
        apply(p);
      });
    };
    ch.busy = true;
    const done = (p) => p.then(() => { ch.busy = false; });
    switch (action) {
      case 'jogarCarta':
        return done(poseTo({ ux: 0.22, rs: -1.3, re: -0.25 }, 0.34)
          .then(() => poseTo({ rs: -1.05, re: -0.7 }, 0.16))
          .then(() => poseTo(rest, 0.42)));
      case 'beber':
        return done(poseTo({ rs: -1.15, re: -2.05, hx: -0.12 }, 0.45)
          .then(() => poseTo({ hx: -0.34 }, 0.5))
          .then(() => poseTo(rest, 0.5)));
      case 'comemorar': {
        const baseY = ch.group.position.y;
        const bounce = this._tween(1.25, (k, raw) => {
          ch.group.position.y = baseY + Math.abs(Math.sin(raw * Math.PI * 3)) * 0.09;
        }, (k) => k);
        return done(Promise.all([
          poseTo({ ls: -2.95, le: -0.3, rs: -2.95, re: -0.3, hx: -0.18 }, 0.3)
            .then(() => poseTo({ ls: -2.6, rs: -2.6 }, 0.3))
            .then(() => poseTo({ ls: -2.95, rs: -2.95 }, 0.3))
            .then(() => poseTo(rest, 0.35)),
          bounce,
        ]).then(() => { ch.group.position.y = baseY; }));
      }
      case 'capotar':
        ch.slumped = true;
        return done(poseTo({ ux: 0.92, hx: 0.35, hz: 0.22, ls: -1.35, le: -0.15, rs: -1.35, re: -0.15 }, 0.85));
      case 'levantar':
        ch.slumped = false;
        return done(poseTo(rest, 0.7));
      case 'pensar':
        return done(poseTo({ rs: -0.85, re: -2.35, hz: 0.2, hx: 0.14 }, 0.45)
          .then(() => this._tween(0.8, (k, raw) => { head.rotation.z = 0.2 + Math.sin(raw * 9) * 0.03; }, (k) => k))
          .then(() => poseTo(rest, 0.45)));
      default:
        ch.busy = false;
        return Promise.resolve();
    }
  }

  _tickCharacters(dt) {
    const all = [...this.players, ...(this.opponent ? [this.opponent] : [])];
    for (const ch of all) {
      const t = this.time + ch.phase;
      if (!ch.busy && !ch.slumped) {
        ch.upper.position.y = 0.5 + Math.sin(t * 1.7) * 0.012;
        ch.head.rotation.y = Math.sin(t * 0.55) * 0.16;
        ch.head.rotation.x = -0.08; // rosto levantado pra câmera/jogador
        ch.armL.shoulder.rotation.x = -0.52 + Math.sin(t * 1.7) * 0.045;
        ch.armR.shoulder.rotation.x = -0.52 + Math.cos(t * 1.45) * 0.045;
      } else if (ch.slumped) {
        ch.upper.position.y = 0.5 + Math.sin(t * 0.9) * 0.008; // respiração de sono
        ch.zzzT -= dt;
        if (ch.zzzT <= 0) {
          ch.zzzT = 1.4;
          const headPos = new THREE.Vector3();
          ch.head.getWorldPosition(headPos);
          this._spawnParticle('sono', headPos.add(new THREE.Vector3(0.15, 0.25, 0)),
            new THREE.Vector3(0.12, 0.35, 0), 0.22, 1.8);
        }
      }
      // piscar
      ch.blinkT -= dt;
      if (ch.blinkT <= 0) {
        ch.blinkT = 2.2 + Math.random() * 3.4;
        const face = ch.face;
        this._tween(0.22, (k, raw) => { face.scale.y = 1 - Math.sin(raw * Math.PI) * 0.5; }, (k) => k)
          .then(() => { face.scale.y = 1; });
      }
    }
  }

  // Fila de balões: no máximo 2 na tela, um por personagem, sem texto
  // duplicado ao mesmo tempo e sem sobreposição (o 2º sobe se estiver perto).
  speech(index, text) {
    const ch = this._charAt(index);
    if (!ch || !text) return;
    if (!this._speechActive) { this._speechActive = []; this._speechQueue = []; }
    const clean = String(text);
    const dup = [...this._speechActive, ...this._speechQueue].some((e) => e.text === clean);
    if (dup) return;
    const queued = this._speechQueue.find((e) => e.ch === ch);
    if (queued) { queued.text = clean; return; } // uma fala pendente por personagem
    const entry = { ch, text: clean, sprite: null, expires: 0, fading: false };
    if (this._speechActive.length < 2 && !this._speechActive.some((e) => e.ch === ch)) {
      this._showSpeech(entry);
    } else {
      if (this._speechQueue.length >= 6) this._speechQueue.shift();
      this._speechQueue.push(entry);
    }
  }
  _showSpeech(entry) {
    const { ch, text } = entry;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: speechTexture(text), transparent: true, depthWrite: false,
    }));
    const headPos = new THREE.Vector3();
    ch.head.getWorldPosition(headPos);
    let x = headPos.x;
    if (this.mode === 'mesa') x = clamp(x, -0.95, 0.95);
    if (this.mode === 'vinteum') x = clamp(x, VINTEUM.x - 0.3, VINTEUM.x + 0.3);
    let y = headPos.y + 0.52;
    // sem sobreposição: se o outro balão está perto na horizontal, este sobe
    for (const other of this._speechActive) {
      if (other.sprite && Math.abs(other.sprite.position.x - x) < 0.95) {
        y = Math.max(y, other.sprite.position.y + 0.46);
      }
    }
    sprite.position.set(x, y, headPos.z);
    sprite.scale.set(0.01, 0.01, 1);
    this.scene.add(sprite);
    entry.sprite = sprite;
    entry.expires = this.time + 2.6; // tempo de leitura
    ch.speechSprite = sprite;
    this._speechActive.push(entry);
    const targetW = clamp(0.58 + text.length * 0.009, 0.64, 0.8);
    this._tween(0.22, (k) => sprite.scale.set(targetW * k, targetW * 0.5 * k, 1), easeOut);
  }
  _tickSpeech() {
    if (!this._speechActive) return;
    for (let i = this._speechActive.length - 1; i >= 0; i--) {
      const entry = this._speechActive[i];
      if (entry.fading || this.time < entry.expires) continue;
      entry.fading = true;
      const sprite = entry.sprite;
      this._tween(0.4, (k) => { sprite.material.opacity = 1 - k; }, (k) => k)
        .then(() => {
          this.scene.remove(sprite);
          sprite.material.map.dispose(); sprite.material.dispose();
          if (entry.ch.speechSprite === sprite) entry.ch.speechSprite = null;
          const idx = this._speechActive.indexOf(entry);
          if (idx >= 0) this._speechActive.splice(idx, 1);
          this._promoteSpeech();
        });
    }
  }
  _promoteSpeech() {
    while (this._speechActive.length < 2 && this._speechQueue.length) {
      const nextIdx = this._speechQueue.findIndex(
        (e) => !this._speechActive.some((a) => a.ch === e.ch));
      if (nextIdx < 0) return;
      const [next] = this._speechQueue.splice(nextIdx, 1);
      // personagem pode ter saído da mesa enquanto esperava
      if (!this.players.includes(next.ch) && this.opponent !== next.ch) continue;
      this._showSpeech(next);
    }
  }
  _clearSpeech() {
    if (!this._speechActive) return;
    for (const entry of this._speechActive) {
      if (entry.sprite) {
        this.scene.remove(entry.sprite);
        entry.sprite.material.map.dispose(); entry.sprite.material.dispose();
      }
      if (entry.ch.speechSprite === entry.sprite) entry.ch.speechSprite = null;
    }
    this._speechActive = [];
    this._speechQueue = [];
  }

  // ---------- partículas / emotes ----------
  _spawnParticle(key, pos, vel, size, life) {
    if (!this._emoteTex) this._emoteTex = {};
    if (!this._emoteTex[key]) this._emoteTex[key] = emoteTexture(key);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: this._emoteTex[key], transparent: true, depthWrite: false,
    }));
    sprite.position.copy(pos);
    sprite.scale.set(size, size, 1);
    this.scene.add(sprite);
    this.particles.push({ sprite, vel, life, age: 0, size, spin: (Math.random() - 0.5) * 2.4 });
  }
  _tickParticles(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.age += dt;
      p.vel.y -= dt * 0.55;
      p.sprite.position.addScaledVector(p.vel, dt);
      p.sprite.material.rotation += p.spin * dt;
      const k = p.age / p.life;
      p.sprite.material.opacity = k < 0.65 ? 1 : 1 - (k - 0.65) / 0.35;
      if (k >= 1) {
        this.scene.remove(p.sprite);
        p.sprite.material.dispose();
        this.particles.splice(i, 1);
      }
    }
  }
  emoteBurst(key) {
    const center = this.mode === 'vinteum'
      ? new THREE.Vector3(VINTEUM.x, 1.35, VINTEUM.z)
      : new THREE.Vector3(TABLE.x, 1.4, TABLE.z);
    // ícone grande no centro + chuva de partículas
    this._spawnParticle(key, center.clone(), new THREE.Vector3(0, 0.55, 0), 0.62, 1.15);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + Math.random() * 0.3;
      this._spawnParticle(key,
        center.clone().add(new THREE.Vector3(Math.cos(a) * 0.25, -0.1, Math.sin(a) * 0.25)),
        new THREE.Vector3(Math.cos(a) * (0.7 + Math.random() * 0.7), 1.5 + Math.random() * 0.9, Math.sin(a) * (0.7 + Math.random() * 0.7)),
        0.17 + Math.random() * 0.1, 1.25 + Math.random() * 0.4);
    }
  }

  // ---------- cartas ----------
  _makeCardMesh(card, faceDown = false) {
    const group = new THREE.Group();
    const w = 0.155, h = 0.232;
    const key = `${card.rank}|${card.suit}|${card.special || ''}`;
    if (!this._faceTexCache.has(key)) this._faceTexCache.set(key, cardFaceTexture(card));
    const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
      new THREE.MeshStandardMaterial({ map: this._faceTexCache.get(key), roughness: 0.55 }));
    face.position.z = 0.0016;
    const back = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
      new THREE.MeshStandardMaterial({ map: this._backTex, roughness: 0.55 }));
    back.position.z = -0.0016;
    back.rotation.y = Math.PI;
    back.userData.isCardBack = true;
    group.add(face, back);
    group.userData.card = card;
    group.userData.face = face;
    group.userData.back = back;
    if (faceDown) group.rotation.y = Math.PI;
    return group;
  }

  dealHand(cards, { onTap } = {}) {
    for (const h of this.hand) this.handGroup.remove(h.mesh);
    this.hand = [];
    this.handOnTap = onTap || null;
    this.playable = null;
    (cards || []).forEach((card, i) => {
      const mesh = this._makeCardMesh(card);
      mesh.userData.cardId = card.id;
      mesh.traverse((o) => { o.userData.cardId = card.id; });
      this.handGroup.add(mesh);
      this.hand.push({ id: card.id, card, mesh, lift: 0 });
      mesh.position.set(0, -0.75, -0.62);
      const entry = this.hand[this.hand.length - 1];
      const delay = i * 0.07;
      const tw = this._tween(0.45, (k) => { entry.dealK = k; this._layoutHand(); }, easeOut);
      this.tweens[this.tweens.length - 1].t = -delay;
      entry.dealK = 0;
      void tw;
    });
    this._layoutHand();
  }
  _layoutHand() {
    const n = this.hand.length;
    if (!n) return;
    const spread = n > 1 ? Math.min(0.042, 0.24 / (n - 1)) : 0;
    this.hand.forEach((entry, i) => {
      const off = i - (n - 1) / 2;
      const isHover = entry.id === this.hoverId;
      const isPlayable = !this.playable || this.playable.has(entry.id);
      const lift = (isHover ? 0.045 : 0) + (this.playable && isPlayable ? 0.024 : 0);
      const k = entry.dealK ?? 1;
      // mão mais alta e maior: cartas inteiras acima da barra de ações
      entry.mesh.position.set(
        off * spread,
        lerp(-0.75, -0.28 - Math.abs(off) * 0.011 + lift, k),
        -0.62 - Math.abs(off) * 0.006 + (isHover ? 0.03 : 0),
      );
      entry.mesh.rotation.set(-0.3, off * 0.045, -off * 0.075);
      const s = 0.66 * (isHover ? 1.16 : 1);
      entry.mesh.scale.setScalar(s);
      const dim = this.playable && !isPlayable ? 0.42 : 1;
      entry.mesh.userData.face.material.color.setScalar(dim);
      entry.mesh.userData.back.material.color.setScalar(dim);
      entry.mesh.renderOrder = i;
    });
  }
  highlightHand(ids) {
    this.playable = ids ? new Set(ids) : null;
    this._layoutHand();
  }
  removeFromHand(cardId) {
    const idx = this.hand.findIndex((h) => h.id === cardId);
    if (idx < 0) return Promise.resolve();
    const [entry] = this.hand.splice(idx, 1);
    const from = entry.mesh.position.clone();
    const p = this._tween(0.4, (k) => {
      entry.mesh.position.set(from.x, from.y + k * 0.34, from.z - k * 0.3);
      entry.mesh.rotation.x = -0.3 - k * 0.9;
      entry.mesh.scale.setScalar(0.66 * (1 - k * 0.35));
    }, easeOut).then(() => this.handGroup.remove(entry.mesh));
    this._layoutHand();
    return p;
  }
  _bindPointer() {
    this.raycaster = new THREE.Raycaster();
    let downX = 0, downY = 0, downId = null;
    const pick = (ev) => {
      const rect = this.canvas.getBoundingClientRect();
      const nx = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      this.raycaster.setFromCamera(new THREE.Vector2(nx, ny), this.camera);
      const meshes = this.hand.map((h) => h.mesh);
      const hits = this.raycaster.intersectObjects(meshes, true);
      return hits.length ? hits[0].object.userData.cardId : null;
    };
    this._onPointerDown = (ev) => { downX = ev.clientX; downY = ev.clientY; downId = pick(ev); };
    this._onPointerMove = (ev) => {
      if (ev.pointerType !== 'mouse') return;
      const id = pick(ev);
      if (id !== this.hoverId) {
        this.hoverId = id;
        this.canvas.style.cursor = id ? 'pointer' : '';
        this._layoutHand();
      }
    };
    this._onPointerUp = (ev) => {
      const moved = Math.hypot(ev.clientX - downX, ev.clientY - downY);
      if (moved < 9 && downId !== null && downId !== undefined) {
        const id = pick(ev);
        if (id === downId && this.handOnTap) this.handOnTap(id);
      }
      downId = null;
    };
    this.canvas.addEventListener('pointerdown', this._onPointerDown);
    this.canvas.addEventListener('pointermove', this._onPointerMove);
    this.canvas.addEventListener('pointerup', this._onPointerUp);
  }

  playCardToTable(seatIndex, card) {
    const vinteum = this.mode === 'vinteum';
    const mesh = this._makeCardMesh(card);
    this.scene.add(mesh);
    let from;
    if (seatIndex === -1) {
      // sai da mão do jogador (se estiver lá, remove do leque)
      const idx = this.hand.findIndex((h) => h.id === card.id);
      if (idx >= 0) {
        const [entry] = this.hand.splice(idx, 1);
        this.handGroup.remove(entry.mesh);
        this._layoutHand();
      }
      from = vinteum
        ? new THREE.Vector3(VINTEUM.x, 1.25, VINTEUM.z + 1.1)
        : new THREE.Vector3(TABLE.x, 1.3, TABLE.z + 1.55);
    } else if (vinteum) {
      from = new THREE.Vector3(VINTEUM.x, 1.2, VINTEUM.z - 0.75);
    } else {
      const p = this._seatPos(seatIndex, Math.max(1, this.players.length), 1.25);
      from = new THREE.Vector3(p.x, 1.25, p.z);
    }
    const n = this.tableCards.length;
    let to, rotZ;
    if (vinteum) {
      to = new THREE.Vector3(
        VINTEUM.x + (seatIndex === -1 ? -0.22 : 0.22) + (n % 2) * 0.05,
        VINTEUM.topY + 0.03 + n * 0.004,
        VINTEUM.z + (seatIndex === -1 ? 0.16 : -0.16));
      rotZ = (n % 3 - 1) * 0.22;
    } else {
      const a = Math.PI / 2 + n * (Math.PI * 2 / Math.max(4, this.players.length + 1));
      to = new THREE.Vector3(
        TABLE.x + Math.cos(a) * 0.42,
        TABLE.topY + 0.035 + n * 0.005,
        TABLE.z + Math.sin(a) * 0.42);
      rotZ = -a + Math.PI / 2 + (n % 3 - 1) * 0.15;
    }
    mesh.position.copy(from);
    mesh.rotation.set(-0.4, 0, 0);
    this.tableCards.push(mesh);
    const mid = from.clone().lerp(to, 0.5); mid.y += 0.42;
    return this._tween(0.55, (k) => {
      const a = from.clone().lerp(mid, k);
      const b = mid.clone().lerp(to, k);
      mesh.position.copy(a.lerp(b, k));
      mesh.rotation.x = lerp(-0.4, -Math.PI / 2, k);
      mesh.rotation.z = lerp(0, rotZ, k);
      mesh.rotation.y = Math.sin(k * Math.PI) * 0.6;
    }, easeInOut).then(() => { mesh.rotation.set(-Math.PI / 2, 0, rotZ); });
  }
  clearTableCards() {
    for (const mesh of this.tableCards) {
      const m = mesh;
      const y0 = m.position.y;
      this._tween(0.35, (k) => {
        m.position.y = y0 + k * 0.3;
        m.scale.setScalar(1 - k * 0.9);
      }, easeOut).then(() => this.scene.remove(m));
    }
    this.tableCards = [];
    if (this.oppCardGroup) {
      this.scene.remove(this.oppCardGroup);
      this.oppCardGroup = null;
    }
  }
  setVira(card) {
    if (this.viraMesh) { this.scene.remove(this.viraMesh); this.viraMesh = null; }
    if (this.viraRing) { this.scene.remove(this.viraRing); this.viraRing = null; }
    if (!card) return;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.014, 8, 32),
      new THREE.MeshStandardMaterial({ color: 0xf4c542, roughness: 0.3, metalness: 0.6, emissive: 0x6e4a00 }));
    ring.rotation.x = Math.PI / 2;
    ring.position.set(TABLE.x, TABLE.topY + 0.035, TABLE.z);
    this.scene.add(ring);
    this.viraRing = ring;
    const mesh = this._makeCardMesh(card);
    mesh.position.set(TABLE.x, TABLE.topY + 0.045, TABLE.z);
    mesh.rotation.set(-Math.PI / 2 + 0.18, 0, 0.35);
    mesh.scale.setScalar(1.08);
    this.scene.add(mesh);
    this.viraMesh = mesh;
    const y0 = mesh.position.y;
    this._tween(0.5, (k, raw) => {
      mesh.position.y = y0 + Math.sin(raw * Math.PI) * 0.16;
      mesh.rotation.z = 0.35 + (1 - k) * 2.2;
    }, easeOut);
  }
  showOpponentCards(seatIndex, cards) {
    if (this.oppCardGroup) { this.scene.remove(this.oppCardGroup); this.oppCardGroup = null; }
    if (!cards || !cards.length) return;
    const group = new THREE.Group();
    const vinteum = this.mode === 'vinteum';
    if (vinteum) {
      group.position.set(VINTEUM.x, VINTEUM.topY + 0.06, VINTEUM.z - 0.38);
      group.rotation.y = 0;
    } else {
      const p = this._seatPos(seatIndex, Math.max(1, this.players.length), 1.02);
      group.position.set(p.x, TABLE.topY + 0.06, p.z);
      group.rotation.y = Math.atan2(TABLE.x - p.x, TABLE.z - p.z);
    }
    cards.forEach((card, i) => {
      const off = i - (cards.length - 1) / 2;
      const holder = new THREE.Group();
      // no 21 a câmera recuou: cartas do adversário maiores pra continuar legíveis
      holder.position.set(off * (vinteum ? 0.11 : 0.075), Math.abs(off) * -0.008, Math.abs(off) * -0.012);
      holder.rotation.set(-0.55, 0, -off * 0.09);
      const mesh = this._makeCardMesh(card, true); // verso voltado pro centro/jogador
      mesh.scale.setScalar(vinteum ? 1.2 : 0.82);
      holder.add(mesh);
      group.add(holder);
    });
    this.scene.add(group);
    this.oppCardGroup = group;
  }

  // ---------- doses ----------
  setDoses(seatIndex, n) {
    const key = seatIndex;
    if (this.doseGroups.has(key)) {
      this.scene.remove(this.doseGroups.get(key));
      this.doseGroups.delete(key);
    }
    const count = clamp(Math.round(n) || 0, 0, 8);
    if (count <= 0) return;
    const group = new THREE.Group();
    const vinteum = this.mode === 'vinteum';
    let base, yaw;
    if (vinteum) {
      base = new THREE.Vector3(VINTEUM.x + 0.48, VINTEUM.topY + 0.02,
        VINTEUM.z + (seatIndex === -1 ? 0.34 : -0.34));
      yaw = seatIndex === -1 ? Math.PI : 0;
    } else if (seatIndex === -1) {
      base = new THREE.Vector3(TABLE.x + 0.52, TABLE.topY + 0.02, TABLE.z + 0.86);
      yaw = Math.PI;
    } else {
      const p = this._seatPos(seatIndex, Math.max(1, this.players.length), 0.86);
      base = new THREE.Vector3(p.x, TABLE.topY + 0.02, p.z);
      yaw = Math.atan2(TABLE.x - p.x, TABLE.z - p.z);
    }
    group.position.copy(base);
    group.rotation.y = yaw;
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0xd8ecf5, roughness: 0.1, transparent: true, opacity: 0.45,
    });
    for (let i = 0; i < count; i++) {
      const row = Math.floor(i / 4), colI = i % 4;
      const cx = (colI - Math.min(count, 4) / 2 + 0.5) * 0.105;
      const cz = row * 0.11;
      const cup = new THREE.Group();
      cup.position.set(cx, 0, cz);
      group.add(cup);
      this._cyl(cup, 0.04, 0.032, 0.1, glassMat, 0, 0.05, 0, 12);
      const liquid = this._cyl(cup, 0.035, 0.029, 0.062, this._mat(0xf0a832, 0.25), 0, 0.036, 0, 12);
      liquid.scale.y = 0.01;
      this._cyl(cup, 0.038, 0.038, 0.02, this._mat(0xfff6e0, 0.9), 0, 0.072, 0, 12).visible = false;
      const foam = cup.children[2];
      const delay = i * 0.09;
      const tw = this._tween(0.4, (k) => {
        liquid.scale.y = Math.max(0.01, k);
        foam.visible = k > 0.75;
        cup.position.y = Math.sin(k * Math.PI) * 0.02;
      }, easeOut);
      this.tweens[this.tweens.length - 1].t = -delay;
      void tw;
    }
    this.scene.add(group);
    this.doseGroups.set(key, group);
  }

  // ---------- sinuca ----------
  _buildPoolTable() {
    const g = new THREE.Group(); g.position.set(POOL.x, 0, POOL.z); this.scene.add(g);
    this.poolGroup = g;
    const wood = this._mat(0x5a3620, 0.6);
    const woodDark = this._mat(0x3d2413, 0.7);
    const feltMat = new THREE.MeshStandardMaterial({ color: 0x1e7a4a, roughness: 0.98 });
    // corpo + pernas
    this._box(g, POOL.w + 0.34, 0.24, POOL.l + 0.34, wood, 0, POOL.topY - 0.16, 0).castShadow = true;
    for (const [lx, lz] of [[-0.55, -1.05], [0.55, -1.05], [-0.55, 1.05], [0.55, 1.05]]) {
      this._box(g, 0.16, POOL.topY - 0.26, 0.16, woodDark, lx, (POOL.topY - 0.26) / 2, lz).castShadow = true;
    }
    const felt = this._box(g, POOL.w, 0.05, POOL.l, feltMat, 0, POOL.topY - 0.025, 0);
    felt.receiveShadow = true;
    // tabelas (cushions)
    const cushMat = this._mat(0x17603a, 0.95);
    const cw = 0.075, ch = 0.075;
    for (const s of [-1, 1]) {
      this._box(g, cw, ch, POOL.l + cw * 2, cushMat, s * (POOL.w / 2 + cw / 2), POOL.topY + 0.018, 0);
      this._box(g, POOL.w + cw * 2, ch, cw, cushMat, 0, POOL.topY + 0.018, s * (POOL.l / 2 + cw / 2));
      this._box(g, 0.17, 0.1, POOL.l + 0.34, wood, s * (POOL.w / 2 + 0.115), POOL.topY + 0.01, 0);
      this._box(g, POOL.w + 0.4, 0.1, 0.17, wood, 0, POOL.topY + 0.01, s * (POOL.l / 2 + 0.115));
    }
    // caçapas
    const pocketMat = this._mat(0x0d0d10, 0.9);
    const rimMat = this._mat(0xc9a15e, 0.35, { metalness: 0.6 });
    for (const [px, pz] of [
      [-POOL.w / 2, -POOL.l / 2], [POOL.w / 2, -POOL.l / 2],
      [-POOL.w / 2, 0], [POOL.w / 2, 0],
      [-POOL.w / 2, POOL.l / 2], [POOL.w / 2, POOL.l / 2],
    ]) {
      this._cyl(g, 0.062, 0.05, 0.09, pocketMat, px, POOL.topY + 0.005, pz, 18);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.012, 8, 22), rimMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.set(px, POOL.topY + 0.05, pz);
      g.add(rim);
    }
    // marcadores (diamantes) nas tabelas
    const sightMat = new THREE.MeshBasicMaterial({ color: 0xf2e3c6 });
    for (let i = 1; i <= 3; i++) {
      for (const s of [-1, 1]) {
        const z = -POOL.l / 2 + (i * POOL.l) / 4;
        const d1 = this._box(g, 0.035, 0.012, 0.035, sightMat, s * (POOL.w / 2 + 0.115), POOL.topY + 0.065, z);
        d1.rotation.y = Math.PI / 4;
      }
    }
    // taco (cue) — escondido até mirar/tacar
    this.cue = new THREE.Group();
    const cueMat = this._mat(0xd9b48f, 0.5);
    const shaft = this._cyl(this.cue, 0.011, 0.02, 1.45, cueMat, 0, 0, -0.725, 10);
    shaft.rotation.x = Math.PI / 2;
    const butt = this._cyl(this.cue, 0.021, 0.024, 0.42, this._mat(0x4a2e5e, 0.6), 0, 0, -1.55, 10);
    butt.rotation.x = Math.PI / 2;
    this._cyl(this.cue, 0.012, 0.012, 0.025, this._mat(0x2a6ea8, 0.8), 0, 0, -0.012, 10).rotation.x = Math.PI / 2;
    this.cue.visible = false;
    this.scene.add(this.cue);
    // guia de mira
    this.aimLineMat = new THREE.LineDashedMaterial({
      color: 0xfff2b8, dashSize: 0.07, gapSize: 0.05, transparent: true, opacity: 0.95,
    });
    this.aimLine = new THREE.Line(new THREE.BufferGeometry(), this.aimLineMat);
    this.aimLine.visible = false;
    this.aimLine.frustumCulled = false;
    this.scene.add(this.aimLine);
    this.ghostBall = new THREE.Mesh(new THREE.SphereGeometry(BALL_R, 18, 12),
      new THREE.MeshBasicMaterial({ color: 0xfff2b8, transparent: true, opacity: 0.35, wireframe: true }));
    this.ghostBall.visible = false;
    this.scene.add(this.ghostBall);
    this._cueState = null;
  }
  _poolTo3D(x, y) {
    return new THREE.Vector3(
      POOL.x + (x / 50) * (POOL.w / 2),
      POOL.topY + BALL_R,
      POOL.z + (y / 100) * (POOL.l / 2));
  }
  poolSetup(balls) {
    for (const entry of this.poolBalls.values()) this.scene.remove(entry.mesh);
    this.poolBalls.clear();
    for (const ball of balls || []) {
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(BALL_R, 22, 16),
        new THREE.MeshStandardMaterial({ map: ballTexture(ball.id), roughness: 0.18, metalness: 0.05 }));
      mesh.castShadow = true;
      mesh.position.copy(this._poolTo3D(ball.x, ball.y));
      mesh.visible = !ball.pocketed;
      this.scene.add(mesh);
      this.poolBalls.set(ball.id, { mesh, vx: ball.vx || 0, vy: ball.vy || 0, pocketed: !!ball.pocketed });
    }
  }
  poolUpdate(balls) {
    for (const ball of balls || []) {
      let entry = this.poolBalls.get(ball.id);
      if (!entry) { this.poolSetup(balls); entry = this.poolBalls.get(ball.id); }
      if (!entry) continue;
      entry.vx = ball.vx || 0; entry.vy = ball.vy || 0;
      if (ball.pocketed && !entry.pocketed) {
        entry.pocketed = true;
        const mesh = entry.mesh;
        const y0 = mesh.position.y;
        this._tween(0.4, (k) => {
          mesh.position.y = y0 - k * 0.14;
          mesh.scale.setScalar(1 - k * 0.55);
        }, easeOut).then(() => { mesh.visible = false; });
      } else if (!ball.pocketed) {
        entry.pocketed = false;
        entry.mesh.visible = true;
        entry.mesh.scale.setScalar(1);
        entry.mesh.position.copy(this._poolTo3D(ball.x, ball.y));
      }
    }
  }
  _tickPoolRoll(dt) {
    for (const entry of this.poolBalls.values()) {
      if (entry.pocketed || !entry.mesh.visible) continue;
      const speed = Math.hypot(entry.vx, entry.vy);
      if (speed < 0.5) continue;
      // velocidade lógica -> m/s aprox. (100 unid. = 1.14 m)
      const axis = new THREE.Vector3(entry.vy, 0, -entry.vx).normalize();
      entry.mesh.rotateOnWorldAxis(axis, (speed * 0.0114 * dt) / BALL_R);
    }
  }
  poolAim(x, y, angle) {
    const from = this._poolTo3D(x, y);
    const dx = Math.cos(angle), dy = Math.sin(angle);
    // distância até a tabela na lógica
    let t = 400;
    if (dx > 0.001) t = Math.min(t, (50 - x) / dx);
    if (dx < -0.001) t = Math.min(t, (-50 - x) / dx);
    if (dy > 0.001) t = Math.min(t, (100 - y) / dy);
    if (dy < -0.001) t = Math.min(t, (-100 - y) / dy);
    const guideLen = Math.min(t, 78);
    const end = this._poolTo3D(x + dx * guideLen, y + dy * guideLen);
    const start = this._poolTo3D(x + dx * 3.2, y + dy * 3.2);
    this.aimLine.geometry.setFromPoints([start, end]);
    this.aimLine.computeLineDistances();
    this.aimLine.visible = true;
    this.ghostBall.position.copy(end);
    this.ghostBall.visible = true;
    // taco atrás da branca, levemente elevado
    this._cueState = { x, y, angle };
    this._placeCue(0.14);
    this.cue.visible = true;
  }
  _placeCue(gap) {
    if (!this._cueState) return;
    const { x, y, angle } = this._cueState;
    const dx = Math.cos(angle), dy = Math.sin(angle);
    const tip = this._poolTo3D(x - dx * (3.2 + gap * 88), y - dy * (3.2 + gap * 88));
    this.cue.position.set(tip.x, POOL.topY + BALL_R + 0.035, tip.z);
    // taco aponta +z local; gira pra direção da mira no plano XZ
    const dir3 = new THREE.Vector3(dx * (POOL.w / 100), 0, dy * (POOL.l / 200)).normalize();
    this.cue.rotation.set(0, Math.atan2(dir3.x, dir3.z), 0);
    this.cue.rotateX(-0.07);
  }
  poolHideAim() {
    this.aimLine.visible = false;
    this.ghostBall.visible = false;
    this.cue.visible = false;
    this._cueState = null;
  }
  poolCueShoot(angle, power = 0.6) {
    if (!this._cueState) {
      const white = this.poolBalls.get(0);
      if (white) {
        const lx = ((white.mesh.position.x - POOL.x) / (POOL.w / 2)) * 50;
        const ly = ((white.mesh.position.z - POOL.z) / (POOL.l / 2)) * 100;
        this._cueState = { x: lx, y: ly, angle };
      } else this._cueState = { x: 0, y: 55, angle };
    } else this._cueState.angle = angle;
    this.cue.visible = true;
    const pull = 0.1 + clamp(power, 0, 1) * 0.22;
    return this._tween(0.32, (k) => this._placeCue(0.14 + k * pull), easeOut)
      .then(() => this._tween(0.09, (k) => this._placeCue(0.14 + pull * (1 - k) - k * 0.1), (v) => v * v))
      .then(() => this._tween(0.3, (k) => this._placeCue(0.04 + k * 0.3), easeOut))
      .then(() => { this.cue.visible = false; });
  }

  dispose() {
    this._disposed = true;
    cancelAnimationFrame(this._raf);
    if (this._ro) this._ro.disconnect();
    window.removeEventListener('resize', this._onWinResize);
    this.canvas.removeEventListener('pointerdown', this._onPointerDown);
    this.canvas.removeEventListener('pointermove', this._onPointerMove);
    this.canvas.removeEventListener('pointerup', this._onPointerUp);
    this.scene.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) { if (m.map) m.map.dispose(); m.dispose(); }
      }
    });
    this.renderer.dispose();
  }
}
