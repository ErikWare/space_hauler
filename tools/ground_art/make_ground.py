#!/usr/bin/env python3
"""Paint Vesper's jungle ground and the freighter's deck: python3 tools/ground_art/make_ground.py

Every picture is modelled as a small relief (height + colour, in game pixels), lit from the
upper left with contact shade and a soft cast shadow, so it matches the clay look of the
other art. Everything is drawn on a torus: opposite edges always join.

overworld.js lays a *_flat_* picture over 2 x 1 tiles (96 x 48 game px) and repeats it. Single
tiles of grass_pebbles and wildflowers are laid at 55% over grass_base, so those two are the
base picture plus things that stay inside one tile: the edge of such a tile cannot be seen.
"""
import os

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
S = 10                                           # model samples per game px
TAU = np.pi * 2


def rgb(h):
    return np.array([h >> 16, h >> 8 & 255, h & 255], np.float32) / 255


def blur(a, s):
    return gaussian_filter(a, s * S, mode="wrap")


class Relief:
    def __init__(self, w, h, seed, base):
        self.w, self.h, self.r = w, h, np.random.default_rng(seed)
        self.y, self.x = np.mgrid[0:h * S, 0:w * S].astype(np.float32) / S
        self.z = np.zeros_like(self.x)
        self.c = np.ones(self.x.shape + (3,), np.float32) * rgb(base)
        self.glow = np.zeros(self.x.shape, np.float32)

    def noise(self, size):
        n = blur(self.r.standard_normal(self.x.shape), size)
        return (n / n.std()).astype(np.float32)

    def jit(self, a):
        return self.r.uniform(-a, a)

    def tint(self, col, amount):                 # amount: a map, 0..1
        self.c += (rgb(col) - self.c) * np.clip(amount, 0, 1)[..., None]

    def local(self, x, y, turn=0.0):             # coordinates round a point, the short way round the torus
        dx = (self.x - x + self.w / 2) % self.w - self.w / 2
        dy = (self.y - y + self.h / 2) % self.h - self.h / 2
        c, s = np.cos(turn), np.sin(turn)
        return dx * c + dy * s, dy * c - dx * s

    def put(self, mask, height, col, glow=0.0):  # lay a shape on top of what is there
        m = np.clip(mask, 0, 1)
        self.z += (np.maximum(height, self.z) - self.z) * m
        self.c += (np.asarray(col, np.float32) - self.c) * m[..., None]
        self.glow = self.glow * (1 - m) + glow * m

    def under(self, x, y):
        return float(self.z[int(y % self.h * S) % self.z.shape[0], int(x % self.w * S) % self.z.shape[1]])

    def blob(self, x, y, a, b, turn, high, col, glow=0.0, base=None):
        u, v = self.local(x, y, turn)
        d = (u / a) ** 2 + (v / b) ** 2
        z0 = self.under(x, y) if base is None else base
        self.put((1 - np.sqrt(d)) * min(a, b) * 4, z0 + high * np.sqrt(np.clip(1 - d, 0, 1)), col, glow)

    def leaf(self, x, y, size, turn, col, wide=0.42, high=0.9, base=None):   # base of the leaf at x, y
        u, v = self.local(x, y, turn)
        t = np.clip(u / size, 0, 1)
        half = size * wide * np.sin(np.pi * t ** 0.8) ** 0.85
        inside = np.where((u > 0) & (u < size), half - np.abs(v), -1)
        z0 = self.under(x, y) if base is None else base
        q = np.clip(np.abs(v) / np.maximum(half, 1e-3), 0, 1)
        z = z0 + 0.3 + high * np.sin(np.pi * np.clip(t * 0.9 + 0.1, 0, 1)) * (0.75 + 0.25 * q) - 0.18 * np.exp(-(v / 0.22) ** 2)
        self.put(inside * 4, z, col)

    def root(self, pts, r0, high, col):        # thickest a third of the way along, sinking in at both ends
        pts = np.array(pts, np.float32)
        t = np.linspace(0, 1, 240)
        k = np.linspace(0, 1, len(pts))
        fit = min(3, len(pts) - 1)
        px, py = np.polyval(np.polyfit(k, pts[:, 0], fit), t), np.polyval(np.polyfit(k, pts[:, 1], fit), t)
        best, z = np.full(self.x.shape, -9.0, np.float32), np.zeros_like(self.x)
        for x, y, q in zip(px, py, t):
            u, v = self.local(x, y)
            r = max(0.25, r0 * np.sin(np.pi * q ** 0.65) ** 0.7)
            d = r - np.hypot(u, v)
            z = np.where(d > best, np.sqrt(np.clip(1 - ((r - d) / r) ** 2, 0, 1)) * high * (r / r0), z)
            best = np.maximum(best, d)
        col = np.asarray(col) * (1 + 0.05 * self.noise(0.5))[..., None]
        self.put(best * 3, z, col)

    def picture(self, size, relief=1.0, soft=0.16):
        z = blur(self.z, soft)
        gx = (np.roll(z, -1, 1) - np.roll(z, 1, 1)) * S / 2 * relief
        gy = (np.roll(z, -1, 0) - np.roll(z, 1, 0)) * S / 2 * relief
        L = np.array([-0.42, -0.58, 0.70])
        n = 1 / np.sqrt(1 + gx * gx + gy * gy)
        lit = (-gx * L[0] - gy * L[1] + L[2]) * n / L[2]
        shade = np.clip(1 + 0.55 * (lit - 1), 0.5, 1.28)
        shade *= 1 - np.clip((blur(z, 1.6) - z) * 0.20, 0, 0.38) - np.clip((blur(z, 0.6) - z) * 0.22, 0, 0.2)
        cast = np.zeros_like(z)
        for i in range(1, 9):                    # soft shadow towards the lower right
            d = i * 0.42
            up = np.roll(z, (int(d * 0.8 * S), int(d * 0.58 * S)), (0, 1)) - z - d * 0.85
            cast = np.maximum(cast, np.clip(up * 1.6, 0, 1))
        shade *= 1 - 0.30 * blur(cast, 0.3)
        shade = shade[..., None]
        cool = np.array([0.93, 0.98, 1.06]) ** np.clip((1 - shade) * 2.2, 0, 1)
        out = self.c * shade * cool
        out = out + (self.c * 1.25 - out) * self.glow[..., None]
        a = Image.fromarray((np.clip(out, 0, 1) * 255 + 0.5).astype(np.uint8))
        w, h = a.size                            # shrink with wrapped margins, so the edge pixels join too
        m = 2 * S
        wide = Image.fromarray(np.pad(np.asarray(a), ((m, m), (m, m), (0, 0)), "wrap"))
        return wide.resize(size, Image.LANCZOS, box=(m, m, m + w, m + h))

    def scatter(self, n, gap, tile_margin=None):
        """n spots at least `gap` apart on the torus; with tile_margin they stay that far inside a 48 px tile."""
        out, tries = [], 0
        while len(out) < n and tries < 20000:
            tries += 1
            x, y = self.r.uniform(0, self.w), self.r.uniform(0, self.h)
            if tile_margin and not (tile_margin < x % 48 < 48 - tile_margin and tile_margin < y < 48 - tile_margin):
                continue
            if all(np.hypot((x - a + self.w / 2) % self.w - self.w / 2, (y - b + self.h / 2) % self.h - self.h / 2) > gap for a, b in out):
                out.append((x, y))
        return out


