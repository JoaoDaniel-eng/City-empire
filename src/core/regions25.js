// City Empire — Fase 25: civilizações de escala cósmica e grandes
// estruturas (cliente offline determinístico). CAMADA REGIONAL/DE REDE
// sobre o que já existe — nenhum catálogo novo de estruturas gigantes:
// regiões cósmicas administráveis agrupam sistemas/colônias/habitats/
// megaconstruções das Fases 13/14/20/21/22; redes de energia regionais
// com reservas estratégicas e gargalos por região; projetos de rede em
// etapas (mineração/comunicação/corredores); upgrades e impacto
// ambiental das estruturas existentes; redes de habitats interligados;
// comércio entre regiões com conservação; risco financeiro de projeto
// caro ligado à dívida existente; painel consolidado de megaprojetos
// (F14+F22+rede). Progressão estrutura → rede → região, com
// consequências reais e tetos. Agregado por dia simulado; offline no
// teto de 8h; migração apenas aditiva (state.regions25, _v25);
// jogador no controle; nada destrói progresso. ~Zero jogadores reais:
// cooperação/comércio entre jogadores é autoritativa no servidor
// /api/regions25 com escrow/idempotência; civilizações simuladas são
// rotuladas e seguem os mesmos tetos.
import { addLedger } from './sim.js';
import { ensureWorld, worldRecordHistory, NPC_CIVILIZATIONS }
  from './world.js';
import { ensureSpace } from './space.js';
import {
  ensureCosmos, cosmosUnlocked, civilizationClassification,
  energyBalance, cosmosResource, MEGASTRUCTURES, megastructure,
  setMegaprojectStatus, reorderMegaproject,
} from './cosmos.js';
import { ensureExpansion, EXP20_REGIONS, exp20Region }
  from './expansion.js';
import { postPlanetaryStage, postPlanetaryNodes }
  from './postplanetary.js';
import {
  ensureMega22, mega22Def, setMega22ProjectStatus,
} from './megastructures.js';
import { ensureCivilizations } from './civilizations.js';

const clamp25 = (v, lo, hi) => Math.max(lo, Math.min(hi,
  Number.isFinite(v) ? v : lo));
const num25 = (v, f = 0) => (typeof v === 'number'
  && Number.isFinite(v) ? v : f);
const round25 = (v) => Math.round(v * 100) / 100;
function hash25(text) {
  let h = 2166136261; const s = String(text || '');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i); h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967296;
}

export const REG25_LIMITS = { regions: 9, projectsActive: 6,
  builtNetworks: 12, habitatNetworks: 12, contracts: 16,
  upgradeMax: 3, reserveCap: 200000, stockCap: 100000,
  history: 140, series: 60, tradeQtyDay: 50 };
export const REG25_HONESTY = 'A Fase 25 não cria estruturas '
  + 'gigantes novas: é a camada regional/de rede sobre as '
  + 'megaconstruções das Fases 14 e 22, as regiões da Fase 20 e os '
  + 'nós pós-planetários da Fase 21. Energia regional tem produção, '
  + 'consumo, perdas, reservas estratégicas e crise de abastecimento '
  + 'limitada (fator mínimo 0,4, sem colapso nem energia infinita). '
  + 'Comércio inter-regional conserva recursos (estoque regional ↔ '
  + 'global) e a margem é eficiência de alocação com teto, menos '
  + 'logística e taxa declarada. Outras civilizações são simuladas e '
  + 'rotuladas sob os mesmos tetos (~zero jogadores reais hoje); '
  + 'cooperação entre jogadores reais é validada no servidor com '
  + 'escrow. Nada destrói progresso.';
export const REG25_CANCEL_RULE = 'Regra de suspensão/cancelamento '
  + '(exibida antes): suspender projeto de rede preserva o progresso '
  + 'e cobra 10% da manutenção diária como custo administrativo; '
  + 'retomar é grátis. Cancelar devolve 90% do escrow ainda não '
  + 'gasto (10% administrativo declarado) e os materiais da etapa '
  + 'atual na fração ainda não construída; moedas de etapas '
  + 'concluídas/em obra não voltam. Contratos comerciais podem ser '
  + 'encerrados a qualquer momento sem multa; estoques regionais '
  + 'continuam seus e podem voltar ao estoque global.';
export const REG25_FOCI = {
  equilibrio: { name: '⚖️ Equilíbrio', desc: 'Sem bônus nem penalidade regional.' },
  energia: { name: '⚡ Energia', desc: 'Perdas −30%, reserva carrega +50%; comércio −10%.' },
  comercio: { name: '💰 Comércio', desc: 'Margem comercial +25%; impacto ambiental +10%.' },
  ciencia: { name: '🔬 Ciência', desc: 'Ciência regional +30%; manutenção +10%.' },
  habitat: { name: '🏝️ Habitats', desc: 'Satisfação regional +8; receita −10%.' },
  industria: { name: '🏭 Indústria', desc: 'Produção de recursos +25%; impacto ambiental +25%.' },
  sustentabilidade: { name: '🌿 Sustentabilidade', desc: 'Impacto ambiental −50%; receita −10%.' },
};
// Projetos DE REDE (infraestrutura entre estruturas/regiões) — não são
// estruturas gigantes novas; ligam e potencializam as existentes.
export const REG25_NETWORK_PROJECTS = [
  { id: 'rede_energia_regional', name: '⚡ Rede de energia regional',
    stageMin: 2, classMin: 3, coins: 6000000, stages: 5, stageDays: 40,
    materials: { energeticos: 220, componentes: 180 },
    upkeepDay: 22000, labor: 5000,
    benefit: 'Perdas de distribuição da região −40% e capacidade de reserva +50% por rede concluída (teto).',
    risk: 'Sincronização de rede e manutenção distribuída.' },
  { id: 'rede_mineracao_espacial', name: '⛏️ Rede de mineração espacial',
    stageMin: 2, classMin: 3, coins: 7000000, stages: 6, stageDays: 45,
    materials: { construcao_espacial: 320, componentes: 160 },
    upkeepDay: 26000, labor: 7000, resourceDay: { minerais_raros: 2 },
    inputDay: { energeticos: 1 },
    benefit: 'Minerais raros ao estoque regional consumindo energéticos (conservação: saída menor em valor).',
    risk: 'Veios finitos e logística de extração.' },
  { id: 'rede_comunicacao_avancada', name: '📡 Rede de comunicação avançada',
    stageMin: 3, classMin: 4, coins: 8000000, stages: 5, stageDays: 40,
    materials: { componentes: 300, cientificos: 120 },
    upkeepDay: 24000, labor: 4500, scienceDay: 18,
    benefit: 'Ciência diária e administração regional mais eficiente (latência menor).',
    risk: 'Equipes especializadas e calibração.' },
  { id: 'corredor_transporte', name: '🧭 Corredor de transporte interestelar',
    stageMin: 3, classMin: 4, coins: 10000000, stages: 6, stageDays: 50,
    materials: { construcao_espacial: 420, energeticos: 180 },
    upkeepDay: 30000, labor: 8000,
    benefit: 'Custo logístico do comércio da região −50% e capacidade comercial +50% (teto).',
    risk: 'Tráfego, gargalos e abastecimento do corredor.' },
  { id: 'rede_logistica_habitats', name: '🏝️ Rede logística de habitats',
    stageMin: 3, classMin: 4, coins: 9000000, stages: 6, stageDays: 50,
    materials: { biologicos: 260, componentes: 220 },
    upkeepDay: 28000, labor: 9000,
    benefit: 'Satisfação dos habitats da região +10 e impacto ambiental −20%.',
    risk: 'Abastecimento contínuo de alimentos/água.' },
  { id: 'rede_abastecimento_estrategico',
    name: '📦 Rede de abastecimento estratégico',
    stageMin: 4, classMin: 5, coins: 14000000, stages: 8, stageDays: 55,
    materials: { construcao_espacial: 520, energeticos: 260,
      componentes: 260 },
    upkeepDay: 40000, labor: 11000,
    benefit: 'Reserva estratégica carrega 2× e crise de abastecimento perde metade do impacto.',
    risk: 'Estoques parados e custo de oportunidade.' },
];
export const reg25ProjectDef = (id) => REG25_NETWORK_PROJECTS
  .find((d) => d.id === id) || null;
