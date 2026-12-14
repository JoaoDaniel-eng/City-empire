# Fase 17 — Sociedade avançada, cultura e desenvolvimento humano (1.12.0-beta)

Data: 14/12/2026. Terceira fase do pacote sequencial 15–19, entregue
sozinha, sobre a Fase 16 publicada (1.11.0-beta). Produção:
https://city-empire-6o3n.onrender.com (Render free + Neon free, custo
R$ 0; o servidor gratuito dorme quando ocioso). Hoje há **~zero
jogadores reais** — declarado na interface e nos endpoints.

## Resumo

A sociedade deixa de ser só satisfação agregada: classes, os 9 grupos
populacionais existentes (classe × faixa etária, Fase 8), comunidades,
profissões, educação, saúde, segurança, lazer, habitação e mobilidade
social evoluem juntos, ligados à economia, ao governo/políticas, à
tecnologia, à cultura (11 áreas e IDH da Fase 9), aos ecossistemas
(Fase 16), às civilizações autônomas (Fase 15) e ao espaço (Fases
13–14) — sem duplicar nem apagar nenhum sistema anterior. Tudo é
agregado (nunca habitante a habitante), determinístico por regras,
offline dentro do teto de 8h e sem destruição de progresso.

## Implementado

### Cliente offline (`src/core/human.js`, campo aditivo `state.human` no save v3)
- **Índices compostos transparentes**: desenvolvimento humano com
  fórmula exibida (Educação 18% + Saúde 18% + Mobilidade 12% + Cultura
  10% + Coesão 10% + Habitação/Segurança/Lazer 12% + Trabalho 10% +
  Participação/Confiança 10%), educação, saúde, bem-estar/qualidade de
  vida, habitação, segurança, lazer, mobilidade, desigualdade, coesão,
  confiança, aprovação, participação, vitalidade cultural, turismo,
  qualidade do trabalho, desemprego tecnológico, requalificação e
  expectativa de vida agregada — com causas identificáveis, série
  mensal (≤36) e histórico (≤60).
- **Classes e mobilidade**: baixa/média/alta evoluem da moradia real
  (classTier dos edifícios) com fluxo de mobilidade conservado
  (soma = 100); 6 comunidades agregadas com satisfação derivada das
  necessidades reais; os 9 grupos existentes aparecem no painel com
  satisfação, renda e necessidade mais cobrada.
- **Cultura e identidade**: do jogador (língua como identificador
  fictício, tradição, arquitetura, festival, monumento realmente
  construído, gastronomia representativa, artes, música, costumes,
  patrimônio, instituições) e de cada uma das 6 civilizações simuladas
  (festival/monumento/gastronomia/artes/música/costumes/patrimônio
  próprios e distintos), com efeitos reais limitados via `derivedCache`
  (satisfação, produtividade, pesquisa, turismo, IDH, demanda — todos
  com teto, lidos por `world.js`).
- **Crenças/filosofias opcionais e respeitosas**: 6 tradições/
  filosofias fictícias diversas (Rio, Semente, Farol, Tecelagem,
  Estrela Guia, Praça Aberta), sem caricatura de religiões reais.
  Postura padrão e sempre disponível: **sociedade laica e plural**.
  Reconhecer uma tradição muda identidade, festival, instituições e
  participações populacionais (com teto; "sem tradição" permanece
  relevante), mas **não entra em nenhuma fórmula de índice** — todas
  as posturas têm efeito mecânico exatamente igual, provado por teste.
  Troca livre e gratuita, sem privilégio e sem penalidade.
- **Educação e conhecimento**: escolas, universidades, instituições
  técnicas, formação profissional, programas científicos e intercâmbio
  acadêmico (prédios/ciência existentes reusados) afetam produtividade,
  inovação (pontos no pool de ciência existente, com teto) e
  desenvolvimento social; 6 áreas de investimento nível 0–5 com custo
  crescente e manutenção diária (sem moedas: efeito reduzido, sem
  negativizar nem apagar progresso).
- **Saúde e qualidade de vida**: atendimento, hospitais/postos,
  prevenção, saúde pública, acesso, bem-estar e expectativa de vida,
  conectados a poluição/saúde ambiental dos ecossistemas — afetam
  satisfação e produtividade de forma limitada.
