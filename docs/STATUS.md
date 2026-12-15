# City Empire — Status honesto por fase

Última atualização: 2026-12-15 — **Gráficos novos (1.26.0-beta, aprovados visualmente pelo Joao em 15/12/2026)**: só camada visual, nenhuma regra de economia muda — fachadas/janelas/telhados detalhados, sombras suaves, terreno/céu mais vivos, animações leves com detalhe por zoom/qualidade e LOD; schema v25 sem mudança; 581 testes (4 novos de gráficos). Detalhes em `docs/GRAFICOS.md`. Fase 30 não iniciada. Anterior — **Pontos fracos adiados (1.25.0-beta, PUBLICADA e verificada em produção em 15/12/2026)**: entrada do jogador novo com revelação progressiva de painéis por marcos reais (veterano mantém tudo, “mostrar tudo” nas configurações), tutorial construir→produzir→coletar→melhorar, servidor dormindo mitigado sem gastar (listen-first, “acordando o servidor”, retry com backoff, PWA pelo cache), métricas locais de sessão inicial e EN/ES da entrada; schema v25 sem mudança; 577 testes (572/577 na suíte completa sob contenção + 5 aprovados isolados: ECONNRESET transitório da Fase 10, limiares de desempenho pré-existentes das Fases 16/17 e fallback offline corrigido; 12 novos). Detalhes em `docs/PONTOS-FRACOS-1.25.md`. **Frente B (pacotes/documentação, mesma 1.25.0-beta, publicada junto)**: playtest de 15 min (`docs/PLAYTEST.md`), pacote de lançamento com textos honestos e código de boas-vindas só via instrução no admin — nada enviado, nenhum código criado em produção (`docs/LANCAMENTO.md`), PWA verificada arquivo a arquivo e caminho Capacitor→AAB sem APK/AAB fingido (`docs/ANDROID.md`), retenção verificada no código — inbox/preferências/recovery/fidelidade reais; SMTP/OAuth/FCM não configurados, com passo a passo do Joao (`docs/RETENCAO.md`) — e documento final antes/depois 0–7 com a decisão do servidor dormindo com números (`docs/PONTOS-FRACOS.md`); plano pago não contratado, custo R$ 0. Sono do servidor gratuito aceito pelo Joao por enquanto ("é normal", 15/12/2026; mitigação simples mantida, sem urgência de plano pago). Produção em 1.25.0-beta/schema v25 verificada (/health, /api/version, jogo e /sobre, fluxo descartável guest→sync→excluir). Fase 30 não iniciada. Anterior — **Fase 29 (1.24.0-beta)**: consolidação, integração e otimização de todos os sistemas, sem conteúdo novo de jogo e sem iniciar a Fase 30 (auditoria de 26 sistemas com classificação honesta e evidências; reparo não-destrutivo; compactação resumida de históricos duplicados — save maduro 515.374→483.848 bytes; simulação adaptativa por dispositivo/jogador sem mudar economia; backup rotativo do save local contra corrupção; saneamento anti-infinito na migração; lazy init de painéis; gzip/ETag/304 no servidor; minificação leve do build — arquivo único 2.305.418→2.236.892 bytes, gzip 581.143→552.064; diagnóstico interno restrito ao admin; docs consolidadas em `docs/ARQUITETURA.md` e auditoria do Pacote 3 em `docs/AUDITORIA-PACOTE-25-29.md`), schema v25 aditivo; 565 testes (564 na suíte arquivo a arquivo + ECONNRESET transitório pré-existente da Fase 10 aprovado isolado 1/1; 16 novos da Fase 29). Detalhes em `docs/FASE29.md`. Fase 30 não iniciada sem autorização. Fase anterior — **Fase 28 (1.23.0-beta)**: economia, sociedade e governança em escala universal como camada sobre mercados F10/F11, comércio regional F25, organizações/legislação F24, governos regionais F21, sociedade F17, economia/dívida F8 e civilizações F15/F27, sem segundo jogo (mercados inter-regionais 9×6 com oferta/demanda/preços/logística/taxas/restrições/dependência/concorrência e comércio com conservação; integração econômica entre civilizações com 7 tipos de acordo, crédito por risco, tarifas limitadas e sanções abstratas com teto de 15%; governança federada em 7 níveis com orçamento do jogador; 11 políticas públicas com efeitos mensuráveis e trade-offs, sem privilégio de crença; desenvolvimento humano com fórmula transparente que não segue automaticamente a economia; cultura/intercâmbio; crises de governança com causa e recuperação sem destruição; painel de administração universal com filtros; servidor autoritativo com camada universal no mundo vivo e 4 projetos cooperativos universais em escrow/idempotência), schema v24 aditivo; 549 testes (548 na suíte completa arquivo a arquivo + ECONNRESET transitório pré-existente da Fase 10 aprovado isolado; 20 novos da Fase 28). Detalhes em `docs/FASE28.md`. Fase 29 não iniciada sem autorização. Fase anterior — **Fase 27 (1.22.0-beta)**: inteligência artificial e autonomia total do universo como camada de autonomia sobre civilizações/ecossistemas/assistente/IA civilizacional/emergentes/diplomacia/tempo existentes, sem segundo jogo (agentes por civilização simulada rotulada com objetivos/prioridades/política/expansão/diplomacia/tecnologia/recursos/adaptação/confiança/memória e comportamentos diferentes; 9 personalidades configuráveis que mudam com causa registrada; economia autônoma nas regras reais com conservação e diplomacia autônoma por confiança/interesse/risco com conflitos abstratos; ambiente reagindo à atividade; emergentes com causa/consequência; assistente estratégico que explica/compara sem decidir pelo jogador nem gastar gemas; IA por regras internas sem API externa/paga; controles de autonomia por domínio e transparência de decisões; servidor autoritativo com agentes no mundo vivo e 4 projetos cooperativos de autonomia em escrow/idempotência), schema v23 aditivo; 529 testes (528 na suíte completa arquivo a arquivo + ECONNRESET transitório pré-existente da Fase 10 aprovado isolado; 19 novos da Fase 27). Detalhes em `docs/FASE27.md`. Fase anterior — **Fase 26 (1.21.0-beta)**: evolução universal e tempo de longuíssimo prazo como camada temporal sobre eras/mundo vivo/história/regiões/recursos/civilizações existentes, sem segundo jogo (7 eras universais pelo estado do universo, nunca só por tempo, com efeitos declarados; estrelas por região com habitabilidade com piso 35 e adaptação administrável; 3 grupos galácticos com traços evolutivos; reservas de recursos finitas com conservação, regeneração, descobertas com teto, substituição tecnológica, valor/dependência; civilizações que surgem/declinam/se transformam/se recuperam com decisões determinísticas, sem apagar progresso; linha do tempo universal com eventos reais + histórico existente, filtros e comparação; velocidade temporal local sem vantagem multiplayer e sem furar o teto offline de 8h; servidor autoritativo com tempo universal no mundo vivo e 4 projetos cooperativos temporais em escrow/idempotência), schema v22 aditivo; 510 testes (506 na suíte completa sob contenção + 4 conhecidos aprovados isolados: ECONNRESET transitório da Fase 10 e limiares de desempenho pré-existentes das Fases 16/17; 17 novos da Fase 26). Detalhes em `docs/FASE26.md`. Fase 27 não iniciada sem autorização. Fase anterior — **Fase 25 (1.20.0-beta)**: escala cósmica como camada regional/de rede sobre F14/F22, sem terceiro catálogo de estruturas gigantes (9 regiões cósmicas administráveis só com presença real e gating pós-planetário, foco com trade-offs; energia regional com produção/consumo/perdas, reservas estratégicas configuráveis, gargalo nomeado e crise limitada fator ≥0,4; upgrades por estrutura existente +12%/+8%/−10% impacto, impacto ambiental regional, redes de habitats interligados; 6 projetos de rede em etapas com escrow/cancelamento com regra; comércio entre regiões com conservação e taxa declarada, risco financeiro com confirmação explícita; painel consolidado F14+F22+rede; servidor autoritativo com projetos cooperativos e comércio inter-regional entre jogadores em escrow/idempotência, civilizações simuladas nos mesmos tetos), schema v21 aditivo; 493 testes (491 na suíte completa sob contenção + 2 conhecidos aprovados isolados: ECONNRESET transitório da Fase 10 e limiar de desempenho pré-existente da Fase 17; 21 novos da Fase 25). Detalhes em `docs/FASE25.md`; diagnóstico em `docs/DIAGNOSTICO-PACOTE3.md`. Fase anterior — **Fase 24 (1.19.0-beta)**: governança cósmica e ordem universal (6 tipos de organizações interestelares — federação, comunidade econômica, organização científica, aliança comercial, instituição ambiental, administrativa — com objetivos/regras próprios, membros/representantes, identidade e histórico; assembleias com quórum/maioria qualificada/prazo e peso de voto anti-manipulação por tempo de adesão/idade da conta/contribuição com teto de 1,75 e concentração ≤25% (4+ membros), votação que nunca transfere recursos automaticamente — orçamento aprovado apenas autoriza; 8 leis interestelares com consequências reais/limitadas explicadas antes/depois, vigência, expiração e revogação; diplomacia com tratados/contraproposta, sanções abstratas com teto coordenado de 15% e reversão, disputas sempre diplomáticas — negociação/mediação/arbitragem/compartilhada; fundos coletivos com ledger auditável, cotas só com consentimento, investimentos autorizados; 6 projetos de interesse coletivo em escrow com benefícios proporcionais e teto de 125%; heurísticas de segurança sinalizando revisão humana sem punição automática, com apelação; histórico diplomático completo; civilizações simuladas rotuladas sob as mesmas regras/tetos sem vantagem; servidor autoritativo com escrow/idempotência/mutex e cleanup devolvendo escrow/fundo), schema v20 aditivo; 472 testes (468 na suíte completa sob contenção + 4 aprovados isolados: limiares de desempenho pré-existentes das Fases 16/17 e ECONNRESET transitório da Fase 10; 18 novos da Fase 24). Detalhes em `docs/FASE24.md`; auditoria do pacote 20–24 em `docs/AUDITORIA-PACOTE-20-24.md`. Fase anterior — **Fase 23 (1.18.0-beta)**: fenômenos cósmicos e ciência avançada (10 fenômenos fictícios/inspirados exploráveis — nebulosa, binário, pulsar, supernova, estrela de nêutrons, ondas gravitacionais, alta energia, buraco negro, magnetar, quasar — com gating por estágio/classificação/ciência/energia/equipamento, missões observação/análise/coleta, risco abstrato limitado, reserva finita; 6 centros científicos especializados com capacidade/equipes/manutenção/energia; pesquisa longa em 8 áreas/16 projetos em etapas no pool de ciência existente com benefícios concretos; 8 descobertas raras não repetitivas com condições reais; 5 materiais fictícios de alta tecnologia com conservação, venda com teto e processamento para recursos cósmicos; ciência colaborativa offline e no servidor com escrow/idempotência/mutex, divisão de custos/resultados/propriedade intelectual fictícia proporcional, prestígio não comprável, reembolso de 90% e cleanup devolvendo escrow; eventos científicos contextuais; centro de conhecimento com busca/filtros; civilizações simuladas rotuladas nos mesmos tetos sem vantagem), schema v19 aditivo; 454 testes (450 na suíte completa sob contenção + 4 aprovados isolados: limiares de desempenho pré-existentes das Fases 16/17 e ECONNRESET transitório da Fase 10; 19 novos da Fase 23). Detalhes em `docs/FASE23.md`. Fase anterior — **Fase 22 (1.17.0-beta)**: megaconstruções cósmicas e escala astronômica (8 estruturas fictícias — enxame de coletores, rede de estações, plataforma de pesquisa, complexo industrial orbital, habitat gigantesco, anel habitacional, centro energético estelar, esfera de coleta — como projetos em etapas com gating por estágio/classificação/ciência/energia, tetos rígidos, orçamento/materiais/mão de obra agregada/automação, suspender/retomar/cancelar com regra exibida; construção colaborativa cidades/colônias/simuladas offline e jogadores no servidor com escrow/idempotência/mutex, benefícios proporcionais, prestígio não comprável e reembolso de 90%; engenharia estelar integrada à rede da Fase 14 com eficiência/perdas/venda com teto, habitats gigantescos com população própria sem duplicar, redes cósmicas com gargalo, economia/rentabilidade por estrutura com conservação, legado/monumentos; civilizações simuladas rotuladas no mesmo catálogo/tetos sem vantagem), schema v18 aditivo; 435 testes (430 na suíte completa sob contenção + 5 aprovados isolados: limiares de desempenho pré-existentes das Fases 10/16/17 e ECONNRESET transitório; 18 novos da Fase 22). Detalhes em `docs/FASE22.md`. Fase anterior — **Fase 21 (1.16.0-beta)**: civilizações ultraavançadas e pós-planetárias (6 novos estágios por capacidades reais com fórmula ponderada/tetos por marcos e desbloqueios reais sobre a classificação da Fase 14; sociedade distribuída por nós — origem, colônias, habitats/cidades orbitais, colônias autônomas/territórios — com autossuficiência e dependência da origem caindo por capacidades reais e distância/comunicação afetando latência/administração/cultura; economia avançada com indústria automatizada, produção em habitats, recursos raros, serviços científicos, energia, comércio de alta tecnologia, investimentos interestelares com teto e conservação; IA civilizacional determinística assistiva/administrativa/autônoma limitada em 8 domínios com recomendações explicadas, teto/reserva/histórico/desligar, nunca estratégia sozinha nem gemas; 6 instituições interestelares, cultura/identidade divergente por nó com integração/tensão administrável, governos regionais com orçamentos/políticas/gestores/delegação auditada, 7 desafios com causas e respostas com trade-offs; civilizações simuladas rotuladas nos mesmos estágios/tetos sem vantagem; projetos conjuntos no servidor com escrow/idempotência e ranking opt-in), schema v17 aditivo; 417 testes (412 na suíte completa sob contenção + 5 aprovados isolados: limiares de desempenho pré-existentes das Fases 10/16/17 e ECONNRESET transitório; 18 novos da Fase 21). Detalhes em `docs/FASE21.md`. Fase anterior — **Fase 20 (1.15.0-beta)**: expansão cósmica integrada (8 novas regiões interestelares fictícias sobre os sistemas das Fases 13/14 sem duplicar: gating por classificação/ciência/energia/infraestrutura, expedições científica/econômica/diplomática/colonização com risco abstrato limitado, 16 descobertas com efeitos reais, territórios reusando a colônia distante da Fase 14, hubs e 5 tipos de rota com distância afetando custo/tempo/capacidade/gargalo, cartografia com privacidade/opt-in, competição por oportunidades regulada — reivindicação/janela/mediação/administração compartilhada, rival simulada rotulada mantendo ≥25%, escrow com reembolso de 90% no servidor — e relatório de exploração; mapa SVG vertical offline e aba online), schema v16 aditivo; 399 testes (394 na suíte completa sob contenção + 5 aprovados isolados: limiares de desempenho pré-existentes das Fases 8/16/17 e ECONNRESET transitório da Fase 10). Detalhes em `docs/FASE20.md`. Fase anterior — **Fase 19 (1.14.0-beta)**: universo vivo, história dinâmica e simulação civilizacional avançada (consolidação das Fases 8–18 sem duplicar: 8 dimensões civilizacionais derivadas das fontes reais, vitalidade e fases históricas com causas, história completa consultável com filtros/busca, acontecimentos emergentes da interação entre sistemas com causa numérica, declínio com recuperação/reconstrução sem destruição permanente, inteligência estratégica global com oportunidades explicadas, 5 organizações globais com programas e votação anti-manipulação, multiplayer com escrow/idempotência, centro de informações com rankings históricos e comparação de períodos, personalização local sem vantagem competitiva e auditoria de integração de 16 sistemas), schema v15 aditivo; 377 testes (375 na suíte completa sob contenção + 2 aprovados isolados: limiar de desempenho pré-existente da Fase 16 15.010ms→6.059ms isolado e ECONNRESET transitório). Detalhes em `docs/FASE19.md`; auditoria integrada do pacote 15–19 em `docs/AUDITORIA-PACOTE-15-19.md`. Fase anterior — **Fase 18 (1.13.0-beta)**: tecnologias do futuro e transformação das civilizações (8 ramos de pesquisa × 5 patamares gated por era/ciência existente, 39 sistemas implantáveis, IA avançada determinística em 8 domínios com recomendações explicadas/limites do jogador/histórico/desligar e automação só operacional — nunca estratégia sozinha nem gemas, robótica nos 8 setores com deslocamento/requalificação ligados à Fase 17, biotecnologia fictícia/abstrata, computação com custo energético, energia futura integrada à Fase 14 com falta proporcional, indústria circular com conservação, transporte por progressão com colônias, transformação visual gradual com opção clássica e 5 novas eras civilizacionais além da Futurista Avançada; projetos tecnológicos conjuntos autoritativos com escrow/idempotência), schema v14 aditivo; 355 testes (353 na suíte completa sob contenção + 2 aprovados isolados: limiar de desempenho pré-existente da Fase 16 17,1s→6,25s isolado e ECONNRESET transitório). Detalhes em `docs/FASE18.md`. Fase anterior — **Fase 17 (1.12.0-beta)**: sociedade avançada, cultura e desenvolvimento humano (classes/mobilidade, 9 grupos existentes, comunidades, 12 profissões com automação/desemprego tecnológico/requalificação, educação→produtividade/inovação, saúde×ambiente e expectativa de vida, cultura/identidade do jogador e das 6 civilizações simuladas, crenças/filosofias fictícias opcionais sem privilégio com sociedade laica/plural padrão, entretenimento e turismo cultural/histórico/natural/espacial com rotas/festival, participação popular com pesquisas/demandas/consultas e consequências explicadas, 6 investimentos por área e 12 programas; projetos sociais/culturais autoritativos com escrow/idempotência), schema v13 aditivo; 333 testes (331 na suíte completa sob contenção + 2 aprovados isolados: limiar de desempenho pré-existente da Fase 16 e ECONNRESET transitório). Detalhes em `docs/FASE17.md`. Fase anterior — **Fase 16 (1.11.0-beta)**: ecossistemas complexos, biodiversidade e equilíbrio ambiental (7 regiões terrestres offline — Vale Central do jogador + 1 por civilização simulada — e região por civilização no servidor; cadeias ecológicas agregadas estáveis com causas identificáveis; impacto urbano mensurável com consequências limitadas; clima gradual por estações do calendário + anomalia por emissões e extremos sustentados; 8 projetos de sustentabilidade com custo/manutenção offline e escrow no servidor; 6 tipos de área protegida limitando a economia local com percentual declarado e gerando turismo/ciência; ecossistemas extraterrestres fictícios rotulados, vida nunca presumida; eventos de condições reais espaçados; relatório ambiental com série histórica), schema v12 aditivo; 313/313 testes. Detalhes em `docs/FASE16.md`. Fase anterior — **Fase 15 (1.10.0-beta)**: civilizações autônomas e IA avançada por regras (6 civs simuladas existentes evoluídas sem duplicar: bandeira por código, 9 personalidades afetando decisões, economia com tesouro/estoques/impostos/dívida/contratos sem vantagem injusta, sociedade agregada com migração conservada, diplomacia por reputação/interesses entre civs e com o jogador, lideranças nomeadas/reformas, objetivos adaptáveis, cronologia só de eventos reais com filtros, colônias planetárias com custo real, propostas e projetos conjuntos com escrow dos dois lados offline e no servidor), schema v11 aditivo; 292/292 testes. Detalhes em `docs/FASE15.md`. Fase anterior — **Fase 14 (1.9.0-beta)**: megaconstruções cósmicas, engenharia planetária e civilização interestelar (classificação por 9 capacidades reais com tetos por marcos, 9 megaconstruções em etapas com painel/cancelamento com regra, terraformação gradual com confirmação p/ irreversível, energia avançada produção/perdas/falta proporcional, 5 sistemas fictícios com tetos rígidos, 7 recursos com cadeias/conservação, automação cósmica com limites, diplomacia/sociedade/governança interestelares, descobertas, eventos, mapa cósmico, conquistas; cooperação multiplayer autoritativa com escrow/idempotência/organização supraplanetária), schema v10 aditivo; 274/274 testes. Detalhes em `docs/FASE14.md`. Fase anterior — **Fase 13 (1.8.0-beta)**: exploração espacial, colônias e civilização interplanetária (agência administrável com orçamento/instalações, 8 destinos gated, missões com risco só administrativo, ativos orbitais com benefícios limitados, colônias agregadas base→cidade extraterrestre, rotas/mineração de reservas finitas/economia interplanetária com conservação, árvore tecnológica espacial, governança/sociedade extraterrestre, eventos espaçados, conquistas espaciais, mapa estelar offline; cooperação multiplayer autoritativa no servidor com escrow/idempotência e prestígio), schema v9 aditivo; 256/256 testes. Detalhes em `docs/FASE13.md`. Fase anterior — **Fase 12 (1.7.0-beta)**: geopolítica autoritativa no servidor (mapa político com 8 territórios fictícios, influência multifatorial opt-in, defesa/segurança como gestão com preparo mecânico, disputas diplomáticas, conflitos abstratos com teto coordenado de 15% e sanção na taxa de exportação, pactos, assembleia global anti-manipulação, crises/ajuda, política externa, corrida tecnológica com catch-up, inteligência só com dados públicos), schema v8 aditivo; 232/232 testes. Detalhes em `docs/FASE12.md`. Fase anterior — **Fase 11 (1.6.0-beta)**: sociedade global entre jogadores autoritativa no servidor (perfil com privacidade, organizações/governança, marketplace internacional com escrow, contratos/investimentos, diplomacia, projetos coletivos, competições normalizadas, reputação, canais, eventos globais, antifraude e mentoria), schema v7 aditivo; 217/217 testes. Detalhes em `docs/FASE11.md`. Fase anterior — **Fase 10 (1.5.0-beta)**: universo persistente autoritativo no servidor (relógio global pelo tempo do servidor, 6 civilizações simuladas, 18 cidades vivas, mercado mundial, eventos/histórico, projetos coletivos) com espelho local offline; 194/194 testes. Detalhes em `docs/FASE10.md`. Fase anterior — **Fase 9 (1.4.0-beta)**: civilizações/eras/mundo dinâmico offline. Antes — **Fase 8 (1.3.0-beta)**: assistente do prefeito e inteligência determinística 100% offline (economia com preços/consumo/dívida, população por grupos, 8 personagens, governança, planejamento, logística, eventos contextuais, automação configurável, cidades simuladas e mundo offline); 144/144 testes. Detalhes em `docs/FASE8.md`. Fase anterior — **Fase 7 (1.2.0-beta)**: PWA instalável, landing oficial em /sobre, códigos promocionais, fidelidade, métricas de negócio e kit de marketing; 123/123 testes. Deploy anterior (1.1.1-beta) verificado: jogo no ar em https://city-empire-6o3n.onrender.com (Render free, Virgínia, serviço `srv-dcfsh8mq1p3s73ah98gg`), banco Neon `city-empire` (`dry-tree-38726139`, aws-us-east-1), código em https://github.com/JoaoDaniel-eng/City-empire (público, autorizado pelo Joao). Verificado em produção em 14/12/2026: /health ok com Postgres, cadastro, sync, eventos, rankings, login admin e exclusão da conta de teste. · Regra: nada é "concluído" sem teste (GDD §18.5).

