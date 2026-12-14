# Auditoria geral do pacote Fases 20–24 (14/12/2026)

Escopo: Fases 20 (expansão cósmica), 21 (civilizações
ultraavançadas/pós-planetárias), 22 (megaconstruções cósmicas),
23 (fenômenos cósmicos/ciência avançada) e 24 (governança
cósmica/ordem universal). Estado final: **1.19.0-beta**, schema
**v20**, produção em https://city-empire-6o3n.onrender.com
(Render free + Neon free, custo **R$ 0**), repositório público
`JoaoDaniel-eng/City-empire`. Correções adiadas pelo Joao não
foram executadas neste pacote — apenas registradas.

## Tabela do pacote

| Fase | Versão | Tema | Schema | Testes novos | Suíte total |
|---|---|---|---|---:|---:|
| 20 | 1.15.0-beta | Expansão cósmica integrada | v16 | 22 | 399 |
| 21 | 1.16.0-beta | Civilizações ultraavançadas/pós-planetárias | v17 | 18 | 417 |
| 22 | 1.17.0-beta | Megaconstruções cósmicas/escala astronômica | v18 | 18 | 435 |
| 23 | 1.18.0-beta | Fenômenos cósmicos/ciência avançada | v19 | 19 | 454 |
| 24 | 1.19.0-beta | Governança cósmica/ordem universal | v20 | 18 | 472 |

Commits registrados nos docs das fases: F20
`354025c8b9fbadd22bf62dd58d10a118921aab21`; F21
`6b22de02b7d082d6116dabf76c3b33030d7d5aae` (+ build); F22
`f57db9a466535d459b517facd7b358326875899e` (+ build); F23
`996161fd7754a0f414e66e49e7c2d344e9ccb6a5` (código/docs/testes) e
`260d6ab5dd943030c08508d13931584d5cb18eb3` (build); F24
`926409d9e10c045e88f4336d1bddbe564d61dab3` (código/docs/testes) e
`01a8a9e791738dac2e721290ccba60feb10d2036` (build), produção
verificada com conta descartável excluída ao final (detalhes em
`docs/FASE24.md`).

Padrão honesto de testes em todo o pacote: em algumas suítes
completas sob contenção de CPU, 2–5 testes pré-existentes
(limiares de desempenho das Fases 8/10/16/17 e/ou `ECONNRESET`
transitório da Fase 10) falharam na corrida completa e passaram
isolados, sem enfraquecimento de nenhum teste. Na F24: 468/472 na
suíte completa + 4 aprovados isolados (F10 21/21, F16 21/21,
F17 20/20).

## Sistemas funcionais (implementados, testados e no ar)

- **F20**: 8 regiões interestelares sobre os sistemas F13/F14,
  expedições com risco abstrato limitado, 16 descobertas,
  territórios reusando colônia distante, hubs/rotas com
  distância/custo/gargalo, cartografia opt-in, competição por
  oportunidades regulada com escrow e reembolso de 90%.
- **F21**: 6 estágios pós-planetários por capacidades reais,
  sociedade distribuída por nós com dependência caindo, economia
  avançada com conservação, IA civilizacional limitada e
  desligável, instituições, cultura divergente, governos
  regionais auditados, desafios com trade-offs; projetos conjuntos
  no servidor.
- **F22**: 8 megaconstruções cósmicas em etapas com gating/tetos,
  suspender/retomar/cancelar com regra exibida, construção
  colaborativa offline e no servidor (escrow/idempotência/mutex),
  engenharia estelar integrada à rede F14, habitats gigantescos,
  redes com gargalo, legado/monumentos.
- **F23**: 10 fenômenos exploráveis com gating/missões/risco
  limitado/reserva finita, 6 centros científicos, pesquisa longa
  em 8 áreas no pool existente, 8 descobertas raras, 5 materiais
  fictícios com conservação, ciência colaborativa com divisão
  proporcional e reembolso de 90%, centro de conhecimento.
- **F24**: 6 tipos de organizações interestelares, assembleias com
  quórum/maioria/prazo e peso anti-manipulação (teto 1,75 e
  concentração ≤25% com 4+ membros), votação que nunca transfere
  recursos, 8 leis com consequências reais/revogação, tratados com
  contraproposta, sanções com teto coordenado de 15% e reversão,
  disputas sempre diplomáticas, fundos com ledger auditável,
  investimentos autorizados, 6 projetos coletivos em escrow com
  benefícios proporcionais e teto de 125%, heurísticas de
  segurança sem punição automática com apelação/revisão, histórico
  diplomático completo — offline determinístico e servidor
  autoritativo.

Transversais do pacote: cliente offline determinístico + servidor
Node autoritativo, civilizações simuladas rotuladas sob as mesmas
regras/tetos sem vantagem, prestígio não comprável, offline com
teto de 8h (máx. 1 dia das camadas novas por janela), conquistas
e métricas por fase, screenshots mobile 390×844 sem erros de
console por fase, build único (~1.951 KB na F24) e PWA.

