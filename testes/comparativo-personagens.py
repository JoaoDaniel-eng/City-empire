#!/usr/bin/env python3
"""Monta antes/depois dos personagens (mesma câmera/luz/estado).

Uso: python3 testes/comparativo-personagens.py
Lê capturas-3d/personagens-antes e personagens-depois; escreve
capturas-3d/personagens-comparativo/ com pares rotulados e miniaturas.
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
ANTES = ROOT / "capturas-3d" / "personagens-antes"
DEPOIS = ROOT / "capturas-3d" / "personagens-depois"
OUT = ROOT / "capturas-3d" / "personagens-comparativo"
OUT.mkdir(parents=True, exist_ok=True)

IDS = ["ze-do-balcao", "dona-cida", "tonhao", "seu-nestor",
       "bia-do-acai", "rafa-moicano", "vovo-mirtes", "cabo-jorge"]
NAMES = {
    "ze-do-balcao": "Zé do Balcão", "dona-cida": "Dona Cida",
    "tonhao": "Tonhão", "seu-nestor": "Seu Nestor",
    "bia-do-acai": "Bia do Açaí", "rafa-moicano": "Rafa Moicano",
    "vovo-mirtes": "Vovó Mirtes", "cabo-jorge": "Cabo Jorge",
    "elenco": "Elenco", "mesa-cartas": "Mesa de cartas",
    "sinuca-nestor": "Sinuca — Nestor",
}
SCENES = []
for cid in IDS:
    SCENES += [f"{cid}-rosto", f"{cid}-corpo"]
SCENES += ["elenco", "mesa-cartas", "sinuca-nestor"]


def font(size):
    for path in ["/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
                 "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf"]:
        if Path(path).exists():
            return ImageFont.truetype(path, size)
    return ImageFont.load_default()


def pair(kind, scene):
    a = Image.open(ANTES / f"{kind}-{scene}.png").convert("RGB")
    d = Image.open(DEPOIS / f"{kind}-{scene}.png").convert("RGB")
    if a.size != d.size:
        d = d.resize(a.size, Image.LANCZOS)
    w, h = a.size
    bar = max(34, h // 22)
    out = Image.new("RGB", (w * 2 + 4, h + bar), (24, 16, 10))
    out.paste(a, (0, bar))
    out.paste(d, (w + 4, bar))
    draw = ImageDraw.Draw(out)
    f = font(max(18, bar // 2))
    draw.text((w // 2, bar // 2), "ANTES  v1.4.0", font=f,
              fill=(255, 230, 190), anchor="mm")
    draw.text((w + 4 + w // 2, bar // 2), "DEPOIS  v1.5.0", font=f,
              fill=(255, 230, 190), anchor="mm")
    draw.rectangle([w, bar, w + 3, bar + h], fill=(244, 197, 66))
    path = OUT / f"{kind}-{scene}.png"
    out.save(path, optimize=True)
    return path


def main():
    made = []
    for kind in ["mobile", "desktop"]:
        for scene in SCENES:
            made.append(pair(kind, scene))
    # Folha de miniaturas: rosto + corpo dos 8, mobile, lado a lado.
    cell_w, cell_h, label_h = 300, 430, 34
    sheet = Image.new("RGB", (cell_w * 4, (cell_h + label_h) * 4), (24, 16, 10))
    draw = ImageDraw.Draw(sheet)
    f = font(21)
    for i, cid in enumerate(IDS):
        for j, view in enumerate(["rosto", "corpo"]):
            img = Image.open(OUT / f"mobile-{cid}-{view}.png").convert("RGB")
            img.thumbnail((cell_w, cell_h), Image.LANCZOS)
            col = (i % 2) * 2 + j
            row = i // 2
            x = col * cell_w + (cell_w - img.width) // 2
            y = row * (cell_h + label_h) + label_h
            sheet.paste(img, (x, y))
            draw.text((col * cell_w + cell_w // 2, row * (cell_h + label_h) + label_h // 2),
                      f"{NAMES[cid]} — {view}", font=f, fill=(255, 230, 190), anchor="mm")
    sheet.save(OUT / "miniaturas.png", optimize=True)
    print(f"{len(made)} pares + miniaturas em {OUT}")


if __name__ == "__main__":
    main()
