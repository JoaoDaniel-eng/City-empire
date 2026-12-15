# City Empire — Histórico de alterações

## 1.26.0-beta — Gráficos novos (15/12/2026, aprovados pelo Joao)
- **Só camada visual — nenhuma regra de economia muda.** Prédios com
  fachadas em gradiente e tom variado, janelas com moldura/reflexo,
  varandas, vitrine e placa no comércio, telhados detalhados, sombras
  suaves em camadas, prefeitura com colunas e cúpula, obra com
  guindaste e moeda de coleta pulsante.
- **Cidade mais viva:** árvores e pinheiros, arbustos com flores,
  parque com caminho e lago, rio com brilho animado, montanha com
  neve, moradores com sombra e carrinhos circulando; céu com sol e
  halo, lua/estrelas nas eras avançadas, nuvens e passarinhos.
- **Desempenho:** detalhe por zoom/qualidade (Economia = essencial),
  LOD acima de 170 edifícios, culling de viewport e desenho em lote;
  cidade típica ~7 ms/quadro medido, sem custo de quadro vs. 1.25.
  Zero assets externos; arquivo único ~2,29 MB (gzip ~564 KB).
- Schema v25 sem mudança; 4 testes novos de gráficos (581 no total).
  Detalhes e antes/depois em `docs/GRAFICOS.md`. Fase 30 não iniciada.

## 1.25.0-beta — Pontos fracos adiados (15/12/2026, PUBLICADA e verificada em produção)
- **Entrada do jogador novo**: revelação progressiva — cidade,
  construção, missões e tutorial primeiro; painéis avançados
  (assistente/online/império/global/sociedade/futuro/espaço/cósmico/
  governança/universal) desbloqueiam por marcos reais de nível,
  população ou era, com aviso amigável e opção “mostrar tudo” nas
  configurações. Save antigo/veterano mantém tudo visível (migração
  aditiva). Tutorial revisado p/ construir→produzir→coletar→melhorar.
- **Servidor dormindo mitigado sem gastar**: listen-first com banco em
  background e retries, shell/PWA servidos enquanto acorda, `/health`
  e `/api/*` respondendo “waking”, cliente com estado “acordando o
  servidor” e retry com backoff só onde é seguro, service worker com
  teto de 3,5s p/ abrir pelo cache. Plano pago NÃO contratado; o sono
  da plataforma gratuita continua existindo.
- **Métricas locais** de sessão inicial (1º prédio/coleta/nível) só no
  aparelho, visíveis nas configurações, com desligar/limpar; sem
  telemetria externa.
- **EN/ES** da entrada/tutorial/HUD/desbloqueios/acordando-servidor;
  corpo dos painéis avançados segue PT-BR declarado.
- Schema v25 sem mudança; 12 testes novos (577 no total). Detalhes em
  `docs/PONTOS-FRACOS-1.25.md`. Fase 30 não iniciada.
- **Frente B (pacotes/documentação, mesma versão, publicada junto)**:
  roteiro de playtest de 15 min no celular (`docs/PLAYTEST.md`), pacote de
  lançamento com textos honestos e instrução de 1 min p/ o código de
  boas-vindas no admin — nenhum código criado em produção, nada enviado
  (`docs/LANCAMENTO.md`), estado real da PWA e caminho Capacitor→AAB sem
  fingir APK/AAB (`docs/ANDROID.md`), retenção verificada no código com
  passo a passo SMTP/OAuth/FCM do Joao (`docs/RETENCAO.md`) e documento
  final da rodada com antes/depois 0–7 e a decisão do servidor dormindo
  com números (`docs/PONTOS-FRACOS.md`). Plano pago NÃO contratado.

## 1.24.0-beta — Fase 29, consolidação/integração/otimização (15/12/2026)
- **Sem conteúdo novo de jogo e sem Fase 30**: auditoria completa de
  26 sistemas com classificação honesta (validado/parcial/pendente/
  não validado/planejado) e evidências, na aba 🧩 Consolidação e no
  diagnóstico interno restrito ao admin.
- **Correções reais**: save local ganhou backup rotativo contra
  corrupção (antes um único slot podia perder o progresso); save
  adulterado com infinito é saneado na migração; históricos
  duplicados compactados com resumo e totais conservados (save
  maduro −6,1%); painel do mundo com lazy init.
- **Desempenho medido**: arquivo único 2.305.418→2.236.892 bytes
  (−3,0%), gzip 581.143→552.064 (−5,0%), servidor com gzip/ETag/304,
  minificação leve no build preservando o offline single-file
  (code-splitting avaliado e não adotado por quebrar o arquivo único).
- **Simulação adaptativa** Completo/Equilibrado/Economia por
  dispositivo ou escolha do jogador, sem mudar regras nem economia;
  auditoria/reparo periódicos agregados, nunca destrutivos.
- Servidor: diagnóstico interno somente admin
  (`/api/admin/diagnostics29`), schema v25 aditivo (`diag29_runs`),
  backup/restore incluindo a tabela nova; 16 testes novos (565 no
  total). Detalhes em `docs/FASE29.md`; auditoria do Pacote 3
  (25–29) em `docs/AUDITORIA-PACOTE-25-29.md`.

## 1.23.0-beta — Fase 28, economia/sociedade/governança universal (15/12/2026)
- **Camada universal sobre o existente** (mercados F10/F11, comércio
  regional F25, organizações/legislação F24, governos regionais F21,
  sociedade F17, economia/dívida F8, civilizações F15/F27), sem
  segundo jogo nem catálogo duplicado.
- **Mercados inter-regionais** 9 regiões × 6 mercadorias com oferta,
  demanda, preços, volume, logística por distância, taxas,
  restrições, dependência, concorrência e oportunidades; compra/
  venda com conservação testada e sinks declarados; inflação
  limitada por construção (índice em [0,5; 2]).
- **Integração econômica**: 7 tipos de acordo (tratado, fornecimento,
  contrato longo, investimento estrangeiro, projeto compartilhado,
  mercado integrado, bloco econômico), crédito com taxa por risco,
  tarifas limitadas a 25% e sanções abstratas com teto coordenado de
  15% — benefícios e riscos declarados.
- **Governança federada** em 7 níveis com responsabilidades,
  orçamento e competências próprias; **11 políticas públicas** com
  efeitos mensuráveis e trade-offs, sem privilégio de crença.
- **Desenvolvimento humano** com fórmula transparente: crescimento
  econômico não garante desenvolvimento social (testado); cultura/
  intercâmbio; **crises de governança com causa** e recuperação sem
  destruição de progresso; painel de administração universal com
  filtros por região/civilização/planeta/sistema/período.
