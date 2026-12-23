# Capotou! Boteco Mobile 3D 🍻

Jogo de celular do Joao no clima do boteco brasileiro — mesa 3D em primeira
pessoa, personagens próprios estilizados detalhados, Capote, Truco, 21 e Sinuca jogáveis,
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
**`capotou-3d.html`** direto no navegador: arquivo único (~2,54 MB, ~0,75 MB
comprimido na v1.9.0), sem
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
de resina polida numeradas com reflexo de ambiente. Física avançada de
bola sólida (v1.7.0 local, ver abaixo): timestep fixo de 480 Hz com CCD
bola-bola no instante exato do contato, feltro em 3 regimes
(deslizamento μs≈0,20 → rolamento Coulomb puro → spinning com
decaimento linear), throw de Alciatore μ(v) stick/slip, tabela
Han/Kiefl com contato acima do centro, caçapas sem sucção por
geometria/velocidade/ângulo, squirt por endmass no english e efeito
completo (follow/draw/english pelo ponto de contato no seletor da
branca) — mesa física e visual alinhadas numa escala única.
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
src/logic/               lógica pura testável (capote, truco, 21, sinuca, controles, save)
src/three/               cena 3D (world, cast, characters, cc0, textures)
docs/                    planos (física avançada, UI neon)
assets-cc0/, assets-ui/  inventário e licença dos pacotes CC0 (modelos embutidos no bundle)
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
node testes/controles-tacada.cjs     # gestos de tacada PC+celular (v1.9.0)
npm run build                        # regenera capotou-3d.html
```
**v1.11.0 (legibilidade do Capote, 2026-12-23, publicada com a
permissão permanente do Daniel para atualizações verificadas)**: pedido do Daniel ("n da pra ver as cartas
na mesa, as que estão na minha mão tbm ficam juntas, quero um balão de
texto falando oq as cartas coringas fazem... quero que de um zooom na
mesa"). Cartas da vaza em fileira em arco no centro, 65% maiores, todas
orientadas pra leitura do jogador sem sobrepor (ordem = ordem jogada;
vira foi pro fundo da mesa, maior); mão em leque com espaçamento real
responsivo à largura da tela (6 cartas separadas no retrato, hover/
seleção sobe e destaca); balão HTML com nome+efeito da especial no
hover (PC), no toque/segurar (celular) e na especial já na mesa — 1º
toque numa especial seleciona e lê, 2º joga (comum joga direto), no
3D, no fallback (botão com nome) e no online; zoom suave da câmera na
mesa enquanto os outros jogam e na resolução da vaza, voltando na sua
vez/apostas (Capote, Truco e online; olhar manual continua somando);
arte própria e rótulo grande de cada especial (Espelho/Fecha a Conta/
Dose Dupla/Vira-Vira), textura 1,5×, cantos valor+naipe maiores e
contraste alto. Regras/bots/online, 21, sinuca, personagens, saves e
pointer lock 1.10.3 intactos. Capturas antes/depois em
`capturas-3d/capote-legivel/` (`testes/capturas-capote-legivel.cjs`).

**v1.10.3 (pointer lock persistente na mira, 2026-12-23)**: correção do
bug reportado pelo Daniel ("quando acaba a tela, n consigo mexer o taco,
aí fica travado, tira o ponteiro pfvr"). Causa: mover o mouse sem botão
pra mirar nunca entrava em pointer lock e soltar o botão saía dele (o
arrasto seguinte caía no cooldown do Chrome). Agora clicar na mesa na
sua vez esconde o ponteiro e ele fica escondido a mira inteira — mover,
arrastar e Ctrl+mouse usam movementX/Y sem limite de borda; Esc, passar
a vez ou acabar a partida devolve o cursor (HUD clicável). Sem lock
(navegador negou), a dica na tela pede clique na mesa e o arrasto antigo
segue funcionando.

**v1.10.2 (mesa e bolas do standalone, 2026-12-23, publicada com a
permissão permanente do Daniel para atualizações verificadas)**: pedido dele — "queria colocar
essa mesa dentro do capotou, só a mesa msm, achei linda, ela e as
bolas" (standalone `sinuca-capote-threejs`). Só o visual da mesa
jogável: feltro liso verde `0x14663a`/roughness 0,9 sem trama nem
marcações, borracha `0x14632f`, travessas largas de madeira escura
`0x5a3a20` com o mesmo algoritmo PBR "couro" de lá (roughness base
0,55), corpo/pernas quadradas simples, caçapas pretas rentes sem anel
e sem rede, sem diamantes; bolas sólidas vivas com círculo/número dos
dois lados (branca lisa `#f7f4ec`, preta `#151515`, vermelha
`#c62f22`, azul `#2456b8` exatas de lá; listradas mantêm a faixa pra
leitura do bola 8 daqui), acabamento roughness 0,18 sem clearcoat.
Física, `POOL_GROW=1,25`, mesa física=visual nas mesmas coordenadas,
mira pelo mesmo stepper, HUD, barra lateral, Ctrl+mouse + pointer
lock, câmera de tacada, salão CC0, multiplayer, saves e personagens
1.10.0 intactos; regras do capote brasileiro, cannon-es, personagens,
placar e UI do standalone NÃO foram importados. Cosméticos: feltro
"verde" aplica o verde do standalone na sinuca e os outros feltros
seguem trocando; mesa clássica é a madeira escura de lá, rústica troca
o mapa pela madeira clara do mesmo algoritmo e noite tinge de cinza.
Capturas antes/depois em `capturas-3d/mesa-standalone/` (script
`testes/capturas-mesa-standalone.cjs`). Sobre a v1.10.1 local; produção
segue v1.9.2 — publicar só com ok do Daniel.

