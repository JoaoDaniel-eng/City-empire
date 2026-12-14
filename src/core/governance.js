// City Empire — Fase 24: governança cósmica e ordem universal
// (cliente offline determinístico). Evolui SEM duplicar: organizações
// internacionais e governança entre jogadores são da Fase 11
// (servidor), geopolítica/sanções/assembleia global da Fase 12,
// organização supraplanetária da Fase 14 e organizações globais da
// Fase 19. Aqui entra a camada INTERESTELAR sobre estágios
// pós-planetários (Fase 21), megaconstruções (Fase 22) e ciência
// avançada (Fase 23): organizações interestelares com objetivos e
// regras próprios, governança coletiva (assembleias, representantes,
// votações com quórum/prazo/peso anti-manipulação), legislação
// interestelar com consequências reais e limitadas, diplomacia
// avançada (tratados longos, mediação, negociação, sanções abstratas
// limitadas/reversíveis), economia de organizações transparente
// (fundos coletivos com ledger auditável, investimentos, projetos de
// interesse coletivo), segurança por heurísticas que sinalizam para
// revisão sem punição automática e histórico diplomático completo.
// Civilizações simuladas rotuladas participam sob as MESMAS regras e
// tetos, sem vantagem. Votação NUNCA transfere recursos
// automaticamente: orçamento aprovado apenas autoriza; gastar exige
// ação explícita dentro do saldo já contribuído e do consentimento.
// Conflitos são estratégicos/abstratos, resolução sempre diplomática,
// nada destrói progresso. Agregado por dia simulado; offline no teto
// de 8h; migração apenas aditiva (state.governance24, _v24); jogador
// no controle. ~Zero jogadores reais declarado.
import { addLedger } from './sim.js';
import { ensureWorld, worldRecordHistory, NPC_CIVILIZATIONS }
  from './world.js';
import { ensureCivilizations } from './civilizations.js';
import { postPlanetaryStage } from './postplanetary.js';
import { civilizationClassification } from './cosmos.js';

const clamp24 = (v, lo, hi) => Math.max(lo, Math.min(hi,
  Number.isFinite(v) ? v : lo));
const num24 = (v, fallback = 0) => (typeof v === 'number'
  && Number.isFinite(v) ? v : fallback);
const round24 = (v) => Math.round(v * 100) / 100;
function hash24(text) {
  let h = 2166136261; const s = String(text || '');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i); h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967296;
}

export const GOV24_LIMITS = { orgs: 12, membersPerOrg: 12,
  orgsPerMember: 4, proposalsOpenPerOrg: 6, proposalsOpenPerMember: 2,
  proposalCooldownDays: 7, projectsActivePerOrg: 4, history: 220,
  ledgerPerOrg: 160, series: 60, voteWeightCap: 1.75,
  memberWeightShareCapPct: 25, sanctionCapPct: 15,
  sanctionIntensityMax: 3, leaderTermDays: 360, leaderMaxTerms: 2,
  fundSpendCapPct: 60, contributionDayCap: 5000000,
  projectBenefitCapMult: 1.25 };
export const GOV24_HONESTY = 'Governança cósmica fictícia por regras '
  + 'determinísticas: organizações interestelares, assembleias, '
  + 'legislação, tratados, fundos coletivos e projetos de interesse '
  + 'coletivo sobre as fases anteriores, sem duplicar sociedade '
  + '(F11), geopolítica (F12), supraplanetária (F14) ou organizações '
  + 'globais (F19). Civilizações concorrentes são simuladas e '
  + 'rotuladas, sob as mesmas regras, quóruns, pesos e tetos, sem '
  + 'vantagem; hoje há ~zero jogadores reais e a governança entre '
  + 'jogadores reais é validada no servidor com escrow. Conflitos '
  + 'são abstratos e limitados, com resolução sempre diplomática — '
  + 'sem combate, sem destruição e sem perda de progresso.';
export const GOV24_VOTE_RULE = 'Regra de votação (exibida antes): '
  + 'quórum e maioria qualificada por tipo de organização, prazo em '
  + 'dias simulados, um voto por membro (pode trocar até o prazo) e '
  + 'peso anti-manipulação — membro novo pesa menos (0,25 → 0,5 → '
  + '1 conforme o tempo de adesão), contribuição soma no máximo '
  + '+0,5, representante +0,25, teto de 1,75 por membro e nenhum '
  + 'membro passa de 25% do peso total em organizações com 4+ '
  + 'membros (abaixo disso, teto de 100/n; anti-concentração). '
  + 'Votação NUNCA transfere recursos automaticamente: orçamento '
  + 'aprovado apenas autoriza gasto futuro; gastar do fundo exige '
  + 'ação explícita, saldo já contribuído voluntariamente e teto '
  + 'por operação. Contribuição é sempre voluntária e consentida.';
export const GOV24_FUND_RULE = 'Fundo coletivo transparente: toda '
  + 'entrada/saída gera lançamento no ledger com saldo após a '
  + 'operação (contribuições, cotas consentidas, gastos autorizados, '
  + 'investimentos, retornos, reembolsos). Nada é criado do nada: '
  + 'projetos pagam benefícios de receita de serviços com teto de '
  + '125% da meta, divididos proporcionalmente; cancelar projeto '
  + 'devolve 90% do escrow não gasto (10% administrativo declarado). '
  + 'Saldo nunca fica negativo.';
export const GOV24_SECURITY_RULE = 'Segurança sem injustiça: limites '
  + 'duros (tetos de contribuição, cooldown de propostas, teto de '
  + 'sanção coordenada de 15%, teto de gasto do fundo) bloqueiam '
  + 'abuso óbvio; heurísticas (rajadas de contribuições/propostas, '
  + 'troca repetida de voto, sanções em série) apenas sinalizam '
  + 'para revisão, sem punição automática — você pode apelar e a '
  + 'revisão registrada decide; no máximo fica um aviso no '
  + 'histórico. Moderação entre jogadores reais é do servidor.';

// ---------- catálogos ----------
export const GOV24_ORG_TYPES = {
  federacao: { name: '🏛️ Federação interestelar', stageMin: 3,
    quorumPct: 60, approvalPct: 60, voteDays: 10, duesDay: 4000,
    foundingCost: 2000000, fundCap: 200000000,
    objective: 'Ordem universal: legislação comum, mediação de '
      + 'disputas e estabilidade entre civilizações.',
    rules: ['Leis exigem maioria qualificada de 60%',
      'Liderança com mandato de 360 dias e no máximo 2 mandatos',
      'Sanções só abstratas, limitadas e reversíveis'],
    lawAreas: ['comercio', 'exploracao', 'colonizacao',
      'propriedade', 'circulacao'],
    projectKinds: ['rede_comunicacao', 'habitat_compartilhado',
      'corredor_comercial'] },
  comunidade_economica: { name: '💱 Comunidade econômica', stageMin: 2,
    quorumPct: 50, approvalPct: 55, voteDays: 7, duesDay: 3000,
    foundingCost: 1200000, fundCap: 160000000,
    objective: 'Integração econômica: circulação de recursos, '
      + 'corredores comerciais e fundos de investimento conjunto.',
    rules: ['Orçamento coletivo autoriza, nunca transfere sozinho',
      'Investimentos com teto e retorno de receita de serviços'],
    lawAreas: ['comercio', 'circulacao', 'mineracao'],
    projectKinds: ['corredor_comercial', 'infraestrutura_energetica'] },
  org_cientifica: { name: '🔬 Organização científica interestelar',
    stageMin: 2, quorumPct: 50, approvalPct: 55, voteDays: 7,
    duesDay: 2500, foundingCost: 1000000, fundCap: 120000000,
    objective: 'Cooperação científica: centros compartilhados, '
      + 'ciência aberta e padrões de exploração responsável.',
    rules: ['Resultados divididos proporcionalmente (IP fictícia)',
      'Ciência entra no pool existente, com tetos'],
    lawAreas: ['ciencia', 'exploracao', 'propriedade'],
    projectKinds: ['centro_cientifico', 'rede_comunicacao'] },
  alianca_comercial: { name: '⚓ Aliança comercial', stageMin: 2,
    quorumPct: 45, approvalPct: 50, voteDays: 6, duesDay: 3500,
    foundingCost: 900000, fundCap: 140000000,
    objective: 'Comércio interestelar justo: rotas, tarifas '
      + 'transparentes e corredores compartilhados.',
    rules: ['Tarifas e taxas sempre declaradas antes',
      'Nenhum membro concentra mais de 25% do peso de voto'],
    lawAreas: ['comercio', 'circulacao', 'mineracao'],
    projectKinds: ['corredor_comercial', 'rede_comunicacao'] },
  instituicao_ambiental: { name: '🌿 Instituição ambiental cósmica',
    stageMin: 2, quorumPct: 50, approvalPct: 60, voteDays: 8,
    duesDay: 2000, foundingCost: 800000, fundCap: 100000000,
    objective: 'Proteção ambiental interestelar: mineração '
      + 'responsável, habitats e projetos ambientais conjuntos.',
    rules: ['Proteção ambiental com custo de conformidade declarado',
      'Exploração só com limites e compensação'],
    lawAreas: ['ambiente', 'mineracao', 'exploracao', 'colonizacao'],
    projectKinds: ['projeto_ambiental', 'habitat_compartilhado'] },
  org_administrativa: { name: '🗂️ Organização administrativa',
    stageMin: 3, quorumPct: 55, approvalPct: 55, voteDays: 8,
    duesDay: 3000, foundingCost: 1500000, fundCap: 150000000,
    objective: 'Administração compartilhada: registros, auditoria, '
      + 'infraestrutura comum e resolução diplomática de disputas.',
    rules: ['Auditoria completa do fundo e das decisões',
      'Disputas sempre por negociação, mediação ou arbitragem'],
    lawAreas: ['propriedade', 'circulacao', 'colonizacao',
      'comercio'],
    projectKinds: ['infraestrutura_energetica', 'rede_comunicacao',
      'habitat_compartilhado'] },
};
export const gov24OrgTypeDef = (id) => GOV24_ORG_TYPES[id] || null;

export const GOV24_LAW_AREAS = {
  comercio: '⚓ Comércio', exploracao: '🧭 Exploração',
  mineracao: '⛏️ Mineração', colonizacao: '🪐 Colonização',
  ambiente: '🌿 Proteção ambiental',
  propriedade: '🏗️ Propriedade de infraestrutura',
  ciencia: '🔬 Cooperação científica',
  circulacao: '💱 Circulação de recursos',
};
// Leis: efeito diário por membro jogador (receita/custo/ciência/
// estabilidade), sempre limitado e explicado antes/depois.
export const GOV24_LAWS = [
  { id: 'comercio_justo', area: 'comercio',
    name: '⚓ Lei do comércio interestelar justo',
    desc: 'Tarifas transparentes e teto de taxa entre membros.',
    benefitDay: 9000, costDay: 2500, scienceDay: 0, stability: 2,
    durationDays: 720,
    explain: 'Receita de comércio +🪙 9.000/dia por membro jogador, '
      + 'custo de conformidade 🪙 2.500/dia; estabilidade +2.' },
  { id: 'exploracao_responsavel', area: 'exploracao',
    name: '🧭 Lei da exploração responsável',
    desc: 'Expedições registradas, limites de risco e partilha de '
      + 'descobertas entre membros.',
    benefitDay: 6000, costDay: 2000, scienceDay: 4, stability: 1,
    durationDays: 720,
    explain: 'Serviços de exploração +🪙 6.000/dia, +4 ciência/dia '
      + 'no pool existente, conformidade 🪙 2.000/dia.' },
  { id: 'mineracao_limitada', area: 'mineracao',
    name: '⛏️ Lei da mineração limitada',
    desc: 'Cotas de extração e compensação ambiental por membro.',
    benefitDay: 7500, costDay: 3000, scienceDay: 0, stability: 2,
    durationDays: 540,
    explain: 'Receita mineral regulada +🪙 7.500/dia, compensação '
      + '🪙 3.000/dia; estabilidade +2.' },
  { id: 'colonizacao_consentida', area: 'colonizacao',
    name: '🪐 Lei da colonização consentida',
    desc: 'Novos assentamentos só com registro, consentimento e '
      + 'administração compartilhada quando disputados.',
    benefitDay: 5000, costDay: 1800, scienceDay: 2, stability: 3,
    durationDays: 900,
    explain: 'Serviços de assentamento +🪙 5.000/dia, +2 '
      + 'ciência/dia, registro 🪙 1.800/dia; estabilidade +3.' },
  { id: 'protecao_ambiental_cosmica', area: 'ambiente',
    name: '🌿 Lei da proteção ambiental cósmica',
    desc: 'Áreas protegidas interestelares e metas de recuperação.',
    benefitDay: 4500, costDay: 2200, scienceDay: 3, stability: 3,
    durationDays: 900,
    explain: 'Turismo/ciência ambiental +🪙 4.500/dia, +3 '
      + 'ciência/dia, conformidade 🪙 2.200/dia; estabilidade +3.' },
  { id: 'propriedade_infraestrutura', area: 'propriedade',
    name: '🏗️ Lei da propriedade de infraestrutura',
    desc: 'Registro comum de megaconstruções, estações e redes; '
      + 'uso compartilhado com compensação proporcional.',
    benefitDay: 8000, costDay: 2600, scienceDay: 0, stability: 2,
    durationDays: 720,
    explain: 'Compensação de uso +🪙 8.000/dia, registro/auditoria '
      + '🪙 2.600/dia; estabilidade +2.' },
  { id: 'cooperacao_cientifica_aberta', area: 'ciencia',
    name: '🔬 Lei da cooperação científica aberta',
    desc: 'Ciência aberta entre membros com IP fictícia '
      + 'proporcional e licenciamento dividido.',
    benefitDay: 5500, costDay: 1500, scienceDay: 8, stability: 1,
    durationDays: 720,
    explain: 'Licenciamento +🪙 5.500/dia, +8 ciência/dia no pool '
      + 'existente, custo 🪙 1.500/dia.' },
  { id: 'circulacao_recursos', area: 'circulacao',
    name: '💱 Lei da circulação de recursos',
    desc: 'Transferências entre membros com registro, limites '
      + 'anti-manipulação e taxas declaradas.',
    benefitDay: 7000, costDay: 2000, scienceDay: 0, stability: 2,
    durationDays: 540,
    explain: 'Eficiência de circulação +🪙 7.000/dia, auditoria '
      + '🪙 2.000/dia; estabilidade +2.' },
];
export const gov24LawDef = (id) => GOV24_LAWS.find((l) => l.id === id)
  || null;

