// server.js — Servidor online do Capotou! Boteco Mobile (Capote multiplayer).
//
// Sem dependências: WebSocket RFC 6455 mínimo implementado à mão sobre
// node:http (handshake, frames de texto, ping/pong, close, fragmentação,
// máscara do cliente). O cliente usa o WebSocket nativo do navegador.
//
// Rodar:  node servidor/server.js        (porta: env PORT, padrão 8790)
// Protocolo completo: servidor/PROTOCOLO.md
//
// A lógica do Capote vem de ../src/logic/capote.js (contrato ESM):
// createCapoteMatch/startHand/forbiddenBet/placeBet/botBet/playCard/
// botChooseCard/nextHand/publicState. O servidor é autoritativo: valida
// tudo pela lógica e só manda pra cada cliente a própria mão.

import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

// ---------------------------------------------------------------- config
const PORT = Number(process.env.PORT || 8790);
const BOT_DELAY_MS = Number(process.env.BOT_DELAY_MS || 900);
const ABSENT_TIMEOUT_MS = Number(process.env.ABSENT_TIMEOUT_MS || 8000);
const NEXT_HAND_DELAY_MS = Number(process.env.NEXT_HAND_DELAY_MS || 4000);
const HEARTBEAT_MS = Number(process.env.HEARTBEAT_MS || 30000);
const ROOM_TTL_MS = Number(process.env.ROOM_TTL_MS || 10 * 60 * 1000);
const MAX_ROOMS = Number(process.env.MAX_ROOMS || 200);
const MAX_MESSAGE_BYTES = 64 * 1024;

// personalidades válidas na lógica: equilibrado | cauteloso | ousado | esperto
const BOT_CAST = [
  { name: 'Zé do Balcão', personality: 'equilibrado' },
  { name: 'Dona Cida', personality: 'cauteloso' },
  { name: 'Tonhão', personality: 'ousado' },
  { name: 'Seu Nestor', personality: 'esperto' },
  { name: 'Rita do Caixa', personality: 'cauteloso' },
  { name: 'Mário da Esquina', personality: 'ousado' },
];
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // sem 0/O/1/I/L

// ------------------------------------------------- lógica do Capote (ESM)
let logic = null;
const logicSource = 'src/logic/capote.js';
async function loadLogic() {
  const needed = ['createCapoteMatch', 'startHand', 'placeBet', 'playCard', 'publicState'];
  const mod = await import('../src/logic/capote.js');
  if (!needed.every((fn) => typeof mod[fn] === 'function')) {
    throw new Error('src/logic/capote.js sem todas as funções do contrato');
  }
  logic = mod;
}

// ------------------------------------------------------- WebSocket mínimo
const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

