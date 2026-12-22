import './ui.css';
import { BotecoWorld } from './three/world.js';
import { CAST, EMOTES, EMOTE_PACKS } from './three/cast.js';
import * as L from './logic/index.js';
import { sfx, setAudioPrefs, unlockAudio, vibrate } from './audio.js';

const $ = (sel, root = document) => root.querySelector(sel);
const hud = $('#hud');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function safe(fn) { try { return fn(); } catch (e) { console.warn('[capotou]', e); } }

/* ---------------- Save (v3, migra Etapa 1) ---------------- */
const SAVE_KEY = L.SAVE_KEY_V3 || 'capotou_save_v3';
function loadSave() {
  let raw3 = null, raw1 = null;
  try { raw3 = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); } catch (e) {}
  try { raw1 = JSON.parse(localStorage.getItem('capotou_save_v1') || 'null'); } catch (e) {}
  let s;
  try { s = raw3 ? L.sanitizeSave(raw3) : L.migrateSave(null, raw1); }
  catch (e) { s = L.defaultSave(); }
  return s;
}
let save = loadSave();
function persist() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) {} }
persist();

/* ---------------- Mundo 3D ---------------- */
const world = new BotecoWorld($('#gl'), { onFps: () => {} });
safe(() => world.setQuality(save.settings.quality || 'auto'));
applyCosmetics();
safe(() => world.setCameraMode('lobby'));
setAudioPrefs({ sound: save.settings.sound, music: save.settings.music, volFx: save.settings.volFx, volAmb: save.settings.volAmb });
document.addEventListener('pointerdown', () => unlockAudio(), { once: true });

/* Arrastar pra olhar ao redor (sem brigar com toque em carta/botão) */
let lookDrag = null;
const gl = $('#gl');
gl.addEventListener('pointerdown', e => { lookDrag = { x: e.clientX, y: e.clientY, moved: 0 }; });
gl.addEventListener('pointermove', e => {
  if (!lookDrag) return;
  const dx = e.clientX - lookDrag.x, dy = e.clientY - lookDrag.y;
  lookDrag.moved += Math.abs(dx) + Math.abs(dy);
  if (lookDrag.moved > 14 && screen.lookEnabled) {
    const sens = (save.settings.cameraSens || 1);
    safe(() => world.look(dx * sens, dy * sens));
  }
  lookDrag.x = e.clientX; lookDrag.y = e.clientY;
});
gl.addEventListener('pointerup', () => { lookDrag = null; });
gl.addEventListener('pointercancel', () => { lookDrag = null; });

/* ---------------- Infra de telas ---------------- */
let screen = { name: 'menu', lookEnabled: false, token: 0 };
let timers = [];
function later(fn, ms) { const id = setTimeout(fn, ms); timers.push(id); return id; }
function clearTimers() { timers.forEach(clearTimeout); timers = []; }
function setScreen(name, lookEnabled = false) {
  clearTimers();
  screen = { name, lookEnabled, token: screen.token + 1 };
  closeModal();
  return screen.token;
}
const alive = token => token === screen.token;
let toastTimer = null;
function toast(msg, ms = 2600) {
  const t = $('#toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, ms);
}
function modal(html) {
  $('#modal-root').innerHTML = `<div class="modal-back"><div class="modal">${html}</div></div>`;
}
function closeModal() { $('#modal-root').innerHTML = ''; }
function buzz(p = 30) { vibrate(p, save.settings.vibrate); }

function topbar(extra = '') {
  return `<div class="topbar">
    <button class="icon-btn" id="btn-home" aria-label="Menu">⌂</button>
    <div style="display:flex;gap:8px;align-items:center">${extra}
      <span class="pill" id="pill-tampinhas">🍾 ${save.tampinhas}</span>
    </div></div>`;
}
function bindHome() { const b = $('#btn-home'); if (b) b.onclick = () => { sfx.click(); showMenu(); }; }
function refreshTampinhas() { const p = $('#pill-tampinhas'); if (p) p.textContent = `🍾 ${save.tampinhas}`; }

function reward(id, amount, label) {
  const r = L.claimReward(save, id, amount);
  if (r && r.save) save = r.save;
  const granted = r && r.granted ? r.amount : 0;
  if (granted > 0) { persist(); refreshTampinhas(); toast(`+${granted} tampinhas ${label || ''} 🍾`); sfx.chip(); }
  checkAch();
  return granted;
}
function checkAch() {
  const news = safe(() => L.checkAchievements(save)) || [];
  persist();
  news.forEach((id, i) => {
    const a = (L.ACHIEVEMENTS || []).find(x => x.id === id);
    setTimeout(() => toast(`🏆 Conquista: ${a ? a.name : id} (+${a ? a.reward : 0} 🍾)`, 3400), i * 3600);
  });
}
function recordStat(mode, won) {
  if (!save.stats[mode]) save.stats[mode] = { matches: 0, wins: 0 };
  save.stats[mode].matches++;
  if (won) save.stats[mode].wins++;
  persist(); checkAch();
}
const matchUid = () => 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

/* Falas dos frequentadores (próprias) */
const LINES = {
  apostaAlta: ['Confiante, hein? Quero ver!', 'Apostou alto... corajoso!', 'Isso aí, sem medo!'],
  apostaZero: ['Zero? Tá se escondendo?', 'Fugiu da vaza, covarde 😄', 'Zero é pra quem tem medo!'],
  ganhouVaza: ['Essa é minha!', 'Anota aí!', 'Sabia!'],
  perdeuVaza: ['Ah, não acredito...', 'Foi sorte sua.', 'Na próxima eu pego.'],
  dose: ['Ai... desceu queimando 🥃', 'Mais uma dose pra conta...', 'Tô ficando tonto já.'],
  capotou: ['Capotei... me acorda amanhã 💤', 'O boteco girou...', 'Fui. Boa noite, mesa.'],
  truco: ['TRUCO, rapaz!', 'Truco! Corre ou aceita!', 'Seis é pouco pra você!'],
  correu: ['Correu! Sabia que era blefe.', 'Fugiu da mesa, hein?'],
  generico: ['Bora, bora!', 'O boteco tá animado hoje!', 'Alguém pede uma porção?'],
};
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
function botSpeech(seat, kind) { safe(() => world.speech(seat, pick(LINES[kind] || LINES.generico))); }

function castBots(n, excludeIds = []) {
  const pool = CAST.filter(c => !excludeIds.includes(c.id));
  const shuffled = [...pool].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, n);
}
const PERSONALITY_BY_CAST = {
  'ze-do-balcao': 'equilibrado', 'dona-cida': 'esperto', 'tonhao': 'ousado',
  'seu-nestor': 'cauteloso', 'bia-do-acai': 'ousado', 'rafa-moicano': 'ousado',
  'vovo-mirtes': 'cauteloso', 'cabo-jorge': 'esperto',
};
const personalityOf = c => PERSONALITY_BY_CAST[c.id] || 'equilibrado';

/* ---------------- MENU / LOBBY ---------------- */
function clearTableVisual() {
  safe(() => world.dealHand([], {}));
  safe(() => world.clearTableCards());
  safe(() => world.setVira(null));
}
function showMenu() {
  setScreen('menu');
  clearTableVisual();
  safe(() => world.setCameraMode('lobby'));
  applyCosmetics();
  safe(() => world.seatPlayers(castBots(4).map(c => c.id)));
  const st = save.stats;
  const total = ['capote', 'truco', 'vinteum', 'sinuca'].reduce((a, k) => a + (st[k]?.matches || 0), 0);
  hud.innerHTML = `
    ${topbar()}
    <div class="menu-wrap">
      <div class="logo">
        <div class="over">🍻 BOTECO MOBILE 3D 🍻</div>
        <h1>CAPOTOU!</h1>
        <div class="sub">Cartas, truco, 21 e sinuca — arraste pra olhar o boteco</div>
      </div>
      <button class="btn-big btn-green" id="m-capote"><span style="font-size:34px">🃏</span><span><span class="t">CAPOTE</span><div class="s">Aposte as vazas, não capote · 4 a 6 na mesa</div></span></button>
      <button class="btn-big btn-red" id="m-truco"><span style="font-size:34px">🔥</span><span><span class="t">TRUCO</span><div class="s">Paulista e mineiro · 1×1 e 2×2</div></span></button>
      <div class="menu-grid" style="margin-bottom:12px">
        <button class="btn-purple" id="m-21" style="padding:16px 8px;font-size:17px">♠️ 21 DO BOTECO<div class="s" style="font-size:12.5px;font-weight:500">Duelos e itens</div></button>
        <button class="btn-blue" id="m-sinuca" style="padding:16px 8px;font-size:17px">🎱 SINUCA<div class="s" style="font-size:12.5px;font-weight:500">Bola 8 em 3D</div></button>
      </div>
      <button class="btn-big btn-gold" id="m-online" style="padding:13px 18px"><span style="font-size:26px">🌐</span><span><span class="t" style="font-size:19px">ONLINE COM AMIGOS</span><div class="s">Sala por código · servidor oficial no ar</div></span></button>
      <div class="menu-grid">
        <button id="m-shop">🛍️ Loja</button>
        <button id="m-profile">👤 ${esc(save.profile.name || 'Perfil')}</button>
        <button id="m-ach">🏆 Conquistas</button>
        <button id="m-help">📖 Como jogar</button>
      </div>
      <p class="center small" style="text-shadow:0 2px 8px #000">${total ? `${total} partida(s) jogadas · 🍾 ${save.tampinhas} tampinhas` : 'Bora estrear a mesa!'} · Ajustes no ⚙️</p>
    </div>`;
  bindHome();
  $('#m-capote').onclick = () => { sfx.click(); capoteSetup(); };
  $('#m-truco').onclick = () => { sfx.click(); trucoSetup(); };
  $('#m-21').onclick = () => { sfx.click(); start21(); };
  $('#m-sinuca').onclick = () => { sfx.click(); sinucaSetup(); };
  $('#m-online').onclick = () => { sfx.click(); onlineSetup(); };
  $('#m-shop').onclick = () => { sfx.click(); showShop(); };
  $('#m-profile').onclick = () => { sfx.click(); showProfile(); };
  $('#m-ach').onclick = () => { sfx.click(); showAchievements(); };
  $('#m-help').onclick = () => { sfx.click(); showHelp(); };
  const gear = document.createElement('button');
  gear.className = 'icon-btn'; gear.textContent = '⚙️'; gear.style.cssText = 'position:absolute;top:calc(env(safe-area-inset-top,0px) + 10px);right:118px';
  gear.onclick = () => { sfx.click(); showSettings(); };
  hud.appendChild(gear);
}

function panelShell(title, bodyHtml) {
  hud.innerHTML = `${topbar()}<div class="panel">
    <div class="close-row"><h2>${title}</h2><button class="icon-btn" id="p-close">✕</button></div>
    ${bodyHtml}</div>`;
  bindHome();
  $('#p-close').onclick = () => { sfx.click(); showMenu(); };
}

