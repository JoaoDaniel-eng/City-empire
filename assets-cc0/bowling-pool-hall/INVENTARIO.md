# Inventário — Bowling Alley and Pool Hall (CC0)

Baixado em 2026-12-22 para preparação do Capotou. **Nada foi integrado ao jogo.** Origem/licença: ver `ORIGEM-E-LICENCA.md`. Manifesto bruto: `manifest.json`. Modelos: `modelos/` (nome = slug do manifesto + `.glb`; no CDN todos se chamam `model.glb`, por isso o slug evita colisão).

## Totais

- **49 arquivos GLB, 7,412,208 bytes (7.07 MiB / 7.41 MB)** — bate exatamente com o manifesto (`totalBytes` 7,412,208, `assetCount` 49). Nenhuma falha de download.
- Triângulos (geometria única, como o manifesto conta): **203,806**. Somando instâncias nas 2 cenas montadas: 421,146 (as cenas reutilizam as peças individuais).
- ⭐ Chave sinuca/boteco: 18 peças, 1,155,600 bytes (1.10 MB), 33,110 tris.
- 🏠 Ambiente/boteco: 8 peças, 286,884 bytes (280.2 KB), 6,716 tris.
- ⭐+🏠 (kit provável do salão, sem cenas): 26 peças, 1,442,484 bytes (1.38 MB), 39,826 tris.
- 🎬 Cenas montadas de referência: 2 peças, 4,106,528 bytes (3.92 MB), 116,564 tris.
- 🚫 Provavelmente fora (boliche): 21 peças, 1,863,196 bytes (1.78 MB), 47,416 tris.
- **Texturas embutidas: 0 em todos os 49** (cor só por material). Materiais por peça na tabela.
- Extensão em todos: `KHR_mesh_quantization` (POSIÇÃO int16 normalizada + escala/translação no nó). Sem Draco/Meshopt/KTX2 — `GLTFLoader` puro, sem decoders, como a página promete.
- Unidades metros, +Y up (confirmado nas dimensões abaixo, ex.: mesa 2,83 × 0,80 × 1,56 m no total, leito 2,54 × 1,27 m segundo a descrição do manifesto).
- Animações rígidas (nó nomeado, sem skinning) só em 8 peças: retorno de bolas, 2 bolas de boliche, alvo de dardos (armário fechado), jukebox, assentos divisores, pinsetter, máquina de bebidas — clips `open`/`close`/`tilt`/`spin` na tabela.

Método: parse do chunk JSON de cada GLB (python, sem browser) — triângulos pelos índices das primitivas, materiais/texturas/imagens das listas do glTF, bounding box mundial transformando os 8 cantos do min/max do accessor POSITION (desquantizado) pela hierarquia de nós (translação/rotação/escala). Conferido contra `stats` do manifesto: bytes, tris e dimensões batem em todos (tolerância 2 cm nas dimensões).

## ⭐ Peças-chave pra salão de sinuca/boteco

