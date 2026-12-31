#!/usr/bin/env python3
"""A patch of Mira at the new angle, and Mira in three bare areas, each one page from the game's own files: python3 tools/world_demo/build_demo.py"""
import base64
import importlib.util
import os

HERE = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location("mira", os.path.join(os.path.dirname(HERE), "mira_demo", "build_demo.py"))
mira = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mira)

if __name__ == "__main__":
    path, text = mira.build(HERE, "world_demo.html", {})
    with open(os.path.join(HERE, "today.jpg"), "rb") as f:   # today's Mira, from the running game
        still = "data:image/jpeg;base64," + base64.b64encode(f.read()).decode()
    for mark, body in (("/*PATCH*/", mira.read(HERE, "patch.js")), ("/*TODAY*/", still)):
        assert text.count(mark) == 1, mark
        text = text.replace(mark, body)
    with open(path, "w", encoding="utf-8") as f:
        f.write(text)
    print(path, len(text) // 1024, "KB")
    at = mira.SOURCES.index("game/land_build.js") + 1   # what the wilds and the rooms met by chance need on top
    more = ["content/interiors.js", "content/wilds.js", "content/wayside.js", *mira.SOURCES[:at], "game/land_wilds.js", "game/inside_pieces.js", "game/inside_rig.js", "game/town_rooms.js", *mira.SOURCES[at:]]
    path, text = mira.build(HERE, "areas_demo.html", {}, sources=more, template="areas_template.html")
    assert text.count("/*AREAS*/") == 1
    with open(path, "w", encoding="utf-8") as f:
        f.write(text.replace("/*AREAS*/", mira.read(HERE, "patch.js") + mira.read(HERE, "areas.js")))
    print(path, len(text) // 1024, "KB")
