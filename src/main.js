import './ui.css';
import { BotecoWorld } from './three/world.js';
import { CAST, EMOTES, EMOTE_PACKS } from './three/cast.js';
import * as L from './logic/index.js';
import { sfx, setAudioPrefs, unlockAudio, vibrate } from './audio.js';
import { THIRD_PARTY_CREDITS } from './credits.js';
import { icon, kitToggle, kitCheckbox, kitRadio, kitBar } from './ui-icons.js';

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
const TOAST_ICONS = { cyan: 'sparkles', green: 'cap', red: 'alert', yellow: 'trophy', pink: 'emote', camera: 'camera' };
function toast(msg, ms = 2600, kind = 'cyan') {
  const t = $('#toast');
  t.className = kind === 'camera' ? '' : `toast-${kind}`;
  t.innerHTML = `${icon(TOAST_ICONS[kind] || 'sparkles')}<span>${esc(msg)}</span>`;
  t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, ms);
}
/* Balão da carta especial (v1.11.0, pedido do Daniel): nome + o que ela
   faz, ancorado na carta (mão, mesa ou botão do fallback). Hover mostra,
   sair esconde; seleção/toque prende o balão até jogar ou tocar fora. */
let tipState = null; // {card, anchor:{kind:'card'|'el', id?, el?}, pinned, hint}
let tipRaf = 0;
// Especial selecionada (1º toque lê o balão, 2º joga) — Capote local e
// online compartilham; tocar no vazio ou jogar limpa.
let selectedSpecialId = null;
function clearSpecialSelection() {
  selectedSpecialId = null;
  safe(() => world.setSelected(null));
  hideCardTip(true);
  hud.querySelectorAll('.hand-fallback button.selected').forEach(b => b.classList.remove('selected'));
}
const specialInfo = card => (card && card.special)
  ? (L.SPECIALS || []).find(s => s.key === card.special) || null : null;
function tipEl() {
  let el = $('#card-tip');
  if (!el) {
    el = document.createElement('div');
    el.id = 'card-tip';
    el.hidden = true;
    el.setAttribute('role', 'tooltip');
    document.body.appendChild(el);
  }
  return el;
}
function placeCardTip(x, y) {
  const el = tipEl();
  const w = el.offsetWidth, h = el.offsetHeight;
  const left = Math.max(8, Math.min(x - w / 2, innerWidth - w - 8));
  let top = y - h - 20;
  let below = false;
  if (top < 64) { top = y + 24; below = true; }
  el.style.left = left + 'px';
  el.style.top = top + 'px';
  el.classList.toggle('below', below);
  el.style.setProperty('--tip-arrow-x', Math.max(18, Math.min(x - left, w - 18)) + 'px');
}
function tipAnchorPos() {
  if (!tipState) return null;
  const a = tipState.anchor;
  if (a.kind === 'el') {
    if (!a.el || !a.el.isConnected) return null;
    const r = a.el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top };
  }
  const p = safe(() => world.cardScreenPos(a.id));
  return p || null;
}
function tipFollow() {
  tipRaf = 0;
  if (!tipState) return;
  const p = tipAnchorPos();
  if (p) placeCardTip(p.x, p.y);
  tipRaf = requestAnimationFrame(tipFollow);
}
function showCardTip(card, anchor, { pinned = false, hint = '' } = {}) {
  const info = specialInfo(card);
  if (!info) return;
  // hover não rebaixa balão preso da mesma carta (toque gera mouseenter
  // sintético depois do clique e o mouseleave apagaria a seleção lida)
  if (!pinned && tipState && tipState.pinned && tipState.card.id === card.id) return;
  tipState = { card, anchor, pinned, hint };
  const el = tipEl();
  el.innerHTML = `<b>${icon('sparkles')} ${esc(info.name)}</b><span>${esc(info.desc)}</span>${hint ? `<em>${esc(hint)}</em>` : ''}`;
  el.hidden = false;
  const p = tipAnchorPos();
  if (p) placeCardTip(p.x, p.y);
  if (!tipRaf) tipRaf = requestAnimationFrame(tipFollow);
}
function hideCardTip(force = false) {
  if (tipState && tipState.pinned && !force) return;
  tipState = null;
  const el = $('#card-tip');
  if (el) el.hidden = true;
  if (tipRaf) { cancelAnimationFrame(tipRaf); tipRaf = 0; }
}
safe(() => {
  world.onCardHover = info => {
    if (info && specialInfo(info.card)) {
      showCardTip(info.card, { kind: 'card', id: info.id },
        { hint: info.zone === 'hand' ? '1º toque lê · 2º toque joga' : '' });
    } else if (tipState && tipState.pinned) {
      showCardTip(tipState.card, tipState.anchor, { pinned: true, hint: tipState.hint });
    } else {
      hideCardTip();
    }
  };
  world.onTableCardTap = (card) => {
    if (card && specialInfo(card)) {
      showCardTip(card, { kind: 'card', id: card.id }, { pinned: true });
    } else if (!card) {
      clearSpecialSelection();
    }
  };
});
function modal(html, accent = 'cyan') {
  $('#modal-root').innerHTML = `<div class="modal-back"><div class="modal modal-${accent}">${html}</div></div>`;
}
/* Marcadores de dose/vida: ícone cheio × contorno (nunca só cor). */
const dosesHtml = (n, max = 4) => `<span class="doses" aria-label="${n} de ${max} doses">${Array.from({ length: max }, (_, i) => icon('cup', i < n ? 'full' : '')).join('')}</span>`;
const livesHtml = (n, max = 3) => `<span class="lives" aria-label="${n} vidas">${Array.from({ length: max }, (_, i) => icon('heart', i < n ? 'full' : '')).join('')}</span>`;
function closeModal() { $('#modal-root').innerHTML = ''; }
function buzz(p = 30) { vibrate(p, save.settings.vibrate); }

function topbar(extra = '') {
  return `<div class="topbar">
    <button class="icon-btn" id="btn-home" aria-label="Menu">${icon('home')}</button>
    <div style="display:flex;gap:8px;align-items:center">${extra}
      <span class="pill" id="pill-tampinhas">${icon('cap')}<span>${save.tampinhas}</span></span>
    </div></div>`;
}
function bindHome() { const b = $('#btn-home'); if (b) b.onclick = () => { sfx.click(); showMenu(); }; }
function refreshTampinhas() { const p = $('#pill-tampinhas'); if (p) p.innerHTML = `${icon('cap')}<span>${save.tampinhas}</span>`; }

