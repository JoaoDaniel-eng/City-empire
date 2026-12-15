# City Empire — Roadmap de evolução (Fase 6)

Prioridades ordenadas por impacto e dependência. Nada aqui é promessa de
data: cada item entra quando o anterior estiver estável e medido.
Estado em 15/12/2026: **1.26.0-beta — gráficos novos aprovados pelo Joao**
(só camada visual, `docs/GRAFICOS.md`), sobre a 1.25.0-beta publicada
(pontos fracos adiados: entrada guiada do jogador novo, servidor dormindo
mitigado sem gastar, métricas locais, EN/ES da entrada e pacotes de
playtest/lançamento/Android/retenção — `docs/PONTOS-FRACOS.md`). Base: Render free + Neon, PWA instalável,
landing /sobre, promo/fidelidade/métricas, assistente do prefeito da
Fase 8, civilizações/eras da Fase 9, universo persistente autoritativo
da Fase 10, sociedade global da Fase 11, geopolítica da Fase 12 e, na
Fase 13, exploração espacial/colônias/civilização interplanetária e, na
Fase 14, megaconstruções cósmicas/engenharia planetária/civilização
interestelar, na Fase 15, civilizações autônomas e IA avançada por
regras, na Fase 16, ecossistemas complexos/biodiversidade/equilíbrio
ambiental, na Fase 17, sociedade avançada/cultura/desenvolvimento
humano, na Fase 18, tecnologias do futuro/transformação das
civilizações e, na Fase 19, universo vivo/história dinâmica/simulação
civilizacional avançada, na Fase 20, expansão cósmica integrada
(8 regiões interestelares, expedições avançadas, descobertas,
territórios, rede de transporte, cartografia opt-in e competição
regulada — `docs/FASE20.md`) e, na Fase 21, civilizações
ultraavançadas e pós-planetárias (estágios por capacidades reais,
sociedade distribuída, economia automatizada, IA civilizacional com
limites, cultura interestelar, governos regionais, desafios
avançados e projetos conjuntos no servidor — `docs/FASE21.md`) e,
na Fase 22, megaconstruções cósmicas e escala astronômica (8
estruturas em etapas com construção colaborativa, engenharia
estelar, habitats gigantescos, redes cósmicas, economia por
estrutura e legado monumental — `docs/FASE22.md`) e, na Fase 23,
fenômenos cósmicos e ciência avançada (10 fenômenos exploráveis,
centros científicos especializados, pesquisa longa em etapas,
descobertas raras, materiais de alta tecnologia com conservação,
ciência colaborativa com divisão de resultados/IP e centro de
conhecimento — `docs/FASE23.md`) e, na Fase 24, governança cósmica
e ordem universal (6 tipos de organizações interestelares,
assembleias com peso anti-manipulação e votação sem transferência
automática, 8 leis com consequências reais, diplomacia com sanções
limitadas/reversíveis e mediação, fundos com ledger auditável,
projetos coletivos em escrow, segurança sem punição automática e
histórico diplomático — `docs/FASE24.md`) e, na Fase 25, escala
cósmica como camada regional/de rede sobre F14/F22 (9 regiões
administráveis com presença real, energia regional com reservas
estratégicas e gargalos, upgrades/impacto das estruturas
existentes, redes de habitats, 6 projetos de rede em etapas,
comércio inter-regional com conservação, risco financeiro e painel
consolidado F14+F22+rede; servidor com escrow/idempotência —
`docs/FASE25.md`) e, na Fase 26, evolução universal e tempo de
longuíssimo prazo (7 eras universais pelo estado do universo,
estrelas/galáxias com adaptação, reservas com conservação,
civilizações que surgem/declinam/se transformam/se recuperam,
linha do tempo universal e velocidade temporal local sem vantagem
multiplayer; servidor com projetos temporais em escrow —
`docs/FASE26.md`) e, na Fase 27, inteligência artificial e autonomia
total do universo (agentes por civilização simulada com objetivos/
prioridades/memória, 9 personalidades que mudam com causa, economia e
diplomacia autônomas nas regras reais com conservação, ambiente
reagindo, emergentes com causa, assistente estratégico que explica
sem decidir, controles de autonomia por domínio, IA por regras sem
API externa; servidor com projetos de autonomia em escrow —
`docs/FASE27.md`) e, na Fase 28, economia/sociedade/governança em
escala universal (mercados inter-regionais com conservação,
integração econômica entre civilizações, governança federada em 7
níveis, políticas públicas com trade-offs, desenvolvimento humano
que não segue automaticamente a economia, cultura/intercâmbio e
crises de governança com causa/recuperação; servidor com projetos
universais em escrow — `docs/FASE28.md`) e, na Fase 29, consolidação/
integração/otimização de todos os sistemas (auditoria com
classificação honesta, reparo não-destrutivo, compactação de
históricos, simulação adaptativa, diagnóstico interno admin,
gzip/ETag — `docs/FASE29.md`); ainda sem AAB, conta Play ou jogadores
reais. Pacotes sequenciais 15–19, 20–24 e 25–29 (Pacote 3)
**concluídos**; auditorias integradas em
`docs/AUDITORIA-PACOTE-15-19.md`, `docs/AUDITORIA-PACOTE-20-24.md` e
`docs/AUDITORIA-PACOTE-25-29.md`. Fase 30 não iniciada sem
autorização.
Roadmap comercial: `docs/FASE7.md`.