const HABITAT_KINDS = new Set(['anel_orbital', 'cidade_orbital',
  'habitat_artificial', 'habitat_gigantesco', 'anel_habitacional']);
const ENV_FACTOR = { industria: 1.6, energia: 1.1, habitat: 0.7,
  pesquisa: 0.8, rede: 0.9, logistica: 1.0 };

export const REG25_REGION_DEFS = [
  { id: 'origem', name: '🏠 Região de Origem', kind: 'sistema natal',
    resource: 'componentes', distance: 0,
    traits: 'Planeta natal, colônias próximas e estruturas orbitais.' },
  ...EXP20_REGIONS.map((r) => ({ id: r.id, name: r.name, kind: r.kind,
    resource: r.resource, distance: Math.round(
      Math.hypot(r.x - 50, r.y - 50)), traits: r.traits,
    systemId: r.systemId, econPotential: r.econPotential,
    sciencePotential: r.sciencePotential })),
];
export const reg25RegionDef = (id) => REG25_REGION_DEFS
  .find((r) => r.id === id) || null;

function defaultReg25(now) {
  return { v: 1, day: 0, hourCarry: 0, administered: {},
    assignments: {}, upgrades: {}, habitatNetworks: [], projects: [],
    builtNetworks: [], contracts: [], prestige: 0,
    finance: { costs: 0, revenue: 0, tradeMargin: 0, logistics: 0,
      fees: 0, maintenance: 0, riskCharges: 0 },
    counters: { regions: 0, projects: 0, networks: 0, upgrades: 0,
      habitatNetworks: 0, contracts: 0, tradeVolume: 0, crises: 0 },
    history: [], series: [], lastAt: now || 0 };
}
export function ensureReg25(state, now) {
  const clock = now || state.lastTick || 0;
  if (state.regions25 && state.regions25._v25 === 1) {
    return state.regions25;
  }
  const base = defaultReg25(clock);
  const raw = state.regions25 && typeof state.regions25 === 'object'
    ? state.regions25 : {};
  const rg = { ...base, ...raw };
  rg.day = clamp25(Math.floor(num25(raw.day)), 0, 365000);
  rg.hourCarry = clamp25(num25(raw.hourCarry), 0, 24);
  rg.prestige = clamp25(Math.floor(num25(raw.prestige)), 0, 1e9);
  rg.administered = {};
  for (const [id, rec] of Object.entries(
    raw.administered && typeof raw.administered === 'object'
      ? raw.administered : {}).slice(0, REG25_LIMITS.regions)) {
    if (!reg25RegionDef(id) || !rec || typeof rec !== 'object') continue;
    const stock = {};
    for (const [k, v] of Object.entries(
      rec.stock && typeof rec.stock === 'object' ? rec.stock : {})) {
      if (cosmosResource(k)) {
        stock[k] = clamp25(num25(v), 0, REG25_LIMITS.stockCap);
      }
    }
    rg.administered[id] = {
      focus: REG25_FOCI[rec.focus] ? rec.focus : 'equilibrio',
      reserveTarget: clamp25(num25(rec.reserveTarget, 5000), 0,
        REG25_LIMITS.reserveCap),
      reserve: clamp25(num25(rec.reserve), 0, REG25_LIMITS.reserveCap),
      priority: clamp25(Math.floor(num25(rec.priority, 5)), 1, 9),
      trade: rec.trade !== false,
      admin: String(rec.admin || 'Você').slice(0, 60),
      foundedDay: clamp25(Math.floor(num25(rec.foundedDay)), 0, 365000),
      stock, tradeBalance: clamp25(num25(rec.tradeBalance), -1e12, 1e12),
      crisisDays: clamp25(Math.floor(num25(rec.crisisDays)), 0, 1e6),
      envIndex: clamp25(num25(rec.envIndex, 80), 0, 100),
    };
  }
  rg.assignments = {};
  for (const [k, v] of Object.entries(
    raw.assignments && typeof raw.assignments === 'object'
      ? raw.assignments : {}).slice(0, 200)) {
    if (reg25RegionDef(v)) rg.assignments[String(k).slice(0, 90)] = v;
  }
  rg.upgrades = {};
  for (const [k, v] of Object.entries(
    raw.upgrades && typeof raw.upgrades === 'object'
      ? raw.upgrades : {}).slice(0, 200)) {
    rg.upgrades[String(k).slice(0, 90)] = clamp25(
      Math.floor(num25(v)), 0, REG25_LIMITS.upgradeMax);
  }
  rg.habitatNetworks = (Array.isArray(raw.habitatNetworks)
    ? raw.habitatNetworks : []).filter((n) => n
      && reg25RegionDef(n.regionId) && Array.isArray(n.members))
    .slice(0, REG25_LIMITS.habitatNetworks).map((n) => ({
      id: String(n.id || `habnet-${n.regionId}`).slice(0, 80),
      regionId: n.regionId,
      members: [...new Set(n.members.map(String))].slice(0, 12),
      level: clamp25(Math.floor(num25(n.level, 1)), 1, 3),
      createdDay: clamp25(Math.floor(num25(n.createdDay)), 0, 365000),
    })).filter((n) => n.members.length >= 2);
  const cleanProject = (p, built) => {
    const def = reg25ProjectDef(p && p.kind);
    if (!def || !reg25RegionDef(p.regionId)) return null;
    return { id: String(p.id || `rede25-${p.kind}`).slice(0, 80),
      kind: p.kind, regionId: p.regionId,
      status: built ? 'built'
        : (['planning', 'awaiting', 'active', 'suspended']
          .includes(p.status) ? p.status : 'planning'),
      stage: clamp25(Math.floor(num25(p.stage, 1)), 1, def.stages),
      progressDays: clamp25(num25(p.progressDays), 0, def.stageDays),
      escrow: clamp25(num25(p.escrow), 0, 1e13),
      spentCoins: clamp25(num25(p.spentCoins), 0, 1e13),
      priority: clamp25(Math.floor(num25(p.priority, 5)), 1, 9),
      admin: String(p.admin || 'Você').slice(0, 60),
      plannedDay: clamp25(Math.floor(num25(p.plannedDay)), 0, 365000),
      builtDay: clamp25(Math.floor(num25(p.builtDay)), 0, 365000),
      cumulativeNet: clamp25(num25(p.cumulativeNet), -1e13, 1e13) };
  };
  rg.projects = (Array.isArray(raw.projects) ? raw.projects : [])
    .map((p) => cleanProject(p, false)).filter(Boolean)
    .slice(0, REG25_LIMITS.projectsActive);
  rg.builtNetworks = (Array.isArray(raw.builtNetworks)
    ? raw.builtNetworks : []).map((p) => cleanProject(p, true))
    .filter(Boolean).slice(0, REG25_LIMITS.builtNetworks);
  rg.contracts = (Array.isArray(raw.contracts) ? raw.contracts : [])
    .filter((c) => c && reg25RegionDef(c.from) && reg25RegionDef(c.to)
      && c.from !== c.to && cosmosResource(c.resource))
    .slice(0, REG25_LIMITS.contracts).map((c) => ({
      id: String(c.id || `contrato25-${c.from}-${c.to}`).slice(0, 80),
      from: c.from, to: c.to, resource: c.resource,
      qtyDay: clamp25(num25(c.qtyDay, 5), 0.1,
        REG25_LIMITS.tradeQtyDay),
      status: c.status === 'paused' ? 'paused' : 'active',
      moved: clamp25(num25(c.moved), 0, 1e12),
      margin: clamp25(num25(c.margin), -1e12, 1e12),
      createdDay: clamp25(Math.floor(num25(c.createdDay)), 0, 365000),
    }));
  rg.finance = { ...base.finance, ...(raw.finance || {}) };
  for (const k of Object.keys(base.finance)) {
    rg.finance[k] = clamp25(num25(rg.finance[k]), 0, 1e15);
  }
  rg.counters = { ...base.counters, ...(raw.counters || {}) };
  for (const k of Object.keys(base.counters)) {
    rg.counters[k] = clamp25(Math.floor(num25(rg.counters[k])), 0, 1e9);
  }
  rg.history = (Array.isArray(raw.history) ? raw.history : [])
    .filter((h) => h && typeof h.title === 'string')
    .slice(-REG25_LIMITS.history).map((h) => ({
      day: clamp25(Math.floor(num25(h.day)), 0, 365000),
      category: String(h.category || 'regiao').slice(0, 30),
      title: h.title.slice(0, 200),
      body: String(h.body || '').slice(0, 500) }));
  rg.series = (Array.isArray(raw.series) ? raw.series : [])
    .filter((s) => s && typeof s === 'object')
    .slice(-REG25_LIMITS.series).map((s) => ({
      day: clamp25(Math.floor(num25(s.day)), 0, 365000),
      regions: clamp25(Math.floor(num25(s.regions)), 0, 20),
      reserve: clamp25(num25(s.reserve), 0, 1e9),
      netDay: clamp25(num25(s.netDay), -1e10, 1e10),
      crises: clamp25(Math.floor(num25(s.crises)), 0, 20) }));
  rg.lastAt = clamp25(num25(raw.lastAt), 0, 1e15);
  rg._v25 = 1;
  state.regions25 = rg;
  return rg;
}
function record25(rg, category, title, body) {
  rg.history.push({ day: rg.day, category,
    title: String(title).slice(0, 200),
    body: String(body || '').slice(0, 500) });
  if (rg.history.length > REG25_LIMITS.history) {
    rg.history.splice(0, rg.history.length - REG25_LIMITS.history);
  }
}
function spend25(state, amount, desc, now) {
  const cost = Math.round(amount);
  if (cost <= 0) return { ok: true, cost: 0 };
  if (state.coins < cost) {
    return { ok: false, error: `Moedas insuficientes (precisa 🪙 ${cost.toLocaleString('pt-BR')}).` };
  }
  state.coins -= cost;
  addLedger(state, 'regioes25', desc, -cost, 0, now);
  return { ok: true, cost };
}
function payMaterials25(state, materials, fraction = 1) {
  const co = ensureCosmos(state, state.lastTick || 0);
  const need = {};
  for (const [k, q] of Object.entries(materials || {})) {
    need[k] = Math.ceil(q * fraction);
    if ((co.resources[k] || 0) < need[k]) {
      return { ok: false, error: `Material insuficiente: ${k} (precisa ${need[k]}, tem ${Math.floor(co.resources[k] || 0)}).` };
    }
  }
  for (const [k, q] of Object.entries(need)) co.resources[k] -= q;
  return { ok: true, paid: need };
}
function refundMaterials25(state, materials, fraction) {
  const co = ensureCosmos(state, state.lastTick || 0);
  for (const [k, q] of Object.entries(materials || {})) {
    if (cosmosResource(k)) {
      co.resources[k] = Math.min(1e7, (co.resources[k] || 0)
        + Math.floor(q * fraction));
    }
  }
}