/* ---------------- LOJA / PERFIL / CONQUISTAS / AJUSTES ---------------- */
const SHOP_COLORS = {
  'verso-classico': '#2e6e4e', 'verso-vermelho': '#b02030', 'verso-dourado': '#d99a26',
  'verso-praia': '#2470c9', 'feltro-verde': '#1d7a4a', 'feltro-azul': '#2470c9',
  'feltro-vinho': '#7a1f2e', 'cenario-boteco': '#5a3a1a', 'cenario-praia': '#e8b93c',
  'cenario-festa': '#c93a6e', 'emotes-basico': '#3a5a7a', 'emotes-blefe': '#552f92',
  'emotes-campeao': '#a96f10', 'mesa-classica': '#5a3620', 'mesa-rustica': '#a8763e',
  'mesa-noite': '#23262b', 'taco-classico': '#d9b48f', 'taco-carbono': '#2a2e35',
  'taco-dourado': '#d99a26', 'taco-neon': '#37e0c8',
};
const SHOP_ICONS = { cardBack: '🃏', felt: '🎱', table: '🪵', cue: '🥢', scenario: '🏖️', emotePack: '😂' };
function itemKind(it) { return it.slot || it.kind || it.type || 'cardBack'; }
function itemId(it) { return it.id || it.key; }
function itemPrice(it) { return it.price ?? it.cost ?? 0; }
function equipSlot(kind) {
  return { cardBack: 'cardBack', verso: 'cardBack', felt: 'felt', feltro: 'felt', scenario: 'scenario', cenario: 'scenario', emote: 'emotePack', emotes: 'emotePack' }[kind] || kind;
}
function applyCosmetics() {
  // equipped guarda o ID da loja; a cena recebe o `value` do item.
  safe(() => world.setCardBack(L.equippedValue(save, 'cardBack')));
  safe(() => world.setFelt(L.equippedValue(save, 'felt')));
  safe(() => world.setTableStyle(L.equippedValue(save, 'table')));
  safe(() => world.setCue(L.equippedValue(save, 'cue')));
  safe(() => world.setScenario(L.equippedValue(save, 'scenario')));
}
function showShop() {
  setScreen('shop');
  const items = L.SHOP_ITEMS || [];
  const SLOT_TITLES = { cardBack: '🃏 Versos de carta', felt: '🎱 Feltros', table: '🪵 Mesas de sinuca', cue: '🥢 Tacos', scenario: '🏖️ Cenários', emotePack: '😂 Emotes' };
  const grouped = Object.keys(SLOT_TITLES).map(slot => {
    const slotItems = items.filter(it => equipSlot(itemKind(it)) === slot);
    if (!slotItems.length) return '';
    return `<h3>${SLOT_TITLES[slot]}</h3><div class="shop-grid">${slotItems.map(it => {
      const id = itemId(it), owned = save.owned.includes(id) || itemPrice(it) === 0;
      const slot = equipSlot(itemKind(it));
      const equipped = save.equipped[slot] === id;
      return `<div class="shop-item">
        <div class="swatch" style="background:${esc(it.color || SHOP_COLORS[id] || '#5a3a1a')}">${esc(it.icon || SHOP_ICONS[equipSlot(itemKind(it))] || '🎁')}</div>
        <b>${esc(it.name)}</b><div class="small">${esc(it.desc || '')}</div>
        <button data-buy="${esc(id)}" ${equipped ? 'disabled' : ''}>${equipped ? 'Em uso ✓' : owned ? 'Usar' : `🍾 ${itemPrice(it)}`}</button>
      </div>`;
    }).join('')}</div>`;
  }).join('');
  panelShell('🛍️ Loja do Boteco', `
    <p>Tudo cosmético, sem vantagem no jogo. Você tem <b>🍾 ${save.tampinhas} tampinhas</b> — ganha jogando qualquer modo.</p>
    ${grouped}`);
  hud.querySelectorAll('[data-buy]').forEach(btn => btn.onclick = () => {
    const it = items.find(x => itemId(x) === btn.dataset.buy);
    if (!it) return;
    const id = itemId(it);
    if (!save.owned.includes(id) && itemPrice(it) > 0) {
      const r = L.buyItem(save, id);
      if (!r || !r.ok) { toast(r?.error || 'Tampinhas insuficientes 🍾'); return; }
      if (r.save) save = r.save;
      sfx.chip(); toast(`Comprou ${it.name}!`);
    }
    save.equipped[equipSlot(itemKind(it))] = id;
    persist(); applyCosmetics(); checkAch(); showShop();
  });
}
function showProfile() {
  setScreen('profile');
  const colors = ['#d99a26', '#159a5c', '#2470c9', '#c93a4b', '#7b4bc9', '#e8e3d8'];
  panelShell('👤 Seu perfil', `
    <div class="field"><label>Nome na mesa</label>
      <input type="text" id="pf-name" maxlength="16" value="${esc(save.profile.name || '')}" placeholder="Seu apelido"></div>
    <div class="field"><label>Cor do seu avatar</label>
      <div class="seg">${colors.map(c => `<button data-color="${c}" style="background:${c};height:46px;${save.profile.avatarColor === c ? 'outline:3px solid #ffe9b0' : ''}"></button>`).join('')}</div></div>
    <h3>Suas estatísticas</h3>
    ${[['capote', '🃏 Capote'], ['truco', '🔥 Truco'], ['vinteum', '♠️ 21 do Boteco'], ['sinuca', '🎱 Sinuca']].map(([k, label]) => {
      const s = save.stats[k] || { matches: 0, wins: 0 };
      return `<div class="rank-line"><span>${label}</span><span>${s.wins} vitória(s) em ${s.matches}</span></div>`;
    }).join('')}
    <p class="small">Tampinhas: 🍾 ${save.tampinhas} · Itens na coleção: ${save.owned.length}</p>`);
  $('#pf-name').onchange = e => { save.profile.name = e.target.value.trim() || 'Você'; persist(); toast('Nome salvo!'); };
  hud.querySelectorAll('[data-color]').forEach(b => b.onclick = () => { save.profile.avatarColor = b.dataset.color; persist(); showProfile(); });
}
function showAchievements() {
  setScreen('ach');
  const list = L.ACHIEVEMENTS || [];
  panelShell('🏆 Conquistas', list.length ? list.map(a => {
    const id = a.id || a.key;
    const done = !!(save.achievements && save.achievements[id]);
    return `<div class="ach ${done ? 'done' : ''}"><span class="medal">${esc(a.icon || '🏅')}</span>
      <span><b>${esc(a.name || a.title)}</b><div class="small">${esc(a.desc || '')} · 🍾 ${a.reward || 0}${done ? ' · desbloqueada ✓' : ''}</div></span></div>`;
  }).join('') : '<p>Sem conquistas cadastradas.</p>');
}
function showSettings() {
  setScreen('settings');
  const s = save.settings;
  const seg = (key, opts, current) => `<div class="seg">${opts.map(([v, label]) =>
    `<button data-set="${key}" data-val="${v}" class="${String(current) === String(v) ? 'on' : ''}">${label}</button>`).join('')}</div>`;
  const sw = (key, label) => `<div class="switch-row"><span>${label}</span>
    <button data-toggle="${key}">${s[key] ? 'Ligado' : 'Desligado'}</button></div>`;
  const vol = (key, label) => `<div class="field"><label>${label}: <span id="vol-${key}">${Math.round((s[key] ?? 0) * 100)}%</span></label>
    <input type="range" data-vol="${key}" min="0" max="100" value="${Math.round((s[key] ?? 0) * 100)}" style="width:100%;accent-color:#ff9a2a;height:34px"></div>`;
  const scenarioNow = L.equippedValue(save, 'scenario');
  panelShell('⚙️ Ajustes', `
    <div class="field"><label>Qualidade gráfica (celular: Automática ou Média)</label>
      ${seg('quality', [['baixa', 'Baixa'], ['media', 'Média'], ['alta', 'Alta'], ['auto', 'Automática']], s.quality)}</div>
    ${sw('sound', '🔊 Efeitos sonoros')}
    ${vol('volFx', 'Volume dos efeitos')}
    ${sw('music', '🎵 Som ambiente do boteco')}
    ${vol('volAmb', 'Volume do ambiente')}
    ${sw('vibrate', '📳 Vibração')}
    <div class="field"><label>Sensibilidade da câmera</label>
      ${seg('cameraSens', [[0.6, 'Suave'], [1, 'Normal'], [1.6, 'Rápida']], s.cameraSens)}</div>
    <div class="field"><label>Cenário (da loja)</label>
      ${seg('scenarioSel', [['boteco', '🍻 Boteco'], ['praia', '🏖️ Praia'], ['festa', '🎏 Festa Junina']], scenarioNow)}
      <p class="small">Cenários novos são cosméticos da loja — equipar aqui usa o que você já tem.</p></div>
    <h3>🎱 Sinuca</h3>
    <div class="field"><label>Câmera da sinuca</label>
      ${seg('poolCamera', [['tacada', '🎯 Tacada'], ['primeira', '👁️ 1ª pessoa'], ['terceira', '🧍 3ª pessoa'], ['superior', '🗺️ Superior'], ['livre', '🕊️ Livre'], ['fixa', '📌 Fixa']], s.poolCamera)}</div>
    <div class="field"><label>Campo de visão (FOV)</label>
      ${seg('camFov', [[58, 'Estreito'], [66, 'Natural'], [76, 'Aberto']], s.camFov)}</div>
    <div class="field"><label>Altura da câmera</label>
      ${seg('camHeight', [[0.85, 'Baixa'], [1, 'Normal'], [1.2, 'Alta']], s.camHeight)}</div>
    <div class="field"><label>Distância da câmera</label>
      ${seg('camDist', [[0.8, 'Perto'], [1, 'Normal'], [1.3, 'Longe']], s.camDist)}</div>
    <div class="field"><label>Velocidade de transição</label>
      ${seg('camSpeed', [[0.6, 'Suave'], [1, 'Normal'], [1.6, 'Rápida']], s.camSpeed)}</div>
    ${sw('invertY', 'Inverter vertical da câmera')}
    ${sw('stabilize', 'Estabilização da câmera')}
    <div class="field"><label>Sensibilidade da mira</label>
      ${seg('aimSens', [[0.6, 'Suave'], [1, 'Normal'], [1.6, 'Rápida']], s.aimSens)}</div>
    ${sw('aimLine', 'Linha da branca')}
    ${sw('aimGhost', 'Bola fantasma')}
    ${sw('aimTarget', 'Direção da bola alvo')}
    ${sw('aimRebound', 'Trajetória após colisão e rebotes')}`);
  hud.querySelectorAll('[data-set]').forEach(b => b.onclick = () => {
    const k = b.dataset.set; let v = b.dataset.val;
    if (['cameraSens', 'aimSens', 'camFov', 'camHeight', 'camDist', 'camSpeed'].includes(k)) v = parseFloat(v);
    if (k === 'scenarioSel') {
      const item = (L.SHOP_ITEMS || []).find(i => i.slot === 'scenario' && i.value === v);
      if (!item || !save.owned.includes(item.id)) {
        toast('Esse cenário é da loja 🛍️ — desbloqueie com tampinhas');
        return;
      }
      save.equipped.scenario = item.id;
    } else save.settings[k] = v;
    persist(); applyCosmetics();
    safe(() => world.setQuality(save.settings.quality));
    safe(() => world.setCameraSettings(save.settings));
    safe(() => world.setPoolCameraMode(save.settings.poolCamera));
    showSettings();
  });
  hud.querySelectorAll('[data-vol]').forEach(inp => inp.oninput = () => {
    const k = inp.dataset.vol;
    save.settings[k] = inp.value / 100;
    const lbl = $(`#vol-${k}`);
    if (lbl) lbl.textContent = inp.value + '%';
    persist();
    setAudioPrefs({ sound: save.settings.sound, music: save.settings.music,
      volFx: save.settings.volFx, volAmb: save.settings.volAmb });
  });
  hud.querySelectorAll('[data-toggle]').forEach(b => b.onclick = () => {
    const k = b.dataset.toggle; save.settings[k] = !save.settings[k]; persist();
    setAudioPrefs({ sound: save.settings.sound, music: save.settings.music,
      volFx: save.settings.volFx, volAmb: save.settings.volAmb });
    if (k === 'vibrate' && save.settings.vibrate) buzz(40);
    showSettings();
  });
}

