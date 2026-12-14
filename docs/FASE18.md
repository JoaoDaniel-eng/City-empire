# Fase 18 — Tecnologias do futuro e transformação das civilizações (1.13.0-beta)

Data: 14/12/2026 · Quarta fase do pacote sequencial 15–19 (só a Fase 18;
Fase 19 não iniciada). Produção: https://city-empire-6o3n.onrender.com
(Render + Neon gratuitos, custo R$ 0). Repositório público
`JoaoDaniel-eng/City-empire`.

## Resumo

Progressão tecnológica gradual para eras extremamente avançadas, integrada
aos sistemas existentes sem duplicar nem apagar: ciência/eras (Fase 9),
assistente/automação (Fase 8), espaço/colônias (Fase 13),
energia/classificação cósmica (Fase 14), civilizações autônomas (Fase 15),
ecossistemas (Fase 16) e sociedade/trabalho (Fase 17). Determinístico por
regras, sem API externa, agregado (nunca habitante/robô a habitante),
offline dentro do teto de 8h, migração apenas aditiva, sem destruição de
progresso. **~Zero jogadores reais**, declarado na interface, nos
endpoints e aqui. Biotecnologia é **fictícia e abstrata** (índices de
agricultura, recuperação ambiental, medicina, alimentos, habitats e
materiais) — nenhuma instrução real, nenhum detalhe laboratorial.

## Implementado

### Progressão e novas eras
- 8 ramos de pesquisa × 5 patamares: IA, robótica, biotecnologia fictícia,
  computação, energia futura, indústria, transporte e urbanismo. Cada
  patamar exige era mínima, projeto científico prévio da Fase 9 quando
  aplicável, moedas, pontos do pool científico existente, dias simulados
  e manutenção diária. Máximo de 3 pesquisas simultâneas (uma por ramo);
  sem manutenção a pesquisa **pausa preservando progresso**; cancelar não
  reembolsa o já investido e preserva patamares concluídos.
- 39 sistemas implantáveis por nível 0–5, gated pelo patamar do ramo, com
  custo crescente em moedas, materiais existentes nos níveis altos,
  manutenção e demanda energética declaradas.
- 5 novas eras (índices 9–13) além da Era Futurista Avançada, sem apagar
  as 9 anteriores: Era da Cognição Distribuída, Era da Robótica
  Planetária, Era da Regeneração Biotecnológica, Era da Energia Estelar e
  Era da Harmonia Transplanetária. Cada uma tem identidade visual,
  construções, tecnologias, recursos, necessidades, desafios,
  oportunidades e paleta próprios. Avanço é **manual** (botão de
  celebração) após condições combinadas (era existente, patamares, índice
  tecnológico, sistemas, ramo-chave, colônias); era alcançada nunca
  regride e é refletida em `world.eraIndex`. Classificação integrada à
  classificação cósmica da Fase 14.

### IA avançada determinística (jogador no comando)
- 8 domínios: assistentes administrativos, planejamento urbano
  automatizado, gestão econômica inteligente, automação industrial,
  administração de colônias, tendências, previsões econômicas e
  otimização logística.
- Recomendações compreensíveis com **motivo, efeito esperado, custo e
  risco**; aceitar executa somente a ação escolhida pelo jogador;
  dispensar registra a intervenção e adia o retorno por 90 dias simulados.
- Controles do jogador: ligar/desligar imediato, prioridade, teto
  operacional diário, reserva mínima, custo máximo por rotina e
  domínios ligáveis/desligáveis. Histórico visível da IA.
- Automação sozinha: **somente rotinas operacionais pré-aprovadas** dentro
  dos limites. Nunca pesquisa, implanta sistema, avança era, muda
  política, gasta gemas nem dinheiro real, nem retira controle
  estratégico.
- Previsões determinísticas para 30/90/360 dias com confiança, fatores e
  aviso de que são projeções do jogo.

### Robótica, biotecnologia, computação, energia, indústria, transporte
- Robótica nos 8 setores pedidos (indústria, construção, agricultura,
  transporte, mineração, serviços públicos, pesquisa e manutenção), com
  produtividade, custo, energia e exposição do trabalho por setor.
  Deslocamento tecnológico ligado às profissões da Fase 17;
  requalificação financiável (10 níveis + fundo de transição) compensa —
  provado por teste com cidade gêmea sem requalificação.
- Biotecnologia fictícia/abstrata em agricultura, recuperação ambiental,
  medicina, alimentos, habitats e materiais biológicos; efeitos agregados
  limitados em ambiente/saúde/alimentos. Teste garante ausência de termos
  de instrução real no motor.
- Computação: centros de processamento, redes, computação distribuída,
  automação administrativa e malha planetária, com demanda energética
  explícita e geração limitada de pontos no pool científico existente.
- Energia futura: rede inteligente, armazenamento avançado, fusão
  compacta fictícia, energia orbital e distribuição automatizada,
  integrada à economia energética da Fase 14 (oferta/demanda/perdas/
  armazenamento compartilhado). Falta é **proporcional** (fator ≥ 0,35),
  sem colapso.
