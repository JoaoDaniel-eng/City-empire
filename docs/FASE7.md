# City Empire — Fase 7: expansão comercial, multiplataforma e ecossistema

> **Estado real na abertura desta fase (14/12/2026).** O jogo acabou de subir:
> https://city-empire-6o3n.onrender.com (Render **free**, Virgínia), banco Neon
> **free**, repositório **público** https://github.com/JoaoDaniel-eng/City-empire,
> versão 1.1.1-beta subindo para **1.2.0-beta** nesta fase, **109 testes**
> automatizados na base da fase. **ZERO jogadores reais, ZERO receita, ZERO
> retenção medida, custo atual R$ 0.** Nenhum número comercial deste documento
> é métrica de produção. Toda afirmação sobre futuro, mercado ou comportamento
> de jogador está rotulada como **hipótese** ou **premissa de cenário**.
> Preços de serviços de terceiros **não** são citados de memória: onde um custo
> futuro existe, está escrito "confirmar no painel oficial" no momento da
> contratação. Nada aqui anuncia funcionalidade inexistente: **sem Google Play
> Billing ativo, sem iOS publicado, sem Steam, sem multiplayer em tempo real,
> sem anúncios, sem parcerias e sem comunidade existente.**

Fontes lidas para esta fase: `docs/GDD.md` (§2, §10–§15, §17–§19),
`docs/STATUS.md`, `docs/DEPLOY.md`, `docs/MONETIZACAO.md`, `docs/OPERACAO.md`,
`docs/ROADMAP.md`, `docs/GOOGLE-PLAY.md`, `store/descricoes.md`,
`store/LICENCA-ASSETS.md` (e, para lacunas de tradução, `docs/AUDITORIA-1.0.md`).

**Nota de integração.** Em paralelo a esta documentação, outro agente implementa
nesta fase: PWA instalável, landing page oficial (`/sobre` ou `/site` — rota
final a conferir na integração), códigos promocionais, programa de fidelidade,
melhorias cross-platform e métricas de negócio no painel admin. Este documento
os descreve como **implementados nesta fase** de forma genérica, sem afirmar
detalhes de interface, rotas exatas ou regras internas que não foram vistos por
quem escreveu. O coordenador confere cada item contra o código na integração e
corrige este texto se algo divergir — em caso de divergência, vale o código
testado, não este documento.

---

## (a) Auditoria comercial

### A.1 Estado real (fato, não hipótese)

| Item | Estado real em 14/12/2026 |
|---|---|
| Produto | Idle Tycoon + City Builder + simulação econômica, vertical, isométrico 2D cartoon, single-player offline como núcleo (GDD §2) |
| Conteúdo jogável | **53 edifícios** (catálogo completo incl. era futurista nível 7+), 4 regiões por cidade, **até 4 cidades** por império, gestores, missões diárias/semanais/permanentes, conquistas, eventos locais e online, cadeia produtiva, serviços, meio ambiente e crises com decisão |
| Online (quando conectado) | Contas (e-mail/senha e convidado), sincronização com resolução de conflito, eventos pelo relógio do servidor, rankings, amigos/visitas/presentes, **alianças, marketplace entre jogadores, ligas, diplomacia e central comunitária** — tudo assíncrono; **não** é multiplayer em tempo real |
| Offline | Jogo completo sem internet; progresso offline com teto de 8h e proteção contra manipulação de relógio |
| Distribuição hoje | Web pública no Render free (Virgínia); **sem** Google Play, **sem** App Store, **sem** Steam, **sem** domínio próprio |
| Monetização hoje | **Nenhuma.** Sem Billing, sem AdMob, sem compras, sem anúncios. Endpoint de verificação de compra preparado e honesto (responde sem creditar enquanto não há Google conectado — ver `docs/MONETIZACAO.md`) |
| Jogadores / receita / retenção | **0 / R$ 0 / não medida.** Só contas de teste da verificação de produção |
| Custo atual | **R$ 0** (Render free + Neon free). Limitações conhecidas: serviço free hiberna (primeira requisição pode demorar dezenas de segundos) e disco efêmero; banco no Neon |
| Qualidade verificada | 109/109 testes na base da fase; verificação visual headless; balanceamento por simulação automatizada — **sem playtest humano e sem aparelho Android real testado** |
| Idiomas | PT-BR/EN/ES na interface principal e nos edifícios, com lacunas conhecidas (ver seção c) |
| Repositório | Público, autorizado pelo Joao. Código visível a qualquer pessoa (ver seção j) |

### A.2 O que ainda não sabemos (e não fingimos saber)

- Se o ritmo de moedas/tempos de construção agrada a um jogador humano
  (só há simulação automatizada de sanidade e de 14 dias).
- Retenção em qualquer janela (D1/D7/D30), sessão média, ponto de abandono.
- Desempenho e toque em aparelhos Android reais, sobretudo de entrada.
- Se alguém pagaria por conveniência/cosmético neste jogo, e quanto.
- Qual canal traria os primeiros jogadores (busca, redes, indicação, loja).

### A.3 Hipóteses comerciais (rotuladas — a validar com dados reais)

- **H1 (hipótese):** o diferencial vendável é "city builder completo, justo e
  offline, sem anúncio forçado e sem pay-to-win" — atrativo para quem se
  frustrou com idle games agressivos. Validação: playtest + primeiros
  jogadores reais e feedback qualitativo.
- **H2 (hipótese):** jogar direto no navegador/PWA, sem instalar loja, reduz
  fricção para os primeiros testadores. Validação: taxa de quem abre o link e
  de fato começa uma cidade (métrica agregada, seção h).
- **H3 (hipótese):** alianças/marketplace/ligas aumentam retorno de quem já
  gosta do núcleo solo — mas só depois que o núcleo solo reter alguém.
  Validação: retenção de jogadores solo vs. com aliança, quando houver base.
- **H4 (hipótese):** cosméticos/temas e conveniência suave podem monetizar sem
  quebrar a justiça, **se** um dia houver Billing e economia validada.
  Validação: impossível antes de conta Play + Billing + jogadores reais.
- **H5 (hipótese):** PT-BR é o mercado de partida natural (autor, idioma
  completo, suporte direto); EN/ES ampliam alcance só após fechar as lacunas
  de tradução. Validação: origem dos primeiros jogadores e feedback por idioma.
- **H6 (hipótese):** o maior risco comercial imediato não é concorrência, é
  **ninguém ficar sabendo** e/ou **primeira impressão ruim** (serviço free
  acordando devagar, ritmo não testado). Validação: playtest e primeiros
  acessos reais.