- Servidor autoritativo: camada universal no mundo vivo e 4 projetos
  cooperativos universais com escrow/idempotência; schema v24
  aditivo; 20 testes novos (549 no total). Detalhes em
  `docs/FASE28.md`.

## 1.22.0-beta — Fase 27, inteligência artificial e autonomia total do universo (15/12/2026)
- **Camada de autonomia sobre o existente** (civilizações F15,
  ecossistemas F16, assistente F8/F18, IA civilizacional F21,
  emergentes F19, diplomacia F11/F12/F24, tempo F26), sem segundo
  jogo nem catálogo duplicado; decisões por intervalos/modelos
  agregados com tetos.
- **Agentes por civilização simulada** com objetivos, prioridades,
  política, expansão, diplomacia, tecnologia, recursos, adaptação,
  confiança e memória resumida; comportamentos diferentes.
- **9 personalidades configuráveis** (expansionista, comercial,
  científico, diplomático, conservador, industrial, ambientalista,
  defensivo, inovador) que **mudam com causa registrada**.
- **Economia/diplomacia autônomas nas regras reais**: tesouro/
  estoques/dívida/comércio/investimento/imposto com conservação;
  tratados/rompimento/ajuda por confiança/interesse/risco; conflitos
  abstratos, sem destruição nem roubo de progresso.
- **Ambiente reage** à atividade das civilizações; **emergentes com
  causa/consequência**; **assistente estratégico** que explica e
  compara estratégias sem decidir pelo jogador, sem gastar gemas.
- **IA por regras internas, sem API externa/paga** (avaliada e não
  integrada, documentado); **controles de autonomia por domínio**
  (desligado/baixa/média/alta) e transparência de decisões.
- Servidor autoritativo: agentes no mundo vivo e 4 projetos
  cooperativos de autonomia com escrow/idempotência; schema v23
  aditivo; 19 testes novos (529 no total). Detalhes em
  `docs/FASE27.md`.

## 1.21.0-beta — Fase 26, evolução universal e tempo de longuíssimo prazo (14/12/2026)
- **Camada temporal sobre o existente** (eras F9/F18, mundo vivo
  F10, história F9/F15/F19, regiões F20/F25, recursos F13/F14/F23,
  civilizações F15/F19/F21), sem segundo jogo nem catálogo
  duplicado; passos resumidos/agregados com tetos.
- **7 eras universais pelo ESTADO do universo** (regiões, redes,
  classificação, megaconstruções, ciência, vitalidade,
  sustentabilidade), nunca só por tempo, com efeitos declarados.
- **Estrelas por região** (luminosidade/energia/habitabilidade com
  piso 35/adaptação administrável) e **3 grupos galácticos** com
  traços evolutivos sobre as 9 regiões.
- **Recursos em escala extensa** com reservas finitas e conservação
  (extraído + reserva = inicial + regenerado + descoberto),
  regeneração, descobertas com teto, substituição tecnológica,
  valor e dependência por escassez.
- **Civilizações reagem** (ascensão/declínio/transformação/
  recuperação, até 3 emergentes simuladas, decisões com causa);
  progresso do jogador nunca é apagado.
- **Linha do tempo universal** com eventos reais + histórico
  existente, filtros e comparação; **velocidade temporal local**
  (pausa/normal/acelerada/muito acelerada/períodos resumidos) sem
  vantagem multiplayer e sem furar o teto offline de 8h.
- Servidor autoritativo: tempo universal no mundo vivo e 4 projetos
  cooperativos temporais com escrow/idempotência; schema v22
  aditivo; 17 testes novos (510 no total). Detalhes em
  `docs/FASE26.md`.

## 1.20.0-beta — Fase 25, escala cósmica e camada regional/de rede (14/12/2026)
- **Sem terceiro catálogo de estruturas gigantes**: a fase é a
  camada regional sobre F14/F22 — progressão estrutura → rede →
  região. 9 regiões cósmicas administráveis (origem + regiões F20)
  só com presença real, foco com trade-offs, indicadores derivados
  das fontes reais.
- **Energia regional** com produção/consumo/perdas, **reservas
  estratégicas** com alvo configurável, gargalo nomeado e crise de
  abastecimento limitada (fator mínimo 0,4, sem colapso).
- **Upgrades por estrutura existente** (+12% produção, +8%
  manutenção, −10% impacto por nível), impacto ambiental regional
  e **redes de habitats interligados**.
- **6 projetos de rede** em etapas (energia, mineração espacial,
  comunicação, corredor de transporte, logística de habitats,
  abastecimento estratégico) com escrow, suspender/cancelar com
  regra exibida e benefícios reais.
- **Comércio entre regiões** com conservação e taxa declarada;
  **risco financeiro** de projeto caro com confirmação explícita.
- **Painel consolidado** F14 + F22 + rede (%, custo futuro,
  previsão, retorno, responsável, problemas, priorizar/pausar).
- Servidor autoritativo: projetos de rede cooperativos e comércio
  inter-regional entre jogadores com escrow/idempotência; schema
  v21 aditivo; 21 testes novos (493 no total). Detalhes em
  `docs/FASE25.md`.

## 1.19.0-beta — Fase 24, governança cósmica e ordem universal (14/12/2026)
- **6 tipos de organizações interestelares** (federação, comunidade
  econômica, organização científica, aliança comercial, instituição
  ambiental, administrativa) com objetivos/regras próprios,
  membros/representantes, identidade, histórico e civilizações
  simuladas rotuladas sob as mesmas regras, sem vantagem.
- **Assembleias e votação anti-manipulação**: quórum/maioria
  qualificada/prazo por tipo, peso por tempo de adesão/idade da
  conta/contribuição com teto de 1,75 e concentração ≤25% (4+
  membros); **votação nunca transfere recursos automaticamente** —
  orçamento aprovado apenas autoriza gasto explícito dentro do fundo.
- **8 leis interestelares** (comércio, exploração, mineração,
  colonização, ambiente, infraestrutura, ciência, circulação) com
  consequências reais e limitadas explicadas antes/depois,
  vigência, expiração e revogação por assembleia.
- **Diplomacia avançada**: tratados com contraproposta, sanções
  abstratas limitadas/reversíveis com teto coordenado de 15% e
  disputas resolvidas sempre diplomaticamente (negociação,
  mediação, arbitragem, administração compartilhada).