## Fase 0 — Viabilidade técnica ✅

- [x] Ferramentas do ambiente verificadas de verdade (Node 24 ✅, Chromium ✅;
      Unity/Godot/Flutter/Java/Android SDK ❌)
- [x] Engine/stack escolhida e justificada → `docs/FASE0-VIABILIDADE.md`
- [x] Arquitetura modular orientada a dados definida e aplicada
- [x] Estrutura de dados e estratégia de salvamento definidas
- [x] Limitações, riscos e cronograma documentados

## Fase 1 — Protótipo funcional ✅ (jogável)

Implementado **e** testado (27/27 testes `node:test` + verificação visual
headless 390×844, sem erros de console — ver `screenshots/`):

- [x] Tela inicial com logotipo City Empire, Continuar (com nome/saldo da
      cidade salva), Nova cidade com confirmação, Configurações (som) e
      transição suave para o jogo
- [x] Mapa isométrico diagonal, arrastar, zoom por pinça/botões/roda,
      centralizar e **limites de câmera** (mapa não sai da tela)
- [x] Grade com alinhamento, pré-visualização (fantasma verde/vermelho),
      sem sobreposição, prefeitura 2×2 única
- [x] Prefeitura e primeira residência gratuitas; primeiro comércio com moedas
- [x] 8 edifícios: Prefeitura, Residência, Mercado, Oficina/Indústria, Parque,
      Escola, Posto de Saúde, Usina — custo, tempo, rendimento/capacidade,
      empregos, energia, satisfação e visual próprio em Canvas (sem assets)
