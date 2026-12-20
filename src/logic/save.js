// save.js — save v3, migração do v1, loja cosmética e conquistas.
// Lógica pura (sem localStorage: quem persiste é a camada de UI, usando
// SAVE_KEY_V3). claimReward é idempotente: recompensa nunca paga 2x.
// checkAchievements desbloqueia e já credita a recompensa via claimReward.

export const SAVE_KEY_V3 = 'capotou_save_v3';
export const SAVE_KEY_V1 = 'capotou_save_v1';

export const SHOP_ITEMS = [
  // Versos de carta (slot cardBack)
  { id: 'verso-classico', slot: 'cardBack', name: 'Verso do Boteco', desc: 'O clássico quadriculado da casa.', price: 0 },
  { id: 'verso-vermelho', slot: 'cardBack', name: 'Verso Vermelho Vivo', desc: 'Pra gritar truco com estilo.', price: 120 },
  { id: 'verso-dourado', slot: 'cardBack', name: 'Verso Dourado', desc: 'Brilha igual tampinha nova.', price: 350 },
  { id: 'verso-praia', slot: 'cardBack', name: 'Verso Maré Alta', desc: 'Ondinhas azuis no verso.', price: 220 },
  // Feltros da sinuca (slot felt)
  { id: 'feltro-verde', slot: 'felt', name: 'Feltro Verde Clássico', desc: 'O verde de sempre.', price: 0 },
  { id: 'feltro-azul', slot: 'felt', name: 'Feltro Azul Piscina', desc: 'Sinuca com cara de verão.', price: 180 },
  { id: 'feltro-vinho', slot: 'felt', name: 'Feltro Vinho da Casa', desc: 'Elegância de boteco antigo.', price: 260 },
  // Cenários (slot scenario)
  { id: 'cenario-boteco', slot: 'scenario', name: 'Boteco da Esquina', desc: 'Balcão, sinuca e conversa boa.', price: 0 },
  { id: 'cenario-praia', slot: 'scenario', name: 'Quiosque na Praia', desc: 'Pé na areia, carta na mão.', price: 500 },
  { id: 'cenario-festa', slot: 'scenario', name: 'Festa Junina', desc: 'Bandeirinhas e quentão (de mentira).', price: 400 },
  // Pacotes de emotes (slot emotePack)
  { id: 'emotes-basico', slot: 'emotePack', name: 'Emotes da Mesa', desc: '👍 😂 😱 e o clássico "corre!".', price: 0 },
  { id: 'emotes-blefe', slot: 'emotePack', name: 'Emotes do Blefe', desc: 'Pra fingir que tem manilha.', price: 150 },
  { id: 'emotes-campeao', slot: 'emotePack', name: 'Emotes de Campeão', desc: 'Pra comemorar sem dó.', price: 300 },
];
const shopById = (id) => SHOP_ITEMS.find((i) => i.id === id);
const SLOTS = ['cardBack', 'felt', 'scenario', 'emotePack'];
const DEFAULT_EQUIPPED = {
  cardBack: 'verso-classico', felt: 'feltro-verde',
  scenario: 'cenario-boteco', emotePack: 'emotes-basico',
};