**v1.10.1 (arrasto sem ponteiro, 2026-12-23, local — aguardando
aprovação do Daniel)**: pedido dele — arrastando o mouse na sinuca
(mirar/girar a câmera) ou no gesto Ctrl+mouse, o ponteiro some
(Pointer Lock no canvas) e o movimento vira relativo
(`movementX/Y`), então arrasto longo gira 360°+ sem travar na borda
da tela, com a mesma sensibilidade/ajuste fino. Soltar o botão/Ctrl,
tacar ou Esc devolve o cursor; lock só na área do jogo, nunca sobre
HUD/botões; celular intocado. Se o navegador negar o lock (iframe
sem permissão, cooldown do Chrome após Esc ~1,25 s), cai no arrasto
antigo por `clientX/Y` sem quebrar. Sobre a v1.10.0 local; produção
segue v1.9.2 — publicar só com ok do Daniel.

**v1.10.0 (5 personagens novos, 2026-12-23, local — aguardando aprovação
do Daniel):** elenco antigo substituído por bartender, regular,
businessman, old_woman e punk (definições em `src/three/archetypes.js`),
com GLBs T-pose riggados e texturas PBR procedurais em
`assets/personagens/*.glb` (gerador: `ferramentas/gerar-personagens-glb.mjs`).
Os 8 papéis do jogo reutilizam os 5 modelos com variações; saves/modos
intactos. Estilizado detalhado procedural — não é fotorrealista escaneado.

