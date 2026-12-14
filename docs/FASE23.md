# Fase 23 — Fenômenos cósmicos e ciência avançada (1.18.0-beta)

Data: 14/12/2026 · Schema v19 aditivo · Save aditivo (`state.phenomena23`)

## Resumo

Camada de fenômenos cósmicos e ciência avançada sobre as Fases
14/20/21/22, sem duplicar sistemas: 10 fenômenos fictícios/inspirados
exploráveis (nebulosa, sistema binário, pulsar, remanescente de
supernova, estrela de nêutrons, fonte de ondas gravitacionais,
núcleo de alta energia, buraco negro, magnetar, quasar distante),
6 centros científicos especializados, pesquisa longa em 8 áreas
(16 projetos em etapas) no **mesmo pool de pontos de ciência
existente**, 8 descobertas raras não repetitivas, 5 materiais
fictícios de alta tecnologia com conservação, ciência colaborativa
offline (colônias/cidades/civilizações simuladas rotuladas) e no
servidor autoritativo (jogadores reais, escrow/idempotência/mutex,
divisão de custos/resultados/**propriedade intelectual fictícia**
proporcional), eventos científicos contextuais, centro de
conhecimento consultável com busca/filtros e aba online
🔭 Fenômenos. Hoje há **~zero jogadores reais**; fenômenos e
materiais são ficção rotulada (não são simulação física real);
riscos são abstratos e limitados — sem combate, sem destruição,
sem perda punitiva de progresso. Jogador no controle; offline no
teto de 8h; saves preservados.

## Cliente offline (`src/core/phenomena.js`, aba 🔭 Fenômenos & ciência)

- **Fenômenos**: características, distância, área científica,
  gating por estágio pós-planetário (F21), classificação (F14),
  ciência acumulada, energia da rede cósmica e **equipamento**
  (centro cobrindo a área); tetos de 2 missões simultâneas por
  fenômeno e 6 no total. Missões de observação/análise/coleta com
  custo em moedas e materiais cósmicos existentes, participantes
  opcionais (cidades/colônias/simuladas rotuladas cofinanciando até
  40%, shares transparentes, receita da parceira simulada paga),
  conhecimento 0–100 por fenômeno, pontos no pool de ciência
  existente, receita, prestígio e material novo na coleta. Reserva
  de extração finita com regeneração lenta (0,15/dia). Risco
  determinístico limitado: no máximo atraso de 15% e custo extra
  de 5% da missão, registrado. Suspender/retomar grátis; cancelar
  não devolve o já investido (regra exibida antes).
- **Centros científicos**: observatório avançado, laboratório de
  alta energia, centro de pesquisa cósmica, plataforma de análise
  orbital, instalação espacial científica e rede de pesquisa
  distribuída (todas as áreas a 70%). Especialização escolhível
  dentro das áreas do centro, níveis 1–3, capacidade (slots)
  limitando missões/pesquisas/projetos ativos, equipes agregadas
  limitadas por pool populacional derivado de origem/colônias/
  habitats gigantescos F22 (falta de pesquisadores reduz o ritmo
  com piso de 35%), custo/materiais/manutenção/energia (consumo
  entra na rede cósmica F14), ciência/dia no pool existente e
  receita de serviços aproximadamente cobrindo a manutenção.
  Localização em nó pós-planetário (F21).
- **Pesquisa longa**: astronomia, física fictícia, materiais,
  energia, computação, biologia, engenharia e estudos planetários;
  2 patamares por área, 3–4 etapas financiadas em moedas/materiais,
  pontos do pool existente ao iniciar. Benefícios concretos ligados
  às fórmulas: ciência de observação, redução de risco, rendimento
  de materiais, processamento, energia/manutenção/capacidade dos
  centros, velocidade de pesquisa, custo/prestígio de descobertas,
  coleta de energia/biológicos, custo/duração de missões e ganho
  de conhecimento. Suspender preserva; cancelar não devolve
  pontos/moedas (regra exibida).
- **Descobertas raras**: 8, não repetitivas, com condições reais
  verificadas (conhecimento do fenômeno, missões nele, pesquisa
  prévia, centro especializado, investimento e, em duas,
  cooperação científica), efeitos únicos limitados, registro com
  histórico/participantes e prestígio não comprável.
- **Materiais fictícios**: poeira nebular rara, plasma confinado
  fictício, cristal gravitacional, liga de nêutrons fictícia e
  matéria exótica estável — origem/raridade/aplicações/
  disponibilidade/extração declaradas. Venda com spread de 10% e
  teto de 10 unidades/dia por material; processamento consome o
  material novo + recurso cósmico existente e produz recurso
  cósmico existente (científicos/energéticos/construção espacial/
  componentes), ligando indústria e megaconstruções.
  **Conservação testada**: valor de referência da saída menor que
  o da entrada, mesmo com bônus de pesquisa.
- **Ciência colaborativa offline**: 4 projetos conjuntos (atlas de
  fenômenos, rede de pulsares, banco de materiais exóticos,
  interferômetro galáctico) exigindo parceiro; escrow,
  financiamento por etapa, cofinanciamento até 40%, shares e IP
  fictícia proporcionais, conclusão dividindo ciência/prestígio e
  licenciamento diário dividido (fatia simulada paga); cancelar
  devolve 90% do escrow não gasto.
- **Eventos científicos**: 6 contextuais (janela de supernova,
  anomalia de dados, convite internacional, crise de
  financiamento, descoberta preliminar, festival da ciência),
  espaçamento mínimo de 45 dias, determinísticos, escolhas com
  custos/ciência/prestígio declarados; expirar só perde a
  oportunidade.
- **Centro de conhecimento**: busca textual e filtro por categoria
  (fenômenos, instituições, pesquisadores agregados, tecnologias,
  materiais, descobertas, contribuições/IP, histórico).
- **NPCs**: as 6 civilizações simuladas progridem mensalmente em
  centros/pesquisas/fenômenos conhecidos/descobertas/prestígio sob
  os mesmos tetos e gating por tecnologia/recursos reais delas.
- **Integrações**: energia e classificação de ciência F14 somam
  centros/pesquisas/descobertas (teto geral 100); 5 conquistas;
  métricas `phen23*`; tick diário agregado com caminho rápido
  ocioso; offline avança no máximo 1 dia da camada por janela de
  8h; mapa SVG vertical de fenômenos; corpo do painel em PT-BR
  (tradução completa segue pendência adiada pelo Joao; conquistas
  traduzidas EN/ES).

## Servidor autoritativo (`server/phenomena.mjs`, schema v19)

- Tabelas aditivas `phen23_settings/profiles/projects/
  contributions/history`; estado compartilhado `world.phenomena23`
  com as 6 civilizações simuladas (centros/pesquisas/descobertas/
  fenômenos conhecidos/projeto conjunto simulado/prestígio)
  progredindo mensalmente sob os mesmos tetos/gating; tick no
  mundo após F22; validação de tetos/prestígio/histórico;
  `/api/world` expõe `phenomena`.
- Ciência colaborativa entre jogadores reais: 4 tipos iguais aos
  do cliente (metas 6–20 milhões), escrow da cidade sincronizada,
  mutex, idempotência com fingerprint (replay/conflicto 409),
  shares e `ipSharePct` transparentes, conclusão dividindo
  prestígio não comprável, **pontos de ciência proporcionais
  creditados no pool existente do save** (tetos 100 mil pontos/
  10 milhões acumulados) e excedente de escrow. Suspender/
  retomar/cancelar; cancelar/expirar devolve 90%. Cleanup de conta
  liquida projetos próprios, devolve 90% de contribuições em
  projetos alheios retirando-as do escrow e apaga o perfil.
  Ranking só com opt-in. Estágio/centros/descobertas/pesquisas/
  prestígio declarados lidos do save sincronizado.
- Endpoints: `GET /api/phenomena`, `/report`,
  `/civilizations/:id`, `/overview`; `POST /privacy`, `/projects`,
  `/projects/:id/contribute|suspend|resume|cancel`;
  `GET /api/admin/phenomena/summary`. Feature `cosmicPhenomena`
  em `/api/version`. Backup inclui as tabelas `phen23_*`.

## Parcial / pendências honestas

- ~Zero jogadores reais: projetos colaborativos começam vazios,
  ranking vazio, sociedade vazia (correção adiada, não executada).
- Correções adiadas pelo Joao **não** executadas: playtest/
  complexidade inicial, servidor gratuito dormindo, Android
  real/AAB, push/OAuth/SMTP, tradução completa do corpo dos
  painéis novos.
- Fenômenos/materiais são ficção rotulada; sem simulação física.
- Consumo energético dos centros entra na rede F14, mas o desconto
  de pesquisa/descoberta sobre energia aplica-se no núcleo/painel,
  não diretamente no `energyBalance` (evita import circular).
- Fase 24 não iniciada.

## Técnica

- Novo módulo `src/core/phenomena.js` no build antes de
  `online.js`/UI (concatenação sem colisão de nomes); estado
  aditivo com normalização defensiva (`_v23`), migração remove o
  marcador para renormalizar saves.
- Desempenho medido: 365 dias com centros/missão/pesquisa ~13 ms
  no smoke; painel ~1,6–2,1 ms/chamada; teste de simulação longa
  (3.650 dias) e painel <50 ms/chamada na suíte.

## Testes

- Novos: `tests/phase23.test.mjs` — **19 testes** (catálogos/
  honestidade, gating/tetos, centros especialização/capacidade/
  equipes/energia, missões oportunidades/risco/shares, pesquisa
  etapas/benefícios, descobertas condições/não repetição,
  materiais conservação/teto de venda, colaborativa offline
  divisão/IP/escrow/licenciamento/cancelamento 90%, eventos,
  centro de conhecimento, NPCs cliente+servidor sem vantagem,
  determinismo/migração/save/offline 8h, conquistas/métricas,
  simulação longa + desempenho, versão/schema/endpoints,
  colaborativa servidor escrow/idempotência/simultaneidade/
  divisão de ciência+prestígio/IP/opt-in, suspender/retomar/
  cancelar, cleanup próprio/alheio, backup v19 + restore).
- Suíte completa: **454 testes** (450 aprovados na execução
  completa sob contenção + 4 aprovados isolados: 3 limiares de
  desempenho pré-existentes das Fases 16/17 e 1 ECONNRESET
  transitório da Fase 10 — todos verdes isolados).

## Screenshots (mobile 390×844, sem erros de console)

- `screenshots/fase23-fenomenos-mobile.png`
- `screenshots/fase23-centros-pesquisa-mobile.png`
- `screenshots/fase23-conhecimento-mobile.png`
- `screenshots/fase23-online-mobile.png`

Ferramenta `tools/screenshot-phase23.mjs`: build via `file://`
(Chromium sandbox sem rede) com payload real de
`/api/phenomena/overview` do servidor local semeado injetado na aba
Online — captura da UI real, sem fingir rede. PNGs ficam no
workspace (snapshot do conector é UTF-8).

## Problemas/correções durante a fase

- Receita de serviços dos centros ajustada para aproximadamente
  cobrir a manutenção (não gerar lucro passivo descontrolado).
- Nós pós-planetários não são recalculados por centro/dia
  (desempenho do tick).
- Asserções antigas de versão/schema atualizadas em 17 arquivos de
  teste (1.17.0→1.18.0, schema 18→19 só em asserções de schema).

## Produção verificada

Snapshot-push em dois commits (código/docs/testes
`996161fd7754a0f414e66e49e7c2d344e9ccb6a5`, build
`260d6ab5dd943030c08508d13931584d5cb18eb3`) e deploy automático no
Render verificado em 14/12/2026:

- `/health`: `1.18.0-beta`, schema v19, Postgres, production.
- `/` HTTP 200 com build F23 (`renderPhen23`, 1.18.0-beta);
  `/sobre` HTTP 200.
- `/api/version`: `cosmicPhenomena: true`.
- `/api/world`: campo `phenomena` com 6 civilizações simuladas.
- `/api/phenomena/report`: 200, civilizações simuladas rotuladas e
  nota de honestidade (~zero jogadores reais).
- Conta descartável criada, sincronizada (estágio 3, centros 2,
  descobertas 1 lidos do save), ranking vazio antes do opt-in;
  projeto colaborativo criado em escrow (500 mil), contribuição de
  600 mil concluiu a meta de 1 milhão: moedas 5.000.000 →
  4.000.000 (excedente de 100 mil devolvido), ciência do save
  100 → 1.000 pontos (divisão creditada no pool existente),
  prestígio do servidor 24; opt-in de ranking funcionou;
  suspender/retomar/cancelar funcionaram com reembolso de
  180.000 (90% de 200.000). Conta descartável excluída ao final.
- Resíduos históricos declarados: os projetos concluído/cancelado,
  contribuições e histórico da conta descartável permanecem como
  registro histórico no banco de produção (sem conta associada
  ativa); nenhum outro resíduo.

## Relação com o GDD

Estende o eixo ciência/exploração (Fases 9/13/14/20/21/22) com
fenômenos como locais exploráveis e ciência avançada colaborativa,
mantendo: ficção rotulada, conflitos apenas abstratos e limitados,
nada destrói progresso, IA/regras determinísticas sem jogar pelo
jogador, prestígio não comprável, saves preservados, custo R$ 0.
