# City Empire — Deploy do beta (Render gratuito + Neon Postgres)

Estado: **IMPLANTADO em 14/12/2026** (autorizado pelo Joao; repositório
público confirmado por ele).

- Jogo: https://city-empire-6o3n.onrender.com
- Admin: https://city-empire-6o3n.onrender.com/admin
- Repositório: https://github.com/JoaoDaniel-eng/City-empire (público)
- Render: serviço `city-empire` (`srv-dcfsh8mq1p3s73ah98gg`), free, Virgínia
- Neon: projeto `city-empire` (`dry-tree-38726139`), aws-us-east-1

Verificado em produção: /health ok (Postgres, schema v4), cadastro,
sincronização, eventos, rankings, login admin e exclusão de conta de teste.
Nenhum segredo está no código ou no Git; segredos só em variáveis do Render.

Senha do admin: a variável `ADMIN_PASSWORD` foi removida do Render após o
primeiro boot. Para definir a sua: Render → serviço city-empire →
Environment → adicionar `ADMIN_PASSWORD` com a senha desejada → salvar
(redeploy) → entrar em /admin com ADMIN_EMAIL e essa senha → remover a
variável de novo. Enquanto `ADMIN_PASSWORD` estiver presente num boot, ela
redefine a senha do admin.

Por que Neon: o disco do Render gratuito é **efêmero** (some a cada deploy/
reinício), então SQLite em produção perderia as contas. O backend usa
Postgres quando `DATABASE_URL` existe e SQLite local no desenvolvimento —
mesmo schema, mesma API (ver `server/db.mjs`).

## 1. Repositório no GitHub

1. Criar o repositório **`city-empire`** na conta `JoaoDaniel-eng`
   (público ou privado; o App do Muse precisa estar instalado nele —
   criar repositório pela API já falhou com 403 antes, então a criação é
   manual na interface do GitHub).
2. Publicar o conteúdo de `~/workspace/city-empire/` na branch `main`
   (o `.gitignore` já exclui `node_modules/`, `.env` e bancos locais).
   Conferir antes: nenhum arquivo com senha/token (`ADMIN_PASSWORD` só
   existe como variável de ambiente).

## 2. Projeto no Neon (Postgres gratuito)

1. Criar projeto **`city-empire`** no Neon, região **AWS US East (N. Virginia)**
   — mesma região do Render abaixo, para latência baixa.
2. Copiar a **connection string** (formato
   `postgresql://usuario:senha@host.neon.tech/dbname?sslmode=require`).
   Ela é segredo: só vai para a variável `DATABASE_URL` do Render.
3. Não é preciso criar tabelas: o servidor roda as migrações no primeiro boot.

## 3. Serviço no Render (plano gratuito, Virgínia)

O `render.yaml` na raiz já descreve o serviço. Duas formas:

**Via Blueprint (recomendado):** Render → New → Blueprint → conectar o
repositório `city-empire`. O Render lê o `render.yaml` (serviço web Node,
plano `free`, região `virginia`, health check em `/health`).

**Manual:** New → Web Service → repositório `city-empire`, runtime Node,
região **Virginia (US East)**, plano **Free**,
build `npm install && npm run build`, start `npm run server`,
health check path `/health`.

Variáveis de ambiente (Environment, no painel — nunca no código):

| Variável | Valor |
|---|---|
| `DATABASE_URL` | connection string do Neon (passo 2) |
| `ADMIN_EMAIL` | e-mail do administrador inicial |
| `ADMIN_PASSWORD` | senha forte do admin inicial (remover depois do 1º boot) |
| `NODE_VERSION` | `24` (já no render.yaml) |
| `CORS_ORIGIN` | opcional; só se o jogo for servido de outro domínio |

Não definir `PORT`: o Render injeta a dele e o servidor lê `process.env.PORT`.

## 4. Primeira subida e verificação

1. Deploy manual (ou automático pelo Blueprint). Acompanhar os logs:
   deve aparecer `City Empire backend 0.3.0-beta ouvindo` com
   `database: Postgres (DATABASE_URL)` e, no primeiro boot,
   `admin criado a partir de ADMIN_EMAIL`.
2. Abrir `https://<servico>.onrender.com/health` → `{"ok":true,...}`.
3. Abrir `https://<servico>.onrender.com/` → o jogo; painel **Online (beta)**
   deve mostrar 🟢 servidor online, entrar como convidado e sincronizar.
4. Abrir `https://<servico>.onrender.com/admin` e entrar com
   `ADMIN_EMAIL`/`ADMIN_PASSWORD`. Conferir visão geral, contas e eventos.
5. **Remover `ADMIN_PASSWORD`** das variáveis do Render depois que o admin
   existir (o servidor só cria o admin se ele ainda não existir).
6. Testar o ciclo completo num celular: jogar offline, sincronizar,
   fechar e reabrir, e conferir a cidade na nuvem pelo painel admin.

## Limitações honestas do plano gratuito

- **Sono do serviço:** sem uso, o Render free hiberna; a primeira requisição
  pode demorar dezenas de segundos. O jogo offline não é afetado; o painel
  Online mostra "servidor indisponível" até acordar (tentar de novo).
- **Neon free:** limites de armazenamento/compute do plano; suficiente para
  beta fechado. Backup: usar os recursos de branch/restore do Neon e/ou
  exportar periodicamente (`pg_dump`) quando houver jogadores reais.
- **Instância única:** rate limit e métricas são em memória do processo;
  escalar para várias instâncias exige Redis/fila — fora do beta.
- **Sem domínio próprio, e-mail (SMTP), Google OAuth e push (FCM)** nesta
  etapa: recuperação é por código, login Google está desabilitado na UI e
  notificações ficam na caixa do jogo. Nada disso é simulado.

## Rodar localmente (desenvolvimento)

```bash
npm install                 # instala pg (servidor); o jogo não tem dependências
npm run build               # gera city-empire.html + index.html
ADMIN_EMAIL=voce@exemplo.com ADMIN_PASSWORD='defina-uma-senha' npm run server
# jogo:  http://localhost:8322
# admin: http://localhost:8322/admin
# health: http://localhost:8322/health
npm test                    # simulação + backend SQLite + caminho Postgres (pg-mem)
```

Sem `DATABASE_URL`, o servidor usa SQLite em `server/data/city-empire.db`.
Com `DATABASE_URL` (ex.: a do Neon), usa Postgres — mesmo comportamento.

## Operação pós-deploy (Fase 6)

Variáveis operacionais (ver `.env.example`): `APP_ENV=production`,
`BACKUP_INTERVAL_MS` (sugerido `21600000`), `BACKUP_DIR`,
`BACKUP_RETENTION`, `SAVE_REVISIONS_KEEP`, limiares `ALERT_*`,
`ALERT_WEBHOOK_URL` (opcional) e `FILTER_EXTRA_TERMS`.

**Atenção:** no Render gratuito o disco é efêmero — backup gravado no
disco do serviço some no redeploy. O banco fica no Neon; exporte o
backup lógico periodicamente para fora do servidor e ensaie a
restauração em homologação antes de abrir para jogadores
(`docs/RECUPERACAO.md`). Acompanhe alertas no painel `/admin` →
Operação e revise custos/limites nos painéis do Render e do Neon
semanalmente no beta (`docs/OPERACAO.md`).
