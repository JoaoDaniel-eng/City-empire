# City Empire — API do backend (Fase 12, beta 1.7.0 — no ar em https://city-empire-6o3n.onrender.com)

Base: mesma origem do jogo quando servido pelo backend. Autenticação por
`Authorization: Bearer <token>` (token opaco, sessão revogável no servidor).
Erros em JSON: `{ "error": "mensagem", ... }`. Corpo máximo: 1 MB (413).

## Saúde e versão

| Método | Rota | Descrição |
|---|---|---|
| GET | `/health` | Aprofundado: `{ ok, version, minClientVersion, environment, database, schemaVersion, serverNow, uptimeMs }`; 503 se o banco cair |
| GET | `/api/version` | Versão, `latestClientVersion`, `minClientVersion` (compatibilidade cliente/servidor) e recursos honestos (`googleLogin: false`, `purchases: false`, `pwa/promoCodes/loyalty: true`) |
| GET | `/` | O jogo (index.html gerado) |
| GET | `/admin` | Painel administrativo (separado do jogo) |
| GET | `/sobre` (alias `/site`) | Site oficial/landing: funcionalidades reais, capturas, notícias/eventos/rankings públicos e estatísticas agregadas |
| GET | `/privacidade` · `/termos` · `/suporte` | Páginas públicas (privacidade/termos renderizados de `docs/`) |
| GET | `/manifest.webmanifest` · `/sw.js` · `/assets/icon-*.png` | PWA instalável (só via HTTP; o arquivo único `city-empire.html` não depende deles) |
| GET | `/api/public/stats` | Estatísticas públicas agregadas p/ a landing (contas/cidades/população/alianças; sem login e sem dados pessoais) |

## Contas

| Método | Rota | Corpo / observação |
|---|---|---|
| POST | `/api/auth/register` | `{ email, password, displayName, consent: true }` → token + `recoveryCode` (mostrado 1 vez) |
| POST | `/api/auth/login` | `{ email, password }` |
| POST | `/api/auth/guest` | `{ displayName? }` — conta convidada |
| POST | `/api/auth/link` | (convidado logado) `{ email, password, consent: true }` — preserva progresso, devolve código de recuperação |
| POST | `/api/auth/recover` | `{ email, recoveryCode, newPassword }` — código de uso único, rotaciona e revoga sessões |
| POST | `/api/auth/logout` | Revoga a sessão atual |
| GET | `/api/me` | Usuário + resumo da cidade na nuvem |
| PUT | `/api/me/profile` | `{ displayName, publicProfile }` |
| GET | `/api/me/export` | Exportação dos dados do jogador (LGPD) |
| DELETE | `/api/me` | `{ password }` ou, p/ convidado, `{ confirm: "EXCLUIR" }` — apaga conta e cidade |

Login com Google e recuperação por e-mail **não estão ativos** (faltam OAuth
e SMTP configurados) — a API não finge esses fluxos.

## Sincronização

| Método | Rota | Descrição |
|---|---|---|
| GET | `/api/sync` | `{ hasCity, revision, save, summary }` + header `ETag: "rev-N"` |
| POST | `/api/sync` | `{ save, baseRevision, idempotencyKey }` → `{ revision, summary }`. Se `baseRevision` divergir da revisão do servidor: **409** `{ code: "sync_conflict", serverRevision, serverSummary }`, sem sobrescrever. Mesma `idempotencyKey` devolve a resposta original sem reaplicar. Save fora dos limites plausíveis: **422** com `problems` |
| GET | `/api/sync/log` | Últimas sincronizações/conflitos/créditos do servidor |

## Eventos online (relógio do servidor)

| Método | Rota | Descrição |
|---|---|---|
| GET | `/api/events` | Calendário + status + meu progresso |
| POST | `/api/events/:id/join` | Entra (baseline = métrica atual da cidade sincronizada) |
| POST | `/api/events/:id/claim` | `{ idempotencyKey }` — credita a recompensa na cidade da nuvem, uma única vez |
| GET | `/api/events/:id/ranking` | Ranking do evento |

## Rankings e social

| Método | Rota | Descrição |
|---|---|---|
| GET | `/api/rankings/:kind` | `level`, `population`, `development`, `economy`, `achievements` (só perfis públicos; `?season=` reservado) |
| GET | `/api/players/search?q=` | Busca por prefeito/cidade (perfis públicos) |
| GET | `/api/players/:id` | Perfil público |
| GET | `/api/players/:id/city` | Visita somente leitura (snapshot público) |
| POST/DELETE | `/api/players/:id/block` | Bloquear/desbloquear |
| POST | `/api/players/:id/report` | `{ reason }` |
| GET | `/api/friends` | Amigos + pedidos recebidos/enviados |
| POST | `/api/friends/request` | `{ userId }` |
| POST | `/api/friends/:id/accept` · `/decline` | Responder pedido |
| POST | `/api/gifts` | `{ receiverId }` — 🪙 100 do sistema, 1/dia por jogador, máx. 5 envios/dia |
| GET | `/api/gifts` | Presentes recebidos |
| POST | `/api/gifts/:id/claim` | Credita na cidade da nuvem, uma única vez |

## Notícias, suporte e notificações

| Método | Rota | Descrição |
|---|---|---|
| GET | `/api/news` | Notícias, manutenção e notas de atualização |
| POST/GET | `/api/tickets` | Criar (`kind: support\|feedback\|bug`) e listar os meus |
| GET | `/api/tickets/:id` | Detalhe + mensagens (dono ou admin) |
| POST | `/api/tickets/:id/messages` | Responder |
| GET | `/api/notifications` | Caixa de avisos |
| POST | `/api/notifications/read` | Marcar tudo como lido |
| GET/PUT | `/api/notifications/prefs` | Preferências (push Android: `false`, pendente Fase 4) |

## Administração (papel `admin`, fora do jogo comum)

`GET /api/admin/overview` · `GET /api/admin/metrics` · `GET /api/admin/users` ·
`GET /api/admin/cities` · `GET/POST /api/admin/events` ·
`POST /api/admin/events/:id/close` · `POST /api/admin/news` ·
`GET /api/admin/missions` · `GET /api/admin/purchases` (vazio: sem compras reais) ·
`GET /api/admin/reports` · `POST /api/admin/reports/:id/resolve` ·
`GET /api/admin/tickets` · `GET /api/admin/audit` (auditoria + suspeitas).
Responder ticket: `POST /api/tickets/:id/messages` com conta admin.

## Fase 5.2 — alianças, marketplace, mensagens, ligas, diplomacia, comunidade

Todas exigem login. Rodam no servidor local; para jogadores reais, só
depois do deploy (Render + Neon, já autorizado, aguardando repositório).

