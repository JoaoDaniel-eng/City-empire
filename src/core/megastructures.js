// City Empire — Fase 22: megaconstruções cósmicas e escala astronômica
// (cliente offline determinístico). Evolui SEM duplicar: megaprojetos/
// energia/recursos/classificação (Fase 14), colônias/habitats (Fases
// 13/14), hubs/rotas (Fase 20) e estágios/sociedade distribuída
// (Fase 21) são a base. Aqui entram estruturas de escala astronômica
// fictícias como projetos econômicos/tecnológicos reais: planejamento,
// orçamento, materiais cósmicos, mão de obra agregada/automação, etapas,
// capacidade, manutenção, energia, benefícios e riscos administrativos
// limitados; construção colaborativa (cidades/colônias/civilizações
// simuladas rotuladas offline; jogadores reais no servidor autoritativo
// /api/megastructures com escrow/idempotência); engenharia estelar
// fictícia integrada à rede energética existente (eficiência/perdas/
// distribuição, sem energia infinita nem colapso punitivo); habitats
// gigantescos administráveis com população própria (sem duplicar a
// população das colônias/habitats anteriores); redes cósmicas com
// distância/capacidade/gargalo/custo; economia por estrutura com
// conservação e rentabilidade; legado/monumentos com registro de
// financiadores/construtores/administradores e prestígio não comprável.
// Agregado por dia simulado; offline no teto de 8h; migração apenas
// aditiva (state.megastructures22, _v22); jogador no controle.
// ~Zero jogadores reais: cooperação entre jogadores é autoritativa no
// servidor; aqui, outras civilizações são simuladas e rotuladas.
import { addLedger } from './sim.js';
import { ensureWorld, worldRecordHistory, NPC_CIVILIZATIONS }
  from './world.js';
import { ensureSpace } from './space.js';
import {
  ensureCosmos, cosmosUnlocked, civilizationClassification,
  energyBalance, cosmosResource,
} from './cosmos.js';
import { postPlanetaryStage, postPlanetaryNodes }
  from './postplanetary.js';
import { ensureCivilizations } from './civilizations.js';

const clamp22 = (v, lo, hi) => Math.max(lo, Math.min(hi,
  Number.isFinite(v) ? v : lo));
const num22 = (v, fallback = 0) => (typeof v === 'number'
  && Number.isFinite(v) ? v : fallback);
const round22 = (v) => Math.round(v * 100) / 100;
function hash22(text) {
  let h = 2166136261; const s = String(text || '');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i); h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967296;
}

export const MEGA22_LIMITS = { projectsActive: 6, built: 24, links: 40,
  participants: 8, history: 140, series: 60, legacy: 40,
  energySaleCapDay: 1200, energyPrice: 25 };
export const MEGA22_HONESTY = 'Megaconstruções de escala astronômica '
  + 'fictícias como projetos econômicos reais do jogo: gating por '
  + 'estágio pós-planetário, classificação, ciência, energia e '
  + 'materiais, com tetos rígidos por estrutura. Engenharia estelar '
  + 'tem eficiência, perdas e teto de venda — sem energia infinita e '
  + 'sem colapso punitivo (falta reduz operações proporcionalmente). '
  + 'Habitats gigantescos têm população própria administrável, sem '
  + 'duplicar colônias/habitats anteriores. Outras civilizações são '
  + 'simuladas e rotuladas sob as mesmas regras/tetos (~zero '
  + 'jogadores reais hoje); cooperação entre jogadores reais é '
  + 'validada no servidor com escrow. Nada destrói progresso.';
export const MEGA22_CANCEL_RULE = 'Regra de suspensão/cancelamento '
  + '(exibida antes): suspender preserva progresso e cobra 10% da '
  + 'manutenção como custo administrativo; retomar é grátis. '
  + 'Cancelar devolve 90% do escrow ainda não gasto (10% '
  + 'administrativo declarado) e os materiais da etapa atual na '
  + 'fração ainda não construída; moedas já gastas em etapas '
  + 'concluídas/em obra não voltam. Participantes recebem a '
  + 'devolução na proporção das contribuições.';

// ---------- catálogo (escala astronômica, fictício e rotulado) ----------
export const MEGA22_CATALOG = [
  { id: 'enxame_coletores', name: '☀️ Enxame de coletores solares',
    kind: 'energia', stageMin: 2, classMin: 3, scienceMin: 12,
    energyProdMin: 300, coins: 8000000,
    materials: { construcao_espacial: 400, energeticos: 200,
      componentes: 150 },
    stages: 6, stageDays: 45, labor: 4000, automation: 0.7, cap: 3,
    capacity: 'Coleta solar em enxame coordenado', distance: 18,
    upkeepDay: 25000, energyProd: 900, energyUse: 40,
    revenueDay: 20000, scienceDay: 4, popCapacity: 0, prestige: 18,
    risk: 'Coordenação do enxame e manutenção distribuída.',
    benefit: 'Energia estelar coletada com perdas de distribuição.' },
  { id: 'rede_estacoes', name: '🛰️ Rede de estações cósmicas',
    kind: 'rede', stageMin: 2, classMin: 3, scienceMin: 12,
    energyProdMin: 300, coins: 10000000,
    materials: { construcao_espacial: 450, componentes: 260 },
    stages: 6, stageDays: 50, labor: 5000, automation: 0.55, cap: 3,
    capacity: 'Estações de apoio, porto e comunicação', distance: 30,
    upkeepDay: 32000, energyProd: 0, energyUse: 120,
    revenueDay: 45000, scienceDay: 8, popCapacity: 0, prestige: 20,
    risk: 'Logística entre estações e gargalos de abastecimento.',
    benefit: 'Receita de serviços/logística e capacidade de rede.' },
  { id: 'plataforma_pesquisa_cosmica',
    name: '🔭 Plataforma de pesquisa cósmica', kind: 'pesquisa',
    stageMin: 3, classMin: 4, scienceMin: 18, energyProdMin: 450,
    coins: 16000000,
    materials: { construcao_espacial: 550, cientificos: 160,
      componentes: 300 },
    stages: 8, stageDays: 55, labor: 6000, automation: 0.6, cap: 2,
    capacity: 'Observação e experimentos de fronteira', distance: 42,
    upkeepDay: 48000, energyProd: 0, energyUse: 180,
    revenueDay: 30000, scienceDay: 60,
    resourceDay: { cientificos: 0.5 }, popCapacity: 0, prestige: 26,
    risk: 'Equipes especializadas e calibração contínua.',
    benefit: 'Ciência diária e materiais científicos (conservação).' },
  { id: 'complexo_industrial_orbital',
    name: '🏭 Complexo industrial orbital gigante', kind: 'industria',
    stageMin: 3, classMin: 4, scienceMin: 18, energyProdMin: 450,
    coins: 20000000,
    materials: { construcao_espacial: 700, materiais_avancados: 450,
      minerais_raros: 220 },
    stages: 8, stageDays: 60, labor: 12000, automation: 0.65, cap: 2,
    capacity: 'Indústria pesada em escala orbital', distance: 24,
    upkeepDay: 65000, energyProd: 0, energyUse: 320,
    revenueDay: 70000, scienceDay: 6,
    resourceDay: { materiais_avancados: 6 },
    inputDay: { minerais_raros: 4 }, popCapacity: 0, prestige: 28,
    risk: 'Insumos, energia e gargalos logísticos.',
    benefit: 'Materiais avançados a partir de minerais (saída menor '
      + 'em valor que a entrada) e receita industrial.' },
  { id: 'habitat_gigantesco', name: '🏝️ Habitat gigantesco',
    kind: 'habitat', stageMin: 3, classMin: 4, scienceMin: 18,
    energyProdMin: 450, coins: 24000000,
    materials: { construcao_espacial: 800, biologicos: 350,
      componentes: 300, energeticos: 200 },
    stages: 10, stageDays: 60, labor: 15000, automation: 0.5, cap: 2,
    capacity: 'Cidade-habitat administrável', distance: 36,
    upkeepDay: 70000, energyProd: 0, energyUse: 380,
    revenueDay: 0, scienceDay: 10, popCapacity: 120000, prestige: 34,
    risk: 'Serviços, alimentos, água e satisfação em escala.',
    benefit: 'População própria com moradia/serviços/economia do '
      + 'habitat (impostos e serviços proporcionais à satisfação).' },
  { id: 'anel_habitacional', name: '💫 Anel habitacional interestelar',
    kind: 'habitat', stageMin: 4, classMin: 5, scienceMin: 24,
    energyProdMin: 700, coins: 36000000,
    materials: { construcao_espacial: 1200, biologicos: 500,
      componentes: 450, materiais_avancados: 500 },
    stages: 12, stageDays: 70, labor: 24000, automation: 0.55, cap: 1,
    capacity: 'Anel habitável de escala civilizacional', distance: 55,
    upkeepDay: 110000, energyProd: 0, energyUse: 600,
    revenueDay: 0, scienceDay: 16, popCapacity: 300000, prestige: 48,
    risk: 'Administração, integração e manutenção do anel.',
    benefit: 'Maior capacidade populacional administrável do jogo.' },
  { id: 'centro_energetico_estelar',
    name: '🌟 Centro energético estelar', kind: 'energia',
    stageMin: 4, classMin: 5, scienceMin: 24, energyProdMin: 700,
    coins: 40000000,
    materials: { construcao_espacial: 1100, energeticos: 700,
      componentes: 600, cientificos: 200 },
    stages: 12, stageDays: 75, labor: 20000, automation: 0.75, cap: 2,
    capacity: 'Coleta/conversão/distribuição estelar', distance: 60,
    upkeepDay: 95000, energyProd: 2600, energyUse: 150,
    revenueDay: 40000, scienceDay: 12, popCapacity: 0, prestige: 52,
    risk: 'Eficiência de conversão e perdas de distribuição.',
    benefit: 'Grande produção energética com eficiência/perdas e '
      + 'venda do excedente com teto (sem energia infinita).' },
  { id: 'esfera_coleta_energetica',
    name: '♾️ Esfera de coleta energética', kind: 'energia',
    stageMin: 5, classMin: 5, scienceMin: 30, energyProdMin: 1000,
    coins: 80000000,
    materials: { construcao_espacial: 2200, energeticos: 1200,
      componentes: 1000, materiais_avancados: 900, cientificos: 350 },
    stages: 16, stageDays: 90, labor: 40000, automation: 0.8, cap: 1,
    capacity: 'Esfera parcial de coleta em torno da estrela (ficção)',
    distance: 80, upkeepDay: 190000, energyProd: 6000, energyUse: 300,
    revenueDay: 60000, scienceDay: 20, popCapacity: 0, prestige: 80,
    risk: 'Escala extrema: administração, manutenção e distribuição.',
    benefit: 'O maior projeto energético do jogo, com tetos rígidos '
      + 'de eficiência, perdas e venda de excedente.' },
];
export const mega22Def = (id) => MEGA22_CATALOG.find((d) => d.id === id)
  || null;
