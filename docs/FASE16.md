# City Empire — Fase 16: ecossistemas complexos, biodiversidade e equilíbrio ambiental (1.11.0-beta)

> **Regras da fase.** Segunda do pacote 15–19 sequencial: só a Fase 16.
> Modular/progressivo/compatível sobre as Fases 0–15; o ambiente global
> (Fase 9), o mundo vivo (Fase 10), as civilizações autônomas (Fase 15)
> e a engenharia planetária (Fase 14) são **integrados, não duplicados**;
> simulação 100% determinística por regras, sem API externa; sempre
> **agregada** (grupos/índices regionais, nunca organismo a organismo);
> saves preservados (campo aditivo `state.ecosystems` no save v3,
> migração testada); offline dentro do teto de 8h; sem destruição
> punitiva de progresso; vida extraterrestre **fictícia e rotulada**,
> nunca presumida; custo R$ 0 (Render free + Neon free). ~Zero
> jogadores reais declarado na interface. Sem Java/Android SDK neste
> ambiente = **sem APK/AAB** (PWA + Capacitor prontos, nada fingido).

---

## 1. Auditoria técnica (antes de implementar)

| Sistema existente | Onde | Reuso na Fase 16 / o que falta |
|---|---|---|
| Ambiente global offline: clima, biodiversidade, recursos, poluição acumulada, preservação, renováveis, desmatamento, água, sustentabilidade; `investEnvironment` (reflorestar/limpar rios/energia limpa/recuperar ecossistema) e postura ambiental | `src/core/world.js` (Fase 9) | Os ecossistemas regionais **alimentam** esses índices por mistura suave (8–10%/dia), sem apagar a simulação anterior nem duplicar os investimentos existentes. Faltava: regiões, cadeias ecológicas, clima por estação/extremos, áreas protegidas, planetas. |
| Mundo vivo autoritativo: calendário (ano de 360 dias, estações de 90), `state.environment` (clima/temperatura/água/biodiversidade/poluição/vegetação/solo/sustentabilidade), tick diário determinístico | `server/world.mjs` (Fase 10) | Estado aditivo `state.ecosystems` no mesmo `world_state`, tick no fim do dia após as civilizações, mistura suave de volta em `state.environment`; clima ligado ao calendário/estações existentes. |
| Civilizações autônomas: 6 civs simuladas com personalidade (pesos ambiente/indústria), região/bioma, qol/recursos | `server/civilizations.mjs`, `src/core/civilizations.js` (Fase 15) | Uma região ecológica por civilização; pressão derivada da personalidade (industrial pressiona, ambientalista protege e amplia proteção a cada 90 dias); saúde regional afeta qol/recursos de forma limitada. |
| Espaço/cosmos: 8 destinos, exploração/conhecimento, colônias, habitabilidade e terraformação por destino | `src/core/space.js`, `src/core/cosmos.js` (Fases 13–14) | Ecossistema por destino colonizável lendo conhecimento/colônia/habitabilidade reais; vida nativa fictícia só onde a simulação justifica (Europa microbiana, Auriga ecossistema) e após estudo; ecossistema introduzido só com colônia + habitabilidade ≥55. |
| Consequências na cidade: `refreshWorldDerived` lê caches sem import e aplica fatores limitados em `computeStats` | `src/core/world.js` | `state.ecosystems.derivedCache` (satisfação/ambiente/produtividade/manutenção/demanda/saúde/agricultura/turismo/limite econômico, todos com teto) lido pelo mesmo caminho. |
| Padrão multiplayer: mutex + idempotência com fingerprint + escrow da cidade sincronizada validada + prestígio não comprável + admin auditado + `cleanupUser` | Fases 11–15 | Serviço novo `server/ecosystems.mjs`, migração **v12 apenas aditiva** (`eco_*`), backup inclui as tabelas; sem transação externa ao redor de `world.mutate`, compensação explícita por passo. |
| Save v3 aditivo, renormalização anti-adulteração, build single-file por concatenação | `src/core/sim.js`, `tools/build.mjs` | `state.ecosystems` aditivo (marcador `_v16` limpo na migração p/ renormalizar save adulterado); helpers do módulo novo com sufixo `E` p/ não colidir na concatenação. |
| UI: Painel Global com abas + painel Online com abas | `src/ui/app.js`, `src/ui/online-ui.js` | Nova aba 🌿 Ecossistemas no Painel Global (relatório, impacto do jogador, evento pendente, regiões/cadeia, projetos, áreas protegidas, planetas, histórico) + aba 🌿 Ecossistemas no Online (servidor autoritativo, erro honesto). |

