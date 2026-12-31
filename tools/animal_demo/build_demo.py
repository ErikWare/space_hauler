#!/usr/bin/env python3
"""Inline three.js and both rigs into one page: python3 tools/animal_demo/build_demo.py"""
import os

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))


def read(*p):
    with open(os.path.join(*p)) as f:
        return f.read()


page = read(HERE, "template.html")
for mark, body in (("/*THREE*/", read(ROOT, "src/vendor/three.bundle.js")), ("/*RIG*/", read(ROOT, "src/game/char_rig.js")), ("/*ANIMALS*/", read(ROOT, "src/game/animal_rig.js"))):
    assert page.count(mark) == 1 and "</script" not in body, mark
    page = page.replace(mark, body)
out = os.path.join(HERE, "animal_demo.html")
with open(out, "w") as f:
    f.write(page)
print(out, len(page) // 1024, "KB")
