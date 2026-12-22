// Cena 3D do Capotou! Boteco Mobile — boteco detalhado + quintal-praia,
// personagens low-poly próprios, cartas em leque, sinuca 3D.
// Sem arquivos externos: toda textura é desenhada por canvas (textures.js).
//
// MAPEAMENTO DA SINUCA (lógica -> 3D) — transform único e ISOTRÓPICO:
//   lógica: mesa 360x640, tabela 40; retângulo das faces 280x560 un.
//   3D:     feltro de 1.14 x 2.28 m; 1 un. = 1.14/280 m nos dois eixos
//   x3d = POOL.x + (x-180) * S    z3d = POOL.z + (y-320) * S
//   A face visual da tabela coincide com o limite físico e a caçapa
//   visual fica sobre a caçapa física (sem parede invisível).
//   poolAim(cue, angle, prediction, power, spin, assists, guide): mira em
//   fitas com espessura real; guide=aimGuide instantâneo, prediction=
//   predictShot pelo mesmo stepper (src/logic/sinuca.js).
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
  feltTexture, woodTexture, envCubeTexture,
} from './textures.js';

const TABLE = { x: 0, z: 1.0, r: 1.12, topY: 0.80 };          // mesa redonda de cartas
const VINTEUM = { x: -4.6, z: 3.05, topY: 0.78 };               // mesinha do 21
const POOL = { x: 4.9, z: 0.15, w: 1.14, l: 2.28, topY: 0.84 }; // sinuca
const POOL_SCALE = POOL.w / 280; // m por unidade lógica (isotrópico)
const BALL_R = 8 * POOL_SCALE;   // raio físico da bola (8 un.) em metros
const FELTS = { verde: 0x1e6e46, vinho: 0x6e1e2e, azul: 0x1e4a7a, roxo: 0x4a2a6e, preto: 0x23262b };
export const FELT_COLORS = Object.keys(FELTS);
export const CARD_BACK_STYLES = ['classico', 'vermelho', 'dourado', 'praia', 'azulejo', 'neon', 'junina'];
export const TABLE_STYLES = ['classica', 'rustica', 'noite'];
export const CUE_STYLES = ['classico', 'carbono', 'dourado', 'neon'];
export const SCENARIOS = ['boteco', 'praia', 'festa'];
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
    this._buildBotecoExtras();
    this._buildFesta();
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
    this.camera.fov = this.mode === 'sinuca'
      ? clamp((this._camSettings?.fov ?? 66) + (portrait ? 10 : 0), 50, 92)
      : portrait ? ((this.mode === 'mesa' || this.mode === 'vinteum') ? 82 : 74) : 56;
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
    // Baixa corta luzes pontuais secundárias e reflexo das bolas;
    // Média/Alta mantêm o visual completo.
    if (this.counterLight) this.counterLight.visible = tier !== 'baixa';
    if (this.festaLight) this.festaLight.visible = tier !== 'baixa';
    this._envIntensity = tier === 'baixa' ? 0 : tier === 'media' ? 0.55 : 0.85;
    for (const entry of this.poolBalls.values())
      entry.mesh.material.envMapIntensity = this._envIntensity;
    this._resize();
  }
  _autoQuality(dt) {
    if (this.quality !== 'auto') return;
    if (dt > 0.25) return; // voltou de aba oculta: não é lentidão real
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
    if (!SCENARIOS.includes(name)) throw new Error(`cenário desconhecido: ${name}`);
    this.scenario = name;
    const praia = name === 'praia';
    const festa = name === 'festa';
    this.botecoGroup.visible = !praia;
    this.praiaGroup.visible = praia;
    if (this.festaGroup) this.festaGroup.visible = festa;
    this.poolGroup.visible = !praia || this.mode === 'sinuca';
    this.vinteumGroup.visible = !praia || this.mode === 'vinteum';
    this.scene.background = new THREE.Color(praia ? 0x87c8ee : festa ? 0x241031 : 0x1a120c);
    this.scene.fog = praia ? new THREE.Fog(0xcdeffd, 26, 70) : null;
    this.hemi.intensity = praia ? 1.05 : festa ? 0.7 : 0.55;
    this.sun.intensity = praia ? 2.4 : 1.5;
    this.sun.color.set(praia ? 0xfff2d8 : 0xffd9a8);
    this.lampLight.intensity = praia ? 0 : festa ? 18 : 14;
    this.poolLight.intensity = praia ? 0 : 10;
    if (this.festaLight) this.festaLight.intensity = festa ? 16 : 0;
  }

  // Geladeira de bebidas, relógio, prateleira de copos e quadros extras.
  _buildBotecoExtras() {
    const g = this.botecoGroup;
    const woodDark = this._mat(0x4a2e18, 0.85);
    // geladeira expositora ao lado do balcão
    const fridge = new THREE.Group();
    fridge.position.set(2.6, 0, -5.55);
    g.add(fridge);
    this._box(fridge, 0.95, 2.0, 0.72, this._mat(0xb02030, 0.45, { metalness: 0.25 }), 0, 1.0, 0).castShadow = true;
    this._box(fridge, 0.8, 1.55, 0.04,
      new THREE.MeshStandardMaterial({ color: 0xbfe8f7, roughness: 0.08, transparent: true, opacity: 0.35 }),
      0, 1.12, 0.37);
    const glow = new THREE.MeshBasicMaterial({ color: 0xd8f4ff });
    this._box(fridge, 0.72, 0.05, 0.02, glow, 0, 1.82, 0.35);
    const canCols = [0xe84a5f, 0xf4c542, 0x37c8b4, 0x2470c9, 0xff8c42, 0x2e7d4f];
    for (let shelf = 0; shelf < 4; shelf++) {
      this._box(fridge, 0.76, 0.03, 0.5, this._mat(0xd8d2c4, 0.6), 0, 0.48 + shelf * 0.38, 0.08);
      for (let i = 0; i < 6; i++) {
        this._cyl(fridge, 0.045, 0.045, 0.15,
          this._mat(canCols[(i + shelf * 2) % canCols.length], 0.35, { metalness: 0.5 }),
          -0.3 + i * 0.12, 0.575 + shelf * 0.38, 0.12, 10);
      }
    }
    this._box(fridge, 0.05, 0.7, 0.05, this._mat(0x8a8f96, 0.35, { metalness: 0.7 }), 0.42, 1.1, 0.4);
    // relógio de parede
    const clock = new THREE.Group();
    clock.position.set(4.6, 3.05, -5.95);
    g.add(clock);
    this._cyl(clock, 0.34, 0.34, 0.05, this._mat(0x2a2e35, 0.5), 0, 0, 0, 24).rotation.x = Math.PI / 2;
    this._cyl(clock, 0.30, 0.30, 0.055, this._mat(0xfff6e0, 0.6), 0, 0, 0.004, 24).rotation.x = Math.PI / 2;
    const hourHand = this._box(clock, 0.035, 0.17, 0.012, this._mat(0x2a2e35), 0.05, 0.05, 0.04);
    hourHand.rotation.z = -0.9;
    const minHand = this._box(clock, 0.025, 0.25, 0.012, this._mat(0xb02030), -0.07, 0.08, 0.045);
    minHand.rotation.z = 0.7;
    // prateleira de copos perto da sinuca
    const shelfG = new THREE.Group();
    shelfG.position.set(7.85, 0, 1.8);
    shelfG.rotation.y = -Math.PI / 2;
    g.add(shelfG);
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0xd8ecf5, roughness: 0.1, transparent: true, opacity: 0.45 });
    for (let shelf = 0; shelf < 3; shelf++) {
      this._box(shelfG, 1.7, 0.05, 0.3, woodDark, 0, 1.15 + shelf * 0.45, 0);
      for (let i = 0; i < 7; i++)
        this._cyl(shelfG, 0.042, 0.034, 0.12, glassMat, -0.72 + i * 0.24, 1.24 + shelf * 0.45, 0, 10);
    }
    // quadros próprios na parede direita
    const frameCols = [0x2470c9, 0xc93a4b, 0x159a5c];
    for (let i = 0; i < 3; i++) {
      const f = new THREE.Group();
      f.position.set(7.95, 2.55, -2.6 + i * 1.5);
      f.rotation.y = -Math.PI / 2;
      g.add(f);
      this._box(f, 0.95, 0.72, 0.05, woodDark, 0, 0, 0);
      this._box(f, 0.82, 0.59, 0.055, this._mat(frameCols[i], 0.85), 0, 0, 0.004);
      this._sph(f, 0.13, this._mat(0xfff6e0, 0.8), 0, 0.05, 0.04, 12).scale.z = 0.25;
    }
  }

  // Decoração extra da Festa Junina (cenário da loja): mais bandeirinhas,
  // lanternas coloridas e luz quente. Só aparece no cenário 'festa'.
  _buildFesta() {
    const g = new THREE.Group();
    g.visible = false;
    this.festaGroup = g;
    this.scene.add(g);
    const flagGeo = new THREE.BufferGeometry();
    flagGeo.setAttribute('position', new THREE.Float32BufferAttribute(
      [-0.13, 0, 0, 0.13, 0, 0, 0, -0.3, 0], 3));
    flagGeo.computeVertexNormals();
    const flagMat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.9 });
    const flagCols = [0xe84a5f, 0xf4c542, 0x37c8b4, 0xff8c42, 0xc63d9e, 0x4a90d9];
    const strings = [
      [new THREE.Vector3(-7.9, 3.3, -0.6), new THREE.Vector3(7.9, 3.3, 1.4)],
      [new THREE.Vector3(-7.9, 3.35, 2.2), new THREE.Vector3(7.9, 3.35, -2.6)],
      [new THREE.Vector3(-3.5, 3.4, -5.9), new THREE.Vector3(5.5, 3.4, 6.4)],
      [new THREE.Vector3(-7.9, 3.2, 5.6), new THREE.Vector3(7.9, 3.2, 4.2)],
    ];
    const perString = 30;
    const flags = new THREE.InstancedMesh(flagGeo, flagMat, strings.length * perString);
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    let fi = 0;
    for (const [a, b] of strings) {
      const dir = b.clone().sub(a);
      const yaw = Math.atan2(dir.x, dir.z) + Math.PI / 2;
      for (let i = 0; i < perString; i++) {
        const k = i / (perString - 1);
        const p = a.clone().lerp(b, k);
        p.y -= Math.sin(k * Math.PI) * 0.5;
        dummy.position.copy(p);
        dummy.rotation.set(0, yaw, Math.sin(k * 24) * 0.08);
        dummy.scale.set(1, 1, 1); dummy.updateMatrix();
        flags.setMatrixAt(fi, dummy.matrix);
        flags.setColorAt(fi, col.setHex(flagCols[fi % flagCols.length]));
        fi++;
      }
    }
    g.add(flags);
    // lanternas de papel coloridas
    const lanternCols = [0xe84a5f, 0xf4c542, 0x37c8b4, 0xff8c42, 0xc63d9e];
    for (let i = 0; i < 10; i++) {
      const lx = -6.5 + i * 1.45, lz = (i % 2 ? 2.6 : -2.2);
      this._cyl(g, 0.012, 0.012, 0.8, this._mat(0x222222), lx, 3.9, lz, 6);
      const lamp = this._sph(g, 0.21,
        new THREE.MeshStandardMaterial({
          color: lanternCols[i % lanternCols.length], roughness: 0.7,
          emissive: lanternCols[i % lanternCols.length], emissiveIntensity: 0.55,
        }), lx, 3.35, lz, 14);
      lamp.scale.y = 0.82;
    }
    this.festaLight = new THREE.PointLight(0xff9d5c, 0, 12, 1.6);
    this.festaLight.position.set(0, 3.0, 0.6);
    g.add(this.festaLight);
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
        if (this._poolCamGoal) return this._poolCamGoal;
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
    const ck = 1 - Math.exp(-dt * (this.mode === 'lobby' ? 1.6 : this.mode === 'sinuca' ? 3.4 * (this._camSettings?.speed ?? 1) : 3.4));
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
    this._tickAimPulse();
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
    if (!(colorKey in FELTS)) throw new Error(`feltro desconhecido: ${colorKey}`);
    const c = FELTS[colorKey];
    this.feltMat.color.setHex(c);
    this.vinteumFeltMat.color.setHex(c);
    if (this.poolFeltMat) this.poolFeltMat.color.setHex(c);
  }
  setTableStyle(styleKey) {
    const styles = {
      classica: { wood: 0x5a3620, dark: 0x3d2413, cush: 0x17603a, rim: 0xc9a15e },
      rustica: { wood: 0xa8763e, dark: 0x7a5228, cush: 0x2e7d4f, rim: 0x8a8f96 },
      noite: { wood: 0x23262b, dark: 0x14161a, cush: 0x2a2e35, rim: 0xf4c542 },
    };
    const st = styles[styleKey];
    if (!st) throw new Error(`mesa desconhecida: ${styleKey}`);
    this.tableStyle = styleKey;
    if (this.poolWoodMat) this.poolWoodMat.color.setHex(st.wood);
    if (this.poolWoodDarkMat) this.poolWoodDarkMat.color.setHex(st.dark);
    if (this.poolCushMat) this.poolCushMat.color.setHex(st.cush);
    if (this.poolRimMat) this.poolRimMat.color.setHex(st.rim);
  }
  setCue(styleKey) {
    const styles = {
      classico: { shaft: 0xd9b48f, butt: 0x4a2e5e, tip: 0x2a6ea8, emissive: 0x000000 },
      carbono: { shaft: 0x2a2e35, butt: 0x14161a, tip: 0x37c8b4, emissive: 0x000000 },
      dourado: { shaft: 0xd99a26, butt: 0x7a4a08, tip: 0xb02030, emissive: 0x201404 },
      neon: { shaft: 0x37e0c8, butt: 0xff4fa3, tip: 0xfff2b8, emissive: 0x0a3d36 },
    };
    const st = styles[styleKey];
    if (!st) throw new Error(`taco desconhecido: ${styleKey}`);
    this.cueStyle = styleKey;
    if (this.cueShaftMat) {
      this.cueShaftMat.color.setHex(st.shaft);
      this.cueShaftMat.emissive?.setHex(st.emissive);
    }
    if (this.cueButtMat) this.cueButtMat.color.setHex(st.butt);
    if (this.cueTipMat) this.cueTipMat.color.setHex(st.tip);
  }
  setCardBack(styleKey) {
    if (!CARD_BACK_STYLES.includes(styleKey)) throw new Error(`verso desconhecido: ${styleKey}`);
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
  // Seu Nestor presente na mesa de sinuca (em pé, do outro lado).
  seatPoolOpponent(castId) {
    this._disposeCharacter(this.poolOpponent);
    this.poolOpponent = null;
    if (!castId) return;
    const ch = this._buildCharacter(this._member(castId));
    ch.group.position.set(POOL.x + 1.35, 0, POOL.z - 1.35);
    ch.group.rotation.y = Math.atan2(POOL.x - (POOL.x + 1.35), POOL.z - (POOL.z - 1.35));
    ch.seatIndex = -3;
    this.scene.add(ch.group);
    this.poolOpponent = ch;
  }
  animatePoolOpponent(action) {
    const ch = this.poolOpponent;
    if (!ch) return;
    if (action === 'tacar') {
      const upper = ch.upper;
      this._tween(0.45, (k) => { upper.rotation.x = Math.sin(k * Math.PI) * 0.42; }, easeInOut);
    }
  }
  // Câmera da sinuca — modo principal: CÂMERA DE TACADA (atrás da branca,
  // alinhada ao taco/mira). Alternativas: primeira pessoa em pé, terceira
  // pessoa, visão superior, livre e fixa. Nunca atravessa mesa/parede.
  setPoolCameraMode(mode) {
    const modes = ['tacada', 'primeira', 'terceira', 'superior', 'livre', 'fixa'];
    this.poolCameraMode = modes.includes(mode) ? mode : 'tacada';
    if (this.poolCameraMode === 'fixa') this._poolCamGoal = null;
    this._resize();
  }
  setCameraSettings(settings = {}) {
    this._camSettings = {
      fov: settings.camFov ?? 66,
      height: settings.camHeight ?? 1,
      dist: settings.camDist ?? 1,
      speed: settings.camSpeed ?? 1,
      invertY: !!settings.invertY,
      stabilize: settings.stabilize !== false,
      sens: settings.cameraSens ?? 1,
    };
    this._resize();
  }
  poolZoom(delta) {
    this._poolZoom = clamp((this._poolZoom ?? 1) + delta, 0.55, 1.9);
  }
  poolOrbit(dx, dy, settings = {}) {
    const sens = (settings.cameraSens ?? 1) * 0.005;
    const o = this._poolOrbit || (this._poolOrbit = { yaw: 0, pitch: 0.42 });
    o.yaw -= dx * sens;
    o.pitch = clamp(o.pitch + dy * sens * (settings.invertY ? -1 : 1), 0.08, 1.25);
  }
  poolMove(key, settings = {}) {
    const o = this._poolOrbit || (this._poolOrbit = { yaw: 0, pitch: 0.42 });
    const step = 0.16 * (settings.camSpeed ?? 1);
    if (key === 'a') o.yaw += step;
    if (key === 'd') o.yaw -= step;
    if (key === 'w') this.poolZoom(0.1);
    if (key === 's') this.poolZoom(-0.1);
  }
  _clampPoolCam(pos) {
    pos.x = clamp(pos.x, -7.6, 7.6);
    pos.y = clamp(pos.y, 1.02, 4.05);
    pos.z = clamp(pos.z, -5.6, 6.3);
    // nunca dentro da geometria da mesa de sinuca
    if (Math.abs(pos.x - POOL.x) < POOL.w / 2 + 0.22 &&
        Math.abs(pos.z - POOL.z) < POOL.l / 2 + 0.22 && pos.y < POOL.topY + 0.34)
      pos.y = POOL.topY + 0.34;
    return pos;
  }
  poolAimCamera(cue, angle) {
    const mode = this.poolCameraMode || 'tacada';
    if (mode === 'fixa') { this._poolCamGoal = null; return; }
    const cs = this._camSettings || { height: 1, dist: 1, stabilize: true };
    const zoom = (this._poolZoom ?? 1) / (cs.dist || 1);
    const c = this._poolTo3D(cue.x, cue.y);
    const dx = Math.cos(angle), dy = Math.sin(angle);
    const orbit = this._poolOrbit || (this._poolOrbit = { yaw: 0, pitch: 0.42 });
    let pos, target;
    if (mode === 'primeira') {
      const dist = 2.35 / zoom;
      pos = new THREE.Vector3(
        POOL.x + Math.sin(orbit.yaw) * dist,
        1.66 * (cs.height || 1),
        POOL.z + Math.cos(orbit.yaw) * dist);
      target = new THREE.Vector3(POOL.x, 0.82, POOL.z);
    } else if (mode === 'superior') {
      pos = new THREE.Vector3(
        POOL.x + Math.sin(orbit.yaw) * 0.55,
        4.55 / zoom,
        POOL.z + Math.cos(orbit.yaw) * 0.55 + 0.85);
      target = new THREE.Vector3(POOL.x, POOL.topY, POOL.z);
    } else if (mode === 'livre') {
      const dist = 3.15 / zoom;
      pos = new THREE.Vector3(
        POOL.x + Math.sin(orbit.yaw) * Math.cos(orbit.pitch) * dist,
        Math.max(1.1, 0.85 + Math.sin(orbit.pitch) * dist),
        POOL.z + Math.cos(orbit.yaw) * Math.cos(orbit.pitch) * dist);
      target = new THREE.Vector3(POOL.x, 0.82, POOL.z);
    } else if (mode === 'terceira') {
      const back = 2.45 / zoom;
      pos = new THREE.Vector3(c.x - dx * back,
        Math.max(1.5, (POOL.topY + 1.25) * (cs.height || 1)), c.z - dy * back);
      target = new THREE.Vector3(c.x + dx * 0.7, POOL.topY, c.z + dy * 0.7);
    } else { // tacada: atrás da branca, perspectiva humana, taco em 1º plano
      const back = 1.5 / zoom;
      const sway = cs.stabilize ? 0 : Math.sin(this.time * 1.7) * 0.012;
      pos = new THREE.Vector3(
        c.x - dx * back + (-dy) * sway,
        Math.max(1.22, (POOL.topY + 0.92) * (cs.height || 1)),
        c.z - dy * back + dx * sway);
      target = new THREE.Vector3(c.x + dx * 0.9, POOL.topY + 0.01, c.z + dy * 0.9);
    }
    this._poolCamGoal = [this._clampPoolCam(pos), target];
  }
  poolFollowCamera(balls) {
    const mode = this.poolCameraMode || 'tacada';
    if (mode !== 'tacada' && mode !== 'terceira') return;
    const moving = (balls || []).filter((b) => !b.pocketed &&
      (Math.abs(b.vx) > 25 || Math.abs(b.vy) > 25));
    const cue = (balls || []).find((b) => b.id === 0);
    const focus = moving.length
      ? moving.reduce((acc, b) => ({ x: acc.x + b.x / moving.length, y: acc.y + b.y / moving.length }), { x: 0, y: 0 })
      : cue;
    if (!focus) return;
    const f = this._poolTo3D(focus.x, focus.y);
    const pos = new THREE.Vector3(
      POOL.x + (f.x - POOL.x) * 0.35,
      2.75,
      POOL.z + 2.9 + (f.z - POOL.z) * 0.25);
    const target = new THREE.Vector3(f.x, POOL.topY, f.z);
    this._poolCamGoal = [this._clampPoolCam(pos), target];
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
    const all = [...this.players, ...(this.opponent ? [this.opponent] : []), ...(this.poolOpponent ? [this.poolOpponent] : [])];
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
    const woodTex = woodTexture('#8a5a34', '#5f3c20');
    woodTex.repeat.set(3, 1);
    const wood = new THREE.MeshStandardMaterial({ map: woodTex, color: 0xb98a5e, roughness: 0.55 });
    const woodDark = new THREE.MeshStandardMaterial({ map: woodTex, color: 0x6e4a2a, roughness: 0.65 });
    this.poolWoodMat = wood; this.poolWoodDarkMat = woodDark;
    const feltTex = feltTexture();
    feltTex.repeat.set(5, 10);
    this.poolFeltMat = new THREE.MeshStandardMaterial({
      map: feltTex, color: 0x1e7a4a, roughness: 0.98 });
    // corpo + pernas
    this._box(g, POOL.w + 0.34, 0.24, POOL.l + 0.34, wood, 0, POOL.topY - 0.16, 0).castShadow = true;
    // avental com friso + gaveta de bolas
    this._box(g, POOL.w + 0.38, 0.045, POOL.l + 0.38, woodDark, 0, POOL.topY - 0.30, 0);
    this._box(g, 0.52, 0.13, 0.03, woodDark, 0, POOL.topY - 0.17, POOL.l / 2 + 0.185);
    this._sph(g, 0.022, this._mat(0xc9a15e, 0.35, { metalness: 0.6 }), 0, POOL.topY - 0.17, POOL.l / 2 + 0.21, 10);
    for (const [lx, lz] of [[-0.55, -1.05], [0.55, -1.05], [-0.55, 1.05], [0.55, 1.05]]) {
      const leg = this._cyl(g, 0.085, 0.065, POOL.topY - 0.30, woodDark, lx, (POOL.topY - 0.30) / 2 + 0.03, lz, 12);
      leg.castShadow = true;
      this._cyl(g, 0.11, 0.13, 0.06, wood, lx, 0.03, lz, 12); // pé
      this._cyl(g, 0.105, 0.105, 0.05, wood, lx, POOL.topY - 0.34, lz, 12); // colar
    }
    // travessas inferiores
    this._box(g, 0.07, 0.09, 2.1, woodDark, -0.55, 0.16, 0);
    this._box(g, 0.07, 0.09, 2.1, woodDark, 0.55, 0.16, 0);
    const felt = this._box(g, POOL.w, 0.05, POOL.l, this.poolFeltMat, 0, POOL.topY - 0.025, 0);
    felt.receiveShadow = true;
    // tabelas (cushions) em segmentos com bocas abertas nas caçapas:
    // a face interna fica exatamente na borda do feltro = limite físico.
    const cushTex = feltTexture();
    cushTex.repeat.set(8, 1);
    const cushMat = new THREE.MeshStandardMaterial({ map: cushTex, color: 0x17603a, roughness: 0.95 });
    this.poolCushMat = cushMat;
    const cw = 0.075, ch = 0.075, S = POOL_SCALE;
    const mouth = 23 * S; // meia-boca da caçapa em metros (23 un. lógicas)
    for (const sgn of [-1, 1]) {
      // laterais longas: dois segmentos (canto->meio, meio->canto)
      for (const seg of [-1, 1]) {
        const z0 = seg < 0 ? -POOL.l / 2 + mouth : mouth;
        const z1 = seg < 0 ? -mouth : POOL.l / 2 - mouth;
        this._cushion(g, z1 - z0, cushMat, sgn * POOL.w / 2, (z0 + z1) / 2, sgn > 0 ? 0 : Math.PI);
      }
      // fundos: um segmento entre as bocas dos cantos
      this._cushion(g, POOL.w - mouth * 2, cushMat, 0, sgn * POOL.l / 2,
        sgn > 0 ? -Math.PI / 2 : Math.PI / 2);
      // madeira externa (atrás das tabelas e das caçapas)
      this._box(g, 0.17, 0.1, POOL.l + 0.34, wood, sgn * (POOL.w / 2 + 0.13), POOL.topY + 0.01, 0);
      this._box(g, POOL.w + 0.43, 0.1, 0.17, wood, 0, POOL.topY + 0.01, sgn * (POOL.l / 2 + 0.13));
    }
    // caçapas sobre os centros físicos (cantos e meios do feltro)
    const pocketMat = this._mat(0x0d0d10, 0.9);
    const rimMat = this._mat(0xc9a15e, 0.35, { metalness: 0.6 });
    this.poolRimMat = rimMat;
    for (const [px, pz] of [
      [-POOL.w / 2, -POOL.l / 2], [POOL.w / 2, -POOL.l / 2],
      [-POOL.w / 2, 0], [POOL.w / 2, 0],
      [-POOL.w / 2, POOL.l / 2], [POOL.w / 2, POOL.l / 2],
    ]) {
      this._cyl(g, 0.062, 0.04, 0.16, pocketMat, px, POOL.topY - 0.05, pz, 18);
      const inner = this._cyl(g, 0.052, 0.052, 0.012, this._mat(0x050505, 1), px, POOL.topY - 0.115, pz, 18);
      inner.receiveShadow = false;
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.011, 8, 22), rimMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.set(px, POOL.topY + 0.028, pz);
      g.add(rim);
    }
    // luminária principal sobre a mesa (3 cúpulas)
    const shadeMat = this._mat(0x1f6e4a, 0.4, { metalness: 0.35 });
    this._cyl(g, 0.014, 0.014, 1.0, this._mat(0x222222), 0, POOL.topY + 1.85, 0, 6);
    this._box(g, 0.05, 0.04, 1.5, this._mat(0x2a2e35, 0.5), 0, POOL.topY + 1.38, 0);
    for (const lz of [-0.68, 0, 0.68]) {
      this._cyl(g, 0.012, 0.012, 0.14, this._mat(0x222222), 0, POOL.topY + 1.31, lz, 6);
      this._cyl(g, 0.045, 0.155, 0.15, shadeMat, 0, POOL.topY + 1.18, lz, 20);
      this._sph(g, 0.038, new THREE.MeshBasicMaterial({ color: 0xffe2b0 }), 0, POOL.topY + 1.11, lz, 12);
    }
    // marcadores (diamantes) nas tabelas
    const sightMat = new THREE.MeshBasicMaterial({ color: 0xf2e3c6 });
    for (let i = 1; i <= 3; i++) {
      for (const sgn of [-1, 1]) {
        const z = -POOL.l / 2 + (i * POOL.l) / 4;
        const d1 = this._box(g, 0.035, 0.012, 0.035, sightMat, sgn * (POOL.w / 2 + 0.13), POOL.topY + 0.065, z);
        d1.rotation.y = Math.PI / 4;
      }
    }
    // taco (cue): ponta na origem local, eixo +z = direção da tacada
    this.cue = new THREE.Group();
    const cueMat = this._mat(0xd9b48f, 0.5);
    this.cueShaftMat = cueMat;
    const shaft = this._cyl(this.cue, 0.0105, 0.016, 1.03, cueMat, 0, 0, -0.545, 10);
    shaft.rotation.x = Math.PI / 2;
    this.cueButtMat = this._mat(0x4a2e5e, 0.6);
    const butt = this._cyl(this.cue, 0.017, 0.021, 0.4, this.cueButtMat, 0, 0, -1.26, 10);
    butt.rotation.x = Math.PI / 2;
    const ferrule = this._cyl(this.cue, 0.0105, 0.0105, 0.022, this._mat(0xf2ead8, 0.4), 0, 0, -0.018, 10);
    ferrule.rotation.x = Math.PI / 2;
    this.cueTipMat = this._mat(0x2a6ea8, 0.8);
    const tip = this._cyl(this.cue, 0.010, 0.0105, 0.008, this.cueTipMat, 0, 0, -0.004, 10);
    tip.rotation.x = Math.PI / 2;
    this.cue.visible = false;
    this.scene.add(this.cue);
    // MIRA 3D (v1.3.1): fitas com ESPESSURA REAL sobre o feltro — linha
    // WebGL tem 1px e some no celular (foi o defeito da v1.3.0). Cada
    // trecho tem cor própria + contorno escuro pra contrastar em qualquer
    // feltro: branca=amarelo, pós-colisão=laranja, alvo=ciano, rebote=magenta.
    this.aimRibbons = {
      cuePre: this._makeAimRibbon(0xffd21f, 0.021, 160),
      cuePost: this._makeAimRibbon(0xff8c1a, 0.017, 160),
      target: this._makeAimRibbon(0x19d7ff, 0.019, 160),
      cueRebound: this._makeAimRibbon(0xff4fd8, 0.016, 128),
      targetRebound: this._makeAimRibbon(0xff4fd8, 0.016, 128),
    };
    // Bola fantasma: esfera do tamanho REAL da branca, translúcida, com
    // anel no feltro — inconfundível mesmo longe, na câmera de tacada.
    this.ghostGroup = new THREE.Group();
    const ghostSphere = new THREE.Mesh(new THREE.SphereGeometry(BALL_R, 24, 16),
      new THREE.MeshBasicMaterial({ color: 0xffe14d, transparent: true, opacity: 0.45, depthWrite: false }));
    ghostSphere.renderOrder = 24;
    const ghostWire = new THREE.Mesh(new THREE.SphereGeometry(BALL_R * 1.01, 12, 8),
      new THREE.MeshBasicMaterial({ color: 0xfff6c8, transparent: true, opacity: 0.55, wireframe: true, depthWrite: false }));
    ghostWire.renderOrder = 25;
    this.ghostRing = new THREE.Mesh(new THREE.TorusGeometry(BALL_R * 1.22, 0.0042, 8, 40),
      new THREE.MeshBasicMaterial({ color: 0xffd21f, transparent: true, opacity: 0.95, depthWrite: false }));
    this.ghostRing.rotation.x = Math.PI / 2;
    this.ghostRing.position.y = -BALL_R + 0.006;
    this.ghostRing.renderOrder = 23;
    this.ghostGroup.add(ghostSphere, ghostWire, this.ghostRing);
    this.ghostGroup.visible = false;
    this.scene.add(this.ghostGroup);
    // Marcador do ponto de contato (entre fantasma e alvo).
    this.contactMarker = new THREE.Mesh(new THREE.SphereGeometry(0.0095, 14, 10),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, depthWrite: false }));
    this.contactMarker.renderOrder = 26;
    this.contactMarker.visible = false;
    this.scene.add(this.contactMarker);
    // Anel de destaque sob a primeira bola atingida.
    this.targetRing = new THREE.Mesh(new THREE.TorusGeometry(BALL_R * 1.45, 0.0048, 8, 44),
      new THREE.MeshBasicMaterial({ color: 0x19d7ff, transparent: true, opacity: 0.95, depthWrite: false }));
    this.targetRing.rotation.x = Math.PI / 2;
    this.targetRing.renderOrder = 23;
    this.targetRing.visible = false;
    this.scene.add(this.targetRing);
    // Anel na origem (centro da branca) e no fim da linha (tabela/caçapa).
    const mkRing = (r, color) => {
      const m = new THREE.Mesh(new THREE.TorusGeometry(r, 0.0038, 8, 36),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false }));
      m.rotation.x = Math.PI / 2;
      m.renderOrder = 23;
      m.visible = false;
      this.scene.add(m);
      return m;
    };
    this.cueRing = mkRing(BALL_R * 1.3, 0xffd21f);
    this.endRing = mkRing(BALL_R * 0.85, 0xffd21f);
    // Ponta de seta da direção do alvo (cone achatado sobre o feltro).
    this.targetArrow = new THREE.Mesh(new THREE.ConeGeometry(0.021, 0.055, 16),
      new THREE.MeshBasicMaterial({ color: 0x19d7ff, transparent: true, opacity: 0.95, depthWrite: false }));
    this.targetArrow.scale.y = 1;
    this.targetArrow.renderOrder = 24;
    this.targetArrow.visible = false;
    this.scene.add(this.targetArrow);
    this._cueState = null;
    this._rollAxis = new THREE.Vector3();
  }
  // Borracha com perfil de cushion (nariz inclinado), extrudada no comprimento.
  _cushion(parent, len, mat, x, z, ry) {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(0, 0.042);          // face interna (limite físico)
    shape.lineTo(0.028, 0.075);      // nariz inclinado
    shape.lineTo(0.078, 0.075);      // topo
    shape.lineTo(0.078, 0);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: len, bevelEnabled: false });
    geo.translate(0, 0, -len / 2);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, POOL.topY - 0.012, z);
    mesh.rotation.y = ry;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }
  _poolTo3D(x, y, out) {
    const v = out || new THREE.Vector3();
    v.set(POOL.x + (x - 180) * POOL_SCALE,
      POOL.topY + BALL_R,
      POOL.z + (y - 320) * POOL_SCALE);
    return v;
  }
  // Fita de mira: faixa triangular pré-alocada sobre o feltro (sem alocar
  // buffer a cada movimento do dedo), com contorno escuro mais largo embaixo.
  _makeAimRibbon(color, width, maxPoints) {
    const mkMesh = (w, col, opacity, y, order) => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(maxPoints * 2 * 3), 3));
      const idx = [];
      for (let i = 0; i < maxPoints - 1; i++) {
        const a = i * 2;
        idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
      geo.setIndex(idx);
      geo.setDrawRange(0, 0);
      const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
        color: col, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide,
      }));
      mesh.frustumCulled = false;
      mesh.renderOrder = order;
      mesh.visible = false;
      mesh.userData = { w, y };
      this.scene.add(mesh);
      return mesh;
    };
    const outline = mkMesh(width + 0.011, 0x0d2010, 0.6, POOL.topY + 0.004, 20);
    const main = mkMesh(width, color, 0.96, POOL.topY + 0.0075, 21);
    return {
      // points: [{x,y}] em coordenadas lógicas da mesa.
      set(points) {
        const pts = (points || []).filter((q, i) => i === 0 ||
          Math.hypot(q.x - points[i - 1].x, q.y - points[i - 1].y) > 0.6);
        if (pts.length < 2) { this.hide(); return; }
        const n = Math.min(pts.length, maxPoints);
        for (const mesh of [outline, main]) {
          const pos = mesh.geometry.attributes.position;
          const half = mesh.userData.w / 2;
          for (let i = 0; i < n; i++) {
            const p = pts[i];
            const prev = pts[Math.max(0, i - 1)], next = pts[Math.min(n - 1, i + 1)];
            let dx = (next.x - prev.x) * POOL_SCALE, dz = (next.y - prev.y) * POOL_SCALE;
            const m = Math.hypot(dx, dz) || 1; dx /= m; dz /= m;
            const taper = 1 - 0.35 * (i / Math.max(1, n - 1));
            const hx = -dz * half * taper, hz = dx * half * taper;
            const cx = POOL.x + (p.x - 180) * POOL_SCALE;
            const cz = POOL.z + (p.y - 320) * POOL_SCALE;
            pos.setXYZ(i * 2, cx - hx, mesh.userData.y, cz - hz);
            pos.setXYZ(i * 2 + 1, cx + hx, mesh.userData.y, cz + hz);
          }
          pos.needsUpdate = true;
          mesh.geometry.setDrawRange(0, (n - 1) * 6);
          mesh.visible = true;
        }
      },
      hide() { outline.visible = false; main.visible = false; },
      get visible() { return main.visible; },
    };
  }
  _hideAimVisuals() {
    if (this.aimRibbons) for (const r of Object.values(this.aimRibbons)) r.hide();
    if (this.ghostGroup) this.ghostGroup.visible = false;
    if (this.contactMarker) this.contactMarker.visible = false;
    if (this.targetRing) this.targetRing.visible = false;
    if (this.cueRing) this.cueRing.visible = false;
    if (this.endRing) this.endRing.visible = false;
    if (this.targetArrow) this.targetArrow.visible = false;
  }
  _tickAimPulse() {
    const k = 1 + Math.sin(this.time * 6) * 0.07;
    if (this.ghostRing && this.ghostGroup?.visible) this.ghostRing.scale.set(k, k, 1);
    if (this.targetRing?.visible) this.targetRing.scale.set(k, k, 1);
    if (this.contactMarker?.visible) {
      const s2 = 1 + Math.sin(this.time * 6) * 0.25;
      this.contactMarker.scale.setScalar(s2);
    }
  }
  poolSetup(balls) {
    for (const entry of this.poolBalls.values()) {
      this.scene.remove(entry.mesh);
      entry.mesh.geometry.dispose();
      if (entry.mesh.material.map) entry.mesh.material.map.dispose();
      entry.mesh.material.dispose();
    }
    this.poolBalls.clear();
    for (const ball of balls || []) {
      if (!this._envTex) this._envTex = envCubeTexture();
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(BALL_R, 28, 20),
        new THREE.MeshPhysicalMaterial({
          map: ballTexture(ball.id), roughness: 0.12, metalness: 0.0,
          clearcoat: 0.65, clearcoatRoughness: 0.18,
          envMap: this._envTex, envMapIntensity: this._envIntensity ?? 0.55,
        }));
      mesh.castShadow = true;
      mesh.position.copy(this._poolTo3D(ball.x, ball.y));
      mesh.visible = !ball.pocketed;
      this.scene.add(mesh);
      this.poolBalls.set(ball.id, {
        mesh, vx: ball.vx || 0, vy: ball.vy || 0,
        wx: ball.wx || 0, wy: ball.wy || 0, wz: ball.wz || 0,
        pocketed: !!ball.pocketed,
      });
    }
  }
  poolUpdate(balls) {
    for (const ball of balls || []) {
      let entry = this.poolBalls.get(ball.id);
      if (!entry) { this.poolSetup(balls); entry = this.poolBalls.get(ball.id); }
      if (!entry) continue;
      entry.vx = ball.vx || 0; entry.vy = ball.vy || 0;
      entry.wx = ball.wx || 0; entry.wy = ball.wy || 0; entry.wz = ball.wz || 0;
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
    // Rolamento pela velocidade angular REAL da física (wx,wy,wz lógicos).
    // Lógica (x leste, y sul, z cima) -> mundo: eixo = (-wx, wz, -wy).
    for (const entry of this.poolBalls.values()) {
      if (entry.pocketed || !entry.mesh.visible) continue;
      const w = Math.hypot(entry.wx, entry.wy, entry.wz);
      if (w < 0.05) continue;
      this._rollAxis.set(-entry.wx, entry.wz, -entry.wy).normalize();
      entry.mesh.rotateOnWorldAxis(this._rollAxis, w * dt);
    }
  }
  // Mira completa: guide = guia analítico instantâneo (aimGuide, responde
  // no frame do arrasto); prediction = previsão pelo stepper (refina
  // pós-colisão/rebote). Sem prediction válida, a mira analítica já mostra
  // linha + fantasma + direção do alvo — nunca linha atrasada/congelada.
  poolAim(cue, angle, prediction, power = 0.5, spin = null, assists = null, guide = null) {
    const a = assists || { line: true, ghost: true, target: true, rebound: true };
    const pred = prediction || null;
    const g = guide || null;
    const R = this.aimRibbons;
    // Linha da branca: do centro dela até o primeiro contato.
    if (a.line) {
      const pre = g ? [{ x: cue.x, y: cue.y }, g.end]
        : (pred?.cuePrePath?.length > 1 ? pred.cuePrePath
          : [{ x: cue.x, y: cue.y },
             { x: cue.x + Math.cos(angle) * 90, y: cue.y + Math.sin(angle) * 90 }]);
      R.cuePre.set(pre);
      const c3 = this._poolTo3D(cue.x, cue.y);
      this.cueRing.position.set(c3.x, POOL.topY + 0.006, c3.z);
      this.cueRing.visible = true;
      // Fim sem bola (tabela/mandíbula/caçapa): anel marcando onde para.
      const endType = g ? g.endType : pred?.endType;
      if (endType && endType !== 'ball') {
        const e = g ? g.end : pre[pre.length - 1];
        const e3 = this._poolTo3D(e.x, e.y);
        this.endRing.position.set(e3.x, POOL.topY + 0.006, e3.z);
        this.endRing.visible = true;
      } else this.endRing.visible = false;
    } else {
      R.cuePre.hide();
      this.cueRing.visible = false;
      this.endRing.visible = false;
    }
    // Pós-colisão da branca + rebotes (só da previsão pelo stepper).
    if (a.rebound && pred?.cuePostPath?.length > 1) R.cuePost.set(pred.cuePostPath);
    else R.cuePost.hide();
    if (a.rebound && pred?.cueReboundPath?.length > 1) R.cueRebound.set(pred.cueReboundPath);
    else R.cueRebound.hide();
    if (a.rebound && pred?.targetReboundPath?.length > 1) R.targetRebound.set(pred.targetReboundPath);
    else R.targetRebound.hide();
    // Direção do alvo: caminho previsto ou seta analítica cortada no obstáculo.
    const targetPos = g?.targetPos || pred?.targetPos || null;
    let targetPath = null;
    if (pred?.targetMainPath?.length > 1) targetPath = pred.targetMainPath;
    else if (g?.targetArrowEnd && targetPos) targetPath = [targetPos, g.targetArrowEnd];
    if (a.target && targetPath) {
      R.target.set(targetPath);
      const lastP = targetPath[targetPath.length - 1];
      const prevP = targetPath[targetPath.length - 2];
      const dx = lastP.x - prevP.x, dy = lastP.y - prevP.y;
      const m = Math.hypot(dx, dy);
      if (m > 2) {
        const e3 = this._poolTo3D(lastP.x, lastP.y);
        this.targetArrow.position.set(e3.x, POOL.topY + 0.012, e3.z);
        // Cone aponta +Y por padrão: deita no feltro na direção do alvo.
        this.targetArrow.rotation.order = 'YXZ';
        this.targetArrow.rotation.set(Math.PI / 2, Math.atan2(dx, dy), 0);
        this.targetArrow.visible = true;
      } else this.targetArrow.visible = false;
    } else {
      R.target.hide();
      this.targetArrow.visible = false;
    }
    if (a.target && targetPos) {
      const t3 = this._poolTo3D(targetPos.x, targetPos.y);
      this.targetRing.position.set(t3.x, POOL.topY + 0.006, t3.z);
      this.targetRing.visible = true;
    } else this.targetRing.visible = false;
    // Bola fantasma exata + ponto de contato.
    const ghost = g?.ghost || pred?.ghost || null;
    if (a.ghost && ghost) {
      this.ghostGroup.position.copy(this._poolTo3D(ghost.x, ghost.y));
      this.ghostGroup.visible = true;
      const cp = g?.contactPoint || pred?.contactPoint || null;
      if (cp) {
        this.contactMarker.position.copy(this._poolTo3D(cp.x, cp.y));
        this.contactMarker.visible = true;
      } else this.contactMarker.visible = false;
    } else {
      this.ghostGroup.visible = false;
      this.contactMarker.visible = false;
    }
    this._cueState = { x: cue.x, y: cue.y, angle, power, spin };
    this._cueAimGap = 0.02 + clamp(power, 0, 1) * 0.05;
    this._placeCue(this._cueAimGap);
    this.cue.visible = true;
  }
  _placeCue(gap) {
    if (!this._cueState) return;
    const { x, y, angle, spin } = this._cueState;
    const dx = Math.cos(angle), dy = Math.sin(angle);
    const rx = -dy, ry = dx; // direita do jogador
    const a = spin ? (spin.a || 0) : 0;
    const b = spin ? (spin.b || 0) : 0;
    const center = this._poolTo3D(x, y);
    // ponta atrás da branca, deslocada pelo ponto de efeito escolhido
    this.cue.position.set(
      center.x - dx * (BALL_R + gap) + rx * a * BALL_R,
      POOL.topY + BALL_R + b * BALL_R,
      center.z - dy * (BALL_R + gap) + ry * a * BALL_R);
    this.cue.rotation.set(0, Math.atan2(dx, dy), 0);
    this.cue.rotateX(0.045); // cabo levemente elevado, ponta na altura do efeito
  }
  poolHideAim() {
    this._hideAimVisuals();
    this.cue.visible = false;
    this._cueState = null;
  }
  // Animação da tacada: recuo proporcional à força, avanço até o contato
  // visual exato — onStrike dispara NO contato (a física começa aí).
  poolCueShoot(angle, power = 0.6, spin = null, onStrike = null) {
    if (!this._cueState) {
      const white = this.poolBalls.get(0);
      if (white) {
        const lx = (white.mesh.position.x - POOL.x) / POOL_SCALE + 180;
        const ly = (white.mesh.position.z - POOL.z) / POOL_SCALE + 320;
        this._cueState = { x: lx, y: ly, angle, power, spin };
      } else this._cueState = { x: 180, y: 460, angle, power, spin };
    } else {
      this._cueState.angle = angle;
      this._cueState.power = power;
      this._cueState.spin = spin;
    }
    this._hideAimVisuals();
    this.cue.visible = true;
    const startGap = 0.02 + clamp(power, 0, 1) * 0.05;
    const pull = 0.05 + clamp(power, 0, 1) * 0.19;
    let struck = false;
    const strike = () => { if (!struck) { struck = true; if (onStrike) onStrike(); } };
    return this._tween(0.3, (k) => this._placeCue(startGap + k * pull), easeOut)
      .then(() => this._tween(0.08, (k) => this._placeCue((startGap + pull) * (1 - k) + 0.001 * k), (v) => v * v))
      .then(() => { strike(); return this._tween(0.12, (k) => this._placeCue(0.001 + k * 0.05), easeOut); })
      .then(() => this._tween(0.3, (k) => this._placeCue(0.05 + k * 0.22), easeOut))
      .then(() => { this.cue.visible = false; this._cueState = null; });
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
