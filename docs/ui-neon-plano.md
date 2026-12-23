# Plano de UI neon — Capotou! Boteco Mobile

> **Status:** preparação apenas (2026-12-22). Assets baixados e inventariados;
> **nada foi integrado** — nenhum código/UI do jogo foi alterado. Este plano é
> para aprovação antes de qualquer implementação.
>
> Assets: `assets-ui/late-night-ui-kit/` (ZIP original, extraídos,
> `ORIGEM-E-LICENCA.md`, `INVENTARIO.md`).
> Pacote: Late Night UI Kit Vol.1 v1.0, CC0, 100% gerado por IA (declarado).

---

## 1. O que o pacote realmente é (conferido nos arquivos)

22 peças × 6 cores = 132 PNG transparentes + 132 SVG editáveis:

| Grupo | Peças | Dimensão |
|---|---|---|
| Botões em branco | `button-round` (pílula), `button-square` (cantos ~16px) | 640×200 |
| Botões rotulados (inglês) | `button-play`, `button-continue`, `button-settings`, `button-quit`, `button-ok`, `button-cancel` | 640×200 |
| Painéis | `panel-dialog` (com faixa de título), `panel-small` | 1280×720 / 720×480 |
| Barras | `bar-0/25/50/75/100` | 900×180 |
| Controles | `toggle-on/off` 360×200 · `checkbox-on/off` e `radio-on/off` 240×240 · `slider` 900×200 | — |

Anatomia de cada peça (lida nos SVG): traço neon de 8px na cor + núcleo claro
de 3px por cima, **interior transparente** (`fill:none`), glow por filtro
`feGaussianBlur` duplo, e ~50px de respiro em volta para o glow não cortar.
Cores (hex extraídos dos SVG):

| Cor | Neon | Núcleo |
|---|---|---|
| rosa `pink` | `#ff4fd8` | `#fff0fc` |
| ciano `cyan` | `#00e5ff` | `#effeff` |
| roxo `purple` | `#9b5cff` | `#f4eeff` |
| amarelo `yellow` | `#ffd84a` | `#fffbe8` |
| verde `green` | `#39ff88` | `#effff5` |
| vermelho `red` | `#ff3b5c` | `#fff0f2` |

### Limites do pacote que mandam no desenho da integração

1. **PNG não serve como base**: 132 PNG somam 7.83 MB (30–108 KB cada). O build
   do jogo é um HTML único (`vite-plugin-singlefile`, `assetsInlineLimit`
   infinito): embutir PNG viraria base64 (+~33%) e inchava o arquivo que abre
   offline no celular. Os 132 SVG somam só 134 KB (0,8–1,2 KB cada).
2. **Botões rotulados estão em inglês** (`play`, `continue`, `settings`,
   `quit`, `ok`, `cancel`, em Montserrat Thin) — não usar como estão numa UI
   em português. Servem só como referência de estilo; os botões reais nascem
   dos em branco (`button-round`/`button-square`) + texto nosso.
3. **Interior transparente**: painel/botão neon sobre a cena 3D (boteco,
   praia clara, festa) sem fundo escuro atrás = texto ilegível. Toda peça
   precisa de backing escuro translúcido + blur (o "vidro fosco" atual, só que
   frio/escuro em vez de quente).
4. **Estados estáticos**: barra só em 0/25/50/75/100 e slider com o botão
   parado em 50% não são controles — são desenhos. Barra de força da sinuca e
   volumes precisam de preenchimento contínuo; toggle/checkbox/radio têm
   on/off, mas não têm hover/pressionado/desabilitado/foco.
5. **Esticar distorce**: usar a imagem como fundo de botão de outro tamanho
   deforma canto, traço e glow. Painel 1280×720 atrás de um painel alto e
   rolável de celular é o pior caso.
6. **Glow de filtro SVG é caro** se repetido em dezenas de elementos no A55;
   glow via `box-shadow`/`drop-shadow` em CSS, com parcimônia, é mais barato
   e animável.

**Conclusão estratégica:** não colar as imagens na tela. Recriar a *receita*
neon em CSS (borda na cor + núcleo claro via `box-shadow` interno/externo +
glow) com os hex exatos do pacote, usando os SVG originais como referência
visual e, onde fizer sentido, como forma vetorial inline recolorível
(toggle, checkbox, radio, thumb do slider). Isso mantém peso ~zero, texto em
português, estados completos, tamanhos fluidos e a regra do projeto de não
re-renderizar painel sob o dedo. Os PNG ficam como referência/antes-depois,
não entram no build.

