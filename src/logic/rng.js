// rng.js — gerador pseudo-aleatório determinístico (mulberry32).
// Toda a lógica recebe `rng` injetável: função () => [0,1).
// Os estados de partida guardam apenas `rngState` (número), para o estado
// continuar 100% serializável em JSON (online/save); cada módulo avança esse
// número internamente com `nextRandom(state)`.

export function mulberry32(seed) {
  let a = (seed >>> 0) || 1;
  return function rng() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Alias semântico de mulberry32. Aceita número ou string (hash simples). */
export function seededRng(seed) {
  if (typeof seed === 'string') {
    let h = 2166136261;
    for (let i = 0; i < seed.length; i++) { h ^= seed.charCodeAt(i); h = Math.imul(h, 16777619); }
    seed = h >>> 0;
  }
  return mulberry32(seed == null ? (Math.random() * 2 ** 32) >>> 0 : seed);
}

/**
 * Sorteia o próximo número usando/avançando `holder.rngState`.
 * Se um `rng` externo for passado, ele tem prioridade (testes podem injetar).
 */
export function nextRandom(holder, rng) {
  if (typeof rng === 'function') return rng();
  if (holder && typeof holder.rngState === 'number') {
    holder.rngState = (holder.rngState + 0x6D2B79F5) | 0;
    let t = Math.imul(holder.rngState ^ (holder.rngState >>> 15), 1 | holder.rngState);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  return Math.random();
}

/** Deriva a semente inicial de um estado a partir do rng injetado (se houver). */
export function seedFrom(rng) {
  if (typeof rng === 'function') return Math.floor(rng() * 2 ** 32) >>> 0 || 1;
  return (Math.random() * 2 ** 32) >>> 0 || 1;
}

export function pick(holder, arr, rng) {
  return arr[Math.floor(nextRandom(holder, rng) * arr.length)];
}