- **Mercado de trabalho avançado**: 12 profissões agregadas com
  qualificação, demanda, salário-índice, participação e exposição à
  automação; tecnologia (fábrica robótica, centro de IA, ciência)
  substitui atividades expostas (deslocamento/desemprego tecnológico)
  e cria demanda qualificada; requalificação/aprendizagem e
  investimento em trabalho compensam a transição.
- **Cultura, entretenimento e turismo**: museus, teatros/cinemas,
  estádios, parques, centros culturais e monumentos alimentam
  vitalidade cultural e turismo cultural/histórico/natural/espacial,
  com rotas turísticas (máx. 4, uma por tipo), visitantes e receita
  diária limitados por população/hospedagem, festival celebrável com
  cooldown de 90 dias simulados e boost temporário limitado.
- **Participação popular**: pesquisas de opinião mensais sobre o tema
  mais fraco, demandas comunitárias geradas por condições reais
  (máx. 5 abertas), consultas populares com apoio/participação
  determinísticos. Adotar implanta política real por 90 dias e sobe a
  confiança; recusar apoio ≥60% reduz a confiança em 3 (50–59%: 1;
  <50%: +0,5) — consequência explicada e limitada, nunca punição
  arbitrária. Demandas ignoradas geram reclamações e erosão pequena
  com teto. Respostas: investir, plano público ou diálogo.
- **12 programas sociais/culturais** com custo, manutenção, duração e
  efeitos graduais (bolsas técnicas, professores, intercâmbio,
  pesquisa aplicada, prevenção, saúde mental, requalificação,
  aprendizagem jovem, festivais, museus itinerantes, ouvidoria,
  rotas de patrimônio); sem moedas para manutenção, o programa pausa.
- **UI**: aba **👥 Sociedade & cultura** no Painel Global (índices,
  fórmula, classes/grupos/comunidades, identidade, crenças/postura,
  investimentos, programas, profissões/automação, participação,
  turismo/rotas/festival, civilizações, histórico, nota de
  honestidade) e 4 conquistas novas (programa, desenvolvimento 70,
  participação, turismo 60) com tradução EN/ES.

### Servidor autoritativo (`server/human.mjs`, schema v13 aditivo)
- Sociedade/cultura das 6 civilizações simuladas evoluem no tick do
  mundo vivo a partir de sociedade/economia/tecnologia/cultura/
  infraestrutura/personalidade (Fase 15), ambiente regional (Fase 16)
  e colônias (turismo espacial): índices completos, classes,
  profissões com automação/deslocamento, crenças fictícias diversas
  com postura plural padrão e sem privilégio mecânico, cultura
  própria por civilização, causas, eventos sociais/culturais
  espaçados por condições reais e série mensal limitada; feedback
  pequeno e limitado em qualidade de vida/educação/saúde/cultura.
- **Projetos sociais/culturais do jogador** (8 tipos: educação
  técnica, intercâmbio, saúde preventiva, requalificação, festival,
  patrimônio/turismo, participação, bem-estar) com mutex,
  idempotência, escrow da cidade sincronizada validada, expiração/
  cancelamento com reembolso, efeito real na civilização ao concluir,
  prestígio social não comprável, ranking opt-in, resumo admin e
  limpeza com reembolso na exclusão de conta.
- Endpoints em `/api/human-development` (+ `/report`,
  `/civilizations/:id`, `/overview`, projetos, ranking,
  `/api/admin/human-development/summary`); `/api/world` expõe
  `humanDevelopment`; feature flag `humanDevelopment` em
  `/api/version`. Aba **👥 Desenvolvimento** no Online com erro
  honesto se o servidor estiver indisponível.
- Migração v13 apenas aditiva (`hum_settings`, `hum_profiles`,
  `hum_projects`, `hum_contributions`, `hum_history`), incluídas no
  backup lógico; `world_state.humanDev` aditivo com normalização.

## Parcial / pendente (honesto)
- Balanceamento por simulação automatizada; **playtest do Joao e
  jogadores reais pendentes** (~zero hoje) — pesos podem precisar de
  ajuste com uso real.
- Textos novos majoritariamente em PT-BR (conquistas e versão
  traduzidas EN/ES; corpo do painel ainda PT-BR, como fases anteriores).
- Sem teste em aparelho Android real; sem APK/AAB (sem Android SDK no
  ambiente — Capacitor/PWA preparados, como antes).
- Servidor free dorme quando ocioso (primeira visita pode demorar).
- Monetização real (Billing/AdMob) continua **não** integrada.