- [x] Início com 5.000 moedas e 100 gemas (configurável em `src/data/`)
- [x] Temporizador de construção visível; acelerar com gemas (1 gema = 30s)
- [x] Produção automática acumulando com teto; coleta por toque no balão `$`
- [x] Melhoria até nível 5 (custo crescente, mais rendimento/capacidade,
      prédio mais alto + estrelas, faixa decorativa no nível 3+, faixa
      dourada/plinto no 4+, antena piscante no 5) e botão **⬆️ Melhorar**
      com lista funcional de edifícios melhoráveis
- [x] Demolição com reembolso de 50%; mover edifício; prefeitura protegida
- [x] **Rotação em 4 direções** (botão Girar ao posicionar/mover e no painel;
      porta, toldo, bandeira e parque mudam de face; persistida no save)
- [x] **Histórico econômico** (últimas 50 movimentações: construir, coletar,
      melhorar, demolir, expandir, acelerar, missão, offline) com painel 🧾
- [x] **Nome da cidade** editável na Prefeitura, exibido na HUD e na tela
      inicial, persistido (padrão: Nova Aurora)
- [x] População **gradual** (moradores chegam aos poucos rumo ao alvo de
      moradia+empregos, também offline, sem duplicar) e satisfação simples
      (lazer/serviços/emprego/energia) afetando a produtividade