// ---------- presença e inventário de estruturas existentes ----------
export function reg25Presence(state, now) {
  const ex = ensureExpansion(state, now);
  const co = ensureCosmos(state, now);
  const out = {};
  for (const def of REG25_REGION_DEFS) {
    if (def.id === 'origem') {
      out[def.id] = { present: true, reasons: ['sistema natal'] };
      continue;
    }
    const reasons = [];
    const rec = ex.regions[def.id] || {};
    if (rec.charted) reasons.push('região cartografada (F20)');
    if ((rec.knowledge || 0) >= 40) reasons.push('conhecimento ≥ 40 (F20)');
    if (ex.territories.some((t) => t.regionId === def.id)) {
      reasons.push('território/colônia na região (F20)');
    }
    if (ex.hubs.some((h) => h.regionId === def.id)) {
      reasons.push('hub instalado (F20)');
    }
    if (ex.routes.some((r) => r.from === def.id || r.to === def.id)) {
      reasons.push('rota ligada (F20)');
    }
    if (def.systemId && co.distantColonies
      .some((c) => c.systemId === def.systemId)) {
      reasons.push('colônia distante no sistema (F14)');
    }
    out[def.id] = { present: reasons.length > 0, reasons };
  }
  return out;
}
export function reg25Structures(state, now) {
  const co = ensureCosmos(state, now);
  const mg = ensureMega22(state, now);
  const rg = ensureReg25(state, now);
  const out = [];
  for (const def of MEGASTRUCTURES) {
    const count = co.built[def.id] || 0;
    for (let i = 0; i < count; i++) {
      const key = `f14:${def.id}:${i}`;
      const level = rg.upgrades[key] || 0;
      out.push({ key, source: 'F14', kind: def.id, name: def.name,
        regionId: rg.assignments[key] || 'origem', level,
        habitat: HABITAT_KINDS.has(def.id),
        energyProd: ((def.effects && def.effects.energyProd) || 0)
          * (1 + 0.12 * level),
        energyUse: def.energyUse * (1 + 0.08 * level),
        revenueDay: ((def.effects && def.effects.revenueDay) || 0)
          * (1 + 0.12 * level),
        scienceDay: ((def.effects && def.effects.scienceDay) || 0)
          * (1 + 0.12 * level),
        upkeepDay: def.upkeepDay * (1 + 0.08 * level),
        staff: def.staff, capacity: def.capacity,
        popCapacity: (def.effects && def.effects.population) || 0,
        envImpact: round25(6 * (ENV_FACTOR[def.id.includes('industrial')
          ? 'industria' : HABITAT_KINDS.has(def.id) ? 'habitat'
            : def.id.includes('energia') ? 'energia' : 'rede'])
          * (1 - 0.1 * level)),
        upgradeCost: level >= REG25_LIMITS.upgradeMax ? null
          : Math.round(def.coins * 0.18 * (level + 1)) });
    }
  }
  for (const b of mg.built) {
    const def = mega22Def(b.kind);
    if (!def) continue;
    const key = `f22:${b.id}`;
    const level = rg.upgrades[key] || 0;
    const eff = clamp25(num25(b.efficiency, 0.9), 0.3, 1);
    out.push({ key, source: 'F22', kind: b.kind, name: b.name,
      regionId: rg.assignments[key] || 'origem', level,
      habitat: HABITAT_KINDS.has(b.kind),
      energyProd: def.energyProd * eff * (1 + 0.12 * level),
      energyUse: def.energyUse * (1 + 0.08 * level),
      revenueDay: def.revenueDay * eff * (1 + 0.12 * level),
      scienceDay: def.scienceDay * (1 + 0.12 * level),
      upkeepDay: def.upkeepDay * (1 + 0.08 * level),
      staff: Math.round(def.labor * (1 - def.automation)),
      capacity: def.capacity, popCapacity: def.popCapacity || 0,
      pop: b.pop || 0, satisfaction: b.satisfaction,
      envImpact: round25(10 * (ENV_FACTOR[def.kind] || 1)
        * (1 - 0.1 * level)),
      upgradeCost: level >= REG25_LIMITS.upgradeMax ? null
        : Math.round(def.coins * 0.12 * (level + 1)) });
  }
  return out;
}
function gate25(state, now) {
  const gate = cosmosUnlocked(state, now);
  if (!gate.ok) return gate;
  return { ok: true, rg: ensureReg25(state, now) };
}

