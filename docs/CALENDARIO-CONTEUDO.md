# City Empire — Calendário de conteúdo e eventos (Fase 6)

Estrutura pronta e semeada no servidor; datas são **relativas ao primeiro
boot/deploy** (o jogo ainda não foi lançado, então não há calendário com
datas reais de produção). Eventos rodam pelo relógio do servidor, com
progresso, ranking e recompensa resgatável uma única vez.

## Cadências semeadas automaticamente

| Cadência | Evento | Janela (relativa) | Objetivo | Recompensa |
|---|---|---|---|---|
| Semanal | Semana da Coleta | dias 0–7 | Coletar 500 moedas | 1.000 moedas, 5 gemas, 30 fichas |
| Mensal | Mês do Construtor | dias 0–30 | Construir 15 edifícios | 5.000 moedas, 15 gemas, 80 fichas |
| Sazonal | Festival da Cidade | dias 14–28 | População 300 | 8.000 moedas, 25 gemas, 150 fichas |
| Comunidade | Desafio Comunitário | dias 0–14 | Produzir 500 produtos | 3.000 moedas, 10 gemas, 60 fichas |
| Fundação | Festival da Fundação | já ativo no boot | Coletar 500 moedas | 1.000 moedas, 5 gemas, 20 fichas |

A semeadura é idempotente por `seed_key`: reiniciar o servidor não
duplica eventos. Novos eventos são criados pelo painel admin
(Operação/Eventos) ou por uma nova entrada de calendário no código
(`server/ops.mjs`, `contentCalendar`).

## Regras de conteúdo

- **Nada essencial é exclusivo permanente de evento:** recompensas são
  moedas, gemas e fichas; itens/edifícios de evento, quando existirem,
  retornam em edições futuras ou ficam obteníveis por outro caminho.
- Eventos não exigem pagamento nem presença diária obrigatória para
  acompanhar o conteúdo principal (GDD).
- Recompensas equilibradas com a economia medida por simulação; ajuste
  só com telemetria real depois do deploy (`docs/OPERACAO.md`).
- Desafios comunitários usam o sistema de eventos existente (progresso
  individual + ranking); meta coletiva global é evolução futura.
- Comemorações especiais e temporadas de ligas seguem o mesmo fluxo:
  criar no admin, anunciar em Notícias, encerrar e registrar resultado.
- Novos edifícios/gestores/regiões entram por release de conteúdo com
  checklist de `docs/RELEASES.md`, nunca por edição silenciosa no banco.
