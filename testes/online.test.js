// online.test.js — Teste real do servidor online do Capotou!
// Sobe servidor/server.js em porta efêmera (BOT_DELAY_MS=10), conecta 2
// clientes WebSocket de verdade (WebSocket global do Node), cria sala,
// entra por código, host inicia (bots completam), os dois apostam/jogam
// automaticamente até completar pelo menos 1 mão inteira, confere privacidade
// das mãos, emote, reconexão no meio da partida, mensagens inválidas e /health.
// Rodar: node testes/online.test.js   (exit 0 = passou)

import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const serverPath = path.join(here, '..', 'servidor', 'server.js');

let checks = 0;
let failures = 0;
function check(cond, label) {
  checks += 1;
  if (cond) console.log(`  ok ${checks} - ${label}`);
  else { failures += 1; console.log(`  FALHOU ${checks} - ${label}`); }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class Client {
  constructor(name) {
    this.name = name;
    this.messages = [];
    this.waiters = [];
    this.autoPlay = false;
    this.playerId = null;
    this.token = null;
    this.code = null;
    this.lastState = null;
    this.sawOwnHand = false;
    this.leakedHand = false;
    this.sawHandEnd = false;
    this.betsSent = 0;
    this.playsSent = 0;
  }

  connect(url) {
    return new Promise((resolve, reject) => {
      this.ws = new WebSocket(url);
      this.ws.addEventListener('open', resolve);
      this.ws.addEventListener('error', reject);
      this.ws.addEventListener('message', (ev) => this.onMessage(JSON.parse(ev.data)));
    });
  }

  onMessage(msg) {
    this.messages.push(msg);
    if (msg.type === 'welcome') {
      this.playerId = msg.playerId;
      this.token = msg.token;
      this.code = msg.code;
    }
    if (msg.type === 'state') {
      this.lastState = msg.state;
      const me = msg.state.players.find((p) => p.id === this.playerId);
      if (me && Array.isArray(me.hand) && me.hand.length > 0) this.sawOwnHand = true;
      for (const p of msg.state.players) {
        if (p.id !== this.playerId && Array.isArray(p.hand) && p.hand.length > 0) {
          this.leakedHand = true;
        }
      }
      if (msg.state.phase === 'fimMao' || msg.state.phase === 'fimPartida') {
        this.sawHandEnd = true;
      }
      if (this.autoPlay) this.maybeAct(msg.state);
    }
    this.waiters = this.waiters.filter(({ pred, resolve }) => {
      if (pred(msg)) { resolve(msg); return false; }
      return true;
    });
  }

  maybeAct(state) {
    if (state.turn !== this.playerId) return;
    const me = state.players.find((p) => p.id === this.playerId);
    if (!me || me.alive === false) return;
    if (state.phase === 'apostas' && (me.bet === null || me.bet === undefined)) {
      let n = 0;
      if (state.forbiddenBet === n) n = Math.min(state.handSize, n + 1);
      this.betsSent += 1;
      this.send({ type: 'bet', bet: n });
    } else if (state.phase === 'jogo' && me.hand.length > 0) {
      const card = me.hand[0];
      this.playsSent += 1;
      this.send({ type: 'play', cardId: typeof card === 'object' ? card.id : card });
    }
  }

  send(obj) { this.ws.send(JSON.stringify(obj)); }
  sendRaw(raw) { this.ws.send(raw); }

  waitFor(pred, label, timeoutMs = 15000) {
    const found = this.messages.find(pred);
    if (found) return Promise.resolve(found);
    return new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error(`${this.name}: timeout esperando ${label}`)), timeoutMs);
      this.waiters.push({
        pred,
        resolve: (m) => { clearTimeout(timer); resolve(m); },
      });
    });
  }

  close() { try { this.ws.close(); } catch { /* já fechado */ } }
}

