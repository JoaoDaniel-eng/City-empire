# Capotou! Boteco Mobile 3D 🍻

Jogo de celular do Joao no clima do boteco brasileiro — mesa 3D em primeira
pessoa, personagens low-poly próprios, Capote, Truco, 21 e Sinuca jogáveis,
online com amigos por código de sala. Nome, personagens, artes e textos são
**próprios** (inspirado no gênero, sem copiar o Capote da Steam).
**No ar**: https://city-empire-6o3n.onrender.com — publicado em 2026-12-20
no serviço Render e no repositório que eram do City Empire, por decisão
explícita e confirmada do Joao de substituir o City Empire por este jogo.
O City Empire ficou arquivado na branch `arquivo/city-empire-2026-12-20`
deste repositório (commit `4f9c091f01051a6c6946e1eb911d5169de6f6ff1`, versão
1.26.0-beta) e o histórico git completo foi preservado. O plano gratuito do
Render dorme quando ocioso: a primeira abertura pode demorar um pouco.

## Como abrir e jogar

Abra **https://city-empire-6o3n.onrender.com** no celular e jogue — o
servidor entrega o jogo e o online no mesmo endereço. Também dá pra abrir o
**`capotou-3d.html`** direto no navegador: arquivo único (~0,7 MB), sem
dependências externas, funciona **offline** (online aí aponta pra
`ws://localhost:8790`). Arraste na tela
pra olhar ao redor da mesa. Save, tampinhas, cosméticos e ajustes ficam no
aparelho (`localStorage` v3, migrando as estatísticas da Etapa 1 2D).

A Etapa 1 2D continua preservada em `capotou-2d-etapa1.html` (e `capotou.html`).

## Modos

### 🃏 Capote (4 a 6 na mesa, bots com personalidade)
Baralho de truco (40), vira define a manilha (♦<♠<♥<♣ zap), mãos 1→5→1,
aposta de vazas com bloqueio do último apostador, erro = doses, 4 doses
capota e sai, último de pé vence. **Cartas especiais próprias** ligáveis
(1 por mão, joga no lugar de uma carta): *Espelho* (menor força vence a
vaza), *Anula* (ninguém faz a vaza), *Dobro* (vaza vencida conta 2),
*Vira-Vira* (troca o vira/manilha na hora). Emotes do jogador e provocações
dos bots em balões 3D.

### 🔥 Truco (paulista e mineiro, 1×1 e 2×2)
Placar até 12, gritar Truco/Seis/Nove/Doze com aceitar/correr/aumentar,
bots que blefam e respondem por força da mão + personalidade. Mineiro:
manilhas fixas 4♣ > 7♥ > A♠ > 7♦. Empates de vaza pelas regras clássicas;
**mão de 11** simplificada e declarada: vale 3 automática e ninguém grita
(os dois com 11: vale 1). No 2×2, sinais pro parceiro bot pelos emotes
(Brinde/Palmas = tô forte, Sono = tô fraco) — ele leva o sinal em conta
pra gritar.

### ♠️ 21 do Boteco (roguelike single-player)
Escada de 6 adversários com dificuldade crescente, 3 vidas, duelos de 21
(A=1/11, figuras=10, dealer para conforme o adversário). Entre duelos,
escolha 1 de 3 itens com efeitos reais: Olho no Monte (vê a próxima),
Troca-Troca, Guarda-Chuva de Palha (anula um estouro), Ferradura da Sorte
(+1 permanente), Dez na Manga, Outra Rodada (redistribui), Carta do
Vizinho (revela a escondida). Recompensa em tampinhas por duelo + bônus
por vidas restantes ao fechar a noite.

### 🎱 Sinuca 3D (bola 8 simplificada + treino livre)
Mesa 3D, mira arrastando com guia e bola fantasma, força e ajuste fino,
taco animado, física própria (colisões, tabelas, caçapas). Regras
declaradas: mesa aberta define lisas×listradas, continua ao encaçapar do
grupo, faltas (branca, sem contato, grupo errado primeiro) dão bola na
mão reposicionável, bola 8 por último (cedo = perde). Bot Seu Nestor mira
de verdade (bola fantasma) com erro imperfeito. Sem regra de tabela após
contato e sem anunciar caçapa da 8 (simplificações declaradas).

