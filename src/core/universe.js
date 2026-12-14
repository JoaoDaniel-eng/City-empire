// City Empire — Fase 19: universo vivo, história dinâmica e simulação
// civilizacional avançada (espelho offline / consolidação).
//
// Esta fase NÃO cria um segundo mundo: ela consolida os sistemas que já
// existem — civilizações autônomas (Fase 15), ecossistemas/biodiversidade
// (Fase 16), sociedade/cultura (Fase 17), tecnologias do futuro (Fase 18),
// eras/ciência/diplomacia (Fase 9), espaço (Fase 13), megaconstruções
// cósmicas (Fase 14), economia/população/governo locais e o assistente
// determinístico (Fase 8) — numa camada civilizacional única:
//  - cada civilização simulada ganha 8 dimensões (economia, governo,
//    população, ambiente, tecnologia, diplomacia, recursos e
//    administração) derivadas das fontes reais acima, uma vitalidade
//    ponderada e uma fase histórica (ascensão, estabilidade, declínio,
//    crise ou recuperação) com causas identificáveis;
//  - acontecimentos EMERGENTES nascem da interação entre sistemas
//    (líder comercial, descoberta transformadora, crise ambiental com
//    migração conservada, aliança virando infraestrutura, colônia que se
//    torna autônoma, centro científico, tecnologia mudando a sociedade),
//    sempre com a causa registrada;
//  - história completa e consultável (fundação, ascensão/declínio,
//    revoluções tecnológicas, cultura, crises, descobertas, expansões,
//    tratados, megaprojetos, recuperação e organizações) com linha do
//    tempo filtrável/buscável — só de eventos reais da simulação;
//  - inteligência estratégica global (desigualdade, crises regionais,
//    concentração de recursos, desequilíbrio ambiental, disputas,
//    oportunidades comerciais, tendências tecnológicas e riscos
//    sistêmicos) com oportunidades explicadas ao jogador;
//  - organizações globais expandidas (assembleia, conselho científico,
//    programa ambiental, câmara de comércio e fundo humanitário fictício)
//    com programas coletivos, indicadores e votação anti-manipulação
//    (1 voto por membro, peso igual com teto, sem compra de votos);
//  - centro de informações (rankings históricos, estatísticas por
//    civilização, comparação entre períodos e séries p/ gráficos);
//  - personalização local com limites (velocidade, nº de civilizações,
//    dificuldade, intensidade/frequência de eventos, complexidade
//    econômica e autonomia da IA) — SOMENTE local: nunca altera o mundo
//    compartilhado nem dá vantagem competitiva no multiplayer.
//
// Princípios inegociáveis: determinístico por regras (sem API externa, sem
// Math.random no tick), AGREGADO por ciclos (nunca habitante a habitante),
// offline dentro do teto de 8h, migração apenas aditiva (state.universe,
// _v19), sem destruição permanente (declínio tem recuperação/reconstrução;
// população migrante é conservada; nenhum progresso é apagado). Quando há
// servidor, a fonte autoritativa é /api/universe; este espelho é rotulado
// offline/simulado. ~Zero jogadores reais declarado na interface.
import { addLedger } from './sim.js';
import { ensureWorld, NPC_CIVILIZATIONS, WORLD_ERAS } from './world.js';
import { ensureCivilizations } from './civilizations.js';
import { ensureEcosystems, ECO_REGIONS } from './ecosystems.js';
import { ensureHuman } from './human.js';
import { ensureFuture } from './future.js';

const clamp19 = (v, lo, hi) => Math.max(lo, Math.min(hi,
  Number.isFinite(v) ? v : lo));
const num19 = (v, fallback = 0) => (typeof v === 'number'
  && Number.isFinite(v) ? v : fallback);
const round19 = (v) => Math.round(v * 100) / 100;
const approach19 = (current, target, rate) => clamp19(
  current + (clamp19(target, 0, 100) - current) * clamp19(rate, 0, 1), 0, 100);
function hash19(text) {
  let h = 2166136261; const s = String(text || '');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i); h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967296;
}
const avg19 = (rows, fn) => (rows.length
  ? rows.reduce((s, r) => s + fn(r), 0) / rows.length : 0);

// ---------- catálogos orientados a dados ----------
export const UNI19_LIMITS = { history: 400, series: 60, civSeries: 36,
  orgHistory: 30, emergentCooldownDays: 720, resolutionDays: 30 };
export const UNI19_DIMENSIONS = {
  economia: { name: '💰 Economia', weight: 0.18 },
  governo: { name: '🏛️ Governo', weight: 0.13 },
  populacao: { name: '👥 População', weight: 0.14 },
  ambiente: { name: '🌿 Ambiente', weight: 0.12 },
  tecnologia: { name: '🔬 Tecnologia', weight: 0.15 },
  diplomacia: { name: '🤝 Diplomacia', weight: 0.09 },
  recursos: { name: '⛏️ Recursos', weight: 0.09 },
  administracao: { name: '🧭 Administração', weight: 0.10 },
};
export const UNI19_PHASES = {
  ascensao: { name: '📈 Ascensão', desc: 'Vitalidade subindo de forma sustentada.' },
  estabilidade: { name: '⚖️ Estabilidade', desc: 'Vitalidade estável, sem tendência forte.' },
  declinio: { name: '📉 Declínio', desc: 'Vitalidade caindo; recuperação é possível e esperada.' },
  crise: { name: '⚠️ Crise', desc: 'Vitalidade baixa; programa de recuperação/reconstrução ativo.' },
  recuperacao: { name: '🛠️ Recuperação', desc: 'Reconstrução em andamento após declínio/crise.' },
};
export const UNI19_HISTORY_CATEGORIES = {
  fundacao: '🏛️ Fundação', ascensao: '📈 Ascensão', declinio: '📉 Declínio',
  tecnologia: '🔬 Revolução tecnológica', cultura: '🎭 Cultura',
  crise: '⚠️ Crise', descoberta: '🔭 Descoberta', expansao: '🗺️ Expansão',
  tratado: '📜 Tratado', megaprojeto: '🏗️ Megaprojeto',
  recuperacao: '🛠️ Recuperação', organizacao: '🌐 Organização global',
  emergente: '✨ Acontecimento emergente', estabilidade: '⚖️ Estabilidade',
};
export const UNI19_ORGS = [
  { id: 'assembleia', name: '🏛️ Assembleia das Civilizações', dimension: 'diplomacia',
    desc: 'Assembleia geral: tratados, regulamentações e mediação de disputas entre civilizações simuladas e jogadores.',
    programKind: 'mediacao', programTitle: 'Programa de mediação e tratados',
    topics: ['Tratado de não interferência comercial', 'Regulamentação de rotas compartilhadas',
      'Pacto de transparência de indicadores'] },
  { id: 'conselho_cientifico', name: '🔬 Conselho Científico Global', dimension: 'tecnologia',
    desc: 'Projetos científicos conjuntos, ciência aberta e cooperação de pesquisa entre civilizações.',
    programKind: 'ciencia', programTitle: 'Programa científico conjunto',
    topics: ['Ciência aberta entre civilizações', 'Rede global de observatórios',
      'Intercâmbio de pesquisadores'] },
  { id: 'programa_ambiental', name: '🌿 Programa Ambiental Planetário', dimension: 'ambiente',
    desc: 'Programas ambientais, proteção de biodiversidade e resposta a crises ecológicas.',
    programKind: 'ambiente', programTitle: 'Programa de restauração planetária',
    topics: ['Meta global de biodiversidade', 'Fundo de resposta a crises ambientais',
      'Corredores ecológicos entre regiões'] },
  { id: 'camara_comercio', name: '⚓ Câmara de Comércio Universal', dimension: 'economia',
    desc: 'Acordos comerciais, rotas justas e indicadores de concentração de recursos.',
    programKind: 'comercio', programTitle: 'Programa de rotas comerciais justas',
    topics: ['Acordo de tarifas justas', 'Transparência de estoques estratégicos',
      'Corredores comerciais prioritários'] },
  { id: 'fundo_humanitario', name: '🕊️ Fundo Humanitário Fictício', dimension: 'populacao',
    desc: 'Ajuda humanitária fictícia a civilizações em crise (só dentro do jogo), reconstrução e acolhimento de migrantes.',
    programKind: 'ajuda', programTitle: 'Programa de ajuda e reconstrução',
    topics: ['Ajuda emergencial a regiões em crise', 'Acolhimento de migrantes ambientais',
      'Reconstrução de infraestrutura básica'] },
];
export const uni19OrgDef = (id) => UNI19_ORGS.find((o) => o.id === id) || null;
export const UNI19_SETTINGS = {
  simSpeed: { name: '⏩ Velocidade da simulação local', options: [0.5, 1, 2, 4],
    desc: 'Só acelera o espelho local do universo; não altera economia, recompensas nem o mundo compartilhado.' },
  civCount: { name: '👑 Civilizações ativas no espelho local', options: [3, 4, 5, 6],
    desc: 'Quantas civilizações simuladas evoluem na camada local (as demais ficam congeladas só aqui).' },
  difficulty: { name: '🎚️ Dificuldade do universo local', options: ['pacifica', 'normal', 'desafiadora'],
    desc: 'Ajusta a pressão de crises no espelho local, sem punição permanente.' },
  eventIntensity: { name: '✨ Intensidade de acontecimentos', options: [0.5, 1, 1.5, 2],
    desc: 'Tamanho dos efeitos emergentes locais (sempre com teto).' },
  economicComplexity: { name: '🧮 Complexidade econômica', options: ['simples', 'normal', 'complexa'],
    desc: 'Simples resume indicadores; complexa detalha dimensões e concentrações.' },
  eventFrequency: { name: '📅 Frequência de acontecimentos', options: ['baixa', 'normal', 'alta'],
    desc: 'De quanto em quanto tempo o universo local avalia acontecimentos emergentes.' },
  aiAutonomy: { name: '🤖 Autonomia da IA das civilizações', options: ['baixa', 'media', 'alta'],
    desc: 'Ritmo de adaptação das civilizações simuladas locais; nunca decide pelo jogador.' },
};
const UNI19_DEFAULT_SETTINGS = { simSpeed: 1, civCount: 6, difficulty: 'normal',
  eventIntensity: 1, economicComplexity: 'normal', eventFrequency: 'normal',
  aiAutonomy: 'media' };