**v1.9.2 (mesa e bolas maiores + caçapa sem anel, 2026-12-23, local —
NÃO publicada; produção segue v1.9.0)**: pedido do Daniel — mesa e
bolas 25% maiores proporcionalmente (feltro 1,14×2,28 → 1,425×2,85 m,
bola Ø65 → Ø81 mm) escalando só o mapeamento lógica→3D
(`POOL_GROW=1,25` em `src/three/world.js`): física lógica, regras,
mira pelo mesmo stepper, HUD 1.9.1, controles e saves intactos, e a
jogabilidade relativa idêntica. Corpo/pernas/tabelas/caçapas/taco/
mira/luminária acompanham a escala; câmeras recuam menos que 25% pra
mesa ocupar mais tela (superior segue limitada pelo teto do salão). Anel
metálico e lábio de couro ao redor das caçapas removidos (só visual;
captura física igual), boca rente ao feltro.
**v1.9.1 (HUD da sinuca enxuto, 2026-12-23, local — NÃO publicada;
produção segue v1.9.0)**: pedido do Daniel após o playtest — removidos
o slider de força inferior e o botão TACAR (a barra lateral já mostra
a força e taca ao soltar); bolinha de efeito logo abaixo da barra
lateral; placar/banner/controles inferiores menores. Física, mira
preditiva, câmera de tacada, Ctrl+mouse, barra com cancelamento no
topo, multiplayer e saves intactos.
**v1.9.0 (controles de tacada, 2026-12-22, publicada e verificada em
produção com autorização do Daniel — fila completa v1.5.0 personagens,
v1.6.0 ambiente CC0, v1.7.0 física avançada, v1.8.0 interface neon e
v1.9.0 controles no mesmo bundle; produção v1.9.0)**: dois gestos
novos de tacada na sinuca, lógica pura em `src/logic/controles.js`,
slider de força + botão TACAR preservados como alternativa, física/
mira/câmera/cartas/online/saves intactos e força só no contato visual
ponta-branca nos dois gestos (efeito selecionado aplicado).
- **PC — Ctrl+mouse** (pedido do Daniel): mira normal no mouse
  horizontal; **segurar Ctrl trava a direção** (pílula neon "MIRA
  TRAVADA", mouse para de girar, sem zoom/atalhos do navegador —
  Ctrl+scroll e Ctrl+teclas com `preventDefault` na tela da sinuca).
  Segurando, arrastar pra trás recua o taco 3D proporcional (até
  0,27 m ponta-branca, sem atravessar) e avançar pra frente move o
  taco em tempo real seguindo o mouse. **Força = velocidade do avanço
  no trecho final** (janelas de 50–160 ms antes do contato), curva
  exponencial calibrável em `SHOT_CONTROL` (mín. 70 px/s, escala
  850, expoente 1,12, quebra a 3000 px/s) mapeada à faixa existente
  2–100%: medido 100 px/s=4%, 150=9%, 300=22%, 600=43%, 1000=64%,
  1600=82%, 2400=93%, 3000=100%; indicador de força ao vivo na
  pílula e na barra lateral. Contato visual dispara com a força
  calculada. **Cancelamentos**: soltar o Ctrl antes do contato
  destrava sem tacar; **Esc** cancela; recuar e parar 2,2 s devolve
  o taco à preparação (mira segue travada enquanto o Ctrl estiver
  segurado); **avanço lento demais (<70 px/s) cancela e volta — não
  vira tacada acidental** (decisão documentada). Funciona nas
  câmeras tacada/terceira/fixa (e nas demais, sem travar a câmera).
- **Celular — estilo 8 Ball Pool**: arrastar o dedo gira a mira com
  **ajuste fino** (arrasto lento/curto gira menos por pixel: 20 px
  lentos = 1,38° contra 4,01° do arrasto antigo, medido; mira
  preditiva preservada e legível, dedo não precisa cobrir a linha).
  **Barra vertical de força lateral** neon (gradiente
  verde→amarelo→vermelho, % visível, marca do mínimo): tocar e
  puxar pra baixo carrega proporcional (viagem 260 px; 10%=9%,
  25%=23%, 50%=47%, 75%=73%, 100%=100%), taco 3D recua junto,
  previsão já na força carregada, vibração leve ao bater 100% (se a
  vibração estiver ligada). Soltar dispara e o taco avança do recuo
  até o contato visual. **Cancelar**: voltar o dedo ao topo (abaixo
  de 4,5% da puxada) antes de soltar, ou toque acidental curto, não
  taca. Gestos separados por `pointerId` (dedo na barra não mira,
  dedo na mesa não carrega, 2º/3º dedo não quebra o gesto, seletor
  de efeito sem conflito com a barra).