| Método | Rota | Descrição |
|---|---|---|
| GET | `/api/alliances` | Ranking de alianças + a minha + pedidos/convites pendentes |
| POST | `/api/alliances` | Criar aliança `{ name, symbol, description }` (líder) |
| GET | `/api/alliances/:id` | Detalhe; não-membro não vê missão nem IDs dos membros |
| POST | `/api/alliances/:id/request` | Solicitar entrada |
| POST | `/api/alliances/:id/invite` | Convidar `{ userId }` (líder/oficial) |
| POST | `/api/alliances/requests/:id/accept` \| `/decline` | Aceitar/recusar pedido ou convite |
| POST | `/api/alliances/:id/members/:userId/promote` \| `demote` \| `kick` \| `transfer` | Gestão de membros com permissões por papel |
| POST | `/api/alliances/:id/leave` | Sair (líder sozinho dissolve; com membros, transfere antes) |
| POST | `/api/alliances/:id/mission/claim` | Missão coletiva: recompensa por membro, idempotente |
| POST | `/api/alliances/:id/diplomacy` | `{ otherAllianceId, relation: neutra\|aliada\|rival, treaty?: comercial }` |
| GET | `/api/diplomacy` | Relações da minha aliança |
| GET | `/api/marketplace` | Ofertas abertas, taxa (5%), limites e meu histórico |
| POST | `/api/marketplace/offers` | Publicar `{ resource: raw\|goods, quantity, price }` com reserva (escrow) do estoque sincronizado |
| POST | `/api/marketplace/offers/:id/buy` | Comprar em transação atômica (uma vez só) |
| POST | `/api/marketplace/offers/:id/cancel` | Cancelar e devolver a reserva |
| POST | `/api/messages` | Enviar `{ receiverId, body }` (só amigos, sem bloqueio) |
| GET | `/api/messages/:userId` | Conversa com um amigo |
| GET | `/api/leagues` | Temporada atual, divisões, pontuações e minha entrada |
| POST | `/api/leagues/join` | Entrar na temporada aberta |
| POST | `/api/leagues/claim` | Resgatar recompensa de temporada encerrada (uma vez) |
| GET/POST | `/api/community/suggestions` | Listar/criar sugestões |
| POST | `/api/community/suggestions/:id/vote` \| `/report` | Votar / denunciar com motivo |
| POST | `/api/admin/seasons` · `/api/admin/seasons/:id/close` | Criar/encerrar temporada (promoção/rebaixamento) |
| POST | `/api/admin/suggestions/:id/hide` | Moderar sugestão |
| GET | `/api/admin/alliances` | Alianças + últimas transações do marketplace |

## Fase 6 — operação contínua

| Método | Rota | Descrição |
|---|---|---|
| POST | `/api/satisfaction` | Pesquisa de satisfação `{ score: 1-5, comment? }` (comentário passa pelo filtro) |
| GET | `/api/experiments/mine` | Experimentos ativos + minha variante determinística |
| GET | `/api/me/punishments` | Minhas punições (advertência/silêncio/suspensão) e recursos |
| POST | `/api/punishments/:id/appeal` | Recurso `{ text }` (um pendente por punição) |
| GET | `/api/admin/ops` | Operação: ambiente, banco/tamanho, métricas, alertas, backups, limiares |
| POST | `/api/admin/backup` · GET `/api/admin/backups` | Criar/listar backups lógicos com checksum |
| POST | `/api/admin/alerts/:id/ack` | Reconhecer alerta |
| GET | `/api/admin/economy` | Telemetria econômica dos saves sincronizados |
| GET | `/api/admin/satisfaction` | Satisfação agregada (média, distribuição, comentários) |
| GET/POST | `/api/admin/experiments` · PUT `/api/admin/experiments/:id` | Experimentos A/B (hipótese/métrica/resultado/decisão) |
| GET/POST | `/api/admin/punishments` | Listar/aplicar punição proporcional |
| POST | `/api/admin/punishments/:id/revoke` · `/appeal-accept` · `/appeal-reject` | Encerrar punição / decidir recurso |
| GET | `/api/admin/suggestions` · POST `/api/admin/suggestions/:id/triage` | Triagem de sugestões |
| GET | `/api/admin/cities/:userId/revisions` | Histórico de revisões do save |
| POST | `/api/admin/cities/:userId/revisions/:revision/restore` | Restaurar revisão (gera nova revisão) |

Mensagens, sugestões, tickets e comentários passam por filtro de conteúdo
(links, linguagem, spam) — recusa `400 { code: "content_filter" }`.
Silêncio ativo bloqueia mensagens/sugestões (`403 muted`); suspensão
revoga sessões e bloqueia login (`403 suspended`).

## Fase 7 — códigos promocionais, fidelidade, compatibilidade e métricas

### Códigos promocionais

| Método | Rota | Descrição |
|---|---|---|
| POST | `/api/promo/redeem` | (login) `{ code }` — resgata uma única vez por conta. Crédito pelo servidor na cidade da nuvem (sobe a revisão, como eventos/presentes); sem cidade na nuvem, fica `pending` e é aplicado no próximo `POST /api/sync` (resposta traz `appliedCredits` e a revisão final). Repetir o resgate é idempotente: `200 { duplicate: true }` sem creditar de novo |
| GET | `/api/promo/mine` | Meus resgates (código, recompensa, `pending`/`applied`) |
| GET | `/api/admin/promo` | (admin) Códigos + resgates recentes (auditoria) |
| POST | `/api/admin/promo` | (admin) Criar `{ code?, description?, coins, gems, maxUses? (null = ilimitado), startsAt?, expiresAt? }`; sem `code`, gera um `CE-XXXXXX` |
| POST | `/api/admin/promo/:id/deactivate` · `/activate` | (admin) Desativar/reativar código |

Erros do resgate: `400 promo_invalid_format`, `404 promo_not_found`,
`409 promo_inactive` / `promo_not_started` / `promo_exhausted`,
`410 promo_expired`, `401` sem login. Limite de usos é respeitado mesmo com
resgates simultâneos (incremento condicional em transação serializada +
`UNIQUE(promo_id, user_id)` + claim atômico `pending → applied`).

### Fidelidade saudável (marcos por tempo de conta)

| Método | Rota | Descrição |
|---|---|---|
| GET | `/api/me/loyalty` | (login) Idade da conta, marcos conquistados (7/30/90/180/365 dias + aniversários anuais), próximo marco, título/distintivo atuais e cosméticos desbloqueados (tema Veterano aos 90 dias, tema Aniversário Imperial aos 365). Persiste os desbloqueios em `loyalty_unlocks` |
| PUT | `/api/me/loyalty` | (login) Equipar `{ titleKey?, cosmetic? }` (só o que já foi conquistado; `null` volta ao automático) |

Sem pagamento e sem streak diário punitivo: o marco chega com o tempo de
conta, jogando no próprio ritmo. Título/distintivo também aparecem no
perfil público (`GET /api/players/:id`) e nos rankings.

### Compatibilidade cliente/servidor (cross-platform)

- O cliente envia `X-Client-Version` e compara a própria versão com
  `minClientVersion`/`latestClientVersion` de `/api/version` e `/health`,
  avisando o jogador quando há atualização ou quando ela é obrigatória.
- `POST /api/sync` com `X-Client-Version` abaixo do mínimo responde
  `426 { code: "client_outdated", minClientVersion, latestClientVersion }`
  sem gravar nada. Conflito entre aparelhos continua `409 sync_conflict`,
  sem sobrescrever em silêncio — o jogador escolhe qual versão vale.

### Métricas de negócio (admin)

| Método | Rota | Descrição |
|---|---|---|
| GET | `/api/admin/business-metrics` | (admin) Contas (total/novas 7d/30d), ativos DAU/WAU/MAU, sessões aproximadas (dias ativos por conta), retenção por coorte semanal (2ª semana), participação em eventos, satisfação, erros desde o boot, promo e marcos de fidelidade |

A atividade é um registro leve e agregado (`activity_days`: no máximo
1 linha por conta/dia, sem rastrear telas), coletado a partir da Fase 7;
`collectionStartedAt` marca o início e períodos sem dado suficiente vêm
rotulados (`sufficient: false`, valores `null` onde aplicável) — nenhum
número é estimado retroativamente nem inventado.

## Fase 10 — universo persistente / mundo vivo

