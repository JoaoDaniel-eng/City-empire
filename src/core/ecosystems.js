// City Empire — Fase 16: ecossistemas complexos, biodiversidade e
// equilíbrio ambiental (espelho offline).
//
// Evolui o ambiente global EXISTENTE (Fase 9: state.world.env) sem
// duplicar: o índice global continua sendo a referência e passa a ser
// alimentado por 7 ecossistemas regionais agregados (a região das suas
// cidades + uma por civilização simulada da Fase 15) e por ecossistemas
// extraterrestres por destino da Fase 13, integrados à engenharia
// planetária da Fase 14 (habitabilidade/terraformação).
//
// Princípios inegociáveis:
//  - determinístico por regras (sem API externa, sem Math.random no
//    tick; RNG semeado só p/ desempate de eventos);
//  - AGREGADO por grupos (vegetação, polinizadores, herbívoros,
//    predadores, aquáticos, costeiros) — nunca organismo a organismo;
//  - cadeias ecológicas com limites estáveis: aproximação amortecida a
//    alvos logísticos + refúgios (áreas protegidas/corredores/migração
//    entre regiões) impedem extinção em cascata inevitável e explosão
//    infinita; toda variação tem causa identificável no relatório;
//  - vida extraterrestre NUNCA presumida: só onde a simulação justifica
//    (conhecimento de exploração + habitabilidade), sempre rotulada
//    fictícia; ecossistema introduzido só cresce com terraformação/
//    colônia reais;
//  - impacto urbano mensurável com consequências proporcionais e
//    limitadas (saúde/satisfação/agricultura/turismo/custos via
//    derivedCache lido por world.js, como o cache espacial da Fase 13);
//  - sustentabilidade e proteção têm custo real (moedas + manutenção +
//    limite econômico local declarado) e benefício mensurável;
//  - save v3 aditivo: state.ecosystems (migração testada); offline
//    dentro do teto de 8h; nada destrói cidade nem rouba progresso.
// Quando há servidor, a fonte autoritativa é o mundo vivo
// (/api/ecosystems); este espelho é rotulado como offline/simulado.
import { computeStats, addLedger } from './sim.js';
import { ensureWorld, worldRecordHistory } from './world.js';
import { SPACE_DESTINATIONS } from './space.js';

// ---------- catálogos orientados a dados ----------
export const ECO_LIMITS_E = { projectsActive: 8, protectedTotal: 24,
  series: 36, history: 60, protectedShareMax: 60, eventCooldownDays: 20 };
export const ECO_SEASONS_E = [
  { id: 'primavera', name: 'Primavera', tempDelta: 0, precip: 1.1 },
  { id: 'verao', name: 'Verão', tempDelta: 4, precip: 0.85 },
  { id: 'outono', name: 'Outono', tempDelta: -1, precip: 1.0 },
  { id: 'inverno', name: 'Inverno', tempDelta: -5, precip: 0.95 },
];
// Regiões terrestres: a sua + uma por civilização simulada (mesmos ids
// das Fases 9/15). `species` = características exclusivas da região
// (nomes do mundo do jogo, agregados — não é catálogo de indivíduos).
export const ECO_REGIONS = [
  { id: 'vale_central', name: 'Vale Central (suas cidades)', emoji: '🏙️',
    biome: 'floresta temperada e campos', owner: 'player', baseTemp: 18,
    humidity: 62, water: 70, vegetation: 64, soil: 66, resources: 68,
    coastal: 25, species: ['carvalho do vale', 'abelha dourada do vale',
      'veado-campeiro', 'lobo do vale (raro)', 'truta dos riachos'] },
  { id: 'planalto_mineral', name: 'Planalto Mineral', emoji: '⛏️',
    biome: 'planalto mineral', owner: 'vila_ferro', baseTemp: 16,
    humidity: 45, water: 52, vegetation: 48, soil: 50, resources: 82,
    coastal: 0, species: ['pinheiro de pedra', 'cabra do planalto',
      'falcão das minas', 'musgo ferrífero'] },
  { id: 'baia_costeira', name: 'Baía Costeira', emoji: '⚓',
    biome: 'litoral e manguezal', owner: 'porto_claro', baseTemp: 22,
    humidity: 78, water: 84, vegetation: 58, soil: 55, resources: 60,
    coastal: 92, species: ['mangue vermelho', 'caranguejo azul da baía',
      'garça dos portos', 'tartaruga da baía'] },
  { id: 'floresta_vale', name: 'Floresta do Vale Verde', emoji: '🌳',
    biome: 'floresta antiga e nascentes', owner: 'vale_verde', baseTemp: 19,
    humidity: 80, water: 88, vegetation: 86, soil: 78, resources: 74,
    coastal: 10, species: ['jequitibá do vale', 'onça-pintada do vale',
      'beija-flor esmeralda', 'sapo das nascentes'] },
  { id: 'planicie_tecnica', name: 'Planície Técnica', emoji: '🔬',
    biome: 'planície tecnológica', owner: 'nova_tecnica', baseTemp: 18,
    humidity: 55, water: 60, vegetation: 52, soil: 58, resources: 55,
    coastal: 5, species: ['grama dos campi', 'coruja dos laboratórios',
      'abelha urbana monitorada'] },
  { id: 'serra_alta', name: 'Cordilheira da Serra Alta', emoji: '🏔️',
    biome: 'montanha fria', owner: 'alto_serra', baseTemp: 9,
    humidity: 58, water: 66, vegetation: 55, soil: 52, resources: 62,
    coastal: 0, species: ['pinheiro serrano', 'cabra montesa da serra',
      'águia da cordilheira', 'flor de gelo'] },
  { id: 'arquipelago', name: 'Arquipélago Serena', emoji: '🏝️',
    biome: 'arquipélago tropical', owner: 'ilhas_livres', baseTemp: 25,
    humidity: 84, water: 90, vegetation: 72, soil: 60, resources: 66,
    coastal: 98, species: ['palmeira serena', 'tartaruga das ilhas',
      'papagaio do arquipélago', 'coral sereno'] },
];
export const ecoRegionDef = (id) => ECO_REGIONS.find((r) => r.id === id) || null;
export const ECO_GROUPS_E = {
  vegetacao: '🌿 Vegetação', polinizadores: '🐝 Polinizadores',
  herbivoros: '🦌 Herbívoros', predadores: '🐺 Predadores',
  aquaticos: '🐟 Aquáticos', costeiros: '🦀 Costeiros',
};
// Sustentabilidade: projetos com custo, manutenção diária e efeito
// gradual (rendimento decrescente conforme o índice se aproxima de 100).
export const ECO_PROJECTS = [
  { id: 'reflorestamento', name: '🌳 Reflorestamento e recuperação de florestas',
    coins: 12000, upkeepDay: 60, days: 90, scope: 'region',
    fx: { vegetation: 0.10, soil: 0.03, biodiversity: 0.05 },
    desc: 'Mudas nativas e corredores verdes: cobertura vegetal e solo sobem aos poucos.' },
  { id: 'reciclagem', name: '♻️ Reciclagem e redução de resíduos',
    coins: 9000, upkeepDay: 50, days: 60, scope: 'region',
    fx: { pollution: -0.08, soil: 0.03 },
    desc: 'Coleta seletiva e reaproveitamento: menos resíduos no solo e na água.' },
  { id: 'energia_limpa', name: '☀️ Energia limpa regional',
    coins: 20000, upkeepDay: 90, days: 120, scope: 'region',
    fx: { emissions: -0.09, pollution: -0.04 },
    desc: 'Solar/eólica e eficiência: emissões e poluição do ar caem gradualmente.' },
  { id: 'protecao_especies', name: '🦋 Proteção de espécies',
    coins: 10000, upkeepDay: 55, days: 90, scope: 'region',
    fx: { biodiversity: 0.09, fauna: 0.05 },
    desc: 'Monitoramento e refúgios: grupos em risco se recuperam com mais facilidade.' },
  { id: 'recuperacao_solos', name: '🌱 Recuperação de solos',
    coins: 8000, upkeepDay: 40, days: 75, scope: 'region',
    fx: { soil: 0.10, vegetation: 0.03 },
    desc: 'Adubação verde e contenção de erosão: solo e agricultura agradecem.' },
  { id: 'tratamento_agua', name: '💧 Tratamento de água e rios limpos',
    coins: 14000, upkeepDay: 70, days: 90, scope: 'region',
    fx: { water: 0.10, pollution: -0.03 },
    desc: 'Saneamento e mata ciliar: qualidade da água e vida aquática sobem.' },
  { id: 'agricultura_sustentavel', name: '🌾 Agricultura sustentável',
    coins: 11000, upkeepDay: 55, days: 90, scope: 'region',
    fx: { soil: 0.05, water: 0.04, biodiversity: 0.04 },
    desc: 'Rotação de culturas e polinização assistida: comida com menos impacto.' },
  { id: 'reducao_emissoes', name: '🌡️ Redução de emissões (global)',
    coins: 30000, upkeepDay: 140, days: 180, scope: 'global',
    fx: { emissions: -0.05 },
    desc: 'Transporte limpo e indústria eficiente em todas as regiões: o clima responde devagar.' },
];
export const ecoProjectDef = (id) => ECO_PROJECTS.find((p) => p.id === id) || null;
// Proteção ambiental: limita a atividade econômica local (declarado) e
// gera benefícios ambientais, de turismo e de ciência.
export const ECO_PROTECTED_KINDS = [
  { id: 'parque_natural', name: '🏞️ Parque natural', coins: 15000,
    upkeepDay: 45, share: 8, econLimitPct: 1.2, tourism: 0.010, scienceDay: 0.4,
    desc: 'Visitação controlada: turismo e biodiversidade, com limite local de expansão.' },
  { id: 'reserva', name: '🦉 Reserva integral', coins: 18000,
    upkeepDay: 40, share: 10, econLimitPct: 1.8, tourism: 0.004, scienceDay: 0.6,
    desc: 'Proteção máxima e refúgio de espécies; atividade econômica local bem limitada.' },
  { id: 'area_protegida', name: '🌿 Área de proteção ambiental', coins: 9000,
    upkeepDay: 30, share: 6, econLimitPct: 0.8, tourism: 0.006, scienceDay: 0.3,
    desc: 'Uso sustentável regrado: equilíbrio entre produção e preservação.' },
  { id: 'corredor_ecologico', name: '🦋 Corredor ecológico', coins: 12000,
    upkeepDay: 35, share: 5, econLimitPct: 0.6, tourism: 0.005, scienceDay: 0.5,
    desc: 'Liga fragmentos de habitat: migração entre regiões e recuperação mais rápida.' },
  { id: 'centro_pesquisa', name: '🔬 Centro de pesquisa ecológica', coins: 16000,
    upkeepDay: 80, share: 3, econLimitPct: 0.3, tourism: 0.003, scienceDay: 1.6,
    desc: 'Ciência de campo contínua: pontos de pesquisa e descoberta biológica.' },
  { id: 'programa_preservacao', name: '🐢 Programa de preservação', coins: 7000,
    upkeepDay: 50, share: 2, econLimitPct: 0.2, tourism: 0.004, scienceDay: 0.2,
    desc: 'Equipes de campo protegem ninhos, nascentes e espécies em risco.' },
];
export const ecoProtectedDef = (id) =>
  ECO_PROTECTED_KINDS.find((p) => p.id === id) || null;