---

## 2. Paleta funcional (cor = significado, não enfeite)

| Papel | Cor do kit | Uso |
|---|---|---|
| **Principal** | ciano `#00e5ff` | ação primária, foco, seleção, links, mira/ajudas já ciano na sinuca |
| **Secundário** | roxo `#9b5cff` | navegação secundária, 21 do Boteco, online, painéis de apoio |
| **Recompensa** | verde `#39ff88` | tampinhas, preço que dá pra pagar, vitória, "em uso", ganho |
| **Destaque** | amarelo `#ffd84a` | vez do jogador, aposta escolhida, item raro, atenção sem erro |
| **Alerta/perigo** | vermelho `#ff3b5c` | truco gritado, dose/capotou, erro, sair/correr, força máxima |
| **Especial** | rosa `#ff4fd8` | uso raro e deliberado: cartas especiais, emotes, festa — nunca ação comum |

Regras: uma cor dominante por tela; nunca só cor para comunicar estado
(ícone/texto junto — daltonismo e tela no sol); texto sempre no núcleo claro
(`#f4fbff`-ish) sobre backing escuro, cor neon fica na borda/glow/ícone.
Fundo de painel sugerido: `rgba(8,10,24,.88)` com blur — troca o vidro quente
marrom atual por vidro frio "noite", que é o que faz o neon acender. O logo
CAPOTOU! pode virar letreiro neon (ciano com núcleo branco) mantendo o
subtítulo legível.

---

## 3. Telas reais encontradas no código (não presumidas)

Leitura de `src/main.js` (1.562 linhas), `src/ui.css` (181 linhas) e
`index.html` (só `#gl`, `#hud`, `#toast`, `#modal-root` — toda a UI é gerada
por template string no `main.js`). São **15 telas** via `setScreen()`:

| # | Tela (`screen.name`) | Função | O que tem hoje |
|---|---|---|---|
| 1 | `menu` | `showMenu()` | logo, 4 modos (Capote/Truco grandes, 21/Sinuca em grade), Online, Loja/Perfil/Conquistas/Como jogar, engrenagem, topbar com tampinhas |
| 2 | `shop` | `showShop()` | painel rolável, 6 seções (versos, feltros, mesas, tacos, cenários, emotes — 20 itens), grade 2 colunas, comprar/usar/em uso |
| 3 | `profile` | `showProfile()` | nome (input texto), cor do avatar (6 swatches), estatísticas por modo (`rank-line`) |
| 4 | `ach` | `showAchievements()` | lista de conquistas, medalha cinza/colorida, recompensa |
| 5 | `settings` | `showSettings()` | qualidade, som/ambiente + 2 sliders de volume, vibração, câmera (sensibilidade, cenário, câmera da sinuca, FOV, altura, distância, transição), mira (sensibilidade + 4 interruptores) — muitos `seg` e `switch-row` |
| 6 | `help` | `showHelp()` | texto longo rolável dos 4 modos |
| 7 | `capote-setup` | `capoteSetup()` | adversários 3/4/5 (`seg`), cartas especiais (interruptor), SENTAR NA MESA |
| 8 | `capote` (HUD) | `startCapote()` | scoreboard (aposta/feitas/doses 🥃), banner, aposta (`bet-row` numérica, proibida desabilitada), mão fallback, emotes recolhíveis, modais fim de mão/partida |
| 9 | `truco-setup` | `trucoSetup()` | variante paulista/mineiro, formato 1×1/2×2, JOGAR TRUCO |
| 10 | `truco` (HUD) | `startTruco()` | scoreboard de times, banner (vira/manilha/mão de 11), GRITAR TRUCO/SEIS/NOVE/DOZE, aceitar/correr/aumentar, mão fallback, emotes, modais |
| 11 | `vinteum` (HUD) | `start21()` | **sem tela de setup** (entra direto); scoreboard (oponente/duelo n/N + vidas ❤️/você), pedir carta/parar, itens ativos/passivos, modais duelo/item (3 `item-card`)/fim da run |
| 12 | `sinuca-setup` | `sinucaSetup()` | modo partida/treino, cosméticos equipados (mesa/taco/feltro via `seg`), IR PRA MESA |
| 13 | `sinuca` (HUD) | `startSinuca()` | scoreboard (grupo/faltam), banner, controles: ◀ ▶ mira fina, slider de força, zoom/câmera, seletor de efeito (círculo da branca), mover branca (bola na mão), TACAR!, rearmar (treino), modal fim |
| 14 | `online-setup` | `onlineSetup()` | endereço do servidor, nome, assentos 4/5/6, CRIAR SALA, código de 4 caracteres, ENTRAR, voltar pra sala salva |
| 15 | `online` | `connectOnline()` | 3 subestados: conectando (banner), lobby (código grande, lista de jogadores `rank-line`, iniciar/sair), partida (HUD igual ao Capote + revanche do anfitrião) |

