// City Empire — Fase 29: consolidação, integração e otimização.
// Camada transversal sobre TODOS os sistemas existentes (nenhum sistema
// novo de jogo, nenhum catálogo duplicado): auditoria de integridade do
// estado com evidências, reparo não-destrutivo (nunca apaga cidade,
// edifício ou progresso), compactação resumida de históricos duplicados,
// simulação adaptativa/híbrida por perfil de dispositivo e painel de
// consolidação. Determinístico, offline, sem API externa.
//
// Honestidade: ~zero jogadores reais; civilizações são simuladas e
// rotuladas; a auditoria classifica sistemas pelo que foi testado
// (suíte automatizada), não por playtest — que segue pendente.

export const CON29_HONESTY = 'Consolidação da Fase 29: auditoria e '
  + 'otimização dos sistemas existentes, sem conteúdo novo de jogo. '
  + '~Zero jogadores reais; civilizações simuladas e rotuladas. '
  + 'Classificação por testes automatizados e medição — sem playtest '
  + 'do Joao nem aparelho Android real ainda. Reparo nunca destrói '
  + 'cidades nem rouba progresso.';

export const CON29_LIMITS = {
  auditsKept: 24, scanNodes: 120000, issuesKept: 60,
  decisionsFullPerCiv: 12, ledgerFullPerOrg: 80,
  memoryTextMax: 160, historyTextMax: 240,
  saveWarnBytes: 900000, saveCritBytes: 3500000,
};

// Registro de auditoria: cada sistema com classificação honesta e a
// evidência que a sustenta (módulo + arquivo de testes). Estados:
// validado | parcial | nao-validado | pendente | planejado.
export const CON29_SYSTEMS = [
  { id: 'arquitetura', name: 'Arquitetura modular cliente/servidor', status: 'validado', evidence: 'src/core/* + server/*.mjs; build único tools/build.mjs' },
  { id: 'construcao', name: 'Construção/grade/regiões', status: 'validado', evidence: 'src/core/sim.js; tests/sim.test.mjs' },
  { id: 'economia', name: 'Economia local (preços/dívida/cadeia)', status: 'validado', evidence: 'src/core/intel.js; tests/phase8.test.mjs' },
  { id: 'populacao', name: 'População/grupos/serviços', status: 'validado', evidence: 'src/core/sim.js+human.js; tests/phase17.test.mjs' },
  { id: 'gestores', name: 'Gestores', status: 'parcial', evidence: 'sim.js; seletor completo de atribuição pendente (ROADMAP)' },
  { id: 'tecnologia', name: 'Tecnologia/ciência/eras', status: 'validado', evidence: 'world.js+future.js; tests/phase9/18' },
  { id: 'missoes', name: 'Missões/conquistas/eventos locais', status: 'validado', evidence: 'sim.js; tests/sim.test.mjs' },
  { id: 'monetizacao', name: 'Monetização (compras/anúncios)', status: 'pendente', evidence: 'catálogo documentado; sem Billing/AdMob reais (features.purchases=false)' },
  { id: 'social', name: 'Social/sociedade global', status: 'parcial', evidence: 'server/society.mjs testado; ~zero jogadores reais' },
  { id: 'multiplayer', name: 'Multiplayer/cooperação escrow', status: 'parcial', evidence: 'servidor autoritativo testado com contas descartáveis; vazio' },
  { id: 'mundo-persistente', name: 'Mundo persistente (servidor)', status: 'validado', evidence: 'server/world.mjs; tests/phase10.test.mjs' },
  { id: 'civilizacoes', name: 'Civilizações autônomas (simuladas)', status: 'validado', evidence: 'civilizations.js+autonomy27.js; tests/phase15/27' },
  { id: 'espaco', name: 'Espaço/colônias', status: 'validado', evidence: 'space.js+cosmos.js; tests/phase13/14' },
  { id: 'megaconstrucoes', name: 'Megaconstruções/redes regionais', status: 'validado', evidence: 'megastructures.js+regions25.js; tests/phase22/25' },
  { id: 'ia', name: 'IA por regras/assistente', status: 'validado', evidence: 'intel.js+autonomy27.js; nunca gasta gemas (testado)' },
  { id: 'economia-universal', name: 'Economia/governança universal', status: 'validado', evidence: 'universal28.js; conservação testada phase28' },
  { id: 'governanca', name: 'Governança/organizações/leis', status: 'validado', evidence: 'governance.js; tests/phase24.test.mjs' },
  { id: 'save-sync', name: 'Save local/nuvem/sync/conflitos', status: 'validado', evidence: 'sim.js serialize/deserialize + /api/sync; tests/server+phase29' },
  { id: 'seguranca', name: 'Segurança/antifraude/moderação', status: 'parcial', evidence: 'auth+rate-limit+heurísticas; sem pentest externo' },
  { id: 'interface', name: 'Interface mobile vertical/PWA', status: 'parcial', evidence: 'screenshots 390×844 por fase; sem aparelho real' },
  { id: 'desempenho', name: 'Desempenho/escalabilidade', status: 'parcial', evidence: 'medições Fase 29; arquivo único ~2,3 MB (gzip ~0,58 MB)' },
  { id: 'android', name: 'Android APK/AAB/Google Play', status: 'pendente', evidence: 'sem SDK no ambiente; Capacitor configurado' },
  { id: 'retencao', name: 'Push/e-mail/Google login', status: 'pendente', evidence: 'features desligadas; sem credenciais configuradas' },
  { id: 'i18n', name: 'Tradução EN/ES dos painéis', status: 'parcial', evidence: 'conquistas/títulos traduzidos; corpo dos painéis em PT-BR' },
  { id: 'playtest', name: 'Playtest/balanceamento com jogador', status: 'nao-validado', evidence: 'balanceamento só por simulação automatizada' },
  { id: 'fase30', name: 'Fase 30', status: 'planejado', evidence: 'não iniciada; aguarda autorização do Joao' },
];

