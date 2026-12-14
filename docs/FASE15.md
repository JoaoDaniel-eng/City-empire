# City Empire — Fase 15: civilizações autônomas e IA avançada (1.10.0-beta)

> **Regras da fase.** Primeira do pacote 15–19 sequencial: só a Fase 15.
> Modular/progressivo/compatível sobre as Fases 0–14; as 6 civilizações
> simuladas existentes são **evoluídas, não duplicadas** (mesmos
> ids/nomes/capitais); IA 100% determinística por regras, sem API externa;
> simulação agregada por ciclos/prioridade (decisão semanal escalonada,
> diplomacia/governança mensais), nunca indivíduo a indivíduo; saves
> preservados (campo aditivo `state.civilizations` no save v3, migração
> testada); offline dentro do teto de 8h; sem destruição de progresso;
> conflitos abstratos; custo R$ 0 (Render free + Neon free). ~Zero
> jogadores reais: civilizações simuladas rotuladas, nunca fingir
> comunidade. Sem Java/Android SDK neste ambiente = **sem APK/AAB**
> (PWA + Capacitor prontos, nada fingido).

---

## 1. Auditoria técnica (antes de implementar)

| Sistema existente | Onde | Reuso na Fase 15 / o que falta |
|---|---|---|
| Mundo vivo autoritativo: 6 civilizações NPC (índices 0–100, foco/objetivo simples), 18 cidades vivas, mercados, relações com tratados, ambiente, projetos, histórico persistente, tick diário determinístico preguiçoso | `server/world.mjs` (Fase 10) | A Fase 15 **evolui o mesmo estado** (`world_state`): campos aditivos por civ (personalidade, bandeira, tesouro/estoques/dívida, sociedade, lideranças, objetivo, colônias, série) migrados em `ensureCivilizationState` na leitura; o tick do mundo chama o motor novo. Faltava: identidade visual, economia real com limites, sociedade, diplomacia por interesses, lideranças, objetivos adaptáveis. |
| Civilizações NPC offline + diplomacia do jogador (embaixadas/tratados/aliança/sanções), relações entre civs, história local | `src/core/world.js` (Fase 9) | Espelho offline evolui as mesmas 6 civs em `state.civilizations`; tratados aceitos sincronizam com `world.diplomacy` existente (sem sistema paralelo de relação). |
| Sociedade/geopolítica/espaço/cosmos multiplayer: padrão mutex + idempotência com fingerprint + escrow debitando a cidade sincronizada validada + prestígio não comprável + admin auditado + `cleanupUser` devolvendo escrow | `server/society.mjs`, `geopolitics.mjs`, `space.mjs`, `cosmos.mjs` (Fases 11–14) | Interação do jogador segue o padrão: módulo novo `server/civilizations.mjs`, migração **v11 apenas aditiva** (`civ_*`), backup inclui as tabelas. Diferença declarada: sem transação externa ao redor de `world.mutate` (aninhar transações quebraria SQLite/Postgres); mutex do serviço serializa e cada passo tem compensação explícita. |
| Save v3 aditivo (`state.world/intel/space/cosmos`), renormalização anti-adulteração, build single-file por concatenação | `src/core/sim.js`, `tools/build.mjs` | `state.civilizations` aditivo (sem bump); helpers do módulo novo com sufixo `V` p/ não colidir na concatenação (bug real encontrado nas capturas: `clamp` duplicado). |
| UI: Painel Global com abas + painel Online com abas | `src/ui/app.js`, `src/ui/online-ui.js` | Nova aba 🏳️ Civilizações autônomas no Painel Global (offline: lista com bandeiras, detalhe, gráficos de série, propostas, projeto conjunto, cronologia com filtros) + aba 🏳️ Civilizações no Online (servidor autoritativo, erro honesto). |

**Parciais/lacunas reais de partida:** civilizações eram índices que
revertiam a um perfil, sem tesouro/estoques próprios, sem personalidade
que mudasse decisão, sem lideranças nomeadas, objetivo = menor índice,
diplomacia NPC só por score, nenhuma interação direta do jogador com uma
civ além de tratados locais da Fase 9.

**Capacidade/limitações Android:** cliente JS+Canvas 2D sem dependências,
single-file ~1.048 KB; simulação agregada diária com tetos (série ≤36
pontos/civ, decisões ≤12, colônias ≤4/civ, cidades ≤6/civ) — medido:
10 anos offline em ~113 ms, painel ~1 ms. Servidor free dorme ocioso;
instância única (mutex em processo).

## 2. Arquitetura e plano de módulos

- **`server/civilizations.mjs`** (novo): catálogos (9 personalidades,
  identidade das 6 civs, regras-base iguais `CIV_BASE_RULES`, objetivos,
  propostas, projetos conjuntos), `ensureCivilizationState` (migração
  aditiva do `world_state`), `tickCivilizations` (economia/sociedade
  diárias agregadas; decisão semanal escalonada por prioridade
  crise > dívida > escassez > personalidade/objetivo; diplomacia e
  governança mensais), `evaluateProposal` (reputação/relação/interesses/
  personalidade), `civilizationView` e o serviço de interação do jogador
  (propostas, projetos conjuntos com escrow dos dois lados, ranking
  opt-in, admin, `cleanupUser`).
