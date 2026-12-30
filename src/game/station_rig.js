// station_rig.js — space stations, outposts and alien bases as real 3D models, in the family of the ships.
//
// One table holds them all, StationRig.STATIONS, one entry each: kind (station, outpost or base), family (whose style and
// lamps), width, mid and tall (sizes), dock, and the shape. Nothing is read from an id. idx is the seat a station fills in
// CONFIG's list (stationIdx), which has its name and place; station_vex and station_nox have none: the game draws them until SH-41 is done.
// A new station: a seat in CONFIG, an entry here; check_station.js wants every seat filled and no two outlines alike.
// An entry is data: the ship rig's parts and materials, plus moving groups (turning ring, turrets,
// feelers) and lamps. ShipRig builds every mesh; this file adds the lamps, the states and a picture that is kept
// between redraws, since a station's picture does not change when the camera moves.
//
// Load it after char_rig.js and ship_rig.js.
//
//   if (StationRig.available()) {                      // false: no DOM, no WebGL2, context lost
//     const s = StationRig.create('station_vex', { width: 560 });   // width = what ART.draw() got: same pivot, same width
//     s.owner = 0x22cccc;                              // owner's colour on the rim lamps, null = the faction's own
//     s.dock = 1; s.alarm = 1; s.damage = 0.4; s.power = 0;   // 0..1, read every frame. power 0: defences down
//     s.aim = angle;                                   // turrets turn there; null: they sweep. Screen angle, y down
//     s.fire(angle); s.hit(angle);                     // turret shot; shield flash from that side
//     s.capture(0x22cccc);                             // new owner: a wave of light, lamps change colour, power returns
//     s.destroy();                                     // blows up and stays a wreck; or create with wreck: 1
//     s.advance(dt);
//     s.see = [left, top, right, bottom];              // optional: the screen, from the pivot; a larger station is drawn in part
//     StationRig.render([s, ...], zoom * dpr);         // once per frame, before or after ShipRig.render
//     s.draw(ctx, x, y);                               // false = draw the old picture
//     s.point('dock'), s.point('top'), s.muzzle(angle);   // px from the pivot: landing place, highest point (for the label), gun
//     s.rest();                                        // out of sight: frees its picture
//   }
//   StationRig.prepareStep(ids, ms, close);            // meshes a few ms at a time; render() builds what is missing at once
//   StationRig.drop((id, close) => ...); StationRig.release();   // frees meshes; frees the shared canvas when flight ends
//
// Units as for the ships: x = 0, z = 0 is the pivot, 1 = half the width, y up to the viewer, z down the screen.
// Angles are degrees on screen from +x, clockwise. A lamp is any part whose material is a 'glow' with a lamp code (LAMP).
const StationRig = (() => {
  'use strict';
  const { sin, cos, atan2, abs, min, max, sqrt, hypot, PI, exp, floor, ceil, round, pow } = Math, TAU = PI * 2, RAD = PI / 180;
  const { clamp, lerp, ss, add, sub, mul, cross, norm } = CharRig.clay, HAUL = ShipRig.FAMILIES.hauler.mats, SHARED = ShipRig.shared, { VERT, VERT_D, FRAG, VERT_S, FRAG_S, VERT_F, FRAG_F, FX, to, spot, beam } = SHARED;
  const rgb = h => [(h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255], wrap = a => { a = (a + PI) % TAU; return (a < 0 ? a + TAU : a) - PI; };

  // ── lamps ───────────────────────────────────────────────────────────────
  // The gloss of a glow material picks what the lamp does, its wear is the phase. steady is every ship lamp.
  const LAMP = { window: 1, beacon: 2, dock: 3, steady: 4, owner: 5, vein: 6, alarm: 7, eye: 8 };
  const glow = (colour, what, phase = 0) => [colour, 'glow', LAMP[what] / 10, phase];
  const lamps = (win, bea, dock) => { const m = { owner: glow(0xffffff, 'owner'), alarm: glow(0xff2a20, 'alarm') }; for (let i = 0; i < 4; i++) { m['win' + i] = glow(win, 'window', i / 4); m['bea' + i] = glow(bea, 'beacon', i / 4); } for (let i = 0; i < 12; i++) m['dock' + i] = glow(dock, 'dock', i / 12); return m; };

  // ── shapes for the data below ───────────────────────────────────────────
  const at = (r, a, y = 0) => [r * cos(a * RAD), y, r * sin(a * RAD)], box = (x0, x1, z0, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
  const oval = (rx, rz = rx, n = 28) => Array.from({ length: n }, (_, i) => [rx * cos(i * TAU / n), rz * sin(i * TAU / n)]);
  const soft = (x0, x1, z0, z1, c, n = 4) => [[x1 - c, z1 - c, 0], [x0 + c, z1 - c, 90], [x0 + c, z0 + c, 180], [x1 - c, z0 + c, 270]].flatMap(([x, z, a]) => Array.from({ length: n + 1 }, (_, i) => { const t = (a + 90 * i / n) * RAD; return [x + c * cos(t), z + c * sin(t)]; }));
  const arc = (r0, r1, a0, a1, n = 6) => { const p = []; for (let i = 0; i <= n; i++) { const q = at(r1, lerp(a0, a1, i / n)); p.push([q[0], q[2]]); } for (let i = n; i >= 0; i--) { const q = at(r0, lerp(a0, a1, i / n)); p.push([q[0], q[2]]); } return p; };
  const at12 = (r, y) => Array.from({ length: 12 }, (_, i) => at(r, i * 30, y));
  const move = (parts, a, r = 0, y = 0) => parts.map(([t, o]) => { const p = o.at || [0, 0, 0], q = o.rot || [0, 0, 0], c = cos(a * RAD), s = sin(a * RAD); return [t, { ...o, at: [r * c + p[0] * c - p[2] * s, y + p[1], r * s + p[0] * s + p[2] * c], rot: [q[0], q[1] - a, q[2]] }]; });   // a group turned by a and set at radius r
  const shift = (parts, d) => parts.map(([t, o]) => [t, { ...o, at: add(o.at || [0, 0, 0], d) }]);
  const around = (n, a0, f, span = 360) => Array.from({ length: n }, (_, i) => f(a0 + span * i / n, i)).flat(), two = f => [...f(1), ...f(-1)];
  const orb = (m, r, p, o) => ['lathe', { m, axis: 'y', at: p, seg: 10, prof: [-80, -45, -15, 15, 45, 80].map(a => [r * sin(a * RAD), r * cos(a * RAD)]).concat([[r, 0]]), ...o }];
  // On a wall that leans back by tilt degrees (0 upright, 90 flat): a pane, a round window.
  const pane = (m, r, a, y, w, h, tilt = 0, o) => ['plate', { m, at: at(r, a, y), rot: [0, -a, tilt - 90], y: [-0.01, 0.012], b: 0.005, shape: box(-h / 2, h / 2, -w / 2, w / 2), ...o }];
  const port = (rim, m, r, a, y, R, tilt = 0) => ['lathe', { m: rim, axis: 'y', at: at(r, a, y), rot: [0, -a, tilt - 90], seg: 14, prof: [[-0.01, R], [0.014, R * 0.94], [0.014, R * 0.66, m], [0.02, 0]] }];
  const drum = (m, secs, o) => ['hull', { m, round: 2, rot: [0, o.yaw || 0, 90], secs: secs.map(([y, r]) => [y, r, r, r]), cap: m, ...o }];   // a round tower with panels: rows go round, cols up
  const pole = (m, r, h, o = {}) => ['lathe', { m, axis: 'y', seg: 10, prof: [[0, r * 3.2], [0.05, r * 3], [0.055, r * 1.5], [h * 0.42, r * 1.4], [h * 0.42, r * 2.6], [h * 0.5, r * 2.6], [h * 0.5, r], [h, r * 0.7], [h, 0]], ...o }];
  const mast = (m, tip, p, r, h, size = 0.024) => [pole(m, r, h, { at: p }), orb(tip, size, [p[0], p[1] + h, p[2]], { halo: size * 3.4 })];
  const siren = (r, list, y, size) => list.map(a => orb('alarm', size, at(r, a, y), { halo: size * 5 }));                // dark until the alarm
  // A landing pad: deck, rim, chasing lamps, and a lamp lane that leads in from outside.
  const pad = (m, rim, R, y, sides, mark) => [
    ['plate', { m, y: [y - 0.05, y], b: 0.008, shape: oval(R, R, sides), frame: [R * 0.14, rim, m] }], ...mark,
    ...around(12, 0, (a, i) => [['lathe', { m: rim, axis: 'y', at: at(R * 0.9, a, y - 0.004), seg: 8, halo: R * 0.24, lamp: 'dock' + i, prof: [[0, R * 0.075], [R * 0.05, R * 0.07, 'dock' + i], [R * 0.09, R * 0.04, 'dock' + i], [R * 0.1, 0]] }]])];
  const lane = (rim, r0, r1, a, y, n, R) => around(n, 0, (_, i) => two(s => [['lathe', { m: rim, axis: 'y', at: add(at(lerp(r1, r0, i / (n - 1)), a, y), mul(at(1, a + 90), s * R * 0.62)), seg: 8, halo: 0.05, lamp: 'dock' + (i * 3 % 12), prof: [[0, 0.018], [0.01, 0.016, 'dock' + (i * 3 % 12)], [0.018, 0.009, 'dock' + (i * 3 % 12)], [0.02, 0]] }]]));

  // ── stations ────────────────────────────────────────────────────────────
  // parts: the still body. groups: moving parts, each { parts, at, spin (radians a second) | aim (a turret), sway (radius
  // from which it bends) }; copies: more places for the same mesh. dock: middle of the landing place. spill: colour of
  // window light on the hull. width: px in the game at zoom 1. more: parts for the close mesh only, as for ships (fine: 1).
  const VEX = { ...lamps(0xfff0e4, 0xff3040, 0xfff2ea), line: glow(0xff3548, 'steady') };
  const KRAG = { ...lamps(0xffae3c, 0xff9a3a, 0xffd27a), teal: HAUL.hull, orange: HAUL.orange, rust: HAUL.belly, plum: [0x7d5650, 'paint', 0.3, 0.9, 0.1], iron: [0x9a7a6c, 'metal', 0.45, 0.6, 0.06], solar: [0x34508e, 'glass', 0.9, 0], core: glow(0xffa030, 'steady') };
  const FOIL = [0xd8b47a, 'metal', 0.8, 0.2, 0.05], COLD = { ...KRAG, ice: [0xa9dcf0, 'gem', 0.9, 0, 0.2], snow: [0xdfeaf0, 'paint', 0.3, 0.3, 0.04] }, SAND = { ...KRAG, sand: [0xcfa468, 'paint', 0.3, 0.9, 0.08], dune: [0xe2bd7c, 'paint', 0.1, 1, 0.06], sun: [0x7f6bb0, 'glass', 0.9, 0] }, WRECK = { ...KRAG, bone: [0xb9a58c, 'paint', 0.3, 1, 0.1], yellow: [0xe0a92c, 'paint', 0.36, 0.8, 0.05] };
  const NOX = { ...lamps(0x7dffd8, 0xb070ff, 0x8affe0), shell: [0x35325a, 'paint', 0.5, 0.25, 0.08], sea: [0x23807e, 'gem', 0.7, 0, 0.3], iris: [0x6440a6, 'gem', 0.7, 0, 0.26], tide: [0x2c5296, 'gem', 0.7, 0, 0.26], coral: [0x3f7fa6, 'paint', 0.5, 0.1, 0.1], limb: [0x3b5f8c, 'paint', 0.6, 0.1, 0.1], core: glow(0xb070ff, 'steady') };
  const STONE = { win0: glow(0x46f0f0, 'vein', 0), vein: glow(0x35e6ee, 'vein', 0.3), veil: glow(0x9a4cff, 'vein', 0.7), alarm: glow(0xff2a20, 'alarm'), eye: glow(0x5affea, 'eye'), maw: glow(0xa34cff, 'eye', 0.5), owner: glow(0xffffff, 'owner'), hull: [0x5b5670, 'paint', 0.32, 1, 0.1], hull2: [0x474463, 'paint', 0.36, 1, 0.1], pale: [0x7d7487, 'paint', 0.3, 1, 0.08], claw: [0x3a3654, 'paint', 0.5, 0.7, 0.08], hole: [0x0c0a14, 'hole', 0.1, 0] };

  // Vex: black rounded pods, chrome rails, thin red lines. Pod along +x from the hub.
  const vexPod = (i, tall) => [
    ['hull', { m: 'black', round: 2.9, secs: [[0.34, 0.24, 0.19, 0.13], [0.48, 0.285, 0.215, 0.15], [0.76, 0.29, 0.215, 0.15], [0.9, 0.24, 0.17, 0.12], [0.975, 0.14, 0.09, 0.07]], cols: [0.34, 0.56, 0.76, 0.88, 0.975], rows: [0, 0.27, 0.42, 0.6, 1], key: { k: 'black', d: 'dark' }, paint: 'kkkk kkkk kkkk dddd', bands: [{ m: 'silver', x: [0.36, 0.93], q: [0.268, 0.29], h: 0.007 }, { m: 'silver', x: [0.885, 0.9], q: [0, 0.42], h: 0.006 }] }],
    ['plate', { m: 'black', y: [0.17, 0.232], b: 0.01, slope: 0.008, shape: soft(0.46, 0.86, -0.18, 0.18, 0.06), frame: [0.014, 'silver', 'black'] }],
    ['plate', { m: 'line', y: [0.2, 0.236], b: 0.002, shape: soft(0.5, 0.82, -0.14, 0.14, 0.042), frame: [0.009, 'line', 'black'] }],
    ['plate', { m: 'dark', y: [-0.17, -0.02], b: 0.012, shape: soft(0.4, 1.03, -0.325, 0.325, 0.2, 6) }],
    ...[-0.03, -0.165].map(y => ['tube', { m: 'silver', closed: 1, r: 0.0105, pts: soft(0.41, 1.035, -0.33, 0.33, 0.205, 3).map(([x, z]) => [x, y, z]) }]),
    ['tube', { m: 'owner', closed: 1, r: 0.0085, pts: soft(0.41, 1.008, -0.303, 0.303, 0.19, 3).map(([x, z]) => [x, -0.013, z]) }],
    ...two(s => around(4, 0, (_, j) => [['plate', { m: 'win' + (i + j) % 4, at: [0.61 + j * 0.076, -0.09, s * 0.326], rot: [s * 90, 0, 0], y: [-0.01, 0.01], b: 0.003, shape: box(-0.03, 0.03, -0.02, 0.02) }], ['plate', { m: 'win' + (i + j * 3 + 1) % 4, at: [0.61 + j * 0.076, -0.016, s * 0.297], y: [-0.01, 0.012], b: 0.003, shape: box(-0.022, 0.022, -0.007, 0.007) }]])),
    ...around(3, -1, (_, j) => [['plate', { m: 'win' + (i + j) % 4, at: [1.031, -0.09, (j - 1) * 0.095], rot: [0, 0, -90], y: [-0.01, 0.01], b: 0.003, shape: box(-0.028, 0.028, -0.014, 0.014) }]]),
    ['plate', { m: 'silver', fine: 1, at: [0.79, 0.222, 0], y: [0, 0.03], b: 0.006, shape: soft(-0.022, 0.022, -0.05, 0.05, 0.012, 2) }],
    ...(tall ? [...mast('silver', 'bea' + i, [0.66, 0.22, -0.06], 0.0115, 0.56), ...mast('silver', 'bea' + (i + 2) % 4, [0.56, 0.22, 0.055], 0.01, 0.34, 0.02), orb('silver', 0.036, [0.76, 0.25, 0.07])]
      : [['lathe', { m: 'silver', axis: 'y', at: [0.6, 0.222, 0], prof: [[0, 0.05], [0.02, 0.048], [0.022, 0.036, 'black'], [0.04, 0.03, 'black'], [0.045, 0]] }], ['plate', { m: 'line', at: [0.71, 0.226, 0], y: [0, 0.014], b: 0.003, shape: [[-0.04, -0.05], [-0.018, -0.05], [0.035, 0], [-0.018, 0.05], [-0.04, 0.05], [0.01, 0]] }]])];
  const ARIX = [[50, 0.5], [130, 0.5], [203, 0.62], [337, 0.62]];     // its tanks: angle, height
  const vexTank = (h, i) => [
    ['lathe', { m: 'black', axis: 'y', seg: 30, prof: [[-0.3, 0], [-0.29, 0.06, 'silver'], [-0.26, 0.09, 'dark'], [-0.18, 0.15, 'silver'], [-0.16, 0.168, 'silver'], [-0.13, 0.168], [h - 0.24, 0.165, 'line'], [h - 0.225, 0.164, 'line'], [h - 0.215, 0.163], [h - 0.105, 0.143], [h - 0.05, 0.085, 'silver'], [h - 0.03, 0.08, 'silver'], [h, 0.05, 'silver'], [h + 0.01, 0]] }],
    ['lathe', { m: 'foil', axis: 'y', seg: 30, prof: [[-0.02, 0.16], [-0.015, 0.176], [0.12, 0.176], [0.125, 0.16]] }], ...around(4, 45, a => [['tube', { m: 'silver', r: 0.011, pts: [at(0.165, a, -0.2), at(0.18, a, -0.1), at(0.18, a, h - 0.26), at(0.15, a, h - 0.12), at(0.08, a, h - 0.02)] }]]),
    ...around(8, 22, (a, k) => [pane('win' + (i + k) % 4, 0.168, a, -0.08, 0.05, 0.04)]), ['tube', { m: 'owner', closed: 1, r: 0.0095, pts: at12(0.172, h - 0.2) }],
    ['tube', { m: 'silver', r: [0.034, 0.024], pts: [[0, -0.28, 0], [0, -0.62, 0]] }], ['lathe', { m: 'silver', axis: 'y', prof: [[-0.72, 0], [-0.72, 0.05, 'line'], [-0.7, 0.055], [-0.62, 0.03]] }], orb('bea' + i, 0.02, [0, h + 0.03, 0], { halo: 0.1 })];
  const vexBoom = a => move([['lathe', { m: 'silver', prof: [[0, 0.045, 'black'], [0.05, 0.042], [0.06, 0.026], [0.2, 0.024], [0.2, 0.034], [0.23, 0.034], [0.23, 0.024], [0.31, 0.022], [0.31, 0.044], [0.36, 0.042], [0.365, 0.025, 'line'], [0.372, 0]] }]], a, 0.5, 0.07);
  const shuttle = (hull, trim, win) => [['hull', { m: hull, round: 2.6, secs: [[-0.11, 0.04, 0.035, 0.035], [-0.06, 0.052, 0.045, 0.04], [0.04, 0.05, 0.042, 0.04], [0.1, 0.02, 0.018, 0.018]], cols: [-0.11, -0.03, 0.04, 0.1] }], ['plate', { m: win, y: [0.03, 0.045], b: 0.004, shape: soft(0.03, 0.07, -0.022, 0.022, 0.01, 2) }], ['plate', { m: trim, y: [-0.012, 0.01], b: 0.004, shape: [[-0.1, -0.1], [-0.06, -0.1], [0.02, -0.03], [0.02, 0.03], [-0.06, 0.1], [-0.1, 0.1]] }], ['lathe', { m: trim, prof: [[-0.135, 0.02, 'hole'], [-0.135, 0.032], [-0.1, 0.03], [-0.1, 0]] }]];

  // Krag: patched ring of riveted sections. One section lies along x and is turned into its place.
  const KEYK = { t: 'teal', o: 'orange', p: 'plum', r: 'rust', h: 'hull', i: 'iron', b: 'bronze' };
  const kragSection = (paint, i) => [
    ['hull', { m: 'teal', round: 2.4, rivet: 1, secs: [[-0.2, 0.115, 0.115, 0.115], [0.2, 0.115, 0.115, 0.115]], cols: [-0.2, 0, 0.2], rows: [0, 0.3, 0.52, 1], key: KEYK, paint, port: paint.split(' ').map(w => w[1] + w[0]).join(' ') }],
    ...around(3, 0, (_, j) => [['lathe', { m: 'iron', axis: 'y', at: [(j - 1) * 0.1, 0.075, -0.093], rot: [-52, 0, 0], seg: 12, prof: [[-0.012, 0.03], [0.012, 0.028], [0.012, 0.019, 'win' + (i + j) % 4], [0.018, 0]] }]]),
    ['plate', { m: 'iron', fine: 1, at: [0.02, 0.108, 0.02], y: [0, 0.018], b: 0.005, shape: soft(-0.06, 0.06, -0.028, 0.028, 0.012, 2) }]];
  const kragModule = (m, i) => [
    ['hull', { m, prof: [[0, 1], [0.7, 1], [1, 0.62], [1, -0.7], [0.75, -1], [0, -1]], lin: 1, rivet: 1, secs: [[-0.142, 0.165, 0.17, 0.16], [-0.12, 0.185, 0.19, 0.18], [0.12, 0.185, 0.19, 0.18], [0.142, 0.165, 0.17, 0.16]], cols: [-0.142, 0, 0.142] }],
    ...two(s => [['plate', { m: 'iron', at: [s * 0.128, 0, 0], rot: [0, 0, 90], y: [-0.022, 0.022], b: 0.006, shape: [[-0.16, -0.17], [0.13, -0.196], [0.198, -0.14], [0.198, 0.14], [0.13, 0.196], [-0.16, 0.17]] }]]),
    ...two(s => [['plate', { m: 'win' + i % 4, at: [s * 0.045, 0.158, -0.158], rot: [-46, 0, 0], y: [0, 0.02], b: 0.005, shape: box(-0.026, 0.026, -0.03, 0.03) }]]),
    ...(i % 2 ? [...around(3, 0, (_, j) => [['tube', { m: 'iron', r: 0.017, pts: [[(j - 1) * 0.055, 0.17, 0.06], [(j - 1) * 0.055, 0.225, 0.09], [(j - 1) * 0.055, 0.2, 0.16], [(j - 1) * 0.055, 0.06, 0.195]] }]]), ...mast('iron', 'bea' + i % 4, [0, 0.185, -0.05], 0.014, 0.3, 0.026)]
      : [['plate', { m: 'bronze', at: [0, 0.18, 0.02], y: [0, 0.032], b: 0.007, shape: { gear: [12, 0.1, 0.082] } }], ['lathe', { m: 'iron', axis: 'y', at: [0, 0.2, 0.02], prof: [[0, 0.062], [0.04, 0.056], [0.04, 0.036, 'core'], [0.05, 0]] }], ...mast('iron', 'bea' + i % 4, [0.08, 0.185, -0.09], 0.011, 0.2, 0.02)])];
  const kragRing = [
    ...around(12, 0, (a, i) => move(move(i % 3 === 1 ? kragModule(['orange', 'plum', 'teal', 'rust'][i / 3 | 0], (i / 3 | 0) + 1) : kragSection(['to oo rr', 'tt ot pr', 'ot tt rr', 'pp tp rr', 'oo to pr', 'tt pt rr', 'to tt rr', 'op oo rr'][i * 2 / 3 | 0], i), 90), a, 0.79)),
    ...around(12, 15, a => move([['lathe', { m: 'iron', seg: 20, prof: [[-0.034, 0.1], [-0.034, 0.136], [-0.022, 0.142], [0.022, 0.142], [0.034, 0.136], [0.034, 0.1], [0.034, 0]] }]], a + 90).map(([t, o]) => [t, { ...o, at: at(0.813, a) }])),
    ...around(4, 0, a => move([['plate', { m: 'rust', y: [-0.075, 0.0], b: 0.01, shape: box(0.3, 0.7, -0.06, 0.06), frame: [0.014, 'iron', 'plum'], rivets: [0.05, 0.006, 'trim'] }], ...two(z => [['tube', { m: 'iron', r: 0.01, pts: [[0.42, 0.045, z * 0.056], [0.55, 0.05, z * 0.056], [0.68, 0.045, z * 0.056]] }]])], a)),
    ['tube', { m: 'owner', closed: 1, r: 0.0125, pts: at12(0.686, 0.05) }],
  ];

  // Nox: grown, not built. A dark shell over glowing cells, feelers that never quite hold still.
  const KEYN = { s: 'sea', i: 'iris', t: 'tide', k: 'shell' };
  const noxSection = (m, i) => [
    ['hull', { m, round: 2.2, secs: [[-0.19, 0.08, 0.08, 0.08], [-0.1, 0.092, 0.095, 0.085], [0, 0.084, 0.084, 0.085], [0.1, 0.092, 0.095, 0.085], [0.19, 0.08, 0.08, 0.08]], cols: [-0.19, 0.19], rows: [0, 0.55, 1], key: KEYN, paint: m[0] + ' k' }],
    ['lathe', { m: 'trim', seg: 16, prof: [[-0.012, 0.06], [-0.012, 0.096], [0.012, 0.096], [0.012, 0.06], [0.012, 0]] }],
    ...around(4, 0, (_, j) => [['plate', { m: 'win' + (i + j) % 4, at: [[-0.135, -0.065, 0.065, 0.135][j], 0.064, -0.068], rot: [-48, 0, 0], y: [-0.012, 0.008], b: 0.003, shape: soft(-0.022, 0.022, -0.01, 0.01, 0.009, 2) }]])];
  const noxModule = i => [
    ['hull', { m: 'shell', round: 2.3, secs: [[-0.19, 0.09, 0.09, 0.09], [-0.11, 0.145, 0.13, 0.12], [0.11, 0.145, 0.13, 0.12], [0.19, 0.09, 0.09, 0.09]], cols: [-0.19, 0.19] }],
    ['lathe', { m: ['iris', 'sea', 'tide'][i % 3], axis: 'y', flat: 1, twist: 1, seg: 7, turn: i * 40, sq: [1.12, 0.95], at: [0, 0.08, 0], prof: [[0, 0.118], [0.055, 0.112], [0.105, 0.075], [0.13, 0.03], [0.135, 0]] }],
    ['tube', { m: 'shell', closed: 1, r: 0.022, pts: oval(0.135, 0.116, 10).map(([x, z]) => [x, 0.09 + 0.012 * sin(x * 30), z]) }],
    ...(i % 2 ? coral([-0.09, 0.1, 0.07], 0.2, i) : [['lathe', { m: 'trim', axis: 'y', at: [0.1, 0.1, 0.07], rot: [20, 0, -20], prof: [[0, 0.04], [0.03, 0.036], [0.03, 0.024, 'core'], [0.044, 0]] }]])];
  const coral = (p, h, k) => [-1, 0, 1, 2].map((j, n) => ['tube', { m: 'coral', r: [0.014, 0.006], pts: [p, add(p, [j * 0.018, h * 0.35, 0.012 * sin(k + n)]), add(p, [j * 0.034 + 0.012, h * 0.65, 0.02 * cos(k * 2 + n)]), add(p, [j * 0.04 - 0.006, h * [0.75, 1, 0.85, 0.6][n], 0.01])] }]);
  const feeler = (a, r0, r1, bend, y = -0.05, w = 0.042) => move([['tube', { m: 'limb', r: [w, w * 0.2], pts: [[r0, y, 0], [lerp(r0, r1, 0.35), y - 0.05, bend * 0.35], [lerp(r0, r1, 0.7), y - 0.09, bend * 0.2], [r1, y - 0.05, bend]] }]], a);
  const kragPad = (R, y) => pad('plum', 'iron', R, y, 12, [['plate', { m: 'trim', y: [y - 0.02, y + 0.006], b: 0.003, shape: { gear: [8, R / 2, R * 72 / 190] }, frame: [0.02, 'trim', 'plum'] }]]);
  const vexPad = (R, y) => pad('dark', 'silver', R, y, 24, [['plate', { m: 'white', y: [y - 0.015, y + 0.009], b: 0.003, shape: [[-0.115, -0.1], [-0.062, -0.1], [0, 0.045], [0.062, -0.1], [0.115, -0.1], [0.024, 0.115], [-0.024, 0.115]].map(q => mul([...q, 0], R / 0.27).slice(0, 2)) }]]);
  const noxRibs = (r, path) => [14, 78, 140, 205, 262, 318].map((a, i) => { const w = i % 2 ? 9 : -8; return ['tube', { m: 'shell', r, pts: path.map(([d, y], k) => at(d, a + w * [0, 0.5, 1, 0.4, -1][k], y)) }]; });
  const noxPad = (R, y) => pad('shell', 'trim', R, y, 18, [['plate', { m: 'core', y: [y - 0.02, y + 0.004], b: 0.002, shape: oval(R * 0.36, R * 0.2, 16), frame: [R * 0.05, 'core', 'shell'] }], orb('win1', R * 0.1, [0, y, 0])]);

  // Alien: living stone. Lobes on a mound, cracks full of light. seam() draws a crack over an ellipsoid.
  const seam = (m, c, R, path, r = 0.012) => ['tube', { m, r, pts: path.map(([lat, lon]) => [c[0] + R[0] * cos(lat * RAD) * cos(lon * RAD), c[1] + R[1] * sin(lat * RAD), c[2] + R[2] * cos(lat * RAD) * sin(lon * RAD)]) }];
  const lobe = (m, rx, ry, rz) => ['hull', { m, round: 2.15, secs: [-1, -0.92, -0.7, -0.35, 0, 0.35, 0.7, 0.92, 1].map(t => { const k = max(0.02, sqrt(1 - t * t)); return [t * rx, rz * k, ry * k, ry * 0.7 * k]; }), cols: [-rx, rx], rows: [0, 1] }];
  const shell = (m, rx, ry, rz) => ['hull', { m, round: 2.15, cap: 'claw', secs: [-0.98, -0.8, -0.5, -0.2, 0.04, 0.1].map((t, i) => { const k = sqrt(1 - t * t) * (i === 5 ? 1.03 : 1.075); return [t * rx, rz * k, ry * k, ry * 0.7 * k]; }), cols: [-0.98 * rx, 0.1 * rx], rows: [0, 1] }];
  const spire = (p, dx, dz, h, r) => { const q = f => [p[0] + dx * f * f, p[1] + h * f, p[2] + dz * f * f], e = q(1); return [['tube', { m: 'hull2', r: [r * 1.25, r * 0.62], pts: [p, q(0.35), q(0.7), e] }], ...around(3, 20, a => [['tube', { m: 'claw', r: [r * 0.4, r * 0.1], pts: [add(e, at(r * 0.45, a, -0.015)), add(e, at(r * 0.85, a, 0.025)), add(e, at(r * 0.6, a, 0.065))] }]]), orb('veil', r * 0.42, add(e, [0, 0.004, 0]), { halo: r * 2.2 })]; };
  const claw = (a, r0, r1, bend) => move([['tube', { m: 'hull2', r: [0.085, 0.045], pts: [[r0, -0.02, 0], [lerp(r0, r1, 0.4), 0.05, bend * 0.6], [lerp(r0, r1, 0.75), 0.03, bend * 0.5], [r1 - 0.09, 0, 0]] }], ['tube', { m: 'vein', r: [0.012, 0.007], pts: [[r0, 0.068, 0], [lerp(r0, r1, 0.4), 0.115, bend * 0.6], [lerp(r0, r1, 0.75), 0.083, bend * 0.5], [r1 - 0.09, 0.046, 0]] }],
    ...[-1, 0, 1].map(k => ['tube', { m: 'claw', r: [0.036, 0.007], pts: [[r1 - 0.11, 0, k * 0.02], [r1 - 0.05, 0.03, k * 0.062], [r1, -0.01, k * 0.05 + 0.012]] }])], a);
  const slab = i => [
    ['plate', { m: 'pale', y: [-0.045, 0.045], b: 0.016, shape: soft(-0.105, 0.105, -0.185, 0.185, 0.05, 3), frame: [0.034, 'pale', 'hull2'] }],
    ...[[0.09, -0.1], [-0.09, 0.09], [0.09, 0.1], [-0.09, -0.12]].map(([x, z], k) => ['plate', { m: k % 2 ? 'hull2' : 'hull', y: [-0.05, 0.054], b: 0.01, shape: box(x - 0.022, x + 0.022, z - 0.045, z + 0.045) }]),
    ...around(15, 0, (_, k) => { const x = (floor(k / 5) - 1) * 0.042, z = (k % 5 - 2) * 0.055, h = (k * 7 + i * 5) % 6, bar = (a, b, c, d) => ['plate', { m: 'eye', y: [0.03, 0.041], b: 0.0015, shape: box(x + a, x + b, z + c, z + d) }]; return [bar(-0.015, 0.015, -0.0035, 0.0035), ...(h > 0 ? [bar(-0.015, -0.008, -0.014, 0.014)] : []), ...(h % 2 ? [bar(0.008, 0.015, 0, 0.016)] : []), ...(h > 3 ? [bar(-0.003, 0.004, -0.016, 0)] : [])]; }),
  ];
  // A group turned as a whole by rot (as a part's own rot: about y, then z, then x), then moved to d.
  const tip = (parts, rot, d = [0, 0, 0]) => { const spin = ([r, y, p]) => { const [a, b, c] = [r * RAD, y * RAD, p * RAD], v = q => { const z = q[1] * sin(a) + q[2] * cos(a), h = q[1] * cos(a) - q[2] * sin(a), x = q[0] * cos(c) - h * sin(c); return [x * cos(b) + z * sin(b), q[0] * sin(c) + h * cos(c), z * cos(b) - x * sin(b)]; }; return v; }, T = spin(rot);
    return parts.map(([t, o]) => { const S = spin(o.rot || [0, 0, 0]), X = T(S([1, 0, 0])), Y = T(S([0, 1, 0])), Z = T(S([0, 0, 1])); return [t, { ...o, at: add(T(o.at || [0, 0, 0]), d), rot: [atan2(-Z[1], Y[1]) / RAD, atan2(-X[2], X[0]) / RAD, Math.asin(clamp(X[1], -1, 1)) / RAD] }]; }); };
  const fin = (m, a, shape, w) => ['plate', { m, rot: [-90, -a, 0], y: [-w, w], b: 0.006, shape }];   // an upright sheet: shape is [out, up]
  const gem = (m, a, lean, r0, y, h, r) => ['lathe', { m, axis: 'y', flat: 1, seg: 6, turn: a * 3, at: at(r0, a, y), rot: [0, -a, -lean], prof: [[-0.02, 0], [0, r * 0.72], [h * 0.72, r], [h, 0]] }];   // a crystal that leans outward
  const truss = (p, q, w, n, m = 'iron') => { const d = sub(q, p), u = norm(abs(d[1]) > abs(d[0]) + abs(d[2]) ? [1, 0, 0] : [0, 1, 0]), v = norm(cross(d, u)), c = [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([i, j]) => add(mul(u, i * w), mul(v, j * w))), on = f => add(p, mul(d, f)); return [...c.map(k => ['tube', { m, r: 0.011, pts: [add(p, k), add(q, k)] }]), ...c.map((k, i) => ['tube', { m, r: 0.0077, pts: Array.from({ length: n + 1 }, (_, j) => add(on(j / n), c[(i + j % 2) % 4])) }])]; };   // a lattice beam

  // Parts set on an ellipsoid at a latitude and longitude, their up pointing straight out.
  const onto = (R, lat, lon, parts) => { const n = [cos(lat * RAD) / R[0], sin(lat * RAD) / R[1]], up = atan2(n[1], n[0]) / RAD, c = sin(up * RAD), s = -cos(up * RAD); return move(parts.map(([t, o]) => { const p = o.at || [0, 0, 0]; return [t, { ...o, at: [p[0] * c - p[1] * s, p[0] * s + p[1] * c, p[2]], rot: [0, 0, up - 90 + (o.lean || 0)] }]; }), lon, R[0] * cos(lat * RAD) * hypot(cos(lon * RAD), sin(lon * RAD) * R[2] / R[0]), R[1] * sin(lat * RAD)); };
  const pit = R => [['lathe', { m: 'pale', axis: 'y', seg: 12, prof: [[-0.02, R], [0.004, R * 0.92], [0.007, R * 0.7, 'hole'], [-0.004, R * 0.55, 'hole'], [-0.006, 0]] }]], thorn = (h, lean) => [['lathe', { m: 'claw', axis: 'y', seg: 8, lean, prof: [[-0.02, h * 0.36], [h * 0.3, h * 0.22], [h, 0.002], [h, 0]] }]];
  const socket = (lon, lat, R) => onto([0.52, 0.5, 0.52], lat, lon, [['lathe', { m: 'pale', axis: 'y', seg: 22, prof: [[-0.1, R * 1.05, 'hull2'], [0, R * 1.08], [0.03, R], [0.045, R * 0.8], [0.035, R * 0.5, 'hole'], [0.015, R * 0.46, 'hole'], [0.01, 0]] }], orb('eye', R * 0.36, [0, 0.022, 0], { seg: 14, halo: R * 1.3 }), orb('hole', R * 0.13, [0, 0.022 + R * 0.29, 0], { sq: [1.5, 0.45] }), ['tube', { m: 'veil', closed: 1, r: 0.009, pts: oval(R * 1.12, R * 1.12, 12).map(([x, z]) => [x, -0.012, z]) }]]);

  const STATIONS = {
    station_vex: { kind: 'station', name: 'Vex station of today', mid: 0.06, tall: 1.2, family: 'vex', width: 560, mats: VEX, dock: [0, 0.16, 0], spill: 0xff5a52,
      parts: [
        ['lathe', { m: 'black', axis: 'y', seg: 60, prof: [[-0.18, 0], [-0.18, 0.5, 'dark'], [-0.03, 0.525, 'silver'], [-0.01, 0.525], [0.12, 0.505], [0.16, 0.47], [0.165, 0.34, 'silver'], [0.15, 0.33, 'dark'], [0.13, 0.32, 'dark'], [0.11, 0.3], [0.11, 0]] }],
        ...[37, 143, 217, 323].flatMap((a, i) => move(vexPod(i, i > 1), a, 0.03)),
        ...[180, 256, 284].flatMap(vexBoom),
        // bays between the pods: red arcs on the shoulder, windows below
        ...[0, 90, 180, 270].flatMap(a => [[-13, -2], [2, 13]].map(([p, q]) => ['plate', { m: 'line', y: [0.12, 0.151], b: 0.003, shape: arc(0.486, 0.499, a + p, a + q, 4) }])),
        ...[70, 80, 90, 100, 110].map((a, i) => pane('win' + i % 4, 0.524, a, -0.095, 0.05, 0.03)), ...[72, 108].map((a, i) => pane('win' + i, 0.512, a, 0.045, 0.05, 0.024, 12)),
        // the well: landing pad with the V
        ...vexPad(0.27, 0.16),
        ...around(8, 22.5, (a, i) => [pane('line', 0.322, a + 180, 0.2, 0.05, 0.014, 0, { rot: [0, -a, 90], at: at(0.322, a, 0.2) })]),
        ...[37, 143, 217, 323].flatMap(a => move(siren(0.955, [0], 0.165, 0.022), a)),
        // front bay: gangway with the lead-in lamps; right bay: berth with a shuttle
        ...move([['plate', { m: 'black', y: [-0.03, 0.02], b: 0.01, shape: [[0.49, -0.1], [0.74, -0.075], [0.78, -0.04], [0.78, 0.04], [0.74, 0.075], [0.49, 0.1]], frame: [0.013, 'silver', 'dark'] }]], 90), ...lane('silver', 0.545, 0.74, 90, 0.014, 4, 0.085),
        ...move([['lathe', { m: 'silver', prof: [[0.5, 0.05, 'black'], [0.6, 0.05], [0.61, 0.062], [0.65, 0.062], [0.655, 0.05, 'line'], [0.665, 0.045], [0.67, 0]] }], ...shift(shuttle('black', 'silver', 'line'), [0.8, 0, 0])], 0, 0, 0.04),
      ],
      groups: [{ spin: 0.055, parts: [
        ['lathe', { m: 'black', axis: 'y', seg: 72, prof: [[0.14, 0.345], [0.14, 0.462, 'silver'], [0.158, 0.474, 'silver'], [0.178, 0.474], [0.27, 0.452], [0.3, 0.435, 'silver'], [0.313, 0.425, 'silver'], [0.313, 0.412], [0.322, 0.405], [0.322, 0.372, 'silver'], [0.31, 0.36, 'silver'], [0.3, 0.35, 'dark'], [0.14, 0.345]] }],
        ...around(6, 0, (a, i) => [...move([['plate', { m: 'silver', y: [0.17, 0.335], b: 0.01, slope: 0.012, shape: box(-0.05, 0.05, -0.036, 0.036) }], ['plate', { m: 'line', y: [0.32, 0.342], b: 0.003, shape: box(-0.022, 0.022, -0.006, 0.006) }]], a, 0.425), ['plate', { m: 'line', y: [0.3, 0.327], b: 0.002, shape: arc(0.383, 0.392, a + 13, a + 47, 8) }], pane('win' + i % 4, 0.463, a + 22, 0.225, 0.05, 0.022, 14), pane('win' + (i + 2) % 4, 0.463, a + 38, 0.225, 0.05, 0.022, 14)]),
      ] }, { spin: -0.5, at: [0, 0.18, -0.62], parts: [
        ['lathe', { m: 'silver', axis: 'y', prof: [[-0.2, 0.05, 'black'], [-0.05, 0.045], [-0.04, 0.02], [0.02, 0.018], [0.02, 0]] }],
        ['lathe', { m: 'silver', axis: 'y', seg: 26, rot: [0, 0, -38], prof: [[0, 0.02, 'dark'], [0.004, 0.05, 'dark'], [0.03, 0.105], [0.036, 0.105], [0.012, 0.05], [0.008, 0]] }],
        ['tube', { m: 'silver', r: 0.006, pts: [[0, 0, 0], [0.06, 0.078, 0]] }], orb('bea1', 0.014, [0.064, 0.084, 0], { halo: 0.05 }),
      ] }] },

    station_krag: { kind: 'station', idx: 0, mid: 0.14, tall: 1.35, family: 'krag', width: 560, mats: KRAG, dock: [0.415, 0.26, 0.361], spill: 0xff8a24,
      parts: [
        ['lathe', { m: 'rust', axis: 'y', seg: 44, prof: [[-0.3, 0], [-0.3, 0.36, 'iron'], [-0.27, 0.41, 'iron'], [-0.23, 0.41], [-0.23, 0.36], [-0.2, 0]] }],
        drum('teal', [[-0.25, 0.375], [0.13, 0.36]], { yaw: 20, lin: 1, rivet: 1, cols: [-0.25, -0.06, 0.13], rows: [0, 0.25, 0.5, 0.75, 1], key: KEYK, paint: 'rt tt rt pt', port: 'pt rt tt rt' }),
        // the glazed collar leans back, so its windows show from above
        ['lathe', { m: 'iron', axis: 'y', seg: 48, prof: [[0.1, 0.375], [0.125, 0.405], [0.145, 0.405], [0.15, 0.392, 'rust'], [0.225, 0.325, 'iron'], [0.232, 0.338], [0.25, 0.338], [0.262, 0.325], [0.262, 0]] }],
        ...around(18, 5, (a, i) => [pane('win' + (i * 3) % 4, 0.361, a, 0.19, 0.082, 0.062, 42), pane('iron', 0.363, a + 10, 0.19, 0.018, 0.092, 42, { fine: 1 })]),
        drum('orange', [[0.25, 0.315], [0.3, 0.312], [0.38, 0.285], [0.45, 0.235], [0.5, 0.17]], { yaw: 34, rivet: 1, cols: [0.25, 0.39, 0.5], rows: [0, 0.25, 0.5, 0.75, 1], key: KEYK, paint: 'oo to oo ot', port: 'oo po to oo' }),
        ['lathe', { m: 'iron', axis: 'y', seg: 32, prof: [[0.485, 0.18], [0.505, 0.18], [0.512, 0.165, 'orange'], [0.545, 0.12, 'orange'], [0.562, 0.06, 'orange'], [0.565, 0]] }],
        ...mast('iron', 'bea0', [0.02, 0.55, -0.02], 0.017, 0.5, 0.034), ...mast('iron', 'bea2', [-0.12, 0.5, 0.05], 0.012, 0.3, 0.024), ...mast('iron', 'bea1', [0.11, 0.51, -0.06], 0.009, 0.24, 0.022),
        ['plate', { m: 'teal', at: [-0.02, 0.545, 0.075], rot: [18, 0, 0], y: [0, 0.018], b: 0.005, shape: soft(-0.05, 0.05, -0.03, 0.03, 0.012, 2), rivets: [0.04, 0.005, 'trim'] }],
        ...siren(0.402, [150, 210, 270, 330, 30, 95], 0.16, 0.02),
        // two lit doors at the foot of the hub
        ...[118, 72].flatMap((a, i) => [pane('iron', 0.372, a, -0.075, 0.17, 0.25, 2, { y: [-0.01, 0.03], b: 0.01 }), pane('win' + i * 2, 0.39, a, -0.085, 0.085, 0.17, 2, { y: [-0.01, 0.024] }), ...move([['plate', { m: 'rust', y: [-0.21, -0.17], b: 0.008, shape: box(0.36, 0.5, -0.09, 0.09), rivets: [0.05, 0.006, 'trim'] }]], a)]),
        // landing deck on an arm, clear above the turning ring
        ...move([['plate', { m: 'rust', y: [0.14, 0.215], b: 0.012, shape: [[0.3, -0.09], [0.5, -0.06], [0.5, 0.06], [0.3, 0.09]], rivets: [0.05, 0.007, 'trim'] }]], 41),
        ...shift([...kragPad(0.19, 0.26), ['lathe', { m: 'rust', axis: 'y', prof: [[0.02, 0.05, 'iron'], [0.1, 0.09, 'iron'], [0.21, 0.15], [0.22, 0]] }]], at(0.55, 41)),
        ...lane('trim', 0.815, 0.95, 41, 0.23, 3, 0.09), ...move([['plate', { m: 'iron', y: [0.18, 0.226], b: 0.007, shape: [[0.77, -0.085], [0.97, -0.07], [0.97, 0.07], [0.77, 0.085]], frame: [0.012, 'iron', 'plum'] }]], 41),
        ...two(s => [['tube', { m: 'iron', r: 0.02, pts: [at(0.36, 180 + s * 35, 0.0), at(0.45, 180 + s * 33, 0.03), at(0.45, 180 + s * 20, 0.03), at(0.36, 180 + s * 18, 0.0)] }]]),
      ],
      groups: [{ spin: 0.04, parts: kragRing }] },

    station_nox: { kind: 'station', name: 'Nox station of today', mid: 0.1, tall: 1.2, family: 'nox', width: 560, mats: NOX, dock: [0.424, 0.23, 0.343], spill: 0x46d8c0,
      parts: [
        drum('shell', [[-0.24, 0.26], [-0.12, 0.36], [0.02, 0.405], [0.06, 0.408]], { cols: [-0.24, -0.08, 0.06], rows: [0, 0.2, 0.45, 0.7, 1], key: KEYN, paint: 'kt ks kt ki', port: 'ks kt ki kt' }),
        ['lathe', { m: 'shell', axis: 'y', seg: 48, prof: [[0.03, 0.4], [0.05, 0.428], [0.075, 0.428], [0.125, 0.385], [0.135, 0.36], [0.135, 0]] }],
        ...around(28, 4, (a, i) => i % 7 === 6 ? [] : [pane('win' + i % 4, 0.409, a, 0.1, 0.05, 0.02, 45, { shape: soft(-0.011, 0.011, -0.03, 0.03, 0.01, 2) })]),
        // the bulb: cells of light under dark ribs
        ['lathe', { m: 'tide', axis: 'y', flat: 1, twist: 1, seg: 11, prof: [[0.11, 0.375, 'tide'], [0.2, 0.37, 'sea'], [0.31, 0.318, 'sea'], [0.4, 0.235, 'iris'], [0.46, 0.13, 'iris'], [0.48, 0]] }],
        ...noxRibs([0.03, 0.019], [[0.4, 0.11], [0.372, 0.2], [0.325, 0.3], [0.245, 0.392], [0.12, 0.462]]),
        ...[46, 172, 290].map(a => ['tube', { m: 'trim', r: [0.013, 0.008], pts: [at(0.4, a, 0.12), at(0.36, a + 12, 0.225), at(0.3, a + 4, 0.325), at(0.2, a + 16, 0.42)] }]),
        ['tube', { m: 'trim', closed: 1, r: 0.017, pts: oval(0.125, 0.125, 12).map(([x, z]) => [x, 0.468, z]) }], ['lathe', { m: 'core', axis: 'y', flat: 1, twist: 1, seg: 7, prof: [[0.44, 0.112, 'gem'], [0.49, 0.1, 'gem'], [0.525, 0.055, 'core'], [0.54, 0]] }], orb('bea0', 0.03, [0, 0.54, 0], { halo: 0.22 }),
        ...siren(0.41, [110, 185, 235, 330, 5], 0.14, 0.02),
        ...coral([-0.27, 0.27, 0.13], 0.34, 3), ...coral([-0.2, 0.33, -0.17], 0.44, 5), ...coral([0.26, 0.26, -0.2], 0.3, 8),
        ...move([['tube', { m: 'shell', r: [0.06, 0.05], pts: [[0.34, 0.04, 0], [0.45, 0.1, 0.02], [0.56, 0.15, 0]] }]], 39), ...shift(noxPad(0.185, 0.23), at(0.545, 39)), ...shift(around(6, 0, a => move([['plate', { m: 'violet', y: [0.15, 0.2], b: 0.012, shape: [[0.12, -0.08], [0.2, -0.055], [0.235, 0], [0.2, 0.055], [0.12, 0.08]] }]], a)), at(0.545, 39)),
        ...lane('trim', 0.83, 0.95, 39, 0.17, 3, 0.07), ...two(s => [['tube', { m: 'shell', r: [0.026, 0.018], pts: [at(0.72, 39 + s * 4, 0.16), at(0.83, 39 + s * 3.4, 0.155), at(0.965, 39 + s * 2.6, 0.155)] }]]),
      ],
      groups: [{ spin: -0.035, parts: [
        ...around(12, 0, (a, i) => move(move(i % 2 ? noxModule(i >> 1) : noxSection(['tide', 'sea', 'iris'][i / 2 % 3], i), 90), a, 0.7)),
        ...around(3, 15, a => [['tube', { m: 'violet', r: [0.03, 0.03], pts: [at(0.36, a, -0.04), at(0.5, a + 5, -0.02), at(0.66, a, 0)] }], ['tube', { m: 'trim', r: 0.012, pts: [at(0.38, a + 1, 0.0), at(0.5, a + 6, 0.02), at(0.64, a + 1, 0.035)] }]]),
        ['tube', { m: 'owner', closed: 1, r: 0.0115, pts: at12(0.612, 0.035) }],
      ] }, { spin: -0.035, sway: 0.72, parts: around(6, 30, (a, i) => [...feeler(a - 9, 0.74, 0.985, 0.09), ...feeler(a + 9, 0.74, 0.95 + 0.03 * (i % 2), -0.1), ...feeler(a, 0.76, 0.99, i % 2 ? 0.05 : -0.05, -0.09, 0.03)]) }] },

    // Dusk, ice world: a boiler house. Three tall stacks of falling height keep it warm; ice hangs from its raft.
    station_krag_dusk: { kind: 'station', idx: 4, mid: 0.05, family: 'krag', width: 560, mats: COLD, dock: [0.1, -0.12, 0.53], spill: 0xff8a24,
      parts: [
        ['plate', { m: 'rust', y: [-0.3, -0.13], b: 0.02, slope: 0.015, shape: soft(-0.91, 0.91, -0.5, 0.3, 0.16), frame: [0.04, 'iron', 'plum'], rivets: [0.08, 0.009, 'trim'] }], ['tube', { m: 'owner', closed: 1, r: 0.0125, pts: soft(-0.915, 0.915, -0.505, 0.305, 0.165, 3).map(([x, z]) => [x, -0.18, z]) }],
        // the boiler: a riveted drum on its side, fire doors at both ends, portholes to the front
        ['hull', { m: 'teal', round: 2, lin: 1, rivet: 1, at: [0, 0.1, 0.02], secs: [[-0.78, 0.2, 0.2, 0.2], [-0.72, 0.26, 0.26, 0.26], [0.72, 0.26, 0.26, 0.26], [0.78, 0.2, 0.2, 0.2]], cols: [-0.78, -0.48, -0.16, 0.16, 0.48, 0.78], rows: [0, 0.28, 0.55, 1], key: KEYK, paint: 'toott ottot rrrrr', port: 'ottoo tooto rrrrr' }],
        ...[-0.62, -0.32, 0, 0.32, 0.62].map(x => ['lathe', { m: 'iron', at: [x, 0.1, 0.02], seg: 28, prof: [[-0.025, 0.24], [-0.025, 0.285], [0.025, 0.285], [0.025, 0.24], [0.025, 0]] }]),
        ...two(s => [['lathe', { m: 'iron', at: [s * 0.77, 0.1, 0.02], rot: [0, s > 0 ? 0 : 180, 0], prof: [[0, 0.2], [0.03, 0.2], [0.045, 0.13, 'core'], [0.05, 0]] }]]),
        ...around(4, 0, (_, i) => [['lathe', { m: 'iron', axis: 'y', at: [-0.47 + i * 0.3133, 0.19, 0.265], rot: [66, 0, 0], seg: 14, prof: [[-0.02, 0.066], [0.02, 0.062], [0.02, 0.042, 'win' + i % 4], [0.026, 0]] }]]),
        // stacks
        ...[[-0.52, 1.14, 0.18, 'orange', 'teal'], [0.02, 0.9, 0.16, 'teal', 'orange'], [0.5, 0.62, 0.145, 'plum', 'teal']].flatMap(([x, h, r, a, b], i) => shift([
          ['lathe', { m: 'iron', axis: 'y', seg: 28, prof: [[-0.16, 0], [-0.16, r * 1.45], [-0.02, r * 1.4], [0.02, r * 1.2]] }],
          drum(a, [[0, r * 1.18], [h * 0.3, r * 0.98], [h * 0.62, r * 0.82], [h * 0.86, r * 0.86]], { yaw: 20 + i * 40, rivet: 1, cols: [0, h * 0.3, h * 0.6, h * 0.86], rows: [0, 0.25, 0.5, 0.75, 1], key: { a, b, r: 'rust' }, paint: 'aba bar aba rab', port: 'bab aba rba aab' }),
          ...[0.3, 0.6].map(f => ['lathe', { m: 'iron', axis: 'y', seg: 28, prof: [[h * f - 0.02, r * 0.8], [h * f - 0.02, r * (1.22 - f * 0.42)], [h * f + 0.02, r * (1.2 - f * 0.42)], [h * f + 0.02, r * 0.7]] }]),
          ['lathe', { m: 'iron', axis: 'y', seg: 32, prof: [[h * 0.84, r * 0.8], [h * 0.86, r * 1.2], [h * 0.93, r * 1.24, 'snow'], [h * 0.95, r * 1.2, 'snow'], [h * 0.965, r * 1.02, 'dark'], [h * 0.9, r * 0.9, 'dark'], [h * 0.88, r * 0.84, 'core'], [h * 0.88, 0]] }],
          ...around(5, 65, (a, k) => [pane('win' + (k + i) % 4, r * 0.95, a, h * 0.45, 0.045, 0.075)]), orb('bea' + i, 0.026, [r * 1.15, h * 0.98, 0], { halo: 0.12 }) ], [x, 0.1, -0.31])),
        // snow on the drum and the raft
        ...[[-0.47, 0.345, 0, 0.13], [0.17, 0.35, 0, 0.12], [0.5, 0.345, 0.01, 0.14], [-0.82, -0.13, 0.18, 0.06], [0.83, -0.13, 0.12, 0.06], [-0.76, -0.13, -0.36, 0.12], [0.76, -0.13, -0.38, 0.12]].map(([x, y, z, r]) => ['lathe', { m: 'snow', axis: 'y', at: [x, y, z], sq: [1.25, 0.8], prof: [[-0.02, r], [0.02, r * 0.85], [0.045, r * 0.4], [0.05, 0]] }]),
        // icicles along the rim
        ...[[-0.86, 0.16, 0.3], [-0.74, 0.27, 0.42], [-0.63, 0.28, 0.24], [-0.5, 0.28, 0.34], [-0.36, 0.28, 0.2], [0.42, 0.28, 0.24], [0.53, 0.28, 0.38], [0.65, 0.28, 0.27], [0.76, 0.27, 0.46], [0.87, 0.15, 0.26], [-0.9, -0.1, 0.24], [0.9, -0.12, 0.34]].map(([x, z, h], i) => ['lathe', { m: 'ice', axis: 'y', flat: 1, seg: 5, turn: i * 31, at: [x, -0.28, z], prof: [[0.02, 0], [0.02, 0.05], [-h * 0.45, 0.026], [-h, 0]] }]),
        ...[[-0.6, 0.41, 0.06], [0.36, 0.41, 0.06], [-0.9, -0.1, 0.24], [0.9, -0.1, 0.24]].map(p => orb('alarm', 0.02, p, { halo: 0.1 })),
        ['plate', { m: 'rust', y: [-0.24, -0.17], b: 0.01, shape: box(-0.06, 0.26, 0.2, 0.5), frame: [0.012, 'iron', 'plum'] }], ...shift(kragPad(0.185, -0.12), [0.1, 0, 0.53]),
      ],
      groups: [{ spin: 0.9, at: [-0.52, 1.3, -0.31], parts: [['lathe', { m: 'iron', axis: 'y', prof: [[-0.12, 0.014], [0.05, 0.012], [0.06, 0]] }], ...around(4, 0, a => [['plate', { m: 'trim', at: at(0.055, a, 0.03), rot: [30, -a, 0], y: [-0.004, 0.004], b: 0.002, shape: box(-0.045, 0.045, -0.02, 0.02) }]])] },
        { spin: 0.16, at: [0.02, 0.62, -0.31], copies: [[-0.52, 0.72, -0.31]], parts: [['lathe', { m: 'iron', axis: 'y', seg: 26, prof: [[-0.02, 0.13], [-0.02, 0.215], [0.012, 0.22], [0.02, 0.21, 'rust'], [0.02, 0.13]] }], ...around(6, 0, (a, i) => [orb('win' + i % 4, 0.014, at(0.2, a, 0.03))]), ...around(6, 30, a => [['tube', { m: 'iron', r: 0.006, pts: [at(0.2, a, 0.015), at(0.2, a, 0.06)] }]]), ['tube', { m: 'iron', closed: 1, r: 0.006, pts: at12(0.2, 0.062) }]] }] },

    // Sorn, desert world: a long beam with eight sun sails, a water and sand plant in the middle.
    station_krag_sorn: { kind: 'station', idx: 5, mid: 0, family: 'krag', width: 560, mats: SAND, dock: [0, -0.02, 0.46], spill: 0xff8a24,
      parts: [
        ...truss([-0.98, 0.06, 0], [0.98, 0.06, 0], 0.036, 22),
        ...two(s => [0.52, 0.84].flatMap((r, i) => [
          ['lathe', { m: 'iron', at: [s * r - 0.05, 0.06, 0], seg: 16, prof: [[0, 0], [0, 0.075], [0.1, 0.075], [0.1, 0]] }], orb('alarm', 0.02, [s * r, 0.15, 0], { halo: 0.1 }),
          ...two(z => tip([
            ['plate', { m: 'iron', y: [-0.012, 0.01], b: 0.005, shape: box(-0.13, 0.13, z > 0 ? 0.12 : -0.8, z > 0 ? 0.8 : -0.12) }], ['tube', { m: 'trim', r: 0.013, pts: [[0, 0, z * 0.05], [0, 0.018, z * 0.4], [0, 0, z * 0.84]] }],
            ...around(10, 0, (_, k) => [['plate', { m: (k * 3 + i) % 7 ? 'solar' : 'sun', at: [k % 2 ? 0.062 : -0.062, 0, z * (0.2 + (k >> 1) * 0.131)], y: [0, 0.018], b: 0.004, shape: box(-0.052, 0.052, -0.056, 0.056) }]]), orb('bea' + (i * 2 + (z > 0 ? 1 : 0)), 0.02, [0, 0.01, z * 0.86], { halo: 0.09 }),
          ], [30, 0, 0], [s * r, 0.06, 0])) ])),
        // the plant: drum, glazed collar, hopper on top, two water balls, a spout below
        drum('sand', [[-0.22, 0.24], [-0.12, 0.3], [0.1, 0.3]], { yaw: 20, lin: 1, rivet: 1, cols: [-0.22, -0.12, 0.1], rows: [0, 0.25, 0.5, 0.75, 1], key: { ...KEYK, s: 'sand' }, paint: 'rs ro rs rt', port: 'rt rs ro rs' }), ['tube', { m: 'owner', closed: 1, r: 0.0125, pts: at12(0.312, -0.1) }],
        ['lathe', { m: 'iron', axis: 'y', seg: 40, prof: [[0.08, 0.3], [0.1, 0.335], [0.12, 0.335], [0.13, 0.32, 'rust'], [0.2, 0.25, 'iron'], [0.21, 0.26], [0.225, 0.25], [0.225, 0]] }], ...around(14, 8, (a, i) => [pane('win' + (i * 3) % 4, 0.29, a, 0.165, 0.08, 0.06, 45)]), ...around(7, 14, (a, i) => [pane('win' + i % 4, 0.303, a, 0, 0.05, 0.05)]),
        ['lathe', { m: 'sand', axis: 'y', seg: 28, prof: [[0.2, 0.13], [0.3, 0.12, 'orange'], [0.44, 0.23, 'iron'], [0.47, 0.245, 'iron'], [0.49, 0.235, 'iron'], [0.48, 0.21, 'dune'], [0.53, 0.09, 'dune'], [0.555, 0]] }], ...around(4, 45, a => [['tube', { m: 'iron', r: 0.013, pts: [at(0.22, a, 0.2), at(0.235, a, 0.45)] }]]),
        ...two(s => [orb('teal', 0.1, [s * 0.2, 0.3, -0.16], { seg: 18, prof: [-90, -60, -30, 0, 30, 60, 90].map(a => [0.105 * sin(a * RAD), 0.105 * cos(a * RAD)]) }), ['lathe', { m: 'iron', axis: 'y', at: [s * 0.2, 0.3, -0.16], prof: [[-0.012, 0.09], [-0.012, 0.113], [0.012, 0.113], [0.012, 0.09]] }]]), ...mast('iron', 'bea0', [0.15, 0.4, -0.18], 0.012, 0.36, 0.026),
        ['lathe', { m: 'rust', axis: 'y', seg: 26, prof: [[-0.62, 0], [-0.62, 0.03, 'core'], [-0.6, 0.045, 'iron'], [-0.52, 0.05, 'iron'], [-0.5, 0.08], [-0.22, 0.2]] }], ...around(3, 30, a => [['tube', { m: 'iron', r: 0.014, pts: [at(0.25, a, -0.2), at(0.08, a, -0.5)] }]]),
        ...siren(0.33, [140, 220, 320, 40], 0.1, 0.02),
        ...move([['plate', { m: 'rust', y: [-0.1, -0.05], b: 0.01, shape: box(0.26, 0.5, -0.07, 0.07), rivets: [0.05, 0.006, 'trim'] }]], 90), ...shift(kragPad(0.19, -0.02), [0, 0, 0.47]),
      ],
      groups: [{ spin: 0.35, at: [-0.16, 0.42, 0.02], parts: [['lathe', { m: 'iron', axis: 'y', prof: [[-0.26, 0.03], [-0.02, 0.024], [0.09, 0.018], [0.1, 0]] }], ['lathe', { m: 'trim', axis: 'y', seg: 24, at: [0, 0.12, 0], rot: [0, 0, -50], prof: [[0, 0.02, 'iron'], [0.004, 0.05, 'iron'], [0.035, 0.12], [0.042, 0.12], [0.014, 0.05], [0.01, 0]] }], orb('bea2', 0.015, [0.075, 0.185, 0], { halo: 0.06 })] }] },

    // Wrecker's Anchorage: a ship picked down to its ribs, the breaker's tower and crane beside it, an anchor on its chain.
    station_krag_wreck: { kind: 'station', idx: 8, mid: 0.12, family: 'krag', width: 560, mats: WRECK, dock: [0.12, -0.06, 0.52], spill: 0xff8a24,
      parts: [
        // keel, stem and ribs
        ['tube', { m: 'bone', r: [0.06, 0.035], pts: [[0.3, -0.2, -0.05], [-0.3, -0.22, -0.05], [-0.72, -0.2, -0.05], [-0.92, -0.02, -0.05], [-0.98, 0.3, -0.05]] }],
        ...[[-0.86, 0.34, 0.2], [-0.7, 0.56, 0.3], [-0.53, 0.72, 0.36], [-0.36, 0.78, 0.38], [-0.19, 0.7, 0.37], [-0.02, 0.44, 0.34]].flatMap(([x, h, w], i) => two(z => { const f = i === 4 && z > 0 ? 0.55 : i === 2 && z < 0 ? 0.7 : 1; return [['tube', { m: i % 2 ? 'bone' : 'rust', r: [0.034, 0.02], pts: [[x, -0.2, -0.05 + z * 0.02], [x, -0.12, -0.05 + z * w * 0.7], [x - 0.01, h * 0.3 * f, -0.05 + z * w], [x - 0.02, h * 0.7 * f, -0.05 + z * w * 0.92], [x - 0.03, h * f, -0.05 + z * w * (f < 1 ? 0.9 : 0.55)]] }]]; })),
        ...two(z => [['tube', { m: 'iron', r: 0.014, pts: [[0.05, 0.02, -0.05 + z * 0.35], [-0.36, 0.04, -0.05 + z * 0.38], [-0.7, 0.03, -0.05 + z * 0.29], [-0.97, 0.05, -0.05]] }]]),
        // plating still on
        ...[[-0.45, 0.2, 'teal', 0.15, 0.13], [-0.27, 0.34, 'orange', 0.1, 0.16], [-0.62, 0.05, 'plum', 0.12, 0.1], [-0.12, 0.08, 'teal', 0.13, 0.11]].map(([x, y, m, w, h], i) => ['plate', { m, at: [x, y, -0.4 + i % 2 * 0.015], rot: [-100, 0, i * 4 - 6], y: [-0.012, 0.012], b: 0.005, shape: box(-w, w, -h, h), frame: [0.016, 'iron', m], rivets: [0.05, 0.006, 'trim'] }]),
        ...[[-0.6, -0.12, 'rust', 0.1], [-0.36, -0.12, 'orange', 0.12], [-0.12, -0.1, 'plum', 0.1]].map(([x, y, m, w], i) => ['plate', { m, at: [x, y, 0.23], rot: [48, 0, i * 5 - 5], y: [-0.012, 0.012], b: 0.005, shape: box(-w, w, -0.1, 0.1), rivets: [0.045, 0.006, 'trim'] }]),
        ['lathe', { m: 'iron', at: [-0.08, -0.06, -0.05], seg: 20, prof: [[0, 0], [0, 0.13], [0.22, 0.15, 'rust'], [0.24, 0.12, 'rust'], [0.36, 0.11], [0.36, 0]] }],
        // the breaker's tower: whatever was at hand, stacked
        ['plate', { m: 'plum', y: [-0.26, -0.14], b: 0.016, slope: 0.012, shape: [[0.16, -0.32], [0.62, -0.42], [0.9, -0.22], [0.96, 0.14], [0.74, 0.36], [0.24, 0.32]], frame: [0.03, 'iron', 'rust'], rivets: [0.08, 0.009, 'trim'] }], ['tube', { m: 'owner', closed: 1, r: 0.0125, pts: [[0.155, -0.325], [0.62, -0.43], [0.905, -0.225], [0.965, 0.145], [0.745, 0.367], [0.24, 0.328]].flatMap((q, i, l) => { const n = l[(i + 1) % 6]; return [0.06, 0.5, 0.94].map(f => [lerp(q[0], n[0], f), lerp(q[1], n[1], f)]); }).map(([x, z]) => [x, -0.2, z]) }],
        ...shift([drum('teal', [[-0.15, 0.27], [0.16, 0.26]], { yaw: 25, lin: 1, rivet: 1, cols: [-0.15, 0, 0.16], rows: [0, 0.25, 0.5, 0.75, 1], key: KEYK, paint: 'to rt pt ot', port: 'pt to rt to' }), ['lathe', { m: 'iron', axis: 'y', seg: 36, prof: [[0.14, 0.26], [0.16, 0.29], [0.19, 0.29], [0.2, 0.27, 'rust'], [0.23, 0.2, 'rust'], [0.23, 0]] }], ...around(9, 20, (a, i) => [pane('win' + (i * 3) % 4, 0.264, a, 0.05, 0.065, 0.075)])], [0.58, 0, -0.06]),
        ...tip(kragModule('orange', 2), [0, 24, 0], [0.56, 0.37, -0.08]), ...tip(kragModule('plum', 1), [0, -38, 0], [0.76, 0.06, 0.12]), ...tip(kragSection('to ot rr', 1), [0, -14, 8], [0.68, 0.6, -0.1]),
        // crane: post, jib, stays
        ...truss([0.42, 0.45, -0.12], [0.42, 1.12, -0.12], 0.034, 9, 'yellow'), ...truss([0.72, 1.02, -0.12], [-0.68, 1.02, -0.06], 0.03, 18, 'yellow'), ['plate', { m: 'iron', at: [0.7, 0.96, -0.12], y: [-0.08, 0.08], b: 0.012, shape: box(-0.08, 0.08, -0.07, 0.07) }],
        ...[-0.62, -0.1, 0.7].map(x => ['tube', { m: 'iron', r: 0.008, pts: [[0.42, 1.24, -0.12], [x, 1.04, -0.1]] }]), ['tube', { m: 'yellow', r: 0.022, pts: [[0.42, 1.1, -0.12], [0.42, 1.25, -0.12]] }], orb('bea0', 0.034, [0.42, 1.28, -0.12], { halo: 0.13 }), orb('bea2', 0.022, [-0.7, 1.06, -0.06], { halo: 0.09 }), ['tube', { m: 'iron', r: 0.007, pts: [[-0.56, 1, -0.06], [-0.56, 0.74, -0.06]] }],
        // the anchor
        ...around(3, 0, (_, i) => [['tube', { m: 'iron', closed: 1, r: 0.012, pts: oval(0.034, 0.022, 8).map(([a, b]) => i % 2 ? [0.74, -0.24 - i * 0.05 + a, 0.3 + b] : [0.74 + b, -0.24 - i * 0.05 + a, 0.3]) }]]),
        ...shift([['tube', { m: 'iron', closed: 1, r: 0.014, pts: oval(0.045, 0.045, 10).map(([a, b]) => [a, b, 0]) }], ['tube', { m: 'dark', r: [0.024, 0.034], pts: [[0, -0.04, 0], [0, -0.42, 0]] }], ['tube', { m: 'bronze', r: 0.02, pts: [[-0.13, -0.1, 0], [0.13, -0.1, 0]] }], ['tube', { m: 'dark', r: 0.034, pts: [[-0.23, -0.24, 0], [-0.17, -0.37, 0], [0, -0.44, 0], [0.17, -0.37, 0], [0.23, -0.24, 0]] }], ...two(s => [['plate', { m: 'dark', at: [s * 0.225, -0.24, 0], rot: [-90, 0, s * -12], y: [-0.02, 0.02], b: 0.006, shape: [[-0.07, -0.05], [0.07, -0.05], [0, 0.09]] }]])], [0.74, -0.42, 0.3]),
        ...shift(siren(0.3, [30, 100, 170, 300], 0.2, 0.02), [0.58, 0, -0.06]),
        ['plate', { m: 'rust', y: [-0.16, -0.1], b: 0.01, shape: [[0.05, 0.2], [0.3, 0.12], [0.3, 0.46], [0.05, 0.46]], rivets: [0.05, 0.007, 'trim'] }], ...shift(kragPad(0.185, -0.06), [0.12, 0, 0.52]),
      ],
      groups: [{ spin: 0.22, at: [-0.56, 0.64, -0.06], parts: [['tube', { m: 'iron', r: 0.006, pts: [[0, 0.12, 0], [-0.09, 0.03, 0]] }], ['tube', { m: 'iron', r: 0.006, pts: [[0, 0.12, 0], [0.09, 0.03, 0]] }], ['plate', { m: 'teal', y: [-0.07, 0.03], b: 0.012, shape: [[-0.13, -0.05], [0.06, -0.08], [0.13, 0.02], [0.04, 0.08], [-0.11, 0.06]], frame: [0.016, 'iron', 'teal'] }], orb('bea1', 0.016, [0.05, 0.04, 0], { halo: 0.07 })] }] },

    // Vesper, nearest the sun: a parasol with everything in its shade.
    station_vex_vesper: { kind: 'station', idx: 1, mid: 0.1, family: 'vex', width: 560, mats: { ...VEX, foil: FOIL }, dock: [0, -0.06, 0.52], spill: 0xff5a52,
      parts: [
        ['lathe', { m: 'black', axis: 'y', seg: 28, prof: [[0.02, 0.2], [0.06, 0.12, 'silver'], [0.09, 0.12, 'silver'], [0.1, 0.085], [0.38, 0.07, 'line'], [0.4, 0.07, 'line'], [0.41, 0.07], [0.74, 0.075, 'silver'], [0.78, 0.13, 'silver'], [0.82, 0.13, 'dark'], [0.88, 0.3, 'dark']] }],
        ...around(6, 0, a => [['tube', { m: 'silver', r: 0.012, pts: [at(0.09, a, 0.5), at(0.42, a, 0.82), at(0.78, a, 0.88)] }]]),
        // two round decks, a spike below
        ['lathe', { m: 'black', axis: 'y', seg: 56, prof: [[-0.18, 0.2, 'dark'], [-0.16, 0.44, 'silver'], [-0.13, 0.465, 'silver'], [-0.1, 0.465], [-0.02, 0.44], [0.01, 0.4, 'silver'], [0.02, 0.38, 'dark'], [0.02, 0.27], [0.1, 0.25], [0.13, 0.21, 'silver'], [0.14, 0.19, 'dark'], [0.14, 0]] }],
        ['lathe', { m: 'black', axis: 'y', seg: 30, prof: [[-0.8, 0], [-0.78, 0.012, 'silver'], [-0.6, 0.03, 'line'], [-0.58, 0.032, 'line'], [-0.57, 0.034], [-0.36, 0.09, 'silver'], [-0.34, 0.12, 'silver'], [-0.31, 0.12], [-0.28, 0.2, 'dark'], [-0.17, 0.32]] }],
        ['tube', { m: 'owner', closed: 1, r: 0.0125, pts: at12(0.455, -0.055) }], ...around(20, 9, (a, i) => i % 5 === 4 ? [] : [pane('win' + i % 4, 0.466, a, -0.115, 0.07, 0.035)]), ...around(10, 0, (a, i) => [pane('win' + (i * 3) % 4, 0.263, a, 0.06, 0.06, 0.03, 12)]), ...around(8, 22.5, a => [['plate', { m: 'line', y: [0.0, 0.03], b: 0.003, shape: arc(0.32, 0.333, a - 15, a + 15, 4) }]]),
        ...[200, 340].flatMap(a => vexBoom(a).map(([t, o]) => [t, { ...o, at: add(o.at, at(-0.07, a, -0.14)) }])), ...siren(0.43, [45, 135, 225, 315], 0.0, 0.022), ...mast('silver', 'bea1', [0.3, 0.0, -0.14], 0.01, 0.3, 0.02), ...mast('silver', 'bea3', [-0.32, 0.0, 0.1], 0.01, 0.2, 0.02),
        ...shift(vexPad(0.19, -0.06), [0, 0, 0.55]),
      ],
      groups: [{ spin: 0.05, at: [0, 0.12, 0], parts: [
        ['lathe', { m: 'foil', axis: 'y', flute: [12, 0.09], prof: [[0.78, 0.1, 'dark'], [0.755, 0.6, 'dark'], [0.7, 0.955, 'silver'], [0.705, 0.985, 'silver'], [0.725, 0.985, 'silver'], [0.74, 0.96], [0.81, 0.7, 'silver'], [0.816, 0.68, 'black'], [0.835, 0.6, 'black'], [0.845, 0.57, 'foil'], [0.89, 0.3, 'silver'], [0.91, 0.27, 'black'], [0.93, 0.15, 'black'], [0.94, 0]] }],
        ...around(12, 15, a => [['tube', { m: 'silver', r: 0.011, pts: [at(0.2, a, 0.92), at(0.5, a, 0.858), at(0.7, a, 0.81), at(0.89, a, 0.742)] }]]), orb('bea0', 0.032, [0, 0.96, 0], { halo: 0.16 }), ...around(6, 0, (a, i) => [orb('win' + i % 4, 0.013, at(0.925, a + 15, 0.735)), orb('line', 0.013, at(0.925, a + 45, 0.735))]),
      ] }] },

    // Arix, ringed gas giant: a gas works. Four tall tanks out on arms round the open well, their intakes hanging in the gas.
    station_vex_arix: { kind: 'station', idx: 3, mid: 0.08, family: 'vex', width: 560, mats: { ...VEX, foil: FOIL }, dock: [0, 0.1, 0], spill: 0xff5a52,
      parts: [
        ['lathe', { m: 'black', axis: 'y', seg: 56, prof: [[-0.24, 0], [-0.24, 0.24, 'dark'], [-0.12, 0.36, 'silver'], [-0.09, 0.375, 'silver'], [-0.06, 0.375], [0.07, 0.355], [0.12, 0.325, 'silver'], [0.135, 0.3, 'silver'], [0.13, 0.27, 'dark'], [0.05, 0.25], [0.05, 0]] }], ['tube', { m: 'owner', closed: 1, r: 0.0125, pts: at12(0.378, -0.02) }],
        ...vexPad(0.23, 0.1), ...around(16, 6, (a, i) => i % 4 === 3 ? [] : [pane('win' + i % 4, 0.368, a, 0.03, 0.06, 0.032, 6)]), ...around(4, 0, a => [['plate', { m: 'line', y: [0.09, 0.13], b: 0.003, shape: arc(0.312, 0.324, a + 25, a + 65, 4) }]]), ...around(8, 0, (a, i) => [pane('win' + (i * 3) % 4, 0.3, a, -0.18, 0.05, 0.03, -45)]),
        ...ARIX.flatMap(([a, h], i) => [
          ...move([['hull', { m: 'dark', round: 3, secs: [[0.32, 0.07, 0.05, 0.05], [0.45, 0.05, 0.04, 0.04], [0.66, 0.06, 0.05, 0.05]], cols: [0.32, 0.66], bands: [{ m: 'line', x: [0.38, 0.62], q: [0, 0.1], h: 0.004 }] }], ...two(s => [['tube', { m: 'silver', r: 0.013, pts: [[0.34, 0.03, s * 0.075], [0.5, 0.035, s * 0.07], [0.68, 0.03, s * 0.08]] }]])], a),
          ...shift(vexTank(h, i), at(0.775, a)) ]),
        ...siren(0.33, [0, 90, 180, 270], 0.135, 0.02),
      ],
      groups: [{ spin: 0.1, at: [0, -0.24, 0], parts: [['lathe', { m: 'silver', axis: 'y', seg: 26, prof: [[-0.34, 0], [-0.33, 0.02, 'line'], [-0.3, 0.03], [-0.12, 0.05, 'black'], [-0.1, 0.16, 'silver'], [-0.07, 0.17, 'silver'], [-0.05, 0.16, 'dark'], [0, 0.12, 'dark']] }], ...around(3, 0, a => [['tube', { m: 'silver', r: 0.01, pts: [at(0.16, a, -0.08), at(0.24, a, -0.14), at(0.25, a, -0.2)] }], orb('bea1', 0.016, at(0.25, a, -0.21), { halo: 0.07 })])] }] },

    // Cinder, lava world: a needle that hangs over the heat, black wings full of glowing cooling lines.
    station_vex_cinder: { kind: 'station', idx: 2, mid: 0.1, family: 'vex', width: 560, mats: { ...VEX, ember: glow(0xff6a20, 'steady') }, dock: [0, 0.0, 0.52], spill: 0xff6a30,
      parts: [
        ['lathe', { m: 'black', axis: 'y', seg: 36, prof: [[-0.86, 0], [-0.8, 0.014, 'silver'], [-0.55, 0.05, 'ember'], [-0.53, 0.054, 'ember'], [-0.52, 0.06], [-0.24, 0.17, 'silver'], [-0.2, 0.2, 'silver'], [-0.17, 0.2], [0, 0.215, 'silver'], [0.02, 0.235, 'silver'], [0.05, 0.235], [0.24, 0.185, 'line'], [0.255, 0.18, 'line'], [0.265, 0.178], [0.5, 0.115, 'silver'], [0.52, 0.14, 'silver'], [0.56, 0.14, 'silver'], [0.58, 0.105], [0.82, 0.062, 'line'], [0.835, 0.06, 'line'], [0.845, 0.058], [1.04, 0.03, 'silver'], [1.3, 0.01, 'silver'], [1.32, 0]] }], orb('bea0', 0.024, [0, 1.33, 0], { halo: 0.16 }),
        ['lathe', { m: 'black', axis: 'y', seg: 40, prof: [[0.53, 0.1], [0.55, 0.2, 'silver'], [0.565, 0.235, 'silver'], [0.585, 0.235], [0.61, 0.2, 'line'], [0.615, 0.19, 'line'], [0.62, 0.18], [0.64, 0.1]] }], ...around(8, 22, (a, i) => [pane('win' + i % 4, 0.237, a, 0.577, 0.05, 0.014)]),
        ...[[0, 1], [180, 1], [52, 0.72], [128, 0.72], [232, 0.72], [308, 0.72]].flatMap(([a, k], i) => { const q = l => l.map(([r, y]) => [0.12 + (r - 0.12) * k, y * (0.55 + 0.45 * k)]); return [
          fin('black', a, q([[0.12, 0.42], [0.3, 0.27], [0.72, -0.02], [1, -0.4], [0.985, -0.5], [0.9, -0.42], [0.6, -0.3], [0.4, -0.36], [0.12, -0.18]]), 0.016), ['tube', { m: 'silver', r: 0.0125, pts: q([[0.13, 0.42], [0.3, 0.275], [0.72, -0.012], [1, -0.4]]).map(([r, y]) => at(r, a, y)) }],
          ...around(5, 0, (_, j) => { const r = 0.27 + j * 0.115; return [fin('ember', a, q([[r, 0.2 - j * 0.085], [r + 0.022, 0.185 - j * 0.085], [r + 0.022, -0.22 - j * 0.028], [r, -0.23 - j * 0.028]]), 0.021)]; }), orb(k === 1 ? 'alarm' : 'bea' + i % 4, 0.018, at(0.12 + 0.875 * k, a, -0.37 * (0.55 + 0.45 * k)), { halo: 0.09 }) ]; }),
        ...around(3, 0, (_, j) => around(6, 30, (a, i) => [pane('win' + (i + j) % 4, [0.205, 0.155, 0.128][j], a, [0.13, 0.36, 0.45][j], [0.07, 0.05, 0.04][j], 0.028, 14)])), ...siren(0.2, [90, 270], 0.24, 0.02),
        ...move([['plate', { m: 'dark', y: [-0.06, -0.01], b: 0.01, shape: box(0.18, 0.4, -0.05, 0.05), frame: [0.012, 'silver', 'black'] }]], 90), ...shift(vexPad(0.185, 0), [0, 0, 0.54]),
      ],
      groups: [{ spin: 0.12, parts: [['lathe', { m: 'black', axis: 'y', seg: 48, prof: [[0.02, 0.27], [0.0, 0.33, 'silver'], [0.03, 0.345, 'silver'], [0.07, 0.335], [0.09, 0.3, 'silver'], [0.09, 0.27, 'dark'], [0.02, 0.27]] }], ['tube', { m: 'owner', closed: 1, r: 0.0115, pts: at12(0.322, 0.085) }], ...around(12, 0, (a, i) => i % 3 === 2 ? [] : [pane('win' + i % 4, 0.341, a, 0.048, 0.06, 0.026, 8)]), ...around(3, 60, a => [['plate', { m: 'silver', y: [0.03, 0.06], b: 0.006, at: at(0.25, a), rot: [0, -a, 0], shape: box(-0.06, 0.04, -0.02, 0.02) }]])] }] },

    // Halveth, ringed gas giant: a bell over long arms, girdled by a leaning ring of crystal like its planet's.
    station_nox_halveth: { kind: 'station', idx: 6, mid: 0.02, family: 'nox', width: 560, mats: NOX, dock: [0.04, -0.16, 0.45], spill: 0x46d8c0,
      parts: [
        drum('shell', [[-0.22, 0.16], [-0.12, 0.3], [0.06, 0.4], [0.1, 0.405]], { cols: [-0.22, -0.06, 0.1], rows: [0, 0.2, 0.45, 0.7, 1], key: KEYN, paint: 'kt ks kt ki', port: 'ks kt ki kt' }), ['lathe', { m: 'shell', axis: 'y', seg: 44, prof: [[0.08, 0.4], [0.1, 0.43], [0.13, 0.43], [0.17, 0.4], [0.18, 0.37], [0.18, 0]] }],
        ...around(24, 4, (a, i) => i % 6 === 5 ? [] : [pane('win' + i % 4, 0.416, a, 0.152, 0.055, 0.02, 45, { shape: soft(-0.011, 0.011, -0.03, 0.03, 0.01, 2) })]),
        ['lathe', { m: 'tide', axis: 'y', flat: 1, twist: 1, seg: 11, prof: [[0.16, 0.38, 'tide'], [0.32, 0.4, 'sea'], [0.48, 0.355, 'sea'], [0.62, 0.26, 'iris'], [0.71, 0.14, 'iris'], [0.74, 0]] }],
        ...noxRibs([0.032, 0.019], [[0.4, 0.16], [0.41, 0.32], [0.365, 0.48], [0.27, 0.62], [0.12, 0.72]]), ['tube', { m: 'owner', closed: 1, r: 0.0125, pts: at12(0.436, 0.115) }],
        ['tube', { m: 'trim', closed: 1, r: 0.017, pts: at12(0.13, 0.725) }], ['lathe', { m: 'core', axis: 'y', flat: 1, twist: 1, seg: 7, prof: [[0.7, 0.112, 'gem'], [0.76, 0.1, 'gem'], [0.8, 0.055, 'core'], [0.82, 0]] }], orb('bea0', 0.03, [0, 0.83, 0], { halo: 0.22 }), ...siren(0.42, [100, 190, 260, 340], 0.19, 0.02),
        // the leaning ring
        ...tip([...around(18, 0, (a, i) => [['plate', { m: ['tide', 'iris', 'sea'][i % 3], y: [-0.022, 0.022], b: 0.01, shape: arc(0.66, 0.79, a + 1, a + 19, 3) }], ['plate', { m: ['iris', 'sea', 'tide'][i * 2 % 3], y: [-0.016, 0.016], b: 0.008, shape: arc(0.82, i % 3 ? 0.93 : 0.96, a + 6, a + 24, 3) }]]), ...[0.65, 0.805].map((r, i) => ['tube', { m: i ? 'trim' : 'shell', closed: 1, r: i ? 0.017 : 0.028, pts: at12(r, 0) }]), ...around(9, 10, (a, i) => [orb('win' + i % 4, 0.02, at(0.805, a, 0.02), { halo: 0.06 })])], [0, 0, 19], [0, 0.3, 0]),
        ...[20, 200].map(a => { const e = at(0.65, a), t = 19 * RAD; return ['tube', { m: 'violet', r: 0.028, pts: [at(0.38, a, 0.28), at(0.5, a, 0.3 + 0.1 * cos(a * RAD)), [e[0] * cos(t), 0.3 + e[0] * sin(t), e[2]]] }]; }),
        ['tube', { m: 'shell', r: [0.06, 0.045], pts: [[0.02, -0.1, 0.2], [0.03, -0.2, 0.34], [0.04, -0.22, 0.46]] }], ...shift(noxPad(0.18, -0.16), [0.04, 0, 0.48]),
      ],
      groups: [{ sway: 0.1, parts: around(9, 100, (a, i) => { const r = 0.24 + 0.05 * (i % 2), l = [0.95, 0.7, 0.85][i % 3]; return i % 9 === 0 ? [] : [['tube', { m: i % 2 ? 'limb' : 'violet', r: [0.045, 0.01], pts: [at(0.16, a, -0.12), at(r, a, -0.2 - l * 0.25), at(r + 0.14, a + 10, -0.2 - l * 0.55), at(r + 0.1, a + 24, -0.2 - l * 0.8), at(r + 0.24, a + 20, -0.2 - l)] }]]; }) },
        { spin: 0.07, parts: [[60, 0.56, 0.045], [190, 0.6, 0.034], [300, 0.54, 0.026]].flatMap(([a, r, s]) => [orb('coral', s, at(r, a, -0.08), { seg: 14 }), orb('bea1', s * 0.4, at(r, a, -0.08 + s), { halo: 0.06 })]) }] },

    // Nox Prime, dark world: the vault, a crown of black crystal round a sealed door.
    station_nox_prime: { kind: 'station', idx: 7, mid: 0.06, family: 'nox', width: 560, mats: { ...NOX, night: [0x2b2358, 'gem', 0.95, 0, 0.35], dusk: [0x4a2f86, 'gem', 0.9, 0, 0.3], stone: [0x453a78, 'paint', 0.75, 0.15, 0.2] }, dock: [0, -0.1, 0.5], spill: 0x7a4ce0,
      parts: [
        ['lathe', { m: 'night', axis: 'y', flat: 1, twist: 1, seg: 12, prof: [[-0.62, 0], [-0.42, 0.13], [-0.24, 0.36, 'dusk'], [-0.08, 0.46], [0.08, 0.42, 'dusk'], [0.2, 0.26], [0.24, 0]] }],
        ...[[0, 3, 1.26, 0.17], [205, 17, 1.02, 0.125], [325, 21, 1.1, 0.13], [265, 14, 0.94, 0.13], [172, 36, 0.98, 0.12], [8, 42, 0.92, 0.12], [150, 30, 0.6, 0.1], [35, 26, 0.68, 0.1], [186, 62, 0.8, 0.105], [352, 68, 0.76, 0.1], [225, 48, 0.78, 0.1], [310, 50, 0.72, 0.1], [140, 66, 0.5, 0.075], [42, 64, 0.52, 0.08], [100, 28, 0.44, 0.08]].map(([a, l, h, r], i) => gem(l > 34 && i % 5 ? 'stone' : ['night', 'dusk', 'night', 'iris'][i % 4], a, l, i ? 0.17 : 0, 0, h, r)),
        // veins of light at the feet of the crystals
        ...around(10, 12, (a, i) => [orb(i % 2 ? 'core' : 'win' + i % 4, 0.026, at(0.4, a, 0.12), { halo: 0.1 })]), ['tube', { m: 'trim', closed: 1, r: 0.024, pts: at12(0.468, -0.09) }], ['tube', { m: 'owner', closed: 1, r: 0.0125, pts: at12(0.492, -0.075) }],
        // the door
        ...tip([['lathe', { m: 'trim', axis: 'y', seg: 32, prof: [[-0.08, 0.15], [0.02, 0.165], [0.04, 0.155], [0.045, 0.125, 'shell'], [0.03, 0.12, 'shell'], [0.03, 0.06, 'trim'], [0.045, 0.055, 'trim'], [0.05, 0.035, 'core'], [0.055, 0]] }], ...around(8, 0, a => [['plate', { m: 'trim', y: [0.02, 0.05], b: 0.004, shape: [[0.055, -0.012], [0.12, -0.008], [0.12, 0.008], [0.055, 0.012]].map(([x, z]) => [x * cos(a * RAD) - z * sin(a * RAD), x * sin(a * RAD) + z * cos(a * RAD)]) }]])], [58, 0, 0], [0, 0.1, 0.4]),
        orb('bea0', 0.03, [0.06, 1.28, 0], { halo: 0.2 }), orb('bea2', 0.02, [-0.44, 0.96, 0.17], { halo: 0.1 }), ...siren(0.44, [60, 120, 215, 325], 0.08, 0.02),
        ['tube', { m: 'shell', r: [0.07, 0.05], pts: [[0, -0.16, 0.3], [0, -0.2, 0.42], [0, -0.17, 0.54]] }], ...shift(noxPad(0.18, -0.1), [0, 0, 0.51]),
      ],
      groups: [{ spin: 0.05, parts: around(7, 0, (a, i) => { const r = 0.72 + 0.05 * (i % 3), y = [-0.1, 0.06, -0.24][i % 3]; return [['lathe', { m: i % 2 ? 'dusk' : 'iris', axis: 'y', flat: 1, seg: 5, at: at(r, a, y), rot: [i * 40, 0, 20 + i * 13], prof: [[-0.09, 0], [-0.02, 0.035], [0.03, 0.03], [0.08, 0]] }]]; }) }] },

    // Shrine Terminus, deep space: a great standing ring on a stepped island, a stone hanging in its middle.
    station_nox_shrine: { kind: 'station', idx: 9, mid: 0.08, family: 'nox', width: 560, mats: { ...NOX, pale: [0xa9a3cc, 'paint', 0.45, 0.5, 0.06], pale2: [0x7f79aa, 'paint', 0.45, 0.6, 0.08] }, dock: [0, -0.06, 0.5], spill: 0x46d8c0,
      parts: [
        ...[[-0.2, -0.12, 0.56, 'pale2'], [-0.13, -0.05, 0.42, 'pale'], [-0.06, 0.02, 0.3, 'pale2']].map(([y0, y1, R, m]) => ['plate', { m, y: [y0, y1], b: 0.014, shape: oval(R * 1.05, R * 0.74, 14), frame: [0.03, 'trim', m] }]), ['lathe', { m: 'pale2', axis: 'y', flat: 1, twist: 1, seg: 9, sq: [1.05, 0.74], prof: [[-0.74, 0], [-0.5, 0.14, 'shell'], [-0.3, 0.36], [-0.2, 0.52]] }], ['tube', { m: 'owner', closed: 1, r: 0.0125, pts: oval(0.6, 0.426, 12).map(([x, z]) => [x, -0.15, z]) }],
        // the ring: stone, bronze joints, runes of light, rays
        ...around(12, 0, (a, i) => { const c = [0, 0.6, -0.06], p = r => q => add(c, [r * cos(q * RAD), r * sin(q * RAD), 0]); return [['tube', { m: i % 2 ? 'pale' : 'pale2', r: 0.066, pts: [a + 2, a + 10, a + 20, a + 28].map(p(0.68)) }], ...tip([['lathe', { m: 'trim', axis: 'y', seg: 18, prof: [[-0.02, 0.06], [-0.02, 0.09], [0.02, 0.09], [0.02, 0.06], [0.02, 0]] }]], [0, 0, a], p(0.68)(a)), orb('win' + i % 4, 0.024, add(p(0.68)(a + 15), [0, 0, 0.06]), { halo: 0.07 }),
          ...(a === 270 || a === 240 || a === 300 ? [] : [['lathe', { m: i % 3 ? 'iris' : 'gem', flat: 1, seg: 5, at: p(0.73)(a), rot: [0, 0, a], prof: [[0, 0], [0.02, 0.05], [0.06, 0.055], [i % 3 ? 0.14 : 0.23, 0]] }]])]; }),
        ['tube', { m: 'core', closed: 1, r: 0.012, pts: Array.from({ length: 16 }, (_, i) => [0.6 * cos(i * TAU / 16), 0.6 + 0.6 * sin(i * TAU / 16), -0.06]) }],
        ...[[-0.42, 0.1], [0.42, 0.1], [-0.3, 0.27], [0.32, 0.26], [-0.46, -0.12], [0.47, -0.12]].flatMap(([x, z], i) => [['lathe', { m: 'shell', axis: 'y', at: [x, -0.12, z], prof: [[0, 0.04], [0.02, 0.03], [0.1 + 0.03 * (i % 3), 0.024], [0.12 + 0.03 * (i % 3), 0.036, 'trim'], [0.13 + 0.03 * (i % 3), 0]] }], orb(i % 2 ? 'bea1' : 'bea3', 0.022, [x, 0.03 + 0.03 * (i % 3), z], { halo: 0.1 })]), orb('bea0', 0.03, [0, 1.51, -0.06], { halo: 0.16 }),
        ...siren(0.45, [35, 145, 200, 340], -0.08, 0.02),
        ...coral([-0.52, -0.14, 0.0], 0.2, 3), ...coral([0.53, -0.14, 0.02], 0.24, 5), ['tube', { m: 'shell', r: [0.06, 0.05], pts: [[0, -0.18, 0.3], [0, -0.16, 0.42], [0, -0.12, 0.52]] }], ...shift(noxPad(0.18, -0.06), [0, 0, 0.52]),
      ],
      groups: [{ spin: 0.3, at: [0, 0.6, -0.06], parts: [['lathe', { m: 'cyan2', axis: 'y', flat: 1, twist: 1, seg: 7, prof: [[-0.26, 0], [-0.1, 0.12, 'sea'], [0.06, 0.13, 'iris'], [0.27, 0]] }], ['tube', { m: 'trim', closed: 1, r: 0.013, pts: at12(0.2, -0.02) }], ...around(3, 0, a => [orb('win1', 0.02, at(0.2, a, -0.02), { halo: 0.1 })])] }] },

    outpost_vex: { kind: 'outpost', name: 'Vex outpost', mid: 0, tall: 1.1, family: 'vex', width: 170, mats: { ...VEX, solar: [0x2a3a5c, 'glass', 0.9, 0] }, dock: [0.66, 0.04, 0.0], spill: 0xff5a52,
      parts: [
        ...move([
          ['hull', { m: 'black', round: 2.5, secs: [[-0.56, 0.14, 0.13, 0.12], [-0.48, 0.25, 0.24, 0.18], [-0.25, 0.32, 0.31, 0.22], [0.25, 0.32, 0.31, 0.22], [0.5, 0.25, 0.23, 0.18], [0.6, 0.14, 0.13, 0.12]], cols: [-0.56, -0.27, 0, 0.27, 0.6], rows: [0, 0.4, 0.7, 1], key: { k: 'black', d: 'dark' }, paint: 'kkkk kkkk dddd',
            bands: [{ m: 'line', x: [-0.285, -0.255], q: [0, 0.5], h: 0.012 }, { m: 'line', x: [0.255, 0.285], q: [0, 0.5], h: 0.012 }, { m: 'line', x: [-0.12, 0.2], q: [0.2, 0.222], h: 0.012 }, { m: 'line', x: [0.186, 0.2], q: [0.222, 0.32], h: 0.012 }, { m: 'line', x: [-0.12, -0.106], q: [0.222, 0.32], h: 0.012 }, { m: 'silver', x: [-0.215, -0.195], q: [0, 0.45], h: 0.01 }, { m: 'line', x: [0.44, 0.454], q: [0, 0.17], h: 0.012 }, { m: 'line', x: [0.36, 0.44], q: [0.15, 0.17], h: 0.012 }, ...[0.31, 0.345, 0.38].map(x => ({ m: 'hole', x: [x, x + 0.016], q: [0, 0.09], h: 0.006 })), { m: 'silver', x: [-0.42, -0.405], q: [0, 0.4], h: 0.01 }] }],
          ['tube', { m: 'silver', closed: 1, r: 0.019, pts: soft(-0.6, 0.63, -0.345, 0.345, 0.26, 4).map(([x, z]) => [x, -0.03, z]) }], ['tube', { m: 'owner', closed: 1, r: 0.017, pts: soft(-0.57, 0.6, -0.312, 0.312, 0.24, 4).map(([x, z]) => [x, 0.035, z]) }],
          ['plate', { m: 'dark', y: [-0.2, -0.05], b: 0.015, shape: soft(-0.58, 0.61, -0.325, 0.325, 0.25) }],
          ...two(s => around(4, 0, (_, j) => [['plate', { m: 'win' + j, at: [-0.21 + j * 0.14, -0.115, s * 0.326], rot: [s * 90, 0, 0], y: [-0.01, 0.016], b: 0.004, shape: box(-0.045, 0.045, -0.028, 0.028) }]])),
          ['lathe', { m: 'silver', at: [0.58, 0.02, 0], prof: [[0, 0.1, 'black'], [0.05, 0.095], [0.06, 0.07, 'line'], [0.07, 0.045, 'silver'], [0.2, 0.04], [0.2, 0.055], [0.25, 0.055], [0.25, 0.035, 'white'], [0.262, 0]] }],
          ['lathe', { m: 'silver', axis: 'y', at: [-0.06, 0.29, 0], prof: [[0, 0.1, 'black'], [0.04, 0.095, 'line'], [0.07, 0.09, 'line'], [0.075, 0.075], [0.15, 0.07], [0.19, 0.045], [0.2, 0]] }], orb('bea0', 0.032, [-0.06, 0.51, 0], { halo: 0.16 }),
          ['plate', { m: 'black', at: [0.12, 0.29, 0], y: [-0.02, 0.045], b: 0.008, slope: 0.006, shape: soft(-0.07, 0.07, -0.075, 0.075, 0.025, 2), frame: [0.013, 'silver', 'dark'] }], ['plate', { m: 'win1', at: [0.12, 0.32, 0], y: [0, 0.02], b: 0.003, shape: box(-0.03, 0.03, -0.012, 0.012) }],
          orb('alarm', 0.034, [0.42, 0.26, 0], { halo: 0.18 }), orb('alarm', 0.034, [-0.42, 0.26, -0.1], { halo: 0.18 }), ...mast('silver', 'bea2', [-0.4, 0.2, 0.12], 0.018, 0.42, 0.032),
          // solar wing at the tail
          ['tube', { m: 'silver', r: 0.028, pts: [[-0.52, 0.08, 0], [-0.68, 0.2, 0]] }], ['plate', { m: 'silver', at: [-0.79, 0.24, 0], rot: [0, 0, 22], y: [-0.012, 0.012], b: 0.006, shape: box(-0.13, 0.13, -0.235, 0.235) }],
          ...around(6, 0, (_, j) => [['plate', { m: 'solar', at: [-0.79, 0.24, 0], rot: [0, 0, 22], y: [0, 0.022], b: 0.004, shape: box(-0.112 + (j % 2) * 0.118, -0.006 + (j % 2) * 0.118, -0.218 + (j >> 1) * 0.148, -0.078 + (j >> 1) * 0.148) }]]),
        ], 150),
        ...[60, 240].flatMap((a, i) => move([['lathe', { m: 'black', axis: 'y', seg: 32, prof: [[-0.19, 0], [-0.19, 0.2, 'dark'], [-0.06, 0.265, 'silver'], [-0.03, 0.268], [0.06, 0.25], [0.13, 0.195], [0.15, 0.13, 'silver'], [0.17, 0.125, 'dark'], [0.19, 0.115, 'dark'], [0.19, 0]] }], ['tube', { m: 'line', r: 0.01, pts: [-60, -30, 0, 30, 60].map(t => at(0.222, t, 0.105)) }], ['tube', { m: 'line', r: 0.01, pts: [120, 150, 180, 210, 240].map(t => at(0.222, t, 0.105)) }], ...around(10, 18, (t, k) => [pane('win' + k % 4, 0.263, t, 0.022, 0.06, 0.026, 42)])], a, 0.6)),
        ...move([['plate', { m: 'dark', y: [-0.05, 0], b: 0.01, shape: box(0.2, 0.55, -0.07, 0.07), frame: [0.018, 'silver', 'black'] }]], 0), ...shift(pad('dark', 'silver', 0.255, 0.04, 8, [['plate', { m: 'white', y: [0.02, 0.05], b: 0.003, shape: [[-0.12, -0.1], [-0.062, -0.1], [0, 0.045], [0.062, -0.1], [0.12, -0.1], [0.026, 0.115], [-0.026, 0.115]] }]]), [0.72, 0, 0]),
        ...[105, 195, 300].flatMap(a => move([['tube', { m: 'dark', r: [0.045, 0.03], pts: [[0.25, -0.15, 0], [0.5, -0.32, 0], [0.62, -0.42, 0]] }], ['plate', { m: 'steel', at: [0.64, -0.44, 0], y: [-0.03, 0.02], b: 0.01, shape: box(-0.08, 0.08, -0.07, 0.07) }]], a)),
      ],
      groups: [{ aim: 1, at: at(0.6, 60, 0.19), copies: [at(0.6, 240, 0.19)], parts: [
        ['plate', { m: 'black', y: [0, 0.15], b: 0.016, slope: 0.02, shape: [[-0.17, -0.09], [-0.12, -0.115], [0.08, -0.115], [0.13, -0.08], [0.13, 0.08], [0.08, 0.115], [-0.12, 0.115], [-0.17, 0.09]] }], ['plate', { m: 'silver', y: [0.1, 0.158], b: 0.006, slope: 0.004, shape: box(-0.055, -0.01, -0.092, 0.092) }], ['plate', { m: 'line', y: [0.14, 0.158], b: 0.003, shape: box(-0.13, -0.085, -0.05, 0.05) }],
        ['lathe', { m: 'silver', at: [0.12, 0.08, 0], prof: [[0, 0.065, 'line'], [0.02, 0.05, 'line'], [0.025, 0.035], [0.05, 0.03], [0.05, 0]] }], ['gun', { kind: 'turret', at: [0.13, 0.08, 0], len: 0.2 }] ] }] },

    outpost_krag: { kind: 'outpost', name: 'Krag outpost', mid: 0, tall: 1.2, family: 'krag', width: 170, mats: KRAG, dock: [0.2, 0.06, 0.68], spill: 0xff8a24,
      parts: [
        ['plate', { m: 'plum', y: [-0.2, -0.02], b: 0.02, slope: 0.02, shape: arc(0, 0.62, 0, 340, 18).slice(0, 19), rivets: [0.11, 0.013, 'trim'] }], ['tube', { m: 'owner', closed: 1, r: 0.019, pts: at12(0.6, -0.03) }],
        drum('teal', [[-0.05, 0.36], [0.2, 0.355]], { yaw: 15, lin: 1, rivet: 1, cols: [-0.05, 0.2], rows: [0, 0.25, 0.5, 0.75, 1], key: KEYK, paint: 'o t o p', port: 't o p t' }),
        ['lathe', { m: 'iron', axis: 'y', seg: 36, prof: [[0.17, 0.37], [0.2, 0.392], [0.225, 0.39], [0.24, 0.375, 'rust'], [0.31, 0.3, 'iron'], [0.325, 0.305], [0.345, 0.3], [0.35, 0.28], [0.35, 0]] }], ...around(10, 0, (a, i) => [pane('win' + i % 4, 0.341, a, 0.278, 0.1, 0.066, 44)]),
        drum('orange', [[0.34, 0.285], [0.4, 0.27], [0.46, 0.225], [0.5, 0.16], [0.52, 0.09]], { yaw: 40, cols: [0.34, 0.52], rows: [0, 0.25, 0.5, 0.75, 1], key: KEYK, paint: 't o t o', port: 'o t o t' }), ['lathe', { m: 'iron', axis: 'y', at: [0, 0.5, 0], prof: [[0, 0.1], [0.05, 0.095], [0.055, 0.05], [0.09, 0.045], [0.095, 0.018], [0.3, 0.015], [0.3, 0]] }], orb('bea0', 0.055, [0, 0.82, 0], { halo: 0.2 }),
        ...siren(0.53, [275, 340, 55, 178], 0.02, 0.036),
        ...[[0.47, 252, 'orange', 0.075, 10], [0.5, 270, 'teal', 0.06, -8], [0.47, 290, 'plum', 0.07, 24], [0.5, 100, 'teal', 0.06, 14]].flatMap(([r1, a, m, w, t]) => move([['plate', { m, rot: [0, t, 0], y: [-0.03, 0.05 + w * 0.5], b: 0.012, shape: box(-w, w, -w * 0.72, w * 0.72), frame: [0.018, 'iron', m] }]], a, r1)),
        ...[-1, 1].map(k => ['tube', { m: 'iron', r: 0.022, pts: [at(0.38, 190 + k * 7, 0.02), at(0.47, 190 + k * 7, 0.03), at(0.54, 190 + k * 6, -0.03)] }]),
        // the drill drum at the front, core alight
        ...move([['lathe', { m: 'teal', seg: 26, at: [0, 0.02, 0], prof: [[0.36, 0.15, 'rust'], [0.42, 0.21], [0.6, 0.215, 'iron'], [0.62, 0.23, 'iron'], [0.68, 0.23, 'iron'], [0.7, 0.205, 'dark'], [0.705, 0.13, 'iron'], [0.72, 0.125, 'iron'], [0.72, 0.1, 'core'], [0.735, 0.04, 'core'], [0.735, 0.036, 'iron'], [0.9, 0.032, 'iron'], [0.9, 0.05], [0.96, 0.05], [0.962, 0]], bands: [{ m: 'orange', x: [0.44, 0.58], a: [-40, 20], h: 0.008 }] }], ['plate', { m: 'core', at: [0.51, 0.22, 0], y: [0, 0.03], b: 0.006, shape: box(-0.03, 0.03, -0.06, 0.06) }]], 140),
        ...[205, 25].flatMap((a, i) => move([['lathe', { m: i ? 'teal' : 'plum', axis: 'y', seg: 30, prof: [[-0.22, 0], [-0.22, 0.2], [-0.02, 0.235, 'iron'], [0, 0.25, 'iron'], [0.03, 0.25, 'rust'], [0.04, 0.215, 'rust'], [0.13, 0.19, 'iron'], [0.14, 0.2, 'iron'], [0.17, 0.195, 'dark'], [0.18, 0]] }], ...around(8, 10, (t, k) => [pane('win' + k % 4, 0.206, t, 0.085, 0.06, 0.05, 20)])], a, 0.68)),
        ...move([['tube', { m: 'iron', r: 0.03, pts: [[0.5, 0, 0], [0.68, 0.18, 0], [0.76, 0.24, 0]] }], ...around(4, 0, (_, j) => [['plate', { m: 'solar', at: [0.68 + (j % 2) * 0.17, 0.27, -0.09 + (j >> 1) * 0.18], rot: [0, 0, 6], y: [-0.012, 0.012], b: 0.006, shape: box(-0.075, 0.075, -0.08, 0.08), frame: [0.012, 'iron', 'solar'] }]])], 312),
        ...shift([...pad('plum', 'iron', 0.25, 0.06, 12, [['plate', { m: 'trim', y: [0.03, 0.07], b: 0.004, shape: { gear: [8, 0.125, 0.095] }, frame: [0.026, 'trim', 'plum'] }]]), ['lathe', { m: 'rust', axis: 'y', prof: [[-0.2, 0.08, 'iron'], [-0.1, 0.12, 'iron'], [0.01, 0.2], [0.015, 0]] }]], [0.2, 0, 0.7]),
        ...move([port('iron', 'core', 0.585, 0, -0.11, 0.06, 0), port('iron', 'core', 0.585, 22, -0.11, 0.05, 0)], 98),
        ...[100, 175, 265].flatMap(a => move([...two(s => [['tube', { m: 'iron', r: 0.028, pts: [[0.4, -0.15, s * 0.05], [0.72, -0.42, s * 0.13]] }]]), ['tube', { m: 'iron', r: 0.02, pts: [[0.52, -0.25, -0.08], [0.66, -0.37, 0.11]] }], ['plate', { m: 'rust', at: [0.74, -0.45, 0], y: [-0.03, 0.02], b: 0.01, shape: box(-0.05, 0.05, -0.19, 0.19) }]], a)),
      ],
      groups: [{ aim: 1, at: at(0.68, 205, 0.18), copies: [at(0.68, 25, 0.18)], parts: [
        ['plate', { m: 'orange', y: [0, 0.17], b: 0.026, slope: 0.024, shape: soft(-0.17, 0.12, -0.13, 0.13, 0.045, 2), rivets: [0.08, 0.011, 'trim'] }], ['plate', { m: 'teal', y: [0.12, 0.178], b: 0.01, shape: box(-0.1, -0.02, -0.07, 0.07) }], ['lathe', { m: 'iron', axis: 'y', at: [0.03, 0.165, 0], prof: [[0, 0.055], [0.025, 0.05], [0.025, 0.03, 'core'], [0.035, 0]] }],
        ['lathe', { m: 'iron', at: [0.11, 0.08, 0], prof: [[0, 0.085], [0.04, 0.08], [0.06, 0.05], [0.06, 0]] }], ['gun', { kind: 'twin', at: [0.12, 0.08, 0], r: 0.055, len: 0.09, bar: 0.13, gap: 0.034 }] ] }] },

    outpost_nox: { kind: 'outpost', name: 'Nox outpost', mid: 0.04, tall: 1.15, family: 'nox', width: 170, mats: NOX, dock: [0.26, 0.02, 0.66], spill: 0x46d8c0,
      parts: [
        drum('shell', [[-0.2, 0.22], [-0.1, 0.36], [0.02, 0.43], [0.08, 0.42]], { cols: [-0.2, 0.08], rows: [0, 0.3, 0.6, 1] }), ['tube', { m: 'owner', closed: 1, r: 0.018, pts: at12(0.437, 0.05) }],
        ['lathe', { m: 'shell', axis: 'y', seg: 36, prof: [[0.06, 0.42], [0.1, 0.43], [0.17, 0.375], [0.18, 0.34], [0.18, 0]] }], ...around(14, 0, (a, i) => i % 5 === 4 ? [] : [pane('win' + i % 4, 0.408, a, 0.137, 0.08, 0.03, 45, { shape: soft(-0.016, 0.016, -0.05, 0.05, 0.014, 2) })]),
        ['lathe', { m: 'tide', axis: 'y', flat: 1, twist: 1, seg: 9, prof: [[0.15, 0.36, 'tide'], [0.25, 0.345, 'sea'], [0.36, 0.265, 'iris'], [0.44, 0.16, 'iris'], [0.47, 0]] }],
        ...[20, 95, 165, 240, 305].map((a, i) => ['tube', { m: i % 2 ? 'trim' : 'shell', r: i % 2 ? [0.022, 0.013] : [0.045, 0.028], pts: [at(0.39, a, 0.15), at(0.345, a + 10, 0.26), at(0.25, a + 3, 0.38), at(0.12, a + 14, 0.46)] }]),
        ['lathe', { m: 'shell', axis: 'y', prof: [[0.44, 0.13], [0.49, 0.12, 'trim'], [0.51, 0.1, 'trim'], [0.51, 0.08, 'core'], [0.55, 0.05, 'core'], [0.57, 0]] }], orb('bea0', 0.03, [0, 0.58, 0], { halo: 0.24 }),
        ...siren(0.385, [60, 120, 200, 275, 340], 0.19, 0.03),
        // snout and fin of crystal
        ...move([['hull', { m: 'tide', round: 2.2, secs: [[0.3, 0.26, 0.22, 0.2], [0.5, 0.22, 0.17, 0.17], [0.62, 0.13, 0.1, 0.12]], cols: [0.3, 0.62], rows: [0, 0.6, 1], key: KEYN, paint: 't k' }], ...two(z => [['tube', { m: 'shell', r: [0.034, 0.022], pts: [[0.33, 0.16, z * 0.15], [0.46, 0.145, z * 0.11], [0.6, 0.09, z * 0.07]] }]]), ['lathe', { m: 'trim', prof: [[0.58, 0.12, 'shell'], [0.64, 0.1], [0.68, 0.09], [0.69, 0.05, 'core'], [0.7, 0]] }], ['lathe', { m: 'cyan2', flat: 1, twist: 1, seg: 6, prof: [[0.68, 0.045], [0.75, 0.062], [0.88, 0.045], [0.975, 0]] }], ...[-1, 0, 1].map(z => ['plate', { m: 'win' + (z + 1), at: [0.53, 0.15, z * 0.09], rot: [z * 30, 0, -14], y: [0, 0.016], b: 0.004, shape: soft(-0.014, 0.014, -0.032, 0.032, 0.012, 2) }])], 152),
        ...move([['tube', { m: 'shell', r: [0.07, 0.045], pts: [[0.35, 0.1, 0], [0.5, 0.16, 0], [0.62, 0.17, 0]] }], ['lathe', { m: 'trim', at: [0.6, 0.17, 0], prof: [[-0.05, 0.05, 'shell'], [-0.03, 0.07], [0.02, 0.068], [0.04, 0.04], [0.04, 0]] }], ...[-34, 0, 34].map((t, k) => ['lathe', { m: ['iris', 'sea', 'tide'][k], at: [0.62, 0.17, t * 0.0009], rot: [0, -t, 6], flat: 1, twist: 1, seg: 6, sq: [0.55, 1], prof: [[0, 0.03], [0.1, 0.068], [0.24, 0.05], [k === 1 ? 0.36 : 0.3, 0]] }])], 318),
        ...[205, 30].flatMap((a, i) => move([['tube', { m: 'violet', r: [0.075, 0.075], pts: [[-0.32, 0.02, 0], [-0.15, 0.03, 0]] }], ['lathe', { m: 'shell', axis: 'y', seg: 28, prof: [[-0.2, 0.05], [-0.14, 0.17], [-0.03, 0.228], [0.02, 0.23], [0.05, 0.2], [0.055, 0]] }], ...around(9, 0, (t, k) => [pane('win' + k % 4, 0.222, t, 0.0, 0.045, 0.024, 8)])], a, 0.7)),
        ...shift([...noxPad(0.235, 0.02), ...around(6, 0, a => move([['plate', { m: 'violet', y: [-0.08, -0.03], b: 0.014, shape: [[0.15, -0.1], [0.25, -0.07], [0.29, 0], [0.25, 0.07], [0.15, 0.1]] }]], a))], [0.26, 0, 0.67]),
        ...coral([-0.3, 0.16, 0.17], 0.4, 2), ...coral([0.24, 0.24, -0.2], 0.4, 6),
      ],
      groups: [{ aim: 1, at: at(0.7, 205, 0.05), copies: [at(0.7, 30, 0.05)], parts: [
        ['lathe', { m: 'sea', axis: 'y', flat: 1, twist: 1, seg: 9, prof: [[0, 0.195], [0.07, 0.185], [0.14, 0.13], [0.185, 0.055], [0.19, 0]] }], ...around(16, 0, (a, i) => [orb('coral', 0.017 + 0.007 * (i % 3), at([0.19, 0.16, 0.11][i % 3], a * 3.7, [0.055, 0.115, 0.165][i % 3]))]),
        ['lathe', { m: 'shell', at: [0.14, 0.05, 0], prof: [[0, 0.075], [0.06, 0.06], [0.07, 0.045], [0.07, 0]] }], ['gun', { kind: 'lance', at: [0.18, 0.05, 0] }] ] },
      { sway: 0.38, parts: [75, 120, 178, 232, 262, 290, 345].flatMap((a, i) => feeler(a, 0.3, 0.86 + 0.08 * (i % 2), i % 2 ? 0.16 : -0.14, -0.12, 0.065)) }] },

    alien_station_a: { kind: 'base', name: 'Alien hive', mid: 0.1, family: 'nox', width: 144, mats: STONE, light: 0xa34cff, dock: [0, 0.3, 0], spill: 0x7a40ff,
      parts: [
        ...[[-58, 0.38, 0.27, 0.25], [8, 0.4, 0.23, 0.23], [80, 0.39, 0.26, 0.26], [150, 0.42, 0.24, 0.24], [222, 0.38, 0.28, 0.25]].flatMap(([a, rx, ry, rz], i) => { const R = [rx, ry, rz], over = R.map(v => v * 1.075); return move([lobe(i % 2 ? 'hull2' : 'hull', ...R), shell(i % 2 ? 'hull' : 'hull2', ...R),
          seam(i % 2 ? 'veil' : 'vein', [0, 0, 0], over, [[38, 180], [64, 165], [82, 100]], 0.0135), seam(i % 2 ? 'veil' : 'vein', [0, 0, 0], R, [[72, 20], [54, 10], [40, 16], [24, 6], [6, 4]], 0.0135), seam('vein', [0, 0, 0], R, [[54, 10], [44, 42], [26, 50], [4, 58]], 0.011), seam('veil', [0, 0, 0], over, [[64, 165], [44, 235], [14, 248]], 0.01),
          ...[[50, -32, 0.13], [27, -20, 0.12], [30, 32, 0.1], [9, -14, 0.1], [58, 128, 0.12], [40, 112, 0.1]].flatMap(([lat, lon, h], k) => onto(lon > 90 ? over : R, lat, lon, thorn(h, lon > 90 ? 12 : -14))), ...[[62, -62, 0.03], [36, -52, 0.022], [16, 28, 0.026], [48, 200, 0.024]].flatMap(([lat, lon, h]) => onto(lon > 90 ? over : R, lat, lon, pit(h)))], a, 0.41); }),
        lobe('hull', 0.4, 0.26, 0.4),
        // the maw
        ['lathe', { m: 'pale', axis: 'y', seg: 26, prof: [[0.27, 0.27], [0.36, 0.245], [0.4, 0.2], [0.395, 0.165, 'hole'], [0.3, 0.13, 'hole'], [0.29, 0]] }], orb('maw', 0.115, [0, 0.3, 0], { seg: 16, sq: [1.2, 1.2], halo: 0.34 }), ['tube', { m: 'veil', closed: 1, r: 0.012, pts: oval(0.275, 0.275, 14).map(([x, z]) => [x, 0.275, z]) }],
        ...around(9, 0, (a, i) => [['tube', { m: 'claw', r: [0.032, 0.006], pts: [at(0.2, a, 0.38), at(0.165, a + 4, 0.44), at(0.09 + 0.02 * (i % 2), a + 8, 0.455)] }]]),
        ...spire([-0.42, 0.18, -0.3], -0.1, -0.02, 0.42, 0.062), ...spire([0.2, 0.2, -0.38], 0.14, -0.05, 0.52, 0.08), ...spire([0.46, 0.16, 0.02], 0.1, 0.02, 0.34, 0.052), ...spire([0.14, 0.18, 0.44], 0.04, 0.06, 0.3, 0.058), ...spire([-0.42, 0.18, 0.22], -0.1, 0.04, 0.34, 0.055), ...spire([-0.16, 0.24, -0.46], -0.03, -0.06, 0.3, 0.045), ...spire([0.36, 0.18, 0.32], 0.08, 0.05, 0.24, 0.042),
      ],
      groups: [{ sway: 0.5, parts: [...claw(-24, 0.45, 0.98, 0.14), ...claw(44, 0.45, 0.96, -0.14), ...claw(116, 0.45, 0.94, 0.13), ...claw(186, 0.45, 0.99, -0.12), ...claw(262, 0.45, 0.9, 0.13)] }] },

    alien_station_b: { kind: 'base', name: 'Alien watcher', mid: 0, family: 'nox', width: 144, mats: STONE, light: 0xa34cff, dock: [0, 0.5, 0], spill: 0x7a40ff,
      parts: [
        drum('hull', [-0.95, -0.75, -0.45, -0.1, 0.25, 0.55, 0.8, 0.96].map(t => [t * 0.5, 0.52 * sqrt(1 - t * t)]), { yaw: 10, cols: [-0.475, -0.05, 0.25, 0.48], rows: [0, 0.22, 0.5, 0.74, 1], key: { a: 'hull', b: 'hull2', c: 'pale' }, paint: 'bac abb bab aca', port: 'aba bac abb bab' }),
        ...[[10, 80], [95, -60], [170, 40], [250, 90], [320, -40]].flatMap(([a, w], i) => [seam(i % 2 ? 'veil' : 'vein', [0, 0, 0], [0.522, 0.502, 0.522], [[66, a], [52, a + w * 0.12], [38, a - w * 0.05], [22, a + w * 0.14], [4, a]], 0.017), seam('veil', [0, 0, 0], [0.522, 0.502, 0.522], [[38, a - w * 0.05], [34, a + w * 0.3], [24, a + w * 0.45]], 0.012)]),
        ...socket(150, 30, 0.17), ...socket(28, 26, 0.15), ...socket(268, 34, 0.14),
        ['lathe', { m: 'pale', axis: 'y', seg: 30, prof: [[0.42, 0.27, 'hull2'], [0.47, 0.265], [0.52, 0.235], [0.535, 0.19], [0.52, 0.15, 'hole'], [0.49, 0.14, 'hole'], [0.485, 0]] }], orb('eye', 0.115, [0, 0.5, 0], { seg: 20, halo: 0.34 }), orb('hole', 0.045, [0, 0.585, 0], { sq: [0.42, 1.5] }), ['tube', { m: 'veil', closed: 1, r: 0.012, pts: oval(0.285, 0.285, 14).map(([x, z]) => [x, 0.435, z]) }],
        ...[[52, 200], [40, 122], [16, 62], [46, 350], [12, 178], [30, 226]].flatMap(([lat, lon], i) => onto([0.52, 0.5, 0.52], lat, lon, pit(0.034 + 0.008 * (i % 3)))),
        ...around(4, 62, a => move([['tube', { m: 'claw', r: [0.06, 0.012], pts: [[0.42, -0.1, 0], [0.6, -0.02, 0.03], [0.74, -0.08, 0.02], [0.8, -0.2, 0]] }]], a)),
      ],
      groups: [{ spin: 0.16, parts: around(3, 0, (a, i) => move(slab(i), a, 0.86, 0.12)) }, { spin: -0.09, parts: around(5, 20, a => [['plate', { m: 'pale', at: at(0.66, a, 0.34), rot: [0, -a + 20, 12], y: [-0.03, 0.03], b: 0.014, shape: [[-0.05, -0.03], [0, -0.065], [0.055, -0.01], [0.03, 0.055], [-0.035, 0.045]] }]]) }] },
  };

  for (const id in STATIONS) { const d = STATIONS[id]; d.id = id; d.groups.forEach((g, i) => { g.key = id + '.' + i; }); }

  // ── view ────────────────────────────────────────────────────────────────
  // Stations are seen from this many degrees above their deck: the angle of the old pictures, whose rings and pods lie
  // between 27 and 33. (Ships are seen from straight above.) NEAR: how much larger the near edge looks than the far one.
  const VIEW = 32, NEAR = 0.1;

  // ── meshes ──────────────────────────────────────────────────────────────
  // Lamps of a mesh, read off its parts: where, what it does, colour, halo.
  function lampsOf(def, parts) {
    const out = [], mats = { ...ShipRig.FAMILIES[def.family].mats, ...def.mats };
    for (const [, o] of parts) { const m = mats[o.lamp || o.m]; if (m && m[1] === 'glow' && o.at) out.push({ p: [o.at[0], o.at[1] * (def.tall || 1), o.at[2]], code: round(m[2] * 10), phase: m[3], colour: rgb(m[0]), halo: o.halo || 0 }); } return out;
  }
  // Once per mesh: light that windows (x) and landing lamps (y) throw on the hull, how far a feeler bends (z), and the reach of the mesh.
  function* finish(key, d) {
    const { def, parts, group } = MESHES[key], P = d.pos, N = d.nrm, L = d.lit, lit = lampsOf(def, parts), R = def.width > 300 ? 0.055 : 0.1, F = R * 3.2, cell = (x, z) => floor(x / F + 50) * 100 + floor(z / F + 50), near = {};
    for (const l of lit) if (l.code !== LAMP.alarm && l.code !== LAMP.owner) for (const i of [-F, 0, F]) for (const j of [-F, 0, F]) { const k = cell(l.p[0] + i, l.p[2] + j); (near[k] = near[k] || []).push(l); }
    let reach = 0; if (def.tall) { const h = def.tall; for (let i = 1; i < P.length; i += 3) { P[i] *= h; const a = N[i - 1], b = N[i] / h, c = N[i + 1], l = 127 / (hypot(a, b, c) || 1); N[i - 1] = a * l; N[i] = b * l; N[i + 1] = c * l; } for (const v of [d.lo, d.hi, ...d.muz, ...d.hurt]) v[1] *= h; yield; }
    for (let i = 0, n = P.length / 3; i < n; i++) {
      if (i % 6000 === 5999) yield; const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], here = near[cell(x, z)]; let a = 0, b = 0; reach = max(reach, hypot(x, z)); 
      if (here) for (const l of here) { const dx = l.p[0] - x, dz = l.p[2] - z, dy = l.p[1] + 0.03 - y, d = hypot(dx, dy, dz) || 1, c = (dx * N[i * 3] + dy * N[i * 3 + 1] + dz * N[i * 3 + 2]) / (127 * d), v = max(0, c * 0.7 + 0.3) * max(0, 1 - d / F) / (1 + d * d / (R * R)); if (l.code === LAMP.dock) b += v; else a += v; }
      L[i * 4] = min(255, a * 200); L[i * 4 + 1] = min(255, b * 230); L[i * 4 + 2] = group && group.sway ? 255 * pow(clamp((hypot(x, z) - group.sway) / max(0.05, 1 - group.sway), 0, 1), 1.4) : 0;
    }
    d.lamps = lit; d.reach = reach;
  }
  const MESHES = {}, keys = {};                                      // a station is several meshes: its body first, then its groups
  for (const id in STATIONS) { const def = STATIONS[id], add = (key, parts, group) => { MESHES[key] = { def, parts, group, id: key, name: def.name, family: def.family, mats: def.mats }; return key; }; keys[id] = [add(id, def.parts, null), ...def.groups.map(g => add(g.key, g.parts, g))]; }
  const store = SHARED.store(key => MESHES[key], finish);
  const ready = (id, close = false) => keys[id].every(k => store.ready(k, close)), prepare = (id, close = false) => keys[id].map(k => store.prepare(k, close));
  // A few ms of building at a time; 0: all there.
  function prepareStep(ids, ms = 4, close = false) {
    const g = ids.length && typeof document !== 'undefined' ? open() : null, end = performance.now() + ms; let left = 0; for (const id of ids) if (!ready(id, close) && (performance.now() > end || store.prepareStep(keys[id], end - performance.now(), close))) left++;
    if (!left && g && g.linked && g.tried[+close] < 3) { const n = g.tried[+close]++, s = new Station(ids[0], { width: 30, close, shield: n === 1 ? 1 : 0, power: n === 2 ? 1 : 0, damage: n === 2 ? 0.5 : 0 }); paint(g, s, 1); s.rest(); return 1; }   // the driver finishes a shader when it first draws: hull, shield and lights one by one, here and not on arrival
    return left;
  }
  // Free the meshes of all stations that which(id, close) names.
  const drop = which => store.drop((key, close) => which(MESHES[key].def.id, close));

  // ── drawing ─────────────────────────────────────────────────────────────
  // What a station adds to the ship's shader: lamp codes, owner colour, the capture wave, a burnt-out hull, feelers.
  const swap = (s, pairs) => pairs.reduce((t, [a, b]) => { if (!t.includes(a)) throw Error('station_rig: ship shader changed: ' + a); return t.replace(a, () => b); }, s);
  const BEND = ['p.x -= aLit.z * uRecoil;', 'p += aLit.z * uRecoil * vec3(sin(uT * 0.9 + p.z * 5.0 + p.x * 3.0), 0.5 * sin(uT * 0.7 + p.x * 4.0), cos(uT * 0.75 + p.x * 5.0 - p.z * 2.0));'];
  const HULL_V = swap(VERT, [BEND, ['attribute vec4 aCol;', 'uniform float uT; attribute vec4 aCol;']]), DEEP_V = swap(VERT_D, [BEND, ['attribute vec4 aLit;', 'uniform float uT; attribute vec4 aLit;']]);
  const HULL_F = swap(FRAG, [
    ['void main() {', `uniform vec4 uState; uniform vec4 uOwner; uniform vec4 uOld; uniform vec3 uWave;
    float lampAt(float q, float ph) {                                // uState: power, docking, alarm, burnt
      float on = uState.x, dock = uState.y, war = uState.z;
      if (q == 1.0) return on * mix(1.0, 0.16, smoothstep(0.86, 0.90, sin(uT * 0.06 + ph * 6.283))) * (1.0 - 0.35 * war);
      if (q == 2.0) return on * (0.28 + 1.0 * pow(0.5 + 0.5 * sin(uT * mix(2.1, 7.0, war) + ph * 6.283), mix(9.0, 3.0, war)));
      if (q == 3.0) { on = max(on, 0.8) * (1.0 - uState.w); float run = fract(uT * mix(0.22, 0.95, dock) - ph); return on * mix(0.55, 0.45, dock) + on * mix(0.6, 1.2, dock) * exp(-run * 5.0); }   // the landing place stays lit when the rest is out: that is where to go
      if (q == 5.0) return on * (0.86 + 0.14 * sin(uT * 1.6));
      if (q == 6.0) return on * (0.55 + 0.55 * pow(0.5 + 0.5 * sin(uT * mix(1.3, 4.2, war) - length(vL) * 9.0 + ph * 3.0), 2.0));
      if (q == 7.0) return on * war * step(0.5, fract(uT * 1.4 + ph));
      if (q == 8.0) return on * (0.75 + 0.25 * sin(uT * mix(0.9, 6.0, war) + ph * 6.0));
      return on; }
    void main() {`],
    ['if (kind == 3.0) { float alive', `if (kind == 3.0) { float q = floor(gl * 10.0 + 0.5), v = lampAt(q, wear); vec3 paint = vC.rgb; float cap = length(vL.xz) + uWave.y; if (q == 5.0) paint = cap < uWave.x ? uOwner.rgb : uOld.rgb; if (q == 8.0 || q == 6.0) { paint = mix(paint, uOwner.rgb, uOwner.a); paint = mix(paint, vec3(1.0, 0.16, 0.22), uState.z * 0.9); } if (q == 2.0) paint = mix(paint, vec3(1.0, 0.12, 0.10), uState.z);
        float cut = uDamage > 0.3 ? step(uDamage * 0.75 - 0.15, vn(vec3(floor(uT * 9.0), floor(vL.xz * 7.0)))) : 1.0; vec3 lp = pow(paint, vec3(2.2)); c = lp * 0.10 + 0.004 + (lp * (0.75 + 0.45 * nv) + 0.02) * v * cut; }
      if (false) { float alive`],
    ['alb = mix(alb, vec3(0.016, 0.013, 0.014), burn * 0.93);', 'alb = mix(alb, vec3(0.016, 0.013, 0.014), burn * 0.93); alb *= mix(1.0, 0.10 + 0.30 * smoothstep(0.35, 0.75, vn(vL * 5.0 + 3.0)), uState.w);'],
    ['c += vec3(1.0, 0.34, 0.06) * ember', 'float away = smoothstep(0.25, -0.9, (0.5 - gl_FragCoord.z) / 0.15); c = mix(c, c * vec3(0.42, 0.44, 0.58), away * (kind == 3.0 ? 0.35 : 0.85));   // the far side lies in the dusk\n      if (uWave.z > 0.0) { float cap = (length(vL.xz) + uWave.y - uWave.x) / 0.07; c += pow(uOwner.rgb, vec3(1.6)) * exp(-cap * cap) * uWave.z * (0.35 + 0.65 * up); }\n      c += vec3(1.0, 0.34, 0.06) * ember'],
  ]);

  const SHADOW = 1024, CLOSE = 300; let gpu = null;                   // CLOSE: device px of width from which the finer mesh is used
  const available = () => typeof CharRig !== 'undefined' && CharRig.available();
  const four = () => ({ value: [0, 0, 0, 0] }), sized = (v, step) => v + step - 1 & ~(step - 1);
  function open() {
    const r = available() ? CharRig.renderer() : null; if (!r) return null; const life = CharRig.revived(); if (gpu && gpu.life === life) return gpu;   // after a lost context the old GPU objects are gone: start afresh
    const depth = new THREE.DepthTexture(SHADOW, SHADOW, THREE.UnsignedShortType); depth.compareFunction = THREE.LessEqualCompare; depth.minFilter = depth.magFilter = THREE.LinearFilter;
    const rt = new THREE.WebGLRenderTarget(SHADOW, SHADOW, { depthTexture: depth, format: THREE.RedFormat }), U = v => ({ value: v });
    const u = { uDepth: U(depth), uR: U(null), uC: U(null), uCell: four(), uAtlas: U([1, 1]), uShear: U(0), uRecoil: U(0), uAt: U([0, 0, 0, 1]), uBall: U(null), uSh: U([0, 0, 0.985, 0]), uV: U([0, 0, 1]), uPx: U(0.01), uT: U(0), uJet: U([0, 0, 0]), uPower: U(0), uFlash: four(), uShield: U(0), uDamage: U(0), uHurt: U(null), uHit: U(null), uFar: four(), uState: four(), uOwner: four(), uOld: four(), uWave: U(null) };
    const mat = (vertexShader, fragmentShader, o) => new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms: u, ...o }), veil = { transparent: true, depthWrite: false, blending: 5, blendSrc: 201, blendDst: 205, blendEquation: 100 };   // CustomBlending: One, OneMinusSrcAlpha
    const g = gpu = { r, life, canvas: r.domElement, rt, u, cam: new THREE.OrthographicCamera(), scene: new THREE.Scene(), lit: mat(HULL_V, '#define TAPS 6\n#define BUMP true\n#define FINE vn(vL * 60.0)\n#define BIG vn(vL * 5.0)\n' + HULL_F), far: mat(HULL_V, '#define TAPS 3\n#define BUMP false\n#define FINE 0.5\n#define BIG 0.5\n' + HULL_F), deep: mat(DEEP_V, 'void main() { gl_FragColor = vec4(1.0); }'), veil: mat(VERT_S, FRAG_S, veil), fx: mat(VERT_F, FRAG_F, { ...veil, side: THREE.DoubleSide }), pool: [], painted: 0, linked: false, tried: [0, 0], fxN: 0, domes: {} };
    g.scene.matrixWorldAutoUpdate = false; g.fxMesh = new THREE.Mesh(new THREE.BufferGeometry(), g.fx); g.fxMesh.frustumCulled = false; g.fxMesh.renderOrder = 3; g.scene.add(g.fxMesh); g.bubble = actor(g, g.veil, 2);
    // the shaders compile beside the game: nothing is drawn with them until they are linked
    const stage = (...ms) => { const s = new THREE.Scene(); for (const m of ms) s.add(new THREE.Mesh(new THREE.BufferGeometry(), m)); return s; }; r.setRenderTarget(rt); const deep = r.compileAsync(stage(g.deep), g.cam); r.setRenderTarget(null);
    Promise.all([deep, r.compileAsync(stage(g.lit, g.far, g.veil, g.fx), g.cam)]).then(() => { g.linked = true; }); return g;
  }
  // One mesh on the stage. o: its place in the station (see lay), whose uniforms are set just before it is drawn.
  function actor(g, material, order) { const q = new THREE.Mesh(new THREE.BufferGeometry(), material); q.frustumCulled = false; q.matrixAutoUpdate = false; q.renderOrder = order; q.onBeforeRender = (r, s, c, geo, m) => { const o = q.o, u = g.u; u.uR.value = o.R; u.uC.value = o.C; u.uBall.value = o.ball; u.uHurt.value = o.sore; u.uWave.value = o.wave; m.uniformsNeedUpdate = true; }; g.scene.add(q); return q; }
  // The shield: one round dome over everything, in the station's own units.
  function dome(g, id, R, H) { if (g.domes[id]) return g.domes[id]; const geo = new THREE.BufferGeometry(), p = [], n = [], ix = [], A = 48, B = 14; for (let j = 0; j <= B; j++) for (let i = 0; i < A; i++) { const u = j * PI / B, v = i * TAU / A, s = sin(u); p.push(R * s * cos(v), 0.1 + H * cos(u), R * s * sin(v)); n.push(...norm([s * cos(v) / R, cos(u) / H, s * sin(v) / R])); if (j < B) { const a = j * A + i, b = j * A + (i + 1) % A; ix.push(a, b, a + A, b, b + A, a + A); } } geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n), 3)); geo.setIndex(ix); return g.domes[id] = geo; }
  // Frees the shadow map and the shared canvas; whoever draws next makes them again, as large as it needs. Meshes, shaders and pictures stay.
  function release() { if (!gpu || gpu.life !== CharRig.revived()) return; gpu.rt.depthTexture.dispose(); gpu.rt.dispose(); gpu.r.setSize(64, 64, false); }

  // ── a station ───────────────────────────────────────────────────────────
  const SHOT = 0.22, BLAST = 2.6, SWEEP = 1.7, HOME = { vex: 0xff3548, krag: 0xffb040, nox: 0xb06cff }; let born = 0;
  const inks = {}, ink = h => inks[h] || (inks[h] = rgb(h));          // colours as the shader wants them, each made once
  // Highest point of a body on the screen, for a width of 1; found once per view.
  function crest(q, c) { const d = q.data, key = c.pitch * 99 + c.heading; if (d.crestAt !== key) { d.crestAt = key; let y = 0; const m = c.m, P = d.pos; for (let i = 0; i < P.length; i += 9) { const h = P[i + 1] - c.centre[1]; y = max(y, (m[1] * P[i] + m[4] * h + m[7] * P[i + 2]) / (1 - (m[2] * P[i] + m[5] * h + m[8] * P[i + 2]) * c.persp)); } d.crest = -y / 2; } return d.crest; }
  class Station {
    constructor(id, o = {}) {
      if (!STATIONS[id]) throw Error('no station ' + id); this.def = STATIONS[id]; this.fam = ShipRig.FAMILIES[this.def.family]; this.width = this.def.width; this.heading = 0; this.pitch = VIEW * PI / 180; this.persp = NEAR; this.see = null;
      this.owner = null; this.dock = 0; this.alarm = 0; this.damage = 0; this.power = 1; this.aim = null; this.wreck = 0; this.shield = 0; this.hitAt = [0.6, 0, 0, 0];
      this.t = born++ * 3.1; this.old = null; this.wave = 9; this.blast = 9; this.shot = 9; this.lamp = null; this.turrets = []; this.turn = this.def.groups.map(() => 0); this.pic = null; this.age = 9;
      this.m = [1, 0, 0, 0, 1, 0, 0, 0, 1]; this.centre = [0, this.def.mid, 0]; this.lo = [0, 0, 0]; this.hi = [0, 0, 0]; this.parts = []; this.stand = { R: this.m, C: this.centre, ball: [0, 0, 0, 1], sore: new Float32Array(15), wave: [0, 0, 0] }; Object.assign(this, o);
      // every mesh in its place: at, turned by a; q the mesh, the rest its uniforms
      const lay = (key, group, at, k) => this.parts.push({ key, group, at, k, i: this.parts.length ? this.def.groups.indexOf(group) : -1, a: 0, q: null, R: [1, 0, 0, 0, 1, 0, 0, 0, 1], C: [0, 0, 0], ball: [0, 0, 0, 1], sore: null, wave: [0, 0, 0] });
      lay(id, null, [0, 0, 0], 0); for (const g of this.def.groups) [g.at || [0, 0, 0], ...g.copies || []].forEach((p, k) => lay(g.key, g, [p[0], p[1] * (this.def.tall || 1), p[2]], k)); this.turnMatrix();
    }
    // Colour of the rim lamps when nobody is named: the faction's.
    get colour() { return this.owner === null ? this.def.light || HOME[this.def.family] : this.owner; }
    // The direction on its deck that looks like this angle on the screen.
    deck(angle) { return atan2(sin(angle) / max(0.2, sin(this.pitch)), cos(angle)) - this.heading; }
    hit(angle) { this.shield = 1; const a = this.deck(angle || 0); this.hitAt[0] = cos(a) * 0.8; this.hitAt[1] = sin(a) * 0.8; }
    fire(angle) { if (angle !== undefined) this.aim = angle; this.shot = 0; }
    capture(colour) { this.old = this.colour; this.owner = colour; this.wave = 0; this.power = 1; this.alarm = 0; }
    destroy() { if (!this.wreck) { this.blast = 0; this.wreck = 1; } }
    get burnt() { return this.wreck ? ss(0.12, 0.6, this.blast / BLAST) : 0; }
    advance(dt) {
      this.t += dt; this.age += dt; this.shield = max(0, this.shield - dt * 1.5); this.shot += dt / SHOT; this.wave = min(9, this.wave + dt / SWEEP); this.blast = min(9, this.blast + dt);
      const e = 1 - exp(-dt * 4), burnt = this.burnt, L = this.lamp || (this.lamp = { power: this.wreck ? 0 : this.power, dock: this.dock, alarm: this.alarm }); L.power += ((burnt > 0.3 ? 0 : this.power) - L.power) * e; L.dock += (this.dock - L.dock) * e; L.alarm += (this.alarm - L.alarm) * e;
      const G = this.def.groups; for (let i = 0; i < G.length; i++) if (G[i].spin) this.turn[i] += G[i].spin * dt * (1 - burnt) * (0.25 + 0.75 * L.power);
      for (const o of this.parts) if (o.group && o.group.aim) { const k = o.k, rest = 2.6 + k * 3.4 + (L.power > 0.5 ? 0.5 * sin(this.t * 0.33 + k * 2) : 0), T = this.turrets[k] || (this.turrets[k] = { a: rest }), want = this.aim === null || L.power < 0.5 ? rest : this.deck(this.aim); T.a += clamp(wrap(want - T.a) * (1 - exp(-dt * 7)), -3.4 * dt, 3.4 * dt); }
    }
    turnMatrix() { const ch = cos(this.heading), sh = sin(this.heading), cp = cos(this.pitch), sp = sin(this.pitch), m = this.m; m[0] = ch; m[1] = -sh * sp; m[2] = sh * cp; m[3] = 0; m[4] = cp; m[5] = sp; m[6] = -sh; m[7] = -ch * sp; m[8] = ch * cp; }
    // The meshes in their places, and the box round all of them.
    lay(close) {
      const { lo, hi } = this; lo.fill(9); hi.fill(-9); let span = 0;
      for (const o of this.parts) {
        const g = o.group, q = o.q = store.prepare(o.key, close), r = g ? q.data.reach : 0; o.a = !g ? 0 : g.aim ? (this.turrets[o.k] ? this.turrets[o.k].a : 0) : this.turn[o.i]; o.sore = q.sore; span = max(span, q.data.reach + hypot(o.at[0], o.at[2]));
        for (let i = 0; i < 3; i++) { lo[i] = min(lo[i], g && i !== 1 ? o.at[i] - r : o.at[i] + q.lo[i]); hi[i] = max(hi[i], g && i !== 1 ? o.at[i] + r : o.at[i] + q.hi[i]); }
      }
      this.span = span; return this;
    }
    // px from the pivot, of a point of the model
    place(x, y, z) { const m = this.m; y -= this.centre[1]; const k = this.width / 2 / (1 - (m[2] * x + m[5] * y + m[8] * z) * this.persp); return { x: (m[0] * x + m[3] * y + m[6] * z) * k, y: -(m[1] * x + m[4] * y + m[7] * z) * k }; }
    // px from the pivot: 'dock' the landing place; 'top' the highest point of the hull, 0 until its mesh is there
    point(what) {
      if (what === 'dock') { const p = this.def.dock; return this.place(p[0], p[1] * (this.def.tall || 1), p[2]); }
      let y = 0; for (const o of this.parts) if (o.q) y = min(y, o.group ? this.place(0, o.at[1] + o.q.hi[1], o.at[2] - (o.group.aim ? 0 : o.q.data.reach)).y : crest(o.q, this) * this.width); return { x: 0, y };
    }
    // px from the pivot: the muzzle a shot in this direction leaves from, of the turret nearest to that side; null: no turrets
    muzzle(angle) {
      let best = null, far = -9; const a = this.deck(angle), c = cos(a), s = sin(a); for (const o of this.parts) if (o.group && o.group.aim && o.q && o.q.muz.length) { const d = o.at[0] * c + o.at[2] * s; if (d > far) { far = d; best = o; } }
      if (!best) return null; const m = best.q.muz[0]; return this.place(best.at[0] + m[0] * c, best.at[1] + m[1], best.at[2] + m[0] * s);
    }
    draw(ctx, x, y) { const p = this.pic; if (!p || !available() || p.life !== CharRig.revived()) return false; const s = p.scale * p.w0 / this.width; ctx.drawImage(p.c, 0, 0, p.w, p.h, x - p.ox / s, y - p.oy / s, p.w / s, p.h / s); return true; }
    // Out of sight: give the picture's memory back.
    rest() { if (this.pic) { this.pic.c.width = this.pic.c.height = 0; this.pic = null; } }
  }

  // Halos, shots, smoke and the blast, as flat pictures: the same kinds as on the ships.
  const RED = [1, 0.2, 0.18], SMOKE = [0.4, 0.37, 0.38], EMBER = [1, 0.42, 0.1], SPARK = [1, 0.8, 0.45], ASH = [0.34, 0.3, 0.31], COALS = [1, 0.4, 0.1], WHITEHOT = [1, 0.96, 0.78], FIRE = [0.95, 0.3, 0.05], GLOW = [1, 0.6, 0.25], BURST = [1, 0.9, 0.7];
  const put = (c, o, x, y, z) => { const s = sin(o.a), k = cos(o.a); return to(c, o.at[0] + x * k - z * s, o.at[1] + y, o.at[2] + x * s + z * k); };
  function effects(c, S) {
    SHARED.begin(0, S); const t = c.t, L = c.lamp, burnt = c.burnt, big = c.def.width > 300 ? 1 : 1.7, d = max(c.damage, burnt), tint = c.owner === null ? null : ink(c.owner);
    for (const o of c.parts) {
      const { hurt, muz, data } = o.q;
      for (const l of data.lamps) { if (!l.halo) continue; const v = shine(l, t, L, burnt); if (v <= 0.03) continue; const eye = l.code === LAMP.eye || l.code === LAMP.vein, A = (eye || l.code === LAMP.beacon) && L.alarm > 0.5 ? RED : eye && tint || l.colour, p = put(c, o, l.p[0], l.p[1], l.p[2]); spot(p, l.halo * 1.5, 1, A, min(1, v * 0.62), null, 0, 0, 0.05); if (l.code === LAMP.beacon && v > 0.6) spot(p, l.halo * 1.3, 2, A, (v - 0.6) * 1.2, null, 0, 0, 0.06); }
      if (d > 0.12) for (let i = 0; i < hurt.length; i++) {
        const h = hurt[i], on = ss(i * 0.19 + 0.05, i * 0.19 + 0.2, d) * (c.blast > 8 ? 0.6 : 1); if (on <= 0 || h[0] > 5) continue; const s = sin(o.a), k = cos(o.a), hx = o.at[0] + h[0] * k - h[2] * s, hy = o.at[1] + h[1], hz = o.at[2] + h[0] * s + h[2] * k;
        for (let j = 0; j < 7; j++) { const q = t * 0.3 + j / 7 + i * 0.37, f = q % 1; spot(to(c, hx + f * 0.16 + sin(j * 2.4 + i + t * 0.6) * 0.03 * f, hy + 0.02 + f * 0.42 * big, hz - f * 0.10), (0.02 + 0.085 * f) * big, 4, SMOKE, on * 0.7 * min(1, f * 7) * pow(1 - f, 1.1), EMBER, (1 - ss(0, 0.2, f)) * 0.9, j * 5 + i * 9 + floor(q) * 3 + f * 1.5, 0.1); }
        const p = to(c, hx, hy, hz); spot(p, 0.075 * big, 1, EMBER, on * (0.4 + 0.15 * sin(t * 13 + i * 2)), null, 0, 0, 0.1); if ((t * 1.3 + i * 0.31) % 1 < 0.10 * d) spot(p, 0.07 * big, 2, SPARK, 0.9, null, 0, t * 9, 0.12);
      }
      if (o.group && o.group.aim && c.shot < 1 && L.power > 0.4) { const n = 1 - c.shot, A = ink(c.fam.beam); for (const m of muz) { const p = put(c, o, m[0], m[1], m[2]); beam(p, put(c, o, m[0] + 0.2 + 0.3 * c.shot, m[1], m[2]), 0.04, 5, A, sqrt(n), null, 0, 0, 0.05); spot(p, 0.15, 2, A, sqrt(n), null, 0, 0, 0.06); spot(p, 0.2, 1, A, 0.6 * n, null, 0, 0, 0.05); } }
    }
    // the blast: five small ones on the hull, then the middle goes; smoke rolls out behind it
    if (c.blast < BLAST) for (let i = 0; i < 16; i++) {
      const own = i < 5, a = i * 2.4, w = own ? 0 : 0.1 + 0.045 * (i - 5), h = own ? c.parts[0].q.hurt[i] : null, x = own ? h[0] : w * cos(a), y = own ? h[1] : 0.2, z = own ? h[2] : w * sin(a), f = (c.blast - (own ? i * 0.09 : 0.42 + (i - 5) * 0.045)) / (own ? 0.55 : 1.1 + 0.07 * (i % 4)); if (f <= 0 || f >= 1 || x > 5) continue;
      const out = own ? 0 : 0.5 * sqrt(f), p = to(c, x + cos(a) * out, y + 0.25 * f, z + sin(a) * out), r = own ? 0.15 : 0.17 + 0.05 * (i % 3);
      if (!own) spot(p, r * (0.9 + 0.9 * f), 4, ASH, 0.85 * (1 - f), COALS, 0.8 * (1 - f), i * 3 + f * 1.4, 0.45); spot(p, r * (1.1 + 0.5 * f), 3, WHITEHOT, 1, FIRE, min(1, f * 1.25), i * 7 + f * 2, 0.5); spot(p, r * 2, 1, GLOW, 0.3 * pow(1 - f, 2), null, 0, 0, 0.55);
      if (i === 5) spot(to(c, 0, 0.3, 0), 1.1, 2, BURST, pow(1 - f, 5), null, 0, 0, 0.6);
    }
    return SHARED.count();
  }
  // lampAt() of the shader, for the halos
  function shine(l, t, L, burnt) {
    const p = l.phase, war = L.alarm; if (l.code === LAMP.beacon) return L.power * (0.28 + pow(0.5 + 0.5 * sin(t * lerp(2.1, 7, war) + p * TAU), lerp(9, 3, war))); if (l.code === LAMP.alarm) return L.power * war * ((t * 1.4) % 1 >= 0.5 ? 1.2 : 0);
    if (l.code === LAMP.dock) { const run = (((t * lerp(0.22, 0.95, L.dock) - p) % 1) + 1) % 1; return max(L.power, 0.8) * (1 - burnt) * (0.3 + lerp(0.45, 1.3, L.dock) * exp(-run * 5)); } return L.power * (0.75 + 0.25 * sin(t * lerp(0.9, 6, war) + p * 6));
  }

  const set = (o, a, b, c, d) => { o[0] = a; o[1] = b; o[2] = c; if (d !== undefined) o[3] = d; }, spill = [0, 0, 0], BOX = [0, 0, 0, 0];
  const grow = (x, y, r) => { if (x - r < BOX[0]) BOX[0] = x - r; if (x + r > BOX[2]) BOX[2] = x + r; if (y - r < BOX[1]) BOX[1] = y - r; if (y + r > BOX[3]) BOX[3] = y + r; };
  // Draws one station into its own picture. The picture is kept: draw() copies it until the next one is due. Of a station
  // much larger than the screen only the part in view is drawn, with a margin, so that it lasts while the ship moves.
  function paint(g, c, scale) {
    const D = ShipRig.DETAIL.places, want = scale, v = c.see, wide = v ? (v[2] - v[0]) * 0.12 : 0, tall = v ? (v[3] - v[1]) * 0.12 : 0, w0 = c.width * 1.2, cw = v ? min(w0, v[2] - v[0] + 2 * wide) : w0, ch = v ? min(w0, v[3] - v[1] + 2 * tall) : w0, crop = v && cw * ch < 0.7 * w0 * w0; scale *= min(1, sqrt(D.pixels / ((crop ? cw * ch : w0 * w0) * scale * scale)));
    const S = c.width / 2 * scale, close = c.close !== undefined ? c.close : c.width * scale >= CLOSE, veil = c.shield > 0.01; if (!c.lamp) c.advance(0);
    const { lo, hi, m, centre, stand, lamp: L } = c.lay(close); c.turnMatrix(); const count = effects(c, S), pad = veil ? max(0.2, c.span + 0.1 - min(hi[0], -lo[0], hi[2], -lo[2])) : 0;
    BOX.fill(0); for (let i = 0; i < 8; i++) { const p = to(c, i & 1 ? hi[0] + pad : lo[0] - pad, i & 2 ? hi[1] + pad : lo[1] - pad, i & 4 ? hi[2] + pad : lo[2] - pad); grow(p[0], p[1], 2); } for (let i = 0; i < count; i++) { const q = FX[i]; grow(q.x, q.y, q.w); if (!q.mid) grow(q.x + q.ax, q.y + q.ay, q.w); }
    if (crop) { BOX[0] = max(BOX[0], (v[0] - wide) * scale); BOX[2] = min(BOX[2], (v[2] + wide) * scale); BOX[1] = max(BOX[1], -(v[3] + tall) * scale); BOX[3] = min(BOX[3], -(v[1] - tall) * scale); if (BOX[2] - BOX[0] < 1 || BOX[3] - BOX[1] < 1) return; }
    const x0 = floor(BOX[0]) - 1, y1 = ceil(BOX[3]) + 1, W = min(4096, ceil(BOX[2]) - x0 + 2), H = min(4096, y1 - floor(BOX[1]) + 2), { r, canvas: cv, u } = g; if (cv.width < W || cv.height < H) r.setSize(max(cv.width, sized(W, 64)), max(cv.height, sized(H, 64)), false);
    // one ball round everything for the shadow map; a turned mesh gets the view, the ball and the pivot in its own frame
    const mx = (lo[0] + hi[0]) / 2, my = (lo[1] + hi[1]) / 2, mz = (lo[2] + hi[2]) / 2, ball = hypot(hi[0] - mx, hi[1] - my, hi[2] - mz) * 0.86, swell = c.wave < 1 ? sqrt(1 - c.wave) : 0, tinted = c.owner !== null, glare = ink(tinted && c.def.mats.eye ? c.owner : c.def.spill), docks = ink(c.def.mats.dock0 ? c.def.mats.dock0[0] : 0xffffff), A = ink(c.colour), B = ink(c.old === null ? c.colour : c.old), burnt = c.burnt;
    for (let i = 0; i < 3; i++) spill[i] = pow(glare[i], 2.2) * (c.def.width > 300 ? 0.8 : 0.45); set(stand.ball, mx, my, mz, ball);
    set(u.uCell.value, -x0, H - y1, S, c.persp); u.uAtlas.value[0] = W; u.uAtlas.value[1] = H; u.uRecoil.value = 0.05 * (1 + L.alarm) * (1 - burnt); u.uPx.value = 1 / S; u.uT.value = c.t; u.uJet.value = spill; u.uPower.value = L.power * (0.9 + 0.1 * sin(c.t * 1.1)); set(u.uFlash.value, docks[0], docks[1], docks[2], max(L.power, 0.8) * (1 - burnt) * (0.05 + 0.2 * L.dock * (0.75 + 0.25 * sin(c.t * 6))));
    u.uShield.value = c.shield * c.shield; u.uDamage.value = max(c.damage, burnt); u.uHit.value = c.hitAt; set(u.uState.value, L.power, L.dock, L.alarm, burnt); set(u.uOwner.value, A[0], A[1], A[2], tinted ? 0.8 : 0); set(u.uOld.value, B[0], B[1], B[2], 1);
    for (let i = 0; i < c.parts.length; i++) {
      const o = c.parts[i], q = g.pool[i] || (g.pool[i] = actor(g, g.lit, 1)), cc = cos(o.a), sn = sin(o.a), R = o.R; q.o = o; q.geometry = o.q.geo; q.material = close ? g.lit : g.far; q.visible = true;
      for (let j = 0; j < 3; j++) { R[j] = m[j] * cc + m[6 + j] * sn; R[3 + j] = m[3 + j]; R[6 + j] = m[6 + j] * cc - m[j] * sn; }
      let x = centre[0] - o.at[0], z = centre[2] - o.at[2]; set(o.C, x * cc + z * sn, centre[1] - o.at[1], z * cc - x * sn); x = mx - o.at[0]; z = mz - o.at[2]; set(o.ball, x * cc + z * sn, my - o.at[1], z * cc - x * sn, ball); set(o.wave, c.wave * 1.6, hypot(o.at[0], o.at[2]), swell);
    }
    for (let i = c.parts.length; i < g.pool.length; i++) g.pool[i].visible = false; for (let i = 0; i < count; i++) { const e = FX[i]; e.px = e.x - x0; e.py = e.y + H - y1; } SHARED.flushEffects(g); const glows = g.fxMesh.visible;
    g.bubble.visible = false; g.fxMesh.visible = false; g.scene.overrideMaterial = g.deep; g.rt.scissorTest = false; r.setRenderTarget(g.rt); r.clear(); r.render(g.scene, g.cam); g.scene.overrideMaterial = null; r.setRenderTarget(null);
    if (veil) { g.bubble.geometry = dome(g, c.def.id, c.span + 0.05, hi[1] + 0.02); g.bubble.visible = true; g.bubble.o = stand; }
    g.fxMesh.visible = glows; r.setScissorTest(false); r.setViewport(0, 0, cv.width, cv.height); r.clear(); r.setViewport(0, cv.height - H, W, H); r.render(g.scene, g.cam); if (!available()) return;
    let p = c.pic; if (!p) { p = c.pic = { c: document.createElement('canvas'), x: null, w: 0, h: 0, ox: 0.5, oy: 0.5, scale: 0.5, asked: 0.5, w0: 0.5, life: 0, close: false, crop: false, turned: 0.5 }; p.x = p.c.getContext('2d'); }
    if (p.c.width < W || p.c.height < H || p.c.width > W * 1.5 + 64 || p.c.height > H * 1.5 + 64) { p.c.width = sized(W, 32); p.c.height = sized(H, 32); } else p.x.clearRect(0, 0, W + 2, H + 2);
    p.x.drawImage(cv, 0, 0, W, H, 0, 0, W, H); p.life = g.life; p.w = W; p.h = H; p.ox = -x0; p.oy = y1; p.scale = scale; p.asked = want; p.w0 = c.width; p.close = close; p.crop = crop; p.turned = c.heading + c.pitch * 9; c.age = 0; g.painted++;
  }
  // How badly a new picture is needed: 0 not, below 9 as soon as there is room (the older the more), 9 at once.
  function due(c, scale) {
    const p = c.pic, D = ShipRig.DETAIL.places; if (!p || p.life !== gpu.life || p.turned !== c.heading + c.pitch * 9) return 9; const f = c.width * scale / (p.w0 * p.asked), px = c.width * scale; if (f > 1.5 || f < 0.6) return 9;
    if (p.crop) { const v = c.see, s = p.scale * p.w0 / c.width; if (!v || v[0] * s < -p.ox || v[1] * s < -p.oy || v[2] * s > p.w - p.ox || v[3] * s > p.h - p.oy) return 9; }
    const every = c.shield > 0 || c.shot < 1 || c.wave < 1 || c.blast < BLAST ? D.busy : D.every * (px < 90 ? 3 : px < 240 ? 2 : 1); return f > 1.15 || f < 0.8 ? 5 + c.age : c.age >= every - 0.004 ? min(8, c.age / every) : 0;
  }
  // Pictures that are due: one a frame, the most urgent first, and all that cannot wait. scale: device px per px of width.
  // A station whose picture is still to come returns false from draw(): in the first moments all do, while the shaders link.
  function render(list, scale = 1) {
    const g = open(); if (!g || !g.linked) return false; let first = null, most = 0; for (const c of list) { const n = due(c, scale); if (n >= 9 && c.pic) paint(g, c, scale); else if (n > most) { most = n; first = c; } } if (first) paint(g, first, scale); return available();
  }
  const memory = () => ({ mesh: store.bytes(), shadow: gpu ? SHADOW * SHADOW * 3 : 0, canvas: gpu ? gpu.canvas.width * gpu.canvas.height * 36 : 0, painted: gpu ? gpu.painted : 0 });   // canvas: 4x colour and depth, plus the resolved picture
  const sculpt = (id, close = false) => keys[id].map(k => store.sculpt(k, close));   // body first; typed arrays; runs without a DOM
  return { available, create: (id, o) => new Station(id, o), prepare, prepareStep, ready, drop, render, release, sculpt, memory, STATIONS, LAMP, CLOSE, VIEW };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = StationRig;
