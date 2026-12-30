#!/usr/bin/env python3
"""Inline three.js, the character rig, the ambient layer and a little art from each world into one page: python3 tools/ambient_demo/build_demo.py"""
import base64
import io
import json
import os

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
NODES = {
    "mira": ["tree_oak_a", "tree_birch", "rock_mossy"], "cinder": ["tree_ember_a", "tree_charspire", "rock_basalt_a"], "sorn": ["tree_acacia", "tree_cactus_a", "rock_sand_a"],
    "dusk": ["tree_pine_a", "tree_pine_b", "rock_snowcap"], "vesper": ["tree_jungle_a", "tree_fern", "rock_crystal"], "selene": ["tree_crystal_a", "tree_lichen", "rock_moon_a"],
}
CROPS = {"mira": "tomato", "cinder": "pepper", "sorn": "melon", "dusk": "frostberry", "vesper": "corn", "selene": "sprout"}


def read(*p):
    with open(os.path.join(*p)) as f:
        return f.read()


def webp(world, name, tall=0):
    im = Image.open(os.path.join(ROOT, "sprites", world, name + ".png"))
    if tall and im.height > tall:
        im = im.resize((round(im.width * tall / im.height), tall), Image.LANCZOS)
    b = io.BytesIO()
    im.save(b, "WEBP", quality=88, method=6)
    return "data:image/webp;base64," + base64.b64encode(b.getvalue()).decode()


art = {}
for w in NODES:
    for key, name in (("ground", "grass_base"), ("path", "path_stone"), ("water", "water_stream"), ("soil", "soil_tilled")):
        art[w + "/" + key] = webp(w, w + "_flat_" + name)
    art[w + "/lamp"] = webp(w, "way_lamp", 186)
    art[w + "/crop"] = webp(w, "crop_" + CROPS[w] + "_3", 102)
    for i, n in enumerate(NODES[w]):
        art[w + "/node" + str(i)] = webp(w, "node_" + n, 400)
page = read(HERE, "template.html")
for mark, body in (("/*THREE*/", read(ROOT, "src/vendor/three.bundle.js")), ("/*RIG*/", read(ROOT, "src/game/char_rig.js")), ("/*AMBIENT*/", read(ROOT, "src/game/ambient.js")), ("/*ART*/{}", json.dumps(art))):
    assert page.count(mark) == 1 and "</script" not in body, mark
    page = page.replace(mark, body)
out = os.path.join(HERE, "ambient_demo.html")
with open(out, "w") as f:
    f.write(page)
print(out, len(page) // 1024, "KB")
