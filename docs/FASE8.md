# City Empire — Fase 8: inteligência determinística offline (1.3.0-beta)

> **Regra principal da fase.** Toda a "IA" desta fase é **determinística,
> baseada em regras, 100% offline no cliente, com custo R$ 0**: nenhum serviço
> externo de IA, nenhuma chamada de rede, nenhuma chave de API. O assistente
> **nunca** executa decisão importante sozinho, **nunca** gasta gemas, **nunca**
> faz transação financeira real e não remove nenhum controle do jogador.
> Aleatoriedade nova: nenhuma sem justificativa — gatilhos vêm do estado real
> da cidade (os sorteios antigos de gestores/crises/narrativa, já existentes e
> com RNG injetável, foram preservados como estavam).

Estado na abertura da fase (14/12/2026): 1.2.0-beta no ar
(https://city-empire-6o3n.onrender.com, Render free Virgínia + Neon free),
repositório público, **123/123 testes** verdes (medido nesta fase antes de
qualquer mudança), arquivo único de 351.710 bytes.

---

## 1. Auditoria da inteligência existente (antes da Fase 8)

Fontes lidas: `docs/GDD.md` (§5 economia/população, §8 serviços/administração,
§9 tecnologia, §15 offline, §18 regras), `docs/STATUS.md`, `docs/FASE7.md`,
`src/core/sim.js` (1.669 linhas), `src/data/buildings.js`, `src/data/i18n.js`,
`src/ui/app.js`, `src/ui/render.js`, `server/validate.mjs`, `tests/`,
`tools/build.mjs`.

### 1.1 O que já existia

| Sistema | Onde | Como "decide" hoje | Limite |
|---|---|---|---|
| Crises (4) | `CRISES` + `maybeTriggerCrisis` | Sorteio raro (25%/h, cooldown 2h, pop ≥ 30), 2 opções com custo/efeito | Gatilho **não** olha o estado: falta de energia pode cair em cidade com energia sobrando |
| Políticas | `POLICIES` + `setPolicy` | Imposto baixo/normal/alto e incentivo setorial com trade-offs reais em `computeStats` | Sem simulação prévia, sem antes/depois, sem histórico |
| Personagens Marta/Rui/Lia/Otto | `CHARACTERS` + `NARRATIVE_EVENTS` (4) | Evento sorteado (pop ≥ 50, cooldown 6h), relação numérica persistida em `empire.characters` | Sem objetivos/interesses/histórico próprio, sem reação ao estado, só 4 eventos fixos |
| Comércio dinâmico | `internalPrice` + rotas | Preço por escassez do estoque total do império (0,6×–1,8×), logística+taxa de 5% | Só entre cidades do jogador; sem demanda externa, sem índice de preços da cidade |
| Gestores | `MANAGER_TEMPLATES` + bônus | Bônus por categoria/região/função quando atribuído; XP/estrelas/fragmentos | Gestor ocioso não avisa; atribuição é manual e sem sugestão |
| Satisfação/necessidades | `computeStats` | 10 necessidades com fonte real, satisfação → migração/produtividade | População agregada única: classes só como contagem por moradia, sem satisfação própria nem faixa etária/renda |
| Eventos locais | `LOCAL_EVENTS` por mês | Etapas por métrica, fichas, colecionável | Calendário fixo, sem contexto da cidade |
| Cadeia/logística | `simulateChainAndFinance` | Matéria-prima → processamento → produtos → comércio, teto de estoque e orçamento logístico reais | Sem diagnóstico: o jogador não sabe **qual** gargalo trava a cadeia |
| Economia | `computeStats.finance` | Impostos (pop + comércio), salários, manutenção, piso de tesouro em 0 com déficit registrado | Desemprego não afeta consumo/arrecadação; sem preços/inflação; sem dívida/empréstimo |
| Regiões/afinidade | `REGIONS` | +25% na categoria certa, cobertura de serviço por região calculada | Nenhuma ajuda de posicionamento; cobertura por região não aparece na UI |
| Offline | `applyOffline` | Teto 8h, eficiência 50%, anti-relógio (`maxSeen`), sem duplicar | Mundo externo não evolui; resumo é só moedas |
| Era futurista | `centro_ia` etc. | `aiBoost`/`automation`/`satellite` como multiplicadores | "IA" era só bônus numérico, sem análise nem recomendação |

### 1.2 Custo computacional medido (antes)

Medido nesta fase, neste ambiente (Node 24), cidade de 200 edifícios prontos
em grade 16×16, 200 ticks de 1 minuto simulado via `accrue()`:

- **Tick completo (`accrue`, cidade ativa + império + rotas + narrativa):
  ~1,49 ms/tick** (histórico registrado nas Fases 2–5: ~0,7–0,9 ms; a
  diferença é o tick do império/narrativa das fases seguintes e a máquina).
- **`computeStats` isolado: ~0,70 ms** com 200 edifícios.
- Orçamento de quadro: 16 ms. Há folga de ~10×, mas a Fase 8 **não** pode
  analisar a cidade a cada quadro: análise completa só ao abrir o painel e
  ganchos de tick estrangulados (automação a cada ≥5 min simulados,
  personagens/eventos a cada ≥30 min, concorrentes/migração a cada ≥60 min),
  sempre reaproveitando as estatísticas que o tick já calculou.

### 1.3 O que já funciona offline (e continua)

O núcleo inteiro: simulação, construção, coleta, missões, crises, narrativa,
império, comércio interno, era futurista e o arquivo único
`city-empire.html` sem internet. Servidor é opcional (contas/sync/rankings).
A Fase 8 mantém isso: **nenhum sistema novo exige rede** e o save continua
versão 3 com campos **aditivos** (cliente antigo ignora os campos novos;
save antigo ganha os padrões na migração, testado).

### 1.4 Oportunidades (o que a Fase 8 ataca)

1. O jogo já calcula quase tudo (necessidades, cobertura, gargalos de cadeia,
   lucro por edifício) mas **não explica nem prioriza** → assistente do prefeito.
2. Economia sem preços/consumo: desemprego é só um número → índice de preços
   oferta×demanda, consumo e arrecadação coerentes, com limites.
3. População sem grupos → classes × faixas etárias com satisfação própria e
   migração agregada entre cidades do império.
4. Personagens decorativos → papéis novos, objetivos, histórico, reações ao estado.
5. Política no escuro → simulador antes/depois, comparação, detector de desperdício.
6. Posicionamento no chute → pontuação de terreno com motivos e destaque visual.
7. Logística opaca → diagnóstico de gargalos e otimização limitada.
8. Eventos sorteados → eventos contextuais por gatilho real, com cooldown.
9. Repetição manual (coletar, atribuir gestor) → automação configurável com
   teto de gasto, reserva mínima, histórico e desfazer.
10. Mundo vazio fora do império → cidades simuladas offline sob as mesmas
    regras fundamentais, rotuladas como simuladas, com ofertas e ranking local.
11. Offline estático → mundo evolui dentro do teto de 8h, com resumo.
12. Sem transparência → histórico de recomendações/automação/decisões.

---

## 2. Arquitetura implementada

- **Novo módulo puro** `src/core/intel.js` (~1.550 linhas, sem DOM/rede),
  incluído no build do arquivo único logo após `src/core/sim.js`. Import
  circular controlado sim↔intel: só chamadas em tempo de execução.
- **Ganchos mínimos na simulação estável** (sem reconstruir sistemas):
  `computeStats` aplica fatores econômicos limitados (consumo nos impostos,
  demanda nas vendas, satisfação dos grupos, atratividade no alvo
  populacional — neutros com população < 30); `accrueCore` roda o tick por
  cidade O(1) (preço suavizado, juro com teto, grupos); `accrue` roda o tick
  do império estrangulado (automação ≥5 min sim., reações/eventos ≥30 min,
  concorrentes/migração/demanda ≥60 min — nada por quadro e sem recalcular
  estatísticas quando nada está vencido); `applyOffline` evolui o mundo
  dentro do teto de 8h e devolve o resumo; `setPolicy` registra antes/depois.
- **Persistência aditiva no save v3**: `state.intel` (perfil, dispensadas,
  histórico, automação, concorrentes, mundo, personagens, eventos,
  governança) no império + `popGroups`/`debt`/`intelCity` por cidade
  (entram no snapshot de cidades). Save antigo ganha padrões na migração;
  save adulterado é normalizado com tetos; cliente antigo ignora os campos.
- **UI**: painel 🧠 Assistente do Prefeito (HUD, Prefeitura e Relatórios)
  com 8 abas mobile — Assistente, Economia, População, Governo,
  Planejamento, Logística, Automação, Mundo — em PT-BR, com chaves i18n do
  título/subtítulo em PT/EN/ES (corpo dinâmico em PT-BR, como os demais
  painéis dinâmicos; registrado como limitação). Destaque visual 📍 do
  terreno sugerido no mapa; evento contextual reusa o modal de decisão.
- **Servidor**: nenhuma mudança de schema/API; só a versão sobe para
  1.3.0-beta (cliente, servidor, PWA). Validação de save existente aceita
  os campos aditivos.

## 3. Entrega: implementado testado × planejado

### Implementado e testado (21 testes novos em `tests/phase8.test.mjs`)

1. **Assistente do prefeito** — recomendações priorizadas por perfil com
   motivo, consequência, custo estimado e ação opcional confirmada pelo
   jogador (construir no terreno sugerido, abrir aba, amortizar); dispensar
   por 24h persistido; previsões de caixa 1/6/24h, saturação de energia e
   moradia, tendência de satisfação. Analisar não altera moedas/gemas/prédios.
2. **Economia coerente** — índice de preços oferta×demanda suavizado
   (60–180), desemprego→consumo (0,78–1,14)→impostos/vendas, salário real,
   logística limitando a cadeia, impostos×satisfação×crescimento, 5 cadeias
   de causa visíveis. **Dívida municipal implementada** (coube com testes):
   limite por população+patrimônio (🪙 2.000–120.000), juros 0,4–1,2%/dia
   claros, capitalização com teto de 150% do limite (sem espiral),
   amortização manual, nota de crédito; nunca usa gemas.
3. **População dinâmica agregada** — 9 grupos (classe × faixa etária) com
   renda, satisfação e maior falta próprias; migração agregada entre cidades
   do império por atratividade (segurança/poluição/empregos/serviços via
   satisfação/emprego/ambiente), limitada a 25/passo e sem esvaziar;
   atratividade vs. cidades simuladas move o alvo populacional (±10% máx.).
4. **Personagens sociais** — Marta/Rui/Lia/Otto expandidos + Sofia
   (secretária), Valéria (empresária), Dona Cleusa (líder comunitária) e
   Kenji (representante internacional), com papel, personalidade, objetivo,
   interesses, relação, humor, histórico e reações contextuais ao estado
   registradas (estranguladas, só o que pede atenção).
5. **Governança inteligente** — simulador das 12 combinações de políticas
   antes de aplicar (impostos/líquido/satisfação/aprovação/alvo), comparação
   com deltas e melhor equilíbrio, detector de desperdícios (deficitários,
   manutenção alta, cobertura duplicada, energia ociosa, caixa/estoque
   parados), antes/depois por mudança e indicadores históricos.
6. **Planejamento urbano assistido** — nota 0–100 por terreno com motivos
   (afinidade, cobertura onde o povo mora, poluição longe de casa,
   proximidade, terreno), top 5, cobertura por região, zonas inadequadas,
   ocupação e sugestão de expansão; destaque 📍 no mapa; jogador constrói.
7. **Logística inteligente** — diagnóstico (depósito cheio, sem
   matéria-prima, sem produtos, frota insuficiente, demanda regional entre
   cidades) com otimização sugerida e custo manual × automação.
8. **Eventos/narrativas contextuais** — 10 eventos por gatilho real
   (greve por desemprego, investimento, descoberta, crise ambiental,
   turismo, moradia, caixa/empréstimo, disputa, acordo, rede no limite),
   cooldown global 12h + 3 dias por evento, escolhas com consequências e
   registro; expiram sem punição.
9. **Automação administrativa configurável** — 6 regras (coleta,
   produção/gestores/especialização, estoque excedente, comércio interno,
   serviços críticos, políticas de proteção), liga/desliga geral e por
   regra, reserva mínima, teto diário de gasto, histórico, desfazer quando
   possível (atribuição, especialização, rota, política); desligada por
   padrão; trava dura contra gastar gemas.
10. **Concorrentes IA offline** — 5 cidades simuladas rotuladas, sob as
    mesmas regras-base (moradia/empregos limitam população, impostos,
    salários, manutenção, investimento do excedente, reação à demanda),
    especializações, ofertas de compra/venda pelo índice de preços,
    acordos (+2% demanda cada) e ranking local rotulado "simulada".
11. **Mundo dinâmico offline** — concorrentes, demanda externa e ofertas
    evoluem dentro do teto de 8h/eficiência do GDD, com resumo "enquanto
    você estava fora" no modal offline e proteção de relógio herdada.
12. **Perfis de prioridade** — crescimento, qualidade de vida,
    sustentabilidade, indústria, equilíbrio fiscal, inovação (+ equilíbrio)
    pesam recomendações e escolhas da automação sem remover controles.
13. **Transparência** — histórico único (recomendações aceitas/dispensadas,
    automação, eventos, políticas, empréstimos, comércio, migração,
    acordos), permissões explícitas e antes/depois de políticas.

### Planejado / não implementado (com motivo)

- **Tradução EN/ES do corpo do painel** — só título/subtítulo têm chaves
  i18n; o corpo dinâmico segue o padrão atual dos relatórios (PT-BR).
  Traduzir tudo é a frente de i18n já registrada na Fase 7.
- **Ruas/tráfego visual e cobertura serviço a serviço por região na UI** —
  fora do escopo da fase (planejamento usa cobertura agregada por região).
- **Automação de construção nova** — deliberadamente fora: construir é
  decisão importante do jogador; automação só coleta/atribui/vende/roteia/
  melhora serviço crítico dentro dos limites que ele definiu.
- **Concorrentes com mapa/edifícios individuais** — modelo agregado por
  desempenho Android; regras fundamentais iguais, sem fingir jogador real.
- **Playtest humano e aparelho Android real** — seguem pendentes do Joao;
  balanceamento da Fase 8 é por simulação automatizada.

## 4. Resultado da fase (números reais medidos)

- **Testes: 144/144** (`npm test` = 123 anteriores + 21 da Fase 8),
  incluindo cenários pequena/média/megacidade, crescimento, crise de caixa,
  população expandindo, endividada, baixa satisfação, industrializada,
  futurista, coerência de recomendações, simulação longa de 21 dias com
  limites verificados a cada dia, automação ligada × desligada, migração de
  save antigo e save adulterado.
- **Desempenho** (neste ambiente, Node 24): tick com **220 prédios e
  automação ligada = ~1,9 ms/tick** (base pré-fase medida: ~1,49 ms com 200
  prédios sem automação); análise completa do assistente **~5–7 ms sob
  demanda** (só ao abrir o painel). Bem abaixo do quadro de 16 ms.
- **Arquivo único**: `city-empire.html` gerado pelo build (ver tamanho no
  STATUS), continua jogável offline sem internet.
- **Verificação visual mobile** 390×844 headless, sem erros de console:
  `screenshots/fase8-assistente-mobile.png` (9 recomendações na cidade demo,
  previsões e perfil), `screenshots/fase8-planejamento-mobile.png`
  (terrenos pontuados) e `screenshots/fase8-planejamento-mapa-mobile.png`
  (destaque 📍 + posicionamento manual). Ferramenta:
  `tools/screenshot-phase8.mjs`.
- **Problemas encontrados e corrigidos na fase**: tick recalculava
  estatísticas mesmo sem nada vencido (corrigido com checagem de vencimento
  antes de `computeStats`); relógios do tick começando em 0 faziam os
  concorrentes "evoluírem 24h" na estreia (agora começam no relógio atual);
  limiares de oferta/venda de excedente eram absolutos e inalcançáveis com
  depósito base (agora relativos à capacidade); asserções de versão fixa
  1.2.0-beta nos testes das Fases 4/6/7 atualizadas para 1.3.0-beta.
- **Limitações honestas**: previsão de caixa usa o ritmo atual sem teto de
  coleta por edifício (rotulada como ritmo atual); personagens influenciam
  narrativa/eventos/relação, não multiplicadores escondidos; migração entre
  cidades é agregada; sem playtest humano nem aparelho real ainda.
- **Próxima evolução recomendada**: playtest do Joao focado no assistente
  (recomendações fazem sentido? automação ajuda sem assustar?) e só depois
  balancear pesos/limiares com esse retorno; em paralelo, fechar EN/ES dos
  painéis dinâmicos.