### A.4 Oportunidades classificadas

Prioridade = ordem recomendada de ataque. Custo/risco/benefício são
**qualitativos** (baixo/médio/alto), não estimativas financeiras.

| # | Oportunidade | Prioridade | Custo | Risco | Benefício esperado (hipótese) | Pré-requisito |
|---|---|---|---|---|---|---|
| 1 | Playtest humano (Joao + conhecidos) e ajuste de ritmo/toque | **P0** | Baixo (tempo) | Baixo | Alto — sem isso, todo o resto é chute | Nenhum; depende do Joao |
| 2 | Divulgação inicial honesta (link web/PWA, textos prontos em `marketing/`) | **P0** | Baixo | Baixo | Médio — primeiros jogadores reais e feedback | Playtest mínimo; decisão do Joao sobre onde divulgar |
| 3 | PWA instalável + landing oficial (implementados nesta fase) | P0 | Baixo (já feito na fase) | Baixo | Médio — fricção menor, página compartilhável | Conferência na integração |
| 4 | Métricas agregadas no admin (implementadas nesta fase) | P0 | Baixo | Baixo (LGPD: agregado) | Alto — transforma hipótese em dado | Conferência na integração |
| 5 | Fechar lacunas EN/ES dos painéis novos | P1 | Médio (tempo/tradução) | Baixo | Médio — pré-condição p/ divulgar fora do Brasil | Inventário de textos (seção c) |
| 6 | Google Play: conta de desenvolvedor + AAB via Capacitor, testes internos/fechados | P1 | Médio (taxa da loja — confirmar no painel oficial — + tempo) | Médio (revisão da loja, aparelhos reais) | Alto — canal principal do gênero mobile (hipótese) | Conta do Joao, aparelhos reais, `docs/GOOGLE-PLAY.md` |
| 7 | Domínio próprio + página de suporte/privacidade estável | P1 | Baixo–médio (registrador — confirmar no painel oficial) | Baixo | Médio — confiança, links que não mudam, exigência prática das lojas | Decisão e compra pelo Joao |
| 8 | Códigos promocionais + fidelidade saudável (implementados nesta fase) | P1 | Baixo | Baixo–médio (abuso, se mal limitado) | Médio — ferramenta p/ criadores/comunidade quando existirem | Regras da seção d/g; limites anti-abuso |
| 9 | Programa de criadores/comunidade (estrutura pronta, seção d) | P2 | Baixo | Médio (transparência, moderação) | Médio (hipótese) | Jogadores reais primeiro; ativar sob demanda |
| 10 | Billing justo (conveniência/cosmético) | P2 | Médio | Alto se apressado (justiça, reembolso, políticas) | Incerto (hipótese H4) | Play + economia validada + `docs/MONETIZACAO.md` completo |
| 11 | Anúncios recompensados opcionais | P3 | Médio | Médio (políticas, consentimento) | Incerto | AdMob, consentimento (UMP), decisão do Joao |
| 12 | iOS (App Store) | P3 | Alto (conta Apple paga + Mac/Xcode — confirmar no painel oficial) | Médio | Incerto | PWA como ponte; demanda medida |
| 13 | PC empacotado (Electron/Tauri) e/ou Steam | P3 | Médio–alto | Médio | Incerto | PWA no PC agora; demanda medida |
| 14 | Parcerias/licenciamento de marca | P3 | Variável | Alto sem base | Incerto | Marca registrada/protegida e audiência real |

Leitura honesta da tabela: **P0 é aprender** (playtest, primeiros jogadores,
métrica), não vender. Qualquer item P2/P3 antes de retenção medida é
especulação e deve esperar.

---

## (b) Análise multiplataforma (sem iniciar portabilidade nesta fase)

Regra do GDD (§19): preparar para tablet/PC sem atrasar o Android. Esta fase
**analisa e prepara** (PWA + melhorias cross-platform genéricas); **não**
inicia port nativo para iOS/PC/Steam.

Base técnica que favorece tudo abaixo (fato): cliente web em JavaScript +
Canvas 2D, **zero dependências de runtime do jogo**, arquivo único gerado por
build, layout vertical pensado para celular, qualidade adaptativa, escala de
interface e economia de bateria configuráveis, save local versionado e
sincronização opcional com o mesmo backend para qualquer cliente web.

### B.1 Android celular (plataforma inicial — estado atual)

- **Hoje:** jogável no navegador e, nesta fase, instalável como **PWA**.
  Empacotamento via **Capacitor** está configurado (`capacitor.config.json`,
  appId `com.cityempire.game`), mas **nenhum AAB/APK foi gerado**: este
  ambiente não tem Java/Android SDK. Publicação na Google Play depende da
  conta de desenvolvedor do Joao e de teste em aparelhos reais
  (`docs/GOOGLE-PLAY.md`).
- **Adaptações pendentes:** matriz de aparelhos reais (entrada/intermediário/
  topo, Android antigo e atual), desempenho com cidade grande, vibração,
  retorno do segundo plano, notificações push (hoje só caixa interna).
- **Distribuição:** link web/PWA agora; Play (interno → fechado → aberto →
  produção gradual) quando o Joao abrir a conta.

### B.2 Tablet Android

- **Viabilidade:** alta (hipótese fundamentada na base web responsiva; já há
  captura de verificação em 768×1024, `screenshots/29-mapa-tablet-768x1024.png`).
  Caminhos: **PWA** (imediato, mesmo código) e depois o mesmo **Capacitor**
  do celular, declarando suporte a tablet na loja.
- **Custos qualitativos:** baixos no PWA (tempo de ajuste/teste); médios se
  houver layout dedicado de tela grande.
- **Adaptações:** aproveitar largura extra sem quebrar o vertical — painéis
  laterais em vez de folhas de tela cheia, grade de construção mais larga,
  HUD sem esticar; testar retrato e paisagem; alvos de toque continuam
  grandes (tablet também é toque).
- **Controles:** toque/pinça como no celular; caneta, se houver, funciona como
  ponteiro — nenhum controle exclusivo deve ser exigido.
- **Publicação/distribuição:** mesma ficha da Play (capturas de tablet se a
  loja pedir — confirmar requisitos vigentes no console) e mesmo PWA.

### B.3 iOS (iPhone/iPad)

- **Estado real: não publicado, sem conta Apple, sem Mac/Xcode neste
  ambiente.** Build e envio para a App Store exigem, na prática, conta Apple
  Developer **paga** (valor: confirmar no painel oficial da Apple) e um Mac
  com Xcode para compilar/assinar/enviar — nenhum dos dois existe aqui.
