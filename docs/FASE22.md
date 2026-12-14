# Fase 22 — Megaconstruções cósmicas e escala astronômica (1.17.0-beta, 14/12/2026)

## Resumo

Camada de megaconstruções de escala astronômica construída sobre as
megaconstruções/energia/recursos/classificação (Fase 14),
colônias/habitats/cidades orbitais (Fases 13/14), hubs/rotas
(Fase 20) e estágios/sociedade distribuída (Fase 21) **sem duplicar
sistemas**: 8 estruturas fictícias como projetos
econômicos/tecnológicos reais em etapas (planejamento, orçamento,
materiais cósmicos, mão de obra agregada/automação, tecnologia,
tempo, capacidade, manutenção, energia, benefícios e riscos
administrativos limitados), construção colaborativa
cidades/colônias/civilizações simuladas offline e jogadores reais no
servidor autoritativo (escrow/idempotência/mutex, benefícios
proporcionais), engenharia estelar fictícia integrada à rede
energética existente (eficiência/perdas/distribuição, sem energia
infinita nem colapso punitivo), habitats gigantescos administráveis
com população própria sem duplicar colônias/habitats anteriores,
redes cósmicas com distância/capacidade/gargalo/custo, economia por
estrutura com conservação e rentabilidade, legado/monumentos com
financiadores/construtores/administradores e prestígio não
comprável, e civilizações simuladas rotuladas no mesmo
catálogo/tetos/gating. Cliente offline determinístico + servidor
onde cooperação/ranking/opt-in exigem validação. Schema v18 aditivo,
saves preservados, custo R$ 0 (Render free + Neon free), ~zero
jogadores reais declarado em toda a UI.

## Implementado

### Cliente offline (`src/core/megastructures.js`, estado `state.megastructures22`)

- **Catálogo de escala astronômica** (fictício e rotulado): enxame de
  coletores solares, rede de estações cósmicas, plataforma de
  pesquisa cósmica, complexo industrial orbital gigante, habitat
  gigantesco, anel habitacional interestelar, centro energético
  estelar e esfera de coleta energética. Cada estrutura tem
  **gating real** (estágio pós-planetário da Fase 21, classificação
  da Fase 14, projetos de ciência, produção energética da rede
  cósmica), **teto rígido** por estrutura (1–3), orçamento
  (🪙 8–80 milhões), materiais cósmicos reais, etapas com dias por
  etapa, mão de obra agregada + automação, capacidade, manutenção,
  energia produzida/consumida, benefícios, risco administrativo e
  prestígio — tudo exibido antes de planejar.
- **Projetos em etapas**: planejar (sem custo, com orçamento/
  cronograma/participantes e regra de cancelamento exibida),
  contribuir escrow, financiar etapa (moedas + materiais; sem
  materiais não cobra moedas), progresso diário por mão de obra/
  automação/energia, etapa concluída aguardando financiamento,
  conclusão com legado. **Suspender** preserva progresso e cobra
  10% da manutenção; **retomar** é grátis; **cancelar** devolve 90%
  do escrow não gasto (10% administrativo declarado) e os materiais
  da etapa na fração não construída — regra exibida antes, no painel
  e no planejamento. Risco administrativo limitado: atraso e custo
  extra de no máximo 1% da etapa, determinístico, registrado; nada
  é destruído.
- **Mão de obra agregada/automação**: pool = 2.000 + 8% da população
  (origem/colônias/habitats gigantescos), automação cósmica ×1,35;
  cada projeto usa `labor × (1 − automação)`; falta de mão de obra
  reduz o ritmo (piso 25%), sem punição destrutiva.
- **Construção colaborativa offline**: participantes são origem,
  cidades do império, colônias (planetárias/distantes) e
  civilizações simuladas rotuladas. Parceiros cofinanciam até 40%
  de cada etapa (contribuição real registrada); benefícios diários
  são distribuídos **na proporção das contribuições** (shares
  transparentes no painel), com a fatia de civilizações simuladas
  paga como saída real e a de cidades/colônias próprias ficando no
  tesouro. Histórico completo de contribuições/etapas/conclusão.
