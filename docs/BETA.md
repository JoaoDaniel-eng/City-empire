# City Empire — Beta fechado (Fase 3)

Versão identificada no jogo e no servidor: **0.3.0-beta**
(tela inicial, painel Online, `/health`, `/api/version`).

## Canal de feedback

Dentro do jogo: **Online → Suporte** (suporte, feedback do beta ou reportar
erro). A equipe responde pelo painel `/admin` e o jogador recebe aviso na
caixa de notificações. Sem compras reais para participantes do beta.

## Checklist do beta

### Já testado automaticamente (nesta entrega)

- [x] Cadastro, login, logout com revogação, recuperação por código
- [x] Modo convidado e vinculação preservando progresso
- [x] Sincronização inicial, após alterações e recuperação em outro login
- [x] Conflito de revisão (409) sem sobrescrever + escolha do jogador
- [x] Anti-duplicação: idempotência de sync e de resgate de recompensa
- [x] Evento online (relógio do servidor), progresso, resgate único, ranking
- [x] Social: busca, amizade, visita somente leitura, presente com limite,
      bloqueio, denúncia, perfil privado
- [x] Rankings validados no servidor; notícias; tickets; notificações e
      preferências
- [x] Painel admin e permissões (jogador comum recebe 403)
- [x] Segurança das APIs: sem token, token inválido, rate limit, corpo
      gigante, save adulterado rejeitado
- [x] Exclusão de conta e exportação de dados (LGPD)
- [x] Compatibilidade com save da Fase 1 (v1 migra) e Fases 1–2 intactas
- [x] Caminho Postgres (adaptador real sobre Postgres emulado, pg-mem)
- [x] Verificação visual mobile dos painéis online e do admin, sem erros
      de console, com sincronização real contra o servidor local

### Pendente (depende de deploy/aprovação ou de aparelhos reais)

- [ ] Deploy real Render + Neon e teste de ponta a ponta na URL pública
      (passos exatos em `docs/DEPLOY.md`)
- [ ] Teste de carga (muitos jogadores simultâneos) e de sono/acordar do
      plano gratuito do Render
- [ ] Compatibilidade em aparelhos Android variados (sem SDK aqui; APK é
      Fase 4)
- [ ] Rotina de backup/restauração do Neon exercitada
- [ ] Login com Google (OAuth), recuperação por e-mail (SMTP) e push
      Android (FCM) — integrações não configuradas, UI honesta sobre isso
- [ ] Balanceamento com playtest real dos participantes do beta

## Critério para sair do beta

Deploy estável na URL pública, ciclo conta→sync→conflito→evento validado
com jogadores reais, backup testado e nenhuma perda de progresso relatada.
Compras reais continuam fora até a validação comercial/técnica da Fase 4.
