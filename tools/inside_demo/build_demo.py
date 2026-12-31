#!/usr/bin/env python3
"""Buildings one can walk into, one page from the game's own files: python3 tools/inside_demo/build_demo.py"""
import importlib.util
import os

HERE = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location("mira", os.path.join(os.path.dirname(HERE), "mira_demo", "build_demo.py"))
mira = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mira)

if __name__ == "__main__":
    at = mira.SOURCES.index("game/land_rig.js") + 1
    path, text = mira.build(HERE, "inside_demo.html", {}, mira.SOURCES[:at] + ["content/interiors.js", "content/furnishing.js", "game/inside_pieces.js", "game/inside_rig.js"] + mira.SOURCES[at:])
    mark = "/*VILLAGE*/"
    assert text.count(mark) == 1, mark
    with open(path, "w", encoding="utf-8") as f:
        f.write(text.replace(mark, mira.read(HERE, "village.js")))
    print(path, len(text) // 1024, "KB")
