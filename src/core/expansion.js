// City Empire — Fase 20: expansão cósmica integrada (cliente offline
// determinístico). Evolui as Fases 13/14 sem duplicar: agência, colônias
// extraterrestres, colônias distantes, rotas interestelares, recursos
// avançados, energia, classificação tecnológica, ciência e história
// existentes são a base. Aqui entram, sobre 8 sistemas novos do catálogo
// cósmico: regiões interestelares com características/oportunidades/
// limitações e gating (classificação/ciência/energia/infraestrutura),
// expedições avançadas (científica/econômica/diplomática/colonização)
// com risco abstrato limitado (atraso/custo com teto — nunca perda
// punitiva), descobertas astronômicas que desbloqueiam efeitos reais,
// territórios novos reusando a colônia distante da Fase 14, rede de
// transporte interestelar (hubs + rotas por tipo, distância afetando
// custo/tempo/capacidade/gargalo), cartografia cósmica (registrar,
// marcar rotas, comparar, compartilhar com privacidade/opt-in),
// competição regulada por oportunidades contra civilizações simuladas
// rotuladas (reivindicação, janela, mediação, administração
// compartilhada — sem conflito injusto nem roubo de progresso) e
// relatório de exploração. Agregado por dia simulado; offline no teto
// de 8h; migração apenas aditiva (state.expansion, _v20); jogador no
// controle (nada aqui decide estratégia sozinho nem gasta gemas).
// ~Zero jogadores reais: o compartilhamento/competição entre jogadores
// reais é autoritativo no servidor (/api/expansion); aqui, parceiras e
// concorrentes são simulados e rotulados.
import { addLedger } from './sim.js';
import { ensureWorld, worldRecordHistory } from './world.js';
import { ensureSpace } from './space.js';
import {
  ensureCosmos, cosmosUnlocked, civilizationClassification, energyBalance,
  starSystem, cosmosResource, foundDistantColony, COSMOS_PARTNERS,
} from './cosmos.js';

const clamp20 = (v, lo, hi) => Math.max(lo, Math.min(hi,
  Number.isFinite(v) ? v : lo));
const num20 = (v, fallback = 0) => (typeof v === 'number'
  && Number.isFinite(v) ? v : fallback);
const round20 = (v) => Math.round(v * 100) / 100;
function hash20(text) {
  let h = 2166136261; const s = String(text || '');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i); h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967296;
}

export const EXP20_LIMITS = { regions: 8, expeditionsActive: 6,
  hubs: 16, hubLevel: 3, routes: 24, history: 120, marks: 24,
  claims: 8, discoveries: 16 };
export const EXP20_HONESTY = 'Expansão cósmica por regras '
  + 'determinísticas, sem API paga: regiões/sistemas são ficção do jogo; '
  + 'concorrentes e parceiras marcados como simulados são simulados '
  + '(~zero jogadores reais hoje). Compartilhamento e competição entre '
  + 'jogadores reais são validados no servidor com privacidade/opt-in. '
  + 'Risco de expedição é abstrato e limitado (atraso/custo com teto): '
  + 'nada destrói colônia, território ou progresso.';

// ---------- regiões interestelares (sobre sistemas da Fase 14+) ----------
export const EXP20_REGIONS = [
  { id: 'corredor_comercial', name: '⚓ Corredor Comercial', kind: 'região interestelar',
    systemId: 'porto_corredor', x: 18, y: 48, resource: 'materiais_avancados',
    traits: 'Passagem natural entre rotas longas; tráfego constante.',
    opportunities: 'Rotas comerciais/passageiros mais rentáveis; hub logístico rende mais.',
    limitations: 'Concorrência simulada alta; gargalos frequentes sem hub.',
    scienceMin: 6, energyMin: 80, infraMin: 3, popCap: 60000,
    econPotential: 85, sciencePotential: 45, rival: 0 },
  { id: 'aglomerado_aurora', name: '🌅 Aglomerado Aurora', kind: 'aglomerado estelar',
    systemId: 'aurora_prime', x: 82, y: 44, resource: 'energeticos',
    traits: 'Estrelas jovens e brilhantes; radiação administrável.',
    opportunities: 'Recursos energéticos e coletores eficientes.',
    limitations: 'Manutenção de hubs +20% pela radiação (declarado).',
    scienceMin: 8, energyMin: 120, infraMin: 4, popCap: 80000,
    econPotential: 70, sciencePotential: 65, rival: 1 },
  { id: 'cinturao_forja', name: '🔥 Cinturão da Forja', kind: 'região de recursos raros',
    systemId: 'forja_distante', x: 12, y: 70, resource: 'minerais_raros',
    traits: 'Asteroides metálicos densos; gravidade irregular.',
    opportunities: 'Minerais raros para ligas e megaconstruções.',
    limitations: 'Habitabilidade baixa: colônia cresce devagar.',
    scienceMin: 8, energyMin: 100, infraMin: 4, popCap: 35000,
    econPotential: 90, sciencePotential: 40, rival: 2 },
  { id: 'nebulosa_serena', name: '🌫️ Nebulosa Serena', kind: 'nebulosa',
    systemId: 'serena_profunda', x: 88, y: 66, resource: 'cientificos',
    traits: 'Berçários estelares calmos; navegação lenta e segura.',
    opportunities: 'Materiais científicos e descobertas biológicas.',
    limitations: 'Rotas 30% mais lentas dentro da nebulosa (declarado).',
    scienceMin: 12, energyMin: 160, infraMin: 5, popCap: 50000,
    econPotential: 55, sciencePotential: 90, rival: 3 },
  { id: 'jardim_interestelar', name: '🌺 Jardim Interestelar', kind: 'condições especiais',
    systemId: 'jardim_orbital', x: 34, y: 86, resource: 'biologicos',
    traits: 'Ecossistemas artificiais estáveis em anel orbital.',
    opportunities: 'Biológicos, satisfação e turismo espacial.',
    limitations: 'Proteção ambiental limita rotas de recursos (capacidade −25%).',
    scienceMin: 12, energyMin: 150, infraMin: 5, popCap: 120000,
    econPotential: 65, sciencePotential: 70, rival: 4 },
  { id: 'vale_observatorio', name: '🔭 Vale do Observatório', kind: 'interesse científico',
    systemId: 'observatorio_longe', x: 66, y: 86, resource: 'cientificos',
    traits: 'Escuridão profunda, ideal p/ astronomia de fronteira.',
    opportunities: 'Ciência diária e descobertas que encurtam expedições.',
    limitations: 'Economia fraca: território depende de subsídio/rotas.',
    scienceMin: 14, energyMin: 180, infraMin: 6, popCap: 30000,
    econPotential: 35, sciencePotential: 100, rival: 5 },
  { id: 'oceano_mare_azul', name: '🌊 Oceano Maré Azul', kind: 'sistema habitável',
    systemId: 'mare_azul', x: 50, y: 94, resource: 'biologicos',
    traits: 'Mundo oceânico habitável com ilhas-estação.',
    opportunities: 'Maior capacidade populacional; turismo e biológicos.',
    limitations: 'Logística de superfície cara: manutenção de território +25%.',
    scienceMin: 14, energyMin: 200, infraMin: 6, popCap: 200000,
    econPotential: 80, sciencePotential: 60, rival: 0 },
  { id: 'fronteira_sinal', name: '📡 Fronteira do Sinal', kind: 'sistema desconhecido',
    systemId: 'sinal_sem_nome', x: 50, y: 4, resource: 'componentes',
    traits: 'Sinal regular não explicado; tudo é hipótese até explorar.',
    opportunities: 'Descobertas únicas e componentes de fronteira.',
    limitations: 'Exige classificação cósmica; risco de atraso maior (com teto).',
    scienceMin: 20, energyMin: 300, infraMin: 8, popCap: 40000,
    econPotential: 60, sciencePotential: 95, rival: 1 },
];
export const exp20Region = (id) => EXP20_REGIONS.find((r) => r.id === id) || null;