export const MEGA22_LINK_KINDS = {
  energia: { name: '⚡ Energia', baseCoins: 400000, upkeepDay: 2500 },
  logistica: { name: '🧭 Logística', baseCoins: 350000, upkeepDay: 2200 },
  comunicacao: { name: '📡 Comunicação', baseCoins: 300000,
    upkeepDay: 1800 },
  transporte: { name: '🚀 Transporte', baseCoins: 450000,
    upkeepDay: 3000 },
  abastecimento: { name: '📦 Abastecimento', baseCoins: 380000,
    upkeepDay: 2400 },
  manutencao: { name: '🛠️ Manutenção', baseCoins: 320000,
    upkeepDay: 2000 },
};
export const MEGA22_SERVICE_LEVELS = {
  0: { name: 'Essencial', upkeepMult: 0.7, satisfaction: 42 },
  1: { name: 'Completo', upkeepMult: 1, satisfaction: 68 },
  2: { name: 'Excelência', upkeepMult: 1.45, satisfaction: 86 },
};

// ---------- estado / migração aditiva ----------
function defaultMega22() {
  return { _v22: 1, day: 0, hourCarry: 0, projects: [], built: [],
    links: [], legacy: [], prestige: 0, npc: {},
    finance: { revenue: 0, costs: 0, maintenance: 0, payouts: 0,
      refunds: 0, energySold: 0 },
    counters: { planned: 0, completed: 0, cancelled: 0, suspended: 0,
      contributions: 0, links: 0, legacy: 0 },
    history: [], series: [], lastAt: 0 };
}
function cleanParticipants(raw) {
  return (Array.isArray(raw) ? raw : []).slice(0, MEGA22_LIMITS.participants)
    .filter((p) => p && typeof p.id === 'string')
    .map((p) => ({ id: p.id.slice(0, 70),
      name: String(p.name || p.id).slice(0, 60),
      kind: ['origem', 'cidade', 'colonia', 'simulada', 'jogador']
        .includes(p.kind) ? p.kind : 'origem',
      contributed: clamp22(num22(p.contributed), 0, 1e13),
      materialsValue: clamp22(num22(p.materialsValue), 0, 1e13) }));
}
export function ensureMega22(state, now) {
  if (state.megastructures22 && state.megastructures22._v22 === 1
    && Array.isArray(state.megastructures22.projects)) {
    return state.megastructures22;
  }
  const base = defaultMega22();
  const raw = state.megastructures22
    && typeof state.megastructures22 === 'object'
    ? state.megastructures22 : {};
  const mg = { ...base, ...raw };
  mg.day = clamp22(Math.floor(num22(raw.day)), 0, 365000);
  mg.hourCarry = clamp22(num22(raw.hourCarry), 0, 24);
  mg.prestige = clamp22(Math.floor(num22(raw.prestige)), 0, 1e9);
  mg.projects = (Array.isArray(raw.projects) ? raw.projects : [])
    .filter((p) => p && mega22Def(p.kind))
    .slice(0, MEGA22_LIMITS.projectsActive).map((p) => ({
      id: String(p.id || `mega22-${p.kind}-${mg.day}`).slice(0, 80),
      kind: p.kind, name: String(p.name || mega22Def(p.kind).name)
        .slice(0, 80),
      location: String(p.location || 'origem').slice(0, 70),
      status: ['planning', 'awaiting', 'active', 'suspended']
        .includes(p.status) ? p.status : 'planning',
      stage: clamp22(Math.floor(num22(p.stage, 1)), 1,
        mega22Def(p.kind).stages),
      progressDays: clamp22(num22(p.progressDays), 0,
        mega22Def(p.kind).stageDays),
      escrow: clamp22(num22(p.escrow), 0, 1e13),
      spentCoins: clamp22(num22(p.spentCoins), 0, 1e13),
      participants: cleanParticipants(p.participants),
      admin: String(p.admin || 'Você').slice(0, 60),
      plannedDay: clamp22(Math.floor(num22(p.plannedDay)), 0, 365000),
      delays: clamp22(Math.floor(num22(p.delays)), 0, 10000),
    }));
  mg.built = (Array.isArray(raw.built) ? raw.built : [])
    .filter((b) => b && mega22Def(b.kind))
    .slice(0, MEGA22_LIMITS.built).map((b) => {
      const def = mega22Def(b.kind);
      return { id: String(b.id || `built-${b.kind}`).slice(0, 80),
        kind: b.kind, name: String(b.name || def.name).slice(0, 80),
        location: String(b.location || 'origem').slice(0, 70),
        builtDay: clamp22(Math.floor(num22(b.builtDay)), 0, 365000),
        participants: cleanParticipants(b.participants),
        admin: String(b.admin || 'Você').slice(0, 60),
        serviceLevel: clamp22(Math.floor(num22(b.serviceLevel, 1)), 0, 2),
        maintenanceLevel: clamp22(
          Math.floor(num22(b.maintenanceLevel, 1)), 0, 2),
        priority: clamp22(Math.floor(num22(b.priority, 5)), 1, 9),
        pop: clamp22(num22(b.pop), 0, def.popCapacity || 0),
        satisfaction: clamp22(num22(b.satisfaction, 60), 0, 100),
        efficiency: clamp22(num22(b.efficiency, 0.9), 0.3, 1),
        cumulativeRevenue: clamp22(num22(b.cumulativeRevenue), 0, 1e14),
        cumulativeCosts: clamp22(num22(b.cumulativeCosts), 0, 1e14),
        lastNetDay: clamp22(num22(b.lastNetDay), -1e9, 1e9) };
    });
  mg.links = (Array.isArray(raw.links) ? raw.links : [])
    .filter((l) => l && MEGA22_LINK_KINDS[l.kind]
      && typeof l.from === 'string' && typeof l.to === 'string')
    .slice(0, MEGA22_LIMITS.links).map((l) => ({
      id: String(l.id || `link-${l.kind}`).slice(0, 80), kind: l.kind,
      from: l.from.slice(0, 80), to: l.to.slice(0, 80),
      capacity: clamp22(Math.floor(num22(l.capacity, 100)), 10, 5000),
      distance: clamp22(num22(l.distance), 0, 500),
      upkeepDay: clamp22(num22(l.upkeepDay), 0, 1e7),
      createdDay: clamp22(Math.floor(num22(l.createdDay)), 0, 365000),
    }));
  mg.legacy = (Array.isArray(raw.legacy) ? raw.legacy : [])
    .filter((l) => l && mega22Def(l.kind))
    .slice(0, MEGA22_LIMITS.legacy).map((l) => ({
      kind: l.kind, name: String(l.name || mega22Def(l.kind).name)
        .slice(0, 80),
      day: clamp22(Math.floor(num22(l.day)), 0, 365000),
      founders: (Array.isArray(l.founders) ? l.founders : [])
        .map((f) => String(f).slice(0, 60)).slice(0, 8),
      funders: cleanParticipants(l.funders),
      admin: String(l.admin || 'Você').slice(0, 60),
      prestige: clamp22(Math.floor(num22(l.prestige)), 0, 10000),
    }));
  mg.npc = {};
  if (raw.npc && typeof raw.npc === 'object') {
    for (const [id, rec] of Object.entries(raw.npc).slice(0, 12)) {
      if (!rec || typeof rec !== 'object') continue;
      mg.npc[String(id).slice(0, 40)] = {
        built: (Array.isArray(rec.built) ? rec.built : [])
          .filter((k) => mega22Def(k)).slice(0, 8),
        project: rec.project && mega22Def(rec.project.kind) ? {
          kind: rec.project.kind,
          stage: clamp22(Math.floor(num22(rec.project.stage, 1)), 1, 16),
          progressDays: clamp22(num22(rec.project.progressDays), 0, 200),
        } : null,
        prestige: clamp22(Math.floor(num22(rec.prestige)), 0, 1e9),
      };
    }
  }
  mg.finance = { ...base.finance, ...(raw.finance || {}) };
  for (const k of Object.keys(base.finance)) {
    mg.finance[k] = clamp22(num22(mg.finance[k]), 0, 1e15);
  }
  mg.counters = { ...base.counters, ...(raw.counters || {}) };
  for (const k of Object.keys(base.counters)) {
    mg.counters[k] = clamp22(Math.floor(num22(mg.counters[k])), 0, 1e9);
  }
  mg.history = (Array.isArray(raw.history) ? raw.history : [])
    .filter((h) => h && typeof h.title === 'string')
    .slice(-MEGA22_LIMITS.history).map((h) => ({
      day: clamp22(Math.floor(num22(h.day)), 0, 365000),
      category: String(h.category || 'mega').slice(0, 30),
      title: h.title.slice(0, 200),
      body: String(h.body || '').slice(0, 500) }));
  mg.series = (Array.isArray(raw.series) ? raw.series : [])
    .filter((s) => s && typeof s === 'object')
    .slice(-MEGA22_LIMITS.series).map((s) => ({
      day: clamp22(Math.floor(num22(s.day)), 0, 365000),
      built: clamp22(Math.floor(num22(s.built)), 0, 100),
      habitatPop: clamp22(num22(s.habitatPop), 0, 1e8),
      energyDelivered: clamp22(num22(s.energyDelivered), 0, 1e8),
      netDay: clamp22(num22(s.netDay), -1e10, 1e10) }));
  mg.lastAt = clamp22(num22(raw.lastAt), 0, 1e15);
  mg._v22 = 1;
  state.megastructures22 = mg;
  return mg;
}
function record22(mg, category, title, body) {
  mg.history.push({ day: mg.day, category, title: String(title).slice(0, 200),
    body: String(body || '').slice(0, 500) });
  if (mg.history.length > MEGA22_LIMITS.history) {
    mg.history.splice(0, mg.history.length - MEGA22_LIMITS.history);
  }
}

