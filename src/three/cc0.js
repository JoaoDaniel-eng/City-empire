// Salão de sinuca/boteco com modelos originais do pacote CC0
// "Bowling Alley and Pool Hall" (3dassets.dev, CC0 1.0, sem atribuição).
// Os GLB vão embutidos em base64 (assets-cc0-data.js, gerado por
// testes/gerar-assets-cc0.mjs) e são parseados sob demanda com o
// GLTFLoader puro (sem decoders: só KHR_mesh_quantization).
//
// A mesa do pacote (9 pés, leito 2,54×1,27 m) entra como mesa
// DECORATIVA do salão: escalar pra mesa física jogável (feltro
// 1,425×2,85 m desde a v1.9.2, topo a 0,84 m) deformaria altura/feltro e desalinharia
// borrachas/caçapas — a mesa jogável detalhada atual fica intacta,
// assim como física, mira, câmera e bolas jogáveis.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// Recolor por nome de material do pacote -> paleta do boteco.
// Sem texturas no pacote: cor é só material, então recolorir é barato.
const RECOLOR = {
  cloth: { color: 0x17603a, roughness: 0.98 },
  timber: { color: 0x8a5a34, roughness: 0.55 },
  dark: { color: 0x2b2118, roughness: 0.6 },
  cream: { color: 0xf2e3c6, roughness: 0.5 },
  metal: { color: 0xb8bcc2, roughness: 0.3, metalness: 0.85 },
  carpet: { color: 0x3d2230, roughness: 1 },
  accent: { color: 0x8b3a2a, roughness: 0.8 },
};

// [peça, x, y, z, rotY, escala, detalhe?]
// Sala: 16,4×12,9 m; balcão atrás (z=-5,35), cartas no centro (0,1),
// 21 em (-4,6; 3,05), sinuca jogável em (4,9; 0,15).
const PLACEMENTS = [
  // mesa decorativa 9 pés do pacote (esquerda, atrás)
  ['pool-table', -5.55, 0, -3.1, Math.PI / 2, 1],
  ['pool-balls-racked', -5.55, 0.8, -3.1, Math.PI / 2, 0.9, 'media'],
  ['triangle-rack', -4.55, 0.8, -3.35, 0.4, 1, 'media'],
  ['pool-cue', -5.5, 0.83, -2.72, Math.PI / 2 - 0.12, 1, 'media'],
  ['chalk-cube', -4.35, 0.81, -2.9, 0.3, 1.6, 'media'],
  // canto da sinuca jogável (parede direita)
  ['cue-rack-wall', 7.82, 0, -2.3, -Math.PI / 2, 1],
  ['scoreboard-slate', 7.9, 1.95, 1.9, -Math.PI / 2, 1],
  ['bench-seating-run', 7.55, 0, 3.6, -Math.PI / 2, 1],
  // dardos na parede do fundo (bull a 1,73 m, oche a 2,37 m)
  ['dartboard-cabinet-open', 7.9, 1.73, -4.3, -Math.PI / 2, 1],
  ['oche-line', 5.53, 0.012, -4.3, Math.PI / 2, 1, 'media'],
  // neon do pacote na parede do fundo, sobre o canto da sinuca
  ['neon-wall-sign', 1.9, 2.9, -5.94, 0, 0.9],
  // painéis de parede no fundo direito
  ['wall-panel-module', 7.35, 0, -6.0, 0, 1, 'media'],
  // carpete sob a sinuca jogável e sob a mesa decorativa
  ['carpet-floor-module', 3.9, 0.012, -0.85, 0, 1, 'media'],
  ['carpet-floor-module', 5.9, 0.012, -0.85, 0, 1, 'media'],
  ['carpet-floor-module', 3.9, 0.012, 1.15, 0, 1, 'media'],
  ['carpet-floor-module', 5.9, 0.012, 1.15, 0, 1, 'media'],
  ['carpet-floor-module', -6.55, 0.012, -3.1, 0, 1, 'media'],
  ['carpet-floor-module', -4.55, 0.012, -3.1, 0, 1, 'media'],
  // parede esquerda: jukebox + fliperama + vending
  ['jukebox', -7.45, 0, -0.6, Math.PI / 2, 1],
  ['arcade-cabinet', -7.55, 0, 0.75, Math.PI / 2, 1],
  ['vending-machine', -7.45, 0, 2.35, Math.PI / 2, 1],
  // mesa alta + banquetas (frente direita) e balcão extra (frente esquerda)
  ['high-table', 6.7, 0, 4.9, 0, 1],
  ['bar-stool', 6.05, 0, 4.35, 0.6, 1],
  ['bar-stool', 7.3, 0, 5.45, -2.2, 1],
  ['bar-counter-section', -6.6, 0, 5.15, Math.PI / 2, 1],
  ['bar-stool', -5.75, 0, 4.55, -1.2, 1],
  ['bar-stool', -5.75, 0, 5.75, -1.8, 1],
  // barras de luz de teto sobre as duas mesas de sinuca
  ['ceiling-light-bar', 4.9, 3.35, 0.15, Math.PI / 2, 0.8, 'media'],
  ['ceiling-light-bar', -5.55, 3.35, -3.1, 0, 0.8, 'media'],
];