export const EXP20_EXPEDITIONS = {
  cientifica: { name: '🔬 Científica', team: 120, daysMult: 1, costMult: 1,
    materials: { cientificos: 4, energeticos: 8 },
    objective: 'Mapear fenômenos, planetas e recursos; gera ciência e conhecimento.',
    reward: 'Pontos de ciência + conhecimento da região + chance de descoberta.' },
  economica: { name: '💰 Econômica', team: 200, daysMult: 1.1, costMult: 1.2,
    materials: { energeticos: 10, componentes: 4 },
    objective: 'Prospectar e negociar rotas/recursos da região.',
    reward: 'Moedas de prospecção + recurso da região + conhecimento.' },
  diplomatica: { name: '🤝 Diplomática', team: 60, daysMult: 0.8, costMult: 0.8,
    materials: { biologicos: 4, energeticos: 6 },
    objective: 'Contatar civilizações simuladas interessadas e regular a competição.',
    reward: 'Prestígio, mediação facilitada e conhecimento compartilhado.' },
  colonizacao: { name: '🏙️ Colonização', team: 500, daysMult: 1.4, costMult: 1.8,
    materials: { construcao_espacial: 15, biologicos: 10, energeticos: 12 },
    objective: 'Preparar território: habitabilidade, logística e população inicial.',
    reward: 'Conhecimento alto + sistema explorado (libera colônia distante F14).' },
};
export const EXP20_HUBS = {
  logistico: { name: '🧭 Centro logístico', coins: 900000,
    materials: { construcao_espacial: 30, componentes: 20 },
    effect: 'Capacidade das rotas ligadas +50% por nível.' },
  conexao: { name: '🛰️ Estação de conexão', coins: 700000,
    materials: { construcao_espacial: 20, componentes: 25 },
    effect: 'Custo e tempo das rotas ligadas −20% por nível (com teto).' },
  abastecimento: { name: '⛽ Abastecimento', coins: 600000,
    materials: { energeticos: 30, componentes: 10 },
    effect: 'Expedições p/ a região −15% de custo/duração por nível.' },
  comunicacao: { name: '📡 Comunicação', coins: 650000,
    materials: { componentes: 30, cientificos: 6 },
    effect: 'Ciência diária e conhecimento da região crescem com o nível.' },
};
export const EXP20_ROUTE_KINDS = {
  comercial: { name: '💰 Comercial', desc: 'Receita de comércio menos custo de distância.' },
  passageiros: { name: '🧳 Passageiros', desc: 'Transfere população entre territórios (conservada) e turismo.' },
  recursos: { name: '⛏️ Recursos', desc: 'Move estoque do território p/ o recurso da região (conversão declarada).' },
  abastecimento: { name: '📦 Abastecimento', desc: 'Consome energéticos e sustenta satisfação/estoque do território.' },
  comunicacao: { name: '📡 Comunicação', desc: 'Ciência e conhecimento por dia, custo pequeno.' },
};
export const EXP20_CLAIM_MODES = {
  reivindicacao: { name: '📜 Reivindicação registrada',
    desc: 'Registra sua prioridade de exploração; a civilização simulada mantém sua fatia (nada é tomado).' },
  janela: { name: '🪟 Janela de exploração',
    desc: 'Janela temporária com bônus de expedição; compensação científica à rival simulada.' },
  mediacao: { name: '⚖️ Mediação',
    desc: 'Media a competição: prestígio e interesse rival menor, sem excluir ninguém.' },
  compartilhada: { name: '🤝 Administração compartilhada',
    desc: 'Divide custos/receitas com a rival simulada; capacidade de rotas maior.' },
};
// Descobertas por região: efeito real e verificável (flags checadas nas
// fórmulas de expedição/rota/hub/território/tick).
export const EXP20_DISCOVERIES = [
  { id: 'corrente_comercial', regionId: 'corredor_comercial', kind: 'fenômeno',
    name: '🌊 Corrente comercial estável', knowledge: 40,
    effect: 'Rotas comerciais +20% de receita.', unlock: 'routeRevenue' },
  { id: 'porto_natural', regionId: 'corredor_comercial', kind: 'estrutura natural',
    name: '⚓ Porto natural profundo', knowledge: 75,
    effect: 'Hubs no Corredor custam −25%.', unlock: 'hubDiscount' },
  { id: 'ventos_aurora', regionId: 'aglomerado_aurora', kind: 'fenômeno',
    name: '🌬️ Ventos de Aurora aproveitáveis', knowledge: 40,
    effect: 'Expedições −15% de duração.', unlock: 'expeditionSpeed' },
  { id: 'veio_energetico', regionId: 'aglomerado_aurora', kind: 'recurso',
    name: '🔋 Veio energético denso', knowledge: 75,
    effect: 'Territórios produzem +1 energético/dia.', unlock: 'energyYield' },
  { id: 'veio_raro', regionId: 'cinturao_forja', kind: 'recurso',
    name: '💎 Veio de minerais raros', knowledge: 40,
    effect: 'Rotas de recursos convertem 0,3 (em vez de 0,2).', unlock: 'resourceYield' },
  { id: 'liga_natural', regionId: 'cinturao_forja', kind: 'material',
    name: '🧱 Liga natural da Forja', knowledge: 75,
    effect: 'Colônias distantes −20% de materiais (via território).', unlock: 'colonyDiscount' },
  { id: 'bercario_sereno', regionId: 'nebulosa_serena', kind: 'fenômeno',
    name: '⭐ Berçário estelar sereno', knowledge: 40,
    effect: '+6 ciência/dia por território na nebulosa.', unlock: 'scienceYield' },
  { id: 'mundo_fertil', regionId: 'nebulosa_serena', kind: 'planeta habitável',
    name: '🪐 Mundo fértil da Serena', knowledge: 75,
    effect: 'Capacidade populacional dos territórios +30%.', unlock: 'popCap' },
  { id: 'ecossistema_anel', regionId: 'jardim_interestelar', kind: 'ecossistema',
    name: '🌺 Ecossistema do anel', knowledge: 40,
    effect: 'Satisfação dos territórios +0,05/dia.', unlock: 'satisfaction' },
  { id: 'sementes_fronteira', regionId: 'jardim_interestelar', kind: 'material biológico',
    name: '🌱 Sementes de fronteira', knowledge: 75,
    effect: '+1 biológico/dia por território.', unlock: 'bioYield' },
  { id: 'janela_escura', regionId: 'vale_observatorio', kind: 'fenômeno',
    name: '🔭 Janela escura perfeita', knowledge: 40,
    effect: 'Descobertas exigem −10 de conhecimento.', unlock: 'discoveryEase' },
  { id: 'mapa_profundo', regionId: 'vale_observatorio', kind: 'cartografia',
    name: '🗺️ Mapa profundo do Longe', knowledge: 75,
    effect: 'Cartografia registra conhecimento +20 (teto 100).', unlock: 'chartBonus' },
  { id: 'ilhas_estacao', regionId: 'oceano_mare_azul', kind: 'planeta habitável',
    name: '🏝️ Ilhas-estação habitáveis', knowledge: 40,
    effect: 'Capacidade populacional dos territórios +30%.', unlock: 'popCap' },
  { id: 'corrente_turistica', regionId: 'oceano_mare_azul', kind: 'fenômeno',
    name: '🧳 Corrente turística oceânica', knowledge: 75,
    effect: 'Rotas de passageiros +30% de receita.', unlock: 'passengerRevenue' },
  { id: 'sinal_decodificado', regionId: 'fronteira_sinal', kind: 'fenômeno',
    name: '📡 Sinal decodificado (ficção)', knowledge: 40,
    effect: 'Prestígio cósmico +100 e ciência +500 ao registrar.', unlock: 'signalPrestige' },
  { id: 'arquivo_ancestral', regionId: 'fronteira_sinal', kind: 'estrutura natural',
    name: '🏛️ Arquivo ancestral fictício', knowledge: 75,
    effect: 'Todas as expedições −10% de custo.', unlock: 'expeditionDiscount' },
];
export const exp20Discovery = (id) => EXP20_DISCOVERIES.find((d) => d.id === id) || null;