// ---------- participantes / mão de obra / gating ----------
export function mega22Participants(state, now) {
  ensureWorld(state, now);
  const sp = ensureSpace(state, now);
  const co = ensureCosmos(state, now);
  const out = [{ id: 'origem', name: `🏠 ${state.cityName || 'Origem'}`,
    kind: 'origem', pop: Math.round(state.population || 0) }];
  for (const city of ((state.empire && state.empire.cities) || [])
    .slice(1)) {
    out.push({ id: `cidade:${city.id}`, name: `🏙️ ${city.name || city.id}`,
      kind: 'cidade', pop: Math.round(city.population || 0) });
  }
  for (const c of sp.colonies) {
    out.push({ id: `colonia:${c.id}`, name: `🪐 ${c.name}`,
      kind: 'colonia', pop: Math.round(c.pop || 0) });
  }
  for (const c of co.distantColonies) {
    out.push({ id: `distante:${c.id}`, name: `🌌 ${c.name}`,
      kind: 'colonia', pop: Math.round(c.pop || 0) });
  }
  for (const civ of NPC_CIVILIZATIONS) {
    out.push({ id: `simulada:${civ.id}`, name: `${civ.emoji || '🏳️'} ${civ.name} (simulada)`,
      kind: 'simulada', pop: 0 });
  }
  return out;
}
export function mega22Workforce(state, now) {
  const mg = ensureMega22(state, now);
  const sp = ensureSpace(state, now);
  const co = ensureCosmos(state, now);
  const popBase = Math.max(0, state.population || 0)
    + sp.colonies.reduce((s, c) => s + (c.pop || 0), 0)
    + co.distantColonies.reduce((s, c) => s + (c.pop || 0), 0)
    + mg.built.reduce((s, b) => s + b.pop * 0.5, 0);
  const automationBonus = (co.automation && co.automation.enabled)
    ? 1.35 : 1;
  const pool = Math.round((2000 + popBase * 0.08) * automationBonus);
  const allocated = mg.projects.filter((p) => p.status === 'active')
    .reduce((s, p) => {
      const def = mega22Def(p.kind);
      return s + def.labor * (1 - def.automation);
    }, 0);
  return { pool, allocated: Math.round(allocated),
    free: Math.max(0, pool - Math.round(allocated)),
    factor: allocated <= 0 ? 1
      : round22(clamp22(pool / allocated, 0.25, 1)),
    note: 'Mão de obra agregada: 2.000 + 8% da população '
      + '(origem/colônias/habitats gigantescos), automação cósmica '
      + '×1,35; cada projeto usa labor×(1−automação). Falta de mão '
      + 'de obra reduz o ritmo (piso 25%), sem punição destrutiva.' };
}
function stageQuote22(def) {
  return { coins: Math.round(def.coins / def.stages),
    materials: Object.fromEntries(Object.entries(def.materials)
      .map(([k, v]) => [k, Math.ceil(v / def.stages)])) };
}
export function mega22Gate(state, kind, now) {
  const def = mega22Def(kind);
  if (!def) return { ok: false, error: 'Megaconstrução desconhecida.' };
  const gate = cosmosUnlocked(state, now);
  if (!gate.ok) return { ok: false, error: gate.error, def };
  const mg = ensureMega22(state, now);
  const stage = postPlanetaryStage(state, now);
  const cls = civilizationClassification(state, now);
  const bal = energyBalance(state, ensureCosmos(state, now));
  const science = (state.world.science.done || []).length;
  const builtCount = mg.built.filter((b) => b.kind === kind).length
    + mg.projects.filter((p) => p.kind === kind).length;
  const missing = [];
  if (stage.index < def.stageMin) {
    missing.push(`estágio pós-planetário ${def.stageMin} `
      + `(você: ${stage.index} — ${stage.current.name})`);
  }
  if (cls.index < def.classMin) {
    missing.push(`classificação ${def.classMin} (você: ${cls.index} `
      + `— ${cls.current.name})`);
  }
  if (science < def.scienceMin) {
    missing.push(`ciência ${def.scienceMin} projetos (você: ${science})`);
  }
  if (bal.production < def.energyProdMin) {
    missing.push(`produção energética ${def.energyProdMin}/dia `
      + `(você: ${Math.round(bal.production)})`);
  }
  if (builtCount >= def.cap) {
    missing.push(`teto rígido de ${def.cap} desta estrutura atingido`);
  }
  return { ok: missing.length === 0, def, stage, classification: cls,
    energyProduction: Math.round(bal.production), science,
    builtCount, missing,
    error: missing.length
      ? `Requer ${missing.join('; ')}.` : null,
    quote: { totalCoins: def.coins, materials: def.materials,
      stages: def.stages, stageDays: def.stageDays,
      stage: stageQuote22(def), labor: def.labor,
      automation: def.automation, upkeepDay: def.upkeepDay,
      energyProd: def.energyProd, energyUse: def.energyUse,
      popCapacity: def.popCapacity, capacity: def.capacity,
      risk: def.risk, benefit: def.benefit, cap: def.cap } };
}
function spend22(state, amount, desc, now) {
  const cost = Math.round(amount);
  if (cost <= 0) return { ok: true, cost: 0 };
  if (state.coins < cost) {
    return { ok: false, error: `Moedas insuficientes (precisa 🪙 ${cost.toLocaleString('pt-BR')}).` };
  }
  state.coins -= cost;
  addLedger(state, 'megastructures', desc, -cost, 0, now);
  return { ok: true, cost };
}
function materialsValue(materials) {
  return Object.entries(materials || {}).reduce((s, [k, v]) => {
    const res = cosmosResource(k);
    return s + v * (res ? res.price : 0);
  }, 0);
}
function payMaterials22(state, materials) {
  const co = ensureCosmos(state, state.lastTick || 0);
  for (const [k, v] of Object.entries(materials || {})) {
    if ((co.resources[k] || 0) < v) {
      const res = cosmosResource(k);
      return { ok: false, error: `Material insuficiente: ${res ? res.name : k} (precisa ${v}, tem ${Math.floor(co.resources[k] || 0)}).` };
    }
  }
  for (const [k, v] of Object.entries(materials || {})) {
    co.resources[k] = Math.max(0, (co.resources[k] || 0) - v);
  }
  return { ok: true };
}
function refundMaterials22(state, materials) {
  const co = ensureCosmos(state, state.lastTick || 0);
  for (const [k, v] of Object.entries(materials || {})) {
    if (v > 0) co.resources[k] = Math.min(1e7, (co.resources[k] || 0) + v);
  }
}
function sharesOf(participants) {
  const total = participants.reduce((s, p) => s + p.contributed
    + p.materialsValue, 0);
  return participants.map((p) => ({ ...p,
    sharePct: total > 0
      ? round22((p.contributed + p.materialsValue) / total * 100) : 0 }));
}