// ---------- administração regional ----------
export function administerRegion25(state, regionId, opts = {}, now) {
  const gate = gate25(state, now);
  if (!gate.ok) return gate;
  const def = reg25RegionDef(regionId);
  if (!def) return { ok: false, error: 'Região cósmica desconhecida.' };
  const rg = gate.rg;
  if (rg.administered[regionId]) {
    return { ok: false, error: 'Região já administrada; ajuste foco/reserva/prioridade.' };
  }
  const presence = reg25Presence(state, now)[regionId];
  if (!presence.present) {
    return { ok: false, error: `Sem presença em ${def.name}: explore/cartografe (F20) ou funde território/hub antes de administrar.` };
  }
  const stage = postPlanetaryStage(state, now).index;
  if (regionId !== 'origem' && stage < 1) {
    return { ok: false, error: 'Administração de região distante exige estágio pós-planetário inicial (F21).' };
  }
  const cost = regionId === 'origem' ? 500000
    : 1000000 + def.distance * 20000;
  const paid = spend25(state, cost,
    `Administração regional: ${def.name}`, now);
  if (!paid.ok) return paid;
  rg.administered[regionId] = {
    focus: REG25_FOCI[opts.focus] ? opts.focus : 'equilibrio',
    reserveTarget: clamp25(num25(opts.reserveTarget, 5000), 0,
      REG25_LIMITS.reserveCap),
    reserve: 0, priority: clamp25(Math.floor(num25(opts.priority, 5)),
      1, 9),
    trade: opts.trade !== false, admin: 'Você',
    foundedDay: rg.day, stock: {}, tradeBalance: 0, crisisDays: 0,
    envIndex: 80,
  };
  rg.finance.costs += paid.cost;
  rg.counters.regions += 1;
  rg.prestige += 10;
  record25(rg, 'regiao', `Região administrada: ${def.name}`,
    `Presença: ${presence.reasons.join(', ')}. Foco ${REG25_FOCI[rg.administered[regionId].focus].name}; reserva estratégica alvo ${rg.administered[regionId].reserveTarget}.`);
  return { ok: true, region: rg.administered[regionId], cost: paid.cost };
}
export function configureRegion25(state, regionId, patch = {}, now) {
  const gate = gate25(state, now);
  if (!gate.ok) return gate;
  const rec = gate.rg.administered[regionId];
  if (!rec) return { ok: false, error: 'Região não administrada.' };
  if (patch.focus != null) {
    if (!REG25_FOCI[patch.focus]) {
      return { ok: false, error: 'Foco regional desconhecido.' };
    }
    rec.focus = patch.focus;
  }
  if (patch.reserveTarget != null) {
    rec.reserveTarget = clamp25(num25(patch.reserveTarget), 0,
      REG25_LIMITS.reserveCap);
  }
  if (patch.priority != null) {
    rec.priority = clamp25(Math.floor(num25(patch.priority)), 1, 9);
  }
  if (patch.trade != null) rec.trade = !!patch.trade;
  if (patch.admin != null) {
    rec.admin = String(patch.admin).trim().slice(0, 60) || 'Você';
  }
  return { ok: true, region: rec };
}
export function assignStructure25(state, key, regionId, now) {
  const gate = gate25(state, now);
  if (!gate.ok) return gate;
  if (!gate.rg.administered[regionId]) {
    return { ok: false, error: 'Administre a região antes de atribuir estruturas.' };
  }
  const structure = reg25Structures(state, now)
    .find((s) => s.key === key);
  if (!structure) return { ok: false, error: 'Estrutura não encontrada.' };
  gate.rg.assignments[key] = regionId;
  record25(gate.rg, 'regiao', `Estrutura atribuída: ${structure.name}`,
    `Agora conta para ${reg25RegionDef(regionId).name} (energia, economia e impacto ambiental regionais).`);
  return { ok: true, structure: { ...structure, regionId } };
}
export function upgradeStructure25(state, key, now) {
  const gate = gate25(state, now);
  if (!gate.ok) return gate;
  const structure = reg25Structures(state, now)
    .find((s) => s.key === key);
  if (!structure) return { ok: false, error: 'Estrutura não encontrada.' };
  if (structure.level >= REG25_LIMITS.upgradeMax) {
    return { ok: false, error: 'Upgrade máximo atingido para esta estrutura.' };
  }
  const def = structure.source === 'F14'
    ? megastructure(structure.kind) : mega22Def(structure.kind);
  const paid = spend25(state, structure.upgradeCost,
    `Upgrade ${structure.name} → nível ${structure.level + 1}`, now);
  if (!paid.ok) return paid;
  const mats = payMaterials25(state, def.materials,
    0.08 * (structure.level + 1));
  if (!mats.ok) {
    state.coins += paid.cost;
    return mats;
  }
  gate.rg.upgrades[key] = structure.level + 1;
  gate.rg.finance.costs += paid.cost;
  gate.rg.counters.upgrades += 1;
  record25(gate.rg, 'upgrade',
    `Upgrade: ${structure.name} nível ${structure.level + 1}`,
    'Produção/receita/ciência +12% por nível, manutenção/energia +8%, impacto ambiental −10% (declarado).');
  return { ok: true, level: structure.level + 1, cost: paid.cost };
}

// ---------- redes de habitats interligados ----------
export function createHabitatNetwork25(state, regionId, memberKeys, now) {
  const gate = gate25(state, now);
  if (!gate.ok) return gate;
  const rg = gate.rg;
  if (!rg.administered[regionId]) {
    return { ok: false, error: 'Administre a região antes de interligar habitats.' };
  }
  if (rg.habitatNetworks.length >= REG25_LIMITS.habitatNetworks) {
    return { ok: false, error: 'Limite de redes de habitats atingido.' };
  }
  const structures = reg25Structures(state, now);
  const members = [...new Set((Array.isArray(memberKeys)
    ? memberKeys : []).map(String))].filter((key) => {
    const s = structures.find((x) => x.key === key);
    return s && s.habitat && s.regionId === regionId;
  });
  if (members.length < 2) {
    return { ok: false, error: 'Rede de habitats exige ao menos 2 habitats existentes atribuídos à região.' };
  }
  if (rg.habitatNetworks.some((n) => n.members
    .some((m) => members.includes(m)))) {
    return { ok: false, error: 'Habitat já pertence a uma rede interligada.' };
  }
  const cost = 1500000 + members.length * 400000;
  const paid = spend25(state, cost,
    `Rede de habitats: ${reg25RegionDef(regionId).name}`, now);
  if (!paid.ok) return paid;
  const network = { id: `habnet25-${rg.day}-${rg.counters.habitatNetworks}`,
    regionId, members, level: 1, createdDay: rg.day };
  rg.habitatNetworks.push(network);
  rg.finance.costs += paid.cost;
  rg.counters.habitatNetworks += 1;
  rg.prestige += 8;
  record25(rg, 'habitat', 'Rede de habitats interligados',
    `${members.length} habitats ligados em ${reg25RegionDef(regionId).name}: satisfação e abastecimento compartilhados, impacto ambiental menor.`);
  return { ok: true, network, cost: paid.cost };
}
export function upgradeHabitatNetwork25(state, networkId, now) {
  const gate = gate25(state, now);
  if (!gate.ok) return gate;
  const network = gate.rg.habitatNetworks
    .find((n) => n.id === networkId);
  if (!network) return { ok: false, error: 'Rede de habitats não encontrada.' };
  if (network.level >= 3) {
    return { ok: false, error: 'Rede de habitats no nível máximo.' };
  }
  const cost = 2000000 * network.level;
  const paid = spend25(state, cost, 'Upgrade de rede de habitats', now);
  if (!paid.ok) return paid;
  network.level += 1;
  gate.rg.finance.costs += paid.cost;
  return { ok: true, network, cost: paid.cost };
}

