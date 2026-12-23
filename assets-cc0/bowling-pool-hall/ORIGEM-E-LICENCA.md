# Origem e licença — Bowling Alley and Pool Hall

- **Pacote:** Bowling Alley and Pool Hall (id 262, slug `bowling-alley-and-pool-hall`)
- **Página do pacote:** https://3dassets.dev/packs/bowling-alley-and-pool-hall
- **Manifesto JSON:** https://3dassets.dev/api/v1/packs/bowling-alley-and-pool-hall
  (salvo localmente como `manifest.json`, sem edição)
- **Arquivos GLB:** baixados das URLs `cdnUrl` do manifesto, padrão
  `https://cdn.3dassets.dev/assets/<id>/v1/model.glb`
- **Data do download:** 2026-12-22 (America/Sao_Paulo)

## Licença confirmada

**CC0 1.0 Universal, sem atribuição obrigatória.**

Confirmado em duas fontes no dia do download:

1. Na página do pacote: “Licence: CC0 1.0 Universal (no attribution required)”,
   junto de “49 GLB models, 7.1 MB in total”, “Units: metres, +Y up” e
   “Loading: three.js GLTFLoader; no additional decoders required”.
2. No manifesto JSON: `licenseLabel: "CC0 1.0 Universal"` no pacote e, em cada
   um dos 49 assets, `license: { slug: "cc0-1.0", name: "CC0 1.0 Universal",
   url: "https://creativecommons.org/publicdomain/zero/1.0/",
   attributionRequired: false }`.

Texto da licença: https://creativecommons.org/publicdomain/zero/1.0/

Observação de transparência: o manifesto declara os modelos como gerados por
IA (`aiGenerated: true`, `aiModels: ["Claude Opus 5"]`, 49 de 49). A licença
CC0 acima é a declarada pela página/manifesto mesmo assim.

## O que foi baixado

- `manifest.json` — manifesto bruto da API (49 assets).
- `modelos/` — **todos os 49 GLB do manifesto**, 7.412.208 bytes no total
  (7,41 MB / 7,07 MiB), 203.806 triângulos de geometria única. Inclui as 2
  cenas montadas (salão completo e canto sinuca+dardos) e as 21 peças de
  boliche — nada foi filtrado no download; a seleção está no `INVENTARIO.md`.
- Nome local de cada arquivo = `slug` do manifesto + `.glb` (ex.:
  `bowling-alley-and-pool-hall-pool-table-1e7397c5.glb`). No CDN todos os
  arquivos se chamam `model.glb`, então o slug é o identificador original que
  evita colisão e mantém o rastreio até o manifesto.
- Nenhuma falha de download; tamanho de cada arquivo conferido byte a byte
  contra `stats.fileSize` do manifesto, e o cabeçalho `glTF` validado.

## Estado

Preparação apenas: **nenhum arquivo do jogo foi modificado e nada foi
publicado**. Inventário completo, peças-chave e notas de integração futura em
`INVENTARIO.md`.