- Indústria transformada: fábricas automatizadas e cadeias circulares
  ligadas às economias planetária/interestelar; conversão conserva
  recursos (saída = 72% da entrada, perda de processo declarada, com
  contadores).
- Transporte respeitando progressão: redes automatizadas → alta
  velocidade → orbital (exige colônia extraterrestre) → interplanetário
  (exige colônia) → corredores interestelares fictícios (exige colônia
  interestelar da Fase 14).

### Transformação visual
- Paleta por nova era + sobreposições graduais no mapa (anéis/distritos
  luminosos e veículos automatizados) proporcionais à intensidade
  tecnológica; qualidade gráfica baixa desliga as sobreposições.
- Modos **Automático por era / Futurista / Clássico**; clássico mantém a
  paleta original (também respeita o tema clássico existente).

### Servidor autoritativo
- `server/future.mjs`: as 6 civilizações simuladas pesquisam os 8 ramos
  gradualmente (tecnologia, educação, economia e personalidade), implantam
  sistemas agregados, avançam pelas novas eras por limiares, com energia
  futura, deslocamento/requalificação ligados à Fase 17, eventos
  tecnológicos espaçados determinísticos, série histórica limitada e
  feedback pequeno/limitado em `civ.technology`.
- Interação do jogador: projetos tecnológicos conjuntos (8 tipos) com
  **escrow** da cidade sincronizada, idempotência com fingerprint, mutex,
  expiração/cancelamento com reembolso, conclusão com efeito real na
  civilização, prestígio tecnológico não comprável, ranking opt-in,
  resumo admin e cleanup de conta devolvendo escrow.
- Schema **v14 aditivo** (tabelas `fut_settings`, `fut_profiles`,
  `fut_projects`, `fut_contributions`, `fut_history`), backup lógico
  incluindo as tabelas novas na ordem pai→filho.
- Endpoints: `GET /api/future-technologies`,
  `GET /api/future-technologies/report`,
  `GET /api/future-technologies/civilizations/:id`,
  `GET /api/future-technologies/overview`,
  `POST /api/future-technologies/projects`,
  `POST /api/future-technologies/projects/:id/contribute`,
  `POST /api/future-technologies/projects/:id/cancel`,
  `POST /api/future-technologies/ranking`,
  `GET /api/admin/future-technologies/summary`. `/api/world` expõe
  `futureTechnologies`; `/api/version` expõe a feature
  `futureTechnologies`.
- Interface: aba offline **🚀 Futuro** no Painel Global e aba online
  **🚀 Futuro** (com erro honesto se o servidor estiver indisponível ou
  ainda sem a Fase 18). 4 conquistas novas com métricas `fut18*`,
  traduzidas EN/ES junto da versão.

## Parcial / pendente (honesto)

- Balanceamento é por **simulação automatizada**; playtest do Joao e
  teste em Android real continuam pendentes (ritmo de pesquisa/eras,
  custo energético e deslocamento precisam de retorno real).
- Textos novos majoritariamente em PT-BR (versão e conquistas em EN/ES),
  como nas fases anteriores.
- Sem APK/AAB (sem Java/Android SDK no ambiente; PWA instalável segue
  sendo o caminho), sem monetização real/Billing/AdMob, sem jogadores
  reais — nada disso é fingido.
- Visual futurista é sobreposição gradual + paleta, não redesenho
  completo de edifícios por era.

## Testes

- `tests/phase18.test.mjs`: **22/22** — painel/catálogos/honestidade,
  gating (era/ciência/moedas/duplicidade), pesquisa gradual/limite/
  pausa/cancelamento, robótica por setor (produtividade/custo/energia/
  trabalho + requalificação com cidade gêmea), biotecnologia abstrata,
  computação com custo energético, energia e falta proporcional,
  indústria circular/conservação, transporte por progressão/colônias,
  IA recomenda sem executar estratégia + aceitar/dispensar, controles da
  IA (teto/reserva/domínios/desligar), previsões determinísticas, novas
  eras sem regressão, visual por era + clássico, migração/save
  adulterado, offline no teto de 8h, simulação longa cliente (10 anos)
  sem NaN, servidor (migração aditiva, 10 anos, escala com 30
  civilizações), versão/schema/endpoints/admin, escrow/idempotência/
  conclusão com efeito real/cleanup, backup v14 com restauração e
  desempenho cliente/servidor.
- Suíte completa: **355 testes, 353 aprovados** na execução completa sob
  contenção de CPU compartilhada. As 2 falhas foram as já conhecidas e
  **aprovadas isoladas** logo depois, sem falha lógica:
  - limiar pré-existente de desempenho da Fase 16: 17,1s sob contenção
    contra limite de 15s; **6,25s isolado**;
  - `ECONNRESET` transitório na Fase 10; aprovado isolado (0,41s).