export const GOV24_PROJECT_KINDS = {
  rede_comunicacao: { name: '📡 Rede de comunicação interestelar',
    goalCoins: 8000000, totalDays: 120, benefitDays: 360,
    prestige: 30, science: 600,
    desc: 'Comunicação de baixa latência entre membros; benefício '
      + 'de serviços dividido proporcionalmente.' },
  infraestrutura_energetica: { name: '⚡ Infraestrutura energética '
    + 'compartilhada', goalCoins: 12000000, totalDays: 150,
    benefitDays: 360, prestige: 38, science: 400,
    desc: 'Energia compartilhada com perdas declaradas; receita de '
      + 'serviços dividida nas shares.' },
  centro_cientifico: { name: '🔬 Centro científico compartilhado',
    goalCoins: 10000000, totalDays: 140, benefitDays: 360,
    prestige: 42, science: 1200,
    desc: 'Pesquisa conjunta: ciência no pool existente e '
      + 'licenciamento dividido (IP fictícia proporcional).' },
  corredor_comercial: { name: '⚓ Corredor comercial coletivo',
    goalCoins: 9000000, totalDays: 110, benefitDays: 360,
    prestige: 32, science: 300,
    desc: 'Rota comercial com tarifas transparentes e receita '
      + 'dividida entre financiadores.' },
  habitat_compartilhado: { name: '🏝️ Habitat compartilhado',
    goalCoins: 14000000, totalDays: 180, benefitDays: 540,
    prestige: 48, science: 500,
    desc: 'Habitat administrado em conjunto, sem duplicar '
      + 'população das colônias existentes.' },
  projeto_ambiental: { name: '🌿 Projeto ambiental coletivo',
    goalCoins: 7000000, totalDays: 100, benefitDays: 360,
    prestige: 34, science: 700,
    desc: 'Recuperação ambiental interestelar com receita de '
      + 'turismo/ciência dividida.' },
};
export const gov24ProjectDef = (id) => GOV24_PROJECT_KINDS[id] || null;

export const GOV24_TREATY_KINDS = {
  longo_prazo: { name: '📜 Acordo de longo prazo',
    durationDays: 720, dailyCost: 3000, dailyBenefit: 6500,
    scienceDay: 2, desc: 'Cooperação ampla e estável por 720 dias.' },
  economico: { name: '💱 Tratado econômico', durationDays: 540,
    dailyCost: 2500, dailyBenefit: 7000, scienceDay: 0,
    desc: 'Comércio e circulação com taxas reduzidas declaradas.' },
  cientifico: { name: '🔬 Tratado científico', durationDays: 540,
    dailyCost: 2000, dailyBenefit: 4000, scienceDay: 7,
    desc: 'Ciência aberta e intercâmbio; ciência no pool existente.' },
  alianca_estrategica: { name: '🛡️ Aliança estratégica (abstrata)',
    durationDays: 900, dailyCost: 4000, dailyBenefit: 7500,
    scienceDay: 2, desc: 'Proteção administrativa mútua e mediação '
      + 'prioritária — sem combate, sem destruição.' },
};
export const GOV24_PROPOSAL_KINDS = {
  lei: '📜 Lei interestelar', revogacao: '↩️ Revogação de lei',
  orcamento: '💰 Orçamento coletivo (autorização)',
  projeto: '🏗️ Projeto de interesse coletivo',
  regulamento: '🗂️ Regulamento interno',
  eleicao: '🗳️ Eleição de liderança',
};
const REP_NAMES24 = ['Astra Valente', 'Caio Nebular', 'Lia Orbital',
  'Rui Estelar', 'Mara Cosmica', 'Teo Horizonte', 'Iris Galactica',
  'Nilo Prisma', 'Sora Vetor', 'Elan Meridiano', 'Vera Quasar',
  'Otto Pulsar'];
const SEED_ORGS24 = [
  { id: 'org_federacao_aurora', type: 'federacao',
    name: '🏛️ Federação Interestelar Aurora', emoji: '🏛️',
    color: '#7048e8', motto: 'Ordem com consentimento',
    members: ['porto_claro', 'nova_tecnica', 'vale_verde',
      'ilhas_livres'] },
  { id: 'org_comunidade_meridiano', type: 'comunidade_economica',
    name: '💱 Comunidade Econômica do Meridiano', emoji: '💱',
    color: '#1971c2', motto: 'Circulação transparente',
    members: ['porto_claro', 'vila_ferro', 'ilhas_livres'] },
  { id: 'org_ciencia_farol', type: 'org_cientifica',
    name: '🔬 Organização Científica Farol', emoji: '🔬',
    color: '#0ca678', motto: 'Conhecimento compartilhado',
    members: ['nova_tecnica', 'alto_serra', 'vale_verde'] },
  { id: 'org_alianca_portos', type: 'alianca_comercial',
    name: '⚓ Aliança Comercial dos Portos', emoji: '⚓',
    color: '#e8590c', motto: 'Rotas justas para todos',
    members: ['porto_claro', 'ilhas_livres', 'vila_ferro'] },
  { id: 'org_ambiente_serena', type: 'instituicao_ambiental',
    name: '🌿 Instituição Ambiental Serena', emoji: '🌿',
    color: '#2b8a3e', motto: 'Proteger para prosperar',
    members: ['vale_verde', 'alto_serra', 'ilhas_livres'] },
  { id: 'org_administracao_prisma', type: 'org_administrativa',
    name: '🗂️ Administração Compartilhada Prisma', emoji: '🗂️',
    color: '#a61e4d', motto: 'Registros claros, decisões claras',
    members: ['nova_tecnica', 'vila_ferro', 'alto_serra',
      'porto_claro'] },
];

