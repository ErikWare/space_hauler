#!/usr/bin/env python3
"""Cut damaged pictures again from the saved sheets: python3 tools/node_art/recut.py [part of a name]
pipeline.py calls every dark pixel it can reach from the border background, so dark objects lost parts, and black shut in by an
object or lit by a glow stayed. A sheet's background is one flat colour, so here it is told apart by that colour instead.
Each picture keeps its size and its place on the sheet. The sheets are not in git: SHEETS names their folder."""
import os
import sys

import numpy as np
from PIL import Image
from scipy.ndimage import binary_dilation, binary_opening, distance_transform_edt, gaussian_filter, label

HERE = os.path.dirname(os.path.abspath(__file__))
SPRITES = os.path.join(os.path.dirname(os.path.dirname(HERE)), "sprites")
SHEETS = os.environ.get("SHEETS", os.path.join(SPRITES, "mira", "_debug"))
sys.path.insert(0, SPRITES)
import pipeline as P  # noqa: E402

KINDS = {"nodes": (P.NODE_SHEETS, "node", 320), "props": (P.PROP_SHEETS, "prop", 240), "scatter": (P.SCATTER_SHEETS, "scat", 260), "vehicles": (P.VEHICLE_SHEETS, "veh", 300), "crops": (P.CROP_SHEETS, "crop", 220),
         "wayside": (P.WAYSIDE_SHEETS, "way", 260), "fences": (P.FENCE_SHEETS, "way", 260), "salvage": (P.SALVAGE_SHEETS, "site", 340), "dungeon": (P.DUNGEON_SHEETS, "dng", 300)}


def find(name, grid=None):
    """The sheet cell a picture came from, and the most its longer side may be."""
    world, pic = name.split("/")
    for kind, (table, prefix, cap) in KINDS.items():
        spec = table.get(world)
        if spec and pic.startswith(prefix + "_") and pic[len(prefix) + 1:] in spec["keys"]:
            sheet = Image.open(os.path.join(SHEETS, "%s_%s_sheet.png" % (kind, world))).convert("RGB")
            cols, rows, i = grid or (spec["cols"], spec["rows"], spec["keys"].index(pic[len(prefix) + 1:]))
            cw, ch = sheet.width // cols, sheet.height // rows
            x, y = i % cols * cw, i // cols * ch
            return lambda inset: sheet.crop((x + inset, y + inset, x + cw - inset, y + ch - inset)), cap
    raise SystemExit("no sheet holds " + name)


def old_box(c):
    """Where pipeline.cut_out cropped this cell, and what it took for the object."""
    lb, _ = label(c.max(-1) < 34)
    rim = np.unique(np.r_[lb[0], lb[-1], lb[:, 0], lb[:, -1]])
    fg = ~np.isin(lb, rim[rim > 0])
    n = sum(np.roll(fg, (y, x), (0, 1)).astype(int) for y in (-1, 0, 1) for x in (-1, 0, 1) if x or y)
    lb, k = label(fg & (n > 2))
    fg = lb == 1 + np.argmax(np.bincount(lb.ravel())[1:])
    a = np.asarray(Image.fromarray((fg * 255).astype(np.uint8)).filter(P.ImageFilter.GaussianBlur(1.0)))
    ys, xs = np.where(a > 10)
    return (max(0, xs.min() - 3), max(0, ys.min() - 3), min(a.shape[1], xs.max() + 4), min(a.shape[0], ys.max() + 4)), fg


