# City Empire — Fase 9: civilizações, eras e mundo (1.4.0-beta)

> **Regras da fase.** Desenvolvimento modular, jogo executável sempre, saves
> preservados com migração testada (campos aditivos no save v3), simulação
> agregada por intervalos (nunca habitante a habitante), tudo offline e
> determinístico sem serviço externo, custo R$ 0. Civilizações NPC são
> **simuladas e rotuladas como simuladas** — nunca jogadores reais.
> Diferenças entre civilizações são funcionais/visuais **sem vantagem
> injusta** (mesmas regras-base, mesmos tetos). Guerras só comerciais/
> abstratas: **nenhuma cidade é destruída e nenhum progresso é roubado**.

Estado na abertura da fase (14/12/2026): 1.3.0-beta no ar
(https://city-empire-6o3n.onrender.com, Render free + Neon free), repositório
público `JoaoDaniel-eng/City-empire`, **144 testes** (a suíte completa roda
em paralelo e o teste de desempenho da Fase 8 é sensível à CPU
compartilhada deste ambiente — 9,5 ms medidos contra o teto de 8 ms numa
execução; isolado, `tests/phase8.test.mjs` passa 21/21).

---

## 1. Relatório técnico inicial

Fontes lidas: `docs/GDD.md` (§5 economia/população, §9 tecnologia — "tecnologias
desbloqueadas principalmente por níveis e progressão, sem depender de uma
árvore geral obrigatória de pesquisa", §11 prestígio/megaprojetos/registros
históricos, §12 social sem destruir cidades, §15 offline, §18 regras),
`docs/STATUS.md`, `docs/FASE8.md`, `src/core/sim.js` (1.706 linhas),
`src/core/intel.js` (1.548), `src/data/buildings.js`, `src/ui/app.js`,
`src/ui/render.js`, `server/app.mjs`/`validate.mjs`, `tests/`,
`tools/build.mjs`.

### 1.1 O que já existe e serve de base

| Sistema existente | Onde | Como a Fase 9 reaproveita |
|---|---|---|
| 5 cidades concorrentes simuladas rotuladas (moradia/empregos/energia limitam população, impostos, salários, manutenção, investimento do excedente, ofertas, acordos +2% demanda, ranking local) | `intel.js` `evolveCompetitors`/`competitorRanking` | São a base das civilizações NPC: ganham identidade, história, valores, tecnologia, geografia e relações entre si **sem mudar as regras-base** (sem vantagem artificial). Oferta/acordo da Fase 8 continuam valendo. |
| Era futurista (7 edifícios: Centro de IA, Fábrica Robótica, Lab. Bio, Usina de Fusão, Torre Telecom, Centro Espacial, Plataforma de Satélites; `aiBoost`/`automation`/`satellite`) | `buildings.js` + `computeStats.tech` | Catálogo reaproveitado como desbloqueio das eras digital→interplanetária. Quem já construiu entra na era correspondente na migração (nada é removido/bloqueado retroativamente). |
| Programa espacial (3 missões com custo/tempo/recompensa, `spaceResources`) | `sim.js` `startSpaceMission` | Missões legadas preservadas; o programa expandido (satélites→colônias) é uma trilha nova gated por era/ciência/infraestrutura, alimentando os mesmos recursos extraterrestres. |
| Império de até 4 cidades (snapshots, tesouro compartilhado, comércio interno com preço por escassez, cenários, dificuldade, políticas, temas, especializações) | `sim.js` Fase 5.1 | Civilização do jogador é do império (não por cidade); megaprojetos recebem contribuição das cidades; comércio interno vira a base do mercado internacional. |
| População em 9 grupos (classe × idade, satisfação/renda próprias, migração agregada) | `intel.js` | Base do IDH (desigualdade entre classes, mobilidade) e da cultura — sempre agregado. |
| Economia coerente (índice de preços oferta×demanda, consumo, dívida municipal limitada, demanda externa) | `intel.js` | Base do mercado mundial: preços internacionais por oferta/demanda global, câmbio transparente, importação/exportação com os mesmos tetos. |
| Personagens (8, com objetivo/interesses/reações contextuais) e eventos contextuais por gatilho real | `intel.js` | Kenji (representante internacional) e Otto (cientista) reagem a diplomacia/ciência; crises internacionais seguem o padrão de gatilho real com cooldown. |
| Políticas (imposto/incentivo com trade-offs, simulador antes/depois, histórico) | `sim.js` + `intel.js` | Políticas sociais/ambientais/culturais novas entram no mesmo padrão de trade-off e registro. |
| Necessidades (10, com fonte real), ambiente (poluição × verde), satisfação→migração/produtividade | `computeStats` | Componentes do IDH e do meio ambiente global saem daqui; efeitos novos entram como fatores limitados e neutros em cidade pequena (padrão da Fase 8). |
| Histórico/transparência (ledger, `intel.history`, antes/depois) | `sim.js`/`intel.js` | A linha do tempo histórica é gerada **só de eventos reais** registrados (fundação, construções grandes, crises, tratados, eras…), com filtros. |
| Tick estrangulado (automação ≥5 min, reações ≥30 min, concorrentes ≥60 min sim.) e offline com teto de 8h | `intelEmpireTick`/`intelOffline` | O mundo da Fase 9 evolui no mesmo ritmo (passo horário agregado), dentro do teto offline, com resumo. Nada por quadro. |
| Servidor: rankings validados (nível/população/desenvolvimento/economia/conquistas), eventos do servidor, alianças/marketplace/ligas/diplomacia entre jogadores | `server/app.mjs` | Interação entre jogadores reais só pelo que já existe e é seguro (rankings/eventos); cooperação nova só se couber sem risco — senão, documentado como planejado. |
| Temas visuais por cidade (clássico/colonial/moderno/verde/futurista + cosméticos de fidelidade) | `CITY_THEMES` + `render.js` | Identidade visual das eras é uma camada gradual sobre o tema escolhido; tema clássico continua disponível. |

### 1.2 Arquitetura de civilizações e divisão modular

- **Novo módulo puro** `src/core/world.js` (sem DOM/rede), incluído no build
  do arquivo único logo após `src/core/intel.js`. Import circular controlado
  sim↔world e intel↔world: só chamadas em tempo de execução (mesmo padrão
  da Fase 8).
- **Estado aditivo no save v3**: `state.world` (identidade civilizacional,
  era, cultura, ciência, diplomacia, mercado, ambiente global, megaprojetos,
  espaço expandido, história, modo/objetivos, relógios do tick). Save
  antigo ganha padrões na migração — com a era inferida do que já foi
  construído (grandfather); save adulterado é normalizado com tetos;
  cliente antigo ignora os campos. Nenhum campo existente muda de sentido.
- **Ganchos mínimos na simulação estável**:
  - `computeStats` aplica fatores limitados e cacheados de
    cultura/IDH/ambiente/diplomacia/ciência (leitura O(1) de
    `state.world.derived`, recalculado no passo horário e nas ações —
    nunca por quadro; neutros com população < 30, como na Fase 8).
  - `placeBuilding`/`isUnlocked` consultam o gate de era/ciência do
    catálogo futurista (leitura O(1)); `ignoreUnlock` continua furando
    (demo/testes), e edifício já construído nunca é afetado.
  - `accrue` roda o passo do mundo estrangulado (≥60 min simulados,
    reaproveitando o ritmo dos concorrentes); `applyOffline` evolui o
    mundo dentro do teto de 8h e devolve linhas de resumo.
  - Fundação de cidade, crise resolvida, política, tratado, era, projeto
    científico, megaprojeto e missão espacial registram eventos reais na
    linha do tempo (ganchos pontuais, sem custo por tick).
- **Civilizações NPC**: as 5 cidades simuladas da Fase 8 + 1 nova (6 no
  total, dentro da faixa 5–7 pedida) ganham identidade completa e evoluem
  sob as **mesmas regras-base** (moradia/empregos limitam população,
  impostos/salários/manutenção, investimento só do excedente, crises
  contextuais com os mesmos tetos). Tecnologia/cultura/ambiente delas
  derivam dos mesmos indicadores agregados — nenhum multiplicador escondido
  a favor ou contra. Relações entre NPCs (alianças/disputas comerciais
  abstratas) evoluem por afinidade de valores/especialização.
- **Eras**: 9 eras (industrial avançada → futurista avançada). Transição
  por condições combinadas (econômicas + científicas + sociais +
  tecnológicas), **nunca só por tempo**; cerimônia/registro na linha do
  tempo; desbloqueios reais por era (catálogo futurista, diplomacia,
  mercado, megaprojetos, espaço, temas visuais).
- **UI**: Painel Global 🌍 (HUD, Prefeitura e Relatórios) com abas mobile —
  Resumo (mapa mundial estilizado em SVG + indicadores), Civilizações,
  Eras & Ciência, Cultura & Sociedade, Diplomacia, Mercado Mundial,
  Ambiente, Megaprojetos & Espaço, História (linha do tempo com filtros).
  Resumo primeiro; PT-BR no corpo dinâmico (padrão atual), título/subtítulo
  com chaves i18n PT/EN/ES.
- **Servidor**: sem mudança de schema; só a versão sobe para 1.4.0-beta
  (cliente, servidor, PWA). A validação de save existente aceita os campos
  aditivos; rankings/eventos existentes são reaproveitados.

### 1.3 Entregas menores integradas (ordem de implementação)

1. Núcleo `world.js`: estado/migração, identidade civilizacional, eras +
   condições, história (eventos reais), fatores limitados em `computeStats`.
2. Cultura + IDH + ambiente global (indicadores, investimentos, políticas).
3. Ciência (áreas, pontos, projetos com desbloqueio) + gate do catálogo.
4. Civilizações NPC completas + diplomacia (tratados, aliança, organização,
   sanções/disputas abstratas, intercâmbio).
5. Economia mundial (mercados, câmbio, import/export, blocos, crises,
   investimento estrangeiro) sobre o comércio interno existente.
6. Megaprojetos por etapas + exploração espacial expandida gated.
7. Identidade visual das eras + modos/objetivos/legado.
8. Painel Global (mapa SVG + abas), testes, screenshots, publicação.

## 2. Entrega: os 17 itens (implementado testado × planejado)

### Implementado e testado (21 testes novos em `tests/phase9.test.mjs`)

1. **Civilizações** — sua civilização tem identidade configurável (nome,
   2 valores, estrutura política, especialização econômica, tradição,
   arquitetura/tema, idioma e nome da moeda) com efeitos pequenos e
   trade-offs somados com tetos. **6 civilizações NPC simuladas e
   rotuladas** (Confederação Ferrífera, Liga dos Portos Claros, Reino do
   Vale Verde, Tecnocracia de Nova Técnica, Principado Alto da Serra e
   Confederação das Ilhas Livres), cada uma com história resumida, valores,
   especialização, tecnologia, cultura, IDH, ambiente, era, geografia,
   moeda e relações próprias — inclusive alianças e guerras comerciais
   abstratas **entre elas**. Evoluem sob as mesmas regras-base do jogador
   (moradia/empregos limitam população, impostos/salários/manutenção,
   investimento só do excedente, crises contextuais com os mesmos tetos):
   **sem vantagem artificial** (testado).
2. **Eras históricas (9)** — industrial avançada → moderna → digital →
   automação → IA → biotecnológica → exploração espacial → interplanetária
   → futurista avançada. Transição por condições combinadas
   econômicas/científicas/sociais/tecnológicas, **nunca só por tempo**
   (testado com 30 dias simulados sem condições), com cerimônia do jogador
   no Painel Global e registro na história. Desbloqueios reais por era
   reaproveitando o catálogo futurista (Telecom na Digital, Robótica na
   Automação, Centro de IA na Era da IA, Bio na Biotecnológica, Centro
   Espacial/Satélites na Exploração Espacial, Fusão na Interplanetária);
   quem já construiu entra na era correspondente na migração.
3. **Cultura e identidade** — 11 áreas (artes, música, arquitetura,
   literatura, gastronomia, esportes, festividades, educação, tradições,
   patrimônio, turismo cultural) derivadas de prédios reais + investimento
   com decaimento; até 2 focos culturais escolhíveis com trade-offs
   afetando satisfação, turismo, pesquisa, manutenção e identidade.
4. **História dinâmica** — linha do tempo navegável com filtros por 16
   tipos e arquivo persistente (até 300 eventos) gerados **somente de
   eventos reais**: fundação de cidades, grandes construções, crises,
   descobertas, guerras comerciais abstratas, tratados, reformas de
   política, conquistas tecnológicas, mudanças de era, diplomacia,
   mercado, ambiente, megaprojetos, espaço, cultura, objetivos e
   identidade. Save antigo semeia só o que já existia de verdade
   (fundações, grandes construções com data, acordos ativos).
5. **Ciência e inovação** — 10 áreas (engenharia, medicina, IA, robótica,
   energia, biotecnologia, nanotecnologia, computação, materiais, espaço)
   e 20 projetos com custo em pontos + moedas, era mínima, pré-requisito e
   tempo de execução. Pontos nascem de escolas/universidade/laboratórios/
   população. Projetos desbloqueiam construções futuristas, política de
   saúde universal, megaprojetos e etapas espaciais (conforme o GDD §9, a
   árvore não trava o básico).
6. **Diplomacia global** — relação −100…100 com cada civilização simulada,
   embaixada, tratados comercial/científico/ambiental negociados por
   regras transparentes (relação + afinidade de valores + oferta, sem
   sorteio escondido), aliança, Liga das Civilizações (organização
   internacional com resoluções votadas), sanções abstratas, disputas
   territoriais abstratas **sem perda de cidade**, intercâmbio cultural —
   afetando comércio (preço/demanda), tecnologia (pesquisa) e ambiente.
7. **Economia mundial** — 5 mercados internacionais (matéria-prima,
   produtos, alimentos, tecnologia ⭐ e recursos extraterrestres ⭐) com
   preços por oferta × demanda global e limites rígidos; câmbio
   transparente por civilização (fórmula exibida, moeda forte paga mais);
   importação/exportação reais movendo estoque e moedas; tratados/blocos
   com desconto; 3 blocos econômicos; crises internacionais contextuais
   (climática, recessão, energia, sanitária) com gatilho real e cooldown;
   investimento estrangeiro com dividendo e prazo claros. Solo/offline
   nunca é impedido de se desenvolver.
8. **Desenvolvimento social** — IDH composto de 10 componentes
   (educação, saúde, igualdade entre classes, mobilidade social, qualidade
   de vida, segurança, habitação, cultura, emprego, expectativa de vida),
   todos com fonte real; 6 políticas sociais com trade-offs afetando
   componentes, manutenção e impostos.
9. **Meio ambiente global** — clima, biodiversidade, recursos naturais,
   poluição acumulada, preservação, renováveis, desmatamento/
   reflorestamento, água, sustentabilidade e recuperação de ecossistemas,
   com consequências de curto e longo prazo compartilhadas com as
   civilizações simuladas; postura ambiental e investimentos de
   recuperação.
10. **Megaprojetos** — 7 de longo prazo (transporte continental, centro
    científico internacional, complexo energético, rede global de
    comunicação, recuperação ambiental, estação espacial, infraestrutura
    interplanetária), 3 etapas cada, custo alto em moedas + materiais,
    requisitos de era/ciência, contribuição das suas cidades e cooperação
    diplomática opcional (−20%, nunca obrigatória), benefícios permanentes
    equilibrados.
11. **Exploração espacial expandida e tardia** — 7 etapas (rede de
    satélites → estação orbital → base lunar → bases planetárias →
    mineração espacial → colônias → transporte/comércio interplanetário),
    gated por era (≥ exploração espacial), ciência, base espacial e
    investimento elevado, em sequência; nada no início; recursos
    extraterrestres entram no estoque e no mercado mundial. Missões
    espaciais clássicas preservadas.
12. **Identidade visual das eras** — paleta gradual por era (céu, gramado,
    janelas; estrelas e satélite na era espacial) preservando o cartoon
    moderno, com opção de tema clássico no Painel Global.
13. **Modos de simulação/objetivos** — 8 modos (equilibrada, potência
    econômica, científica, sustentável, expansão, cultural, desafio
    histórico e personalizada com focos escolhíveis), objetivos e pontos
    de legado sem fragmentar o jogo e sem apagar progresso ao trocar.
14. **Painel Global** — 🌍 no HUD, Prefeitura e Relatórios; mapa mundial
    estilizado em SVG com civilizações e relações; 9 abas mobile com
    resumo primeiro (Resumo, Civilizações, Eras & Ciência, Cultura & IDH,
    Diplomacia, Mercado, Ambiente, Projetos & Espaço, História) com
    indicadores econômicos/sociais/científicos/ambientais, histórico
    mundial, projetos internacionais e evolução tecnológica.
15. **Interação entre jogadores** — só o que a infraestrutura real permite:
    rankings de desenvolvimento e eventos mundiais do servidor existente
    (painel 🌐 Online, opcional). Cooperação diplomática entre jogadores
    reais está **planejada, não fingida**: o backend atual não tem
    negociação segura entre contas (ver Limitações).
16. **Testes** — suíte completa **165/165** em execução sequencial
    (144 anteriores + 21 da Fase 9): era por condições e não por tempo,
    cultura/IDH, ciência desbloqueando, diplomacia afetando comércio,
    câmbio/import-export, ambiente de longo prazo, megaprojeto por etapas,
    espaço gated, história só de eventos reais, NPCs sem vantagem
    artificial, migração de save, simulação longa multi-era (180 dias)
    sem ciclos impossíveis, desempenho de tick em megacidade e do Painel
    Global. Em execução paralela (`npm test`), o teste de desempenho da
    Fase 8 pode falhar neste ambiente de CPU compartilhada (10,0 ms contra
    o teto de 8 ms) — comportamento já presente na baseline pré-Fase 9;
    isolado/sequencial ele passa.
17. **Publicação** — build single-file, snapshot-push para o repositório
    público, deploy acompanhado e produção verificada (`/health`
    1.4.0-beta, jogo e `/sobre`). Ver seção 3 para os números reais.

### Planejado / não implementado (com motivo)

- **Cooperação diplomática entre jogadores reais** — exige negociação
  segura entre contas no backend (propostas, aceite, anti-fraude,
  moderação). O servidor atual tem rankings/eventos/alianças/marketplace,
  mas não esse fluxo; documentado como planejado em vez de fingido.
- **Tradução EN/ES do corpo do Painel Global** — título/subtítulo/entrada
  têm chaves i18n PT/EN/ES; o corpo dinâmico segue o padrão atual dos
  painéis dinâmicos (PT-BR), frente de i18n já registrada.
- **Civilizações NPC com mapa/edifícios individuais** — modelo agregado
  por desempenho Android; regras fundamentais iguais, sem fingir jogador
  real.
- **Playtest humano e aparelho Android real** — seguem pendentes do Joao;
  balanceamento da Fase 9 é por simulação automatizada.

## 3. Resultado da fase (números reais medidos)

- **Testes: 165/165** sequencial (144 + 21 novos). Simulação longa de 180
  dias com império rico: ciência e eras avançam juntas sem ciclo
  impossível, preços/ambiente/NPCs sempre dentro dos limites.
- **Desempenho** (neste ambiente, Node 24): tick com **220 prédios =
  ~2,0 ms/tick** (passo do mundo estrangulado a cada ≥60 min simulados,
  fatores cacheados O(1) em `computeStats`); **Painel Global ~1,1 ms**
  sob demanda. Bem abaixo do quadro de 16 ms.
- **Arquivo único**: `city-empire.html` gerado pelo build (ver tamanho no
  STATUS), continua jogável offline sem internet.
- **Verificação visual mobile** 390×844 headless, sem erros de console:
  `screenshots/fase9-painel-global-mobile.png` (mapa SVG + resumo),
  `screenshots/fase9-eras-ciencia-mobile.png`,
  `screenshots/fase9-linha-do-tempo-mobile.png` e
  `screenshots/fase9-mapa-era-espacial-mobile.png` (paleta da era).
  Ferramenta: `tools/screenshot-phase9.mjs`.
- **Problemas encontrados e corrigidos na fase**: cidade vazia inflava
  IDH/educação (cobertura 100 sem população — agora limitada); pesquisa
  nascia sem estrutura (agora exige prédios/população); durações de
  projetos somavam ~48 dias (rebalanceadas pela metade); `ensureWorld`
  normalizava a cada tick (caminho rápido com marca limpa na migração,
  save adulterado continua validado); HUD quebrava linha com o novo botão
  🌍 (botões menores + nome da cidade com ellipsis); rótulo do jogador
  sobrepunha vizinhos no mapa SVG.
- **Limitações honestas**: era final exige império grande (população
  3.000, 16 projetos, 2 megaprojetos) — é endgame de longo prazo, como o
  GDD pede; NPCs são agregados (sem mapa próprio); crises internacionais
  são contextuais e abstratas; sem playtest humano nem aparelho real.
- **Próxima evolução recomendada**: playtest do Joao focado no ritmo das
  eras/ciência e na clareza do Painel Global; depois, com retorno real,
  balancear custos de projetos/megaprojetos e fechar EN/ES dos painéis.