/* ---------------- AJUDA ---------------- */
function showHelp() {
  setScreen('help');
  const specials = (L.SPECIALS || []).map(s => `<li><b>${esc(s.name)}</b> — ${esc(s.desc)}</li>`).join('');
  panelShell('📖 Como jogar', `
    <h3>🃏 Capote</h3>
    <p>Baralho de truco (40 cartas). O <b>vira</b> define a <b>manilha</b> (carta seguinte; naipes ♦ &lt; ♠ &lt; ♥ &lt; ♣ zap). As mãos vão de 1 a 5 cartas e voltam. Antes de jogar, cada um <b>aposta quantas vazas vai fazer</b> — o último a apostar não pode fechar a soma igual ao nº de cartas (alguém tem que errar!). Errou a aposta? Toma <b>1 dose por vaza de diferença</b>. Com <b>4 doses, capotou</b> e sai. Último de pé vence. Empate de valor: ganha quem jogou primeiro.</p>
    ${specials ? `<p><b>Cartas especiais</b> (se ligadas, 1 por mão, joga no lugar de uma carta):</p><ul>${specials}</ul>` : ''}
    <h3>🔥 Truco</h3>
    <p>3 cartas por mão, melhor de 3 vazas, placar até <b>12</b>. <b>Paulista:</b> o vira define a manilha. <b>Mineiro:</b> manilhas fixas — 4♣ (zap), 7♥, A♠, 7♦. Grite <b>Truco (3), Seis (6), Nove (9), Doze (12)</b>: o adversário aceita, corre (você leva o valor anterior) ou aumenta. Empate na 1ª vaza: quem ganha a 2ª leva a mão; empate na 2ª: quem ganhou a 1ª; tudo empatado: ninguém pontua. <b>Mão de 11:</b> vale 3 automática e ninguém grita (se os dois têm 11, vale 1).</p>
    <h3>♠️ 21 do Boteco</h3>
    <p>Sequência de duelos contra os frequentadores. Peça cartas até chegar perto de <b>21</b> sem estourar (figuras valem 10, Ás vale 1 ou 11). Entre duelos, escolha <b>1 de 3 itens</b> com poderes reais. Você tem 3 vidas: perdeu o duelo, perde uma. Vença todos pra fechar a noite!</p>
    <h3>🎱 Sinuca (bola 8 simplificada)</h3>
    <p>Mesa aberta até encaçapar a primeira bola (define lisas × listradas). Encaçapou do seu grupo sem falta, continua. Falta (branca na caçapa, não acertar bola, acertar grupo errado primeiro) passa a vez e dá <b>bola na mão</b> reposicionável. A <b>bola 8</b> só depois de limpar seu grupo — 8 cedo, 8 com falta ou 8 junto com a branca é derrota. Sem regra de tabela após contato e sem anunciar caçapa da 8 (simplificações declaradas).</p>
    <p><b>Mira:</b> arraste pra girar (no PC, mover o mouse na horizontal também gira; ajuste fino nas setas, segurar repete). A <b>faixa amarela</b> sai do centro da branca até o primeiro contato, a <b>bola fantasma amarela</b> marca onde a branca encosta, o anel ciano destaca a primeira bola atingida e a <b>faixa ciano</b> mostra pra onde ela vai; laranja é a branca depois do contato e magenta são os rebotes nas tabelas. A previsão usa a mesma física da partida. Dá pra desligar cada ajuda nos Ajustes.</p>
    <p><b>Efeito:</b> toque no círculo da branca pra escolher onde o taco bate — em cima segue (follow), embaixo puxa (draw), dos lados gira (english) e muda a saída da tabela. <b>Câmera:</b> botão 📷 ou tecla C alterna tacada (principal), 1ª pessoa, 3ª pessoa, superior, livre e fixa; 🔍 ou scroll/pinça aproxima.</p>
`);
}

/* ---------------- CAPOTE ---------------- */
let capoteCfg = { opponents: 3, specials: true };
function capoteSetup() {
  setScreen('capote-setup');
  panelShell('🃏 Capote', `
    <div class="field"><label>Quantos adversários na mesa?</label>
      <div class="seg">${[3, 4, 5].map(n => `<button data-opp="${n}" class="${capoteCfg.opponents === n ? 'on' : ''}">${n} bots<br><span class="small">mesa de ${n + 1}</span></button>`).join('')}</div></div>
    <div class="switch-row"><span>✨ Cartas especiais</span>
      <button id="cfg-specials">${capoteCfg.specials ? 'Ligadas' : 'Desligadas'}</button></div>
    <p class="small">Aposte as vazas exatas, fuja das doses e seja o último de pé. Vencer rende 🍾 60 tampinhas.</p>
    <button class="btn-big btn-green" id="cfg-start" style="justify-content:center"><span class="t">SENTAR NA MESA</span></button>`);
  hud.querySelectorAll('[data-opp]').forEach(b => b.onclick = () => { capoteCfg.opponents = +b.dataset.opp; capoteSetup(); });
  $('#cfg-specials').onclick = () => { capoteCfg.specials = !capoteCfg.specials; capoteSetup(); };
  $('#cfg-start').onclick = () => { sfx.deal(); startCapote(); };
}

function scoreboardHtml(players, turnPid, fmt) {
  return `<div class="scoreboard">${players.map(p => `
    <div class="score-chip ${p.id === turnPid ? 'turn' : ''} ${p.alive === false ? 'dead' : ''}">
      <div class="nm">${esc(p.name)}</div>${fmt(p)}</div>`).join('')}</div>`;
}
function emoteRowHtml() {
  // Recolhível na lateral: a fileira aberta cobria a mão 3D do jogador.
  return `<div class="emote-wrap">
    <div class="emote-panel">${(EMOTE_PACKS[L.equippedValue(save, 'emotePack')] || EMOTES).map(e =>
      `<button data-emote="${esc(e.key)}">${esc(e.label || e.key)}</button>`).join('')}</div>
    <button class="emote-toggle" data-emote-toggle aria-label="Emotes" title="Emotes">😀</button>
  </div>`;
}
const SUIT_SYM = { ouros: '♦', espadas: '♠', copas: '♥', paus: '♣' };
function handFallbackHtml(cards) {
  return `<div class="hand-fallback">${cards.map(c => {
    const red = c.suit === 'ouros' || c.suit === 'copas';
    const label = c.special ? '✨' : `${c.rank}${SUIT_SYM[c.suit] || ''}`;
    const title = c.special ? (L.SPECIALS || []).find(s => s.key === c.special)?.name || c.special : label;
    return `<button data-handcard="${esc(c.id)}" class="${red ? 'red' : ''}" title="${esc(title)}">${label}</button>`;
  }).join('')}</div>`;
}
function bindHandFallback(onPick) {
  const t0 = Date.now(); // ignora clique residual da tela anterior (aparelho lento)
  hud.querySelectorAll('[data-handcard]').forEach(b => b.onclick = () => {
    if (Date.now() - t0 < 900) return;
    onPick(b.dataset.handcard);
  });
}
function bindEmotes(onEmote) {
  const wrap = hud.querySelector('.emote-wrap');
  const toggle = hud.querySelector('[data-emote-toggle]');
  if (toggle && wrap) toggle.onclick = () => wrap.classList.toggle('open');
  hud.querySelectorAll('[data-emote]').forEach(b => b.onclick = () => {
    if (wrap) wrap.classList.remove('open');
    sfx.emote(); safe(() => world.emoteBurst(b.dataset.emote));
    if (onEmote) onEmote(b.dataset.emote);
  });
}

async function startCapote() {
  const token = setScreen('capote', true);
  const bots = castBots(capoteCfg.opponents);
  const players = [
    { id: 'voce', name: save.profile.name || 'Você', isBot: false, personality: 'equilibrado' },
    ...bots.map(c => ({ id: c.id, name: c.name, isBot: true, personality: personalityOf(c), castId: c.id })),
  ];
  const seatOf = pid => players.findIndex(p => p.id === pid) - 1; // -1 = você
  let state = L.createCapoteMatch({ players, specials: capoteCfg.specials, rng: Math.random });
  window.__capoteState = state;
  const uid = matchUid();
  safe(() => world.setCameraMode('mesa'));
  safe(() => world.seatPlayers(bots.map(c => c.id)));
  let humanPlayResolve = null, humanBetResolve = null;

  function render(banner, actionHtml) {
    if (!alive(token)) return;
    hud.innerHTML = `${topbar()}
      ${scoreboardHtml(state.players, state.phase === 'apostas' ? L.currentBettor(state) : state.turn,
        p => `Aposta ${p.bet ?? '—'} · Feitas ${p.made || 0}<br><span class="doses">${'🥃'.repeat(Math.min(4, p.doses || 0))}${'○'.repeat(Math.max(0, 4 - (p.doses || 0)))}</span>`)}
      <div class="banner">${banner}</div>
      <div class="actionbar">${actionHtml || ''}${emoteRowHtml()}</div>`;
    bindHome(); bindEmotes(() => { if (Math.random() < 0.5) botSpeech(Math.floor(Math.random() * bots.length), 'generico'); });
  }
  const me = () => state.players[0];
  function dealVisual() {
    safe(() => world.setVira(state.vira));
    safe(() => world.clearTableCards());
    safe(() => world.dealHand(me().hand, {
      onTap: cardId => { if (humanPlayResolve) { const r = humanPlayResolve; humanPlayResolve = null; r(cardId); } },
    }));
    state.players.slice(1).forEach((p, i) => safe(() => world.showOpponentCards(i, p.hand)));
    state.players.forEach(p => safe(() => world.setDoses(seatOf(p.id), p.doses || 0)));
  }

  while (alive(token)) {
    dealVisual(); sfx.deal();
    render(`Mão de ${state.handSize} carta(s) · manilha é <b>${esc(state.manilha)}</b>`, '');
    await sleep(900); if (!alive(token)) return;

    /* Apostas */
    while (state.phase === 'apostas' && alive(token)) {
      const pid = L.currentBettor(state);
      if (pid == null) break;
      const p = state.players.find(x => x.id === pid);
      if (p.isBot) {
        render(`<b>${esc(p.name)}</b> tá pensando a aposta...`, '');
        await sleep(750 + Math.random() * 650); if (!alive(token)) return;
        const bet = L.botBet(state, pid);
        L.placeBet(state, pid, bet);
        botSpeech(seatOf(pid), bet >= Math.ceil(state.handSize / 2) && bet > 0 ? 'apostaAlta' : bet === 0 ? 'apostaZero' : 'generico');
        sfx.chip();
      } else {
        const forbidden = L.forbiddenBet(state, pid);
        const bet = await new Promise(res => {
          humanBetResolve = res;
          render('Quantas vazas você vai fazer?', `<div class="hint">Sua aposta${forbidden != null ? ` (não pode ser ${forbidden})` : ''}:</div>
            <div class="bet-row">${Array.from({ length: state.handSize + 1 }, (_, n) =>
              `<button data-bet="${n}" ${n === forbidden ? 'disabled' : ''}>${n}</button>`).join('')}</div>`);
          const betT0 = Date.now();
          hud.querySelectorAll('[data-bet]').forEach(b => b.onclick = () => {
            if (Date.now() - betT0 < 900) return;
            sfx.chip(); res(+b.dataset.bet);
          });
        });
        if (!alive(token)) return;
        const r = L.placeBet(state, pid, bet);
        if (!r.ok) { toast(r.error || 'Aposta inválida'); continue; }
      }
    }

    /* Jogo carta a carta */
    while (state.phase === 'jogo' && alive(token)) {
      const pid = state.turn;
      const p = state.players.find(x => x.id === pid);
      if (!p) break;
      if (p.isBot) {
        render(`Vez de <b>${esc(p.name)}</b> · aposta ${p.bet}, feitas ${p.made}`, '');
        await sleep(800 + Math.random() * 700); if (!alive(token)) return;
        const cardId = L.botChooseCard(state, pid);
        const card = p.hand.find(c => c.id === cardId) || { id: cardId };
        safe(() => world.animateCharacter(seatOf(pid), 'jogarCarta'));
        const r = L.capotePlayCard(state, pid, cardId);
        if (!r.ok) { console.warn('bot play falhou', r); break; }
        sfx.card();
        safe(() => world.playCardToTable(seatOf(pid), card));
        await afterPlay(r, seatOf);
      } else {
        const cardId = await new Promise(res => {
          humanPlayResolve = res;
          render(`Sua vez! Aposta <b>${p.bet}</b> · feitas <b>${p.made}</b> — toque numa carta`,
            `<div class="hint">👆 Toque numa carta 3D ou aqui embaixo</div>${handFallbackHtml(me().hand)}`);
          bindHandFallback(cardId => { if (humanPlayResolve) { const r = humanPlayResolve; humanPlayResolve = null; r(cardId); } });
          safe(() => world.highlightHand(null));
        });
        if (!alive(token)) return;
        const card = me().hand.find(c => c.id === cardId);
        if (!card) continue;
        const r = L.capotePlayCard(state, pid, cardId);
        if (!r.ok) { toast(r.error || 'Não pode jogar essa'); continue; }
        sfx.card(); buzz(20);
        safe(() => world.removeFromHand(cardId));
        safe(() => world.playCardToTable(-1, card));
        await afterPlay(r, seatOf);
      }
    }
    if (!alive(token)) return;

    async function afterPlay(r, seatFn) {
      const evs = r.events || [];
      for (const ev of evs) {
        if (ev.type === 'viraTrocou') { toast('✨ O vira trocou! Nova manilha: ' + (state.manilha || '')); safe(() => world.setVira(state.vira)); }
        if (ev.type === 'trickWin') {
          const w = state.players.find(x => x.id === ev.pid);
          render(`Vaza de <b>${esc(w ? w.name : '')}</b>!`, '');
          if (w && w.isBot) { botSpeech(seatFn(ev.pid), 'ganhouVaza'); safe(() => world.animateCharacter(seatFn(ev.pid), 'comemorar')); }
          else { sfx.win(); buzz(40); }
          await sleep(1300);
          safe(() => world.clearTableCards());
        }
        if (ev.type === 'trickAnulada') { render('Vaza anulada! Ninguém fez.', ''); await sleep(1200); safe(() => world.clearTableCards()); }
      }
      state.players.forEach(p => safe(() => world.setDoses(seatFn(p.id), p.doses || 0)));
      await sleep(420);
    }

    /* Fim da mão / partida */
    const lines = state.players.map(p =>
      `<div class="rank-line"><span>${esc(p.name)} ${p.alive === false ? '💤 capotou' : ''}</span>
       <span>apostou ${p.bet} · fez ${p.made} · 🥃 ${p.doses}</span></div>`).join('');
    state.players.forEach(p => {
      if (p.isBot && p.alive === false) { safe(() => world.animateCharacter(seatOf(p.id), 'capotar')); botSpeech(seatOf(p.id), 'capotou'); }
      else if (p.isBot && (p.doses || 0) > 0 && Math.random() < 0.6) { safe(() => world.animateCharacter(seatOf(p.id), 'beber')); }
    });
    if (state.phase === 'fimPartida' || me().alive === false) {
      const iWon = state.winnerId === 'voce';
      const winner = state.players.find(p => p.id === state.winnerId);
      recordStat('capote', iWon);
      reward(uid + ':capote', iWon ? 60 : 15, iWon ? 'pela vitória!' : 'pela partida');
      if (iWon) { sfx.win(); buzz([60, 60, 120]); } else { sfx.capotou(); buzz(160); }
      modal(`<h2>${iWon ? '🏆 Você venceu a mesa!' : me().alive === false ? '💤 Você capotou!' : `🏆 ${esc(winner ? winner.name : '')} venceu`}</h2>
        ${lines}
        <div class="row"><button class="btn-green" id="cap-rematch">Revanche</button>
        <button class="btn-ghost" id="cap-menu">Menu</button></div>`);
      $('#cap-rematch').onclick = () => { closeModal(); startCapote(); };
      $('#cap-menu').onclick = () => { closeModal(); showMenu(); };
      return;
    }
    await new Promise(res => {
      modal(`<h2>Fim da mão</h2>${lines}
        <div class="row"><button class="btn-green" id="cap-next">Próxima mão</button></div>`);
      $('#cap-next').onclick = () => { closeModal(); res(); };
    });
    if (!alive(token)) return;
    L.capoteNextHand(state);
    if (state.phase === 'fimPartida') { /* tratado no topo do loop via startHand? força saída */ 
      const iWon = state.winnerId === 'voce';
      recordStat('capote', iWon);
      reward(uid + ':capote', iWon ? 60 : 15);
      modal(`<h2>${iWon ? '🏆 Você venceu!' : 'Fim de partida'}</h2><div class="row">
        <button class="btn-green" id="cap-rematch2">Revanche</button><button class="btn-ghost" id="cap-menu2">Menu</button></div>`);
      $('#cap-rematch2').onclick = () => { closeModal(); startCapote(); };
      $('#cap-menu2').onclick = () => { closeModal(); showMenu(); };
      return;
    }
  }
}