// ---------- estado persistido (aditivo no save v3: state.expansion) ----------
function defaultExpansion(now) {
  return {
    v: 1, day: 0, hourCarry: 0, regions: {}, expeditions: [],
    discoveries: [], hubs: [], routes: [], territories: [],
    claims: [], marks: [],
    cartography: { shareOptIn: false, sharedWith: [] },
    finance: { costs: 0, revenue: 0, expeditionRewards: 0,
      routeRevenue: 0, maintenance: 0 },
    counters: { expeditions: 0, discoveries: 0, colonies: 0, hubs: 0,
      routes: 0, shared: 0, mediations: 0, claims: 0, charted: 0 },
    history: [], lastAt: now || 0,
  };
}
function cleanRegion20(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  return {
    knowledge: clamp20(num20(r.knowledge), 0, 100),
    surveyed: !!r.surveyed, charted: !!r.charted,
    rivalInterest: clamp20(num20(r.rivalInterest, 40), 0, 100),
    shared: !!r.shared,
  };
}
export function ensureExpansion(state, now) {
  const clock = now || state.lastTick || 0;
  if (state.expansion && state.expansion._v20 === 1) return state.expansion;
  const base = defaultExpansion(clock);
  const raw = state.expansion && typeof state.expansion === 'object'
    ? state.expansion : {};
  const ex = { ...base, ...raw };
  ex.day = clamp20(Math.floor(num20(raw.day)), 0, 365000);
  ex.hourCarry = clamp20(num20(raw.hourCarry), 0, 24);
  ex.regions = {};
  for (const def of EXP20_REGIONS) {
    ex.regions[def.id] = cleanRegion20(raw.regions && raw.regions[def.id]);
    // Conhecimento do sistema cósmico (F14) alimenta a região e vice-versa.
    const sys = state.cosmos && state.cosmos.systems
      && state.cosmos.systems[def.systemId];
    if (sys && sys.explored) {
      ex.regions[def.id].knowledge = Math.max(
        ex.regions[def.id].knowledge, clamp20(num20(sys.knowledge, 60), 0, 100));
      ex.regions[def.id].surveyed = true;
    }
    if (ex.regions[def.id].knowledge >= 50) ex.regions[def.id].surveyed = true;
  }
  ex.expeditions = (Array.isArray(raw.expeditions) ? raw.expeditions : [])
    .filter((e) => e && exp20Region(e.regionId) && EXP20_EXPEDITIONS[e.kind])
    .slice(0, EXP20_LIMITS.expeditionsActive).map((e) => ({
      id: String(e.id || `exp-${e.regionId}-${e.startedDay || 0}`).slice(0, 60),
      regionId: e.regionId, kind: e.kind,
      team: clamp20(Math.floor(num20(e.team, EXP20_EXPEDITIONS[e.kind].team)), 1, 5000),
      daysLeft: clamp20(num20(e.daysLeft), 0, 10000),
      totalDays: clamp20(num20(e.totalDays, 30), 1, 10000),
      cost: clamp20(num20(e.cost), 0, 1e12),
      status: e.status === 'done' ? 'done' : 'active',
      delayDays: clamp20(num20(e.delayDays), 0, 1000),
      startedDay: clamp20(Math.floor(num20(e.startedDay)), 0, 365000),
    })).filter((e) => e.status === 'active');
  ex.discoveries = [...new Set((Array.isArray(raw.discoveries)
    ? raw.discoveries : []).filter((id) => exp20Discovery(id)))]
    .slice(0, EXP20_LIMITS.discoveries);
  ex.hubs = (Array.isArray(raw.hubs) ? raw.hubs : [])
    .filter((h) => h && exp20Region(h.regionId) && EXP20_HUBS[h.kind])
    .slice(0, EXP20_LIMITS.hubs).map((h) => ({
      id: String(h.id || `hub-${h.kind}-${h.regionId}`).slice(0, 60),
      regionId: h.regionId, kind: h.kind,
      level: clamp20(Math.floor(num20(h.level, 1)), 1, EXP20_LIMITS.hubLevel),
      builtDay: clamp20(Math.floor(num20(h.builtDay)), 0, 365000),
    }));
  ex.routes = (Array.isArray(raw.routes) ? raw.routes : [])
    .filter((r) => r && EXP20_ROUTE_KINDS[r.kind]
      && (r.from === 'origem' || exp20Region(r.from))
      && (r.to === 'origem' || exp20Region(r.to)) && r.from !== r.to)
    .slice(0, EXP20_LIMITS.routes).map((r) => ({
      id: String(r.id || `rota20-${r.from}-${r.to}`).slice(0, 70),
      from: r.from, to: r.to, kind: r.kind,
      capacity: clamp20(num20(r.capacity, 30), 1, 500),
      totalMoved: clamp20(num20(r.totalMoved), 0, 1e12),
      totalCost: clamp20(num20(r.totalCost), 0, 1e12),
      totalRevenue: clamp20(num20(r.totalRevenue), 0, 1e12),
      bottleneck: !!r.bottleneck, marked: !!r.marked,
      lastFlow: clamp20(num20(r.lastFlow), 0, 1e9),
    }));
  ex.territories = (Array.isArray(raw.territories) ? raw.territories : [])
    .filter((t) => t && exp20Region(t.regionId) && typeof t.colonyId === 'string')
    .slice(0, 10).map((t) => ({
      colonyId: t.colonyId.slice(0, 60), regionId: t.regionId,
      foundedDay: clamp20(Math.floor(num20(t.foundedDay)), 0, 365000),
    }));
  ex.claims = (Array.isArray(raw.claims) ? raw.claims : [])
    .filter((c) => c && exp20Region(c.regionId) && EXP20_CLAIM_MODES[c.mode])
    .slice(0, EXP20_LIMITS.claims).map((c) => ({
      id: String(c.id || `claim-${c.regionId}-${c.startedDay || 0}`).slice(0, 60),
      regionId: c.regionId, mode: c.mode,
      rival: String(c.rival || '').slice(0, 80),
      playerShare: clamp20(num20(c.playerShare, 50), 0, 90),
      rivalShare: clamp20(num20(c.rivalShare, 50), 10, 100),
      endsDay: clamp20(Math.floor(num20(c.endsDay)), 0, 365000),
      startedDay: clamp20(Math.floor(num20(c.startedDay)), 0, 365000),
      cost: clamp20(num20(c.cost), 0, 1e12),
    }));
  ex.marks = (Array.isArray(raw.marks) ? raw.marks : [])
    .filter((m) => m && exp20Region(m.regionId))
    .slice(0, EXP20_LIMITS.marks).map((m) => ({
      regionId: m.regionId,
      label: String(m.label || 'Marco cartográfico').slice(0, 60),
      day: clamp20(Math.floor(num20(m.day)), 0, 365000),
    }));
  ex.cartography = { shareOptIn: !!(raw.cartography
      && raw.cartography.shareOptIn),
    sharedWith: (Array.isArray(raw.cartography
      && raw.cartography.sharedWith) ? raw.cartography.sharedWith : [])
      .filter((p) => COSMOS_PARTNERS.includes(p)).slice(0, 6) };
  ex.finance = { ...base.finance, ...(raw.finance || {}) };
  for (const k of Object.keys(base.finance)) {
    ex.finance[k] = clamp20(num20(ex.finance[k]), 0, 1e12);
  }
  ex.counters = { ...base.counters, ...(raw.counters || {}) };
  for (const k of Object.keys(base.counters)) {
    ex.counters[k] = clamp20(num20(ex.counters[k]), 0, 1e12);
  }
  ex.history = (Array.isArray(raw.history) ? raw.history : [])
    .filter((h) => h && typeof h.title === 'string')
    .slice(-EXP20_LIMITS.history).map((h) => ({
      day: clamp20(Math.floor(num20(h.day)), 0, 365000),
      category: String(h.category || 'exploracao').slice(0, 30),
      title: h.title.slice(0, 200),
      body: String(h.body || '').slice(0, 500),
    }));
  ex.lastAt = num20(raw.lastAt, clock);
  ex._v20 = 1;
  state.expansion = ex;
  return ex;
}
function record20(ex, category, title, body) {
  ex.history.push({ day: ex.day, category,
    title: String(title).slice(0, 200), body: String(body || '').slice(0, 500) });
  if (ex.history.length > EXP20_LIMITS.history) {
    ex.history = ex.history.slice(-EXP20_LIMITS.history);
  }
}
const hasUnlock20 = (ex, unlock) => ex.discoveries
  .some((id) => exp20Discovery(id).unlock === unlock);