- Screenshots mobile 390×844 sem erros de console
  (`tools/screenshot-phase18.mjs`, servidor local temporário com contas/
  save de demonstração semeados pelas APIs reais; PNGs não sobem pelo
  snapshot-push): `screenshots/fase18-futuro-mobile.png`,
  `screenshots/fase18-ia-mobile.png`,
  `screenshots/fase18-sistemas-mobile.png`,
  `screenshots/fase18-online-mobile.png`. A captura mostra também a
  transformação visual no mapa (anéis/veículos) e a aba online em
  1.13.0-beta.

## Problemas encontrados e correções

1. Era lida só das métricas ignorava `world.eraIndex` (gating de ramos
   avançados falhava em cidade sem edifícios) → era efetiva é o máximo
   entre métricas e `world.eraIndex` (teto 8 nas eras existentes).
2. `sums.byBranch.computacao` undefined gerava NaN e **zerava os pontos
   de ciência** ao concluir o ramo de computação → guarda `|| 0`.
3. Transporte orbital não exigia colônia → `needsColony` adicionado
   (progressão respeitada).
4. Avanço de era não refletia em `world.eraIndex` → refletido sem
   regressão.
5. Offline: horas dentro do teto de 8h agora acumulam em `hourCarry`
   (máx. 1 dia civilizacional) e o resumo sempre registra a linha da
   fase quando houve tempo offline relevante.
6. Espelho offline das civilizações não tinha automação/circularidade/
   transformação visual (NaN no detalhe) → campos adicionados com
   normalização e evolução.
7. Energia do dia era calculada 3× no tick → uma única chamada.
8. Testes antigos de versão/schema atualizados para 1.13.0-beta/v14
   conforme o padrão das fases anteriores.

## Arquitetura

- Cliente: `src/core/future.js` (campo aditivo `state.future`, marcador
  `_v18`), integrado em `sim.js` (tick/offline/migração/métricas),
  efeitos limitados via `derivedCache` em `world.js` (clamps, padrão das
  Fases 13/16/17), visual em `render.js`, aba em `app.js`, aba online em
  `online-ui.js`, build single-file em `tools/build.mjs`.
- Servidor: `server/future.mjs` (campo aditivo `state.futureTech` no
  mundo vivo), tick após a Fase 17 em `world.mjs`, validação de faixas,
  migração v14 em `db.mjs`, backup em `backup.mjs`, rotas/cleanup/feature
  em `app.mjs`.
- Zero dependências runtime novas; JavaScript + Canvas 2D preservados.

## Android

Sem mudança de stack: PWA instalável + `city-empire.html` single-file.
APK/AAB continuam pendentes por ausência de Java/Android SDK no ambiente
e conta Google Play; nada é fingido. Teste em aparelho Android real
continua pendente.

## GDD

Registro da Fase 18 adicionado ao `docs/GDD.md` sem alterar decisões do
GDD. Regras preservadas: fase por fase, IA nunca joga pelo jogador nem
retira controle, sem anúncios forçados/pay-to-win abusivo, sem destruição
de cidades ou roubo de progresso, monetização real só após balanceamento
+ Billing oficial (não integrada).

## Pendência da Fase 17

O cartão de aprovação expirado no push dividido da Fase 17 deixou
`index.html`, `city-empire.html` e as evidências atualizadas de
`docs/FASE17.md` fora do repositório (servidor/jogo em produção já
estavam em 1.12.0-beta). Esses arquivos atualizados foram incluídos no
push normal da Fase 18, conforme instruído, sem reexecutar a ação
expirada isoladamente. Resultado registrado na seção de publicação abaixo.

## Publicação e verificação de produção

- Push principal (41 arquivos: código, servidor, testes, docs — incluindo
  `docs/FASE17.md` com as evidências da Fase 17): commit
  `35ec4e5e54bd422f9dfed11953d7d0f4a0131a02` na `main`, aprovado e
  confirmado; registro de sincronização atualizado.
- Deploy Render automático a partir da `main` verificado em produção em
  14/12/2026: `/health` ok com `version: 1.13.0-beta`,
  `schemaVersion: 14`, Postgres; `/api/version` com feature
  `futureTechnologies: true`; `/api/future-technologies/report` e
  `/api/future-technologies/civilizations/nova_tecnica` respondendo com
  índices reais e nota de honestidade (~zero jogadores reais);
  `/api/world` expondo `futureTechnologies`; `/sobre` 200.
- Jogo servido em produção já é o build 1.13.0-beta da Fase 18 (HTML
  servido idêntico, byte a byte, ao `index.html` local gerado pelo
  build — o servidor gera o bundle a partir do código publicado).
- **Pendência restante**: o cartão de aprovação do push dividido de
  `index.html` expirou novamente (sem loop, conforme instruído), então
  `index.html` e `city-empire.html` **no repositório** continuam na
  versão anterior, embora produção já sirva o build novo. Falta um push
  aprovado desses dois arquivos (e desta seção de evidências) para o
  repositório refletir o build single-file atual. Nenhuma conta de teste
  foi criada em produção nesta verificação; sem resíduos.
