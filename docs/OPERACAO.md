# City Empire — Operação contínua (Fase 6)

> **Estado real (13/12/2026):** o jogo **ainda não foi lançado nem
> deployado**. Não há jogadores reais, servidor público, AAB nem conta
> Google Play. Esta fase entrega a **estrutura de operação pronta e testada
> localmente** (versão 1.1.1-beta), para ligar no dia do deploy. Nenhum
> número deste documento é métrica de produção; onde há estimativa, está
> escrito que é estimativa e qual é a premissa.

## 1. Auditoria operacional

### Arquitetura atual (verificado no código)

- **Cliente:** jogo web vertical em JavaScript + Canvas 2D, zero
  dependências, arquivo único `city-empire.html` gerado por
  `tools/build.mjs` a partir dos módulos em `src/` (dados, simulação pura,
  renderização, interface, cliente online). Offline completo; save local
  versionado (v3) com migração de versões antigas.
- **Backend:** Node 24 puro em `server/` (sem framework), instância única.
  Serve o jogo, a API `/api/*` e o painel `/admin` separado. Banco:
  SQLite local (`node:sqlite`) ou Postgres via `DATABASE_URL` (Neon),
  mesmo schema (v4) e mesma interface; migrações aditivas e numeradas.
- **Sistemas online prontos no servidor local:** contas (e-mail/senha,
  convidado, vínculo, recuperação por código, exclusão/exportação LGPD),
  sincronização com revisão/conflito/idempotência e histórico de revisões,
  eventos pelo relógio do servidor, rankings, social, alianças,
  marketplace atômico, mensagens, ligas, diplomacia, comunidade, notícias,
  tickets, notificações na caixa do jogo, moderação com apelação,
  experimentos A/B, telemetria econômica e monitoramento com alertas.
- **Deploy preparado, não executado:** `render.yaml` (Render free,
  Virgínia), `Dockerfile`, `docs/DEPLOY.md`. Bloqueio: falta o Joao criar
  o repositório privado `city-empire` no GitHub e liberar o App (criação
  pela API falhou com 403). O deploy Render + Neon já foi autorizado.

### Estabilidade verificada (medido, não estimado)

- **109/109 testes automatizados** (`npm test`, ~7 s neste ambiente):
  simulação/economia, backend com servidor real, caminho Postgres
  (emulado com pg-mem — **não** contra o Neon real), Fases 4, 5 e 6.
- Tick de simulação com 200 edifícios abaixo de 1 ms nas medições
  anteriores; renderização leve com qualidade adaptativa.
- Backup lógico com checksum e **restauração testada** (apagar dados →
  restaurar → íntegros), rotação de arquivos e backup automático
  agendável — ver `docs/RECUPERACAO.md`.
- Balanceamento por simulação automatizada de 14 dias (Fase 4):
  progressão sem parede e sem dinheiro real. **Sem playtest humano** —
  o ritmo real só se confirma com jogadores.

### Limitações e riscos conhecidos

| Limitação | Impacto | Mitigação / quando resolve |
|---|---|---|
| Sem deploy | Multiplayer, sync e eventos não existem para jogadores reais | Criar repositório → deploy autorizado (Render + Neon) |
| Instância única | Métricas/alertas/rate-limit em memória; não escala horizontalmente | Suficiente para beta; Redis/fila só com demanda real |
| Economia do cliente | Servidor valida limites e recompensas online, mas não é simulação autoritativa completa | Documentado em `docs/SEGURANCA.md`; endurecer com dados reais de abuso |
| Render free dorme | Primeira requisição pode demorar dezenas de segundos | Jogo offline não é afetado; plano pago se o beta crescer |
| Disco efêmero no Render free | Backup em disco local some no redeploy | Banco no Neon + backup lógico exportado para fora do servidor |
| Sem AAB/Play/Billing/AdMob | Sem loja, compras ou anúncios reais | Fases de publicação; nada disso é simulado |
| Sem aparelhos reais/playtest | Desempenho e ritmo não validados em campo | Teste em Android real antes de abrir para o público |
| Textos novos só em PT-BR | Painéis recentes não traduzidos EN/ES | Traduzir antes de divulgar fora do Brasil |

### Custos de infraestrutura (premissas explícitas)

- **Hoje: R$ 0.** Nada está deployado; desenvolvimento local não custa.
- **Beta planejado: R$ 0 até os limites dos planos gratuitos** do Render
  (serviço web free) e do Neon (Postgres free). Premissa: poucos
  jogadores de teste, instância única, sem domínio próprio, sem e-mail
  transacional, sem push.