// Destinos extraterrestres: características próprias; `nativeLife` é o
// potencial FICTÍCIO do jogo — só vira "descoberto" com conhecimento de
// exploração suficiente, nunca presumido de início.
export const ECO_PLANETS_E = {
  lua: { baseTemp: -20, water: 18, resources: 55, habitability: 22,
    nativeLife: null, note: 'Regolito e gelo polar; nenhum sinal de vida conhecido.' },
  marte: { baseTemp: -35, water: 26, resources: 62, habitability: 30,
    nativeLife: null, note: 'Atmosfera fina e gelo subsuperficial; vida não presumida.' },
  asteroides: { baseTemp: -60, water: 8, resources: 88, habitability: 10,
    nativeLife: null, note: 'Corpos rochosos sem atmosfera; sem ecossistema natural.' },
  ceres: { baseTemp: -70, water: 64, resources: 58, habitability: 18,
    nativeLife: null, note: 'Gelo abundante; nenhum sinal de vida conhecido.' },
  europa: { baseTemp: -80, water: 92, resources: 48, habitability: 34,
    nativeLife: 'microbiana_ficticia',
    note: 'Oceano sob o gelo (destino do jogo): só estudo profundo revela o que há lá — ficção.' },
  tita: { baseTemp: -90, water: 55, resources: 66, habitability: 26,
    nativeLife: null, note: 'Lagos de hidrocarbonetos; química exótica, vida não presumida.' },
  auriga: { baseTemp: 17, water: 74, resources: 78, habitability: 65,
    nativeLife: 'ecossistema_ficticio',
    note: 'Planeta temperado fictício: ecossistema próprio só após exploração suficiente.' },
};
export const ECO_EVENT_DEFS_E = {
  risco_extincao: { name: '🦉 Grupo em risco de extinção local',
    options: [
      { id: 'proteger', label: 'Financiar proteção emergencial', coins: -8000,
        note: 'Refúgios e monitoramento reforçados; o grupo ganha fôlego.' },
      { id: 'monitorar', label: 'Monitorar sem intervir', coins: -1000,
        note: 'Ciência acompanha; a recuperação depende do habitat.' },
      { id: 'ignorar', label: 'Não intervir', coins: 0,
        note: 'Sem custo agora; o risco continua visível no relatório.' } ] },
  recuperacao_especie: { name: '🦋 Recuperação de espécie',
    options: [
      { id: 'celebrar', label: 'Divulgar e ampliar a proteção', coins: -3000,
        note: 'Turismo de natureza e orgulho regional crescem.' },
      { id: 'registrar', label: 'Registrar cientificamente', coins: 0,
        note: 'A recuperação entra para a história da civilização.' } ] },
  desequilibrio: { name: '🐺 Desequilíbrio predador–presa',
    options: [
      { id: 'corredor', label: 'Abrir corredor e refúgios', coins: -6000,
        note: 'Presas e predadores se redistribuem; o equilíbrio volta aos poucos.' },
      { id: 'esperar', label: 'Deixar a natureza se ajustar', coins: 0,
        note: 'O ajuste é gradual e limitado — sem colapso em cascata.' } ] },
  seca: { name: '🏜️ Seca regional',
    options: [
      { id: 'reservas', label: 'Liberar reservas e racionar com apoio', coins: -7000,
        note: 'Água e alimentos chegam; o impacto na agricultura cai.' },
      { id: 'racionamento', label: 'Racionamento simples', coins: 0,
        note: 'Satisfação cai um pouco até a chuva voltar.' } ] },
  enchente: { name: '🌊 Enchente regional',
    options: [
      { id: 'obras', label: 'Obras de drenagem e mata ciliar', coins: -9000,
        note: 'Recuperação rápida e solo protegido.' },
      { id: 'limpeza', label: 'Limpeza comunitária', coins: -2000,
        note: 'Mutirão reduz o dano com custo menor.' } ] },
  onda_calor: { name: '🌡️ Onda de calor',
    options: [
      { id: 'verde_urbano', label: 'Verde urbano e sombra emergencial', coins: -5000,
        note: 'Parques e corredores aliviam o calor nas cidades.' },
      { id: 'alerta', label: 'Alerta de saúde pública', coins: -1000,
        note: 'Impacto limitado e temporário.' } ] },
  descoberta_biologica: { name: '🔭 Descoberta biológica',
    options: [
      { id: 'estudar', label: 'Estudar a fundo', coins: -6000,
        note: 'Ciência de fronteira e prestígio.' },
      { id: 'proteger_area', label: 'Proteger a área da descoberta', coins: -4000,
        note: 'A área vira refúgio monitorado.' } ] },
  escassez_agua: { name: '💧 Escassez de água',
    options: [
      { id: 'tratamento', label: 'Acelerar tratamento e reúso', coins: -8000,
        note: 'Qualidade e disponibilidade da água sobem.' },
      { id: 'campanha', label: 'Campanha de economia', coins: -1000,
        note: 'Consumo cai temporariamente.' } ] },
  recuperacao_ecossistema: { name: '🌳 Ecossistema em recuperação',
    options: [
      { id: 'ampliar', label: 'Ampliar a recuperação', coins: -5000,
        note: 'O embalo vira corredor verde permanente.' },
      { id: 'registrar', label: 'Registrar e comemorar', coins: 0,
        note: 'Marco ambiental na história da civilização.' } ] },
};

const clampE = (v, lo, hi) => Math.min(hi, Math.max(lo,
  Number.isFinite(Number(v)) ? Number(v) : lo));