**Parciais/lacunas reais de partida:** ambiente era um punhado de
índices globais sem região, sem cadeia ecológica, sem clima sazonal
com extremos, sem área protegida com custo/limite, sem ecossistema
planetário e sem relatório com causas/histórico.

**Capacidade/limitações Android:** cliente JS+Canvas 2D sem
dependências, single-file ~1.129 KB; simulação agregada diária com
tetos (série mensal ≤36 pontos, histórico ≤60, projetos/áreas com
limite) — medido: 10 anos offline em ~198 ms, painel ~0,1 ms. Servidor
free dorme ocioso; instância única (mutex em processo).

## 2. Arquitetura e plano de módulos

- **`src/core/ecosystems.js`** (novo, espelho offline puro/
  determinístico): 7 regiões terrestres (Vale Central do jogador + 1
  por civilização simulada), grupos agregados (vegetação,
  polinizadores, herbívoros, predadores, aquáticos, costeiros 0–100)
  com dinâmica por aproximação amortecida a alvos logísticos + piso de
  refúgio (áreas protegidas/corredores) — estável, sem extinção em
  cascata inevitável nem explosão infinita; clima por estação (ano de
  360 dias) + anomalia global gradual por emissões/vegetação/
  renováveis (região do jogador pesa mais); estresse sustentado de
  seca/enchente/calor; pressão do jogador medida da estrutura real
  (poluição/verde + contagem de edifícios industriais/fazendas em todas
  as cidades); causas textuais por região; 8 projetos de
  sustentabilidade com custo + manutenção diária + duração + efeito
  gradual com rendimento decrescente (sem moedas p/ manutenção: pausa,
  nunca negativiza); 6 tipos de área protegida com custo/manutenção/
  participação/limite econômico local declarado/turismo/ciência (teto
  de 60% da região); 9 eventos condicionais espaçados (cooldown de 20
  dias) com opções de custo/efeito; 7 destinos com vida fictícia só
  após estudo/conhecimento e ecossistema introduzido só com
  colônia + habitabilidade; série mensal, histórico, contadores e
  métricas de conquista.
- **`server/ecosystems.mjs`** (novo): motor autoritativo sobre o
  `world_state` (região por civilização usando região/bioma reais,
  planetas fictícios rotulados), `ensureEcosystemState` na
  criação/leitura, `tickEcosystems` no fim do tick diário, mistura
  suave em `state.environment`, eventos condicionais espaçados no
  histórico do mundo (categoria `ambiente`), `ecosystemView` em
  `/api/world`; serviço do jogador (relatório/região públicos,
  overview autenticado, projetos com escrow e expiração de 30 dias com
  reembolso, áreas protegidas debitando a cidade sincronizada com
  compensação, ranking opt-in, admin, `cleanupUser` reembolsando
  escrow e revertendo participação protegida).
- **Integrações mínimas:** `sim.js` (tick/offline/métrica/`ensure`),
  `world.js` (derivedCache com tetos), `tools/build.mjs` (módulo na
  concatenação), conquistas + i18n EN/ES, `server/world.mjs`
  (migração/tick/validação/visão), `server/db.mjs` (schema v12
  aditivo), `server/backup.mjs`, `server/app.mjs` (rotas, feature flag
  `ecosystems`, versão 1.11.0-beta, exclusão de conta), UI offline e
  online.

## 3. Entrega (1.11.0-beta, 14/12/2026)

### Implementado e testado

1. **Ecossistemas dinâmicos por região e planeta:** temperatura,
   umidade, precipitação, água, vegetação, fauna (grupos), solo,
   recursos, biodiversidade, poluição, emissões, saúde e clima por
   região, reagindo a pressão humana e ao clima; integrados ao
   ambiente global (Fase 9/10) e à engenharia planetária (Fase 14).