### 🌐 Online com amigos (Capote por código)
Servidor Node próprio em `servidor/` (WebSocket RFC 6455 sem dependências),
autoritativo, salas de 4–6 por código de 4 caracteres, bots completando,
reconexão por token, emotes. **Servidor oficial no ar** no mesmo endereço do jogo (o cliente já conecta na origem certa; o campo de endereço continua editável pra servidor próprio).
Pra rodar um servidor próprio: `node servidor/server.js` (serve o jogo em
`GET /`, saúde em `GET /health` e o WebSocket na mesma porta; env `PORT`).
Protocolo completo em `servidor/PROTOCOLO.md`.

## Progressão e cenários
- **Tampinhas** 🍾: moeda única ganha jogando (vitória rende mais),
  recompensa idempotente (nunca paga 2×). Loja só cosmética: versos de
  carta, feltros, cenários, emotes — sem vantagem, sem dinheiro real.
- **Cenários**: boteco detalhado (balcão, garrafas, neon, luminárias,
  ventilador, bandeirinhas) e **quiosque na praia** (guarda-sol, palmeiras,
  mar) — cosmético na loja; nos Ajustes dá pra visitar nesta sessão.
- Perfil (nome/cor), conquistas, estatísticas por modo, ajuda de cada modo.
- Qualidade gráfica Baixa/Média/Alta/Automática (por FPS), som, música
  ambiente e vibração configuráveis — tudo sintetizado, sem arquivos.

## Decisões tomadas (Joao delegou todas)
- Three.js + Vite com bundle single-file (mesma abordagem do Shopping
  Empire), HUD HTML sobre o canvas, câmera em primeira pessoa sentado.
- Elenco próprio de 8 frequentadores (Zé do Balcão, Dona Cida, Tonhão,
  Seu Nestor, Bia do Açaí, Rafa Moicano, Vovó Mirtes, Cabo Jorge) com
  animações procedurais: idle, jogar carta, beber, comemorar, capotar.
- Online sem dependência nova: WebSocket implementado à mão no servidor.
- Praia como cosmético comprável (500 tampinhas), visitável pelos Ajustes.

## Estrutura
```
capotou-3d.html          jogo completo (arquivo único, offline)
capotou-2d-etapa1.html   Etapa 1 2D preservada
src/main.js              HUD + controladores dos modos + cliente online
src/ui.css, src/audio.js interface e áudio sintetizado
src/logic/               lógica pura testável (capote, truco, 21, sinuca, save)
src/three/               cena 3D (world, cast, textures)
servidor/                servidor online + PROTOCOLO.md
testes/                  lógica, simulações, online, verificação de interface
capturas-3d/             capturas mobile/desktop da verificação
```

## Testes e verificação
```bash
node --test testes/logic3d.test.js   # lógica de todos os modos
node testes/simulacao3d.js           # 200 Capote + 200 Truco bot×bot
node testes/online.test.js           # 2 clientes reais, 1 mão inteira
node testes/verificar-3d.cjs         # interface real mobile+desktop
npm run build                        # regenera capotou-3d.html
```
Resultados da entrega (2026-12-20, após rodada de polimento visual:
oponentes em arco visíveis no retrato, fila de balões sem duplicar/sobrepor,
emotes recolhíveis fora da mão 3D, rostos livres do boné/cabelo e duelo do
21 reenquadrado; `capotou-3d.html` com 706.716 bytes): lógica **47/47**,
simulações bot×bot **400/400** (200 Capote + 200 Truco), online local
**25/25** checagens com 2 clientes reais jogando uma mão, interface real
mobile+desktop **13/13**
(menu, loja, apostar e jogar no Capote, responder/jogar no Truco, pedir
carta no 21, tacar na Sinuca, desktop, zero erros de console). FPS headless
~2 no lobby integrado (SwiftShader, sem GPU, CPU compartilhada — não é
previsão pro celular; qualidade Automática protege no aparelho). Capturas
conferidas visualmente em `capturas-3d/01..10`. Verificação headless
(Chromium/SwiftShader, sem GPU real) —
**sem teste em aparelho físico ainda**: o playtest no Galaxy A55 do Joao é
o próximo passo, junto da decisão dele sobre publicar e subir o servidor
online pra jogar com amigos de verdade.

## Limitações honestas
- Bots com habilidade fixa por personalidade (sem seletor de dificuldade).
- Salas online vivem na memória do servidor (restart derruba as partidas).
- Sinuca sem regra de tabela pós-contato nem anúncio de caçapa da 8.
- Mão de 11 do truco simplificada (sem mão de ferro).
- Performance medida só headless; qualidade Automática protege o A55,
  mas o FPS real só o playtest confirma.