// ---------- projetos: planejar, contribuir, financiar, suspender ----------
export function planMega22(state, kind, opts = {}, now) {
  const gate = mega22Gate(state, kind, now);
  if (!gate.ok) return gate;
  const mg = ensureMega22(state, now);
  if (mg.projects.length >= MEGA22_LIMITS.projectsActive) {
    return { ok: false, error: 'Limite de projetos simultâneos atingido.' };
  }
  const def = gate.def;
  const options = mega22Participants(state, now);
  const wanted = Array.isArray(opts.participants)
    ? opts.participants.map(String) : [];
  const participants = [{ ...options[0], contributed: 0,
    materialsValue: 0 }];
  for (const id of wanted) {
    const found = options.find((o) => o.id === id);
    if (found && found.id !== 'origem'
      && participants.length < MEGA22_LIMITS.participants
      && !participants.some((p) => p.id === id)) {
      participants.push({ id: found.id, name: found.name,
        kind: found.kind, contributed: 0, materialsValue: 0 });
    }
  }
  const nodes = postPlanetaryNodes(state, now);
  const location = nodes.some((n) => n.id === opts.location)
    ? opts.location : 'origem';
  const project = { id: `mega22-${kind}-${mg.day}-${mg.counters.planned}`,
    kind, name: String(opts.name || def.name).slice(0, 80), location,
    status: 'planning', stage: 1, progressDays: 0, escrow: 0,
    spentCoins: 0, participants, admin: 'Você', plannedDay: mg.day,
    delays: 0 };
  mg.projects.push(project);
  mg.counters.planned += 1;
  record22(mg, 'projeto', `Planejamento: ${def.name}`,
    `Orçamento 🪙 ${def.coins.toLocaleString('pt-BR')} em ${def.stages} `
    + `etapas de ${def.stageDays} dias; participantes: `
    + `${participants.map((p) => p.name).join(', ')}. `
    + MEGA22_CANCEL_RULE);
  worldRecordHistory(state, 'civilizacao',
    `Megaconstrução planejada: ${def.name}`,
    `${def.capacity}; ${participants.length} participante(s).`, now);
  return { ok: true, project, quote: gate.quote,
    cancelRule: MEGA22_CANCEL_RULE };
}
export function contributeMega22(state, projectId, coins, now) {
  const mg = ensureMega22(state, now);
  const project = mg.projects.find((p) => p.id === projectId);
  if (!project) return { ok: false, error: 'Projeto não encontrado.' };
  const amount = clamp22(Math.floor(num22(coins)), 1, 1e12);
  const paid = spend22(state, amount,
    `Escrow megaconstrução ${mega22Def(project.kind).name}`, now);
  if (!paid.ok) return paid;
  project.escrow += amount;
  const origin = project.participants.find((p) => p.id === 'origem')
    || project.participants[0];
  origin.contributed += amount;
  mg.counters.contributions += 1;
  record22(mg, 'contribuicao',
    `Contribuição ao escrow: ${mega22Def(project.kind).name}`,
    `🪙 ${amount.toLocaleString('pt-BR')} da origem; escrow `
    + `🪙 ${project.escrow.toLocaleString('pt-BR')}. Benefícios serão `
    + 'distribuídos na proporção das contribuições.');
  return { ok: true, project, shares: sharesOf(project.participants) };
}
export function fundMega22Stage(state, projectId, now) {
  const mg = ensureMega22(state, now);
  const project = mg.projects.find((p) => p.id === projectId);
  if (!project) return { ok: false, error: 'Projeto não encontrado.' };
  if (project.status === 'active') {
    return { ok: false, error: 'Etapa já financiada e em obra.' };
  }
  if (project.status === 'suspended') {
    return { ok: false, error: 'Projeto suspenso: retome antes de financiar.' };
  }
  const def = mega22Def(project.kind);
  const quote = stageQuote22(def);
  // Participantes simulados/colônias cofinanciam a fatia combinada:
  // cada participante além da origem cobre uma parte igual de até 40%
  // do custo da etapa (contribuição real registrada; benefício depois
  // é proporcional). Colônias/cidades próprias são tesouro interno —
  // só civilizações simuladas trazem moedas externas, e recebem a
  // fatia delas dos benefícios diários.
  const partners = project.participants.filter((p) => p.id !== 'origem');
  const partnerSharePct = partners.length
    ? Math.min(40, partners.length * 12) : 0;
  const partnerCoins = Math.round(quote.coins * partnerSharePct / 100);
  const fromEscrow = Math.min(project.escrow,
    Math.max(0, quote.coins - partnerCoins));
  const due = quote.coins - partnerCoins - fromEscrow;
  const paidMaterials = payMaterials22(state, quote.materials);
  if (!paidMaterials.ok) return paidMaterials;
  const paid = spend22(state, due,
    `Megaconstrução ${def.name} — etapa ${project.stage}`, now);
  if (!paid.ok) {
    refundMaterials22(state, quote.materials);
    return paid;
  }
  project.escrow -= fromEscrow;
  project.spentCoins += quote.coins;
  const origin = project.participants.find((p) => p.id === 'origem')
    || project.participants[0];
  origin.contributed += due + fromEscrow;
  origin.materialsValue += materialsValue(quote.materials);
  if (partners.length && partnerCoins > 0) {
    const each = Math.round(partnerCoins / partners.length);
    for (const partner of partners) partner.contributed += each;
  }
  mg.finance.costs += due;
  project.status = 'active';
  project.progressDays = 0;
  record22(mg, 'etapa', `${def.name}: etapa ${project.stage}/${def.stages}`,
    `Custo da etapa 🪙 ${quote.coins.toLocaleString('pt-BR')} `
    + `(origem 🪙 ${(due + fromEscrow).toLocaleString('pt-BR')}`
    + `${partnerCoins ? `, parceiros 🪙 ${partnerCoins.toLocaleString('pt-BR')}` : ''}); `
    + `cronograma ${def.stageDays} dias com mão de obra agregada.`);
  return { ok: true, project, cost: due, partnerCoins,
    shares: sharesOf(project.participants) };
}
export function setMega22ProjectStatus(state, projectId, action, now) {
  const mg = ensureMega22(state, now);
  const project = mg.projects.find((p) => p.id === projectId);
  if (!project) return { ok: false, error: 'Projeto não encontrado.' };
  const def = mega22Def(project.kind);
  if (action === 'suspend') {
    if (project.status !== 'active') {
      return { ok: false, error: 'Só suspende etapa em obra.' };
    }
    project.status = 'suspended';
    mg.counters.suspended += 1;
    record22(mg, 'projeto', `Suspenso: ${def.name}`, MEGA22_CANCEL_RULE);
    return { ok: true, project, note: MEGA22_CANCEL_RULE };
  }
  if (action === 'resume') {
    if (project.status !== 'suspended') {
      return { ok: false, error: 'Projeto não está suspenso.' };
    }
    project.status = 'active';
    return { ok: true, project, note: 'Retomado sem custo.' };
  }
  if (action === 'cancel') {
    const refundCoins = Math.floor(project.escrow * 0.9);
    const refundedMaterials = {};
    if (project.status === 'active' || project.status === 'suspended') {
      const fractionLeft = clamp22(
        1 - project.progressDays / def.stageDays, 0, 1);
      const quote = stageQuote22(def);
      for (const [k, v] of Object.entries(quote.materials)) {
        const back = Math.floor(v * fractionLeft);
        if (back > 0) refundedMaterials[k] = back;
      }
      refundMaterials22(state, refundedMaterials);
    }
    // Devolução proporcional: fatia externa (simuladas) sai do jogo;
    // o restante volta ao tesouro. Sem escrow gasto, nada se perde.
    const shares = sharesOf(project.participants);
    const externalPct = shares.filter((p) => p.kind === 'simulada')
      .reduce((s, p) => s + p.sharePct, 0);
    const toTreasury = Math.round(refundCoins
      * (100 - externalPct) / 100);
    state.coins += toTreasury;
    if (toTreasury > 0) {
      addLedger(state, 'megastructures',
        `Cancelamento ${def.name} (escrow 90%)`, toTreasury, 0, now);
    }
    mg.finance.refunds += refundCoins;
    mg.counters.cancelled += 1;
    mg.projects = mg.projects.filter((p) => p.id !== projectId);
    record22(mg, 'projeto', `Cancelado: ${def.name}`,
      `Escrow devolvido 90% (🪙 ${refundCoins.toLocaleString('pt-BR')}, `
      + `tesouro 🪙 ${toTreasury.toLocaleString('pt-BR')}); materiais `
      + 'não construídos retornaram. ' + MEGA22_CANCEL_RULE);
    return { ok: true, refundCoins, toTreasury, refundedMaterials,
      shares, note: MEGA22_CANCEL_RULE };
  }
  return { ok: false, error: 'Ação desconhecida.' };
}
export function setMega22Admin(state, structureId, patch = {}, now) {
  const mg = ensureMega22(state, now);
  const built = mg.built.find((b) => b.id === structureId);
  if (!built) return { ok: false, error: 'Estrutura não encontrada.' };
  if (patch.serviceLevel != null) {
    built.serviceLevel = clamp22(Math.floor(num22(patch.serviceLevel)),
      0, 2);
  }
  if (patch.maintenanceLevel != null) {
    built.maintenanceLevel = clamp22(
      Math.floor(num22(patch.maintenanceLevel)), 0, 2);
  }
  if (patch.priority != null) {
    built.priority = clamp22(Math.floor(num22(patch.priority)), 1, 9);
  }
  if (typeof patch.admin === 'string' && patch.admin.trim()) {
    built.admin = patch.admin.trim().slice(0, 60);
  }
  return { ok: true, structure: built,
    note: 'Administração ajustada: serviços/manutenção afetam '
      + 'satisfação, eficiência e custos diários.' };
}