function infraScore20(state) {
  const co = ensureCosmos(state, state.lastTick || 0);
  const sp = ensureSpace(state, state.lastTick || 0);
  const ex = ensureExpansion(state, state.lastTick || 0);
  return Object.values(co.built).reduce((a, v) => a + v, 0)
    + sp.colonies.length + co.distantColonies.length + ex.hubs.length;
}
export function expansionGate(state, regionId, now) {
  const def = exp20Region(regionId);
  if (!def) return { ok: false, error: 'Região desconhecida.' };
  const gate = cosmosUnlocked(state, now);
  if (!gate.ok) return gate;
  const sys = starSystem(def.systemId);
  const cls = civilizationClassification(state, now);
  if (cls.index < sys.classMin) {
    return { ok: false, cls,
      error: `Requer classificação ${sys.classMin} p/ ${sys.name} (você: ${cls.current.name}, ${cls.score} pts).` };
  }
  ensureWorld(state, now);
  const scienceDone = (state.world.science.done || []).length;
  if (scienceDone < def.scienceMin) {
    return { ok: false, cls,
      error: `Requer ${def.scienceMin} projetos de ciência concluídos (você: ${scienceDone}).` };
  }
  const bal = energyBalance(state, ensureCosmos(state, now));
  if (bal.production < def.energyMin) {
    return { ok: false, cls,
      error: `Requer produção energética cósmica ≥ ${def.energyMin}/dia (você: ${Math.round(bal.production)}). Construa fontes na aba Cósmico.` };
  }
  const infra = infraScore20(state);
  if (infra < def.infraMin) {
    return { ok: false, cls,
      error: `Requer infraestrutura ≥ ${def.infraMin} (megaconstruções + colônias + hubs; você: ${infra}).` };
  }
  return { ok: true, cls, scienceDone, energyProduction: bal.production, infra };
}
function requireExpansion(state, regionId, now) {
  const gate = expansionGate(state, regionId, now);
  if (!gate.ok) return gate;
  return { ok: true, ex: ensureExpansion(state, now), gate };
}
function spend20(state, amount, desc, now) {
  const cost = Math.round(amount);
  if (cost <= 0) return { ok: true, cost: 0 };
  if (state.coins < cost) {
    return { ok: false,
      error: `Moedas insuficientes (precisa 🪙 ${cost.toLocaleString('pt-BR')}).` };
  }
  state.coins -= cost;
  addLedger(state, 'expansion', desc, -cost, 0, now);
  return { ok: true, cost };
}
function payMaterials20(state, materials) {
  const co = ensureCosmos(state, state.lastTick || 0);
  for (const [key, qty] of Object.entries(materials || {})) {
    if ((co.resources[key] || 0) < qty) {
      const label = cosmosResource(key) ? cosmosResource(key).name : key;
      return { ok: false,
        error: `Material insuficiente: ${label} (precisa ${qty}, tem ${Math.floor(co.resources[key] || 0)}). Converta na aba Cósmico.` };
    }
  }
  for (const [key, qty] of Object.entries(materials || {})) {
    co.resources[key] -= qty;
  }
  return { ok: true };
}
function refundMaterials20(state, materials) {
  const co = ensureCosmos(state, state.lastTick || 0);
  for (const [key, qty] of Object.entries(materials || {})) {
    co.resources[key] = Math.min(1e7, (co.resources[key] || 0) + qty);
  }
}
const rivalOf20 = (def) => COSMOS_PARTNERS[def.rival % COSMOS_PARTNERS.length];
function hubLevel20(ex, regionId, kind) {
  return ex.hubs.filter((h) => h.regionId === regionId
    && (!kind || h.kind === kind)).reduce((s, h) => s + h.level, 0);
}
function territoryOf20(state, ex, regionId) {
  const co = ensureCosmos(state, state.lastTick || 0);
  const def = exp20Region(regionId);
  const colony = co.distantColonies.find((c) => c.systemId === def.systemId);
  if (!colony) return null;
  const popCap = Math.round(def.popCap
    * (hasUnlock20(ex, 'popCap') ? 1.3 : 1));
  return { colony, regionId, popCap,
    environment: starSystem(def.systemId).habitability,
    econPotential: def.econPotential, sciencePotential: def.sciencePotential,
    logistics: clamp20(30 + hubLevel20(ex, regionId) * 12
      + ex.routes.filter((r) => r.from === regionId || r.to === regionId).length * 8, 0, 100),
    maintenanceDay: Math.round((300 + colony.pop * 0.4)
      * (regionId === 'oceano_mare_azul' ? 1.25 : 1)) };
}

// ---------- expedições avançadas ----------
export function expeditionQuote(state, regionId, kind, now) {
  const def = exp20Region(regionId);
  const kindDef = EXP20_EXPEDITIONS[kind];
  if (!def || !kindDef) return { ok: false, error: 'Região ou tipo desconhecido.' };
  const ex = ensureExpansion(state, now);
  const sys = starSystem(def.systemId);
  const supply = hubLevel20(ex, regionId, 'abastecimento');
  const windowClaim = ex.claims.some((c) => c.regionId === regionId
    && c.mode === 'janela' && c.endsDay > ex.day);
  let cost = sys.distance * 9000 * kindDef.costMult;
  if (hasUnlock20(ex, 'expeditionDiscount')) cost *= 0.9;
  cost *= Math.max(0.55, 1 - supply * 0.15);
  if (windowClaim) cost *= 0.9;
  let days = Math.ceil(sys.distance * 0.9 * kindDef.daysMult);
  if (hasUnlock20(ex, 'expeditionSpeed')) days = Math.ceil(days * 0.85);
  days = Math.ceil(days * Math.max(0.6, 1 - supply * 0.1));
  if (regionId === 'nebulosa_serena') days = Math.ceil(days * 1.3);
  // Risco abstrato limitado e determinístico: atraso de até 20% e custo
  // extra de até 10% descontado da recompensa (nunca perda punitiva).
  const roll = hash20(`${regionId}:${kind}:${ex.counters.expeditions}`);
  const riskCap = regionId === 'fronteira_sinal' ? 0.2 : 0.12;
  const delayDays = Math.floor(days * riskCap * roll);
  return { ok: true, region: def, kind, team: kindDef.team,
    objective: kindDef.objective, reward: kindDef.reward,
    materials: { ...kindDef.materials }, cost: Math.round(cost),
    days, delayDays, totalDays: days + delayDays,
    riskNote: `Risco abstrato limitado: atraso de até ${Math.ceil(days * riskCap)} dias e custo extra de até 10% da recompensa — nunca perda de equipe/colônia/progresso.`,
    gate: expansionGate(state, regionId, now) };
}
export function startExpedition20(state, regionId, kind, now) {
  const req = requireExpansion(state, regionId, now);
  if (!req.ok) return req;
  const { ex } = req;
  if (ex.expeditions.length >= EXP20_LIMITS.expeditionsActive) {
    return { ok: false, error: 'Limite de expedições simultâneas atingido.' };
  }
  if (ex.expeditions.some((e) => e.regionId === regionId && e.kind === kind)) {
    return { ok: false, error: 'Já há uma expedição deste tipo nesta região.' };
  }
  const quote = expeditionQuote(state, regionId, kind, now);
  const paid = payMaterials20(state, quote.materials);
  if (!paid.ok) return paid;
  const spent = spend20(state, quote.cost,
    `Expedição ${EXP20_EXPEDITIONS[kind].name}: ${quote.region.name}`, now);
  if (!spent.ok) { refundMaterials20(state, quote.materials); return spent; }
  const expedition = { id: `exp-${regionId}-${kind}-${ex.day}-${ex.counters.expeditions}`,
    regionId, kind, team: quote.team, daysLeft: quote.totalDays,
    totalDays: quote.totalDays, cost: spent.cost, status: 'active',
    delayDays: quote.delayDays, startedDay: ex.day };
  ex.expeditions.push(expedition);
  ex.counters.expeditions += 1;
  ex.finance.costs += spent.cost;
  record20(ex, 'expedicao',
    `Expedição ${EXP20_EXPEDITIONS[kind].name} p/ ${quote.region.name}`,
    `${quote.objective} Equipe agregada de ${quote.team}; ${quote.totalDays} dias. ${quote.riskNote}`);
  return { ok: true, expedition, quote };
}
function checkDiscoveries20(state, ex, regionId, now, lines) {
  const ease = hasUnlock20(ex, 'discoveryEase') ? 10 : 0;
  for (const def of EXP20_DISCOVERIES.filter((d) => d.regionId === regionId)) {
    if (ex.discoveries.includes(def.id)) continue;
    if (ex.regions[regionId].knowledge < def.knowledge - ease) continue;
    ex.discoveries.push(def.id);
    ex.counters.discoveries += 1;
    const co = ensureCosmos(state, now);
    co.counters.prestige += 25;
    if (def.unlock === 'signalPrestige') {
      co.counters.prestige += 100;
      ensureWorld(state, now);
      state.world.science.points = (state.world.science.points || 0) + 500;
    }
    record20(ex, 'descoberta', `Descoberta: ${def.name}`,
      `${def.kind} em ${exp20Region(regionId).name}. ${def.effect}`);
    worldRecordHistory(state, 'ciencia', `Descoberta astronômica: ${def.name}`,
      def.effect, now);
    lines.push(`🔭 Descoberta: ${def.name} — ${def.effect}`);
  }
}
function completeExpedition20(state, ex, expedition, now, lines) {
  const def = exp20Region(expedition.regionId);
  const sys = starSystem(def.systemId);
  const co = ensureCosmos(state, now);
  ensureWorld(state, now);
  const region = ex.regions[expedition.regionId];
  const knowledgeGain = expedition.kind === 'colonizacao' ? 65
    : expedition.kind === 'cientifica' ? 40
      : expedition.kind === 'diplomatica' ? 25 : 30;
  region.knowledge = clamp20(region.knowledge + knowledgeGain, 0, 100);
  if (region.knowledge >= 50) region.surveyed = true;
  // Sistema cósmico explorado (reusa F14: libera colônia distante).
  if (region.knowledge >= 60) {
    const current = co.systems[def.systemId];
    if (!current || !current.explored) {
      co.systems[def.systemId] = { explored: true,
        knowledge: Math.max(60, region.knowledge), exploringDaysLeft: 0 };
      co.counters.systemsExplored += 1;
      co.counters.prestige += 25;
    } else {
      current.knowledge = Math.max(current.knowledge, region.knowledge);
    }
  }
  let rewardCoins = 0;
  let science = 0;
  let resourceQty = 0;
  if (expedition.kind === 'cientifica') science = 120 + sys.distance * 2;
  if (expedition.kind === 'economica') {
    rewardCoins = Math.round(sys.distance * 6000);
    resourceQty = 12;
  }
  if (expedition.kind === 'diplomatica') {
    science = 40;
    co.counters.prestige += 20;
    region.rivalInterest = clamp20(region.rivalInterest - 12, 5, 100);
  }
  if (expedition.kind === 'colonizacao') {
    science = 60;
    resourceQty = 6;
    co.habitability[def.systemId] = clamp20(
      (co.habitability[def.systemId] ?? sys.habitability) + 5, 0, 100);
  }
  // Custo extra limitado descontado da recompensa (nunca negativo).
  const extraCost = Math.min(rewardCoins,
    Math.round(expedition.cost * 0.1
      * hash20(`extra:${expedition.id}`)));
  rewardCoins -= extraCost;
  if (rewardCoins > 0) {
    state.coins += rewardCoins;
    addLedger(state, 'expansion',
      `Expedição econômica: ${def.name}`, rewardCoins, 0, now);
    ex.finance.revenue += rewardCoins;
    ex.finance.expeditionRewards += rewardCoins;
  }
  if (science > 0) {
    state.world.science.points = (state.world.science.points || 0) + science;
  }
  if (resourceQty > 0) {
    co.resources[def.resource] = Math.min(1e7,
      (co.resources[def.resource] || 0) + resourceQty);
  }
  record20(ex, 'expedicao',
    `Expedição concluída: ${def.name} (${EXP20_EXPEDITIONS[expedition.kind].name})`,
    `Conhecimento ${Math.round(region.knowledge)}/100`
      + `${science ? ` · +${science} ciência` : ''}`
      + `${rewardCoins ? ` · +🪙 ${rewardCoins.toLocaleString('pt-BR')}` : ''}`
      + `${resourceQty ? ` · +${resourceQty} ${cosmosResource(def.resource).name}` : ''}`
      + `${expedition.delayDays ? ` · atraso abstrato de ${expedition.delayDays} dias (com teto)` : ''}.`);
  lines.push(`🚀 Expedição concluída em ${def.name}: conhecimento ${Math.round(region.knowledge)}/100.`);
  checkDiscoveries20(state, ex, expedition.regionId, now, lines);
}