Transversais: **topbar** (⌂ + pill de tampinhas) em quase tudo, **toast**
(28 chamadas), **modal** genérico (`modal()`/`#modal-root`) usado nos fins de
mão/partida/duelo/item — 9 modais ao todo.

**Não existem** (não desenhar como se existissem): tela de ranking/leaderboard
(`rank-line` é só linha de lista reusada), pausa, inventário separado da loja,
tela de tacos separada (taco é seção da loja + `seg` no setup da sinuca),
confirmação genérica sim/não, login/conta, loading inicial, tela de
modalidades separada (cada modo tem seu setup, 21 nem isso).

---

## 4. Mapa tela → componentes do pacote

Legenda: **kit** = peça do pacote que inspira/fornece a forma; **criar** = não
existe no pacote, desenhar no mesmo estilo (seção 5).

### 4.1 Menu (`menu`)
- Logo: letreiro neon **criar** (texto com glow ciano + núcleo branco;
  manter hierarquia atual). Over/subtítulo em núcleo claro sem glow forte.
- Capote/Truco/21/Sinuca/Online: `button-square`/`button-round` **kit** como
  receita (borda neon + backing escuro), texto nosso com título + subtítulo.
  Cores por modo, fixas em todo o jogo: Capote verde, Truco vermelho,
  21 roxo, Sinuca ciano, Online amarelo. Ícone minimalista à esquerda (**criar**).
- Loja/Perfil/Conquistas/Como jogar: botões menores ciano/roxo discretos.
- Engrenagem e ⌂: botão circular neon **criar** (o kit não tem botão redondo
  de ícone — `button-round` é pílula larga, não círculo).
- Pill de tampinhas: cápsula verde **criar** (forma de `panel-small` achatada
  não serve; é componente novo) com ícone de tampinha (**criar**).
- Estados: normal, pressionado (glow sobe + afunda 1px), foco visível
  (anel amarelo), sem hover dependente (celular primeiro).

### 4.2 Loja (`shop`) — inclui cosméticos e tacos
- Painel: `panel-dialog` **kit** (faixa de título) como receita, backing
  escuro, rolagem interna; título + ✕ circular.
- Seções (versos/feltros/mesas/tacos/cenários/emotes): cabeçalho com ícone +
  linha neon fina **criar**.
- Card de item: `panel-small` **kit** como receita; swatch mantém a cor real
  do cosmético (não neonizar a prévia — ela mostra o item de verdade).
- Botão do card: preço em verde (dá pra pagar) / apagado + ícone de cadeado
  (não dá) / "Usar" ciano / "Em uso ✓" verde preenchido e desabilitado.
  Estados: comprável, sem tampinhas, possuído, equipado.
- Saldo no topo do painel em verde; toast de compra/erro (seção 4.16).

### 4.3 Perfil (`profile`)
- Painel `panel-dialog`; input de nome **criar** (kit não tem campo de texto):
  borda ciano fina, fundo escuro, foco com glow; contador 16 caracteres.
- Cor do avatar: swatches circulares **criar**, selecionado com anel amarelo
  + check (não só cor).
- Estatísticas: `rank-line` com divisor neon fraco; vitórias em verde.

### 4.4 Conquistas (`ach`)
- Lista: medalha/ícone **criar** (troféu/estrela minimalista), feita = verde/
  amarelo aceso, pendente = cinza-azulado apagado **com texto** "faltam X"
  quando houver progresso; recompensa em verde. Barra de progresso, se um dia
  existir progresso parcial: receita `bar-*` contínua (seção 5).

