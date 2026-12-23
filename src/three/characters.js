// Personagens v1.5.0 do Capotou! — elenco próprio, estilizado detalhado,
// 100% procedural (sem modelo/textura externa e sem copiar personagem de
// outro jogo). A referência de nível é uma tela de criação de personagem:
// rosto esculpido, olhos com íris/pálpebras, cabelo/barba em camadas,
// figurino em camadas e mãos articuladas, escalando por qualidade.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  skinMaps, hairStrandTexture, clothingMaps, irisTexture, fabricMaps,
} from './textures.js';
import { resolveModel } from './archetypes.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, k) => a + (b - a) * k;
const gauss = (x, y, sx, sy) => Math.exp(-((x * x) / (2 * sx * sx) + (y * y) / (2 * sy * sy)));
function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
function seedOf(member) {
  return [...String(member.id || member.name)].reduce((a, ch) => a + ch.charCodeAt(0) * 131, 17);
}
function mesh(parent, geo, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}
function ellipsoid(parent, mat, x, y, z, sx, sy, sz, seg = 20) {
  const m = mesh(parent, new THREE.SphereGeometry(1, Math.min(seg, 14), Math.max(8, Math.min(seg, 14) - 4)), mat, x, y, z);
  m.scale.set(sx, sy, sz);
  return m;
}
function capsule(parent, mat, radius, length, x, y, z, seg = 14) {
  return mesh(parent, new THREE.CapsuleGeometry(radius, length, 3, Math.min(seg, 10)), mat, x, y, z);
}
function box(parent, mat, w, h, d, x, y, z, ry = 0) {
  const m = mesh(parent, new THREE.BoxGeometry(w, h, d), mat, x, y, z);
  m.rotation.y = ry;
  return m;
}
function cyl(parent, mat, rt, rb, h, x, y, z, seg = 16) {
  return mesh(parent, new THREE.CylinderGeometry(rt, rb, h, seg), mat, x, y, z);
}
function torus(parent, mat, radius, tube, x, y, z, arc = Math.PI * 2, seg = 28) {
  return mesh(parent, new THREE.TorusGeometry(radius, tube, 7, Math.min(seg, 24), arc), mat, x, y, z);
}
// Superfície de revolução com perfil próprio (tronco, quadril, saia, manga).
function lathe(parent, mat, profile, x, y, z, scaleX = 1, scaleZ = 1, seg = 28) {
  const pts = profile.map(([r, py]) => new THREE.Vector2(Math.max(0.001, r), py));
  const m = mesh(parent, new THREE.LatheGeometry(pts, seg), mat, x, y, z);
  m.scale.set(scaleX, 1, scaleZ);
  return m;
}
// Painel curvo (avental, colete, jaqueta, xale) seguindo o volume do tronco.
function curvedPanel(parent, mat, width, height, radius, x, y, z, bulge = 0.035) {
  const geo = new THREE.PlaneGeometry(width, height, 12, 8);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i), py = pos.getY(i);
    const k = px / (width / 2);
    pos.setZ(i, Math.sqrt(Math.max(0, radius * radius - px * px)) - radius
      + bulge * (1 - k * k) * (0.55 + 0.45 * Math.cos(py / height * Math.PI)));
  }
  geo.computeVertexNormals();
  const m = mesh(parent, geo, mat, x, y, z);
  m.material = mat;
  return m;
}
// Card de cabelo curvado; dezenas deles fundem num único draw call.
function hairCardGeometry(w, h, bend = 0.035) {
  const geo = new THREE.PlaneGeometry(w, h, 1, 5);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const k = (y + h / 2) / h; // 0 ponta, 1 raiz
    pos.setZ(i, bend * Math.sin((1 - k) * Math.PI * 0.72));
    pos.setX(i, pos.getX(i) * (0.55 + 0.45 * k));
  }
  geo.computeVertexNormals();
  return geo;
}
function mergedCards(parent, mat, cards, lod = 'media') {
  if (!cards.length) return null;
  const geos = cards.map(({ p, r, s }) => {
    const g = hairCardGeometry(s[0], s[1], s[2] ?? 0.035);
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...p),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)),
      new THREE.Vector3(1, 1, 1),
    );
    g.applyMatrix4(m);
    return g;
  });
  const merged = mergeGeometries(geos, false);
  geos.forEach((g) => g.dispose());
  const m = mesh(parent, merged, mat);
  m.castShadow = false;
  m.userData.characterLod = lod;
  return m;
}