// ---------- redes cósmicas ----------
function endpointDistance(state, mg, id, now) {
  if (id === 'origem') return 0;
  const built = mg.built.find((b) => b.id === id);
  if (built) return mega22Def(built.kind).distance;
  const node = postPlanetaryNodes(state, now).find((n) => n.id === id);
  return node ? node.distance : null;
}
export function createMega22Link(state, opts = {}, now) {
  const mg = ensureMega22(state, now);
  const def = MEGA22_LINK_KINDS[opts.kind];
  if (!def) return { ok: false, error: 'Tipo de rede desconhecido.' };
  if (mg.links.length >= MEGA22_LIMITS.links) {
    return { ok: false, error: 'Limite de redes cósmicas atingido.' };
  }
  const fromDist = endpointDistance(state, mg, String(opts.from || ''), now);
  const toDist = endpointDistance(state, mg, String(opts.to || ''), now);
  if (fromDist == null || toDist == null || opts.from === opts.to) {
    return { ok: false, error: 'Extremos da rede inválidos (use origem, estrutura concluída ou nó da sociedade distribuída).' };
  }
  if (mg.links.some((l) => l.kind === opts.kind
    && ((l.from === opts.from && l.to === opts.to)
      || (l.from === opts.to && l.to === opts.from)))) {
    return { ok: false, error: 'Já existe rede deste tipo entre os extremos.' };
  }
  const capacity = clamp22(Math.floor(num22(opts.capacity, 200)), 10, 5000);
  const distance = round22(Math.abs(fromDist - toDist)
    + Math.min(fromDist, toDist) * 0.25 + 4);
  const coins = Math.round(def.baseCoins + distance * capacity * 18);
  const paid = spend22(state, coins,
    `Rede cósmica ${def.name}`, now);
  if (!paid.ok) return paid;
  const link = { id: `link22-${opts.kind}-${mg.day}-${mg.counters.links}`,
    kind: opts.kind, from: String(opts.from), to: String(opts.to),
    capacity, distance,
    upkeepDay: Math.round(def.upkeepDay + distance * capacity * 0.06),
    createdDay: mg.day };
  mg.links.push(link);
  mg.counters.links += 1;
  mg.finance.costs += coins;
  record22(mg, 'rede', `Rede criada: ${def.name}`,
    `${link.from} ↔ ${link.to}, distância ${distance}, capacidade `
    + `${capacity}/dia, manutenção 🪙 ${link.upkeepDay.toLocaleString('pt-BR')}/dia.`);
  return { ok: true, link, coins };
}
export function mega22NetworkReport(state, now) {
  const mg = ensureMega22(state, now);
  const structures = mg.built.map((b) => {
    const def = mega22Def(b.kind);
    const demand = Math.round(def.energyUse + b.pop / 500
      + def.scienceDay * 2 + 60);
    const links = mg.links.filter((l) => l.from === b.id || l.to === b.id);
    const capacity = links.reduce((s, l) => s + l.capacity, 0);
    const bottleneck = b.location === 'origem' && !links.length ? 1
      : clamp22(capacity / Math.max(1, demand), 0.5, 1);
    return { id: b.id, name: b.name, demand, capacity,
      links: links.length, bottleneck: round22(bottleneck),
      flow: Math.min(capacity, demand),
      note: bottleneck < 1
        ? 'Gargalo: capacidade de rede abaixo da demanda reduz '
          + 'eficiência/receita proporcionalmente (piso 50%).'
        : 'Rede suficiente para a demanda atual.' };
  });
  return { links: mg.links.map((l) => ({ ...l,
      kindName: MEGA22_LINK_KINDS[l.kind].name })),
    structures,
    upkeepDay: mg.links.reduce((s, l) => s + l.upkeepDay, 0),
    note: 'Redes de energia/logística/comunicação/transporte/'
      + 'abastecimento/manutenção: custo e manutenção crescem com '
      + 'distância×capacidade; gargalo reduz eficiência sem colapso.' };
}

