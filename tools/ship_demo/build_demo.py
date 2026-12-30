#!/usr/bin/env python3
"""Inline three.js, both rigs and the old ship pictures into one page: python3 tools/ship_demo/build_demo.py"""
import base64
import io
import json
import os

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
PLAYER = ["vulture", "atlas", "aegis", "krag_ironclad", "krag_warbarge", "krag_dreadnought", "vex_lance", "vex_saber", "vex_executor", "nox_veil", "nox_umbra", "nox_eclipse"]
RAIDERS = [f + "_" + k for f in ("krag", "vex", "nox", "pirate") for k in ("fighter", "raider", "gunship", "carrier")]
PLAIN = ["drone_t0", "drone_t1", "drone_t2", "npc_miner", "npc_hauler", "npc_trader", "npc_tug", "asteroid_a", "asteroid_b", "asteroid_c", "junk_crate", "junk_panel", "junk_can"]
FRAMES = ["", "_thrust", "_thrust_b", "_thrust_boost", "_fire_laser", "_fire_cannon", "_fire_missile", "_shield_hit", "_damage", "_beauty"]


def read(*p):
    with open(os.path.join(*p)) as f:
        return f.read()


art = {}
for name, file in [(s, "ship_" + s) for s in PLAYER + RAIDERS + ["reva"]] + [(s, s) for s in PLAIN]:
    for f in FRAMES:
        p = os.path.join(ROOT, "sprites", "space", file + f + ".png")
        if os.path.exists(p):
            im, b = Image.open(p), io.BytesIO()
            im.thumbnail((400, 400))
            im.save(b, "WEBP", quality=84, method=4)
            art[name + f] = "data:image/webp;base64," + base64.b64encode(b.getvalue()).decode()
page = read(HERE, "template.html")
for mark, body in (("/*THREE*/", read(ROOT, "src/vendor/three.bundle.js")), ("/*RIG*/", read(ROOT, "src/game/char_rig.js")), ("/*SHIPS*/", read(ROOT, "src/game/ship_rig.js")), ("/*ART*/{}", json.dumps(art))):
    assert page.count(mark) == 1 and "</script" not in body, mark
    page = page.replace(mark, body)
out = os.path.join(HERE, "ship_demo.html")
with open(out, "w") as f:
    f.write(page)
print(out, len(page) // 1024, "KB")
