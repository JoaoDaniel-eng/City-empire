# City Empire — Pontos fracos adiados, frente A (código) — 1.25.0-beta

**Data:** 15/12/2026 · **Schema:** v25 (sem mudança de banco) ·
**Estado:** implementado, testado e **PUBLICADO em produção em 15/12/2026**
(verificado: /health 1.25.0-beta, schema v25, Postgres). **Fase 30 não iniciada.** Custo segue
**R$ 0** — nenhum plano contratado, nenhuma mensagem enviada.

Joao autorizou atacar os pontos fracos adiados registrados em
`docs/FASE29.md`/`docs/AUDITORIA-PACOTE-25-29.md`. Esta frente cobre a
parte de código: entrada do jogador novo, servidor dormindo (mitigação
sem gastar), métricas locais e EN/ES de maior impacto. Playtest,
Android real/APK, primeiros jogadores e push/e-mail/Google seguem
pendentes (não são código desta frente).

## 1. Entrada do jogador novo — revelação progressiva

Novo módulo puro `src/core/onboarding.js`. Quem começa vê cidade,
construção, missões, relatórios básicos e o tutorial da Marta. Os
painéis avançados são agrupados e desbloqueiam por **marcos reais**
(nível da cidade OU população OU era — o que vier primeiro):

| Grupo | Marco | O que aparece |
|---|---|---|
| 🧠 Assistente / 🌐 Online | nível 2 ou 20 hab | botões da HUD e da Prefeitura |
| 👑 Império / 🌍 Painel Global | nível 3 ou 50 hab (global também era 1) | império + abas básicas do global |
| 👥 Sociedade | nível 4 ou 100 hab ou era 1 | autônomas, ecossistemas, sociedade (offline e online) |
| 🚀 Futuro | nível 5 ou 200 hab ou era 2 | futuro, projetos, geopolítica online |
| 🛰️ Espaço | nível 6 ou 400 hab ou era 4 | programa espacial e coop. espacial |
| 🌌 Cósmico | nível 7 ou 700 hab ou era 6 | cósmico, expansão, pós-planetária, megaconstruções, fenômenos |
| 🏛️ Governança | nível 8 ou 1.100 hab ou era 7 | governança cósmica, regiões & redes |
| 🌠 Universal | nível 9 ou 1.700 hab ou era 8 | universo, tempo, autonomia, universal, consolidação |

- Desbloqueio é **persistido** no save (`state.onboarding.unlocked`):
  população cair depois nunca esconde um painel já revelado.
- Ao desbloquear, aviso amigável (um por vez): “🎉 Novo painel
  desbloqueado: …”. Relatórios mostram a dica do próximo painel e o
  marco que falta; aba bloqueada aberta por atalho explica o marco em
  vez de fingir que não existe.
- **Configurações → 👀 Mostrar todos os painéis** libera tudo a
  qualquer hora; desligar volta ao progressivo sem esconder o já
  desbloqueado.
- **Save antigo/veterano mantém TUDO visível**: migração aditiva —
  save sem `onboarding` mas com prédios/tutorial concluído/estatísticas
  entra como veterano com todos os grupos desbloqueados/anunciados e
  “mostrar tudo” ligado. Save antigo sem progresso nenhum (só criou a
  cidade) é tratado como jogador novo. Nada de progresso é apagado.
- O botão 🌐 Online da **tela inicial** continua sempre visível (quem
  troca de aparelho precisa baixar a cidade da nuvem); dentro do jogo
  ele aparece no nível 2. Conta/sincronização nunca são escondidas
  dentro do painel online.
- **Tutorial guiado revisado** para o ciclo
  construir → produzir → coletar → melhorar: Prefeitura → Residência →
  Mercado → coletar o balão `$` → ⬆️ Melhorar um edifício → conclusão.
  Pular a introdução não mata mais o tutorial (o ✕ do balão dispensa).
  A introdução avisa que os painéis avançados aparecem aos poucos.

## 2. Servidor dormindo — mitigação sem gastar

