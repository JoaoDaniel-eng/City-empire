# City Empire — Melhoria de gráficos (1.26.0-beta)

Data: 15/12/2026 · Pedido do Joao: "quero melhorar os gráficos".
**Estado: aprovado visualmente pelo Joao em 15/12/2026 ("Aprovado, publica
os gráficos novos") e publicado como 1.26.0-beta.**

## O que mudou (só camada visual — nenhuma regra de economia muda)

Arquivo principal: `src/ui/render.js` (495 → 1.075 linhas), mais um polimento
de HUD em `src/ui/styles.css` (mesmo layout, mesma revelação progressiva).
Zero assets externos: tudo continua desenhado por código em Canvas 2D.

### Prédios
- Fachadas com gradiente vertical (detalhe fino), tom levemente variado por
  prédio (rua menos "clonada"), contorno suave e aresta central iluminada.
- Janelas com moldura, vidro variado (acesas nas eras avançadas/noturnas),
  reflexo diagonal e peitoril; varandas em moradias no zoom perto.
- Térreo comercial com vitrine de vidro e placa colorida; toldos com barra
  ondulada; porta com degrau, brilho e caminho.
- Calçada de quarteirão sob cada prédio e sombra suave projetada em camadas.
- Telhados: águas com gradiente, cumeeira, linhas de telha e chaminézinha
  nas casas; platibanda e equipamento (ar-condicionado) nos telhados planos.
- Ícone do edifício em selo branco no telhado (some de longe: menos ruído);
  prefeitura com colunas, cúpula com gradiente/brilho e bandeira ondulando;
  cruz do posto em círculo branco; painéis solares com gradiente.
- Obra com guindaste e carga balançando; moeda de coleta com brilho e anel
  pulsante; fumaça de chaminé mais suave e espaçada.

### Terreno e cidade
- Xadrez bem mais sutil, com variação orgânica de tom por terreno e tinta
  de região mais leve (a cidade inicial não fica mais "oliva").
- Lotes livres ganham árvores (redondas e pinheiros), arbustos com flores e
  tufos de grama — decoração determinística, sem bloquear construção.
- Parque com caminho em cruz, lago (nível 2+), canteiros coloridos, banco
  e poste de luz. Rio com gradiente e brilho animado na água; montanha com
  facetas sombreadas e neve desenhada; jazida cintilando.
- Moradores com sombra, cabelo e balanço de andar; carrinhos contornando o
  território; sombra suave da "ilha" sobre o fundo.

### Céu e HUD
- Sol com halo nas eras diurnas, lua com crateras nas eras avançadas,
  estrelas cintilando, nuvens com sombra, passarinhos distantes e vinheta
  sutil focando o centro (sem escurecer a HUD).
- HUD com gradiente, borda clara, sombra mais macia e leve desfoque de
  fundo; botões inferiores com brilho interno. Layout e botões iguais.

### Desempenho (LOD + culling)
- Nível de detalhe por zoom/qualidade (`visualDetailLevel`, testado):
  longe ou no modo Economia/Baixa desenha o essencial; perto e em Alta, o
  detalhe fino. Cidade com mais de 170 edifícios entra em LOD automático.
- Culling de viewport (terreno, prédios e decoração fora da tela não são
  desenhados), terreno e janelas desenhados em lote por cor, céu/vinheta
  cacheados fora de tela e cache de cores/gradientes.

## Medido (Chromium headless, canvas de software, DPR 2, CPU compartilhada)

Método: `tools/screenshot-graphics.mjs` — mesmos enquadramentos antes/depois,
mobile 390×844, sem erros de console. Tempo de quadro = média de 60 chamadas
de `drawScene` com 300 edifícios (grade 24×24, zoom 0,55):

| Métrica | Antes (1.25) | Depois |
| --- | ---: | ---: |
| Quadro 300 edifícios, qualidade Alta | 49,0 ms | 49,0–50,4 ms |
| Quadro 300 edifícios, qualidade Baixa | 50,7 ms | 43,4–44,7 ms |
| Quadro cidade típica (demo, 23 edifícios) | — | 6,9–7,3 ms |
| Arquivo único `city-empire.html` | ~2,2 MB | 2.285.036 B (gzip ~564 KB) |

Honestidade: o número de 300 edifícios é estresse em renderização por
software sem GPU — num Android real o Canvas é acelerado e a cidade típica
fica muito abaixo dos 16,7 ms de 60 fps. O visual novo não custou quadro:
o ganho de culling/lote/LOD compensou o detalhe extra.

## Capturas antes/depois (mesmos enquadramentos)

- `screenshots/graficos-antes-inicial.png` × `graficos-depois-inicial.png`
- `screenshots/graficos-antes-desenvolvida.png` × `graficos-depois-desenvolvida.png`
- `screenshots/graficos-antes-zoom-perto.png` × `graficos-depois-zoom-perto.png`
- `screenshots/graficos-antes-zoom-longe.png` × `graficos-depois-zoom-longe.png`
- `screenshots/graficos-antes-era-avancada.png` × `graficos-depois-era-avancada.png`

## Preservado

Identidade cartoon colorida, paletas por era e tema clássico opcional,
revelação progressiva da 1.25, offline em arquivo único, saves (nenhum campo
novo), acessibilidade (contraste da HUD mantido/melhorado; modo de alto
contraste intacto) e todas as regras de economia/progressão.

## Ficou de fora / ideias seguintes (com custo/risco)

- **Sprites desenhados à mão por prédio** (PNG/WebP): visual bem mais rico,
  mas dezenas de assets, arquivo maior e trabalho de arte — risco de quebrar
  o arquivo único leve; só com decisão do Joao.
- **Ciclo dia/noite completo** com luz das janelas e postes: viável por
  código (paleta interpolada), custo médio, precisa cuidado com legibilidade.
- **Partículas** (folhas, poeira, faíscas de coleta): baratas se limitadas
  por qualidade; risco baixo.
- **Ruas de verdade entre quarteirões** com carros nas vias: exige desenho
  de malha viária sobre a grade livre atual — mudança visual grande, risco
  de confundir onde pode construir.
- **Sombras dinâmicas por hora** e reflexo na água: custo de quadro em
  aparelho fraco; só com LOD agressivo.

## Testes

- Novos: `tests/graphics.test.mjs` (4/4) — nível de detalhe por
  zoom/qualidade, hash de variação determinístico, mistura de cores e
  projeção isométrica ida/volta.
- Suíte completa: 577/581 na execução conjunta; as 4 falhas são as
  conhecidas e não-lógicas (ECONNRESET transitório da Fase 10 e limiares
  de desempenho das Fases 16/17 sob contenção de CPU), todas aprovadas ao
  reexecutar isoladas (F10 21/21, F16 21/21, F17 20/20). Nenhum limiar
  afrouxado, nenhuma regressão de save/economia.
- Comparações lado a lado: `screenshots/graficos-comparacao-*.png`.