/* ---------------- TRUCO ---------------- */
let trucoCfg = { variant: 'paulista', mode: '1x1' };
function trucoSetup() {
  setScreen('truco-setup');
  panelShell('🔥 Truco', `
    <div class="field"><label>Variante</label>
      <div class="seg">
        <button data-var="paulista" class="${trucoCfg.variant === 'paulista' ? 'on' : ''}">Paulista<br><span class="small">vira define manilha</span></button>
        <button data-var="mineiro" class="${trucoCfg.variant === 'mineiro' ? 'on' : ''}">Mineiro<br><span class="small">manilhas fixas</span></button>
      </div></div>
    <div class="field"><label>Formato</label>
      <div class="seg">
        <button data-mode="1x1" class="${trucoCfg.mode === '1x1' ? 'on' : ''}">1 × 1</button>
        <button data-mode="2x2" class="${trucoCfg.mode === '2x2' ? 'on' : ''}">2 × 2 com parceiro</button>
      </div></div>
    <p class="small">Placar até 12. Grite truco, blefe e não corra à toa. Vencer rende 🍾 60 tampinhas.</p>
    <button class="btn-big btn-red" id="tru-start" style="justify-content:center"><span class="t">JOGAR TRUCO</span></button>`);
  hud.querySelectorAll('[data-var]').forEach(b => b.onclick = () => { trucoCfg.variant = b.dataset.var; trucoSetup(); });
  hud.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => { trucoCfg.mode = b.dataset.mode; trucoSetup(); });
  $('#tru-start').onclick = () => { sfx.truco(); startTruco(); };
}

async function startTruco() {
  const token = setScreen('truco', true);
  const bots = castBots(trucoCfg.mode === '2x2' ? 3 : 1);
  // ordem de jogo alterna times no 2x2: você(0), rival(1), parceiro(0), rival(1)
  const players = trucoCfg.mode === '2x2'
    ? [{ id: 'voce', name: save.profile.name || 'Você', isBot: false, team: 0, personality: 'equilibrado' },
       { id: bots[0].id, name: bots[0].name, isBot: true, team: 1, personality: personalityOf(bots[0]), castId: bots[0].id },
       { id: bots[1].id, name: bots[1].name + ' (parceiro)', isBot: true, team: 0, personality: personalityOf(bots[1]), castId: bots[1].id },
       { id: bots[2].id, name: bots[2].name, isBot: true, team: 1, personality: personalityOf(bots[2]), castId: bots[2].id }]
    : [{ id: 'voce', name: save.profile.name || 'Você', isBot: false, team: 0, personality: 'equilibrado' },
       { id: bots[0].id, name: bots[0].name, isBot: true, team: 1, personality: personalityOf(bots[0]), castId: bots[0].id }];
  const seatOf = pid => players.findIndex(p => p.id === pid) - 1;
  const partnerSeat = trucoCfg.mode === '2x2' ? 1 : -1;
  let state = L.createTrucoMatch({ variant: trucoCfg.variant, players, rng: Math.random });
  window.__trucoState = state;
  const uid = matchUid();
  let signal = null; // sinal pro parceiro: 'forte' | 'fraco'
  safe(() => world.setCameraMode('mesa'));
  safe(() => world.seatPlayers(players.slice(1).map(p => p.castId)));
  let humanPlayResolve = null;

  const score = () => state.score || state.scores || [0, 0];
  function render(banner, actionHtml) {
    if (!alive(token)) return;
    const sc = score();
    hud.innerHTML = `${topbar()}
      <div class="scoreboard">
        <div class="score-chip ${state.turn != null && players.find(p => p.id === state.turn)?.team === 0 ? 'turn' : ''}">
          <div class="nm">${trucoCfg.mode === '2x2' ? 'Você + parceiro' : 'Você'}</div>${sc[0]} ponto(s)</div>
        <div class="score-chip"><div class="nm">Mão vale</div>${state.handValue ?? state.value ?? 1}${state.pendingCall ? ` · gritaram ${state.pendingCall.value}` : ''}</div>
        <div class="score-chip ${state.turn != null && players.find(p => p.id === state.turn)?.team === 1 ? 'turn' : ''}">
          <div class="nm">Adversário${trucoCfg.mode === '2x2' ? 's' : ''}</div>${sc[1]} ponto(s)</div>
      </div>
      <div class="banner">${banner}</div>
      <div class="actionbar">${actionHtml || ''}${emoteRowHtml()}</div>`;
    bindHome();
    bindEmotes(key => {
      if (trucoCfg.mode === '2x2') {
        signal = ['brinde', 'palmas'].includes(key) ? 'forte' : key === 'sono' ? 'fraco' : signal;
        if (signal) { toast(signal === 'forte' ? 'Sinal enviado: tô forte! 💪' : 'Sinal enviado: tô fraco 😬'); later(() => botSpeech(partnerSeat, 'generico'), 500); }
      }
    });
  }
  const me = () => state.players[0];
  function dealVisual() {
    safe(() => world.setVira(trucoCfg.variant === 'paulista' ? state.vira : null));
    safe(() => world.clearTableCards());
    safe(() => world.dealHand(me().hand, {
      onTap: cardId => { if (humanPlayResolve) { const r = humanPlayResolve; humanPlayResolve = null; r(cardId); } },
    }));
    state.players.slice(1).forEach((p, i) => safe(() => world.showOpponentCards(i, p.hand)));
  }
  function describeEvents(evs) {
    for (const ev of evs || []) {
      if (ev.type === 'truco' || ev.type === 'call') { sfx.truco(); }
      if (ev.type === 'fold' || ev.type === 'correu') { /* falas tratadas no fluxo */ }
    }
  }

  while (alive(token)) {
    signal = null;
    dealVisual(); sfx.deal();
    const mao11 = score()[0] === 11 || score()[1] === 11;
    render(`${trucoCfg.variant === 'paulista' ? `Vira ${state.vira ? esc(state.vira.rank + ' ' + state.vira.suit) : ''} · manilha <b>${esc(state.manilha || '')}</b>` : 'Manilhas fixas: 4♣ 7♥ A♠ 7♦'}${mao11 ? ' · <b>MÃO DE 11!</b>' : ''}`, '');
    await sleep(1000); if (!alive(token)) return;

    let handDone = false;
    while (!handDone && alive(token)) {
      if (state.phase === 'fimMao' || state.phase === 'fimPartida' || state.handWinner != null || state.matchWinner != null) break;
      const pending = state.pendingCall;
      if (pending) {
        const responderTeam = 1 - pending.byTeam;
        if (responderTeam === 0) {
          // você (ou parceiro bot?) decide: humano decide pelo time
          const who = players.find(p => p.id === pending.byPid) || players.find(p => p.team === pending.byTeam);
          const action = await new Promise(res => {
            render(`🔥 <b>${esc(who ? who.name : 'Adversário')}</b> gritou <b>${pending.value}</b>! E aí?`,
              `<div class="bet-row">
                 <button data-resp="aceitar" style="font-size:16px;min-width:96px">Aceitar</button>
                 <button data-resp="correr" style="font-size:16px;min-width:96px">Correr</button>
                 ${pending.value < 12 ? `<button data-resp="aumentar" style="font-size:16px;min-width:110px">Pedir ${pending.value === 3 ? 6 : pending.value === 6 ? 9 : 12}!</button>` : ''}
               </div>`);
            const respT0 = Date.now();
            hud.querySelectorAll('[data-resp]').forEach(b => b.onclick = () => {
              if (Date.now() - respT0 < 900) return;
              res(b.dataset.resp);
            });
          });
          if (!alive(token)) return;
          const r = L.respondTruco(state, 'voce', action);
          if (!r.ok) { toast(r.error || 'Não pode'); await sleep(400); continue; }
          describeEvents(r.events);
          if (action === 'correr') botSpeech(seatOf(who.id), 'correu');
          render(action === 'aceitar' ? 'Aceitou! A mão vale ' + (state.handValue ?? pending.value) : action === 'correr' ? 'Você correu.' : 'Você aumentou! 🔥', '');
          await sleep(900);
        } else {
          // bot responde pelo time adversário
          const botPid = (players.find(p => p.team === 1 && p.isBot) || {}).id;
          render('Adversário pensando no grito...', '');
          await sleep(900 + Math.random() * 700); if (!alive(token)) return;
          const dec = L.botDecide(state, botPid);
          const action = ['aceitar', 'correr', 'aumentar'].includes(dec.action) ? dec.action : 'aceitar';
          const r = L.respondTruco(state, botPid, action);
          if (!r.ok) { console.warn('respond bot falhou', r); break; }
          describeEvents(r.events);
          if (action === 'aumentar') { botSpeech(seatOf(botPid), 'truco'); sfx.truco(); }
          render(action === 'aceitar' ? 'Eles aceitaram!' : action === 'correr' ? 'Eles correram! 😄' : 'Eles aumentaram! 🔥', '');
          await sleep(950);
        }
        continue;
      }

      const pid = state.turn;
      const p = players.find(x => x.id === pid);
      if (!p) break;
      if (p.isBot) {
        render(`Vez de <b>${esc(p.name)}</b>`, '');
        await sleep(850 + Math.random() * 650); if (!alive(token)) return;
        let dec = L.botDecide(state, pid);
        // parceiro leva seu sinal em conta pra gritar
        if (p.team === 0 && signal === 'forte' && dec.action === 'play' && Math.random() < 0.55) {
          const probe = L.callTruco(state, pid);
          if (probe.ok) { dec = { action: 'truco', done: true }; botSpeech(seatOf(pid), 'truco'); sfx.truco(); render(`🔥 <b>${esc(p.name)}</b> gritou truco!`, ''); await sleep(900); continue; }
        }
        if (dec.action === 'truco') {
          const r = L.callTruco(state, pid);
          if (r.ok) { botSpeech(seatOf(pid), 'truco'); sfx.truco(); render(`🔥 <b>${esc(p.name)}</b> gritou <b>${state.pendingCall?.value}</b>!`, ''); await sleep(900); continue; }
          dec = { action: 'play', cardId: (state.players.find(x => x.id === pid).hand[0] || {}).id };
        }
        const sp = state.players.find(x => x.id === pid);
        const cardId = dec.cardId || (sp.hand[0] || {}).id;
        const card = sp.hand.find(c => c.id === cardId) || { id: cardId };
        safe(() => world.animateCharacter(seatOf(pid), 'jogarCarta'));
        const r = L.trucoPlayCard(state, pid, cardId);
        if (!r.ok) { console.warn('truco bot play falhou', r, dec); break; }
        sfx.card();
        safe(() => world.playCardToTable(seatOf(pid), card));
        describeEvents(r.events);
        await sleep(650);
        if ((r.events || []).some(e => e.type === 'trickWin' || e.type === 'trickWin')) {
          render('Vaza fechada!', ''); await sleep(1000); safe(() => world.clearTableCards());
        }
      } else {
        const canCall = safe(() => L.canCallTruco(state, 'voce')) === true;
        const choice = await new Promise(res => {
          humanPlayResolve = cardId => res({ type: 'play', cardId });
          render('Sua vez — toque numa carta' + (trucoCfg.mode === '2x2' ? ' · sinal pro parceiro: Brinde/Palmas = forte, Sono = fraco' : ''),
            `${canCall ? `<div class="bet-row"><button id="tru-call" style="font-size:17px;min-width:170px">🔥 GRITAR ${(state.handValue ?? 1) === 1 ? 'TRUCO' : (state.handValue === 3 ? 'SEIS' : state.handValue === 6 ? 'NOVE' : 'DOZE')}</button></div>` : ''}${handFallbackHtml(me().hand)}`);
          bindHandFallback(cardId => res({ type: 'play', cardId }));
          const callBtn = $('#tru-call');
          if (callBtn) callBtn.onclick = () => res({ type: 'call' });
        });
        if (!alive(token)) return;
        if (choice.type === 'call') {
          const r = L.callTruco(state, 'voce');
          if (!r.ok) { toast(r.error || 'Não pode gritar agora'); continue; }
          sfx.truco(); buzz(50);
          render(`🔥 Você gritou <b>${state.pendingCall?.value}</b>!`, '');
          await sleep(800);
          continue;
        }
        const card = me().hand.find(c => c.id === choice.cardId);
        if (!card) continue;
        const r = L.trucoPlayCard(state, 'voce', choice.cardId);
        if (!r.ok) { toast(r.error || 'Não pode jogar essa'); continue; }
        sfx.card(); buzz(20);
        safe(() => world.removeFromHand(choice.cardId));
        safe(() => world.playCardToTable(-1, card));
        describeEvents(r.events);
        await sleep(650);
        if ((r.events || []).some(e => e.type === 'trickWin' || e.type === 'trickWin')) {
          render('Vaza fechada!', ''); await sleep(1000); safe(() => world.clearTableCards());
        }
      }
    }
    if (!alive(token)) return;

    const sc = score();
    const matchOver = state.phase === 'fimPartida' || state.matchWinner != null || sc[0] >= 12 || sc[1] >= 12;
    if (matchOver) {
      const iWon = (state.matchWinner ?? (sc[0] >= 12 ? 0 : 1)) === 0;
      recordStat('truco', iWon);
      reward(uid + ':truco', iWon ? 60 : 15, iWon ? 'pela vitória!' : 'pela partida');
      if (iWon) { sfx.win(); buzz([60, 60, 120]); } else sfx.lose();
      modal(`<h2>${iWon ? '🏆 Você levou o truco!' : '😬 Eles levaram essa'}</h2>
        <p>Placar final: <b>${sc[0]} × ${sc[1]}</b></p>
        <div class="row"><button class="btn-red" id="tru-rematch">Revanche</button>
        <button class="btn-ghost" id="tru-menu">Menu</button></div>`);
      $('#tru-rematch').onclick = () => { closeModal(); startTruco(); };
      $('#tru-menu').onclick = () => { closeModal(); showMenu(); };
      return;
    }
    await new Promise(res => {
      modal(`<h2>Fim da mão</h2><p>Placar: <b>Você ${sc[0]} × ${sc[1]} Adversário</b></p>
        <div class="row"><button class="btn-red" id="tru-next">Próxima mão</button></div>`);
      $('#tru-next').onclick = () => { closeModal(); L.trucoNextHand(state); res(); };
    });
    if (!alive(token)) return;
  }
}

