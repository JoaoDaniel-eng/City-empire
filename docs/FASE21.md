# Fase 21 — Civilizações ultraavançadas e pós-planetárias (1.16.0-beta, 14/12/2026)

## Resumo

Camada civilizacional pós-planetária construída sobre a classificação
e megaconstruções (Fase 14), colônias/habitats/cidades orbitais
(Fases 13/14), regiões/hubs/rotas (Fase 20), sociedade/cultura
(Fase 17), IA/automação por regras (Fases 8/14/18), governança
(Fases 14/19) e civilizações simuladas (Fases 9/15/19) **sem
duplicar sistemas**: 6 novos estágios civilizacionais por
capacidades reais, sociedade distribuída por nós com
autossuficiência/dependência da origem, economia avançada com
investimentos interestelares e conservação, IA civilizacional
determinística em 3 modelos escolhíveis, instituições sociais
interestelares, cultura/identidade divergente por nó, governos
regionais com delegação auditada, 7 desafios avançados com
respostas e trade-offs, civilizações simuladas rotuladas nos mesmos
estágios/tetos e projetos conjuntos autoritativos no servidor.
Cliente offline determinístico + servidor onde cooperação/ranking/
opt-in exigem validação. Schema v17 aditivo, saves preservados,
custo R$ 0 (Render free + Neon free), ~zero jogadores reais
declarado em toda a UI.

## Implementado

### Cliente offline (`src/core/postplanetary.js`, estado `state.postplanetary`)

- **Estágios civilizacionais** (índices 1–6 sobre a classificação da
  Fase 14): multiplanetária distribuída, pós-planetária inicial,
  pós-planetária, interestelar distribuída, ultraavançada e rede
  civilizacional. Nota = média ponderada de 7 capacidades reais
  (mundos/sistemas 20%; megaconstruções, rede interestelar, energia
  e economia automatizada 15% cada; sociedade distribuída e ciência
  10% cada), com **tetos por marcos reais** (sem colônia fora da
  origem ≤ 29; sem colônia interestelar ≤ 44; sem habitat/cidade
  orbital ≤ 57; menos de 3 megaconstruções ≤ 69) e marcos mínimos
  por estágio (classificação, colônias, sistemas, habitats, rotas,
  energia, hubs, descobertas). Fórmula, tetos, marcos faltando e
  desbloqueios são exibidos; desbloqueios são reais (instituições,
  IA assistiva/administrativa/autônoma limitada, governos regionais,
  investimentos, delegação, organização supraterritorial, tetos de
  investimento).
- **Sociedade pós-planetária distribuída**: nós reais derivados das
  fontes existentes — origem, colônias planetárias (Fase 13),
  habitats artificiais/cidade orbital/anel/estação gigante (Fase 14,
  população habitada estimada pela capacidade, declarado), colônias
  autônomas e territórios (Fases 14/20). Cada nó tem população,
  distância, latência de comunicação (hubs de comunicação/satélites/
  computação avançada reduzem), autossuficiência, dependência da
  origem, satisfação/educação/autonomia, eficiência administrativa e
  identidade cultural. Dependência cai com autonomia, rotas de
  abastecimento, instituições, automação e energia reais.
- **Economia avançada**: indicadores de produtividade/eficiência,
  participação automatizada, produção em habitats, recursos raros,
  serviços científicos, saldo energético e comércio de alta
  tecnologia. O tick diário consome energéticos/componentes reais
  (sem insumos, eficiência cai proporcionalmente — sem colapso nem
  dinheiro grátis) e registra receita/custos/manutenção sem dupla
  contagem das receitas base das Fases 13/14/20. **Investimentos
  interestelares** (indústria automatizada, energia, serviços
  científicos, logística, cultura/patrimônio) com mínimo, teto por
  estágio, prazo e retorno com teto; cancelar devolve 90% (custo
  administrativo declarado). Conservação declarada: saída menor em
  valor que entrada + trabalho.
- **IA civilizacional determinística**: modelos **assistiva** (só
  recomenda), **administrativa** (executa o que você aceitou e a
  delegação regional) e **autônoma limitada** (só operações urgentes
  e pequenas, no máximo 1/dia), gated por estágio, em 8 domínios
  (governo, economia, infraestrutura, produção, logística, pesquisa,
  educação, território) ligáveis/desligáveis. Recomendações têm
  causa numérica, efeito esperado e custo; aceitar/dispensar é do
  jogador; recomendação estratégica nunca é executada pela IA.
  Teto diário, reserva de moedas, histórico auditável e desligar
  imediato; **nunca gasta gemas, nunca funda colônia/região, nunca
  muda política/estratégia**.
