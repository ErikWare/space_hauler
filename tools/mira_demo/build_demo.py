#!/usr/bin/env python3
"""The stations to walk through, one page from the game's own files (?station=4&part=stove): python3 tools/mira_demo/build_demo.py"""
import base64
import os

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
# In the game's load order (build.py).
STATIONS = ["content/mira_station.js", "content/vesper_station.js", "content/cinder_station.js", "content/arix_station.js", "content/dusk_station.js", "content/sorn_station.js", "content/wreck_station.js", "content/halveth_station.js", "content/noxprime_station.js", "content/shrine_station.js", "content/station_halls.js"]
SOURCES = ["content/residents.js", *STATIONS, "content/catalog.js", "content/buildings.js", "content/caves.js", "content/wilds.js", "content/wayside.js", "content/looks.js", "content/neighbours.js", "content/orchard.js", "content/mira_land.js", "content/dusk_land.js", "content/sorn_land.js", "content/cinder_land.js", "content/vesper_land.js", "content/selene_land.js", "vendor/three.bundle.js",
           "game/char_rig.js", "game/bldg_rig.js", "game/landmark_rig.js", "game/ship_rig.js", "game/hall_view.js", "game/hall_light.js", "game/hall_rig.js", "game/hall_pieces.js", "game/hall_krag.js", "game/hall_vex.js", "game/hall_nox.js", "game/hall_folk.js",
           "game/room_rig.js", "game/farm_rig.js", "game/animal_rig.js", "game/land_pieces.js", "game/orchard_rig.js", "game/land_rig.js", "game/land_wilds.js", "game/land_areas.js", "game/land_build.js", "game/land_vault.js", "game/land_marks.js", "game/land_caves.js", "game/ambient.js", "game/build_screen.js", "game/item_icons.js", "game/overworld.js", "game/station_walk.js"]
FACES = {"fixer_brek": "face_brek.jpg", "krag_voss": "face_voss.jpg", "mira_hobb": "face_hobb.jpg", "mira_tolva": "face_tolva.jpg", "mira_jory": "face_jory.jpg"}   # small copies of their portraits in sprites/


def read(*p):
    with open(os.path.join(*p), encoding="utf-8") as f:
        return f.read()


def build(where=HERE, name="mira_demo.html", pictures=FACES, sources=SOURCES, template="template.html"):
    """The page `name` from the template in `where`; tools/world_demo and tools/inside_demo build their own with it."""
    page = read(where, template)
    parts = []
    for src in sources:
        body = read(ROOT, "src", src)
        assert "</script" not in body, src
        parts.append("<script>/* " + src + " */\n" + body + "\n</script>")
    faces = []
    for key, path in pictures.items():
        with open(os.path.join(HERE, path), "rb") as f:
            faces.append('"%s": "data:image/jpeg;base64,%s"' % (key, base64.b64encode(f.read()).decode()))
    for mark, text in (("<!--SOURCES-->", "\n".join(parts)), ("/*FACES*/", ", ".join(faces))):
        assert page.count(mark) == 1, mark
        page = page.replace(mark, text)
    out = os.path.join(where, name)
    with open(out, "w", encoding="utf-8") as f:
        f.write(page)
    return out, page


if __name__ == "__main__":
    path, text = build()
    print(path, len(text) // 1024, "KB")
