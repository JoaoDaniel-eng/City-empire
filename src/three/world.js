// Cena 3D do Capotou! Boteco Mobile — boteco detalhado + quintal-praia,
// personagens low-poly próprios, cartas em leque, sinuca 3D.
// Sem arquivos externos: toda textura é desenhada por canvas (textures.js).
//
// MAPEAMENTO DA SINUCA (lógica -> 3D) — transform único e ISOTRÓPICO:
//   lógica: mesa 360x640, tabela 40; retângulo das faces 280x560 un.
//   3D:     feltro de 1,425 x 2,85 m (v1.9.2: mesa+bolas +25% vs
//           1,14x2,28 m, mesma proporção — só o mapeamento escala, a
//           física lógica e a jogabilidade relativa não mudam);
//           1 un. = 1,425/280 m nos dois eixos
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
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CAST } from './cast.js';
import {
  buildCharacter, applyCharacterLod, setCharacterExpression, tickCharacterFace,
} from './characters.js';
import {
  cardFaceTexture, cardBackTexture, floorMaps, tileMaps,
  wallMaps, neonTexture, chalkboardTexture, posterTexture, skyTexture,
  sandTexture, umbrellaTexture, ballTexture, speechTexture, emoteTexture,
  feltMaps, woodMaps, poolWoodMaps, contactShadowTexture, fabricMaps, leatherMaps,
} from './textures.js';

// Pacote gráfico v1.4.0: pipeline HDR (render target HalfFloat + AgX +
// gradação + bloom Karis/Unreal leve), environment map procedural via
// PMREM, sombras suaves de spot apertado sobre as mesas, AO de contato
// "baked" e materiais PBR procedurais. Técnicas adaptadas do Claude of
// Duty (Three.js/WebGL2, MIT, tudo procedural) e reimplementadas aqui —
// nenhum código dele foi copiado. Qualidades escalam de verdade:
//   Baixa: render direto (MSAA do canvas), sem sombras/pós, DPR 1
//   Média: composer MSAA 2x + bloom leve + gradação, sombras 1024
//   Alta:  composer MSAA 4x + bloom + gradação, sombras 2048, DPR até 2