- **Ponte agora: PWA** no Safari (adicionar à tela de início). Limitações
  honestas do PWA no iOS a verificar em aparelho real: instalação manual
  (sem prompt automático como no Android), armazenamento local sujeito a
  políticas do Safari, notificações push com restrições próprias da
  plataforma. Nada disso foi testado em iPhone real ainda.
- **Caminho futuro (se houver demanda medida):** Capacitor iOS a partir do
  mesmo código web, conta Apple do Joao, Mac (próprio, emprestado ou serviço
  de build na nuvem — custo e condições: confirmar no painel oficial de cada
  provedor), revisão da App Store, e regras próprias de compra dentro do app
  (Billing da Apple, não o do Google) se um dia houver monetização.
- **Adaptações:** áreas seguras (notch/barra de gestos), gestos do sistema
  não conflitarem com arrastar/zoom do mapa, tamanhos de tela iPhone/iPad.
- **Risco:** médio–alto para um projeto solo sem base de jogadores: custo
  fixo recorrente da conta + manutenção de mais uma loja. **Recomendação:
  só com demanda iOS medida** (ex.: pedidos reais de jogadores), nunca por
  antecipação.

### B.4 PC Windows

- **Agora: PWA** instalável pelo navegador (janela própria, ícone, offline),
  sem custo de loja e sem instalador para assinar. O layout vertical continua
  utilizável em janela estreita; em tela larga, o jogo deve centralizar com
  margens em vez de esticar a interface (melhorias cross-platform desta fase
  tratam disso de forma genérica — conferir na integração).
- **Controles:** mouse (arrastar mapa, roda para zoom — já suportado),
  teclado como atalho opcional futuro (ex.: centralizar, fechar painel);
  nenhum atalho pode ser obrigatório. Hover pode mostrar dica, mas toque
  continua sendo a referência de desenho.
- **Depois, só com demanda (hipótese de caminho):**
  - **Tauri** — instalador leve reaproveitando o código web; exige toolchain
    própria e assinatura de código para não assustar o Windows
    (certificado: confirmar condições no painel oficial da autoridade).
  - **Electron** — mais pesado, ecossistema maduro; mesmo tema de assinatura.
  - **Steam** — loja de PC com taxa de entrada e processo próprio
    (confirmar no painel oficial do Steamworks), expectativas de público de
    PC (tela larga, teclado/mouse, conquistas Steam) e suporte contínuo.
    **Não há página Steam, não prometer.**
- **Distribuição hoje:** link/PWA. Microsoft Store e instalador direto são
  opções futuras a avaliar com demanda, não compromissos.

### B.5 Resumo comparativo

| Plataforma | Viabilidade hoje | Custo qualitativo | Principal adaptação | Publicação |
|---|---|---|---|---|
| Android celular | Alta (web/PWA; Capacitor configurado, sem AAB) | Baixo agora; médio p/ Play | Aparelhos reais, desempenho | Web/PWA já; Play depende do Joao |
| Tablet Android | Alta (PWA) | Baixo | Layout de tela larga | Mesmo PWA/Play |
| iOS | Média via PWA; baixa nativo sem Mac/conta | Alto (conta paga + Mac) | Áreas seguras, limites do Safari | App Store só com demanda medida |
| PC Windows | Alta via PWA | Baixo agora; médio–alto empacotado/Steam | Mouse/teclado opcionais, janela larga | Link/PWA já; Steam só com demanda |

---

## (c) Plano de internacionalização

### C.1 Estado real PT/EN/ES

- **Traduzido (fato, `docs/AUDITORIA-1.0.md` + STATUS):** interface principal,
  menus, painéis de título, construção, missões permanentes/conquistas e os
  edifícios do catálogo original em **PT-BR, EN e ES**; arquitetura de i18n
  preparada para novos idiomas (GDD §14).
- **Lacunas conhecidas (fato):** relatórios detalhados dinâmicos, painel
  Online, descrições antigas do histórico já gravadas, textos de
  gestores/crises/eventos, missões diárias/semanais geradas — e, por
  consequência, os textos das Fases 5–7 (império, alianças, marketplace,
  ligas, diplomacia, comunidade, era futurista, promo/fidelidade/landing)
  nascem em PT-BR até serem traduzidos. **Não divulgar EN/ES como "completo"
  enquanto isso durar**; a descrição da loja deve refletir o estado real.
- **Qualidade:** traduções atuais são do projeto, sem revisão profissional e
  sem falantes nativos testando. Erros de tom/termo são prováveis (hipótese
  prudente) e devem ser corrigidos com feedback.

### C.2 Ordem de trabalho recomendada

1. Inventariar **todas** as strings visíveis fora do i18n (incl. servidor:
   notícias, e-mails futuros, mensagens de erro) e trazê-las para as tabelas
   de idioma — sem texto solto no código.
2. Fechar EN e ES dos painéis das Fases 5–7; revisar termos-chave
   (moedas/gemas/fichas, gestores, alianças) com glossário único por idioma.
3. Testar cada idioma em tela estreita (texto alemão/espanhol costuma crescer;
   EN/ES já servem de alerta) e com números/datas formatados por locale.
4. Só então divulgar fora do Brasil e atualizar `store/descricoes.md`/press kit.

### C.3 Próximos idiomas (hipótese de potencial, sem dado próprio)

Sem nenhum jogador real, qualquer ranking é **hipótese** baseada em tamanho
geral de mercado mobile e proximidade de tradução — a confirmar com dados de
origem dos jogadores antes de investir:

- **Hipótese:** francês e alemão como próximos europeus (mercados mobile
  grandes, tradução latina/alfabeto latino, sem RTL).
- **Hipótese:** italiano e português de Portugal (variante) como extensões
  baratas a partir de ES/PT-BR.
- **Hipótese:** japonês/coreano têm mercado forte para city builder/idle, mas
  custo de tradução/localização e expectativas de qualidade são altos —
  só com receita ou parceria que pague tradução profissional.
- **Adiar:** idiomas RTL (árabe/hebraico) e scripts complexos até a interface
  provar suporte (direção de layout, fontes) — não prometer.

Critério de decisão, quando houver dado: idioma entra se houver jogadores
reais pedindo/chegando daquele país **e** orçamento de tradução + revisão.
Tradução automática crua sem revisão humana não entra em lançamento.

### C.4 Localização além do texto

- **Moedas e preços:** hoje não há preço real. Se Billing entrar, preços são
  definidos por país na loja (Google/Apple convertem e tratam impostos —
  confirmar regras vigentes no console); moedas/gemas do jogo são fictícias e
  não devem imitar moeda real de nenhum país.