// ---------- estado / migração aditiva ----------
function defaultGov24() {
  return { _v24: 1, day: 0, hourCarry: 0, seq: 0, orgs: [],
    proposals: [], laws: [], projects: [], treaties: [],
    sanctions: [], disputes: [], flags: [], prestige: 0,
    consent: { autoDues: false, duesCapDay: 0 },
    finance: { contributed: 0, duesPaid: 0, benefits: 0, costs: 0,
      refunds: 0, payouts: 0, adminSink: 0, sanctionCosts: 0 },
    counters: { orgsJoined: 0, orgsFounded: 0, proposals: 0,
      votesCast: 0, lawsEnacted: 0, lawsRevoked: 0,
      projectsDone: 0, treaties: 0, sanctions: 0, disputesResolved: 0,
      contributions: 0, flags: 0, appeals: 0, elections: 0 },
    actionLog: [], history: [], series: [], lastAt: 0 };
}
function cleanMember24(raw, fallbackName) {
  if (!raw || typeof raw.id !== 'string') return null;
  return { id: raw.id.slice(0, 60),
    name: String(raw.name || fallbackName || raw.id).slice(0, 70),
    kind: raw.kind === 'jogador' ? 'jogador' : 'simulada',
    role: ['lider', 'representante', 'membro', 'observador']
      .includes(raw.role) ? raw.role : 'membro',
    representative: String(raw.representative || '').slice(0, 60),
    joinedDay: clamp24(Math.floor(num24(raw.joinedDay)), -36500,
      365000),
    contributed: clamp24(num24(raw.contributed), 0, 1e13),
    prestige: clamp24(Math.floor(num24(raw.prestige)), 0, 1e9) };
}
function cleanLedger24(raw) {
  return (Array.isArray(raw) ? raw : [])
    .filter((e) => e && typeof e.kind === 'string')
    .slice(-GOV24_LIMITS.ledgerPerOrg).map((e) => ({
      day: clamp24(Math.floor(num24(e.day)), 0, 365000),
      kind: e.kind.slice(0, 30),
      actorId: String(e.actorId || '').slice(0, 60),
      actorName: String(e.actorName || '').slice(0, 70),
      amount: clamp24(num24(e.amount), -1e13, 1e13),
      balanceAfter: clamp24(num24(e.balanceAfter), 0, 1e13),
      note: String(e.note || '').slice(0, 300) }));
}
function cleanOrg24(raw) {
  if (!raw || !gov24OrgTypeDef(raw.type)
    || typeof raw.id !== 'string') return null;
  const def = gov24OrgTypeDef(raw.type);
  const members = (Array.isArray(raw.members) ? raw.members : [])
    .map((m) => cleanMember24(m)).filter(Boolean)
    .slice(0, GOV24_LIMITS.membersPerOrg);
  const fundRaw = raw.fund && typeof raw.fund === 'object'
    ? raw.fund : {};
  return { id: raw.id.slice(0, 80), type: raw.type,
    name: String(raw.name || def.name).slice(0, 90),
    emoji: String(raw.emoji || '🏛️').slice(0, 8),
    color: String(raw.color || '#7048e8').slice(0, 20),
    motto: String(raw.motto || '').slice(0, 90),
    objective: String(raw.objective || def.objective).slice(0, 300),
    rules: (Array.isArray(raw.rules) ? raw.rules : def.rules)
      .slice(0, 6).map((r) => String(r).slice(0, 200)),
    foundedDay: clamp24(Math.floor(num24(raw.foundedDay)), -36500,
      365000),
    foundedBy: String(raw.foundedBy || '').slice(0, 60),
    leaderId: String(raw.leaderId || (members[0] || {}).id || '')
      .slice(0, 60),
    leaderSinceDay: clamp24(Math.floor(num24(raw.leaderSinceDay)),
      -36500, 365000),
    leaderTerms: clamp24(Math.floor(num24(raw.leaderTerms, 1)), 0,
      99),
    quorumPct: clamp24(num24(raw.quorumPct, def.quorumPct), 30, 90),
    approvalPct: clamp24(num24(raw.approvalPct, def.approvalPct),
      50, 90),
    voteDays: clamp24(Math.floor(num24(raw.voteDays, def.voteDays)),
      3, 30),
    duesDay: clamp24(num24(raw.duesDay, def.duesDay), 0, 50000),
    fund: { balance: clamp24(num24(fundRaw.balance), 0, def.fundCap),
      authorizedBudget: clamp24(num24(fundRaw.authorizedBudget), 0,
        def.fundCap),
      ledger: cleanLedger24(fundRaw.ledger) },
    members,
    investments: (Array.isArray(raw.investments) ? raw.investments : [])
      .slice(-20).map((inv) => ({
        amount: clamp24(num24(inv && inv.amount), 0, 1e12),
        maturesDay: clamp24(Math.floor(num24(inv && inv.maturesDay)),
          0, 365000),
        returnCoins: clamp24(num24(inv && inv.returnCoins), 0,
          1e12) })),
    stability: clamp24(num24(raw.stability, 65), 0, 100) };
}
function record24(gov, category, title, body) {
  gov.history.push({ day: gov.day, category,
    title: String(title).slice(0, 200),
    body: String(body || '').slice(0, 500) });
  if (gov.history.length > GOV24_LIMITS.history) {
    gov.history.splice(0, gov.history.length - GOV24_LIMITS.history);
  }
}
function ledger24(gov, org, kind, actor, amount, note) {
  org.fund.balance = round24(clamp24(org.fund.balance + amount, 0,
    gov24OrgTypeDef(org.type).fundCap));
  org.fund.ledger.push({ day: gov.day, kind,
    actorId: actor ? actor.id : '',
    actorName: actor ? actor.name : 'Organização',
    amount: round24(amount), balanceAfter: org.fund.balance,
    note: String(note || '').slice(0, 300) });
  if (org.fund.ledger.length > GOV24_LIMITS.ledgerPerOrg) {
    org.fund.ledger.splice(0,
      org.fund.ledger.length - GOV24_LIMITS.ledgerPerOrg);
  }
  return org.fund.balance;
}
function seedOrgs24(state, gov, now) {
  const c15 = ensureCivilizations(state, now);
  for (const seed of SEED_ORGS24) {
    const def = gov24OrgTypeDef(seed.type);
    const members = seed.members.map((civId, i) => {
      const base = NPC_CIVILIZATIONS.find((c) => c.id === civId);
      return { id: civId, name: `${base.name} (simulada)`,
        kind: 'simulada', role: i === 0 ? 'lider' : 'representante',
        representative: REP_NAMES24[
          Math.floor(hash24(`rep:${seed.id}:${civId}`)
            * REP_NAMES24.length)],
        joinedDay: -720 + i * 30,
        contributed: 400000 + Math.floor(
          hash24(`seedfund:${seed.id}:${civId}`) * 600000),
        prestige: 20 + Math.floor(hash24(`seedprest:${civId}`) * 40) };
    });
    const org = { id: seed.id, type: seed.type, name: seed.name,
      emoji: seed.emoji, color: seed.color, motto: seed.motto,
      objective: def.objective, rules: [...def.rules],
      foundedDay: -720, foundedBy: seed.members[0],
      leaderId: seed.members[0], leaderSinceDay: -180,
      leaderTerms: 1, quorumPct: def.quorumPct,
      approvalPct: def.approvalPct, voteDays: def.voteDays,
      duesDay: def.duesDay,
      fund: { balance: 0, authorizedBudget: 0, ledger: [] },
      members, investments: [], stability: 68 };
    gov.orgs.push(org);
    // Fundo inicial sai dos tesouros simulados (conservação).
    for (const member of members) {
      const civ = c15.civs[member.id];
      const paid = civ ? Math.min(member.contributed,
        Math.max(0, Math.floor(civ.treasury * 0.35))) : 0;
      if (civ) civ.treasury -= paid;
      member.contributed = paid;
      ledger24(gov, org, 'fundacao', member, paid,
        'Contribuição fundadora do tesouro simulado (rotulado).');
    }
    record24(gov, 'fundacao', `Fundação: ${seed.name}`,
      `${def.name} fundada por civilizações simuladas rotuladas. `
      + `Objetivo: ${def.objective}`);
  }
  // Uma lei inicial vigente por federação/ambiental (histórico real).
  const fed = gov.orgs.find((o) => o.id === 'org_federacao_aurora');
  if (fed) {
    gov.laws.push({ id: 'law-seed-comercio', orgId: fed.id,
      lawId: 'comercio_justo', status: 'enacted', enactedDay: -360,
      expiresDay: 360,
      explanation: gov24LawDef('comercio_justo').explain });
    record24(gov, 'lei', 'Lei vigente: comércio justo',
      'Aprovada em assembleia simulada anterior; vigência e '
      + 'consequências declaradas no painel.');
  }
}
export function ensureGov24(state, now) {
  if (state.governance24 && state.governance24._v24 === 1
    && Array.isArray(state.governance24.orgs)) {
    return state.governance24;
  }
  const base = defaultGov24();
  const raw = state.governance24
    && typeof state.governance24 === 'object' ? state.governance24 : {};
  const gov = { ...base, ...raw };
  gov.day = clamp24(Math.floor(num24(raw.day)), 0, 365000);
  gov.hourCarry = clamp24(num24(raw.hourCarry), 0, 24);
  gov.seq = clamp24(Math.floor(num24(raw.seq)), 0, 1e9);
  gov.prestige = clamp24(Math.floor(num24(raw.prestige)), 0, 1e9);
  gov.orgs = (Array.isArray(raw.orgs) ? raw.orgs : [])
    .map(cleanOrg24).filter(Boolean).slice(0, GOV24_LIMITS.orgs);
  gov.proposals = (Array.isArray(raw.proposals) ? raw.proposals : [])
    .filter((p) => p && GOV24_PROPOSAL_KINDS[p.kind])
    .slice(-60).map((p) => ({ id: String(p.id || '').slice(0, 80),
      orgId: String(p.orgId || '').slice(0, 80), kind: p.kind,
      title: String(p.title || '').slice(0, 160),
      payload: p.payload && typeof p.payload === 'object'
        ? { lawId: String(p.payload.lawId || '').slice(0, 60),
          amount: clamp24(num24(p.payload.amount), 0, 1e12),
          projectKind: String(p.payload.projectKind || '')
            .slice(0, 60),
          candidateId: String(p.payload.candidateId || '')
            .slice(0, 60),
          ruleKey: String(p.payload.ruleKey || '').slice(0, 40),
          ruleValue: clamp24(num24(p.payload.ruleValue), 0, 1e6) }
        : {},
      proposerId: String(p.proposerId || '').slice(0, 60),
      createdDay: clamp24(Math.floor(num24(p.createdDay)), 0, 365000),
      endsDay: clamp24(Math.floor(num24(p.endsDay)), 0, 365000),
      status: ['open', 'approved', 'rejected', 'expired']
        .includes(p.status) ? p.status : 'open',
      votes: p.votes && typeof p.votes === 'object' ? p.votes : {},
      result: String(p.result || '').slice(0, 500) }));
  gov.laws = (Array.isArray(raw.laws) ? raw.laws : [])
    .filter((l) => l && gov24LawDef(l.lawId)).slice(-60)
    .map((l) => ({ id: String(l.id || '').slice(0, 80),
      orgId: String(l.orgId || '').slice(0, 80), lawId: l.lawId,
      status: ['enacted', 'revoked', 'expired'].includes(l.status)
        ? l.status : 'enacted',
      enactedDay: clamp24(Math.floor(num24(l.enactedDay)), -36500,
        365000),
      expiresDay: clamp24(Math.floor(num24(l.expiresDay)), 0, 365000),
      explanation: String(l.explanation || '').slice(0, 500) }));
  gov.projects = (Array.isArray(raw.projects) ? raw.projects : [])
    .filter((p) => p && gov24ProjectDef(p.kind)).slice(-40)
    .map((p) => ({ id: String(p.id || '').slice(0, 80),
      orgId: String(p.orgId || '').slice(0, 80), kind: p.kind,
      name: String(p.name || gov24ProjectDef(p.kind).name)
        .slice(0, 120),
      goalCoins: clamp24(num24(p.goalCoins), 0, 1e12),
      escrow: clamp24(num24(p.escrow), 0, 1e12),
      spent: clamp24(num24(p.spent), 0, 1e12),
      status: ['planning', 'active', 'completed', 'cancelled']
        .includes(p.status) ? p.status : 'planning',
      progressDays: clamp24(num24(p.progressDays), 0, 10000),
      totalDays: clamp24(num24(p.totalDays, 120), 1, 10000),
      benefitDaysLeft: clamp24(Math.floor(num24(p.benefitDaysLeft)),
        0, 10000),
      benefitPaid: clamp24(num24(p.benefitPaid), 0, 1e12),
      contributors: p.contributors
        && typeof p.contributors === 'object' ? p.contributors : {},
      createdDay: clamp24(Math.floor(num24(p.createdDay)), 0, 365000) }));
  gov.treaties = (Array.isArray(raw.treaties) ? raw.treaties : [])
    .filter((t) => t && GOV24_TREATY_KINDS[t.kind]).slice(-30)
    .map((t) => ({ id: String(t.id || '').slice(0, 80),
      civId: String(t.civId || '').slice(0, 60), kind: t.kind,
      status: ['proposed', 'counter', 'active', 'rejected', 'ended']
        .includes(t.status) ? t.status : 'proposed',
      terms: t.terms && typeof t.terms === 'object' ? {
        durationDays: clamp24(num24(t.terms.durationDays, 540), 30,
          3650),
        dailyCost: clamp24(num24(t.terms.dailyCost), 0, 1e6),
        dailyBenefit: clamp24(num24(t.terms.dailyBenefit), 0, 1e6),
        scienceDay: clamp24(num24(t.terms.scienceDay), 0, 100) }
        : { ...GOV24_TREATY_KINDS[t.kind] },
      counterTerms: t.counterTerms
        && typeof t.counterTerms === 'object' ? t.counterTerms : null,
      startedDay: clamp24(Math.floor(num24(t.startedDay, -1)), -1,
        365000),
      endsDay: clamp24(Math.floor(num24(t.endsDay)), 0, 365000),
      note: String(t.note || '').slice(0, 400) }));
  gov.sanctions = (Array.isArray(raw.sanctions) ? raw.sanctions : [])
    .slice(-30).map((s) => ({ id: String(s.id || '').slice(0, 80),
      fromId: String(s.fromId || '').slice(0, 60),
      toId: String(s.toId || '').slice(0, 60),
      intensity: clamp24(Math.floor(num24(s.intensity, 1)), 1,
        GOV24_LIMITS.sanctionIntensityMax),
      pct: clamp24(num24(s.pct), 0, GOV24_LIMITS.sanctionCapPct),
      status: ['active', 'lifted', 'expired'].includes(s.status)
        ? s.status : 'active',
      startedDay: clamp24(Math.floor(num24(s.startedDay)), 0, 365000),
      endsDay: clamp24(Math.floor(num24(s.endsDay)), 0, 365000),
      reason: String(s.reason || '').slice(0, 200),
      totalCost: clamp24(num24(s.totalCost), 0, 1e12) }));
  gov.disputes = (Array.isArray(raw.disputes) ? raw.disputes : [])
    .slice(-30).map((d) => ({ id: String(d.id || '').slice(0, 80),
      civId: String(d.civId || '').slice(0, 60),
      topic: String(d.topic || 'rota').slice(0, 60),
      status: ['open', 'counter', 'resolved'].includes(d.status)
        ? d.status : 'open',
      offerPct: clamp24(num24(d.offerPct, 50), 0, 100),
      counterPct: clamp24(num24(d.counterPct), 0, 100),
      resolution: String(d.resolution || '').slice(0, 400),
      createdDay: clamp24(Math.floor(num24(d.createdDay)), 0, 365000) }));
  gov.flags = (Array.isArray(raw.flags) ? raw.flags : []).slice(-30)
    .map((f) => ({ id: String(f.id || '').slice(0, 80),
      kind: String(f.kind || 'heuristica').slice(0, 40),
      detail: String(f.detail || '').slice(0, 400),
      status: ['open', 'appealed', 'dismissed', 'upheld']
        .includes(f.status) ? f.status : 'open',
      day: clamp24(Math.floor(num24(f.day)), 0, 365000),
      appeal: String(f.appeal || '').slice(0, 400) }));
  gov.consent = { autoDues: !!(raw.consent && raw.consent.autoDues),
    duesCapDay: clamp24(num24(raw.consent
      && raw.consent.duesCapDay), 0, 100000) };
  gov.finance = { ...base.finance, ...(raw.finance || {}) };
  for (const k of Object.keys(base.finance)) {
    gov.finance[k] = clamp24(num24(gov.finance[k]), 0, 1e15);
  }
  gov.counters = { ...base.counters, ...(raw.counters || {}) };
  for (const k of Object.keys(base.counters)) {
    gov.counters[k] = clamp24(Math.floor(num24(gov.counters[k])), 0,
      1e9);
  }
  gov.actionLog = (Array.isArray(raw.actionLog) ? raw.actionLog : [])
    .filter((a) => a && typeof a.kind === 'string').slice(-80)
    .map((a) => ({ day: clamp24(Math.floor(num24(a.day)), 0, 365000),
      kind: a.kind.slice(0, 30),
      amount: clamp24(num24(a.amount), 0, 1e12) }));
  gov.history = (Array.isArray(raw.history) ? raw.history : [])
    .filter((h) => h && typeof h.title === 'string')
    .slice(-GOV24_LIMITS.history).map((h) => ({
      day: clamp24(Math.floor(num24(h.day)), 0, 365000),
      category: String(h.category || 'governanca').slice(0, 30),
      title: h.title.slice(0, 200),
      body: String(h.body || '').slice(0, 500) }));
  gov.series = (Array.isArray(raw.series) ? raw.series : [])
    .filter((s) => s && typeof s === 'object')
    .slice(-GOV24_LIMITS.series).map((s) => ({
      day: clamp24(Math.floor(num24(s.day)), 0, 365000),
      stability: clamp24(num24(s.stability), 0, 100),
      fundTotal: clamp24(num24(s.fundTotal), 0, 1e13),
      laws: clamp24(Math.floor(num24(s.laws)), 0, 100) }));
  gov.lastAt = clamp24(num24(raw.lastAt), 0, 1e15);
  gov._v24 = 1;
  state.governance24 = gov;
  if (!gov.orgs.length) seedOrgs24(state, gov, now);
  return gov;
}
function nextId24(gov, prefix) {
  gov.seq += 1;
  return `${prefix}24-${gov.day}-${gov.seq}`;
}
export const gov24Org = (gov, orgId) => gov.orgs
  .find((o) => o.id === orgId) || null;
export const gov24Member = (org, memberId) => (org ? org.members
  .find((m) => m.id === memberId) || null : null);
export function gov24MyOrgs(state, now) {
  const gov = ensureGov24(state, now);
  return gov.orgs.filter((o) => gov24Member(o, 'voce'));
}
function grantScience24(state, points, now) {
  ensureWorld(state, now);
  const sci = state.world.science;
  const gain = Math.max(0, Math.round(points));
  sci.points = clamp24(num24(sci.points) + gain, 0, 100000);
  sci.totalEarned = clamp24(num24(sci.totalEarned) + gain, 0,
    10000000);
  return gain;
}
function relation24(state, civId, now) {
  ensureWorld(state, now);
  const rel = state.world.diplomacy
    && state.world.diplomacy[civId];
  return rel ? clamp24(num24(rel.relation), -100, 100) : 0;
}
function addRelation24(state, civId, delta, now) {
  ensureWorld(state, now);
  if (!state.world.diplomacy) state.world.diplomacy = {};
  if (!state.world.diplomacy[civId]) {
    state.world.diplomacy[civId] = { relation: 0 };
  }
  const rel = state.world.diplomacy[civId];
  rel.relation = clamp24(num24(rel.relation) + delta, -100, 100);
  return rel.relation;
}

// ---------- peso de voto anti-manipulação ----------
export function gov24VoteWeight(member, org, day) {
  if (!member) return 0;
  const tenure = Math.max(0, day - member.joinedDay);
  const tenureFactor = tenure < 30 ? 0.25 : tenure < 90 ? 0.5 : 1;
  const contributionBonus = Math.min(0.5,
    Math.log10(1 + Math.max(0, member.contributed)) / 14);
  const roleBonus = member.role === 'representante' ? 0.25
    : member.role === 'lider' ? 0.25 : 0;
  const weight = clamp24(tenureFactor + contributionBonus + roleBonus,
    0.1, GOV24_LIMITS.voteWeightCap);
  return { weight: round24(weight), tenureDays: tenure, tenureFactor,
    contributionBonus: round24(contributionBonus), roleBonus,
    cap: GOV24_LIMITS.voteWeightCap,
    note: 'Peso = tempo de adesão (0,25/0,5/1) + contribuição '
      + '(máx +0,5) + representante/líder (+0,25), teto 1,75; '
      + 'nenhum membro passa de 25% do total.' };
}
// Aplica teto de concentração: nenhum membro > 25% do peso total.
export function gov24CappedWeights(org, day) {
  const raw = org.members.map((m) => ({ memberId: m.id,
    ...gov24VoteWeight(m, org, day) }));
  let weights = raw.map((r) => r.weight);
  // Com menos de 4 membros, 25% é impossível: teto = 100/n.
  const share = Math.max(GOV24_LIMITS.memberWeightShareCapPct / 100,
    raw.length ? 1 / raw.length : 1);
  for (let iter = 0; iter < 60; iter++) {
    const total = weights.reduce((s, w) => s + w, 0);
    if (total <= 0) break;
    let changed = false;
    weights = weights.map((w) => {
      // w/(w+outros) <= share  <=>  w <= outros*share/(1-share)
      const cap = (total - w) * share / (1 - share);
      if (w > cap + 1e-9) { changed = true; return cap; }
      return w;
    });
    if (!changed) break;
  }
  const total = weights.reduce((s, w) => s + w, 0);
  return raw.map((r, i) => ({ ...r, cappedWeight: round24(weights[i]),
    sharePct: total > 0 ? round24(weights[i] / total * 100) : 0 }));
}
export function gov24Tally(org, proposal, day) {
  const capped = gov24CappedWeights(org, day);
  const byId = new Map(capped.map((c) => [c.memberId, c]));
  const totalWeight = capped.reduce((s, c) => s + c.cappedWeight, 0);
  let yes = 0; let no = 0; let abstain = 0; let voters = 0;
  for (const [memberId, vote] of Object.entries(proposal.votes || {})) {
    const info = byId.get(memberId);
    if (!info) continue;
    voters += 1;
    if (vote.vote === 'sim') yes += info.cappedWeight;
    else if (vote.vote === 'nao') no += info.cappedWeight;
    else abstain += info.cappedWeight;
  }
  const cast = yes + no + abstain;
  const quorumPct = totalWeight > 0 ? cast / totalWeight * 100 : 0;
  const approvalPct = yes + no > 0 ? yes / (yes + no) * 100 : 0;
  return { totalWeight: round24(totalWeight), yes: round24(yes),
    no: round24(no), abstain: round24(abstain), voters,
    members: org.members.length, quorumPct: round24(quorumPct),
    quorumNeededPct: org.quorumPct,
    approvalPct: round24(approvalPct),
    approvalNeededPct: org.approvalPct,
    quorumOk: quorumPct >= org.quorumPct,
    approved: quorumPct >= org.quorumPct
      && approvalPct >= org.approvalPct && yes > no,
    weights: capped,
    note: GOV24_VOTE_RULE };
}
export function gov24OrgStability(gov, org) {
  const capped = gov24CappedWeights(org, gov.day);
  const maxShare = capped.reduce((m, c) => Math.max(m, c.sharePct), 0);
  const concentrationPenalty = Math.max(0, maxShare - 25) * 0.8;
  const fundHealth = clamp24(org.fund.balance
    / Math.max(1, gov24OrgTypeDef(org.type).fundCap) * 400, 0, 20);
  const laws = gov.laws.filter((l) => l.orgId === org.id
    && l.status === 'enacted').length;
  const openProposals = gov.proposals.filter((p) => p.orgId === org.id
    && p.status === 'open').length;
  const score = clamp24(55 + fundHealth + Math.min(10, laws * 2)
    + Math.min(8, org.members.length * 1.5)
    - concentrationPenalty - openProposals * 1.5, 0, 100);
  org.stability = round24(score);
  return { score: org.stability, maxWeightSharePct: round24(maxShare),
    fundHealth: round24(fundHealth), lawsActive: laws,
    openProposals,
    note: 'Estabilidade = base + saúde do fundo + leis vigentes + '
      + 'participação − concentração de peso − propostas abertas.' };
}
export function gov24GlobalStability(state, now) {
  const gov = ensureGov24(state, now);
  const orgScores = gov.orgs.map((o) => gov24OrgStability(gov, o)
    .score);
  const activeSanctions = gov.sanctions
    .filter((s) => s.status === 'active').length;
  const openDisputes = gov.disputes
    .filter((d) => d.status !== 'resolved').length;
  const score = clamp24((orgScores.length
    ? orgScores.reduce((s, v) => s + v, 0) / orgScores.length : 50)
    - activeSanctions * 3 - openDisputes * 2, 0, 100);
  return { score: round24(score), organizations: gov.orgs.length,
    activeSanctions, openDisputes,
    lawsActive: gov.laws.filter((l) => l.status === 'enacted').length,
    fundTotal: Math.round(gov.orgs.reduce(
      (s, o) => s + o.fund.balance, 0)),
    note: 'Índice de estabilidade universal: média das '
      + 'organizações menos sanções/disputas ativas (abstratas).' };
}

