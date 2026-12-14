# Fase 24 — Governança cósmica e ordem universal (1.19.0-beta)

Data: 14/12/2026. Schema **v20** (aditivo). Testes novos: **18**
(`tests/phase24.test.mjs`); suíte completa: **472 testes** (468 na
suíte completa sob contenção + 4 aprovados isolados: limiares de
desempenho pré-existentes das Fases 16/17 e ECONNRESET transitório
da Fase 10 — mesmo padrão honesto das fases anteriores, nenhum
teste enfraquecido). Auditoria do pacote 20–24 em
`docs/AUDITORIA-PACOTE-20-24.md`.

## Resumo

Camada interestelar de governança **sobre** os sistemas existentes,
sem duplicar: sociedade global entre jogadores (F11), geopolítica e
assembleia (F12), governança interestelar agregada (F14),
organizações globais (F19), expansão (F20), estágios pós-planetários
(F21), megaconstruções (F22) e fenômenos/ciência (F23). Cliente
offline determinístico (`src/core/governance.js`, estado aditivo
`state.governance24`, marcador `_v24`) + servidor autoritativo
(`server/governance.mjs`, tabelas `gov24_*`, schema v20) + estado
simulado compartilhado no mundo vivo (`world_state.governance24`,
tick mensal determinístico).

Honestidade declarada na UI, nos endpoints e aqui: há **~zero
jogadores reais**; civilizações concorrentes são **simuladas e
rotuladas**, participando sob as mesmas regras, quóruns, pesos e
tetos, sem vantagem. Conflitos são estratégicos/abstratos, com
resolução sempre diplomática — sem combate, sem destruição de
cidades e sem roubo/perda punitiva de progresso. Prestígio não
comprável. Correções adiadas pelo Joao **não** foram executadas
(playtest/complexidade inicial, servidor gratuito dormindo, Android
real/AAB, push/OAuth/SMTP, tradução completa do corpo dos painéis
novos, comunidade real) — apenas registradas.

## Organizações interestelares

6 tipos com objetivo, regras próprias, estágio mínimo
(pós-planetário F21), quórum, maioria qualificada, prazo de
votação, cota diária, custo de fundação, teto de fundo, áreas
legislativas permitidas e tipos de projeto permitidos:

- **Federação interestelar** (quórum 60%, maioria 66%, 10 dias);
- **Comunidade econômica**; **Organização científica**;
  **Aliança comercial**; **Instituição ambiental**;
  **Organização administrativa**.

Offline, 6 organizações simuladas semeadas (uma por tipo) com
membros/representantes nomeados das civilizações simuladas; fundo
inicial sai dos tesouros simulados (F15) e fica registrado no
ledger (conservação). Jogador adere (gate por estágio, teto de
membros e de **4 organizações por membro**), sai, define
representante e pode **fundar** organização própria pagando a
contribuição fundadora ao fundo; civilizações simuladas afins
aderem pagando do próprio tesouro. Liderança não abandona
organização com membros sem eleição; mandato de 360 dias, máximo
de 2 mandatos. No servidor, jogadores fundam/aderem/saem com as
mesmas regras (teto de 50 membros).

## Governança coletiva e votação anti-manipulação

Assembleias com 6 tipos de proposta (lei, revogação, orçamento,
projeto, regulamento, eleição), quórum/maioria/prazo por tipo de
organização, um voto por membro (trocável até o encerramento),
abstenção conta para quórum e não para maioria. Peso de voto
anti-manipulação exibido antes: tempo de adesão (0,25 → 0,5 → 1
aos 30/90 dias; no servidor também idade da conta), contribuição
soma no máximo +0,5, representante/líder +0,25, **teto de 1,75 por
membro** e **nenhum membro acima de 25% do peso total** em
organizações com 4+ membros (abaixo disso o teto matemático é
100/n). Regulamento só altera quórum/maioria/cota dentro de limites
constitucionais.

**Votação nunca transfere recursos automaticamente.** Orçamento
aprovado apenas *autoriza* gasto futuro; gastar exige ação
explícita, saldo já contribuído voluntariamente, autorização
vigente e teto de 60% do fundo por operação. Teste dedicado prova
que moedas e fundo não mudam pela votação/aprovação (cliente e
servidor). NPCs votam ao longo do prazo de forma determinística
(relação, reputação, afinidade com a área, hash).

## Legislação interestelar