const numE = (v, f = 0) => (Number.isFinite(Number(v)) ? Number(v) : f);
const round2E = (v) => Math.round(v * 100) / 100;
function hashE(text) {
  let h = 2166136261; const s = String(text);
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function rngForE(seed, day, salt) {
  let a = hashE(`${seed}|${day}|${salt}`);
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const seasonOfE = (day) => ECO_SEASONS_E[Math.floor((day % 360) / 90)];
// Aproximação amortecida a um alvo: estável por construção (nunca
// ultrapassa o alvo, nunca explode, nunca zera de uma vez).
const approachE = (current, target, rate) =>
  clampE(current + (clampE(target, 0, 100) - current) * clampE(rate, 0, 1), 0, 100);

function defaultRegionE(def, env) {
  const bio = clampE(numE(env && env.biodiversity, 70), 0, 100);
  const veg = clampE(def.vegetation * 0.7 + bio * 0.3, 0, 100);
  return {
    id: def.id, temperature: def.baseTemp, humidity: def.humidity,
    precip: 55, water: def.water, vegetation: veg, soil: def.soil,
    resources: def.resources, biodiversity: clampE(bio * 0.6 + veg * 0.4, 0, 100),
    pollution: clampE(numE(env && env.accumulatedPollution, 20), 0, 100),
    emissions: 30, urbanShare: def.owner === 'player' ? 12 : 22,
    protectedShare: def.id === 'floresta_vale' ? 18 : 6,
    groups: {
      vegetacao: veg,
      polinizadores: clampE(veg * 0.85, 0, 100),
      herbivoros: clampE(veg * 0.75, 0, 100),
      predadores: clampE(veg * 0.55, 0, 100),
      aquaticos: clampE(def.water * 0.8, 0, 100),
      costeiros: clampE(def.coastal * 0.8, 0, 100),
    },
    stress: { drought: 0, flood: 0, heat: 0 },
    causes: [], health: 65,
  };
}
function cleanRegionE(raw, def, env) {
  const base = defaultRegionE(def, env);
  const r = raw && typeof raw === 'object' ? raw : {};
  const out = { ...base };
  out.id = def.id;
  out.temperature = clampE(numE(r.temperature, base.temperature), -40, 55);
  for (const f of ['humidity', 'precip', 'water', 'vegetation', 'soil',
    'resources', 'biodiversity', 'pollution', 'emissions', 'urbanShare',
    'health']) out[f] = clampE(numE(r[f], base[f]), 0, 100);
  out.protectedShare = clampE(numE(r.protectedShare, base.protectedShare),
    0, ECO_LIMITS_E.protectedShareMax);
  out.groups = {};
  for (const g of Object.keys(ECO_GROUPS_E)) {
    out.groups[g] = clampE(numE(r.groups && r.groups[g], base.groups[g]), 0, 100);
  }
  if (def.coastal === 0) out.groups.costeiros = 0;
  out.stress = { drought: clampE(numE(r.stress && r.stress.drought), 0, 100),
    flood: clampE(numE(r.stress && r.stress.flood), 0, 100),
    heat: clampE(numE(r.stress && r.stress.heat), 0, 100) };
  out.causes = (Array.isArray(r.causes) ? r.causes : [])
    .filter((c) => typeof c === 'string').slice(0, 4);
  return out;
}
function defaultPlanetE(destId) {
  const def = ECO_PLANETS_E[destId];
  return { destId, temperature: def.baseTemp, water: def.water,
    resources: def.resources, habitability: def.habitability,
    lifeStatus: 'sem_vida_conhecida', studied: 0, vegetation: 0,
    fauna: 0, biodiversity: 0, pollution: 0, colonyPop: 0, causes: [] };
}
function cleanPlanetE(raw, destId) {
  const base = defaultPlanetE(destId);
  const p = raw && typeof raw === 'object' ? raw : {};
  const out = { ...base, destId };
  out.temperature = clampE(numE(p.temperature, base.temperature), -160, 80);
  for (const f of ['water', 'resources', 'habitability', 'vegetation',
    'fauna', 'biodiversity', 'pollution']) {
    out[f] = clampE(numE(p[f], base[f]), 0, 100);
  }
  out.studied = clampE(numE(p.studied), 0, 100);
  out.colonyPop = clampE(numE(p.colonyPop), 0, 10000000);
  out.lifeStatus = ['sem_vida_conhecida', 'microbiana_ficticia',
    'ecossistema_ficticio', 'introduzido'].includes(p.lifeStatus)
    ? p.lifeStatus : 'sem_vida_conhecida';
  // Sem vida justificada, índices de vida não existem (nada presumido).
  if (out.lifeStatus === 'sem_vida_conhecida') {
    out.vegetation = 0; out.fauna = 0; out.biodiversity = 0;
  }
  out.causes = (Array.isArray(p.causes) ? p.causes : [])
    .filter((c) => typeof c === 'string').slice(0, 3);
  return out;
}

export function ensureEcosystems(state, now) {
  if (state.ecosystems && state.ecosystems._v16 === 1
      && state.ecosystems.regions) return state.ecosystems;
  const w = ensureWorld(state, now);
  const fresh = !state.ecosystems || typeof state.ecosystems !== 'object';
  if (fresh) state.ecosystems = {};
  const eco = state.ecosystems;
  eco.day = Math.max(0, Math.floor(numE(eco.day)));
  eco.hourCarry = clampE(numE(eco.hourCarry), 0, 23.99);
  eco.lastAt = numE(eco.lastAt, now || state.lastTick || 0);
  eco.climateAnomaly = clampE(numE(eco.climateAnomaly,
    w.env ? w.env.climate : 0.4), -0.5, 4);
  eco.regions = eco.regions && typeof eco.regions === 'object' ? eco.regions : {};
  for (const def of ECO_REGIONS) {
    eco.regions[def.id] = cleanRegionE(eco.regions[def.id], def, w.env);
  }
  eco.planets = eco.planets && typeof eco.planets === 'object' ? eco.planets : {};
  for (const destId of Object.keys(ECO_PLANETS_E)) {
    eco.planets[destId] = cleanPlanetE(eco.planets[destId], destId);
  }
  eco.projects = (Array.isArray(eco.projects) ? eco.projects : [])
    .filter((p) => p && ecoProjectDef(p.kind)
      && (p.regionId === 'global' || ecoRegionDef(p.regionId)))
    .slice(0, ECO_LIMITS_E.projectsActive).map((p) => ({
      id: String(p.id || `eco-${p.kind}`).slice(0, 60), kind: p.kind,
      regionId: p.regionId, daysLeft: clampE(numE(p.daysLeft), 0, 3650),
      totalDays: clampE(numE(p.totalDays, ecoProjectDef(p.kind).days), 1, 3650),
      paused: !!p.paused, startedDay: Math.max(0, Math.floor(numE(p.startedDay))),
    }));
  eco.protectedAreas = (Array.isArray(eco.protectedAreas) ? eco.protectedAreas : [])
    .filter((a) => a && ecoProtectedDef(a.kind) && ecoRegionDef(a.regionId))
    .slice(0, ECO_LIMITS_E.protectedTotal).map((a) => ({
      id: String(a.id || `prot-${a.kind}`).slice(0, 60), kind: a.kind,
      regionId: a.regionId, createdDay: Math.max(0, Math.floor(numE(a.createdDay))),
    }));
  const ev = eco.events && typeof eco.events === 'object' ? eco.events : {};
  eco.events = {
    pending: ev.pending && ECO_EVENT_DEFS_E[ev.pending.kind]
      && ecoRegionDef(ev.pending.regionId)
      ? { kind: ev.pending.kind, regionId: ev.pending.regionId,
          group: typeof ev.pending.group === 'string' ? ev.pending.group : null,
          day: Math.max(0, Math.floor(numE(ev.pending.day))) }
      : null,
    lastDay: Math.floor(numE(ev.lastDay, -10000)),
    history: (Array.isArray(ev.history) ? ev.history : [])
      .filter((h) => h && typeof h.title === 'string')
      .slice(-ECO_LIMITS_E.history),
  };
  eco.series = (Array.isArray(eco.series) ? eco.series : [])
    .filter((s) => s && Number.isFinite(Number(s.biodiversity)))
    .slice(-ECO_LIMITS_E.series).map((s) => ({
      day: Math.max(0, Math.floor(numE(s.day))),
      biodiversity: clampE(numE(s.biodiversity), 0, 100),
      air: clampE(numE(s.air), 0, 100), water: clampE(numE(s.water), 0, 100),
      soil: clampE(numE(s.soil), 0, 100),
      emissions: clampE(numE(s.emissions), 0, 100),
      vegetation: clampE(numE(s.vegetation), 0, 100),
      sustainability: clampE(numE(s.sustainability), 0, 100),
    }));
  eco.counters = { projectsCompleted: 0, protectedCreated: 0,
    eventsResolved: 0, speciesRecovered: 0, planetsStudied: 0,
    investedCoins: 0, ...(eco.counters && typeof eco.counters === 'object'
      ? eco.counters : {}) };
  for (const k of Object.keys(eco.counters)) {
    eco.counters[k] = clampE(numE(eco.counters[k]), 0, 1e12);
  }
  eco.derivedCache = eco.derivedCache && typeof eco.derivedCache === 'object'
    ? eco.derivedCache : neutralEcoDerivedE();
  eco._v16 = 1;
  refreshEcoDerivedE(state);
  return eco;
}
function neutralEcoDerivedE() {
  return { satisfaction: 0, env: 0, productivity: 0, maintenance: 0,
    demand: 0, health: 0, agriculture: 1, tourism: 1, econLimitPct: 0 };
}
const avgE = (rows, fn) => rows.length
  ? rows.reduce((s, r) => s + fn(r), 0) / rows.length : 0;
export function ecoGlobalIndices(state, now) {
  const eco = ensureEcosystems(state, now);
  const regions = ECO_REGIONS.map((d) => eco.regions[d.id]);
  const w = state.world;
  const biodiversity = avgE(regions, (r) => r.biodiversity);
  const vegetation = avgE(regions, (r) => r.vegetation);
  const water = avgE(regions, (r) => r.water);
  const soil = avgE(regions, (r) => r.soil);
  const pollution = avgE(regions, (r) => r.pollution);
  const emissions = avgE(regions, (r) => r.emissions);
  const resources = avgE(regions, (r) => r.resources);
  const renewable = w && w.env ? numE(w.env.renewableShare, 18) : 18;
  const sustainability = clampE((biodiversity + water + soil + vegetation
    + (100 - pollution) + (100 - emissions) + renewable) / 7, 0, 100);
  return { biodiversity: round2E(biodiversity), vegetation: round2E(vegetation),
    water: round2E(water), soil: round2E(soil), air: round2E(100 - pollution),
    pollution: round2E(pollution), emissions: round2E(emissions),
    resources: round2E(resources), renewableShare: round2E(renewable),
    sustainability: round2E(sustainability),
    climateAnomaly: round2E(eco.climateAnomaly),
    protectedShare: round2E(avgE(regions, (r) => r.protectedShare)),
    health: round2E(avgE(regions, (r) => r.health)) };
}
// Consequências proporcionais e limitadas p/ as suas cidades (lidas por
// world.js sem import, padrão do cache espacial da Fase 13).
function refreshEcoDerivedE(state) {
  const eco = state.ecosystems;
  if (!eco || !eco.regions) return neutralEcoDerivedE();
  const home = eco.regions.vale_central;
  const idx = ecoGlobalIndices(state);
  const econLimitPct = clampE(eco.protectedAreas
    .filter((a) => a.regionId === 'vale_central')
    .reduce((s, a) => s + ecoProtectedDef(a.kind).econLimitPct, 0), 0, 6);
  const tourismBonus = clampE(eco.protectedAreas
    .reduce((s, a) => s + ecoProtectedDef(a.kind).tourism, 0), 0, 0.05);
  const health = clampE((home.health - 55) / 18, -3, 3);
  eco.derivedCache = {
    satisfaction: round2E(clampE((home.health - 55) / 16, -3, 3)),
    env: round2E(clampE((home.biodiversity - 55) / 14, -3, 4)),
    productivity: round2E(clampE((idx.sustainability - 52) / 1600
      - econLimitPct / 400, -0.03, 0.03)),
    maintenance: round2E(clampE((home.pollution - 45) / 2200, -0.02, 0.04)),
    demand: round2E(clampE(tourismBonus
      + (home.biodiversity - 55) / 3000, -0.03, 0.05)),
    health: round2E(health),
    agriculture: round2E(clampE(0.85 + home.soil / 400 + home.water / 500
      - home.stress.drought / 300 - home.stress.flood / 350, 0.7, 1.25)),
    tourism: round2E(clampE(0.85 + home.biodiversity / 300 + tourismBonus,
      0.75, 1.3)),
    econLimitPct: round2E(econLimitPct),
  };
  return eco.derivedCache;
}

// Impacto mensurável das suas cidades (estrutura real, agregado).
function playerPressureE(state, now) {
  let stats = null;
  try { stats = computeStats(state, now || state.lastTick || 0); } catch { stats = null; }
  const pop = stats ? stats.population : numE(state.population);
  const pollution = stats ? stats.pollution : 0;
  const green = stats ? stats.green : 0;
  let industrial = 0; let farms = 0; let buildings = 0;
  const snaps = state.empire && Array.isArray(state.empire.cities)
    ? state.empire.cities : [];
  const activeId = state.empire && state.empire.activeCityId;
  const lists = snaps.length
    ? snaps.map((c) => (c.id === activeId ? state.buildings || []
      : c.buildings || []))
    : [state.buildings || []];
  for (const list of lists) for (const b of list) {
    buildings++;
    if (['oficina', 'mineradora', 'fabrica_alimentos', 'fabrica_texteis', 'siderurgica', 'centro_distribuicao', 'usina', 'fabrica_robotica'].includes(b.type)) industrial++;
    if (b.type === 'fazenda') farms++;
  }
  const w = state.world;
  const renewable = w && w.env ? numE(w.env.renewableShare, 18) : 18;
  return {
    population: pop, buildings, industrial, farms,
    pollution: clampE(pollution * 0.55 - green * 0.7 + industrial * 1.1
      + pop / 220, 0, 100),
    emissions: clampE(12 + industrial * 3.2 + pop / 160
      - renewable * 0.35, 2, 100),
    waterUse: clampE(pop / 60 + farms * 2.2 + industrial * 1.6, 0, 100),
    deforestation: clampE(buildings * 0.55 + farms * 1.8 - green * 0.9, 0, 100),
    waste: clampE(pop / 90 + industrial * 1.8 - green * 0.4, 0, 100),
    urbanShare: clampE(6 + buildings * 0.5 + pop / 130, 0, 85),
  };
}
// Pressão de uma civilização simulada conforme a personalidade (Fase 15).
function civPressureE(state, civId) {
  const civ = state.civilizations && state.civilizations.civs
    ? state.civilizations.civs[civId] : null;
  if (!civ) return { pollution: 30, emissions: 30, waterUse: 30,
    deforestation: 25, waste: 28, urbanShare: 22, envWeight: 1 };
  const weights = { ambientalista: 1.9, industrial: 0.5, expansionista: 0.6,
    comercial: 0.8, cientifica: 1.0, diplomatica: 1.0, tecnologica: 0.9,
    isolacionista: 1.0, equilibrada: 1.0 };
  const envW = weights[civ.personality] ?? 1;
  const industryW = civ.personality === 'industrial' ? 1.7
    : civ.personality === 'ambientalista' ? 0.6 : 1.0;
  const scale = clampE(numE(civ.population, 1000000) / 1600000, 0.4, 2.2);
  const economy = numE(civ.economy, 50);
  return {
    pollution: clampE((14 + economy * 0.42 * industryW - envW * 7) * scale, 2, 100),
    emissions: clampE((12 + economy * 0.4 * industryW - envW * 6
      - numE(civ.technology, 40) * 0.08) * scale, 2, 100),
    waterUse: clampE((16 + economy * 0.3) * scale - envW * 4, 2, 100),
    deforestation: clampE((20 + (civ.personality === 'expansionista' ? 16 : 0)
      - envW * 8) * scale, 0, 100),
    waste: clampE((14 + economy * 0.32 - envW * 5) * scale, 2, 100),
    urbanShare: clampE(12 + economy * 0.35 * scale, 4, 85),
    envWeight: envW,
  };
}

function ecoRecordE(state, eco, title, detail, now) {
  eco.events.history.push({ day: eco.day, title: String(title).slice(0, 120),
    detail: String(detail || '').slice(0, 240) });
  if (eco.events.history.length > ECO_LIMITS_E.history) {
    eco.events.history = eco.events.history.slice(-ECO_LIMITS_E.history);
  }
  worldRecordHistory(state, 'ambiente', title, detail, now);
}

// Um dia simulado de ecossistemas (agregado, determinístico).
function stepEcoDayE(state, eco, now) {
  eco.day += 1;
  const day = eco.day;
  const season = seasonOfE(day);
  const w = state.world;
  const env = w && w.env ? w.env : {};
  const stance = env.stance || 'equilibrio';
  const player = playerPressureE(state, now);
  const corridors = {};
  for (const a of eco.protectedAreas) {
    if (a.kind === 'corredor_ecologico') {
      corridors[a.regionId] = (corridors[a.regionId] || 0) + 1;
    }
  }
  // Projetos ativos: manutenção real; sem moedas, pausa (não negativiza).
  const projectFx = {};
  eco.projects = eco.projects.filter((p) => {
    const def = ecoProjectDef(p.kind);
    const upkeep = def.upkeepDay;
    if (state.coins >= upkeep) {
      state.coins -= upkeep;
      p.paused = false;
      const targets = def.scope === 'global'
        ? ECO_REGIONS.map((r) => r.id) : [p.regionId];
      for (const regionId of targets) {
        projectFx[regionId] = projectFx[regionId] || {};
        for (const [k, v] of Object.entries(def.fx)) {
          projectFx[regionId][k] = (projectFx[regionId][k] || 0) + v;
        }
      }
      p.daysLeft -= 1;
    } else p.paused = true;
    if (p.daysLeft <= 0) {
      eco.counters.projectsCompleted += 1;
      ecoRecordE(state, eco, `🌿 Projeto concluído: ${def.name}`,
        'Sustentabilidade com custo e benefício mensuráveis no relatório ambiental.', now);
      return false;
    }
    return true;
  });
  // Áreas protegidas: manutenção diária agregada (pausa de benefícios
  // se o tesouro não cobre — nunca dívida escondida).
  const protectedUpkeep = eco.protectedAreas
    .reduce((s, a) => s + ecoProtectedDef(a.kind).upkeepDay, 0);
  let protectedFunded = true;
  if (protectedUpkeep > 0) {
    if (state.coins >= protectedUpkeep) state.coins -= protectedUpkeep;
    else protectedFunded = false;
  }
  if (protectedFunded && w && w.science) {
    const science = eco.protectedAreas
      .reduce((s, a) => s + ecoProtectedDef(a.kind).scienceDay, 0);
    w.science.points = clampE(numE(w.science.points) + science, 0, 100000);
  }

  for (const def of ECO_REGIONS) {
    const r = eco.regions[def.id];
    const pressure = def.owner === 'player' ? player
      : civPressureE(state, def.owner);
    const fx = projectFx[def.id] || {};
    const refuge = protectedFunded ? r.protectedShare : r.protectedShare * 0.4;
    const corridorBonus = (corridors[def.id] || 0) * 2;
    // Clima gradual: estação + anomalia global + umidade local.
    r.temperature = round2E(def.baseTemp + season.tempDelta
      + eco.climateAnomaly + (r.urbanShare - 20) * 0.012);
    const precipTarget = clampE(26 + r.humidity * 0.55
      * season.precip - Math.max(0, eco.climateAnomaly) * 7
      - r.stress.drought * 0.25, 5, 100);
    r.precip = approachE(r.precip, precipTarget, 0.03);
    r.humidity = approachE(r.humidity,
      def.humidity + (r.vegetation - 55) * 0.18
        - Math.max(0, eco.climateAnomaly) * 3.5, 0.01);
    // Estresses climáticos sustentados (seca/enchente/calor).
    r.stress.drought = clampE(r.stress.drought
      + (r.precip < 38 && r.water < 48 ? 0.55 : -0.45), 0, 100);
    r.stress.flood = clampE(r.stress.flood
      + (r.precip > 82 && r.soil < 55 ? 0.5 : -0.5), 0, 100);
    r.stress.heat = clampE(r.stress.heat
      + (r.temperature > def.baseTemp + 6.5 ? 0.5 : -0.45), 0, 100);
    // Pressões humanas mensuráveis -> índices regionais.
    const stanceAdj = def.owner === 'player'
      ? (stance === 'preservacao' ? -6 : stance === 'exploracao' ? 7 : 0) : 0;
    r.pollution = approachE(r.pollution,
      pressure.pollution + stanceAdj - refuge * 0.25, 0.012);
    r.emissions = approachE(r.emissions,
      pressure.emissions + stanceAdj * 0.7 - refuge * 0.12, 0.012);
    r.urbanShare = approachE(r.urbanShare, pressure.urbanShare, 0.008);
    r.water = approachE(r.water,
      def.water * 0.6 + r.precip * 0.42 - pressure.waterUse * 0.34
        - r.pollution * 0.16 - r.stress.drought * 0.22
        - Math.max(0, eco.climateAnomaly) * 3 + refuge * 0.18, 0.012);
    r.soil = approachE(r.soil,
      def.soil + r.vegetation * 0.22 - pressure.deforestation * 0.26
        - r.pollution * 0.14 - r.stress.flood * 0.12 + refuge * 0.2, 0.01);
    r.resources = approachE(r.resources,
      def.resources + r.soil * 0.15 - pressure.waterUse * 0.12
        - r.urbanShare * 0.18 + refuge * 0.22, 0.006);
    // Efeitos de projetos (rendimento decrescente).
    const dim = (current) => (100 - current) / 100;
    if (fx.vegetation) r.vegetation = clampE(r.vegetation
      + fx.vegetation * dim(r.vegetation), 0, 100);
    if (fx.water) r.water = clampE(r.water + fx.water * dim(r.water), 0, 100);
    if (fx.soil) r.soil = clampE(r.soil + fx.soil * dim(r.soil), 0, 100);
    if (fx.pollution) r.pollution = clampE(r.pollution
      + fx.pollution * (r.pollution / 100), 0, 100);
    if (fx.emissions) r.emissions = clampE(r.emissions
      + fx.emissions * (r.emissions / 100), 0, 100);
    // ---- cadeias ecológicas agregadas (alvos logísticos amortecidos)
    const g = r.groups;
    const climateStress = (r.stress.drought + r.stress.flood
      + r.stress.heat) / 3;
    const habitat = clampE(r.water * 0.3 + r.soil * 0.25
      + (100 - r.pollution) * 0.3 + refuge * 0.35 + corridorBonus, 0, 100);
    // Vegetação: regeneração × desmatamento/pastoreio/estresse.
    const vegTarget = clampE(def.vegetation * 0.55 + habitat * 0.45
      - pressure.deforestation * 0.3 - g.herbivoros * 0.08
      - climateStress * 0.18 + g.polinizadores * 0.08, 4, 98);
    g.vegetacao = approachE(g.vegetacao, vegTarget, 0.008);
    r.vegetation = approachE(r.vegetation, g.vegetacao, 0.012);
    // Polinização: depende de flores (vegetação) e cai com poluição.
    g.polinizadores = approachE(g.polinizadores,
      g.vegetacao * 0.95 + refuge * 0.3 - r.pollution * 0.18
        - climateStress * 0.12, 0.02);
    // Herbívoros: comida (vegetação) × predadores (equilíbrio, sem zero).
    g.herbivoros = approachE(g.herbivoros,
      g.vegetacao * 0.98 - g.predadores * 0.14 + refuge * 0.22
        - r.urbanShare * 0.12, 0.018);
    // Predadores: seguem as presas com atraso; refúgio evita sumiço.
    g.predadores = approachE(g.predadores,
      g.herbivoros * 0.96 + refuge * 0.3 - r.urbanShare * 0.1
        - r.pollution * 0.06, 0.014);
    // Aquáticos/costeiros: água limpa e habitat.
    g.aquaticos = approachE(g.aquaticos,
      r.water * 0.85 + (100 - r.pollution) * 0.18 + refuge * 0.18
        - climateStress * 0.1, 0.016);
    if (def.coastal > 0) {
      g.costeiros = approachE(g.costeiros,
        def.coastal * 0.62 + r.water * 0.34 - r.pollution * 0.2
          + refuge * 0.25 - r.stress.flood * 0.08, 0.016);
    } else g.costeiros = 0;
    if (fx.fauna) {
      for (const key of ['herbivoros', 'predadores', 'aquaticos',
        'polinizadores']) {
        g[key] = clampE(g[key] + fx.fauna * dim(g[key]), 0, 100);
      }
    }
    // Piso de refúgio: com habitat mínimo, nenhum grupo some de vez
    // (migração/recuperação sempre possíveis — sem cascata inevitável).
    const floor = clampE(2 + refuge * 0.12 + corridorBonus * 0.5, 2, 14);
    for (const key of Object.keys(g)) {
      if (key === 'costeiros' && def.coastal === 0) continue;
      if (g[key] < floor && habitat > 18) g[key] = approachE(g[key], floor, 0.03);
    }
    const applicable = Object.keys(g)
      .filter((k) => k !== 'costeiros' || def.coastal > 0);
    const groupAvg = avgE(applicable, (k) => g[k]);
    const weakest = Math.min(...applicable.map((k) => g[k]));
    r.biodiversity = approachE(r.biodiversity,
      groupAvg * 0.78 + weakest * 0.14 + refuge * 0.24
        + (fx.biodiversity ? 6 : 0), 0.02);
    if (fx.biodiversity) r.biodiversity = clampE(r.biodiversity
      + fx.biodiversity * dim(r.biodiversity), 0, 100);
    r.health = round2E(clampE((r.biodiversity + r.water + r.soil
      + r.vegetation + (100 - r.pollution)) / 5 - climateStress * 0.12, 0, 100));
    // Causas identificáveis (relatório honesto, sem caixa-preta).
    const causes = [];
    if (r.pollution > 55) causes.push(`poluição alta (${Math.round(r.pollution)}) pressiona ar, água e fauna`);
    if (pressure.deforestation > 45) causes.push('desmatamento/expansão urbana reduz habitat');
    if (r.stress.drought > 45) causes.push('seca sustentada reduz água e agricultura');
    if (r.stress.flood > 45) causes.push('enchentes frequentes erodem o solo');
    if (r.stress.heat > 45) causes.push('calor extremo estressa espécies e cidades');
    if (refuge >= 18) causes.push(`áreas protegidas (${Math.round(r.protectedShare)}%) sustentam refúgios`);
    if (g.polinizadores < 35) causes.push('polinizadores fracos limitam regeneração e agricultura');
    if (g.predadores < 25 && g.herbivoros > 60) causes.push('poucos predadores: herbívoros pressionam a vegetação');
    if (!causes.length) causes.push('equilíbrio estável: pressões e regeneração se compensam');
    r.causes = causes.slice(0, 4);
    // Civilizações autônomas sofrem o ambiente (efeito pequeno/limitado).
    if (def.owner !== 'player' && state.civilizations
        && state.civilizations.civs[def.owner]) {
      const civ = state.civilizations.civs[def.owner];
      if (civ.society) {
        civ.society.qol = clampE(numE(civ.society.qol, 55)
          + clampE((r.health - 55) / 900, -0.03, 0.03), 0, 100);
      }
    }
  }

  // Clima global gradual: emissões empurram, vegetação/renováveis puxam.
  const idx = ecoGlobalIndices(state);
  const renewable = numE(env.renewableShare, 18);
  // A região do jogador pesa mais no clima (impacto local mensurável).
  const homeEmissions = eco.regions.vale_central
    ? eco.regions.vale_central.emissions : idx.emissions;
  const weightedEmissions = (idx.emissions * 6 + homeEmissions * 3) / 9;
  eco.climateAnomaly = clampE(eco.climateAnomaly
    + (weightedEmissions - 36) * 0.00006 - (idx.vegetation - 58) * 0.000006
    - renewable * 0.0000016, -0.5, 4);
  // Integração com o ambiente global existente (Fase 9): mistura suave,
  // sem apagar a simulação anterior.
  if (w && w.env) {
    w.env.biodiversity = clampE(numE(w.env.biodiversity, idx.biodiversity)
      + (idx.biodiversity - numE(w.env.biodiversity, idx.biodiversity)) * 0.08, 0, 100);
    w.env.water = clampE(numE(w.env.water, idx.water)
      + (idx.water - numE(w.env.water, idx.water)) * 0.08, 0, 100);
    w.env.climate = clampE(numE(w.env.climate, eco.climateAnomaly)
      + (eco.climateAnomaly - numE(w.env.climate, eco.climateAnomaly)) * 0.1, -0.5, 4);
    w.env.sustainability = Math.round(clampE(
      numE(w.env.sustainability, idx.sustainability)
      + (idx.sustainability - numE(w.env.sustainability, idx.sustainability)) * 0.08, 0, 100));
  }

  stepEcoPlanetsE(state, eco, now);
  maybeEcoEventE(state, eco, now);
  if (day % 30 === 0) {
    const sample = ecoGlobalIndices(state);
    eco.series.push({ day, biodiversity: sample.biodiversity,
      air: sample.air, water: sample.water, soil: sample.soil,
      emissions: sample.emissions, vegetation: sample.vegetation,
      sustainability: sample.sustainability });
    if (eco.series.length > ECO_LIMITS_E.series) {
      eco.series = eco.series.slice(-ECO_LIMITS_E.series);
    }
  }
  refreshEcoDerivedE(state);
}

// Ecossistemas extraterrestres: estudo, habitabilidade (Fase 14),
// colônias (Fase 13) e vida apenas onde justificado/rotulado fictício.
function stepEcoPlanetsE(state, eco, now) {
  const explored = state.space && state.space.explored ? state.space.explored : {};
  const colonies = state.space && Array.isArray(state.space.colonies)
    ? state.space.colonies : [];
  const habitability = state.cosmos && state.cosmos.habitability
    ? state.cosmos.habitability : {};
  const terraform = state.cosmos && Array.isArray(state.cosmos.terraform)
    ? state.cosmos.terraform : [];
  for (const destId of Object.keys(ECO_PLANETS_E)) {
    const def = ECO_PLANETS_E[destId];
    const p = eco.planets[destId];
    const knowledge = clampE(numE(explored[destId]
      && explored[destId].knowledge), 0, 100);
    const colonyPop = colonies.filter((c) => c.destId === destId)
      .reduce((s, c) => s + numE(c.pop), 0);
    p.colonyPop = colonyPop;
    const terraformBoost = terraform
      .filter((t) => t.targetId === destId && t.status === 'done').length * 6
      + terraform.filter((t) => t.targetId === destId && t.status === 'active')
        .reduce((s, t) => s + numE(t.progress) / 100 * 3, 0);
    p.habitability = approachE(p.habitability,
      Math.max(def.habitability, numE(habitability[destId], def.habitability))
        + terraformBoost, 0.01);
    p.pollution = approachE(p.pollution,
      clampE(colonyPop / 90, 0, 70), 0.01);
    p.resources = approachE(p.resources,
      def.resources - colonyPop / 220 + p.habitability * 0.08, 0.004);
    p.water = approachE(p.water,
      def.water + (p.habitability - def.habitability) * 0.35
        - colonyPop / 400, 0.006);
    // Descoberta de vida fictícia: só com estudo/exploração reais.
    if (p.lifeStatus === 'sem_vida_conhecida' && def.nativeLife
        && knowledge >= 60 && p.studied >= 40) {
      p.lifeStatus = def.nativeLife;
      p.biodiversity = def.nativeLife === 'ecossistema_ficticio' ? 42 : 18;
      p.vegetation = def.nativeLife === 'ecossistema_ficticio' ? 46 : 4;
      p.fauna = def.nativeLife === 'ecossistema_ficticio' ? 38 : 6;
      ecoRecordE(state, eco,
        `🔭 Vida fictícia descoberta em ${destId} (ficção do jogo)`,
        'Estudo de ambiente desconhecido revelou um ecossistema próprio — rotulado fictício, sem presumir vida em outros mundos.', now);
    }
    // Ecossistema introduzido: terraformação + colônia reais, gradual.
    if (p.lifeStatus === 'sem_vida_conhecida' && colonyPop > 0
        && p.habitability >= 55) {
      p.lifeStatus = 'introduzido';
      ecoRecordE(state, eco, `🌱 Ecossistema introduzido em ${destId}`,
        'Habitabilidade e colônia reais permitiram introduzir vida de forma gradual e monitorada.', now);
    }
    if (p.lifeStatus !== 'sem_vida_conhecida') {
      const capacity = clampE(p.habitability * 0.75 + p.water * 0.25
        - p.pollution * 0.3, 3, 96);
      p.vegetation = approachE(p.vegetation, capacity, 0.008);
      p.fauna = approachE(p.fauna, p.vegetation * 0.8, 0.006);
      p.biodiversity = approachE(p.biodiversity,
        (p.vegetation + p.fauna) / 2, 0.008);
    }
    p.causes = [def.note,
      colonyPop > 0 ? `colônia com ${Math.round(colonyPop)} hab. pressiona recursos locais`
        : 'sem colônia: impacto humano nulo',
      p.lifeStatus === 'sem_vida_conhecida'
        ? 'nenhuma vida conhecida (não presumida)'
        : `vida ${p.lifeStatus.replaceAll('_', ' ')} monitorada`];
  }
}

// Eventos de condições reais, espaçados, com decisão do jogador.
function maybeEcoEventE(state, eco, now) {
  if (eco.events.pending) return;
  if (eco.day - eco.events.lastDay < ECO_LIMITS_E.eventCooldownDays) return;
  const rng = rngForE(state.citySeed || state.cityName || 'eco', eco.day, 'eco-event');
  const candidates = [];
  for (const def of ECO_REGIONS) {
    const r = eco.regions[def.id];
    const applicable = Object.keys(r.groups)
      .filter((k) => k !== 'costeiros' || def.coastal > 0);
    const weakest = applicable.reduce((a, b) =>
      (r.groups[a] <= r.groups[b] ? a : b));
    if (r.groups[weakest] < 22) {
      candidates.push({ kind: 'risco_extincao', regionId: def.id, group: weakest, weight: 3 });
    }
    if (r.biodiversity > 72 && r.health > 68) {
      candidates.push({ kind: 'recuperacao_especie', regionId: def.id, group: weakest, weight: 1 });
    }
    if (r.groups.herbivoros > 72 && r.groups.predadores < 28) {
      candidates.push({ kind: 'desequilibrio', regionId: def.id, group: 'predadores', weight: 2 });
    }
    if (r.stress.drought > 62) candidates.push({ kind: 'seca', regionId: def.id, weight: 3 });
    if (r.stress.flood > 62) candidates.push({ kind: 'enchente', regionId: def.id, weight: 3 });
    if (r.stress.heat > 62) candidates.push({ kind: 'onda_calor', regionId: def.id, weight: 2 });
    if (r.water < 34) candidates.push({ kind: 'escassez_agua', regionId: def.id, weight: 3 });
    if (r.health > 74 && r.protectedShare >= 14) {
      candidates.push({ kind: 'recuperacao_ecossistema', regionId: def.id, weight: 1 });
    }
  }
  const researchCenters = eco.protectedAreas
    .filter((a) => a.kind === 'centro_pesquisa').length;
  if (researchCenters > 0 && ecoGlobalIndices(state).biodiversity > 55) {
    candidates.push({ kind: 'descoberta_biologica',
      regionId: eco.protectedAreas.find((a) => a.kind === 'centro_pesquisa').regionId,
      weight: 1 });
  }
  if (!candidates.length) return;
  candidates.sort((a, b) => (b.weight + rng()) - (a.weight + rng()));
  const chosen = candidates[0];
  eco.events.pending = { kind: chosen.kind, regionId: chosen.regionId,
    group: chosen.group || null, day: eco.day };
  eco.events.lastDay = eco.day;
  const def = ECO_EVENT_DEFS_E[chosen.kind];
  ecoRecordE(state, eco,
    `${def.name} — ${ecoRegionDef(chosen.regionId).name}`,
    'Evento de condições reais da simulação; decida na aba 🌿 Ecossistemas.', now);
}

export function ecoStepDays(state, days, now) {
  const eco = ensureEcosystems(state, now);
  const total = clampE(Math.floor(numE(days)), 0, 36500);
  for (let i = 0; i < total; i++) stepEcoDayE(state, eco, now);
  return eco;
}
export function ecoEmpireTick(state, dtMin, now) {
  if (dtMin <= 0) return [];
  const eco = ensureEcosystems(state, now);
  const elapsedHours = (now - (eco.lastAt || now)) / 3600000;
  if (elapsedHours < 1) return [];
  const hours = Math.min(24, elapsedHours);
  eco.lastAt = elapsedHours > 24 ? now : (eco.lastAt || now) + hours * 3600000;
  eco.hourCarry += hours;
  const days = Math.floor(eco.hourCarry / 24);
  if (days <= 0) return [];
  eco.hourCarry -= days * 24;
  const before = eco.events.history.length;
  for (let i = 0; i < days; i++) stepEcoDayE(state, eco, now);
  return eco.events.history.slice(before).map((e) => `🌿 ${e.title}`);
}
export function ecoOffline(state, offlineResult, now) {
  const eco = ensureEcosystems(state, now);
  if (!offlineResult || offlineResult.elapsedMs <= 60000) return [];
  // Mesmo teto de 8h do restante do jogo (effectiveMs já vem limitado).
  const hours = (offlineResult.effectiveMs / 3600000) * 0.5;
  eco.hourCarry += hours;
  const days = Math.floor(eco.hourCarry / 24);
  eco.lastAt = now;
  if (days <= 0) return [];
  eco.hourCarry -= days * 24;
  const before = eco.events.history.length;
  for (let i = 0; i < days; i++) stepEcoDayE(state, eco, now);
  return eco.events.history.slice(before).map((e) => `🌿 ${e.title}`);
}

// ---------- ações do jogador ----------
export function startEcoProject(state, kind, regionId, now) {
  const eco = ensureEcosystems(state, now);
  const def = ecoProjectDef(kind);
  if (!def) return { ok: false, error: 'Projeto de sustentabilidade desconhecido.' };
  const target = def.scope === 'global' ? 'global' : regionId;
  if (def.scope === 'region' && !ecoRegionDef(target)) {
    return { ok: false, error: 'Escolha uma região válida.' };
  }
  if (eco.projects.length >= ECO_LIMITS_E.projectsActive) {
    return { ok: false, error: `Limite de ${ECO_LIMITS_E.projectsActive} projetos ativos.` };
  }
  if (eco.projects.some((p) => p.kind === kind && p.regionId === target)) {
    return { ok: false, error: 'Este projeto já está ativo nesta região.' };
  }
  if (state.coins < def.coins) return { ok: false, error: 'Moedas insuficientes.' };
  state.coins -= def.coins;
  eco.counters.investedCoins += def.coins;
  const project = { id: `eco-${kind}-${eco.day}-${eco.projects.length}`,
    kind, regionId: target, daysLeft: def.days, totalDays: def.days,
    paused: false, startedDay: eco.day };
  eco.projects.push(project);
  addLedger(state, 'environment', `Sustentabilidade: ${def.name}`, -def.coins, 0, now);
  ecoRecordE(state, eco, `🌿 Projeto iniciado: ${def.name}`,
    `${def.desc} Custo 🪙 ${def.coins} + manutenção 🪙 ${def.upkeepDay}/dia por ${def.days} dias.`, now);
  return { ok: true, project, cost: def.coins };
}
export function cancelEcoProject(state, projectId, now) {
  const eco = ensureEcosystems(state, now);
  const before = eco.projects.length;
  eco.projects = eco.projects.filter((p) => p.id !== projectId);
  if (eco.projects.length === before) {
    return { ok: false, error: 'Projeto não encontrado.' };
  }
  ecoRecordE(state, eco, '🌿 Projeto de sustentabilidade cancelado',
    'Sem reembolso do investimento inicial; a manutenção diária cessa.', now);
  return { ok: true };
}
export function createProtectedArea(state, kind, regionId, now) {
  const eco = ensureEcosystems(state, now);
  const def = ecoProtectedDef(kind);
  if (!def) return { ok: false, error: 'Tipo de proteção desconhecido.' };
  const regionDef = ecoRegionDef(regionId);
  if (!regionDef) return { ok: false, error: 'Escolha uma região válida.' };
  if (eco.protectedAreas.length >= ECO_LIMITS_E.protectedTotal) {
    return { ok: false, error: 'Limite de áreas protegidas atingido.' };
  }
  const region = eco.regions[regionId];
  if (region.protectedShare + def.share > ECO_LIMITS_E.protectedShareMax) {
    return { ok: false,
      error: `A região já tem ${Math.round(region.protectedShare)}% protegido (teto ${ECO_LIMITS_E.protectedShareMax}%).` };
  }
  if (state.coins < def.coins) return { ok: false, error: 'Moedas insuficientes.' };
  state.coins -= def.coins;
  eco.counters.investedCoins += def.coins;
  eco.counters.protectedCreated += 1;
  region.protectedShare = clampE(region.protectedShare + def.share,
    0, ECO_LIMITS_E.protectedShareMax);
  const area = { id: `prot-${kind}-${eco.day}-${eco.protectedAreas.length}`,
    kind, regionId, createdDay: eco.day };
  eco.protectedAreas.push(area);
  addLedger(state, 'environment', `Proteção ambiental: ${def.name}`, -def.coins, 0, now);
  ecoRecordE(state, eco, `${def.name}: nova área em ${regionDef.name}`,
    `${def.desc} Limite econômico local declarado: −${def.econLimitPct}% de atividade na região; manutenção 🪙 ${def.upkeepDay}/dia.`, now);
  refreshEcoDerivedE(state);
  return { ok: true, area, cost: def.coins,
    econLimitPct: def.econLimitPct, protectedShare: region.protectedShare };
}
export function removeProtectedArea(state, areaId, now) {
  const eco = ensureEcosystems(state, now);
  const area = eco.protectedAreas.find((a) => a.id === areaId);
  if (!area) return { ok: false, error: 'Área protegida não encontrada.' };
  const def = ecoProtectedDef(area.kind);
  eco.protectedAreas = eco.protectedAreas.filter((a) => a.id !== areaId);
  const region = eco.regions[area.regionId];
  region.protectedShare = clampE(region.protectedShare - def.share,
    0, ECO_LIMITS_E.protectedShareMax);
  ecoRecordE(state, eco, `${def.name} removida em ${ecoRegionDef(area.regionId).name}`,
    'Proteção encerrada sem reembolso; o limite econômico local também cessa.', now);
  refreshEcoDerivedE(state);
  return { ok: true };
}
export function resolveEcoEvent(state, optionId, now) {
  const eco = ensureEcosystems(state, now);
  const pending = eco.events.pending;
  if (!pending) return { ok: false, error: 'Nenhum evento ambiental pendente.' };
  const def = ECO_EVENT_DEFS_E[pending.kind];
  const option = def.options.find((o) => o.id === optionId);
  if (!option) return { ok: false, error: 'Opção inválida.' };
  if (option.coins < 0 && state.coins < -option.coins) {
    return { ok: false, error: 'Moedas insuficientes para esta decisão.' };
  }
  state.coins += option.coins;
  eco.counters.investedCoins += Math.max(0, -option.coins);
  eco.counters.eventsResolved += 1;
  const r = eco.regions[pending.regionId];
  const invested = option.coins < 0;
  if (pending.kind === 'risco_extincao' && pending.group) {
    r.groups[pending.group] = clampE(r.groups[pending.group]
      + (invested ? 7 : 1), 0, 100);
    if (invested) eco.counters.speciesRecovered += 1;
  } else if (pending.kind === 'seca') {
    r.stress.drought = clampE(r.stress.drought - (invested ? 28 : 8), 0, 100);
    r.water = clampE(r.water + (invested ? 5 : 1), 0, 100);
  } else if (pending.kind === 'enchente') {
    r.stress.flood = clampE(r.stress.flood - (invested ? 30 : 12), 0, 100);
    r.soil = clampE(r.soil + (invested ? 4 : 1), 0, 100);
  } else if (pending.kind === 'onda_calor') {
    r.stress.heat = clampE(r.stress.heat - (invested ? 26 : 10), 0, 100);
  } else if (pending.kind === 'escassez_agua') {
    r.water = clampE(r.water + (invested ? 8 : 2), 0, 100);
  } else if (pending.kind === 'desequilibrio') {
    r.groups.predadores = clampE(r.groups.predadores + (invested ? 6 : 1), 0, 100);
    r.protectedShare = clampE(r.protectedShare + (invested ? 2 : 0),
      0, ECO_LIMITS_E.protectedShareMax);
  } else if (pending.kind === 'descoberta_biologica') {
    if (state.world && state.world.science) {
      state.world.science.points = clampE(
        numE(state.world.science.points) + (invested ? 60 : 20), 0, 100000);
    }
    r.biodiversity = clampE(r.biodiversity + 2, 0, 100);
  } else if (pending.kind === 'recuperacao_especie'
      || pending.kind === 'recuperacao_ecossistema') {
    r.biodiversity = clampE(r.biodiversity + (invested ? 4 : 1), 0, 100);
    eco.counters.speciesRecovered += 1;
  }
  eco.events.pending = null;
  addLedger(state, 'environment', `Evento ambiental: ${def.name}`,
    option.coins, 0, now);
  ecoRecordE(state, eco, `${def.name} — decisão: ${option.label}`,
    option.note, now);
  refreshEcoDerivedE(state);
  return { ok: true, event: pending, option };
}
export function studyPlanetEcosystem(state, destId, now) {
  const eco = ensureEcosystems(state, now);
  const def = ECO_PLANETS_E[destId];
  const dest = SPACE_DESTINATIONS.find((d) => d.id === destId);
  if (!def || !dest) return { ok: false, error: 'Destino desconhecido.' };
  const explored = state.space && state.space.explored
    ? state.space.explored[destId] : null;
  const knowledge = explored ? numE(explored.knowledge) : 0;
  if (knowledge < 25) {
    return { ok: false,
      error: `Explore ${dest.name} antes (conhecimento ${Math.round(knowledge)}/25): estudo de ambiente desconhecido exige dados reais de missão.` };
  }
  const cost = 8000;
  if (state.coins < cost) return { ok: false, error: 'Moedas insuficientes.' };
  state.coins -= cost;
  eco.counters.investedCoins += cost;
  eco.counters.planetsStudied += 1;
  const p = eco.planets[destId];
  p.studied = clampE(p.studied + 34, 0, 100);
  addLedger(state, 'environment', `Estudo de ecossistema: ${dest.name}`, -cost, 0, now);
  ecoRecordE(state, eco, `🔭 Estudo ambiental de ${dest.name}`,
    `${def.note} Estudo em ${Math.round(p.studied)}%; vida nunca é presumida.`, now);
  return { ok: true, planet: p, cost };
}

// ---------- painel/relatório ----------
export function ecosystemsPanel(state, now) {
  const eco = ensureEcosystems(state, now);
  const season = seasonOfE(eco.day);
  const indices = ecoGlobalIndices(state, now);
  const player = playerPressureE(state, now);
  const regions = ECO_REGIONS.map((def) => {
    const r = eco.regions[def.id];
    const pressure = def.owner === 'player' ? player
      : civPressureE(state, def.owner);
    return { ...def, ...r, temperature: round2E(r.temperature),
      causes: (r.causes && r.causes.length) ? [...r.causes]
        : ['equilíbrio estável: pressões e regeneração se compensam'],
      groups: Object.fromEntries(Object.entries(r.groups)
        .map(([k, v]) => [k, round2E(v)])),
      groupLabels: ECO_GROUPS_E, pressure: {
        pollution: round2E(pressure.pollution),
        emissions: round2E(pressure.emissions),
        waterUse: round2E(pressure.waterUse),
        deforestation: round2E(pressure.deforestation),
        waste: round2E(pressure.waste) },
      speciesRichness: Math.round(clampE(r.biodiversity * 2.4
        + r.protectedShare * 1.2, 0, 320)) };
  });
  const planets = Object.keys(ECO_PLANETS_E).map((destId) => {
    const dest = SPACE_DESTINATIONS.find((d) => d.id === destId);
    const explored = state.space && state.space.explored
      ? state.space.explored[destId] : null;
    return { ...eco.planets[destId], name: dest ? dest.name : destId,
      emoji: dest ? dest.emoji : '🪐', note: ECO_PLANETS_E[destId].note,
      knowledge: explored ? round2E(numE(explored.knowledge)) : 0,
      fictional: true };
  });
  const pending = eco.events.pending ? {
    ...eco.events.pending,
    def: ECO_EVENT_DEFS_E[eco.events.pending.kind],
    regionName: ecoRegionDef(eco.events.pending.regionId).name } : null;
  const causes = [];
  if (indices.pollution > 50) causes.push('Poluição média alta: indústria e resíduos pressionam ar e água.');
  if (indices.emissions > 50) causes.push('Emissões altas: a anomalia climática sobe devagar e estressa regiões.');
  if (indices.biodiversity < 45) causes.push('Biodiversidade baixa: habitat fragmentado e grupos fracos pedem proteção.');
  if (indices.protectedShare >= 16) causes.push('Rede de áreas protegidas relevante sustenta refúgios e turismo de natureza.');
  if (player.deforestation > 45) causes.push('Suas cidades expandem sobre habitat: verde urbano e corredores compensam.');
  if (!causes.length) causes.push('Equilíbrio geral estável: pressões humanas e regeneração se compensam no momento.');
  return {
    day: eco.day, year: Math.floor(eco.day / 360) + 1,
    season: { id: season.id, name: season.name },
    indices, regions, planets,
    projects: eco.projects.map((p) => ({ ...p, def: ecoProjectDef(p.kind) })),
    projectCatalog: ECO_PROJECTS,
    protectedAreas: eco.protectedAreas.map((a) => ({
      ...a, def: ecoProtectedDef(a.kind),
      regionName: ecoRegionDef(a.regionId).name })),
    protectedCatalog: ECO_PROTECTED_KINDS,
    pendingEvent: pending,
    history: [...eco.events.history].reverse(),
    series: eco.series, counters: eco.counters,
    derived: eco.derivedCache, causes,
    playerPressure: { population: player.population,
      pollution: round2E(player.pollution),
      emissions: round2E(player.emissions),
      waterUse: round2E(player.waterUse),
      deforestation: round2E(player.deforestation),
      waste: round2E(player.waste), urbanShare: round2E(player.urbanShare) },
    honestyNote: 'Ecossistemas agregados por regras determinísticas '
      + '(espelho offline): regiões das civilizações simuladas e vida '
      + 'extraterrestre fictícia são rotuladas como tais; com servidor, '
      + 'a fonte autoritativa é /api/ecosystems. Hoje há ~zero '
      + 'jogadores reais.',
  };
}
export function ecoMetric(state, metric, now) {
  const eco = ensureEcosystems(state, now);
  if (metric === 'eco16Projects') return eco.counters.projectsCompleted;
  if (metric === 'eco16Protected') return eco.counters.protectedCreated;
  if (metric === 'eco16Events') return eco.counters.eventsResolved;
  if (metric === 'eco16Biodiversity') {
    return Math.floor(ecoGlobalIndices(state, now).biodiversity);
  }
  return 0;
}