- **Fundos coletivos transparentes** com ledger auditável, cotas só
  com consentimento, investimentos autorizados e **6 projetos de
  interesse coletivo** em escrow com benefícios proporcionais e
  teto de 125%; servidor com escrow/idempotência/mutex e cleanup
  devolvendo escrow/fundo.
- **Segurança**: heurísticas sinalizam revisão humana sem punição
  automática, com apelação; histórico diplomático completo.
- Schema v20 aditivo; 18 testes novos (472 no total). Auditoria do
  pacote 20–24 em `docs/AUDITORIA-PACOTE-20-24.md`.

## 1.18.0-beta — Fase 23, fenômenos cósmicos e ciência avançada (14/12/2026)
- **10 fenômenos cósmicos fictícios/inspirados exploráveis** (nebulosa,
  sistema binário, pulsar, remanescente de supernova, estrela de
  nêutrons, fonte de ondas gravitacionais, núcleo de alta energia,
  buraco negro, magnetar, quasar distante) com características,
  distância, gating por estágio/classificação/ciência/energia/
  equipamento e tetos; missões de observação/análise/coleta com
  participantes opcionais e shares, conhecimento por fenômeno,
  ciência no pool existente, reserva de extração finita e risco
  abstrato limitado (atraso/custo com teto) — sem combate nem
  destruição.
- **6 centros científicos avançados** (observatório, laboratório de
  alta energia, centro de pesquisa cósmica, plataforma de análise
  orbital, instalação espacial científica, rede distribuída) com
  especialização, capacidade, equipes agregadas limitadas pela
  população, custo/manutenção/energia e receita de serviços.
- **Pesquisa longa em 8 áreas** (astronomia, física fictícia,
  materiais, energia, computação, biologia, engenharia, estudos
  planetários): 16 projetos em etapas usando o pool de ciência
  existente, com benefícios concretos nas fórmulas do jogo.
- **8 descobertas raras não repetitivas** com condições reais da
  simulação (conhecimento, missões, pesquisa, centro, investimento,
  cooperação) e efeitos únicos limitados.
- **5 materiais fictícios de alta tecnologia** com origem/raridade/
  aplicações, venda com spread e teto diário e processamento para
  recursos cósmicos existentes com conservação testada.
- **Ciência colaborativa** offline (colônias/cidades/simuladas
  rotuladas) e no servidor autoritativo (jogadores reais):
  escrow/idempotência/mutex, divisão transparente de custos,
  resultados (prestígio + ciência + excedente) e propriedade
  intelectual fictícia proporcional, suspender/retomar/cancelar com
  reembolso de 90% declarado e cleanup devolvendo escrow.
- **Eventos científicos contextuais** espaçados e **centro de
  conhecimento** consultável com busca/filtros; civilizações
  simuladas sob os mesmos tetos sem vantagem; schema v19 aditivo;
  ~zero jogadores reais declarado.

## 1.17.0-beta — Fase 22, megaconstruções cósmicas e escala astronômica (14/12/2026)
- **8 estruturas de escala astronômica fictícias** (enxame de coletores
  solares, rede de estações, plataforma de pesquisa cósmica, complexo
  industrial orbital gigante, habitat gigantesco, anel habitacional
  interestelar, centro energético estelar, esfera de coleta
  energética) como projetos econômicos/tecnológicos reais em etapas:
  planejamento, orçamento, materiais cósmicos, mão de obra
  agregada/automação, tecnologia, tempo, capacidade, manutenção,
  energia, benefícios e riscos administrativos limitados; gating por
  estágio pós-planetário/classificação/ciência/energia e tetos
  rígidos; suspender/retomar/cancelar com regra exibida antes.
- **Construção colaborativa** cidades/colônias/civilizações simuladas
  offline e jogadores reais no servidor autoritativo: contribuições
  individuais, metas coletivas, financiamento, escrow/idempotência/
  mutex, distribuição de benefícios proporcional e transparente,
  participação administrativa, histórico, prestígio não comprável,
  expiração/cancelamento com reembolso de 90% declarado e cleanup
  devolvendo escrow (inclusive de projetos alheios).
- **Engenharia estelar fictícia** integrada à rede energética da
  Fase 14: coleta/distribuição com eficiência, perdas, custos,
  manutenção e venda do excedente com teto — sem energia infinita
  nem colapso punitivo.
- **Habitats gigantescos administráveis**: capacidade populacional,
  moradia/alimentos/energia/água/saúde/educação/lazer/administração,
  satisfação e economia própria, sem duplicar população de
  colônias/habitats anteriores.
- **Redes cósmicas** (energia/logística/comunicação/transporte/
  abastecimento/manutenção) ligando megaconstruções e territórios,
  com distância/capacidade/gargalo/custo.
- **Economia por estrutura** com conservação de estoques e
  rentabilidade (investido/receita/custos/payback), **legado/
  monumentos** com financiadores/construtores/administradores,
  conquistas e prestígio; civilizações simuladas rotuladas no mesmo
  catálogo/tetos/gating, sem vantagem.
- UI vertical (aba 🏗️ Megaconstruções offline e online), schema v18
  aditivo, saves preservados, offline no teto de 8h, ~zero jogadores
  reais declarado. Detalhes em `docs/FASE22.md`.

## 1.16.0-beta — Fase 21, civilizações ultraavançadas e pós-planetárias (14/12/2026)
- **Novos estágios civilizacionais** (multiplanetária distribuída →
  rede civilizacional pós-planetária) por **capacidades reais**
  (mundos/sistemas, megaconstruções, rede interestelar, energia,
  economia automatizada, sociedade distribuída, ciência), com
  fórmula ponderada, tetos por marcos reais e desbloqueios reais —
  sobre a classificação da Fase 14, sem duplicar.
- **Sociedade pós-planetária distribuída**: população por nó (origem,
  colônias planetárias, habitats/cidades orbitais, colônias autônomas
  e territórios), autossuficiência e dependência da origem caindo com
  autonomia/rotas/instituições/automação/energia; distância e
  comunicação afetam latência, administração e relações.
- **Economia avançada**: indústria automatizada, produção em
  habitats, recursos raros, serviços científicos, infraestrutura
  energética, comércio de alta tecnologia e **investimentos
  interestelares** com prazo/teto de retorno; produtividade e
  eficiência medidas; produção consome insumos reais (conservação,
  sem inflação descontrolada).
- **IA civilizacional determinística** em 3 modelos escolhíveis
  (assistiva, administrativa, autônoma limitada) em 8 domínios, com
  recomendações explicadas, teto diário, reserva, histórico
  auditável e desligar imediato — nunca decide estratégia sozinha,
  nunca gasta gemas; jogador no controle.