def cut(c, own, glow=None, fade=None, holes=30, close=0, gaps=(), keep=(), grain=22, tol=4):
    """Cell to colour and alpha. own: what the first cut took. Boxes are left, top, right, bottom in shares of the cell.
    glow: (level, box...) makes light round a lamp clear up to that brightness. fade: (level, box...) softens the rim of dark ground.
    holes: least size of a gap. close: closes dents this deep, for leaves and stone darker than the background.
    gaps: points in dark gaps to clear, in shares of the old picture. keep: boxes, likewise, that stay whole. grain: how dark the rim must be to count as noise of the sheet; 0 for charred things."""
    h, w = c.shape[:2]
    B = np.median(np.r_[c[2:8].reshape(-1, 3), c[-8:-2].reshape(-1, 3)], 0)
    d, m = np.abs(c - B).max(-1), c.max(-1)
    lb, k = label(gaussian_filter((c - B).max(-1), 0.6) <= tol)      # reached from the border: the background, and shadows on it
    bg = (lb > 0) & np.isin(lb, np.r_[lb[0], lb[-1], lb[:, 0], lb[:, -1]])
    if close:
        solid = distance_transform_edt(bg) > close
        bg &= solid | (distance_transform_edt(~solid) <= close)
    lb, k = label((gaussian_filter(d, 0.6) <= (9 if grain else tol)) & ~bg)            # shut in: only the exact colour counts, a doorway is darker
    good = np.bincount(lb.ravel(), minlength=k + 1) >= holes
    good[0] = False
    bg |= good[lb]
    s = gaussian_filter(m, 0.8)
    calm = np.hypot(*np.gradient(s)) < 9
    for x, y in gaps:
        lb, k = label((calm & (s < 60)) | bg)
        bg |= lb == (lb[int(y), int(x)] or -1)
    if grain:
        bg |= (gaussian_filter(d, 0.6) <= grain) & (distance_transform_edt(~bg) <= 6)
    for x0, y0, x1, y1 in keep:
        bg[int(y0):int(y1), int(x0):int(x1)] = False
    solid = ~bg
    solid &= binary_opening(solid, np.ones((3, 3))) | (d > 40)       # grain of the sheet along the edge
    lb, k = label(solid, np.ones((3, 3)))
    size = np.bincount(lb.ravel(), minlength=k + 1)
    rim = np.unique(np.r_[lb[0], lb[-1], lb[:, 0], lb[:, -1]])
    size[rim[~np.isin(rim, lb[own])]] = 0                            # a neighbour's edge
    bg = ~(solid & (size[lb] >= 40))

    def soft(level, *box):                                           # soft light has no edge: flood on through slow changes only
        x0, y0, x1, y1 = box or (0, 0, 1, 1)
        inside = np.zeros_like(bg)
        inside[int(y0 * h):int(y1 * h), int(x0 * w):int(x1 * w)] = True
        lb, k = label((calm & (s < level) & inside) | bg)
        hit = np.unique(lb[bg])
        return np.isin(lb, hit[hit > 0]) & ~bg
    lit = soft(*glow) if glow else np.zeros_like(bg)
    out = bg | lit
    solid = ~out
    core = solid & (distance_transform_edt(solid) > 2.5)
    _, (iy, ix) = distance_transform_edt(~core, return_indices=True)
    F, near = c[iy, ix], solid & binary_dilation(out, iterations=2)
    cov = ((c - B) * (F - B)).sum(-1) / np.maximum(((F - B) ** 2).sum(-1), 1)
    sure = np.abs(F - B).max(-1) > 40
    a = np.where(near & sure, np.clip(cov * 1.2 - 0.1, 0, 1), solid * 1.0)
    a = np.where(binary_dilation(near, iterations=1), gaussian_filter(a, 0.55), a)
    rgb = np.where((near & sure)[..., None], c + (F - c) * np.clip(1.1 - a, 0, 1)[..., None], c)
    if glow:
        a = np.where(lit, np.clip((s - B.max() - 1) / 235, 0, 1), a)
        rgb = np.where(lit[..., None], np.clip(c * (240 / np.maximum(m, 1))[..., None], 0, 255), rgb)
    if fade:
        a = np.where(soft(*fade), a * np.clip(distance_transform_edt(~out) / 12, 0, 1) ** 1.5, a)
    vis = a > 0.03
    _, (iy, ix) = distance_transform_edt(~vis, return_indices=True)
    return np.where(vis[..., None], rgb, rgb[iy, ix]), a * vis