- **Estruturas sociais interestelares**: 6 instituições por nó
  (comunidade, rede cultural, instituto científico, educação
  avançada, representação, organização supraterritorial), nível ≤ 3,
  custo em moedas + materiais cósmicos reais, manutenção diária e
  efeitos reais (coesão/integração, ciência/dia e materiais
  científicos, educação, capacidade administrativa); distância/
  latência do nó é exibida e afeta eficácia administrativa.
- **Cultura/identidade avançadas**: cada nó tem tradição,
  arquitetura, arte e filosofia próprias (determinísticas por nó/
  cultura), divergência que evolui mensalmente com distância/
  latência e integração que instituições e ações culturais
  (festival, intercâmbio, patrimônio/monumentos, currículo comum)
  elevam; tensão = divergência − integração (administrável, sem
  apagar a identidade local). Diferenças reais entre
  colônias/sistemas são listadas por nó.
- **Administração de civilização gigantesca**: governos regionais
  sem sobreposição de nós, orçamentos independentes normalizados
  para 100%, 5 políticas regionais, gestores especializados,
  indicadores comparativos por região (população, satisfação,
  educação, autossuficiência, dependência, tensão, latência) e
  **delegação com teto mensal e auditoria** (só operação
  manutenção/integração, dentro da reserva, estratégia intocada).
- **Desafios avançados**: complexidade administrativa, dependência
  tecnológica, desigualdade regional, concentração econômica,
  segurança de infraestrutura, sustentabilidade e integração
  cultural — indicador 0–100, nível, causa numérica e 2 respostas
  cada, com redução limitada/temporária e **trade-off declarado**;
  sem empilhar respostas, sem punição desproporcional, nada é
  destruído.
- **Civilizações simuladas rotuladas** (as 6 existentes) evoluem nos
  mesmos estágios com a mesma fórmula ponderada e os mesmos tetos
  (sem colônia, nota ≤ 29), consultáveis no painel com capacidades,
  colônias e personalidade; sem vantagem injusta.
- **Integração**: tick diário agregado no `accrue`, offline no teto
  de 8h (≤ 1 dia da camada por janela), save aditivo (`_v21`,
  migração renormaliza), 5 conquistas novas + métricas `post21*`
  (conquistas traduzidas EN/ES), série mensal de indicadores,
  histórico e relatório pós-planetário. Caminho rápido ocioso:
  sem estágio/estruturas, só o dia avança e o estágio é reverificado
  mensalmente (painel e ações sempre calculam na hora).
- **UI vertical**: aba **🌌 Pós-planetária** no Painel Global com
  mapa SVG da sociedade distribuída (distância/dependência/tensão),
  estágio/capacidades/tetos, relatório, nós com instituições e
  ações culturais, IA (modelo/domínios/recomendações/histórico),
  governos regionais/delegação, economia/investimentos, desafios
  com respostas, civilizações simuladas, série mensal e histórico.
  Corpo do painel em PT-BR (pendência adiada, ver abaixo).

### Servidor autoritativo (`server/postplanetary.mjs`, schema v17)

- Mundo vivo: `state.postplanetary21` no `world_state` (migração
  aditiva na leitura); as 6 civilizações simuladas evoluem nos
  mesmos estágios/tetos do jogador a partir de tecnologia/recursos/
  comércio/cultura reais do mundo, com colônias simuladas fundadas
  de forma espaçada (≥ 90 dias do mundo) só quando tecnologia ≥ 62 e
  recursos ≥ 35 sustentam — sempre rotuladas, sem tocar progresso de
  jogadores. `/api/world` expõe `postplanetary`.
- Tabelas aditivas v17: `pp_settings`, `pp_profiles`, `pp_projects`,
  `pp_contributions`, `pp_history` (backup/restore incluídos, pais
  antes dos filhos).
- Endpoints: públicos `GET /api/postplanetary`,
  `GET /api/postplanetary/report`,
  `GET /api/postplanetary/civilizations/:id`; autenticados
  `GET /api/postplanetary/overview`,
  `POST /api/postplanetary/privacy`,
  `POST /api/postplanetary/projects`,
  `POST /api/postplanetary/projects/:id/contribute`,
  `POST /api/postplanetary/projects/:id/cancel`; admin
  `GET /api/admin/postplanetary/summary`. Feature `postPlanetary`
  em `/api/version`.
