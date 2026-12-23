# Origem e licença — Late Night UI Kit Vol.1

Registro feito em 2026-12-22, na tarefa de preparação da UI neon do Capotou
(só download + plano; nada foi integrado ao jogo).

## Origem

- Página oficial: https://lazyneonstudio.itch.io/late-night-ui-kit-vol1
  ("late night ui kit vol.1 by lazy neon studio")
- Arquivo baixado: `lazyneon-late-night-ui-kit-vol1-v1.0.zip`
  (8.816.923 bytes; a página anuncia 8.4 MB)
- SHA-256 do ZIP: `52eab89043bb8d792d0d8251055ece92cfdc8f9b0f6e51b788e087e404294b93`
- Upload no itch.io: id `20739988`, publicado em 22/11/2026 (data exibida na
  página de download); `changelog.txt` interno: "v1.0 (2026-11-22)".
- Download feito por `curl`, sem login e sem captcha, pelo fluxo gratuito
  oficial do itch.io ("Name your own price", preço mínimo 0):
  1. `GET` da página do pacote (coleta do `csrf_token` e do cookie);
  2. `POST /late-night-ui-kit-vol1/download_url` com o CSRF → URL assinada da
     página de download;
  3. `POST /late-night-ui-kit-vol1/file/20739988?source=game_download` com o
     CSRF → URL temporária do arquivo; `GET` dessa URL salvou o ZIP.
- Conteúdo extraído em `extracted/late-night-ui-kit-vol1/` (268 arquivos:
  132 PNG + 132 SVG + `preview.png`, `readme.txt`, `license.txt`,
  `changelog.txt`). Inventário completo em `INVENTARIO.md`, nesta pasta.
- Descrição pública confirmada na página e no `readme.txt` interno:
  22 peças neon × 6 cores (pink, cyan, purple, yellow, green, red) = 132;
  botões (2 em branco + play/continue/settings/quit/ok/cancel), 2 painéis,
  barras 0/25/50/75/100%, toggle on/off, checkbox on/off, radio on/off e
  slider; PNG transparentes + SVG editáveis; fonte dos botões rotulados:
  Montserrat Thin (OFL), segundo o readme.

## Licença

- **CC0 1.0 Universal** (dedicação ao domínio público), sem crédito exigido,
  uso comercial permitido — texto em `extracted/late-night-ui-kit-vol1/license.txt`
  e selo CC0 na página do itch.io.
- **Fora do CC0 (NÃO usar):** o nome "lazy neon", o logo/marca em anel do
  estúdio e a arte de capa do pacote. Não usar para brandear o Capotou nem
  sugerir que o estúdio fez ou endossa o jogo.
- **Divulgação de IA:** a página marca "AI Disclosure: AI Assisted" e o
  readme/license declaram o pacote **100% gerado por IA** ("made with ai and
  code, and were not edited by hand"). Registrar isso se um dia houver página
  de créditos do jogo — não é exigência da CC0, é transparência.
- Os SVG trazem um comentário interno com o nome do estúdio
  (`<!-- lazy neon studio / late night ui kit vol.1 / ... / cc0 -->`).
  Ao derivar/integrar, remover esse comentário (não é crédito exigido e o
  nome não está coberto pela CC0).

## O que NÃO foi feito

- Nada foi integrado ao jogo: nenhum arquivo de `src/`, HTML ou build foi
  alterado nesta tarefa. O plano de integração está em
  `../../docs/ui-neon-plano.md`.