export const CON29_LEVELS = {
  completo: { id: 'completo', name: 'Completo', frameMs: 0, hudMs: 500,
    auditEveryDays: 30, panelCacheMs: 0,
    desc: 'Detalhe máximo; auditoria mensal simulada.' },
  equilibrado: { id: 'equilibrado', name: 'Equilibrado', frameMs: 16,
    hudMs: 750, auditEveryDays: 90, panelCacheMs: 1500,
    desc: 'Perto detalhado, longe agregado; HUD e painéis com cache curto.' },
  economia: { id: 'economia', name: 'Economia', frameMs: 33, hudMs: 1500,
    auditEveryDays: 180, panelCacheMs: 4000,
    desc: 'Aparelhos fracos/bateria: menos quadros, auditoria semestral.' },
};

// Prioridades da simulação híbrida: núcleo sempre detalhado; camadas
// distantes já avançam agregadas por dia/mês simulado nos módulos.
export const CON29_LAYER_PLAN = [
  { id: 'nucleo', name: 'Cidade ativa (perto)', mode: 'detalhado', every: 'quadro' },
  { id: 'cidades-inativas', name: 'Cidades inativas do império', mode: 'agregado', every: 'intervalo' },
  { id: 'civilizacoes', name: 'Civilizações simuladas', mode: 'agregado', every: 'dia simulado' },
  { id: 'cosmico', name: 'Camadas cósmicas/universais', mode: 'agregado', every: 'dia/mês simulado' },
  { id: 'auditoria', name: 'Auditoria/compactação F29', mode: 'resumido', every: 'perfil' },
  { id: 'historico', name: 'Históricos', mode: 'resumido', every: 'compactação' },
];

const num29 = (v, fb = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : fb);
const clamp29 = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function ensureConsolidation29(state, now) {
  // Já normalizado nesta sessão: devolve o MESMO objeto (referências
  // de tick/auditoria não podem ficar órfãs a cada ensure).
  if (state.consolidation29 && state.consolidation29._v29 === 1) {
    return state.consolidation29;
  }
  const raw = state.consolidation29 && typeof state.consolidation29 === 'object'
    ? state.consolidation29 : {};
  const c = { ...raw };
  c.level = ['auto', 'completo', 'equilibrado', 'economia'].includes(raw.level)
    ? raw.level : 'auto';
  c.day = Math.max(0, Math.floor(num29(raw.day)));
  c.hourCarry = clamp29(num29(raw.hourCarry), 0, 23.99);
  c.lastAuditDay = Math.floor(num29(raw.lastAuditDay, -100000));
  c.audits = (Array.isArray(raw.audits) ? raw.audits : [])
    .filter((a) => a && typeof a === 'object').slice(-CON29_LIMITS.auditsKept);
  c.compacted = raw.compacted && typeof raw.compacted === 'object'
    ? raw.compacted : {};
  c.counters = { audits: 0, repairs: 0, compactions: 0, bytesSaved: 0,
    entriesSummarized: 0,
    ...(raw.counters && typeof raw.counters === 'object' ? raw.counters : {}) };
  for (const k of Object.keys(c.counters)) {
    c.counters[k] = clamp29(Math.floor(num29(c.counters[k])), 0, 1e12);
  }
  c.lastAt = num29(raw.lastAt, now || state.lastTick || 0);
  c._v29 = 1;
  state.consolidation29 = c;
  return c;
}

