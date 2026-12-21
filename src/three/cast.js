// Elenco próprio do Capotou! Boteco Mobile — frequentadores do boteco.
// Identidade 100% original. Cores em hex (#rrggbb) para o integrador poder
// reaproveitar em avatares 2D/HUD se quiser.
export const CAST = [
  {
    id: 'ze-do-balcao',
    name: 'Zé do Balcão',
    personality: 'Dono do boteco, conhece todo mundo pelo apelido e nunca perde a paciência — só a aposta.',
    skin: '#c98a5e', shirt: '#f2e3c6', pants: '#4a3b2c',
    hair: { style: 'careca', color: '#3a3a3a' },
    beard: true, glasses: false, scale: 1.0,
  },
  {
    id: 'dona-cida',
    name: 'Dona Cida',
    personality: 'Rainha da mesa de cartas. Finge que não sabe jogar e capota todo mundo rindo.',
    skin: '#8a5632', shirt: '#c63d5e', pants: '#2e4a6b',
    hair: { style: 'coque', color: '#2b1c12' },
    beard: false, glasses: true, scale: 0.96,
  },
  {
    id: 'tonhao',
    name: 'Tonhão',
    personality: 'Grandão de coração mole. Comemora alto, bebe devagar e dorme na mesa se perder três seguidas.',
    skin: '#e0aa7e', shirt: '#2e7d5b', pants: '#33393f',
    hair: { style: 'curto', color: '#1d1d1d' },
    beard: true, glasses: false, scale: 1.12,
  },
  {
    id: 'seu-nestor',
    name: 'Seu Nestor',
    personality: 'Mestre da sinuca e das histórias compridas. Calcula cada tacada como quem resolve equação.',
    skin: '#d9b48f', shirt: '#33526e', pants: '#5c4a33',
    hair: { style: 'chapeu', color: '#6b4a2a' },
    beard: false, glasses: true, scale: 0.98,
  },
  {
    id: 'bia-do-acai',
    name: 'Bia do Açaí',
    personality: 'Chega de boné virado, pede açaí com tudo e joga rápido sem pensar duas vezes.',
    skin: '#a06a3f', shirt: '#7b3fa0', pants: '#22262b',
    hair: { style: 'bone', color: '#141414' },
    beard: false, glasses: false, scale: 0.94,
  },
  {
    id: 'rafa-moicano',
    name: 'Rafa Moicano',
    personality: 'O mais novo da turma. Provoca, faz emote pra tudo e capota rindo da própria sorte.',
    skin: '#eec39b', shirt: '#e8b93c', pants: '#274156',
    hair: { style: 'moicano', color: '#b03a8c' },
    beard: false, glasses: false, scale: 1.0,
  },
  {
    id: 'vovo-mirtes',
    name: 'Vovó Mirtes',
    personality: 'Traz bolo de fubá, reza antes da mão e guarda a carta boa até o último segundo.',
    skin: '#f0c8a8', shirt: '#4a7fb5', pants: '#6e3b52',
    hair: { style: 'coque', color: '#d8d8d8' },
    beard: false, glasses: true, scale: 0.92,
  },
  {
    id: 'cabo-jorge',
    name: 'Cabo Jorge',
    personality: 'Aposentado, pontual e estratégico. No 21 ele conta carta como quem conta passo de marcha.',
    skin: '#7a4a28', shirt: '#5a6e3a', pants: '#3d3428',
    hair: { style: 'curto', color: '#9a9a9a' },
    beard: true, glasses: false, scale: 1.04,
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
