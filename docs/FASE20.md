# Fase 20 — Expansão cósmica integrada (1.15.0-beta, 14/12/2026)

## Resumo

Universo explorável maior e integrado, construído sobre o espaço
(Fase 13), o cosmos interestelar (Fase 14) e o universo vivo
(Fase 19) **sem duplicar sistemas**: 8 novas regiões interestelares
fictícias (corredor comercial, aglomerado, cinturão de mineração,
nebulosa, jardim interestelar, vale de observatório, mundo oceânico
e fronteira de sistema desconhecido), expedições avançadas de 4
tipos, 16 descobertas astronômicas com efeitos reais, territórios
novos reusando a colônia distante da Fase 14, rede de transporte
interestelar (hubs + 5 tipos de rota), cartografia cósmica com
privacidade/opt-in, competição por oportunidades regulada (offline
contra civilizações simuladas rotuladas; no servidor entre jogadores
com escrow/idempotência) e relatório de exploração completo.
Cliente offline determinístico + servidor autoritativo onde
compartilhamento/competição exigem validação. Schema v16 aditivo,
saves preservados, custo R$ 0 (Render free + Neon free), ~zero
jogadores reais declarado em toda a UI.

## Implementado

### Cliente offline (`src/core/expansion.js`, estado `state.expansion`)

- **8 regiões** com tipo (corredor/aglomerado/cinturão/nebulosa/
  jardim/observatório/oceano/fronteira), sistema estelar próprio
  (8 sistemas novos no catálogo da Fase 14: 5 → 13), recurso
  principal, características, oportunidades, limitações declaradas
  (ex.: nebulosa +30% de trânsito; Jardim −25% de capacidade de
  rota de recursos por proteção ambiental; Maré Azul +25% de
  manutenção; Aurora +20% de manutenção de hub), capacidade
  populacional, potencial econômico/científico e rival simulada
  determinística rotulada.
- **Gating real**: classificação civilizacional mínima do sistema
  (Fase 14), projetos de ciência concluídos, produção energética
  cósmica e infraestrutura (megaconstruções + colônias espaciais +
  colônias distantes + hubs). Tetos rígidos: 6 expedições ativas,
  16 hubs (nível ≤ 3), 24 rotas, 8 regulações, 16 descobertas,
  histórico 120. Tetos cósmicos ampliados: sistemas 6→14, colônias
  distantes 4→10, rotas interestelares 12→24.
- **Expedições avançadas** científica/econômica/diplomática/
  colonização: objetivo, equipe agregada, custo em moedas +
  materiais cósmicos, duração por distância/tipo/tecnologia
  (descobertas e hubs reduzem), risco abstrato limitado e
  determinístico (atraso ≤ 12%, ≤ 20% na Fronteira do Sinal; custo
  extra ≤ 10% descontado da recompensa, nunca negativo; **nunca**
  perda punitiva). Conclusão: conhecimento (+65/+40/+30/+25),
  sistema explorado da Fase 14 liberado, recompensas por tipo
  (ciência, moedas + recurso, prestígio + redução do interesse
  rival, habitabilidade +5), histórico local e do mundo.
- **16 descobertas astronômicas** (2 por região: planetas, fenômenos,
  recursos, habitáveis, materiais, estruturas naturais) com efeitos
  reais por flags: receita de rotas comerciais/passageiros, desconto
  de hub/expedição/colônia, velocidade de expedição, produção de
  energéticos/biológicos, conversão de recursos, ciência diária,
  capacidade populacional, satisfação, facilidade de descoberta,
  bônus de cartografia, prestígio/ciência do sinal. Registradas no
  histórico; alimentam a classificação civilizacional.
- **Territórios novos** reusando `foundDistantColony` da Fase 14
  (sem duplicar o objeto da colônia; metadados em
  `state.expansion.territories`): ambiente/habitabilidade,
  capacidade populacional (teto pausa crescimento, ninguém some),
  potencial econômico/científico, logística por hubs/rotas,
  manutenção diária. Receita base continua da Fase 14 (sem dupla
  contagem, declarado no relatório).