export const UNI19_INTEGRITY_NOTE = 'Personalização é apenas local: não '
  + 'altera o mundo compartilhado, não muda preços/recompensas do servidor '
  + 'e não dá vantagem competitiva no multiplayer. O servidor ignora estas '
  + 'configurações para o mundo vivo; elas só mudam o seu espelho offline.';

function cleanSettings19(raw, fallback = UNI19_DEFAULT_SETTINGS) {
  const out = { ...fallback };
  if (!raw || typeof raw !== 'object') return out;
  for (const [key, def] of Object.entries(UNI19_SETTINGS)) {
    if (def.options.includes(raw[key])) out[key] = raw[key];
  }
  return out;
}
function regionOf19(civId) {
  const def = ECO_REGIONS.find((r) => r.owner === civId);
  return def ? def.id : null;
}
// Dimensões derivadas das fontes reais existentes (nada é inventado do nada).
function dimensionTargets19(state, civId) {
  const c15 = (state.civilizations && state.civilizations.civs
    && state.civilizations.civs[civId]) || {};
  const w = (state.world && state.world.civs && state.world.civs[civId]) || {};
  const regionId = regionOf19(civId);
  const eco = (regionId && state.ecosystems && state.ecosystems.regions
    && state.ecosystems.regions[regionId]) || {};
  const hum = (state.human && state.human.civs
    && state.human.civs[civId]) || {};
  const fut = (state.future && state.future.civs
    && state.future.civs[civId]) || {};
  const treasury = num19(c15.treasury);
  const debt = num19(c15.debt);
  const debtHealth = treasury + debt > 0
    ? clamp19(100 - (debt / (treasury + debt)) * 160, 0, 100) : 70;
  const rels = Object.values(c15.relations || {});
  const diplomacy = rels.length
    ? clamp19(avg19(rels, (r) => (num19(r.score) + 100) / 2)
      + rels.reduce((s, r) => s + (Array.isArray(r.treaties)
        ? r.treaties.length : 0), 0) * 1.5, 0, 100) : 50;
  const stocks = Object.values(c15.stocks || {});
  const stockAdequacy = stocks.length
    ? clamp19(avg19(stocks, (v) => clamp19(num19(v)
      / Math.max(1, num19(c15.population, 1000000) / 1000 * 4) * 100,
    0, 100)), 0, 100) : 50;
  const society = c15.society || {};
  return {
    economia: clamp19(num19(c15.economy, 50) * 0.55
      + num19(c15.trade, 50) * 0.25 + debtHealth * 0.20, 0, 100),
    governo: clamp19(num19(c15.approval, 50) * 0.55
      + num19(c15.reputation, 50) * 0.25 + debtHealth * 0.20, 0, 100),
    populacao: clamp19(num19(society.qol, 55) * 0.35
      + num19(society.employment, 65) * 0.30
      + num19(hum.health, num19(society.health, 55)) * 0.35, 0, 100),
    ambiente: clamp19(num19(eco.health, num19(w.env, 55)) * 0.6
      + num19(w.env, 55) * 0.4, 0, 100),
    tecnologia: clamp19(num19(fut.techIndex, num19(c15.technology, 40)) * 0.6
      + num19(c15.technology, 40) * 0.4, 0, 100),
    diplomacia: diplomacy,
    recursos: clamp19(num19(c15.resources, 50) * 0.6
      + stockAdequacy * 0.4, 0, 100),
    administracao: clamp19(num19(c15.infrastructure, 50) * 0.5
      + num19(c15.approval, 50) * 0.25 + debtHealth * 0.25, 0, 100),
  };
}
function vitalityOf19(dimensions) {
  let total = 0;
  for (const [key, def] of Object.entries(UNI19_DIMENSIONS)) {
    total += clamp19(num19(dimensions[key], 50), 0, 100) * def.weight;
  }
  return round19(clamp19(total, 0, 100));
}
function phaseOf19(rec) {
  if (rec.recovery && rec.recovery.active && rec.trend > 0.5) return 'recuperacao';
  if (rec.vitality < 35) return 'crise';
  if (rec.trend < -2 || (rec.vitality < 45 && rec.trend < -0.5)) return 'declinio';
  if (rec.trend > 2) return 'ascensao';
  if (rec.recovery && rec.recovery.active) return 'recuperacao';
  return 'estabilidade';
}
function record19(u, category, civId, title, body, cause) {
  u.history.push({ day: u.day, year: Math.floor(u.day / 360) + 1,
    category, civId: civId || null,
    title: String(title).slice(0, 200),
    body: String(body || '').slice(0, 600),
    cause: String(cause || '').slice(0, 400) });
  if (u.history.length > UNI19_LIMITS.history) {
    u.history.splice(0, u.history.length - UNI19_LIMITS.history);
  }
}

