# City Empire — Fase 14: megaconstruções cósmicas, engenharia planetária e civilizações interestelares (1.9.0-beta)

> **Regras da fase.** Modular/progressivo/compatível sobre as Fases 0–13;
> simulação agregada por prioridade (nunca elemento a elemento);
> desempenho Android medido; saves preservados (campo aditivo
> `state.cosmos` no save v3, migração testada); offline dentro do teto de
> 8h; sem destruição de progresso; automação nunca retira o controle
> estratégico nem gasta gemas; transformação planetária gradual e
> irreversível **só com confirmação explícita**; expansão interestelar com
> custos e tetos rígidos (nunca ilimitada); recursos novos sempre com
> finalidade prática, cadeias com conservação e sem inflação descontrolada;
> custo R$ 0 (Render free + Neon free). ~Zero jogadores reais: cooperação
> multiplayer é real no servidor e provada com contas descartáveis;
> civilizações simuladas rotuladas. Sem Java/Android SDK neste ambiente =
> **sem APK/AAB** (PWA + Capacitor prontos, nada fingido).

---

## 1. Auditoria técnica (antes de implementar)

| Sistema existente | Onde | Reuso na Fase 14 / o que falta |
|---|---|---|
| Agência espacial, 8 destinos, colônias administráveis agregadas, rotas, mineração de reservas finitas, economia interplanetária, árvore tecnológica espacial (10), governança/sociedade colonial, eventos, mapa estelar, tick horário estrangulado, offline no teto | `src/core/space.js` (Fase 13) | A Fase 14 **evolui** sem duplicar: classificação lê capacidades reais da agência/colônias/rotas; megaconstruções orbitais somam-se aos ativos orbitais; colônias distantes reusam o modelo agregado; recursos novos nascem de mineração/processamento existentes; tick cósmico entra no mesmo passo horário. Faltava: escala colossal, energia como economia própria, terraformação, sistemas além de Auriga. |
| 9 eras, ciência em 10 áreas/20 projetos (pool de pontos), megaprojetos civilizacionais em etapas, cultura/IDH, diplomacia, mercado mundial/estoques (`world.stocks`), história/linha do tempo, fatores derivados limitados | `src/core/world.js` (Fase 9) | Classificação tecnológica usa era+ciência+megaprojetos; descobertas de longo prazo usam o **mesmo pool** de pontos; marcos cósmicos vão para a mesma linha do tempo; preços de referência dos recursos novos ancoram no mercado mundial. |
| Assistente determinístico, automação configurável com limites/histórico, gestores, dívida/economia com preços | `src/core/intel.js`, `src/core/sim.js` (Fases 2/8) | Automação cósmica segue o mesmo espírito: prioridades/limites do jogador, histórico, desligar, nunca gemas, nunca estratégia sozinha. Complexidade administrativa exige gestores/estruturas reais. |
| Mundo vivo autoritativo, sociedade (marketplace/contratos/tratados/reputação), geopolítica (influência/pactos/assembleia), cooperação espacial (projetos com escrow/prestígio, acordos, comércio com escrow) — padrão mutex+transação+idempotência, débito só da cidade sincronizada validada | `server/world.mjs`, `server/society.mjs`, `server/geopolitics.mjs`, `server/space.mjs` (Fases 10–13) | Cooperação cósmica multiplayer segue **exatamente** o padrão: módulo novo `server/cosmos.mjs`, escrow registrado, prestígio cósmico não comprável, organização supraplanetária com voto anti-manipulação, migração **v10 apenas aditiva** (`cosmos_*`), backup inclui as tabelas. |
| Save v3 aditivo (`state.world/intel/space`), validação de save no servidor com tetos, build single-file por concatenação | `src/core/sim.js`, `server/validate.mjs`, `tools/build.mjs` | `state.cosmos` é campo aditivo novo (sem bump de save): save antigo ganha padrões; save adulterado é normalizado com tetos em toda leitura. Novo módulo `src/core/cosmos.js` entra na concatenação. |
| UI: Painel Global com abas (incl. 🚀 Espaço + mapa estelar SVG), painel Online com abas (incl. Coop. espacial) | `src/ui/app.js`, `src/ui/online-ui.js` | Nova aba 🌌 Cósmico no Painel Global (offline: classificação, mapa cósmico SVG vertical, megaprojetos, energia, terraformação, interestelar, governança/sociedade, descobertas, conquistas) + aba 🌌 Coop. cósmica no Online (servidor, erro honesto). |

