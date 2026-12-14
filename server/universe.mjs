// City Empire — Fase 19: universo vivo, história dinâmica e simulação
// civilizacional avançada (servidor autoritativo).
//
// Consolida, sem duplicar, o mundo vivo existente (Fase 10), as
// civilizações autônomas (Fase 15), os ecossistemas (Fase 16), a
// sociedade/cultura (Fase 17) e as tecnologias do futuro (Fase 18) numa
// camada civilizacional única que evolui na ausência de jogadores dentro
// dos limites da infraestrutura (tick preguiçoso em lote, máx. 720 dias
// por chamada — ver world.mjs): 8 dimensões por civilização derivadas das
// fontes reais, vitalidade, fases históricas (ascensão/estabilidade/
// declínio/crise/recuperação) com causas, acontecimentos emergentes da
// interação entre sistemas, história completa consultável, inteligência
// estratégica global, organizações globais com programas/resoluções e
// votação anti-manipulação, e centro de informações com rankings e
// comparação entre períodos. O estado vive no world_state (campo aditivo
// state.universe19, migração na leitura); programas/votos do jogador
// vivem nas tabelas uni_* (migração v15 aditiva).
//
// Princípios inegociáveis:
//  - determinístico por regras (RNG semeado por seed+dia), sem API
//    externa; AGREGADO por ciclos — nunca habitante a habitante;
//  - sem destruição permanente: declínio/crise têm recuperação e
//    reconstrução; migração é conservada; nenhum progresso é apagado;
//  - multiplayer seguro: programas coletivos com escrow da cidade
//    sincronizada validada, idempotência com fingerprint e mutex (padrão
//    das Fases 11–18); votação com 1 voto por membro, peso igual com
//    teto e registro único no banco (anti-manipulação);
//  - personalização do jogador é guardada por usuário mas NUNCA aplicada
//    ao mundo compartilhado nem gera vantagem competitiva;
//  - ~zero jogadores reais declarado; civilizações são simuladas.
import { audit, notify } from './db.mjs';
import { validateSave } from './validate.mjs';
import { checkMessage, FILTER_REASON_TEXT } from './ops.mjs';

export const UNI_DIMENSIONS = {
  economia: { name: '💰 Economia', weight: 0.18 },
  governo: { name: '🏛️ Governo', weight: 0.13 },
  populacao: { name: '👥 População', weight: 0.14 },
  ambiente: { name: '🌿 Ambiente', weight: 0.12 },
  tecnologia: { name: '🔬 Tecnologia', weight: 0.15 },
  diplomacia: { name: '🤝 Diplomacia', weight: 0.09 },
  recursos: { name: '⛏️ Recursos', weight: 0.09 },
  administracao: { name: '🧭 Administração', weight: 0.10 },
};
export const UNI_PHASES = {
  ascensao: '📈 Ascensão', estabilidade: '⚖️ Estabilidade',
  declinio: '📉 Declínio', crise: '⚠️ Crise',
  recuperacao: '🛠️ Recuperação',
};
export const UNI_HISTORY_CATEGORIES = {
  fundacao: '🏛️ Fundação', ascensao: '📈 Ascensão',
  declinio: '📉 Declínio', tecnologia: '🔬 Revolução tecnológica',
  cultura: '🎭 Cultura', crise: '⚠️ Crise', descoberta: '🔭 Descoberta',
  expansao: '🗺️ Expansão', tratado: '📜 Tratado',
  megaprojeto: '🏗️ Megaprojeto', recuperacao: '🛠️ Recuperação',
  organizacao: '🌐 Organização global',
  emergente: '✨ Acontecimento emergente',
  estabilidade: '⚖️ Estabilidade',
};
export const UNI_ORGS = [
  { id: 'assembleia', name: '🏛️ Assembleia das Civilizações',
    dimension: 'diplomacia',
    desc: 'Assembleia geral: tratados, regulamentações e mediação de disputas.',
    programKind: 'mediacao', programTitle: 'Programa de mediação e tratados',
    topics: ['Tratado de não interferência comercial',
      'Regulamentação de rotas compartilhadas',
      'Pacto de transparência de indicadores'] },
  { id: 'conselho_cientifico', name: '🔬 Conselho Científico Global',
    dimension: 'tecnologia',
    desc: 'Projetos científicos conjuntos e cooperação de pesquisa.',
    programKind: 'ciencia', programTitle: 'Programa científico conjunto',
    topics: ['Ciência aberta entre civilizações',
      'Rede global de observatórios', 'Intercâmbio de pesquisadores'] },
  { id: 'programa_ambiental', name: '🌿 Programa Ambiental Planetário',
    dimension: 'ambiente',
    desc: 'Programas ambientais e proteção da biodiversidade.',
    programKind: 'ambiente', programTitle: 'Programa de restauração planetária',
    topics: ['Meta global de biodiversidade',
      'Fundo de resposta a crises ambientais',
      'Corredores ecológicos entre regiões'] },
  { id: 'camara_comercio', name: '⚓ Câmara de Comércio Universal',
    dimension: 'economia',
    desc: 'Acordos comerciais e indicadores de concentração de recursos.',
    programKind: 'comercio', programTitle: 'Programa de rotas comerciais justas',
    topics: ['Acordo de tarifas justas',
      'Transparência de estoques estratégicos',
      'Corredores comerciais prioritários'] },
  { id: 'fundo_humanitario', name: '🕊️ Fundo Humanitário Fictício',
    dimension: 'populacao',
    desc: 'Ajuda humanitária fictícia (só dentro do jogo) e reconstrução.',
    programKind: 'ajuda', programTitle: 'Programa de ajuda e reconstrução',
    topics: ['Ajuda emergencial a regiões em crise',
      'Acolhimento de migrantes ambientais',
      'Reconstrução de infraestrutura básica'] },
];
export const uniOrgDef = (id) => UNI_ORGS.find((o) => o.id === id) || null;
export const UNI_LIMITS = { history: 400, series: 60, civSeries: 36,
  orgHistory: 30, emergentCooldownDays: 720, resolutionDays: 30 };
export const UNI_SETTINGS_OPTIONS = {
  simSpeed: [0.5, 1, 2, 4], civCount: [3, 4, 5, 6],
  difficulty: ['pacifica', 'normal', 'desafiadora'],
  eventIntensity: [0.5, 1, 1.5, 2],
  economicComplexity: ['simples', 'normal', 'complexa'],
  eventFrequency: ['baixa', 'normal', 'alta'],
  aiAutonomy: ['baixa', 'media', 'alta'],
};
export const UNI_INTEGRITY_NOTE = 'Personalização é apenas local: não '
  + 'altera o mundo compartilhado, não muda preços/recompensas do servidor '
  + 'e não dá vantagem competitiva no multiplayer. O servidor guarda a '
  + 'preferência, mas nunca a aplica ao mundo vivo.';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo,
  Number.isFinite(Number(v)) ? Number(v) : lo));
const num = (v, f = 0) => (Number.isFinite(Number(v)) ? Number(v) : f);
const round2 = (v) => Math.round(v * 100) / 100;
const approach = (current, target, rate) => clamp(
  current + (clamp(target, 0, 100) - current) * clamp(rate, 0, 1), 0, 100);
const avg = (rows, fn) => (rows.length
  ? rows.reduce((s, r) => s + fn(r), 0) / rows.length : 0);
function hashSeed(text) {
  let h = 2166136261; const s = String(text || '');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i); h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967296;
}
export function cleanUniSettings(raw) {
  const out = { simSpeed: 1, civCount: 6, difficulty: 'normal',
    eventIntensity: 1, economicComplexity: 'normal',
    eventFrequency: 'normal', aiAutonomy: 'media' };
  if (!raw || typeof raw !== 'object') return out;
  for (const [key, options] of Object.entries(UNI_SETTINGS_OPTIONS)) {
    if (options.includes(raw[key])) out[key] = raw[key];
  }
  return out;
}