- **Ajustes novos persistidos no save** (migração segura: save antigo
  ganha os padrões): sensibilidade da força do Ctrl+mouse, lado da
  barra (direita/destro ou esquerda/canhoto) e sensibilidade da
  puxada — Suave/Normal/Rápida. Tutorial dos dois gestos na tela de
  setup da sinuca, no Como Jogar e na dica do HUD.
- **Validação**: `testes/controles.test.js` novo (7 testes de lógica:
  curva, gesto Ctrl contato/cancelamento lento/sem recuo, barra
  carregar/soltar/cancelar/máximo, mira fina, migração do save)
  entrou no `npm test`: **107/107** + simulações **400/400**; online
  **25/25**; `verificar-ui.cjs` **20/20**;
  `verificar-3d.cjs` **21/21** mobile+desktop sem erros de console; `testes/controles-tacada.cjs`
  novo simulando os gestos na interface real **19/19** (desktop:
  travar/recuar/mira imóvel, soltar Ctrl cancela, avanço devagar
  200 px/s=**13%**, força ao vivo **78%** no meio do avanço, Esc
  cancela, avanço rápido 1667 px/s=**83%**, avanço a 50 px/s cancela;
  mobile: mira fina 1,38°, barra 50%=**47%** com taco recuado
  0,150 m, barra máxima **100%** com vibração e multitoque, voltar
  ao topo cancela, toque acidental não taca; timestamps virtuais nos
  eventos sintéticos porque o SwiftShader atrasa timers reais).
  Capturas conferidas visualmente em `capturas-3d/controles/`
  (mobile barra 47%/100% e mira, desktop mira travada e força ao
  vivo 78%). Bundle: 2.526.628 → **2.539.827 bytes** (gzip
  749.803 → 754.307). Limitação honesta: **sem aparelho físico** —
  sensação real do gesto (velocidade confortável no mouse do PC,
  puxada da barra e mira fina no Galaxy A55) só o playtest do Daniel
  confirma; curva/sensibilidades são calibráveis em `SHOT_CONTROL`
  e nos Ajustes.

