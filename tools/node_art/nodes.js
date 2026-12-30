// Rocks, trees and fences as models for bldg_rig.js, saved as sprites by make_nodes.py.
// w, h: the picture. The model is fitted to it with a 5 px margin, so names, sizes and foot points stay.
const NODES = (() => {
  'use strict';
  const { sin, cos, abs, max, pow, sqrt, PI } = Math, TAU = PI * 2, { M, tint, noise, range, range2 } = BldgRig.parts;
  const glow = (c, g = 1) => M(c, 'glow', { glow: g, j: 0.02 }), unit = v => { const l = Math.hypot(...v); return v.map(x => x / l); };

  // A rock cut by random planes. o: n planes, p sharpness of the edges, rough. Returns S(dir, lift): the point of its skin that way.
  function rock(k, sty, at, r, o = {}) {
    const P = o.p || 16, m = k.rnd() * 50, rough = o.rough === undefined ? 0.05 : o.rough, cut = [[0, 1, 0], [0, -1, 0]].concat(range2(o.n || 13, i => { const y = 1 - 2 * (i + 0.5) / (o.n || 13), a = i * 2.4 + k.jit(0.5), q = sqrt(1 - y * y); return unit([q * cos(a), y + k.jit(0.15), q * sin(a)]); })).map(n => [n, 0.86 + k.jit(0.1)]);
    const S = (d, lift = 0) => { let s = 0; for (const [n, h] of cut) s += pow(max(0, (d[0] * n[0] + d[1] * n[1] + d[2] * n[2]) / h), P); let q = pow(s, -1 / P) * (1 + rough * noise(d[0] * 3 + m, d[1] * 3, d[2] * 3)) + lift; for (const [n, w, h] of o.pits || []) { const c = Math.acos(Math.min(1, d[0] * n[0] + d[1] * n[1] + d[2] * n[2])) / w; q += c < 1 ? -h * (1 - c * c) : c < 1.5 ? h * 0.3 * (1 - abs(c - 1.25) * 4) : 0; } return d.map((x, i) => at[i] + x * r[i] * q); };
    k.grid(sty, 44, 72, (u, v) => { const t = u * PI, a = v * TAU; return S([sin(t) * cos(a), -cos(t), sin(t) * sin(a)]); }, { wrapV: 1 }); return S;
  }
  const front = (x, y) => unit([x, y, sqrt(max(0.02, 1 - x * x - y * y))]);
  const crack = (k, S, pts, w) => { k.tube(glow(0xff4a08), pts.map(p => S(front(...p), 0.0)), t => w * (1.1 - 0.7 * t), { n: 3, seg: 7 }); k.tube(glow(0xffb648), pts.map(p => S(front(...p), w * 0.7)), t => w * 0.5 * (1.1 - 0.7 * t), { n: 3, seg: 6 }); };
  function column(k, sty, x, z, s, h, y = 0, tilt = [0, 0, 0]) {     // a six-sided pillar: three boxes crossed
    k.at([x, y, z], () => range(3, i => k.box(sty, [0, h / 2 - i * 0.004, 0], [s, h, s * 1.732], 0.022, [0, i * PI / 3, 0], 2)), tilt);
  }
  // Charred wood: strands wound round a path, embers showing between them.
  function limb(k, W, pts, r, o = {}) {
    const n = pts.length - 1, R = typeof r === 'function' ? r : () => r, tw = o.twist === undefined ? 2.2 : o.twist, at = t => { const x = Math.min(n - 1e-6, t * n), i = Math.floor(x), f = x - i, s = f * f * (3 - 2 * f); return pts[i].map((v, q) => v + (pts[i + 1][q] - v) * (q === 1 ? f : (f + s) / 2)); };
    if (o.ember !== 0) k.tube(glow(0xff5a12), range2(12, i => at(i / 11)), t => R(t) * (o.ember || 0.8), { n: 2, seg: 10 }); const m = o.n || 6;
    range(m, j => k.tube(k.pick(W.char), range2(15, i => { const t = i / 14, a = j / m * TAU + t * tw + 0.25 * sin(t * 9 + j), c = at(t), q = R(t) * 0.62; return [c[0] + cos(a) * q, c[1] + (o.flat ? sin(a) * q : 0), c[2] + sin(a) * q]; }), t => R(t) * (0.47 + 0.07 * sin(t * 17 + j * 2)), { n: 2, seg: 7 }));
  }
  const petals = (k, W, p, s, n = 5, lift = 0.6) => range(n, i => { const a = i / n * TAU + k.jit(0.4), l = s * (0.8 + k.rnd() * 0.4), up = lift - 0.25 + k.rnd() * 0.5; k.tube(k.pick(W.red), [p, [p[0] + cos(a) * l * 0.5, p[1] + l * up * 0.7, p[2] + sin(a) * l * 0.4 + l * 0.15], [p[0] + cos(a) * l, p[1] + l * up * 0.7, p[2] + sin(a) * l * 0.7 + l * 0.2]], t => 0.012 + l * 0.24 * pow(max(0, sin(PI * Math.min(1, t * 0.86 + 0.1))), 0.8), { n: 4, seg: 9, b: 0.3 }); });

  const C = { stone: [0x41434e, 0x383a44, 0x4b4d58].map(c => M(c, 'stone', { g: 0.3, j: 0.05 })), char: [0x423d45, 0x38343c, 0x4e4850].map(c => M(c, 'wood', { j: 0.08 })), red: [0xa82f3a, 0x86242f, 0xbd4044].map(c => M(c, 'leaf')), leaf: [0x5b2a33, 0x47212a, 0x6e333a].map(c => M(c, 'leaf', { j: 0.1 })), iron: M(0x505562, 'metal', { g: 0.55, wear: 0.12 }) };
  const post = (k, x, z, h, w, o = {}) => k.at([x, 0, z], () => {     // charred beam, split along an ember seam
    k.box(M(0x201b20, 'wood'), [0, h * 0.48, 0], [w * 0.8, h * 0.94, w * 0.7], 0.02); if (!o.back) { const y = h * (o.y || 0.5); for (const [c, q, zz] of [[0xff4a08, 1, 0], [0xffc050, 0.45, 0.07]]) k.tube(glow(c), [[-0.02 * w, y - h * 0.26 * (0.6 + 0.4 * q), w * (0.37 + zz)], [0.07 * w, y - h * 0.08, w * (0.4 + zz)], [-0.04 * w, y + h * 0.06, w * (0.4 + zz)], [0.02 * w, y + h * 0.28 * (0.6 + 0.4 * q), w * (0.37 + zz)]], t => w * 0.1 * q * sin(PI * (0.06 + 0.88 * t)), { n: 5, seg: 8 }); }
    for (const [s, a] of [[-1, -0.09], [1, 0.05]]) { const g = o.back ? 0 : w * 0.055; k.plate(C.char[s < 0 ? 0 : 2], s < 0 ? [[-w / 2, 0], [-g, 0], [-g * 2.2, h * 0.3], [-g * 0.4, h * 0.55], [-g, h * 0.95], [-w * 0.3, h * (1 + a * 0.3)], [-w * 0.48, h * 0.96]] : [[g, 0], [w / 2, 0], [w * 0.47, h * 0.94], [w * 0.25, h], [g, h * 0.97], [g * 0.4, h * 0.62], [g * 2.6, h * 0.42]], w * 0.45, w * 0.86, 0.016); }
  });
  const rail = (k, x0, x1, y, z, h = 0.075, o = {}) => { k.box(C.iron, [(x0 + x1) / 2, y, z], [x1 - x0, h, 0.05], 0.014, [0, 0, o.a || 0], 2); range(o.n || 3, i => k.blob(M(0x747a88, 'metal', { wear: 0 }), [x0 + (x1 - x0) * (i + 0.5) / (o.n || 3), y + (o.a || 0) * (x1 - x0) * ((i + 0.5) / (o.n || 3) - 0.5), z + 0.032], [0.02, 0.02, 0.014], { u: 5, v: 8 })); };

  const D = {
    'selene/node_rock_meteor': { w: 153, h: 134, seed: 5, draw(k) {
      const S = rock(k, M(0x413b3b, 'stone', { g: 0.25, j: 0 }), [0, 0.6, 0], [0.8, 0.66, 0.7], { n: 15, p: 12, rough: 0.16, pits: [[front(-0.35, 0.45), 0.34, 0.12], [front(0.38, 0.1), 0.42, 0.13], [front(-0.05, -0.35), 0.24, 0.09], [front(0.42, 0.66), 0.2, 0.07], [front(-0.72, -0.05), 0.2, 0.07]] });
      range(60, i => { const a = k.rnd() * TAU, q = 0.55 * sqrt(k.rnd()), d = front(-0.36 + cos(a) * q, -0.3 + sin(a) * q * 0.9), p = S(d, -0.006), r = 0.006 + k.rnd() * k.rnd() * 0.022; k.blob(glow(k.pick([0xb5451a, 0x8f3518, 0xe0672a]), 0.7), p, [r * 1.3, r, r], { u: 5, v: 7 }); });
    } },
    'cinder/node_rock_basalt_a': { w: 163, h: 210, seed: 11, draw(k) {
      for (const [x, z, h] of [[-0.02, -0.52, 1.25], [0.34, -0.42, 1.0], [-0.36, -0.4, 0.98], [0.16, -0.18, 1.02], [-0.18, -0.16, 0.76], [0.5, -0.1, 0.6], [-0.5, -0.06, 0.5], [0.02, 0.12, 0.44], [0.34, 0.14, 0.32], [-0.3, 0.18, 0.24]]) { const s = 0.205; column(k, k.pick(C.stone), x, z, s, h, 0, [k.jit(0.02), k.jit(0.05), k.jit(0.025)]); }
    } },
    'cinder/node_rock_basalt_b': { w: 159, h: 155, seed: 23, draw(k) {
      const S = rock(k, M(0x31333b, 'stone', { g: 0.22, j: 0 }), [0, 0.6, 0], [0.74, 0.72, 0.62], { n: 15, p: 22, rough: 0.05 });
      crack(k, S, [[-0.05, -0.12], [0.06, 0.12], [-0.14, 0.4], [-0.06, 0.66], [-0.16, 0.86], [-0.1, 0.97]], 0.042); crack(k, S, [[-0.05, -0.12], [-0.22, -0.32], [-0.2, -0.52], [-0.34, -0.7], [-0.3, -0.88]], 0.04); crack(k, S, [[-0.05, -0.12], [0.2, -0.2], [0.34, -0.42], [0.56, -0.5]], 0.038); crack(k, S, [[0.06, 0.12], [0.26, 0.2], [0.4, 0.14]], 0.024);
      rock(k, C.stone[1], [0.5, 0.2, 0.26], [0.27, 0.22, 0.2]); rock(k, C.stone[2], [-0.5, 0.15, 0.3], [0.2, 0.17, 0.17]);
    } },
    'cinder/node_rock_obsidian': { w: 92, h: 116, seed: 31, draw(k) {
      const G = [0x1c2138, 0x151a2e, 0x272d47].map(c => M(c, 'ice', { g: 0.6, j: 0.04 })), shard = (x, z, r, h, rz, rx = 0, g = 0) => k.at([x, 0, z], () => { rock(k, G[g], [0, h * 0.42, 0], [r, h * 0.62, r * 0.8], { n: 9, p: 60, rough: 0 }); }, [rx, k.rnd() * 3, rz]);
      shard(0, -0.2, 0.33, 1.15, 0.05, 0, 0); shard(0.3, -0.05, 0.24, 0.76, -0.38, 0.1, 1); shard(-0.28, 0.0, 0.23, 0.7, 0.36, 0.1, 2); shard(0.1, 0.18, 0.2, 0.42, -0.12, 0.3, 2); shard(-0.14, 0.2, 0.14, 0.28, 0.3, 0.35, 1);
    } },
    'cinder/node_tree_ember_a': { w: 159, h: 209, seed: 41, draw(k) {
      const z = -0.1, W = C; limb(k, W, [[0.12, 0, z], [0.2, 0.3, z], [0.05, 0.62, z], [-0.12, 0.92, z]], t => 0.17 - 0.06 * t);
      for (const [x, zz] of [[0.52, 0.12], [-0.28, 0.2], [0.18, 0.32], [-0.12, -0.2]]) limb(k, W, [[0.14, 0.16, z], [0.14 + (x - 0.14) * 0.55, 0.09, z + (zz - z) * 0.55], [x, 0.0, zz]], t => 0.085 * (1 - 0.75 * t), { n: 5, twist: 1, flat: 1, ember: 0.6 });
      const br = (pts, r) => { limb(k, W, pts, t => r * (1 - 0.6 * t), { n: 5, flat: 1, twist: 3, ember: 0.75 }); const e = pts[pts.length - 1]; petals(k, W, e, 0.24, 7); };
      br([[-0.1, 0.86, z], [-0.34, 1.02, z + 0.05], [-0.56, 1.08, z + 0.1]], 0.09); br([[-0.1, 0.86, z], [-0.14, 1.14, z], [-0.28, 1.42, z]], 0.085); br([[-0.08, 0.84, z], [0.16, 1.06, z + 0.05], [0.2, 1.36, z], [0.36, 1.56, z]], 0.085); br([[0.08, 0.6, z], [0.36, 0.74, z + 0.1], [0.56, 0.98, z + 0.1]], 0.075);
      const vein = (p, w) => { k.tube(glow(0xff4a08), p, t => w * (1.1 - 0.8 * t), { n: 3, seg: 6 }); k.tube(glow(0xffb648), p.map(q => [q[0], q[1], q[2] + w * 0.8]), t => w * 0.45 * (1.1 - 0.8 * t), { n: 3, seg: 6 }); };
      vein([[0.1, 0.14, 0.1], [0.2, 0.26, 0.07], [0.1, 0.4, 0.07], [0.16, 0.52, 0.05], [0.0, 0.66, 0.04], [0.02, 0.8, 0.03]], 0.024); vein([[0.2, 0.26, 0.07], [0.3, 0.34, 0.02], [0.27, 0.46, 0.0]], 0.018); vein([[0.1, 0.4, 0.07], [-0.01, 0.46, 0.04], [-0.04, 0.6, 0.02]], 0.017); vein([[0.1, 0.14, 0.12], [-0.02, 0.09, 0.2], [-0.16, 0.06, 0.24]], 0.018); vein([[0.12, 0.16, 0.12], [0.24, 0.1, 0.2], [0.4, 0.06, 0.18]], 0.018);
      petals(k, W, [0.2, 1.24, z + 0.05], 0.17, 4); petals(k, W, [-0.36, 1.06, z + 0.12], 0.17, 4); petals(k, W, [0.38, 0.8, z + 0.14], 0.15, 4); petals(k, W, [-0.2, 1.24, z + 0.08], 0.14, 3);
    } },
    'cinder/node_tree_ember_b': { w: 234, h: 134, seed: 47, draw(k) {
      const dark = M(0x2c161c, 'leaf'), dome = (la, lo, q) => [sin(lo) * cos(la) * 1.0 * q, 0.58 + sin(la) * 0.62 * q - 0.16 * pow(sin(lo) * cos(la), 2), cos(lo) * cos(la) * 0.5 * q];
      k.grid(dark, 14, 30, (u, v) => dome(-0.25 + u * (PI / 2 + 0.25), v * TAU, 0.92));
      for (const [la, n, s] of [[-0.12, 17, 0.27], [0.22, 15, 0.27], [0.55, 12, 0.26], [0.9, 8, 0.25], [1.3, 4, 0.24]]) range(n, i => { const lo = (i + 0.5 * (n % 2)) / n * TAU - PI + k.jit(0.1); if (cos(lo) > -0.3) petals(k, { red: C.leaf }, dome(la + k.jit(0.06), lo, 0.93), s, 8, 0.3 + 0.55 * sin(max(0, la))); });
      for (const [la, lo, n] of [[1.0, -0.5, 5], [0.72, 0.35, 5], [0.42, -0.25, 6], [0.3, 0.75, 5], [0.28, -0.95, 5]]) { const p = [[la, lo]]; range(n - 1, i => p.push([p[i][0] - 0.06 + k.jit(0.12), p[i][1] + 0.13])); k.tube(glow(0xff5a12), p.map(q => dome(q[0], q[1], 1.12)), t => 0.02 * sin(PI * (0.1 + 0.8 * t)), { n: 3, seg: 6 }); }
      for (const [x, y, z] of [[-1.05, 0.46, 0.3], [-0.52, 0.42, 0.62], [0.46, 0.4, 0.64], [1.0, 0.43, 0.36], [-0.12, 0.6, 0.8]]) { k.lathe(glow(0xff7a16), [x, y, z], [[0, -0.09], [0.045, -0.07], [0.06, -0.03], [0.045, 0.02], [0.015, 0.07], [0, 0.1]], { seg: 10 }); k.blob(glow(0xffd060), [x, y - 0.035, z + 0.04], [0.032, 0.04, 0.025]); }
      limb(k, C, [[0.02, 0, 0], [0.05, 0.25, 0], [0, 0.7, 0]], t => 0.2 - 0.04 * t, { n: 8 }); for (const s of [-1, 1]) limb(k, C, [[s * 0.06, 0.18, 0.06], [s * 0.3, 0.36, 0.1], [s * 0.62, 0.55, 0.1]], t => 0.1 - 0.04 * t, { n: 5, flat: 1 });
      for (const [x, z] of [[-0.5, 0.2], [0.5, 0.18], [-0.22, 0.5], [0.24, 0.48]]) limb(k, C, [[0, 0.16, 0.05], [x * 0.55, 0.08, z * 0.6], [x, 0, z]], t => 0.095 * (1 - 0.7 * t), { n: 5, twist: 1, flat: 1, ember: 0.6 });
    } },
    'vesper/node_rock_b': { w: 198, h: 151, seed: 53, draw(k) {
      const s = M(0x343742, 'stone', { g: 0.34, j: 0 }), fern = (p, yaw, lift, len) => k.at(p, () => { const at = t => [0, len * (t * sin(lift) - 0.32 * t * t), len * t * cos(lift)], g = [0x24855a, 0x2c9766, 0x1e7650]; k.tube(M(0x1f6844, 'leaf'), range2(6, i => at(i / 5)), t => 0.013 * (1.1 - 0.7 * t), { n: 2, seg: 5 });
        range(8, i => { const t = 0.16 + i * 0.105, a = at(t), l = len * 0.36 * sin(PI * (0.16 + 0.78 * (1 - t))); for (const q of [-1, 1]) k.tube(M(k.pick(g), 'leaf'), [a, [q * l * 0.55, a[1] + l * 0.1, a[2] + l * 0.22], [q * l, a[1] - l * 0.08, a[2] + l * 0.4]], u => 0.006 + len * 0.055 * sin(PI * Math.min(1, u * 0.9 + 0.08)), { n: 3, seg: 6, b: 0.4, up: [0, 1, 0] }); }); }, [0, yaw, 0]);
      rock(k, s, [0, 0.66, -0.2], [0.66, 0.66, 0.55], { n: 16, p: 9, rough: 0.05 }); rock(k, s, [-0.46, 0.27, 0.2], [0.48, 0.34, 0.36], { n: 13, p: 10, rough: 0.05 }); rock(k, s, [0.46, 0.3, 0.22], [0.52, 0.38, 0.38], { n: 13, p: 10, rough: 0.05 });
      for (const [x, y, z, yaw, lift, l] of [[-0.42, 0.78, -0.1, -1.0, 1.25, 0.72], [-0.45, 0.6, 0.0, -1.45, 0.9, 0.75], [-0.5, 0.5, 0.2, -1.3, 0.45, 0.6], [-0.4, 0.5, 0.36, -0.5, 0.8, 0.42], [-0.3, 0.5, 0.36, 0.7, 0.9, 0.4], [0.42, 0.78, -0.1, 1.0, 1.25, 0.72], [0.48, 0.62, 0.0, 1.45, 0.9, 0.75], [0.6, 0.52, 0.1, 1.4, 0.45, 0.6], [0.12, 0.5, 0.5, -0.9, 0.9, 0.48], [0.14, 0.46, 0.55, 0.1, 0.8, 0.5], [0.16, 0.5, 0.5, 1.0, 0.95, 0.5]]) fern([x, y, z], yaw, lift, l);
    } },

    'cinder/way_fence_h': { w: 260, h: 143, seed: 61, draw(k) { for (const x of [-0.79, 0.79]) post(k, x, 0, 0.9, 0.2, { y: x < 0 ? 0.55 : 0.4 }); range(3, i => rail(k, -0.72, 0.72, 0.2 + i * 0.25, 0.02, 0.085)); } },
    'cinder/way_fence_h_b': { w: 260, h: 142, seed: 67, draw(k) { for (const x of [-0.79, 0.79]) post(k, x, 0, 0.9, 0.2, { y: x < 0 ? 0.4 : 0.55 }); rail(k, -0.72, 0.72, 0.2, 0.02, 0.085); rail(k, -0.72, 0.72, 0.45, 0.02, 0.085, { a: -0.035 }); k.box(C.char[2], [0.02, 0.71, 0.02], [1.46, 0.15, 0.06], 0.02, [0, 0, 0.012], 2); k.box(C.iron, [0.3, 0.71, 0.03], [0.12, 0.18, 0.075], 0.015); for (const y of [0.66, 0.76]) k.blob(M(0x747a88, 'metal', { wear: 0 }), [0.3, y, 0.07], [0.02, 0.02, 0.014], { u: 5, v: 8 }); } },
    'cinder/way_fence_post': { w: 73, h: 228, seed: 71, draw(k) { post(k, 0, 0, 1.0, 0.27); } },
    'cinder/way_fence_v': { w: 89, h: 260, seed: 73, draw(k) { const z = -0.95; post(k, 0, z, 0.62, 0.24, { back: 1 }); for (const y of [0.2, 0.4]) k.box(C.iron, [0, y, z / 2], [0.06, 0.08, -z], 0.014, null, 2); post(k, 0, 0, 0.62, 0.25); } },
    'cinder/way_gate': { w: 155, h: 168, seed: 79, draw(k) { for (const x of [-0.5, 0.5]) post(k, x, 0, 1.1, 0.2, { y: x < 0 ? 0.55 : 0.42 }); k.at([-0.41, 0, 0.05], () => { range(4, i => k.box(k.pick(C.char), [0.1 + i * 0.2, 0.5 + 0.03 * (i % 2), 0], [0.13, 0.78, 0.05], 0.018, [0, 0, k.jit(0.02)], 2)); for (const y of [0.28, 0.72]) rail(k, 0, 0.8, y, 0.045, 0.08, { n: 4 }); }, [0, 0.0, 0]); } },
    'cinder/way_railing': { w: 260, h: 103, seed: 83, draw(k) { const arc = x => 0.13 * (1 - x * x / 1.4); for (const [y, r] of [[0.1, 0.07], [0.5, 0.06]]) k.tube(y < 0.2 ? C.char[0] : C.iron, range2(9, i => { const x = (i / 4 - 1) * 1.02; return [x, y + arc(x), 0]; }), r, { sq: 1, n: 2, b: 0.7 }); range(5, i => { const x = (i - 2) * 0.46; k.lathe(C.iron, [x, 0.12 + arc(x), 0.0], [[0.07, 0], [0.07, 0.06], [0.045, 0.08], [0.04, 0.32], [0.065, 0.34], [0, 0.35]], { seg: 12 }); k.blob(M(0x747a88, 'metal', { wear: 0 }), [x, 0.5 + arc(x), 0.06], [0.022, 0.022, 0.014], { u: 5, v: 8 }); }); } },
  };
  return Object.entries(D).map(([id, d]) => ({ id, w: d.w, h: d.h, png: () => BldgRig.picture(Object.assign({ air: true, fw: 1, fh: 1, left: 0 }, d, { id, world: id.split('/')[0] }), 6).day.toDataURL() }));
})();