- **Engenharia estelar fictícia**: enxames/centros/esfera produzem
  energia que entra no balanço cósmico da Fase 14
  (`energyBalance`) com eficiência por manutenção/gargalo, perdas
  de distribuição (4–16%), consumo das próprias estruturas e
  **venda do excedente com teto diário** (1.200/dia a 🪙 25) — sem
  energia infinita; falta de energia reduz operações
  proporcionalmente, sem colapso punitivo. Relatório estelar com
  produção bruta/entregue/perdas/excedente/venda e rede total.
- **Habitats gigantescos administráveis** (habitat 120 mil, anel
  300 mil): população **própria** (não duplica cidade, colônias nem
  habitats das Fases 13/14/21), cresce rumo à capacidade conforme
  serviços/satisfação, consome biológicos reais, indicadores de
  moradia/alimentos/energia/água/saúde/educação/lazer/administração,
  nível de serviços (essencial/completo/excelência) e manutenção
  ajustáveis pelo jogador, economia própria (impostos/serviços
  proporcionais à população e satisfação).
- **Redes cósmicas**: 6 tipos (energia, logística, comunicação,
  transporte, abastecimento, manutenção) ligando estruturas
  concluídas à origem/nós da sociedade distribuída, com distância,
  capacidade, custo e manutenção crescendo com distância×capacidade;
  demanda por estrutura e **gargalo** (capacidade < demanda reduz
  eficiência/receita, piso 50%) exibidos e resolvidos criando/
  ampliando redes.
- **Economia das megaconstruções**: receita (serviços/logística,
  venda de energia com teto, habitat, indústria), ciência diária,
  recursos com **conservação** (complexo consome minerais raros e
  produz materiais avançados de menor valor; sem insumos a produção
  cai), manutenção/serviços/redes, pagamentos a parceiros,
  **rentabilidade por estrutura** (investido, receita/custos
  acumulados, líquido, payback %) e relatório financeiro da camada
  sem dupla contagem das receitas base das Fases 13/14/20/21.
- **Legado/monumentos**: cada conclusão registra fundadores,
  financiadores com contribuições, administrador, dia e prestígio
  (não comprável); conquistas novas (5, traduzidas EN/ES) e métricas
  `mega22*`.
- **Civilizações simuladas rotuladas** (as 6 existentes) progridem
  no mesmo catálogo, mesmos tetos e gating por
  tecnologia/recursos, sem vantagem; consultáveis no painel.
- **Integração**: tick diário agregado no `accrue`, offline no teto
  de 8h (≤ 1 dia da camada por janela), save aditivo (`_v22`,
  migração renormaliza), série mensal, histórico e relatório.
  Caminho rápido ocioso sem projetos/estruturas/redes.
- **UI vertical**: aba **🏗️ Megaconstruções** no Painel Global com
  mapa SVG de escala astronômica, honestidade e regra de
  cancelamento, relatório/economia, engenharia estelar, mão de
  obra, catálogo com gating/orçamento e planejar (solo/colaborativo),
  projetos com progresso/cronograma/participantes/shares e ações
  (financiar/contribuir/suspender/retomar/cancelar), estruturas com
  administração (serviços/manutenção) e criação de redes, redes/
  gargalos, legado/monumentos, civilizações simuladas, série e
  histórico. Corpo do painel em PT-BR (pendência adiada).

### Servidor autoritativo (`server/megastructures.mjs`, schema v18)

- Mundo vivo: `state.megastructures22` no `world_state` (migração
  aditiva na leitura); as 6 civilizações simuladas progridem no
  mesmo catálogo/tetos/gating a partir de tecnologia/recursos reais
  do mundo, sempre rotuladas, sem tocar progresso de jogadores.
  `/api/world` expõe `megastructures`.
- Tabelas aditivas v18: `mega22_settings`, `mega22_profiles`,
  `mega22_projects`, `mega22_contributions`, `mega22_history`
  (backup/restore incluídos, pais antes dos filhos).
