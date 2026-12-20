# Capotou! Boteco Mobile — Protocolo do servidor online

Servidor de Capote multiplayer, **autoritativo** (quem manda é o servidor: aposta
e carta são validadas pela lógica em `src/logic/capote.js`, e cada cliente só
recebe a própria mão). Sem dependências: WebSocket RFC 6455 implementado à mão
sobre `node:http` em `servidor/server.js`. O cliente usa o WebSocket nativo do
navegador; todas as mensagens são **JSON em frames de texto**, uma por frame,
sempre com campo `type`.

## Como rodar local

```bash
cd capotou-boteco-mobile
node servidor/server.js          # porta 8790 (ou env PORT)
```

Log de subida:

```
[capotou] servidor online ouvindo na porta 8790 (ws://localhost:8790)
[capotou] lógica do Capote: src/logic/capote.js | BOT_DELAY_MS=900 ABSENT_TIMEOUT_MS=8000
```

Variáveis de ambiente (todas opcionais):

| Env | Padrão | O que faz |
|---|---|---|
| `PORT` | `8790` | Porta HTTP+WebSocket (mesma porta). `0` = efêmera (testes). |
| `BOT_DELAY_MS` | `900` | Espera antes de cada turno de bot (e de ausente coberto). |
| `ABSENT_TIMEOUT_MS` | `8000` | Tempo desconectado até o bot jogar pelo ausente. |
| `NEXT_HAND_DELAY_MS` | `4000` | Pausa em `fimMao` antes de distribuir a próxima mão sozinho. |
| `HEARTBEAT_MS` | `30000` | Ping do servidor; 2 ciclos sem resposta = conexão cai. |
| `ROOM_TTL_MS` | `600000` | Sala de partida vazia é apagada depois disso. |
| `MAX_ROOMS` | `200` | Teto de salas simultâneas. |

HTTP (mesma porta, o jogo **não** é servido aqui):

- `GET /health` → `{"ok":true,"rooms":2,"logic":"src/logic/capote.js"}`
- `GET /` → texto simples explicando o servidor.

Teste real (2 clientes WebSocket de verdade, 1 mão inteira, emote, reconexão):

```bash
node testes/online.test.js
```

## Fluxo resumido

1. Host conecta e manda `create` → recebe `welcome` (código da sala de 4
   caracteres + `playerId` + `token`) e `lobby`.
2. Amigos conectam e mandam `join` com o código → `welcome` + `lobby` pra todos.
3. Host manda `start` → bots completam os assentos vazios → todos recebem
   `event` + `state` (cada um com a própria mão).
4. Na sua vez (`state.turn === seu playerId`): `bet` na fase `apostas`,
   `play` na fase `jogo`. Toda mudança gera `event` (se houver) + `state` novo.
5. `fimMao`: o servidor distribui a próxima mão sozinho após
   `NEXT_HAND_DELAY_MS` (host pode adiantar com `next`).
6. `fimPartida`: host manda `rematch` pra revanche na mesma sala.
7. Caiu a conexão? Reconecta e manda `reconnect` com `code` + `token`:
   retoma o assento e recebe `welcome` + `lobby` + `state` atual. Enquanto
   ausente, depois de `ABSENT_TIMEOUT_MS` um bot joga por você pra partida
   não travar.

Guarde `code` + `token` no cliente (ex.: `localStorage`) pra reconexão
automática. O token é segredo do assento: quem tem o token, senta no lugar.

## Mensagens cliente → servidor

### `create` — criar sala (você vira host)
```json
{ "type": "create", "name": "Joao", "seats": 4, "specials": true }
```
`seats`: 4 a 6. `specials`: cartas especiais ligadas/desligadas.
Resposta: `welcome` + `lobby`.

### `join` — entrar por código
```json
{ "type": "join", "code": "K7PX", "name": "Maria" }
```
Código é case-insensitive. Só entra antes do `start` e se houver assento.
Resposta: `welcome` + `lobby` (broadcast pra sala).

### `reconnect` — retomar assento
```json
{ "type": "reconnect", "code": "K7PX", "token": "9f2c…(hex de 32)" }
```
Resposta: `welcome` + `lobby` + `state` (se a partida já começou).
Se havia outra conexão viva nesse assento, ela é fechada.

### `start` — host inicia (bots completam)
```json
{ "type": "start" }
```