// ---------- território novo (reusa colônia distante da Fase 14) ----------
export function foundExpansionColony(state, regionId, opts = {}, now) {
  const req = requireExpansion(state, regionId, now);
  if (!req.ok) return req;
  const { ex } = req;
  const def = exp20Region(regionId);
  if (!ex.regions[regionId].surveyed) {
    return { ok: false,
      error: 'Pesquise a região antes (expedição até conhecimento ≥ 50).' };
  }
  const result = foundDistantColony(state, def.systemId, opts, now);
  if (!result.ok) return result;
  ex.territories = ex.territories
    .filter((t) => t.colonyId !== result.colony.id);
  ex.territories.push({ colonyId: result.colony.id, regionId,
    foundedDay: ex.day });
  ex.counters.colonies += 1;
  record20(ex, 'territorio', `Território fundado: ${result.colony.name}`,
    `${def.name}: capacidade ${def.popCap.toLocaleString('pt-BR')}, potencial econômico ${def.econPotential}, científico ${def.sciencePotential}. Colônia distante da Fase 14 reusada (sem duplicar).`);
  return { ok: true, colony: result.colony,
    territory: territoryOf20(state, ex, regionId) };
}

// ---------- hubs e rede de transporte interestelar ----------
export function buildExpansionHub(state, regionId, kind, now) {
  const req = requireExpansion(state, regionId, now);
  if (!req.ok) return req;
  const { ex } = req;
  const def = EXP20_HUBS[kind];
  if (!def) return { ok: false, error: 'Tipo de hub desconhecido.' };
  if (!ex.regions[regionId].surveyed
      && !territoryOf20(state, ex, regionId)) {
    return { ok: false,
      error: 'Pesquise a região (conhecimento ≥ 50) ou funde território antes do hub.' };
  }
  const existing = ex.hubs.find((h) => h.regionId === regionId && h.kind === kind);
  if (!existing && ex.hubs.length >= EXP20_LIMITS.hubs) {
    return { ok: false, error: 'Limite de hubs atingido.' };
  }
  if (existing && existing.level >= EXP20_LIMITS.hubLevel) {
    return { ok: false, error: 'Hub já está no nível máximo.' };
  }
  const level = existing ? existing.level + 1 : 1;
  let coins = def.coins * level;
  if (regionId === 'corredor_comercial' && hasUnlock20(ex, 'hubDiscount')) {
    coins = Math.round(coins * 0.75);
  }
  const materials = Object.fromEntries(Object.entries(def.materials)
    .map(([k, v]) => [k, v * level]));
  const paid = payMaterials20(state, materials);
  if (!paid.ok) return paid;
  const spent = spend20(state, coins,
    `${def.name} em ${exp20Region(regionId).name} (nível ${level})`, now);
  if (!spent.ok) { refundMaterials20(state, materials); return spent; }
  if (existing) existing.level = level;
  else {
    ex.hubs.push({ id: `hub-${kind}-${regionId}`, regionId, kind,
      level, builtDay: ex.day });
    ex.counters.hubs += 1;
  }
  ex.finance.costs += spent.cost;
  record20(ex, 'infraestrutura',
    `${def.name} nível ${level} em ${exp20Region(regionId).name}`, def.effect);
  return { ok: true, hub: existing || ex.hubs[ex.hubs.length - 1], cost: spent.cost };
}
function endpointDistance20(from, to) {
  const pos = (id) => id === 'origem'
    ? { x: 50, y: 62, distance: 0 }
    : { ...exp20Region(id),
      distance: starSystem(exp20Region(id).systemId).distance };
  const a = pos(from); const b = pos(to);
  const straight = Math.hypot(a.x - b.x, a.y - b.y);
  return Math.round(Math.max(12,
    Math.abs(a.distance - b.distance) + straight * 0.8));
}
export function expansionRouteQuote(state, from, to, kind, capacity = 30, now) {
  if (!EXP20_ROUTE_KINDS[kind] || from === to
      || (from !== 'origem' && !exp20Region(from))
      || (to !== 'origem' && !exp20Region(to))) {
    return { ok: false, error: 'Rota inválida (origens/destino/tipo).' };
  }
  const ex = ensureExpansion(state, now);
  const cap = clamp20(Math.floor(num20(capacity, 30)), 1, 200);
  const distance = endpointDistance20(from, to);
  const connection = [from, to].filter((id) => id !== 'origem')
    .reduce((s, id) => s + hubLevel20(ex, id, 'conexao'), 0);
  const logistics = [from, to].filter((id) => id !== 'origem')
    .reduce((s, id) => s + hubLevel20(ex, id, 'logistico'), 0);
  const sharedAdmin = ex.claims.some((c) => c.mode === 'compartilhada'
    && (c.regionId === from || c.regionId === to) && c.endsDay > ex.day);
  let effectiveCapacity = cap * (1 + logistics * 0.5)
    * (sharedAdmin ? 1.25 : 1);
  if ((from === 'jardim_interestelar' || to === 'jardim_interestelar')
      && kind === 'recursos') effectiveCapacity *= 0.75;
  effectiveCapacity = round20(effectiveCapacity);
  const discount = Math.max(0.4, 1 - connection * 0.2);
  const setupCost = Math.round(distance * cap * 160 * discount);
  let transitDays = Math.max(1, Math.ceil(distance / 6 * discount));
  if (from === 'nebulosa_serena' || to === 'nebulosa_serena') {
    transitDays = Math.ceil(transitDays * 1.3);
  }
  const dailyCost = round20(distance * effectiveCapacity * 0.9 * discount);
  return { ok: true, from, to, kind, capacity: cap, effectiveCapacity,
    distance, setupCost, transitDays, dailyCost,
    bottleneckRisk: effectiveCapacity < cap
      ? 'Capacidade efetiva abaixo da nominal (limitação declarada da região).'
      : logistics ? 'Hub logístico amplia a capacidade e reduz gargalo.'
        : 'Sem hub logístico, estoque acima de 3× a capacidade gera gargalo.',
    note: 'Distância afeta custo de abertura, custo diário, tempo de trânsito e fluxo (fluxo cai com a distância).' };
}
export function createExpansionRoute(state, opts = {}, now) {
  const { from, to, kind } = opts;
  const quote = expansionRouteQuote(state, from, to, kind,
    opts.capacity, now);
  if (!quote.ok) return quote;
  for (const endpoint of [from, to]) {
    if (endpoint === 'origem') continue;
    const gate = expansionGate(state, endpoint, now);
    if (!gate.ok) return gate;
    const ex0 = ensureExpansion(state, now);
    if (!ex0.regions[endpoint].charted && !ex0.regions[endpoint].surveyed
        && !territoryOf20(state, ex0, endpoint)) {
      return { ok: false,
        error: `Cartografe/pesquise ${exp20Region(endpoint).name} antes de abrir rota.` };
    }
  }
  const ex = ensureExpansion(state, now);
  if (ex.routes.length >= EXP20_LIMITS.routes) {
    return { ok: false, error: 'Limite de rotas da rede atingido.' };
  }
  if (ex.routes.some((r) => r.from === from && r.to === to && r.kind === kind)) {
    return { ok: false, error: 'Já existe rota deste tipo entre os pontos.' };
  }
  const spent = spend20(state, quote.setupCost,
    `Rota ${EXP20_ROUTE_KINDS[kind].name}: ${from} → ${to}`, now);
  if (!spent.ok) return spent;
  const route = { id: `rota20-${from}-${to}-${kind}-${ex.day}`,
    from, to, kind, capacity: quote.capacity, totalMoved: 0,
    totalCost: spent.cost, totalRevenue: 0, bottleneck: false,
    marked: !!opts.marked, lastFlow: 0 };
  ex.routes.push(route);
  ex.counters.routes += 1;
  ex.finance.costs += spent.cost;
  record20(ex, 'rota',
    `Rota ${EXP20_ROUTE_KINDS[kind].name} aberta`,
    `${from} → ${to}: distância ${quote.distance}, trânsito ${quote.transitDays} dias, capacidade efetiva ${quote.effectiveCapacity}/dia.`);
  return { ok: true, route, quote };
}
export function markExpansionRoute(state, routeId, marked, now) {
  const ex = ensureExpansion(state, now);
  const route = ex.routes.find((r) => r.id === routeId);
  if (!route) return { ok: false, error: 'Rota não encontrada.' };
  route.marked = marked !== false;
  return { ok: true, route };
}