/* ---------------- 21 DO BOTECO ---------------- */
function start21() {
  const token = setScreen('vinteum', true);
  let state = L.createRun({ rng: Math.random, playerName: save.profile.name || 'Você' });
  const uid = matchUid();
  clearTableVisual();
  safe(() => world.setCameraMode('vinteum'));
  let rewarded = false;
  let creditedSum = 0;      // tampinhas já creditadas duelo a duelo
  let duelSeq = 0;
  let lastCreditedResult = null;

  function seatOpp() {
    const c = CAST[state.opponentIndex % CAST.length];
    safe(() => world.seatOpponent(c.id));
    return c;
  }
  function render(banner, actionHtml) {
    if (!alive(token)) return;
    const pv = L.playerTotal(state);
    const dv = L.handValue(state.dealerHand);
    const dealerShown = state.dealerRevealed ? dv.total : L.handValue(state.dealerHand.slice(0, 1)).total + ' + ?';
    hud.innerHTML = `${topbar()}
      <div class="scoreboard">
        <div class="score-chip"><div class="nm">${esc(state.opponent.name)}</div>${dealerShown}</div>
        <div class="score-chip"><div class="nm">Duelo ${Math.min(state.opponentIndex + 1, L.LADDER.length)}/${L.LADDER.length}</div>${'❤️'.repeat(Math.max(0, state.lives))}</div>
        <div class="score-chip turn"><div class="nm">Você</div>${pv.total}${pv.bonus ? ` (incl. +${pv.bonus})` : ''}</div>
      </div>
      <div class="banner">${banner}</div>
      <div class="actionbar">${actionHtml || ''}</div>`;
    bindHome();
    // Sair pelo ⌂ segue a mesma regra do "Sair da run" (duelos vencidos
    // já foram creditados; nada se perde nem se ganha a mais).
    const home = $('#btn-home');
    if (home) home.onclick = () => { sfx.click(); finishRun(false); };
    safe(() => world.dealHand(state.playerHand, { onTap: () => {} }));
    safe(() => world.showOpponentCards(0, state.dealerHand));
    safe(() => world.setVira(null));
  }
  function itemsHtml() {
    const actives = state.items.filter(k => { const it = L.ITEMS.find(i => i.key === k); return it && !it.passive; });
    const passives = state.items.filter(k => { const it = L.ITEMS.find(i => i.key === k); return it && it.passive; });
    return `${passives.length ? `<div class="hint">Passivos: ${passives.map(k => esc(L.ITEMS.find(i => i.key === k).name)).join(' · ')}</div>` : ''}
      ${actives.length ? `<div class="emote-row">${actives.map(k => {
        const it = L.ITEMS.find(i => i.key === k);
        return `<button data-item="${k}" title="${esc(it.desc)}">🎒 ${esc(it.name)}</button>`;
      }).join('')}</div>` : ''}`;
  }
  function duelScreen(msg) {
    seatOpp();
    const peek = state.peeked ? `<div class="hint">👁️ Próxima carta do monte: <b>${esc(state.peeked.rank)}${SUIT_SYM[state.peeked.suit] || ''}</b></div>` : '';
    render(msg || `Contra <b>${esc(state.opponent.name)}</b> — ${esc(state.opponent.desc || '')}`,
      `${peek}<div class="bet-row">
         <button id="bj-hit" style="font-size:17px;min-width:130px">🂡 Pedir carta</button>
         <button id="bj-stand" style="font-size:17px;min-width:130px">✋ Parar</button>
       </div>${itemsHtml()}`);
    $('#bj-hit').onclick = () => { sfx.card(); after(L.hit(state)); };
    $('#bj-stand').onclick = () => { sfx.click(); after(L.stand(state)); };
    hud.querySelectorAll('[data-item]').forEach(b => b.onclick = () => {
      const r = L.useItem(state, b.dataset.item);
      if (!r.ok) { toast(r.error || 'Não deu pra usar'); return; }
      sfx.emote(); after(r, true);
    });
  }
  // Crédito por duelo resolvido (uma vez por duelo): estatística de duelo
  // de verdade e tampinhas na hora — sair da run não perde nem farma.
  function creditDuel() {
    const res = state.lastResult;
    if (!res || res === lastCreditedResult) return;
    lastCreditedResult = res;
    duelSeq++;
    recordStat('vinteum', res.outcome === 'win');
    if (res.outcome === 'win' && res.reward > 0) {
      creditedSum += reward(`${uid}:duelo${duelSeq}`, res.reward, 'pelo duelo de 21');
    }
  }
  // Roteador único pós-duelo: toda redistribuição passa por aqui, então
  // 21 de cara em qualquer caminho (retry, pular item, escolher item,
  // outra rodada) cai na tela certa e nunca trava.
  function route(msg) {
    creditDuel();
    if (state.phase === 'fim') return runEnd();
    if (state.lastResult) return duelResult();
    if (state.phase === 'item') return itemOffer();
    duelScreen(msg);
  }
  function after(r, fromItem = false) {
    if (!alive(token)) return;
    if (r && !r.ok) { toast(r.error || 'Não pode'); return; }
    const evs = (r && r.events) || [];
    if (evs.some(e => e.type === 'shieldSaved')) toast('☂️ Guarda-Chuva de Palha te salvou do estouro!');
    route(fromItem ? 'Item usado! E aí, pede ou para?' : undefined);
  }
  function duelResult() {
    const res = state.lastResult;
    const title = res.outcome === 'win' ? '🎉 Você venceu o duelo!' : res.outcome === 'draw' ? '🤝 Empate' : '😬 Perdeu o duelo';
    if (res.outcome === 'win') { sfx.win(); safe(() => world.animateCharacter(0, 'capotar')); }
    else if (res.outcome === 'lose') { sfx.lose(); buzz(120); safe(() => world.animateCharacter(0, 'comemorar')); }
    render(`${title} <span class="small">(${esc(res.reason)})</span>`, '');
    modal(`<h2>${title}</h2>
      <p>${esc(res.reason)} · Você <b>${res.playerTotal}</b> × <b>${res.dealerTotal}</b> ${esc(state.opponent.name)}</p>
      <p>Vidas: ${'❤️'.repeat(Math.max(0, state.lives))} · Tampinhas da run: 🍾 ${state.tampinhas}</p>
      <div class="row"><button class="btn-purple" id="bj-retry">${res.outcome === 'win' ? 'Continuar' : 'Tentar de novo'}</button>
      <button class="btn-ghost" id="bj-quit">Sair da run</button></div>`);
    $('#bj-retry').onclick = () => {
      closeModal();
      if (state.phase === 'item') return itemOffer();
      L.retryDuel(state);
      route();
    };
    $('#bj-quit').onclick = () => { closeModal(); finishRun(false); };
  }
  function itemOffer() {
    render('Escolha um item pra seguir na noite 🎒', '');
    modal(`<h2>🎒 Escolha 1 item</h2>
      <div class="item-cards">${state.itemOffer.map(k => {
        const it = L.ITEMS.find(i => i.key === k);
        return `<button class="item-card" data-choose="${k}"><span class="t">${esc(it.name)}</span>
          <div class="s">${esc(it.desc)}</div></button>`;
      }).join('')}</div>
      <div class="row"><button class="btn-ghost" id="bj-skip">Pular item</button></div>`);
    hud.querySelectorAll('[data-choose]'); // (modal fica fora do hud)
    document.querySelectorAll('[data-choose]').forEach(b => b.onclick = () => {
      closeModal(); sfx.chip();
      L.chooseItem(state, b.dataset.choose);
      route('Item na mochila! Próximo duelo 👊');
    });
    $('#bj-skip').onclick = () => { closeModal(); L.skipItem(state); route(); };
  }
  function finishRun(completed) {
    creditDuel();
    if (!rewarded) {
      rewarded = true;
      // Só o bônus de fechamento (vidas restantes) credita no fim; os
      // duelos já foram pagos um a um. Sair no meio não credita extra.
      const rest = state.tampinhas - creditedSum;
      if (rest > 0 && state.phase === 'fim')
        reward(uid + ':21bonus', rest, 'pelo fechamento da noite');
    }
    showMenu();
  }
  function runEnd() {
    const won = !!state.victory;
    if (won) { sfx.win(); buzz([60, 60, 140]); } else { sfx.capotou(); buzz(160); }
    render(won ? '🏆 Você fechou o boteco!' : '💤 A noite acabou pra você', '');
    modal(`<h2>${won ? '🏆 Rainha do Fechamento derrotada!' : '💤 Fim da run'}</h2>
      <p>${won ? 'Você venceu todos os frequentadores. O boteco é seu!' : `Você caiu no duelo ${state.opponentIndex + 1} contra ${esc(state.opponent.name)}.`}</p>
      <p>Duelos vencidos: <b>${state.wins}</b> · Tampinhas ganhas: <b>🍾 ${state.tampinhas}</b></p>
      <div class="row"><button class="btn-purple" id="bj-again">Nova run</button>
      <button class="btn-ghost" id="bj-menu">Menu</button></div>`);
    $('#bj-again').onclick = () => { closeModal(); creditDuel(); if (!rewarded) { rewarded = true; const rest = state.tampinhas - creditedSum; if (rest > 0) reward(uid + ':21bonus', rest, 'pelo fechamento da noite'); } start21(); };
    $('#bj-menu').onclick = () => { closeModal(); finishRun(true); };
  }
  route();
}

