# City Empire — Auditoria para a 1.0 (Fase 4, 13/12/2026)

Versão auditada: **1.0.0-rc** (candidata a lançamento, **não publicada**).
Método: revisão do GDD seção a seção contra o código, 73 testes automatizados,
simulação de balanceamento de 14 dias, screenshots em Chromium headless
(360×640, 390×844, 768×1024; PT-BR/EN/ES) e busca por segredos no código.

## Classificação das funcionalidades do GDD

### Concluída e testada
- Mapa isométrico vertical, arrastar/zoom/pinça, grade, prévia verde/vermelha,
  sem sobreposição, rotação em 4 direções, mover e demolir com reembolso.
- 46 edifícios em 7 categorias, desbloqueio por nível 1–6, busca, especialização
  no nível 3, melhorias até o nível 5 com evolução visual.
- 4 regiões (centro/residencial/comercial/industrial) com desbloqueio e afinidade.
- Economia: produção/coleta com teto, impostos, salários, manutenção, orçamento,
  lucratividade por edifício, cadeia produtiva com estoques e logística abstrata.
- População gradual com classes, empregos/desemprego, 10 necessidades, satisfação,
  energia, serviços públicos com cobertura, meio ambiente e crises com decisão.
- Gestores (recrutamento, raridade, XP, estrelas, fragmentos, bônus reais).
- Missões permanentes/diárias/semanais, conquistas, evento local com fichas.
- Save local versionado com migração v1→v2, recuperação de save corrompido,
  progresso offline com teto de 8h e proteção contra manipulação de relógio.
- Backend (local): contas e-mail/senha e convidado, vínculo preservando progresso,
  sincronização com revisão/conflito/idempotência, eventos do servidor, rankings,
  social (amigos/visita/presentes/bloqueio/denúncia), notícias, suporte,
  notificações, painel admin, monitoramento. SQLite e caminho Postgres (pg-mem).
- Fase 4: introdução com a assessora Marta + tutorial pulável/persistente,
  i18n PT-BR/EN/ES, configurações completas persistidas (música/efeitos
  independentes, vibração, qualidade adaptativa, animações, economia de
  bateria, escala de interface, alto contraste, idioma), ícone e material de
  loja gerados por código, endpoint de verificação de compra preparado.

### Parcial
- Transporte/logística: sistemas econômicos reais, mas **sem ruas desenhadas nem
  veículos animados** no mapa.
- Cobertura de serviços calculada por região, painel mostra a cidade como um todo.
- Atribuição de gestor na interface cicla opções úteis (sem seletor completo).
- i18n: interface principal, menus, painéis de título, construção, missões
  permanentes/conquistas e os 46 edifícios traduzidos. **Ainda em PT-BR:**
  relatórios detalhados dinâmicos, painel Online, descrições do histórico já
  gravadas, textos de gestores/crises/eventos e missões diárias/semanais geradas.
- Google login: estrutura pronta, **não configurado** (sem OAuth).
- Recuperação de conta por código; **sem envio de e-mail** (sem SMTP).
- Push Android/FCM: preferências e caixa de avisos no jogo; sem push real.

### Pendente (bloqueado por decisão/ambiente, não por código)
- **Deploy online**: aguarda o Joao criar o repositório `city-empire` no GitHub
  e liberar o App (criação pela API retornou 403). Render+Neon já autorizados.
- **AAB/APK**: sem Java/Android SDK neste ambiente — não compilável aqui.
- **Monetização e anúncios reais**: sem conta Google Play, sem produtos de
  Billing e sem AdMob. Nada é simulado (ver `docs/MONETIZACAO.md`).
- **Teste em aparelhos Android reais** e **playtest do Joao**: não executáveis aqui.

### Adiada para expansão (Fase 5, conforme GDD)
Prestígio/endgame, regiões costeira/montanhosa/turística, 60+ edifícios, ruas
editáveis, políticas municipais completas, multiplayer/competição, eventos
globais complexos, exportar/importar save, armazenar/desfazer construção.

### Inviável na arquitetura atual
Nenhuma funcionalidade do GDD foi considerada inviável; os itens acima são
adiamento ou bloqueio de ambiente, não limitação da arquitetura web-first +
Capacitor.

## Inconsistências encontradas e correções nesta passada
1. **Modo demo de screenshot acessível com `?demo=1`** → agora exige
   `?demo=1&dev=1`; jogador comum não vê a cidade demo.