8 áreas — comércio, exploração, mineração, colonização, proteção
ambiental, propriedade de infraestrutura, cooperação científica e
circulação de recursos — com 8 leis (uma por área), cada uma com
benefício/custo/ciência/estabilidade diários, duração e explicação
de consequências **antes** da proposta e no resultado. Organização
só legisla nas áreas do seu tipo. Lei aprovada entra em vigência
com prazo, gera efeitos diários reais e limitados (moedas e
ciência no pool existente), expira sozinha (renovação exige nova
assembleia) e pode ser revogada por assembleia, cessando os
efeitos e preservando o histórico. No servidor, leis vigentes têm
efeitos reais dentro da camada (ex.: comércio justo reduz a taxa
administrativa de projetos de 10% para 5%; cooperação científica
+15% de ciência de projetos; circulação +50% no teto diário de
contribuição).

## Diplomacia avançada

4 tipos de tratado (longo prazo, econômico, científico, aliança
estratégica abstrata) com proposta/aceite/**contraproposta**/recusa
determinísticos offline e entre jogadores no servidor; recusar não
pune; encerrar cessa efeitos sem multa oculta; efeitos diários
declarados e expiração. **Sanções abstratas** limitadas (4/8/12%),
**teto coordenado de 15%** contra o mesmo alvo, duração de 90 dias,
cooldown, custo administrativo e levantamento imediato
(reversível). **Disputas** resolvidas sempre diplomaticamente:
negociação com oferta/contraproposta, mediação por terceira
civilização, arbitragem determinística e administração
compartilhada 50/50 — prestígio/relação, nunca destruição.

## Economia transparente, fundos e projetos coletivos

Fundo coletivo por organização com **ledger auditável** (tipo,
ator, valor, saldo após cada operação; teste reconcilia saldo =
soma dos lançamentos). Contribuição voluntária com teto diário e
teto do fundo; cotas automáticas só com **consentimento explícito**
e teto diário do jogador — sem consentimento, nenhum débito.
Investimento do fundo apenas com orçamento autorizado, teto de
60% por operação e retorno de 108% em 180 dias registrado no
ledger. Saldo nunca negativo.

6 projetos de interesse coletivo (rede de comunicação,
infraestrutura energética, centro científico compartilhado,
corredor comercial, habitat compartilhado, projeto ambiental) com
meta, **escrow**, shares proporcionais, execução por dias,
prestígio/ciência proporcionais e benefícios diários de serviços
divididos nas shares com **teto total de 125% da meta**
(conservação). Cancelamento pela liderança/expiração devolve
**90%** do escrow não gasto proporcionalmente (95% com lei de
comércio justo no servidor), taxa administrativa registrada.
Financiamento pelo fundo só com orçamento autorizado e teto. No
servidor: mutex serializando mutações, idempotência com
fingerprint (conflito 409), débito/crédito apenas da cidade
sincronizada validada, ciência no pool existente com tetos e
**cleanup de conta** liquidando projetos próprios, devolvendo 90%
de contribuições em projetos alheios, dissolvendo organizações
próprias com distribuição proporcional do fundo e encerrando
acordos — nada fica preso.

## Segurança e estabilidade

Limites duros (tetos de peso/concentração/contribuição/fundo/
gasto/sanção/organizações) + heurísticas que apenas **sinalizam
para revisão humana, sem punição automática** (rajada de
contribuições, rajada de propostas, troca repetida de voto,
sanções em série), com **apelação** do jogador e revisão
(offline em 7 dias; no servidor pelo admin) que arquiva ou mantém
aviso — nunca confisca recursos. Estabilidade por organização e
índice de estabilidade universal derivados de leis, membros,
projetos e sanções. Histórico diplomático completo (fundação,
votação, lei, projeto, tratado, sanção, disputa, liderança,
reforma, contribuição, segurança, crise), com teto de retenção.

## Interface

- **Offline**: Painel Global → aba **🏛️ Governança cósmica**,
  vertical, resumo primeiro (organizações/leis/assembleias/
  projetos/tratados/prestígio, estabilidade, fundos, efeitos
  diários), regras de votação/fundo/segurança exibidas, dicas do
  assistente, consentimento de cotas, organizações com
  membros/representantes/pesos/leis/ledger, assembleias com
  placar/quórum/maioria, legislação vigente com consequências,
  projetos com escrow/shares, diplomacia por civilização, tratados/
  sanções/disputas, segurança/apelações, série mensal e histórico.
- **Online**: aba **🏛️ Governança** com estados honestos (servidor
  antigo sem a fase, sem login, indisponível apontando para o
  offline), organizações simuladas rotuladas, organizações de
  jogadores, fundar/aderir/contribuir/propor/votar/projetos/
  tratados/sanções/disputas/apelações e ranking opt-in.
- 5 conquistas novas (`a_gov24_org/lei/projeto/tratado/voto`, EN/ES)
  e métricas `gov24Orgs/Laws/Projects/Treaties/Prestige/Votes/
  Stability`. Classificação civilizacional (F14) soma organizações/
  tratados à integração e leis/projetos à administração, com tetos.
- Offline: no máximo 1 dia da camada por janela de 8h.