- [x] Energia: usina gera, edifícios consomem, déficit derruba produção
- [x] Expansão territorial limitada: 8×8 → 12×12 (🪙800) → 16×16 (🪙2.500)
- [x] Salvamento persistente em `localStorage` com versão de save,
      recuperação de save corrompido (com aviso) e **migração de saves
      antigos** sem rotação/ledger/nome/população (sem perder progresso)
- [x] Progresso offline ao reabrir, teto de 8h, modal com o ganho
- [x] HUD: nome da cidade + nível (toque abre a Prefeitura com população/
      capacidade/alvo, satisfação, empregos, produção, energia, território),
      moedas, gemas, população atual/capacidade, satisfação, produção/min
- [x] Efeito de construção com andaime, poeira animada e barra de progresso;
      sombras sob edifícios; balão de coleta animado
- [x] 8 missões iniciais com progresso e recompensa resgatável
- [x] Relatório da cidade (⚙️), sons WebAudio com liga/desliga
- [x] Tutorial guiado nos primeiros passos
- [x] Moradores animados simplificados, nuvens, fumaça da indústria
- [x] Arquivo único `city-empire.html` idêntico ao jogo testado (build a
      partir dos mesmos módulos)

### Não incluído na Fase 1 (de propósito, conforme GDD §17–18)

- Armazenamento temporário de construções e desfazer (Fase 2)
- Limite de construtores simultâneos (Fase 2)
- Ruas/transporte/veículos, regiões nomeadas (Fase 2)
- Gestores, eventos, especializações, raridades (Fase 2)
- Contas, nuvem, multiplayer, compras, anúncios (Fases 3–4, sem simulação)

## Fase 2 — Primeira versão completa ✅ (jogável, aguardando playtest)

Implementado **e** testado (48/48 testes `node:test`, sendo 27 da Fase 1
preservados + 21 novos; verificação visual headless 390×844, 16 capturas em
`screenshots/`, sem erros de console):

### Concluídas
- [x] **46 edifícios** construíveis nas 7 categorias (Residencial 6, Comercial 7,
      Industrial 8, Serviços 8, Lazer 6, Infraestrutura 7, Monumentos 4),
      orientados a dados: custo, tempo, tamanho (1×1 e 2×2), função distinta,
      manutenção, empregos, energia/água, poluição/verde, desbloqueio por nível
      da cidade (1–6, menu mostra 🔒 com requisito), visual próprio
      (cor/telhado/forma/detalhe/ícone) + evolução por nível
- [x] Menu de construção por **categorias (abas) + busca**
- [x] **Especialização** no nível 3 (escolha entre 2 bônus por categoria,
      persistida, efeito mensurável)
- [x] **4 regiões** reais (quadrantes do mapa 16×16, tingidas e nomeadas):
      Centro, Residencial, Comercial, Industrial; desbloqueio progressivo
      (expansão + nível + moedas), trava de construção em região fechada,
      **afinidade +25%** na região certa sem punição fora dela, painel de
      regiões; dados preparados p/ costeira/montanhosa/turística futuras
- [x] **Economia avançada**: impostos (população + comércio), salários,
      manutenção por edifício, orçamento municipal liquidado no tick e no
      offline sem duplicar, piso de tesouro em 0 (sem espiral de falência,
      déficit registrado), ledger agregado a cada 5 min simulados, painel
      financeiro com receita/despesa/impostos/salários/manutenção/líquido e
      edifícios mais/menos lucrativos
- [x] **Cadeia produtiva e logística** (híbrida): fazenda/mineradora →
      matéria-prima → fábricas/oficina → produtos → comércio consome e vende
      85% sem estoque até 115% com estoque; depósitos/centro de distribuição
      dão capacidade de estoque; caminhões como capacidade logística
      (unid./min, melhorável com garagem/centro) limitando processamento e
      entregas; estoques persistem, respeitam teto, nunca negativos, offline ok
- [x] **População**: classes baixa/média/alta por tipo de moradia, migração
      gradual, capacidade, empregos/vagas/desemprego, salário médio de
      referência, 10 necessidades com indicador e fonte real (moradia,
      alimentação, saúde, educação, segurança, lazer, transporte, emprego,
      comércio, meio ambiente), satisfação influenciando migração/produtividade,
      distribuição por região, painel apontando os maiores problemas
