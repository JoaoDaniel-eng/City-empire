// City Empire — validação de save no servidor (Fase 3, anti-fraude)
// O servidor NÃO confia no cliente: reutiliza a própria simulação do jogo
// para interpretar o save, rejeita valores absurdos e calcula as métricas
// de ranking a partir do save validado. Suspeitas são registradas para
// análise — ninguém é punido automaticamente (GDD Fase 3 §5).
import { deserializeState, computeStats, SAVE_VERSION } from '../src/core/sim.js';
import { BUILDINGS } from '../src/data/buildings.js';

export const SAVE_LIMITS = {
  coins: 50_000_000,
  gems: 1_000_000,
  eventTokens: 1_000_000,
  buildings: 1000,
  managers: 200,
  population: 100_000,
  collected: 1_000_000_000,
  gridSizes: [8, 12, 16],
  futureClockMs: 24 * 3600 * 1000, // maxSeen mais de 1 dia no futuro = relógio adulterado
};

export function validateSave(rawSave, now = Date.now()) {
  const problems = [];
  if (!rawSave || typeof rawSave !== 'object' || Array.isArray(rawSave)) {
    return { ok: false, problems: ['save não é um objeto'] };
  }
  if (![1, 2, SAVE_VERSION].includes(rawSave.version)) {
    problems.push(`versão de save desconhecida: ${rawSave.version}`);
  }
  for (const field of ['coins', 'gems']) {
    if (typeof rawSave[field] !== 'number' || !Number.isFinite(rawSave[field])) {
      problems.push(`${field} inválido`);
    } else if (rawSave[field] < 0) {
      problems.push(`${field} negativo`);
    } else if (rawSave[field] > SAVE_LIMITS[field]) {
      problems.push(`${field} acima do limite plausível (${rawSave[field]})`);
    }
  }
  if (typeof rawSave.eventTokens === 'number' && (rawSave.eventTokens < 0 || rawSave.eventTokens > SAVE_LIMITS.eventTokens)) {
    problems.push('eventTokens fora do limite plausível');
  }
  if (!Array.isArray(rawSave.buildings)) {
    problems.push('buildings inválido');
  } else {
    if (rawSave.buildings.length > SAVE_LIMITS.buildings) problems.push('edifícios demais');
    const unknown = rawSave.buildings.filter((b) => !b || !BUILDINGS[b.type]);
    if (unknown.length) problems.push(`${unknown.length} edifício(s) de tipo desconhecido`);
    const badLevel = rawSave.buildings.filter((b) => b && (typeof b.level !== 'number' || b.level < 1 || b.level > 5));
    if (badLevel.length) problems.push('nível de edifício fora de 1–5');
    const badPos = rawSave.buildings.filter((b) => b && (typeof b.x !== 'number' || typeof b.y !== 'number'
      || b.x < 0 || b.y < 0 || b.x > 64 || b.y > 64));
    if (badPos.length) problems.push('posição de edifício inválida');
  }
  if (!SAVE_LIMITS.gridSizes.includes(rawSave.gridSize)) problems.push('gridSize inválido');
  if (typeof rawSave.population === 'number' && (rawSave.population < 0 || rawSave.population > SAVE_LIMITS.population)) {
    problems.push('população fora do limite plausível');
  }
  if (Array.isArray(rawSave.managers) && rawSave.managers.length > SAVE_LIMITS.managers) {
    problems.push('gestores demais');
  }
  const collected = rawSave.stats && rawSave.stats.collected;
  if (typeof collected === 'number' && (collected < 0 || collected > SAVE_LIMITS.collected)) {
    problems.push('estatística de coleta fora do limite plausível');
  }
  if (rawSave.empire && Array.isArray(rawSave.empire.cities)) {
    if (rawSave.empire.cities.length > 4) problems.push('cidades demais no império');
    for (const c of rawSave.empire.cities) {
      if (!c || !Array.isArray(c.buildings)) { problems.push('cidade do império inválida'); break; }
      if (c.buildings.length > SAVE_LIMITS.buildings) problems.push('edifícios demais numa cidade');
      if (c.buildings.some((b) => !b || !BUILDINGS[b.type])) problems.push('edifício desconhecido numa cidade');
      if (typeof c.population === 'number' && (c.population < 0 || c.population > SAVE_LIMITS.population)) {
        problems.push('população de cidade fora do limite plausível');
      }
      if (c.stock && ((c.stock.raw || 0) < 0 || (c.stock.goods || 0) < 0
        || (c.stock.raw || 0) > 10_000_000 || (c.stock.goods || 0) > 10_000_000)) {
        problems.push('estoque de cidade fora do limite plausível');
      }
    }
  }
  if (typeof rawSave.maxSeen === 'number' && rawSave.maxSeen > now + SAVE_LIMITS.futureClockMs) {
    problems.push('relógio do aparelho muito no futuro');
  }
  if (problems.length) return { ok: false, problems };

  // Interpreta com a simulação real (migra v1 -> v2 se preciso).
  const { state, recovered } = deserializeState(JSON.stringify(rawSave), now);
  if (recovered) return { ok: false, problems: ['save corrompido ou incompatível'] };

  const stats = computeStats(state, now);
  const summary = {
    cityName: state.cityName,
    coins: Math.floor(state.coins),
    gems: Math.floor(state.gems),
    buildings: state.buildings.length,
    level: stats.cityLevel,
    population: stats.population,
    satisfaction: stats.satisfaction,
    saveVersion: state.version,
  };
  const empireCities = (state.empire && state.empire.cities) || [];
  const empirePopulation = empireCities.length > 1
    ? empireCities.reduce((a, c) => a + Math.floor(c.population || 0), 0)
    : stats.population;
  const empireBuildings = empireCities.length > 1
    ? empireCities.reduce((a, c) => a + (c.buildings || []).length, 0)
    : state.buildings.length;
  const metrics = {
    level: stats.cityLevel,
    population: empirePopulation,
    development: empireBuildings * 10 + stats.cityLevel * 100 + (state.regionsUnlocked || []).length * 50
      + Math.max(0, empireCities.length - 1) * 200,
    economy: Math.floor((state.stats.collected || 0) + state.coins),
    achievements: (state.achievementsClaimed || []).length,
  };
  return { ok: true, state, summary, metrics };
}

// Resumo público de uma cidade (visita/perfil): sem dados sensíveis,
// somente leitura — visitar nunca modifica a cidade do outro.
export function publicCitySummary(row, owner) {
  return {
    userId: owner.id,
    displayName: owner.display_name,
    isGuest: !!owner.is_guest,
    cityName: row ? row.city_name : null,
    level: row ? row.level : null,
    population: row ? row.population : null,
    development: row ? row.development : null,
    achievements: row ? row.achievements : null,
    updatedAt: row ? row.updated_at : null,
  };
}

export function publicSnapshot(saveJson) {
  try {
    const s = JSON.parse(saveJson);
    return {
      cityName: s.cityName,
      gridSize: s.gridSize,
      regionsUnlocked: s.regionsUnlocked || ['centro'],
      buildings: (s.buildings || []).map((b) => ({
        type: b.type, x: b.x, y: b.y, level: b.level, rotation: b.rotation || 0,
      })),
    };
  } catch {
    return null;
  }
}