Mundo global único e autoritativo no servidor (`server/world.mjs`, schema
v6). Relógio global pelo tempo do servidor: 1 dia do mundo = 1 hora real
(`WORLD_DAY_MS`), ano de 360 dias, estações de 90 dias. O avanço é
preguiçoso em lotes (máx. 720 dias por chamada; restante em
`calendar.pendingDays`) — não há loop contínuo e o relógio do cliente não
influencia o mundo. Civilizações/cidades são **simuladas e rotuladas**
(`simulated: true`). Nenhum jogador altera o estado global diretamente:
operações são validadas contra o save sincronizado, idempotentes e
auditadas. Detalhes e desenho em `docs/FASE10.md`.

| Método | Rota | Descrição |
|---|---|---|
| GET | `/api/world` | Retrato público do universo: `revision`, `calendar` (dia/mês/ano/estação/ciclo), `civilizations`, `cities`, `markets` (preço/oferta/demanda/tendência/histórico 60d), `relations`, `events`, `environment`, `projects`, `news`, `history`. Query: `sinceRevision` (→ `changesSince`), `category`, `region`, `historyLimit`. Autenticado inclui `player` (preparo, última revisão, contribuições, resgates) |
| POST | `/api/world/trade` | (login) `{ resource, quantity, side: 'buy'\|'sell', idempotencyKey }` — compra/vende commodity (`alimentos`, `energia`, `materias_primas`, `industriais`, `tecnologicos`, `estrategicos`) ao preço do servidor contra moedas/estoque do save sincronizado; sem save → `409`; repetir a chave não duplica |
| POST | `/api/world/projects/:id/contribute` | (login) `{ coins, idempotencyKey }` — contribui p/ projeto internacional coletivo debitando do save sincronizado |
| POST | `/api/world/projects/:id/claim` | (login) `{ idempotencyKey }` — resgata a recompensa proporcional uma única vez, só com projeto concluído e contribuição > 0 |
| POST | `/api/world/preparedness` | (login) `{ coins, idempotencyKey }` — investe em preparo p/ catástrofes (0–100, custo crescente por ponto) |
| POST | `/api/world/seen` | (login) `{ revision }` — registra a última revisão do mundo vista pelo jogador |
| GET | `/api/admin/world` | (admin) Resumo do universo + integridade (`validateWorldState`) |
| POST | `/api/admin/world/control` | (admin) `{ action: 'pause'\|'resume'\|'advance', days? }` — controle auditado; pausar não acumula salto ao retomar |

## Fase 11 — sociedade global entre jogadores

Sociedade autoritativa no servidor (`server/society.mjs`, schema v7,
migração aditiva com 30 tabelas `soc_*`). Todas as rotas exigem login;
mutações são transacionais, serializadas, idempotentes quando há chave e
auditadas. Economia só se move entre cidades sincronizadas/validadas ou
escrows em tabela — nada é criado do nada. Detalhes em `docs/FASE11.md`.

| Método | Rota | Descrição |
|---|---|---|
| GET | `/api/society/overview` | Resumo: perfil, reputação, limites, preços de referência, pendências, organizações recomendadas, eventos globais, nota de honestidade |
| GET/PUT | `/api/society/profile/me` | Perfil global próprio; PUT atualiza nome/avatar seguro/título/bio/região/especialização/privacidade por campo/mentor |
| GET | `/api/society/players/:id` | Perfil público filtrado pela privacidade e bloqueio |
| GET/POST | `/api/society/orgs` | Lista / cria organização (7 tipos, até 5 por jogador) |
| POST | `/api/society/orgs/:id/request\|invite\|leave` | Pedir entrada, convidar, sair (líder transfere antes) |
| POST | `/api/society/orgs/requests/:id/accept\|decline` | Responder pedido/convite |
| POST | `/api/society/orgs/:id/members/:userId/promote\|demote\|kick\|transfer` | Hierarquia com regras de papel |
| GET/POST | `/api/society/orgs/:id/proposals` | Governança: propostas com quórum/prazo |
| POST | `/api/society/proposals/:id/vote\|close` | Votar / encerrar (nunca transfere recursos) |
| GET | `/api/society/market` | Marketplace internacional: ordens, contraofertas, histórico, referências |
| POST | `/api/society/market/orders` | Ordem de compra/venda com escrow e faixa de preço 0,5×–2,0× |
| POST | `/api/society/market/orders/:id/accept\|cancel\|counter` | Aceitar (parcial ok), cancelar (devolve escrow), contraoferta |
| POST | `/api/society/market/counteroffers/:id/accept\|decline` | Executar/recusar contraoferta |
| POST | `/api/society/market/tx/:id/rate\|dispute` | Avaliar transação real / abrir disputa (7 dias) |
| GET/POST | `/api/society/contracts` | Contratos comerciais (escrow, etapas, multa pré-acordada) |
| POST | `/api/society/contracts/:id/accept\|decline\|deliver\|break` | Ciclo do contrato |
| POST | `/api/society/investments` + `/:id/accept\|decline\|settle` | Investimento entre impérios, risco explícito, sem garantia |
| GET/POST | `/api/society/treaties` + `/:id/accept\|decline\|counter\|end` | Diplomacia entre jogadores (efeitos limitados) |
| GET | `/api/society/influence` | Ranking de influência com fórmula transparente |
| GET/POST | `/api/society/projects` + `/:id/contribute` | Projetos coletivos; contribuição idempotente, reembolso integral se expirar |
| GET | `/api/society/competitions` + POST `/:id/join\|claim` | 9 categorias, pontuação normalizada, recompensa cosmética |
| GET | `/api/society/global-events` + POST `/:id/contribute` | Eventos globais opcionais conectados ao mundo vivo |
| GET/POST | `/api/society/channels` + `/:id/messages\|invite` | Canais de organização/grupo, comunicados, denúncia via mensagens |
| GET | `/api/society/mentors` + POST `/api/society/mentorships` | Mentoria voluntária com limites |
| GET | `/api/society/reputation/me` + POST `/api/society/reputation/contest` | Reputação por fatos e contestação |
| POST | `/api/society/translate` | Glossário offline limitado PT/EN/ES (não é tradução completa) |
| GET | `/api/admin/society/overview` | (admin) Contagens, inflação, disputas, sinais antifraude, contestações, organizações |
| POST | `/api/admin/society/disputes/:id/resolve` | (admin) Reembolsar (limitado ao existente) ou rejeitar |
| POST | `/api/admin/society/fraud-flags/:id/review` | (admin) Revisar sinal (sem punição automática) |
| POST | `/api/admin/society/rep-contests/:id/decide` | (admin) Aceitar (reverte) ou rejeitar contestação |
| POST | `/api/admin/society/orgs/:id/suspend\|reactivate` | (admin) Gestão de organizações auditada |
| GET | `/api/admin/society/investigate/:userId` | (admin) Transferências, negociações, contratos, reputação e auditoria |
| PUT | `/api/admin/society/settings` | (admin) Taxas, faixas e limites configuráveis |
| POST | `/api/admin/society/global-events` / `competitions` | (admin) Criar evento global / competição |

## Fase 12 — geopolítica, defesa e conflitos abstratos

Conflitos são estratégicos/de gestão (tensão, embargo, sanção, bloqueio,
pressão): sem combate, sem destruição de cidade, sem roubo de progresso.
Sanção soma sobretaxa de exportação no marketplace internacional (teto
coordenado de 15% por alvo, reduzida pela proteção); cessação reverte.