- **Números e datas:** formatar por locale (separador de milhar/decimal,
  ordem de data, 12h/24h) usando as APIs do navegador (`Intl`) em vez de
  formato fixo brasileiro; durações e "tempo restante" traduzidos.
- **Fusos horários:** eventos online já usam o relógio do servidor (fato);
  a interface deve mostrar início/fim no fuso do jogador e deixar claro o
  horário de referência. Resets diários/semanais precisam de regra explícita
  por fuso antes de divulgar globalmente.
- **Eventos regionais/sazonais:** calendário atual é genérico
  (semanal/mensal/sazonal/comunidade). Datas festivas variam por país;
  evento "de Natal" ou junino não deve ser imposto a quem não celebra —
  preferir temas neutros (estações, construção, aniversário do jogo) e
  tratar festas locais como conteúdo opcional/rotulado, com sensibilidade
  cultural revisada por falante do lugar.
- **Nomes e conteúdo:** nomes de cidades/regiões/personagens (Marta, Rui, Lia,
  Otto) são próprios do jogo; avaliar se algum nome soa mal em outro idioma
  antes de lançar nele. Humor e referências brasileiras dos textos devem ser
  adaptados, não traduzidos ao pé da letra.
- **Atendimento/suporte:** hoje suporte é ticket dentro do jogo, respondido
  pelo Joao em PT-BR. Antes de divulgar em EN/ES, definir: idiomas atendidos,
  prazo honesto de resposta, modelos de resposta e o que fazer com ticket em
  idioma não atendido (responder com tradução assistida e transparência).
  Não prometer suporte 24h nem em idiomas que ninguém fala.
- **Tradução profissional como custo futuro:** quando houver receita ou
  decisão de expandir, orçamento para tradutor/revisor por idioma (valor por
  palavra/pacote: cotar com profissionais/agências; não inventar preço aqui),
  incluindo loja, press kit, privacidade/termos e suporte — documento legal
  traduzido exige revisão jurídica local, não só linguística.

---

## (d) Marketing sustentável, comunidade e criadores

### D.1 Princípios

- **Verdade como estratégia:** divulgar só o que existe (53 prédios, até 4
  cidades, offline completo, online assíncrono com alianças/marketplace quando
  conectado, PT/EN/ES parcial). Sem "milhares de jogadores", sem avaliação
  inventada, sem captura de outro jogo, sem trailer fingindo gameplay que não
  existe (roteiro em `marketing/ROTEIRO-TRAILER-30S.md` é roteiro, não vídeo).
- **Sem compra de audiência duvidosa:** nada de bots, reviews compradas,
  fazendas de clique ou spam em comunidades alheias. Crescimento lento e real
  vale mais que número falso — e número falso quebra a confiança e as regras
  das lojas.
- **Custo zero primeiro:** canais orgânicos e o próprio produto (landing,
  PWA, códigos promocionais, fidelidade) antes de qualquer mídia paga.
  Mídia paga só com retenção medida e teto de gasto definido pelo Joao.
- **Quem divulga é o Joao:** este kit entrega textos prontos
  (`marketing/`); publicar, onde e quando, é decisão dele. Nada foi postado
  por esta fase.

### D.2 Estratégia por etapa (gatilhos, não datas)

1. **Pré-divulgação:** playtest do Joao e de conhecidos; corrigir ritmo,
   toque e primeira impressão (incl. aviso honesto de que o servidor free
   pode demorar a acordar na primeira visita — o offline não depende dele).
2. **Lançamento suave (soft launch web):** link público + landing + PWA,
   textos de `marketing/REDES-SOCIAIS.md`, convite a feedback por ticket/
   sugestão dentro do jogo. Meta: primeiros jogadores reais e aprendizado,
   não volume.
3. **Iteração pública:** notas de atualização honestas (notícias dentro do
   jogo já existem), calendário de conteúdo existente, correções visíveis.
   Cada atualização vira um post curto e verdadeiro.
4. **Loja (quando existir):** Google Play com testes internos/fechados antes
   de produção gradual (`docs/GOOGLE-PLAY.md`); press kit atualizado com a
   ficha real da loja.
5. **Expansão:** EN/ES completos → divulgação internacional; criadores e
   competições (abaixo) quando houver comunidade real para participar.

### D.3 Programa de comunidade — estrutura pronta para ativar

**Não existe comunidade hoje.** O que existe é infraestrutura no jogo
(central comunitária com sugestões/votos/denúncia/moderação, notícias,
tickets, alianças, ligas) e esta estrutura documental para ativar **quando**
houver jogadores:

- **Canais:** começar dentro do jogo (notícias, sugestões, tickets). Canal
  externo (ex.: Discord/WhatsApp/Telegram) só se o Joao quiser moderar —
  canal sem moderação vira problema, não comunidade.
- **Regras públicas mínimas:** respeito, sem spam/link de golpe, sem venda de
  conta/moeda, sem assédio, sem conteúdo impróprio para o público do jogo;
  denúncia e bloqueio já existem no jogo; moderação com advertência →
  silêncio → suspensão e apelação auditável (já implementado na Fase 6).
- **Transparência:** decisões de balanceamento e correções anunciadas nas
  notícias; sugestões passam por triagem (categoria + votos) sem promessa de
  implementação automática (governança já em `docs/ROADMAP.md`).
- **Acesso antecipado controlado:** grupo pequeno de testadores (Play teste
  fechado ou link web) com termo simples: é beta, pode quebrar, feedback é
  bem-vindo, recompensa é cosmética/registro de pioneiro — nunca vantagem
  competitiva permanente. Sem vender acesso antecipado como produto enquanto
  não houver loja/Billing.
- **Competições de construção (quando houver base):** tema + prazo + critério
  público (ex.: cidade mais bonita, melhor satisfação com orçamento X),
  inscrição por captura/visita à cidade, júri declarado (Joao e/ou voto da
  comunidade com anti-fraude básico), prêmios dentro do jogo (moedas/gemas/
  cosmético/emblema) via código promocional ou crédito do servidor — sem
  prêmio em dinheiro sem regra jurídica própria. Resultado publicado com as
  cidades vencedoras (com permissão dos donos).
- **Códigos promocionais (implementados nesta fase, uso regrado):** código
  com validade, limite de usos e recompensa modesta e igual para quem usa;
  um código por campanha/criador para medir origem de forma agregada;
  nunca código que dê vantagem competitiva exclusiva ou que simule desconto
  de compra real inexistente. Abuso (vazamento em massa, farm de contas)
  deve ser limitado por conta e monitorado no admin.

