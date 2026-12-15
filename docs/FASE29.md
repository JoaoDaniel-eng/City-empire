# City Empire — Fase 29: consolidação, integração e otimização

**Versão:** 1.24.0-beta · **Schema:** v25 (aditivo) · **Data:** 15/12/2026
**Autorização:** Joao autorizou explicitamente em 2026-12-15 (1) publicar
os builds restantes da Fase 28 e (2) executar a Fase 29. A Fase 30
**não** foi iniciada.

> **Registro do Passo 1 (builds da Fase 28):** o cartão de aprovação do
> lote 5 (`city-empire.html`) expirou sem resposta — nada desse lote foi
> publicado naquela tentativa, sem loop de retentativas. Produção já
> servia o build 1.23.0-beta idêntico ao local (md5 igual), porque o
> Render regenera `index.html` no deploy (`npm run build`); o que
> faltava era o arquivo no repositório. Os builds foram incluídos no
> push final autorizado da Fase 29 (1.24.0-beta), que os supersede.

## Resumo

A Fase 29 **não adiciona conteúdo novo de jogo**. Ela audita todos os
sistemas, integra o que estava duplicado/isolado, corrige problemas
reais encontrados com evidência, otimiza com medição antes/depois e
consolida a documentação. Identidade preservada: jogo mobile vertical
de construção/gestão de cidade, offline essencial, arquivo único.

Honestidade declarada na interface e na API: **~zero jogadores
reais**; as 6 civilizações são **simuladas e rotuladas**; classificação
de sistemas por testes automatizados e medição — **sem playtest do
Joao nem aparelho Android real**; compras/anúncios/push/Google seguem
desligados e declarados; reparo nunca destrói cidades nem rouba
progresso; custo segue **R$ 0** (Render + Neon free, servidor dorme
quando ocioso).

## Auditoria completa (classificação com evidências)

Registro vivo em `src/core/consolidation29.js` (`CON29_SYSTEMS`, 26
sistemas), exibido na aba 🧩 Consolidação e no diagnóstico admin.
Resumo: **validados** — arquitetura modular, construção, economia
local, população/serviços, tecnologia/eras, missões/eventos, mundo
persistente, civilizações simuladas, espaço/colônias,
megaconstruções/redes, IA por regras, economia/governança universal,
governança, save/sync. **Parciais** — gestores (seletor completo
pendente), social/multiplayer (testado, vazio), segurança (sem pentest
externo), interface/PWA (sem aparelho real), desempenho (arquivo único
~2,24 MB), i18n EN/ES (corpo dos painéis em PT-BR). **Pendentes** —
monetização real, Android APK/AAB/Play, push/e-mail/Google.
**Não validado** — playtest/balanceamento com jogador. **Planejado** —
Fase 30 (não iniciada).

## Problemas reais encontrados e corrigidos

1. **Save local com um único slot (risco de perda de progresso).**
   Se o `localStorage` corrompesse, o jogo começava do zero e o
   autosave de 5s sobrescrevia o save corrompido. Correção: slot de
   backup rotativo (`cityEmpireSaveV1Backup`) — o save anterior válido
   vira backup antes de sobrescrever; na abertura, principal
   corrompido recupera do backup.
2. **Recursos infinitos via save adulterado.** `coins: 1e999` passava
   na validação (`typeof number`) e virava `Infinity`. Correção:
   migração saneia moedas/gemas/tokens/recursos espaciais para finito
   ≥ 0 (testado).
3. **Históricos duplicados inflando o save.** Medido num save maduro
   (2 anos simulados): 515.374 bytes, dos quais `autonomy27` 178.784
   (decisões dos agentes duplicavam o histórico verbatim + memória com
   texto repetido) e `governance24` 160.039 (ledgers de organizações).
   Correção: compactação resumida periódica — decisões antigas e
   eventos antigos viram resumo (título/causa curta preservados, nada
   apagado da linha do tempo), ledgers antigos viram resumo com total
   conservado em `consolidation29.compacted`. Resultado medido:
   **483.848 bytes (−6,1%)** no mesmo cenário, sem mudar economia.
4. **Painel do mundo calculado em todas as abas.** `renderWorld`
   calculava `worldPanel` mesmo nas abas de camada com painel próprio.
   Correção: lazy init — só calcula nas abas que usam.
5. **Arquivo único sem compressão/cache no servidor.** O HTML de
   2,3 MB era servido cru e sem ETag (a Cloudflare comprimia em
   produção, mas revisita baixava tudo). Correção: gzip com cache por
   mtime/tamanho + ETag/304 + `Cache-Control: no-cache`.
6. **Build com comentários/linhas vazias.** Minificação leve e segura
   no build (só comentários de linha inteira e linhas vazias; não toca
   strings nem comentários de fim de linha). Code-splitting foi
   avaliado e **não adotado**: quebraria o offline single-file; o ganho
   real vem de gzip/ETag + esta redução.

## Desempenho medido (antes → depois, mesmo ambiente)

| Métrica | Antes (1.23.0) | Depois (1.24.0) |
|---|---:|---:|
| `index.html`/`city-empire.html` | 2.305.418 B | 2.236.892 B (−3,0%) |
| gzip do arquivo único | 581.143 B | 552.064 B (−5,0%) |
| Save maduro (2 anos simulados) | 515.374 B | 483.848 B (−6,1%) |
| Tick de quadro (16 ms, estado maduro) | ~0,15 ms | ~0,13–0,20 ms |
| 730 passos diários (accrue) | ~1.451 ms | ~1.470 ms (auditoria inclusa) |
| Auditoria completa do save | — | ~15 ms (save ~536 KB, 300 edifícios) |
| Quadro com 300 edifícios | — | ~0,60 ms (orçamento 60fps ok) |
| Revisita ao site | baixa 2,3 MB | 304 sem corpo (ETag) |