function encodeFrame(opcode, payload) {
  const data = Buffer.isBuffer(payload) ? payload : Buffer.from(String(payload));
  const len = data.length;
  let header;
  if (len < 126) {
    header = Buffer.alloc(2);
    header[1] = len;
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  header[0] = 0x80 | opcode; // FIN + opcode
  return Buffer.concat([header, data]);
}

class WsConnection {
  constructor(socket, onMessage, onClose) {
    this.socket = socket;
    this.onMessage = onMessage;
    this.onClose = onClose;
    this.buffer = Buffer.alloc(0);
    this.fragments = [];
    this.fragmentOpcode = null;
    this.closed = false;
    this.lastSeen = Date.now();
    socket.on('data', (chunk) => this.feed(chunk));
    socket.on('close', () => this.finish());
    socket.on('error', () => this.finish());
  }

  feed(chunk) {
    this.buffer = Buffer.concat([this.buffer, chunk]);
    for (;;) {
      const frame = this.parseFrame();
      if (!frame) return; // frame incompleto: espera mais bytes
      if (frame === 'error') { this.close(1002); return; }
      this.handleFrame(frame);
      if (this.closed) return;
    }
  }

  parseFrame() {
    const buf = this.buffer;
    if (buf.length < 2) return null;
    const fin = (buf[0] & 0x80) !== 0;
    const opcode = buf[0] & 0x0f;
    const masked = (buf[1] & 0x80) !== 0;
    let len = buf[1] & 0x7f;
    let offset = 2;
    if (len === 126) {
      if (buf.length < offset + 2) return null;
      len = buf.readUInt16BE(offset); offset += 2;
    } else if (len === 127) {
      if (buf.length < offset + 8) return null;
      const big = buf.readBigUInt64BE(offset); offset += 8;
      if (big > BigInt(MAX_MESSAGE_BYTES)) return 'error';
      len = Number(big);
    }
    if (len > MAX_MESSAGE_BYTES) return 'error';
    let mask = null;
    if (masked) {
      if (buf.length < offset + 4) return null;
      mask = buf.subarray(offset, offset + 4); offset += 4;
    }
    if (buf.length < offset + len) return null;
    let payload = Buffer.from(buf.subarray(offset, offset + len));
    if (mask) for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i % 4];
    this.buffer = buf.subarray(offset + len);
    return { fin, opcode, payload };
  }

  handleFrame({ fin, opcode, payload }) {
    this.lastSeen = Date.now();
    if (opcode === 0x9) { this.sendFrame(0xA, payload); return; } // ping -> pong
    if (opcode === 0xA) return; // pong: heartbeat ok
    if (opcode === 0x8) { this.close(1000); return; } // close
    if (opcode === 0x1 || opcode === 0x2) { // texto / binário
      if (fin) this.deliver(opcode, payload);
      else { this.fragmentOpcode = opcode; this.fragments = [payload]; }
      return;
    }
    if (opcode === 0x0 && this.fragmentOpcode !== null) { // continuação
      this.fragments.push(payload);
      const total = this.fragments.reduce((s, f) => s + f.length, 0);
      if (total > MAX_MESSAGE_BYTES) { this.close(1009); return; }
      if (fin) {
        this.deliver(this.fragmentOpcode, Buffer.concat(this.fragments));
        this.fragments = [];
        this.fragmentOpcode = null;
      }
    }
  }

  deliver(opcode, payload) {
    if (opcode !== 0x1) return; // protocolo é JSON em texto; binário é ignorado
    try { this.onMessage(payload.toString('utf8')); }
    catch (err) { console.error('[capotou] erro ao tratar mensagem:', err); }
  }

  sendFrame(opcode, payload) {
    if (this.closed || this.socket.destroyed) return;
    try { this.socket.write(encodeFrame(opcode, payload)); } catch { /* socket morto */ }
  }

  send(obj) { this.sendFrame(0x1, JSON.stringify(obj)); }
  ping() { this.sendFrame(0x9, Buffer.alloc(0)); }

  close(code = 1000) {
    if (this.closed) return;
    const payload = Buffer.alloc(2);
    payload.writeUInt16BE(code, 0);
    this.sendFrame(0x8, payload);
    this.finish();
    try { this.socket.end(); } catch { /* já fechado */ }
  }

  finish() {
    if (this.closed) return;
    this.closed = true;
    try { this.onClose(); } catch (err) { console.error('[capotou] onClose:', err); }
  }
}

// ------------------------------------------------------------------ salas
const rooms = new Map(); // code -> room
let playerSeq = 0;

function makeCode() {
  for (let tries = 0; tries < 100; tries++) {
    let code = '';
    for (let i = 0; i < 4; i++) {
      code += CODE_ALPHABET[crypto.randomInt(CODE_ALPHABET.length)];
    }
    if (!rooms.has(code)) return code;
  }
  return null;
}

function cleanName(name) {
  const n = String(name ?? '').trim().slice(0, 20);
  return n || 'Jogador';
}

function newPlayer(name, isBot = false, personality = null) {
  playerSeq += 1;
  return {
    id: isBot ? `bot${playerSeq}` : `p${playerSeq}`,
    name: cleanName(name),
    isBot,
    personality,
    token: isBot ? null : crypto.randomBytes(16).toString('hex'),
    conn: null,
    connected: false,
    absentSince: null,
    left: false,
  };
}

