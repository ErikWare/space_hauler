#!/usr/bin/env python3
"""Inline three.js, both rigs and a little art from each world into one page: python3 tools/animal_demo/build_demo.py"""
import base64
import io
import json
import os

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
NODES = {"mira": "tree_oak_a", "cinder": "tree_ember_a", "sorn": "tree_cactus_a", "dusk": "tree_pine_b", "vesper": "tree_jungle_a", "selene": "tree_crystal_a"}


def read(*p):
    with open(os.path.join(*p)) as f:
        return f.read()


def webp(world, name):
    b = io.BytesIO()
    Image.open(os.path.join(ROOT, "sprites", world, name + ".png")).save(b, "WEBP", quality=88, method=6)
    return "data:image/webp;base64," + base64.b64encode(b.getvalue()).decode()


art = {}
for w, n in NODES.items():
    art[w + "/ground"] = webp(w, w + "_flat_grass_base")
    art[w + "/node"] = webp(w, "node_" + n)
page = read(HERE, "template.html")
for mark, body in (("/*THREE*/", read(ROOT, "src/vendor/three.bundle.js")), ("/*RIG*/", read(ROOT, "src/game/char_rig.js")), ("/*ANIMALS*/", read(ROOT, "src/game/animal_rig.js")), ("/*ART*/{}", json.dumps(art))):
    assert page.count(mark) == 1 and "</script" not in body, mark
    page = page.replace(mark, body)
out = os.path.join(HERE, "animal_demo.html")
with open(out, "w") as f:
    f.write(page)
print(out, len(page) // 1024, "KB")