# ── Vesper ────────────────────────────────────────────────────────────────────
MOSS, MOSS_HI, MOSS_LO = 0x5D8449, 0x6E9850, 0x4B7145
SPROUT = [0x78A656, 0x6E9C50, 0x82B05E]
DEAD = [0x8A7A40, 0x7F6C3C, 0x96864A]
BARK, SOIL = 0x7A573A, 0x5C3D2C


def pick(p, cols):
    return rgb(cols[p.r.integers(len(cols))])


def sprout(p, x, y, size):
    a0, n = p.jit(3), 3
    for i in range(n):
        p.leaf(x, y, size * (1 + p.jit(0.15)), a0 + i * TAU / n + p.jit(0.25), pick(p, SPROUT), 0.46, 0.8)


def moss():
    p = Relief(96, 48, 11, MOSS)
    a = p.noise(1.8)
    a -= blur(a, 3.5)                            # nothing large: a big patch would show as a stripe when repeated
    p.tint(MOSS_HI, 0.12 * np.clip(a, 0, 2))
    p.tint(MOSS_LO, 0.12 * np.clip(-a, 0, 2))
    p.z += 0.22 * a
    for i, (x, y) in enumerate(p.scatter(16, 14)):
        if i % 5 == 4:
            p.leaf(x, y, 4.0 + p.jit(0.6), p.jit(3), rgb(MOSS_LO) * 0.35 + pick(p, DEAD) * 0.65, 0.36, 0.7)
        else:
            sprout(p, x, y, 2.5 + p.jit(0.5))
    return p