// Cabeça esculpida por deformação paramétrica: crânio, testa, têmporas,
// maçãs, mandíbula e queixo variam por personagem. Não é uma esfera com
// rosto pintado — olhos, nariz, lábios e sobrancelhas são geometria.
function sculptHeadGeometry(look) {
  const [faceW, faceH, jawW] = look.face || [1, 1, 1];
  const age = look.age ?? 0.4;
  const geo = new THREE.SphereGeometry(1, 32, 24);
  const pos = geo.attributes.position;
  const widthAt = (y) => {
    // y normalizado: 1 topo, 0 olhos, -1 queixo
    let w = 0.90;
    w += 0.10 * gauss(y - 0.48, 0, 0.34, 1);       // crânio/testa
    w -= 0.055 * gauss(y - 0.18, 0, 0.16, 1);      // têmporas
    w += 0.10 * gauss(y + 0.12, 0, 0.20, 1);       // maçãs
    w -= (0.19 / jawW) * gauss(y + 0.62, 0, 0.30, 1); // mandíbula
    w -= 0.15 * gauss(y + 0.94, 0, 0.18, 1);       // queixo
    return w;
  };
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const front = Math.max(0, z);
    const side = Math.abs(x);
    x *= 0.204 * faceW * widthAt(y);
    // testa levemente inclinada, occipital cheio atrás
    z *= z >= 0 ? 0.198 : 0.216;
    z -= 0.018 * gauss(y - 0.62, 0, 0.28, 1) * front;
    // arco superciliar e glabela
    z += 0.012 * gauss(side - 0.38, y - 0.20, 0.24, 0.13) * front;
    z += 0.007 * gauss(x, y - 0.16, 0.10, 0.14) * front;
    // órbitas discretas (o globo ocular assenta sem flutuar)
    z -= 0.010 * gauss(side - 0.38, y - 0.02, 0.20, 0.16) * front;
    // maçãs e sulco nasolabial (mais marcado com idade)
    z += 0.010 * gauss(side - 0.58, y + 0.20, 0.22, 0.20) * front;
    z -= (0.003 + age * 0.005) * gauss(side - 0.34, y + 0.48, 0.10, 0.20) * front;
    // queixo projetado e pescoço encaixado
    z += 0.018 * jawW * gauss(x, y + 0.88, 0.28, 0.18) * front;
    y *= 0.248 * faceH;
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

export function buildCharacter(world, memberIn, { standing = false } = {}) {
  // v1.10.0: elenco antigo substituído pelos 5 modelos novos
  // (bartender/regular/businessman/old_woman/punk — ver archetypes.js).
  // Papéis/ids/nomes do jogo ficam (saves e modos intactos); o visual,
  // figurino e proporções vêm do modelo, com variação por papel.
  const model = resolveModel(memberIn);
  const C = model.colors;
  const member = {
    ...memberIn,
    skin: model.skin,
    shirt: C.shirt || C.suit || C.cardigan || C.jacket,
    pants: C.pants,
    hair: { style: model.hairStyle, color: model.hair },
    beard: !!model.beard,
    glasses: !!model.glasses,
    scale: (memberIn.scale || 1) * (model.memberScale || 1) * (model.height / 1.76),
  };
  const look = {
    ...(memberIn.look || {}),
    age: model.ageK, build: model.build, face: model.face, eye: model.eye,
    brow: model.brow, nose: model.nose, lips: model.lips,
    outfit: model.outfit, accent: C.accent, pattern: model.id,
    accessory: model.id === 'businessman' ? 'relogio' : null,
    belly: model.belly, hunch: model.hunch || 0,
  };
  member.look = look;
  const age = look.age ?? 0.4;
  const [buildW, buildD, buildH] = look.build || [1, 1, 1];
  const rand = seeded(seedOf(member));
  const detailGroups = [];
  const lodMeshes = [];
  const detail = (parent, lod = 'alta') => {
    if (lod === 'media') return parent;
    const g = new THREE.Group();
    g.userData.characterDetailGroup = lod;
    parent.add(g);
    detailGroups.push(g);
    return g;
  };

  const skinColor = new THREE.Color(member.skin);
  const shirtColor = new THREE.Color(member.shirt);
  const pantsColor = new THREE.Color(member.pants);
  const hairColor = new THREE.Color(member.hair.color);
  const accentColor = new THREE.Color(look.accent || '#f4c542');
  const skin = new THREE.MeshPhysicalMaterial({
    ...skinMaps(member), color: skinColor, roughness: 0.7,
    sheen: 0.55, sheenRoughness: 0.62,
    sheenColor: skinColor.clone().lerp(new THREE.Color(0xff9a7a), 0.45),
    clearcoat: 0.02, clearcoatRoughness: 0.6,
    specularIntensity: 0.62, envMapIntensity: 0.55, normalScale: new THREE.Vector2(0.35, 0.35),
  });
  const skinShadow = new THREE.MeshPhysicalMaterial({
    ...skinMaps(member), color: skinColor.clone().multiplyScalar(0.82),
    roughness: 0.66, sheen: 0.4, sheenRoughness: 0.7, envMapIntensity: 0.42, normalScale: new THREE.Vector2(0.3, 0.3),
  });
  const lipMat = new THREE.MeshPhysicalMaterial({
    color: skinColor.clone().lerp(new THREE.Color(0x7e2a24), 0.72),
    roughness: 0.42, clearcoat: 0.28, clearcoatRoughness: 0.35,
    sheen: 0.35, envMapIntensity: 0.65,
  });
  const shirt = new THREE.MeshPhysicalMaterial({
    ...clothingMaps(member), color: shirtColor, roughness: 0.92,
    sheen: 0.55, sheenRoughness: 0.68,
    sheenColor: shirtColor.clone().lerp(new THREE.Color(0xffffff), 0.25),
    envMapIntensity: 0.38,
  });
  const shirtDark = new THREE.MeshPhysicalMaterial({
    ...fabricMaps(), color: shirtColor.clone().multiplyScalar(0.68),
    roughness: 0.94, sheen: 0.45, sheenRoughness: 0.72, envMapIntensity: 0.32,
  });
  const pants = new THREE.MeshPhysicalMaterial({
    ...fabricMaps(), color: pantsColor, roughness: 0.96,
    sheen: 0.35, sheenRoughness: 0.78, envMapIntensity: 0.3,
  });
  const accent = new THREE.MeshPhysicalMaterial({
    ...fabricMaps(), color: accentColor, roughness: 0.88,
    sheen: 0.5, sheenRoughness: 0.66, envMapIntensity: 0.42,
  });
  const hairMat = new THREE.MeshPhysicalMaterial({
    color: hairColor.clone().multiplyScalar(0.62), roughness: 0.84, sheen: 0.55, sheenRoughness: 0.55,
    sheenColor: hairColor.clone().lerp(new THREE.Color(0xffffff), 0.12),
    envMapIntensity: 0.4, side: THREE.DoubleSide,
  });
  if ('anisotropy' in hairMat) hairMat.anisotropy = 0.65;
  const hairCardMat = new THREE.MeshPhysicalMaterial({
    map: hairStrandTexture(), color: hairColor.clone().multiplyScalar(0.68),
    alphaTest: 0.16, side: THREE.DoubleSide, roughness: 0.62,
    sheen: 0.5, sheenRoughness: 0.58,
    sheenColor: hairColor.clone().lerp(new THREE.Color(0xffffff), 0.15),
    envMapIntensity: 0.4,
  });
  const gold = world._mat(0xc9a15e, 0.28, { metalness: 0.88, envMapIntensity: 1.25 });
  const darkMetal = world._mat(0x2b2b33, 0.34, { metalness: 0.55, envMapIntensity: 0.95 });
  const shoeMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(C.shoes || '#2b2118'),
    roughness: 0.48, clearcoat: 0.45, clearcoatRoughness: 0.32, envMapIntensity: 0.7,
  });
  const soleMat = world._mat(0xe8e0cc, 0.82);

  const group = new THREE.Group();
  const baseUpperY = standing ? 0.92 : 0.5;

  // ---------- pernas, joelhos, tornozelos e sapatos ----------
  const buildShoe = (parent, x, y, z) => {
    const shoe = new THREE.Group();
    shoe.position.set(x, y, z);
    parent.add(shoe);
    const sole = ellipsoid(shoe, soleMat, 0, 0.018, 0.035, 0.072, 0.025, 0.155, 18);
    sole.castShadow = true;
    ellipsoid(shoe, shoeMat, 0, 0.062, 0.018, 0.068, 0.052, 0.14, 20);
    ellipsoid(shoe, shoeMat, 0, 0.052, 0.145, 0.062, 0.042, 0.07, 18); // biqueira
    box(shoe, shoeMat, 0.105, 0.075, 0.055, 0, 0.055, -0.105);          // calcanhar
    const tongue = box(shoe, accent, 0.07, 0.018, 0.1, 0, 0.105, 0.025);
    tongue.rotation.x = -0.28;
    const laces = detail(shoe, 'media');
    for (let i = 0; i < 4; i++) {
      const lace = cyl(laces, soleMat, 0.006, 0.006, 0.085, 0, 0.102 + i * 0.004, -0.018 + i * 0.032, 7);
      lace.rotation.z = Math.PI / 2;
      lace.rotation.y = i % 2 ? 0.22 : -0.22;
    }
    return shoe;
  };
  const legRadius = 0.096 * Math.sqrt(buildW);
  if (standing) {
    for (const sd of [-1, 1]) {
      const hipX = sd * 0.145 * buildW;
      const thigh = capsule(group, pants, legRadius * 1.08, 0.34, hipX, 0.68, 0, 16);
      thigh.scale.z = 0.9;
      ellipsoid(group, pants, hipX, 0.47, 0.008, legRadius * 0.85, 0.075, 0.078, 14); // joelho
      const shin = capsule(group, pants, legRadius * 0.82, 0.3, hipX, 0.27, -0.008, 16);
      shin.scale.z = 0.88;
      ellipsoid(group, pants, hipX, 0.34, -0.04, legRadius * 0.72, 0.12, 0.068, 14); // panturrilha
      const cuff = torus(group, shirtDark, legRadius * 0.88, 0.018, hipX, 0.105, -0.005, Math.PI * 2, 20);
      cuff.rotation.x = Math.PI / 2; cuff.scale.set(1, 0.88, 1);
      cyl(group, skin, 0.045, 0.052, 0.09, hipX, 0.085, 0, 12);
      buildShoe(group, hipX, 0, 0.035);
    }
  } else {
    for (const sd of [-1, 1]) {
      const hipX = sd * 0.165 * buildW;
      const thigh = capsule(group, pants, legRadius * 1.14, 0.3, hipX, 0.475, 0.22, 16);
      thigh.rotation.x = Math.PI / 2 - 0.1;
      thigh.scale.x = 0.94;
      ellipsoid(group, pants, hipX, 0.455, 0.43, legRadius * 0.95, 0.09, 0.095, 16);
      const shin = capsule(group, pants, legRadius * 0.84, 0.27, hipX + sd * 0.008, 0.255, 0.445, 16);
      shin.scale.z = 0.9;
      ellipsoid(group, pants, hipX, 0.31, 0.405, legRadius * 0.76, 0.125, 0.07, 16);
      const cuff = torus(group, shirtDark, legRadius * 0.9, 0.017, hipX, 0.105, 0.445, Math.PI * 2, 20);
      cuff.rotation.x = Math.PI / 2;
      buildShoe(group, hipX, 0, 0.5);
    }
  }

  // Quadril com volume; vestido ganha saia em camadas sobre as pernas.
  lathe(group, pants, [
    [0.16, -0.1], [0.255, -0.055], [0.285, 0.025], [0.255, 0.1], [0.19, 0.145],
  ], 0, baseUpperY, 0, buildW * 1.04, buildD * 0.86, 36);
  if (look.outfit === 'old_woman') {
    const skirtMat = shirt.clone();
    skirtMat.side = THREE.DoubleSide;
    lathe(group, skirtMat, [
      [0.47, -0.42], [0.45, -0.34], [0.39, -0.16], [0.31, 0.02], [0.24, 0.12],
    ], 0, baseUpperY + 0.02, standing ? 0 : 0.1, buildW, buildD * 0.9, 36);
    const hem = torus(group, accent, 0.465, 0.018, 0, baseUpperY - 0.4, standing ? 0 : 0.1, Math.PI * 2, 40);
    hem.rotation.x = Math.PI / 2;
    hem.scale.set(buildW, buildD * 0.9, 1);
  }

  // ---------- tronco esculpido + figurino em camadas ----------
  const upper = new THREE.Group();
  upper.position.y = baseUpperY;
  upper.scale.y = buildH || 1;
  group.add(upper);
  const torsoProfile = [[0.19, -0.09], [0.27, -0.035], [0.295, 0.08], [0.285, 0.2],
      [0.305, 0.34], [0.315, 0.47], [0.275, 0.59], [0.19, 0.68], [0.1, 0.72]];
  lathe(upper, shirt, torsoProfile, 0, 0, 0, buildW * 0.98, buildD * 0.82, 40);
  // peitoral, barriga e ombros quebram a silhueta de cápsula
  ellipsoid(upper, shirt, -0.12 * buildW, 0.47, 0.1 * buildD, 0.125 * buildW, 0.115, 0.085 * buildD, 18);
  ellipsoid(upper, shirt, 0.12 * buildW, 0.47, 0.1 * buildD, 0.125 * buildW, 0.115, 0.085 * buildD, 18);
  ellipsoid(upper, shirt, 0, 0.15, (0.06 + (look.belly || 0) * 0.11) * buildD,
    0.22 * buildW, 0.18 + (look.belly || 0) * 0.05, (0.13 + (look.belly || 0) * 0.13) * buildD, 18);
  ellipsoid(upper, shirt, -0.27 * buildW, 0.56, 0, 0.115 * buildW, 0.1, 0.115 * buildD, 18);
  ellipsoid(upper, shirt, 0.27 * buildW, 0.56, 0, 0.115 * buildW, 0.1, 0.115 * buildD, 18);
  // cinto, fivela e passantes
  const belt = torus(upper, world._mat(0x3a2a1a, 0.58, { envMapIntensity: 0.55 }),
    0.282, 0.032, 0, 0.045, 0, Math.PI * 2, 36);
  belt.rotation.x = Math.PI / 2;
  belt.scale.set(buildW * 1.04, buildD * 0.84, 1);
  box(upper, gold, 0.095, 0.062, 0.022, 0, 0.045, 0.245 * buildD);
  const beltDetail = detail(upper, 'media');
  for (const bx of [-0.19, -0.1, 0.1, 0.19]) {
    box(beltDetail, shirtDark, 0.025, 0.075, 0.018, bx * buildW, 0.045, 0.225 * buildD);
  }
  // gola, carcela, botões e bolsos (base comum; figurino adiciona camadas)
  const collar = torus(upper, shirtDark, 0.12, 0.026, 0, 0.638, 0.012, Math.PI * 2, 28);
  collar.rotation.x = Math.PI / 2 - 0.22;
  collar.scale.set(1, 0.82, 1);
  const shirtFront = ['businessman', 'old_woman'].includes(look.outfit);
  if (shirtFront) {
    const placket = box(upper, shirtDark, 0.045, 0.48, 0.018, 0, 0.39, 0.252 * buildD);
    placket.rotation.x = 0.045;
  }
  const buttons = detail(upper, 'media');
  for (let i = 0; i < (shirtFront ? 5 : 0); i++) {
    const b = ellipsoid(buttons, world._mat(0xf2e3c6, 0.38, { envMapIntensity: 0.7 }),
      0, 0.58 - i * 0.105, (0.288 - i * 0.006) * buildD, 0.016, 0.016, 0.009, 10);
    b.castShadow = false;
  }
  const stitchMat = new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.9 });
  const addPocket = (parent, x, y, z, w = 0.11, h = 0.12, mat = shirtDark) => {
    const p = box(parent, mat, w, h, 0.018, x, y, z);
    p.rotation.x = 0.04;
    const flap = box(parent, mat, w * 1.04, 0.032, 0.022, x, y + h / 2, z + 0.004);
    flap.rotation.x = 0.04;
    const d = detail(parent, 'alta');
    for (let i = 0; i < 5; i++) {
      box(d, stitchMat, 0.012, 0.004, 0.004, x - w / 2 + 0.014 + i * (w - 0.028) / 4, y + h / 2 - 0.018, z + 0.014);
    }
    return p;
  };

  // Figurinos dos 5 modelos (v1.10.0), em camadas sobre o tronco.
  const matOf = (hex, rough = 0.9, extra = {}) => new THREE.MeshPhysicalMaterial({
    ...fabricMaps(), color: new THREE.Color(hex), roughness: rough,
    sheen: 0.5, sheenRoughness: 0.65, side: THREE.DoubleSide, envMapIntensity: 0.42, ...extra,
  });
  if (look.outfit === 'bartender') {
    // colete preto sobre camisa clara + avental de couro gasto
    const vest = matOf(C.vest, 0.85);
    curvedPanel(upper, vest, 0.2 * buildW, 0.52, 0.3, -0.14 * buildW, 0.34, 0.255 * buildD, 0.02);
    curvedPanel(upper, vest, 0.2 * buildW, 0.52, 0.3, 0.14 * buildW, 0.34, 0.255 * buildD, 0.02);
    const apron = matOf(C.apron, 0.72, { clearcoat: 0.18, clearcoatRoughness: 0.5 });
    curvedPanel(upper, apron, 0.42 * buildW, 0.58, 0.3, 0, 0.2, 0.278 * buildD, 0.022);
    curvedPanel(upper, apron, 0.26 * buildW, 0.2, 0.3, 0, 0.55, 0.268 * buildD, 0.014);
    const strap = torus(upper, apron, 0.155, 0.016, 0, 0.665, 0.035, Math.PI, 24);
    strap.rotation.z = Math.PI; strap.rotation.x = 0.18;
    addPocket(upper, 0.09 * buildW, 0.08, 0.322 * buildD, 0.15, 0.12, apron);
    const towel = box(upper, accent, 0.1, 0.26, 0.014, -0.24 * buildW, 0.12, 0.21 * buildD);
    towel.rotation.z = 0.08; towel.rotation.x = 0.08;
    for (let i = 0; i < 3; i++) // botões do colete
      ellipsoid(upper, gold, (i % 2 ? 0.055 : -0.055) * buildW, 0.52 - i * 0.09, 0.29 * buildD, 0.014, 0.014, 0.008, 10);
  } else if (look.outfit === 'regular') {
    // xadrez vermelho aberto sobre camiseta branca; barriga empurra os painéis
    const tee = matOf(C.tee, 0.95);
    curvedPanel(upper, tee, 0.3 * buildW, 0.56, 0.32, 0, 0.3, (0.27 + look.belly * 0.06) * buildD, 0.03);
    const plaid = matOf(C.shirt, 0.94);
    curvedPanel(upper, plaid, 0.24 * buildW, 0.6, 0.32, -0.19 * buildW, 0.3, 0.27 * buildD, 0.025);
    curvedPanel(upper, plaid, 0.24 * buildW, 0.6, 0.32, 0.19 * buildW, 0.3, 0.27 * buildD, 0.025);
    // listras do xadrez
    const stripes = detail(upper, 'media');
    for (const sd of [-1, 1]) for (let i = 0; i < 3; i++) {
      const st = box(stripes, matOf('#5e1a12', 0.95), 0.02, 0.56, 0.01,
        sd * (0.11 + i * 0.08) * buildW, 0.3, 0.315 * buildD);
      st.rotation.y = sd * 0.35;
      const sh = box(stripes, matOf('#e8dcc2', 0.95), 0.2 * buildW, 0.018, 0.01,
        sd * 0.19 * buildW, 0.12 + i * 0.18, 0.318 * buildD);
      sh.rotation.y = sd * 0.3;
    }
    addPocket(upper, -0.2 * buildW, 0.44, 0.315 * buildD, 0.11, 0.11, plaid);
  } else if (look.outfit === 'businessman') {
    // terno cinza-escuro, camisa branca, colarinho aberto, sem gravata
    const suit = matOf(C.suit, 0.88);
    curvedPanel(upper, suit, 0.24 * buildW, 0.62, 0.31, -0.15 * buildW, 0.3, 0.26 * buildD, 0.02);
    curvedPanel(upper, suit, 0.24 * buildW, 0.62, 0.31, 0.15 * buildW, 0.3, 0.26 * buildD, 0.02);
    const white = matOf(C.shirt, 0.92);
    curvedPanel(upper, white, 0.17 * buildW, 0.5, 0.31, 0, 0.38, 0.27 * buildD, 0.018);
    for (const sd of [-1, 1]) { // lapelas
      const lap = box(upper, suit, 0.09, 0.3, 0.018, sd * 0.1 * buildW, 0.5, 0.285 * buildD);
      lap.rotation.z = sd * 0.38; lap.rotation.x = 0.05;
      const col = box(upper, white, 0.07, 0.12, 0.014, sd * 0.065 * buildW, 0.62, 0.26 * buildD);
      col.rotation.z = sd * 0.5;
    }
    addPocket(upper, -0.18 * buildW, 0.16, 0.3 * buildD, 0.12, 0.05, suit);
    addPocket(upper, 0.18 * buildW, 0.16, 0.3 * buildD, 0.12, 0.05, suit);
    box(upper, white, 0.05, 0.035, 0.012, -0.19 * buildW, 0.48, 0.295 * buildD); // lenço
    ellipsoid(upper, darkMetal, 0, 0.24, 0.295 * buildD, 0.016, 0.016, 0.009, 10);
  } else if (look.outfit === 'old_woman') {
    // cardigã de tricô bege aberto sobre vestido floral (saia já no quadril)
    const dress = matOf(C.dress, 0.95);
    curvedPanel(upper, dress, 0.3 * buildW, 0.54, 0.31, 0, 0.32, 0.265 * buildD, 0.022);
    const flowers = detail(upper, 'media');
    for (let i = 0; i < 14; i++) {
      const fx = (rand() - 0.5) * 0.26 * buildW, fy = 0.12 + rand() * 0.42;
      ellipsoid(flowers, matOf(i % 2 ? '#e8b7c8' : '#f4e3b2', 0.95), fx, fy, 0.295 * buildD, 0.02, 0.02, 0.008, 8);
    }
    const knit = matOf(C.cardigan, 0.98, { sheen: 0.75 });
    curvedPanel(upper, knit, 0.22 * buildW, 0.58, 0.31, -0.18 * buildW, 0.3, 0.265 * buildD, 0.024);
    curvedPanel(upper, knit, 0.22 * buildW, 0.58, 0.31, 0.18 * buildW, 0.3, 0.265 * buildD, 0.024);
    const ribs = detail(upper, 'media'); // relevo do tricô
    for (const sd of [-1, 1]) for (let i = 0; i < 4; i++) {
      const rib = box(ribs, knit, 0.014, 0.54, 0.012, sd * (0.1 + i * 0.055) * buildW, 0.3, 0.305 * buildD);
      rib.rotation.y = sd * 0.3;
    }
    for (let i = 0; i < 3; i++)
      ellipsoid(upper, gold, -0.085 * buildW, 0.5 - i * 0.14, 0.3 * buildD, 0.015, 0.015, 0.009, 10);
    // bolsa pequena no ombro esquerdo
    const bag = matOf(C.bag, 0.7, { clearcoat: 0.2 });
    box(upper, bag, 0.2, 0.16, 0.07, -0.42 * buildW, 0.12, 0.05);
    box(upper, bag, 0.21, 0.05, 0.075, -0.42 * buildW, 0.21, 0.05);
    const bagStrap = torus(upper, bag, 0.3, 0.014, -0.28 * buildW, 0.42, 0.02, Math.PI, 24);
    bagStrap.rotation.z = 0.5;
    ellipsoid(upper, gold, -0.42 * buildW, 0.17, 0.095, 0.02, 0.02, 0.01, 10);
  } else if (look.outfit === 'punk') {
    // jaqueta de couro preta com patches sobre camiseta de banda
    const tee = matOf(C.tee, 0.95);
    curvedPanel(upper, tee, 0.28 * buildW, 0.54, 0.3, 0, 0.32, 0.26 * buildD, 0.02);
    const print = cyl(upper, accent, 0.1, 0.1, 0.014, 0, 0.42, 0.275 * buildD, 24);
    print.rotation.x = Math.PI / 2;
    const printIn = cyl(upper, tee, 0.062, 0.062, 0.016, 0, 0.42, 0.278 * buildD, 20);
    printIn.rotation.x = Math.PI / 2;
    const jacket = matOf(C.jacket, 0.62, { clearcoat: 0.35, clearcoatRoughness: 0.4 });
    curvedPanel(upper, jacket, 0.22 * buildW, 0.58, 0.3, -0.17 * buildW, 0.31, 0.265 * buildD, 0.024);
    curvedPanel(upper, jacket, 0.22 * buildW, 0.58, 0.3, 0.17 * buildW, 0.31, 0.265 * buildD, 0.024);
    const patchCols = ['#ff5fa2', '#37c8b4', '#e8b93c', '#7b3fa0'];
    patchCols.forEach((col, i) => {
      const sd = i % 2 ? 1 : -1;
      const patch = box(upper, matOf(col, 0.9), 0.075, 0.06, 0.012,
        sd * 0.19 * buildW, 0.5 - Math.floor(i / 2) * 0.22, 0.3 * buildD);
      patch.rotation.z = (rand() - 0.5) * 0.3;
    });
    const zip = detail(upper, 'media');
    for (let i = 0; i < 10; i++) {
      box(zip, darkMetal, 0.016, 0.024, 0.012, -0.075 * buildW, 0.1 + i * 0.05, 0.29 * buildD);
      box(zip, darkMetal, 0.016, 0.024, 0.012, 0.075 * buildW, 0.1 + i * 0.05, 0.29 * buildD);
    }
    const collarJ = torus(upper, jacket, 0.14, 0.032, 0, 0.63, 0.01, Math.PI * 2, 24);
    collarJ.rotation.x = Math.PI / 2 - 0.25; collarJ.scale.set(1, 0.82, 1);
  }

  // pescoço, trapézio e pomo/colarinho de pele
  ellipsoid(upper, skin, 0, 0.65, -0.015, 0.19 * buildW, 0.09, 0.14 * buildD, 18);
  const neck = cyl(upper, skin, 0.082, 0.105, 0.19, 0, 0.72, 0.005, 20);
  neck.scale.z = 0.9;
  if (look.outfit !== 'old_woman') {
    ellipsoid(upper, skinShadow, 0, 0.72, 0.085, 0.035, 0.045, 0.035, 12);
  }

  // ---------- cabeça, rosto e expressão ----------
  const head = new THREE.Group();
  head.position.y = 0.9;
  head.scale.setScalar(0.92);
  upper.add(head);
  const skull = mesh(head, sculptHeadGeometry(look), skin);
  skull.castShadow = true;
  // maçãs, mandíbula e queixo reforçam a leitura no close/miniatura
  for (const sd of [-1, 1]) {
    // orelha com hélice e concha interna
    const ear = ellipsoid(head, skin, sd * 0.196 * (look.face?.[0] || 1), -0.015, -0.005,
      0.026, 0.062, 0.045, 16);
    ear.rotation.z = sd * -0.08;
    const inner = torus(head, skinShadow, 0.032, 0.008,
      sd * 0.218 * (look.face?.[0] || 1), -0.012, 0.002, Math.PI * 1.45, 18);
    inner.rotation.y = Math.PI / 2;
    inner.rotation.z = sd > 0 ? -0.5 : Math.PI + 0.5;
    inner.scale.y = 1.35;
  }
  ellipsoid(head, skin, 0, -0.218, 0.07, 0.048 * (look.face?.[2] || 1), 0.04, 0.045, 12);
  // rugas/testa e pés de galinha como microdetalhe (Alta)
  if (age > 0.45) {
    const wrinkles = detail(head, 'alta');
    for (let i = 0; i < 3; i++) {
      const w = torus(wrinkles, skinShadow, 0.105 - i * 0.012, 0.0035,
        0, 0.145 + i * 0.035, 0.178 - i * 0.012, Math.PI * 0.72, 24);
      w.rotation.z = Math.PI * 0.14;
      w.scale.y = 0.32;
    }
    for (const sd of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const line = box(wrinkles, skinShadow, 0.045, 0.004, 0.004,
          sd * 0.145, 0.035 - i * 0.018, 0.165);
        line.rotation.z = sd * (-0.25 + i * 0.22);
      }
    }
  }

  // olhos: globo, íris/pupila, brilho, pálpebras e cílios
  const eyes = [];
  const eyeWhite = new THREE.MeshPhysicalMaterial({
    color: 0xfff8ee, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.08,
    envMapIntensity: 0.9,
  });
  const irisMat = new THREE.MeshPhysicalMaterial({
    map: irisTexture(look.eye || '#4a2c17'), roughness: 0.16,
    clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 1.0,
  });
  for (const sd of [-1, 1]) {
    const eye = new THREE.Group();
    eye.position.set(sd * 0.076 * (look.face?.[0] || 1), 0.025, 0.162);
    head.add(eye);
    const globeGroup = new THREE.Group();
    eye.add(globeGroup);
    const globe = ellipsoid(globeGroup, eyeWhite, 0, 0, 0, 0.036, 0.029, 0.028, 18);
    globe.castShadow = false;
    const iris = mesh(globeGroup, new THREE.CircleGeometry(0.0165, 24), irisMat, 0, 0, 0.0275);
    iris.castShadow = false;
    const lid = mesh(eye,
      new THREE.SphereGeometry(0.04, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.48),
      skin, 0, 0.006, 0.004);
    lid.scale.set(1, 0.9, 0.8);
    lid.rotation.x = -0.18;
    const lower = torus(eye, skinShadow, 0.033, 0.005, 0, -0.021, 0.021, Math.PI, 18);
    lower.rotation.z = Math.PI;
    lower.scale.y = 0.55;
    const lashes = detail(eye, 'alta');
    for (let i = 0; i < 7; i++) {
      const a = -0.75 + i * 0.25;
      const lash = cyl(lashes, hairMat, 0.0018, 0.003, 0.026,
        Math.sin(a) * 0.04, 0.032 + Math.cos(a) * 0.008, 0.034, 5);
      lash.rotation.z = -a * 0.75;
      lash.rotation.x = -0.55;
      lash.castShadow = false;
    }
    eyes.push({ group: eye, globeGroup, lid, side: sd, baseY: eye.position.y });
  }
  // sobrancelhas em três segmentos (expressão sem deformar o crânio)
  const brows = [];
  for (const sd of [-1, 1]) {
    const brow = new THREE.Group();
    brow.position.set(sd * 0.08 * (look.face?.[0] || 1), 0.108, 0.19);
    head.add(brow);
    const seg = capsule(brow, hairMat, 0.009 * (look.brow || 1), 0.075,
      0, 0.004, 0, 9);
    seg.rotation.z = Math.PI / 2 + sd * -0.1;
    seg.scale.z = 0.55;
    seg.castShadow = false;
    brows.push({ group: brow, side: sd, baseY: brow.position.y, baseZ: brow.rotation.z });
  }
  // nariz esculpido: ponte, dorso, ponta, asas e narinas
  const [noseW, noseL] = look.nose || [1, 1];
  const bridge = capsule(head, skin, 0.017 * noseW, 0.075 * noseL, 0, 0.01, 0.196, 12);
  bridge.rotation.x = 0.34;
  bridge.scale.set(0.62, 1, 0.62);
  ellipsoid(head, skin, 0, -0.058 * noseL, 0.222, 0.03 * noseW, 0.028, 0.034, 16);
  for (const sd of [-1, 1]) {
    ellipsoid(head, skin, sd * 0.032 * noseW, -0.074 * noseL, 0.205,
      0.02, 0.017, 0.024, 12);
    const nostril = ellipsoid(head, skinShadow, sd * 0.018 * noseW, -0.09 * noseL, 0.216,
      0.011, 0.007, 0.008, 10);
    nostril.castShadow = false;
  }
  // lábios e boca articulável
  const mouth = new THREE.Group();
  mouth.position.set(0, -0.148, 0.196);
  head.add(mouth);
  const lipScale = look.lips || 1;
  for (const sd of [-1, 1]) {
    const up = ellipsoid(mouth, lipMat, sd * 0.027, 0.007, 0.01,
      0.031, 0.0105 * lipScale, 0.013, 12);
    up.rotation.z = sd * -0.18;
    ellipsoid(mouth, lipMat, sd * 0.052, -0.002, 0.006, 0.011, 0.008, 0.009, 10);
  }
  ellipsoid(mouth, lipMat, 0, -0.015, 0.012, 0.045, 0.0125 * lipScale, 0.014, 14);
  const mouthLine = box(mouth, skinShadow, 0.072, 0.0035, 0.006, 0, -0.003, 0.021);
  mouthLine.castShadow = false;

  // ---------- cabelo, barba e acessórios de cabeça ----------
  const style = member.hair.style;
  const scalp = (theta = Math.PI * 0.52, y = 0.035, z = -0.025, mat = hairMat) => {
    const cap = mesh(head,
      new THREE.SphereGeometry(0.224, 36, 20, 0, Math.PI * 2, 0, theta), mat, 0, y, z);
    cap.scale.set(0.96 * (look.face?.[0] || 1), 1.08 * (look.face?.[1] || 1), 1.0);
    cap.rotation.x = 0.16;
    return cap;
  };
  const trackCards = (m) => { if (m) lodMeshes.push(m); return m; };
  const hairCardsAround = (count, opts = {}) => {
    const cards = [];
    for (let i = 0; i < count; i++) {
      const a = (opts.a0 ?? 0.7) + (i / Math.max(1, count - 1)) * (opts.span ?? 4.88)
        + (rand() - 0.5) * 0.08;
      const row = i % (opts.rows || 3);
      const y = (opts.y ?? 0.13) - row * (opts.rowStep ?? 0.055) + (rand() - 0.5) * 0.018;
      const rx = (opts.rx ?? 0.205) * (look.face?.[0] || 1);
      const rz = opts.rz ?? 0.205;
      cards.push({
        p: [Math.sin(a) * rx, y, Math.cos(a) * rz - 0.018],
        r: [(opts.tilt ?? 0.18) + rand() * 0.12, a, Math.sin(a) * 0.18],
        s: [opts.w ?? 0.055, (opts.h ?? 0.17) * (0.82 + rand() * 0.36), 0.035],
      });
    }
    return trackCards(mergedCards(head, hairCardMat, cards, opts.lod || 'media'));
  };
  if (style === 'slicked' || style === 'gelled') {
    scalp(Math.PI * 0.5);
    hairCardsAround(72, { y: 0.17, h: 0.15, rows: 3, tilt: 0.55 }); // penteado pra trás
    // linha frontal irregular, sem franja de capacete
    const front = [];
    for (let i = 0; i < 18; i++) {
      const a = -0.85 + i * 0.1;
      front.push({
        p: [Math.sin(a) * 0.19, 0.228 - Math.abs(a) * 0.025, Math.cos(a) * 0.185],
        r: [0.95, a, Math.sin(a) * 0.2], s: [0.045, 0.07 + rand() * 0.025, 0.025],
      });
    }
    trackCards(mergedCards(head, hairCardMat, front, 'media'));
  } else if (style === 'bun') {
    scalp(Math.PI * 0.58, 0.045, -0.035);
    hairCardsAround(84, { y: 0.15, h: 0.2, rows: 4, rowStep: 0.045 });
    // fios soltos na frente e nas laterais
    const loose = [];
    for (let i = 0; i < 20; i++) {
      const a = (i < 10 ? -1 : 1) * (0.55 + (i % 10) * 0.09);
      loose.push({
        p: [Math.sin(a) * 0.2, 0.16 - Math.abs(a) * 0.03, Math.cos(a) * 0.19],
        r: [0.22, a, Math.sin(a) * 0.28], s: [0.04, 0.1 + rand() * 0.05, 0.03],
      });
    }
    trackCards(mergedCards(head, hairCardMat, loose, 'media'));
    const bun = ellipsoid(head, hairMat, 0, 0.255, -0.185, 0.115, 0.105, 0.11, 22);
    bun.castShadow = true;
    for (let i = 0; i < 3; i++) {
      const twist = torus(head, hairMat, 0.098 - i * 0.012, 0.018,
        0, 0.255 + (i - 1) * 0.018, -0.2 - i * 0.012, Math.PI * 2, 24);
      twist.rotation.x = 0.5 + i * 0.28;
      twist.rotation.y = i * 0.55;
      twist.scale.y = 0.82;
    }
    const bunCards = [];
    for (let i = 0; i < 28; i++) {
      const a = i / 28 * Math.PI * 2;
      bunCards.push({
        p: [Math.sin(a) * 0.1, 0.255 + Math.cos(a * 2) * 0.035, -0.205 + Math.cos(a) * 0.07],
        r: [0.4, a, Math.sin(a) * 0.5], s: [0.045, 0.13, 0.03],
      });
    }
    trackCards(mergedCards(head, hairCardMat, bunCards, 'media'));
    ellipsoid(head, gold, 0.075, 0.315, -0.22, 0.028, 0.028, 0.028, 12);
  } else if (style === 'cap') {
    // cabelo curto grisalho sob o boné (aba pra frente)
    hairCardsAround(52, { a0: 0.8, span: 4.7, y: 0.05, h: 0.13, rows: 3 });
    const capMat = new THREE.MeshPhysicalMaterial({
      ...fabricMaps(), color: new THREE.Color(C.cap || '#274156'), roughness: 0.9,
      sheen: 0.5, sheenRoughness: 0.6, envMapIntensity: 0.45,
    });
    const dome = mesh(head,
      new THREE.SphereGeometry(0.238, 36, 18, 0, Math.PI * 2, 0, Math.PI * 0.46),
      capMat, 0, 0.075, -0.035);
    dome.scale.set(0.98, 1.02, 1.02);
    dome.rotation.x = 0.22;
    const brim = cyl(head, capMat, 0.155, 0.185, 0.028, 0, 0.15, 0.29, 24);
    brim.scale.z = 1.35; brim.rotation.x = 0.12;
    const seams = detail(head, 'media');
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2;
      const seam = box(seams, accent, 0.008, 0.012, 0.19,
        Math.sin(a) * 0.105, 0.255 - Math.abs(Math.cos(a)) * 0.025, -0.035 + Math.cos(a) * 0.105);
      seam.rotation.y = a;
      seam.rotation.x = Math.cos(a) * 0.45;
    }
    ellipsoid(head, accent, 0, 0.315, -0.075, 0.034, 0.026, 0.034, 12);
    box(head, accent, 0.12, 0.04, 0.016, 0, 0.22, 0.19);
  } else if (style === 'pink-shaved') {
    // laterais raspadas com textura de fios curtos
    for (const sd of [-1, 1]) {
      const side = ellipsoid(head, world._mat(0x2b2b33, 0.88),
        sd * 0.186, 0.055, -0.025, 0.028, 0.095, 0.125, 14);
      side.rotation.z = sd * -0.06;
    }
    scalp(Math.PI * 0.46, 0.05, -0.02);
    const crestCards = [];
    for (let i = 0; i < 64; i++) {
      const k = i / 63;
      const z = 0.17 - k * 0.36;
      const h = 0.11 + Math.sin(k * Math.PI) * 0.08;
      crestCards.push({
        p: [(rand() - 0.5) * 0.035, 0.24 + Math.sin(k * Math.PI) * 0.035, z],
        r: [-0.32 + k * 0.62, (rand() - 0.5) * 0.18, (rand() - 0.5) * 0.22],
        s: [0.075, h * (0.85 + rand() * 0.3), 0.045],
      });
    }
    trackCards(mergedCards(head, hairCardMat, crestCards, 'media'));
    // franja rosa caída de lado
    for (let i = 0; i < 16; i++) {
      const a = -0.7 + i * 0.09;
      const strand = capsule(head, hairMat, 0.016, 0.09,
        Math.sin(a) * 0.16 + 0.03, 0.2 - Math.abs(a) * 0.02, Math.cos(a) * 0.17, 8);
      strand.rotation.z = 0.5; strand.rotation.x = 0.35;
    }
    // piercing na sobrancelha direita
    const browRing = torus(head, darkMetal, 0.016, 0.004, 0.105, 0.085, 0.2, Math.PI * 2, 14);
    browRing.rotation.x = 0.3;
    ellipsoid(head, gold, 0.105, 0.068, 0.205, 0.007, 0.007, 0.007, 8);
  }
  if (member.beard) {
    // barba em volume + cards; boca continua visível
    const beardShell = ellipsoid(head, hairMat, 0, -0.235, 0.005,
      0.168 * (look.face?.[0] || 1), 0.135, 0.128, 22);
    beardShell.scale.y *= model.beard === 'stubble' ? 0.55 : 0.62; // barba curta
    ellipsoid(head, hairMat, 0, -0.325, 0.045, 0.09, 0.105, 0.085, 16);
    const cards = [];
    for (let i = 0; i < 76; i++) {
      const a = -1.25 + (i / 75) * 2.5 + (rand() - 0.5) * 0.06;
      const row = i % 3;
      cards.push({
        p: [Math.sin(a) * 0.168, -0.145 - (1 - Math.abs(a) / 1.25) * 0.055 - row * 0.05, Math.cos(a) * 0.148 + 0.012],
        r: [0.12 + rand() * 0.12, a, Math.sin(a) * 0.22],
        s: [0.05, 0.09 + rand() * 0.05, 0.032],
      });
    }
    trackCards(mergedCards(head, hairCardMat, cards, 'media'));
    // bigode em duas asas sobre o lábio superior
    for (const sd of [-1, 1]) {
      const mo = capsule(head, hairMat, 0.011, 0.03, sd * 0.042, -0.12, 0.2, 10);
      mo.rotation.z = Math.PI / 2 + sd * 0.18;
      mo.scale.z = 0.72;
    }
  }
  if (member.glasses) {
    const frameMat = model.id === 'old_woman' ? gold : darkMetal;
    for (const sd of [-1, 1]) {
      const rim = torus(head, frameMat, 0.047, 0.006,
        sd * 0.078 * (look.face?.[0] || 1), 0.03, 0.212, Math.PI * 2, 28);
      rim.scale.set(1.08, 0.92, 1);
      const glass = mesh(head, new THREE.CircleGeometry(0.043, 28),
        world._glassMat(0xd8ecf5, 0.13), sd * 0.078 * (look.face?.[0] || 1), 0.03, 0.208);
      glass.scale.set(1.08, 0.92, 1);
      glass.castShadow = false;
      const temple = box(head, frameMat, 0.012, 0.012, 0.21,
        sd * 0.172 * (look.face?.[0] || 1), 0.055, 0.11);
      temple.rotation.y = sd * 0.1;
      ellipsoid(head, skinShadow, sd * 0.028, -0.005, 0.218, 0.012, 0.018, 0.008, 8);
    }
    box(head, frameMat, 0.04, 0.009, 0.009, 0, 0.052, 0.212);
  }
  if (look.accessory === 'brincos' || look.accessory === 'brinco') {
    const sides = look.accessory === 'brincos' ? [-1, 1] : [1];
    for (const sd of sides) {
      const hoop = torus(head, gold, 0.032, 0.006,
        sd * 0.205 * (look.face?.[0] || 1), -0.085, 0.005, Math.PI * 2, 20);
      hoop.rotation.y = Math.PI / 2;
      ellipsoid(head, accent, sd * 0.205 * (look.face?.[0] || 1), -0.125, 0.005,
        0.014, 0.02, 0.014, 10);
    }
  }

  // ---------- braços e mãos articuladas ----------
  const longSleeve = ['regular', 'businessman', 'old_woman', 'punk'].includes(look.outfit);
  const rolledSleeve = look.outfit === 'bartender';
  const makeHand = (parent, side) => {
    const hand = new THREE.Group();
    hand.position.set(0, -0.345, 0.012);
    parent.add(hand);
    ellipsoid(hand, skin, 0, -0.015, 0, 0.064, 0.082, 0.042, 18);       // palma
    ellipsoid(hand, skin, side * -0.04, -0.035, 0.018, 0.034, 0.055, 0.034, 14); // tenar
    ellipsoid(hand, skin, side * 0.042, -0.045, 0.012, 0.03, 0.052, 0.032, 14);
    const nailMat = new THREE.MeshPhysicalMaterial({
      color: skinColor.clone().lerp(new THREE.Color(0xffffff), 0.42),
      roughness: 0.32, clearcoat: 0.55, envMapIntensity: 0.7,
    });
    const fingerLengths = side > 0 ? [0.082, 0.095, 0.09, 0.07] : [0.07, 0.09, 0.095, 0.082];
    for (let f = 0; f < 4; f++) {
      const fx = -0.045 + f * 0.03;
      ellipsoid(hand, skin, fx, -0.088, 0.018, 0.016, 0.016, 0.016, 10); // nó
      let px = fx, py = -0.095, pz = 0.022, angle = 0.55;
      const total = fingerLengths[f];
      for (let segI = 0; segI < 3; segI++) {
        const segLen = total * [0.42, 0.34, 0.24][segI];
        const r = 0.0145 - segI * 0.0022;
        const dy = -Math.cos(angle) * segLen;
        const dz = Math.sin(angle) * segLen;
        const seg = capsule(hand, skin, r, segLen * 0.72,
          px, py + dy / 2, pz + dz / 2, 10);
        seg.rotation.x = -angle;
        px += 0; py += dy; pz += dz;
        angle += 0.42;
        if (segI === 2) {
          const nail = ellipsoid(hand, nailMat, px, py + 0.006, pz - 0.008,
            0.009, 0.013, 0.004, 8);
          nail.rotation.x = angle - 0.5;
          nail.castShadow = false;
        }
      }
    }
    // polegar em dois segmentos, cruzando a palma/copo
    let tx = side * -0.062, ty = -0.035, tz = 0.028;
    for (let segI = 0; segI < 2; segI++) {
      const segLen = segI ? 0.045 : 0.055;
      const seg = capsule(hand, skin, 0.017 - segI * 0.003, segLen * 0.72,
        tx + side * segLen * 0.28, ty - segLen * 0.28, tz + segLen * 0.3, 10);
      seg.rotation.z = side * 0.85;
      seg.rotation.x = -0.55;
      tx += side * segLen * 0.55; ty -= segLen * 0.55; tz += segLen * 0.6;
    }
    ellipsoid(hand, nailMat, tx, ty, tz, 0.01, 0.014, 0.004, 8);
    return hand;
  };
  const makeArm = (side) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.325 * buildW, 0.545, 0.015);
    upper.add(shoulder);
    ellipsoid(shoulder, shirt, 0, -0.015, 0, 0.108 * buildW, 0.125, 0.108 * buildD, 18);
    const upperMat = look.outfit === 'businessman' ? matOf(C.suit, 0.88) : (longSleeve || rolledSleeve) ? shirt : skin;
    const upperArm = capsule(shoulder, upperMat, 0.082 * Math.sqrt(buildW), 0.2, 0, -0.19, 0, 16);
    upperArm.scale.z = 0.92;
    if (!longSleeve && !rolledSleeve) {
      const cuff = torus(shoulder, shirtDark, 0.096, 0.026, 0, -0.105, 0, Math.PI * 2, 20);
      cuff.rotation.x = Math.PI / 2;
      cuff.scale.set(buildW, buildD, 1);
    }
    const elbow = new THREE.Group();
    elbow.position.y = -0.355;
    shoulder.add(elbow);
    // manga arregaçada do bartender: antebraço de pele + dobra da manga
    const foreMat = longSleeve ? (look.outfit === 'punk' ? matOf(C.jacket, 0.62) : look.outfit === 'old_woman' ? matOf(C.cardigan, 0.98) : look.outfit === 'businessman' ? matOf(C.suit, 0.88) : shirt) : skin;
    if (rolledSleeve) {
      const roll = torus(elbow, shirtDark, 0.082, 0.03, 0, -0.03, 0.004, Math.PI * 2, 20);
      roll.rotation.x = Math.PI / 2;
    }
    const fore = capsule(elbow, foreMat, 0.068 * Math.sqrt(buildW), 0.19, 0, -0.155, 0.004, 16);
    fore.scale.z = 0.9;
    if (longSleeve) {
      const cuff = torus(elbow, shirtDark, 0.072, 0.02, 0, -0.285, 0.008, Math.PI * 2, 20);
      cuff.rotation.x = Math.PI / 2;
    }
    cyl(elbow, skin, 0.047, 0.054, 0.075, 0, -0.315, 0.01, 14);
    const hand = makeHand(elbow, side);
    if (look.accessory === 'relogio' && side < 0) {
      const strap = torus(elbow, world._mat(0x3a2a1a, 0.55), 0.058, 0.014, 0, -0.3, 0.01, Math.PI * 2, 20);
      strap.rotation.x = Math.PI / 2;
      const faceWatch = cyl(elbow, gold, 0.038, 0.038, 0.016, 0, -0.3, 0.068, 20);
      faceWatch.rotation.x = Math.PI / 2;
      const dial = cyl(elbow, world._mat(0xfff6e0, 0.45), 0.03, 0.03, 0.018, 0, -0.3, 0.07, 20);
      dial.rotation.x = Math.PI / 2;
    }
    shoulder.rotation.x = -0.52;
    shoulder.rotation.z = side * (model.id === 'businessman' ? 0.08 : 0.14);
    elbow.rotation.x = -0.55;
    return { shoulder, elbow, hand };
  };
  const armL = makeArm(-1);
  const armR = makeArm(1);
  if (look.accessory === 'lenco') {
    const scarf = torus(upper, accent, 0.128, 0.027, 0, 0.64, 0.015, Math.PI * 2, 24);
    scarf.rotation.x = Math.PI / 2 - 0.2;
    scarf.scale.set(1, 0.82, 1);
    const knot = ellipsoid(upper, accent, 0, 0.588, 0.165, 0.036, 0.045, 0.028, 12);
    knot.rotation.x = 0.3;
  }
  if (look.accessory === 'corrente') {
    const chain = torus(upper, gold, 0.155, 0.01, 0, 0.6, 0.2 * buildD, Math.PI, 28);
    chain.rotation.z = Math.PI;
    chain.rotation.x = 0.28;
    chain.scale.y = 0.72;
    ellipsoid(upper, gold, 0, 0.478, 0.27 * buildD, 0.022, 0.03, 0.011, 12);
  }

  // copo de dose na mão direita (sentado); em pé a mão é do taco
  const cup = new THREE.Group();
  cup.visible = !standing;
  cup.position.set(0, -0.405, 0.055);
  armR.elbow.add(cup);
  cyl(cup, world._glassMat(0xd8ecf5, 0.3), 0.047, 0.036, 0.118, 0, 0.032, 0, 20);
  cyl(cup, new THREE.MeshPhysicalMaterial({
    color: 0xf0a832, roughness: 0.14, transparent: true, opacity: 0.94,
    clearcoat: 0.65, envMapIntensity: 0.85,
  }), 0.042, 0.033, 0.074, 0, 0.017, 0, 20);
  cyl(cup, world._mat(0xfff6e0, 0.95), 0.045, 0.045, 0.027, 0, 0.068, 0, 20);
  const cupRim = torus(cup, world._glassMat(0xffffff, 0.42), 0.047, 0.005, 0, 0.092, 0, Math.PI * 2, 24);
  cupRim.rotation.x = Math.PI / 2;
  world._contact(group, 0, 0.012, standing ? 0 : 0.18, 0.44, 0.44, 0.46);

  for (const b of brows) world._mergeStatic(b.group, new Set());
  world._mergeStatic(mouth, new Set());
  // Funde cada articulação por material sem travar animação/expressão.
  // Olhos, sobrancelhas, boca e grupos de detalhe ficam fora da fusão do
  // pai; detalhe funde separado e recebe LOD por qualidade.
  const keep = new Set([
    upper, head, armL.shoulder, armR.shoulder, armL.elbow, armR.elbow,
    mouth, ...detailGroups, ...lodMeshes,
    ...eyes.map((e) => e.group), ...brows.map((b) => b.group),
  ]);
  for (const container of [group, upper, head,
    armL.shoulder, armR.shoulder, armL.elbow, armR.elbow]) {
    world._mergeStatic(container, keep);
  }
  // Sombra só nas peças grandes: microdetalhe, olhos, mãos e copo não
  // pagam passe de sombra (draw calls medidos incluem sombra + pós).
  group.traverse((o) => {
    if (!o.isMesh) return;
    o.geometry.computeBoundingBox();
    const size = o.geometry.boundingBox.getSize(new THREE.Vector3());
    if (Math.max(size.x, size.y, size.z) < 0.3) o.castShadow = false;
  });
  for (const dg of detailGroups) {
    world._mergeStatic(dg, new Set());
    dg.traverse((o) => { if (o.isMesh) o.userData.characterLod = dg.userData.characterDetailGroup; });
  }
  group.scale.setScalar(member.scale || 1);
  group.userData.character = true;
  const ch = {
    member, group, upper, head, face: head, armL, armR, eyes, brows, mouth,
    phase: rand() * Math.PI * 2,
    slumped: false, busy: false, blinkT: 1.6 + rand() * 3,
    blinkK: 0, gaze: { x: 0, y: 0 }, gazeTarget: { x: 0, y: 0 },
    expression: { brow: 0, mouth: 0, lid: 0 },
    expressionTarget: { brow: 0, mouth: 0, lid: 0 },
    zzzT: 0, speechSprite: null,
    baseUpperX: look.hunch || 0,
    baseUpperY,
  };
  upper.rotation.x = ch.baseUpperX;
  applyCharacterLod(ch, world._tier || 'media');
  return ch;
}

