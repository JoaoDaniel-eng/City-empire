# City Empire — Playtest de 15 minutos no celular (roteiro do Joao)

**Para quem:** o Joao, no próprio celular — a **1.25.0-beta já está publicada
em produção** (15/12/2026, verificada; ver `docs/PONTOS-FRACOS.md`). **Objetivo:** validar o primeiro ciclo
(construir → produzir → coletar → melhorar → primeiro desbloqueio) e a entrada
nova (revelação progressiva + "acordando o servidor"), não "zerar" o jogo.
**Custo:** R$ 0. Nada aqui pede conta paga, compra ou divulgação.

> Regra de ouro: jogue como jogador novo, sem usar o que você já sabe do
> código. Se travar, **anote onde travou em vez de se corrigir** — o travamento
> é o dado mais valioso do teste.

## Antes de começar (2 min, fora do cronômetro)

1. **Não apague sua cidade de verdade.** Use uma janela anônima do navegador
   do celular (save separado) ou outro aparelho. Apagar a cidade em
   Configurações destrói o progresso daquele navegador — não faça isso com a
   cidade que você quer manter.
2. Deixe o cronômetro do celular pronto e um lugar para anotar (bloco de
   notas ou áudio para você mesmo). Anote: aparelho, navegador, Wi-Fi ou
   dados móveis.
3. **Não acorde o servidor antes** desta vez: queremos medir a primeira visita
   "fria", do jeito que um jogador novo encontraria. (Acordar antes é o
   procedimento de divulgação, em `docs/LANCAMENTO.md` — aqui é o contrário.)
4. Confira que a tela inicial mostra **1.25.0-beta**. Se mostrar outra versão,
   a publicação ainda não aconteceu: pare e avise, não teste a versão velha
   achando que é a nova.

## Roteiro cronometrado (15 min)

Inicie o cronômetro ao tocar no link
<https://city-empire-6o3n.onrender.com> e anote o tempo de cada marco
(min:seg). Os tempos-alvo são **referência para julgar**, não nota de prova —
foram estimados do balanceamento atual (início com 🪙 5.000 e 💎 100;
Prefeitura grátis, obra de 3s; 1ª Residência grátis, obra de 5s, moradia
para 10; Mercado 🪙 300, obra de 10s; nível 2 da cidade aos 20 habitantes),
**sem playtest humano ainda**. Se a realidade divergir, a realidade vence.

| # | Tarefa | O que fazer | Alvo | Anotar |
|---|---|---|---|---|
| 0 | Abrir o jogo | Tocar no link e esperar a tela inicial | jogo visível em até ~60s mesmo frio; com cache, ~3,5s | tempo até ver a tela; apareceu "☕ Acordando o servidor…"? por quanto tempo? pareceu quebrado ou só lento? |
| 1 | Começar | "Nova cidade", ler (ou pular) a introdução da Marta | cidade criada em ≤1 min | a introdução explicou o ciclo? você pulou? o tutorial continuou depois de pular? |
| 2 | Construir | Seguir o tutorial: Prefeitura → Residência → Mercado | 3 prédios em ≤3 min | algum toque errou o alvo? posicionar/girar confundiu? custo ficou claro antes de confirmar? |
| 3 | Produzir e coletar | Esperar o balão `$` e tocar para coletar | 1ª coleta em ≤5 min do início | quanto esperou pelo balão? entendeu que era para tocar nele sem ninguém explicar? valor coletado fez sentido? |
| 4 | Melhorar | Tocar num edifício e usar ⬆️ Melhorar | 1 melhoria em ≤8 min | custo da melhoria assustou ou foi tranquilo? ficou claro o que melhora? |
| 5 | Crescer até o 1º desbloqueio | Construir mais moradia/comércio e cumprir 1 missão até **nível 2 / 20 habitantes** | desbloqueio em ≤15 min | apareceu o aviso "🎉 Novo painel desbloqueado"? 🧠 Assistente e 🌐 Online surgiram na HUD? a dica "🌱 Próximo painel" em Relatórios fazia sentido antes? |
| 6 | Fechar e reabrir | Fechar a aba/app e abrir de novo | cidade intacta, abertura rápida (cache) | perdeu algo? abriu pelo cache sem esperar o servidor? |

Se o nível 2 não chegar em 15 min, **não force**: anote população/nível aos
15 min e o que faltou (moedas? moradia? tempo de espera?). Isso é exatamente
o ajuste de ritmo que o teste existe para revelar.

## O que observar na entrada nova

- **Revelação progressiva:** no começo, a HUD deve estar limpa (cidade,
  construir, missões, relatórios, tutorial) — sem 🧠/🌐/👑/🌍. Painéis
  avançados só aparecem nos marcos (nível 2: assistente/online; 3:
  império/global; 4: sociedade; 5: futuro; 6: espaço; 7: cósmico; 8:
  governança; 9: universal). Anote se algum painel apareceu cedo demais,
  tarde demais, ou sem aviso.