- **Projetos conjuntos** (instituto científico, rede cultural,
  investimento interestelar, patrimônio, governança distribuída)
  com escrow da cidade sincronizada, meta, idempotência com
  fingerprint e mutex; conclusão concede prestígio não comprável a
  todos os contribuintes; expiração (14 dias reais) ou cancelamento
  devolve **90%** do escrow (10% administrativo declarado).
- **Privacidade/opt-in**: ranking e estágio só aparecem com opt-in
  (padrão desligado); estágio declarado é lido do save sincronizado,
  nunca de alegação do cliente. Exclusão de conta liquida projetos
  abertos (reembolso) e apaga o perfil.
- **UI online**: aba **🌌 Pós-planetária** com prestígio/estágio,
  opt-in de ranking, civilizações simuladas por estágio, criação/
  contribuição/cancelamento de projetos conjuntos, histórico e
  ranking opt-in; servidor antigo/indisponível é declarado, nunca
  fingido.

## Parcial / pendências honestas

- **~Zero jogadores reais**: projetos conjuntos e ranking funcionam e
  foram testados com contas descartáveis, mas começam vazios;
  concorrentes visíveis são as civilizações simuladas rotuladas.
- **População de habitats** é estimada pela capacidade construída
  (declarado no nó), não um censo simulado pessoa a pessoa; a
  sociedade é agregada por nó, como nas fases anteriores.
- **Android**: sem SDK neste ambiente → **sem APK/AAB**; desempenho
  medido no Node/Chromium headless (abaixo), não em aparelho real.
- **Pendências adiadas pelo Joao, não executadas nesta fase**
  (registradas porque a fase toca nelas): playtest e complexidade
  inicial (a camada é conteúdo de fim de jogo, gated por estágio);
  servidor gratuito dormindo (primeira visita pode demorar);
  Android real/AAB; push/OAuth/SMTP; i18n do corpo dos painéis novos
  (conquistas EN/ES sim, painel PT-BR); sociedade vazia.
- Balanceamento por simulação automatizada, sem playtest humano;
  custos/retornos podem precisar de ajuste com jogadores reais.

## Técnica

- Cliente: `src/core/postplanetary.js` (~84 KB) no build
  concatenado; `index.html`/`city-empire.html` ~1.598 KB; PWA cache
  `city-empire-shell-1.16.0-beta`. Zero dependências de runtime.
- Servidor: `server/postplanetary.mjs` (~31 KB) no padrão das fases
  anteriores (mutex, escrow, idempotência `post21:`, filtro de
  texto, liquidação preguiçosa na expiração, cleanup de conta).
- Determinismo: hash por nó para cultura inicial; mesma sequência de
  ações → mesmo estado (testado). Agregados por dia/mês simulado.
- Desempenho medido (Node, esta máquina): 3.650 dias com camada
  ativa ≈ 0,68 s; painel pós-planetário < 50 ms/chamada (assert no
  teste); suíte da fase (18 testes, incluindo simulações longas
  cliente/servidor) ≈ 7 s. Tick ocioso tem caminho rápido.

## Testes

- Novos: `tests/phase21.test.mjs` — **18/18** (catálogos/
  honestidade, estágios por capacidades/tetos/desbloqueios,
  sociedade distribuída/autossuficiência, economia/conservação/
  investimentos, IA modelos/limites/controle/sem gemas, distância/
  comunicação, cultura divergente/integração, administração
  regional/delegação auditada, desafios/respostas com trade-offs,
  NPCs sem vantagem cliente+servidor, determinismo, migração/save/
  recuperação, offline no teto de 8h, conquistas/métricas, versão/
  schema/endpoints, projetos conjuntos com escrow/idempotência/
  conclusão/opt-in, cancelamento 90%, cleanup de conta, backup v17
  com tabelas `pp_*`, simulação longa sem NaN/negativo e
  desempenho).