- **Estruturas sociais interestelares** (comunidades, redes culturais,
  institutos científicos, educação avançada, representação,
  organização supraterritorial) e **cultura/identidade por nó**
  (tradições, arquitetura, arte, filosofia, patrimônio) divergindo ao
  longo do tempo, com integração/tensão administrável.
- **Administração de civilização gigantesca**: governos regionais sem
  sobreposição, orçamentos independentes normalizados, políticas
  regionais, gestores especializados, indicadores comparativos e
  delegação com teto mensal e auditoria.
- **Desafios avançados** (complexidade administrativa, dependência
  tecnológica, desigualdade regional, concentração econômica,
  segurança de infraestrutura, sustentabilidade, integração
  cultural) com indicadores, causas e respostas com trade-offs
  declarados, sem punição desproporcional.
- **Civilizações simuladas rotuladas** evoluem nos mesmos estágios e
  tetos, sem vantagem injusta; no servidor, **projetos conjuntos**
  entre jogadores com escrow/idempotência, prestígio não comprável e
  ranking/estágio só com opt-in (schema v17 aditivo). ~Zero jogadores
  reais, declarado na UI. Offline no teto de 8h, saves preservados.

## 1.15.0-beta — Fase 20, expansão cósmica integrada (14/12/2026)
- **Universo explorável maior**: 8 novas regiões interestelares
  fictícias (corredor comercial, aglomerado Aurora, cinturão da
  Forja, nebulosa Serena, jardim interestelar, vale do Observatório,
  oceano Maré Azul e fronteira do Sinal — sistema desconhecido),
  cada uma com características, oportunidades, limitações
  declaradas, recurso principal e gating por classificação
  tecnológica, ciência, energia e infraestrutura, com tetos rígidos.
- **Expedições avançadas** científica, econômica, diplomática e de
  colonização: equipes agregadas, custos, duração por distância e
  tecnologia, risco abstrato limitado (atraso/custo com teto, nunca
  perda punitiva), conhecimento que libera o sistema da Fase 14 e
  recompensas por tipo.
- **16 descobertas astronômicas** com efeitos reais (receitas,
  descontos, produção, ciência, capacidade, satisfação, prestígio),
  registradas no histórico.
- **Territórios novos** reusando as colônias distantes da Fase 14
  (capacidade populacional, potenciais, logística, manutenção) e
  **rede de transporte interestelar**: hubs logístico/conexão/
  abastecimento/comunicação e rotas comercial/passageiros/recursos/
  abastecimento/comunicação, com distância afetando custo, tempo,
  capacidade e gargalo; passageiros conservam população.
- **Cartografia cósmica**: registrar regiões, marcar rotas, comparar
  regiões e compartilhar mapas com aliados — no servidor com
  privacidade/opt-in (padrão desligado, revogável) e idempotência.
- **Competição regulada** por oportunidades com civilizações
  simuladas rotuladas e jogadores: reivindicação, janela de
  exploração, mediação e administração compartilhada, fatias com
  teto (rival mantém ≥ 25%), escrow com reembolso de 90% — sem
  conflito injusto nem roubo de progresso.
- **Relatório de exploração** completo e integração com economia,
  ciência, energia, logística, população, diplomacia, colônias,
  mercado, conquistas, save e offline no teto de 8h (schema v16
  aditivo). ~Zero jogadores reais, declarado na UI.

## 1.14.0-beta — Fase 19, universo vivo e história dinâmica (14/12/2026)
- **Universo persistente consolidado**: as civilizações simuladas ganham
  8 dimensões (economia, governo, população, ambiente, tecnologia,
  diplomacia, recursos e administração) derivadas dos sistemas das
  Fases 15–18, vitalidade e fases históricas (ascensão, estabilidade,
  declínio, crise e recuperação) com causas identificáveis, evoluindo
  na ausência dentro dos limites offline/infraestrutura.
- **História dinâmica consultável**: fundação, ascensão/declínio,
  revoluções tecnológicas, cultura, crises, descobertas, expansões,
  tratados, megaprojetos e recuperação — linha do tempo com filtros e
  busca, só de eventos reais da simulação, cada um com a causa.
- **Acontecimentos emergentes**: líder comercial, descoberta
  transformando a economia, crise ambiental com migração conservada,
  aliança virando infraestrutura, colônia autônoma, centro científico e
  tecnologia mudando a sociedade — sempre com a causa registrada.
- **Sem destruição permanente**: declínio/crise têm recuperação e
  reconstrução financiável; inteligência estratégica global aponta
  desigualdades, crises, concentração de recursos, disputas e
  oportunidades explicadas.
- **Organizações globais**: assembleia, conselho científico, programa
  ambiental, câmara de comércio e fundo humanitário fictício, com
  programas coletivos (escrow no servidor) e votação anti-manipulação
  (1 voto por membro, peso igual com teto).
- **Centro de informações e personalização**: rankings históricos,
  estatísticas por civilização, comparação entre períodos e séries;
  velocidade, nº de civilizações, dificuldade, eventos, complexidade e
  autonomia da IA configuráveis **só localmente**, sem vantagem
  competitiva no multiplayer (schema v15 aditivo). ~Zero jogadores
  reais, declarado. Auditoria do pacote 15–19 em
  `docs/AUDITORIA-PACOTE-15-19.md`.

## 1.13.0-beta — Fase 18, tecnologias do futuro e transformação das civilizações (14/12/2026)
- **Progressão tecnológica gradual**: 8 ramos de pesquisa (IA, robótica,
  biotecnologia fictícia, computação, energia futura, indústria,
  transporte, urbanismo) × 5 patamares, gated por era e ciência
  existente, com custo/manutenção/pausa sem perda de progresso e 39
  sistemas implantáveis por nível.
- **IA avançada sob seu comando**: assistentes administrativos,
  planejamento urbano, gestão econômica, automação industrial,
  administração de colônias, tendências, previsões e logística —
  recomendações com motivos/custo/risco para aceitar ou dispensar,
  limites/prioridades/domínios do jogador, histórico e desligar
  imediato. Automação sozinha só roda rotinas operacionais
  pré-aprovadas; nunca decide estratégia, gasta gemas ou dinheiro real.
- **Robótica e trabalho**: 8 setores com produtividade/custo/energia e
  deslocamento ligado às profissões da Fase 17; requalificação
  financiável compensa a transição.