function dimensionTargets(state, civ) {
  const eco = (state.ecosystems && state.ecosystems.regions
    && state.ecosystems.regions[civ.id]) || {};
  const hum = (state.humanDev && state.humanDev.civs
    && state.humanDev.civs[civ.id]) || {};
  const fut = (state.futureTech && state.futureTech.civs
    && state.futureTech.civs[civ.id]) || {};
  const treasury = num(civ.treasury);
  const debt = num(civ.debt);
  const debtHealth = treasury + debt > 0
    ? clamp(100 - (debt / (treasury + debt)) * 160, 0, 100) : 70;
  const rels = (state.relations || [])
    .filter((r) => r.a === civ.id || r.b === civ.id);
  const diplomacy = rels.length
    ? clamp(avg(rels, (r) => (num(r.score) + 100) / 2)
      + rels.reduce((s, r) => s + (Array.isArray(r.treaties)
        ? r.treaties.length : 0), 0) * 1.5, 0, 100) : 50;
  const stocks = Object.values(civ.stocks || {});
  const stockAdequacy = stocks.length
    ? clamp(avg(stocks, (v) => clamp(num(v)
      / Math.max(1, num(civ.population, 1000000) / 1000 * 4) * 100,
    0, 100)), 0, 100) : 50;
  const society = civ.society || {};
  return {
    economia: clamp(num(civ.economy, 50) * 0.55 + num(civ.trade, 50) * 0.25
      + debtHealth * 0.20, 0, 100),
    governo: clamp(num(civ.approval, 50) * 0.55
      + num(civ.reputation, 50) * 0.25 + debtHealth * 0.20, 0, 100),
    populacao: clamp(num(society.qol, num(hum.wellbeing, 55)) * 0.35
      + num(society.employment, 65) * 0.30
      + num(hum.health, num(society.health, 55)) * 0.35, 0, 100),
    ambiente: clamp(num(eco.health, 55) * 0.7
      + num(state.environment && state.environment.biodiversity, 60) * 0.3,
    0, 100),
    tecnologia: clamp(num(fut.techIndex, num(civ.technology, 40)) * 0.6
      + num(civ.technology, 40) * 0.4, 0, 100),
    diplomacia: diplomacy,
    recursos: clamp(num(civ.resources, 50) * 0.6
      + stockAdequacy * 0.4, 0, 100),
    administracao: clamp(num(civ.infrastructure, 50) * 0.5
      + num(civ.approval, 50) * 0.25 + debtHealth * 0.25, 0, 100),
  };
}
function vitalityOf(dimensions) {
  let total = 0;
  for (const [key, def] of Object.entries(UNI_DIMENSIONS)) {
    total += clamp(num(dimensions[key], 50), 0, 100) * def.weight;
  }
  return round2(clamp(total, 0, 100));
}
function phaseOf(rec) {
  if (rec.recovery && rec.recovery.active && rec.trend > 0.5) {
    return 'recuperacao';
  }
  if (rec.vitality < 35) return 'crise';
  if (rec.trend < -2 || (rec.vitality < 45 && rec.trend < -0.5)) {
    return 'declinio';
  }
  if (rec.trend > 2) return 'ascensao';
  if (rec.recovery && rec.recovery.active) return 'recuperacao';
  return 'estabilidade';
}
function record(u, day, category, civId, title, body, cause) {
  u.history.push({ day, year: Math.floor(day / 360) + 1, category,
    civId: civId || null, title: String(title).slice(0, 200),
    body: String(body || '').slice(0, 600),
    cause: String(cause || '').slice(0, 400) });
  if (u.history.length > UNI_LIMITS.history) {
    u.history.splice(0, u.history.length - UNI_LIMITS.history);
  }
}

export function ensureUniverseState(state) {
  if (!state.universe19 || typeof state.universe19 !== 'object') {
    state.universe19 = {};
  }
  const u = state.universe19;
  const civs = Array.isArray(state.civilizations)
    ? state.civilizations : [];
  u.civs = u.civs && typeof u.civs === 'object' ? u.civs : {};
  for (const civ of civs) {
    const raw = u.civs[civ.id] && typeof u.civs[civ.id] === 'object'
      ? u.civs[civ.id] : {};
    const targets = dimensionTargets(state, civ);
    const dimensions = {};
    for (const key of Object.keys(UNI_DIMENSIONS)) {
      dimensions[key] = clamp(num(raw.dimensions
        && raw.dimensions[key], targets[key]), 0, 100);
    }
    const vitality = clamp(num(raw.vitality, vitalityOf(dimensions)),
      0, 100);
    const rec = {
      dimensions, vitality,
      trend: clamp(num(raw.trend), -30, 30),
      phase: UNI_PHASES[raw.phase] ? raw.phase : 'estabilidade',
      peakVitality: clamp(num(raw.peakVitality, vitality), 0, 100),
      troughVitality: clamp(num(raw.troughVitality, vitality), 0, 100),
      recovery: raw.recovery && typeof raw.recovery === 'object'
        ? { active: !!raw.recovery.active,
          progress: clamp(num(raw.recovery.progress), 0, 100),
          startedDay: Math.max(0, Math.floor(num(raw.recovery.startedDay))),
          funded: clamp(num(raw.recovery.funded), 0, 1e12) }
        : { active: false, progress: 0, startedDay: 0, funded: 0 },
      autonomousColonies: clamp(
        Math.floor(num(raw.autonomousColonies)), 0, 20),
      migrationNet: Math.round(clamp(num(raw.migrationNet), -1e9, 1e9)),
      series: (Array.isArray(raw.series) ? raw.series : [])
        .filter((s) => s && Number.isFinite(Number(s.vitality)))
        .slice(-UNI_LIMITS.civSeries)
        .map((s) => ({ day: Math.max(0, Math.floor(num(s.day))),
          vitality: clamp(num(s.vitality), 0, 100),
          economia: clamp(num(s.economia), 0, 100),
          tecnologia: clamp(num(s.tecnologia), 0, 100),
          ambiente: clamp(num(s.ambiente), 0, 100) })),
      lastPhaseDay: Math.floor(num(raw.lastPhaseDay, -10000)),
    };
    rec.phase = phaseOf(rec);
    u.civs[civ.id] = rec;
  }
  // Remove registros de civilizações que não existem mais (nunca acontece
  // no mundo atual; protege contra estado adulterado).
  const ids = new Set(civs.map((c) => c.id));
  for (const id of Object.keys(u.civs)) if (!ids.has(id)) delete u.civs[id];
  u.orgs = u.orgs && typeof u.orgs === 'object' ? u.orgs : {};
  for (const def of UNI_ORGS) {
    const raw = u.orgs[def.id] && typeof u.orgs[def.id] === 'object'
      ? u.orgs[def.id] : {};
    const program = raw.program && typeof raw.program === 'object'
      ? raw.program : {};
    const resolution = raw.resolution && typeof raw.resolution === 'object'
      ? raw.resolution : null;
    u.orgs[def.id] = {
      indicator: clamp(num(raw.indicator, 50), 0, 100),
      program: {
        round: Math.max(1, Math.floor(num(program.round, 1))),
        goal: clamp(num(program.goal, 240000), 1000, 1e9),
        progress: clamp(num(program.progress), 0, 1e9),
        playerContributed: clamp(num(program.playerContributed), 0, 1e12),
        completedRounds: Math.max(0,
          Math.floor(num(program.completedRounds))),
      },
      resolution: resolution && typeof resolution.title === 'string'
        ? { id: String(resolution.id || `${def.id}-1`).slice(0, 60),
          title: resolution.title.slice(0, 160),
          endsDay: Math.max(0, Math.floor(num(resolution.endsDay))),
          civVotes: resolution.civVotes
            && typeof resolution.civVotes === 'object'
            ? resolution.civVotes : {},
          playerYes: Math.max(0, Math.floor(num(resolution.playerYes))),
          playerNo: Math.max(0, Math.floor(num(resolution.playerNo))),
          result: ['aprovada', 'rejeitada'].includes(resolution.result)
            ? resolution.result : null }
        : null,
      resolutionsDone: Math.max(0, Math.floor(num(raw.resolutionsDone))),
      history: (Array.isArray(raw.history) ? raw.history : [])
        .filter((h) => h && typeof h.title === 'string')
        .slice(-UNI_LIMITS.orgHistory),
    };
  }
  u.history = (Array.isArray(u.history) ? u.history : [])
    .filter((h) => h && typeof h.title === 'string'
      && UNI_HISTORY_CATEGORIES[h.category])
    .slice(-UNI_LIMITS.history);
  if (!u.history.length) {
    for (const civ of civs) {
      record(u, Math.max(0, Math.floor(num(state.day))), 'fundacao',
        civ.id, `${civ.emoji || '🏛️'} Fundação de ${civ.name}`,
        civ.historyText || `Capital ${civ.capital} (civilização simulada).`,
        'Registro de fundação da civilização simulada.');
    }
  }
  u.series = (Array.isArray(u.series) ? u.series : [])
    .filter((s) => s && Number.isFinite(Number(s.vitality)))
    .slice(-UNI_LIMITS.series);
  u.counters = u.counters && typeof u.counters === 'object' ? u.counters : {};
  for (const k of ['emergent', 'programsCompleted', 'resolutions',
    'recoveries']) {
    u.counters[k] = Math.max(0, Math.floor(num(u.counters[k])));
  }
  u.lastEmergent = u.lastEmergent && typeof u.lastEmergent === 'object'
    ? u.lastEmergent : {};
  u.lastEmergentDay = Math.floor(num(u.lastEmergentDay, -10000));
  u.lastResolutionDay = Math.floor(num(u.lastResolutionDay, -10000));
  return u;
}

const WORLD_CATEGORY = { fundacao: 'fundacao', ascensao: 'sociedade',
  declinio: 'sociedade', tecnologia: 'tecnologia', cultura: 'cultura',
  crise: 'sociedade', descoberta: 'tecnologia', expansao: 'colonizacao',
  tratado: 'diplomacia', megaprojeto: 'projeto',
  recuperacao: 'sociedade', organizacao: 'diplomacia',
  emergente: 'sociedade', estabilidade: 'sociedade' };
function weakestStrongest(rec) {
  const entries = Object.entries(rec.dimensions).sort((a, b) => a[1] - b[1]);
  return { weakest: entries[0], strongest: entries[entries.length - 1] };
}

