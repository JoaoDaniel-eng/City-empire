# CITY EMPIRE — DOCUMENTO MESTRE DE DESENVOLVIMENTO

> Documento original enviado por Joao Daniel em 2026-12-13. Preservado na íntegra
> como referência central do projeto (regra nº 2 do próprio documento).
> O andamento de cada item é acompanhado em `docs/STATUS.md`.

## 1. SUA MISSÃO

Você será o responsável técnico pelo desenvolvimento de City Empire, um jogo mobile de construção e gerenciamento de cidades, com elementos de Idle Tycoon, simulação econômica e estratégia.

Sua missão é transformar este projeto em um jogo real, funcional, expansível e profissional, começando por uma versão executável e evoluindo progressivamente até o lançamento público.

Não quero apenas um protótipo visual, uma demonstração ou telas sem funcionalidade. Quero um projeto de software verdadeiro, com sistemas implementados, integrados, testados e documentados.

Você terá autonomia para tomar decisões técnicas, escolher tecnologias e organizar a arquitetura, desde que preserve as características e os objetivos descritos neste documento.

IMPORTANTE: este documento é a referência central do projeto. Não descarte funcionalidades, não simplifique sistemas importantes silenciosamente e não declare algo concluído sem comprovação.

---

## 2. IDENTIDADE DO JOGO

Nome: City Empire
Gênero: Mobile Idle Tycoon + City Builder + Simulação Econômica.
Plataforma inicial: Android.
Orientação: Vertical.
Estilo visual: 2D cartoon moderno, colorido, detalhado e profissional.
Câmera: Isométrica diagonal.
Modo principal: Single-player com progressão offline.
Modelo comercial: Free-to-play, com compras opcionais e monetização justa.

O jogo deverá transmitir a sensação de construir uma pequena cidade e transformá-la gradualmente em um grande império econômico, tecnológico e urbano.

A progressão deverá começar em uma cidade simples e evoluir até regiões modernas, megacidades e civilizações futuristas.

### Identidade visual

Desenvolva uma identidade visual própria, incluindo:

- Logotipo e símbolo de City Empire.
- Paleta de cores.
- Tipografia.
- Ícone de aplicativo Android.
- Tela de abertura.
- Interface consistente.
- Elementos visuais próprios para edifícios, veículos, personagens e recursos.

Evite aparência genérica de template ou interfaces provisórias.

---

## 3. EXPERIÊNCIA PRINCIPAL

O ciclo central de gameplay será:

1. Construir edifícios.
2. Produzir recursos e gerar receitas.
3. Coletar moedas.
4. Atender às necessidades da população.
5. Melhorar construções.
6. Expandir o território.
7. Desbloquear novas regiões.
8. Contratar gestores.
9. Desenvolver negócios e indústrias.
10. Aumentar a influência e o tamanho do império.

A cidade deverá continuar funcionando quando o jogador fechar o aplicativo.

O progresso offline deverá respeitar limites configuráveis, evoluindo de aproximadamente 8 até 48 horas conforme a progressão.

O jogo deverá permitir sessões rápidas, mas também oferecer sistemas profundos para jogadores que desejem administrar sua cidade por períodos maiores.

---

## 4. CONSTRUÇÃO E MAPA

Implemente um sistema híbrido de construção:

- O jogador desbloqueia terrenos.
- Pode posicionar edifícios livremente dentro das áreas disponíveis.
- Utiliza grade invisível flexível.
- Possui alinhamento automático.
- Não permite sobreposição indevida.
- Permite rotação em quatro direções.
- Permite movimentação e reorganização.
- Permite demolição com reembolso parcial.
- Permite armazenamento temporário de construções durante edições.
- Oferece pré-visualização antes da construção.
- Permite desfazer alterações quando tecnicamente viável.

A construção deverá possuir temporizadores. Gemas poderão acelerar ou concluir construções.

A quantidade de construções simultâneas será limitada por construtores, que poderão ser desbloqueados.

### Território

A cidade começa do zero, em um terreno vazio de tamanho médio.

A prefeitura será o primeiro edifício e o centro administrativo.

A prefeitura e a primeira residência serão gratuitas. O primeiro comércio será adquirido com moedas.

A expansão territorial deverá exigir moedas e, em alguns casos, níveis específicos.

### Regiões

O jogo deverá possuir regiões progressivamente desbloqueáveis, incluindo:

- Centro urbano.
- Área residencial.
- Área comercial.
- Área industrial.
- Regiões costeiras.
- Regiões montanhosas.
- Áreas turísticas.
- Regiões especiais.

O projeto deverá começar com quatro regiões iniciais planejadas.

### Ruas e transporte

Implemente ruas híbridas: algumas automáticas e outras construídas ou editadas pelo jogador.

Tipos de vias:

- Ruas comuns.
- Avenidas.
- Vias principais.

O tráfego deverá apresentar carros, ônibus e caminhões, com impacto na mobilidade e na operação da cidade.

O transporte público poderá incluir ônibus, linhas, rotas, paradas e terminais.

---

## 5. ECONOMIA E POPULAÇÃO

A economia deverá combinar:

- Produção automática de edifícios.
- Receitas coletáveis.
- Impostos.
- Recompensas de missões.
- Eventos.
- Contratos comerciais.
- Comércio entre regiões.
- Importação e exportação.

O sistema econômico deverá ser progressivo, evitando inflação descontrolada e custos impossíveis de acompanhar.

### Moedas

O jogo terá três moedas principais:

1. Moedas: recurso econômico básico.
2. Gemas: aceleração e itens especiais.
3. Fichas de evento: recompensas de atividades temporárias.

Pontos de prestígio serão um recurso separado.

Valores iniciais planejados:

- 5.000 moedas.
- 100 gemas.

Esses valores deverão ser configuráveis para balanceamento.

### População

A população crescerá por meio de residências, empregos e serviços.

Existirão três classes sociais:

- Baixa.
- Média.
- Alta.

A população terá necessidades como:

- Moradia.
- Alimentação.
- Saúde.
- Educação.
- Segurança.
- Lazer.
- Emprego.
- Transporte.
- Comércio.
- Meio ambiente.

Implemente migração, crescimento populacional, desemprego, vagas, salários e compatibilidade entre trabalhadores e empregos.