// ---------- energia regional, reservas e gargalos ----------
function builtNetworksIn(rg, regionId, kind) {
  return rg.builtNetworks.filter((n) => n.regionId === regionId
    && (!kind || n.kind === kind)).length;
}
export function reg25RegionReport(state, regionId, now) {
  const rg = ensureReg25(state, now);
  const def = reg25RegionDef(regionId);
  const rec = rg.administered[regionId] || null;
  const structures = reg25Structures(state, now)
    .filter((s) => s.regionId === regionId);
  const ex = ensureExpansion(state, now);
  const co = ensureCosmos(state, now);
  const focus = rec ? rec.focus : 'equilibrio';
  let production = structures.reduce((s, x) => s + x.energyProd, 0);
  if (regionId === 'origem') {
    // Fontes planetárias/orbitais F14 contam na origem (sem duplicar
    // estruturas: energyBalance já soma estruturas; aqui só a base).
    const bal = energyBalance(state, co);
    production += Math.max(0, bal.production
      - reg25Structures(state, now)
        .reduce((s, x) => s + x.energyProd, 0));
  }
  let consumption = structures.reduce((s, x) => s + x.energyUse, 0)
    + ex.hubs.filter((h) => h.regionId === regionId)
      .reduce((s, h) => s + 6 * (h.level || 1), 0)
    + ex.routes.filter((r) => r.from === regionId || r.to === regionId)
      .length * 4
    + ex.territories.filter((t) => t.regionId === regionId)
      .reduce((s, t) => s + 10 + (t.pop || 0) / 500, 0)
    + rg.projects.filter((p) => p.regionId === regionId
      && p.status === 'active').length * 60
    + rg.habitatNetworks.filter((n) => n.regionId === regionId)
      .reduce((s, n) => s + 25 * n.level, 0);
  let lossRate = clamp25(0.04 + def.distance * 0.0015, 0.02, 0.22);
  if (focus === 'energia') lossRate *= 0.7;
  lossRate *= Math.pow(0.6,
    Math.min(2, builtNetworksIn(rg, regionId, 'rede_energia_regional')));
  const losses = production * lossRate;
  const delivered = Math.max(0, production - losses);
  const reserveCap = Math.min(REG25_LIMITS.reserveCap,
    (rec ? rec.reserveTarget : 0)
    * (1 + 0.5 * Math.min(2,
      builtNetworksIn(rg, regionId, 'rede_energia_regional'))));
  const surplus = delivered - consumption;
  const bottleneck = !rec ? 'região não administrada'
    : surplus < 0 && (rec.reserve || 0) <= 0
      ? 'déficit sem reserva estratégica'
      : surplus < 0 ? 'déficit coberto pela reserva'
        : lossRate > 0.12 ? 'perdas de distribuição altas'
          : consumption > delivered * 0.9 ? 'margem energética estreita'
            : 'sem gargalo crítico';
  const crisisFactor = surplus >= 0 ? 1
    : clamp25(1 + surplus / Math.max(1, consumption)
      * (builtNetworksIn(rg, regionId,
        'rede_abastecimento_estrategico') ? 0.5 : 1), 0.4, 1);
  const envImpact = structures.reduce((s, x) => s + x.envImpact, 0)
    * (focus === 'sustentabilidade' ? 0.5
      : focus === 'industria' ? 1.25 : focus === 'comercio' ? 1.1 : 1)
    * Math.pow(0.9, rg.habitatNetworks
      .filter((n) => n.regionId === regionId)
      .reduce((s, n) => s + n.level, 0))
    * Math.pow(0.8, Math.min(2,
      builtNetworksIn(rg, regionId, 'rede_logistica_habitats')));
  const revenueDay = structures.reduce((s, x) => s + x.revenueDay, 0)
    * crisisFactor * (focus === 'habitat'
      || focus === 'sustentabilidade' ? 0.9 : 1);
  const scienceDay = structures.reduce((s, x) => s + x.scienceDay, 0)
    * (focus === 'ciencia' ? 1.3 : 1)
    + builtNetworksIn(rg, regionId, 'rede_comunicacao_avancada') * 18;
  const upkeepDay = structures.reduce((s, x) => s + x.upkeepDay, 0)
    * (focus === 'ciencia' ? 1.1 : 1)
    + rg.builtNetworks.filter((n) => n.regionId === regionId)
      .reduce((s, n) => s + reg25ProjectDef(n.kind).upkeepDay, 0)
    + rg.habitatNetworks.filter((n) => n.regionId === regionId)
      .reduce((s, n) => s + 12000 * n.level, 0);
  const nodes = postPlanetaryNodes(state, now);
  const pop = regionId === 'origem'
    ? nodes.filter((n) => n.kind === 'origem')
      .reduce((s, n) => s + n.pop, 0)
      + structures.reduce((s, x) => s + (x.pop || 0), 0)
    : ex.territories.filter((t) => t.regionId === regionId)
      .reduce((s, t) => s + (t.pop || 0), 0)
      + structures.reduce((s, x) => s + (x.pop || 0), 0);
  return { id: regionId, def, administered: !!rec, config: rec,
    presence: reg25Presence(state, now)[regionId],
    structures, structureCount: structures.length,
    habitats: structures.filter((s) => s.habitat).length,
    population: Math.round(pop),
    jobs: structures.reduce((s, x) => s + x.staff, 0),
    energy: { production: round25(production),
      consumption: round25(consumption), losses: round25(losses),
      lossRate: round25(lossRate), delivered: round25(delivered),
      surplus: round25(surplus), reserve: rec ? rec.reserve : 0,
      reserveTarget: rec ? rec.reserveTarget : 0,
      reserveCap: round25(reserveCap), bottleneck, crisisFactor },
    envImpact: round25(envImpact),
    envIndex: rec ? rec.envIndex : null,
    revenueDay: round25(revenueDay), scienceDay: round25(scienceDay),
    upkeepDay: round25(upkeepDay),
    netDay: round25(revenueDay - upkeepDay),
    stock: rec ? { ...rec.stock } : {},
    tradeBalance: rec ? rec.tradeBalance : 0,
    networks: rg.builtNetworks.filter((n) => n.regionId === regionId),
    habitatNetworks: rg.habitatNetworks
      .filter((n) => n.regionId === regionId) };
}

// ---------- projetos de rede ----------
export function reg25ProjectGate(state, kind, regionId, now) {
  const gate = gate25(state, now);
  if (!gate.ok) return gate;
  const def = reg25ProjectDef(kind);
  if (!def) return { ok: false, error: 'Projeto de rede desconhecido.' };
  if (!gate.rg.administered[regionId]) {
    return { ok: false, error: 'Administre a região antes de projetar a rede.' };
  }
  const stage = postPlanetaryStage(state, now).index;
  if (stage < def.stageMin) {
    return { ok: false, error: `${def.name} exige estágio pós-planetário ${def.stageMin} (você está no ${stage}).` };
  }
  const cls = civilizationClassification(state, now);
  if (cls.index < def.classMin) {
    return { ok: false, error: `${def.name} exige classificação cósmica ${def.classMin} (você está em ${cls.index}).` };
  }
  const same = gate.rg.builtNetworks
    .filter((n) => n.kind === kind && n.regionId === regionId).length
    + gate.rg.projects.filter((p) => p.kind === kind
      && p.regionId === regionId).length;
  if (same >= 2) {
    return { ok: false, error: 'Teto de 2 redes iguais por região (retorno decrescente declarado).' };
  }
  if (gate.rg.projects.length >= REG25_LIMITS.projectsActive) {
    return { ok: false, error: 'Limite de projetos de rede ativos atingido.' };
  }
  return { ok: true, def, stage, classIndex: cls.index };
}
export function reg25Risk(state, futureCost, now) {
  const rg = ensureReg25(state, now);
  const committed = rg.projects.reduce((s, p) => {
    const def = reg25ProjectDef(p.kind);
    return s + def.coins * (def.stages - p.stage + 1) / def.stages;
  }, 0) + (futureCost || 0);
  const treasury = Math.max(1, state.coins || 0);
  const debt = (state.debt && state.debt.principal) || 0;
  const ratio = committed / treasury;
  const score = clamp25(Math.round(ratio * 55
    + Math.min(30, debt / Math.max(1, treasury) * 30)
    + rg.projects.length * 4), 0, 100);
  return { score, committed: Math.round(committed),
    treasury: Math.round(treasury), debt: Math.round(debt),
    level: score >= 70 ? 'alto' : score >= 40 ? 'moderado' : 'baixo',
    requiresConfirm: score >= 70,
    note: 'Risco = compromissos futuros ÷ tesouro + dívida existente (F8). Projeto caro demais gera custo financeiro diário limitado enquanto o compromisso superar o tesouro; nunca confisca progresso.' };
}
export function planNetworkProject25(state, kind, regionId, opts = {}, now) {
  const gate = reg25ProjectGate(state, kind, regionId, now);
  if (!gate.ok) return gate;
  const rg = ensureReg25(state, now);
  const risk = reg25Risk(state, gate.def.coins, now);
  if (risk.requiresConfirm && !opts.confirmRisk) {
    return { ok: false, error: `Risco financeiro alto (${risk.score}/100): confirme explicitamente para planejar. ${risk.note}`, risk };
  }
  const project = { id: `rede25-${kind}-${rg.day}-${rg.counters.projects}`,
    kind, regionId, status: 'planning', stage: 1, progressDays: 0,
    escrow: 0, spentCoins: 0,
    priority: clamp25(Math.floor(num25(opts.priority, 5)), 1, 9),
    admin: String(opts.admin || 'Você').slice(0, 60),
    plannedDay: rg.day, builtDay: 0, cumulativeNet: 0 };
  rg.projects.push(project);
  rg.counters.projects += 1;
  record25(rg, 'rede', `Projeto de rede: ${gate.def.name}`,
    `${reg25RegionDef(regionId).name}; ${gate.def.stages} etapas, risco financeiro ${risk.level} (${risk.score}/100). ${REG25_CANCEL_RULE}`);
  return { ok: true, project, risk };
}
export function contributeNetwork25(state, projectId, coins, now) {
  const gate = gate25(state, now);
  if (!gate.ok) return gate;
  const project = gate.rg.projects.find((p) => p.id === projectId);
  if (!project) return { ok: false, error: 'Projeto de rede não encontrado.' };
  const amount = clamp25(Math.round(num25(coins)), 0, 1e12);
  if (amount <= 0) return { ok: false, error: 'Contribuição inválida.' };
  const paid = spend25(state, amount, 'Escrow de projeto de rede', now);
  if (!paid.ok) return paid;
  project.escrow += paid.cost;
  gate.rg.finance.costs += paid.cost;
  return { ok: true, project, cost: paid.cost };
}
export function fundNetworkStage25(state, projectId, now) {
  const gate = gate25(state, now);
  if (!gate.ok) return gate;
  const project = gate.rg.projects.find((p) => p.id === projectId);
  if (!project) return { ok: false, error: 'Projeto de rede não encontrado.' };
  if (project.status === 'active') {
    return { ok: false, error: 'Etapa já financiada e em obra.' };
  }
  if (project.status === 'suspended') {
    return { ok: false, error: 'Projeto suspenso: retome antes de financiar.' };
  }
  const def = reg25ProjectDef(project.kind);
  const stageCoins = Math.round(def.coins / def.stages);
  const fromEscrow = Math.min(project.escrow, stageCoins);
  const due = stageCoins - fromEscrow;
  const mats = payMaterials25(state, def.materials, 1 / def.stages);
  if (!mats.ok) return mats;
  const paid = spend25(state, due,
    `Etapa ${project.stage}: ${def.name}`, now);
  if (!paid.ok) {
    refundMaterials25(state, def.materials, 1 / def.stages);
    return paid;
  }
  project.escrow -= fromEscrow;
  project.spentCoins += stageCoins;
  project.status = 'active';
  project.progressDays = 0;
  gate.rg.finance.costs += paid.cost;
  return { ok: true, project, cost: paid.cost, fromEscrow };
}
export function setNetworkProjectStatus25(state, projectId, action, now) {
  const gate = gate25(state, now);
  if (!gate.ok) return gate;
  const rg = gate.rg;
  const project = rg.projects.find((p) => p.id === projectId);
  if (!project) return { ok: false, error: 'Projeto de rede não encontrado.' };
  const def = reg25ProjectDef(project.kind);
  if (action === 'suspend') {
    if (project.status !== 'active') {
      return { ok: false, error: 'Só suspende etapa em obra.' };
    }
    project.status = 'suspended';
    return { ok: true, project };
  }
  if (action === 'resume') {
    if (project.status !== 'suspended') {
      return { ok: false, error: 'Projeto não está suspenso.' };
    }
    project.status = 'active';
    return { ok: true, project };
  }
  if (action === 'cancel') {
    const refund = Math.floor(project.escrow * 0.9);
    if (project.status === 'active' || project.status === 'suspended') {
      const remaining = 1 - project.progressDays / def.stageDays;
      refundMaterials25(state, def.materials, remaining / def.stages);
    }
    state.coins += refund;
    addLedger(state, 'regioes25',
      `Cancelamento de rede: ${def.name} (reembolso 90% do escrow)`,
      refund, 0, now);
    rg.projects = rg.projects.filter((p) => p.id !== projectId);
    record25(rg, 'rede', `Projeto cancelado: ${def.name}`,
      `Reembolso de escrow 🪙 ${refund.toLocaleString('pt-BR')} (regra exibida antes).`);
    return { ok: true, refund };
  }
  return { ok: false, error: 'Ação desconhecida (suspend/resume/cancel).' };
}
export function prioritizeProject25(state, source, projectId, priority, now) {
  const gate = gate25(state, now);
  if (!gate.ok) return gate;
  if (source === 'rede25') {
    const project = gate.rg.projects.find((p) => p.id === projectId);
    if (!project) return { ok: false, error: 'Projeto de rede não encontrado.' };
    project.priority = clamp25(Math.floor(num25(priority, 5)), 1, 9);
    return { ok: true, project };
  }
  if (source === 'f14') return reorderMegaproject(state, projectId,
    priority, now);
  if (source === 'f22') {
    const mg = ensureMega22(state, now);
    const project = mg.projects.find((p) => p.id === projectId);
    if (!project) return { ok: false, error: 'Projeto F22 não encontrado.' };
    project.priority = clamp25(Math.floor(num25(priority, 5)), 1, 9);
    return { ok: true, project };
  }
  return { ok: false, error: 'Fonte de projeto desconhecida.' };
}