**v1.8.0 (nova identidade visual neon da interface, 2026-12-22,
publicada em produção junto da fila v1.5–v1.9)**: redesenho só visual a partir do
plano em `docs/ui-neon-plano.md` e do pacote Late Night UI Kit Vol.1
(CC0, gerado por IA declarado; nome/logo do estúdio fora da CC0 e não
usados — comentário interno dos SVG removido). Fundo preto/grafite,
painéis escuros frios com backing (o interior das peças do kit é
transparente), bordas luminosas nos hex exatos do kit (ciano
`#00e5ff` principal, roxo `#9b5cff` secundário/21, verde `#39ff88`
tampinhas/recompensa, amarelo `#ffd84a` vez/destaque, vermelho
`#ff3b5c` truco/alerta, rosa `#ff4fd8` só especiais/emotes), logo
CAPOTOU! como letreiro neon ciano com núcleo branco e pulso discreto
(desligado em `prefers-reduced-motion`), cor fixa por modo
(Capote verde, Truco vermelho, 21 roxo, Sinuca ciano, Online
amarelo). **Componentes do kit usados de verdade**: geometria
original de `button-round` (botões grandes) e `panel-small`
(painéis/modais) como `border-image` nine-slice sem distorcer, e
`toggle`/`checkbox`/`radio`/`bar` como SVG inline recolorível
(`src/ui-icons.js`; barra contínua com % qualquer no perfil, receita
contínua no HUD do 21). **Não usados como imagem**: os 132 PNG
(7,83 MB, estáticos, botões rotulados em inglês) — nenhum PNG entrou
no build; controles pequenos (seg, aposta, chips, slider real de
volume/força) seguem a mesma receita neon em CSS (traço + núcleo +
glow) porque o nine-slice neles comeria o alvo de toque e barra/
slider do kit são desenhos parados, não controles. A faixa de título
do `panel-dialog` virou divisor neon sob o título (a linha do
nine-slice não alinharia com título de altura variável). **58 ícones
minimalistas próprios** (grade 24×24, `currentColor`) substituem os
emojis da interface em todas as telas reais (menu, loja com 20
cosméticos/6 seções incl. tacos, perfil, conquistas, ajustes, como
jogar, créditos, setups Capote/Truco/Sinuca/Online, HUDs
Capote/Truco/21/Sinuca/Online, lobby, topbar, toast por tipo e
modais por desfecho); emojis restam só nas falas dos bots e os
naipes nas cartas. Estados normal/pressionado/selecionado (check +
acende)/desabilitado (aposta proibida com ✕, sem tampinhas com
cadeado)/hover/foco amarelo no PC; alvos principais de 42–58px
(exceções compactas no HUD da sinuca: botões de zoom/câmera 44×34px
e "centro" do efeito com 30px de altura). **Fontes**:
Montserrat 700/800/900 + Inter 400/700 embutidas em WOFF2 subset
latin via `@font-face` (SIL OFL 1.1, licenças em `assets-ui/fonts/`;
Inter 600 usa a face 700 pra caber no orçamento) — 56.692 bytes em
base64, dentro da meta de ≤60 KB, zero PNG. Física, controles,
câmera, mira da sinuca, cores das cartas, multiplayer, regras e
saves intactos; IDs/classes dos testes preservados (só a asserção de
versão em `testes/fisica-avancada.test.js` subiu pra 1.8.0).
Bundle: 2.429.476 → 2.526.628 bytes (+97.152, +4,0%; gzip
698.263 → 749.803). Capturas antes v1.7.0 × depois v1.8.0, mesma
navegação e save, 20 telas mobile 390×844 + 20 desktop 1280×800 em
`capturas-3d/ui-neon-antes/`, `ui-neon-depois/` e pares rotulados +
`miniaturas.png` em `ui-neon-comparativo/` (scripts
`testes/capturas-ui-neon.cjs` + `testes/comparativo-ui-neon.py`;
build anterior preservado em `capturas-3d/ui-neon-antes-v170.html`).
Fechamento medido em 2026-12-22 (suíte rodada em sequência, sem
paralelismo): `npm test` 100/100 + 400/400 simulações bot×bot,
online 25/25, `verificar-ui.cjs` 20/20 (Etapa 1 2D),
`verificar-3d.cjs` 21/21 mobile+desktop sem erros de console,
build final reproduzindo os 2.526.628 bytes (gzip 749.803) e
`GET /health` local respondendo `version: "1.8.0"`. Conferência
visual das capturas depois (menu, loja, ajustes, HUD Capote e HUD
Sinuca, mobile+desktop, e `miniaturas.png`): texto legível sobre o
backing escuro, neon nas bordas/glow, HUD da sinuca sem cobrir a
mesa nem a faixa da mira; nenhuma correção visual foi necessária
neste fechamento.
Decisões tomadas do plano (Daniel pode reverter): intensidade
"letreiro de boteco à noite" com backing frio, rosa só em
especiais/emotes, Montserrat+Inter embutidas, emojis fora da UI
(ficam nas falas). Limitação honesta: sem teste em aparelho físico
ainda — legibilidade/toque no Galaxy A55 e ok dele são os próximos
passos (publicada na fila v1.5–v1.9).