export function con29SetLevel(state, level, now) {
  const c = ensureConsolidation29(state, now);
  if (!['auto', 'completo', 'equilibrado', 'economia'].includes(level)) {
    return { ok: false, error: 'Nível de desempenho inválido.' };
  }
  c.level = level;
  return { ok: true, level };
}

// Perfil adaptativo: nível escolhido pelo jogador ou resolvido de dicas
// do dispositivo (núcleos/memória) + peso real do estado (save/entidades).
export function con29Profile(state, now, hints = {}) {
  const c = ensureConsolidation29(state, now);
  const buildings = Array.isArray(state.buildings) ? state.buildings.length : 0;
  const cities = state.empire && Array.isArray(state.empire.cities)
    ? state.empire.cities.length : 1;
  // Sem stringify no caminho quente: quem chama pode passar
  // hints.saveBytes (painel/auditoria); o tick diário não paga isso.
  const saveBytes = Math.max(0, Math.floor(num29(hints.saveBytes)));
  let resolved = c.level;
  if (resolved === 'auto') {
    const cores = num29(hints.hardwareConcurrency, 0);
    const mem = num29(hints.deviceMemory, 0);
    const weak = (cores > 0 && cores <= 4) || (mem > 0 && mem <= 2)
      || saveBytes > CON29_LIMITS.saveWarnBytes;
    const strong = (cores >= 8 || mem >= 8) && saveBytes <= 400000;
    resolved = weak ? 'economia' : strong ? 'completo' : 'equilibrado';
  }
  return { level: c.level, resolved, ...CON29_LEVELS[resolved],
    buildings, cities, saveBytes,
    layers: CON29_LAYER_PLAN };
}

const HISTORY_KEYS = ['history', 'chronology', 'series', 'emergent',
  'decisions', 'memory', 'ledger', 'actionLog', 'timeline'];

// Varredura limitada: números não-finitos, históricos acima de tetos
// conhecidos e tamanho por subsistema (evidência, não opinião).
function scanState(state) {
  const issues = [];
  let nodes = 0; let nonFinite = 0;
  const stack = [[state, '']];
  while (stack.length && nodes < CON29_LIMITS.scanNodes) {
    const [value, path] = stack.pop();
    nodes += 1;
    if (typeof value === 'number') {
      if (!Number.isFinite(value)) {
        nonFinite += 1;
        if (issues.length < 10) {
          issues.push({ severity: 'erro', kind: 'nao-finito', path,
            detail: `Valor não-finito em ${path || 'raiz'}.` });
        }
      }
      continue;
    }
    if (Array.isArray(value)) {
      for (let i = value.length - 1; i >= 0; i--) {
        stack.push([value[i], `${path}[${i}]`]);
      }
      continue;
    }
    if (value && typeof value === 'object') {
      for (const [k, v] of Object.entries(value)) {
        stack.push([v, path ? `${path}.${k}` : k]);
      }
    }
  }
  return { nodes, nonFinite, truncated: stack.length > 0, issues };
}

function subsystemSizes(state) {
  const rows = [];
  for (const [k, v] of Object.entries(state)) {
    if (!v || typeof v !== 'object') continue;
    let bytes = 0;
    try { bytes = JSON.stringify(v).length; } catch { bytes = 0; }
    if (bytes > 2000) rows.push({ key: k, bytes });
  }
  return rows.sort((a, b) => b.bytes - a.bytes).slice(0, 12);
}