Gargalo conhecido registrado (não mascarado): passos diários com 300
edifícios custam ~10 ms/dia simulado (camadas diárias pré-existentes);
o offline real é limitado a 8h/1 dia por camada, então não trava o
jogo — mas um fast-forward longo futuro precisará de agregação maior.

## Simulação adaptativa/híbrida

Perfil por dispositivo + escolha do jogador (aba 🧩 Consolidação):
**Completo / Equilibrado / Economia** (automático por
núcleos/memória/peso do save). Perto (cidade ativa) detalhado por
quadro; longe (cidades inativas, civilizações, camadas cósmicas)
agregado por dia/mês simulado — como já era — e auditoria/compactação
resumidas no intervalo do perfil (30/90/180 dias simulados). O perfil
limita quadros/HUD no loop e **não muda regras nem economia**
(testado: mesmo resultado econômico entre perfis).

## Integridade econômica e de dados

- Auditoria em runtime (`con29AuditState`): recursos finitos/≥0,
  estoque válido, IDs de edifícios/gestores únicos, índice de preços
  universal dentro de [0,5; 2], varredura limitada de não-finitos,
  tamanho do save com alertas. Reparo não-destrutivo corrige valores
  e IDs sem apagar edifícios/cidades.
- Conservação/inflação/exploits das camadas seguem cobertos pelos
  testes das fases 8–28 (conservação de comércio/escrow, tetos de
  sanção 15%, inflação limitada, prestígio não comprável) — a F29 não
  afrouxou nenhum.
- Save local com backup rotativo (acima); nuvem com sync por revisão,
  idempotência e conflitos já existentes; schema v25 aditivo
  (`diag29_runs`, retenção de 100 registros); backup/restore inclui a
  tabela nova (testado). Compras seguem **não ativas e honestas**
  (`features.purchases=false`).

## Estresse e compatibilidade

- Estresse local testado: 300 edifícios (quadro ~0,6 ms), 5 anos em
  passos diários sem NaN/negativos, save maduro de 2 anos auditado.
- Muitos jogadores: **não validado em escala** — instância única free,
  apenas contas descartáveis; declarado no diagnóstico admin e aqui.
- Compatibilidade: screenshots Chromium mobile 390×844 sem erros de
  console; sessões/offline/reconexão cobertos pelos testes existentes
  (offline 8h, PWA network-first com cache por versão). **Sem Android
  real** — nenhum APK/AAB gerado nem desempenho em aparelho medido.

## Diagnóstico interno (somente admin)

`GET /api/admin/diagnostics29` e `POST /api/admin/diagnostics29/run`
(401 sem login, 403 jogador, 200 admin — testado): sistemas e
classificação, contas/saves (tamanho, problemas em amostra, conflitos
de sync), economia agregada, integridade do mundo vivo, desempenho
(métricas da instância), cenários de estresse declarados e últimas
execuções registradas. Seção correspondente no painel `/admin`.
Nada disso é exposto a jogadores; a aba do jogador mostra só a
auditoria do **próprio** save e o nível de desempenho.

## Arquivos

- Novos: `src/core/consolidation29.js`, `server/diagnostics29.mjs`,
  `tests/phase29.test.mjs` (16 testes), `tools/screenshot-phase29.mjs`,
  `docs/FASE29.md`, `docs/AUDITORIA-PACOTE-25-29.md`,
  `docs/ARQUITETURA.md`.
- Modificados: `src/core/sim.js` (tick/offline/métrica/migração +
  saneamento), `src/ui/app.js` (aba 🧩, backup rotativo, lazy init,
  loop adaptativo), `src/data/buildings.js`/`i18n.js` (4 conquistas),
  `src/core/online.js` (versão), `tools/build.mjs` (módulo +
  minificação leve), `server/app.mjs` (gzip/ETag, rotas admin,
  feature `consolidation`, versão), `server/db.mjs` (schema v25),
  `server/backup.mjs`, `server/admin.html`/`admin.js`,
  `package.json`, testes antigos (versão/schema), docs
  (STATUS/CHANGELOG/README/ROADMAP/API/GDD) e build.

## Critérios 29.12 (checklist)

- [x] Auditoria completa com classificação e evidências (26 sistemas).
- [x] Integração sem duplicação nova; duplicações de histórico
  compactadas com totais conservados, sem destruir progresso.
- [x] Desempenho medido antes/depois (tamanho, gzip, save, tick,
  painel, revisita 304); offline single-file preservado.
- [x] Simulação adaptativa/híbrida com nível por dispositivo/jogador.
- [x] Integridade econômica testada (tetos, conservação herdada,
  saneamento anti-infinito).
- [x] Integridade de dados (backup rotativo local, migração, sync,
  schema aditivo, backup/restore v25).
- [x] Estresse local (entidades/períodos) com gargalo declarado;
  muitos jogadores declarado como não validado.
- [x] Compatibilidade Chromium mobile/offline; sem declarar Android.
- [x] Diagnóstico interno restrito ao admin, sem exposição a jogadores.
- [x] Documentação consolidada (`docs/ARQUITETURA.md` + esta fase +
  auditoria do Pacote 3).
- [x] Identidade mobile preservada; Fase 30 não iniciada.

## Limitações honestas / recomendações (pontos fracos adiados)

Seguem registrados como recomendação, **não executados** nesta fase
(decisão do Joao de terminar as fases primeiro): playtest do Joao,
simplificar a entrada do jogador novo, servidor que dorme (plano
pago), Android real/APK/AAB/Google Play, primeiros jogadores reais,
push/e-mail/Google login, tradução EN/ES completa dos painéis.
Lista numerada de "282 decisões" segue não localizada no projeto.