function emergentCheck(state, u, history) {
  const civs = state.civilizations;
  const byId = Object.fromEntries(civs.map((c) => [c.id, c]));
  const day = state.day;
  const ready = (kind, civId) => day
    - num(u.lastEmergent[`${kind}|${civId}`], -10000)
    >= UNI_LIMITS.emergentCooldownDays;
  const readyGlobal = (kind, days = 360) => Object.entries(u.lastEmergent)
    .every(([key, lastDay]) => !key.startsWith(`${kind}|`)
      || day - num(lastDay, -10000) >= days);
  const fire = (kind, civ, category, title, body, cause) => {
    u.lastEmergent[`${kind}|${civ.id}`] = day;
    u.lastEmergentDay = day;
    u.counters.emergent += 1;
    record(u, day, category, civ.id, title, body, cause);
    history.push({ day, category: WORLD_CATEGORY[category] || 'sociedade',
      region: civ.region, civId: civ.id, title,
      body: `${body} Causa: ${cause}` });
    return true;
  };
  const byTrade = [...civs].sort((a, b) => num(b.trade) - num(a.trade));
  if (byTrade.length >= 2 && num(byTrade[0].trade) >= 55
      && num(byTrade[0].trade) - num(byTrade[1].trade) >= 4
      && ready('lider_comercial', byTrade[0].id)) {
    const civ = byTrade[0];
    u.civs[civ.id].dimensions.economia = approach(
      u.civs[civ.id].dimensions.economia, 100, 0.03);
    civ.trade = clamp(num(civ.trade) + 1.5, 0, 100);
    return fire('lider_comercial', civ, 'emergente',
      `⚓ ${civ.name} vira líder comercial do universo`,
      'Rotas e acordos concentram o comércio nas suas capitais, sem monopólio.',
      `Comércio ${Math.round(num(civ.trade))} contra `
        + `${Math.round(num(byTrade[1].trade))} da segunda colocada `
        + '(Fase 15) — interação economia × diplomacia.');
  }
  const byEnv = [...civs].sort((a, b) => u.civs[a.id].dimensions.ambiente
    - u.civs[b.id].dimensions.ambiente);
  if (byEnv.length >= 2 && u.civs[byEnv[0].id].dimensions.ambiente <= 38
      && u.civs[byEnv[byEnv.length - 1].id].dimensions.ambiente >= 55
      && ready('crise_ambiental', byEnv[0].id)) {
    const from = byEnv[0]; const to = byEnv[byEnv.length - 1];
    const moved = Math.max(1, Math.floor(num(from.population, 1000000)
      * 0.004));
    from.population = Math.max(1000, num(from.population) - moved);
    to.population = clamp(num(to.population) + moved, 1000, 50000000);
    u.civs[from.id].migrationNet -= moved;
    u.civs[to.id].migrationNet += moved;
    if (!u.civs[from.id].recovery.active) {
      u.civs[from.id].recovery = { active: true, progress: 0,
        startedDay: day, funded: 0 };
    }
    return fire('crise_ambiental', from, 'crise',
      `🌡️ Crise ambiental em ${from.name} gera migração`,
      `${moved.toLocaleString('pt-BR')} pessoas (agregado) migram para `
        + `${to.name}; população conservada e recuperação iniciada.`,
      `Ambiente ${Math.round(u.civs[from.id].dimensions.ambiente)} `
        + `(Fase 16) contra `
        + `${Math.round(u.civs[to.id].dimensions.ambiente)} no destino `
        + '— interação ecossistema × população.');
  }
  for (const civ of civs) {
    const fut = (state.futureTech && state.futureTech.civs
      && state.futureTech.civs[civ.id]) || {};
    if (num(fut.techIndex) >= 38
        && u.civs[civ.id].dimensions.tecnologia >= 35
        && ready('descoberta', civ.id) && readyGlobal('descoberta')) {
      u.civs[civ.id].dimensions.economia = approach(
        u.civs[civ.id].dimensions.economia, 100, 0.04);
      civ.economy = clamp(num(civ.economy) + 1.2, 0, 100);
      return fire('descoberta', civ, 'descoberta',
        `🔭 Descoberta de ${civ.name} transforma a economia`,
        'A tecnologia do futuro reorganiza produção, serviços e empregos '
          + '(com requalificação).',
        `Índice tecnológico do futuro ${Math.round(num(fut.techIndex))} `
          + '(Fase 18) — interação ciência × economia × trabalho.');
    }
  }
  for (const rel of state.relations || []) {
    const a = byId[rel.a]; const b = byId[rel.b];
    if (a && b && num(rel.score) >= 35 && ready('alianca_infra', a.id)) {
      for (const civ of [a, b]) {
        u.civs[civ.id].dimensions.administracao = approach(
          u.civs[civ.id].dimensions.administracao, 100, 0.03);
        civ.infrastructure = clamp(num(civ.infrastructure) + 1.5, 0, 100);
        civ.treasury = Math.max(0, num(civ.treasury)
          - Math.min(num(civ.treasury) * 0.01, 20000));
      }
      return fire('alianca_infra', a, 'tratado',
        `🤝 Aliança ${a.name} × ${b.name} vira infraestrutura`,
        'Corredores e logística conjuntos, pagos pelos dois tesouros '
          + '(1% com teto).',
        `Relação ${Math.round(num(rel.score))} (Fases 9/15) — interação `
          + 'diplomacia × administração × economia.');
    }
  }
  for (const civ of civs) {
    const colonies = Array.isArray(civ.colonies) ? civ.colonies.length : 0;
    if (colonies > u.civs[civ.id].autonomousColonies
        && u.civs[civ.id].dimensions.tecnologia >= 40
        && ready('colonia_autonoma', civ.id)) {
      u.civs[civ.id].autonomousColonies += 1;
      u.civs[civ.id].dimensions.diplomacia = approach(
        u.civs[civ.id].dimensions.diplomacia, 100, 0.03);
      return fire('colonia_autonoma', civ, 'expansao',
        `🛰️ Colônia de ${civ.name} torna-se autônoma`,
        'Governo próprio negociado; vira parceira comercial/científica, '
          + 'sem ruptura nem destruição.',
        `${colonies} colônia(s) planetária(s) (Fase 15) com tecnologia `
          + `${Math.round(u.civs[civ.id].dimensions.tecnologia)} — `
          + 'interação espaço × governo × diplomacia.');
    }
  }
  for (const civ of civs) {
    const hum = (state.humanDev && state.humanDev.civs
      && state.humanDev.civs[civ.id]) || {};
    if (num(hum.education) >= 50
        && u.civs[civ.id].dimensions.tecnologia >= 35
        && ready('centro_cientifico', civ.id) && readyGlobal('centro_cientifico')) {
      u.civs[civ.id].dimensions.tecnologia = approach(
        u.civs[civ.id].dimensions.tecnologia, 100, 0.03);
      civ.culture = clamp(num(civ.culture) + 1, 0, 100);
      return fire('centro_cientifico', civ, 'tecnologia',
        `🎓 ${civ.name} vira centro científico do universo`,
        'Universidades e laboratórios abertos atraem pesquisadores.',
        `Educação ${Math.round(num(hum.education))} (Fase 17) com `
          + 'tecnologia alta — interação educação × ciência × cultura.');
    }
  }
  for (const civ of civs) {
    const fut = (state.futureTech && state.futureTech.civs
      && state.futureTech.civs[civ.id]) || {};
    if (num(fut.automation) >= 30
        && ready('tecnologia_sociedade', civ.id) && readyGlobal('tecnologia_sociedade')) {
      u.civs[civ.id].dimensions.populacao = approach(
        u.civs[civ.id].dimensions.populacao,
        num(fut.laborDisplacement) > 25 ? 35 : 80, 0.03);
      return fire('tecnologia_sociedade', civ, 'cultura',
        `🤖 Automação muda a sociedade de ${civ.name}`,
        num(fut.laborDisplacement) > 25
          ? 'Deslocamento tecnológico pressiona empregos; requalificação '
            + 'vira pauta central.'
          : 'Automação com requalificação libera tempo para cultura e lazer.',
        `Automação ${Math.round(num(fut.automation))} e deslocamento `
          + `${Math.round(num(fut.laborDisplacement))} (Fase 18) — `
          + 'interação tecnologia × trabalho × cultura.');
    }
  }
  for (const civ of civs) {
    if (u.civs[civ.id].vitality >= 62
        && u.civs[civ.id].dimensions.administracao >= 55
        && ready('megaprojeto', civ.id) && readyGlobal('megaprojeto')) {
      u.civs[civ.id].dimensions.administracao = approach(
        u.civs[civ.id].dimensions.administracao, 100, 0.02);
      return fire('megaprojeto', civ, 'megaprojeto',
        `🏗️ ${civ.name} conclui um megaprojeto civilizacional`,
        'Obra de escala planetária entregue e registrada na história.',
        `Vitalidade ${Math.round(u.civs[civ.id].vitality)} com `
          + 'administração '
          + `${Math.round(u.civs[civ.id].dimensions.administracao)} — `
          + 'interação economia × administração × tecnologia.');
    }
  }
  return false;
}