### D.4 Programa de criadores — estrutura pronta para ativar

**Não há criador parceiro hoje.** Modelo pronto em `marketing/CRIADORES.md`:

- Convite honesto: jogo novo, beta, sem audiência prometida, sem pagamento
  fingido. Se um dia houver pagamento/benefício, é publicidade e deve ser
  **declarada** pelo criador conforme as regras da plataforma e da lei
  (transparência comercial é inegociável).
- Benefícios possíveis sem pay-to-win: código promocional próprio para a
  audiência (recompensa modesta e igual), acesso antecipado a teste fechado,
  emblema cosmético de criador, conversa direta de feedback.
- Proibido: pedir review positiva, esconder que é divulgação, prometer
  recurso que não existe, usar captura de outra versão como se fosse atual.
- Medição: origem por código/link, de forma agregada; sem rastrear indivíduo
  além do necessário (seção h).

---

## (e) Monetização complementar avaliada (nada ativado)

**Estado real: nenhuma monetização ativa.** Qualquer item abaixo exige, antes:
economia validada por jogadores reais, Google Play Billing oficial (e/ou
Billing da Apple, se iOS um dia existir), validação no servidor, restauração
testada e tratamento de reembolso — o caminho completo está em
`docs/MONETIZACAO.md`, incluindo produtos já reservados no servidor
(gemas, pacote inicial, VIP permanente, passe de temporada, remover anúncios)
com preços apenas **sugeridos**, a confirmar no Play Console. Princípios do
GDD (§13) valem para tudo: sem anúncio forçado, sem pay-to-win abusivo,
conteúdo essencial sem pagamento, nunca simular compra.

| Opção complementar | Avaliação | Risco à justiça | Condição para existir |
|---|---|---|---|
| Cosméticos (temas de fachada por cidade já existem como personalização; skins de edifício, emblemas, molduras de perfil) | **Preferida (hipótese H4):** vende expressão, não poder | Baixo, se 100% visual | Billing + catálogo cosmético real no jogo |
| Temas sazonais cosméticos (estações, festas neutras) | Boa, com retorno em ocasiões futuras (GDD §10) e sem escassez manipulativa | Baixo | Idem; sem contagem regressiva enganosa |
| Expansões opcionais de conteúdo (nova região/civilização/campanha) | Possível no longo prazo; conteúdo essencial do núcleo continua grátis | Médio — vigiar fronteira "essencial" | Conteúdo pronto e testado; nunca vender promessa |
| Conveniência suave (acelerar construção já usa gemas do jogo; VIP com bônus suaves já planejado) | Aceitável dentro do plano existente | Médio — bônus não pode virar requisito | Balanceamento com dados reais; tetos claros |
| Passe de temporada (grátis + premium, GDD §10) | Planejado; trilha grátis digna, premium só acelera/cosmético | Médio | Temporadas reais operadas; sem FOMO punitivo |
| Anúncios recompensados opcionais | Planejado em `docs/MONETIZACAO.md`; só voluntários | Baixo–médio (políticas/consentimento) | AdMob + consentimento (UMP) + decisão do Joao |
| Parcerias/licenciamento (marca em produto, evento patrocinado, licenciar o jogo) | **Não agora:** sem audiência nem marca registrada, não há o que licenciar de forma séria | Alto sem base (contrato, imagem) | Audiência real + PI protegida (seção j) + assessoria jurídica |
| Assinatura | Citada no GDD como possibilidade; **não recomendada** antes de provar retenção mensal | Médio (cobrança recorrente exige suporte/reembolso maduros) | Retenção medida + Billing de assinatura testado |

Fora de cogitação (registrado para não voltar como "ideia"): caixa de saque
com dinheiro real, moeda comprável revendável entre jogadores por dinheiro,
vantagem competitiva exclusiva paga, anúncio forçado/intersticial, "pague para
não perder progresso" e qualquer mecânica que puna quem não paga ou quem fica
dias sem entrar.

---

## (f) Ecossistema oficial — agora vs. planejado

### Implementado até aqui (incl. nesta fase, a conferir na integração)

- **Jogo web/PWA:** núcleo offline completo; PWA instalável implementado nesta
  fase (ícone, tela de início, uso offline do cliente).
- **Landing oficial:** página de apresentação implementada nesta fase
  (`/sobre` ou `/site` — rota final na integração), com descrição honesta,
  capturas reais e link para jogar.
- **Notícias dentro do jogo:** avisos e notas de atualização pelo servidor.
- **Rankings:** validados no servidor (nível/população/desenvolvimento/
  economia/conquistas/evento, alianças, ligas).
- **Suporte:** tickets e feedback dentro do jogo; denúncias com moderação e
  apelação; exclusão e exportação de dados da conta (LGPD).
- **Códigos promocionais:** implementados nesta fase, com regras de uso na
  seção d.3.
- **Programa de fidelidade:** implementado nesta fase conforme especificação
  saudável da seção g.
- **Métricas no admin:** métricas de negócio agregadas implementadas nesta
  fase (seção h), somando-se ao monitoramento operacional da Fase 6.
- **Kit de marketing:** `marketing/` (press kit, roteiro de trailer de 30s,
  textos de redes sociais, convite a criadores, lista de capturas reais).

### Planejado (não existe — não anunciar como existente)

- Ficha na Google Play e, um dia, App Store/Steam (seções b).
- Domínio próprio, e-mail de suporte público estável, página web de
  solicitação de exclusão de conta (exigência prática da Play).
- Login com Google, recuperação por e-mail (SMTP), notificações push.
- Canal externo de comunidade e programa de criadores **ativos** (estrutura
  pronta na seção d; ativação depende de jogadores e do Joao).
- Billing/anúncios (seção e), tradução profissional e novos idiomas (seção c).
- Trailer produzido (hoje só roteiro), site com blog/press área além da
  landing, wiki da comunidade.

---

## (g) Programa de fidelidade — especificação saudável

Implementado nesta fase (detalhes de interface a conferir na integração);
esta é a especificação que a implementação deve respeitar:

- **Objetivo:** reconhecer quem volta e quem constrói, sem transformar o jogo
  em obrigação diária. Fidelidade premia presença acumulada, nunca pune
  ausência.
- **Marcos saudáveis (exemplos de desenho):** primeira cidade fundada,
  marcos de população/nível, primeira aliança, cidades fundadas no império,
  missões/eventos concluídos, tempo de conta (ex.: 7/30/90 dias de conta,
  contados do cadastro — não de dias consecutivos), participação em
  competição de construção. Recompensas modestas e previsíveis: moedas,
  gemas em pequena quantidade, fichas, cosmético/emblema de pioneiro/veterano.