- **Biotecnologia fictícia/abstrata**, **computação com custo
  energético**, **energia futura** (fusão/orbital/redes inteligentes)
  integrada à Fase 14 com falta proporcional, **indústria circular**
  com conservação de recursos e **transporte por progressão** até
  corredores interestelares fictícios (com colônias).
- **Cidades transformadas**: visual futurista gradual por era
  (arquitetura, distritos tecnológicos, transporte automatizado) com
  opção clássica; **5 novas eras civilizacionais** com identidade,
  construções, tecnologias, recursos, necessidades, desafios e
  oportunidades próprios, sem apagar as anteriores.
- **Servidor**: civilizações simuladas pesquisam e avançam de era no
  tick; projetos tecnológicos conjuntos com escrow/idempotência,
  prestígio não comprável e ranking opt-in (schema v14 aditivo).
  ~Zero jogadores reais, declarado.

## 1.12.0-beta — Fase 17, sociedade avançada, cultura e desenvolvimento humano (14/12/2026)
- **Sociedade que evolui**: classes com mobilidade social, os 9 grupos
  populacionais, comunidades, educação, saúde, segurança, lazer,
  habitação e qualidade de vida integrados a economia, governo,
  tecnologia, cultura/IDH, ecossistemas e espaço — índices compostos
  com fórmula transparente e causas identificáveis.
- **Cultura e identidade**: língua fictícia, tradições, festivais,
  monumentos, arquitetura, gastronomia representativa, artes, música,
  costumes e patrimônio do jogador e de cada civilização simulada,
  com efeitos reais limitados.
- **Crenças opcionais e respeitosas**: 6 tradições/filosofias fictícias
  diversas; sociedade laica/plural é o padrão; nenhuma é obrigatória
  ou privilegiada e não adotar nenhuma não penaliza (igualdade
  mecânica provada por teste).
- **Educação e saúde**: escolas, universidades, formação técnica,
  pesquisa e intercâmbio afetando produtividade/inovação; prevenção,
  hospitais e saúde pública ligados à poluição, com expectativa de
  vida agregada.
- **Trabalho e automação**: 12 profissões com demanda/salários;
  automação desloca atividades e cria profissões qualificadas;
  requalificação compensa o desemprego tecnológico.
- **Entretenimento e turismo**: museus, cinemas, estádios, parques e
  monumentos; turismo cultural, histórico, natural e espacial com
  rotas, visitantes/receita limitados e festival celebrável.
- **Participação popular**: pesquisas de opinião, demandas
  comunitárias e consultas com consequências administrativas reais e
  explicadas (nunca punição arbitrária).
- **Servidor**: sociedade/cultura das civilizações simuladas no tick
  do mundo vivo; projetos sociais/culturais com escrow/idempotência e
  prestígio; schema v13 aditivo; abas 👥 Sociedade & cultura (Painel
  Global) e 👥 Desenvolvimento (Online); 4 conquistas novas.
  ~Zero jogadores reais, declarado na interface.

## 1.11.0-beta — Fase 16, ecossistemas complexos e biodiversidade (14/12/2026)
- **Ecossistemas regionais dinâmicos**: Vale Central (suas cidades) + uma
  região por civilização simulada, com temperatura, umidade,
  precipitação, água, vegetação, solo, recursos, biodiversidade,
  poluição, emissões e saúde reagindo à atividade humana e ao clima —
  integrados ao ambiente global e à engenharia planetária existentes.
- **Cadeias ecológicas agregadas estáveis**: vegetação, polinizadores,
  herbívoros, predadores, aquáticos e costeiros com equilíbrio
  predador-presa, polinização e regeneração, piso de refúgio e causas
  identificáveis — sem extinção em cascata inevitável nem explosão.
- **Impacto urbano mensurável**: poluição, desmatamento, água, emissões,
  resíduos e ocupação da sua cidade real afetam satisfação, saúde,
  agricultura, turismo e custos de forma proporcional e limitada.
- **Clima gradual**: estações do calendário, anomalia que sobe devagar
  com emissões (e cai com vegetação/renováveis), seca/enchente/calor
  sustentados.
- **Sustentabilidade e proteção**: 8 projetos (reflorestamento,
  reciclagem, energia limpa, espécies, solos, água, agricultura
  sustentável, emissões) com custo/manutenção offline e escrow no
  servidor; parques, reservas, corredores, centros de pesquisa e
  programas limitando a economia local (percentual declarado) e
  gerando turismo/ciência.
- **Planetas fictícios rotulados**: estudo de ambientes desconhecidos;
  vida nativa só onde a simulação justifica (Europa/Auriga) e após
  estudo — nunca presumida; ecossistema introduzido só com colônia e
  habitabilidade reais.
- **Relatório ambiental** com índices, causas e série histórica; nova
  aba **🌿 Ecossistemas** no Painel Global e no Online (servidor
  autoritativo, prestígio ambiental, ranking opt-in, admin auditado);
  4 conquistas novas. ~Zero jogadores reais declarado.

## 1.10.0-beta — Fase 15, civilizações autônomas e IA avançada (14/12/2026)
- As **6 civilizações simuladas** existentes evoluem sozinhas (sem
  duplicar): **bandeira/símbolo gerados por código**, história, cultura,
  governo com **lideranças nomeadas** (7 papéis), população, cidades
  (fundam novas com custo real), territórios, **colônias planetárias**
  com custo de tesouro + recursos, economia, infraestrutura, estoques,
  tecnologias, relações e **objetivos estratégicos adaptáveis** — no
  servidor (mundo vivo) e em espelho offline no cliente.
- **9 personalidades** (comercial, industrial, científica, expansionista,
  diplomática, ambientalista, tecnológica, isolacionista, equilibrada)
  mudando decisões de verdade: investimento, imposto, abertura
  diplomática e resposta a propostas.
- **Economia com limites e sem vantagem injusta**: tesouro, estoques com
  produção/consumo/perda, impostos, dívida com juros e teto, contratos
  de importação e ajuda com **transferência real** (conservação), reserva
  intocável; sem tesouro, nada é fingido.
- **Sociedade autônoma agregada**: migração conservada entre civs,
  emprego/desemprego, educação, saúde, desigualdade, satisfação e
  qualidade de vida; cidades expõem necessidades e reagem a crises.
- **Diplomacia por reputação/interesses/histórico**: alianças, tratados,
  cooperação científica/ambiental, organização internacional, ajuda em
  crise e rompimentos — entre civilizações e com você (propostas com
  motivo explícito da aceite/recusa).