export function con29AuditState(state, now, opts = {}) {
  ensureConsolidation29(state, now);
  const issues = [];
  const add = (severity, kind, detail) => {
    if (issues.length < CON29_LIMITS.issuesKept) {
      issues.push({ severity, kind, detail });
    }
  };
  // Recursos centrais: finitos e não-negativos.
  for (const k of ['coins', 'gems', 'eventTokens', 'population',
    'spaceResources', 'treasuryDeficit']) {
    const v = state[k];
    if (typeof v === 'number' && !Number.isFinite(v)) {
      add('erro', 'recurso-nao-finito', `${k} não-finito.`);
    } else if (typeof v === 'number' && v < 0) {
      add('erro', 'recurso-negativo', `${k} negativo (${v}).`);
    }
  }
  if (state.stock) {
    for (const k of ['raw', 'goods']) {
      if (!(num29(state.stock[k], -1) >= 0)) {
        add('erro', 'estoque-invalido', `stock.${k} inválido.`);
      }
    }
  }
  // IDs duplicados (construção/gestores) quebram seleção e sync.
  const seen = new Set(); let dupBuildings = 0;
  for (const b of state.buildings || []) {
    if (seen.has(b.id)) dupBuildings += 1; seen.add(b.id);
    if (typeof b.stored === 'number' && b.stored < 0) {
      add('aviso', 'armazenado-negativo', `Edifício ${b.id} com stored negativo.`);
    }
  }
  if (dupBuildings) add('erro', 'ids-duplicados', `${dupBuildings} edifício(s) com id duplicado.`);
  const seenM = new Set(); let dupManagers = 0;
  for (const m of state.managers || []) {
    if (seenM.has(m.uid)) dupManagers += 1; seenM.add(m.uid);
  }
  if (dupManagers) add('erro', 'ids-duplicados', `${dupManagers} gestor(es) com uid duplicado.`);
  // Integridade econômica das camadas universais (tetos declarados).
  const uni = state.universal28;
  if (uni && uni.finance) {
    const idx = num29(uni.finance.priceIndex, 1);
    if (idx < 0.5 || idx > 2) {
      add('erro', 'inflacao-fora-do-teto', `Índice de preços ${idx} fora de [0,5; 2].`);
    }
  }
  const scan = scanState(state);
  for (const i of scan.issues) add(i.severity, i.kind, i.detail);
  if (scan.truncated) {
    add('aviso', 'varredura-limitada',
      `Varredura parou em ${CON29_LIMITS.scanNodes} nós (estado muito grande).`);
  }
  const sizes = opts.sizes === false ? [] : subsystemSizes(state);
  let saveBytes = 0;
  try { saveBytes = JSON.stringify(state).length; } catch { saveBytes = 0; }
  if (saveBytes > CON29_LIMITS.saveCritBytes) {
    add('erro', 'save-critico', `Save ~${saveBytes} bytes: risco de estourar o armazenamento local.`);
  } else if (saveBytes > CON29_LIMITS.saveWarnBytes) {
    add('aviso', 'save-grande', `Save ~${saveBytes} bytes: compactação recomendada.`);
  }
  const byStatus = {};
  for (const s of CON29_SYSTEMS) byStatus[s.status] = (byStatus[s.status] || 0) + 1;
  return {
    ok: !issues.some((i) => i.severity === 'erro'),
    at: now || state.lastTick || 0,
    issues, saveBytes, sizes,
    scan: { nodes: scan.nodes, nonFinite: scan.nonFinite, truncated: scan.truncated },
    systems: CON29_SYSTEMS, byStatus,
    honesty: CON29_HONESTY,
  };
}

