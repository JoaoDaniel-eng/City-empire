// Elenco do Capotou! Boteco Mobile — papéis do jogo (ids/nomes/saves
// intactos) vestindo os 5 modelos novos v1.10.0: bartender, regular,
// businessman, old_woman e punk (definições em archetypes.js, GLBs em
// assets/personagens/). Papéis sem modelo próprio reutilizam com variação.
export const CAST = [
  {
    id: 'ze-do-balcao', model: 'bartender',
    name: 'Zé do Balcão',
    personality: 'Dono do boteco, conhece todo mundo pelo apelido e nunca perde a paciência — só a aposta.',
  },
  {
    id: 'dona-cida', model: 'old_woman',
    name: 'Dona Cida',
    personality: 'Rainha da mesa de cartas. Finge que não sabe jogar e capota todo mundo rindo.',
  },
  {
    id: 'tonhao', model: 'regular',
    name: 'Tonhão',
    personality: 'Grandão de coração mole. Comemora alto, bebe devagar e dorme na mesa se perder três seguidas.',
  },
  {
    id: 'seu-nestor', model: 'businessman',
    name: 'Seu Nestor',
    personality: 'Mestre da sinuca e das histórias compridas. Calcula cada tacada como quem resolve equação.',
  },
  {
    id: 'bia-do-acai', model: 'punk',
    name: 'Bia do Açaí',
    personality: 'Chega de cabelo colorido, pede açaí com tudo e joga rápido sem pensar duas vezes.',
  },
  {
    id: 'rafa-moicano', model: 'punk',
    name: 'Rafa Moicano',
    personality: 'O mais novo da turma. Provoca, faz emote pra tudo e capota rindo da própria sorte.',
  },
  {
    id: 'vovo-mirtes', model: 'old_woman',
    name: 'Vovó Mirtes',
    personality: 'Traz bolo de fubá, reza antes da mão e guarda a carta boa até o último segundo.',
  },
  {
    id: 'cabo-jorge', model: 'businessman',
    name: 'Cabo Jorge',
    personality: 'Aposentado, pontual e estratégico. No 21 ele conta carta como quem conta passo de marcha.',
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