function reward(id, amount, label) {
  const r = L.claimReward(save, id, amount);
  if (r && r.save) save = r.save;
  const granted = r && r.granted ? r.amount : 0;
  if (granted > 0) { persist(); refreshTampinhas(); toast(`+${granted} tampinhas ${label || ''}`, 2600, 'green'); sfx.chip(); }
  checkAch();
  return granted;
}
function checkAch() {
  const news = safe(() => L.checkAchievements(save)) || [];
  persist();
  news.forEach((id, i) => {
    const a = (L.ACHIEVEMENTS || []).find(x => x.id === id);
    setTimeout(() => toast(`Conquista: ${a ? a.name : id} (+${a ? a.reward : 0} tampinhas)`, 3400, 'yellow'), i * 3600);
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
  safe(() => world.setTableZoom(false));
  clearSpecialSelection();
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
        <div class="over">${icon('beer')} BOTECO MOBILE 3D ${icon('beer')}</div>
        <h1>CAPOTOU!</h1>
        <div class="sub">Cartas, truco, 21 e sinuca — arraste pra olhar o boteco</div>
      </div>
      <button class="btn-big btn-green" id="m-capote"><span class="mode-ic">${icon('card')}</span><span><span class="t">CAPOTE</span><div class="s">Aposte as vazas, não capote · 4–6 na mesa</div></span></button>
      <button class="btn-big btn-red" id="m-truco"><span class="mode-ic">${icon('flame')}</span><span><span class="t">TRUCO</span><div class="s">Paulista e mineiro · 1×1 e 2×2</div></span></button>
      <div class="menu-grid" style="margin-bottom:10px">
        <button class="btn-purple" id="m-21" style="padding:15px 6px;font-size:16px;white-space:nowrap"><span>${icon('spade')} 21 DO BOTECO</span><span class="s">Duelos e itens</span></button>
        <button class="btn-blue" id="m-sinuca" style="padding:15px 6px;font-size:16px;white-space:nowrap"><span>${icon('ball8')} SINUCA</span><span class="s">Bola 8 em 3D</span></button>
      </div>
      <button class="btn-big btn-gold" id="m-online"><span class="mode-ic">${icon('globe')}</span><span><span class="t" style="font-size:19px">ONLINE COM AMIGOS</span><div class="s">Sala por código · servidor oficial</div></span></button>
      <div class="menu-grid menu-sec">
        <button class="nc-purple" id="m-shop">${icon('shop')} Loja</button>
        <button class="nc-cyan" id="m-profile">${icon('profile')} ${esc(save.profile.name || 'Perfil')}</button>
        <button class="nc-yellow" id="m-ach">${icon('trophy')} Conquistas</button>
        <button class="nc-cyan" id="m-help">${icon('book')} Como jogar</button>
        <button class="nc-purple" id="m-credits">${icon('scroll')} Créditos</button>
      </div>
      <p class="menu-foot">${total ? `${total} partida(s) jogadas · ${icon('cap')} ${save.tampinhas} tampinhas` : 'Bora estrear a mesa!'} · Ajustes na engrenagem</p>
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
  $('#m-credits').onclick = () => { sfx.click(); showCredits(); };
  const gear = document.createElement('button');
  gear.className = 'icon-btn nc-cyan'; gear.innerHTML = icon('gear'); gear.setAttribute('aria-label', 'Ajustes'); gear.style.cssText = 'position:absolute;top:calc(env(safe-area-inset-top,0px) + 10px);right:118px';
  gear.onclick = () => { sfx.click(); showSettings(); };
  hud.appendChild(gear);
}

function panelShell(title, bodyHtml, accent = 'cyan') {
  hud.innerHTML = `${topbar()}<div class="panel panel-${accent}">
    <div class="close-row"><h2>${title}</h2><button class="icon-btn" id="p-close" aria-label="Fechar">${icon('close')}</button></div>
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
const SHOP_ICONS = { cardBack: 'card', felt: 'felt', table: 'table', cue: 'cue', scenario: 'scenario', emotePack: 'emote' };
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
  const SLOT_TITLES = { cardBack: `${icon('card')} Versos de carta`, felt: `${icon('felt')} Feltros`, table: `${icon('table')} Mesas de sinuca`, cue: `${icon('cue')} Tacos`, scenario: `${icon('scenario')} Cenários`, emotePack: `${icon('emote')} Emotes` };
  const grouped = Object.keys(SLOT_TITLES).map(slot => {
    const slotItems = items.filter(it => equipSlot(itemKind(it)) === slot);
    if (!slotItems.length) return '';
    return `<h3>${SLOT_TITLES[slot]}</h3><div class="shop-grid">${slotItems.map(it => {
      const id = itemId(it), owned = save.owned.includes(id) || itemPrice(it) === 0;
      const slot = equipSlot(itemKind(it));
      const equipped = save.equipped[slot] === id;
      const afford = owned || save.tampinhas >= itemPrice(it);
      return `<div class="shop-item ${equipped ? 'equipped' : ''}">
        <div class="swatch" style="background:${esc(it.color || SHOP_COLORS[id] || '#5a3a1a')}">${icon(SHOP_ICONS[equipSlot(itemKind(it))] || 'star')}</div>
        <b>${esc(it.name)}</b><div class="small">${esc(it.desc || '')}</div>
        <button data-buy="${esc(id)}" class="${equipped ? 'equipped-btn' : owned ? 'use' : afford ? 'buy' : 'cant'}" ${equipped ? 'disabled' : ''}>${equipped ? `${icon('check')} Em uso` : owned ? `${icon('play')} Usar` : afford ? `${icon('cap')} ${itemPrice(it)}` : `${icon('lock')} ${itemPrice(it)}`}</button>
      </div>`;
    }).join('')}</div>`;
  }).join('');
  panelShell(`${icon('shop')} Loja do Boteco`, `
    <p>Tudo cosmético, sem vantagem no jogo. Você tem <b>${icon('cap')} ${save.tampinhas} tampinhas</b> — ganha jogando qualquer modo.</p>
    ${grouped}`, 'purple');
  hud.querySelectorAll('[data-buy]').forEach(btn => btn.onclick = () => {
    const it = items.find(x => itemId(x) === btn.dataset.buy);
    if (!it) return;
    const id = itemId(it);
    if (!save.owned.includes(id) && itemPrice(it) > 0) {
      const r = L.buyItem(save, id);
      if (!r || !r.ok) { toast(r?.error || 'Tampinhas insuficientes', 2600, 'red'); return; }
      if (r.save) save = r.save;
      sfx.chip(); toast(`Comprou ${it.name}!`, 2600, 'green');
    }
    save.equipped[equipSlot(itemKind(it))] = id;
    persist(); applyCosmetics(); checkAch(); showShop();
  });
}
function showProfile() {
  setScreen('profile');
  const colors = ['#d99a26', '#159a5c', '#2470c9', '#c93a4b', '#7b4bc9', '#e8e3d8'];
  panelShell(`${icon('profile')} Seu perfil`, `
    <div class="field"><label>${icon('profile')} Nome na mesa</label>
      <input type="text" id="pf-name" maxlength="16" value="${esc(save.profile.name || '')}" placeholder="Seu apelido"></div>
    <div class="field"><label>${icon('sparkles')} Cor do seu avatar</label>
      <div class="seg">${colors.map(c => `<button data-color="${c}" class="swatch-btn" aria-label="Cor ${c}" style="background:${c};height:48px;border-color:rgba(239,254,255,.5);${save.profile.avatarColor === c ? 'outline:3px solid var(--yellow);outline-offset:2px' : ''}">${save.profile.avatarColor === c ? icon('check') : ''}</button>`).join('')}</div></div>
    <h3>${icon('trophy')} Suas estatísticas</h3>
    ${[['capote', 'card', 'Capote', 'var(--green)'], ['truco', 'flame', 'Truco', 'var(--red)'], ['vinteum', 'spade', '21 do Boteco', 'var(--purple)'], ['sinuca', 'ball8', 'Sinuca', 'var(--cyan)']].map(([k, ic, label, cor]) => {
      const s = save.stats[k] || { matches: 0, wins: 0 };
      const pct = s.matches ? Math.round(s.wins / s.matches * 100) : 0;
      return `<div class="rank-line"><span class="who">${icon(ic)} ${label}</span><span>${s.wins} vitória(s) em ${s.matches}</span></div>
        <div style="color:${cor}">${kitBar(pct)}</div>`;
    }).join('')}
    <p class="small">${icon('cap')} Tampinhas: ${save.tampinhas} · Itens na coleção: ${save.owned.length}</p>`);
  $('#pf-name').onchange = e => { save.profile.name = e.target.value.trim() || 'Você'; persist(); toast('Nome salvo!', 2600, 'green'); };
  hud.querySelectorAll('[data-color]').forEach(b => b.onclick = () => { save.profile.avatarColor = b.dataset.color; persist(); showProfile(); });
}
function showAchievements() {
  setScreen('ach');
  const list = L.ACHIEVEMENTS || [];
  panelShell(`${icon('trophy')} Conquistas`, list.length ? list.map(a => {
    const id = a.id || a.key;
    const done = !!(save.achievements && save.achievements[id]);
    return `<div class="ach ${done ? 'done' : ''}"><span class="medal">${icon('medal')}</span>
      <span><b>${esc(a.name || a.title)}</b><div class="small">${esc(a.desc || '')} · <span class="reward">${icon('cap')} ${a.reward || 0}</span>${done ? ' · desbloqueada' : ' · pendente'}</div></span>${kitCheckbox(done)}</div>`;
  }).join('') : '<p>Sem conquistas cadastradas.</p>', 'yellow');
}
function showSettings() {
  setScreen('settings');
  const s = save.settings;
  const seg = (key, opts, current) => `<div class="seg">${opts.map(([v, label]) =>
    `<button data-set="${key}" data-val="${v}" class="${String(current) === String(v) ? 'on' : ''}">${label}</button>`).join('')}</div>`;
  const sw = (key, label) => `<div class="switch-row"><span>${label}</span>
    <button data-toggle="${key}" class="${s[key] ? 'is-on' : ''}" aria-pressed="${!!s[key]}">${kitToggle(!!s[key])}<span>${s[key] ? 'Ligado' : 'Desligado'}</span></button></div>`;
  const vol = (key, label) => `<div class="field"><label>${label}: <span id="vol-${key}">${Math.round((s[key] ?? 0) * 100)}%</span></label>
    <input type="range" data-vol="${key}" min="0" max="100" value="${Math.round((s[key] ?? 0) * 100)}" style="--fill:${Math.round((s[key] ?? 0) * 100)}%"></div>`;
  const scenarioNow = L.equippedValue(save, 'scenario');
  panelShell(`${icon('gear')} Ajustes`, `
    <div class="field"><label>${icon('sparkles')} Qualidade gráfica (celular: Automática ou Média)</label>
      ${seg('quality', [['baixa', 'Baixa'], ['media', 'Média'], ['alta', 'Alta'], ['auto', 'Auto']], s.quality)}</div>
    ${sw('sound', `${icon('sound')} Efeitos sonoros`)}
    ${vol('volFx', `${icon('sound')} Volume dos efeitos`)}
    ${sw('music', `${icon('music')} Som ambiente do boteco`)}
    ${vol('volAmb', `${icon('music')} Volume do ambiente`)}
    ${sw('vibrate', `${icon('vibrate')} Vibração`)}
    <div class="field"><label>${icon('camera')} Sensibilidade da câmera</label>
      ${seg('cameraSens', [[0.6, 'Suave'], [1, 'Normal'], [1.6, 'Rápida']], s.cameraSens)}</div>
    <div class="field"><label>${icon('scenario')} Cenário (da loja)</label>
      ${seg('scenarioSel', [['boteco', `${icon('beer')} Boteco`], ['praia', `${icon('scenario')} Praia`], ['festa', `${icon('flag')} Festa Junina`]], scenarioNow)}
      <p class="small">Cenários novos são cosméticos da loja — equipar aqui usa o que você já tem.</p></div>
    <h3>${icon('ball8')} Sinuca</h3>
    <div class="field"><label>${icon('camera')} Câmera da sinuca</label>
      <div class="seg">${[['tacada', 'Tacada'], ['primeira', '1ª pessoa'], ['terceira', '3ª pessoa'], ['superior', 'Superior'], ['livre', 'Livre'], ['fixa', 'Fixa']].map(([v, label]) =>
        `<button data-set="poolCamera" data-val="${v}" class="${s.poolCamera === v ? 'on' : ''}">${kitRadio(s.poolCamera === v)}${label}</button>`).join('')}</div></div>
    <div class="field"><label>${icon('eye')} Campo de visão (FOV)</label>
      ${seg('camFov', [[58, 'Estreito'], [66, 'Natural'], [76, 'Aberto']], s.camFov)}</div>
    <div class="field"><label>${icon('arrowU')} Altura da câmera</label>
      ${seg('camHeight', [[0.85, 'Baixa'], [1, 'Normal'], [1.2, 'Alta']], s.camHeight)}</div>
    <div class="field"><label>${icon('zoomOut')} Distância da câmera</label>
      ${seg('camDist', [[0.8, 'Perto'], [1, 'Normal'], [1.3, 'Longe']], s.camDist)}</div>
    <div class="field"><label>${icon('refresh')} Velocidade de transição</label>
      ${seg('camSpeed', [[0.6, 'Suave'], [1, 'Normal'], [1.6, 'Rápida']], s.camSpeed)}</div>
    ${sw('invertY', `${icon('arrowD')} Inverter vertical da câmera`)}
    ${sw('stabilize', `${icon('target')} Estabilização da câmera`)}
    <div class="field"><label>${icon('target')} Sensibilidade da mira (arrasto/mouse)</label>
      ${seg('aimSens', [[0.6, 'Suave'], [1, 'Normal'], [1.6, 'Rápida']], s.aimSens)}</div>
    <div class="field"><label>${icon('lock')} Tacada no PC (Ctrl + mouse): sensibilidade da força</label>
      ${seg('shotSens', [[0.7, 'Suave'], [1, 'Normal'], [1.45, 'Rápida']], s.shotSens ?? 1)}
      <p class="small">Segure <b>Ctrl</b> pra travar a mira, arraste o mouse pra trás pra recuar o taco e avance pra frente pra tacar — a velocidade do avanço decide a força. Soltar o Ctrl ou apertar Esc cancela. Arrastando o mouse na mesa (mirar/girar a câmera) ou no Ctrl, o ponteiro some e o giro não trava na borda da tela; soltou, o cursor volta.</p></div>
    <div class="field"><label>${icon('cue')} Barra de força (celular): lado</label>
      ${seg('shotBarSide', [['direita', 'Direita (destro)'], ['esquerda', 'Esquerda (canhoto)']], s.shotBarSide || 'direita')}</div>
    <div class="field"><label>${icon('cue')} Barra de força: sensibilidade da puxada</label>
      ${seg('barSens', [[0.7, 'Suave'], [1, 'Normal'], [1.45, 'Rápida']], s.barSens ?? 1)}
      <p class="small">Toque na barra lateral e puxe pra baixo pra carregar a força; solte pra tacar. Voltar o dedo ao topo antes de soltar cancela.</p></div>
    ${sw('aimLine', `${icon('target')} Linha da branca`)}
    ${sw('aimGhost', `${icon('ball8')} Bola fantasma`)}
    ${sw('aimTarget', `${icon('arrowR')} Direção da bola alvo`)}
    ${sw('aimRebound', `${icon('refresh')} Trajetória após colisão e rebotes`)}`);
  hud.querySelectorAll('[data-set]').forEach(b => b.onclick = () => {
    const k = b.dataset.set; let v = b.dataset.val;
    if (['cameraSens', 'aimSens', 'shotSens', 'barSens', 'camFov', 'camHeight', 'camDist', 'camSpeed'].includes(k)) v = parseFloat(v);
    if (k === 'scenarioSel') {
      const item = (L.SHOP_ITEMS || []).find(i => i.slot === 'scenario' && i.value === v);
      if (!item || !save.owned.includes(item.id)) {
        toast('Esse cenário é da loja — desbloqueie com tampinhas', 2600, 'red');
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
    inp.style.setProperty('--fill', inp.value + '%');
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
  panelShell(`${icon('book')} Como jogar`, `
    <h3 style="color:var(--green)">${icon('card')} Capote</h3>
    <p>Baralho de truco (40 cartas). O <b>vira</b> define a <b>manilha</b> (carta seguinte; naipes ♦ &lt; ♠ &lt; ♥ &lt; ♣ zap). As mãos vão de 1 a 5 cartas e voltam. Antes de jogar, cada um <b>aposta quantas vazas vai fazer</b> — o último a apostar não pode fechar a soma igual ao nº de cartas (alguém tem que errar!). Errou a aposta? Toma <b>1 dose por vaza de diferença</b>. Com <b>4 doses, capotou</b> e sai. Último de pé vence. Empate de valor: ganha quem jogou primeiro.</p>
    ${specials ? `<p><b>Cartas especiais</b> (se ligadas, 1 por mão, joga no lugar de uma carta):</p><ul>${specials}</ul>` : ''}
    <h3 style="color:var(--red)">${icon('flame')} Truco</h3>
    <p>3 cartas por mão, melhor de 3 vazas, placar até <b>12</b>. <b>Paulista:</b> o vira define a manilha. <b>Mineiro:</b> manilhas fixas — 4♣ (zap), 7♥, A♠, 7♦. Grite <b>Truco (3), Seis (6), Nove (9), Doze (12)</b>: o adversário aceita, corre (você leva o valor anterior) ou aumenta. Empate na 1ª vaza: quem ganha a 2ª leva a mão; empate na 2ª: quem ganhou a 1ª; tudo empatado: ninguém pontua. <b>Mão de 11:</b> vale 3 automática e ninguém grita (se os dois têm 11, vale 1).</p>
    <h3 style="color:var(--purple)">${icon('spade')} 21 do Boteco</h3>
    <p>Sequência de duelos contra os frequentadores. Peça cartas até chegar perto de <b>21</b> sem estourar (figuras valem 10, Ás vale 1 ou 11). Entre duelos, escolha <b>1 de 3 itens</b> com poderes reais. Você tem 3 vidas: perdeu o duelo, perde uma. Vença todos pra fechar a noite!</p>
    <h3 style="color:var(--cyan)">${icon('ball8')} Sinuca (bola 8 simplificada)</h3>
    <p>Mesa aberta até encaçapar a primeira bola (define lisas × listradas). Encaçapou do seu grupo sem falta, continua. Falta (branca na caçapa, não acertar bola, acertar grupo errado primeiro) passa a vez e dá <b>bola na mão</b> reposicionável. A <b>bola 8</b> só depois de limpar seu grupo — 8 cedo, 8 com falta ou 8 junto com a branca é derrota. Sem regra de tabela após contato e sem anunciar caçapa da 8 (simplificações declaradas).</p>
    <p><b>Mira:</b> arraste pra girar (no PC, mover o mouse na horizontal também gira; arrastando com o botão apertado o ponteiro some e o giro continua sem travar na borda da tela — soltou o botão, o cursor volta; ajuste fino nas setas, segurar repete). A <b>faixa amarela</b> sai do centro da branca até o primeiro contato, a <b>bola fantasma amarela</b> marca onde a branca encosta, o anel ciano destaca a primeira bola atingida e a <b>faixa ciano</b> mostra pra onde ela vai; laranja é a branca depois do contato e magenta são os rebotes nas tabelas. A previsão usa a mesma física da partida. Dá pra desligar cada ajuda nos Ajustes.</p>
    <p><b>Tacar no celular:</b> arraste o dedo na mesa pra mirar (arrasto lento/curto é ajuste fino). Pra tacar, toque na <b>barra de força lateral</b> e <b>puxe pra baixo</b> — o taco recua junto e o medidor mostra a força em %; <b>solte pra tacar</b>. Voltar o dedo ao topo antes de soltar cancela, e toque curto acidental não taca. O lado da barra (destro/canhoto) e a sensibilidade ficam nos Ajustes.</p>
    <p><b>Tacar no PC:</b> mire movendo o mouse na horizontal. <b>Segure Ctrl pra travar a mira</b> (aparece "MIRA TRAVADA"), arraste o mouse <b>pra trás</b> pra recuar o taco e <b>avance pra frente</b> pra tacar — a <b>velocidade do avanço</b> decide a força: devagar é toque suave, rápido é quebra. Soltar o Ctrl antes do contato ou apertar <b>Esc</b> cancela sem tacar; avançar devagar demais também cancela (não vira tacada acidental).</p>
    <p><b>Efeito:</b> toque no círculo da branca, logo abaixo da barra de força, pra escolher onde o taco bate — em cima segue (follow), embaixo puxa (draw), dos lados gira (english) e muda a saída da tabela. Com english a branca sai levemente desviada pro lado oposto (squirt, como no real) — a mira já mostra a direção de verdade, com o desvio do alvo (throw) na seta ciano. <b>Câmera:</b> botão de câmera ou tecla C alterna tacada (principal), 1ª pessoa, 3ª pessoa, superior, livre e fixa; botões de zoom ou scroll/pinça aproximam.</p>
`);
}

/* ---------------- CRÉDITOS / SOBRE ---------------- */
// Avisos de terceiros da física avançada da sinuca (v1.7.0): o jogo é
// arquivo único, então MIT (OpenBilliards/Meta) + Apache 2.0 + NOTICE
// (pooltool/Evan Kiefl) viajam dentro dele e são exibidos aqui.
function showCredits() {
  setScreen('credits');
  panelShell(`${icon('scroll')} Créditos / Sobre`, `
    <p><b>Capotou! Boteco Mobile</b> — jogo próprio do Daniel: nome, personagens, artes e textos originais.</p>
    <p>A identidade visual neon (v1.8.0) usa formas do <b>Late Night UI Kit Vol.1</b> (CC0 1.0, domínio público, pacote gerado por IA declarado pelo autor; nome/logo do estúdio não são usados) e as fontes <b>Montserrat</b> e <b>Inter</b> (SIL Open Font License 1.1). Ícones desenhados para o Capotou.</p>
    <p>A física avançada da sinuca reimplementa fórmulas da literatura de bilhar e dos projetos <b>OpenBilliards</b> (MIT) e <b>pooltool</b> (Apache 2.0), modificadas para o Capotou em 2026. Avisos completos:</p>
    <pre class="credits-pre">${esc(THIRD_PARTY_CREDITS)}</pre>`);
}

/* ---------------- CAPOTE ---------------- */
let capoteCfg = { opponents: 3, specials: true };
function capoteSetup() {
  setScreen('capote-setup');
  panelShell(`${icon('card')} Capote`, `
    <div class="field"><label>${icon('users')} Quantos adversários na mesa?</label>
      <div class="seg">${[3, 4, 5].map(n => `<button data-opp="${n}" class="${capoteCfg.opponents === n ? 'on' : ''}">${n} bots<br><span class="small">mesa de ${n + 1}</span></button>`).join('')}</div></div>
    <div class="switch-row"><span>${icon('sparkles')} Cartas especiais</span>
      <button id="cfg-specials" class="${capoteCfg.specials ? 'is-on pink' : ''}" aria-pressed="${capoteCfg.specials}">${kitToggle(capoteCfg.specials)}<span>${capoteCfg.specials ? 'Ligadas' : 'Desligadas'}</span></button></div>
    <p class="small">Aposte as vazas exatas, fuja das doses e seja o último de pé. Vencer rende ${icon('cap')} 60 tampinhas.</p>
    <button class="btn-big btn-green" id="cfg-start" style="justify-content:center"><span class="mode-ic">${icon('card')}</span><span class="t">SENTAR NA MESA</span></button>`, 'green');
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
    <button class="emote-toggle" data-emote-toggle aria-label="Emotes" title="Emotes">${icon('emote')}</button>
  </div>`;
}
const SUIT_SYM = { ouros: '♦', espadas: '♠', copas: '♥', paus: '♣' };
const SPECIAL_SHORT = { espelho: 'Espelho', anula: 'Fecha a Conta', dobro: 'Dose Dupla', viravira: 'Vira-Vira' };
const specialFirst = cards => [...cards].sort((a, b) => (b.special ? 1 : 0) - (a.special ? 1 : 0));
function handFallbackHtml(cards) {
  return `<div class="hand-fallback">${specialFirst(cards).map(c => {
    const red = c.suit === 'ouros' || c.suit === 'copas';
    if (c.special) {
      const info = specialInfo(c);
      const name = SPECIAL_SHORT[c.special] || (info && info.name) || c.special;
      const title = info ? `${info.name} — ${info.desc}` : name;
      return `<button data-handcard="${esc(c.id)}" data-special="${esc(c.special)}" class="special${selectedSpecialId === c.id ? ' selected' : ''}" title="${esc(title)}" aria-label="${esc(title)}">${icon('sparkles')}<span>${esc(name)}</span></button>`;
    }
    const label = `${c.rank}${SUIT_SYM[c.suit] || ''}`;
    return `<button data-handcard="${esc(c.id)}" class="${red ? 'red' : ''}" title="${esc(label)}">${label}</button>`;
  }).join('')}</div>`;
}
function bindHandFallback(onPick, { onInspect, onInspectEnd } = {}) {
  const t0 = Date.now(); // ignora clique residual da tela anterior (aparelho lento)
  hud.querySelectorAll('[data-handcard]').forEach(b => {
    let pressTimer = 0, suppressClick = false;
    b.onclick = () => {
      if (Date.now() - t0 < 900) return;
      if (suppressClick) { suppressClick = false; return; }
      onPick(b.dataset.handcard, b);
    };
    if (b.dataset.special && onInspect) {
      // PC: passar o mouse lê o balão; celular: segurar lê sem jogar
      b.addEventListener('mouseenter', () => onInspect(b.dataset.handcard, b, false));
      b.addEventListener('mouseleave', () => { if (onInspectEnd) onInspectEnd(); });
      b.addEventListener('pointerdown', e => {
        if (e.pointerType === 'mouse') return;
        pressTimer = setTimeout(() => { suppressClick = true; onInspect(b.dataset.handcard, b, true); }, 450);
      });
      const cancelPress = () => { clearTimeout(pressTimer); };
      b.addEventListener('pointerup', cancelPress);
      b.addEventListener('pointercancel', cancelPress);
      b.addEventListener('pointerleave', cancelPress);
    }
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
        p => `Aposta ${p.bet ?? '—'} · Feitas ${p.made || 0}<br>${dosesHtml(p.doses || 0)}`)}
      <div class="banner">${banner}</div>
      <div class="actionbar">${actionHtml || ''}${emoteRowHtml()}</div>`;
    bindHome(); bindEmotes(() => { if (Math.random() < 0.5) botSpeech(Math.floor(Math.random() * bots.length), 'generico'); });
  }
  const me = () => state.players[0];
  // Especial: 1º toque seleciona e abre o balão (não joga); 2º toque na
  // mesma joga. Carta comum joga direto, como sempre. Vale pro 3D e pro
  // fallback HTML (btn = botão tocado, ancora o balão nele).
  function handlePick(cardId, btn) {
    const card = me().hand.find(c => c.id === cardId)
      || (String(cardId).startsWith('ESP:') ? { id: cardId, special: String(cardId).slice(4) } : null);
    if (!card) return;
    if (card.special && selectedSpecialId !== card.id) {
      selectedSpecialId = card.id;
      safe(() => world.setSelected(card.id));
      hud.querySelectorAll('.hand-fallback button').forEach(b =>
        b.classList.toggle('selected', b.dataset.handcard === card.id));
      showCardTip(card, btn ? { kind: 'el', el: btn } : { kind: 'card', id: card.id },
        { pinned: true, hint: humanPlayResolve ? 'Toque de novo nela pra jogar' : 'Na sua vez, toque de novo pra jogar' });
      sfx.click();
      return;
    }
    if (!humanPlayResolve) {
      if (card.special) showCardTip(card, btn ? { kind: 'el', el: btn } : { kind: 'card', id: card.id }, { pinned: true });
      return;
    }
    clearSpecialSelection();
    const r = humanPlayResolve; humanPlayResolve = null; r(cardId);
  }
  function inspectSpecial(cardId, btn, pinned) {
    const card = me().hand.find(c => c.id === cardId);
    if (card) showCardTip(card, { kind: 'el', el: btn },
      { pinned, hint: '1º toque lê · 2º toque joga' });
  }
  function dealVisual() {
    clearSpecialSelection();
    safe(() => world.setTableZoom(false));
    safe(() => world.setVira(state.vira));
    safe(() => world.clearTableCards());
    safe(() => world.dealHand(specialFirst(me().hand), { onTap: cardId => handlePick(cardId) }));
    state.players.slice(1).forEach((p, i) => safe(() => world.showOpponentCards(i, p.hand)));
    state.players.forEach(p => safe(() => world.setDoses(seatOf(p.id), p.doses || 0)));
  }

  while (alive(token)) {
    dealVisual(); sfx.deal();
    render(`Mão de ${state.handSize} carta(s) · manilha é <b>${esc(state.manilha)}</b>`, '');
    await sleep(900); if (!alive(token)) return;

    /* Apostas */
    safe(() => world.setTableZoom(false));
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
        if (!r.ok) { toast(r.error || 'Aposta inválida', 2600, 'red'); continue; }
      }
    }

    /* Jogo carta a carta */
    while (state.phase === 'jogo' && alive(token)) {
      const pid = state.turn;
      const p = state.players.find(x => x.id === pid);
      if (!p) break;
      if (p.isBot) {
        safe(() => world.setTableZoom(true)); // zoom na mesa enquanto o bot joga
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
        safe(() => world.setTableZoom(false)); // sua vez: mão + mesa no quadro
        const cardId = await new Promise(res => {
          humanPlayResolve = res;
          const hasSpecial = me().hand.some(c => c.special);
          const hint = selectedSpecialId
            ? 'Especial selecionada — toque de novo nela pra jogar'
            : hasSpecial
              ? 'Toque numa carta · especial: 1º toque lê, 2º joga'
              : 'Toque numa carta 3D ou aqui embaixo';
          render(`Sua vez! Aposta <b>${p.bet}</b> · feitas <b>${p.made}</b> — toque numa carta`,
            `<div class="hint">${icon('hand')} ${hint}</div>${handFallbackHtml(me().hand)}`);
          bindHandFallback((id, btn) => handlePick(id, btn),
            { onInspect: inspectSpecial, onInspectEnd: () => hideCardTip() });
          safe(() => world.highlightHand(null));
          if (selectedSpecialId) safe(() => world.setSelected(selectedSpecialId));
        });
        if (!alive(token)) return;
        const card = me().hand.find(c => c.id === cardId);
        if (!card) continue;
        const r = L.capotePlayCard(state, pid, cardId);
        if (!r.ok) { toast(r.error || 'Não pode jogar essa', 2600, 'red'); continue; }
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
        if (ev.type === 'viraTrocou') { toast('O vira trocou! Nova manilha: ' + (state.manilha || ''), 2600, 'pink'); safe(() => world.setVira(state.vira)); }
        if (ev.type === 'trickWin') {
          safe(() => world.setTableZoom(true)); // resolução da vaza em zoom
          const w = state.players.find(x => x.id === ev.pid);
          render(`Vaza de <b>${esc(w ? w.name : '')}</b>!`, '');
          if (w && w.isBot) { botSpeech(seatFn(ev.pid), 'ganhouVaza'); safe(() => world.animateCharacter(seatFn(ev.pid), 'comemorar')); }
          else { sfx.win(); buzz(40); }
          await sleep(1300);
          safe(() => world.clearTableCards());
        }
        if (ev.type === 'trickAnulada') { safe(() => world.setTableZoom(true)); render('Vaza anulada! Ninguém fez.', ''); await sleep(1200); safe(() => world.clearTableCards()); }
      }
      state.players.forEach(p => safe(() => world.setDoses(seatFn(p.id), p.doses || 0)));
      await sleep(420);
    }

    /* Fim da mão / partida */
    safe(() => world.setTableZoom(false));
    clearSpecialSelection();
    const lines = state.players.map(p =>
      `<div class="rank-line ${p.alive === false ? 'absent' : ''}"><span class="who">${p.alive === false ? icon('moon') : icon('profile')} ${esc(p.name)}${p.alive === false ? ' capotou' : ''}</span>
       <span>apostou ${p.bet} · fez ${p.made} · ${icon('cup')} ${p.doses}</span></div>`).join('');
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
      modal(`<h2>${iWon ? `${icon('trophy')} Você venceu a mesa!` : me().alive === false ? `${icon('moon')} Você capotou!` : `${icon('trophy')} ${esc(winner ? winner.name : '')} venceu`}</h2>
        ${lines}
        <div class="row"><button class="btn-green" id="cap-rematch">${icon('refresh')} Revanche</button>
        <button class="btn-ghost" id="cap-menu">${icon('home')} Menu</button></div>`, iWon ? 'green' : 'red');
      $('#cap-rematch').onclick = () => { closeModal(); startCapote(); };
      $('#cap-menu').onclick = () => { closeModal(); showMenu(); };
      return;
    }
    await new Promise(res => {
      modal(`<h2>${icon('card')} Fim da mão</h2>${lines}
        <div class="row"><button class="btn-green" id="cap-next">${icon('play')} Próxima mão</button></div>`, 'yellow');
      $('#cap-next').onclick = () => { closeModal(); res(); };
    });
    if (!alive(token)) return;
    L.capoteNextHand(state);
    if (state.phase === 'fimPartida') { /* tratado no topo do loop via startHand? força saída */ 
      const iWon = state.winnerId === 'voce';
      recordStat('capote', iWon);
      reward(uid + ':capote', iWon ? 60 : 15);
      modal(`<h2>${iWon ? `${icon('trophy')} Você venceu!` : `${icon('flag')} Fim de partida`}</h2><div class="row">
        <button class="btn-green" id="cap-rematch2">${icon('refresh')} Revanche</button><button class="btn-ghost" id="cap-menu2">${icon('home')} Menu</button></div>`, iWon ? 'green' : 'red');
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
  panelShell(`${icon('flame')} Truco`, `
    <div class="field"><label>${icon('card')} Variante</label>
      <div class="seg">
        <button data-var="paulista" class="${trucoCfg.variant === 'paulista' ? 'on' : ''}">Paulista<br><span class="small">vira define manilha</span></button>
        <button data-var="mineiro" class="${trucoCfg.variant === 'mineiro' ? 'on' : ''}">Mineiro<br><span class="small">manilhas fixas</span></button>
      </div></div>
    <div class="field"><label>${icon('users')} Formato</label>
      <div class="seg">
        <button data-mode="1x1" class="${trucoCfg.mode === '1x1' ? 'on' : ''}">1 × 1</button>
        <button data-mode="2x2" class="${trucoCfg.mode === '2x2' ? 'on' : ''}">2 × 2 com parceiro</button>
      </div></div>
    <p class="small">Placar até 12. Grite truco, blefe e não corra à toa. Vencer rende ${icon('cap')} 60 tampinhas.</p>
    <button class="btn-big btn-red" id="tru-start" style="justify-content:center"><span class="mode-ic">${icon('flame')}</span><span class="t">JOGAR TRUCO</span></button>`, 'red');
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
        if (signal) { toast(signal === 'forte' ? 'Sinal enviado: tô forte!' : 'Sinal enviado: tô fraco', 2600, 'pink'); later(() => botSpeech(partnerSeat, 'generico'), 500); }
      }
    });
  }
  const me = () => state.players[0];
  function dealVisual() {
    safe(() => world.setTableZoom(false));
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
          safe(() => world.setTableZoom(false));
          // você (ou parceiro bot?) decide: humano decide pelo time
          const who = players.find(p => p.id === pending.byPid) || players.find(p => p.team === pending.byTeam);
          const action = await new Promise(res => {
            render(`${icon('flame')} <b>${esc(who ? who.name : 'Adversário')}</b> gritou <b>${pending.value}</b>! E aí?`,
              `<div class="bet-row">
                 <button data-resp="aceitar" class="resp-accept" style="font-size:16px;min-width:104px">${icon('check')} Aceitar</button>
                 <button data-resp="correr" class="resp-fold" style="font-size:16px;min-width:104px">${icon('exit')} Correr</button>
                 ${pending.value < 12 ? `<button data-resp="aumentar" class="resp-raise" style="font-size:16px;min-width:118px">${icon('flame')} Pedir ${pending.value === 3 ? 6 : pending.value === 6 ? 9 : 12}!</button>` : ''}
               </div>`);
            const respT0 = Date.now();
            hud.querySelectorAll('[data-resp]').forEach(b => b.onclick = () => {
              if (Date.now() - respT0 < 900) return;
              res(b.dataset.resp);
            });
          });
          if (!alive(token)) return;
          const r = L.respondTruco(state, 'voce', action);
          if (!r.ok) { toast(r.error || 'Não pode', 2600, 'red'); await sleep(400); continue; }
          describeEvents(r.events);
          if (action === 'correr') botSpeech(seatOf(who.id), 'correu');
          render(action === 'aceitar' ? 'Aceitou! A mão vale ' + (state.handValue ?? pending.value) : action === 'correr' ? 'Você correu.' : `${icon('flame')} Você aumentou!`, '');
          await sleep(900);
        } else {
          safe(() => world.setTableZoom(true));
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
          render(action === 'aceitar' ? 'Eles aceitaram!' : action === 'correr' ? 'Eles correram!' : `${icon('flame')} Eles aumentaram!`, '');
          await sleep(950);
        }
        continue;
      }

      const pid = state.turn;
      const p = players.find(x => x.id === pid);
      if (!p) break;
      if (p.isBot) {
        safe(() => world.setTableZoom(true));
        render(`Vez de <b>${esc(p.name)}</b>`, '');
        await sleep(850 + Math.random() * 650); if (!alive(token)) return;
        let dec = L.botDecide(state, pid);
        // parceiro leva seu sinal em conta pra gritar
        if (p.team === 0 && signal === 'forte' && dec.action === 'play' && Math.random() < 0.55) {
          const probe = L.callTruco(state, pid);
          if (probe.ok) { dec = { action: 'truco', done: true }; botSpeech(seatOf(pid), 'truco'); sfx.truco(); render(`${icon('flame')} <b>${esc(p.name)}</b> gritou truco!`, ''); await sleep(900); continue; }
        }
        if (dec.action === 'truco') {
          const r = L.callTruco(state, pid);
          if (r.ok) { botSpeech(seatOf(pid), 'truco'); sfx.truco(); render(`${icon('flame')} <b>${esc(p.name)}</b> gritou <b>${state.pendingCall?.value}</b>!`, ''); await sleep(900); continue; }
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
          safe(() => world.setTableZoom(true)); render('Vaza fechada!', ''); await sleep(1000); safe(() => world.clearTableCards());
        }
      } else {
        safe(() => world.setTableZoom(false));
        const canCall = safe(() => L.canCallTruco(state, 'voce')) === true;
        const choice = await new Promise(res => {
          humanPlayResolve = cardId => res({ type: 'play', cardId });
          render('Sua vez — toque numa carta' + (trucoCfg.mode === '2x2' ? ' · sinal pro parceiro: Brinde/Palmas = forte, Sono = fraco' : ''),
            `${canCall ? `<div class="bet-row"><button id="tru-call" class="call-truco" style="font-size:17px;min-width:190px">${icon('flame')} GRITAR ${(state.handValue ?? 1) === 1 ? 'TRUCO' : (state.handValue === 3 ? 'SEIS' : state.handValue === 6 ? 'NOVE' : 'DOZE')}</button></div>` : ''}${handFallbackHtml(me().hand)}`);
          bindHandFallback(cardId => res({ type: 'play', cardId }));
          const callBtn = $('#tru-call');
          if (callBtn) callBtn.onclick = () => res({ type: 'call' });
        });
        if (!alive(token)) return;
        if (choice.type === 'call') {
          const r = L.callTruco(state, 'voce');
          if (!r.ok) { toast(r.error || 'Não pode gritar agora', 2600, 'red'); continue; }
          sfx.truco(); buzz(50);
          render(`${icon('flame')} Você gritou <b>${state.pendingCall?.value}</b>!`, '');
          await sleep(800);
          continue;
        }
        const card = me().hand.find(c => c.id === choice.cardId);
        if (!card) continue;
        const r = L.trucoPlayCard(state, 'voce', choice.cardId);
        if (!r.ok) { toast(r.error || 'Não pode jogar essa', 2600, 'red'); continue; }
        sfx.card(); buzz(20);
        safe(() => world.removeFromHand(choice.cardId));
        safe(() => world.playCardToTable(-1, card));
        describeEvents(r.events);
        await sleep(650);
        if ((r.events || []).some(e => e.type === 'trickWin' || e.type === 'trickWin')) {
          safe(() => world.setTableZoom(true)); render('Vaza fechada!', ''); await sleep(1000); safe(() => world.clearTableCards());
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
      modal(`<h2>${iWon ? `${icon('trophy')} Você levou o truco!` : `${icon('flame')} Eles levaram essa`}</h2>
        <p>Placar final: <b>${sc[0]} × ${sc[1]}</b></p>
        <div class="row"><button class="btn-red" id="tru-rematch">${icon('refresh')} Revanche</button>
        <button class="btn-ghost" id="tru-menu">${icon('home')} Menu</button></div>`, iWon ? 'green' : 'red');
      $('#tru-rematch').onclick = () => { closeModal(); startTruco(); };
      $('#tru-menu').onclick = () => { closeModal(); showMenu(); };
      return;
    }
    await new Promise(res => {
      modal(`<h2>${icon('flame')} Fim da mão</h2><p>Placar: <b>Você ${sc[0]} × ${sc[1]} Adversário</b></p>
        <div class="row"><button class="btn-red" id="tru-next">${icon('play')} Próxima mão</button></div>`, 'yellow');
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
        <div class="score-chip"><div class="nm">Duelo ${Math.min(state.opponentIndex + 1, L.LADDER.length)}/${L.LADDER.length}</div>${livesHtml(state.lives)}<div class="bar"><i style="width:${Math.round(state.opponentIndex / L.LADDER.length * 100)}%"></i></div></div>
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
        return `<button data-item="${k}" title="${esc(it.desc)}">${icon('backpack')} ${esc(it.name)}</button>`;
      }).join('')}</div>` : ''}`;
  }
  function duelScreen(msg) {
    seatOpp();
    const peek = state.peeked ? `<div class="hint">${icon('eye')} Próxima carta do monte: <b>${esc(state.peeked.rank)}${SUIT_SYM[state.peeked.suit] || ''}</b></div>` : '';
    render(msg || `Contra <b>${esc(state.opponent.name)}</b> — ${esc(state.opponent.desc || '')}`,
      `${peek}<div class="bet-row">
         <button id="bj-hit" class="resp-accept" style="font-size:17px;min-width:140px">${icon('card')} Pedir carta</button>
         <button id="bj-stand" style="font-size:17px;min-width:140px">${icon('hand')} Parar</button>
       </div>${itemsHtml()}`);
    $('#bj-hit').onclick = () => { sfx.card(); after(L.hit(state)); };
    $('#bj-stand').onclick = () => { sfx.click(); after(L.stand(state)); };
    hud.querySelectorAll('[data-item]').forEach(b => b.onclick = () => {
      const r = L.useItem(state, b.dataset.item);
      if (!r.ok) { toast(r.error || 'Não deu pra usar', 2600, 'red'); return; }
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
    if (r && !r.ok) { toast(r.error || 'Não pode', 2600, 'red'); return; }
    const evs = (r && r.events) || [];
    if (evs.some(e => e.type === 'shieldSaved')) toast('Guarda-Chuva de Palha te salvou do estouro!', 2600, 'pink');
    route(fromItem ? 'Item usado! E aí, pede ou para?' : undefined);
  }
  function duelResult() {
    const res = state.lastResult;
    const title = res.outcome === 'win' ? 'Você venceu o duelo!' : res.outcome === 'draw' ? 'Empate' : 'Perdeu o duelo';
    if (res.outcome === 'win') { sfx.win(); safe(() => world.animateCharacter(0, 'capotar')); }
    else if (res.outcome === 'lose') { sfx.lose(); buzz(120); safe(() => world.animateCharacter(0, 'comemorar')); }
    render(`${title} <span class="small">(${esc(res.reason)})</span>`, '');
    modal(`<h2>${icon(res.outcome === 'win' ? 'trophy' : res.outcome === 'draw' ? 'users' : 'heart')} ${title}</h2>
      <p>${esc(res.reason)} · Você <b>${res.playerTotal}</b> × <b>${res.dealerTotal}</b> ${esc(state.opponent.name)}</p>
      <p>Vidas: ${livesHtml(state.lives)} · Tampinhas da run: ${icon('cap')} ${state.tampinhas}</p>
      <div class="row"><button class="btn-purple" id="bj-retry">${icon('play')} ${res.outcome === 'win' ? 'Continuar' : 'Tentar de novo'}</button>
      <button class="btn-ghost" id="bj-quit">${icon('exit')} Sair da run</button></div>`, res.outcome === 'win' ? 'green' : res.outcome === 'draw' ? 'yellow' : 'red');
    $('#bj-retry').onclick = () => {
      closeModal();
      if (state.phase === 'item') return itemOffer();
      L.retryDuel(state);
      route();
    };
    $('#bj-quit').onclick = () => { closeModal(); finishRun(false); };
  }
  function itemOffer() {
    render('Escolha um item pra seguir na noite', '');
    modal(`<h2>${icon('backpack')} Escolha 1 item</h2>
      <div class="item-cards">${state.itemOffer.map(k => {
        const it = L.ITEMS.find(i => i.key === k);
        return `<button class="item-card" data-choose="${k}"><span class="t">${icon('sparkles')} ${esc(it.name)}</span>
          <div class="s">${esc(it.desc)}</div></button>`;
      }).join('')}</div>
      <div class="row"><button class="btn-ghost" id="bj-skip">${icon('arrowR')} Pular item</button></div>`, 'purple');
    hud.querySelectorAll('[data-choose]'); // (modal fica fora do hud)
    document.querySelectorAll('[data-choose]').forEach(b => b.onclick = () => {
      closeModal(); sfx.chip();
      L.chooseItem(state, b.dataset.choose);
      route('Item na mochila! Próximo duelo');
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
    render(won ? 'Você fechou o boteco!' : 'A noite acabou pra você', '');
    modal(`<h2>${won ? `${icon('crown')} Rainha do Fechamento derrotada!` : `${icon('moon')} Fim da run`}</h2>
      <p>${won ? 'Você venceu todos os frequentadores. O boteco é seu!' : `Você caiu no duelo ${state.opponentIndex + 1} contra ${esc(state.opponent.name)}.`}</p>
      <p>Duelos vencidos: <b>${state.wins}</b> · Tampinhas ganhas: <b>${icon('cap')} ${state.tampinhas}</b></p>
      <div class="row"><button class="btn-purple" id="bj-again">${icon('refresh')} Nova run</button>
      <button class="btn-ghost" id="bj-menu">${icon('home')} Menu</button></div>`, won ? 'green' : 'purple');
    $('#bj-again').onclick = () => { closeModal(); creditDuel(); if (!rewarded) { rewarded = true; const rest = state.tampinhas - creditedSum; if (rest > 0) reward(uid + ':21bonus', rest, 'pelo fechamento da noite'); } start21(); };
    $('#bj-menu').onclick = () => { closeModal(); finishRun(true); };
  }
  route();
}

/* ---------------- SINUCA 3D ---------------- */
let poolCfg = { training: false };
function sinucaSetup() {
  setScreen('sinuca-setup');
  panelShell(`${icon('ball8')} Sinuca`, `
    <div class="field"><label>${icon('target')} Modo</label>
      <div class="seg">
        <button data-pool="match" class="${!poolCfg.training ? 'on' : ''}">Bola 8 × Seu Nestor</button>
        <button data-pool="training" class="${poolCfg.training ? 'on' : ''}">Treino livre</button>
      </div></div>
    <p class="small"><b>No celular:</b> arraste pra mirar, puxe a <b>barra lateral</b> pra baixo pra carregar a força e solte pra tacar. <b>No PC:</b> mire com o mouse (arrastando, o ponteiro some e gira sem travar na borda), <b>segure Ctrl</b> pra travar a mira, puxe o mouse pra trás e avance pra frente — a velocidade decide a força. Vencer a partida rende ${icon('cap')} 50 tampinhas.</p>
    ${[['table', `${icon('table')} Mesa`], ['cue', `${icon('cue')} Taco`], ['felt', `${icon('felt')} Feltro`]].map(([slot, label]) => `
      <div class="field"><label>${label}</label><div class="seg">
        ${(L.SHOP_ITEMS || []).filter(i => i.slot === slot && save.owned.includes(i.id)).map(i =>
          `<button data-cosmetic="${slot}:${i.id}" class="${save.equipped[slot] === i.id ? 'on' : ''}">${esc(i.name.replace(/^(Mesa|Taco|Feltro) /, ''))}</button>`).join('')}
      </div></div>`).join('')}
    <p class="small">Mais mesas, tacos e feltros na ${icon('shop')} Loja.</p>
    <button class="btn-big btn-blue" id="pool-start" style="justify-content:center"><span class="mode-ic">${icon('ball8')}</span><span class="t">IR PRA MESA</span></button>`, 'cyan');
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
  // Controles de tacada v1.9.0: Ctrl+mouse (PC) e barra lateral (celular).
  // Lógica pura em src/logic/controles.js; aqui só ligamos eventos/HUD/taco.
  const shotDebug = { locked: false, phase: 'mira', livePower: 0, barFrac: 0,
    pullGap: null, lastShot: null, shots: 0, cancels: 0, maxBuzzed: false,
    pointerLock: 'off' }; // off|requested|active|denied|lost|unsupported
  window.__capotou.poolShot = shotDebug;
  let ctrlStroke = null, ctrlOffset = 0, ctrlLastY = null, ctrlIdleTimer = null;
  let barStroke = null, barPointerId = null, barStartY = 0, barPowerBefore = power, barGap = null;
  let spinPointerId = null;
  const myTurnNow = () => (training || state.turn === 0) && !shooting && !finished;
  const cueValidNow = () => !state.ballInHand || L.validCuePlacement(state.balls, cue().x, cue().y);
  const clampNum = (v, a, b) => Math.max(a, Math.min(b, v));
  // v1.9.1: sem slider inferior — a força só aparece na barra lateral.
  function syncPowerUi() { updateShotHud(); }
  function updateShotHud() {
    const lock = $('#pool-lock'), lockText = $('#pool-lock-text');
    if (lock) {
      lock.hidden = !ctrlStroke;
      if (lockText && ctrlStroke) {
        lockText.innerHTML = shotDebug.phase === 'avanco'
          ? `MIRA TRAVADA · <span class="lock-power">FORÇA ${Math.round(shotDebug.livePower * 100)}%</span> — avance!`
          : shotDebug.phase === 'recuo'
            ? 'MIRA TRAVADA — avance pra tacar (soltar Ctrl cancela)'
            : 'MIRA TRAVADA — puxe o mouse pra trás';
      }
    }
    const aimHint = $('#pool-aim-hint');
    if (aimHint && window.matchMedia && window.matchMedia('(pointer:fine)').matches) {
      let lockedNow = false;
      try { lockedNow = pointerLocked(); } catch (err) {}
      aimHint.textContent = lockedNow
        ? 'Ponteiro escondido — mova o mouse pra mirar · Ctrl+mouse taca · Esc mostra o ponteiro'
        : 'Clique na mesa pra esconder o ponteiro e mirar sem travar na borda · Ctrl+mouse taca';
    }
    const bar = $('#pool-powerbar');
    if (bar) {
      const fill = $('#pool-bar-fill'), pct = $('#pool-bar-pct');
      let frac, shown;
      if (barStroke) { frac = shotDebug.barFrac; shown = Math.round(barStroke.release().power * 100) || Math.round(frac * 100); }
      else if (ctrlStroke) { frac = shotDebug.livePower || ctrlStroke.pullFrac(ctrlOffset); shown = Math.round(frac * 100); }
      else { frac = power; shown = Math.round(power * 100); }
      if (fill) fill.style.height = Math.round(clampNum(frac, 0, 1) * 100) + '%';
      if (pct) pct.textContent = shown + '%';
      bar.classList.toggle('charging', !!(barStroke || ctrlStroke));
      bar.classList.toggle('max', frac >= 0.999);
      bar.classList.toggle('cancel-zone', !!barStroke && shotDebug.barFrac < L.SHOT_CONTROL.barMinFrac);
    }
  }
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
    // v1.10.3: lock dura a mira inteira; só devolve o cursor quando a vez
    // passa pro adversário ou a partida acaba (HUD clicável de novo).
    if ((!myTurn || finished) && typeof exitLock === 'function') {
      try { exitLock(); } catch (err) {}
    }
    const cueValid = !state.ballInHand || L.validCuePlacement(state.balls, cue().x, cue().y);
    hud.innerHTML = `${topbar()}
      <div class="scoreboard pool-score">
        <div class="score-chip ${state.turn === 0 ? 'turn' : ''}"><div class="nm">Você</div>${groupLabel(0)}</div>
        <div class="score-chip ${state.turn === 1 && !training ? 'turn' : ''}"><div class="nm">${training ? 'Treino' : 'Seu Nestor'}</div>${training ? 'sem adversário' : groupLabel(1)}</div>
      </div>
      <div class="banner pool-banner">${banner}</div>
      ${myTurn && !shooting && !finished ? `
      <div id="pool-lock" hidden>${icon('lock')}<span id="pool-lock-text">MIRA TRAVADA</span></div>
      <div id="pool-shot-side" class="side-${save.settings.shotBarSide === 'esquerda' ? 'left' : 'right'}">
        <div id="pool-powerbar" role="slider" aria-label="Barra de força: toque, puxe pra baixo e solte pra tacar">
          <div class="pb-cue">${icon('cue')}</div>
          <div class="pb-pct" id="pool-bar-pct">${Math.round(power * 100)}%</div>
          <div class="pb-track"><div class="pb-fill" id="pool-bar-fill" style="height:${Math.round(power * 100)}%"></div><div class="pb-min"></div></div>
          <div class="pb-label">FORÇA</div>
        </div>
        <div class="spin-box">
          <div id="pool-spin" role="slider" aria-label="Efeito na bola branca" title="Toque pra escolher o efeito">
            <div id="pool-spin-dot"></div>
          </div>
          <button id="pool-spin-reset" aria-label="Efeito no centro">${icon('target', 'ic-sm')} centro</button>
        </div>
      </div>` : ''}
      <div class="actionbar pool-action">
        ${myTurn && !shooting && !finished ? `
          <div class="pool-controls">
            <button id="pool-left" aria-label="Mirar esquerda">${icon('chevL')}</button>
            <button id="pool-right" aria-label="Mirar direita">${icon('chevR')}</button>
            <div class="pool-cam-btns">
              <button id="pool-zoom-in" aria-label="Aproximar câmera">${icon('zoomIn')}</button>
              <button id="pool-zoom-out" aria-label="Afastar câmera">${icon('zoomOut')}</button>
              <button id="pool-cam" aria-label="Trocar câmera">${icon('camera')}</button>
            </div>
          </div>
          <div class="hint"><span id="pool-aim-hint">Arraste pra mirar · puxe a barra e solte pra tacar</span> · efeito <span id="pool-spin-label">${spinLabel()}</span></div>
          ${state.ballInHand ? `<div class="emote-row">
            <button data-move="left">${icon('arrowL')} branca</button><button data-move="right">branca ${icon('arrowR')}</button>
            <button data-move="up">${icon('arrowU')} branca</button><button data-move="down">branca ${icon('arrowD')}</button></div>
            ${cueValid ? '' : `<div class="hint" style="color:var(--red)">${icon('alert')} Posição inválida da branca — afaste das outras bolas e das caçapas</div>`}` : ''}
          ${training ? `<button class="btn-ghost pool-reset-btn" id="pool-reset">${icon('refresh')} Rearmar as bolas</button>` : ''}
        ` : `<div class="hint">${finished ? '' : 'Seu Nestor tá mirando...'}</div>`}
      </div>`;
    bindHome();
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
      spinEl.addEventListener('pointerdown', e => {
        if (spinPointerId != null || barStroke || ctrlStroke) return;
        spinPointerId = e.pointerId;
        e.preventDefault(); e.stopPropagation(); setFromEvent(e);
      });
      spinEl.addEventListener('pointermove', e => {
        if (e.pointerId === spinPointerId && e.buttons) setFromEvent(e);
      });
      const spinUp = e => { if (e.pointerId === spinPointerId) spinPointerId = null; };
      spinEl.addEventListener('pointerup', spinUp);
      spinEl.addEventListener('pointercancel', spinUp);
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
    const rs = $('#pool-reset');
    if (rs) rs.onclick = () => { state = L.createPoolState({ players: state.players }); syncBalls(true); render('Bolas rearmadas. Taca!'); };
    const barEl = $('#pool-powerbar');
    if (barEl) {
      barEl.addEventListener('pointerdown', onBarDown);
      barEl.addEventListener('pointermove', onBarMove);
      barEl.addEventListener('pointerup', onBarUp);
      barEl.addEventListener('pointercancel', onBarCancel);
    }
    aim();
    updateShotHud();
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
  function aim(force = false, cueGap = null) {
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
    const guide = L.aimGuide(state.balls, angle, { power, spin });
    const freshPred = lastPredKey === key ? lastPred : null;
    const gap = cueGap != null ? cueGap
      : barStroke ? barGap
      : ctrlStroke ? L.cuePullGap(ctrlStroke.pullFrac(ctrlOffset)) : null;
    safe(() => world.poolAim(cue(), angle, freshPred, power, spin, assists(), guide,
      gap != null ? { cueGap: gap } : null));
    safe(() => world.poolAimCamera(cue(), angle));
  }
  // Gestos de tacada v1.9.0 ------------------------------------------------
  function cancelBarGesture(restore = true) {
    if (!barStroke) return;
    barStroke = null; barPointerId = null; barGap = null;
    shotDebug.barFrac = 0; shotDebug.livePower = 0; shotDebug.pullGap = null;
    shotDebug.phase = 'mira'; shotDebug.cancels++;
    if (restore) power = barPowerBefore;
    safe(() => world.poolCueReset());
    syncPowerUi(); updateShotHud(); aim();
  }
  function onBarDown(e) {
    // Dedo na barra não mira; 2º dedo não quebra o gesto em curso.
    if (barPointerId != null || ctrlStroke || !alive(token)) return;
    if (!myTurnNow() || !cueValidNow()) return;
    e.preventDefault(); e.stopPropagation();
    barPointerId = e.pointerId; barStartY = e.clientY;
    barPowerBefore = power;
    barStroke = L.createBarStroke(save.settings.barSens || 1);
    barGap = L.cuePullGap(0);
    shotDebug.phase = 'barra'; shotDebug.barFrac = 0; shotDebug.livePower = 0;
    dragPointerId = null; dragX = null; // congela a mira enquanto carrega
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch (err) {}
    updateShotHud();
  }
  function onBarMove(e) {
    if (!barStroke || e.pointerId !== barPointerId) return;
    e.preventDefault();
    const r = barStroke.pull(e.clientY - barStartY);
    barGap = L.cuePullGap(r.frac);
    shotDebug.barFrac = r.frac; shotDebug.livePower = r.power; shotDebug.pullGap = barGap;
    if (r.hitMax) { buzz(18); shotDebug.maxBuzzed = true; }
    if (r.power > 0) power = r.power; // previsão já na força carregada
    syncPowerUi(); updateShotHud();
    aim(false, barGap); // taco recua junto, mira/predição legíveis
  }
  function onBarUp(e) {
    if (!barStroke || e.pointerId !== barPointerId) return;
    e.preventDefault();
    const r = barStroke.release();
    const gap = barGap;
    barStroke = null; barPointerId = null; barGap = null;
    shotDebug.barFrac = 0; shotDebug.pullGap = null;
    if (r.type === 'shoot') {
      power = r.power; syncPowerUi();
      shotDebug.phase = 'tacada';
      // Taco avança do recuo até o contato visual; força só no contato.
      shoot(angle, r.power, spin, { fromGap: gap, via: 'barra' });
    } else {
      // Voltou ao topo / toque acidental: cancela sem tacar.
      shotDebug.livePower = 0; shotDebug.phase = 'mira'; shotDebug.cancels++;
      power = barPowerBefore;
      safe(() => world.poolCueReset());
      syncPowerUi(); updateShotHud(); aim();
    }
  }
  function onBarCancel(e) {
    if (barStroke && e.pointerId === barPointerId) cancelBarGesture();
  }
  // Pointer Lock v1.10.1 + correção v1.10.3 (bug do Daniel: "quando acaba
  // a tela, n consigo mexer o taco, aí fica travado"). Causa: o gesto de
  // MOVER o mouse sem botão pra mirar nunca entrava em lock (cursor batia
  // na borda e o movementX parava) e soltar o botão saía do lock — o
  // arrasto seguinte caía no cooldown do Chrome (~1,3s sem relock) e
  // voltava ao clientX, travando na borda. Agora: clicar na mesa entra em
  // lock e ele DURA a mira inteira (mover sem botão, arrastar e Ctrl
  // usam movementX/Y sem limite); soltar botão/Ctrl e tacar NÃO saem.
  // Sai com Esc, ao passar a vez, ao acabar ou ao sair da tela — aí o
  // HUD volta a ser clicável. Lock SÓ no canvas #gl. Se o navegador
  // negar (iframe/cooldown), segue no modo antigo sem quebrar nada e a
  // dica na tela pede um clique na mesa pra tentar de novo.
  let lockIntent = false; // queremos o lock (arrasto de mouse ou Ctrl)
  const pointerLocked = () => document.pointerLockElement === gl;
  function requestLock() {
    if (pointerLocked()) { lockIntent = true; return; }
    if (!gl.requestPointerLock) { shotDebug.pointerLock = 'unsupported'; return; }
    lockIntent = true;
    shotDebug.pointerLock = 'requested';
    try {
      const p = gl.requestPointerLock();
      // Chrome devolve Promise; rejeição (cooldown/sem gesto) é fallback
      // silencioso, nunca erro que quebre o jogo.
      if (p && p.catch) p.catch(() => { shotDebug.pointerLock = 'denied'; lockIntent = false; });
    } catch (err) { shotDebug.pointerLock = 'denied'; lockIntent = false; }
  }
  function exitLock() {
    lockIntent = false;
    if (pointerLocked()) { try { document.exitPointerLock(); } catch (err) {} }
    if (shotDebug.pointerLock !== 'denied') shotDebug.pointerLock = 'off';
  }
  const onLockChange = () => {
    if (!alive(token)) { cleanupDrag(); return; }
    if (pointerLocked()) {
      shotDebug.pointerLock = 'active';
      updateShotHud();
      // Engatou tarde sem intenção (vez já passou): devolve o cursor.
      if (!lockIntent) exitLock();
      return;
    }
    // Perdeu o lock sem a gente pedir = Esc (o navegador sai do lock e
    // pode nem entregar o keydown) ou perda externa: cancela o gesto.
    if (lockIntent) {
      lockIntent = false;
      shotDebug.pointerLock = 'lost';
      if (ctrlStroke) cancelCtrl('esc');
      dragPointerId = null; dragX = null; dragY = null;
      updateShotHud(); // dica volta a pedir clique na mesa
    } else if (shotDebug.pointerLock !== 'denied') shotDebug.pointerLock = 'off';
  };
  const onLockError = () => { shotDebug.pointerLock = 'denied'; lockIntent = false; };
  document.addEventListener('pointerlockchange', onLockChange);
  document.addEventListener('pointerlockerror', onLockError);
  function lockAim() {
    if (ctrlStroke || barStroke || !alive(token)) return;
    if (!myTurnNow() || !cueValidNow()) return;
    ctrlStroke = L.createMouseStroke(save.settings.shotSens || 1);
    ctrlOffset = 0; ctrlLastY = null;
    shotDebug.locked = true; shotDebug.phase = 'travada'; shotDebug.livePower = 0;
    dragPointerId = null; dragX = null;
    // Sem ponteiro também no gesto Ctrl: recuar/avançar sem limite de
    // borda (movementY relativo). Só com mouse de verdade (pointer fino).
    if (window.matchMedia && window.matchMedia('(pointer:fine)').matches) requestLock();
    updateShotHud();
  }
  function cancelCtrl(reason) {
    if (!ctrlStroke) return;
    ctrlStroke = null; ctrlOffset = 0; ctrlLastY = null;
    clearTimeout(ctrlIdleTimer);
    shotDebug.locked = false; shotDebug.phase = 'mira'; shotDebug.livePower = 0;
    shotDebug.pullGap = null; shotDebug.cancels++;
    // v1.10.3: cancelar o Ctrl NÃO sai do lock — a mira continua sem ponteiro
    safe(() => world.poolCueReset());
    updateShotHud(); aim();
    if (reason === 'lento') toast('Avanço lento demais — tacada cancelada', 2000, 'yellow');
  }
  function ctrlMouseMove(e) {
    e.preventDefault();
    // Com pointer lock, movementY relativo sem limite de borda; sem lock,
    // movementY do navegador ou diferença de clientY (comportamento v1.9).
    const dy = pointerLocked() ? (e.movementY || 0)
      : e.movementY ? e.movementY
      : (ctrlLastY == null ? 0 : e.clientY - ctrlLastY);
    ctrlLastY = e.clientY;
    ctrlOffset = clampNum(ctrlOffset + dy, 0, L.SHOT_CONTROL.backswingPx + 40);
    const ev = ctrlStroke.move(ctrlOffset, e.timeStamp || performance.now());
    if (ev.type === 'contact') {
      const a = angle, p = ev.power;
      ctrlStroke = null; ctrlOffset = 0; ctrlLastY = null;
      clearTimeout(ctrlIdleTimer);
      shotDebug.locked = false; shotDebug.phase = 'tacada'; shotDebug.livePower = p;
      // contato: lock segue (shoot/render decidem a saída)
      power = p; syncPowerUi(); updateShotHud();
      // Ponta já encostou na branca: contato visual = início da física.
      shoot(a, p, spin, { fromGap: 0.001, via: 'ctrl', velocity: ev.velocity });
      return;
    }
    if (ev.type === 'cancel-slow') { cancelCtrl('lento'); return; }
    const gap = L.cuePullGap(ev.pullFrac);
    shotDebug.pullGap = gap;
    shotDebug.livePower = ev.livePower || 0;
    shotDebug.phase = ev.type === 'forward' ? 'avanco'
      : ctrlOffset > 18 ? 'recuo' : 'travada';
    safe(() => world.poolCuePull(gap));
    updateShotHud();
    // Recuou e parou: taco volta à preparação (mira segue travada
    // enquanto o Ctrl estiver segurado; puxe de novo pra tacar).
    clearTimeout(ctrlIdleTimer);
    if (ctrlOffset > 24) {
      ctrlIdleTimer = setTimeout(() => {
        if (!ctrlStroke || !alive(token)) return;
        ctrlStroke = L.createMouseStroke(save.settings.shotSens || 1);
        ctrlOffset = 0; shotDebug.phase = 'travada'; shotDebug.livePower = 0;
        shotDebug.pullGap = null;
        safe(() => world.poolCueReset());
        updateShotHud();
      }, L.SHOT_CONTROL.idleResetMs);
    }
  }
  // arrastar pra mirar (listeners removidos ao sair da tela)
  let dragX = null, dragY = null, dragPointerId = null, dragT = 0;
  const onDown = e => {
    if (dragPointerId != null || barStroke || ctrlStroke) return; // 2º dedo não quebra
    dragPointerId = e.pointerId; dragX = e.clientX; dragY = e.clientY;
    dragT = e.timeStamp || performance.now();
    // PC: clicar na mesa na sua vez esconde o ponteiro (pointer lock) e
    // ele fica escondido a mira inteira; celular (touch) intocado.
    if (e.pointerType === 'mouse' && myTurnNow()) requestLock();
  };
  const onMove = e => {
    if (!alive(token)) { cleanupDrag(); return; }
    if (shooting) return;
    // Ctrl segurado: mira travada — mouse só recua/avança o taco.
    if (ctrlStroke) {
      if (e.pointerType === 'mouse') ctrlMouseMove(e);
      return;
    }
    if (barStroke) return; // dedo na mesa não carrega nem mira durante a barra
    // PC: mover o mouse na horizontal sobre a mesa gira a direção da
    // tacada (ajuste fino); arrastar com botão apertado também gira.
    if (dragPointerId == null && e.pointerType === 'mouse' && e.buttons === 0 &&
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
    if (dragPointerId == null || e.pointerId !== dragPointerId) return;
    // Com lock: movementX/Y relativos (clientX parado, sem borda).
    // Sem lock (negado): diferença de clientX/Y, como antes.
    const { dx, dy } = L.dragDelta(e, { x: dragX, y: dragY }, pointerLocked());
    const now = e.timeStamp || performance.now();
    const dt = now - dragT;
    dragX = e.clientX; dragY = e.clientY; dragT = now;
    const camMode = save.settings.poolCamera || 'tacada';
    if (camMode === 'livre' || camMode === 'primeira' || camMode === 'superior') {
      safe(() => world.poolOrbit(dx, dy, save.settings));
      if (!training && state.turn !== 0) return;
      aim();
      return;
    }
    if (!training && state.turn !== 0) return;
    // Mira fina: arrasto lento/curto gira menos por pixel (precisão).
    angle += L.fineAimDelta(dx, dt, save.settings.aimSens || 1);
    aim();
  };
  const onUp = e => {
    if (e.pointerId === dragPointerId) {
      dragPointerId = null; dragX = null; dragY = null;
      // v1.10.3: soltar o botão NÃO sai do lock (era o que fazia o
      // próximo arrasto cair no cooldown e travar na borda).
    }
  };
  gl.addEventListener('pointerdown', onDown);
  gl.addEventListener('pointermove', onMove);
  gl.addEventListener('pointerup', onUp);
  gl.addEventListener('pointercancel', onUp);
  const onWheel = e => {
    if (!alive(token)) return;
    e.preventDefault(); // sem zoom do navegador (Ctrl+scroll incluso)
    if (e.ctrlKey || ctrlStroke) return; // com Ctrl o scroll não zooma
    safe(() => world.poolZoom(e.deltaY < 0 ? 0.12 : -0.12));
    aim(true);
  };
  const onContextMenu = e => { if (alive(token)) e.preventDefault(); };
  const onKey = e => {
    if (!alive(token)) return;
    // Ctrl trava a mira (PC); atalhos do navegador com Ctrl não disparam.
    if (e.key === 'Control') { e.preventDefault(); if (!e.repeat) lockAim(); return; }
    if (e.ctrlKey) { e.preventDefault(); return; }
    if (e.key === 'Escape') {
      if (ctrlStroke) cancelCtrl('esc');
      else if (barStroke) cancelBarGesture();
      return;
    }
    if (shooting || finished || ctrlStroke || barStroke) return;
    const fine = e.shiftKey ? 0.002 : 0.012;
    if (e.key === 'ArrowLeft') { angle -= fine; aim(); }
    else if (e.key === 'ArrowRight') { angle += fine; aim(); }
    else if (e.key === '+' || e.key === '=') { safe(() => world.poolZoom(0.12)); aim(true); }
    else if (e.key === '-') { safe(() => world.poolZoom(-0.12)); aim(true); }
    else if (e.key === 'c' || e.key === 'C') cycleCamera();
    else if ((e.key === ' ' || e.key === 'Enter') && (training || state.turn === 0)) {
      e.preventDefault(); if (cueValidNow()) shoot(angle, power, spin);
    } else if ('wasdWASD'.includes(e.key)) {
      safe(() => world.poolMove(e.key.toLowerCase(), save.settings));
      aim(true);
    }
  };
  const onKeyUp = e => {
    if (!alive(token)) { cleanupDrag(); return; }
    // Soltar o Ctrl antes do contato destrava sem tacar.
    if (e.key === 'Control' && ctrlStroke) cancelCtrl('soltou');
  };
  const onBlur = () => {
    if (!alive(token)) return;
    if (ctrlStroke) cancelCtrl('blur');
    if (barStroke) cancelBarGesture();
    dragPointerId = null; dragX = null; dragY = null;
    exitLock();
  };
  gl.addEventListener('wheel', onWheel, { passive: false });
  gl.addEventListener('contextmenu', onContextMenu);
  window.addEventListener('keydown', onKey);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  const cleanupDrag = () => {
    exitLock();
    document.removeEventListener('pointerlockchange', onLockChange);
    document.removeEventListener('pointerlockerror', onLockError);
    gl.removeEventListener('pointerdown', onDown);
    gl.removeEventListener('pointermove', onMove);
    gl.removeEventListener('pointerup', onUp);
    gl.removeEventListener('pointercancel', onUp);
    gl.removeEventListener('wheel', onWheel);
    gl.removeEventListener('contextmenu', onContextMenu);
    window.removeEventListener('keydown', onKey);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('blur', onBlur);
    clearTimeout(ctrlIdleTimer);
    ctrlStroke = null; barStroke = null; barPointerId = null;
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
    toast(CAM_LABELS[next], 2600, 'camera');
    aim(true);
  }

  function shoot(a, p, shotSpin, opts = null) {
    if (shooting || finished) return;
    shooting = true;
    // v1.10.3: tacar não sai do lock; render() devolve o cursor se a vez passar
    if (training || state.turn === 0) {
      shotDebug.lastShot = { power: p, via: (opts && opts.via) || 'botao',
        velocity: opts && opts.velocity != null ? Math.round(opts.velocity) : null };
      shotDebug.shots++;
    }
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
    }, opts));
  }
  function settle(result) {
    shotDebug.phase = 'mira'; shotDebug.livePower = 0; shotDebug.barFrac = 0;
    const turnBefore = result.training ? state.turn
      : (result.continueTurn || result.winner !== null ? state.turn : 1 - state.turn);
    if (training) {
      syncBalls();
      render(result.pocketed.length ? `Encaçapou ${result.pocketed.join(', ')}!`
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
      render(iWon ? 'Você venceu a sinuca!' : 'Seu Nestor levou essa');
      modal(`<h2>${iWon ? `${icon('trophy')} Vitória na sinuca!` : `${icon('ball8')} Seu Nestor venceu`}</h2>
        <p>${result.eightDown ? (iWon ? 'Bola 8 no bolso, do jeito certo!' : 'A bola 8 decidiu a partida.') : ''}</p>
        <div class="row"><button class="btn-blue" id="pool-rematch">${icon('refresh')} Revanche</button>
        <button class="btn-ghost" id="pool-menu">${icon('home')} Menu</button></div>`, iWon ? 'green' : 'cyan');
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
      const guide = L.aimGuide(state.balls, aimBot.angle, { power: aimBot.power, spin: null });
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
  panelShell(`${icon('globe')} Online com amigos`, `
    <p>O <b>servidor oficial já está no ar</b> neste endereço. Você cria a sala e manda o <b>código de 4 caracteres</b> pros amigos entrarem pelo mesmo link. Bots completam a mesa.</p>
    <div class="field"><label>${icon('wifi')} Endereço do servidor</label>
      <input type="text" id="on-addr" value="${esc(initialAddr)}" placeholder="${esc(defaultAddr)}"></div>
    <div class="field"><label>${icon('profile')} Seu nome</label>
      <input type="text" id="on-name" maxlength="16" value="${esc(save.profile.name || 'Você')}"></div>
    <div class="field"><label>${icon('users')} Assentos na mesa</label>
      <div class="seg">${[4, 5, 6].map(n => `<button data-seats="${n}" class="${n === 4 ? 'on' : ''}">${n}</button>`).join('')}</div></div>
    <button class="btn-big btn-gold" id="on-create" style="justify-content:center"><span class="mode-ic">${icon('users')}</span><span class="t" style="font-size:19px">CRIAR SALA</span></button>
    <div class="field"><label>${icon('card')} Ou entre com o código do amigo</label>
      <input type="text" id="on-code" maxlength="4" placeholder="K7PX" style="text-transform:uppercase"></div>
    <button class="btn-big btn-green" id="on-join" style="justify-content:center"><span class="mode-ic">${icon('play')}</span><span class="t" style="font-size:19px">ENTRAR NA SALA</span></button>
    ${savedRoom ? `<button class="btn-big btn-ghost" id="on-reconnect" style="justify-content:center"><span class="mode-ic">${icon('back')}</span><span class="t" style="font-size:17px">Voltar pra sala ${esc(savedRoom.code)}</span></button>` : ''}
    <p class="small">O endereço acima já vem preenchido com o servidor oficial. Só troque se for usar um servidor próprio.</p>`, 'yellow');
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
    if (code.length !== 4) { toast('Código tem 4 caracteres', 2600, 'red'); return; }
    connectOnline(addr(), { type: 'join', code, name: name() });
  };
  const rec = $('#on-reconnect');
  if (rec) rec.onclick = () => connectOnline(addr(), { type: 'reconnect', code: savedRoom.code, token: savedRoom.token });
}

function connectOnline(address, firstMsg) {
  const token = setScreen('online', true);
  try { localStorage.setItem('capotou_server', address); } catch (e) {}
  hud.innerHTML = `${topbar()}<div class="banner"><span class="spinner"></span> Conectando em ${esc(address)}...</div>`;
  bindHome();
  let ws;
  try { ws = new WebSocket(address); }
  catch (e) { toast('Endereço inválido', 2600, 'red'); onlineSetup(); return; }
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
    panelShell(`${icon('globe')} Sala ${esc(lobby.code)}`, `
      <p class="center">Manda esse código pros amigos:</p>
      <div class="room-code center">${esc(lobby.code)}</div>
      ${lobby.players.map(p => `<div class="rank-line ${p.id === me ? 'you' : ''} ${p.connected === false ? 'absent' : ''}"><span class="who">${icon(p.isBot ? 'bot' : 'profile')} ${esc(p.name)}${p.host ? icon('crown') : ''}${p.id === me ? ' (você)' : ''}</span>
        <span>${p.connected === false ? 'ausente' : 'na mesa'}</span></div>`).join('')}
      <p class="small">${lobby.players.length}/${lobby.seats} na sala · bots completam o resto ao iniciar.</p>
      ${isHost ? `<button class="btn-big btn-green" id="on-start" style="justify-content:center"><span class="mode-ic">${icon('play')}</span><span class="t">INICIAR PARTIDA</span></button>`
               : '<p class="center">Esperando o anfitrião iniciar...</p>'}
      <button class="btn-big btn-ghost" id="on-leave" style="justify-content:center"><span class="mode-ic">${icon('exit')}</span><span class="t" style="font-size:16px">Sair da sala</span></button>`, 'yellow');
    const st = $('#on-start');
    if (st) st.onclick = () => { sfx.deal(); send({ type: 'start' }); };
    $('#on-leave').onclick = () => { send({ type: 'leave' }); ws.close(); showMenu(); };
  }
  // Mesma interação do Capote local: especial 1º toque lê, 2º joga.
  function handleOnlinePick(cardId, btn) {
    const st = gameState;
    const myPlayer = st && st.players.find(p => p.id === me);
    const card = (myPlayer && (myPlayer.hand || []).find(c => c.id === cardId))
      || (String(cardId).startsWith('ESP:') ? { id: cardId, special: String(cardId).slice(4) } : null);
    if (!card) return;
    const canPlay = st.turn === me && st.phase === 'jogo';
    if (card.special && selectedSpecialId !== card.id) {
      selectedSpecialId = card.id;
      safe(() => world.setSelected(card.id));
      hud.querySelectorAll('.hand-fallback button').forEach(b =>
        b.classList.toggle('selected', b.dataset.handcard === card.id));
      showCardTip(card, btn ? { kind: 'el', el: btn } : { kind: 'card', id: card.id },
        { pinned: true, hint: canPlay ? 'Toque de novo nela pra jogar' : 'Na sua vez, toque de novo pra jogar' });
      sfx.click();
      return;
    }
    if (!canPlay) {
      if (card.special) showCardTip(card, btn ? { kind: 'el', el: btn } : { kind: 'card', id: card.id }, { pinned: true });
      return;
    }
    clearSpecialSelection();
    send({ type: 'play', cardId });
  }
  function renderGame(banner) {
    if (!alive(token) || !gameState) return;
    seatTable();
    const st = gameState;
    const myTurn = st.turn === me;
    const myPlayer = st.players.find(p => p.id === me);
    // zoom enquanto os outros jogam / na resolução; sua vez e apostas, normal
    safe(() => world.setTableZoom((st.phase === 'jogo' && !myTurn) || st.phase === 'fimMao'));
    if (selectedSpecialId && !(myPlayer && (myPlayer.hand || []).some(c => c.id === selectedSpecialId))) {
      clearSpecialSelection();
    }
    let action = '';
    if (st.phase === 'apostas' && myTurn) {
      action = `<div class="hint">Sua aposta${st.forbiddenBet != null ? ` (não pode ser ${st.forbiddenBet})` : ''}:</div>
        <div class="bet-row">${Array.from({ length: st.handSize + 1 }, (_, n) =>
          `<button data-onbet="${n}" ${n === st.forbiddenBet ? 'disabled' : ''}>${n}</button>`).join('')}</div>`;
    } else if (st.phase === 'jogo' && myTurn) {
      const hasSpecial = (myPlayer.hand || []).some(c => c.special);
      const hint = selectedSpecialId ? 'Especial selecionada — toque de novo nela pra jogar'
        : hasSpecial ? 'Sua vez — especial: 1º toque lê, 2º joga' : 'Sua vez — toque numa carta';
      action = `<div class="hint">${icon('hand')} ${hint}</div>${handFallbackHtml(myPlayer.hand || [])}`;
    } else if (st.phase === 'fimMao') {
      action = `<div class="hint">Fim da mão — próxima já vem...</div>`;
    } else if (st.phase === 'fimPartida') {
      const winner = st.players.find(p => p.id === st.winnerId);
      action = `<div class="hint">${icon('trophy')} ${esc(winner ? winner.name : '')} venceu a mesa!</div>
        ${st.hostId === me ? `<div class="bet-row"><button id="on-rematch" class="resp-accept" style="font-size:16px;min-width:160px">${icon('refresh')} Revanche</button></div>` : '<div class="hint">Esperando revanche do anfitrião...</div>'}`;
    }
    hud.innerHTML = `${topbar()}
      ${scoreboardHtml(st.players, st.turn, p =>
        `Aposta ${p.bet ?? '—'} · Feitas ${p.made || 0}${p.absent ? ' · ausente' : ''}<br>${dosesHtml(p.doses || 0)}`)}
      <div class="banner">${banner || (myTurn ? 'Sua vez!' : st.phase === 'fimPartida' ? 'Fim de partida' : 'Esperando a mesa...')}</div>
      <div class="actionbar">${action}${emoteRowHtml()}</div>`;
    bindHome();
    bindEmotes(key => send({ type: 'emote', emote: key }));
    hud.querySelectorAll('[data-onbet]').forEach(b => b.onclick = () => { sfx.chip(); send({ type: 'bet', bet: +b.dataset.onbet }); });
    bindHandFallback((id, btn) => handleOnlinePick(id, btn), {
      onInspect: (id, btn, pinned) => {
        const card = myPlayer && (myPlayer.hand || []).find(c => c.id === id);
        if (card) showCardTip(card, { kind: 'el', el: btn }, { pinned, hint: '1º toque lê · 2º toque joga' });
      },
      onInspectEnd: () => hideCardTip(),
    });
    const rm = $('#on-rematch');
    if (rm) rm.onclick = () => send({ type: 'rematch' });
    // visual 3D
    safe(() => world.setVira(st.vira));
    safe(() => world.clearTableCards());
    (st.trick || []).forEach(t => safe(() => world.playCardToTable(seatIndex(t.pid), t.card)));
    if (myPlayer) safe(() => world.dealHand(specialFirst(myPlayer.hand || []), {
      onTap: cardId => handleOnlinePick(cardId),
    }));
    if (selectedSpecialId) safe(() => world.setSelected(selectedSpecialId));
    st.players.forEach(p => safe(() => world.setDoses(seatIndex(p.id), p.doses || 0)));
  }
  ws.onopen = () => send(firstMsg);
  ws.onerror = () => { if (alive(token)) { toast('Não conectou — o servidor está rodando nesse endereço?', 4200, 'red'); } };
  ws.onclose = () => {
    if (alive(token) && screen.name === 'online') {
      toast('Conexão com o servidor caiu. Dá pra reconectar pela tela Online.', 4200, 'red');
    }
  };
  ws.onmessage = ev => {
    if (!alive(token)) { try { ws.close(); } catch (e) {} return; }
    let msg; try { msg = JSON.parse(ev.data); } catch (e) { return; }
    if (msg.type === 'welcome') {
      me = msg.playerId;
      try { localStorage.setItem('capotou_room', JSON.stringify({ code: msg.code, token: msg.token })); } catch (e) {}
      toast(`Você entrou na sala ${msg.code}`, 2600, 'green');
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
        if (e.type === 'capotou') { sfx.capotou(); const p = gameState?.players.find(x => x.id === e.pid); if (p) toast(`${p.name} capotou!`, 2600, 'pink'); }
        if (e.type === 'viraTrocou') toast('O vira trocou!', 2600, 'pink');
      }
    } else if (msg.type === 'emote') {
      if (msg.playerId !== me) {
        toast(`${msg.name}: ${msg.emote}`);
        safe(() => world.speech(seatIndex(msg.playerId), msg.emote));
      }
      sfx.emote();
    } else if (msg.type === 'error') {
      toast(msg.message || 'Erro no servidor', 2600, 'red');
      if (msg.code === 'room_not_found' || msg.code === 'bad_token') onlineSetup();
    }
  };
}

/* ---------------- BOOT ---------------- */
showMenu();
window.__capotou = {
  world, get save() { return save; }, get screen() { return screen.name; },
  get selectedSpecialId() { return selectedSpecialId; },
  setScenario: name => { save.equipped.scenario = name === 'praia' ? 'cenario-praia' : 'cenario-boteco'; persist(); applyCosmetics(); },
  showMenu,
};