def moss_roots():                                # grass_pebbles: half-sunk roots and mossy stones
    p = moss()
    bark = rgb(BARK) * 0.75 + rgb(MOSS_LO) * 0.25
    for r0, *pts in ((2.0, (5, 14), (16, 19), (28, 13), (42, 21)), (1.4, (17, 18), (22, 26), (32, 30), (36, 41)),
                     (1.8, (57, 40), (66, 30), (80, 33), (91, 25)), (1.3, (70, 31), (73, 23), (81, 17), (82, 7))):
        p.root(pts, r0, 2.0, bark)
    for x, y, r in ((11, 33, 4.2), (17, 38.5, 2.6), (62, 13, 3.8), (68, 9, 2.3), (87, 40, 2.6)):
        p.blob(x, y, r * 1.15, r * 0.9, 0.3, r * 0.75, rgb(0x7C8578), base=0)
        p.blob(x - 0.8, y - r * 0.4, r * 0.75, r * 0.42, 0.2, r * 0.28, rgb(MOSS_HI))
    return p


def flowers():                                   # wildflowers: pink stars and small lit caps
    p = moss()
    spots = p.scatter(12, 12, 6)
    for i, (x, y) in enumerate(spots):
        if i % 3 == 2:
            for q in range(3):
                a = q * 2.1 + p.jit(0.4)
                p.blob(x + np.cos(a) * 2.6, y + np.sin(a) * 2.2, 1.7 - q * 0.25, 1.5 - q * 0.2, 0, 1.6, rgb(0x58D8CC), 0.45)
        else:
            a0, col = p.jit(3), rgb([0xF08AD8, 0xD98BF2][i % 2])
            sprout(p, x, y, 3.4)
            for q in range(5):
                a = a0 + q * TAU / 5
                p.blob(x + np.cos(a) * 1.7, y + np.sin(a) * 1.7, 1.55, 1.05, a, 1.1, col, base=1.2)
            p.blob(x, y, 0.95, 0.95, 0, 1.3, rgb(0xFFE28A), base=1.4)
    return p