**Parciais/lacunas reais de partida:** espaço parava na escala
interplanetária (1 sistema adicional tardio, Auriga); energia era
capacidade por colônia/edifício, sem economia energética
(produção/consumo/armazenamento/perdas); megaprojetos civilizacionais não
tinham painel com materiais/cancelamento; nenhum recurso avançado com
cadeia própria; nenhuma classificação tecnológica com desbloqueios reais;
terraformação inexistente.

**Capacidade/limitações Android:** cliente JS+Canvas 2D sem dependências,
single-file; simulação agregada por passo horário estrangulado com tetos
rígidos (≤9 megaconstruções simultâneas em obra, ≤6 sistemas explorados,
≤4 colônias distantes, ≤12 rotas interestelares, ≤8 projetos de
terraformação ativos) — O(megaprojetos+colônias+rotas), medido em teste.
Servidor free dorme ocioso; instância única (mutex em processo, sem lock
distribuído).

## 2. Arquitetura e plano de módulos

- **`src/core/cosmos.js`** (novo, puro/determinístico, testável):
  catálogos orientados a dados (classes de civilização, 9
  megaconstruções, 8 projetos de engenharia planetária, 7 fontes de
  energia avançada, 5 sistemas estelares, 7 recursos + receitas de cadeia,
  9 descobertas, eventos cósmicos, modelos de governança),
  `ensureCosmos` (normalização/migração aditiva),
  `civilizationClassification` (9 capacidades reais → classe com
  desbloqueios), ações do jogador (megaprojetos em etapas com
  suspender/cancelar/reorganizar, energia, terraformação com confirmação,
  exploração interestelar/colônias distantes/rotas, conversão de recursos,
  automação cósmica, governança/sociedade, descobertas, eventos),
  `cosmosEmpireTick`/`cosmosOffline`/`cosmosStepHours` (passo horário
  agregado, subdividido em ≤24h p/ simulações longas),
  `cosmosPanel` (visão p/ UI + dicas) e `cosmosMetric` (conquistas).
- **Integrações mínimas no existente:** `sim.js` chama tick/offline
  cósmico e expõe métricas `cosmos*`; conquistas novas em `buildings.js`
  (mesmo sistema); build inclui `cosmos.js` após `space.js`.
- **`server/cosmos.mjs`** (novo): cooperação cósmica autoritativa —
  projetos coletivos (megaconstrução/anel/terraformação conjunta/aliança
  interestelar/pesquisa cósmica) com escrow e prestígio por fatia,
  acordos interestelares (jogadores + civilizações simuladas rotuladas),
  organização supraplanetária (resoluções/votos anti-manipulação, nunca
  transfere recursos), ranking opt-in, mapa público agregado, admin
  auditado, `cleanupUser` devolvendo escrow. Migração **v10 aditiva**.
- **Economia/conservação:** recursos novos só nascem de conversão com
  perda de estoques existentes, mineração de reservas finitas e produção
  de megaconstruções/colônias distantes com manutenção paga; energia é
  produzida/consumida/armazenada com perdas; taxas/impostos são
  transferência ou sumidouro transparente no ledger. Nenhuma operação
  duplica recurso (testado).

## 3. Entrega

_(preenchido ao concluir — ver seções finais deste documento)_

## 4. Entrega (1.9.0-beta, 14/12/2026)

### Implementado e testado
1. **Classificação tecnológica** em 6 classes (planetária → multiplanetária
   inicial → multiplanetária → interestelar inicial → interestelar → escala
   cósmica), média transparente de 9 capacidades reais (energia, ciência,
   indústria, exploração espacial, infraestrutura planetária, construção,
   domínio de recursos, integração econômica, administração), com tetos por
   marcos reais (sem colônia extraterrestre ≤31; sem colônia interestelar
   ≤61; sem megaconstrução ≤77). Desbloqueia megaconstruções, energia,
   engenharia planetária e sistemas — nunca decorativa. Subida registra
   prestígio/histórico; queda por perda de capacidade é honesta.