| Peça | Arquivo | Peso | Tris | Materiais | Dimensões X×Y×Z (m) | Animação |
|---|---|---:|---:|---:|---|---|
| Mesa de sinuca 9 pés | `bowling-alley-and-pool-hall-pool-table-1e7397c5.glb` | 157.5 KB | 3,984 | 5 | 2.830 × 0.801 × 1.560 | — |
| Bolas de sinuca montadas (15 + branca) | `bowling-alley-and-pool-hall-pool-balls-racked-9d23c69a.glb` | 23.3 KB | 4,832 | 5 | 0.289 × 0.057 × 1.116 | — |
| Triângulo | `bowling-alley-and-pool-hall-triangle-rack-ba249df8.glb` | 11.1 KB | 232 | 2 | 0.304 × 0.038 × 0.350 | — |
| Suporte de parede c/ 6 tacos | `bowling-alley-and-pool-hall-cue-rack-wall-62b104ec.glb` | 97.1 KB | 2,576 | 5 | 0.920 × 1.860 × 0.172 | — |
| Taco de sinuca | `bowling-alley-and-pool-hall-pool-cue-03fdec43.glb` | 15.4 KB | 336 | 5 | 1.473 × 0.031 × 0.031 | — |
| Giz (cubo) | `bowling-alley-and-pool-hall-chalk-cube-4e2cd4ca.glb` | 8.9 KB | 168 | 2 | 0.025 × 0.022 × 0.025 | — |
| Placar lousa | `bowling-alley-and-pool-hall-scoreboard-slate-daf22010.glb` | 23.8 KB | 616 | 4 | 0.721 × 0.800 × 0.099 | — |
| Alvo de dardos em armário de parede | `bowling-alley-and-pool-hall-dartboard-cabinet-4d3284da.glb` | 126.2 KB | 3,904 | 6 | 0.620 × 0.642 × 0.189 | open, close |
| Alvo de dardos, armário aberto | `bowling-alley-and-pool-hall-dartboard-cabinet-open-fa1b41a0.glb` | 136.3 KB | 3,904 | 6 | 0.624 × 0.642 × 0.302 | — |
| Dardos (jogo de 3, na caixa) | `bowling-alley-and-pool-hall-darts-set-c1bf166d.glb` | 57.0 KB | 1,364 | 4 | 0.190 × 0.062 × 0.104 | — |
| Linha de arremesso (oche) | `bowling-alley-and-pool-hall-oche-line-88123955.glb` | 14.5 KB | 288 | 3 | 1.240 × 0.044 × 0.110 | — |
| Mesa alta (poseur) | `bowling-alley-and-pool-hall-high-table-bfa5bc35.glb` | 17.2 KB | 384 | 3 | 0.700 × 1.050 × 0.700 | — |
| Banqueta de bar | `bowling-alley-and-pool-hall-bar-stool-fbffb1b6.glb` | 44.8 KB | 1,066 | 4 | 0.514 × 1.020 × 0.514 | — |
| Fliperama (arcade) | `bowling-alley-and-pool-hall-arcade-cabinet-bff3a400.glb` | 59.8 KB | 1,344 | 7 | 0.760 × 1.851 × 0.761 | — |
| Jukebox | `bowling-alley-and-pool-hall-jukebox-15ed8fab.glb` | 79.5 KB | 1,736 | 8 | 0.980 × 1.520 × 0.687 | open, close |
| Máquina de bebidas (vending) | `bowling-alley-and-pool-hall-vending-machine-d892b716.glb` | 169.7 KB | 4,096 | 9 | 1.000 × 1.950 × 0.859 | open, close |
| Balcão de bar (seção) | `bowling-alley-and-pool-hall-bar-counter-section-42b3060a.glb` | 48.5 KB | 1,076 | 5 | 1.800 × 1.460 × 0.823 | — |
| Letreiro neon de parede | `bowling-alley-and-pool-hall-neon-wall-sign-c0d20cba.glb` | 37.9 KB | 1,204 | 5 | 1.700 × 0.780 × 0.108 | — |

## 🏠 Ambiente/boteco (apoio)

| Peça | Arquivo | Peso | Tris | Materiais | Dimensões X×Y×Z (m) |
|---|---|---:|---:|---:|---|
| Bandeja de bebidas c/ copos | `bowling-alley-and-pool-hall-drinks-tray-ee62e2d6.glb` | 50.0 KB | 1,240 | 4 | 0.448 × 0.196 × 0.328 |
| Cesta de petiscos | `bowling-alley-and-pool-hall-snack-basket-13216285.glb` | 69.1 KB | 1,744 | 4 | 0.276 × 0.116 × 0.206 |
| Carpete estampado (módulo de piso) | `bowling-alley-and-pool-hall-carpet-floor-module-6fd93cda.glb` | 39.1 KB | 872 | 4 | 2.000 × 0.023 × 2.000 |
| Piso liso (módulo) | `bowling-alley-and-pool-hall-plain-floor-module-4400d627.glb` | 3.7 KB | 64 | 1 | 2.000 × 0.020 × 2.000 |
| Painel de parede (módulo) | `bowling-alley-and-pool-hall-wall-panel-module-2473be30.glb` | 33.3 KB | 768 | 4 | 1.998 × 2.602 × 0.131 |
| Banco corrido (bench) | `bowling-alley-and-pool-hall-bench-seating-run-cb58ccd2.glb` | 42.8 KB | 1,004 | 3 | 1.760 × 0.839 × 0.513 |
| Lixeira | `bowling-alley-and-pool-hall-litter-bin-dbd9bb67.glb` | 23.3 KB | 528 | 4 | 0.399 × 0.780 × 0.393 |
| Barra de luz de teto | `bowling-alley-and-pool-hall-ceiling-light-bar-7e990452.glb` | 18.7 KB | 496 | 3 | 2.400 × 0.560 × 0.160 |