- **O que passa a custar quando crescer** (valores **a confirmar nos
  painéis** no momento da contratação — não inventamos preços aqui):
  serviço web pago para não dormir/escalar, banco maior/backup do Neon,
  domínio próprio, serviço de e-mail (SMTP) para recuperação de senha,
  conta Google Play Developer (taxa única da loja), e eventualmente
  monitoramento externo. Regra: **só contratar com demanda medida**
  (alertas de latência/erro e crescimento do banco no painel de operação
  são o gatilho, não achismo).
- **Alertas de custo:** acompanhar uso no painel do Render e do Neon
  semanalmente no beta; definir teto de gasto nos provedores que
  oferecerem esse controle e registrar a revisão em `docs/ROADMAP.md`.

## 2. Monitoramento (implementado e testado localmente)

- `GET /health` aprofundado: banco respondendo, versão, ambiente,
  dialeto e versão do schema (503 se o banco cair) — é o health check
  do Render.
- Métricas em memória desde o boot: requisições, erros e taxa de erro,
  latência média e **p95**, erros/contagens por rota, falhas de
  autenticação, sincronizações e conflitos, rate-limit acionado.
- Painel admin → **Operação**: ambiente, banco e tamanho, alertas,
  backups, telemetria econômica, satisfação e experimentos.
- **Alertas por limiar configurável** (variáveis `ALERT_*`): taxa de
  erros, latência p95, falhas de auth e conflitos de sync, com
  severidade, deduplicação por cooldown, reconhecimento pelo admin e
  **webhook opcional** (`ALERT_WEBHOOK_URL`, POST JSON) para aviso
  externo. Sem webhook configurado, nenhum aviso externo é fingido:
  o alerta fica visível no painel.
- Logs estruturados em JSON por requisição (método, rota, status, ms),
  sem dados pessoais desnecessários.
- **Não existe ainda:** monitoramento externo de disponibilidade
  (uptime), APM, coleta de crash do cliente nem métricas de aparelhos.
  Entram depois do deploy, se a demanda justificar.

## 3. Manutenção recorrente necessária

| Rotina | Frequência sugerida | Como |
|---|---|---|
| Conferir alertas e saúde | Diária no beta | Painel admin → Operação; `/health` |
| Backup e teste de restauração | Automático (6h) + restauração testada mensal | `docs/RECUPERACAO.md` |
| Revisar denúncias/apelações/tickets | Diária no beta | Painel admin → Moderação/Tickets |
| Triagem de sugestões | Semanal | Painel admin → sugestões (categoria/triagem) |
| Revisar telemetria econômica | Semanal | Painel admin → Operação; `npm run balance` |
| Atualizar dependências | Mensal | `npm outdated`/`npm audit` (ver §6) + testes |
| Revisar custos Render/Neon | Semanal no beta | Painéis dos provedores |
| Publicar evento/notícia | Conforme calendário | `docs/CALENDARIO-CONTEUDO.md` |
| Revisão de segurança/LGPD | A cada release relevante | `docs/SEGURANCA.md`, `docs/PRIVACIDADE.md` |

## 4. Prioridades (ordenadas)

1. **Destravar o deploy** (repositório GitHub) e validar tudo na URL
   pública — sem isso, operação é só estrutura.
2. **Playtest do Joao** e teste em Android real (ritmo, toque, desempenho).
3. **Backup externo real** no dia do deploy (Neon + cópia fora do servidor)
   e restauração ensaiada em ambiente de homologação.
4. Conta Google Play + AAB assinado + testes internos/fechados.
5. Só depois: monetização/anúncios (se entrarem), módulos 5.3–5.7 e
   escala de infraestrutura conforme demanda medida.

## 5. Compatibilidade Android (plano de acompanhamento)

- **Hoje:** o jogo roda no navegador Android (arquivo único ou URL) e a
  qualidade adaptativa já existente reduz efeitos em aparelhos fracos,
  com economia de bateria e escala de interface configuráveis.
  **Nenhum aparelho real foi testado** — as verificações visuais são
  Chromium headless em 390×844 e tamanhos próximos.
- **Antes de publicar:** matriz mínima de aparelhos reais (entrada,
  intermediário, topo de linha; Android antigo e atual), telas
  360×640/390×844/tablet, desempenho com cidade grande, toque/pinça,
  vibração, retorno do segundo plano e progresso offline.
- **Publicação:** Capacitor gera o AAB assinado (configuração pronta,
  `docs/GOOGLE-PLAY.md`); trilhas interna → fechada → aberta com
  monitoramento de crash/ANR no Play Console e reversão por release.
- **Acompanhamento contínuo:** a cada release, conferir compatibilidade
  declarada, tamanho do pacote, permissões mínimas e comportamento em
  Android novo; registrar resultados reais — nunca presumir aparelho.
