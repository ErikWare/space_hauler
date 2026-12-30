#!/usr/bin/env python3
"""Inline three.js, the rigs and each world's ground and crops into one page: python3 tools/farm_demo/build_demo.py"""
import base64
import io
import json
import os

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
CROPS = {"mira": "carrot grain tomato", "cinder": "pepper gourd root", "sorn": "melon bean pear", "dusk": "leek turnip frostberry", "vesper": "glowfruit grape corn", "selene": "sprout tuber domeberry"}


def read(*p):
    with open(os.path.join(*p)) as f:
        return f.read()


def webp(world, name):
    b = io.BytesIO()
    Image.open(os.path.join(ROOT, "sprites", world, name + ".png")).save(b, "WEBP", quality=88, method=6)
    return "data:image/webp;base64," + base64.b64encode(b.getvalue()).decode()


art = {"hero": webp("mira", "hero_s_0")}
for w, crops in CROPS.items():
    art[w + "/ground"] = webp(w, w + "_flat_grass_base")
    art[w + "/soil"] = webp(w, w + "_flat_soil_tilled")
    for i, c in enumerate(crops.split()):
        for s in "123":
            art[f"{w}/crop{i}_{s}"] = webp(w, f"crop_{c}_{s}")
page = read(HERE, "template.html")
for mark, body in (("/*THREE*/", read(ROOT, "src/vendor/three.bundle.js")), ("/*RIG*/", read(ROOT, "src/game/char_rig.js")), ("/*BLDG*/", read(ROOT, "src/game/bldg_rig.js")), ("/*FARM*/", read(ROOT, "src/game/farm_rig.js")), ("/*ART*/{}", json.dumps(art))):
    assert page.count(mark) == 1 and "</script" not in body, mark
    page = page.replace(mark, body)
out = os.path.join(HERE, "farm_demo.html")
with open(out, "w") as f:
    f.write(page)
print(out, len(page) // 1024, "KB")