- **Rede de transporte**: hubs logístico/conexão/abastecimento/
  comunicação (nível 1–3, custo crescente, efeitos reais em
  capacidade/custo/tempo de rota, custo/duração de expedição,
  ciência e conhecimento) e rotas comercial/passageiros/recursos/
  abastecimento/comunicação com distância afetando custo, trânsito,
  capacidade efetiva e gargalo declarado; passageiros conservam
  população entre territórios; recursos movem estoque real e
  convertem; abastecimento consome energéticos; comunicação gera
  ciência/conhecimento. Falta de energia reduz fluxo
  proporcionalmente (integração com o balanço da Fase 14, que agora
  também consome energia de hubs/rotas/expedições).
- **Cartografia cósmica**: cartografar região (conhecimento ≥ 30,
  custo), marcar regiões/rotas no mapa, comparar regiões
  (recurso/distância/potenciais/limitações), compartilhar com
  aliada simulada somente com opt-in (desligar revoga tudo;
  compartilhar repetido é idempotente).
- **Competição regulada offline**: reivindicação, janela de
  exploração (desconto de expedição), mediação (prestígio, reduz
  interesse rival) e administração compartilhada (capacidade +,
  receita comercial 75% — fatia declarada); rival simulada mantém
  ≥ 25% das oportunidades; expiração sem punição nem perda.
- **Relatório de exploração**: regiões conhecidas/pesquisadas/
  cartografadas, expedições ativas, descobertas, territórios e
  população, hubs/rotas/gargalos, recursos, custos, receitas,
  retorno líquido, manutenção, receita de rotas, recompensas,
  regulações ativas.
- **Integração**: economia (moedas/materiais com conservação),
  ciência, energia, logística, população, diplomacia (parceiras da
  Fase 14), colônias, mercado (volume comercial), 5 conquistas
  novas + métricas `exp20*`, eventos/linhas no resumo, save aditivo
  (`_v20`, migração renormaliza; sistema explorado da Fase 14
  alimenta a região), offline no teto de 8h (≤ 1 dia da expansão
  por janela), tick agregado por dia com caminho rápido ocioso.
- **UI vertical**: aba **🗺️ Expansão cósmica** no Painel Global com
  mapa SVG (Origem, regiões, territórios com anel dourado,
  cartografadas com anel verde, rotas/gargalos, cadeados),
  relatório, expedições, cartões de região com cotações e ações,
  formulário de rota, cartografia/privacidade, comparação,
  descobertas e histórico. Conquistas traduzidas EN/ES (corpo dos
  painéis segue PT-BR — pendência adiada, ver abaixo).

### Servidor autoritativo (`server/expansion.mjs`, schema v16)

- Mundo vivo: `state.expansion20` no `world_state` (migração
  aditiva na leitura), interesse das 6 civilizações simuladas por
  região com deriva mensal determinística, expedições simuladas
  espaçadas (≥ 45 dias do mundo) avançando conhecimento coletivo e
  podendo registrar descobertas — sempre rotuladas como simuladas,
  sem tocar progresso de jogadores. `/api/world` expõe `expansion`.
- Tabelas aditivas v16: `exp_settings`, `exp_profiles`,
  `exp_charts`, `exp_claims`, `exp_contributions`, `exp_history`
  (backup/restore incluídos, pais antes dos filhos).
- Endpoints: públicos `GET /api/expansion`,
  `GET /api/expansion/report`, `GET /api/expansion/regions/:id`;
  autenticados `GET /api/expansion/overview`,
  `POST /api/expansion/privacy`, `POST /api/expansion/chart`,
  `POST /api/expansion/claims`,
  `POST /api/expansion/claims/:id/contribute`,
  `POST /api/expansion/claims/:id/cancel`; admin
  `GET /api/admin/expansion/summary`. Feature `cosmicExpansion` em
  `/api/version`.
- **Cartografia compartilhada com privacidade**: mapa só é visível a
  outros com `shared=1` **e** opt-in do dono (padrão desligado);
  compartilhar sem opt-in → 403; desligar opt-in revoga todos os
  mapas; upsert mantém o maior conhecimento; primeiro mapa com
  conhecimento ≥ 50 concede prestígio; idempotência com fingerprint.