export function ensureUniverse(state, now) {
  if (state.universe && state.universe._v19 === 1 && state.universe.civs) {
    return state.universe;
  }
  ensureWorld(state, now);
  ensureCivilizations(state, now);
  ensureEcosystems(state, now);
  ensureHuman(state, now);
  ensureFuture(state, now);
  const fresh = !state.universe || typeof state.universe !== 'object';
  if (fresh) state.universe = {};
  const u = state.universe;
  u.day = Math.max(0, Math.floor(num19(u.day)));
  u.hourCarry = clamp19(num19(u.hourCarry), 0, 23.99);
  u.lastAt = num19(u.lastAt, now || state.lastTick || 0);
  u.settings = cleanSettings19(u.settings);
  u.civs = u.civs && typeof u.civs === 'object' ? u.civs : {};
  for (const base of NPC_CIVILIZATIONS) {
    const raw = u.civs[base.id] && typeof u.civs[base.id] === 'object'
      ? u.civs[base.id] : {};
    const targets = dimensionTargets19(state, base.id);
    const dimensions = {};
    for (const key of Object.keys(UNI19_DIMENSIONS)) {
      dimensions[key] = clamp19(num19(raw.dimensions
        && raw.dimensions[key], targets[key]), 0, 100);
    }
    const vitality = clamp19(num19(raw.vitality, vitalityOf19(dimensions)),
      0, 100);
    const rec = {
      dimensions, vitality,
      trend: clamp19(num19(raw.trend), -30, 30),
      phase: UNI19_PHASES[raw.phase] ? raw.phase : 'estabilidade',
      peakVitality: clamp19(num19(raw.peakVitality, vitality), 0, 100),
      troughVitality: clamp19(num19(raw.troughVitality, vitality), 0, 100),
      recovery: raw.recovery && typeof raw.recovery === 'object'
        ? { active: !!raw.recovery.active,
          progress: clamp19(num19(raw.recovery.progress), 0, 100),
          startedDay: Math.max(0, Math.floor(num19(raw.recovery.startedDay))),
          funded: clamp19(num19(raw.recovery.funded), 0, 1e12) }
        : { active: false, progress: 0, startedDay: 0, funded: 0 },
      autonomousColonies: clamp19(
        Math.floor(num19(raw.autonomousColonies)), 0, 20),
      migrationNet: Math.round(clamp19(num19(raw.migrationNet), -1e9, 1e9)),
      series: (Array.isArray(raw.series) ? raw.series : [])
        .filter((s) => s && Number.isFinite(Number(s.vitality)))
        .slice(-UNI19_LIMITS.civSeries)
        .map((s) => ({ day: Math.max(0, Math.floor(num19(s.day))),
          vitality: clamp19(num19(s.vitality), 0, 100),
          economia: clamp19(num19(s.economia), 0, 100),
          tecnologia: clamp19(num19(s.tecnologia), 0, 100),
          ambiente: clamp19(num19(s.ambiente), 0, 100) })),
      lastPhaseDay: Math.floor(num19(raw.lastPhaseDay, -10000)),
    };
    rec.phase = phaseOf19(rec);
    u.civs[base.id] = rec;
  }
  u.orgs = u.orgs && typeof u.orgs === 'object' ? u.orgs : {};
  for (const def of UNI19_ORGS) {
    const raw = u.orgs[def.id] && typeof u.orgs[def.id] === 'object'
      ? u.orgs[def.id] : {};
    const program = raw.program && typeof raw.program === 'object'
      ? raw.program : {};
    const resolution = raw.resolution && typeof raw.resolution === 'object'
      ? raw.resolution : null;
    u.orgs[def.id] = {
      playerMember: !!raw.playerMember,
      indicator: clamp19(num19(raw.indicator, 50), 0, 100),
      program: {
        round: Math.max(1, Math.floor(num19(program.round, 1))),
        goal: clamp19(num19(program.goal, 240000), 1000, 1e9),
        progress: clamp19(num19(program.progress), 0, 1e9),
        playerContributed: clamp19(num19(program.playerContributed), 0, 1e12),
        completedRounds: Math.max(0,
          Math.floor(num19(program.completedRounds))),
      },
      resolution: resolution && typeof resolution.title === 'string'
        ? { id: String(resolution.id || `${def.id}-1`).slice(0, 60),
          title: resolution.title.slice(0, 160),
          endsDay: Math.max(0, Math.floor(num19(resolution.endsDay))),
          civVotes: resolution.civVotes
            && typeof resolution.civVotes === 'object'
            ? resolution.civVotes : {},
          playerVote: resolution.playerVote === true
            || resolution.playerVote === false
            ? resolution.playerVote : null,
          result: ['aprovada', 'rejeitada'].includes(resolution.result)
            ? resolution.result : null }
        : null,
      resolutionsDone: Math.max(0, Math.floor(num19(raw.resolutionsDone))),
      history: (Array.isArray(raw.history) ? raw.history : [])
        .filter((h) => h && typeof h.title === 'string')
        .slice(-UNI19_LIMITS.orgHistory),
    };
  }
  u.history = (Array.isArray(u.history) ? u.history : [])
    .filter((h) => h && typeof h.title === 'string'
      && UNI19_HISTORY_CATEGORIES[h.category])
    .slice(-UNI19_LIMITS.history);
  if (!u.history.length) {
    // Fundação registrada a partir do texto real de cada civilização
    // (Fase 9) e da cidade do jogador — história só de eventos reais.
    for (const base of NPC_CIVILIZATIONS) {
      record19(u, 'fundacao', base.id,
        `${base.emoji} Fundação de ${base.name}`, base.history,
        'Registro de fundação da civilização simulada (Fase 9).');
    }
    record19(u, 'fundacao', null,
      `🏙️ Fundação de ${state.cityName || 'sua cidade'}`,
      'Sua civilização entra para a história do universo.',
      'Cidade do jogador no save atual.');
  }
  u.series = (Array.isArray(u.series) ? u.series : [])
    .filter((s) => s && Number.isFinite(Number(s.vitality)))
    .slice(-UNI19_LIMITS.series);
  u.counters = u.counters && typeof u.counters === 'object' ? u.counters : {};
  for (const k of ['emergent', 'votes', 'orgJoins', 'programsCompleted',
    'resolutions', 'recoveries', 'recoveryFunded']) {
    u.counters[k] = Math.max(0, Math.floor(num19(u.counters[k])));
  }
  u.lastEmergent = u.lastEmergent && typeof u.lastEmergent === 'object'
    ? u.lastEmergent : {};
  u.lastResolutionDay = Math.floor(num19(u.lastResolutionDay, -10000));
  u.lastEmergentDay = Math.floor(num19(u.lastEmergentDay, -10000));
  u._v19 = 1;
  return u;
}

function activeCivIds19(u) {
  return NPC_CIVILIZATIONS.slice(0, u.settings.civCount).map((c) => c.id);
}
function civName19(id) {
  const base = NPC_CIVILIZATIONS.find((c) => c.id === id);
  return base ? base.name : id;
}
function weakestStrongest19(rec) {
  const entries = Object.entries(rec.dimensions)
    .sort((a, b) => a[1] - b[1]);
  return { weakest: entries[0], strongest: entries[entries.length - 1] };
}