| Método | Rota | Descrição |
|---|---|---|
| GET | `/api/geopolitics/map` | (público) Mapa político: 8 territórios fictícios, claims, blocos, rotas, estabilidade |
| GET | `/api/geopolitics/overview` | Meu império, influência+fórmula, territórios, disputas, conflitos, pactos, assembleia, crises, corrida tecnológica, inteligência, histórico, apelações, limites |
| PUT | `/api/geopolitics/policy` | Política externa (cooldown 24h; 1ª troca livre) |
| PUT | `/api/geopolitics/influence-opt-in` | Opt-in do ranking de influência |
| POST | `/api/geopolitics/invest` | Investir defesa/segurança/tecnologia (débito da cidade sincronizada, idempotente, catch-up tecnológico) |
| POST | `/api/geopolitics/territories/:id/claim` | Reivindicar percentual (fatia livre ou abre disputa) |
| POST | `/api/geopolitics/disputes/:id/action` | negociar/aceitar/recusar/mediar/arbitrar/compartilhar |
| POST | `/api/geopolitics/conflicts` + `/:id/action` | Conflito abstrato (máx. 3 ativos, cooldown 7d/par) e cessar/mediar/negociar |
| POST | `/api/geopolitics/pacts` + `/:id/action` | Pactos defesa/comércio/ciência/infraestrutura/ajuda/mediação; aceitar/recusar/sair |
| POST | `/api/geopolitics/assembly/resolutions` + `/:id/vote\|close` | Assembleia global; peso anti-manipulação; nunca transfere recursos |
| POST | `/api/geopolitics/crises/:id/aid` | Ajuda voluntária a crise (idempotente) |
| POST | `/api/geopolitics/aid` | Ajuda direta a jogador/civilização/fundo (registrada, sem criar recurso) |
| POST | `/api/geopolitics/appeals` | Apelação geopolítica |
| GET | `/api/admin/geopolitics/overview` | (admin) Contagens, disputas/conflitos/crises/apelações |
| POST | `/api/admin/geopolitics/appeals/:id/decide` | (admin) Decidir apelação com efeito real |
| POST | `/api/admin/geopolitics/conflicts/:id/cease` | (admin) Cessar conflito (moderação auditada) |
| POST | `/api/admin/geopolitics/crises` / `settings` | (admin) Criar crise; ajustar tetos/limites |

## Fase 13 — cooperação espacial multiplayer

Projetos conjuntos/estações compartilhadas/colonização coletiva/
competições científicas com escrow e prestígio por fatia; acordos de
exploração/parceria/comércio/ciência; comércio espacial direto com
escrow e taxa transparente. Nada é criado do nada (débito da cidade
sincronizada validada), nada destrói progresso; civilizações simuladas
são rotuladas (`simulated`). O programa espacial offline (agência,
missões, colônias, rotas) é local e não usa API.

| Método | Rota | Descrição |
|---|---|---|
| GET | `/api/space/map` | (público) Mapa estelar agregado: destinos, projetos por destino, acordos/ofertas ativos |
| GET | `/api/space/overview` | Meu prestígio/cidade, destinos, projetos+contribuintes/fatias, acordos, ofertas, ranking opt-in, histórico, planejado declarado |
| PUT | `/api/space/ranking-opt-in` | Opt-in do ranking público de prestígio espacial |
| POST | `/api/space/projects` | Abrir projeto conjunto (kind/destination/title/goalCoins) |
| POST | `/api/space/projects/:id/contribute` | Contribuir moedas (+recurso opcional) em escrow, idempotente; meta atingida distribui prestígio |
| POST | `/api/space/projects/:id/cancel` | Cancelar (dono/admin) com devolução integral do escrow |
| POST | `/api/space/agreements` | Propor acordo a jogador ou civilização simulada rotulada |
| POST | `/api/space/agreements/:id/accept\|reject\|end` | Aceitar/recusar (contraparte) ou encerrar (partes), sem penalidade |
| POST | `/api/space/trades` | Publicar oferta espacial com escrow de estoque, idempotente |
| POST | `/api/space/trades/:id/buy` | Comprar oferta (taxa transparente, idempotente) |
| POST | `/api/space/trades/:id/cancel` | Cancelar oferta com devolução do escrow |
| GET | `/api/admin/space/overview` | (admin) Contagens e configurações |
| PUT | `/api/admin/space/settings` | (admin) Ajustar limites (auditado) |


## Fase 14 — cooperação cósmica multiplayer

Megaconstruções coletivas/anéis orbitais/terraformação conjunta/alianças
interestelares/pesquisa cósmica com escrow e prestígio por fatia; acordos
entre jogadores e com civilizações simuladas rotuladas; organização
supraplanetária com resoluções e voto ponderado anti-manipulação que
nunca transfere recursos. Nada é criado do nada (débito da cidade
sincronizada validada), nada destrói progresso. A escala cósmica offline
(classificação, megaprojetos locais, energia, terraformação, colônias
distantes) é local e não usa API. Feature flag: `cosmicCooperation`.

| Método | Rota | Descrição |
|---|---|---|
| GET | `/api/cosmos/map` | (público) 5 sistemas fictícios rotulados, distância/recursos, projetos por sistema |
| GET | `/api/cosmos/overview` | Meu prestígio/cidade, tipos, sistemas, projetos+fatias, acordos, resoluções/votos, ranking opt-in, histórico, planejado declarado |
| POST | `/api/cosmos/projects` | Abrir projeto coletivo (kind/system/title/goalCoins/durationDays), sem débito na criação |
| POST | `/api/cosmos/projects/:id/contribute` | Contribuir moedas em escrow, idempotente; meta distribui prestígio por fatia |
| POST | `/api/cosmos/projects/:id/cancel` | Cancelar (dono/admin) com devolução integral do escrow |
| POST | `/api/cosmos/agreements` | Propor acordo a jogador ou civilização simulada rotulada |
| POST | `/api/cosmos/agreements/:id/accept\|reject\|end` | Aceitar/recusar (contraparte) ou encerrar (partes); disputa é mediação abstrata |
| POST | `/api/cosmos/resolutions` | Criar resolução supraplanetária |
| POST | `/api/cosmos/resolutions/:id/vote` | Votar (peso por idade da conta, um voto por conta) |
| POST | `/api/cosmos/resolutions/:id/close` | Encerrar e apurar (autor/admin ou após o prazo) |
| POST/PUT | `/api/cosmos/ranking-opt-in` | Opt-in do ranking público de prestígio cósmico |
| GET | `/api/admin/cosmos/overview` | (admin) Contagens, escrow aberto e configurações |
| POST | `/api/admin/cosmos/projects/:id/cancel` | (admin) Cancelar projeto devolvendo escrow (auditado) |
| PUT | `/api/admin/cosmos/settings` | (admin) Ajustar limites (auditado) |


## Fase 15 — civilizações autônomas

As 6 civilizações simuladas do mundo vivo evoluem no tick do servidor
(personalidade, tesouro/estoques/dívida, sociedade, diplomacia,
lideranças, objetivos, colônias); `/api/world` já expõe a visão completa
de cada civilização. Interação do jogador é autoritativa com
idempotência; ajuda transfere moedas entre a cidade sincronizada e o
tesouro da civilização; projeto conjunto tem escrow dos dois lados.
Civilizações são simuladas e rotuladas (`simulated`). Feature flag:
`autonomousCivilizations`.