/* ---------------- SINUCA 3D ---------------- */
let poolCfg = { training: false };
function sinucaSetup() {
  setScreen('sinuca-setup');
  panelShell('🎱 Sinuca', `
    <div class="field"><label>Modo</label>
      <div class="seg">
        <button data-pool="match" class="${!poolCfg.training ? 'on' : ''}">Bola 8 × Seu Nestor</button>
        <button data-pool="training" class="${poolCfg.training ? 'on' : ''}">Treino livre</button>
      </div></div>
    <p class="small">Arraste na tela pra mirar, ajuste a força e o efeito e taca. Vencer a partida rende 🍾 50 tampinhas.</p>
    ${[['table', '🪵 Mesa'], ['cue', '🥢 Taco'], ['felt', '🎱 Feltro']].map(([slot, label]) => `
      <div class="field"><label>${label}</label><div class="seg">
        ${(L.SHOP_ITEMS || []).filter(i => i.slot === slot && save.owned.includes(i.id)).map(i =>
          `<button data-cosmetic="${slot}:${i.id}" class="${save.equipped[slot] === i.id ? 'on' : ''}">${esc(i.name.replace(/^(Mesa|Taco|Feltro) /, ''))}</button>`).join('')}
      </div></div>`).join('')}
    <p class="small">Mais mesas, tacos e feltros na 🛍️ Loja.</p>
    <button class="btn-big btn-blue" id="pool-start" style="justify-content:center"><span class="t">IR PRA MESA</span></button>`);
  hud.querySelectorAll('[data-pool]').forEach(b => b.onclick = () => { poolCfg.training = b.dataset.pool === 'training'; sinucaSetup(); });
  hud.querySelectorAll('[data-cosmetic]').forEach(b => b.onclick = () => {
    const [slot, id] = b.dataset.cosmetic.split(':');
    save.equipped[slot] = id;
    persist(); applyCosmetics(); sinucaSetup();
  });
  $('#pool-start').onclick = () => { sfx.cue(); startSinuca(); };
}