## 🎬 Cenas montadas (referência de layout, não usar inteiras sem avaliar)

- **CENA: salão completo montado (boliche + sinuca)** — `bowling-alley-and-pool-hall-bowling-alle-4f825364-starter-scene.glb`, 2.62 MB, 79,062 tris únicos (253,182 instanciados), 965 nós de malha, 12 materiais, 17.200 × 3.500 × 18.669 m. Four lanes laid on the real 1.524 m pitch with their approaches, gutters, bumpered childrens lane, pin decks racked and ready and the pinsetters standing behind them, ball returns and loaded racks between the lanes, divider seating with scoring screens on the approach, the...
- **CENA: canto sinuca + dardos montado** — `bowling-alley-and-pool-hall-pool-and-darts-corner-534c9d7a.glb`, 1.30 MB, 37,502 tris únicos (80,722 instanciados), 356 nós de malha, 11 materiais, 10.404 × 3.500 × 10.500 m. The pool end on its own: two nine foot tables, one racked and ready and one with a cue on the cloth, a wall cue rack and a scoreboard, a dartboard cabinet with its oche at the regulation 2.37 m, the bar counter with stools at it, high tables with drinks and a basket, the...

## Tabela completa (49)

| # | Peça | Uso | Arquivo | Bytes | Tris (únicos/inst.) | Meshes/nós c/ malha | Materiais | Texturas | Dimensões X×Y×Z (m) | BBox min → max (m) | Animação |
|---:|---|---|---|---:|---|---|---:|---:|---|---|---|
| 1 | Pista de boliche (módulo) | 🚫 provavelmente fora (boliche) | `bowling-alley-and-pool-hall-bowling-lane-module-b6009a8a.glb` | 42,688 | 960 | 3/3 | 3 | 0 | 1.058 × 0.090 × 3.048 | [-0.53, 0.00, -1.52] → [0.53, 0.09, 1.52] | — |
| 2 | Pista de boliche c/ setas | 🚫 provavelmente fora (boliche) | `bowling-alley-and-pool-hall-bowling-lane-module-arrows-414780de.glb` | 45,108 | 1,016 | 3/3 | 3 | 0 | 1.058 × 0.092 × 3.048 | [-0.53, 0.00, -1.52] → [0.53, 0.09, 1.52] | — |
| 3 | Par de canaletas (boliche) | 🚫 provavelmente fora (boliche) | `bowling-alley-and-pool-hall-bowling-gutter-pair-996931a5.glb` | 15,644 | 312 | 2/2 | 2 | 0 | 1.526 × 0.090 × 3.049 | [-0.76, 0.00, -1.53] → [0.76, 0.09, 1.52] | — |
| 4 | Approach + linha de falta (boliche) | 🚫 provavelmente fora (boliche) | `bowling-alley-and-pool-hall-bowling-approach-and-foul--abd3a2c0.glb` | 85,612 | 1,968 | 4/4 | 4 | 0 | 1.528 × 0.091 × 4.572 | [-0.76, 0.00, -2.29] → [0.76, 0.09, 2.29] | — |
| 5 | Pin deck com pinos montados | 🚫 provavelmente fora (boliche) | `bowling-alley-and-pool-hall-bowling-pin-deck-with-rack-8184af97.glb` | 230,920 | 5,752 | 5/5 | 5 | 0 | 1.524 × 0.720 × 1.301 | [-0.76, -0.00, -0.65] → [0.76, 0.72, 0.65] | — |
| 6 | Pin deck vazio | 🚫 provavelmente fora (boliche) | `bowling-alley-and-pool-hall-bowling-pin-deck-cleared-d09ee4f7.glb` | 49,028 | 1,072 | 5/5 | 5 | 0 | 1.524 × 0.720 × 1.301 | [-0.76, -0.00, -0.65] → [0.76, 0.72, 0.65] | — |
| 7 | Pino de boliche | 🚫 provavelmente fora (boliche) | `bowling-alley-and-pool-hall-bowling-pin-a135b977.glb` | 21,100 | 468 | 3/3 | 3 | 0 | 0.121 × 0.381 × 0.119 | [-0.06, 0.00, -0.06] → [0.06, 0.38, 0.06] | — |
| 8 | Máquina pinsetter | 🚫 provavelmente fora (boliche) | `bowling-alley-and-pool-hall-pinsetter-housing-72f2c440.glb` | 51,912 | 1,104 | 6/6 | 5 | 0 | 1.976 × 1.770 × 1.415 | [-1.22, 0.00, -0.66] → [0.75, 1.77, 0.76] | open, close |
| 9 | Retorno de bolas (boliche) | 🚫 provavelmente fora (boliche) | `bowling-alley-and-pool-hall-ball-return-unit-e3e0669f.glb` | 80,976 | 2,472 | 8/8 | 7 | 0 | 0.900 × 1.180 × 1.500 | [-0.45, 0.00, -0.75] → [0.45, 1.18, 0.75] | open, close |
| 10 | Suporte c/ bolas de boliche | 🚫 provavelmente fora (boliche) | `bowling-alley-and-pool-hall-ball-rack-with-balls-cb7bda9f.glb` | 134,368 | 5,976 | 8/8 | 8 | 0 | 1.460 × 0.708 × 0.515 | [-0.73, -0.00, -0.26] → [0.73, 0.71, 0.26] | — |
| 11 | Suporte bolas boliche (cores quentes) | 🚫 provavelmente fora (boliche) | `bowling-alley-and-pool-hall-ball-rack-with-balls-warm-0030c8a7.glb` | 207,472 | 5,976 | 7/7 | 7 | 0 | 1.460 × 0.708 × 0.515 | [-0.73, -0.00, -0.26] → [0.73, 0.71, 0.26] | — |
| 12 | Suporte bolas boliche (cores frias) | 🚫 provavelmente fora (boliche) | `bowling-alley-and-pool-hall-ball-rack-with-balls-cool-99ab2f97.glb` | 279,700 | 5,976 | 5/5 | 5 | 0 | 1.460 × 0.708 × 0.515 | [-0.73, -0.00, -0.26] → [0.73, 0.71, 0.26] | — |
| 13 | Suporte de bolas vazio (boliche) | 🚫 provavelmente fora (boliche) | `bowling-alley-and-pool-hall-ball-rack-empty-c8d74118.glb` | 27,940 | 576 | 3/3 | 3 | 0 | 1.460 × 0.554 × 0.515 | [-0.73, -0.00, -0.26] → [0.73, 0.55, 0.26] | — |
| 14 | Bola de boliche | 🚫 provavelmente fora (boliche) | `bowling-alley-and-pool-hall-bowling-ball-de3b7f6d.glb` | 44,156 | 900 | 2/2 | 2 | 0 | 0.218 × 0.218 × 0.216 | [-0.11, -0.00, -0.11] → [0.11, 0.22, 0.11] | spin |
| 15 | Bola de boliche marmorizada | 🚫 provavelmente fora (boliche) | `bowling-alley-and-pool-hall-bowling-ball-marbled-7a5993a0.glb` | 48,140 | 988 | 3/3 | 2 | 0 | 0.231 × 0.219 × 0.231 | [-0.12, -0.00, -0.12] → [0.12, 0.22, 0.12] | spin |
| 16 | Sapatos de boliche (par) | 🚫 provavelmente fora (boliche) | `bowling-alley-and-pool-hall-bowling-shoes-838b23f8.glb` | 68,760 | 1,716 | 4/4 | 4 | 0 | 0.275 × 0.130 × 0.292 | [-0.14, -0.00, -0.15] → [0.14, 0.13, 0.15] | — |
| 17 | Assentos divisores c/ tela de placar (boliche) | 🚫 provavelmente fora (boliche) | `bowling-alley-and-pool-hall-lane-divider-seating-1883064f.glb` | 81,908 | 1,856 | 7/7 | 6 | 0 | 1.460 × 1.533 × 1.160 | [-0.73, 0.00, -0.58] → [0.73, 1.53, 0.58] | tilt |
| 18 | Placa de número da pista | 🚫 provavelmente fora (boliche) | `bowling-alley-and-pool-hall-lane-number-sign-59288499.glb` | 19,212 | 448 | 7/7 | 5 | 0 | 0.900 × 0.745 × 0.140 | [-0.45, -0.72, -0.07] → [0.45, 0.02, 0.07] | — |
| 19 | Bumper rail (pista infantil) | 🚫 provavelmente fora (boliche) | `bowling-alley-and-pool-hall-bumper-rail-84280b46.glb` | 15,636 | 320 | 3/3 | 3 | 0 | 0.200 × 0.230 × 3.050 | [-0.10, 0.00, -1.53] → [0.10, 0.23, 1.53] | — |
| 20 | Mesa de sinuca 9 pés | ⭐ chave sinuca/boteco | `bowling-alley-and-pool-hall-pool-table-1e7397c5.glb` | 161,236 | 3,984 | 5/5 | 5 | 0 | 2.830 × 0.801 × 1.560 | [-1.41, 0.00, -0.78] → [1.41, 0.80, 0.78] | — |
| 21 | Bolas de sinuca montadas (15 + branca) | ⭐ chave sinuca/boteco | `bowling-alley-and-pool-hall-pool-balls-racked-9d23c69a.glb` | 23,868 | 4,832 | 23/23 | 5 | 0 | 0.289 × 0.057 × 1.116 | [-0.14, -0.00, -0.23] → [0.14, 0.06, 0.89] | — |
| 22 | Triângulo | ⭐ chave sinuca/boteco | `bowling-alley-and-pool-hall-triangle-rack-ba249df8.glb` | 11,408 | 232 | 2/2 | 2 | 0 | 0.304 × 0.038 × 0.350 | [-0.11, 0.00, -0.17] → [0.20, 0.04, 0.17] | — |
| 23 | Suporte de parede c/ 6 tacos | ⭐ chave sinuca/boteco | `bowling-alley-and-pool-hall-cue-rack-wall-62b104ec.glb` | 99,416 | 2,576 | 5/5 | 5 | 0 | 0.920 × 1.860 × 0.172 | [-0.46, 0.00, -0.01] → [0.46, 1.86, 0.16] | — |
| 24 | Taco de sinuca | ⭐ chave sinuca/boteco | `bowling-alley-and-pool-hall-pool-cue-03fdec43.glb` | 15,776 | 336 | 5/5 | 5 | 0 | 1.473 × 0.031 × 0.031 | [-0.74, -0.00, -0.02] → [0.74, 0.03, 0.02] | — |
| 25 | Giz (cubo) | ⭐ chave sinuca/boteco | `bowling-alley-and-pool-hall-chalk-cube-4e2cd4ca.glb` | 9,140 | 168 | 2/2 | 2 | 0 | 0.025 × 0.022 × 0.025 | [-0.01, 0.00, -0.01] → [0.01, 0.02, 0.01] | — |
| 26 | Placar lousa | ⭐ chave sinuca/boteco | `bowling-alley-and-pool-hall-scoreboard-slate-daf22010.glb` | 24,376 | 616 | 10/10 | 4 | 0 | 0.721 × 0.800 × 0.099 | [-0.36, -0.53, -0.00] → [0.36, 0.27, 0.10] | — |
| 27 | Alvo de dardos em armário de parede | ⭐ chave sinuca/boteco | `bowling-alley-and-pool-hall-dartboard-cabinet-4d3284da.glb` | 129,236 | 3,904 | 20/20 | 6 | 0 | 0.620 × 0.642 × 0.189 | [-0.31, -0.32, -0.10] → [0.31, 0.32, 0.09] | open, close |
| 28 | Alvo de dardos, armário aberto | ⭐ chave sinuca/boteco | `bowling-alley-and-pool-hall-dartboard-cabinet-open-fa1b41a0.glb` | 139,548 | 3,904 | 20/20 | 6 | 0 | 0.624 × 0.642 × 0.302 | [-0.31, -0.32, -0.23] → [0.31, 0.32, 0.07] | — |
| 29 | Dardos (jogo de 3, na caixa) | ⭐ chave sinuca/boteco | `bowling-alley-and-pool-hall-darts-set-c1bf166d.glb` | 58,364 | 1,364 | 4/4 | 4 | 0 | 0.190 × 0.062 × 0.104 | [-0.09, 0.00, -0.05] → [0.09, 0.06, 0.05] | — |
| 30 | Linha de arremesso (oche) | ⭐ chave sinuca/boteco | `bowling-alley-and-pool-hall-oche-line-88123955.glb` | 14,864 | 288 | 3/3 | 3 | 0 | 1.240 × 0.044 × 0.110 | [-0.62, 0.00, -0.06] → [0.62, 0.04, 0.06] | — |
| 31 | Mesa alta (poseur) | ⭐ chave sinuca/boteco | `bowling-alley-and-pool-hall-high-table-bfa5bc35.glb` | 17,616 | 384 | 3/3 | 3 | 0 | 0.700 × 1.050 × 0.700 | [-0.35, 0.00, -0.35] → [0.35, 1.05, 0.35] | — |
| 32 | Banqueta de bar | ⭐ chave sinuca/boteco | `bowling-alley-and-pool-hall-bar-stool-fbffb1b6.glb` | 45,912 | 1,066 | 4/4 | 4 | 0 | 0.514 × 1.020 × 0.514 | [-0.26, 0.00, -0.26] → [0.26, 1.02, 0.26] | — |
| 33 | Balcão de aluguel de sapatos c/ nichos (boliche) | 🚫 provavelmente fora (boliche) | `bowling-alley-and-pool-hall-shoe-hire-counter-07376aed.glb` | 282,076 | 6,944 | 8/8 | 8 | 0 | 2.400 × 1.900 × 1.361 | [-1.20, 0.00, -0.96] → [1.20, 1.90, 0.40] | — |
| 34 | Fliperama (arcade) | ⭐ chave sinuca/boteco | `bowling-alley-and-pool-hall-arcade-cabinet-bff3a400.glb` | 61,280 | 1,344 | 7/7 | 7 | 0 | 0.760 × 1.851 × 0.761 | [-0.38, 0.00, -0.37] → [0.38, 1.85, 0.39] | — |
| 35 | Jukebox | ⭐ chave sinuca/boteco | `bowling-alley-and-pool-hall-jukebox-15ed8fab.glb` | 81,376 | 1,736 | 9/9 | 8 | 0 | 0.980 × 1.520 × 0.687 | [-0.49, 0.00, -0.31] → [0.49, 1.52, 0.38] | open, close |
| 36 | Máquina de bebidas (vending) | ⭐ chave sinuca/boteco | `bowling-alley-and-pool-hall-vending-machine-d892b716.glb` | 173,732 | 4,096 | 10/10 | 9 | 0 | 1.000 × 1.950 × 0.859 | [-0.50, 0.00, -0.41] → [0.50, 1.95, 0.45] | open, close |
| 37 | Balcão de bar (seção) | ⭐ chave sinuca/boteco | `bowling-alley-and-pool-hall-bar-counter-section-42b3060a.glb` | 49,648 | 1,076 | 5/5 | 5 | 0 | 1.800 × 1.460 × 0.823 | [-0.90, -0.00, -0.34] → [0.90, 1.46, 0.48] | — |
| 38 | Bandeja de bebidas c/ copos | 🏠 ambiente/boteco | `bowling-alley-and-pool-hall-drinks-tray-ee62e2d6.glb` | 51,228 | 1,240 | 4/4 | 4 | 0 | 0.448 × 0.196 × 0.328 | [-0.22, 0.00, -0.16] → [0.22, 0.20, 0.16] | — |
| 39 | Cesta de petiscos | 🏠 ambiente/boteco | `bowling-alley-and-pool-hall-snack-basket-13216285.glb` | 70,776 | 1,744 | 4/4 | 4 | 0 | 0.276 × 0.116 × 0.206 | [-0.14, -0.00, -0.10] → [0.14, 0.12, 0.10] | — |
| 40 | Letreiro neon de parede | ⭐ chave sinuca/boteco | `bowling-alley-and-pool-hall-neon-wall-sign-c0d20cba.glb` | 38,804 | 1,204 | 11/11 | 5 | 0 | 1.700 × 0.780 × 0.108 | [-0.85, -0.39, -0.05] → [0.85, 0.39, 0.06] | — |
| 41 | Carpete estampado (módulo de piso) | 🏠 ambiente/boteco | `bowling-alley-and-pool-hall-carpet-floor-module-6fd93cda.glb` | 40,072 | 872 | 4/4 | 4 | 0 | 2.000 × 0.023 × 2.000 | [-1.00, -0.00, -1.00] → [1.00, 0.02, 1.00] | — |
| 42 | Piso liso (módulo) | 🏠 ambiente/boteco | `bowling-alley-and-pool-hall-plain-floor-module-4400d627.glb` | 3,824 | 64 | 1/1 | 1 | 0 | 2.000 × 0.020 × 2.000 | [-1.00, -0.00, -1.00] → [1.00, 0.02, 1.00] | — |
| 43 | Painel de parede (módulo) | 🏠 ambiente/boteco | `bowling-alley-and-pool-hall-wall-panel-module-2473be30.glb` | 34,092 | 768 | 4/4 | 4 | 0 | 1.998 × 2.602 × 0.131 | [-1.00, 0.00, -0.10] → [1.00, 2.60, 0.03] | — |
| 44 | Banco corrido (bench) | 🏠 ambiente/boteco | `bowling-alley-and-pool-hall-bench-seating-run-cb58ccd2.glb` | 43,872 | 1,004 | 3/3 | 3 | 0 | 1.760 × 0.839 × 0.513 | [-0.88, 0.00, -0.26] → [0.88, 0.84, 0.25] | — |
| 45 | Lixeira | 🏠 ambiente/boteco | `bowling-alley-and-pool-hall-litter-bin-dbd9bb67.glb` | 23,844 | 528 | 4/4 | 4 | 0 | 0.399 × 0.780 × 0.393 | [-0.20, 0.00, -0.20] → [0.20, 0.78, 0.20] | — |
| 46 | Kit de limpeza de pista (boliche) | 🚫 provavelmente fora (boliche) | `bowling-alley-and-pool-hall-cleaning-kit-de7accdf.glb` | 30,840 | 616 | 7/7 | 7 | 0 | 0.949 × 1.365 × 0.384 | [-0.28, -0.00, -0.21] → [0.67, 1.36, 0.17] | — |
| 47 | Barra de luz de teto | 🏠 ambiente/boteco | `bowling-alley-and-pool-hall-ceiling-light-bar-7e990452.glb` | 19,176 | 496 | 8/8 | 3 | 0 | 2.400 × 0.560 × 0.160 | [-1.20, -0.56, -0.08] → [1.20, 0.00, 0.08] | — |
| 48 | CENA: salão completo montado (boliche + sinuca) | 🎬 cena de referência | `bowling-alley-and-pool-hall-bowling-alle-4f825364-starter-scene.glb` | 2,747,944 | 79,062/253,182 | 262/965 | 12 | 0 | 17.200 × 3.500 × 18.669 | [-8.10, -0.00, -11.67] → [9.10, 3.50, 7.00] | — |
| 49 | CENA: canto sinuca + dardos montado | 🎬 cena de referência | `bowling-alley-and-pool-hall-pool-and-darts-corner-534c9d7a.glb` | 1,358,584 | 37,502/80,722 | 169/356 | 11 | 0 | 10.404 × 3.500 × 10.500 | [-5.10, -0.00, -5.50] → [5.30, 3.50, 5.00] | — |