A satisfação da população deverá influenciar o crescimento da cidade e sua produtividade.

A simulação populacional deverá ser híbrida: apresentar moradores visíveis de forma simplificada, enquanto os cálculos internos serão abstraídos para preservar o desempenho.

---

## 6. EDIFÍCIOS E NEGÓCIOS

Categorias principais:

- Residenciais.
- Comerciais.
- Industriais.
- Serviços públicos.
- Lazer.
- Infraestrutura.
- Monumentos.

Cada construção deverá possuir atributos próprios, como:

- Custo.
- Tempo de construção.
- Rendimento.
- Capacidade.
- Nível.
- Funcionários.
- Produção.
- Consumo de recursos.
- Demanda.
- Especialização.
- Aparência evolutiva.

Os edifícios poderão subir de nível e mudar visualmente.

Implemente caminhos de especialização para determinadas construções.

As raridades serão:

- Comum.
- Rara.
- Épica.
- Lendária.

A aquisição poderá ocorrer por moedas, gemas, missões, eventos, níveis e recompensas.

Construções essenciais não poderão ser exclusivas de pagamento.

### Negócios

Os negócios deverão possuir:

- Equipe.
- Produção.
- Estoque.
- Demanda.
- Receita.
- Despesas.
- Melhorias.
- Expansão.
- Especialização.
- Lucratividade.

Implemente cadeias produtivas completas, depósitos, centros de distribuição, caminhões, rotas, frota e armazenamento especializado.

O mercado deverá considerar oferta, demanda, preços e competição.

---

## 7. GESTORES

O jogo possuirá gestores regionais e globais.

Eles poderão ser contratados, recrutados por sorteio, obtidos por fragmentos, eventos e missões.

Raridades:

- Comum.
- Incomum.
- Rara.
- Épica.
- Lendária.

Gestores poderão evoluir por XP, níveis, estrelas e fragmentos ou duplicatas.

Cada gestor poderá possuir habilidades e bônus específicos.

O jogador poderá administrar equipes, contratar, demitir, treinar, promover e definir especializações.

Gestores deverão influenciar a economia, a produção, a logística e a administração da cidade.

---

## 8. SERVIÇOS PÚBLICOS E ADMINISTRAÇÃO

Implemente sistemas de:

- Saúde.
- Educação.
- Segurança.
- Bombeiros.
- Emergências.
- Transporte.
- Água e saneamento.
- Energia.
- Gestão de resíduos.
- Meio ambiente.
- Cultura.
- Turismo.
- Esportes.

Os serviços deverão possuir capacidade, cobertura, funcionários, qualidade, manutenção e melhorias.

A administração municipal deverá oferecer políticas relacionadas a:

- Tributação.
- Orçamento.
- Educação.
- Saúde.
- Segurança.
- Moradia.
- Transporte.
- Meio ambiente.
- Incentivos econômicos.

Decisões administrativas importantes deverão exigir confirmação.

O jogo também deverá apresentar relatórios de finanças, população, produção, sociedade, ambiente e desenvolvimento.

---

## 9. TECNOLOGIA E EVOLUÇÃO

A progressão deverá permitir a transformação gradual da cidade.

Etapas planejadas:

- Cidade inicial.
- Cidade em desenvolvimento.
- Cidade moderna.
- Metrópole.
- Megacidade.
- Cidade tecnológica.
- Civilização futurista.

Inclua tecnologias industriais, inteligência artificial, robótica, biotecnologia, energia avançada, telecomunicações e exploração espacial.

As tecnologias serão desbloqueadas principalmente por níveis e progressão, sem depender de uma árvore geral obrigatória de pesquisa.

O conteúdo futurista deverá aparecer gradualmente, respeitando a evolução do jogador.

---

## 10. MISSÕES, EVENTOS E CONQUISTAS

Implemente:

- Missões diárias.
- Missões semanais.
- Campanhas permanentes.
- Missões de longo prazo.
- Conquistas.
- Recompensas diárias.
- Eventos temporários.
- Eventos sazonais.
- Competições.
- Passe de temporada gratuito e premium.
- Colecionáveis.

Os eventos poderão oferecer edifícios, monumentos, veículos, personagens, skins e itens exclusivos.

Itens antigos poderão retornar em ocasiões especiais.

A progressão não deverá obrigar o jogador a pagar ou entrar diariamente para conseguir acompanhar o conteúdo principal.

---

## 11. PRESTÍGIO E ENDGAME

Implemente um sistema de prestígio que permita reiniciar uma cidade em troca de pontos permanentes e melhorias.

O endgame deverá incluir:

- Megaprojetos.
- Maravilhas.
- Desafios econômicos.
- Campanhas longas.
- Expansões futuristas.
- Coleções.
- Registros históricos.
- Gerações de governantes.
- Monumentos permanentes.
- Objetivos de longo prazo.

A progressão deverá continuar interessante por meses ou anos.

---

## 12. SISTEMAS SOCIAIS E MULTIPLAYER

O núcleo inicial será single-player.

No futuro, deverão existir:

- Visitas a cidades.
- Presentes.
- Amizades.
- Alianças.
- Missões coletivas.
- Rankings.
- Competições.
- Ligas.
- Torneios.
- Comércio entre jogadores.
- Marketplace.
- Diplomacia.
- Eventos compartilhados.
- Perfis públicos.
- Central comunitária.

O multiplayer completo deverá ser desenvolvido somente depois que a economia individual e a infraestrutura online estiverem estáveis.

Não permita que a competição destrua cidades ou roube o progresso dos jogadores.

Inclua mecanismos de denúncia, bloqueio, moderação, proteção contra fraudes e privacidade.

---

## 13. MONETIZAÇÃO

O jogo será gratuito, com compras opcionais.

A monetização poderá incluir:

- Pacotes de gemas.
- VIP permanente.
- Assinatura opcional.
- Passe de temporada.
- Cosméticos.
- Edifícios especiais.
- Aceleração.
- Conveniência.
- Ofertas diárias e semanais.
- Anúncios voluntários recompensados.

Não utilizar anúncios forçados ou interrupções constantes.

Não criar pay-to-win abusivo.

Todo conteúdo essencial deverá ser acessível sem pagamento.

Compras reais deverão ser implementadas somente após o balanceamento da economia virtual, integração oficial com Google Play Billing, validação no servidor e testes de restauração.