**v1.7.0 (física avançada de sinuca, 2026-12-22, publicada em
produção junto da fila v1.5–v1.9)**: Fases 0–5 do plano
em `docs/fisica-avancada-auditoria-plano.md`, reimplementadas em JS nas
unidades do jogo (1 un. ≈ 4,07 mm, R=8, mesa 360×640, feltro
1,14×2,28 m), citando a fonte por função em `src/logic/sinuca.js`.
**Fase 6 (massé/elevação) NÃO implementada — decisão pendente do
Daniel.** Sem jump/massé aéreo, sem trocar motor, regras/modalidades,
câmera, controles, mira visual, cartas, online Capote, saves,
personagens e ambiente preservados.
- **Fase 0 — licenças**: `THIRD_PARTY_NOTICES.md` na raiz + tela
  **📜 Créditos / Sobre** no menu do jogo (arquivo único) com MIT
  (OpenBilliards, Meta Platforms, Inc. and affiliates) + Apache 2.0 e
  NOTICE (resolvedores derivados do pooltool, Evan Kiefl and
  contributors) + marcação de modificação (Apache §4b) + citação
  Kiefl 2024 (JOSS 9(101), 7301). Cabeçalho de atribuição em
  `sinuca.js`.
- **Fase 1 — feltro 3 regimes**: deslizamento μs≈0,20
  (`slideAccel=480` un/s²); rolamento **Coulomb puro sem viscoso**
  `rollDecel=75` un/s² (μr≈0,031 — topo da faixa 55–75 do plano,
  escolhido pra manter o ritmo jogável na mesa curta; o real 0,01
  faria a tacada durar ~28 s; distância de parada agora ∝ v²);
  giro lateral com **decaimento linear** α=10,9 rad/s² e clamp em
  zero; spinning residual não segura a tacada (`ballsMoving` ignora
  wz sozinho). Bot com power recalibrado (teto 0,85→0,78).
- **Fase 2 — bola-bola**: throw Alciatore
  μ(v)=0,009951+0,108·exp(−1,088·v_ms), stick/slip com teto 1/7
  (gearing english cancela), Δω coerente, momento exato; **CCD no
  subpasso** (tempo exato de contato por quadrática p/ pares
  próximos, 480 Hz mantido) eliminando penetração e a troca de sinal
  do throw em alta velocidade. Medido: pico de throw **4,8°** em
  corte lento (30–45° a 150 un/s), caindo monotonicamente com a
  velocidade (0,6–0,8° a 1600 un/s); english frontal desvia o alvo
  **~1,0°** (antes 6,8°).
- **Fase 3 — tabela Han/Kiefl**: contato acima do centro
  (sinθ=0,27), grip/slip, **e0=0,82**, μ=0,19; follow/draw e english
  afetam o rebote; mandíbulas com o mesmo resolvedor (normal radial,
  fim do rebote seco). Medido perpendicular: v_out/v_in rolando
  **0,82** (=e0, de 200 a 1800 un/s), deslizando 0,61, follow forte
  ~1,02 (energia total cai — é spin virando translação), draw 0,44.
  Dispersão rolando×deslizando até **~9°** (incidência 45°:
  38,6°×47,4°; literatura de torneio ~14° — número honesto de boteco).
- **Fase 4 — caçapas sem sucção**: captura por posição dentro do raio
  efetivo (velocidade + ângulo de entrada), generosidade casual num
  parâmetro só (`pocketForgiveness=1,0`); guia de mira recebe power e
  prevê com o mesmo raio. Medido (lateral, aproximação reta): centro
  e desvio 6 un. caem em qualquer velocidade (200–1800); desvio
  10–12 cai devagar e **rejeita rápido**; desvio 20 nunca cai (antes
  caía devagar, e 16 caía sempre). Limitação honesta: desvio 14–16
  ainda pode cair funilando pela mandíbula (boca larga casual de
  46 un.) — a previsão pelo stepper mostra a queda real.