### 4.5 Ajustes (`settings`) — a tela que mais usa o kit
- Interruptores (som, ambiente, vibração, inverter Y, estabilização, 4 ajudas
  de mira): `toggle-on/off` **kit** (forma inline recolorível), ciano ligado /
  cinza desligado, com rótulo "Ligado/Desligado" mantido (acessibilidade).
- Volumes: `slider` **kit** como receita de controle real (trilho neon,
  preenchimento até o thumb, thumb circular com glow), valor % ao lado.
- Escolhas (`seg`: qualidade, sensibilidade, cenário, câmera, FOV, altura,
  distância, transição, mira): grupo de `button-square` pequenos, selecionado
  = ciano aceso + check/ponto, não selecionado = borda fraca. Onde for escolha
  única "de verdade" (câmera da sinuca), `radio-on/off` **kit** é alternativa
  em lista — mas `seg` compacto ganha no celular; radio fica de reserva.
- Cenário bloqueado (não comprado): cadeado + toast, sem esconder a opção.
- Agrupar com cabeçalhos (Geral / Câmera / Sinuca / Mira) — hoje é uma lista
  longa; neon sem agrupamento vira ruído.

### 4.6 Como jogar (`help`)
- Painel `panel-dialog`; títulos de modo na cor do modo (4.1), texto núcleo
  claro 15–16px, linha 1.5; destaques em amarelo com parcimônia. Sem glow em
  parágrafo. Ícones de modo nos títulos (**criar**).

### 4.7 Setups (Capote / Truco / Sinuca / Online)
- Painel `panel-dialog` na cor do modo; opções em `seg` neon (4.5);
  interruptor de cartas especiais = `toggle` rosa (especial, 2. );
  cosméticos da sinuca (mesa/taco/feltro) em `seg` com nome curto.
- CTA principal grande (`button-round` receita): SENTAR NA MESA verde,
  JOGAR TRUCO vermelho, IR PRA MESA ciano, CRIAR SALA amarelo, ENTRAR verde.
- Online: inputs **criar** (endereço, nome, código — código em caixa alta,
  fonte mono/espaçada, 4 caracteres grandes); assentos em `seg`; "voltar pra
  sala" como botão fantasma roxo. Erros via toast vermelho + borda do campo.

### 4.8 HUD Capote (`capote`) e Online em partida
- Scoreboard: chips `panel-small` achatados **criar** a partir da receita;
  vez = borda amarela + glow; capotou = apagado + 💤/ícone, sem riscar o nome
  a ponto de ilegível. Doses: 4 marcadores (cheio vermelho / vazio contorno)
  **criar** — substitui 🥃○ mantendo leitura instantânea.
- Banner: texto com sombra, palavra-chave na cor do evento; sem caixa neon
  atrás (não cobrir a mesa).
- Aposta: botões numéricos quadrados neon amarelo (`button-square` receita),
  proibida desabilitada com ✕/risco e explicação no hint; escolhida acende.
- Mão fallback: cartas continuam claras (legibilidade do naipe manda);
  só a borda/foco ganha neon ciano. Vermelho de copas/ouros intacto.
- Emotes: botão circular rosa **criar** + painel `panel-small` rosa discreto;
  continua recolhível fora da mão 3D (regra atual).

### 4.9 HUD Truco (`truco`)
- Igual ao Capote, com acento vermelho: GRITAR TRUCO/SEIS/NOVE/DOZE é o botão
  mais quente da tela (vermelho, maior); aceitar = verde, correr = fantasma,
  aumentar = vermelho/amarelo. Mão de 11: banner amarelo pulsante suave
  (respeitar `prefers-reduced-motion`, já tratado no CSS atual).
- Placar de times nos chips; vira/manilha no banner com destaque.

### 4.10 HUD 21 do Boteco (`vinteum`)
- Acento roxo; vidas como 3 corações/marcadores **criar** (cheio vermelho,
  perdido contorno); duelo n/N como barra contínua receita `bar-*` roxa.
- Pedir carta = ciano, Parar = amarelo; itens ativos como chips rosa/roxo
  com ícone de mochila (**criar**), passivos em texto discreto.