// Acontecimentos emergentes: interação entre sistemas, causa identificável,
// cooldown por tipo+civilização, efeitos limitados e sem destruição.
function emergentCheck19(state, u) {
  const intensity = u.settings.eventIntensity;
  const ids = activeCivIds19(u);
  const c15 = state.civilizations.civs;
  const ready = (kind, civId) => u.day
    - num19(u.lastEmergent[`${kind}|${civId}`], -10000)
    >= UNI19_LIMITS.emergentCooldownDays;
  // Rotação entre tipos: o mesmo tipo não monopoliza a história.
  const readyGlobal = (kind, days = 360) => Object.entries(u.lastEmergent)
    .every(([key, lastDay]) => !key.startsWith(`${kind}|`)
      || u.day - num19(lastDay, -10000) >= days);
  const fire = (kind, civId, category, title, body, cause) => {
    u.lastEmergent[`${kind}|${civId}`] = u.day;
    u.lastEmergentDay = u.day;
    u.counters.emergent += 1;
    record19(u, category, civId, title, body, cause);
    return { kind, civId, title, cause };
  };
  // 1) Líder comercial: comércio alto e destacado dos demais.
  const byTrade = [...ids].sort((a, b) => num19(c15[b].trade)
    - num19(c15[a].trade));
  if (byTrade.length >= 2 && num19(c15[byTrade[0]].trade) >= 55
      && num19(c15[byTrade[0]].trade) - num19(c15[byTrade[1]].trade) >= 4
      && ready('lider_comercial', byTrade[0])) {
    const id = byTrade[0];
    u.civs[id].dimensions.economia = approach19(
      u.civs[id].dimensions.economia, 100, 0.03 * intensity);
    c15[id].trade = clamp19(num19(c15[id].trade) + 1.5 * intensity, 0, 100);
    return fire('lider_comercial', id, 'emergente',
      `⚓ ${civName19(id)} vira líder comercial do universo`,
      'Rotas, feiras e acordos concentram o comércio nas suas capitais; '
        + 'as demais civilizações ganham um parceiro forte (sem monopólio).',
      `Comércio ${Math.round(c15[id].trade)} contra `
        + `${Math.round(c15[byTrade[1]].trade)} da segunda colocada `
        + '(Fase 15) — interação economia × diplomacia.');
  }
  // 2) Crise ambiental → migração conservada para a região mais saudável.
  const byEnv = [...ids].sort((a, b) => u.civs[a].dimensions.ambiente
    - u.civs[b].dimensions.ambiente);
  if (byEnv.length >= 2 && u.civs[byEnv[0]].dimensions.ambiente <= 38
      && u.civs[byEnv[byEnv.length - 1]].dimensions.ambiente >= 55
      && ready('crise_ambiental', byEnv[0])) {
    const from = byEnv[0]; const to = byEnv[byEnv.length - 1];
    const moved = Math.max(1, Math.floor(
      num19(c15[from].population, 1000000) * 0.004 * intensity));
    c15[from].population = Math.max(1000,
      num19(c15[from].population) - moved);
    c15[to].population = clamp19(num19(c15[to].population) + moved,
      1000, 50000000);
    u.civs[from].migrationNet -= moved;
    u.civs[to].migrationNet += moved;
    u.civs[from].dimensions.populacao = approach19(
      u.civs[from].dimensions.populacao, 0, 0.02 * intensity);
    if (!u.civs[from].recovery.active) {
      u.civs[from].recovery = { active: true, progress: 0,
        startedDay: u.day, funded: 0 };
    }
    return fire('crise_ambiental', from, 'crise',
      `🌡️ Crise ambiental em ${civName19(from)} gera migração`,
      `${moved.toLocaleString('pt-BR')} pessoas (agregado) migram para `
        + `${civName19(to)}; ninguém é apagado e a recuperação começa.`,
      `Ambiente ${Math.round(u.civs[from].dimensions.ambiente)} (Fase 16) `
        + `contra ${Math.round(u.civs[to].dimensions.ambiente)} no destino `
        + '— interação ecossistema × população.');
  }
  // 3) Descoberta transformando a economia.
  for (const id of ids) {
    const fut = state.future.civs[id] || {};
    if (num19(fut.techIndex) >= 38 && u.civs[id].dimensions.tecnologia >= 35
        && ready('descoberta', id) && readyGlobal('descoberta')) {
      u.civs[id].dimensions.economia = approach19(
        u.civs[id].dimensions.economia, 100, 0.04 * intensity);
      c15[id].economy = clamp19(num19(c15[id].economy)
        + 1.2 * intensity, 0, 100);
      return fire('descoberta', id, 'descoberta',
        `🔭 Descoberta de ${civName19(id)} transforma a economia`,
        'A tecnologia do futuro sai do laboratório e reorganiza produção, '
          + 'serviços e empregos (com requalificação, Fase 17/18).',
        `Índice tecnológico do futuro ${Math.round(num19(fut.techIndex))} `
          + '(Fase 18) com tecnologia civilizacional alta — interação '
          + 'ciência × economia × trabalho.');
    }
  }
  // 4) Aliança gerando infraestrutura conjunta.
  for (const a of ids) {
    for (const b of ids) {
      if (a >= b) continue;
      const rel = c15[a].relations && c15[a].relations[b];
      if (rel && num19(rel.score) >= 35
          && u.civs[a].dimensions.administracao < 85
          && ready('alianca_infra', a)) {
        for (const id of [a, b]) {
          u.civs[id].dimensions.administracao = approach19(
            u.civs[id].dimensions.administracao, 100, 0.03 * intensity);
          c15[id].infrastructure = clamp19(
            num19(c15[id].infrastructure) + 1.5 * intensity, 0, 100);
          c15[id].treasury = Math.max(0, num19(c15[id].treasury)
            - Math.min(num19(c15[id].treasury) * 0.01, 20000));
        }
        return fire('alianca_infra', a, 'tratado',
          `🤝 Aliança ${civName19(a)} × ${civName19(b)} vira infraestrutura`,
          'Corredores, energia e logística conjuntos, pagos pelos dois '
            + 'tesouros (1% com teto) — cooperação com custo real.',
          `Relação ${Math.round(num19(rel.score))} (Fases 9/15) — `
            + 'interação diplomacia × administração × economia.');
      }
    }
  }
  // 5) Colônia que se torna autônoma (parceira, nunca destruída).
  for (const id of ids) {
    const colonies = Array.isArray(c15[id].colonies)
      ? c15[id].colonies.length : 0;
    if (colonies > u.civs[id].autonomousColonies
        && u.civs[id].dimensions.tecnologia >= 40
        && ready('colonia_autonoma', id)) {
      u.civs[id].autonomousColonies += 1;
      u.civs[id].dimensions.diplomacia = approach19(
        u.civs[id].dimensions.diplomacia, 100, 0.03 * intensity);
      return fire('colonia_autonoma', id, 'expansao',
        `🛰️ Colônia de ${civName19(id)} torna-se autônoma`,
        'A colônia planetária ganha governo próprio e vira parceira '
          + 'comercial/científica — autonomia negociada, sem ruptura.',
        `${colonies} colônia(s) planetária(s) (Fase 15) com tecnologia `
          + `${Math.round(u.civs[id].dimensions.tecnologia)} — interação `
          + 'espaço × governo × diplomacia.');
    }
  }
  // 6) Centro científico global.
  for (const id of ids) {
    const hum = state.human.civs[id] || {};
    if (num19(hum.education) >= 50
        && u.civs[id].dimensions.tecnologia >= 35
        && ready('centro_cientifico', id) && readyGlobal('centro_cientifico')) {
      u.civs[id].dimensions.tecnologia = approach19(
        u.civs[id].dimensions.tecnologia, 100, 0.03 * intensity);
      c15[id].culture = clamp19(num19(c15[id].culture)
        + 1 * intensity, 0, 100);
      return fire('centro_cientifico', id, 'tecnologia',
        `🎓 ${civName19(id)} vira centro científico do universo`,
        'Universidades e laboratórios abertos atraem pesquisadores de '
          + 'todas as civilizações.',
        `Educação ${Math.round(num19(hum.education))} (Fase 17) com `
          + 'tecnologia alta — interação educação × ciência × cultura.');
    }
  }
  // 7) Tecnologia mudando a sociedade.
  for (const id of ids) {
    const fut = state.future.civs[id] || {};
    if (num19(fut.automation) >= 30 && ready('tecnologia_sociedade', id) && readyGlobal('tecnologia_sociedade')) {
      u.civs[id].dimensions.populacao = approach19(
        u.civs[id].dimensions.populacao,
        num19(fut.laborDisplacement) > 25 ? 35 : 80, 0.03 * intensity);
      return fire('tecnologia_sociedade', id, 'cultura',
        `🤖 Automação muda a sociedade de ${civName19(id)}`,
        num19(fut.laborDisplacement) > 25
          ? 'Deslocamento tecnológico alto pressiona empregos; '
            + 'requalificação vira pauta central.'
          : 'Automação com requalificação libera tempo para cultura, '
            + 'educação e lazer.',
        `Automação ${Math.round(num19(fut.automation))} e deslocamento `
          + `${Math.round(num19(fut.laborDisplacement))} (Fase 18) — `
          + 'interação tecnologia × trabalho × cultura.');
    }
  }
  // 8) Megaprojeto civilizacional (vitalidade e administração altas).
  for (const id of ids) {
    if (u.civs[id].vitality >= 62
        && u.civs[id].dimensions.administracao >= 55
        && ready('megaprojeto', id) && readyGlobal('megaprojeto')) {
      u.civs[id].dimensions.administracao = approach19(
        u.civs[id].dimensions.administracao, 100, 0.02 * intensity);
      return fire('megaprojeto', id, 'megaprojeto',
        `🏗️ ${civName19(id)} conclui um megaprojeto civilizacional`,
        'Obra de escala planetária entregue e registrada na história '
          + 'do universo.',
        `Vitalidade ${Math.round(u.civs[id].vitality)} com administração `
          + `${Math.round(u.civs[id].dimensions.administracao)} — `
          + 'interação economia × administração × tecnologia.');
    }
  }
  return null;
}

