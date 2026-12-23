// Elenco próprio do Capotou! Boteco Mobile — frequentadores do boteco.
// Identidade 100% original. Além das cores-identidade, `look` descreve
// idade, silhueta, proporções faciais, figurino e acessório de cada um
// para o construtor procedural v1.5.0 (sem copiar personagem de outro jogo).
export const CAST = [
  {
    id: 'ze-do-balcao',
    name: 'Zé do Balcão',
    personality: 'Dono do boteco, conhece todo mundo pelo apelido e nunca perde a paciência — só a aposta.',
    skin: '#c98a5e', shirt: '#f2e3c6', pants: '#4a3b2c',
    hair: { style: 'careca', color: '#3a3a3a' },
    beard: true, glasses: false, scale: 1.0,
    look: { age: 0.62, build: [1.08, 1.16, 1.02], face: [1.04, 1.0, 1.08], eye: '#4a2c17', brow: 1.15, nose: [1.08, 1.02], lips: 0.82, outfit: 'avental', accent: '#8b3a2a', pattern: 'listras', accessory: 'relogio' },
  },
  {
    id: 'dona-cida',
    name: 'Dona Cida',
    personality: 'Rainha da mesa de cartas. Finge que não sabe jogar e capota todo mundo rindo.',
    skin: '#8a5632', shirt: '#c63d5e', pants: '#2e4a6b',
    hair: { style: 'coque', color: '#2b1c12' },
    beard: false, glasses: true, scale: 0.96,
    look: { age: 0.48, build: [0.98, 1.08, 0.98], face: [1.02, 0.96, 0.9], eye: '#2b1a10', brow: 0.82, nose: [0.96, 0.94], lips: 1.18, outfit: 'blusa', accent: '#f4c542', pattern: 'floral', accessory: 'brincos' },
  },
  {
    id: 'tonhao',
    name: 'Tonhão',
    personality: 'Grandão de coração mole. Comemora alto, bebe devagar e dorme na mesa se perder três seguidas.',
    skin: '#e0aa7e', shirt: '#2e7d5b', pants: '#33393f',
    hair: { style: 'curto', color: '#1d1d1d' },
    beard: true, glasses: false, scale: 1.12,
    look: { age: 0.38, build: [1.28, 1.34, 1.08], face: [1.14, 1.04, 1.12], eye: '#3a2412', brow: 1.28, nose: [1.16, 1.05], lips: 0.96, outfit: 'camiseta', accent: '#f2e3c6', pattern: 'faixa', accessory: 'corrente' },
  },
  {
    id: 'seu-nestor',
    name: 'Seu Nestor',
    personality: 'Mestre da sinuca e das histórias compridas. Calcula cada tacada como quem resolve equação.',
    skin: '#d9b48f', shirt: '#33526e', pants: '#5c4a33',
    hair: { style: 'chapeu', color: '#6b4a2a' },
    beard: false, glasses: true, scale: 0.98,
    look: { age: 0.78, build: [0.92, 0.94, 1.02], face: [0.92, 1.08, 1.0], eye: '#31556e', brow: 1.05, nose: [0.92, 1.18], lips: 0.72, outfit: 'colete', accent: '#c9a15e', pattern: 'xadrez', accessory: 'lenco' },
  },
  {
    id: 'bia-do-acai',
    name: 'Bia do Açaí',
    personality: 'Chega de boné virado, pede açaí com tudo e joga rápido sem pensar duas vezes.',
    skin: '#a06a3f', shirt: '#7b3fa0', pants: '#22262b',
    hair: { style: 'bone', color: '#141414' },
    beard: false, glasses: false, scale: 0.94,
    look: { age: 0.18, build: [0.88, 0.86, 1.0], face: [0.94, 0.98, 0.86], eye: '#241207', brow: 0.9, nose: [0.9, 0.9], lips: 1.12, outfit: 'cropped', accent: '#37c8b4', pattern: 'grafico', accessory: 'brincos' },
  },
  {
    id: 'rafa-moicano',
    name: 'Rafa Moicano',
    personality: 'O mais novo da turma. Provoca, faz emote pra tudo e capota rindo da própria sorte.',
    skin: '#eec39b', shirt: '#e8b93c', pants: '#274156',
    hair: { style: 'moicano', color: '#b03a8c' },
    beard: false, glasses: false, scale: 1.0,
    look: { age: 0.14, build: [0.9, 0.88, 1.02], face: [0.9, 1.04, 0.84], eye: '#4a2c17', brow: 0.95, nose: [0.88, 1.0], lips: 0.88, outfit: 'jaqueta', accent: '#23262b', pattern: 'grafico', accessory: 'brinco' },
  },
  {
    id: 'vovo-mirtes',
    name: 'Vovó Mirtes',
    personality: 'Traz bolo de fubá, reza antes da mão e guarda a carta boa até o último segundo.',
    skin: '#f0c8a8', shirt: '#4a7fb5', pants: '#6e3b52',
    hair: { style: 'coque', color: '#d8d8d8' },
    beard: false, glasses: true, scale: 0.92,
    look: { age: 0.95, build: [0.9, 1.02, 0.9], face: [0.96, 0.94, 0.82], eye: '#31556e', brow: 0.72, nose: [0.9, 1.02], lips: 0.78, outfit: 'vestido', accent: '#e8b7c8', pattern: 'floral', accessory: 'xale' },
  },
  {
    id: 'cabo-jorge',
    name: 'Cabo Jorge',
    personality: 'Aposentado, pontual e estratégico. No 21 ele conta carta como quem conta passo de marcha.',
    skin: '#7a4a28', shirt: '#5a6e3a', pants: '#3d3428',
    hair: { style: 'curto', color: '#9a9a9a' },
    beard: true, glasses: false, scale: 1.04,
    look: { age: 0.72, build: [1.04, 1.02, 1.04], face: [1.0, 1.02, 1.04], eye: '#1d1008', brow: 1.18, nose: [1.04, 1.02], lips: 0.8, outfit: 'uniforme', accent: '#d8c58a', pattern: 'militar', accessory: 'medalhas' },
  },
];

// Emotes do jogador (chave estável + rótulo pra HUD). O efeito 3D é
// desenhado por canvas no world.js — sem emoji.
export const EMOTES = [
  { key: 'risada', label: 'Risada' },
  { key: 'brinde', label: 'Brinde' },
  { key: 'provocacao', label: 'Provocação' },
  { key: 'palmas', label: 'Palmas' },
  { key: 'coracao', label: 'Coração' },
  { key: 'sono', label: 'Sono' },
];
// Pacotes da loja: cada um libera emotes novos além dos básicos.
export const EMOTE_PACKS = {
  basico: EMOTES,
  blefe: [...EMOTES,
    { key: 'blefe', label: 'Blefe?' },
    { key: 'calma', label: 'Calma' },
    { key: 'vem', label: 'Vem!' }],
  campeao: [...EMOTES,
    { key: 'trofeu', label: 'Troféu' },
    { key: 'rei', label: 'Rei' },
    { key: 'festa', label: 'Festa' }],
};
