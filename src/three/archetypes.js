// Cinco modelos novos do Capotou (v1.10.0) — definições compartilhadas
// entre o construtor do jogo (characters.js) e o gerador de GLB
// (ferramentas/gerar-personagens-glb.mjs). Identidade original, procedural.
// height = altura total em metros no GLB (T-pose); build = [largura,
// profundidade, altura do tronco]; belly = projeção da barriga (0..1).
export const ARCHETYPES = {
  bartender: {
    file: 'bartender.glb', label: 'Bartender', age: 45, height: 1.76,
    skin: '#c98a5e', hair: '#8a8378', hairStyle: 'slicked', beard: 'short-grey',
    build: [0.92, 0.94, 1.0], belly: 0.12, face: [0.96, 1.04, 1.02],
    eye: '#3a2412', brow: 1.2, nose: [1.02, 1.05], lips: 0.8, ageK: 0.55,
    outfit: 'bartender',
    colors: { shirt: '#e8e2d4', vest: '#1c1c20', apron: '#5a3d26', pants: '#2e2a26', shoes: '#241a12', accent: '#8b5a2b' },
    textures: ['leather-worn', 'cotton'],
  },
  regular: {
    file: 'regular.glb', label: 'Frequentador', age: 60, height: 1.72,
    skin: '#e0aa7e', hair: '#6e6258', hairStyle: 'cap', beard: 'stubble',
    build: [1.22, 1.3, 0.97], belly: 1.0, face: [1.12, 0.98, 1.1],
    eye: '#3a2412', brow: 1.1, nose: [1.14, 1.0], lips: 0.85, ageK: 0.8,
    outfit: 'regular', hunch: 0.14,
    colors: { shirt: '#a83226', tee: '#f0ece2', pants: '#3d5a80', shoes: '#4a3421', cap: '#274156', accent: '#f2e3c6' },
    textures: ['plaid-faded', 'denim', 'skin-wrinkled'],
  },
  businessman: {
    file: 'businessman.glb', label: 'Empresário', age: 35, height: 1.82,
    skin: '#d9a878', hair: '#1d1712', hairStyle: 'gelled', beard: null,
    build: [1.0, 0.92, 1.05], belly: 0.08, face: [0.94, 1.06, 0.98],
    eye: '#241207', brow: 1.05, nose: [0.96, 1.08], lips: 0.82, ageK: 0.3,
    outfit: 'businessman',
    colors: { suit: '#34383f', shirt: '#f4f4f2', pants: '#2b2e34', shoes: '#141414', accent: '#c9a15e' },
    textures: ['wool', 'leather-polished'],
  },
  old_woman: {
    file: 'old_woman.glb', label: 'Senhorinha', age: 70, height: 1.58,
    skin: '#f0c8a8', hair: '#e8e8e8', hairStyle: 'bun', beard: null,
    build: [0.94, 1.0, 0.92], belly: 0.35, face: [0.96, 0.94, 0.84],
    eye: '#31556e', brow: 0.7, nose: [0.92, 1.0], lips: 0.75, ageK: 0.95,
    outfit: 'old_woman', glasses: 'round', hunch: 0.1,
    colors: { cardigan: '#d8c8a8', dress: '#7a9a8a', pants: '#6e5a6a', shoes: '#3a2c22', bag: '#6b4a2a', accent: '#e8b7c8' },
    textures: ['knit', 'floral-faded'],
  },
  punk: {
    file: 'punk.glb', label: 'Punk', age: 22, height: 1.7,
    skin: '#eec39b', hair: '#ff5fa2', hairStyle: 'pink-shaved', beard: null,
    build: [0.84, 0.82, 1.0], belly: 0.0, face: [0.9, 1.02, 0.84],
    eye: '#2b4a3a', brow: 0.9, nose: [0.88, 0.95], lips: 1.05, ageK: 0.12,
    outfit: 'punk', piercing: true,
    colors: { jacket: '#1a1a1e', tee: '#26262c', pants: '#22262e', shoes: '#161616', accent: '#ff5fa2' },
    textures: ['leather-scratched', 'cotton'],
  },
};

// Mapeamento elenco do jogo (8 papéis, saves/modos intactos) -> 5 modelos.
// Papéis sem modelo próprio reutilizam com variação de cor/escala/pele.
export const CAST_MODELS = {
  'ze-do-balcao': { model: 'bartender' },
  'dona-cida': { model: 'old_woman', variant: { skin: '#8a5632', hair: '#3a2c22', colors: { cardigan: '#c63d5e', dress: '#4a7fb5' }, scale: 1.04 } },
  'tonhao': { model: 'regular', variant: { scale: 1.06, colors: { shirt: '#2e7d5b', cap: '#7b3fa0' } } },
  'seu-nestor': { model: 'businessman', variant: { skin: '#d9b48f', hair: '#9a9a9a', glasses: 'round', colors: { suit: '#33526e' }, scale: 0.97 } },
  'bia-do-acai': { model: 'punk', variant: { skin: '#a06a3f', hair: '#37c8b4', colors: { jacket: '#3a2a4a', accent: '#37c8b4' }, scale: 0.96 } },
  'rafa-moicano': { model: 'punk', variant: { hair: '#b03a8c', colors: { jacket: '#23262b', tee: '#e8b93c', accent: '#e8b93c' } } },
  'vovo-mirtes': { model: 'old_woman' },
  'cabo-jorge': { model: 'businessman', variant: { skin: '#7a4a28', hair: '#9a9a9a', beard: 'short-grey', colors: { suit: '#5a6e3a' }, scale: 1.0 } },
};

export function resolveModel(member) {
  const map = CAST_MODELS[member?.id] || { model: member?.look?.model || 'regular' };
  const base = ARCHETYPES[map.model];
  const v = map.variant || {};
  return {
    ...base,
    ...v,
    id: map.model,
    colors: { ...base.colors, ...(v.colors || {}) },
    memberScale: v.scale || 1,
  };
}