// ---------- engenharia estelar / economia por estrutura ----------
export function mega22StellarReport(state, now) {
  const mg = ensureMega22(state, now);
  const network = mega22NetworkReport(state, now);
  const bal = energyBalance(state, ensureCosmos(state, now));
  let gross = 0; let delivered = 0; let consumed = 0;
  const perStructure = [];
  for (const b of mg.built) {
    const def = mega22Def(b.kind);
    const net = network.structures.find((s) => s.id === b.id);
    const bottleneck = net ? net.bottleneck : 1;
    const maintenanceFactor = [0.82, 0.94, 1][b.maintenanceLevel];
    const efficiency = round22(clamp22(
      maintenanceFactor * bottleneck, 0.3, 1));
    const prod = def.energyProd * efficiency;
    const losses = prod * clamp22(0.16 - bottleneck * 0.08, 0.04, 0.16);
    gross += def.energyProd;
    delivered += prod - losses;
    consumed += def.energyUse;
    perStructure.push({ id: b.id, name: b.name, kind: b.kind,
      grossProduction: def.energyProd, efficiency,
      losses: round22(losses), delivered: round22(prod - losses),
      consumption: def.energyUse, bottleneck });
  }
  const surplus = Math.max(0, delivered - consumed);
  const sold = Math.min(surplus, MEGA22_LIMITS.energySaleCapDay);
  return { grossProduction: Math.round(gross),
    delivered: round22(delivered), consumedByMega: Math.round(consumed),
    surplus: round22(surplus), soldPerDay: round22(sold),
    saleRevenueDay: Math.round(sold * MEGA22_LIMITS.energyPrice),
    saleCapDay: MEGA22_LIMITS.energySaleCapDay,
    price: MEGA22_LIMITS.energyPrice,
    gridProduction: Math.round(bal.production),
    gridConsumption: Math.round(bal.consumption),
    gridLosses: Math.round(bal.losses),
    gridNet: Math.round(bal.net),
    perStructure,
    note: 'Engenharia estelar fictícia integrada à rede da Fase 14: '
      + 'produção entra no balanço cósmico com eficiência/manutenção/'
      + 'gargalo e perdas; venda do excedente tem teto diário e preço '
      + 'fixo declarado — sem energia infinita. Falta de energia '
      + 'reduz operações proporcionalmente, sem colapso punitivo.' };
}
function habitatView22(b) {
  const def = mega22Def(b.kind);
  if (!def.popCapacity) return null;
  const service = MEGA22_SERVICE_LEVELS[b.serviceLevel];
  return { pop: Math.round(b.pop), capacity: def.popCapacity,
    occupancyPct: round22(b.pop / def.popCapacity * 100),
    satisfaction: round22(b.satisfaction),
    serviceLevel: b.serviceLevel, serviceName: service.name,
    services: { moradia: round22(clamp22(
        100 - b.pop / def.popCapacity * 55, 20, 100)),
      alimentos: round22(clamp22(b.satisfaction + 6, 0, 100)),
      energia: round22(clamp22(b.efficiency * 100, 0, 100)),
      agua: round22(clamp22(service.satisfaction + 12, 0, 100)),
      saude: round22(clamp22(service.satisfaction + 4, 0, 100)),
      educacao: round22(clamp22(service.satisfaction + 8, 0, 100)),
      lazer: round22(clamp22(service.satisfaction - 2, 0, 100)),
      administracao: round22(clamp22(50 + b.priority * 4, 0, 100)) },
    note: 'População própria do habitat gigantesco (não duplica '
      + 'colônias/habitats das Fases 13/14/21); cresce rumo à '
      + 'capacidade conforme serviços/satisfação e consome '
      + 'biológicos reais.' };
}
export function mega22EconomyReport(state, now) {
  const mg = ensureMega22(state, now);
  const stellar = mega22StellarReport(state, now);
  const structures = mg.built.map((b) => {
    const def = mega22Def(b.kind);
    const invested = b.participants.reduce(
      (s, p) => s + p.contributed + p.materialsValue, 0);
    return { id: b.id, name: b.name, kind: b.kind,
      invested: Math.round(invested),
      cumulativeRevenue: Math.round(b.cumulativeRevenue),
      cumulativeCosts: Math.round(b.cumulativeCosts),
      cumulativeNet: Math.round(
        b.cumulativeRevenue - b.cumulativeCosts),
      lastNetDay: Math.round(b.lastNetDay),
      paybackPct: invested > 0 ? round22(
        (b.cumulativeRevenue - b.cumulativeCosts) / invested * 100) : 0,
      shares: sharesOf(b.participants),
      habitat: habitatView22(b) };
  });
  return { structures, stellar,
    finance: { ...mg.finance },
    netReturn: Math.round(mg.finance.revenue - mg.finance.costs
      - mg.finance.maintenance - mg.finance.payouts),
    note: 'Rentabilidade por estrutura = receita acumulada − custos '
      + 'acumulados (manutenção/serviços/redes), com distribuição '
      + 'proporcional às contribuições. Recursos produzidos consomem '
      + 'insumos reais (saída menor em valor que a entrada).' };
}

// ---------- civilizações simuladas (mesmas regras/tetos) ----------
export function npcMega22(state, now) {
  const mg = ensureMega22(state, now);
  const c15 = ensureCivilizations(state, now);
  return NPC_CIVILIZATIONS.map((base) => {
    const civ = c15.civs[base.id] || {};
    const rec = mg.npc[base.id] || { built: [], project: null,
      prestige: 0 };
    const tech = num22(civ.technology, 40);
    const eligible = MEGA22_CATALOG.filter((def) =>
      tech >= 48 + def.stageMin * 7
      && rec.built.filter((k) => k === def.id).length < def.cap);
    return { id: base.id, name: base.name, simulated: true,
      technology: Math.round(tech),
      resources: Math.round(num22(civ.resources, 45)),
      built: rec.built.map((k) => mega22Def(k).name),
      builtCount: rec.built.length,
      project: rec.project ? { kind: rec.project.kind,
        name: mega22Def(rec.project.kind).name,
        stage: rec.project.stage,
        stages: mega22Def(rec.project.kind).stages,
        progressDays: Math.round(rec.project.progressDays) } : null,
      prestige: rec.prestige,
      eligibleNext: eligible.length ? eligible[0].name : null,
      note: 'Civilização simulada rotulada: mesmo catálogo, mesmos '
        + 'tetos e gating por tecnologia/recursos; sem vantagem.' };
  }).sort((a, b) => b.builtCount - a.builtCount
    || b.technology - a.technology);
}
function stepNpcMega22(state, mg, now) {
  if (mg.day % 30 !== 0) return;
  const c15 = ensureCivilizations(state, now);
  for (const base of NPC_CIVILIZATIONS) {
    const civ = c15.civs[base.id] || {};
    const rec = mg.npc[base.id] || (mg.npc[base.id] = {
      built: [], project: null, prestige: 0 });
    const tech = num22(civ.technology, 40);
    const resources = num22(civ.resources, 45);
    if (!rec.project) {
      const candidate = MEGA22_CATALOG.find((def) =>
        tech >= 48 + def.stageMin * 7 && resources >= 35
        && rec.built.filter((k) => k === def.id).length < def.cap
        && hash22(`npc22:${base.id}:${def.id}:${Math.floor(mg.day / 360)}`)
          < 0.5);
      if (candidate) {
        rec.project = { kind: candidate.id, stage: 1, progressDays: 0 };
      }
      continue;
    }
    const def = mega22Def(rec.project.kind);
    // Mesmo ritmo agregado: 30 dias/mês, mão de obra/automação da
    // estrutura; sem tecnologia/recursos suficientes, pausa (sem
    // vantagem e sem destruição).
    if (tech < 48 + def.stageMin * 7 || resources < 25) continue;
    rec.project.progressDays += 30 * (0.5 + def.automation * 0.5);
    while (rec.project && rec.project.progressDays >= def.stageDays) {
      rec.project.progressDays -= def.stageDays;
      rec.project.stage += 1;
      if (rec.project.stage > def.stages) {
        rec.built.push(def.id);
        rec.prestige += def.prestige;
        rec.project = null;
        record22(mg, 'simulada',
          `Megaconstrução simulada: ${base.name}`,
          `${base.name} (simulada) concluiu ${def.name} sob as `
          + 'mesmas regras/tetos do jogador.');
      }
    }
  }
}