- **Cronologia do universo** só de eventos reais da simulação, com
  filtros; nova aba **🏳️ Civilizações autônomas** no Painel Global
  (detalhe, gráficos, propostas, projeto conjunto) e aba **🏳️
  Civilizações** no Online (servidor autoritativo, escrow dos dois
  lados, prestígio diplomático, ranking opt-in, admin auditado).
- 4 conquistas de diplomacia traduzidas EN/ES; schema v11 aditivo,
  backup incluído; **292/292 testes**; save v3 preservado (campo
  aditivo), offline no teto de 8h.

## 1.9.0-beta — Fase 14, megaconstruções cósmicas e civilização interestelar (14/12/2026)
- Nova aba **🌌 Cósmico** no Painel Global (offline): **mapa cósmico**
  vertical com 5 sistemas fictícios rotulados, rotas, colônias distantes e
  indicadores; subabas de megaprojetos, energia, engenharia planetária,
  interestelar, governança & sociedade e conquistas.
- **Classificação tecnológica** (planetária → escala cósmica) por 9
  capacidades reais com fórmula transparente e tetos por marcos;
  desbloqueia megaconstruções, energia, terraformação e sistemas.
- **9 megaconstruções** em etapas financiadas (materiais + moedas),
  manutenção/energia/funcionários e benefícios reais; painel com
  suspender/retomar/priorizar/cancelar com regra exibida antes.
- **Engenharia planetária gradual** (8 tipos); irreversível só com
  confirmação explícita e sem reversão; reversível com reversão parcial.
- **Energia avançada**: 7 fontes/infraestruturas, produção/consumo/
  armazenamento/perdas; falta = penalidade proporcional, sem colapso.
- **Expansão interestelar limitada**: exploração por distância, até 4
  colônias distantes e 12 rotas; **7 recursos novos** com cadeias de
  conversão e conservação testada.
- **Automação cósmica** com limites do jogador (nunca gemas/estratégia),
  governança (4 modelos, orçamento regional, legislação), sociedade
  interestelar agregada, 9 descobertas práticas, 8 eventos espaçados e
  8 conquistas de legado traduzidas EN/ES.
- **Cooperação cósmica multiplayer** (aba 🌌 no Online): projetos coletivos
  com escrow/idempotência/prestígio por fatia, acordos, organização
  supraplanetária com voto anti-manipulação, ranking opt-in, admin
  auditado; schema v10 aditivo, backup incluído.
- 274/274 testes; simulação de 30 anos em ~200ms; save v3 preservado
  (campo aditivo), offline no teto de 8h.

## 1.8.0-beta — Fase 13, exploração espacial, colônias e civilização interplanetária (14/12/2026)
- Nova aba **🚀 Espaço** no Painel Global (offline): **mapa estelar** vertical
  com 8 destinos (órbita, Lua, Marte, asteroides, Ceres, Europa, Titã e o
  Sistema Auriga tardio), colônias, estações e rotas com gargalo visível.
- **Agência espacial administrável**: orçamento configurável, investimento
  privado com trade-off, prioridades e 6 instalações com níveis
  (pesquisa/lançamento/monitoramento/comunicação/controle/laboratórios),
  funcionários agregados e manutenção real.
- **Missões** por destino (sonda/tripulada/suprimentos/mineração/ciência)
  com custo/duração/requisitos/recompensas e risco só administrativo
  (atraso ou custo extra ≤15% — nunca perda punitiva).
- **Ativos orbitais** (comunicação, meteorológico, científico, navegação,
  observação, estação, plataforma de pesquisa, rede interplanetária) com
  benefícios limitados a economia/ciência/logística/clima e manutenção.
- **Colônias administráveis** (base→posto→vila→cidade extraterrestre):
  população agregada, habitação/energia/água/alimentos/medicina/pesquisa/
  administração, especializações, autonomia, economia própria, sociedade
  (saúde/educação/cultura/qualidade de vida/desigualdade) e escassez como
  crise administrável com migração de retorno — sem morte nem apagamento.
- **Infraestrutura e economia interplanetárias**: rotas com
  distância/tempo/custo/capacidade/gargalo, mineração de reservas finitas
  com processamento, comércio colônias↔Terra e entre colônias integrado ao
  estoque mundial/marketplace, contratos com empresas abstratas, imposto
  espacial, rentabilidade por colônia/rota e gestão delegada com limites.
  Estoques se movem, nunca se duplicam (conservação testada).
- **Árvore tecnológica espacial** (10 tecnologias) no mesmo pool de ciência,
  **governança interplanetária** (centralização×autonomia, regulação de
  mineração, distribuição), **eventos espaciais** contextuais espaçados e
  **9 conquistas espaciais** com prestígio.
- Nova aba **🚀 Coop. espacial** no painel Online (servidor autoritativo):
  projetos científicos conjuntos, estações compartilhadas, colonização
  coletiva e competições científicas com escrow/idempotência e prestígio
  por fatia; acordos de exploração/parceria/comércio/ciência (jogadores e
  civilizações simuladas rotuladas); comércio espacial direto com escrow e
  taxa transparente; ranking de prestígio opt-in. Schema v9 aditivo.
- Gating por era/ciência/investimento (nada espacial avançado no início),
  offline dentro do teto de 8h, migração do legado espacial (etapas/
  megaprojetos/missões clássicas viram conhecimento/ativos).
- 256 testes automatizados (232 + 24 novos). Detalhes em docs/FASE13.md.

## 1.7.0-beta — Fase 12, geopolítica e conflitos abstratos (14/12/2026)
- Nova aba **🧭 Geopolítica** no painel Online: mapa político estilizado
  com 8 territórios estratégicos fictícios, blocos, rotas e percentuais de
  influência; **influência internacional multifatorial** normalizada com
  fórmula transparente e ranking de jogadores só com opt-in.
- **Defesa estratégica e segurança interna como gestão**: investimento
  com retorno decrescente e trade-offs (excesso custa qualidade de vida);
  o preparo da Fase 10 ganha efeito mecânico na proteção.
- **Disputas territoriais** sempre diplomáticas: negociação, mediação,
  arbitragem e administração compartilhada — ninguém perde cidade.
- **Conflitos abstratos** (tensão, embargo, sanção, bloqueio, pressão):
  sobretaxa de exportação limitada, reduzida pela proteção e com **teto
  coordenado de 15%** contra ataque em grupo; mediação/cessação revertem.
- **Pactos** (defesa/comércio/ciência/infraestrutura/ajuda/mediação),
  **assembleia global** com voto anti-manipulação, **crises e ajuda
  internacional** transparente/idempotente, **política externa**
  configurável com cooldown, **corrida tecnológica** com catch-up e
  patentes fictícias, **inteligência estratégica** só com dados
  públicos/agregados e incerteza rotulada, apelações e admin auditado.