| Método | Rota | Descrição |
|---|---|---|
| GET | `/api/civilizations` | (público) 6 civilizações completas, relações, personalidades, regras-base |
| GET | `/api/civilizations/:id` | (público) Detalhe + relações + cronologia da civilização |
| GET | `/api/civilizations/history?category=&civId=&limit=` | (público) Cronologia só de eventos reais, com filtros |
| GET | `/api/civilizations/overview` | Meu prestígio/cidade, civilizações, minhas relações, propostas, projetos conjuntos, ranking opt-in |
| POST | `/api/civilizations/:id/propose` | Proposta (alianca/tratado_comercial/cooperacao_cientifica/acordo_ambiental/solicitar_ajuda/oferecer_ajuda/organizacao/romper_tratado), avaliada por regras, idempotente |
| POST | `/api/civilizations/joint-projects` | Abrir projeto conjunto (civ entra com até metade do tesouro em escrow) |
| POST | `/api/civilizations/joint-projects/:id/contribute` | Contribuir moedas em escrow, idempotente; meta conclui e dá prestígio |
| POST | `/api/civilizations/joint-projects/:id/cancel` | Cancelar (dono) devolvendo escrow aos dois lados |
| POST | `/api/civilizations/ranking` | Opt-in do ranking público de prestígio diplomático |
| GET | `/api/admin/civilizations/summary` | (admin) Resumo das civilizações e contagens |

## Fase 16 — ecossistemas e biodiversidade

Ecossistemas regionais das 6 civilizações simuladas evoluem no tick do
servidor (cadeias ecológicas agregadas, clima ligado ao calendário/
estações, pressão conforme a personalidade, planetas fictícios
rotulados — vida nunca presumida); `/api/world` expõe a visão em
`ecosystems`. Interação do jogador é autoritativa com idempotência:
projetos de sustentabilidade com escrow da cidade sincronizada e
efeito real na região ao concluir; áreas protegidas debitam a cidade,
aumentam a participação protegida e declaram o limite econômico local.
Feature flag: `ecosystems`.

| Método | Rota | Descrição |
|---|---|---|
| GET | `/api/ecosystems` | (público) Relatório ambiental: índices, causas, regiões, planetas, série |
| GET | `/api/ecosystems/report` | (público) Mesmo relatório ambiental |
| GET | `/api/ecosystems/regions/:civId` | (público) Região ecológica de uma civilização simulada |
| GET | `/api/ecosystems/overview` | Meu prestígio/cidade, ecossistemas, meus projetos/áreas, ranking opt-in |
| POST | `/api/ecosystems/projects` | Abrir projeto de sustentabilidade (região/tipo/título/meta), idempotente |
| POST | `/api/ecosystems/projects/:id/contribute` | Contribuir moedas em escrow, idempotente; meta conclui, aplica efeito e dá prestígio |
| POST | `/api/ecosystems/projects/:id/cancel` | Cancelar (dono) devolvendo o escrow |
| POST | `/api/ecosystems/protected-areas` | Criar área protegida (débito da cidade sincronizada, teto de participação), idempotente |
| POST | `/api/ecosystems/protected-areas/:id/remove` | Remover proteção revertendo a participação (sem reembolso) |
| POST | `/api/ecosystems/ranking` | Opt-in do ranking público de prestígio ambiental |
| GET | `/api/admin/ecosystems/summary` | (admin) Resumo dos ecossistemas e contagens |


## Fase 17 — sociedade, cultura e desenvolvimento humano

Sociedade/cultura das 6 civilizações simuladas evoluem no tick do
servidor (educação, saúde, trabalho com automação/requalificação,
turismo, participação, crenças fictícias opcionais sem privilégio com
sociedade laica/plural padrão); `/api/world` expõe a visão em
`humanDevelopment`. Interação do jogador é autoritativa com
idempotência: projetos sociais/culturais com escrow da cidade
sincronizada e efeito real na civilização ao concluir. Feature flag:
`humanDevelopment`. ~Zero jogadores reais, declarado nas respostas.

| Método | Rota | Descrição |
|---|---|---|
| GET | `/api/human-development` | (público) Relatório: índices, fórmula, causas, civilizações, série |
| GET | `/api/human-development/report` | (público) Mesmo relatório |
| GET | `/api/human-development/civilizations/:id` | (público) Sociedade/cultura de uma civilização simulada |
| GET | `/api/human-development/overview` | Meu prestígio/cidade, desenvolvimento, meus projetos, ranking opt-in |
| POST | `/api/human-development/projects` | Abrir projeto social/cultural (civilização/tipo/título/meta), idempotente |
| POST | `/api/human-development/projects/:id/contribute` | Contribuir moedas em escrow, idempotente; meta conclui, aplica efeito e dá prestígio |
| POST | `/api/human-development/projects/:id/cancel` | Cancelar (dono) devolvendo o escrow |
| POST | `/api/human-development/ranking` | Opt-in do ranking público de prestígio social |
| GET | `/api/admin/human-development/summary` | (admin) Resumo de desenvolvimento humano e contagens |

## Fase 18 — tecnologias do futuro e transformação das civilizações

As 6 civilizações simuladas pesquisam 8 ramos do futuro gradualmente no
tick do servidor (IA supervisionada, robótica, biotecnologia
fictícia/abstrata, computação, energia futura, indústria, transporte e
urbanismo), implantam sistemas agregados e avançam pelas 5 novas eras;
`/api/world` expõe a visão em `futureTechnologies`. Interação do jogador
é autoritativa com idempotência: projetos tecnológicos conjuntos com
escrow da cidade sincronizada e efeito real na civilização ao concluir.
A IA recomenda e organiza sem retirar controle estratégico de ninguém e
nunca gasta gemas/dinheiro real. Feature flag: `futureTechnologies`.
~Zero jogadores reais, declarado nas respostas.

| Método | Rota | Descrição |
|---|---|---|
| GET | `/api/future-technologies` | (público) Relatório: índices, fórmula, causas, civilizações, eras, série |
| GET | `/api/future-technologies/report` | (público) Mesmo relatório |
| GET | `/api/future-technologies/civilizations/:id` | (público) Tecnologias/era de uma civilização simulada |
| GET | `/api/future-technologies/overview` | Meu prestígio/cidade, tecnologias, meus projetos, ranking opt-in |
| POST | `/api/future-technologies/projects` | Abrir projeto tecnológico conjunto (civilização/tipo/título/meta), idempotente |
| POST | `/api/future-technologies/projects/:id/contribute` | Contribuir moedas em escrow, idempotente; meta conclui, aplica efeito e dá prestígio |
| POST | `/api/future-technologies/projects/:id/cancel` | Cancelar (dono) devolvendo o escrow |
| POST | `/api/future-technologies/ranking` | Opt-in do ranking público de prestígio tecnológico |
| GET | `/api/admin/future-technologies/summary` | (admin) Resumo de tecnologias do futuro e contagens |

## Fase 19 — universo vivo, história dinâmica e organizações globais

O universo civilizacional consolidado evolui no tick do servidor (8
dimensões por civilização derivadas das Fases 15–18, vitalidade, fases
históricas, acontecimentos emergentes com causa, história consultável,
inteligência estratégica global e 5 organizações globais com programas e
resoluções); `/api/world` expõe a visão em `universe`. Interação do
jogador é autoritativa com idempotência: adesões, votação
anti-manipulação (1 voto por membro, peso igual com teto, unicidade no
banco) e programas coletivos com escrow da cidade sincronizada e efeito
real ao concluir. Personalização é guardada por usuário mas nunca
aplicada ao mundo compartilhado (`appliedToSharedWorld: false`) — sem
vantagem competitiva. Feature flag: `livingUniverse`. ~Zero jogadores
reais, declarado nas respostas.

