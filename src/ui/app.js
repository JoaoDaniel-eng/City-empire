// City Empire — interface, entrada (toque/pinça), HUD, menus, tutorial e sons
import { BUILDINGS, BUILD_ORDER, MISSIONS, BALANCE, CATEGORIES, REGIONS, SPECIALIZATIONS,
  SPECIALIZATION_OPTIONS, ACHIEVEMENTS, CRISES, MANAGER_RARITIES, CITY_SPECIALIZATIONS,
  CITY_THEMES, DIFFICULTIES, POLICIES, CHARACTERS, NARRATIVE_EVENTS, SPACE_MISSIONS,
  TRADE_RESOURCES } from '../data/buildings.js';
import {
  createState, placeBuilding, canPlace, collectBuilding, upgradeBuilding, upgradeCost,
  demolishBuilding, moveBuilding, expandTerritory, expansionCost, computeStats,
  applyOffline, accrue, serializeState, deserializeState, claimMission, missionProgress,
  speedUpWithGems, speedUpCost, placementCost, buildingAt, getBuilding, isReady, scaled, countType,
  rotateBuilding, renameCity, isUnlocked, regionDef, buildingRegion, isRegionUnlocked, unlockRegion,
  regionAffinityMult, setSpecialization, effectiveValue, buildingProfitPerMin, buildingMaintenance,
  recruitManager, dismissManager, assignManager, upgradeManagerStar, starCost, managerBonusValue,
  rarityDef, resolveCrisis, dailyMissions, weeklyMissions, claimPeriodMission,
  achievementProgress, claimAchievement, eventProgress, claimEventStage, exchangeEventTokens,
  normalizeSettings, updateSettings, skipTutorial, advanceTutorial,
  empireSummary, foundCityCost, foundCity, switchCity, internalPrice, createTradeRoute,
  deleteTradeRoute, createScenario, startScenario, scenarioProgress, setDifficulty,
  setPolicy, setCityTheme, setCitySpecialization, resolveNarrative, startSpaceMission,
  claimSpaceMission, generateTerrain,
} from '../core/sim.js';
import {
  INTEL_PROFILES, AUTOMATION_RULES, INTEL_EVENTS, analyzeCity, scorePlacement,
  dismissRecommendation, acceptRecommendation, setIntelProfile, updateAutomation,
  runAutomation, undoAutomation, simulatePolicies, takeLoan, repayLoan,
  competitorRanking, acceptCompetitorOffer, declineCompetitorOffer,
  proposeAgreement, resolveIntelEvent, intelTransparency,
} from '../core/intel.js';
import { drawScene, isoToWorld, worldToTile, TILE_W, TILE_H } from './render.js';
import { LANGUAGES, setLanguage, getLanguage, t, buildingName, buildingDesc, missionText, categoryName } from '../data/i18n.js';

const SAVE_KEY = 'cityEmpireSaveV1';
const $ = (id) => document.getElementById(id);
const canvas = $('game');
const ctx = canvas.getContext('2d');

let state;
let camera = { x: 0, y: 0, zoom: 1 };
let selectedId = null;
let placing = null;      // { type, x, y, valid } ou { moveId, type, x, y, valid }
let pendingOffline = null;
let recoveredSave = false;
let audioCtx = null;

function fmt(n) { return Math.floor(n).toLocaleString(getLanguage()); }
function settings() { return normalizeSettings(state && state.settings, state && state.soundOn); }
function isDemo() { const q = new URLSearchParams(location.search); return q.has('demo') && q.has('dev'); }
function vibrate(pattern) {
  try { if (settings().vibration && navigator.vibrate) navigator.vibrate(pattern || 18); } catch (e) { /* opcional */ }
}
function applySettings() {
  if (!state) return;
  state.settings = settings();
  setLanguage(state.settings.language);
  document.documentElement.lang = state.settings.language;
  const app = document.getElementById('app');
  if (app) {
    app.style.setProperty('--ui-scale', state.settings.uiScale);
    app.classList.toggle('high-contrast', !!state.settings.contrast);
  }
  document.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
  document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => { el.placeholder = t(el.dataset.i18nPlaceholder); });
  const tt = $('tutorial-title'); if (tt) tt.textContent = t('tutorialWelcome');
  refreshTitle();
  if (state.settings.music) startMusic(); else stopMusic();
}

// ---------- Sons (WebAudio, opcionais) ----------
function beep(freq, dur, delay) {
  if (!settings().sfx) return;
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const t = audioCtx.currentTime + (delay || 0);
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sine'; osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.12, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain); gain.connect(audioCtx.destination);
    osc.start(t); osc.stop(t + dur);
  } catch (e) { /* som é opcional */ }
}
let musicTimer = null; let musicStep = 0;
function startMusic() {
  if (musicTimer || !settings().music) return;
  const notes = [262, 330, 392, 330, 294, 370, 440, 370];
  const playNote = () => {
    if (!settings().music) { stopMusic(); return; }
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') return; // aguarda gesto do jogador
      const osc = audioCtx.createOscillator(); const gain = audioCtx.createGain();
      osc.type = 'triangle'; osc.frequency.value = notes[musicStep++ % notes.length];
      gain.gain.setValueAtTime(0.035, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.55);
      osc.connect(gain); gain.connect(audioCtx.destination);
      osc.start(); osc.stop(audioCtx.currentTime + 0.6);
    } catch (e) { /* música opcional */ }
  };
  musicTimer = setInterval(playNote, 620);
}
function stopMusic() { if (musicTimer) { clearInterval(musicTimer); musicTimer = null; } }
const sfx = {
  coin: () => { beep(988, 0.12); beep(1319, 0.18, 0.08); },
  build: () => { beep(523, 0.12); beep(659, 0.12, 0.1); beep(784, 0.2, 0.2); },
  error: () => beep(196, 0.2),
  pop: () => beep(740, 0.07),
};

// ---------- Persistência ----------
function save() {
  if (isDemo()) return; // demo de captura (?demo=1&dev=1) nunca grava no save do jogador
  try { localStorage.setItem(SAVE_KEY, serializeState(state, Date.now())); } catch (e) { /* sem espaço */ }
}
function load() {
  const now = Date.now();
  const params = new URLSearchParams(location.search);
  if (params.has('demo') && params.has('dev')) { state = demoState(now); return; }
  let raw = null;
  try { raw = localStorage.getItem(SAVE_KEY); } catch (e) { /* ignore */ }
  const loaded = deserializeState(raw, now);
  state = loaded.state;
  recoveredSave = loaded.recovered;
  if (!loaded.fresh && !loaded.recovered) {
    const off = applyOffline(state, now);
    if (off.elapsedMs > 5 * 60000 && off.coins > 0) pendingOffline = off;
  }
  state.lastTick = now;
}

// Cidade de demonstração apenas para captura/verificação visual (?demo=1), não é o save do jogador.
function demoState(now) {
  const s = createState(now);
  s.territory = 2; s.gridSize = 16;
  s.regionsUnlocked = ['centro', 'residencial', 'comercial', 'industrial'];
  s.coins = 999999; // demo: saldo p/ montar a cidade de captura (resetado abaixo)
  const put = (type, x, y, level, stored, rotation) => {
    const r = placeBuilding(s, type, x, y, now - 3600000, rotation || 0, { ignoreUnlock: true, ignoreRegion: true });
    if (r.ok) { r.building.readyAt = now - 1000; r.building.level = level || 1; r.building.stored = stored || 0; }
    return r.building;
  };
  put('prefeitura', 3, 3, 3, 40);
  put('residencia', 1, 2, 3, 12, 1); put('residencia', 2, 1, 2, 20, 2);
  put('casa_geminada', 10, 2, 2, 15); put('predio_residencial', 12, 4, 2, 30);
  put('mercado', 5, 5, 4, 85, 1); put('padaria', 2, 10, 2, 40); put('loja_roupas', 5, 11, 1, 25);
  put('oficina', 1, 5, 2, 60); put('fazenda', 10, 10, 2, 20); put('fabrica_alimentos', 12, 12, 2, 90);
  put('deposito', 10, 13, 1, 10);
  put('parque', 6, 3, 2, 0, 1); put('escola', 2, 6, 2, 15); put('posto', 6, 6, 1, 0);
  put('delegacia', 0, 6, 1, 0); put('usina', 13, 9, 2, 30); put('torre_agua', 6, 1, 1, 0);
  put('monumento_fundadores', 0, 0, 1, 20);
  const obra = put('residencia', 0, 3, 1, 0);
  if (obra) { obra.placedAt = now - 2000; obra.readyAt = now + 25000; }
  s.coins = 12450; s.gems = 96; s.eventTokens = 35; s.tutorialDone = true;
  s.tutorial = { step: 99, done: true, skipped: false, introSeen: true };
  s.lastTick = now; s.lastSeen = now; s.maxSeen = now;
  s.stock = { raw: 180, goods: 240 };
  s.population = computeStats(s, now).populationTarget;
  // gestores de demonstração (só p/ captura; demo nunca grava no save)
  let seed = 0.42;
  const rng = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
  recruitManager(s, now, rng); recruitManager(s, now, rng); recruitManager(s, now, rng);
  if (s.managers[0]) assignManager(s, s.managers[0].uid, s.managers[0].skill.category ? { kind: 'category', value: s.managers[0].skill.category } : { kind: 'function', value: s.managers[0].skill.kind });
  if (s.managers[1]) { s.managers[1].fragments = 24; assignManager(s, s.managers[1].uid, { kind: 'function', value: s.managers[1].skill.kind }); }
  // Fase 5 na demo: era futurista, terreno procedural e império com
  // 2 cidades + rota de comércio (só captura; demo nunca grava save).
  s.coins = 999999;
  put('centro_ia', 14, 4, 2, 60);
  put('centro_espacial', 14, 7, 1, 30);
  put('plataforma_satelites', 11, 9, 1, 20);
  s.terrain = generateTerrain('nova-aurora-demo', 'rio');
  s.citySeed = 'nova-aurora-demo';
  s.coins = 85000; s.population = 500;
  const founded = foundCity(s, { name: 'Porto Azul', specialization: 'turistica',
    terrainFeature: 'litoral', theme: 'moderno', emblem: '⚓' }, now);
  if (founded.ok) {
    const put2 = (type, x, y, level) => {
      const r = placeBuilding(s, type, x, y, now - 3600000, 0, { ignoreUnlock: true, ignoreRegion: true });
      if (r.ok) { r.building.readyAt = now - 1000; r.building.level = level || 1; }
    };
    put2('prefeitura', 3, 3, 2); put2('residencia', 1, 1, 2); put2('mercado', 5, 5, 2);
    put2('hotel', 6, 2, 1); put2('parque', 2, 5, 1);
    s.population = 90; s.stock = { raw: 60, goods: 40 };
    const cities = empireSummary(s, now).cities;
    const capital = cities.find((c) => c.name !== 'Porto Azul');
    const porto = cities.find((c) => c.name === 'Porto Azul');
    createTradeRoute(s, { fromCityId: capital.id, toCityId: porto.id, resource: 'goods', perMin: 5 }, now);
    switchCity(s, capital.id, now);
  }
  s.coins = 12450;
  return s;
}

// ---------- Câmera ----------
function resize() {
  const rect = canvas.parentElement.getBoundingClientRect();
  const q = state ? settings().quality : 'alta';
  const dpr = Math.min(window.devicePixelRatio || 1, q === 'baixa' ? 1 : q === 'media' ? 1.5 : 2);
  canvas.width = rect.width * dpr;
  canvas.height = rect.height * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  canvas._w = rect.width; canvas._h = rect.height;
}
function centerCamera() {
  const g = state.gridSize;
  const c = isoToWorld(g / 2, g / 2);
  camera.zoom = Math.max(0.5, Math.min(1.15, ((canvas._w || 390) / (g * TILE_W)) * 1.3));
  camera.x = (canvas._w || 390) / 2 - c.x * camera.zoom;
  camera.y = (canvas._h || 700) * 0.46 - c.y * camera.zoom;
  clampCamera();
}
// Limites da câmera: o mapa nunca sai totalmente da tela ao arrastar/zoom.
function clampCamera() {
  const g = state.gridSize;
  const w = canvas._w || 390, h = canvas._h || 700;
  const minX = isoToWorld(0, g).x, maxX = isoToWorld(g, 0).x;
  const minY = isoToWorld(0, 0).y - 170, maxY = isoToWorld(g, g).y;
  const margin = 90;
  const clampAxis = (value, worldMin, worldMax, screen) => {
    const lo = screen - margin - worldMax * camera.zoom;
    const hi = margin - worldMin * camera.zoom;
    if (lo > hi) return (lo + hi) / 2; // mapa menor que a tela: centraliza o eixo
    return Math.max(lo, Math.min(hi, value));
  };
  camera.x = clampAxis(camera.x, minX, maxX, w);
  camera.y = clampAxis(camera.y, minY, maxY, h);
}
function screenToTile(sx, sy) {
  const wx = (sx - camera.x) / camera.zoom;
  const wy = (sy - camera.y) / camera.zoom;
  return worldToTile(wx, wy);
}

// ---------- HUD / tutorial ----------
function updateHUD() {
  const now = Date.now();
  const st = computeStats(state, now);
  $('hud-coins').textContent = fmt(state.coins);
  $('hud-gems').textContent = fmt(state.gems);
  $('hud-pop').textContent = `${fmt(st.population)}/${fmt(st.housing)}`;
  $('hud-level').textContent = st.cityLevel;
  $('hud-city-name').textContent = state.cityName || BALANCE.defaultCityName;
  $('hud-satisfaction').textContent = st.satisfaction + '%';
  $('hud-rate').textContent = `${fmt(st.totalRate * st.productivity)}/min`;
  $('btn-sound').textContent = settings().sfx ? '🔊' : '🔇';
  const claimable = MISSIONS.filter((m) => { const p = missionProgress(state, m, now); return p.done && !p.claimed; }).length
    + dailyMissions(state, now).filter((m) => m.done && !m.claimed).length
    + weeklyMissions(state, now).filter((m) => m.done && !m.claimed).length
    + ACHIEVEMENTS.filter((a) => { const p = achievementProgress(state, a, now); return p.done && !p.claimed; }).length
    + eventProgress(state, now).stages.filter((m) => m.done && !m.claimed).length;
  const badge = $('mission-badge');
  badge.textContent = claimable;
  badge.style.display = claimable ? 'inline-block' : 'none';
  updateTutorial(st);
}

function tutorialText() {
  if (state.tutorialDone || (state.tutorial && state.tutorial.done)) return null;
  if (countType(state, 'prefeitura') === 0) return t('tutCityHall');
  if (countType(state, 'residencia') === 0) return t('tutHouse');
  if (countType(state, 'mercado') === 0) return t('tutMarket');
  if (state.stats.collected === 0) return t('tutCollect');
  advanceTutorial(state, 5);
  return t('tutDone');
}
function updateTutorial() {
  const el = $('tutorial');
  if (placing) { el.className = ''; return; }
  const text = tutorialText();
  if (!text) { el.className = ''; return; }
  $('tutorial-text').innerHTML = text;
  el.className = 'show';
}

