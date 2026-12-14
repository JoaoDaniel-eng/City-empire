# City Empire — Histórico de alterações

## 1.1.1-beta — Fase 6, operação contínua (13/12/2026, não publicada)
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
- 109 testes automatizados. Sem deploy: nada disso está em produção.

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
