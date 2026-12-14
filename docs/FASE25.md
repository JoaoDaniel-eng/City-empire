# City Empire — Fase 25: civilizações de escala cósmica e grandes estruturas (1.20.0-beta)

Data: 14/12/2026 · Autorização: Joao autorizou começar a Fase 25
após o diagnóstico prévio (`docs/DIAGNOSTICO-PACOTE3.md`).
Somente a Fase 25 foi desenvolvida; a Fase 26 não foi iniciada.

## Resumo

A Fase 25 é a **camada regional/de rede** sobre o que já existe —
**nenhum catálogo novo de estruturas gigantes** (F14 tem 9, F22 tem
8). A progressão passa a ser **estrutura → rede → região**:
regiões cósmicas administráveis agrupam sistemas, colônias,
habitats e megaconstruções das Fases 13/14/20/21/22; redes de
energia regionais têm reservas estratégicas e gargalos por região;
projetos de rede em etapas ligam e potencializam estruturas;
upgrades e impacto ambiental das estruturas existentes; redes de
habitats interligados; comércio entre regiões com conservação;
risco financeiro de projeto caro; e painel consolidado de
megaprojetos (F14 + F22 + rede).

Registro sobre as "282 decisões aprovadas": a lista numerada **não
foi localizada no projeto** (diagnóstico do Pacote 3). As decisões
seguem distribuídas entre GDD, documentos de fase e STATUS; nada
foi alterado silenciosamente.

## Sistemas implementados

### 25.1 Regiões cósmicas administráveis
- 9 regiões (origem + 8 regiões da Fase 20), administráveis só com
  **presença real** (cartografia/conhecimento/território/hub/rota/
  colônia distante) e gating pós-planetário para regiões distantes.
- Foco regional (equilíbrio/energia/comércio/ciência/habitats/
  indústria/sustentabilidade) com efeitos e trade-offs declarados,
  prioridade, responsável, comércio ligado/desligado.
- Indicadores derivados das fontes reais: população, empregos,
  estruturas, habitats, receita/manutenção/líquido, ambiente.

### 25.2 Estruturas existentes: atribuição, upgrades, habitats
- Inventário só de estruturas F14/F22 já construídas; atribuição a
  região administrada muda energia/economia/impacto regionais.
- **Upgrades por estrutura** (níveis 0–3): produção/receita/ciência
  +12% por nível, manutenção/energia +8%, impacto ambiental −10%,
  custo em moedas + materiais cósmicos.
- **Impacto ambiental** por estrutura/região com índice regional
  que evolui gradualmente; foco sustentabilidade e redes mitigam.
- **Redes de habitats interligados**: 2+ habitats reais da mesma
  região, níveis 1–3, satisfação/abastecimento compartilhados,
  impacto menor, manutenção própria.

### 25.3 Energia cósmica regional
- Por região: produção (estruturas atribuídas + base F14 na
  origem), consumo (estruturas/hubs/rotas/territórios/projetos/
  redes de habitats), perdas por distância/foco/rede, entregue,
  saldo, **reserva estratégica** com alvo/capacidade configuráveis,
  gargalo nomeado e **crise de abastecimento limitada** (fator
  mínimo 0,4, sem colapso nem energia infinita).

### 25.4 Projetos de rede (engenharia de grande escala)
- 6 projetos de **infraestrutura de rede** (energia regional,
  mineração espacial, comunicação avançada, corredor de transporte,
  logística de habitats, abastecimento estratégico): etapas com
  custos progressivos em moedas/materiais, mão de obra, gating por
  estágio/classificação, teto de 2 iguais por região, escrow,
  suspender/retomar/cancelar com regra exibida (reembolso de 90%
  do escrow), prioridade afetando ritmo de obra compartilhada e
  benefícios reais (perdas, reserva, ciência, logística, ambiente,
  produção com conservação).

### 25.5 Economia das grandes estruturas
- Estoque regional por recurso com depósito/retirada do estoque
  global (**conservação testada**), contratos de comércio entre
  regiões (quantidade/dia, margem por eficiência de alocação com
  teto, logística por distância/corredor, taxa de 2% declarada,
  pausar/retomar/encerrar sem multa).
- **Risco financeiro**: compromissos futuros ÷ tesouro + dívida
  existente (F8); risco alto exige confirmação explícita e gera
  custo financeiro diário limitado enquanto o compromisso superar
  o tesouro — pressão, nunca confisco de progresso.
- Ganho de coordenação regional com teto sobre a receita das
  estruturas (a receita base continua nas camadas F14/F22, sem
  duplicar crédito).

### 25.6 Painel consolidado de megaprojetos
- Todos os projetos F14 + F22 + rede numa lista só: % de conclusão,
  etapa, custo futuro, previsão de conclusão, retorno esperado/dia,
  responsável, prioridade e problema atual; suspender/retomar/
  priorizar delegando às regras de cada camada.

### Servidor autoritativo (`/api/regions25`)
- Schema **v21 aditivo** (tabelas `reg25_*`), backup/restore
  incluindo as novas tabelas.