## 🚫 Provavelmente fora (boliche)

- Pista de boliche (módulo) (`bowling-alley-and-pool-hall-bowling-lane-module-b6009a8a.glb`, 41.7 KB, 960 tris)
- Pista de boliche c/ setas (`bowling-alley-and-pool-hall-bowling-lane-module-arrows-414780de.glb`, 44.1 KB, 1,016 tris)
- Par de canaletas (boliche) (`bowling-alley-and-pool-hall-bowling-gutter-pair-996931a5.glb`, 15.3 KB, 312 tris)
- Approach + linha de falta (boliche) (`bowling-alley-and-pool-hall-bowling-approach-and-foul--abd3a2c0.glb`, 83.6 KB, 1,968 tris)
- Pin deck com pinos montados (`bowling-alley-and-pool-hall-bowling-pin-deck-with-rack-8184af97.glb`, 225.5 KB, 5,752 tris)
- Pin deck vazio (`bowling-alley-and-pool-hall-bowling-pin-deck-cleared-d09ee4f7.glb`, 47.9 KB, 1,072 tris)
- Pino de boliche (`bowling-alley-and-pool-hall-bowling-pin-a135b977.glb`, 20.6 KB, 468 tris)
- Máquina pinsetter (`bowling-alley-and-pool-hall-pinsetter-housing-72f2c440.glb`, 50.7 KB, 1,104 tris)
- Retorno de bolas (boliche) (`bowling-alley-and-pool-hall-ball-return-unit-e3e0669f.glb`, 79.1 KB, 2,472 tris)
- Suporte c/ bolas de boliche (`bowling-alley-and-pool-hall-ball-rack-with-balls-cb7bda9f.glb`, 131.2 KB, 5,976 tris)
- Suporte bolas boliche (cores quentes) (`bowling-alley-and-pool-hall-ball-rack-with-balls-warm-0030c8a7.glb`, 202.6 KB, 5,976 tris)
- Suporte bolas boliche (cores frias) (`bowling-alley-and-pool-hall-ball-rack-with-balls-cool-99ab2f97.glb`, 273.1 KB, 5,976 tris)
- Suporte de bolas vazio (boliche) (`bowling-alley-and-pool-hall-ball-rack-empty-c8d74118.glb`, 27.3 KB, 576 tris)
- Bola de boliche (`bowling-alley-and-pool-hall-bowling-ball-de3b7f6d.glb`, 43.1 KB, 900 tris)
- Bola de boliche marmorizada (`bowling-alley-and-pool-hall-bowling-ball-marbled-7a5993a0.glb`, 47.0 KB, 988 tris)
- Sapatos de boliche (par) (`bowling-alley-and-pool-hall-bowling-shoes-838b23f8.glb`, 67.1 KB, 1,716 tris)
- Assentos divisores c/ tela de placar (boliche) (`bowling-alley-and-pool-hall-lane-divider-seating-1883064f.glb`, 80.0 KB, 1,856 tris) — assentos+tela reaproveitáveis como espera/placar, mas nasceu pra pista.
- Placa de número da pista (`bowling-alley-and-pool-hall-lane-number-sign-59288499.glb`, 18.8 KB, 448 tris)
- Bumper rail (pista infantil) (`bowling-alley-and-pool-hall-bumper-rail-84280b46.glb`, 15.3 KB, 320 tris)
- Balcão de aluguel de sapatos c/ nichos (boliche) (`bowling-alley-and-pool-hall-shoe-hire-counter-07376aed.glb`, 275.5 KB, 6,944 tris) — reaproveitável como balcão/recepção se tirar os nichos de sapatos da leitura visual.
- Kit de limpeza de pista (boliche) (`bowling-alley-and-pool-hall-cleaning-kit-de7accdf.glb`, 30.1 KB, 616 tris)