function roomPlayers(room) { return room.players; }
function humanPlayers(room) { return room.players.filter((p) => !p.isBot); }
function connectedHumans(room) { return humanPlayers(room).filter((p) => p.connected); }

function lobbyPayload(room) {
  return {
    type: 'lobby',
    code: room.code,
    hostId: room.hostId,
    seats: room.seats,
    specials: room.specials,
    started: !!room.match,
    players: room.players.map((p) => ({
      id: p.id, name: p.name, isBot: p.isBot, personality: p.personality,
      connected: p.isBot ? true : p.connected, host: p.id === room.hostId,
    })),
  };
}

function broadcast(room, obj) {
  for (const p of humanPlayers(room)) if (p.conn && p.connected) p.conn.send(obj);
}
function broadcastLobby(room) { broadcast(room, lobbyPayload(room)); }

// Resolve turn/leader que podem vir como id (string) ou índice (número).
function resolvePid(match, value) {
  if (value === null || value === undefined) return null;
  if (match.players.some((p) => p.id === value)) return value;
  if (Number.isInteger(value) && match.players[value]) return match.players[value].id;
  return value;
}

// Estado que vai pro cliente: publicState da lógica + overlays do servidor,
// com a privacidade reforçada aqui (mão alheia nunca sai, mesmo se a lógica
// um dia vazar; a própria mão vem do estado autoritativo).
function stateFor(room, player) {
  const match = room.match;
  let pub = {};
  try { pub = logic.publicState(match, player.id) || {}; }
  catch (err) { console.error('[capotou] publicState falhou:', err); }

  const byId = new Map(match.players.map((p) => [p.id, p]));
  const pubPlayers = Array.isArray(pub.players) ? pub.players : match.players;
  const players = pubPlayers.map((pp) => {
    const auth = byId.get(pp.id) || {};
    const seat = room.players.find((p) => p.id === pp.id);
    const isSelf = pp.id === player.id;
    return {
      ...pp,
      id: pp.id,
      name: pp.name ?? auth.name ?? seat?.name,
      isBot: pp.isBot ?? auth.isBot ?? seat?.isBot ?? false,
      personality: pp.personality ?? auth.personality ?? seat?.personality ?? null,
      hand: isSelf ? (auth.hand ?? pp.hand ?? []) : [],
      handCount: Array.isArray(auth.hand) ? auth.hand.length : (pp.handCount ?? 0),
      bet: pp.bet ?? auth.bet ?? null,
      made: pp.made ?? auth.made ?? 0,
      doses: pp.doses ?? auth.doses ?? 0,
      alive: pp.alive ?? auth.alive ?? true,
      connected: seat ? (seat.isBot ? true : seat.connected) : true,
      absent: seat ? (!seat.isBot && !seat.connected) : false,
      host: pp.id === room.hostId,
    };
  });

  let forbidden = null;
  try {
    if (typeof logic.forbiddenBet === 'function') {
      forbidden = logic.forbiddenBet(match, resolvePid(match, match.turn));
    }
  } catch { forbidden = null; }

  // nunca vaza monte, semente do rng nem log interno, mesmo se publicState trouxer
  const { deck: _deck, rngState: _rngState, log: _log, ...pubSafe } = pub;
  return {
    ...pubSafe,
    phase: match.phase,
    players,
    vira: pub.vira ?? match.vira ?? null,
    manilha: pub.manilha ?? match.manilha ?? null,
    trick: pub.trick ?? match.trick ?? [],
    lastTrick: pub.lastTrick ?? match.lastTrick ?? null,
    leader: resolvePid(match, match.leader),
    turn: resolvePid(match, match.turn),
    handSize: match.handSize,
    handNumber: room.handNumber,
    matchId: room.matchId || null,
    winnerId: match.winnerId ?? null,
    forbiddenBet: forbidden,
    specials: room.specials,
    seats: room.seats,
    hostId: room.hostId,
    you: player.id,
  };
}

function broadcastState(room, events) {
  if (!room.match) return;
  if (events && events.length) broadcast(room, { type: 'event', code: room.code, events });
  for (const p of humanPlayers(room)) {
    if (p.conn && p.connected) {
      p.conn.send({ type: 'state', code: room.code, state: stateFor(room, p) });
    }
  }
}

