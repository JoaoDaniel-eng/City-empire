# City Empire — Fase 12: geopolítica, defesa, conflitos e segurança internacional (1.7.0-beta)

> **Regra fundamental.** Conflitos são estratégicos, de gestão e abstratos —
> nunca combate militar em tempo real, sem combate gráfico, sem destruir
> cidades e sem apagar/roubar progresso de jogador. Toda disputa tem
> resolução diplomática (negociação, mediação, arbitragem ou administração
> compartilhada). Defesa é gestão e proteção do império. Segurança interna
> respeita direitos e tem consequências sociais/econômicas coerentes (sem
> glorificar repressão). Inteligência estratégica usa só dados públicos e
> agregados do mundo — nunca dados privados de outros jogadores. Custo
> R$ 0 (Render free + Neon free).
>
> **Honestidade de partida (14/12/2026):** o jogo está no ar desde hoje e
> tem ~zero jogadores reais. Os sistemas abaixo são reais no servidor e
> testados com contas de teste descartáveis e com as 6 civilizações
> simuladas da Fase 10 (sempre rotuladas como simuladas) — nenhuma
> atividade geopolítica é fingida.

---

## 1. Auditoria técnica

Estado na abertura da fase: **1.6.0-beta no ar**
(https://city-empire-6o3n.onrender.com), **217 testes**, schema v7.

| Sistema existente | Onde | Como a Fase 12 reaproveita / o que falta |
|---|---|---|
| Mundo vivo persistente: 6 civilizações simuladas com economia/tecnologia/cultura/IDH/era, 18 cidades, mercado mundial de 6 commodities, relações NPC–NPC, eventos, histórico, projetos coletivos, preparo p/ catástrofes (`world_player.preparedness`, índice 0–100 **sem efeito mecânico** até aqui) | `server/world.mjs`, tabelas `world_*` | As civilizações simuladas são os atores geopolíticos NPC (mesmos ids/nomes/blocos); preços e crises vêm do mercado mundial; o **preparo ganha efeito mecânico real** nesta fase como componente da proteção (reduz impacto de sanções/disputas dentro de teto justo). |
| Sociedade global: perfil com privacidade, organizações/governança, marketplace internacional com escrow e taxa, contratos, tratados com efeito, reputação, antifraude, moderação | `server/society.mjs`, tabelas `soc_*` | Pactos geopolíticos estendem tratados/organizações sem duplicar (camada estratégica própria); a **sanção/embargo afeta mecanicamente a taxa de exportação** no marketplace internacional (sumidouro transparente, teto coordenado); reputação e idade da conta pesam no voto da assembleia global. |
| Civilizações/eras/cultura/ciência/diplomacia locais (offline) | `src/core/world.js`, Painel Global | A corrida tecnológica do servidor complementa a ciência local; o painel Geopolítica vive na aba Online (servidor), sem quebrar o Painel Global offline. |
| Contas, sync validado, idempotência, auditoria, backup lógico, punições com apelação | `server/app.mjs`, `db.mjs`, `backup.mjs`, `ops.mjs` | Investimentos em defesa/segurança/tecnologia e ajuda internacional debitam a **cidade sincronizada validada**; apelações geopolíticas seguem o padrão de recurso com decisão auditada; backup inclui as tabelas `geo_*`. |
| Influência da Fase 11 (ranking transparente, não comprável) | `society.mjs` (`/api/society/influence`) | A Fase 12 cria o **índice de influência internacional multifatorial** (9 fatores normalizados) como camada própria; o ranking social anterior não muda. |

Limitações de partida honestas: instância única free (mutex em processo,
sem lock distribuído); territórios estratégicos são regiões fictícias
abstratas (não são o mapa das cidades dos jogadores — ninguém perde
cidade); civilizações NPC respondem por regras determinísticas
transparentes, não por IA externa; ~zero jogadores reais, portanto
disputas/conflitos entre jogadores nascem vazios e isso é exibido.

## 2. Arquitetura geopolítica

**Decisão central: módulo autoritativo novo `server/geopolitics.mjs`**, no
mesmo padrão de `world.mjs`/`society.mjs`, sem reconstruir o `app.mjs`:

- `createGeopoliticsService(db, { world, society })` expõe
  `handle({ method, path, url, body, user }) → { status, body } | null`
  (rotas `/api/geopolitics/*`, mapa público em `/api/geopolitics/map`, e
  `/api/admin/geopolitics/*`) e `cleanupUser(userId)` (exclusão de conta
  encerra conflitos/pactos/disputas e libera claims sem prender recursos
  de terceiros). O `app.mjs` apenas delega.
- **Migração v8 apenas aditiva**: tabelas `geo_*` novas + índices; nada é
  apagado ou alterado. Rollback = voltar o código anterior. Backup lógico
  inclui `geo_*` na ordem pai→filho; restauração testada.
- **Economia**: moedas/recursos só se movem de cidades sincronizadas
  validadas (investimento, ajuda) ou entre elas (ajuda a jogador); taxas
  e sanções são sumidouro transparente. Nenhuma operação cria moeda ou
  estoque. Recompensas geopolíticas são influência/prestígio/patentes
  fictícias, nunca moeda do nada.
- **Concorrência**: mutex próprio serializa mutações + transação única +
  chave de idempotência com fingerprint quando o cliente envia (mesmo
  padrão da sociedade).
- **Territórios**: 8 regiões estratégicas fictícias orientadas a dados
  (`GEO_TERRITORIES`: geografia, recurso, rota, bloco, centro diplomático,
  posição x/y para o mapa estilizado). Influência por território é
  percentual abstrato em `geo_territory_claims`, semeado preguiçosamente
  com as civilizações simuladas. Reivindicar nunca toma cidade de
  jogador — no máximo redistribui percentual de influência/acesso.
- **Proteção e tetos (justiça multiplayer)**: impacto de conflito =
  intensidade × 4% sobre exportações, reduzido pela proteção do alvo
  (defesa, segurança interna e preparo da Fase 10; redução máxima de
  60%) e com **teto coordenado de 15% por alvo** somando todos os
  atacantes — ataque coordenado não escala além disso. Defesa/mediação
  são eficazes de verdade; cessação reverte o efeito.
- **Consequências verificáveis**: toda decisão importante retorna efeitos
  estimados e explicação, e grava em `geo_history` + auditoria; o painel
  mostra o histórico diplomático e os efeitos realizados.

## 3. Mapa político

8 territórios estratégicos fictícios com características econômicas,
geográficas e políticas, fronteiras abstratas (percentuais de influência),
blocos econômicos (comercial/tecnológica/verde, herdados das
civilizações), rotas comerciais, recursos estratégicos e centros
diplomáticos. Mapa estilizado em SVG na orientação vertical, cor pelo
maior detentor, legenda e lista detalhada. `GET /api/geopolitics/map` é
público e não contém dado pessoal.

## 4. Sistema de influência

Índice multifatorial normalizado (escala logarítmica onde há tamanho
absoluto, para não depender só da economia): economia, ciência,
indústria, diplomacia, cultura, infraestrutura, estabilidade, cooperação
e prestígio, com pesos expostos na API (`influenceFormula`) e no painel.
Civilizações simuladas entram rotuladas; impérios de jogadores só aparecem
no ranking com **opt-in explícito** (o próprio jogador sempre vê o seu).

## 5. Defesa estratégica

Gestão, não combate: investimento em defesa (orçamento com retorno
decrescente e teto), infraestrutura de proteção, centros de comando,
segurança de fronteiras, proteção de infraestrutura crítica e
monitoramento de ameaças são representados pelo nível de defesa +
preparo (Fase 10) + pactos de defesa ativos, compondo o **percentual de
proteção** que reduz impacto de sanções/disputas e protege rotas.
Defesa excessiva tem custo social exibido (qualidade de vida/orçamento) —
trade-off, não caminho único. Preparação para emergências é o preparo da
Fase 10, agora com efeito mecânico dentro de limites justos.

## 6. Segurança interna

Investimento em segurança interna (polícia, proteção civil, investigação,
segurança digital, proteção de infraestrutura, prevenção de fraudes,
estabilidade social e gestão de crises) como nível com retorno
decrescente: aumenta proteção e confiança, mas nível excessivo reduz
liberdades/qualidade de vida no indicador exibido. É política pública com
consequências, sem sistema punitivo contra jogador e sem glorificar
repressão.

## 7. Disputas territoriais

Reivindicação sobre região estratégica abre disputa contra o maior
detentor (civilização simulada ou jogador). Resoluções sempre
diplomáticas: **negociação** (proposta de percentual; civilização responde
deterministicamente por influência/relação), **aceitar/recusar** pelo
respondente jogador, **mediação** (terceiro propõe divisão), **arbitragem**
(decisão determinística por influência e participação atual) e
**administração compartilhada** (divisão da parte disputada). Resultado
afeta influência/acesso a recurso/rota; nunca elimina cidade nem apaga
progresso.

## 8. Conflitos internacionais

Tensões, embargos, sanções, bloqueios comerciais abstratos e pressões
políticas como decisões estratégicas com intensidade 1–3, duração,
cooldown entre o mesmo par e limite de conflitos ativos por iniciador.
Consequência mecânica: sobretaxa de exportação do alvo no marketplace
internacional (sumidouro transparente), reduzida pela proteção e limitada
pelo teto coordenado. Escalada/descalada por decisões; **mediação** por
terceiro e **cessação de hostilidades** revertem o efeito. Sem combate
gráfico, sem destruição permanente.

## 9. Inteligência estratégica

Relatórios gerados só de dados públicos/agregados: riscos (conflitos
ativos, crises, instabilidade), alertas diplomáticos, previsões
econômicas a partir dos mercados do mundo vivo, análise de rotas
(territórios/rotas sob disputa) e avaliação de ameaças — sempre com
explicação e **incerteza rotulada**. Nenhum dado privado de outro jogador
(e-mail, moedas, estoque) é exposto.

## 10. Alianças e pactos

Pactos estratégicos (defesa, comércio, ciência, infraestrutura
compartilhada, ajuda emergencial, mediação) com proposta/aceite/recusa/
saída, duração e responsabilidades exibidas, integrados às
organizações/tratados da Fase 11 sem duplicar: tratados sociais continuam
valendo; pactos são a camada geopolítica (pacto de defesa ativo aumenta a
proteção, limitado). Civilizações simuladas aceitam/recusam por regras
transparentes.

## 11. Organizações internacionais

Assembleia global (civilizações simuladas + jogadores): resoluções com
quórum, votação com **peso anti-manipulação** (conta nova pesa menos, um
voto por conta, peso exibido), votos determinísticos das civilizações no
encerramento, resultado registrado e indicador de estabilidade global.
Resolução aprovada nunca transfere recursos automaticamente.

## 12. Crises globais

Crises internacionais (energia, escassez, financeira, instabilidade
política, ambiental, interrupção comercial, humanitária fictícia
abstrata, tensões) com severidade, região, meta de recuperação e prazo,
conectadas ao mundo vivo; consequência diferenciada e negociação de
soluções via ajuda internacional e assembleia. Uma crise inicial é
semeada de forma transparente; administração pode criar novas.

## 13. Ajuda internacional

Ajuda financeira voluntária, transferência de recursos autorizada,
reconstrução, assistência tecnológica/logística/científica e fundos
internacionais (contribuição a crise/fundo): tudo debitado da cidade
sincronizada, registrado, transparente e idempotente; jogador destinatário
recebe na cidade sincronizada. Nada é criado do nada.

## 14. Política externa

Prioridade configurável do império — neutralidade, cooperação econômica,
expansão comercial, liderança diplomática, sustentabilidade
internacional, integração regional, desenvolvimento científico ou
segurança coletiva — com efeitos e trade-offs exibidos (ex.: neutralidade
reduz impacto de tensões mas rende menos prestígio; liderança diplomática
aumenta prestígio e exposição). Troca com cooldown de 24h.

## 15. Corrida tecnológica

Investimento em tecnologia gera pontos com **catch-up** (quem está atrás
da mediana das civilizações rende mais por moeda), níveis e **patentes
fictícias** em marcos públicos, cooperação científica via pactos e
ranking com civilizações simuladas rotuladas. Sem vantagem irreversível:
o catch-up e os tetos mantêm a corrida aberta.

## 16. Interface

Nova aba **🧭 Geopolítica** no painel Online (vertical, resumo primeiro):
cabeçalho honesto, meu império (influência e fatores, proteção, preparo,
política externa, investimentos com trade-offs), mapa político SVG,
territórios e reivindicações, disputas com ações contextuais, conflitos
com tetos/cooldowns explicados, pactos, assembleia, crises e ajuda,
corrida tecnológica, inteligência estratégica, histórico diplomático e
apelações. Offline/sem login/servidor antigo: mensagem clara, sem quebrar
as outras abas.

## 17. Testes e resultados

**232/232 testes** (`npm test`: 217 anteriores + 15 novos em
`tests/phase12.test.mjs`): versão/schema/features/mapa público; influência
multifatorial normalizada e ranking opt-in; política externa com cooldown;
investimento em defesa/segurança/tecnologia com débito da cidade
sincronizada, idempotência, catch-up tecnológico, teto e trade-offs;
disputas negociada/mediada/arbitrada/compartilhada e entre jogadores sem
perda de cidade; sanção somando à taxa de exportação no marketplace e
cessação revertendo; ataque coordenado limitado ao teto de 15%;
inteligência sem e-mail/dado privado; pacto entrada/saída; assembleia com
peso 0,25 para conta nova e sem transferência de recursos; crise e ajuda
idempotente; simultaneidade de claims/conflitos/ajuda sem duplicar;
backup/restauração e migração com tabelas `geo_*`; exclusão de conta
encerrando vínculos. Overview geopolítico ~6–11 ms locais. Validação
extra em Postgres (pg-mem): overview/invest/claim/conflito/pacto/
resolução/voto/ajuda/opt-in. Capturas mobile 390×844 sem erros de
console: `screenshots/fase12-mapa-mobile.png` e
`screenshots/fase12-painel-mobile.png`
(`tools/screenshot-phase12.mjs`). Arquivo único ~718 KB.

## 18. Limitações

- Territórios são regiões fictícias abstratas; não há mapa de fronteiras
  das cidades dos jogadores (de propósito: ninguém perde cidade).
- Civilizações simuladas decidem por regras determinísticas
  transparentes, sem IA externa e sem mapa próprio.
- Sanção afeta a taxa de exportação no marketplace internacional; não
  bloqueia comércio local/offline nem o mercado mundial contra NPCs.
- Instância única free: mutex em processo, sem lock distribuído.
- ~zero jogadores reais: disputas/conflitos entre jogadores começam
  vazios; balanceamento é por simulação/teste, sem playtest ainda.
- Painel em PT-BR (tradução EN/ES dos painéis segue pendente).

## 19. Pendências

- Playtest do Joao (clareza do painel, ritmo de disputas/conflitos) e
  Android real.
- Divulgação para primeiros jogadores reais; só então balancear com dados.
- Google Play/AAB, Billing/AdMob, OAuth/SMTP/push, EN/ES dos painéis,
  marca/domínio (decisão/custo do Joao).

## 20. Documentação atualizada

Este documento, `docs/STATUS.md`, `CHANGELOG.md`, `README.md`,
`docs/ROADMAP.md` e `docs/API.md` (seção Fase 12).

## 21. Roadmap da próxima fase

Aprender com playtest e primeiros jogadores antes de expandir sistemas:
ajustar tetos de impacto, custos de defesa/segurança e limiares de
negociação com dados reais; só com comunidade ativa avaliar temporadas
geopolíticas e escala paga. Custo sempre atrás de demanda comprovada.