- Suíte completa: **417 testes, 412 aprovados sob contenção de CPU**
  (arquivos em paralelo numa VM de 1,5 CPU); as 5 falhas foram
  limiares de desempenho pré-existentes (Fases 10/16/17) e um
  `ECONNRESET` transitório (Fase 10) — **todos aprovados isolados**
  (F10 escala/versão 2/2; F16 100 anos cliente 8,2 s; F16/F17 30
  anos servidor ≈ 20,5 s cada; F8 21/21). Mesmo padrão registrado
  nas Fases 17–20; nenhum teste foi enfraquecido. Asserções de versão/schema das fases anteriores
  atualizadas para 1.16.0-beta/v17, como nas fases anteriores.
- Screenshots mobile 390×844 sem erros de console:
  `screenshots/fase21-posplanetaria-mobile.png` (mapa/estágio),
  `fase21-sociedade-mobile.png`, `fase21-desafios-mobile.png`,
  `fase21-online-mobile.png` (aba online). Nota: o Chromium sandbox
  deste ambiente não tem rede (nem localhost); a ferramenta
  `tools/screenshot-phase21.mjs` abre o build via `file://` dentro
  do perfil do Chromium (CDP por pipe) e injeta na aba Online o
  payload **real** de `/api/postplanetary/overview` obtido do
  servidor local semeado — captura da UI real, sem fingir rede. O
  binário `/opt/meta-chromium/chrome` travou no CDP neste ambiente;
  a captura foi feita com o Chromium do cache do Playwright
  (`~/.cache/ms-playwright/chromium-1148/.../chrome`).

## Problemas encontrados e correções

- Dependência da origem ponderada por população é dominada pelos
  habitats próximos (autossuficientes); o painel mostra também a
  dependência **por nó**, onde colônias distantes aparecem
  corretamente mais dependentes — sem esconder o agregado.
- Tick diário recalculava estágio/nós/economia/sociedade várias
  vezes: sociedade/economia/desafios passaram a reusar os nós já
  calculados e o caminho ocioso reverifica o estágio mensalmente
  (3.650 dias ativos: 871 ms → 677 ms medidos).
- Exclusão de conta no teste exigia senha no corpo (comportamento
  real do servidor); teste corrigido, comportamento mantido.

## Produção (verificada em 14/12/2026)

- Commits `6b22de02b7d082d6116dabf76c3b33030d7d5aae` (46 arquivos
  de código/docs/testes via snapshot-push) e
  `0198587a27e58cd412bd2b3659d2de99c14a9b54` (build
  `index.html`/`city-empire.html`); a primeira tentativa com os 48
  arquivos juntos foi recusada com HTTP 413 (corpo grande demais) e
  nada foi publicado nela — por isso o snapshot foi dividido em
  dois. Screenshots PNG ficam só no workspace (snapshot do conector
  é UTF-8, como nas fases anteriores).
- Deploy Render acompanhado: `/health` passou para **1.16.0-beta,
  schema v17, Postgres**.
- Jogo em `/` HTTP 200 (1.637.054 bytes, build 1.16.0-beta com a
  camada pós-planetária), `/sobre` HTTP 200, `/api/version` com
  `postPlanetary: true`, `/api/world` com `postplanetary` e
  `/api/postplanetary/report` público com as 6 civilizações
  simuladas rotuladas (todas no estágio 0 com nota ≤ 29 pelo teto
  sem colônias — estado honesto do mundo atual, sem vantagem).
- Conta descartável em produção: registro 201, sync 200, overview
  200 (prestígio 0, estágio 3 lido do save sincronizado, ranking
  opt-in desligado por padrão), projeto conjunto criado 201
  (escrow 20.000), contribuição 200 (escrow 30.000), cancelamento
  200 com reembolso de 90% conferido no saldo (+27.000),
  privacidade/ranking opt-in ligado, prestígio final 0 e **conta
  excluída** (200, `deleted: true`).
- Resíduos declarados: o projeto cancelado (#1) e suas
  contribuições/histórico permanecem como registro histórico no
  banco; o perfil pós-planetário da conta de teste foi apagado pelo
  cleanup; nenhuma ação fora da conta descartável.

## Relação com o GDD

Realiza a civilização pós-planetária/ultraavançada prevista para o
fim de jogo sem alterar decisões anteriores: ficção rotulada,
conflito apenas abstrato, sem destruição/roubo de progresso, IA só
por regras determinísticas sem API paga e sob controle do jogador,
offline essencial no teto de 8h, saves preservados e honestidade
sobre ~zero jogadores reais. Registro adicionado ao final de
`docs/GDD.md`.