// ------------------------------------------------------- turnos automáticos
function clearRoomTimers(room) {
  if (room.botTimer) { clearTimeout(room.botTimer); room.botTimer = null; }
  if (room.nextHandTimer) { clearTimeout(room.nextHandTimer); room.nextHandTimer = null; }
}

// botBet/botChooseCard podem só sugerir (retornar valor) ou já aplicar
// (retornar {ok}). Lidamos com os dois jeitos sem aplicar duas vezes.
function applyBotBet(room, pid) {
  const match = room.match;
  const player = match.players.find((p) => p.id === pid);
  const beforeBet = player.bet;
  const beforeTurn = match.turn;
  let result;
  try { result = typeof logic.botBet === 'function' ? logic.botBet(match, pid) : null; }
  catch (err) { console.error('[capotou] botBet falhou:', err); }
  if (player.bet !== beforeBet || match.turn !== beforeTurn || match.phase !== 'apostas') {
    return result && Array.isArray(result.events) ? result.events : [];
  }
  let n = null;
  if (Number.isInteger(result)) n = result;
  else if (result && Number.isInteger(result.bet)) n = result.bet;
  else if (result && Number.isInteger(result.n)) n = result.n;
  const candidates = n !== null ? [n] : [];
  for (let v = 0; v <= match.handSize; v++) if (!candidates.includes(v)) candidates.push(v);
  for (const v of candidates) {
    const r = logic.placeBet(match, pid, v);
    if (!r || r.ok !== false) return (r && r.events) || [];
  }
  return [];
}

function applyBotPlay(room, pid) {
  const match = room.match;
  const player = match.players.find((p) => p.id === pid);
  const beforeHand = Array.isArray(player.hand) ? player.hand.length : 0;
  const beforeTurn = match.turn;
  let result;
  try { result = typeof logic.botChooseCard === 'function' ? logic.botChooseCard(match, pid) : null; }
  catch (err) { console.error('[capotou] botChooseCard falhou:', err); }
  const afterHand = Array.isArray(player.hand) ? player.hand.length : 0;
  if (afterHand < beforeHand || match.turn !== beforeTurn || match.phase !== 'jogo') {
    return result && Array.isArray(result.events) ? result.events : [];
  }
  let cardId = null;
  if (typeof result === 'string') cardId = result;
  else if (result && typeof result === 'object') {
    cardId = result.cardId ?? result.id ?? result.card?.id ?? result.card ?? null;
  }
  const candidates = cardId !== null ? [cardId] : [];
  for (const c of player.hand || []) {
    const id = c && typeof c === 'object' ? c.id : c;
    if (id !== undefined && !candidates.includes(id)) candidates.push(id);
  }
  for (const id of candidates) {
    const r = logic.playCard(match, pid, id);
    if (!r || r.ok !== false) return (r && r.events) || [];
  }
  return [];
}

