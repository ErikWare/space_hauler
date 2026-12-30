#!/usr/bin/env python3
"""Inline three.js, both rigs and the old ship pictures into one page: python3 tools/ship_demo/build_demo.py"""
import base64
import io
import json
import os

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
SHIPS = ["vulture", "krag_ironclad", "vex_saber", "nox_veil", "vex_fighter", "pirate_raider"]
FRAMES = ["", "_thrust", "_thrust_b", "_thrust_boost", "_fire_laser", "_fire_cannon", "_fire_missile", "_shield_hit", "_damage", "_beauty"]


def read(*p):
    with open(os.path.join(*p)) as f:
        return f.read()


art = {}
for s in SHIPS:
    for f in FRAMES:
        p = os.path.join(ROOT, "sprites", "space", "ship_" + s + f + ".png")
        if os.path.exists(p):
            b = io.BytesIO()
            Image.open(p).save(b, "WEBP", quality=88, method=4)
            art[s + f] = "data:image/webp;base64," + base64.b64encode(b.getvalue()).decode()
page = read(HERE, "template.html")
for mark, body in (("/*THREE*/", read(ROOT, "src/vendor/three.bundle.js")), ("/*RIG*/", read(ROOT, "src/game/char_rig.js")), ("/*SHIPS*/", read(ROOT, "src/game/ship_rig.js")), ("/*ART*/{}", json.dumps(art))):
    assert page.count(mark) == 1 and "</script" not in body, mark
    page = page.replace(mark, body)
out = os.path.join(HERE, "ship_demo.html")
with open(out, "w") as f:
    f.write(page)
print(out, len(page) // 1024, "KB")