- **Sem streak punitivo:** proibido zerar progresso por faltar um dia, perder
  recompensa já ganha por ausência, ou contagem regressiva que gere culpa.
  Se houver bônus de retorno, ele **soma** para quem volta depois de pausa
  (boas-vindas de volta), em vez de punir quem saiu. Progresso offline já
  respeita teto de 8h sem punição adicional.
- **Sem vantagem competitiva:** fidelidade não compra ranking, não acelera
  além do que qualquer jogador obtém jogando e não é vendida. Marcos devem
  ser alcançáveis 100% grátis, no ritmo de cada um.
- **Transparência:** regras, marcos e recompensas visíveis dentro do jogo;
  mudança de regra vale para o futuro, sem tirar o já conquistado.
- **Anti-abuso proporcional:** recompensa creditada pelo servidor quando
  online (idempotente, sem duplicar), limites por conta; sem vigilância
  invasiva para "provar" presença.
- **Acessibilidade:** nenhum marco exige horário específico, sessão longa ou
  reflexo rápido; quem joga 10 minutos por semana também progride.

---

## (h) Métricas de negócio — o que medir (LGPD, agregado)

Métricas de negócio no admin implementadas nesta fase (a conferir na
integração), sobre a base operacional da Fase 6 (saúde, latência p95, erros,
alertas). Princípio: **medir o jogo, não vigiar o jogador.**

### O que medir (agregado, por dia/semana)

- **Aquisição:** visitas à landing, inícios de cidade, cadastros (convidado
  vs. e-mail), origem por código promocional/campanha — contagens, sem perfil
  individual de navegação.
- **Ativação:** % de quem começa e conclui o tutorial/primeiros edifícios;
  tempo até a primeira coleta (mediana agregada).
- **Retenção:** coortes D1/D7/D30 agregadas (quantos de uma safra voltaram),
  jogadores ativos diários/semanais/mensais (DAU/WAU/MAU) como contagem.
- **Engajamento:** sessões por jogador ativo (mediana), nível/população
  médios das cidades sincronizadas, uso de alianças/marketplace/eventos
  (contagens de participação).
- **Economia do jogo:** telemetria já existente (moedas/gemas emitidas e
  consumidas, inflação) para balanceamento — nunca para induzir gasto.
- **Qualidade:** erros do cliente/servidor, conflitos de sync, tickets por
  categoria, satisfação da pesquisa dentro do jogo (agregada).
- **Receita (futuro, hoje R$ 0):** só existirá com Billing; medir conversão e
  receita de forma agregada a partir dos relatórios oficiais da loja, sem
  rastrear indivíduo fora do necessário para entregar a compra.

### Regras de privacidade (LGPD)

- Coletar o **mínimo** necessário; preferir contador agregado a evento
  individual; sem identificador de publicidade, sem fingerprint, sem venda
  ou compartilhamento de dados para marketing de terceiros.
- Base legal e finalidade descritas em `docs/PRIVACIDADE.md`; exclusão e
  exportação de dados já existem na conta e devem cobrir qualquer dado novo
  de métrica ligado a uma conta.
- Painel admin mostra agregados; acesso a dado individual só para suporte/
  moderação com motivo, registrado em auditoria (como já é na operação).
- Experimentos A/B seguem a regra da Fase 6: determinísticos, éticos,
  registrados com hipótese/métrica/resultado — nunca para induzir gasto nem
  para testar preço de forma enganosa.
- Retenção de dados de métrica com prazo definido e descarte; revisar a cada
  release relevante (`docs/OPERACAO.md`).

### Como usar (e como não usar)

Usar para responder: o tutorial funciona? quem chega fica? onde trava? qual
campanha trouxe jogador que ficou? **Não** usar para: pressionar retorno com
notificação manipulativa, segmentar quem "quase pagou", ou declarar sucesso
com número de vaidade (download sem retenção não é sucesso).

---

## (i) Projeções financeiras — cenários com premissas explícitas

**Fato de partida: receita R$ 0, custo R$ 0, jogadores 0.** O que segue é
**aritmética de cenários sob premissas declaradas**, não previsão. Nenhuma
premissa abaixo foi medida neste jogo; todas são hipóteses para o Joao
enxergar ordens de grandeza e gatilhos de custo. Preços de serviços de
terceiros não são inventados: "confirmar no painel oficial".

### Premissas comuns

- Receita só existe se **todas** estas condições ocorrerem: conta Google Play
  (e/ou outra loja) ativa, Billing oficial integrado e testado, economia
  validada, jogadores reais retidos. Sem isso, receita = R$ 0 em qualquer
  cenário — que é o cenário real de hoje.
- Fórmula ilustrativa: `receita bruta mensal ≈ MAU × % que paga no mês ×
  ticket médio mensal de quem paga`. Desse bruto ainda saem: taxa da loja,
  impostos e reembolsos (percentuais e regras: confirmar no painel oficial da
  loja e com contabilidade) — ou seja, o líquido é **menor** que a fórmula.
- Custos crescem por **gatilhos de uso**, não por calendário (seção i.2).

### I.1 Três cenários ilustrativos (hipóteses, não promessas)

| Cenário | Premissas declaradas (hipótese) | Aritmética ilustrativa | Leitura honesta |
|---|---|---|---|
| **Conservador** | Divulgação orgânica pequena; MAU na casa das dezenas/centenas; conversão a pagante próxima de zero ou sem Billing no período | Receita ≈ R$ 0 a valores simbólicos; custo R$ 0 (planos free) | É o cenário mais provável no curto prazo e o único compatível com os dados de hoje (zero). Sucesso aqui = aprender e reter os primeiros |
| **Intermediário** | Play publicada, retenção comprovada em coortes, MAU na casa dos milhares, % pequena de pagantes, ticket médio baixo (conveniência/cosmético) | Ex.: 5.000 MAU × 2% × R$ 15 ≈ R$ 1.500/mês brutos **antes** de taxa da loja/impostos/reembolsos | Pagaria custos de infra paga e domínio com folga **se** as premissas se confirmarem — nenhuma se confirmou ainda |
| **Otimista** | Descoberta orgânica forte ou destaque de loja, MAU na casa das dezenas de milhares, conversão e ticket um pouco maiores, EN/ES completos | Ex.: 50.000 MAU × 3% × R$ 20 ≈ R$ 30.000/mês brutos antes de deduções | Exige tudo dar certo ao mesmo tempo (produto, retenção, loja, divulgação). Tratar como teto ilustrativo, nunca como meta prometida |