## Notas pra etapa futura de integração (só registro, nada feito)

- Mesa de sinuca: leito 2,54 × 1,27 m, topo das tabelas a 0,80 m (descrição do manifesto); bbox total acima inclui tabelas/pernas. Física atual do Capotou não deve ser trocada sem mapear leito/tabelas/caçapas pra essas medidas.
- Bolas montadas: 15 bolas de 57,2 mm + branca, conjunto com base em y=0 — feito pra pousar direto sobre o leito (somar a altura do leito).
- Alvo de dardos: origem no centro (bull) — pendurar a 1,73 m; oche a 2,37 m da face (descrição do manifesto). Conferir bbox: o armário se estende abaixo/acima da origem.
- Carpete/piso/parede são módulos de ~2 m; banco corrido ~1,8 m; balcão é uma seção repetível.
- Paleta do pacote é magenta/teal/navy (boliche americano) — provavelmente precisa recolorir materiais pra identidade de boteco brasileiro; como não há texturas, é só trocar cor de material.
- Kit ⭐+🏠 soma 1.442.484 bytes (~1,44 MB) e 39.826 tris: leve pra celular. As 2 cenas juntas são 4.106.528 bytes (~4,11 MB) — servem de referência de layout/escala, não precisam entrar no jogo.
- Peças geradas por IA segundo o manifesto (`aiGenerated: true`, modelo "Claude Opus 5") — licença CC0 declarada mesmo assim; ver ORIGEM-E-LICENCA.md.
