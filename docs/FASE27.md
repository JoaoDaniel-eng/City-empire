# City Empire — Fase 27: inteligência artificial e autonomia total do universo

**Versão:** 1.22.0-beta · **Schema:** v23 (aditivo) · **Data:** 15/12/2026
**Autorização:** Joao autorizou explicitamente a Fase 27 em 2026-12-15.
Somente a Fase 27 foi executada; a Fase 28 **não** foi iniciada.

## Resumo

A Fase 27 é uma **camada de autonomia** sobre os sistemas existentes —
não um segundo jogo nem um catálogo duplicado. Ela reutiliza as
civilizações autônomas e personalidades da Fase 15, os ecossistemas da
Fase 16, o assistente das Fases 8/18, a IA civilizacional da Fase 21,
os emergentes da Fase 19, a diplomacia das Fases 11/12/24 e o tempo
universal da Fase 26. Cada civilização simulada relevante passa a ter
um **agente** com objetivos estratégicos, prioridades, preferência
política, estratégia de expansão, perfil diplomático, foco tecnológico,
estratégia de recursos, adaptação, confiança nos pares e memória
histórica resumida — e decide por regras determinísticas auditáveis,
sem API externa/paga, sem gerar recursos do nada e sem vantagem
injusta. O jogador consulta decisões/motivos/resultados e limita ou
desliga a autonomia por domínio; o assistente estratégico explica e
compara estratégias, mas **nunca decide estratégia sozinho, nunca
gasta gemas e nunca faz transação real**.

Honestidade declarada na interface e na API: **~zero jogadores
reais**; as 6 civilizações são **simuladas e rotuladas**; decisões são
por regras/estatística interna (não é IA generativa nem rede neural);
balanceamento vem de simulação, sem playtest do Joao nem aparelho
Android real ainda.

## Arquivos criados

- `src/core/autonomy27.js` — agentes, personalidades, economia/
  diplomacia/ambiente autônomos, emergentes, assistente estratégico,
  controles e painel (offline, determinístico).
- `server/autonomy27.mjs` — autonomia no mundo vivo autoritativo
  (tick mensal) + 4 projetos cooperativos de autonomia com
  escrow/idempotência/mutex, expiração, suspender/retomar,
  cancelar/expirar devolvendo 90%, prestígio proporcional com
  devolução do excedente, ranking opt-in e cleanup na exclusão.
- `tests/phase27.test.mjs` — 19 testes novos.
- `tools/screenshot-phase27.mjs` — capturas mobile 390×844.
- `docs/FASE27.md` — este documento.

## Arquivos modificados

- `src/core/sim.js` — tick no `accrue`, resumo offline dentro do teto
  de 8h, métricas `auto27*`, migração renormalizando `autonomy27`.
- `tools/build.mjs` — inclui o módulo no arquivo único.
- `src/data/buildings.js` / `src/data/i18n.js` — 5 conquistas da fase
  com tradução EN/ES.
- `src/ui/app.js` — aba **🤖 Autonomia** no Painel Global (controles,
  assistente, agentes, emergentes, transparência).
- `src/ui/online-ui.js` — aba **🤖 Autonomia** online (servidor).
- `server/world.mjs` — tick/validação/view da autonomia no mundo vivo.
- `server/app.mjs` — rotas `/api/autonomy27*`, admin, cleanup,
  feature flag `universeAutonomy`, versão 1.22.0-beta.
- `server/db.mjs` — schema v23 aditivo (`auto27_*`).
- `server/backup.mjs` — tabelas `auto27_*` no backup.
- `src/core/online.js`, `package.json` — versão 1.22.0-beta.
- Testes antigos: asserções de versão/schema atualizadas
  (1.22.0-beta / v23), sem afrouxar limiares.
- Docs: STATUS, CHANGELOG, README, ROADMAP, API, GDD.

## Implementado (por item do escopo)

### 27.1 Ecossistema de IAs
6 agentes (um por civilização simulada da Fase 15), cada um com:
objetivos estratégicos (objetivo da F15 + prioridades dominantes),
prioridades em 8 eixos (economia, comércio, ciência, expansão,
diplomacia, ambiente, defesa, sociedade), preferência política,
estratégia de expansão, perfil diplomático, foco tecnológico,
estratégia de recursos, adaptação (0–100), confiança nos pares,
memória histórica resumida (teto 24) e decisões recentes (teto 40).
Impressão de comportamento distinta por civilização (teste exige
≥5 comportamentos diferentes; simulação mostra 6).