- Schema v8 aditivo; 232 testes automatizados (217 + 15 novos).
  Detalhes em docs/FASE12.md.

## 1.6.0-beta — Fase 11, sociedade global entre jogadores (14/12/2026)
- Nova aba **🌐 Sociedade** no painel Online: perfil global personalizável
  com privacidade por campo, reputação baseada em fatos do servidor e
  tutorial multiplayer marcado por ações reais.
- **Organizações internacionais** de 7 tipos (até 5 por jogador) com
  hierarquia, regulamento, canal próprio e **governança coletiva**:
  propostas, votações com quórum/prazo, eleições e aprovação de projetos —
  votação nunca transfere recursos automaticamente.
- **Marketplace internacional** com ordens de compra e venda nas 6
  commodities do mundo vivo, escrow dos dois lados, contraofertas, faixa de
  preço anti-manipulação, avaliações de transação real e disputas com
  resolução da moderação.
- **Contratos** com escrow e entrega em etapas, **investimentos** entre
  impérios com risco explícito e sem garantia, **diplomacia** com tratados
  de efeito real (taxa comercial pela metade, bônus científico) e ranking
  de influência transparente.
- **Projetos internacionais coletivos** com contribuição voluntária e
  reembolso integral se expirar, **competições** em 9 categorias com
  pontuação normalizada por idade/nível, **eventos globais** opcionais
  conectados ao mundo vivo, canais de grupo/organização, mentoria e
  proteção de novos jogadores com limites explicados.
- Antifraude com limites, monitoramento de inflação e sinais para revisão
  humana (sem punição automática); painel admin da sociedade auditado.
  Nada é criado do nada: tudo sai de cidades sincronizadas ou escrows.
- Honestidade: com ~zero jogadores reais, a sociedade começa vazia — nada
  é simulado. 217 testes automatizados (194 + 23 novos).
  Detalhes em docs/FASE11.md.

## 1.5.0-beta — Fase 10, universo persistente e mundo vivo (14/12/2026)
- Novo **universo compartilhado no servidor**: um mundo global persistente
  que avança pelo relógio do servidor (1 dia do mundo = 1 hora real, ano de
  360 dias, estações com efeitos explicados nos mercados), mesmo com você
  fora do jogo e com o servidor dormindo — ao voltar, ele avança em lotes
  limitados e você vê o resumo “o mundo mudou enquanto você estava fora”.
- 6 civilizações **simuladas e rotuladas** vivendo no servidor com 18
  cidades vivas nomeadas, decisões por regras contextuais, relações
  diplomáticas persistentes, acontecimentos globais, ambiente de longo
  prazo e arquivo histórico mundial desde a fundação.
- **Mercado mundial persistente** (alimentos, energia, matérias-primas,
  industriais, tecnológicos, estratégicos) com preços por oferta × demanda,
  histórico e propagação de crises; comprar/vender usa sua cidade
  sincronizada, com validação e idempotência no servidor.
- **Projetos internacionais coletivos** com contribuição validada e
  recompensa única proporcional, e investimento em **preparo para
  catástrofes** (raras e de impacto limitado — nunca apagam progresso).
- Painel Global ganha a aba **🌍 Mundo vivo**; offline, ela mostra o
  espelho local rotulado com a idade e o mundo local das Fases 8–9 continua
  completo nas outras abas. Nenhum jogador altera o estado global direto
  nem destrói progresso de outro.
- 194 testes automatizados (165 + 29 novos). Detalhes em docs/FASE10.md.

## 1.4.0-beta — Fase 9, civilizações, eras históricas e mundo dinâmico (14/12/2026)
- Painel Global 🌍 (HUD, Prefeitura e Relatórios): mapa mundial estilizado
  e 9 abas — resumo, civilizações, eras & ciência, cultura & IDH,
  diplomacia, mercado, ambiente, projetos & espaço e história.
- Sua civilização ganha identidade configurável (nome, valores, política,
  especialização, tradição, arquitetura, idioma, moeda) com efeitos
  pequenos e trade-offs. 6 civilizações NPC **simuladas e rotuladas** (não
  são jogadores reais) com história, valores, tecnologia, geografia e
  relações próprias, evoluindo sob as mesmas regras-base, sem vantagem
  artificial. Guerras só comerciais/abstratas: nenhuma cidade é destruída.
- 9 eras históricas (industrial avançada → futurista avançada) por
  condições combinadas de economia/ciência/sociedade/tecnologia — nunca só
  por tempo — com cerimônia e desbloqueios reais (catálogo futurista por
  era; quem já construiu entra na era correspondente).
- Cultura em 11 áreas com focos escolhíveis, IDH composto de 10
  componentes com políticas sociais, e linha do tempo histórica gerada
  somente de eventos reais do jogo, com filtros.
- Ciência em 10 áreas e 20 projetos desbloqueando construções, políticas,
  megaprojetos e espaço; diplomacia com embaixadas, tratados por regras,
  aliança, Liga das Civilizações, sanções/disputas abstratas e
  intercâmbio cultural.
- Economia mundial: 5 mercados por oferta × demanda, câmbio transparente,
  importação/exportação, blocos econômicos, crises internacionais
  contextuais e investimento estrangeiro — sem travar o jogo solo/offline.
- Meio ambiente global compartilhado, 7 megaprojetos por etapas com
  cooperação diplomática opcional e exploração espacial expandida tardia
  (satélites → colônias → comércio interplanetário).
- Paleta visual gradual por era (tema clássico opcional) e 8 modos de
  simulação com objetivos e legado, sem apagar progresso.
- 165 testes automatizados (144 + 21 novos). Detalhes em docs/FASE9.md.

## 1.3.0-beta — Fase 8, inteligência determinística offline (14/12/2026)
- Assistente do Prefeito (🧠 no HUD/Prefeitura/Relatórios): recomendações
  priorizadas com motivo, consequência, custo e previsões de caixa/energia/
  moradia; aceitar é toque do jogador, dispensar some por 24h. Perfis de
  prioridade (crescimento, qualidade de vida, sustentabilidade, indústria,
  equilíbrio fiscal, inovação, equilíbrio).
- Economia coerente offline: índice de preços oferta×demanda, desemprego→
  consumo→arrecadação, salário real, logística limitando a cadeia, cadeias
  de causa visíveis e dívida municipal limitada (juros claros, teto
  anti-espiral, amortização manual, sem gemas).