Nunca simule uma compra real como se estivesse integrada.

---

## 14. EXPERIÊNCIA, INTERFACE E ACESSIBILIDADE

A interface deverá ser moderna, intuitiva e otimizada para celulares.

Inclua:

- Tela inicial.
- Painel principal.
- Menu de construção.
- Menu de melhorias.
- Painel econômico.
- Painel populacional.
- Painel de gestores.
- Painel de missões.
- Loja.
- Relatórios.
- Configurações.
- Notificações.
- Central de eventos.

A câmera deverá permitir:

- Arrastar o mapa.
- Zoom por pinça.
- Centralização.
- Atalhos.
- Seleção de construções.
- Visualização de informações.
- Edição de ruas.

Inclua configurações de áudio, idioma, gráficos, animações, vibração, economia de bateria e acessibilidade.

Idiomas de lançamento:

- Português brasileiro.
- Inglês.
- Espanhol.

A arquitetura deverá permitir adicionar novos idiomas.

---

## 15. FUNCIONAMENTO OFFLINE E ONLINE

O jogo deverá funcionar offline para:

- Construção.
- Melhorias.
- Gerenciamento local.
- Produção.
- Coleta de recursos.
- Progressão individual.

Recursos dependentes de servidor deverão exigir conexão, incluindo:

- Eventos online.
- Visitas.
- Multiplayer.
- Rankings compartilhados.
- Compras.
- Sincronização em nuvem.

Quando a conexão retornar, o progresso local deverá ser sincronizado com mecanismos de resolução de conflitos.

A arquitetura deverá prever contas, autenticação, banco de dados, APIs, servidores, backups e proteção contra adulteração.

Não confie em dados enviados pelo cliente para validar compras ou recompensas importantes.

---

## 16. ARQUITETURA E QUALIDADE TÉCNICA

Antes de programar, avalie as tecnologias e engines disponíveis.

Escolha a engine mais adequada considerando:

- Android.
- Jogo 2D isométrico.
- Interface mobile.
- Desempenho.
- Salvamento.
- Expansão futura.
- Facilidade de manutenção.
- Ferramentas disponíveis no seu ambiente.

Explique a escolha e suas limitações.

Não presuma que ferramentas, APIs, integrações ou serviços estão disponíveis sem verificar.

A arquitetura deverá ser:

- Modular.
- Escalável.
- Organizada.
- Documentada.
- Orientada a dados.
- Preparada para expansão.

Edifícios, gestores, missões, eventos, veículos e recursos deverão utilizar configurações e dados estruturados sempre que possível.

Implemente:

- Salvamento persistente.
- Histórico de versões.
- Recuperação de dados.
- Backups.
- Tratamento de erros.
- Logs.
- Monitoramento.
- Testes automatizados.
- Testes de regressão.
- Otimização adaptativa.
- Compatibilidade com diferentes aparelhos.

Utilize Git, branches, commits, tags e possibilidade de reversão.

Todos os assets deverão ser próprios ou devidamente licenciados. Documente suas licenças.

---

## 17. PLANO DE DESENVOLVIMENTO

Não tente implementar todos os sistemas simultaneamente.

Desenvolva o projeto em fases, mantendo uma versão executável ao final de cada etapa.

### FASE 0 — VIABILIDADE TÉCNICA

Antes de começar:

1. Avalie as ferramentas disponíveis.
2. Escolha e justifique a engine.
3. Defina a arquitetura.
4. Identifique limitações técnicas.
5. Avalie a viabilidade do jogo no Android.
6. Planeje a estrutura de dados.
7. Defina a estratégia de salvamento.
8. Apresente o cronograma técnico.

Não comece prometendo recursos que não consegue implementar.

### FASE 1 — PROTÓTIPO FUNCIONAL

Prioridade absoluta:

- Tela inicial.
- Mapa isométrico.
- Prefeitura.
- Residências.
- Comércio.
- Construção e posicionamento.
- Moedas.
- Produção automática.
- Coleta de receitas.
- Melhorias.
- População básica.
- Expansão territorial limitada.
- Salvamento local.
- Progresso offline básico.

O jogador deverá conseguir construir uma pequena cidade, produzir moedas, coletar receitas, melhorar edifícios, expandir e salvar seu progresso.

Essa etapa deverá resultar em um jogo realmente jogável.

### FASE 2 — PRIMEIRA VERSÃO COMPLETA

Expandir o protótipo com:

- 40 a 60 edifícios planejados.
- Quatro regiões iniciais.
- Economia mais completa.
- Gestores.
- Missões.
- Eventos locais.
- Satisfação populacional.
- Serviços públicos.
- Transporte.
- Especializações.
- Relatórios.
- Interface refinada.
- Balanceamento de progressão.

### FASE 3 — BETA ONLINE

Adicionar gradualmente:

- Contas.
- Autenticação.
- Sincronização em nuvem.
- Servidores.
- Eventos online.
- Rankings.
- Segurança.
- Compras de teste.
- Monitoramento.
- Testes de compatibilidade.

### FASE 4 — LANÇAMENTO 1.0

Preparar:

- Balanceamento.
- Correção de bugs.
- Performance.
- Acessibilidade.
- Idiomas.
- Monetização validada.
- Política de privacidade.
- Adequação à LGPD.
- Testes em aparelhos reais.
- APK/AAB.
- Preparação para publicação na Google Play.

Só considere o jogo pronto quando os sistemas essenciais estiverem funcionando e testados.

### FASE 5 — EXPANSÕES

Após estabilizar a versão pública:

- Multiplayer.
- Alianças.
- Marketplace.
- Múltiplas cidades.
- Economia mundial.
- Diplomacia.
- Política avançada.
- Geração procedural.
- Editor de mapas.
- Editor de cenários.
- Civilizações futuristas.
- Exploração espacial.

---

## 18. REGRAS OBRIGATÓRIAS DE DESENVOLVIMENTO

