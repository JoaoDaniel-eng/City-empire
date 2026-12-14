# City Empire — Backup, recuperação e migrações seguras (Fase 6)

Preservar o progresso dos jogadores é a prioridade máxima da operação.
Este documento descreve o que está **implementado e testado localmente**
e o procedimento para quando houver produção de verdade.

## O que existe hoje (testado)

- **Backup lógico em JSON** de todas as tabelas (`server/backup.mjs`),
  idêntico para SQLite local e Postgres/Neon: exportação com contagens
  por tabela e **checksum SHA-256**; arquivo adulterado/corrompido é
  detectado e a restauração é recusada.
- **Restauração completa em uma transação** (ou volta tudo, ou nada
  muda), testada de verdade: apagar usuário/cidade → restaurar →
  dados íntegros (`tests/phase6.test.mjs`).
- **Backup manual** pelo painel admin (Operação → “Fazer backup agora”),
  pela API (`POST /api/admin/backup`) ou por comando (`npm run backup`).
- **Backup automático agendável** no servidor: `BACKUP_INTERVAL_MS`
  (0 = desligado; sugerido em produção: `21600000` = 6h), diretório
  `BACKUP_DIR`, retenção com rotação `BACKUP_RETENTION` (padrão 14).
  Escrita atômica (arquivo temporário + rename): nunca sobra backup
  parcial com nome final.
- **Histórico de revisões do save por jogador** no servidor (últimas
  `SAVE_REVISIONS_KEEP`, padrão 10): o suporte lista e restaura uma
  revisão anterior pelo painel/API admin, gerando uma **nova** revisão
  (nada é apagado do histórico) e avisando o jogador.
- **Verificação sem restaurar:** `npm run backup -- --verify <arquivo>`.

## Comandos

```bash
npm run backup                          # cria backup em BACKUP_DIR
npm run backup -- --verify <arquivo>    # integridade (checksum/contagens)
CONFIRM_RESTORE=RESTAURAR npm run restore -- <arquivo>   # restaura (destrutivo)
```

A restauração por comando exige a confirmação explícita e usa
`DATABASE_URL` (Postgres) ou `DB_PATH` (SQLite), como o servidor.

## Regras obrigatórias

1. **Backup contém dados de jogadores** (saves, e-mails, hashes de
   senha): trate como segredo. Nunca commite (`.gitignore` já exclui),
   nunca publique, guarde cópia **fora** do servidor.
2. **Disco do Render gratuito é efêmero:** backup gravado só no disco do
   serviço some no redeploy. Em produção, o banco fica no Neon e o
   backup lógico precisa ser exportado para um local independente
   (download periódico, armazenamento externo ou branch/backup do Neon).
3. **Antes de qualquer migração estrutural:** backup completo +
   verificação de integridade + ensaio de restauração em homologação.
4. **Migrações são aditivas e numeradas** (`server/db.mjs`): novas
   tabelas/colunas, nunca apagar/renomear coluna com dado de jogador sem
   plano de reversão comprovado. O rollback de código ignora tabelas
   novas; o rollback de dados é restaurar o backup pré-migração.
5. **Nunca migração destrutiva sem recuperação comprovada** em teste.

## Runbook de desastre

1. **Contenha:** se o serviço estiver corrompendo dados, tire do ar
   (pausar serviço no Render) — o jogo offline dos jogadores continua.
2. **Diagnostique:** `/health`, logs, painel admin → Operação (alertas,
   erros por rota), auditoria e suspeitas.
3. **Escolha o ponto de recuperação:** último backup íntegro
   (`--verify`) ou branch/restore do Neon, o mais recente que seja
   anterior ao problema.
4. **Restaure em homologação primeiro** e valide: login, sync de uma
   cidade conhecida, rankings, marketplace.
5. **Restaure em produção** (`CONFIRM_RESTORE=RESTAURAR npm run restore`)
   ou promova a branch do Neon; suba o serviço e acompanhe alertas.
6. **Comunique:** notícia de manutenção no jogo + nota de atualização
   explicando o que aconteceu e qual período foi afetado.
7. **Registre:** incidente, causa, impacto, recuperação e prevenção em
   `docs/BUGS-CONHECIDOS.md` (gravidade crítica) e no `CHANGELOG.md`.

## Recuperação de conta/cidade (suporte)

- Senha esquecida: código de recuperação do cadastro (uso único).
  E-mail de recuperação depende de SMTP ainda não configurado.
- Cidade perdida/corrompida na nuvem: restaurar revisão anterior pelo
  painel admin (Operação/Contas → revisões) — o jogador é avisado e
  baixa a cidade recuperada no próximo sync.
- Conta excluída pelo jogador: exclusão é definitiva (LGPD); só volta
  com restauração completa de backup anterior, decisão registrada.
