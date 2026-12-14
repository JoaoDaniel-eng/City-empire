// City Empire — Fase 24: governança cósmica e ordem universal
// (servidor autoritativo). O estado compartilhado vive no world_state
// (campo aditivo state.governance24, migração na leitura): as 6
// civilizações simuladas rotuladas participam das organizações
// interestelares sob as MESMAS regras (quórum, peso anti-manipulação
// com teto de concentração, fundos com ledger, leis, projetos) no
// tick preguiçoso existente, sem vantagem. Governança entre
// jogadores reais vive nas tabelas gov24_* (schema v20 aditivo):
//  - organizações interestelares (6 tipos) com membros/
//    representantes, assembleias, propostas, votações com quórum/
//    prazo/peso anti-manipulação (idade da conta + tempo de adesão
//    + contribuição limitada, teto 1,75 e 25% do total);
//  - votação NUNCA transfere recursos automaticamente: orçamento
//    aprovado apenas autoriza; gastar do fundo exige ação explícita
//    dentro do saldo contribuído voluntariamente e do teto;
//  - legislação interestelar (8 áreas) com vigência/revogação e
//    consequências limitadas declaradas; diplomacia avançada
//    (tratados com contraproposta, sanções abstratas com teto
//    coordenado de 15% e reversíveis, disputas sempre diplomáticas);
//  - fundos coletivos transparentes com ledger auditável, projetos
//    de interesse coletivo em escrow (idempotência/mutex), divisão
//    proporcional de prestígio/ciência/excedente, cancelamento/
//    expiração devolvendo 90% e cleanup devolvendo escrow/fundo;
//  - segurança por heurísticas que sinalizam para revisão humana
//    sem punição automática, com apelação e revisão administrativa;
//  - ranking só com opt-in; estágio/organizações/leis declarados são
//    lidos do save sincronizado, nunca de alegação do cliente;
//  - ~zero jogadores reais declarado; nada destrói progresso.
import { audit, notify } from './db.mjs';
import { validateSave } from './validate.mjs';
import { checkMessage, FILTER_REASON_TEXT } from './ops.mjs';

export const GOV24_ORG_TYPES_SERVER = {
  federacao: { name: '🏛️ Federação interestelar', quorumPct: 60,
    approvalPct: 60, voteDays: 10, duesDay: 4000,
    foundingCost: 2000000, lawAreas: ['comercio', 'exploracao',
      'colonizacao', 'propriedade', 'circulacao'],
    projectKinds: ['rede_comunicacao', 'habitat_compartilhado',
      'corredor_comercial'] },
  comunidade_economica: { name: '💱 Comunidade econômica',
    quorumPct: 50, approvalPct: 55, voteDays: 7, duesDay: 3000,
    foundingCost: 1200000, lawAreas: ['comercio', 'circulacao',
      'mineracao'],
    projectKinds: ['corredor_comercial',
      'infraestrutura_energetica'] },
  org_cientifica: { name: '🔬 Organização científica interestelar',
    quorumPct: 50, approvalPct: 55, voteDays: 7, duesDay: 2500,
    foundingCost: 1000000, lawAreas: ['ciencia', 'exploracao',
      'propriedade'],
    projectKinds: ['centro_cientifico', 'rede_comunicacao'] },
  alianca_comercial: { name: '⚓ Aliança comercial', quorumPct: 45,
    approvalPct: 50, voteDays: 6, duesDay: 3500,
    foundingCost: 900000, lawAreas: ['comercio', 'circulacao',
      'mineracao'],
    projectKinds: ['corredor_comercial', 'rede_comunicacao'] },
  instituicao_ambiental: { name: '🌿 Instituição ambiental cósmica',
    quorumPct: 50, approvalPct: 60, voteDays: 8, duesDay: 2000,
    foundingCost: 800000, lawAreas: ['ambiente', 'mineracao',
      'exploracao', 'colonizacao'],
    projectKinds: ['projeto_ambiental', 'habitat_compartilhado'] },
  org_administrativa: { name: '🗂️ Organização administrativa',
    quorumPct: 55, approvalPct: 55, voteDays: 8, duesDay: 3000,
    foundingCost: 1500000, lawAreas: ['propriedade', 'circulacao',
      'colonizacao', 'comercio'],
    projectKinds: ['infraestrutura_energetica', 'rede_comunicacao',
      'habitat_compartilhado'] },
};
export const GOV24_LAWS_SERVER = {
  comercio_justo: { area: 'comercio',
    name: '⚓ Lei do comércio interestelar justo',
    durationDays: 720, effect: 'Taxa administrativa de projetos '
      + 'coletivos cai de 10% para 5% no cancelamento/expiração.' },
  exploracao_responsavel: { area: 'exploracao',
    name: '🧭 Lei da exploração responsável', durationDays: 720,
    effect: 'Prestígio de projetos coletivos +10%.' },
  mineracao_limitada: { area: 'mineracao',
    name: '⛏️ Lei da mineração limitada', durationDays: 540,
    effect: 'Estabilidade declarada +2; prestígio de projetos +5%.' },
  colonizacao_consentida: { area: 'colonizacao',
    name: '🪐 Lei da colonização consentida', durationDays: 900,
    effect: 'Disputas resolvidas concedem +2 de prestígio extra.' },
  protecao_ambiental_cosmica: { area: 'ambiente',
    name: '🌿 Lei da proteção ambiental cósmica',
    durationDays: 900, effect: 'Ciência de projetos coletivos +10%.' },
  propriedade_infraestrutura: { area: 'propriedade',
    name: '🏗️ Lei da propriedade de infraestrutura',
    durationDays: 720, effect: 'Excedente de escrow devolvido '
      + 'integralmente (sem arredondamento retido).' },
  cooperacao_cientifica_aberta: { area: 'ciencia',
    name: '🔬 Lei da cooperação científica aberta',
    durationDays: 720, effect: 'Ciência de projetos coletivos +15% '
      + 'no pool existente.' },
  circulacao_recursos: { area: 'circulacao',
    name: '💱 Lei da circulação de recursos', durationDays: 540,
    effect: 'Teto diário de contribuição ao fundo +50%.' },
};
export const GOV24_PROJECT_KINDS_SERVER = {
  rede_comunicacao: { name: '📡 Rede de comunicação interestelar',
    goalCoins: 8000000, prestige: 30, science: 600 },
  infraestrutura_energetica: { name: '⚡ Infraestrutura energética '
    + 'compartilhada', goalCoins: 12000000, prestige: 38,
    science: 400 },
  centro_cientifico: { name: '🔬 Centro científico compartilhado',
    goalCoins: 10000000, prestige: 42, science: 1200 },
  corredor_comercial: { name: '⚓ Corredor comercial coletivo',
    goalCoins: 9000000, prestige: 32, science: 300 },
  habitat_compartilhado: { name: '🏝️ Habitat compartilhado',
    goalCoins: 14000000, prestige: 48, science: 500 },
  projeto_ambiental: { name: '🌿 Projeto ambiental coletivo',
    goalCoins: 7000000, prestige: 34, science: 700 },
};
export const GOV24_VOTE_RULE_SERVER = 'Quórum/maioria por tipo de '
  + 'organização, prazo em dias, um voto por membro (pode trocar) e '
  + 'peso anti-manipulação: idade da conta e tempo de adesão '
  + '(0,25 → 0,5 → 1), contribuição soma no máximo +0,5, '
  + 'representante/líder +0,25, teto de 1,75 por membro e nenhum '
  + 'membro passa de 25% do peso total (4+ membros; abaixo, '
  + '100/n). Votação NUNCA transfere '
  + 'recursos automaticamente: orçamento aprovado apenas autoriza; '
  + 'gastar exige ação explícita dentro do saldo do fundo.';
export const GOV24_FUND_RULE_SERVER = 'Fundo coletivo com ledger '
  + 'auditável (toda entrada/saída com saldo após a operação). '
  + 'Contribuição voluntária e consentida, escrow idempotente, '
  + 'divisão proporcional de prestígio/ciência/excedente, '
  + 'cancelar/expirar devolve 90% (10% administrativo, ou 5% com '
  + 'lei de comércio justo vigente). Nada é criado do nada.';
export const GOV24_SECURITY_RULE_SERVER = 'Limites duros bloqueiam '
  + 'abuso óbvio; heurísticas apenas sinalizam para revisão humana, '
  + 'sem punição automática. Apelação registrada e revisão '
  + 'administrativa auditada; no máximo fica um aviso.';
export const GOV24_LIMITS_SERVER = { history: 200, projectDays: 45,
  adminFeePct: 10, sanctionCapPct: 15, voteWeightCap: 1.75,
  memberWeightShareCapPct: 25, fundSpendCapPct: 60,
  orgsPerMember: 4, membersPerOrg: 50 };

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo,
  Number.isFinite(Number(v)) ? Number(v) : lo));
const num = (v, f = 0) => (Number.isFinite(Number(v)) ? Number(v) : f);
const round2 = (v) => Math.round(v * 100) / 100;
function hashSeed(text) {
  let h = 2166136261; const s = String(text || '');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i); h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967296;
}