- Endpoints: públicos `GET /api/megastructures`,
  `GET /api/megastructures/report`,
  `GET /api/megastructures/civilizations/:id`; autenticados
  `GET /api/megastructures/overview`,
  `POST /api/megastructures/privacy`,
  `POST /api/megastructures/projects`,
  `POST /api/megastructures/projects/:id/contribute|suspend|resume|cancel`;
  admin `GET /api/admin/megastructures/summary`. Feature
  `cosmicMegastructures` em `/api/version`.
- **Construção colaborativa** nas 8 estruturas com meta coletiva
  (orçamento da estrutura por padrão), contribuições individuais em
  escrow da cidade sincronizada, idempotência com fingerprint e
  mutex (contribuições simultâneas somam sem perder), shares
  transparentes com nomes, **benefícios proporcionais** (prestígio
  não comprável proporcional à contribuição + devolução do
  excedente acima da meta), participação administrativa do dono
  (suspender pausa prazo/contribuições, retomar grátis, cancelar
  devolve 90%), expiração em 30 dias com reembolso de 90% e
  histórico/legado com financiadores.
- **Privacidade/opt-in**: ranking só com opt-in (padrão desligado);
  estágio/estruturas declarados são lidos do save sincronizado,
  nunca de alegação do cliente. Exclusão de conta liquida projetos
  próprios, devolve 90% das contribuições em projetos alheios
  (retirando-as do escrow) e apaga o perfil.
- **UI online**: aba **🏗️ Megaconstruções** com prestígio/estágio/
  estruturas do save, opt-in de ranking, civilizações simuladas,
  criação/contribuição/suspender/retomar/cancelar com regra
  declarada, shares, histórico e ranking opt-in; servidor
  antigo/indisponível é declarado, nunca fingido.

## Parcial / pendências honestas

- **~Zero jogadores reais**: construção colaborativa e ranking
  funcionam e foram testados com contas descartáveis, mas começam
  vazios; concorrentes visíveis são as civilizações simuladas
  rotuladas.
- **Escala agregada**: mão de obra, população de habitats e redes
  são agregados por estrutura/dia, como nas fases anteriores — não
  há simulação pessoa a pessoa nem física real (ficção rotulada).
- **Android**: sem SDK neste ambiente → **sem APK/AAB**; desempenho
  medido no Node/Chromium headless, não em aparelho real.
- **Pendências adiadas pelo Joao, não executadas nesta fase**:
  playtest e complexidade inicial (a camada é conteúdo de fim de
  jogo, gated por estágio); servidor gratuito dormindo; Android
  real/AAB; push/OAuth/SMTP; i18n do corpo dos painéis novos
  (conquistas EN/ES sim, painel PT-BR); sociedade vazia.
- Balanceamento por simulação automatizada, sem playtest humano;
  orçamentos/retornos podem precisar de ajuste com jogadores reais.

## Técnica

- Cliente: `src/core/megastructures.js` no build concatenado;
  `index.html`/`city-empire.html` ~1.680 KB; PWA cache
  `city-empire-shell-1.17.0-beta`. Zero dependências de runtime.
- Servidor: `server/megastructures.mjs` no padrão das fases
  anteriores (mutex, escrow, idempotência `mega22:`, filtro de
  texto, liquidação preguiçosa na expiração, cleanup de conta).
  Energia da Fase 22 entra em `energyBalance` (Fase 14) lendo o
  estado aditivo, sem import circular novo.
- Determinismo: hash por projeto/dia para risco administrativo e
  progresso simulado; mesma sequência de ações → mesmo estado
  (testado). Agregados por dia/mês simulado.

## Testes

- Novos: `tests/phase22.test.mjs` — **18/18** (catálogo/honestidade/
  regra, gating/teto, etapas/materiais/mão de obra, colaborativo
  offline shares/escrow/reembolso, suspender/retomar, engenharia
  estelar eficiência/perdas/teto, habitat população/serviços sem
  duplicar, redes gargalo, economia conservação/rentabilidade/
  legado, NPCs cliente+servidor sem vantagem, determinismo,
  migração/save, offline 8h, conquistas/métricas, versão/schema/
  endpoints, colaborativo servidor escrow/idempotência/
  simultaneidade/benefícios proporcionais/opt-in,
  suspender/retomar/cancelar 90%, cleanup próprio+alheio, backup
  v18 com tabelas `mega22_*`, simulação longa sem NaN/negativo e
  desempenho).