Comportamento medido/registrado pelo código: antes, `server.mjs`
aguardava `createApp()` (abrir banco + migrações + seed) **antes** de
`listen` — a porta só abria no fim da inicialização. Medição local
(SQLite em memória, 3 execuções): import dos módulos ~107–115 ms,
porta aberta em ~132–141 ms, pronto em ~170–179 ms (boot do banco
~22–26 ms). Em produção o cold start é dominado pelo sono da
plataforma gratuita (Render) + despertar do Neon — **não medido aqui**
(sem bater em produção nesta frente) e **não removível sem plano
pago**. O que dá para fazer sem gastar, foi feito:

- **Listen-first** (`server/app.mjs` + `server/server.mjs`): a porta
  abre imediatamente; banco/seed inicializam em background com
  **retries e backoff** (6 tentativas, 1s→8s). Enquanto acorda:
  o shell do jogo/PWA já é servido (offline jogável), `/health`
  responde `503 {state:"waking", bootMs, attempts, retryAfterMs}` e
  `/api/*` responde `503 {code:"waking"}`. Pronto, `/health` traz
  `state:"ready"` e `bootMs`. Sem `listenFirst`, `createApp` mantém o
  contrato antigo (aguarda ficar pronto) — testes/schema intactos.
- **Cliente amigável**: estado “☕ Acordando o servidor…” no painel
  Online (em vez de parecer quebrado), com a cidade local segura e o
  offline normal. **Retry com backoff** só onde é seguro: GETs e
  POSTs com `idempotencyKey` (servidor deduplica), em erro de rede ou
  502/503/504; login/4xx/keepalive nunca repetem. `/health` tenta por
  mais tempo (1s/2,5s/5s/8s).
- **PWA/service worker** (`public/sw.js`): navegação network-first com
  **teto de 3,5s** — com cache, o jogo abre sem esperar o cold start e
  a rede atualiza o cache em background; sem cache (1ª visita), espera
  a rede. API/`/health`/`/admin` continuam nunca cacheados.

## 3. Métricas locais de sessão inicial

Tempo até **1º prédio**, **1ª coleta** e **1º nível da cidade**,
medidos a partir da criação da cidade e exibidos em
Configurações → “🌱 Sua jornada (só neste aparelho)”. **Só locais**:
ficam no save do aparelho, nada é enviado a servidor nenhum, sem
telemetria externa. Dá para **desligar** a medição e **limpar** os
tempos. Veterano não ganha tempos inventados (base nula).

## 4. EN/ES de maior impacto

Traduzidos (PT-BR/EN/ES) os textos da entrada: introdução revisada,
tutorial completo (incl. passo de melhorar), HUD (rótulo de nível),
desbloqueios (aviso, painel bloqueado, próximo painel, nomes dos
grupos), “mostrar tudo”, jornada local e “acordando o servidor”. A
versão exibida na tela inicial saiu da 1.16 parada para a 1.25.
**Painéis avançados seguem majoritariamente PT-BR** (declarado, como
antes) — tradução completa do corpo dos painéis continua pendente.

## Arquivos

- Novos: `src/core/onboarding.js`, `tests/onboarding.test.mjs` (12
  testes), `tools/screenshot-onboarding.mjs`,
  `docs/PONTOS-FRACOS-1.25.md`, capturas `screenshots/onboarding-*.png`.
- Modificados: `src/core/sim.js` (migração aditiva + métricas em
  construir/coletar), `src/ui/app.js` (HUD progressiva, avisos,
  tutorial, configurações, relatórios, abas do global),
  `src/ui/online-ui.js` (abas filtradas, estado acordando),
  `src/core/online.js` (retry/backoff, health waking, versão),
  `src/data/i18n.js`, `src/index.template.html`, `tools/build.mjs`,
  `server/app.mjs` (listen-first, waking, features, versão),
  `server/server.mjs`, `public/sw.js`, `package.json`, testes antigos
  (versão 1.25.0-beta), build (`index.html`/`city-empire.html`/`sw.js`)
  e docs (STATUS/CHANGELOG/README).

## Limitações honestas

- O sono do Render free continua existindo: a **primeira** visita sem
  cache ainda espera a plataforma acordar. A mitigação encurta a
  espera percebida (cache PWA, shell imediato, retry), não elimina.
- Marcos de desbloqueio são uma proposta de balanceamento **sem
  playtest** — ajustar com o teste do Joao.
- Sem aparelho Android real; capturas em Chromium headless 390×844.
- EN/ES do corpo dos painéis avançados seguem pendentes.