## Sistemas parciais / limites declarados

- **~zero jogadores reais** em todo o pacote: multiplayer,
  governança entre jogadores, rankings e marketplace estão
  implementados e testados com contas descartáveis, mas sem
  comunidade real; a UI e os endpoints declaram isso.
- Corpo dos painéis novos em PT-BR; EN/ES cobrem títulos de
  conquistas e textos principais antigos — tradução completa
  adiada.
- Balanceamento por simulação automatizada; **sem playtest do
  Joao** e sem teste em aparelho Android real.
- Servidor gratuito dorme quando ocioso: primeira visita pode
  levar dezenas de segundos.
- Sem APK/AAB nem Google Play; sem Billing/AdMob reais (só
  documentado); push/OAuth/SMTP não configurados.
- Fatia do fundo em projeto da F24 no servidor registrada como
  contribuição do criador para share/reembolso (origem coletiva no
  ledger) — refinamento futuro possível.

## Problemas conhecidos

- Contenção de CPU no ambiente de testes faz limiares de
  desempenho pré-existentes (F8/F10/F16/F17) e um `ECONNRESET`
  transitório (F10) falharem ocasionalmente na suíte completa;
  isolados passam. Não é regressão do pacote.
- Complexidade inicial alta para jogador novo (muitas camadas);
  correção adiada pelo Joao, não executada.
- Resíduos históricos de contas descartáveis de verificação em
  produção podem permanecer em tabelas de histórico, sem conta
  ativa associada (declarado por fase).

## Desempenho

- Camadas novas agregadas e determinísticas; simulações longas
  (3.650 dias cliente / 3.600 dias mundo) sem NaN/negativos/ciclos
  e histórico limitado em todas as fases do pacote.
- F24: 3.650 dias em ~0,1s (smoke), painel ~1,4–2,6 ms/chamada.
- Build único cresce ~30–60 KB por fase; F24 ~1.951 KB.

## Segurança

- Servidor autoritativo: mutex por serviço, idempotência com
  fingerprint (conflito 409), escrow, débito/crédito só da cidade
  sincronizada validada, tetos de plausibilidade do save, filtro
  de texto, cleanup de conta devolvendo escrow/fundo em todas as
  camadas do pacote.
- Anti-manipulação: peso de voto por tempo/contribuição com tetos
  (F19/F24), teto coordenado de sanções de 15% (F12/F24),
  heurísticas que sinalizam para revisão humana sem punição
  automática, com apelação (F11/F24).
- Sem segredos no repositório; senha admin só em variável de
  ambiente do Render.

## Persistência, migrações e compatibilidade de saves

- Schemas v16→v20 **aditivos** (tabelas/índices novos por fase:
  expansão, pós-planetário, megaconstruções, fenômenos,
  governança), incluídos em backup/restore com testes dedicados.
- Saves antigos preservados: estado aditivo por fase com marcador
  (`_v20`…`_v24`), normalização defensiva com clamp de valores
  absurdos, migração testada por fase.
- Mundo vivo: estado simulado compartilhado por camada com
  validação de tetos (`validateWorldState`) e histórico limitado.

## Android/PWA

PWA instalável (manifest + service worker com cache por versão,
F24: `city-empire-shell-1.19.0-beta`), layout vertical mobile
verificado por screenshots 390×844. Sem APK/AAB (sem Android SDK
no ambiente; Capacitor segue planejado), sem teste em aparelho
real — pendência declarada.

## GDD consolidado

O pacote cumpre a progressão do GDD até a ordem universal:
expansão (F20) → sociedade pós-planetária (F21) → escala
astronômica (F22) → ciência de fenômenos (F23) → governança
cósmica (F24), reutilizando sociedade (F11), geopolítica (F12),
cosmos (F14) e universo vivo (F19) sem duplicar. Regras-mestras
mantidas: nada só visual, conflitos abstratos sem destruição, IA
por regras com jogador no controle, nunca gastar gemas nem
decidir estratégia sozinha, prestígio não comprável, honestidade
sobre simulados e ~zero jogadores reais. Registros por fase em
`docs/GDD.md`.

## Recomendações (sem executar correções adiadas)

1. Playtest do Joao e teste em Android real antes de novas
   camadas de complexidade.
2. Decidir sobre servidor pago (não dormir) quando houver
   jogadores reais; hoje custo R$ 0 é adequado.
3. Tradução completa EN/ES do corpo dos painéis novos.
4. Configurar OAuth/SMTP/push apenas quando houver necessidade
   real de comunidade.
5. Refinar a fatia do fundo em projetos F24 (share coletiva
   própria) se a governança entre jogadores ganhar uso real.
