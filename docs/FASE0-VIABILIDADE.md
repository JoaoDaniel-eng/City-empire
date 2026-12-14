# City Empire — Fase 0: Viabilidade Técnica

Data: 2026-12-13 · Status: **concluída** (decisão aplicada na Fase 1)

## 1. Ferramentas verificadas no ambiente

Verificação real executada antes de programar (regra nº 13 do GDD — não presumir):

| Ferramenta | Disponível? | Observação |
|---|---|---|
| Node.js | ✅ v24.22.1 (+ npm 10.9.4) | Testes com `node:test`, scripts de build/serve |
| Chromium headless | ✅ (cache do Playwright) | Verificação visual mobile 390×844 via CDP |
| Unity | ❌ | Sem editor/runtime no ambiente; impossível compilar/testar aqui |
| Godot | ❌ | Não instalado |
| Flutter/Dart | ❌ | Não instalado |
| Java / Android SDK | ❌ | Sem JDK nem SDK: **APK/AAB não pode ser gerado neste ambiente hoje** |

## 2. Decisão: núcleo web-first (JavaScript + Canvas 2D)

**Stack escolhida:** JavaScript moderno (módulos ES), Canvas 2D para o mapa
isométrico, DOM/CSS para HUD e menus, `localStorage` para save, WebAudio para
sons. **Zero dependências externas** — nenhum asset, fonte ou biblioteca de fora.

### Justificativa

1. **Jogável imediatamente no Android do Joao** pelo navegador, sem instalar nada
   e sem depender de loja — o ciclo construir → testar → ajustar é de minutos.
2. **Empacotável depois para Android via Capacitor**: o mesmo código vira app
   nativo (WebView) quando houver Android SDK, sem reescrever a lógica.
3. **Testável de verdade**: a simulação é código puro e roda em `node:test`
   (18 testes na Fase 1), cumprindo a regra nº 5 do GDD.
4. **Desempenho suficiente**: cidade isométrica 2D com centenas de edifícios é
   leve para Canvas 2D em qualquer celular atual; moradores são simplificados
   (como o GDD pede na simulação híbrida).
5. **Um arquivo único** (`city-empire.html`, ~62 KB) pode ser enviado e aberto
   direto no celular — ideal para testar com outras pessoas.

### Alternativas descartadas (com motivos reais)

- **Unity**: engine excelente para o gênero, mas não existe no ambiente; nada
  poderia ser compilado, executado ou testado aqui. Seria prometer sem entregar.
- **Godot**: idem — não instalado; exportação Android exigiria templates + SDK.
- **Flutter**: não instalado; e para jogo isométrico com Canvas contínuo ele
  traria pouca vantagem sobre web pura, com custo de toolchain.
- **React/Vue/framework de UI**: desnecessário na Fase 1; HUD em DOM puro é
  mais leve e o gargalo do jogo é o Canvas, não a UI. Pode ser revisto na Fase 2
  se os painéis crescerem muito.

## 3. Arquitetura modular (orientada a dados)

```
city-empire/
├── docs/                  GDD.md · FASE0-VIABILIDADE.md · STATUS.md
├── src/
│   ├── data/buildings.js  Configuração: edifícios, balanceamento, missões
│   ├── core/sim.js        Simulação/economia pura (sem DOM) — testável
│   ├── ui/render.js       Desenho isométrico em Canvas (sem assets externos)
│   ├── ui/app.js          HUD, menus, toque/pinça, tutorial, sons, save
│   ├── ui/styles.css      Interface mobile-first vertical
│   └── index.template.html
├── tests/sim.test.mjs     Testes automatizados (node:test)
├── tools/
│   ├── build.mjs          Gera city-empire.html + index.html (arquivo único)
│   ├── serve.mjs          Servidor local para testar (npm start)
│   └── screenshot.mjs     Verificação visual headless 390×844 via CDP
├── screenshots/           Capturas da verificação visual
├── city-empire.html       ← jogo em arquivo único (abrir no celular)
└── index.html             ← mesmo jogo, para servir via HTTP
```

Princípios:

- **Dados separados da lógica**: custos, rendimentos, tempos e missões vivem em
  `src/data/buildings.js`. Balancear = editar um arquivo, sem tocar em regras.
- **Simulação separada da renderização**: `sim.js` não conhece Canvas nem DOM;
  recebe `now` como parâmetro (relógio injetável), o que torna produção,
  offline e temporizadores testáveis deterministicamente.
- **Build sem bundler**: os módulos usam `import/export` para os testes; o
  `tools/build.mjs` concatena removendo import/export e gera o arquivo único —
  **o mesmo código testado** é o que roda no celular.

## 4. Estrutura de dados (save v1)

