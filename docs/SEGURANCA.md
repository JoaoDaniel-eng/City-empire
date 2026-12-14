# City Empire — Relatório de segurança e anti-fraude (atualizado na Fase 4)

## O que existe e foi testado

- **Senhas:** scrypt com salt aleatório por usuário; nunca em claro, nunca
  em log. Comparação em tempo constante.
- **Sessões:** token opaco aleatório de 32 bytes; no banco fica só o
  SHA-256, com expiração de 30 dias e **revogação real** no logout e na
  recuperação de conta.
- **Código de recuperação:** gerado no cadastro/vinculação, mostrado uma
  vez, guardado só como hash, uso único com rotação.
- **Rate limiting:** rotas de autenticação por IP+e-mail (padrão 20/15 min,
  configurável) e teto geral por IP. Testado até o 429.
- **Corpo limitado:** 1 MB (413), JSON validado, drenagem do corpo para não
  derrubar a conexão. Validação de entrada em todas as rotas.
- **Headers:** `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`,
  CSP no jogo e no admin, `Cache-Control: no-store` nas respostas da API.
- **CORS:** restrito — só a origem configurada em `CORS_ORIGIN`; padrão é
  mesma origem.
- **Permissões:** papel `player`/`admin` verificado no servidor em toda rota
  `/api/admin/*`; painel admin separado do jogo; admin inicial só por
  variável de ambiente, sem senha padrão no código.
- **Segredos:** somente variáveis de ambiente (`.env.example` sem valores).
  Nenhuma senha/token/chave no código-fonte.
- **Auditoria:** log de operações importantes (cadastro, login, vínculo,
  recuperação, exclusão, sync rejeitado, eventos, social, ações admin).
- **Monitoramento:** `/health` + métricas agregadas (requisições, erros,
  latência média, syncs, conflitos, falhas de auth, rate-limit), sem dados
  pessoais. Logs estruturados em JSON, sem senhas/tokens.

## Anti-fraude / anti-duplicação

- **Save validado no servidor** com a própria simulação do jogo: schema,
  tipos de edifício conhecidos, níveis 1–5, grade válida, limites plausíveis
  de moedas/gemas/fichas/edifícios/gestores/população/coleta e relógio do
  aparelho no futuro. Fora disso: **422**, nada é gravado e a suspeita é
  registrada para análise — **sem punição automática**.
- **Recompensas online são creditadas pelo servidor** direto na cidade da
  nuvem (evento, presente), uma única vez: resgate repetido é 409 e a
  `idempotencyKey` devolve a resposta original sem reaplicar.
- **Sincronização com revisão:** push com revisão divergente é **409** e
  nunca sobrescreve em silêncio; o jogador escolhe local vs nuvem.
- **Eventos pelo relógio do servidor:** início/fim/encerramento não dependem
  do relógio do aparelho; progresso é medido a partir da linha de base
  registrada na entrada, sobre saves sincronizados e validados.
- **Rankings** calculados no servidor a partir dos saves validados; perfis
  privados ficam fora.
- **Presentes** são moedas do sistema com limite (1/dia por jogador, 5
  envios/dia), sem transferir saldo entre contas.
- **Compras:** nenhuma compra real existe nesta fase; a tabela e o painel
  mostram vazio. Validação de compra (Google Play Billing + servidor) é
  Fase 4, antes de qualquer venda.

## Limitações honestas

- O jogo é **offline-first**: a economia local roda no cliente, então um
  jogador pode editar o save local dentro dos limites plausíveis. O servidor
  limita o absurdo e protege recompensas/rankings, mas não há simulação
  autoritativa completa no servidor — isso seria outra arquitetura e fica
  para depois do beta, se o jogo crescer.
- Rate limit e métricas são **em memória de instância única** (beta).
- Sem verificação de e-mail nem SMTP: recuperação é por código guardado
  pelo jogador. Sem Google OAuth configurado: botão desabilitado na UI.
- TLS é responsabilidade da plataforma (Render/Neon); localmente é HTTP.
- Backup do banco em produção depende do Neon (branch/restore/`pg_dump`);
  automatizar rotina de backup é item do beta (ver `docs/BETA.md`).