- [x] **Gestores**: recrutamento por moedas com sorteio de raridade
      (comum 55% → lendária 2%, probabilidades nos dados e na UI),
      contratar/demitir, nível/XP com o tempo, estrelas, fragmentos,
      duplicata vira fragmentos, habilidades com bônus mensurável
      (produção/manutenção/logística/satisfação/serviços/impostos),
      atribuição a categoria/região/função, interface completa, RNG injetável
- [x] **Serviços públicos**: saúde, educação, segurança, bombeiros, energia,
      água, saneamento, transporte, limpeza (+lazer) com capacidade,
      cobertura % vs população, influência regional (afinidade + cobertura por
      região calculada), empregos, manutenção, qualidade por nível e efeito
      nas necessidades; painel de serviços com gargalos
- [x] **Meio ambiente e crises**: poluição (indústria) × verde/reciclagem →
      qualidade ambiental afetando satisfação; 4 crises ocasionais raras
      (cooldown 2h, população mínima 30) com decisão de 2 opções e
      consequências reais proporcionais, testáveis com RNG semeado
- [x] **Missões/progressão**: 13 permanentes, diárias e semanais geradas pela
      data com reset por período, 8 conquistas, objetivos de expansão/economia/
      população/desenvolvimento, desbloqueios por nível da cidade (1–10)
- [x] **Evento local sazonal** (sem servidor): 4 eventos por estação do ano,
      3 etapas, fichas de evento como moeda própria persistida e trocável,
      colecionável ao completar; UI/docs deixam claro que evento online é Fase 3
- [x] **Central de relatórios**: financeiro, população, produção/estoques,
      serviços, gestores, regiões, desenvolvimento e histórico, sem
      sobrecarregar a HUD vertical
- [x] **Compatibilidade**: save da Fase 1 (v1) migra p/ v2 sem perder a cidade
      (regiões com edifícios já vêm abertas); round-trip de todos os sistemas
      novos testado

### Parcialmente implementadas (honesto)
- [~] Ruas/tráfego/transporte público visual: transporte existe como serviço
      (terminal, cobertura, necessidade) e logística abstrata, mas **sem ruas
      desenhadas nem veículos animados** no mapa
- [~] Cobertura de serviço por região é calculada e a afinidade regional
      afeta a capacidade, mas o painel mostra a cobertura **da cidade** (a
      quebra por região aparece na população, não serviço a serviço)
- [~] Atribuição de gestor pela UI cicla opções úteis (categoria da
      habilidade → centro → industrial → função → nenhuma); a simulação aceita
      qualquer categoria/região/função, mas não há seletor completo na tela
- [~] Balanceamento é de partida, validado por simulação automatizada de
      sanidade (abaixo) — **não** é valor definitivo sem playtest real

### Pendentes
- [ ] Playtest real do Joao (ritmo de moedas, tempos, toque) e ajuste fino
- [ ] Teste em aparelho Android real (impossível neste ambiente)
- [ ] Exportar/importar save (backup manual)
- [ ] Armazenar construção temporariamente e desfazer; limite de construtores
- [ ] Ruas editáveis + tráfego visual; políticas municipais (alíquotas etc.)
- [ ] Mais edifícios até 60 e regiões costeira/montanhosa/turística

### Modificadas em relação ao plano
- Regiões são quadrantes fixos do mapa final 16×16 (a cidade nasce no Centro
  8×8 e as expansões revelam as outras), em vez de mapas separados — mantém
  uma cidade só, contínua e compatível com saves da Fase 1
- Caminhões/rotas são capacidade logística abstrata (unid./min), conforme a
  simulação híbrida do GDD, sem veículo individual simulado

### Bloqueadas por limitação técnica
- APK/AAB: ambiente sem Java/Android SDK (Fase 4 via Capacitor)
- Contas, nuvem, compras, anúncios, multiplayer, evento online: Fase 3+
  por decisão do GDD — nada simulado/fingido

### Números medidos (reais, 2026-12-13)
- Testes: **48/48 passaram** (`npm test`), cobrindo os 20 cenários
  obrigatórios da Fase 2 (desbloqueio, regiões, evolução, produção/consumo,
  receitas/despesas, impostos/salários, cadeia, armazenamento, logística,
  população, satisfação, emprego/desemprego, contratar gestor, bônus de
  gestor, cobertura, poluição, missões, save completo, compatibilidade
  Fase 1, desempenho)
- Desempenho: tick de simulação com **200 edifícios = ~0,7 ms/tick**
  (média de 100 ticks neste ambiente; meta de quadro é 16 ms)
- Balanceamento (simulação de sanidade automatizada): cidade inicial
  (prefeitura+residência+mercado) em 2h simuladas coletou **1.190 moedas**,
  saldo foi de 4.700 → **5.855**, população 10, líquido do orçamento
  **−0,28/min** (coberto com folga pela produção de 11,0/min) — progressão
  sem compras reais viável; 1ª expansão (800) pagável dentro das 2h
- Arquivo único jogável: `city-empire.html` (~162 KB, sem internet)
- Bugs encontrados e corrigidos nesta fase: moedas fracionárias vindas da
  liquidação financeira (agora fração acumula e moeda é inteira); barra
  inferior com 5 botões estourando a tela (CSS compactado); cidade de
  demonstração não montava edifícios caros por falta de saldo (demo ajustada);
  tick recalculava estatísticas p/ checar crise (reaproveita as do tick)

## Fase 3 — Infraestrutura online e beta fechado ✅ (backend real local; deploy pendente)

Backend real e testado localmente (`server/`, Node puro; Postgres via
`DATABASE_URL`/Neon em produção, SQLite local no desenvolvimento — mesma
interface e schema). **Deploy na nuvem ainda não executado nesta entrega**
(Joao autorizou Render + Neon gratuitos; passos exatos em `docs/DEPLOY.md`,
execução na conversa principal). Nada fictício: sem Google, sem e-mail, sem
push e sem compras simuladas.

### Concluídas (implementadas e testadas)

- [x] Contas: cadastro e-mail+senha (scrypt), login, logout revogável,
      convidado automático, vínculo guest→e-mail preservando progresso,
      recuperação por código de uso único, exclusão de conta e exportação
      de dados (LGPD, `docs/PRIVACIDADE.md`)
- [x] Sincronização com revisão/ETag, conflito 409 com escolha do jogador
      (nunca sobrescreve em silêncio), idempotency-key anti-duplicação,
      registro de syncs, validação de save no servidor com a simulação real
- [x] Segurança: rate limit, corpo limitado, CORS restrito, headers/CSP,
      papéis player/admin, auditoria, segredos só por ambiente
      (`docs/SEGURANCA.md`)
- [x] Eventos online pelo relógio do servidor (calendário, progresso,
      resgate único creditado pelo servidor, ranking, histórico)
- [x] Social: busca, amizades, visita somente leitura, perfil público/
      privado, presente com limite diário, bloqueio e denúncia
- [x] Rankings validados no servidor (nível/população/desenvolvimento/
      economia/conquistas/evento)
- [x] Notícias/avisos, tickets de suporte/feedback, caixa de notificações
      com preferências respeitadas
- [x] Painel administrativo separado (`/admin`): contas, cidades, eventos,
      notícias, missões (catálogo), compras (vazio, sem compra real),
      métricas/saúde, denúncias, tickets, auditoria e suspeitas
- [x] Monitoramento: `/health`, métricas agregadas, logs estruturados
- [x] Cliente: painel Online (conta/eventos/rankings/amigos/notícias/
      suporte/avisos), estado offline/indisponível claro, URL da API
      configurável, sync ao abrir/fechar, arquivo único offline intacto