| Método | Rota | Descrição |
|---|---|---|
| GET | `/api/universe` | (público) Universo: civilizações, dimensões, organizações, rankings, série |
| GET | `/api/universe/report` | (público) Mesmo relatório + inteligência estratégica global |
| GET | `/api/universe/timeline` | (público) Linha do tempo com filtros `category`/`civId` e busca `q` |
| GET | `/api/universe/civilizations/:id` | (público) Dimensões/fase/história de uma civilização simulada |
| GET | `/api/universe/organizations` | (público) Organizações, programas, resoluções e minhas adesões |
| GET | `/api/universe/overview` | Meu prestígio/adesões/personalização, universo, programas, ranking opt-in |
| POST | `/api/universe/organizations/:id/join` | Aderir a uma organização global |
| POST | `/api/universe/organizations/:id/leave` | Sair de uma organização global |
| POST | `/api/universe/resolutions/:orgId/vote` | Votar (membro, voto único anti-manipulação) |
| POST | `/api/universe/programs` | Abrir programa coletivo (organização/civilização/título/meta), idempotente |
| POST | `/api/universe/programs/:id/contribute` | Contribuir moedas em escrow, idempotente; meta conclui e dá prestígio |
| POST | `/api/universe/programs/:id/cancel` | Cancelar (dono) devolvendo o escrow |
| POST | `/api/universe/ranking` | Opt-in do ranking público de prestígio do universo |
| POST | `/api/universe/settings` | Personalização local validada (nunca aplicada ao mundo compartilhado) |
| GET | `/api/admin/universe/summary` | (admin) Resumo do universo e contagens |

## Fase 20 — expansão cósmica integrada

8 regiões interestelares fictícias evoluem no tick do servidor
(interesse das civilizações simuladas rotuladas, conhecimento
coletivo e descobertas por expedições simuladas espaçadas);
`/api/world` expõe a visão em `expansion`. Cartografia entre
jogadores é privada por padrão: mapa só aparece para outros com
`shared` **e** opt-in do dono (desligar revoga tudo). Competição por
oportunidades é regulada (reivindicação, janela de exploração,
mediação, administração compartilhada) com escrow da cidade
sincronizada, fatias com teto (rival simulada mantém ≥ 25%),
idempotência e reembolso de 90% na expiração/cancelamento (10% de
custo administrativo declarado); ninguém perde progresso. Feature
flag: `cosmicExpansion`. ~Zero jogadores reais, declarado nas
respostas.

| Método | Rota | Descrição |
|---|---|---|
| GET | `/api/expansion` | (público) Regiões, interesse simulado, histórico e contadores |
| GET | `/api/expansion/report` | (público) Mesmo relatório de exploração do servidor |
| GET | `/api/expansion/regions/:id` | (público) Detalhe de uma região fictícia |
| GET | `/api/expansion/overview` | Meu prestígio/opt-ins, meus mapas, mapas compartilhados opt-in, regulações, ranking opt-in |
| POST | `/api/expansion/privacy` | Opt-in de compartilhamento de mapa e ranking (desligar revoga mapas) |
| POST | `/api/expansion/chart` | Registrar mapa de região (conhecimento 0–100, compartilhado só com opt-in), idempotente |
| POST | `/api/expansion/claims` | Abrir regulação (região/modo/moedas em escrow), idempotente |
| POST | `/api/expansion/claims/:id/contribute` | Contribuir moedas em escrow, idempotente |
| POST | `/api/expansion/claims/:id/cancel` | Cancelar (dono) devolvendo 90% do escrow |
| GET | `/api/admin/expansion/summary` | (admin) Resumo da expansão e contagens |

## Fase 21 — civilizações ultraavançadas e pós-planetárias

As 6 civilizações simuladas rotuladas evoluem nos mesmos estágios
pós-planetários do cliente (mesma fórmula ponderada e mesmos tetos
por marcos, sem vantagem injusta), com colônias simuladas crescendo
só quando tecnologia/recursos do mundo sustentam; `/api/world` expõe
a visão em `postplanetary`. Cooperação entre jogadores reais são
projetos conjuntos (instituto científico, rede cultural,
investimento interestelar, patrimônio, governança distribuída) com
escrow da cidade sincronizada, idempotência, conclusão concedendo
prestígio não comprável a todos os contribuintes e
expiração/cancelamento devolvendo 90% do escrow (10% de custo
administrativo declarado). Ranking e estágio só aparecem com opt-in
(privacidade padrão); o estágio declarado é lido do save
sincronizado, nunca de alegação do cliente. Feature flag:
`postPlanetary`. ~Zero jogadores reais, declarado nas respostas.

| Método | Rota | Descrição |
|---|---|---|
| GET | `/api/postplanetary` | (público) Estágios, civilizações simuladas, histórico e contadores |
| GET | `/api/postplanetary/report` | (público) Mesmo relatório pós-planetário do servidor |
| GET | `/api/postplanetary/civilizations/:id` | (público) Detalhe de uma civilização simulada (capacidades/tetos/estágio) |
| GET | `/api/postplanetary/overview` | Meu prestígio/opt-ins/estágio do save, projetos conjuntos, ranking opt-in |
| POST | `/api/postplanetary/privacy` | Opt-in de ranking e compartilhamento |
| POST | `/api/postplanetary/projects` | Criar projeto conjunto (tipo/título/moedas/meta em escrow), idempotente |
| POST | `/api/postplanetary/projects/:id/contribute` | Contribuir moedas em escrow, idempotente; meta conclui e dá prestígio |
| POST | `/api/postplanetary/projects/:id/cancel` | Cancelar (dono) devolvendo 90% do escrow |
| GET | `/api/admin/postplanetary/summary` | (admin) Resumo pós-planetário e contagens |

## Fase 22 — megaconstruções cósmicas e escala astronômica

As 6 civilizações simuladas rotuladas progridem no mesmo catálogo de
8 estruturas de escala astronômica fictícias do cliente (enxame de
coletores, rede de estações, plataforma de pesquisa, complexo
industrial orbital, habitat gigantesco, anel habitacional, centro
energético estelar, esfera de coleta), mesmos tetos e gating por
tecnologia/recursos do mundo, sem vantagem injusta; `/api/world`
expõe a visão em `megastructures`. Construção colaborativa entre
jogadores reais usa escrow da cidade sincronizada, idempotência com
fingerprint e mutex; contribuições individuais e shares transparentes;
conclusão distribui prestígio não comprável **proporcional** às
contribuições e devolve o excedente acima da meta; suspender pausa
prazo/contribuições, retomar é grátis e cancelar/expirar (30 dias)
devolve 90% do escrow (10% administrativo declarado) — regra exibida
nas respostas (`cancelRule`). Ranking só com opt-in; estágio/estruturas
declarados são lidos do save sincronizado. Feature flag:
`cosmicMegastructures`. ~Zero jogadores reais, declarado nas respostas.

| Método | Rota | Descrição |
|---|---|---|
| GET | `/api/megastructures` | (público) Catálogo, civilizações simuladas, histórico e contadores |
| GET | `/api/megastructures/report` | (público) Mesmo relatório de megaconstruções do servidor |
| GET | `/api/megastructures/civilizations/:id` | (público) Detalhe de uma civilização simulada (construídas/projeto/prestígio) |
| GET | `/api/megastructures/overview` | Meu prestígio/opt-ins/estágio e estruturas do save, projetos com shares, ranking opt-in |
| POST | `/api/megastructures/privacy` | Opt-in de ranking e compartilhamento |
| POST | `/api/megastructures/projects` | Criar megaconstrução colaborativa (tipo/título/moedas/meta em escrow), idempotente |
| POST | `/api/megastructures/projects/:id/contribute` | Contribuir moedas em escrow, idempotente; meta conclui com benefícios proporcionais |
| POST | `/api/megastructures/projects/:id/suspend` | Suspender (dono): pausa prazo e contribuições |
| POST | `/api/megastructures/projects/:id/resume` | Retomar (dono), sem custo |
| POST | `/api/megastructures/projects/:id/cancel` | Cancelar (dono) devolvendo 90% do escrow proporcional |
| GET | `/api/admin/megastructures/summary` | (admin) Resumo das megaconstruções e contagens |