// ---------- Toast ----------
let toastTimer = null;
function toast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.className = 'show';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.className = ''; }, 2600);
}

// ---------- Folhas e modais ----------
function openSheet(id) { closeSheets(); $(id).classList.add('open'); }
function closeSheets() { document.querySelectorAll('.sheet').forEach((s) => s.classList.remove('open')); }
function openModal(id) { $(id).classList.add('open'); }
function closeModal(id) { $(id).classList.remove('open'); }

let buildCategory = 'Todas';
function renderBuildMenu() {
  const now = Date.now();
  const tabs = $('build-tabs');
  tabs.innerHTML = '';
  for (const cat of [{ id: 'Todas', emoji: '🏙️' }, ...CATEGORIES]) {
    const btn = document.createElement('button');
    btn.className = 'tab' + (buildCategory === cat.id ? ' active' : '');
    btn.textContent = `${cat.emoji} ${cat.id === 'Todas' ? t('all') : categoryName(cat.id)}`;
    btn.onclick = () => { buildCategory = cat.id; sfx.pop(); renderBuildMenu(); };
    tabs.appendChild(btn);
  }
  const query = ($('build-search').value || '').trim().toLowerCase();
  const grid = $('build-grid');
  grid.innerHTML = '';
  const level = computeStats(state, now).cityLevel;
  for (const type of BUILD_ORDER) {
    const def = BUILDINGS[type];
    if (buildCategory !== 'Todas' && def.category !== buildCategory) continue;
    if (query && !`${def.name} ${buildingName(def)} ${def.category} ${categoryName(def.category)} ${def.desc} ${buildingDesc(def)}`.toLowerCase().includes(query)) continue;
    const cost = placementCost(state, type);
    const uniqueTaken = def.unique && countType(state, type) > 0;
    const locked = !isUnlocked(state, type, now);
    const btn = document.createElement('button');
    btn.className = 'build-card' + (locked ? ' locked' : '');
    btn.dataset.type = type;
    btn.disabled = uniqueTaken || locked || state.coins < cost;
    const meta = [];
    if (def.rate) meta.push(`🪙 ${def.rate}/min`);
    if (def.housing) meta.push(`👥 ${def.housing}`);
    if (def.jobs) meta.push(`💼 ${def.jobs}`);
    if (def.energy) meta.push(`⚡ +${def.energy}`);
    if (def.water) meta.push(`💧 +${def.water}`);
    if (def.rawRate) meta.push(`🌾 ${def.rawRate} matéria/min`);
    if (def.processRate) meta.push(`🏭 processa ${def.processRate}/min`);
    if (def.storageCap) meta.push(`📦 estoque ${def.storageCap}`);
    if (def.logisticsCap) meta.push(`🚚 logística ${def.logisticsCap}/min`);
    if (def.serviceCap) meta.push(`🛡️ cobertura ${def.serviceCap}`);
    if (def.satisfaction) meta.push(`😊 ${def.satisfaction > 0 ? '+' : ''}${def.satisfaction}`);
    if (def.pollution) meta.push(`🏭 poluição ${def.pollution}`);
    if (def.green) meta.push(`🌿 verde ${def.green}`);
    btn.innerHTML = `<div class="emoji">${def.emoji}</div>
      <div class="name">${buildingName(def)}</div>
      <div class="desc">${buildingDesc(def)}</div>
      <div class="meta">${meta.join(' · ') || '—'} · ⏱️ ${def.buildSec}s · ${def.size}×${def.size}</div>
      ${locked ? `<div class="lock">${t('lockedAt', { level: def.unlockLevel, current: level })}</div>` : ''}
      <div class="cost ${cost === 0 ? 'free' : ''}">${uniqueTaken ? t('alreadyBuilt') : cost === 0 ? t('free') : '🪙 ' + fmt(cost)}</div>`;
    btn.onclick = () => { sfx.pop(); startPlacing(type); };
    grid.appendChild(btn);
  }
  if (!grid.children.length) grid.innerHTML = `<p class="empty-note">${t('noBuildingFound')}</p>`;
}
$('build-search').addEventListener('input', renderBuildMenu);

function missionRow(title, desc, current, target, rewardText, canClaim, claimed, onClaim) {
  const div = document.createElement('div');
  div.className = 'mission' + (claimed ? ' claimed' : '');
  const pct = Math.min(100, Math.round((current / target) * 100));
  div.innerHTML = `<div class="info">
      <div class="title">${title}</div>
      <div class="desc">${desc} (${fmt(Math.min(current, target))}/${fmt(target)})</div>
      <div class="bar"><i style="width:${pct}%"></i></div>
    </div>`;
  const btn = document.createElement('button');
  btn.textContent = claimed ? t('claimed') : rewardText;
  btn.className = canClaim ? 'ready' : '';
  btn.disabled = !canClaim;
  btn.onclick = onClaim;
  div.appendChild(btn);
  return div;
}
function renderMissions() {
  const now = Date.now();
  const list = $('mission-list');
  list.innerHTML = '';
  const section = (title) => {
    const h = document.createElement('div');
    h.className = 'section-title'; h.textContent = title;
    list.appendChild(h);
  };
  const reward = (c, g) => `🪙 ${fmt(c)}${g ? ' 💎 ' + g : ''}`;
  section(t('permanentMissions'));
  for (const m of MISSIONS) {
    const p = missionProgress(state, m, now);
    list.appendChild(missionRow(missionText(m).title, missionText(m).desc, p.current, p.target, reward(m.rewardCoins, m.rewardGems),
      p.done && !p.claimed, p.claimed, () => {
        const r = claimMission(state, m.id, Date.now());
        if (r.ok) { sfx.coin(); toast(`Recompensa: +${fmt(r.rewardCoins)} moedas!`); save(); renderMissions(); updateHUD(); }
      }));
  }
  for (const [kind, label, fn] of [['daily', t('dailyMissions'), dailyMissions],
                                   ['weekly', t('weeklyMissions'), weeklyMissions]]) {
    section(label);
    for (const m of fn(state, now)) {
      list.appendChild(missionRow(m.title, m.desc, m.current, m.target, reward(m.rewardCoins, m.rewardGems),
        m.done && !m.claimed, m.claimed, () => {
          const r = claimPeriodMission(state, kind, m.templateId, Date.now());
          if (r.ok) { sfx.coin(); toast(`Recompensa: +${fmt(r.rewardCoins)} moedas!`); save(); renderMissions(); updateHUD(); }
        }));
    }
  }
  section(t('achievements'));
  for (const a of ACHIEVEMENTS) {
    const p = achievementProgress(state, a, now);
    list.appendChild(missionRow(missionText(a).title, missionText(a).desc, p.current, p.target, reward(a.rewardCoins, a.rewardGems),
      p.done && !p.claimed, p.claimed, () => {
        const r = claimAchievement(state, a.id, Date.now());
        if (r.ok) { sfx.coin(); toast(`Conquista! +${fmt(r.rewardCoins)} moedas!`); save(); renderMissions(); updateHUD(); }
      }));
  }
  const ev = eventProgress(state, now);
  section(`${ev.event.name} — evento local`);
  const note = document.createElement('p');
  note.className = 'sub';
  note.innerHTML = `Evento <b>local</b> da estação (sem servidor; eventos online são da Fase 3).<br>` +
    `🎟️ Fichas de evento: <b>${fmt(ev.tokens)}</b>` +
    (ev.collectibles.length ? `<br>🏆 Colecionáveis: ${ev.collectibles.join(' · ')}` : '');
  list.appendChild(note);
  for (const stage of ev.stages) {
    list.appendChild(missionRow(stage.title, stage.desc, stage.current, stage.target,
      `🎟️ ${stage.tokens} fichas`, stage.done && !stage.claimed, stage.claimed, () => {
        const r = claimEventStage(state, stage.id, Date.now());
        if (r.ok) {
          sfx.coin();
          toast(r.collectible ? `Colecionável ganho: ${r.collectible}!` : `+${r.tokens} fichas de evento!`);
          save(); renderMissions(); updateHUD();
        }
      }));
  }
  const exchange = document.createElement('button');
  exchange.className = 'act-btn primary';
  exchange.style.width = '100%';
  exchange.textContent = `🎟️ Trocar fichas por moedas (10 fichas = 🪙 150)`;
  exchange.disabled = ev.tokens < 10;
  exchange.onclick = () => {
    const r = exchangeEventTokens(state, Date.now());
    if (r.ok) { sfx.coin(); toast(`+${fmt(r.coins)} moedas pelas fichas!`); save(); renderMissions(); updateHUD(); }
    else { sfx.error(); toast(r.error); }
  };
  list.appendChild(exchange);
}

function renderCityPanel() {
  const now = Date.now();
  const st = computeStats(state, now);
  $('city-name-input').value = state.cityName || BALANCE.defaultCityName;
  $('city-stats').innerHTML =
    `👥 População: <b>${fmt(st.population)}</b> de <b>${fmt(st.housing)}</b> vagas (alvo ${fmt(st.populationTarget)})<br>` +
    `😊 Satisfação: <b>${st.satisfaction}%</b> · 💼 Empregos: <b>${fmt(st.jobs)}</b><br>` +
    `🪙 Produção: <b>${fmt(st.totalRate * st.productivity)}/min</b> · 💰 Líquido: <b>${st.finance.net >= 0 ? '+' : '−'}${fmt(Math.abs(st.finance.net))}/min</b><br>` +
    `⚡ Energia: <b>${fmt(st.energyUse)}/${fmt(st.energy)}</b>${st.energyDeficit ? ' ⚠️ déficit!' : ''} · 💧 Água: <b>${fmt(st.waterUse)}/${fmt(st.water)}</b>${st.waterDeficit ? ' ⚠️ déficit!' : ''}<br>` +
    `🌿 Meio ambiente: <b>${st.environmentQuality}%</b> · 📦 Estoque: <b>${fmt(st.stock.goods)} produtos / ${fmt(st.stock.raw)} matéria-prima</b><br>` +
    `🏙️ Nível da cidade: <b>${st.cityLevel}</b> · 🗺️ Território: <b>${state.gridSize}×${state.gridSize}</b> · Edifícios: <b>${state.buildings.length}</b>`;
}

function renderUpgrades() {
  const now = Date.now();
  const list = $('upgrade-list');
  list.innerHTML = '';
  const candidates = state.buildings
    .filter((b) => b.level < BALANCE.maxLevel)
    .sort((a, b) => upgradeCost(a) - upgradeCost(b));
  if (!candidates.length) {
    list.innerHTML = '<p class="empty-note">Nenhum edifício para melhorar ainda.<br>Construa algo primeiro! 🏗️</p>';
    return;
  }
  for (const b of candidates) {
    const def = BUILDINGS[b.type];
    const constructing = !isReady(b, now);
    const cost = upgradeCost(b);
    const div = document.createElement('div');
    div.className = 'upgrade-row';
    const gain = def.rate ? `🪙 ${scaled(b, 'rate')} → ${Math.round(def.rate * Math.pow(BALANCE.levelScale, b.level))}/min`
      : def.housing ? `👥 ${scaled(b, 'housing')} → ${Math.round(def.housing * Math.pow(BALANCE.levelScale, b.level))} moradores`
      : def.category;
    div.innerHTML = `<div class="emoji">${def.emoji}</div>
      <div class="info"><div class="name">${def.name} · Nível ${b.level} → ${b.level + 1}</div>
      <div class="desc">${constructing ? '🔨 Em obra…' : gain}</div></div>`;
    const btn = document.createElement('button');
    btn.textContent = `⬆️ 🪙 ${fmt(cost)}`;
    btn.disabled = constructing || state.coins < cost;
    btn.onclick = () => {
      const r = upgradeBuilding(state, b.id, Date.now());
      if (r.ok) { sfx.build(); toast(`${def.name} melhorando para o nível ${r.newLevel}!`); save(); renderUpgrades(); updateHUD(); }
      else { sfx.error(); toast(r.error); }
    };
    div.appendChild(btn);
    list.appendChild(div);
  }
}

function renderLedger() {
  const list = $('ledger-list');
  list.innerHTML = '';
  const entries = [...(state.ledger || [])].reverse();
  if (!entries.length) {
    list.innerHTML = '<p class="empty-note">Nenhuma movimentação ainda.<br>Construa ou colete moedas para começar. 🪙</p>';
    return;
  }
  for (const e of entries) {
    const div = document.createElement('div');
    div.className = 'ledger-row';
    const when = e.t ? new Date(e.t).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';
    const parts = [];
    if (e.coins) parts.push(`${e.coins > 0 ? '+' : '−'}🪙 ${fmt(Math.abs(e.coins))}`);
    if (e.gems) parts.push(`${e.gems > 0 ? '+' : '−'}💎 ${fmt(Math.abs(e.gems))}`);
    const main = e.coins || e.gems;
    div.innerHTML = `<div class="info"><div class="desc">${e.desc}</div><div class="when">${when}</div></div>
      <div class="amount ${main > 0 ? 'pos' : main < 0 ? 'neg' : ''}">${parts.join('<br>') || 'grátis'}</div>`;
    list.appendChild(div);
  }
}