// ---------- segurança: heurísticas sem punição automática ----------
function logAction24(gov, kind, amount = 0) {
  gov.actionLog.push({ day: gov.day, kind, amount });
  if (gov.actionLog.length > 80) {
    gov.actionLog.splice(0, gov.actionLog.length - 80);
  }
  const recent = (k, days) => gov.actionLog
    .filter((a) => a.kind === k && gov.day - a.day <= days).length;
  const checks = [
    ['contribuicao', 7, 8, 'rajada_contribuicoes',
      'Muitas contribuições em poucos dias (possível manipulação '
      + 'de peso de voto).'],
    ['proposta', 30, 5, 'rajada_propostas',
      'Muitas propostas em 30 dias (possível abuso de pauta).'],
    ['troca_voto', 30, 4, 'troca_voto_repetida',
      'Troca repetida de voto (possível coordenação indevida).'],
    ['sancao', 90, 3, 'sancoes_em_serie',
      'Sanções em série (possível abuso de poder).'],
  ];
  for (const [actionKind, days, threshold, flagKind, detail]
    of checks) {
    if (kind !== actionKind) continue;
    if (recent(actionKind, days) < threshold) continue;
    if (gov.flags.some((f) => f.kind === flagKind
      && f.status !== 'dismissed' && gov.day - f.day <= days)) {
      continue;
    }
    gov.flags.push({ id: nextId24(gov, 'flag'), kind: flagKind,
      detail: `${detail} Sinalizado para revisão — nenhuma punição `
        + 'automática foi aplicada; você pode apelar.',
      status: 'open', day: gov.day, appeal: '' });
    gov.counters.flags += 1;
    record24(gov, 'seguranca', 'Heurística sinalizou revisão',
      `${detail} Sem punição automática (regra declarada).`);
  }
}
export function appealGov24Flag(state, flagId, text, now) {
  const gov = ensureGov24(state, now);
  const flag = gov.flags.find((f) => f.id === flagId);
  if (!flag) return { ok: false, error: 'Sinalização não encontrada.' };
  if (flag.status !== 'open') {
    return { ok: false, error: 'Esta sinalização já foi tratada.' };
  }
  flag.status = 'appealed';
  flag.appeal = String(text || 'Solicito revisão.').slice(0, 400);
  gov.counters.appeals += 1;
  record24(gov, 'seguranca', 'Apelação registrada',
    'Revisão humana simulada por regras decidirá em até 7 dias; '
    + 'nenhuma punição automática enquanto isso.');
  return { ok: true, flag, note: GOV24_SECURITY_RULE };
}
export function gov24SecurityReport(state, now) {
  const gov = ensureGov24(state, now);
  return { flags: [...gov.flags].reverse(),
    open: gov.flags.filter((f) => f.status === 'open').length,
    appealed: gov.flags.filter((f) => f.status === 'appealed').length,
    limits: { contributionDayCap: GOV24_LIMITS.contributionDayCap,
      sanctionCapPct: GOV24_LIMITS.sanctionCapPct,
      fundSpendCapPct: GOV24_LIMITS.fundSpendCapPct,
      memberWeightShareCapPct:
        GOV24_LIMITS.memberWeightShareCapPct },
    note: GOV24_SECURITY_RULE };
}

// ---------- adesão / fundação / representantes ----------
export function gov24OrgGate(state, orgId, now) {
  const gov = ensureGov24(state, now);
  const org = gov24Org(gov, orgId);
  if (!org) return { ok: false, error: 'Organização não encontrada.' };
  const def = gov24OrgTypeDef(org.type);
  const stage = postPlanetaryStage(state, now);
  const missing = [];
  if (stage.index < def.stageMin) {
    missing.push(`estágio pós-planetário ${def.stageMin} `
      + `(você: ${stage.index})`);
  }
  if (gov24Member(org, 'voce')) missing.push('você já é membro');
  if (org.members.length >= GOV24_LIMITS.membersPerOrg) {
    missing.push('organização cheia (teto de membros)');
  }
  if (gov24MyOrgs(state, now).length >= GOV24_LIMITS.orgsPerMember) {
    missing.push(`teto de ${GOV24_LIMITS.orgsPerMember} organizações `
      + 'por membro (anti-concentração)');
  }
  return { ok: missing.length === 0, org, def, stage, missing,
    error: missing.length ? `Requer: ${missing.join('; ')}.` : null };
}
export function joinGov24Org(state, orgId, opts = {}, now) {
  const gate = gov24OrgGate(state, orgId, now);
  if (!gate.ok) return { ok: false, error: gate.error };
  const gov = ensureGov24(state, now);
  const member = { id: 'voce',
    name: `${state.cityName || 'Sua civilização'} (você)`,
    kind: 'jogador', role: 'representante',
    representative: String(opts.representative
      || 'Representante da sua civilização').slice(0, 60),
    joinedDay: gov.day, contributed: 0, prestige: 0 };
  gate.org.members.push(member);
  gov.counters.orgsJoined += 1;
  record24(gov, 'fundacao', `Adesão: ${gate.org.name}`,
    'Sua civilização aderiu com representante próprio. Peso de '
    + 'voto inicial reduzido (anti-manipulação) e contribuição '
    + 'sempre voluntária.');
  worldRecordHistory(state, 'civilizacao',
    `Organização interestelar: ${gate.org.name}`,
    'Adesão registrada com representante e regras declaradas.', now);
  return { ok: true, org: gate.org, member,
    weight: gov24VoteWeight(member, gate.org, gov.day),
    voteRule: GOV24_VOTE_RULE };
}
export function leaveGov24Org(state, orgId, now) {
  const gov = ensureGov24(state, now);
  const org = gov24Org(gov, orgId);
  if (!org || !gov24Member(org, 'voce')) {
    return { ok: false, error: 'Você não é membro desta organização.' };
  }
  if (org.leaderId === 'voce' && org.members.length > 1) {
    return { ok: false, error: 'Liderança não sai sem eleição/'
      + 'transferência (anti-abandono administrativo).' };
  }
  org.members = org.members.filter((m) => m.id !== 'voce');
  record24(gov, 'fundacao', `Saída: ${org.name}`,
    'Saída registrada; contribuições já feitas permanecem no fundo '
    + 'coletivo (regra declarada), sem perda de progresso.');
  return { ok: true, org };
}
export function foundGov24Org(state, type, opts = {}, now) {
  const gov = ensureGov24(state, now);
  const def = gov24OrgTypeDef(type);
  if (!def) return { ok: false, error: 'Tipo de organização inválido.' };
  const stage = postPlanetaryStage(state, now);
  if (stage.index < def.stageMin) {
    return { ok: false, error: `Requer estágio pós-planetário `
      + `${def.stageMin} (você: ${stage.index}).` };
  }
  if (gov.orgs.length >= GOV24_LIMITS.orgs) {
    return { ok: false, error: 'Teto de organizações atingido.' };
  }
  if (gov24MyOrgs(state, now).length >= GOV24_LIMITS.orgsPerMember) {
    return { ok: false, error: 'Teto de organizações por membro '
      + '(anti-concentração).' };
  }
  const cost = def.foundingCost;
  if (state.coins < cost) {
    return { ok: false, error: `Moedas insuficientes (fundação `
      + `🪙 ${cost.toLocaleString('pt-BR')} entra no fundo coletivo).` };
  }
  state.coins -= cost;
  const name = String(opts.name || def.name).slice(0, 90);
  const org = { id: nextId24(gov, 'org'), type, name,
    emoji: String(opts.emoji || '🏛️').slice(0, 8),
    color: '#7048e8', motto: String(opts.motto || '').slice(0, 90),
    objective: def.objective, rules: [...def.rules],
    foundedDay: gov.day, foundedBy: 'voce', leaderId: 'voce',
    leaderSinceDay: gov.day, leaderTerms: 1,
    quorumPct: def.quorumPct, approvalPct: def.approvalPct,
    voteDays: def.voteDays, duesDay: def.duesDay,
    fund: { balance: 0, authorizedBudget: 0, ledger: [] },
    members: [{ id: 'voce',
      name: `${state.cityName || 'Sua civilização'} (você)`,
      kind: 'jogador', role: 'lider',
      representative: String(opts.representative
        || 'Representante da sua civilização').slice(0, 60),
      joinedDay: gov.day, contributed: cost, prestige: 0 }],
    investments: [], stability: 60 };
  // Convida civilizações simuladas afins (mesmas regras/tetos).
  const c15 = ensureCivilizations(state, now);
  const invited = NPC_CIVILIZATIONS
    .filter((base) => hash24(`found:${type}:${base.id}`) < 0.55)
    .slice(0, 3);
  for (const base of invited) {
    const civ = c15.civs[base.id];
    const paid = civ ? Math.min(300000,
      Math.max(0, Math.floor(civ.treasury * 0.03))) : 0;
    if (civ) civ.treasury -= paid;
    org.members.push({ id: base.id,
      name: `${base.name} (simulada)`, kind: 'simulada',
      role: 'representante',
      representative: REP_NAMES24[Math.floor(
        hash24(`rep:${org.id}:${base.id}`) * REP_NAMES24.length)],
      joinedDay: gov.day, contributed: paid, prestige: 10 });
    org._seedPaid = org._seedPaid || [];
    org._seedPaid.push({ id: base.id, paid });
  }
  gov.orgs.push(org);
  ledger24(gov, org, 'fundacao', org.members[0], cost,
    'Contribuição fundadora (sua) ao fundo coletivo.');
  for (const seedPaid of org._seedPaid || []) {
    ledger24(gov, org, 'fundacao',
      gov24Member(org, seedPaid.id), seedPaid.paid,
      'Contribuição fundadora do tesouro simulado.');
  }
  delete org._seedPaid;
  gov.finance.contributed += cost;
  gov.counters.orgsFounded += 1;
  gov.prestige += 10;
  addLedger(state, 'governanca24', `Fundação: ${name}`, -cost, 0, now);
  record24(gov, 'fundacao', `Fundação: ${name}`,
    `${def.name} fundada por você; ${invited.length} civilização(ões) `
    + 'simulada(s) aderiram sob as mesmas regras. Fundo inicial '
    + 'registrado no ledger.');
  return { ok: true, org, cost, invited: invited.map((c) => c.id) };
}
export function setGov24Representative(state, orgId, name, now) {
  const gov = ensureGov24(state, now);
  const org = gov24Org(gov, orgId);
  const member = org && gov24Member(org, 'voce');
  if (!member) return { ok: false, error: 'Você não é membro.' };
  member.representative = String(name || '').trim().slice(0, 60)
    || member.representative;
  record24(gov, 'lideranca', `Representante: ${org.name}`,
    `Novo representante da sua civilização: `
    + `${member.representative}.`);
  return { ok: true, member };
}
export function setGov24DuesConsent(state, autoDues, duesCapDay, now) {
  const gov = ensureGov24(state, now);
  gov.consent = { autoDues: !!autoDues,
    duesCapDay: clamp24(num24(duesCapDay), 0, 100000) };
  record24(gov, 'contribuicao', 'Consentimento de cotas atualizado',
    autoDues ? `Cotas automáticas autorizadas até 🪙 `
      + `${gov.consent.duesCapDay.toLocaleString('pt-BR')}/dia no `
      + 'total; sem consentimento, nada é debitado.'
      : 'Cotas automáticas desligadas: nenhum débito sem ação sua.');
  return { ok: true, consent: gov.consent };
}