export const ACHIEVEMENTS = [
  { id: 'primeira-partida', name: 'Chegou no Boteco', desc: 'Jogue sua primeira partida.', reward: 20,
    check: (s) => totalMatches(s) >= 1 },
  { id: 'primeira-vitoria', name: 'Primeira Rodada é Minha', desc: 'Vença uma partida qualquer.', reward: 30,
    check: (s) => totalWins(s) >= 1 },
  { id: 'capote-5', name: 'Rei do Capote', desc: 'Vença 5 partidas de Capote.', reward: 100,
    check: (s) => s.stats.capote.wins >= 5 },
  { id: 'truco-5', name: 'Gritou e Levou', desc: 'Vença 5 partidas de Truco.', reward: 100,
    check: (s) => s.stats.truco.wins >= 5 },
  { id: 'vinteum-3', name: 'Contador de Cartas', desc: 'Vença 3 duelos de 21.', reward: 80,
    check: (s) => s.stats.vinteum.wins >= 3 },
  { id: 'sinuca-3', name: 'Tacada Certeira', desc: 'Vença 3 partidas de Sinuca.', reward: 80,
    check: (s) => s.stats.sinuca.wins >= 3 },
  { id: 'veterano-50', name: 'Cliente Fiel', desc: 'Jogue 50 partidas no total.', reward: 200,
    check: (s) => totalMatches(s) >= 50 },
  { id: 'colecionador', name: 'Colecionador de Tampinha', desc: 'Tenha 5 itens cosméticos.', reward: 60,
    check: (s) => s.owned.length >= 5 },
];
const totalMatches = (s) => Object.values(s.stats).reduce((a, g) => a + g.matches, 0);
const totalWins = (s) => Object.values(s.stats).reduce((a, g) => a + g.wins, 0);

const emptyStats = () => ({
  capote: { matches: 0, wins: 0 }, truco: { matches: 0, wins: 0 },
  vinteum: { matches: 0, wins: 0 }, sinuca: { matches: 0, wins: 0 },
});

export function defaultSave() {
  return {
    version: 3,
    profile: { name: 'Jogador', avatarColor: '#f07f13' },
    tampinhas: 0,
    owned: Object.values(DEFAULT_EQUIPPED),
    equipped: { ...DEFAULT_EQUIPPED },
    settings: { quality: 'media', sound: true, music: true, vibrate: true, cameraSens: 1 },
    stats: emptyStats(),
    achievements: {},
    claimedRewards: [],
  };
}

const num = (v) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);

/** Limpa qualquer save (v3 corrompido ou v1) e devolve um v3 válido. */
export function sanitizeSave(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return defaultSave();
  if (raw.version === 1 || (raw.version == null && raw.stats && !raw.profile))
    return migrateSave(null, raw);
  const d = defaultSave();
  if (raw.profile && typeof raw.profile === 'object') {
    if (typeof raw.profile.name === 'string' && raw.profile.name.trim())
      d.profile.name = raw.profile.name.trim().slice(0, 24);
    if (typeof raw.profile.avatarColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw.profile.avatarColor))
      d.profile.avatarColor = raw.profile.avatarColor;
  }
  d.tampinhas = num(raw.tampinhas);
  if (Array.isArray(raw.owned))
    d.owned = [...new Set([...d.owned, ...raw.owned.filter((id) => shopById(id))])];
  if (raw.equipped && typeof raw.equipped === 'object') {
    for (const slot of SLOTS) {
      const id = raw.equipped[slot];
      const item = shopById(id);
      if (item && item.slot === slot && d.owned.includes(id)) d.equipped[slot] = id;
    }
  }
  if (raw.settings && typeof raw.settings === 'object') {
    const s = raw.settings;
    if (['baixa', 'media', 'alta'].includes(s.quality)) d.settings.quality = s.quality;
    d.settings.sound = s.sound !== false;
    d.settings.music = s.music !== false;
    d.settings.vibrate = s.vibrate !== false;
    if (typeof s.cameraSens === 'number' && Number.isFinite(s.cameraSens))
      d.settings.cameraSens = Math.max(0.3, Math.min(2.5, s.cameraSens));
  }
  if (raw.stats && typeof raw.stats === 'object') {
    for (const k of Object.keys(d.stats)) {
      const s = raw.stats[k];
      if (s && typeof s === 'object') {
        d.stats[k].matches = num(s.matches);
        d.stats[k].wins = Math.min(num(s.wins), d.stats[k].matches);
      }
    }
  }
  if (raw.achievements && typeof raw.achievements === 'object' && !Array.isArray(raw.achievements)) {
    for (const a of ACHIEVEMENTS) if (raw.achievements[a.id]) d.achievements[a.id] = true;
  }
  if (Array.isArray(raw.claimedRewards))
    d.claimedRewards = [...new Set(raw.claimedRewards.filter((x) => typeof x === 'string'))];
  return d;
}