function renderBuildingPanel(b) {
  const now = Date.now();
  const def = BUILDINGS[b.type];
  const constructing = !isReady(b, now);
  $('panel-title').textContent = `${def.emoji} ${buildingName(def)} · ${t('level')} ${b.level}`;
  const region = regionDef(buildingRegion(b));
  const affinity = regionAffinityMult(state, b) > 1;
  const rows = [`🏷️ ${categoryName(def.category)} · 🧭 Frente: ${['Sul', 'Sudoeste', 'Sudeste', 'Norte'][b.rotation || 0]}`,
    `🗺️ Região: ${region.emoji} ${region.name}${affinity ? ' ✨ afinidade +25%' : ''}`];
  if (constructing) rows.push(b.pendingLevel ? `🔨 Estado: melhorando para o nível ${b.pendingLevel}… ${Math.ceil((b.readyAt - now) / 1000)}s` : `🔨 Estado: em construção… ${Math.ceil((b.readyAt - now) / 1000)}s`);
  else rows.push('✅ Estado: funcionando');
  if (def.rate) rows.push(`🪙 Produção: ${scaled(b, 'rate')}/min · guardado: ${fmt(b.stored)}/${scaled(b, 'cap')}`);
  if (def.housing) rows.push(`👥 Moradores: até ${scaled(b, 'housing')}`);
  if (def.jobs) rows.push(`💼 Empregos: ${scaled(b, 'jobs')}`);
  if (def.energy) rows.push(`⚡ Energia gerada: ${scaled(b, 'energy')}`);
  if (def.energyUse) rows.push(`🔌 Consome energia: ${scaled(b, 'energyUse')}`);
  if (def.satisfaction) rows.push(`😊 Satisfação: ${def.satisfaction > 0 ? '+' : ''}${def.satisfaction}`);
  if (def.rawRate) rows.push(`🌾 Matéria-prima: ${scaled(b, 'rawRate')}/min`);
  if (def.processRate) rows.push(`🏭 Processa: ${scaled(b, 'processRate')} matéria-prima/min → produtos`);
  if (def.goodsUse) rows.push(`📦 Consome produtos: ${scaled(b, 'goodsUse')}/min`);
  if (def.storageCap) rows.push(`📦 Capacidade de estoque: +${fmt(effectiveValue(state, b, 'storageCap'))}`);
  if (def.logisticsCap) rows.push(`🚚 Logística: +${fmt(effectiveValue(state, b, 'logisticsCap'))} unid./min`);
  if (def.serviceType) rows.push(`🛡️ Serviço (${def.serviceType}): cobertura p/ ${fmt(effectiveValue(state, b, 'serviceCap'))} moradores`);
  if (def.pollution) rows.push(`🏭 Poluição: ${scaled(b, 'pollution')}`);
  if (def.green) rows.push(`🌿 Área verde: ${scaled(b, 'green')}`);
  const stNow = computeStats(state, now);
  const profit = buildingProfitPerMin(state, b, stNow);
  rows.push(`🧾 Manutenção: 🪙 ${buildingMaintenance(state, b).toFixed(1)}/min · Lucro estimado: <b>${profit >= 0 ? '+' : '−'}🪙 ${Math.abs(profit).toFixed(1)}/min</b>`);
  if (b.specialization) rows.push(`🎖️ Especialização: ${SPECIALIZATIONS[b.specialization].name} (${SPECIALIZATIONS[b.specialization].desc})`);
  $('panel-stats').innerHTML = rows.join('<br>');
  const specBox = $('panel-spec');
  specBox.innerHTML = '';
  if (!b.specialization && b.level >= BALANCE.specializationLevel && !constructing) {
    const title = document.createElement('p');
    title.className = 'section-title';
    title.textContent = '🎖️ Escolha a especialização deste edifício:';
    specBox.appendChild(title);
    const row = document.createElement('div');
    row.className = 'spec-row';
    for (const specId of SPECIALIZATION_OPTIONS[def.category] || []) {
      const spec = SPECIALIZATIONS[specId];
      const btn = document.createElement('button');
      btn.innerHTML = `${spec.name}<br><small>${spec.desc}</small>`;
      btn.onclick = () => {
        const r = setSpecialization(state, b.id, specId);
        if (r.ok) { sfx.coin(); toast(`Especialização: ${spec.name}!`); save(); renderBuildingPanel(b); updateHUD(); }
        else { sfx.error(); toast(r.error); }
      };
      row.appendChild(btn);
    }
    specBox.appendChild(row);
  } else if (!b.specialization) {
    specBox.innerHTML = `<p class="sub">🎖️ Especialização libera no nível ${BALANCE.specializationLevel}.</p>`;
  }
  const collectBtn = $('panel-collect');
  collectBtn.disabled = constructing || Math.floor(b.stored) <= 0;
  collectBtn.textContent = `🪙 Coletar ${fmt(b.stored)}`;
  collectBtn.onclick = () => doCollect(b.id, true);
  const upBtn = $('panel-upgrade');
  if (b.level >= BALANCE.maxLevel) { upBtn.disabled = true; upBtn.textContent = '⭐ Nível máximo'; }
  else { upBtn.disabled = constructing || state.coins < upgradeCost(b); upBtn.textContent = `⬆️ Melhorar · 🪙 ${fmt(upgradeCost(b))}`; }
  upBtn.onclick = () => {
    const r = upgradeBuilding(state, b.id, Date.now());
    if (r.ok) { sfx.build(); toast(`Melhorando para o nível ${r.newLevel}!`); save(); renderBuildingPanel(b); updateHUD(); }
    else { sfx.error(); toast(r.error); }
  };
  const speedBtn = $('panel-speed');
  speedBtn.style.display = constructing ? 'block' : 'none';
  speedBtn.textContent = `💎 Acelerar · ${speedUpCost(b, now)} gemas`;
  speedBtn.onclick = () => {
    const r = speedUpWithGems(state, b.id, Date.now());
    if (r.ok) { sfx.build(); toast('Pronto! ⚡'); save(); renderBuildingPanel(b); updateHUD(); }
    else { sfx.error(); toast(r.error); }
  };
  $('panel-move').onclick = () => { closeSheets(); startMoving(b); };
  $('panel-rotate').onclick = () => {
    const r = rotateBuilding(state, b.id);
    if (r.ok) { sfx.pop(); save(); renderBuildingPanel(b); }
    else { sfx.error(); toast(r.error); }
  };
  const demoBtn = $('panel-demolish');
  demoBtn.disabled = b.type === 'prefeitura';
  demoBtn.textContent = b.type === 'prefeitura' ? '🏛️ Não demolível' : `🧨 Demolir · +🪙 ${fmt(b.invested * BALANCE.demolishRefundRate)}`;
  demoBtn.onclick = () => {
    const r = demolishBuilding(state, b.id, Date.now());
    if (r.ok) { sfx.pop(); toast(`Demolido. Reembolso de ${fmt(r.refund)} moedas.`); selectedId = null; closeSheets(); save(); updateHUD(); }
    else { sfx.error(); toast(r.error); }
  };
  openSheet('sheet-building');
}

function doCollect(id, keepPanel) {
  const r = collectBuilding(state, id, Date.now());
  if (r.ok) {
    sfx.coin(); vibrate(24);
    toast(`+${fmt(r.amount)} moedas 🪙`);
    save(); updateHUD();
    if (keepPanel) { const b = getBuilding(state, id); if (b) renderBuildingPanel(b); }
  } else if (keepPanel) { toast(r.error); }
  return r.ok;
}

// ---------- Posicionamento / mover ----------
function startPlacing(type) {
  closeSheets();
  const g = state.gridSize;
  // começa num terreno livre perto do centro (nunca sobre outro edifício)
  let spot = { x: Math.floor(g / 2), y: Math.floor(g / 2) };
  outer: for (let r = 0; r < g; r++) {
    for (let y = 0; y < g; y++) for (let x = 0; x < g; x++) {
      if (Math.max(Math.abs(x - spot.x), Math.abs(y - spot.y)) !== r) continue;
      if (canPlace(state, type, x, y).ok) { spot = { x, y }; break outer; }
    }
  }
  placing = { type, x: spot.x, y: spot.y, valid: false, moveId: null, rotation: 0 };
  refreshGhost();
  $('place-text').textContent = `${BUILDINGS[type].emoji} Toque no terreno para posicionar: ${BUILDINGS[type].name} · 🔄 gira a frente`;
  $('place-confirm').textContent = placementCost(state, type) === 0 ? '✅ Construir grátis' : `✅ Construir · 🪙 ${fmt(placementCost(state, type))}`;
  $('placebar').className = 'show';
}
function startMoving(b) {
  placing = { type: b.type, x: b.x, y: b.y, valid: true, moveId: b.id, rotation: b.rotation || 0 };
  $('place-text').textContent = `↔️ Toque no novo local de: ${BUILDINGS[b.type].name}`;
  $('place-confirm').textContent = '✅ Mover para cá';
  $('placebar').className = 'show';
}
function refreshGhost() {
  if (!placing) return;
  placing.valid = canPlace(state, placing.type, placing.x, placing.y, placing.moveId).ok;
  $('place-confirm').disabled = !placing.valid;
  $('place-confirm').style.opacity = placing.valid ? '1' : '.45';
}
function endPlacing() { placing = null; intelHighlight = null; $('placebar').className = ''; }
$('place-cancel').onclick = () => { sfx.pop(); endPlacing(); };
$('place-rotate').onclick = () => {
  if (!placing) return;
  placing.rotation = ((placing.rotation || 0) + 1) % 4;
  refreshGhost();
  sfx.pop();
};
$('place-confirm').onclick = () => {
  if (!placing || !placing.valid) return;
  if (placing.moveId) {
    const r = moveBuilding(state, placing.moveId, placing.x, placing.y);
    if (r.ok) {
      const b = getBuilding(state, placing.moveId);
      if (b) b.rotation = placing.rotation || 0;
      sfx.build(); toast('Edifício movido!');
    } else { sfx.error(); toast(r.error); }
  } else {
    const r = placeBuilding(state, placing.type, placing.x, placing.y, Date.now(), placing.rotation || 0);
    if (r.ok) {
      sfx.build();
      toast(r.cost === 0 ? `${BUILDINGS[placing.type].name} construída grátis! 🎉` : `${BUILDINGS[placing.type].name} em construção! 🔨`);
      selectedId = r.building.id;
    } else { sfx.error(); toast(r.error); }
  }
  endPlacing(); save(); updateHUD();
};

// ---------- Entrada: arrastar, pinça, toque ----------
const pointers = new Map();
let dragStart = null;
let pinchDist = 0;
let moved = false;

canvas.addEventListener('pointerdown', (e) => {
  try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ponteiro sintético/sem captura */ }
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 1) { dragStart = { x: e.clientX, y: e.clientY, camX: camera.x, camY: camera.y }; moved = false; }
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    pinchDist = Math.hypot(a.x - b.x, a.y - b.y);
  }
});
canvas.addEventListener('pointermove', (e) => {
  if (!pointers.has(e.pointerId)) return;
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    if (pinchDist > 0) {
      const rect = canvas.getBoundingClientRect();
      zoomAt((a.x + b.x) / 2 - rect.left, (a.y + b.y) / 2 - rect.top, camera.zoom * (d / pinchDist));
    }
    pinchDist = d;
    moved = true;
  } else if (dragStart) {
    const dx = e.clientX - dragStart.x, dy = e.clientY - dragStart.y;
    if (Math.hypot(dx, dy) > 8) moved = true;
    if (moved && !placing) { camera.x = dragStart.camX + dx; camera.y = dragStart.camY + dy; clampCamera(); }
  }
});
canvas.addEventListener('pointerup', (e) => {
  pointers.delete(e.pointerId);
  if (!moved && pointers.size === 0) {
    const rect = canvas.getBoundingClientRect();
    handleTap(e.clientX - rect.left, e.clientY - rect.top);
  }
  if (pointers.size === 0) dragStart = null;
});
canvas.addEventListener('pointercancel', (e) => { pointers.delete(e.pointerId); dragStart = null; });
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  const rect = canvas.getBoundingClientRect();
  zoomAt(e.clientX - rect.left, e.clientY - rect.top, camera.zoom * (e.deltaY < 0 ? 1.12 : 0.89));
}, { passive: false });

function zoomAt(sx, sy, newZoom) {
  newZoom = Math.max(0.45, Math.min(2.4, newZoom));
  const wx = (sx - camera.x) / camera.zoom;
  const wy = (sy - camera.y) / camera.zoom;
  camera.zoom = newZoom;
  camera.x = sx - wx * newZoom;
  camera.y = sy - wy * newZoom;
  clampCamera();
}

function handleTap(sx, sy) {
  const tile = screenToTile(sx, sy);
  if (placing) {
    const def = BUILDINGS[placing.type];
    placing.x = Math.max(0, Math.min(state.gridSize - def.size, tile.x - Math.floor(def.size / 2)));
    placing.y = Math.max(0, Math.min(state.gridSize - def.size, tile.y - Math.floor(def.size / 2)));
    refreshGhost();
    sfx.pop();
    return;
  }
  const b = buildingAt(state, tile.x, tile.y);
  if (!b) { selectedId = null; closeSheets(); return; }
  selectedId = b.id;
  accrue(state, Date.now());
  if (isReady(b, Date.now()) && b.stored >= 5) { doCollect(b.id, false); return; }
  sfx.pop();
  renderBuildingPanel(b);
}