// ---------- cartografia cósmica ----------
export function chartRegion20(state, regionId, now) {
  const req = requireExpansion(state, regionId, now);
  if (!req.ok) return req;
  const { ex } = req;
  const region = ex.regions[regionId];
  if (region.knowledge < 30) {
    return { ok: false,
      error: 'Conhecimento mínimo de 30 p/ cartografar (faça uma expedição).' };
  }
  if (region.charted) return { ok: false, error: 'Região já cartografada.' };
  const spent = spend20(state, 50000,
    `Cartografia: ${exp20Region(regionId).name}`, now);
  if (!spent.ok) return spent;
  region.charted = true;
  if (hasUnlock20(ex, 'chartBonus')) {
    region.knowledge = clamp20(region.knowledge + 20, 0, 100);
  }
  ex.counters.charted += 1;
  ex.finance.costs += spent.cost;
  record20(ex, 'cartografia',
    `Região cartografada: ${exp20Region(regionId).name}`,
    `Conhecimento ${Math.round(region.knowledge)}/100 registrado no mapa cósmico.`);
  checkDiscoveries20(state, ex, regionId, now, []);
  return { ok: true, region: { ...region } };
}
export function markRegion20(state, regionId, label, now) {
  const ex = ensureExpansion(state, now);
  if (!exp20Region(regionId)) return { ok: false, error: 'Região desconhecida.' };
  if (ex.marks.length >= EXP20_LIMITS.marks) {
    return { ok: false, error: 'Limite de marcos cartográficos atingido.' };
  }
  const mark = { regionId,
    label: String(label || 'Marco cartográfico').trim().slice(0, 60)
      || 'Marco cartográfico', day: ex.day };
  ex.marks.push(mark);
  return { ok: true, mark };
}
export function compareRegions20(state, now) {
  const ex = ensureExpansion(state, now);
  return EXP20_REGIONS.map((def) => {
    const sys = starSystem(def.systemId);
    const territory = territoryOf20(state, ex, def.id);
    return { id: def.id, name: def.name, kind: def.kind,
      distance: sys.distance, habitability: sys.habitability,
      resource: cosmosResource(def.resource).name,
      knowledge: Math.round(ex.regions[def.id].knowledge),
      charted: ex.regions[def.id].charted,
      popCap: def.popCap, econPotential: def.econPotential,
      sciencePotential: def.sciencePotential,
      rivalInterest: Math.round(ex.regions[def.id].rivalInterest),
      rival: rivalOf20(def), hasTerritory: !!territory,
      gate: expansionGate(state, def.id, now) };
  }).sort((a, b) => (b.econPotential + b.sciencePotential)
    - (a.econPotential + a.sciencePotential));
}
export function setCartographySharing20(state, patch = {}, now) {
  const ex = ensureExpansion(state, now);
  if (patch.shareOptIn != null) {
    ex.cartography.shareOptIn = !!patch.shareOptIn;
    if (!ex.cartography.shareOptIn) {
      for (const region of Object.values(ex.regions)) region.shared = false;
    }
  }
  return { ok: true, cartography: { ...ex.cartography,
      sharedWith: [...ex.cartography.sharedWith] },
    note: 'Privacidade padrão: nada é compartilhado sem opt-in; desligar revoga o compartilhamento local. No servidor, o mesmo opt-in vale p/ jogadores reais.' };
}
export function shareCartography20(state, regionId, partner, now) {
  const ex = ensureExpansion(state, now);
  const def = exp20Region(regionId);
  if (!def) return { ok: false, error: 'Região desconhecida.' };
  if (!ex.cartography.shareOptIn) {
    return { ok: false,
      error: 'Ative o opt-in de compartilhamento antes (privacidade padrão desligada).' };
  }
  if (!COSMOS_PARTNERS.includes(partner)) {
    return { ok: false, error: 'Parceira simulada desconhecida.' };
  }
  if (!ex.regions[regionId].charted) {
    return { ok: false, error: 'Cartografe a região antes de compartilhar.' };
  }
  if (ex.regions[regionId].shared
      && ex.cartography.sharedWith.includes(partner)) {
    return { ok: true, alreadyShared: true,
      note: 'Já compartilhado com esta parceira (idempotente).' };
  }
  ex.regions[regionId].shared = true;
  if (!ex.cartography.sharedWith.includes(partner)) {
    ex.cartography.sharedWith.push(partner);
  }
  ex.counters.shared += 1;
  const co = ensureCosmos(state, now);
  co.counters.prestige += 5;
  ex.regions[regionId].rivalInterest = clamp20(
    ex.regions[regionId].rivalInterest - 5, 5, 100);
  record20(ex, 'cartografia',
    `Cartografia compartilhada: ${def.name}`,
    `Com ${partner} (simulada), com opt-in. Interesse rival caiu; nada privado além do mapa foi exposto.`);
  return { ok: true, partner, regionId };
}

// ---------- competição regulada (sem roubo de progresso) ----------
export function claimOpportunity20(state, regionId, mode, now) {
  const req = requireExpansion(state, regionId, now);
  if (!req.ok) return req;
  const { ex } = req;
  if (!EXP20_CLAIM_MODES[mode]) return { ok: false, error: 'Modo desconhecido.' };
  if (ex.claims.some((c) => c.regionId === regionId && c.endsDay > ex.day)) {
    return { ok: false,
      error: 'Já há regulação ativa nesta região (aguarde o fim da janela).' };
  }
  if (ex.claims.filter((c) => c.endsDay > ex.day).length
      >= EXP20_LIMITS.claims) {
    return { ok: false, error: 'Limite de regulações ativas atingido.' };
  }
  const def = exp20Region(regionId);
  const region = ex.regions[regionId];
  const sys = starSystem(def.systemId);
  const cost = Math.round(sys.distance * (mode === 'mediacao' ? 3000
    : mode === 'compartilhada' ? 6000 : 5000));
  const spent = spend20(state, cost,
    `${EXP20_CLAIM_MODES[mode].name}: ${def.name}`, now);
  if (!spent.ok) return spent;
  const rival = rivalOf20(def);
  // Fatias reguladas: a rival simulada sempre mantém ao menos 25%;
  // ninguém perde colônia, descoberta ou conhecimento.
  const playerShare = mode === 'compartilhada' ? 50
    : mode === 'mediacao' ? 45
      : clamp20(35 + region.knowledge * 0.4, 35, 75);
  const claim = { id: `claim-${regionId}-${mode}-${ex.day}`,
    regionId, mode, rival, playerShare: round20(playerShare),
    rivalShare: round20(100 - playerShare),
    endsDay: ex.day + (mode === 'janela' ? 180 : 360),
    startedDay: ex.day, cost: spent.cost };
  ex.claims.push(claim);
  ex.counters.claims += 1;
  if (mode === 'mediacao') {
    ex.counters.mediations += 1;
    region.rivalInterest = clamp20(region.rivalInterest - 20, 5, 100);
    ensureCosmos(state, now).counters.prestige += 15;
  }
  if (mode === 'janela') {
    // Compensação científica à rival (abstrata, declarada).
    region.rivalInterest = clamp20(region.rivalInterest - 8, 5, 100);
  }
  ex.finance.costs += spent.cost;
  record20(ex, 'competicao',
    `${EXP20_CLAIM_MODES[mode].name}: ${def.name}`,
    `Contra ${rival} (simulada): sua fatia regulada ${claim.playerShare}%, rival ${claim.rivalShare}% até o dia ${claim.endsDay}. Sem conflito injusto nem roubo de progresso.`);
  worldRecordHistory(state, 'diplomacia',
    `Competição regulada: ${def.name}`,
    `${EXP20_CLAIM_MODES[mode].name} com ${rival} (simulada).`, now);
  return { ok: true, claim };
}

