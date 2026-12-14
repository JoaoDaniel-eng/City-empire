# City Empire — Fase 11: sociedade global, metaverso econômico e interação entre jogadores (1.6.0-beta)

> **Regra fundamental.** Nada nesta fase compromete a economia individual, a
> segurança, a privacidade ou o progresso dos jogadores. Nenhuma destruição
> de cidade nem roubo de progresso; votação nunca transfere recursos
> automaticamente; contribuição é voluntária e transparente; eventos globais
> são opcionais e nunca prendem conteúdo essencial; dinheiro real não vira
> vantagem competitiva (Billing nem existe). Custo R$ 0 (Render free + Neon
> free).
>
> **Honestidade de partida (14/12/2026):** o jogo está no ar desde hoje e
> tem ~zero jogadores reais. Todos os sistemas abaixo são reais no servidor
> e testados com contas de teste descartáveis — nenhuma comunidade ativa é
> fingida, nenhum número social é inventado.

---

## 1. Auditoria técnica

Estado na abertura da fase: **1.5.0-beta no ar**
(https://city-empire-6o3n.onrender.com), **194 testes**, schema v6.

| Sistema existente | Onde | Como a Fase 11 reaproveita / o que falta |
|---|---|---|
| Contas (e-mail/convidado), sessões, recuperação, exclusão, exportação LGPD | `server/app.mjs`, `auth.mjs` | Identidade global nasce sobre a conta; perfil novo é tabela própria (`soc_profiles`) com privacidade por campo. `users.public_profile` continua sendo o interruptor-mestre legado. |
| Sync de cidade com revisão, validação anti-fraude e histórico de revisões | `validate.mjs`, `city_revisions` | Toda operação econômica da sociedade debita/credita **a cidade sincronizada validada**, sobe a revisão e registra em `sync_log`/`city_revisions` — mesmo padrão do marketplace e do mundo vivo. Sem cidade sincronizada, não há comércio (nada é criado do nada). |
| Marketplace Fase 5.2 (ofertas de venda `raw`/`goods`, escrow de estoque, taxa 5%, tratado de aliança reduz taxa) | `marketplace_offers/tx` | Continua funcionando intacto. A Fase 11 adiciona o **marketplace internacional** sobre as 6 commodities do mundo vivo, com ordens de compra e venda, contraofertas, disputas e avaliações — sem quebrar ofertas antigas. |
| Alianças Fase 5.2 (1 por jogador: `alliance_members.user_id UNIQUE`), missão coletiva, diplomacia entre alianças | `alliances*`, `diplomacy` | Alianças legadas são preservadas como estão. Organizações internacionais são um sistema novo (`soc_orgs*`) que permite **participar de várias** (econômica, científica, bloco comercial, federação, cultural, ambiental, industrial) com governança própria. Trocar o `UNIQUE` legado exigiria reconstruir a tabela nos dois motores — risco sem benefício. |
| Mensagens entre amigos + filtro anti-golpe + bloqueio/denúncia + mute/suspensão com apelação | `messages`, `ops.mjs`, `punishments`, `reports` | Comunicação da sociedade reaproveita filtro, bloqueio, denúncia e punições. Novos: canais de organização/grupo e comunicados. Tradução: só glossário limitado offline (documentado, sem fingir tradução completa). |
| Mundo vivo Fase 10 (mercado mundial com preços, projetos coletivos, histórico) | `server/world.mjs` | Preço de referência anti-manipulação vem do mercado mundial; eventos globais concluídos registram no histórico do mundo e podem aplicar choque de mercado registrado. Projetos de jogadores/organizações são tabelas próprias (voluntários, com reembolso em expiração). |
| Eventos/rankings/ligas do servidor, fidelidade, códigos promocionais | Fases 3/5.2/7 | Competições internacionais normalizadas são sistema próprio (categorias e fórmula transparentes); ligas e eventos existentes não mudam. Títulos de fidelidade aparecem no perfil. |
| Moderação/admin (denúncias, punições, apelações, auditoria, backup lógico) | `server/app.mjs` `/api/admin/*`, `backup.mjs` | Painel da sociedade no admin (disputas, flags antifraude, contestações de reputação, investigação de transações, configurações de taxas/limites) tudo auditado; backup passa a incluir as tabelas `soc_*`. |
| Idempotência + transação + mutex (padrões do mundo/promo) | `idempotency`, `db.transaction` | Operações econômicas da sociedade são serializadas por mutex em processo + transação única (save + tabelas + idempotência), com chave de idempotência e fingerprint quando o cliente envia. |

Limitações de partida honestas: instância única free (mutex em processo,
sem lock distribuído); sem IP armazenado (heurísticas antifraude usam
sinais de conta/transação, nunca punição automática); sem upload de imagem
(avatar é emoji+cor de lista segura); ~zero jogadores reais, portanto
reputação/competição/mercado nascem vazios e isso é exibido como está.

## 2. Arquitetura multiplayer (sociedade)

**Decisão central: módulo autoritativo novo `server/society.mjs`**, no mesmo
padrão do `server/world.mjs`, sem reconstruir o `app.mjs`:

- `createSocietyService(db, { world, filterExtraTerms })` expõe
  `handle({ method, path, url, body, user }) → { status, body } | null`
  (rotas `/api/society/*` e `/api/admin/society/*`) e `cleanupUser(userId)`
  (chamado na exclusão de conta para encerrar escrows sem prender recursos
  de terceiros). O `app.mjs` apenas delega, antes do bloco admin legado.
- **Migração v7 apenas aditiva**: tabelas `soc_*` novas + índices; nada é
  apagado ou alterado nas tabelas existentes. Rollback = voltar o código
  anterior (tabelas novas são ignoradas). Backup lógico inclui `soc_*` na
  ordem pai→filho; restauração testada.
- **Economia**: recursos só se movem entre cidades sincronizadas validadas
  ou escrows registrados em tabela (ordens, contratos, projetos). Taxas são
  sumidouro transparente (não vão para nenhum jogador). Nenhuma operação
  cria moeda/estoque: recompensas de competição/evento são títulos/
  cosméticos/reputação; investimento paga do caixa do investido.
- **Concorrência**: mutex da sociedade serializa mutações; dentro dele,
  `db.transaction` única. Simultaneidade testada (compra dupla, entrega
  dupla, contribuição dupla com mesma chave).
- **Preço de referência**: lido do mundo vivo (cache curto) **antes** do
  mutex; efeitos no mundo (histórico/choque de evento global) são aplicados
  **depois** do commit, fora da transação da sociedade, para nunca aninhar
  transações nem travar os dois locks.
- **Expiração preguiçosa**: contratos, ordens, tratados, propostas,
  projetos, investimentos e competições vencidos são encerrados na leitura/
  operação seguinte (sem loop contínuo), com reembolso/penalidade conforme
  regra prévia exibida.
- **Privacidade**: cada campo do perfil tem nível
  `publico | amigos | privado` (padrão conservador: bio/região/histórico =
  amigos; estatísticas/cidades/conquistas/organizações/reputação =
  público, sempre sujeitos ao interruptor-mestre `public_profile` e a
  bloqueio). A API filtra no servidor; cliente nunca recebe campo oculto.
- **Antifraude sem injustiça**: limites e faixas de preço bloqueiam abuso
  óbvio; heurísticas (wash trading, contas relacionadas, rajada de
  operações) geram **flags para revisão humana**, nunca punição automática.
- **Cliente**: aba **🌐 Sociedade** no painel Online (resumo primeiro,
  mobile), usando o cliente genérico `onlineClient.api`. Offline, a aba
  mostra indisponibilidade clara — sociedade é online por natureza e nada
  é simulado localmente.

## 3. Sistemas sociais implementados

- **Identidade global**: perfil com nome de exibição, avatar por lista segura
  (emoji + cor, sem upload), título, biografia filtrada, país/região e
  especialização opcionais, título de fidelidade, estatísticas, conquistas,
  cidades, organizações, reputação e histórico de participação. Privacidade
  por campo (`publico | amigos | privado`), padrão conservador (bio/região/
  histórico = amigos), interruptor-mestre `public_profile` e bloqueio sempre
  respeitados no servidor.
- **Organizações internacionais** (7 tipos: econômica, científica, bloco
  comercial, federação, cultural, ambiental, industrial): identidade segura,
  objetivos, regulamento, visibilidade aberta/por pedido/só convite,
  hierarquia líder/oficial/membro com permissões, convites/pedidos, histórico,
  pontuação e canal de comunicação próprio. Um jogador participa de até 5
  (configurável). A aliança legada (1 por jogador) continua existindo em
  paralelo, sem migração destrutiva.
- **Governança coletiva**: propostas de prioridade, projeto, regra,
  responsabilidade e eleição; quórum percentual, prazo, votos
  sim/não/abstenção ou por candidato, resultado registrado com placar,
  eleição troca a liderança, proposta de projeto aprovada cria o projeto
  coletivo. **Votação nunca transfere recursos** — o resultado diz isso
  explicitamente e há teste garantindo saldo intacto.
- **Comunicação**: canais de organização (automáticos) e grupos criados por
  jogadores, comunicados só para oficiais, convites, filtro de conteúdo/
  golpe, bloqueio, denúncia para moderação, limite anti-spam (60/min) e
  silenciamento respeitado. Mensagens privadas legadas entre amigos seguem
  funcionando. Tradução: glossário offline limitado PT/EN/ES com resposta
  declarando que não é tradução completa (sem serviço externo/custo).
- **Novos jogadores**: tutorial multiplayer de 6 passos marcado por ações
  reais, organizações recomendadas por critérios transparentes (membros +
  pontuação, critério exibido), mentoria voluntária (mentor com reputação
  ≥ 60, até 3 mentorados, sem transferência de recursos), projeto
  introdutório semeado ("Farol da Sociedade Global") e limites menores para
  contas novas explicados na API/UI.

## 4. Economia compartilhada

Toda movimentação sai de cidades sincronizadas e validadas ou de escrows em
tabela; taxas são sumidouro transparente; **nada é criado do nada**.
Recompensas sociais são título/cosmético/reputação/influência. Limites por
transação e diários (conta nova: 20.000/50.000; veterana: 500.000/2.000.000,
configuráveis no admin), registro completo de transferências para auditoria
e investigação.

## 5. Marketplace internacional

Ordens de **venda e compra** nas 6 commodities do mundo vivo, escrow dos
dois lados (venda reserva estoque; compra reserva moedas), faixa de preço
0,5×–2,0× a referência do mercado mundial (anti-manipulação), preenchimento
parcial, cancelamento/expiração com devolução do escrow, **contraofertas**
(aceite executa ao preço negociado ajustando o escrow), taxa de 5% (metade
com tratado comercial), histórico, avaliações ligadas a transação real e
**disputas** com motivo/evidência, prazo de 7 dias e resolução admin
(reembolso limitado ao que existe: vendedor devolve o líquido, comprador
devolve o estoque em mãos; reputação do vendedor −5) ou rejeição.

## 6. Organizações e governança

Ver §3. Líder não sai sem transferir/eleger (líder sozinho dissolve);
promoção/rebaixamento/expulsão/transferência com regras de papel; suspensão
admin auditada; histórico de governança registrado na organização.

## 7. Projetos internacionais coletivos

Projetos de jogador, organização ou sistema, 9 tipos, metas em moedas e/ou
recurso, etapas e progresso percentual, título de recompensa, regra de
reembolso exibida antes de contribuir. Contribuição voluntária, transparente
e idempotente (chave + impressão digital); pacto científico soma +5% ao
progresso contado; expiração sem concluir = **reembolso integral** de moedas
e estoque com notificação.

## 8. Diplomacia entre jogadores

Tratados comercial, cooperação, científico, aliança e parceria, com
condições, duração de 1–365 dias, proposta/contraproposta/aceite/recusa/
encerramento e expiração automática. Efeitos reais e limitados: comercial
reduz pela metade as taxas de marketplace/contrato entre signatários;
científico soma +5% ao progresso contado em projetos; os demais geram
influência/registro. Ranking de influência com fórmula transparente
(tratados×20 + organizações×10 + contribuições/1000 até 50 + reputação/2);
influência não é comprável. Sem destruição nem roubo.

## 9. Competições internacionais

9 categorias (economia, qualidade de vida/IDH, ciência, sustentabilidade,
infraestrutura, logística, cultura, projetos coletivos, desafio sazonal) em
temporadas de 14 dias semeadas automaticamente. Pontuação **normalizada**
pela idade da conta e nível da cidade (fórmula exibida na API/UI) para
reduzir vantagem de veterano; recompensa é título cosmético + reputação,
sem moedas. Participação opcional; nada essencial é bloqueado.

## 10. Reputação protegida

Base 50 + eventos de fatos do servidor (contratos cumpridos/quebrados,
projetos, disputas, investimentos, competições, mentoria, eventos globais)
− 10 por infração confirmada nos últimos 90 dias, limitada a 0–100.
Avaliações só de transação real concluída, uma por parte, com peso limitado
por idade da conta, repetição do par e valor (anti-ataque coordenado).
Contestação com revisão admin; aceite reverte por evento compensatório,
mantendo o histórico.

## 11. Contratos e investimentos

Contratos: comprador propõe, vendedor aceita e o total entra em escrow;
entrega imediata ou em 1–10 etapas liberando o escrow proporcional menos
taxa de 2% (metade com tratado); cumprimento devolve o resto do escrow e
dá reputação aos dois; quebra/expiração devolve o escrow ao comprador e
aplica multa pré-acordada (0–25%, só do saldo existente) + reputação −8.
Investimentos: proposta/aceite/liquidação com risco explícito e **sem
garantia de retorno**; pagamento sai do caixa do investido conforme o
crescimento da economia dele (limitado a ±50%); pagamento parcial é
registrado como inadimplência.

## 12. Eventos globais compartilhados

5 modelos rotativos semeados semanalmente (ambiental, científico, feira,
espacial, festival) conectados ao mundo vivo, metas coletivas de moedas e
contribuintes, contribuição opcional e idempotente. Ao concluir, o efeito é
aplicado ao mundo persistente (choque de oferta/demanda limitado) e
registrado no histórico mundial. Participar nunca é obrigatório e nenhum
conteúdo essencial depende disso.

## 13. Segurança, antifraude e moderação

Limites de transação, faixas de preço, tetos de ordens/contratos/
organizações abertas, registro de transferências, monitoramento de inflação
(média do marketplace em 7 dias × referência mundial; sem negociações =
"sem dados", nada estimado) e heurísticas que **sinalizam para revisão
humana sem punir automaticamente**: wash trading (≥4 negociações nos dois
sentidos do mesmo par/24h), contas relacionadas (criadas a <10 min, guest,
negociação ≥5.000), rajada de operações e avaliações repetidas. Painel admin
da sociedade: contagens, inflação, disputas, sinais, contestações,
organizações (suspender/reativar), investigação de transações por usuário e
configurações — tudo auditado. Exclusão de conta cancela ordens, quebra
contratos devolvendo escrow à contraparte, cancela propostas e transfere
lideranças, sem apagar o histórico econômico alheio.

## 14. Testes

Suíte completa **217/217** (`npm test`), incluindo 23 testes novos da Fase 11
(`tests/phase11.test.mjs`): perfil/privacidade/filtro; organizações múltiplas/
pedidos/convites/papéis; governança com quórum/eleição/sem transferência;
marketplace com escrow/faixa de preço/parcial/taxa/contraoferta/simultaneidade
(só um compra); avaliação só de transação real e disputa com reembolso admin;
contratos em etapas/quebra/multa; investimento com risco; tratado com taxa
pela metade; projetos idempotentes/expiração com reembolso integral;
competições normalizadas; canais/comunicados/denúncia; eventos globais
registrados no mundo; mentoria/tutorial; antifraude (limite de conta nova,
wash trading sinalizado sem punição); admin 403 para jogador; backup com as
novas tabelas e restauração; carga de 20 contribuições simultâneas com soma
exata; exclusão de conta devolvendo escrow; migração v7 e fluxo completo em
Postgres (pg-mem). Screenshots mobile em `screenshots/fase11-*.png`, sem
erros de console.

## 15. Desempenho e escalabilidade honesta

- 20 contribuições simultâneas: soma exata de 2.000 em ~90–110 ms locais.
- Arquivo único do jogo: ~680 KB; aba Sociedade carrega 11 endpoints em
  paralelo, resumo primeiro.
- Índices nas tabelas da sociedade por usuário/status/prazo; expiração
  preguiçosa evita loop contínuo; mutex único serializa mutações (instância
  free única — multi-instância detecta conflito de revisão no mundo, mas a
  sociedade ainda não tem lock distribuído).
- Gatilhos de escala: jogadores reais ativos diários e volume de transações
  que justifiquem sair do free; nada de infraestrutura maior sem demanda.

## 16. Limitações honestas

- Hoje há ~zero jogadores reais: sistemas reais e testados com contas
  descartáveis, **sem comunidade ativa fingida**; mercado/organizações/
  competições começam vazios e a UI diz isso.
- Tradução é glossário limitado, não tradução completa.
- Aliança legada continua 1 por jogador, separada das organizações.
- Efeitos diplomáticos limitados a taxa/progresso/influência; recompensas de
  competição/evento são cosméticas; investimento limitado a ±50% e ao caixa
  do investido; reembolso de disputa limitado a saldos/estoque existentes.
- Heurísticas sinalizam, não provam fraude; sem IP armazenado.
- Avatar é emoji/cor de lista segura; sem upload de imagem.
- Economia social exige conta + cidade sincronizada; offline a aba mostra
  indisponibilidade clara, nada simulado localmente.
- Preparação (Fase 10) segue sem efeito mecânico na cidade do jogador.

## 17. Pendências

Playtest do Joao e teste em aparelho Android real (balanceamento segue por
simulação/testes automatizados); divulgação para existirem jogadores reais;
Google Play/AAB (sem Android SDK aqui), Billing/AdMob, OAuth/SMTP/push;
tradução EN/ES dos painéis dinâmicos; decisões de marca/domínio e custos
futuros são do Joao (confirmar preços no painel oficial, sem valores
inventados).

## 18. Documentação atualizada

`docs/FASE11.md` (este), `docs/STATUS.md`, `CHANGELOG.md`, `README.md`,
`docs/ROADMAP.md`, `docs/API.md`. Versão **1.6.0-beta**, schema **v7**
(migração aditiva: 30 tabelas `soc_*` novas, nenhuma tabela antiga alterada
de forma destrutiva; backup inclui as novas tabelas e restaura).

## 19. Publicação

Snapshot-push para `JoaoDaniel-eng/City-empire` (main), deploy automático no
Render free (Virgínia) + Neon free, custo R$ 0, com verificação em produção
(/health 1.6.0-beta schema v7, jogo, /sobre, /api/world e fluxo social real
com 2 contas descartáveis, limpas depois sem reescrever o histórico do
mundo). Detalhes e resultado no relatório de entrega da fase.

## 20. Roadmap da próxima fase

Recomendado, nesta ordem: (1) playtest do Joao + aparelho Android real;
(2) divulgação inicial com o kit de marketing para existirem jogadores de
verdade na sociedade; (3) só com jogadores reais, decidir Google Play/AAB,
marca/domínio e escala paga. Fase 12 sugerida apenas após esse retorno:
balanceamento com dados reais, tradução completa dos painéis e, se houver
comunidade, eventos sazonais operados e ligas sociais — sem prometer
multiplayer em tempo real nem monetização antes das bases oficiais.