function scheduleAutomation(room) {
  clearRoomTimers(room);
  const match = room.match;
  if (!match) return;

  if (match.phase === 'fimMao') {
    room.nextHandTimer = setTimeout(() => {
      if (!rooms.has(room.code) || room.match !== match || match.phase !== 'fimMao') return;
      try {
        if (typeof logic.nextHand === 'function') logic.nextHand(match);
        // se nextHand só preparou e não distribuiu, distribui agora
        const dealt = match.players.some((p) => Array.isArray(p.hand) && p.hand.length > 0);
        if (!dealt && match.phase !== 'fimPartida') logic.startHand(match);
      } catch (err) { console.error('[capotou] nextHand falhou:', err); return; }
      room.handNumber += 1;
      broadcastState(room, [{ type: 'handStart', handNumber: room.handNumber }]);
      scheduleAutomation(room);
    }, NEXT_HAND_DELAY_MS);
    return;
  }
  if (match.phase !== 'apostas' && match.phase !== 'jogo') return;

  const turnId = resolvePid(match, match.turn);
  const seat = room.players.find((p) => p.id === turnId);
  if (!seat) return;
  const auth = match.players.find((p) => p.id === turnId);
  if (auth && auth.alive === false) return;

  let wait = null;
  if (seat.isBot || seat.left) wait = BOT_DELAY_MS;
  else if (!seat.connected) {
    const absentFor = Date.now() - (seat.absentSince || Date.now());
    wait = Math.max(BOT_DELAY_MS, ABSENT_TIMEOUT_MS - absentFor);
  }
  if (wait === null) return; // humano conectado: espera a jogada dele

  room.botTimer = setTimeout(() => {
    if (!rooms.has(room.code) || room.match !== match) return;
    if (resolvePid(match, match.turn) !== turnId) { scheduleAutomation(room); return; }
    if (!seat.isBot && !seat.left && seat.connected) return; // voltou a tempo
    let events = [];
    try {
      events = match.phase === 'apostas' ? applyBotBet(room, turnId) : applyBotPlay(room, turnId);
    } catch (err) { console.error('[capotou] turno automático falhou:', err); }
    broadcastState(room, events);
    scheduleAutomation(room);
  }, wait);
}

// ------------------------------------------------------------- partida
function startMatch(room) {
  // bots completam os assentos vazios (personalidades variadas)
  const usedNames = new Set(room.players.map((p) => p.name));
  let castIdx = 0;
  while (room.players.length < room.seats) {
    let cast = BOT_CAST[castIdx % BOT_CAST.length];
    castIdx += 1;
    if (usedNames.has(cast.name) && castIdx <= BOT_CAST.length * 2) continue;
    usedNames.add(cast.name);
    room.players.push(newPlayer(cast.name, true, cast.personality));
  }
  for (const p of room.players) p.left = false;

  const match = logic.createCapoteMatch({
    players: room.players.map((p) => ({
      id: p.id, name: p.name, personality: p.personality, isBot: p.isBot,
    })),
    specials: room.specials,
    rng: Math.random,
  });
  room.match = match;
  room.handNumber = 1;
  // Id estável da partida (revanche gera outro): o cliente usa pra
  // recompensa idempotente — reconectar não paga de novo.
  room.matchSeq = (room.matchSeq || 0) + 1;
  room.matchId = `${room.code}-${room.matchSeq}-${Date.now().toString(36)}`;
  const alreadyDealt = match.players.some((p) => Array.isArray(p.hand) && p.hand.length > 0);
  if (!alreadyDealt) logic.startHand(match);
  broadcastLobby(room);
  broadcastState(room, [{ type: 'matchStart', handNumber: 1, matchId: room.matchId }]);
  scheduleAutomation(room);
}

function cleanupRoomIfDead(room) {
  if (connectedHumans(room).length > 0) return;
  if (!room.match) {
    clearRoomTimers(room);
    rooms.delete(room.code);
    console.log(`[capotou] sala ${room.code} removida (lobby vazio). Salas: ${rooms.size}`);
  } else if (!room.emptySince) {
    room.emptySince = Date.now(); // partida fica guardada pra reconexão até o TTL
  }
}

// --------------------------------------------------------- mensagens
function sendError(conn, code, message) {
  conn.send({ type: 'error', code, message });
}

function attach(conn, room, player) {
  if (player.conn && player.conn !== conn) player.conn.close(1000); // sessão antiga cai
  player.conn = conn;
  player.connected = true;
  player.absentSince = null;
  player.left = false;
  conn.session = { room, player };
  room.emptySince = null;
}

function sendWelcome(conn, room, player) {
  conn.send({
    type: 'welcome',
    code: room.code,
    playerId: player.id,
    token: player.token,
    hostId: room.hostId,
    seats: room.seats,
    specials: room.specials,
    started: !!room.match,
  });
  conn.send(lobbyPayload(room));
  if (room.match) conn.send({ type: 'state', code: room.code, state: stateFor(room, player) });
}