## Revisão da Fase 4 (13/12/2026)
- Busca por segredos em todo o código: apenas senhas fictícias de teste;
  nenhum segredo real versionado. Segredos de produção só por variáveis de
  ambiente (`DATABASE_URL`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`).
- Novo `POST /api/purchases/verify`: autenticado, rate-limited, valida
  produto/formato, guarda **só o hash** do purchase token, é idempotente e
  **não credita nada** sem verificação real no Google (501 honesto). Testado.
- Modo demo de screenshot restrito a `?demo=1&dev=1` (não aparece ao jogador).
- Backup/recuperação: save local versionado com recuperação de arquivo
  corrompido; nuvem com revisão/conflito/idempotência; exportação e exclusão
  de conta pelo próprio jogador. Backup do banco de produção é responsabilidade
  do provedor (Neon) quando o deploy existir — ainda não há produção.
- Pendências honestas: Google OAuth não configurado, sem SMTP para e-mail,
  sem push FCM, deploy ainda não executado (aguarda repositório no GitHub).

## Revisão da Fase 5.2 (13/12/2026)

- **Marketplace**: a oferta reserva (escrow) o recurso do estoque da cidade
  sincronizada e validada; a compra roda em transação no banco, marca a
  oferta como vendida de forma condicional (`WHERE status='open'`), debita
  o comprador, credita o vendedor menos a taxa de 5% e registra a
  transação — compra simultânea vende **uma vez só** (testado), sem saldo
  negativo. Limites anti-abuso: preço por unidade (matéria-prima 1–20,
  produtos 2–50 moedas), quantidade 1–10.000, no máximo 10 ofertas abertas.
- **Limitação honesta do modelo**: a economia local continua sendo do
  cliente. O servidor valida o save sincronizado (limites plausíveis,
  edifícios conhecidos, estoques e população dentro de tetos, até 4
  cidades) e garante a atomicidade da negociação, mas **não** é uma
  simulação autoritativa completa — um cliente adulterado ainda pode tentar
  inflar o próprio save dentro dos limites de validação. Mitigações atuais:
  validação no sync, registro de suspeitas sem punição automática, limites
  de preço/quantidade e histórico auditável. Simulação autoritativa é
  trabalho futuro (módulo 5.7/escalabilidade), não prometido agora.
- **Alianças/diplomacia**: permissões por papel testadas (membro não
  expulsa/promove, oficial não rebaixa oficial, não-membro não vê missão
  nem IDs); rivalidade nunca destrói cidades nem rouba progresso.
- **Mensagens**: só entre amigos, bloqueio impede envio e convite, rate
  limit por jogador. **Comunidade**: sugestões com rate limit, voto único
  por jogador, denúncia com motivo e ocultação pelo admin.
- Exclusão de conta limpa membros/pedidos de aliança (com transferência de
  liderança), ofertas abertas, mensagens, liga, sugestões e votos.

## Revisão da Fase 6 (13/12/2026)

- **Filtro de conteúdo** em mensagens entre amigos, sugestões, tickets e
  comentários de satisfação: links externos, linguagem pesada/golpe
  (lista PT/EN + `FILTER_EXTRA_TERMS`) e spam por repetição, com recusa
  clara ao jogador e testes. É filtro simples por palavras — não substitui
  moderação humana nem detecta contexto.
- **Moderação proporcional e auditável:** advertência, silêncio
  temporário e suspensão temporária com motivo, prazo, notificação ao
  jogador, recurso/apelação e decisão do admin registrada. Suspensão
  revoga sessões e bloqueia login. Nenhuma punição apaga cidade/progresso.
- **Backup tratado como segredo:** arquivo contém dados de jogadores e
  hashes; checksum de integridade, `.gitignore` exclui backups, e a
  restauração exige confirmação explícita (`docs/RECUPERACAO.md`).
- **Alertas operacionais** por limiar (erro/latência/auth/sync) com
  webhook opcional; sem webhook, nenhum aviso externo é simulado.
- **Dependências:** o jogo tem zero dependências; o servidor usa `pg` e
  os testes usam `pg-mem`. `npm audit` foi tentado em 13/12/2026 e a
  rede do ambiente recusou o endpoint de auditoria (403/policy) — ou
  seja, **a auditoria de vulnerabilidades não pôde ser executada aqui**;
  rodar `npm audit` + `npm outdated` fora deste ambiente antes do deploy
  e mensalmente depois. Nenhum resultado foi inventado.
- **LGPD conferida:** exportação e exclusão de conta limpam também as
  tabelas novas (revisões, punições, satisfação, atribuições de
  experimento); retenção de revisões/backups é configurável.
- Rotina: revisão de segurança a cada release relevante, atualização
  mensal de dependências, rotação de segredos se houver suspeita e
  registro de incidentes (ver `docs/RELEASES.md` e `docs/OPERACAO.md`).
