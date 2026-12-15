# Fase 26 — Evolução universal e tempo de longuíssimo prazo (1.21.0-beta)

Data: 14/12/2026. Autorização explícita do Joao ("Autorizo começar a
Fase 26"). Somente Fase 26 executada; Fase 27 não iniciada.

## Resumo

A Fase 26 é a camada de longuíssimo prazo sobre as eras (F9/F18),
o calendário/mundo vivo (F10), a história (F9/F15/F19), as regiões
(F20/F25), os recursos (F13/F14/F23) e as civilizações
(F15/F19/F21) — **sem segundo jogo e sem catálogo duplicado**. O
tempo universal avança em passos resumidos e agregados (nunca
objeto a objeto), as eras universais avançam pelo **estado do
universo** (nunca só pelo tempo) e nada destrói progresso: declínio
tem recuperação, transformação reorganiza, habitabilidade tem piso
e o jogador nunca é apagado.

## Arquivos

- `src/core/deeptime26.js` — núcleo offline determinístico.
- `server/deeptime26.mjs` — tempo universal autoritativo no mundo
  vivo + projetos cooperativos temporais (escrow/idempotência).
- `src/core/sim.js`, `tools/build.mjs`, `src/ui/app.js`,
  `src/ui/online-ui.js`, `src/data/buildings.js`,
  `src/data/i18n.js` — integração (tick, offline no teto,
  métricas, aba "🌠 Tempo universal" offline e online, conquistas).
- `server/db.mjs` (schema v22 aditivo), `server/backup.mjs`,
  `server/world.mjs`, `server/app.mjs` — migração, backup, tick
  mensal do mundo vivo, rotas e feature `universalTime`.
- `tests/phase26.test.mjs` (17 testes novos),
  `tools/screenshot-phase26.mjs`,
  `screenshots/fase26-*.png` (390×844, sem erros de console).

## Implementado

- **7 eras universais** (Expansão → Consolidação → Grandes
  Civilizações → Integração Interestelar → Megaconstruções
  Universais → Inteligência Avançada → Transformações Cósmicas),
  condicionadas por regiões administradas (F25), redes (F25),
  classificação civilizacional (F14), megaconstruções (F14+F22),
  ciência (F9), vitalidade média das civilizações e
  sustentabilidade média das regiões. Efeitos declarados por era
  (pesquisa/comércio/energia/regeneração/manutenção) aplicados na
  camada temporal; painel mostra condições da próxima era.
- **Estrelas por região** (9, tipos variados): luminosidade com
  deriva lenta, energia disponível, habitabilidade com **piso 35**,
  fases (estável/variável/expansão lenta/adaptação), necessidade de
  adaptação administrável com custo declarado — modelo matemático
  abstrato, sem astrofísica em tempo real e sem punição destrutiva.
- **3 grupos galácticos** sobre as 9 regiões F25, com traços que
  evoluem (riqueza, dificuldade, concentração, avanço, declínio,
  isolamento, extremos, habitabilidade com piso 30, ambiente).
- **Recursos em escala extensa**: os 7 recursos cósmicos existentes
  ganham reservas finitas com **conservação** (reserva = inicial +
  regenerado + descoberto − extraído), extração, regeneração onde
  aplicável, descobertas determinísticas com teto, substituição
  tecnológica sob escassez/ciência, índice de valor e dependência
  por escassez. Nenhum recurso infinito não planejado.
- **Civilizações reagem**: 6 simuladas + jogador com vitalidade,
  fases (ascensão/estável/declínio/transformação/recuperação),
  decisões determinísticas com causa identificável; transformação
  reorganiza com piso de vitalidade 32; até 3 civilizações
  emergentes simuladas sob condições reais; o jogador nunca some.
- **Linha do tempo universal visual**: eventos reais da simulação
  (transições de era, adaptações estelares, descobertas, mudanças
  de fase, surgimentos, períodos resumidos) fundidos com o
  histórico existente (F9/F19), com filtro por período/categoria/
  civilização/região e comparação entre regiões/civilizações.
- **Velocidade temporal local**: pausado/normal/acelerada/muito
  acelerada + simular 10/50/100 anos por processamento resumido
  (teto 240 anos/chamada, passos de 1 ano). Não dá vantagem
  multiplayer; offline continua no teto competitivo de 8h; no
  mundo compartilhado o tempo autoritativo é o do servidor.
- **Proteção contra complexidade**: tetos (9 regiões/estrelas,
  7 recursos, ≤10 civilizações, timeline 260, séries 72), passos
  agregados mensais/anuais, resumo para regiões distantes.
- **Servidor**: tempo universal no mundo vivo (tick mensal,
  900 dias universais/mês do mundo), era pelo estado agregado,
  conservação e validação; 4 projetos cooperativos temporais
  (arquivo universal, observatório temporal, rede de adaptação
  estelar, santuário de recursos) com escrow do save sincronizado,
  idempotência, mutex, suspender/retomar, cancelar/expirar com
  devolução de 90% e prestígio proporcional; ranking só com opt-in.
- **5 conquistas** novas com métricas reais (era, anos, adaptação,
  história, surgimento), traduzidas EN/ES.

## Critérios 26.9 (checklist)

- [x] Linha do tempo universal funciona (eventos reais + histórico
  existente, filtros e comparação).
- [x] Evolução temporal modifica o universo (eras, estrelas,
  galáxias, regiões, recursos, civilizações).
- [x] Civilizações reagem às mudanças (decisões determinísticas com
  causa, declínio/recuperação/transformação/surgimento).
- [x] Recursos e regiões evoluem (reservas/conservação/valor;
  traços regionais/galácticos).
- [x] Velocidade temporal funciona (pausa/normal/acelerada/muito
  acelerada/períodos resumidos; sem vantagem multiplayer; teto
  offline preservado).
- [x] Consistência e desempenho preservados (determinismo,
  renormalização, simulação de 2.400 anos testada sem
  NaN/negativos, tetos de processamento).
- [x] Eventos históricos registrados (timeline local e do servidor).

## Testes

- `tests/phase26.test.mjs`: **17/17** (honestidade/limites, era não
  avança só por tempo, era avança por estado, pisos/adaptação,
  conservação/valor, reação das civilizações, velocidades/tetos,
  timeline/comparação, determinismo, migração/renormalização,
  offline 8h/métricas/conquistas, 2.400 anos, versão/schema/
  endpoints/admin, escrow/idempotência/conclusão, cancelamento
  90%/ranking opt-in, tick do mundo vivo/validação, backup v22).
- Suíte completa: **506/510** sob contenção de CPU; as 4 falhas são
  conhecidas e não lógicas (ECONNRESET transitório da Fase 10 e
  limiares de desempenho pré-existentes das Fases 16/17) e os três
  arquivos aprovam isolados (**62/62**). Nenhum teste foi afrouxado.
  Correção adicional: asserções antigas de `schema_migrations`
  (versão 20) em testes das Fases 12–24 foram atualizadas para 22 —
  sem isso o backup falhava e o servidor de teste não fechava.
- Capturas mobile 390×844 sem erros de console:
  `screenshots/fase26-tempo-mobile.png`,
  `fase26-estrelas-recursos-mobile.png`,
  `fase26-linha-do-tempo-mobile.png`, `fase26-online-mobile.png`.
  Nota honesta do método: o Chromium sandbox não tem rede; a aba
  online recebe por injeção o payload real de
  `/api/deeptime26/overview` do servidor local semeado.

## Problemas encontrados e correções

- Limiares iniciais de classificação civilizacional das eras
  estavam acima da escala real do jogo (teto 31 sem colônia etc.);
  recalibrados para a escala real (12/28/42/55/68/80) sem afrouxar
  a regra "era pelo estado, nunca só por tempo" — o teste de
  240 anos sem estado continua sem avançar de era.
- Fixture de teste offline precisou ajustar `lastSeen` (proteção
  anti-relógio), como nas fases anteriores.

## Limitações honestas / pendências

- ~Zero jogadores reais; civilizações concorrentes são simuladas e
  rotuladas; projetos cooperativos começam vazios.
- Balanceamento por simulação automatizada, sem playtest do Joao,
  sem Android real/APK/AAB (PWA instalável; Capacitor pronto).
- Textos dos painéis novos majoritariamente em PT-BR (conquistas
  EN/ES); tradução completa segue pendente.
- Arquivo único ~2,09 MB e crescendo; carregamento sob demanda é
  item da consolidação (Fase 29).
- Servidor free dorme quando ocioso (primeira visita pode demorar).
- Lista numerada de "282 decisões aprovadas" citada no Pacote 3
  segue **não localizada no projeto**; decisões distribuídas entre
  GDD, documentos de fase e STATUS, sem alteração silenciosa.
- Lista de correções adiada (playtest, entrada do jogador novo,
  servidor que dorme, Android real, retenção, i18n) segue pendente
  por decisão do Joao de terminar as fases primeiro.

## Executável

Build gerado (`city-empire.html` + `index.html`, arquivo único
~2.091,8 KB), versão **1.21.0-beta**, schema v22 aditivo (saves
preservados), publicado e verificado em produção (detalhes no
STATUS). Custo R$0 (Render + Neon free).