- **Fase 5 — squirt + mira coerente**: squirt por endmass
  ψ(a)=atan(k·a), **1,8° no english máximo** (0,9° no meio), direção
  inicial desviando pro lado oposto; `aimGuide` recebe power/spin,
  mira no ângulo efetivo e a seta do alvo já gira pelo throw
  estimado; `predictShot` herda (mesmo `strikeCue`/stepper). Bot
  compensa o throw ao mirar (sem spin por desenho, logo sem squirt).
  Registro de sessão em `createShot` {versão física, ângulo, power,
  spin, posições iniciais}. **A sinuca não é online** (só o Capote);
  futuro online = servidor simula com o mesmo `sinuca.js`.
- **Validação**: `testes/fisica-avancada.test.js` novo (15 testes, os
  12 cenários com números) entrou no `npm test`: **100/100** +
  simulações **400/400**, online **25/25**, interface 2D **20/20**,
  interface 3D **21/21** (headless SwiftShader; 1ª tentativa estourou
  timeout de CPU com dois navegadores em paralelo, repetida sozinha
  passou). Âncoras antigas refeitas com justificativa onde a física
  nova muda o cenário de propósito (distância livre, excursão
  follow/draw, spinning, guia com spin, falta sem contato).
  Quebra completa: 2824→**2316 subpassos** (4,83 s simulados);
  custo µs/subpasso e ms/previsão nesta VM compartilhada variam
  demais entre rodadas (6–42 µs e 5–32 ms medidos) pra cravar
  antes/depois — contagem de passos é o número confiável.
  Bundle: 2.412.468 → **2.429.476 bytes** (gzip 698.255; +créditos
  embutidos). Limitações honestas: **sem teste em aparelho físico**
  (sensação do feltro/tabela/squirt só o playtest do Daniel no A55
  confirma), **massé/elevação pendente de decisão**, determinismo
  bit-exato multiplataforma **não garantido em JS puro**
  (Math.exp/pow/hypot variam entre engines; na mesma engine é
  bit-idêntico, testado).

**v1.6.0 (ambiente CC0, 2026-12-22, publicada em produção junto da
fila v1.5–v1.9)**: salão de sinuca/boteco com
modelos originais do pacote gratuito "Bowling Alley and Pool Hall"
(3dassets.dev, **CC0 1.0**, sem atribuição; inventário/licença em
`assets-cc0/bowling-pool-hall/`, 49 GLB baixados e conferidos).
Integradas 20 peças (31 instâncias): mesa de sinuca 9 pés do pacote
como mesa **decorativa** do salão (a jogável detalhada atual fica
intacta — escalar a do pacote pro feltro físico 1,14×2,28 m
deformaria altura/borrachas/caçapas), bolas montadas/triângulo/giz/
taco decorativos, suporte de parede com 6 tacos, placar de lousa,
dardos em armário aberto (bull a 1,73 m) + oche, mesa alta,
banquetas, seção de balcão, jukebox, fliperama, máquina de bebidas,
neon de parede, carpete sob as mesas, painel de parede, banco
corrido e barras de luz de teto. Materiais recoloridos pra paleta do
boteco (feltro verde, madeira, carpete bordô), sombras/reflexo no
pipeline HDR/AgX, merge estático por material (19 meshes no total;
detalhe escondido na qualidade Baixa, 10 meshes). GLBs embutidos em
base64 com parse preguiçoso após a abertura (arquivo único continua
offline): bundle 860.349 → 2.412.468 bytes (gzip ~691 KB; GLB
selecionados 1.105.212 bytes). Física/mira/câmera/controles/cartas/
online/saves intactos. Draw calls lobby mobile Baixa 377 → 385,
Média 551 → 602; triângulos CC0 26.188 (Baixa) / 39.036 (Média).
Comparativo antes v1.5.0 × depois v1.6.0 mesma câmera em
`capturas-3d/ambiente-comparativo/`, script
`testes/capturas-ambiente.cjs`, gerador
`testes/gerar-assets-cc0.mjs`. Limitação honesta: peças do pacote sem
texturas (cor por material) e animações open/close não usadas
(merge estático); sem teste em aparelho físico ainda.