function startResolution(state, u, def, history) {
  const org = u.orgs[def.id];
  const topic = def.topics[org.resolutionsDone % def.topics.length];
  const civVotes = {};
  for (const civ of state.civilizations) {
    const interest = u.civs[civ.id].dimensions[def.dimension]
      + (hashSeed(`${state.seed}|${def.id}|${org.resolutionsDone}|${civ.id}`)
        - 0.5) * 40;
    civVotes[civ.id] = interest >= 45;
  }
  org.resolution = { id: `${def.id}-${org.resolutionsDone + 1}`,
    title: topic, endsDay: state.day + UNI_LIMITS.resolutionDays,
    civVotes, playerYes: 0, playerNo: 0, result: null };
  record(u, state.day, 'organizacao', null,
    `${def.name}: nova resolução em votação`,
    `"${topic}" — 1 voto por membro, peso igual com teto, sem compra de `
      + 'votos. Resultado em 30 dias do mundo.',
    `Indicador da organização em ${Math.round(org.indicator)} `
      + `(${UNI_DIMENSIONS[def.dimension].name}).`);
  history.push({ day: state.day, category: 'diplomacia', region: null,
    civId: null, title: `${def.name}: nova resolução em votação`,
    body: `"${topic}" em votação anti-manipulação (1 voto por membro).` });
}
function resolveResolution(state, u, def, history) {
  const org = u.orgs[def.id];
  const res = org.resolution;
  if (!res || res.result || state.day < res.endsDay) return;
  const civYes = Object.values(res.civVotes).filter(Boolean).length;
  const civTotal = Object.keys(res.civVotes).length;
  const yes = civYes + res.playerYes;
  const total = civTotal + res.playerYes + res.playerNo;
  res.result = yes * 2 > total ? 'aprovada' : 'rejeitada';
  org.resolutionsDone += 1;
  u.counters.resolutions += 1;
  if (res.result === 'aprovada') {
    for (const civ of state.civilizations) {
      u.civs[civ.id].dimensions[def.dimension] = approach(
        u.civs[civ.id].dimensions[def.dimension], 100, 0.03);
    }
  }
  org.history.push({ day: state.day, title: res.title, result: res.result,
    yes, total });
  org.history = org.history.slice(-UNI_LIMITS.orgHistory);
  record(u, state.day, 'tratado', null,
    `${def.name}: resolução ${res.result}`,
    `"${res.title}" — ${yes}/${total} votos a favor `
      + '(peso igual, anti-manipulação).'
      + (res.result === 'aprovada'
        ? ' Efeito aplicado com teto a todas as civilizações.' : ''),
    'Votação das civilizações simuladas por interesse na dimensão '
      + `${UNI_DIMENSIONS[def.dimension].name}`
      + (res.playerYes + res.playerNo > 0
        ? ` + ${res.playerYes + res.playerNo} voto(s) de jogadores.` : '.'));
  history.push({ day: state.day, category: 'diplomacia', region: null,
    civId: null, title: `${def.name}: resolução ${res.result}`,
    body: `"${res.title}" — ${yes}/${total} votos (anti-manipulação).` });
}

// Tick diário agregado e determinístico (chamado após a Fase 18).
export function tickUniverse(state, history) {
  const u = ensureUniverseState(state);
  const day = state.day;
  for (const civ of state.civilizations) {
    const rec = u.civs[civ.id];
    const targets = dimensionTargets(state, civ);
    const cycle = (hashSeed(`${state.seed}|ciclo|${civ.id}|${Math.floor(day / 90)}`)
      - 0.5) * 12;
    for (const key of Object.keys(UNI_DIMENSIONS)) {
      const noise = (hashSeed(`${state.seed}|${day}|${civ.id}|${key}`) - 0.5)
        * 0.3;
      rec.dimensions[key] = clamp(rec.dimensions[key]
        + (clamp(targets[key] + cycle, 0, 100) - rec.dimensions[key])
        * 0.016 + noise, 0, 100);
    }
    const previous = rec.vitality;
    rec.vitality = vitalityOf(rec.dimensions);
    rec.peakVitality = Math.max(rec.peakVitality, rec.vitality);
    rec.troughVitality = Math.min(rec.troughVitality, rec.vitality);
    if (day % 30 === 0) {
      const past = rec.series.length
        ? rec.series[rec.series.length - 1].vitality : previous;
      rec.trend = round2(clamp(rec.vitality - past, -30, 30));
      rec.series.push({ day, vitality: rec.vitality,
        economia: round2(rec.dimensions.economia),
        tecnologia: round2(rec.dimensions.tecnologia),
        ambiente: round2(rec.dimensions.ambiente) });
      rec.series = rec.series.slice(-UNI_LIMITS.civSeries);
      civ.approval = approach(num(civ.approval, 50), rec.vitality, 0.02);
    }
    const phase = phaseOf(rec);
    if ((phase === 'declinio' || phase === 'crise')
        && rec.vitality < 55 && !rec.recovery.active) {
      rec.recovery = { active: true, progress: 0, startedDay: day,
        funded: 0 };
    }
    if (rec.recovery.active) {
      const fundamentals = (rec.dimensions.governo
        + rec.dimensions.administracao) / 2;
      rec.recovery.progress = clamp(rec.recovery.progress
        + fundamentals / 900 + (rec.trend > 0 ? 0.08 : 0), 0, 100);
      if (rec.recovery.progress >= 100
          || (rec.vitality >= 58 && rec.recovery.progress >= 40)) {
        rec.recovery.active = false;
        rec.recovery.progress = 100;
        u.counters.recoveries += 1;
        civ.approval = clamp(num(civ.approval) + 2, 0, 100);
        civ.infrastructure = clamp(num(civ.infrastructure) + 1.5, 0, 100);
        record(u, day, 'recuperacao', civ.id,
          `🛠️ ${civ.name} conclui a recuperação`,
          'Reconstrução concluída sem perda permanente de progresso.',
          `Governo ${Math.round(rec.dimensions.governo)} e administração `
            + `${Math.round(rec.dimensions.administracao)} sustentaram a `
            + 'reconstrução'
            + (rec.recovery.funded > 0
              ? `, com ajuda financiada de 🪙 ${Math.round(rec.recovery.funded).toLocaleString('pt-BR')}.`
              : '.'));
        history.push({ day, category: 'sociedade', region: civ.region,
          civId: civ.id, title: `🛠️ ${civ.name} conclui a recuperação`,
          body: 'Reconstrução concluída; instituições reforçadas.' });
      }
    }
    const newPhase = phaseOf(rec);
    if (newPhase !== rec.phase && day - rec.lastPhaseDay >= 60) {
      const { weakest, strongest } = weakestStrongest(rec);
      const category = newPhase === 'ascensao' ? 'ascensao'
        : newPhase === 'declinio' ? 'declinio'
          : newPhase === 'crise' ? 'crise'
            : newPhase === 'recuperacao' ? 'recuperacao' : 'estabilidade';
      record(u, day, category, civ.id,
        `${UNI_PHASES[newPhase]}: ${civ.name}`,
        `Vitalidade ${Math.round(rec.vitality)} (tendência `
          + `${rec.trend >= 0 ? '+' : ''}${rec.trend} em 30 dias).`,
        `Mais forte: ${UNI_DIMENSIONS[strongest[0]].name} `
          + `${Math.round(strongest[1])}; mais fraca: `
          + `${UNI_DIMENSIONS[weakest[0]].name} `
          + `${Math.round(weakest[1])} — fontes das Fases 15–18.`);
      history.push({ day, category: WORLD_CATEGORY[category],
        region: civ.region, civId: civ.id,
        title: `${UNI_PHASES[newPhase]}: ${civ.name}`,
        body: `Vitalidade ${Math.round(rec.vitality)}; causa nas dimensões `
          + 'civilizacionais (Fase 19).' });
      rec.lastPhaseDay = day;
    }
    rec.phase = newPhase;
  }
  for (const def of UNI_ORGS) {
    const org = u.orgs[def.id];
    org.indicator = round2(avg(state.civilizations,
      (civ) => u.civs[civ.id].dimensions[def.dimension]));
    if (day % 30 === 0) {
      let contributed = 0;
      for (const civ of state.civilizations) {
        const amount = Math.min(
          Math.floor(num(civ.treasury) * 0.004), 2500);
        if (amount > 0) {
          civ.treasury = Math.max(0, num(civ.treasury) - amount);
          contributed += amount;
        }
      }
      org.program.progress = clamp(org.program.progress + contributed,
        0, 1e9);
      if (org.program.progress >= org.program.goal) {
        org.program.completedRounds += 1;
        u.counters.programsCompleted += 1;
        for (const civ of state.civilizations) {
          u.civs[civ.id].dimensions[def.dimension] = approach(
            u.civs[civ.id].dimensions[def.dimension], 100, 0.04);
        }
        record(u, day, 'organizacao', null,
          `${def.name}: programa concluído`,
          `"${def.programTitle}" (rodada ${org.program.round}) atingiu `
            + `🪙 ${Math.round(org.program.goal).toLocaleString('pt-BR')}.`,
          `Indicador ${UNI_DIMENSIONS[def.dimension].name} em `
            + `${Math.round(org.indicator)}; efeito com teto.`);
        history.push({ day, category: 'projeto', region: null, civId: null,
          title: `${def.name}: programa concluído`,
          body: `"${def.programTitle}" concluído com contribuições das `
            + 'civilizações simuladas.' });
        org.program.round += 1;
        org.program.goal = Math.round(org.program.goal * 1.3);
        org.program.progress = 0;
        org.program.playerContributed = 0;
      }
    }
    resolveResolution(state, u, def, history);
  }
  if (day - u.lastResolutionDay >= 180) {
    const def = UNI_ORGS[Math.floor(day / 180) % UNI_ORGS.length];
    if (!u.orgs[def.id].resolution || u.orgs[def.id].resolution.result) {
      startResolution(state, u, def, history);
      u.lastResolutionDay = day;
    }
  }
  if (day % 15 === 0 && day - u.lastEmergentDay >= 90) {
    emergentCheck(state, u, history);
  }
  if (day % 30 === 0) {
    const vitalities = state.civilizations.map(
      (civ) => u.civs[civ.id].vitality);
    u.series.push({ day,
      vitality: round2(avg(state.civilizations,
        (civ) => u.civs[civ.id].vitality)),
      population: Math.round(state.civilizations.reduce(
        (s, civ) => s + num(civ.population), 0)),
      economia: round2(avg(state.civilizations,
        (civ) => u.civs[civ.id].dimensions.economia)),
      tecnologia: round2(avg(state.civilizations,
        (civ) => u.civs[civ.id].dimensions.tecnologia)),
      ambiente: round2(avg(state.civilizations,
        (civ) => u.civs[civ.id].dimensions.ambiente)),
      inequality: round2(Math.max(...vitalities)
        - Math.min(...vitalities)) });
    u.series = u.series.slice(-UNI_LIMITS.series);
  }
  return u;
}