- Modal de item: 3 `item-card` receita `panel-small` roxa, tocáveis inteiros,
  "Pular item" fantasma. Modal de duelo/fim: 4.16.

### 4.11 HUD Sinuca (`sinuca`) — cuidado redobrado (mira é sagrada)
- Nada de glow novo sobre a mesa/mira: as faixas da mira (amarela/ciano/
  laranja/magenta) já são o sistema de cores da tacada e **não mudam**.
- Controles inferiores em barra escura translúcida (`pool-controls`):
  ◀ ▶ circulares ciano, slider de força receita `slider` com gradiente
  verde→amarelo→vermelho no preenchimento (força é o único lugar onde
  gradiente de alerta faz sentido), % em texto.
- Zoom/câmera: botões circulares pequenos **criar** (lupa, câmera).
- Seletor de efeito: círculo da branca continua branco realista; só o anel
  externo e o ponto ganham neon ciano; botão "centro" fantasma.
- Bola na mão: setas direcionais **criar**; posição inválida = hint vermelho
  com ícone ⚠ desenhado (não emoji).
- TACAR!: `button-round` vermelho grande — ação principal da tela.
  Rearmar (treino): fantasma. Scoreboard igual 4.8 (grupo/faltam).

### 4.12 Lobby online
- Código da sala grande, espaçado, amarelo, com botão copiar **criar**
  (hoje não há copiar — melhoria pequena, opcional, fora do visual puro).
- Jogadores em `rank-line`: host com coroa/estrela **criar**, você destacado
  ciano, ausente apagado com texto. INICIAR verde (host) / espera em texto;
  Sair fantasma vermelho discreto.

### 4.13–4.16 Transversais
- **Topbar**: ⌂ circular + pill de tampinhas verde em todas as telas;
  engrenagem só no menu (como hoje).
- **Toast**: cápsula escura com borda na cor do evento (verde recompensa,
  vermelho erro, amarelo conquista, ciano info) + ícone; nunca só cor.
- **Modal** (fim de mão/partida/duelo/item): `panel-dialog` receita com
  backing bem escuro e blur do fundo; título na cor do desfecho (verde
  vitória, vermelho derrota, amarelo fim de mão); linhas de resultado
  `rank-line`; ações: primária `button-round` (Revanche/Próxima mão/
  Continuar) + secundária fantasma (Menu/Sair). É aqui que
  `button-continue`/`button-ok`/`button-cancel` do kit inspiram — com texto
  nosso em português.
- **Confirmação**: não existe hoje; se um dia entrar (ex.: sair da run),
  padrão = modal com primária ciano/verde e destrutiva vermelha separada.

---

## 5. O que falta criar no mesmo estilo (não vem no kit)

**Componentes** (receita: traço 2px em tamanho de UI, núcleo claro, glow
externo suave, cantos arredondados, backing `rgba(8,10,24,.88)`):
campo de texto, cápsula/pill, chip de placar, botão circular de ícone,
botão numérico de aposta, marcador de dose/vida, barra contínua (trilho +
preenchimento % qualquer, a partir de `bar-*`), slider real (a partir de
`slider`), divisor com linha neon, badge de preço/cadeado, swatch de avatar,
card de loja/item, linha de lista, scrollbar fina, estado desabilitado/
pressionado/foco para tudo.

**Ícones minimalistas** (desenhar próprios, grade 24×24, traço arredondado,
`currentColor` + glow via CSS — substituem os emojis atuais, que brigam com o
neon e variam por aparelho): casa, engrenagem, fechar ✕, voltar, loja/sacola,
perfil, troféu, livro/ajuda, tampinha (moeda), carta, chama (truco), espadas/
21, bola 8, globo/online, copiar, coroa, robô/bot, som ligado/desligado,
música, vibração, câmera, lupa +/−, setas ◀▶⬆⬇, mira/alvo, mochila (itens),
coração (vidas), copo/dose, sono/capotou, emote/rosto, cadeado, check,
alerta ⚠, play/continuar, sair/porta. ~35 ícones pequenos; desenhar em SVG
inline recolorível (sem fonte de ícones, sem peso de imagem).