// ---------- fundo coletivo ----------
export function contributeGov24Fund(state, orgId, coins, now) {
  const gov = ensureGov24(state, now);
  const org = gov24Org(gov, orgId);
  const member = org && gov24Member(org, 'voce');
  if (!member) return { ok: false, error: 'Você não é membro.' };
  const amount = clamp24(Math.floor(num24(coins)), 1,
    GOV24_LIMITS.contributionDayCap);
  const todayTotal = gov.actionLog
    .filter((a) => a.kind === 'contribuicao' && a.day === gov.day)
    .reduce((s, a) => s + a.amount, 0);
  if (todayTotal + amount > GOV24_LIMITS.contributionDayCap) {
    return { ok: false, error: 'Teto diário de contribuição '
      + '(anti-manipulação de peso/fundo).' };
  }
  if (state.coins < amount) {
    return { ok: false, error: 'Moedas insuficientes.' };
  }
  if (org.fund.balance + amount
    > gov24OrgTypeDef(org.type).fundCap) {
    return { ok: false, error: 'Fundo no teto da organização.' };
  }
  state.coins -= amount;
  member.contributed += amount;
  ledger24(gov, org, 'contribuicao', member, amount,
    'Contribuição voluntária e consentida ao fundo coletivo.');
  gov.finance.contributed += amount;
  gov.counters.contributions += 1;
  logAction24(gov, 'contribuicao', amount);
  addLedger(state, 'governanca24', `Fundo: ${org.name}`, -amount, 0,
    now);
  record24(gov, 'contribuicao', `Contribuição: ${org.name}`,
    `🪙 ${amount.toLocaleString('pt-BR')} ao fundo coletivo `
    + `(saldo 🪙 ${Math.round(org.fund.balance)
      .toLocaleString('pt-BR')}); ledger auditável.`);
  return { ok: true, org, amount, balance: org.fund.balance,
    fundRule: GOV24_FUND_RULE };
}
export function investGov24Fund(state, orgId, coins, now) {
  const gov = ensureGov24(state, now);
  const org = gov24Org(gov, orgId);
  const member = org && gov24Member(org, 'voce');
  if (!member) return { ok: false, error: 'Você não é membro.' };
  if (org.leaderId !== 'voce' && member.role !== 'representante') {
    return { ok: false, error: 'Investimento do fundo exige '
      + 'liderança ou representação.' };
  }
  const amount = clamp24(Math.floor(num24(coins)), 1, 1e12);
  const cap = Math.floor(org.fund.balance
    * GOV24_LIMITS.fundSpendCapPct / 100);
  if (amount > cap) {
    return { ok: false, error: `Teto de gasto por operação: `
      + `${GOV24_LIMITS.fundSpendCapPct}% do fundo `
      + `(🪙 ${cap.toLocaleString('pt-BR')}).` };
  }
  if (amount > org.fund.authorizedBudget) {
    return { ok: false, error: 'Sem orçamento autorizado suficiente: '
      + 'aprove um orçamento em assembleia antes (votação autoriza, '
      + 'não transfere).' };
  }
  org.fund.authorizedBudget -= amount;
  ledger24(gov, org, 'investimento', member, -amount,
    'Investimento coletivo autorizado em infraestrutura/serviços '
    + 'de membros; retorno de receita com teto em 180 dias.');
  org.investments = org.investments || [];
  org.investments.push({ amount, maturesDay: gov.day + 180,
    returnCoins: Math.round(amount * 1.08) });
  record24(gov, 'contribuicao', `Investimento do fundo: ${org.name}`,
    `🪙 ${amount.toLocaleString('pt-BR')} investidos dentro do `
    + 'orçamento autorizado; retorno previsto de 108% em 180 dias '
    + '(receita de serviços, com teto e ledger).');
  return { ok: true, org, amount,
    returnCoins: Math.round(amount * 1.08), maturesDay: gov.day + 180 };
}

// ---------- assembleias: propostas e votações ----------
function npcVoteDecision24(state, gov, org, proposal, member, now) {
  const civ = ensureCivilizations(state, now).civs[member.id] || {};
  const rel = relation24(state, member.id, now);
  let score = 0.52 + rel / 200
    + (num24(civ.reputation, 50) - 50) / 400
    + (hash24(`vote:${proposal.id}:${member.id}`) - 0.5) * 0.24;
  if (proposal.kind === 'lei') {
    const law = gov24LawDef(proposal.payload.lawId);
    if (law) {
      const affinity = { comercio: num24(civ.trade, 50),
        ciencia: num24(civ.technology, 50),
        ambiente: 100 - num24(civ.resources, 50) + 30,
        mineracao: num24(civ.resources, 50),
        exploracao: num24(civ.technology, 50),
        colonizacao: num24(civ.economy, 50),
        propriedade: num24(civ.infrastructure, 50),
        circulacao: num24(civ.trade, 50) }[law.area] || 50;
      score += (affinity - 30) / 160 + 0.04; // alinhamento ao objetivo da organização
    }
  }
  if (proposal.kind === 'orcamento') score += 0.05;
  if (proposal.kind === 'revogacao') score -= 0.08;
  if (proposal.kind === 'eleicao') {
    score = proposal.payload.candidateId === member.id ? 0.95
      : 0.35 + rel / 300
        + (hash24(`election:${proposal.id}:${member.id}`) - 0.5) * 0.4;
  }
  if (score >= 0.52) return 'sim';
  if (score <= 0.38) return 'nao';
  return 'abstencao';
}
export function proposeGov24(state, orgId, kind, payload = {}, now) {
  const gov = ensureGov24(state, now);
  const org = gov24Org(gov, orgId);
  const member = org && gov24Member(org, 'voce');
  if (!member) return { ok: false, error: 'Você não é membro.' };
  if (!GOV24_PROPOSAL_KINDS[kind]) {
    return { ok: false, error: 'Tipo de proposta inválido.' };
  }
  const openOrg = gov.proposals.filter((p) => p.orgId === orgId
    && p.status === 'open').length;
  const openMine = gov.proposals.filter((p) => p.proposerId === 'voce'
    && p.status === 'open').length;
  if (openOrg >= GOV24_LIMITS.proposalsOpenPerOrg
    || openMine >= GOV24_LIMITS.proposalsOpenPerMember) {
    return { ok: false, error: 'Teto de propostas abertas '
      + '(anti-abuso de pauta).' };
  }
  const lastMine = gov.actionLog.filter((a) => a.kind === 'proposta')
    .slice(-1)[0];
  if (lastMine && gov.day - lastMine.day
    < GOV24_LIMITS.proposalCooldownDays && openMine > 0) {
    return { ok: false, error: 'Cooldown de propostas '
      + `(${GOV24_LIMITS.proposalCooldownDays} dias entre pautas `
      + 'simultâneas suas).' };
  }
  const cleanPayload = {};
  let title = '';
  if (kind === 'lei' || kind === 'revogacao') {
    const law = gov24LawDef(payload.lawId);
    if (!law) return { ok: false, error: 'Lei desconhecida.' };
    if (!gov24OrgTypeDef(org.type).lawAreas.includes(law.area)) {
      return { ok: false, error: `Esta organização não legisla `
        + `sobre ${GOV24_LAW_AREAS[law.area]} (objetivo próprio).` };
    }
    const active = gov.laws.some((l) => l.orgId === orgId
      && l.lawId === law.id && l.status === 'enacted');
    if (kind === 'lei' && active) {
      return { ok: false, error: 'Lei já vigente nesta organização.' };
    }
    if (kind === 'revogacao' && !active) {
      return { ok: false, error: 'Lei não está vigente para revogar.' };
    }
    cleanPayload.lawId = law.id;
    title = `${kind === 'lei' ? 'Proposta de lei' : 'Revogação'}: `
      + law.name;
  } else if (kind === 'orcamento') {
    const amount = clamp24(Math.floor(num24(payload.amount)), 1,
      gov24OrgTypeDef(org.type).fundCap);
    cleanPayload.amount = amount;
    title = `Orçamento coletivo de 🪙 `
      + `${amount.toLocaleString('pt-BR')} (autorização, sem `
      + 'transferência automática)';
  } else if (kind === 'projeto') {
    const def = gov24ProjectDef(payload.projectKind);
    if (!def) return { ok: false, error: 'Projeto desconhecido.' };
    if (!gov24OrgTypeDef(org.type).projectKinds
      .includes(payload.projectKind)) {
      return { ok: false, error: 'Este tipo de projeto não é do '
        + 'escopo desta organização.' };
    }
    cleanPayload.projectKind = payload.projectKind;
    title = `Projeto coletivo: ${def.name}`;
  } else if (kind === 'eleicao') {
    const candidate = gov24Member(org, payload.candidateId || 'voce');
    if (!candidate) return { ok: false, error: 'Candidato inválido.' };
    if (candidate.id === org.leaderId
      && org.leaderTerms >= GOV24_LIMITS.leaderMaxTerms) {
      return { ok: false, error: 'Liderança atingiu o limite de '
        + 'mandatos (anti-concentração).' };
    }
    cleanPayload.candidateId = candidate.id;
    title = `Eleição de liderança: ${candidate.name}`;
  } else if (kind === 'regulamento') {
    const ruleKey = ['quorumPct', 'approvalPct', 'duesDay']
      .includes(payload.ruleKey) ? payload.ruleKey : 'quorumPct';
    const bounds = { quorumPct: [30, 90], approvalPct: [50, 90],
      duesDay: [0, 20000] }[ruleKey];
    cleanPayload.ruleKey = ruleKey;
    cleanPayload.ruleValue = clamp24(num24(payload.ruleValue),
      bounds[0], bounds[1]);
    title = `Regulamento: ${ruleKey} → ${cleanPayload.ruleValue} `
      + '(dentro dos limites constitucionais)';
  }
  const proposal = { id: nextId24(gov, 'proposal'), orgId, kind,
    title, payload: cleanPayload, proposerId: 'voce',
    createdDay: gov.day, endsDay: gov.day + org.voteDays,
    status: 'open', votes: {}, result: '' };
  gov.proposals.push(proposal);
  gov.counters.proposals += 1;
  logAction24(gov, 'proposta');
  record24(gov, 'votacao', `Proposta aberta: ${title}`,
    `${org.name}: assembleia com quórum ${org.quorumPct}%, maioria `
    + `${org.approvalPct}%, prazo de ${org.voteDays} dias. `
    + GOV24_VOTE_RULE);
  return { ok: true, proposal, tally: gov24Tally(org, proposal,
    gov.day), voteRule: GOV24_VOTE_RULE,
    explanation: kind === 'lei'
      ? gov24LawDef(cleanPayload.lawId).explain
      : kind === 'orcamento'
        ? 'Aprovar apenas autoriza gasto futuro do fundo já '
          + 'contribuído; nenhum recurso sai da sua conta.'
        : 'Consequências declaradas no painel antes da votação.' };
}
export function voteGov24(state, proposalId, vote, now) {
  const gov = ensureGov24(state, now);
  const proposal = gov.proposals.find((p) => p.id === proposalId);
  if (!proposal || proposal.status !== 'open') {
    return { ok: false, error: 'Proposta não está aberta.' };
  }
  const org = gov24Org(gov, proposal.orgId);
  const member = org && gov24Member(org, 'voce');
  if (!member) return { ok: false, error: 'Só membros votam.' };
  if (!['sim', 'nao', 'abstencao'].includes(vote)) {
    return { ok: false, error: 'Voto inválido.' };
  }
  const previous = proposal.votes.voce;
  if (previous && previous.vote !== vote) {
    logAction24(gov, 'troca_voto');
  }
  const coinsBefore = state.coins;
  const fundBefore = org.fund.balance;
  proposal.votes.voce = { vote, day: gov.day };
  gov.counters.votesCast += 1;
  return { ok: true, proposal,
    tally: gov24Tally(org, proposal, gov.day),
    coinsUnchanged: state.coins === coinsBefore
      && org.fund.balance === fundBefore,
    note: 'Voto registrado sem transferir nenhum recurso.' };
}
function applyProposal24(state, gov, org, proposal, now) {
  const tally = gov24Tally(org, proposal, gov.day);
  proposal.status = tally.approved ? 'approved'
    : tally.quorumOk ? 'rejected' : 'expired';
  const placar = `sim ${tally.yes} × não ${tally.no} × abstenção `
    + `${tally.abstain} (quórum ${tally.quorumPct}%/`
    + `${tally.quorumNeededPct}%, maioria ${tally.approvalPct}%/`
    + `${tally.approvalNeededPct}%)`;
  if (!tally.approved) {
    proposal.result = tally.quorumOk
      ? `Rejeitada em assembleia: ${placar}. Nenhum recurso foi `
        + 'transferido.'
      : `Expirada sem quórum: ${placar}. Nenhum recurso foi `
        + 'transferido.';
    record24(gov, 'votacao', `Proposta encerrada: ${proposal.title}`,
      proposal.result);
    return proposal;
  }
  if (proposal.kind === 'lei') {
    const law = gov24LawDef(proposal.payload.lawId);
    gov.laws.push({ id: nextId24(gov, 'law'), orgId: org.id,
      lawId: law.id, status: 'enacted', enactedDay: gov.day,
      expiresDay: gov.day + law.durationDays,
      explanation: law.explain });
    gov.counters.lawsEnacted += 1;
    gov.prestige += 6;
    proposal.result = `Lei aprovada e vigente por `
      + `${law.durationDays} dias: ${placar}. Consequências: `
      + law.explain;
    record24(gov, 'lei', `Lei aprovada: ${law.name}`,
      `${org.name}. ${law.explain} Revogável por nova assembleia.`);
    worldRecordHistory(state, 'civilizacao',
      `Lei interestelar: ${law.name}`, law.explain, now);
  } else if (proposal.kind === 'revogacao') {
    const law = gov24LawDef(proposal.payload.lawId);
    for (const rec of gov.laws.filter((l) => l.orgId === org.id
      && l.lawId === law.id && l.status === 'enacted')) {
      rec.status = 'revoked';
    }
    gov.counters.lawsRevoked += 1;
    proposal.result = `Lei revogada: ${placar}. Efeitos diários `
      + 'cessam a partir de hoje; histórico preservado.';
    record24(gov, 'lei', `Lei revogada: ${law.name}`,
      `${org.name}: revogação aprovada em assembleia.`);
  } else if (proposal.kind === 'orcamento') {
    org.fund.authorizedBudget = clamp24(org.fund.authorizedBudget
      + proposal.payload.amount, 0,
      gov24OrgTypeDef(org.type).fundCap);
    proposal.result = `Orçamento autorizado: ${placar}. `
      + `Autorização total 🪙 ${Math.round(org.fund.authorizedBudget)
        .toLocaleString('pt-BR')}; NENHUM recurso foi transferido `
      + 'pela votação — gastar exige ação explícita dentro do '
      + 'saldo do fundo.';
    record24(gov, 'votacao', 'Orçamento coletivo autorizado',
      proposal.result);
  } else if (proposal.kind === 'projeto') {
    const def = gov24ProjectDef(proposal.payload.projectKind);
    gov.projects.push({ id: nextId24(gov, 'project'), orgId: org.id,
      kind: proposal.payload.projectKind, name: def.name,
      goalCoins: def.goalCoins, escrow: 0, spent: 0,
      status: 'planning', progressDays: 0, totalDays: def.totalDays,
      benefitDaysLeft: 0, benefitPaid: 0, contributors: {},
      createdDay: gov.day });
    proposal.result = `Projeto coletivo aprovado: ${placar}. `
      + `Meta 🪙 ${def.goalCoins.toLocaleString('pt-BR')} em escrow `
      + 'voluntário; benefícios proporcionais às contribuições.';
    record24(gov, 'projeto', `Projeto aprovado: ${def.name}`,
      proposal.result);
  } else if (proposal.kind === 'eleicao') {
    const candidate = gov24Member(org, proposal.payload.candidateId);
    const previousLeader = gov24Member(org, org.leaderId);
    if (previousLeader && previousLeader.role === 'lider') {
      previousLeader.role = 'representante';
    }
    org.leaderId = candidate.id;
    org.leaderSinceDay = gov.day;
    org.leaderTerms = candidate.id === (previousLeader || {}).id
      ? org.leaderTerms + 1 : 1;
    candidate.role = 'lider';
    gov.counters.elections += 1;
    proposal.result = `Eleição concluída: ${placar}. Nova liderança: `
      + `${candidate.name} (mandato de `
      + `${GOV24_LIMITS.leaderTermDays} dias, máx `
      + `${GOV24_LIMITS.leaderMaxTerms} mandatos).`;
    record24(gov, 'lideranca', `Nova liderança: ${org.name}`,
      proposal.result);
  } else if (proposal.kind === 'regulamento') {
    org[proposal.payload.ruleKey] = proposal.payload.ruleValue;
    proposal.result = `Regulamento reformado: ${placar}. `
      + `${proposal.payload.ruleKey} agora é `
      + `${proposal.payload.ruleValue} (limites constitucionais `
      + 'respeitados).';
    record24(gov, 'reforma', `Reforma interna: ${org.name}`,
      proposal.result);
  }
  gov24OrgStability(gov, org);
  return proposal;
}
export function closeGov24Proposal(state, proposalId, now) {
  const gov = ensureGov24(state, now);
  const proposal = gov.proposals.find((p) => p.id === proposalId);
  if (!proposal || proposal.status !== 'open') {
    return { ok: false, error: 'Proposta não está aberta.' };
  }
  const org = gov24Org(gov, proposal.orgId);
  const allVoted = org.members.every((m) => proposal.votes[m.id]);
  if (gov.day < proposal.endsDay && !allVoted) {
    return { ok: false, error: 'Prazo de votação ainda aberto '
      + `(encerra no dia ${proposal.endsDay} ou quando todos `
      + 'votarem).' };
  }
  const coinsBefore = state.coins;
  const fundBefore = org.fund.balance;
  applyProposal24(state, gov, org, proposal, now);
  return { ok: true, proposal,
    tally: gov24Tally(org, proposal, gov.day),
    coinsUnchanged: state.coins === coinsBefore
      && org.fund.balance === fundBefore };
}

