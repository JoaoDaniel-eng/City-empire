# City Empire — Pontos fracos adiados: documento final da rodada (1.25.0-beta)

**Data:** 15/12/2026 · **Versão:** 1.25.0-beta **PUBLICADA e verificada em produção em 15/12/2026**
(schema v25, sem
mudança de banco) · **Fase 30 não iniciada** · **Custo da rodada: R$ 0** —
nenhum plano contratado, nenhuma conta externa criada, nenhuma mensagem ou
post enviado, nenhum código promocional criado em produção.

Joao decidiu terminar as fases primeiro e atacar depois os pontos fracos
registrados em `docs/FASE29.md`/`docs/AUDITORIA-PACOTE-25-29.md`. Esta rodada
fez isso em duas frentes: **A (código)** — entrada do jogador novo, servidor
dormindo mitigado, métricas locais, EN/ES da entrada
(`docs/PONTOS-FRACOS-1.25.md`); **B (pacotes/documentação)** — playtest,
lançamento, Android, retenção e esta decisão do servidor. Abaixo, o
antes/depois honesto de cada frente: o que mudou de verdade, o que continua
pendente e o que só o Joao pode fazer.

## Antes/depois por frente (0–7)

| Frente | Antes | Depois desta rodada | Continua pendente |
|---|---|---|---|
| **0. Base/publicação** | 1.24.0-beta no ar; pontos fracos só registrados | 1.25.0-beta publicada e verificada em produção (577 testes; 12 novos de onboarding), docs coerentes | Playtest do Joao e primeiros jogadores (frentes 1 e 5) |
| **1. Playtest do Joao** | Nunca houve playtest humano; ritmo/marcos sem validação | Roteiro de 15 min no celular com tarefas cronometradas, perguntas objetivas, registro com métricas 🌱 e critério aprovado/ajustar (`docs/PLAYTEST.md`) | **Joao jogar** depois da publicação e mandar o registro |
| **2. Entrada do jogador novo** | Todos os painéis avançados visíveis desde o início; tutorial sem o passo de melhorar | Revelação progressiva por marcos reais (nível/população/era), aviso de desbloqueio, dica do próximo painel, "mostrar tudo" nas configurações, veterano mantém tudo, tutorial construir→produzir→coletar→melhorar | Validar marcos/ritmo no playtest; ajustar com dado real |
| **3. Servidor dormindo** | Porta só abria após banco/migrações/seed; primeira visita parecia quebrada | Mitigação sem gastar (detalhes e números abaixo): listen-first, "acordando o servidor", retry com backoff, PWA pelo cache em ~3,5s | Sono da plataforma gratuita continua; 1ª visita sem cache espera. Plano pago é decisão do Joao |
| **4. Android real / APK / AAB / Google Play** | PWA existia; caminho Play só em checklist genérico | Estado da PWA verificado arquivo a arquivo (manifest/ícones/SW/offline/viewport) e caminho Capacitor→AAB passo a passo (`docs/ANDROID.md` + `docs/GOOGLE-PLAY.md`) | Sem Java/Android SDK neste ambiente: **nenhum APK/AAB existe**. Conta Play, taxa e aparelho real são do Joao |
| **5. Primeiros jogadores reais** | Kit de marketing existia, sem ordem de execução nem código de boas-vindas | Pacote pronto: textos honestos WhatsApp/status/Instagram, ordem de convite em levas, checklist pré-divulgação e instrução de 1 min p/ criar o código no admin (`docs/LANCAMENTO.md`) | **Joao enviar** quando decidir, após playtest; sociedade online começa praticamente vazia (declarado) |
| **6. Push / e-mail / Google login** | Registrado como "não configurado" em vários docs, sem passo a passo | Estado real verificado no código + passo a passo exato do que o Joao configuraria (`docs/RETENCAO.md`) | Nada configurado: SMTP/OAuth/FCM exigem implementação + credenciais do Joao via cofre seguro |
| **7. EN/ES** | Interface principal traduzida; entrada nova nasceria só em PT | EN/ES da entrada completa: introdução, tutorial, HUD, desbloqueios, "mostrar tudo", jornada 🌱 e "acordando o servidor" | Corpo dos painéis avançados segue majoritariamente PT-BR (declarado) |

Métricas locais da sessão inicial (tempo até 1º prédio/coleta/nível, só no
aparelho, com desligar/limpar) entraram junto da frente 2 e são a régua do
playtest da frente 1.

## Frente 3 em detalhe — decisão do servidor dormindo, com números

### O que foi mitigado sem gastar

- **Listen-first:** a porta abre imediatamente; banco/seed inicializam em
  background com retries e backoff (6 tentativas, 1s→8s). Enquanto acorda, o
  shell do jogo/PWA já é servido (offline jogável), `/health` responde
  `503 {state:"waking", bootMs, attempts, retryAfterMs}` e `/api/*`
  `503 {code:"waking"}`; pronto, `/health` traz `state:"ready"` e `bootMs`.
