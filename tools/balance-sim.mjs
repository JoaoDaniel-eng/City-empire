// City Empire — simulação de balanceamento de longo prazo (Fase 4).
// Jogador automatizado com estratégia razoável, SEM gastar dinheiro real e
// SEM usar gemas para acelerar: constrói em ordem de prioridade quando pode
// pagar, coleta, resgata missões, expande e desbloqueia regiões.
// Uso: node tools/balance-sim.mjs [dias]
import {
  createState, placeBuilding, canPlace, collectBuilding, accrue, computeStats,
  expandTerritory, expansionCost, unlockRegion, claimMission, missionProgress,
  upgradeBuilding, upgradeCost, isReady,
} from '../src/core/sim.js';
import { BUILDINGS, MISSIONS, REGIONS } from '../src/data/buildings.js';

const DAYS = Number(process.argv[2] || 14);
const T0 = 1_700_000_000_000;
const STEP_MIN = 30;

// Prioridade de construção de um jogador comum (repete até encher/encarecer).
const PLAN = [
  'prefeitura', 'residencia', 'mercado', 'residencia', 'parque', 'escola', 'posto',
  'oficina', 'residencia', 'usina', 'mercado', 'fazenda', 'padaria', 'residencia',
  'deposito', 'torre_agua', 'casa_geminada', 'delegacia', 'bombeiros', 'loja_roupas',
  'residencia', 'mercado', 'fabrica_alimentos', 'praca', 'casa_geminada',
  'predio_residencial', 'restaurante', 'saneamento', 'reciclagem', 'terminal_onibus',
  'garagem_caminhoes', 'mineradora', 'cinema', 'centro_social', 'predio_residencial',
  'mercado', 'condominio', 'banco', 'fabrica_texteis', 'museu', 'centro_distribuicao',
  'hospital', 'universidade', 'usina_solar', 'hotel', 'torre_residencial',
  'shopping', 'estadio', 'parque_aquatico', 'siderurgica', 'mansao',
  'monumento_fundadores', 'torre_relogio', 'estatua_cidade', 'arco_triunfo',
];

function findSpot(state, type, now) {
  const size = BUILDINGS[type].size;
  for (let y = 0; y <= state.gridSize - size; y++) {
    for (let x = 0; x <= state.gridSize - size; x++) {
      if (canPlace(state, type, x, y).ok) return { x, y };
    }
  }
  return null;
}

export function runBalanceSim(days = DAYS) {
  const state = createState(T0);
  let now = T0;
  let planIndex = 0;
  const milestones = [];
  const seenLevels = new Set([1]);
  const totalSteps = Math.round((days * 24 * 60) / STEP_MIN);
  let firstExpansionAt = null;
  let coinsSpent = 0;

  for (let step = 0; step < totalSteps; step++) {
    now += STEP_MIN * 60 * 1000;
    accrue(state, now, () => 0.99); // sem crises na simulação de ritmo
    // Sessões realistas: o jogador entra a cada ~4h para coletar/construir.
    // (Coletar a cada 30 min inflaria o tesouro e não representa o uso real.)
    if (step % 8 !== 7) {
      const statsIdle = computeStats(state, now);
      if (!seenLevels.has(statsIdle.cityLevel)) {
        seenLevels.add(statsIdle.cityLevel);
        milestones.push({ level: statsIdle.cityLevel,
          hours: Math.round(((now - T0) / 3600000) * 10) / 10,
          population: Math.round(statsIdle.population),
          buildings: state.buildings.length, coins: Math.floor(state.coins) });
      }
      continue;
    }
    // coleta tudo
    for (const b of [...state.buildings]) {
      if (isReady(b, now) && b.stored >= 1) collectBuilding(state, b.id, now);
    }
    // resgata missões permanentes
    for (const m of MISSIONS) {
      const p = missionProgress(state, m, now);
      if (p.done && !p.claimed) claimMission(state, m.id, now);
    }
    // expande quando sobra caixa
    const expCost = expansionCost(state);
    if (expCost !== null && state.coins > expCost * 1.6) {
      if (expandTerritory(state, now).ok && firstExpansionAt === null) {
        firstExpansionAt = (now - T0) / 3600000;
      }
    }
    // desbloqueia regiões quando possível
    for (const region of REGIONS) {
      if (!state.regionsUnlocked.includes(region.id) && state.coins > region.unlock.cost * 1.5) {
        unlockRegion(state, region.id, now);
      }
    }
    // constrói o próximo do plano se der (tenta alguns itens à frente)
    for (let tries = 0; tries < 6 && planIndex < PLAN.length; tries++) {
      const type = PLAN[planIndex];
      const def = BUILDINGS[type];
      const stats = computeStats(state, now);
      if (def.unlockLevel > stats.cityLevel) break;
      const spot = findSpot(state, type, now);
      if (!spot) break;
      const before = state.coins;
      const r = placeBuilding(state, type, spot.x, spot.y, now, 0);
      if (!r.ok) break;
      coinsSpent += before - state.coins;
      planIndex++;
    }
    // melhoria ocasional do edifício produtivo mais barato
    if (step % 48 === 47) {
      const candidates = state.buildings
        .filter((b) => b.level < 5 && isReady(b, now) && BUILDINGS[b.type].rate > 0)
        .sort((a, b) => upgradeCost(a) - upgradeCost(b));
      if (candidates.length && state.coins > upgradeCost(candidates[0]) * 2) {
        upgradeBuilding(state, candidates[0].id, now);
      }
    }
    const stats = computeStats(state, now);
    if (!seenLevels.has(stats.cityLevel)) {
      seenLevels.add(stats.cityLevel);
      milestones.push({
        level: stats.cityLevel,
        hours: Math.round(((now - T0) / 3600000) * 10) / 10,
        population: Math.round(stats.population),
        buildings: state.buildings.length,
        coins: Math.floor(state.coins),
      });
    }
  }

  const stats = computeStats(state, now);
  return {
    days,
    buildings: state.buildings.length,
    planBuilt: planIndex,
    cityLevel: stats.cityLevel,
    population: Math.round(stats.population),
    housing: Math.round(stats.housing),
    coins: Math.floor(state.coins),
    gems: state.gems,
    collectedTotal: Math.floor(state.stats.collected),
    coinsSpentOnBuildings: coinsSpent,
    productionPerMin: Math.round(stats.totalRate * stats.productivity * 10) / 10,
    financeNetPerMin: Math.round(stats.finance.net * 10) / 10,
    satisfaction: stats.satisfaction,
    regionsUnlocked: state.regionsUnlocked.length,
    territory: `${state.gridSize}x${state.gridSize}`,
    firstExpansionHours: firstExpansionAt === null ? null : Math.round(firstExpansionAt * 10) / 10,
    milestones,
    treasuryDeficit: Math.floor(state.treasuryDeficit || 0),
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  console.log(JSON.stringify(runBalanceSim(), null, 2));
}
