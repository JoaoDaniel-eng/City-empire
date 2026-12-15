# City Empire — Fase 28: economia, sociedade e governança em escala universal

**Versão:** 1.23.0-beta · **Schema:** v24 (aditivo) · **Data:** 15/12/2026
**Autorização:** Joao autorizou explicitamente a Fase 28 em 2026-12-15.
Somente a Fase 28 foi executada; a Fase 29 **não** foi iniciada.

## Resumo

A Fase 28 é uma **camada universal** sobre os sistemas existentes —
não um segundo jogo nem um catálogo duplicado. Ela reutiliza os
mercados das Fases 10/11, o comércio regional da Fase 25, as
organizações/legislação da Fase 24, os governos regionais da Fase 21,
a sociedade/cultura da Fase 17, a economia/dívida da Fase 8 e as
civilizações autônomas das Fases 15/27. Consolida mercados
inter-regionais com características próprias, integração econômica
entre civilizações, governança federada em 7 níveis, políticas
públicas com efeitos mensuráveis, desenvolvimento humano em escala
maior, cultura/intercâmbio, crises de governança com causa e
recuperação, e painel de administração universal com filtros.

Honestidade declarada na interface e na API: **~zero jogadores
reais**; as 6 civilizações são **simuladas e rotuladas**, nos mesmos
tetos; comércio/crédito/investimento só transferem moedas e estoques
existentes (conservação testada), taxas/logística são sinks
declarados, a inflação é limitada por construção e nenhum recurso
infinito é criado; **crescimento econômico não garante
desenvolvimento social**; crises nascem de causas identificáveis,
nunca destroem cidades nem roubam progresso; sanções são abstratas
com teto coordenado de 15%; políticas não dão privilégio a nenhuma
crença; IA determinística por regras, sem API externa paga, e o
jogador mantém o controle. Balanceamento por simulação, sem playtest
do Joao nem aparelho Android real ainda.

## Arquivos criados

- `src/core/universal28.js` — mercados inter-regionais, integração,
  governança federada, políticas, sociedade, cultura, crises e painel
  universal (offline, determinístico).
- `server/universal28.mjs` — camada universal no mundo vivo
  autoritativo (tick mensal) + 4 projetos cooperativos universais com
  escrow/idempotência/mutex, expiração, suspender/retomar,
  cancelar/expirar devolvendo 90%, prestígio proporcional com
  devolução do excedente, ranking opt-in e cleanup na exclusão.
- `tests/phase28.test.mjs` — 20 testes novos.
- `tools/screenshot-phase28.mjs` — capturas mobile 390×844.
- `docs/FASE28.md` — este documento.

## Arquivos modificados

- `src/core/sim.js` — tick no `accrue`, resumo offline dentro do teto
  de 8h, métricas `uni28*`, migração renormalizando `universal28`.
- `tools/build.mjs` — inclui o módulo no arquivo único.
- `src/data/buildings.js` / `src/data/i18n.js` — 5 conquistas da fase
  com tradução EN/ES.
- `src/ui/app.js` — aba **🌌 Universal** no Painel Global (governança
  federada, políticas, mercados, civilizações/sociedade/cultura,
  acordos/crédito/sanções, crises, histórico).
- `src/ui/online-ui.js` — aba **🌌 Universal** online (servidor).
- `server/world.mjs` — tick/validação/view da camada universal no
  mundo vivo; categoria de histórico `governanca`.
- `server/app.mjs` — rotas `/api/universal28*`, admin, cleanup,
  feature flag `universalGovernance`, versão 1.23.0-beta.
- `server/db.mjs` — schema v24 aditivo (`uni28_*`).
- `server/backup.mjs` — tabelas `uni28_*` no backup.
- `src/core/online.js`, `package.json` — versão 1.23.0-beta.
- Testes antigos: asserções de versão/schema atualizadas
  (1.23.0-beta / v24), sem afrouxar limiares.
- Docs: STATUS, CHANGELOG, README, ROADMAP, API, GDD.