// Compactação resumida: decisões antigas dos agentes duplicam o
// histórico verbatim (medido na auditoria F29); ledgers antigos de
// organizações viram resumo com total conservado em consolidation29.
export function con29CompactHistories(state, now) {
  const c = ensureConsolidation29(state, now);
  let before = 0;
  try { before = JSON.stringify(state).length; } catch { before = 0; }
  let summarized = 0;
  const agents = state.autonomy27 && state.autonomy27.agents;
  if (agents && typeof agents === 'object') {
    for (const agent of Object.values(agents)) {
      if (!agent || typeof agent !== 'object') continue;
      if (Array.isArray(agent.decisions)
        && agent.decisions.length > CON29_LIMITS.decisionsFullPerCiv) {
        const cut = agent.decisions.length - CON29_LIMITS.decisionsFullPerCiv;
        agent.decisions = agent.decisions.map((d, i) => {
          if (i >= cut || !d || d.summarized29) return d;
          summarized += 1;
          return { day: d.day, domain: d.domain, civId: d.civId,
            title: String(d.title || '').slice(0, 120),
            coins: num29(d.coins), summarized29: true };
        });
      }
      if (Array.isArray(agent.memory)) {
        for (const m of agent.memory) {
          if (m && typeof m.text === 'string'
            && m.text.length > CON29_LIMITS.memoryTextMax) {
            m.text = m.text.slice(0, CON29_LIMITS.memoryTextMax);
            summarized += 1;
          }
        }
      }
    }
  }
  const orgs = state.governance24 && state.governance24.orgs;
  if (Array.isArray(orgs)) {
    for (const org of orgs) {
      const ledger = org && org.fund && org.fund.ledger;
      if (!Array.isArray(ledger)
        || ledger.length <= CON29_LIMITS.ledgerFullPerOrg) continue;
      const removed = ledger.splice(0,
        ledger.length - CON29_LIMITS.ledgerFullPerOrg);
      const key = `gov24:${org.id}`;
      const prev = c.compacted[key] || { entries: 0, netCoins: 0 };
      prev.entries += removed.length;
      prev.netCoins += removed.reduce((s, e) => s + num29(e.amount), 0);
      prev.balanceAfter = removed.length
        ? num29(removed[removed.length - 1].balanceAfter) : prev.balanceAfter;
      c.compacted[key] = prev;
      summarized += removed.length;
    }
  }
  // Históricos longos: eventos antigos ficam resumidos (título e
  // causa curta preservados; nada é apagado da linha do tempo).
  const historySpecs = [
    [state.autonomy27 && state.autonomy27.history, 120],
    [state.governance24 && state.governance24.history, 80],
    [state.civilizations && state.civilizations.chronology, 60],
    [state.universe && state.universe.history, 60],
  ];
  for (const [arr, keepFull] of historySpecs) {
    if (!Array.isArray(arr) || arr.length <= keepFull) continue;
    const cut = arr.length - keepFull;
    for (let i = 0; i < cut; i++) {
      const e = arr[i];
      if (!e || e.summarized29) continue;
      let changed = false;
      for (const k of ['body', 'reason', 'consequence', 'cause', 'detail']) {
        if (typeof e[k] === 'string' && e[k].length > 80) {
          e[k] = e[k].slice(0, 80); changed = true;
        }
      }
      if (changed) { e.summarized29 = true; summarized += 1; }
    }
  }
  let after = 0;
  try { after = JSON.stringify(state).length; } catch { after = 0; }
  const bytesSaved = Math.max(0, before - after);
  if (summarized > 0) {
    c.counters.compactions += 1;
    c.counters.entriesSummarized += summarized;
    c.counters.bytesSaved += bytesSaved;
  }
  return { ok: true, summarized, bytesBefore: before, bytesAfter: after,
    bytesSaved };
}

// Reparo não-destrutivo: corrige valores inválidos e IDs duplicados sem
// apagar edifícios/cidades/progresso; depois compacta históricos.
export function con29RepairState(state, now) {
  const c = ensureConsolidation29(state, now);
  const fixes = [];
  for (const k of ['coins', 'gems', 'eventTokens', 'population',
    'spaceResources', 'treasuryDeficit']) {
    if (typeof state[k] !== 'number' || !Number.isFinite(state[k])) {
      state[k] = 0; fixes.push(`${k} restaurado para 0 (valor inválido).`);
    } else if (state[k] < 0) {
      state[k] = 0; fixes.push(`${k} negativo corrigido para 0.`);
    }
  }
  if (!state.stock || typeof state.stock !== 'object') state.stock = { raw: 0, goods: 0 };
  for (const k of ['raw', 'goods']) {
    if (!(num29(state.stock[k], -1) >= 0)) {
      state.stock[k] = 0; fixes.push(`stock.${k} corrigido para 0.`);
    }
  }
  let maxId = 0;
  for (const b of state.buildings || []) maxId = Math.max(maxId, num29(b.id));
  const seen = new Set();
  for (const b of state.buildings || []) {
    if (seen.has(b.id) || !(num29(b.id) > 0)) {
      maxId += 1; b.id = maxId;
      fixes.push('Edifício com id duplicado/inválido recebeu id novo (nada apagado).');
    }
    seen.add(b.id);
    if (typeof b.stored === 'number' && (!Number.isFinite(b.stored) || b.stored < 0)) {
      b.stored = 0; fixes.push('Armazenado inválido de edifício corrigido para 0.');
    }
  }
  let maxUid = 0;
  for (const m of state.managers || []) maxUid = Math.max(maxUid, num29(m.uid));
  const seenM = new Set();
  for (const m of state.managers || []) {
    if (seenM.has(m.uid) || !(num29(m.uid) > 0)) {
      maxUid += 1; m.uid = maxUid;
      fixes.push('Gestor com uid duplicado/inválido recebeu uid novo.');
    }
    seenM.add(m.uid);
  }
  const compact = con29CompactHistories(state, now);
  if (fixes.length) c.counters.repairs += 1;
  return { ok: true, fixes, compact };
}