export function universeIntelligence(state) {
  const u = ensureUniverseState(state);
  const civs = state.civilizations;
  const vitalities = civs.map((civ) => u.civs[civ.id].vitality);
  const inequality = round2(Math.max(...vitalities)
    - Math.min(...vitalities));
  const crises = civs.filter((civ) => ['crise', 'declinio']
    .includes(u.civs[civ.id].phase))
    .map((civ) => ({ civId: civ.id, name: civ.name,
      phase: u.civs[civ.id].phase, vitality: u.civs[civ.id].vitality,
      weakest: UNI_DIMENSIONS[weakestStrongest(u.civs[civ.id]).weakest[0]].name }));
  const totalResources = civs.reduce((s, civ) => s
    + num(civ.resources) * num(civ.population), 0);
  const concentration = civs.map((civ) => ({ civId: civ.id,
    name: civ.name,
    sharePct: totalResources > 0 ? round2(num(civ.resources)
      * num(civ.population) / totalResources * 100) : 0 }))
    .sort((a, b) => b.sharePct - a.sharePct);
  const envSpread = round2(Math.max(...civs.map(
    (civ) => u.civs[civ.id].dimensions.ambiente))
    - Math.min(...civs.map((civ) => u.civs[civ.id].dimensions.ambiente)));
  const byId = Object.fromEntries(civs.map((c) => [c.id, c]));
  const disputes = (state.relations || [])
    .filter((r) => num(r.score) <= -30)
    .map((r) => ({ a: r.a, b: r.b,
      aName: byId[r.a] ? byId[r.a].name : r.a,
      bName: byId[r.b] ? byId[r.b].name : r.b,
      score: Math.round(num(r.score)) }));
  const opportunities = [];
  for (const civ of civs) {
    const stocks = civ.stocks || {};
    const foodNeed = num(civ.population, 1000000) / 1000 * 2.5;
    if (num(stocks.alimentos) < foodNeed) {
      opportunities.push({ kind: 'exportar_alimentos', civId: civ.id,
        title: `🌾 Exportar alimentos para ${civ.name}`,
        reason: `Estoque ${Math.round(num(stocks.alimentos)).toLocaleString('pt-BR')} `
          + `abaixo da necessidade ${Math.round(foodNeed).toLocaleString('pt-BR')} (Fase 15).` });
    }
    if (u.civs[civ.id].recovery.active) {
      opportunities.push({ kind: 'ajuda_recuperacao', civId: civ.id,
        title: `🛠️ Financiar a recuperação de ${civ.name}`,
        reason: `Fase ${UNI_PHASES[u.civs[civ.id].phase]}, vitalidade `
          + `${Math.round(u.civs[civ.id].vitality)}.` });
    }
    if (u.civs[civ.id].dimensions.tecnologia >= 60) {
      opportunities.push({ kind: 'parceria_cientifica', civId: civ.id,
        title: `🔬 Parceria científica com ${civ.name}`,
        reason: `Tecnologia ${Math.round(u.civs[civ.id].dimensions.tecnologia)}.` });
    }
  }
  const techLeader = [...civs].sort((a, b) => u.civs[b.id].dimensions.tecnologia
    - u.civs[a.id].dimensions.tecnologia)[0];
  const systemicRisks = [];
  const indebted = civs.filter((civ) => num(civ.debt)
    > num(civ.treasury) * 0.8 && num(civ.debt) > 10000);
  if (indebted.length) {
    systemicRisks.push(`💳 Dívida alta em ${indebted.map((c) => c.name).join(', ')}.`);
  }
  if (envSpread >= 35) {
    systemicRisks.push(`🌡️ Desequilíbrio ambiental de ${envSpread} pontos `
      + '— migração provável.');
  }
  if (inequality >= 30) {
    systemicRisks.push(`⚖️ Desigualdade de vitalidade de ${inequality} pontos.`);
  }
  if (!systemicRisks.length) {
    systemicRisks.push('Nenhum risco sistêmico grave pelas regras atuais.');
  }
  return { inequality, crises, concentration, envSpread, disputes,
    opportunities: opportunities.slice(0, 8),
    techTrend: { leader: techLeader.name,
      leaderTech: round2(u.civs[techLeader.id].dimensions.tecnologia),
      averageTech: round2(avg(civs,
        (civ) => u.civs[civ.id].dimensions.tecnologia)) },
    systemicRisks,
    note: 'Inteligência por regras determinísticas sobre dados públicos '
      + 'da simulação (sem espionagem, sem API externa).' };
}
export function universeCompare(state, daysAgo = 360) {
  const u = ensureUniverseState(state);
  if (u.series.length < 2) {
    return { ok: false,
      note: 'Ainda não há série suficiente (snapshots a cada 30 dias).' };
  }
  const latest = u.series[u.series.length - 1];
  const targetDay = latest.day - Math.max(30, Math.floor(num(daysAgo, 360)));
  const past = [...u.series].reverse()
    .find((s) => s.day <= targetDay) || u.series[0];
  const entry = (key) => ({ from: past[key], to: latest[key],
    delta: round2(num(latest[key]) - num(past[key])) });
  return { ok: true, fromDay: past.day, toDay: latest.day,
    fromYear: Math.floor(past.day / 360) + 1,
    toYear: Math.floor(latest.day / 360) + 1,
    vitality: entry('vitality'), population: entry('population'),
    economia: entry('economia'), tecnologia: entry('tecnologia'),
    ambiente: entry('ambiente'), inequality: entry('inequality') };
}
export function universeTimeline(state, filters = {}) {
  const u = ensureUniverseState(state);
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

export function universeView(state) {
  const u = ensureUniverseState(state);
  const civs = state.civilizations.map((civ) => {
    const rec = u.civs[civ.id];
    const { weakest, strongest } = weakestStrongest(rec);
    return { civId: civ.id, name: civ.name, emoji: civ.emoji,
      capital: civ.capital, simulated: true,
      population: Math.round(num(civ.population)),
      cities: (state.cities || []).filter((c) => c.civId === civ.id).length,
      colonies: Array.isArray(civ.colonies) ? civ.colonies.length : 0,
      autonomousColonies: rec.autonomousColonies,
      dimensions: Object.fromEntries(Object.entries(rec.dimensions)
        .map(([k, v]) => [k, round2(v)])),
      vitality: rec.vitality, trend: rec.trend, phase: rec.phase,
      phaseName: UNI_PHASES[rec.phase],
      peakVitality: rec.peakVitality, troughVitality: rec.troughVitality,
      recovery: { ...rec.recovery }, migrationNet: rec.migrationNet,
      weakest: { key: weakest[0], name: UNI_DIMENSIONS[weakest[0]].name,
        value: round2(weakest[1]) },
      strongest: { key: strongest[0],
        name: UNI_DIMENSIONS[strongest[0]].name,
        value: round2(strongest[1]) },
      achievements: u.history.filter((h) => h.civId === civ.id).length,
      series: rec.series };
  });
  const ranking = (fn) => [...civs].sort((a, b) => fn(b) - fn(a))
    .map((c, i) => ({ position: i + 1, civId: c.civId, name: c.name,
      value: round2(fn(c)) }));
  return {
    day: state.day, year: Math.floor(state.day / 360) + 1,
    note: 'Universo vivo autoritativo por regras determinísticas: as '
      + 'civilizações são SIMULADAS e evoluem na ausência dentro dos '
      + 'limites da infraestrutura; ~zero jogadores reais. Declínio tem '
      + 'recuperação — nada é destruído permanentemente.',
    dimensionsCatalog: UNI_DIMENSIONS, phasesCatalog: UNI_PHASES,
    historyCategories: UNI_HISTORY_CATEGORIES,
    civilizations: civs,
    global: {
      vitality: round2(avg(civs, (c) => c.vitality)),
      population: civs.reduce((s, c) => s + c.population, 0),
      cycle: state.cycle ? state.cycle.id : null,
    },
    intelligence: universeIntelligence(state),
    organizations: UNI_ORGS.map((def) => ({ ...def, ...u.orgs[def.id],
      dimensionName: UNI_DIMENSIONS[def.dimension].name,
      programProgressPct: round2(clamp(
        u.orgs[def.id].program.progress / u.orgs[def.id].program.goal * 100,
      0, 100)),
      antiManipulation: '1 voto por membro, peso igual com teto, sem '
        + 'compra de votos, voto único registrado no banco.' })),
    timeline: universeTimeline(state).slice(0, 60),
    historyCount: u.history.length,
    rankings: {
      vitalidade: ranking((c) => c.vitality),
      historico: ranking((c) => c.peakVitality),
      populacao: ranking((c) => c.population),
      economia: ranking((c) => c.dimensions.economia),
      tecnologia: ranking((c) => c.dimensions.tecnologia),
      ambiente: ranking((c) => c.dimensions.ambiente),
      diplomacia: ranking((c) => c.dimensions.diplomacia),
      conquistas: ranking((c) => c.achievements),
    },
    series: u.series,
    comparison: universeCompare(state, 360),
    counters: { ...u.counters },
  };
}

const HONESTY_NOTE = 'Universo vivo por regras determinísticas no '
  + 'servidor: civilizações SIMULADAS evoluindo na ausência dentro dos '
  + 'limites da infraestrutura gratuita, história só de eventos reais da '
  + 'simulação, organizações com votação anti-manipulação e programas '
  + 'coletivos com escrow validado. Hoje há ~zero jogadores reais; nada '
  + 'destrói cidade nem rouba progresso, e personalização local nunca '
  + 'altera o mundo compartilhado.';

function uniError(status, message, code, extra = {}) {
  return Object.assign(new Error(message),
    { status, ...(code ? { code } : {}), extra });
}
const int = (v, fallback = 0) => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) ? n : fallback;
};
const cleanText = (v, max) => (typeof v === 'string'
  ? v.trim().replace(/\s+/g, ' ').slice(0, max) : '');

