#!/usr/bin/env python3
"""Comparativo antes/depois do pacote gráfico: mesma cena/câmera/estado,
lado a lado com rótulo e divisor (nunca emenda no meio do assunto).
Uso: python3 testes/comparativo-graficos.py
Saída: capturas-3d/graficos-comparativo/*.png + folha de miniaturas."""
import os
from PIL import Image, ImageDraw, ImageFont

BASE = os.path.join(os.path.dirname(__file__), "..", "capturas-3d")
ANTES = os.path.join(BASE, "graficos-antes")
DEPOIS = os.path.join(BASE, "graficos-depois")
OUT = os.path.join(BASE, "graficos-comparativo")
os.makedirs(OUT, exist_ok=True)

SCENES = ["lobby", "ambiente", "mesa-cartas", "sinuca-mira", "close-bolas", "praia", "festa"]
DEVICES = ["mobile", "desktop"]


def font(size):
    for path in ("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
                 "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf"):
        if os.path.exists(path):
            return ImageFont.truetype(path, size)
    return ImageFont.load_default()


def labeled(img, text, h=44):
    bar = Image.new("RGB", (img.width, h), (24, 12, 4))
    d = ImageDraw.Draw(bar)
    f = font(26)
    tw = d.textlength(text, font=f)
    d.text(((img.width - tw) / 2, 8), text, fill=(255, 233, 176), font=f)
    out = Image.new("RGB", (img.width, img.height + h))
    out.paste(bar, (0, 0))
    out.paste(img, (0, h))
    return out


thumbs = []
for device in DEVICES:
    for scene in SCENES:
        a_path = os.path.join(ANTES, f"{device}-{scene}.png")
        d_path = os.path.join(DEPOIS, f"{device}-{scene}.png")
        if not (os.path.exists(a_path) and os.path.exists(d_path)):
            print("faltando:", device, scene)
            continue
        a = labeled(Image.open(a_path).convert("RGB"), "ANTES  v1.3.1")
        d = labeled(Image.open(d_path).convert("RGB"), "DEPOIS  v1.4.0")
        div = 6
        pair = Image.new("RGB", (a.width + div + d.width, a.height), (255, 210, 77))
        pair.paste(a, (0, 0))
        pair.paste(d, (a.width + div, 0))
        pair.save(os.path.join(OUT, f"{device}-{scene}.png"))
        # miniatura do par (teste de miniatura: tem que dar pra ver a diferença)
        tw = 360
        thumbs.append((f"{device} {scene}",
                       pair.resize((tw, int(pair.height * tw / pair.width)))))
        print("ok", device, scene, pair.size)

if thumbs:
    cols = 2
    rows = (len(thumbs) + cols - 1) // cols
    cw = max(t.width for _, t in thumbs) + 12
    ch = max(t.height for _, t in thumbs) + 34
    sheet = Image.new("RGB", (cols * cw + 12, rows * ch + 12), (30, 18, 8))
    draw = ImageDraw.Draw(sheet)
    for i, (name, t) in enumerate(thumbs):
        x = 12 + (i % cols) * cw
        y = 12 + (i // cols) * ch
        draw.text((x, y), name, fill=(255, 233, 176), font=font(20))
        sheet.paste(t, (x, y + 26))
    sheet.save(os.path.join(OUT, "miniaturas.png"))
    print("miniaturas:", sheet.size)