// ---------- Botões principais ----------
$('btn-build').onclick = () => { sfx.pop(); renderBuildMenu(); openSheet('sheet-build'); };
$('btn-missions').onclick = () => { sfx.pop(); renderMissions(); openSheet('sheet-missions'); };
$('btn-expand').onclick = () => {
  sfx.pop();
  const cost = expansionCost(state);
  if (cost === null) { toast('Território máximo (16×16) atingido. Desbloqueie as regiões em Relatórios → Regiões!'); return; }
  const next = BALANCE.territorySizes[state.territory + 1];
  $('expand-text').innerHTML = `Ampliar a cidade de <b>${state.gridSize}×${state.gridSize}</b> para <b>${next}×${next}</b> terrenos por <b>🪙 ${fmt(cost)}</b>?<br>Você tem 🪙 ${fmt(state.coins)}.`;
  $('expand-confirm').disabled = state.coins < cost;
  $('expand-confirm').style.opacity = state.coins < cost ? '.45' : '1';
  openModal('modal-expand');
};
$('expand-confirm').onclick = () => {
  const r = expandTerritory(state, Date.now());
  closeModal('modal-expand');
  if (r.ok) { sfx.build(); toast(`Território expandido para ${r.gridSize}×${r.gridSize}! 🗺️`); centerCamera(); save(); updateHUD(); }
  else { sfx.error(); toast(r.error); }
};
$('expand-cancel').onclick = () => closeModal('modal-expand');
$('btn-center').onclick = () => { sfx.pop(); centerCamera(); };
$('btn-sound').onclick = () => { updateSettings(state, { sfx: !settings().sfx }); save(); applySettings(); updateHUD(); if (settings().sfx) sfx.pop(); };
function openSettings() {
  const st = computeStats(state, Date.now());
  const cfg = settings();
  $('settings-text').innerHTML =
    `🏛️ <b>${state.cityName || BALANCE.defaultCityName}</b> · ${t('level')} ${st.cityLevel}<br>` +
    `👥 <b>${fmt(st.population)}/${fmt(st.housing)}</b> · 😊 ${st.satisfaction}%<br>` +
    t('settingsSavedNote');
  const box = $('settings-controls');
  box.innerHTML = '';
  const row = (label, control) => {
    const div = document.createElement('div'); div.className = 'setting-row';
    const span = document.createElement('span'); span.textContent = label;
    div.appendChild(span); div.appendChild(control); box.appendChild(div);
  };
  const select = (value, options, onChange) => {
    const sel = document.createElement('select');
    for (const [v, label] of options) {
      const opt = document.createElement('option'); opt.value = v; opt.textContent = label;
      if (String(v) === String(value)) opt.selected = true;
      sel.appendChild(opt);
    }
    sel.onchange = () => onChange(sel.value);
    return sel;
  };
  const toggle = (value, onChange) => {
    const btn = document.createElement('button');
    btn.className = 'toggle' + (value ? ' on' : '');
    btn.textContent = value ? t('on') : t('off');
    btn.onclick = () => onChange(!value);
    return btn;
  };
  const apply = (patch) => {
    updateSettings(state, patch); save(); applySettings(); resize(); updateHUD(); openSettings();
  };
  row(t('language'), select(cfg.language, LANGUAGES.map((l) => [l.id, `${l.flag} ${l.name}`]),
    (v) => apply({ language: v })));
  row(t('music'), toggle(cfg.music, (v) => apply({ music: v })));
  row(t('sfx'), toggle(cfg.sfx, (v) => apply({ sfx: v })));
  row(t('vibration'), toggle(cfg.vibration, (v) => { apply({ vibration: v }); if (v) vibrate(30); }));
  row(t('quality'), select(cfg.quality,
    [['alta', t('qualityHigh')], ['media', t('qualityMedium')], ['baixa', t('qualityLow')]],
    (v) => apply({ quality: v })));
  row(t('animations'), toggle(cfg.animations, (v) => apply({ animations: v })));
  row(t('batterySaver'), toggle(cfg.batterySaver, (v) => apply({ batterySaver: v })));
  row(t('uiScale'), select(cfg.uiScale,
    [[0.9, '90%'], [1, '100%'], [1.15, '115%'], [1.3, '130%']],
    (v) => apply({ uiScale: Number(v) })));
  row(t('contrast'), toggle(cfg.contrast, (v) => apply({ contrast: v })));
  openModal('modal-settings');
}
$('btn-settings').onclick = () => { sfx.pop(); openSettings(); };
$('btn-title-settings').onclick = () => { sfx.pop(); openSettings(); };
$('settings-close').onclick = () => closeModal('modal-settings');
$('btn-upgrades').onclick = () => { sfx.pop(); renderUpgrades(); openSheet('sheet-upgrades'); };
$('btn-reports').onclick = () => { sfx.pop(); renderReportsHome(); };
$('city-finance').onclick = () => { sfx.pop(); renderReport('finance'); };
$('city-managers').onclick = () => { sfx.pop(); renderManagers(); };
$('city-regions').onclick = () => { sfx.pop(); renderReport('regions'); };
$('city-reports').onclick = () => { sfx.pop(); renderReportsHome(); };
$('city-empire').onclick = () => { sfx.pop(); renderEmpire(); openSheet('sheet-empire'); };
$('btn-intel').onclick = () => { sfx.pop(); openIntel('assistente'); };
$('city-intel').onclick = () => { sfx.pop(); openIntel('assistente'); };
$('hud-city').onclick = () => { sfx.pop(); renderCityPanel(); openSheet('sheet-city'); };
$('city-name-save').onclick = () => {
  const r = renameCity(state, $('city-name-input').value);
  if (r.ok) { sfx.coin(); toast(`Cidade renomeada para ${r.cityName}! 🏛️`); save(); updateHUD(); renderCityPanel(); refreshTitle(); }
  else { sfx.error(); toast(r.error); }
};
$('city-expand').onclick = () => { closeSheets(); $('btn-expand').click(); };
$('city-ledger').onclick = () => { sfx.pop(); renderLedger(); openSheet('sheet-ledger'); };
$('city-upgrades').onclick = () => { sfx.pop(); renderUpgrades(); openSheet('sheet-upgrades'); };
$('city-settings').onclick = () => { closeSheets(); openSettings(); };
$('settings-reset').onclick = () => {
  if (confirm('Apagar a cidade e começar do zero? Isso não tem volta.')) {
    const keepSettings = settings();
    state = createState(Date.now());
    updateSettings(state, keepSettings);
    selectedId = null; endPlacing(); closeModal('modal-settings'); applySettings();
    save(); centerCamera(); updateHUD(); refreshTitle();
    toast('Nova cidade fundada! 🏙️');
  }
};
$('zoom-in').onclick = () => zoomAt(canvas._w / 2, canvas._h / 2, camera.zoom * 1.25);
$('zoom-out').onclick = () => zoomAt(canvas._w / 2, canvas._h / 2, camera.zoom * 0.8);
$('tutorial-close').onclick = () => { skipTutorial(state); save(); updateTutorial(); };
document.querySelectorAll('.sheet .close').forEach((btn) => { btn.onclick = () => closeSheets(); });
$('offline-ok').onclick = () => { closeModal('modal-offline'); sfx.coin(); };


// ---------- Introdução com a Marta (pulável; veterano não é forçado) ----------
let introStep = 0;
function showIntro() {
  const steps = [t('intro1'), t('intro2'), t('intro3')];
  introStep = Math.min(introStep, steps.length - 1);
  $('intro-title').textContent = t('introTitle');
  $('intro-guide').textContent = t('guideName');
  $('intro-text').textContent = steps[introStep];
  $('intro-next').textContent = introStep >= steps.length - 1 ? t('introStart') : t('introNext');
  $('intro-skip').textContent = t('introSkip');
  $('intro-dots').innerHTML = steps.map((_, i) => `<i class="${i === introStep ? 'active' : ''}"></i>`).join('');
  openModal('modal-intro');
}
function closeIntro(skipped) {
  closeModal('modal-intro');
  if (skipped) skipTutorial(state);
  else advanceTutorial(state, 1);
  save(); updateHUD();
}
$('intro-next').onclick = () => {
  sfx.pop();
  if (introStep >= 2) closeIntro(false);
  else { introStep++; showIntro(); }
};
$('intro-skip').onclick = () => closeIntro(true);

// ---------- Tela inicial ----------
function refreshTitle() {
  const hasCity = state.buildings.length > 0;
  $('btn-play').textContent = hasCity ? t('continueCity') : t('play');
  const label = $('title-city');
  label.style.display = hasCity ? 'block' : 'none';
  if (hasCity) label.textContent = `🏛️ ${state.cityName || BALANCE.defaultCityName} · 🪙 ${fmt(state.coins)}`;
}
function startGame() {
  $('title').classList.add('hidden');
  sfx.build();
  centerCamera();
  updateHUD();
  if (recoveredSave) { toast('Save anterior estava corrompido e foi recuperado com uma cidade nova.'); recoveredSave = false; }
  if (!state.tutorialDone && !(state.tutorial && state.tutorial.introSeen) && state.buildings.length === 0) {
    introStep = 0; showIntro();
  }
  if (pendingOffline) {
    const hours = Math.floor(pendingOffline.effectiveMs / 3600000);
    const mins = Math.floor((pendingOffline.effectiveMs % 3600000) / 60000);
    $('offline-text').innerHTML = `Sua cidade trabalhou por <b>${hours}h ${mins}min</b>${pendingOffline.capped ? ' (teto offline de 8h)' : ''} enquanto você estava fora:`
      + (pendingOffline.worldSummary && pendingOffline.worldSummary.length
        ? `<br><br>🌐 <b>O mundo também andou:</b><br>${pendingOffline.worldSummary.map(escHtml).join('<br>')}` : '');
    $('offline-gain').textContent = `+🪙 ${fmt(pendingOffline.coins)}`;
    openModal('modal-offline');
    pendingOffline = null;
    save();
  }
}
$('btn-play').onclick = startGame;
$('btn-new').onclick = () => {
  if (state.buildings.length === 0 || confirm('Começar uma cidade nova? O progresso atual será apagado.')) {
    const keepSettings = settings();
    state = createState(Date.now());
    updateSettings(state, keepSettings);
    save(); applySettings();
    startGame();
  }
};

