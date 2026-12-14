# City Empire — Monetização e anúncios: plano (Fase 4)

**Estado real hoje: nenhuma compra e nenhum anúncio funcionam.** Não há conta
Google Play, produtos de Billing nem AdMob. O jogo mostra a loja como
indisponível e o servidor **não credita nada**. Este documento é a preparação
para quando o Joao tiver a conta de desenvolvedor — sem simulação.

## Princípios (GDD, inegociáveis)
- Sem anúncios forçados/interrupções; conteúdo essencial sem pagamento.
- Sem pay-to-win abusivo: compra acelera/conveniência, não bloqueia progresso.
- Compra real só com Google Play Billing oficial + validação no servidor +
  restauração testada. Nunca simular compra como integrada.

## Produtos planejados (IDs já reservados no servidor)
| ID | Tipo | Conteúdo | Preço sugerido* |
|---|---|---|---|
| `gems_small` | consumível | 80 gemas | R$ 4,99 / US$ 0,99 |
| `gems_medium` | consumível | 450 gemas | R$ 19,99 / US$ 3,99 |
| `gems_large` | consumível | 1.200 gemas | R$ 44,99 / US$ 8,99 |
| `starter_pack` | consumível (1×) | 300 gemas + 5.000 moedas | R$ 9,99 / US$ 1,99 |
| `vip_permanent` | não consumível | VIP permanente (bônus suaves) | R$ 49,99 / US$ 9,99 |
| `season_pass` | não consumível por temporada | Passe de temporada | R$ 24,99 / US$ 4,99 |
| `remove_ads` | não consumível | Remove anúncios (se existirem) | R$ 14,99 / US$ 2,99 |

\* Sugestões a confirmar/regionalizar no Play Console; o Google converte e
aplica impostos/taxas por país. Valores não são compromisso.

## O que já está preparado no backend
- `POST /api/purchases/verify` (autenticado, rate-limited): valida produto e
  formato do `purchaseToken`, registra a tentativa guardando **só o hash** do
  token (migração de schema v2, índice único = idempotência), responde
  duplicado sem duplicar recompensa e, sem Google conectado, retorna **501
  honesto sem creditar**. Testado: sem login 401, produto inválido 400, token
  inválido 400, token válido 501 sem crédito, duplicado 200 sem crédito.
- Painel admin lista compras/tentativas; `/api/version` declara
  `features.purchases: false`.

## O que falta para funcionar de verdade
1. Conta Google Play Developer e app criado no Play Console.
2. Produtos cadastrados com os IDs acima e preços por país.
3. Service account do Google Cloud com acesso à Play Developer API;
   credencial **só** em variável de ambiente do servidor.
4. No endpoint: chamar `purchases.products.get` (e `subscriptions.get` se
   houver assinatura), conferir `purchaseState`, `productId` e `orderId`,
   creditar de forma idempotente por token, `acknowledge`/`consume` conforme
   o tipo e registrar `verified_at`.
5. No app (Capacitor): plugin de Billing, fluxo de compra, restauração de
   não consumíveis, tratamento de compra pendente (ex.: boleto/Pix via Play),
   cancelamento/reembolso (RTDN — notificações em tempo real do Google) e
   revogação proporcional do benefício.
6. Testes com contas de teste de licença no Play Console (compra, restauração,
   pendente, reembolso) em aparelho real antes de qualquer lançamento.

## Anúncios recompensados (plano, nada implementado)
- Somente **opcionais e recompensados** (jogador escolhe assistir por bônus
  pequeno), via AdMob, com consentimento (UMP) e sem identificadores além do
  necessário; `remove_ads` elimina também os recompensados se o jogador quiser.
- Requer conta AdMob, app registrado, IDs de bloco de anúncio e revisão das
  políticas para o público-alvo antes de ativar.