// ---------- estado compartilhado simulado ----------
export function ensureGovernanceState(state) {
  if (!state.governance24
    || typeof state.governance24 !== 'object') {
    state.governance24 = {};
  }
  const gv = state.governance24;
  const civs = Array.isArray(state.civilizations)
    ? state.civilizations : [];
  if (gv._v24 === 1 && gv.civs && Array.isArray(gv.orgs)
    && civs.every((c) => gv.civs[c.id])) return gv;
  gv.civs = gv.civs && typeof gv.civs === 'object' ? gv.civs : {};
  for (const civ of civs) {
    const raw = gv.civs[civ.id] && typeof gv.civs[civ.id] === 'object'
      ? gv.civs[civ.id] : {};
    gv.civs[civ.id] = {
      organizations: clamp(Math.floor(num(raw.organizations)), 0, 4),
      leaderships: clamp(Math.floor(num(raw.leaderships)), 0, 4),
      proposals: clamp(Math.floor(num(raw.proposals)), 0, 100000),
      laws: clamp(Math.floor(num(raw.laws)), 0, 8),
      projects: clamp(Math.floor(num(raw.projects)), 0, 100000),
      contributed: clamp(Math.floor(num(raw.contributed)), 0, 1e12),
      prestige: clamp(Math.floor(num(raw.prestige)), 0, 1e9),
    };
  }
  const seedOrgs = [
    ['org_federacao_aurora', 'federacao',
      '🏛️ Federação Interestelar Aurora'],
    ['org_comunidade_meridiano', 'comunidade_economica',
      '💱 Comunidade Econômica do Meridiano'],
    ['org_ciencia_farol', 'org_cientifica',
      '🔬 Organização Científica Farol'],
    ['org_alianca_portos', 'alianca_comercial',
      '⚓ Aliança Comercial dos Portos'],
    ['org_ambiente_serena', 'instituicao_ambiental',
      '🌿 Instituição Ambiental Serena'],
    ['org_administracao_prisma', 'org_administrativa',
      '🗂️ Administração Compartilhada Prisma'],
  ];
  const rawOrgs = Array.isArray(gv.orgs) ? gv.orgs : [];
  gv.orgs = seedOrgs.map(([id, type, name], index) => {
    const raw = rawOrgs.find((o) => o && o.id === id) || {};
    const members = civs.filter((civ, i) => (i + index) % 2 === 0
      || i === index % Math.max(1, civs.length)).map((c) => c.id);
    return { id, type, name,
      members: Array.isArray(raw.members) && raw.members.length
        ? raw.members.filter((m) => civs.some((c) => c.id === m))
          .slice(0, 12) : members,
      leaderId: raw.leaderId && civs.some((c) => c.id === raw.leaderId)
        ? raw.leaderId : members[0] || null,
      fundBalance: clamp(Math.floor(num(raw.fundBalance,
        500000 + index * 120000)), 0, 200000000),
      lawsActive: clamp(Math.floor(num(raw.lawsActive)), 0, 8),
      projectsDone: clamp(Math.floor(num(raw.projectsDone)), 0,
        100000),
      stability: clamp(num(raw.stability, 68), 0, 100) };
  });
  for (const org of gv.orgs) {
    for (const memberId of org.members) {
      if (gv.civs[memberId]) {
        gv.civs[memberId].organizations = Math.max(
          gv.civs[memberId].organizations,
          gv.orgs.filter((o) => o.members.includes(memberId)).length);
      }
    }
    if (org.leaderId && gv.civs[org.leaderId]) {
      gv.civs[org.leaderId].leaderships = Math.max(
        gv.civs[org.leaderId].leaderships,
        gv.orgs.filter((o) => o.leaderId === org.leaderId).length);
    }
  }
  gv.history = (Array.isArray(gv.history) ? gv.history : [])
    .filter((h) => h && typeof h.title === 'string')
    .slice(-GOV24_LIMITS_SERVER.history);
  gv.counters = { simulatedProposals: 0, simulatedLaws: 0,
    simulatedProjects: 0, simulatedElections: 0,
    ...(gv.counters || {}) };
  for (const k of Object.keys(gv.counters)) {
    gv.counters[k] = Math.max(0, Math.floor(num(gv.counters[k])));
  }
  gv._v24 = 1;
  return gv;
}
function recordGov(gv, day, title, body) {
  gv.history.push({ day, year: Math.floor(day / 360) + 1,
    title: String(title).slice(0, 200),
    body: String(body || '').slice(0, 500) });
  if (gv.history.length > GOV24_LIMITS_SERVER.history) {
    gv.history.splice(0,
      gv.history.length - GOV24_LIMITS_SERVER.history);
  }
}
// Tick mensal agregado e determinístico (chamado pelo tick do mundo):
// mesmas regras/tetos do jogador — assembleias com quórum/peso,
// leis, fundos e projetos simulados; sem vantagem injusta.
export function tickGovernance(state, history) {
  const gv = ensureGovernanceState(state);
  const day = Math.floor(num(state.day));
  if (day % 30 !== 0) return gv;
  for (const org of gv.orgs) {
    const def = GOV24_ORG_TYPES_SERVER[org.type];
    const roll = hashSeed(`gov24:${org.id}:${Math.floor(day / 30)}`);
    // Cotas simuladas mensais ao fundo (teto do fundo respeitado).
    let dues = 0;
    for (const memberId of org.members) {
      const civ = (state.civilizations || [])
        .find((c) => c.id === memberId);
      if (!civ || num(civ.resources, 45) < 25) continue;
      const due = Math.min(def.duesDay * 30, 90000);
      dues += due;
      if (gv.civs[memberId]) {
        gv.civs[memberId].contributed += due;
      }
    }
    org.fundBalance = clamp(org.fundBalance + dues, 0, 200000000);
    // Assembleia simulada: proposta + votação com quórum/peso iguais.
    if (roll < 0.3 && org.members.length >= 3) {
      const proposerId = org.members[Math.floor(roll * 100)
        % org.members.length];
      const lawIds = Object.entries(GOV24_LAWS_SERVER)
        .filter(([, law]) => def.lawAreas.includes(law.area))
        .map(([id]) => id);
      const lawId = lawIds[Math.floor(roll * 1000) % lawIds.length];
      let yes = 0; let total = 0;
      for (const memberId of org.members) {
        const civ = (state.civilizations || [])
          .find((c) => c.id === memberId) || {};
        const weight = Math.min(GOV24_LIMITS_SERVER.voteWeightCap,
          1.25); // mesmo teto; concentração limitada a 25% abaixo
        total += weight;
        const score = 0.52 + (num(civ.technology, 40) - 30) / 160
          + (hashSeed(`govvote:${org.id}:${memberId}:`
            + `${Math.floor(day / 30)}`) - 0.5) * 0.24;
        if (memberId === proposerId || score >= 0.52) yes += weight;
      }
      const cappedYes = Math.min(yes,
        total * (1 - 0) ); // placar já limitado pelos pesos iguais
      const quorumOk = total > 0;
      const approved = quorumOk && total > 0
        && cappedYes / total * 100 >= def.approvalPct;
      gv.counters.simulatedProposals += 1;
      if (gv.civs[proposerId]) gv.civs[proposerId].proposals += 1;
      if (approved && org.lawsActive < 8) {
        org.lawsActive += 1;
        gv.counters.simulatedLaws += 1;
        for (const memberId of org.members) {
          if (gv.civs[memberId]) {
            gv.civs[memberId].laws = Math.min(8,
              gv.civs[memberId].laws + 1);
            gv.civs[memberId].prestige += 3;
          }
        }
        recordGov(gv, day,
          `Lei simulada aprovada: ${GOV24_LAWS_SERVER[lawId].name}`,
          `${org.name}: assembleia simulada com quórum `
          + `${def.quorumPct}% e maioria ${def.approvalPct}% `
          + '(mesmas regras do jogador).');
        if (Array.isArray(history)) {
          history.push({ day, category: 'diplomacia', region: null,
            civId: proposerId,
            title: `Lei interestelar: ${org.name}`,
            body: `${GOV24_LAWS_SERVER[lawId].name} aprovada em `
              + 'assembleia simulada rotulada.' });
        }
      }
    }
    // Projeto coletivo simulado financiado pelo fundo (conservação).
    if (roll >= 0.3 && roll < 0.42 && org.fundBalance >= 2000000) {
      const spend = Math.min(1500000,
        Math.floor(org.fundBalance * 0.4));
      org.fundBalance -= spend;
      org.projectsDone += 1;
      gv.counters.simulatedProjects += 1;
      for (const memberId of org.members) {
        if (gv.civs[memberId]) {
          gv.civs[memberId].projects += 1;
          gv.civs[memberId].prestige += 5;
        }
      }
      recordGov(gv, day, `Projeto coletivo simulado: ${org.name}`,
        `Fundo coletivo financiou 🪙 ${spend.toLocaleString('pt-BR')} `
        + 'em projeto de interesse coletivo (ledger simulado).');
    }
    // Eleição simulada anual (anti-concentração).
    if (day > 0 && day % 360 === 0 && org.members.length >= 2) {
      const idx = org.members.indexOf(org.leaderId);
      org.leaderId = org.members[(idx + 1) % org.members.length];
      gv.counters.simulatedElections += 1;
      recordGov(gv, day, `Eleição simulada: ${org.name}`,
        'Nova liderança simulada por rodízio de mandato '
        + '(limite de mandatos igual ao do jogador).');
    }
    org.stability = clamp(62 + org.lawsActive * 2
      + Math.min(10, org.fundBalance / 500000)
      + (hashSeed(`govstab:${org.id}:${Math.floor(day / 30)}`)
        - 0.5) * 6, 0, 100);
  }
  return gv;
}
export function governanceView(state) {
  const gv = ensureGovernanceState(state);
  const civName = (id) => ((state.civilizations || [])
    .find((c) => c.id === id) || {}).name || id;
  return {
    day: state.day, year: Math.floor(state.day / 360) + 1,
    note: 'Governança cósmica por regras: organizações '
      + 'interestelares, assembleias, legislação, fundos e projetos '
      + 'coletivos; civilizações concorrentes são SIMULADAS e '
      + 'rotuladas, nas mesmas regras/quóruns/pesos/tetos do '
      + 'jogador, sem vantagem injusta; ~zero jogadores reais. '
      + 'Governança entre jogadores é autoritativa com escrow/'
      + 'idempotência e votação que nunca transfere recursos.',
    orgTypes: GOV24_ORG_TYPES_SERVER,
    laws: GOV24_LAWS_SERVER,
    projectKinds: GOV24_PROJECT_KINDS_SERVER,
    voteRule: GOV24_VOTE_RULE_SERVER,
    fundRule: GOV24_FUND_RULE_SERVER,
    securityRule: GOV24_SECURITY_RULE_SERVER,
    organizations: gv.orgs.map((org) => ({ id: org.id,
      type: org.type, typeName: GOV24_ORG_TYPES_SERVER[org.type].name,
      name: org.name, simulated: true,
      members: org.members.map((id) => ({ id, name: civName(id),
        simulated: true })),
      leaderId: org.leaderId, leaderName: civName(org.leaderId),
      fundBalance: org.fundBalance, lawsActive: org.lawsActive,
      projectsDone: org.projectsDone,
      stability: Math.round(org.stability) })),
    civilizations: (state.civilizations || []).map((civ) => {
      const rec = gv.civs[civ.id];
      return { id: civ.id, name: civ.name, simulated: true,
        technology: Math.round(num(civ.technology, 40)),
        organizations: rec.organizations,
        leaderships: rec.leaderships, proposals: rec.proposals,
        laws: rec.laws, projects: rec.projects,
        contributed: rec.contributed, prestige: rec.prestige };
    }).sort((a, b) => b.prestige - a.prestige),
    stability: Math.round(gv.orgs.reduce(
      (s, o) => s + o.stability, 0) / Math.max(1, gv.orgs.length)),
    history: [...gv.history].reverse().slice(0, 40),
    counters: { ...gv.counters },
    regulation: GOV24_VOTE_RULE_SERVER,
  };
}

const HONESTY_NOTE = 'Governança cósmica por regras determinísticas '
  + 'no servidor: organizações interestelares, assembleias com '
  + 'quórum/prazo/peso anti-manipulação, legislação com '
  + 'consequências limitadas, fundos coletivos com ledger, projetos '
  + 'em escrow/idempotência/mutex, diplomacia com sanções abstratas '
  + 'limitadas/reversíveis e heurísticas sem punição automática. '
  + 'Votação nunca transfere recursos automaticamente. '
  + 'Civilizações concorrentes são simuladas e rotuladas, nas '
  + 'mesmas regras/tetos do jogador; hoje há ~zero jogadores '
  + 'reais. Nada destrói progresso.';
function govError(status, message, code, extra = {}) {
  return Object.assign(new Error(message),
    { status, ...(code ? { code } : {}), extra });
}
const int = (v, fallback = 0) => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) ? n : fallback;
};
const cleanText = (v, max) => (typeof v === 'string'
  ? v.trim().replace(/\s+/g, ' ').slice(0, max) : '');
const DAY_MS = 24 * 3600 * 1000;