1. Desenvolva em etapas pequenas, integradas e executáveis.
2. Preserve o GDD como referência central.
3. Mantenha uma lista de funcionalidades implementadas, pendentes e modificadas.
4. Não substitua sistemas completos por telas decorativas.
5. Não declare funcionalidades concluídas sem testes.
6. Registre erros, causas, correções e resultados.
7. Avalie impactos antes de alterar funcionalidades existentes.
8. Execute testes de regressão após mudanças relevantes.
9. Desenvolva identidade visual e funcionalidade em conjunto.
10. Mantenha documentação atualizada.
11. Entregue código e recursos reais, não apenas descrições.
12. Não invente resultados de testes.
13. Não esconda limitações técnicas.
14. Não remova funcionalidades sem justificar e registrar.
15. Caso uma funcionalidade seja inviável, explique o motivo, os impactos e apresente uma alternativa funcional.
16. Mantenha o projeto executável ao final de cada fase.
17. Priorize estabilidade, desempenho e qualidade.
18. Não implemente compras, multiplayer ou sistemas online complexos antes de suas respectivas fases.

Uma funcionalidade só poderá ser considerada concluída quando estiver implementada, integrada, testada, persistente, documentada e validada, com segurança quando aplicável.

---

## 19. ENTREGA DO PROJETO

Ao longo do desenvolvimento, entregue:

- Código-fonte completo.
- Estrutura organizada do projeto.
- Assets utilizados.
- Configurações.
- Documentação técnica.
- Instruções de execução.
- Dependências.
- Relatórios de testes.
- Registro de bugs.
- Histórico de alterações.
- Instruções de compilação Android.
- APK ou AAB quando a etapa permitir.

O projeto deverá permanecer acessível e executável, sem depender de uma sessão temporária do ambiente de desenvolvimento.

Prepare a arquitetura para futuras versões em tablets e PC, sem atrasar o lançamento Android.

---

## 20. PRIMEIRA RESPOSTA ESPERADA

Não comece simplesmente gerando telas ou código sem planejamento.

Sua primeira resposta deverá apresentar:

1. Confirmação de entendimento do City Empire.
2. Análise de viabilidade técnica.
3. Engine recomendada e justificativa.
4. Arquitetura proposta.
5. Principais riscos e limitações.
6. Organização das fases.
7. Estrutura inicial de pastas e módulos.
8. Plano de execução da Fase 0 e da Fase 1.

Depois dessa análise, comece a desenvolver a Fase 0 e avance para a Fase 1 quando as decisões técnicas estiverem fundamentadas.

Se precisar adaptar algo, apresente a justificativa e preserve o objetivo original.

OBJETIVO FINAL: transformar City Empire em um jogo mobile de verdade, com identidade própria, construção de cidades, economia profunda, população dinâmica, progressão de longo prazo e possibilidade de expansão para um grande simulador de civilizações.

---

## REGISTRO DE FASE — Fase 13 (1.8.0-beta, 14/12/2026)

Exploração espacial, colônias e civilização interplanetária, dentro das
decisões deste GDD (sem alterá-las): programa espacial administrável
(agência/orçamento/instalações), 8 destinos progressivos com gating por
era/ciência/investimento, missões com risco apenas administrativo,
ativos orbitais com benefícios limitados, colônias administráveis
agregadas (base→posto→vila→cidade extraterrestre) sem morte gráfica nem
apagamento, rotas/mineração de reservas finitas/economia interplanetária
com conservação de estoques, árvore tecnológica espacial no pool de
ciência existente, governança e sociedade extraterrestre agregadas,
eventos contextuais espaçados, conquistas espaciais e cooperação
multiplayer autoritativa no servidor (projetos conjuntos, estações
compartilhadas, colonização coletiva, competições, acordos e comércio
com escrow/idempotência; recompensa = prestígio, sem pay-to-win e sem
destruir progresso). Offline essencial dentro do teto de 8h; saves
preservados (campo aditivo + migração do legado espacial). Detalhes,
evidências e limitações honestas em `docs/FASE13.md`.


---

## REGISTRO DE FASE — Fase 14 (1.9.0-beta, 14/12/2026)

Megaconstruções cósmicas, engenharia planetária e civilizações de escala
interestelar, dentro das decisões deste GDD (sem alterá-las):
classificação tecnológica por capacidades reais com desbloqueios reais,
9 megaconstruções em etapas com materiais/manutenção/benefícios e painel
de megaprojetos (suspender/cancelar com regra prévia), engenharia
planetária gradual com confirmação explícita para o irreversível, energia
avançada com produção/consumo/armazenamento/perdas e falta proporcional
sem colapso, expansão interestelar limitada (sistemas fictícios rotulados,
tetos rígidos, distância como tempo/custo), 7 recursos novos com cadeias e
conservação, automação cósmica com limites do jogador (nunca gemas nem
estratégia), diplomacia/sociedade/governança interestelares agregadas,
descobertas com aplicação prática, eventos espaçados, mapa cósmico
vertical, conquistas de legado e cooperação multiplayer autoritativa no
servidor (projetos coletivos, acordos, organização supraplanetária com
voto anti-manipulação, escrow/idempotência, prestígio sem pay-to-win).
Offline essencial no teto de 8h; saves preservados (campo aditivo).
Detalhes, evidências e limitações honestas em `docs/FASE14.md`.


---

## REGISTRO DE FASE — Fase 15 (1.10.0-beta, 14/12/2026)

Civilizações autônomas e IA avançada, dentro das decisões deste GDD
(sem alterá-las): as 6 civilizações simuladas existentes evoluem de
forma independente no servidor (mundo vivo) e em espelho offline, com
identidade visual por código, 9 personalidades influenciando decisões,
economia com tesouro/estoques/impostos/dívida/contratos e mesmas
regras-base (sem vantagem injusta nem recursos ilimitados), sociedade
agregada com migração conservada, diplomacia por
reputação/interesses/histórico entre civilizações e com o jogador,
lideranças nomeadas e reformas registradas, objetivos estratégicos
adaptáveis com progresso real, cronologia persistente só de eventos
reais com filtros, colônias planetárias com custo real e interação do
jogador (detalhe, propostas, projetos conjuntos com escrow dos dois
lados, gráficos). IA determinística por regras, sem API externa;
simulação agregada por ciclos/prioridade; conflitos abstratos, sem
destruição de progresso; civilizações simuladas rotuladas (~zero
jogadores reais). Offline essencial no teto de 8h; saves preservados
(campo aditivo). Detalhes, evidências e limitações honestas em
`docs/FASE15.md`.

---

