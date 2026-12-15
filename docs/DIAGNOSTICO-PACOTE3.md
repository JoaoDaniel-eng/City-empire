# Diagnóstico prévio — Pacote 3 (Fases 25–29) — 14/12/2026

Somente diagnóstico, a pedido do Joao: **nenhuma implementação foi
iniciada**. Aguardando autorização para começar a Fase 25.

## 1. Estado real (evidências de hoje)

- Produção: https://city-empire-6o3n.onrender.com — `/health` ok,
  **1.19.0-beta**, Postgres, **schema v20**, Render+Neon free,
  custo **R$ 0**. Página principal: 200, **2.025.177 bytes**,
  ~1,28 s quente (medido nesta auditoria).
- Arquivo único local: **2.025.177 bytes (~1,93 MiB)** — cresceu
  ~30–60 KB por fase nos pacotes anteriores; no ritmo atual, o
  Pacote 3 levaria a ~2,2–2,3 MB.
- Código: 16 módulos em `src/core/`, ~25 módulos em `server/`,
  ~60 mil linhas somando cliente+servidor.
- Testes rodados nesta auditoria (suíte completa): **467/472**.
  As 5 falhas são conhecidas e não-lógicas: 4 limiares de
  desempenho pré-existentes (F10/F16/F17, simulações de 30 anos
  estourando o teto de tempo sob contenção de CPU) e 1 teste de
  contrato da F10 que **passa isolado** (verificado: 1/1). Nenhum
  teste foi enfraquecido; mas o padrão se repete a cada pacote e
  é um sinal real de custo de CPU da suíte (~134 s a execução
  completa neste ambiente).
- **Sobre as "282 decisões aprovadas":** o número **não confere**
  com o que está registrado. `docs/GDD.md` tem 1.129 linhas:
  documento mestre original (§1–20) + registros das Fases 13–24.
  Não há lista numerada de 282 decisões nem menção ao número em
  docs/README/CHANGELOG. As decisões existem de forma distribuída
  (GDD + docs de fase + STATUS), mas se o Joao tem uma lista de
  282 em outro lugar, ela não está no projeto — vale registrar
  onde está ou incorporá-la, para a regra "seguir as 282" ser
  verificável.

## 2. Fase 25: o que já existe / parcial / falta (25.1–25.6)

A Fase 25 é a de **maior risco de duplicação do pacote**: F14 e
F22 já entregaram megaconstruções, energia cósmica, habitats e
painéis de megaprojeto. Mapeamento honesto:

| Item | Estado | Evidência |
|---|---|---|
| 25.1 Presença multi-sistema, assentamentos, transporte/comunicação interestelar, administração extensa | **Parcial forte** | F20: 8 regiões + hubs/rotas; F21: nós distribuídos, dependência da origem, governos regionais; F13/F14: colônias. Falta: camada **regional** que agrupe sistemas/colônias/estruturas em regiões cósmicas administráveis, com integração econômica entre regiões e progressão de escala explícita. |
| 25.2 Megahabitats e estruturas gigantes | **Já existe (quase tudo)** | F22: 8 estruturas de escala astronômica (habitat gigantesco, anel habitacional, esfera de coleta, centro estelar…) com custo/tempo/materiais/capacidade/manutenção/equipe/benefícios; F14: outras 9. Falta de verdade: **redes de habitats interligados** como sistema (não estrutura única), **melhorias/upgrades** por estrutura e impacto ambiental das estruturas. Novo catálogo de estruturas gigantes duplicaria F14/F22. |
| 25.3 Redes de energia cósmica | **Parcial forte** | F14: produção/perdas/falta proporcional; F22: engenharia estelar integrada. Falta: armazenamento/**reservas estratégicas regionais**, crises de abastecimento por região e visualização de gargalos por região (hoje é rede única agregada). |
| 25.4 Engenharia de grande escala em etapas | **Já existe p/ estruturas; falta p/ redes** | Projetos em etapas com custos progressivos: F14/F22. Falta: projetos de **infraestrutura de rede** (rede de mineração espacial, comunicação avançada, corredores) como projeto de longo prazo, não como estrutura pontual. |
| 25.5 Economia das grandes estruturas | **Parcial forte** | F22: rentabilidade por estrutura, conservação, empregos agregados. Falta: **comércio entre estruturas/regiões**, dependência de infraestrutura modelada e risco financeiro de projeto caro (ex.: pressão sobre dívida da F8). |
| 25.6 Painel de megaprojetos | **Já existe; falta consolidar** | F14/F22: painel com etapas, custos futuros, priorizar/pausar/cancelar com regra exibida. Falta: visão **consolidada** de todos os projetos (F14+F22+coletivos+regionais) com previsão de conclusão/retorno comparável. |

**Diferenciação proposta (para não duplicar):** a Fase 25 não
cria um terceiro catálogo de estruturas gigantes. Ela cria a
**camada regional/de rede** sobre o que existe: regiões cósmicas
administráveis agrupando sistemas, colônias, habitats e
megaconstruções já construídas; redes de energia/logística/
comunicação entre regiões com reservas e gargalos; projetos de
rede e upgrades de estruturas existentes; comércio inter-regional;
painel consolidado. É progressão de escala real (de estrutura →
rede → região), não números maiores.

## 3. Pendências e limitações herdadas (não presumir completude)

- **~Zero jogadores reais**: multiplayer, governança, marketplace
  e cooperação funcionam e foram testados com contas descartáveis,
  mas estão vazios; a UI declara isso.
- **Sem playtest do Joao** em 24 fases: balanceamento é por
  simulação automatizada.
- **Sem Android real**: sem APK/AAB (sem SDK no ambiente), PWA
  instalável; desempenho medido em Node/Chromium headless.
- Sem push, login Google e e-mail (SMTP) configurados; sem
  Billing/AdMob reais (só documentados); sem Google Play.
- Textos novos majoritariamente **PT-BR** (EN/ES parciais).
- **Servidor gratuito dorme**: primeira visita pode levar dezenas
  de segundos.
- Complexidade inicial alta para jogador novo (24 camadas).
- Parciais declarados: fatia de fundo em projeto F24 registrada
  como contribuição do criador; cooperação entre jogadores é
  projeto com escrow/prestígio, não colônia/megaconstrução
  compartilhada jogável no mapa local; migração inter-sistemas
  agregada.
- **Pontos fracos adiados por decisão do Joao** (registrados,
  não executados): playtest, simplificar entrada do jogador novo,
  servidor dormindo, primeiros jogadores juntos, Android/AAB,
  retenção (push/e-mail/Google), tradução EN/ES.

## 4. A arquitetura suporta o Pacote 3?

**Sim, com ressalvas de crescimento:**

- A favor: modularidade comprovada (16 núcleos cliente + módulos
  servidor por fase), simulação agregada/determinística por
  ciclos com tetos rígidos, migração aditiva testada em 20
  schemas, padrão servidor autoritativo com escrow/idempotência
  repetido com sucesso, offline com teto.
- Riscos reais:
  1. **Arquivo único de 2 MB** e crescendo: cada fase adiciona
     30–60 KB; carregamento em Android fraco é desconhecido
     (nunca testado em aparelho). Carregamento sob demanda das
     camadas avançadas vira necessidade, não luxo — a Fase 29
     (otimização) chega tarde se 25–28 só adicionarem peso.
  2. **Complexidade para o jogador**: dezenas de painéis/abas;
     sem playtest, não sabemos se um jogador novo chega à
     Fase 5, quanto mais à 25.
  3. **Custo da suíte**: ~134 s e limiares de desempenho
     falhando sob contenção a cada pacote — sinal de que as
     simulações longas estão no limite do ambiente.
  4. Servidor free de instância única: adequado para ~zero
     jogadores; não é evidência de escala.

## 5. Sequência proposta da Fase 25 (etapas verificáveis)

1. **Desenho da camada regional** sobre F20/F21/F22 (sem código
   novo de estrutura): regiões cósmicas, agrupamento de nós,
   regras de progressão de escala. Critério: documento + testes
   de desenho (o que entra/não entra).
2. **Núcleo regional offline**: regiões administráveis, indicadores
   derivados das fontes reais (colônias/habitats/estruturas),
   save aditivo + migração testada.
3. **Redes de energia regionais**: reservas estratégicas,
   distribuição entre regiões, gargalos e crises de abastecimento
   limitadas, visualização produção/consumo/reserva.
4. **Projetos de rede + upgrades**: infraestrutura de rede em
   etapas e melhorias de estruturas F14/F22 existentes, com
   custos/benefícios e regra de cancelamento exibida.
5. **Economia inter-regional**: comércio entre regiões/estruturas,
   dependência de infraestrutura, risco de projeto caro ligado à
   dívida existente, conservação testada.
6. **Painel consolidado de megaprojetos** (F14+F22+rede+coletivos)
   com previsão de conclusão/retorno e priorização.
7. **Servidor**: cooperação regional autoritativa com
   escrow/idempotência, civilizações simuladas nos mesmos tetos,
   backup/schema aditivo.
8. **Validação**: testes novos + suíte, desempenho medido,
   screenshots mobile, docs/FASE25.md, publicação e verificação
   em produção — critérios 25.7 um a um.

Encaixe posterior (sem iniciar): **26** evolução temporal/eras
universais sobre regiões e civilizações existentes; **27**
autonomia aprofundada das civilizações F15 + assistente F8/F18;
**28** economia/governança universal consolidando F11/F24;
**29** auditoria/otimização global — onde o peso do arquivo
único e o carregamento sob demanda deveriam ser tratados, ideal
antecipar parte disso já na 25.

## 6. Riscos e recomendação objetiva

A tensão honesta, sem decidir pelo Joao: o Pacote 3 aprofunda o
fim de jogo de um jogo que **ninguém jogou ainda**. Cada fase
nova aumenta a superfície de balanceamento e de complexidade
inicial, e a lista de correções adiada (playtest, entrada do
jogador novo, servidor dormindo, primeiros jogadores) continua
sendo o gargalo para o jogo ter jogadores — não falta de
conteúdo cósmico. Dito isso, a arquitetura suporta o pacote, a
Fase 25 tem diferenciação real se for camada regional/rede (e
não um terceiro catálogo), e a Fase 29 é, ela mesma, uma fase de
consolidação/otimização bem-vinda.

**Aguardando autorização do Joao para iniciar a implementação
da Fase 25** — ou a decisão de intercalar antes algum item da
lista adiada.