const TABLE = { x: 0, z: 1.0, r: 1.12, topY: 0.80 };          // mesa redonda de cartas
const VINTEUM = { x: -4.6, z: 3.05, topY: 0.78 };               // mesinha do 21
// v1.9.2 (pedido do Daniel): mesa e bolas 25% maiores, proporcionalmente.
// POOL.w/l alimentam POOL_SCALE -> BALL_R, caçapas, bocas, mira, taco e
// câmeras derivam daqui, então física visual e lógica seguem coincidentes.
const POOL_GROW = 1.25;
const POOL = { x: 4.9, z: 0.15, w: 1.14 * POOL_GROW, l: 2.28 * POOL_GROW, topY: 0.84 }; // sinuca
const POOL_SCALE = POOL.w / 280; // m por unidade lógica (isotrópico)
const BALL_R = 8 * POOL_SCALE;   // raio físico da bola (8 un.) em metros
export const POOL_3D = { grow: POOL_GROW, w: POOL.w, l: POOL.l, ballR: BALL_R, scale: POOL_SCALE };
const FELTS = { verde: 0x1e6e46, vinho: 0x6e1e2e, azul: 0x1e4a7a, roxo: 0x4a2a6e, preto: 0x23262b };
// v1.10.2 (pedido do Daniel, 2026-12-23): mesa e bolas do standalone
// sinuca-capote-threejs dentro do Capotou — só o visual da mesa jogável.
// Feltro liso 0x14663a/roughness 0,9 e borracha 0x14632f exatos de lá;
// o feltro "verde" do cosmético aplica esse verde na sinuca (mesas de
// cartas seguem com o verde delas), os outros feltros continuam trocando.
const POOL_FELT_VERDE = 0x14663a;
const POOL_CUSH_VERDE = 0x14632f;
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
    // AgX: destaques (neon, luminárias) rolam suaves sem estourar pra branco
    this.renderer.toneMapping = THREE.AgXToneMapping;
    this.renderer.toneMappingExposure = 1.16;
    this.renderer.shadowMap.type = THREE.PCFShadowMap; // PCFSoft saiu do three; radius suaviza
    this.renderer.shadowMap.enabled = true;
    // info acumulada por frame inteiro (sombra + pós), reset manual no loop:
    // draw calls medidos são os reais, não só o último passe.
    this.renderer.info.autoReset = false;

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
    this.selectedId = null;   // carta da mão selecionada (especial lida)
    this.tableZoom = false;   // v1.11.0: câmera aproxima da mesa na jogada alheia
    this.onCardHover = null;  // ({zone,id,card,x,y}|null) — balão da especial
    this.onTableCardTap = null; // (card|null,x,y) — toque em carta da mesa/vazio
    this._hoverKey = null;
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

    this._buildEnvironment();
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
    // cenário estático fundido por material (draw calls sob controle);
    // fora: ventilador (gira), neon (pisca), mar/espuma/palmeiras (animam)
    const excludeBoteco = new Set();
    if (this.fan) { let n = this.fan; while (n.parent && n.parent !== this.botecoGroup) n = n.parent; excludeBoteco.add(n); }
    this.botecoGroup.traverse((o) => { if (o.material === this.neonMat) excludeBoteco.add(o); });
    this._mergeStatic(this.botecoGroup, excludeBoteco);
    const excludePraia = new Set(this.palms || []);
    this.praiaGroup.traverse((o) => {
      if (o === this.foam || o.material?.map === this.seaTex) excludePraia.add(o);
    });
    this._mergeStatic(this.praiaGroup, excludePraia);
    if (this.festaGroup) this._mergeStatic(this.festaGroup);
    this._mergeStatic(this.tableGroup);
    this._mergeStatic(this.vinteumGroup);
    this._mergeStatic(this.poolGroup);
    this._buildPost();
    // Salão CC0 (modelos originais, v1.6.0): parse sob demanda depois
    // do primeiro frame pra não travar a abertura; se falhar, o boteco
    // procedural continua jogável sem ele.
    this.cc0Ready = false;
    this.cc0Promise = new Promise((resolve) => {
      const start = () => import('./cc0.js')
        .then(({ loadCc0Hall }) => loadCc0Hall(this, this.botecoGroup))
        .then(({ hall, detail }) => {
          this.cc0Group = hall;
          this.cc0Detail = detail;
          detail.visible = this._tier !== 'baixa';
          this.cc0Ready = true;
          this._precompile();
          resolve(true);
        })
        .catch((err) => {
          console.warn('[capotou] salão CC0 não carregou:', err?.message || err);
          resolve(false);
        });
      if (window.requestIdleCallback) requestIdleCallback(start, { timeout: 2500 });
      else setTimeout(start, 600);
    });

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
    const key = `${color}|${rough}|${extra.metalness ?? ''}|${extra.envMapIntensity ?? ''}|${extra.flatShading ? 1 : ''}`;
    if (!this._matCache) this._matCache = new Map();
    if (Object.keys(extra).every((k) => ['metalness', 'envMapIntensity', 'flatShading'].includes(k))
        && this._matCache.has(key)) return this._matCache.get(key);
    const m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0.02, ...extra });
    m.userData.shared = true;
    this._matCache.set(key, m);
    return m;
  }
  // Funde meshes estáticos por material (1 draw call por material em vez
  // de 1 por pecinha) — é o que mantém o custo viável no celular com o
  // cenário detalhado. exclude: subárvores animadas (ventilador, neon...).
  _mergeStatic(root, exclude = new Set()) {
    root.updateWorldMatrix(true, true);
    const rootInv = new THREE.Matrix4().copy(root.matrixWorld).invert();
    const groups = new Map();
    const toRemove = [];
    const walk = (obj) => {
      for (const child of [...obj.children]) {
        if (exclude.has(child)) continue;
        if (child.isMesh && !child.isInstancedMesh && child.geometry
            && !Array.isArray(child.material)) {
          child.updateWorldMatrix(true, false);
          const geo = child.geometry.clone();
          geo.applyMatrix4(new THREE.Matrix4().multiplyMatrices(rootInv, child.matrixWorld));
          const key = [child.material.uuid, child.castShadow ? 1 : 0,
            child.receiveShadow ? 1 : 0, child.renderOrder].join('|');
          if (!groups.has(key)) {
            groups.set(key, {
              material: child.material, cast: child.castShadow,
              receive: child.receiveShadow, order: child.renderOrder, geos: [], sources: [],
            });
          }
          groups.get(key).geos.push(geo);
          groups.get(key).sources.push(child);
          toRemove.push(child);
        } else if (child.children && child.children.length) {
          walk(child);
        }
      }
    };
    walk(root);
    for (const g of groups.values()) {
      if (!g.geos.length) continue;
      const merged = g.geos.length === 1 ? g.geos[0] : mergeGeometries(g.geos, false);
      if (!merged) {
        // merge falhou: mantém as peças originais em cena (nada some)
        for (const geo of g.geos) geo.dispose();
        continue;
      }
      const mesh = new THREE.Mesh(merged, g.material);
      mesh.castShadow = g.cast;
      mesh.receiveShadow = g.receive;
      mesh.renderOrder = g.order;
      const lods = new Set(g.sources.map((o) => o.userData.characterLod).filter(Boolean));
      if (lods.size === 1 && g.sources.every((o) => o.userData.characterLod)) {
        mesh.userData.characterLod = [...lods][0];
      }
      root.add(mesh);
      for (const src of g.sources) {
        src.parent?.remove(src);
        src.geometry?.dispose();
      }
      if (g.geos.length > 1) for (const geo of g.geos) geo.dispose();
    }
  }
  // Vidro físico barato: transmission é caro no celular; reflexo de
  // ambiente + opacidade + clearcoat lê como vidro sem passe extra.
  // Conjuntos PBR são cacheados/compartilhados: pra repetir diferente,
  // clona as texturas (mesma imagem, repeat próprio).
  _repeatMaps(set, rx, ry) {
    const out = {};
    for (const [k, t] of Object.entries(set)) {
      const c = t.clone();
      c.wrapS = c.wrapT = THREE.RepeatWrapping;
      c.repeat.set(rx, ry);
      c.needsUpdate = true;
      out[k] = c;
    }
    return out;
  }
  _glassMat(color = 0xd8ecf5, opacity = 0.38) {
    return new THREE.MeshPhysicalMaterial({
      color, roughness: 0.06, metalness: 0, transparent: true, opacity,
      clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 1.5,
      side: THREE.DoubleSide, depthWrite: false,
    });
  }
  // AO de contato "baked": disco radial sob móveis/bolas/personagens.
  _contact(parent, x, y, z, rx, rz, opacity = 0.5) {
    if (!this._contactMat) {
      this._contactMat = new THREE.MeshBasicMaterial({
        map: contactShadowTexture(), transparent: true, depthWrite: false,
        opacity: 1, color: 0x000000,
      });
    }
    const m = new THREE.Mesh(new THREE.PlaneGeometry(rx * 2, rz * 2),
      this._contactMat.clone());
    m.material.opacity = opacity;
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, y, z);
    m.renderOrder = 2;
    parent.add(m);
    return m;
  }
  // Environment map procedural do próprio boteco (PMREM de uma ceninha com
  // luminárias quentes, neon rosa, janela azul e feltro verde): reflexo
  // crível em bolas, vidro, metal e verniz sem arquivo externo.
  _buildEnvironment() {
    const env = new THREE.Scene();
    env.background = new THREE.Color(0x2a1a0e);
    const box = (color, intensity, w, h, d, x, y, z) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity) }));
      m.position.set(x, y, z); env.add(m);
    };
    box(0x1e6e46, 0.5, 14, 0.2, 14, 0, -2.2, 0);        // feltro/chão verde
    box(0xffd9a0, 7, 3.2, 0.25, 1.1, 0, 4.2, 0);       // luminária da sinuca
    box(0xffc98a, 5, 1.6, 0.25, 1.6, -3.4, 3.8, 2.4);  // luminária da mesa
    box(0xff4fa3, 4, 4.5, 1.1, 0.2, -1.5, 2.2, -5);    // neon
    box(0x7fb0e0, 2.2, 3.4, 2.2, 0.2, 4.6, 2.0, -5);   // janela da noite
    box(0xbfe8f7, 2.6, 1.0, 2.0, 0.2, 3.2, 1.2, -4.6);// geladeira acesa
    box(0x6e4525, 0.8, 14, 5, 0.2, 0, 1.2, 6);         // parede quente atrás
    box(0x37e0c8, 1.6, 4.5, 0.18, 0.2, -1.5, 1.5, -5); // filete do neon
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this._envRT = pmrem.fromScene(env, 0.05);
    this._envTex = this._envRT.texture;
    this.scene.environment = this._envTex;
    this.scene.environmentIntensity = 0.32;
    pmrem.dispose();
    env.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
  }
  // Pós-processamento por qualidade (ver cabeçalho). Gradação própria:
  // vinheta sutil + saturação/contraste leves + calor, em HDR linear
  // antes do AgX do OutputPass. Bloom só pega o que passa do limiar
  // (neon/luminárias/geladeira têm cor > 1 de propósito).
  _buildPost() {
    const rt = new THREE.WebGLRenderTarget(2, 2, {
      type: THREE.HalfFloatType, samples: 2,
    });
    this.composer = new EffectComposer(this.renderer, rt);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(640, 400), 0.24, 0.45, 1.05);
    this.composer.addPass(this.bloomPass);
    this.gradePass = new ShaderPass({
      uniforms: {
        tDiffuse: { value: null },
        uVignette: { value: 0.32 },
        uSaturation: { value: 1.09 },
        uContrast: { value: 1.045 },
        uWarm: { value: new THREE.Vector3(1.03, 1.0, 0.96) },
      },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
        uniform sampler2D tDiffuse;
        uniform float uVignette, uSaturation, uContrast;
        uniform vec3 uWarm;
        varying vec2 vUv;
        void main(){
          vec4 c = texture2D(tDiffuse, vUv);
          vec3 col = c.rgb * uWarm;
          float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
          col = mix(vec3(lum), col, uSaturation);
          col = (col - 0.18) * uContrast + 0.18;
          float d = distance(vUv, vec2(0.5, 0.46));
          col *= 1.0 - uVignette * smoothstep(0.42, 0.92, d);
          gl_FragColor = vec4(max(col, 0.0), c.a);
        }`,
    });
    this.composer.addPass(this.gradePass);
    this.composer.addPass(new OutputPass());
    this._postEnabled = true;
  }
  postStats() {
    return {
      pos: !!this._postEnabled,
      bloom: !!(this.bloomPass && this.bloomPass.enabled),
      msaa: this.composer ? this.composer.renderTarget1.samples : 0,
      toneMapping: 'AgX',
    };
  }
  // Pré-compila os shaders da cena (e variantes com/sem sombra) pra não
  // travar compilando no meio da partida ao trocar de modo/qualidade.
  _precompile() {
    try {
      this.renderer.compile(this.scene, this.camera);
      if (this._postEnabled && this.composer) this.composer.render();
    } catch (e) { /* segue o jogo */ }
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
    if (this.composer) {
      this.composer.setPixelRatio(this.renderer.getPixelRatio());
      this.composer.setSize(w, h);
    }
    this.camera.aspect = w / h;
    // Retrato na mesa/duelo: FOV vertical maior abre o campo horizontal e
    // mantém os oponentes das laterais dentro do enquadramento.
    const portrait = this.camera.aspect < 0.75;
    this.camera.fov = this.mode === 'sinuca'
      ? clamp((this._camSettings?.fov ?? 66) + (portrait ? 10 : 0), 50, 92)
      : portrait ? ((this.mode === 'mesa' || this.mode === 'vinteum') ? 82 : 74) : 56;
    this.camera.updateProjectionMatrix();
    // o leque da mão é calculado pela largura visível: girar/redimensionar
    // a tela redistribui as cartas sem estourar o retrato
    if (this.hand && this.hand.length) this._layoutHand();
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
    // Baixa renderiza a 0,85× (upscale) pra segurar fluidez no A55.
    const pr = tier === 'baixa' ? 0.85 : tier === 'media' ? Math.min(dpr, 1.5) : Math.min(dpr, 2);
    this.renderer.setPixelRatio(pr);
    // Sombras: spots apertados sobre as mesas (frustum pequeno = sombra
    // nítida e suave com PCFSoft + contato endurecido pelos discos de AO).
    // Baixa desliga sombras de verdade (sem passe de sombra).
    const shadows = tier !== 'baixa';
    if (this.renderer.shadowMap.enabled !== shadows) {
      this.renderer.shadowMap.enabled = shadows;
      this.scene.traverse((o) => {
        const mats = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
        for (const m of mats) m.needsUpdate = true;
      });
    }
    const size = tier === 'alta' ? 2048 : 1024;
    for (const light of [this.poolLight, this.lampLight, this.sun]) {
      if (!light) continue;
      if (light.shadow.mapSize.x !== size) {
        light.shadow.mapSize.set(size, size);
        if (light.shadow.map) { light.shadow.map.dispose(); light.shadow.map = null; }
      }
    }
    this._applyShadowCasters();
    // Pós: Baixa renderiza direto (MSAA do canvas, sem custo de composer);
    // Média/Alta usam composer HDR com MSAA 2x/4x + bloom + gradação.
    this._postEnabled = tier !== 'baixa' && !!this.composer;
    if (this.composer) {
      const samples = tier === 'alta' ? 4 : 2;
      for (const rt of [this.composer.renderTarget1, this.composer.renderTarget2]) {
        if (rt.samples !== samples) { rt.samples = samples; rt.dispose(); }
      }
      this.bloomPass.enabled = true;
      this.bloomPass.strength = tier === 'alta' ? 0.28 : 0.2;
      this.gradePass.uniforms.uVignette.value = tier === 'alta' ? 0.34 : 0.28;
    }
    // Luzes práticas secundárias e reflexo de ambiente escalam junto.
    this._applyLightVisibility();
    // Baixa sem IBL (custo por fragmento); reflexo de ambiente é Média/Alta.
    this.scene.environment = tier === 'baixa' ? null : (this._envTex || null);
    this.scene.environmentIntensity = tier === 'media' ? 0.32 : 0.45;
    this._envIntensity = tier === 'baixa' ? 0.4 : tier === 'media' ? 0.7 : 0.95;
    for (const entry of this.poolBalls.values())
      entry.mesh.material.envMapIntensity = this._envIntensity;
    if (this.cc0Detail) this.cc0Detail.visible = tier !== 'baixa';
    for (const ch of [...this.players,
      ...(this.opponent ? [this.opponent] : []),
      ...(this.poolOpponent ? [this.poolOpponent] : [])]) {
      applyCharacterLod(ch, tier);
    }
    this._resize();
    this._precompile();
  }
  // Luz prática só existe no shader quando está acesa naquele cenário/
  // qualidade (intensidade 0 com visible=true custaria igual).
  _applyLightVisibility() {
    const tier = this._tier || 'media';
    const praia = this.scenario === 'praia';
    const festa = this.scenario === 'festa';
    if (this.counterLight) this.counterLight.visible = !praia && tier !== 'baixa';
    if (this.neonLight) this.neonLight.visible = !praia;
    if (this.fridgeLight) this.fridgeLight.visible = !praia && tier === 'alta';
    if (this.windowLight) this.windowLight.visible = !praia && tier === 'alta';
    if (this.festaLight) this.festaLight.visible = festa && tier !== 'baixa';
    if (this.lampLight) this.lampLight.visible = !praia;
    if (this.poolLight) this.poolLight.visible = !praia;
    if (this.tableFillLight) this.tableFillLight.visible = tier !== 'baixa';
    if (this.poolFillLight) this.poolFillLight.visible = tier !== 'baixa' && !praia;
  }
  // Quem projeta sombra depende do cenário: no boteco os spots das mesas;
  // na praia o sol. Baixa: ninguém (shadowMap desligado).
  _applyShadowCasters() {
    const shadows = this._tier !== 'baixa';
    const praia = this.scenario === 'praia';
    if (this.poolLight) this.poolLight.castShadow = shadows && !praia;
    if (this.lampLight) this.lampLight.castShadow = shadows && !praia;
    if (this.sun) this.sun.castShadow = shadows && praia;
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
    this.hemi.intensity = praia ? 0.95 : festa ? 0.42 : 0.34;
    this.hemi.color.set(praia ? 0xeaf6ff : 0xffe6c4);
    this.hemi.groundColor.set(praia ? 0xe8d9a4 : 0x4a3421);
    // No boteco o "sol" é só preenchimento quente vindo da janela;
    // na praia ele vira o sol de verdade (com sombra).
    this.sun.intensity = praia ? 2.6 : 0.5;
    this.sun.color.set(praia ? 0xfff2d8 : 0xffd9a8);
    this.lampLight.intensity = praia ? 0 : festa ? 11 : 9;
    this.poolLight.intensity = praia ? 0 : 10.5;
    if (this.neonLight) this.neonLight.intensity = praia ? 0 : 5;
    if (this.counterLight) this.counterLight.intensity = praia ? 0 : 6;
    if (this.fridgeLight) this.fridgeLight.intensity = praia ? 0 : 3.2;
    if (this.windowLight) this.windowLight.intensity = praia ? 0 : 4.5;
    if (this.festaLight) this.festaLight.intensity = festa ? 18 : 0;
    this.scene.environmentIntensity =
      (this._tier === 'baixa' ? 0.18 : this._tier === 'alta' ? 0.45 : 0.32)
      * (praia ? 1.25 : 1);
    this._applyShadowCasters();
    this._applyLightVisibility();
    this._precompile();
  }

  // Geladeira de bebidas, relógio, prateleira de copos e quadros extras.
  _buildBotecoExtras() {
    const g = this.botecoGroup;
    const woodDark = this._woodDarkMat || this._mat(0x4a2e18, 0.85);
    // geladeira expositora ao lado do balcão
    const fridge = new THREE.Group();
    fridge.position.set(2.6, 0, -5.55);
    g.add(fridge);
    const fridgeBody = new THREE.MeshPhysicalMaterial({
      color: 0xb02030, roughness: 0.32, metalness: 0.15,
      clearcoat: 0.8, clearcoatRoughness: 0.25, envMapIntensity: 1.0,
    });
    this._box(fridge, 0.95, 2.0, 0.72, fridgeBody, 0, 1.0, 0).castShadow = true;
    // interior aceso atrás do vidro (fundo claro emissivo = expositora)
    const fridgeIn = new THREE.MeshStandardMaterial({
      color: 0xdceef7, roughness: 0.6, emissive: 0xbfe8f7, emissiveIntensity: 0.42 });
    this._box(fridge, 0.8, 1.55, 0.03, fridgeIn, 0, 1.12, -0.18);
    this._box(fridge, 0.8, 1.55, 0.03, this._glassMat(0xd8f4ff, 0.2), 0, 1.12, 0.37);
    this._box(fridge, 0.86, 0.07, 0.05, fridgeBody, 0, 1.93, 0.37);
    this._box(fridge, 0.86, 0.07, 0.05, fridgeBody, 0, 0.32, 0.37);
    this._box(fridge, 0.07, 1.62, 0.05, fridgeBody, -0.43, 1.12, 0.37);
    this._box(fridge, 0.07, 1.62, 0.05, fridgeBody, 0.43, 1.12, 0.37);
    const glow = new THREE.MeshBasicMaterial({ color: 0xd8f4ff });
    glow.color.multiplyScalar(1.8); // HDR: entra no bloom
    this._box(fridge, 0.72, 0.05, 0.02, glow, 0, 1.82, 0.35);
    // letreiro da geladeira
    const signMat = new THREE.MeshBasicMaterial({ color: 0xffe9b0 });
    signMat.color.multiplyScalar(1.35);
    this._box(fridge, 0.7, 0.13, 0.02, signMat, 0, 2.02, 0.37);
    this._contact(g, 2.6, 0.012, -5.3, 0.75, 0.62, 0.6);
    const canCols = [0xe84a5f, 0xf4c542, 0x37c8b4, 0x2470c9, 0xff8c42, 0x2e7d4f];
    for (let shelf = 0; shelf < 4; shelf++) {
      this._box(fridge, 0.76, 0.03, 0.5, this._mat(0xd8d2c4, 0.6), 0, 0.48 + shelf * 0.38, 0.08);
      for (let i = 0; i < 6; i++) {
        this._cyl(fridge, 0.045, 0.045, 0.15,
          this._mat(canCols[(i + shelf * 2) % canCols.length], 0.25,
            { metalness: 0.75, envMapIntensity: 1.2 }),
          -0.3 + i * 0.12, 0.575 + shelf * 0.38, 0.12, 12);
      }
    }
    this._box(fridge, 0.05, 0.7, 0.05, this._mat(0x8a8f96, 0.35, { metalness: 0.7 }), 0.42, 1.1, 0.4);
    // relógio de parede
    const clock = new THREE.Group();
    clock.position.set(-7.94, 3.05, 0.6);
    clock.rotation.y = Math.PI / 2;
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
    const glassMat = this._glassMat();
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
      const art = new THREE.Mesh(new THREE.PlaneGeometry(0.82, 0.59),
        new THREE.MeshStandardMaterial({ map: posterTexture(i + 1), roughness: 0.85 }));
      art.position.z = 0.03; f.add(art);
      void frameCols;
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
          emissive: lanternCols[i % lanternCols.length], emissiveIntensity: 1.05,
        }), lx, 3.35, lz, 16);
      lamp.scale.y = 0.82;
    }
    this.festaLight = new THREE.PointLight(0xff9d5c, 0, 12, 1.6);
    this.festaLight.position.set(0, 3.0, 0.6);
    g.add(this.festaLight);
  }

  // v1.11.0 (pedido do Daniel): durante a jogada dos outros e na
  // resolução da vaza a câmera aproxima da mesa pra ler as cartas;
  // na vez do jogador volta ao enquadramento mão+mesa. Só muda o alvo
  // do lerp existente (transição suave) e NÃO toca yaw/pitch do olhar
  // manual — o arrasto continua somando por cima do zoom.
  setTableZoom(on) {
    this.tableZoom = !!on && this.mode === 'mesa';
  }
  setCameraMode(mode) {
    this.mode = mode;
    this.tableZoom = false;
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
        if (this.tableZoom) {
          // zoom na vaza: mais perto e mais de cima, mirando a fileira
          // de cartas no centro (oponentes saem parcialmente do quadro,
          // é o preço de ler a mesa no retrato)
          const portrait = this.camera.aspect < 0.75;
          return portrait
            ? [new THREE.Vector3(TABLE.x, 1.74, TABLE.z + 1.78),
               new THREE.Vector3(TABLE.x, 0.80, TABLE.z + 0.06)]
            : [new THREE.Vector3(TABLE.x, 1.62, TABLE.z + 1.80),
               new THREE.Vector3(TABLE.x, 0.80, TABLE.z + 0.02)];
        }
        // enquadramento normal (sua vez/apostas): mão + mesa + oponentes;
        // v1.11.0 um pouco mais perto que o antigo pra vaza ler sem zoom
        return [new THREE.Vector3(TABLE.x, 1.98, TABLE.z + 2.95),
                new THREE.Vector3(TABLE.x, 0.92, TABLE.z - 0.38)];
      case 'vinteum':
        // recuada: adversário em tamanho parecido com o da mesa de Capote
        return [new THREE.Vector3(VINTEUM.x, 1.88, VINTEUM.z + 2.85),
                new THREE.Vector3(VINTEUM.x, 0.9, VINTEUM.z - 0.3)];
      case 'sinuca':
        if (this._poolCamGoal) return this._poolCamGoal;
        return [new THREE.Vector3(POOL.x, 3.0, POOL.z + 3.45),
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
    this.hemi = new THREE.HemisphereLight(0xffe6c4, 0x4a3421, 0.34);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xffd9a8, 0.5);
    this.sun.position.set(6.5, 7.5, -3.5);
    this.sun.shadow.camera.left = -9; this.sun.shadow.camera.right = 9;
    this.sun.shadow.camera.top = 9; this.sun.shadow.camera.bottom = -9;
    this.sun.shadow.camera.far = 30;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.03;
    this.sun.shadow.radius = 4;
    this.scene.add(this.sun);
    this.scene.add(this.sun.target);
    // Luz principal da mesa de cartas: spot quente da luminária, com
    // sombra suave (penumbra) e frustum apertado.
    this.lampLight = new THREE.SpotLight(0xffb45e, 9, 10, 1.02, 0.62, 1.7);
    this.lampLight.position.set(TABLE.x, 2.78, TABLE.z);
    this.lampLight.target.position.set(TABLE.x, TABLE.topY, TABLE.z);
    this.lampLight.shadow.camera.near = 0.6;
    this.lampLight.shadow.camera.far = 6;
    this.lampLight.shadow.bias = -0.0002;
    this.lampLight.shadow.normalBias = 0.02;
    this.lampLight.shadow.radius = 5;
    this.scene.add(this.lampLight, this.lampLight.target);
    // Luz principal da sinuca: spot da luminária de 3 cúpulas cobrindo a
    // mesa inteira — é ela que desenha a sombra das bolas no feltro.
    this.poolLight = new THREE.SpotLight(0xffd9a8, 10.5, 9, 0.92, 0.48, 1.65);
    this.poolLight.position.set(POOL.x, 2.32, POOL.z);
    this.poolLight.target.position.set(POOL.x, POOL.topY, POOL.z);
    this.poolLight.shadow.camera.near = 0.5;
    this.poolLight.shadow.camera.far = 5;
    this.poolLight.shadow.bias = -0.00015;
    this.poolLight.shadow.normalBias = 0.012;
    this.poolLight.shadow.radius = 4;
    this.scene.add(this.poolLight, this.poolLight.target);
    // Luzes práticas (cor/intensidade críveis, sem sombra):
    const counter = new THREE.PointLight(0xff9d5c, 6, 9, 1.8);
    counter.position.set(-2.4, 2.6, -4.3);
    this.scene.add(counter);
    this.counterLight = counter;
    this.neonLight = new THREE.PointLight(0xff4fa3, 5, 8, 1.9);
    this.neonLight.position.set(-2.2, 3.45, -5.1);
    this.scene.add(this.neonLight);
    this.fridgeLight = new THREE.PointLight(0xbfe8f7, 3.2, 4.5, 1.8);
    this.fridgeLight.position.set(2.6, 1.35, -4.9);
    this.scene.add(this.fridgeLight);
    this.windowLight = new THREE.PointLight(0x6f9fd8, 4.5, 7, 1.8);
    this.windowLight.position.set(4.9, 2.4, -5.3);
    this.scene.add(this.windowLight);
    // Preenchimento de retrato dos personagens v1.5.0: luz suave vinda do
    // jogador para rosto/olhos não caírem em sombra sob as luminárias.
    // Sem sombra e só Média/Alta (Baixa preserva o orçamento do A55).
    this.tableFillLight = new THREE.PointLight(0xffd9b0, 2.4, 5.5, 1.9);
    this.tableFillLight.position.set(TABLE.x - 1.15, 2.15, TABLE.z + 2.35);
    this.scene.add(this.tableFillLight);
    this.poolFillLight = new THREE.PointLight(0xcfe4ff, 2.0, 5, 1.9);
    this.poolFillLight.position.set(POOL.x + 0.4, 2.0, POOL.z + 2.5);
    this.scene.add(this.poolFillLight);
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
    // mesa com lerp mais lento: o zoom entra/sai suave, sem enjoar
    const ck = 1 - Math.exp(-dt * (this.mode === 'lobby' ? 1.6 : this.mode === 'sinuca' ? 3.4 * (this._camSettings?.speed ?? 1) : this.mode === 'mesa' ? 2.3 : 3.4));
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
    this.renderer.info.reset();
    if (this._postEnabled && this.composer) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
  }

  // ---------- cenário: boteco ----------
  _buildBoteco() {
    const g = this.botecoGroup;
    const woodMapsShared = woodMaps('#7a4e28', '#4a2e16');
    const wood = new THREE.MeshStandardMaterial({
      ...woodMapsShared, color: 0xb98a5e, roughness: 1, envMapIntensity: 0.7,
    });
    const woodDark = new THREE.MeshStandardMaterial({
      ...woodMapsShared, color: 0x7a5636, roughness: 1, envMapIntensity: 0.6,
    });
    this._woodMat = wood; this._woodDarkMat = woodDark;
    // piso de tábuas com relevo e verniz gasto (reflexo das luminárias)
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(16.4, 12.9),
      new THREE.MeshPhysicalMaterial({
        ...floorMaps(), roughness: 1, clearcoat: 0.22,
        clearcoatRoughness: 0.6, envMapIntensity: 0.55,
      }));
    floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, 0.25);
    floor.receiveShadow = true; g.add(floor);
    // teto com vigas de madeira
    const ceil = this._box(g, 16.4, 0.15, 12.9, this._mat(0x9a7c55, 0.95), 0, 4.32, 0.25);
    ceil.receiveShadow = true;
    for (let i = 0; i < 5; i++) {
      const beam = this._box(g, 16.4, 0.18, 0.24, woodDark, 0, 4.16, -5 + i * 2.6);
      beam.castShadow = false;
    }
    // paredes: parte alta reboco + lambril de azulejo esmaltado
    const wallMat = new THREE.MeshStandardMaterial({ ...wallMaps(), roughness: 1 });
    const tileSet = tileMaps();
    for (const t of Object.values(tileSet)) t.repeat.set(12, 1);
    const tileMat = new THREE.MeshPhysicalMaterial({
      ...tileSet, roughness: 1, clearcoat: 0.7, clearcoatRoughness: 0.22,
      envMapIntensity: 0.9,
    });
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
    for (const [w, h, d, x, y, z] of tiles) {
      const t = this._box(g, w, h, d, tileMat, x, y, z);
      t.receiveShadow = true;
    }
    // faixa pintada + rodapé escuro (transição parede/piso crível)
    this._box(g, 16.4, 0.14, 0.05, this._mat(0xb8432f, 0.7), 0, 3.55, -5.98);
    this._box(g, 16.4, 0.09, 0.07, woodDark, 0, 1.29, -5.96);
    this._box(g, 0.07, 0.09, 12.9, woodDark, -7.96, 1.29, 0.25);
    this._box(g, 0.07, 0.09, 12.9, woodDark, 7.96, 1.29, 0.25);

    // ----- balcão -----
    const counter = new THREE.Group(); counter.position.set(-2.4, 0, -5.35); g.add(counter);
    this._box(counter, 8.2, 1.08, 0.85, wood, 0, 0.54, 0).castShadow = true;
    // tampo de madeira nobre envernizada (reflexo de neon/garrafas)
    const counterTop = new THREE.MeshPhysicalMaterial({
      ...woodMaps('#8a5a34', '#5f3c20'), color: 0xc79a68, roughness: 1,
      clearcoat: 0.85, clearcoatRoughness: 0.28, envMapIntensity: 1.0,
    });
    const topMesh = this._box(counter, 8.5, 0.09, 1.05, counterTop, 0, 1.12, 0);
    topMesh.castShadow = true; topMesh.receiveShadow = true;
    this._box(counter, 8.5, 0.05, 1.09, woodDark, 0, 1.05, 0); // friso sob o tampo
    for (let i = 0; i < 6; i++) {
      const panel = this._box(counter, 1.05, 0.8, 0.05, woodDark, -3.4 + i * 1.36, 0.52, 0.45);
      panel.receiveShadow = true;
      this._box(counter, 0.9, 0.65, 0.02, wood, -3.4 + i * 1.36, 0.52, 0.485);
    }
    // barra de apoio pros pés (metal) + AO de contato no chão
    const footBar = this._cyl(counter, 0.028, 0.028, 8.0,
      this._mat(0xb8bcc2, 0.28, { metalness: 0.9, envMapIntensity: 1.3 }), 0, 0.22, 0.62, 12);
    footBar.rotation.z = Math.PI / 2;
    this._contact(g, -2.4, 0.012, -5.1, 4.6, 0.95, 0.55);
    // prateleiras com garrafas (instanced)
    const bottleGeo = new THREE.CylinderGeometry(0.045, 0.05, 0.3, 10);
    const bottleMat = new THREE.MeshPhysicalMaterial({
      roughness: 0.08, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.1,
      envMapIntensity: 1.4,
    });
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
    // rótulos claros nas garrafas (instanciados, mesmo transform)
    const labelGeo = new THREE.CylinderGeometry(0.0515, 0.0525, 0.11, 10, 1, true);
    const labelMat = new THREE.MeshStandardMaterial({
      color: 0xf2e3c6, roughness: 0.85, side: THREE.DoubleSide });
    const labels = new THREE.InstancedMesh(labelGeo, labelMat, 84);
    let li = 0;
    for (let shelf = 0; shelf < 3; shelf++) {
      const sy = 1.85 + shelf * 0.52;
      for (let i = 0; i < 28 && li < 84; i++) {
        dummy.position.set(-6.0 + i * 0.27 + ((i * 37 + shelf * 13) % 5) * 0.012, sy - 0.02, -5.78);
        dummy.scale.set(1, 1, 1); dummy.rotation.set(0, 0, 0); dummy.updateMatrix();
        labels.setMatrixAt(li++, dummy.matrix);
      }
    }
    labels.count = li; g.add(labels);
    // espelho fumê atrás das prateleiras (profundidade + reflexo do neon)
    const mirror = new THREE.Mesh(new THREE.PlaneGeometry(7.8, 1.85),
      new THREE.MeshPhysicalMaterial({
        color: 0x8a97a3, roughness: 0.05, metalness: 0.92, envMapIntensity: 1.6,
      }));
    mirror.position.set(-2.4, 2.32, -5.96); g.add(mirror);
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
    const glassMat = this._glassMat();
    for (let i = 0; i < 7; i++) {
      this._cyl(counter, 0.04, 0.032, 0.11, glassMat, -3.4 + i * 1.05, 1.22, 0.22, 10);
    }
    this._makeBottle(counter, 1.8, 1.17, -0.1, 0x2e7d5b);
    this._makeBottle(counter, -1.2, 1.17, 0.05, 0xb8432f);
    // banquinhos do balcão: assento de couro vermelho, pé de metal
    const stoolLeather = new THREE.MeshPhysicalMaterial({
      ...leatherMaps(), color: 0xb03a30, roughness: 1,
      clearcoat: 0.4, clearcoatRoughness: 0.5, envMapIntensity: 0.7,
    });
    const stoolMetal = this._mat(0x9aa0a8, 0.32, { metalness: 0.88, envMapIntensity: 1.2 });
    for (let i = 0; i < 5; i++) {
      const sx = -5.6 + i * 1.6;
      this._cyl(g, 0.22, 0.20, 0.09, stoolLeather, sx, 0.78, -4.35, 18).castShadow = true;
      this._cyl(g, 0.035, 0.035, 0.72, stoolMetal, sx, 0.38, -4.35, 10);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.016, 8, 22), stoolMetal);
      ring.rotation.x = Math.PI / 2; ring.position.set(sx, 0.24, -4.35); g.add(ring);
      this._cyl(g, 0.19, 0.21, 0.035, stoolMetal, sx, 0.025, -4.35, 16);
      this._contact(g, sx, 0.012, -4.35, 0.34, 0.34, 0.5);
    }
    // neon
    this.neonMat = new THREE.MeshBasicMaterial({
      map: neonTexture(), transparent: true, depthWrite: false,
    });
    this.neonMat.color.setScalar(1.55); // HDR: é o neon que o bloom pega
    const neonBack = new THREE.Mesh(new THREE.PlaneGeometry(4.9, 1.3),
      new THREE.MeshStandardMaterial({ color: 0x241428, roughness: 0.9 }));
    neonBack.position.set(-1.9, 3.62, -5.97); g.add(neonBack);
    const neon = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 1.15), this.neonMat);
    neon.position.set(-1.9, 3.62, -5.94); g.add(neon);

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
    const nightMat = new THREE.MeshBasicMaterial({ map: nightTex });
    nightMat.color.setScalar(1.15);
    const night = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 1.9), nightMat);
    win.add(night);
    const winGlass = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 1.9),
      this._glassMat(0xcfe4f5, 0.13));
    winGlass.position.z = 0.045; win.add(winGlass);
    this._box(win, 3.45, 0.09, 0.22, woodDark, 0, -1.08, 0.1); // peitoril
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
      const tTop = this._box(t, 0.98, 0.055, 0.98, wood, 0, 0.76, 0);
      tTop.castShadow = true; tTop.receiveShadow = true;
      this._box(t, 0.9, 0.05, 0.9, woodDark, 0, 0.71, 0);
      this._cyl(t, 0.05, 0.065, 0.7, woodDark, 0, 0.36, 0, 12);
      this._cyl(t, 0.3, 0.34, 0.045, woodDark, 0, 0.03, 0, 16);
      this._contact(g, tx, 0.012, tz, 0.72, 0.72, 0.5);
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

    // luminárias penduradas: cúpula de metal esmaltado verde, interior
    // claro, lâmpada HDR (bloom) e halo suave
    const shadeOuter = new THREE.MeshPhysicalMaterial({
      color: 0x0f4a2e, roughness: 0.38, metalness: 0.2,
      clearcoat: 0.5, clearcoatRoughness: 0.45, envMapIntensity: 0.22,
      side: THREE.DoubleSide,
    });
    const shadeInner = new THREE.MeshStandardMaterial({
      color: 0xfff2d8, roughness: 0.5, emissive: 0xffd9a0, emissiveIntensity: 0.32,
      side: THREE.BackSide,
    });
    for (const [lx, lz] of [[TABLE.x, TABLE.z], [POOL.x, POOL.z], [VINTEUM.x, VINTEUM.z], [-2.4, -4.2]]) {
      const lamp = new THREE.Group(); lamp.position.set(lx, 0, lz); g.add(lamp);
      this._cyl(lamp, 0.014, 0.014, 1.42, this._mat(0x222222, 0.6, { metalness: 0.6 }), 0, 3.58, 0, 6);
      this._cyl(lamp, 0.05, 0.07, 0.07, this._mat(0xc9a15e, 0.3, { metalness: 0.85, envMapIntensity: 1.3 }), 0, 2.9, 0, 14);
      const shadeGeo = new THREE.CylinderGeometry(0.085, 0.28, 0.27, 24, 1, true);
      const shade = new THREE.Mesh(shadeGeo, shadeOuter);
      shade.position.y = 2.76; lamp.add(shade);
      const inner = new THREE.Mesh(shadeGeo, shadeInner);
      inner.position.y = 2.76; inner.scale.setScalar(0.985); lamp.add(inner);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.012, 8, 28),
        this._mat(0xc9a15e, 0.3, { metalness: 0.85, envMapIntensity: 1.3 }));
      rim.rotation.x = Math.PI / 2; rim.position.y = 2.63; lamp.add(rim);
      const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffe2b0 });
      bulbMat.color.multiplyScalar(2.0); // HDR pro bloom
      this._sph(lamp, 0.062, bulbMat, 0, 2.66, 0, 16);
    }
    // ventilador de teto girando
    const fanBase = new THREE.Group(); fanBase.position.set(-2.6, 4.24, -0.6); g.add(fanBase);
    this._cyl(fanBase, 0.03, 0.03, 0.42, woodDark, 0, -0.2, 0, 8);
    this.fan = new THREE.Group(); this.fan.position.y = -0.44; fanBase.add(this.fan);
    this._sph(this.fan, 0.14, this._mat(0x8a8f96, 0.3, { metalness: 0.85, envMapIntensity: 1.2 }), 0, 0, 0, 16);
    const fanLightMat = new THREE.MeshBasicMaterial({ color: 0xffe2b0 });
    fanLightMat.color.multiplyScalar(1.8);
    this._sph(this.fan, 0.09, fanLightMat, 0, -0.13, 0, 14);
    for (let i = 0; i < 4; i++) {
      const blade = this._box(this.fan, 1.05, 0.022, 0.25, wood, 0.64, 0, 0);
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
    this._cyl(plant, 0.31, 0.24, 0.52, this._mat(0xb85a32, 0.85), 0, 0.26, 0, 16).castShadow = true;
    this._cyl(plant, 0.33, 0.33, 0.07, this._mat(0x9c4a28, 0.85), 0, 0.52, 0, 16);
    this._contact(g, 7.3, 0.012, -5.2, 0.5, 0.5, 0.55);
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
    // vidro colorido translúcido com clearcoat: luz atravessa de leve e o
    // ambiente reflete no ombro da garrafa
    const glass = new THREE.MeshPhysicalMaterial({
      color, roughness: 0.07, metalness: 0, transparent: true, opacity: 0.88,
      clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 1.5,
    });
    const body = this._cyl(b, 0.05, 0.056, 0.24, glass, 0, 0.12, 0, 16);
    body.castShadow = true;
    this._cyl(b, 0.017, 0.046, 0.13, glass, 0, 0.3, 0, 14);
    this._cyl(b, 0.019, 0.019, 0.035, glass, 0, 0.375, 0, 12); // bocal
    this._cyl(b, 0.02, 0.02, 0.018,
      this._mat(0xd8b25e, 0.3, { metalness: 0.85, envMapIntensity: 1.3 }), 0, 0.4, 0, 12); // tampa
    this._cyl(b, 0.0535, 0.0545, 0.1, this._mat(0xf2e3c6, 0.88), 0, 0.12, 0, 16); // rótulo
    this._cyl(b, 0.0545, 0.055, 0.022, this._mat(0xb8432f, 0.85), 0, 0.185, 0, 16); // faixa
    return b;
  }

  _makeChair(color = 0x7a4a28) {
    const ch = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({
      ...woodMaps('#8a5a34', '#5f3c20'), color: new THREE.Color(color).multiplyScalar(1.55),
      roughness: 1, envMapIntensity: 0.6,
    });
    const seat = this._box(ch, 0.47, 0.055, 0.45, mat, 0, 0.47, 0);
    seat.castShadow = true; seat.receiveShadow = true;
    // encosto com ripas (volume de cadeira de boteco, não placa)
    for (const s of [-1, 1]) {
      const post = this._box(ch, 0.055, 0.62, 0.055, mat, s * 0.2, 0.79, -0.21);
      post.castShadow = true;
    }
    for (const ry of [1.04, 0.88, 0.72]) {
      const slat = this._box(ch, 0.45, 0.09, 0.04, mat, 0, ry, -0.21);
      slat.castShadow = true;
    }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      this._cyl(ch, 0.026, 0.032, 0.47, mat, sx * 0.19, 0.235, sz * 0.18, 10).castShadow = true;
    }
    this._box(ch, 0.4, 0.04, 0.04, mat, 0, 0.16, 0.18);  // travessa frontal
    this._contact(ch, 0, 0.012, 0, 0.42, 0.42, 0.45);
    this._mergeStatic(ch);
    return ch;
  }

  // ---------- cenário: praia ----------
  _buildPraia() {
    const g = this.praiaGroup;
    const sky = new THREE.Mesh(new THREE.SphereGeometry(55, 24, 14),
      new THREE.MeshBasicMaterial({ map: skyTexture(), side: THREE.BackSide, fog: false }));
    g.add(sky);
    const sandTex = sandTexture();
    const sand = new THREE.Mesh(new THREE.CircleGeometry(34, 40),
      new THREE.MeshStandardMaterial({ map: sandTex, roughness: 1 }));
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
      new THREE.MeshPhysicalMaterial({
        map: this.seaTex, roughness: 0.12, metalness: 0,
        clearcoat: 0.7, clearcoatRoughness: 0.25, envMapIntensity: 1.1,
      }));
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
    const sunMat = new THREE.MeshBasicMaterial({ color: 0xfff0b8, fog: false });
    sunMat.color.multiplyScalar(2.2); // HDR: halo do sol no bloom
    const sunBall = this._sph(g, 1.7, sunMat, 15, 13, -34, 20);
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
    const canopy = new THREE.Mesh(new THREE.ConeGeometry(2.15, 0.62, 24, 1, true),
      new THREE.MeshStandardMaterial({
        map: umbTex, emissive: 0x8a8a8a, emissiveMap: umbTex,
        roughness: 0.9, side: THREE.DoubleSide,
        normalMap: fabricMaps().normalMap, normalScale: new THREE.Vector2(0.4, 0.4),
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
    const woodDark = this._woodDarkMat;
    const feltSet = this._repeatMaps(feltMaps(), 6, 6);
    this.feltMat = new THREE.MeshPhysicalMaterial({
      ...feltSet, color: FELTS.verde, roughness: 1,
      sheen: 0.35, sheenRoughness: 0.6, sheenColor: new THREE.Color(0x9fd8b8),
      envMapIntensity: 0.35,
    });
    const top = this._cyl(g, TABLE.r, TABLE.r - 0.03, 0.1, woodDark, 0, TABLE.topY - 0.05, 0, 44);
    top.castShadow = true; top.receiveShadow = true;
    const felt = this._cyl(g, TABLE.r - 0.13, TABLE.r - 0.13, 0.032, this.feltMat, 0, TABLE.topY + 0.006, 0, 44);
    felt.receiveShadow = true;
    // borda acolchoada de couro (mesa de cartas comercial)
    const rim = new THREE.Mesh(new THREE.TorusGeometry(TABLE.r - 0.055, 0.062, 14, 48),
      new THREE.MeshPhysicalMaterial({
        ...leatherMaps(), color: 0x6e3b22, roughness: 1,
        clearcoat: 0.45, clearcoatRoughness: 0.45, envMapIntensity: 0.8,
      }));
    rim.rotation.x = Math.PI / 2; rim.position.y = TABLE.topY + 0.015;
    rim.castShadow = true; rim.receiveShadow = true; g.add(rim);
    // porta-copos embutidos dourados na borda
    const holderMat = this._mat(0xc9a15e, 0.3, { metalness: 0.85, envMapIntensity: 1.3 });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.26;
      this._cyl(g, 0.062, 0.062, 0.012, holderMat,
        Math.cos(a) * (TABLE.r - 0.055), TABLE.topY + 0.045, Math.sin(a) * (TABLE.r - 0.055), 18);
    }
    // pedestal torneado (lathe) + base larga
    const profile = [
      [0.16, 0], [0.2, 0.06], [0.13, 0.14], [0.11, 0.3], [0.16, 0.42],
      [0.12, 0.55], [0.17, 0.66], [0.24, 0.72],
    ].map(([r, y]) => new THREE.Vector2(r, y));
    const pedestal = new THREE.Mesh(new THREE.LatheGeometry(profile, 24), woodDark);
    pedestal.castShadow = true; g.add(pedestal);
    this._cyl(g, 0.54, 0.6, 0.07, woodDark, 0, 0.035, 0, 28).castShadow = true;
    this._contact(g, 0, 0.012, 0, 1.05, 1.05, 0.55);
    // garrafa + copos decorativos no centro-lado
    this._makeBottle(g, -0.62, TABLE.topY + 0.02, -0.55, 0x2e7d5b);
    const glassMat = this._glassMat();
    for (const [gx, gz] of [[0.68, -0.42], [-0.78, 0.3]]) {
      this._cyl(g, 0.042, 0.034, 0.12, glassMat, gx, TABLE.topY + 0.08, gz, 14);
      this._cyl(g, 0.037, 0.031, 0.075,
        new THREE.MeshPhysicalMaterial({
          color: 0xf0a832, roughness: 0.15, transparent: true, opacity: 0.92,
          clearcoat: 0.6, envMapIntensity: 0.8,
        }), gx, TABLE.topY + 0.058, gz, 14);
      this._cyl(g, 0.039, 0.039, 0.022, this._mat(0xfff6e0, 0.95), gx, TABLE.topY + 0.105, gz, 14);
    }
    // fichas/tampinhas decorativas empilhadas na mesa
    const chipCols = [0xc93a4b, 0x2470c9, 0x159a5c, 0xf4c542];
    chipCols.forEach((col, ci) => {
      for (let i = 0; i < 4 - (ci % 2); i++) {
        this._cyl(g, 0.032, 0.032, 0.009,
          this._mat(col, 0.35, { envMapIntensity: 0.8 }),
          -0.55 + ci * 0.085, TABLE.topY + 0.028 + i * 0.0095, 0.62, 18);
      }
    });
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
    const woodDark = this._woodDarkMat;
    const feltSet = this._repeatMaps(feltMaps(), 4, 3);
    this.vinteumFeltMat = new THREE.MeshPhysicalMaterial({
      ...feltSet, color: FELTS.verde, roughness: 1,
      sheen: 0.35, sheenRoughness: 0.6, sheenColor: new THREE.Color(0x9fd8b8),
      envMapIntensity: 0.35,
    });
    const vTop = this._box(g, 1.34, 0.09, 1.09, woodDark, 0, VINTEUM.topY - 0.045, 0);
    vTop.castShadow = true; vTop.receiveShadow = true;
    const felt = this._box(g, 1.16, 0.032, 0.91, this.vinteumFeltMat, 0, VINTEUM.topY + 0.006, 0);
    felt.receiveShadow = true;
    // moldura de couro ao redor do feltro
    const leather = new THREE.MeshPhysicalMaterial({
      ...leatherMaps(), color: 0x6e3b22, roughness: 1,
      clearcoat: 0.45, clearcoatRoughness: 0.45, envMapIntensity: 0.8,
    });
    for (const sgn of [-1, 1]) {
      this._box(g, 1.3, 0.045, 0.09, leather, 0, VINTEUM.topY + 0.01, sgn * 0.5);
      this._box(g, 0.09, 0.045, 0.92, leather, sgn * 0.625, VINTEUM.topY + 0.01, 0);
    }
    for (const [lx, lz] of [[-0.56, -0.44], [0.56, -0.44], [-0.56, 0.44], [0.56, 0.44]]) {
      this._cyl(g, 0.045, 0.06, VINTEUM.topY - 0.06, woodDark, lx, (VINTEUM.topY - 0.06) / 2, lz, 12)
        .castShadow = true;
    }
    this._contact(g, 0, 0.012, 0, 0.95, 0.8, 0.55);
    const chOpp = this._makeChair(0x7a4a28);
    chOpp.position.set(0, 0, -0.92); chOpp.rotation.y = 0; g.add(chOpp);
    const chPlayer = this._makeChair(0x8a4a2a);
    chPlayer.position.set(0, 0, 0.98); chPlayer.rotation.y = Math.PI; g.add(chPlayer);
    this._makeBottle(g, -0.48, VINTEUM.topY + 0.02, -0.32, 0xb8432f);
  }

  setFelt(colorKey) {
    if (!(colorKey in FELTS)) throw new Error(`feltro desconhecido: ${colorKey}`);
    const c = FELTS[colorKey];
    const sheen = new THREE.Color(c).lerp(new THREE.Color(0xffffff), 0.55);
    for (const m of [this.feltMat, this.vinteumFeltMat]) {
      if (!m) continue;
      m.color.setHex(c);
      if (m.sheenColor) m.sheenColor.copy(sheen);
    }
    // Sinuca: o "verde" é o verde liso do standalone (v1.10.2); os
    // outros feltros do cosmético seguem tingindo a mesa normalmente.
    if (this.poolFeltMat) {
      this.poolFeltMat.color.setHex(colorKey === 'verde' ? POOL_FELT_VERDE : c);
    }
  }
  setTableStyle(styleKey) {
    // v1.10.2: clássica = madeira escura do standalone (mapa 0x5a3a20
    // sem tingimento, borracha 0x14632f). Rústica troca o mapa pela
    // madeira clara do mesmo algoritmo; noite tinge o mapa escuro de
    // cinza. Os três estilos continuam visivelmente diferentes.
    const styles = {
      classica: { wood: 0xffffff, dark: 0xffffff, cush: POOL_CUSH_VERDE, light: false },
      rustica: { wood: 0xffffff, dark: 0xe6d3bd, cush: 0x2e7d4f, light: true },
      noite: { wood: 0x8a93a3, dark: 0x565d68, cush: 0x2a2e35, light: false },
    };
    const st = styles[styleKey];
    if (!st) throw new Error(`mesa desconhecida: ${styleKey}`);
    this.tableStyle = styleKey;
    const maps = st.light ? this._poolWoodLightMaps : this._poolWoodDarkMaps;
    for (const m of [this.poolWoodMat, this.poolWoodDarkMat]) {
      if (!m || !maps) continue;
      m.map = maps.map; m.normalMap = maps.normalMap;
      m.roughnessMap = maps.roughnessMap; m.needsUpdate = true;
    }
    if (this.poolWoodMat) this.poolWoodMat.color.setHex(st.wood);
    if (this.poolWoodDarkMat) this.poolWoodDarkMat.color.setHex(st.dark);
    if (this.poolCushMat) this.poolCushMat.color.setHex(st.cush);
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
  // Personagens v1.5.0: construtor procedural detalhado em characters.js
  // (rosto esculpido, olhos/pálpebras, cabelo/barba em cards, figurino em
  // camadas, mãos articuladas e LOD). Mesma estrutura de articulações e
  // animações de antes; standing=true para o Nestor na sinuca.
  _buildCharacter(member, { standing = false } = {}) {
    return buildCharacter(this, member, { standing });
  }
  _disposeCharacter(ch) {
    if (!ch) return;
    this.scene.remove(ch.group);
    const materials = new Set();
    ch.group.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      const mats = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
      for (const m of mats) materials.add(m);
    });
    for (const m of materials) {
      if (m.userData?.shared) continue;
      for (const key of ['map', 'normalMap', 'roughnessMap', 'metalnessMap',
        'aoMap', 'emissiveMap', 'alphaMap', 'bumpMap']) {
        const t = m[key];
        if (t && !t.userData?.shared) t.dispose();
      }
      m.dispose();
    }
  }
  seatPlayers(castIds) {
    this._clearSpeech();
    const wanted = (castIds || []).slice(0, 7);
    if (wanted.length === this.players.length
        && wanted.every((id, i) => this.players[i].member.id === id)) {
      for (const ch of this.players) {
        ch.slumped = false; ch.busy = false;
        ch.upper.rotation.set(ch.baseUpperX || 0, 0, 0);
        ch.head.rotation.set(0, 0, 0);
        setCharacterExpression(ch, 'neutro');
      }
      this._layoutChairs(wanted.length);
      return;
    }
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
    const ch = this._buildCharacter(this._member(castId), { standing: true });
    // taco na mão direita, apontado pra mesa (pose de quem espera a vez)
    const cueG = new THREE.Group();
    const shaft = this._cyl(cueG, 0.011 * POOL_GROW, 0.017 * POOL_GROW, 1.05 * POOL_GROW,
      new THREE.MeshPhysicalMaterial({
        color: 0xd9b48f, roughness: 0.32, clearcoat: 0.9, clearcoatRoughness: 0.22,
      }), 0, 0, 0, 12);
    shaft.rotation.x = Math.PI / 2;
    const butt = this._cyl(cueG, 0.018 * POOL_GROW, 0.022 * POOL_GROW, 0.42 * POOL_GROW,
      new THREE.MeshPhysicalMaterial({
        color: 0x33526e, roughness: 0.38, clearcoat: 0.85, clearcoatRoughness: 0.25,
      }), 0, 0, -0.72 * POOL_GROW, 12);
    butt.rotation.x = Math.PI / 2;
    cueG.position.set(0, -0.92, 0.04);
    cueG.rotation.set(1.52, -0.12, 0.08);
    ch.armR.elbow.add(cueG);
    ch.armR.shoulder.rotation.x = -0.85;
    ch.armR.elbow.rotation.x = -0.35;
    ch.armL.shoulder.rotation.x = -0.7;
    ch.armL.elbow.rotation.x = -0.5;
    ch.group.position.set(POOL.x + 1.68, 0, POOL.z - 1.55);
    ch.group.rotation.y = Math.atan2(POOL.x - (POOL.x + 1.68), POOL.z - (POOL.z - 1.55));
    ch.seatIndex = -3;
    setCharacterExpression(ch, 'carta');
    this.scene.add(ch.group);
    this.poolOpponent = ch;
  }
  animatePoolOpponent(action) {
    const ch = this.poolOpponent;
    if (!ch) return;
    if (action === 'tacar') {
      setCharacterExpression(ch, 'pensar');
      ch.busy = true;
      const upper = ch.upper;
      const baseX = ch.baseUpperX || 0;
      this._tween(0.45, (k) => {
        upper.rotation.x = baseX + Math.sin(k * Math.PI) * 0.42;
      }, easeInOut).then(() => {
        upper.rotation.x = baseX;
        ch.busy = false;
        setCharacterExpression(ch, 'carta');
      });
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
    pos.y = clamp(pos.y, 1.02, 4.05); // abaixo do teto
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
        4.55 / zoom, // clamp segura abaixo do teto (4,32 m)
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
      POOL.z + 3.15 + (f.z - POOL.z) * 0.25);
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
    const rest = { ux: ch.baseUpperX || 0, hx: 0, hz: 0, ls: -0.52, le: -0.55, rs: -0.52, re: -0.55 };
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
    setCharacterExpression(ch, {
      jogarCarta: 'carta', beber: 'beber', comemorar: 'comemorar',
      capotar: 'capotar', levantar: 'neutro', pensar: 'pensar',
    }[action] || 'neutro');
    const done = (p) => p.then(() => {
      ch.busy = false;
      if (!ch.slumped) setCharacterExpression(ch, 'neutro');
    });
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
        ch.upper.position.y = (ch.baseUpperY ?? 0.5) + Math.sin(t * 1.7) * 0.012;
        ch.upper.rotation.x = (ch.baseUpperX || 0) + Math.sin(t * 1.7) * 0.012;
        ch.head.rotation.y = Math.sin(t * 0.55) * 0.16;
        ch.head.rotation.x = -0.08 + Math.sin(t * 0.83) * 0.025; // rosto p/ jogador
        const restL = ch === this.poolOpponent ? -0.7 : -0.52;
        const restR = ch === this.poolOpponent ? -0.85 : -0.52;
        ch.armL.shoulder.rotation.x = restL + Math.sin(t * 1.7) * 0.045;
        ch.armR.shoulder.rotation.x = restR + Math.cos(t * 1.45) * 0.045;
      } else if (ch.slumped) {
        ch.upper.position.y = (ch.baseUpperY ?? 0.5) + Math.sin(t * 0.9) * 0.008; // respiração de sono
        ch.zzzT -= dt;
        if (ch.zzzT <= 0) {
          ch.zzzT = 1.4;
          const headPos = new THREE.Vector3();
          ch.head.getWorldPosition(headPos);
          this._spawnParticle('sono', headPos.add(new THREE.Vector3(0.15, 0.25, 0)),
            new THREE.Vector3(0.12, 0.35, 0), 0.22, 1.8);
        }
      }
      tickCharacterFace(ch, dt, this.time, ch === this.poolOpponent);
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
      map: speechTexture(text), transparent: true, depthWrite: false, toneMapped: false,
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
      map: this._emoteTex[key], transparent: true, depthWrite: false, toneMapped: false,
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
    const w = 0.155, h = 0.232, th = 0.0048; // espessura real de carta
    const key = `${card.rank}|${card.suit}|${card.special || ''}`;
    if (!this._faceTexCache.has(key)) this._faceTexCache.set(key, cardFaceTexture(card));
    // miolo (borda do papelão) projeta a sombra; faces laminadas com
    // clearcoat pegam o reflexo da luminária ao virar
    const core = new THREE.Mesh(new THREE.BoxGeometry(w, h, th),
      this._mat(0xf5efdd, 0.85));
    core.castShadow = true;
    group.add(core);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
      new THREE.MeshPhysicalMaterial({
        map: this._faceTexCache.get(key), roughness: 0.42,
        clearcoat: 0.4, clearcoatRoughness: 0.35, envMapIntensity: 0.7,
      }));
    face.position.z = th / 2 + 0.0004;
    const back = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
      new THREE.MeshPhysicalMaterial({
        map: this._backTex, roughness: 0.42,
        clearcoat: 0.4, clearcoatRoughness: 0.35, envMapIntensity: 0.7,
      }));
    back.position.z = -th / 2 - 0.0004;
    back.rotation.y = Math.PI;
    back.userData.isCardBack = true;
    // moldura neon de hover/seleção (v1.11.0): anel com espessura real
    // em volta da face, escondido até a carta ser apontada/selecionada
    if (!this._cardFrameGeo) {
      const ow = w + 0.02, oh = h + 0.02, iw = w - 0.004, ih = h - 0.004;
      const shape = new THREE.Shape();
      shape.moveTo(-ow / 2, -oh / 2); shape.lineTo(ow / 2, -oh / 2);
      shape.lineTo(ow / 2, oh / 2); shape.lineTo(-ow / 2, oh / 2); shape.closePath();
      const hole = new THREE.Path();
      hole.moveTo(-iw / 2, -ih / 2); hole.lineTo(-iw / 2, ih / 2);
      hole.lineTo(iw / 2, ih / 2); hole.lineTo(iw / 2, -ih / 2); hole.closePath();
      shape.holes.push(hole);
      this._cardFrameGeo = new THREE.ShapeGeometry(shape);
    }
    const glow = new THREE.Mesh(this._cardFrameGeo,
      new THREE.MeshBasicMaterial({ color: 0xff4fd8, toneMapped: false, depthWrite: false }));
    glow.position.z = th / 2 + 0.0012;
    glow.visible = false;
    group.add(face, back, glow);
    group.userData.card = card;
    group.userData.cardId = card.id;
    group.userData.face = face;
    group.userData.back = back;
    group.userData.glow = glow;
    if (faceDown) group.rotation.y = Math.PI;
    return group;
  }

  dealHand(cards, { onTap } = {}) {
    for (const h of this.hand) this.handGroup.remove(h.mesh);
    this.hand = [];
    this.handOnTap = onTap || null;
    this.playable = null;
    this.hoverId = null;
    this.selectedId = null;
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
  // v1.11.0 (pedido do Daniel: "as que estão na minha mão ficam
  // juntas"): leque com espaçamento REAL — a largura visível na
  // distância da mão (FOV × aspecto) manda no tamanho/espaçamento,
  // então 6 cartas cabem separadas no retrato e poucas cartas ficam
  // grandes no desktop. Espaçamento = 1,06× a largura da carta:
  // sobra um vão visível entre elas, cada uma lida inteira.
  _layoutHand() {
    const n = this.hand.length;
    if (!n) return;
    const dist = 0.62;
    const tanHalf = Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2);
    const availW = 2 * dist * tanHalf * (this.camera.aspect || 0.5) * 0.88;
    let s = 0.62;                       // teto (poucas cartas/desktop)
    const cw0 = 0.155 * s;
    if (n > 1) {
      const need = cw0 * (1 + 1.06 * (n - 1));
      if (need > availW) s *= availW / need;
    }
    const spread = 0.155 * s * 1.06;
    // centro da mão a ~79% da altura em qualquer FOV (retrato e desktop):
    // inteira acima da barra de ações, sem sair pela borda de baixo
    const baseY = -dist * tanHalf * 0.58;
    this.hand.forEach((entry, i) => {
      const off = i - (n - 1) / 2;
      const isHover = entry.id === this.hoverId;
      const isSelected = entry.id === this.selectedId;
      const isPlayable = !this.playable || this.playable.has(entry.id);
      const lift = (isSelected ? 0.075 : isHover ? 0.05 : 0)
        + (this.playable && isPlayable ? 0.024 : 0);
      const k = entry.dealK ?? 1;
      entry.mesh.position.set(
        off * spread,
        lerp(-0.75, baseY - Math.pow(Math.abs(off), 1.6) * 0.011 + lift, k),
        -dist - Math.abs(off) * 0.006 + ((isHover || isSelected) ? 0.04 : 0),
      );
      entry.mesh.rotation.set(-0.26, off * 0.03, -off * 0.05);
      entry.mesh.scale.setScalar(s * ((isHover || isSelected) ? 1.17 : 1));
      const dim = this.playable && !isPlayable ? 0.42 : isSelected ? 1.14 : 1;
      entry.mesh.userData.face.material.color.setScalar(dim);
      entry.mesh.userData.back.material.color.setScalar(dim);
      if (entry.mesh.userData.glow) entry.mesh.userData.glow.visible = isHover || isSelected;
      entry.mesh.renderOrder = i + ((isHover || isSelected) ? 50 : 0);
    });
  }
  highlightHand(ids) {
    this.playable = ids ? new Set(ids) : null;
    this._layoutHand();
  }
  setSelected(id) {
    this.selectedId = id || null;
    this._layoutHand();
  }
  // Posição em pixels de uma carta (mão ou mesa) — ancora o balão HTML.
  cardScreenPos(id) {
    const entry = this.hand.find((h) => h.id === id);
    const mesh = entry ? entry.mesh
      : this.tableCards.find((m) => m.userData.card && m.userData.card.id === id);
    if (!mesh) return null;
    const v = mesh.getWorldPosition(new THREE.Vector3()).project(this.camera);
    if (v.z > 1) return null;
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: rect.left + (v.x * 0.5 + 0.5) * rect.width,
      y: rect.top + (-v.y * 0.5 + 0.5) * rect.height,
    };
  }
  removeFromHand(cardId) {
    const idx = this.hand.findIndex((h) => h.id === cardId);
    if (idx < 0) return Promise.resolve();
    const [entry] = this.hand.splice(idx, 1);
    if (this.selectedId === cardId) this.selectedId = null;
    if (this.hoverId === cardId) this.hoverId = null;
    const from = entry.mesh.position.clone();
    const s0 = entry.mesh.scale.x;
    const p = this._tween(0.4, (k) => {
      entry.mesh.position.set(from.x, from.y + k * 0.34, from.z - k * 0.3);
      entry.mesh.rotation.x = -0.26 - k * 0.9;
      entry.mesh.scale.setScalar(s0 * (1 - k * 0.35));
    }, easeOut).then(() => this.handGroup.remove(entry.mesh));
    this._layoutHand();
    return p;
  }
  _bindPointer() {
    this.raycaster = new THREE.Raycaster();
    let downX = 0, downY = 0, downInfo = null;
    // Mão tem prioridade (fica na frente); mesa entra pro balão da
    // especial já jogada (v1.11.0). Devolve {zone,id,card} ou null.
    const pick = (ev) => {
      const rect = this.canvas.getBoundingClientRect();
      const nx = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      this.raycaster.setFromCamera(new THREE.Vector2(nx, ny), this.camera);
      const handHits = this.raycaster.intersectObjects(this.hand.map((h) => h.mesh), true);
      if (handHits.length) {
        const id = handHits[0].object.userData.cardId;
        const entry = this.hand.find((h) => h.id === id);
        return entry ? { zone: 'hand', id, card: entry.card } : null;
      }
      const tableHits = this.raycaster.intersectObjects(this.tableCards, true);
      if (tableHits.length) {
        let o = tableHits[0].object;
        while (o && !o.userData.card) o = o.parent;
        if (o) return { zone: 'table', id: o.userData.card.id, card: o.userData.card };
      }
      return null;
    };
    this._onPointerDown = (ev) => { downX = ev.clientX; downY = ev.clientY; downInfo = pick(ev); };
    this._onPointerMove = (ev) => {
      if (ev.pointerType !== 'mouse') return;
      const info = pick(ev);
      const handId = info && info.zone === 'hand' ? info.id : null;
      if (handId !== this.hoverId) {
        this.hoverId = handId;
        this.canvas.style.cursor = info ? 'pointer' : '';
        this._layoutHand();
      }
      const key = info ? `${info.zone}:${info.id}` : null;
      if (key !== this._hoverKey) {
        this._hoverKey = key;
        for (const m of this.tableCards) {
          if (m.userData.glow) m.userData.glow.visible = !!(info && info.zone === 'table' && m.userData.card.id === info.id);
        }
        if (this.onCardHover) {
          this.onCardHover(info ? { ...info, x: ev.clientX, y: ev.clientY } : null);
        }
      }
    };
    this._onPointerUp = (ev) => {
      const moved = Math.hypot(ev.clientX - downX, ev.clientY - downY);
      if (moved < 9) {
        const info = pick(ev);
        const same = info && downInfo && info.zone === downInfo.zone && info.id === downInfo.id;
        if (same && info.zone === 'hand') {
          if (this.handOnTap) this.handOnTap(info.id);
        } else if (same && info.zone === 'table') {
          if (this.onTableCardTap) this.onTableCardTap(info.card, ev.clientX, ev.clientY);
        } else if (!info && !downInfo) {
          // toque no vazio: fecha balão preso (seleção da mão não cai aqui)
          if (this.onTableCardTap) this.onTableCardTap(null, ev.clientX, ev.clientY);
        }
      }
      downInfo = null;
    };
    this.canvas.addEventListener('pointerdown', this._onPointerDown);
    this.canvas.addEventListener('pointermove', this._onPointerMove);
    this.canvas.addEventListener('pointerup', this._onPointerUp);
  }

  // v1.11.0 (pedido do Daniel: "n da pra ver as cartas na mesa"):
  // a vaza vira uma fileira em arco no centro, cartas 65% maiores,
  // TODAS orientadas pra leitura do jogador (só uma rotação orgânica
  // pequena, determinística pela ordem de jogada) e sem sobrepor.
  // Ordem na fileira = ordem em que foram jogadas (esquerda→direita).
  _tableSlots(count) {
    const spacing = count <= 4 ? 0.30 : count === 5 ? 0.285 : 0.27;
    return Array.from({ length: count }, (_, i) => {
      const off = i - (count - 1) / 2;
      return {
        x: TABLE.x + off * spacing,
        y: TABLE.topY + 0.035 + i * 0.002,
        z: TABLE.z + 0.20 + Math.abs(off) * 0.045,
        rotZ: ((i * 37) % 5 - 2) * 0.028,
      };
    });
  }
  playCardToTable(seatIndex, card) {
    const vinteum = this.mode === 'vinteum';
    const mesh = this._makeCardMesh(card);
    mesh.traverse((o) => { o.userData.cardId = card.id; });
    this.scene.add(mesh);
    let from;
    if (seatIndex === -1) {
      // sai da mão do jogador (se estiver lá, remove do leque)
      const idx = this.hand.findIndex((h) => h.id === card.id);
      if (idx >= 0) {
        const [entry] = this.hand.splice(idx, 1);
        this.handGroup.remove(entry.mesh);
        if (this.selectedId === card.id) this.selectedId = null;
        if (this.hoverId === card.id) this.hoverId = null;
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
    const targetScale = vinteum ? 1 : 1.65;
    if (vinteum) {
      to = new THREE.Vector3(
        VINTEUM.x + (seatIndex === -1 ? -0.22 : 0.22) + (n % 2) * 0.05,
        VINTEUM.topY + 0.03 + n * 0.004,
        VINTEUM.z + (seatIndex === -1 ? 0.16 : -0.16));
      rotZ = (n % 3 - 1) * 0.22;
    } else {
      const slots = this._tableSlots(n + 1);
      const slot = slots[n];
      to = new THREE.Vector3(slot.x, slot.y, slot.z);
      rotZ = slot.rotZ;
      // as que já estavam deslizam pros novos lugares da fileira
      this.tableCards.forEach((m, i) => {
        const s = slots[i];
        const p0 = m.position.clone(), r0 = m.rotation.z, sc0 = m.scale.x;
        const token = (m.userData.flyToken = (m.userData.flyToken || 0) + 1);
        this._tween(0.38, (k) => {
          if (m.userData.flyToken !== token) return;
          m.position.set(lerp(p0.x, s.x, k), lerp(p0.y, s.y, k) + Math.sin(k * Math.PI) * 0.03, lerp(p0.z, s.z, k));
          m.rotation.set(-Math.PI / 2, 0, lerp(r0, s.rotZ, k));
          m.scale.setScalar(lerp(sc0, 1.65, k)); // voo interrompido não congela o tamanho
        }, easeInOut);
      });
    }
    mesh.position.copy(from);
    mesh.rotation.set(-0.4, 0, 0);
    mesh.scale.setScalar(vinteum ? 1 : 0.9);
    this.tableCards.push(mesh);
    const token = (mesh.userData.flyToken = (mesh.userData.flyToken || 0) + 1);
    const mid = from.clone().lerp(to, 0.5); mid.y += 0.42;
    return this._tween(0.55, (k) => {
      if (mesh.userData.flyToken !== token) return;
      const a = from.clone().lerp(mid, k);
      const b = mid.clone().lerp(to, k);
      mesh.position.copy(a.lerp(b, k));
      mesh.rotation.x = lerp(-0.4, -Math.PI / 2, k);
      mesh.rotation.z = lerp(0, rotZ, k);
      mesh.rotation.y = Math.sin(k * Math.PI) * 0.6;
      mesh.scale.setScalar(lerp(vinteum ? 1 : 0.9, targetScale, k));
    }, easeInOut).then(() => {
      if (mesh.userData.flyToken === token) {
        mesh.rotation.set(-Math.PI / 2, 0, rotZ);
        mesh.position.copy(to);
        mesh.scale.setScalar(targetScale);
      }
    });
  }
  clearTableCards() {
    for (const mesh of this.tableCards) {
      const m = mesh;
      const y0 = m.position.y;
      const s0 = m.scale.x;
      m.userData.flyToken = (m.userData.flyToken || 0) + 1;
      this._tween(0.35, (k) => {
        m.position.y = y0 + k * 0.3;
        m.scale.setScalar(Math.max(0.01, s0 * (1 - k * 0.9)));
      }, easeOut).then(() => this.scene.remove(m));
    }
    this.tableCards = [];
    if (this._hoverKey && this._hoverKey.startsWith('table:')) {
      this._hoverKey = null;
      if (this.onCardHover) this.onCardHover(null);
    }
    if (this.oppCardGroup) {
      this.scene.remove(this.oppCardGroup);
      this.oppCardGroup = null;
    }
  }
  setVira(card) {
    if (this.viraMesh) { this.scene.remove(this.viraMesh); this.viraMesh = null; }
    if (this.viraRing) { this.scene.remove(this.viraRing); this.viraRing = null; }
    if (!card) return;
    // v1.11.0: o vira sai do centro (a fileira da vaza mora lá) e vai
    // pro fundo da mesa, maior e orientado pra leitura do jogador
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.20, 0.014, 8, 32),
      new THREE.MeshStandardMaterial({ color: 0xf4c542, roughness: 0.3, metalness: 0.6, emissive: 0x6e4a00 }));
    ring.rotation.x = Math.PI / 2;
    ring.position.set(TABLE.x, TABLE.topY + 0.035, TABLE.z - 0.58);
    this.scene.add(ring);
    this.viraRing = ring;
    const mesh = this._makeCardMesh(card);
    mesh.position.set(TABLE.x, TABLE.topY + 0.045, TABLE.z - 0.58);
    mesh.rotation.set(-Math.PI / 2 + 0.1, 0, 0.1);
    mesh.scale.setScalar(1.35);
    this.scene.add(mesh);
    this.viraMesh = mesh;
    const y0 = mesh.position.y;
    this._tween(0.5, (k, raw) => {
      mesh.position.y = y0 + Math.sin(raw * Math.PI) * 0.16;
      mesh.rotation.z = 0.1 + (1 - k) * 2.2;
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
      holder.position.set(off * (vinteum ? 0.11 : 0.092), Math.abs(off) * -0.008, Math.abs(off) * -0.012);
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
    const glassMat = this._glassMat(0xd8ecf5, 0.34);
    for (let i = 0; i < count; i++) {
      const row = Math.floor(i / 4), colI = i % 4;
      const cx = (colI - Math.min(count, 4) / 2 + 0.5) * 0.105;
      const cz = row * 0.11;
      const cup = new THREE.Group();
      cup.position.set(cx, 0, cz);
      group.add(cup);
      this._cyl(cup, 0.04, 0.032, 0.1, glassMat, 0, 0.05, 0, 16);
      const liquid = this._cyl(cup, 0.035, 0.029, 0.062,
        new THREE.MeshPhysicalMaterial({
          color: 0xf0a832, roughness: 0.15, transparent: true, opacity: 0.94,
          clearcoat: 0.6, envMapIntensity: 0.8,
        }), 0, 0.036, 0, 16);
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
    const G = POOL_GROW; // escala horizontal da mesa/bolas (v1.9.2)
    const g = new THREE.Group(); g.position.set(POOL.x, 0, POOL.z); this.scene.add(g);
    this.poolGroup = g;
    // v1.10.2 — mesa do standalone sinuca-capote-threejs (só visual;
    // feltro/faces/caçapas físicas e POOL_GROW=1,25 intactos):
    // madeira escura larga materialPBR(0x5a3a20,'couro',0,55) de lá,
    // feltro liso 0x14663a roughness 0,9 sem trama/marcações, corpo e
    // pernas quadradas simples nas proporções limpas de lá (o feltro
    // daqui tem a mesma largura do de lá: 1,425 × 1,42 m).
    this._poolWoodDarkMaps = poolWoodMaps(0x5a3a20);
    this._poolWoodLightMaps = poolWoodMaps(0xa8763e); // cosmético rústica
    const wood = new THREE.MeshStandardMaterial({
      ...this._poolWoodDarkMaps, color: 0xffffff, roughness: 1,
      metalness: 0, envMapIntensity: 0.35,
    });
    const woodDark = new THREE.MeshStandardMaterial({
      ...this._poolWoodDarkMaps, color: 0xffffff, roughness: 1,
      metalness: 0, envMapIntensity: 0.35,
    });
    this.poolWoodMat = wood; this.poolWoodDarkMat = woodDark;
    this.poolFeltMat = new THREE.MeshStandardMaterial({
      color: POOL_FELT_VERDE, roughness: 0.9, metalness: 0,
      envMapIntensity: 0.3,
    });
    // corpo simples (lá: feltro + 0,24 m, topo 0,03 abaixo do feltro)
    this._box(g, POOL.w + 0.30, 0.20, POOL.l + 0.30, wood, 0, POOL.topY - 0.13, 0).castShadow = true;
    // pernas quadradas (lá: 0,13 m, recuadas 0,12 m da borda do feltro)
    const legX = POOL.w / 2 - 0.10, legZ = POOL.l / 2 - 0.10;
    const legH = POOL.topY - 0.23;
    for (const [lx, lz] of [[-legX, -legZ], [legX, -legZ], [-legX, legZ], [legX, legZ]]) {
      const leg = this._box(g, 0.14, legH, 0.14, woodDark, lx, legH / 2, lz);
      leg.castShadow = true; leg.receiveShadow = true;
    }
    this._contact(g, 0, 0.012, 0, 1.15 * G, 1.65 * G, 0.6);
    const felt = this._box(g, POOL.w, 0.05, POOL.l, this.poolFeltMat, 0, POOL.topY - 0.025, 0);
    felt.receiveShadow = true;
    // tabelas (cushions) em segmentos com bocas abertas nas caçapas:
    // a face interna fica exatamente na borda do feltro = limite físico.
    // Borracha lisa 0x14632f/0,9 do standalone (feltroTrave de lá).
    const cushMat = new THREE.MeshStandardMaterial({
      color: POOL_CUSH_VERDE, roughness: 0.9, metalness: 0,
      envMapIntensity: 0.3,
    });
    this.poolCushMat = cushMat;
    const S = POOL_SCALE;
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
    }
    // Travessas de madeira escura larga atrás das borrachas, em
    // segmentos com vão nas caçapas (lá: vãos de 0,11 canto/0,10 meio;
    // base 0,07 de largura — aqui 0,11 pra borda larga aprovada, topo
    // 0,055 acima do feltro como lá, borda externa a 0,14 do feltro).
    const railY = POOL.topY + 0.0175;
    for (const sgn of [-1, 1]) {
      for (const seg of [-1, 1]) {
        const rail = this._box(g, 0.11, 0.075, POOL.l / 2 - 0.20, wood,
          sgn * (POOL.w / 2 + 0.085), railY, seg * POOL.l / 4);
        rail.castShadow = true; rail.receiveShadow = true;
      }
      const endRail = this._box(g, POOL.w - 0.20, 0.075, 0.11, wood,
        0, railY, sgn * (POOL.l / 2 + 0.085));
      endRail.castShadow = true; endRail.receiveShadow = true;
    }
    // caçapas sobre os centros físicos (cantos e meios do feltro):
    // boca preta rente ao feltro, SEM anel e sem rede (acabamento do
    // standalone; lá a boca é cilindro 0x0a0a0a/roughness 1). A captura
    // física não muda — só o visual dentro do vão das travessas.
    const pocketMat = this._mat(0x0a0a0a, 1);
    for (const [px, pz] of [
      [-POOL.w / 2, -POOL.l / 2], [POOL.w / 2, -POOL.l / 2],
      [-POOL.w / 2, 0], [POOL.w / 2, 0],
      [-POOL.w / 2, POOL.l / 2], [POOL.w / 2, POOL.l / 2],
    ]) {
      const throat = this._cyl(g, 0.070, 0.048, 0.16, pocketMat, px, POOL.topY - 0.078, pz, 24);
      throat.receiveShadow = false;
      const inner = this._cyl(g, 0.048, 0.048, 0.012, this._mat(0x030303, 1), px, POOL.topY - 0.15, pz, 20);
      inner.receiveShadow = false;
    }
    // luminária principal sobre a mesa (3 cúpulas de metal esmaltado)
    const shadeMat = new THREE.MeshPhysicalMaterial({
      color: 0x0f4a2e, roughness: 0.36, metalness: 0.2,
      clearcoat: 0.55, clearcoatRoughness: 0.42, envMapIntensity: 0.25,
      side: THREE.DoubleSide,
    });
    const shadeInMat = new THREE.MeshStandardMaterial({
      color: 0xfff2d8, roughness: 0.5, emissive: 0xffd9a0, emissiveIntensity: 0.4,
      side: THREE.BackSide,
    });
    const brassMat = this._mat(0xc9a15e, 0.28, { metalness: 0.88, envMapIntensity: 1.35 });
    this._cyl(g, 0.014, 0.014, 1.0, this._mat(0x222222, 0.6, { metalness: 0.6 }), 0, POOL.topY + 1.85, 0, 6);
    this._box(g, 0.05, 0.04, 1.5 * G, brassMat, 0, POOL.topY + 1.38, 0);
    for (const lz of [-0.68 * G, 0, 0.68 * G]) {
      this._cyl(g, 0.011, 0.011, 0.14, brassMat, 0, POOL.topY + 1.31, lz, 8);
      const shadeGeo = new THREE.CylinderGeometry(0.045, 0.16, 0.16, 26, 1, true);
      const shade = new THREE.Mesh(shadeGeo, shadeMat);
      shade.position.set(0, POOL.topY + 1.18, lz); g.add(shade);
      const shadeIn = new THREE.Mesh(shadeGeo, shadeInMat);
      shadeIn.position.copy(shade.position); shadeIn.scale.setScalar(0.98); g.add(shadeIn);
      const rimT = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.009, 8, 30), brassMat);
      rimT.rotation.x = Math.PI / 2;
      rimT.position.set(0, POOL.topY + 1.1, lz); g.add(rimT);
      const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffe2b0 });
      bulbMat.color.multiplyScalar(2.0);
      this._sph(g, 0.04, bulbMat, 0, POOL.topY + 1.12, lz, 16);
    }
    // (v1.10.2: sem diamantes/marcadores nas travessas — borda limpa
    // como a do standalone.)
    // taco (cue): ponta na origem local, eixo +z = direção da tacada
    this.cue = new THREE.Group();
    const cueMat = new THREE.MeshPhysicalMaterial({
      color: 0xd9b48f, roughness: 0.32, clearcoat: 0.9,
      clearcoatRoughness: 0.22, envMapIntensity: 1.0,
    });
    this.cueShaftMat = cueMat;
    const shaft = this._cyl(this.cue, 0.0105 * G, 0.016 * G, 1.03 * G, cueMat, 0, 0, -0.545 * G, 10);
    shaft.rotation.x = Math.PI / 2;
    this.cueButtMat = new THREE.MeshPhysicalMaterial({
      color: 0x4a2e5e, roughness: 0.38, clearcoat: 0.85,
      clearcoatRoughness: 0.25, envMapIntensity: 1.0,
    });
    // anéis decorativos do cabo
    for (const rz of [-1.08 * G, -1.44 * G]) {
      const ring = this._cyl(this.cue, 0.0195 * G, 0.0195 * G, 0.016 * G,
        this._mat(0xc9a15e, 0.28, { metalness: 0.85, envMapIntensity: 1.3 }), 0, 0, rz, 14);
      ring.rotation.x = Math.PI / 2;
    }
    const butt = this._cyl(this.cue, 0.017 * G, 0.021 * G, 0.4 * G, this.cueButtMat, 0, 0, -1.26 * G, 10);
    butt.rotation.x = Math.PI / 2;
    const ferrule = this._cyl(this.cue, 0.0105 * G, 0.0105 * G, 0.022 * G, this._mat(0xf2ead8, 0.4), 0, 0, -0.018 * G, 10);
    ferrule.rotation.x = Math.PI / 2;
    this.cueTipMat = this._mat(0x2a6ea8, 0.8);
    const tip = this._cyl(this.cue, 0.010 * G, 0.0105 * G, 0.008 * G, this.cueTipMat, 0, 0, -0.004 * G, 10);
    tip.rotation.x = Math.PI / 2;
    this.cue.visible = false;
    this.scene.add(this.cue);
    // MIRA 3D (v1.3.1): fitas com ESPESSURA REAL sobre o feltro — linha
    // WebGL tem 1px e some no celular (foi o defeito da v1.3.0). Cada
    // trecho tem cor própria + contorno escuro pra contrastar em qualquer
    // feltro: branca=amarelo, pós-colisão=laranja, alvo=ciano, rebote=magenta.
    this.aimRibbons = {
      cuePre: this._makeAimRibbon(0xffd21f, 0.021 * G, 160),
      cuePost: this._makeAimRibbon(0xff8c1a, 0.017 * G, 160),
      target: this._makeAimRibbon(0x19d7ff, 0.019 * G, 160),
      cueRebound: this._makeAimRibbon(0xff4fd8, 0.016 * G, 128),
      targetRebound: this._makeAimRibbon(0xff4fd8, 0.016 * G, 128),
    };
    // Bola fantasma: esfera do tamanho REAL da branca, translúcida, com
    // anel no feltro — inconfundível mesmo longe, na câmera de tacada.
    this.ghostGroup = new THREE.Group();
    const ghostMat = new THREE.MeshBasicMaterial({
      color: 0xffe14d, transparent: true, opacity: 0.45, depthWrite: false });
    ghostMat.color.multiplyScalar(1.3);
    const ghostSphere = new THREE.Mesh(new THREE.SphereGeometry(BALL_R, 24, 16), ghostMat);
    ghostSphere.renderOrder = 24;
    const ghostWire = new THREE.Mesh(new THREE.SphereGeometry(BALL_R * 1.01, 12, 8),
      new THREE.MeshBasicMaterial({ color: 0xfff6c8, transparent: true, opacity: 0.55, wireframe: true, depthWrite: false }));
    ghostWire.renderOrder = 25;
    this.ghostRing = new THREE.Mesh(new THREE.TorusGeometry(BALL_R * 1.22, 0.0042 * G, 8, 40),
      (() => { const m = new THREE.MeshBasicMaterial({ color: 0xffd21f, transparent: true, opacity: 0.95, depthWrite: false }); m.color.multiplyScalar(1.3); return m; })());
    this.ghostRing.rotation.x = Math.PI / 2;
    this.ghostRing.position.y = -BALL_R + 0.006;
    this.ghostRing.renderOrder = 23;
    this.ghostGroup.add(ghostSphere, ghostWire, this.ghostRing);
    this.ghostGroup.visible = false;
    this.scene.add(this.ghostGroup);
    // Marcador do ponto de contato (entre fantasma e alvo).
    this.contactMarker = new THREE.Mesh(new THREE.SphereGeometry(0.0095 * G, 14, 10),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, depthWrite: false }));
    this.contactMarker.renderOrder = 26;
    this.contactMarker.visible = false;
    this.scene.add(this.contactMarker);
    // Anel de destaque sob a primeira bola atingida.
    this.targetRing = new THREE.Mesh(new THREE.TorusGeometry(BALL_R * 1.45, 0.0048 * G, 8, 44),
      (() => { const m = new THREE.MeshBasicMaterial({ color: 0x19d7ff, transparent: true, opacity: 0.95, depthWrite: false }); m.color.multiplyScalar(1.3); return m; })());
    this.targetRing.rotation.x = Math.PI / 2;
    this.targetRing.renderOrder = 23;
    this.targetRing.visible = false;
    this.scene.add(this.targetRing);
    // Anel na origem (centro da branca) e no fim da linha (tabela/caçapa).
    const mkRing = (r, color) => {
      const ringMat = new THREE.MeshBasicMaterial({
        color, transparent: true, opacity: 0.9, depthWrite: false });
      ringMat.color.multiplyScalar(1.3);
      const m = new THREE.Mesh(new THREE.TorusGeometry(r, 0.0038 * G, 8, 36), ringMat);
      m.rotation.x = Math.PI / 2;
      m.renderOrder = 23;
      m.visible = false;
      this.scene.add(m);
      return m;
    };
    this.cueRing = mkRing(BALL_R * 1.3, 0xffd21f);
    this.endRing = mkRing(BALL_R * 0.85, 0xffd21f);
    // Ponta de seta da direção do alvo (cone achatado sobre o feltro).
    this.targetArrow = new THREE.Mesh(new THREE.ConeGeometry(0.021 * G, 0.055 * G, 16),
      (() => { const m = new THREE.MeshBasicMaterial({ color: 0x19d7ff, transparent: true, opacity: 0.95, depthWrite: false }); m.color.multiplyScalar(1.3); return m; })());
    this.targetArrow.scale.y = 1;
    this.targetArrow.renderOrder = 24;
    this.targetArrow.visible = false;
    this.scene.add(this.targetArrow);
    this._cueState = null;
    this._rollAxis = new THREE.Vector3();
  }
  // Borracha com perfil de cushion (nariz inclinado), extrudada no comprimento.
  // v1.10.2: perfil baixo e limpo do standalone (lá o nariz tem 0,03 m
  // de largura e topo a 0,0445 m do feltro; aqui topo a 0,05 m porque a
  // bola do Capotou é maior — Ø81 mm). A face interna segue exatamente
  // na borda do feltro = limite físico, sem mexer na física.
  _cushion(parent, len, mat, x, z, ry) {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(0, 0.045);       // face interna (limite físico)
    shape.lineTo(0.024, 0.062);   // nariz inclinado
    shape.lineTo(0.070, 0.062);   // topo (0,05 m acima do feltro)
    shape.lineTo(0.070, 0);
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
      const mat = new THREE.MeshBasicMaterial({
        color: col, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide,
      });
      if (order > 20) mat.color.multiplyScalar(1.3); // faixa principal em HDR
      const mesh = new THREE.Mesh(geo, mat);
      mesh.frustumCulled = false;
      mesh.renderOrder = order;
      mesh.visible = false;
      mesh.userData = { w, y };
      this.scene.add(mesh);
      return mesh;
    };
    const outline = mkMesh(width + 0.011 * POOL_GROW, 0x0d2010, 0.6, POOL.topY + 0.004, 20);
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
      if (entry.contact) {
        this.scene.remove(entry.contact);
        entry.contact.geometry.dispose();
        entry.contact.material.dispose();
      }
      entry.mesh.geometry.dispose();
      if (entry.mesh.material.map) entry.mesh.material.map.dispose();
      entry.mesh.material.dispose();
    }
    this.poolBalls.clear();
    for (const ball of balls || []) {
      // v1.10.2: acabamento das bolas do standalone — MeshStandard
      // roughness 0,18, sem clearcoat; o brilho vem do spot da
      // luminária + ambiente da cena. Numeração nítida 512px.
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(BALL_R, 36, 24),
        new THREE.MeshStandardMaterial({
          map: ballTexture(ball.id), roughness: 0.18, metalness: 0.0,
          envMapIntensity: this._envIntensity ?? 0.55,
        }));
      mesh.castShadow = true;
      mesh.position.copy(this._poolTo3D(ball.x, ball.y));
      mesh.visible = !ball.pocketed;
      this.scene.add(mesh);
      // sombra de contato suave que acompanha a bola (endurece o contato
      // mesmo com a sombra do spot macia; some na caçapa)
      const contact = this._contact(this.scene, mesh.position.x, POOL.topY + 0.002,
        mesh.position.z, BALL_R * 1.45, BALL_R * 1.45, 0.52);
      contact.visible = !ball.pocketed;
      this.poolBalls.set(ball.id, {
        mesh, contact, vx: ball.vx || 0, vy: ball.vy || 0,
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
        if (entry.contact) entry.contact.visible = false;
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
        if (entry.contact) {
          entry.contact.visible = true;
          entry.contact.position.x = entry.mesh.position.x;
          entry.contact.position.z = entry.mesh.position.z;
        }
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
  poolAim(cue, angle, prediction, power = 0.5, spin = null, assists = null, guide = null, opts = null) {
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
    // opts.cueGap: gesto de tacada (Ctrl/barra) manda na posição do taco
    this._placeCue(opts && opts.cueGap != null ? clamp(opts.cueGap, 0.001, 0.34) : this._cueAimGap);
    this.cue.visible = true;
  }
  _placeCue(gap) {
    this._cueGapNow = gap;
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
  // Controles de tacada v1.9.0: o gesto (Ctrl+mouse / barra lateral)
  // posiciona o taco em tempo real; a ponta nunca atravessa a branca
  // (gap mínimo 0,001 m = contato visual).
  poolCuePull(gap) {
    if (!this._cueState) return;
    this._cueTweenId = (this._cueTweenId || 0) + 1; // cancela reset em curso
    this._cueGapNow = clamp(gap, 0.001, 0.34);
    this._placeCue(this._cueGapNow);
    this.cue.visible = true;
  }
  // Cancelou o gesto: taco volta suave pra posição de preparação.
  poolCueReset() {
    if (!this._cueState) return;
    const id = this._cueTweenId = (this._cueTweenId || 0) + 1;
    const from = this._cueGapNow ?? this._cueAimGap ?? 0.05;
    const to = this._cueAimGap ?? 0.05;
    this._tween(0.28, (k) => {
      if (this._cueTweenId !== id) return;
      this._cueGapNow = from + (to - from) * k;
      this._placeCue(this._cueGapNow);
    }, easeOut);
  }
  // Animação da tacada: recuo proporcional à força, avanço até o contato
  // visual exato — onStrike dispara NO contato (a física começa aí).
  // opts.fromGap: taco já recuado pelo gesto (barra) — avança dali sem
  // recuar de novo; fromGap≈0 (Ctrl+mouse) = contato imediato.
  poolCueShoot(angle, power = 0.6, spin = null, onStrike = null, opts = null) {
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
    this._cueTweenId = (this._cueTweenId || 0) + 1;
    const startGap = 0.02 + clamp(power, 0, 1) * 0.05;
    const pull = 0.05 + clamp(power, 0, 1) * 0.19;
    let struck = false;
    const strike = () => { if (!struck) { struck = true; if (onStrike) onStrike(); } };
    const followThrough = () => { strike(); return this._tween(0.12, (k) => this._placeCue(0.001 + k * 0.05), easeOut); };
    const finish = () => this._tween(0.3, (k) => this._placeCue(0.05 + k * 0.22), easeOut)
      .then(() => { this.cue.visible = false; this._cueState = null; this._cueGapNow = null; });
    if (opts && opts.fromGap != null) {
      const fromGap = clamp(opts.fromGap, 0.001, 0.34);
      if (fromGap <= 0.004) // Ctrl+mouse: ponta já encostou — contato agora
        return Promise.resolve().then(followThrough).then(finish);
      // Barra lateral: taco avança do recuo até o contato visual.
      const dur = clamp(fromGap / (0.55 + clamp(power, 0, 1) * 2.4), 0.05, 0.3);
      return this._tween(dur, (k) => this._placeCue(fromGap * (1 - k) + 0.001 * k), (v) => v * v)
        .then(followThrough).then(finish);
    }
    return this._tween(0.3, (k) => this._placeCue(startGap + k * pull), easeOut)
      .then(() => this._tween(0.08, (k) => this._placeCue((startGap + pull) * (1 - k) + 0.001 * k), (v) => v * v))
      .then(followThrough)
      .then(finish);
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
    if (this.composer) {
      for (const pass of this.composer.passes) pass.dispose?.();
      this.composer.renderTarget1.dispose();
      this.composer.renderTarget2.dispose();
    }
    if (this._envRT) this._envRT.dispose();
    this.renderer.dispose();
  }
}