- Projetos de rede cooperativos entre jogadores com
  escrow/idempotência/mutex, benefícios proporcionais, suspender/
  retomar/cancelar com regra declarada, expiração e cleanup
  devolvendo escrow.
- **Comércio inter-regional entre jogadores**: oferta com recurso
  em escrow do save sincronizado, compra transfere o recurso e
  paga o vendedor menos taxa de 2% (sink declarado), cancelamento/
  expiração/cleanup devolvem o recurso; replay idempotente da
  compra não cobra duas vezes.
- Civilizações simuladas rotuladas administram regiões/redes/
  reservas nos mesmos tetos no tick do mundo vivo; ranking só com
  opt-in; ~zero jogadores reais declarado na UI.
- Aba online "🕸️ Regiões & redes" e aba offline no Painel Global
  com mapa SVG das regiões/contratos.

### Integração
- Tick diário agregado no `accrue`, offline dentro do teto de 8h,
  métricas/conquistas (5 novas, EN/ES traduzidas), save aditivo
  (`state.regions25`, `_v25`) com renormalização anti-adulteração,
  histórico regional e série mensal.
- Identidade preservada: continua jogo mobile de construção/
  gerenciamento; a camada regional é fim de jogo gated, não
  substitui a cidade.

## Arquivos criados/modificados
- Novos: `src/core/regions25.js`, `server/regions25.mjs`,
  `tests/phase25.test.mjs`, `tools/screenshot-phase25.mjs`,
  `docs/FASE25.md`, capturas `screenshots/fase25-*.png`.
- Modificados: `src/core/sim.js` (tick/offline/métrica/migração),
  `src/ui/app.js` (aba + painel), `src/ui/online-ui.js` (aba
  online), `src/data/buildings.js` + `src/data/i18n.js`
  (conquistas), `src/core/online.js` (versão), `tools/build.mjs`,
  `server/app.mjs` (rotas/versão/feature/cleanup),
  `server/db.mjs` (schema v21), `server/backup.mjs`,
  `server/world.mjs` (tick/visão/validação), `package.json`,
  testes antigos (versão/schema), docs (STATUS/CHANGELOG/README/
  ROADMAP/API/GDD) e build (`city-empire.html`, `index.html`,
  `sw.js`, `manifest.webmanifest`).

## Testes
- 21 testes novos da Fase 25 (cliente + servidor): honestidade/sem
  catálogo novo, gating por presença, energia/reserva/gargalo,
  crise limitada, upgrade/impacto, rede de habitats, projeto de
  rede até concluir beneficiando, suspender/cancelar com
  reembolso, risco financeiro com confirmação, comércio com
  conservação, painel consolidado, NPCs nos tetos, determinismo/
  migração/offline, conquistas, simulação de 10 anos + desempenho,
  versão/schema/endpoints/admin, escrow/idempotência/conclusão,
  comércio entre jogadores com taxa e replay, cancelamento/
  cleanup, mundo vivo e backup v21.
- Suíte completa: ver STATUS/CHANGELOG (resultado real registrado,
  falhas conhecidas de limiar/CPU declaradas sem mascarar).

## Problemas encontrados e correções
- Replay idempotente da compra comercial retornava 409 (oferta já
  encerrada era checada antes da idempotência): corrigido —
  replay é verificado antes do estado da oferta, sem cobrar duas
  vezes (coberto por teste).
- Teste de risco usava projeto gated por estágio maior que o do
  fixture: ajustado para projeto acessível no mesmo estágio,
  mantendo a exigência de confirmação.

## Limitações e pendências honestas
- ~Zero jogadores reais: cooperação/comércio prontos e testados
  com contas descartáveis, mas vazios; a UI declara isso.
- Balanceamento por simulação automatizada, sem playtest do Joao
  nem aparelho Android real; sem APK/AAB (sem SDK), PWA instalável.
- Arquivo único cresceu com a fase (ver build); carregamento sob
  demanda segue pendente para a consolidação (Fase 29).
- Textos novos majoritariamente PT-BR (conquistas EN/ES).
- Servidor gratuito dorme; primeira visita pode demorar.
- Pontos fracos adiados por decisão do Joao seguem registrados e
  não executados nesta fase.
- Lista numerada de 282 decisões não localizada no projeto.

## Critérios 25.7
- [x] Estruturas avançadas integradas à simulação (camada regional
  sobre F14/F22, sem duplicar).
- [x] Custos e benefícios calculados e testados (upgrades, redes,
  comércio, risco, conservação).
- [x] Infraestrutura energética regional funcional (produção/
  consumo/perdas/reservas/crise limitada).
- [x] Megaprojetos de rede com etapas e requisitos.
- [x] Economia reconhece impactos (receita/manutenção/empregos/
  comércio/dependência/risco).
- [x] Interface compreensível (mapa, regiões, energia, projetos,
  consolidado, histórico) em mobile.
- [x] Sistemas testados e documentados; projeto executável.
