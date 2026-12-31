// hall_light.js — the metalwork and the light of the big rooms (hall_rig.js): a kit of hard parts, worn materials, and
// lamps that throw real shadows. Everything still is lit once and kept as pictures; a frame of the game only copies them.
//
//   const k = HallLight.kit();                      // arrays only, runs without a DOM
//   k.put([x, y, z], q, () => { ... });             // moves what is built inside: a place, and a turn (CharRig.clay's qx, qy, qz)
//   k.box(x, y, z, w, h, d, MAT.iron);              // x middle, y foot, z front face, running back
//   k.lamp([x, y, z], { r, c, k, live });           // reach, colour, strength; live: 'flicker' | 'fire' | 'pulse', drawn as a layer of its own
//   const L = HallLight.studio(k.done(), solid, lights, stains, rect, ground);  // null without WebGL; ground: see GROUND
//   yield* L.prepare(); const canvas = yield* L.shoot(ranges, rect, scale, options); L.close();
//
// A material is { k: kind of surface (KIND, the shader's branches), c: colour, g: gloss, w: wear 0..1 }. Wear is worked out
// for every pixel from noise in the part's own space: rust, tarnish, chipped paint, cracks, soot, dirt at the foot. Bevels
// are marked, so edges are the first thing rubbed bare. Stains (oil, scorch, ash, wet) lie in the room and cover whatever is there.
const HallLight = (() => {
  'use strict';
  const { sin, cos, abs, min, max, hypot, PI, floor, ceil, round } = Math, TAU = PI * 2;
  const { lerp, add, sub, mul, dot, cross, norm, len, qm, qr, qy } = CharRig.clay;
  const V = HallView.turned, ID = [0, 0, 0, 1], RECT = 0.01;                             // RECT: depth of the picture per unit
  const rand = (a, b = 0) => { const h = sin(a * 127.1 + b * 311.7) * 43758.5453; return h - floor(h); };
  const range = (n, f) => Array.from({ length: n }, (_, i) => f(i));

  const KIND = { iron: 0, brass: 1, wood: 2, brick: 3, stone: 4, plate: 5, paint: 6, hazard: 7, cloth: 8, glow: 9, glass: 10, rough: 11, mark: 12, grate: 13, tread: 14, world: 15, daub: 16, snow: 17, grown: 18, obsidian: 19, enamel: 20, tiles: 21, stripes: 22, ice: 23, sand: 24 };
  const M = (kind, c, g, w) => ({ k: KIND[kind], c, g, w });
  const MAT = {
    iron: M('iron', 0x4a4541, 0.42, 0.75), black: M('iron', 0x2b2725, 0.35, 0.5), rust: M('iron', 0x54382a, 0.15, 1.5), steel: M('iron', 0x86807a, 0.6, 0.35),
    brass: M('brass', 0xb98a3e, 0.7, 0.6), copper: M('brass', 0xb2683c, 0.62, 0.7), old: M('brass', 0x7d6a42, 0.4, 1.1),
    timber: M('wood', 0x4a3424, 0.12, 0.9), plank: M('wood', 0x7a5a3c, 0.16, 0.8), oak: M('wood', 0x8a6038, 0.3, 0.7), char: M('wood', 0x2c211a, 0.1, 1),
    brick: M('brick', 0x7d5040, 0.1, 0.9), stone: M('stone', 0x6d665c, 0.18, 0.9), deck: M('plate', 0x5a544e, 0.45, 0.9), grate: M('grate', 0x4a4541, 0.4, 0.8), tread: M('tread', 0x57514b, 0.4, 0.9), earth: M('rough', 0x4a3626, 0.05, 0.6),
    red: M('paint', 0x8f3524, 0.3, 0.9), ochre: M('paint', 0xb27a2a, 0.3, 0.9), teal: M('paint', 0x3c625c, 0.3, 0.9), cream: M('paint', 0xb3a488, 0.25, 0.9), hazard: M('hazard', 0xb98526, 0.25, 1),
    leather: M('cloth', 0x5c3626, 0.35, 0.8), canvas: M('cloth', 0x8a7a5c, 0.05, 0.9), rag: M('cloth', 0x7c3426, 0.05, 1), rope: M('cloth', 0x8d7348, 0.05, 0.7), paper: M('cloth', 0xc9b78e, 0.05, 0.6),
    coal: M('rough', 0x1e1b1c, 0.55, 0.3), ash: M('rough', 0x6a625c, 0.05, 0.3), bone: M('stone', 0xb9ab8c, 0.2, 0.5),
    lamp: M('glow', 0xffb45a, 0, 0), ember: M('glow', 0xff5a1c, 0, 0), dim: M('glow', 0xa0561e, 0, 0), dial: M('glow', 0xd8c090, 0, 0), white: M('mark', 0xc8bda0, 0.1, 1), yellow: M('mark', 0xc08a22, 0.1, 1), hole: M('rough', 0x080606, 0, 0),
    glass: M('glass', 0x6f8a78, 0.9, 0.3), world: M('world', 0x3a6a34, 0.5, 0), gloom: M('rough', 0x4a2f1c, 0, 0),
    daub: M('daub', 0xb98a5c, 0.05, 0.6), snow: M('snow', 0xc4d2e2, 0.3, 0), ice: M('ice', 0x7fa6c4, 0.9, 0), sand: M('sand', 0xb0814c, 0.05, 0), stripes: M('stripes', 0xa8482c, 0.05, 0.5),
    enamel: M('enamel', 0x24262b, 0.55, 0.3), pale: M('enamel', 0xc9ccd0, 0.5, 0.2), tiles: M('tiles', 0x3a3d44, 0.5, 0.3), grown: M('grown', 0x4c3a68, 0.45, 0), obsidian: M('obsidian', 0x15131c, 0.95, 0),
  };
  const tint = (m, c) => ({ ...m, c, of: (m && m.of) || m });

  // ── the kit ─────────────────────────────────────────────────────────────
  // look: what a hall of another make puts in place of these: { swap: a Map from a material to another, lamp: the colour of its lamps }.
  function kit(look = {}) {
    const [RI, UP] = [V.right, V.up], pos = [], nrm = [], col = [], mat = [], loc = [], idx = [], out = { lamps: [], steams: [], spins: [], belts: [], signs: [], flames: [], parts: [] };
    let O = [0, 0, 0], Q = ID, foot = 0, n = 1;
    const wp = p => add(O, Q === ID ? p : qr(Q, p)), wn = v => Q === ID ? v : qr(Q, v);
    // g: which way the grain runs, 0 = x, 1 = y, 2 = z. The surface is worked out in this part's own space.
    let m = MAT.iron, C = [0, 0, 0], g = 0, off = 0;
    const swap = look.swap, use = (mt, grain = 0) => { if (swap) mt = swap.get(mt) || swap.get(mt.of) || mt; m = mt; C = [mt.c >> 16 & 255, mt.c >> 8 & 255, mt.c & 255]; g = grain; off = mt.k === KIND.world ? 0 : (n++ * 7.31) % 61; };
    function v(p, nn, edge = 0) {
      const P = wp(p), N = wn(nn), l = g === 1 ? [p[1], p[0], p[2]] : g === 2 ? [p[2], p[1], p[0]] : p, i = pos.length / 3;
      pos.push(P[0], P[1], P[2]); nrm.push(round(N[0] * 127), round(N[1] * 127), round(N[2] * 127)); col.push(C[0], C[1], C[2], edge * 255); mat.push((m.k & 15) * 16, m.g * 255, min(255, m.w * 127), m.k > 15 ? 255 : 0); loc.push(l[0] + off, l[1], l[2] + off, P[1] - foot); return i;
    }
    const quad = (a, b, c, d) => idx.push(a, b, c, a, c, d), tri = (a, b, c) => idx.push(a, b, c);
    const face = (p, nn, e) => { const q = p.map(a => v(a, nn, e)); quad(q[0], q[1], q[2], q[3]); };

    // A block with worn bevels.
    function block(cx, cy, cz, hx, hy, hz, b) {
      const S = [-1, 1]; b = min(b, hx * 0.7, hy * 0.7, hz * 0.7);
      for (const s of S) {
        const x = s * hx, y = s * hy, z = s * hz, X = hx - b, Y = hy - b, Z = hz - b, P = (a, c, d) => [cx + a, cy + c, cz + d];
        face([P(x, -Y, -Z), P(x, Y, -Z), P(x, Y, Z), P(x, -Y, Z)], [s, 0, 0]); face([P(-X, y, -Z), P(X, y, -Z), P(X, y, Z), P(-X, y, Z)], [0, s, 0]); face([P(-X, -Y, z), P(X, -Y, z), P(X, Y, z), P(-X, Y, z)], [0, 0, s]);
        for (const t of S) {
          const r = Math.SQRT1_2; face([P(x, t * Y, -Z), P(x, t * Y, Z), P(s * X, t * hy, Z), P(s * X, t * hy, -Z)], [s * r, t * r, 0], 1); face([P(x, -Y, t * Z), P(x, Y, t * Z), P(s * X, Y, t * hz), P(s * X, -Y, t * hz)], [s * r, 0, t * r], 1); face([P(-X, y, t * Z), P(X, y, t * Z), P(X, s * Y, t * hz), P(-X, s * Y, t * hz)], [0, s * r, t * r], 1);
          for (const u of S) { const c = 0.577, q = [P(x, t * Y, u * Z), P(s * X, t * hy, u * Z), P(s * X, t * Y, u * hz)].map(a => v(a, [s * c, t * c, u * c], 1)); tri(...q); }
        }
      }
    }
    const longest = (w, h, d) => h > w && h > d ? 1 : d > w ? 2 : 0;
    function box(x, y, z, w, h, d, mt, o = {}) {
      use(mt, o.grain === undefined ? mt.k === 3 || mt.k === 5 || mt.k === 4 ? 0 : longest(w, h, d) : o.grain);
      const f = () => block(0, 0, 0, w / 2, h / 2, d / 2, o.b === undefined ? 0.012 : o.b); put([x, y + h / 2, z - d / 2], o.q || ID, f);
    }
    // Turned on an axis: pts [[along, radius], ...], up the outside and, for a hollow, down the inside. Rims stay hard.
    function lathe(p, pts, mt, o = {}) {
      use(mt, 1); const seg = o.seg || max(14, min(40, ceil(max(...pts.map(q => q[1])) * 70))), a0 = o.a0 || 0, a1 = o.a1 === undefined ? TAU : o.a1;
      put(p, o.q || ID, () => {
        for (let i = 0; i + 1 < pts.length; i++) {
          const [y0, r0] = pts[i], [y1, r1] = pts[i + 1], L = hypot(y1 - y0, r1 - r0); if (L < 1e-5) continue; const ny = (r0 - r1) / L, nr = (y1 - y0) / L, e = o.edge && L < 0.03 ? 1 : 0, A = [], B = [];
          for (let j = 0; j <= seg; j++) { const a = lerp(a0, a1, j / seg), c = cos(a), d = sin(a), nn = [c * nr, ny, d * nr]; A.push(v([c * r0, y0, d * r0], nn, e)); B.push(v([c * r1, y1, d * r1], nn, e)); }
          for (let j = 0; j < seg; j++) quad(A[j], B[j], B[j + 1], A[j + 1]);
        }
      });
    }
    const can = (x, y, z, r, h, mt, o = {}) => { const b = min(0.012, r * 0.3, h * 0.3); lathe([x, y, z], [[0, 0], [0, r - b], [b, r], [h - b, r], [h, r - b], [h, 0]], mt, { edge: 1, ...o }); };
    const ball = (x, y, z, r, mt, o = {}) => { const [a, b, c] = Array.isArray(r) ? r : [r, r, r]; use(mt); const U = o.seg || max(8, min(24, ceil(max(a, b, c) * 90))), V = ceil(U / 2); put([x, y, z], o.q || ID, () => { const g0 = []; for (let i = 0; i <= V; i++) for (let j = 0; j <= U; j++) { const t = i / V * PI, f = j / U * TAU, d = [sin(t) * cos(f), cos(t), sin(t) * sin(f)]; g0.push(v([d[0] * a, d[1] * b, d[2] * c], norm([d[0] / a, d[1] / b, d[2] / c]))); } for (let i = 0; i < V; i++) for (let j = 0; j < U; j++) { const q = i * (U + 1) + j; quad(g0[q], g0[q + 1], g0[q + U + 2], g0[q + U + 1]); } }); };
    // A pipe through pts, bent at the corners. joint: a flange there and at the ends.
    function pipe(pts, r, mt, o = {}) {
      const bend = r * (o.bend || 2.4), line = [pts[0]];
      for (let i = 1; i + 1 < pts.length; i++) { const p = pts[i], a = sub(pts[i - 1], p), b = sub(pts[i + 1], p), t = min(bend, len(a) * 0.45, len(b) * 0.45), A = add(p, mul(norm(a), t)), B = add(p, mul(norm(b), t)); for (let j = 0; j <= 4; j++) { const u = j / 4; line.push(add(add(mul(A, (1 - u) * (1 - u)), mul(p, 2 * u * (1 - u))), mul(B, u * u))); } }
      line.push(pts[pts.length - 1]); use(mt, 0); const seg = o.seg || max(6, min(20, ceil(r * 130))), rows = []; let ref = null, along = 0;
      for (let i = 0; i < line.length; i++) {
        const d = norm(sub(line[min(i + 1, line.length - 1)], line[max(i - 1, 0)])); ref = norm(ref ? sub(ref, mul(d, dot(ref, d))) : cross(d, abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])); const s = cross(d, ref); if (i) along += len(sub(line[i], line[i - 1]));
        rows.push(range(seg + 1, j => { const a = j / seg * TAU, e = add(mul(ref, cos(a)), mul(s, sin(a))); const at = v(add(line[i], mul(e, r)), e), q = at * 4; loc[q] = along + off; loc[q + 1] = cos(a) * r; loc[q + 2] = sin(a) * r + off; return at; }));
      }
      for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j < seg; j++) quad(rows[i][j], rows[i + 1][j], rows[i + 1][j + 1], rows[i][j + 1]);
      if (o.joint) for (const [p, q] of pts.flatMap((p, i) => [i && [p, pts[i - 1]], i < pts.length - 1 && [p, pts[i + 1]]]).filter(Boolean)) { const d = norm(sub(q, p)), l = len(sub(q, p)), at = add(p, mul(d, p === pts[0] || p === pts[pts.length - 1] ? 0.03 : min(bend, l * 0.45) + 0.02)); lathe(at, [[-0.02, 0], [-0.02, r * 1.45], [0.02, r * 1.45], [0.02, 0]], o.joint === 1 ? mt : o.joint, { q: turn(d), seg: seg + 2, edge: 1 }); }
    }
    const turn = d => { const c = cross([0, 1, 0], d), w = 1 + d[1]; if (w < 1e-4) return [1, 0, 0, 0]; const l = hypot(...c, w); return [c[0] / l, c[1] / l, c[2] / l, w / l]; };   // y axis to d
    const rod = (a, b, r, mt, o = {}) => { const d = sub(b, a), l = len(d); lathe(a, [[0, 0], [0, r], [l, r * (o.taper || 1)], [l, 0]], mt, { q: turn(norm(d)), seg: o.seg || max(6, ceil(r * 90)) }); };
    const ring = (p, R, r, mt, o = {}) => { use(mt); const U = o.seg || max(12, ceil(R * 50)), V = o.sides || 6; put(p, o.q || ID, () => { const g0 = []; for (let i = 0; i <= U; i++) for (let j = 0; j <= V; j++) { const a = i / U * TAU * (o.part || 1), b = j / V * TAU, e = [cos(a), sin(a), 0]; g0.push(v([e[0] * (R + r * cos(b)), e[1] * (R + r * cos(b)) * (o.oval || 1), r * sin(b)], [e[0] * cos(b), e[1] * cos(b), sin(b)])); } for (let i = 0; i < U; i++) for (let j = 0; j < V; j++) { const q = i * (V + 1) + j; quad(g0[q], g0[q + 1], g0[q + V + 2], g0[q + V + 1]); } }); };
    const rivet = (p, d, r, mt) => { use(mt); put(p, turn(d), () => { const S = 6, A = range(S, j => v([cos(j / S * TAU) * r, 0, sin(j / S * TAU) * r], norm([cos(j / S * TAU), 0.35, sin(j / S * TAU)]), 0.4)), B = range(S, j => v([cos(j / S * TAU) * r * 0.6, r * 0.55, sin(j / S * TAU) * r * 0.6], norm([cos(j / S * TAU) * 0.5, 1, sin(j / S * TAU) * 0.5]), 1)), t = v([0, r * 0.7, 0], [0, 1, 0], 1); for (let j = 0; j < S; j++) { const h = (j + 1) % S; quad(A[j], A[h], B[h], B[j]); tri(B[j], B[h], t); } }); };
    const rivets = (a, b, count, d, r = 0.018, mt = MAT.iron) => { for (let i = 0; i < count; i++) rivet(add(a, mul(sub(b, a), count < 2 ? 0.5 : i / (count - 1))), d, r, mt); };
    // Links from a to b, sagging.
    function chain(a, b, r = 0.035, mt = MAT.black, sag = 0) { const L = hypot(len(sub(b, a)), sag * 1.6), c = max(2, round(L / (r * 2.3))); for (let i = 0; i < c; i++) { const f = t => { const p = add(a, mul(sub(b, a), t)); p[1] -= sag * 4 * t * (1 - t); return p; }, p = f((i + 0.5) / c), d = norm(sub(f((i + 1) / c), f(i / c))); ring(p, r, r * 0.3, mt, { q: qm(turn(d), qy(i % 2 ? PI / 2 : 0)), oval: 1.45, seg: 10, sides: 4 }); } }
    // A toothed wheel facing the viewer.
    function gear(p, R, teeth, w, mt, o = {}) {
      const h = o.tooth || R * 0.13, r0 = R - h, rim = r0 - (o.rim || R * 0.17), hub = R * 0.2; put(p, o.q || ID, () => {
        use(mt, 0); const N = teeth * 4, prof = range(N, i => { const a = i / N * TAU, q = i % 4; return [a - (q === 0 ? 0.0 : 0) + (q === 1 ? 0.25 : q === 2 ? -0.25 : 0) * TAU / N, q === 1 || q === 2 ? R : r0]; });
        for (const s of [1, -1]) { const A = [], B = []; for (const [a, r] of prof) { A.push(v([cos(a) * r, sin(a) * r, s * w / 2], [0, 0, s], 0.25)); B.push(v([cos(a) * rim, sin(a) * rim, s * w / 2], [0, 0, s])); } for (let i = 0; i < N; i++) { const j = (i + 1) % N; quad(A[i], A[j], B[j], B[i]); } }
        for (let i = 0; i < N; i++) { const j = (i + 1) % N, P = [prof[i], prof[j]].map(([a, r]) => [cos(a) * r, sin(a) * r]), d = norm(cross([P[1][0] - P[0][0], P[1][1] - P[0][1], 0], [0, 0, 1])); face([[...P[0], -w / 2], [...P[1], -w / 2], [...P[1], w / 2], [...P[0], w / 2]], d, 0.8); const e = [prof[i], prof[j]].map(([a]) => [cos(a) * rim, sin(a) * rim]); face([[...e[0], -w / 2], [...e[1], -w / 2], [...e[1], w / 2], [...e[0], w / 2]], norm([-e[0][0], -e[0][1], 0]), 0.3); }
      });
      const S = o.spokes || 5; for (let i = 0; i < S; i++) { const a = i / S * TAU, q = qm(o.q || ID, [0, 0, sin(a / 2), cos(a / 2)]); put(p, q, () => { use(mt); block((rim + hub) / 2, 0, 0, (rim - hub) / 2 + 0.03, R * 0.055, w * 0.32, 0.008); }); }
      put(p, o.q || ID, () => { lathe([0, 0, -w * 0.7], [[0, 0], [0, hub], [w * 1.4, hub], [w * 1.4, hub * 0.5], [w * 1.7, hub * 0.45], [w * 1.7, 0]], o.hub || MAT.steel, { q: turn([0, 0, 1]), edge: 1 }); });
    }
    // A cloth or a bent plate: f(u, v) gives the point, u and v from 0 to 1.
    function sheet(nu, nv, f, mt, o = {}) { use(mt); const P = range((nu + 1) * (nv + 1), i => f((i % (nu + 1)) / nu, floor(i / (nu + 1)) / nv)), e = 1e-3; const ids = P.map((p, i) => { const u = (i % (nu + 1)) / nu, w = floor(i / (nu + 1)) / nv, a = sub(f(min(1, u + e), w), f(max(0, u - e), w)), b = sub(f(u, min(1, w + e)), f(u, max(0, w - e))); let nn = norm(cross(a, b)); if (dot(nn, o.up || [0, 0.5, 1]) < 0) nn = mul(nn, -1); return v(p, nn); }); for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const q = j * (nu + 1) + i; quad(ids[q], ids[q + 1], ids[q + nu + 2], ids[q + nu + 1]); } }
    const flat = (p4, nn, mt) => { use(mt); face(p4, nn); };
    // What a kit of bldg_rig.js holds, set down here. A room of such parts is drawn in clay, see `sun` below.
    function* laying(q) {
      const b = pos.length / 3, [x, y, z] = [q.pos, q.nrm, q.loc]; for (let i = 0; i < x.length; i += 3) {
        const P = wp([x[i], x[i + 1], x[i + 2]]), N = wn([y[i], y[i + 1], y[i + 2]]); pos.push(P[0], P[1], P[2]); nrm.push(round(N[0] * 127), round(N[1] * 127), round(N[2] * 127)); loc.push(z[i], z[i + 1], z[i + 2], P[1] - foot); if (i % 4500 === 4497) yield;
      }
      for (const [to, l, add] of [[col, q.col, 0], [mat, q.mat, 0], [idx, q.idx, b]]) for (let i = 0; i < l.length; i++) { to.push(add + l[i]); if (i % 12000 === 11999) yield; }
    }
    const atOnce = j => { for (;;) { const r = j.next(); if (r.done) return r.value; } };
    // What moves or shines is only noted here, in the room's space.
    const spot = p => wp(p);
    function put(p, q, f) { const o0 = O, q0 = Q; O = wp(p); Q = q === ID ? Q : Q === ID ? q : qm(Q, q); f(); O = o0; Q = q0; }
    // The same for what is built with pauses: between them the place is as before.
    function* within(p, q, job) { const at = wp(p), to = q === ID ? Q : Q === ID ? q : qm(Q, q); for (;;) { const o0 = O, q0 = Q; O = at; Q = to; const r = job.next(); O = o0; Q = q0; if (r.done) return r.value; yield; } }
    const api = {
      put, within, box, lathe, can, ball, pipe, rod, ring, rivet, rivets, chain, gear, sheet, flat, laying, turn, out, spot,
      foot: y => { foot = y; }, at: () => idx.length, use, v, face, tri,
      lamp: (p, o) => out.lamps.push({ p: spot(p), r: 4, c: [1, 0.62, 0.3], k: 3, halo: 1, ...o, ...(look.lamp && !(o && o.own) && { c: look.lamp }) }),
      steam: (p, o) => out.steams.push({ p: spot(p), rate: 0.35, n: 5, size: 0.5, rise: 1.3, drift: 0.1, a: 0.3, ...o }),
      flame: (p, r) => out.flames.push({ p: spot(p), r }),
      sign: (p, text, o) => out.signs.push({ p: spot(p), r: wn([1, 0, 0]), u: wn([0, 1, 0]), text, at: idx.length, size: 0.16, c: '#d9c7a0', ...o }),
      belt: (a, b, o) => out.belts.push({ a: spot(a), b: spot(b), ...o }),
      // A wheel that turns: its place, and the triangles that are drawn apart from the room.
      spin: (p, o, f) => { const from = idx.length; put(p, ID, f); out.spins.push({ p: spot(p), r: wn([1, 0, 0]), u: wn([0, 1, 0]), from, to: idx.length, speed: 0.5, ...o }); },
      // What follows belongs to this part of the piece: where one can stand between its parts, each is sorted by itself.
      part: name => out.parts.push({ name, at: idx.length }),
      done: () => atOnce(api.packing()), *packing() { const out = {}; for (const [k, A, l] of [['pos', Float32Array, pos], ['nrm', Int8Array, nrm], ['col', Uint8Array, col], ['mat', Uint8Array, mat], ['loc', Float32Array, loc], ['idx', Uint32Array, idx]]) { const q = out[k] = new A(l.length); for (let i = 0; i < l.length; i++) { q[i] = l[i]; if (i % 150000 === 149999) yield; } yield; } return out; },   // the parts as arrays, at once or a little at a time
      size: () => pos.length / 3, bounds(from, to) { const b = [99, 99, 99, -99, -99, -99]; for (let i = from; i < to; i++) { const q = idx[i] * 3; for (let a = 0; a < 3; a++) { b[a] = min(b[a], pos[q + a]); b[a + 3] = max(b[a + 3], pos[q + a]); } } return b; },
      // The ground a part of the room stands on: [x, z, x, z] of what is lower than y, or of all of it.
      footing(ranges, y) { const b = [99, 99, -99, -99], far = [99, 99, -99, -99], grow = (c, x, z) => { if (x < c[0]) c[0] = x; if (z < c[1]) c[1] = z; if (x > c[2]) c[2] = x; if (z > c[3]) c[3] = z; }; for (const [from, to] of ranges) for (let i = from; i < to; i++) { const q = idx[i] * 3; grow(far, pos[q], pos[q + 2]); if (pos[q + 1] < y) grow(b, pos[q], pos[q + 2]); } return b[0] < 99 ? b : far; },
      frame(from, to) { let x0 = 99, y0 = 99, x1 = -99, y1 = -99; for (let i = from; i < to; i++) { const q = idx[i] * 3, x = pos[q] * RI[0] + pos[q + 2] * RI[2], y = pos[q] * UP[0] + pos[q + 1] * UP[1] + pos[q + 2] * UP[2]; x0 = min(x0, x); x1 = max(x1, x); y0 = min(y0, y); y1 = max(y1, y); } return [x0 - 0.02, y0 - 0.02, x1 - x0 + 0.04, y1 - y0 + 0.04]; },   // where it is on the picture: left, bottom, width, height in units
    };
    return api;
  }

  // ── light ───────────────────────────────────────────────────────────────
  const MAXL = 16, CELL = 256, COLS = 12, ROWS = 8, NEAR = 0.06, FAR = 14, STAINS = 24;
  const NOISE = `
    float h3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
    float h2(vec2 p) { return h3(vec3(p, 1.7)); }
    float vn(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y), mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
    float fb(vec3 p) { return vn(p) * 0.5 + vn(p * 2.1 + 3.1) * 0.27 + vn(p * 4.3 + 7.7) * 0.15 + vn(p * 9.1 + 1.3) * 0.08; }`;
  const vec = a => 'vec3(' + a.map(v => v.toFixed(6)).join(', ') + ')', CAMERA = `const vec3 RIGHT = ${vec(V.right)}, UP = ${vec(V.up)}, EYE = ${vec(V.eye)};`;
  const VERT = `${CAMERA}
    attribute vec4 aCol; attribute vec4 aMat; attribute vec4 aLoc; uniform vec4 uRect;
    varying vec3 vN; varying vec3 vP; varying vec4 vL; varying vec4 vC; flat varying vec4 vM;
    void main() { vN = normal; vP = position; vL = aLoc; vC = aCol; vM = aMat;
      gl_Position = vec4((dot(position, RIGHT) - uRect.x) / uRect.z * 2.0 - 1.0, (dot(position, UP) - uRect.y) / uRect.w * 2.0 - 1.0, -dot(position, EYE) * ${(2 * RECT).toFixed(4)}, 1.0); }`;
  const DEEP = `
    uniform vec3 uFrom; uniform int uFace;
    void main() { vec3 d = position - uFrom; float m = uFace == 0 ? d.x : uFace == 1 ? -d.x : uFace == 2 ? d.y : uFace == 3 ? -d.y : uFace == 4 ? d.z : -d.z; vec2 q = uFace < 2 ? d.zy : uFace < 4 ? d.xz : d.xy;
      gl_Position = vec4(q, (${(FAR + NEAR).toFixed(3)} * m - ${(2 * FAR * NEAR).toFixed(4)}) / ${(FAR - NEAR).toFixed(3)}, m); }`;
  // The ground of a hall. SUN: the one light that comes from the same side everywhere, through the open roof: it
  // throws what stands there on the floor, not the walls. uTop: how high things stand, seen from above, for the dirt and the
  // dark that gather round them; uWay: the trodden ways, from (x, z) to (x, z), and uWide, how wide.
  // DAYLOOK: what a hall's light is made of unless it brings its own: sun: the colour of that one light; soil: what is trodden in; dirt: what gathers;
  // haze: what lies far below; cast: the tone of the whole; bounce: what the floor throws back; vein: what glows in grown walls; grime: how much of the years shows, 0 to 1.
  const SUN = norm([-0.62, 1, 0.2]), SUNC = [1.0, 0.86, 0.66], DAYLOOK = { sun: SUNC, soil: [0.078, 0.052, 0.033], dirt: [0.020, 0.014, 0.010], haze: [0.045, 0.034, 0.030], cast: [1.06, 1.0, 0.9], bounce: [1.25, 1.0, 0.78], vein: [0.1, 0.6, 0.5], grime: 1 }, BOX = 11, TOP = 1.1, WAYS = 12;
  const across = sun => { const a = norm(cross([0, 1, 0], sun)); return [sun, a, cross(sun, a)]; }, FIXED = 'const vec3 ' + across(SUN).map((v, i) => ['SUN', 'S1', 'S2'][i] + ' = ' + vec(v)).join(', ') + ';', OWN = 'uniform vec3 SUN; uniform vec3 S1; uniform vec3 S2;';
  const GROUND = sun => `
    ${sun} uniform vec3 uSunC, uSoil, uDirt, uHaze, uCast, uBounce, uVein; uniform float uGrime;
    uniform float uSun; uniform sampler2DShadow uDay; uniform sampler2D uTop; uniform vec3 uMid; uniform vec4 uPlot; uniform int uWays; uniform vec4 uWay[${WAYS}]; uniform float uWide[${WAYS}];
    float daylight(vec3 p, float rot) { vec3 q = p - uMid; vec3 s = vec3(dot(q, S1), dot(q, S2), -dot(q, SUN)) / ${BOX.toFixed(1)} * 0.5 + 0.5; if (any(lessThan(s, vec3(0.0))) || any(greaterThan(s, vec3(1.0)))) return 1.0;
      float l = 0.0; for (int k = 0; k < 9; k++) { float t = rot + float(k) * 2.4, r = 0.0006 + float(k) * 0.00026; l += texture(uDay, vec3(s.xy + vec2(cos(t), sin(t)) * r, s.z - 0.0008)); } return l / 9.0; }
    float crowd(vec3 p, float r, float rot) { float o = 0.0; for (int k = 0; k < 14; k++) { float t = rot + float(k) * 2.4, q = r * sqrt((float(k) + 0.5) / 14.0); vec2 u = (p.xz + vec2(cos(t), sin(t)) * q - uPlot.xy) / uPlot.zw; o += step(p.y + 0.09, ${TOP.toFixed(2)} - texture2D(uTop, u).r * ${(TOP * 2).toFixed(2)}); } return o / 14.0; }
    void trodden(inout vec3 a, inout float h, inout float gl, inout float metal, float f1, float f2, float f3) {
      vec3 soil = uSoil; float way = 0.0, wob = (fb(vec3(vP.xz * 1.3, 31.0)) - 0.5) * 0.9 + (f2 - 0.5) * 0.35;
      for (int i = 0; i < uWays; i++) { vec2 p = vP.xz - uWay[i].xy, d = uWay[i].zw - uWay[i].xy; float t = clamp(dot(p, d) / dot(d, d), 0.0, 1.0); way = max(way, 1.0 - (length(p - d * t) / uWide[i] + wob)); }
      float rot = h2(gl_FragCoord.xy * 0.71) * 6.283, tight = crowd(vP, 0.16, rot), wide = crowd(vP, 0.55, rot + 1.0), w = smoothstep(0.0, 0.62, way), old = smoothstep(0.50, 0.66, fb(vec3(vP.xz * 0.45, 77.0)));
      float dust = clamp(max(w * 0.80, old * 0.42) * (0.55 + 0.75 * f1), 0.0, 1.0) * uGrime; a = mix(a, soil * (0.55 + 1.1 * f2) * (0.85 + 0.35 * f3), dust); h = mix(h, f2 * 1.1 + f3 * 0.7, dust * 0.8); gl = mix(gl, 0.05, dust); metal *= 1.0 - dust;
      a = mix(a, vec3(0.022, 0.015, 0.010), clamp(smoothstep(0.02, 0.55, wide) * (0.45 + 0.6 * f1), 0.0, 0.85) * (0.3 + 0.7 * uGrime)); a *= 1.0 - 0.72 * smoothstep(0.0, 0.7, tight);
    }`;
  const DAY = sun => `${sun} uniform vec3 uMid; void main() { vec3 q = position - uMid; gl_Position = vec4(dot(q, S1) / ${BOX.toFixed(1)}, dot(q, S2) / ${BOX.toFixed(1)}, -dot(q, SUN) / ${BOX.toFixed(1)}, 1.0); }`;
  const ABOVE = `uniform vec4 uPlot; varying float vY; void main() { vY = position.y; gl_Position = vec4((position.x - uPlot.x) / uPlot.z * 2.0 - 1.0, (position.z - uPlot.y) / uPlot.w * 2.0 - 1.0, -position.y / ${TOP.toFixed(2)}, 1.0); }`;
  const LIGHTS = sun => `${CAMERA}
    precision highp sampler2DShadow;
    varying vec3 vN; varying vec3 vP; varying vec4 vL; varying vec4 vC; flat varying vec4 vM;
    uniform sampler2DShadow uShadow; uniform sampler2D uDepth; uniform vec4 uView;
    uniform int uN; uniform vec4 uLP[${MAXL}]; uniform vec4 uLC[${MAXL}]; uniform int uStN; uniform vec4 uSt[${STAINS}]; uniform vec3 uAmb; uniform float uAO, uLift, uCut;
    ${NOISE}${GROUND(sun)}
    float shade(int i, vec3 p, float rot) {
      vec3 d = p - uLP[i].xyz, a = abs(d); float m; float f; vec2 q;
      if (a.x >= a.y && a.x >= a.z) { m = a.x; f = d.x > 0.0 ? 0.0 : 1.0; q = d.zy; } else if (a.y >= a.z) { m = a.y; f = d.y > 0.0 ? 2.0 : 3.0; q = d.xz; } else { m = a.z; f = d.z > 0.0 ? 4.0 : 5.0; q = d.xy; }
      float cell = float(int(uLC[i].w + 0.5) * 6) + f, z = (${(FAR + NEAR).toFixed(3)} - ${(2 * FAR * NEAR).toFixed(4)} / m) / ${(FAR - NEAR).toFixed(3)} * 0.5 + 0.5; vec2 o = vec2(mod(cell, ${COLS}.0), floor(cell / ${COLS}.0)); float s = 0.0;
      for (int k = 0; k < 6; k++) { float t = rot + float(k) * 2.4, r = 0.35 + float(k) * 0.42; vec2 u = clamp((q / m * 0.5 + 0.5) + vec2(cos(t), sin(t)) * r / ${CELL}.0, 0.004, 0.996); s += texture(uShadow, vec3((o + u) / vec2(${COLS}.0, ${ROWS}.0), z)); }
      return s / 6.0;
    }
    float hollow(vec3 p, vec3 n, float r0) {
      float occ = 0.0; for (int i = 0; i < 14; i++) { float a = float(i) * 2.39996 + r0 * 6.283, z = 1.0 - (float(i) + 0.5) / 7.0; vec3 d = vec3(sqrt(1.0 - z * z) * vec2(cos(a), sin(a)), z); if (dot(d, n) < 0.0) d = -d;
        vec3 q = p + n * 0.02 + d * (0.05 + 0.5 * fract(float(i) * 0.618 + r0)); vec2 u = (vec2(dot(q, RIGHT), dot(q, UP)) - uView.xy) / uView.zw; float e = 0.5 - dot(q, EYE) * ${RECT.toFixed(4)} - texture2D(uDepth, u).r; occ += step(0.0002, e) * smoothstep(0.012, 0.004, e); }
      return 1.0 - occ / 14.0;
    }`;
  const CUT = 'if (uCut > 0.5) { vec2 s = (vec2(dot(vP, RIGHT), dot(vP, UP)) - uView.xy) / uView.zw; if (texture2D(uDepth, s).r < gl_FragCoord.z - 0.0009) discard; }';
  const FRAG = `${LIGHTS(FIXED)}
    vec2 wallUV(vec3 n, vec3 q) { vec3 a = abs(n); return a.y > a.x && a.y > a.z ? q.xz : a.x > a.z ? q.zy : q.xy; }
    void main() {
      ${CUT}
      vec3 n = normalize(vN), q = vL.xyz, c = pow(vC.rgb, vec3(2.2)); int kind = int(vM.x * 255.0 / 16.0 + 0.5) + (vM.w > 0.5 ? 16 : 0); float E = vC.a, gl = vM.y, w = vM.z * 2.0, foot = vL.w;
      float f1 = fb(q * 2.3), f2 = fb(q * 7.0 + 11.0), f3 = vn(q * 38.0), drip = vn(vec3(vP.x * 13.0, vP.y * 1.2, vP.z * 13.0)), h = 0.0, metal = 0.0; vec3 a = c, em = vec3(0.0);
      vec3 rustA = vec3(0.105, 0.032, 0.011), rustB = vec3(0.23, 0.088, 0.024), dirt = uDirt; bool ground = n.y > 0.7 && foot < 0.06;
      if (kind == 0) {
        float r = smoothstep(0.50, 0.70, f1 * 0.55 + f2 * 0.35 + drip * 0.14 + (w - 0.75) * 0.2); a = c * (0.6 + 0.75 * f2); a = mix(a, mix(rustA, rustB, f3), r * min(1.0, 0.35 + w * 0.55)); h = f3 * 0.3 + r * f2; gl = mix(gl, 0.1, r); metal = 1.0 - r;
        a = mix(a, vec3(0.36, 0.33, 0.30), E * smoothstep(0.38, 0.62, f2) * 0.75 * (1.0 - r * 0.6));
      } else if (kind == 1) {
        float t = smoothstep(0.34, 0.68, f1 * 0.5 + f2 * 0.4 + drip * 0.12 + (w - 0.6) * 0.2), v = smoothstep(0.60, 0.74, f2 * 0.8 + drip * 0.2) * min(w, 1.0); a = mix(c * 1.1, c * vec3(0.24, 0.21, 0.16), t * 0.85); a = mix(a, vec3(0.045, 0.095, 0.068), v * 0.5); a = mix(a, c * 1.9, E * 0.7); gl = mix(gl, 0.25, t); h = f3 * 0.15 + f2 * 0.3; metal = 1.0;
      } else if (kind == 2) {
        float g = vn(vec3(q.x * 1.7, q.y * 21.0, q.z * 21.0)), g2 = vn(vec3(q.x * 1.0, q.y * 62.0, q.z * 62.0)), k = smoothstep(0.76, 0.86, vn(vec3(q.x * 1.1 + 9.0, q.y * 33.0, q.z * 33.0))); a = c * (0.45 + 0.85 * g) * (0.72 + 0.5 * g2) * (0.65 + 0.7 * f1); a *= 1.0 - 0.8 * k; a = mix(a, c * 1.5 + 0.01, E * 0.55 * smoothstep(0.35, 0.65, f2)); h = g * 0.5 + g2 * 0.35 - k * 1.2;
        a = mix(a, dirt, smoothstep(0.52, 0.74, f1) * 0.65 * min(w, 1.0));
      } else if (kind == 3) {
        vec2 u = wallUV(n, vec3(q.x, vP.y, q.z)); float row = floor(u.y / 0.112); vec2 id = vec2(floor(u.x / 0.31 + 0.5 * mod(row, 2.0)), row), f = vec2(fract(u.x / 0.31 + 0.5 * mod(row, 2.0)) * 0.31, fract(u.y / 0.112) * 0.112); float e = min(min(f.x, 0.31 - f.x), min(f.y, 0.112 - f.y)) + (f2 - 0.5) * 0.016, t = h2(id), m = 1.0 - smoothstep(0.006, 0.013, e), gone = step(t, 0.035);
        a = c * (0.42 + 0.85 * h2(id + 7.3)) * (0.6 + 0.8 * f2); a = mix(a, a * vec3(0.32, 0.30, 0.33), step(0.86, t)); a = mix(a, vec3(0.034, 0.029, 0.026), max(m, gone * 0.75)); h = (1.0 - m) * (1.4 + t * 0.6) - gone * 1.6 + f3 * 0.35; gl = 0.08;
        a = mix(a, dirt, smoothstep(0.45, 0.8, fb(vec3((vP.x + vP.z) * 0.6, vP.y * 0.5 + 4.0, 2.0)) + (foot - 1.4) * 0.10) * 0.75); a = mix(a, vec3(0.09, 0.10, 0.085), smoothstep(0.62, 0.8, drip * 0.55 + f1 * 0.45) * 0.4);
      } else if (kind == 4 || kind == 5) {
        vec2 u = wallUV(n, vP), sz = kind == 4 ? vec2(0.86, 0.92) : vec2(1.37, 1.508), g = u / sz; if (kind == 4) g.x += 0.5 * mod(floor(g.y), 2.0) + 0.2 * h2(vec2(floor(g.y), 3.0)); vec2 id = floor(g), f = fract(g) * sz; float e = min(min(f.x, sz.x - f.x), min(f.y, sz.y - f.y) * 0.6) + (f2 - 0.5) * (kind == 4 ? 0.03 : 0.004), t = h2(id), m = 1.0 - smoothstep(0.008, 0.02, e);
        if (kind == 4) { float k = smoothstep(0.014, 0.0, abs(fb(vec3(u * 1.3, 3.0)) - 0.5)) * step(0.72, t); a = c * (0.42 + 0.75 * t) * (0.5 + 0.9 * f2) * (1.0 - 0.6 * k); a = mix(a, a * vec3(1.2, 0.8, 0.6), step(0.8, fract(t * 7.0))); a = mix(a, dirt, m); h = (1.0 - m) * 1.6 + f2 * 0.8 - k + t * 0.5; }
        else { float worn = smoothstep(0.42, 0.62, fb(vec3(vP.x * 0.55, vP.z * 0.4, 9.0))); vec2 d = u * vec2(9.0, 6.4); float s = mod(floor(d.x) + floor(d.y), 2.0); vec2 l = fract(d) - 0.5; if (s > 0.5) l = l.yx; float tread = smoothstep(0.16, 0.08, abs(l.x)) * smoothstep(0.46, 0.38, abs(l.y)) * (1.0 - worn) * step(0.22, t), rv = smoothstep(0.034, 0.024, length(min(f, sz - f) * vec2(1.0, 0.62) - vec2(0.09, 0.075)));
          float r = smoothstep(0.50, 0.72, f1 * 0.6 + f2 * 0.35 + (1.0 - smoothstep(0.0, 0.22, e)) * 0.16) * uGrime; a = c * (0.55 + 0.5 * t) * (0.6 + 0.7 * f2); a = mix(a, vec3(0.17, 0.155, 0.14), max(tread, rv) * 0.6 * f2); a = mix(a, mix(rustA, rustB, f3) * 0.9, r * 0.8); a = mix(a, dirt * 0.6, m); h = (1.0 - m) * 1.0 + tread * 1.1 + rv * 1.6 + f3 * 0.2; gl = mix(gl + worn * 0.2, 0.1, r); metal = 0.6; }
      } else if (kind == 6 || kind == 7) {
        if (kind == 7) { vec2 u = wallUV(n, q); a = c = mix(vec3(0.012), c, step(0.5, fract((u.x + u.y) * 2.7))); } float k = smoothstep(0.54, 0.575, f1 * 0.42 + f2 * 0.46 + drip * 0.09 + E * 0.17 + (w - 0.9) * 0.1); vec3 under = mix(mix(rustA, rustB, f3), vec3(0.05, 0.045, 0.042), smoothstep(0.4, 0.6, f1)); a = c * (0.55 + 0.65 * f1) * (0.8 + 0.35 * f3); a = mix(a, a * 0.35 + rustA * 0.5, smoothstep(0.55, 0.8, drip * 0.6 + f1 * 0.4) * 0.8); a = mix(a, under, k); h = -k * 1.2 + f3 * 0.25 * k; gl = mix(gl, 0.08, k);
      } else if (kind == 8) {
        float y = 0.5 + 0.5 * sin(q.x * 260.0) * sin(q.y * 260.0 + q.z * 260.0), fold = vn(vec3(q.x * 9.0, q.y * 3.0, q.z * 9.0)); a = c * (0.5 + 0.7 * fold) * (0.85 + 0.25 * y) * (0.55 + 0.8 * f1); a = mix(a, dirt, smoothstep(0.5, 0.72, f2 * 0.5 + f1 * 0.5) * 0.6 * w); h = fold * 1.2 + y * 0.25; a = mix(a, c * 1.3, E * 0.3);
      } else if (kind == 9) { em = c * 1.15 * uLift; a = c * 0.2; }
      else if (kind == 10) { a = c * (0.35 + 0.4 * f1); em = c * 0.16 * uLift; gl = 0.95; h = f1 * 0.3; }
      else if (kind == 11) { a = c * (0.35 + 1.3 * f2); h = f2 * 2.0 + f3; }
      else if (kind == 12) { if (f2 * 0.6 + f1 * 0.4 + f3 * 0.12 > 0.56) discard; a = c * (0.35 + 0.6 * f1); }
      else if (kind == 13) { vec2 u = fract(wallUV(n, vP) * vec2(7.0, 5.0)); float o = smoothstep(0.14, 0.2, min(min(u.x, 1.0 - u.x), min(u.y, 1.0 - u.y))); a = mix(c * (0.5 + 0.8 * f2), vec3(0.003), o * step(0.7, n.y)); h = -o; metal = 1.0; }
      else if (kind == 15) { vec2 g = q.yz / gl * vec2(1.0, -1.0); float zz = 1.0 - dot(g, g); vec3 m = vec3(g, sqrt(max(zz, 0.0))); float day = smoothstep(-0.1, 0.9, dot(m, normalize(vec3(-0.65, 0.5, 0.45)))), land = fb(m * 2.6 + 3.0), cloud = smoothstep(0.52, 0.7, fb(m * vec3(2.0, 5.0, 2.0) + 9.0)); em = mix(mix(c * 0.5, c * vec3(1.5, 1.3, 0.8), smoothstep(0.45, 0.6, land)), vec3(0.5, 0.52, 0.42), cloud * 0.6) * day * 0.9 * uLift + vec3(0.05, 0.12, 0.06) * smoothstep(0.35, 0.0, zz) * day * uLift; a = vec3(0.0); gl = 0.0; }
      else if (kind == 14) { vec2 d = vP.xz * 8.6; float s = mod(floor(d.x) + floor(d.y), 2.0); vec2 l = fract(d) - 0.5; if (s > 0.5) l = l.yx; float worn = smoothstep(0.44, 0.60, fb(vec3(vP.xz * 0.7, 9.0))), tr = smoothstep(0.15, 0.08, abs(l.x)) * smoothstep(0.46, 0.38, abs(l.y)) * step(0.7, n.y) * (1.0 - worn);
        float r = smoothstep(0.50, 0.72, f1 * 0.62 + f2 * 0.38 + E * 0.1) * uGrime; a = c * (0.55 + 0.7 * f2); a = mix(a, vec3(0.17, 0.155, 0.14), max(tr * f2, E * 0.7) * 0.7); a = mix(a, mix(rustA, rustB, f3) * 0.9, r * 0.8); h = tr * 1.1 + f3 * 0.25; gl = mix(gl + worn * 0.2, 0.1, r); metal = 0.6; }
      else if (kind == 16) {                                                       // daub: smoothed by hand, cracked, fallen off in places
        float k = smoothstep(0.012, 0.0, abs(fb(vP * 1.5 + 3.0) - 0.5)) * step(0.45, f1), off = smoothstep(0.63, 0.67, fb(vP * 1.1 + 40.0)); a = c * (0.72 + 0.42 * f1) * (0.86 + 0.24 * f2); a = mix(a, c * vec3(0.52, 0.42, 0.36) * (0.7 + 0.6 * f3), off); a *= 1.0 - 0.55 * k; a = mix(a, a * 0.55, smoothstep(0.58, 0.8, drip * 0.6 + f1 * 0.4) * 0.6); h = f2 * 0.7 - k - off * 1.3 + f1 * 0.8;
      } else if (kind == 17) { a = mix(c, c * vec3(0.62, 0.78, 1.02), smoothstep(0.35, 0.7, f1)); a += vec3(0.5) * step(0.985, h3(floor(vP * 90.0))) * n.y; h = f1 * 2.0 + f2 * 0.5; gl = 0.3; }
      else if (kind == 18) {                                                       // grown: skin over ribs, with veins that carry the light
        float r1 = abs(fb(q * 1.5 + 5.0) - 0.5), r2 = abs(vn(q * 4.2 + 9.0) - 0.5), v = smoothstep(0.018, 0.0, r1) * smoothstep(0.38, 0.6, f1 + 0.05) + 0.35 * smoothstep(0.02, 0.0, r2) * smoothstep(0.52, 0.66, f1); a = c * (0.45 + 0.95 * f1) * (0.75 + 0.45 * f2); a = mix(a, a * vec3(1.35, 0.8, 1.1), smoothstep(0.45, 0.7, f2)); em = uVein * v * 0.55 * uLift; h = f1 * 2.2 - smoothstep(0.05, 0.0, r1) * 0.8; gl = 0.5;
      } else if (kind == 19) {                                                     // black glass: still, deep, split in a few places
        float r1 = abs(fb(vec3(vP.x * 0.42, vP.y * 0.3, vP.z * 0.42) + 13.0) - 0.5), on = smoothstep(0.46, 0.62, vn(vP * 0.55 + 21.0)), v = smoothstep(0.0055, 0.0, r1) * on, soft = smoothstep(0.05, 0.0, r1) * on; a = c * (0.55 + 0.7 * f1) + uVein * soft * 0.02; em = uVein * (v * 0.95 + soft * 0.045) * uLift; h = floor(f1 * 5.0) * 0.12 + E * 0.3; gl = 0.95; a = mix(a, vec3(0.16, 0.15, 0.2), E * 0.5);
      } else if (kind == 20) { float s = smoothstep(0.66, 0.74, f2 * 0.6 + f1 * 0.35 + w * 0.12); a = c * (0.86 + 0.2 * f1); a = mix(a, a * 0.6, s * 0.5); a = mix(a, vec3(0.42, 0.42, 0.44), E * smoothstep(0.42, 0.6, f2) * w); h = f3 * 0.04; gl = mix(gl, 0.25, s); }
      else if (kind == 21) {                                                       // smooth plates of one size, a dark joint between them
        vec2 u = wallUV(n, vP) / vec2(1.36), id = floor(u), f = fract(u) * 1.36; float e = min(min(f.x, 1.36 - f.x), min(f.y, 1.36 - f.y)), t = h2(id), m = 1.0 - smoothstep(0.008, 0.018, e), s = smoothstep(0.60, 0.72, f2 * 0.55 + f1 * 0.45); a = c * (0.80 + 0.28 * t) * (0.88 + 0.2 * f1); a = mix(a, a * 0.62, s * w); a = mix(a, vec3(0.006), m); h = (1.0 - m) * 1.1; gl = mix(gl, 0.25, s);
      } else if (kind == 22) { float y = 0.5 + 0.5 * sin(q.x * 220.0) * sin(q.y * 220.0 + q.z * 220.0), s = smoothstep(0.46, 0.54, abs(fract(q.x * 1.9) - 0.5) * 2.0); a = mix(c, vec3(0.52, 0.42, 0.27), s) * (0.7 + 0.45 * f1) * (0.88 + 0.2 * y); a = mix(a, dirt, smoothstep(0.56, 0.76, f1) * 0.5 * w); h = f1 * 0.8 + y * 0.2; }
      else if (kind == 23) { float k = smoothstep(0.02, 0.0, abs(fb(vP * 0.9 + 7.0) - 0.5)); a = c * (0.35 + 0.8 * f1); a = mix(a, vec3(0.62, 0.74, 0.84), k * 0.7 + smoothstep(0.55, 0.75, f2) * 0.35); em = c * 0.05 * uLift; h = f1 * 1.0 + k * 0.5; gl = 0.85; }
      else if (kind == 24) { float r = sin((vP.x * 0.8 + vP.z * 0.35) * 17.0 + f1 * 9.0) * 0.5 + 0.5; a = c * (0.72 + 0.34 * f1) * (0.88 + 0.16 * r) * (0.92 + 0.16 * f3); h = r * 1.0 * smoothstep(0.35, 0.6, f1) + f3 * 0.3; gl = 0.04; }
      if (kind != 9 && kind != 10 && kind != 15 && kind != 17 && kind != 19) {                                 // what the years left: dirt at the foot, oil on the floor, stains
        a = mix(a, dirt, (1.0 - smoothstep(0.0, 0.45, foot)) * (ground ? 0.0 : 0.62) * (0.45 + 0.7 * f1) * uGrime); float o = 0.0, burn = 0.0, pale = 0.0;
        if (n.y > 0.5) { o = smoothstep(0.55, 0.70, fb(vec3(vP.x * 0.9, vP.z * 0.875, 21.0))) * 0.55 * uGrime; float grime = smoothstep(0.38, 0.66, fb(vec3(vP.x * 0.7, vP.z * 0.735, 5.0)) * 0.75 + f2 * 0.25) * uGrime; a *= 1.0 - 0.62 * grime; a = mix(a, vec3(0.045, 0.026, 0.013), 0.35 * grime * f1 * 1.6); }
        for (int i = 0; i < uStN; i++) { vec4 s = uSt[i]; vec2 d = vec2(vP.x - s.x, vP.z - s.y); float r = length(d) / s.z + (fb(vec3(vP.x * 3.0, vP.z * 3.15, s.x)) - 0.5) * 0.9, k = smoothstep(1.0, 0.72, r); if (n.y < 0.5) k *= 0.5; if (s.w < 0.5) o = max(o, k); else if (s.w < 1.5) burn = max(burn, smoothstep(1.15, 0.1, r)); else pale = max(pale, k); }
        a *= 1.0 - 0.72 * o; if (n.y > 0.5) gl = mix(gl, 0.82, o); h *= 1.0 - 0.6 * o; a = mix(a, vec3(0.006, 0.005, 0.005), burn * 0.85); gl = mix(gl, 0.04, burn); a = mix(a, vec3(0.13, 0.115, 0.10), pale * 0.55 * f2 * 1.6);
        if (n.y > 0.6 && foot < 0.075) trodden(a, h, gl, metal, f1, f2, f3);
      }
      vec3 dx = dFdx(vP), dy = dFdy(vP), r1 = cross(dy, n), r2 = cross(n, dx); float det = dot(dx, r1); vec2 slope = vec2(dFdx(h), dFdy(h)); slope = clamp(slope, -0.16, 0.16); n = normalize(abs(det) * n - sign(det) * (slope.x * r1 + slope.y * r2) * 0.0075);
      vec3 V = EYE; float rot = h2(gl_FragCoord.xy * 0.37) * 6.283, ao = uAO > 0.5 ? hollow(vP, normalize(vN), h2(gl_FragCoord.yx * 0.71)) : 1.0; ao = ao * ao;
      vec3 lit = uAmb * (0.55 + 0.45 * n.y) * ao * mix(vec3(1.0), uBounce, 0.5 - 0.5 * n.y), spec = vec3(0.0); float nv = max(dot(n, V), 0.0), pw = mix(6.0, 90.0, gl * gl);
      for (int i = 0; i < uN; i++) {
        vec3 d = uLP[i].xyz - vP; float R = uLP[i].w, r2 = dot(d, d), x = max(0.0, 1.0 - r2 / (R * R)); if (x <= 0.0) continue; vec3 L = normalize(d); float nl = dot(n, L), k = max((nl + 0.12) / 1.12, 0.0); if (k <= 0.0) continue;
        float s = shade(i, vP + normalize(vN) * 0.035 + L * 0.02, rot); if (s <= 0.0) continue; float att = x * x / (0.28 + r2) * s; vec3 I = uLC[i].rgb * att; lit += I * k * mix(1.0, ao, 0.45); float nh = max(dot(n, normalize(L + V)), 0.0); spec += I * pow(nh, pw) * (0.03 + gl * gl * 1.5) * max(nl, 0.0);
      }
      if (uSun > 0.0) { float nl = dot(n, SUN); if (nl > 0.0) { vec3 I = uSunC * uSun * daylight(vP + normalize(vN) * 0.03, rot); lit += I * nl * mix(1.0, ao, 0.5); spec += I * pow(max(dot(n, normalize(SUN + V)), 0.0), pw) * (0.02 + gl * gl * 0.8) * nl; } }
      vec3 sc = mix(vec3(0.35), a * 5.0 + 0.05, metal), R_ = reflect(-V, n); lit *= mix(1.0, 0.72, metal);
      vec3 o = a * lit + spec * sc * mix(0.4, 1.0, ao) + em; o += metal * gl * a * lit * pow(vn(R_ * 2.6 + 4.0), 3.0) * 5.0; o += pow(1.0 - nv, 4.0) * lit * 0.05;
      o *= 2.3; o = (o * (2.51 * o + 0.03)) / (o * (2.43 * o + 0.59) + 0.14); o = pow(clamp(o, 0.0, 1.0), vec3(0.4545)); float g = dot(o, vec3(0.3, 0.55, 0.15)); o = mix(o, vec3(g) * uCast, 0.16 * uLift); o += (h2(gl_FragCoord.xy) - 0.5) * 0.022 * uLift;
      o = mix(o, uHaze, smoothstep(-0.55, -9.0, vP.y) * 0.62);
      gl_FragColor = vec4(o, 1.0);
    }`;

  // A room in clay (inside_rig.js): the surfaces of the buildings themselves, cut out of their shader, under the lamps and the
  // daylight of the halls. A mesh of BldgRig brings its own materials: gloss, kind, wear, glow.
  const SKIN = (f => { const a = f.indexOf('float big = vn('), b = f.indexOf('vec3 p = vP - uBall.xyz'); if (a < 0 || b < a) throw Error('hall_light: bldg_rig.js draws its surfaces in another way now'); return f.slice(a, b); })(BldgRig.parts.frag);
  const CLAY = `${LIGHTS(OWN)}
    void main() {
      ${CUT}
      vec3 V = EYE, n0 = normalize(vN), dx = dFdx(vP), dy = dFdy(vP); if (dot(n0, cross(dx, dy)) < 0.0) n0 = -n0;
      float kind = floor(vM.y * 255.0 / 16.0 + 0.5), gl = vM.x, wear = vM.z, glow = vM.w, edge = vC.a, b = 0.0, amp = 0.0035; vec3 L = vL.xyz, col = vC.rgb;
      ${SKIN}
      float rot = h2(gl_FragCoord.xy * 0.37) * 6.283, ao = uAO > 0.5 ? hollow(vP, n0, h2(gl_FragCoord.yx * 0.71)) : 1.0, nv = max(dot(n, V), 0.0), fr = pow(1.0 - nv, 3.0), pw = mix(10.0, 95.0, gl);
      if (uAO > 0.5 && n0.y > 0.7 && vL.w < 0.09) ao *= 1.0 - 0.34 * smoothstep(0.0, 0.6, crowd(vP, 0.13, rot)) - 0.26 * smoothstep(0.05, 0.8, crowd(vP, 0.5, rot + 1.0));
      vec3 lit = uAmb * mix(vec3(0.80, 0.68, 0.56), vec3(1.0, 1.02, 1.08), 0.5 + 0.5 * n.y) * ao, shine = vec3(0.0);
      for (int i = 0; i < uN; i++) {
        vec3 d = uLP[i].xyz - vP; float R = uLP[i].w, r2 = dot(d, d), x = max(0.0, 1.0 - r2 / (R * R)); if (x <= 0.0) continue; vec3 l = normalize(d); float k = smoothstep(-0.30, 0.95, dot(n, l)); if (k <= 0.0) continue;
        float s = shade(i, vP + n0 * 0.04 + l * 0.02, rot); if (s <= 0.0) continue; vec3 I = uLC[i].rgb * (x * x / (0.28 + r2) * s); lit += I * k * mix(1.0, ao, 0.5); shine += I * (pow(max(dot(n, normalize(l + V)), 0.0), pw) * mix(0.03, 0.75, gl * gl));
      }
      float nl = dot(n0, SUN); if (uSun > 0.0 && nl > 0.0) lit += uSunC * uSun * daylight(vP + n0 * 0.03, rot) * max(dot(n, SUN), 0.0);
      vec3 c = alb * lit + shine * ao; if (kind == 4.0) c += alb * lit * pow(vn(vec3(reflect(-V, n) * 2.2)), 2.0) * 1.1 * gl; c += fr * (0.05 + 0.10 * smoothstep(-0.1, 0.8, n.y)) * mix(vec3(1.0, 0.95, 0.85), alb * 2.2, 0.55) * ao * uLift;
      c = mix(c, pow(vC.rgb, vec3(2.2)) * 1.6 * uLift, glow); c = c / (1.0 + max(c - 0.72, 0.0) * 0.55);
      gl_FragColor = vec4(pow(clamp(c, 0.0, 1.0), vec3(0.4545)), 1.0);
    }`;

  // The shaders of all halls, made once for each graphics context: making them again for every hall took longer than drawing it.
  const flat = 'void main() { gl_FragColor = vec4(1.0); }', LOW = `varying float vY; void main() { if (vY > ${(TOP - 0.01).toFixed(2)}) discard; gl_FragColor = vec4(1.0); }`; let inks = null;
  function shaders() {
    if (inks && inks.life === CharRig.revived()) return inks; const u = {}; for (const k of ['Shadow', 'Depth', 'View', 'Rect', 'N', 'LP', 'LC', 'StN', 'St', 'Amb', 'AO', 'Lift', 'Cut', 'From', 'Face', 'Sun', 'Day', 'Top', 'Mid', 'Plot', 'Ways', 'Way', 'Wide', 'SunC', 'Soil', 'Dirt', 'Haze', 'Cast', 'Bounce', 'Vein', 'Grime']) u['u' + k] = { value: null }; for (const k of ['SUN', 'S1', 'S2']) u[k] = { value: null };
    const mk = (vertexShader, fragmentShader) => new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms: u, side: THREE.DoubleSide, blending: THREE.NoBlending }); return inks = { life: CharRig.revived(), u, lit: mk(VERT, FRAG), far: mk(VERT, flat), cube: mk(DEEP, flat), day: mk(DAY(FIXED), flat), clay: { lit: mk(VERT, CLAY), day: mk(DAY(OWN), flat) }, above: mk(ABOVE, LOW) };
  }
  // Lights and pictures of one hall. mesh: what a kit's done() returns; solid: how many of its indices throw shadows and are in the way
  // of the light; view: the rectangle of the whole hall on the picture, in units.
  // ground: { plot: [x, z, wide, deep] of the floor, ways: [[x, z, x, z, wide], ...], casters: ranges of the index that stand in the daylight }.
  // sun: where the daylight comes from; with it the room is drawn in clay. look: what differs from DAYLOOK.
  function studio(mesh, solid, lights, stains, view, ground) {
    const r = CharRig.renderer(); if (!r) return null;
    const geo = new THREE.BufferGeometry(), A = (a, n, q) => new THREE.BufferAttribute(a, n, q); geo.setAttribute('position', A(mesh.pos, 3)); geo.setAttribute('normal', A(mesh.nrm, 3, true)); geo.setAttribute('aCol', A(mesh.col, 4, true)); geo.setAttribute('aMat', A(mesh.mat, 4, true)); geo.setAttribute('aLoc', A(mesh.loc, 4)); geo.setIndex(A(mesh.idx, 1)); geo.boundingSphere = { center: new THREE.Vector3() };   // or three.js works it out from every point
    const sheets = [], sheet = (w, h, soft) => { const d = new THREE.DepthTexture(w, h, soft ? THREE.UnsignedShortType : 1014); if (soft) { d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter; } const t = new THREE.WebGLRenderTarget(w, h, { depthTexture: d, format: THREE.RedFormat }); sheets.push(t); return t; };   // 1014: unsigned int, which the bundle does not name
    const VW = 2048, atlas = sheet(COLS * CELL, ROWS * CELL, 1), room = sheet(VW, min(2048, round(VW * view[3] / view[2]))), day = sheet(2048, 2048, 1), above = sheet(1024, 1024), M = shaders(), { u, far, cube } = M, { lit, day: dayInk } = ground.sun ? M.clay : M;
    const [px, pz, pw, pd] = ground.plot, E = 1.2, ways = ground.ways.slice(0, WAYS), wide = new Float32Array(WAYS), way = new Float32Array(WAYS * 4), marks = new Float32Array(STAINS * 4); ways.forEach((q, i) => { way.set(q.slice(0, 4), i * 4); wide[i] = q[4]; }); stains.slice(0, STAINS).forEach((s, i) => marks.set(s, i * 4));
    // What is this hall's own. The shaders are shared, so each draw begins by handing it over: another hall may have been at work in between.
    const own = { uShadow: atlas.depthTexture, uDepth: room.depthTexture, uView: view, uRect: view, uN: 0, uLP: new Float32Array(MAXL * 4), uLC: new Float32Array(MAXL * 4), uStN: min(STAINS, stains.length), uSt: marks, uAmb: [0, 0, 0], uAO: 1, uLift: 1, uCut: 0, uFrom: [0, 0, 0], uFace: 0, uSun: 0, uDay: day.depthTexture, uTop: above.depthTexture, uMid: [px + pw / 2, 0, pz + pd / 2], uPlot: [px - E, pz - E, pw + 2 * E, pd + 2 * E], uWays: ways.length, uWay: way, uWide: wide }, tone = { ...DAYLOOK, ...ground.look }; Object.assign(own, { uSunC: tone.sun, uSoil: tone.soil, uDirt: tone.dirt, uHaze: tone.haze, uCast: tone.cast, uBounce: tone.bounce, uVein: tone.vein, uGrime: tone.grime }); if (ground.sun) [own.SUN, own.S1, own.S2] = across(ground.sun);
    const scene = new THREE.Scene(), body = new THREE.Mesh(geo, lit), cam = new THREE.OrthographicCamera(); body.frustumCulled = false; scene.add(body);
    const draw = (material, ranges) => { body.material = material; for (const k in own) u[k].value = own[k]; material.uniformsNeedUpdate = true; for (const [a, b] of ranges) { geo.setDrawRange(a, b - a); r.render(scene, cam); } };
    // on: the lights that shine now; the last number keeps each with its own shadows
    const shine = (on, keep) => { own.uN = on.length; on.forEach((q, i) => { const l = lights[q], k = l.live ? l.k * keep : l.k; own.uLP.set([...l.p, l.r], i * 4); own.uLC.set([l.c[0] * k, l.c[1] * k, l.c[2] * k, q], i * 4); }); };
    const T = 1024;                                                  // the shared canvas is not made larger than this for us
    return {
      *prepare() {
        r.setRenderTarget(atlas); draw(cube, [[0, 3]]); r.setRenderTarget(null); yield;   // the parts go to the graphics card by themselves
        for (let i = 0; i < lights.length; i++) { own.uFrom = lights[i].p; r.setRenderTarget(atlas); for (let f = 0; f < 6; f++) { const c = i * 6 + f, x = (c % COLS) * CELL, y = floor(c / COLS) * CELL; atlas.viewport.set(x, y, CELL, CELL); atlas.scissor.set(x, y, CELL, CELL); atlas.scissorTest = true; r.setRenderTarget(atlas); r.clear(); own.uFace = f; draw(cube, [[0, solid]]); } r.setRenderTarget(null); yield; }
        own.uRect = view; r.setRenderTarget(room); r.clear(); draw(far, [[0, solid]]); r.setRenderTarget(null); yield;
        for (const [t, m, ranges] of [[day, dayInk, ground.casters], [above, M.above, [[0, solid]]]]) { r.setRenderTarget(t); r.clear(); draw(m, ranges); } r.setRenderTarget(null); yield;
      },
      // ranges of the index, lit by the lights `on`, into a canvas of its own at `scale` px per unit; in pieces, a pause after each.
      // ao: dark hollows; lift: 0 leaves only what the lamps add; cut: without what other parts of the room cover; sun: how bright the daylight is; keep: how much of the lamps that are never still.
      *shoot(ranges, rect, scale, { on, amb = [0, 0, 0], ao = 1, lift = 1, cut = 0, sun = 0, keep = 1 }) {
        const w = max(1, round(rect[2] * scale)), h = max(1, round(rect[3] * scale)), c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'), q = min(1.5, 3 * T / max(w, h, 1)), side = floor(T / q); g.imageSmoothingQuality = 'high';
        for (let y = 0; y < h; y += side) for (let x = 0; x < w; x += side) {
          const tw = min(side, w - x), th = min(side, h - y), W = round(tw * q), H = round(th * q), cv = r.domElement; if (cv.width < W || cv.height < H) r.setSize(max(cv.width, W), max(cv.height, H), false);
          shine(on, keep); Object.assign(own, { uAmb: amb, uAO: ao, uLift: lift, uCut: cut, uSun: sun }); own.uRect = [rect[0] + x / scale, rect[1] + rect[3] - (y + th) / scale, tw / scale, th / scale]; r.setRenderTarget(null); r.setScissorTest(false); r.setViewport(0, 0, W, H); r.clear(); draw(lit, ranges); if (!CharRig.available()) return null;
          g.drawImage(cv, 0, cv.height - H, W, H, x, y, tw, th); yield;
        }
        return c;
      },
      close() { geo.dispose(); for (const t of sheets) { t.dispose(); t.depthTexture.dispose(); } },
    };
  }
  // What the first room of a session would wait for. unroll(): the canvas all pictures are drawn on takes a room's size at once, not in five
  // steps while somebody waits at a door. warm(): the shaders, tried on four points of nothing, one step a call; false: all is ready.
  const unroll = () => { const r = CharRig.renderer(), c = r && r.domElement; if (c && (c.width < 640 || c.height < 1024)) r.setSize(max(c.width, 640), max(c.height, 1024), false); };
  let trial = null; const warm = () => { const life = CharRig.revived(); if (!CharRig.renderer()) return false; if (!trial || trial.life !== life) trial = { life, run: rehearsal(), done: false }; return !trial.done && !(trial.done = trial.run.next().done); };
  function* rehearsal() {
    const k = kit(); k.flat([[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], [0, 1, 0], MAT.iron); const all = [[0, k.at()]], L = studio(k.done(), k.at(), [{ p: [0.5, 1, 0.5], r: 4, c: [1, 1, 1], k: 1 }], [], [0, 0, 1, 1], { sun: SUN, plot: [0, 0, 1, 1], casters: all, ways: [] }); if (!L) return; yield;
    yield* L.prepare(); yield* L.shoot(all, [0, 0, 1, 1], 64, { on: [0], sun: 1 }); L.close();
  }
  return { MAT, KIND, tint, kit, studio, warm, unroll, rand, range, MAXL, SUN, SUNC };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = HallLight;