function handleMessage(conn, raw) {
  let msg;
  try { msg = JSON.parse(raw); }
  catch { sendError(conn, 'bad_json', 'Mensagem não é JSON válido.'); return; }
  if (!msg || typeof msg.type !== 'string') {
    sendError(conn, 'bad_message', 'Mensagem sem campo "type".');
    return;
  }

  const session = conn.session;
  try {
    switch (msg.type) {
      case 'create': {
        if (session) { sendError(conn, 'already_in_room', 'Você já está numa sala.'); return; }
        if (rooms.size >= MAX_ROOMS) { sendError(conn, 'server_full', 'Servidor lotado de salas.'); return; }
        const seats = Number(msg.seats ?? 4);
        if (!Number.isInteger(seats) || seats < 4 || seats > 6) {
          sendError(conn, 'bad_seats', 'Assentos devem ser de 4 a 6.');
          return;
        }
        const code = makeCode();
        if (!code) { sendError(conn, 'server_full', 'Não consegui gerar código de sala.'); return; }
        const host = newPlayer(msg.name);
        const room = {
          code, seats, specials: !!msg.specials, hostId: host.id,
          players: [host], match: null, handNumber: 0,
          botTimer: null, nextHandTimer: null, emptySince: null,
          createdAt: Date.now(),
        };
        rooms.set(code, room);
        attach(conn, room, host);
        console.log(`[capotou] sala ${code} criada por ${host.name} (${seats} assentos, especiais ${room.specials ? 'on' : 'off'}). Salas: ${rooms.size}`);
        sendWelcome(conn, room, host);
        return;
      }
      case 'join': {
        if (session) { sendError(conn, 'already_in_room', 'Você já está numa sala.'); return; }
        const room = rooms.get(String(msg.code ?? '').trim().toUpperCase());
        if (!room) { sendError(conn, 'room_not_found', 'Sala não encontrada. Confere o código.'); return; }
        if (room.match) { sendError(conn, 'match_started', 'A partida já começou nessa sala.'); return; }
        if (room.players.length >= room.seats) { sendError(conn, 'room_full', 'Sala cheia.'); return; }
        const player = newPlayer(msg.name);
        room.players.push(player);
        attach(conn, room, player);
        console.log(`[capotou] ${player.name} entrou na sala ${room.code} (${room.players.length}/${room.seats}).`);
        sendWelcome(conn, room, player);
        broadcastLobby(room);
        return;
      }
      case 'reconnect': {
        if (session) { sendError(conn, 'already_in_room', 'Você já está numa sala.'); return; }
        const room = rooms.get(String(msg.code ?? '').trim().toUpperCase());
        if (!room) { sendError(conn, 'room_not_found', 'Sala não encontrada.'); return; }
        const player = humanPlayers(room).find((p) => p.token && p.token === msg.token);
        if (!player) { sendError(conn, 'bad_token', 'Token de reconexão inválido.'); return; }
        attach(conn, room, player);
        console.log(`[capotou] ${player.name} reconectou na sala ${room.code}.`);
        sendWelcome(conn, room, player);
        broadcastLobby(room);
        if (room.match) broadcastState(room, [{ type: 'playerBack', playerId: player.id }]);
        scheduleAutomation(room);
        return;
      }
      case 'start': {
        if (!session) { sendError(conn, 'not_in_room', 'Entre numa sala primeiro.'); return; }
        const { room, player } = session;
        if (player.id !== room.hostId) { sendError(conn, 'not_host', 'Só o host inicia a partida.'); return; }
        if (room.match && room.match.phase !== 'fimPartida') {
          sendError(conn, 'match_started', 'A partida já está rolando.');
          return;
        }
        room.match = null;
        console.log(`[capotou] partida iniciada na sala ${room.code} (${connectedHumans(room).length} humanos, bots completam até ${room.seats}).`);
        startMatch(room);
        return;
      }
      case 'rematch': {
        if (!session) { sendError(conn, 'not_in_room', 'Entre numa sala primeiro.'); return; }
        const { room, player } = session;
        if (player.id !== room.hostId) { sendError(conn, 'not_host', 'Só o host pede revanche.'); return; }
        if (!room.match || room.match.phase !== 'fimPartida') {
          sendError(conn, 'match_not_over', 'A revanche é depois do fim da partida.');
          return;
        }
        room.match = null;
        console.log(`[capotou] revanche na sala ${room.code}.`);
        startMatch(room);
        return;
      }
      case 'next': { // host adianta a próxima mão (senão avança sozinho)
        if (!session) { sendError(conn, 'not_in_room', 'Entre numa sala primeiro.'); return; }
        const { room, player } = session;
        if (player.id !== room.hostId) { sendError(conn, 'not_host', 'Só o host adianta a mão.'); return; }
        if (!room.match || room.match.phase !== 'fimMao') {
          sendError(conn, 'not_hand_end', 'Não estamos entre mãos.');
          return;
        }
        clearRoomTimers(room);
        logic.nextHand(room.match);
        const dealt = room.match.players.some((p) => Array.isArray(p.hand) && p.hand.length > 0);
        if (!dealt && room.match.phase !== 'fimPartida') logic.startHand(room.match);
        room.handNumber += 1;
        broadcastState(room, [{ type: 'handStart', handNumber: room.handNumber }]);
        scheduleAutomation(room);
        return;
      }
      case 'bet': {
        if (!session?.room.match) { sendError(conn, 'no_match', 'Nenhuma partida rolando.'); return; }
        const { room, player } = session;
        const n = Number(msg.bet ?? msg.n);
        const r = logic.placeBet(room.match, player.id, n);
        if (r && r.ok === false) { sendError(conn, 'invalid_bet', r.error || 'Aposta inválida.'); return; }
        broadcastState(room, (r && r.events) || []);
        scheduleAutomation(room);
        return;
      }
      case 'play': {
        if (!session?.room.match) { sendError(conn, 'no_match', 'Nenhuma partida rolando.'); return; }
        const { room, player } = session;
        const cardId = msg.cardId ?? msg.card?.id ?? msg.card;
        const r = logic.playCard(room.match, player.id, cardId);
        if (r && r.ok === false) { sendError(conn, 'invalid_play', r.error || 'Jogada inválida.'); return; }
        broadcastState(room, (r && r.events) || []);
        scheduleAutomation(room);
        return;
      }
      case 'emote': {
        if (!session) { sendError(conn, 'not_in_room', 'Entre numa sala primeiro.'); return; }
        const emote = String(msg.emote ?? msg.emoji ?? '').slice(0, 16);
        if (!emote) { sendError(conn, 'bad_emote', 'Emote vazio.'); return; }
        broadcast(session.room, {
          type: 'emote', code: session.room.code,
          playerId: session.player.id, name: session.player.name, emote,
        });
        return;
      }
      case 'leave': {
        if (!session) { sendError(conn, 'not_in_room', 'Você não está numa sala.'); return; }
        const { room, player } = session;
        conn.session = null;
        player.conn = null;
        player.connected = false;
        player.absentSince = Date.now();
        if (!room.match) {
          room.players = room.players.filter((p) => p.id !== player.id);
          if (room.hostId === player.id && humanPlayers(room).length) {
            room.hostId = humanPlayers(room)[0].id;
          }
          console.log(`[capotou] ${player.name} saiu do lobby ${room.code}.`);
          broadcastLobby(room);
          cleanupRoomIfDead(room);
        } else {
          player.left = true; // bot joga por ele pra partida não travar
          console.log(`[capotou] ${player.name} saiu da partida ${room.code} (bot assume o assento).`);
          broadcastState(room, [{ type: 'playerLeft', playerId: player.id }]);
          scheduleAutomation(room);
          cleanupRoomIfDead(room);
        }
        conn.send({ type: 'left', code: room.code });
        return;
      }
      case 'ping': {
        conn.send({ type: 'pong', t: msg.t ?? null });
        return;
      }
      default:
        sendError(conn, 'unknown_type', `Tipo de mensagem desconhecido: ${msg.type}`);
    }
  } catch (err) {
    console.error('[capotou] erro tratando', msg.type, err);
    sendError(conn, 'internal', 'Erro interno do servidor (a sala continua de pé).');
  }
}

