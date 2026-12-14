# City Empire — Versões, releases e implantação segura (Fase 6)

## Ambientes

| Ambiente | `APP_ENV` | Banco | Uso |
|---|---|---|---|
| Desenvolvimento | `development` | SQLite local | Programar e rodar o jogo/servidor na máquina |
| Testes | `test` | SQLite temporário/memória | `npm test` (servidor real em porta efêmera) |
| Homologação | `staging` | Postgres separado (Neon) | Ensaiar deploy, migração e restauração antes de produção |
| Produção | `production` | Postgres (Neon) | Jogadores reais — **ainda não existe** (aguarda deploy) |

Segredos só por variáveis de ambiente (`.env.example` lista os nomes,
nunca valores reais). O ambiente aparece em `/health` e no painel admin.

## Tipos de atualização

- **Emergencial (hotfix):** perda de progresso, falha econômica,
  vulnerabilidade ou jogo inacessível. Correção mínima, testes da área
  afetada + suíte completa, publicação imediata e nota no jogo.
- **Estabilidade/desempenho:** sem mudar regras; medir antes/depois.
- **Interface/qualidade de vida:** sem impacto em save/economia.
- **Conteúdo:** eventos, edifícios, missões (calendário em
  `docs/CALENDARIO-CONTEUDO.md`).
- **Expansão de sistema:** exige migração aditiva, compatibilidade com
  saves antigos testada e plano de reversão.

## Versionamento

- Versão do jogo/servidor: `MAJOR.MINOR.PATCH-sufixo`
  (atual: `1.1.1-beta`; `1.0.0` só quando publicado de verdade).
- Save do jogador e schema do banco têm versões próprias e migrações
  numeradas; cliente antigo continua sincronizando ou recebe erro claro.
- Toda release registra em `CHANGELOG.md`: versão, data, alterações,
  correções, funcionalidades, compatibilidade, impacto em dados e
  plano de reversão.
- `GET /api/version` e `GET /health` expõem a versão em execução.

## Checklist pré-publicação (obrigatório)

1. [ ] `npm test` completo verde (simulação, servidor, Postgres, fases).
2. [ ] Saves antigos carregam e migram (testes de compatibilidade).
3. [ ] Migração nova é aditiva; backup pré-migração feito e verificado;
       restauração ensaiada em homologação.
4. [ ] Desempenho: tick/render com cidade grande dentro do orçamento.
5. [ ] Compatibilidade: telas 360×640, 390×844 e tablet sem quebra;
       idiomas PT/EN/ES sem estouro nos textos novos.
6. [ ] Segurança: nenhum segredo no diff; rotas novas com autenticação,
       permissão, rate-limit e validação; `npm audit` quando a rede permitir.
7. [ ] Nota de atualização escrita (notícia no jogo + `CHANGELOG.md`).
8. [ ] Implantação gradual: homologação → grupo controlado (beta
       fechado) → todos, acompanhando alertas do painel de operação.
9. [ ] Critério de reversão definido antes de publicar (ex.: taxa de
       erro acima do limiar por X minutos → voltar a versão anterior).

## Reversão (rollback)

- **Código:** voltar ao commit/versão anterior e redeployar. Como as
  migrações são aditivas, o código antigo ignora tabelas/colunas novas.
- **Dados:** restaurar o backup pré-release (ver
  `docs/RECUPERACAO.md`) — só com confirmação explícita, porque
  descarta o progresso posterior ao backup; comunicar os jogadores.
- **Cliente offline:** o arquivo único anterior continua jogável; saves
  locais mais novos não são apagados por voltar o servidor.
- Reversão local já testada: restauração de backup completa e
  restauração de revisão de save pelo suporte (`tests/phase6.test.mjs`).
  Reversão em produção só se prova no primeiro deploy real.

## Manutenção e classificação de bugs

Fluxo: identificar → registrar → classificar → impacto/prioridade →
causa → correção → testes → regressão → registrar solução → release.

| Gravidade | Exemplo | Resposta |
|---|---|---|
| **Crítica** | Perda de progresso, duplicação de recursos, vazamento de dados, jogo não abre | Hotfix imediato; considerar tirar do ar |
| **Alta** | Sync falhando, economia quebrada, login indisponível | Correção na próxima janela curta |
| **Média** | Painel com dado errado, evento com recompensa incorreta | Próxima release planejada |
| **Baixa** | Texto, alinhamento, som | Agrupar em release de polimento |

Prioridade máxima, nesta ordem: perda de progresso → falhas econômicas
→ vulnerabilidades → impossibilidade de acessar → demais.
Registro em `docs/BUGS-CONHECIDOS.md` com modelo: título, gravidade,
impacto, causa, correção, testes e versão em que saiu.