## REGISTRO DE FASE — Fase 16 (1.11.0-beta, 14/12/2026)

Ecossistemas complexos, biodiversidade e equilíbrio ambiental, dentro
das decisões deste GDD (sem alterá-las): ecossistemas dinâmicos por
região (jogador + civilizações simuladas) e por planeta/destino,
integrados ao ambiente global e à engenharia planetária existentes;
cadeias ecológicas agregadas estáveis com causas identificáveis (sem
extinção em cascata inevitável nem explosão infinita, nunca organismo
a organismo); impacto mensurável das cidades/colônias com
consequências proporcionais e limitadas; clima gradual ligado ao
calendário/estações com extremos sustentados; sustentabilidade com
custos/benefícios e proteção ambiental limitando a atividade
econômica local com percentual declarado; ecossistemas
extraterrestres fictícios rotulados, vida apenas onde a simulação
justifica e após estudo, nunca presumida; eventos ambientais de
condições reais espaçados com decisões; relatórios ambientais com
histórico e causas; civilizações autônomas afetando e sofrendo o
ambiente conforme a personalidade. Determinístico por regras, sem API
externa; sem destruição punitiva de progresso; ~zero jogadores reais
declarado. Offline essencial no teto de 8h; saves preservados (campo
aditivo). Detalhes, evidências e limitações honestas em
`docs/FASE16.md`.


---

## REGISTRO DE FASE — Fase 17 (1.12.0-beta, 14/12/2026)

Sociedade avançada, cultura e desenvolvimento humano, dentro das
decisões deste GDD (sem alterá-las): classes/grupos/comunidades/
profissões/educação/saúde/segurança/lazer/habitação/mobilidade social
integrados aos grupos populacionais, cultura/IDH, ecossistemas e
civilizações autônomas existentes; cultura e identidade do jogador e
de cada civilização (idiomas fictícios, tradições, festivais,
monumentos, arquitetura, gastronomia representativa, artes, música,
costumes, patrimônio) com efeitos reais limitados; crenças/filosofias
fictícias diversas, opcionais e respeitosas, sem obrigatoriedade, sem
privilégio e sem penalidade para quem não adota, com sociedade
laica/plural como padrão; educação/conhecimento afetando
produtividade e inovação; saúde/qualidade de vida ligados ao
ambiente; mercado de trabalho com automação, desemprego tecnológico
e requalificação; cultura/entretenimento e turismo cultural,
histórico, natural e espacial; participação popular com pesquisas,
demandas e consultas de consequências explicadas; indicadores
compostos transparentes. Determinístico por regras, agregado, sem
API externa; sem destruição de progresso; ~zero jogadores reais
declarado. Offline essencial no teto de 8h; saves preservados (campo
aditivo). Detalhes, evidências e limitações honestas em
`docs/FASE17.md`.

---

## REGISTRO DE FASE — Fase 18 (1.13.0-beta, 14/12/2026)

Tecnologias do futuro e transformação das civilizações, dentro das
decisões deste GDD (sem alterá-las): progressão tecnológica gradual por
pesquisa/investimento/recursos/desenvolvimento científico integrada às
eras/classificação existentes; IA avançada determinística (assistentes
administrativos, planejamento urbano automatizado, gestão econômica
inteligente, automação industrial, administração de colônias,
tendências, previsões econômicas e otimização logística) com
recomendações compreensíveis e motivos, limites/prioridades do jogador,
intervenção humana sempre, histórico e desligar — nunca gastando gemas/
dinheiro real nem retirando controle estratégico; robótica em indústria,
construção, agricultura, transporte, mineração, serviços públicos,
pesquisa e manutenção com produtividade/custos/energia e impacto no
trabalho conectado ao desemprego tecnológico/requalificação da Fase 17;
biotecnologia fictícia e abstrata (agricultura, recuperação ambiental,
medicina, alimentos, habitats e materiais biológicos) sem instruções
reais perigosas; computação avançada com custo energético; energia
futura (fusão, armazenamento avançado, redes inteligentes, orbital e
distribuição automatizada) integrada à economia energética da Fase 14;
transformação industrial com cadeias complexas e conservação de
recursos; transporte avançado respeitando progressão até o interestelar
fictício; transformação visual gradual das cidades com opção clássica;
5 novas eras civilizacionais com identidade própria sem apagar as
anteriores. Determinístico por regras, agregado, sem API externa; sem
destruição de progresso; ~zero jogadores reais declarado. Offline
essencial no teto de 8h; saves preservados (campo aditivo). Detalhes,
evidências e limitações honestas em `docs/FASE18.md`.

---

## REGISTRO DE FASE — Fase 19 (1.14.0-beta, 14/12/2026)

Universo vivo, história dinâmica e simulação civilizacional avançada,
dentro das decisões deste GDD (sem alterá-las) e consolidando as Fases
15–18 sem duplicar sistemas: universo persistente evoluindo na ausência
dentro dos limites offline/infraestrutura; simulação histórica com
registro completo consultável (fundação, ascensão/declínio, revoluções
tecnológicas, cultura, crises, descobertas, expansões, tratados,
megaprojetos) e linha do tempo com filtros/busca; acontecimentos
emergentes da interação entre sistemas com causas identificáveis;
crescimento/estabilidade/declínio por economia, governo, população,
ambiente, tecnologia, diplomacia, recursos e administração, com
recuperação/reconstrução e sem destruição permanente; inteligência
estratégica global com relatórios e oportunidades explicadas;
organizações globais expandidas (assembleias, tratados, projetos
científicos, programas ambientais, acordos comerciais, ajuda
humanitária fictícia, regulamentações, indicadores e votação
anti-manipulação); multiplayer persistente integrado às civilizações
autônomas com segurança, integridade e moderação; centro de informações
do universo com rankings históricos e comparação entre períodos;
personalização (velocidade, quantidade de civilizações, dificuldade,
intensidade/frequência de eventos, complexidade econômica e autonomia
da IA) com limites e integridade competitiva — configurações locais não
alteram o mundo compartilhado nem dão vantagem. Determinístico por
regras, agregado, sem API externa; ~zero jogadores reais declarado.
Offline essencial no teto de 8h; saves preservados (campo aditivo).
Detalhes, evidências e limitações honestas em `docs/FASE19.md` e
auditoria integrada do pacote 15–19 em `docs/AUDITORIA-PACOTE-15-19.md`.