- [x] Deploy pronto: `render.yaml` (free, Virgínia, health check, env vars
      sem segredos), `Dockerfile`, `.env.example`, `docs/API.md`,
      `docs/DEPLOY.md`, `docs/BETA.md`

### Parcialmente implementadas / pendentes (honesto)

- [ ] **Deploy real Render + Neon** e validação na URL pública (autorizado,
      execução fora desta entrega) — o caminho Postgres foi testado sobre
      Postgres emulado (pg-mem), não contra o Neon de verdade
- [ ] Login com Google (OAuth não configurado; botão desabilitado na UI)
- [ ] Recuperação por e-mail (sem SMTP; vale o código de recuperação)
- [ ] Push Android (sem FCM/APK; notificações na caixa do jogo)
- [ ] Teste de carga, aparelhos Android variados, backup do Neon exercitado
- [ ] Compras de teste (Google Play Billing) — Fase 4, após economia estável

### Bloqueadas por limitação técnica

- APK/AAB de testes: ambiente sem Java/Android SDK (Fase 4 via Capacitor)

### Bugs encontrados e corrigidos nesta fase

- Exclusão de conta quebrava por ordem de chaves estrangeiras (tickets com
  mensagens) → exclusão transacional na ordem certa
- Corpo gigante (413) respondido sem drenar derrubava a conexão e
  envenenava o pool de sockets (ECONNRESET em requisição posterior) →
  servidor drena o corpo antes de responder
- Painel Online abria atrás da tela inicial (z-index) → empilhamento
  corrigido e capturas refeitas

### Números medidos (reais, 2026-12-13)

- `npm test` → **67 testes, 67 passaram, 0 falharam** (48 das Fases 1–2 +
  18 de integração do backend SQLite cobrindo os 21 cenários obrigatórios +
  1 do caminho Postgres via pg-mem)
- Verificação visual mobile 390×844 com servidor local: capturas 17–23
  (tela inicial beta, conta/sync como convidado revisão 0→1, eventos,
  rankings, amigos, notícias, login admin), **nenhum erro de console**

## Fase 4 — Lançamento 1.0 ⏳ pendente

- [ ] Empacotamento Android via Capacitor → APK/AAB (exige Android SDK)
- [ ] Ícone do app, idiomas PT/EN/ES, acessibilidade completa
- [ ] Política de privacidade + LGPD, testes em aparelhos reais, Google Play

## Fase 5 — Expansões 🟡 (módulos 5.1 + 5.2 entregues; ver seção no fim)

- [x] Império local, alianças, marketplace, diplomacia, era futurista e
      programa espacial (detalhes e pendências no fim deste arquivo)

## Registro de verificação (2026-12-13)

- `node --test tests/sim.test.mjs` → **19 testes, 19 passaram, 0 falharam**
  (economia, coleta, melhoria, demolição/reembolso, grade/sobreposição,
  população, satisfação/energia, expansão, offline com teto, save corrompido,
  missões, acelerar com gemas).
- Verificação visual: Chromium headless com emulação mobile 390×844 via CDP
  (`tools/screenshot.mjs`), 5 capturas em `screenshots/` conferidas
  visualmente, incluindo o fluxo jogável pela UI (cidade nova → construir
  Prefeitura e Residência grátis → save gravado); **nenhum erro de console**.
  Ajustes feitos após a 1ª captura: zoom inicial (cidade cabendo na tela),
  cúpula/bandeira da prefeitura e o modo `?demo=1` não gravar no save real.
- Bugs encontrados e corrigidos no caminho: expectativa de um teste de
  produção (déficit de energia reduz a taxa — comportamento correto, teste
  ajustado) e viewport do screenshot simples do Chromium (substituído por
  emulação CDP, que reproduz o celular de verdade).

### Passada de fechamento da Fase 1 (2026-12-13, pedido detalhado das 13:43)

Lacunas fechadas: rotação 4 direções, histórico econômico, nome da cidade,
tela inicial completa (Continuar/Nova com confirmação/Configurações/transição),
HUD com produção/min e população/capacidade, acesso à Prefeitura e lista de
Melhorias funcionais, população gradual, evolução visual reforçada (faixas de
nível, andaime/poeira), limites de câmera e garantias anti-duplicação
(coletar 2× e aplicar offline 2× creditam uma vez só — testado).

- `npm test` → **27 testes, 27 passaram, 0 falharam** (8 novos: girar e
  persistir rotação; sem moedas não constrói/melhora/expande nem desconta;
  ledger registra os 8 tipos de movimentação e respeita o teto de 50;
  nome da cidade; não duplicação; população offline; migração de save antigo).
- Verificação visual refeita: 9 capturas mobile 390×844 (`screenshots/`
  01–09, incluindo Prefeitura, Histórico, Melhorias e posicionando com
  Girar), conferidas visualmente, **nenhum erro de console**, HUD em duas
  linhas sem sobreposição, fluxo real pela UI gravando save.
- Bugs encontrados e corrigidos nesta passada: HUD quebrava a produção para
  uma 3ª linha e o badge de Missões quebrava o botão (CSS compactado);
  `setPointerCapture` lançava exceção com ponteiro sem captura (agora com
  try/catch); andaime da prefeitura 2×2 pesado demais (suavizado);
  expectativa de um teste de migração corrigida (alvo populacional é 12, não
  10 — a simulação estava certa).
- APK: **não gerado** (ambiente sem Java/Android SDK) — Fase 4 via Capacitor.

## Fase 4 — Preparação da 1.0 (1.0.0-rc, NÃO publicada) 🟡
Auditoria completa em `docs/AUDITORIA-1.0.md`; bugs em `docs/BUGS-CONHECIDOS.md`.
- [x] Introdução com a assessora Marta + tutorial pulável/persistente (veterano não é forçado)
- [x] Idiomas PT-BR/EN/ES: interface, missões e 46 edifícios (textos dinâmicos de
      relatórios/Online/gestores/crises ainda em PT-BR — listado na auditoria)
- [x] Configurações persistidas com efeito real: música/efeitos independentes,
      vibração, qualidade adaptativa, animações, economia de bateria, escala, contraste
- [x] Balanceamento por simulação de 14 dias (nível 6 em 76,5h; sem parede;
      inflação corrigida) — **sem playtest humano ainda**
- [x] Ícone 512 + destaque 1024×500 + capturas e textos da loja em `store/`
- [x] Endpoint de verificação de compra preparado (hash do token, idempotente,
      não credita sem Google) + `docs/MONETIZACAO.md`
- [x] Capacitor configurado + `docs/GOOGLE-PLAY.md` (sem compilar)
- [x] Privacidade final + termos; busca por segredos limpa
- [x] 73/73 testes; screenshots 24–29 sem erros de console
- [ ] Deploy online — aguarda Joao criar o repositório `city-empire` e liberar o App
- [ ] AAB/APK — sem Java/Android SDK neste ambiente
- [ ] Compras/anúncios reais — sem conta Play/Billing/AdMob
- [ ] Teste em aparelhos Android reais e playtest do Joao

## Fase 5 — Módulos 5.1 + 5.2 (1.1.0-beta, NÃO publicada) 🟡

Plano modular e auditoria em `docs/FASE5.md`. Entregue e testado:

- [x] **5.1 Império local**: até 4 cidades (fundar custa 12.000/35.000/80.000
      moedas e exige nível 3/5/7), nome/emblema/especialização/tema por
      cidade, alternar na UI, tesouro/gemas/fichas compartilhados, estoques
      por cidade, cidades inativas produzindo no tick e offline sem duplicar
