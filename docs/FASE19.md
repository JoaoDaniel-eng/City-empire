# Fase 19 — Universo vivo, história dinâmica e simulação civilizacional avançada (1.14.0-beta)

Data: 14/12/2026 · Última fase do pacote sequencial 15–19 (auditoria
integrada do pacote em `docs/AUDITORIA-PACOTE-15-19.md`). Produção:
https://city-empire-6o3n.onrender.com (Render + Neon gratuitos, custo
R$ 0). Repositório público `JoaoDaniel-eng/City-empire`.

## Resumo

Consolidação civilizacional das Fases 8–18 **sem duplicar nem apagar**
sistemas: civilizações autônomas (15), ecossistemas/biodiversidade (16),
sociedade/cultura (17), tecnologias do futuro (18), eras/ciência/
diplomacia (9), espaço (13), megaconstruções cósmicas (14), economia/
população/governo locais e assistente determinístico (8) alimentam uma
camada única de universo vivo — no espelho offline e, autoritativamente,
no servidor. Determinístico por regras, sem API externa, agregado por
ciclos (nunca habitante a habitante), offline dentro do teto de 8h,
migração apenas aditiva, **sem destruição permanente** (declínio tem
recuperação/reconstrução; migração é conservada). **~Zero jogadores
reais**, declarado na interface, nos endpoints e aqui.

## Implementado

### Universo persistente consolidado (item 1)
- Cada civilização simulada ganha **8 dimensões** derivadas das fontes
  reais existentes (economia, governo, população, ambiente, tecnologia,
  diplomacia, recursos e administração — pesos declarados), uma
  **vitalidade** ponderada, tendência de 30 dias, pico/vale históricos e
  uma **fase histórica** (ascensão, estabilidade, declínio, crise ou
  recuperação) com a dimensão mais forte/fraca como causa identificável.
- Evolui na ausência dentro dos limites: no servidor, pelo tick
  preguiçoso existente (lote máx. 720 dias/chamada, 1 dia = 1h real);
  offline, dentro do teto de 8h (máx. 1 dia civilizacional por janela).
- Ciclo civilizacional determinístico de 90 dias cria ascensões e
  declínios reais ao longo dos anos, sem aleatoriedade escondida.
- Feedback pequeno e limitado à civilização autônoma (aprovação
  acompanha a vitalidade a 2%/mês); nada infla nem destrói.

### História dinâmica e linha do tempo (item 2)
- Registro completo e consultável, **só de eventos reais da simulação**:
  fundação (texto real de cada civilização + cidade do jogador),
  ascensão/declínio/estabilidade, revoluções tecnológicas, cultura,
  crises, descobertas, expansões, tratados, megaprojetos, recuperação,
  organizações e acontecimentos emergentes — cada entrada com dia, ano,
  categoria, civilização, corpo e **causa**.
- Linha do tempo com **filtros** (categoria, civilização, faixa de anos)
  e **busca** textual, na aba offline, no endpoint
  `GET /api/universe/timeline` e no detalhe por civilização. Teto de
  armazenamento declarado (400 entradas; as mais antigas saem).

### Acontecimentos emergentes com causa (item 3)
- 8 regras de interação entre sistemas, espaçadas e com cooldown por
  tipo+civilização **e rotação global entre tipos** (nenhum tipo
  monopoliza a história): líder comercial (economia×diplomacia),
  crise ambiental→migração conservada (ecossistema×população),
  descoberta transformando a economia (ciência×economia×trabalho),
  aliança→infraestrutura conjunta paga pelos dois tesouros
  (diplomacia×administração), colônia tornando-se autônoma como parceira
  (espaço×governo), centro científico (educação×ciência×cultura),
  tecnologia mudando a sociedade (automação×trabalho×cultura) e
  megaprojeto civilizacional (economia×administração×tecnologia).
- Cada acontecimento registra os números da causa (ex.: comércio 68
  contra 63 da segunda colocada) e aplica efeito limitado com teto.

### Crescimento, declínio e recuperação (item 4)
- Vitalidade responde a economia/governo/população/ambiente/tecnologia/
  diplomacia/recursos/administração. Declínio/crise com vitalidade < 55
  abre **programa de recuperação/reconstrução**: progresso vem de
  governo+administração e de ajuda financiada (jogador offline ou
  programa coletivo no servidor, 80% chega ao tesouro, custo logístico
  declarado); concluir reforça aprovação/infraestrutura e fica na
  história. Nenhuma cidade/civilização é destruída; população migrante
  é conservada (provado por teste).