- **`server/world.mjs`** (integração mínima): importa o motor, migra na
  criação/leitura, chama `tickCivilizations` no fim do tick diário,
  valida os campos novos, expõe a visão completa em `/api/world`,
  categorias de cronologia novas (`fundacao/lideranca/objetivo/
  colonizacao`).
- **`src/core/civilizations.js`** (novo, espelho offline puro/
  determinístico): mesmas 6 civs/personalidades, bandeira SVG gerada por
  código, economia/sociedade/diplomacia/lideranças/objetivos agregados
  por dia simulado (24h de jogo = 1 dia), propostas e projetos conjuntos
  locais com escrow, cronologia com filtros, painel com séries p/
  gráficos, métricas de conquistas.
- **Integrações mínimas:** `sim.js` chama tick/offline e expõe métricas
  `civ15*`; 4 conquistas novas traduzidas EN/ES; build inclui o módulo;
  schema **v11 aditivo** (7 tabelas `civ_*` + backup); feature flag
  `autonomousCivilizations`.
- **Economia/conservação:** construir cidade/colônia, investir, importar
  e ajudar debitam tesouro/estoques reais; ajuda e contratos **transferem**
  entre tesouros/estoques (conservação); dívida tem juros e teto; reserva
  de 18% do tesouro é intocável p/ investimento; sem tesouro, nenhuma
  ação é fingida (testado).

## 3. Entrega (1.10.0-beta, 14/12/2026)

### Implementado e testado
1. **6 civilizações evoluídas sem duplicar**: identidade visual com
   bandeira/símbolo gerados por código (cores/padrão/símbolo nos dados,
   SVG na UI), história, cultura (traços/idioma/moeda), governo,
   população, cidades (fundam novas com custo real, teto 6), territórios
   (km² que cresce ao fundar), colônias planetárias (teto 4, custo de
   tesouro + recursos estratégicos, manutenção), economia, infraestrutura,
   recursos/estoques, tecnologias, relações diplomáticas e objetivos
   estratégicos — evolução independente no servidor (mundo vivo) e
   espelho/visão offline no cliente.
2. **9 personalidades** (comercial, industrial, científica,
   expansionista, diplomática, ambientalista, tecnológica, isolacionista,
   equilibrada) influenciando decisões mensuráveis: pesos de investimento,
   imposto, abertura diplomática e avaliação de propostas (testado:
   científica > isolacionista em tecnologia; comercial imposto menor;
   diplomática aceita aliança que isolacionista recusa).
3. **Inteligência econômica com limites**: construir cidades, indústria,
   impostos ajustáveis, estoques com produção/consumo/perda, contratos de
   importação com transferência real, investimentos guiados por
   personalidade/objetivo limitados pelo excedente, reação a crises,
   dívida com juros/teto/amortização e comércio — mesmas regras-base p/
   todas (`CIV_BASE_RULES`), sem recursos ilimitados nem vantagem injusta
   (testado com tesouro zerado).
4. **Sociedade autônoma agregada**: população, migração entre civs com
   pool conservado, emprego/desemprego, educação, saúde, desigualdade,
   satisfação, cultura, qualidade de vida e desenvolvimento social;
   cidades expõem necessidades (empregos/saúde/educação/infraestrutura/
   alimentos) e reagem a crises.
5. **Diplomacia inteligente** por reputação/interesses/histórico:
   alianças, tratados comerciais/científicos/ambientais, organização
   internacional, ajuda em crise com transferência real, rompimento de
   tratados — entre civilizações (mensal) e com o jogador (propostas
   avaliadas por regras com motivo explícito).
6. **Governos/lideranças**: 7 papéis nomeados por civ (líder, ministros
   de economia/ciência, diplomata-chefe, administrador, representante
   empresarial e regional), mandatos, reformas administrativas/fiscais e
   mudanças de liderança registradas na cronologia.
7. **Objetivos estratégicos próprios e adaptáveis** (liderança econômica,
   setor tecnológico, colonizar, megaprojeto, influência diplomática,
   qualidade de vida) com progresso visível calculado de métricas reais,
   conclusão registrada e adaptação a crise grave/dívida (recuperação).
8. **História dinâmica**: cronologia persistente do universo
   (`world_history` no servidor; cronologia local offline) só de eventos
   reais da simulação — fundação, descobertas/eras, crises, tratados e
   rompimentos, reformas/lideranças, expansões, megaprojetos, objetivos,
   colonização — consultável com filtros por categoria e civilização.
9. **Interação do jogador**: consultar cada civilização em detalhe
   (bandeira, lideranças, tesouro/estoques, sociedade, objetivo, decisões,
   relações, gráficos de série), enviar propostas (aliança/tratados/
   cooperação/ajuda/organização/rompimento), negociar por regras,
   projetos conjuntos com escrow dos dois lados e prestígio diplomático,
   acompanhar desenvolvimento — offline e no servidor autoritativo.
