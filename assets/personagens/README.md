# Personagens GLB do Capotou

Modelos procedurais gerados por `ferramentas/gerar-personagens-glb.mjs`
a partir das definições de `src/three/archetypes.js`. Não edite os `.glb`
na mão: ajuste o arquétipo/gerador e regenere.

## Como regenerar

```sh
node ferramentas/gerar-personagens-glb.mjs            # os 5 modelos + esta tabela
node ferramentas/gerar-personagens-glb.mjs punk       # só um modelo
node ferramentas/preview-personagens-glb.mjs          # previews em capturas-3d/personagens-glb/
```

## Modelos

| Arquivo | Personagem | Altura (m) | Triângulos | Materiais | Texturas | Bones | Tamanho (KB) |
|---|---|---:|---:|---:|---:|---:|---:|
| `bartender.glb` | Bartender | 1.76 | 20536 | 20 | 26 | 19 | 616 |
| `regular.glb` | Frequentador | 1.72 | 19744 | 20 | 30 | 19 | 615 |
| `businessman.glb` | Empresário | 1.82 | 17924 | 18 | 29 | 19 | 545 |
| `old_woman.glb` | Senhorinha | 1.58 | 22836 | 24 | 29 | 19 | 684 |
| `punk.glb` | Punk | 1.70 | 24942 | 25 | 38 | 19 | 765 |

## Convenções

- T-pose (braços horizontais), corpo inteiro, de frente para **+Z**, pés em `y = 0`,
  altura total = `archetype.height`.
- Rig humanoid: `Hips, Spine, Chest, Neck, Head, Shoulder.L/R, UpperArm.L/R,
  Forearm.L/R, Hand.L/R, UpperLeg.L/R, LowerLeg.L/R, Foot.L/R`, com skin,
  `inverseBindMatrices`, `JOINTS_0`/`WEIGHTS_0` (suavizados nas juntas).
- Materiais PBR glTF 2.0 com `baseColorTexture`, `normalTexture` e
  `metallicRoughnessTexture` embutidas (PNG procedural: couro gasto/polido/
  arranhado, algodão, xadrez desbotado, jeans, lã, tricô, floral, pele).
- O gerador valida cada arquivo relendo o GLB (chunks, accessors dentro dos
  buffers, bones, texturas PNG, bounding box/altura) e falha se algo sair do alvo.