2. **9 megaconstruções cósmicas** (elevador espacial, plataforma de energia
   orbital, anel orbital, estação gigante, cidade orbital, habitat
   artificial, centro logístico interestelar, complexo industrial espacial,
   estrutura de pesquisa colossal): requisitos de era/classificação, custo em
   moedas + materiais por etapa, etapas longas financiadas uma a uma,
   capacidade, funcionários, manutenção, energia e benefícios reais
   (receita/ciência/recursos). Cooperação local exige ≥3 cidades/colônias;
   cooperação entre jogadores no servidor (projetos coletivos).
3. **Painel de megaprojetos**: disponíveis, requisitos, orçamento, materiais,
   progresso/etapas, participantes, cronograma, benefícios, riscos e
   manutenção futura; financiar etapa, suspender (preserva progresso),
   retomar, reorganizar prioridade e cancelar com regra exibida antes
   (moedas gastas não voltam; materiais não construídos da etapa retornam).
4. **Engenharia planetária gradual**: 8 tipos (recuperação ambiental,
   habitats protegidos, água planetária, alimentos artificiais, ecossistemas,
   áreas habitáveis, recursos naturais, clima fictício) por destino/sistema,
   progresso em dias de simulação, habitabilidade e efeitos reais na colônia.
   Irreversíveis (áreas habitáveis, clima) só com confirmação explícita do
   jogador (checkbox na UI + `confirm` na API local) e não revertem;
   reversíveis admitem reversão parcial com custo.
5. **Energia avançada**: 7 fontes/infraestruturas (reator eficiente,
   coletores solares espaciais, fusão fictícia, rede orbital, armazenamento,
   distribuição interplanetária, automação energética) com economia de
   produção/consumo/armazenamento/perdas/distribuição. Falta reduz operações
   proporcionalmente (fator mínimo 0,4) com avisos — nunca colapso punitivo,
   nunca tesouro negativo.
6. **Expansão interestelar limitada**: 5 sistemas fictícios rotulados
   (origem, Auriga, Vega Fictícia, Kepler Serena, Nuvem de Ícaro), exploração
   com tempo/custo por distância, colônias distantes (teto 4, uma por
   sistema) e rotas interestelares (teto 12) com capacidade/custo/gargalo.
7. **7 recursos novos com cadeias** (minerais raros, materiais avançados,
   construção espacial, energéticos, componentes tecnológicos, biológicos,
   científicos especiais): origem/uso/preço de referência, 7 receitas de
   conversão com perda de processo a partir de estoques existentes
   (espacial/alimentos/bruto/manufaturados), venda a 90% do preço de
   referência. Conservação testada — nada surge do nada.
8. **Automação cósmica** com prioridades/limites do jogador (7 domínios,
   teto diário, reserva intocável, histórico, gargalos detectados): financia
   etapas por prioridade, converte excedentes, manutenção preventiva e apoio
   a colônias; nunca gasta gemas, nunca funda colônia/megaprojeto, nunca
   decide estratégia.
9. **Diplomacia interestelar**: offline com 6 civilizações simuladas
   rotuladas (aliança, tratado econômico, cooperação científica, exploração
   conjunta, disputa comercial abstrata) com efeitos limitados e histórico;
   multiplayer autoritativo no servidor (aba 🌌 Coop. cósmica): projetos
   coletivos de megaconstrução/anel/terraformação/aliança/pesquisa com
   escrow/idempotência/prestígio por fatia, acordos entre jogadores e com
   civilizações simuladas, organização supraplanetária com resoluções e voto
   ponderado anti-manipulação (nunca transfere recursos), ranking opt-in,
   admin auditado, exclusão de conta devolve escrow.
10. **Sociedade interestelar agregada**: identidade cultural por colônia,
    diversidade, autonomia, educação, desigualdade, diferença regional,
    satisfação, estabilidade e complexidade administrativa com capacidade
    real (gestores/computação/megaconstruções) e alerta de sobrecarga.
11. **Governança avançada**: 4 modelos administrativos (centralizado,
    federal, confederado, autonomista), imposto cósmico, orçamento regional
    normalizado (Terra/colônias/interestelar) e legislação
    (mineração/ambiente/comércio) com efeitos limitados em receita/satisfação.