function handleDisconnect(conn) {
  const session = conn.session;
  conn.session = null;
  if (!session) return;
  const { room, player } = session;
  if (player.conn !== conn) return; // já reconectou em outra conexão
  player.conn = null;
  player.connected = false;
  player.absentSince = Date.now();
  console.log(`[capotou] ${player.name} desconectou da sala ${room.code} (ausente; bot cobre após ${ABSENT_TIMEOUT_MS}ms se for a vez dele).`);
  if (room.match) {
    broadcastState(room, [{ type: 'playerAbsent', playerId: player.id }]);
    scheduleAutomation(room);
  } else {
    broadcastLobby(room);
  }
  cleanupRoomIfDead(room);
}

// ------------------------------------------------------------------ HTTP
export async function createCapoteServer() {
  await loadLogic();
  const connections = new Set();

  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname === '/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, game: 'capotou', version: '1.11.0', rooms: rooms.size, logic: logicSource }));
      return;
    }
    if (url.pathname === '/' || url.pathname === '/index.html' || url.pathname === '/capotou-3d.html') {
      // O jogo (arquivo único) é servido no mesmo endereço do WebSocket:
      // em produção, abrir o link já joga e o online conecta na mesma origem.
      try {
        const gamePath = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'capotou-3d.html');
        const html = fs.readFileSync(gamePath);
        res.writeHead(200, {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-cache',
          'Content-Length': html.length,
        });
        res.end(req.method === 'HEAD' ? undefined : html);
      } catch (err) {
        console.error('[capotou] capotou-3d.html não encontrado:', err.message);
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('jogo não encontrado no servidor\n');
      }
      return;
    }
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('não encontrado\n');
  });

  server.on('upgrade', (req, socket) => {
    const key = req.headers['sec-websocket-key'];
    if (!key || String(req.headers.upgrade || '').toLowerCase() !== 'websocket') {
      socket.write('HTTP/1.1 400 Bad Request\r\n\r\n');
      socket.destroy();
      return;
    }
    const accept = crypto.createHash('sha1').update(key + WS_GUID).digest('base64');
    socket.write(
      'HTTP/1.1 101 Switching Protocols\r\n' +
      'Upgrade: websocket\r\n' +
      'Connection: Upgrade\r\n' +
      `Sec-WebSocket-Accept: ${accept}\r\n\r\n`,
    );
    socket.setNoDelay(true);
    const conn = new WsConnection(
      socket,
      (raw) => handleMessage(conn, raw),
      () => { connections.delete(conn); handleDisconnect(conn); },
    );
    conn.session = null;
    connections.add(conn);
  });

  // heartbeat: ping periódico; quem não responde nada há 2 ciclos cai
  const heartbeat = setInterval(() => {
    const now = Date.now();
    for (const conn of connections) {
      if (now - conn.lastSeen > HEARTBEAT_MS * 2) conn.close(1001);
      else conn.ping();
    }
    // salas de partida vazias há muito tempo são limpas
    for (const room of [...rooms.values()]) {
      if (room.emptySince && now - room.emptySince > ROOM_TTL_MS) {
        clearRoomTimers(room);
        rooms.delete(room.code);
        console.log(`[capotou] sala ${room.code} removida (vazia há mais de ${ROOM_TTL_MS}ms). Salas: ${rooms.size}`);
      }
    }
  }, Math.min(HEARTBEAT_MS, 30000));
  heartbeat.unref?.();

  return { server, rooms };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const { server } = await createCapoteServer();
  server.listen(PORT, () => {
    const actual = server.address().port;
    console.log(`[capotou] servidor online ouvindo na porta ${actual} (ws://localhost:${actual})`);
    console.log(`[capotou] lógica do Capote: ${logicSource} | BOT_DELAY_MS=${BOT_DELAY_MS} ABSENT_TIMEOUT_MS=${ABSENT_TIMEOUT_MS}`);
    console.log('[capotou] saúde: GET /health — protocolo: servidor/PROTOCOLO.md');
  });
}