## Fase 23 — fenômenos cósmicos e ciência avançada

As 6 civilizações simuladas rotuladas progridem em centros
científicos, pesquisas, fenômenos conhecidos, descobertas raras e
prestígio sob os mesmos tetos/gating do jogador, sem vantagem;
`/api/world` expõe a visão em `phenomena`. Ciência colaborativa
entre jogadores reais (4 tipos: atlas de fenômenos, rede de
pulsares, banco de materiais exóticos, interferômetro galáctico)
usa escrow da cidade sincronizada, idempotência com fingerprint e
mutex; shares e `ipSharePct` (propriedade intelectual fictícia)
transparentes e proporcionais às contribuições; conclusão divide
prestígio não comprável, pontos de ciência creditados no pool
existente do save (tetos declarados) e o excedente acima da meta;
suspender pausa prazo/contribuições, retomar é grátis e
cancelar/expirar devolve 90% do escrow — regras exibidas nas
respostas (`cancelRule`, `ipRule`). Ranking só com opt-in;
estágio/centros/descobertas/pesquisas declarados são lidos do save
sincronizado. Schema v19 aditivo (`phen23_*`). Feature flag:
`cosmicPhenomena`. ~Zero jogadores reais, declarado nas respostas.

| Método | Rota | Descrição |
|---|---|---|
| GET | `/api/phenomena` | (público) Catálogo de projetos, civilizações simuladas, histórico e regras |
| GET | `/api/phenomena/report` | (público) Mesmo relatório de fenômenos/ciência do servidor |
| GET | `/api/phenomena/civilizations/:id` | (público) Detalhe de uma civilização simulada (centros/pesquisas/descobertas/prestígio) |
| GET | `/api/phenomena/overview` | Meu prestígio/opt-ins/estágio, centros/descobertas/pesquisas do save, projetos com shares/IP, ranking opt-in |
| POST | `/api/phenomena/privacy` | Opt-in de ranking e compartilhamento |
| POST | `/api/phenomena/projects` | Criar projeto de ciência colaborativa (tipo/título/moedas/meta em escrow), idempotente |
| POST | `/api/phenomena/projects/:id/contribute` | Contribuir moedas em escrow, idempotente; meta conclui dividindo prestígio/ciência/excedente nas shares |
| POST | `/api/phenomena/projects/:id/suspend` | Suspender (dono): pausa prazo e contribuições |
| POST | `/api/phenomena/projects/:id/resume` | Retomar (dono), sem custo |
| POST | `/api/phenomena/projects/:id/cancel` | Cancelar (dono) devolvendo 90% do escrow proporcional |
| GET | `/api/admin/phenomena/summary` | (admin) Resumo de fenômenos/ciência e contagens |

## Fase 24 — governança cósmica e ordem universal

As 6 civilizações simuladas rotuladas participam de 6 organizações
interestelares simuladas (uma por tipo) sob os mesmos quóruns,
pesos e tetos do jogador, sem vantagem; `/api/world` expõe a visão
em `governance`. Entre jogadores reais: organizações com fundo
coletivo e ledger auditável (saldo após cada operação), assembleias
com quórum/maioria/prazo e peso anti-manipulação (idade da conta e
tempo de adesão 0,25→0,5→1, contribuição até +0,5,
representante/líder +0,25, teto 1,75 e concentração ≤25% com 4+
membros; abaixo disso 100/n). **Votação nunca transfere recursos
automaticamente**: orçamento aprovado apenas autoriza; gastar exige
ação explícita dentro do saldo contribuído voluntariamente, com
teto de 60% do fundo por operação. Leis vigentes têm efeitos reais
limitados na camada (ex.: comércio justo reduz taxa de projetos de
10% para 5%). Projetos coletivos em escrow com shares
proporcionais; conclusão divide prestígio não comprável, ciência no
pool existente e excedente; cancelar/expirar devolve 90% (95% com
comércio justo). Tratados aceitam contraproposta; sanções abstratas
têm teto coordenado de 15% e são reversíveis; disputas resolvem
diplomaticamente. Heurísticas geram flags para revisão humana sem
punição automática, com apelação e revisão admin. Cleanup de conta
liquida projetos, devolve escrow e dissolve organizações próprias
distribuindo o fundo. Ranking só com opt-in; estágio/organizações/
leis declarados são lidos do save sincronizado. Schema v20 aditivo
(`gov24_*`). Feature flag: `cosmicGovernance`. ~Zero jogadores
reais, declarado nas respostas.

| Método | Rota | Descrição |
|---|---|---|
| GET | `/api/governance` | (público) Organizações/civilizações simuladas, catálogos, regras e estabilidade |
| GET | `/api/governance/report` | (público) Mesmo relatório de governança do servidor |
| GET | `/api/governance/civilizations/:id` | (público) Detalhe de uma civilização simulada |
| GET | `/api/governance/overview` | Meu prestígio/opt-ins/dados do save, organizações, propostas, projetos, acordos, flags, histórico e ranking opt-in |
| POST | `/api/governance/privacy` | Opt-in de ranking |
| POST | `/api/governance/orgs` | Fundar organização (tipo/nome/moedas ao fundo), idempotente |
| POST | `/api/governance/orgs/:id/join` / `leave` | Aderir / sair (liderança com membros não abandona) |
| POST | `/api/governance/orgs/:id/contribute` | Contribuir voluntariamente ao fundo, idempotente, com tetos |
| POST | `/api/governance/orgs/:id/representative` | Definir representante |
| POST | `/api/governance/orgs/:id/proposals` | Propor lei/revogação/orçamento/projeto/regulamento/eleição |
| POST | `/api/governance/orgs/:id/projects` | Criar projeto coletivo (moedas próprias e/ou fatia autorizada do fundo), idempotente |
| POST | `/api/governance/proposals/:id/vote` | Votar sim/não/abstenção (trocável até encerrar) |
| POST | `/api/governance/proposals/:id/close` | Encerrar assembleia (prazo ou todos votaram) |
| POST | `/api/governance/projects/:id/contribute` | Contribuir em escrow, idempotente |
| POST | `/api/governance/projects/:id/cancel` | Cancelar (liderança) devolvendo 90%/95% do escrow |
| POST | `/api/governance/treaties` | Propor tratado a outro jogador |
| POST | `/api/governance/agreements/:id/respond` | Aceitar/contrapropor/recusar tratado |
| POST | `/api/governance/agreements/:id/lift` | Levantar sanção / encerrar tratado |
| POST | `/api/governance/agreements/:id/resolve` | Resolver disputa diplomaticamente |
| POST | `/api/governance/sanctions` | Sanção abstrata limitada (teto coordenado de 15%) |
| POST | `/api/governance/disputes` | Abrir disputa diplomática |
| POST | `/api/governance/flags/:id/appeal` | Apelar de flag de heurística |
| GET | `/api/admin/governance/summary` | (admin) Resumo de governança e contagens |
| POST | `/api/admin/governance/flags/:id/review` | (admin) Revisar flag (arquivar/manter aviso, sem punição automática) |

## Fase 25 — regiões e redes cósmicas

Camada regional sobre estruturas F14/F22 (sem catálogo novo de
estruturas gigantes). Escrow/idempotência/mutex; cancelamento
devolve 90% do escrow; comércio entre jogadores move recurso em
escrow e paga o vendedor menos taxa de 2% (sink declarado);
replay idempotente não cobra duas vezes. Schema v21 aditivo
(`reg25_*`). Feature flag: `cosmicRegions`. ~Zero jogadores reais,
declarado nas respostas.