function startSinuca() {
  const token = setScreen('sinuca', false);
  const training = poolCfg.training;
  let state = L.createPoolState({ players: [{ name: save.profile.name || 'Você' }, { name: 'Seu Nestor', isBot: true }] });
  const uid = matchUid();
  let angle = -Math.PI / 2, power = 0.65, shooting = false, finished = false;
  let spin = { a: 0, b: 0 }; // ponto de efeito na branca (lateral, vertical)
  clearTableVisual();
  safe(() => world.setCameraMode('sinuca'));
  safe(() => world.setCameraSettings(save.settings));
  safe(() => world.setPoolCameraMode(save.settings.poolCamera || 'tacada'));
  safe(() => world.seatPoolOpponent(training ? null : 'seu-nestor'));
  const cue = () => state.balls.find(b => b.id === 0);
  const groupLabel = i => {
    const g = state.groups && state.groups[i];
    if (!g) return 'mesa aberta';
    const left = state.balls.filter(b => L.groupOf(b.id) === g && !b.pocketed).length;
    return `${g} · faltam ${left}`;
  };
  const spinLabel = () => {
    const parts = [];
    if (spin.b > 0.08) parts.push('superior (segue)');
    if (spin.b < -0.08) parts.push('inferior (puxa)');
    if (spin.a > 0.08) parts.push('lateral direita');
    if (spin.a < -0.08) parts.push('lateral esquerda');
    return parts.length ? parts.join(' + ') : 'centro';
  };
  function render(banner) {
    if (!alive(token)) return;
    const myTurn = training || state.turn === 0;
    const cueValid = !state.ballInHand || L.validCuePlacement(state.balls, cue().x, cue().y);
    hud.innerHTML = `${topbar()}
      <div class="scoreboard">
        <div class="score-chip ${state.turn === 0 ? 'turn' : ''}"><div class="nm">Você</div>${groupLabel(0)}</div>
        <div class="score-chip ${state.turn === 1 && !training ? 'turn' : ''}"><div class="nm">${training ? 'Treino' : 'Seu Nestor'}</div>${training ? 'sem adversário' : groupLabel(1)}</div>
      </div>
      <div class="banner">${banner}</div>
      <div class="actionbar">
        ${myTurn && !shooting && !finished ? `
          <div class="pool-controls">
            <button id="pool-left" aria-label="Mirar esquerda">◀</button>
            <input type="range" id="pool-power" min="2" max="100" value="${Math.round(power * 100)}" aria-label="Força">
            <button id="pool-right" aria-label="Mirar direita">▶</button>
            <div class="pool-cam-btns">
              <button id="pool-zoom-in" aria-label="Aproximar câmera">🔍+</button>
              <button id="pool-zoom-out" aria-label="Afastar câmera">🔍−</button>
              <button id="pool-cam" aria-label="Trocar câmera">📷</button>
            </div>
            <div class="spin-box">
              <div id="pool-spin" role="slider" aria-label="Efeito na bola branca" title="Toque pra escolher o efeito">
                <div id="pool-spin-dot"></div>
              </div>
              <button id="pool-spin-reset" aria-label="Efeito no centro">centro</button>
            </div>
          </div>
          <div class="hint">Arraste pra mirar · força <span id="pool-power-label">${Math.round(power * 100)}%</span> · efeito <span id="pool-spin-label">${spinLabel()}</span></div>
          ${state.ballInHand ? `<div class="emote-row">
            <button data-move="left">⬅ branca</button><button data-move="right">branca ➡</button>
            <button data-move="up">⬆ branca</button><button data-move="down">branca ⬇</button></div>
            ${cueValid ? '' : '<div class="hint" style="color:#ff9a8a">⚠️ Posição inválida da branca — afaste das outras bolas e das caçapas</div>'}` : ''}
          <button class="shoot-btn btn-red" id="pool-shoot" ${cueValid ? '' : 'disabled'}>🎱 TACAR!</button>
          ${training ? '<button class="btn-ghost" id="pool-reset" style="width:100%;margin-top:8px">Rearmar as bolas</button>' : ''}
        ` : `<div class="hint">${finished ? '' : 'Seu Nestor tá mirando...'}</div>`}
      </div>`;
    bindHome();
    const pw = $('#pool-power');
    if (pw) pw.oninput = () => {
      power = pw.value / 100;
      $('#pool-power-label').textContent = pw.value + '%';
      aim(true);
    };
    const holdRepeat = (el, fn) => {
      if (!el) return;
      let timer = null, delay = null;
      const stop = () => { clearTimeout(delay); clearInterval(timer); timer = delay = null; };
      el.addEventListener('pointerdown', e => {
        e.preventDefault(); fn();
        delay = setTimeout(() => { timer = setInterval(fn, 55); }, 380);
      });
      el.addEventListener('pointerup', stop);
      el.addEventListener('pointerleave', stop);
      el.addEventListener('pointercancel', stop);
    };
    holdRepeat($('#pool-left'), () => { angle -= 0.012; aim(); });
    holdRepeat($('#pool-right'), () => { angle += 0.012; aim(); });
    const zin = $('#pool-zoom-in'), zout = $('#pool-zoom-out'), camb = $('#pool-cam');
    if (zin) zin.onclick = () => { safe(() => world.poolZoom(0.15)); aim(true); };
    if (zout) zout.onclick = () => { safe(() => world.poolZoom(-0.15)); aim(true); };
    if (camb) camb.onclick = () => cycleCamera();
    // seletor de efeito: toque/arrasto no círculo da branca (sem re-render)
    const spinEl = $('#pool-spin'), spinDot = $('#pool-spin-dot');
    const placeDot = () => {
      if (!spinDot) return;
      spinDot.style.left = `${50 + spin.a * 100}%`;
      spinDot.style.top = `${50 - spin.b * 100}%`;
    };
    placeDot();
    if (spinEl) {
      const setFromEvent = e => {
        const r = spinEl.getBoundingClientRect();
        let a = ((e.clientX - r.left) / r.width - 0.5) * 2;
        let b = (0.5 - (e.clientY - r.top) / r.height) * 2;
        a *= 0.5; b *= 0.5;
        const m = Math.hypot(a, b);
        if (m > 0.5) { a *= 0.5 / m; b *= 0.5 / m; }
        spin = { a, b };
        placeDot();
        const lbl = $('#pool-spin-label');
        if (lbl) lbl.textContent = spinLabel();
        aim(true);
      };
      spinEl.addEventListener('pointerdown', e => { e.preventDefault(); setFromEvent(e); });
      spinEl.addEventListener('pointermove', e => { if (e.buttons) setFromEvent(e); });
    }
    const spinReset = $('#pool-spin-reset');
    if (spinReset) spinReset.onclick = () => {
      spin = { a: 0, b: 0 }; placeDot();
      const lbl = $('#pool-spin-label');
      if (lbl) lbl.textContent = spinLabel();
      aim();
    };
    hud.querySelectorAll('[data-move]').forEach(b => b.onclick = () => {
      const c = cue(), d = 14;
      if (b.dataset.move === 'left') c.x -= d;
      if (b.dataset.move === 'right') c.x += d;
      if (b.dataset.move === 'up') c.y -= d;
      if (b.dataset.move === 'down') c.y += d;
      c.x = Math.max(L.RAIL + L.BALL_R, Math.min(L.TABLE_W - L.RAIL - L.BALL_R, c.x));
      c.y = Math.max(L.RAIL + L.BALL_R, Math.min(L.TABLE_H - L.RAIL - L.BALL_R, c.y));
      syncBalls();
      render(banner);
    });
    const sh = $('#pool-shoot');
    if (sh) sh.onclick = () => shoot(angle, power, spin);
    const rs = $('#pool-reset');
    if (rs) rs.onclick = () => { state = L.createPoolState({ players: state.players }); syncBalls(true); render('Bolas rearmadas. Taca!'); };
    aim();
  }
  function syncBalls(setup = false) {
    if (setup) safe(() => world.poolSetup(state.balls));
    else safe(() => world.poolUpdate(state.balls));
  }
  let lastPred = null, lastPredAt = 0, predTimer = null, lastPredKey = '';
  const assists = () => ({
    line: save.settings.aimLine !== false,
    ghost: save.settings.aimGhost !== false,
    target: save.settings.aimTarget !== false,
    rebound: save.settings.aimRebound !== false,
  });
  // Chave da previsão: se ângulo/força/efeito/bolas mudaram, a previsão
  // antiga NÃO é desenhada (era a mira atrasada da v1.3.0) — quem responde
  // no mesmo frame é o guia analítico; o stepper refina em seguida.
  const predKey = () => [angle.toFixed(4), power.toFixed(3),
    spin.a.toFixed(3), spin.b.toFixed(3),
    state.balls.map(b => b.pocketed ? 'x' : `${b.x.toFixed(1)},${b.y.toFixed(1)}`).join(';')].join('|');
  function aim(force = false) {
    if (shooting || finished || (!training && state.turn !== 0)) { safe(() => world.poolHideAim()); return; }
    const now = performance.now();
    const key = predKey();
    // Previsão completa com o mesmo stepper da partida, throttle de 55 ms
    // pra não travar no celular; a linha/fantasma/alvo instantâneos vêm do
    // guia analítico (mesma geometria) e atualizam a cada movimento.
    if (lastPredKey !== key && (!lastPred || now - lastPredAt >= 55)) {
      lastPred = L.predictShot(state.balls, angle, power, spin);
      lastPredAt = now;
      lastPredKey = key;
    } else if (lastPredKey !== key && !predTimer) {
      predTimer = setTimeout(() => { predTimer = null; aim(true); }, 60);
    }
    const guide = L.aimGuide(state.balls, angle);
    const freshPred = lastPredKey === key ? lastPred : null;
    safe(() => world.poolAim(cue(), angle, freshPred, power, spin, assists(), guide));
    safe(() => world.poolAimCamera(cue(), angle));
  }
  // arrastar pra mirar (listeners removidos ao sair da tela)
  let dragX = null, dragY = null;
  const onDown = e => { dragX = e.clientX; dragY = e.clientY; };
  const onMove = e => {
    if (!alive(token)) { cleanupDrag(); return; }
    if (shooting) return;
    // PC: mover o mouse na horizontal sobre a mesa gira a direção da
    // tacada (ajuste fino); arrastar com botão apertado também gira.
    if (dragX == null && e.pointerType === 'mouse' && e.buttons === 0 &&
        e.target === gl && (training || state.turn === 0) && !finished) {
      const camMode = save.settings.poolCamera || 'tacada';
      if (camMode === 'tacada' || camMode === 'terceira' || camMode === 'fixa') {
        const mx = e.movementX || 0;
        if (mx) {
          angle += mx * 0.0016 * (save.settings.aimSens || 1);
          aim();
        }
      }
      return;
    }
    if (dragX == null) return;
    const dx = e.clientX - dragX, dy = e.clientY - dragY;
    dragX = e.clientX; dragY = e.clientY;
    const camMode = save.settings.poolCamera || 'tacada';
    if (camMode === 'livre' || camMode === 'primeira' || camMode === 'superior') {
      safe(() => world.poolOrbit(dx, dy, save.settings));
      if (!training && state.turn !== 0) return;
      aim();
      return;
    }
    if (!training && state.turn !== 0) return;
    angle += dx * 0.0035 * (save.settings.aimSens || 1);
    aim();
  };
  const onUp = () => { dragX = null; dragY = null; };
  gl.addEventListener('pointerdown', onDown);
  gl.addEventListener('pointermove', onMove);
  gl.addEventListener('pointerup', onUp);
  gl.addEventListener('pointercancel', onUp);
  const onWheel = e => {
    if (!alive(token)) return;
    e.preventDefault();
    safe(() => world.poolZoom(e.deltaY < 0 ? 0.12 : -0.12));
    aim(true);
  };
  const onKey = e => {
    if (!alive(token) || shooting || finished) return;
    const fine = e.shiftKey ? 0.002 : 0.012;
    if (e.key === 'ArrowLeft') { angle -= fine; aim(); }
    else if (e.key === 'ArrowRight') { angle += fine; aim(); }
    else if (e.key === '+' || e.key === '=') { safe(() => world.poolZoom(0.12)); aim(true); }
    else if (e.key === '-') { safe(() => world.poolZoom(-0.12)); aim(true); }
    else if (e.key === 'c' || e.key === 'C') cycleCamera();
    else if ((e.key === ' ' || e.key === 'Enter') && (training || state.turn === 0)) {
      e.preventDefault(); shoot(angle, power, spin);
    } else if ('wasdWASD'.includes(e.key)) {
      safe(() => world.poolMove(e.key.toLowerCase(), save.settings));
      aim(true);
    }
  };
  gl.addEventListener('wheel', onWheel, { passive: false });
  window.addEventListener('keydown', onKey);
  const cleanupDrag = () => {
    gl.removeEventListener('pointerdown', onDown);
    gl.removeEventListener('pointermove', onMove);
    gl.removeEventListener('pointerup', onUp);
    gl.removeEventListener('pointercancel', onUp);
    gl.removeEventListener('wheel', onWheel);
    window.removeEventListener('keydown', onKey);
    if (predTimer) { clearTimeout(predTimer); predTimer = null; }
  };
  const CAM_MODES = ['tacada', 'primeira', 'terceira', 'superior', 'livre', 'fixa'];
  const CAM_LABELS = { tacada: 'Câmera de tacada', primeira: 'Primeira pessoa',
    terceira: 'Terceira pessoa', superior: 'Visão superior', livre: 'Câmera livre', fixa: 'Câmera fixa' };
  function cycleCamera() {
    const cur = save.settings.poolCamera || 'tacada';
    const next = CAM_MODES[(CAM_MODES.indexOf(cur) + 1) % CAM_MODES.length];
    save.settings.poolCamera = next;
    persist();
    safe(() => world.setPoolCameraMode(next));
    toast(`📷 ${CAM_LABELS[next]}`);
    aim(true);
  }

  function shoot(a, p, shotSpin) {
    if (shooting || finished) return;
    shooting = true;
    render(training ? 'Tacada!' : state.turn === 0 ? 'Sua tacada...' : 'Tacada do Seu Nestor...');
    // A física só começa no contato visual do taco com a branca.
    safe(() => world.poolCueShoot(a, p, shotSpin, () => {
      if (!alive(token)) { cleanupDrag(); return; }
      sfx.cue((cue().x - 180) / 220); buzz(25);
      const session = L.createShot(state, a, p, { spin: shotSpin, training });
      let last = performance.now();
      let lastHitSfx = 0;
      const step = now => {
        if (!alive(token)) { cleanupDrag(); return; }
        const frameDt = Math.min(0.05, (now - last) / 1000);
        last = now;
        const panOf = (id) => {
          const b = state.balls.find(x => x.id === id);
          return b ? (b.x - 180) / 220 : 0;
        };
        for (const ev of session.advance(frameDt)) {
          if (ev.type === 'hit' && (ev.impact || 0) > 60 && now - lastHitSfx > 45) {
            lastHitSfx = now;
            sfx.ballHit(Math.min(0.55, ev.impact / 1100), panOf(ev.b));
          }
          if (ev.type === 'rail' && (ev.impact || 0) > 120 && now - lastHitSfx > 45) {
            lastHitSfx = now;
            sfx.rail(Math.min(0.35, ev.impact / 1800), panOf(ev.id));
          }
          if (ev.type === 'pocket') { sfx.pocket(panOf(ev.id)); buzz(45); }
        }
        const fastest = Math.max(0, ...state.balls
          .filter(b => !b.pocketed).map(b => Math.hypot(b.vx, b.vy)));
        sfx.rolling(Math.min(1, fastest / 900));
        syncBalls();
        safe(() => world.poolFollowCamera(state.balls));
        if (!session.done) { requestAnimationFrame(step); return; }
        shooting = false;
        sfx.rolling(0);
        spin = { a: 0, b: 0 }; // efeito é por tacada
        settle(session.finish());
      };
      requestAnimationFrame(step);
    }));
  }
  function settle(result) {
    const turnBefore = result.training ? state.turn
      : (result.continueTurn || result.winner !== null ? state.turn : 1 - state.turn);
    if (training) {
      syncBalls();
      render(result.pocketed.length ? `Encaçapou ${result.pocketed.join(', ')}! 🎱`
        : result.scratch ? 'A branca caiu — reposicionada.' : 'Segue o treino!');
      return;
    }
    if (result.winner !== null) {
      finished = true;
      syncBalls(); cleanupDrag();
      const iWon = result.winner === 0;
      recordStat('sinuca', iWon);
      reward(uid + ':sinuca', iWon ? 50 : 12, iWon ? 'pela vitória!' : 'pela partida');
      if (iWon) { sfx.win(); buzz([60, 60, 120]); } else sfx.lose();
      render(iWon ? '🏆 Você venceu a sinuca!' : 'Seu Nestor levou essa 🎱');
      modal(`<h2>${iWon ? '🏆 Vitória na sinuca!' : '🎱 Seu Nestor venceu'}</h2>
        <p>${result.eightDown ? (iWon ? 'Bola 8 no bolso, do jeito certo!' : 'A bola 8 decidiu a partida.') : ''}</p>
        <div class="row"><button class="btn-blue" id="pool-rematch">Revanche</button>
        <button class="btn-ghost" id="pool-menu">Menu</button></div>`);
      $('#pool-rematch').onclick = () => { closeModal(); startSinuca(); };
      $('#pool-menu').onclick = () => { closeModal(); showMenu(); };
      return;
    }
    syncBalls();
    const msg = result.foul
      ? `Falta: ${esc(result.reason)} — bola na mão ${state.turn === 0 ? 'sua' : 'do Seu Nestor'}.`
      : result.pocketed.length
        ? `${turnBefore === 0 ? 'Você encaçapou' : 'Seu Nestor encaçapou'} ${result.pocketed.join(', ')}${result.continueTurn ? ' e continua!' : ''}`
        : state.turn === 0 ? 'Sua vez. Mira e taca!' : 'Vez do Seu Nestor.';
    render(msg);
    if (state.turn === 1) botTurn();
  }
  function botTurn() {
    later(() => {
      if (!alive(token) || finished) return;
      // bola na mão do bot: reposiciona válido antes de mirar
      if (state.ballInHand) {
        const pos = L.findCuePlacement(state.balls, cue().x, cue().y);
        cue().x = pos.x; cue().y = pos.y; cue().pocketed = false;
        syncBalls();
      }
      const aimBot = L.botAim(state, 0.55, Math.random);
      // bot mira visível (previsão + taco + presença) antes de tacar
      const pred = L.predictShot(state.balls, aimBot.angle, aimBot.power, null);
      const guide = L.aimGuide(state.balls, aimBot.angle);
      safe(() => world.poolAim(cue(), aimBot.angle, pred, aimBot.power, null, assists(), guide));
      safe(() => world.poolAimCamera(cue(), aimBot.angle));
      safe(() => world.animatePoolOpponent('tacar'));
      later(() => {
        if (!alive(token) || finished) return;
        shoot(aimBot.angle, aimBot.power, null);
      }, 750);
    }, 650);
  }
  syncBalls(true);
  render(training ? 'Treino livre: mira, escolhe o efeito e taca!' : 'Saída sua! Arraste pra mirar e taca forte!');
}