- **Competição regulada entre jogadores**: 4 modos, escrow da cidade
  sincronizada, fatia do jogador com teto e rival simulada líder
  mantendo ≥ 25%, outros jogadores na mesma região dividem fatias
  sem exclusão, máximo de 4 regulações abertas por jogador e 1 por
  região, mediação concede prestígio, expiração (7 dias reais) ou
  cancelamento devolve **90%** do escrow (10% de custo
  administrativo declarado) e conclusão concede prestígio não
  comprável. Ninguém perde colônia, descoberta ou progresso.
- Exclusão de conta liquida regulações abertas (reembolso) e apaga
  mapas/perfil da expansão.
- **UI online**: aba **🗺️ Expansão** com prestígio, opt-ins,
  regiões/conhecimento coletivo/rival simulada, registrar e
  compartilhar mapa, regulações com escrow/contribuição/
  cancelamento, mapas compartilhados recebidos, histórico e ranking
  opt-in; servidor antigo/indisponível é declarado, nunca fingido.

## Parcial / pendências honestas

- **~Zero jogadores reais**: cartografia compartilhada e competição
  entre jogadores funcionam e foram testadas com contas
  descartáveis, mas começam vazias; concorrentes visíveis são as
  civilizações simuladas rotuladas.
- **Android**: sem SDK neste ambiente → **sem APK/AAB**; desempenho
  medido no Node/Chromium headless (abaixo), não em aparelho real.
- **Pendências adiadas pelo Joao, não executadas nesta fase**
  (registradas porque a fase toca nelas): playtest e complexidade
  inicial (a expansão é conteúdo de fim de jogo, gated); servidor
  gratuito dormindo (primeira visita pode demorar); Android
  real/AAB; push/OAuth/SMTP; i18n do corpo dos painéis novos
  (conquistas EN/ES sim, painel PT-BR); sociedade vazia.
- Balanceamento por simulação automatizada, sem playtest humano;
  custos/recompensas podem precisar de ajuste com jogadores reais.

## Técnica

- Cliente: `src/core/expansion.js` (~63 KB) no build concatenado;
  `index.html`/`city-empire.html` 1.492,0 KB; PWA cache
  `city-empire-shell-1.15.0-beta`. Zero dependências de runtime.
- Servidor: `server/expansion.mjs` (~34 KB) no padrão das fases
  anteriores (mutex, escrow, idempotência `exp20:`, filtro de texto,
  liquidação preguiçosa na expiração, cleanup de conta).
- Determinismo: hash por região/dia para risco e deriva rival;
  mesma sequência de ações → mesmo estado (testado).
- Desempenho medido (Node, esta máquina): 3.600 dias com expansão
  ativa ≈ 44 ms; painel da expansão ≈ 1,05 ms/chamada; suíte da
  fase (22 testes, incluindo simulação longa cliente/servidor)
  ≈ 3,4 s. Tick ocioso tem caminho rápido (só deriva mensal).

## Testes

- Novos: `tests/phase20.test.mjs` — **22/22** (catálogos/honestidade,
  gating, 4 tipos de expedição e risco limitado, descobertas com
  efeito real, território reusando a Fase 14, hubs/rotas e
  distância/gargalo, passageiros conservando população, cartografia
  e privacidade/opt-in, competição regulada nos 4 modos sem perda,
  relatório consistente, conservação de estoques/moedas,
  determinismo, migração/save/recuperação, offline no teto de 8h,
  conquistas/métricas, mundo vivo no servidor, versão/schema/
  endpoints, cartografia no servidor com privacidade/idempotência,
  competição com escrow/fatias/cancelamento, cleanup de conta,
  backup v16 com tabelas `exp_*`, simulação longa sem
  NaN/negativo e desempenho).
- Suíte completa: **399 testes, 394 aprovados sob contenção de CPU**
  (arquivos em paralelo numa VM de 1,5 CPU); as 5 falhas foram
  limiares de desempenho pré-existentes (Fases 8/16/17) e um
  `ECONNRESET` transitório (Fase 10) — **todos aprovados isolados**
  (tick 365 dias 6 civs = 578 ms; F16 100 anos = 7,4 s; F17 30 anos
  servidor = 8,6 s; F8 tick = 3,57 ms). Mesmo padrão registrado nas
  Fases 17–19; nenhum teste foi enfraquecido.