### Inteligência estratégica global (item 5)
- Desigualdade de vitalidade, crises/declínios regionais com ponto
  fraco, concentração de recursos por civilização (participações somam
  100%), desequilíbrio ambiental, disputas diplomáticas (relações
  ≤ −30), tendência tecnológica (líder e média) e riscos sistêmicos
  (dívida alta, desequilíbrio ambiental, desigualdade) — só dados
  públicos da simulação, sem espionagem.
- **Oportunidades explicadas** ao jogador com o motivo numérico
  (exportar alimentos para quem está abaixo da necessidade, financiar
  recuperação, parceria científica com quem tem tecnologia alta).

### Organizações globais expandidas (item 6)
- 5 organizações: Assembleia das Civilizações (tratados/
  regulamentações/mediação), Conselho Científico Global (projetos
  científicos), Programa Ambiental Planetário, Câmara de Comércio
  Universal (acordos comerciais/indicadores) e Fundo Humanitário
  **Fictício** (ajuda/reconstrução só dentro do jogo). Cada uma tem
  indicador ligado a uma dimensão, programa coletivo com rodadas
  (civilizações contribuem dos próprios tesouros com teto mensal;
  jogador contribui com moedas/escrow) e resoluções periódicas.
- **Votação anti-manipulação**: 1 voto por membro, peso igual com teto
  (o voto do jogador vale o mesmo que o de uma civilização), sem compra
  de votos, voto único registrado (no servidor, unicidade garantida no
  banco) e sem troca; resultado aplicado com teto e registrado como
  tratado na história.

### Multiplayer persistente integrado (item 7)
- Programas coletivos das organizações (opcionalmente focados numa
  civilização em recuperação) com **escrow** da cidade sincronizada
  validada, idempotência com fingerprint, mutex, expiração/cancelamento
  com reembolso, conclusão com efeito real na dimensão/recuperação,
  prestígio do universo não comprável, ranking opt-in, adesões, votos e
  cleanup de conta devolvendo escrow — padrão de segurança/integridade/
  moderação das Fases 11–18 (filtro de conteúdo nos títulos, auditoria).
- Comércio/diplomacia/competições/eventos mundiais/cooperação científica
  existentes (Fases 10–18) seguem integrados ao mesmo mundo; a Fase 19
  os consolida na história/inteligência em vez de duplicá-los.

### Centro de informações do universo (item 8)
- Rankings de vitalidade, **pico histórico**, população, economia,
  tecnologia, ambiente, diplomacia e registros históricos; estatísticas
  por civilização (população, cidades, colônias/autônomas, dimensões,
  fase, pico/vale, migração líquida, recuperação); série do universo a
  cada 30 dias (gráficos simples em barras) e **comparação entre
  períodos** (vitalidade, população, economia, tecnologia, ambiente e
  desigualdade, com deltas).

### Personalização com integridade competitiva (item 9)
- Velocidade da simulação local (0,5×–4×), quantidade de civilizações
  ativas no espelho (3–6), dificuldade (pacífica/normal/desafiadora),
  intensidade de acontecimentos (0,5–2), complexidade econômica,
  frequência de acontecimentos e autonomia da IA das civilizações —
  todos com opções fechadas/validadas; valor inválido mantém o atual.
- **Somente local**: não altera o mundo compartilhado, preços ou
  recompensas, e não dá vantagem competitiva. No servidor, a preferência
  é guardada por usuário mas **nunca aplicada** ao mundo vivo
  (`appliedToSharedWorld: false` declarado na resposta).

### Consolidação e auditoria de integração (item 10)
- `universeIntegrationCheck` confere de verdade, no estado, 16 sistemas
  (civilizações autônomas, IA/assistente, economia, população, cultura/
  sociedade, governo, diplomacia, ecossistemas, biodiversidade, ciência/
  eras, tecnologias do futuro, espaço, megaconstruções, história,
  organizações e save) — exibido na aba e provado por teste.
- Correções de integração feitas nesta fase: recuperação só abre com
  vitalidade < 55 e só conclui com progresso real (antes concluía em
  massa no servidor); acontecimentos emergentes ganharam rotação global
  entre tipos (antes um tipo monopolizava); espaçamento global de
  emergentes; categoria própria de estabilidade na história.

### Servidor autoritativo
- `server/universe.mjs`: estado aditivo `state.universe19` no mundo
  vivo, tick após a Fase 18, validação de faixas em
  `validateWorldState`, visão em `/api/world` (`universe`).
