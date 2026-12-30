// station_rig.js — space stations, outposts and alien bases as real 3D models, in the family of the ships.
//
// A station is data (StationRig.STATIONS): the ship rig's parts and materials, plus moving groups (turning ring, turrets,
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
//     s.clip = [left, top, right, bottom];             // optional: the part of the screen in use, from the pivot
//     StationRig.render([s, ...], zoom * dpr);         // once per frame, before or after ShipRig.render
//     s.draw(ctx, x, y);                               // false = draw the old picture
//     s.point('dock'), s.point('top');                 // px from the pivot: landing place, highest point (for the label)
//   }
//   StationRig.release();                              // when flight ends
//
// Units as for the ships: x = 0, z = 0 is the pivot, 1 = half the width, y up to the viewer, z down the screen.
// Angles are degrees on screen from +x, clockwise. A lamp is any part whose material is a 'glow' with a lamp code (LAMP).
const StationRig = (() => {
  'use strict';
  const { sin, cos, abs, min, max, sqrt, hypot, PI, exp, floor, ceil, round, pow } = Math, TAU = PI * 2, RAD = PI / 180;
  const { clamp, lerp, ss, add, sub, mul, cross, norm } = CharRig.clay, HAUL = ShipRig.FAMILIES.hauler.mats;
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
  // Parts set on an ellipsoid at a latitude and longitude, their up pointing straight out.
  const onto = (R, lat, lon, parts) => { const n = [cos(lat * RAD) / R[0], sin(lat * RAD) / R[1]], up = Math.atan2(n[1], n[0]) / RAD, c = sin(up * RAD), s = -cos(up * RAD); return move(parts.map(([t, o]) => { const p = o.at || [0, 0, 0]; return [t, { ...o, at: [p[0] * c - p[1] * s, p[0] * s + p[1] * c, p[2]], rot: [0, 0, up - 90 + (o.lean || 0)] }]; }), lon, R[0] * cos(lat * RAD) * hypot(cos(lon * RAD), sin(lon * RAD) * R[2] / R[0]), R[1] * sin(lat * RAD)); };
  const pit = R => [['lathe', { m: 'pale', axis: 'y', seg: 12, prof: [[-0.02, R], [0.004, R * 0.92], [0.007, R * 0.7, 'hole'], [-0.004, R * 0.55, 'hole'], [-0.006, 0]] }]], thorn = (h, lean) => [['lathe', { m: 'claw', axis: 'y', seg: 8, lean, prof: [[-0.02, h * 0.36], [h * 0.3, h * 0.22], [h, 0.002], [h, 0]] }]];
  const socket = (lon, lat, R) => onto([0.52, 0.5, 0.52], lat, lon, [['lathe', { m: 'pale', axis: 'y', seg: 22, prof: [[-0.1, R * 1.05, 'hull2'], [0, R * 1.08], [0.03, R], [0.045, R * 0.8], [0.035, R * 0.5, 'hole'], [0.015, R * 0.46, 'hole'], [0.01, 0]] }], orb('eye', R * 0.36, [0, 0.022, 0], { seg: 14, halo: R * 1.3 }), orb('hole', R * 0.13, [0, 0.022 + R * 0.29, 0], { sq: [1.5, 0.45] }), ['tube', { m: 'veil', closed: 1, r: 0.009, pts: oval(R * 1.12, R * 1.12, 12).map(([x, z]) => [x, -0.012, z]) }]]);

  const STATIONS = {
    station_vex: { name: 'Vex station', family: 'vex', width: 560, mats: VEX, dock: [0, -0.08, 0], spill: 0xff5a52,
      parts: [
        ['lathe', { m: 'black', axis: 'y', seg: 60, prof: [[-0.18, 0], [-0.18, 0.5, 'dark'], [-0.03, 0.525, 'silver'], [-0.01, 0.525], [0.12, 0.505], [0.16, 0.47], [0.165, 0.34, 'silver'], [0.15, 0.33, 'dark'], [-0.08, 0.32, 'dark'], [-0.1, 0.3], [-0.1, 0]] }],
        ...[37, 143, 217, 323].flatMap((a, i) => move(vexPod(i, i > 1), a, 0.03)),
        ...[180, 256, 284].flatMap(vexBoom),
        // bays between the pods: red arcs on the shoulder, windows below
        ...[0, 90, 180, 270].flatMap(a => [[-13, -2], [2, 13]].map(([p, q]) => ['plate', { m: 'line', y: [0.12, 0.151], b: 0.003, shape: arc(0.486, 0.499, a + p, a + q, 4) }])),
        ...[70, 80, 90, 100, 110].map((a, i) => pane('win' + i % 4, 0.524, a, -0.095, 0.05, 0.03)), ...[72, 108].map((a, i) => pane('win' + i, 0.512, a, 0.045, 0.05, 0.024, 12)),
        // the well: landing pad with the V
        ...pad('dark', 'silver', 0.27, -0.075, 24, [['plate', { m: 'white', y: [-0.09, -0.066], b: 0.003, shape: [[-0.115, -0.1], [-0.062, -0.1], [0, 0.045], [0.062, -0.1], [0.115, -0.1], [0.024, 0.115], [-0.024, 0.115]] }]]),
        ...around(8, 22.5, (a, i) => [pane('line', 0.322, a + 180, 0.04, 0.07, 0.014, 0, { rot: [0, -a, 90], at: at(0.322, a, 0.04) })]),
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

    station_krag: { name: 'Krag station', family: 'krag', width: 560, mats: KRAG, dock: [0.415, 0.26, 0.361], spill: 0xff8a24,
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
        ...shift([...pad('plum', 'iron', 0.19, 0.26, 12, [['plate', { m: 'trim', y: [0.24, 0.266], b: 0.003, shape: { gear: [8, 0.095, 0.072] }, frame: [0.02, 'trim', 'plum'] }]]), ['lathe', { m: 'rust', axis: 'y', prof: [[0.02, 0.05, 'iron'], [0.1, 0.09, 'iron'], [0.21, 0.15], [0.22, 0]] }]], at(0.55, 41)),
        ...lane('trim', 0.815, 0.95, 41, 0.23, 3, 0.09), ...move([['plate', { m: 'iron', y: [0.18, 0.226], b: 0.007, shape: [[0.77, -0.085], [0.97, -0.07], [0.97, 0.07], [0.77, 0.085]], frame: [0.012, 'iron', 'plum'] }]], 41),
        ...two(s => [['tube', { m: 'iron', r: 0.02, pts: [at(0.36, 180 + s * 35, 0.0), at(0.45, 180 + s * 33, 0.03), at(0.45, 180 + s * 20, 0.03), at(0.36, 180 + s * 18, 0.0)] }]]),
      ],
      groups: [{ spin: 0.04, parts: kragRing }] },

    station_nox: { name: 'Nox station', family: 'nox', width: 560, mats: NOX, dock: [0.424, 0.23, 0.343], spill: 0x46d8c0,
      parts: [
        drum('shell', [[-0.24, 0.26], [-0.12, 0.36], [0.02, 0.405], [0.06, 0.408]], { cols: [-0.24, -0.08, 0.06], rows: [0, 0.2, 0.45, 0.7, 1], key: KEYN, paint: 'kt ks kt ki', port: 'ks kt ki kt' }),
        ['lathe', { m: 'shell', axis: 'y', seg: 48, prof: [[0.03, 0.4], [0.05, 0.428], [0.075, 0.428], [0.125, 0.385], [0.135, 0.36], [0.135, 0]] }],
        ...around(28, 4, (a, i) => i % 7 === 6 ? [] : [pane('win' + i % 4, 0.409, a, 0.1, 0.05, 0.02, 45, { shape: soft(-0.011, 0.011, -0.03, 0.03, 0.01, 2) })]),
        // the bulb: cells of light under dark ribs
        ['lathe', { m: 'tide', axis: 'y', flat: 1, twist: 1, seg: 11, prof: [[0.11, 0.375, 'tide'], [0.2, 0.37, 'sea'], [0.31, 0.318, 'sea'], [0.4, 0.235, 'iris'], [0.46, 0.13, 'iris'], [0.48, 0]] }],
        ...[14, 78, 140, 205, 262, 318].map((a, i) => { const w = i % 2 ? 9 : -8; return ['tube', { m: 'shell', r: [0.03, 0.019], pts: [at(0.4, a, 0.11), at(0.372, a + w * 0.5, 0.2), at(0.325, a + w, 0.3), at(0.245, a + w * 0.4, 0.392), at(0.12, a - w, 0.462)] }]; }),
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

    outpost_vex: { name: 'Vex outpost', family: 'vex', width: 170, mats: { ...VEX, solar: [0x2a3a5c, 'glass', 0.9, 0] }, dock: [0.66, 0.04, 0.0], spill: 0xff5a52,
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

    outpost_krag: { name: 'Krag outpost', family: 'krag', width: 170, mats: KRAG, dock: [0.2, 0.06, 0.68], spill: 0xff8a24,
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

    outpost_nox: { name: 'Nox outpost', family: 'nox', width: 170, mats: NOX, dock: [0.26, 0.02, 0.66], spill: 0x46d8c0,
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

    alien_station_a: { name: 'Alien hive', family: 'nox', width: 144, mats: STONE, dock: [0, 0.3, 0], spill: 0x7a40ff,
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

    alien_station_b: { name: 'Alien watcher', family: 'nox', width: 144, mats: STONE, dock: [0, 0.5, 0], spill: 0x7a40ff,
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

  // ── meshes ──────────────────────────────────────────────────────────────
  // ShipRig builds what its table lists. Station meshes go in as entries a loop over the ships does not see.
  // TODO(SH-28): ShipRig.prepare / prepareStep / sculpt taking a definition instead of an id would replace this.
  const meshes = id => { const d = STATIONS[id]; return [[id, d.parts], ...d.groups.map(g => [g.key, g.parts])]; };
  for (const id in STATIONS) for (const [key, parts] of meshes(id)) Object.defineProperty(ShipRig.SHIPS, key, { configurable: true, value: { id: key, name: STATIONS[id].name, family: STATIONS[id].family, mats: STATIONS[id].mats, parts } });
  // Lamps of a mesh, read off its parts: where, what it does, colour, halo.
  function lampsOf(def, parts) {
    const out = [], mats = { ...ShipRig.FAMILIES[def.family].mats, ...def.mats };
    for (const [, o] of parts) { const m = mats[o.lamp || o.m]; if (m && m[1] === 'glow' && o.at) out.push({ p: o.at, code: round(m[2] * 10), phase: m[3], colour: rgb(m[0]), halo: o.halo || 0 }); } return out;
  }
  // Once per mesh: light that windows (x) and landing lamps (y) throw on the hull, and how far a feeler bends (z).
  function finish(def, key, parts, group, q) {
    const P = q.geo.attributes.position.array, N = q.geo.attributes.normal.array, L = q.geo.attributes.aLit.array, lit = lampsOf(def, parts), R = def.width > 300 ? 0.055 : 0.1, F = R * 3.2, cell = (x, z) => floor(x / F + 50) * 100 + floor(z / F + 50), near = {};
    for (const l of lit) if (l.code !== LAMP.alarm && l.code !== LAMP.owner) for (const i of [-F, 0, F]) for (const j of [-F, 0, F]) { const k = cell(l.p[0] + i, l.p[2] + j); (near[k] = near[k] || []).push(l); }
    for (let i = 0, n = P.length / 3; i < n; i++) {
      const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; let a = 0, b = 0;
      for (const l of near[cell(x, z)] || []) { const dx = l.p[0] - x, dz = l.p[2] - z, dy = l.p[1] + 0.03 - y, d = hypot(dx, dy, dz) || 1, c = (dx * N[i * 3] + dy * N[i * 3 + 1] + dz * N[i * 3 + 2]) / (127 * d), v = max(0, c * 0.7 + 0.3) * max(0, 1 - d / F) / (1 + d * d / (R * R)); if (l.code === LAMP.dock) b += v; else a += v; }
      L[i * 4] = min(255, a * 200); L[i * 4 + 1] = min(255, b * 230); L[i * 4 + 2] = group && group.sway ? 255 * pow(clamp((hypot(x, z) - group.sway) / max(0.05, 1 - group.sway), 0, 1), 1.4) : 0;
    }
    q.geo.attributes.aLit.needsUpdate = true; q.lamps = lit; q.reach = 0; for (let i = 0; i < P.length; i += 3) q.reach = max(q.reach, hypot(P[i], P[i + 2]));
  }
  function mesh(id, i, close) { const d = STATIONS[id], g = i ? d.groups[i - 1] : null, key = i ? g.key : id, q = ShipRig.prepare(key, close); if (!q.lamps) finish(d, key, g ? g.parts : d.parts, g, q); return q; }
  const prepare = (id, close = false) => meshes(id).map((_, i) => mesh(id, i, close)), ready = (id, close = false) => meshes(id).every(([k]) => ShipRig.ready(k, close));
  // A few ms of building at a time, until it returns 0.
  function prepareStep(ids, ms = 4, close = false) {
    const end = performance.now() + ms; let left = 0;
    for (const id of ids) meshes(id).forEach(([k], i) => { if (performance.now() > end) { if (!ready(id, close) || !ShipRig.prepare(k, close).lamps) left++; } else if (ShipRig.prepareStep([k], end - performance.now(), close)) left++; else mesh(id, i, close); });
    return left;
  }

  // ── drawing ─────────────────────────────────────────────────────────────
  // TODO(SH-28): this block is ship_rig.js word for word (tools/station_demo/check_station.js compares them). Replace it
  // with the export ShipRig.glsl = { SHEAR, KEY, LU, LV, VERT, VERT_D, FRAG, VERT_S, FRAG_S, VERT_F, FRAG_F }.
  const SHEAR = 0.32, KEY = norm([-0.5, 0.66, 0.62]), v3 = a => `vec3(${a.map(v => v.toFixed(5)).join(',')})`, LU = norm(cross([0, 1, 0], KEY)), LV = cross(KEY, LU);
  const HEAD = `uniform mat3 uR; uniform vec3 uC; uniform vec4 uCell; uniform vec2 uAtlas; uniform float uShear; uniform float uRecoil; uniform vec4 uBall; uniform vec4 uSh; uniform vec4 uAt;
    vec4 place(vec3 v) { float s = uCell.z / (1.0 - v.z * uCell.w); return vec4((vec2(v.x, v.y + uShear * v.z) * s + uCell.xy) / uAtlas * 2.0 - 1.0, -v.z * 0.3, 1.0); }`;
  const VERT = `${HEAD} attribute vec4 aCol; attribute vec4 aMat; attribute vec4 aCell; attribute vec4 aLit; varying vec3 vN; varying vec3 vL; varying vec4 vC; varying vec4 vM; varying vec4 vP; varying vec4 vG; varying vec3 vS;
    void main() { vec3 p = position * uAt.w + uAt.xyz; vL = p; p.x -= aLit.z * uRecoil; vN = uR * normal; vC = aCol; vM = aMat; vP = aCell; vG = aLit; gl_Position = place(uR * (p - uC));
      vec3 q = uR * (p - uBall.xyz) / uBall.w + vN * 0.012; vS = vec3((uSh.xy + vec2(dot(q, ${v3(LU)}), dot(q, ${v3(LV)})) * uSh.z) * 0.5 + 0.5, 0.5 - 0.5 * dot(q, ${v3(KEY)}) - 0.004); }`;
  const VERT_D = `${HEAD} attribute vec4 aLit; void main() { vec3 p = position * uAt.w + uAt.xyz; p.x -= aLit.z * uRecoil; vec3 q = uR * (p - uBall.xyz) / uBall.w; gl_Position = vec4(uSh.xy + vec2(dot(q, ${v3(LU)}), dot(q, ${v3(LV)})) * uSh.z, -dot(q, ${v3(KEY)}), 1.0); }`;
  const NOISE = `float h3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
    float vn(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y), mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }`;
  const FRAG = `precision highp sampler2DShadow;
    uniform sampler2DShadow uDepth; uniform vec3 uV; uniform float uPx; uniform float uT; uniform vec3 uJet; uniform float uPower; uniform vec4 uFlash; uniform float uShield; uniform float uDamage; uniform vec3 uHurt[5]; uniform vec4 uSh; uniform vec4 uBall; uniform vec4 uFar;
    varying vec3 vN; varying vec3 vL; varying vec4 vC; varying vec4 vM; varying vec4 vP; varying vec4 vG; varying vec3 vS;
    ${NOISE}
    const vec3 L = ${v3(KEY)};
    float shade() { float r = (0.014 + 0.6 * uPx) / uBall.w * uSh.z * 0.5, a = 0.0; for (int i = 0; i < TAPS; i++) { float t = float(i) * 2.4 + 0.7; a += texture(uDepth, vec3(vS.xy + vec2(cos(t), sin(t)) * r * sqrt((float(i) + 0.5) / float(TAPS)), vS.z)); } return a / float(TAPS); }
    vec3 room(vec3 r) {                                              // what shiny metal sees: dark below, a big warm lamp, a violet nebula
      vec3 c = mix(vec3(0.05, 0.05, 0.09), vec3(0.33, 0.35, 0.42), smoothstep(-0.5, 0.95, dot(r, vec3(-0.2, 0.62, 0.62)))); c += vec3(1.7, 1.5, 1.2) * smoothstep(0.80, 0.97, dot(r, L));
      return c + vec3(0.20, 0.18, 0.40) * smoothstep(0.45, 0.95, dot(r, ${v3(norm([0.8, -0.5, 0.25]))})); }
    void main() {
      float kind = floor(vM.y * 15.0 + 0.5), gl = vM.x, wear = vM.z, b = 0.0, line = 0.0, lip = 0.0; vec3 n0 = normalize(vN), n = n0, col = vC.rgb;
      float mid = vn(vL * 17.0), fine = FINE, big = BIG;                // the far version leaves out what is smaller than a pixel
      if (vP.z > 0.0) {                                              // panel: groove, rolled edge, bolts. Line width follows the size on screen
        vec2 e = min(vP.xy, vP.zw - vP.xy); float d = min(e.x, e.y), g = max(0.0042, uPx * 0.42), soft = max(uPx * 0.8, 0.002);
        if (kind == 5.0) { line = (1.0 - smoothstep(g, g + soft, d)) * 0.6; vec2 q = vP.xy; float along = e.x < e.y ? q.y : q.x; float st = smoothstep(0.35, 0.22, abs(fract(along / 0.022) - 0.5)) * smoothstep(0.017, 0.014, d); if (uPx < 0.006) line = max(line, st * 0.85); }
        else { line = 1.0 - smoothstep(g * 0.6, g * 0.6 + soft, d); lip = smoothstep(g * 0.6, g + soft, d) * (1.0 - smoothstep(g * 2.2 + soft, g * 4.0 + soft, d)); b += smoothstep(0.0, 0.016, d) * 0.55 * smoothstep(0.02, 0.006, uPx); }
        if (vG.w > 0.5 && uPx < 0.011) { vec2 cnt = max(vec2(1.0), floor(vP.zw / 0.052)), sp = vP.zw / cnt, near = (floor(vP.xy / sp) + 0.5) * sp, at = vec2(e.x < e.y ? (vP.x < vP.z * 0.5 ? 0.0155 : vP.z - 0.0155) : near.x, e.x < e.y ? near.y : (vP.y < vP.w * 0.5 ? 0.0155 : vP.w - 0.0155)); float r = length(vP.xy - at) / 0.0058; b += sqrt(max(0.0, 1.0 - r * r)) * 0.55; line = max(line, smoothstep(0.7, 1.0, r) * (1.0 - smoothstep(1.0, 1.0 + 0.5 + uPx * 80.0, r)) * 0.5); col = mix(col, col * 1.15 + 0.03, 1.0 - smoothstep(0.8, 1.0, r)); }
      }
      if (kind == 0.0) { col *= 0.93 + 0.09 * big + 0.06 * mid; b += fine * 0.05 + mid * 0.10; float chip = smoothstep(0.66, 0.74, mid * 0.62 + fine * 0.22 + lip * 0.24) * wear; col = mix(col, vec3(0.62, 0.58, 0.55), chip * 0.30); col = mix(col, col * vec3(0.62, 0.55, 0.52), smoothstep(0.52, 0.86, vn(vL * vec3(7.0, 11.0, 13.0) + 4.0)) * wear * 0.42); }
      else if (kind == 1.0) { col *= 0.88 + 0.2 * mid; b += fine * 0.05; }
      else if (kind == 5.0) { b += vn(vL * vec3(150.0, 60.0, 150.0)) * 0.10; col *= 0.9 + 0.16 * mid; }
      else if (kind == 6.0) { float dent = vn(vL * 11.0 + 2.0) * 0.7 + mid * 0.45; float near = smoothstep(0.011, 0.003, uPx); b += dent * 1.9 * near; col *= mix(0.80, 0.46 + 0.86 * dent * dent + 0.16 * fine, 0.35 + 0.65 * near); float r = smoothstep(0.55, 0.72, vn(vL * 9.0 + 7.0) * 0.75 + fine * 0.3) * wear; col = mix(col, vec3(0.70, 0.34, 0.16), r * 0.42); col = mix(col, col * 0.45, smoothstep(0.62, 0.8, vn(vL * 6.0 + 13.0) * 0.8 + fine * 0.2) * wear * 0.6); }
      else if (kind == 9.0) { float opal = step(0.97, gl), two = smoothstep(0.42, 0.72, vn(vL * vec3(4.5, 5.0, 6.0) * (1.0 + 1.6 * opal) + 9.0) * 0.8 + mid * 0.2); col = mix(col, vec3(0.50, 0.33, 0.72) + opal * vec3(0.04, 0.05, 0.22), two * wear) * (0.92 + 0.12 * mid); col += opal * vec3(0.30, 0.34, 0.30) * smoothstep(0.55, 0.8, vn(vL * vec3(9.0, 5.0, 13.0) + 3.0)); b += fine * 0.03; }
      else if (kind == 7.0) b += mid * 0.05;
      float burn = 0.0, ember = 0.0;
      if (uDamage > 0.0) for (int i = 0; i < 5; i++) { float on = smoothstep(float(i) * 0.19, float(i) * 0.19 + 0.16, uDamage); if (on <= 0.0) continue; float r = length((vL - uHurt[i]) * vec3(1.0, 0.7, 1.0)) / (0.085 + 0.075 * on) + (vn(vL * 26.0 + float(i) * 9.0) - 0.5) * 0.75; burn = max(burn, (1.0 - smoothstep(0.55, 1.15, r)) * on); ember = max(ember, smoothstep(0.22, 0.31, r) * (1.0 - smoothstep(0.31, 0.42, r)) * on * (0.35 + 0.65 * vn(vL * 40.0 + uT * 0.6))); b -= (1.0 - smoothstep(0.2, 0.36, r)) * on * 0.8; line = max(line, (1.0 - smoothstep(0.22, 0.34, r)) * on); }
      if (BUMP && kind != 3.0 && kind != 4.0) {                      // bump: height b in hundredths of a unit
        vec3 dx = dFdx(vL), dy = dFdy(vL), m = normalize(cross(dx, dy)); vec3 r1 = cross(dy, m), r2 = cross(m, dx); float det = dot(dx, r1); vec3 g = (dFdx(b) * r1 + dFdy(b) * r2) * 0.01 / (abs(det) < 1e-9 ? 1e-9 : det); g *= min(1.0, 0.8 / max(length(g), 1e-4)); n = normalize(n0 - ROT * g); }
      vec3 alb = pow(clamp(col, 0.0, 1.0), vec3(2.2)); alb *= 1.0 - 0.72 * line; alb = mix(alb, alb * 1.3 + 0.03, lip * 0.5); alb = mix(alb, vec3(0.016, 0.013, 0.014), burn * 0.93);
      float ao = vC.a * (1.0 - 0.35 * line), nl = dot(n, L), sh = shade(), k = smoothstep(-0.20, 0.95, nl) * mix(0.06, 1.0, sh), nv = max(dot(n, uV), 0.0), fr = pow(1.0 - nv, 3.0), up = 0.5 + 0.5 * dot(n, vec3(0.0, 0.55, 0.835)), sp = mix(0.2, 1.0, sh) * ao;
      vec3 amb = mix(vec3(0.08, 0.06, 0.10), vec3(0.21, 0.22, 0.28), up) * mix(vec3(ao), vec3(sqrt(ao), ao, ao * 0.96), 0.45);
      vec3 rim = vec3(0.30, 0.34, 0.62) * smoothstep(0.1, 0.9, dot(n, ${v3(norm([0.72, -0.62, 0.2]))})) * (0.35 + 0.65 * ao);
      vec3 c, R = reflect(-uV, n); float nh = max(dot(n, normalize(L + uV)), 0.0);
      if (kind == 1.0 || kind == 6.0) { float m = (kind == 1.0 ? 1.0 : 0.42) * (1.0 - burn); vec3 cm = alb * (room(R) * mix(0.7, 1.3, gl) * mix(0.45, 1.0, sh) * ao + amb * 0.6 + k * vec3(0.70, 0.62, 0.50)); vec3 cp = alb * (k * vec3(1.32, 1.18, 0.97) + amb); c = mix(cp, cm, m) + pow(nh, mix(14.0, 90.0, gl)) * mix(0.08, 0.5, gl) * sp * vec3(1.0, 0.95, 0.86); }
      else if (kind == 2.0) { float core = pow(nv, 1.5), glow = smoothstep(0.30, 0.95, core * (0.55 + 0.75 * vn(vL * 15.0 + vec3(0.0, uT * 0.25, 2.0)))); c = mix(alb * vec3(0.30, 0.17, 0.16), alb * 1.25 + pow(alb, vec3(0.5)) * 0.16, glow); c = mix(c * (1.0 - 0.5 * uDamage), room(R) * 0.8, 0.14 + 0.6 * fr); c += pow(nh, 220.0) * 1.6 * sh + smoothstep(0.86, 0.9, dot(R, normalize(vec3(-0.75, 0.5, 0.45)))) * 0.16; }
      else if (kind == 7.0) { c = alb * (k * vec3(1.3, 1.25, 1.25) + amb * 0.9) + alb * pow(alb, vec3(0.35)) * (0.5 + 0.4 * vn(vL * 9.0 + uT * 0.12)) + room(R) * (0.10 + 0.4 * fr) * ao + pow(nh, 60.0) * 0.6 * sp; }
      else if (kind == 8.0) c = alb * 0.25 * ao;
      else c = alb * (k * vec3(1.32, 1.18, 0.97) * mix(ao, 1.0, 0.25) + amb) + (pow(nh, mix(10.0, 95.0, gl)) * mix(0.035, 0.75, gl * gl) + pow(nh, 5.0) * 0.045) * sp * vec3(1.0, 0.96, 0.9) * (1.0 - burn);
      c += fr * (0.05 + 0.2 * smoothstep(-0.1, 0.8, n.y)) * mix(vec3(0.85, 0.92, 1.0), alb * 2.2, 0.5) * ao + rim * (alb * 1.1 + 0.05);
      c += alb * uJet * vG.x * uPower * 2.6 + (alb + 0.02) * uFlash.rgb * vG.y * uFlash.a * 3.4;
      if (kind == 3.0) { float alive = uDamage > 0.3 ? step(uDamage * 0.75 - 0.15, vn(vec3(floor(uT * 9.0), floor(vL.xz * 7.0)))) : 1.0; c = mix(alb * 0.25, pow(vC.rgb, vec3(2.2)) * (0.75 + 0.4 * nv) + 0.02, 0.15 + 0.85 * alive); }
      if (kind == 4.0) c = mix(uJet * (0.35 + 0.9 * uPower), vec3(1.0), 0.45 * gl * min(1.0, uPower)) * mix(0.35, 1.4, gl) + 0.02;
      c += vec3(1.0, 0.34, 0.06) * ember * (0.8 + 0.7 * sin(uT * 7.0 + vL.x * 30.0)) * 0.9;
      if (uShield > 0.0) { float z = abs(vn(vL * 7.0 + vec3(0.0, uT * 3.0, uT * 1.7)) - 0.5); c = mix(c, c * 0.55 + vec3(0.10, 0.38, 0.80) * (0.35 + 0.65 * k) , uShield * 0.42) + vec3(0.35, 0.8, 1.0) * uShield * (fr * 1.1 + smoothstep(0.035, 0.0, z) * 0.7); }
      if (uFar.w > 0.0) { c *= 1.0 + uFar.w * 1.5 * smoothstep(0.30, 0.04, max(c.r, max(c.g, c.b))); c += uFar.w * uFar.rgb * smoothstep(0.85, 0.25, nv); }   // small on screen: dark paint is lifted and the outline takes the light of its side
      c = c / (1.0 + max(c - 0.72, 0.0) * 0.55); gl_FragColor = vec4(pow(clamp(c, 0.0, 1.0), vec3(0.4545)), 1.0);
    }`.replace('n0 - ROT * g', 'n0 - uR * g').replace('uniform vec3 uV;', 'uniform vec3 uV; uniform mat3 uR;');
  // Shield bubble: bright at the rim, cells that light up where the hit landed, a ring running out from it.
  const FRAG_S = `uniform float uShield; uniform float uT; uniform vec3 uV; uniform vec4 uHit; varying vec3 vN; varying vec3 vL; ${NOISE}
    float hexes(vec2 p) { p *= 13.0; vec2 s = vec2(1.0, 1.732), a = mod(p, s) - s * 0.5, b = mod(p + s * 0.5, s) - s * 0.5, g = abs(dot(a, a) < dot(b, b) ? a : b); return smoothstep(0.40, 0.49, max(g.x, dot(g, normalize(s)))); }
    void main() { float nv = abs(dot(normalize(vN), uV)), fr = pow(1.0 - nv, 2.2), d = distance(vL.xz, uHit.xy), age = 1.0 - uShield, near = exp(-d * d * 7.0), ring = smoothstep(0.12, 0.0, abs(d - age * 1.7)) * (1.0 - age);
      float a = uShield * (fr * 0.95 + 0.03 + hexes(vL.xz) * (0.07 + 0.7 * near + 0.45 * ring) + near * 0.30 + ring * 0.25) * (0.85 + 0.3 * vn(vL * 6.0 + uT * 2.0)); a = clamp(a, 0.0, 0.95); vec3 c = mix(vec3(0.16, 0.55, 1.0), vec3(0.85, 0.98, 1.0), clamp(fr * fr * 0.8 + near * 0.6 + ring * 0.4, 0.0, 1.0)); gl_FragColor = vec4(c * a, a * max(max(c.r, c.g), c.b)); }`;
  const VERT_S = `${HEAD} varying vec3 vN; varying vec3 vL; void main() { vN = uR * normal; vL = position; gl_Position = place(uR * (position - uC)); }`;
  // Flames, flashes and smoke: flat pictures that always face the viewer, all ships in one mesh.
  // aQ = u, v, type, seed + time; aA colour and strength; aB second colour and a free number.
  const VERT_F = 'attribute vec4 aQ; attribute vec4 aA; attribute vec4 aB; uniform vec2 uAtlas; varying vec4 vQ; varying vec4 vA; varying vec4 vB; void main() { vQ = aQ; vA = aA; vB = aB; gl_Position = vec4(position.xy / uAtlas * 2.0 - 1.0, -position.z * 0.3, 1.0); }';
  const FRAG_F = `varying vec4 vQ; varying vec4 vA; varying vec4 vB; ${NOISE}
    void main() { float x = vQ.x, y = vQ.y, ty = vQ.z, t = vQ.w, a = 0.0; vec3 c = vA.rgb;
      if (ty < 0.5) {                                                // flame: x 0 nozzle to 1 tip, y -1..1
        float push = vB.w, n = vn(vec3(x * 3.2 - t * 9.0, y * 1.6 + t, t * 0.7)) - 0.5, m = vn(vec3(x * 7.0 - t * 15.0, y * 3.0, t)) - 0.5; y += (n * 0.62 + m * 0.28) * x * 0.8;
        float w = 0.66 * pow(max(0.0, 1.0 - x), 0.55) * (0.78 + 0.5 * sin(min(1.0, x * 1.9) * 3.14159)), d = abs(y) / max(w, 0.001), body = (1.0 - smoothstep(0.62, 1.0, d)) * (1.0 - smoothstep(0.80, 1.0, x + n * 0.25)), mid = 1.0 - smoothstep(0.35, 0.72, d + x * 0.62), core = 1.0 - smoothstep(0.15, 0.55, d + x * 1.25);
        core += push * 0.5 * smoothstep(0.55, 1.0, sin(x * 26.0 - 1.0)) * (1.0 - smoothstep(0.1, 0.55, d)) * (1.0 - x);
        c = mix(vB.rgb, mix(vB.rgb, vA.rgb, 0.62) + 0.04, mid); c = mix(c, vA.rgb * 0.75 + 0.27, clamp(core, 0.0, 1.0)); a = clamp(body * (0.55 + 0.45 * mid + core), 0.0, 1.0) * vA.a; }
      else if (ty < 1.5) { float d = length(vQ.xy); a = pow(max(0.0, 1.0 - d), 2.4) * vA.a; }
      else if (ty < 2.5) { float d = length(vQ.xy), s = exp(-abs(y) * 16.0) * exp(-abs(x) * 3.6) + exp(-abs(x) * 16.0) * exp(-abs(y) * 5.5) * 0.6; a = clamp(s + exp(-d * 7.5) * 1.3, 0.0, 1.0) * (1.0 - smoothstep(0.7, 1.0, d)) * vA.a; c = mix(vA.rgb, vec3(1.0), smoothstep(0.4, 1.0, a)); }
      else if (ty < 3.5) { float age = vB.w, d = length(vQ.xy) / (0.45 + 0.45 * sqrt(age)), n = vn(vec3(vQ.xy * 2.6, t)) * 0.7 + vn(vec3(vQ.xy * 6.0, t + 3.0)) * 0.3; d += (n - 0.5) * 0.95; float heat = 1.0 - smoothstep(0.1, 0.9, d + age * 0.7); c = mix(vB.rgb * 0.5, vB.rgb, heat); c = mix(c, vA.rgb, smoothstep(0.45, 0.85, heat)); a = (1.0 - smoothstep(0.7, 1.0, d)) * (1.0 - smoothstep(0.35, 1.0, age)) * vA.a; }
      else if (ty < 4.5) { float n = vn(vec3(vQ.xy * 1.9, t)) * 0.65 + vn(vec3(vQ.xy * 4.7, t * 1.3)) * 0.35, d = length(vQ.xy) + (n - 0.5) * 0.7, l = clamp(dot(normalize(vec3(vQ.xy, 0.75)), vec3(-0.55, 0.6, 0.55)) * 0.6 + 0.45 + (n - 0.5) * 0.5, 0.0, 1.0); c = vA.rgb * (0.4 + 0.85 * l) + vB.rgb * vB.w * smoothstep(0.55, 0.1, d); a = (1.0 - smoothstep(0.62, 0.95, d)) * vA.a; gl_FragColor = vec4(c * a, a); return; }
      else { float w = (1.0 - smoothstep(0.0, 1.0, abs(y))) * smoothstep(0.0, 0.06, x) * pow(max(0.0, 1.0 - x), 0.7); a = clamp(w * 1.4, 0.0, 1.0) * vA.a; c = mix(vA.rgb, vec3(1.0), smoothstep(0.45, 1.0, w)); }
      gl_FragColor = vec4(c * a, a * max(max(c.r, c.g), max(c.b, 0.001))); }`;
  // end of the copy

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
      if (q == 3.0) { float run = fract(uT * mix(0.22, 0.95, dock) - ph); return on * mix(0.55, 0.45, dock) + on * mix(0.6, 1.2, dock) * exp(-run * 5.0); }
      if (q == 5.0) return on * (0.86 + 0.14 * sin(uT * 1.6));
      if (q == 6.0) return on * (0.55 + 0.55 * pow(0.5 + 0.5 * sin(uT * mix(1.3, 4.2, war) - length(vL) * 9.0 + ph * 3.0), 2.0));
      if (q == 7.0) return on * war * step(0.5, fract(uT * 1.4 + ph));
      if (q == 8.0) return on * (0.75 + 0.25 * sin(uT * mix(0.9, 6.0, war) + ph * 6.0));
      return on; }
    void main() {`],
    ['if (kind == 3.0) { float alive', `if (kind == 3.0) { float q = floor(gl * 10.0 + 0.5), v = lampAt(q, wear); vec3 paint = vC.rgb; float cap = length(vL.xz) + uWave.y; if (q == 5.0) paint = cap < uWave.x ? uOwner.rgb : uOld.rgb; if (q == 8.0 || q == 6.0) paint = mix(paint, vec3(1.0, 0.16, 0.22), uState.z * 0.9); if (q == 2.0) paint = mix(paint, vec3(1.0, 0.12, 0.10), uState.z);
        float cut = uDamage > 0.3 ? step(uDamage * 0.75 - 0.15, vn(vec3(floor(uT * 9.0), floor(vL.xz * 7.0)))) : 1.0; vec3 lp = pow(paint, vec3(2.2)); c = lp * 0.10 + 0.004 + (lp * (0.75 + 0.45 * nv) + 0.02) * v * cut; }
      if (false) { float alive`],
    ['alb = mix(alb, vec3(0.016, 0.013, 0.014), burn * 0.93);', 'alb = mix(alb, vec3(0.016, 0.013, 0.014), burn * 0.93); alb *= mix(1.0, 0.10 + 0.30 * smoothstep(0.35, 0.75, vn(vL * 5.0 + 3.0)), uState.w);'],
    ['c += vec3(1.0, 0.34, 0.06) * ember', 'if (uWave.z > 0.0) { float cap = (length(vL.xz) + uWave.y - uWave.x) / 0.07; c += pow(uOwner.rgb, vec3(1.6)) * exp(-cap * cap) * uWave.z * (0.35 + 0.65 * up); }\n      c += vec3(1.0, 0.34, 0.06) * ember'],
  ]);

  const SHADOW = 1024, CLOSE = 300, MOST = 2048; let gpu = null;         // MOST: longest side of a kept picture, in device px
  const available = () => typeof CharRig !== 'undefined' && CharRig.available();
  function open() {
    const r = available() ? CharRig.renderer() : null; if (!r) return null; const life = CharRig.revived(), was = gpu ? gpu.was : [r.domElement.width, r.domElement.height]; if (gpu && gpu.life === life) return gpu;   // after a lost context the old GPU objects are gone: start afresh
    const depth = new THREE.DepthTexture(SHADOW, SHADOW, THREE.UnsignedShortType); depth.compareFunction = THREE.LessEqualCompare; depth.minFilter = depth.magFilter = THREE.LinearFilter;
    const rt = new THREE.WebGLRenderTarget(SHADOW, SHADOW, { depthTexture: depth, format: THREE.RedFormat }), U = v => ({ value: v }), Z = () => U([0, 0, 0, 0]);
    const u = { uDepth: U(depth), uR: U([1, 0, 0, 0, 1, 0, 0, 0, 1]), uC: U([0, 0, 0]), uCell: U([0, 0, 1, 0]), uAtlas: U([1, 1]), uShear: U(0), uRecoil: U(0), uAt: U([0, 0, 0, 1]), uBall: U([0, 0, 0, 1]), uSh: U([0, 0, 0.985, 0]), uV: U([0, 0, 1]), uPx: U(0.01), uT: U(0), uJet: U([0, 0, 0]), uPower: U(0), uFlash: Z(), uShield: U(0), uDamage: U(0), uHurt: U(new Float32Array(15)), uHit: Z(), uFar: Z(), uState: Z(), uOwner: Z(), uOld: Z(), uWave: U([0, 0, 0]) };
    const mat = (vertexShader, fragmentShader, o) => new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms: u, ...o }), veil = { transparent: true, depthWrite: false, blending: 5, blendSrc: 201, blendDst: 205, blendEquation: 100 };   // CustomBlending: One, OneMinusSrcAlpha
    const g = gpu = { r, life, canvas: r.domElement, was, rt, u, cam: new THREE.OrthographicCamera(), scene: new THREE.Scene(), lit: mat(HULL_V, '#define TAPS 6\n#define BUMP true\n#define FINE vn(vL * 60.0)\n#define BIG vn(vL * 5.0)\n' + HULL_F), far: mat(HULL_V, '#define TAPS 3\n#define BUMP false\n#define FINE 0.5\n#define BIG 0.5\n' + HULL_F), deep: mat(DEEP_V, 'void main() { gl_FragColor = vec4(1.0); }'), veil: mat(VERT_S, FRAG_S, veil), fx: mat(VERT_F, FRAG_F, { ...veil, side: THREE.DoubleSide }), pool: [], painted: 0 };
    const n = 512, geo = new THREE.BufferGeometry(), ix = new Uint16Array(n * 6); for (let i = 0; i < n; i++) ix.set([0, 1, 2, 0, 2, 3].map(v => v + i * 4), i * 6); for (const [k, w] of FXA) { const a = new THREE.BufferAttribute(new Float32Array(n * 4 * w), w); a.usage = 35048; geo.setAttribute(k, a); } geo.setIndex(new THREE.BufferAttribute(ix, 1));   // 35048 = DYNAMIC_DRAW
    g.scene.matrixWorldAutoUpdate = false; g.fxMesh = new THREE.Mesh(geo, g.fx); g.fxMesh.frustumCulled = false; g.fxMesh.renderOrder = 3; g.scene.add(g.fxMesh); g.bubble = actor(g, g.veil, 2); g.domes = {}; return g;
  }
  function actor(g, material, order) { const q = new THREE.Mesh(new THREE.BufferGeometry(), material); q.frustumCulled = false; q.matrixAutoUpdate = false; q.renderOrder = order; q.onBeforeRender = (r, s, c, geo, m) => { for (const k in q.dress) g.u[k].value = q.dress[k]; m.uniformsNeedUpdate = true; }; g.scene.add(q); return q; }
  // The shield: one round dome over everything, in the station's own units.
  function dome(g, id, R) { if (g.domes[id]) return g.domes[id]; const geo = new THREE.BufferGeometry(), p = [], n = [], ix = [], A = 48, B = 14, H = 0.42; for (let j = 0; j <= B; j++) for (let i = 0; i < A; i++) { const u = j * PI / B, v = i * TAU / A, s = sin(u); p.push(R * s * cos(v), 0.1 + H * cos(u), R * s * sin(v)); n.push(...norm([s * cos(v) / R, cos(u) / H, s * sin(v) / R])); if (j < B) { const a = j * A + i, b = j * A + (i + 1) % A; ix.push(a, b, a + A, b, b + A, a + A); } } geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n), 3)); geo.setIndex(ix); return g.domes[id] = geo; }
  // Frees the shadow map and gives the shared canvas back at the smaller of its first and its present size. Meshes stay.
  function release() { if (!gpu) return; const g = gpu; gpu = null; g.rt.depthTexture.dispose(); g.rt.dispose(); g.fxMesh.geometry.dispose(); for (const k in g.domes) g.domes[k].dispose(); for (const m of [g.lit, g.far, g.deep, g.veil, g.fx]) m.dispose(); g.r.setSize(min(g.was[0], g.canvas.width), min(g.was[1], g.canvas.height), false); }

  const FXA = [['position', 3], ['aQ', 4], ['aA', 4], ['aB', 4]];
  function flushEffects(g, list) {
    const [P, Q, A, B] = FXA.map(a => g.fxMesh.geometry.attributes[a[0]].array); let v = 0; if (list.length > 512) list.length = 512;
    for (const q of list) { const l = hypot(q.ax, q.ay) || 1, nx = -q.ay / l * q.w, ny = q.ax / l * q.w; for (const [u, w] of [[0, -1], [1, -1], [1, 1], [0, 1]]) { const f = q.mid ? u * 2 - 1 : u; P[v * 3] = q.x + g.at[0] + q.ax * f + nx * w; P[v * 3 + 1] = q.y + g.at[1] + q.ay * f + ny * w; P[v * 3 + 2] = q.z; Q[v * 4] = f; Q[v * 4 + 1] = w; Q[v * 4 + 2] = q.type; Q[v * 4 + 3] = q.seed % 97; for (let i = 0; i < 3; i++) { A[v * 4 + i] = q.A[i]; B[v * 4 + i] = q.B[i]; } A[v * 4 + 3] = q.a; B[v * 4 + 3] = q.b; v++; } }
    for (const [k, w] of FXA) { const a = g.fxMesh.geometry.attributes[k]; a.clearUpdateRanges(); a.addUpdateRange(0, v * w); a.needsUpdate = true; } g.fxMesh.geometry.setDrawRange(0, list.length * 6); g.fxMesh.visible = list.length > 0;
  }

  // ── a station ───────────────────────────────────────────────────────────
  const EVERY = 1 / 20, SHOT = 0.22, BLAST = 2.6, SWEEP = 1.7; let born = 0;
  class Station {
    constructor(id, o = {}) {
      if (!STATIONS[id]) throw Error('no station ' + id); this.def = STATIONS[id]; this.fam = ShipRig.FAMILIES[this.def.family]; this.width = this.def.width; this.heading = 0; this.pitch = PI / 2; this.persp = 0; this.clip = null;
      this.owner = null; this.dock = 0; this.alarm = 0; this.damage = 0; this.power = 1; this.aim = null; this.wreck = 0; this.shield = 0; this.hitAt = [0.6, 0, 0, 0];
      this.t = born++ * 3.1; this.old = null; this.wave = 9; this.blast = 9; this.shot = 9; this.shotBy = 0; this.lamp = null; this.turrets = []; this.turn = this.def.groups.map(() => 0); this.pic = null; this.age = 9; Object.assign(this, o);
    }
    // Colour of the rim lamps when nobody is named: the faction's.
    get colour() { return this.owner === null ? { vex: 0xff3548, krag: 0xffb040, nox: 0xb06cff }[this.def.id.split('_')[1]] || 0xa34cff : this.owner; }
    hit(angle) { this.shield = 1; const a = (angle === undefined ? 0 : angle) - this.heading; this.hitAt = [cos(a) * 0.8, sin(a) * 0.8, 0, 0]; }
    fire(angle) { if (angle !== undefined) this.aim = angle; this.shot = 0; this.shotBy++; }
    capture(colour) { this.old = this.colour; this.owner = colour; this.wave = 0; this.power = 1; this.alarm = 0; }
    destroy() { if (!this.wreck) { this.blast = 0; this.wreck = 1; } }
    get burnt() { return this.wreck ? ss(0.12, 0.6, this.blast / BLAST) : 0; }
    advance(dt) {
      this.t += dt; this.age += dt; this.shield = max(0, this.shield - dt * 1.5); this.shot += dt / SHOT; this.wave = min(9, this.wave + dt / SWEEP); this.blast = min(9, this.blast + dt);
      const e = 1 - exp(-dt * 4), L = this.lamp || (this.lamp = { power: this.wreck ? 0 : this.power, dock: this.dock, alarm: this.alarm }); L.power += ((this.burnt > 0.3 ? 0 : this.power) - L.power) * e; L.dock += (this.dock - L.dock) * e; L.alarm += (this.alarm - L.alarm) * e;
      this.def.groups.forEach((g, i) => {
        if (g.spin) this.turn[i] += g.spin * dt * (1 - this.burnt) * (0.25 + 0.75 * L.power);
        if (g.aim) [g.at, ...g.copies || []].forEach((_, k) => { const rest = 2.6 + k * 3.4 + (L.power > 0.5 ? 0.5 * sin(this.t * 0.33 + k * 2) : 0), T = this.turrets[k] || (this.turrets[k] = { a: rest }), want = this.aim === null || L.power < 0.5 ? rest : this.aim; T.a += clamp(wrap(want - T.a) * (1 - exp(-dt * 7)), -3.4 * dt, 3.4 * dt); });
      });
    }
    get flat() { return abs(this.pitch - PI / 2) < 0.01; }
    turnMatrix() { const ch = cos(this.heading), sh = sin(this.heading), cp = cos(this.pitch), sp = sin(this.pitch), col = ([x, y, z]) => { const a = x * ch - z * sh, d = x * sh + z * ch; return [a, y * cp - d * sp, d * cp + y * sp]; }; return [...col([1, 0, 0]), ...col([0, 1, 0]), ...col([0, 0, 1])]; }
    view(p) { const m = this.m, c = this.centre, a = p[0] - c[0], b = p[1] - c[1], d = p[2] - c[2]; return [m[0] * a + m[3] * b + m[6] * d, m[1] * a + m[4] * b + m[7] * d, m[2] * a + m[5] * b + m[8] * d]; }
    // Every mesh in its place: { q mesh, at, a turn }.
    placed(close) { const id = this.def.id, out = [{ q: mesh(id, 0, close), at: [0, 0, 0], a: 0 }]; this.def.groups.forEach((g, i) => [g.at || [0, 0, 0], ...g.copies || []].forEach((p, k) => out.push({ q: mesh(id, i + 1, close), at: p, a: g.aim ? (this.turrets[k] || { a: 0 }).a : this.turn[i], group: g, k }))); return out; }
    // px from the pivot: 'dock' the landing place, 'top' the highest point of the picture (for a label)
    point(what) { const p = what === 'dock' ? this.def.dock : null, k = this.width / 2; if (p) return { x: p[0] * k, y: (p[2] - SHEAR * p[1]) * k }; const q = mesh(this.def.id, 0, this.close !== undefined ? this.close : this.width >= CLOSE); return { x: 0, y: min(q.lo[2] - SHEAR * 0.2, ...this.def.groups.map((g, i) => g.at ? 0 : -mesh(this.def.id, i + 1, true).reach)) * k }; }
    draw(ctx, x, y) { const p = this.pic; if (!p || !available()) return false; const s = p.w0 / this.width; ctx.drawImage(p.c, 0, 0, p.w, p.h, x - p.ox / p.scale / s, y - p.oy / p.scale / s, p.w / p.scale / s, p.h / p.scale / s); return true; }
  }

  const twist = (a, p) => [p[0] * cos(a) - p[2] * sin(a), p[1], p[0] * sin(a) + p[2] * cos(a)], back = (a, p) => twist(-a, p);
  // Halos, shots, smoke and the blast, as flat pictures: the same kinds as on the ships.
  function effects(c, all, S, out) {
    const k = c.flat ? SHEAR : 0, to = p => { const v = c.view(p), s = S / (1 - v[2] * c.persp); return [v[0] * s, (v[1] + k * v[2]) * s, v[2], s]; }, t = c.t, L = c.lamp, big = c.def.width > 300 ? 1 : 1.7;
    const spot = (p, r, type, A, a, B, b, seed, lift) => out.push({ x: p[0], y: p[1], z: p[2] + (lift || 0), ax: r * p[3], ay: 0, w: r * p[3], mid: 1, type, seed: seed || 0, A, a, B: B || A, b: b || 0 });
    const beam = (p, q, w, type, A, a, lift) => { let ax = q[0] - p[0], ay = q[1] - p[1]; const l = hypot(ax, ay) || 1, m = w * p[3]; if (l < m) { ax *= m / l; ay *= m / l; } out.push({ x: p[0], y: p[1], z: (p[2] + q[2]) / 2 + lift, ax, ay, w: m, mid: 0, type, seed: 0, A, a, B: A, b: 0 }); };
    for (const o of all) {
      const put = p => add(o.at, twist(o.a, p)), d = max(c.damage, c.burnt);
      for (const l of o.q.lamps) { if (!l.halo) continue; const v = shine(l, t, L), red = l.code === LAMP.beacon || l.code === LAMP.eye ? L.alarm : 0, A = red > 0.5 ? [1, 0.2, 0.18] : l.colour; if (v > 0.03) { const p = to(put(l.p)); spot(p, l.halo * 1.5, 1, A, min(1, v * 0.62), null, 0, 0, 0.05); if (l.code === LAMP.beacon && v > 0.6) spot(p, l.halo * 1.3, 2, A, (v - 0.6) * 1.2, null, 0, 0, 0.06); } }
      if (d > 0.12) o.q.hurt.forEach((h, i) => { const on = ss(i * 0.19 + 0.05, i * 0.19 + 0.2, d) * (c.blast > 8 ? 0.6 : 1); if (on <= 0 || h[0] > 5) return; const H = put(h); for (let j = 0; j < 7; j++) { const q = t * 0.3 + j / 7 + i * 0.37, f = q % 1; spot(to([H[0] + f * 0.16 + sin(j * 2.4 + i + t * 0.6) * 0.03 * f, H[1] + 0.02 + f * 0.42 * big, H[2] - f * 0.10]), (0.02 + 0.085 * f) * big, 4, [0.4, 0.37, 0.38], on * 0.7 * min(1, f * 7) * pow(1 - f, 1.1), [1, 0.42, 0.1], (1 - ss(0, 0.2, f)) * 0.9, j * 5 + i * 9 + floor(q) * 3 + f * 1.5, 0.1); } spot(to(H), 0.075 * big, 1, [1, 0.42, 0.1], on * (0.4 + 0.15 * sin(t * 13 + i * 2)), null, 0, 0, 0.1); if ((t * 1.3 + i * 0.31) % 1 < 0.10 * d) spot(to(H), 0.07 * big, 2, [1, 0.8, 0.45], 0.9, null, 0, t * 9, 0.12); });
      if (o.group && o.group.aim && c.shot < 1 && L.power > 0.4) { const n = 1 - c.shot, A = rgb(c.fam.beam); for (const m of o.q.muz) { const p = to(put(m)), q = to(put(add(m, [0.2 + 0.3 * c.shot, 0, 0]))); beam(p, q, 0.04, 5, A, sqrt(n), 0.05); spot(p, 0.15, 2, A, sqrt(n), null, 0, 0, 0.06); spot(p, 0.2, 1, A, 0.6 * n, null, 0, 0, 0.05); } }
    }
    // the blast: five small ones on the hull, then the middle goes; smoke rolls out behind it
    if (c.blast < BLAST) for (let i = 0; i < 16; i++) {
      const own = i < 5, a = i * 2.4, w = own ? 0 : 0.1 + 0.045 * (i - 5), h = own ? all[0].q.hurt[i] : [w * cos(a), 0.2, w * sin(a)], f = (c.blast - (own ? i * 0.09 : 0.42 + (i - 5) * 0.045)) / (own ? 0.55 : 1.1 + 0.07 * (i % 4)); if (f <= 0 || f >= 1 || h[0] > 5) continue;
      const out1 = own ? 0 : 0.5 * sqrt(f), p = to([h[0] + cos(a) * out1, h[1] + 0.25 * f, h[2] + sin(a) * out1]), r = own ? 0.15 : 0.17 + 0.05 * (i % 3);
      if (!own) spot(p, r * (0.9 + 0.9 * f), 4, [0.34, 0.3, 0.31], 0.85 * (1 - f), [1, 0.4, 0.1], 0.8 * (1 - f), i * 3 + f * 1.4, 0.45); spot(p, r * (1.1 + 0.5 * f), 3, [1, 0.96, 0.78], 1, [0.95, 0.3, 0.05], min(1, f * 1.25), i * 7 + f * 2, 0.5); spot(p, r * 2, 1, [1, 0.6, 0.25], 0.3 * pow(1 - f, 2), null, 0, 0, 0.55);
      if (i === 5) { spot(to([0, 0.3, 0]), 1.1, 2, [1, 0.9, 0.7], pow(1 - f, 5), null, 0, 0, 0.6); }
    }
  }
  function shine(l, t, L) { const p = l.phase, war = L.alarm; if (l.code === LAMP.beacon) return L.power * (0.28 + 1.0 * pow(0.5 + 0.5 * sin(t * lerp(2.1, 7, war) + p * TAU), lerp(9, 3, war))); if (l.code === LAMP.alarm) return L.power * war * ((t * 1.4) % 1 >= 0.5 ? 1.2 : 0); if (l.code === LAMP.dock) { const run = (((t * lerp(0.22, 0.95, L.dock) - p) % 1) + 1) % 1; return L.power * (0.3 + lerp(0.45, 1.3, L.dock) * exp(-run * 5)); } return L.power * (0.75 + 0.25 * sin(t * lerp(0.9, 6, war) + p * 6)); }   // lampAt() of the shader, for the halos

  // Draws one station into its own picture. The picture is kept: draw() copies it until the next one is due.
  function paint(g, c, scale) {
    const S0 = c.width * scale, over = c.clip ? 1 : min(1, MOST / (S0 * 1.25)); scale *= over; const S = c.width / 2 * scale, close = c.close !== undefined ? c.close : c.width * scale >= CLOSE, k = c.flat ? SHEAR : 0; if (!c.lamp) c.advance(0);
    const all = c.placed(close), box = all.reduce((b, o) => { const r = o.group ? o.q.reach : 0; for (let i = 0; i < 3; i++) { b.lo[i] = min(b.lo[i], o.group && i !== 1 ? o.at[i] - r : o.at[i] + o.q.lo[i]); b.hi[i] = max(b.hi[i], o.group && i !== 1 ? o.at[i] + r : o.at[i] + o.q.hi[i]); } return b; }, { lo: [9, 9, 9], hi: [-9, -9, -9] }), { lo, hi } = box;
    c.m = c.turnMatrix(); c.centre = c.flat ? [0, 0, 0] : [0, (lo[1] + hi[1]) / 2 * 0.6, 0]; const fx = []; effects(c, all, S, fx);
    let x0 = 0, x1 = 0, y0 = 0, y1 = 0; const grow = (x, y, r) => { x0 = min(x0, x - r); x1 = max(x1, x + r); y0 = min(y0, y - r); y1 = max(y1, y + r); }, veil = c.shield > 0.01, span = max(...all.map(o => o.q.reach + hypot(o.at[0], o.at[2]))), pad = veil ? max(0.1, span + 0.1 - min(hi[0], -lo[0], hi[2], -lo[2])) : 0; for (let i = 0; i < 8; i++) { const v = c.view([i & 1 ? hi[0] + pad : lo[0] - pad, i & 2 ? hi[1] + pad : lo[1] - pad, i & 4 ? hi[2] + pad : lo[2] - pad]), s = S / (1 - v[2] * c.persp); grow(v[0] * s, (v[1] + k * v[2]) * s, 2); }
    for (const q of fx) { grow(q.x, q.y, q.w); if (!q.mid) grow(q.x + q.ax, q.y + q.ay, q.w); }
    if (c.clip) { const [l, t, r, b] = c.clip.map(v => v * scale); x0 = max(x0, l); x1 = min(x1, r); y0 = max(y0, -b); y1 = min(y1, -t); if (x1 - x0 < 1 || y1 - y0 < 1) return; }
    x0 = floor(x0) - 1; y1 = ceil(y1) + 1; const W = min(4096, ceil(x1) - x0 + 2), H = min(4096, y1 - floor(y0) + 2), { r, canvas: cv, u } = g;
    if (cv.width < W || cv.height < H) r.setSize(max(cv.width, W + 63 & ~63), max(cv.height, H + 63 & ~63), false);
    // one ball round everything for the shadow map; a turned mesh gets the view, the ball and the pivot in its own frame
    const mid = mul(add(lo, hi), 0.5), ball = hypot(hi[0] - mid[0], hi[1] - mid[1], hi[2] - mid[2]) * 0.86, L = c.lamp, n = max(0, 1 - c.shot), beamc = rgb(c.fam.beam), spill = rgb(c.def.spill).map(v => pow(v, 2.2) * (c.def.width > 300 ? 0.8 : 0.45)), docks = rgb(c.def.mats.dock0 ? c.def.mats.dock0[0] : 0xffffff), sweep = c.wave < 1 ? 1 : 0;
    const shared = { uCell: [-x0, H - y1, S, c.persp], uAtlas: [W, H], uShear: k, uRecoil: 0.05 * (1 + L.alarm) * (1 - c.burnt), uV: norm([0, -k, 1]), uPx: 1 / S, uT: c.t, uJet: spill, uPower: L.power * (0.9 + 0.1 * sin(c.t * 1.1)), uFlash: [...docks, L.power * (0.05 + 0.2 * L.dock * (0.75 + 0.25 * sin(c.t * 6)))], uShield: c.shield * c.shield, uDamage: max(c.damage, c.burnt), uHit: c.hitAt, uState: [L.power, L.dock, L.alarm, c.burnt], uOwner: [...rgb(c.colour), 1], uOld: [...rgb(c.old === null ? c.colour : c.old), 1] };
    all.forEach((o, i) => { const q = g.pool[i] || (g.pool[i] = actor(g, g.lit, 1)), m = c.m, cc = cos(o.a), ss1 = sin(o.a), X = [0, 1, 2].map(j => m[j] * cc + m[6 + j] * ss1), Z = [0, 1, 2].map(j => m[6 + j] * cc - m[j] * ss1); q.geometry = o.q.geo; q.material = close ? g.lit : g.far; q.visible = true; const hurt = new Float32Array(15); o.q.hurt.forEach((h, j) => hurt.set(h, j * 3)); q.dress = { ...shared, uR: [...X, m[3], m[4], m[5], ...Z], uC: back(o.a, sub(c.centre, o.at)), uBall: [...back(o.a, sub(mid, o.at)), ball], uHurt: hurt, uWave: [c.wave * 1.6, hypot(o.at[0], o.at[2]), sweep * sqrt(1 - min(1, c.wave))] }; });
    for (let i = all.length; i < g.pool.length; i++) g.pool[i].visible = false; g.at = [-x0, H - y1]; flushEffects(g, fx); u.uAtlas.value = [W, H]; const glows = g.fxMesh.visible;
    g.bubble.visible = false; g.fxMesh.visible = false; g.scene.overrideMaterial = g.deep; g.rt.scissorTest = false; r.setRenderTarget(g.rt); r.clear(); r.render(g.scene, g.cam); g.scene.overrideMaterial = null; r.setRenderTarget(null);
    if (veil) { g.bubble.geometry = dome(g, c.def.id, span + 0.05); g.bubble.visible = true; g.bubble.dress = { ...shared, uR: c.m, uC: c.centre }; }
    g.fxMesh.visible = glows; r.setScissorTest(false); r.setViewport(0, 0, cv.width, cv.height); r.clear(); r.setViewport(0, cv.height - H, W, H); r.render(g.scene, g.cam); if (!available()) return;
    const p = c.pic || (c.pic = { c: document.createElement('canvas') }); if (p.c.width < W || p.c.height < H || p.c.width > W * 1.5 + 64 || p.c.height > H * 1.5 + 64) { p.c.width = W + 31 & ~31; p.c.height = H + 31 & ~31; p.x = p.c.getContext('2d'); } else p.x.clearRect(0, 0, p.c.width, p.c.height);
    p.x.drawImage(cv, 0, 0, W, H, 0, 0, W, H); Object.assign(p, { life: g.life, w: W, h: H, ox: -x0, oy: y1, scale, asked: scale / over, w0: c.width, close, clip: c.clip && c.clip.slice(), turned: c.heading + c.pitch * 9 }); c.age = 0; g.painted++;
  }
  // A picture is due 20 times a second; at once when it does not fit the size, the view or the clip any more, and while something flashes.
  function due(c, scale) { const p = c.pic; if (!p || p.life !== gpu.life || c.age >= EVERY || c.shield > 0 || c.shot < 1 || c.wave < 1 || c.blast < BLAST) return true; const f = c.width * scale / (p.w0 * p.asked); return f > 1.15 || f < 0.8 || p.turned !== c.heading + c.pitch * 9 || !!p.clip !== !!c.clip || (c.clip && (abs(f - 1) > 0.002 || c.clip.some((v, i) => abs(v - p.clip[i]) > 0.01))); }
  function render(list, scale = 1) { const g = open(); if (!g) return false; for (const c of list) if (c && due(c, scale)) paint(g, c, scale); return available(); }
  const memory = () => { let mesh = 0, pics = 0; for (const id in STATIONS) for (const close of [false, true]) for (const [k] of meshes(id)) if (ShipRig.ready(k, close)) mesh += ShipRig.prepare(k, close).bytes; return { mesh, shadow: gpu ? SHADOW * SHADOW * 3 : 0, canvas: gpu ? gpu.canvas.width * gpu.canvas.height * 36 : 0, painted: gpu ? gpu.painted : 0 }; };   // canvas: 4x colour and depth, plus the resolved picture
  const sculpt = (id, close = false) => meshes(id).map(([k]) => ShipRig.sculpt(k, close));   // body first; typed arrays; runs without a DOM
  return { available, create: (id, o) => new Station(id, o), prepare, prepareStep, ready, render, release, sculpt, memory, STATIONS, LAMP };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = StationRig;