// ---------- comércio inter-regional (conservação) ----------
export function moveRegionalStock25(state, regionId, resource, qty, dir, now) {
  const gate = gate25(state, now);
  if (!gate.ok) return gate;
  const rec = gate.rg.administered[regionId];
  if (!rec) return { ok: false, error: 'Região não administrada.' };
  if (!cosmosResource(resource)) {
    return { ok: false, error: 'Recurso cósmico desconhecido.' };
  }
  const amount = clamp25(num25(qty), 0, REG25_LIMITS.stockCap);
  if (amount <= 0) return { ok: false, error: 'Quantidade inválida.' };
  const co = ensureCosmos(state, now);
  if (dir === 'deposit') {
    if ((co.resources[resource] || 0) < amount) {
      return { ok: false, error: 'Estoque global insuficiente.' };
    }
    if ((rec.stock[resource] || 0) + amount > REG25_LIMITS.stockCap) {
      return { ok: false, error: 'Estoque regional no teto.' };
    }
    co.resources[resource] -= amount;
    rec.stock[resource] = (rec.stock[resource] || 0) + amount;
  } else if (dir === 'withdraw') {
    if ((rec.stock[resource] || 0) < amount) {
      return { ok: false, error: 'Estoque regional insuficiente.' };
    }
    rec.stock[resource] -= amount;
    co.resources[resource] = Math.min(1e7,
      (co.resources[resource] || 0) + amount);
  } else {
    return { ok: false, error: 'Direção inválida (deposit/withdraw).' };
  }
  return { ok: true, stock: { ...rec.stock },
    global: co.resources[resource] };
}
export function createTradeContract25(state, opts = {}, now) {
  const gate = gate25(state, now);
  if (!gate.ok) return gate;
  const rg = gate.rg;
  const { from, to, resource } = opts;
  if (!rg.administered[from] || !rg.administered[to] || from === to) {
    return { ok: false, error: 'Contrato exige duas regiões administradas distintas.' };
  }
  if (!cosmosResource(resource)) {
    return { ok: false, error: 'Recurso cósmico desconhecido.' };
  }
  if (!rg.administered[from].trade || !rg.administered[to].trade) {
    return { ok: false, error: 'Comércio desativado em uma das regiões.' };
  }
  if (rg.contracts.length >= REG25_LIMITS.contracts) {
    return { ok: false, error: 'Limite de contratos inter-regionais atingido.' };
  }
  const contract = { id: `contrato25-${rg.day}-${rg.counters.contracts}`,
    from, to, resource,
    qtyDay: clamp25(num25(opts.qtyDay, 5), 0.1,
      REG25_LIMITS.tradeQtyDay),
    status: 'active', moved: 0, margin: 0, createdDay: rg.day };
  rg.contracts.push(contract);
  rg.counters.contracts += 1;
  record25(rg, 'comercio', 'Contrato inter-regional',
    `${contract.qtyDay}/dia de ${resource}: ${reg25RegionDef(from).name} → ${reg25RegionDef(to).name}. Recurso conservado; margem por eficiência de alocação menos logística/taxa.`);
  return { ok: true, contract };
}
export function setTradeContract25(state, contractId, action, now) {
  const gate = gate25(state, now);
  if (!gate.ok) return gate;
  const rg = gate.rg;
  const contract = rg.contracts.find((c) => c.id === contractId);
  if (!contract) return { ok: false, error: 'Contrato não encontrado.' };
  if (action === 'pause') contract.status = 'paused';
  else if (action === 'resume') contract.status = 'active';
  else if (action === 'end') {
    rg.contracts = rg.contracts.filter((c) => c.id !== contractId);
    return { ok: true, ended: contractId };
  } else return { ok: false, error: 'Ação desconhecida.' };
  return { ok: true, contract };
}