## Agora (destravar o lançamento)

1. ~~Publicar a 1.25.0-beta~~ — **feito em 15/12/2026** e verificado em
   produção (/health 1.25.0-beta, schema v25, Postgres).
2. **Playtest do Joao** — roteiro de 15 min em `docs/PLAYTEST.md` + teste
   em aparelhos Android reais (ritmo de moedas, toque, desempenho em
   celular de entrada).
3. **Aprender com jogadores reais** — divulgação inicial honesta em levas
   (`docs/LANCAMENTO.md` + kit em `marketing/`), acompanhar métricas de
   negócio no admin antes de qualquer expansão paga. Sono do servidor
   gratuito aceito pelo Joao por enquanto (15/12/2026, normal no grátis;
   mitigação simples já no ar, sem urgência de plano pago).
4. **Google Play** — conta de desenvolvedor, AAB assinado via Capacitor,
   testes internos → fechados → abertos → lançamento gradual
   (`docs/ANDROID.md`, `docs/GOOGLE-PLAY.md`).

## Curto prazo (estabilidade e qualidade de vida)

- Monitoramento externo de disponibilidade e alertas fora do painel.
- E-mail de recuperação (SMTP) e, se fizer sentido, login com Google.
- Traduzir textos novos (Fases 5–8) para EN/ES (corpo do painel do assistente incluído).
- Playtest do assistente/automação da Fase 8 e ajuste de pesos/limiares com retorno real.
- Playtest do ritmo de eras/ciência/megaprojetos da Fase 9 e da clareza do Painel Global.
- Playtest do ritmo do mundo vivo da Fase 10 (calendário 1 dia = 1h real,
  preços do mercado mundial, recompensas de projetos coletivos).
- Seletor completo de atribuição de gestores; cobertura de serviços por
  região exibida serviço a serviço.
- Exportar/importar save pelo jogador; armazenar/desfazer construção;
  limite de construtores.

## Médio prazo (conteúdo e sistemas)

- Módulos 5.3–5.7: finanças avançadas (crédito/dívida), editor completo
  de mapas com compartilhamento moderado, escalabilidade.
- Espaço (pós-Fase 13, planejado declarado): colônia compartilhada
  jogável no mapa estelar local e rotas comerciais automáticas entre
  impérios (hoje: projeto conjunto com fatias/prestígio + ofertas diretas
  com escrow).
- ~~Geopolítica profunda (módulo 5.4)~~ — entregue na Fase 12
  (territórios fictícios, influência, defesa/segurança, disputas e
  conflitos abstratos com teto coordenado, pactos, assembleia, crises,
  política externa, corrida tecnológica); falta comunidade real.
- ~~Cooperação diplomática entre jogadores reais~~ — entregue na Fase 11
  (tratados, contratos, marketplace internacional, organizações); falta
  comunidade real para operar e balancear com dados.
- Catálogo rumo a 60+ edifícios; regiões costeira, montanhosa e turística.
- Ruas editáveis e veículos animados; políticas municipais completas;
  prestígio/endgame.
- Monetização justa (Billing) e anúncios recompensados **somente** com
  economia validada por jogadores reais — nunca simulados.

## Longo prazo (expansões)

- Multiplayer mais profundo (cooperação, competições entre alianças),
  múltiplas civilizações, editor de cenários da comunidade.
- Infraestrutura: escalar instâncias/filas/cache apenas com demanda
  medida; custo sempre atrás da receita/uso real.

## Governança

- Toda mudança relevante atualiza: `CHANGELOG.md`, `docs/STATUS.md`,
  API/segurança/operação quando aplicável e este roadmap.
- Experimentos A/B registrados com hipótese, métrica, resultado e
  decisão; nunca para induzir gasto.
- Sugestões da comunidade passam por triagem (categoria + relevância por
  votos) e avaliação técnica/design — nenhuma entra automaticamente.
- Revisão mensal: custos, alertas, telemetria, satisfação e prioridades.