- **Cliente amigável:** estado "☕ Acordando o servidor…" no painel Online em
  vez de parecer quebrado; retry com backoff só onde é seguro (GETs e POSTs
  com `idempotencyKey`; login/4xx/keepalive nunca repetem); `/health` tenta
  em 1s/2,5s/5s/8s.
- **PWA/service worker:** navegação network-first com **teto de 3,5s** — com
  cache, o jogo abre sem esperar o cold start e a rede atualiza o cache em
  background. API/`/health`/`/admin` nunca cacheados.

### Números medidos (e o que não foi medido)

- Medição local da frente A (SQLite em memória, 3 execuções): import dos
  módulos ~107–115 ms, porta aberta em ~132–141 ms, pronto em ~170–179 ms
  (boot do banco ~22–26 ms). Ou seja: **o código acorda em menos de 0,2s**;
  a espera percebida em produção é o sono da plataforma gratuita (Render) +
  despertar do Neon, da ordem de **dezenas de segundos** na primeira visita
  fria — valor de produção **não medido nesta rodada** (sem bater em
  produção) e não removível sem plano pago.
- Com cache da PWA, a reabertura fica limitada pelo teto de **3,5s** do
  service worker (na prática, abre pelo cache e atualiza atrás).
- Custo atual: **R$ 0/mês** (Render free + Neon free).

### O que resta

A **primeira visita sem cache** (jogador novo, aparelho novo, cache limpo)
ainda espera a plataforma acordar. A mitigação transforma "parece quebrado"
em "acordando, sua cidade está segura, offline funciona" e protege quem já
visitou — mas não elimina a espera de quem chega pela primeira vez, que é
justamente quem recebe o link de divulgação.

### Opções para o Joao decidir (nenhuma contratada)

**A. Continuar grátis (recomendado até haver jogadores reais) — R$ 0**
- Prós: custo zero; mitigação já cobre reabertura e percepção; jogo offline
  completo não depende do servidor.
- Contras: 1ª visita fria espera dezenas de segundos; divulgar sem acordar
  antes entrega a pior primeira impressão.
- **Alternativa gratuita operacional:** acordar o servidor antes de divulgar
  (abrir o jogo + painel Online e só então enviar o link — checklist em
  `docs/LANCAMENTO.md`) e convidar em levas pequenas com o Joao por perto.

**B. Render Starter — ~US$ 7/mês (confirmar valor vigente no painel)**
- Prós: serviço não dorme por inatividade; primeira visita responde direto;
  melhor primeira impressão para divulgação maior e para a futura ficha da
  Google Play.
- Contras: custo recorrente em dólar (~US$ 84/ano, câmbio por conta do
  Joao) antes de existir receita ou base de jogadores; não resolve sozinho
  conta Play, push ou e-mail.
- Gatilho sugerido para reconsiderar: playtest aprovado + primeiros
  jogadores chegando com frequência, ou divulgação pública maior planejada.
  Contratar é clique do Joao no painel do Render — o assistente não contrata.

## O que continua dependendo do Joao (lista única)

1. ~~Aprovar a publicação da 1.25.0-beta~~ — **publicada e verificada em
   produção em 15/12/2026**.
2. **Playtest de 15 min** no celular (`docs/PLAYTEST.md`) e mandar o registro
   (tempos 🌱 + respostas) para ajuste de ritmo/marcos.
3. **Enviar a divulgação** quando decidir (`docs/LANCAMENTO.md`), acordando
   o servidor antes; criar o código de boas-vindas no `/admin` se quiser
   (instrução de 1 minuto no mesmo doc — nenhum código ativo foi criado).
4. **Decidir o plano do servidor:** seguir grátis com a mitigação ou assinar
   o Render Starter (~US$ 7/mês). Nada foi contratado.
5. **Conta Google Play + taxa + aparelho Android real** para o caminho
   Capacitor→AAB (`docs/ANDROID.md`); sem isso, Android oficial = PWA.
6. **Configurações externas de retenção**, se e quando quiser: senha de app
   SMTP, projeto/credencial OAuth do Google e projeto FCM — sempre pelo
   cofre seguro/painel do provedor, nunca segredo no chat
   (`docs/RETENCAO.md`).

## Limitações honestas desta rodada

- Marcos de desbloqueio e ritmo inicial são proposta **sem playtest humano**.
- Cold start de produção não foi medido nesta rodada; números locais medem o
  código, não a plataforma.
- Sem aparelho Android real; capturas em Chromium headless.
- EN/ES do corpo dos painéis avançados, SMTP/OAuth/FCM, AAB/Play e primeiros
  jogadores seguem pendentes — documentados, não fingidos.
- Fase 30 não iniciada e não deve começar sem autorização do Joao.