## Implementado (por item do escopo)

### 28.1 Economia universal integrada
Produção/consumo das civilizações existentes, comércio/importação/
exportação em mercados inter-regionais, investimentos via acordos,
crédito com taxa por risco, dívida/tributação das civilizações,
inflação limitada (índice de preços preso em [0,5; 2] por
construção), escassez/excedentes por oferta×demanda agregada e
mercados regionais/interestelares — tudo respeitando a lógica
econômica central, com conservação testada e sem recurso infinito.

### 28.2 Mercados inter-regionais
9 mercados (regiões da Fase 25) × 6 mercadorias, cada um com oferta,
demanda, preço, volume, logística por distância, taxa, restrição
comercial, dependência, concorrência, infraestrutura e oportunidade.
Distância e infraestrutura afetam custo/eficiência. Compra/venda do
jogador transfere estoque/moedas com civilização simulada rotulada;
logística + taxa são sinks declarados (conservação testada).

### 28.3 Integração econômica entre civilizações
7 tipos de acordo (tratado comercial, fornecimento, contrato de
longo prazo, investimento estrangeiro, projeto compartilhado, mercado
integrado, bloco econômico) com aceitação determinística por
confiança/relação/aprovação/crise, redução de tarifa, fluxo diário
conservado entre tesouros, tarifas coletadas, riscos declarados e
encerramento sem multa. Tarifas próprias limitadas a 25%; sanções
abstratas com teto coordenado de 15%, temporárias e reversíveis.
Crédito universal com taxa por risco fiscal, pagamento do tesouro da
civilização e perda parcial declarada em renegociação.

### 28.4 Governança federada
7 níveis (local, regional, planetário, interestelar, central,
organizações internacionais, instituições universais), cada um com
escopo, competências e peso orçamentário configurável (normalizado).
Fundo orçamentário alimentado pelo jogador, gasto diário limitado ao
fundo — sem fundo, a efetividade cai sem endividar o jogador.

### 28.5 Legislação e políticas públicas
11 áreas (tributação, comércio, educação, saúde, segurança, ambiente,
tecnologia, migração, infraestrutura, distribuição, direitos) em
níveis −2..+2, com efeitos mensuráveis graduais e trade-offs
declarados (ex.: tecnologia eleva inovação e pressiona emprego;
segurança excessiva pesa na liberdade/confiança). Nenhum privilégio
de crença.

### 28.6 Sociedade e desenvolvimento humano
Índices por civilização: qualidade de vida, educação, saúde, emprego,
desigualdade, mobilidade, habitação, segurança, cultura, serviços,
tecnologia, estabilidade, corrupção e desenvolvimento (fórmula
transparente no painel). Evolução gradual em direção a alvos que
combinam sociedade existente, ambiente e políticas — teste prova que
economia em 98 com educação/saúde baixas e desigualdade alta **não**
gera desenvolvimento alto.

### 28.7 Cultura e identidade
Perfis culturais da Fase 17 (festival, monumento, artes, música,
costumes, patrimônio) com integração/tensão por civilização.
Intercâmbio cultural pago, com cooldown, gerando cooperação/integração
ou tensão administrável conforme relação — sem privilégio de crença.

### 28.8 Estabilidade e crises de governança
8 tipos de crise (fiscal, instabilidade, descontentamento,
desigualdade, corrupção, administrativa, institucional, separatismo
abstrato) detectados por limiares dos sistemas (dívida/tesouro,
aprovação, desigualdade, corrupção, estabilidade, tensão, fundo
vazio, concentração orçamentária), sempre com causa registrada e
cooldown — consequência de sistemas/decisões, não punição aleatória
constante. Respostas: reforma, apoio ou mediação (custo/efeito
declarados); recuperação gradual; nenhuma destruição de progresso.

### 28.9 Painel de administração universal
Aba 🌌 Universal com população total, economia, produção/consumo via
mercados, recursos/inventário, desenvolvimento social, estabilidade,
tecnologia, governança federada, diplomacia (acordos/sanções),
desigualdade, ambiente, séries históricas e histórico — com filtros
por região, civilização, planeta/sistema e período na API do painel
(`uni28Panel(state, now, filters)`).