**Estados obrigatórios por componente interativo:** normal, pressionado,
foco visível (teclado/PC), desabilitado (com motivo em texto quando for
aposta proibida/cenário bloqueado/sem tampinhas), selecionado/ligado,
carregando (conectando online — spinner neon **criar**, hoje é só texto),
erro. Alvo de toque mínimo 44–48px; `prefers-reduced-motion` sem pulso/glow
animado (o CSS atual já respeita — manter).

---

## 6. Tipografia

Hoje: `system-ui` puro, pesos 500–900 via sistema. O kit usa Montserrat Thin
nos rótulos — fina demais para botão de celular no sol; a família, porém, é a
identidade certa para acompanhar o neon.

**Sugestão (duas famílias, ambas SIL Open Font License 1.1):**
- **Montserrat** (OFL 1.1 — mesma família do kit) para logo, títulos e
  botões, pesos 700/800/900. Uso comercial e embutir permitidos; manter o
  arquivo de licença junto das fontes no repositório.
- **Inter** (OFL 1.1) para texto corrido, hints, placares e números — desenhada
  para tela, legível em 13–16px, algarismos tabulares para placar/aposta.
  Alternativa de peso zero: manter `system-ui` no corpo e embutir só a
  Montserrat dos títulos/botões.

**Como embutir sem pesar** (build é HTML único offline): baixar os WOFF2
`latin` (+ `latin-ext` só se algum glifo faltar — português cabe em latin com
ç/ã/õ/é), subsetar para os pesos usados (Montserrat 700/800, Inter 400/600/700
no máximo), `@font-face` com `font-display:swap` e fallback de sistema. Meta:
**≤ 60 KB** de fonte embutida no total (base64 incluso na conta); se passar,
cortar Inter e ficar só com Montserrat + sistema. Nada de Google Fonts via
rede — o jogo abre offline e o Render dorme.

---

## 7. Ordem de implementação sugerida (quando autorizada)

1. **Tokens + receita neon** em CSS (cores da seção 2, backing, glow, foco,
   estados) sem mudar layout — troca a pele, mantém estrutura/classes.
2. **Menu + topbar + toast + modal** (vitrine; aprovar com captura no celular
   antes de replicar — mesmo portão de aprovação visual do projeto).
3. **Painéis**: loja, perfil, conquistas, ajustes (toggle/slider/seg),
   ajuda, setups.
4. **HUDs**: Capote/Truco/21/Online e por último Sinuca (sem tocar na mira).
5. **Ícones** substituindo emojis tela a tela; fonte embutida; revisão de
   contraste sobre os 3 cenários (boteco/praia/festa) e em desktop.
6. **Verificação**: capturas mobile/desktop antes/depois por tela, testes de
   interface existentes, peso final do HTML único conferido, playtest no A55
   (legibilidade e toque) antes de publicar — publicar só com ok do Daniel.

**Orçamento de peso:** integração não deve adicionar imagens ao build
(SVG inline/CSS apenas) e ≤ 60 KB de fonte; qualquer PNG do kit no build
precisa de justificativa caso a caso.

## 8. Decisões que são do Daniel (antes de implementar)

1. **Intensidade**: neon "letreiro de boteco à noite" (glow forte, fundo bem
   escuro) ou neon discreto sobre o vidro quente atual? O plano assume o
   primeiro, com backing frio — é a maior mudança de identidade.
2. **Rosa** só para especiais/emotes/festa (proposto) ou entra como cor de um
   modo?
3. **Fonte**: Montserrat + Inter embutidas (≤60 KB) ou só Montserrat +
   sistema (mais leve)?
4. Emojis saem todos (ícones desenhados) ou ficam nos textos de fala/toast?

## 9. Riscos e cuidados

- Legibilidade sobre cenário claro (praia) e feltro verde: backing escuro
  obrigatório; testar as 3 cenas, não só o lobby.
- Glow em excesso cansa e esconde estado: glow marca foco/vez/ação principal,
  não tudo ao mesmo tempo.
- Não re-renderizar painel sob o dedo (regra atual do `ui.css`) continua
  valendo — slider/toggle atualizam sem reconstruir a tela.
- Remover o comentário com nome do estúdio de qualquer SVG derivado
  (nome/logo fora da CC0 — ver `ORIGEM-E-LICENCA.md`); crédito não é exigido,
  mas registrar a origem CC0 + IA no repositório é o certo.
- A mira da sinuca e as cores das cartas não entram no redesenho.