def boardwalk():                                 # path_stone: planks from top to bottom, ends staggered
    p = Relief(96, 48, 23, 0x4A4A2C)
    p.tint(MOSS_LO, 0.5 + 0.4 * p.noise(1.5))
    n, w = 8, 12.0
    tones = [0xBE9160, 0xB18453, 0xC69A69, 0xB78B5C, 0xAC7F50, 0xC19464, 0xB58858, 0xBB8E5E]
    ends = [6, 31, 18, 43, 11, 36, 24, 1]
    grain = blur(p.r.standard_normal(p.x.shape), 0.01)
    grain = gaussian_filter(grain, (5 * S, 0.35 * S), mode="wrap")
    grain /= grain.std()
    for i in range(n):
        cx = (i + 0.5) * w
        u = p.local(cx, 0)[0] + 0.25 * np.sin(TAU * p.y / 48 + i)
        v = (p.y - ends[i]) % 48                 # 0 and 48 are the plank's two ends
        e = np.minimum(v, 48 - v)
        a, b = w / 2 - 0.55, 0.45                # half width, gap at the ends
        r = 1.6
        qx, qy = np.maximum(np.abs(u) - a + r, 0), np.maximum(b + r - e, 0)
        d = r - np.hypot(qx, qy)
        d = np.where(np.abs(u) > a, -1, d)
        z = 2.0 * (1 - np.clip(1 - np.clip(d, 0, None) / r, 0, 1) ** 2.2) + 0.05 * grain
        col = rgb(tones[i]) * (1 + 0.035 * np.clip(grain, -2, 2))[..., None]
        p.put(d * 3, z, col)
        for s in (-1, 1):                        # two pegs at each end
            for q in (4.0, 44.0):
                p.blob(cx + s * 3.1, (ends[i] + q) % 48, 0.62, 0.62, 0, 0.35, rgb(tones[i]) * 0.72, base=2.0)
    return p