def recut(name, src=SPRITES, wide=0, parts=False, grid=None, gaps=(), keep=(), **o):
    """Returns the new picture and how far it would reach past the old frame: left, top, right, bottom.
    wide: looks this far past the sheet's cell, for an object that crosses into the next one.
    grid: columns, rows and cell, where the sheet was drawn on another grid than it was cut by. parts: the object is in several pieces."""
    cell, cap = find(name, grid)
    old = Image.open(os.path.join(src, name + ".png")).convert("RGBA")
    for inset in (4, 16, 8, 12, 20):
        c = np.asarray(cell(inset), np.float32)
        box, was = old_box(c)
        size = (box[2] - box[0], box[3] - box[1])
        s = min(1, cap / max(size))
        if (round(size[0] * s), round(size[1] * s)) == old.size or grid:
            break
    else:
        raise SystemExit("%s does not match its sheet: %s, %s" % (name, old.size, size))
    if wide:
        c = np.asarray(cell(inset - wide), np.float32)
        was, box = np.pad(was, wide), tuple(v + wide for v in box)
    at = lambda x, y: (box[0] + x * size[0], box[1] + y * size[1])
    rgb, a = cut(c, was, gaps=[at(*p) for p in gaps], keep=[at(*b[:2]) + at(*b[2:]) for b in keep], **o)
    lb, _ = label(a > 0.2)
    ys, xs = np.where(lb == 1 + np.argmax(np.bincount(lb[was], minlength=2)[1:]))
    if parts:
        ys, xs = np.where(a > 0.2)
    if wide:
        a *= lb == lb[ys[0], xs[0]]
    past = (box[0] - xs.min(), box[1] - ys.min(), xs.max() + 1 - box[2], ys.max() + 1 - box[3])
    x0, y0, x1, y1 = box
    if max(past) > 0 or grid:                                     # the lost part reached past the old frame: frame the whole object
        x0, y0, x1, y1 = max(0, xs.min() - 3), max(0, ys.min() - 3), min(c.shape[1], xs.max() + 4), min(c.shape[0], ys.max() + 4)
        s = min(1, cap / max(x1 - x0, y1 - y0))
    im = Image.fromarray(np.clip(np.dstack([rgb, a * 255]) + 0.5, 0, 255).astype(np.uint8)).crop((x0, y0, x1, y1))
    size = (round(im.width * s), round(im.height * s))
    return (im if im.size == size else im.resize(size, Image.LANCZOS)), tuple(int(max(0, p)) for p in past)


