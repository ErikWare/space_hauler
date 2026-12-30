// farm_rig.js — what lies on and stands among the farm beds, and the tool icons; drawn once by bldg_rig.js.
//
// Load after bldg_rig.js. One 48 px bed is the unit: a piece is drawn at the middle of its footprint's
// front edge, x = (tx + 0.5) * 48, y = (ty + 1) * 48 (ty: the front row, tx: the middle column).
//
//   FarmRig.parts(world)            ids to build with FarmRig.picture(id, scale), one a frame; then BldgRig.release()
//   const f = FarmRig.kit(world, scale);          // null without WebGL
//   f.bed(ctx, name, x, y, i)       lies on the bed. Ash and cracks before the wet, dry and ripe tint, vines after it
//   f.front(ctx, name, x, y, i)     the bit in front of the crop's foot: straight after the crop, before the next row
//   f.sprinkler(ctx, x, y, t, on)   on: throwing water; t: seconds
//   f.dome(ctx, layer, x, y)        layer 'back', 'mid', 'front': three entries in the y-sorted list, see PIECES.dome.sort;
//                                   draw the marks of the beds inside again after 'front'
//   f.lantern(ctx, x, y)            f.lanternGlow, f.domeGlow: as drawGlow of a building
//   f.pool(ctx, x, y)               the lantern's light on the ground, under everything
//   f.light(ctx, x, y, night)       cuts the same circle out of the night tint (ctx: a layer with the tint, set to
//                                   'destination-out'); night: 0 to 1
//   FarmRig.icon(tool, level, scale)   {draw(ctx, cx, cy, size)}; tool: hoe, can, axe, pick; level 1 to 3
//
// name: BEDS[world], with i (the bed's index) picking one of two versions.
// PIECES: footprint, reach and what blocks the way. Nothing here blocks but the lantern and the sprinkler.
const FarmRig = (() => {
  'use strict';
  const B = typeof BldgRig === 'undefined' ? require('./bldg_rig.js') : BldgRig;
  const { sin, cos, abs, min, max, hypot, PI, pow, sign } = Math, TAU = PI * 2, T = B.TILE, U = B.UNIT, { CP } = B, SP = Math.sqrt(1 - CP * CP);
  const { M, SNOW, noise, range, range2, leaf, lantern } = B.parts;
  const PIECES = {
    sprinkler: { fw: 1, fh: 1, left: 0, reach: 1, solid: true },
    dome: { world: 'selene', fw: 3, fh: 3, left: 1, reach: 1, solid: false, sort: { back: -3 * T, mid: -1.5 * T, front: 0 } },   // sort: from the front edge
    lantern: { world: 'dusk', fw: 1, fh: 1, left: 0, reach: 2, solid: true },
  };
  const BEDS = { cinder: ['ash1', 'ash2', 'ash3', 'brushed'], sorn: ['crack'], vesper: ['vine1w', 'vine2w', 'vine3w', 'vine1e', 'vine2e', 'vine3e'] };
  const FRONT = ['ash2', 'ash3', 'vine2w', 'vine3w', 'vine2e', 'vine3e'], TOOLS = ['hoe', 'can', 'axe', 'pick'];

  // A bed is flat on the map: px, py from its top left corner; h px up. The model's z runs 2.2 times as far as it looks.
  const at = (px, py, h = 0) => [(px - T / 2) / U, h / CP / U, (py - T) / SP / U];

  // ── ash: one ragged sheet with a soft rim ───────────────────────────────
  const ASH = [M(0xa39c9c, 'clay', { g: 0.03, j: 0.03 }), M(0x8f8989, 'clay', { g: 0.03, j: 0.03 })];
  function heap(k, px, py, rx, ry, h, sty = ASH[0], rough = 0.3) {
    const m = k.rnd() * 60; k.grid(sty, 9, 30, (u, v) => { const a = v * TAU, c = cos(a), s = sin(a), r = u * (1 + rough * noise(c * 1.7 + m, s * 1.7, 3) + rough * 0.2 * noise(c * 5 + m, s * 5, 7)), x = px + c * r * rx, y = py + s * r * ry; return at(x, y, h * pow(1 - u * u, 0.9) * (1 + 0.3 * noise(x * 0.13 + m, y * 0.13, 1))); }, { wrapV: 1 });
  }
  const crumbs = (k, n, x0, x1, y0, y1) => range(n, () => heap(k, x0 + k.rnd() * (x1 - x0), y0 + k.rnd() * (y1 - y0), 1.5 + k.rnd() * 1.5, 1.2 + k.rnd(), 1.8, ASH[1]));
  const ash = {
    1: k => { for (const [x, y, a, b] of [[12, 12, 9, 6], [35, 21, 9, 6], [14, 34, 10, 6], [36, 40, 7, 4.5]]) heap(k, x + k.jit(3), y + k.jit(2), a, b, 2.4); crumbs(k, 6, 5, 43, 5, 43); },
    2: k => { heap(k, 24, 25, 20, 19, 3.5, ASH[1], 0.22); heap(k, 13, 15, 10, 8, 5); heap(k, 35, 30, 10, 8, 5); heap(k, 14, 37, 10, 6, 4); crumbs(k, 5, 4, 44, 4, 44); },
    3: k => { heap(k, 24, 25, 22.5, 21.5, 7, ASH[1], 0.09); heap(k, 14, 14, 12, 9, 10); heap(k, 35, 19, 11, 9, 9); heap(k, 24, 34, 18, 9, 7); },
    brushed: k => { for (const x of [5, 43]) for (const y of [12, 25, 37]) heap(k, x + k.jit(1), y, 4 + k.jit(1), 7, 2.6, ASH[k.rnd() > 0.5 ? 1 : 0]); heap(k, 15, 44, 9, 3, 2.6); heap(k, 32, 44.5, 10, 2.6, 2.2); range(4, i => k.tube(ASH[1], range2(7, j => at(9 + j * 5, 11 + i * 8 + sin(j / 6 * PI) * 5, 0.4)), t => 0.012 * sin(PI * min(1, max(0, t))) + 0.001, { b: 0.3, seg: 6 })); crumbs(k, 4, 10, 38, 8, 40); },
    front2: k => { heap(k, 19, 45, 11, 3.4, 6); heap(k, 32, 45.5, 8, 2.8, 4.5, ASH[1]); }, front3: k => { heap(k, 16, 45, 13, 3.6, 8.5); heap(k, 32, 45, 12, 3.4, 10, ASH[1]); },
  };

  // ── cracked soil: plates of dried mud round random points ───────────────
  function crack(k) {
    const E = 0.4, pts = [], sty = M(0xdcae74, 'plaster', { g: 0.05, j: 0.07, wear: 0 }); k.box(M(0x5d3a20, 'clay', { g: 0, j: 0 }), at(T / 2, T / 2, -1), [(T - 2 * E) / U, 0.012, (T - 2 * E) / SP / U], 0.004);
    range(4, y => range(4, x => pts.push([(x + 0.5 + k.jit(0.36)) * T / 4, (y + 0.5 + k.jit(0.36)) * T / 4])));
    for (const p of pts) {
      let poly = [[E, E], [T - E, E], [T - E, T - E], [E, T - E]];
      const cut = (nx, ny, d) => { const out = []; poly.forEach((a, i) => { const b = poly[(i + 1) % poly.length], da = a[0] * nx + a[1] * ny - d, db = b[0] * nx + b[1] * ny - d; if (da <= 0) out.push(a); if (da * db < 0) { const t = da / (da - db); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } }); poly = out; };
      for (const q of pts) if (q !== p) { const l = hypot(q[0] - p[0], q[1] - p[1]), nx = (q[0] - p[0]) / l, ny = (q[1] - p[1]) / l; cut(nx, ny, ((p[0] + q[0]) * nx + (p[1] + q[1]) * ny) / 2 - 0.8); }
      if (poly.length < 3) continue; const h = 1.6 + k.rnd() * 1.4;
      k.plate(sty, poly.map(q => { const v = at(q[0], q[1]); return [v[0], -v[2]]; }).reverse(), 0, h / U, 0.012, { at: [0, h / U, 0], rot: [-PI / 2, 0, 0] });
    }
  }

  // ── vines: from the west edge; the east ones are the same path turned round ──
  const VINE = [M(0x1f5748, 'leaf', { j: 0.08 }), M(0x28664f, 'leaf', { j: 0.08 })], LEAF = [0x2a7560, 0x34806a, 0x226150].map(c => M(c, 'leaf')), BLOOM = M(0xff6fb0, 'leaf', { g: 0.4 });
  function runner(k, side, y, len, o = {}) {                          // a stem along the soil: y px, len px, wave, leaves; o.up(t): px off the ground
    const m = k.rnd() * 6, X = x => side > 0 ? x : T - x, P = t => [X(t * len - 1), y + sin(t * len * 0.17 + m) * (o.wave || 4) + (o.turn || 0) * t * t, 2 + (o.up ? o.up(t) : 0)], n = max(3, Math.round(len / 7));
    k.tube(VINE[k.rnd() > 0.5 ? 1 : 0], range2(n + 1, i => at(...P(i / n))), t => (o.r || 0.031) * (1 - 0.72 * t), { seg: 7, n: 3 });
    const e = P(1); k.tube(VINE[1], range2(7, i => { const a = i / 6 * 5, r = 3.2 * (1 - i / 8); return at(e[0] + side * (sin(a) * r), e[1] - 1.5 + cos(a) * r - 1.5, e[2] + i * 0.3); }), 0.008, { seg: 5, n: 2 });
    range(o.leaves || 0, i => { const q = P((i + 0.6) / (o.leaves + 0.3)); leaf(k, k.pick(LEAF), at(q[0], q[1], q[2]), 0.15 + k.rnd() * 0.05, 0.125, (i % 2 ? 0.5 : 2.5) * side + k.jit(0.4), 0.5, 0.4); });
    range(o.bloom || 0, i => { const q = P((i + 0.9) / (o.bloom + 0.4)), c = at(q[0], q[1] - 1, q[2] + 3); range(5, j => k.blob(BLOOM, [c[0] + cos(j / 5 * TAU) * 0.024, c[1] + sin(j / 5 * TAU) * 0.024, c[2]], [0.02, 0.02, 0.012], { u: 4, v: 6 })); k.blob(M(0xffe08a, 'leaf'), [c[0], c[1], c[2] + 0.012], [0.013, 0.013, 0.01], { u: 4, v: 6 }); });
  }
  const vine = {
    1: (k, s) => { runner(k, s, 15, 13, { leaves: 2 }); runner(k, s, 35, 17, { leaves: 2 }); },
    2: (k, s) => { runner(k, s, 11, 22, { leaves: 3 }); runner(k, s, 24, 17, { leaves: 2 }); runner(k, s, 35, 30, { leaves: 4, bloom: 1 }); },
    3: (k, s) => { runner(k, s, 9, 31, { leaves: 4, bloom: 1 }); runner(k, s, 20, 41, { leaves: 5 }); runner(k, s, 31, 44, { leaves: 6, bloom: 2 }); runner(k, s, 41, 36, { leaves: 4 }); },
    front2: (k, s) => runner(k, s, 44, 25, { wave: 1.5, leaves: 2 }), front3: (k, s) => runner(k, s, 44.5, 40, { wave: 1.5, leaves: 2, bloom: 1, up: t => 6 * sin(PI * min(1, t * 1.15)) }),
  };

  // ── sprinkler: a brass head on a tripod; its arm is drawn at ARMS angles over half a turn ──
  const ARMS = 8, BRASS = M(0xe0a63c, 'metal', { g: 0.85, wear: 0.1 }), COPPER = M(0xc06a3a, 'metal', { g: 0.8, wear: 0.15 }), IRON = M(0x55565e, 'metal', { g: 0.6 }), WET = M(0x3f8f97, 'metal', { g: 0.75, wear: 0.1 });
  const HEAD = 0.42, MID = -0.42;                                      // height of the arm; the post stands this far back from the bed's front edge
  function sprinkler(k) {
    k.at([0, 0, MID], () => {
      range(3, i => { const a = i / 3 * TAU + PI / 6, x = cos(a), z = sin(a); k.tube(IRON, [[x * 0.04, 0.2, z * 0.04], [x * 0.13, 0.09, z * 0.2], [x * 0.19, 0.015, z * 0.3]], 0.017, { seg: 7 }); k.blob(IRON, [x * 0.195, 0.015, z * 0.3], [0.032, 0.018, 0.04], { u: 5 }); });
      k.lathe(WET, [0, 0.1, 0], [[0, 0], [0.06, 0.004], [0.082, 0.03], [0.082, 0.1], [0.06, 0.13], [0, 0.135]], { seg: 16 }); for (const y of [0.13, 0.2]) k.lathe(BRASS, [0, y, 0], [[0.08, -0.01], [0.09, -0.006], [0.09, 0.006], [0.08, 0.01]], { seg: 16 });
      k.lathe(COPPER, [0, 0.22, 0], [[0.03, 0], [0.024, 0.02], [0.022, 0.13], [0.04, 0.15], [0.04, 0.18], [0, 0.19]], { seg: 12 });
    });
  }
  function arm(k, a) {
    k.at([0, HEAD, MID], () => { const x = cos(a), z = sin(a); k.tube(BRASS, [[-x * 0.17, 0.02, -z * 0.17], [-x * 0.08, 0, -z * 0.08], [x * 0.08, 0, z * 0.08], [x * 0.17, 0.02, z * 0.17]], 0.018, { seg: 8 }); for (const s of [-1, 1]) k.tube(COPPER, [[s * x * 0.16, 0.015, s * z * 0.16], [s * x * 0.2 - s * z * 0.03, 0.05, s * z * 0.2 + s * x * 0.03]], 0.026, { seg: 8 }); k.lathe(BRASS, [0, 0, 0], [[0.042, -0.02], [0.046, 0], [0.036, 0.035], [0, 0.05]], { seg: 12 }); });
  }

  // ── dome: a rounded square of glass over 3 x 3 beds; frame as models, glass painted ──
  const RX = 1.5 * T / U - 0.02, RZ = 1.5 * T / SP / U - 0.05, H = 1.2, DZ = -1.5 * T / SP / U, Q = 0.62, HULL = M(0xe9e7df, 'metal', { g: 0.5, wear: 0 }), TRIM = M(0x86c79a, 'metal', { g: 0.5, wear: 0 }), se = (v, q) => sign(v) * pow(abs(v), q);
  const shell = (a, e) => { const c = pow(cos(e), 0.75); return [se(cos(a), Q) * RX * c, H * pow(max(0, sin(e)), 0.85), se(sin(a), Q) * RZ * c + DZ]; };   // a: round it, e: 0 rim .. PI/2 top
  const rib = (k, a) => k.tube(HULL, range2(9, i => shell(a, i / 8 * PI / 2 * 0.97)), 0.021, { seg: 7, n: 2 });
  function sill(k, a0, a1, n) {
    k.tube(HULL, range2(n + 1, i => { const p = shell(a0 + (a1 - a0) * i / n, 0); return [p[0], 0.05, p[2]]; }), 0.042, { seg: 8, n: 2, cap: 0.2 }); k.tube(TRIM, range2(n + 1, i => { const p = shell(a0 + (a1 - a0) * i / n, 0); return [p[0], 0.095, p[2]]; }), 0.018, { seg: 6, n: 2 });
  }
  const dome = {
    back: k => { sill(k, PI, TAU, 22); for (const a of [1.25, 1.75]) rib(k, a * PI); },
    mid: k => { for (const a of [0, PI]) rib(k, a); k.lathe(HULL, [0, H - 0.02, DZ], [[0.12, -0.02], [0.13, 0.01], [0.09, 0.05], [0, 0.06]], { seg: 16 }); k.blob(M(0xffd58a, 'glow', { glow: 1, j: 0 }), [0, H + 0.06, DZ], [0.035, 0.035, 0.035], { u: 6 }); k.light([0, H - 0.12, DZ], [1, 0.8, 0.45], 0.7); },
    front: k => { for (const [a, b] of [[0, 0.36], [0.64, 1]]) sill(k, a * PI, b * PI, 10); for (const a of [0.25, 0.75]) rib(k, a * PI); for (const a of [0.36, 0.64]) { const p = shell(a * PI, 0); k.box(HULL, [p[0], 0.09, p[2]], [0.09, 0.18, 0.12], 0.03); k.blob(M(0x9fe8b4, 'glow', { glow: 1, j: 0 }), [p[0], 0.19, p[2]], [0.024, 0.02, 0.03], { u: 5 }); k.light([p[0], 0.24, p[2] + 0.05], [0.55, 1, 0.7], 0.4); } },
  };
  const flat = p => [p[0] * U, -(p[1] * CP - p[2] * SP) * U];
  function outline() {                                                 // the dome's edge on the map: hull of its points
    const P = []; for (let a = 0; a < 72; a++) for (let e = 0; e <= 12; e++) P.push(flat(shell(a / 72 * TAU, e / 12 * PI / 2))); P.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const half = L => { const h = []; for (const p of L) { while (h.length > 1 && (h[h.length - 1][0] - h[h.length - 2][0]) * (p[1] - h[h.length - 2][1]) - (h[h.length - 1][1] - h[h.length - 2][1]) * (p[0] - h[h.length - 2][0]) <= 0) h.pop(); h.push(p); } h.pop(); return h; }; return half(P).concat(half(P.slice().reverse()));
  }

  // ── lantern: a post for one bed; its light reaches PIECES.lantern.reach beds ──
  function post(k) {
    const W = B.WORLDS.dusk; k.at([0, 0, -0.32], () => {
      k.blob(SNOW, [0, 0.01, 0.02], [0.17, 0.055, 0.26], { n: 0.2 }); k.tube(W.beam, [[0, 0, 0], [0.012, 0.36, 0], [0, 0.74, 0]], t => 0.04 - 0.008 * t, { sq: 1, seg: 8 }); k.tube(W.beam, [[-0.05, 0.68, 0], [0.12, 0.71, 0], [0.24, 0.69, 0]], 0.024, { sq: 1, seg: 8 }); k.tube(W.beam, [[0.01, 0.52, 0], [0.13, 0.68, 0]], 0.016, { seg: 6 });
      k.blob(SNOW, [0, 0.77, 0], [0.06, 0.035, 0.07], { n: 0.2 }); k.blob(SNOW, [0.14, 0.73, 0], [0.09, 0.018, 0.04], { n: 0.2 }); k.tube(W.rope, [[-0.045, 0.4, 0.01], [0.045, 0.42, 0.04], [0.045, 0.44, -0.02]], 0.012, { seg: 5 }); lantern(k, W, [0.19, 0.65, 0.02], { s: 1.5, r: 0.8 });
    });
  }

  // ── tool icons: the hero's tools (char_rig.js TOOLS) laid out flat; the metal tells the level ──
  const WOODS = [M(0xb07a45, 'wood'), M(0x9a5f35, 'wood'), M(0x6b3f2c, 'wood')], HEADS = [M(0xaab3b8, 'metal', { g: 0.8, wear: 0.15 }), M(0xe9ae3e, 'metal', { g: 0.85, wear: 0 }), M(0x62dcea, 'ice', { glow: 0.28 })], BAND = [null, M(0xd8dee2, 'metal', { g: 0.9, wear: 0 }), M(0xf0bb4a, 'metal', { g: 0.9, wear: 0 })];
  const ICONS = {                                                      // x along the handle, y towards the working edge
    hoe: (k, m) => { k.tube(m, [[0.33, 0, 0], [0.37, 0.03, 0], [0.375, 0.06, 0]], 0.02, { seg: 8 }); k.box(m, [0.362, 0.088, 0], [0.026, 0.105, 0.13], 0.01, [0, 0, 0.32]); },
    axe: (k, m) => { k.plate(m, [[0.25, -0.03], [0.32, -0.03], [0.325, 0.03], [0.36, 0.1], [0.355, 0.13], [0.285, 0.15], [0.215, 0.13], [0.21, 0.1], [0.245, 0.03]], 0.026, 0.052, 0.018); },
    pick: (k, m) => { k.box(m, [0.325, 0, 0], [0.06, 0.055, 0.06], 0.014); k.tube(m, [[0.255, -0.19, 0], [0.315, -0.1, 0], [0.336, 0, 0], [0.315, 0.1, 0], [0.255, 0.19, 0]], t => 0.007 + 0.021 * pow(sin(PI * min(1, max(0, t))), 0.7), { seg: 8, n: 5 }); },
  };
  function icon(k, tool, l) {
    const m = HEADS[l - 1], band = BAND[l - 1], S = tool === 'can' ? 2.5 : 1.42, r = S * Math.SQRT1_2;
    if (tool === 'can') return k.within([[-0.07, 0.26, 0], [S, 0, 0], [0, S, 0], [0, 0, S]], () => {   // spout to the right
      const body = [WET, M(0x3f8f97, 'metal', { g: 0.8, wear: 0 }), M(0x62dcea, 'ice', { glow: 0.2 })][l - 1], trim = BRASS; k.lathe(body, [0, 0, 0], [[0, -0.062], [0.054, -0.06], [0.062, -0.05], [0.064, 0], [0.056, 0.046], [0.044, 0.05], [0.042, 0.03], [0, 0.028]], { seg: 20 });
      k.tube(body, [[0.045, -0.03, 0], [0.1, -0.005, 0], [0.142, 0.038, 0]], t => 0.017 - 0.006 * t, { seg: 8 }); k.tube(trim, [[0.136, 0.034, 0], [0.156, 0.056, 0]], t => 0.014 + 0.017 * t, { seg: 10 }); k.lathe(trim, [0, 0.047, 0], [[0.044, -0.006], [0.056, -0.004], [0.056, 0.006], [0.044, 0.008]], { seg: 20 });
      if (l > 1) for (const y of l > 2 ? [-0.045, 0.005] : [-0.02]) k.lathe(trim, [0, y, 0], [[0.06, -0.008], [0.069, -0.006], [0.069, 0.006], [0.06, 0.008]], { seg: 20 });
      k.tube(trim, [[-0.045, 0.04, 0], [-0.052, 0.092, 0], [-0.01, 0.112, 0], [0.034, 0.096, 0], [0.042, 0.044, 0]], 0.0095, { seg: 8 }); });
    k.at([0, 0.34, 0], () => k.within([[0, 0, 0], [r, r, 0], [-r, r, 0], [0, 0, S]], () => k.at([-0.1, 0, 0], () => {   // tilted back to face the eye
      k.tube(WOODS[l - 1], [[-0.17, 0, 0], [0.1, 0, 0], [0.35, 0, 0]], t => 0.0175 + 0.003 * cos(t * TAU), { seg: 9 }); k.at([0, 0, 0], () => ICONS[tool](k, m), tool === 'hoe' ? [0.85, 0, 0] : null); if (band) for (const x of l > 2 ? [-0.15, -0.06, 0.23] : [-0.15, 0.22]) k.tube(band, [[x - 0.014, 0, 0], [x + 0.014, 0, 0]], 0.025, { seg: 10, cap: 0.1 });
    })), [-PI * 0.15, 0, 0]);
  }

  // ── all pieces as definitions for BldgRig.picture() ─────────────────────
  const DEFS = {}; const def = (id, world, seed, draw, o) => { DEFS[id] = Object.assign({ id, world, seed, fw: 1, fh: 1, left: 0, air: true, draw }, o); };
  def('farm_sprinkler', 'mira', 3, sprinkler, { air: false }); range(ARMS, i => def('farm_arm_' + i, 'mira', 4, k => arm(k, i / ARMS * PI)));
  for (const l of ['back', 'mid', 'front']) def('farm_dome_' + l, 'selene', 5, dome[l], { fw: 3, fh: 3, left: 1 }); def('farm_lantern', 'dusk', 6, post, { air: false });
  for (const v of ['a', 'b']) {
    const s = v === 'a' ? 11 : 47; for (const n of ['1', '2', '3']) def('farm_ash' + n + '_' + v, 'cinder', s + +n, ash[n]); def('farm_brushed_' + v, 'cinder', s, ash.brushed); for (const n of ['2', '3']) def('farm_ash' + n + '_front_' + v, 'cinder', s, ash['front' + n]); def('farm_crack_' + v, 'sorn', s, crack);
    for (const [e, q] of [['w', 1], ['e', -1]]) { for (const n of ['1', '2', '3']) def('farm_vine' + n + e + '_' + v, 'vesper', s + +n, k => vine[n](k, q)); for (const n of ['2', '3']) def('farm_vine' + n + e + '_front_' + v, 'vesper', s, k => vine['front' + n](k, q)); }
  }
  for (const t of TOOLS) range(3, i => def('farm_' + t + '_' + (i + 1), 'mira', 9, k => icon(k, t, i + 1)));

  const picture = (id, scale) => B.picture(DEFS[id], scale), ICON = /^farm_(hoe|can|axe|pick)_/, own = { cinder: /^farm_(ash|brushed)/, sorn: /^farm_crack/, vesper: /^farm_vine/, selene: /^farm_dome/, dusk: /^farm_lantern/ };
  const parts = w => Object.keys(DEFS).filter(id => /^farm_(sprinkler|arm)/.test(id) || (own[w] && own[w].test(id))), icons = Object.keys(DEFS).filter(id => ICON.test(id));

  function kit(w, scale) {
    const p = {}; for (const id of parts(w)) if (!(p[id] = picture(id, scale))) return null;
    const ver = i => i * 2654435761 >>> 31 ? '_a' : '_b', put = (id, layer) => (g, x, y) => p[id][layer](g, x, y), f = {};
    f.bed = (g, n, x, y, i) => p['farm_' + n + ver(i)].draw(g, x, y); f.front = (g, n, x, y, i) => { if (FRONT.includes(n)) p['farm_' + n + '_front' + ver(i)].draw(g, x, y); };
    f.sprinkler = (g, x, y, t, on) => {
      p.farm_sprinkler.draw(g, x, y); const a = on ? t * 2.6 : 0.5, i = ((Math.floor(a / PI * ARMS + 0.5) % ARMS) + ARMS) % ARMS; p['farm_arm_' + i].draw(g, x, y); if (!on) return;
      const [hx, hy] = flat([0, HEAD + 0.05, MID]), cy = -T / 2, al = g.globalAlpha; g.fillStyle = '#d8f1ff';   // two jets, each drop leaving where the arm pointed then
      for (let j = 0; j < 44; j++) { const u = (t * 1.25 + j * 0.0227 * 2) % 1, s = j % 2 ? PI : 0, b = (t - u / 1.25) * 2.6 + s, R = T * (0.62 + 0.82 * ((j * 0.618) % 1)); g.globalAlpha = al * (0.95 - 0.45 * u); g.beginPath(); g.arc(x + cos(b) * R * u, y + hy + (cy + sin(b) * R - hy) * u - sin(u * PI) * 17, 1.7 - 0.5 * u, 0, 7); g.fill(); if (u > 0.93) { g.globalAlpha = al * 0.5; g.fillRect(x + cos(b) * R - 3, y + cy + sin(b) * R, 6, 1); } } g.globalAlpha = al;
    };
    if (w === 'selene') {
      const o = outline(), path = new Path2D(); o.forEach((q, i) => i ? path.lineTo(...q) : path.moveTo(...q)); path.closePath(); const top = min(...o.map(q => q[1])), mid = top / 2, shine = new Path2D(); for (const [a0, a1, e0, e1] of [[1.07, 1.2, 0.35, 0.95], [1.03, 1.055, 0.3, 0.8]]) { const E = range2(9, i => e0 + (e1 - e0) * i / 8), L = E.map(e => flat(shell(a0 * PI, e))).concat(E.reverse().map(e => flat(shell(a1 * PI, e)))); L.forEach((q, i) => i ? shine.lineTo(...q) : shine.moveTo(...q)); shine.closePath(); }
      f.dome = (g, l, x, y) => {
        if (l === 'front') { g.save(); g.translate(x, y); const r = g.createRadialGradient(-10, mid - 10, 30, 0, mid, 100); r.addColorStop(0, 'rgba(190,232,240,0)'); r.addColorStop(0.7, 'rgba(190,232,240,.09)'); r.addColorStop(1, 'rgba(214,244,250,.4)'); g.fillStyle = r; g.fill(path); g.fillStyle = 'rgba(255,255,255,.26)'; g.fill(shine); g.strokeStyle = 'rgba(235,252,255,.6)'; g.lineWidth = 1.2; g.stroke(path); g.restore(); }
        if (l === 'back') { g.save(); g.translate(x, y); g.fillStyle = 'rgba(150,205,215,.16)'; g.fill(path); g.restore(); } p['farm_dome_' + l].draw(g, x, y);
      };
      f.domeGlow = (g, x, y) => { for (const l of ['back', 'mid', 'front']) p['farm_dome_' + l].drawGlow(g, x, y); };
    }
    if (w === 'dusk') {
      f.lantern = put('farm_lantern', 'draw'); f.lanternGlow = put('farm_lantern', 'drawGlow'); const R = (PIECES.lantern.reach + 0.5) * T;
      const circle = (g, x, y, rgb, k) => { g.save(); g.translate(x, y - T / 2); const r = g.createRadialGradient(0, 0, 4, 0, 0, R); for (const [q, a] of [[0, 1], [0.45, 0.62], [0.8, 0.3], [0.93, 0.2], [1, 0]]) r.addColorStop(q, `rgba(${rgb},${a * k})`); g.fillStyle = r; g.beginPath(); g.arc(0, 0, R, 0, 7); g.fill(); g.restore(); };
      f.pool = (g, x, y) => circle(g, x, y, '255,196,110', 0.3); f.light = (g, x, y, night) => circle(g, x, y, '0,0,0', 0.9 * night);
    }
    return f;
  }

  // An icon fills a square of `size` px round cx, cy; gold pips at the foot count the level.
  function iconOf(tool, level, scale) {
    const p = picture('farm_' + tool + '_' + level, scale); if (!p) return null; const { w, h } = p.box;
    return { pic: p, draw(g, cx, cy, size) { const s = size * 0.86 / max(w, h), foot = cy + size * 0.42; g.drawImage(p.day, cx - w * s / 2, cy - size * 0.07 - h * s / 2, w * s, h * s); const r = size * 0.055; for (let i = 0; i < level; i++) { const x = cx + (i - (level - 1) / 2) * r * 3; g.beginPath(); g.arc(x, foot, r, 0, 7); g.fillStyle = '#ffd24a'; g.fill(); g.lineWidth = r * 0.5; g.strokeStyle = '#3a2408'; g.stroke(); } } };
  }
  return { PIECES, BEDS, FRONT, TOOLS, DEFS, parts, icons, picture, kit, icon: iconOf };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = FarmRig;