export function applyCharacterLod(ch, tier) {
  if (!ch?.group) return;
  ch.group.traverse((o) => {
    const lod = o.userData.characterLod;
    if (!lod) return;
    o.visible = tier === 'alta' || (tier === 'media' && lod === 'media');
  });
}

export function setCharacterExpression(ch, name) {
  if (!ch) return;
  const presets = {
    neutro: { brow: 0, mouth: 0, lid: 0, gaze: [0, 0] },
    feliz: { brow: 0.45, mouth: 0.85, lid: 0.18, gaze: [0, 0.08] },
    comemorar: { brow: 0.8, mouth: 1, lid: 0.05, gaze: [0, 0.18] },
    pensar: { brow: -0.55, mouth: -0.25, lid: 0.28, gaze: [0.35, -0.3] },
    beber: { brow: 0.15, mouth: 0.25, lid: 0.42, gaze: [0, 0.12] },
    carta: { brow: -0.2, mouth: -0.08, lid: 0.16, gaze: [0.18, -0.55] },
    capotar: { brow: -0.35, mouth: -0.55, lid: 0.92, gaze: [0, -0.7] },
  };
  const p = presets[name] || presets.neutro;
  ch.expressionTarget = { brow: p.brow, mouth: p.mouth, lid: p.lid };
  ch.gazeTarget = { x: p.gaze[0], y: p.gaze[1] };
}