// ---------- Central de relatórios (Fase 2) ----------
const NEED_LABELS = {
  moradia: '🏠 Moradia', alimentacao: '🍽️ Alimentação', saude: '🏥 Saúde',
  educacao: '🎓 Educação', seguranca: '🚓 Segurança', lazer: '🌳 Lazer',
  transporte: '🚌 Transporte', emprego: '💼 Emprego', comercio: '🛒 Comércio',
  meioAmbiente: '🌿 Meio ambiente',
};
const SERVICE_LABELS = {
  saude: '🏥 Saúde', educacao: '🎓 Educação', seguranca: '🚓 Segurança',
  bombeiros: '🚒 Bombeiros', agua: '💧 Água', saneamento: '🚰 Saneamento',
  transporte: '🚌 Transporte', limpeza: '♻️ Limpeza urbana', lazer: '🌳 Lazer',
};
function needBar(label, value) {
  const cls = value < 40 ? 'bad' : value < 70 ? 'low' : '';
  return `<div class="need-row"><span class="label">${label}</span>` +
    `<span class="bar"><i class="${cls}" style="width:${Math.max(0, Math.min(100, value))}%"></i></span>` +
    `<span class="val">${Math.round(value)}%</span></div>`;
}
function openReport(title, sub, bodyHtml) {
  $('report-title').textContent = title;
  $('report-sub').innerHTML = sub;
  $('report-body').innerHTML = bodyHtml;
  openSheet('sheet-report');
}
function renderReportsHome() {
  const items = [
    ['💰 Financeiro', 'finance'], ['👥 População', 'population'],
    ['🏭 Produção e estoques', 'production'], ['🛡️ Serviços públicos', 'services'],
    ['🧑‍💼 Gestores', 'managers'], ['🗺️ Regiões', 'regions'],
    ['🏙️ Desenvolvimento', 'development'], ['🧾 Histórico', 'ledger'],
    ['🧠 Assistente do Prefeito', 'intel'],
  ];
  openReport('📊 Central de relatórios', 'A situação da sua cidade, sem sobrecarregar a tela.',
    `<div class="report-grid">${items.map(([label, id]) =>
      `<button class="act-btn" data-report="${id}">${label}</button>`).join('')}</div>`);
  document.querySelectorAll('[data-report]').forEach((btn) => {
    btn.onclick = () => { sfx.pop(); renderReport(btn.dataset.report); };
  });
}
function renderReport(kind) {
  if (kind === 'intel') { openIntel('assistente'); return; }
  const now = Date.now();
  const st = computeStats(state, now);
  if (kind === 'ledger') { renderLedger(); openSheet('sheet-ledger'); return; }
  if (kind === 'finance') {
    const f = st.finance;
    const profits = state.buildings.filter((b) => isReady(b, now))
      .map((b) => ({ b, profit: buildingProfitPerMin(state, b, st) }))
      .sort((a, b2) => b2.profit - a.profit);
    const row = ({ b, profit }) => `<div class="ledger-row"><div class="info">
      <div class="desc">${BUILDINGS[b.type].emoji} ${BUILDINGS[b.type].name} · Nv. ${b.level}</div>
      <div class="when">manutenção 🪙 ${buildingMaintenance(state, b).toFixed(1)}/min</div></div>
      <div class="amount ${profit >= 0 ? 'pos' : 'neg'}">${profit >= 0 ? '+' : '−'}🪙 ${Math.abs(profit).toFixed(1)}/min</div></div>`;
    openReport('💰 Painel financeiro', 'Orçamento municipal por minuto (impostos − salários − manutenção).',
      `<p class="stat-rows">
        📈 Receita de produção: <b>🪙 ${fmt(f.revenueRate)}/min</b> (coletável nos edifícios)<br>
        🏛️ Impostos: <b>+🪙 ${f.taxes.toFixed(1)}/min</b><br>
        💼 Salários (${fmt(st.jobs)} empregos): <b>−🪙 ${f.salaries.toFixed(1)}/min</b><br>
        🧾 Manutenção: <b>−🪙 ${f.maintenance.toFixed(1)}/min</b><br>
        💰 Líquido do orçamento: <b>${f.net >= 0 ? '+' : '−'}🪙 ${Math.abs(f.net).toFixed(1)}/min</b><br>
        🪙 Tesouro: <b>${fmt(state.coins)}</b>${state.treasuryDeficit > 0 ? ` · déficit acumulado absorvido: 🪙 ${fmt(state.treasuryDeficit)}` : ''}
      </p>
      <div class="section-title">🏆 Edifícios mais lucrativos</div>
      ${profits.slice(0, 5).map(row).join('') || '<p class="empty-note">Nenhum edifício pronto ainda.</p>'}
      <div class="section-title">⚠️ Menos lucrativos (custo de serviço público é normal)</div>
      ${profits.slice(-5).reverse().map(row).join('')}`);
    return;
  }
  if (kind === 'population') {
    const problems = Object.entries(st.needs).sort((a, b) => a[1] - b[1]).slice(0, 3);
    openReport('👥 População e necessidades',
      `Satisfação geral <b>${st.satisfaction}%</b> — influencia migração e produtividade.`,
      `<p class="stat-rows">
        👥 População: <b>${fmt(st.population)}</b> / ${fmt(st.housing)} vagas (alvo ${fmt(st.populationTarget)})<br>
        🏠 Classes — baixa: <b>${fmt(st.populationByClass.baixa)}</b> · média: <b>${fmt(st.populationByClass.media)}</b> · alta: <b>${fmt(st.populationByClass.alta)}</b><br>
        💼 Empregos: <b>${fmt(st.jobs)}</b> · vagas abertas: <b>${fmt(st.vacancies)}</b> · desempregados: <b>${fmt(st.unemployed)}</b> (${Math.round(st.unemploymentRate * 100)}%)<br>
        💵 Salário médio de referência: <b>🪙 ${fmt(st.avgSalary)}/dia</b> por emprego<br>
        🗺️ Por região — centro: ${fmt(st.populationByRegion.centro)} · residencial: ${fmt(st.populationByRegion.residencial)} · comercial: ${fmt(st.populationByRegion.comercial)} · industrial: ${fmt(st.populationByRegion.industrial)}
      </p>
      <div class="section-title">Necessidades da população</div>
      ${Object.entries(st.needs).map(([k, v]) => needBar(NEED_LABELS[k] || k, v)).join('')}
      <div class="section-title">⚠️ Maiores problemas agora</div>
      <p class="stat-rows">${problems.map(([k, v]) => `${NEED_LABELS[k]}: <b>${Math.round(v)}%</b>`).join(' · ')}</p>`);
    return;
  }
  if (kind === 'production') {
    openReport('🏭 Produção, estoques e logística',
      'Cadeia: matéria-prima → processamento → produtos → comércio.',
      `<p class="stat-rows">
        🌾 Matéria-prima: <b>${fmt(st.stock.raw)}</b> em estoque · produção <b>${st.rawRate.toFixed(1)}/min</b><br>
        📦 Produtos: <b>${fmt(st.stock.goods)}</b> em estoque · processamento <b>${st.processRate.toFixed(1)}/min</b><br>
        🛒 Demanda do comércio: <b>${st.goodsDemand.toFixed(1)} produtos/min</b> · vendas a <b>${Math.round(st.commerceStockFactor * 100)}%</b> ${st.commerceStockFactor >= 1 ? '✅ com estoque' : '⚠️ estoque baixo reduz vendas'}<br>
        🏬 Capacidade de armazenamento: <b>${fmt(st.storageCap)}</b> (depósitos aumentam)<br>
        🚚 Capacidade logística (caminhões): <b>${fmt(st.logisticsCap)} unid./min</b> — limita processamento + entregas<br>
        📊 Total produzido na história: <b>${fmt(state.stats.goodsProduced || 0)} produtos</b> · ${fmt(state.stats.rawProduced || 0)} de matéria-prima
      </p>
      ${needBar('📦 Estoque de produtos', st.storageCap ? (st.stock.goods / st.storageCap) * 100 : 0)}
      ${needBar('🌾 Estoque de matéria-prima', st.storageCap ? (st.stock.raw / st.storageCap) * 100 : 0)}`);
    return;
  }
  if (kind === 'services') {
    openReport('🛡️ Serviços públicos',
      'Cobertura = capacidade do serviço ÷ população. Qualidade sobe com o nível dos edifícios.',
      `${Object.entries(SERVICE_LABELS).map(([k, label]) => needBar(label, st.serviceCoverage[k] || 0)).join('')}
      <p class="stat-rows" style="margin-top:10px">
        ⚡ Energia: <b>${fmt(st.energyUse)}/${fmt(st.energy)}</b>${st.energyDeficit ? ' ⚠️ déficit derruba a produção!' : ' ✅'}<br>
        💧 Água: <b>${fmt(st.waterUse)}/${fmt(st.water)}</b>${st.waterDeficit ? ' ⚠️ déficit!' : ' ✅'}<br>
        🌿 Meio ambiente: <b>${st.environmentQuality}%</b> (poluição ${fmt(st.pollution)} × verde ${fmt(st.green)} — parques e reciclagem ajudam)
      </p>`);
    return;
  }
  if (kind === 'regions') {
    const body = REGIONS.map((region) => {
      const unlocked = isRegionUnlocked(state, region.id);
      const req = region.unlock;
      const count = state.buildings.filter((b) => buildingRegion(b) === region.id).length;
      return `<div class="manager-card"><div class="head"><div class="emoji">${region.emoji}</div>
        <div><div class="name">${region.name} ${unlocked ? '✅' : '🔒'}</div>
        <div class="desc">${region.desc}<br>Edifícios aqui: <b>${count}</b> · população: <b>${fmt(st.populationByRegion[region.id] || 0)}</b>
        ${unlocked ? '' : `<br>Requisitos: expansão ${req.territory} do território · nível ${req.cityLevel} da cidade · 🪙 ${fmt(req.cost)}`}</div></div></div>
        ${unlocked ? '' : `<div class="actions"><button data-unlock-region="${region.id}">🔓 Desbloquear · 🪙 ${fmt(req.cost)}</button></div>`}
      </div>`;
    }).join('');
    openReport('🗺️ Regiões da cidade',
      'Edifício da categoria certa na região certa rende +25% (sem punição fora dela). Expanda o território para revelar novas regiões.',
      body);
    document.querySelectorAll('[data-unlock-region]').forEach((btn) => {
      btn.onclick = () => {
        const r = unlockRegion(state, btn.dataset.unlockRegion, Date.now());
        if (r.ok) { sfx.build(); toast(`${r.region.name} desbloqueada! 🎉`); save(); updateHUD(); renderReport('regions'); }
        else { sfx.error(); toast(r.error); }
      };
    });
    return;
  }
  if (kind === 'managers') { renderManagers(); return; }
  // development
  const nextThreshold = BALANCE.cityLevelThresholds[st.cityLevel - 1];
  openReport('🏙️ Desenvolvimento',
    'Progressão da cidade e próximos desbloqueios.',
    `<p class="stat-rows">
      🏙️ Nível da cidade: <b>${st.cityLevel}</b>${nextThreshold ? ` · próximo nível com <b>${fmt(nextThreshold)} habitantes</b> (faltam ${fmt(Math.max(0, nextThreshold - st.population))})` : ' · nível máximo'}<br>
      👥 População: <b>${fmt(st.population)}</b> · 😊 satisfação <b>${st.satisfaction}%</b> · produtividade <b>${Math.round(st.productivity * 100)}%</b><br>
      🏗️ Edifícios: <b>${state.buildings.length}</b> de 53 tipos no catálogo · 🗺️ regiões abertas: <b>${(state.regionsUnlocked || []).length}/4</b><br>
      🧑‍💼 Gestores: <b>${(state.managers || []).length}</b> · 🎟️ fichas de evento: <b>${fmt(state.eventTokens || 0)}</b><br>
      🏆 Colecionáveis: <b>${(state.collectibles || []).join(' · ') || 'nenhum ainda'}</b>
    </p>
    <div class="section-title">🔓 Próximos edifícios a desbloquear</div>
    <p class="stat-rows">${Object.values(BUILDINGS).filter((d) => d.unlockLevel > st.cityLevel)
      .sort((a, b) => a.unlockLevel - b.unlockLevel).slice(0, 6)
      .map((d) => `${d.emoji} ${d.name} — nível ${d.unlockLevel}`).join('<br>') || 'Catálogo completo desbloqueado! 🎉'}</p>`);
}
function renderManagers() {
  const now = Date.now();
  const managers = state.managers || [];
  const cards = managers.map((m) => {
    const rarity = rarityDef(m.rarity);
    const bonusPct = Math.round(managerBonusValue(m) * 100);
    const assignLabel = m.assignedTo
      ? (m.assignedTo.kind === 'category' ? `categoria ${m.assignedTo.value}`
        : m.assignedTo.kind === 'region' ? `região ${regionDef(m.assignedTo.value)?.name || m.assignedTo.value}`
        : `função ${{production:'produção',maintenance:'manutenção',logistics:'logística',satisfaction:'satisfação',service:'serviços',tax:'impostos'}[m.assignedTo.value] || m.assignedTo.value}`)
      : 'sem atribuição (bônus inativo)';
    return `<div class="manager-card"><div class="head"><div class="emoji">${m.emoji}</div>
      <div><div class="name">${m.name} ${'⭐'.repeat(m.stars || 0)}</div>
      <div class="desc">${rarity.emoji} ${rarity.name} · nível ${m.level} (XP ${Math.floor(m.xp)}/${100 * m.level}) · 🧩 ${m.fragments || 0} fragmentos<br>
      Habilidade: <b>${m.skill.label} +${bonusPct}%</b><br>Atribuição: <b>${assignLabel}</b></div></div></div>
      <div class="actions">
        <button data-assign="${m.uid}">🎯 Atribuir</button>
        <button data-star="${m.uid}" ${(m.fragments || 0) < starCost(m) || (m.stars || 0) >= 5 ? 'disabled' : ''}>⭐ Estrela (${starCost(m)} 🧩)</button>
        <button data-dismiss="${m.uid}">👋 Demitir</button>
      </div></div>`;
  }).join('');
  openReport('🧑‍💼 Gestores',
    `Recrutar custa 🪙 ${fmt(BALANCE.managerRecruitCost)}. Chances: ${MANAGER_RARITIES.map((r) => `${r.emoji} ${r.name} ${Math.round(r.chance * 100)}%`).join(' · ')}. Duplicata vira fragmentos.`,
    `<button class="act-btn primary" id="manager-recruit" style="width:100%;margin-bottom:12px" ${state.coins < BALANCE.managerRecruitCost ? 'disabled' : ''}>
       🎲 Recrutar gestor · 🪙 ${fmt(BALANCE.managerRecruitCost)}</button>
     ${cards || '<p class="empty-note">Nenhum gestor ainda.<br>Recrute o primeiro para bônus reais na economia! 🧑‍💼</p>'}`);
  $('manager-recruit').onclick = () => {
    const r = recruitManager(state, Date.now());
    if (r.ok) {
      sfx.coin();
      toast(r.duplicate ? `${r.manager.name} já estava no time: +${r.fragments} fragmentos 🧩`
        : `${r.manager.emoji} ${r.manager.name} contratado(a)!`);
      save(); updateHUD(); renderManagers();
    } else { sfx.error(); toast(r.error); }
  };
  document.querySelectorAll('[data-dismiss]').forEach((btn) => {
    btn.onclick = () => {
      if (confirm('Demitir este gestor?')) {
        dismissManager(state, Number(btn.dataset.dismiss), Date.now());
        save(); updateHUD(); renderManagers();
      }
    };
  });
  document.querySelectorAll('[data-star]').forEach((btn) => {
    btn.onclick = () => {
      const r = upgradeManagerStar(state, Number(btn.dataset.star));
      if (r.ok) { sfx.coin(); toast(`⭐ Gestor agora tem ${r.stars} estrela(s)!`); save(); renderManagers(); }
      else { sfx.error(); toast(r.error); }
    };
  });
  document.querySelectorAll('[data-assign]').forEach((btn) => {
    btn.onclick = () => {
      const m = (state.managers || []).find((x) => x.uid === Number(btn.dataset.assign));
      if (!m) return;
      // Cicla atribuições úteis: categoria da habilidade → região centro → função → nenhuma
      const options = [
        m.skill.category ? { kind: 'category', value: m.skill.category } : { kind: 'category', value: 'Comercial' },
        { kind: 'region', value: 'centro' },
        { kind: 'region', value: 'industrial' },
        { kind: 'function', value: m.skill.kind },
        null,
      ];
      const current = JSON.stringify(m.assignedTo);
      const idx = options.findIndex((o) => JSON.stringify(o) === current);
      const next = options[(idx + 1) % options.length];
      assignManager(state, m.uid, next);
      sfx.pop(); save(); renderManagers();
    };
  });
}

// ---------- Crises (modal de decisão) ----------
let crisisShownFor = null;
function checkCrisis() {
  if (!state.crisis) { crisisShownFor = null; return; }
  const key = state.crisis.id + state.crisis.startedAt;
  if (crisisShownFor === key) return;
  const crisis = CRISES.find((c) => c.id === state.crisis.id);
  if (!crisis) return;
  crisisShownFor = key;
  $('crisis-emoji').textContent = crisis.emoji;
  $('crisis-title').textContent = crisis.title;
  $('crisis-desc').textContent = crisis.desc;
  const box = $('crisis-options');
  box.innerHTML = '';
  for (const option of crisis.options) {
    const btn = document.createElement('button');
    btn.textContent = option.label;
    btn.onclick = () => {
      const r = resolveCrisis(state, option.id, Date.now());
      if (r.ok) { closeModal('modal-crisis'); sfx.build(); toast('Decisão tomada, prefeito! 🏛️'); save(); updateHUD(); }
      else { sfx.error(); toast(r.error); }
    };
    box.appendChild(btn);
  }
  openModal('modal-crisis');
}