- População por grupos (classe×idade) com satisfação/renda próprias e
  migração agregada limitada entre cidades; 8 personagens sociais com
  reações contextuais e histórico.
- Governança inteligente: simulador de políticas antes de aplicar,
  comparação de alternativas, detector de desperdícios, antes/depois.
- Planejamento urbano assistido com nota por terreno e destaque no mapa;
  diagnóstico de gargalos logísticos; 10 eventos contextuais por gatilho
  real com cooldown.
- Automação administrativa configurável (6 regras, reserva, teto diário,
  histórico, desfazer; desligada por padrão; nunca gasta gemas).
- 5 cidades simuladas concorrentes rotuladas (não são jogadores reais) com
  ofertas, acordos e ranking local; mundo dinâmico offline dentro do teto
  de 8h com resumo "enquanto você estava fora".
- Transparência: histórico de recomendações/automação/eventos/políticas e
  permissões explícitas. Save v3 aditivo com migração testada.
- 144 testes automatizados (123 + 21 novos). Detalhes em docs/FASE8.md.

## 1.2.0-beta — Fase 7, expansão comercial e multiplataforma (14/12/2026)
- PWA instalável: manifest + service worker (network-first p/ HTML, API e
  admin nunca cacheados), ícones maskable/apple, botão de instalação.
- Site oficial em /sobre (alias /site) com capturas reais, notícias,
  eventos, rankings públicos, estatísticas agregadas honestas e páginas
  /privacidade, /termos e /suporte.
- Códigos promocionais reais (admin cria/desativa; um resgate por conta,
  validade/limite/idempotência testados, auditado) — schema v5 aditivo.
- Programa de fidelidade saudável: marcos 7/30/90/180/365 dias e
  aniversários, títulos de veterano e cosméticos exclusivos, sem pagamento.
- Cross-platform: mensagem clara de conflito entre aparelhos e gate de
  versão cliente/servidor (sync antigo recebe 426 sem gravar).
- Métricas de negócio no admin a partir de dados reais, com "sem dados
  suficientes" onde não há dado; coleta leve de atividade (1 registro/dia).
- docs/FASE7.md (auditoria, multiplataforma, i18n, marketing/criadores,
  projeções com premissas, PI/INPI, roadmap) e kit em marketing/.
- 123 testes automatizados (109 + 14 novos).

## 1.1.1-beta — DEPLOY (14/12/2026, no ar)
- Publicado em https://city-empire-6o3n.onrender.com (Render free,
  Virgínia) com banco Neon Postgres (aws-us-east-1); código em
  https://github.com/JoaoDaniel-eng/City-empire (público, autorizado).
- Verificado em produção: health, cadastro, sync, eventos, rankings,
  admin e exclusão de conta de teste. 109 testes locais passando.
- ADMIN_PASSWORD presente num boot redefine a senha do admin (mecanismo
  de recuperação do dono da infraestrutura); variável removida após o boot.

## 1.1.1-beta — Fase 6, operação contínua (13/12/2026)
- Monitoramento: /health aprofundado, métricas com p95/erros por rota,
  alertas por limiar configurável com webhook opcional, painel admin de
  operação (ambiente, banco, alertas, backups, telemetria, satisfação,
  experimentos).
- Backup lógico com checksum/contagens, automático agendável com rotação,
  verificação e restauração testada; histórico de revisões do save por
  jogador com restauração pelo suporte; runbook de recuperação.
- Segurança/comunidade: filtro de mensagens, punições proporcionais com
  apelação, triagem de sugestões por categoria, pesquisa de satisfação.
- Experimentos A/B determinísticos e éticos (exemplo: tutorial);
  calendário de conteúdo semeado (semanal/mensal/sazonal/comunidade).
- Documentação: OPERACAO, RECUPERACAO, RELEASES, CALENDARIO-CONTEUDO,
  ROADMAP e MANUAL-ADMIN. Schema do banco v4 (migração aditiva).
- 109 testes automatizados.

## 1.1.0-beta — Fase 5, módulos 5.1 + 5.2 (13/12/2026, não publicada)
- Império local: até 4 cidades com especialização, tema, emblema e terreno
  procedural por semente; tesouro compartilhado; painel do Império;
  comércio interno com rotas, preço dinâmico, logística e taxa.
- Editor de cenários personalizados, dificuldade fácil/normal/difícil com
  crises reduzidas, políticas públicas com aprovação/governança.
- Era futurista (nível 7+): 7 edifícios novos — catálogo vai a 53 — e
  programa espacial com 3 missões temporizadas.
- Personagens (Marta, Rui, Lia, Otto) com decisões e relações persistentes.
- Servidor (local, aguardando deploy): alianças completas com permissões e
  missão coletiva, marketplace atômico com escrow e taxa, mensagens entre
  amigos, ligas por temporada, diplomacia entre alianças e central
  comunitária com sugestões/votações/moderação.
- Save v3 (migração de v1/v2 sem perder a cidade); 99 testes automatizados.

## 1.0.0-rc — Fase 4 (13/12/2026, não publicada)
- Introdução com a assessora Marta e tutorial pulável/persistente.
- Idiomas PT-BR, inglês e espanhol (interface, missões e 46 edifícios).
- Configurações: música/efeitos independentes, vibração, qualidade gráfica
  adaptativa, animações, economia de bateria, escala de interface, alto
  contraste — tudo persistido.
- Balanceamento reajustado por simulação de 14 dias; modo demo restrito a
  desenvolvimento; ícone e material de loja gerados por código.
- Endpoint de verificação de compras preparado (Google não conectado, nada é
  creditado); documentação de monetização, Google Play, privacidade e termos.
- 73 testes automatizados passando.

## 0.3.0-beta — Fase 3 (13/12/2026)
- Backend Node (SQLite local / Postgres via Neon): contas, convidado,
  sincronização em nuvem com conflito/idempotência, eventos do servidor,
  rankings, amigos/visitas/presentes, notícias, suporte, painel admin.
- Deploy preparado (Render + Neon), aguardando repositório no GitHub.

## Fase 2 (13/12/2026)
- 46 edifícios, 4 regiões, economia avançada, cadeia produtiva, população com
  classes e necessidades, gestores, serviços, meio ambiente, crises, missões
  diárias/semanais, conquistas, evento local e relatórios.

## Fase 1 (13/12/2026)
- Mapa isométrico, construção/produção/coleta/melhorias, população, expansão
  de território, missões iniciais, tutorial, save local e progresso offline.
