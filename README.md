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
Mesa profissional 3D (feltro com trama, madeira com veios, borrachas com
perfil, caçapas profundas com mandíbula, luminária sobre a mesa) e bolas
de resina polida numeradas com reflexo de ambiente. Física realista de
bola sólida: timestep fixo de 480 Hz independente de FPS, conservação de
momento, restituição bola-bola 0,96 e tabela 0,75, atrito em dois regimes
(deslizamento → rolamento), efeito completo (follow/draw/english pelo
ponto de contato no seletor da branca), throw, efeito de tabela e
caçapas com boca — mesa física e visual alinhadas numa escala única.
Mira 3D completa (v1.3.1): faixa amarela com espessura real do centro da
branca até o primeiro contato, bola fantasma translúcida do tamanho real
com anel e marcador de contato, anel ciano na primeira bola atingida,
faixa ciano da direção do alvo, laranja pós-colisão e magenta nos rebotes
— guia analítico instantâneo (mesma geometria da física) respondendo no
frame do arrasto/mouse e previsão pelo mesmo stepper refinando
pós-colisão/rebote, assistências desligáveis uma a uma nos Ajustes
(ligadas por padrão). Câmera de tacada
atrás da branca + 1ª/3ª pessoa, superior, livre e fixa, taco detalhado
sincronizado (a física começa no contato visual) e Seu Nestor presente
na mesa mirando visível. Regras declaradas: mesa aberta define
lisas×listradas, continua ao encaçapar do grupo, faltas (branca, sem
contato, grupo errado primeiro) dão bola na mão validada, bola 8 por
último (cedo, com falta ou com scratch = perde). Sem regra de tabela
após contato e sem anunciar caçapa da 8 (simplificações declaradas).

### 🌐 Online com amigos (Capote por código)
Servidor Node próprio em `servidor/` (WebSocket RFC 6455 sem dependências),
autoritativo, salas de 4–6 por código de 4 caracteres, bots completando,
reconexão por token, emotes. **Servidor oficial no ar** no mesmo endereço do jogo (o cliente já conecta na origem certa; o campo de endereço continua editável pra servidor próprio).
Pra rodar um servidor próprio: `node servidor/server.js` (serve o jogo em
`GET /`, saúde em `GET /health` e o WebSocket na mesma porta; env `PORT`).
Protocolo completo em `servidor/PROTOCOLO.md`.

## Progressão e cenários
- **Tampinhas** 🍾: moeda única ganha jogando (vitória rende mais),
  recompensa idempotente (nunca paga 2×, inclusive online com id de
  partida do servidor). Loja só cosmética: versos de carta, feltros,
  mesas e tacos de sinuca, cenários (boteco/praia/festa junina) e pacotes
  de emotes — todos com efeito visual real, sem vantagem nem dinheiro real.
- **Cenários**: boteco detalhado (balcão, garrafas, neon, luminárias,
  ventilador, bandeirinhas) e **quiosque na praia** (guarda-sol, palmeiras,
  mar) — cosmético na loja; nos Ajustes dá pra visitar nesta sessão.