10. **Equilíbrio/desempenho**: decisões agregadas por ciclos com
    prioridade e escalonamento, determinismo por seed (testado),
    limites de processamento e desempenho medido (abaixo), painel com
    indicadores e gráficos simples.

### Parcial (declarado)
- O espelho offline e o mundo vivo do servidor são simulações
  independentes das mesmas 6 civs (como já era Fase 9 × Fase 10); com
  servidor, a versão autoritativa é a do mundo vivo e a UI diz isso.
- Migração é agregada entre civilizações (pool conservado), sem fluxo
  individual; colônias planetárias das civs são agregadas (população/
  desenvolvimento/manutenção), sem mapa jogável próprio.
- Textos novos do painel em PT-BR (conquistas traduzidas EN/ES);
  tradução completa segue pendente, como nas fases anteriores.
- ~Zero jogadores reais: ranking diplomático começa vazio e a interface
  diz que as civilizações são simuladas.

### Pendente (honesto)
- Playtest humano e balanceamento (ritmo de tesouro/objetivos/colônias)
  com jogadores reais; teste em aparelho Android real; APK/AAB (sem SDK
  neste ambiente); push/Google login/SMTP; servidor free dorme.
- Nada de monetização real, Billing ou anúncios foi simulado como pronto.

### Evidências
- **292/292 testes** (`npm test`), incluindo 18 novos da Fase 15:
  identidade/bandeira/lideranças, personalidade afetando decisão,
  economia com limites/sem vantagem, sociedade, diplomacia
  proposta/aceite/rompimento, liderança/reforma, objetivo adaptável,
  história só de eventos reais + determinismo, simulação longa de
  30 anos sem NaN/estoque negativo, desempenho 6 × 30 civs, migração do
  estado antigo, painel/bandeira/gráficos, proposta/ajuda/rompimento
  offline, projeto conjunto com escrow/cancelamento, save/migração/
  offline no teto, servidor (versão/schema/endpoints, proposta/
  idempotência, projeto conjunto, admin/backup v11/exclusão).
- Desempenho medido localmente: tick do mundo **365 dias em ~100 ms
  (6 civs)** e **~446 ms (30 civs)**; 30 anos (6 civs) ~1,4 s; cliente
  offline 10 anos ~113 ms, painel ~1 ms.
- Build single-file **1.047,6 KB**; capturas mobile 390×844 sem erros de
  console: `screenshots/fase15-civilizacoes-mobile.png`,
  `fase15-detalhe-mobile.png`, `fase15-cronologia-mobile.png`,
  `fase15-online-mobile.png` (PNGs não sobem pelo snapshot-push).
- Schema do servidor **v11 aditivo** (7 tabelas `civ_*` + backup);
  save continua v3 com campo aditivo `state.civilizations` e
  renormalização anti-adulteração testada.
- **Produção verificada em 14/12/2026** (commits `b9e19f02` código/docs/
  testes + `fbc2339b`/`222fcb1e` build single-file — snapshot dividido em
  3 pushes porque o conjunto estourou o limite de payload do conector,
  HTTP 413, sem perda): `/health` 1.10.0-beta + Postgres + schema v11,
  jogo e `/sobre` 200, `/api/world` 200 com civilizações autônomas,
  `/api/civilizations`, `/api/civilizations/porto_claro` e
  `/api/civilizations/history` 200; fluxo com conta descartável
  (cadastro → sync → overview → proposta comercial aceita → projeto
  conjunto criado com escrow da civ e concluído → conta excluída,
  overview 401 depois). Resíduo declarado: o projeto concluído
  "Check Fase 15" e o registro da proposta permanecem no histórico
  agregado (a conta foi excluída); nenhum dado foi reescrito para
  escondê-los.

### Problemas encontrados e corrigidos nesta fase
- Tesouro saturava no teto / depois drenava: imposto×serviços
  recalibrados e orçamento semanal limitado pelo excedente real.
- Objetivo de recuperação inalcançável e adaptação por qualquer crise:
  fórmula de progresso corrigida; adaptação só em crise grave/dívida alta.
- Estoque de alimentos sempre em escassez (consumo > produção):
  consumo/produção rebalanceados com perda por deterioração.
- Rota `/api/civilizations/overview` capturada pelo detalhe `/:id`:
  ordem/reserva de rotas corrigida.
- Colisão de nomes na concatenação single-file (`clamp` duplicado quebrava
  o jogo no navegador): helpers do módulo novo renomeados com sufixo `V`;
  capturas refeitas sem erros de console.
- Chamada duplicada de `cosmosOffline` no offline (pré-existente)
  removida ao integrar o offline da Fase 15.

### Android
PWA instalável + Capacitor prontos; simulação agregada com tetos e
desempenho medido em Chromium mobile emulado (390×844). Sem aparelho
real e sem APK/AAB neste ambiente — nada fingido.

### GDD
Nenhuma decisão do GDD foi alterada silenciosamente; a fase está
registrada em `docs/GDD.md` (REGISTRO DE FASE — Fase 15).