2. **Biodiversidade com identidade regional:** espécies/características
   exclusivas por região (ex.: jequitibá/onça-pintada na Floresta do
   Vale Verde, caranguejo-azul na Baía Costeira), grupos aquáticos/
   costeiros só onde o bioma justifica (serra sem costeiros), riqueza
   agregada estimada; extraterrestres fictícios rotulados.
3. **Cadeias ecológicas agregadas estáveis:** alimentar/predador-presa
   com atraso, polinização→regeneração, competição por habitat,
   equilíbrio populacional com piso de refúgio; causas identificáveis
   por região; choque testado (predadores 2, herbívoros 95) se recupera
   sem cascata nem explosão.
4. **Impacto urbano mensurável:** poluição, desmatamento/expansão,
   consumo de água, emissões, resíduos e ocupação medidos da cidade
   real; consequências proporcionais e limitadas em satisfação,
   saúde, agricultura, turismo, produtividade, demanda e custos
   (cidade suja × limpa testadas por 720 dias).
5. **Clima integrado gradual:** estações do calendário (360 dias),
   temperatura/precipitação sazonais, anomalia que sobe/devagar com
   emissões e cai com vegetação/renováveis, seca/enchente/calor
   sustentados com impacto em agricultura/economia.
6. **Sustentabilidade com custo-benefício:** 8 projetos (reflorestamento,
   reciclagem, energia limpa, proteção de espécies, recuperação de
   solos, tratamento de água, agricultura sustentável, redução de
   emissões) offline com custo/manutenção/duração e no servidor com
   escrow/meta/conclusão aplicando efeito real na região + prestígio.
7. **Proteção ambiental:** parques naturais, reservas, áreas
   protegidas, corredores ecológicos, centros de pesquisa e programas
   de preservação limitando a atividade econômica local (percentual
   declarado na UI) e gerando benefício ambiental/turismo/ciência;
   teto de participação, remoção sem reembolso, reversão na exclusão
   de conta.
8. **Ecossistemas extraterrestres:** por destino, com estudo de
   ambiente desconhecido (exige conhecimento de missão), recursos e
   habitabilidade; vida nativa fictícia só em Europa (microbiana) e
   Auriga (ecossistema) após estudo suficiente; Marte estudado
   continua sem vida conhecida; ecossistema introduzido cresce
   gradualmente só com colônia + habitabilidade real.
9. **Eventos ambientais de condições reais:** risco de extinção,
   recuperação de espécies, desequilíbrio, seca/enchente/calor,
   descoberta biológica, escassez e recuperação de ecossistema —
   espaçados, com decisão e consequência (custo/efeito reais).
10. **Relatórios ambientais:** biodiversidade, ar, água, solo,
    emissões, cobertura vegetal, recursos, sustentabilidade, anomalia
    climática, causas explicadas e série histórica mensal com gráficos
    simples; civilizações autônomas afetam e sofrem o ambiente
    conforme a personalidade (industrial sofre, ambientalista protege).
11. **Conquistas:** 4 novas (primeiro projeto, 3 áreas protegidas,
    biodiversidade 75, 5 eventos resolvidos) com tradução EN/ES.

### Parcial (declarado)

- O espelho offline e o mundo vivo do servidor são simulações
  independentes das mesmas regiões/civilizações (como Fase 9 × 10);
  com servidor, a fonte autoritativa é `/api/ecosystems` e a UI diz
  isso.
- Espécies são características regionais agregadas (nomes/riqueza),
  não populações individuais simuladas — por desenho (agregado).
- Textos novos dos painéis em PT-BR (conquistas traduzidas EN/ES);
  tradução completa segue pendente, como nas fases anteriores.
- ~Zero jogadores reais: ranking ambiental começa vazio e a interface
  declara civilizações simuladas e vida fictícia.

### Pendente (honesto)

- Playtest humano e balanceamento (ritmo de biodiversidade/clima/
  custos) com jogadores reais; teste em aparelho Android real;
  APK/AAB (sem SDK neste ambiente); push/Google login/SMTP; servidor
  free dorme.
- Nada de monetização real, Billing ou anúncios foi simulado como
  pronto.

### Evidências

