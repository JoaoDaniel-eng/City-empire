# City Empire — Fase 5: Expansões (plano modular)

## Auditoria de entrada (2026-12-13)

Estado real confirmado antes de expandir:

- `npm test` → **73/73 passando** (simulação Fases 1–2, backend Fase 3,
  caminho Postgres via pg-mem, Fase 4/i18n/balanceamento).
- Versão **1.0.0-rc**, arquivo único offline completo, backend local
  (contas, sync, eventos, social, rankings, admin) testado localmente.
- **Servidor público NÃO está no ar**: aguarda o Joao criar o repositório
  `city-empire` no GitHub e liberar o App (criação pela API falhou 403).
  Deploy Render + Neon já autorizado, não executado.
- Sem AAB (sem Java/Android SDK), sem Billing/AdMob, sem aparelhos físicos,
  sem playtest humano. Nada disso é simulado nesta fase.

## Plano modular

A Fase 5 é grande demais para uma entrega só (regra do próprio pedido).
Módulos, em ordem, cada um integrado + persistente + testado:

| Módulo | Conteúdo | Estado |
|---|---|---|
| **5.1 Império local** ✅ | Múltiplas cidades (até 4), painel do império, comércio interno entre cidades, terreno procedural por semente, editor de cenários, dificuldade/modos, era futurista + programa espacial, narrativa/personagens, personalização, políticas públicas | **Esta entrega** |
| **5.2 Online no servidor** ✅ (local) | Alianças, marketplace entre jogadores, mensagens, ligas/temporadas, diplomacia básica entre alianças, central comunitária mínima — no backend existente, testado localmente, **aguardando deploy** | **Esta entrega** |
| 5.3 Economia global | Comércio entre jogadores reais em escala, preços dinâmicos globais, escassez global | Pendente: exige deploy + jogadores reais |
| 5.4 Geopolítica profunda | Organizações, sanções, negociações complexas, política imperial completa | Pendente |
| 5.5 Finanças avançadas | Inflação global, crédito/juros/dívida, títulos, bolsa, rating | Pendente |
| 5.6 Editor completo | Editar terreno/recursos/regiões, compartilhar mapas/cenários com moderação | Pendente: exige deploy |
| 5.7 Escalabilidade | Cache, filas, múltiplas instâncias, testes de carga reais | Pendente: exige deploy e carga real |

## Regras de desenho desta entrega

- **Save**: versão sobe para **v3**. O estado de topo continua sendo a
  cidade ativa (compatível com todo o código das Fases 1–4); as demais
  cidades vivem em `state.empire.cities[]` como snapshots completos.
  Save antigo (v1/v2) migra virando a capital, sem perder nada.
- **Tesouro compartilhado**: moedas, gemas e fichas de evento são do
  império (uma carteira só). Estoques, edifícios, população, gestores,
  missões e regiões são **por cidade**. Transferência de estoque entre
  cidades só via rotas de comércio interno (com custo e taxa).
- **Cidades inativas** produzem offline com o mesmo teto de 8h e
  eficiência de 50%, uma única vez por janela (anti-relógio `maxSeen`
  do império), sem duplicar ao alternar.
- **Online**: alianças/marketplace/ligas/diplomacia/comunidade rodam no
  backend existente e são testados com contas de teste locais. Para
  jogadores reais, só existem depois do deploy — a UI diz isso.
- **Marketplace**: negocia recursos (`raw`/`goods`) contra o estoque da
  cidade **sincronizada e validada** no servidor; a compra debita/credita
  os saves sincronizados em transação atômica. Limitação honesta: como a
  economia local é do cliente, o servidor valida limites plausíveis e a
  atomicidade, mas não é simulação autoritativa completa (ver
  `docs/SEGURANCA.md`).

## O que entrou (5.1 + 5.2)

Ver `docs/STATUS.md` e o `CHANGELOG.md` para a lista detalhada com
números de testes. Resumo: até 4 cidades com especialização/tema/terreno
procedural, painel do império, rotas internas com preço dinâmico,
cenários personalizados, dificuldade, 7 edifícios futuristas/espaciais
(catálogo vai a 53), missões espaciais, personagens com decisões,
políticas públicas com trade-offs; no servidor: alianças completas com
permissões e missão coletiva, marketplace atômico com taxa e limites,
mensagens entre amigos, ligas por temporada, diplomacia entre alianças
e sugestões/votações com moderação.

## Pendente depois desta entrega

Módulos 5.3–5.7 acima, mais os bloqueios herdados: deploy (repositório
GitHub), AAB, conta Google Play, Billing/AdMob, aparelhos reais e
playtest do Joao.

## Resultado desta entrega (1.1.0-beta, 2026-12-13)

- **99/99 testes** (`npm test`): os 73 anteriores preservados + 26 novos em
  `tests/phase5.test.mjs` (17 locais do império + 9 do servidor, incluindo
  compra simultânea do marketplace e permissões de aliança).
- Arquivo único regenerado: `city-empire.html` com **324,6 KB**, offline
  completo (império inteiro jogável sem servidor).
- Screenshots mobile 390×844 novas (`screenshots/30–36`): mapa com terreno
  procedural e era futurista, painel do Império, comércio interno, programa
  espacial, alianças, marketplace e ligas/comunidade contra o servidor
  local — **sem erros de console** (`tools/screenshot-phase5.mjs`).
- Catálogo: **53 edifícios em 8 categorias** (7 futuristas novos, nível 7+).
- Save v3 com migração testada de v1/v2; validação do servidor aceita o
  império (até 4 cidades) e rankings agregam população/edifícios do império.
- **Nada foi publicado**: sem repositório GitHub novo, sem Render/Neon.
  Alianças/marketplace/mensagens/ligas/diplomacia/comunidade estão prontos
  no servidor local e só viram multiplayer real após o deploy autorizado.
