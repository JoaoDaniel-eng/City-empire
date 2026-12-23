# Física avançada da sinuca do Capotou — auditoria e plano

Auditoria somente-leitura feita em 2026-12-22. Nenhum código do jogo foi
modificado; este é o único arquivo criado. Referência externa:
[OpenBilliards](https://github.com/facebookexperimental/openbilliards)
(commit público `d91013e`, clone raso em `/tmp` só para leitura) e a
literatura que ele cita (Han 2005, Mathavan et al. 2010/2014, Stronge,
Alciatore TP A-5/A-14/A-30/A-31, Coriolis 1835, pooltool/Kiefl 2024).

**Resumo executivo.** A física atual do Capotou já é um modelo clássico
correto na estrutura (deslizamento→rolamento com spin 3D, impulso
bola-bola com throw, tabela com atrito+english, mira pelo mesmo stepper).
O que falta para "alto nível" não é reescrever: é (1) separar e calibrar
os três coeficientes de atrito do feltro, (2) throw com μ dependente da
velocidade (Alciatore) e regime stick/slip, (3) tabela Han/Kiefl com
contato acima do centro e regimes grip/slip, (4) squirt por endmass,
(5) caçapa por geometria de mandíbula sem "sucção", (6) contato
bola-bola resolvido no instante exato (CCD dentro do subpasso) para
eliminar artefato de penetração, e (7) opcionalmente massé "grounded"
(curva sem sair do feltro), que o estado atual já quase suporta.
Portar o kernel orientado a eventos inteiro (37 mil linhas de Rust) não
é viável nem necessário; portar os *resolvedores* (fórmulas fechadas por
colisão) para JS puro é viável e barato.

---

## 1. Licença do OpenBilliards (lida nos arquivos reais)

Arquivos lidos no clone: `LICENSE`, `NOTICE`, `THIRD_PARTY_NOTICES.md`
(raiz do repositório).

- **`LICENSE` = MIT**, copyright "Meta Platforms, Inc. and affiliates".
  Permite usar, copiar, modificar, mesclar, publicar, distribuir,
  sublicenciar e **vender**, inclusive uso comercial, com uma única
  condição: incluir o aviso de copyright e o texto da permissão em
  cópias ou porções substanciais. Sem garantia.
- **Exceção Apache 2.0 confirmada**: o próprio `LICENSE` traz uma nota —
  partes derivadas de código de terceiros sob Apache License 2.0 (os
  arquivos listados em `THIRD_PARTY_NOTICES.md` e o binário WASM do
  kernel) **permanecem sob Apache 2.0**. O `NOTICE` identifica a origem:
  **pooltool** (https://github.com/ekiefl/pooltool), Copyright (c) Evan
  Kiefl and contributors, traduzido de Python para Rust/JavaScript e
  modificado pelos autores do OpenBilliards.
- `THIRD_PARTY_NOTICES.md` lista os arquivos derivados um a um. Os que
  importam para física são quase todos os resolvedores do kernel:
  `crates/pool-core/src/evolve.rs`, `params.rs`, `sample.rs`,
  `resolve/ball_ball.rs`, `resolve/ball_table.rs`, `resolve/cushion.rs`
  (Han 2005), `resolve/cushion_stronge.rs`, `resolve/cushion_mathavan.rs`,
  `resolve/cushion_airborne.rs`, `resolve/strike.rs` (squirt/massé),
  `sim/detect.rs`, `table.rs`, `cue_clearance.rs`, além de
  `web/scene/table.js` e `web/scene/cuestick.js`. Cada um declara a
  linhagem no topo ("Derived from pooltool … Apache-2.0 … modified").
  Ou seja: **justamente as fórmulas que interessam (throw, Han, squirt,
  evolução analítica) estão na parte Apache**, não na MIT.
- Terceiros vendorizados (three.js r170 MIT, mp4/webm-muxer MIT, fontes
  OFL 1.1, crates Rust MIT-compatíveis) não interessam se nada for
  copiado de `web/vendor/`.

### Conclusão da licença

**Pode adaptar código, inclusive comercialmente — não é preciso
reimplementar só da literatura.** Condições práticas para o Capotou:

1. Código adaptado de arquivos **MIT** do OpenBilliards: manter
   "Copyright (c) Meta Platforms, Inc. and affiliates" + texto MIT num
   arquivo de avisos do projeto (ex.: `THIRD_PARTY_NOTICES.md` na raiz
   ou seção "Créditos/licenças" acessível no jogo/site).
2. Código adaptado dos **resolvedores derivados do pooltool (Apache
   2.0)**: Apache também permite uso comercial, modificação e
   distribuição, exigindo: (a) cópia da licença Apache 2.0 acompanhando
   a distribuição; (b) preservar avisos de copyright/atribuição
   (Evan Kiefl and contributors; e a atribuição aos autores do
   OpenBilliards pela tradução/modificação); (c) reproduzir o conteúdo
   do `NOTICE` pertinente; (d) **marcar os arquivos modificados** com
   aviso de que foram alterados (Apache §4b) — ex.: cabeçalho em
   `sinuca.js`: "trechos adaptados de pooltool/OpenBilliards, Apache
   2.0, modificados para o Capotou em 2026"; (e) sem uso de marcas
   (não chamar o jogo de OpenBilliards/pooltool nem sugerir endosso).
   A Apache inclui ainda concessão de patentes com terminação em caso
   de litígio de patente — irrelevante aqui, mas é parte do pacote.
3. Como o jogo é distribuído como **arquivo único** (`capotou-3d.html`
   via vite-plugin-singlefile), o aviso precisa viajar dentro do
   artefato ou numa página alcançável a partir dele: comentário no topo
   do bundle não basta se o minificador remover; o caminho seguro é uma
   tela "Sobre/Créditos" no jogo com os textos MIT+Apache e o NOTICE,
   mais os cabeçalhos nos fontes.
4. Citação acadêmica do pooltool (Kiefl 2024, JOSS 9(101), 7301,
   doi:10.21105/joss.07301) é pedida pelo projeto upstream como
   cortesia científica, não como condição da Apache — incluir nos
   créditos resolve os dois lados.

Recomendação de processo: mesmo podendo adaptar, vale reimplementar as
fórmulas em JS idiomático do Capotou (unidades próprias, estado atual)
citando a fonte em comentário — isso mantém o código enxuto, evita
arrastar a arquitetura de eventos do kernel e deixa a atribuição clara
por função. Onde a fórmula for transcrita de forma próxima (Han/Kiefl,
μ(v) de Alciatore via pooltool), o cabeçalho Apache se aplica àquele
trecho.

---

## 2. Auditoria da física atual do Capotou

Fonte única: `src/logic/sinuca.js` (902 linhas). A mira visual vive em
`src/three/world.js` (`poolAim`, ~linha 2756) e a orquestração em
`src/main.js` (`startSinuca`, ~linha 1011). Testes:
`testes/fisica.test.js` (15 testes) e `testes/mira.test.js` (14 testes).

### 2.1 Geometria e unidades

- Mesa 360×640 un., tabela de 40 un., retângulo entre faces 280×560
  (2:1), mapeamento isotrópico para o 3D: 1 un. ≈ 4,07 mm
  (1,14 m / 280). Bola R = 8 un. (Ø ≈ 65 mm — bola brasileira, menor que
  a de pool US de 57,15 mm do OpenBilliards). Centros em
  x∈[48,312], y∈[48,592]; y para baixo (tela).
- Caçapas nos cantos do retângulo das tabelas e no meio das laterais,
  `POCKET_R = 14` un. (1,75·R), boca com meia-abertura
  `mouthHalf = 23` un. e mandíbulas circulares `jawR = 3` un.
  (`pocketJaws()`).
- Estado da bola: `{x, y, vx, vy, wx, wy, wz, pocketed}` — spin é vetor
  3D completo (wx, wy = rotação horizontal follow/draw/rolamento;
  wz = giro vertical/english). Não há z/vz: **sem salto, sem bola no
  ar, sem massé aéreo** por construção.

### 2.2 Movimento e atrito com o feltro (`integrateFriction`)

Dois regimes + parada (constantes em `PHYSICS`, linhas 63–76):

| Grandeza | Valor no jogo | Equivalente SI* | Literatura (pooltool/OpenBilliards) |
|---|---|---|---|
| Deslizamento `slideAccel` | 420 un/s² | 1,71 m/s² → μs ≈ 0,174 | μs = 0,20 |
| Rolamento `rollDecel` + `rollViscous·v` | 130 + 0,22·v un/s² | 0,53 m/s² + termo viscoso → μr ≈ 0,054–0,076 | μr = 0,01 |
| Giro lateral `spinDecayTau` | exponencial τ = 1,1 s, corte em \|wz\|<0,6 | — | decaimento **linear** α = 5·u_sp·g/(2R) ≈ 10,9 rad/s² |
| Parada `stopSpeed` | 7 un/s | 0,03 m/s | tempo finito exato |

\* conversão pela escala declarada no cabeçalho do arquivo (4,07 mm/un.).

- **Deslizamento está certo na forma**: atrito cinético oposto ao
  deslizamento do ponto de contato `u = (vx − R·wy, vy + R·wx)`, com
  torque (2,5/R)·a (I = 2/5·mR²). Medido: tacada no centro a
  power 0,5 (695 un/s) entra em rolamento em 0,473 s a 496 un/s =
  exatamente 5/7·v0, como manda a teoria (Coriolis). Follow/draw
  funcionam pelo mesmo mecanismo (teste dedicado passa).
- **Rolamento é 5–7× mais forte que o feltro real** e tem termo
  viscoso (0,22·v) que a literatura não usa (lá é Coulomb puro,
  μr·g constante). É uma escolha de ritmo de jogo numa mesa de 2,28 m:
  com μr = 0,01 uma bola a 2,8 m/s rolaria ~40 m (≈ 28 s) — a tacada
  nunca acabaria. Mas o preço é que distâncias de parada não seguem a
  lei v² do lag real e o "toque de segurança" (safety) fica menos
  previsível. Há meio-termo (ver plano, Fase 1).
- **Giro lateral decai exponencial**, não linear: english forte dura
  proporcionalmente mais que english fraco, ao contrário do real
  (torque de atrito de spinning ≈ constante → wz cai linear até zero).
  Na prática: efeito lateral máximo (wz ≈ 261 rad/s medido em tacada
  máxima com a=0,5) ainda tem ~40% após 1 s; no modelo linear de
  ≈10,9 rad/s² ele duraria muito mais em valor absoluto, mas a
  *forma* da curva muda o quanto sobra ao chegar na tabela conforme a
  distância — é o que o jogador calibra no "kick" com english.
- Transição deslizamento→rolamento por limiar `slip > 1,5` un/s, sem
  regime "spinning" separado (bola parada girando: wz decai, v=0 —
  funciona, mas `ballsMoving` trata \|wz\|>0,5 como movimento, então a
  tacada só termina quando o giro morre: até ~4–6 s de espera num
  english residual forte; o teste aceita < 6 s).

### 2.3 Bola-bola (`substep` + `applyThrow`)

- Impulso de massas iguais, restituição **e = 0,96** constante
  (literatura: e_b = 0,95), conservação de momento verificada em teste
  (frontal e cortes 30/45/60°). Transferência por ângulo correta:
  frontal transfere quase tudo, corte fino pouco.
- **Throw**: atrito tangencial `ballFriction = 0,06` como fração do
  impulso normal, com `jt = clamp(−0,18·rel, ±0,06·impulso·2)`, onde
  `rel` é a velocidade superficial relativa no contato incluindo wz
  dos dois lados; atualiza wz das duas bolas com −(2,5/R)·jt.
  Problemas medidos nesta auditoria (desvio da direção do alvo em
  relação à linha de centros, stun):
  - corte 30°: −5,6° a 150 un/s, −4,9° a 400, −3,1° a 900, −1,0° a
    1600 — a tendência "throw cai com a velocidade" existe só como
    efeito colateral do teto, não como μ(v); e o pico (~6,2° a
    45°/150 un/s) está acima da faixa real (Alciatore: pico 4–6° em
    meia-bola lenta, caindo rápido; OpenBilliards ancora 5,25°).
  - **english frontal desvia o alvo 6,8°** (a=±0,45, power 0,5) — spin-
    induced throw real nessa velocidade é ~1–2°. É o desvio mais
    perceptível para quem joga com efeito: a bola alvo "anda de lado"
    demais.
  - **artefato em alta velocidade**: a 1600 un/s o desvio troca de
    sinal (+2,2° a 45°, +3,0° a 60°). Causa: contato detectado após
    penetração (até ~4 un. por subpasso a velocidade máxima), normal
    calculada já com os centros deslocados, throw aplicado sobre essa
    normal torta. Não é físico; é o preço de detectar colisão por
    sobreposição em vez de no instante do contato.
  - Sem regime stick (1/7): quando o deslizamento superficial é
    pequeno, o real "gruda" (gearing english cancela o throw); aqui o
    fator 0,18 aproxima, sem o cancelamento exato.
  - Spin horizontal (follow/draw) não entra no throw (só wz): no real,
    topspin/backspin geram componente vertical de throw (micro-salto)
    e alteram levemente o desvio — fora do alcance 2D, aceitável.

### 2.4 Tabela (`railBounce` + mandíbulas)

- Restituição **e = 0,75** constante, atrito tangencial
  `railFriction = 0,18` do impulso normal, `dvt` limitado a 55% do
  deslizamento tangencial `slipT = vt − R·wz`; wz atualizado por
  −(2,5/R)·dvt. English muda a saída para o lado certo (teste passa;
  medido: tacada perpendicular power 0,5 com a=±0,45 sai com
  vy = ∓~68 un/s a mais que sem efeito — ordem de grandeza plausível).
- Medido (bola rolando a ~600 un/s, ângulo medido da normal):
  incidência 15°→sai 9,1°; 30°→19,3°; 45°→42,4°; 60°→62,1°;
  75°→80,9°. Ou seja: em ângulo fechado a bola sai **mais
  perpendicular** que o espelho (atrito tangencial forte demais
  relativo à restituição), em ângulo aberto sai mais rasante. O real
  (Han/Mathavan, Jewett): rolando vs deslizando muda o rebote em
  ~14°±2; a restituição efetiva cai com a velocidade normal
  (Mathavan: v_out ≈ 0,818·v_in em rolamento perpendicular
  0,28–3,5 m/s; Han: e(v) quadrático 0,39→0,77→cai). Aqui e é fixo e
  o contato é no equador da bola — falta o fato central do modelo de
  Han: **a tabela toca acima do centro** (nariz a 63,5% do diâmetro,
  sinθ = 0,27), o que acopla spin horizontal ao rebote (follow "pula"
  na tabela, draw morre nela) e cria os regimes grip/slip. Hoje
  follow/draw não afetam a tabela em nada — só english.
- Mandíbulas: círculos com e = 0,7, sem atrito tangencial nem english
  (só reflexão normal). Raspão de boca é, portanto, mais "seco" que o
  real e que a própria tabela.

### 2.5 Caçapas

- Captura por distância do centro: cai se `d < 14` e (velocidade <
  1150 un/s ≈ 4,7 m/s **ou** `d < 9,5`). Mais uma **"sucção"** de
  520 un/s² (≈2,1 m/s²) dentro de d < 21 un. quando a bola vai em
  direção à caçapa (cos > 0,35).
- Medido (caçapa lateral, aproximação reta): deslocamento lateral de
  até **16 un. (2R!) cai em qualquer velocidade testada** (200–1800
  un/s) e 20 un. cai a 200 un/s. É uma caçapa muito generosa — bom
  para casual, mas a sucção cria trajetórias curvas visíveis perto da
  boca e torna "bola na boca que não cai" quase impossível, tirando a
  tensão do raspão. Não há modelo de boca por geometria (largura da
  boca vs ângulo/velocidade de entrada, mandíbula que rejeita bola
  rápida mal centrada) além do corte binário de velocidade.
- A favor: sem parede invisível nas bocas (tabela só fora da boca),
  limite de segurança absoluto, e a mira reconhece a boca
  (`aimRay` com captura a 0,92·POCKET_R).

### 2.6 Tacada (`strikeCue` + `cueSpeed`)

- Velocidade `70 + 1830·power^1,55` un/s: power 0,02→74 (0,30 m/s),
  0,25→283, 0,5→695 (2,83 m/s), 1→1900 (7,73 m/s — teto de quebra
  realista; OpenBilliards aceita até 15 m/s). Curva boa para toque
  suave. Slider da UI vai de 2% a 100% (`src/main.js:1052`).
- Ponto de contato (a, b) em raios, clamp silencioso no círculo de
  miscue 0,5; ω_follow = 2,5·b·v/R e wz = 2,5·a·v/R — fórmulas certas
  (b=0,4 ⇒ rolamento puro imediato). Perda de velocidade de até 12%
  no limite do miscue (arbitrária, mas razoável).
- **Sem squirt**: a branca sai exatamente no ângulo mirado mesmo com
  english máximo. No real, endmass do taco desvia 0,5–3° para o lado
  oposto do efeito (OpenBilliards: 3,12° no cenário-âncora deles;
  TP A-31: ψ≈2,15° com razão de endmass 20, 0,48° com 100, a
  b/R=3/8). Quem joga com english no Capotou acerta onde mira — mais
  fácil que o real, e a mira não precisa compensar.
- **Sem elevação**: não há parâmetro de ângulo do taco ⇒ sem jump, sem
  massé, sem swerve. Miscue não existe como evento (clamp silencioso);
  a UI limita o ponto a 0,5R, então é coerente.
- Bot (`botAim`): mira bola fantasma com erro gaussiano por skill,
  penaliza bloqueio, **sem spin por desenho** e sem considerar
  throw/squirt (não há squirt para considerar).

### 2.7 Mira (guia instantâneo + previsão pelo mesmo stepper)

- `aimGuide`/`aimRay`: raio analítico com a **mesma geometria** da
  física (2R entre centros, faces das tabelas, bocas, mandíbulas,
  captura de caçapa). Fantasma exata a 2R, ponto de contato, direção
  inicial do alvo e seta cortada pelo primeiro obstáculo. Responde no
  mesmo frame do arrasto. Limitação: é geometria pura — não sabe de
  throw (a seta do alvo é a linha de centros, desvia até ~6° do real
  em corte lento), nem de curva por spin antes do contato (não há
  curva hoje, pois sem elevação a branca vai reta até deslizar→rolar
  na mesma direção), nem de squirt (não existe).
- `predictShot`: clona as bolas, aplica `strikeCue` e roda **o mesmo
  `stepPhysics`** — previsão e partida são o mesmo modelo, incluindo
  follow/draw/english e rebote segmentado (pré/pós/rebote da branca e
  do alvo). Horizonte declarado: até 1,25 s após o contato (ou trechos
  de rebote completos); sem contato, até 2,5 s. Em `main.js` a
  previsão é refeita com throttle de 55 ms e **descartada se a chave
  (ângulo/força/efeito/posições) mudou** — a linha instantânea é do
  guia, a previsão refina; foi a correção do atraso da v1.3.0.
- Testes de mira: fantasma prevista vs real desvia < 1,5 un. nos 5
  cenários (frontal, corte, follow, draw, english); 8 cenários
  obrigatórios da v1.3.1 cobrem obstáculos, tabela, caçapa e força.

### 2.8 Timestep, determinismo, multiplayer

- **Timestep fixo 1/480 s** com acumulador em `createShot.advance`
  (teto anti-espiral de 0,05 s/frame). `stepPhysics` subdivide dt
  maior automaticamente. Sem tunneling: velocidade máxima 1900 un/s =
  ~4 un/passo contra janela de detecção de 16 un.
- Determinismo medido: mesma tacada repetida ⇒ estado final
  **bit-idêntico** (JSON igual); frameDt 1/30, 1/60, 1/120, 1/240 ⇒
  diferença máxima **0** nas posições finais (o teste só exige <0,6).
  Isso vale **na mesma engine JS**: `Math.pow/hypot/exp` não são
  bit-exatos entre navegadores/CPUs por especificação, então
  re-simulação cruzada (outro aparelho) pode divergir em ulps e,
  numa quebra caótica, amplificar. Não há hash de versão da física
  nem seed registrada da tacada.
- **Multiplayer: a sinuca não é online.** O servidor
  (`servidor/server.js`) só importa `src/logic/capote.js` (cartas por
  código de sala); a sinuca é local contra o bot Seu Nestor ou treino
  (`startSinuca` em `main.js`), simulada no próprio cliente via
  `createShot` + `requestAnimationFrame`. Logo, hoje não há "quem
  simula" para arbitrar — mas qualquer sinuca online futura herda a
  questão: ou o servidor simula (Node roda o mesmo `sinuca.js`, é
  lógica pura) e manda o resultado/estado, ou os clientes trocam só
  parâmetros da tacada e re-simulam (exige determinismo cruzado que o
  JS puro não garante bit a bit).

### 2.9 Custo medido

Rodado nesta auditoria (VM compartilhada, headless, Node):
`node --test testes/fisica.test.js testes/mira.test.js` → **28/29
passam**; a falha é o orçamento de custo da mira:

- Quebra completa (16 bolas): 2824 subpassos em 89,1 ms ⇒
  **31,5 µs/subpasso**. A 480 Hz, 1 s de tacada com mesa cheia custa
  ~15 ms de CPU total, fatiado em 8 subpassos/frame a 60 Hz
  (~0,25 ms/frame) — folgado para o A55.
- Previsão da quebra (`predictShot`): **47,8 ms/chamada** nesta VM,
  acima do orçamento de 40 ms do teste (`mira.test.js:81`). Na prática
  ela roda com throttle de 55 ms e o guia instantâneo cobre o frame,
  mas 48 ms na thread principal é um engasgo visível se o A55 for
  ~2× mais lento que esta VM em JS single-thread. É o custo a vigiar
  em qualquer física nova: cada modelo adicionado entra também na
  previsão.
- Referência OpenBilliards (hardware Apple M, WASM): tacada típica
  0,18 ms, quebra de 15 bolas 7,7–8,0 ms p50 — porque resolve por
  eventos em forma fechada, sem timestep. Não é comparável direto
  (outra máquina, outro modelo), mas mostra o teto do que a
  arquitetura orientada a eventos compra.

---

## 3. Estudo do OpenBilliards

### 3.1 Arquitetura

Kernel em Rust (`crates/pool-core`, ~37 mil linhas com testes/fixtures)
compilado para um **único binário WASM canônico** commitado no repo;
SDK TypeScript, bindings Python (PyO3) e CLI nativa dirigem o mesmo
kernel. Disciplinas (9-ball, 8-ball WPA, snooker WPBSA, carambola UMB,
one-pocket) são dados/regras sobre o registro de eventos, sem
re-simular.

O coração é **orientado a eventos com forma fechada**, herdado do
pooltool: entre colisões, cada bola está num estado de movimento
(sliding, rolling, spinning, airborne, stationary, pocketed) cuja
trajetória é polinômio de baixo grau em t; o próximo evento é a menor
raiz real de polinômios de grau ≤ 4 (um por interação candidata:
bola-bola, bola-tabela reta/circular, caçapa, transição de regime).
Resolve-se o evento (impulso fechado), fotografa-se as bolas afetadas
e repete-se. Uma tacada = ~5–25 mil resoluções de raiz em vez de
~30 mil passos de integração; amostrar o estado em qualquer instante
é avaliar a fórmula (replay/DVR grátis).

**Determinismo**: kernel é função pura (estado inicial + parâmetros +
seed → lista de eventos); sem relógio, sem aleatoriedade ambiente;
floats do WASM são especificados, então o mesmo binário é bit-exato
em qualquer plataforma; eventos simultâneos têm comparador congelado;
o registro embute hash de versão do kernel e replay de outra versão é
recusado. Replay/compartilhamento carrega só parâmetros da tacada.

### 3.2 Modelos e coeficientes (defaults lidos em `params.rs` e nos resolvedores)

- **Feltro — três coeficientes independentes** (`BallParams`):
  μs = 0,20 (deslizamento), μr = 0,01 (rolamento), u_sp =
  (10·2/5/9)·R ≈ 0,0127 m (spinning; decaimento linear de wz a
  α = 5·u_sp·g/(2R) ≈ 10,9 rad/s²). Presets de pano calibrados
  (Simonis 860 = default; 760 mais rápido etc.), cada entrada com
  proveniência declarada (calibrado/literatura/estimado). Evolução
  analítica (`evolve.rs`): deslizamento com direção de slip constante,
  τ_slide = 2|u0|/(7μs·g); rolamento reto com desaceleração μr·g;
  spinning parado; aéreo balístico sem arrasto/Magnus.
- **Bola-bola** (`resolve/ball_ball.rs`, Alciatore TP A-5/6/14 via
  pooltool): e_b = 0,95; throw com **μ(v) = a + b·exp(−c·v)**,
  a = 0,009951, b = 0,108, c = 1,088 (v = velocidade superficial
  relativa no contato, m/s) — μ cai de ~0,118 (v→0) a ~0,01 (v alto);
  regimes **slip** (ΔV_t = μ·(J_n/m) na direção oposta ao slip) e
  **stick** (ΔV_t = −1/7·(…), quando o slip reverteria — inclui o
  cancelamento por gearing english); Δω = (5/2R)(n̂ × ΔV_t) nas duas
  bolas; componente vertical do throw mantida (micro-salto), com
  guarda anti-Zeno. Âncoras: throw de meia-bola lenta pico 4–6°
  monótono decrescente com a velocidade; curva μ(v) conferida contra
  a banda de bola suja de Alciatore [0,034, 0,057] a 5 m/s.
- **Tabela** — três resolvedores selecionáveis:
  `cushion.rs` **Han 2005 com correções de Kiefl** (o default):
  contato no nariz a h = 0,635·2R (sinθ = 0,27), impulso rígido 3D com
  regimes grip/slip, restituição por gancho e(v_n) =
  clamp(e0 + k_v(v_n − v_ref), 0,6, 0,98) com e0 = 0,85, k_v = 0 no
  default, atrito μ = f_c = 0,2 com gancho μ(v_slip) opcional;
  `cushion_mathavan.rs` **Mathavan 2010** (medido em câmera rápida;
  figuras do paper digitalizadas, 240/247 pontos dentro da incerteza
  +5%); `cushion_stronge.rs` **Stronge** (compliance tangencial).
  Âncora: dispersão de rebote rolando-vs-deslizando de Jewett
  14°±2 sai 15,0° no default. Limitação declarada: Han extrapola sem
  aviso acima de ~2,5 m/s de velocidade normal.
- **Tacada** (`resolve/strike.rs`, Alciatore TP A-30/A-31 via
  pooltool): ponto de contato corrigido pelo raio da sola
  (a,b)/(1 + r_sola/R); velocidade e ω 3D completos com elevação θ
  (vz = −v·sinθ ⇒ salto legal); **squirt por endmass** (TP A-31 eq.
  13; taco default m = 0,567 kg, end_mass = m_bola/30 ≈ 5,7 g,
  r_sola = 10,6 mm; referências ψ ≈ 2,15°/0,48° para razões de
  endmass 20/100 a b/R = 3/8); limite de miscue 0,5R no ponto de
  contato (0,58R no taco de truque do catálogo); **massé** com regime
  "pinch" de Coriolis (taco quase vertical, bola pressionada contra o
  feltro, curva grounded; boomerang completo que re-acelera exige
  Magnus contínuo e fica fora por desenho — massé passa 5/6 checagens
  contra footage).
- **Caçapas/geometria** (`table.rs`, derivado do pooltool): mesa de
  torneio 9 ft medida (bocas 4,5"), mandíbulas como arcos circulares
  reais (segmentos circulares de tabela com normal própria, mesmo
  resolvedor Han/Stronge/Mathavan), captura quando o centro entra no
  raio da caçapa — sem sucção; a generosidade vem da geometria da
  boca, não de força inventada.
- **Custo** (deles, Apple M): tacada típica 98,9 µs nativo / 0,18 ms
  WASM; quebra 15 bolas 7,74–7,98 ms p50 no navegador; amostragem da
  mesa ~4–5 µs/frame. Orçamentos por disciplina afirmados em CI
  contra o WASM canônico.

### 3.3 O que é viável em JS puro no arquivo único (sem WASM)

Viável e barato (fórmulas fechadas por evento, estado atual serve):

1. **Três coeficientes de feltro** com decaimento linear de wz —
   troca de constantes + forma da lei em `integrateFriction`.
2. **Throw Alciatore μ(v) com stick/slip** — resolvedor bola-bola
   continua sendo um impulso por contato; só muda a conta de jt
   (precisa da velocidade em m/s: converter pela escala 4,07 mm/un.).
3. **Tabela Han/Kiefl** — impulso 3D fechado por rebote, com contato
   acima do centro acoplando wx/wy/wz; mandíbulas reusam o mesmo
   resolvedor com normal radial. É a maior fórmula individual
   (~100–150 linhas adaptadas), mas é uma função pura.
4. **Squirt por endmass** — um ângulo a mais em `strikeCue`
   (ψ(a) via TP A-31) + guia de mira usando o ângulo efetivo.
5. **Massé grounded (curva sem sair do feltro)** — o estado já tem
   wx, wy, wz e o atrito de deslizamento já curva a trajetória se o
   eixo de spin tiver componente ao longo do movimento
   (u = (vx − R·wy, vy + R·wx): wx ao longo de vx gera slip lateral).
   Falta só a entrada: elevação do taco gerando esse ω inclinado
   (regime Coriolis simplificado) + UI. Sem z/vz, sem salto.
6. **CCD dentro do subpasso** (tempo exato de contato bola-bola por
   quadrática, e bola-tabela/mandíbula idem): elimina o artefato de
   penetração e a troca de sinal do throw em alta velocidade, sem
   mudar a arquitetura de timestep fixo. Opcionalmente permite baixar
   para 240 Hz com a mesma precisão de contato.
7. **Caçapa geométrica**: remover a sucção, calibrar boca/mandíbula e
   critério de captura por posição+velocidade de entrada.

Não viável / não vale no Capotou:

- **Kernel orientado a eventos completo** (detecção por raízes
  quárticas, estados analíticos, cluster de quebra complacente,
  registro de eventos): é outro motor (dezenas de milhares de linhas
  com a calibração), exigiria reescrever mira, animação (amostragem),
  regras e testes. O ganho (precisão de contato + custo por tacada)
  é capturado em grande parte pelo item 6 + resolvedores melhores.
- **3D completo** (jump shot, bola no ar, tabela em altura, throw
  vertical/micro-salto): exige z/vz no estado, renderização em altura,
  regras de falta por salto, câmera — escopo de outra etapa, decisão
  do Daniel. Massé aéreo idem.
- **Determinismo bit-exato multiplataforma em JS puro**: floats JS são
  IEEE-754 double e +,−,×,÷,√ são exatos, mas `Math.pow/exp/hypot/
  sin/cos/atan2` variam entre engines. Dá para chegar a "quase"
  (trocar transcendentais do caminho quente por aproximações próprias
  determinísticas), mas bit-exato garantido só com WASM canônico ou
  servidor arbitrando. Para o Capotou, servidor arbitrando é mais
  simples (ver Fase 5).
- **Catálogo de equipamentos/presets calibrados** (panos, tacos,
  mesas com proveniência): exagero para o jogo; no máximo 1 preset
  "mesa de boteco" bem calibrado + talvez feltro rápido/lento como
  cosmético que já existe na loja — atenção: cosmético que muda
  física vira vantagem; manter física igual para todos.

---

## 4. Plano de implementação em fases

Regras do plano: uma fase por vez, física só em `src/logic/sinuca.js`
(mira em `aimGuide`/`predictShot` no mesmo arquivo; desenho em
`src/three/world.js`; controles em `src/main.js`), testes novos em
`testes/fisica.test.js`/`testes/mira.test.js` por fase, nada publicado
sem ok do Daniel. Cada fase mantém a anterior verde. Atribuição:
cabeçalho Apache/MIT conforme §1 já na Fase 0.

### Fase 0 — Avisos e linha de base (sem mudar física)

- Criar `THIRD_PARTY_NOTICES.md` na raiz do projeto (MIT Meta +
  Apache 2.0 pooltool/Kiefl + NOTICE) e tela de créditos no jogo
  exibindo os textos (o artefato é arquivo único).
- Congelar âncoras atuais em teste (distâncias de parada por power,
  throw por corte/velocidade, rebote por incidência/english, captura
  de caçapa) para medir o delta de cada fase — os números desta
  auditoria servem de ponto de partida.
- Risco: nenhum. Validação: suíte atual 28/29 (custo da mira já falha
  nesta VM; registrar o número no A55 antes de mexer).

### Fase 1 — Feltro em 3 regimes com coeficientes independentes

- `integrateFriction`: μs (deslizamento) calibrado ~0,19–0,20
  equivalente (slideAccel ≈ 480 un/s²); rolamento Coulomb puro sem
  termo viscoso, μr de compromisso para a mesa curta
  (rollDecel ≈ 55–75 un/s², μr ≈ 0,023–0,031 — entre o real 0,01 e o
  atual 0,054; decidir por playtest: tempo de tacada e distância do
  toque suave são o critério, não o número bonito); wz com
  decaimento linear α ≈ 10,9 rad/s² convertido (α independe da escala
  de comprimento) com clamp em zero; regime spinning explícito
  (parada girando não segura a tacada: `ballsMoving` ignora wz
  residual abaixo de limiar maior, ou a sessão encerra e zera).
- Arquivos: `sinuca.js` (PHYSICS + integrateFriction + ballsMoving).
- Riscos: ritmo da partida muda (bolas andam mais); bot (power por
  distância) precisa recalibrar; quebra encaçapa mais/menos.
- Validação: cenários 6 (fraca), 7 (forte), 8/9/10 (topspin/backspin/
  sidespin — distância e curva de decaimento), parada em tempo
  finito, lag v² (distância ∝ v² no rolamento).

### Fase 2 — Bola-bola: throw Alciatore μ(v) + stick/slip + CCD

- `applyThrow` → resolvedor único: slip superficial completo
  (inclui wz dos dois lados; wx/wy só se um dia houver 3D), μ(v) =
  a + b·exp(−c·v_ms) com os coeficientes do pooltool/OpenBilliards,
  regime stick com teto 1/7 (gearing english cancela), Δω coerente
  nas duas bolas, conservação de momento exata.
- CCD no subpasso: para pares que vão se tocar dentro de dt, avançar
  até o instante de contato (quadrática), resolver, continuar o resto
  do subpasso. Idem tabela/mandíbula se o custo permitir; senão só
  bola-bola (onde o artefato foi medido). Manter 480 Hz nesta fase;
  avaliar 240 Hz + CCD depois medindo custo da previsão.
- Arquivos: `sinuca.js` (substep, applyThrow→resolveBallBall).
- Riscos: throw menor em english muda a mira aprendida; CCD mal feito
  quebra raspão/rack (testes existentes cobrem); custo por subpasso
  sobe (só pares próximos pagam a quadrática).
- Validação: cenários 1 (frontal), 2 (ângulo — throw por corte ×
  velocidade monótono, pico 4–6°), 3 (várias bolas/quebra), 10
  (sidespin — gearing cancela, english frontal ≤ ~2°), 12 (sequências
  — sem ganho de energia, sem sinal trocado em alta velocidade).

### Fase 3 — Tabela Han/Kiefl + mandíbulas com atrito

- `railBounce` → impulso Han 2005 corrigido por Kiefl: contato a
  sinθ = 0,27 acima do centro, grip/slip, e(v_n) com gancho
  (começar e0 ≈ 0,80–0,85 constante, k_v pequeno negativo calibrado
  por playtest), μ_tabela ≈ 0,18–0,20. Follow/draw passam a afetar o
  rebote; english idem com acoplamento certo. Mandíbulas usam o mesmo
  resolvedor com normal radial (fim do rebote "seco" e=0,7).
- Arquivos: `sinuca.js` (railBounce, trecho de mandíbulas do substep).
- Riscos: é a fase que mais muda a sensação (bank/kick); constantes
  da literatura são de mesa de torneio — mesa de boteco brasileira
  (bola 65 mm, tabela mais mole) pede e menor; calibrar com âncoras:
  rebote perpendicular rolando v_out/v_in, dispersão rolando-vs-
  deslizando ~14°, kick com english 1/2/3 tabelas.
- Validação: cenários 4 (perpendicular), 5 (ângulo), 8/9 (follow/draw
  na tabela), 10 (english alongando/encurtando), 11 (perto das
  caçapas — mandíbula), 3/12 (quebra e sequências sem explosão).

### Fase 4 — Caçapas por geometria/velocidade (sem sucção)

- Remover a sucção de 520 un/s²; boca/mandíbulas com geometria
  declarada (largura de boca em múltiplos de R, ângulo de mandíbula),
  captura quando o centro cruza a linha da boca dentro da abertura
  efetiva, abertura efetiva encolhendo com a velocidade de entrada e
  com o ângulo (bola rápida mal centrada bate na mandíbula e sai —
  via resolvedor da Fase 3). Manter generosidade casual calibrável
  num parâmetro só (`pocketForgiveness`), para o Daniel ajustar sem
  mexer em geometria.
- `aimRay` acompanha: captura prevista = mesma abertura efetiva à
  velocidade prevista (guia instantâneo usa a velocidade do power
  atual — hoje o guia nem recebe power; passar a receber).
- Arquivos: `sinuca.js` (substep caçapas, aimRay/aimGuide),
  `main.js` (passar power ao guia).
- Riscos: jogo fica mais difícil de repente (hoje cai com 2R de
  desvio); calibrar para "raspão honesto cai, bola torta rápida não".
- Validação: cenário 11 (perto das caçapas: centro/borda ×
  fraca/forte × ângulo), 1/2 (encaçapada reta e cortada), mira
  prevendo queda = queda real.

### Fase 5 — Squirt + mira coerente + determinismo de sessão

- `strikeCue`: squirt por endmass ψ(a) (TP A-31; razão de endmass
  como constante de calibração, começar ~1,5–2° no english máximo —
  perceptível sem punir). Direção inicial = ângulo − ψ·sign(a)
  (desvia para o lado oposto do efeito). `predictShot` herda de graça
  (mesmo strikeCue); `aimGuide` passa a mirar no ângulo efetivo e,
  idealmente, desenhar a seta do alvo já com throw estimado da Fase 2
  (correção analítica barata: girar targetDir pelo throw previsto à
  velocidade de impacto estimada).
- Determinismo: registrar na sessão {versão da física, ângulo, power,
  spin, posições iniciais} (replay local e depuração); se um dia a
  sinuca for online, **servidor simula** com o mesmo `sinuca.js` em
  Node e devolve eventos/estado final — cliente anima; nada de confiar
  em re-simulação cruzada bit-exata em JS. Bot passa a considerar
  squirt/throw ao mirar (compensação simples) e pode ganhar spin em
  nível alto de skill.
- Arquivos: `sinuca.js` (strikeCue, aimGuide, botAim, createShot),
  `main.js` (guia com power/spin), `world.js` só se o desenho da mira
  mudar (seta com throw).
- Riscos: jogador sente "a mira mentiu" se guia e previsão divergirem
  — por isso squirt entra nos dois no mesmo commit; dificuldade sobe
  com english (é o ponto, mas dosar).
- Validação: cenários 2, 10 (english desvia a branca e a mira mostra),
  1 (sem english, nada muda), mira×real < 1,5 un. mantido.

### Fase 6 (opcional, decisão do Daniel) — Massé grounded + elevação

- Entrada de elevação do taco (UI: controle de inclinação, ex. 0–60°)
  gerando ω inclinado no regime Coriolis simplificado: branca curva
  no feltro (swerve/massé sem sair da mesa), tanto mais quanto maior
  elevação+english+força. Sem z/vz: **sem jump shot** (isso seria
  outra etapa com estado 3D, render em altura e regras próprias).
- Mira: guia instantâneo vira curva aproximada (integrar só a branca
  em passos grossos) ou some o guia reto e fica só a previsão pelo
  stepper — decidir pelo custo no A55.
- Arquivos: `sinuca.js` (strikeCue com elevation), `main.js` (UI),
  `world.js` (taco inclinado, mira curva).
- Riscos: controle novo no celular (espaço de tela), bot não usa,
  equilíbrio (massé resolve bola escondida — falta de "não acertou"
  muda de valor). Viabilidade técnica: alta (ver §3.3 item 5);
  viabilidade de produto: é feature nova, não correção.
- Validação: cenário 10 estendido (curva ∝ elevação/english, reta com
  elevação 0), 11 (contornar bola perto da caçapa), custo da mira.

### Custo Android (transversal)

- Orçamento: subpasso ≤ ~40 µs em mesa cheia e previsão ≤ 25 ms no
  A55 (medir no aparelho, não nesta VM — hoje 31,5 µs e 47,8 ms aqui,
  com a previsão já acima do orçamento do teste). Alavancas se
  apertar: CCD permitindo 240 Hz (metade dos subpassos), previsão só
  até 1,25 s pós-contato (já é), amostragem de caminho mais grossa,
  previsão em Web Worker (o arquivo único pode embutir worker via
  Blob — testar no A55; o OpenBilliards moveu a mira para worker e
  zerou frames >33 ms), guia analítico cobrindo o arrasto (já cobre).
- Cada fase roda o teste de custo e registra o número; fase que
  estourar o orçamento não fecha sem otimização ou corte de escopo.

### Matriz de validação — os 12 cenários

| # | Cenário | O que medir | Fases |
|---|---|---|---|
| 1 | Branca em bola parada (frontal) | transferência ~total, branca para/segue/puxa conforme spin; throw ≈ 0 sem english | 2, 5 |
| 2 | Colisão em ângulo (cortes 15/30/45/60°) | throw × velocidade monótono, pico 4–6° lento; regra dos 90° (stun) e ~30° (rolando) | 2, 5 |
| 3 | Várias bolas (quebra, cluster) | sem ganho de energia, sem tunneling, rack estável, encaçapa às vezes | 1–3 |
| 4 | Tabela perpendicular | v_out/v_in por velocidade (rolando/deslizando/follow/draw) | 1, 3 |
| 5 | Tabela em ângulo | ângulo de saída × incidência × spin; dispersão rolando-vs-deslizando ~14° | 3 |
| 6 | Tacada fraca | toque suave anda pouco, para em tempo finito, safety previsível | 1, 4 |
| 7 | Tacada forte | sem tunneling/artefato, throw pequeno, tabela não devolve energia demais | 2, 3 |
| 8 | Topspin (follow) | avança após frontal, curva no corte, comportamento na tabela | 1, 3 |
| 9 | Backspin (draw) | volta após frontal, arco no corte, morre na tabela | 1, 3 |
| 10 | Sidespin (english) | squirt na saída, throw do alvo ≤ ~2°, gearing cancela, kick na tabela, decaimento linear | 1, 2, 3, 5, (6) |
| 11 | Bolas perto das caçapas | centro/borda × velocidade × ângulo; mandíbula rejeita torta rápida; mira prevê igual | 3, 4 |
| 12 | Sequências de colisões | momento/energia sem ganho em cadeia, determinismo repetido, custo da previsão | 2, 3, 5 |

Além dos 12: suíte existente inteira verde (física, mira, fase1,
online, simulações), capturas antes/depois da mira no tamanho do
celular, e playtest do Daniel no A55 por fase que muda sensação
(1, 3, 4, 5) antes de publicar.

---

## 5. Conclusão

- **Licença**: MIT (Meta) no geral + Apache 2.0 (pooltool/Evan Kiefl)
  nos resolvedores derivados — **pode adaptar código comercialmente
  com os avisos** (copyright+texto MIT; licença Apache + NOTICE +
  marcação de modificação + sem marcas). Não é caso de "só literatura".
- **Estado atual**: modelo clássico correto e mira honesta (mesmo
  stepper), com quatro desvios mensuráveis do real: rolamento 5–7×
  forte demais com termo viscoso, throw sem μ(v) (english frontal
  desvia o alvo 6,8°; sinal troca em alta velocidade por penetração),
  tabela sem contato acima do centro (follow/draw não afetam rebote),
  caçapa com sucção (cai com 2R de desvio) e sem squirt.
- **Caminho**: Fases 0–5 reimplementam os resolvedores da literatura
  (via OpenBilliards/pooltool, com atribuição) dentro da arquitetura
  atual — sem WASM, sem kernel de eventos, sem estado 3D. Massé
  grounded é viável como Fase 6 opcional; jump/massé aéreo e
  determinismo bit-exato multiplataforma não são, neste formato —
  para online futuro, servidor simulando com o mesmo `sinuca.js`
  resolve o determinismo sem WASM.