---

## REGISTRO DE FASE — Fase 20 (1.15.0-beta, 14/12/2026)

Expansão cósmica integrada, dentro das decisões deste GDD (sem
alterá-las) e consolidando/reusando o espaço (Fase 13), o cosmos
interestelar (Fase 14) e o universo vivo (Fase 19) sem duplicar
sistemas: universo explorável maior com 8 regiões interestelares
fictícias (aglomerado, nebulosa, corredor, cinturão, jardim,
observatório, mundo oceânico e sistema desconhecido) com
características/oportunidades/limitações e gating por classificação
tecnológica, ciência, energia e infraestrutura com tetos rígidos;
expedições avançadas científica/econômica/diplomática/colonização
com equipes agregadas, custos, duração, tecnologia e risco abstrato
limitado (atraso/custo, nunca perda punitiva); descobertas
astronômicas desbloqueando possibilidades reais e registradas no
histórico; colônias/territórios novos reusando as colônias distantes
existentes, com recursos, ambiente, capacidade populacional,
potencial econômico/científico, logística e manutenção; redes de
transporte interestelar (centros logísticos, estações de conexão,
rotas comerciais/passageiros/recursos, abastecimento e comunicação)
com distância afetando custo/tempo/capacidade/gargalo; cartografia
cósmica (registrar regiões/sistemas, marcar rotas, comparar recursos
e regiões, descobertas históricas, compartilhar com aliados no
servidor com privacidade/opt-in e idempotência); competição por
oportunidades entre civilizações simuladas rotuladas e jogadores com
regulação diplomática/comercial/administrativa (reivindicação,
janela de exploração, mediação, administração compartilhada), sem
conflito injusto nem roubo de progresso; relatórios de exploração;
integração com economia, ciência, energia, logística, população,
diplomacia, colônias, mercado, missões/conquistas, eventos, save,
offline no teto de 8h e multiplayer autoritativo. Determinístico
por regras, agregado, sem API externa; ~zero jogadores reais
declarado; saves preservados (campo e schema aditivos). Detalhes,
evidências e limitações honestas em `docs/FASE20.md`.

## Registro — Fase 21 (1.16.0-beta, 14/12/2026)

Civilizações ultraavançadas e pós-planetárias sobre a classificação
civilizacional (Fase 14), colônias/habitats/cidades orbitais (Fases
13/14), regiões/hubs/rotas (Fase 20), sociedade/cultura (Fase 17),
IA/automação por regras (Fases 8/14/18), governança (Fases 14/19) e
civilizações simuladas (Fases 9/15/19), sem duplicar sistemas: novos
estágios civilizacionais por capacidades reais (múltiplos
planetas/sistemas, redes interestelares, megaconstruções,
infraestrutura cósmica e economia automatizada) com fórmula/tetos
transparentes e desbloqueios reais; sociedade pós-planetária
distribuída (população por nó, habitats artificiais, cidades
orbitais, colônias autônomas, redes de abastecimento, governos
distribuídos e identidades culturais interestelares), com
dependência do planeta de origem caindo conforme capacidades reais;
economia avançada (indústrias automatizadas, produção em habitats,
recursos raros, serviços científicos, infraestrutura energética,
comércio de alta tecnologia, investimentos interestelares,
produtividade/eficiência e conservação sem inflação descontrolada);
IA civilizacional determinística em modelos escolhíveis
(assistiva/administrativa/autônoma limitada) para
governo/economia/infraestrutura/produção/logística/pesquisa/
educação/território, com recomendações explicadas,
limites/tetos/reserva/histórico/desligar — nunca decidindo estratégia
sozinha nem gastando gemas, jogador no controle estratégico;
estruturas sociais interestelares (comunidades, redes culturais,
instituições científicas, educação avançada, representação e
organizações supraterritoriais) com distância/comunicação afetando
relações e administração; cultura/identidade avançadas ao longo do
tempo (tradições, arquitetura, arte, monumentos, festivais,
filosofias e patrimônio), com diferenças reais entre
colônias/sistemas e integração/tensão administrável; administração
de civilizações gigantescas (governos regionais, descentralização,
orçamentos independentes, gestores especializados, indicadores
comparativos, políticas regionais e delegação com limites e
auditoria); desafios avançados (complexidade administrativa,
dependência tecnológica, desigualdade regional, concentração
econômica, segurança de infraestrutura, sustentabilidade e
integração cultural) com indicadores, causas e respostas com
trade-offs, sem punição desproporcional; civilizações simuladas
rotuladas evoluindo nos mesmos estágios sob as mesmas regras, sem
vantagem injusta, com consulta pública; integração total, UI
vertical, servidor autoritativo onde cooperação/ranking/opt-in
exigem, agregados por ciclos, desempenho medido e offline no teto
de 8h. Determinístico por regras, sem API paga; conflitos apenas
abstratos; nada destrói progresso; ~zero jogadores reais declarado;
saves preservados (campo e schema aditivos). Detalhes, evidências e
limitações honestas em `docs/FASE21.md`.

Registro Fase 22 (14/12/2026, 1.17.0-beta): megaconstruções
cósmicas e escala astronômica sobre as Fases 14/20/21 sem duplicar:
8 estruturas fictícias (esfera de coleta energética, enxame de
coletores solares, habitat gigantesco, anel habitacional, rede de
estações, complexo industrial orbital, plataforma de pesquisa,
centro energético estelar) como projetos econômicos/tecnológicos em
etapas com planejamento, requisitos, orçamento, materiais, mão de
obra agregada/automação, tecnologia, tempo, capacidade, manutenção,
energia, benefícios e riscos administrativos limitados, gating por
estágio/classificação/ciência/energia e tetos rígidos;
suspender/retomar/cancelar com regra exibida antes; construção
colaborativa cidades/colônias/jogadores com contribuições
individuais, metas coletivas, financiamento, distribuição de
benefícios proporcional e transparente, participação
administrativa, histórico, servidor autoritativo com
escrow/idempotência/mutex, prestígio não comprável,
expiração/cancelamento com reembolso declarado e cleanup devolvendo
escrow; engenharia estelar fictícia (coleta/distribuição, capacidade,
custos, manutenção, eficiência, perdas, impacto econômico) integrada
à economia energética existente sem energia infinita nem colapso
punitivo; habitats gigantescos administráveis (capacidade, moradia,
alimentos, energia, água, saúde, educação, lazer, administração,
satisfação, economia própria) reusando colônias/habitats sem duplicar
população; redes cósmicas conectando megaconstruções/territórios
(energia/logística/comunicação/transporte/abastecimento/manutenção)
com distância/capacidade/gargalo/custo; economia das
megaconstruções com conservação de estoques e rentabilidade por
estrutura, sem inflação descontrolada; legado/monumentos com registro
de financiadores/construtores/administradores, conquistas/prestígio/
histórico; civilizações simuladas rotuladas progredindo sob as
mesmas regras sem vantagem; integração total, UI vertical,
agregados, desempenho medido e offline no teto de 8h. Ficção
rotulada; conflitos apenas abstratos; nada destrói progresso;
~zero jogadores reais declarado; saves preservados (campo e schema
aditivos). Detalhes, evidências e limitações honestas em
`docs/FASE22.md`.

