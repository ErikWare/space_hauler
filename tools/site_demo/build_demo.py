#!/usr/bin/env python3
"""Inline three.js, the game's CONFIG, stars and HUD, the rigs, the sites and their fight into one page: python3 tools/site_demo/build_demo.py"""
import os

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(os.path.dirname(os.path.dirname(HERE)), "src")
PARTS = {
    "/*CONFIG*/": ["core/config.js", "world/stars.js", "modules/hud.js"],
    "/*THREE*/": ["vendor/three.bundle.js"],
    "/*RIGS*/": ["game/char_rig.js", "game/ship_rig.js", "game/station_rig.js", "game/site_rig.js"],
    "/*SITES*/": ["content/sites.js", "game/site_fight.js", "game/site_view.js", "../tools/site_demo/plans.js"],
}


def read(*p):
    with open(os.path.join(*p), encoding="utf-8") as f:
        return f.read()


page = read(HERE, "template.html")
for mark, files in PARTS.items():
    body = "\n".join(read(SRC, f) for f in files)
    assert page.count(mark) == 1 and "</script" not in body, mark
    page = page.replace(mark, body)
out = os.path.join(HERE, "site_demo.html")
with open(out, "w", encoding="utf-8") as f:
    f.write(page)
print(out, len(page) // 1024, "KB")