2. **Inflação de fim de jogo** (simulação: tesouro milionário sem sumidouro) →
   custo de edifícios avançados escalado por faixa de desbloqueio (×2,5/×4/×6),
   melhoria mais cara (×2,6) e finanças reajustadas (impostos/salários/manutenção)
   para o orçamento não ser estruturalmente negativo. Resultado medido abaixo.
3. **Escala de interface quebrava a barra inferior** (fonte herdava 16px) →
   tamanhos explícitos por componente e botões com `min-width: 0`; conferido em
   360×640, 390×844 e tablet.
4. Versões divergentes (0.3.0-beta) → unificadas em **1.0.0-rc** (pacote,
   servidor `/api/version`, tela inicial), sem declarar publicação.
5. Som único liga/desliga → música e efeitos independentes, com migração do
   `soundOn` antigo.

## Balanceamento medido (simulação automatizada, sessões a cada ~4h)
`node tools/balance-sim.mjs 14` — jogador automatizado, sem gastar gemas e sem
dinheiro real:
- Nível 2 em 4,5h · nível 3 em 16,5h · nível 4 em 24,5h · nível 5 em 36,5h ·
  **nível 6 em 76,5h**; 1ª expansão em ~4h; 4 regiões desbloqueadas.
- Em 14 dias: 55 edifícios, população 623, produção ~416/min, líquido
  orçamentário **+19,8/min**, tesouro final alto após completar o catálogo
  (sumidouro de fim de jogo é o prestígio da Fase 5).
- Gemas: 100 iniciais → 200 só com missões; nenhum uso forçado.
- **Ressalva:** ritmo validado por simulação, **não por playtest humano**.

## Desempenho medido (neste ambiente, cidade sintética de 200 edifícios)
- Tick da simulação: **0,68 ms** em média (meta de quadro: 16 ms).
- Renderização (contexto stub, sem GPU): alta 1,60 ms · média 1,36 ms ·
  baixa 1,25 ms por quadro; qualidade também reduz DPR, nuvens, moradores e
  efeitos; economia de bateria limita a ~15 FPS.
- Arquivo único: **~248 KB**, zero dependências, sem requisições externas.
- Não medido: FPS/bateria em aparelhos reais (sem hardware Android aqui).

## Segurança/LGPD nesta passada
Busca por segredos: apenas senhas fictícias de teste; nenhum segredo real no
código. Endpoint de compra guarda só o **hash** do purchase token. Privacidade
e termos finalizados (`docs/PRIVACIDADE.md`, `docs/TERMOS.md`) coerentes com a
coleta real. Detalhes em `docs/SEGURANCA.md`.

## Os 25 testes obrigatórios da Fase 4 — mapeamento honesto
1. Instalação limpa em aparelho Android — **não executável aqui** (sem aparelho/SDK).
2. Primeira abertura e introdução — executado (screenshot 24, sem erros).
3. Tutorial completo e pular — executado (teste automatizado + screenshot).
4. Construir/coletar/melhorar/mover/demolir — executado (testes das Fases 1–2).
5. Save local e reabertura — executado (round-trip e migração v1→v2).
6. Progresso offline e teto de 8h — executado (testes, sem duplicação).
7. Manipulação de relógio — executado (proteção `maxSeen` testada).
8. Economia de longo prazo — executado (simulação de 14 dias, números acima).
9. Conta convidado/e-mail e vínculo — executado localmente (backend).
10. Sincronização e conflito — executado localmente; **nuvem pública pendente de deploy**.
11. Eventos/rankings/social — executado localmente.
12. Painel admin e permissões — executado (403 para jogador).
13. Compra de teste real — **não executável** (sem conta Play/Billing).
14. Restauração de compras — **não executável** (idem); endpoint rejeita/não duplica, testado.
15. Anúncio recompensado — **não executável** (sem AdMob); nenhum anúncio fingido.
16. Idiomas PT/EN/ES sem quebra de layout — executado (screenshots 26–27 + teste de chaves).
17. Configurações persistem e têm efeito — executado (teste + screenshot 25).
18. Qualidade gráfica adaptativa — executado (medição alta/média/baixa + DPR/FPS).
19. Economia de bateria — executado em código (~15 FPS); consumo real em aparelho **não medido**.
20. Tamanhos de tela 360×640/390×844/tablet — executado (screenshots 28–29).
21. Aparelhos Android variados — **não executável aqui** (sem hardware).
22. Desempenho com cidade grande — executado (tick 0,68 ms com 200 edifícios).
23. Segurança: segredos, rate limit, validação — executado (busca + testes).
24. LGPD: exportar/excluir conta — executado localmente.
25. AAB gerado e validado — **não executável aqui** (sem Java/Android SDK).