### Registro Fase 23 (1.18.0-beta, 14/12/2026)

Fenômenos cósmicos e ciência avançada integrados sem duplicar
sistemas: 10 fenômenos fictícios/inspirados como locais exploráveis
(buraco negro, estrela de nêutrons, supernova, nebulosa, sistema
binário, pulsar, ondas gravitacionais, alta energia, magnetar,
quasar) com características, distância, requisitos e gating por
estágio/ciência/energia/equipamento, oportunidades científicas/
econômicas/de exploração e riscos abstratos limitados; 6 centros
científicos avançados com especialização/capacidade/custo/
manutenção/energia/equipes agregadas; pesquisa longa em 8 áreas
(astronomia, física fictícia, materiais, energia, computação,
biologia, engenharia, estudos planetários) em etapas com
benefícios concretos, integrada ao pool de ciência existente;
8 descobertas raras não repetitivas com condições reais da
simulação e efeitos únicos limitados; 5 materiais fictícios de
alta tecnologia (origem/raridade/aplicações/valor/disponibilidade/
extração/processamento) integrados a estoque/mercado/indústria/
megaconstruções com conservação; ciência colaborativa com
civilizações simuladas rotuladas e jogadores reais (divisão de
custos/resultados/propriedade intelectual fictícia/benefícios
transparentes, servidor com escrow/idempotência/mutex, prestígio
não comprável, expiração/cancelamento com reembolso declarado,
cleanup devolvendo escrow); eventos científicos contextuais
espaçados com escolhas/consequências proporcionais; centro de
conhecimento consultável com busca/filtros; integração total com
economia/energia/logística/população/diplomacia/colônias/mercado/
missões/eventos/conquistas/save/offline no teto de 8h/multiplayer;
UI vertical; agregados e desempenho medido. Ficção rotulada;
conflitos apenas abstratos; nada destrói progresso; ~zero
jogadores reais declarado; saves preservados (campo e schema
aditivos). Detalhes, evidências e limitações honestas em
`docs/FASE23.md`.

### Registro Fase 24 (1.19.0-beta, 14/12/2026)

Governança cósmica e ordem universal integradas sem duplicar
sociedade (F11), geopolítica (F12), governança interestelar (F14)
nem organizações globais (F19): 6 tipos de organizações
interestelares (federações, comunidades econômicas, organizações
científicas, alianças comerciais, instituições ambientais e
administrativas) com objetivos/regras próprios, membros/
representantes, identidade e histórico, civilizações simuladas
rotuladas sob as mesmas regras sem vantagem; governança coletiva
com assembleias, representantes, votações, propostas, tratados,
regulamentações e orçamentos coletivos — quórum/prazo/peso
anti-manipulação (conta nova/repetida pesa menos, teto por membro
e de concentração), anti-concentração de poder e votação que nunca
transfere recursos automaticamente sem regra prévia e
consentimento; legislação interestelar em 8 áreas (comércio,
exploração, mineração, colonização, proteção ambiental,
propriedade de infraestrutura, cooperação científica, circulação
de recursos) com proposta/aprovação/vigência/revogação e
consequências econômicas/diplomáticas reais e limitadas explicadas
antes/depois; diplomacia avançada com acordos de longo prazo,
tratados econômicos/científicos, mediação, negociação com
proposta/contraproposta, sanções abstratas limitadas/reversíveis
com teto coordenado, alianças estratégicas e resolução de disputas
sempre diplomática; economia de organizações transparente com
fundos coletivos, investimentos, projetos, infraestrutura,
contribuições e histórico administrativo/financeiro auditável
(servidor com escrow/idempotência/mutex, nada criado do nada,
cleanup devolve escrow); 6 projetos de interesse coletivo com
metas/contribuições/benefícios proporcionais/histórico;
segurança/estabilidade com limites e heurísticas sinalizando
revisão humana sem punição automática injusta, moderação/apelações
e auditoria; histórico diplomático completo; interface vertical
com resumo primeiro e estados honestos offline/sem login;
integração total, agregados, desempenho medido e offline no teto
de 8h. Conflitos apenas abstratos; nada destrói progresso; ~zero
jogadores reais declarado; saves preservados (campo e schema
aditivos). Detalhes, evidências e limitações honestas em
`docs/FASE24.md`; auditoria do pacote 20–24 em
`docs/AUDITORIA-PACOTE-20-24.md`.

### Registro Fase 25 (1.20.0-beta, 14/12/2026)

Escala cósmica como **camada regional/de rede** sobre o existente,
sem terceiro catálogo de estruturas gigantes (decisão do
diagnóstico do Pacote 3, autorizada pelo Joao): progressão
estrutura → rede → região; 9 regiões administráveis só com
presença real e gating tecnológico, foco com trade-offs e
indicadores derivados das fontes reais; energia regional com
produção/consumo/perdas, reservas estratégicas configuráveis,
gargalo nomeado e crise de abastecimento limitada sem colapso;
upgrades por estrutura existente e impacto ambiental regional;
redes de habitats interligados; 6 projetos de rede em etapas com
escrow e regra de cancelamento exibida; comércio entre regiões e
entre jogadores com conservação e taxa declarada; risco
financeiro de projeto caro com confirmação explícita; painel
consolidado F14+F22+rede; servidor autoritativo com
escrow/idempotência e civilizações simuladas rotuladas nos mesmos
tetos; ~zero jogadores reais declarado; saves preservados (campo
e schema aditivos); offline no teto. Registro honesto: a lista
numerada de 282 decisões aprovadas citada no Pacote 3 **não foi
localizada no projeto**; as decisões seguem distribuídas entre
este GDD, documentos de fase e STATUS, sem alteração silenciosa.
Detalhes em `docs/FASE25.md`; diagnóstico em
`docs/DIAGNOSTICO-PACOTE3.md`. Fase 26 não iniciada sem
autorização.