- [x] Painel central do Império (cidades, população, patrimônio, produção,
      líquido, comércio, desempenho por cidade) em Prefeitura → 👑 Império
- [x] Comércio interno: rotas origem→destino (matéria-prima/produtos, até
      20/min), preço dinâmico por escassez/excedente, logística + taxa de 5%
      pagos do tesouro, efeito real nos estoques
- [x] Terreno procedural por semente reproduzível (planície/rio/floresta/
      montanha/litoral/jazida) desenhado no mapa, com bônus reais
- [x] Editor de cenários: nome, moedas/gemas iniciais, grade, objetivo
      (população/produção/tesouro/edifícios), dificuldade; jogar, concluir
      com recompensa única; compartilhar aguarda deploy
- [x] Dificuldade fácil/normal/difícil + crises reduzidas, com efeito em
      custos/produção/crises
- [x] Era futurista nível 7+: Centro de IA, Fábrica Robótica, Biotecnologia,
      Fusão, Telecom, Centro Espacial, Plataforma de Satélites — catálogo
      **53 edifícios**; IA/automação/satélites com efeito mensurável;
      3 missões espaciais com temporizador e recompensa única
- [x] Narrativa: Marta, Rui, Lia e Otto com decisões, relações e histórico
      persistidos; personalização de tema de fachadas por cidade
- [x] Governo/políticas por cidade: imposto baixo/normal/alto e incentivo
      industrial/comercial/verde, com trade-offs, aprovação e governança
- [x] **5.2 Online no servidor local**: alianças (criar/pedir/convidar/
      aceitar/recusar, líder/oficial/membro, promover/rebaixar/expulsar,
      transferir, sair/dissolver, missão coletiva idempotente, ranking,
      permissões), marketplace atômico com escrow/taxa de 5%/limites
      anti-abuso e teste de compra simultânea, mensagens só entre amigos,
      ligas por temporada com promoção/rebaixamento no encerramento,
      diplomacia (neutra/aliada/rival + tratado comercial que corta a taxa
      pela metade) e central comunitária (sugestões, votos, denúncia,
      moderação) — UI nas abas do painel Online
- [x] **99/99 testes** (73 anteriores + 26 da Fase 5); screenshots 30–36
      sem erros de console; arquivo único de 324,6 KB
- [x] Deploy feito em 14/12/2026 (Render + Neon gratuitos); multiplayer
      no ar em https://city-empire-6o3n.onrender.com
- [ ] Módulos 5.3–5.7 (economia global, geopolítica profunda, finanças
      avançadas, editor completo/compartilhamento, escalabilidade)
- [ ] Playtest do Joao (fundar 2ª cidade, rotas, era futurista) e aparelhos
      Android reais; AAB/Billing/AdMob seguem pendentes da Fase 4

## Fase 6 — Operação contínua (1.1.1-beta, NO AR desde 14/12/2026) 🟢

Estrutura de operação ligada em produção (Render free + Neon);
ainda sem jogadores reais além de testes — playtest pendente.
Detalhes em `docs/OPERACAO.md`.

- [x] Auditoria operacional com arquitetura, estabilidade medida,
      limitações e custos com premissas (R$ 0 hoje; gratuito até limites)
- [x] Monitoramento: `/health` aprofundado (banco/schema/ambiente),
      métricas com p95 e erros por rota, alertas por limiar configurável
      com reconhecimento e webhook opcional, painel admin de operação
- [x] Backup lógico JSON com checksum/contagens, automático agendável
      com rotação, verificação e **restauração testada**; histórico de
      revisões do save por jogador com restauração pelo suporte;
      runbook de desastre e regra de migração segura
- [x] Fluxo de manutenção/bugs com gravidade e modelo de registro
- [x] Releases/ambientes/checklist/reversão documentados
- [x] Filtro de mensagens (link/linguagem/spam) e moderação com
      advertência/silêncio/suspensão, apelação e decisão auditável
- [x] Telemetria econômica do admin a partir dos dados do servidor
      (hoje: dados de teste), sem ajuste drástico de economia
- [x] Calendário de conteúdo semeado (semanal/mensal/sazonal/comunidade)
- [x] Triagem de sugestões por categoria, pesquisa de satisfação no jogo
      com agregação no admin, notícias para notas de atualização
- [x] Experimentos A/B determinísticos e éticos, com exemplo inofensivo
- [x] `docs/ROADMAP.md` e `docs/MANUAL-ADMIN.md`; plano de
      compatibilidade Android documentado (nenhum aparelho real testado)
- [x] **109/109 testes** (99 anteriores + 10 da Fase 6)
- [x] Deploy/operação real no ar desde 14/12/2026;
      AAB/Play/Billing/aparelhos reais/playtest seguem pendentes

## Fase 7 — Expansão comercial e multiplataforma (1.2.0-beta) 🟢

Detalhes e auditoria honesta em `docs/FASE7.md`; kit em `marketing/`.
Estado real: recém-publicado, zero jogadores/receita reais — hipóteses
rotuladas, nada de plataforma/parceria fictícia.

- [x] PWA instalável (manifest + service worker network-first p/ HTML,
      API/admin nunca cacheados, offline continua, botão de instalação
      quando o navegador oferece; ícones gerados no build)
- [x] Site oficial em `/sobre` (alias `/site`): funcionalidades reais,
      capturas reais, notícias/eventos/rankings públicos, estatísticas
      agregadas honestas (`/api/public/stats`), privacidade/termos/suporte
- [x] Códigos promocionais reais (admin cria/desativa; resgate único por
      conta, idempotente, validade/limite testados, auditado)
- [x] Fidelidade saudável (marcos 7/30/90/180/365 dias + aniversários,
      títulos de veterano e cosméticos exclusivos, sem pagamento/streak)
- [x] Cross-platform: conflito entre aparelhos com mensagem clara e
      compatibilidade de versão cliente/servidor (426 sem gravar)
- [x] Métricas de negócio no admin com dados reais e rótulo
      "sem dados suficientes" (coleta leve de atividade desde o deploy)
- [x] Auditoria comercial, multiplataforma, internacionalização,
      marketing/criadores, monetização complementar, projeções com
      premissas, PI/INPI e roadmap comercial documentados
- [x] **123/123 testes** (109 anteriores + 14 da Fase 7); schema v5 aditivo
- [ ] Playtest/divulgação inicial, conta Play + AAB, INPI e domínio
      dependem do Joao; iOS/Steam/Billing não iniciados (sem demanda medida)

## Fase 8 — Inteligência determinística offline (1.3.0-beta) 🟢

Detalhes, auditoria e números em `docs/FASE8.md`. IA por regras, 100%
offline no cliente, custo R$ 0, sem serviço externo, nunca gasta gemas e
nunca decide pelo jogador (automação só com permissão, teto e reserva).

- [x] Auditoria da inteligência existente com custo medido (tick ~1,49 ms
      com 200 prédios antes; ~1,9 ms com 220 prédios e automação ligada)
- [x] Painel 🧠 Assistente do Prefeito (8 abas mobile): recomendações
      priorizadas com motivo/consequência/custo/previsões, dispensar 24h
- [x] Economia coerente: índice de preços oferta×demanda, desemprego→
      consumo→arrecadação, salário real, cadeias de causa visíveis e
      dívida municipal limitada com juros claros e teto anti-espiral
- [x] População por 9 grupos (classe×idade) com satisfação/renda próprias
      e migração agregada limitada entre cidades do império
- [x] 8 personagens (Marta/Rui/Lia/Otto + secretária, empresária, líder
      comunitária, representante internacional) com reações ao estado
- [x] Governança: simulador de políticas, comparação, detector de
      desperdícios, antes/depois e indicadores históricos