// ---------- tick agregado diário ----------
function stepExpansionDay20(state, ex, now, lines) {
  ex.day += 1;
  const co = ensureCosmos(state, now);
  ensureWorld(state, now);
  const energyFactor = clamp20(co.energy.shortageFactor || 1, 0.4, 1);
  // Expedições: progresso agregado, falta de energia atrasa (proporcional).
  for (const expedition of [...ex.expeditions]) {
    expedition.daysLeft -= energyFactor;
    if (expedition.daysLeft <= 0) {
      ex.expeditions = ex.expeditions.filter((e) => e.id !== expedition.id);
      completeExpedition20(state, ex, expedition, now, lines);
    }
  }
  // Territórios: potencial incremental (a receita base da colônia já é
  // da Fase 14; aqui só o ganho de hub/rota/descoberta, declarado).
  let revenueDay = 0;
  let scienceDay = 0;
  let maintenanceDay = 0;
  for (const def of EXP20_REGIONS) {
    const territory = territoryOf20(state, ex, def.id);
    if (!territory) continue;
    const colony = territory.colony;
    maintenanceDay += territory.maintenanceDay;
    revenueDay += territory.econPotential * territory.logistics / 100 * 6;
    scienceDay += territory.sciencePotential / 25
      + hubLevel20(ex, def.id, 'comunicacao') * 2;
    if (def.id === 'nebulosa_serena' && hasUnlock20(ex, 'scienceYield')) {
      scienceDay += 6;
    }
    if (hasUnlock20(ex, 'energyYield') && def.id === 'aglomerado_aurora') {
      co.resources.energeticos = Math.min(1e7,
        (co.resources.energeticos || 0) + 1);
    }
    if (hasUnlock20(ex, 'bioYield') && def.id === 'jardim_interestelar') {
      co.resources.biologicos = Math.min(1e7,
        (co.resources.biologicos || 0) + 1);
    }
    if (hasUnlock20(ex, 'satisfaction')) {
      colony.satisfaction = clamp20(colony.satisfaction + 0.05, 5, 98);
    }
    if (colony.pop > territory.popCap) {
      // Teto populacional do território: crescimento pausa, ninguém some.
      colony.pop = territory.popCap;
    }
  }
  // Hubs: manutenção (Aurora +20% declarado).
  for (const hub of ex.hubs) {
    maintenanceDay += 800 * hub.level
      * (hub.regionId === 'aglomerado_aurora' ? 1.2 : 1);
    if (hub.kind === 'comunicacao') {
      const region = ex.regions[hub.regionId];
      region.knowledge = clamp20(region.knowledge + 0.05 * hub.level, 0, 100);
      if (region.knowledge >= 50) region.surveyed = true;
    }
  }
  // Rotas: fluxo cai com a distância; gargalo declarado.
  for (const route of ex.routes) {
    const quote = expansionRouteQuote(state, route.from, route.to,
      route.kind, route.capacity, now);
    const flowCap = quote.effectiveCapacity
      / Math.max(1, quote.distance / 40) * energyFactor;
    let flow = flowCap;
    const fromTerritory = route.from !== 'origem'
      ? territoryOf20(state, ex, route.from) : null;
    const toTerritory = route.to !== 'origem'
      ? territoryOf20(state, ex, route.to) : null;
    if (route.kind === 'recursos') {
      const source = fromTerritory || toTerritory;
      const regionId = fromTerritory ? route.from : route.to;
      if (!source) { flow = 0; }
      else {
        flow = Math.min(flowCap, source.colony.stock);
        route.bottleneck = source.colony.stock > quote.effectiveCapacity * 3;
        if (flow > 0) {
          source.colony.stock -= flow;
          const def = exp20Region(regionId);
          const conversion = hasUnlock20(ex, 'resourceYield') ? 0.3 : 0.2;
          co.resources[def.resource] = Math.min(1e7,
            (co.resources[def.resource] || 0) + flow * conversion);
        }
      }
    } else if (route.kind === 'passageiros') {
      if (fromTerritory && toTerritory) {
        // População conservada: sai de um território, entra no outro.
        const move = Math.min(flowCap * 2,
          Math.max(0, fromTerritory.colony.pop - 100),
          Math.max(0, toTerritory.popCap - toTerritory.colony.pop));
        fromTerritory.colony.pop -= move;
        toTerritory.colony.pop += move;
        flow = move / 2;
      }
      let rev = flow * 220;
      if (hasUnlock20(ex, 'passengerRevenue')) rev *= 1.3;
      revenueDay += rev;
      ex.finance.routeRevenue += rev;
      route.totalRevenue += rev;
    } else if (route.kind === 'comercial') {
      let rev = flow * 300;
      if (hasUnlock20(ex, 'routeRevenue')) rev *= 1.2;
      const sharedAdmin = ex.claims.some((c) => c.mode === 'compartilhada'
        && (c.regionId === route.from || c.regionId === route.to)
        && c.endsDay > ex.day);
      if (sharedAdmin) rev *= 0.75; // fatia da administração compartilhada
      revenueDay += rev;
      ex.finance.routeRevenue += rev;
      route.totalRevenue += rev;
      route.bottleneck = flowCap < quote.effectiveCapacity * 0.35;
    } else if (route.kind === 'abastecimento') {
      const target = toTerritory || fromTerritory;
      const use = Math.min(flowCap * 0.2, co.resources.energeticos || 0);
      if (target && use > 0) {
        co.resources.energeticos -= use;
        target.colony.stock = Math.min(1e6, target.colony.stock + use * 4);
        target.colony.satisfaction = clamp20(
          target.colony.satisfaction + 0.03, 5, 98);
        flow = use * 5;
      } else flow = 0;
    } else if (route.kind === 'comunicacao') {
      scienceDay += flow * 0.15;
      for (const endpoint of [route.from, route.to]) {
        if (endpoint === 'origem') continue;
        const region = ex.regions[endpoint];
        region.knowledge = clamp20(region.knowledge + 0.03, 0, 100);
        if (region.knowledge >= 50) region.surveyed = true;
      }
    }
    const cost = Math.min(state.coins, quote.dailyCost);
    if (cost > 0) {
      state.coins -= cost;
      route.totalCost += cost;
      ex.finance.costs += cost;
    }
    route.lastFlow = round20(Math.max(0, flow));
    route.totalMoved += Math.max(0, flow);
  }
  // Interesse rival simulado: deriva determinística mensal, com teto.
  if (ex.day % 30 === 0) {
    for (const def of EXP20_REGIONS) {
      const region = ex.regions[def.id];
      const drift = (hash20(`rival:${def.id}:${Math.floor(ex.day / 30)}`) - 0.45) * 6;
      region.rivalInterest = clamp20(region.rivalInterest + drift
        + (region.knowledge > 60 ? 1 : 0), 5, 95);
    }
  }
  // Regulações expiradas: janela fecha sem punição; fatias voltam ao aberto.
  for (const claim of ex.claims.filter((c) => c.endsDay <= ex.day)) {
    record20(ex, 'competicao',
      `Regulação encerrada: ${exp20Region(claim.regionId).name}`,
      `${EXP20_CLAIM_MODES[claim.mode].name} terminou; oportunidades voltam ao regime aberto, sem perda p/ ninguém.`);
    lines.push(`⚖️ Regulação encerrada em ${exp20Region(claim.regionId).name} (sem perda).`);
  }
  ex.claims = ex.claims.filter((c) => c.endsDay > ex.day);
  const maintenance = Math.min(state.coins, maintenanceDay);
  if (maintenance > 0) {
    state.coins -= maintenance;
    ex.finance.maintenance += maintenance;
    ex.finance.costs += maintenance;
  }
  const maintained = maintenanceDay > 0
    ? clamp20(maintenance / maintenanceDay, 0.3, 1) : 1;
  const gross = Math.max(0, revenueDay) * energyFactor * maintained;
  if (gross > 0) {
    state.coins += gross;
    ex.finance.revenue += gross;
    co.counters.tradeVolume += gross * 0.2;
  }
  if (scienceDay > 0) {
    state.world.science.points = (state.world.science.points || 0)
      + scienceDay * energyFactor;
  }
  if (ex.discoveries.length < EXP20_DISCOVERIES.length) {
    for (const def of EXP20_REGIONS) {
      if (ex.regions[def.id].knowledge >= 40) {
        checkDiscoveries20(state, ex, def.id, now, lines);
      }
    }
  }
}
export function expansionStepDays(state, days, now) {
  const ex = ensureExpansion(state, now);
  const total = clamp20(Math.floor(num20(days)), 0, 36500);
  const lines = [];
  // Caminho rápido ocioso (Android/desempenho): sem expedições, hubs,
  // rotas, territórios nem regulações, só o dia avança e o interesse
  // rival deriva nos marcos mensais — mesmo resultado do passo a passo.
  const idle = !ex.expeditions.length && !ex.hubs.length
    && !ex.routes.length && !ex.claims.length
    && !Object.keys(ex.territories).length;
  if (idle && total > 0) {
    const startDay = ex.day;
    ex.day += total;
    for (let d = startDay + 1; d <= ex.day; d++) {
      if (d % 30 !== 0) continue;
      for (const def of EXP20_REGIONS) {
        const region = ex.regions[def.id];
        const drift = (hash20(`rival:${def.id}:${Math.floor(d / 30)}`)
          - 0.45) * 6;
        region.rivalInterest = clamp20(region.rivalInterest + drift
          + (region.knowledge > 60 ? 1 : 0), 5, 95);
      }
    }
    return lines;
  }
  for (let i = 0; i < total; i++) stepExpansionDay20(state, ex, now, lines);
  return [...new Set(lines)].slice(0, 12);
}
export function expansionEmpireTick(state, dtMin, now) {
  if (dtMin <= 0) return [];
  const ex = ensureExpansion(state, now);
  ex.hourCarry += dtMin / 60;
  const days = Math.floor(ex.hourCarry / 24);
  if (days <= 0) return [];
  ex.hourCarry -= days * 24;
  const lines = expansionStepDays(state, Math.min(days, 31), now);
  ex.lastAt = now || ex.lastAt;
  return lines;
}
export function expansionOffline(state, offlineResult, now) {
  const ex = ensureExpansion(state, now);
  const effectiveMs = offlineResult ? num20(offlineResult.effectiveMs) : 0;
  ex.hourCarry += Math.min(8, effectiveMs / 3600000);
  const days = Math.min(1, Math.floor(ex.hourCarry / 24));
  let lines = [];
  if (days > 0) {
    ex.hourCarry -= days * 24;
    lines = expansionStepDays(state, days, now);
  }
  if (effectiveMs > 60000 && (ex.expeditions.length || ex.routes.length)) {
    lines.push('🧭 Expansão cósmica avançou dentro do teto offline de 8h '
      + '(expedições/rotas agregadas, sem perda punitiva).');
  }
  return lines.map((l) => `🧭 ${l}`);
}
export function expansionMetric(state, metric, now) {
  const ex = ensureExpansion(state, now || state.lastTick || 0);
  switch (metric) {
    case 'exp20Expeditions': return ex.counters.expeditions;
    case 'exp20Discoveries': return ex.counters.discoveries;
    case 'exp20Colonies': return ex.counters.colonies;
    case 'exp20Hubs': return ex.counters.hubs;
    case 'exp20Routes': return ex.counters.routes;
    case 'exp20Charted': return ex.counters.charted;
    case 'exp20Mediations': return ex.counters.mediations;
    case 'exp20Shared': return ex.counters.shared;
    default: return 0;
  }
}

