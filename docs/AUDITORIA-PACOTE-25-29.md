# Auditoria geral do Pacote 3 — Fases 25–29 (15/12/2026)

Escopo: Fases 25 (escala cósmica regional), 26 (evolução universal/
tempo), 27 (IA e autonomia), 28 (economia/sociedade/governança
universal) e 29 (consolidação/integração/otimização). Diagnóstico
prévio em `docs/DIAGNOSTICO-PACOTE3.md`. Estado final: **1.24.0-beta**,
schema **v25**, produção https://city-empire-6o3n.onrender.com
(Render free + Neon free, custo **R$ 0**), repositório público
`JoaoDaniel-eng/City-empire`. Correções adiadas pelo Joao não foram
executadas neste pacote — apenas registradas. **Fase 30 não iniciada.**

## Tabela do pacote

| Fase | Versão | Tema | Schema | Testes novos | Suíte total |
|---|---|---|---|---:|---:|
| 25 | 1.20.0-beta | Regiões/redes cósmicas sobre F14/F22 | v21 | 21 | 493 |
| 26 | 1.21.0-beta | Evolução universal e tempo longo | v22 | 17 | 510 |
| 27 | 1.22.0-beta | IA e autonomia do universo | v23 | 19 | 529 |
| 28 | 1.23.0-beta | Economia/sociedade/governança universal | v24 | 20 | 549 |
| 29 | 1.24.0-beta | Consolidação/integração/otimização | v25 | 16 | 565 |

Padrão honesto de testes em todo o pacote: em suítes completas sob
contenção de CPU, testes pré-existentes de limiar de desempenho
(F10/F16/F17) e/ou `ECONNRESET` transitório da F10 falharam na corrida
completa e passaram isolados, sem enfraquecimento de nenhum teste.
Resultado real da suíte final da F29 registrado em `docs/STATUS.md`.

## Implementadas (funcionais, testadas e no ar)

- **F25**: 9 regiões cósmicas administráveis com presença real,
  energia regional com reservas/gargalos/crise limitada, upgrades e
  impacto de estruturas F14/F22, redes de habitats, 6 projetos de
  rede, comércio inter-regional com conservação, painel consolidado;
  servidor com escrow/idempotência. Sem terceiro catálogo de
  estruturas gigantes (diferenciação do diagnóstico cumprida).
- **F26**: 7 eras universais pelo estado (nunca só por tempo),
  estrelas/galáxias com adaptação, reservas finitas com conservação,
  civilizações que surgem/declinam/se transformam/se recuperam,
  linha do tempo universal, velocidade temporal sem vantagem
  multiplayer; projetos temporais em escrow no servidor.
- **F27**: agentes por civilização simulada rotulada (objetivos,
  prioridades, memória, 9 personalidades que mudam com causa),
  economia/diplomacia autônomas nas regras reais com conservação,
  emergentes com causa, assistente estratégico que explica sem
  decidir nem gastar gemas, controles por domínio; IA por regras,
  sem API externa/paga.
- **F28**: mercados inter-regionais 9×6 com conservação, integração
  econômica (7 acordos, crédito por risco, tarifas limitadas,
  sanções com teto de 15%), governança federada em 7 níveis, 11
  políticas com trade-offs, desenvolvimento humano que não segue
  automaticamente a economia, cultura/intercâmbio, crises com causa
  e recuperação; projetos universais em escrow.
- **F29**: auditoria de 26 sistemas com classificação/evidências,
  reparo não-destrutivo, compactação resumida de históricos
  duplicados (save maduro −6,1%), perfil adaptativo de simulação,
  backup rotativo do save local, saneamento anti-infinito, lazy init
  de painéis, gzip/ETag/304, minificação leve do build (arquivo único
  −3,0%, gzip −5,0%), diagnóstico interno restrito ao admin,
  documentação consolidada (`docs/ARQUITETURA.md`).

Transversais: cliente offline determinístico + servidor Node
autoritativo, civilizações simuladas rotuladas sob as mesmas
regras/tetos sem vantagem, prestígio não comprável, offline com teto
de 8h, conquistas/métricas por fase, screenshots mobile 390×844 sem
erros de console, PWA com cache por versão, identidade mobile
vertical preservada.