function orgIndicator19(state, u, def) {
  const ids = activeCivIds19(u);
  return round19(avg19(ids, (id) => u.civs[id].dimensions[def.dimension]));
}
function startResolution19(state, u, def) {
  const org = u.orgs[def.id];
  const topic = def.topics[org.resolutionsDone % def.topics.length];
  const civVotes = {};
  for (const base of NPC_CIVILIZATIONS) {
    const rec = u.civs[base.id];
    const interest = rec.dimensions[def.dimension]
      + (hash19(`${state.citySeed || ''}|${def.id}|${org.resolutionsDone}|${base.id}`) - 0.5) * 40;
    civVotes[base.id] = interest >= 45;
  }
  org.resolution = { id: `${def.id}-${org.resolutionsDone + 1}`,
    title: topic, endsDay: u.day + UNI19_LIMITS.resolutionDays,
    civVotes, playerVote: null, result: null };
  record19(u, 'organizacao', null,
    `${def.name}: nova resolução em votação`,
    `"${topic}" — 1 voto por membro, peso igual com teto, sem compra de `
      + 'votos. Resultado em 30 dias simulados.',
    `Indicador da organização em ${Math.round(org.indicator)} `
      + `(${UNI19_DIMENSIONS[def.dimension].name}).`);
}
function resolveResolution19(state, u, def) {
  const org = u.orgs[def.id];
  const res = org.resolution;
  if (!res || res.result || u.day < res.endsDay) return;
  const civYes = Object.values(res.civVotes).filter(Boolean).length;
  const civTotal = Object.keys(res.civVotes).length;
  const yes = civYes + (res.playerVote === true ? 1 : 0);
  const total = civTotal + (res.playerVote === null ? 0 : 1);
  res.result = yes * 2 > total ? 'aprovada' : 'rejeitada';
  org.resolutionsDone += 1;
  u.counters.resolutions += 1;
  if (res.result === 'aprovada') {
    for (const id of activeCivIds19(u)) {
      u.civs[id].dimensions[def.dimension] = approach19(
        u.civs[id].dimensions[def.dimension], 100, 0.03);
    }
  }
  org.history.push({ day: u.day, title: res.title, result: res.result,
    yes, total });
  org.history = org.history.slice(-UNI19_LIMITS.orgHistory);
  record19(u, 'tratado', null,
    `${def.name}: resolução ${res.result}`,
    `"${res.title}" — ${yes}/${total} votos a favor `
      + '(peso igual, anti-manipulação).'
      + (res.result === 'aprovada'
        ? ' Efeito aplicado com teto a todas as civilizações.' : ''),
    'Votação das civilizações simuladas por interesse na dimensão '
      + `${UNI19_DIMENSIONS[def.dimension].name}`
      + (res.playerVote === null ? '.' : ' + voto do jogador.'));
}

function stepUniverseDay19(state, u) {
  u.day += 1;
  const ids = activeCivIds19(u);
  const autonomyRate = { baixa: 0.008, media: 0.016, alta: 0.028 }[
    u.settings.aiAutonomy];
  const difficultyShift = { pacifica: 3, normal: 0, desafiadora: -4 }[
    u.settings.difficulty];
  const seed = state.citySeed || state.cityName || 'city-empire';
  for (const id of ids) {
    const rec = u.civs[id];
    const targets = dimensionTargets19(state, id);
    // Ciclo civilizacional determinístico (90 dias): cria ascensões e
    // declínios reais ao longo dos anos sem aleatoriedade escondida.
    const cycle = (hash19(`${seed}|ciclo|${id}|${Math.floor(u.day / 90)}`)
      - 0.5) * 12;
    for (const key of Object.keys(UNI19_DIMENSIONS)) {
      const noise = (hash19(`${seed}|${u.day}|${id}|${key}`) - 0.5) * 0.3;
      rec.dimensions[key] = clamp19(rec.dimensions[key]
        + (clamp19(targets[key] + cycle + difficultyShift, 0, 100)
          - rec.dimensions[key]) * autonomyRate + noise, 0, 100);
    }
    const previous = rec.vitality;
    rec.vitality = vitalityOf19(rec.dimensions);
    rec.peakVitality = Math.max(rec.peakVitality, rec.vitality);
    rec.troughVitality = Math.min(rec.troughVitality, rec.vitality);
    if (u.day % 30 === 0) {
      const past = rec.series.length
        ? rec.series[rec.series.length - 1].vitality : previous;
      rec.trend = round19(clamp19(rec.vitality - past, -30, 30));
      rec.series.push({ day: u.day, vitality: rec.vitality,
        economia: round19(rec.dimensions.economia),
        tecnologia: round19(rec.dimensions.tecnologia),
        ambiente: round19(rec.dimensions.ambiente) });
      rec.series = rec.series.slice(-UNI19_LIMITS.civSeries);
      // Feedback pequeno e limitado à civilização autônoma (Fase 15):
      // vitalidade sustenta aprovação; nunca destrói nem infla.
      const c15 = state.civilizations.civs[id];
      if (c15) {
        c15.approval = approach19(num19(c15.approval, 50),
          rec.vitality, 0.02);
      }
    }
    // Recuperação/reconstrução: declínio/crise abre programa; progresso
    // vem de governo+administração e de ajuda financiada. Sem destruição.
    const phase = phaseOf19(rec);
    if ((phase === 'declinio' || phase === 'crise')
        && rec.vitality < 55 && !rec.recovery.active) {
      rec.recovery = { active: true, progress: 0, startedDay: u.day,
        funded: 0 };
    }
    if (rec.recovery.active) {
      const fundamentals = (rec.dimensions.governo
        + rec.dimensions.administracao) / 2;
      rec.recovery.progress = clamp19(rec.recovery.progress
        + fundamentals / 900 + (rec.trend > 0 ? 0.08 : 0), 0, 100);
      if (rec.recovery.progress >= 100
          || (rec.vitality >= 58 && rec.recovery.progress >= 40)) {
        rec.recovery.active = false;
        rec.recovery.progress = 100;
        u.counters.recoveries += 1;
        const c15 = state.civilizations.civs[id];
        if (c15) {
          c15.approval = clamp19(num19(c15.approval) + 2, 0, 100);
          c15.infrastructure = clamp19(
            num19(c15.infrastructure) + 1.5, 0, 100);
        }
        record19(u, 'recuperacao', id,
          `🛠️ ${civName19(id)} conclui a recuperação`,
          'Reconstrução concluída: instituições e infraestrutura '
            + 'reforçadas, sem perda permanente de progresso.',
          `Governo ${Math.round(rec.dimensions.governo)} e administração `
            + `${Math.round(rec.dimensions.administracao)} sustentaram a `
            + 'reconstrução'
            + (rec.recovery.funded > 0
              ? `, com ajuda financiada de 🪙 ${Math.round(rec.recovery.funded).toLocaleString('pt-BR')}.`
              : '.'));
      }
    }
    const newPhase = phaseOf19(rec);
    if (newPhase !== rec.phase && u.day - rec.lastPhaseDay >= 60) {
      const { weakest, strongest } = weakestStrongest19(rec);
      const category = newPhase === 'ascensao' ? 'ascensao'
        : newPhase === 'declinio' ? 'declinio'
          : newPhase === 'crise' ? 'crise'
            : newPhase === 'recuperacao' ? 'recuperacao' : 'estabilidade';
      record19(u, category, id,
        `${UNI19_PHASES[newPhase].name}: ${civName19(id)}`,
        `Vitalidade ${Math.round(rec.vitality)} (tendência `
          + `${rec.trend >= 0 ? '+' : ''}${rec.trend} em 30 dias).`,
        `Dimensão mais forte: ${UNI19_DIMENSIONS[strongest[0]].name} `
          + `${Math.round(strongest[1])}; mais fraca: `
          + `${UNI19_DIMENSIONS[weakest[0]].name} `
          + `${Math.round(weakest[1])} — causa identificável nas fontes `
          + 'das Fases 15–18.');
      rec.lastPhaseDay = u.day;
    }
    rec.phase = newPhase;
  }
  // Organizações: indicador, programa coletivo e resoluções.
  for (const def of UNI19_ORGS) {
    const org = u.orgs[def.id];
    org.indicator = orgIndicator19(state, u, def);
    if (u.day % 30 === 0) {
      // Civilizações contribuem dos próprios tesouros (teto mensal).
      let contributed = 0;
      for (const id of ids) {
        const c15 = state.civilizations.civs[id];
        const amount = Math.min(
          Math.floor(num19(c15.treasury) * 0.004), 2500);
        if (amount > 0) {
          c15.treasury = Math.max(0, num19(c15.treasury) - amount);
          contributed += amount;
        }
      }
      org.program.progress = clamp19(org.program.progress + contributed,
        0, 1e9);
      if (org.program.progress >= org.program.goal) {
        org.program.completedRounds += 1;
        u.counters.programsCompleted += 1;
        for (const id of ids) {
          u.civs[id].dimensions[def.dimension] = approach19(
            u.civs[id].dimensions[def.dimension], 100, 0.04);
        }
        record19(u, 'organizacao', null,
          `${def.name}: programa concluído`,
          `"${def.programTitle}" (rodada ${org.program.round}) atingiu `
            + `🪙 ${Math.round(org.program.goal).toLocaleString('pt-BR')} `
            + 'com contribuições das civilizações'
            + (org.program.playerContributed > 0
              ? ` e 🪙 ${Math.round(org.program.playerContributed).toLocaleString('pt-BR')} suas.` : '.'),
          `Indicador ${UNI19_DIMENSIONS[def.dimension].name} em `
            + `${Math.round(org.indicator)}; efeito aplicado com teto.`);
        org.program.round += 1;
        org.program.goal = Math.round(org.program.goal * 1.3);
        org.program.progress = 0;
        org.program.playerContributed = 0;
      }
    }
    resolveResolution19(state, u, def);
  }
  // Nova resolução periódica (uma organização por vez, rotativa).
  if (u.day - u.lastResolutionDay >= 180) {
    const def = UNI19_ORGS[Math.floor(u.day / 180) % UNI19_ORGS.length];
    if (!u.orgs[def.id].resolution || u.orgs[def.id].resolution.result) {
      startResolution19(state, u, def);
      u.lastResolutionDay = u.day;
    }
  }
  // Acontecimentos emergentes espaçados conforme a frequência escolhida.
  const interval = { baixa: 30, normal: 15, alta: 7 }[
    u.settings.eventFrequency];
  const spacing = { baixa: 120, normal: 60, alta: 30 }[
    u.settings.eventFrequency];
  if (u.day % interval === 0 && u.day - u.lastEmergentDay >= spacing) {
    emergentCheck19(state, u);
  }
  // Série do universo (centro de informações / comparação de períodos).
  if (u.day % 30 === 0) {
    const vitalities = ids.map((id) => u.civs[id].vitality);
    u.series.push({ day: u.day,
      vitality: round19(avg19(ids, (id) => u.civs[id].vitality)),
      population: Math.round(ids.reduce((s, id) => s
        + num19(state.civilizations.civs[id].population), 0)),
      economia: round19(avg19(ids, (id) => u.civs[id].dimensions.economia)),
      tecnologia: round19(avg19(ids,
        (id) => u.civs[id].dimensions.tecnologia)),
      ambiente: round19(avg19(ids, (id) => u.civs[id].dimensions.ambiente)),
      inequality: round19(Math.max(...vitalities)
        - Math.min(...vitalities)) });
    u.series = u.series.slice(-UNI19_LIMITS.series);
  }
}