// ---------- Fase 5.1: Painel do Império ----------
function escHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function optionsHtml(items, current, valueKey = 'id', labelKey = 'name') {
  return items.map((item) => {
    const value = typeof item === 'string' ? item : item[valueKey];
    const label = typeof item === 'string' ? item : item[labelKey];
    return `<option value="${escHtml(value)}" ${value === current ? 'selected' : ''}>${escHtml(label)}</option>`;
  }).join('');
}
// Fase 7: temas cosméticos de fidelidade aparecem com 🔒 até o servidor
// confirmar o desbloqueio (Online → Recompensas guarda a lista local).
// Se a cidade já usa o tema, ele continua selecionável (save compatível).
function themeOptionsHtml(current) {
  let unlocked = [];
  try { unlocked = JSON.parse(localStorage.getItem('cityEmpireCosmetics') || '[]'); } catch { unlocked = []; }
  return CITY_THEMES.map((theme) => {
    const locked = theme.loyaltyDays && theme.id !== current && !unlocked.includes(theme.id);
    const label = locked
      ? `🔒 ${theme.name} (marco de ${theme.loyaltyDays} dias de conta)`
      : theme.name;
    return `<option value="${escHtml(theme.id)}" ${theme.id === current ? 'selected' : ''} ${locked ? 'disabled' : ''}>${escHtml(label)}</option>`;
  }).join('');
}
function renderEmpire() {
  const now = Date.now();
  const summary = empireSummary(state, now);
  const st = computeStats(state, now);
  const found = foundCityCost(state);
  const cities = summary.cities;
  const routes = state.empire.tradeRoutes || [];
  const scenarios = state.empire.scenarios || [];
  const characters = CHARACTERS.map((c) => `${c.emoji} ${escHtml(c.name)}: relação <b>${state.empire.characters[c.id] || 0}</b>`).join('<br>');
  const spaceRuns = state.spaceMissions || [];
  const body = $('empire-body');
  body.innerHTML = `
    <p class="stat-rows">
      👑 Cidades: <b>${summary.cityCount}/${summary.maxCities}</b> · 👥 População total: <b>${fmt(summary.population)}</b><br>
      💰 Patrimônio: <b>🪙 ${fmt(summary.patrimony)}</b> · Tesouro compartilhado: <b>🪙 ${fmt(summary.coins)}</b> · 💎 ${fmt(summary.gems)} · 🎟️ ${fmt(summary.eventTokens)}<br>
      📈 Produção do império: <b>🪙 ${summary.productionPerMin}/min</b> · Líquido orçamentário: <b>${summary.financeNetPerMin >= 0 ? '+' : '−'}🪙 ${Math.abs(summary.financeNetPerMin)}/min</b><br>
      🚚 Rotas internas: <b>${summary.tradeRoutes}</b> · já moveram <b>${fmt(summary.tradeMoved)} unidades</b><br>
      🎚️ Dificuldade: <b>${escHtml(DIFFICULTIES[summary.difficulty].name)}</b>${summary.crisisReduced ? ' · crises reduzidas' : ''} · Cidade ativa: <b>${escHtml(state.cityName)}</b>
    </p>
    <div class="section-title">🏙️ Suas cidades</div>
    ${cities.map((c) => `<div class="manager-card"><div class="head"><div class="emoji">${escHtml(c.emblem || '🏙️')}</div>
      <div><div class="name">${escHtml(c.name)} ${c.active ? '✅ ativa' : ''} · Nv. ${c.level}</div>
      <div class="desc">${escHtml((CITY_SPECIALIZATIONS.find((s) => s.id === c.specialization) || {}).name || c.specialization)} · terreno ${escHtml(c.terrain && c.terrain.feature || 'planicie')} (semente ${escHtml(c.terrain && c.terrain.seed || '-')})<br>
      👥 ${fmt(c.population)}/${fmt(c.housing)} · 😊 ${c.satisfaction}% · 🏗️ ${c.buildings} edifícios · 🪙 ${c.productionPerMin}/min · líquido ${c.financeNetPerMin}/min<br>
      Estoque: 🪵 ${fmt(c.stock.raw || 0)} · 📦 ${fmt(c.stock.goods || 0)} · patrimônio 🪙 ${fmt(c.patrimony)}</div></div></div>
      ${c.active ? '' : `<div class="actions"><button data-switch-city="${escHtml(c.id)}">Viajar para ${escHtml(c.name)}</button></div>`}
    </div>`).join('')}
    <div class="section-title">🌱 Fundar nova cidade</div>
    ${found ? `<p class="stat-rows">Custo: <b>🪙 ${fmt(found.cost)}</b> · exige uma cidade no nível <b>${found.requiredLevel}</b>. A nova cidade nasce com prefeitura e residência gratuitas, estoque próprio e o mesmo tesouro.</p>
    <label class="field-label">Nome</label><input class="online-input" id="empire-new-name" maxlength="24" placeholder="Ex.: Porto Azul">
    <label class="field-label">Especialização</label><select class="online-input" id="empire-new-spec">${optionsHtml(CITY_SPECIALIZATIONS.filter((s) => s.id !== 'capital'), 'comercial')}</select>
    <label class="field-label">Terreno (semente reproduzível)</label><select class="online-input" id="empire-new-terrain">
      ${optionsHtml([['planicie','🌾 Planície'],['rio','🌊 Rio'],['floresta','🌲 Floresta'],['montanha','⛰️ Montanha'],['litoral','🏖️ Litoral'],['jazida','💎 Jazida']].map(([id,name]) => ({id,name})), 'rio')}</select>
    <label class="field-label">Tema visual</label><select class="online-input" id="empire-new-theme">${themeOptionsHtml('classico')}</select>
    <label class="field-label">Emblema</label><input class="online-input" id="empire-new-emblem" maxlength="4" value="🏙️">
    <div class="online-row"><button class="act-btn primary" id="empire-found">Fundar cidade · 🪙 ${fmt(found.cost)}</button></div>`
    : '<p class="stat-rows">Império completo: 4 cidades. 🎉</p>'}
    <div class="section-title">🚚 Comércio interno</div>
    <p class="stat-rows">Preços internos agora: 🪵 matéria-prima <b>🪙 ${internalPrice(state, 'raw', now)}</b> · 📦 produtos <b>🪙 ${internalPrice(state, 'goods', now)}</b> (sobem na escassez, caem no excedente). Custo por unidade: logística 🪙 ${BALANCE.tradeLogisticsCostPerUnit} + taxa de ${Math.round(BALANCE.tradeTaxRate * 100)}% do preço, pagos do tesouro.</p>
    ${routes.length ? routes.map((r) => {
      const from = cities.find((c) => c.id === r.fromCityId); const to = cities.find((c) => c.id === r.toCityId);
      return `<div class="ledger-row"><div class="info"><div class="desc">${TRADE_RESOURCES[r.resource].emoji} ${escHtml(from ? from.name : '?')} → ${escHtml(to ? to.name : '?')} · ${r.perMin}/min</div>
      <div class="when">movido: ${fmt(r.totalMoved || 0)} · custo total 🪙 ${fmt(r.totalCost || 0)}</div></div>
      <button class="act-btn" data-delete-route="${escHtml(r.id)}">Excluir</button></div>`;
    }).join('') : '<p class="empty-note">Nenhuma rota ainda. Funde uma segunda cidade e ligue os estoques.</p>'}
    ${cities.length > 1 ? `<label class="field-label">Origem</label><select class="online-input" id="trade-from">${optionsHtml(cities, state.empire.activeCityId, 'id', 'name')}</select>
    <label class="field-label">Destino</label><select class="online-input" id="trade-to">${optionsHtml(cities, (cities.find((c) => !c.active) || cities[0]).id, 'id', 'name')}</select>
    <label class="field-label">Recurso</label><select class="online-input" id="trade-resource">${optionsHtml(Object.values(TRADE_RESOURCES), 'goods')}</select>
    <label class="field-label">Quantidade por minuto (máx. ${BALANCE.tradeRouteMaxPerMin})</label><input class="online-input" id="trade-permin" type="number" min="1" max="${BALANCE.tradeRouteMaxPerMin}" value="5">
    <div class="online-row"><button class="act-btn primary" id="trade-create">Criar rota</button></div>` : ''}
    <div class="section-title">🏛️ Governo de ${escHtml(state.cityName)}</div>
    <p class="stat-rows">Aprovação: <b>${Math.round(st.approval)}%</b> · governança <b>${Math.round(st.governance ?? st.approval)}%</b> · satisfação ${st.satisfaction}% · impostos 🪙 ${st.finance.taxes.toFixed(1)}/min</p>
    <label class="field-label">Impostos</label><select class="online-input" id="policy-tax">${optionsHtml(POLICIES.taxRate, state.policies.taxRate)}</select>
    <label class="field-label">Incentivo</label><select class="online-input" id="policy-incentive">${optionsHtml(POLICIES.incentive, state.policies.incentive)}</select>
    <label class="field-label">Especialização da cidade</label><select class="online-input" id="city-spec">${optionsHtml(CITY_SPECIALIZATIONS, state.citySpecialization)}</select>
    <label class="field-label">Tema de fachadas</label><select class="online-input" id="city-theme">${themeOptionsHtml(state.cityTheme)}</select>
    <div class="section-title">🎚️ Dificuldade do império</div>
    <label class="field-label">Modo</label><select class="online-input" id="empire-difficulty">${optionsHtml(Object.values(DIFFICULTIES), summary.difficulty)}</select>
    <label class="online-check"><input type="checkbox" id="empire-crisis-reduced" ${summary.crisisReduced ? 'checked' : ''}> Crises reduzidas (chance ×0,4)</label>
    <div class="section-title">🎯 Cenários personalizados</div>
    ${scenarios.length ? scenarios.map((sc) => {
      const p = scenarioProgress(state, sc, now);
      return `<div class="manager-card"><div class="head"><div class="emoji">🎯</div><div>
      <div class="name">${escHtml(sc.name)} ${sc.rewardClaimed ? '✅ concluído' : p.started ? '▶️ em andamento' : ''}</div>
      <div class="desc">Objetivo: ${escHtml(sc.objectiveType)} ≥ ${fmt(sc.target)} · progresso ${fmt(p.current)}/${fmt(sc.target)}<br>
      Começa com 🪙 ${fmt(sc.startCoins)} · 💎 ${fmt(sc.startGems)} · grade ${sc.gridSize}×${sc.gridSize} · ${escHtml(DIFFICULTIES[sc.difficulty].name)} · recompensa 🪙 ${fmt(BALANCE.scenarioRewardCoins)} + 💎 ${BALANCE.scenarioRewardGems}</div></div></div>
      <div class="actions"><button data-start-scenario="${escHtml(sc.id)}">${p.started ? 'Continuar cenário' : 'Jogar cenário'}</button></div></div>`;
    }).join('') : '<p class="empty-note">Nenhum cenário criado. Compartilhar com a comunidade aguarda o servidor no ar.</p>'}
    <label class="field-label">Nome do cenário</label><input class="online-input" id="scenario-name" maxlength="32" placeholder="Ex.: Corrida dos 500">
    <label class="field-label">Moedas iniciais</label><input class="online-input" id="scenario-coins" type="number" value="5000">
    <label class="field-label">Gemas iniciais</label><input class="online-input" id="scenario-gems" type="number" value="0">
    <label class="field-label">Grade</label><select class="online-input" id="scenario-grid">${optionsHtml(BALANCE.territorySizes.map((n) => ({ id: String(n), name: `${n}×${n}` })), '8')}</select>
    <label class="field-label">Objetivo</label><select class="online-input" id="scenario-objective">${optionsHtml([
      {id:'population',name:'👥 População'},{id:'production',name:'📈 Produção/min'},{id:'coins',name:'🪙 Tesouro'},{id:'buildings',name:'🏗️ Edifícios'}], 'population')}</select>
    <label class="field-label">Meta</label><input class="online-input" id="scenario-target" type="number" value="300">
    <label class="field-label">Dificuldade</label><select class="online-input" id="scenario-difficulty">${optionsHtml(Object.values(DIFFICULTIES), 'normal')}</select>
    <div class="online-row"><button class="act-btn primary" id="scenario-create">Criar cenário</button></div>
    <div class="section-title">🚀 Era futurista e programa espacial</div>
    <p class="stat-rows">Catálogo: <b>${Object.keys(BUILDINGS).length} edifícios</b> em 8 categorias. IA +${Math.round((st.tech.aiBoost || 0) * 100)}% produtividade · automação −${Math.round((st.tech.automation || 0) * 100)}% salários/manutenção · satélites +${Math.round((st.tech.satellite || 0) * 100)}% logística.<br>
    Recursos extraterrestres coletados: <b>${state.spaceResources || 0}</b> · missões concluídas: <b>${spaceRuns.filter((m) => m.claimed).length}</b></p>
    ${SPACE_MISSIONS.map((m) => {
      const run = spaceRuns.find((r) => r.missionId === m.id && !r.claimed);
      const ready = run && now >= run.readyAt;
      return `<div class="manager-card"><div class="head"><div class="emoji">🚀</div><div>
      <div class="name">${escHtml(m.name)}</div>
      <div class="desc">${escHtml(m.desc)}<br>Requer ${escHtml(BUILDINGS[m.requires].name)} · custo 🪙 ${fmt(m.costCoins)} · ${m.durationMin} min · recompensa 🪙 ${fmt(m.rewardCoins)} + 💎 ${m.rewardGems}
      ${run ? `<br>${ready ? '✅ Pronta para resgatar!' : `⏳ Termina em ${Math.ceil((run.readyAt - now) / 60000)} min`}` : ''}</div></div></div>
      <div class="actions">${run
        ? `<button data-claim-space="${escHtml(run.uid)}" ${ready ? '' : 'disabled'}>Resgatar recompensa</button>`
        : `<button data-start-space="${escHtml(m.id)}">Lançar missão</button>`}</div></div>`;
    }).join('')}
    <div class="section-title">🎭 Conselheiros</div>
    <p class="stat-rows">${characters}</p>
    ${state.empire.narrative.pending ? '<p class="stat-rows">⚠️ Há uma decisão esperando você — feche este painel para decidir.</p>' : ''}
    <p class="online-note">Tesouro, gemas e fichas são do império inteiro. Estoque, edifícios, gestores, políticas e missões são de cada cidade. Cidades inativas produzem com o mesmo teto offline, sem duplicar.</p>`;
  body.querySelectorAll('[data-switch-city]').forEach((btn) => {
    btn.onclick = () => {
      const r = switchCity(state, btn.dataset.switchCity, Date.now());
      if (r.ok) { sfx.build(); selectedId = null; endPlacing(); save(); centerCamera(); updateHUD(); refreshTitle(); renderEmpire(); toast(`Bem-vindo a ${state.cityName}! 🏙️`); }
      else { sfx.error(); toast(r.error); }
    };
  });
  const foundBtn = $('empire-found');
  if (foundBtn) foundBtn.onclick = () => {
    const r = foundCity(state, {
      name: $('empire-new-name').value, specialization: $('empire-new-spec').value,
      terrainFeature: $('empire-new-terrain').value, theme: $('empire-new-theme').value,
      emblem: $('empire-new-emblem').value || '🏙️',
    }, Date.now());
    if (r.ok) { sfx.build(); selectedId = null; endPlacing(); save(); centerCamera(); updateHUD(); refreshTitle(); renderEmpire(); toast(`${state.cityName} fundada! 🎉`); }
    else { sfx.error(); toast(r.error); }
  };
  body.querySelectorAll('[data-delete-route]').forEach((btn) => {
    btn.onclick = () => { deleteTradeRoute(state, btn.dataset.deleteRoute); save(); renderEmpire(); };
  });
  const tradeBtn = $('trade-create');
  if (tradeBtn) tradeBtn.onclick = () => {
    const r = createTradeRoute(state, {
      fromCityId: $('trade-from').value, toCityId: $('trade-to').value,
      resource: $('trade-resource').value, perMin: Number($('trade-permin').value),
    }, Date.now());
    if (r.ok) { sfx.coin(); toast(`Rota criada! Preço interno atual 🪙 ${r.price}.`); save(); renderEmpire(); }
    else { sfx.error(); toast(r.error); }
  };
  $('policy-tax').onchange = (e) => { setPolicy(state, 'taxRate', e.target.value); save(); updateHUD(); renderEmpire(); };
  $('policy-incentive').onchange = (e) => { setPolicy(state, 'incentive', e.target.value); save(); updateHUD(); renderEmpire(); };
  $('city-spec').onchange = (e) => { setCitySpecialization(state, e.target.value); save(); updateHUD(); renderEmpire(); };
  $('city-theme').onchange = (e) => { setCityTheme(state, e.target.value); save(); renderEmpire(); };
  $('empire-difficulty').onchange = (e) => { setDifficulty(state, e.target.value); save(); updateHUD(); renderEmpire(); };
  $('empire-crisis-reduced').onchange = (e) => { setDifficulty(state, state.empire.difficulty, e.target.checked); save(); renderEmpire(); };
  $('scenario-create').onclick = () => {
    const r = createScenario(state, {
      name: $('scenario-name').value, startCoins: Number($('scenario-coins').value),
      startGems: Number($('scenario-gems').value), gridSize: Number($('scenario-grid').value),
      objectiveType: $('scenario-objective').value, target: Number($('scenario-target').value),
      difficulty: $('scenario-difficulty').value,
    }, Date.now());
    if (r.ok) { sfx.coin(); toast('Cenário criado! 🎯'); save(); renderEmpire(); }
    else { sfx.error(); toast(r.error); }
  };
  body.querySelectorAll('[data-start-scenario]').forEach((btn) => {
    btn.onclick = () => {
      const r = startScenario(state, btn.dataset.startScenario, Date.now());
      if (r.ok) { sfx.build(); selectedId = null; endPlacing(); save(); centerCamera(); updateHUD(); refreshTitle(); renderEmpire(); toast(`Cenário em andamento em ${state.cityName}! 🎯`); }
      else { sfx.error(); toast(r.error); }
    };
  });
  body.querySelectorAll('[data-start-space]').forEach((btn) => {
    btn.onclick = () => {
      const r = startSpaceMission(state, btn.dataset.startSpace, Date.now());
      if (r.ok) { sfx.build(); toast('Missão lançada! 🚀'); save(); updateHUD(); renderEmpire(); }
      else { sfx.error(); toast(r.error); }
    };
  });
  body.querySelectorAll('[data-claim-space]').forEach((btn) => {
    btn.onclick = () => {
      const r = claimSpaceMission(state, btn.dataset.claimSpace, Date.now());
      if (r.ok) { sfx.coin(); toast(`+🪙 ${fmt(r.rewardCoins)} +💎 ${r.rewardGems} da missão espacial!`); save(); updateHUD(); renderEmpire(); }
      else { sfx.error(); toast(r.error); }
    };
  });
}
let narrativeShownFor = null;
function checkNarrative() {
  const pending = state.empire && state.empire.narrative && state.empire.narrative.pending;
  if (!pending) { narrativeShownFor = null; return; }
  const key = pending.id + pending.startedAt;
  if (narrativeShownFor === key) return;
  const event = NARRATIVE_EVENTS.find((e) => e.id === pending.id);
  if (!event) return;
  const character = CHARACTERS.find((c) => c.id === event.character) || CHARACTERS[0];
  narrativeShownFor = key;
  $('crisis-emoji').textContent = character.emoji;
  $('crisis-title').textContent = event.title;
  $('crisis-desc').textContent = `${character.name}: ${event.desc}`;
  const box = $('crisis-options');
  box.innerHTML = '';
  for (const option of event.options) {
    const btn = document.createElement('button');
    btn.textContent = option.label + (option.coins ? ` (${option.coins > 0 ? '+' : '−'}🪙 ${fmt(Math.abs(option.coins))})` : '');
    btn.onclick = () => {
      const r = resolveNarrative(state, option.id, Date.now());
      if (r.ok) { closeModal('modal-crisis'); sfx.build(); toast('Decisão registrada, prefeito! 🎭'); save(); updateHUD(); }
      else { sfx.error(); toast(r.error); }
    };
    box.appendChild(btn);
  }
  openModal('modal-crisis');
}