- **"Mostrar tudo":** em ⚙️ Configurações → 👀 Mostrar todos os painéis,
  ligue e desligue uma vez. Ligar libera tudo; desligar volta ao progressivo
  **sem esconder o que já desbloqueou**. Anote se isso ficou óbvio.
- **"Acordando o servidor":** ao abrir o 🌐 Online (tela inicial, sempre
  visível) com o servidor frio, deve aparecer o estado amigável
  "☕ Acordando o servidor…" com a cidade local segura — nunca tela branca,
  erro cru ou impressão de que perdeu a cidade. Anote quanto tempo levou até
  responder e se você teria desistido no meio.
- **Tutorial:** Prefeitura → Residência → Mercado → coletar `$` → Melhorar.
  Anote qualquer passo em que o texto da Marta não batia com a tela.

## Perguntas objetivas (responda no fim, 2 min)

Nota de 1 (ruim) a 5 (ótimo), sem pensar muito:

1. **Ritmo:** as moedas vieram num ritmo que dá vontade de continuar? __/5
2. **Toque:** construir/coletar/melhorar no toque foi preciso? __/5
3. **Clareza:** você sempre soube qual era o próximo passo? __/5
4. **Espera:** alguma espera (obra, balão `$`, servidor) foi longa demais?
   Qual e quanto tempo, mais ou menos?
5. **Confusão:** em que tela/palavra você parou e pensou "e agora?"?
6. **Vontade de voltar:** se fosse um jogo de outra pessoa, você abriria de
   novo amanhã? Sim / Talvez / Não — por quê, em uma frase?

## Como anotar os tempos (métricas locais 🌱)

O próprio jogo mede a sessão inicial **só neste aparelho** (nada é enviado a
servidor nenhum): ⚙️ Configurações → **🌱 Sua jornada (só neste aparelho)**
mostra tempo até o **1º prédio**, a **1ª coleta** e o **1º nível da cidade**
(nível 2), contados da criação da cidade. Ao terminar:

1. Abra Configurações e **fotografe ou copie os três tempos** junto das suas
   anotações do cronômetro (os dois se conferem: o cronômetro inclui abrir o
   link/acordar o servidor; a 🌱 começa na criação da cidade).
2. Se algum tempo disser "ainda não", anote isso também — é sinal de ritmo.
3. A medição pode ser desligada (📏 Medir minha sessão inicial) e os tempos
   apagados (🧹 Limpar esses tempos) na mesma tela; para o playtest, deixe
   ligada. Cidade antiga/veterana não ganha tempos inventados.

Modelo de registro (copie e preencha):

```text
Data/hora: ____  Aparelho/navegador: ____  Rede: Wi-Fi / dados
Versão na tela inicial: ____  Servidor frio? sim/não — acordando levou: ____
Cronômetro: tela inicial __:__ · cidade criada __:__ · 3 prédios __:__
             1ª coleta __:__ · 1ª melhoria __:__ · nível 2 __:__ (ou pop. aos 15min: __)
🌱 Sua jornada: 1º prédio ____ · 1ª coleta ____ · 1º nível ____
Notas: ritmo __/5 · toque __/5 · clareza __/5 · voltaria amanhã? ____
Travei/confundi em: ____
Espera longa demais: ____
Uma coisa para mudar primeiro: ____
```

## Critério simples: aprovado ou ajustar

**Aprovado para convidar os primeiros jogadores** se, sem ajuda externa:
o jogo abriu (mesmo frio) sem parecer quebrado; o ciclo
construir→coletar→melhorar fechou dentro dos 15 min; o 1º desbloqueio
apareceu (ou faltou pouco, com motivo claro); e ritmo/toque/clareza ficaram
≥3, com "voltaria amanhã" = sim ou talvez.

**Ajustar antes de divulgar** se qualquer um destes acontecer: travou sem
saber o próximo passo; a 1ª coleta ou a melhoria não coube nos 15 min por
falta de moedas/espera; o "acordando" pareceu erro/perda de cidade; toque
errou alvos repetidamente; ou alguma nota ≤2. Nesse caso, mande o registro
preenchido (foto da 🌱 + respostas) para o Tímpano ajustar **um** ponto por
vez — marcos de desbloqueio e ritmo são proposta sem playtest e existem para
ser corrigidos com este teste (ver `docs/PONTOS-FRACOS-1.25.md`).

## Depois do playtest

- Guarde o registro; ele vira a linha de base para comparar após ajustes.
- Se aprovado, o próximo passo é o pacote de convite em
  `docs/LANCAMENTO.md` (você envia; nada é enviado automaticamente).
- Teste em outro aparelho (um Android simples, se tiver) repetindo só as
  tarefas 0–3: é o dado que falta para `docs/ANDROID.md`.