// ---------- projetos de interesse coletivo ----------
export function createGov24Project(state, orgId, kind, now) {
  const gov = ensureGov24(state, now);
  const org = gov24Org(gov, orgId);
  if (!org || !gov24Member(org, 'voce')) {
    return { ok: false, error: 'Você não é membro.' };
  }
  const def = gov24ProjectDef(kind);
  if (!def) return { ok: false, error: 'Projeto desconhecido.' };
  if (!gov24OrgTypeDef(org.type).projectKinds.includes(kind)) {
    return { ok: false, error: 'Fora do escopo desta organização.' };
  }
  const active = gov.projects.filter((p) => p.orgId === orgId
    && ['planning', 'active'].includes(p.status)).length;
  if (active >= GOV24_LIMITS.projectsActivePerOrg) {
    return { ok: false, error: 'Teto de projetos ativos da '
      + 'organização.' };
  }
  const project = { id: nextId24(gov, 'project'), orgId, kind,
    name: def.name, goalCoins: def.goalCoins, escrow: 0, spent: 0,
    status: 'planning', progressDays: 0, totalDays: def.totalDays,
    benefitDaysLeft: 0, benefitPaid: 0, contributors: {},
    createdDay: gov.day };
  gov.projects.push(project);
  record24(gov, 'projeto', `Projeto coletivo: ${def.name}`,
    `${org.name}: meta 🪙 ${def.goalCoins.toLocaleString('pt-BR')} `
    + 'em escrow voluntário; benefícios proporcionais, teto de '
    + '125% da meta em receita de serviços.');
  return { ok: true, project };
}
export function contributeGov24Project(state, projectId, coins, now) {
  const gov = ensureGov24(state, now);
  const project = gov.projects.find((p) => p.id === projectId);
  if (!project || project.status !== 'planning') {
    return { ok: false, error: 'Projeto não está captando escrow.' };
  }
  const org = gov24Org(gov, project.orgId);
  if (!org || !gov24Member(org, 'voce')) {
    return { ok: false, error: 'Só membros contribuem.' };
  }
  const amount = clamp24(Math.floor(num24(coins)), 1,
    GOV24_LIMITS.contributionDayCap);
  if (state.coins < amount) {
    return { ok: false, error: 'Moedas insuficientes.' };
  }
  state.coins -= amount;
  project.escrow += amount;
  project.contributors.voce = (project.contributors.voce || 0)
    + amount;
  gov24Member(org, 'voce').contributed += amount;
  gov.finance.contributed += amount;
  gov.counters.contributions += 1;
  logAction24(gov, 'contribuicao', amount);
  addLedger(state, 'governanca24', `Projeto: ${project.name}`,
    -amount, 0, now);
  if (project.escrow >= project.goalCoins) {
    project.status = 'active';
    record24(gov, 'projeto', `Meta alcançada: ${project.name}`,
      'Escrow completo; execução em etapas com benefícios '
      + 'proporcionais ao concluir.');
  }
  return { ok: true, project, amount,
    shares: gov24ProjectShares(project) };
}
export function fundGov24ProjectFromFund(state, projectId, coins, now) {
  const gov = ensureGov24(state, now);
  const project = gov.projects.find((p) => p.id === projectId);
  if (!project || project.status !== 'planning') {
    return { ok: false, error: 'Projeto não está captando escrow.' };
  }
  const org = gov24Org(gov, project.orgId);
  const member = org && gov24Member(org, 'voce');
  if (!member) return { ok: false, error: 'Você não é membro.' };
  const amount = clamp24(Math.floor(num24(coins)), 1, 1e12);
  const cap = Math.floor(org.fund.balance
    * GOV24_LIMITS.fundSpendCapPct / 100);
  if (amount > cap) {
    return { ok: false, error: `Teto de gasto por operação `
      + `(${GOV24_LIMITS.fundSpendCapPct}% do fundo).` };
  }
  if (amount > org.fund.authorizedBudget) {
    return { ok: false, error: 'Sem orçamento autorizado: a '
      + 'assembleia precisa autorizar antes (votação não transfere '
      + 'sozinha).' };
  }
  org.fund.authorizedBudget -= amount;
  ledger24(gov, org, 'projeto', member, -amount,
    `Financiamento autorizado ao projeto ${project.name}.`);
  project.escrow += amount;
  project.contributors[`fundo:${org.id}`] = (project
    .contributors[`fundo:${org.id}`] || 0) + amount;
  if (project.escrow >= project.goalCoins) project.status = 'active';
  record24(gov, 'projeto', `Fundo financia: ${project.name}`,
    `🪙 ${amount.toLocaleString('pt-BR')} do fundo coletivo dentro `
    + 'do orçamento autorizado; ledger atualizado.');
  return { ok: true, project, amount };
}
export function gov24ProjectShares(project) {
  const total = Object.values(project.contributors || {})
    .reduce((s, v) => s + num24(v), 0);
  return Object.entries(project.contributors || {})
    .map(([id, coins]) => ({ id, coins: Math.round(coins),
      sharePct: total > 0 ? round24(coins / total * 100) : 0 }))
    .sort((a, b) => b.coins - a.coins);
}
export function cancelGov24Project(state, projectId, now) {
  const gov = ensureGov24(state, now);
  const project = gov.projects.find((p) => p.id === projectId);
  if (!project || !['planning', 'active'].includes(project.status)) {
    return { ok: false, error: 'Projeto não pode ser cancelado.' };
  }
  const org = gov24Org(gov, project.orgId);
  if (!org || org.leaderId !== 'voce') {
    return { ok: false, error: 'Só a liderança cancela (regra '
      + 'declarada); membros podem propor em assembleia.' };
  }
  const unspent = Math.max(0, project.escrow - project.spent);
  let refundPlayer = 0;
  for (const [id, coins] of Object.entries(project.contributors)) {
    const share = project.escrow > 0 ? coins / project.escrow : 0;
    const refund = Math.floor(unspent * share * 0.9);
    if (id === 'voce') {
      refundPlayer = refund;
      state.coins += refund;
    } else if (id.startsWith('fundo:')) {
      ledger24(gov, org, 'reembolso', null, refund,
        'Reembolso de 90% do escrow não gasto ao fundo coletivo.');
    } else {
      const civ = ensureCivilizations(state, now).civs[id];
      if (civ) civ.treasury += refund;
    }
    gov.finance.refunds += refund;
  }
  gov.finance.adminSink += Math.floor(unspent * 0.1);
  project.status = 'cancelled';
  record24(gov, 'projeto', `Projeto cancelado: ${project.name}`,
    'Reembolso de 90% do escrow não gasto proporcional às '
    + 'contribuições (10% administrativo declarado).');
  return { ok: true, project, refundPlayer };
}

// ---------- diplomacia avançada ----------
export function proposeGov24Treaty(state, civId, kind, opts = {}, now) {
  const gov = ensureGov24(state, now);
  const def = GOV24_TREATY_KINDS[kind];
  const base = NPC_CIVILIZATIONS.find((c) => c.id === civId);
  if (!def || !base) {
    return { ok: false, error: 'Tratado ou civilização inválidos.' };
  }
  if (gov.treaties.some((t) => t.civId === civId && t.kind === kind
    && ['proposed', 'counter', 'active'].includes(t.status))) {
    return { ok: false, error: 'Já existe tratado deste tipo com '
      + 'esta civilização.' };
  }
  const terms = { durationDays: clamp24(Math.floor(num24(
    opts.durationDays, def.durationDays)), 90, 1800),
    dailyCost: def.dailyCost, dailyBenefit: def.dailyBenefit,
    scienceDay: def.scienceDay };
  const treaty = { id: nextId24(gov, 'treaty'), civId, kind,
    status: 'proposed', terms, counterTerms: null, startedDay: -1,
    endsDay: 0, note: '' };
  const civ = ensureCivilizations(state, now).civs[civId] || {};
  const rel = relation24(state, civId, now);
  const score = 0.5 + rel / 220
    + (num24(civ.reputation, 50) - 50) / 350
    + (hash24(`treaty:${civId}:${kind}:${gov.day}`) - 0.5) * 0.25;
  if (score >= 0.55) {
    treaty.status = 'active';
    treaty.startedDay = gov.day;
    treaty.endsDay = gov.day + terms.durationDays;
    treaty.note = `${base.name} (simulada) aceitou os termos.`;
    gov.counters.treaties += 1;
    gov.prestige += 8;
    addRelation24(state, civId, 6, now);
    record24(gov, 'tratado', `Tratado assinado: ${def.name}`,
      `Com ${base.name} (simulada) por ${terms.durationDays} dias: `
      + `custo 🪙 ${terms.dailyCost}/dia, benefício `
      + `🪙 ${terms.dailyBenefit}/dia`
      + `${terms.scienceDay ? `, +${terms.scienceDay} ciência/dia` : ''}.`);
  } else if (score >= 0.4) {
    treaty.status = 'counter';
    treaty.counterTerms = { durationDays: Math.round(
      terms.durationDays * 0.75),
      dailyCost: Math.round(terms.dailyCost * 1.25),
      dailyBenefit: Math.round(terms.dailyBenefit * 0.9),
      scienceDay: terms.scienceDay };
    treaty.note = `${base.name} (simulada) fez contraproposta: `
      + 'prazo menor e custo maior; aceite ou recuse sem punição.';
    record24(gov, 'tratado', `Contraproposta: ${def.name}`,
      treaty.note);
  } else {
    treaty.status = 'rejected';
    treaty.note = `${base.name} (simulada) recusou por ora `
      + '(relação/interesses); sem punição, tente após melhorar a '
      + 'relação.';
    record24(gov, 'tratado', `Tratado recusado: ${def.name}`,
      treaty.note);
  }
  gov.treaties.push(treaty);
  return { ok: true, treaty, score: round24(score) };
}
export function respondGov24Treaty(state, treatyId, accept, now) {
  const gov = ensureGov24(state, now);
  const treaty = gov.treaties.find((t) => t.id === treatyId);
  if (!treaty || treaty.status !== 'counter') {
    return { ok: false, error: 'Sem contraproposta aguardando.' };
  }
  if (!accept) {
    treaty.status = 'rejected';
    treaty.note = 'Contraproposta recusada por você; sem punição.';
    return { ok: true, treaty };
  }
  treaty.terms = { ...treaty.counterTerms };
  treaty.counterTerms = null;
  treaty.status = 'active';
  treaty.startedDay = gov.day;
  treaty.endsDay = gov.day + treaty.terms.durationDays;
  gov.counters.treaties += 1;
  gov.prestige += 8;
  addRelation24(state, treaty.civId, 5, now);
  record24(gov, 'tratado',
    `Tratado assinado: ${GOV24_TREATY_KINDS[treaty.kind].name}`,
    'Contraproposta aceita; termos finais registrados e '
    + 'consequências diárias declaradas.');
  return { ok: true, treaty };
}
export function endGov24Treaty(state, treatyId, now) {
  const gov = ensureGov24(state, now);
  const treaty = gov.treaties.find((t) => t.id === treatyId);
  if (!treaty || treaty.status !== 'active') {
    return { ok: false, error: 'Tratado não está ativo.' };
  }
  treaty.status = 'ended';
  addRelation24(state, treaty.civId, -3, now);
  record24(gov, 'tratado', 'Tratado encerrado',
    'Encerramento diplomático registrado; benefícios/custos cessam, '
    + 'sem destruição nem multa oculta.');
  return { ok: true, treaty };
}
export function gov24SanctionCapUsed(gov, toId) {
  return gov.sanctions.filter((s) => s.toId === toId
    && s.status === 'active').reduce((sum, s) => sum + s.pct, 0);
}
export function applyGov24Sanction(state, civId, intensity, opts = {},
  now) {
  const gov = ensureGov24(state, now);
  const base = NPC_CIVILIZATIONS.find((c) => c.id === civId);
  if (!base) return { ok: false, error: 'Civilização inválida.' };
  const level = clamp24(Math.floor(num24(intensity, 1)), 1,
    GOV24_LIMITS.sanctionIntensityMax);
  const pct = level * 4;
  const used = gov24SanctionCapUsed(gov, civId);
  if (used + pct > GOV24_LIMITS.sanctionCapPct) {
    return { ok: false, error: `Teto coordenado de sanção: `
      + `${used}% já aplicados de ${GOV24_LIMITS.sanctionCapPct}% `
      + 'máximos contra o mesmo alvo.' };
  }
  if (gov.sanctions.some((s) => s.fromId === 'voce'
    && s.toId === civId && s.status === 'active'
    && gov.day - s.startedDay < 30)) {
    return { ok: false, error: 'Cooldown de sanção contra o mesmo '
      + 'alvo (30 dias).' };
  }
  const sanction = { id: nextId24(gov, 'sanction'), fromId: 'voce',
    toId: civId, intensity: level, pct, status: 'active',
    startedDay: gov.day, endsDay: gov.day + 90,
    reason: String(opts.reason || 'Pressão diplomática abstrata')
      .slice(0, 200), totalCost: 0 };
  gov.sanctions.push(sanction);
  gov.counters.sanctions += 1;
  logAction24(gov, 'sancao');
  addRelation24(state, civId, -4 * level, now);
  record24(gov, 'sancao',
    `Sanção abstrata contra ${base.name} (simulada)`,
    `Intensidade ${level}: sobretaxa abstrata de ${pct}% por 90 `
    + `dias (teto coordenado ${GOV24_LIMITS.sanctionCapPct}%), `
    + 'reversível a qualquer momento; sem combate nem destruição. '
    + `Motivo: ${sanction.reason}`);
  return { ok: true, sanction, capUsedPct: used + pct,
    note: 'Sanção limitada e reversível; mediação pode encerrá-la.' };
}
export function liftGov24Sanction(state, sanctionId, now) {
  const gov = ensureGov24(state, now);
  const sanction = gov.sanctions.find((s) => s.id === sanctionId);
  if (!sanction || sanction.status !== 'active') {
    return { ok: false, error: 'Sanção não está ativa.' };
  }
  sanction.status = 'lifted';
  if (sanction.toId !== 'voce') {
    addRelation24(state, sanction.toId, 3, now);
  }
  record24(gov, 'sancao', 'Sanção levantada',
    'Efeito abstrato revertido imediatamente; histórico preservado.');
  return { ok: true, sanction };
}
export function openGov24Dispute(state, civId, topic, now) {
  const gov = ensureGov24(state, now);
  const base = NPC_CIVILIZATIONS.find((c) => c.id === civId);
  if (!base) return { ok: false, error: 'Civilização inválida.' };
  if (gov.disputes.some((d) => d.civId === civId
    && d.status !== 'resolved')) {
    return { ok: false, error: 'Já há disputa aberta com esta '
      + 'civilização.' };
  }
  const dispute = { id: nextId24(gov, 'dispute'), civId,
    topic: String(topic || 'rota comercial').slice(0, 60),
    status: 'open', offerPct: 50, counterPct: 0, resolution: '',
    createdDay: gov.day };
  gov.disputes.push(dispute);
  record24(gov, 'disputa', `Disputa diplomática: ${dispute.topic}`,
    `Com ${base.name} (simulada). Resolução sempre diplomática: `
    + 'negociação, mediação, arbitragem ou administração '
    + 'compartilhada — nunca destruição.');
  return { ok: true, dispute };
}
export function resolveGov24Dispute(state, disputeId, mode,
  offerPct, now) {
  const gov = ensureGov24(state, now);
  const dispute = gov.disputes.find((d) => d.id === disputeId);
  if (!dispute || dispute.status === 'resolved') {
    return { ok: false, error: 'Disputa não está aberta.' };
  }
  const base = NPC_CIVILIZATIONS.find((c) => c.id === dispute.civId);
  const rel = relation24(state, dispute.civId, now);
  if (mode === 'negociar') {
    const offer = clamp24(num24(offerPct, 50), 10, 90);
    dispute.offerPct = offer;
    const acceptScore = 0.35 + rel / 250 + (50 - offer) / 120
      + (hash24(`dispute:${dispute.id}:${offer}`) - 0.5) * 0.2;
    if (acceptScore < 0.5) {
      dispute.status = 'counter';
      dispute.counterPct = clamp24(Math.round(offer
        + (acceptScore - 0.5) * 40), 10, 90);
      dispute.resolution = `${base.name} (simulada) contrapropôs `
        + `${dispute.counterPct}% para você; negocie de novo, peça `
        + 'mediação ou arbitragem.';
      return { ok: true, dispute, resolved: false };
    }
    dispute.resolution = `Negociação aceita: ${offer}% do objeto `
      + 'em disputa para você, restante para a outra parte.';
  } else if (mode === 'mediacao') {
    const mediator = NPC_CIVILIZATIONS
      .find((c) => c.id !== dispute.civId);
    const split = clamp24(Math.round(50 + rel / 8), 35, 65);
    dispute.resolution = `Mediação de ${mediator.name} (simulada): `
      + `divisão ${split}%/${100 - split}% com registro comum.`;
    gov.prestige += 5;
  } else if (mode === 'arbitragem') {
    const cls = civilizationClassification(state, now);
    const civ = ensureCivilizations(state, now).civs[dispute.civId]
      || {};
    const split = clamp24(Math.round(50 + (cls.score
      - num24(civ.technology, 50)) / 4), 30, 70);
    dispute.resolution = `Arbitragem determinística por influência `
      + `e participação: ${split}%/${100 - split}%.`;
  } else if (mode === 'compartilhada') {
    dispute.resolution = 'Administração compartilhada 50%/50% com '
      + 'auditoria comum e revisão em 360 dias.';
    gov.prestige += 4;
  } else {
    return { ok: false, error: 'Modo de resolução inválido.' };
  }
  dispute.status = 'resolved';
  gov.counters.disputesResolved += 1;
  addRelation24(state, dispute.civId, 4, now);
  record24(gov, 'disputa', `Disputa resolvida: ${dispute.topic}`,
    dispute.resolution);
  return { ok: true, dispute, resolved: true };
}