## Parciais / pendentes (declarados, não mascarados)

- **~Zero jogadores reais** em todo o pacote: multiplayer,
  governança, marketplace e cooperação funcionam e foram testados
  com contas descartáveis, mas estão vazios; a UI declara isso.
- **Sem playtest do Joao** em 29 fases: balanceamento só por
  simulação automatizada — maior risco de produto do projeto.
- **Sem Android real**: sem APK/AAB (sem SDK), PWA instalável;
  desempenho medido em Node/Chromium headless, não em aparelho.
- Sem push, login Google, e-mail (SMTP), Billing/AdMob reais nem
  Google Play; features correspondentes desligadas e declaradas.
- Textos novos majoritariamente **PT-BR** (conquistas EN/ES).
- **Servidor gratuito dorme** quando ocioso (primeira visita lenta).
- Complexidade inicial alta para jogador novo (29 camadas).
- Arquivo único ~2,24 MB (gzip ~0,55 MB): carregamento sob demanda
  avaliado na F29 e não adotado para não quebrar o offline
  single-file; mitigado com gzip/ETag/minificação leve.
- Gargalo conhecido: passos diários com muitas entidades
  (~10 ms/dia simulado com 300 edifícios); offline real limitado.
- Lista numerada de "282 decisões aprovadas" segue **não localizada**
  no projeto; decisões distribuídas entre GDD, docs de fase e STATUS.

## Problemas identificados e corrigidos no pacote

- F25: replay idempotente de compra retornava 409 antes de checar
  idempotência — corrigido e coberto por teste.
- F26: limiares de era acima da escala real — recalibrados sem
  afrouxar a regra "era pelo estado".
- F27: diplomacia/emergentes que quase não disparavam, bug de
  escalonamento de personalidade, emergente repetitivo e efeito
  colateral ao renderizar painel — corrigidos antes dos testes.
- F28: teste de migração com contrato errado — corrigido sem mudar
  o jogo.
- F29: save local de slot único (perda de progresso em corrupção),
  infinito via save adulterado, históricos duplicados inflando o
  save, painel calculado em todas as abas, HTML sem gzip/ETag —
  todos corrigidos com testes (detalhes em `docs/FASE29.md`).
- Publicação: cartões de aprovação expirados em lotes de build
  (F26/F28) foram reportados sem loop; produção já servia o build
  regenerado no deploy e os arquivos entraram no push seguinte
  autorizado.

## Testes, desempenho e dívidas

- Suíte: 565 testes (16 novos na F29). Desempenho medido na F29:
  arquivo único 2.236.892 B (gzip 552.064 B), tick de quadro
  ~0,13–0,20 ms em estado maduro e ~0,60 ms com 300 edifícios,
  auditoria completa ~15 ms, save maduro 483.848 B.
- Dívidas técnicas: `src/ui/app.js` e `server/app.mjs` muito grandes
  (monólitos de UI/rotas); suíte completa lenta sob contenção com
  limiares de desempenho sensíveis a CPU; corpo dos painéis sem
  i18n; sem testes em aparelho real nem de carga multi-jogador.
- Riscos: balanceamento sem playtest, complexidade inicial,
  dependência de plano gratuito (sono do servidor, instância única),
  crescimento do arquivo único a cada fase de conteúdo.

## Recomendações de consolidação definitiva (sem executar)

1. **Playtest do Joao** e teste em Android real antes de qualquer
   Fase 30 — é o gargalo real, não falta de conteúdo.
2. Simplificar a entrada do jogador novo (progressão guiada das
   camadas) com base no playtest.
3. Primeiros jogadores reais (divulgação honesta com o kit de
   `marketing/`) para validar multiplayer/governança com gente.
4. Decidir servidor pago (não dormir) quando houver jogadores;
   hoje R$ 0 é adequado.
5. Android: AAB via Capacitor + testes internos no Google Play.
6. Retenção: push/e-mail/Google login quando houver comunidade.
7. Tradução EN/ES completa dos painéis.
8. Se o arquivo único voltar a crescer: code-splitting apenas com
   estratégia que preserve o offline (ex.: camadas avançadas em
   arquivo separado cacheado pelo service worker, mantendo o núcleo
   single-file).