function base64ToBuffer(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

// Carrega e monta o salão CC0 dentro de `parent`. Retorna o grupo.
// Materiais compartilhados por nome (recoloridos uma vez) e merge
// estático por material via world._mergeStatic pra segurar draw calls.
export async function loadCc0Hall(world, parent) {
  const { CC0_GLB_BASE64 } = await import('./assets-cc0-data.js');
  const loader = new GLTFLoader();
  const templates = new Map();
  const matCache = new Map();
  const materialFor = (src) => {
    const key = src.name || src.uuid;
    if (!matCache.has(key)) {
      const m = src.clone();
      const re = RECOLOR[src.name];
      if (re) {
        if (re.color != null) m.color.setHex(re.color);
        if (re.roughness != null) m.roughness = re.roughness;
        if (re.metalness != null) m.metalness = re.metalness;
      }
      // neon/emissivos do pacote brilham no pipeline HDR/bloom
      if (m.emissive && m.emissiveIntensity > 0) m.emissiveIntensity = Math.max(m.emissiveIntensity, 1.6);
      m.envMapIntensity = 0.65;
      m.userData.shared = true;
      matCache.set(key, m);
    }
    return matCache.get(key);
  };
  for (const [name] of PLACEMENTS) {
    if (templates.has(name)) continue;
    const gltf = await loader.parseAsync(base64ToBuffer(CC0_GLB_BASE64[name]), '');
    gltf.scene.traverse((o) => {
      if (o.isMesh) {
        // KHR_mesh_quantization: posição/normal vêm int16 normalizados;
        // desquantiza pra float antes do merge (senão o applyMatrix4 do
        // merge escreve de volta em int16 e esmaga tudo num cubo de 2 m).
        for (const key of Object.keys(o.geometry.attributes)) {
          const attr = o.geometry.attributes[key];
          if (!attr.normalized) continue;
          const arr = new Float32Array(attr.count * attr.itemSize);
          for (let i = 0; i < attr.count; i++) {
            arr[i * attr.itemSize] = attr.getX(i);
            if (attr.itemSize > 1) arr[i * attr.itemSize + 1] = attr.getY(i);
            if (attr.itemSize > 2) arr[i * attr.itemSize + 2] = attr.getZ(i);
            if (attr.itemSize > 3) arr[i * attr.itemSize + 3] = attr.getW(i);
          }
          o.geometry.setAttribute(key,
            new THREE.BufferAttribute(arr, attr.itemSize));
        }
        o.material = Array.isArray(o.material) ? o.material.map(materialFor) : materialFor(o.material);
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    templates.set(name, gltf.scene);
  }
  const hall = new THREE.Group();
  hall.name = 'salao-cc0';
  const detail = new THREE.Group();
  detail.name = 'salao-cc0-detalhe';
  hall.add(detail);
  for (const [name, x, y, z, ry, scale, lod] of PLACEMENTS) {
    const obj = templates.get(name).clone(true);
    obj.position.set(x, y, z);
    obj.rotation.y = ry;
    obj.scale.setScalar(scale);
    (lod === 'media' ? detail : hall).add(obj);
  }
  parent.add(hall);
  // funde estático por material (detalhe separado p/ LOD da Baixa)
  world._mergeStatic(hall, new Set([detail]));
  world._mergeStatic(detail);
  return { hall, detail };
}