- **313/313 testes** (`npm test`), incluindo 21 novos da Fase 16:
  regiões/espécies/índices, ecossistema reagindo (dano × recuperação),
  cadeia estável após choque, impacto urbano mensurável com
  consequências, clima estações/anomalia gradual/seca sustentada,
  sustentabilidade custo/manutenção/conclusão/pausa sem moedas, área
  protegida limitando e beneficiando (+teto/remoção), extraterrestre
  sem vida presumida (descoberta só com estudo, introduzido só com
  colônia/habitabilidade), eventos por condição com cooldown e
  decisão, relatório/série/causas/integração ao ambiente global,
  simulação longa de 100 anos multi-região/planeta sem NaN/fora de
  faixa, determinismo, migração de save antigo + renormalização de
  save adulterado, offline no teto de 8h, servidor (personalidade ×
  pressão, migração aditiva do `world_state`, 30 anos + escala de 30
  civs, versão/schema/endpoints, projeto com escrow/idempotência/
  conclusão/efeito real, área protegida, admin/backup v12/exclusão de
  conta com reversão).
- Desempenho medido localmente: cliente 10 anos offline em ~198 ms,
  painel ~0,1 ms; servidor 10 anos (6 civs) em ~959 ms, 1 ano com
  30 civs em ~697 ms.
- Build single-file **1.129,0 KB**; capturas mobile 390×844 sem erros
  de console: `screenshots/fase16-ecossistemas-mobile.png`,
  `fase16-detalhe-mobile.png`, `fase16-planetas-mobile.png`,
  `fase16-online-mobile.png` (PNGs não sobem pelo snapshot-push).
- Schema do servidor **v12 aditivo** (6 tabelas `eco_*` + backup);
  save continua v3 com campo aditivo `state.ecosystems`.
- **Produção verificada em 14/12/2026** (commits `fa73fc21` código/
  docs/testes + `ced20b7e`/`a8241f5e` build single-file — snapshot
  dividido em 3 pushes pelo tamanho do single-file, sem perda):
  `/health` 1.11.0-beta + Postgres + schema v12, jogo e `/sobre` 200
  com 1.11.0-beta, `/api/version` com feature `ecosystems`,
  `/api/ecosystems` e `/api/ecosystems/report` 200 (biodiversidade
  67,65, 6 regiões, 7 planetas `sem_vida_conhecida`),
  `/api/ecosystems/regions/vale_verde` 200 (biodiversidade 74,42,
  protegido 18%), `/api/world` 200 com `ecosystems`; fluxo com conta
  descartável (cadastro → sync → overview → projeto "Check Fase 16"
  criado e concluído com escrow, prestígio 56 → área protegida criada
  com limite declarado de 1,2% e removida → conta excluída, overview
  401 depois). Resíduo declarado: o projeto concluído "Check Fase 16"
  e os registros de histórico agregado permanecem (a conta foi
  excluída e a área protegida foi removida); nenhum dado foi reescrito
  para escondê-los.

### Problemas encontrados e corrigidos nesta fase

- Cadeia multiplicativa derrubava a biodiversidade (38 em 10 anos
  limpos): alvos dos grupos recalibrados (média ~53, regiões 37–71).
- Anomalia climática saturava no piso: deriva reduzida e ponderada
  pela região do jogador (cidade suja empurra para cima, devagar).
- Seca nunca se sustentava (precipitação/água/vegetação se
  recuperavam em semanas): precipitação passou a responder à anomalia
  e ao desmatamento, água mais sensível a precipitação/anomalia e
  floresta se recuperando em anos, não semanas.
- Replay idempotente de contribuição que concluiu o projeto retornava
  409: replay agora é verificado antes do status do projeto.
- Causas regionais vazias no painel inicial: causa de equilíbrio
  estável exibida na leitura.
- Testes de fases anteriores afirmavam versão/schema anteriores:
  atualizados só onde a Fase 16 muda o contrato (versão 1.11.0-beta,
  schema v12); socket keep-alive expirado após simulações longas nos
  testes HTTP: retry único apenas em GET idempotente.

### Android

PWA instalável + Capacitor prontos; simulação agregada com tetos e
desempenho medido em Chromium mobile emulado (390×844). Sem aparelho
real e sem APK/AAB neste ambiente — nada fingido.

### GDD

Nenhuma decisão do GDD foi alterada silenciosamente; a fase está
registrada em `docs/GDD.md` (REGISTRO DE FASE — Fase 16).