- [x] Planejamento assistido: nota por terreno com motivos, cobertura por
      região, zonas inadequadas, destaque 📍 no mapa, construção manual
- [x] Logística diagnosticada (depósito, matéria-prima, produtos, frota,
      demanda regional) com manual × automação
- [x] 10 eventos contextuais por gatilho real com cooldown e registro
- [x] Automação configurável: 6 regras, reserva, teto diário, histórico,
      desfazer; desligada por padrão; zero gemas (trava testada)
- [x] 5 cidades simuladas concorrentes rotuladas, ofertas, acordos e
      ranking local; mundo offline dentro do teto de 8h com resumo
- [x] Perfis de prioridade e transparência (histórico/permissões)
- [x] **144/144 testes** (123 + 21 da Fase 8); save v3 aditivo com migração
      testada; screenshots mobile do assistente e do planejamento
- [ ] Playtest do Joao do assistente/automação e aparelhos Android reais;
      EN/ES do corpo do painel (título já traduzido)

## Fase 9 — Civilizações, eras históricas e mundo dinâmico (1.4.0-beta) 🟢

Detalhes, relatório técnico inicial e números em `docs/FASE9.md`. Tudo
offline e determinístico, custo R$ 0; civilizações NPC simuladas e
rotuladas (nunca jogadores reais), sem vantagem artificial; guerras só
comerciais/abstratas, sem destruir cidades nem roubar progresso.

- [x] Identidade civilizacional configurável (nome, valores, política,
      especialização, tradição, arquitetura, idioma, moeda) com trade-offs
- [x] 6 civilizações NPC simuladas com história/valores/tecnologia/
      geografia/relações próprias (inclusive entre si), mesmas regras-base
- [x] 9 eras históricas por condições combinadas (nunca só por tempo),
      cerimônia do jogador, catálogo futurista como desbloqueio de era
- [x] Cultura (11 áreas + focos) e IDH composto (10 componentes) com
      políticas sociais de trade-off real
- [x] História dinâmica: linha do tempo com filtros, só eventos reais
- [x] Ciência: 10 áreas, 20 projetos (custo/tempo/requisitos) desbloqueando
      construções, políticas, megaprojetos e espaço
- [x] Diplomacia: embaixadas, tratados por regras, aliança, Liga das
      Civilizações, sanções/disputas abstratas, intercâmbio cultural
- [x] Economia mundial: 5 mercados oferta×demanda, câmbio transparente,
      import/export, blocos, crises internacionais, investimento estrangeiro
- [x] Meio ambiente global compartilhado (clima, biodiversidade, poluição
      acumulada, renováveis, recuperação) com efeitos de longo prazo
- [x] 7 megaprojetos por etapas com cooperação diplomática opcional
- [x] Espaço expandido tardio e gated (satélites → colônias → comércio
      interplanetário), recursos extraterrestres na economia
- [x] Paleta visual gradual por era + tema clássico; 8 modos/objetivos/legado
- [x] Painel Global 🌍 (mapa SVG + 9 abas, resumo primeiro)
- [x] Jogadores reais só via rankings/eventos existentes do servidor;
      cooperação diplomática entre contas documentada como planejada
- [x] **165/165 testes** sequencial (144 + 21 da Fase 9); save v3 aditivo
      com migração testada; screenshots mobile do Painel Global/eras/história
- [ ] Playtest do Joao (ritmo de eras/ciência) e aparelhos Android reais;
      EN/ES do corpo do Painel Global (título já traduzido)

## Fase 10 — Universo persistente e mundo vivo (1.5.0-beta) 🟢

Detalhes, auditoria e números em `docs/FASE10.md`. Universo compartilhado
autoritativo no servidor + espelho local offline; custo R$ 0; NPCs
simulados e rotulados; nenhum jogador destrói progresso de outro.

- [x] Estado global persistente (`world_state`/`world_history`/
      `world_player`/`world_contributions`, schema v6 aditivo, backup/
      restauração incluindo o mundo testados)
- [x] Relógio global pelo tempo do servidor (1 dia = 1h real, ano 360d,
      estações com efeitos explicados, ciclos econômicos), avanço
      preguiçoso em lotes (máx. 720d/chamada, `pendingDays`), pausa sem salto
- [x] 6 civilizações independentes no servidor (decisões por regras,
      determinístico, sem vantagem artificial; estrutura p/ mais — 30 em teste)
- [x] 18 cidades vivas nomeadas com crescimento/problemas/crise/recuperação
- [x] Mercado mundial persistente (6 commodities, histórico 60d, propagação
      de crises) + trade validado/idempotente contra o save sincronizado
- [x] Acontecimentos globais contextuais, relações persistentes, ambiente
      global de longo prazo, histórico mundial desde a fundação com filtros
- [x] Projetos internacionais coletivos (contribuição validada, recompensa
      idempotente), preparo p/ catástrofes, catástrofes raras/limitadas
- [x] Aba 🌍 Mundo vivo no Painel Global (resumo, mercados c/ mini-gráfico,
      trade, projetos, notícias, linha do tempo) + espelho offline rotulado
      e resumo “o mundo mudou enquanto você estava fora”
- [x] Admin: visão/integridade do mundo e controle pausar/retomar/avançar auditado
- [x] **194/194 testes** (165 + 29 da Fase 10); tick 365d ~28ms (6 civs) /
      ~208ms (30 civs); `/api/world` ~3,2ms média; screenshots mobile
- [ ] Playtest do Joao (ritmo do calendário/mundo) e Android real;
      diplomacia entre contas reais segue planejada; teto offline 8h
      (48h só com condição de progressão)


## Fase 15 — Civilizações autônomas e IA avançada (1.10.0-beta) 🟢

Detalhes, auditoria e números em `docs/FASE15.md`. IA determinística por
regras (sem API externa), simulação agregada por ciclos/prioridade,
civilizações simuladas rotuladas (~zero jogadores reais, sem fingir
comunidade), conflitos abstratos, custo R$ 0.

- [x] 6 civilizações existentes evoluídas (sem duplicar): bandeira/símbolo
      por código, história/cultura/governo, população/cidades/territórios,
      colônias planetárias com custo real, economia/infraestrutura/
      recursos/tecnologias, relações e objetivos — no servidor (mundo
      vivo) e espelho offline no cliente
- [x] 9 personalidades influenciando decisões mensuráveis (investimento,
      imposto, abertura diplomática, avaliação de propostas)
- [x] Economia com limites: tesouro/estoques/impostos/dívida com juros e
      teto, contratos com transferência real, reserva intocável, mesmas
      regras-base p/ todas (sem vantagem injusta, testado)
- [x] Sociedade agregada: migração conservada, emprego/desemprego,
      educação, saúde, desigualdade, satisfação, qualidade de vida;
      cidades expõem necessidades e reagem a crises
- [x] Diplomacia por reputação/interesses/histórico entre civs e com o
      jogador (alianças, tratados, cooperação, ajuda, organização,
      rompimento), sempre abstrata e sem destruição
- [x] Lideranças nomeadas (7 papéis/civ), reformas e mudanças registradas
- [x] Objetivos estratégicos adaptáveis com progresso real e conclusão
      registrada; adaptação a crise grave/dívida
- [x] Cronologia persistente só de eventos reais, com filtros
- [x] Interação do jogador: detalhe completo, propostas, projetos
      conjuntos com escrow dos dois lados, gráficos de série, prestígio
      diplomático e ranking opt-in (offline + servidor autoritativo)
- [x] **292/292 testes** (274 + 18 da Fase 15); tick 365d ~100ms (6 civs)
      / ~446ms (30 civs); schema v11 aditivo; save v3 aditivo
- [ ] Playtest do Joao e aparelhos Android reais; APK/AAB seguem pendentes
