# City Empire — Fase 13: exploração espacial, colônias e civilização interplanetária (1.8.0-beta)

> **Regras da fase.** Exploração espacial é conteúdo tardio e progressivo
> (gating por era/ciência/investimento — nada espacial avançado no início),
> simulação agregada (nunca habitante/veículo individual), offline essencial
> dentro do teto de 8h, saves/progresso preservados, sem pay-to-win, sem
> destruir progresso, risco apenas administrativo (atraso/custo extra
> limitado — nunca perda punitiva, morte gráfica ou apagamento de colônia),
> eventos contextuais espaçados e equilibrados, custo R$ 0 (Render free +
> Neon free). Nada fingido: o que exigir servidor mostra erro honesto
> offline/sem login; civilizações simuladas continuam rotuladas.
>
> **Honestidade de partida (14/12/2026):** o jogo está no ar
> (https://city-empire-6o3n.onrender.com, 1.7.0-beta, 232 testes) com
> ~zero jogadores reais. Os sistemas multiplayer desta fase são reais no
> servidor e testados com contas descartáveis; nenhuma atividade é fingida.

---

## 1. Auditoria técnica (antes de implementar)

| Sistema existente | Onde | Reuso na Fase 13 / o que falta |
|---|---|---|
| 9 eras, ciência em 10 áreas (20 projetos, pontos gastos de verdade), megaprojetos (estação espacial civilizacional, infraestrutura interplanetária), 7 etapas espaciais lineares (`SPACE_STAGES`: rede de satélites → comércio interplanetário), estoques mundiais (`tech/alimentos/espacial`), mercado mundial com preço do recurso extraterrestre, história/linha do tempo, fatores derivados limitados (`world.derived`) | `src/core/world.js` | A Fase 13 **evolui** as etapas lineares para um programa administrável: etapas/megaprojetos concluídos viram conhecimento, satélites e estação iniciais (migração aditiva, nada removido). Pontos de ciência são o mesmo pool; `world.stocks.espacial/alimentos` são o estoque terrestre; benefícios orbitais entram nos fatores derivados com tetos; marcos vão para a mesma linha do tempo. |
| Centro Espacial + Plataforma de Satélites (catálogo Futurista, era 6, empregos/energia/manutenção reais), 3 missões espaciais clássicas com custo/duração/recompensa, `spaceResources`, conquistas por métrica, ledger, offline com teto 8h e eficiência, até 4 cidades | `src/data/buildings.js`, `src/core/sim.js` | Edifícios espaciais existentes são pré-requisito físico da agência; missões clássicas continuam e contam para contadores/conquistas; conquistas espaciais entram no mesmo sistema de métricas; tick espacial estrangulado (≥1h simulada) no mesmo `accrue` e no mesmo teto offline. |
| Assistente do prefeito determinístico, gestores, automação configurável com limites, economia com preços/dívida | `src/core/intel.js` | Dicas espaciais do assistente no painel (só recomenda, nunca decide sozinho); delegação/automação espacial com limites e histórico no mesmo espírito. |
| Mundo vivo autoritativo (6 civilizações simuladas, mercado de 6 commodities incl. `estrategicos`↔`world.stocks.espacial`, `getSaveStock/adjustSaveStock`), sociedade (marketplace com escrow, contratos, tratados), geopolítica (pactos, influência, mutex+transação+idempotência, débito da cidade sincronizada validada) | `server/world.mjs`, `server/society.mjs`, `server/geopolitics.mjs` | Cooperação espacial multiplayer segue **exatamente** o padrão da Fase 12: módulo novo `server/space.mjs`, débito só da cidade sincronizada validada, escrow registrado, idempotência com fingerprint, sem criação de moeda/estoque, recompensa = prestígio (não comprável). Comércio espacial entre impérios usa a commodity `estrategicos` já integrada ao marketplace mundial. |
| Save v3 aditivo (`state.world`, `state.intel`), migração que renormaliza, validação de save no servidor com tetos | `src/core/sim.js`, `server/validate.mjs` | `state.space` é campo aditivo novo no save v3 (sem bump de versão de save): save antigo ganha padrões; save adulterado é normalizado com tetos em toda leitura. |
| UI: Painel Global com abas + mapa SVG, painel Online com abas, build single-file por concatenação | `src/ui/app.js`, `src/ui/online-ui.js`, `tools/build.mjs` | Nova aba 🚀 Espaço no Painel Global (offline, mapa estelar SVG vertical) + aba 🚀 Coop. espacial no Online (servidor, erro honesto). Novo módulo `src/core/space.js` entra na concatenação do build. |

**Parciais/lacunas reais de partida:** espaço era uma escada linear de 7
etapas com custo único (sem agência, orçamento, destinos, colônias
administráveis, rotas, mineração com reserva, governança ou sociedade
extraterrestre); satélites eram um bônus fixo de logística; recurso
extraterrestre nascia por etapa concluída sem cadeia produtiva; não havia
cooperação espacial entre jogadores.

**Capacidade/limitações Android:** cliente é JS+Canvas 2D sem dependências,
single-file; simulação agregada por passo horário estrangulado
(O(colônias+rotas+missões), tetos rígidos: ≤8 colônias, ≤24 rotas,
≤6 missões simultâneas) — custo desprezível perto do `computeStats` das
cidades, medido em teste de desempenho. Sem Java/Android SDK neste
ambiente = **sem APK/AAB**; PWA instalável e `capacitor.config.json`
continuam prontos. Servidor free dorme quando ocioso (primeira chamada
pode demorar); instância única (mutex em processo, sem lock distribuído).

## 2. Arquitetura e plano de módulos

- **`src/core/space.js`** (novo, puro/determinístico, testável): catálogos
  orientados a dados (8 destinos, 6 instalações da agência, 8 tipos
  orbitais, 10 tecnologias espaciais, 8 tipos de missão, eventos),
  `ensureSpace` (normalização/migração aditiva), ações do jogador
  (agência/orçamento/prioridade/investimento privado, instalações,
  satélites, missões, tecnologias, fundação e gestão de colônias, rotas,
  mineração, contratos, governança, delegação, eventos, comércio
  interplanetário), `spaceEmpireTick`/`spaceOffline`/`spaceStepHours`
  (passo horário agregado), `spacePanel` (visão p/ UI + dicas do
  assistente) e fatores derivados limitados.
- **Integrações mínimas no existente:** `sim.js` chama o tick/offline
  espacial e expõe métricas de conquistas espaciais; `world.js` soma os
  fatores orbitais (limitados) em `refreshWorldDerived` lendo `state.space`
  sem import novo; conquistas novas em `buildings.js` (mesmo sistema).
- **`server/space.mjs`** (novo): cooperação autoritativa — projetos
  conjuntos (ciência, estação compartilhada, colonização coletiva,
  competição científica), contribuições com escrow, acordos de
  exploração/parceria/comércio, comércio espacial direto entre impérios
  com escrow, prestígio espacial e ranking opt-in, mapa público agregado,
  admin auditado, `cleanupUser`. Migração **v9 apenas aditiva**
  (`space_*`), backup inclui as tabelas.
- **UI:** aba 🚀 Espaço no Painel Global (mapa estelar SVG, agência,
  missões, colônias, economia/rotas, governança, conquistas) e aba
  🚀 Coop. espacial no painel Online.
- **Economia/conservação:** estoques só se movem entre Terra
  (`world.stocks.*`, `stock.goods`), colônias e rotas; mineração extrai de
  reserva finita que esgota gradualmente; processamento converte com
  perda; taxas/impostos são transferência colônia→tesouro ou sumidouro
  transparente; receita externa (serviços orbitais/contratos) é limitada
  e registrada no ledger. Nenhuma operação duplica recurso (testado).

## 3. Entrega

### 3.1 Implementado / parcial / pendente

**Implementado e testado (cliente offline determinístico):**
1. **Programa administrável** — agência fundável (gated), orçamento/dia
   configurável, investimento privado 0–60% com trade-off de satisfação,
   5 prioridades, 6 instalações com níveis 0–5 (pesquisa, lançamento,
   monitoramento, comunicação, controle de missões, laboratórios),
   funcionários agregados, manutenção real e financiamento parcial quando
   o tesouro não cobre (eficácia reduzida, nunca negativo).
2. **Exploração progressiva** — 8 destinos (órbita, Lua, Marte, asteroides,
   Ceres, Europa, Titã, Sistema Auriga tardio) com recursos/ambiente/
   potencial/dificuldade/infraestrutura/ciência; 5 tipos de missão com
   custo/duração/requisitos/recompensas e risco administrativo limitado
   (atraso ou custo extra ≤15%, determinístico; missão nunca falha).
3. **Orbital** — 8 tipos (comunicação, meteorológico, científico,
   navegação, observação, estação, plataforma de pesquisa, rede
   interplanetária) com receita/ciência e fatores limitados aplicados a
   comércio/pesquisa/satisfação/ambiente nos derivados do mundo.
4. **Colônias administráveis** — fundação gated (exploração + tecnologia +
   investimento + suprimentos reais), população/habitação/energia/água/
   alimentos/medicina/pesquisa/administração, economia própria com caixa e
   lucro/dia, necessidades/satisfação, evolução base→posto→vila→cidade
   extraterrestre, escassez = crise administrável + migração de retorno.
5. **Infraestrutura interplanetária** — estações/porto orbital, rotas com
   distância/custo/capacidade, passageiros/carga/suprimentos/comunicação,
   gargalo visível, automação opcional por rota e delegada com limites.
6. **Mineração extraterrestre** — reservas finitas por destino que esgotam
   gradualmente, processamento 2:1 com perda, armazenamento, transporte e
   comércio; regulação afeta ritmo/satisfação.
7. **Economia interplanetária** — comércio colônias↔Terra e entre colônias
   integrado ao estoque mundial (10 processados = 1 recurso
   extraterrestre, mesma commodity do marketplace), contratos com 3
   empresas abstratas, investimento privado, imposto espacial com
   transferência ao tesouro, manutenção, rentabilidade por colônia/rota,
   5 especializações, gestão centralizada ou delegada com limite/histórico.
   Conservação de estoques testada (sem duplicação).
8. **Árvore tecnológica espacial** — 10 tecnologias (propulsão, energia
   eficiente, habitats, reciclagem, agricultura controlada, automação,
   robótica, comunicação avançada, construção extraterrestre, IA de
   missões) no mesmo pool de pontos da ciência existente, com
   desbloqueios e redução progressiva de custos.
9. **Governança interplanetária** — centralização×autonomia (global e por
   colônia), governos locais via autonomia, regulação de mineração,
   distribuição, imposto/contribuições, relações entre colônias via rotas,
   consequências econômicas/políticas/sociais medidas na simulação.
10. **Sociedade extraterrestre agregada** — satisfação, saúde, educação,
    cultura, qualidade de vida, desigualdade, migração entre planetas
    (rotas de passageiros e retorno), crescimento ligado a
    satisfação/moradia; perfis/profissões representados de forma agregada
    por especialização e funcionários (nunca indivíduo simulado).
11. **Eventos espaciais** — 9 eventos contextuais espaçados (cooldown de
    10 dias + sorteio determinístico): falha, escassez, comunicação,
    logística, descoberta, oportunidade, tempestade solar, evacuação
    temporária abstrata e crise colonial, sempre com alternativas/custos.
12. **Mapa estelar/interface vertical** — SVG com destinos, colônias,
    estações, rotas (gargalo em vermelho), recursos/economia/população,
    missões e relatórios científicos; alterna cidade/global/espacial.
13. **Conquistas espaciais** — 9 conquistas (primeiro satélite/missão/Lua/
    colônia/rota/estação/mineração/economia interplanetária/civilização
    multiplanetária) no sistema existente + prestígio espacial.
14. **Integração** — economia global, ciência, construção (Centro
    Espacial/Plataforma), população, mercado mundial, história/linha do
    tempo, ledger, save, offline no teto de 8h, dicas do assistente do
    prefeito no painel (só recomenda) e migração do legado espacial.

**Implementado e testado (servidor autoritativo):** cooperação espacial
multiplayer — projetos científicos conjuntos, estações compartilhadas,
colonização coletiva e competições científicas com escrow, fatias e
prestígio proporcional; acordos de exploração/parceria/comércio/ciência
entre jogadores e com civilizações simuladas rotuladas; comércio espacial
direto entre impérios com escrow e taxa transparente de 2%; ranking de
prestígio opt-in; mapa público agregado; admin auditado; exclusão de
conta devolve escrow. Validação autoritativa + idempotência com
fingerprint + mutex/transação, no padrão das Fases 11/12.

**Parcial (declarado):** colonização coletiva é projeto conjunto com
fatias/prestígio — a colônia compartilhada jogável no mapa estelar local
ainda não existe; comércio entre impérios é por ofertas diretas com
escrow + marketplace da Fase 11 — rotas comerciais automáticas entre
impérios ainda não existem. Ambos aparecem como `planned` na API/UI.

**Pendente (fora da fase, sem fingir):** playtest do Joao e teste em
Android real; APK/AAB (sem Java/Android SDK neste ambiente); balanceamento
fino com jogadores reais (~zero hoje).

### 3.2 Arquitetura e dados

- Cliente: `src/core/space.js` (puro/determinístico), estado aditivo
  `state.space` no save v3 (sem bump), tick horário estrangulado no
  `accrue`, offline no mesmo teto/eficiência, fatores orbitais limitados
  somados em `world.derived`, métricas de conquistas em `sim.js`, UI em
  `src/ui/app.js` (aba 🚀 Espaço) e build single-file atualizado.
- Servidor: `server/space.mjs` + migração **v9 apenas aditiva**
  (`space_settings/profiles/projects/contributions/agreements/trades/
  history`), backup lógico inclui `space_*`, delegação no `app.mjs`,
  `cleanupUser` na exclusão de conta, UI em `src/ui/online-ui.js`
  (aba 🚀 Coop. espacial, erro honesto offline/sem login/servidor antigo).
- Tetos rígidos: ≤8 colônias, ≤24 rotas, ≤6 missões simultâneas,
  ≤40 ativos orbitais/tipo, instalações nível ≤5 — simulação agregada
  O(colônias+rotas+missões) por passo horário subdividido em ≤24h.

### 3.3 Evidências (testes e desempenho reais)

- Suíte completa: **256/256 testes** (232 anteriores + 24 novos em
  `tests/phase13.test.mjs` cobrindo os 18 itens: programa, desbloqueio,
  missões, orbital, fundação/crescimento, produção/consumo,
  mineração/transporte, comércio, integração sem duplicação, governança,
  sociedade, eventos, conquistas, multiplayer, save/migração/recuperação,
  offline, desempenho, simulação longa e gating inicial).
- Desempenho medido no teste: tick com megacidade (200 edifícios) +
  3 colônias/rotas ≈ **10ms**; painel/mapa estelar ≈ **0,2ms**;
  simulação longa multiplanetária de 3 anos ≈ **16ms** sem NaN, sem
  estoques negativos e sem ciclos impossíveis; overview do servidor
  ≈ **4ms** local.
- Screenshots mobile 390×844 sem erros de console:
  `screenshots/fase13-mapa-estelar-mobile.png`,
  `fase13-colonias-mobile.png`, `fase13-missoes-mobile.png`,
  `fase13-cooperacao-mobile.png` (ferramenta `tools/screenshot-phase13.mjs`).
- Build single-file: `city-empire.html`/`index.html` ≈ 851 KB.

### 3.4 Problemas encontrados e corrigidos durante a fase

- Sonda à Lua exigia habitats (tecnologia de colônia): gating separado
  missão × colônia; só destinos profundos (distância ≥10) exigem
  tecnologia até para missão.
- Passo de simulação longa em salto único distorcia impostos/satisfação:
  passo espacial subdivide internamente em ≤24h (mesmo modelo do tick).
- Conquistas novas sem tradução EN/ES quebraram teste da Fase 4:
  traduções adicionadas.
- Captura visual com `?demo` ignorava o save semeado: ferramenta passou
  a carregar o save de demonstração real do localStorage.

### 3.5 Limitações honestas

- ~Zero jogadores reais: cooperação testada com contas descartáveis;
  balanceamento espacial é por simulação automatizada, não playtest.
- Colônias iniciais são investimento (lucro local pode ser negativo no
  começo; retorno vem de comércio/impostos/ciência/prestígio).
- Servidor free dorme quando ocioso; instância única (mutex em processo).
- Textos novos da aba Espaço em PT-BR (conquistas traduzidas EN/ES).
- **Android:** sem Java/Android SDK neste ambiente = **sem APK/AAB**;
  PWA instalável e `capacitor.config.json` prontos. Recomendação: gerar
  AAB via Capacitor numa máquina com Android Studio, testar em aparelho
  real (toque, desempenho em celular de entrada) e só então Play Console.

### 3.6 Publicação e verificação em produção

Publicado em 14/12/2026: commit `e80a32b` em `JoaoDaniel-eng/City-empire`
(main), deploy automático no Render (free) verificado em produção:
`/health` 200 com **1.8.0-beta** e **schemaVersion 9** (migração v9
aplicada no Neon), jogo 200 contendo o mapa estelar, `/sobre` 200,
`/api/world` 200, `/api/version` com `spaceCooperation: true` e
`/api/space/map` 200 com 8 destinos. Fluxo autenticado com conta
descartável em produção: registro, sincronização de cidade,
`/api/space/overview` (8 destinos, 2 itens `planned` declarados),
projeto científico conjunto criado e **concluído** com contribuição em
escrow, acordo de exploração com civilização simulada rotulada ativo e
exclusão da conta descartável confirmada. Resíduo declarado: duas contas
descartáveis de tentativas de verificação anteriores (e-mails
`fase13-check-*@example.com`, sem registro do carimbo exato) e o projeto
concluído "Check Fase 13" no histórico agregado de cooperação.