- Screenshots mobile 390×844 sem erros de console:
  `screenshots/fase20-expansao-mobile.png` (mapa/relatório),
  `fase20-regioes-mobile.png`, `fase20-relatorio-mobile.png`,
  `fase20-online-mobile.png` (aba online). Nota: o Chromium sandbox
  deste ambiente não tem rede (nem localhost); a ferramenta
  `tools/screenshot-phase20.mjs` abre o build via `file://` dentro
  do perfil do Chromium (CDP por pipe) e injeta na aba Online o
  payload **real** de `/api/expansion/overview` obtido do servidor
  local semeado — captura da UI real, sem fingir rede.

## Problemas encontrados e correções

- Expedição de colonização dava conhecimento 55 (< 60 p/ sistema
  explorado), então o território prometido não liberava: ganho
  ajustado p/ 65 (científica 40, econômica 30, diplomática 25).
- Gargalo comercial marcava rotas saudáveis: limiar 50% → 35% da
  capacidade efetiva.
- Replay idempotente de regulação retorna 200 (não 201) — teste
  corrigido, comportamento mantido.
- Catálogo cósmico 5 → 13 sistemas quebrou expectativa antiga do
  teste da Fase 14 (atualizada com comentário) e as 5 conquistas
  novas precisaram de tradução EN/ES em `MISSION_I18N`.
- Desempenho sob contenção: caminho rápido ocioso no tick do
  cliente (sem expedições/hubs/rotas/territórios/regulações, só
  deriva mensal — mesmo resultado) e no `ensureExpansionState` do
  servidor; descobertas só são verificadas enquanto houver
  descoberta não encontrada.
- Captura de tela: Chromium sandbox exige CDP por pipe (sem porta),
  perfil pré-criado e build dentro do perfil; ferramenta adaptada e
  documentada.

## Produção (verificada em 14/12/2026)

- Commit `354025c8b9fbadd22bf62dd58d10a118921aab21` (43 arquivos de
  texto via snapshot-push; screenshots PNG ficam só no workspace —
  o snapshot do conector é UTF-8, como nas fases anteriores).
- Deploy Render acompanhado: `/health` passou de 1.14.0-beta/schema
  v15 para **1.15.0-beta, schema v16, Postgres** em ~1 min.
- Jogo em `/` HTTP 200 (1.548.291 bytes, build 1.15.0-beta com a
  expansão), `/sobre` HTTP 200, `/api/version` com
  `cosmicExpansion: true`, `/api/world` com `expansion` (8 regiões,
  rival líder rotulada `simulated: true`) e
  `/api/expansion/report` público com a nota de honestidade.
- Conta descartável em produção: registro 201, sync 200, overview
  200 (8 regiões, opt-in desligado por padrão), compartilhar mapa
  sem opt-in → 403 `share_opt_in_required`, opt-in ligado, mapa
  compartilhado 200 (+10 prestígio), regulação de mediação 201
  (fatia jogador 45% / rival simulada 55%, escrow 50.000),
  contribuição 200 (escrow 60.000), cancelamento 200 com reembolso
  de 90% conferido no saldo (500.000 → 494.000), prestígio final 15
  e **conta excluída** (200, `deleted: true`).
- Resíduos declarados: a regulação cancelada (#1) e seu histórico/
  contribuições permanecem como registro histórico no banco; mapas
  e perfil da expansão da conta de teste foram apagados pelo
  cleanup; nenhuma ação fora da conta descartável.

## Relação com o GDD

Expande o universo explorável e a rede interestelar previstos para o
fim de jogo sem alterar decisões anteriores: ficção rotulada,
conflito apenas abstrato e regulado, sem destruição/roubo de
progresso, IA só por regras determinísticas sem API paga, jogador no
controle, offline essencial no teto de 8h, saves preservados e
honestidade sobre ~zero jogadores reais. Registro adicionado ao
final de `docs/GDD.md`.