// ---------- Fase 8: Assistente do Prefeito / Inteligência offline ----------
let intelTab = 'assistente';
let intelPlanType = 'mercado';
let intelHighlight = null;
const INTEL_TABS = [
  ['assistente', '🧠 Assistente'], ['economia', '🏷️ Economia'],
  ['populacao', '👥 População'], ['governo', '🏛️ Governo'],
  ['planejamento', '🗺️ Planejamento'], ['logistica', '🚚 Logística'],
  ['automacao', '🤖 Automação'], ['mundo', '🌐 Mundo'],
];
function openIntel(tab) {
  if (tab) intelTab = tab;
  renderIntel();
  openSheet('sheet-intel');
}
function intelCard(title, body, actions) {
  return `<div class="manager-card"><div class="head"><div><div class="name">${title}</div>
    <div class="desc">${body}</div></div></div>${actions ? `<div class="actions">${actions}</div>` : ''}</div>`;
}
function renderIntel() {
  const now = Date.now();
  accrue(state, now);
  const a = analyzeCity(state, now);
  const st = a.stats; const eco = a.economy;
  $('intel-tabs').innerHTML = INTEL_TABS.map(([id, label]) =>
    `<button class="tab ${intelTab === id ? 'active' : ''}" data-intel-tab="${id}">${label}</button>`).join('');
  document.querySelectorAll('[data-intel-tab]').forEach((btn) => {
    btn.onclick = () => { sfx.pop(); intelTab = btn.dataset.intelTab; renderIntel(); };
  });
  const body = $('intel-body');
  if (intelTab === 'assistente') {
    const f = a.forecasts;
    const recs = a.recommendations.length ? a.recommendations.map((r) => intelCard(
      `${'⭐'.repeat(Math.min(5, r.priority))} ${escHtml(r.title)}`,
      `<b>Motivo:</b> ${escHtml(r.reason)}<br><b>Consequência esperada:</b> ${escHtml(r.consequence)}`
      + (r.costEstimate ? `<br><b>Custo estimado:</b> 🪙 ${fmt(r.costEstimate)} (você tem 🪙 ${fmt(state.coins)})` : ''),
      `${r.action ? `<button data-rec-accept="${r.id}">✅ Fazer isso</button>` : ''}
       <button data-rec-dismiss="${r.id}">🙈 Dispensar por 24h</button>`)).join('')
      : '<p class="empty-note">🎉 Nenhuma recomendação urgente. A cidade está equilibrada no perfil atual.</p>';
    body.innerHTML = `
      <p class="stat-rows">👩‍💼 <b>Marta analisa, você decide.</b> Nada aqui é executado sem seu toque; dispensadas somem por 24h${a.dismissedCount ? ` (${a.dismissedCount} dispensada(s) agora)` : ''}.</p>
      <label class="field-label" for="intel-profile">Perfil de prioridade</label>
      <select id="intel-profile" class="intel-select">${Object.values(INTEL_PROFILES).map((p) =>
        `<option value="${p.id}" ${state.intel.profile === p.id ? 'selected' : ''}>${p.name} — ${p.desc}</option>`).join('')}</select>
      <div class="section-title">🔮 Previsões no ritmo atual</div>
      <p class="stat-rows">
        💰 Fluxo total: <b>${f.cashFlowPerMin >= 0 ? '+' : '−'}🪙 ${Math.abs(f.cashFlowPerMin)}/min</b>
        (orçamento ${f.budgetNetPerMin >= 0 ? '+' : '−'}${Math.abs(f.budgetNetPerMin)} + produção coletável ${f.collectablePerMin})<br>
        🪙 Caixa em 1h: <b>${fmt(f.cash1h)}</b> · 6h: <b>${fmt(f.cash6h)}</b> · 24h: <b>${fmt(f.cash24h)}</b>
        ${f.cashZeroInHours ? `<br>⚠️ Nesse ritmo o caixa zera em <b>${f.cashZeroInHours}h</b>.` : ''}<br>
        ⚡ Energia em <b>${f.energyUsePct}%</b> da capacidade ·
        👥 alvo populacional <b>${fmt(f.populationTarget)}</b>${f.housingEtaHours ? ` · moradia lota em ~<b>${f.housingEtaHours}h</b>` : ''}
        ${f.satisfactionTrend !== null ? `<br>😊 Satisfação ${f.satisfactionTrend >= 0 ? 'subiu' : 'caiu'} ${Math.abs(f.satisfactionTrend)} pts no período registrado.` : ''}
      </p>
      <div class="section-title">📌 Recomendações priorizadas (${a.profile.name})</div>
      ${recs}`;
    $('intel-profile').onchange = (e) => {
      setIntelProfile(state, e.target.value, Date.now());
      save(); renderIntel();
    };
    body.querySelectorAll('[data-rec-dismiss]').forEach((btn) => {
      btn.onclick = () => { dismissRecommendation(state, btn.dataset.recDismiss, Date.now()); save(); renderIntel(); };
    });
    body.querySelectorAll('[data-rec-accept]').forEach((btn) => {
      btn.onclick = () => {
        const r = a.recommendations.find((x) => x.id === btn.dataset.recAccept);
        if (!r || !r.action) return;
        acceptRecommendation(state, r.id, Date.now());
        save();
        if (r.action.kind === 'build') {
          const spots = scorePlacement(state, r.action.type, Date.now(), 1);
          if (spots.length) startPlacingAt(r.action.type, spots[0].x, spots[0].y);
          else startPlacing(r.action.type);
        } else if (r.action.kind === 'repay') {
          const res = repayLoan(state, Math.min(a.loan.principal, Math.floor(state.coins * 0.5)), Date.now());
          toast(res.ok ? `Dívida amortizada: 🪙 ${fmt(res.amount)}.` : res.error);
          save(); updateHUD(); renderIntel();
        } else if (r.action.kind === 'panel') {
          intelTab = r.action.tab; renderIntel();
        }
      };
    });
    return;
  }
  if (intelTab === 'economia') {
    const loan = a.loan;
    body.innerHTML = `
      <p class="stat-rows">
        🏷️ Índice de preços: <b>${eco.priceIndex}</b> (${eco.inflation >= 0 ? '+' : ''}${eco.inflation} vs. neutro 100) ·
        consumo <b>${Math.round(eco.consumption * 100)}%</b> · demanda externa <b>${Math.round(state.intel.world.demandIndex * 100)}%</b><br>
        💼 Desemprego <b>${Math.round(st.unemploymentRate * 100)}%</b> · salário real <b>🪙 ${eco.realWage}/dia</b> ·
        atratividade <b>${eco.attractiveness ?? '—'}</b> (simuladas ${eco.competitorAttractiveness ?? '—'})
      </p>
      <div class="section-title">🔗 Cadeias de causa (por que isso acontece)</div>
      ${a.causes.map((c) => intelCard(c.title, escHtml(c.text))).join('')}
      <div class="section-title">🏦 Dívida pública / empréstimo municipal</div>
      <p class="stat-rows">
        Dívida atual: <b>🪙 ${fmt(loan.principal)}</b> · limite de crédito <b>🪙 ${fmt(loan.limit)}</b> ·
        disponível <b>🪙 ${fmt(loan.available)}</b><br>
        Juros: <b>${loan.currentRatePerDay || loan.ratePerDay}%/dia</b> capitalizados com teto de 150% do limite
        (🪙 ${fmt(loan.interestPerDay)}/dia agora) · nota de crédito <b>${loan.creditScore}/100</b><br>
        <span class="online-note">Empréstimo é moeda do jogo, sem dinheiro real e sem gemas. Só entra se você tocar.</span>
      </p>
      <div class="row-flex">
        <input id="loan-amount" type="number" min="100" step="100" value="3000" aria-label="Valor do empréstimo">
        <button class="act-btn primary" id="loan-take">Pegar empréstimo</button>
        <button class="act-btn" id="loan-repay" ${loan.principal ? '' : 'disabled'}>Amortizar</button>
      </div>`;
    $('loan-take').onclick = () => {
      const r = takeLoan(state, Number($('loan-amount').value), Date.now());
      toast(r.ok ? `Empréstimo de 🪙 ${fmt(r.amount)} a ${r.ratePerDay}%/dia.` : r.error);
      if (r.ok) sfx.coin(); else sfx.error();
      save(); updateHUD(); renderIntel();
    };
    $('loan-repay').onclick = () => {
      const r = repayLoan(state, Number($('loan-amount').value), Date.now());
      toast(r.ok ? `Amortizado 🪙 ${fmt(r.amount)}; restam 🪙 ${fmt(r.principal)}.` : r.error);
      if (r.ok) sfx.coin(); else sfx.error();
      save(); updateHUD(); renderIntel();
    };
    return;
  }
  if (intelTab === 'populacao') {
    const needName = (k) => (NEED_LABELS[k] || k);
    body.innerHTML = `
      <p class="stat-rows">👥 <b>${fmt(st.population)}</b> moradores · satisfação dos grupos <b>${eco.groupSatisfaction ?? st.satisfaction}%</b> ·
      atratividade <b>${eco.attractiveness ?? '—'}</b> vs. cidades simuladas <b>${eco.competitorAttractiveness ?? '—'}</b>
      (migração externa move o alvo em ${Math.round(((eco.populationTargetFactor || 1) - 1) * 100)}%).</p>
      <div class="section-title">🧑‍🤝‍🧑 Grupos (classe × faixa etária)</div>
      ${a.groups.filter((g) => g.count > 0 || g.share > 0.01).map((g) =>
        needBar(`${g.name} · ${fmt(g.count)} · renda 🪙${fmt(g.incomePerDay)}/dia · falta ${needName(g.topNeed)}`, g.satisfaction)).join('')}
      <div class="section-title">🧳 Migração entre suas cidades</div>
      <p class="stat-rows">${(state.intelCity.migrationLog || []).slice(-4).reverse()
        .map((m) => escHtml(m.text)).join('<br>') || 'Nenhuma migração registrada ainda. Com 2+ cidades, moradores se movem (com limite, sem esvaziar) para a mais atrativa em segurança, poluição, empregos e serviços.'}</p>`;
    return;
  }
  if (intelTab === 'governo') {
    const sim = simulatePolicies(state, now);
    const best = [...sim.rows].sort((x, y) => (y.net + y.satisfaction / 4) - (x.net + x.satisfaction / 4))[0];
    const trans = intelTransparency(state, now);
    body.innerHTML = `
      <p class="stat-rows">Atual: impostos <b>🪙 ${sim.current.taxes}/min</b> · líquido <b>${sim.current.net}/min</b> ·
      satisfação <b>${sim.current.satisfaction}%</b> · aprovação <b>${sim.current.approval}%</b> ·
      alvo populacional <b>${fmt(sim.current.populationTarget)}</b>.<br>
      <span class="online-note">Simulação antes de aplicar: nada muda até você tocar em Aplicar.</span></p>
      <div class="section-title">⚖️ Comparar políticas (estimativa)</div>
      ${sim.rows.map((r) => intelCard(
        `${r.current ? '✅ ' : ''}${escHtml(r.label)}${best && r.taxRate === best.taxRate && r.incentive === best.incentive ? ' · ⭐ melhor equilíbrio' : ''}`,
        `Impostos 🪙 ${r.taxes}/min · líquido ${r.net}/min (${r.deltaNet >= 0 ? '+' : ''}${r.deltaNet}) · `
        + `satisfação ${r.satisfaction}% (${r.deltaSatisfaction >= 0 ? '+' : ''}${r.deltaSatisfaction}) · `
        + `aprovação ${r.approval}% · alvo pop. ${fmt(r.populationTarget)}`,
        r.current ? '' : `<button data-policy-apply="${r.taxRate}|${r.incentive}">Aplicar esta política</button>`)).join('')}
      <div class="section-title">🕵️ Detector de desperdícios</div>
      ${a.waste.length ? a.waste.map((w) => intelCard(`⚠️ ${escHtml(w.text)}`, escHtml(w.suggestion))).join('')
        : '<p class="empty-note">Nenhum desperdício relevante detectado. 👏</p>'}
      <div class="section-title">📈 Antes/depois e efeitos no tempo</div>
      <p class="stat-rows">${trans.policyLog.slice(0, 5).map((p) =>
        `${new Date(p.t).toLocaleDateString(getLanguage())} · ${p.kind}: ${p.from} → ${p.to}`
        + (p.before ? `<br>&nbsp;&nbsp;antes: impostos ${p.before.taxes}/min, satisfação ${p.before.satisfaction}%` : '')
        + `<br>&nbsp;&nbsp;depois: impostos ${p.after.taxes}/min, satisfação ${p.after.satisfaction}%, aprovação ${p.after.approval}%`).join('<br>')
        || 'Nenhuma mudança de política registrada ainda.'}</p>
      <p class="stat-rows">${trans.snapshots.slice(-6).map((s) =>
        `${new Date(s.t).toLocaleDateString(getLanguage())}: pop. ${fmt(s.population)} · satisfação ${s.satisfaction}% · líquido ${s.net}/min · preços ${s.priceIndex} · dívida 🪙 ${fmt(s.debt)}`).join('<br>')
        || 'Indicadores históricos aparecem após algumas horas de jogo.'}</p>`;
    body.querySelectorAll('[data-policy-apply]').forEach((btn) => {
      btn.onclick = () => {
        const [tax, inc] = btn.dataset.policyApply.split('|');
        if (state.policies.taxRate !== tax) setPolicy(state, 'taxRate', tax);
        if (state.policies.incentive !== inc) setPolicy(state, 'incentive', inc);
        sfx.build(); toast('Política aplicada e registrada (antes/depois no histórico).');
        save(); updateHUD(); renderIntel();
      };
    });
    return;
  }
  if (intelTab === 'planejamento') {
    const unlocked = BUILD_ORDER.filter((type) => isUnlocked(state, type, now) && type !== 'prefeitura');
    if (!unlocked.includes(intelPlanType)) intelPlanType = unlocked[0] || 'residencia';
    const spots = scorePlacement(state, intelPlanType, now, 5);
    const def = BUILDINGS[intelPlanType];
    body.innerHTML = `
      <p class="stat-rows">Escolha o edifício e veja os melhores terrenos (afinidade, cobertura, poluição, proximidade).
      <b>Você constrói manualmente</b> — o destaque só mostra onde.</p>
      <select id="plan-type" class="intel-select">${unlocked.map((type) =>
        `<option value="${type}" ${type === intelPlanType ? 'selected' : ''}>${BUILDINGS[type].emoji} ${BUILDINGS[type].name} · 🪙 ${fmt(placementCost(state, type))}</option>`).join('')}</select>
      <div class="section-title">📍 Melhores terrenos para ${def.emoji} ${def.name}</div>
      ${spots.length ? spots.map((s, i) => intelCard(
        `${i === 0 ? '🥇' : '📍'} Terreno (${s.x}, ${s.y}) · ${escHtml(s.regionName)} · nota ${s.score}/100`,
        escHtml(s.reasons.join(' · ') || 'terreno equilibrado'),
        `<button data-plan-spot="${s.x}|${s.y}">Ver no mapa e posicionar</button>`)).join('')
        : '<p class="empty-note">Nenhum terreno livre em região desbloqueada para este edifício.</p>'}
      <div class="section-title">🗺️ Cobertura e zonas</div>
      ${a.coverage.perRegion.map((r) => `<p class="stat-rows">${r.emoji} <b>${r.name}</b> ${r.unlocked ? '' : '🔒'} ·
        pop. ${fmt(r.population)} · ${r.buildings} edifícios${r.worstService && r.population ? ` · serviço mais fraco: ${r.worstService.k} ${r.worstService.pct}%` : ''}</p>`).join('')}
      ${a.coverage.inadequate.length ? `<p class="stat-rows">⚠️ Zonas inadequadas:<br>${a.coverage.inadequate.map(escHtml).join('<br>')}</p>` : ''}
      <p class="stat-rows">🧭 ${escHtml(a.coverage.expansionSuggestion)}</p>`;
    $('plan-type').onchange = (e) => { intelPlanType = e.target.value; renderIntel(); };
    body.querySelectorAll('[data-plan-spot]').forEach((btn) => {
      btn.onclick = () => {
        const [x, y] = btn.dataset.planSpot.split('|').map(Number);
        startPlacingAt(intelPlanType, x, y);
      };
    });
    return;
  }
  if (intelTab === 'logistica') {
    const d = a.logistics;
    body.innerHTML = `
      <p class="stat-rows">🚚 Frota <b>${fmt(st.logisticsCap)} unid./min</b> · fator logístico <b>${Math.round(d.logisticsFactor * 100)}%</b> ·
      depósito <b>${d.storagePct}%</b> · matéria-prima <b>${fmt(st.stock.raw)}</b> · produtos <b>${fmt(st.stock.goods)}</b></p>
      <div class="section-title">🔍 Gargalos diagnosticados</div>
      ${d.bottlenecks.length ? d.bottlenecks.map((b) => intelCard(
        `${'⚠️'.repeat(Math.min(3, Math.ceil(b.severity / 2)))} ${escHtml(b.text)}`,
        `<b>Otimização:</b> ${escHtml(b.suggestion)}`,
        b.building && isUnlocked(state, b.building, now)
          ? `<button data-log-build="${b.building}">Posicionar ${BUILDINGS[b.building].emoji} ${BUILDINGS[b.building].name}</button>` : '')).join('')
        : '<p class="empty-note">🎉 Nenhum gargalo: a cadeia flui dentro da capacidade.</p>'}
      <div class="section-title">⚖️ Manual × automação</div>
      <p class="stat-rows">${escHtml(d.manualCost)}<br>${escHtml(d.autoCost)}</p>`;
    body.querySelectorAll('[data-log-build]').forEach((btn) => {
      btn.onclick = () => {
        const spots = scorePlacement(state, btn.dataset.logBuild, Date.now(), 1);
        if (spots.length) startPlacingAt(btn.dataset.logBuild, spots[0].x, spots[0].y);
        else startPlacing(btn.dataset.logBuild);
      };
    });
    return;
  }
  if (intelTab === 'automacao') {
    const auto = state.intel.automation;
    const trans = intelTransparency(state, now);
    body.innerHTML = `
      <p class="stat-rows">Automação só roda com sua permissão, com teto e reserva.
      <b>Nunca gasta gemas.</b> Gasto de hoje: <b>🪙 ${fmt(auto.window.spent)}</b> de 🪙 ${fmt(auto.dailyCap)}.</p>
      <label class="online-check"><input type="checkbox" id="auto-enabled" ${auto.enabled ? 'checked' : ''}>
        <b>Automação geral ${auto.enabled ? 'LIGADA' : 'desligada'}</b></label>
      <div class="row-flex">
        <label>Reserva mínima 🪙<input id="auto-reserve" type="number" min="0" step="100" value="${auto.reserve}"></label>
        <label>Teto diário 🪙<input id="auto-cap" type="number" min="0" step="100" value="${auto.dailyCap}"></label>
        <button class="act-btn primary" id="auto-save-limits">Salvar limites</button>
      </div>
      <div class="section-title">Regras (liga/desliga por regra)</div>
      ${Object.values(AUTOMATION_RULES).map((r) => `
        <label class="online-check"><input type="checkbox" data-auto-rule="${r.id}" ${auto.rules[r.id] ? 'checked' : ''}>
          <b>${r.name}</b><br><span class="online-note">${r.desc}</span></label>`).join('')}
      <div class="panel-actions">
        <button class="act-btn" id="auto-run-now">▶️ Executar agora (teste)</button>
        <button class="act-btn" id="auto-undo" ${auto.undoStack.length ? '' : 'disabled'}>↩️ Desfazer última ação</button>
      </div>
      <div class="section-title">🧾 Histórico e transparência</div>
      <p class="stat-rows">${trans.permissions.map(escHtml).join('<br>')}</p>
      <p class="stat-rows">${trans.history.slice(0, 15).map((h) =>
        `${new Date(h.t).toLocaleString(getLanguage())} · ${escHtml(h.text)}`).join('<br>')
        || 'Nenhuma decisão automatizada ou recomendação registrada ainda.'}</p>`;
    $('auto-enabled').onchange = (e) => { updateAutomation(state, { enabled: e.target.checked }, Date.now()); save(); renderIntel(); };
    $('auto-save-limits').onclick = () => {
      updateAutomation(state, { reserve: Number($('auto-reserve').value), dailyCap: Number($('auto-cap').value) }, Date.now());
      toast('Limites de automação salvos.'); save(); renderIntel();
    };
    body.querySelectorAll('[data-auto-rule]').forEach((chk) => {
      chk.onchange = () => {
        updateAutomation(state, { rules: { [chk.dataset.autoRule]: chk.checked } }, Date.now());
        save(); renderIntel();
      };
    });
    $('auto-run-now').onclick = () => {
      const r = runAutomation(state, Date.now(), { force: true });
      toast(r.actions.length ? `Automação: ${r.actions.length} ação(ões) executada(s).` : 'Automação: nada a fazer agora.');
      save(); updateHUD(); renderIntel();
    };
    $('auto-undo').onclick = () => {
      const r = undoAutomation(state, Date.now());
      toast(r.ok ? `Desfeito: ${r.undone}` : r.error);
      save(); updateHUD(); renderIntel();
    };
    return;
  }
  // mundo: concorrentes simuladas, personagens, eventos
  const ranking = competitorRanking(state, now);
  body.innerHTML = `
    <p class="stat-rows">🌐 Demanda externa <b>${Math.round(state.intel.world.demandIndex * 100)}%</b>.
    As cidades abaixo marcadas <b>(simulada)</b> são cidades simuladas offline sob as mesmas regras-base —
    <b>não são jogadores reais</b> (ranking online de verdade fica no painel Online).</p>
    <div class="section-title">🏆 Ranking local (suas cidades × cidades simuladas)</div>
    ${ranking.map((c, i) => intelCard(
      `${i + 1}. ${c.emoji} ${escHtml(c.name)}${c.simulated ? ' <small>(simulada)</small>' : ' <small>(sua)</small>'}`,
      `Pop. ${fmt(c.population)} · ${c.buildings} edifícios · satisfação ${c.satisfaction}% · patrimônio 🪙 ${fmt(c.patrimony)}`
      + (c.simulated ? `<br>Relação ${c.relation}${c.agreement ? ' · 🤝 acordo ativo' : ''} · ${escHtml(c.desc || '')}` : '')
      + (c.offer ? `<br><b>Oferta:</b> ${c.offer.kind === 'buy' ? 'comprar de você' : 'vender para você'} ${c.offer.qty} produtos por 🪙 ${fmt(c.offer.total)}.` : ''),
      c.simulated ? `${c.offer ? `<button data-offer-accept="${c.id}">✅ Aceitar oferta</button><button data-offer-decline="${c.id}">Recusar</button>` : ''}
        ${c.agreement ? '' : `<button data-agreement="${c.id}">🤝 Propor acordo${c.relation >= 2 ? ' (grátis)' : ' · 🪙 1.000'}</button>`}` : '')).join('')}
    <div class="section-title">🎭 Personagens da cidade</div>
    ${a.characters.map((ch) => intelCard(
      `${ch.emoji} ${escHtml(ch.name)} · relação ${ch.relation} · ${escHtml(ch.mood)}`,
      `<i>${escHtml(ch.personality)}</i><br><b>Objetivo:</b> ${escHtml(ch.goal)}<br>“${escHtml(ch.reaction)}”`
      + (ch.history.length ? `<br><span class="online-note">Histórico: ${ch.history.map((h) => escHtml(h.key)).join(' · ')}</span>` : ''))).join('')}
    <div class="section-title">📰 Eventos contextuais recentes</div>
    <p class="stat-rows">${intelTransparency(state, now).eventsHistory.slice(0, 8)
      .map((e) => `${new Date(e.t).toLocaleDateString(getLanguage())} · ${escHtml(e.id)} → ${escHtml(e.optionId)}`).join('<br>')
      || 'Nenhum evento contextual ainda: eles nascem do estado real da cidade (desemprego, poluição, caixa, turismo…).'}</p>`;
  body.querySelectorAll('[data-offer-accept]').forEach((btn) => {
    btn.onclick = () => {
      const r = acceptCompetitorOffer(state, btn.dataset.offerAccept, Date.now());
      toast(r.ok ? 'Oferta aceita! 🤝' : r.error);
      if (r.ok) sfx.coin(); else sfx.error();
      save(); updateHUD(); renderIntel();
    };
  });
  body.querySelectorAll('[data-offer-decline]').forEach((btn) => {
    btn.onclick = () => { declineCompetitorOffer(state, btn.dataset.offerDecline, Date.now()); save(); renderIntel(); };
  });
  body.querySelectorAll('[data-agreement]').forEach((btn) => {
    btn.onclick = () => {
      const r = proposeAgreement(state, btn.dataset.agreement, Date.now());
      toast(r.ok ? 'Acordo assinado! Demanda externa +2%.' : r.error);
      if (r.ok) sfx.build(); else sfx.error();
      save(); updateHUD(); renderIntel();
    };
  });
}
function startPlacingAt(type, x, y) {
  closeSheets();
  placing = { type, x, y, valid: false, moveId: null, rotation: 0 };
  intelHighlight = [{ x, y, size: BUILDINGS[type].size }];
  refreshGhost();
  const c = isoToWorld(x + BUILDINGS[type].size / 2, y + BUILDINGS[type].size / 2);
  camera.x = (canvas._w || 390) / 2 - c.x * camera.zoom;
  camera.y = (canvas._h || 700) * 0.46 - c.y * camera.zoom;
  clampCamera();
  $('place-text').textContent = `📍 Terreno sugerido pela análise: ${BUILDINGS[type].emoji} ${BUILDINGS[type].name} — toque para ajustar, você confirma.`;
  $('place-confirm').textContent = placementCost(state, type) === 0
    ? '✅ Construir grátis' : `✅ Construir · 🪙 ${fmt(placementCost(state, type))}`;
  $('placebar').className = 'show';
}
let intelEventShownFor = null;
function checkIntelEvent() {
  const pending = state.intel && state.intel.events && state.intel.events.pending;
  if (!pending) { intelEventShownFor = null; return; }
  if ($('modal-crisis').classList.contains('open')) return;
  const key = pending.id + pending.startedAt;
  if (intelEventShownFor === key) return;
  const event = INTEL_EVENTS.find((e) => e.id === pending.id);
  if (!event) return;
  const character = CHARACTERS.find((c) => c.id === event.character) || CHARACTERS[0];
  intelEventShownFor = key;
  $('crisis-emoji').textContent = event.emoji;
  $('crisis-title').textContent = event.title;
  $('crisis-desc').textContent = `${character.name}: ${event.desc}`;
  const box = $('crisis-options');
  box.innerHTML = '';
  for (const option of event.options) {
    const btn = document.createElement('button');
    btn.textContent = option.label
      + (option.coins ? ` (${option.coins > 0 ? '+' : '−'}🪙 ${fmt(Math.abs(option.coins))})` : '');
    btn.onclick = () => {
      const r = resolveIntelEvent(state, option.id, Date.now());
      if (r.ok) { closeModal('modal-crisis'); sfx.build(); toast('Decisão registrada, prefeito! 🧠'); save(); updateHUD(); }
      else { sfx.error(); toast(r.error); }
    };
    box.appendChild(btn);
  }
  openModal('modal-crisis');
}

