#!/usr/bin/env python3
"""Embute as capturas da landing como JPEG base64 em server/landing-shots.mjs.
Motivo: o snapshot-push para o GitHub só leva arquivos de texto; sem isto as
capturas dariam 404 no Render. Requer Pillow (só para regenerar)."""
from PIL import Image
import base64, io, os
SHOTS = ['02-mapa-cidade.png', '03-menu-construir.png',
         '30-mapa-terreno-futurista.png', '31-painel-imperio.png',
         '34-online-aliancas.png', '35-online-marketplace.png']
root = os.path.join(os.path.dirname(__file__), '..')
out = ["// Capturas reais do jogo embutidas (JPEG base64) para a landing /sobre.",
       "// Gerado por tools/embed-landing-shots.py a partir de screenshots/*.png.",
       "export const LANDING_SHOTS_JPEG = {"]
for s in SHOTS:
    im = Image.open(os.path.join(root, 'screenshots', s)).convert('RGB')
    im = im.resize((340, round(im.height * 340 / im.width)))
    buf = io.BytesIO(); im.save(buf, 'JPEG', quality=62, optimize=True)
    out.append(f"  '{s}': '{base64.b64encode(buf.getvalue()).decode()}',")
out.append("};")
open(os.path.join(root, 'server', 'landing-shots.mjs'), 'w').write("\n".join(out) + "\n")
print('server/landing-shots.mjs', os.path.getsize(os.path.join(root, 'server', 'landing-shots.mjs')))