```js
state = {
  version: 1,
  coins, gems,                 // 5.000 / 100 iniciais (configurável)
  territory, gridSize,         // 8×8 → 12×12 → 16×16 na Fase 1
  buildings: [{ id, type, x, y, level, pendingLevel,
                placedAt, readyAt, stored, invested }],
  freeResidenceUsed, missionsClaimed: [],
  stats: { built, collected, upgraded, expansions, demolished, builtByType },
  tutorialDone, soundOn, createdAt, lastSeen, lastTick
}
```

- Grade com alinhamento automático; prefeitura ocupa 2×2, demais 1×1;
  sobreposição e fora-do-território são bloqueados na simulação (testado).
- Produção acumula em `stored` até o teto (`cap`) de cada edifício; coleta por
  toque no balão `$`.
- População = moradia × (0,5 + 0,5 × taxa de emprego); satisfação combina
  serviços/lazer, emprego e déficit de energia, e afeta a produtividade.

## 5. Estratégia de salvamento

- `localStorage` (chave `cityEmpireSaveV1`), com **versão de save**.
- Autosave a cada 5s, em toda ação importante, ao ocultar a aba e ao fechar.
- **Recuperação**: JSON corrompido ou versão incompatível → cidade nova +
  aviso ao jogador (nunca trava na tela). Testado.
- **Progresso offline**: ao reabrir, ganho = taxa total × tempo fora × 50% de
  eficiência × produtividade, com **teto de 8h** (Fase 1; GDD prevê evoluir
  até 48h). Modal mostra o ganho. Testado, incluindo o teto.
- Limitação conhecida: `localStorage` é por navegador/aparelho e pode ser
  apagado ao limpar dados do navegador. Backup/exportação e nuvem são Fase 2/3.

## 6. Limitações e riscos (honestos)

| Limitação / risco | Impacto | Mitigação / quando resolve |
|---|---|---|
| Sem Android SDK no ambiente | Não há APK/AAB agora | Capacitor quando houver SDK (Fase 4); web já jogável |
| Save só local, sem backup | Trocar de aparelho perde a cidade | Exportar/importar save (Fase 2); nuvem (Fase 3) |
| Canvas 2D desenhado por código | Visual cartoon simples, sem sprites ricos | Assets próprios desenhados na Fase 2, mantendo fallback |
| Sem anti-cheat (cliente manda) | Jogador pode editar o save | Irrelevante single-player; servidor valida na Fase 3 |
| Balanceamento inicial estimado | Ritmo pode ficar rápido/lento | Valores em 1 arquivo de dados; ajustar com playtest |
| iOS Safari: `100dvh`/áudio | Pequenas diferenças de layout/som | Testar em aparelho real na Fase 4; som é opcional |

## 7. Cronograma por fases (conforme GDD §17)

- **Fase 0 — Viabilidade** ✅ este documento.
- **Fase 1 — Protótipo funcional** ✅ entregue junto (ver `STATUS.md`).
- **Fase 2 — Primeira versão completa**: 40–60 edifícios, 4 regiões, gestores,
  missões diárias/semanais, eventos locais, serviços com cobertura, transporte
  e ruas, especializações, relatórios completos, balanceamento com playtest.
- **Fase 3 — Beta online**: contas, nuvem, rankings, eventos online, compras
  de teste (Google Play Billing), segurança/monitoramento.
- **Fase 4 — Lançamento 1.0**: Capacitor → APK/AAB, idiomas PT/EN/ES,
  acessibilidade, LGPD/privacidade, testes em aparelhos reais, Google Play.
- **Fase 5 — Expansões**: multiplayer, alianças, marketplace, futurismo etc.

Nenhuma fase futura foi simulada ou fingida na Fase 1 (regra nº 18): não há
compras, multiplayer, anúncios ou telas decorativas sem função.

---

## 8. Comparação de engines (critérios do pedido de Fase 0)

| Critério | Godot | Unity | Web (JS + Canvas 2D) ✅ |
|---|---|---|---|
| Disponível/verificável neste ambiente | ❌ não instalado | ❌ não instalado | ✅ Node 24 + Chromium headless |
| Desempenho 2D isométrico | Excelente | Excelente | Suficiente (centenas de edifícios; simulação híbrida) |
| Interface mobile | Boa (nós de UI) | Boa (uGUI/UI Toolkit) | DOM/CSS, iteração mais rápida |
| Memória / tamanho do app | Leve | Pesado (dezenas de MB) | ~62 KB o jogo inteiro |
| Salvamento | Arquivos locais | PlayerPrefs/arquivos | localStorage versionado |
| Animação | AnimationPlayer, sprites | Animator, sprites | Canvas + código; sprites próprios na Fase 2 |
| Exportação Android | Templates + SDK | Build Support + SDK | Capacitor + SDK (Fase 4) |
| Manutenção/expansão aqui | Exigiria toolchain nova sem validação | Idem, + licenças/conta | Mesmo stack dos outros projetos do Joao |
| Teste automatizado da economia | Possível, fora do ambiente | Possível, fora do ambiente | `node:test` rodando de verdade (19 testes) |