- Schema **v15 aditivo** (tabelas `uni_settings`, `uni_profiles`,
  `uni_memberships`, `uni_programs`, `uni_contributions`, `uni_votes`
  com `UNIQUE(user_id, resolution_id)`, `uni_history`), backup lógico
  incluindo as tabelas novas na ordem pai→filho.
- Endpoints: `GET /api/universe`, `GET /api/universe/report`,
  `GET /api/universe/timeline`, `GET /api/universe/civilizations/:id`,
  `GET /api/universe/organizations`, `GET /api/universe/overview`,
  `POST /api/universe/organizations/:id/join|leave`,
  `POST /api/universe/resolutions/:orgId/vote`,
  `POST /api/universe/programs`,
  `POST /api/universe/programs/:id/contribute|cancel`,
  `POST /api/universe/ranking`, `POST /api/universe/settings`,
  `GET /api/admin/universe/summary`. `/api/version` expõe a feature
  `livingUniverse`.
- Interface: aba offline **🌌 Universo** no Painel Global e aba online
  **🌌 Universo** (com erro honesto se o servidor estiver indisponível ou
  ainda sem a Fase 19). 4 conquistas novas com métricas `uni19*`,
  traduzidas EN/ES junto da versão.

## Parcial / pendente (honesto)

- Balanceamento é por **simulação automatizada**; playtest do Joao e
  teste em Android real continuam pendentes (ritmo de fases históricas,
  emergentes e programas precisa de retorno real).
- Textos novos majoritariamente em PT-BR (versão e conquistas em EN/ES),
  como nas fases anteriores.
- Sem APK/AAB (sem Java/Android SDK no ambiente; PWA instalável segue
  sendo o caminho), sem monetização real/Billing/AdMob, sem jogadores
  reais — nada disso é fingido.
- A linha do tempo guarda as 400 entradas mais recentes (teto de
  armazenamento declarado); o histórico mundial completo do servidor
  segue em `world_history`.
- Gráficos são barras simples a partir das séries (sem biblioteca
  externa, zero dependências novas).

## Testes

- `tests/phase19.test.mjs`: **22/22** — painel/catálogos/honestidade,
  universo na ausência (offline no teto de 8h), história completa com
  filtros/busca/anos, emergente com causa, crise ambiental com migração
  conservada, declínio/recuperação sem destruição + ajuda financiada,
  inteligência global (concentração soma 100%, dívida, oportunidade
  explicada), organizações (adesão/programa/voto único/resolução),
  centro de informações (rankings/comparação), personalização com
  limites e sem vantagem (civCount congela só a camada local),
  integração cruzada dos 16 sistemas + dimensão respondendo à Fase 18,
  migração/save adulterado/métricas/conquistas, simulação longa cliente
  (10 anos) sem NaN/estoque negativo, determinismo, servidor (10 anos
  na ausência válido, escala com 30 civilizações, migração aditiva),
  versão/schema/endpoints/admin, multiplayer (adesão, voto único 409,
  personalização não aplicada ao mundo), escrow/idempotência/conclusão
  com efeito real/cleanup, backup v15 com restauração e desempenho
  cliente/servidor.
- Suíte completa: **377 testes, 375 aprovados** na execução completa sob
  contenção de CPU compartilhada. As 2 falhas foram as já conhecidas e
  **aprovadas isoladas** logo depois, sem falha lógica:
  - limiar pré-existente de desempenho da Fase 16: 15.010ms sob
    contenção contra limite de 15.000ms; **6.059ms isolado**;
  - `ECONNRESET` transitório na Fase 10; aprovado isolado (433ms).
- Screenshots mobile 390×844 sem erros de console
  (`tools/screenshot-phase19.mjs`, servidor local temporário com contas/
  save de demonstração semeados pelas APIs reais; PNGs não sobem pelo
  snapshot-push): `screenshots/fase19-universo-mobile.png`,
  `screenshots/fase19-organizacoes-mobile.png`,
  `screenshots/fase19-historia-mobile.png`,
  `screenshots/fase19-online-mobile.png`. A captura mostra a aba
  🌌 Universo (vitalidade/fases/dimensões) e a aba online em
  1.14.0-beta.

## Problemas encontrados e correções

1. Recuperação concluía em massa no servidor (303 em 10 anos: abria por
   tendência com vitalidade alta e concluía de imediato) → só abre com
   vitalidade < 55 e só conclui com progresso ≥ 100 ou vitalidade ≥ 58
   com progresso ≥ 40 (cliente e servidor).