- Perfil (nome/cor), conquistas, estatísticas por modo, ajuda de cada modo.
- Qualidade gráfica Baixa/Média/Alta/Automática escalando de verdade:
  Baixa renderiza direto (MSAA do canvas, sem sombras/pós/IBL,
  escala 0,85×);
  Média/Alta usam pipeline HDR (composer HalfFloat com MSAA 2×/4×,
  bloom leve só em neon/luminárias, gradação com vinheta, tone mapping
  AgX), sombras PCF com radius dos spots das mesas (1024/2048),
  luzes práticas e reflexo de ambiente por nível. Áudio sintetizado
  com limiter, volumes
  separados de efeitos/ambiente, sons espaciais da sinuca (impacto,
  tabela, caçapa, rolamento) e ambiente de boteco (murmúrio, copos,
  ventilador, chorinho).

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
**v1.4.0 LOCAL (pacote gráfico, 2026-12-22, aguardando ok do Daniel —
NÃO publicada; produção segue v1.3.1)**: pipeline HDR com AgX +
gradação + bloom Karis/Unreal leve, environment map procedural do
próprio boteco via PMREM, materiais PBR procedurais (cor+normal+
roughness gerados em código: madeira envernizada, feltro com trama e
sheen, azulejo esmaltado com rejunte, reboco, piso de tábuas, couro,
tecido), spots com sombra suave sobre sinuca e mesa de cartas, AO de
contato "baked" sob mesas/bolas/cadeiras/balcão, mesa de sinuca nível
comercial (pernas torneadas, caçapas de couro com rede, diamantes de
madrepérola, marcações no feltro), bolas de resina com clearcoat e
numeração 512px, boteco vivo (espelho fumê, garrafas translúcidas com
rótulo, geladeira expositora acesa, luminárias de metal esmaltado),
personagens com volume (tecido, orelhas, barba/óculos 3D, mãos com
dedos; Nestor em pé com taco na sinuca), cartas com espessura e brilho
laminado, interface comercial (vidro fosco, gradientes, transições).
Técnicas adaptadas do Claude of Duty (Three.js/WebGL2, MIT, tudo
procedural) e **reimplementadas** — nenhum código dele foi copiado,
logo sem atribuição de código a incluir; identidade e artes seguem
próprias. Sem GTAO/SSAO de passe: oclusão é de contato/baked (custo
zero por frame) em todas as qualidades; sem TAA: AA é MSAA do canvas
(Baixa) e MSAA 2×/4× do render target HDR (Média/Alta); sombras são
PCF com radius + frustum apertado (o PCFSoft saiu do three atual) com
contato endurecido pelos discos de AO — equivalente viável ao PCSS
neste orçamento. Cenário estático fundido por material (merge) pra
segurar draw calls. Comparativo antes/depois mesma cena/câmera/estado
em `capturas-3d/graficos-comparativo/` (script
`testes/capturas-graficos.cjs` + `testes/comparativo-graficos.py`).
Bundle single-file: 780.662 → 837.380 bytes (gzip 208.425 → 222.886).
Draw calls na cena de sinuca mirando (antes v1.3.1 → depois v1.4.0):
mobile Baixa 170 → 141, Média 271 → 262, Alta 271 → 262; desktop
Baixa 225 → 188, Média 326 → 309, Alta 326 → 309 — menos chamadas
apesar de cena mais rica (merge estático), mas triângulos sobem
(mobile Média 54.362 → 113.203 contando os dois passes de sombra) e o
custo por fragmento é maior (PBR + HDR + bloom): no SwiftShader
headless o frame mediano mobile Média foi 1.400 → 4.666 ms. Isso NÃO
prevê o Galaxy A55 (GPU real, sem relação com SwiftShader); a
Automática e a Baixa a 0,85× são a proteção, e o FPS real só o
playtest confirma. Verificação final local da v1.4.0: `npm test`
**85/85** + simulações **400/400**, online local **25/25**, interface
real mobile+desktop **21/21** (inclui mira visível, arrasto, força sem
girar, câmera, tacada e mouse horizontal), sem erros de console/página.
O vidro usa clearcoat/transparência/environment, sem transmission ou
refração real (custo); a primeira compilação de shaders é pré-aquecida
na troca de qualidade/cenário, mas o tempo de abertura no A55 ainda
precisa do playtest físico.

Resultados (2026-12-21): v1.3.0 publicada no endereço acima (física nova,
Fase 1, visual, mira, câmera e áudio). Depois do playtest, o Joao apontou
que a mira não funcionava como funcionalidade real — diagnóstico: linhas
WebGL de 1px tracejadas, alvo verde sobre feltro verde, fantasma wireframe
quase invisível, previsão com throttle desenhando o ângulo anterior e
rebote que parava na tabela. A **v1.3.1** (publicada e verificada em produção, commit `8280d11`)
refaz a mira com faixas de espessura real, fantasma com anel,
destaque do alvo, guia instantâneo sem atraso e rebote desenhado.
Testes de lógica/física/Fase 1/mira **85/85** (`npm test` inclui
simulações bot×bot **400/400** e os 8 cenários obrigatórios da mira),
online local **25/25**, interface real mobile+desktop **21/21** (incl.
arrasto girando a mira, slider sem girar, mouse horizontal no desktop).
FPS headless ~1 no lobby da verificação final (SwiftShader, sem GPU — não é previsão pro celular).
Capturas em `capturas-3d/`. **Sem teste em aparelho físico da v1.4.0
ainda**: playtest no Galaxy A55 (Média) e no PC (Alta) e ok dele pra
publicar são os próximos passos.

## Limitações honestas
- Bots com habilidade fixa por personalidade (sem seletor de dificuldade).
- Salas online vivem na memória do servidor (restart derruba as partidas).
- Sinuca sem regra de tabela pós-contato nem anúncio de caçapa da 8;
  previsão de mira limitada ao primeiro contato + trajetórias e primeiro
  rebote (declarado); bot da sinuca sem efeito (spin) por desenho.
- Mão de 11 do truco simplificada (sem mão de ferro).
- Performance medida só headless; qualidade Automática protege o A55,
  mas o FPS real só o playtest confirma.