// Respiração, piscar com pálpebras, olhar e expressão interpolados.
export function tickCharacterFace(ch, dt, time, poolOpponent = false) {
  if (!ch?.eyes) return;
  const k = 1 - Math.exp(-dt * 9);
  for (const key of ['brow', 'mouth', 'lid']) {
    ch.expression[key] = lerp(ch.expression[key], ch.expressionTarget[key], k);
  }
  ch.gaze.x = lerp(ch.gaze.x, ch.gazeTarget.x, k);
  ch.gaze.y = lerp(ch.gaze.y, ch.gazeTarget.y, k);
  ch.blinkT -= dt;
  if (ch.blinkT <= 0) {
    ch.blinkT = 2.1 + Math.random() * 3.6;
    ch.blinkK = 1;
  }
  if (ch.blinkK > 0) ch.blinkK = Math.max(0, ch.blinkK - dt / 0.24);
  const blink = Math.sin((1 - ch.blinkK) * Math.PI);
  const idleGazeX = Math.sin(time * 0.43 + ch.phase) * 0.16;
  const idleGazeY = Math.sin(time * 0.31 + ch.phase * 1.7) * 0.08;
  for (const eye of ch.eyes) {
    eye.globeGroup.rotation.y = clamp(ch.gaze.x + idleGazeX, -0.55, 0.55);
    eye.globeGroup.rotation.x = clamp(-ch.gaze.y - idleGazeY, -0.42, 0.42);
    const close = clamp(blink + ch.expression.lid * 0.72, 0, 1);
    eye.lid.rotation.x = lerp(-0.38, 0.52, close);
    eye.lid.position.y = lerp(0.006, -0.012, close);
    eye.group.scale.y = 1 - close * 0.58;
  }
  for (const brow of ch.brows) {
    brow.group.position.y = brow.baseY + ch.expression.brow * 0.018;
    brow.group.rotation.z = brow.baseZ + brow.side * ch.expression.brow * 0.16;
  }
  const smile = ch.expression.mouth;
  ch.mouth.scale.set(1 + Math.max(0, smile) * 0.16, 1 + Math.abs(smile) * 0.22, 1);
  ch.mouth.rotation.z = smile * 0.035;
  ch.mouth.position.y = -0.152 + Math.max(0, smile) * 0.006;
  void poolOpponent;
}