async function main() {
  const child = spawn(process.execPath, [serverPath], {
    env: {
      ...process.env,
      PORT: '0',
      BOT_DELAY_MS: '10',
      ABSENT_TIMEOUT_MS: '600',
      NEXT_HAND_DELAY_MS: '700',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let serverLog = '';
  const port = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('servidor não subiu: ' + serverLog)), 10000);
    child.stdout.on('data', (d) => {
      serverLog += d;
      const m = serverLog.match(/ouvindo na porta (\d+)/);
      if (m) { clearTimeout(timer); resolve(Number(m[1])); }
    });
    child.stderr.on('data', (d) => { serverLog += d; });
    child.on('exit', (c) => reject(new Error(`servidor saiu (${c}): ${serverLog}`)));
  });
  console.log(`servidor de teste na porta ${port}`);
  console.log('usando a lógica oficial src/logic/capote.js');

  const wsUrl = `ws://127.0.0.1:${port}`;
  const ana = new Client('Ana');
  const beto = new Client('Beto');
  try {
    // /health e /
    const health = await (await fetch(`http://127.0.0.1:${port}/health`)).json();
    check(health.ok === true && health.rooms === 0, '/health responde {ok:true, rooms:0}');
    const root = await (await fetch(`http://127.0.0.1:${port}/`)).text();
    check(/Capotou/.test(root), 'GET / explica o servidor em texto simples');

    // criar sala
    await ana.connect(wsUrl);
    ana.send({ type: 'create', name: 'Ana', seats: 4, specials: false });
    const welcome = await ana.waitFor((m) => m.type === 'welcome', 'welcome do host');
    check(/^[A-Z2-9]{4}$/.test(welcome.code), `sala criada com código curto (${welcome.code})`);
    check(!!welcome.token && !!welcome.playerId, 'host recebe playerId + token de reconexão');
    check(welcome.hostId === welcome.playerId, 'quem cria é o host');

    // código errado não entra
    const intruso = new Client('Intruso');
    await intruso.connect(wsUrl);
    intruso.send({ type: 'join', code: 'ZZZZ', name: 'Intruso' });
    const errJoin = await intruso.waitFor((m) => m.type === 'error', 'erro de código errado');
    check(errJoin.code === 'room_not_found', 'entrar com código errado dá erro room_not_found');
    intruso.close();

    // segundo jogador entra por código
    await beto.connect(wsUrl);
    beto.send({ type: 'join', code: welcome.code.toLowerCase(), name: 'Beto' });
    const welcome2 = await beto.waitFor((m) => m.type === 'welcome', 'welcome do 2º jogador');
    check(welcome2.code === welcome.code, '2º jogador entrou pelo código (minúsculo aceito)');
    const lobby = await ana.waitFor(
      (m) => m.type === 'lobby' && m.players.length === 2, 'lobby com 2 jogadores');
    check(lobby.players.some((p) => p.name === 'Beto'), 'lobby do host mostra o Beto');

    // mensagem inválida não derruba nada
    ana.sendRaw('isto não é json{{{');
    ana.send({ type: 'tipo-que-nao-existe' });
    const errBad = await ana.waitFor((m) => m.type === 'error' && m.code === 'bad_json', 'erro bad_json');
    check(!!errBad, 'JSON inválido vira erro, sem derrubar a conexão');
    await ana.waitFor((m) => m.type === 'error' && m.code === 'unknown_type', 'erro unknown_type');
    check(true, 'tipo desconhecido vira erro unknown_type');

    // não-host não inicia
    beto.send({ type: 'start' });
    const errHost = await beto.waitFor((m) => m.type === 'error' && m.code === 'not_host', 'erro not_host');
    check(!!errHost, 'só o host inicia a partida');

    // host inicia: bots completam até 4
    ana.autoPlay = true;
    beto.autoPlay = true;
    ana.send({ type: 'start' });
    const firstState = await ana.waitFor((m) => m.type === 'state', 'primeiro state');
    check(firstState.state.players.length === 4, 'bots completaram os assentos (4 jogadores)');
    check(firstState.state.players.filter((p) => p.isBot).length === 2, '2 bots com nomes/personalidades da casa');
    check(['apostas', 'jogo'].includes(firstState.state.phase), `partida começou (fase ${firstState.state.phase})`);

    // emote broadcast pros dois
    ana.send({ type: 'emote', emote: '🍻' });
    const emoteBeto = await beto.waitFor((m) => m.type === 'emote', 'emote no Beto');
    check(emoteBeto.emote === '🍻' && emoteBeto.playerId === ana.playerId, 'emote da Ana chegou no Beto');
    await ana.waitFor((m) => m.type === 'emote', 'emote ecoado na Ana');
    check(true, 'emote também volta pra quem mandou');

    // reconexão do Beto no meio da partida
    await sleep(150);
    const betoId = beto.playerId;
    const betoToken = beto.token;
    beto.close();
    await sleep(150);
    const beto2 = new Client('Beto (reconectado)');
    beto2.autoPlay = true;
    // herda contadores/flags pra checagem final
    beto2.sawOwnHand = beto.sawOwnHand;
    await beto2.connect(wsUrl);
    beto2.send({ type: 'reconnect', code: welcome.code, token: betoToken });
    const welcomeBack = await beto2.waitFor((m) => m.type === 'welcome', 'welcome da reconexão');
    check(welcomeBack.playerId === betoId, 'reconexão retoma o mesmo assento (mesmo playerId)');
    const stateBack = await beto2.waitFor((m) => m.type === 'state', 'state após reconectar');
    check(!!stateBack.state, 'reconectado recebe o estado atual da partida');

    // joga até completar pelo menos 1 mão inteira
    const deadline = Date.now() + 25000;
    while (Date.now() < deadline && !ana.sawHandEnd && !beto2.sawHandEnd) {
      await sleep(100);
      // se a mão virou e o auto-play perdeu um turno, cutuca com o último estado
      if (ana.lastState) ana.maybeAct(ana.lastState);
      if (beto2.lastState) beto2.maybeAct(beto2.lastState);
    }
    check(ana.sawHandEnd || beto2.sawHandEnd, 'pelo menos 1 mão inteira foi completada pelas mensagens');
    check(ana.betsSent + beto.betsSent + beto2.betsSent >= 1, 'apostas foram feitas pelos clientes');
    check(ana.playsSent + beto.playsSent + beto2.playsSent >= 1, 'cartas foram jogadas pelos clientes');

    // privacidade das mãos
    check(ana.sawOwnHand, 'Ana recebeu a própria mão');
    check(beto.sawOwnHand || beto2.sawOwnHand, 'Beto recebeu a própria mão');
    check(!ana.leakedHand && !beto.leakedHand && !beto2.leakedHand,
      'nenhum cliente recebeu carta da mão de outro jogador');

    // /health com sala viva
    const health2 = await (await fetch(`http://127.0.0.1:${port}/health`)).json();
    check(health2.ok === true && health2.rooms === 1, '/health mostra 1 sala durante a partida');

    ana.close();
    beto2.close();
  } finally {
    child.kill('SIGTERM');
    await sleep(200);
    if (!child.killed) child.kill('SIGKILL');
  }

  console.log(`\n${checks - failures}/${checks} checagens passaram (com a lógica oficial)`);
  if (failures > 0) process.exit(1);
}

const watchdog = setTimeout(() => {
  console.error('TIMEOUT geral do teste online');
  process.exit(2);
}, 60000);
watchdog.unref?.();

main().catch((err) => {
  console.error('ERRO no teste online:', err);
  process.exit(1);
});
