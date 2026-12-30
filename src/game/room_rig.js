// room_rig.js — one-room interiors for the walkable worlds, drawn once into cached pictures.
//
// A room is plain data (RoomRig.ROOMS): a size in 48 px tiles, a door, furniture on tiles, wall
// pieces and rugs. A piece of furniture (RoomRig.PIECES) has a footprint, use tiles and a builder;
// it takes the materials of its world from BldgRig.WORLDS plus STYLE below, so any room can stand
// on any world. Everything is sculpted with the clay kit of char_rig.js and drawn by its renderer,
// shading and camera, so people, houses and rooms match and the page keeps one WebGL context.
// Barrels, crates, lanterns, windows, anvil, tools and vines are the buildings' own (BldgRig.parts), the
// rings on the home's shelf are the relics of LandmarkRig. Load it after those two and char_rig.js.
//
//   const plan = RoomRig.plan('guild');               // tiles only, no DOM: solid, uses, door, keeper
//   if (RoomRig.available()) {
//     RoomRig.prepareStep('guild', 'mira', scale, 6);  // a few ms per frame until it returns 0
//     const r = RoomRig.room('guild', 'mira', scale);  // scale = canvas px per world px (zoom * dpr)
//     r.draw(ctx, x, y, k);                          // floor and walls; x, y = top left of floor tile (0, 0)
//     for (const q of r.things) q.draw(ctx, x, y, t); // y-sort with the people by y + q.y; t: seconds, for the flames
//     r.drawNight(ctx, x, y, k, t);                  // last, by day too: firelight and lamplight over everyone, k = 0 day .. 1 night
//   }
//   RoomRig.found = ['mira', 'dusk'];                 // worlds whose relic stands on the ring shelf; may change at any time
//   RoomRig.forget();                                // on leaving: frees the pictures
//
// plan.solid(tx, ty), plan.uses = [{ x, y, act, name, thing }], plan.door = tile below the last row,
// plan.start = where the hero comes in, plan.keeper = { x, y } or null, in floor tiles; plan.stand =
// the keeper's foot point in px. The back wall rises plan.wall px above row 0.
//
// RoomRig.add(id, room) takes a room from another file, in the form of ROOMS below, with style: whose materials it wears
// and high: its back wall, in units. The wall is open behind its viewports: r.views = [{ x, y, w, h }], px from the
// floor's top left. Paint there before r.draw().
//
// A room with a `map` is a hall: hall_rig.js builds it, through the same calls. Its plan may have no door, and has a zoom.
const RoomRig = (() => {
  'use strict';
  const { sin, cos, abs, min, max, sqrt, hypot, PI, floor, ceil, round } = Math, TAU = PI * 2;
  const { clamp, lerp, ss, add, mul, cross, norm, qx, qy, qz, ell, box, tor, tube, lathe, uni, cut, gem, at, hex, mix, smax, sculptor, geometry, skinned, BODY_PITCH } = CharRig.clay;
  const B = BldgRig.parts, { M, range2: range } = B, TILE = BldgRig.TILE, UNIT = BldgRig.UNIT, CP = cos(BODY_PITCH), SP = sin(BODY_PITCH), DZ = TILE / UNIT / SP, HIGH = 1.62;   // DZ: depth of one floor tile, HIGH: back wall, in units
  const rand = (a, b = 0) => { const h = sin(a * 127.1 + b * 311.7) * 43758.5453; return h - floor(h); };
  const wave = (x, y) => { const i = floor(x), j = floor(y), u = ss(0, 1, x - i), v = ss(0, 1, y - j); return lerp(lerp(rand(i, j), rand(i + 1, j), u), lerp(rand(i, j + 1), rand(i + 1, j + 1), u), v); };
  const shade = (c, t) => t > 0 ? mix(c, [1, 0.97, 0.9], t) : mix(c, [0.1, 0.05, 0.08], -t);

  // ── materials ───────────────────────────────────────────────────────────
  // What a building does not say about its inside. floor: [kind, colour]; cloth: main and pale; wood: furniture; sky, land: the view.
  const STYLE = {
    mira: { wall: 'timber', floor: ['plank', 0xb9814e], cloth: [0xc4513b, 0xf6e4c2], cloth2: 0x4b8d90, sky: 0x9fd6f0, land: 0x86b957 },
    cinder: { wall: 'block', floor: ['slab', 0x6d6063], cloth: [0xb6432b, 0xf3b868], cloth2: 0x5b4a52, sky: 0xe98a55, land: 0x4a3a40, plant: 0 },
    sorn: { wall: 'adobe', floor: ['slab', 0xcf9560], cloth: [0x2f8d8c, 0xf6dc9c], cloth2: 0xc4562f, pane: 'arch', sky: 0xa6dcea, land: 0xe9bf78 },
    dusk: { wall: 'log', floor: ['plank', 0x82583a], cloth: [0x4a71a6, 0xeef3fa], cloth2: 0xc4564a, sky: 0xb9cdea, land: 0xe6eef8 },
    vesper: { wall: 'panel', floor: ['plank', 0xa8703f], cloth: [0xe0597c, 0xf6dfb0], cloth2: 0x3f9a6a, pane: 'round', sky: 0x9be0c2, land: 0x2f8450, plant: 2 },
    selene: { wall: 'panel', floor: ['slab', 0xc4c9c5], cloth: [0x6fb98a, 0xf7f4ea], cloth2: 0xf0944a, pane: 'round', sky: 0x232a48, land: 0xb9bcc4 },
    // aboard stations. base: the world whose materials it takes where it has none of its own
    krag: { base: 'cinder', wall: 'panel', floor: ['plate', 0x736a70], cloth: [0xa8452f, 0xe9cfa4], cloth2: 0x4a5a66, sky: 0x10131f, land: 0x86b957, plant: 0, panels: [0x7b6660, 0x6e5a55, 0x86716a].map(c => M(c, 'metal', { g: 0.4 })), accent: M(0xb95240, 'metal', { g: 0.5 }), crate: M(0x8a5a44, 'metal', { g: 0.4 }), top: M(0xc2a27c, 'metal', { g: 0.45 }) },
  };
  const FEEL = { clay: [0.3, 0.3], plaster: [0.05, 0.8], wood: [0.22, 0.6], stone: [0.15, 0.8], metal: [0.65, 0.1], rust: [0.4, 0.6], cloth: [0.02, 1], leaf: [0.35, 0.3], glow: [0.2, 0], glass: [0.8, 0] };   // gloss, grain
  const looks = {};
  function look(world) {
    if (looks[world]) return looks[world]; const S = STYLE[world], A = { ...BldgRig.WORLDS[S.base || world], ...S }, metal = A.crate.m === 'metal';
    return looks[world] = { ...A, world, wood: metal ? A.crate : A.trim.m === 'wood' ? A.trim : A.crate, top: S.top ? S.top : metal ? M(0xf4f2ea, 'metal', { g: 0.4 }) : M(tone(A.crate.c, 0.16), 'wood'), dark: metal ? A.accent : A.beam, steel: A.steel || M(0x9aa1a8, 'metal'), red: M(S.cloth[0], 'cloth'), pale: M(S.cloth[1], 'cloth'), other: M(S.cloth2, 'cloth'), flame: M(0xffa23a, 'glow', { glow: 0.95 }), ash: M(0x2c2527, 'stone'), wax: M(0xfff1c4, 'glow', { glow: 0.8 }), paper: M(0xf6ecd2, 'cloth'), bright: [0xd0563f, 0x4b8d90, 0xe0a33c, 0x6d8f4c, 0x7d6aa8, 0xeadfc6] };
  }
  const tone = (c, t) => { const v = shade(hex(c), t).map(q => clamp(round(q * 255), 0, 255)); return v[0] << 16 | v[1] << 8 | v[2]; };

  const grained = (u, v) => { const q = wave(u * 2.6, v * 24); return (q - 0.55) * 0.3 - (q < 0.2 ? 0.1 : 0); }, foot = (c, y) => mix([0.1, 0.05, 0.08], c, 0.66 + 0.34 * ss(-0.06, 0.16, y));

  // ── the bench: parts of a piece. x is centred, y up, z = 0 is the front of the footprint and runs back to negative ──
  function bench(W, seed = 1) {
    const parts = []; let n = seed * 17;
    const cyl = (r, h, k = 0.014) => ({ b: [-r, 0, -r, r, h, r], f: (x, y, z) => smax(hypot(x, z) - r, abs(y - h / 2) - h / 2, k) });
    // Colour with life in it: wood grain along the longest side, mottled stone, a darker foot.
    function put(s, m, o = {}) {
      if (typeof m === 'number') m = M(m); const kind = m.m || 'clay', [g, grain] = FEEL[kind] || FEEL.clay, C = hex(m.c), id = n++, b = s.b, d = [b[3] - b[0], b[4] - b[1], b[5] - b[2]], ax = o.ax === undefined ? d.indexOf(max(...d)) : o.ax, j = (rand(id) - 0.5) * (o.j === undefined ? 0.09 : o.j);
      const c = o.c || (kind === 'wood' ? (x, y, z) => { const p = [x, y, z]; return shade(C, j + grained(p[ax] + id * 3.5, p[(ax + 1) % 3] + p[(ax + 2) % 3] * 0.8 + id * 0.21)); } : kind === 'stone' ? (x, y, z) => shade(C, j + (wave(x * 9 + id, y * 9 + z * 7) - 0.5) * 0.2) : () => j ? shade(C, j * 0.6) : C);
      parts.push({ s, b: 0, g: m.g === undefined ? g : m.g, grain, glow: m.glow, ao: 0.2, cell: o.cell || clamp(min(...d) * 0.36, 0.013, 0.034), ghost: o.ghost, c: m.glow || o.air ? c : (x, y, z) => foot(c(x, y, z), y) });
    }
    const box_ = (x, y, z, w, h, d, m, o = {}) => put(at(box(w / 2, h / 2, d / 2, min(o.r || 0.022, w * 0.45, h * 0.45, d * 0.45)), [x, y + h / 2, z - d / 2], o.q), m, o);   // y = foot, z = front face
    const can = (x, y, z, r, h, m, o = {}) => put(at(cyl(r, h, o.k), [x, y, z], o.q), m, o), ball = (x, y, z, r, m, o = {}) => put(at(Array.isArray(r) ? ell(...r) : ell(r, r, r), [x, y, z], o.q), m, o);
    const rod = (pts, r, m, o) => put(tube(pts.map(p => [p[0], p[1], p[2], p[3] || r])), m, { cell: clamp(r * 0.8, 0.008, 0.026), ...o }), turn = (x, y, z, pts, m, o) => put(at(lathe(pts.map(p => [p[1], p[0], p[0]]), 0.01), [x, y, z]), m, o);
    const shared = [], from = (fn, V = W) => { const q = B.kit(n++); fn(q, V); shared.push(q); };   // a part the buildings have too
    return { W, parts, shared, from, put, box: box_, can, ball, rod, turn, cyl, lamps: [], slots: [], flames: [], view: [] };
  }
  // Add the shared parts to a sculpted mesh: long faces are halved until this kit's grain fits on them.
  function weld(d, list) {
    if (!list.length) return d; const out = {}; for (const a in d) out[a] = Array.from(d[a]);
    for (const { pos: P, nrm: N, col: C, mat: T, loc: L, idx } of list) {
      const base = out.pos.length / 3, mids = {}, far = (a, b) => hypot(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2]), mid = (a, b) => { const k = min(a, b) + '_' + max(a, b); if (mids[k]) return mids[k]; for (const [A, w] of [[P, 3], [N, 3], [C, 4], [T, 4], [L, 3]]) for (let i = 0; i < w; i++) A.push((A[a * w + i] + A[b * w + i]) / 2); return mids[k] = P.length / 3 - 1; };
      const tri = (a, b, c) => { const l = [far(a, b), far(b, c), far(c, a)], m = l.indexOf(max(...l)); if (l[m] < 0.045) return out.idx.push(base + a, base + b, base + c); const [p, q, r] = [[a, b, c], [b, c, a], [c, a, b]][m], e = mid(p, q); tri(p, e, r); tri(e, q, r); }; for (let i = 0; i < idx.length; i += 3) tri(idx[i], idx[i + 1], idx[i + 2]);
      for (let i = 0; i < P.length / 3; i++) { const j = i * 4, wood = T[j + 1] === 32, glow = T[j + 3], c = [C[j] / 255, C[j + 1] / 255, C[j + 2] / 255], v = glow ? c : foot(shade(c, (wood ? grained(L[i * 3], L[i * 3 + 1] + L[i * 3 + 2] * 0.8) : 0) + (C[j + 3] / 255) ** 2 * 0.12), P[i * 3 + 1]); out.pos.push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); for (let q = 0; q < 3; q++) out.nrm.push(round(N[i * 3 + q] * 127)); out.col.push(v[0] * 255, v[1] * 255, v[2] * 255, 232); out.mat.push(T[j], 0, wood ? 153 : 60, glow); out.si.push(0, 0, 0, 0); out.sw.push(255, 0, 0, 0); }
    }
    return { pos: new Float32Array(out.pos), nrm: new Int8Array(out.nrm), col: new Uint8ClampedArray(out.col), mat: new Uint8Array(out.mat), si: new Uint8Array(out.si), sw: new Uint8Array(out.sw), idx: new Uint32Array(out.idx) };
  }

  // ── small things that stand on furniture ────────────────────────────────
  const mug = (k, x, y, z, m) => { k.can(x, y, z, 0.034, 0.075, m || k.W.pale); k.put(at(tor(0.022, 0.008), [x + 0.038, y + 0.038, z]), m || k.W.pale, { cell: 0.009 }); };
  const bottle = (k, x, y, z, c, h = 0.2, w = 1) => k.turn(x, y, z, [[0.036 * w, 0], [0.042 * w, h * 0.12], [0.04 * w, h * 0.55], [0.016, h * 0.76], [0.016, h]], M(c, 'glass', { g: 0.85 }), { cell: 0.012 });
  const books = (k, x0, x1, y, z, h = 0.17) => { let x = x0, i = 0; while (x < x1 - 0.03) { const w = 0.03 + rand(x * 31, y * 7) * 0.022; k.box(x + w / 2, y, z, w * 0.94, h * (0.8 + rand(i, x) * 0.25), 0.12, k.W.bright[floor(rand(x * 17, y + i) * 6)], { r: 0.008, cell: 0.014 }); x += w; i++; } };
  const lamp = (k, x, y, z, r = 1, arm = 0) => { k.from((q, W) => B.lantern(q, W, [x, y + 0.176, z], { arm })); k.lamps.push([x, y + 0.09, z, r]); };   // the lantern of the houses, standing on y
  const candle = (k, x, y, z) => { k.can(x, y, z, 0.042, 0.014, k.W.brass); k.can(x, y + 0.01, z, 0.018, 0.075, k.W.wax); k.ball(x, y + 0.105, z, [0.011, 0.022, 0.011], k.W.flame); k.lamps.push([x, y + 0.1, z, 0.75]); };
  const pot = (k, x, y, z, s = 1) => {
    const W = k.W; k.turn(x, y, z, [[0.075 * s, 0], [0.1 * s, 0.09 * s], [0.115 * s, 0.17 * s], [0.12 * s, 0.19 * s]], M(W.cloth2, 'clay'), { cell: 0.018 }); k.can(x, y + 0.17 * s, z, 0.1 * s, 0.025 * s, M(0x4a3226, 'stone'));
    if (W.plant === 0) return range(5, i => k.put(at(gem(0.026 * s, 0.12 * s), [x + (i - 2) * 0.035 * s, y + (0.27 - abs(i - 2) * 0.03) * s, z + 0.02 * (i % 2)], qz((2 - i) * 0.25)), M(0xff7a3a, 'glow', { glow: 0.55 }), { cell: 0.012 }));   // nothing green lives here
    range(9, i => { const a = i * 2.4, r = (0.09 + rand(i, 3) * 0.06) * s, h = (0.3 + 0.22 * rand(i, 5)) * s; k.put(tube([[x, y + 0.18 * s, z, 0.012 * s], [x + cos(a) * r * 0.6, y + h * 0.85, z + sin(a) * r * 0.6, 0.034 * s], [x + cos(a) * r * 1.5, y + h, z + sin(a) * r * 1.5, 0.01 * s]]), M(tone(W.leaf.c, rand(i) * 0.3 - 0.1), 'leaf'), { cell: 0.016 }); });
  };
  const stool = (k, x, z, h = 0.25) => { for (const [a, b] of [[-1, 0.6], [1, 0.6], [-1, -0.8], [1, -0.8]]) k.rod([[x + a * 0.085, 0, z + b * 0.085], [x + a * 0.06, h, z + b * 0.06]], 0.018, k.W.dark); k.can(x, h - 0.01, z, 0.125, 0.05, k.W.top); k.can(x, h + 0.035, z, 0.108, 0.025, k.W.red, { k: 0.02 }); };
  const crate = (k, x, z, s, m, y = 0) => k.from((q, W) => B.crate(q, W, [x, z - s / 2], s, { y, ry: q.jit(0.1) }), { ...k.W, crate: m || k.W.crate });
  const barrel = (k, x, z, s = 1, o = {}) => k.from((q, W) => B.barrel(q, W, [x, z], s * 1.12, { top: o.water && ((q, h, r) => q.lathe(M(0x4fb2cf, 'glass'), [0, h - 0.02, 0], [[r * 0.8, 0], [0, 0.003]])) }));
  const goods = (k, x, y, z, i) => { const W = k.W, c = W.bright[i % 6]; [() => k.ball(x, y + 0.055, z, [0.06, 0.055, 0.055], M(0xd9b27a, 'cloth')), () => k.can(x, y, z, 0.045, 0.1, c), () => bottle(k, x, y, z, c, 0.17), () => k.box(x, y, z + 0.05, 0.11, 0.08, 0.1, c), () => { for (const u of [-1, 1]) k.ball(x + u * 0.03, y + 0.034, z, 0.034, 0xe2703a); k.ball(x, y + 0.08, z, 0.034, 0xe58a3c); }, () => k.put(at(gem(0.032, 0.06), [x, y + 0.06, z]), M(0x7fe0d8, 'glow', { glow: 0.35, g: 0.9 }), { cell: 0.012 })][i % 6](); };

  // ── furniture. size: footprint in tiles; back: stands against the wall behind it;
  // use: [[tile x, tile y, act]] from the footprint's top left tile; make(kit, options) ──
  const PIECES = {
    bed: { name: 'Bed', size: [1, 2], back: 1, use: [[1, 1, 'rest'], [-1, 1, 'rest']], make: k => bed(k, 0.64) },
    bigbed: { name: 'Bed', size: [2, 2], back: 1, use: [[2, 1, 'rest'], [-1, 1, 'rest']], make: k => bed(k, 1.14, 1) },
    hearth: { name: 'Hearth', size: [2, 1], back: 1, use: [[0, 1, 'cook'], [1, 1, 'cook']], make: (k, o) => hearth(k, o) },
    chest: { name: 'Chest', size: [1, 1], back: 1, use: [[0, 1, 'store']], make: k => chest(k, 0.56, 0.3) },
    bigchest: { name: 'Big chest', size: [2, 1], back: 1, use: [[0, 1, 'store'], [1, 1, 'store']], make: k => chest(k, 1.06, 0.4) },
    table: { name: 'Table', size: [2, 1], make: (k, o) => {
      const W = k.W, h = 0.38; for (const x of [-0.5, 0.5]) for (const z of [-0.12, -0.72]) k.rod([[x, 0, z], [x * 0.96, h, z]], 0.04, W.dark); k.box(0, h - 0.08, -0.1, 1.04, 0.07, 0.62, W.dark); range(4, i => k.box(0, h, -0.02 - i * 0.2, 1.26, 0.05, 0.194, W.top, { r: 0.018 }));
      k.box(0, h + 0.044, -0.0, 0.4, 0.014, 0.82, W.red, { r: 0.007, cell: 0.02, c: (x, y, z) => hex(abs(abs(x) - 0.15) < 0.018 ? W.cloth[1] : W.cloth[0]) }); k.turn(0, h + 0.055, -0.42, [[0.05, 0], [0.12, 0.05], [0.13, 0.075]], W.pale, { cell: 0.016 }); range(4, i => k.ball(cos(i * 1.7) * 0.055, h + 0.13, -0.42 + sin(i * 1.7) * 0.05, 0.043, [0xd64a34, 0xe58a3c, 0xd64a34, 0x9cb84a][i])); mug(k, -0.36, h + 0.05, -0.28); if (o.rich) { mug(k, 0.4, h + 0.05, -0.5); k.turn(0.3, h + 0.05, -0.22, [[0.05, 0], [0.085, 0.012]], W.pale, { cell: 0.014 }); k.ball(0.3, h + 0.085, -0.22, [0.055, 0.035, 0.045], 0xc98a4a); } candle(k, -0.3, h + 0.05, -0.58);
    } },
    stool: { name: 'Stool', size: [1, 1], make: k => stool(k, 0, -0.5) },
    chair: { name: 'Armchair', size: [1, 1], use: [[0, 1, 'sit']], make: k => { const W = k.W; k.box(0, 0.05, -0.12, 0.6, 0.2, 0.62, W.other, { r: 0.07 }); k.box(0, 0.2, -0.56, 0.6, 0.46, 0.2, W.other, { r: 0.09 }); for (const u of [-1, 1]) { k.box(u * 0.27, 0.06, -0.1, 0.15, 0.33, 0.62, W.other, { r: 0.07 }); k.can(u * 0.24, 0, -0.18, 0.028, 0.08, W.dark); } k.box(0, 0.22, -0.13, 0.38, 0.09, 0.46, W.pale, { r: 0.04 }); k.box(0.02, 0.29, -0.42, 0.26, 0.22, 0.09, W.red, { r: 0.045, q: qz(0.12) }); } },
    rings: { name: 'Ring shelf', size: [2, 1], use: [[0, 1, 'rings'], [1, 1, 'rings']], make: k => {
      const W = k.W, h = 0.5; k.box(0, 0.04, -0.33, 1.26, h - 0.04, 0.05, M(tone(W.wood.c, -0.35), W.wood.m)); for (const x of [-0.62, 0, 0.62]) k.box(x, 0, -0.06, 0.07, h, 0.34, W.wood); for (const y of [0.05, 0.3]) k.box(0, y, -0.07, 1.24, 0.045, 0.32, W.wood); k.box(0, h - 0.01, -0.03, 1.36, 0.06, 0.4, W.top);
      books(k, -0.56, -0.1, 0.345, -0.12, 0.15); books(k, 0.06, 0.3, 0.345, -0.12, 0.15); goods(k, 0.45, 0.345, -0.18, 5); goods(k, -0.4, 0.095, -0.16, 0); goods(k, -0.2, 0.095, -0.16, 1); goods(k, 0.2, 0.095, -0.16, 3); goods(k, 0.42, 0.095, -0.16, 9);
      k.box(0, h + 0.045, -0.24, 1.16, 0.27, 0.17, W.wood); range(6, i => { const p = [(i % 3 - 1) * 0.42 + (i > 2 ? 0.06 : -0.06), i > 2 ? h + 0.045 : h + 0.31, i > 2 ? -0.12 : -0.32]; k.can(...p, 0.09, 0.02, W.brass); k.slots.push([p[0], p[1] + 0.015, p[2]]); });   // two steps of three, one place for each world
    } },
    bookcase: { name: 'Bookcase', size: [2, 1], back: 1, use: [[0, 1, 'read'], [1, 1, 'read']], make: (k, o) => shelves(k, 1.24, 1.18, o, (x0, x1, y, z, i) => books(k, x0 + 0.02, x1 - 0.04 - (i % 3) * 0.08, y, z)) },
    wares: { name: 'Shelf of wares', size: [2, 1], back: 1, make: (k, o) => shelves(k, 1.24, 1.18, o, (x0, x1, y, z, i) => range(4, q => goods(k, lerp(x0, x1, (q + 0.6) / 4.2), y, z - 0.07, i * 2 + q * 5))) },
    bottles: { name: 'Back bar', size: [3, 1], back: 1, make: (k, o) => shelves(k, 1.9, 1.18, o, (x0, x1, y, z, i) => range(o.squat ? 5 : 6, q => rand(q, i + (o.squat || 0)) < 0.78 ? bottle(k, lerp(x0, x1, (q + 0.6) / (o.squat ? 5.2 : 6.2)), y, z - 0.07, [0x4e8f5c, 0xc8843a, 0x7a3a44, 0x5f9fb4, 0xd9b04a, 0x8a5aa0][(q * 5 + i * 2 + (o.squat || 0)) % 6], (o.squat ? 0.13 : 0.17) + rand(i, q) * 0.06, o.squat ? 1.4 : 1) : mug(k, lerp(x0, x1, (q + 0.6) / 6.2), y, z - 0.07))) },
    stove: { name: 'Stove', size: [1, 1], back: 1, use: [[0, 1, 'cook']], make: k => { const W = k.W, m = M(0x3d3c42, 'metal', { g: 0.5 }); for (const u of [-1, 1]) k.can(u * 0.2, 0, -0.1, 0.03, 0.1, W.brass); k.box(0, 0.08, -0.02, 0.56, 0.42, 0.5, m, { r: 0.05 }); k.box(0, 0.49, 0, 0.62, 0.05, 0.56, m); k.box(0, 0.16, 0.012, 0.3, 0.2, 0.05, W.brass, { r: 0.03 }); k.box(0, 0.19, 0.026, 0.22, 0.13, 0.04, W.flame); k.rod([[0.12, 0.5, -0.42], [0.12, HIGH + 0.02, -0.42]], 0.065, m); k.turn(-0.1, 0.53, -0.26, [[0.1, 0], [0.12, 0.05], [0.115, 0.13]], W.other, { cell: 0.018 }); k.can(-0.1, 0.65, -0.26, 0.118, 0.02, W.steel); k.ball(-0.1, 0.685, -0.26, 0.02, W.brass); k.lamps.push([0, 0.25, 0.1, 1]); } },
    washstand: { name: 'Washstand', size: [1, 1], back: 1, make: k => { const W = k.W; for (const u of [-1, 1]) k.box(u * 0.24, 0, -0.06, 0.06, 0.44, 0.38, W.wood); k.box(0, 0.14, -0.08, 0.5, 0.04, 0.32, W.wood); k.box(0, 0.42, -0.03, 0.6, 0.05, 0.44, W.top); k.turn(-0.04, 0.46, -0.24, [[0.07, 0], [0.15, 0.06], [0.165, 0.09]], W.pale, { cell: 0.018 }); k.can(-0.04, 0.525, -0.24, 0.135, 0.016, M(0x6cc3da, 'glass')); k.box(0, 0.2, -0.1, 0.32, 0.09, 0.22, W.red, { r: 0.04 }); k.put(at(ell(0.17, 0.21, 0.03), [0, 0.92, -0.42]), W.brass); k.put(at(ell(0.14, 0.18, 0.03), [0, 0.92, -0.405]), M(0xbfe3ec, 'glass'), { ghost: 1 }); } },
    clock: { name: 'Clock', size: [1, 1], back: 1, make: k => { const W = k.W; k.box(0, 0, -0.05, 0.42, 0.14, 0.3, W.wood); k.box(0, 0.12, -0.08, 0.32, 0.72, 0.24, W.wood); k.box(0, 0.2, -0.068, 0.2, 0.52, 0.02, M(0x3a2620, 'wood')); k.box(0, 0.82, -0.04, 0.44, 0.38, 0.3, W.wood, { r: 0.04 }); k.put(at(k.cyl(0.145, 0.03), [0, 1.01, -0.05], qx(PI / 2)), W.pale); for (const [a, l] of [[0.5, 0.1], [2.2, 0.07]]) k.rod([[0, 1.01, -0.012], [sin(a) * l, 1.01 + cos(a) * l, -0.012]], 0.009, 0x3a2620, { cell: 0.01 }); k.rod([[0, 0.66, -0.055], [0.03, 0.36, -0.055]], 0.01, W.brass); k.ball(0.03, 0.34, -0.055, 0.045, W.brass); } },
    plant: { name: 'Plant', size: [1, 1], make: k => pot(k, 0, 0, -0.42, 1.55) },
    lampstand: { name: 'Lamp', size: [1, 1], make: k => { k.can(0, 0, -0.5, 0.14, 0.04, k.W.iron); k.rod([[0, 0.03, -0.5], [0, 0.86, -0.5]], 0.022, k.W.iron); lamp(k, 0, 0.86, -0.5, 1.25); } },
    crates: { name: 'Crates', size: [2, 1], back: 1, make: k => { crate(k, -0.36, -0.06, 0.46); crate(k, 0.24, -0.02, 0.42); crate(k, -0.16, -0.16, 0.36, k.W.wood, 0.47); k.put(at(ell(0.17, 0.19, 0.15), [0.52, 0.17, -0.02]), M(0xd2b07c, 'cloth')); k.can(0.52, 0.33, -0.02, 0.05, 0.05, k.W.rope); } },
    sacks: { name: 'Sacks', size: [1, 1], back: 1, make: k => { for (const [x, z, s] of [[-0.14, -0.26, 1], [0.15, -0.3, 1.05], [0.02, -0.1, 0.9]]) { k.put(at(uni(0.06, ell(0.17 * s, 0.16 * s, 0.14 * s), at(ell(0.1 * s, 0.12 * s, 0.09 * s), [0, 0.12 * s, 0])), [x, 0.16 * s, z]), M(0xd2b07c, 'cloth')); k.put(at(tor(0.055 * s, 0.014), [x, 0.35 * s, z], qx(PI / 2)), k.W.red); } } },
    barrel: { name: 'Barrel', size: [1, 1], back: 1, make: k => barrel(k, 0, -0.24, 1.15) },
    kegs: { name: 'Kegs', size: [2, 1], back: 1, make: k => { const W = k.W; k.box(0, 0, -0.1, 1.2, 0.12, 0.34, W.dark); const keg = (x, y) => { k.from((q, V) => q.at([x, y, -0.43], () => B.barrel(q, V, [0, 0], 1.18), [PI / 2, 0, 0])); k.box(x, y - 0.1, 0.02, 0.03, 0.05, 0.08, W.brass); k.box(x, y - 0.06, 0.02, 0.07, 0.02, 0.025, W.brass); }; keg(-0.31, 0.3); keg(0.31, 0.3); keg(0, 0.63); } },
    round: { name: 'Round table', size: [1, 1], make: k => { const W = k.W; k.can(0, 0, -0.45, 0.17, 0.04, W.dark); k.rod([[0, 0.02, -0.45], [0, 0.38, -0.45]], 0.045, W.dark); k.put(at(k.cyl(0.345, 0.05), [0, 0.37, -0.45]), W.top, { ax: 0 }); mug(k, -0.15, 0.42, -0.34); mug(k, 0.14, 0.42, -0.5, W.other); candle(k, 0, 0.42, -0.42); } },
    counter: { name: 'Counter', size: [3, 1], keeper: [1, -1], use: [[0, 1, 'talk'], [1, 1, 'talk'], [2, 1, 'talk']], make: (k, o) => counter(k, o) },
    bench: { name: 'Bench', size: [2, 1], use: [[0, 1, 'sit'], [1, 1, 'sit']], make: k => { const W = k.W; for (const x of [-0.5, 0.5]) k.box(x, 0, -0.32, 0.08, 0.22, 0.34, W.dark); range(2, i => k.box(0, 0.21, -0.28 - i * 0.2, 1.22, 0.045, 0.19, W.top)); k.box(-0.28, 0.25, -0.29, 0.34, 0.05, 0.36, W.red, { r: 0.025 }); k.box(0.28, 0.25, -0.29, 0.34, 0.05, 0.36, W.red, { r: 0.025 }); } },
    maptable: { name: 'Town plan', size: [2, 1], use: [[0, 1, 'plan'], [1, 1, 'plan']], make: k => {
      const W = k.W, h = 0.36, L = hex(W.land), P = hex(0xd9c69a); for (const x of [-0.5, 0.5]) k.box(x, 0, -0.1, 0.1, h, 0.66, W.dark); k.box(0, h - 0.02, 0, 1.3, 0.09, 0.86, W.wood); k.box(0, h + 0.05, -0.06, 1.16, 0.03, 0.74, M(W.land, 'cloth'), { r: 0.012, c: (x, y, z) => abs(z + 0.42 + sin(x * 5) * 0.07) < 0.04 || abs(x - 0.12) < 0.035 ? P : shade(L, (wave(x * 9, z * 9) - 0.5) * 0.25) });
      for (const [x, z, c] of [[-0.42, -0.58, 0], [-0.2, -0.62, 1], [0.32, -0.6, 2], [-0.38, -0.2, 3], [0.36, -0.2, 0], [-0.12, -0.18, 2]]) { k.box(x, h + 0.075, z + 0.05, 0.12, 0.07, 0.11, W.pale, { r: 0.01 }); k.put({ b: [x - 0.08, h + 0.14, z - 0.08, x + 0.08, h + 0.22, z + 0.07], f: (a, y, b) => max(smax(abs(a - x) * 0.75 + (y - h - 0.145) * 0.66 - 0.05, h + 0.142 - y, 0.006), abs(b - z + 0.005) - 0.07) }, W.bright[c], { cell: 0.012 }); } range(5, i => k.ball([0.52, 0.2, -0.52, 0.5, 0.02][i], h + 0.12, [-0.45, -0.3, -0.4, -0.7, -0.68][i], 0.042, M(tone(W.leaf.c, 0.05), 'leaf')));
    } },
    forge: { name: 'Forge', size: [2, 1], back: 1, use: [[0, 1, 'smelt'], [1, 1, 'smelt']], make: k => hearth(k, { forge: 1 }) },
    anvil: { name: 'Anvil', size: [1, 1], use: [[0, 1, 'forge'], [1, 0, 'forge'], [-1, 0, 'forge']], make: k => { const z = -0.42; k.from((q, V) => B.prop(q, V, 'anvil', 0, z, 0.9)); k.box(0.06, 0.423, z + 0.03, 0.18, 0.025, 0.05, M(0xff6a24, 'glow', { glow: 0.95 }), { q: qy(0.3) }); k.lamps.push([0.06, 0.44, z, 0.35]); } },
    quench: { name: 'Quench barrel', size: [1, 1], make: k => { barrel(k, 0, -0.45, 1.2, { water: 1 }); k.rod([[0.06, 0.4, -0.45], [0.16, 0.78, -0.55]], 0.016, k.W.iron); k.rod([[0.02, 0.4, -0.47], [0.2, 0.75, -0.6]], 0.016, k.W.iron); } },
    coal: { name: 'Coal box', size: [1, 1], back: 1, make: k => { const W = k.W; k.box(0, 0, -0.03, 0.6, 0.24, 0.05, W.wood); k.box(0, 0, -0.42, 0.6, 0.3, 0.05, W.wood); for (const u of [-1, 1]) k.box(u * 0.28, 0, -0.03, 0.05, 0.27, 0.42, W.wood); k.from((q, V) => q.at([0, 0.17, 0], () => B.prop(q, V, 'pile', 0, -0.22, 0.24, 'coal')), { ...W, coal: M(0x2b282d, 'stone', { g: 0.55 }) }); } },
    bars: { name: 'Metal bars', size: [1, 1], back: 1, make: k => { range(3, j => range(3 - j, i => { const c = [0xd98a4a, 0xb9bec6, 0xe0b24a][j]; k.put(at(box(0.1, 0.045, 0.16, 0.02), [(i - (2 - j) / 2) * 0.23, 0.05 + j * 0.092, -0.24]), M(c, 'metal')); })); } },
    wall: { name: 'Inner wall', size: [1, 3], make: k => { const W = k.W, d = 3 * DZ - 0.06, post = W.accent ? W.steel : W.dark; k.box(0, 0, -0.05, 0.27, HIGH - 0.03, d - 0.05, M(faceOf(W), 'plaster')); k.box(0, HIGH - 0.05, 0, 0.33, 0.07, d, post); k.box(0, 0, 0, 0.33, HIGH, 0.12, post, { r: 0.03 }); lamp(k, 0, 0.98, 0.15, 1.1, 0.15); } },
  };
  function bed(k, w, rich) {
    const W = k.W, L = 1.85, c = W.cloth.map(hex), t = 0.052; for (const u of [-1, 1]) { k.box(u * (w / 2 - 0.015), 0, -L + 0.08, 0.075, 0.74, 0.08, W.wood); k.box(u * (w / 2 - 0.015), 0, 0, 0.075, 0.38, 0.08, W.wood); k.ball(u * (w / 2 - 0.015), 0.76, -L + 0.04, t, W.wood); k.ball(u * (w / 2 - 0.015), 0.4, -0.04, t, W.wood); k.box(u * (w / 2 - 0.02), 0.1, -0.04, 0.05, 0.12, L - 0.1, W.wood); }
    k.box(0, 0.12, -L + 0.07, w, 0.54, 0.05, W.wood, { ax: 0 }); k.box(0, 0.08, -0.015, w, 0.22, 0.05, W.wood); k.box(0, 0.12, -0.07, w - 0.06, 0.16, L - 0.13, W.pale, { r: 0.05 });
    k.box(0, 0.17, -0.06, w + 0.01, 0.17, L * 0.63, W.red, { r: 0.07, cell: 0.026, c: (x, y, z) => { const u = abs(((x / 0.16 + 60) % 1) - 0.5) * 2, v = abs(((z / 0.3 + 60) % 1) - 0.5) * 2, e = z < -L * 0.6 + 0.08; return e ? c[1] : shade(mix(c[0], c[1], u > 0.86 || v > 0.9 ? 0.4 : 0), (wave(x * 8, z * 5) - 0.5) * 0.08); } });
    for (const x of rich ? [-0.27, 0.27] : [0]) k.box(x, 0.25, -L * 0.66, 0.44, 0.13, 0.42, W.pale, { r: 0.062 }); if (rich) k.box(0, 0.33, -L * 0.62, 0.3, 0.12, 0.2, W.other, { r: 0.055 });
  }
  function hearth(k, o = {}) {
    const W = k.W, w = 1.2, st = W.blocks2 ? W.blocks2[0] : W.stone, S = i => M(tone(st.c, (rand(i, 7) - 0.5) * 0.24), 'stone'), H = 0.72; k.box(0, 0, -0.18, w - 0.08, HIGH + 0.04, 0.2, M(tone(st.c, -0.12), 'stone'), { r: 0.03 });
    range(5, r => { const y = r * H / 5; for (const u of [-1, 1]) range(2, i => { const q = (r + i) % 2 ? 0.2 : 0.13, x = i ? 0.33 + (0.33 - q) / 2 : 0.27 + 0.33 - ((r + i + 1) % 2 ? 0.2 : 0.13) / 2; k.box(u * x, y, 0.0, (i ? 0.33 - q : 0.33 - 0.0 - (0.33 - ((r + i + 1) % 2 ? 0.2 : 0.13))) * 0.96, H / 5 * 0.95, 0.24, S(r * 9 + i + u), { r: 0.03 }); }); });
    k.box(0, H - 0.17, 0.0, 0.62, 0.18, 0.24, S(77), { r: 0.04 }); k.box(0, 0, 0.0, 0.6, 0.6, 0.02, M(0x241a1c, 'stone'), { ax: 0 }); k.box(0, 0, 0.12, w + 0.12, 0.06, 0.4, S(80), { r: 0.025 }); k.box(0, H, 0.06, w + 0.16, 0.075, 0.34, o.forge ? W.steel : W.top);
    range(9, r => range(4, i => { const cw = (w - 0.16) / 4, x = (i - 1.5) * cw + (r % 2 ? cw * 0.25 : -cw * 0.25); if (abs(x) < w / 2 - 0.12) k.box(x, H + 0.08 + r * 0.093, -0.15, cw * 0.95, 0.088, 0.06, S(100 + r * 5 + i), { r: 0.022 }); }));
    range(3, i => k.rod([[-0.17 + i * 0.05, 0.1 + i * 0.045, 0.06], [0.17 - i * 0.05, 0.1 + (2 - i) * 0.02, 0.05]], 0.032, M(0x6b4029, 'wood'))); range(7, i => k.ball((rand(i) - 0.5) * 0.38, 0.09, 0.06 + rand(i, 2) * 0.05, 0.034, M(0xff5a1e, 'glow', { glow: 0.9 })));
    k.flames.push([-0.1, 0.27, 0.05, '#ff8a2c'], [0.12, 0.25, 0.048, '#ff8a2c'], [0.02, 0.37, 0.062, '#ffac3a'], [0.01, 0.23, 0.036, '#ffe88c']); k.lamps.push([0, 0.3, 0.3, 2.1]);
    if (o.forge) { k.put({ b: [-0.5, H + 0.05, -0.2, 0.5, H + 0.5, 0.16], f: (x, y, z) => { const t = (y - H - 0.05) / 0.45; return smax(max(abs(x) - lerp(0.46, 0.2, t), abs(z + 0.05) - lerp(0.18, 0.1, t)) * 0.85, abs(y - H - 0.27) - 0.21, 0.02); } }, W.steel, { ax: 1, cell: 0.026 }); k.box(0, H + 0.05, 0.14, 0.98, 0.05, 0.36, W.brass); }
    else { candle(k, -0.45, H + 0.07, -0.02); k.turn(0.42, H + 0.07, -0.05, [[0.04, 0], [0.065, 0.06], [0.03, 0.13], [0.04, 0.15]], W.other, { cell: 0.015 }); if (o.rich) k.from((q, V) => B.prop(q, V, 'wreath', 0, H + 0.42, -0.09, 0.19), { ...W, fir: M(0x5f8f4a, 'leaf') }); }
  }
  function chest(k, w, h) {
    const W = k.W, d = 0.42, m = W.wood; k.box(0, 0.02, -0.03, w, h, d, m); const r = d / 2; k.put(at({ b: [-w / 2, 0, -r, w / 2, r * 0.72, r], f: (x, y, z) => smax(smax((hypot(y / 0.72, z) - r) * 0.8, -y, 0.012), abs(x) - w / 2, 0.02) }, [0, h + 0.03, -0.03 - r]), m, { ax: 0, cell: 0.02 }); k.box(0, h - 0.0, -0.015, w + 0.02, 0.035, d + 0.03, W.brass, { r: 0.012 });
    for (const x of w > 0.8 ? [-w / 2 + 0.05, -w / 6, w / 6, w / 2 - 0.05] : [-w / 2 + 0.05, w / 2 - 0.05]) { k.box(x, 0.0, -0.012, 0.065, h, 0.03, W.brass, { r: 0.012 }); k.put(at({ b: [-0.034, 0, -r - 0.016, 0.034, r * 0.8, r + 0.016], f: (a, y, z) => smax(smax((hypot(y / 0.76, z) - r - 0.014) * 0.8, -y, 0.01), abs(a) - 0.034, 0.01) }, [x, h + 0.03, -0.03 - r]), W.brass, { cell: 0.013 }); } k.box(0, h - 0.055, 0.012, 0.11, 0.12, 0.04, W.brass, { r: 0.02 }); k.ball(0, h, 0.012, 0.016, 0x3a2620);
  }
  function shelves(k, w, h, o, fill) {
    if (o.lamp) lamp(k, o.lamp * w * 0.3, h + 0.05, -0.12, 1.15); const W = k.W, d = 0.3, n = 3, y0 = 0.1, st = (h - y0) / n; k.box(0, 0.02, -d + 0.02, w - 0.04, h - 0.02, 0.05, M(tone(W.wood.c, -0.38), W.wood.m), { ax: 0 }); const cols = w > 1.5 ? 3 : 2; range(cols + 1, i => k.box(-w / 2 + i * w / cols, 0, 0, 0.065, h, d, W.wood)); range(n, i => k.box(0, y0 - 0.045 + i * st, -0.01, w, 0.045, d - 0.02, W.wood)); k.box(0, h - 0.01, 0.03, w + 0.12, 0.065, d + 0.05, W.top); k.box(0, 0, -0.02, w, 0.06, 0.05, W.wood);
    range(n, r => range(cols, c => fill(-w / 2 + c * w / cols + 0.045, -w / 2 + (c + 1) * w / cols - 0.045, y0 + r * st, -0.03, r * cols + c)));
  }
  function counter(k, o) {                                           // o.s: guild, bar, desk or smith
    const W = k.W, w = 1.98, h = 0.5, d = 0.62, m = W.wood; k.box(0, 0.03, -0.06, w, h - 0.03, d - 0.06, M(tone(m.c, -0.2), m.m)); k.box(0, 0, -0.03, w + 0.03, 0.08, d, W.dark); range(6, i => k.box((i - 2.5) * w / 6, 0.1, -0.03, w / 6 * 0.86, h - 0.18, 0.06, m, { r: 0.028 })); for (const u of [-1, 1]) k.box(u * w / 2, 0, -0.01, 0.1, h, 0.1, W.dark); k.box(0, h, 0.03, w + 0.16, 0.06, d + 0.12, W.top, { r: 0.026 }); const y = h + 0.055;
    if (o.s === 'bar') { for (const x of [-0.78, -0.62]) mug(k, x, y, -0.2 - (x + 0.8), W.pale); k.box(0.52, y, -0.2, 0.36, 0.05, 0.16, W.brass); for (const x of [0.4, 0.52, 0.64]) { k.rod([[x, y + 0.04, -0.28], [x, y + 0.2, -0.28]], 0.019, W.brass); k.rod([[x, y + 0.17, -0.28], [x, y + 0.165, -0.19]], 0.014, W.brass); k.ball(x, y + 0.225, -0.28, [0.02, 0.035, 0.02], W.red); } mug(k, 0.84, y, -0.16, W.other); k.box(-0.3, y, -0.14, 0.24, 0.012, 0.18, W.red, { q: qy(0.3), cell: 0.018 }); lamp(k, -0.86, y, -0.4, 1.15); }
    else if (o.s === 'desk') { k.box(-0.05, y, -0.12, 0.36, 0.03, 0.26, W.paper, { r: 0.012 }); k.box(-0.05, y + 0.028, -0.12, 0.02, 0.008, 0.26, W.red, { cell: 0.01 }); for (const i of [0, 1, 2]) k.box(-0.68, y + i * 0.045, -0.14, 0.26 - i * 0.02, 0.043, 0.2, W.bright[i * 2], { r: 0.012 }); k.can(0.32, y, -0.2, 0.036, 0.06, 0x2d3350); k.rod([[0.32, y + 0.05, -0.2], [0.4, y + 0.27, -0.24]], 0.01, W.pale); k.can(0.6, y, -0.2, 0.05, 0.02, W.brass); k.turn(0.6, y + 0.02, -0.2, [[0.052, 0], [0.045, 0.045], [0.012, 0.07]], W.brass, { cell: 0.013 }); lamp(k, 0.84, y, -0.35, 1.1); }
    else if (o.s === 'smith') { k.box(-0.62, y, -0.1, 0.34, 0.02, 0.24, W.other, { cell: 0.02 }); k.box(-0.62, y + 0.02, -0.16, 0.26, 0.03, 0.06, W.steel, { q: qy(0.3) }); k.rod([[-0.12, y + 0.02, -0.15], [0.14, y + 0.02, -0.3]], 0.02, M(0x8f5a34, 'wood')); k.box(0.16, y, -0.25, 0.11, 0.08, 0.16, W.steel, { q: qy(0.5) }); for (const i of [0, 1]) k.box(0.55 + i * 0.13, y, -0.14, 0.11, 0.055, 0.2, M([0xd98a4a, 0xb9bec6][i], 'metal')); lamp(k, 0.84, y, -0.38, 1); }
    else { k.can(0.42, y, -0.24, 0.07, 0.022, W.brass); k.rod([[0.42, y, -0.24], [0.42, y + 0.25, -0.24]], 0.012, W.brass); k.rod([[0.25, y + 0.24, -0.24], [0.42, y + 0.255, -0.24], [0.59, y + 0.24, -0.24]], 0.011, W.brass); for (const u of [-1, 1]) { k.turn(0.42 + u * 0.17, y + 0.07, -0.24, [[0.03, 0], [0.075, 0.03]], W.brass, { cell: 0.013 }); for (const a of [-1, 1]) k.rod([[0.42 + u * 0.17, y + 0.24, -0.24], [0.42 + u * 0.17 + a * 0.066, y + 0.1, -0.24]], 0.005, W.brass, { cell: 0.009 }); } goods(k, 0.25, y + 0.085, -0.24, 5); k.box(-0.3, y, -0.12, 0.3, 0.03, 0.24, W.paper, { r: 0.012, q: qy(0.12) }); for (const i of [0, 1, 2]) k.can(-0.02 + i * 0.03, y + 0.0, -0.15 - i * 0.05, 0.03, 0.02 + i * 0.018, W.brass); goods(k, -0.62, y, -0.2, 4); lamp(k, -0.84, y, -0.38, 1); }
  }

  // ── aboard stations ──
  // A screen: dark frame, lit face leaning back by a; lines: what is written on it.
  function screen(k, x, y, z, w, h, c, a = -0.3) {
    const q = qx(a), M_ = M(c, 'glow', { glow: 0.55 }), C = hex(c); k.box(x, y, z, w, h, 0.05, k.W.iron, { q, r: 0.02 });
    k.put(at(box(w / 2 - 0.03, h / 2 - 0.03, 0.012, 0.008), add([x, y + h / 2, z - 0.025], [0, 0, 0.026]), q), M_, { cell: 0.013, ghost: 1, c: (u, v) => { const p = (u - x) / w + 0.5, r = floor((v - y) / 0.036), on = p > 0.14 && p < 0.3 + 0.55 * rand(r, x * 7) && (v - y) / 0.036 - r > 0.42; return on ? shade(C, 0.6) : mul(C, 0.38); } });
  }
  const desk = (k, w, h, d) => { const W = k.W; k.box(0, 0.05, -0.06, w - 0.08, h - 0.05, d - 0.06, W.wood); k.box(0, 0, -0.1, w - 0.16, 0.06, d - 0.12, W.iron); k.box(0, h, 0, w, 0.05, d, W.top, { r: 0.02 }); for (const u of [-1, 1]) k.box(u * (w / 2 - 0.07), 0.06, -0.035, 0.1, h - 0.08, 0.05, W.accent, { r: 0.015 }); };
  const drone = (k, x, y, z, c) => { const W = k.W; k.ball(x, y, z, [0.1, 0.06, 0.1], c); k.ball(x, y + 0.01, z + 0.085, 0.03, M(0x7fe6ff, 'glow', { glow: 0.8 })); for (const u of [-1, 1]) { k.rod([[x + u * 0.08, y, z], [x + u * 0.17, y + 0.02, z]], 0.014, W.iron); k.put(at(tor(0.045, 0.014), [x + u * 0.19, y + 0.02, z], qx(PI / 2)), W.steel, { cell: 0.013 }); } };
  Object.assign(PIECES, {
    shipbay: { name: 'Ship bay', size: [2, 1], back: 1, use: [[0, 1, 'shipbay'], [1, 1, 'shipbay']], make: k => {   // the ship's plan over a desk of controls
      const W = k.W, h = 0.4, holo = M(0x5fd8ff, 'glow', { glow: 0.7 }); desk(k, 1.26, h, 0.5); screen(k, -0.42, h + 0.05, -0.16, 0.34, 0.24, 0x4fc3ff); screen(k, 0.42, h + 0.05, -0.16, 0.34, 0.24, 0xffa64a); k.can(0, h + 0.04, -0.22, 0.15, 0.035, W.iron); k.can(0, h + 0.07, -0.22, 0.12, 0.012, holo);
      const y = h + 0.25, z = -0.22; k.ball(0, y, z, [0.17, 0.035, 0.05], holo, { cell: 0.012 }); for (const u of [-1, 1]) k.box(-0.05, y - 0.012, z + u * 0.075 + 0.04, 0.12, 0.022, 0.08, holo, { cell: 0.011 }); k.ball(0.06, y + 0.035, z, [0.05, 0.028, 0.03], holo, { cell: 0.011 });
    } },
    dronerack: { name: 'Drone rack', size: [2, 1], use: [[0, 1, 'dronerack'], [1, 1, 'dronerack']], make: k => {
      const W = k.W, h = 0.74; for (const x of [-0.6, 0, 0.6]) for (const z of [-0.08, -0.5]) k.box(x, 0, z, 0.06, h, 0.06, W.iron); k.box(0, 0.03, -0.05, 1.26, 0.05, 0.52, W.wood); k.box(0, 0.38, -0.05, 1.26, 0.045, 0.52, W.wood); k.box(0, h, -0.03, 1.32, 0.05, 0.56, W.top);
      drone(k, -0.3, 0.19, -0.24, W.accent); drone(k, 0.3, 0.19, -0.24, W.steel); drone(k, -0.3, 0.53, -0.24, W.steel); drone(k, 0.3, 0.53, -0.24, W.brass); drone(k, -0.26, h + 0.14, -0.28, W.accent); screen(k, 0.32, h + 0.05, -0.2, 0.4, 0.22, 0x62ff9c);
    } },
    storefront: { name: 'Store', size: [2, 1], use: [[0, 1, 'storefront'], [1, 1, 'storefront']], make: k => {
      const W = k.W, h = 0.42; desk(k, 1.3, h, 0.6); range(4, i => goods(k, -0.45 + i * 0.17, h + 0.05, -0.14, [5, 1, 3, 2][i])); crate(k, -0.36, -0.28, 0.26, W.other, h + 0.05); crate(k, -0.04, -0.3, 0.22, W.accent, h + 0.05); screen(k, 0.4, h + 0.05, -0.18, 0.4, 0.28, 0xffd24a);
    } },
    jobsboard: { name: 'Jobs board', size: [2, 1], use: [[0, 1, 'jobsboard'], [1, 1, 'jobsboard']], make: k => {
      const W = k.W, y = 0.3; for (const u of [-1, 1]) { k.box(u * 0.56, 0, -0.2, 0.07, 0.9, 0.07, W.iron); k.box(u * 0.56, 0, -0.08, 0.1, 0.05, 0.32, W.iron); } k.box(0, y, -0.2, 1.16, 0.6, 0.05, W.wood); k.box(0, y + 0.6, -0.17, 1.24, 0.05, 0.11, W.accent);
      for (const [x, v, w, h, c, a] of [[-0.41, 0.31, 0.2, 0.22, 0, 0.04], [-0.16, 0.34, 0.19, 0.18, 1, -0.05], [-0.38, 0.05, 0.24, 0.2, 2, -0.03], [-0.1, 0.06, 0.18, 0.23, 0, 0.05]]) { k.box(x, y + v, -0.185, w, h, 0.02, c === 1 ? M(0xe9b04a, 'cloth') : c ? W.pale : W.paper, { q: qz(a), r: 0.006, cell: 0.014 }); k.ball(x, y + v + h - 0.03, -0.178, 0.014, W.red); }
      screen(k, 0.29, y + 0.07, -0.16, 0.46, 0.46, 0xff9a4a, 0);
    } },
    starmap: { name: 'Warp map', size: [2, 1], back: 1, use: [[0, 1, 'starmap'], [1, 1, 'starmap']], make: k => {   // stations and routes over a round table
      const W = k.W, h = 0.36, z = -0.28, holo = M(0x9a7bff, 'glow', { glow: 0.7 }); k.can(0, 0, z, 0.2, h, W.wood); k.can(0, 0, z, 0.3, 0.05, W.iron); k.put(at(k.cyl(0.42, 0.07), [0, h, z]), W.top, { ax: 0 }); k.can(0, h + 0.06, z, 0.36, 0.015, M(0x2b2150, 'glow', { glow: 0.5 }));
      const P = [[-0.24, 0.16, 0.05], [-0.05, 0.27, -0.08], [0.17, 0.17, 0.06], [0.26, 0.33, -0.05], [-0.18, 0.4, -0.04]]; P.forEach(([x, y, d], i) => k.ball(x, h + y, z + d, i === 1 ? 0.045 : 0.03, i === 1 ? M(0xffc46a, 'glow', { glow: 0.9 }) : holo)); for (const [a, b] of [[0, 1], [1, 2], [2, 3], [1, 4]]) k.rod([a, b].map(i => [P[i][0], h + P[i][1], z + P[i][2]]), 0.007, holo, { cell: 0.009 }); k.put(at(tor(0.3, 0.008), [0, h + 0.24, z], qx(0.35)), holo, { cell: 0.011 });
    } },
  });

  // ── wall pieces, on the back wall: x from the middle, face at z = 0 ──────
  const faceOf = W => W.wall === 'timber' || W.wall === 'adobe' ? BldgRig.WORLDS[W.world].wall.c : W.wall === 'block' ? W.blocks2[0].c : W.wall === 'log' ? W.logs[0].c : tone(W.panels[0].c, W.world === 'vesper' ? 0.16 : 0);
  const HUNG = {
    window: (k, x, o) => {                                           // a view of the world by day; the lamplight picture darkens it at night
      const W = k.W, s = W.pane, h = 0.56, w = s === 'round' ? h : o.w || 0.56, y = 0.72, sky = hex(W.sky), land = hex(W.land), c = (a, b) => { const v = (b - y) / h, hill = 0.36 + 0.09 * sin(a * 7 + x * 3) + 0.05 * sin(a * 17); return v < hill ? shade(land, (v - 0.2) * 0.5) : W.world === 'selene' ? rand(floor(a * 60), floor(b * 60)) > 0.965 ? [1, 1, 1] : sky : shade(sky, (1 - v) * 0.7); };
      k.from((q, V) => B.windowAt(q, V, { x, y: y + h / 2, w, h, s, lit: 0 }, 0.02)); k.put({ b: [x - w / 2, y, 0.03, x + w / 2, y + h, 0.06], f: (a, b, z) => max(s === 'round' ? hypot(a - x, b - y - h / 2) - h / 2 : s === 'arch' && b > y + h - w / 2 ? hypot(a - x, b - y - h + w / 2) - w / 2 : max(abs(a - x) - w / 2, abs(b - y - h / 2) - h / 2), abs(z - 0.045) - 0.015) }, M(W.sky, 'glow', { glow: 0.75 }), { c, cell: 0.016, ghost: 1 });
      if (o.drape !== 0) { for (const u of [-1, 1]) k.put({ b: [x + u * (w / 2 + 0.03) - 0.12, y - 0.16, 0.05, x + u * (w / 2 + 0.03) + 0.12, y + h + 0.1, 0.17], f: (a, b, z) => { const t = (b - y + 0.12) / (h + 0.2), q = 0.055 + 0.045 * abs(t - 0.35) * 1.6; return smax(max(abs(a - x - u * (w / 2 + 0.03)) - q, abs(z - 0.115 - 0.013 * sin(a * 110)) - 0.016) * 0.7, abs(b - y - h / 2 + 0.02) - h / 2 - 0.1, 0.015); } }, W.red, { cell: 0.015, air: 1 }); k.rod([[x - w / 2 - 0.17, y + h + 0.09, 0.13], [x + w / 2 + 0.17, y + h + 0.09, 0.13]], 0.016, W.brass); }
      k.view.push([x - w / 2, y, w, h, s ? w / 2 : 0, s === 'round' ? w / 2 : 0]);   // last two: how round its top and its foot are
    },
    lantern: (k, x) => { k.box(x, 1.12, 0.05, 0.08, 0.16, 0.05, k.W.dark, { air: 1 }); lamp(k, x, 0.98, 0.17, 1.25, 0.15); },
    banner: (k, x, o) => { const W = k.W, w = o.w || 0.42, h = o.h || 0.86, y1 = 1.42, a = hex(W.cloth[0]), c = hex(W.cloth[1]); k.rod([[x - w / 2 - 0.06, y1, 0.07], [x + w / 2 + 0.06, y1, 0.07]], 0.02, W.brass); k.put({ b: [x - w / 2, y1 - h, 0.02, x + w / 2, y1, 0.12], f: (p, y, z) => max(abs(p - x) - w / 2, y - y1, y1 - h + 0.16 * (1 - abs(abs(p - x) / (w / 2) * 2 - 1)) - y, abs(z - 0.07 - 0.012 * sin((p - x) * 22)) - 0.012) }, W.red, { cell: 0.016, air: 1, c: (p, y) => { const r = hypot(p - x, y - y1 + h * 0.42); return abs(r - w * 0.24) < 0.026 && !(y < y1 - h * 0.42 && abs(p - x) < 0.035) || abs(p - x) > w / 2 - 0.035 ? c : a; } }); },
    notice: (k, x) => { const W = k.W; k.box(x, 0.66, 0.05, 0.86, 0.6, 0.05, M(0xc49a63, 'cloth'), { air: 1 }); for (const u of [-1, 1]) { k.box(x + u * 0.43, 0.63, 0.075, 0.06, 0.66, 0.08, W.dark, { air: 1 }); k.box(x, u > 0 ? 1.24 : 0.62, 0.075, 0.92, 0.06, 0.08, W.dark, { air: 1 }); } range(6, i => { const a = x - 0.27 + (i % 3) * 0.27, b = 0.7 + (i > 2 ? 0.28 : 0) + rand(i, 9) * 0.03; k.box(a, b, 0.066, 0.19, 0.21, 0.014, i % 4 === 1 ? W.pale : W.paper, { r: 0.006, cell: 0.014, air: 1, q: qz((rand(i, 5) - 0.5) * 0.25) }); k.ball(a, b + 0.18, 0.075, 0.014, W.bright[i % 3]); }); },
    tools: (k, x) => { for (const u of [-1, 1]) k.from((q, V) => B.prop(q, V, 'tools', x + u * 0.25, 1.2, 0.04), { ...k.W, beam: k.W.dark, handle: M(0x9a6238, 'wood') }); },
    viewport: (k, x, o) => { const W = k.W, { w, y, h } = o, b = 0.075, n = max(1, round(w / 1.3)); for (const v of [y - b, y + h]) k.box(x, v, 0.09, w + b * 2, b, 0.14, W.steel, { air: 1 }); for (const u of [-1, 1]) k.box(x + u * (w + b) / 2, y - b, 0.09, b, h + b * 2, 0.14, W.steel, { air: 1 }); range(n - 1, i => k.box(x - w / 2 + (i + 1) * w / n, y, 0.05, 0.035, h, 0.06, W.iron, { air: 1 })); k.box(x, y - b - 0.05, 0.11, w * 0.9, 0.03, 0.03, M(0xffb45e, 'glow', { glow: 0.8 }), { air: 1 }); },   // the wall is open behind it: see viewports()
    shelf: (k, x, o) => { const W = k.W, w = o.w || 0.9; for (const u of [-1, 1]) k.box(x + u * w * 0.36, 0.86, 0.13, 0.04, 0.12, 0.13, W.dark, { air: 1 }); k.box(x, 0.97, 0.2, w, 0.045, 0.2, W.wood, { air: 1 }); const n = round(w / 0.17); range(n, i => goods(k, x + (i - (n - 1) / 2) * 0.165, 1.015, 0.1, i * 5 + 1)); },
    picture: (k, x) => { const W = k.W, L = hex(W.land), S = hex(W.sky), P = hex(W.cloth2); k.box(x, 0.82, 0.05, 0.5, 0.4, 0.05, W.brass, { air: 1, r: 0.03 }); k.box(x, 0.87, 0.062, 0.4, 0.3, 0.03, W.paper, { air: 1, cell: 0.014, ghost: 1, r: 0.006, c: (a, b) => { const u = a - x, v = b - 0.87; return hypot(u - 0.09, v - 0.22) < 0.035 ? [1, 0.9, 0.6] : v < 0.09 + 0.03 * sin(u * 14) ? L : v < 0.15 + 0.05 * sin(u * 9 + 2) ? mix(L, P, 0.5) : S; } }); },
    ropes: (k, x) => { const W = k.W; for (const [a, r, c] of [[-0.16, 0.12, W.rope], [0.15, 0.1, W.other]]) { k.ball(x + a, 1.17, 0.05, 0.022, W.iron); for (const q of [0, 1]) k.put(at(tor(r - q * 0.03, 0.02), [x + a, 1.16 - r, 0.06 + q * 0.03]), c, { air: 1 }); } },
  };

  // ── rooms ───────────────────────────────────────────────────────────────
  // size in floor tiles; door: column; things [piece, x, y, options] by the top left tile of the
  // footprint; hung [wall piece, x in tiles, options]; rugs [x, y, w, h in tiles, round].
  const ROOMS = {
    house1: { name: 'Your House', level: 1, size: [7, 5], door: 3, things: [['bed', 0, 0], ['hearth', 2.5, 0], ['chest', 6, 0], ['table', 1, 2], ['rings', 5, 2]], hung: [['window', 1.72], ['window', 5.28], ['lantern', 6.6]], rugs: [[2.3, 2.95, 2.4, 1.5, 1]] },
    house2: { name: 'Your House', level: 2, size: [12, 5], door: 3, things: [['bed', 0, 0], ['hearth', 2.5, 0], ['stove', 6, 0], ['table', 1, 2, { rich: 1 }], ['chair', 5, 2], ['wall', 7, 0], ['bookcase', 8, 0, { lamp: 1 }], ['bigchest', 10, 0], ['rings', 10, 2], ['plant', 11, 4]], hung: [['window', 1.72], ['window', 5.28], ['picture', 11]], rugs: [[2.3, 2.95, 2.4, 1.5, 1], [8.2, 1.7, 1.7, 2.4]] },
    house3: { name: 'Your House', level: 3, size: [13, 6], door: 3, things: [['wares', 0, 0], ['hearth', 2.5, 0, { rich: 1 }], ['stove', 5, 0], ['washstand', 6, 0], ['table', 1, 3, { rich: 1 }], ['stool', 0, 3], ['chair', 5, 2], ['plant', 6, 5], ['wall', 7, 0], ['bigbed', 9, 0], ['clock', 8, 0], ['bigchest', 11, 0], ['rings', 11, 3], ['lampstand', 8, 5], ['plant', 12, 5]], hung: [['window', 5.05], ['window', 11.9, { w: 0.9 }]], rugs: [[2.2, 3.7, 2.6, 1.8, 1], [8.7, 2.3, 2.6, 2.5]] },
    guild: { name: 'Salvage Guild', size: [9, 6], door: 4, things: [['crates', 0, 0], ['wares', 2, 0], ['wares', 5, 0, { lamp: 1 }], ['barrel', 8, 0], ['counter', 3, 2, { s: 'guild' }], ['sacks', 7, 0], ['chest', 0, 3], ['plant', 8, 5], ['lampstand', 0, 5]], hung: [['window', 1], ['banner', 4.5, { h: 0.95 }], ['ropes', 8]], rugs: [[3, 3.6, 3, 1.9]] },
    cantina: { name: 'Cantina', size: [10, 7], door: 5, things: [['kegs', 0, 0], ['bottles', 2, 0], ['bottles', 5, 0, { squat: 3 }], ['stove', 9, 0], ['counter', 3, 2, { s: 'bar' }], ['stool', 3, 3], ['stool', 5, 3], ['round', 0, 4], ['stool', 1, 4], ['round', 9, 4], ['stool', 8, 4], ['plant', 0, 6], ['lampstand', 9, 6]], hung: [['window', 1], ['window', 8.45], ['lantern', 5]], rugs: [[3.9, 4.6, 3.2, 1.9, 1]] },
    hall: { name: 'Town Hall', size: [9, 7], door: 4, things: [['bookcase', 0, 0, { lamp: 1 }], ['clock', 2, 0], ['plant', 6, 0], ['bookcase', 7, 0, { lamp: -1 }], ['counter', 3, 2, { s: 'desk' }], ['maptable', 0, 3], ['bench', 7, 3], ['bench', 7, 5], ['bench', 0, 5], ['lampstand', 2, 5], ['lampstand', 6, 5]], hung: [['banner', 3.4], ['window', 4.5, { w: 0.7, drape: 0 }], ['banner', 5.6]], rugs: [[3.6, 3.1, 1.8, 3.9]] },
    forge: { name: 'Forge', size: [9, 6], door: 4, things: [['coal', 0, 0], ['forge', 1, 0], ['bars', 3, 0], ['barrel', 8, 0], ['counter', 4, 2, { s: 'smith' }], ['anvil', 1, 3], ['quench', 0, 2], ['crates', 7, 4], ['lampstand', 0, 5]], hung: [['tools', 5.4], ['window', 7.3, { drape: 0 }]], rugs: [] },
  };

  const addRoom = (id, room) => { ROOMS[id] = room; if (room.map) HallRig.add(id, room); }, highOf = id => ROOMS[id].high || HIGH;
  // The openings in the back wall, in units: x from the middle to the left edge, y up.
  const viewports = id => ROOMS[id].hung.filter(q => q[0] === 'viewport').map(([, x, o]) => ({ x: (x - ROOMS[id].size[0] / 2) * TILE / UNIT - o.w / 2, y: o.y, w: o.w, h: o.h }));

  // Tiles of a room: what blocks, what can be used from where. Runs without a DOM.
  const plans = {};
  function plan(id) {
    if (ROOMS[id].map) return HallRig.plan(id); if (plans[id]) return plans[id]; const R = ROOMS[id], [w, h] = R.size, grid = new Uint8Array(w * h), uses = []; let keeper = null, stand = null;
    const each = (t, fn) => { const P = PIECES[t[0]], x0 = floor(t[1]), x1 = ceil(t[1] + P.size[0]); for (let y = t[2]; y < t[2] + P.size[1]; y++) for (let x = x0; x < x1; x++) fn(x, y); };
    R.things.forEach(t => each(t, (x, y) => { grid[x + y * w] = 1; }));
    R.things.forEach(t => { const P = PIECES[t[0]]; if (P.keeper) { keeper = { x: t[1] + P.keeper[0], y: t[2] + P.keeper[1] }; stand = { x: (keeper.x + 0.5) * TILE, y: t[2] * TILE - 1 }; for (let x = t[1]; x < t[1] + P.size[0]; x++) for (let y = keeper.y; y >= (t[3] && t[3].isle ? keeper.y : 0); y--) grid[x + y * w] = 1; } });   // staff only behind the counter
    const solid = (x, y) => x === R.door && y === h ? false : x < 0 || y < 0 || x >= w || y >= h || !!grid[x + y * w];
    R.things.forEach((t, i) => { for (const [dx, dy, act] of PIECES[t[0]].use || []) for (const x of new Set([floor(t[1] + dx), ceil(t[1] + dx)])) if (!solid(x, t[2] + dy) && !uses.some(u => u.x === x && u.y === t[2] + dy && u.thing === i)) uses.push({ x, y: t[2] + dy, act, name: PIECES[t[0]].name, thing: i }); });
    return plans[id] = { id, name: R.name, level: R.level, w, h, wall: highOf(id) * CP * UNIT, solid, uses, door: { x: R.door, y: h }, start: R.start || { x: R.door, y: h - 1 }, keeper, stand, pieces: PIECES };
  }

  // ── the shell: floor and walls ──────────────────────────────────────────
  // Floor parts lie in their own space, one unit of z = one unit on screen; stretch() lays them down.
  function floorParts(id, W) {
    const R = ROOMS[id], [w, h] = R.size, k = bench(W, 3), X = w * TILE / UNIT, Z = h * TILE / UNIT, U = TILE / UNIT, [kind, c0] = W.floor, C = hex(c0), up = highOf(id) * CP;
    const plank = (x, z) => { const i = floor(x / U * 2.5 + 40), q = z / U / 2.6 + rand(i, 1) * 3, j = floor(q); return [min(abs(x / U * 2.5 + 40 - i), abs(1 - (x / U * 2.5 + 40 - i))) * U / 2.5, min(q - j, 1 - q + j) * U * 2.6, i, j]; };
    const slab = (x, z) => { const s = U * 1.0, j = floor(z / s + 40), p = x / s + 40 + (j & 1) * 0.5, i = floor(p), q = z / s + 40 - j; return [min(p - i, 1 - p + i) * s, min(q, 1 - q) * s, i, j]; }, plate = (x, z) => { const s = U * 1.333, p = x / s + 40.5, q = z / s + 40, i = floor(p), j = floor(q); return [min(p - i, 1 - p + i) * s, min(q - j, 1 - q + j) * s, i, j]; }, cell = { plank, slab, plate }[kind];
    k.put({ b: [-X / 2 - 0.02, -0.06, -Z - 0.02, X / 2 + 0.02, 0.03, 0.04], f: (x, y, z) => { const [a, b, i, j] = cell(x, z), e = min(a, b); return y + 0.022 * (1 - ss(0, 0.028, e)) - (rand(i, j) - 0.5) * 0.006; } }, M(c0), { cell: 0.028, c: (x, y, z) => {
      const [a, b, i, j] = cell(x, z), t = rand(i, j + 5), e = min(a, b), back = 0.9 + 0.1 * ss(-Z, -Z + 0.3, z); let c = kind === 'plank' ? shade(C, (t - 0.5) * 0.26 + (wave(x * 26 + i * 7, z * 2.4 + t * 9) - 0.5) * 0.24) : shade(C, (t - 0.5) * 0.2 + (wave(x * 7, z * 7) - 0.5) * 0.16); if (kind === 'plate') c = shade(C, (t - 0.5) * 0.1 + (wave(x * 3, z * 22) - 0.5) * 0.08 - (hypot(a - 0.06, b - 0.06) < 0.02 ? 0.35 : 0));   // riveted deck
      if (W.world === 'selene' && t > 0.9) c = mix(c, hex(W.accent.c), 0.4); return mul(shade(c, -0.42 * (1 - ss(0.004, 0.022, e))), back); } });
    for (const [x, y, a, b, r] of R.rugs) rug(k, (x + a / 2 - w / 2) * U, (y + b / 2 - h) * U, a * U / 2, b * U / 2, r);
    k.put(at(box(0.31, 0.03, 0.19, 0.03), [(R.door + 0.5 - w / 2) * U, 0.02, -0.24]), W.other, { air: 1, cell: 0.022, c: (x, y, z) => shade(hex(W.cloth2), abs(z + 0.24) > 0.13 || abs(x - (R.door + 0.5 - w / 2) * U) > 0.25 ? 0.4 : (floor(z * 40) & 1) * -0.12) });
    // cut tops of the side walls: a band from the back wall's top corner to the front
    const T = 0.2, cap = W.wall === 'timber' || W.wall === 'log' ? W.dark : M(tone(faceOf(W), W.wall === 'panel' ? -0.1 : 0.08), W.wall === 'panel' ? 'metal' : 'stone'); for (const u of [-1, 1]) { const n = max(3, round((Z + up) / 0.62)); range(n, i => k.box(u * (X / 2 + T / 2), 0, 0.02 - i * (Z + up) / n, T, 0.12, (Z + up) / n * 0.985, cap, { r: 0.035, air: 1, cell: 0.026 })); }
    return k;
  }
  function rug(k, x, z, a, b, round_) {
    const W = k.W, c = W.cloth.map(hex), d = hex(W.cloth2), r = round_ ? 1 : 0.12; const edge = (p, q) => round_ ? (hypot((p - x) / a, (q - z) / b) - 1) * min(a, b) : max(abs(p - x) - a, abs(q - z) - b);
    k.put({ b: [x - a - 0.06, 0, z - b - 0.06, x + a + 0.06, 0.05, z + b + 0.06], f: (p, y, q) => smax(edge(p, q) - 0.008 * sin(p * 60) * r, y - 0.034, 0.02) }, W.red, { air: 1, cell: 0.017, c: (p, y, q) => { const e = -edge(p, q), u = abs(((p - x) / 0.22 + 60.5) % 1 - 0.5) + abs(((q - z) / 0.22 + 60.5) % 1 - 0.5); const v = e < 0.035 ? c[1] : e < 0.1 ? c[0] : e < 0.135 ? c[1] : e < 0.2 ? d : u < 0.24 ? c[1] : c[0]; return shade(v, (wave(p * 50, q * 50) - 0.5) * 0.12); } });
    if (!round_) for (const u of [-1, 1]) range(ceil(a * 2 / 0.07), i => k.box(x - a + 0.035 + i * 0.07, 0, z + u * (b + 0.045) + 0.03, 0.03, 0.02, 0.06, W.pale, { air: 1, cell: 0.014 }));
  }
  // Relief of a wall face in its world's manner: [height, colour] at x, y.
  function face(W, H) {
    const base = hex(faceOf(W)), low = 0.5;
    if (W.wall === 'timber') { const wd = hex(W.trim.c); return (x, y) => { if (y < low) { const p = x / 0.17 + 80, i = floor(p), e = min(p - i, 1 - p + i) * 0.17; return [0.035 - 0.024 * (1 - ss(0, 0.024, e)), shade(wd, (rand(i, 2) - 0.5) * 0.2 + (wave(x * 26, y * 3 + i) - 0.5) * 0.24 - 0.35 * (1 - ss(0.003, 0.018, e)))]; } return [0.006 * wave(x * 5, y * 5), shade(base, (wave(x * 4, y * 4) - 0.5) * 0.1)]; }; }
    if (W.wall === 'log') return (x, y) => { const p = y / 0.18, i = floor(p), q = (p - i) * 2 - 1, C = hex(W.logs[abs(i) % 3].c); return [0.075 * sqrt(max(0, 1 - q * q)), shade(C, (wave(x * 3 + i * 7, y * 40) - 0.5) * 0.24 - 0.3 * ss(0.8, 1, abs(q)))]; };
    if (W.wall === 'adobe') return (x, y) => [0.022 * wave(x * 2.2, y * 2.6) + 0.02 * ss(0.35, 0, y), y < 0.345 ? shade(hex(W.cloth[0]), (wave(x * 6, y * 6) - 0.5) * 0.14) : y < 0.4 ? hex(W.cloth[1]) : shade(base, (wave(x * 4, y * 4) - 0.5) * 0.14)];
    if (W.wall === 'block') return (x, y) => { const j = floor(y / 0.205), p = x / 0.38 + 60 + (j & 1) * 0.5, i = floor(p), e = min((p - i) * 0.38, (1 - p + i) * 0.38, y - j * 0.205, (j + 1) * 0.205 - y); return [0.035 * ss(0, 0.035, e) + rand(i, j) * 0.012, shade(hex(W.blocks2[floor(rand(i, j) * 3)].c), (rand(j, i) - 0.5) * 0.16 + (wave(x * 9, y * 9) - 0.5) * 0.14 - 0.5 * (1 - ss(0.002, 0.02, e)))]; };
    const pn = W.panels.map(p => hex(W.world === 'vesper' ? tone(p.c, 0.16) : p.c)), ac = hex(W.world === 'vesper' ? W.trim.c : W.accent.c); return (x, y) => { const p = x / 0.62 + 60, i = floor(p), j = y < 0.52 ? 0 : y < 1.1 ? 1 : 2, y0 = [0, 0.52, 1.1][j], y1 = [0.52, 1.1, H][j], a = min(p - i, 1 - p + i) * 0.62, b = min(y - y0, y1 - y), e = min(a, b), rv = hypot(a - 0.055, b - 0.055); return [0.03 * ss(0, 0.03, e) + (rv < 0.018 ? 0.012 : 0), j === 0 && b > 0.17 && b < 0.23 && a > 0.09 ? ac : shade(pn[floor(rand(i, j) * pn.length)], (rand(j, i) - 0.5) * 0.06 - 0.45 * (1 - ss(0.002, 0.02, e)) - (rv < 0.02 ? 0.2 : 0))]; };
  }
  const push = (q, z) => { for (let i = 2; i < q.pos.length; i += 3) q.pos[i] += z; };
  function wallParts(id, W) {
    const R = ROOMS[id], [w, h] = R.size, k = bench(W, 5), U = TILE / UNIT, X = w * U, zb = -h * DZ, H = highOf(id), F = face(W, H), open = viewports(id), dx = x => (x - w / 2) * U;
    k.put({ b: [-X / 2, -0.02, -0.03, X / 2, H, 0.09], f: (x, y, z) => open.reduce((d, v) => max(d, min(v.w / 2 - abs(x - v.x - v.w / 2), v.h / 2 - abs(y - v.y - v.h / 2))), (z - F(x, y)[0]) * 0.8) }, M(faceOf(W), W.wall === 'panel' ? 'metal' : W.wall === 'timber' ? 'plaster' : W.wall === 'log' ? 'wood' : 'stone', { g: W.wall === 'panel' ? 0.4 : undefined }), { cell: 0.026, c: (x, y) => mul(F(x, y)[1], 0.8 + 0.2 * ss(0, 0.2, y)) });
    const trim = W.wall === 'panel' ? W.steel : W.dark; k.box(0, 0, 0.075, X, 0.07, 0.06, trim); k.box(0, H - 0.09, 0.1, X + 0.02, 0.1, 0.34, W.wall === 'adobe' ? M(tone(faceOf(W), 0.1), 'plaster') : W.wall === 'block' ? M(0x4a434a, 'stone') : trim, { r: 0.03, air: 1 });
    if (W.wall === 'timber') { k.box(0, 0.48, 0.085, X, 0.06, 0.06, W.dark, { air: 1 }); for (const x of [-X / 2 + 0.05, X / 2 - 0.05]) k.box(x, 0, 0.08, 0.1, H, 0.08, W.dark); }
    if (W.wall === 'block') { k.box(0, 1.36, 0.075, X - 0.1, 0.035, 0.03, W.hot, { air: 1 }); }
    if (W.world === 'vesper') range(floor(X / 0.5), i => k.from((q, V) => B.prop(q, V, 'vine', -X / 2 + 0.12 + i * 0.5 + rand(i, 3) * 0.2, H - 0.02, 0.12, 0.12 + rand(i, 4) * 0.2)));
    { const n = k.parts.length, l = k.lamps.length, m = k.shared.length, z = { log: 0.06, block: 0.035, adobe: 0.035, panel: 0.03 }[W.wall] || 0; for (const [q, x, o] of R.hung) HUNG[q](k, dx(x), o || {}); for (const p of k.parts.slice(n)) p.s = at(p.s, [0, 0, z]); for (const q of k.lamps.slice(l)) q[2] += z; for (const q of k.shared.slice(m)) push(q, z); }   // clear of the wall's relief
    for (const p of k.parts) p.s = at(p.s, [0, 0, zb]), p.c = (c => (x, y, z) => c(x, y, z - zb))(p.c); for (const l of k.lamps) l[2] += zb; for (const q of k.shared) push(q, zb);
    return k;
  }
  // The front of the room, drawn over whoever stands behind it: a low kerb and two lit posts at the door.
  function frontParts(id, W) {
    const R = ROOMS[id], w = R.size[0], k = bench(W, 9), U = TILE / UNIT, X = w * U, g = (R.door - w / 2) * U, e = 0.05, z = 0.34, m = W.wall === 'timber' || W.wall === 'log' ? W.dark : W.wall === 'panel' ? M(tone(faceOf(W), -0.1), 'metal') : M(tone(faceOf(W), 0.08), 'stone');
    for (const [a, b] of [[-X / 2 - 0.2, g - e], [g + U + e, X / 2 + 0.2]]) { const n = max(1, round((b - a) / 0.7)); range(n, i => k.box(lerp(a, b, (i + 0.5) / n), 0, z, (b - a) / n * 0.99, 0.16, 0.3, m, { r: 0.035 })); }
    for (const x of [g - e - 0.03, g + U + e + 0.03]) { k.box(x, 0, z + 0.02, 0.15, 0.3, 0.3, W.wood, { r: 0.03 }); lamp(k, x, 0.29, z - 0.14, 0.95); } k.box(g + U / 2, 0, z + 0.02, U + 0.02, 0.035, 0.36, W.stone, { r: 0.015 });
    return k;
  }

  const WORLDS = Object.keys(STYLE).filter(k => !STYLE[k].base), RELIC = 23;                    // RELIC: height of a ring on the shelf, px

  // ── drawing ─────────────────────────────────────────────────────────────
  // Shadows: every piece flattened along 16 rays of a soft sun and 24 of the sky, onto the floor and the back wall.
  const KEY = norm([-0.5, 0.56 * CP + 0.78 * SP, -0.56 * SP + 0.78 * CP]), GOLD = PI * (3 - sqrt(5));
  const RAYS = (() => { const X = norm(cross([0, 1, 0], KEY)), Y = cross(KEY, X); return range(16, i => { const r = 0.17 * sqrt((i + 0.5) / 16), t = i * GOLD; return [norm(add(KEY, add(mul(X, r * cos(t)), mul(Y, r * sin(t))))), 6 / 255]; }).concat(range(24, i => { const y = sqrt(1 - (i + 0.5) / 24 * 0.94), r = sqrt(1 - y * y); return [[r * cos(i * GOLD), y, r * sin(i * GOLD)], 3 / 255]; })); })();
  const available = () => CharRig.available(), cache = {}, meshes = {};
  let flat = null;
  function draw(w, h, rect, fn) {                             // fn(renderer, camera) on a clean w x h canvas; rect: left, bottom, width, height in units
    const r = CharRig.renderer(); if (!r) return null; const cv = r.domElement, cw = cv.width, ch = cv.height, q = min(2, 4096 / max(w, h)), W = round(w * q), H = round(h * q), cam = new THREE.OrthographicCamera(rect[0], rect[0] + rect[2], rect[1] + rect[3], rect[1], 0.1, 60);
    cam.position.set(0, 30 * SP, 30 * CP); cam.lookAt(0, 0, 0); cam.updateMatrixWorld(); r.setSize(max(W, cw), max(H, ch), false); r.setScissorTest(false); r.setViewport(0, 0, W, H); r.clear(); fn(r, cam);
    const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(cv, 0, cv.height - H, W, H, 0, 0, w, h); r.setSize(cw, ch, false); return CharRig.available() ? c : null;
  }
  const sceneOf = list => { const s = new THREE.Scene(); s.matrixWorldAutoUpdate = false; for (const m of list) { const a = skinned(m, ['b'], [[0, 0, 0]]); a.skeleton.bones[0].matrixWorld.identity(); s.add(a); } return s; }, drop = s => s.children.forEach(m => m.skeleton.dispose());
  function shot(list, rect, scale) { const w = ceil(rect[2] * UNIT * scale), h = ceil(rect[3] * UNIT * scale), s = sceneOf(list), c = draw(w, h, rect, (r, cam) => r.render(s, cam)); drop(s); return c; }
  function shadow(items, rect, scale, zb, wall) {                    // items: [{ geo, x, z }]; onto the floor or the back wall
    const w = ceil(rect[2] * UNIT * scale / 2), h = ceil(rect[3] * UNIT * scale / 2), s = new THREE.Scene();
    // custom blending, one + one, depth less: by number, the bundle does not carry three's names for them
    flat = flat || new THREE.ShaderMaterial({ vertexShader: `uniform vec3 uD; uniform float uWall, uZ; uniform vec4 uR; void main() { vec3 p = (modelMatrix * vec4(position, 1.0)).xyz; p -= uD * (uWall > 0.5 ? (p.z - uZ) / uD.z : max(p.y, 0.0) / uD.y); gl_Position = vec4((p.x - uR.x) / uR.z * 2.0 - 1.0, (p.y * ${CP.toFixed(6)} - p.z * ${SP.toFixed(6)} - uR.y) / uR.w * 2.0 - 1.0, 0.0, 1.0); }`,
      fragmentShader: 'uniform float uA; void main() { gl_FragColor = vec4(0.0, 0.0, 0.0, uA); }', uniforms: { uD: { value: new THREE.Vector3() }, uA: { value: 0 }, uWall: { value: 0 }, uZ: { value: 0 }, uR: { value: rect } }, side: THREE.DoubleSide, transparent: true, blending: 5, blendSrc: 201, blendDst: 201, depthFunc: 2 });
    const u = flat.uniforms; u.uZ.value = zb; u.uR.value = rect; for (const i of items) { const m = new THREE.Mesh(i.geo, flat); m.position.set(i.x, 0, i.z); m.frustumCulled = false; s.add(m); } s.updateMatrixWorld();
    return draw(w, h, rect, (r, cam) => { u.uWall.value = wall; for (const [d, a] of RAYS) { if (wall && d[2] < 0.12) continue; u.uD.value.set(...d); u.uA.value = a; r.clearDepth(); r.render(s, cam); } });
  }
  const boundsOf = pos => { const b = [99, 99, -99, -99]; for (let i = 0; i < pos.length; i += 3) { const x = pos[i], y = pos[i + 1] * CP - pos[i + 2] * SP; b[0] = min(b[0], x); b[1] = min(b[1], y); b[2] = max(b[2], x); b[3] = max(b[3], y); } return [b[0] - 0.02, b[1] - 0.02, b[2] - b[0] + 0.04, b[3] - b[1] + 0.04]; };

  // What a room needs sculpted: its floor, its walls and one mesh for each different piece.
  const jobsOf = (id, world) => { const R = ROOMS[id], out = [[id + ':floor@' + world, () => floorParts(id, look(world))], [id + ':wall@' + world, () => wallParts(id, look(world))], [id + ':front@' + world, () => frontParts(id, look(world))]]; for (const t of R.things) { const key = keyOf(t, world); if (!out.some(o => o[0] === key)) out.push([key, () => { const k = bench(look(world), 7 + t[0].length); PIECES[t[0]].make(k, t[3] || {}); return k; }]); } return out; };
  const keyOf = (t, world) => t[0] + JSON.stringify(t[3] || 0) + '@' + world;
  function* sculptJob(make) { const k = make(); yield; const d = weld(yield* sculptor(k.parts, 1), k.shared); return { d, k }; }
  const running = {};
  // Sculpt and draw for about ms milliseconds and stop; returns how many steps are still to do.
  function prepareStep(id, world, scale, ms = 6) {
    if (ROOMS[id].map) return HallRig.prepareStep(id, scale, ms);
    const full = id + '@' + world + '@' + scale; if (cache[full]) return 0; const t0 = performance.now(), jobs = jobsOf(id, world); let left = 1;
    for (const [key, make] of jobs) { if (meshes[key]) continue; left++; while (performance.now() - t0 < ms) { const j = running[key] || (running[key] = sculptJob(make)), r = j.next(); if (r.done) { const { d, k } = r.value; if (key.includes(':floor@')) for (let i = 2; i < d.pos.length; i += 3) d.pos[i] /= SP; meshes[key] = { geo: geometry(d), rect: boundsOf(d.pos), lamps: k.lamps, view: k.view, slots: k.slots, flames: k.flames, verts: d.pos.length / 3 }; delete running[key]; left--; break; } } }
    while (left === 1 && performance.now() - t0 < ms) { const j = running[full] || (running[full] = compose(id, world, scale)), r = j.next(); if (!r.done) continue; delete running[full]; if (!r.value) return 1; cache[full] = r.value; scrap(); return 0; }
    return left;
  }
  function room(id, world, scale) { if (!available()) return null; if (ROOMS[id].map) return HallRig.room(id, scale); const full = id + '@' + world + '@' + scale; if (!cache[full]) prepareStep(id, world, scale, 1e9); return cache[full] || null; }

  function* compose(id, world, scale) {                              // pauses after every picture
    yield;
    const R = ROOMS[id], W = look(world), [w, h] = R.size, U = TILE / UNIT, X = w * U, zb = -h * DZ, fl = meshes[id + ':floor@' + world], wl = meshes[id + ':wall@' + world], fr = meshes[id + ':front@' + world], rect = [-X / 2 - 0.23, -0.02, X + 0.46, h * U + highOf(id) * CP + 0.08], px = (x, y) => ({ x: (x + X / 2) * UNIT, y: h * TILE - y * UNIT });   // unit x, screen up -> px from the floor's top left
    const box_ = q => { const p = px(q[0], q[1] + q[3]); return { x: p.x, y: p.y, w: ceil(q[2] * UNIT * scale) / scale, h: ceil(q[3] * UNIT * scale) / scale }; }, frame = box_(rect);
    const items = R.things.map(t => { const P = PIECES[t[0]], m = meshes[keyOf(t, world)], cx = (t[1] + P.size[0] / 2 - w / 2) * U; let z = (t[2] + P.size[1] - h) * DZ - 0.12; if (P.back && t[2] === 0) { m.deep = m.deep || depthOf(m.geo); z = zb + m.deep + 0.07; } return { id: t[0], name: P.name, tx: t[1], ty: t[2], tw: P.size[0], th: P.size[1], m, geo: m.geo, x: cx, z }; });
    const base = shot([fl.geo, wl.geo], rect, scale); yield; const sh = []; for (const wall of [0, 1]) { sh.push(shadow(items, rect, scale, zb + 0.05, wall)); yield; } if (!base || !sh[0] || !sh[1]) return null; const g = base.getContext('2d'), S = scale;
    const clip = (x, y, a, b, fn) => { g.save(); g.setTransform(S, 0, 0, S, -frame.x * S, -frame.y * S); g.beginPath(); g.rect(x, y, a, b); g.clip(); fn(); g.restore(); };
    clip(0, 0, w * TILE, h * TILE, () => g.drawImage(sh[0], frame.x, frame.y, frame.w, frame.h)); clip(0, 8 - plan(id).wall, w * TILE, plan(id).wall - 8, () => { g.globalAlpha = 0.75; g.drawImage(sh[1], frame.x, frame.y, frame.w, frame.h); });
    // the corner along the walls, and daylight falling in from windows and door
    clip(0, 0, w * TILE, h * TILE, () => { for (const [x0, y0, x1, y1, a] of [[0, 0, 0, 20, 0.3], [0, 0, 14, 0, 0.26], [w * TILE, 0, w * TILE - 12, 0, 0.16]]) { const q = g.createLinearGradient(x0, y0, x1, y1); q.addColorStop(0, 'rgba(24,14,26,' + a + ')'); q.addColorStop(1, 'rgba(24,14,26,0)'); g.fillStyle = q; g.fillRect(0, 0, w * TILE, h * TILE); } });
    const sun = document.createElement('canvas'), q4 = 4; sun.width = w * TILE / q4; sun.height = h * TILE / q4; { const s = sun.getContext('2d'); s.scale(1 / q4, 1 / q4); const beam = (x0, x1, y0, y1, lean, a) => { for (const e of [0, 4, 8, 12]) { const q = s.createLinearGradient(0, y0, 0, y1); q.addColorStop(0, 'rgba(255,240,196,' + a * 0.3 + ')'); q.addColorStop(1, 'rgba(255,240,196,0)'); s.fillStyle = q; s.beginPath(); s.moveTo(x0 + e, y0); s.lineTo(x1 - e, y0); s.lineTo(x1 - e + lean, y1); s.lineTo(x0 + e + lean, y1); s.fill(); } };
      for (const v of wl.view) { const p = px(v[0], 0); beam(p.x - 8, p.x + v[2] * UNIT + 8, 0, 120, 30, world === 'selene' ? 0.4 : 0.8); } beam(R.door * TILE - 8, (R.door + 1) * TILE + 8, h * TILE, h * TILE - 92, 0, 1); }
    const lights = [], fires = [], put = (l, x, z) => { const p = px(l[0] + x, l[1] * CP - (l[2] + z) * SP); lights.push({ x: p.x, y: p.y, foot: p.y + l[1] * CP * UNIT, r: l[3] }); }; for (const l of [...wl.lamps, ...fr.lamps]) put(l, 0, 0);
    items.push({ id: 'front', m: fr, geo: fr.geo, x: 0, z: 0, tx: 0, ty: h, tw: w, th: 0, front: 1 }); const things = []; for (const i of items) { const at_ = px(i.x, -i.z * SP), q = i.m.rect, c = i.m[scale] || (i.m[scale] = shot([i.geo], q, scale)), o = { x: q[0] * UNIT, y: -(q[1] + q[3]) * UNIT, w: ceil(q[2] * UNIT * scale) / scale, h: ceil(q[3] * UNIT * scale) / scale }; if (!i.front) for (const l of i.m.lamps) put(l, i.x, i.z); if (!c) return null; const spot = l => ({ x: at_.x + l[0] * UNIT, y: at_.y - (l[1] * CP - l[2] * SP) * UNIT }), slots = i.m.slots.map(spot), flames = i.m.flames.map(f => ({ ...spot([f[0], 0.12, 0.09]), f })); things.push({ id: i.id, name: i.name, tx: i.tx, ty: i.ty, tw: i.tw, th: i.th, x: at_.x, y: at_.y + (i.front ? 30 : 0), top: -o.y, canvas: c, draw: (ctx, x, y, t = 0) => { ctx.drawImage(c, x + at_.x + o.x, y + at_.y + o.y, o.w, o.h); flames.forEach((f, n) => flame(ctx, x + f.x, y + f.y, f.f, t, n)); slots.forEach((q, n) => { const a = api.found.includes(WORLDS[n]) && LandmarkRig.relic(WORLDS[n], scale, RELIC); if (a) a.draw(ctx, x + q.x, y + q.y - RELIC / 2); }); } }); yield;
      if (flames.length) fires.push({ x: at_.x, y: at_.y - 14 }); if (slots.length) { for (const w of api.found) { LandmarkRig.relic(w, scale, RELIC); yield; } BldgRig.release(); } }
    const night = nightOf(W, { x: -0.2 * UNIT, y: frame.y, w: w * TILE + 0.4 * UNIT, h: h * TILE - frame.y + 12 }, lights, wl.view.map(v => { const p = px(v[0], (v[1] + v[3]) * CP - zb * SP); return [p.x, p.y, v[2] * UNIT, v[3] * CP * UNIT, v[4] * UNIT, v[5] * UNIT]; }));
    const bytes = [base, sun, night.map, night.glow, ...new Set(things.map(t => t.canvas))].reduce((a, c) => a + c.width * c.height * 4, 0), verts = fl.verts + wl.verts + fr.verts + [...new Set(items.map(i => i.m))].reduce((a, m) => a + m.verts, 0);
    return { id, world, scale, plan: plan(id), views: viewports(id).map(v => { const p = px(v.x, (v.y + v.h) * CP - zb * SP); return { x: p.x, y: p.y, w: v.w * UNIT, h: v.h * CP * UNIT }; }), box: { x: frame.x, y: frame.y, w: frame.w, h: h * TILE - frame.y + 12 }, things, lights, bytes, verts, draw: (ctx, x, y, k = 0) => { ctx.drawImage(base, x + frame.x, y + frame.y, frame.w, frame.h); if (k < 1) { ctx.save(); ctx.globalCompositeOperation = 'soft-light'; ctx.globalAlpha = 1 - k; ctx.drawImage(sun, x, y, w * TILE, h * TILE); ctx.restore(); } }, drawNight: (ctx, x, y, k, t = 0) => {
      ctx.save(); ctx.imageSmoothingEnabled = true; ctx.globalAlpha = k; if (k > 0) for (const [c, op] of [[night.map, 'multiply'], [night.glow, 'lighter']]) { ctx.globalCompositeOperation = op; ctx.drawImage(c, x + night.x, y + night.y, night.w, night.h); }
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.5 + 0.3 * k; for (const f of fires) { const q = 1 + 0.06 * sin(t * 5.3) + 0.04 * sin(t * 12.1 + 1); ctx.drawImage(night.fire, x + f.x - 58 * q, y + f.y - 46 * q, 116 * q, 92 * q); } ctx.restore();
    } };
  }
  function depthOf(geo) { const p = geo.getAttribute('position').array; let d = 0; for (let i = 2; i < p.length; i += 3) d = min(d, p[i]); return -d; }
  // One tongue of flame, base in the middle of its foot: breathes and sways, never jumps.
  function flame(ctx, x, y, [, h0, r0, c], t, n) {
    const r = r0 * UNIT, h = h0 * CP * UNIT * (1 + 0.1 * sin(t * 5.3 + n * 2.1) + 0.06 * sin(t * 12.1 + n * 0.7)), s = r * (0.5 * sin(t * 3.1 + n * 1.7) + 0.2 * sin(t * 7.3 + n)); ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(x + s, y - h);
    ctx.bezierCurveTo(x + r * 0.35 + s * 0.5, y - h * 0.62, x + r * 1.15, y - h * 0.42, x + r, y - r * 0.5); ctx.bezierCurveTo(x + r * 0.9, y + r * 0.35, x - r * 0.9, y + r * 0.35, x - r, y - r * 0.5); ctx.bezierCurveTo(x - r * 1.15, y - h * 0.42, x - r * 0.35 + s * 0.5, y - h * 0.62, x + s, y - h); ctx.fill();
  }
  // Lamplight: one small picture to multiply over everything in the room, one to add on top.
  const NIGHT = { mira: [124, 110, 154], cinder: [150, 118, 130], sorn: [132, 114, 146], dusk: [112, 118, 166], vesper: [116, 128, 154], selene: [106, 112, 150] };
  function nightOf(W, f, lights, views) {
    const m = 4, { x, y, w, h } = f, mk = () => { const c = document.createElement('canvas'); c.width = ceil(w / m); c.height = ceil(h / m); const g = c.getContext('2d'), sx = c.width / w, sy = c.height / h; g.setTransform(sx, 0, 0, sy, -x * sx, -y * sy); return [c, g]; }, [map, a] = mk(), [glow, b] = mk(), L = W.lamp, warm = L.map(v => lerp(v, 1, 0.24));
    a.fillStyle = 'rgb(' + NIGHT[W.base || W.world] + ')'; a.fillRect(x, y, w, h); a.globalCompositeOperation = 'screen'; b.globalCompositeOperation = 'lighter';
    const pool = (g, px, py, rx, ry, k) => { g.save(); g.translate(px, py); g.scale(rx, ry); const q = g.createRadialGradient(0, 0, 0, 0, 0, 1); for (const [t, v] of [[0, 1], [0.25, 0.72], [0.5, 0.36], [0.75, 0.11], [1, 0]]) q.addColorStop(t, 'rgba(' + warm.map(c => round(c * 255)) + ',' + v * k + ')'); g.fillStyle = q; g.fillRect(-1, -1, 2, 2); g.restore(); };
    for (const l of lights) { const r = 104 + 66 * l.r; pool(a, l.x, lerp(l.y, l.foot, 0.45), r, r * 0.86, min(0.95, 0.42 + 0.3 * l.r)); pool(b, l.x, l.y, 20 + 22 * l.r, 20 + 20 * l.r, 0.24); }
    a.globalCompositeOperation = 'source-over'; a.fillStyle = 'rgba(26,30,66,0.86)'; a.beginPath(); for (const [x, y, w, h, top, foot] of views) { const p = { x: top, y: top * CP }, q = { x: foot, y: foot * CP }; a.roundRect(x, y, w, h, [p, p, q, q]); } a.fill();
    const fire = document.createElement('canvas'); fire.width = 58; fire.height = 46; const f_ = fire.getContext('2d'), q = f_.createRadialGradient(0, 0, 0, 0, 0, 1); f_.setTransform(29, 0, 0, 23, 29, 23); q.addColorStop(0, 'rgba(255,150,50,.5)'); q.addColorStop(1, 'rgba(255,110,30,0)'); f_.fillStyle = q; f_.fillRect(-1, -1, 2, 2); return { map, glow, fire, x, y, w, h };
  }
  // Meshes are only needed until a room is drawn; its pictures go when you leave.
  function scrap() { for (const k in meshes) { meshes[k].geo.dispose(); delete meshes[k]; } for (const k in running) delete running[k]; if (flat) { flat.dispose(); flat = null; } }
  function forget() { for (const k in cache) delete cache[k]; scrap(); HallRig.forget(); }

  const api = { available, add: addRoom, plan, room, prepareStep, forget, found: [], ROOMS, PIECES, WORLDS, TILE, jobs: jobsOf, sculpt: k => weld(CharRig.clay.sculpt(k.parts, 1), k.shared) };
  return api;
})();
if (typeof module !== 'undefined' && module.exports) module.exports = RoomRig;
