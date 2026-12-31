#!/usr/bin/env python3
"""Inline three.js, both rigs and a little art from each world into one page: python3 tools/bldg_demo/build_demo.py"""
import base64
import io
import json
import os

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
FROM = {"mira": "vesper"}   # her own pictures are gone, as she is drawn by land_rig.js: the ground and trees round her houses are Vesper's
NODES = {
    "mira": ["tree_jungle_a", "tree_fern", "rock_a"], "cinder": ["tree_ember_a", "tree_charspire", "rock_basalt_a"], "sorn": ["tree_acacia", "tree_cactus_a", "rock_sand_a"],
    "dusk": ["tree_pine_a", "tree_pine_b", "rock_snowcap"], "vesper": ["tree_jungle_a", "tree_fern", "rock_crystal"], "selene": ["tree_crystal_a", "tree_lichen", "rock_moon_a"],
}
OLD = {"cinder": ["bldg_cinder_blacksmith"], "sorn": ["bldg_sorn_traders_guild"], "dusk": ["bldg_dusk_town_house"], "vesper": ["bldg_vesper_town_house"], "selene": ["bldg_selene_shelter"]}


def read(*p):
    with open(os.path.join(*p)) as f:
        return f.read()


def webp(world, name):
    b = io.BytesIO()
    Image.open(os.path.join(ROOT, "sprites", world, name + ".png")).save(b, "WEBP", quality=90, method=6)
    return "data:image/webp;base64," + base64.b64encode(b.getvalue()).decode()


art = {"hero": webp("mira", "hero_s_0")}
for w in NODES:
    f = FROM.get(w, w)
    art[w + "/ground"] = webp(f, f + "_flat_grass_base")
    art[w + "/path"] = webp(f, f + "_flat_path_stone")
    for i, n in enumerate(NODES[w]):
        art[w + "/node" + str(i)] = webp(f, "node_" + n)
    for n in OLD.get(w, []):
        art[n] = webp(w, n)
page = read(HERE, "template.html")
for mark, body in (("/*THREE*/", read(ROOT, "src/vendor/three.bundle.js")), ("/*RIG*/", read(ROOT, "src/game/char_rig.js")), ("/*BLDG*/", read(ROOT, "src/game/bldg_rig.js")), ("/*ART*/{}", json.dumps(art))):
    assert page.count(mark) == 1 and "</script" not in body, mark
    page = page.replace(mark, body)
out = os.path.join(HERE, "bldg_demo.html")
with open(out, "w") as f:
    f.write(page)
print(out, len(page) // 1024, "KB")