// ---------- painel consolidado de megaprojetos ----------
export function reg25ConsolidatedProjects(state, now) {
  const rg = ensureReg25(state, now);
  const co = ensureCosmos(state, now);
  const mg = ensureMega22(state, now);
  const out = [];
  for (const p of co.megaprojects) {
    const def = megastructure(p.kind);
    const stageCoins = Math.round(def.coins / def.stages);
    const doneStages = p.stage - 1
      + (p.status === 'active' || p.status === 'suspended'
        ? clamp25(p.progressHours / def.stageHours, 0, 1) : 0);
    out.push({ source: 'f14', id: p.id, name: def.name,
      regionId: 'origem', status: p.status, priority: p.priority,
      pct: round25(doneStages / def.stages * 100),
      stage: p.stage, stages: def.stages,
      futureCost: stageCoins * (def.stages - p.stage
        + (p.status === 'awaiting' ? 1 : 0)),
      etaDays: Math.round((def.stages - doneStages)
        * def.stageHours / 24),
      expectedReturnDay: (def.effects && def.effects.revenueDay) || 0,
      responsible: 'Você', problems: p.status === 'suspended'
        ? 'suspenso pelo jogador' : p.status === 'awaiting'
          ? 'aguardando financiamento da etapa' : 'nenhum' });
  }
  for (const p of mg.projects) {
    const def = mega22Def(p.kind);
    const stageCoins = Math.round(def.coins / def.stages);
    const doneStages = p.stage - 1
      + (p.status === 'active' || p.status === 'suspended'
        ? clamp25(p.progressDays / def.stageDays, 0, 1) : 0);
    out.push({ source: 'f22', id: p.id, name: def.name,
      regionId: 'origem', status: p.status, priority: p.priority || 5,
      pct: round25(doneStages / def.stages * 100),
      stage: p.stage, stages: def.stages,
      futureCost: Math.max(0, stageCoins * (def.stages - p.stage
        + (p.status === 'planning' || p.status === 'awaiting' ? 1 : 0))
        - (p.escrow || 0)),
      etaDays: Math.round((def.stages - doneStages) * def.stageDays),
      expectedReturnDay: def.revenueDay, responsible: p.admin || 'Você',
      problems: p.status === 'suspended' ? 'suspenso pelo jogador'
        : p.status === 'planning' || p.status === 'awaiting'
          ? 'aguardando financiamento da etapa' : 'nenhum' });
  }
  for (const p of rg.projects) {
    const def = reg25ProjectDef(p.kind);
    const stageCoins = Math.round(def.coins / def.stages);
    const doneStages = p.stage - 1
      + (p.status === 'active' || p.status === 'suspended'
        ? clamp25(p.progressDays / def.stageDays, 0, 1) : 0);
    const risk = reg25Risk(state, 0, now);
    out.push({ source: 'rede25', id: p.id, name: def.name,
      regionId: p.regionId, status: p.status, priority: p.priority,
      pct: round25(doneStages / def.stages * 100),
      stage: p.stage, stages: def.stages,
      futureCost: Math.max(0, stageCoins * (def.stages - p.stage
        + (p.status === 'planning' || p.status === 'awaiting' ? 1 : 0))
        - p.escrow),
      etaDays: Math.round((def.stages - doneStages) * def.stageDays),
      expectedReturnDay: -def.upkeepDay, responsible: p.admin,
      problems: p.status === 'suspended' ? 'suspenso pelo jogador'
        : risk.score >= 70 ? `risco financeiro alto (${risk.score}/100)`
          : p.status === 'planning' ? 'aguardando financiamento' : 'nenhum' });
  }
  return out.sort((a, b) => b.priority - a.priority
    || a.etaDays - b.etaDays);
}
export function actConsolidatedProject25(state, source, projectId,
  action, now) {
  if (source === 'rede25') {
    return setNetworkProjectStatus25(state, projectId, action, now);
  }
  if (source === 'f14') return setMegaprojectStatus(state, projectId,
    action, now);
  if (source === 'f22') return setMega22ProjectStatus(state, projectId,
    action, now);
  return { ok: false, error: 'Fonte de projeto desconhecida.' };
}

