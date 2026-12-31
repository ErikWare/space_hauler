#!/usr/bin/env python3
"""Inline three.js, the rig and a few of Selene's sprites into one page: python3 tools/rig_demo/build_demo.py"""
import base64
import json
import os

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
ART = {
    "grass": "selene/selene_flat_grass_base", "soil": "selene/selene_flat_soil_tilled", "path": "selene/selene_flat_path_stone",
    "oak": "selene/node_tree_lichen", "rock": "selene/node_rock_moon_a", "bush": "selene/prop_bush_round", "flower": "selene/prop_flower_pink",
    "carrot": "selene/crop_sprout_3", "house": "selene/bldg_selene_shelter", "sprite": "mira/hero_s_0",
}


def read(*p, mode="r"):
    with open(os.path.join(*p), mode) as f:
        return f.read()


art = {k: "data:image/png;base64," + base64.b64encode(read(ROOT, "sprites", v + ".png", mode="rb")).decode() for k, v in ART.items()}
page = read(HERE, "template.html")
for mark, body in (("/*THREE*/", read(ROOT, "src/vendor/three.bundle.js")), ("/*RIG*/", read(ROOT, "src/game/char_rig.js")), ("/*ART*/{}", json.dumps(art))):
    assert page.count(mark) == 1 and "</script" not in body, mark
    page = page.replace(mark, body)
out = os.path.join(HERE, "rig_demo.html")
with open(out, "w") as f:
    f.write(page)
print(out, len(page) // 1024, "KB")