| Método | Rota | Descrição |
|---|---|---|
| GET | `/api/regions25` | (público) Regiões, catálogos de rede, regras, civilizações simuladas e projetos |
| GET | `/api/regions25/report` | (público) Mesmo relatório regional do servidor |
| GET | `/api/regions25/civilizations/:id` | (público) Detalhe regional de uma civilização simulada |
| GET | `/api/regions25/overview` | Meu prestígio/opt-in/regiões declaradas do save, projetos, ofertas comerciais, histórico e ranking opt-in |
| POST | `/api/regions25/privacy` | Opt-in de ranking |
| POST | `/api/regions25/projects` | Criar projeto de rede cooperativo (tipo/região/moedas), idempotente |
| POST | `/api/regions25/projects/:id/contribute` | Contribuir em escrow, idempotente |
| POST | `/api/regions25/projects/:id/suspend` / `resume` | Suspender/retomar (dono) |
| POST | `/api/regions25/projects/:id/cancel` | Cancelar devolvendo 90% do escrow |
| POST | `/api/regions25/trade` | Criar oferta comercial (recurso do save em escrow), idempotente |
| POST | `/api/regions25/trade/:id/buy` | Comprar oferta (recurso ao comprador, vendedor menos 2%), idempotente |
| POST | `/api/regions25/trade/:id/cancel` | Cancelar oferta devolvendo o recurso |
| GET | `/api/admin/regions25/summary` | (admin) Resumo regional e contagens |

## Fase 26 — tempo universal

Tempo de longuíssimo prazo autoritativo no mundo vivo (tick mensal;
900 dias universais por mês do mundo) + projetos cooperativos
temporais. Escrow/idempotência/mutex; cancelar/expirar devolve 90%
do escrow; concluir distribui prestígio proporcional e devolve o
excedente; ranking só com opt-in. Schema v22 aditivo (`deep26_*`).
Feature flag: `universalTime`. ~Zero jogadores reais, declarado nas
respostas; velocidade temporal local não altera o servidor.

| Método | Rota | Descrição |
|---|---|---|
| GET | `/api/deeptime26` | (público) Ano/era universal, estrelas, recursos, civilizações simuladas e projetos |
| GET | `/api/deeptime26/report` | (público) Mesmo relatório temporal do servidor |
| GET | `/api/deeptime26/timeline` | (público) Linha do tempo universal do servidor |
| GET | `/api/deeptime26/overview` | Meu prestígio/opt-in, projetos, histórico e ranking opt-in |
| POST | `/api/deeptime26/privacy` | Opt-in de ranking |
| POST | `/api/deeptime26/projects` | Criar projeto temporal cooperativo (tipo/moedas), idempotente |
| POST | `/api/deeptime26/projects/:id/contribute` | Contribuir em escrow, idempotente |
| POST | `/api/deeptime26/projects/:id/suspend` / `resume` | Suspender/retomar (dono) |
| POST | `/api/deeptime26/projects/:id/cancel` | Cancelar devolvendo 90% do escrow |
| GET | `/api/admin/deeptime26/summary` | (admin) Resumo temporal e contagens |

## Fase 27 — autonomia do universo

Agentes simulados no mundo vivo (tick mensal determinístico, decisões
com motivo/consequência, sem criar recurso) + projetos cooperativos
de autonomia. Escrow/idempotência/mutex; cancelar/expirar devolve 90%
do escrow; concluir distribui prestígio proporcional e devolve o
excedente; ranking só com opt-in. Schema v23 aditivo (`auto27_*`).
Feature flag: `universeAutonomy`. ~Zero jogadores reais e civilizações
simuladas rotuladas nas respostas; IA por regras internas, sem API
externa/paga; controles locais do jogador não alteram o servidor.

| Método | Rota | Descrição |
|---|---|---|
| GET | `/api/autonomy27` | (público) Agentes simulados, decisões, emergentes e projetos |
| GET | `/api/autonomy27/report` | (público) Mesmo relatório de autonomia do servidor |
| GET | `/api/autonomy27/decisions` | (público) Decisões recentes com motivo/consequência |
| GET | `/api/autonomy27/overview` | Meu prestígio/opt-in, projetos, histórico e ranking opt-in |
| POST | `/api/autonomy27/privacy` | Opt-in de ranking |
| POST | `/api/autonomy27/projects` | Criar projeto de autonomia cooperativo (tipo/moedas), idempotente |
| POST | `/api/autonomy27/projects/:id/contribute` | Contribuir em escrow, idempotente |
| POST | `/api/autonomy27/projects/:id/suspend` / `resume` | Suspender/retomar (dono) |
| POST | `/api/autonomy27/projects/:id/cancel` | Cancelar devolvendo 90% do escrow |
| GET | `/api/admin/autonomy27/summary` | (admin) Resumo de autonomia e contagens |

## Fase 28 — economia, sociedade e governança universal

Camada universal no mundo vivo (tick mensal determinístico, mercados
inter-regionais derivados dos mercados do mundo, civilizações
simuladas rotuladas nos mesmos tetos, desenvolvimento humano,
integração com transferência entre tesouros existentes e crises de
governança com causa) + projetos cooperativos universais.
Escrow/idempotência/mutex; cancelar/expirar devolve 90% do escrow;
concluir distribui prestígio proporcional e devolve o excedente;
ranking só com opt-in. Schema v24 aditivo (`uni28_*`). Feature flag:
`universalGovernance`. ~Zero jogadores reais e civilizações
simuladas rotuladas nas respostas; políticas/orçamento do cliente são
locais e não alteram o servidor.

| Método | Rota | Descrição |
|---|---|---|
| GET | `/api/universal28` | (público) Mercados, civilizações, crises, decisões e projetos |
| GET | `/api/universal28/report` | (público) Mesmo relatório universal do servidor |
| GET | `/api/universal28/decisions` | (público) Decisões recentes com motivo/consequência |
| GET | `/api/universal28/overview` | Meu prestígio/opt-in, projetos, histórico e ranking opt-in |
| POST | `/api/universal28/privacy` | Opt-in de ranking |
| POST | `/api/universal28/projects` | Criar projeto universal cooperativo (tipo/moedas), idempotente |
| POST | `/api/universal28/projects/:id/contribute` | Contribuir em escrow, idempotente |
| POST | `/api/universal28/projects/:id/suspend` / `resume` | Suspender/retomar (dono) |
| POST | `/api/universal28/projects/:id/cancel` | Cancelar devolvendo 90% do escrow |
| GET | `/api/admin/universal28/summary` | (admin) Resumo universal e contagens |

## Fase 29 — consolidação e diagnóstico interno

Sem rotas novas para jogadores: a consolidação do cliente (auditoria
do próprio save, perfil adaptativo, compactação) é local/offline. O
diagnóstico interno é **somente admin** (401 sem login, 403 jogador):
sistemas com classificação/evidências, contas/saves, economia
agregada, integridade do mundo vivo, desempenho da instância,
cenários de estresse declarados e execuções registradas. Schema v25
aditivo (`diag29_runs`, retenção de 100). Feature flag:
`consolidation`. O arquivo único é servido com gzip + ETag/304.

| Método | Rota | Descrição |
|---|---|---|
| GET | `/api/admin/diagnostics29` | (admin) Diagnóstico interno consolidado |
| POST | `/api/admin/diagnostics29/run` | (admin) Executar e registrar diagnóstico |