// ---------- relatório e painel ----------
export function expansionReport(state, now) {
  const ex = ensureExpansion(state, now);
  const co = ensureCosmos(state, now);
  const territories = EXP20_REGIONS
    .map((def) => territoryOf20(state, ex, def.id)).filter(Boolean);
  const resources = {};
  for (const def of EXP20_REGIONS) {
    resources[def.resource] = Math.floor(co.resources[def.resource] || 0);
  }
  return {
    day: ex.day,
    regionsKnown: EXP20_REGIONS.filter(
      (d) => ex.regions[d.id].knowledge >= 30).length,
    regionsSurveyed: EXP20_REGIONS.filter(
      (d) => ex.regions[d.id].surveyed).length,
    regionsCharted: EXP20_REGIONS.filter(
      (d) => ex.regions[d.id].charted).length,
    activeExpeditions: ex.expeditions.length,
    discoveries: ex.discoveries.length,
    territories: territories.length,
    territoryPopulation: Math.round(territories
      .reduce((s, t) => s + t.colony.pop, 0)),
    hubs: ex.hubs.length, routes: ex.routes.length,
    bottlenecks: ex.routes.filter((r) => r.bottleneck).length,
    resources,
    costs: Math.round(ex.finance.costs),
    revenue: Math.round(ex.finance.revenue),
    netReturn: Math.round(ex.finance.revenue - ex.finance.costs),
    maintenance: Math.round(ex.finance.maintenance),
    routeRevenue: Math.round(ex.finance.routeRevenue),
    expeditionRewards: Math.round(ex.finance.expeditionRewards),
    activeClaims: ex.claims.filter((c) => c.endsDay > ex.day).length,
    counters: { ...ex.counters },
    note: 'Retorno econômico = receitas (rotas/territórios/expedições) '
      + 'menos custos registrados da expansão; colônias distantes da '
      + 'Fase 14 mantêm a receita base própria (sem dupla contagem aqui).',
  };
}
export function expansionPanel(state, now) {
  ensureWorld(state, now);
  const sp = ensureSpace(state, now);
  const co = ensureCosmos(state, now);
  const ex = ensureExpansion(state, now);
  const cls = civilizationClassification(state, now);
  const bal = energyBalance(state, co);
  const tips = [];
  const nextRegion = EXP20_REGIONS.find(
    (d) => !ex.regions[d.id].surveyed
      && expansionGate(state, d.id, now).ok);
  if (nextRegion) {
    tips.push(`🧠 Assistente: ${nextRegion.name} está ao alcance — uma expedição científica mapeia e pode revelar descoberta.`);
  }
  if (ex.routes.some((r) => r.bottleneck)) {
    tips.push('🧠 Assistente: rota com gargalo — hub logístico ou capacidade maior resolve sem punição.');
  }
  if (bal.production - bal.losses - bal.consumption < 0) {
    tips.push('🧠 Assistente: energia cósmica negativa atrasa expedições/rotas proporcionalmente (sem colapso).');
  }
  return {
    honestyNote: EXP20_HONESTY, day: ex.day,
    classification: cls, energy: bal, infra: infraScore20(state),
    scienceDone: (state.world.science.done || []).length,
    founded: sp.founded,
    regions: EXP20_REGIONS.map((def) => {
      const sys = starSystem(def.systemId);
      const territory = territoryOf20(state, ex, def.id);
      return { ...def, system: sys, distance: sys.distance,
        habitability: sys.habitability,
        resourceName: cosmosResource(def.resource).name,
        state: { ...ex.regions[def.id] },
        gate: expansionGate(state, def.id, now),
        rival: rivalOf20(def),
        territory: territory ? { ...territory,
          colony: { id: territory.colony.id, name: territory.colony.name,
            pop: Math.round(territory.colony.pop),
            satisfaction: Math.round(territory.colony.satisfaction),
            stock: Math.floor(territory.colony.stock) } } : null,
        hubs: ex.hubs.filter((h) => h.regionId === def.id),
        discoveries: EXP20_DISCOVERIES.filter((d) => d.regionId === def.id)
          .map((d) => ({ ...d, found: ex.discoveries.includes(d.id) })),
        claim: ex.claims.find((c) => c.regionId === def.id
          && c.endsDay > ex.day) || null,
        quotes: Object.keys(EXP20_EXPEDITIONS).map((kind) => ({
          kind, ...expeditionQuote(state, def.id, kind, now) })),
      };
    }),
    expeditionKinds: EXP20_EXPEDITIONS,
    expeditions: ex.expeditions.map((e) => ({ ...e,
      regionName: exp20Region(e.regionId).name,
      kindName: EXP20_EXPEDITIONS[e.kind].name,
      progressPct: Math.round(clamp20(
        1 - e.daysLeft / Math.max(1, e.totalDays), 0, 1) * 100) })),
    discoveries: EXP20_DISCOVERIES.map((d) => ({ ...d,
      found: ex.discoveries.includes(d.id),
      regionName: exp20Region(d.regionId).name })),
    hubKinds: EXP20_HUBS, hubs: ex.hubs.map((h) => ({ ...h,
      name: EXP20_HUBS[h.kind].name,
      regionName: exp20Region(h.regionId).name })),
    routeKinds: EXP20_ROUTE_KINDS,
    routes: ex.routes.map((r) => ({ ...r,
      kindName: EXP20_ROUTE_KINDS[r.kind].name,
      quote: expansionRouteQuote(state, r.from, r.to, r.kind,
        r.capacity, now) })),
    claimModes: EXP20_CLAIM_MODES,
    claims: ex.claims.map((c) => ({ ...c,
      regionName: exp20Region(c.regionId).name,
      modeName: EXP20_CLAIM_MODES[c.mode].name })),
    cartography: { ...ex.cartography,
      sharedWith: [...ex.cartography.sharedWith] },
    marks: [...ex.marks].reverse(),
    partners: COSMOS_PARTNERS,
    comparison: compareRegions20(state, now),
    report: expansionReport(state, now),
    history: [...ex.history].reverse().slice(0, 40),
    counters: { ...ex.counters }, finance: { ...ex.finance }, tips,
    limits: EXP20_LIMITS,
  };
}
