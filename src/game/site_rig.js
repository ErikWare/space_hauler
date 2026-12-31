// site_rig.js — the heavy body sites as real 3D models: rocks, wrecks and temples, the buildings grown into them, their turrets.
//
// A model here is an entry of StationRig: the same parts, view (32 degrees), light and shader, and the same picture that is kept
// until it changes. MODELS holds them all. A site is put together from them by data (content/sites.js), so many sites share few meshes.
// Load it after station_rig.js.
//
//   const p = SiteRig.create('launcher', { zoom: 0.7 });  // StationRig's object, plus what is below. zoom: px per world unit
//   p.aim = angle;                                   // turrets: where the head points, screen angle, y down
//   p.damage = 0.5; p.stripped = 1;                  // 0..1; stripped: the armour is gone, the works lie open
//   p.hold = 1;                                      // 0..1: the shield stands
//   p.alarm = 1;                                     // eyes and lamps go from green to red
//   p.destroy();                                     // blows up; then its ruin stands there
//   SiteRig.render([p, ...], zoom, dpr); p.draw(ctx, x, y);
//   SiteRig.reel(id, px).draw(ctx, x, y, angle)      // small things that fly: every direction painted once, shared by all
//   SiteRig.cable(ctx, from, to, o)                  // the cable from a source to what it feeds, points in px
//
// kind: body (stands still, blocks shots, others stand on it: lift is how high, in half widths; holds: flat enough for a building; stuff: rock, hull or stone), building, turret, thing (the one thing to do at a site without guns), flyer.
const SiteRig = (() => {
  'use strict';
  const { sin, cos, PI, max, min, hypot, floor, abs, atan2, sqrt, round, ceil } = Math, TAU = PI * 2, { clamp, lerp, ss, add, mul } = CharRig.clay;
  const { RAD, at, oval, move, shift, around, two, orb, drum, glow, tip, gem, seam, lobe, box, soft, arc } = StationRig.kit;

  // ── materials ───────────────────────────────────────────────────────────
  // The builders nobody has met: dark basalt, pale bone, brass, acid green light. Never cyan (the player) or violet (Nox).
  const ACID = 0xa6f02a, MATS = {
    stone: [0x86796c, 'paint', 0.2, 0.9, 0.05], stone2: [0x6b625e, 'paint', 0.2, 0.9, 0.05], basalt: [0x46434c, 'paint', 0.42, 0.7, 0.16], basalt2: [0x5b5860, 'paint', 0.4, 0.8, 0.14],
    bone: [0xdccfb0, 'paint', 0.42, 0.55, 0.05], bone2: [0xb7a685, 'paint', 0.36, 0.8, 0.07], brass: [0xd0a04a, 'metal', 0.66, 0.35, 0.05], trim: [0xd0a04a, 'metal', 0.66, 0.35, 0.05], steel: [0x8d8272, 'metal', 0.56, 0.5, 0.05], dark: [0x35323a, 'metal', 0.45, 0.5, 0.06], hole: [0x0b0c08, 'hole', 0.1, 0], gem: [0x86d21c, 'gem', 0.9, 0, 0.12], ore: [0xf0a42c, 'gem', 0.95, 0, 0.1], case: [0xcc5a22, 'paint', 0.5, 0.5, 0.08],
    acid: glow(ACID, 'steady'), vein: glow(ACID, 'vein', 0.2), veil: glow(0x7ac41e, 'vein', 0.7), eye: glow(0xc4ff4a, 'eye'), alarm: glow(0xff2a20, 'alarm'), win0: glow(ACID, 'window', 0), win1: glow(0xd6ff7a, 'window', 0.3), win2: glow(ACID, 'window', 0.6), win3: glow(0xe6ffa0, 'window', 0.85), bea0: glow(ACID, 'beacon', 0), bea1: glow(ACID, 'beacon', 0.5),
  };

  // ── shapes ──────────────────────────────────────────────────────────────
  const wild = n => { const v = sin(n * 127.1 + 11.7) * 43758.5453; return v - floor(v); };
  const hexa = (r, a = 0) => Array.from({ length: 6 }, (_, i) => [r * cos((a + i * 60) * RAD), r * sin((a + i * 60) * RAD)]);
  const column = (x, z, r, y0, y1, k = 0, o) => ['plate', { m: k % 3 ? 'basalt' : 'basalt2', at: [x, 0, z], rot: [0, wild(k) * 14 - 7, 0], y: [y0, y1], b: min(0.018, r * 0.16), shape: hexa(r * 0.97, 30), ...o }];
  // A stand of six sided columns, high in the middle, ragged at the edge: what every building grows out of.
  const stand = (R, r, h, seed, o = {}) => { const out = [], n = ceil(R / r / 1.5) + 1; for (let q = -n; q <= n; q++) for (let s = -n; s <= n; s++) { const x = r * 1.74 * (q + s / 2), z = r * 1.5 * s, d = hypot(x, z) / R, k = wild(q * 7.3 + s * 3.1 + seed); if (d > 1 - k * 0.16) continue; out.push(column(x, z, r, -0.16 - 0.1 * k, h * (1 - 0.75 * d * d) - (o.rough || 0.09) * k * (0.35 + d), q * 5 + s * 11 + seed)); } return out; };
  // A rib: a bent horn of bone, thick at the foot. a: direction, r0 foot, r1 how far it bows out, r2 where the tip ends.
  const rib = (a, r0, r1, r2, y, h, w = 0.05, m = 'bone') => move([['tube', { m, r: [w, w * 0.24], pts: [[r0, y, 0], [r1, y + h * 0.36, 0], [r1 * 0.94, y + h * 0.72, 0], [r2, y + h, 0]] }], ['lathe', { m: 'brass', axis: 'y', at: [r0, y, 0], seg: 12, prof: [[-0.03, w * 1.1], [-0.01, w * 1.5], [0.025, w * 1.45], [0.04, w * 1.05], [0.04, 0]] }]], a);
  const hoop = (m, r, y, w = 0.02, p = [0, 0, 0]) => ['tube', { m, closed: 1, r: w, pts: Array.from({ length: 14 }, (_, i) => add(at(r, i * 360 / 14, y), p)) }];
  const collar = (r, y, h = 0.05, m = 'brass') => ['lathe', { m, axis: 'y', seg: 28, prof: [[y - h, r * 0.9], [y - h, r * 1.04], [y - h * 0.3, r * 1.08], [y + h * 0.3, r * 1.08], [y + h, r], [y + h, r * 0.8], [y + h, 0]] }];
  // A plate of bone armour on a ball: from longitude a over w degrees, latitudes lo to hi, ending in a point below.
  const scale = (R, a, w, lo, hi, c = [0, 0, 0]) => ['tube', { m: 'bone', r: [w * R / 105, w * R / 170], flat: 0.42, pts: [lo, lerp(lo, hi, 0.35), lerp(lo, hi, 0.7), hi].map(t => [c[0] + R * cos(t * RAD) * cos(a * RAD), c[1] + R * sin(t * RAD), c[2] + R * cos(t * RAD) * sin(a * RAD)]) }];
  // Rubble: the stump of a stand, broken ribs, splinters. What is left of any building.
  const rubble = (R, r, seed) => ({ kind: 'ruin', parts: [...stand(R, r, 0.1, seed, { rough: 0.22 }), ...around(5, seed * 40, (a, i) => move([['tube', { m: 'bone2', r: [0.05, 0.028], pts: [[R * 0.6, 0, 0], [R * 0.72, 0.1 + 0.1 * wild(i + seed), 0.02], [R * 0.7, 0.16 + 0.2 * wild(i * 3 + seed), 0.05]] }]], a)),
    ...around(9, 13 * seed, (a, i) => tip([['plate', { m: i % 3 ? 'dark' : 'steel', y: [-0.02, 0.02], b: 0.006, shape: [[-0.1, -0.05], [0.04, -0.08], [0.11, 0.02], [-0.03, 0.07]] }]], [wild(i + seed) * 80 - 40, a, wild(i * 5 + seed) * 60 - 20], at(R * (0.25 + 0.65 * wild(i * 2 + seed)), a, 0.07))), orb('veil', 0.06, [0.05, 0.06, 0.02], { halo: 0.2 }), ['lathe', { m: 'dark', axis: 'y', seg: 14, prof: [[0, 0.24], [0.1, 0.22], [0.13, 0.17, 'hole'], [0.03, 0.12, 'hole'], [0.03, 0]] }]], groups: [] });

  // ── stone ───────────────────────────────────────────────────────────────
  const lattice = (x, y, z) => { let n = x * 374761393 + y * 668265263 + z * 2147483647 | 0; n = Math.imul(n ^ n >>> 13, 1274126177); return ((n ^ n >>> 16) >>> 0) / 4294967295; };
  const noise = (x, y, z) => { const i = floor(x), j = floor(y), k = floor(z); let u = x - i, v = y - j, w = z - k; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w); const f = (a, b) => lerp(lattice(i, j + a, k + b), lattice(i + 1, j + a, k + b), u); return lerp(lerp(f(0, 0), f(1, 0), v), lerp(f(0, 1), f(1, 1), v), w); };
  // Struck faces, lumps, ridges and craters. size: how far the stone reaches along x, y, z. pits: [direction x, y, z, size]. flat: the height above which the top is worn level, for a building.
  const relief = (seed, amp, size, pits, flat) => { const cuts = Array.from({ length: 22 }, (_, i) => { const y = 1 - 2 * (i + 0.5) / 22, q = sqrt(1 - y * y), a = i * 2.4 + seed, n = [q * cos(a), y, q * sin(a)]; return [...n, hypot(n[0] * size[0], n[1] * size[1], n[2] * size[2]) * (0.8 + 0.16 * wild(i + seed))]; }), P = pits.map(([x, y, z, r]) => { const l = hypot(x, y, z); return [x / l, y / l, z / l, r]; }); return (x, y, z) => {
    const l = hypot(x, y, z) || 1, a = x + seed, b = y + seed * 1.7, c = z - seed; let h = amp * ((noise(a * 2.1, b * 2.1, c * 2.1) - 0.5) * 1.5 + (0.5 - abs(noise(a * 4.3, b * 4.3, c * 4.3) - 0.5) * 2) * 0.55 + (noise(a * 9, b * 9, c * 9) - 0.5) * 0.36 + (noise(a * 19, b * 19, c * 19) - 0.5) * 0.2), s = 1; for (const q of cuts) { const d = x * q[0] + y * q[1] + z * q[2]; if (d > q[3]) s = min(s, q[3] / d); } h += (s - 1) * l;
    for (const p of P) { const d = hypot(x / l - p[0], y / l - p[1], z / l - p[2]) / p[3]; if (d < 1.5) h += p[3] * (d < 1 ? (d * d - 1) * 0.3 + 0.07 : 0.07 * (1.5 - d) * 2); }
    if (flat) h = lerp(h, min(h, (flat / max(0.05, y) - 1) * l), ss(flat * 0.5, flat * 0.95, y)); return h; }; };
  const crust = (parts, seed, o) => ({ kind: 'body', stuff: 'rock', holds: o.holds, still: 1, grain: 0.62, relief: relief(seed, o.amp || 0.13, o.size, o.pits, o.flat), parts, groups: [], lift: o.lift || 0.3, width: o.width || 270, solid: o.solid || 0.78 });
  const outcrop = (a, r, y, seed, n = 5) => shift(stand(0.13 + n * 0.012, 0.055, 0.16, seed, { rough: 0.14 }), at(r, a, y));

  // ── the wrecks: ships of five known classes, each broken in three and taken over ───────────
  // The parts of a real ship, those between x0 and x1, turned to rust; ribs and torn plates show where it broke.
  const soot = h => { const c = [h >> 16 & 255, h >> 8 & 255, h & 255], g = (c[0] + c[1] + c[2]) / 3, k = c[2] > c[0] ? 0.74 : 0.55; return c.reduce((s, v, i) => s * 256 + round(lerp(v, g * [1.12, 0.98, 0.9][i], k) * 0.84), 0); };   // cold colours fade more: cyan is the player's, violet Nox's
  const rusty = ship => { const m = { ...MATS }; for (const [k, v] of Object.entries({ ...ShipRig.FAMILIES[ship.family].mats, ...ship.mats })) if (!m[k] || k === 'trim' || k === 'steel' || k === 'dark') m[k] = [soot(v[0]), 'rust', 0.3, 1, 0.16]; m.lamp = [0x2a2420, 'glass', 0.5, 0]; m.jet = m.jetwall = [0x14100e, 'hole', 0.1, 0]; m.brass = MATS.brass; m.line = [0x9c8f78, 'rust', 0.3, 1, 0.1]; m.tear = [soot(0xb27c52), 'rust', 0.3, 1, 0.16]; return m; };
  const chunk = (ship, x0, x1, k, lost) => ship.parts.flatMap(([t, o], n) => {
    if (lost.includes(n)) return []; const keep = x => x > x0 + 0.03 && x < x1 - 0.03, far = t === 'lathe' && !o.axis ? (min(...o.prof.map(p => p[0])) + max(...o.prof.map(p => p[0]))) / 2 : 0, mid = (x0 + x1) / 2, slide = p => [(p[0] - mid) * k, p[1] * k, p[2] * k], spots = o.each ? o.each.map(e => e.slice(0, 3)) : [o.at || [0, 0, 0]];
    if (t === 'hull') { const S = o.secs, cut = x => { let i = 0; while (i < S.length - 2 && x > S[i + 1][0]) i++; const f = (x - S[i][0]) / (S[i + 1][0] - S[i][0]); return S[i].map((v, c) => c ? lerp(v, S[i + 1][c], f) : x); }, a = max(x0, S[0][0]), b = min(x1, S[S.length - 1][0]), secs = [cut(a), ...S.filter(s => s[0] > a + 0.01 && s[0] < b - 0.01), cut(b)].map(s => [(s[0] - mid) * k, s[1] * k, s[2] * k, s[3] * k]);
      return [[t, { ...o, bands: [], port: undefined, secs, cols: [a, ...o.cols.filter(x => x > a + 0.04 && x < b - 0.04), b].map(x => (x - mid) * k), cap: 'hole' }]]; }
    if (t === 'studs' || t === 'tube' || t === 'dome' || o.on) return []; if (t === 'plate' && !o.each && !o.at && Array.isArray(o.shape)) { const c = o.shape.reduce((s, p) => s + p[0], 0) / o.shape.length; if (!keep(c)) return []; return [[t, { ...o, y: o.y.map(v => v * k), shape: o.shape.map(([x, z]) => [(clamp(x, x0, x1) - mid) * k, z * k]).filter((p, i, a) => !i || p[0] !== a[i - 1][0] || p[1] !== a[i - 1][1]) }]]; }
    const left = spots.filter(p => keep(p[0] + far)); return left.map(p => { const q = { ...o, each: undefined, repeat: undefined, at: slide(p) }; if (q.y) q.y = q.y.map(v => v * k); if (Array.isArray(q.shape)) q.shape = q.shape.map(([x, z]) => [x * k, z * k]); if (q.prof) q.prof = q.prof.map(([a, r, m]) => [a * k, r * k, m]); if (q.r && typeof q.r === 'number') q.r *= k; if (q.len) q.len *= k; if (q.rivets) q.rivets = undefined; return [t, q]; });
  });
  const torn = (x, s, hw, up, seed) => [...[0, 1, 2].map(i => ['tube', { m: i ? 'dark' : 'tear', closed: 1, r: 0.022, pts: Array.from({ length: 12 }, (_, j) => { const a = j * TAU / 12; return [x + s * (0.03 + i * 0.085), up * sin(a) * (1 - i * 0.12), hw * 0.96 * cos(a) * (1 - i * 0.1)]; }) }]),
    ...around(11, 0, (a, i) => { const L = 0.07 + 0.2 * wild(i + seed), y = up * 1.2 * sin(a * RAD), z = hw * cos(a * RAD); return tip([['plate', { m: i % 2 ? 'tear' : 'steel', y: [-0.009, 0.009], b: 0.003, shape: [[-0.03, -0.075], [L * 0.7, -0.05], [L, 0.01], [L * 0.5, 0.03], [L * 0.62, 0.075], [-0.03, 0.075]].map(([u, v]) => [u * s, v]) }]], [90 - a, 0, (wild(i * 3 + seed) - 0.3) * 40 * s * (y > 0 ? 1 : -1)], [x, y, z]); })];
  // Alien growth over a dead hull: a stand of basalt pushed through the deck, clamps of bone, a vein of light.
  const taken = (x, z, y, seed, R = 0.2) => [...shift(stand(R, 0.075, 0.13, seed), [x, y + 0.06, z])], gash = (x, y, z, w, turn) => [['plate', { m: 'hole', at: [x, y, z], rot: [0, turn, 0], y: [-0.02, 0.012], b: 0.003, shape: [[-w, -0.03], [-w * 0.4, -0.1], [w * 0.3, -0.06], [w, 0], [w * 0.4, 0.09], [-w * 0.3, 0.05]] }], ...[-0.45, 0, 0.45].map(f => ['tube', { m: 'steel', r: 0.012, pts: [add([x, y + 0.012, z], at(1, -turn).map((v, i) => v * w * f + (i === 2 ? -0.08 : 0))), add([x, y + 0.012, z], at(1, -turn).map((v, i) => v * w * f + (i === 2 ? 0.08 : 0)))] }])], clamp3 = (x, w, h) => ['tube', { m: 'bone', r: [0.045, 0.02], pts: [[x, -0.12, w * 1.02], [x + 0.02, h * 0.7, w * 1.12], [x, h * 1.25, w * 0.62], [x - 0.02, h * 1.35, w * 0.18]] }];
  // One of the three pieces of a ship: from x0 to x1 of its hull, torn where another piece belongs. All classes have the same width and height, so every ground takes every class.
  // [class, where the stern begins, where it breaks twice, where the bow ends, numbers of the parts that are gone]
  const WRECKS = { krag: ['krag_carrier', -0.98, -0.36, 0.3, 1, []], vex: ['vex_carrier', -0.98, -0.34, 0.3, 1, [17, 19, 20, 21, 22]], nox: ['nox_carrier', -0.98, -0.32, 0.26, 1, [14]], hauler: ['npc_hauler', -0.62, -0.12, 0.34, 1, []], pirate: ['pirate_carrier', -0.62, -0.14, 0.36, 0.95, [17, 18, 19, 21, 22, 28, 30, 31]] };
  const PIECE = { bow: { i: 3, width: 260, lift: 0.25, solid: 0.62 }, mid: { i: 2, holds: 1, width: 290, lift: 0.25, solid: 0.7 }, stern: { i: 1, holds: 1, width: 260, lift: 0.27, solid: 0.72 } };
  const wreck = (key, what) => {
    const [id, ...cuts] = WRECKS[key], lost = cuts.pop(), ship = ShipRig.SHIPS[id], { i, ...o } = PIECE[what], x0 = cuts[i - 1], x1 = cuts[i], mid = (x0 + x1) / 2, S = ship.parts.find(p => p[0] === 'hull')[1].secs, seed = i * 3 + id.length;
    const cut = x => { let n = 0; while (n < S.length - 2 && x > S[n + 1][0]) n++; const f = clamp((x - S[n][0]) / (S[n + 1][0] - S[n][0]), 0, 1); return [lerp(S[n][1], S[n + 1][1], f), lerp(S[n][2], S[n + 1][2], f)]; }, wide = max(...S.filter(q => q[0] > x0 && q[0] < x1).map(q => q[1]), cut(mid)[0]), k = min(1.74 / (x1 - x0), 0.66 / wide), here = x => cut(mid + x / k).map(v => v * k);
    const cuff = x => clamp3(x, here(x)[0] * 0.98, here(x)[1]), deck = here(0)[1], on = { bow: -0.1, mid: 0.05, stern: 0.4 }[what], half = (x1 - x0) / 2 * k;
    return { kind: 'body', stuff: 'hull', still: 1, family: ship.family, mats: rusty(ship), parts: [...chunk(ship, x0, x1, k, lost), ...[[-half, -1], [half, 1]].filter((e, n) => i !== (n ? 3 : 1)).flatMap(([x, s]) => torn(x, s, ...here(x), seed + s)), ...taken(on, 0, deck - 0.06, seed, 0.3), ...gash(on + (i === 3 ? 0.42 : -0.5), deck + 0.03, 0.18, 0.17, 24 * i - 40), cuff(on + 0.38 * (half / 0.87)), cuff(on - 0.42 * (half / 0.87))], groups: [], ...o };
  };

  // ── turrets ─────────────────────────────────────────────────────────────
  const socketRing = (R, y) => [['lathe', { m: 'dark', axis: 'y', seg: 32, prof: [[y - 0.16, R * 1.12, 'basalt'], [y - 0.05, R * 1.16, 'brass'], [y - 0.02, R * 1.2, 'brass'], [y + 0.02, R * 1.16, 'dark'], [y + 0.03, R * 0.9, 'dark'], [y + 0.03, 0]] }], ...around(10, 0, (a, i) => [orb('win' + i % 4, 0.024, at(R * 1.17, a, y - 0.09))])];
  const tube5 = (z, y, L, r) => [['lathe', { m: 'dark', at: [0, y, z], seg: 16, prof: [[-0.3, 0], [-0.3, r * 0.8], [-0.24, r], [-0.05, r, 'brass'], [0.0, r * 1.08, 'brass'], [0.04, r, 'dark'], [L - 0.05, r, 'brass'], [L - 0.04, r * 1.12, 'brass'], [L, r * 1.1, 'hole'], [L, r * 0.78, 'hole'], [L - 0.12, r * 0.7, 'hole'], [L - 0.12, 0]] }], ['lathe', { m: 'bone', at: [0, y, z], seg: 12, prof: [[L - 0.13, r * 0.6], [L - 0.05, r * 0.42, 'acid'], [L - 0.01, r * 0.16, 'acid'], [L + 0.005, 0]] }]];

  const MODELS = {
    // ── bodies ──
    rock_table: crust([...shift([lobe('stone', 0.84, 0.4, 0.62)], [0, 0, 0]), ...shift([lobe('stone2', 0.42, 0.34, 0.4)], [-0.42, -0.08, 0.26]), ...shift([lobe('stone', 0.44, 0.3, 0.36)], [0.42, -0.1, -0.2]), ...outcrop(158, 0.66, 0.2, 3, 7), ...outcrop(-32, 0.62, 0.2, 5, 5)], 1.3, { holds: 1, size: [0.88, 0.4, 0.66], pits: [[0.2, 0.5, 0.85, 0.34], [-0.8, 0.35, 0.5, 0.26], [0.85, 0.45, 0.2, 0.22], [0.5, 0.2, 0.9, 0.16]], flat: 0.3, lift: 0.27, width: 290 }),
    rock_long: crust([...tip([lobe('stone2', 0.92, 0.33, 0.44)], [0, 12, 0]), ...shift([lobe('stone', 0.46, 0.38, 0.42)], [-0.36, 0.02, -0.06]), ...shift([lobe('stone', 0.32, 0.26, 0.3)], [0.5, -0.08, 0.2]), ...outcrop(8, 0.62, 0.17, 8, 6)], 4.1, { holds: 1, size: [0.92, 0.4, 0.5], pits: [[0.6, 0.6, 0.7, 0.24], [-0.6, 0.5, 0.7, 0.3], [0.1, 0.3, 0.95, 0.2], [-0.95, 0.3, 0.1, 0.24]], width: 300, solid: 0.62 }),
    rock_tall: crust([lobe('stone2', 0.66, 0.62, 0.58), ...shift([lobe('stone', 0.5, 0.4, 0.46)], [0.36, -0.22, 0.2]), ...shift([lobe('stone', 0.44, 0.36, 0.4)], [-0.42, -0.26, 0.1]), ...outcrop(215, 0.3, 0.52, 5, 7)], 7.7, { holds: 1, size: [0.76, 0.6, 0.62], pits: [[0.1, 0.55, 0.8, 0.3], [-0.6, 0.1, 0.8, 0.24], [0.8, 0.3, 0.5, 0.2]], amp: 0.2, width: 230, solid: 0.72 }),
    rock_ball: crust([lobe('stone', 0.8, 0.66, 0.74)], 2.9, { size: [0.8, 0.66, 0.74], pits: [[0.4, 0.6, 0.7, 0.42], [-0.7, 0.5, 0.5, 0.26], [-0.1, 0.1, 1, 0.24], [0.9, 0.1, 0.3, 0.3], [-0.2, 0.95, 0.1, 0.2]], amp: 0.2, width: 130, solid: 0.76 }),
    rock_shard: crust([...tip([lobe('stone2', 0.8, 0.36, 0.4)], [0, -25, 18]), ...shift([lobe('stone', 0.36, 0.3, 0.32)], [-0.36, -0.12, 0.2]), gem('gem', 20, 26, 0.24, 0.12, 0.62, 0.12), gem('gem', 80, 38, 0.2, 0.12, 0.44, 0.09), gem('gem', -40, 20, 0.34, 0.16, 0.4, 0.08), gem('gem', 170, 22, 0.12, 0.08, 0.5, 0.09)], 9.2, { size: [0.78, 0.42, 0.44], pits: [[-0.5, 0.6, 0.6, 0.3], [0.5, -0.1, 0.9, 0.2]], amp: 0.2, width: 170, solid: 0.6 }),

    rock_slab: crust([lobe('stone2', 0.9, 0.2, 0.6), ...shift([lobe('stone', 0.72, 0.17, 0.5)], [0.1, 0.2, -0.06]), ...shift([lobe('stone2', 0.4, 0.14, 0.3)], [-0.5, -0.16, 0.2]), ...outcrop(196, 0.6, 0.24, 11, 6)], 5.6, { holds: 1, size: [0.9, 0.34, 0.62], pits: [[0.7, 0.5, 0.6, 0.22], [-0.5, 0.6, 0.6, 0.2]], flat: 0.3, lift: 0.27, width: 280, solid: 0.72 }),
    rock_arch: crust([...two(s => shift([lobe(s > 0 ? 'stone' : 'stone2', 0.34, 0.52, 0.36)], [s * 0.5, 0.02 * s, 0])), ...tip([lobe('stone', 0.66, 0.2, 0.27)], [0, 0, 5], [0, 0.56, -0.02]), ...shift([lobe('stone2', 0.3, 0.24, 0.3)], [0.62, -0.28, 0.22]), ...outcrop(180, 0.52, 0.42, 6, 5)], 6.3, { size: [0.84, 0.76, 0.4], pits: [[0.7, 0.3, 0.6, 0.24], [-0.7, 0.1, 0.7, 0.26]], amp: 0.17, width: 250, solid: 0.72, lift: 0.46 }),
    rock_twin: crust([...shift([lobe('stone', 0.5, 0.44, 0.46)], [-0.42, 0, 0.05]), ...shift([lobe('stone2', 0.42, 0.4, 0.4)], [0.46, 0.06, -0.08]), ...tip([lobe('stone2', 0.44, 0.2, 0.24)], [0, 0, 4]), gem('ore', 95, 40, 0.1, 0.16, 0.34, 0.07), gem('ore', 70, 60, 0.04, 0.18, 0.28, 0.05)], 8.4, { size: [0.88, 0.46, 0.48], pits: [[-0.7, 0.5, 0.6, 0.3], [0.8, 0.5, 0.5, 0.26], [-0.3, 0.2, 0.9, 0.18]], amp: 0.16, width: 250, solid: 0.7 }),
    rock_spire: crust([...tip([lobe('stone2', 0.36, 0.92, 0.36)], [0, 0, -7], [0, 0.18, -0.02]), ...shift([lobe('stone', 0.5, 0.36, 0.42)], [0.22, -0.4, 0.14]), ...shift([lobe('stone', 0.36, 0.42, 0.32)], [-0.34, -0.3, 0.06]), ...outcrop(20, 0.34, -0.04, 13, 6)], 3.3, { size: [0.6, 1, 0.5], pits: [[0.3, 0.1, 0.9, 0.2], [-0.6, 0.3, 0.7, 0.2]], amp: 0.2, width: 210, solid: 0.68, lift: 0.1 }),

    ...Object.fromEntries(Object.keys(WRECKS).flatMap(c => Object.keys(PIECE).map(p => [c + '_' + p, wreck(c, p)]))),

    // the living temple: a hall between ribs, basalt steps, an eye over the door that is shut
    temple: { kind: 'body', stuff: 'stone', pace: 6, width: 330, lift: 0.1, solid: 0.72, mid: 0.2, parts: [
      ...[[-0.3, -0.14, 0.94, 'basalt'], [-0.15, 0, 0.78, 'basalt2'], [-0.01, 0.1, 0.6, 'basalt']].map(([y0, y1, R, m]) => ['plate', { m, y: [y0, y1], b: 0.018, slope: 0.012, shape: oval(R, R * 0.72, 12), frame: [0.03, 'brass', m] }]), ['lathe', { m: 'basalt', axis: 'y', flat: 1, twist: 1, seg: 9, sq: [1, 0.74], prof: [[-0.72, 0], [-0.52, 0.3], [-0.28, 0.86]] }],
      ...shift([lobe('basalt2', 0.42, 0.42, 0.3)], [0, 0.18, -0.12]), ...[-0.42, -0.25, -0.08, 0.09, 0.26, 0.43].flatMap((x, i) => two(z => [['tube', { m: i % 2 ? 'bone2' : 'bone', r: [0.05, 0.022], pts: [[x, 0.04, z * 0.4 - 0.1], [x * 1.04, 0.3, z * 0.46 - 0.1], [x * 0.96, 0.62, z * 0.33 - 0.1], [x * 0.84, 0.8 - abs(x) * 0.22, z * 0.03 - 0.1]] }]])),
      ['tube', { m: 'bone', r: [0.05, 0.05], pts: [[-0.46, 0.66, -0.1], [-0.2, 0.8, -0.1], [0.2, 0.8, -0.1], [0.46, 0.66, -0.1]] }],
      ['lathe', { m: 'brass', axis: 'z', at: [0, 0.4, 0.24], seg: 30, prof: [[0, 0.2, 'dark'], [0, 0.26], [0.05, 0.26], [0.07, 0.2, 'hole'], [0.03, 0.17, 'hole'], [0.03, 0]] }], orb('eye', 0.13, [0, 0.4, 0.24], { seg: 18, halo: 0.36 }), orb('hole', 0.05, [0, 0.4, 0.34], { sq: [0.4, 1.2] }),
      ...two(s => shift(stand(0.15, 0.06, 0.34, 3 + s), [s * 0.66, 0.05, 0.12])), ...two(s => [orb('win0', 0.05, [s * 0.66, 0.43, 0.12], { halo: 0.2 })]), ...around(7, 25, (a, i) => [['plate', { m: 'win' + i % 4, at: [0.76 * cos(a * RAD), -0.07, 0.55 * sin(a * RAD)], rot: [0, -a, -90], y: [0, 0.02], b: 0.004, shape: box(-0.03, 0.03, -0.05, 0.05) }]], 150),
    ], groups: [] },
    // two tusks and a keystone: shots pass under it, ships do not
    gate: { kind: 'body', stuff: 'stone', pace: 5, width: 200, lift: 0.1, solid: 0.55, mid: 0.4, parts: [
      ...two(s => [...shift(stand(0.26, 0.08, 0.2, 5 + s), [s * 0.62, -0.05, 0]), ['tube', { m: 'bone', r: [0.13, 0.05], pts: [[s * 0.62, 0.02, 0], [s * 0.86, 0.5, 0], [s * 0.66, 1, 0], [s * 0.16, 1.24, 0]] }], ['tube', { m: 'vein', r: [0.016, 0.01], pts: [[s * 0.6, 0.16, 0.12], [s * 0.84, 0.52, 0.11], [s * 0.64, 0.96, 0.09]] }], ...[[0.78, 0.3, 22], [0.78, 0.72, -24]].map(([x, y, t]) => ['lathe', { m: 'brass', axis: 'y', at: [s * x, y, 0], rot: [0, 0, -s * t], seg: 18, prof: [[-0.04, 0.1], [-0.04, 0.14], [0.04, 0.13], [0.04, 0.09], [0.04, 0]] }])]),
      ['lathe', { m: 'brass', axis: 'z', at: [0, 1.22, -0.05], seg: 24, prof: [[0, 0], [0, 0.17], [0.1, 0.17], [0.12, 0.12, 'hole'], [0.08, 0]] }], orb('eye', 0.09, [0, 1.22, 0.05], { seg: 14, halo: 0.3 }),
    ], groups: [] },

    // a small hall under a shell of bone, a lamp behind its door
    shrine: { kind: 'body', stuff: 'stone', pace: 6, width: 220, lift: 0.1, solid: 0.72, mid: 0.2, parts: [
      ...[[-0.24, -0.08, 0.92, 'basalt2'], [-0.1, 0.06, 0.74, 'basalt']].map(([y0, y1, R, m]) => ['plate', { m, y: [y0, y1], b: 0.018, slope: 0.014, shape: oval(R, R * 0.86, 8), frame: [0.035, 'brass', m] }]), ['lathe', { m: 'basalt', axis: 'y', flat: 1, seg: 8, prof: [[-0.66, 0], [-0.46, 0.3], [-0.22, 0.84]] }],
      ...shift([lobe('basalt2', 0.5, 0.52, 0.46)], [0, 0.12, -0.06]), ...[-62, -24, 14, 52, 128, 166, 204, 242].map((a, i) => scale(0.54, a, 34, -12, 82, [0, 0.14, -0.06])), ['lathe', { m: 'brass', axis: 'y', at: [0, 0.68, -0.06], seg: 18, prof: [[-0.05, 0.16], [0, 0.18], [0.04, 0.12], [0.16, 0.03, 'acid'], [0.2, 0]] }], orb('bea1', 0.045, [0, 0.9, -0.06], { halo: 0.26 }),
      ['lathe', { m: 'brass', axis: 'z', at: [0, 0.22, 0.36], seg: 22, sq: [0.8, 1.15], prof: [[0, 0.2, 'dark'], [0, 0.22], [0.07, 0.21], [0.08, 0.15, 'hole'], [0.01, 0.14, 'hole'], [0.01, 0]] }], orb('veil', 0.1, [0, 0.2, 0.37], { halo: 0.34 }), ...around(6, 0, (a, i) => [orb('win' + i % 4, 0.03, at(0.8, a, 0.0))]),
    ], groups: [] },
    // a leaning stone needle between two horns, an eye in its head
    pylon: { kind: 'body', stuff: 'stone', pace: 6, width: 130, lift: 0.1, solid: 0.62, mid: 0.6, parts: [
      ...stand(0.66, 0.17, 0.1, 24), ['plate', { m: 'basalt2', y: [0, 1.5], b: 0.03, slope: 0.2, shape: oval(0.36, 0.3, 4), frame: [0.05, 'brass', 'basalt'] }], ...two(s => [['tube', { m: 'bone', r: [0.12, 0.03], pts: [[s * 0.44, 0.02, 0.05], [s * 0.6, 0.6, 0.05], [s * 0.46, 1.2, 0.04], [s * 0.24, 1.6, 0]] }]]),
      ['tube', { m: 'vein', r: [0.03, 0.016], pts: [[0, 0.16, 0.31], [0.03, 0.6, 0.26], [-0.02, 1.02, 0.2]] }], ['lathe', { m: 'brass', axis: 'y', at: [0, 1.48, 0], seg: 14, prof: [[-0.05, 0.12], [0, 0.17], [0.06, 0.14], [0.08, 0]] }], orb('eye', 0.11, [0, 1.62, 0.02], { seg: 14, halo: 0.36 }),
    ], groups: [] },
    // the ribs of something very large, a way of stone laid through them
    spine: { kind: 'body', stuff: 'stone', pace: 6, width: 340, lift: 0.08, solid: 0.6, mid: 0.2, parts: [
      ['plate', { m: 'basalt', y: [-0.12, 0], b: 0.016, slope: 0.012, shape: soft(-0.94, 0.94, -0.22, 0.22, 0.12), frame: [0.03, 'brass', 'basalt2'] }], ['lathe', { m: 'basalt2', axis: 'x', flat: 1, seg: 7, at: [0, -0.16, 0], prof: [[-0.86, 0], [-0.6, 0.16], [0, 0.26], [0.6, 0.18], [0.88, 0]] }],
      ...[-0.8, -0.54, -0.27, 0, 0.27, 0.54, 0.8].flatMap((x, i) => { const h = 0.72 - 0.42 * x * x; return two(z => [['tube', { m: i % 2 ? 'bone2' : 'bone', r: [0.05, 0.018], pts: [[x, -0.06, z * 0.2], [x * 1.03, h * 0.42, z * 0.42], [x * 1.02, h * 0.84, z * 0.32], [x, h, z * (i === 3 ? 0.12 : 0.05)]] }]]); }),
      ...[-0.66, -0.4, -0.13, 0.14, 0.41, 0.67].map(x => ['lathe', { m: 'bone', axis: 'x', at: [x, 0.02, 0], seg: 10, prof: [[-0.07, 0.03], [-0.05, 0.08], [0.05, 0.08], [0.07, 0.03]] }]), ['tube', { m: 'vein', r: 0.016, pts: [[-0.8, 0.1, 0], [-0.3, 0.12, 0.02], [0.3, 0.12, -0.02], [0.8, 0.1, 0]] }], orb('eye', 0.075, [0.98, 0.06, 0], { halo: 0.24 }), orb('win0', 0.045, [-0.98, 0.04, 0], { halo: 0.16 }),
    ], groups: [] },
    // steps round an empty middle: something is kept here
    altar: { kind: 'body', stuff: 'stone', holds: 1, pace: 6, width: 230, lift: 0.18, solid: 0.76, mid: 0.1, parts: [
      ...[[-0.2, -0.04, 0.95, 'basalt'], [-0.06, 0.07, 0.76, 'basalt2'], [0.05, 0.17, 0.55, 'basalt']].map(([y0, y1, R, m]) => ['plate', { m, y: [y0, y1], b: 0.016, slope: 0.012, shape: oval(R, R, 12), frame: [0.03, 'brass', m] }]), ['lathe', { m: 'basalt2', axis: 'y', flat: 1, twist: 1, seg: 9, prof: [[-0.6, 0], [-0.42, 0.34], [-0.18, 0.88]] }],
      ...around(5, 126, (a, i) => rib(a, 0.72, 0.86, 0.56, -0.02, 0.62 + 0.1 * (i % 2), 0.06, i % 2 ? 'bone2' : 'bone'), 288), ...around(10, 18, (a, i) => [orb('win' + i % 4, 0.026, at(0.66, a, 0.09))]),
    ], groups: [] },

    // ── what there is to do at a site without guns ──
    // a round lid in a brass ring: opens its scales over a lit shaft
    hatch: { kind: 'thing', pace: 2, width: 96, mid: 0.1, parts: [...stand(0.92, 0.17, 0.08, 51), ['lathe', { m: 'brass', axis: 'y', seg: 30, prof: [[0.06, 0.7], [0.16, 0.74], [0.24, 0.7], [0.26, 0.6, 'dark'], [0.2, 0.52, 'hole'], [0.05, 0.5, 'veil'], [0.05, 0]] }], orb('acid', 0.16, [0, 0.06, 0], { halo: 0.7 }), ...around(8, 0, (a, i) => [orb('bea' + i % 2, 0.05, at(0.68, a, 0.25), { halo: 0.16 })])],
      groups: [{ tag: 'lids', parts: [...around(7, 0, a => [['tube', { m: 'bone', r: [0.17, 0.05], flat: 0.4, pts: [at(0.5, a, 0.24), at(0.3, a, 0.36), at(0.05, a, 0.42)] }]]), orb('brass', 0.1, [0, 0.42, 0])] }, { tag: 'armour', parts: around(7, 0, a => [['tube', { m: 'bone', r: [0.15, 0.04], flat: 0.4, pts: [at(0.62, a, 0.22), at(0.84, a, 0.44), at(0.86, a, 0.74)] }]]) }] },
    // three horns that hold a dark lamp
    beacon: { kind: 'thing', pace: 1, width: 104, mid: 0.6, parts: [...stand(0.62, 0.16, 0.14, 53), collar(0.34, 0.2, 0.06), ...around(3, 90, a => [['tube', { m: 'bone', r: [0.1, 0.03], pts: [at(0.4, a, 0.1), at(0.52, a, 0.66), at(0.36, a, 1.2), at(0.16, a, 1.5)] }]]), ['lathe', { m: 'basalt2', axis: 'y', flat: 1, seg: 6, prof: [[0.16, 0.24], [0.6, 0.12], [0.7, 0.17, 'brass'], [0.76, 0.17, 'brass'], [0.78, 0]] }], orb('eye', 0.22, [0, 1.0, 0], { seg: 18, halo: 1.1 }), orb('bea0', 0.07, [0, 1.56, 0], { halo: 0.7 })],
      groups: [{ spin: 1.2, at: [0, 1.0, 0], parts: [hoop('brass', 0.32, 0, 0.026)] }] },
    // the recorder of a dead ship: an orange case on a torn strut, its lamp still blinks
    recorder: { kind: 'thing', pace: 1, width: 84, mid: 0.4, parts: [['plate', { m: 'steel', y: [-0.06, 0.08], b: 0.02, shape: [[-0.8, -0.5], [0.3, -0.66], [0.82, -0.2], [0.62, 0.5], [-0.3, 0.62], [-0.84, 0.2]] }], ...[[-0.36, 0.2], [0.36, 0.16], [0, -0.3]].map(([x, z]) => ['tube', { m: 'dark', r: 0.05, pts: [[x * 1.5, 0.06, z * 1.5], [x, 0.4, z]] }]), ['plate', { m: 'case', y: [0.36, 0.82], b: 0.05, shape: soft(-0.52, 0.52, -0.34, 0.34, 0.12, 3), frame: [0.05, 'steel', 'case'] }],
      ...[-0.3, 0.3].map(x => ['plate', { m: 'bone', y: [0.35, 0.84], b: 0.01, shape: box(x - 0.05, x + 0.05, -0.36, 0.36) }]), ['tube', { m: 'dark', r: 0.025, pts: [[0.4, 0.8, -0.2], [0.46, 1.2, -0.22], [0.44, 1.5, -0.3]] }], orb('eye', 0.1, [0, 0.92, 0], { halo: 0.6 }), orb('bea0', 0.055, [0.44, 1.52, -0.3], { halo: 0.5 })], groups: [] },
    // a rich seam: crystals of ore out of a split rock; mined out, the split is left
    vein: { kind: 'thing', still: 1, width: 110, mid: 0.2, parts: [...shift([lobe('stone2', 0.72, 0.28, 0.5)], [0, 0, 0]), ...around(5, 20, (a, i) => tip([['plate', { m: 'stone', y: [-0.06, 0.1], b: 0.03, shape: [[-0.2, -0.12], [0.16, -0.16], [0.22, 0.08], [-0.12, 0.14]] }]], [wild(i) * 50 - 25, a, 30], at(0.5, a, 0.2))), ...around(4, 40, (a, i) => [gem('ore', a, 40, 0.3, 0.2, 0.2, 0.05)])],
      groups: [{ tag: 'armour', parts: [gem('ore', 0, 88, 0.0, 0.2, 0.95, 0.17), gem('ore', 40, 58, 0.14, 0.2, 0.75, 0.13), gem('ore', 160, 62, 0.12, 0.2, 0.7, 0.12), gem('ore', 270, 50, 0.16, 0.2, 0.6, 0.11), gem('ore', 100, 45, 0.2, 0.18, 0.6, 0.1), gem('ore', 215, 40, 0.2, 0.18, 0.5, 0.09)] }] },

    // ── buildings ──
    // a heart of acid light held in a hand of ribs; bone scales close it until the armour is gone
    generator: { kind: 'building', pace: 1.5, width: 150, mid: 0.25, socket: [0, 0.2, 0.3], parts: [
      ...stand(0.62, 0.13, 0.16, 2), collar(0.36, 0.2, 0.06), orb('acid', 0.27, [0, 0.5, 0], { seg: 20, halo: 0.62, prof: [-90, -60, -30, 0, 30, 60, 90].map(a => [0.27 * sin(a * RAD), 0.27 * cos(a * RAD)]) }), ...around(6, 30, a => rib(a, 0.46, 0.56, 0.1, 0.1, 0.86, 0.075)), ['lathe', { m: 'brass', axis: 'y', seg: 18, prof: [[0.9, 0.12], [0.94, 0.15], [1, 0.12], [1.04, 0.06, 'acid'], [1.12, 0.03, 'acid'], [1.14, 0]] }], orb('bea0', 0.04, [0, 1.14, 0], { halo: 0.3 }),
      ...around(3, 90, a => move([['tube', { m: 'dark', r: [0.06, 0.05], pts: [[0.4, 0.14, 0], [0.62, 0.16, 0], [0.76, 0.02, 0]] }], ['lathe', { m: 'brass', at: [0.6, 0.15, 0], seg: 12, prof: [[-0.03, 0.05], [-0.03, 0.085], [0.03, 0.085], [0.03, 0.05], [0.03, 0]] }]], a)),
    ], groups: [{ spin: 1.5, at: [0, 0.5, 0], parts: [hoop('brass', 0.37, 0, 0.026), ...around(4, 0, (a, i) => [orb('win' + i, 0.045, at(0.37, a), { halo: 0.13 })])] }, { tag: 'armour', parts: around(6, 0, a => [scale(0.42, a, 40, -14, 72, [0, 0.5, 0])]) }], ruin: rubble(0.62, 0.13, 2) },
    // half of a pair: a tuning fork of two horns with a spark between them
    twin: { kind: 'building', pace: 2, width: 124, mid: 0.4, tall: 1.12, socket: [0, 0.2, 0.3], parts: [
      ...stand(0.6, 0.15, 0.14, 6), collar(0.3, 0.2, 0.07), ['lathe', { m: 'dark', axis: 'y', seg: 20, prof: [[0.2, 0.26], [0.42, 0.2, 'brass'], [0.46, 0.22, 'brass'], [0.5, 0.18, 'dark'], [0.5, 0]] }],
      ...two(s => [['tube', { m: 'bone', r: [0.12, 0.035], pts: [[s * 0.12, 0.4, 0], [s * 0.46, 0.66, 0], [s * 0.48, 1.06, 0], [s * 0.2, 1.42, 0]] }], ['tube', { m: 'vein', r: 0.02, pts: [[s * 0.14, 0.5, 0.1], [s * 0.42, 0.7, 0.1], [s * 0.43, 1.02, 0.075]] }], orb('acid', 0.055, [s * 0.2, 1.42, 0], { halo: 0.24 })]), orb('eye', 0.13, [0, 0.86, 0], { seg: 16, halo: 0.42 }),
    ], groups: [{ spin: -1.9, at: [0, 0.86, 0], parts: [hoop('brass', 0.22, 0, 0.022)] }, { tag: 'armour', parts: [...around(5, 20, a => [scale(0.34, a, 52, -30, 60, [0, 0.34, 0])]), ...two(s => [['tube', { m: 'bone2', r: [0.15, 0.09], pts: [[s * 0.24, 0.46, 0], [s * 0.47, 0.68, 0], [s * 0.5, 0.9, 0]] }]])] }], ruin: rubble(0.6, 0.15, 6) },
    // the eye of the site: a leaning spire, a dish that never stops looking
    mast: { kind: 'building', width: 116, mid: 0.6, tall: 1.2, socket: [0, 0.1, 0.3], parts: [
      ...stand(0.58, 0.15, 0.2, 9), ['lathe', { m: 'basalt2', axis: 'y', flat: 1, seg: 6, prof: [[0.1, 0.24], [0.6, 0.15, 'basalt'], [1.12, 0.09, 'basalt'], [1.2, 0.13, 'brass'], [1.26, 0.13, 'brass'], [1.26, 0]] }], ...around(3, 30, a => [['tube', { m: 'bone', r: [0.055, 0.02], pts: [at(0.42, a, 0.1), at(0.28, a, 0.5), at(0.15, a, 0.98)] }]]), ...[0.42, 0.74].map(y => ['lathe', { m: 'brass', axis: 'y', seg: 18, prof: [[y - 0.03, 0.14], [y - 0.03, 0.2 - y * 0.05], [y + 0.03, 0.2 - y * 0.05], [y + 0.03, 0.12], [y + 0.03, 0]] }]), ...around(4, 10, (a, i) => [orb('win' + i, 0.03, at(0.16, a, 0.58))]),
    ], groups: [{ spin: 0.9, at: [0, 1.32, 0], parts: [['lathe', { m: 'bone', seg: 26, at: [0.04, 0.12, 0], rot: [0, 0, 14], prof: [[-0.06, 0.05, 'brass'], [0, 0.14], [0.1, 0.36], [0.13, 0.4, 'brass'], [0.15, 0.39, 'brass'], [0.13, 0.35, 'dark'], [0.05, 0.14, 'dark'], [0.04, 0]] }], ['tube', { m: 'brass', r: 0.018, pts: [[0.06, 0.14, 0], [0.38, 0.22, 0]] }], orb('eye', 0.085, [0.4, 0.225, 0], { seg: 14, halo: 0.34 }), ['lathe', { m: 'dark', axis: 'y', prof: [[-0.08, 0.08], [0.02, 0.08], [0.04, 0.05], [0.04, 0]] }]] }, { tag: 'armour', parts: around(5, 0, a => [scale(0.36, a, 50, -30, 66, [0, 0.24, 0])]) }], ruin: rubble(0.58, 0.15, 9) },
    // where the guards come from: a mound of cells, some lit, a mouth to the front
    hive: { kind: 'building', pace: 3, width: 190, mid: 0.2, socket: [0.3, 0.1, 0.4], mouth: [0, 0.16, 0.62], parts: [
      ...stand(0.86, 0.14, 0.12, 12), ...shift([lobe('basalt', 0.66, 0.56, 0.6)], [0, 0.12, -0.04]),
      ...[[0, 6, 16], [26, 7, 0], [50, 5, 20], [72, 2, 0]].flatMap(([lat, n, off], row) => around(row === 3 ? 3 : n * 2 - (row > 1 ? n - 3 : 0), off, (lon, i) => { if (row === 0 && abs(((lon - 90 + 540) % 360) - 180) < 34) return []; const lit = (i * 7 + row * 3) % 5; return StationRig.kit.onto([0.66, 0.56, 0.6], lat, lon, [['plate', { m: 'bone2', y: [-0.05, 0.05], b: 0.014, shape: hexa(0.125, 0), frame: [0.034, 'bone', lit < 2 ? 'win' + (i + row) % 4 : 'hole'] }]]).map(([t, o]) => [t, { ...o, at: add(o.at, [0, 0.12, -0.04]) }]); })),
      ['lathe', { m: 'bone', axis: 'z', at: [0, 0.16, 0.42], seg: 22, sq: [1.15, 0.85], prof: [[0, 0.3, 'dark'], [0.12, 0.29], [0.18, 0.26], [0.2, 0.2, 'hole'], [0.02, 0.17, 'hole'], [0.02, 0]] }], orb('veil', 0.13, [0, 0.16, 0.42], { halo: 0.4 }), ...around(7, 200, a => [['tube', { m: 'bone', r: [0.03, 0.006], pts: [[0.27 * cos(a * RAD), 0.16 - 0.2 * sin(a * RAD), 0.6], [0.23 * cos(a * RAD), 0.16 - 0.17 * sin(a * RAD), 0.7], [0.14 * cos(a * RAD), 0.16 - 0.1 * sin(a * RAD), 0.72]] }]], 220),
    ], groups: [{ tag: 'armour', parts: around(5, 195, (a, i) => rib(a, 0.74, 0.8, 0.14, 0.02, 0.82, 0.07, i % 2 ? 'bone2' : 'bone'), 190) }], ruin: rubble(0.8, 0.14, 12) },
    // three shafts, their noses in sight
    silo: { kind: 'building', pace: 4, width: 136, mid: 0.25, socket: [0, 0.1, 0.3], parts: [
      ...stand(0.68, 0.14, 0.14, 15), ...around(3, 30, (a, i) => shift([['lathe', { m: 'dark', axis: 'y', seg: 20, prof: [[0, 0.24, 'basalt2'], [0.3, 0.22, 'brass'], [0.36, 0.25, 'brass'], [0.42, 0.22, 'dark'], [0.7 + 0.12 * i, 0.21, 'brass'], [0.74 + 0.12 * i, 0.25, 'brass'], [0.8 + 0.12 * i, 0.24, 'hole'], [0.8 + 0.12 * i, 0.17, 'hole'], [0.6 + 0.12 * i, 0.16, 'hole'], [0.6 + 0.12 * i, 0]] }], ['lathe', { m: 'bone', axis: 'y', seg: 14, prof: [[0.6 + 0.12 * i, 0.13], [0.86 + 0.12 * i, 0.11, 'acid'], [0.9 + 0.12 * i, 0.09, 'bone'], [1.06 + 0.12 * i, 0]] }], ...around(4, 45, t => [orb('win' + (i + 1) % 4, 0.026, at(0.225, t, 0.54))])], at(0.3, a))),
      ['tube', { m: 'brass', closed: 1, r: 0.03, pts: Array.from({ length: 9 }, (_, i) => at(0.5 + 0.06 * cos(i * 40 * 3 * RAD - 90 * RAD), i * 40, 0.5)) }],
    ], groups: [{ tag: 'armour', parts: around(3, 90, a => move([['tube', { m: 'bone', r: [0.13, 0.05], flat: 0.5, pts: [[0.5, 0.06, 0], [0.56, 0.36, 0], [0.48, 0.7, 0], [0.36, 0.94, 0]] }]], a)) }], ruin: rubble(0.66, 0.14, 15) },
    // the heart of a fortress: a sun in a cage, four lids of bone shut over it until nothing guards it any more
    core: { kind: 'building', pace: 4, width: 250, mid: 0.3, socket: [0, 0.1, 0.4], parts: [
      ...stand(0.92, 0.12, 0.1, 21), ['lathe', { m: 'basalt2', axis: 'y', seg: 36, prof: [[-0.05, 0.66], [0.1, 0.62, 'brass'], [0.14, 0.64, 'brass'], [0.17, 0.6, 'basalt'], [0.24, 0.46, 'hole'], [0.16, 0.4, 'hole'], [0.16, 0]] }], ...around(12, 15, (a, i) => [orb('win' + i % 4, 0.026, at(0.63, a, 0.05))]),
      orb('acid', 0.33, [0, 0.52, 0], { seg: 26, halo: 0.86, prof: [-90, -70, -45, -20, 0, 20, 45, 70, 90].map(a => [0.33 * sin(a * RAD), 0.33 * cos(a * RAD)]) }), ...[[70, 30], [160, 60], [250, 20], [340, 50]].map(([a, w]) => seam('eye', [0, 0.52, 0], [0.335, 0.335, 0.335], [[60, a], [30, a + w], [0, a], [-30, a + w]], 0.018)),
      ...around(4, 45, a => rib(a, 0.72, 0.84, 0.2, 0.02, 1.16, 0.09)), ['lathe', { m: 'brass', axis: 'y', seg: 24, prof: [[1.08, 0.18], [1.12, 0.24], [1.18, 0.24], [1.22, 0.16, 'eye'], [1.3, 0.06, 'eye'], [1.32, 0]] }],
    ], groups: [{ spin: 0.7, at: [0, 0.52, 0], parts: [hoop('brass', 0.52, 0, 0.026), ...around(6, 0, (a, i) => tip([['plate', { m: 'bone', y: [-0.05, 0.05], b: 0.01, shape: [[-0.05, -0.05], [0.09, 0], [-0.05, 0.05]] }]], [0, -a, 0], at(0.55, a)))] }, { tag: 'lids', parts: around(8, 22, (a, i) => [scale(0.43, a, 36, -30, 80, [0, 0.52, 0])]) }, { tag: 'armour', parts: around(4, 0, a => [scale(0.46, a, 26, -34, 40, [0, 0.52, 0])]) }], ruin: rubble(0.88, 0.12, 21) },

    // ── turrets: a foot that stays, a head that turns ──
    launcher: { kind: 'turret', width: 150, mid: 0.2, socket: [0, 0.1, 0.4], parts: [...stand(0.66, 0.14, 0.14, 31), ...socketRing(0.36, 0.24)],
      groups: [{ aim: 1, at: [0, 0.27, 0], parts: [
        ['plate', { m: 'basalt2', y: [0, 0.2], b: 0.03, slope: 0.03, shape: soft(-0.36, 0.28, -0.24, 0.24, 0.1, 2), frame: [0.03, 'brass', 'basalt'] }], ...two(s => [...tube5(s * 0.17, 0.42, 0.5, 0.125), ...tube5(s * 0.17, 0.2, 0.56, 0.115)]), ['lathe', { m: 'brass', axis: 'z', at: [-0.12, 0.31, -0.33], seg: 16, prof: [[0, 0.06], [0, 0.12], [0.66, 0.12], [0.66, 0.06], [0.66, 0]] }],
        ['lathe', { m: 'brass', axis: 'y', at: [-0.14, 0.5, 0], seg: 18, prof: [[0, 0.12], [0.05, 0.13], [0.08, 0.1, 'hole'], [0.08, 0]] }], orb('eye', 0.085, [-0.14, 0.6, 0], { seg: 14, halo: 0.36 }), ['gun', { kind: 'turret', at: [0.34, 0.42, 0], len: 0.16, tip: 'brass' }] ] },
      { aim: 1, tag: 'armour', at: [0, 0.27, 0], parts: [...two(s => [['tube', { m: 'bone', r: [0.12, 0.03], flat: 0.55, pts: [[-0.4, 0.34, s * 0.12], [-0.16, 0.44, s * 0.36], [0.2, 0.42, s * 0.37], [0.62, 0.34, s * 0.27]] }], ['tube', { m: 'bone2', r: [0.06, 0.02], pts: [[-0.42, 0.42, s * 0.05], [-0.14, 0.62, s * 0.16], [0.16, 0.6, s * 0.18], [0.36, 0.52, s * 0.17]] }]])] }], ruin: rubble(0.64, 0.14, 31) },
    // a long throat of ribs that fills with light before it speaks
    ion: { kind: 'turret', width: 160, mid: 0.2, socket: [0, 0.1, 0.4], parts: [...stand(0.62, 0.13, 0.14, 35), ...socketRing(0.33, 0.24)],
      groups: [{ aim: 1, at: [0, 0.27, 0], parts: [
        ...shift([lobe('basalt2', 0.3, 0.2, 0.22)], [-0.12, 0.2, 0]), ['lathe', { m: 'brass', at: [0.08, 0.24, 0], seg: 22, prof: [[-0.04, 0.12], [-0.04, 0.19], [0.03, 0.19], [0.05, 0.13, 'dark'], [0.1, 0.11, 'dark'], [0.1, 0]] }], ['lathe', { m: 'vein', at: [0.16, 0.24, 0], seg: 14, prof: [[0, 0.055], [0.52, 0.035], [0.54, 0]] }],
        ...around(3, 90, a => [['tube', { m: 'bone', r: [0.05, 0.022], pts: [0.12, 0.3, 0.56, 0.84].map((x, i) => [x, 0.24 + [0.13, 0.17, 0.13, 0.05][i] * sin(a * RAD), [0.13, 0.17, 0.13, 0.05][i] * cos(a * RAD)]) }]]), ...[0.36, 0.56].map(x => ['lathe', { m: 'brass', at: [x, 0.24, 0], seg: 20, prof: [[-0.016, 0.1], [-0.016, 0.16 - x * 0.08], [0.016, 0.16 - x * 0.08], [0.016, 0.1]] }]),
        orb('eye', 0.1, [-0.2, 0.42, 0], { seg: 14, halo: 0.36 }), orb('gem', 0.075, [0.84, 0.24, 0]), ['gun', { kind: 'turret', at: [0.72, 0.24, 0], len: 0.14, tip: 'brass' }] ] },
      { aim: 1, tag: 'armour', at: [0, 0.27, 0], parts: [...two(s => [['tube', { m: 'bone', r: [0.13, 0.03], flat: 0.5, pts: [[-0.46, 0.2, s * 0.08], [-0.24, 0.3, s * 0.25], [0.06, 0.34, s * 0.23], [0.34, 0.3, s * 0.2]] }]]), ['tube', { m: 'bone2', r: [0.07, 0.02], pts: [[-0.44, 0.34, 0], [-0.62, 0.42, 0], [-0.8, 0.6, 0]] }]] }], ruin: rubble(0.6, 0.13, 35) },
    // a fist of short barrels
    flak: { kind: 'turret', width: 126, mid: 0.2, socket: [0, 0.1, 0.4], parts: [...stand(0.66, 0.16, 0.14, 39), ...socketRing(0.38, 0.24)],
      groups: [{ aim: 1, at: [0, 0.27, 0], parts: [
        ['lathe', { m: 'basalt2', axis: 'y', seg: 26, prof: [[0, 0.34], [0.1, 0.36, 'brass'], [0.14, 0.36, 'brass'], [0.3, 0.27, 'basalt'], [0.4, 0.14, 'basalt'], [0.42, 0]] }], ...[[0, 0.3, 0.44], [0.15, 0.24, 0.4], [-0.15, 0.24, 0.4], [0.09, 0.13, 0.42], [-0.09, 0.13, 0.42]].flatMap(([z, y, L]) => [['lathe', { m: 'dark', at: [0.16, y, z], rot: [0, -z * 60, 0], seg: 14, prof: [[0, 0.07], [0.16, 0.066, 'brass'], [0.17, 0.082, 'brass'], [0.22, 0.082, 'brass'], [0.23, 0.062, 'steel'], [L - 0.05, 0.062, 'brass'], [L - 0.04, 0.084, 'brass'], [L, 0.084, 'hole'], [L, 0.055, 'hole'], [L - 0.08, 0.05, 'hole'], [L - 0.08, 0]] }]]),
        orb('eye', 0.09, [-0.04, 0.42, 0], { seg: 14, halo: 0.34 }), ['gun', { kind: 'turret', at: [0.4, 0.22, 0], len: 0.2, tip: 'brass' }] ] },
      { aim: 1, tag: 'armour', at: [0, 0.27, 0], parts: [...two(s => [['tube', { m: 'bone', r: [0.13, 0.04], flat: 0.5, pts: [[-0.36, 0.1, s * 0.14], [-0.14, 0.26, s * 0.36], [0.16, 0.26, s * 0.38], [0.4, 0.18, s * 0.32]] }]]), ...[-30, 0, 30].map(a => ['tube', { m: 'bone2', r: [0.06, 0.012], pts: [at(0.3, 180 + a, 0.26), at(0.42, 180 + a, 0.4), at(0.44, 180 + a, 0.62)] }])] }], ruin: rubble(0.64, 0.16, 39) },

    // ── what flies ──
    missile: { kind: 'flyer', width: 46, mid: 0, parts: [['lathe', { m: 'bone', seg: 18, prof: [[-0.6, 0], [-0.6, 0.2, 'dark'], [-0.46, 0.26, 'brass'], [-0.4, 0.27, 'brass'], [-0.38, 0.23, 'bone'], [0.2, 0.25, 'brass'], [0.26, 0.27, 'brass'], [0.3, 0.24, 'eye'], [0.62, 0.17, 'eye'], [0.84, 0]] }], ...around(4, 45, a => tip([['plate', { m: 'bone2', y: [-0.03, 0.03], b: 0.01, shape: [[-0.62, 0.2], [-0.2, 0.2], [-0.5, 0.52], [-0.8, 0.52]] }]], [a, 0, 0]))], groups: [] },
    guard: { kind: 'flyer', width: 70, mid: 0, parts: [...shift([lobe('basalt2', 0.6, 0.26, 0.3)], [-0.05, 0, 0]), ['tube', { m: 'bone', r: [0.12, 0.03], pts: [[-0.5, 0.2, 0], [-0.1, 0.33, 0], [0.3, 0.24, 0], [0.62, 0.06, 0]] }], ...two(s => [['tube', { m: 'bone', r: [0.09, 0.02], flat: 0.6, pts: [[0.1, 0.06, s * 0.24], [-0.16, 0.16, s * 0.6], [0.2, 0.08, s * 0.86], [0.78, 0, s * 0.66]] }], ['tube', { m: 'bone2', r: [0.06, 0.015], pts: [[-0.3, 0.06, s * 0.2], [-0.6, 0.12, s * 0.5], [-0.92, 0.04, s * 0.5]] }], ['lathe', { m: 'brass', at: [-0.62, 0.02, s * 0.16], seg: 12, prof: [[-0.1, 0], [-0.1, 0.1, 'acid'], [-0.04, 0.12, 'brass'], [0.14, 0.1], [0.14, 0]] }]]), orb('eye', 0.12, [0.42, 0.14, 0], { seg: 14 }), ...two(s => [orb('win0', 0.05, [0.02, 0.24, s * 0.2])])], groups: [] },
  };
  { const all = {}; for (const id in MODELS) { const d = MODELS[id]; const skin = { family: 'krag', mats: MATS, light: ACID, beam: 0xc8ff50, veil: [0.32, 0.78, 0.06, 0.93, 1, 0.62], spill: 0x8ad81e, dock: [0, 0, 0], mid: 0, low: 0.6, rays: 20 }; all[id] = MODELS[id] = { ...skin, ...d }; if (d.ruin) { all[id + '_ruin'] = { ...skin, ...d.ruin, width: d.width, mid: d.mid }; } } StationRig.add(all); }

  // ── one thing of a site ─────────────────────────────────────────────────
  const FALL = 0.5;                                                   // seconds into the blast when the ruin takes the building's place
  class Piece {
    constructor(id, o = {}) { this.def = MODELS[id]; if (!this.def) throw Error('no site model ' + id); this.id = id; this.zoom = 1; this.scale = 1; this.whole = StationRig.create(id, { close: false }); this.ruin = null; this.gone = 0; this.stripped = 0; this.open = 1; this.damage = 0; this.hold = 0; this.alarm = 0; this.power = 1; this.aim = null; this.size = 1; Object.assign(this, o); if (o.heading) this.whole.heading = o.heading; }
    get width() { return this.def.width * this.size * this.zoom; }
    fire(angle) { this.whole.fire(angle); } hit(angle) { this.whole.hit(angle); }
    destroy(quiet) { if (this.gone) return; this.gone = quiet ? 9 : 1e-6; this.whole.destroy(); if (quiet) this.whole.blast = 9; if (MODELS[this.id].ruin) { this.ruin = StationRig.create(this.id + '_ruin', { close: false, heading: this.whole.heading }); this.ruin.damage = 0.6; } }
    advance(dt) {
      if (this.gone) this.gone += dt; const w = this.whole; w.damage = this.damage; w.hold += (this.hold - w.hold) * min(1, dt * 7); if (this.hold === 0 && w.hold < 0.02) w.hold = 0; w.alarm = this.alarm; w.power = this.power; if (this.aim !== null) w.aim = this.aim;
      const bare = this.stripped && this.open ? 3 : this.stripped ? 1 : this.open ? 2 : 0; if (this.bareness !== bare) { this.bareness = bare; w.bare = BARE[bare]; w.age = 9; } w.advance(dt); if (this.ruin) this.ruin.advance(dt);
    }
    // What is painted now: the building until its blast has hidden it, then the ruin with the rest of the blast over it.
    models(out) { this.whole.width = this.width; if (this.ruin) this.ruin.width = this.width; if (this.ruin && this.gone > FALL) out.push(this.ruin); if (this.gone < 3 || !this.ruin) out.push(this.whole); return out; }
    place(p) { this.whole.width = this.width; return this.whole.place(p[0], p[1] * (this.def.tall || 1), p[2]); }
    get top() { this.whole.width = this.width; return this.whole.point('top').y; }
    muzzle(angle) { this.whole.width = this.width; return this.whole.muzzle(angle) || { x: 0, y: 0 }; }
    draw(ctx, x, y) {
      const r = this.ruin && this.gone > FALL, f = r ? 1 - ss(FALL, FALL + 0.35, this.gone) : 1; let ok = r ? this.ruin.draw(ctx, x, y) : true;
      if (f > 0) { ctx.globalAlpha = f; ok = this.whole.draw(ctx, x, y) && ok; ctx.globalAlpha = 1; } return ok;
    }
    rest() { this.whole.rest(); if (this.ruin) this.ruin.rest(); }
  }
  const BARE = [null, ['armour'], ['lids'], ['armour', 'lids']], todo = [];
  const render = (list, zoom, dpr) => { todo.length = 0; for (const p of list) { p.zoom = zoom; p.models(todo); } return StationRig.render(todo, dpr); };

  // Small things that fly: STEPS directions of one model, painted once at one size.
  const STEPS = 32, reels = new Map();
  class Reel {
    constructor(id, px) { this.life = CharRig.revived(); this.pics = Array.from({ length: STEPS }, (_, i) => { const s = StationRig.create(id, { width: MODELS[id].width }); s.heading = -this.turn(i); s.px = px; return s; }); this.next = 0; }
    turn(i) { return -i * TAU / STEPS; }
    // Paints a few; true when all are there.
    step(n = 4) { for (let i = 0; i < n && this.next < STEPS; i++) { const s = this.pics[this.next]; if (!StationRig.render([s], s.px)) return false; if (s.pic) this.next++; } return this.next >= STEPS; }
    // angle: where the nose points on the screen
    draw(ctx, x, y, angle, k = 1) { const s = this.pics[0], a = -s.deck(angle), i = ((round(a / TAU * STEPS) % STEPS) + STEPS) % STEPS, q = this.pics[(STEPS - i) % STEPS]; ctx.save(); ctx.translate(x, y); ctx.scale(k, k); const ok = q.draw(ctx, 0, 0); ctx.restore(); return ok; }
  }
  function reel(id, px) { const k = id + '@' + px; let r = reels.get(k); if (!r || r.life !== CharRig.revived()) reels.set(k, r = new Reel(id, px)); return r; }

  // ── cables ──────────────────────────────────────────────────────────────
  // A cable hangs from one building to the next: dark hide, brass rings, light running to what it feeds. on: 0..1; cut: 0..1, how
  // far the darkness has run from the source; t: seconds; k: size. Points in px.
  function cable(ctx, a, b, { on = 1, cut = 0, t = 0, k = 1 } = {}) {
    const dx = b.x - a.x, dy = b.y - a.y, l = hypot(dx, dy) || 1, sag = min(46 * k, l * 0.16), P = u => [a.x + dx * u, a.y + dy * u + sag * 4 * u * (1 - u)], fall = u => dy + sag * 4 * (1 - 2 * u), line = (w, c) => { ctx.lineWidth = w * k; ctx.strokeStyle = c; ctx.stroke(); };
    const path = (u0, u1) => { const p = P(u0), q = P(u1), h = (u1 - u0) / 2; ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.quadraticCurveTo(p[0] + dx * h, p[1] + fall(u0) * h, q[0], q[1]); };   // it hangs in a parabola: one curve
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; path(0, 1); line(11, '#0b0a0d'); line(8, '#3a363c'); ctx.translate(-0.8 * k, -1.6 * k); line(3, '#6d665f'); ctx.translate(0.8 * k, 1.6 * k);
    if (on > 0.01 && cut < 1) { ctx.globalCompositeOperation = 'lighter'; path(cut, 1); line(20, `rgba(110,190,20,${0.13 * on})`); line(3.4, `rgba(150,230,40,${0.75 * on})`); ctx.setLineDash([10 * k, 30 * k]); ctx.lineDashOffset = -t * 90 * k; line(5, `rgba(228,255,150,${0.95 * on})`); ctx.setLineDash([]); ctx.globalCompositeOperation = 'source-over'; }
    const n = max(3, round(l / (34 * k))); ctx.lineCap = 'butt';   // the rings, all of one tone in one stroke across the cable
    for (const [w, y0, y1, c] of [[6, -6.5, 6.5, '#4a3516'], [4.4, -6, 5, '#c99a48'], [4.4, -5, -2.6, '#f0d08a']]) { ctx.beginPath(); for (let i = 1; i < n; i++) { const p = P(i / n), f = fall(i / n), m = hypot(dx, f) || 1, nx = -f / m * k, ny = dx / m * k; ctx.moveTo(p[0] + nx * y0, p[1] + ny * y0); ctx.lineTo(p[0] + nx * y1, p[1] + ny * y1); } line(w, c); }
    if (cut > 0 && cut < 1) { const p = P(cut); ctx.globalCompositeOperation = 'lighter'; const g = ctx.createRadialGradient(p[0], p[1], 0, p[0], p[1], 26 * k); g.addColorStop(0, 'rgba(255,255,220,1)'); g.addColorStop(0.3, 'rgba(255,170,60,.8)'); g.addColorStop(1, 'rgba(255,90,10,0)'); ctx.fillStyle = g; ctx.fillRect(p[0] - 26 * k, p[1] - 26 * k, 52 * k, 52 * k); }
    ctx.restore();
  }

  const names = ids => ids.flatMap(id => MODELS[id].ruin ? [id, id + '_ruin'] : [id]);
  return { create: (id, o) => new Piece(id, o), render, reel, cable, names, MODELS, ACID, available: StationRig.available, prepareStep: (ids, ms, close) => StationRig.prepareStep(names(ids), ms, close), drop: StationRig.drop };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = SiteRig;
