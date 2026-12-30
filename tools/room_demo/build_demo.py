#!/usr/bin/env python3
"""Inline three.js and the four rigs into one page: python3 tools/room_demo/build_demo.py"""
import os

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))


def read(*p):
    with open(os.path.join(*p)) as f:
        return f.read()


page = read(HERE, "template.html")
for mark, src in (("/*THREE*/", "vendor/three.bundle.js"), ("/*RIG*/", "game/char_rig.js"), ("/*BLDG*/", "game/bldg_rig.js"), ("/*LAND*/", "game/landmark_rig.js"), ("/*ROOM*/", "game/room_rig.js")):
    body = read(ROOT, "src", src)
    assert page.count(mark) == 1 and "</script" not in body, mark
    page = page.replace(mark, body)
out = os.path.join(HERE, "room_demo.html")
with open(out, "w") as f:
    f.write(page)
print(out, len(page) // 1024, "KB")