export function con29RunAudit(state, now, { repair = false } = {}) {
  const c = ensureConsolidation29(state, now);
  const before = con29AuditState(state, now, { sizes: false });
  const repairResult = repair ? con29RepairState(state, now) : null;
  const after = repair ? con29AuditState(state, now, { sizes: false }) : before;
  c.counters.audits += 1;
  c.lastAuditDay = c.day;
  const record = { day: c.day, at: now || state.lastTick || 0,
    ok: after.ok, errors: after.issues.filter((i) => i.severity === 'erro').length,
    warnings: after.issues.filter((i) => i.severity === 'aviso').length,
    saveBytes: after.saveBytes,
    fixes: repairResult ? repairResult.fixes.length : 0,
    bytesSaved: repairResult ? repairResult.compact.bytesSaved : 0 };
  c.audits.push(record);
  if (c.audits.length > CON29_LIMITS.auditsKept) {
    c.audits.splice(0, c.audits.length - CON29_LIMITS.auditsKept);
  }
  return { ok: after.ok, before, after, repair: repairResult, record };
}

// Tick agregado: avança dias simulados; auditoria+compactação só no
// intervalo do perfil (nunca por quadro). Sem efeito econômico.
export function con29EmpireTick(state, dtMin, now) {
  const c = ensureConsolidation29(state, now);
  c.hourCarry += Math.max(0, num29(dtMin)) / 60;
  const days = Math.floor(c.hourCarry / 24);
  if (days <= 0) return [];
  c.hourCarry -= days * 24;
  c.day += days;
  const profile = con29Profile(state, now);
  if (c.day - c.lastAuditDay >= profile.auditEveryDays) {
    const run = con29RunAudit(state, now, { repair: true });
    return [`🧩 Consolidação: auditoria ${run.ok ? 'íntegra' : 'com pendências'}`
      + ` (save ~${Math.round(run.record.saveBytes / 1024)} KB`
      + `${run.record.bytesSaved ? `, −${Math.round(run.record.bytesSaved / 1024)} KB compactados` : ''}).`];
  }
  return [];
}

export function con29Offline(state, result, now) {
  // Dentro do teto offline de 8h: no máximo 1 dia de consolidação.
  const effMin = Math.min(num29(result && result.effectiveMs) / 60000, 8 * 60);
  if (effMin <= 0) return [];
  return con29EmpireTick(state, Math.min(effMin, 24 * 60), now);
}

export function con29Metric(state, metric, now) {
  const c = ensureConsolidation29(state, now);
  const map = { con29Audits: c.counters.audits,
    con29Repairs: c.counters.repairs,
    con29Compactions: c.counters.compactions,
    con29BytesSaved: c.counters.bytesSaved,
    con29SystemsValid: CON29_SYSTEMS.filter((s) => s.status === 'validado').length };
  return map[metric] || 0;
}

export function con29Panel(state, now, hints = {}) {
  const c = ensureConsolidation29(state, now);
  const profile = con29Profile(state, now, hints);
  const audit = con29AuditState(state, now);
  return { honesty: CON29_HONESTY, profile, audit,
    counters: { ...c.counters }, audits: [...c.audits].reverse(),
    compacted: c.compacted, levels: CON29_LEVELS,
    layers: CON29_LAYER_PLAN };
}