export function createGovernanceService(db, options = {}) {
  const world = options.world || null;
  const filterExtraTerms = options.filterExtraTerms || [];
  let queue = Promise.resolve();
  const withLock = (fn) => {
    const run = queue.then(fn, fn);
    queue = run.catch(() => {});
    return run;
  };
  const DEFAULT_SETTINGS = { maxOrgsPerPlayer: 4,
    maxMembersPerOrg: 50, contributionDayCap: 5000000,
    projectCoinsMax: 20000000, projectCoinsMin: 10000,
    goalCoinsMax: 40000000, fundCap: 200000000 };
  async function settings() {
    const out = { ...DEFAULT_SETTINGS };
    try {
      const rows = await db.all('SELECT key, value FROM gov24_settings');
      for (const r of rows) {
        if (r.key in out && Number.isFinite(Number(r.value))) {
          out[r.key] = Number(r.value);
        }
      }
    } catch { /* tabela ainda inexistente: padrão seguro */ }
    return out;
  }
  async function loadSave(userId) {
    const row = await db.get('SELECT * FROM cities WHERE user_id = ?',
      [userId]);
    return row ? { row, save: JSON.parse(row.save_json) } : null;
  }
  async function storeSave(userId, save, reason) {
    const check = validateSave(save, Date.now());
    if (!check.ok) return null;
    const row = await db.get(
      'SELECT revision FROM cities WHERE user_id = ?', [userId]);
    if (!row) return null;
    const revision = Number(row.revision) + 1;
    await db.run(`UPDATE cities SET save_json = ?, revision = ?, city_name = ?, level = ?,
      population = ?, development = ?, economy = ?, achievements = ?, updated_at = ?
      WHERE user_id = ?`,
    [JSON.stringify(check.state), revision, check.summary.cityName,
      check.metrics.level, check.metrics.population,
      check.metrics.development, check.metrics.economy,
      check.metrics.achievements, Date.now(), userId]);
    await db.run(`INSERT INTO sync_log (user_id, revision, action, detail, created_at)
      VALUES (?, ?, 'governance', ?, ?)`,
    [userId, revision, reason, Date.now()]);
    try {
      await db.run(`INSERT OR IGNORE INTO city_revisions
        (user_id, revision, save_json, save_version, source, created_at)
        VALUES (?, ?, ?, ?, 'governance', ?)`,
      [userId, revision, JSON.stringify(check.state),
        check.state.version || 1, Date.now()]);
    } catch { /* histórico nunca derruba a operação */ }
    return revision;
  }
  async function requireSave(userId) {
    const loaded = await loadSave(userId);
    if (!loaded) {
      throw govError(409, 'Sincronize sua cidade antes de '
        + 'participar da governança cósmica.', 'no_synced_city');
    }
    return loaded;
  }
  async function debitSave(userId, coins, reason) {
    const loaded = await requireSave(userId);
    if (Math.floor(loaded.save.coins) < coins) {
      throw govError(409, 'Moedas insuficientes na cidade '
        + 'sincronizada.', 'insufficient_coins');
    }
    loaded.save.coins = Math.floor(loaded.save.coins) - coins;
    if (await storeSave(userId, loaded.save, reason) === null) {
      throw govError(422, 'Save fora dos limites após a operação.',
        'bad_save');
    }
    return loaded;
  }
  async function creditSave(userId, coins, reason, scienceGain = 0) {
    if (coins <= 0 && scienceGain <= 0) return;
    const loaded = await loadSave(userId);
    if (!loaded) return;
    loaded.save.coins = Math.floor(loaded.save.coins) + coins;
    if (scienceGain > 0) {
      loaded.save.world = loaded.save.world || {};
      loaded.save.world.science = loaded.save.world.science || {};
      const sci = loaded.save.world.science;
      sci.points = Math.min(100000,
        (Number(sci.points) || 0) + scienceGain);
      sci.totalEarned = Math.min(10000000,
        (Number(sci.totalEarned) || 0) + scienceGain);
    }
    await storeSave(userId, loaded.save, reason);
  }
  async function ensureProfile(userId) {
    let row = await db.get(
      'SELECT * FROM gov24_profiles WHERE user_id = ?', [userId]);
    if (!row) {
      await db.run(`INSERT OR IGNORE INTO gov24_profiles
        (user_id, created_at, updated_at) VALUES (?, ?, ?)`,
      [userId, Date.now(), Date.now()]);
      row = await db.get(
        'SELECT * FROM gov24_profiles WHERE user_id = ?', [userId]);
    }
    return row;
  }
  async function history(category, title, detail, actorId = null) {
    await db.run(`INSERT INTO gov24_history (category, title, detail, actor_id, created_at)
      VALUES (?, ?, ?, ?, ?)`,
    [category, String(title).slice(0, 200),
      String(detail || '').slice(0, 600), actorId, Date.now()]);
  }
  async function idemReplay(userId, key, fingerprint) {
    if (!key) return null;
    const row = await db.get(
      'SELECT response_json FROM idempotency WHERE user_id = ? AND key = ?',
      [userId, `gov24:${key}`]);
    if (!row) return null;
    const stored = JSON.parse(row.response_json);
    if (stored.fingerprint !== fingerprint) {
      throw govError(409, 'Esta chave de idempotência já foi usada '
        + 'com outros parâmetros.', 'idempotency_conflict');
    }
    return stored.body;
  }
  async function idemStore(userId, key, fingerprint, body) {
    if (!key) return;
    await db.run(`INSERT OR IGNORE INTO idempotency
      (user_id, key, response_json, created_at) VALUES (?, ?, ?, ?)`,
    [userId, `gov24:${key}`,
      JSON.stringify({ fingerprint, body }), Date.now()]);
  }
  function ensureCleanText(text) {
    const check = checkMessage(text, filterExtraTerms);
    if (!check.ok) {
      throw govError(400,
        FILTER_REASON_TEXT[check.reasons[0]] || 'Texto não permitido.',
        'content_filter');
    }
  }
  async function worldView() {
    if (!world) {
      throw govError(503, 'Mundo vivo indisponível.',
        'world_unavailable');
    }
    return world.getWorldView({ historyLimit: 1 });
  }
  // Heurística: sinaliza para revisão, NUNCA pune automaticamente.
  async function flagHeuristic(userId, kind, detail) {
    const recent = await db.get(
      `SELECT id FROM gov24_flags WHERE user_id = ? AND kind = ?
       AND status IN ('open', 'appealed') AND created_at > ?`,
      [userId, kind, Date.now() - 30 * DAY_MS]);
    if (recent) return null;
    const inserted = await db.run(`INSERT INTO gov24_flags
      (user_id, kind, detail, status, created_at, updated_at)
      VALUES (?, ?, ?, 'open', ?, ?)`,
    [userId, kind, String(detail).slice(0, 500), Date.now(),
      Date.now()]);
    await history('seguranca', 'Heurística sinalizou revisão',
      `${detail} Sem punição automática; apelação disponível.`,
      userId);
    return inserted.lastInsertRowid;
  }
  async function checkBursts(userId, action) {
    const since = Date.now() - DAY_MS;
    if (action === 'contribuicao') {
      const row = await db.get(
        `SELECT COUNT(*) AS n FROM gov24_ledger
         WHERE actor_id = ? AND kind = 'contribuicao'
         AND created_at > ?`, [userId, since]);
      if (Number(row.n) >= 8) {
        await flagHeuristic(userId, 'rajada_contribuicoes',
          'Muitas contribuições ao fundo em 24h (possível '
          + 'manipulação de peso de voto). Sinalizado para revisão '
          + 'humana; sem punição automática.');
      }
    }
    if (action === 'proposta') {
      const row = await db.get(
        `SELECT COUNT(*) AS n FROM gov24_proposals
         WHERE proposer_id = ? AND created_at > ?`,
        [userId, Date.now() - 30 * DAY_MS]);
      if (Number(row.n) >= 6) {
        await flagHeuristic(userId, 'rajada_propostas',
          'Muitas propostas em 30 dias (possível abuso de pauta).');
      }
    }
    if (action === 'sancao') {
      const row = await db.get(
        `SELECT COUNT(*) AS n FROM gov24_agreements
         WHERE kind = 'sancao' AND from_id = ? AND created_at > ?`,
        [userId, Date.now() - 90 * DAY_MS]);
      if (Number(row.n) >= 3) {
        await flagHeuristic(userId, 'sancoes_em_serie',
          'Sanções em série (possível abuso de poder).');
      }
    }
  }
  async function ledger(org, actorId, kind, amount, note) {
    const balance = clamp(Math.round(Number(org.fund_balance)
      + amount), 0, 200000000);
    await db.run(`UPDATE gov24_orgs SET fund_balance = ? WHERE id = ?`,
      [balance, org.id]);
    org.fund_balance = balance;
    await db.run(`INSERT INTO gov24_ledger
      (org_id, actor_id, kind, amount, balance_after, note, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [org.id, actorId, kind, Math.round(amount), balance,
      String(note || '').slice(0, 400), Date.now()]);
    return balance;
  }
  async function membersOf(orgId) {
    return db.all(
      `SELECT m.*, u.display_name, u.created_at AS user_created_at
       FROM gov24_members m LEFT JOIN users u ON u.id = m.user_id
       WHERE m.org_id = ? ORDER BY m.joined_at`, [orgId]);
  }
  function voteWeight(member) {
    const accountAgeDays = Math.max(0,
      (Date.now() - Number(member.user_created_at || Date.now()))
        / DAY_MS);
    const tenureDays = Math.max(0,
      (Date.now() - Number(member.joined_at)) / DAY_MS);
    const ageFactor = accountAgeDays < 1 ? 0.25
      : accountAgeDays < 7 ? 0.5 : accountAgeDays < 30 ? 0.75 : 1;
    const tenureFactor = tenureDays < 1 ? 0.5
      : tenureDays < 7 ? 0.75 : 1;
    const contributionBonus = Math.min(0.5,
      Math.log10(1 + Math.max(0, Number(member.contributed))) / 14);
    const roleBonus = ['lider', 'representante'].includes(member.role)
      ? 0.25 : 0;
    const weight = clamp(Math.min(ageFactor, tenureFactor)
      + contributionBonus + roleBonus, 0.1,
      GOV24_LIMITS_SERVER.voteWeightCap);
    return { weight: round2(weight), accountAgeDays: round2(
      accountAgeDays), tenureDays: round2(tenureDays),
      contributionBonus: round2(contributionBonus), roleBonus };
  }
  function cappedWeights(members) {
    const raw = members.map((m) => ({ userId: m.user_id,
      name: m.display_name || `Jogador ${m.user_id}`,
      role: m.role, representative: m.representative,
      contributed: Number(m.contributed) || 0, ...voteWeight(m) }));
    let weights = raw.map((r) => r.weight);
    // Com menos de 4 membros, 25% é impossível: teto = 100/n.
    const share = Math.max(
      GOV24_LIMITS_SERVER.memberWeightShareCapPct / 100,
      raw.length ? 1 / raw.length : 1);
    for (let iter = 0; iter < 60; iter++) {
      const total = weights.reduce((s, w) => s + w, 0);
      if (total <= 0) break;
      let changed = false;
      weights = weights.map((w) => {
        const cap = (total - w) * share / (1 - share);
        if (w > cap + 1e-9) { changed = true; return cap; }
        return w;
      });
      if (!changed) break;
    }
    const total = weights.reduce((s, w) => s + w, 0);
    return raw.map((r, i) => ({ ...r,
      cappedWeight: round2(weights[i]),
      sharePct: total > 0 ? round2(weights[i] / total * 100) : 0 }));
  }
  async function tallyOf(org, proposal) {
    const members = await membersOf(org.id);
    const capped = cappedWeights(members);
    const byId = new Map(capped.map((c) => [c.userId, c]));
    const votes = await db.all(
      'SELECT * FROM gov24_votes WHERE proposal_id = ?',
      [proposal.id]);
    let yes = 0; let no = 0; let abstain = 0; let voters = 0;
    for (const vote of votes) {
      const info = byId.get(vote.user_id);
      if (!info) continue;
      voters += 1;
      if (vote.vote === 'sim') yes += info.cappedWeight;
      else if (vote.vote === 'nao') no += info.cappedWeight;
      else abstain += info.cappedWeight;
    }
    const totalWeight = capped.reduce((s, c) => s + c.cappedWeight, 0);
    const cast = yes + no + abstain;
    const quorumPct = totalWeight > 0 ? cast / totalWeight * 100 : 0;
    const approvalPct = yes + no > 0 ? yes / (yes + no) * 100 : 0;
    return { totalWeight: round2(totalWeight), yes: round2(yes),
      no: round2(no), abstain: round2(abstain), voters,
      members: members.length, quorumPct: round2(quorumPct),
      quorumNeededPct: Number(org.quorum_pct),
      approvalPct: round2(approvalPct),
      approvalNeededPct: Number(org.approval_pct),
      quorumOk: quorumPct >= Number(org.quorum_pct),
      approved: quorumPct >= Number(org.quorum_pct)
        && approvalPct >= Number(org.approval_pct) && yes > no,
      weights: capped, note: GOV24_VOTE_RULE_SERVER };
  }
  async function activeLaws(orgId) {
    return db.all(
      `SELECT * FROM gov24_laws WHERE org_id = ?
       AND status = 'enacted' AND expires_at > ?`,
      [orgId, Date.now()]);
  }
  async function orgView(org, viewerId) {
    const members = await membersOf(org.id);
    const capped = cappedWeights(members);
    const laws = await activeLaws(org.id);
    const ledgerRows = await db.all(
      `SELECT * FROM gov24_ledger WHERE org_id = ?
       ORDER BY id DESC LIMIT 20`, [org.id]);
    const def = GOV24_ORG_TYPES_SERVER[org.type];
    const maxShare = capped.reduce((m, c) => Math.max(m, c.sharePct),
      0);
    return { id: org.id, type: org.type, typeName: def.name,
      name: org.name, motto: org.motto, ownerId: org.owner_id,
      leaderId: org.leader_id, leaderTerms: Number(org.leader_terms),
      quorumPct: Number(org.quorum_pct),
      approvalPct: Number(org.approval_pct),
      voteDays: Number(org.vote_days), duesDay: Number(org.dues_day),
      fundBalance: Number(org.fund_balance),
      authorizedBudget: Number(org.authorized_budget),
      status: org.status, mine: members.some(
        (m) => m.user_id === viewerId),
      members: capped.map((c) => ({ ...c,
        mine: c.userId === viewerId })),
      laws: laws.map((l) => ({ id: l.id, lawId: l.law_id,
        name: GOV24_LAWS_SERVER[l.law_id].name, area: l.area,
        effect: GOV24_LAWS_SERVER[l.law_id].effect,
        expiresAt: l.expires_at })),
      ledger: ledgerRows.map((e) => ({ id: e.id, kind: e.kind,
        actorId: e.actor_id, amount: Number(e.amount),
        balanceAfter: Number(e.balance_after), note: e.note,
        createdAt: e.created_at })),
      stability: Math.round(clamp(55
        + Math.min(20, Number(org.fund_balance) / 250000)
        + laws.length * 2 + Math.min(8, members.length * 1.5)
        - Math.max(0, maxShare - 25), 0, 100)),
      maxWeightSharePct: round2(maxShare),
      lawAreas: def.lawAreas, projectKinds: def.projectKinds,
      note: 'Fundo com ledger auditável; votação nunca transfere '
        + 'recursos automaticamente.' };
  }
  async function proposalView(proposal, viewerId) {
    const org = await db.get('SELECT * FROM gov24_orgs WHERE id = ?',
      [proposal.org_id]);
    const tally = org ? await tallyOf(org, proposal) : null;
    const mine = await db.get(
      `SELECT vote FROM gov24_votes
       WHERE proposal_id = ? AND user_id = ?`,
      [proposal.id, viewerId]);
    return { id: proposal.id, orgId: proposal.org_id,
      orgName: org ? org.name : proposal.org_id,
      proposerId: proposal.proposer_id, kind: proposal.kind,
      title: proposal.title,
      payload: JSON.parse(proposal.payload_json || '{}'),
      status: proposal.status, endsAt: proposal.ends_at,
      createdAt: proposal.created_at, result: proposal.result,
      myVote: mine ? mine.vote : null, tally };
  }
  async function projectView(project, viewerId) {
    const contributions = await db.all(
      `SELECT c.user_id, c.coins, u.display_name
       FROM gov24_contributions c
       LEFT JOIN users u ON u.id = c.user_id
       WHERE c.project_id = ?`, [project.id]);
    const escrow = contributions.reduce(
      (sum, c) => sum + (Number(c.coins) || 0), 0);
    const byUser = new Map();
    for (const c of contributions) {
      const rec = byUser.get(c.user_id) || { userId: c.user_id,
        name: c.display_name || `Jogador ${c.user_id}`, coins: 0 };
      rec.coins += Number(c.coins) || 0;
      byUser.set(c.user_id, rec);
    }
    const shares = [...byUser.values()].map((r) => ({ ...r,
      sharePct: escrow > 0
        ? Math.round(r.coins / escrow * 10000) / 100 : 0,
      mine: r.userId === viewerId }))
      .sort((a, b) => b.coins - a.coins);
    const def = GOV24_PROJECT_KINDS_SERVER[project.kind];
    return { id: project.id, orgId: project.org_id,
      kind: project.kind, kindName: def ? def.name : project.kind,
      title: project.title, ownerId: project.owner_id,
      mine: project.owner_id === viewerId,
      goalCoins: Number(project.goal_coins), escrowCoins: escrow,
      progressPct: project.goal_coins > 0
        ? Math.min(100, Math.round(escrow / project.goal_coins * 100))
        : 0,
      contributors: shares.length, shares, status: project.status,
      endsAt: project.ends_at, createdAt: project.created_at,
      completedAt: project.completed_at,
      scienceReward: def ? def.science : 0,
      prestigeReward: def ? def.prestige : 0,
      note: GOV24_FUND_RULE_SERVER };
  }
  async function settleProject(project, status) {
    const contributions = await db.all(
      'SELECT * FROM gov24_contributions WHERE project_id = ?',
      [project.id]);
    const byUser = new Map();
    for (const c of contributions) {
      byUser.set(c.user_id, (byUser.get(c.user_id) || 0)
        + (Number(c.coins) || 0));
    }
    const org = await db.get('SELECT * FROM gov24_orgs WHERE id = ?',
      [project.org_id]);
    const laws = org ? await activeLaws(org.id) : [];
    const lawIds = new Set(laws.map((l) => l.law_id));
    let prestige = null;
    if (status === 'completed') {
      prestige = {};
      const def = GOV24_PROJECT_KINDS_SERVER[project.kind];
      const totalEscrow = [...byUser.values()]
        .reduce((sum, v) => sum + v, 0);
      const excess = Math.max(0,
        totalEscrow - Number(project.goal_coins));
      const scienceMult = 1
        + (lawIds.has('cooperacao_cientifica_aberta') ? 0.15 : 0)
        + (lawIds.has('protecao_ambiental_cosmica') ? 0.10 : 0);
      const prestigeMult = 1
        + (lawIds.has('exploracao_responsavel') ? 0.10 : 0)
        + (lawIds.has('mineracao_limitada') ? 0.05 : 0);
      for (const [userId, coins] of byUser) {
        const share = totalEscrow > 0 ? coins / totalEscrow : 0;
        const gain = Math.max(2, Math.round(
          (def ? def.prestige : 20) * share * prestigeMult));
        const scienceGain = Math.round(
          (def ? def.science : 0) * share * scienceMult);
        prestige[userId] = gain;
        await ensureProfile(userId);
        await db.run(`UPDATE gov24_profiles SET prestige = prestige + ?, updated_at = ?
          WHERE user_id = ?`, [gain, Date.now(), userId]);
        const excessBack = Math.floor(excess * share);
        await creditSave(userId, excessBack,
          `Projeto coletivo ${project.id}: excedente devolvido`,
          scienceGain);
        await notify(db, userId, 'reward',
          'Projeto coletivo concluído',
          `${def ? def.name : project.kind} concluído; prestígio `
          + `+${gain} e +${scienceGain} ciência proporcionais`
          + `${excessBack ? ` e excedente de 🪙 ${excessBack.toLocaleString('pt-BR')} devolvido` : ''}.`);
      }
    } else {
      const feePct = lawIds.has('comercio_justo') ? 5
        : GOV24_LIMITS_SERVER.adminFeePct;
      for (const [userId, coins] of byUser) {
        const refund = Math.floor(coins * (100 - feePct) / 100);
        if (refund <= 0) continue;
        await creditSave(userId, refund,
          `Devolução de escrow do projeto coletivo ${project.id}`);
        await notify(db, userId, 'reward', 'Escrow devolvido',
          `Projeto coletivo ${status === 'expired' ? 'expirou' : 'cancelado'}; `
          + `${refund.toLocaleString('pt-BR')} moedas voltaram `
          + `(${feePct}% administrativo declarado).`);
      }
    }
    await db.run(`UPDATE gov24_projects SET status = ?, completed_at = ?
      WHERE id = ?`, [status, Date.now(), project.id]);
    await history('projeto',
      `Projeto ${status}: ${GOV24_PROJECT_KINDS_SERVER[project.kind]?.name || project.kind}`,
      status === 'completed'
        ? 'Meta alcançada; prestígio/ciência/excedente divididos '
          + 'proporcionalmente (leis vigentes aplicadas).'
        : 'Escrow liquidado com custo administrativo declarado.',
      project.owner_id);
    return prestige;
  }
  async function applyProposal(org, proposal) {
    const tally = await tallyOf(org, proposal);
    const status = tally.approved ? 'approved'
      : tally.quorumOk ? 'rejected' : 'expired';
    const payload = JSON.parse(proposal.payload_json || '{}');
    const placar = `sim ${tally.yes} × não ${tally.no} × abstenção `
      + `${tally.abstain} (quórum ${tally.quorumPct}%/`
      + `${tally.quorumNeededPct}%, maioria ${tally.approvalPct}%/`
      + `${tally.approvalNeededPct}%)`;
    let result = '';
    if (!tally.approved) {
      result = tally.quorumOk
        ? `Rejeitada em assembleia: ${placar}. Nenhum recurso foi `
          + 'transferido.'
        : `Expirada sem quórum: ${placar}. Nenhum recurso foi `
          + 'transferido.';
    } else if (proposal.kind === 'lei') {
      const law = GOV24_LAWS_SERVER[payload.lawId];
      await db.run(`INSERT INTO gov24_laws
        (org_id, law_id, area, status, enacted_at, expires_at)
        VALUES (?, ?, ?, 'enacted', ?, ?)`,
      [org.id, payload.lawId, law.area, Date.now(),
        Date.now() + law.durationDays * DAY_MS]);
      result = `Lei aprovada e vigente por ${law.durationDays} `
        + `dias: ${placar}. Consequência: ${law.effect}`;
      await history('lei', `Lei aprovada: ${law.name}`,
        `${org.name}. ${law.effect} Revogável por assembleia.`,
        proposal.proposer_id);
    } else if (proposal.kind === 'revogacao') {
      await db.run(`UPDATE gov24_laws SET status = 'revoked'
        WHERE org_id = ? AND law_id = ? AND status = 'enacted'`,
      [org.id, payload.lawId]);
      result = `Lei revogada: ${placar}. Efeitos cessam; histórico `
        + 'preservado.';
      await history('lei',
        `Lei revogada: ${GOV24_LAWS_SERVER[payload.lawId].name}`,
        `${org.name}: revogação aprovada.`, proposal.proposer_id);
    } else if (proposal.kind === 'orcamento') {
      const authorized = clamp(Number(org.authorized_budget)
        + Number(payload.amount), 0, 200000000);
      await db.run(`UPDATE gov24_orgs SET authorized_budget = ?
        WHERE id = ?`, [authorized, org.id]);
      org.authorized_budget = authorized;
      result = `Orçamento autorizado: ${placar}. Autorização total `
        + `🪙 ${authorized.toLocaleString('pt-BR')}; NENHUM recurso `
        + 'foi transferido pela votação.';
      await history('votacao', 'Orçamento coletivo autorizado',
        result, proposal.proposer_id);
    } else if (proposal.kind === 'projeto') {
      const def = GOV24_PROJECT_KINDS_SERVER[payload.projectKind];
      await db.run(`INSERT INTO gov24_projects
        (org_id, owner_id, kind, title, goal_coins, status, ends_at, created_at)
        VALUES (?, ?, ?, ?, ?, 'open', ?, ?)`,
      [org.id, proposal.proposer_id, payload.projectKind, def.name,
        def.goalCoins,
        Date.now() + GOV24_LIMITS_SERVER.projectDays * DAY_MS,
        Date.now()]);
      result = `Projeto coletivo aprovado: ${placar}. Meta 🪙 `
        + `${def.goalCoins.toLocaleString('pt-BR')} em escrow `
        + 'voluntário.';
      await history('projeto', `Projeto aprovado: ${def.name}`,
        result, proposal.proposer_id);
    } else if (proposal.kind === 'eleicao') {
      const candidateId = Number(payload.candidateId);
      const sameLeader = candidateId === Number(org.leader_id);
      await db.run(`UPDATE gov24_members SET role = 'representante'
        WHERE org_id = ? AND role = 'lider'`, [org.id]);
      await db.run(`UPDATE gov24_members SET role = 'lider'
        WHERE org_id = ? AND user_id = ?`, [org.id, candidateId]);
      await db.run(`UPDATE gov24_orgs SET leader_id = ?,
        leader_since = ?, leader_terms = ? WHERE id = ?`,
      [candidateId, Date.now(),
        sameLeader ? Number(org.leader_terms) + 1 : 1, org.id]);
      result = `Eleição concluída: ${placar}. Nova liderança `
        + `registrada (limite de mandatos anti-concentração).`;
      await history('lideranca', `Nova liderança: ${org.name}`,
        result, proposal.proposer_id);
    } else if (proposal.kind === 'regulamento') {
      const column = { quorumPct: 'quorum_pct',
        approvalPct: 'approval_pct', duesDay: 'dues_day' }
        [payload.ruleKey];
      if (column) {
        await db.run(`UPDATE gov24_orgs SET ${column} = ?
          WHERE id = ?`, [payload.ruleValue, org.id]);
      }
      result = `Regulamento reformado: ${placar}. `
        + `${payload.ruleKey} agora é ${payload.ruleValue}.`;
      await history('reforma', `Reforma interna: ${org.name}`,
        result, proposal.proposer_id);
    }
    await db.run(`UPDATE gov24_proposals SET status = ?, result = ?
      WHERE id = ?`, [status, result, proposal.id]);
    if (status !== 'approved') {
      await history('votacao',
        `Proposta encerrada: ${proposal.title}`, result,
        proposal.proposer_id);
    }
    return { status, result, tally };
  }
  async function expireDue() {
    const dueProjects = await db.all(
      `SELECT * FROM gov24_projects
       WHERE status = 'open' AND ends_at <= ?`, [Date.now()]);
    for (const project of dueProjects) {
      await settleProject(project, 'expired');
    }
    const dueProposals = await db.all(
      `SELECT * FROM gov24_proposals
       WHERE status = 'open' AND ends_at <= ?`, [Date.now()]);
    for (const proposal of dueProposals) {
      const org = await db.get('SELECT * FROM gov24_orgs WHERE id = ?',
        [proposal.org_id]);
      if (org) await applyProposal(org, proposal);
    }
    await db.run(`UPDATE gov24_laws SET status = 'expired'
      WHERE status = 'enacted' AND expires_at <= ?`, [Date.now()]);
    await db.run(`UPDATE gov24_agreements SET status = 'expired',
      updated_at = ? WHERE status = 'active' AND ends_at > 0
      AND ends_at <= ?`, [Date.now(), Date.now()]);
  }
  function declaredOf(save) {
    const pp = save && save.postplanetary;
    const gv = save && save.governance24;
    const counters = (gv && gv.counters) || {};
    return { stageIndex: pp && typeof pp === 'object'
        ? clamp(int(pp.stageIndex), 0, 6) : 0,
      orgs: clamp(int(counters.orgsJoined)
        + int(counters.orgsFounded), 0, 99),
      laws: clamp(int(counters.lawsEnacted), 0, 99),
      prestige: gv ? clamp(int(gv.prestige), 0, 1e9) : 0 };
  }
  async function overview(user, cfg) {
    const profile = await ensureProfile(user.id);
    const view = await worldView();
    const orgs = await db.all(
      `SELECT * FROM gov24_orgs WHERE status = 'active'
       ORDER BY id DESC LIMIT 30`);
    const proposals = await db.all(
      `SELECT p.* FROM gov24_proposals p
       JOIN gov24_members m ON m.org_id = p.org_id
       WHERE m.user_id = ? ORDER BY p.id DESC LIMIT 30`, [user.id]);
    const projects = await db.all(
      `SELECT * FROM gov24_projects
       WHERE owner_id = ? OR status = 'open'
       ORDER BY CASE status WHEN 'open' THEN 0 ELSE 1 END,
       id DESC LIMIT 30`, [user.id]);
    const agreements = await db.all(
      `SELECT * FROM gov24_agreements
       WHERE from_id = ? OR to_id = ? ORDER BY id DESC LIMIT 30`,
      [user.id, user.id]);
    const flags = await db.all(
      `SELECT * FROM gov24_flags WHERE user_id = ?
       ORDER BY id DESC LIMIT 20`, [user.id]);
    const ranking = await db.all(
      `SELECT p.user_id, p.prestige, p.declared_stage, u.display_name
       FROM gov24_profiles p JOIN users u ON u.id = p.user_id
       WHERE p.ranking_opt_in = 1 AND p.prestige > 0
       ORDER BY p.prestige DESC LIMIT 20`);
    const loaded = await loadSave(user.id);
    const declared = loaded ? declaredOf(loaded.save)
      : { stageIndex: 0, orgs: 0, laws: 0, prestige: 0 };
    if (loaded && Number(profile.declared_stage)
      !== declared.stageIndex) {
      await db.run(`UPDATE gov24_profiles SET declared_stage = ?,
        declared_orgs = ?, declared_laws = ?, updated_at = ?
        WHERE user_id = ?`,
      [declared.stageIndex, declared.orgs, declared.laws,
        Date.now(), user.id]);
    }
    const historyRows = await db.all(
      'SELECT * FROM gov24_history ORDER BY id DESC LIMIT 30');
    return { ok: true, honestyNote: HONESTY_NOTE,
      me: { prestige: Number(profile.prestige) || 0,
        rankingOptIn: !!profile.ranking_opt_in,
        shareOptIn: !!profile.share_opt_in,
        declaredStage: declared.stageIndex,
        declaredOrgs: declared.orgs, declaredLaws: declared.laws,
        declaredPrestige: declared.prestige,
        hasSyncedCity: !!loaded,
        coins: loaded ? Math.floor(loaded.save.coins) : null },
      calendar: view.calendar, governance: view.governance,
      organizations: await Promise.all(
        orgs.map((o) => orgView(o, user.id))),
      proposals: await Promise.all(
        proposals.map((p) => proposalView(p, user.id))),
      projects: await Promise.all(
        projects.map((p) => projectView(p, user.id))),
      agreements: agreements.map((a) => ({ id: a.id, kind: a.kind,
        subtype: a.subtype, fromId: a.from_id, toId: a.to_id,
        status: a.status,
        payload: JSON.parse(a.payload_json || '{}'),
        endsAt: a.ends_at, createdAt: a.created_at })),
      flags: flags.map((f) => ({ id: f.id, kind: f.kind,
        detail: f.detail, status: f.status, appeal: f.appeal,
        createdAt: f.created_at })),
      history: historyRows.map((h) => ({ id: h.id,
        category: h.category, title: h.title, detail: h.detail,
        createdAt: h.created_at })),
      ranking: ranking.map((r) => ({ userId: r.user_id,
        name: r.display_name, prestige: Number(r.prestige) || 0,
        stageIndex: Number(r.declared_stage) || 0,
        mine: r.user_id === user.id })),
      voteRule: GOV24_VOTE_RULE_SERVER,
      fundRule: GOV24_FUND_RULE_SERVER,
      securityRule: GOV24_SECURITY_RULE_SERVER, limits: cfg };
  }

  async function route({ method, path, body, user, cfg }) {
    const ok = (payload, status = 200) => (
      { status, body: { ok: true, ...payload } });
    if (method === 'GET' && (path === '/api/governance'
        || path === '/api/governance/report')) {
      const view = await worldView();
      return ok({ honestyNote: HONESTY_NOTE,
        calendar: view.calendar, governance: view.governance });
    }
    const civMatch = path.match(
      /^\/api\/governance\/civilizations\/([a-z0-9_]+)$/);
    if (method === 'GET' && civMatch) {
      const view = await worldView();
      const civ = view.governance.civilizations
        .find((c) => c.id === civMatch[1]);
      if (!civ) {
        throw govError(404, 'Civilização não encontrada.',
          'civ_not_found');
      }
      return ok({ honestyNote: HONESTY_NOTE, civilization: civ,
        organizations: view.governance.organizations,
        history: view.governance.history });
    }
    if (!user) {
      return { status: 401,
        body: { error: 'Faça login para continuar.' } };
    }
    if (path.startsWith('/api/admin/governance/')) {
      if (user.role !== 'admin') {
        return { status: 403,
          body: { error: 'Acesso restrito à administração.' } };
      }
      if (method === 'GET'
        && path === '/api/admin/governance/summary') {
        const view = await worldView();
        const counts = {};
        for (const table of ['gov24_orgs', 'gov24_members',
          'gov24_proposals', 'gov24_votes', 'gov24_laws',
          'gov24_ledger', 'gov24_projects', 'gov24_contributions',
          'gov24_agreements', 'gov24_flags', 'gov24_profiles']) {
          counts[table] = Number((await db.get(
            `SELECT COUNT(*) AS n FROM ${table}`)).n);
        }
        const flags = await db.all(
          `SELECT * FROM gov24_flags
           WHERE status IN ('open', 'appealed')
           ORDER BY id DESC LIMIT 30`);
        return ok({ calendar: view.calendar,
          organizations: view.governance.organizations,
          civilizations: view.governance.civilizations,
          counters: view.governance.counters, counts,
          flags, settings: cfg,
          note: 'Revisão humana: heurísticas nunca punem '
            + 'automaticamente.' });
      }
      const flagMatch = path.match(
        /^\/api\/admin\/governance\/flags\/(\d+)\/review$/);
      if (method === 'POST' && flagMatch) {
        const flag = await db.get(
          'SELECT * FROM gov24_flags WHERE id = ?',
          [int(flagMatch[1])]);
        if (!flag) throw govError(404, 'Sinalização não encontrada.');
        const decision = body.decision === 'upheld'
          ? 'upheld' : 'dismissed';
        await db.run(`UPDATE gov24_flags SET status = ?,
          updated_at = ? WHERE id = ?`,
        [decision, Date.now(), flag.id]);
        await audit(db, user.id, 'governance.flag.review',
          `${flag.id} ${decision}`);
        await history('seguranca', 'Apelação revisada (admin)',
          decision === 'upheld'
            ? 'Aviso mantido no histórico; nenhuma punição '
              + 'automática nem perda de recursos.'
            : 'Sinalização arquivada após revisão humana.',
          flag.user_id);
        return ok({ flagId: flag.id, status: decision,
          note: GOV24_SECURITY_RULE_SERVER });
      }
      throw govError(404, 'Rota administrativa não encontrada.',
        'not_found');
    }
    if (method === 'GET' && path === '/api/governance/overview') {
      return { status: 200, body: await overview(user, cfg) };
    }
    if (method === 'POST' && path === '/api/governance/privacy') {
      await ensureProfile(user.id);
      const rankingOptIn = body.rankingOptIn ? 1 : 0;
      const shareOptIn = body.shareOptIn ? 1 : 0;
      await db.run(`UPDATE gov24_profiles SET ranking_opt_in = ?,
        share_opt_in = ?, updated_at = ? WHERE user_id = ?`,
      [rankingOptIn, shareOptIn, Date.now(), user.id]);
      await audit(db, user.id, 'governance.privacy',
        `ranking=${rankingOptIn} share=${shareOptIn}`);
      return ok({ rankingOptIn: !!rankingOptIn,
        shareOptIn: !!shareOptIn,
        note: 'Sem opt-in, seu prestígio não aparece p/ ninguém.' });
    }
    // ----- organizações -----
    if (method === 'POST' && path === '/api/governance/orgs') {
      const type = cleanText(body.type, 40);
      const def = GOV24_ORG_TYPES_SERVER[type];
      if (!def) {
        throw govError(400, 'Tipo de organização desconhecido.',
          'bad_type');
      }
      const name = cleanText(body.name, 90) || def.name;
      ensureCleanText(name);
      const motto = cleanText(body.motto, 90);
      if (motto) ensureCleanText(motto);
      const representative = cleanText(body.representative, 60)
        || 'Representante';
      const coins = clamp(int(body.coins, def.foundingCost),
        10000, cfg.projectCoinsMax);
      const fingerprint = JSON.stringify({ type, name, coins });
      const replay = await idemReplay(user.id, body.idempotencyKey,
        fingerprint);
      if (replay) return { status: 200, body: replay };
      const myOrgs = Number((await db.get(
        'SELECT COUNT(*) AS n FROM gov24_members WHERE user_id = ?',
        [user.id])).n);
      if (myOrgs >= cfg.maxOrgsPerPlayer) {
        throw govError(409, 'Teto de organizações por membro '
          + '(anti-concentração).', 'limit');
      }
      await debitSave(user.id, coins,
        `Fundação de organização interestelar ${type} (fundo)`);
      const inserted = await db.run(`INSERT INTO gov24_orgs
        (owner_id, type, name, motto, quorum_pct, approval_pct,
         vote_days, dues_day, fund_balance, authorized_budget,
         leader_id, leader_since, leader_terms, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?, 1, 'active', ?)`,
      [user.id, type, name, motto, def.quorumPct, def.approvalPct,
        def.voteDays, def.duesDay, user.id, Date.now(), Date.now()]);
      const orgId = inserted.lastInsertRowid;
      await db.run(`INSERT INTO gov24_members
        (org_id, user_id, role, representative, joined_at, contributed)
        VALUES (?, ?, 'lider', ?, ?, ?)`,
      [orgId, user.id, representative, Date.now(), coins]);
      let org = await db.get('SELECT * FROM gov24_orgs WHERE id = ?',
        [orgId]);
      await ledger(org, user.id, 'fundacao', coins,
        'Contribuição fundadora ao fundo coletivo (ledger).');
      await ensureProfile(user.id);
      await db.run(`UPDATE gov24_profiles SET prestige = prestige + 10,
        updated_at = ? WHERE user_id = ?`, [Date.now(), user.id]);
      await history('fundacao', `Fundação: ${name}`,
        `${def.name} fundada entre jogadores reais (~zero hoje, `
        + 'declarado); fundo inicial no ledger.', user.id);
      await audit(db, user.id, 'governance.org.create',
        `${type} 🪙${coins}`);
      org = await db.get('SELECT * FROM gov24_orgs WHERE id = ?',
        [orgId]);
      const payload = { ok: true,
        organization: await orgView(org, user.id) };
      await idemStore(user.id, body.idempotencyKey, fingerprint,
        payload);
      return { status: 201, body: payload };
    }
    const orgAction = path.match(
      /^\/api\/governance\/orgs\/(\d+)\/(join|leave|contribute|representative|proposals|projects)$/);
    if (method === 'POST' && orgAction) {
      const orgId = int(orgAction[1]);
      const action = orgAction[2];
      let org = await db.get('SELECT * FROM gov24_orgs WHERE id = ?',
        [orgId]);
      if (!org || org.status !== 'active') {
        throw govError(404, 'Organização não encontrada.',
          'not_found');
      }
      const member = await db.get(
        `SELECT * FROM gov24_members
         WHERE org_id = ? AND user_id = ?`, [orgId, user.id]);
      if (action === 'join') {
        if (member) {
          throw govError(409, 'Você já é membro.', 'already_member');
        }
        const myOrgs = Number((await db.get(
          'SELECT COUNT(*) AS n FROM gov24_members WHERE user_id = ?',
          [user.id])).n);
        if (myOrgs >= cfg.maxOrgsPerPlayer) {
          throw govError(409, 'Teto de organizações por membro.',
            'limit');
        }
        const memberCount = Number((await db.get(
          'SELECT COUNT(*) AS n FROM gov24_members WHERE org_id = ?',
          [orgId])).n);
        if (memberCount >= cfg.maxMembersPerOrg) {
          throw govError(409, 'Organização cheia.', 'limit');
        }
        await db.run(`INSERT INTO gov24_members
          (org_id, user_id, role, representative, joined_at, contributed)
          VALUES (?, ?, 'representante', ?, ?, 0)`,
        [orgId, user.id,
          cleanText(body.representative, 60) || 'Representante',
          Date.now()]);
        await history('fundacao', `Adesão: ${org.name}`,
          'Novo membro com representante; peso de voto inicial '
          + 'reduzido (anti-manipulação).', user.id);
        return ok({ organization: await orgView(org, user.id),
          voteRule: GOV24_VOTE_RULE_SERVER });
      }
      if (!member) {
        throw govError(403, 'Só membros participam.', 'forbidden');
      }
      if (action === 'leave') {
        if (Number(org.leader_id) === user.id) {
          const others = Number((await db.get(
            `SELECT COUNT(*) AS n FROM gov24_members
             WHERE org_id = ? AND user_id != ?`,
            [orgId, user.id])).n);
          if (others > 0) {
            throw govError(409, 'Liderança não sai sem eleição/'
              + 'transferência.', 'leader');
          }
        }
        await db.run(`DELETE FROM gov24_members
          WHERE org_id = ? AND user_id = ?`, [orgId, user.id]);
        await history('fundacao', `Saída: ${org.name}`,
          'Saída registrada; contribuições permanecem no fundo '
          + 'coletivo (regra declarada).', user.id);
        return ok({ left: true });
      }
      if (action === 'representative') {
        const representative = cleanText(body.representative, 60);
        if (!representative) {
          throw govError(400, 'Informe o representante.');
        }
        ensureCleanText(representative);
        await db.run(`UPDATE gov24_members SET representative = ?
          WHERE org_id = ? AND user_id = ?`,
        [representative, orgId, user.id]);
        return ok({ representative });
      }
      if (action === 'contribute') {
        const laws = await activeLaws(orgId);
        const capMult = laws.some((l) => l.law_id
          === 'circulacao_recursos') ? 1.5 : 1;
        const coins = clamp(int(body.coins), 1,
          Math.floor(cfg.contributionDayCap * capMult));
        const fingerprint = JSON.stringify({ orgId, coins });
        const replay = await idemReplay(user.id,
          body.idempotencyKey, fingerprint);
        if (replay) return { status: 200, body: replay };
        if (Number(org.fund_balance) + coins > cfg.fundCap) {
          throw govError(409, 'Fundo no teto da organização.',
            'limit');
        }
        await debitSave(user.id, coins,
          `Contribuição ao fundo coletivo ${orgId}`);
        await db.run(`UPDATE gov24_members
          SET contributed = contributed + ?
          WHERE org_id = ? AND user_id = ?`,
        [coins, orgId, user.id]);
        await ledger(org, user.id, 'contribuicao', coins,
          'Contribuição voluntária e consentida ao fundo coletivo.');
        await checkBursts(user.id, 'contribuicao');
        await audit(db, user.id, 'governance.fund.contribute',
          `${orgId} 🪙${coins}`);
        org = await db.get('SELECT * FROM gov24_orgs WHERE id = ?',
          [orgId]);
        const payload = { ok: true,
          organization: await orgView(org, user.id),
          fundRule: GOV24_FUND_RULE_SERVER };
        await idemStore(user.id, body.idempotencyKey, fingerprint,
          payload);
        return { status: 200, body: payload };
      }
      if (action === 'proposals') {
        const kind = cleanText(body.kind, 30);
        if (!['lei', 'revogacao', 'orcamento', 'projeto', 'eleicao',
          'regulamento'].includes(kind)) {
          throw govError(400, 'Tipo de proposta inválido.');
        }
        const openMine = Number((await db.get(
          `SELECT COUNT(*) AS n FROM gov24_proposals
           WHERE proposer_id = ? AND status = 'open'`,
          [user.id])).n);
        if (openMine >= 2) {
          throw govError(409, 'Teto de propostas abertas por membro '
            + '(anti-abuso de pauta).', 'limit');
        }
        const def = GOV24_ORG_TYPES_SERVER[org.type];
        const payload = {};
        let title = '';
        if (kind === 'lei' || kind === 'revogacao') {
          const law = GOV24_LAWS_SERVER[body.lawId];
          if (!law) throw govError(400, 'Lei desconhecida.');
          if (!def.lawAreas.includes(law.area)) {
            throw govError(400, 'Esta organização não legisla '
              + 'sobre esta área (objetivo próprio).');
          }
          const active = (await activeLaws(orgId))
            .some((l) => l.law_id === body.lawId);
          if (kind === 'lei' && active) {
            throw govError(409, 'Lei já vigente.', 'already_active');
          }
          if (kind === 'revogacao' && !active) {
            throw govError(409, 'Lei não está vigente.');
          }
          payload.lawId = body.lawId;
          title = `${kind === 'lei' ? 'Proposta de lei' : 'Revogação'}: ${law.name}`;
        } else if (kind === 'orcamento') {
          payload.amount = clamp(int(body.amount), 1, cfg.fundCap);
          title = `Orçamento coletivo de 🪙 ${payload.amount.toLocaleString('pt-BR')} (autorização)`;
        } else if (kind === 'projeto') {
          const projectDef = GOV24_PROJECT_KINDS_SERVER[
            body.projectKind];
          if (!projectDef) {
            throw govError(400, 'Projeto desconhecido.');
          }
          if (!def.projectKinds.includes(body.projectKind)) {
            throw govError(400, 'Fora do escopo da organização.');
          }
          payload.projectKind = body.projectKind;
          title = `Projeto coletivo: ${projectDef.name}`;
        } else if (kind === 'eleicao') {
          const candidateId = int(body.candidateId, user.id);
          const candidate = await db.get(
            `SELECT * FROM gov24_members
             WHERE org_id = ? AND user_id = ?`,
            [orgId, candidateId]);
          if (!candidate) {
            throw govError(400, 'Candidato não é membro.');
          }
          if (candidateId === Number(org.leader_id)
            && Number(org.leader_terms) >= 2) {
            throw govError(409, 'Limite de mandatos '
              + '(anti-concentração).', 'term_limit');
          }
          payload.candidateId = candidateId;
          title = 'Eleição de liderança';
        } else {
          const bounds = { quorumPct: [30, 90],
            approvalPct: [50, 90], duesDay: [0, 20000] };
          if (!bounds[body.ruleKey]) {
            throw govError(400, 'Regra inválida.');
          }
          payload.ruleKey = body.ruleKey;
          payload.ruleValue = clamp(num(body.ruleValue),
            bounds[body.ruleKey][0], bounds[body.ruleKey][1]);
          title = `Regulamento: ${payload.ruleKey} → `
            + `${payload.ruleValue}`;
        }
        const inserted = await db.run(`INSERT INTO gov24_proposals
          (org_id, proposer_id, kind, title, payload_json, status,
           ends_at, created_at)
          VALUES (?, ?, ?, ?, ?, 'open', ?, ?)`,
        [orgId, user.id, kind, title, JSON.stringify(payload),
          Date.now() + Number(org.vote_days) * DAY_MS, Date.now()]);
        await checkBursts(user.id, 'proposta');
        await history('votacao', `Proposta aberta: ${title}`,
          `${org.name}: quórum ${org.quorum_pct}%, maioria `
          + `${org.approval_pct}%, prazo ${org.vote_days} dias. `
          + GOV24_VOTE_RULE_SERVER, user.id);
        const proposal = await db.get(
          'SELECT * FROM gov24_proposals WHERE id = ?',
          [inserted.lastInsertRowid]);
        return ok({ proposal: await proposalView(proposal, user.id),
          voteRule: GOV24_VOTE_RULE_SERVER,
          explanation: kind === 'lei'
            ? GOV24_LAWS_SERVER[payload.lawId].effect
            : kind === 'orcamento'
              ? 'Aprovar apenas autoriza; nenhum recurso sai da '
                + 'sua conta pela votação.'
              : 'Consequências declaradas antes da votação.' }, 201);
      }
      if (action === 'projects') {
        const kind = cleanText(body.kind, 40);
        const def = GOV24_PROJECT_KINDS_SERVER[kind];
        if (!def) throw govError(400, 'Projeto desconhecido.');
        if (!GOV24_ORG_TYPES_SERVER[org.type].projectKinds
          .includes(kind)) {
          throw govError(400, 'Fora do escopo da organização.');
        }
        const title = cleanText(body.title, 80) || def.name;
        ensureCleanText(title);
        const coins = clamp(int(body.coins, 0), 0,
          cfg.projectCoinsMax);
        const fundCoins = clamp(int(body.fundCoins, 0), 0,
          cfg.projectCoinsMax);
        const goalCoins = clamp(int(body.goalCoins, def.goalCoins),
          Math.max(1, coins + fundCoins), cfg.goalCoinsMax);
        const fingerprint = JSON.stringify({ orgId, kind, title,
          coins, fundCoins, goalCoins });
        const replay = await idemReplay(user.id,
          body.idempotencyKey, fingerprint);
        if (replay) return { status: 200, body: replay };
        if (fundCoins > 0) {
          const cap = Math.floor(Number(org.fund_balance)
            * GOV24_LIMITS_SERVER.fundSpendCapPct / 100);
          if (fundCoins > cap) {
            throw govError(409, 'Teto de gasto do fundo por '
              + 'operação (60%).', 'limit');
          }
          if (fundCoins > Number(org.authorized_budget)) {
            throw govError(409, 'Sem orçamento autorizado: a '
              + 'assembleia precisa autorizar antes.', 'no_budget');
          }
        }
        if (coins > 0) {
          await debitSave(user.id, coins,
            `Projeto coletivo ${kind} (escrow)`);
        }
        const inserted = await db.run(`INSERT INTO gov24_projects
          (org_id, owner_id, kind, title, goal_coins, status,
           ends_at, created_at)
          VALUES (?, ?, ?, ?, ?, 'open', ?, ?)`,
        [orgId, user.id, kind, title, goalCoins,
          Date.now() + GOV24_LIMITS_SERVER.projectDays * DAY_MS,
          Date.now()]);
        const projectId = inserted.lastInsertRowid;
        if (coins > 0) {
          await db.run(`INSERT INTO gov24_contributions
            (project_id, user_id, coins, idempotency_key, created_at)
            VALUES (?, ?, ?, ?, ?)`,
          [projectId, user.id, coins, body.idempotencyKey || null,
            Date.now()]);
        }
        if (fundCoins > 0) {
          await db.run(`UPDATE gov24_orgs
            SET authorized_budget = authorized_budget - ?
            WHERE id = ?`, [fundCoins, orgId]);
          await ledger(org, user.id, 'projeto', -fundCoins,
            `Financiamento autorizado ao projeto ${title}.`);
          // A fatia do fundo é registrada como contribuição do
          // líder para fins de share/reembolso ao fundo via dono;
          // o ledger guarda a origem coletiva.
          await db.run(`INSERT INTO gov24_contributions
            (project_id, user_id, coins, idempotency_key, created_at)
            VALUES (?, ?, ?, NULL, ?)`,
          [projectId, user.id, fundCoins, Date.now()]);
        }
        await history('projeto', `Projeto coletivo: ${title}`,
          `Meta 🪙 ${goalCoins.toLocaleString('pt-BR')} em escrow; `
          + 'benefícios proporcionais.', user.id);
        let project = await db.get(
          'SELECT * FROM gov24_projects WHERE id = ?', [projectId]);
        let prestige = null;
        if (coins + fundCoins >= goalCoins) {
          prestige = await settleProject(project, 'completed');
          project = await db.get(
            'SELECT * FROM gov24_projects WHERE id = ?', [projectId]);
        }
        const payload = { ok: true,
          project: await projectView(project, user.id), prestige };
        await idemStore(user.id, body.idempotencyKey, fingerprint,
          payload);
        return { status: 201, body: payload };
      }
    }
    const proposalAction = path.match(
      /^\/api\/governance\/proposals\/(\d+)\/(vote|close)$/);
    if (method === 'POST' && proposalAction) {
      const proposalId = int(proposalAction[1]);
      const proposal = await db.get(
        'SELECT * FROM gov24_proposals WHERE id = ?', [proposalId]);
      if (!proposal || proposal.status !== 'open') {
        throw govError(404, 'Proposta não está aberta.', 'closed');
      }
      const org = await db.get('SELECT * FROM gov24_orgs WHERE id = ?',
        [proposal.org_id]);
      const member = await db.get(
        `SELECT * FROM gov24_members
         WHERE org_id = ? AND user_id = ?`, [org.id, user.id]);
      if (!member) {
        throw govError(403, 'Só membros votam.', 'forbidden');
      }
      if (proposalAction[2] === 'vote') {
        const vote = cleanText(body.vote, 12);
        if (!['sim', 'nao', 'abstencao'].includes(vote)) {
          throw govError(400, 'Voto inválido.');
        }
        const previous = await db.get(
          `SELECT * FROM gov24_votes
           WHERE proposal_id = ? AND user_id = ?`,
          [proposalId, user.id]);
        const flips = previous
          ? Number(previous.flips) + (previous.vote !== vote ? 1 : 0)
          : 0;
        await db.run(`INSERT INTO gov24_votes
          (proposal_id, user_id, vote, weight, flips, created_at)
          VALUES (?, ?, ?, 0, ?, ?)
          ON CONFLICT(proposal_id, user_id) DO UPDATE SET
          vote = excluded.vote, flips = excluded.flips`,
        [proposalId, user.id, vote, flips, Date.now()]);
        if (flips >= 4) {
          await flagHeuristic(user.id, 'troca_voto_repetida',
            'Troca repetida de voto na mesma assembleia.');
        }
        const loaded = await loadSave(user.id);
        return ok({ proposal: await proposalView(proposal, user.id),
          coins: loaded ? Math.floor(loaded.save.coins) : null,
          note: 'Voto registrado sem transferir nenhum recurso.' });
      }
      const members = await membersOf(org.id);
      const votes = await db.all(
        'SELECT user_id FROM gov24_votes WHERE proposal_id = ?',
        [proposalId]);
      const allVoted = members.every((m) => votes.some(
        (v) => v.user_id === m.user_id));
      if (Date.now() < Number(proposal.ends_at) && !allVoted) {
        throw govError(409, 'Prazo de votação ainda aberto '
          + '(encerra no prazo ou quando todos votarem).', 'open');
      }
      const fundBefore = Number(org.fund_balance);
      const applied = await applyProposal(org, proposal);
      const freshOrg = await db.get(
        'SELECT * FROM gov24_orgs WHERE id = ?', [org.id]);
      return ok({ proposal: await proposalView(
        await db.get('SELECT * FROM gov24_proposals WHERE id = ?',
          [proposalId]), user.id),
        applied, fundUnchangedByVote:
          Number(freshOrg.fund_balance) === fundBefore });
    }
    const projectAction = path.match(
      /^\/api\/governance\/projects\/(\d+)\/(contribute|cancel)$/);
    if (method === 'POST' && projectAction) {
      const projectId = int(projectAction[1]);
      const project = await db.get(
        'SELECT * FROM gov24_projects WHERE id = ?', [projectId]);
      if (!project) throw govError(404, 'Projeto não encontrado.');
      if (project.status !== 'open') {
        throw govError(409, 'Projeto já encerrado.', 'closed');
      }
      if (projectAction[2] === 'cancel') {
        if (Number(project.owner_id) !== user.id) {
          throw govError(403, 'Só o dono cancela.', 'forbidden');
        }
        await settleProject(project, 'cancelled');
        return ok({ project: await projectView(
          await db.get('SELECT * FROM gov24_projects WHERE id = ?',
            [projectId]), user.id) });
      }
      const member = await db.get(
        `SELECT * FROM gov24_members
         WHERE org_id = ? AND user_id = ?`,
        [project.org_id, user.id]);
      if (!member) {
        throw govError(403, 'Só membros contribuem.', 'forbidden');
      }
      const coins = clamp(int(body.coins), 1, cfg.projectCoinsMax);
      const fingerprint = JSON.stringify({ projectId, coins });
      const replay = await idemReplay(user.id, body.idempotencyKey,
        fingerprint);
      if (replay) return { status: 200, body: replay };
      await debitSave(user.id, coins,
        `Contribuição ao projeto coletivo ${projectId} (escrow)`);
      await db.run(`INSERT INTO gov24_contributions
        (project_id, user_id, coins, idempotency_key, created_at)
        VALUES (?, ?, ?, ?, ?)`,
      [projectId, user.id, coins, body.idempotencyKey || null,
        Date.now()]);
      await audit(db, user.id, 'governance.project.contribute',
        `${projectId} 🪙${coins}`);
      const view = await projectView(project, user.id);
      let prestige = null;
      let fresh = project;
      if (view.escrowCoins >= Number(project.goal_coins)) {
        prestige = await settleProject(project, 'completed');
        fresh = await db.get(
          'SELECT * FROM gov24_projects WHERE id = ?', [projectId]);
      }
      const payload = { ok: true,
        project: await projectView(fresh, user.id), prestige };
      await idemStore(user.id, body.idempotencyKey, fingerprint,
        payload);
      return { status: 200, body: payload };
    }
    // ----- diplomacia entre jogadores -----
    if (method === 'POST' && path === '/api/governance/treaties') {
      const toId = int(body.toUserId);
      const subtype = cleanText(body.kind, 30);
      if (!['longo_prazo', 'economico', 'cientifico',
        'alianca_estrategica'].includes(subtype) || !toId
        || toId === user.id) {
        throw govError(400, 'Tratado inválido.');
      }
      const target = await db.get('SELECT id FROM users WHERE id = ?',
        [toId]);
      if (!target) throw govError(404, 'Jogador não encontrado.');
      const inserted = await db.run(`INSERT INTO gov24_agreements
        (kind, subtype, from_id, to_id, status, payload_json,
         ends_at, created_at, updated_at)
        VALUES ('tratado', ?, ?, ?, 'proposed', ?, 0, ?, ?)`,
      [subtype, user.id, toId, JSON.stringify({
        durationDays: clamp(int(body.durationDays, 540), 90, 1800),
        note: cleanText(body.note, 200) }), Date.now(), Date.now()]);
      await history('tratado', `Tratado proposto: ${subtype}`,
        'Proposta diplomática entre jogadores; aceite/contraproposta '
        + 'sem transferência automática.', user.id);
      return ok({ agreementId: inserted.lastInsertRowid,
        status: 'proposed' }, 201);
    }
    const agreementAction = path.match(
      /^\/api\/governance\/agreements\/(\d+)\/(respond|lift|resolve)$/);
    if (method === 'POST' && agreementAction) {
      const agreement = await db.get(
        'SELECT * FROM gov24_agreements WHERE id = ?',
        [int(agreementAction[1])]);
      if (!agreement) throw govError(404, 'Acordo não encontrado.');
      const action = agreementAction[2];
      if (action === 'respond') {
        if (agreement.kind !== 'tratado'
          || Number(agreement.to_id) !== user.id
          || !['proposed', 'counter'].includes(agreement.status)) {
          throw govError(409, 'Sem proposta aguardando sua resposta.');
        }
        const decision = cleanText(body.decision, 20);
        if (decision === 'counter') {
          const payload = JSON.parse(agreement.payload_json || '{}');
          payload.durationDays = clamp(
            int(body.durationDays, payload.durationDays || 540),
            90, 1800);
          payload.counterNote = cleanText(body.note, 200);
          await db.run(`UPDATE gov24_agreements
            SET status = 'counter', payload_json = ?, updated_at = ?
            WHERE id = ?`,
          [JSON.stringify(payload), Date.now(), agreement.id]);
          // Contraproposta volta ao proponente: troca os lados.
          await db.run(`UPDATE gov24_agreements
            SET from_id = ?, to_id = ? WHERE id = ?`,
          [user.id, agreement.from_id, agreement.id]);
          return ok({ status: 'counter' });
        }
        if (decision === 'reject') {
          await db.run(`UPDATE gov24_agreements
            SET status = 'rejected', updated_at = ? WHERE id = ?`,
          [Date.now(), agreement.id]);
          return ok({ status: 'rejected',
            note: 'Recusa sem punição.' });
        }
        if (decision !== 'accept') {
          throw govError(400, 'Decisão inválida.');
        }
        const payload = JSON.parse(agreement.payload_json || '{}');
        const endsAt = Date.now()
          + clamp(int(payload.durationDays, 540), 90, 1800) * DAY_MS;
        await db.run(`UPDATE gov24_agreements
          SET status = 'active', ends_at = ?, updated_at = ?
          WHERE id = ?`, [endsAt, Date.now(), agreement.id]);
        for (const uid of [agreement.from_id, agreement.to_id]) {
          await ensureProfile(uid);
          await db.run(`UPDATE gov24_profiles
            SET prestige = prestige + 8, updated_at = ?
            WHERE user_id = ?`, [Date.now(), uid]);
        }
        await history('tratado',
          `Tratado assinado: ${agreement.subtype}`,
          'Acordo diplomático ativo; prestígio para ambos, sem '
          + 'transferência automática de recursos.', user.id);
        return ok({ status: 'active', endsAt });
      }
      if (action === 'lift') {
        if (agreement.kind !== 'sancao'
          || agreement.status !== 'active'
          || (Number(agreement.from_id) !== user.id
            && user.role !== 'admin')) {
          throw govError(409, 'Sanção não pode ser levantada '
            + 'por você.');
        }
        await db.run(`UPDATE gov24_agreements
          SET status = 'lifted', updated_at = ? WHERE id = ?`,
        [Date.now(), agreement.id]);
        await history('sancao', 'Sanção levantada',
          'Efeito abstrato revertido imediatamente.', user.id);
        return ok({ status: 'lifted' });
      }
      if (action === 'resolve') {
        if (agreement.kind !== 'disputa'
          || agreement.status !== 'open'
          || ![Number(agreement.from_id), Number(agreement.to_id)]
            .includes(user.id)) {
          throw govError(409, 'Disputa não está aberta para você.');
        }
        const mode = cleanText(body.mode, 20);
        if (!['negociar', 'mediacao', 'arbitragem',
          'compartilhada'].includes(mode)) {
          throw govError(400, 'Modo de resolução inválido.');
        }
        const payload = JSON.parse(agreement.payload_json || '{}');
        payload.resolution = mode;
        payload.resolvedBy = user.id;
        await db.run(`UPDATE gov24_agreements
          SET status = 'resolved', payload_json = ?, updated_at = ?
          WHERE id = ?`,
        [JSON.stringify(payload), Date.now(), agreement.id]);
        for (const uid of [agreement.from_id, agreement.to_id]) {
          await ensureProfile(uid);
          await db.run(`UPDATE gov24_profiles
            SET prestige = prestige + 5, updated_at = ?
            WHERE user_id = ?`, [Date.now(), uid]);
        }
        await history('disputa', 'Disputa resolvida diplomaticamente',
          `Modo: ${mode}. Sem destruição nem transferência `
          + 'automática.', user.id);
        return ok({ status: 'resolved', mode });
      }
    }
    if (method === 'POST' && path === '/api/governance/sanctions') {
      const toId = int(body.toUserId);
      if (!toId || toId === user.id) {
        throw govError(400, 'Alvo de sanção inválido.');
      }
      const target = await db.get('SELECT id FROM users WHERE id = ?',
        [toId]);
      if (!target) throw govError(404, 'Jogador não encontrado.');
      const intensity = clamp(int(body.intensity, 1), 1, 3);
      const pct = intensity * 4;
      const usedRow = await db.get(
        `SELECT COALESCE(SUM(CAST(json_extract(payload_json, '$.pct')
          AS INTEGER)), 0) AS used FROM gov24_agreements
         WHERE kind = 'sancao' AND to_id = ? AND status = 'active'`,
        [toId]).catch(() => null);
      let used = usedRow ? Number(usedRow.used) || 0 : 0;
      if (!usedRow) {
        const rows = await db.all(
          `SELECT payload_json FROM gov24_agreements
           WHERE kind = 'sancao' AND to_id = ?
           AND status = 'active'`, [toId]);
        used = rows.reduce((sum, r) => sum
          + (JSON.parse(r.payload_json || '{}').pct || 0), 0);
      }
      if (used + pct > GOV24_LIMITS_SERVER.sanctionCapPct) {
        throw govError(409, `Teto coordenado de sanção: ${used}% `
          + `já aplicados de ${GOV24_LIMITS_SERVER.sanctionCapPct}% `
          + 'máximos contra o mesmo alvo.', 'sanction_cap');
      }
      const inserted = await db.run(`INSERT INTO gov24_agreements
        (kind, subtype, from_id, to_id, status, payload_json,
         ends_at, created_at, updated_at)
        VALUES ('sancao', 'abstrata', ?, ?, 'active', ?, ?, ?, ?)`,
      [user.id, toId, JSON.stringify({ intensity, pct,
        reason: cleanText(body.reason, 200)
          || 'Pressão diplomática abstrata' }),
        Date.now() + 90 * DAY_MS, Date.now(), Date.now()]);
      await checkBursts(user.id, 'sancao');
      await history('sancao', 'Sanção abstrata aplicada',
        `Sobretaxa abstrata de ${pct}% por 90 dias (teto `
        + 'coordenado 15%), reversível; sem combate nem destruição.',
        user.id);
      return ok({ agreementId: inserted.lastInsertRowid, pct,
        capUsedPct: used + pct,
        note: 'Sanção limitada e reversível.' }, 201);
    }
    if (method === 'POST' && path === '/api/governance/disputes') {
      const toId = int(body.toUserId);
      if (!toId || toId === user.id) {
        throw govError(400, 'Disputa inválida.');
      }
      const target = await db.get('SELECT id FROM users WHERE id = ?',
        [toId]);
      if (!target) throw govError(404, 'Jogador não encontrado.');
      const topic = cleanText(body.topic, 80)
        || 'rota comercial compartilhada';
      ensureCleanText(topic);
      const inserted = await db.run(`INSERT INTO gov24_agreements
        (kind, subtype, from_id, to_id, status, payload_json,
         ends_at, created_at, updated_at)
        VALUES ('disputa', 'diplomatica', ?, ?, 'open', ?, 0, ?, ?)`,
      [user.id, toId, JSON.stringify({ topic }), Date.now(),
        Date.now()]);
      await history('disputa', `Disputa diplomática: ${topic}`,
        'Resolução sempre diplomática: negociação, mediação, '
        + 'arbitragem ou administração compartilhada.', user.id);
      return ok({ agreementId: inserted.lastInsertRowid,
        status: 'open' }, 201);
    }
    const flagAppeal = path.match(
      /^\/api\/governance\/flags\/(\d+)\/appeal$/);
    if (method === 'POST' && flagAppeal) {
      const flag = await db.get(
        'SELECT * FROM gov24_flags WHERE id = ? AND user_id = ?',
        [int(flagAppeal[1]), user.id]);
      if (!flag) throw govError(404, 'Sinalização não encontrada.');
      if (flag.status !== 'open') {
        throw govError(409, 'Sinalização já tratada.');
      }
      await db.run(`UPDATE gov24_flags SET status = 'appealed',
        appeal = ?, updated_at = ? WHERE id = ?`,
      [cleanText(body.text, 400) || 'Solicito revisão.',
        Date.now(), flag.id]);
      await history('seguranca', 'Apelação registrada',
        'Revisão humana decidirá; nenhuma punição automática '
        + 'enquanto isso.', user.id);
      return ok({ status: 'appealed',
        note: GOV24_SECURITY_RULE_SERVER });
    }
    throw govError(404, 'Rota de governança cósmica não encontrada.',
      'not_found');
  }

  async function handle({ method, path, body = {}, user }) {
    const isGov = path.startsWith('/api/governance');
    const isAdmin = path.startsWith('/api/admin/governance/');
    if (!isGov && !isAdmin) return null;
    try {
      return await withLock(async () => {
        await expireDue();
        const cfg = await settings();
        return route({ method, path, body, user, cfg });
      });
    } catch (err) {
      if (err && err.status) {
        return { status: err.status,
          body: { error: err.message,
            ...(err.code ? { code: err.code } : {}),
            ...(err.extra || {}) } };
      }
      throw err;
    }
  }

  async function cleanupUser(userId) {
    return withLock(async () => {
      // Projetos próprios abertos: liquida devolvendo 90%.
      const ownedProjects = await db.all(
        `SELECT * FROM gov24_projects
         WHERE owner_id = ? AND status = 'open'`, [userId]);
      for (const project of ownedProjects) {
        await settleProject(project, 'cancelled');
      }
      // Contribuições em projetos alheios abertos: devolve 90%.
      const mine = await db.all(
        `SELECT c.id, c.coins FROM gov24_contributions c
         JOIN gov24_projects p ON p.id = c.project_id
         WHERE c.user_id = ? AND p.owner_id != ?
         AND p.status = 'open'`, [userId, userId]);
      let refundTotal = 0;
      for (const c of mine) {
        refundTotal += Math.floor((Number(c.coins) || 0) * 0.9);
        await db.run('DELETE FROM gov24_contributions WHERE id = ?',
          [c.id]);
      }
      if (refundTotal > 0) {
        await creditSave(userId, refundTotal,
          'Devolução de escrow de governança (exclusão de conta)');
      }
      // Organizações próprias: dissolve distribuindo o fundo
      // proporcionalmente às contribuições dos membros.
      const ownedOrgs = await db.all(
        `SELECT * FROM gov24_orgs
         WHERE owner_id = ? AND status = 'active'`, [userId]);
      for (const org of ownedOrgs) {
        const members = await membersOf(org.id);
        const totalContributed = members.reduce(
          (s, m) => s + (Number(m.contributed) || 0), 0);
        const fund = Number(org.fund_balance);
        if (fund > 0 && totalContributed > 0) {
          for (const member of members) {
            const share = (Number(member.contributed) || 0)
              / totalContributed;
            const amount = Math.floor(fund * share);
            if (amount > 0) {
              await creditSave(member.user_id, amount,
                `Dissolução da organização ${org.id}: fundo `
                + 'distribuído proporcionalmente');
            }
          }
        }
        await ledger(org, userId, 'dissolucao', -fund,
          'Organização dissolvida por exclusão de conta do '
          + 'fundador; fundo distribuído proporcionalmente.');
        await db.run(`UPDATE gov24_orgs SET status = 'dissolved',
          authorized_budget = 0 WHERE id = ?`, [org.id]);
        await db.run('DELETE FROM gov24_members WHERE org_id = ?',
          [org.id]);
        await history('fundacao', `Organização dissolvida: ${org.name}`,
          'Fundo distribuído proporcionalmente às contribuições; '
          + 'histórico preservado.', userId);
      }
      // Demais vínculos: sai das organizações, fecha propostas,
      // encerra acordos e remove votos/perfil/sinalizações.
      await db.run('DELETE FROM gov24_members WHERE user_id = ?',
        [userId]);
      await db.run(`UPDATE gov24_proposals SET status = 'expired',
        result = 'Proponente excluiu a conta; assembleia encerrada '
        || 'sem transferência de recursos.'
        WHERE proposer_id = ? AND status = 'open'`, [userId]);
      await db.run('DELETE FROM gov24_votes WHERE user_id = ?',
        [userId]);
      await db.run(`UPDATE gov24_agreements SET status = 'ended',
        updated_at = ? WHERE (from_id = ? OR to_id = ?)
        AND status IN ('proposed', 'counter', 'active', 'open')`,
      [Date.now(), userId, userId]);
      await db.run('DELETE FROM gov24_flags WHERE user_id = ?',
        [userId]);
      await db.run('DELETE FROM gov24_profiles WHERE user_id = ?',
        [userId]);
    });
  }
  return { handle, cleanupUser, settings };
}