// ---------- tick diário agregado ----------
function stepDay25(state, rg, now, lines) {
  rg.day += 1;
  const co = ensureCosmos(state, now);
  let netDay = 0;
  let crises = 0;
  // Projetos de rede: capacidade de obra compartilhada por prioridade.
  const active = rg.projects.filter((p) => p.status === 'active');
  const totalPriority = active.reduce((s, p) => s + p.priority, 0) || 1;
  for (const p of rg.projects) {
    const def = reg25ProjectDef(p.kind);
    if (p.status === 'suspended') {
      const charge = Math.min(state.coins,
        Math.round(def.upkeepDay * 0.1));
      state.coins -= charge;
      rg.finance.maintenance += charge;
      netDay -= charge;
      continue;
    }
    if (p.status !== 'active') continue;
    const share = active.length <= 1 ? 1
      : clamp25(0.4 + p.priority / totalPriority, 0.4, 1.2);
    p.progressDays += share;
    if (p.progressDays >= def.stageDays) {
      if (p.stage >= def.stages) {
        rg.projects = rg.projects.filter((x) => x.id !== p.id);
        rg.builtNetworks.push({ ...p, status: 'built',
          builtDay: rg.day, progressDays: 0 });
        if (rg.builtNetworks.length > REG25_LIMITS.builtNetworks) {
          rg.builtNetworks.splice(0,
            rg.builtNetworks.length - REG25_LIMITS.builtNetworks);
        }
        rg.counters.networks += 1;
        rg.prestige += 15;
        record25(rg, 'rede', `Rede concluída: ${def.name}`,
          `${reg25RegionDef(p.regionId).name}. ${def.benefit}`);
        lines.push(`🕸️ Rede concluída: ${def.name} em ${reg25RegionDef(p.regionId).name}.`);
        worldRecordHistory(state, 'megaprojeto',
          `Rede regional concluída: ${def.name}`,
          'Infraestrutura de rede da camada regional (Fase 25).');
      } else {
        p.stage += 1;
        p.progressDays = 0;
        p.status = 'awaiting';
        lines.push(`🚧 ${def.name}: etapa ${p.stage - 1} concluída; financie a etapa ${p.stage}.`);
      }
    }
  }
  // Regiões: energia/reserva/crise, ambiente, redes construídas.
  for (const regionId of Object.keys(rg.administered)) {
    const rec = rg.administered[regionId];
    const report = reg25RegionReport(state, regionId, now);
    const { surplus, reserveCap } = report.energy;
    if (surplus > 0) {
      const chargeRate = (rec.focus === 'energia' ? 0.75 : 0.5)
        * (builtNetworksIn(rg, regionId,
          'rede_abastecimento_estrategico') ? 2 : 1);
      rec.reserve = Math.min(reserveCap,
        rec.reserve + surplus * Math.min(1, chargeRate));
    } else if (surplus < 0) {
      const drawn = Math.min(rec.reserve, -surplus);
      rec.reserve -= drawn;
      if (-surplus - drawn > 0) {
        rec.crisisDays += 1;
        rg.counters.crises += 1;
        crises += 1;
        if (rec.crisisDays % 30 === 1) {
          record25(rg, 'energia',
            `Crise de abastecimento: ${report.def.name}`,
            `Déficit de ${Math.round(-surplus - drawn)}/dia após a reserva; operações regionais a ${Math.round(report.energy.crisisFactor * 100)}% (mínimo 40%, sem colapso). Gargalo: ${report.energy.bottleneck}.`);
          lines.push(`⚠️ Crise de energia em ${report.def.name}: operações a ${Math.round(report.energy.crisisFactor * 100)}%.`);
        }
      }
    }
    rec.envIndex = clamp25(rec.envIndex
      + clamp25(82 - report.envImpact - rec.envIndex, -0.4, 0.4)
      * 0.2, 0, 100);
    // Redes construídas: produção/consumo declarados e conservação.
    for (const net of rg.builtNetworks
      .filter((n) => n.regionId === regionId)) {
      const def = reg25ProjectDef(net.kind);
      const upkeep = Math.min(state.coins, def.upkeepDay);
      state.coins -= upkeep;
      rg.finance.maintenance += upkeep;
      netDay -= upkeep;
      net.cumulativeNet -= upkeep;
      if (def.resourceDay) {
        let ok = true;
        for (const [k, q] of Object.entries(def.inputDay || {})) {
          if ((rec.stock[k] || 0) < q) ok = false;
        }
        if (ok) {
          for (const [k, q] of Object.entries(def.inputDay || {})) {
            rec.stock[k] -= q;
          }
          const mult = rec.focus === 'industria' ? 1.25 : 1;
          for (const [k, q] of Object.entries(def.resourceDay)) {
            rec.stock[k] = Math.min(REG25_LIMITS.stockCap,
              (rec.stock[k] || 0) + q * mult
              * report.energy.crisisFactor);
          }
        }
      }
      if (def.scienceDay) {
        ensureWorld(state, now);
        state.world.science.points += def.scienceDay
          * report.energy.crisisFactor;
      }
    }
    // Margem regional das estruturas (eficiência de rede; a receita
    // base das estruturas já é creditada pelas camadas F14/F22 — aqui
    // só o ganho de coordenação regional, com teto, menos manutenção
    // de coordenação).
    const coordination = Math.min(60000,
      report.revenueDay * 0.04 * (0.5 + rec.priority / 10));
    const coordCost = Math.min(state.coins,
      2000 + report.structureCount * 800);
    state.coins += Math.round(coordination) - coordCost;
    rg.finance.revenue += Math.round(coordination);
    rg.finance.maintenance += coordCost;
    netDay += Math.round(coordination) - coordCost;
  }
  // Comércio inter-regional: recurso conservado, margem com teto.
  for (const contract of rg.contracts) {
    if (contract.status !== 'active') continue;
    const from = rg.administered[contract.from];
    const to = rg.administered[contract.to];
    if (!from || !to || !from.trade || !to.trade) continue;
    const capacityMult = 1 + 0.5 * Math.min(2,
      builtNetworksIn(rg, contract.from, 'corredor_transporte'));
    const qty = Math.min(contract.qtyDay * capacityMult,
      from.stock[contract.resource] || 0,
      REG25_LIMITS.stockCap - (to.stock[contract.resource] || 0));
    if (qty <= 0) continue;
    from.stock[contract.resource] -= qty;
    to.stock[contract.resource] = (to.stock[contract.resource] || 0)
      + qty;
    const res = cosmosResource(contract.resource);
    const price = res ? res.price : 100;
    const focusMult = (from.focus === 'comercio' ? 1.25 : 1)
      * (to.focus === 'comercio' ? 1.1 : 1)
      * (from.focus === 'energia' ? 0.9 : 1);
    const gross = Math.min(80000, qty * price * 0.12 * focusMult);
    const distance = Math.abs(reg25RegionDef(contract.from).distance
      - reg25RegionDef(contract.to).distance) + 10;
    const logistics = gross * clamp25(distance / 400, 0.05, 0.4)
      * Math.pow(0.5, Math.min(2,
        builtNetworksIn(rg, contract.from, 'corredor_transporte')));
    const fee = gross * 0.02;
    const margin = Math.round(gross - logistics - fee);
    state.coins += margin;
    from.tradeBalance += margin;
    to.tradeBalance -= Math.round(fee);
    contract.moved += qty;
    contract.margin += margin;
    rg.finance.tradeMargin += Math.max(0, margin);
    rg.finance.logistics += Math.round(logistics);
    rg.finance.fees += Math.round(fee);
    rg.counters.tradeVolume += Math.round(qty);
    netDay += margin;
  }
  // Risco financeiro: compromisso acima do tesouro custa juros
  // limitados (pressão, nunca confisco).
  const risk = reg25Risk(state, 0, now);
  if (risk.committed > risk.treasury && rg.projects.length) {
    const charge = Math.min(state.coins,
      Math.round((risk.committed - risk.treasury) * 0.0002), 50000);
    if (charge > 0) {
      state.coins -= charge;
      rg.finance.riskCharges += charge;
      netDay -= charge;
    }
  }
  if (rg.day % 30 === 0) {
    rg.series.push({ day: rg.day,
      regions: Object.keys(rg.administered).length,
      reserve: Math.round(Object.values(rg.administered)
        .reduce((s, r) => s + r.reserve, 0)),
      netDay: Math.round(netDay), crises });
    if (rg.series.length > REG25_LIMITS.series) {
      rg.series.splice(0, rg.series.length - REG25_LIMITS.series);
    }
  }
  return netDay;
}
export function reg25StepDays(state, days, now) {
  const rg = ensureReg25(state, now);
  const lines = [];
  const total = clamp25(Math.floor(num25(days)), 0, 3650);
  for (let i = 0; i < total; i++) stepDay25(state, rg, now, lines);
  return lines;
}
export function reg25EmpireTick(state, dtMin, now) {
  const rg = ensureReg25(state, now);
  rg.hourCarry += dtMin / 60;
  const days = Math.floor(rg.hourCarry / 24);
  if (days <= 0) return [];
  rg.hourCarry -= days * 24;
  return reg25StepDays(state, Math.min(days, 31), now);
}
export function reg25Offline(state, offlineResult, now) {
  const effMin = (offlineResult.effectiveMs / 60000)
    * 0.85;
  const days = Math.floor(effMin / 1440);
  if (days <= 0) return [];
  const lines = reg25StepDays(state, Math.min(days, 8), now);
  return lines.length ? lines
    : [`🕸️ Camada regional evoluiu ${Math.min(days, 8)} dia(s) offline (teto de 8h).`];
}
export function reg25Metric(state, metric, now) {
  const rg = ensureReg25(state, now);
  if (metric === 'reg25Regions') {
    return Object.keys(rg.administered).length;
  }
  if (metric === 'reg25Networks') return rg.counters.networks;
  if (metric === 'reg25Upgrades') return rg.counters.upgrades;
  if (metric === 'reg25HabitatNetworks') {
    return rg.counters.habitatNetworks;
  }
  if (metric === 'reg25Trade') return rg.counters.tradeVolume;
  if (metric === 'reg25Reserve') {
    return Math.round(Object.values(rg.administered)
      .reduce((s, r) => s + r.reserve, 0));
  }
  return 0;
}
export function npcReg25(state, now) {
  ensureCivilizations(state, now);
  const rg = ensureReg25(state, now);
  return NPC_CIVILIZATIONS.map((civ, i) => {
    const tech = 40 + hash25(`${civ.id}:tech`) * 55
      + Math.min(15, rg.day / 365);
    const regions = clamp25(Math.floor(tech / 22), 0, 6);
    const networks = clamp25(Math.floor(tech / 18) - 1, 0, 8);
    return { id: civ.id, name: civ.name, simulated: true,
      regions, networks,
      reserve: Math.round(regions * 4000
        * (0.6 + hash25(`${civ.id}:res`) * 0.8)),
      note: 'Civilização simulada rotulada, mesmos tetos regionais.' };
  });
}
export function reg25Report(state, now) {
  const rg = ensureReg25(state, now);
  const regions = REG25_REGION_DEFS
    .map((def) => reg25RegionReport(state, def.id, now));
  return { day: rg.day, prestige: rg.prestige,
    administered: regions.filter((r) => r.administered).length,
    structures: reg25Structures(state, now).length,
    networks: rg.builtNetworks.length,
    habitatNetworks: rg.habitatNetworks.length,
    contracts: rg.contracts.length,
    totalReserve: Math.round(regions
      .reduce((s, r) => s + r.energy.reserve, 0)),
    crises: regions.filter((r) => r.administered
      && r.energy.surplus < 0 && r.energy.reserve <= 0).length,
    finance: { ...rg.finance }, counters: { ...rg.counters },
    risk: reg25Risk(state, 0, now) };
}
export function reg25Panel(state, now) {
  const rg = ensureReg25(state, now);
  return { honesty: REG25_HONESTY, cancelRule: REG25_CANCEL_RULE,
    limits: REG25_LIMITS, foci: REG25_FOCI,
    networkProjects: REG25_NETWORK_PROJECTS.map((def) => ({ ...def })),
    regions: REG25_REGION_DEFS
      .map((def) => reg25RegionReport(state, def.id, now)),
    structures: reg25Structures(state, now),
    projects: rg.projects.map((p) => ({ ...p,
      def: reg25ProjectDef(p.kind) })),
    builtNetworks: rg.builtNetworks.map((p) => ({ ...p,
      def: reg25ProjectDef(p.kind) })),
    habitatNetworks: rg.habitatNetworks.map((n) => ({ ...n })),
    contracts: rg.contracts.map((c) => ({ ...c })),
    consolidated: reg25ConsolidatedProjects(state, now),
    report: reg25Report(state, now),
    npc: npcReg25(state, now),
    history: [...rg.history].slice(-30).reverse(),
    series: [...rg.series],
    stage: postPlanetaryStage(state, now),
    classification: civilizationClassification(state, now),
    gate: cosmosUnlocked(state, now) };
}