export function universeStepDays(state, days, now) {
  const u = ensureUniverse(state, now);
  const total = clamp19(Math.floor(num19(days)), 0, 36500);
  for (let i = 0; i < total; i++) stepUniverseDay19(state, u);
  return u;
}
export function universeEmpireTick(state, dtMin, now) {
  if (dtMin <= 0) return;
  const u = ensureUniverse(state, now);
  // Velocidade é só do espelho local (integridade competitiva).
  u.hourCarry += (dtMin / 60) * u.settings.simSpeed;
  const days = Math.floor(u.hourCarry / 24);
  if (days <= 0) return;
  u.hourCarry -= days * 24;
  universeStepDays(state, Math.min(days, 31), now);
  u.lastAt = now || u.lastAt;
}
export function universeOffline(state, offlineResult, now) {
  const u = ensureUniverse(state, now);
  const effectiveMs = offlineResult ? num19(offlineResult.effectiveMs) : 0;
  u.hourCarry += Math.min(8, effectiveMs / 3600000);
  const days = Math.min(1, Math.floor(u.hourCarry / 24));
  if (days > 0) {
    u.hourCarry -= days * 24;
    universeStepDays(state, days, now);
  }
  const lines = [];
  if (effectiveMs > 60000) {
    lines.push('🌌 Universo vivo: civilizações evoluíram dentro do teto '
      + 'offline de 8h (história e organizações incluídas).');
  }
  const recovering = NPC_CIVILIZATIONS
    .filter((c) => u.civs[c.id].recovery.active)
    .map((c) => c.name);
  if (recovering.length) {
    lines.push(`🛠️ Em recuperação/reconstrução: ${recovering.join(', ')} `
      + '(sem destruição permanente).');
  }
  return lines;
}

// ---------- ações do jogador (locais, com custo real) ----------
export function setUniverseSettings(state, patch, now) {
  const u = ensureUniverse(state, now);
  u.settings = cleanSettings19(patch || {}, u.settings);
  return { ok: true, settings: { ...u.settings },
    integrityNote: UNI19_INTEGRITY_NOTE };
}
export function fundUniverseRecovery(state, civId, coins, now) {
  const u = ensureUniverse(state, now);
  const rec = u.civs[civId];
  if (!rec) return { ok: false, error: 'Civilização não encontrada.' };
  const amount = Math.floor(num19(coins));
  if (amount < 1000) return { ok: false, error: 'Ajuda mínima de 🪙 1.000.' };
  if (state.coins < amount) return { ok: false, error: 'Moedas insuficientes.' };
  state.coins -= amount;
  addLedger(state, 'universe', `Ajuda de recuperação: ${civName19(civId)}`,
    -amount, 0, now);
  if (!rec.recovery.active) {
    rec.recovery = { active: true, progress: 0, startedDay: u.day,
      funded: 0 };
  }
  rec.recovery.funded += amount;
  rec.recovery.progress = clamp19(rec.recovery.progress
    + Math.min(25, amount / 4000), 0, 100);
  u.counters.recoveryFunded += amount;
  const c15 = state.civilizations.civs[civId];
  if (c15) c15.treasury = clamp19(num19(c15.treasury) + amount * 0.8,
    0, 50000000);
  record19(u, 'recuperacao', civId,
    `🕊️ Ajuda de recuperação para ${civName19(civId)}`,
    `Você financiou 🪙 ${amount.toLocaleString('pt-BR')} de reconstrução `
      + '(80% chega ao tesouro; o resto é custo logístico declarado).',
    'Decisão do jogador; efeito limitado e registrado.');
  return { ok: true, amount, progress: round19(rec.recovery.progress) };
}
export function joinUniverseOrg(state, orgId, now) {
  const u = ensureUniverse(state, now);
  const def = uni19OrgDef(orgId);
  if (!def) return { ok: false, error: 'Organização não encontrada.' };
  if (u.orgs[orgId].playerMember) {
    return { ok: false, error: 'Você já é membro desta organização.' };
  }
  u.orgs[orgId].playerMember = true;
  u.counters.orgJoins += 1;
  record19(u, 'organizacao', null, `${def.name}: sua civilização aderiu`,
    'Adesão registrada; você passa a votar e a contribuir nos programas.',
    'Decisão do jogador.');
  return { ok: true };
}
export function leaveUniverseOrg(state, orgId, now) {
  const u = ensureUniverse(state, now);
  if (!uni19OrgDef(orgId)) {
    return { ok: false, error: 'Organização não encontrada.' };
  }
  if (!u.orgs[orgId].playerMember) {
    return { ok: false, error: 'Você não é membro desta organização.' };
  }
  u.orgs[orgId].playerMember = false;
  return { ok: true, note: 'Contribuições já feitas permanecem no programa (sem reembolso), como declarado.' };
}
export function contributeUniverseProgram(state, orgId, coins, now) {
  const u = ensureUniverse(state, now);
  const def = uni19OrgDef(orgId);
  if (!def) return { ok: false, error: 'Organização não encontrada.' };
  const org = u.orgs[orgId];
  if (!org.playerMember) {
    return { ok: false, error: 'Adira à organização antes de contribuir.' };
  }
  const amount = Math.floor(num19(coins));
  if (amount < 500) return { ok: false, error: 'Contribuição mínima de 🪙 500.' };
  if (state.coins < amount) return { ok: false, error: 'Moedas insuficientes.' };
  state.coins -= amount;
  addLedger(state, 'universe', `Programa: ${def.programTitle}`, -amount, 0, now);
  org.program.progress = clamp19(org.program.progress + amount, 0, 1e9);
  org.program.playerContributed += amount;
  return { ok: true, amount,
    progressPct: round19(clamp19(
      org.program.progress / org.program.goal * 100, 0, 100)) };
}
export function voteUniverseResolution(state, orgId, approve, now) {
  const u = ensureUniverse(state, now);
  const def = uni19OrgDef(orgId);
  if (!def) return { ok: false, error: 'Organização não encontrada.' };
  const org = u.orgs[orgId];
  if (!org.playerMember) {
    return { ok: false, error: 'Só membros votam nesta organização.' };
  }
  const res = org.resolution;
  if (!res || res.result) {
    return { ok: false, error: 'Nenhuma resolução aberta nesta organização.' };
  }
  if (res.playerVote !== null) {
    return { ok: false,
      error: 'Você já votou nesta resolução (1 voto por membro, sem troca).' };
  }
  res.playerVote = !!approve;
  u.counters.votes += 1;
  return { ok: true, vote: res.playerVote,
    note: 'Peso igual ao de cada civilização (teto anti-manipulação); resultado ao fim do prazo.' };
}