Decisão mantida: **uma única engine principal — web (JavaScript + Canvas 2D)**,
empacotada para Android via Capacitor na Fase 4. Não é escolha por
popularidade: é a única opção que pode ser compilada, executada e testada
neste ambiente hoje; Godot/Unity exigiriam prometer sem poder validar.

## 9. Arquitetura por sistemas (17 módulos do pedido)

Hoje (Fase 1) os módulos vivem agrupados em 4 arquivos; a separação abaixo é
o contrato de crescimento — cada sistema novo nasce no seu módulo, sem
dependência circular (dados → simulação → renderização/interface):

| # | Sistema | Onde vive hoje | Estado |
|---|---|---|---|
| 1 | Núcleo do jogo | `src/core/sim.js` | ✅ Fase 1 |
| 2 | Cenas/telas | `src/ui/app.js` (inicial, mapa, painéis) | ✅ Fase 1 |
| 3 | Mapa isométrico | `src/ui/render.js` | ✅ Fase 1 |
| 4 | Construção/posicionamento | `sim.js` (grade) + `app.js` (prévia) | ✅ Fase 1 (rotação: Fase 2) |
| 5 | Edifícios | `src/data/buildings.js` + `sim.js` | ✅ 8 tipos; 40–60 na Fase 2 |
| 6 | Economia | `sim.js` + `BALANCE` nos dados | ✅ Fase 1 |
| 7 | Produção e coleta | `sim.js` (`accrue`, coleta, teto) | ✅ Fase 1 |
| 8 | População | `sim.js` (moradia/emprego/satisfação) | ✅ básica; classes/necessidades Fase 2 |
| 9 | Progressão/experiência | nível da cidade em `sim.js` | ✅ básica; eras/prestígio Fase 2/5 |
| 10 | Gestores | — | ⏳ Fase 2 (dados já previstos, §10) |
| 11 | Missões e eventos | missões em dados + `sim.js` | ✅ 8 missões; diárias/eventos Fase 2 |
| 12 | Interface | `app.js` + `styles.css` | ✅ Fase 1 |
| 13 | Salvamento | `sim.js` (serializar/recuperar) + `app.js` | ✅ Fase 1 |
| 14 | Progresso offline | `sim.js` (teto 8h, anti-relógio §11) | ✅ Fase 1 |
| 15 | Áudio | WebAudio em `app.js` | ✅ sons simples c/ liga-desliga |
| 16 | Configurações | som no save; painel completo Fase 2 | 🟡 parcial |
| 17 | Serviços online | — | ⏳ Fase 3, não simulado |

Comunicação: a interface chama funções da simulação e redesenha a partir do
estado; a simulação nunca conhece DOM/Canvas e recebe o relógio como
parâmetro — é isso que permite testar economia/offline deterministicamente.

## 10. Estrutura de dados configurável

Tudo que é balanceamento vive em `src/data/buildings.js` (hoje) e cresce para
arquivos de dados por domínio na Fase 2 (`data/managers.js`, `data/events.js`,
`data/regions.js`), sempre no mesmo padrão declarativo:

- **Edifício**: `id, nome, categoria, custo, tempoConstrucao, tamanho (1×1/2×2),
  rendimento/min, teto de coleta, capacidade (moradia), empregos, energia
  (+gera/−consome), satisfação, único?, raridade (Fase 2), especializações (Fase 2)`.
- **Melhoria**: multiplicadores por nível em `BALANCE` (custo ×2,2; rendimento
  ×1,8; nível máx. 5 na Fase 1) — mudar balanceamento não toca nas regras.
- **Recursos**: moedas, gemas (Fase 1); fichas de evento e prestígio previstos
  no estado quando entrarem (Fase 2/5), sem quebrar o save (migração §12).
- **Gestor (Fase 2)**: `id, nome, raridade, habilidade {tipo, valor}, custo,
  fragmentos`. **Missão**: `id, métrica, alvo, recompensa` (já assim hoje).
  **Evento (Fase 2)**: `id, janela, missões, recompensas, moeda própria`.
  **Região (Fase 2)**: `id, nome, custoDesbloqueio, nívelRequerido, grade,
  bônus`. **Recompensa**: `{coins, gems, items[]}` reutilizável.

## 11. Mapa, renderização, economia e relógio