### 27.2 Personalidades configuráveis que mudam com causa
9 perfis pedidos: expansionista, comercial, científico, diplomático,
conservador, industrial, ambientalista, defensivo e inovador — cada
um mapeado à personalidade existente da Fase 15 (conservador→
equilibrada, defensivo→isolacionista, inovador→tecnológica,
científico→científica, diplomático→diplomática), sem duplicar o
sistema. Revisão trimestral escalonada (mínimo de 360 dias no perfil):
pressões de ambiente, crise/dívida, aprovação, tecnologia, cultura,
comércio, reputação e maturidade industrial podem mudar o perfil,
sempre com **causa registrada** no histórico/memória e refletida na
personalidade da Fase 15. O jogador pode configurar o perfil de uma
civilização simulada no cenário local (declarado: não altera o mundo
compartilhado).

### 27.3 Inteligência econômica autônoma nas regras reais
Decisões semanais escalonadas por civilização, sempre com o tesouro/
estoques/dívida reais da Fase 15: amortização de dívida com moedas
reais; compra de escassez de outra civilização com transferência
exata de moedas e estoque (conservação testada) e contrato registrado;
investimento por utilidade (infraestrutura, indústria, ciência,
comércio, educação/saúde, resiliência, logística de expansão)
gastando o próprio tesouro com reserva; ajuste de imposto limitado
por saúde fiscal/aprovação. Sem renda da Fase 15, a autonomia só
gasta/transfere — **não cria recurso** (teste de conservação).

### 27.4 Inteligência diplomática autônoma
Pares avaliados mensalmente por confiança/interesse/risco: deriva de
relação, tratados (aliança estratégica, comercial, científico,
ambiental), rompimento quando confiança/risco deterioram e ajuda em
crise como transferência real de tesouro. Conflitos permanecem
**abstratos**: nenhuma destruição de cidade nem roubo de progresso.

### 27.5 Ambiente reage; IA avalia longo prazo
A atividade de cada civilização pressiona a região de ecossistema
correspondente da Fase 16 (poluição, emissões, biodiversidade,
vegetação, água, solo), com cuidado conforme personalidade/tecnologia.
Saúde ecológica ruim afeta saúde/aprovação da civilização; boa saúde
melhora saúde/cultura. Civilizações ambientalistas/prudentes investem
o próprio tesouro em recuperação quando a saúde está baixa.

### 27.6 Eventos emergentes com causa
Detecção mensal com causa e consequência identificáveis: líder
comercial, avanço tecnológico, crise ambiental/migração, infraestrutura
de aliança, estresse de colapso econômico, recuperação, colônia
autônoma e disputa por recursos. Cooldown de 720 dias por
tipo/civilização para não repetir.

### 27.7 Assistente estratégico do jogador
Reutiliza `analyzeCity` (Fase 8) e índices de ecossistema: desempenho,
previsões, problemas principais com motivo/consequência/custo, riscos,
comparação de 3 estratégias abstratas de 30 dias com premissa e risco,
recomendação de expansão, emergentes recentes e cadeias de causa.
Honestidade exibida: recomenda com motivos, **não executa decisão
importante sem autorização, nunca gasta gemas, nunca faz transação
real, nunca decide estratégia sozinho** (teste verifica moedas/gemas
intactas após o relatório).

### 27.8 IA por regras, sem API externa
Determinística, offline, gratuita e auditável. Serviço externo foi
avaliado e **não integrado**: finalidade seria texto mais variado;
custo recorrente, dependência de rede, privacidade e disponibilidade
não se justificam; alternativa local cumpre o escopo. Registrado em
`AUTO27_EXTERNAL_AI_NOTE` e exibido no painel.

### 27.9 Transparência e controle
Painel mostra controles por domínio (economia, diplomacia, ambiente,
eventos, assistente) em desligado/baixa/média/alta, respeitando também
o teto `aiAutonomy` da Fase 19; agentes com objetivos/prioridades/
última decisão/memória; histórico de transparência com domínio,
moedas, motivo e resultado; emergentes com causa/consequência.
Desligar um domínio para as decisões daquele domínio (testado);
desligar o assistente remove o relatório. Controles locais não alteram
o mundo compartilhado do servidor.