export function createUniverseService(db, options = {}) {
  const world = options.world || null;
  const filterExtraTerms = options.filterExtraTerms || [];
  let queue = Promise.resolve();
  const withLock = (fn) => {
    const run = queue.then(fn, fn);
    queue = run.catch(() => {});
    return run;
  };
  const DEFAULT_SETTINGS = { maxOpenProgramsPerPlayer: 5,
    programGoalMax: 10000000 };
  async function settings() {
    const out = { ...DEFAULT_SETTINGS };
    try {
      const rows = await db.all('SELECT key, value FROM uni_settings');
      for (const r of rows) {
        if (r.key in out && Number.isFinite(Number(r.value))) {
          out[r.key] = Number(r.value);
        }
      }
    } catch { /* tabela ainda inexistente: padrão seguro */ }
    return out;
  }
  async function loadSave(userId) {
    const row = await db.get('SELECT * FROM cities WHERE user_id = ?', [userId]);
    return row ? { row, save: JSON.parse(row.save_json) } : null;
  }
  async function storeSave(userId, save, reason) {
    const check = validateSave(save, Date.now());
    if (!check.ok) return null;
    const row = await db.get('SELECT revision FROM cities WHERE user_id = ?', [userId]);
    if (!row) return null;
    const revision = Number(row.revision) + 1;
    await db.run(`UPDATE cities SET save_json = ?, revision = ?, city_name = ?, level = ?,
      population = ?, development = ?, economy = ?, achievements = ?, updated_at = ?
      WHERE user_id = ?`,
    [JSON.stringify(check.state), revision, check.summary.cityName,
      check.metrics.level, check.metrics.population, check.metrics.development,
      check.metrics.economy, check.metrics.achievements, Date.now(), userId]);
    await db.run(`INSERT INTO sync_log (user_id, revision, action, detail, created_at)
      VALUES (?, ?, 'universe', ?, ?)`,
    [userId, revision, reason, Date.now()]);
    try {
      await db.run(`INSERT OR IGNORE INTO city_revisions
        (user_id, revision, save_json, save_version, source, created_at)
        VALUES (?, ?, ?, ?, 'universe', ?)`,
      [userId, revision, JSON.stringify(check.state),
        check.state.version || 1, Date.now()]);
    } catch { /* histórico nunca derruba a operação */ }
    return revision;
  }
  async function requireSave(userId) {
    const loaded = await loadSave(userId);
    if (!loaded) {
      throw uniError(409,
        'Sincronize sua cidade antes de participar do universo vivo.',
        'no_synced_city');
    }
    return loaded;
  }
  async function ensureProfile(userId) {
    let row = await db.get('SELECT * FROM uni_profiles WHERE user_id = ?', [userId]);
    if (!row) {
      await db.run(`INSERT OR IGNORE INTO uni_profiles
        (user_id, created_at, updated_at) VALUES (?, ?, ?)`,
      [userId, Date.now(), Date.now()]);
      row = await db.get('SELECT * FROM uni_profiles WHERE user_id = ?', [userId]);
    }
    return row;
  }
  async function history(category, title, detail, actorId = null) {
    await db.run(`INSERT INTO uni_history (category, title, detail, actor_id, created_at)
      VALUES (?, ?, ?, ?, ?)`,
    [category, String(title).slice(0, 200),
      String(detail || '').slice(0, 600), actorId, Date.now()]);
  }
  async function idemReplay(userId, key, fingerprint) {
    if (!key) return null;
    const row = await db.get(
      'SELECT response_json FROM idempotency WHERE user_id = ? AND key = ?',
      [userId, `uni:${key}`]);
    if (!row) return null;
    const stored = JSON.parse(row.response_json);
    if (stored.fingerprint !== fingerprint) {
      throw uniError(409,
        'Esta chave de idempotência já foi usada com outros parâmetros.',
        'idempotency_conflict');
    }
    return stored.body;
  }
  async function idemStore(userId, key, fingerprint, body) {
    if (!key) return;
    await db.run(`INSERT OR IGNORE INTO idempotency
      (user_id, key, response_json, created_at) VALUES (?, ?, ?, ?)`,
    [userId, `uni:${key}`, JSON.stringify({ fingerprint, body }), Date.now()]);
  }
  function ensureCleanText(text) {
    const check = checkMessage(text, filterExtraTerms);
    if (!check.ok) {
      throw uniError(400,
        FILTER_REASON_TEXT[check.reasons[0]] || 'Texto não permitido.',
        'content_filter');
    }
  }
  async function worldView() {
    if (!world) throw uniError(503, 'Mundo vivo indisponível.', 'world_unavailable');
    return world.getWorldView({ historyLimit: 1 });
  }
  async function programView(program, viewerId) {
    const contributions = await db.all(
      'SELECT user_id, coins FROM uni_contributions WHERE program_id = ?',
      [program.id]);
    const funded = contributions.reduce((s, c) => s + (Number(c.coins) || 0), 0);
    const def = uniOrgDef(program.org_id);
    return { id: program.id, orgId: program.org_id,
      orgName: def ? def.name : program.org_id, civId: program.civ_id,
      kind: program.kind, title: program.title,
      ownerId: program.owner_id, mine: program.owner_id === viewerId,
      goalCoins: Number(program.goal_coins), fundedCoins: funded,
      contributors: new Set(contributions.map((c) => c.user_id)).size,
      progressPct: program.goal_coins > 0
        ? round2(clamp(funded / program.goal_coins * 100, 0, 100)) : 0,
      status: program.status, endsAt: program.ends_at,
      createdAt: program.created_at, completedAt: program.completed_at,
      note: 'Escrow da cidade sincronizada; cancelamento/expiração devolve tudo.' };
  }
  async function refundProgram(program, status) {
    const contributions = await db.all(
      'SELECT * FROM uni_contributions WHERE program_id = ?', [program.id]);
    const byUser = new Map();
    for (const c of contributions) {
      byUser.set(c.user_id, (byUser.get(c.user_id) || 0)
        + (Number(c.coins) || 0));
    }
    for (const [userId, coins] of byUser) {
      if (coins <= 0) continue;
      const loaded = await loadSave(userId);
      if (!loaded) continue;
      loaded.save.coins = Math.floor(loaded.save.coins) + coins;
      await storeSave(userId, loaded.save,
        `Devolução de escrow do programa do universo ${program.id}`);
      await notify(db, userId, 'reward', 'Escrow devolvido',
        `Programa "${program.title}" ${status === 'expired' ? 'venceu sem meta' : 'foi cancelado'}; sua contribuição voltou.`);
    }
    await db.run('UPDATE uni_programs SET status = ?, completed_at = ? WHERE id = ?',
      [status, Date.now(), program.id]);
    await history('programa', `Programa ${status}: ${program.title}`,
      'Escrow devolvido.', program.owner_id);
  }
  async function completeProgram(program) {
    const view = await programView(program, null);
    const prestige = Math.max(5, Math.round(16 + Math.sqrt(view.fundedCoins) / 5));
    await ensureProfile(program.owner_id);
    await db.run(`UPDATE uni_profiles SET prestige = prestige + ?, updated_at = ?
      WHERE user_id = ?`, [prestige, Date.now(), program.owner_id]);
    const def = uniOrgDef(program.org_id);
    if (world && def) {
      await world.mutate(Date.now(), async ({ state }) => {
        const u = ensureUniverseState(state);
        const org = u.orgs[def.id];
        org.program.progress = clamp(org.program.progress
          + view.fundedCoins, 0, 1e9);
        org.program.playerContributed += view.fundedCoins;
        for (const civ of state.civilizations) {
          if (program.civ_id && civ.id !== program.civ_id) continue;
          u.civs[civ.id].dimensions[def.dimension] = approach(
            u.civs[civ.id].dimensions[def.dimension], 100, 0.04);
          if (program.civ_id && u.civs[civ.id].recovery.active) {
            u.civs[civ.id].recovery.funded += view.fundedCoins;
            u.civs[civ.id].recovery.progress = clamp(
              u.civs[civ.id].recovery.progress
              + Math.min(25, view.fundedCoins / 4000), 0, 100);
          }
        }
        record(u, state.day, 'organizacao', program.civ_id || null,
          `${def.name}: programa de jogador concluído`,
          `"${program.title}" financiado por jogadores reais com escrow `
            + 'validado.',
          'Cooperação multiplayer integrada às civilizações autônomas.');
        return { result: true, changed: true,
          history: [{ day: state.day, category: 'projeto', region: null,
            civId: program.civ_id || null,
            title: `${def.name}: programa concluído`,
            body: `"${program.title}" atingiu a meta com escrow validado.` }] };
      });
    }
    await db.run(`UPDATE uni_programs SET status = 'completed', completed_at = ?
      WHERE id = ?`, [Date.now(), program.id]);
    await history('programa', `Programa concluído: ${program.title}`,
      `Prestígio do universo +${prestige}.`, program.owner_id);
    await notify(db, program.owner_id, 'reward', 'Programa concluído',
      `"${program.title}" atingiu a meta. Prestígio do universo +${prestige}.`);
    return prestige;
  }
  async function expireDue() {
    const expired = await db.all(
      `SELECT * FROM uni_programs WHERE status = 'open' AND ends_at <= ?`,
      [Date.now()]);
    for (const program of expired) await refundProgram(program, 'expired');
  }
  async function memberships(userId) {
    const rows = await db.all(
      'SELECT org_id FROM uni_memberships WHERE user_id = ?', [userId]);
    return rows.map((r) => r.org_id);
  }
  async function overview(user, cfg) {
    const profile = await ensureProfile(user.id);
    const view = await worldView();
    const programs = await db.all(
      `SELECT * FROM uni_programs
       WHERE owner_id = ? OR status = 'open'
       ORDER BY CASE status WHEN 'open' THEN 0 ELSE 1 END, id DESC LIMIT 30`,
      [user.id]);
    const ranking = await db.all(
      `SELECT p.user_id, p.prestige, u.display_name FROM uni_profiles p
       JOIN users u ON u.id = p.user_id
       WHERE p.ranking_opt_in = 1 AND p.prestige > 0
       ORDER BY p.prestige DESC LIMIT 20`);
    const loaded = await loadSave(user.id);
    let personalSettings = cleanUniSettings(null);
    try {
      personalSettings = cleanUniSettings(
        JSON.parse(profile.settings_json || 'null'));
    } catch { /* preferência corrompida volta ao padrão seguro */ }
    return { ok: true, honestyNote: HONESTY_NOTE,
      me: { prestige: Number(profile.prestige) || 0,
        rankingOptIn: !!profile.ranking_opt_in,
        memberships: await memberships(user.id),
        settings: personalSettings,
        integrityNote: UNI_INTEGRITY_NOTE,
        hasSyncedCity: !!loaded,
        coins: loaded ? Math.floor(loaded.save.coins) : null },
      calendar: view.calendar, universe: view.universe,
      programs: await Promise.all(
        programs.map((p) => programView(p, user.id))),
      ranking: ranking.map((r) => ({ userId: r.user_id,
        name: r.display_name, prestige: Number(r.prestige) || 0,
        mine: r.user_id === user.id })),
      limits: cfg };
  }

  async function route({ method, path, url, body, user, cfg }) {
    const ok = (payload, status = 200) => ({ status, body: { ok: true, ...payload } });
    if (method === 'GET' && (path === '/api/universe'
        || path === '/api/universe/report')) {
      const view = await worldView();
      return ok({ honestyNote: HONESTY_NOTE, calendar: view.calendar,
        universe: view.universe,
        intelligence: view.universe.intelligence });
    }
    if (method === 'GET' && path === '/api/universe/timeline') {
      const view = await worldView();
      const category = cleanText(url.searchParams.get('category'), 40) || null;
      const civId = cleanText(url.searchParams.get('civId'), 60) || null;
      const query = cleanText(url.searchParams.get('q'), 80);
      const timeline = view.universe.timeline.filter((h) => {
        if (category && h.category !== category) return false;
        if (civId && h.civId !== civId) return false;
        if (query && !`${h.title} ${h.body} ${h.cause}`.toLowerCase()
          .includes(query.toLowerCase())) return false;
        return true;
      });
      return ok({ honestyNote: HONESTY_NOTE, timeline,
        historyCount: view.universe.historyCount,
        categories: UNI_HISTORY_CATEGORIES,
        note: 'Linha do tempo recente do universo (histórico completo '
          + 'limitado por teto de armazenamento, só eventos reais).' });
    }
    const civMatch = path.match(
      /^\/api\/universe\/civilizations\/([a-z0-9_]+)$/);
    if (method === 'GET' && civMatch) {
      const view = await worldView();
      const civ = view.universe.civilizations
        .find((c) => c.civId === civMatch[1]);
      if (!civ) throw uniError(404, 'Civilização não encontrada.', 'civ_not_found');
      return ok({ honestyNote: HONESTY_NOTE, civilization: civ,
        timeline: view.universe.timeline
          .filter((h) => h.civId === civ.civId) });
    }
    if (method === 'GET' && path === '/api/universe/organizations') {
      const view = await worldView();
      return ok({ honestyNote: HONESTY_NOTE,
        organizations: view.universe.organizations,
        myMemberships: user ? await memberships(user.id) : [] });
    }
    if (!user) return { status: 401, body: { error: 'Faça login para continuar.' } };
    if (path.startsWith('/api/admin/universe/')) {
      if (user.role !== 'admin') {
        return { status: 403, body: { error: 'Acesso restrito à administração.' } };
      }
      if (method === 'GET' && path === '/api/admin/universe/summary') {
        const view = await worldView();
        const counts = {};
        for (const table of ['uni_programs', 'uni_contributions',
          'uni_profiles', 'uni_votes', 'uni_memberships']) {
          counts[table] = Number((await db.get(
            `SELECT COUNT(*) AS n FROM ${table}`)).n);
        }
        return ok({ calendar: view.calendar,
          global: view.universe.global,
          civilizations: view.universe.civilizations.map((c) => ({
            civId: c.civId, capital: c.capital, phase: c.phase,
            vitality: c.vitality, simulated: true })),
          organizations: view.universe.organizations.map((o) => ({
            id: o.id, indicator: o.indicator,
            resolutionsDone: o.resolutionsDone })),
          counts, settings: cfg });
      }
      throw uniError(404, 'Rota administrativa não encontrada.', 'not_found');
    }
    if (method === 'GET' && path === '/api/universe/overview') {
      return { status: 200, body: await overview(user, cfg) };
    }
    const orgAction = path.match(
      /^\/api\/universe\/organizations\/([a-z0-9_]+)\/(join|leave)$/);
    if (method === 'POST' && orgAction) {
      const def = uniOrgDef(orgAction[1]);
      if (!def) throw uniError(404, 'Organização não encontrada.', 'org_not_found');
      await ensureProfile(user.id);
      if (orgAction[2] === 'join') {
        await db.run(`INSERT OR IGNORE INTO uni_memberships
          (user_id, org_id, joined_at) VALUES (?, ?, ?)`,
        [user.id, def.id, Date.now()]);
        await audit(db, user.id, 'universe.org.join', def.id);
      } else {
        await db.run('DELETE FROM uni_memberships WHERE user_id = ? AND org_id = ?',
          [user.id, def.id]);
        await audit(db, user.id, 'universe.org.leave', def.id);
      }
      return ok({ memberships: await memberships(user.id) });
    }
    const voteMatch = path.match(
      /^\/api\/universe\/resolutions\/([a-z0-9_]+)\/vote$/);
    if (method === 'POST' && voteMatch) {
      const def = uniOrgDef(voteMatch[1]);
      if (!def) throw uniError(404, 'Organização não encontrada.', 'org_not_found');
      const member = await db.get(
        'SELECT 1 AS ok FROM uni_memberships WHERE user_id = ? AND org_id = ?',
        [user.id, def.id]);
      if (!member) {
        throw uniError(403, 'Só membros votam nesta organização.', 'not_member');
      }
      const view = await worldView();
      const org = view.universe.organizations.find((o) => o.id === def.id);
      const res = org && org.resolution;
      if (!res || res.result) {
        throw uniError(409, 'Nenhuma resolução aberta nesta organização.',
          'no_resolution');
      }
      const approve = !!body.approve;
      const existing = await db.get(
        'SELECT id FROM uni_votes WHERE user_id = ? AND resolution_id = ?',
        [user.id, res.id]);
      if (existing) {
        throw uniError(409,
          'Você já votou nesta resolução (1 voto por membro, sem troca).',
          'already_voted');
      }
      await db.run(`INSERT INTO uni_votes
        (user_id, org_id, resolution_id, approve, created_at)
        VALUES (?, ?, ?, ?, ?)`,
      [user.id, def.id, res.id, approve ? 1 : 0, Date.now()]);
      if (world) {
        await world.mutate(Date.now(), async ({ state }) => {
          const u = ensureUniverseState(state);
          const current = u.orgs[def.id].resolution;
          if (current && current.id === res.id && !current.result) {
            if (approve) current.playerYes += 1;
            else current.playerNo += 1;
            return { result: true, changed: true, history: [] };
          }
          return { result: false, changed: false, history: [] };
        });
      }
      await audit(db, user.id, 'universe.resolution.vote',
        `${res.id} ${approve ? 'sim' : 'não'}`);
      return ok({ resolutionId: res.id, approve,
        note: 'Peso igual ao de cada civilização (teto anti-manipulação).' });
    }
    if (method === 'POST' && path === '/api/universe/programs') {
      const orgId = cleanText(body.orgId, 60);
      const civId = cleanText(body.civId, 60) || null;
      const title = cleanText(body.title, 80);
      const goalCoins = clamp(int(body.goalCoins), 1000, cfg.programGoalMax);
      const def = uniOrgDef(orgId);
      if (!def) throw uniError(400, 'Organização desconhecida.', 'bad_org');
      if (title.length < 3) throw uniError(400, 'Dê um título ao programa.', 'bad_title');
      ensureCleanText(title);
      const fingerprint = JSON.stringify({ orgId, civId, title, goalCoins });
      const replay = await idemReplay(user.id, body.idempotencyKey, fingerprint);
      if (replay) return { status: 200, body: replay };
      await requireSave(user.id);
      const member = await db.get(
        'SELECT 1 AS ok FROM uni_memberships WHERE user_id = ? AND org_id = ?',
        [user.id, orgId]);
      if (!member) {
        throw uniError(403, 'Adira à organização antes de abrir um programa.',
          'not_member');
      }
      if (civId) {
        const view = await worldView();
        if (!view.universe.civilizations.some((c) => c.civId === civId)) {
          throw uniError(404, 'Civilização não encontrada.', 'civ_not_found');
        }
      }
      const open = Number((await db.get(
        `SELECT COUNT(*) AS n FROM uni_programs
         WHERE owner_id = ? AND status = 'open'`, [user.id])).n);
      if (open >= cfg.maxOpenProgramsPerPlayer) {
        throw uniError(409, 'Limite de programas abertos atingido.', 'limit');
      }
      const inserted = await db.run(`INSERT INTO uni_programs
        (owner_id, org_id, civ_id, kind, title, goal_coins, status, ends_at, created_at)
        VALUES (?, ?, ?, ?, ?, ?, 'open', ?, ?)`,
      [user.id, orgId, civId, def.programKind, title, goalCoins,
        Date.now() + 30 * 24 * 3600 * 1000, Date.now()]);
      const program = await db.get('SELECT * FROM uni_programs WHERE id = ?',
        [inserted.lastInsertRowid]);
      await history('programa', `Programa aberto: ${title}`, def.desc, user.id);
      await audit(db, user.id, 'universe.program.create', `${orgId} ${title}`);
      const payload = { ok: true, program: await programView(program, user.id) };
      await idemStore(user.id, body.idempotencyKey, fingerprint, payload);
      return { status: 201, body: payload };
    }
    const programMatch = path.match(
      /^\/api\/universe\/programs\/(\d+)\/(contribute|cancel)$/);
    if (method === 'POST' && programMatch) {
      const programId = int(programMatch[1]);
      const action = programMatch[2];
      const program = await db.get(
        'SELECT * FROM uni_programs WHERE id = ?', [programId]);
      if (!program) throw uniError(404, 'Programa não encontrado.', 'not_found');
      if (action === 'contribute') {
        const coinsReplay = clamp(int(body.coins), 1, cfg.programGoalMax);
        const replay = await idemReplay(user.id, body.idempotencyKey,
          JSON.stringify({ programId, coins: coinsReplay }));
        if (replay) return { status: 200, body: replay };
      }
      if (program.status !== 'open') {
        throw uniError(409, 'Programa já encerrado.', 'closed');
      }
      if (action === 'cancel') {
        if (program.owner_id !== user.id) {
          throw uniError(403, 'Só o dono cancela o programa.', 'forbidden');
        }
        await refundProgram(program, 'cancelled');
        return ok({ program: await programView(
          await db.get('SELECT * FROM uni_programs WHERE id = ?', [programId]),
          user.id) });
      }
      const coins = clamp(int(body.coins), 1, cfg.programGoalMax);
      const fingerprint = JSON.stringify({ programId, coins });
      const loaded = await requireSave(user.id);
      if (Math.floor(loaded.save.coins) < coins) {
        throw uniError(409, 'Moedas insuficientes na cidade sincronizada.',
          'insufficient_coins');
      }
      loaded.save.coins = Math.floor(loaded.save.coins) - coins;
      if (await storeSave(user.id, loaded.save,
        `Programa do universo ${programId} (escrow)`) === null) {
        throw uniError(422, 'Save fora dos limites após a operação.', 'bad_save');
      }
      await db.run(`INSERT INTO uni_contributions
        (program_id, user_id, coins, idempotency_key, created_at)
        VALUES (?, ?, ?, ?, ?)`,
      [programId, user.id, coins, body.idempotencyKey || null, Date.now()]);
      let view = await programView(program, user.id);
      let prestige = null;
      if (view.fundedCoins >= view.goalCoins) {
        prestige = await completeProgram(program);
        view = await programView(await db.get(
          'SELECT * FROM uni_programs WHERE id = ?', [programId]), user.id);
      }
      await audit(db, user.id, 'universe.program.contribute',
        `${programId} 🪙${coins}`);
      const payload = { ok: true, program: view, prestige };
      await idemStore(user.id, body.idempotencyKey, fingerprint, payload);
      return { status: 200, body: payload };
    }
    if (method === 'POST' && path === '/api/universe/ranking') {
      await ensureProfile(user.id);
      await db.run(`UPDATE uni_profiles SET ranking_opt_in = ?, updated_at = ?
        WHERE user_id = ?`, [body.optIn ? 1 : 0, Date.now(), user.id]);
      return ok({ rankingOptIn: !!body.optIn });
    }
    if (method === 'POST' && path === '/api/universe/settings') {
      await ensureProfile(user.id);
      const personal = cleanUniSettings(body.settings || body);
      await db.run(`UPDATE uni_profiles SET settings_json = ?, updated_at = ?
        WHERE user_id = ?`,
      [JSON.stringify(personal), Date.now(), user.id]);
      return ok({ settings: personal, integrityNote: UNI_INTEGRITY_NOTE,
        appliedToSharedWorld: false });
    }
    throw uniError(404, 'Rota do universo não encontrada.', 'not_found');
  }

  async function handle({ method, path, url, body = {}, user }) {
    const isUni = path.startsWith('/api/universe');
    const isAdmin = path.startsWith('/api/admin/universe/');
    if (!isUni && !isAdmin) return null;
    try {
      return await withLock(async () => {
        await expireDue();
        const cfg = await settings();
        return route({ method, path, url, body, user, cfg });
      });
    } catch (err) {
      if (err && err.status) {
        return { status: err.status,
          body: { error: err.message, ...(err.code ? { code: err.code } : {}),
            ...(err.extra || {}) } };
      }
      throw err;
    }
  }

  async function cleanupUser(userId) {
    return withLock(async () => {
      const open = await db.all(
        `SELECT * FROM uni_programs WHERE owner_id = ? AND status = 'open'`,
        [userId]);
      for (const program of open) await refundProgram(program, 'cancelled');
      await db.run('DELETE FROM uni_votes WHERE user_id = ?', [userId]);
      await db.run('DELETE FROM uni_memberships WHERE user_id = ?', [userId]);
      await db.run('DELETE FROM uni_profiles WHERE user_id = ?', [userId]);
    });
  }
  return { handle, cleanupUser, settings };
}