Os números de MAU, conversão e ticket são **inventados para a conta** e
rotulados como tal; não vêm de benchmark citado nem de dado do jogo. Quando
houver MAU e retenção reais, substituir as premissas pelos valores medidos e
refazer a conta — antes disso, qualquer "projeção" mais precisa seria falsa
precisão.

### I.2 Custos atuais e gatilhos de custo futuro

| Item | Hoje | Gatilho para passar a custar | Valor |
|---|---|---|---|
| Render (serviço web) | R$ 0 (free, Virgínia; hiberna sem uso) | Latência/sono prejudicando jogadores reais, ou necessidade de escala | Confirmar no painel oficial do Render |
| Neon (Postgres) | R$ 0 (free) | Banco/compute perto do limite do plano free, backup/retenção maior | Confirmar no painel oficial do Neon |
| Domínio próprio | Não há (usa subdomínio do Render) | Decisão de marca/loja; links estáveis | Confirmar no registrador escolhido |
| Conta Google Play Developer | Não há | Decidir publicar na Play | Taxa única — confirmar no painel oficial |
| Conta Apple Developer + Mac/Xcode | Não há | Demanda iOS medida (seção b.3) | Recorrente — confirmar no painel oficial da Apple |
| Steam | Não há | Demanda PC medida (seção b.4) | Confirmar no painel oficial do Steamworks |
| Tradução profissional/revisão | Não há (tradução do projeto) | Expandir idioma ou divulgar EN/ES a sério | Cotar com profissionais; sem preço inventado |
| E-mail transacional (SMTP), push, monitoramento externo | Não há | Recuperação por e-mail, push, uptime externo virarem necessários | Confirmar no painel oficial de cada provedor |
| Registro de marca (INPI) e assessoria jurídica/contábil | Não há | Proteger nome/logo antes de investir em divulgação paga (seção j) | Taxas oficiais e honorários a confirmar |
| Mídia paga | R$ 0 | Só com retenção medida e teto definido pelo Joao | Definido pelo Joao, nunca automático |

Regra de operação (já vigente): **só contratar com demanda medida** — alerta
de latência/erro, crescimento do banco e jogadores reais são o gatilho, não
achismo. Revisar uso/custo nos painéis semanalmente no beta.

### I.3 Riscos financeiros

- **Custo fixo antes de receita:** conta Apple, domínio, infra paga e
  tradução são custos certos contra receita hipotética — sequenciar depois
  de retenção medida.
- **Dependência de plano free:** limites podem mudar e o sono do serviço
  prejudica a primeira impressão; mitigação é gatilho claro para plano pago,
  não pagamento preventivo sem uso.
- **Taxas e impostos de loja:** o líquido é menor que o bruto; preço final ao
  jogador e repasse seguem regras da loja e do país — confirmar antes de
  precificar qualquer produto.
- **Reembolso e fraude:** compra real exige processo de reembolso/suporte;
  sem ele, custo de atendimento e risco de conta na loja.
- **Tempo do Joao é custo real:** suporte, moderação e divulgação consomem
  horas; cenário que exige operação diária intensa precisa caber na rotina
  dele ou não é sustentável, mesmo com receita.

---

## (j) Propriedade intelectual

### J.1 Inventário de ativos (fato)

| Ativo | Origem/estado |
|---|---|
| Nome **City Empire** e identidade visual (logotipo/símbolo, paleta, telas) | Criados para o projeto; **sem registro de marca afirmado** (ver j.3) |
| Ícone do app (192/512) e gráfico de destaque 1024×500 | Gerados por código próprio (`tools/make-assets.mjs`), sem material de terceiros — `store/LICENCA-ASSETS.md` |
| Arte do jogo (edifícios, mapa isométrico, personagens, efeitos) | Desenhada por código do projeto em Canvas 2D, sem assets externos |
| Personagens **Marta** (assessora da introdução), **Rui, Lia e Otto** (narrativa/decisões) | Criados para o projeto; nomes e textos nos dados/docs do repositório |
| Sons/música | Gerados por código (WebAudio) no próprio projeto; nenhum arquivo de áudio de terceiros |
| Código do jogo e do servidor | Autoral do projeto, em repositório público (ver j.4) |
| Documentação (GDD, STATUS, esta fase, press kit etc.) | Autoral do projeto; GDD é documento do Joao preservado no repo |
| Capturas de tela (`screenshots/`, `store/capturas/`) | Capturas reais do próprio jogo |
| Textos PT/EN/ES | Tradução do projeto, sem revisão profissional ainda |

### J.2 Licenças de terceiros (fato)

- **Jogo (cliente): zero dependências de runtime** — JavaScript + Canvas 2D
  puros, sem biblioteca, fonte ou asset de terceiros embarcado.
- **Servidor:** depende de **`pg`** (driver Postgres) em produção; **`pg-mem`**
  apenas como dependência de desenvolvimento/teste (não vai para o jogador).
  Ambas são bibliotecas de código aberto de terceiros usadas conforme suas
  licenças — manter os avisos de licença ao redistribuir e conferir a licença
  vigente de cada uma no repositório oficial antes de qualquer distribuição
  comercial. Capacitor, se um dia empacotar o app, entra na mesma regra:
  conferir e cumprir a licença vigente no momento do uso.
- Nenhuma marca, personagem, música ou imagem de terceiros é usada no jogo.
  Nomes de plataformas (Google Play, App Store, Steam etc.) citados nesta
  documentação são referências nominativas aos serviços, não endosso.

### J.3 Registro de marca — passo do Joao (recomendação, não fato)

- **Não há registro de marca afirmado neste documento.** Antes de investir em
  divulgação paga ou parcerias, recomenda-se ao Joao: pesquisar anterioridade
  do nome "City Empire" para jogos no Brasil e, se viável, protocolar o
  pedido de registro no **INPI** (classes pertinentes a jogos/software —
  confirmar enquadramento, taxas e prazos nos canais oficiais do INPI ou com
  profissional de propriedade industrial). Registro em outros países é etapa
  posterior, só com expansão real.
- Guardar provas de criação e uso (repositório com histórico, capturas
  datadas, esta documentação) — úteis em qualquer disputa, com ou sem
  registro.
- Este documento não é parecer jurídico; decisões de marca/contrato pedem
  profissional habilitado.

### J.4 Repositório público — consequência e decisão pendente

