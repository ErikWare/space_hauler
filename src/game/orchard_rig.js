// orchard_rig.js: the fruit trees of content/orchard.js in clay, each in five states. Load it after land_pieces.js and before land_rig.js.
//
// A tree is put together from its row: a trunk, a crown (CROWNS), what hangs in it (FRUITS). Each state is a row in LandPieces.PIECES, so
// the land draws, sorts, shades and walks round it as round any other tree: on 2 by 2 tiles, its trunk in the middle, and only that solid.
//   OrchardRig.STATES              'sapling', 'young', 'grown', 'blossom', 'fruit'
//   OrchardRig.stateOf(row, prog)  which of them a tree is in that has grown `prog` nights
//   OrchardRig.pieceOf(id, state)  the name of its piece: LandRig.plan's things, P.place() and LandRig.picture take it
// A new shape of crown is a function in CROWNS(k, L, c, bark, add): it builds with the kit and calls add(colour, place, radii) for a lump of
// leaves; fruit and blossom sit on the lumps, where they can be seen. What bears them elsewhere returns the places. Without add: fronds, which keep their green in blossom.
const OrchardRig = (() => {
  'use strict';
  const { sin, cos, min, max, PI, pow, sqrt, hypot } = Math, TAU = PI * 2, each = (n, f) => { for (let i = 0; i < n; i++) f(i); }, range = (n, f) => Array.from({ length: n }, (_, i) => f(i)), lerp = (a, b, t) => a + (b - a) * t;
  const { M } = BldgRig.parts, clay = (c, g = 0.2, glow = 0) => M(c, 'clay', { g, j: 0.035, wear: 0.2, glow }), EYE = HallView.turned.eye, FRONT = PI / 4;   // the side of a tree that is seen
  const mix = (a, b, t) => [16, 8, 0].reduce((n, s) => n | Math.round(lerp(a >> s & 255, b >> s & 255, t)) << s, 0);
  const STATES = ['sapling', 'young', 'grown', 'blossom', 'fruit'];

  // ── trunks and crowns; L is the tree's look, c its three leaf colours ───
  const trunk = (k, bark, pts, r) => { k.tube(bark, pts, t => r * (1 - 0.35 * t) + r * 0.7 * pow(1 - t, 6), { n: 6, seg: 12 }); each(5, i => { const a = i / 5 * TAU + 0.4; k.tube(bark, [[cos(a) * r * 0.3, r * 1.2, sin(a) * r * 0.3], [cos(a) * r, r * 0.34, sin(a) * r], [cos(a) * r * 2, -0.05, sin(a) * r * 2]], t => r * 0.5 * (1 - t * 0.5), { n: 4, seg: 7 }); }); };
  const arm = (k, bark, a, b, r = 0.055) => k.tube(bark, [a, [lerp(a[0], b[0], 0.6), lerp(a[1], b[1], 0.35), lerp(a[2], b[2], 0.6)], b], t => r * (1 - t * 0.45), { n: 4, seg: 8 });
  const umbrella = (k, c, bark, add, y, R, n = 7) => { each(5, i => { const a = i / 5 * TAU + 0.5; arm(k, bark, [0, y - 0.42, 0], [cos(a) * R * 0.66, y - 0.03, sin(a) * R * 0.66], 0.045); }); add(c[1], [0, y + 0.06, 0], [R * 0.72, 0.15, R * 0.72]); each(n, i => { const a = i / n * TAU; add(c[i % 2], [cos(a) * R * 0.66, y + 0.02 * (i % 2), sin(a) * R * 0.66], [R * 0.38, 0.13, R * 0.38]); }); each(4, i => { const a = i * 1.6 + 0.3; add(c[1 + i % 2], [cos(a) * R * 0.28, y + 0.16 + i * 0.018, sin(a) * R * 0.28], [R * 0.37, 0.1, R * 0.35]); }); };
  const CROWNS = {
    round(k, L, c, bark, add) {
      const H = L.tall, R = L.wide; trunk(k, bark, [[0, -0.05, 0], [0.03, H * 0.5, 0.01], [0, H + 0.3, 0]], 0.115); add(c[1], [0, H + R * 0.66, 0], [R * 0.84, R * 0.74, R * 0.84]);
      each(6, i => { const a = i / 6 * TAU + 0.3; add(c[i % 2], [cos(a) * R * 0.62, H + R * (0.42 + 0.14 * (i % 2)), sin(a) * R * 0.62], [R * 0.5, R * 0.43, R * 0.5]); }); each(3, i => { const a = i / 3 * TAU + 1; add(c[1 + i % 2], [cos(a) * R * 0.34, H + R * 1.12, sin(a) * R * 0.34], [R * 0.46, R * 0.38, R * 0.46]); });
    },
    oval(k, L, c, bark, add) {
      const H = L.tall, R = L.wide; trunk(k, bark, [[-0.02, -0.05, 0], [0.03, H * 0.5, 0], [0, H + 0.5, 0]], 0.09); add(c[1], [0, H + R * 1.15, 0], [R * 0.86, R * 1.3, R * 0.86]);
      each(8, i => { const a = i * 2.4, t = i / 7; add(c[i % 3 === 2 ? 2 : i % 2], [cos(a) * R * 0.55 * (1 - t * 0.35), H + R * (0.35 + 1.45 * t), sin(a) * R * 0.55 * (1 - t * 0.35)], [R * 0.5, R * 0.48, R * 0.5]); }); add(c[2], [0.03, H + R * 2.2, 0.02], [R * 0.4, R * 0.42, R * 0.4]);
    },
    cone(k, L, c, bark, add) {
      const H = L.tall, R = L.wide; trunk(k, bark, [[0, -0.05, 0], [0.02, H * 0.5, 0], [0, H + 0.6, 0]], 0.1);
      each(4, i => { const r = R * (1 - i * 0.23), y = H + i * 0.34; each(7 - i, j => { const a = j / (7 - i) * TAU + i * 0.5; add(c[min(2, (i + j % 2) >> 1)], [cos(a) * r * 0.62, y, sin(a) * r * 0.62], [r * 0.4, 0.17, r * 0.4]); }); add(c[min(2, i)], [0, y + 0.1, 0], [r * 0.66, 0.24, r * 0.66]); }); add(c[2], [0, H + 1.4, 0], [0.13, 0.22, 0.13]);
    },
    // A dome from which long boughs hang nearly to the ground.
    weeping(k, L, c, bark, add) {
      const H = L.tall, R = L.wide; trunk(k, bark, [[0.05, -0.05, 0], [-0.07, H * 0.4, 0.03], [0.02, H + 0.2, 0]], 0.11); add(c[1], [0, H + 0.34, 0], [R * 0.72, 0.34, R * 0.72]); add(c[2], [0.04, H + 0.56, 0.03], [R * 0.44, 0.2, R * 0.44]);
      each(26, i => { const a = i * 2.4, q = i % 3, r = R * (0.84 + 0.2 * (i % 4) / 3), low = H * (0.3 + 0.1 * (i * 2 % 5)), x = cos(a), z = sin(a), o = k.rnd() * 6, pts = [[x * R * 0.25, H + 0.4, z * R * 0.25], [x * r * 0.78, H + 0.34, z * r * 0.78], [x * r * 1.04, H - 0.06, z * r * 1.04], [x * r * 1.06, low, z * r * 1.06]]; k.tube(clay(c[q]), pts, t => (0.125 - 0.05 * t) * (0.78 + 0.3 * Math.abs(sin(o + t * 11))), { n: 7, seg: 8 }); });
      return range(24, i => { const a = FRONT + (i - 11.5) * 0.17, t = [0, 2, 1][(i >> 1) % 3], r = R * [0.98, 1.1, 1.12][t] + 0.07; return [cos(a) * r, H + [0.24, -0.1, -0.46][t], sin(a) * r]; });
    },
    // Flat cushions on bent arms, as a gardener with much time would clip them.
    pads(k, L, c, bark, add) {
      const H = L.tall, R = L.wide; trunk(k, bark, [[0.08, -0.05, 0.02], [-0.1, H * 0.36, 0], [0.09, H * 0.75, 0.02], [0, H + 0.66, 0]], 0.115);
      [[0.8, 0.42, 0.4], [3.2, 0.66, 0.42], [5.1, 0.34, 0.4], [1.9, 0.16, 0.36], [4.1, 0.02, 0.34]].forEach(([a, y, s], i) => { const x = cos(a) * R * 0.72, z = sin(a) * R * 0.72; arm(k, bark, [0, H * 0.72 + y * 0.5, 0], [x, H + y, z], 0.06); add(c[i % 2], [x, H + y + 0.07, z], [s * R * 1.35, 0.17, s * R * 1.35]); add(c[1 + i % 2], [x + 0.02, H + y + 0.19, z + 0.02], [s * R * 0.85, 0.12, s * R * 0.85]); }); add(c[1], [0, H + 0.82, 0], [R * 0.58, 0.19, R * 0.58]); add(c[2], [0.02, H + 0.96, 0.02], [R * 0.36, 0.13, R * 0.36]);
    },
    umbrella(k, L, c, bark, add) { const H = L.tall; trunk(k, bark, [[-0.07, -0.05, 0], [0.08, H * 0.45, 0.02], [0, H + 0.1, 0]], 0.095); umbrella(k, c, bark, add, H + 0.42, L.wide, 8); },
    tiers(k, L, c, bark, add) { const H = L.tall, R = L.wide; trunk(k, bark, [[0.05, -0.05, 0], [-0.05, H * 0.6, 0], [0.02, H + 1.15, 0]], 0.1); umbrella(k, c, bark, add, H + 0.22, R, 8); umbrella(k, c, bark, add, H + 0.78, R * 0.74, 6); umbrella(k, c, bark, add, H + 1.26, R * 0.44, 5); },
    // Balls of leaves on a candlestick of arms.
    poms(k, L, c, bark, add) {
      const H = L.tall, R = L.wide; trunk(k, bark, [[0.03, -0.05, 0], [-0.03, H * 0.5, 0], [0, H + 0.45, 0]], 0.11); [[0.785, 0.16, 0.36], [2.05, 0.48, 0.34], [3.3, 0.26, 0.36], [4.5, 0.56, 0.33], [5.7, 0.34, 0.35]].forEach(([a, y, s], i) => { const x = cos(a) * R * 0.74, z = sin(a) * R * 0.74; arm(k, bark, [0, H * 0.62 + y * 0.3, 0], [x, H + y, z], 0.065); add(c[i % 2], [x, H + y + 0.1, z], [s, s * 0.92, s]); add(c[1 + i % 2], [x + 0.03, H + y + 0.27, z + 0.03], [s * 0.6, s * 0.5, s * 0.6]); }); add(c[1], [0, H + 0.86, 0], [0.4, 0.37, 0.4]); add(c[2], [0.03, H + 1.06, 0.03], [0.25, 0.2, 0.25]);
    },
    // Fronds from one point, and the fruit in bunches under them.
    palm(k, L, c, bark) {
      const H = L.tall, R = L.wide; k.tube(bark, [[-0.07, -0.05, 0], [0.05, H * 0.5, 0], [0, H, 0]], t => 0.115 - 0.03 * t + 0.016 * Math.abs(sin(t * 24)) + 0.06 * pow(1 - t, 7), { n: 13, seg: 12 }); k.blob(bark, [0, H, 0], [0.15, 0.13, 0.15]);
      each(11, i => { const a = i / 11 * TAU + 0.2, l = R * (1 + 0.12 * (i % 2)), up = 0.16 + 0.2 * (i % 2), x = cos(a), z = sin(a); k.tube(clay(c[i % 3]), [[x * 0.04, H + 0.04, z * 0.04], [x * l * 0.45, H + up, z * l * 0.45], [x * l * 0.88, H + up * 0.5, z * l * 0.88], [x * l * 1.1, H - 0.22, z * l * 1.1]], t => 0.15 * sin(0.25 + t * 2.75), { n: 5, seg: 9, b: 0.28, up: [0, 1, 0] }); });
      return [0, 1, -1, 2, -2, 3].map((q, i) => { const a = 0.2 + (q + 0.5) / 11 * TAU, r = R * (i % 2 ? 0.66 : 0.78); return [cos(a) * r, H + (i % 2 ? 0.06 : -0.04), sin(a) * r]; });   // in the gaps between the fronds, out in the light
    },
    // Broad paddles standing up and falling outward; the fruit hangs out between them on long stalks.
    fan(k, L, c, bark) {
      const H = L.tall, R = L.wide, out = []; trunk(k, bark, [[0.03, -0.05, 0], [-0.04, H * 0.5, 0], [0, H, 0]], 0.13);
      const ring = (n, l, up, fall, w, q, off) => each(n, i => { const a = i / n * TAU + off, x = cos(a), z = sin(a); k.tube(clay(c[(i % 2 + q) % 3]), [[x * 0.05, H - 0.04, z * 0.05], [x * l * 0.4, H + up, z * l * 0.4], [x * l * 0.8, H + up * 0.9, z * l * 0.8], [x * l * 1.06, H + up * 0.9 - fall, z * l * 1.06]], t => w * sin(0.3 + t * 2.6), { n: 5, seg: 9, b: 0.3, up: [0, 1, 0] }); });
      ring(8, R * 1.05, 0.24, 0.42, 0.23, 0, 0); ring(7, R * 0.82, 0.5, 0.26, 0.21, 1, 0.4); ring(5, R * 0.5, 0.78, 0.1, 0.16, 1, 0.1);
      each(8, i => { const a = FRONT + (i - 3.5) * 0.5, r = R * (i % 2 ? 0.82 : 1.08), y = H + (i % 2 ? 0.44 : 0.06), x = cos(a) * r, z = sin(a) * r; k.tube(bark, [[0, H, 0], [x * 0.7, y + 0.24, z * 0.7], [x, y + 0.14, z]], 0.022, { n: 4, seg: 6 }); out.push([x, y, z]); }); return out;
    },
    // One long cushion that winds down round the trunk.
    spiral(k, L, c, bark, add) { const H = L.tall, R = L.wide; trunk(k, bark, [[0, -0.05, 0], [0.02, H, 0], [0, H + 1.3, 0]], 0.1); each(19, i => { const t = i / 18, a = FRONT - 0.5 + t * 13.4, r = R * 0.72 * (1 - t * 0.82), s = R * (0.4 - 0.16 * t); add(c[t > 0.75 ? 2 : i % 2], [cos(a) * r, H + 0.02 + t * 1.3, sin(a) * r], [s, s * 0.52, s]); }); add(c[2], [0, H + 1.46, 0], [0.13, 0.17, 0.13]); },
  };

  // ── fruit, its middle at 0, 0, 0, hanging down; r: how large ────────────
  const ball = (k, s, p, r, o) => k.blob(s, p, typeof r === 'number' ? [r, r, r] : r, { u: 7, v: 10, ...o }), stalk = (k, F, y, r = 0.3) => k.tube(clay(F.c2), [[0, y, 0], [F.r * 0.12, y + F.r * 0.6, 0]], F.r * r * 0.5, { seg: 5 });
  const FRUITS = {
    plum(k, F, s) { ball(k, s, [0, 0, 0], [F.r * 0.92, F.r * 1.08, F.r * 0.92]); ball(k, clay(F.c2), [F.r * 0.1, F.r * 0.64, F.r * 0.5], F.r * 0.36, { u: 5, v: 8 }); },
    apple(k, F, s) { const r = F.r; k.lathe(s, [0, 0, 0], [[0, -r * 0.8], [r * 0.5, -r * 0.9], [r * 0.92, -r * 0.35], [r, r * 0.2], [r * 0.72, r * 0.74], [r * 0.3, r * 0.8], [0, r * 0.58]], { seg: 12 }); stalk(k, F, r * 0.6); },
    pear(k, F, s) { const r = F.r; k.lathe(s, [0, 0, 0], [[0, -r], [r * 0.6, -r * 0.92], [r * 0.95, -r * 0.4], [r * 0.86, r * 0.1], [r * 0.5, r * 0.62], [r * 0.36, r * 1.05], [0, r * 1.25]], { seg: 12 }); stalk(k, F, r * 1.2); },
    lemon(k, F, s) { const r = F.r; k.lathe(s, [0, 0, 0], [[0, -r * 1.3], [r * 0.24, -r * 1.12], [r * 0.78, -r * 0.6], [r * 0.92, 0], [r * 0.78, r * 0.6], [r * 0.24, r * 1.1], [0, r * 1.2]], { seg: 12 }); },
    drop(k, F, s) { const r = F.r; k.lathe(s, [0, 0, 0], [[0, -r * 1.5], [r * 0.62, -r * 1.32], [r * 0.94, -r * 0.7], [r * 0.8, 0.05 * r], [r * 0.5, r * 0.7], [0, r]], { seg: 12 }); ball(k, clay(F.c2), [r * 0.06, r * 0.1, r * 0.42], [r * 0.44, r * 0.66, r * 0.44], { u: 5, v: 8 }); },
    // small ones side by side; a bunch is the same, longer
    berries(k, F, s) { each(6, i => { const a = i * 2.4, q = i ? F.r * 0.62 : 0; ball(k, i % 3 === 2 ? clay(F.c2, 0.3, F.glow) : s, [cos(a) * q, -F.r * 0.22 * i + F.r * 0.4, sin(a) * q], F.r * 0.56, { u: 5, v: 8 }); }); },
    bunch(k, F, s) { k.tube(clay(F.c2), [[0, F.r * 2, 0], [0, 0, 0]], F.r * 0.2, { seg: 6 }); each(17, i => { const t = i / 16, a = i * 2.4, q = F.r * (0.35 + 0.72 * sin(0.4 + t * 2.4)); ball(k, i % 4 ? s : clay(F.c2), [cos(a) * q, F.r * (1.3 - 3.1 * t), sin(a) * q], [F.r * 0.4, F.r * 0.52, F.r * 0.4], { u: 5, v: 7 }); }); },
    pair(k, F, s) { const r = F.r; for (const q of [-1, 1]) { ball(k, s, [q * r * 0.85, -r * 0.3 * q, -q * r * 0.85], r * 0.86); k.tube(clay(F.c2), [[q * r * 0.85, r * 0.5, -q * r * 0.85], [0, r * 2, 0]], r * 0.13, { seg: 5 }); } },
    crowned(k, F, s) { const r = F.r; ball(k, s, [0, 0, 0], r, { u: 8, v: 12 }); each(5, i => { const a = i / 5 * TAU; k.tube(clay(F.c2), [[cos(a) * r * 0.2, -r * 0.85, sin(a) * r * 0.2], [cos(a) * r * 0.46, -r * 1.42, sin(a) * r * 0.46]], t => r * 0.2 * (1 - t * 0.6), { seg: 5 }); }); },
    star(k, F, s) { const r = F.r, [a, b] = [[0.7071, 0, -0.7071], [0, 1, 0]]; each(5, i => { const t = i / 5 * TAU + PI / 2, d = [a[0] * cos(t), b[1] * sin(t), a[2] * cos(t)]; k.tube(s, [[0, 0, 0], d.map(v => v * r * 1.3)], q => r * 0.52 * (1 - q * 0.62), { seg: 7 }); }); ball(k, clay(F.c2, 0.3, F.glow), [r * 0.3, r * 0.1, r * 0.3], r * 0.36, { u: 5, v: 7 }); },
    // a dark skin that has burst, and what glows in it
    ember(k, F, s) { const r = F.r; k.lathe(clay(F.c2, 0.35), [0, 0, 0], [[0, -r], [r * 0.7, -r * 0.8], [r, -r * 0.2], [r * 0.82, r * 0.42], [r * 0.34, r * 0.9], [0, r * 1.25]], { seg: 12 }); each(5, i => { const a = FRONT + (i - 2) * 0.72; k.tube(s, range(5, j => { const t = j / 4, q = sin(0.5 + t * 2) * r * 0.99; return [cos(a + 0.12 * sin(j * 2)) * q, lerp(-r * 0.72, r * 0.62, t), sin(a + 0.12 * sin(j * 2)) * q]; }), r * 0.13, { n: 2, seg: 5 }); }); },
  };

  // Places on the lumps where something can be seen from the front, as far from each other as they can be.
  function places(lumps, n) {
    const all = []; lumps.forEach(([p, r], m) => each(26, i => {
      const y = 0.72 - 1.3 * (i + 0.5) / 26, a = i * 2.4 + m, q = sqrt(1 - y * y), d = [cos(a) * q, y, sin(a) * q]; if (d[0] * EYE[0] + d[1] * EYE[1] + d[2] * EYE[2] < 0.05) return; const at = d.map((v, j) => p[j] + v * r[j] * 1.04);
      if (!lumps.some(([o, s]) => o !== p && hypot(...at.map((v, j) => (v - o[j]) / s[j])) < 1.02)) all.push(at);
    }));
    const out = []; let far = all.map(p => 9 - p[0] * EYE[0] - p[2] * EYE[2]); while (out.length < n && all.length) { let b = 0; far.forEach((d, i) => { if (d > far[b]) b = i; }); if (out.length && far[b] < 0.02) break; const p = all[b]; out.push(p); far = all.map((q, i) => min(out.length > 1 ? far[i] : 99, hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]))); } return out;
  }
  const bloom = (k, c, [x, y, z], r) => { each(5, i => { const a = i / 5 * TAU; k.blob(clay(c), [x + cos(a) * r * 0.66, y + 0.02, z + sin(a) * r * 0.66], [r * 0.5, r * 0.36, r * 0.5], { u: 4, v: 7 }); }); k.blob(clay(0xf0b43c), [x, y + r * 0.3, z], [r * 0.36, r * 0.3, r * 0.36], { u: 4, v: 7 }); };

  const sapling = (k, L, bark) => {
    k.blob(clay(0x6a4634), [0, 0, 0], [0.24, 0.07, 0.24], { n: 0.2 }); k.tube(clay(0xc49a64), [[-0.12, -0.05, -0.1], [-0.1, 0.66, -0.09]], 0.026, { seg: 6 }); k.tube(bark, [[0, -0.05, 0], [0.03, 0.3, 0.01], [0, 0.56, 0]], t => 0.042 * (1 - t * 0.4), { n: 4, seg: 7 }); k.tube(clay(0xe8dcc0), [[-0.13, 0.4, -0.1], [0.03, 0.42, 0.04]], 0.02, { seg: 5 });
    each(7, i => { const a = i * 2.4 + 0.5, y = 0.3 + i * 0.05, l = 0.25 - i * 0.012; k.tube(clay(L.leaf[i % 3]), [[0, y, 0], [cos(a) * l * 0.6, y + 0.11, sin(a) * l * 0.6], [cos(a) * l, y + 0.07, sin(a) * l]], t => 0.075 * sin(0.35 + t * 2.5), { n: 4, seg: 7, b: 0.45, up: [0, 1, 0] }); });
  };
  function draw(k, L, state) {
    const bark = clay(L.bark, 0.15), F = L.fruit; if (state === 'sapling') return sapling(k, L, bark);
    const fronds = CROWNS[L.crown].length < 5, c = state === 'blossom' && !fronds ? L.leaf.map((v, i) => mix(v, L.bloom, [0, 0.12, 0.8][i])) : L.leaf, s = state === 'young' ? 0.6 : 1;
    k.within([[0, 0, 0], [s, 0, 0], [0, s, 0], [0, 0, s]], () => {
      const lumps = [], add = (col, p, r) => { lumps.push([p, r]); k.blob(clay(col), p, r, { n: 0.12, f: 1.5, u: 10, v: 15 }); }, own = CROWNS[L.crown](k, L, c, bark, add); if (state !== 'fruit' && state !== 'blossom') return;
      if (state === 'blossom') { const at = fronds ? own.flatMap(([x, y, z]) => range(3, i => [x + 0.09 * cos(i * 2.1), y + 0.1 - 0.1 * i, z + 0.09 * sin(i * 2.1)])) : own ? own.concat(places(lumps, 10)) : places(lumps, 30); return at.forEach(p => bloom(k, L.bloom, p, 0.105)); }
      const at = own || places(lumps, F.n), skin = clay(F.c, 0.55, F.glow || 0), seen = at.filter(p => p[0] * EYE[0] + p[2] * EYE[2] > -0.35); (own && seen.length > F.n ? range(F.n, i => seen[Math.floor(i * seen.length / F.n)]) : seen).forEach(p => k.at(p, () => FRUITS[F.shape](k, F, skin)));
    });
  }

  const pieceOf = (id, state) => id + '_' + state, stateOf = ({ days, every }, prog) => prog >= days ? 'fruit' : prog < (days - every) * 0.45 ? 'sapling' : prog < days - every ? 'young' : prog >= days - 1 ? 'blossom' : 'grown';
  for (const { id, world, look: L } of ORCHARD.TREES) for (const state of STATES) {
    const s = { sapling: 0, young: 0.6 }[state] ?? 1;
    LandPieces.PIECES[pieceOf(id, state)] = { size: [2, 2], mid: 1, in: 38, stem: 1, girth: s ? 0.2 : 0.1, high: max(0.5, s), worn: 0, dust: world === 'dusk' ? 0.75 : 0, ...(s && { crown: [(L.tall + L.wide) * s, L.wide * s] }), draw: k => draw(k, L, state) };
  }
  return { STATES, CROWNS, FRUITS, stateOf, pieceOf };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = OrchardRig;