### `bet` — apostar vazas (fase `apostas`, na sua vez)
```json
{ "type": "bet", "bet": 2 }
```
De `0` a `handSize`. O último a apostar não pode fechar a soma
(`state.forbiddenBet` diz o valor proibido pra quem está apostando, ou `null`).

### `play` — jogar carta (fase `jogo`, na sua vez)
```json
{ "type": "play", "cardId": "7-paus" }
```
`cardId` é o `id` da carta na sua mão (especial: `"ESP:espelho"` etc.).

### `emote` — provocação pra mesa toda
```json
{ "type": "emote", "emote": "🍻" }
```
Até 16 caracteres; broadcast pra sala inteira, incluindo quem mandou.

### `next` — host adianta a próxima mão (fase `fimMao`)
```json
{ "type": "next" }
```
Opcional: sem isso o servidor avança sozinho após `NEXT_HAND_DELAY_MS`.

### `rematch` — host pede revanche (fase `fimPartida`)
```json
{ "type": "rematch" }
```
Nova partida na mesma sala, mesmos humanos e bots, doses zeradas.

### `leave` — sair da sala
```json
{ "type": "leave" }
```
No lobby, libera o assento (host passa pro próximo humano). Na partida, o
bot assume o assento na hora. Resposta: `{ "type": "left", "code": "K7PX" }`.

### `ping` — latência (opcional; o heartbeat do servidor é em frame WS)
```json
{ "type": "ping", "t": 123456 }
```
Resposta: `{ "type": "pong", "t": 123456 }`.

## Mensagens servidor → cliente

### `welcome` — você entrou (create/join/reconnect)
```json
{
  "type": "welcome", "code": "K7PX", "playerId": "p3", "token": "9f2c…",
  "hostId": "p3", "seats": 4, "specials": true, "started": false
}
```

### `lobby` — quem está na sala (broadcast a cada mudança)
```json
{
  "type": "lobby", "code": "K7PX", "hostId": "p3", "seats": 4,
  "specials": true, "started": false,
  "players": [
    { "id": "p3", "name": "Joao", "isBot": false, "personality": null,
      "connected": true, "host": true },
    { "id": "p4", "name": "Maria", "isBot": false, "personality": null,
      "connected": true, "host": false }
  ]
}
```
Depois do `start`, `players` inclui os bots (`isBot: true`, com
`personality`: `equilibrado`/`cauteloso`/`ousado`/`esperto`) e
`started: true`.

### `state` — estado da partida, personalizado (só a SUA mão)
Mandado pra cada jogador após qualquer mudança. Formato:

```json
{
  "type": "state", "code": "K7PX",
  "state": {
    "phase": "jogo",
    "you": "p3", "hostId": "p3", "seats": 4, "specials": true,
    "handNumber": 2, "handSize": 2, "handIndex": 1,
    "vira": { "id": "5-ouros", "rank": "5", "suit": "ouros", "sym": "♦", "red": true, "suitPower": 0 },
    "manilha": "6",
    "leader": "p4", "turn": "p3", "forbiddenBet": null,
    "trick": [ { "pid": "p4", "card": { "id": "K-paus", "rank": "K", "suit": "paus", "sym": "♣", "red": false, "suitPower": 3 } } ],
    "betOrder": ["p4", "p3", "bot5", "bot6"],
    "tricksPlayed": 0, "deckCount": 31, "winnerId": null,
    "players": [
      { "id": "p3", "name": "Joao", "isBot": false, "personality": "equilibrado",
        "hand": [ { "id": "7-paus", "rank": "7", "suit": "paus", "sym": "♣", "red": false, "suitPower": 3 },
                  { "id": "ESP:espelho", "special": "espelho", "rank": "ESP", "suit": null, "sym": "✦", "red": false, "suitPower": -1 } ],
        "handCount": 2, "bet": 1, "made": 0, "doses": 1, "alive": true,
        "connected": true, "absent": false, "host": true },
      { "id": "p4", "name": "Maria", "isBot": false, "personality": "equilibrado",
        "hand": [], "handCount": 1, "bet": 0, "made": 0, "doses": 0,
        "alive": true, "connected": true, "absent": false, "host": false }
    ]
  }
}
```

Campos que importam pro cliente:

- `phase`: `apostas` → `jogo` → `fimMao` → (próxima mão) … → `fimPartida`.
- `turn`: `playerId` de quem age agora (`null` entre mãos/no fim).
  É sua vez quando `turn === you`.
- `players[].hand`: **só a sua** vem preenchida; a dos outros é `[]` com
  `handCount` dizendo quantas cartas têm. Monte, semente e log interno
  nunca são enviados.
- `players[].bet` (`null` = ainda não apostou), `made` (vazas feitas),
  `doses` (4 = capotou, `alive: false`), `connected`/`absent`, `host`.
- `vira`/`manilha`, `trick` (cartas na mesa nesta vaza, na ordem jogada),
  `leader` (quem abriu a vaza), `handSize` (cartas comuns da mão; com
  especiais a mão tem `handSize + 1`), `handNumber` (1, 2, 3…),
  `forbiddenBet` (aposta proibida pro apostador da vez, ou `null`),
  `winnerId` (só em `fimPartida`).

Carta comum: `{ id:"7-paus", rank, suit, sym, red, suitPower }`.
Carta especial: `{ id:"ESP:espelho", special:"espelho"|"anula"|"dobro"|"viravira", rank:"ESP", suit:null, … }`.

### `event` — acontecimentos pra animação/som (antes do `state`)
```json
{ "type": "event", "code": "K7PX", "events": [ { "type": "play", "pid": "p4", "card": "K-paus" } ] }
```
Eventos da lógica: `bet`, `betsDone` (conforme a lógica emitir), `play`,
`trickWin`, `trickAnulada`, `viraTrocou`, `handEnd` (com `results`:
`pid/bet/made/err/doses/capotou`), `capotou`, `matchEnd`, `handStart`.
Eventos do servidor: `matchStart`, `handStart` (com `handNumber`),
`playerAbsent`, `playerBack`, `playerLeft`.
O cliente pode ignorar `event` e viver só de `state`; ele existe pra
animar a carta voando, tocar som, mostrar "capotou!", etc.

### `emote` — broadcast
```json
{ "type": "emote", "code": "K7PX", "playerId": "p4", "name": "Maria", "emote": "🍻" }
```

### `error` — algo deu errado, conexão continua viva
```json
{ "type": "error", "code": "invalid_bet", "message": "essa aposta fecharia a soma — proibida pro último" }
```
Códigos: `bad_json`, `bad_message`, `unknown_type`, `already_in_room`,
`not_in_room`, `room_not_found`, `room_full`, `match_started`, `bad_seats`,
`bad_token`, `server_full`, `not_host`, `no_match`, `invalid_bet`,
`invalid_play`, `not_hand_end`, `match_not_over`, `bad_emote`, `internal`.
Mensagem inválida nunca derruba o servidor nem a sala.

### `left` / `pong`
Confirmações de `leave` / `ping` (acima).

## Robustez (o que o servidor garante)

- Frame maior que 64 KB é recusado; fragmentação, ping/pong e close do
  RFC 6455 são tratados; máscara do cliente é desfeita.
- Sala de lobby vazia some na hora; sala de partida vazia fica guardada
  pra reconexão até `ROOM_TTL_MS`.
- Desconectado vira `absent: true` no `state`; passado
  `ABSENT_TIMEOUT_MS`, o bot aposta/joga por ele (e continua cobrindo
  enquanto estiver fora). Voltou, retoma o controle no ato.
- Limites: `MAX_ROOMS` salas, 4–6 assentos por sala, nome até 20 chars.

## Como o Joao jogaria com amigos (futuro deploy — NÃO feito)

Hoje é **só local**. Quando ele autorizar publicar, o caminho é:

1. Subir `servidor/server.js` num host Node (ex.: Render, mesmo esquema dos
   outros projetos dele) com `PORT` do ambiente — é um processo só, sem
   banco: as salas vivem na memória (restart = salas caem, partida recomeça).
2. O jogo (cliente) conecta em `wss://<endereço-do-servidor>` — o `wss`
   (TLS) quem fornece é o host; o código do servidor não muda.
3. Joao cria a sala no celular, manda o código de 4 caracteres pros amigos
   (WhatsApp etc.), eles entram pelo código, ele aperta iniciar e os bots
   completam se faltar gente.

Enquanto não houver deploy, dá pra testar na mesma rede: rodar o servidor
no PC e apontar o cliente pra `ws://<IP-do-PC-na-rede>:8790`.