G, TOP = (110,), (110, 0.15, 0, 0.85, 0.32)
FLOOR = (40, 0, 0.6, 1, 1)
PICTURES = {
    "mira": {"way_lamp": dict(glow=G), "dng_shrine": dict(glow=(110, 0.3, 0, 1, 0.3)), "dng_crystal": dict(glow=(110, 0, 0, 1, 0.7)), "dng_lantern": dict(glow=(110, 0, 0.2, 1, 0.7)), "dng_core": dict(glow=(60, 0.6, 0, 1, 1)),
             "site_cache": dict(glow=TOP), "way_bench": {}, "way_well": {}, "way_wreck": {}, "way_craftbench": {}, "scat_flowers": {}, "site_wreck_pod": dict(keep=((0.44, 0.47, 0.6, 0.74),)), "site_ruin_tower": {}, "veh_tractor": {}, "veh_rover": {}, "crop_grain_3": {}, "scat_critter": dict(grid=(4, 2, 1)), "scat_bale": dict(grid=(4, 2, 2)), "scat_crates": dict(grid=(4, 2, 5)), "scat_trough": dict(grid=(4, 2, 6))},
    "cinder": {"node_berry_firepod": dict(close=5), "node_berry_cactus": {}, "node_tree_charspire": {}, "prop_bush_round": {}, "prop_flower_pink": {}, "prop_grass_tuft_a": {}, "prop_grass_tuft_b": {}, "prop_pebble_cluster": {}, "prop_reed_clump": {},
               "prop_stone_mossy": dict(close=9), "prop_stump_small": {}, "crop_pepper_2": {}, "crop_pepper_3": {},
               "dng_cave_mouth": dict(holes=900), "dng_chest": {}, "dng_chest_open": dict(holes=900), "dng_core": {}, "dng_crystal": {}, "dng_door": {}, "dng_hatch": {}, "dng_lantern": {}, "dng_shrine": {},
               "scat_bale": {}, "scat_crates": {}, "scat_scarecrow": {}, "scat_trough": {}, "veh_hauler": {}, "veh_pickup": {}, "veh_rover": {}, "veh_tractor": {}, "veh_trike": {}, "veh_van": {},
               "way_bench": {}, "way_craftbench": {}, "way_lamp": {}, "way_signpost": {}, "way_wreck": {},
               "site_cache": dict(glow=TOP, fade=FLOOR), "site_ruin_hut": dict(fade=FLOOR), "site_ruin_tower": dict(fade=FLOOR), "site_wreck_pod": dict(fade=FLOOR), "site_wreck_ship": dict(fade=FLOOR), "site_wreck_truck": dict(fade=FLOOR, holes=900)},
    "sorn": {"way_well": {}, "way_lamp": dict(glow=(150,)), "dng_crystal": dict(glow=(110, 0, 0, 1, 0.65)), "way_wreck": {}, "way_bench": {}, "way_craftbench": {}, "site_cache": dict(glow=TOP), "veh_rover": {}, "site_ruin_tower": {}, "scat_flowers": {}, "crop_melon_2": {}, "crop_melon_3": {}},
    "dusk": {"scat_flowers": dict(glow=(40,), gaps=((0.36, 0.53),)), "way_well": {}, "way_bench": {}, "way_craftbench": {}, "dng_crystal": dict(glow=(110, 0, 0, 1, 0.7)), "way_lamp": dict(glow=(110, 0, 0, 1, 0.55)), "site_cache": dict(glow=TOP), "crop_frostberry_3": dict(glow=(48,), wide=30), "crop_leek_3": dict(wide=30), "crop_turnip_3": dict(wide=30),
             "prop_flower_pink": dict(glow=(60, 0, 0, 1, 0.6)), "site_ruin_tower": {}, "way_gate": dict(grid=(3, 2, 4), parts=True)},
    "vesper": {"crop_grape_3": dict(glow=(90, 0, 0.4, 1, 1), gaps=((0.5, 0.57),)), "crop_glowfruit_3": dict(glow=(110, 0, 0.4, 1, 1)), "crop_corn_3": dict(glow=(110, 0, 0, 1, 0.65)), "dng_crystal": dict(glow=(110, 0, 0, 1, 0.65)), "dng_lantern": dict(glow=(110, 0, 0, 1, 0.75)), "way_lamp": dict(glow=(130, 0, 0, 1, 0.6)),
               "way_well": {}, "way_craftbench": dict(gaps=((0.52, 0.62),)), "scat_trough": dict(glow=(110, 0, 0, 1, 0.55)), "scat_critter": dict(glow=(110, 0.4, 0, 1, 0.4)), "scat_flowers": dict(glow=(60,), keep=((0.38, 0.86, 0.54, 0.99),)), "scat_scarecrow": dict(glow=(80,)), "prop_stump_small": dict(glow=(130, 0.3, 0, 1, 0.35)),
               "veh_rover": dict(glow=(90, 0, 0, 1, 0.6)), "veh_pickup": dict(glow=(110, 0, 0, 1, 0.45)), "veh_hauler": dict(glow=(110, 0, 0, 1, 0.45)), "site_ruin_tower": {}, "site_cache": dict(glow=TOP)},
    "selene": {"crop_tuber_3": dict(glow=(110, 0, 0.5, 1, 1)), "crop_domeberry_3": dict(glow=G, wide=30), "prop_grass_tuft_b": dict(glow=G), "prop_reed_clump": dict(glow=(80,), gaps=((0.33, 0.62), (0.4, 0.75), (0.65, 0.75))), "dng_crystal": dict(glow=(110, 0, 0, 1, 0.7)), "way_lamp": dict(glow=(110, 0, 0, 1, 0.6)), "way_well": {}, "site_cache": dict(glow=TOP),
               "site_wreck_pod": dict(keep=((0.09, 0.4, 0.37, 0.63),), wide=1), "site_ruin_tower": {}, "veh_rover": {}, "veh_tractor": {}},
}

if __name__ == "__main__":
    for world, pics in PICTURES.items():
        for pic, o in pics.items():
            name = world + "/" + pic
            if len(sys.argv) < 2 or sys.argv[1] in name:
                im, past = recut(name, **dict({"grain": 0} if world == "cinder" else {}, **o))
                im.save(os.path.join(SPRITES, name + ".png"), optimize=True)
                if pic.startswith("prop_"):
                    im.transpose(Image.FLIP_LEFT_RIGHT).save(os.path.join(SPRITES, name + "_m.png"), optimize=True)
                print(name, im.size, "framed anew" if max(past) > 0 else "")
