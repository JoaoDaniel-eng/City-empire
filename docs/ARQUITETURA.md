# City Empire — Arquitetura consolidada (Fase 29, 1.24.0-beta)

Documento de referência rápida. Decisões de produto vivem no
`docs/GDD.md`; estado honesto em `docs/STATUS.md`; cada fase tem seu
`docs/FASE*.md`. Nada aqui apaga decisões anteriores.

## Visão geral

Jogo mobile vertical **Idle Tycoon + City Builder + simulação
econômica**, offline essencial, com backend autoritativo opcional
para multiplayer/mundo persistente. Custo atual **R$ 0**: Render free
(servidor dorme quando ocioso) + Neon Postgres free.

- Produção: https://city-empire-6o3n.onrender.com (`/sobre` landing,
  `/admin` painel restrito, `/health`, `/api/version`)
- Repositório público: `JoaoDaniel-eng/City-empire`
- Arquivo único offline: `city-empire.html` = `index.html`
  (~2,24 MB; gzip ~0,55 MB), gerado por `npm run build`

## Pastas e módulos

```
src/data/    buildings.js (catálogos/balanceamento/conquistas), i18n.js
src/core/    simulação pura testável (sem DOM):
             sim.js (núcleo), intel.js (F8), world.js (F9),
             space.js (F13), cosmos.js (F14), civilizations.js (F15),
             ecosystems.js (F16), human.js (F17), future.js (F18),
             universe.js (F19), expansion.js (F20),
             postplanetary.js (F21), megastructures.js (F22),
             phenomena.js (F23), governance.js (F24),
             regions25.js (F25), deeptime26.js (F26),
             autonomy27.js (F27), universal28.js (F28),
             consolidation29.js (F29), online.js (cliente API)
src/ui/      app.js (interface/HUD/painéis), online-ui.js, render.js
             (Canvas isométrico), styles.css
server/      app.mjs (rotas), db.mjs (schema/migrações), auth.mjs,
             validate.mjs, world.mjs + um serviço por camada
             (society/geopolitics/space/cosmos/.../universal28),
             diagnostics29.mjs (admin), backup.mjs, ops.mjs,
             admin.html/admin.js, landing/site
tests/       node:test — sim/server/postgres + phase4…phase29
tools/       build.mjs, serve.mjs, balance-sim.mjs, backup.mjs,
             screenshot-phase*.mjs (Chromium CDP 390×844)
docs/        GDD, STATUS, ROADMAP, API, fases, auditorias, operação
```

## Padrões que se repetem (não reinventar)

- **Camada por fase sobre o existente**, sem segundo jogo nem
  catálogo duplicado; import circular controlado (só chamadas em
  tempo de execução).
- **Tick agregado com teto**: núcleo por quadro; camadas distantes
  por dia/mês simulado; offline com teto de 8h (máx. 1 dia por
  camada). Nunca simular habitante/objeto um a um em escala.
- **Conservação**: comércio/escrow/investimento só transferem
  moedas/estoques existentes; taxas/logística são sinks declarados;
  inflação limitada por construção; prestígio não comprável.
- **Civilizações simuladas rotuladas** sob as mesmas regras/tetos,
  sem vantagem; conflitos sempre abstratos, sem destruição de
  progresso; IA por regras determinísticas, sem API externa/paga,
  nunca gasta gemas nem decide estratégia sozinha.
- **Servidor autoritativo**: escrow + idempotência + mutex em
  projetos cooperativos; cancelar/expirar devolve 90%; ranking só
  com opt-in; cleanup na exclusão de conta.
- **Save aditivo**: estado por camada com marcador (`_v29` etc.),
  normalização defensiva com clamp; schema do banco só aditivo
  (v25 atual), backup/restore com checksum incluindo todas as
  tabelas.
- **Honestidade na UI/API**: ~zero jogadores reais, simulados
  rotulados, features desligadas declaradas (`/api/version`).

## Banco de dados e APIs

- Postgres (Neon) em produção via `DATABASE_URL`; SQLite
  (`node:sqlite`) local/testes. Mesma interface, placeholders `?`.
- Migrações aditivas numeradas em `server/db.mjs`
  (`SCHEMA_VERSION = 25`); `diag29_runs` é a tabela da F29.
- APIs documentadas em `docs/API.md` (contas, sync, mundo, sociedade,
  geopolítica, espaço, cosmos, civilizações, ecossistemas, humano,
  futuro, universo, expansão, pós-planetário, megaconstruções,
  fenômenos, governança, regiões, tempo, autonomia, universal e
  diagnóstico admin da F29).
- Diagnóstico interno **somente admin**:
  `GET /api/admin/diagnostics29`, `POST /api/admin/diagnostics29/run`.

## Regras e fórmulas (onde vivem)

Balanceamento em `src/data/buildings.js` (`BALANCE`); economia local
em `intel.js`; fórmulas de cada camada no seu módulo + doc da fase
(ex.: desenvolvimento humano F17/F28 com fórmula transparente no
painel; peso de voto anti-manipulação F24 com teto 1,75 e
concentração ≤25%; sanções com teto coordenado de 15%; índice de
preços universal em [0,5; 2]). Auditoria/classificação de sistemas
em `src/core/consolidation29.js` (`CON29_SYSTEMS`).

## Testes, build, publicação, recuperação

- Testes: `npm test` (suíte completa) ou `npm run test:phase29` etc.
  Regra do GDD: nada é "concluído" sem teste; limiares não são
  afrouxados — falhas sob contenção são rerodadas isoladas e
  declaradas no STATUS.
- Build: `npm run build` concatena `src/` removendo import/export,
  aplica minificação leve (F29) e gera `city-empire.html`,
  `index.html`, `manifest.webmanifest`, `sw.js` (cache por versão).
- Publicação: snapshot-push em lotes para o GitHub (arquivos grandes
  de build em lotes próprios), deploy automático no Render
  (`npm install && npm run assets && npm run build`), verificação em
  produção (`/health`, `/api/version`, página e comportamento novo).
  Cartão de aprovação expirado = parar e reportar, sem loop.
- Recuperação: save local com backup rotativo (F29); backup lógico
  JSON com checksum (`npm run backup`/`restore`, painel admin);
  procedimento completo em `docs/RECUPERACAO.md` e
  `docs/OPERACAO.md`. Segredos só em variáveis de ambiente do
  Render — nunca no repositório.
- Instalação local: Node ≥ 24, `npm install`, `npm run build`,
  `npm start` (estático) ou `npm run server` (backend completo).
  Android: `capacitor.config.json` pronto, **sem APK/AAB gerado**
  (sem SDK neste ambiente) — ver `docs/GOOGLE-PLAY.md`.