/**
 * Migra pro v3. Se já existe v3 válido, ele manda (v1 só preenche stats
 * zeradas, pra não perder histórico antigo). Sem v3, constrói a partir do
 * v1 {settings:{sound,vibrate}, stats:{capote,sinuca}} — truco/vinteum
 * começam do zero (não existiam na Etapa 1).
 */
export function migrateSave(rawV3, rawV1) {
  if (rawV3 && typeof rawV3 === 'object' && rawV3.version === 3) {
    const save = sanitizeSave(rawV3);
    if (rawV1 && typeof rawV1 === 'object' && rawV1.stats) {
      for (const k of ['capote', 'sinuca']) {
        const s = rawV1.stats[k];
        if (s && save.stats[k].matches === 0 && num(s.matches) > 0) {
          save.stats[k].matches = num(s.matches);
          save.stats[k].wins = Math.min(num(s.wins), save.stats[k].matches);
        }
      }
    }
    return save;
  }
  const save = defaultSave();
  if (!rawV1 || typeof rawV1 !== 'object') return save;
  if (rawV1.settings && typeof rawV1.settings === 'object') {
    save.settings.sound = rawV1.settings.sound !== false;
    save.settings.vibrate = rawV1.settings.vibrate !== false;
  }
  if (rawV1.stats && typeof rawV1.stats === 'object') {
    for (const k of ['capote', 'sinuca']) {
      const s = rawV1.stats[k];
      if (s && typeof s === 'object') {
        save.stats[k].matches = num(s.matches);
        save.stats[k].wins = Math.min(num(s.wins), save.stats[k].matches);
      }
    }
  }
  return save;
}

/** Credita recompensa uma única vez por rewardId. Muta e devolve o save. */
export function claimReward(save, rewardId, amount) {
  if (!save || typeof save !== 'object') save = defaultSave();
  if (!Array.isArray(save.claimedRewards)) save.claimedRewards = [];
  if (typeof save.tampinhas !== 'number' || !Number.isFinite(save.tampinhas)) save.tampinhas = 0;
  const value = num(amount);
  if (save.claimedRewards.includes(rewardId)) return { save, granted: false, amount: 0 };
  save.claimedRewards.push(rewardId);
  save.tampinhas += value;
  return { save, granted: true, amount: value };
}

/** Compra item cosmético (equipa na hora). Muta o save. */
export function buyItem(save, itemId) {
  const item = shopById(itemId);
  if (!item) return { ok: false, error: 'item desconhecido', save };
  if (save.owned.includes(itemId)) {
    save.equipped[item.slot] = itemId;
    return { ok: true, alreadyOwned: true, save };
  }
  if (save.tampinhas < item.price)
    return { ok: false, error: `faltam ${item.price - save.tampinhas} tampinhas`, save };
  save.tampinhas -= item.price;
  save.owned.push(itemId);
  save.equipped[item.slot] = itemId;
  return { ok: true, save };
}

export function equipItem(save, itemId) {
  const item = shopById(itemId);
  if (!item) return { ok: false, error: 'item desconhecido', save };
  if (!save.owned.includes(itemId)) return { ok: false, error: 'você não tem esse item', save };
  save.equipped[item.slot] = itemId;
  return { ok: true, save };
}

/**
 * Desbloqueia conquistas novas, credita a recompensa (idempotente) e
 * devolve os ids recém-desbloqueados. Muta o save.
 */
export function checkAchievements(save) {
  const unlocked = [];
  for (const a of ACHIEVEMENTS) {
    if (!save.achievements[a.id] && a.check(save)) {
      save.achievements[a.id] = true;
      claimReward(save, `achievement:${a.id}`, a.reward);
      unlocked.push(a.id);
    }
  }
  return unlocked;
}