/* ---------------- ONLINE (Capote por código de sala) ---------------- */
function onlineSetup() {
  setScreen('online-setup');
  const savedAddr = (() => { try { return localStorage.getItem('capotou_server') || ''; } catch (e) { return ''; } })();
  const defaultAddr = /^https?:$/.test(location.protocol)
    ? `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}`
    : 'ws://localhost:8790';
  const initialAddr = (!savedAddr || savedAddr === 'ws://localhost:8790') ? defaultAddr : savedAddr;
  const savedRoom = (() => { try { return JSON.parse(localStorage.getItem('capotou_room') || 'null'); } catch (e) { return null; } })();
  panelShell('🌐 Online com amigos', `
    <p>O <b>servidor oficial já está no ar</b> neste endereço. Você cria a sala e manda o <b>código de 4 caracteres</b> pros amigos entrarem pelo mesmo link. Bots completam a mesa.</p>
    <div class="field"><label>Endereço do servidor</label>
      <input type="text" id="on-addr" value="${esc(initialAddr)}" placeholder="${esc(defaultAddr)}"></div>
    <div class="field"><label>Seu nome</label>
      <input type="text" id="on-name" maxlength="16" value="${esc(save.profile.name || 'Você')}"></div>
    <div class="field"><label>Assentos na mesa</label>
      <div class="seg">${[4, 5, 6].map(n => `<button data-seats="${n}" class="${n === 4 ? 'on' : ''}">${n}</button>`).join('')}</div></div>
    <button class="btn-big btn-gold" id="on-create" style="justify-content:center"><span class="t" style="font-size:19px">CRIAR SALA</span></button>
    <div class="field"><label>Ou entre com o código do amigo</label>
      <input type="text" id="on-code" maxlength="4" placeholder="K7PX" style="text-transform:uppercase"></div>
    <button class="btn-big btn-green" id="on-join" style="justify-content:center"><span class="t" style="font-size:19px">ENTRAR NA SALA</span></button>
    ${savedRoom ? `<button class="btn-big btn-ghost" id="on-reconnect" style="justify-content:center"><span class="t" style="font-size:17px">↩ Voltar pra sala ${esc(savedRoom.code)}</span></button>` : ''}
    <p class="small">O endereço acima já vem preenchido com o servidor oficial. Só troque se for usar um servidor próprio.</p>`);
  let seats = 4;
  hud.querySelectorAll('[data-seats]').forEach(b => b.onclick = () => {
    seats = +b.dataset.seats;
    hud.querySelectorAll('[data-seats]').forEach(x => x.classList.toggle('on', x === b));
  });
  const addr = () => $('#on-addr').value.trim();
  const name = () => $('#on-name').value.trim() || 'Você';
  $('#on-create').onclick = () => connectOnline(addr(), { type: 'create', name: name(), seats, specials: true });
  $('#on-join').onclick = () => {
    const code = $('#on-code').value.trim().toUpperCase();
    if (code.length !== 4) { toast('Código tem 4 caracteres'); return; }
    connectOnline(addr(), { type: 'join', code, name: name() });
  };
  const rec = $('#on-reconnect');
  if (rec) rec.onclick = () => connectOnline(addr(), { type: 'reconnect', code: savedRoom.code, token: savedRoom.token });
}

function connectOnline(address, firstMsg) {
  const token = setScreen('online', true);
  try { localStorage.setItem('capotou_server', address); } catch (e) {}
  hud.innerHTML = `${topbar()}<div class="banner">Conectando em ${esc(address)}...</div>`;
  bindHome();
  let ws;
  try { ws = new WebSocket(address); }
  catch (e) { toast('Endereço inválido'); onlineSetup(); return; }
  let me = null, lobby = null, gameState = null, seated = false, rewarded = false;
  const uid = matchUid();
  const send = obj => { if (ws.readyState === 1) ws.send(JSON.stringify(obj)); };
  const seatOf = pid => (gameState ? gameState.players.findIndex(p => p.id === pid) : -1) -
    (gameState ? gameState.players.findIndex(p => p.id === me) : 0) - (0); // ajustado abaixo
  function seatIndex(pid) {
    if (!gameState) return 0;
    const order = gameState.players.map(p => p.id);
    const myIdx = order.indexOf(me);
    const idx = order.indexOf(pid);
    if (idx === myIdx) return -1;
    // assentos dos outros na ordem a partir de você
    const others = order.filter(id => id !== me);
    return others.indexOf(pid);
  }
  function seatTable() {
    if (!gameState || seated) return;
    seated = true;
    const others = gameState.players.filter(p => p.id !== me);
    const ids = others.map((p, i) => {
      const byName = CAST.find(c => p.name && p.name.startsWith(c.name.split(' ')[0]));
      return (byName || CAST[i % CAST.length]).id;
    });
    safe(() => world.setCameraMode('mesa'));
    safe(() => world.seatPlayers(ids));
  }
  function renderLobby() {
    if (!alive(token) || !lobby) return;
    const isHost = lobby.hostId === me;
    panelShell(`🌐 Sala ${esc(lobby.code)}`, `
      <p>Manda esse código pros amigos: <b style="font-size:26px;letter-spacing:3px">${esc(lobby.code)}</b></p>
      ${lobby.players.map(p => `<div class="rank-line"><span>${p.isBot ? '🤖' : '🧑'} ${esc(p.name)}${p.host ? ' 👑' : ''}${p.id === me ? ' (você)' : ''}</span>
        <span>${p.connected === false ? 'ausente' : 'na mesa'}</span></div>`).join('')}
      <p class="small">${lobby.players.length}/${lobby.seats} na sala · bots completam o resto ao iniciar.</p>
      ${isHost ? '<button class="btn-big btn-green" id="on-start" style="justify-content:center"><span class="t">INICIAR PARTIDA</span></button>'
               : '<p class="center">Esperando o anfitrião iniciar...</p>'}
      <button class="btn-big btn-ghost" id="on-leave" style="justify-content:center"><span class="t" style="font-size:16px">Sair da sala</span></button>`);
    const st = $('#on-start');
    if (st) st.onclick = () => { sfx.deal(); send({ type: 'start' }); };
    $('#on-leave').onclick = () => { send({ type: 'leave' }); ws.close(); showMenu(); };
  }
  function renderGame(banner) {
    if (!alive(token) || !gameState) return;
    seatTable();
    const st = gameState;
    const myTurn = st.turn === me;
    const myPlayer = st.players.find(p => p.id === me);
    let action = '';
    if (st.phase === 'apostas' && myTurn) {
      action = `<div class="hint">Sua aposta${st.forbiddenBet != null ? ` (não pode ser ${st.forbiddenBet})` : ''}:</div>
        <div class="bet-row">${Array.from({ length: st.handSize + 1 }, (_, n) =>
          `<button data-onbet="${n}" ${n === st.forbiddenBet ? 'disabled' : ''}>${n}</button>`).join('')}</div>`;
    } else if (st.phase === 'jogo' && myTurn) {
      action = `<div class="hint">👆 Sua vez — toque numa carta</div>${handFallbackHtml(myPlayer.hand || [])}`;
    } else if (st.phase === 'fimMao') {
      action = `<div class="hint">Fim da mão — próxima já vem...</div>`;
    } else if (st.phase === 'fimPartida') {
      const winner = st.players.find(p => p.id === st.winnerId);
      action = `<div class="hint">🏆 ${esc(winner ? winner.name : '')} venceu a mesa!</div>
        ${st.hostId === me ? '<div class="bet-row"><button id="on-rematch" style="font-size:16px;min-width:150px">Revanche</button></div>' : '<div class="hint">Esperando revanche do anfitrião...</div>'}`;
    }
    hud.innerHTML = `${topbar()}
      ${scoreboardHtml(st.players, st.turn, p =>
        `Aposta ${p.bet ?? '—'} · Feitas ${p.made || 0}${p.absent ? ' · ausente' : ''}<br><span class="doses">${'🥃'.repeat(Math.min(4, p.doses || 0))}</span>`)}
      <div class="banner">${banner || (myTurn ? 'Sua vez!' : st.phase === 'fimPartida' ? 'Fim de partida' : 'Esperando a mesa...')}</div>
      <div class="actionbar">${action}${emoteRowHtml()}</div>`;
    bindHome();
    bindEmotes(key => send({ type: 'emote', emote: key }));
    hud.querySelectorAll('[data-onbet]').forEach(b => b.onclick = () => { sfx.chip(); send({ type: 'bet', bet: +b.dataset.onbet }); });
    bindHandFallback(cardId => send({ type: 'play', cardId }));
    const rm = $('#on-rematch');
    if (rm) rm.onclick = () => send({ type: 'rematch' });
    // visual 3D
    safe(() => world.setVira(st.vira));
    safe(() => world.clearTableCards());
    (st.trick || []).forEach(t => safe(() => world.playCardToTable(seatIndex(t.pid), t.card)));
    if (myPlayer) safe(() => world.dealHand(myPlayer.hand || [], {
      onTap: cardId => { if (gameState && gameState.turn === me && gameState.phase === 'jogo') send({ type: 'play', cardId }); },
    }));
    st.players.forEach(p => safe(() => world.setDoses(seatIndex(p.id), p.doses || 0)));
  }
  ws.onopen = () => send(firstMsg);
  ws.onerror = () => { if (alive(token)) { toast('Não conectou — o servidor está rodando nesse endereço?', 4200); } };
  ws.onclose = () => {
    if (alive(token) && screen.name === 'online') {
      toast('Conexão com o servidor caiu. Dá pra reconectar pela tela Online.', 4200);
    }
  };
  ws.onmessage = ev => {
    if (!alive(token)) { try { ws.close(); } catch (e) {} return; }
    let msg; try { msg = JSON.parse(ev.data); } catch (e) { return; }
    if (msg.type === 'welcome') {
      me = msg.playerId;
      try { localStorage.setItem('capotou_room', JSON.stringify({ code: msg.code, token: msg.token })); } catch (e) {}
      toast(`Você entrou na sala ${msg.code} 🎉`);
    } else if (msg.type === 'lobby') {
      lobby = msg;
      if (!gameState) renderLobby();
    } else if (msg.type === 'state') {
      gameState = msg.state;
      renderGame();
      if (gameState.phase === 'fimPartida' && !rewarded) {
        rewarded = true;
        const iWon = gameState.winnerId === me;
        // Id estável da partida vindo do servidor: reconectar não repaga
        // nem soma estatística de novo; revanche tem id novo e paga.
        const granted = reward('online:' + (gameState.matchId || uid),
          iWon ? 60 : 15, iWon ? 'pela vitória online!' : 'pela partida online');
        if (granted > 0) recordStat('capote', iWon);
        if (iWon) sfx.win();
      }
      if (gameState.phase === 'apostas' && gameState.handNumber === 1) rewarded = false;
    } else if (msg.type === 'event') {
      for (const e of msg.events || []) {
        if (e.type === 'play') sfx.card();
        if (e.type === 'trickWin') {
          const w = gameState?.players.find(p => p.id === e.pid);
          if (w) toast(`Vaza de ${w.name}!`);
        }
        if (e.type === 'capotou') { sfx.capotou(); const p = gameState?.players.find(x => x.id === e.pid); if (p) toast(`💤 ${p.name} capotou!`); }
        if (e.type === 'viraTrocou') toast('✨ O vira trocou!');
      }
    } else if (msg.type === 'emote') {
      if (msg.playerId !== me) {
        toast(`${msg.name}: ${msg.emote}`);
        safe(() => world.speech(seatIndex(msg.playerId), msg.emote));
      }
      sfx.emote();
    } else if (msg.type === 'error') {
      toast(msg.message || 'Erro no servidor');
      if (msg.code === 'room_not_found' || msg.code === 'bad_token') onlineSetup();
    }
  };
}

/* ---------------- BOOT ---------------- */
showMenu();
window.__capotou = {
  world, get save() { return save; }, get screen() { return screen.name; },
  setScenario: name => { save.equipped.scenario = name === 'praia' ? 'cenario-praia' : 'cenario-boteco'; persist(); applyCosmetics(); },
  showMenu,
};
