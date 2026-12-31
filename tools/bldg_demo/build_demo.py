#!/usr/bin/env python3
"""Inline three.js, both rigs and a little art from each world into one page: python3 tools/bldg_demo/build_demo.py"""
import base64
import io
import json
import os

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
MOON = ["tree_crystal_a", "tree_lichen", "rock_moon_a"]
WORLDS = ["mira", "cinder", "sorn", "dusk", "vesper", "selene"]   # none has pictures in the game any more: the ground and trees round the houses are the few in tools/moon_art


def read(*p):
    with open(os.path.join(*p)) as f:
        return f.read()


def webp(*at):
    b = io.BytesIO()
    Image.open(os.path.join(ROOT, *at) + ".png").save(b, "WEBP", quality=90, method=6)
    return "data:image/webp;base64," + base64.b64encode(b.getvalue()).decode()


art = {"hero": webp("sprites", "mira", "hero_s_0"), "bldg_selene_shelter": webp("tools", "moon_art", "bldg_selene_shelter")}
for w in WORLDS:
    art[w + "/ground"] = webp("tools", "moon_art", "selene_flat_grass_base")
    art[w + "/path"] = webp("tools", "moon_art", "selene_flat_path_stone")
    for i, n in enumerate(MOON):
        art[w + "/node" + str(i)] = webp("tools", "moon_art", "node_" + n)
page = read(HERE, "template.html")
for mark, body in (("/*THREE*/", read(ROOT, "src/vendor/three.bundle.js")), ("/*RIG*/", read(ROOT, "src/game/char_rig.js")), ("/*BLDG*/", read(ROOT, "src/game/bldg_rig.js")), ("/*ART*/{}", json.dumps(art))):
    assert page.count(mark) == 1 and "</script" not in body, mark
    page = page.replace(mark, body)
out = os.path.join(HERE, "bldg_demo.html")
with open(out, "w") as f:
    f.write(page)
print(out, len(page) // 1024, "KB")