### Servidor autoritativo
Mundo vivo ganha agentes simulados com personalidade/objetivo/
adaptação/confiança/ambiente/prestígio/memória limitados e tick
mensal determinístico (ação por utilidade entre indústria, ciência,
comércio, ambiente, diplomacia e reservas; decisão com motivo/
consequência; sem criar recurso; personalidade pode mudar após 360
dias com causa; emergentes com cooldown anual). Projetos cooperativos
de autonomia (observatório de decisões, conselho de IAs, rede de
mediação, arquivo de memória) com escrow do save sincronizado,
idempotência, mutex, expiração, suspender/retomar, cancelar/expirar
devolvendo 90%, conclusão com prestígio proporcional e devolução do
excedente, ranking opt-in, auditoria e cleanup na exclusão de conta.
Schema v23 aditivo; backup inclui `auto27_*`.

### Eficiência
Decisões por intervalos escalonados (semanal/mensal/trimestral) e
modelos agregados — sem milhares de agentes contínuos. Tetos: 6
civilizações, 40 decisões/civ, 24 memórias/civ, 240 histórico, 120
emergentes, 72 séries, 3.650 dias/chamada. Simulação longa de 10 anos
multi-civilização medida em teste (ver Testes).

## Critérios 27.10 (checklist)

- [x] Civilizações autônomas tomam decisões consistentes
  (determinismo testado: mesmo estado → mesmos contadores/perfís).
- [x] Decisões têm consequências verificáveis (tesouro, estoques,
  tratados, ambiente, histórico com motivo/resultado).
- [x] Economia da IA respeita as regras (conservação testada; sem
  recurso criado; sem negativos/NaN em 10 anos simulados).
- [x] Diplomacia funciona (tratados, rompimento, ajuda em crise;
  conflitos abstratos).
- [x] Eventos emergentes têm causas/resultados (testado).
- [x] Assistente dá recomendações úteis com motivos e comparação de
  estratégias, sem decidir pelo jogador.
- [x] Jogador mantém controle (limitar/desligar por domínio; teto da
  Fase 19 respeitado; cenário local declarado).

## Testes

529 testes no total: 19 novos da Fase 27 (19/19) e suíte completa executada arquivo a arquivo — 528/529 aprovados na passagem completa; a única falha foi o ECONNRESET transitório pré-existente da Fase 10, aprovado ao rerodar o teste isolado (1/1), sem afrouxar limiares. Simulação longa multi-civilização de 10 anos (3.650 dias) dentro do teste de desempenho, sem NaN/negativos e com históricos limitados. Capturas mobile 390×844 sem erros de console (`screenshots/fase27-*.png`, servidor local semeado pelas APIs reais; payload real de overview injetado na aba online porque o Chromium sandbox não tem rede — método declarado no roteiro).

## Problemas encontrados e correções

- Na primeira simulação isolada, diplomacia/emergentes quase não
  disparavam e a revisão de personalidade tinha bug de escalonamento
  trimestral — limiares e fórmula corrigidos antes dos testes formais.
- Emergente de líder comercial repetia a cada 180 dias — cooldown
  aumentado para 720 dias por tipo/civilização.
- O relatório do assistente incrementava contador ao renderizar o
  painel — efeito colateral removido.

## Limitações e pendências honestas

- ~Zero jogadores reais: sociedade/mercado/organizações/diplomacia
  entre jogadores seguem vazios até haver comunidade; civilizações
  simuladas são rotuladas em toda a interface/API.
- Balanceamento por simulação, **sem playtest do Joao** e sem aparelho
  Android real; PWA instalável e `capacitor.config.json` prontos, mas
  **nenhum APK/AAB** foi gerado/validado (sem Java/Android SDK neste
  ambiente) e nada foi publicado na Google Play.
- Textos novos dos painéis em PT-BR (conquistas traduzidas EN/ES);
  tradução completa dos painéis segue pendente.
- Arquivo único ~2,15 MB e servidor free que dorme quando ocioso —
  pontos fracos adiados por decisão do Joao (terminar as fases antes
  de corrigir), registrados no STATUS.
- A lista numerada de “282 decisões aprovadas” do Pacote 3 segue
  **não localizada no projeto**; decisões continuam distribuídas entre
  GDD, documentos de fase e STATUS, sem alteração silenciosa.
- Personalidade configurável vale para o cenário local; no servidor,
  agentes simulados evoluem pelas regras do mundo vivo.

## Executável

Projeto executável: `npm run build` gera `city-empire.html` +
`index.html`; `npm test` roda a suíte; produção em
https://city-empire-6o3n.onrender.com (Render + Neon free, custo R$0).
Fase 28 não iniciada — aguarda autorização do Joao.