// ---------- inteligência estratégica global ----------
export function universeIntelligence(state, now) {
  const u = ensureUniverse(state, now);
  const ids = activeCivIds19(u);
  const c15 = state.civilizations.civs;
  const vitalities = ids.map((id) => u.civs[id].vitality);
  const inequality = round19(Math.max(...vitalities)
    - Math.min(...vitalities));
  const crises = ids.filter((id) => ['crise', 'declinio']
    .includes(u.civs[id].phase))
    .map((id) => ({ civId: id, name: civName19(id),
      phase: u.civs[id].phase, vitality: u.civs[id].vitality,
      weakest: UNI19_DIMENSIONS[weakestStrongest19(u.civs[id]).weakest[0]].name }));
  const totalResources = ids.reduce((s, id) => s
    + num19(c15[id].resources) * num19(c15[id].population), 0);
  const concentration = ids.map((id) => ({ civId: id, name: civName19(id),
    sharePct: totalResources > 0 ? round19(num19(c15[id].resources)
      * num19(c15[id].population) / totalResources * 100) : 0 }))
    .sort((a, b) => b.sharePct - a.sharePct);
  const envSpread = round19(Math.max(...ids.map(
    (id) => u.civs[id].dimensions.ambiente))
    - Math.min(...ids.map((id) => u.civs[id].dimensions.ambiente)));
  const disputes = [];
  for (const a of ids) {
    for (const b of ids) {
      if (a >= b) continue;
      const rel = c15[a].relations && c15[a].relations[b];
      if (rel && num19(rel.score) <= -30) {
        disputes.push({ a, b, aName: civName19(a), bName: civName19(b),
          score: Math.round(num19(rel.score)) });
      }
    }
  }
  const opportunities = [];
  for (const id of ids) {
    const stocks = c15[id].stocks || {};
    const foodNeed = num19(c15[id].population, 1000000) / 1000 * 2.5;
    if (num19(stocks.alimentos) < foodNeed) {
      opportunities.push({ kind: 'exportar_alimentos', civId: id,
        title: `🌾 Exportar alimentos para ${civName19(id)}`,
        reason: `Estoque de alimentos ${Math.round(num19(stocks.alimentos)).toLocaleString('pt-BR')} `
          + `abaixo da necessidade estimada ${Math.round(foodNeed).toLocaleString('pt-BR')} (Fase 15).` });
    }
    if (u.civs[id].recovery.active) {
      opportunities.push({ kind: 'ajuda_recuperacao', civId: id,
        title: `🛠️ Financiar a recuperação de ${civName19(id)}`,
        reason: `Fase ${UNI19_PHASES[u.civs[id].phase].name}, vitalidade `
          + `${Math.round(u.civs[id].vitality)}; ajuda acelera a reconstrução e fica na história.` });
    }
    if (u.civs[id].dimensions.tecnologia >= 60) {
      opportunities.push({ kind: 'parceria_cientifica', civId: id,
        title: `🔬 Parceria científica com ${civName19(id)}`,
        reason: `Tecnologia ${Math.round(u.civs[id].dimensions.tecnologia)} `
          + '— projetos conjuntos das Fases 15/18 rendem mais com parceiro avançado.' });
    }
  }
  const techLeader = [...ids].sort((a, b) => u.civs[b].dimensions.tecnologia
    - u.civs[a].dimensions.tecnologia)[0];
  const systemicRisks = [];
  const indebted = ids.filter((id) => num19(c15[id].debt)
    > num19(c15[id].treasury) * 0.8 && num19(c15[id].debt) > 10000);
  if (indebted.length) {
    systemicRisks.push(`💳 Dívida alta em ${indebted.map(civName19).join(', ')} `
      + '(dívida > 80% do tesouro) — risco de contração regional.');
  }
  if (envSpread >= 35) {
    systemicRisks.push(`🌡️ Desequilíbrio ambiental de ${envSpread} pontos `
      + 'entre a região mais saudável e a mais degradada — migração provável.');
  }
  if (inequality >= 30) {
    systemicRisks.push(`⚖️ Desigualdade de vitalidade de ${inequality} pontos `
      + '— programas das organizações globais reduzem a distância.');
  }
  if (!systemicRisks.length) {
    systemicRisks.push('Nenhum risco sistêmico grave detectado pelas regras atuais.');
  }
  return { inequality, crises, concentration, envSpread, disputes,
    opportunities: opportunities.slice(0, 8),
    techTrend: { leader: civName19(techLeader),
      leaderTech: round19(u.civs[techLeader].dimensions.tecnologia),
      averageTech: round19(avg19(ids,
        (id) => u.civs[id].dimensions.tecnologia)) },
    systemicRisks,
    note: 'Inteligência por regras determinísticas sobre dados públicos da '
      + 'simulação (sem espionagem, sem API externa).' };
}

// ---------- linha do tempo / centro de informações ----------
export function universeTimeline(state, filters = {}, now) {
  const u = ensureUniverse(state, now);
  const { category = null, civId = null, query = '',
    fromYear = null, toYear = null } = filters || {};
  const q = String(query || '').trim().toLowerCase();
  return [...u.history].reverse().filter((h) => {
    if (category && h.category !== category) return false;
    if (civId && h.civId !== civId) return false;
    if (fromYear !== null && h.year < fromYear) return false;
    if (toYear !== null && h.year > toYear) return false;
    if (q && !`${h.title} ${h.body} ${h.cause}`.toLowerCase().includes(q)) {
      return false;
    }
    return true;
  });
}
export function universeCompare(state, daysAgo = 360, now) {
  const u = ensureUniverse(state, now);
  if (u.series.length < 2) {
    return { ok: false,
      note: 'Ainda não há série suficiente (snapshots a cada 30 dias simulados).' };
  }
  const latest = u.series[u.series.length - 1];
  const targetDay = latest.day - Math.max(30, Math.floor(num19(daysAgo, 360)));
  const past = [...u.series].reverse()
    .find((s) => s.day <= targetDay) || u.series[0];
  const delta = (key) => round19(num19(latest[key]) - num19(past[key]));
  return { ok: true, fromDay: past.day, toDay: latest.day,
    fromYear: Math.floor(past.day / 360) + 1,
    toYear: Math.floor(latest.day / 360) + 1,
    vitality: { from: past.vitality, to: latest.vitality,
      delta: delta('vitality') },
    population: { from: past.population, to: latest.population,
      delta: delta('population') },
    economia: { from: past.economia, to: latest.economia,
      delta: delta('economia') },
    tecnologia: { from: past.tecnologia, to: latest.tecnologia,
      delta: delta('tecnologia') },
    ambiente: { from: past.ambiente, to: latest.ambiente,
      delta: delta('ambiente') },
    inequality: { from: past.inequality, to: latest.inequality,
      delta: delta('inequality') } };
}

