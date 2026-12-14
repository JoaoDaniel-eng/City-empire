# City Empire — Manual administrativo (Fase 6)

Painel separado do jogo, em `/admin`, só para contas com papel `admin`.
O admin inicial nasce das variáveis `ADMIN_EMAIL`/`ADMIN_PASSWORD` no
primeiro boot (remova a senha do ambiente depois). Toda ação
administrativa fica na auditoria.

## Rotina diária (beta)

1. **Operação:** alertas abertos, latência p95, taxa de erros, tamanho
   do banco, backups recentes. Alerta reconhecido = alguém viu e está
   tratando; não reconheça para “limpar a tela”.
2. **Denúncias e recursos:** analisar, decidir e registrar. Punição
   proporcional: advertência → silêncio temporário → suspensão
   temporária, sempre com motivo visível ao jogador e direito a recurso.
3. **Tickets:** responder suporte/feedback/bug; bug confirmado vira
   registro em `docs/BUGS-CONHECIDOS.md` com gravidade.
4. **Satisfação e telemetria:** olhar tendência, não número isolado —
   e lembrar que, antes do deploy, são dados de teste.

## Eventos e notícias

- Criar evento com título, métrica, meta, recompensa e janela; anunciar
  em Notícias. Encerrar manualmente se algo der errado.
- Notícias: `news` (geral), `update` (nota de atualização),
  `maintenance` (manutenção programada/incidente).
- Calendário e regras de recompensa: `docs/CALENDARIO-CONTEUDO.md`.

## Moderação

- Filtro automático barra links, linguagem pesada e spam em mensagens,
  sugestões e tickets (termos extras em `FILTER_EXTRA_TERMS`).
- Denúncia → investigar histórico/auditoria → punição proporcional ou
  arquivar com registro. Recurso do jogador é decidido no painel
  (aceitar encerra a punição; manter registra a decisão).
- Marketplace/alianças: transações e ações ficam auditáveis; fraude
  confirmada segue a mesma escala de punições, sem apagar cidade de
  ninguém como “castigo”.

## Backup e incidentes

- Botão “Fazer backup agora” na Operação; automático por
  `BACKUP_INTERVAL_MS`. Procedimento completo e runbook de desastre em
  `docs/RECUPERACAO.md`.
- Cidade de jogador perdida: restaurar revisão anterior do save pelo
  suporte (API admin de revisões) e avisar o jogador.
- Incidente grave: conter, diagnosticar, recuperar, comunicar e
  registrar — nessa ordem.

## Experimentos A/B

- Criar com chave, hipótese e métrica antes de ligar; atribuição é
  determinística por conta. Pausar/encerrar registrando resultado e
  decisão. Nunca experimento para induzir gasto ou prejudicar jogador.

## O que o painel NÃO faz

- Não credita compra (Google Play não conectado), não envia e-mail nem
  push, não apaga cidade de jogador como punição e não altera saldo
  silenciosamente — recompensas passam pelos fluxos auditados.