// ---------- tick diário agregado ----------
function completeProject22(state, mg, project, now, lines) {
  const def = mega22Def(project.kind);
  const built = { id: `built22-${project.kind}-${mg.day}-${mg.counters.completed}`,
    kind: project.kind, name: project.name, location: project.location,
    builtDay: mg.day, participants: project.participants,
    admin: project.admin, serviceLevel: 1, maintenanceLevel: 1,
    priority: 5, pop: def.popCapacity ? Math.round(def.popCapacity * 0.04) : 0,
    satisfaction: 62, efficiency: 0.9, cumulativeRevenue: 0,
    cumulativeCosts: 0, lastNetDay: 0 };
  mg.built.push(built);
  mg.counters.completed += 1;
  mg.prestige += def.prestige;
  const founders = project.participants.map((p) => p.name);
  mg.legacy.push({ kind: project.kind, name: project.name, day: mg.day,
    founders, funders: project.participants, admin: project.admin,
    prestige: def.prestige });
  if (mg.legacy.length > MEGA22_LIMITS.legacy) {
    mg.legacy = mg.legacy.slice(-MEGA22_LIMITS.legacy);
  }
  mg.counters.legacy += 1;
  record22(mg, 'conclusao', `Concluída: ${def.name}`,
    `${def.capacity}. Fundadores/financiadores: ${founders.join(', ')}; `
    + `administrador: ${project.admin}; prestígio +${def.prestige} `
    + '(não comprável) registrado no legado/monumentos.');
  worldRecordHistory(state, 'civilizacao',
    `Megaconstrução concluída: ${def.name}`,
    `${def.capacity}; legado registrado com ${founders.length} `
    + 'participante(s).', now);
  lines.push(`🏗️ Megaconstrução concluída: ${def.name} `
    + `(prestígio +${def.prestige}).`);
  return built;
}
function stepMegaDay22(state, mg, now, lines) {
  mg.day += 1;
  const co = ensureCosmos(state, now);
  const workforce = mega22Workforce(state, now);
  const bal = energyBalance(state, co);
  const energyFactor = bal.consumption <= 0 ? 1
    : clamp22((bal.production - bal.losses) / bal.consumption, 0.4, 1);
  // Projetos em obra: ritmo por mão de obra/automação/energia; risco
  // administrativo limitado (atraso/custo pequeno, determinístico).
  for (const project of [...mg.projects]) {
    const def = mega22Def(project.kind);
    if (project.status === 'suspended') {
      const adminCost = Math.round(def.upkeepDay * 0.1);
      state.coins = Math.max(0, state.coins - adminCost);
      mg.finance.maintenance += adminCost;
      continue;
    }
    if (project.status !== 'active') continue;
    const risk = clamp22((1 - workforce.factor) * 55
      + (1 - energyFactor) * 35 + def.distance * 0.12, 0, 100);
    let pace = workforce.factor * (0.55 + def.automation * 0.45)
      * (0.7 + energyFactor * 0.3);
    if (risk >= 65
      && hash22(`risk22:${project.id}:${mg.day}`) < 0.08) {
      project.delays += 1;
      pace *= 0.4;
      const overrun = Math.round(stageQuote22(def).coins * 0.01);
      state.coins = Math.max(0, state.coins - overrun);
      mg.finance.costs += overrun;
      record22(mg, 'risco', `Risco administrativo: ${def.name}`,
        `Atraso limitado (risco ${Math.round(risk)}/100: mão de obra/`
        + `energia/distância) e custo extra 🪙 ${overrun.toLocaleString('pt-BR')} `
        + '(teto 1% da etapa). Nada foi destruído.');
      lines.push(`⚠️ ${def.name}: atraso administrativo limitado `
        + `(risco ${Math.round(risk)}/100).`);
    }
    project.progressDays += pace;
    if (project.progressDays >= def.stageDays) {
      if (project.stage >= def.stages) {
        mg.projects = mg.projects.filter((p) => p.id !== project.id);
        completeProject22(state, mg, project, now, lines);
      } else {
        project.stage += 1;
        project.progressDays = 0;
        project.status = 'awaiting';
        lines.push(`🏗️ ${def.name}: etapa concluída; próxima etapa `
          + `${project.stage}/${def.stages} aguarda financiamento.`);
        record22(mg, 'etapa', `${def.name}: etapa concluída`,
          `Próxima etapa ${project.stage}/${def.stages} aguarda `
          + 'financiamento (orçamento/materiais no painel).');
      }
    }
  }
  // Estruturas concluídas: economia/energia/habitat/rede por dia.
  const network = mega22NetworkReport(state, now);
  const stellar = mega22StellarReport(state, now);
  let totalNet = 0;
  for (const b of mg.built) {
    const def = mega22Def(b.kind);
    const net = network.structures.find((s) => s.id === b.id);
    const bottleneck = net ? net.bottleneck : 1;
    const maintenanceFactor = [0.82, 0.94, 1][b.maintenanceLevel];
    b.efficiency = round22(clamp22(maintenanceFactor * bottleneck
      * (0.75 + energyFactor * 0.25), 0.3, 1));
    let gross = def.revenueDay * b.efficiency;
    // Venda de energia: fatia proporcional à entrega de cada estrutura
    // energética, dentro do teto global (sem energia infinita).
    if (def.energyProd > 0 && stellar.delivered > 0) {
      const mine = stellar.perStructure.find((s) => s.id === b.id);
      gross += stellar.saleRevenueDay
        * ((mine ? mine.delivered : 0) / stellar.delivered);
    }
    // Habitat gigantesco: população própria, serviços e economia.
    if (def.popCapacity > 0) {
      const service = MEGA22_SERVICE_LEVELS[b.serviceLevel];
      const foodNeed = b.pop / 20000;
      const foodFactor = foodNeed <= 0 ? 1
        : clamp22((co.resources.biologicos || 0) / foodNeed, 0.3, 1);
      co.resources.biologicos = Math.max(0,
        (co.resources.biologicos || 0) - foodNeed * foodFactor);
      const targetSat = clamp22(service.satisfaction * foodFactor
        * (0.7 + energyFactor * 0.3) * (0.8 + bottleneck * 0.2), 5, 96);
      b.satisfaction = round22(clamp22(
        b.satisfaction + (targetSat - b.satisfaction) * 0.05, 0, 100));
      const targetPop = def.popCapacity
        * clamp22(b.satisfaction / 85, 0.15, 1);
      const growth = (targetPop - b.pop)
        * (targetPop > b.pop ? 0.004 : 0.0015);
      b.pop = clamp22(b.pop + growth, 0, def.popCapacity);
      gross += b.pop * 0.32 * (b.satisfaction / 100) * b.efficiency;
    }
    // Recursos com conservação: consome insumos reais; sem insumos,
    // produção cai proporcionalmente.
    if (def.resourceDay) {
      let inputFactor = 1;
      for (const [k, v] of Object.entries(def.inputDay || {})) {
        inputFactor = Math.min(inputFactor,
          clamp22((co.resources[k] || 0) / v, 0, 1));
      }
      for (const [k, v] of Object.entries(def.inputDay || {})) {
        co.resources[k] = Math.max(0,
          (co.resources[k] || 0) - v * inputFactor);
      }
      for (const [k, v] of Object.entries(def.resourceDay)) {
        co.resources[k] = Math.min(1e7, (co.resources[k] || 0)
          + v * inputFactor * b.efficiency);
      }
    }
    if (def.scienceDay > 0) {
      ensureWorld(state, now);
      state.world.science.points = Math.min(100000,
        (state.world.science.points || 0)
        + def.scienceDay * b.efficiency);
      state.world.science.totalEarned = Math.min(10000000,
        (state.world.science.totalEarned || 0)
        + def.scienceDay * b.efficiency);
    }
    const serviceMult = def.popCapacity
      ? MEGA22_SERVICE_LEVELS[b.serviceLevel].upkeepMult : 1;
    const upkeep = Math.round(def.upkeepDay * serviceMult
      * [0.8, 1, 1.3][b.maintenanceLevel]);
    const netDay = Math.round(gross - upkeep);
    b.cumulativeRevenue += Math.max(0, Math.round(gross));
    b.cumulativeCosts += upkeep;
    b.lastNetDay = netDay;
    // Distribuição proporcional: fatia de civilizações simuladas sai
    // como pagamento; cidades/colônias próprias ficam no tesouro.
    const shares = sharesOf(b.participants);
    const externalPct = shares.filter((p) => p.kind === 'simulada')
      .reduce((s, p) => s + p.sharePct, 0);
    const payout = netDay > 0
      ? Math.round(netDay * externalPct / 100) : 0;
    const credited = netDay - payout;
    state.coins = Math.max(0, state.coins + credited);
    if (gross > 0) mg.finance.revenue += Math.round(gross);
    mg.finance.maintenance += upkeep;
    mg.finance.payouts += payout;
    totalNet += credited;
  }
  const linkUpkeep = network.upkeepDay;
  if (linkUpkeep > 0) {
    state.coins = Math.max(0, state.coins - linkUpkeep);
    mg.finance.maintenance += linkUpkeep;
    totalNet -= linkUpkeep;
  }
  if (stellar.soldPerDay > 0) {
    mg.finance.energySold += stellar.soldPerDay;
  }
  stepNpcMega22(state, mg, now);
  if (mg.day % 30 === 0) {
    mg.series.push({ day: mg.day, built: mg.built.length,
      habitatPop: Math.round(mg.built.reduce((s, b) => s + b.pop, 0)),
      energyDelivered: Math.round(stellar.delivered),
      netDay: totalNet });
    if (mg.series.length > MEGA22_LIMITS.series) {
      mg.series = mg.series.slice(-MEGA22_LIMITS.series);
    }
  }
}
export function mega22StepDays(state, days, now) {
  const mg = ensureMega22(state, now);
  const total = clamp22(Math.floor(num22(days)), 0, 36500);
  const lines = [];
  // Caminho rápido ocioso: sem projetos/estruturas/redes, só o dia
  // avança (NPCs progridem mensalmente em lote determinístico).
  if (!mg.projects.length && !mg.built.length && !mg.links.length) {
    const before = mg.day;
    mg.day += total;
    for (let d = Math.floor(before / 30) * 30 + 30; d <= mg.day; d += 30) {
      const saved = mg.day;
      mg.day = d;
      stepNpcMega22(state, mg, now);
      mg.day = saved;
    }
    return lines;
  }
  for (let i = 0; i < total; i++) stepMegaDay22(state, mg, now, lines);
  return [...new Set(lines)].slice(0, 12);
}
export function mega22EmpireTick(state, dtMin, now) {
  if (dtMin <= 0) return [];
  const mg = ensureMega22(state, now);
  mg.hourCarry += dtMin / 60;
  const days = Math.floor(mg.hourCarry / 24);
  if (days <= 0) return [];
  mg.hourCarry -= days * 24;
  const lines = mega22StepDays(state, Math.min(days, 31), now);
  mg.lastAt = now || mg.lastAt;
  return lines;
}
export function mega22Offline(state, offlineResult, now) {
  const mg = ensureMega22(state, now);
  const effectiveMs = offlineResult ? num22(offlineResult.effectiveMs) : 0;
  mg.hourCarry += Math.min(8, effectiveMs / 3600000);
  const days = Math.min(1, Math.floor(mg.hourCarry / 24));
  let lines = [];
  if (days > 0) {
    mg.hourCarry -= days * 24;
    lines = mega22StepDays(state, days, now);
  }
  if (effectiveMs > 60000 && (mg.built.length || mg.projects.length)) {
    lines.push('Megaconstruções avançaram dentro do teto offline de '
      + '8h (agregado, sem perda punitiva).');
  }
  return lines.map((l) => `🏗️ ${l}`);
}
export function mega22Metric(state, metric, now) {
  const mg = ensureMega22(state, now || state.lastTick || 0);
  switch (metric) {
    case 'mega22Built': return mg.counters.completed;
    case 'mega22Projects': return mg.counters.planned;
    case 'mega22Prestige': return mg.prestige;
    case 'mega22Links': return mg.counters.links;
    case 'mega22HabitatPop':
      return Math.round(mg.built.reduce((s, b) => s + b.pop, 0));
    case 'mega22Energy':
      return Math.round(mega22StellarReport(state, now).delivered);
    case 'mega22Legacy': return mg.counters.legacy;
    default: return 0;
  }
}
export function mega22Report(state, now) {
  const mg = ensureMega22(state, now);
  const economy = mega22EconomyReport(state, now);
  return { day: mg.day, built: mg.built.length,
    projects: mg.projects.length, links: mg.links.length,
    prestige: mg.prestige,
    habitatPop: Math.round(mg.built.reduce((s, b) => s + b.pop, 0)),
    habitatCapacity: mg.built.reduce(
      (s, b) => s + (mega22Def(b.kind).popCapacity || 0), 0),
    energyDelivered: Math.round(economy.stellar.delivered),
    energySoldPerDay: Math.round(economy.stellar.soldPerDay),
    finance: { ...mg.finance }, netReturn: economy.netReturn,
    counters: { ...mg.counters },
    note: 'Relatório das megaconstruções de escala astronômica: '
      + 'receitas/custos desta camada, sem dupla contagem das '
      + 'receitas base das Fases 13/14/20/21.' };
}
export function mega22Panel(state, now) {
  const mg = ensureMega22(state, now);
  const workforce = mega22Workforce(state, now);
  const network = mega22NetworkReport(state, now);
  const economy = mega22EconomyReport(state, now);
  const tips = [];
  const awaiting = mg.projects.filter((p) => p.status === 'awaiting'
    || p.status === 'planning');
  if (awaiting.length) {
    tips.push(`🧠 Assistente: ${awaiting.length} projeto(s) aguardando `
      + 'financiamento de etapa (orçamento/materiais exibidos).');
  }
  if (workforce.factor < 0.8 && mg.projects.some(
    (p) => p.status === 'active')) {
    tips.push('🧠 Assistente: mão de obra agregada abaixo da demanda '
      + '— obras andam mais devagar; automação cósmica e habitats '
      + 'ampliam o pool.');
  }
  const bottlenecked = network.structures.filter(
    (s) => s.bottleneck < 0.9);
  if (bottlenecked.length) {
    tips.push(`🧠 Assistente: gargalo de rede em `
      + `${bottlenecked.map((s) => s.name).join(', ')} — crie/amplie `
      + 'redes cósmicas (capacidade × distância).');
  }
  return { honestyNote: MEGA22_HONESTY, cancelRule: MEGA22_CANCEL_RULE,
    day: mg.day, prestige: mg.prestige, workforce,
    catalog: MEGA22_CATALOG.map((def) => ({ ...def,
      gate: mega22Gate(state, def.id, now),
      built: mg.built.filter((b) => b.kind === def.id).length })),
    projects: mg.projects.map((p) => {
      const def = mega22Def(p.kind);
      const remainingStages = def.stages - p.stage
        + (p.status === 'active' || p.status === 'suspended' ? 1 : 1);
      return { ...p, def, shares: sharesOf(p.participants),
        stageQuote: stageQuote22(def),
        progressPct: Math.round(clamp22(
          ((p.stage - 1) + p.progressDays / def.stageDays)
          / def.stages, 0, 1) * 100),
        etaDays: Math.round((remainingStages * def.stageDays
          - p.progressDays) / Math.max(0.25, workforce.factor)),
        risk: Math.round(clamp22((1 - workforce.factor) * 55
          + def.distance * 0.12, 0, 100)) };
    }),
    built: mg.built.map((b) => ({ ...b, def: mega22Def(b.kind),
      shares: sharesOf(b.participants), habitat: habitatView22(b),
      economy: economy.structures.find((s) => s.id === b.id) })),
    linkKinds: MEGA22_LINK_KINDS, network, economy,
    stellar: economy.stellar,
    participants: mega22Participants(state, now),
    nodes: postPlanetaryNodes(state, now)
      .map((n) => ({ id: n.id, name: n.name, distance: n.distance })),
    legacy: [...mg.legacy].reverse(),
    npc: npcMega22(state, now),
    report: mega22Report(state, now),
    series: [...mg.series].reverse().slice(0, 24),
    history: [...mg.history].reverse().slice(0, 40),
    counters: { ...mg.counters }, finance: { ...mg.finance },
    serviceLevels: MEGA22_SERVICE_LEVELS, tips, limits: MEGA22_LIMITS };
}