12. **9 descobertas de longo prazo** no pool de ciência existente
    (materiais, energia, construção orbital, robótica, biotecnologia
    fictícia, computação avançada, produção, transporte interestelar,
    astronomia profunda), cada uma com efeito prático mensurável.
13. **8 eventos cósmicos** contextuais e espaçados (≥14 dias), com 2
    alternativas e consequências limitadas.
14. **Mapa cósmico vertical** (SVG): sistemas, rotas, colônias distantes,
    megaconstruções, indicadores de energia/economia/população, diplomacia e
    relatórios; 7 subabas (mapa, megaprojetos, energia, engenharia
    planetária, interestelar, governança & sociedade, conquistas).
15. **Legado**: 8 conquistas cósmicas traduzidas EN/ES (primeira
    megaconstrução, cidade orbital, energia espacial, planeta transformado,
    colônia interestelar, aliança entre sistemas, economia interestelar,
    civilização cósmica) + prestígio e histórico de classificação.
16. **Integração**: economia (receita/imposto/livro-caixa), ciência,
    energia, logística, população, gestores, governo, diplomacia, colônias,
    mercado (venda de recursos), eventos, conquistas, save aditivo,
    offline no teto de 8h e multiplayer.

### Parcial (declarado)
- Cooperação local de megaconstruções conta cidades+colônias do próprio
  império; a cooperação entre jogadores é o projeto coletivo no servidor
  (fatias/prestígio), não uma megaconstrução compartilhada jogável no mapa
  local de cada um.
- Migração entre sistemas é agregada no crescimento/satisfação das colônias
  distantes (sem fluxo individual simulado).
- Textos novos do painel cósmico em PT-BR (conquistas traduzidas EN/ES);
  tradução completa segue pendente, como nas fases anteriores.
- Sociedade/geopolítica/cooperação cósmica começam vazias de jogadores
  reais (≈0 hoje) e a interface diz isso; civilizações parceiras offline
  são simuladas e rotuladas.

### Pendente (honesto)
- Playtest humano e balanceamento de custos/tempos cósmicos com jogadores
  reais; teste em aparelho Android real; APK/AAB (sem SDK neste ambiente);
  push/Google login/SMTP; servidor free dorme (primeira visita lenta).
- Nada de monetização real, Billing ou anúncios foi simulado como pronto.

### Evidências
- **274/274 testes** (`npm test`), incluindo 18 novos da Fase 14 cobrindo os
  15 itens pedidos: classificação/capacidades, megaprojeto
  etapas/cancelamento, engenharia gradual/confirmação, energia
  produção/perdas/falta proporcional, expansão limitada/distância,
  cadeias/conservação, automação com limites, diplomacia, governança,
  sociedade, eventos, painel/interface, save/migração/recuperação,
  multiplayer/idempotência/escrow/admin/backup v10/exclusão, desempenho.
- Desempenho medido localmente: simulação cósmica de **30 anos em ~200ms**
  (passo horário subdividido em ≤24h, agregado), painel cósmico ~1ms;
  sem NaN, estoque negativo ou ciclos impossíveis.
- Build single-file **978,6 KB**; capturas mobile 390×844 sem erros de
  console: `screenshots/fase14-mapa-cosmico-mobile.png`,
  `fase14-megaprojetos-mobile.png`, `fase14-energia-mobile.png`,
  `fase14-cooperacao-mobile.png` (PNGs não sobem pelo snapshot-push).
- Schema do servidor **v10 aditivo** (7 tabelas `cosmos_*` + backup);
  save continua v3 com campo aditivo `state.cosmos` e renormalização
  anti-adulteração testada.
- **Produção verificada em 14/12/2026** (commit `9dff576e`): `/health`
  1.9.0-beta + Postgres + schema v10, jogo e `/sobre` 200, `/api/world` 200,
  `/api/cosmos/map` 200 com sistemas fictícios rotulados; fluxo com conta
  descartável (cadastro → sync → overview → projeto coletivo criado e
  concluído com escrow → resolução + voto → conta excluída, overview 401
  depois). Resíduo declarado: o projeto concluído "Check Fase 14" e a
  resolução de verificação permanecem no histórico agregado (a conta foi
  excluída); nenhum dado foi reescrito para escondê-los.