## Servidor e API

Schema v20 aditivo: `gov24_settings`, `gov24_profiles`,
`gov24_orgs`, `gov24_members`, `gov24_proposals`, `gov24_votes`,
`gov24_laws`, `gov24_ledger`, `gov24_projects`,
`gov24_contributions`, `gov24_agreements`, `gov24_flags`,
`gov24_history` (+ índices), incluídas no backup/restore (teste
dedicado). Endpoints públicos `GET /api/governance`,
`/api/governance/report`, `/api/governance/civilizations/:id`;
autenticados de overview/privacidade/organizações/propostas/
votos/projetos/tratados/sanções/disputas/apelações; admin
`GET /api/admin/governance/summary` e revisão de flags.
`/api/version` expõe `cosmicGovernance: true`; `/api/world` expõe
`governance` (6 civilizações e 6 organizações simuladas).
Detalhes em `docs/API.md`.

## Técnica e desempenho

- Cliente: 3.650 dias da camada em ~0,1s no smoke (teste com teto
  de 8s); painel ~1,4–2,6 ms/chamada (teste < 50 ms).
- Build único ~1.951 KB (`city-empire.html` = `index.html`), cache
  PWA `city-empire-shell-1.19.0-beta`.
- Determinismo testado (mesmo estado → mesmo resultado, cliente e
  mundo); migração de save antigo e valores absurdos clampados;
  simulação longa sem NaN/negativos/ciclos, histórico limitado.

## Screenshots mobile (390×844, sem erros de console)

`screenshots/fase24-governanca-mobile.png`,
`fase24-assembleias-leis-mobile.png`,
`fase24-fundos-projetos-mobile.png`, `fase24-online-mobile.png`
(`tools/screenshot-phase24.mjs`; Chromium sandbox sem rede: página
via `file://` e payload real de `/api/governance/overview` de
servidor local semeado injetado na aba Online — sem fingir rede).
PNGs ficam no workspace (snapshot do conector é UTF-8).

## Problemas encontrados e corrigidos na fase

- Teto de concentração de 25% zerava os pesos em organizações com
  menos de 4 membros (impossível matematicamente): teto passou a
  `max(25%, 100/n)` no cliente e no servidor, com a regra exibida
  qualificada.
- Fórmula iterativa inicial do teto permitia 25,43% com 4 membros:
  substituída pela condição `w <= outros × share/(1−share)`.
- Votos simulados rejeitavam lei científica em excesso (tecnologia
  inicial baixa das civs): base/afinidade recalibradas.
- Investimentos do fundo usavam campo temporário fora do save:
  migrados para `org.investments` normalizado.
- Sanções no servidor: `json_extract` não existe no Postgres —
  fallback manual implementado.

## Parcial / pendências honestas

- ~zero jogadores reais: governança entre jogadores está
  implementada e testada (local + produção com conta descartável),
  mas sem comunidade real ainda.
- Corpo dos painéis novos em PT-BR (títulos de conquistas EN/ES);
  tradução completa segue adiada.
- Sem playtest do Joao nem teste em Android real; sem APK/AAB
  (PWA instalável segue sendo a via mobile).
- Servidor gratuito dorme quando ocioso (primeira visita lenta).
- Push/OAuth/SMTP seguem não configurados.
- Fatia do fundo em projeto do servidor é registrada como
  contribuição do criador para share/reembolso, com a origem
  coletiva no ledger (documentado; refinamento futuro possível).

## Produção verificada (14/12/2026)

Snapshot-push em dois commits (código/docs/testes
`926409d9e10c045e88f4336d1bddbe564d61dab3`, 43 arquivos; build
`01a8a9e791738dac2e721290ccba60feb10d2036`), deploy automático no
Render. Verificado em https://city-empire-6o3n.onrender.com:

- `/health`: 1.19.0-beta, schema v20, Postgres, production.
- `/` e `/sobre`: HTTP 200 com build da Fase 24.
- `/api/version`: `cosmicGovernance: true`.
- `/api/world`: campo `governance` com 6 civilizações simuladas e
  6 organizações simuladas.
- `/api/governance/report`: 200, simulados rotulados e nota de
  honestidade (~zero jogadores reais).
- Conta descartável: criada, save sincronizado, overview com
  ranking vazio antes do opt-in; organização fundada com débito/
  fundo/ledger conferidos; orçamento proposto/votado/encerrado
  provando que a votação não transferiu recursos (moedas e fundo
  inalterados); projeto coletivo em escrow concluído com divisão;
  opt-in de ranking testado; **conta excluída ao final** (cleanup
  dissolveu a organização e liquidou o projeto).
- Resíduos: registros históricos da conta descartável podem
  permanecer em tabelas de histórico, sem conta ativa associada —
  declarado, como nas fases anteriores.