// Auditoria de integração (item 10 da fase): cada sistema existente é
// conferido de verdade no estado; nada é declarado conectado sem campo.
export function universeIntegrationCheck(state, now) {
  const u = ensureUniverse(state, now);
  const finite = (v) => Number.isFinite(Number(v));
  const civs = Object.values(state.civilizations.civs || {});
  const checks = [
    ['civilizacoes_autonomas', '👑 Civilizações autônomas (Fase 15)',
      civs.length === 6 && civs.every((c) => finite(c.treasury)
        && finite(c.population))],
    ['ia_assistente', '🤖 IA/assistente determinístico (Fase 8)',
      !!(state.intel && state.intel.automation)],
    ['economia', '💰 Economia (moedas/tesouros/estoques)',
      finite(state.coins) && civs.every((c) => Object.values(c.stocks || {})
        .every((v) => finite(v) && v >= 0))],
    ['populacao', '👥 População agregada',
      civs.every((c) => c.population > 0 && c.society)],
    ['cultura_sociedade', '🎭 Cultura/sociedade (Fases 9/17)',
      !!(state.human && state.human.civs
        && Object.keys(state.human.civs).length === 6)],
    ['governo', '🏛️ Governo/lideranças',
      civs.every((c) => Array.isArray(c.leaders) && c.leaders.length > 0)],
    ['diplomacia', '🤝 Diplomacia/relações',
      civs.every((c) => c.relations
        && Object.keys(c.relations).length === 5)],
    ['ecossistemas', '🌿 Ecossistemas (Fase 16)',
      !!(state.ecosystems && state.ecosystems.regions
        && Object.keys(state.ecosystems.regions).length >= 7)],
    ['biodiversidade', '🦋 Biodiversidade por região',
      Object.values(state.ecosystems.regions || {})
        .every((r) => finite(r.biodiversity))],
    ['ciencia_eras', '🔬 Ciência/eras (Fase 9)',
      !!(state.world && state.world.science
        && finite(state.world.eraIndex))],
    ['tecnologia_futuro', '🚀 Tecnologias do futuro (Fase 18)',
      !!(state.future && state.future.civs
        && Object.keys(state.future.civs).length === 6)],
    ['espaco', '🛰️ Espaço/colônias (Fase 13)',
      !!(state.space && Array.isArray(state.space.colonies))],
    ['megaconstrucoes', '🌌 Megaconstruções cósmicas (Fase 14)',
      !!(state.cosmos && Array.isArray(state.cosmos.megaprojects))],
    ['historia', '📜 História do universo (Fase 19)',
      u.history.length >= 7],
    ['organizacoes', '🌐 Organizações globais (Fase 19)',
      Object.keys(u.orgs).length === UNI19_ORGS.length],
    ['save', '💾 Save aditivo (_v19, sem apagar campos)',
      u._v19 === 1 && !!state.world && !!state.civilizations],
  ];
  return checks.map(([id, name, ok]) => ({ id, name, ok: !!ok,
    note: ok ? 'conectado e finito' : 'verificar: campo ausente/inválido' }));
}

export function universePanel(state, now) {
  const u = ensureUniverse(state, now);
  const ids = activeCivIds19(u);
  const civs = NPC_CIVILIZATIONS.map((base) => {
    const rec = u.civs[base.id];
    const c15 = state.civilizations.civs[base.id] || {};
    const { weakest, strongest } = weakestStrongest19(rec);
    return { id: base.id, name: base.name, emoji: base.emoji,
      capital: base.capital, simulated: true,
      active: ids.includes(base.id),
      population: Math.round(num19(c15.population)),
      cities: Array.isArray(c15.cities) ? c15.cities.length : 0,
      colonies: Array.isArray(c15.colonies) ? c15.colonies.length : 0,
      autonomousColonies: rec.autonomousColonies,
      dimensions: { ...rec.dimensions }, vitality: rec.vitality,
      trend: rec.trend, phase: rec.phase,
      phaseName: UNI19_PHASES[rec.phase].name,
      peakVitality: rec.peakVitality, troughVitality: rec.troughVitality,
      recovery: { ...rec.recovery }, migrationNet: rec.migrationNet,
      weakest: { key: weakest[0],
        name: UNI19_DIMENSIONS[weakest[0]].name,
        value: round19(weakest[1]) },
      strongest: { key: strongest[0],
        name: UNI19_DIMENSIONS[strongest[0]].name,
        value: round19(strongest[1]) },
      achievements: u.history.filter((h) => h.civId === base.id).length,
      series: rec.series };
  });
  const ranking = (key, fn) => [...civs]
    .sort((a, b) => fn(b) - fn(a))
    .map((c, i) => ({ position: i + 1, civId: c.id, name: c.name,
      value: round19(fn(c)) }));
  return {
    day: u.day, year: Math.floor(u.day / 360) + 1,
    honestyNote: 'Universo vivo simulado offline por regras '
      + 'determinísticas (sem API externa), consolidando as Fases 8–18 '
      + 'sem duplicar sistemas. Civilizações são SIMULADAS; com servidor, '
      + 'a fonte autoritativa é /api/universe. Hoje há ~zero jogadores '
      + 'reais. Declínio tem recuperação — nada é destruído '
      + 'permanentemente.',
    settings: { ...u.settings }, settingsCatalog: UNI19_SETTINGS,
    integrityNote: UNI19_INTEGRITY_NOTE,
    dimensionsCatalog: UNI19_DIMENSIONS, phasesCatalog: UNI19_PHASES,
    historyCategories: UNI19_HISTORY_CATEGORIES,
    civs,
    global: {
      vitality: round19(avg19(ids, (id) => u.civs[id].vitality)),
      population: Math.round(ids.reduce((s, id) => s
        + num19(state.civilizations.civs[id].population), 0)),
      eraName: state.future && state.future.highestEra >= 9
        ? 'Era além da Futurista Avançada (Fase 18)'
        : (WORLD_ERAS[state.world.eraIndex] || WORLD_ERAS[0]).name,
      activeCivs: ids.length,
    },
    intelligence: universeIntelligence(state, now),
    organizations: UNI19_ORGS.map((def) => ({ ...def,
      ...u.orgs[def.id],
      dimensionName: UNI19_DIMENSIONS[def.dimension].name,
      programProgressPct: round19(clamp19(
        u.orgs[def.id].program.progress
        / u.orgs[def.id].program.goal * 100, 0, 100)),
      antiManipulation: '1 voto por membro, peso igual com teto, sem '
        + 'compra de votos, voto registrado e sem troca.' })),
    timeline: universeTimeline(state, {}, now).slice(0, 60),
    historyCount: u.history.length,
    rankings: {
      vitalidade: ranking('vitalidade', (c) => c.vitality),
      historico: ranking('historico', (c) => c.peakVitality),
      populacao: ranking('populacao', (c) => c.population),
      economia: ranking('economia', (c) => c.dimensions.economia),
      tecnologia: ranking('tecnologia', (c) => c.dimensions.tecnologia),
      ambiente: ranking('ambiente', (c) => c.dimensions.ambiente),
      diplomacia: ranking('diplomacia', (c) => c.dimensions.diplomacia),
      conquistas: ranking('conquistas', (c) => c.achievements),
    },
    series: u.series,
    comparison: universeCompare(state, 360, now),
    integration: universeIntegrationCheck(state, now),
    counters: { ...u.counters },
  };
}
export function universeMetric(state, metric, now) {
  const u = ensureUniverse(state, now);
  if (metric === 'uni19Emergent') return u.counters.emergent;
  if (metric === 'uni19History') return u.history.length;
  if (metric === 'uni19Orgs') {
    return Object.values(u.orgs).filter((o) => o.playerMember).length;
  }
  if (metric === 'uni19Votes') return u.counters.votes;
  if (metric === 'uni19Vitality') {
    return Math.floor(avg19(activeCivIds19(u),
      (id) => u.civs[id].vitality));
  }
  if (metric === 'uni19Recoveries') return u.counters.recoveries;
  return 0;
}