def trail():                                     # road_dirt: trodden earth, chips and fallen leaves
    p = Relief(96, 48, 31, 0x8F6B49)
    a, b = p.noise(3.5), p.noise(1.1)
    p.tint(0xA27C56, 0.3 * np.clip(a, 0, 2) / 2)
    p.tint(0x7C5A3E, 0.3 * np.clip(-a, 0, 2) / 2)
    p.z += 0.35 * a + 0.10 * b
    for i, (x, y) in enumerate(p.scatter(21, 11.5)):
        if i % 3 == 0:
            p.leaf(x, y, 4.6 + p.jit(0.7), p.jit(3), rgb([0xB08A4A, 0x7F8A48, 0xA06E3C][i // 3 % 3]), 0.38, 0.8)
        elif i % 3 == 1:
            p.blob(x, y, 1.5 + p.jit(0.3), 1.1, p.jit(1.5), 0.8, rgb(0x9A8468))
        else:
            p.blob(x, y, 2.2, 0.65, p.jit(1.5), 0.6, rgb(0x6D4B32))
    return p


def water():                                     # water_stream: clear teal with small rounded ripples
    p = Relief(96, 48, 47, 0x2F8C97)
    a = p.noise(6.0)
    p.tint(0x3C9DA4, 0.35 * np.clip(a, 0, 2) / 2)
    p.tint(0x277C8A, 0.35 * np.clip(-a, 0, 2) / 2)
    p.z += 0.5 * a
    for i, (x, y) in enumerate(p.scatter(9, 17)):
        s = 1 + p.jit(0.2)
        for q, dy, k in ((-2.6, 0.4, 0.75), (0, 0, 1), (2.7, 0.5, 0.8)):
            p.blob(x + q * s, y + dy, 2.5 * s * k, 1.05 * s * k, 0, 0.75, rgb(0x55B3B5))
    return p


def furrows(seed=53):                            # soil_tilled: dark leaf mould in eight ridges
    p = Relief(96, 48, seed, SOIL)
    a, b = p.noise(2.2), p.noise(0.8)
    x = p.x + 0.55 * a
    ridge = 0.5 - 0.5 * np.cos(TAU * x / 12)
    p.z += 2.5 * ridge ** 0.8 + 0.16 * a + 0.14 * b
    p.tint(0x74503A, 0.55 * ridge)
    p.tint(0x442B20, 0.6 * (1 - ridge) ** 2)
    for i, (x, y) in enumerate(p.scatter(9, 15)):
        x = (np.floor(x / 12) + 0.5) * 12 + p.jit(2)
        p.blob(x, y, 0.95, 0.75, p.jit(1), 0.6, rgb([0x8A6448, 0x6F7F44][i % 2]))
    return p


def beds(grown):                                 # soil_seedling, crop_harvest
    p = furrows()
    for i in range(8):
        for j in range(4 if grown else 3):
            step = 48 / (4 if grown else 3)
            x, y = 6 + i * 12 + p.jit(0.4), (j + 0.5 * (i % 2) + 0.25) * step + p.jit(0.4)
            if grown:
                for q in range(6):
                    p.leaf(x, y, 5.6 + p.jit(0.5), q * TAU / 6 + p.jit(0.25), pick(p, [0x4F9A5A, 0x5FAA62, 0x458C58]), 0.36, 1.4, base=2.2)
                p.blob(x, y, 2.1, 2.1, 0, 2.2, rgb(0xF2D768), 0.3, base=3.2)
            else:
                for q in (-0.5, np.pi + 0.5):
                    p.leaf(x, y, 3.3, q + p.jit(0.2), pick(p, SPROUT), 0.5, 1.0)
    return p


# ── freighter ─────────────────────────────────────────────────────────────────
STEEL, STEEL_LO, AMBER = 0x7D8A97, 0x3A4550, 0xE59A3A


def plate(p, x, y, w, h, z0, high, col, r=2.2, gap=0.5):
    u, v = p.local(x + w / 2, y + h / 2)
    a, b = w / 2 - gap, h / 2 - gap
    d = r - np.hypot(np.maximum(np.abs(u) - a + r, 0), np.maximum(np.abs(v) - b + r, 0))
    d = np.where((np.abs(u) > a) | (np.abs(v) > b), -1, d)
    p.put(d * 3, z0 + high * (1 - np.clip(1 - np.clip(d, 0, None) / 1.3, 0, 1) ** 2), col)


def deck():                                      # floor: two riveted plates, worn, with raised treads
    p = Relief(96, 48, 61, 0x2B333C)
    wear = p.noise(5.0)
    for i, (x, w, col) in enumerate(((0, 48, 0x76838F), (48, 48, 0x707D89))):
        c = rgb(col) * (1 + 0.025 * np.clip(wear, -2, 2))[..., None]
        plate(p, x, 0, w, 48, 0, 1.4, c)
        for sx in (4.5, 43.5):
            for sy in (4.5, 24, 43.5):
                p.blob(x + sx, sy, 1.15, 1.15, 0, 0.7, rgb(0x8D9AA6), base=1.4)
        for gx in range(4):
            for gy in range(4):
                p.blob(x + 12 + gx * 8, 12 + gy * 8, 2.3, 0.75, (0.785 if (gx + gy) % 2 else -0.785), 0.45, rgb(0x82909C), base=1.4)
    return p


def bulkhead():                                  # wall seen from the front, one tile high; joins left and right
    p = Relief(96, 48, 67, 0x2A323B)
    wear = p.noise(5.0)
    for i in range(3):
        plate(p, i * 32, 9, 32, 28, 0, 1.6, rgb([0x66737F, 0x5F6C78, 0x6B7884][i]) * (1 + 0.03 * np.clip(wear, -2, 2))[..., None], 2.6)
        for sx in (4, 28):
            for sy in (13, 33):
                p.blob(i * 32 + sx, sy, 1.0, 1.0, 0, 0.7, rgb(0x84919D), base=1.6)
    for x in (16, 48):                           # vents; the third panel keeps a painted stripe
        for q in range(4):
            u, v = p.local(x, 17.5 + q * 3.6)
            p.put((1.0 - np.maximum(np.abs(u) - 7, 0) - np.abs(v)) * 3, p.z * 0 + 0.5, rgb(0x2C353E))
    u, v = p.local(80, 23)
    p.tint(AMBER, np.clip((2.4 - np.abs(v)) * 3, 0, 1) * np.clip((12.5 - np.abs(u)) * 3, 0, 1) * 0.85)
    plate(p, -1, 0, 98, 9, 1.2, 2.2, rgb(0x8996A2), 1.2, 0.0)          # top rail
    plate(p, -1, 38, 98, 10, 0.8, 2.0, rgb(0x4C5762), 1.2, 0.0)        # foot
    for x0, col, r in ((3.2, 0xB9713C, 1.35), (6.4, 0x5B8E93, 1.0)):   # two pipes under the rail
        v = p.y - (8.5 + x0)
        p.put((r - np.abs(v)) * 3, 2.2 + r * np.sqrt(np.clip(1 - (v / r) ** 2, 0, 1)), rgb(col))
    for x in (0, 32, 64):
        plate(p, x - 2, 10.2, 4, 7, 2.4, 1.6, rgb(0x55616C), 0.8, 0.2)
    p.z[:6] = p.z[6]                             # not joined top to bottom: no wrapped shade there
    return p


def bulkhead_top():                              # the solid hull seen from above
    p = Relief(96, 48, 71, 0x1B2129)
    for i in range(2):
        plate(p, i * 48, 0, 48, 48, 0, 0.9, rgb([0x2E3741, 0x2B343E][i]), 2.0, 0.4)
        plate(p, i * 48 + 20, -1, 8, 50, 0.7, 1.0, rgb(0x36404B), 1.0, 0.0)
    return p


def floor_light():                               # one tile, see-through round the lamp; draw it over the deck
    p = Relief(48, 48, 73, 0x3A4550)
    plate(p, 6, 17, 36, 14, 0, 2.2, rgb(0x55616C), 5.0, 0.0)
    plate(p, 9.5, 20.5, 29, 7, 0.6, 2.4, rgb(0xFFE2A6), 3.2, 0.0)
    u, v = p.local(24, 24)
    p.glow = np.clip((3.2 - np.hypot(np.maximum(np.abs(u) - 11.3, 0), v)) * 2, 0, 1)
    for x in (13.5, 24, 34.5):
        plate(p, x - 0.9, 17.6, 1.8, 12.8, 2.0, 1.6, rgb(0x4C5762), 0.6, 0.0)
        p.glow *= (np.abs(p.x - x) > 0.9)
    lamp = np.clip((7 - np.hypot(np.maximum(np.abs(u) - 11, 0), v)) * 3, 0, 1)
    halo = 0.62 * np.exp(-np.maximum(np.hypot(np.maximum(np.abs(u) - 9, 0), v) - 5, 0) / 4.2)
    halo *= np.clip((23.5 - np.hypot(u, v)) / 7, 0, 1)
    body = np.asarray(p.picture((192, 192)), np.float32)
    small = lambda a: np.asarray(Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).resize((192, 192), Image.LANCZOS), np.float32) / 255
    m, h = small(lamp)[..., None], small(halo)[..., None]
    alpha = m + (1 - m) * h
    col = (body * m + rgb(0xFFC66E) * 255 * (1 - m) * h) / np.maximum(alpha, 1e-3)
    return Image.fromarray(np.dstack([np.clip(col, 0, 255), alpha * 255]).astype(np.uint8), "RGBA")


def main():
    for key, p in (("grass_base", moss()), ("grass_pebbles", moss_roots()), ("wildflowers", flowers()), ("path_stone", boardwalk()), ("road_dirt", trail()),
                   ("water_stream", water()), ("soil_tilled", furrows()), ("soil_seedling", beds(False)), ("crop_harvest", beds(True))):
        im = p.picture((320, 320))
        im.save(os.path.join(ROOT, "sprites/vesper/vesper_flat_%s.png" % key), optimize=True)
        print("vesper_flat_%s  average #%02x%02x%02x" % ((key,) + tuple(int(v + 0.5) for v in np.asarray(im).reshape(-1, 3).mean(0))))
    out = os.path.join(ROOT, "sprites/interior")
    os.makedirs(out, exist_ok=True)
    for key, p in (("deck", deck()), ("wall", bulkhead()), ("wall_top", bulkhead_top())):
        p.picture((384, 192)).save(os.path.join(out, "freighter_%s.png" % key), optimize=True)
    floor_light().save(os.path.join(out, "freighter_light.png"), optimize=True)


if __name__ == "__main__":
    main()
