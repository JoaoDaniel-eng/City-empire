#!/usr/bin/env python3
"""Comparativo antes/depois da UI neon v1.8.0: mesma navegação/save,
lado a lado com rótulo e divisor + folha de miniaturas.
Uso: python3 testes/comparativo-ui-neon.py
Saída: capturas-3d/ui-neon-comparativo/*.png + miniaturas.png"""
import os
from PIL import Image, ImageDraw, ImageFont

BASE = os.path.join(os.path.dirname(__file__), "..", "capturas-3d")
ANTES = os.path.join(BASE, "ui-neon-antes")
DEPOIS = os.path.join(BASE, "ui-neon-depois")
OUT = os.path.join(BASE, "ui-neon-comparativo")
os.makedirs(OUT, exist_ok=True)


def font(size):
    for path in ("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
                 "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf"):
        if os.path.exists(path):
            return ImageFont.truetype(path, size)
    return ImageFont.load_default()


def labeled(img, text, h=44):
    bar = Image.new("RGB", (img.width, h), (5, 7, 15))
    d = ImageDraw.Draw(bar)
    f = font(25)
    tw = d.textlength(text, font=f)
    d.text(((img.width - tw) / 2, 8), text, fill=(0, 229, 255), font=f)
    out = Image.new("RGB", (img.width, img.height + h))
    out.paste(bar, (0, 0))
    out.paste(img, (0, h))
    return out


names = sorted(f for f in os.listdir(ANTES) if f.endswith(".png"))
thumbs = []
for name in names:
    d_path = os.path.join(DEPOIS, name)
    if not os.path.exists(d_path):
        print("faltando depois:", name)
        continue
    a = labeled(Image.open(os.path.join(ANTES, name)).convert("RGB"), "ANTES  v1.7.0")
    d = labeled(Image.open(d_path).convert("RGB"), "DEPOIS  v1.8.0 NEON")
    div = 6
    pair = Image.new("RGB", (a.width + div + d.width, a.height), (0, 229, 255))
    pair.paste(a, (0, 0))
    pair.paste(d, (a.width + div, 0))
    pair.save(os.path.join(OUT, name))
    tw = 380
    thumbs.append((name[:-4], pair.resize((tw, int(pair.height * tw / pair.width)))))
    print("ok", name, pair.size)

if thumbs:
    cols = 3
    rows = (len(thumbs) + cols - 1) // cols
    cw = max(t.width for _, t in thumbs) + 12
    ch = max(t.height for _, t in thumbs) + 34
    sheet = Image.new("RGB", (cols * cw + 12, rows * ch + 12), (5, 7, 15))
    draw = ImageDraw.Draw(sheet)
    for i, (name, t) in enumerate(thumbs):
        x = 12 + (i % cols) * cw
        y = 12 + (i // cols) * ch
        draw.text((x, y), name, fill=(0, 229, 255), font=font(19))
        sheet.paste(t, (x, y + 26))
    sheet.save(os.path.join(OUT, "miniaturas.png"))
    print("miniaturas:", sheet.size, len(thumbs), "pares")