- **Isométrico**: conversão grade↔tela por fórmula (losango 2:1), desenho em
  ordem de profundidade (x+y), camadas: terreno → ruas (Fase 2) → edifícios →
  balões/efeitos → interface DOM. Seleção por toque convertendo tela→grade;
  câmera com arrastar, pinça, botões e centralizar (✅ Fase 1).
- **Rotação 4 direções**: planejada para a Fase 2 (campo `rotation` no edifício
  do save; hoje edifícios são simétricos 1×1/2×2, então nada quebra).
- **Otimização**: redesenho só do Canvas do mapa, moradores simplificados em
  número fixo pequeno (simulação híbrida do GDD), sem simular indivíduo a
  indivíduo; meta de centenas de edifícios em celular de entrada.
- **Economia/tempo**: produção por minuto acumulada com teto por edifício;
  temporizadores por `readyAt` absoluto (sobrevivem a fechar o app);
  offline = taxa × tempo fora × 50% × produtividade, teto configurável
  (8h agora → até 48h com progressão, conforme GDD).
- **Anti-manipulação de relógio (implementado e testado)**: o save guarda
  `maxSeen`, o maior horário já observado. Voltar o relógio não gera ganho e
  não reabre a janela offline — nenhum ganho até o relógio passar de
  `maxSeen`; avançar concede no máximo o teto, uma vez por janela. Limite
  honesto: sem servidor não existe prova absoluta de tempo; validação forte
  (relógio do servidor) é Fase 3, e o teto limita o dano no single-player.

## 12. Salvamento, backup, migração e nuvem

- **Hoje**: `localStorage`, save **versionado** (`version: 1`), autosave
  periódico e ao ocultar/fechar, recuperação de save corrompido com aviso
  (testado), edifícios inválidos filtrados na leitura.
- **Migração**: ao subir a versão, função `migrate(save)` por versão
  (v1→v2→…), nunca descartando progresso por campo novo; campos novos entram
  com padrão. Save de versão futura desconhecida → não sobrescreve sem aviso.
- **Backup local (Fase 2)**: exportar/importar save (arquivo/código) e cópia
  de segurança da última versão boa antes de migrar.
- **Nuvem (Fase 3)**: conta + sincronização com resolução de conflitos;
  separação clara — dados locais (cidade, configurações) vs dados de servidor
  (compras, rankings, eventos online, validação de recompensas). O cliente
  nunca valida compra/recompensa importante sozinho (GDD §15).

## 13. Metas de desempenho Android

| Faixa | Meta | Estratégia |
|---|---|---|
| Entrada (2–3 GB RAM) | Jogável sem travar, mapa fluido | Canvas leve, poucos objetos animados, sem assets pesados |
| Intermediário | 60 fps no mapa | Redesenho eficiente, moradores/efeitos completos |
| Avançado | Qualidade máxima | Mais partículas/animação (opcional, configurável) |

Transversal: jogo inteiro ~62 KB (carregamento instantâneo), interface
escalável por CSS/`dvh`, animações desligáveis e modo economia de bateria nas
configurações (Fase 2), simulação híbrida sempre — população e tráfego são
números + representação simplificada, nunca agentes individuais em massa.
**Não verificado ainda**: desempenho em aparelho Android real de entrada —
isso é teste da Fase 4 (e do playtest do Joao agora); não afirmo o que não medi.

## 14. Plano detalhado da Fase 1 — e o que foi verificado

Plano (14 itens do pedido) e resultado real, porque a Fase 1 foi construída
logo após a Fase 0, como o Documento Mestre mandava ("depois dessa análise,
comece a desenvolver"):

1. Iniciar cidade ✅ · 2. Mapa isométrico ✅ · 3. Prefeitura (grátis) ✅ ·
4. Residências (1ª grátis) ✅ · 5. Comércio com moedas ✅ ·
6. Posicionar/mover edifícios ✅ · 7. Gastar moedas ✅ ·
8. Temporizador de construção ✅ · 9. Produzir/coletar ✅ ·
10. Melhorar (até nível 5) ✅ · 11. População crescente ✅ ·
12. Expandir terreno (8→12→16) ✅ · 13. Salvar progresso ✅ ·
14. Fechar e voltar sem perder dados + ganho offline ✅

Validação executada: **19 testes automatizados** (`npm test`, incluindo
economia, grade/sobreposição, população, expansão, offline com teto,
anti-relógio e save corrompido) e **verificação visual** em Chromium headless
com emulação mobile 390×844 (5 capturas em `screenshots/`, sem erros de
console). O que **ainda depende de teste**: playtest real do Joao no Android
(balanceamento e conforto do toque) e aparelhos variados (Fase 4).