### Servidor autoritativo
Mundo vivo ganha camada universal por civilização simulada
(desenvolvimento, desigualdade, estabilidade, corrupção, integração,
tensão, memória/decisões limitadas), índice de preços limitado
derivado dos mercados do mundo, tick mensal determinístico com
decisões explicáveis, integração com transferência entre tesouros
existentes e crises de governança com causa/cooldown. Projetos
cooperativos universais (fundo de estabilização, mercado integrado,
instituto de desenvolvimento, conselho federado) com escrow do save
sincronizado, idempotência, mutex, expiração, suspender/retomar,
cancelar/expirar devolvendo 90%, conclusão com prestígio proporcional
e devolução do excedente, ranking opt-in, auditoria e cleanup na
exclusão de conta. Schema v24 aditivo; backup inclui `uni28_*`.

### Eficiência
Passos mensais agregados e modelos por índices — sem simular cada
habitante/objeto. Tetos: 6 civilizações, 9 mercados, 24 acordos, 12
créditos, 240 histórico, 72 séries, 3.650 dias/chamada. Simulação
longa de 10 anos medida em teste (ver Testes).

## Critérios 28.10 (checklist)

- [x] Mercados integrados (9 mercados × 6 mercadorias, comércio do
  jogador e fluxos de acordos com conservação).
- [x] Negociações com resultados coerentes (preço por
  oferta/demanda/escassez/logística/taxa; aceitação por
  confiança/relação; crédito pago do tesouro).
- [x] Governos com competências definidas (7 níveis com escopo,
  competências, orçamento e limites).
- [x] Políticas públicas afetam a sociedade (teste comparativo de
  720 dias: desenvolvimento sobe e desigualdade cai).
- [x] Indicadores sociais/econômicos consistentes (fórmula
  transparente; economia não garante desenvolvimento, testado).
- [x] Painel universal funciona (offline e online, filtros, séries).
- [x] Sistemas testados e documentados; projeto executável.

## Testes

20 testes novos da Fase 28 (20/20): honestidade/catálogos, cotação
completa, conservação de compra/venda, políticas comparativas,
economia≠desenvolvimento, governança federada, integração/fluxo,
teto de sanções, crédito, cultura/intercâmbio, crises com causa e
recuperação, painel com filtros, inflação limitada + simulação longa
de 10 anos, determinismo/migração/offline, conquistas/métricas,
versão/schema/endpoints/admin, escrow/idempotência/conclusão,
cancelar 90%/ranking opt-in, mundo vivo/validação e backup v24.
Suíte completa arquivo a arquivo: **548/549**, com o ECONNRESET
transitório pré-existente da Fase 10 aprovado ao rodar isolado
(1/1), sem afrouxar limiares. Capturas mobile 390×844 sem erros de
console (`screenshots/fase28-*.png`, servidor local semeado pelas
APIs reais; payload real de overview injetado na aba online porque o
Chromium sandbox não tem rede — método declarado no roteiro).

## Problemas encontrados e correções

- Teste de migração usava `deserializeState` como se retornasse o
  estado direto; corrigido para `.state` (contrato real), sem mudar
  o jogo.

## Limitações honestas

~Zero jogadores reais (cooperação pronta e testada com contas
descartáveis, mas vazia; a interface declara); civilizações
simuladas rotuladas; balanceamento por simulação, sem playtest do
Joao nem aparelho Android real; nenhum APK/AAB (sem Java/Android
SDK) nem Google Play; textos novos majoritariamente PT-BR
(conquistas EN/ES); arquivo único crescendo (~2,2 MB, carregamento
sob demanda é item da Fase 29); servidor free dorme quando ocioso;
pontos fracos adiados seguem registrados; lista numerada de “282
decisões” segue não localizada no projeto. Custo segue R$ 0.