**v1.5.0 (personagens, 2026-12-22, publicada em produção junto da
fila v1.5–v1.9)**: os 8 frequentadores refeitos
do zero em `src/three/characters.js` (100% procedural, identidade
própria — referência de nível é tela de criação de personagem, sem
copiar personagem/asset de outro jogo): cabeça esculpida por deformação
paramétrica (crânio, testa, maçãs, mandíbula, queixo por personagem),
olhos com globo/íris/pupila/brilho/pálpebras/cílios (Alta), piscar e
olhar direcionado, sobrancelhas e boca articuláveis com expressões
(neutro, feliz, comemorar, pensar, beber, carta, capotar), nariz com
ponte/ponta/asas/narinas, orelhas, pele procedural (poros, rubor,
sardas/manchas, rugas de idade na Alta), cabelo/barba em volume +
cards de fios (careca com laterais do Zé, coques da Cida/Mirtes, boné
virado + rabo da Bia, chapéu de palha do Nestor, moicano rosa do Rafa,
barbas do Zé/Tonhão/Jorge), óculos/brincos/relógio/corrente/lenço,
corpo com silhueta própria (Tonhão largo, Mirtes pequena e curvada,
Bia atlética, Jorge postura militar), braços com cotovelo/pulso, mãos
com dedos articulados e unhas segurando o copo (sentado; Nestor em pé
segura o taco, sem copo), pernas/sapatos detalhados, figurino em
camadas PBR com estampa própria (avental+toalha do Zé, floral da
Cida, faixa do Tonhão, colete+lenço do Nestor, cropped da Bia,
jaqueta do Rafa, vestido+xale da Mirtes, uniforme+medalhas do Jorge),
luzes de preenchimento de retrato na mesa/sinuca (Média/Alta) e LOD
por qualidade (cards de cabelo/barba somem na Baixa; rugas/cílios/
costuras só na Alta). Animações preservadas (respirar, piscar, jogar
carta, beber, comemorar, capotar, tacar) e gameplay/física/mira/
online/saves intactos. Comparativo antes v1.4.0 × depois v1.5.0 mesma
câmera/luz/estado (rosto+corpo dos 8, elenco, mesa de cartas, sinuca
com Nestor; mobile Média + desktop Alta) em
`capturas-3d/personagens-comparativo/` (+ `miniaturas.png`), scripts
`testes/capturas-personagens.cjs` + `testes/comparativo-personagens.py`.
Bundle: 837.380 → 860.349 bytes. Métricas medidas (mesa de cartas com
5 personagens, mobile): draw calls Baixa 280 → 377, Média 411 → 551,
Alta 411 → 566; triângulos dos personagens 54.320 → 135.638 (Baixa) /
141.658 (Média) / 145.458 (Alta) — personagem detalhado custa de
verdade; a Baixa corta cards/detalhe e pós/sombra, mas o FPS real no
Galaxy A55 só o playtest confirma (SwiftShader headless não prevê).
Sinuca com Nestor (mobile Média): draw calls 218 → 257. Verificação:
`npm test` **85/85** + simulações **400/400**, online **25/25**,
interface real **21/21**, capturas sem erros de página. Limitação
honesta: estilizado detalhado procedural, não fotorrealismo de tela de
criação AAA — e sem teste em aparelho físico ainda.

**v1.4.0 (pacote gráfico, publicada e verificada em produção em
2026-12-22, commit `5034d9d`)**: pipeline HDR com AgX +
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
  Sem jump/massé (Fase 6 da física avançada é decisão pendente do
  Daniel); determinismo bit-exato multiplataforma não garantido em JS.
- Mão de 11 do truco simplificada (sem mão de ferro).
- Performance medida só headless; qualidade Automática protege o A55,
  mas o FPS real só o playtest confirma.