### Registro Fase 26 (1.21.0-beta, 14/12/2026)

Evolução universal e tempo de longuíssimo prazo como **camada
temporal** sobre eras, mundo vivo, história, regiões, recursos e
civilizações existentes, sem segundo jogo: 7 eras universais
condicionadas pelo estado do universo (nunca só por tempo) com
efeitos declarados; estrelas por região com luminosidade/energia/
habitabilidade com piso e adaptação administrável (modelo abstrato,
sem punição destrutiva); grupos galácticos com traços evolutivos;
reservas de recursos finitas com conservação, regeneração,
descobertas com teto, substituição tecnológica, valor e
dependência; civilizações que surgem, declinam, se transformam e
se recuperam com decisões determinísticas e causa identificável,
sem apagar progresso do jogador; linha do tempo universal só com
eventos reais da simulação mais o histórico existente, com filtros
e comparação; velocidade temporal local sem vantagem multiplayer e
sem furar o teto offline; servidor mantém o tempo autoritativo e
projetos cooperativos temporais em escrow/idempotência; ~zero
jogadores reais declarado; saves preservados (campo e schema
aditivos). A lista numerada de 282 decisões aprovadas segue não
localizada no projeto. Detalhes em `docs/FASE26.md`. Fase 27 não
iniciada sem autorização.

### Registro Fase 27 (1.22.0-beta, 15/12/2026)

Inteligência artificial e autonomia total do universo como **camada de
autonomia** sobre civilizações (F15), ecossistemas (F16), assistente
(F8/F18), IA civilizacional (F21), emergentes (F19), diplomacia
(F11/F12/F24) e tempo universal (F26), sem segundo jogo: cada
civilização simulada relevante tem agente com objetivos estratégicos,
prioridades, preferência política, estratégia de expansão, perfil
diplomático, foco tecnológico, estratégia de recursos, adaptação e
memória histórica resumida, com comportamentos diferentes; 9
personalidades configuráveis (expansionista, comercial, científico,
diplomático, conservador, industrial, ambientalista, defensivo,
inovador) que podem mudar ao longo do tempo por acontecimentos/
decisões, com causa registrada; economia autônoma dentro das regras
reais (tesouro/estoques/dívida/comércio/investimento/imposto) sem
gerar recurso artificialmente nem vantagem injusta; diplomacia
autônoma por interesses/histórico/confiança/capacidade/riscos, com
conflitos abstratos e sem destruição/roubo de progresso; ambiente
reagindo à atividade das civilizações com avaliação de longo prazo;
eventos emergentes das interações entre sistemas com causas
identificáveis e consequências coerentes; assistente estratégico que
explica motivos, compara estratégias e nunca decide importante sem
autorização, nunca gasta gemas nem faz transação real; IA por
regras/algoritmos/estatística interna, sem dependência de API
paga/externa (serviço externo avaliado e não integrado, com
finalidade/custo/alternativa/privacidade documentados);
transparência e controle do jogador sobre níveis de autonomia por
domínio; decisões por eventos/prioridades/intervalos/modelos
agregados, sem milhares de agentes contínuos; servidor autoritativo
com projetos cooperativos de autonomia em escrow/idempotência;
~zero jogadores reais declarado e civilizações simuladas rotuladas;
saves preservados (campo e schema aditivos); offline no teto. A lista
numerada de 282 decisões aprovadas segue não localizada no projeto.
Detalhes em `docs/FASE27.md`. Fase 28 não iniciada sem autorização.

### Registro Fase 28 (1.23.0-beta, 15/12/2026)

Economia, sociedade e governança em **escala universal** como camada
sobre mercados (F10/F11), comércio regional (F25),
organizações/legislação (F24), governos regionais (F21),
sociedade/cultura (F17), economia/dívida (F8) e civilizações
autônomas (F15/F27), sem segundo jogo: economia universal integrada
(produção/consumo/comércio/importação/exportação/investimentos/
crédito/dívida/tributação/inflação limitada/escassez/excedentes) com
conservação testada e sem recurso infinito; mercados inter-regionais
com oferta/demanda/preços/volume/logística/taxas/restrições/
dependência/concorrência/oportunidades, distância e infraestrutura
afetando custo/eficiência; integração econômica entre civilizações
(tratados, fornecimento, contratos longos, investimento estrangeiro,
projetos compartilhados, tarifas limitadas, sanções abstratas com
teto coordenado de 15%, mercados integrados, blocos econômicos) com
benefícios e riscos declarados; governança federada em 7 níveis
(local/regional/planetário/interestelar/central/organizações/
instituições universais) com responsabilidades, orçamento e
competências próprias; legislação e políticas públicas em 11 áreas
com efeitos mensuráveis e trade-offs, sem privilégio de crença;
sociedade e desenvolvimento humano em escala maior, com crescimento
econômico **não** garantindo desenvolvimento social automaticamente;
cultura e identidade das civilizações com intercâmbio gerando
cooperação/integração/tensão administrável; estabilidade e crises de
governança como consequência de sistemas/decisões (causas
identificáveis, respostas e recuperação sem destruição de progresso),
não punição aleatória constante; painel de administração universal
com filtros por região/civilização/planeta/sistema/período; servidor
autoritativo com projetos cooperativos universais em
escrow/idempotência; IA determinística por regras, sem API externa
paga, jogador no controle; ~zero jogadores reais declarado e
civilizações simuladas rotuladas nos mesmos tetos; saves preservados
(campo e schema aditivos); offline no teto. A lista numerada de 282
decisões aprovadas segue não localizada no projeto. Detalhes em
`docs/FASE28.md`. Fase 29 não iniciada sem autorização.
