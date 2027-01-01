#!/usr/bin/env python3
"""The fruit trees on the ground of each world, one page from the game's own files (?world=dusk): python3 tools/orchard_demo/build_demo.py"""
import importlib.util
import os

HERE = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location("mira", os.path.join(os.path.dirname(HERE), "mira_demo", "build_demo.py"))
mira = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mira)

if __name__ == "__main__":
    at = mira.SOURCES.index("game/land_pieces.js") + 1
    path, text = mira.build(HERE, "orchard_demo.html", {}, sources=["content/orchard.js", *mira.SOURCES[:at], "game/orchard_rig.js", *mira.SOURCES[at:]])
    print(path, len(text) // 1024, "KB")