// ---------- Loop principal ----------
let lastHud = 0;
let lastSave = 0;
let lastFrame = 0;
function loop(timeMs) {
  const cfg = settings();
  const minFrameMs = cfg.batterySaver ? 66 : cfg.quality === 'baixa' ? 33 : 0;
  if (minFrameMs && timeMs - lastFrame < minFrameMs) { requestAnimationFrame(loop); return; }
  lastFrame = timeMs;
  const now = Date.now();
  accrue(state, now);
  drawScene(ctx, { width: canvas._w || 390, height: canvas._h || 700 }, state, camera, {
    now, timeMs, selectedId, quality: cfg.quality, animations: cfg.animations && !cfg.batterySaver,
    ghost: placing ? { type: placing.type, x: placing.x, y: placing.y, valid: placing.valid, rotation: placing.rotation || 0 } : null,
    highlight: placing ? intelHighlight : null,
  });
  if (now - lastHud > 500) { lastHud = now; if ($('title').classList.contains('hidden')) { updateHUD(); checkCrisis(); checkNarrative(); checkIntelEvent(); } }
  if (now - lastSave > 5000) { lastSave = now; if (!isDemo()) save(); }
  requestAnimationFrame(loop);
}

document.addEventListener('pointerdown', () => { if (settings().music) { try { audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)(); audioCtx.resume(); } catch (e) {} startMusic(); } }, { once: true });
load();
applySettings();
resize();
window.addEventListener('resize', resize);
centerCamera();
refreshTitle();
if (isDemo()) $('title').classList.add('hidden');
updateHUD();
document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
window.addEventListener('beforeunload', save);
requestAnimationFrame(loop);