- Suíte completa: **435 testes, 430 aprovados sob contenção de CPU**
  (arquivos em paralelo numa VM de 1,5 CPU); as 5 falhas foram
  limiares de desempenho pré-existentes (Fases 10/16/17) e um
  `ECONNRESET` transitório (Fase 10) — **todos aprovados isolados**.
  Mesmo padrão registrado nas Fases 17–21; nenhum teste foi
  enfraquecido. Asserções de versão/schema das fases anteriores
  atualizadas para 1.17.0-beta/v18, como nas fases anteriores.
- Screenshots mobile 390×844 sem erros de console:
  `screenshots/fase22-megaconstrucoes-mobile.png` (mapa/relatório),
  `fase22-catalogo-mobile.png`, `fase22-legado-mobile.png`,
  `fase22-online-mobile.png` (aba online). Nota: o Chromium sandbox
  deste ambiente não tem rede (nem localhost); a ferramenta
  `tools/screenshot-phase22.mjs` abre o build via `file://` dentro
  do perfil do Chromium (CDP por pipe) e injeta na aba Online o
  payload **real** de `/api/megastructures/overview` obtido do
  servidor local semeado — captura da UI real, sem fingir rede.

## Problemas encontrados e correções

- Energia estelar precisava entrar no balanço da Fase 14 sem import
  circular: `energyBalance` lê `state.megastructures22.built`
  diretamente (produção × eficiência, consumo, projetos/redes),
  como já fazia com hubs/rotas da Fase 20.
- Cleanup de conta das fases anteriores só liquidava projetos
  próprios; na Fase 22 contribuições em projetos alheios também são
  devolvidas (90%) e retiradas do escrow, sem prender recursos.

## Produção (verificada em 14/12/2026)

- Commits `f57db9a466535d459b517facd7b358326875899e` (37 arquivos
  de código/docs/testes via snapshot-push) e
  `b298926cfa0f243399f2d21b830cbdb436e5de41` (build
  `index.html`/`city-empire.html`/`sw.js`/`manifest.webmanifest`);
  snapshot dividido em dois, como nas fases anteriores (corpo
  grande). Screenshots PNG ficam só no workspace (snapshot do
  conector é UTF-8).
- Deploy Render acompanhado: `/health` passou para **1.17.0-beta,
  schema v18, Postgres**.
- Jogo em `/` HTTP 200 (1.720.859 bytes, build 1.17.0-beta com a
  camada de megaconstruções), `/sobre` HTTP 200, `/api/version` com
  `cosmicMegastructures: true`, `/api/world` com `megastructures` e
  `/api/megastructures/report` público com as 6 civilizações
  simuladas rotuladas.
- Conta descartável em produção: registro 201, sync 200, overview
  200 (prestígio 0, estágio 3 e 1 estrutura lidos do save
  sincronizado, ranking opt-in desligado por padrão), projeto
  colaborativo criado 201 (escrow 500.000), contribuição 200
  (escrow 750.000, share 100%), suspender 200, retomar 200,
  cancelamento 200 com reembolso de 90% conferido no saldo
  (+675.000), privacidade/ranking opt-in ligado, prestígio final 0
  e **conta excluída** (200, `deleted: true`).
- Resíduos declarados: o projeto cancelado (#1) e suas
  contribuições/histórico permanecem como registro histórico no
  banco; o perfil de megaconstruções da conta de teste foi apagado
  pelo cleanup; nenhuma ação fora da conta descartável.

## Relação com o GDD

Realiza as megaconstruções de escala astronômica previstas para o
fim de jogo sem alterar decisões anteriores: ficção rotulada,
conflito apenas abstrato, sem destruição/roubo de progresso,
jogador no controle, offline essencial no teto de 8h, saves
preservados e honestidade sobre ~zero jogadores reais. Registro
adicionado ao final de `docs/GDD.md`.