## Testes
- Novos: `tests/phase17.test.mjs` — **20/20** (painel/índices/grupos/
  classes/comunidades; serviços reais; mobilidade social; cultura por
  civilização e do jogador; crenças opcionais com igualdade mecânica
  exata entre posturas; educação→produtividade/inovação/ciência;
  saúde×poluição/prevenção; trabalho/automação/desemprego
  tecnológico/requalificação; entretenimento/turismo/rotas;
  participação afetando decisão; festival/programas/investimentos/
  pausa sem moedas; determinismo e 100 anos cliente sem NaN;
  migração/renormalização de save; offline no teto de 8h; servidor:
  cultura por civilização, migração aditiva, 30 anos + escala 30 civs,
  versão/schema/endpoints, escrow/idempotência/conclusão/efeito real,
  admin, backup v13, exclusão de conta com reembolso).
- Suíte completa: **333 testes; 331 aprovados na execução completa** e
  os 2 restantes aprovados isolados logo depois — um limiar de
  desempenho pré-existente da Fase 16 (100 anos de ecossistemas:
  15,8s sob contenção de CPU compartilhada vs. limite de 15s; 6,1s
  isolado; já falhava antes da Fase 17 com 15,6s) e um `ECONNRESET`
  transitório de rede local. Nenhuma falha lógica.
- Desempenho medido: 100 anos cliente (sociedade) ~1,15s; 30 anos
  servidor (mundo completo) ~3,3s; build single-file ~1.224,8 KB.
- Capturas mobile 390×844 sem erros de console:
  `screenshots/fase17-sociedade-mobile.png`,
  `fase17-cultura-mobile.png`, `fase17-participacao-mobile.png`,
  `fase17-online-mobile.png` (PNGs não sobem pelo snapshot-push).

## Problemas encontrados e correções
- Cidade vazia derrubava cultura/requalificação a ~0 e gerava receita
  turística indevida → pisos de índices, turismo ponderado por
  população e pesos 35/25/30/10 entre tipos (não punir ausência de
  programa espacial).
- Classes convergiam para a moradia dominante → fluxo de mobilidade
  conservado somado ao alvo de moradia real.
- Testes antigos asseriam versão/schema anteriores → atualizados para
  1.12.0-beta/schema v13 (padrão das fases anteriores).
- `src/ui/app.js` usava funções de ecossistemas sem import explícito
  (funcionava no bundle concatenado) → imports corretos adicionados
  junto aos da Fase 17; bundle verificado com `node --check`.

## Arquitetura
Mesmo padrão das Fases 13–16: módulo offline aditivo no save v3 com
tick diário e `derivedCache` limitado; serviço autoritativo no
servidor com mutex/idempotência/escrow; schema aditivo; backup;
abas no Painel Global e no Online; conquistas; build single-file por
concatenação (`src/core/human.js` após `ecosystems.js`, helpers com
sufixo `17` para não colidir no bundle). Entradas reais calculadas
1× por lote de dias/painel (nunca por quadro). Zero dependências
runtime novas (cliente: nenhuma; servidor: só `pg`, como antes).

## Android
Android-first mantido: PWA instalável, layout mobile 390×844
verificado, offline essencial. APK/AAB continuam pendentes de
Android SDK/conta Google Play (fora desta fase, sem fingir prontidão).

## GDD
Dentro das decisões do GDD, sem alterá-las: sociedade/cultura/
desenvolvimento humano agregados e determinísticos, crenças
fictícias opcionais sem privilégio, participação com consequências
explicadas, sem destruição de progresso, sem monetização forçada.
Registro de fase adicionado ao `docs/GDD.md`.

## Publicação e evidências (registrado na Fase 18)

- Commit da Fase 17 na `main`: `d8fdb79decac45a31eb68605aad3e32993fe3544`
  ("City Empire 1.12.0-beta: Fase 17 sociedade avancada, cultura e
  desenvolvimento humano", 14/12/2026).
- Servidor/jogo em produção verificados em 1.12.0-beta após o deploy
  (Render + Neon gratuitos).
- Pendência: um cartão de aprovação expirou no push dividido de
  `index.html`; `city-empire.html` e esta seção de evidências também não
  subiram na ocasião. Os arquivos atualizados foram incluídos no push
  normal da Fase 18 (1.13.0-beta), sem reexecutar a ação expirada
  isoladamente.
