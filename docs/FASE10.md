# City Empire — Fase 10: universo persistente, mundo vivo e simulação global (1.5.0-beta)

> **Regra fundamental.** Não reconstruir: ampliar modularmente preservando
> progresso e saves (migração aditiva testada). Simulação agregada por
> intervalos, nunca habitante a habitante. Nenhum jogador destrói progresso
> de outro; catástrofes raras e nunca injustamente destrutivas;
> civilizações NPC **simuladas e rotuladas** (nunca jogadores reais).
> Custo R$ 0 (Render free + Neon free).

Estado na abertura da fase (14/12/2026): 1.4.0-beta no ar
(https://city-empire-6o3n.onrender.com), **165 testes**, mundo das Fases 8–9
100% local/offline no cliente (civilizações, eras, diplomacia e mercados
existiam só no aparelho de cada jogador).

---

## 1. Auditoria técnica

| Sistema existente | Onde | Como a Fase 10 reaproveita |
|---|---|---|
| 6 civilizações NPC + diplomacia/mercado/ambiente locais | `src/core/world.js` (Fase 9) | Mesmos ids/nomes/capitais viram as civilizações do universo do servidor; o mundo local continua existindo offline nas outras abas do Painel Global. |
| Backend contas/sync/idempotência/auditoria/backup | `server/app.mjs`, `db.mjs`, `backup.mjs` | Operações do mundo (trade, projetos, preparo) usam o mesmo padrão: validação no servidor, idempotency key, auditoria, backup lógico. |
| Marketplace entre jogadores, alianças, eventos/rankings do servidor | Fase 5.2/3 | Continuam sendo o comércio/organização entre contas reais; o universo adiciona mercado compartilhado com NPCs e projetos coletivos. |
| Save v3 com `stock.raw/goods` e `world.stocks.*` | cliente + sync | Trade do mundo debita/credita exatamente esses estoques no save sincronizado (mapeamento documentado em `server/world.mjs`). |
| Proteção de relógio local (`maxSeen`, teto offline 8h) | `src/core/sim.js` | Intocada; o mundo usa só o relógio do servidor. Teto local continua 8h (arquitetura pronta p/ até 48h por progressão — **não liberado** sem a condição correspondente). |

Limitação de partida honesta: instância única no Render free que dorme sem
uso. O desenho (avanço preguiçoso em lotes + estado persistido) foi feito
para esse limite, não apesar dele.

## 2. Arquitetura do universo

**Decisão central: universo compartilhado autoritativo no servidor +
espelho local offline.**

- `server/world.mjs` — módulo do universo: simulação pura determinística
  (`createWorldState`, `tickWorldDays`) + serviço de persistência
  (`createWorldService`).
- Estado global em `world_state` (id=1: revision, epoch_at, sim_at, paused,
  state_json), arquivo em `world_history`, jogador em `world_player`
  (última revisão vista, preparo) e `world_contributions` (projetos).
  Migração **v6 aditiva** (SQLite local e Postgres/Neon, mesmo SQL);
  backup lógico inclui as tabelas novas (restauração testada).
- Avanço **preguiçoso por intervalos**: ao acessar `/api/world` ou qualquer
  operação, os dias decorridos desde `sim_at` são simulados em lote
  limitado (máx. 720 dias/chamada; o restante é `pendingDays`). Sem loop
  contínuo; servidor dormindo não perde o mundo — ao acordar, avança o
  tempo decorrido de forma limitada e registra no histórico.
- Concorrência: mutex em processo + update otimista por `revision`
  (`WHERE revision = ?`); cache em memória invalidado por
  revision/sim_at/epoch_at/paused/updated_at conferidos no banco.
- Expansão por dados: continentes/regiões/biomas/civilizações/cidades/
  recursos/eventos/projetos são dados (`createWorldState({civCount})` gera
  mais civilizações — testado com 30); compatibilidade preservada porque o
  estado é versionado (`state.version`) e validado.
- Integridade: `validateWorldState` detecta inconsistências; estado
  corrompido gera erro claro (`world_corrupt`) e **nunca** é apagado
  silenciosamente.
- Cliente: busca `/api/world`, guarda espelho local
  (`cityEmpireWorldMirrorV1`, rotulado com a idade); offline continua com o
  espelho + simulação local das Fases 8–9 sem travar; ao reconectar,
  reconcilia sem duplicar recompensas (idempotência/revisões) e mostra
  “o mundo mudou enquanto você estava fora”.

## 3. Sistema de tempo global

- Calendário próprio derivado do **tempo do servidor** com época persistida
  na criação do mundo — nunca do relógio do dispositivo (testado com
  header/query/body falsos).
- **1 dia do mundo = 1 hora real** (`WORLD_DAY_MS`, configurável por env);
  ano de 360 dias (12 meses × 30), estações de 90 dias.
- Estações com efeitos leves e explicados nos mercados: primavera
  (alimentos +5% oferta, energia −3% demanda), verão (alimentos +10%,
  energia +12%, turismo/industriais +6%), outono (alimentos +8%), inverno
  (alimentos −8%, energia +15%, matérias-primas +5%).
- Ciclos econômicos expansão/estabilidade/contração por contexto
  (indicadores agregados das civilizações), eventos programados e datas
  históricas na linha do tempo (fundação registrada no dia 0).
- Pausa administrativa: `sim_at`/`epoch_at` acompanham o agora, retomar
  nunca gera salto acumulado.

## 4. Civilizações independentes

As 6 da Fase 9 (Confederação Ferrífera, Liga dos Portos Claros, Reino do
Vale Verde, Tecnocracia de Nova Técnica, Principado Alto da Serra,
Confederação das Ilhas Livres) agora vivem no servidor: população,
economia, governo, cultura, infraestrutura, tecnologia, recursos,
comércio, aprovação, era e objetivo estratégico. Decisões diárias por
regras contextuais — prioridade pelo maior déficit, investimento,
tecnologia, alianças, reação a crises, mudança de governo rara — com RNG
semeado por (seed + dia): sem aleatoriedade sem contexto, mesmos
coeficientes-base para todas, **sem vantagem artificial**. Estrutura
orientada a dados gera mais civilizações (30 em teste de escala).

## 5. Cidades persistentes

3 cidades vivas nomeadas por civilização (capital + 2; 18 no mundo padrão)
com população, desenvolvimento, infraestrutura, nível, problemas sociais,
crise e recuperação — mudanças persistentes visíveis na aba Mundo vivo.

## 6. Mercado mundial

6 commodities persistentes no servidor — 🌾 alimentos, ⚡ energia,
🪵 matérias-primas, 📦 industriais, 💠 tecnológicos, ☄️ estratégicos —
oferta/demanda/preço/tendência com histórico de 60 dias e mini-gráfico no
cliente. Propagação real: crise energética encarece industriais; escassez
sobe alimentos (testado). Trade do jogador contra o mercado compartilhado
com validação no servidor quando online (preço do servidor, limites,
idempotência, auditoria; estoque mapeado p/ `stock.raw/goods` e
`world.stocks.*`); offline, preços do espelho e nenhuma operação é fingida.

## 7. Eventos globais

Crises econômicas, descobertas, epidemias fictícias abstratas (sem
realismo médico), clima, escassez, grandes investimentos, mudanças
políticas, revoluções tecnológicas, expansão comercial, desastres naturais
e projetos internacionais — gatilhos contextuais, consequências regionais
diferenciadas, feed de notícias e linha do tempo filtráveis por
categoria/região/período. Só eventos reais da simulação entram no arquivo.

## 8. Diplomacia

Relações NPC–NPC persistentes (amizade/rivalidade/aliança/tratados/
embargo) evoluindo por afinidade de valores/blocos, interesses e
acontecimentos, com histórico. Com o jogador: mercado, projetos coletivos
e preparo são as interações validadas; diplomacia negociada conta-a-conta
continua **planejada** (ver §17), nunca fingida.

## 9. Simulação ambiental

Clima/temperatura, água, biodiversidade, poluição, vegetação, solo e
sustentabilidade de longo prazo no servidor, com estações, influenciando
mercados (alimentos/energia) e regiões; recuperação de ecossistemas ao
longo de dias, inclusive após catástrofes.

## 10. Sistemas offline

Produção/evolução local respeitando o teto do GDD (8h atuais; arquitetura
pronta para até 48h conforme progressão, não liberado). Eventos pendentes
resumidos ao voltar (“o mundo mudou enquanto você estava fora”: dias,
eventos novos, maiores variações de preço, projeto concluído), mercados e
diplomacia atualizados pelo retrato do servidor, recuperação após longo
período via catch-up limitado com `pendingDays`, relógio do dispositivo
sem efeito sobre o mundo.

## 11. Histórico mundial

Arquivo persistente no servidor (`world_history`) desde a fundação:
fundação das civilizações, crises, descobertas, tratados, embargos,
transformações ambientais, projetos, catástrofes e recuperação. Linha do
tempo no cliente com filtros por categoria e região.

## 12. Interface global

Painel Global ganha a aba inicial **🌍 Mundo vivo**: resumo primeiro
(calendário/estação/ciclo, revisão, atualizado agora × espelho com idade,
o que mudou), civilizações do servidor rotuladas simuladas, cidades vivas,
mercados com mini-gráfico SVG, formulário de trade, relações, eventos
ativos, ambiente, projetos globais com contribuição/resgate, preparo para
catástrofes, notícias e linha do tempo com filtros. As abas locais da
Fase 9 continuam intactas e offline. Mobile primeiro, sem overflow
(capturas em `screenshots/fase10-*.png`, sem erros de console).

## 13. Infraestrutura

- API: `GET /api/world` (público; autenticado inclui `player`),
  `POST /api/world/trade|projects/:id/contribute|projects/:id/claim|preparedness|seen`
  (auth, idempotentes), `GET /api/admin/world` e
  `POST /api/admin/world/control` (pausar/retomar/avançar, só admin,
  auditado). Detalhes em `docs/API.md`.
- Mundo conectado aos jogadores com anti-fraude: mercado compartilhado,
  projetos internacionais coletivos com contribuição validada e recompensa
  idempotente proporcional, eventos/rankings/alianças/marketplace
  existentes. Nenhum jogador altera o estado global diretamente; nenhuma
  interação destrói progresso de outro.
- Catástrofes e recuperação: frequência e impacto limitados (medido: 4 em
  3.600 dias simulados), prevenção por investimento em preparo (custo
  crescente, 0–100), resposta/recuperação ao longo de dias, ajuda via
  projetos coletivos. Nunca apaga progresso.
- Admin/operação: visão do mundo + integridade no painel, controle
  auditado, backup/restauração incluindo o mundo testados.

## 14. Testes realizados

**194/194** (165 anteriores + 29 novos: 21 servidor + 8 cliente):
poucas/muitas civilizações (6 e 30), determinismo (mesma seed+dias = mesmo
estado, inclusive em lotes), mercado estável/crise energética propagando/
escassez, crescimento populacional, conflito diplomático/embargo, evento
ambiental, catástrofe rara/limitada/recuperação, longo período sem
jogadores (catch-up limitado + pausa sem salto), acessos/operações
simultâneas sem duplicação, relógio do cliente adulterado sem efeito,
migração de save/schema v6, backup/restauração do mundo, estado corrompido
com erro claro, Postgres (pg-mem) com o mesmo SQL, espelho/resumo de
mudanças/offline do cliente. Capturas mobile da aba Mundo vivo contra
servidor local real, sem erros de console.

## 15. Resultados de desempenho

Medidos neste ambiente (CPU compartilhada; ordens de grandeza, não promessa
de aparelho): tick de 365 dias do mundo = **~28 ms com 6 civilizações** e
**~208 ms com 30**; `GET /api/world` média de **~3,2 ms** em 20 chamadas
(cache de estado); arquivo único do jogo ~650 KB. O avanço preguiçoso em
lotes mantém o custo por requisição limitado mesmo após longo sono do
servidor free.

## 16. Limitações conhecidas

- Mundo único compartilhado em instância única (Render free): sem
  fragmentação por região/shard; escala além disso exige demanda medida.
- Trade/projetos/preparo exigem conta + cidade sincronizada (são operações
  validadas contra o save da nuvem); offline eles não acontecem — o
  espelho é só leitura, rotulado.
- Civilizações do servidor são agregadas (sem mapa próprio por cidade);
  o mapa mundial detalhado continua sendo o da Fase 9 (local).
- Ritmo do calendário (1 dia = 1 hora real) ainda não passou pelo playtest
  do Joao nem por Android real; corpo da aba em PT-BR.
- Recompensa de projeto é proporcional à contribuição com teto — desenho
  anti-fraude, a calibrar com jogadores reais.

## 17. Pendências

- Playtest do Joao (ritmo do mundo, clareza da aba Mundo vivo) e aparelhos
  Android reais.
- Diplomacia/cooperação científica negociada entre contas reais
  (planejada desde a Fase 9; exige negociação segura entre contas).
- Teto offline rumo a 48h só com a condição de progressão correspondente.
- Conta Google Play + AAB, Billing/AdMob, OAuth/SMTP/push (inalterados).
- Tradução EN/ES dos painéis novos.

## 18. Roadmap da próxima fase

1. Aprender com o playtest e os primeiros jogadores reais antes de expandir
   o mundo (ritmo, preços, recompensas de projeto).
2. Se houver demanda medida: diplomacia entre contas, cooperação científica
   agregada entre impérios e eventos mundiais com participação coletiva.
3. Escala só com uso real: cache/índices/filas e, se necessário, instância
   paga — custo sempre atrás de demanda comprovada.
