#!/usr/bin/env python3
"""Inline three.js, the game's CONFIG and stations, the rigs and the old pictures into one page: python3 tools/station_demo/build_demo.py"""
import base64
import io
import json
import os

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
PICTURES = ["station_vex", "station_krag", "station_nox", "outpost_vex", "outpost_krag", "outpost_nox", "alien_station_a", "alien_station_b"]


def read(*p):
    with open(os.path.join(*p)) as f:
        return f.read()


art = {}
for s in PICTURES:
    b = io.BytesIO()
    Image.open(os.path.join(ROOT, "sprites", "space", s + ".png")).save(b, "WEBP", quality=88, method=4)
    art[s] = "data:image/webp;base64," + base64.b64encode(b.getvalue()).decode()
page = read(HERE, "template.html")
for mark, body in (("/*CONFIG*/", read(ROOT, "src/core/config.js")), ("/*TABLE*/", read(ROOT, "src/content/stations.js")), ("/*THREE*/", read(ROOT, "src/vendor/three.bundle.js")), ("/*RIG*/", read(ROOT, "src/game/char_rig.js")), ("/*SHIPS*/", read(ROOT, "src/game/ship_rig.js")), ("/*STATIONS*/", read(ROOT, "src/game/station_rig.js")), ("/*ART*/{}", json.dumps(art))):
    assert page.count(mark) == 1 and "</script" not in body, mark
    page = page.replace(mark, body)
out = os.path.join(HERE, "station_demo.html")
with open(out, "w") as f:
    f.write(page)
print(out, len(page) // 1024, "KB")