2. Acontecimentos emergentes monopolizados por um tipo (descoberta
   repetida) → rotação global entre tipos (cooldown global de 360 dias
   por tipo) + espaçamento global (60d cliente/90d servidor).
3. Limiares emergentes inalcançáveis com os valores reais das fontes
   (0 eventos em 10 anos no espelho) → calibrados pelos valores medidos
   das Fases 15/17/18, mantendo causa numérica registrada.
4. Programas das organizações concluíam rápido demais → meta inicial
   240.000 e teto de contribuição mensal por civilização.
5. Personalização inválida voltava ao padrão em vez de manter o valor
   válido atual → `cleanSettings19` com fallback do estado atual.
6. Fase de estabilidade registrada como "cultura" na história →
   categoria própria `estabilidade`.
7. Conquistas novas sem tradução EN/ES quebravam o teste de i18n da
   Fase 4 → traduções adicionadas.
8. Testes antigos de versão/schema atualizados para 1.14.0-beta/v15
   conforme o padrão das fases anteriores.

## Arquitetura

- Cliente: `src/core/universe.js` (campo aditivo `state.universe`,
  marcador `_v19`), integrado em `sim.js` (tick/offline/migração/
  métricas), aba em `app.js`, aba online em `online-ui.js`, build
  single-file em `tools/build.mjs`.
- Servidor: `server/universe.mjs` (campo aditivo `state.universe19` no
  mundo vivo), tick após a Fase 18 em `world.mjs`, validação de faixas,
  migração v15 em `db.mjs`, backup em `backup.mjs`,
  rotas/cleanup/feature em `app.mjs`.
- Zero dependências runtime novas; JavaScript + Canvas 2D preservados.

## Android

Sem mudança de stack: PWA instalável + `city-empire.html` single-file.
APK/AAB continuam pendentes por ausência de Java/Android SDK no ambiente
e conta Google Play; nada é fingido. Teste em aparelho Android real
continua pendente.

## GDD

Registro da Fase 19 adicionado ao `docs/GDD.md` sem alterar decisões do
GDD. Regras preservadas: fase por fase, IA nunca joga pelo jogador nem
retira controle, sem anúncios forçados/pay-to-win abusivo, sem destruição
de cidades ou roubo de progresso, monetização real só após balanceamento
+ Billing oficial (não integrada).

## Pendência das Fases 17/18

Os cartões de aprovação expirados nos pushes divididos das Fases 17 e 18
deixaram `index.html`, `city-empire.html` e evidências de
`docs/FASE18.md` fora do repositório (produção já servia o build novo
gerado do código publicado). Esses arquivos atualizados foram incluídos
no push da Fase 19, conforme instruído, sem reexecutar as ações expiradas
isoladamente. Resultado registrado na seção de publicação abaixo.

## Publicação e verificação de produção

- Push principal (41 arquivos: código, servidor, testes e docs —
  incluindo `docs/FASE18.md` com as evidências da Fase 18 e
  `docs/AUDITORIA-PACOTE-15-19.md`): commit
  `1a173dd7ca1ce38ec70659559d7331474068140f` na `main`, aprovado pelo
  Joao e confirmado; registro de sincronização atualizado.
- Push dividido do build single-file (`index.html` +
  `city-empire.html` atualizados, incluindo a pendência das Fases
  17/18): commit `dfc0a4fce5d9390836b4f87e436f98c831ffac19` na `main`,
  também aprovado e confirmado — **pendência dos cartões expirados
  resolvida**, repositório e produção alinhados.
- Deploy Render automático a partir da `main` verificado em produção em
  14/12/2026: `/health` ok com `version: 1.14.0-beta`,
  `schemaVersion: 15`, Postgres; `/api/version` com feature
  `livingUniverse: true`; `/api/universe/report`,
  `/api/universe/timeline?category=fundacao`,
  `/api/universe/organizations` e
  `/api/universe/civilizations/nova_tecnica` respondendo com dimensões/
  vitalidade reais e nota de honestidade (~zero jogadores reais);
  `/sobre` 200.
- Jogo servido em produção é o build 1.14.0-beta da Fase 19 (HTML
  servido idêntico, byte a byte, ao `index.html` local gerado pelo
  build). Nenhuma conta de teste foi criada em produção nesta
  verificação (só endpoints públicos); sem resíduos.