- O repositório https://github.com/JoaoDaniel-eng/City-empire é **público**
  (autorizado pelo Joao): qualquer pessoa pode ler, copiar e estudar o
  código, a arte gerada por código e os textos. Isso **não** transfere
  automaticamente direitos de uso comercial a terceiros, mas, sem um arquivo
  de licença claro, gera incerteza para quem quer reutilizar — e facilita
  cópia não autorizada na prática.
- **Recomendação:** o Joao decidir e registrar uma licença explícita no
  repositório — por exemplo, "todos os direitos reservados" (uso só do jogo
  oficial) ou uma licença aberta consciente, se a intenção for comunidade
  contribuir. A decisão é dele e deve ser tomada sabendo que trocar depois
  não desfaz cópias já feitas. Enquanto não houver licença, o press kit não
  deve convidar ninguém a reutilizar código/arte.
- Segredos nunca vão ao repositório (regra já vigente e verificada): senhas,
  tokens e connection strings vivem só em variáveis de ambiente.

---

## (k) Roadmap comercial priorizado

Ordem por dependência e aprendizado, sem promessa de data. Cada etapa só
começa quando a anterior mostrar sinal real.

1. **Aprender (agora):** playtest do Joao + conhecidos; corrigir ritmo/toque;
   divulgar de forma suave e honesta (landing/PWA/textos prontos); medir
   aquisição/ativação/retenção agregadas no admin.
2. **Reter:** iterar tutorial, primeiras horas e calendário de conteúdo com
   base no feedback e nas coortes; ativar comunidade dentro do jogo
   (sugestões, notícias, competições pequenas) quando houver quem participe.
3. **Publicar na Play:** conta do Joao, AAB via Capacitor, aparelhos reais,
   testes internos/fechados, produção gradual — sem compras no primeiro
   lançamento (recomendação já registrada em `docs/GOOGLE-PLAY.md`).
4. **Profissionalizar a presença:** domínio próprio, e-mail de suporte,
   página de exclusão de conta, EN/ES completos e revisados, press kit e
   capturas atualizados a cada versão relevante.
5. **Monetizar com justiça (se fizer sentido):** Billing oficial com
   cosméticos/conveniência do plano existente, restauração e reembolso
   testados; anúncios só recompensados e opcionais, se o Joao decidir.
6. **Expandir plataforma/idioma com demanda:** tablet como extensão natural;
   iOS e PC empacotado/Steam só com pedidos medidos; novos idiomas só com
   tradução profissional orçada.
7. **Marca e parcerias:** INPI e licença do repositório decididos antes de
   divulgação paga; criadores com transparência; licenciamento só com
   audiência e assessoria jurídica.

---

## (l) Critérios de conclusão da Fase 7 — status honesto

| Critério | Status | Motivo/observação |
|---|---|---|
| Auditoria comercial com hipóteses rotuladas e oportunidades classificadas | ✅ Documentado (seção a) | Zero jogadores/receita/retenção declarados |
| Análise multiplataforma (tablet/iOS/PC) sem iniciar portabilidade | ✅ Documentado (seção b) | iOS sem conta/Mac; Steam não prometido |
| Plano de internacionalização com lacunas e próximos passos | ✅ Documentado (seção c) | EN/ES parciais declarados; próximos idiomas = hipótese |
| Marketing sustentável + comunidade/criadores como estrutura pronta | ✅ Documentado (seção d) + `marketing/` | Nenhuma comunidade/parceria fingida; nada postado |
| Monetização complementar avaliada sem ativar nada | ✅ Documentado (seção e) | Sem Billing, nada à venda |
| Ecossistema oficial agora vs. planejado | ✅ Documentado (seção f) | Itens da fase implementados e testados |
| Fidelidade especificada sem streak punitivo | ✅ Documentado (seção g) | Implementação em paralelo; conferir regras no código |
| Métricas de negócio com LGPD/agregado | ✅ Documentado (seção h) | Implementação em paralelo; conferir no admin |
| Projeções com premissas, riscos, custo R$ 0 e gatilhos | ✅ Documentado (seção i) | Cenários ilustrativos; sem preço de serviço inventado |
| Propriedade intelectual inventariada + INPI + repo público | ✅ Documentado (seção j) | Registro e licença dependem do Joao |
| Roadmap comercial priorizado | ✅ Documentado (seção k) | Sem promessa de data |
| PWA instalável | ✅ Implementado e testado nesta fase (123/123 testes) | Instalável confirmado em Chromium headless; aparelho real pendente |
| Landing oficial (`/sobre` ou `/site`) | ✅ Implementado e testado nesta fase (123/123 testes) | Rota final: /sobre (alias /site) |
| Códigos promocionais | ✅ Implementado e testado nesta fase (123/123 testes) | Validade/limite/duplicidade/corrida testados |
| Programa de fidelidade (código) | ✅ Implementado e testado nesta fase (123/123 testes) | Marcos 7/30/90/180/365d + aniversários, sem streak punitivo |
| Melhorias cross-platform | ✅ Implementado e testado nesta fase (123/123 testes) | Conflito entre aparelhos e gate de versão testados via API |
| Métricas de negócio no admin (código) | ✅ Implementado e testado nesta fase (123/123 testes) | Agregado, "sem dados suficientes" rotulado, coleta leve desde o deploy |
| Kit de marketing completo | ✅ Criado em `marketing/` | Press kit, roteiro 30s, redes sociais, criadores, capturas |
| Playtest humano e primeiros jogadores reais | ⏳ Pendente — depende do Joao | Sem isso, retenção/receita seguem hipótese |
| Divulgação pública | ⏳ Pendente — decisão do Joao | Textos prontos; nada foi publicado por esta fase |
| Conta Google Play + AAB + aparelhos reais | ⏳ Pendente — depende do Joao/ambiente | Sem Java/Android SDK aqui; ver `docs/GOOGLE-PLAY.md` |
| Domínio próprio e e-mail de suporte | ⏳ Pendente — decisão/compra do Joao | Confirmar valores no painel oficial |
| Registro de marca no INPI e licença do repositório | ⏳ Pendente — decisão do Joao | Recomendado antes de divulgação paga |
| Billing/anúncios/iOS/Steam | ⏳ Fora desta fase, por decisão | Só com demanda medida e pré-requisitos das seções b/e |

**Declaração de honestidade da fase:** esta documentação não cria jogador,
receita, comunidade, parceria nem funcionalidade. Ela organiza o que existe,
rotula o que é hipótese e deixa o próximo passo — playtest e divulgação
suave — nas mãos do Joao, com material pronto para usar.