// ---------- tick diário agregado ----------
function npcMonthly24(state, gov, now, lines) {
  if (gov.day % 30 !== 0) return;
  const c15 = ensureCivilizations(state, now);
  for (const org of gov.orgs) {
    const def = gov24OrgTypeDef(org.type);
    // Cotas simuladas mensais saem do tesouro (conservação).
    for (const member of org.members) {
      if (member.kind !== 'simulada') continue;
      const civ = c15.civs[member.id];
      if (!civ) continue;
      const due = Math.min(def.duesDay * 30,
        Math.max(0, Math.floor(civ.treasury * 0.03)));
      if (due <= 0) continue;
      civ.treasury -= due;
      member.contributed += due;
      ledger24(gov, org, 'cota', member, due,
        'Cota mensal do tesouro simulado (mesmas regras).');
    }
    // Contribuições simuladas a projetos em captação (teto/share).
    for (const project of gov.projects.filter((p) => p.orgId === org.id
      && p.status === 'planning')) {
      for (const member of org.members) {
        if (member.kind !== 'simulada') continue;
        const civ = c15.civs[member.id];
        if (!civ || project.escrow >= project.goalCoins) continue;
        const roll = hash24(`projcontrib:${project.id}:${member.id}:`
          + `${Math.floor(gov.day / 30)}`);
        if (roll > 0.45) continue;
        const amount = Math.min(
          Math.round(project.goalCoins * 0.06),
          Math.max(0, Math.floor(civ.treasury * 0.05)),
          project.goalCoins - project.escrow);
        if (amount <= 0) continue;
        civ.treasury -= amount;
        project.escrow += amount;
        project.contributors[member.id] = (project
          .contributors[member.id] || 0) + amount;
        member.contributed += amount;
      }
      if (project.escrow >= project.goalCoins) {
        project.status = 'active';
        record24(gov, 'projeto',
          `Meta alcançada: ${project.name}`,
          'Escrow completo com contribuições simuladas rotuladas '
          + 'sob os mesmos tetos.');
        lines.push(`🏗️ Projeto coletivo financiado: ${project.name}.`);
      }
    }
    // Propostas simuladas ocasionais (mesmo quórum/peso).
    const openCount = gov.proposals.filter((p) => p.orgId === org.id
      && p.status === 'open').length;
    const roll = hash24(`npcproposal:${org.id}:`
      + `${Math.floor(gov.day / 30)}`);
    if (openCount < 2 && roll < 0.22 && org.members.length >= 3) {
      const proposer = org.members.find((m) => m.kind === 'simulada');
      const lawCandidates = GOV24_LAWS.filter((law) => def.lawAreas
        .includes(law.area) && !gov.laws.some((l) => l.orgId === org.id
          && l.lawId === law.id && l.status === 'enacted'));
      if (proposer && lawCandidates.length) {
        const law = lawCandidates[Math.floor(roll * 100)
          % lawCandidates.length];
        gov.proposals.push({ id: nextId24(gov, 'proposal'),
          orgId: org.id, kind: 'lei',
          title: `Proposta de lei: ${law.name}`,
          payload: { lawId: law.id }, proposerId: proposer.id,
          createdDay: gov.day, endsDay: gov.day + org.voteDays,
          status: 'open', votes: {}, result: '' });
        record24(gov, 'votacao', `Proposta simulada: ${law.name}`,
          `${org.name}: pauta de ${proposer.name}; mesmo quórum, `
          + 'peso e prazo para todos.');
        lines.push(`🏛️ Nova pauta em ${org.name}: ${law.name}.`);
      }
    }
    // Eleição por fim de mandato.
    if (gov.day - org.leaderSinceDay >= GOV24_LIMITS.leaderTermDays
      && org.members.length >= 2
      && !gov.proposals.some((p) => p.orgId === org.id
        && p.kind === 'eleicao' && p.status === 'open')) {
      const candidate = org.members.find((m) => m.id !== org.leaderId)
        || org.members[0];
      gov.proposals.push({ id: nextId24(gov, 'proposal'),
        orgId: org.id, kind: 'eleicao',
        title: `Eleição de liderança: ${candidate.name}`,
        payload: { candidateId: candidate.id },
        proposerId: candidate.id, createdDay: gov.day,
        endsDay: gov.day + org.voteDays, status: 'open', votes: {},
        result: '' });
      record24(gov, 'lideranca', `Eleição convocada: ${org.name}`,
        'Fim de mandato; anti-concentração com limite de mandatos.');
    }
    gov24OrgStability(gov, org);
  }
  // Adesões simuladas a organizações fundadas pelo jogador.
  for (const org of gov.orgs.filter((o) => o.foundedBy === 'voce')) {
    if (org.members.length >= 6) continue;
    const candidate = NPC_CIVILIZATIONS.find((base) => !gov24Member(
      org, base.id) && hash24(`join:${org.id}:${base.id}:`
        + `${Math.floor(gov.day / 30)}`) < 0.18);
    if (!candidate) continue;
    const civ = c15.civs[candidate.id];
    const paid = civ ? Math.min(250000,
      Math.max(0, Math.floor(civ.treasury * 0.02))) : 0;
    if (civ) civ.treasury -= paid;
    const member = { id: candidate.id,
      name: `${candidate.name} (simulada)`, kind: 'simulada',
      role: 'representante',
      representative: REP_NAMES24[Math.floor(
        hash24(`rep:${org.id}:${candidate.id}`) * REP_NAMES24.length)],
      joinedDay: gov.day, contributed: paid, prestige: 10 };
    org.members.push(member);
    ledger24(gov, org, 'adesao', member, paid,
      'Contribuição de adesão do tesouro simulado.');
    record24(gov, 'fundacao', `Adesão simulada: ${org.name}`,
      `${candidate.name} (simulada) aderiu sob as mesmas regras.`);
  }
}
function stepGovDay24(state, gov, now, lines) {
  gov.day += 1;
  const myOrgIds = new Set(gov.orgs
    .filter((o) => gov24Member(o, 'voce')).map((o) => o.id));
  // Leis vigentes: consequências diárias limitadas e declaradas.
  for (const rec of gov.laws.filter((l) => l.status === 'enacted')) {
    const law = gov24LawDef(rec.lawId);
    if (gov.day > rec.expiresDay) {
      rec.status = 'expired';
      record24(gov, 'lei', `Lei expirou: ${law.name}`,
        'Vigência encerrada; renovação exige nova assembleia.');
      continue;
    }
    if (!myOrgIds.has(rec.orgId)) continue;
    const net = law.benefitDay - law.costDay;
    state.coins = Math.max(0, state.coins + net);
    gov.finance.benefits += law.benefitDay;
    gov.finance.costs += law.costDay;
    if (law.scienceDay) grantScience24(state, law.scienceDay, now);
  }
  // Cotas do jogador só com consentimento e dentro do teto.
  if (gov.consent.autoDues && gov.consent.duesCapDay > 0) {
    let remaining = gov.consent.duesCapDay;
    for (const org of gov.orgs.filter((o) => myOrgIds.has(o.id))) {
      if (remaining <= 0) break;
      const due = Math.min(org.duesDay, remaining,
        Math.max(0, Math.floor(state.coins)));
      if (due <= 0) continue;
      state.coins -= due;
      remaining -= due;
      gov24Member(org, 'voce').contributed += due;
      ledger24(gov, org, 'cota', gov24Member(org, 'voce'), due,
        'Cota consentida dentro do teto autorizado por você.');
      gov.finance.duesPaid += due;
    }
  }
  // Tratados ativos: custo/benefício/ciência declarados.
  for (const treaty of gov.treaties.filter((t) => t.status
    === 'active')) {
    if (gov.day > treaty.endsDay) {
      treaty.status = 'ended';
      record24(gov, 'tratado', 'Tratado expirou',
        `${GOV24_TREATY_KINDS[treaty.kind].name} chegou ao fim do `
        + 'prazo; renovação é nova negociação.');
      continue;
    }
    const net = treaty.terms.dailyBenefit - treaty.terms.dailyCost;
    state.coins = Math.max(0, state.coins + net);
    gov.finance.benefits += treaty.terms.dailyBenefit;
    gov.finance.costs += treaty.terms.dailyCost;
    if (treaty.terms.scienceDay) {
      grantScience24(state, treaty.terms.scienceDay, now);
    }
  }
  // Sanções: custo administrativo abstrato, teto e expiração.
  for (const sanction of gov.sanctions.filter((s) => s.status
    === 'active')) {
    if (gov.day > sanction.endsDay) {
      sanction.status = 'expired';
      record24(gov, 'sancao', 'Sanção expirou',
        'Efeito abstrato encerrado automaticamente (reversível).');
      continue;
    }
    const daily = sanction.intensity * 1500;
    sanction.totalCost += daily;
    if (sanction.fromId === 'voce') {
      state.coins = Math.max(0, state.coins - daily);
      gov.finance.sanctionCosts += daily;
    } else if (sanction.toId === 'voce') {
      const capped = Math.min(daily * 2,
        Math.max(0, Math.floor(state.coins * 0.001)));
      state.coins = Math.max(0, state.coins - capped);
      gov.finance.sanctionCosts += capped;
    }
  }
  // Projetos: execução e benefícios proporcionais com teto.
  for (const project of gov.projects) {
    const def = gov24ProjectDef(project.kind);
    if (project.status === 'active') {
      project.progressDays = round24(project.progressDays + 1);
      project.spent = round24(Math.min(project.escrow,
        project.goalCoins * project.progressDays / project.totalDays));
      if (project.progressDays >= project.totalDays) {
        project.status = 'completed';
        project.benefitDaysLeft = def.benefitDays;
        gov.counters.projectsDone += 1;
        const shares = gov24ProjectShares(project);
        const myShare = shares.find((s) => s.id === 'voce');
        const prestigeGain = Math.round(def.prestige
          * (myShare ? myShare.sharePct / 100 : 0));
        gov.prestige += prestigeGain;
        if (myShare) {
          grantScience24(state,
            def.science * myShare.sharePct / 100, now);
        }
        record24(gov, 'projeto', `Projeto concluído: ${def.name}`,
          `Benefícios de receita de serviços por `
          + `${def.benefitDays} dias, divididos nas shares `
          + `(teto de 125% da meta); prestígio +${prestigeGain} `
          + 'para você.');
        lines.push(`🏗️ Projeto coletivo concluído: ${def.name}.`);
      }
    } else if (project.status === 'completed'
      && project.benefitDaysLeft > 0) {
      const totalBenefitCap = project.goalCoins
        * GOV24_LIMITS.projectBenefitCapMult;
      const dailyTotal = Math.min(
        totalBenefitCap / def.benefitDays,
        totalBenefitCap - project.benefitPaid);
      if (dailyTotal > 0) {
        project.benefitPaid = round24(project.benefitPaid
          + dailyTotal);
        const shares = gov24ProjectShares(project);
        const org = gov24Org(gov, project.orgId);
        for (const share of shares) {
          const amount = Math.round(dailyTotal * share.sharePct / 100);
          if (share.id === 'voce') {
            state.coins += amount;
            gov.finance.benefits += amount;
          } else if (share.id.startsWith('fundo:') && org) {
            ledger24(gov, org, 'retorno', null, amount,
              `Retorno proporcional do projeto ${project.name}.`);
          } else {
            const civ = ensureCivilizations(state, now).civs[share.id];
            if (civ) civ.treasury += amount;
            gov.finance.payouts += amount;
          }
        }
      }
      project.benefitDaysLeft -= 1;
    }
  }
  // Investimentos do fundo vencendo (retorno com teto, ledger).
  for (const org of gov.orgs) {
    if (!Array.isArray(org.investments)) org.investments = [];
    for (const inv of [...org.investments]) {
      if (gov.day < inv.maturesDay) continue;
      org.investments = org.investments.filter((i) => i !== inv);
      ledger24(gov, org, 'retorno', null, inv.returnCoins,
        'Retorno de investimento coletivo (receita de serviços, '
        + '108% com teto declarado).');
      record24(gov, 'contribuicao',
        `Investimento retornou: ${org.name}`,
        `🪙 ${inv.returnCoins.toLocaleString('pt-BR')} de volta ao `
        + 'fundo coletivo, registrado no ledger.');
    }
  }
  // Votos simulados ao longo do prazo e encerramento de assembleias.
  for (const proposal of gov.proposals.filter((p) => p.status
    === 'open')) {
    const org = gov24Org(gov, proposal.orgId);
    if (!org) continue;
    for (const member of org.members) {
      if (member.kind !== 'simulada' || proposal.votes[member.id]) {
        continue;
      }
      const voteDay = proposal.createdDay + Math.floor(
        hash24(`voteday:${proposal.id}:${member.id}`)
          * Math.max(1, org.voteDays));
      if (gov.day >= voteDay) {
        proposal.votes[member.id] = {
          vote: proposal.proposerId === member.id ? 'sim'
            : npcVoteDecision24(state, gov, org, proposal, member,
              now),
          day: gov.day };
      }
    }
    const allVoted = org.members.every((m) => proposal.votes[m.id]);
    if (gov.day >= proposal.endsDay || allVoted) {
      applyProposal24(state, gov, org, proposal, now);
      lines.push(`🏛️ Assembleia encerrada: ${proposal.title} `
        + `(${proposal.status}).`);
    }
  }
  // Revisão de apelações após 7 dias (sem punição automática).
  for (const flag of gov.flags.filter((f) => f.status === 'appealed')) {
    if (gov.day - flag.day < 7) continue;
    const repeated = gov.flags.filter((f) => f.kind === flag.kind
      && f.id !== flag.id).length >= 2;
    flag.status = repeated ? 'upheld' : 'dismissed';
    record24(gov, 'seguranca', 'Apelação revisada',
      repeated ? 'Aviso mantido no histórico (sem punição '
        + 'automática nem perda de recursos).'
        : 'Sinalização arquivada após revisão; nada foi punido.');
  }
  npcMonthly24(state, gov, now, lines);
  if (gov.day % 30 === 0) {
    const global = gov24GlobalStability(state, now);
    gov.series.push({ day: gov.day, stability: global.score,
      fundTotal: global.fundTotal, laws: global.lawsActive });
    if (gov.series.length > GOV24_LIMITS.series) {
      gov.series = gov.series.slice(-GOV24_LIMITS.series);
    }
  }
}
export function gov24StepDays(state, days, now) {
  const gov = ensureGov24(state, now);
  const total = clamp24(Math.floor(num24(days)), 0, 36500);
  const lines = [];
  for (let i = 0; i < total; i++) stepGovDay24(state, gov, now, lines);
  return [...new Set(lines)].slice(0, 12);
}
export function gov24EmpireTick(state, dtMin, now) {
  if (dtMin <= 0) return [];
  const gov = ensureGov24(state, now);
  gov.hourCarry += dtMin / 60;
  const days = Math.floor(gov.hourCarry / 24);
  if (days <= 0) return [];
  gov.hourCarry -= days * 24;
  const lines = gov24StepDays(state, Math.min(days, 31), now);
  gov.lastAt = now || gov.lastAt;
  return lines;
}
export function gov24Offline(state, offlineResult, now) {
  const gov = ensureGov24(state, now);
  const effectiveMs = offlineResult
    ? num24(offlineResult.effectiveMs) : 0;
  gov.hourCarry += Math.min(8, effectiveMs / 3600000);
  const days = Math.min(1, Math.floor(gov.hourCarry / 24));
  let lines = [];
  if (days > 0) {
    gov.hourCarry -= days * 24;
    lines = gov24StepDays(state, days, now);
  }
  if (effectiveMs > 60000 && gov24MyOrgs(state, now).length) {
    lines.push('Assembleias/leis/fundos avançaram dentro do teto '
      + 'offline de 8h (agregado, sem transferência automática).');
  }
  return lines.map((l) => `🏛️ ${l}`);
}
export function gov24Metric(state, metric, now) {
  const gov = ensureGov24(state, now || state.lastTick || 0);
  switch (metric) {
    case 'gov24Orgs': return gov.counters.orgsJoined
      + gov.counters.orgsFounded;
    case 'gov24Laws': return gov.counters.lawsEnacted;
    case 'gov24Projects': return gov.counters.projectsDone;
    case 'gov24Treaties': return gov.counters.treaties;
    case 'gov24Prestige': return gov.prestige;
    case 'gov24Votes': return gov.counters.votesCast;
    case 'gov24Stability': return Math.round(
      gov24GlobalStability(state, now).score);
    default: return 0;
  }
}
export function gov24Effects(state, now) {
  const gov = ensureGov24(state, now);
  const myOrgIds = new Set(gov.orgs
    .filter((o) => gov24Member(o, 'voce')).map((o) => o.id));
  let benefitDay = 0; let costDay = 0; let scienceDay = 0;
  let stability = 0;
  for (const rec of gov.laws.filter((l) => l.status === 'enacted'
    && myOrgIds.has(l.orgId))) {
    const law = gov24LawDef(rec.lawId);
    benefitDay += law.benefitDay;
    costDay += law.costDay;
    scienceDay += law.scienceDay;
    stability += law.stability;
  }
  for (const treaty of gov.treaties.filter((t) => t.status
    === 'active')) {
    benefitDay += treaty.terms.dailyBenefit;
    costDay += treaty.terms.dailyCost;
    scienceDay += treaty.terms.scienceDay;
  }
  return { benefitDay, costDay, netDay: benefitDay - costDay,
    scienceDay, stabilityBonus: Math.min(15, stability),
    lawsActive: gov.laws.filter((l) => l.status === 'enacted'
      && myOrgIds.has(l.orgId)).length,
    note: 'Efeitos diários limitados de leis vigentes e tratados '
      + 'ativos, explicados antes/depois; revogar/encerrar cessa.' };
}
export function npcGov24(state, now) {
  const gov = ensureGov24(state, now);
  const c15 = ensureCivilizations(state, now);
  return NPC_CIVILIZATIONS.map((base) => {
    const civ = c15.civs[base.id] || {};
    const orgs = gov.orgs.filter((o) => gov24Member(o, base.id));
    return { id: base.id, name: base.name, simulated: true,
      technology: Math.round(num24(civ.technology, 40)),
      organizations: orgs.length,
      leaderships: orgs.filter((o) => o.leaderId === base.id).length,
      contributed: Math.round(orgs.reduce((s, o) => s
        + (gov24Member(o, base.id) || {}).contributed, 0)),
      prestige: orgs.reduce((s, o) => s
        + ((gov24Member(o, base.id) || {}).prestige || 0), 0),
      relation: Math.round(relation24(state, base.id, now)),
      note: 'Civilização simulada rotulada: mesmas organizações, '
        + 'quóruns, pesos, tetos e fundos; sem vantagem.' };
  }).sort((a, b) => b.prestige - a.prestige);
}
export function gov24Report(state, now) {
  const gov = ensureGov24(state, now);
  const global = gov24GlobalStability(state, now);
  return { day: gov.day, organizations: gov.orgs.length,
    myOrganizations: gov24MyOrgs(state, now).length,
    lawsActive: global.lawsActive,
    proposalsOpen: gov.proposals.filter((p) => p.status === 'open')
      .length,
    projectsActive: gov.projects.filter((p) => ['planning', 'active']
      .includes(p.status)).length,
    projectsDone: gov.counters.projectsDone,
    treatiesActive: gov.treaties.filter((t) => t.status === 'active')
      .length,
    sanctionsActive: global.activeSanctions,
    disputesOpen: global.openDisputes,
    stability: global.score, fundTotal: global.fundTotal,
    prestige: gov.prestige, finance: { ...gov.finance },
    counters: { ...gov.counters },
    effects: gov24Effects(state, now),
    note: 'Relatório de governança: fundos reconciliam pelo ledger '
      + 'de cada organização; votação nunca transferiu recursos.' };
}
export function gov24Panel(state, now) {
  const gov = ensureGov24(state, now);
  const stage = postPlanetaryStage(state, now);
  const tips = [];
  if (!gov24MyOrgs(state, now).length) {
    tips.push('🧠 Assistente: adira a uma organização interestelar '
      + 'para votar leis, orçamentos e projetos coletivos '
      + '(contribuição sempre voluntária).');
  }
  const openMine = gov.proposals.filter((p) => p.status === 'open'
    && gov24Member(gov24Org(gov, p.orgId) || { members: [] }, 'voce')
    && !p.votes.voce);
  if (openMine.length) {
    tips.push(`🧠 Assistente: ${openMine.length} assembleia(s) `
      + 'aguardando seu voto (prazo e placar nos cartões).');
  }
  if (gov.flags.some((f) => f.status === 'open')) {
    tips.push('🧠 Assistente: heurística de segurança sinalizou '
      + 'revisão — sem punição automática; você pode apelar.');
  }
  if (!gov.consent.autoDues && gov24MyOrgs(state, now).length) {
    tips.push('🧠 Assistente: cotas automáticas desligadas; nada é '
      + 'debitado sem seu consentimento.');
  }
  return { honestyNote: GOV24_HONESTY, voteRule: GOV24_VOTE_RULE,
    fundRule: GOV24_FUND_RULE, securityRule: GOV24_SECURITY_RULE,
    day: gov.day, prestige: gov.prestige, stage,
    orgTypes: GOV24_ORG_TYPES, lawAreas: GOV24_LAW_AREAS,
    lawsCatalog: GOV24_LAWS, projectKinds: GOV24_PROJECT_KINDS,
    treatyKinds: GOV24_TREATY_KINDS,
    proposalKinds: GOV24_PROPOSAL_KINDS,
    consent: { ...gov.consent },
    organizations: gov.orgs.map((org) => {
      const gate = gov24OrgGate(state, org.id, now);
      const stability = gov24OrgStability(gov, org);
      return { ...org, def: gov24OrgTypeDef(org.type),
        gate: { ok: gate.ok, missing: gate.missing },
        mine: !!gov24Member(org, 'voce'),
        myMember: gov24Member(org, 'voce'),
        weights: gov24CappedWeights(org, gov.day),
        stabilityInfo: stability,
        laws: gov.laws.filter((l) => l.orgId === org.id)
          .map((l) => ({ ...l, def: gov24LawDef(l.lawId) })),
        ledger: [...org.fund.ledger].reverse().slice(0, 20) };
    }),
    proposals: [...gov.proposals].reverse().slice(0, 30)
      .map((p) => { const org = gov24Org(gov, p.orgId);
        return { ...p, orgName: org ? org.name : p.orgId,
          tally: org ? gov24Tally(org, p, gov.day) : null,
          myVote: p.votes.voce ? p.votes.voce.vote : null }; }),
    laws: gov.laws.map((l) => ({ ...l, def: gov24LawDef(l.lawId),
      orgName: (gov24Org(gov, l.orgId) || {}).name || l.orgId })),
    projects: [...gov.projects].reverse().slice(0, 30)
      .map((p) => ({ ...p, def: gov24ProjectDef(p.kind),
        orgName: (gov24Org(gov, p.orgId) || {}).name || p.orgId,
        shares: gov24ProjectShares(p),
        progressPct: Math.round(clamp24(p.escrow
          / Math.max(1, p.goalCoins), 0, 1) * 100) })),
    treaties: [...gov.treaties].reverse().slice(0, 20)
      .map((t) => ({ ...t, def: GOV24_TREATY_KINDS[t.kind],
        civName: (NPC_CIVILIZATIONS.find((c) => c.id === t.civId)
          || {}).name || t.civId })),
    sanctions: [...gov.sanctions].reverse().slice(0, 20),
    disputes: [...gov.disputes].reverse().slice(0, 20)
      .map((d) => ({ ...d,
        civName: (NPC_CIVILIZATIONS.find((c) => c.id === d.civId)
          || {}).name || d.civId })),
    security: gov24SecurityReport(state, now),
    npc: npcGov24(state, now),
    report: gov24Report(state, now),
    effects: gov24Effects(state, now),
    globalStability: gov24GlobalStability(state, now),
    series: [...gov.series].reverse().slice(0, 24),
    history: [...gov.history].reverse().slice(0, 50),
    counters: { ...gov.counters }, finance: { ...gov.finance },
    tips, limits: GOV24_LIMITS };
}
