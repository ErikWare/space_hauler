// bldg_rig.js — 3D buildings for the walkable worlds, drawn once into cached pictures.
//
// A building is plain data (BldgRig.DEFS): blocks (walls, base, roof, windows, chimney,
// dormers), a door, a sign and props, in the materials of its world (BldgRig.WORLDS).
// build() turns that into one mesh of rounded, slightly wonky, hand-finished pieces.
// The mesh is lit like the characters of char_rig.js (same camera pitch, scale and
// clay shading) plus soft shadows: 16 depth maps across the key light and 48 across
// the sky, read together in one pass. That is slow for a frame and cheap for a picture.
//
// Load it after char_rig.js: it draws with CharRig.renderer(), so the page has one WebGL context.
//
//   if (BldgRig.available()) {                       // false: no DOM, no WebGL2, context lost
//     const p = BldgRig.picture('mira_house_1', 2);  // 2 = canvas px per world px (zoom * dpr); cached
//     p.draw(ctx, x, y);                             // x, y: middle of the footprint's front edge at the door
//     p.drawGlow(ctx, x, y);                         // after the night tint, with 'lighter', globalAlpha = night
//     BldgRig.release();                             // after a batch: frees shaders and shadow maps, keeps pictures
//   }
//
// p.fw, p.fh    solid footprint in 48 px tiles; p.left = tiles of it left of the door tile.
// p.door        {x, y} tile the hero stands on, from the footprint's top left tile.
// p.box         {x, y, w, h} world px around the anchor (shadow included); p.top = roof height.
// p.lights, p.smoke   world px from the anchor: lamps with colour and radius, chimney tops.
// picture() also takes a definition object {id, world, seed, fw, fh, left, draw(kit, world)} made with
// BldgRig.parts (landmark_rig.js does); air: true leaves out the ground and its shadow.
// p.day, p.glow       canvases. The day picture holds its own ground shadow.
// picture(id, scale, view)   from another camera under another sun (land_rig.js): { id, right, up, eye, sun, soft } in the model's own
//               axes. The shadow is then a picture of its own, p.shade, p.drawShade(ctx, x, y), to be laid on the ground; no p.glow.
const BldgRig = (() => {
  'use strict';
  const { sin, cos, tan, abs, min, max, sqrt, hypot, PI, floor, ceil, round, pow, sign } = Math;
  const TAU = PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;
  const TILE = 48, PITCH = 27 * PI / 180, CP = cos(PITCH), SP = sin(PITCH), UNIT = 68 / 0.97;   // as char_rig.js: a 1-unit hero is 68 px
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], norm = a => { const l = hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const hash = (x, y, z) => { let h = (x * 374761393 + y * 668265263 + z * 2147483647) | 0; h = (h ^ h >>> 13) * 1274126177 | 0; return ((h ^ h >>> 16) >>> 0) / 4294967296; };
  const noise = (x, y, z) => { const i = floor(x), j = floor(y), k = floor(z), s = t => t * t * (3 - 2 * t), u = s(x - i), v = s(y - j), w = s(z - k), L = (a, b, c) => lerp(hash(i, b, c), hash(i + 1, b, c), a); return lerp(lerp(L(u, j, k), L(u, j + 1, k), v), lerp(L(u, j, k + 1), L(u, j + 1, k + 1), v), w) * 2 - 1; };
  const hex = h => [h >> 16 & 255, h >> 8 & 255, h & 255], tint = (h, t) => { const c = hex(h).map(v => clamp(round(t > 0 ? lerp(v, 255, t) : v * (1 + t)), 0, 255)); return c[0] << 16 | c[1] << 8 | c[2]; };

  // ── materials: [shader kind, gloss, wear] ───────────────────────────────
  const MAT = { clay: [0, 0.25, 0.3], plaster: [1, 0.08, 0.6], wood: [2, 0.2, 0.6], stone: [3, 0.18, 0.7], metal: [4, 0.72, 0.4], rust: [4, 0.4, 1], snow: [5, 0.3, 0.4], glass: [6, 0.8, 0], glow: [7, 0.2, 0], leaf: [8, 0.35, 0.4], cloth: [9, 0.05, 0.8], thatch: [2, 0.05, 1], ice: [10, 0.95, 0.1] };
  const M = (c, m, o) => Object.assign({ c, m: m || 'clay' }, o);   // a style: colour, material, {j: tone jitter, g: gloss, glow}

  // ── the kit: rounded pieces appended to one mesh ────────────────────────
  function kit(seed) {
    const pos = [], nrm = [], col = [], mat = [], loc = [], idx = [], lights = [], smoke = [];
    let F = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]], s = seed >>> 0;
    const rnd = () => { s = Math.imul(s ^ s >>> 15, 1 | s) + 0x6d2b79f5 >>> 0; let t = s ^ s << 13; t ^= t >>> 17; return ((t ^ t << 5) >>> 0) / 4294967296; }, jit = a => (rnd() - 0.5) * 2 * a, pick = a => a[floor(rnd() * a.length)];
    const vec = (f, v) => add(add(mul(f[1], v[0]), mul(f[2], v[1])), mul(f[3], v[2])), pt = (f, v) => add(f[0], vec(f, v));
    const euler = r => { const [a, b, c] = r, X = [cos(b) * cos(c), cos(a) * sin(c) + sin(a) * sin(b) * cos(c), sin(a) * sin(c) - cos(a) * sin(b) * cos(c)], Y = [-cos(b) * sin(c), cos(a) * cos(c) - sin(a) * sin(b) * sin(c), sin(a) * cos(c) + cos(a) * sin(b) * sin(c)]; return [X, Y, cross(X, Y)]; };
    const frame = (at, rot) => { const o = at || [0, 0, 0], R = rot ? euler(rot) : [[1, 0, 0], [0, 1, 0], [0, 0, 1]]; return [pt(F, o), vec(F, R[0]), vec(F, R[1]), vec(F, R[2])]; };
    const within = (f, fn) => { const old = F; F = [pt(F, f[0]), vec(F, f[1]), vec(F, f[2]), vec(F, f[3])]; fn(); F = old; };
    const at = (p, fn, rot) => { const old = F; F = frame(p, rot); fn(); F = old; };

    // G: {p, n, e (edge wear 0..1), i, uv}. The longest side becomes the grain direction.
    function put(G, sty, o) {
      const f = o && (o.at || o.rot) ? frame(o.at, o.rot) : F, base = pos.length / 3, m = MAT[sty.m], P = G.p, n = P.length / 3, lo = [9, 9, 9], hi = [-9, -9, -9];
      for (let i = 0; i < P.length; i++) { const k = i % 3; if (P[i] < lo[k]) lo[k] = P[i]; if (P[i] > hi[k]) hi[k] = P[i]; }
      const size = [0, 1, 2].map(k => hi[k] - lo[k]), ax = [0, 1, 2].sort((a, b) => size[b] - size[a]), of = [rnd() * 40, rnd() * 40, rnd() * 40];
      const j = 1 + jit(sty.j === undefined ? 0.07 : sty.j), w = jit(0.02), C = typeof sty.c === 'number' ? hex(sty.c) : null, g = sty.g === undefined ? m[1] : sty.g, wear = sty.wear === undefined ? m[2] : sty.wear;
      for (let i = 0; i < n; i++) {
        const v = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], q = pt(f, v), r = norm(vec(f, [G.n[i * 3], G.n[i * 3 + 1], G.n[i * 3 + 2]])), c = C || hex(sty.c(v, G.uv ? G.uv[i * 2] : 0, G.uv ? G.uv[i * 2 + 1] : 0));
        pos.push(q[0], q[1], q[2]); nrm.push(r[0], r[1], r[2]); col.push(clamp(c[0] * (j + w), 0, 255), clamp(c[1] * j, 0, 255), clamp(c[2] * (j - w), 0, 255), 255 * (G.e ? G.e[i] : 0)); mat.push(255 * g, m[0] * 16, 255 * wear, 255 * (sty.glow || 0));
        if (m[0] === 6) loc.push((v[0] - lo[0]) / size[0] * 2 - 1, (v[1] - lo[1]) / size[1] * 2 - 1, of[2]); else loc.push(v[ax[0]] + of[0], v[ax[1]] + of[1], v[ax[2]] + of[2]);
      }
      for (const i of G.i) idx.push(base + i);
    }
    // Box with rounded edges; centre at, size [w, h, d].
    function box(sty, at, [w, h, d], r = 0.02, rot, seg = 1) {
      const H = [w / 2, h / 2, d / 2], G = { p: [], n: [], e: [], i: [] }; r = min(r, H[0] * 0.96, H[1] * 0.96, H[2] * 0.96);
      const L = []; for (let k = 0; k <= seg; k++) L.push([-1, -tan(PI / 4 * (1 - k / seg))]); for (let k = seg; k >= 0; k--) L.push([1, tan(PI / 4 * (1 - k / seg))]); const m = L.length;
      for (let a = 0; a < 3; a++) for (const sg of [-1, 1]) {
        const u = (a + 1) % 3, v = (a + 2) % 3, b = G.p.length / 3;
        for (const lu of L) for (const lv of L) { const q = [0, 0, 0], c = [0, 0, 0]; q[a] = sg; q[u] = lu[1]; q[v] = lv[1]; const nn = norm(q); c[a] = sg * (H[a] - r) + r * nn[a]; c[u] = lu[0] * (H[u] - r) + r * nn[u]; c[v] = lv[0] * (H[v] - r) + r * nn[v]; G.p.push(...c); G.n.push(...nn); G.e.push(max(abs(lu[1]), abs(lv[1]))); }
        for (let i = 0; i < m - 1; i++) for (let j = 0; j < m - 1; j++) { const o = b + i * m + j; G.i.push(o, o + m, o + 1, o + 1, o + m, o + m + 1); }
      }
      put(G, sty, { at, rot });
    }
    // Any surface p = fn(u, v), u and v in 0..1; smooth normals from its own faces.
    function grid(sty, nu, nv, fn, o = {}) {
      const G = { p: [], n: new Array((nu + 1) * (nv + 1) * 3).fill(0), i: [], uv: [], e: o.e ? [] : null }, N = G.n, st = nv + 1;
      for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { G.p.push(...fn(i / nu, j / nv)); G.uv.push(i / nu, j / nv); if (o.e) G.e.push(o.e(i / nu, j / nv)); }
      const P = i => [G.p[i * 3], G.p[i * 3 + 1], G.p[i * 3 + 2]], acc = (i, v) => { N[i * 3] += v[0]; N[i * 3 + 1] += v[1]; N[i * 3 + 2] += v[2]; };
      for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * st + j, b = a + st, q = cross(sub(P(b + 1), P(a)), sub(P(a + 1), P(b))); for (const k of [a, b, a + 1, b + 1]) acc(k, q); G.i.push(a, b, a + 1, a + 1, b, b + 1); }
      const join = (a, b) => { const v = [N[a * 3] + N[b * 3], N[a * 3 + 1] + N[b * 3 + 1], N[a * 3 + 2] + N[b * 3 + 2]]; for (const k of [a, b]) { N[k * 3] = v[0]; N[k * 3 + 1] = v[1]; N[k * 3 + 2] = v[2]; } };
      if (o.wrapV) for (let i = 0; i <= nu; i++) join(i * st, i * st + nv);
      put(G, sty, o);
    }
    // Body of revolution round y; profile [[radius, y], ...] bottom up.
    const lathe = (sty, p, prof, o = {}) => { const n = prof.length - 1; grid(sty, n, o.seg || 14, (u, v) => { const [r, y] = prof[round(u * n)], a = v * TAU + PI / 2; return [r * cos(a), y, r * sin(a) * (o.flat || 1)]; }, { at: p, rot: o.rot, wrapV: 1 }); };
    // Rope, pipe, beam or horn along a smooth path. r: number or fn(t). o: b (thickness ratio), sq (squared section), up, seg, n.
    function tube(sty, pts, r, o = {}) {
      const n = pts.length - 1, sub_ = o.n || (n > 1 ? 4 : 1), R = typeof r === 'function' ? r : () => r, up = o.up || [0, 0, 1], b = o.b || 1, q = o.sq ? 0.4 : 1, K = [];
      const C = t => { const x = clamp(t, 0, 1) * n, i = min(n - 1, floor(x)), f = x - i, a = pts[max(0, i - 1)], p = pts[i], c = pts[i + 1], d = pts[min(n, i + 2)]; if (n === 1) return add(mul(p, 1 - f), mul(c, f)); return [0, 1, 2].map(k => 0.5 * (2 * p[k] + (c[k] - a[k]) * f + (2 * a[k] - 5 * p[k] + 4 * c[k] - d[k]) * f * f + (3 * p[k] - a[k] - 3 * c[k] + d[k]) * f * f * f)); };
      const cap = o.cap === undefined ? (o.sq ? 0.3 : 0.7) : o.cap; K.push([0, 0, -cap], [0, 0.72, -cap * 0.8]); for (let i = 0; i <= n * sub_; i++) K.push([i / (n * sub_), 1, 0]); K.push([1, 0.72, cap * 0.8], [1, 0, cap]);
      const ring = K.map(([t, k, c]) => { const p = C(t), T = norm(sub(C(t + 0.01), C(t - 0.01))), S = norm(cross(T, up)), U = cross(S, T), rr = R(t); return { p: add(p, mul(T, c * rr)), S, U, r: rr * k }; }), nv = o.seg || 8, off = o.sq ? PI / nv : 0;
      grid(sty, ring.length - 1, nv, (u, v) => { const g = ring[round(u * (ring.length - 1))], a = v * TAU + off, x = cos(a), y = sin(a), sx = sign(x) * pow(abs(x), q) * g.r, sy = sign(y) * pow(abs(y), q) * g.r * b; return add(g.p, add(mul(g.S, sx), mul(g.U, sy))); }, { at: o.at, rot: o.rot, wrapV: 1, e: o.sq ? (u, v) => { const a = v * TAU + off; return pow(abs(sin(2 * a)), 2) * 0.8; } : null });
    }
    // Lump: squashed ball. o: q (1 round .. 0.4 boxy), n (bumpiness), f (bump frequency).
    function blob(sty, p, [rx, ry, rz], o = {}) { const q = o.q || 1, amp = o.n || 0, f = o.f || 3, k = rnd() * 50, P = v => sign(v) * pow(abs(v), q); grid(sty, o.u || 7, o.v || 10, (u, v) => { const a = u * PI, b = v * TAU, x = P(sin(a)) * P(cos(b)), y = -P(cos(a)), z = P(sin(a)) * P(sin(b)), d = 1 + amp * noise(x * f + k, y * f, z * f); return [x * rx * d, y * ry * d, z * rz * d]; }, { at: p, rot: o.rot, wrapV: 1 }); }
    // Flat plate facing +z with a rounded rim; pts [[x, y], ...] counter-clockwise, star shaped round its middle.
    function plate(sty, pts, z, d, r = 0.02, o) {
      const n = pts.length, c = pts.reduce((a, p) => [a[0] + p[0] / n, a[1] + p[1] / n], [0, 0]), G = { p: [c[0], c[1], z], n: [0, 0, 1], e: [0], i: [] };
      const N = pts.map((p, i) => { const a = pts[(i + n - 1) % n], b = pts[(i + 1) % n], n1 = norm([p[1] - a[1], a[0] - p[0], 0]), n2 = norm([b[1] - p[1], p[0] - b[0], 0]); return norm(add(n1, n2)); });
      for (const [k, zz, nz, e] of [[r, z, 1, 0], [r * 0.3, z - r * 0.3, 0.7, 1], [0, z - r, 0, 0.4], [0, z - d, 0, 0]]) pts.forEach((p, i) => { G.p.push(p[0] - N[i][0] * k, p[1] - N[i][1] * k, zz); G.n.push(N[i][0] * (1 - nz), N[i][1] * (1 - nz), nz); G.e.push(e); });
      for (let i = 0; i < n; i++) { const j = (i + 1) % n; G.i.push(0, 1 + i, 1 + j); for (let k = 0; k < 3; k++) { const a = 1 + k * n; G.i.push(a + i, a + n + i, a + j, a + j, a + n + i, a + n + j); } }
      put(G, sty, o);
    }
    const light = (p, c, r) => lights.push({ p: pt(F, p), c, r }), vent = p => smoke.push(pt(F, p));
    return { pos, nrm, col, mat, loc, idx, lights, smoke, rnd, jit, pick, within, at, box, grid, lathe, tube, blob, plate, light, vent };
  }

  // ── small parts ─────────────────────────────────────────────────────────
  const arch = (w, h, rise, n = 8) => { const p = [[-w / 2, 0], [w / 2, 0]]; for (let i = 0; i <= n; i++) { const a = i / n * PI; p.push([w / 2 * cos(a), h - rise + rise * sin(a)]); } return p; };   // closed outline, flat foot, round top
  const range = (n, f) => { for (let i = 0; i < n; i++) f(i); };
  const AMBER = [1.0, 0.62, 0.26];

  function planks(k, sty, x0, x1, y0, top, z, d, w, o = {}) {        // upright boards; top: number or fn(x)
    const n = max(1, round((x1 - x0) / w)), bw = (x1 - x0) / n, tp = typeof top === 'function' ? top : () => top;
    range(n, i => { const a = x0 + i * bw + 0.004, b = x0 + (i + 1) * bw - 0.004, dy = k.jit(o.ragged || 0); k.plate(sty, [[a, y0], [b, y0], [b, tp(b) + dy], [a, tp(a) + dy]], z + k.jit(0.006), d, 0.014); });
  }
  function rocks(k, sty, x0, x1, y0, h, z, d, o = {}) {              // a course of cobbles; skip: [[from, to], ...]
    let x = x0; while (x < x1 - 0.04) { let w = min(0.15 + k.rnd() * 0.15, x1 - x); if (x1 - x - w < 0.08) w = x1 - x; const c = x + w / 2; if (!(o.skip || []).some(s => c > s[0] && c < s[1])) k.box(sty, [c, y0 + h / 2 + k.jit(0.006), z + k.jit(0.012)], [w * 0.97, h * (0.96 + k.jit(0.06)), d], min(0.055, h * 0.4), [k.jit(0.04), k.jit(0.05), k.jit(0.05)], 2); x += w; }
  }
  function foliage(k, sty, p, r, n = 6) { range(n, i => { const a = i / n * TAU + k.jit(0.4), q = i ? 0.55 : 0; k.blob(sty, [p[0] + cos(a) * r[0] * q, p[1] + r[1] * (0.75 + k.jit(0.25)), p[2] + sin(a) * r[2] * q], [r[0] * 0.56, r[1] * 0.62, r[2] * 0.6], { n: 0.35, f: 3.4 }); }); }
  function flowers(k, W, x0, x1, y, z, n, s = 1) { range(n, i => { const c = k.pick(W.bloom), p = [lerp(x0, x1, (i + 0.5) / n) + k.jit(0.012), y + k.jit(0.025), z + k.jit(0.025)], r = 0.03 * s; range(5, j => k.blob(M(c, 'leaf'), [p[0] + cos(j / 5 * TAU) * r * 0.85, p[1] + sin(j / 5 * TAU) * r * 0.85, p[2]], [r * 0.62, r * 0.62, r * 0.4], { u: 4, v: 6 })); k.blob(M(0xffd75a, 'leaf'), [p[0], p[1], p[2] + r * 0.3], [r * 0.4, r * 0.4, r * 0.35], { u: 4, v: 6 }); }); }
  function leaf(k, sty, p, len, wide, yaw, lift, droop = 0.6) {      // one broad blade, folded along its rib
    const dx = sin(yaw), dz = cos(yaw), lit = tint(sty.c, 0.3), low = tint(sty.c, -0.22); k.grid(M((q, u, v) => abs(v - 0.5) < 0.07 ? lit : abs(v - 0.5) > 0.4 ? low : sty.c, 'leaf'), 9, 8, (u, v) => { const w = wide * pow(sin(PI * pow(clamp(u * 0.96 + 0.03, 0, 1), 0.75)), 0.8) * (v - 0.5), r = len * u * cos(lift * (1 - u * 0.4)), y = len * (u * sin(lift) - droop * u * u * 0.9) + abs(v - 0.5) * wide * 0.25; return [p[0] + dx * r + dz * w, p[1] + y, p[2] + dz * r - dx * w]; });
  }
  function sprig(k, W, len, n) {                                     // a rosette of fat curved leaves growing out along +z
    foliage(k, W.moss, [0, -0.03, 0], [0.09, 0.06, 0.08], 4); range(n, i => { const a = i / n * TAU + k.jit(0.3), l = len * (0.8 + k.rnd() * 0.4), x = cos(a), y = sin(a); k.tube(k.pick(W.leaves), [[x * 0.02, y * 0.02, 0.02], [x * l * 0.5, y * l * 0.5, l * 0.5], [x * l, y * l, l * 0.32]], t => 0.008 + l * 0.2 * pow(sin(PI * clamp(t * 0.9 + 0.08, 0, 1)), 0.8), { seg: 8, n: 4, b: 0.3 }); });
  }
  const tuft = (k, sty, p, h, n = 5) => range(n, i => { const a = k.jit(1.2), l = h * (0.7 + k.rnd() * 0.5); k.tube(sty, [[p[0] + i * 0.022 - n * 0.011, p[1], p[2] + k.jit(0.02)], [p[0] + i * 0.022 + a * l * 0.25, p[1] + l * 0.6, p[2] + 0.02], [p[0] + i * 0.02 + a * l * 0.6, p[1] + l, p[2] + 0.05]], t => 0.017 * (1 - t * 0.9), { seg: 5, n: 2, b: 0.5 }); });

  function lantern(k, W, p, o = {}) {                                // hangs from p
    const m = o.m || W.iron, s = o.s || 1; if (o.arm) k.tube(m, [[p[0], p[1] + 0.03, p[2] - o.arm], [p[0], p[1] + 0.045, p[2]]], 0.014, { seg: 6 });
    k.at(p, () => { k.tube(m, [[0, 0.03, 0], [0, -0.03, 0]], 0.008, { seg: 5 }); k.lathe(m, [0, -0.03, 0], [[0.07, -0.035], [0.066, -0.025], [0.02, 0.02], [0, 0.03]], { seg: 8 }); k.lathe(M(o.c || 0xffb648, 'glow', { glow: 1, j: 0 }), [0, -0.075, 0], [[0, -0.07], [0.036, -0.066], [0.046, -0.02], [0.042, 0.035], [0, 0.04]], { seg: 8 }); range(4, i => { const a = i * PI / 2 + PI / 4; k.tube(m, [[cos(a) * 0.05, -0.145, sin(a) * 0.05], [cos(a) * 0.052, -0.06, sin(a) * 0.052]], 0.007, { seg: 4 }); }); k.lathe(m, [0, -0.16, 0], [[0, -0.015], [0.055, -0.012], [0.058, 0.01], [0, 0.016]], { seg: 8 }); }, null);
    k.light([p[0], p[1] - 0.09, p[2] + 0.12], o.lc || AMBER, o.r || 0.62 * s);
  }
  function barrel(k, W, p, s = 1, o = {}) { k.at([p[0], 0, p[1]], () => { const h = 0.38 * s, r = 0.145 * s; k.lathe(W.crate, [0, 0, 0], [[r * 0.8, 0.0], [r * 0.86, 0.015], [r * 1.05, h * 0.5], [r * 0.88, h * 0.97], [r * 0.82, h], [r * 0.74, h], [r * 0.72, h - 0.035], [0, h - 0.03]], { seg: 14 }); for (const y of [0.2, 0.78]) k.lathe(W.iron, [0, h * y, 0], [[r * 0.95, -0.026], [r * 1.02, -0.018], [r * 1.03, 0.018], [r * 0.95, 0.026]], { seg: 14 }); if (o.top) o.top(k, h, r); }, [0, k.jit(1), 0]); }
  function crate(k, W, p, s = 0.3, o = {}) { k.at([p[0], (o.y || 0) + s / 2, p[1]], () => { const b = s * 0.17; k.box(M(tint(W.crate.c, -0.25), 'wood'), [0, 0, 0], [s * 0.9, s * 0.9, s * 0.9], 0.01); for (const y of [-1, 0, 1]) k.box(W.crate, [0, y * s * 0.29, s * 0.44], [s * 0.82, s * 0.25, 0.03], 0.012); for (const x of [-1, 1]) k.box(o.trim || W.crate, [x * (s - b) / 2, 0, s * 0.47], [b, s, 0.045], 0.014); for (const y of [-1, 1]) k.box(o.trim || W.crate, [0, y * (s - b) / 2, s * 0.475], [s, b, 0.045], 0.014); range(4, i => k.box(W.crate, [0, s * 0.46, (i - 1.5) * s * 0.24], [s, 0.035, s * 0.22], 0.012)); if (o.top) o.top(k, s); }, [0, o.ry === undefined ? k.jit(0.25) : o.ry, 0]); }
  const STROKES = { N: [[0, 0, 0, 1], [0, 1, 1, 0], [1, 0, 1, 1]], G: [[1, 0.85, 0.5, 1, 0, 0.5, 0.5, 0, 1, 0.2], [1, 0.2, 1, 0.48, 0.6, 0.48]], U: [[0, 1, 0, 0.35, 0.5, 0, 1, 0.35, 1, 1]], I: [[0.5, 1, 0.5, 0]], L: [[0, 1, 0, 0], [0, 0, 0.9, 0]], D: [[0, 0, 0, 1], [0, 1, 0.55, 0.92, 1, 0.5, 0.55, 0.08, 0, 0]] };
  function letters(k, sty, text, p, h) { const w = h * 0.58, gap = h * 0.32, W = text.length * (w + gap) - gap; [...text].forEach((c, i) => { for (const s of STROKES[c]) { const pts = []; for (let j = 0; j < s.length; j += 2) pts.push([p[0] - W / 2 + i * (w + gap) + s[j] * w, p[1] + (s[j + 1] - 0.5) * h, p[2]]); k.tube(sty, pts, h * 0.1, { seg: 5, n: 2, b: 0.7 }); } }); }
  function flowerBox(k, W, x, y, z, w) { k.box(W.trim, [x, y, z], [w, 0.12, 0.13], 0.018); range(3, i => k.box(W.beam, [x + (i - 1) * w * 0.42, y - 0.005, z + 0.066], [0.03, 0.13, 0.02], 0.008)); range(ceil(w / 0.07), i => k.blob(W.leaf, [x - w / 2 + 0.03 + i * 0.07, y + 0.075 + k.jit(0.012), z + 0.02 + k.jit(0.02)], [0.05, 0.045, 0.05], { n: 0.5, u: 5, v: 7 })); flowers(k, W, x - w / 2 + 0.02, x + w / 2 - 0.02, y + 0.115, z + 0.065, ceil(w / 0.095)); }

  // ── windows and doors (z = face of the wall) ────────────────────────────
  function windowAt(k, W, o, z) {
    const { x, y } = o, w = o.w || 0.34, h = o.h || 0.4, G = o.glass || W.glass, fr = o.frame || W.trim, b = o.b || 0.055;
    if (o.s === 'round') {
      const r = w / 2; k.plate(G, range2(18, i => [x + cos(i / 18 * TAU) * r, y + sin(i / 18 * TAU) * r]), z + 0.03, 0.05, 0.004); k.tube(fr, range2(17, i => [x + cos(i / 16 * TAU) * (r + b * 0.35), y + sin(i / 16 * TAU) * (r + b * 0.35), z + 0.04]), b * 0.62, { n: 1, sq: o.sq, cap: 0, seg: 8 });
      if (!o.bare) { k.box(fr, [x, y, z + 0.045], [0.026, r * 2, 0.03], 0.008); k.box(fr, [x, y, z + 0.045], [r * 2, 0.026, 0.03], 0.008); }
      if (o.bolts) range(6, i => k.blob(W.iron, [x + cos(i / 6 * TAU + 0.5) * (r + b * 0.35), y + sin(i / 6 * TAU + 0.5) * (r + b * 0.35), z + 0.04 + b * 0.55], [0.014, 0.014, 0.01], { u: 4, v: 6 }));
    } else if (o.s === 'arch') {
      const pts = arch(w, h, w / 2, 10).map(p => [p[0] + x, p[1] + y - h / 2]); k.plate(G, pts, z + 0.025, 0.05, 0.004); const out = arch(w + b, h + b / 2, w / 2 + b / 2, 8).slice(2).map(p => [p[0] + x, p[1] + y - h / 2, z + 0.03]);
      k.tube(fr, [[x + (w + b) / 2, y - h / 2, z + 0.03], ...out, [x - (w + b) / 2, y - h / 2, z + 0.03]], b * 0.6, { sq: 1, n: 1 }); k.box(fr, [x, y - 0.01, z + 0.04], [0.026, h * 0.96, 0.03], 0.008); k.box(fr, [x, y, z + 0.04], [w, 0.026, 0.03], 0.008); if (o.sill !== 0) k.box(fr, [x, y - h / 2 - b * 0.4, z + 0.055], [w + b * 3, b, 0.11], 0.016, [0, 0, k.jit(0.02)]);
    } else {
      k.box(G, [x, y, z + 0.01], [w, h, 0.04], 0.004); for (const s of [-1, 1]) { k.box(fr, [x + s * (w + b) / 2, y, z + 0.03], [b, h + b * 0.6, 0.08], 0.014, [0, 0, k.jit(0.015)]); }
      k.box(fr, [x, y + (h + b) / 2, z + 0.04], [w + b * 2.8, b * 1.25, 0.1], 0.016, [0, 0, k.jit(0.02)]); if (o.sill !== 0) k.box(fr, [x, y - (h + b) / 2, z + 0.055], [w + b * 3, b * 1.1, 0.13], 0.016, [0, 0, k.jit(0.015)]);
      if (o.s === 'slit') range(2, i => k.box(fr, [x, y + (i - 0.5) * h * 0.4, z + 0.035], [w, 0.024, 0.03], 0.008)); else { k.box(fr, [x, y, z + 0.036], [0.03, h, 0.034], 0.009); k.box(fr, [x, y + h * 0.04, z + 0.036], [w, 0.03, 0.034], 0.009); }
    }
    if (o.shut) for (const s of [-1, 1]) k.at([x + s * (w / 2 + b + 0.085), y, z + 0.035], () => { planks(k, o.shut, -0.075, 0.075, -h / 2, h / 2, 0.015, 0.03, 0.05); for (const v of [-1, 1]) k.box(o.shut, [0, v * h * 0.3, 0.025], [0.15, 0.035, 0.02], 0.008); }, [0, -s * 0.18, 0]);
    if (o.box) flowerBox(k, W, x, y - h / 2 - 0.1, z + 0.1, w + 0.16);
    if (o.lit !== 0) k.light([x, y, z + 0.16], o.lc || W.lamp, 0.35 + w * 0.7);
  }
  const range2 = (n, f) => Array.from({ length: n }, (_, i) => f(i));

  function door(k, W, o) {                                           // stands on y = o.y, face at z = o.z
    const { x = 0, y = 0, z = 0 } = o, w = o.w || 0.64, h = o.h || 1.22, b = o.b || 0.085, wood = o.c || W.door, fr = o.frame || W.trim;
    k.at([x, y, z], () => {
      const s = o.s || 'plank';
      if (s === 'plank' || s === 'arch') {
        const top = s === 'arch' ? X => h - w / 2 + sqrt(max(0, w * w / 4 - X * X)) * 0.98 : () => h; k.box(M(0x2a1a12, 'wood'), [0, h * 0.45, -0.03], [w, h * 0.88, 0.05], 0.01); planks(k, wood, -w / 2, w / 2, 0.012, top, 0.03, 0.05, s === 'arch' ? 0.08 : 0.128);
        if (s === 'arch') k.tube(fr, [[w / 2 + b / 2, 0, 0.03], [w / 2 + b / 2, (h - w / 2) * 0.55, 0.03], ...arch(w + b, h + b / 2, w / 2 + b / 2, 8).slice(2).map(p => [p[0], p[1], 0.03]), [-w / 2 - b / 2, (h - w / 2) * 0.55, 0.03], [-w / 2 - b / 2, 0, 0.03]], b * 0.62, { sq: 1, n: 2, b: 1.1 });
        else { for (const q of [-1, 1]) k.box(fr, [q * (w + b) / 2, h / 2, 0.025], [b, h + 0.02, 0.12], 0.02, [0, 0, k.jit(0.01)]); k.box(fr, [0, h + b * 0.55, 0.04], [w + b * 3, b * 1.2, 0.15], 0.022, [0, 0, k.jit(0.012)]); }
        for (const q of [0.2, 0.74]) { k.box(W.iron, [-w * 0.14, h * q, 0.04], [w * 0.68, 0.036, 0.016], 0.007); k.blob(W.iron, [w * 0.2, h * q, 0.045], [0.026, 0.026, 0.012], { u: 4, v: 8 }); }
        k.blob(W.brass, [w * 0.33, h * 0.46, 0.07], [0.034, 0.034, 0.03], { u: 6 }); k.lathe(W.brass, [w * 0.33, h * 0.46, 0.034], [[0.036, 0], [0.034, 0.01], [0, 0.012]], { seg: 10, rot: [PI / 2, 0, 0] });
        if (o.pane) { k.box(W.glass, [0, h * 0.72, 0.034], [w * 0.4, h * 0.17, 0.016], 0.004); for (const q of [[0, 0.092, w * 0.5, 0.03], [0, -0.092, w * 0.5, 0.03], [w * 0.22, 0, 0.03, h * 0.17], [-w * 0.22, 0, 0.03, h * 0.17], [0, 0, 0.022, h * 0.17]]) k.box(fr, [q[0], h * 0.72 + q[1], 0.045], [q[2], q[3], 0.022], 0.008); }
      } else if (s === 'barn') {                                     // two leaves with white crosses
        for (const q of [-1, 1]) k.at([q * w / 4, 0, 0], () => { const lw = w / 2 - 0.012, t = 0.065; planks(k, wood, -lw / 2, lw / 2, 0.015, h, 0.02, 0.05, 0.12); for (const e of [-1, 1]) { k.box(fr, [e * (lw - t) / 2, h / 2, 0.035], [t, h, 0.03], 0.012); k.box(fr, [0, h / 2 + e * (h - t) / 2, 0.036], [lw, t, 0.03], 0.012); } k.box(fr, [0, h * 0.5, 0.036], [lw, t, 0.03], 0.012); const a = Math.atan2(h * 0.42, lw - t); for (const [cy, e] of [[h * 0.26, q], [h * 0.74, -q]]) k.box(fr, [0, cy, 0.032], [hypot(h * 0.42, lw - t), t * 0.85, 0.026], 0.01, [0, 0, a * e]); });
        for (const q of [-1, 1]) k.tube(W.iron, [[q * 0.05, h * 0.42, 0.06], [q * 0.05, h * 0.47, 0.085], [q * 0.05, h * 0.52, 0.06]], 0.013, { seg: 6, n: 3 }); k.box(fr, [0, h + 0.05, 0.03], [w + 0.2, 0.09, 0.09], 0.02);
      } else if (s === 'iron') {
        k.box(fr, [0, h / 2 + 0.03, 0], [w + b * 2, h + b * 1.3, 0.12], 0.05); for (const q of [-1, 1]) { k.box(wood, [q * w / 4, h / 2, 0.06], [w / 2 - 0.012, h - 0.02, 0.05], 0.02); range(4, i => k.blob(W.brass, [q * (w / 2 - 0.05), h * (0.12 + i * 0.25), 0.088], [0.018, 0.018, 0.012], { u: 4, v: 7 })); for (const v of [0.24, 0.5]) k.box(fr, [q * w / 4, h * v, 0.088], [w / 2 - 0.05, 0.05, 0.02], 0.01); k.tube(W.brass, [[q * 0.05, h * 0.36, 0.09], [q * 0.05, h * 0.43, 0.125], [q * 0.05, h * 0.5, 0.09]], 0.015, { seg: 6, n: 3 }); k.box(W.hot, [q * w * 0.25, h * 0.78, 0.082], [w * 0.3, 0.05, 0.02], 0.01); }
        k.light([0, h * 0.78, 0.25], W.hotLight, 0.4);
      } else if (s === 'airlock') {
        k.plate(M(0x3b4446, 'metal'), arch(w + 0.03, h + 0.02, w * 0.4, 10), 0.0, 0.04, 0.01); for (const q of [-1, 1]) { const half = arch(w, h, w * 0.4, 14).filter(p => p[0] * q >= -0.001); const pts = half.slice(); if (!pts.some(p => abs(p[0]) < 0.001 && p[1] < 0.01)) pts.push([0, 0]); pts.sort((p, r) => Math.atan2(p[1] - h / 2, p[0] - q * w / 4) - Math.atan2(r[1] - h / 2, r[0] - q * w / 4)); k.plate(wood, pts.map(p => [p[0] + q * 0.006, p[1] + 0.01]), 0.035, 0.04, 0.018); k.box(W.accent, [q * w * 0.25, h * 0.36, 0.036], [w * 0.4, 0.06, 0.012], 0.005); k.box(W.accent, [q * w * 0.25, h * 0.26, 0.036], [w * 0.4, 0.025, 0.012], 0.005); k.box(W.iron, [q * 0.055, h * 0.5, 0.05], [0.026, 0.17, 0.03], 0.012); }
        windowAt(k, W, { x: -w * 0.25, y: h * 0.72, w: 0.15, s: 'round', bare: 1, b: 0.036, frame: W.iron }, 0.02); windowAt(k, W, { x: w * 0.25, y: h * 0.72, w: 0.15, s: 'round', bare: 1, b: 0.036, frame: W.iron, lit: 0 }, 0.02);
      }
    });
  }

  // ── roofs: a slope is a surface S(u along the ridge -.5...5, t ridge 0 .. eave 1) ──
  const slopeX = (b, front) => { const r = b.roof, ov = r.over === undefined ? 0.12 : r.over, of = r.front === undefined ? 0.1 : r.front, D = b.d / 2, t0 = D / (D + of); return (u, t) => [b.x + u * (b.w + ov * 2), b.y + b.h + r.rise * (1 - t / t0) - (r.dip === undefined ? 0.07 : r.dip) * sin(PI * clamp(t, 0, 1)) + (r.sag === undefined ? 0.1 : r.sag) * 4 * u * u * (1 - t * 0.55), b.z - D + (front ? 1 : -1) * t * (D + of)]; };
  const slopeZ = (b, sg) => { const r = b.roof, ov = r.over === undefined ? 0.13 : r.over, of = r.front === undefined ? 0.1 : r.front, H = b.w / 2, len = b.d + of, prof = r.prof || (q => r.rise * (1 - q) - (r.dip === undefined ? 0.07 : r.dip) * sin(PI * clamp(q, 0, 1))); return (u, t) => { const q = t * (H + ov) / H; return [b.x + sg * q * H, b.y + b.h + prof(q) + (r.sag === undefined ? 0.06 : r.sag) * 4 * u * u * (1 - t * 0.5), b.z + of - (u + 0.5) * len]; }; };
  function onto(S, u, t, lift = 0) { const e = 0.004; let X = norm(sub(S(u + e, t), S(u - e, t))); const D = norm(sub(S(u, t + e), S(u, t - e))); let N = norm(cross(X, mul(D, -1))); if (N[1] < 0) { X = mul(X, -1); N = mul(N, -1); } return [add(S(u, t), mul(N, lift)), X, cross(N, X), N]; }
  const dist = (a, b) => hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

  function cover(k, W, S, r) {
    const L = dist(S(0, 0), S(0, 0.5)) + dist(S(0, 0.5), S(0, 1)), wide = dist(S(-0.5, 0.5), S(0.5, 0.5)), C = r.c || W.roof, piece = (u, t, lift, fn) => k.within(onto(S, u, t, lift), fn);
    k.grid(M(tint(C[0].c, -0.45), 'wood'), 8, 6, (u, v) => { const f = onto(S, (u - 0.5) * 0.985, v * 0.985, -0.03); return f[0]; });
    if (r.s === 'shingle') { const rows = max(3, round(L / (r.len || 0.17))), n = max(2, round(wide / (r.wide || 0.18))), h = L / rows; for (let i = rows - 1; i >= 0; i--) for (let j = 0; j <= n; j++) { const a = (j - (i % 2 ? 0.5 : 0)) / n - 0.5, u0 = max(-0.5, a), u1 = min(0.5, a + 1 / n); if (u1 - u0 < 0.25 / n) continue; const w = (u1 - u0) * wide, dy = k.jit(0.014); piece((u0 + u1) / 2, (i + 0.42) / rows, 0.012, () => k.box(k.pick(C), [k.jit(0.004), -h * 0.06 + dy, 0], [w * 0.965, h * 1.42, r.th || 0.05], 0.024, [-0.17 + k.jit(0.03), k.jit(0.03), k.jit(0.025)])); } }
    else if (r.s === 'patch') { const rows = 4; for (let i = rows - 1; i >= 0; i--) { let u = -0.5; while (u < 0.49) { const w = min(0.5 - u, 0.13 + k.rnd() * 0.12), c = k.pick(C), out = u === -0.5 ? -k.rnd() : u + w > 0.49 ? k.rnd() : 0, low = i === rows - 1 ? k.rnd() * 0.17 : i ? 0 : -k.rnd() * 0.1; piece(u + w / 2 + out * 0.035, (i + 0.45) / rows + low * 0.5, 0.012, () => { const X = w * wide * 1.04 + abs(out) * 0.08, Y = L / rows * 1.22 + abs(low) * 0.5, Z = [-0.09 + k.jit(0.03), k.jit(0.03), k.jit(0.045) + (low + out * 0.4) * k.jit(0.6)]; k.box(c, [0, -0.01, 0], [X, Y, 0.032], 0.012, Z); for (const sx of [-1, 1]) for (const sy of [-1, 1]) k.blob(W.iron, [sx * (X / 2 - 0.035), sy * (Y / 2 - 0.04) - 0.01, 0.022 - sy * 0.012], [0.013, 0.013, 0.01], { u: 3, v: 6 }); if (c.ribs) range(floor(X / 0.055), q => k.tube(c, [[-X / 2 + 0.03 + q * 0.055, Y / 2 - 0.03, -0.014], [-X / 2 + 0.03 + q * 0.055, -Y / 2, 0.03]], 0.016, { seg: 5 })); }); u += w; } } }
    else if (r.s === 'plank') { const n = max(2, round(wide / (r.wide || 0.17))); range(n, j => piece((j + 0.5) / n - 0.5, 0.52, 0.012, () => k.box(k.pick(C), [0, k.jit(0.02), 0], [wide / n * 0.965, L * 1.02, 0.05], 0.018, [k.jit(0.012), k.jit(0.03), k.jit(0.012)]))); }
    else if (r.s === 'seam') { const n = max(3, round(wide / (r.wide || 0.26))); range(n, j => { const u = (j + 0.5) / n - 0.5; range(3, i => piece(u, (i + 0.5) / 3, 0.01, () => k.box(k.pick(C), [0, 0, 0], [wide / n * 0.97, L / 3 * 1.03, 0.04], 0.014, [-0.03, 0, 0]))); }); range(n + 1, j => { const u = clamp(j / n - 0.5, -0.495, 0.495); k.tube(C[0], range2(6, i => onto(S, u, i / 5, 0.035)[0]), 0.018, { n: 1, seg: 6 }); }); }
    else if (r.s === 'gambrel') { const n = max(3, round(wide / 0.24)); range(n, j => { const u = (j + 0.5) / n - 0.5; for (const [a, b] of r.parts) k.within(onto(S, u, (a + b) / 2, 0.012), () => { const l = dist(S(u, a), S(u, b)); k.box(k.pick(C), [0, -0.01, 0], [wide / n * 0.96, l * 1.06, 0.05], 0.018, [-0.02, k.jit(0.02), k.jit(0.008)]); }); }); }
  }
  function snow(k, S, th, to, o = {}) {                              // a soft blanket that sags over the eave
    const q = k.rnd() * 30, edge = u => to + 0.09 * noise(u * 5 + q, 0, 0) + 0.03 * noise(u * 11 + q, 3, 0); k.grid(SNOW, 44, 14, (u, v) => { const U = (u - 0.5) * (o.wide || 1.05), t = lerp(o.from || 0, edge(U), v), f = onto(S, clamp(U, -0.52, 0.52), min(t, 1.03), 0), h = th * pow(max(0, 1 - pow(abs(2 * v - 1), 5)), 0.5) * pow(max(0, 1 - pow(abs(2 * u - 1), 12)), 0.5) * (0.95 + 0.35 * noise(U * 6 + q, t * 5, 1)); const p = add(f[0], mul(f[3], h + 0.035 - 0.05 * pow(abs(2 * v - 1), 8))); if (t > 1.0) p[1] -= (t - 1.0) * 0.8; return p; });
  }
  const SNOW = M(0xdde6f1, 'snow', { j: 0.01 }), ICE = M(0xd4ebf8, 'ice', { j: 0.02 });
  const icicles = (k, S, n, u0 = -0.48, u1 = 0.48, z = 0.02) => range(n, i => { const u = lerp(u0, u1, (i + k.rnd() * 0.8) / n), p = S(u, 1.01), l = 0.07 + k.rnd() * 0.13; k.tube(ICE, [[p[0], p[1] + 0.03, p[2] + z], [p[0] + k.jit(0.004), p[1] - l, p[2] + z]], t => 0.02 * (1 - t * 0.93), { seg: 6 }); });

  function chimney(k, W, c) {                                        // c: x, z, y0, y1, w, s
    const w = c.w || 0.27, st = c.c || W.stone; k.at([c.x, 0, c.z], () => {
      const n = round((c.y1 - c.y0) / 0.13), step = c.step || 0; range(n, i => { const y = c.y0 + (i + 0.5) * (c.y1 - c.y0) / n, W2 = w + step * floor((n - 1 - i) / 3) * 0.16, m = i % 2 ? 0.56 : 0.44, h = (c.y1 - c.y0) / n; for (const [x, ww] of [[-W2 / 2 + W2 * m / 2, W2 * m], [W2 / 2 - W2 * (1 - m) / 2, W2 * (1 - m)]]) k.box(st, [x, y, 0], [ww * 0.985, h * 0.98, W2], 0.032, [0, k.jit(0.03), k.jit(0.02)], 2); });
      if (c.cap !== 0) { for (const [x, z, a, b] of [[-1, 0, 0.1, w + 0.1], [1, 0, 0.1, w + 0.1], [0, 1, w, 0.1], [0, -1, w, 0.1]]) k.box(c.capc || st, [x * w * 0.42, c.y1 + 0.03, z * w * 0.42], [a, 0.1, b], 0.03, [0, 0, k.jit(0.02)], 2); k.box(c.hot || M(0x2a211d, 'stone'), [0, c.y1 + 0.02, 0], [w * 0.7, 0.05, w * 0.7], 0.01); }
      if (c.snow) k.blob(SNOW, [0, c.y1 + 0.09, 0], [w * 0.6, 0.055, w * 0.55], { q: 0.6, n: 0.15 });
      if (c.hot) k.light([0, c.y1 + 0.12, 0.12], W.hotLight, 0.5); k.vent([0, c.y1 + 0.12, 0]);
    });
  }

  function dormer(k, W, b, S, d) {                                   // a small gabled window standing out of a front slope
    const w = d.w || 0.46, hw = d.h || 0.36, rise = d.rise || 0.27, p = S((d.x - b.x) / (b.w + 0.24), d.t || 0.62), z = p[2] + 0.02, y = p[1] - 0.04, box = { x: d.x, y, z, w, h: hw, d: 0.75, roof: Object.assign({ over: 0.075, front: 0.07, rise, sag: 0, dip: 0.02 }, b.roof.dormer || { s: 'shingle', len: 0.13, wide: 0.14, th: 0.04 }) };
    k.plate(W.wall, [[d.x - w / 2, y - 0.1], [d.x + w / 2, y - 0.1], [d.x + w / 2, y + hw], [d.x, y + hw + rise], [d.x - w / 2, y + hw]], z, 0.7, 0.02);
    for (const s of [-1, 1]) k.box(W.beam, [d.x + s * (w / 2 - 0.03), y + hw / 2 - 0.03, z + 0.01], [0.065, hw + 0.1, 0.05], 0.014); k.box(W.beam, [d.x, y + hw, z + 0.012], [w, 0.055, 0.05], 0.014);
    windowAt(k, W, { x: d.x, y: y + hw * 0.52, w: d.ww || 0.2, h: d.wh || 0.22, b: 0.036, s: d.s, box: 0 }, z + 0.005);
    for (const s of [-1, 1]) { const Q = slopeZ(box, s); cover(k, W, Q, Object.assign({}, box.roof, { c: b.roof.c })); verge(k, d.trim || b.roof.trim || W.beam, Q, 0.03, 0.025); if (d.snow) snow(k, Q, 0.07, 0.75, { wide: 1.12 }); }
    const r = slopeZ(box, 1); k.tube(b.roof.ridge || W.beam, [add(r(-0.56, 0), [0, 0.02, 0]), add(r(0.4, 0), [0, 0.02, 0])], 0.034, { sq: 1, up: [0, 1, 0] }); if (d.snow) k.tube(SNOW, [add(r(-0.55, 0), [0, 0.06, 0]), add(r(0.4, 0), [0, 0.07, 0])], 0.05, { up: [0, 1, 0], b: 0.7 });
  }
  const verge = (k, sty, S, w, lift = 0.03, u = -0.5, b = 0.55) => k.tube(sty, range2(6, i => onto(S, u, i / 5 * 1.02, lift)[0]), w, { sq: 1, n: 2, b, up: [0, 0, 1] });   // board along the gable edge

  // ── walls ───────────────────────────────────────────────────────────────
  function walls(k, W, b, holes) {
    const { x, y, z, w, h, d } = b, s = b.wall, x0 = x - w / 2, x1 = x + w / 2, gz = b.roof && b.roof.axis === 'z', low = holes.filter(q => q[2] < y + 0.3).map(q => [q[0] - 0.02, q[1] + 0.02]);
    const top = gz ? X => { const q = abs(X - x) / (w / 2), r = b.roof; return y + h + (r.prof ? r.prof(q) : r.rise * (1 - q) - 0.07 * sin(PI * q)) - 0.03; } : () => y + h, B = W.beam, by = b.base === 0 ? 0 : 0.2;
    if (s === 'dome') return dome(k, W, b);
    const outline = [[x0, y], [x1, y]]; range(9, i => { const X = lerp(x1, x0, i / 8); outline.push([X, top(X)]); }); k.plate(b.c || W.wall, outline, s === 'adobe' ? z - 0.12 : z, d, 0.03);
    if (by) { rocks(k, b.stone || W.stone, x0 - 0.05, x1 + 0.05, y, 0.13, z + 0.045, 0.16, { skip: low }); rocks(k, b.stone || W.stone, x0 - 0.02, x1 + 0.02, y + 0.12, 0.1, z + 0.03, 0.13, { skip: low }); }
    if (s === 'timber') {
      const t = b.beam || 0.095, post = X => k.box(B, [X, y + by + (h - by) / 2, z + 0.02], [t, h - by, 0.08], 0.02, [0, 0, k.jit(0.012)]);
      post(x0 + t / 2 - 0.01); post(x1 - t / 2 + 0.01); for (const X of b.posts || []) post(X);
      for (const Y of [by + 0.045, h - 0.05, ...(b.rails || [])]) { let a = x0 - 0.02; for (const q of holes.filter(q => y + Y > q[2] && y + Y < q[3]).sort((m, n) => m[0] - n[0]).concat([[x1 + 0.02, 9]])) { const e = min(q[0], x1 + 0.02); if (e - a > 0.06) k.box(B, [(a + e) / 2, y + Y, z + 0.032], [e - a, t * 0.95, 0.09], 0.02, [0, 0, k.jit(0.008)]); a = max(a, q[1]); } }
      for (const [ax, ay, cx, cy] of b.braces || []) k.tube(B, [[ax, y + ay, z + 0.012], [(ax + cx) / 2 + (cx - ax) * 0.12, y + (ay + cy) / 2 - 0.02, z + 0.012], [cx, y + cy, z + 0.012]], t * 0.42, { sq: 1, n: 3, b: 0.8 });
      if (gz) { const g = b.roof.rise; k.box(B, [x, y + h + g * 0.4, z + 0.02], [t, g * 0.75, 0.06], 0.018); }
    } else if (s === 'board') planks(k, b.c || W.wall, x0, x1, y + by, top, z + 0.03, 0.06, b.bw || 0.15);
    else if (s === 'log') {
      const r = 0.085, n = floor((h - by) / (r * 1.72)); range(n + (gz ? 5 : 0), i => { const Y = y + by + r + i * r * 1.72; let hw = w / 2 + 0.07; if (gz && Y > y + h - r) { const q = (Y + r - y - h) / b.roof.rise; hw = w / 2 * (1 - q) - 0.06; if (hw < 0.12) return; } let a = x - hw; for (const q of holes.filter(q => Y > q[2] - r && Y < q[3] + r).sort((m, n2) => m[0] - n2[0]).concat([[x + hw, 9]])) { const e = min(q[0] + 0.02, x + hw); if (e - a > 0.08) k.tube(k.pick(W.logs), [[a + 0.02, Y, z + 0.02], [e - 0.02, Y, z + 0.02]], r * (0.97 + k.jit(0.05)), { seg: 10, cap: 0.35 }); a = max(a, q[1] - 0.02); } });
      if (n > 0) for (const q of [-1, 1]) range(n, i => { const Y = y + by + r * 1.86 + i * r * 1.72; k.lathe(M(0xd7a873, 'wood'), [x + q * (w / 2 - 0.05), Y, z + 0.12], [[0, 0.02], [0.05, 0.018], [0.07, 0.004], [0.074, -0.12]], { rot: [PI / 2, 0, 0], seg: 14 }); });
    } else if (s === 'block') {
      const rows = round((h - by) / 0.2), bh = (h - by) / rows; range(rows, i => { let X = x0 - (i % 2 ? 0.13 : 0); while (X < x1 - 0.05) { const bw = 0.24 + k.rnd() * 0.12, a = max(x0, X), e = min(x1, X + bw), Y = y + by + (i + 0.5) * bh; if (e - a > 0.03 && !(b.holes || []).some(q => Y > q[2] && Y < q[3] && a + e > q[0] * 2 && a + e < q[1] * 2)) k.box(k.pick(W.blocks), [(a + e) / 2, Y, z + 0.02], [(e - a) * 0.955, bh * 0.94, 0.09 + k.jit(0.015)], 0.026, [k.jit(0.015), k.jit(0.02), k.jit(0.01)]); X += bw; } });
    } else if (s === 'adobe') {
      k.grid(W.wall, 18, 14, (u, v) => { const X = lerp(x0 - 0.05, x1 + 0.05, u), Y = lerp(y, y + h + 0.05, v), e = pow(max(0, 1 - pow(abs(2 * u - 1), 9)), 0.4) * pow(max(0, 1 - pow(v, 16)), 0.4); return [X, Y, z - 0.1 + e * (0.13 + 0.07 * (1 - v) * (1 - v) + 0.02 * noise(X * 3, Y * 3, 1))]; });
    } else if (s === 'panel') { const n = max(2, round(w / 0.42)), rows = b.rows || 3, ph = (h - by) / rows; range(n, i => range(rows, j => { const a = x0 + i * w / n, X = a + w / n / 2, Y = y + by + (j + 0.5) * ph; k.box(k.pick(W.panels), [X, Y, z + 0.015], [w / n * 0.972, ph * 0.965, 0.07], 0.026, [k.jit(0.006), k.jit(0.01), 0], 2); for (const sx of [-1, 1]) for (const sy of [-1, 1]) k.blob(W.iron, [X + sx * (w / n / 2 - 0.045), Y + sy * (ph / 2 - 0.045), z + 0.052], [0.012, 0.012, 0.009], { u: 3, v: 6 }); })); }
  }
  function dome(k, W, b) {                                           // pressed panels over a dark shell, on a ring
    const R = b.w / 2, y0 = b.y + (b.ring || 0.24), H = b.h, P = (la, lo, q) => [b.x + sin(lo) * cos(la) * R * q, y0 + sin(la) * H * q, b.z - R + cos(lo) * cos(la) * R * q];
    k.lathe(W.shell, [b.x, 0, b.z - R], [[R * 1.0, 0.0], [R * 1.045, 0.02], [R * 1.045, y0 - 0.05], [R * 1.0, y0]], { seg: 40 }); k.lathe(W.accent, [b.x, y0 - 0.01, b.z - R], [[R * 1.02, -0.03], [R * 1.055, -0.02], [R * 1.055, 0.02], [R * 1.02, 0.03]], { seg: 40 }); range(15, i => { const a = -PI / 2 + (i + 0.5) / 15 * PI; k.at([b.x + sin(a) * R * 1.045, y0 * 0.5 - 0.02, b.z - R + cos(a) * R * 1.045], () => { k.box(W.iron, [0, 0, 0], [0.05, y0 * 0.75, 0.03], 0.012); }, [0, a, 0]); });
    k.grid(M(0x4c565a, 'metal'), 12, 32, (u, v) => P(u * PI / 2, (v - 0.5) * TAU, 0.985)); const rows = [[0.0, 0.36, 14], [0.36, 0.74, 14], [0.74, 1.1, 10], [1.1, 1.38, 6]];
    rows.forEach(([a, c, n], r) => range(n, i => { const off = r % 2 ? 0.5 : 0, lo0 = (i + off) / n * TAU - PI, g = 0.018, dl = TAU / n, mid = lo0 + dl / 2; if (r < 2 && cos(mid) < -0.35) return; const gl = (b.glass || []).some(q => q[0] === r && abs(((mid - q[1] + PI * 3) % TAU) - PI) < dl / 2); const sty = gl ? W.glass : r === 0 && i % 3 === 1 ? W.accent : k.pick(W.panels), q = 1 + k.jit(0.003); const F2 = (u, v) => { const la = lerp(a + g, c - g, u), lo = lerp(lo0, lo0 + dl, v), ed = pow(max(0, 1 - pow(abs(2 * u - 1), 10)), 0.5) * pow(max(0, 1 - pow(abs(2 * v - 1), 10)), 0.5), m = g / cos(la); return P(la, lerp(lo0 + m, lo0 + dl - m, v), q * (0.985 + 0.032 * ed)); };
      k.grid(sty, 8, 8, F2, { e: (u, v) => max(pow(abs(2 * u - 1), 7), pow(abs(2 * v - 1), 7)) * 0.9 }); if (gl) { const c2 = P((a + c) / 2, mid, 1.2); k.light(c2, W.lamp, 0.55); for (const f of [1 / 3, 2 / 3]) k.tube(W.iron, range2(5, j => { const p = P(lerp(a + g, c - g, j / 4), lerp(lo0, lo0 + dl, f), 1.022); return p; }), 0.013, { n: 1, seg: 6 }); k.tube(W.iron, range2(5, j => P((a + c) / 2, lerp(lo0 + 0.03, lo0 + dl - 0.03, j / 4), 1.022)), 0.013, { n: 1, seg: 6 }); } }));
    k.lathe(W.shell, [b.x, y0 + H * 0.985, b.z - R], [[0.24, -0.03], [0.235, 0.015], [0.18, 0.045], [0.0, 0.06]], { seg: 18 });
  }

  function roof(k, W, b) {
    const r = b.roof, trim = r.trim || W.beam, S = r.axis === 'z' ? [slopeZ(b, -1), slopeZ(b, 1)] : [slopeX(b, 1), slopeX(b, 0)];
    if (r.s === 'flat') {                                            // parapet of rounded coping
      const y = b.y + b.h, h = r.rise; k.box(r.deck || b.c || W.wall, [b.x, y - 0.01, b.z - b.d / 2], [b.w, 0.1, b.d], 0.03); for (const [x, z, w, d] of [[0, 0, b.w + 0.12, 0.2], [0, -b.d, b.w + 0.12, 0.2], [-b.w / 2, -b.d / 2, 0.2, b.d], [b.w / 2, -b.d / 2, 0.2, b.d]]) { const n = max(1, round((x ? d : w) / 0.36)); range(n, i => { const f = (i + 0.5) / n - 0.5, L = x ? [0.2, h, d / n * 0.98] : [w / n * 0.98, h, 0.2]; k.box(r.c ? k.pick(r.c) : W.wall, [b.x + x + (x ? 0 : f * w), y + h / 2, b.z + z + (x ? f * d : 0)], L, r.r || 0.045, [k.jit(0.01), k.jit(0.012), k.jit(0.015)], 2); }); }
      return S;
    }
    S.forEach((s, i) => { if (r.axis !== 'z' && i === 1) { k.grid(M(tint((r.c || W.roof)[0].c, -0.3), 'wood'), 6, 6, (u, v) => s(u - 0.5, v)); return; } cover(k, W, s, r); });
    if (r.axis === 'z') { for (const s of S) if (r.parts) { for (const [a, c] of r.parts) k.tube(trim, [onto(s, -0.5, a + 0.0, 0.0)[0], onto(s, -0.5, c, 0.0)[0]], r.vw || 0.06, { sq: 1, b: 0.8 }); } else verge(k, trim, s, r.vw || 0.06, 0.012, -0.505, r.vb || 0.6); const p = S[0]; k.tube(r.ridge || trim, [-0.56, -0.25, 0.05, 0.5].map(u => add(p(u, 0), [0, 0.025, 0])), r.rw || 0.06, { sq: 1, up: [0, 1, 0], b: 1 }); }
    else { if (r.s !== 'patch') for (const u of [-0.5, 0.5]) verge(k, trim, S[0], r.vw || 0.05, 0.03, u, 0.75); k.tube(r.ridge || trim, [-0.54, -0.3, 0, 0.3, 0.54].map(u => add(S[0](u, 0), [0, 0.03, 0])), r.rw || 0.07, { sq: 1, up: [0, 1, 0], b: 0.85 }); if (r.s === 'patch') for (const u of [-0.47, -0.3, -0.13, 0.05, 0.22, 0.36, 0.48]) k.tube(trim, [onto(S[0], u, 0.8, -0.05)[0], onto(S[0], u, 1.0, -0.05)[0], add(onto(S[0], u, 1.0, -0.05)[0], [0, -0.04, 0.09])], 0.03, { sq: 1, n: 2 }); else { const e = [-0.5, 0, 0.5].map(u => add(S[0](u, 0.97), [0, -0.055, -0.015])); k.tube(trim, e, 0.03, { sq: 1, up: [0, 1, 0] }); } }
    if (r.snow) { for (const s of r.axis === 'z' ? S : [S[0]]) snow(k, s, r.snow.th || 0.1, r.snow.to || 0.6, r.snow); const R = S[0]; k.tube(SNOW, [-0.57, -0.4, -0.2, 0, 0.2, 0.42].map((u, i) => add(R(u, 0), [0, 0.08 + 0.012 * (i % 2), 0])), t => 0.1 + 0.018 * sin(t * 19), { up: [0, 1, 0], b: 0.8, seg: 10 }); }
    return S;
  }

  // ── props: name -> (kit, world, args) ───────────────────────────────────
  const PROPS = {
    barrel: (k, W, [x, z, s, top]) => barrel(k, W, [x, z], s || 1, { top: top === 'coal' ? (q, h, r) => range(9, i => q.blob(W.coal, [k.jit(r * 0.5), h + 0.01, k.jit(r * 0.5)], [0.05, 0.045, 0.05], { n: 0.5, q: 0.7, u: 4, v: 6 })) : top === 'snow' ? (q, h, r) => q.blob(SNOW, [0, h, 0], [r * 0.92, 0.07, r * 0.92], { n: 0.1 }) : null }),
    crate: (k, W, [x, z, s, y]) => crate(k, W, [x, z], s, { y }),
    lantern: (k, W, [x, y, z, arm]) => lantern(k, W, [x, y, z], { arm }),
    tuft: (k, W, [x, z, h, n]) => tuft(k, W.leaf, [x, 0, z], h || 0.14, n), bush: (k, W, [x, z, r]) => { foliage(k, W.leaf, [x, 0, z], [r, r * 0.85, r * 0.7], 7); }, bloom: (k, W, [x, z, r]) => { foliage(k, W.leaf, [x, 0, z], [r, r * 0.85, r * 0.7], 7); flowers(k, W, x - r * 0.7, x + r * 0.7, r * 0.95, z + r * 0.5, 4, 0.9); },
    rock: (k, W, [x, z, r]) => k.blob(W.stone, [x, r * 0.45, z], [r, r * 0.75, r * 0.8], { q: 0.75, n: 0.22, f: 2 }),
    steps: (k, W, [x, z, w, n, h]) => range(n, i => { const m = 2, y = h / n * (n - i); range(m, j => k.box(W.step || W.stone, [x + (j - 0.5) * w / m, y / 2, z + (i + 0.5) * 0.14], [w / m * 0.98, y, 0.16], 0.032, [0, k.jit(0.03), k.jit(0.012)], 2)); }),
    porch: (k, W, [x, w, h, z, o]) => {                              // small gabled roof on two posts
      const b = { x, y: h, z: 0.02, w, h: 0, d: 0.12, roof: Object.assign({ axis: 'z', s: 'shingle', len: 0.13, wide: 0.15, th: 0.04, rise: 0.34, over: 0.06, front: z, sag: 0, dip: 0.03 }, o && o.roof) };
      k.plate((o && o.wall) || W.wall, [[x - w / 2, h], [x + w / 2, h], [x, h + b.roof.rise - 0.02]], z - 0.02, 0.05, 0.015); for (const s of [-1, 1]) { const S = slopeZ(b, s); cover(k, W, S, b.roof); verge(k, W.beam, S, 0.036, 0.02, -0.5); k.tube(W.beam, [[x + s * (w / 2 - 0.03), 0.0, z - 0.03], [x + s * (w / 2 - 0.03), h, z - 0.03]], 0.042, { sq: 1 }); k.tube(W.beam, [[x + s * (w / 2 - 0.05), h - 0.2, z - 0.03], [x + s * (w / 2 - 0.16), h - 0.07, z - 0.03], [x + s * (w / 2 - 0.24), h - 0.01, z - 0.03]], 0.026, { sq: 1, n: 3 }); if (o && o.snow) snow(k, S, 0.08, 0.8, { wide: 1.12 }); }
      k.box(W.beam, [x, h, z - 0.02], [w + 0.08, 0.075, 0.08], 0.018); const R = slopeZ(b, 1); k.tube(W.beam, [add(R(-0.6, 0), [0, 0.02, 0]), add(R(0.5, 0), [0, 0.02, 0])], 0.042, { sq: 1, up: [0, 1, 0] }); if (o && o.snow) k.tube(SNOW, [add(R(-0.6, 0), [0, 0.07, 0]), add(R(0.5, 0), [0, 0.08, 0])], 0.06, { up: [0, 1, 0], b: 0.8 });
    },
    awning: (k, W, [x, y, z, w, d, cs]) => { const n = 6; range(n, i => { const a = x - w / 2 + i * w / n, c = M(cs[i % cs.length], 'cloth', { j: 0.03 }); k.grid(c, 3, 7, (u, v) => { const X = a + u * w / n, q = min(1, v / 0.75), s = v > 0.75 ? (v - 0.75) / 0.25 : 0; return [X, y - q * d * 0.55 - 0.03 * sin(q * PI) - s * (0.09 + 0.035 * sin(u * PI)), z + q * d + 0.012 * sin(u * PI)]; }); }); for (const s of [-1, 1]) k.tube(W.beam, [[x + s * w * 0.48, y - d * 0.95, z], [x + s * w * 0.48, y - d * 0.56, z + d * 0.93]], 0.016, { seg: 6 }); k.tube(W.beam, [[x - w / 2 - 0.03, y + 0.01, z + 0.01], [x + w / 2 + 0.03, y + 0.01, z + 0.01]], 0.026); },
    hangsign: (k, W, [x, y, z, len, text]) => {                      // a board swinging from a pole; len < 0 reaches left
      const g = sign(len), m = x + len * 0.66, tilt = 0.07 * g; k.tube(W.beam, [[x - g * 0.12, y - 0.02, z], [x + len, y + 0.07, z]], 0.034); k.tube(W.beam, [[x, y - 0.34, z - 0.02], [x + len * 0.3, y - 0.02, z]], 0.022, { sq: 1 }); k.blob(W.brass, [x + len, y + 0.07, z], [0.045, 0.045, 0.045], { u: 5, v: 8 });
      for (const s of [-1, 1]) k.tube(W.rope, [[m + s * 0.19, y + 0.05 + s * g * 0.02, z + 0.01], [m + s * 0.18, y - 0.18 + s * tilt * 0.18, z + 0.02]], 0.013, { seg: 5 });
      k.at([m, y - 0.3, z + 0.02], () => { planks(k, W.sign, -0.31, 0.31, -0.135, x => 0.135 - 0.03 * abs(sin(x * 9)), 0.025, 0.05, 0.64); k.box(M(tint(W.sign.c, -0.25), 'wood'), [0, -0.02, 0.026], [0.6, 0.008, 0.01], 0.003); letters(k, W.ink, text, [0, 0, 0.04], 0.13); }, [0, 0, tilt]);
    },
    banner: (k, W, [x, y, z, len, h, c]) => {                        // cloth on a pole, torn into tails along the foot; len < 0 reaches left
      const g = sign(len), w = abs(len) * 0.74, mid = x + len * 0.58, pale = tint(c, 0.45); k.tube(W.beam, [[x - g * 0.12, y - 0.03, z], [x + len, y + 0.06, z]], 0.03); k.blob(W.brass, [x + len, y + 0.06, z], [0.04, 0.04, 0.04], { u: 5, v: 8 });
      const foot = [0.86, 0.98, 0.66, 0.8, 0.58, 0.94, 1.0, 0.74], hang = u => { const t = u * 6.999, i = floor(t); return h * lerp(foot[i], foot[i + 1], t - i); }; k.grid(M((p, u, v) => abs(v * hang(u) / h - 0.3) < 0.13 - abs(u - 0.5) * 0.45 ? pale : v < 0.07 ? tint(c, -0.25) : c, 'cloth'), 40, 14, (u, v) => [mid + (u - 0.5) * w * (1 - 0.12 * v), y + 0.03 + (u - 0.5) * 0.06 * g - v * hang(u), z + 0.02 + 0.03 * sin(v * 5 + u * 8) + 0.05 * v * v]);
      range(3, i => k.tube(W.rope, range2(6, j => [mid + (i - 1) * w * 0.4, y + 0.02 + (i - 1) * 0.02 * g + cos(j / 5 * TAU) * 0.042, z + sin(j / 5 * TAU) * 0.042]), 0.011, { n: 1, seg: 5, cap: 0, up: [1, 0, 0] }));
    },
    anvil: (k, W, [x, z, s]) => { k.lathe(W.crate, [x, 0, z], [[0.17 * s, 0], [0.18 * s, 0.02], [0.165 * s, 0.17], [0.15 * s, 0.185], [0, 0.185]], { seg: 14 }); k.at([x, 0.18, z], () => anvil(k, W.iron, s), [0, 0.12, 0]); },
    pile: (k, W, [x, z, r, m]) => { const c = W[m]; range(18, i => { const a = k.rnd() * TAU, q = sqrt(k.rnd()) * r; k.blob(c, [x + cos(a) * q, 0.03 + (1 - q / r) * r * 0.75 * k.rnd(), z + sin(a) * q * 0.7], [0.06, 0.05, 0.055], { q: 0.65, n: 0.45, u: 4, v: 7 }); }); },
    logs: (k, W, [x, z, n, snowy]) => { const r = 0.072; for (let j = 0; j < n; j++) range(n - j, i => k.at([x + (i - (n - j - 1) / 2) * r * 2.02, r + j * r * 1.76, z], () => { k.tube(k.pick(W.logs), [[0, 0, -0.14], [0, 0, 0.1]], r * 0.97, { seg: 10, up: [0, 1, 0], cap: 0.1 }); k.lathe(M(0xdcb27c, 'wood'), [0, 0, 0.1], [[r * 0.84, -0.01], [r * 0.8, 0.014], [0, 0.016]], { rot: [PI / 2, 0, 0], seg: 10 }); }, [0, k.jit(0.08), 0])); if (snowy) k.blob(SNOW, [x, r * 1.76 * n + 0.02, z - 0.01], [r * 1.5, 0.05, 0.16], { n: 0.15 }); for (const s of [-1, 1]) k.box(W.beam, [x + s * (n * r + 0.05), 0.17, z + 0.02], [0.04, 0.34, 0.05], 0.012, [0, 0, -s * 0.08]); },
    drift: (k, W, [x, z, w, h, d]) => k.blob(W.ground, [x, 0, z], [w / 2, h, d || 0.16], { n: 0.2, f: 2, u: 8, v: 16 }),
    wreath: (k, W, [x, y, z, r]) => { range(14, i => { const a = i / 14 * TAU; k.blob(W.fir, [x + cos(a) * r, y + sin(a) * r, z], [0.042, 0.042, 0.032], { n: 0.6, u: 4, v: 7 }); }); range(5, i => { const a = i / 5 * TAU + 0.4; k.blob(M(0xd23b35, 'clay', { g: 0.7 }), [x + cos(a) * r, y + sin(a) * r, z + 0.03], [0.016, 0.016, 0.014], { u: 4, v: 6 }); }); for (const s of [-1, 1]) k.blob(M(0xc92f2d, 'cloth'), [x + s * 0.035, y - r - 0.005, z + 0.035], [0.035, 0.024, 0.018], { u: 4, v: 7, rot: [0, 0, s * 0.4] }); },
    hearth: (k, W, [x, z, w, h]) => {                                // an arched firebox with embers
      k.plate(W.fire, arch(w, h, w / 2, 10).map(p => [p[0] + x, p[1] + 0.2]), z + 0.03, 0.04, 0.005); const n = 9; range(n, i => { const a = PI * (i + 0.5) / n, r = w / 2 + 0.075; k.box(k.pick(W.blocks2), [x + cos(a) * r, 0.2 + h - w / 2 + sin(a) * r, z + 0.075], [0.15, 0.135 + w * 0.12, 0.2], 0.03, [0, 0, a], 2); }); for (const s of [-1, 1]) range(3, i => k.box(k.pick(W.blocks2), [x + s * (w / 2 + 0.075), 0.1 + i * (h - w / 2 + 0.2) / 3, z + 0.08], [0.17, (h - w / 2 + 0.2) / 3 * 0.96, 0.22], 0.034, [0, k.jit(0.03), 0], 2));
      k.box(k.pick(W.blocks2), [x, 0.09, z + 0.12], [w + 0.34, 0.18, 0.3], 0.04, null, 2); range(12, i => k.blob(i % 3 ? W.ember : W.coal, [x + k.jit(w * 0.4), 0.21 + k.rnd() * 0.05, z + 0.08 + k.jit(0.05)], [0.05, 0.045, 0.045], { q: 0.7, n: 0.4, u: 4, v: 7 })); for (const [dx, l, c] of [[-0.1, 0.24, 0xff7a1e], [0.02, 0.34, 0xffa52e], [0.12, 0.2, 0xff7a1e], [0.0, 0.2, 0xffe07a]]) k.tube(M(c, 'glow', { glow: 1, j: 0 }), [[x + dx, 0.22, z + 0.05 + (c === 0xffe07a ? 0.03 : 0)], [x + dx * 0.8 + 0.02, 0.22 + l * 0.55, z + 0.05], [x + dx * 0.6 - 0.015, 0.22 + l, z + 0.05]], t => 0.055 * pow(1 - t, 0.7) + 0.004, { seg: 7, n: 3, b: 0.5 });
      k.light([x, 0.45, z + 0.34], W.hotLight, 1.25);
    },
    caps: (k, W, list) => { for (const [x, y, z, h] of list) { k.box(W.steel, [x, y, z], [0.24, h, 0.26], 0.05, [0, 0, x > 0 ? -0.05 : 0.05], 2); k.box(W.steel, [x, y + h / 2 - 0.02, z], [0.29, 0.09, 0.31], 0.035, null, 2); k.blob(W.iron, [x, y - h * 0.15, z + 0.135], [0.03, 0.03, 0.02], { u: 4, v: 8 }); } },
    strips: (k, W, list) => { for (const [x, y, z, w] of list) { k.box(W.hot, [x, y, z], [w, 0.045, 0.03], 0.012); k.light([x, y, z + 0.14], W.hotLight, 0.32); } },
    basalt: (k, W, list) => { for (const [x, z, h, r] of list) k.lathe(k.pick(W.blocks), [x, 0, z], [[r, 0], [r, h - 0.03], [r * 0.9, h], [0, h + 0.012]], { seg: 6 }); },
    tools: (k, W, [x, y, z]) => { k.box(W.beam, [x, y, z], [0.42, 0.05, 0.04], 0.012); [[-0.13, 0], [0, 1], [0.13, 2]].forEach(([dx, t]) => { k.tube(W.handle, [[x + dx, y - 0.02, z + 0.03], [x + dx, y - 0.32, z + 0.03]], 0.014, { seg: 6 }); if (t === 0) k.box(W.steel, [x + dx, y - 0.33, z + 0.035], [0.12, 0.065, 0.06], 0.014); else if (t === 1) for (const s of [-1, 1]) k.tube(W.steel, [[x + dx, y - 0.3, z + 0.03], [x + dx + s * 0.04, y - 0.36, z + 0.03], [x + dx + s * 0.012, y - 0.42, z + 0.03]], 0.011, { seg: 5, n: 3 }); else k.box(W.steel, [x + dx, y - 0.35, z + 0.035], [0.085, 0.11, 0.03], 0.02); }); },
    fin: (k, W, [x, y, z]) => {                                      // a salvaged nose cone and antenna on the roof
      k.at([x, y, z], () => { k.lathe(W.hull, [0, 0, 0], [[0.23, 0], [0.24, 0.03], [0.235, 0.34], [0.2, 0.55], [0.12, 0.74], [0.04, 0.84], [0, 0.86]], { seg: 18 }); k.lathe(W.stripe, [0, 0.31, 0], [[0.236, -0.045], [0.248, -0.035], [0.243, 0.035], [0.225, 0.045]], { seg: 18 }); windowAt(k, W, { x: 0, y: 0.17, w: 0.17, s: 'round', bare: 1, b: 0.045, frame: W.brass, bolts: 1 }, 0.225); k.tube(W.iron, [[0, 0.84, 0], [0.01, 1.1, 0]], 0.013, { seg: 5 }); k.blob(W.hot || W.stripe, [0.01, 1.11, 0], [0.032, 0.032, 0.032], { u: 5, v: 8 }); range(10, i => k.blob(W.iron, [sin((i / 10 - 0.5) * PI) * 0.238, 0.045, cos((i / 10 - 0.5) * PI) * 0.238], [0.011, 0.011, 0.011], { u: 3, v: 5 })); }, [0, 0, -0.07]);
    },
    dish: (k, W, [x, y, z, r, a]) => k.at([x, y, z], () => { k.tube(W.iron, [[0, -0.02, 0], [0, 0.2, 0]], 0.025); k.at([0, 0.24, 0], () => { k.lathe(W.panels[0], [0, 0, 0], [[0, 0], [r * 0.5, r * 0.09], [r * 0.85, r * 0.28], [r, r * 0.42], [r * 1.02, r * 0.45], [r * 0.98, r * 0.47], [r * 0.8, r * 0.3], [r * 0.45, r * 0.13], [0, r * 0.05]], { seg: 22 }); k.tube(W.iron, [[0, 0, 0], [0, r * 0.75, 0]], 0.01, { seg: 5 }); k.blob(W.accent || W.stripe, [0, r * 0.78, 0], [0.035, 0.035, 0.035], { u: 5, v: 8 }); }, [0.95, 0, a || -0.35]); }),
    well: (k, W, [r]) => {                                           // two rings of cobbles, water, plank roof, rope and bucket
      for (const [y, h, q] of [[0, 0.16, 1.05], [0.15, 0.16, 1.02], [0.3, 0.15, 1.0]]) { const n = 13; range(n, i => { const a = (i + (y ? (y > 0.2 ? 0 : 0.5) : 0)) / n * TAU; k.box(W.stone, [sin(a) * r * q, y + h / 2, -r + cos(a) * r * q], [TAU * r / n * 0.98, h * 0.98, 0.15], 0.05, [k.jit(0.04), a, k.jit(0.05)], 2); }); }
      range(11, i => { const a = (i + 0.3) / 11 * TAU; k.box(W.stone, [sin(a) * r * 1.0, 0.485, -r + cos(a) * r * 1.0], [TAU * r / 11 * 0.98, 0.09, 0.2], 0.038, [k.jit(0.03), a, k.jit(0.03)], 2); }); k.lathe(M(0x4f4b48, 'stone'), [0, 0, -r], [[r * 0.93, 0.0], [r * 0.9, 0.47]], { seg: 20 }); k.lathe(M(0x3fa9c9, 'ice', { g: 0.9 }), [0, 0.36, -r], [[r * 0.92, 0], [0, 0.002]], { seg: 20 });
      const h = 1.42, b = { x: 0, y: h, z: -r + 0.14, w: r * 2.05, h: 0, d: 0.28, roof: { axis: 'z', s: 'shingle', len: 0.15, wide: 0.17, th: 0.045, rise: 0.62, over: 0.2, front: 0.26, sag: 0.08, prof: q => 0.62 * (1 - q) - 0.1 * sin(PI * min(q, 1)) + 0.05 * max(0, q - 0.8), c: W.planks, vw: 0.045, rw: 0.055 } }; for (const s of [-1, 1]) { k.tube(W.beam, [[s * r * 0.93, 0.3, -r], [s * r * 0.96, h + 0.1, -r]], 0.055, { sq: 1 }); k.tube(W.beam, [[s * r * 0.92, h - 0.26, -r + 0.02], [s * r * 0.72, h - 0.02, -r + 0.02]], 0.03, { sq: 1 }); } roof(k, W, b); k.box(W.beam, [0, h + 0.05, -r + 0.32], [r * 2.1, 0.07, 0.07], 0.018); k.box(W.beam, [0, h + 0.24, -r + 0.32], [0.07, 0.36, 0.06], 0.018); for (const s of [-1, 1]) k.tube(W.beam, [[s * r * 0.96, h + 0.02, -r], [s * r * 0.96, h + 0.05, -r + 0.36]], 0.035, { sq: 1, up: [0, 1, 0] });
      k.tube(W.trim, [[-r * 1.12, 0.93, -r], [r * 1.12, 0.93, -r]], 0.042); for (const x of [-0.04, -0.005, 0.03]) k.tube(W.rope, range2(9, i => [x, 0.93 + cos(i / 8 * TAU) * 0.055, -r + sin(i / 8 * TAU) * 0.055]), 0.016, { n: 1, seg: 5, cap: 0, up: [1, 0, 0] }); k.tube(W.rope, [[0.03, 0.9, -r + 0.05], [0.035, 0.72, -r + 0.05]], 0.012, { seg: 5 }); bucket(k, W, [0.035, 0.5, -r + 0.05], 0.85); k.tube(W.iron, [[r * 1.14, 0.93, -r], [r * 1.2, 0.93, -r], [r * 1.2, 0.8, -r], [r * 1.3, 0.8, -r]], 0.017, { n: 2, seg: 6 });
      bucket(k, W, [r * 0.86, 0, 0.1], 1.05, 1);
    },
    deck: (k, W, [x, w, h, z0, z1]) => { const n = round((z1 - z0) / 0.12); range(n, i => k.box(W.deck, [x, h - 0.03, z0 + (i + 0.5) * (z1 - z0) / n], [w + k.jit(0.02), 0.055, (z1 - z0) / n * 0.96], 0.016, [0, k.jit(0.004), k.jit(0.004)])); k.box(W.beam, [x, h - 0.09, z1 - 0.02], [w - 0.03, 0.075, 0.06], 0.016); const m = round(w / 0.42); range(m + 1, i => k.tube(W.beam, [[x - w / 2 + 0.06 + i * (w - 0.12) / m, -0.02, z1 - 0.07], [x - w / 2 + 0.06 + i * (w - 0.12) / m, h - 0.06, z1 - 0.07]], 0.05, { seg: 9 })); k.box(M(0x15201c, 'clay'), [x, h / 2 - 0.05, z1 - 0.3], [w - 0.1, h - 0.1, 0.1], 0.01); },
    rail: (k, W, [x0, x1, y, z, n]) => { range(n, i => { const x = lerp(x0, x1, i / (n - 1)); k.tube(W.beam, [[x, y - 0.02, z], [x + k.jit(0.01), y + 0.34, z]], 0.032, { seg: 8 }); k.tube(W.rope, range2(6, j => [x + cos(j / 5 * TAU) * 0.036, y + 0.27, z + sin(j / 5 * TAU) * 0.036]), 0.012, { n: 1, seg: 5, cap: 0, up: [0, 1, 0] }); }); for (const h of [0.27, 0.14]) range(n - 1, i => { const a = lerp(x0, x1, i / (n - 1)), b = lerp(x0, x1, (i + 1) / (n - 1)); k.tube(W.rope, [[a, y + h, z + 0.01], [(a + b) / 2, y + h - 0.05, z + 0.02], [b, y + h, z + 0.01]], 0.014, { seg: 6 }); }); },
    frond: (k, W, [x, y, z, len, n, spread]) => range(n, i => { const a = lerp(-1, 1, n > 1 ? i / (n - 1) : 0.5) * (spread || 1.4) + k.jit(0.15); leaf(k, k.pick(W.leaves), [x, y, z], len * (0.8 + k.rnd() * 0.35), len * 0.42, a, 0.95 + k.jit(0.25), 0.75); }),
    vine: (k, W, [x, y, z, l]) => { const s = k.jit(0.05); k.tube(W.vine, [[x, y, z], [x + s, y - l * 0.5, z + 0.03], [x - s * 0.4, y - l, z + 0.02]], 0.011, { seg: 5, n: 3 }); range(ceil(l / 0.055), i => { const t = (i + 0.6) / ceil(l / 0.055), sd = i % 2 ? 1 : -1; k.blob(k.pick(W.leaves), [x + s * sin(t * PI) + sd * 0.03, y - l * t, z + 0.035], [0.036, 0.024, 0.014], { u: 4, v: 7, rot: [0, 0, sd * 0.5] }); }); },
    shroom: (k, W, [x, z, s, y]) => { k.at([x, y || 0, z], () => { k.lathe(M(0xe9e2cf, 'clay'), [0, 0, 0], [[0.035 * s, 0], [0.024 * s, 0.07 * s], [0.026 * s, 0.12 * s], [0, 0.13 * s]], { seg: 9 }); k.lathe(W.shroom, [0, 0.1 * s, 0], [[0.02 * s, -0.005], [0.09 * s, -0.008], [0.095 * s, 0.015 * s], [0.07 * s, 0.06 * s], [0.03 * s, 0.085 * s], [0, 0.088 * s]], { seg: 12 }); }); k.light([x, (y || 0) + 0.16 * s, z + 0.08], W.shroomLight, 0.3 * s); },
    tank: (k, W, [x, z, r, h]) => { k.lathe(W.panels[0], [x, 0.05, z], [[r * 0.5, 0], [r * 0.92, 0.03], [r, 0.1], [r, h - 0.12], [r * 0.85, h - 0.03], [r * 0.4, h], [0, h + 0.005]], { seg: 18 }); for (const y of [0.24, h - 0.16]) k.lathe(W.accent, [x, y, z], [[r * 0.98, -0.025], [r * 1.03, -0.018], [r * 1.03, 0.018], [r * 0.98, 0.025]], { seg: 18 }); k.lathe(W.iron, [x, h + 0.04, z], [[0.05, 0], [0.05, 0.05], [0.03, 0.06], [0, 0.062]], { seg: 8 }); for (const s of [-1, 1]) k.box(W.iron, [x + s * r * 0.7, 0.06, z + r * 0.4], [0.05, 0.13, 0.05], 0.015); },
    tunnel: (k, W, [x, w, h, z0, z1]) => {                           // the airlock porch, ribbed
      const pts = arch(w, h, w * 0.42, 12); k.plate(W.panels[0], pts.map(p => [p[0] + x, p[1]]), z1 - 0.03, z1 - z0, 0.05); const rib = (z, g, c, r) => k.tube(c, [[x + w / 2 + g, 0, z], ...arch(w + g * 2, h + g, w * 0.42 + g, 10).slice(2).map(p => [p[0] + x, p[1], z]), [x - w / 2 - g, 0, z]], r, { sq: 1, n: 1 }); rib(z1 - 0.02, 0.0, W.shell, 0.06); rib(z1 - 0.22, 0.01, W.accent, 0.035); rib(z1 - 0.4, 0.01, W.shell, 0.045);
    },
    beacon: (k, W, [x, y, z]) => { k.tube(W.iron, [[x, y, z], [x, y + 0.3, z]], 0.016, { seg: 6 }); k.blob(M(0xff5a48, 'glow', { glow: 1, j: 0 }), [x, y + 0.32, z], [0.035, 0.035, 0.035], { u: 5, v: 8 }); k.light([x, y + 0.32, z + 0.1], [1, 0.25, 0.18], 0.3); },
    solar: (k, W, [x, z, a]) => { k.tube(W.iron, [[x, 0, z], [x, 0.42, z]], 0.03); k.at([x, 0.5, z], () => { k.box(W.shell, [0, 0, 0], [0.52, 0.36, 0.035], 0.02); range(4, i => range(2, j => k.box(M(0x2e5f8f, 'metal', { g: 0.9, wear: 0.1 }), [(i - 1.5) * 0.12, (j - 0.5) * 0.155, 0.018], [0.11, 0.14, 0.014], 0.006))); }, [-0.75, a || 0, 0]); },
    vane: (k, W, [x, y, z]) => { k.tube(W.iron, [[x, y, z], [x, y + 0.34, z]], 0.013, { seg: 6 }); k.tube(W.iron, [[x - 0.15, y + 0.2, z], [x + 0.15, y + 0.2, z]], 0.01, { seg: 5 }); k.plate(W.brass, [[x + 0.03, y + 0.3], [x + 0.15, y + 0.34], [x + 0.17, y + 0.44], [x + 0.11, y + 0.41], [x + 0.03, y + 0.42], [x - 0.02, y + 0.52], [x - 0.07, y + 0.5], [x - 0.11, y + 0.45], [x - 0.05, y + 0.44], [x - 0.05, y + 0.35]], z + 0.012, 0.024, 0.006); },
    turret: (k, W, [x, z, r, h, rise]) => {                          // round stone tower with a cone roof
      const rows = round(h / 0.16); range(rows, i => { const n = 12, y = (i + 0.5) * h / rows; range(n, j => { const a = (j + (i % 2) * 0.5) / n * TAU; if (cos(a) < -0.3) return; k.box(k.pick(W.towers), [x + sin(a) * r, y, z + cos(a) * r], [TAU * r / n * 0.99, h / rows * 0.98, 0.12], 0.034, [0, a, k.jit(0.02)], 2); }); }); k.lathe(M(0x6d6258, 'stone'), [x, 0, z], [[r, 0], [r, h]], { seg: 18 });
      k.lathe(W.beam, [x, h, z], [[r * 1.0, -0.04], [r * 1.12, -0.03], [r * 1.12, 0.03], [r, 0.04]], { seg: 22 }); const R = r * 1.3, C = t => [R * (1 - t) * (1 + 0.16 * sin(PI * t) * -1), h - 0.03 + rise * t], m = 7; k.lathe(M(tint(W.roof[0].c, -0.4), 'wood'), [x, 0, z], range2(8, i => { const c = C(i / 7); return [c[0] * 0.95, c[1]]; }), { seg: 20 });
      range(m, i => { const c = C((i + 0.4) / m), n = max(5, round(c[0] * TAU / 0.17)), sl = Math.atan2(rise, R); range(n, j => { const a = (j + (i % 2) * 0.5) / n * TAU; if (cos(a) < -0.4) return; k.at([x + sin(a) * c[0], c[1], z + cos(a) * c[0]], () => k.box(k.pick(W.roof), [0, 0, 0.012], [c[0] * TAU / n * 0.97, hypot(rise, R) / m * 1.4, 0.045], 0.022, [-(PI / 2 - sl) - 0.13, 0, k.jit(0.03)]), [0, a, 0]); }); }); k.lathe(W.brass, [x, h + rise - 0.05, z], [[0.06, -0.03], [0.055, 0.02], [0.025, 0.05], [0.035, 0.085], [0.02, 0.12], [0, 0.17]], { seg: 10 });
    },
    balcony: (k, W, [x, y, z, w]) => { k.box(W.trim, [x, y, z + 0.13], [w, 0.06, 0.28], 0.018); range(3, i => k.box(W.beam, [x + (i - 1) * w * 0.4, y - 0.07, z + 0.08], [0.06, 0.1, 0.2], 0.018)); k.box(W.trim, [x, y + 0.26, z + 0.25], [w + 0.03, 0.05, 0.06], 0.016); range(7, i => k.tube(W.trim, [[x + (i / 6 - 0.5) * (w - 0.05), y + 0.02, z + 0.25], [x + (i / 6 - 0.5) * (w - 0.05), y + 0.25, z + 0.25]], 0.017, { sq: 1 })); },
    hay: (k, W, [x, z, s]) => { k.box(M(0xe2b955, 'thatch'), [x, s * 0.36, z], [s * 1.25, s * 0.72, s * 0.8], 0.06, [0, k.jit(0.2), 0], 2); for (const q of [-1, 1]) k.box(W.rope, [x + q * s * 0.3, s * 0.36, z], [0.024, s * 0.75, s * 0.84], 0.01); },
    ivy: (k, W, [x, y0, y1, z, w]) => range(round((y1 - y0) * 26), i => { const t = k.rnd(), y = lerp(y0, y1, t), q = w * (1 - t * 0.6); k.blob(i % 4 ? W.leaf : W.leaf2, [x + k.jit(q), y, z + 0.03 + k.rnd() * 0.03], [0.045, 0.04, 0.026], { n: 0.5, u: 4, v: 7, rot: [0, 0, k.jit(1)] }); }),
    clock: (k, W, [x, y, z, r]) => { k.at([x, y, z], () => { k.lathe(W.trim, [0, 0, 0], [[r * 1.22, 0], [r * 1.22, 0.05], [r, 0.075], [r, 0.03]], { rot: [PI / 2, 0, 0], seg: 28 }); k.lathe(M(0xfaf0da, 'clay'), [0, 0, 0.03], [[r, 0], [r, 0.02], [0, 0.024]], { rot: [PI / 2, 0, 0], seg: 28 }); range(12, i => { const a = i / 12 * TAU; k.blob(W.ink, [sin(a) * r * 0.8, cos(a) * r * 0.8, 0.058], [0.016, 0.016, 0.008].map(v => i % 3 ? v : v * 1.5), { u: 4, v: 6 }); }); k.box(W.ink, [0.045, 0.055, 0.066], [0.03, r * 0.6, 0.014], 0.006, [0, 0, -0.7]); k.box(W.ink, [-0.02, 0.09, 0.07], [0.022, r * 0.72, 0.014], 0.006, [0, 0, 0.2]); k.blob(W.brass, [0, 0, 0.072], [0.03, 0.03, 0.014], { u: 5, v: 8 }); }); k.light([x, y, z + 0.2], W.lamp, 0.5); },
    belfry: (k, W, [x, y, z]) => {                                   // a bell under a little copper roof, on the ridge
      const cu = M(0x5f9f8e, 'metal', { g: 0.4, wear: 0.3 }); k.box(W.beam, [x, y - 0.06, z], [0.46, 0.22, 0.46], 0.03); for (const a of [-1, 1]) for (const b of [-1, 1]) k.tube(W.beam, [[x + a * 0.17, y, z + b * 0.17], [x + a * 0.17, y + 0.4, z + b * 0.17]], 0.034, { sq: 1 }); k.lathe(W.brass, [x, y + 0.12, z], [[0.13, 0], [0.11, 0.05], [0.08, 0.17], [0.03, 0.22], [0, 0.23]], { seg: 14 });
      k.lathe(cu, [x, y + 0.38, z], [[0.36, 0], [0.37, 0.04], [0.24, 0.17], [0.12, 0.36], [0.04, 0.58], [0, 0.6]], { seg: 20 }); k.blob(W.brass, [x, y + 1.0, z], [0.05, 0.05, 0.05], { u: 6, v: 9 });
    },
    mug: (k, W, [x, y, z]) => { k.tube(W.beam, [[x - 0.1, y, z], [x + 0.46, y + 0.05, z]], 0.034); k.tube(W.beam, [[x - 0.02, y - 0.3, z - 0.02], [x + 0.2, y - 0.01, z]], 0.022, { sq: 1 }); for (const s of [-1, 1]) k.tube(W.rope, [[x + 0.3 + s * 0.09, y + 0.03, z], [x + 0.3 + s * 0.09, y - 0.13, z]], 0.012, { seg: 5 }); k.at([x + 0.3, y - 0.42, z], () => { k.lathe(W.crate, [0, 0, 0], [[0, 0], [0.14, 0], [0.15, 0.02], [0.15, 0.27], [0.12, 0.27], [0.12, 0.24]], { seg: 16 }); for (const h of [0.06, 0.21]) k.lathe(W.iron, [0, h, 0], [[0.15, -0.02], [0.162, -0.015], [0.162, 0.015], [0.15, 0.02]], { seg: 16 }); k.tube(W.crate, [[0.14, 0.05, 0], [0.24, 0.07, 0], [0.24, 0.2, 0], [0.14, 0.22, 0]], 0.028); k.blob(M(0xfaf0da, 'clay'), [0, 0.28, 0], [0.145, 0.06, 0.145], { n: 0.3, f: 5 }); }); },
    festoon: (k, W, [x, y, z]) => { const n = 9, p = t => [lerp(-x, x, t), y - 0.16 * sin(PI * ((t * 2) % 1 || (t ? 1 : 0))), z]; k.tube(W.rope, range2(17, i => p(i / 16)), 0.012, { n: 1, seg: 5 }); range(n, i => { const c = [0xffc24a, 0xff8a5a, 0xf4e3bd][i % 3], q = p((i + 0.5) / n); k.blob(M(c, 'glow', { glow: 0.8, j: 0 }), [q[0], q[1] - 0.05, q[2]], [0.042, 0.052, 0.042], { u: 6, v: 9 }); if (i % 3 === 1) k.light([q[0], q[1] - 0.05, q[2] + 0.1], AMBER, 0.5); }); },
  };
  function anvil(k, m, s) { k.box(m, [0, 0.03 * s, 0], [0.3 * s, 0.07 * s, 0.2 * s], 0.02 * s); k.box(m, [0, 0.11 * s, 0], [0.16 * s, 0.13 * s, 0.13 * s], 0.03 * s); k.box(m, [0.03 * s, 0.215 * s, 0], [0.4 * s, 0.11 * s, 0.17 * s], 0.025 * s, null, 2); k.tube(m, [[-0.14 * s, 0.225 * s, 0], [-0.26 * s, 0.24 * s, 0], [-0.37 * s, 0.262 * s, 0]], t => (0.06 - t * 0.05) * s, { seg: 8, up: [0, 1, 0] }); }
  function bucket(k, W, p, s, full) { k.at(p, () => { const h = 0.19 * s, r = 0.1 * s; k.lathe(W.crate, [0, 0, 0], [[0, 0.005], [r * 0.8, 0.0], [r * 0.84, 0.015], [r * 1.02, h * 0.97], [r * 0.99, h], [r * 0.88, h], [r * 0.86, h - 0.03], [0, h - 0.035]], { seg: 12 }); for (const y of [0.25, 0.75]) k.lathe(W.iron, [0, h * y, 0], [[r * (0.82 + y * 0.18), -0.015], [r * (0.9 + y * 0.16), -0.01], [r * (0.9 + y * 0.17), 0.01], [r * (0.84 + y * 0.18), 0.015]], { seg: 12 }); if (full) k.lathe(M(0x49b4d2, 'ice', { g: 0.9 }), [0, h - 0.022, 0], [[r * 0.88, 0], [0, 0.002]], { seg: 12 }); k.tube(W.rope, range2(7, i => [cos(i / 6 * PI) * r, h - 0.02 + sin(i / 6 * PI) * r * 1.25, 0]), 0.011, { seg: 5, n: 2 }); }); }

  // ── worlds: the materials every building of a world is made from ────────
  const base = { iron: M(0x4a4a50, 'metal'), brass: M(0xe0a63c, 'metal', { g: 0.85 }), rope: M(0xcfae74, 'cloth'), lamp: AMBER, hotLight: [1, 0.4, 0.13], glass: M(0xffb43c, 'glass', { j: 0.02 }), bloom: [0xf2789f, 0xffffff, 0xf7c34a, 0xb98be0], leaf: M(0x6ea73a, 'leaf'), leaf2: M(0x88bf4a, 'leaf'), crate: M(0xa9713e, 'wood'), ink: M(0x3b2417, 'clay', { j: 0 }), sign: M(0xb9824c, 'wood') };
  const WORLDS = {
    mira: { ...base, wall: M(0xf3dfb6, 'plaster'), beam: M(0x8d5a33, 'wood'), trim: M(0x9c653a, 'wood'), door: M(0xa8683a, 'wood'), stone: M(0xb3a596, 'stone', { j: 0.13 }), towers: [M(0xc2b3a0, 'stone', { j: 0.09 }), M(0xb0a08f, 'stone', { j: 0.09 })], roof: [0xdb6a36, 0xe0733c, 0xd26230, 0xe47f47].map(c => M(c, 'clay', { g: 0.3, wear: 0.6, j: 0.055 })), planks: [0xb9804a, 0xa9713e, 0xc48c55].map(c => M(c, 'wood')), logs: [0x8a6443, 0x7b5739, 0x99714c].map(c => M(c, 'wood')),
      blocks: [0xcdbfa9, 0xbfb09a, 0xd8cbb6].map(c => M(c, 'stone', { j: 0.05 })), blocks2: [0x9a8c7e, 0x8c7f73, 0xa79a8b].map(c => M(c, 'stone')), steel: M(0x8f949a, 'metal', { g: 0.7, wear: 0.4 }), handle: M(0xa8683a, 'wood'), fire: M(0xff7a1c, 'glow', { glow: 0.8, j: 0 }), ember: M(0xff6a1e, 'glow', { glow: 0.95, j: 0.1 }), coal: M(0x35302f, 'stone', { g: 0.5 }) },
    cinder: { ...base, wall: M(0xe8501c, 'glow', { glow: 0.6, j: 0 }), blocks: [0x38333a, 0x302c33, 0x423c42].map(c => M(c, 'stone', { g: 0.4 })), blocks2: [0x857a74, 0x776c67, 0x938680].map(c => M(c, 'stone')), panels: [0x37323a, 0x2f2b32].map(c => M(c, 'metal', { g: 0.5 })), stone: M(0x6a605d, 'stone', { j: 0.12 }), step: M(0x7d716c, 'stone'), beam: M(0x7a4a2c, 'wood'), trim: M(0x7f868f, 'metal', { wear: 0.3 }), steel: M(0x9299a2, 'metal', { g: 0.8, wear: 0.25 }), door: M(0x4a434a, 'metal', { g: 0.6 }), roof: [0x37323a, 0x2d292f, 0x413b43].map(c => M(c, 'metal', { g: 0.5 })), hot: M(0xff4a1c, 'glow', { glow: 1, j: 0 }), fire: M(0xff7a1c, 'glow', { glow: 0.8, j: 0 }), ember: M(0xff6a1e, 'glow', { glow: 0.95, j: 0.1 }), coal: M(0x2a2529, 'stone', { g: 0.5 }), handle: M(0xb0522c, 'wood'), sign: M(0x5a3a28, 'wood'), glass: M(0xff8a2a, 'glass'), lamp: [1, 0.48, 0.16], crate: M(0x80502f, 'wood') },
    sorn: { ...base, wall: M(0xe8bd85, 'plaster'), beam: M(0x7e5333, 'wood'), trim: M(0x8f5f39, 'wood'), door: M(0x4f9088, 'wood'), stone: M(0xc79e72, 'stone', { j: 0.12 }), step: M(0xbfa588, 'stone'), roof: [M(0xb55a30, 'rust'), M(0x7d8794, 'metal', { wear: 0.8 }), M(0xc96b38, 'rust', { ribs: 1 }), M(0x98a2ab, 'metal', { wear: 0.8, ribs: 1 }), M(0xa34e2c, 'rust')], ground: M(0xf0cd8c, 'plaster', { j: 0.02 }), hull: M(0xd9d5ca, 'metal', { wear: 0.9, g: 0.5 }), stripe: M(0xd8562c, 'metal', { g: 0.5 }), panels: [M(0xcfcabd, 'metal', { wear: 0.9 })], leaf: M(0x9db04c, 'leaf'), sign: M(0xc48f56, 'wood') },
    dusk: { ...base, wall: M(0xb98a62, 'wood'), logs: [0xa86f43, 0x986139, 0xb37a4b].map(c => M(c, 'wood')), beam: M(0x6b4329, 'wood'), trim: M(0x7c4f30, 'wood'), door: M(0x3f7084, 'wood'), stone: M(0x8d94a3, 'stone', { j: 0.12 }), roof: [0x8a4b3c, 0x6d6478, 0x7a5a5c, 0x985443].map(c => M(c, 'clay', { wear: 0.8 })), ground: SNOW, fir: M(0x3f7a4d, 'leaf'), bloom: [0xe2574c, 0xffffff, 0xf0a24a], leaf: M(0x4d8a55, 'leaf'), glass: M(0xffb640, 'glass') },
    vesper: { ...base, wall: M(0x26343b, 'metal', { g: 0.4, wear: 0.1 }), panels: [0x2b3c44, 0x243239, 0x32454d].map(c => M(c, 'metal', { g: 0.45, wear: 0.15 })), beam: M(0xa7683a, 'wood'), trim: M(0xb7773f, 'wood'), deck: M(0xa56f42, 'wood', { j: 0.12 }), door: M(0xb0652f, 'wood'), stone: M(0x59676a, 'stone'), step: M(0x9a6439, 'wood'), roof: [0x25343c, 0x2c3f47, 0x1f2c33].map(c => M(c, 'metal', { g: 0.5, wear: 0.15 })), steel: M(0xb9c2c6, 'metal', { g: 0.85, wear: 0.15 }), leaves: [0x3f9a4a, 0x57b054, 0x2f8450, 0x79c25a].map(c => M(c, 'leaf')), leaf: M(0x4ba04c, 'leaf'), vine: M(0x3b6e35, 'leaf'), moss: M(0x6fae45, 'leaf'), bloom: [0xff6f91, 0xff9a4d, 0xf4d35e], shroom: M(0x4fe3d0, 'glow', { glow: 0.75, j: 0.02 }), shroomLight: [0.2, 0.95, 0.85], hot: M(0xff4a5c, 'glow', { glow: 1, j: 0 }), hotLight: [1, 0.22, 0.3] },
    selene: { ...base, wall: M(0xf0eee7, 'metal', { g: 0.45, wear: 0 }), panels: [0xe6e4dc, 0xdcdad3, 0xebe9e2].map(c => M(c, 'metal', { g: 0.5, wear: 0 })), shell: M(0xb9bfbd, 'metal', { g: 0.6, wear: 0.05 }), accent: M(0x86c79a, 'metal', { g: 0.5, wear: 0 }), iron: M(0x6b7577, 'metal', { g: 0.7 }), door: M(0xf0eee7, 'metal', { g: 0.5, wear: 0 }), trim: M(0xb9bfbd, 'metal'), stone: M(0xc3cac6, 'stone'), step: M(0xaab3b0, 'metal', { wear: 0.1 }), crate: M(0xdedcd4, 'metal', { wear: 0.1 }), glass: M(0xffcf6e, 'glass'), lamp: [1, 0.78, 0.42], leaf: M(0x62b56a, 'leaf') },
  };

  // ── buildings ───────────────────────────────────────────────────────────
  // Units are hero heights. x is measured from the door, z = 0 is the front edge of the
  // footprint, walls stand a little behind it. fw, fh: footprint in tiles; left: tiles left of the door.
  const clays = (...l) => l.map(c => M(c, 'clay', { g: 0.3, wear: 0.6, j: 0.055 })), MUSTARD = clays(0xd9a441, 0xcf9838, 0xe3b255), PLUM = clays(0xa8485a, 0x9b3f52, 0xb45566), SLATE = clays(0x6d6a72, 0x625f68, 0x7a777e), MOSS = clays(0x8f9a4c, 0x7f8c42, 0xa3a858);
  const gambrel = q => q < 0.62 ? 0.78 - q * 0.52 : 0.4576 - (q - 0.62) * 1.204;
  const DEFS = {
    mira_house_1: { world: 'mira', name: 'Farmhouse', level: 1, sprite: 'bldg_town_house', w: 2.6, fw: 3, fh: 2, left: 1, seed: 7,
      blocks: [{ x: 0, w: 2.0, h: 1.5, d: 1.5, wall: 'timber', posts: [-0.45, 0.45], braces: [[-0.92, 0.3, -0.55, 0.62], [0.92, 0.3, 0.55, 0.62]], windows: [{ x: -0.71, y: 0.98, w: 0.27, h: 0.34 }, { x: 0.71, y: 0.98, w: 0.27, h: 0.34, box: 1 }],
        roof: { axis: 'x', s: 'shingle', rise: 0.98 }, dormers: [{ x: 0.36, t: 0.66 }], chimney: { x: -0.62, z: -0.95, y0: 1.9, y1: 2.72 } }],
      door: { s: 'plank' }, props: [['steps', 0, 0.0, 0.66, 1, 0.07], ['tuft', -0.98, 0.06], ['tuft', 0.52, 0.05, 0.1, 4], ['barrel', -0.98, 0.1, 0.85], ['bush', 1.0, 0.02, 0.15], ['lantern', 0.475, 1.3, 0.12, 0.12]] },
    mira_house_2: { world: 'mira', name: 'Farmhouse', level: 2, sprite: 'bldg_town_house', w: 2.6, fw: 3, fh: 2, left: 1, seed: 21,
      blocks: [{ x: 0, w: 2.1, h: 1.62, d: 1.6, wall: 'timber', posts: [-0.5, 0.5], windows: [{ x: -0.77, y: 0.98, w: 0.28, h: 0.4, box: 1 }, { x: 0.77, y: 0.98, w: 0.28, h: 0.4, box: 1 }], roof: { axis: 'x', s: 'shingle', rise: 1.02 }, chimney: { x: 0.74, z: -1.0, y0: 1.9, y1: 2.98, w: 0.3 }, dormers: [{ x: -0.78, t: 0.7, w: 0.4, ww: 0.17 }] },
        { x: 0.0, z: 0.02, y: 1.52, w: 1.08, h: 0.66, d: 1.2, wall: 'timber', base: 0, beam: 0.08, braces: [[-0.46, 0.1, -0.28, 0.52], [0.46, 0.1, 0.28, 0.52]], windows: [{ x: 0, y: 1.9, w: 0.34, h: 0.36, shut: M(0x4f8f8a, 'wood') }], roof: { axis: 'z', s: 'shingle', rise: 0.62, over: 0.1, front: 0.1 } }],
      door: { s: 'plank', pane: 1 }, props: [['porch', 0, 1.02, 1.4, 0.24], ['steps', 0, 0.02, 0.76, 2, 0.12], ['lantern', -0.5, 1.33, 0.26], ['ivy', 1.0, 0.1, 1.45, -0.04, 0.09], ['bloom', -0.92, 0.1, 0.16], ['bloom', 0.86, 0.12, 0.14], ['barrel', 0.6, 0.12, 0.7]] },
    mira_house_3: { world: 'mira', name: 'Farmhouse', level: 3, sprite: 'bldg_town_house', w: 2.6, fw: 4, fh: 2, left: 1, seed: 33,
      blocks: [{ x: -0.1, w: 1.9, h: 1.66, d: 1.6, wall: 'timber', posts: [-0.5, 0.5], windows: [{ x: -0.77, y: 1.0, w: 0.28, h: 0.42, box: 1 }], roof: { axis: 'x', s: 'shingle', rise: 1.15 }, chimney: { x: -0.8, z: -1.0, y0: 1.9, y1: 3.2, w: 0.32 }, dormers: [{ x: -0.8, t: 0.72, w: 0.4, ww: 0.17 }] },
        { x: 0.0, z: 0.02, y: 1.56, w: 1.14, h: 0.86, d: 1.2, wall: 'timber', base: 0, beam: 0.08, windows: [{ x: 0, y: 2.03, w: 0.4, h: 0.46, s: 'arch', shut: M(0x4f8f8a, 'wood') }], roof: { axis: 'z', s: 'shingle', rise: 0.7, over: 0.1, front: 0.12 } }],
      door: { s: 'arch', w: 0.68, h: 1.28, pane: 0, c: M(0x3f8680, 'wood') },
      props: [['turret', 1.22, -0.46, 0.45, 2.24, 1.05], ['towerwin', 1.22, 0.0], ['balcony', 0, 1.6, 0.0, 1.0], ['steps', 0, 0.02, 0.9, 2, 0.12], ['lantern', -0.52, 1.36, 0.14, 0.14], ['lantern', 0.52, 1.36, 0.14, 0.14], ['ivy', 0.66, 0.1, 1.55, -0.02, 0.1], ['ivy', -1.02, 0.1, 1.1, -0.04, 0.08], ['bloom', -0.88, 0.12, 0.17], ['bloom', 0.72, 0.12, 0.15], ['bloom', 1.52, 0.1, 0.17], ['tuft', 1.08, 0.12], ['vane', 0, 3.2, -0.3]] },
    mira_barn: { world: 'mira', name: 'Barn', sprite: 'bldg_barn', w: 3.2, fw: 3, fh: 2, left: 1, seed: 5,
      blocks: [{ x: 0, w: 2.2, h: 1.42, d: 1.7, wall: 'board', c: M(0xc93a2c, 'wood', { j: 0.09, wear: 0.4 }), windows: [{ x: -0.8, y: 0.92, w: 0.26, h: 0.3, frame: M(0xf5ecda, 'wood') }, { x: 0.8, y: 0.92, w: 0.26, h: 0.3, frame: M(0xf5ecda, 'wood') }],
        roof: { axis: 'z', s: 'gambrel', rise: 0.78, prof: gambrel, parts: [[0, 0.555], [0.555, 1]], over: 0.13, front: 0.13, sag: 0.05, trim: M(0xf5ecda, 'wood'), vw: 0.07, rw: 0.055, c: [0xb23429, 0xa52d25, 0xbd3d30].map(c => M(c, 'metal', { g: 0.35, wear: 0.4 })) } }],
      door: { s: 'barn', w: 1.0, h: 1.24, c: M(0xb93326, 'wood', { j: 0.08 }), frame: M(0xf5ecda, 'wood') },
      props: [['loft', 0, 1.78], ['corner', 1.1, 1.42], ['hay', 0.92, 0.16, 0.34], ['hay', -0.98, 0.14, 0.3], ['tuft', -0.62, 0.08], ['tuft', 1.18, 0.1, 0.16], ['lantern', 0, 1.6, 0.16, 0.14]] },
    mira_well: { world: 'mira', name: 'Well', sprite: 'way_well', h: 78, fw: 1, fh: 1, left: 0, seed: 9, blocks: [], props: [['well', 0.4], ['tuft', -0.42, 0.06, 0.14], ['tuft', 0.2, 0.1, 0.1, 4], ['rock', -0.3, 0.1, 0.07]] },
    // The town: built for the turned camera (land_pieces.js), each with a roof of its own to be known by.
    mira_hall: { world: 'mira', name: 'Town Hall', w: 3.4, fw: 5, fh: 2, left: 2, seed: 61,
      blocks: [{ x: 0, w: 2.9, h: 1.62, d: 1.26, wall: 'block', windows: [-1.12, -0.7, 0.7, 1.12].map(x => ({ x, y: 1.0, w: 0.26, h: 0.62, s: 'arch' })), c: M(0xb5a68f, 'stone'), holes: [[-0.52, 0.52, -1, 1.42]], roof: { axis: 'x', s: 'shingle', rise: 0.86, over: 0.14, dip: 0 } },
        { x: 0, z: 0.04, y: 1.5, w: 1.16, h: 1.2, d: 1.1, wall: 'timber', base: 0, beam: 0.09, rails: [0.24], roof: { axis: 'z', s: 'shingle', rise: 0.7, over: 0.12, front: 0.12 } }],
      door: { s: 'arch', w: 0.82, h: 1.32, c: M(0x35658c, 'wood') }, props: [['steps', 0, 0.02, 1.2, 2, 0.14], ['clock', 0, 2.22, 0.07, 0.3], ['banner', -0.52, 1.5, 0.12, -0.52, 0.72, 0x35658c], ['banner', 0.52, 1.5, 0.12, 0.52, 0.72, 0x35658c], ['belfry', 0, 3.3, -0.55], ['lantern', -0.6, 1.02, 0.14, 0.14], ['lantern', 0.6, 1.02, 0.14, 0.14], ['bloom', -1.3, 0.1, 0.17], ['bloom', 1.3, 0.1, 0.17]] },
    mira_guild: { world: 'mira', name: 'Traders Guild', w: 2.6, fw: 3, fh: 2, left: 1, seed: 62,
      blocks: [{ x: 0, w: 1.98, h: 1.5, d: 1.3, wall: 'timber', c: M(0xf0d29a, 'plaster'), windows: [{ x: -0.68, y: 0.86, w: 0.4, h: 0.5 }, { x: 0.68, y: 0.86, w: 0.4, h: 0.5 }, { x: 0, y: 1.98, w: 0.36, h: 0.4, shut: M(0x4f8f8a, 'wood') }], roof: { axis: 'z', s: 'shingle', rise: 1.16, over: 0.16, front: 0.16, dip: 0.03, c: MUSTARD } }],
      door: { s: 'plank', w: 0.62, h: 1.2, c: M(0x3f8680, 'wood') }, props: [['steps', 0, 0.0, 0.7, 1, 0.07], ['awning', -0.68, 1.36, 0.05, 0.62, 0.36, [0xd8672f, 0xf4e3bd]], ['awning', 0.68, 1.36, 0.05, 0.62, 0.36, [0xd8672f, 0xf4e3bd]], ['hangsign', 0.96, 1.72, 0.1, 0.72, 'GUILD'], ['crate', -0.84, 0.14, 0.28], ['crate', -0.56, 0.16, 0.22], ['barrel', 0.82, 0.14, 0.9], ['lantern', 0, 1.5, 0.16, 0.16]] },
    mira_cantina: { world: 'mira', name: 'Cantina', w: 2.8, fw: 3, fh: 2, left: 1, seed: 63,
      blocks: [{ x: 0, w: 2.02, h: 1.44, d: 1.3, wall: 'timber', c: M(0xeec08a, 'plaster'), posts: [-0.46, 0.46], windows: [{ x: -0.72, y: 0.94, w: 0.34, s: 'round', b: 0.06 }, { x: 0.72, y: 0.94, w: 0.34, s: 'round', b: 0.06 }], roof: { axis: 'x', s: 'shingle', rise: 0.92, c: PLUM, front: 0.2 }, chimney: { x: 0.68, z: -0.9, y0: 1.7, y1: 2.72, w: 0.3 }, dormers: [{ x: -0.5, t: 0.6, w: 0.52, ww: 0.24 }] }],
      door: { s: 'arch', w: 0.72, h: 1.22, c: M(0xb8433a, 'wood') }, props: [['steps', 0, 0.0, 0.84, 1, 0.07], ['mug', 0.98, 1.6, 0.12], ['festoon', 1.0, 1.42, 0.2], ['barrel', -0.86, 0.16, 1.05], ['barrel', -0.52, 0.18, 0.8], ['tuft', 0.52, 0.08, 0.12], ['bloom', 0.88, 0.12, 0.15]] },
    mira_forge: { world: 'mira', name: 'Forge', w: 2.4, fw: 3, fh: 2, left: 1, seed: 64,
      blocks: [{ x: 0, w: 1.96, h: 1.46, d: 1.28, wall: 'block', stone: M(0x8c7f73, 'stone', { j: 0.1 }), windows: [{ x: 0.7, y: 0.96, w: 0.28, h: 0.32 }], c: M(0xa5968a, 'stone'), roof: { axis: 'x', s: 'shingle', rise: 0.78, c: SLATE, front: 0.16, dip: 0 }, holes: [[-1.0, -0.42, -1, 0.92], [-0.4, 0.4, -1, 1.28]], chimney: { x: -0.66, z: -0.5, y0: 1.3, y1: 2.84, w: 0.4, step: 1, c: M(0x9a8c7e, 'stone', { j: 0.1 }) } }],
      door: { s: 'plank', x: 0, w: 0.6, h: 1.2, c: M(0x7a4a2c, 'wood') }, props: [['hearth', -0.7, -0.08, 0.42, 0.62], ['steps', 0, 0.0, 0.7, 1, 0.07], ['anvil', 0.52, 0.24, 0.9], ['tools', 0.72, 0.7, 0.03], ['pile', -0.98, 0.18, 0.14, 'coal'], ['barrel', 0.94, 0.12, 0.8], ['lantern', 0.4, 1.26, 0.14, 0.14]] },
    mira_cottage_1: { world: 'mira', name: 'Cottage', w: 2.2, fw: 3, fh: 2, left: 1, seed: 65,
      blocks: [{ x: 0, w: 1.7, h: 1.36, d: 1.28, wall: 'timber', posts: [-0.42, 0.42], windows: [{ x: 0.63, y: 0.88, w: 0.26, h: 0.34, box: 1 }, { x: 0, y: 1.78, w: 0.26, h: 0.3 }], roof: { axis: 'z', s: 'shingle', rise: 1.08, over: 0.18, front: 0.16, dip: 0.01 }, chimney: { x: -0.46, z: -0.92, y0: 1.5, y1: 2.5, w: 0.26 } }],
      door: { s: 'plank', w: 0.58, h: 1.2, c: M(0x5d8a4a, 'wood') }, props: [['steps', 0, 0.0, 0.62, 1, 0.06], ['bush', -0.86, 0.06, 0.18], ['barrel', -0.6, 0.14, 0.75], ['lantern', 0.42, 1.16, 0.14, 0.14], ['tuft', 0.94, 0.08, 0.14]] },
    mira_cottage_2: { world: 'mira', name: 'Cottage', w: 2.2, fw: 3, fh: 2, left: 1, seed: 66,
      blocks: [{ x: 0, w: 1.84, h: 1.44, d: 1.28, wall: 'timber', c: M(0xf4e4c6, 'plaster'), braces: [[-0.84, 0.3, -0.5, 0.6], [0.84, 0.3, 0.5, 0.6]], windows: [{ x: -0.64, y: 0.88, w: 0.28, h: 0.32, box: 1 }, { x: 0.64, y: 0.88, w: 0.28, h: 0.32, box: 1 }], roof: { axis: 'x', s: 'shingle', rise: 0.96, c: MOSS, sag: 0.13 }, chimney: { x: 0.58, z: -0.9, y0: 1.5, y1: 2.42, w: 0.28 }, dormers: [{ x: -0.4, t: 0.62, w: 0.42, ww: 0.18 }] }],
      door: { s: 'arch', w: 0.6, h: 1.2, c: M(0xc8783a, 'wood') }, props: [['steps', 0, 0.0, 0.66, 1, 0.06], ['ivy', 0.88, 0.1, 1.15, -0.02, 0.09], ['bloom', -0.86, 0.1, 0.16], ['logs', 0.72, 0.14, 3], ['lantern', -0.42, 1.14, 0.14, 0.14]] },
    mira_cottage_3: { world: 'mira', name: 'Cottage', w: 2.3, fw: 3, fh: 2, left: 1, seed: 67,
      blocks: [{ x: -0.28, w: 1.36, h: 1.38, d: 1.28, wall: 'board', c: M(0x86a8ac, 'wood', { j: 0.05, wear: 0.4 }), windows: [{ x: -0.28, y: 1.78, w: 0.24, s: 'round' }, { x: -0.68, y: 0.86, w: 0.24, h: 0.34, box: 1 }], roof: { axis: 'z', s: 'shingle', rise: 0.98, over: 0.16, front: 0.16, c: PLUM } },
        { x: 0.68, z: -0.2, w: 0.66, h: 0.98, d: 1.0, wall: 'board', c: M(0x86a8ac, 'wood', { j: 0.05, wear: 0.4 }), windows: [{ x: 0.7, y: 0.66, w: 0.24, h: 0.28 }], roof: { axis: 'x', s: 'shingle', rise: 0.5, c: PLUM }, chimney: { x: 0.74, z: -0.8, y0: 1.1, y1: 1.9, w: 0.24 } }],
      door: { s: 'plank', w: 0.56, h: 1.2, c: M(0xf0e2c4, 'wood') }, props: [['steps', 0, 0.0, 0.62, 1, 0.06], ['bloom', 0.66, 0.02, 0.17], ['barrel', 0.95, 0.04, 0.75], ['tuft', -0.94, 0.08, 0.14], ['lantern', 0.4, 1.12, 0.14, 0.14]] },
    // Met by chance on wild land (content/wayside.js). passing: their pictures go once no land in use shows them.
    way_inn: { world: 'mira', name: 'Wayside inn', w: 2.8, fw: 3, fh: 2, left: 1, seed: 83, passing: 1,
      blocks: [{ x: 0, w: 2.2, h: 1.62, d: 1.55, wall: 'timber', c: M(0xe9c79a, 'plaster'), posts: [-0.52, 0.52], braces: [[-1.02, 0.3, -0.62, 0.62], [1.02, 0.3, 0.62, 0.62]], windows: [{ x: -0.78, y: 0.98, w: 0.3, h: 0.4, box: 1 }, { x: 0.78, y: 0.98, w: 0.3, h: 0.4, box: 1 }], roof: { axis: 'x', s: 'shingle', rise: 1.12, c: [0x4f7f86, 0x477279, 0x5a8c92].map(c => M(c, 'clay', { g: 0.3, wear: 0.6, j: 0.055 })) }, chimney: { x: -0.82, z: -1.0, y0: 1.9, y1: 3.1, w: 0.34 }, dormers: [{ x: -0.78, t: 0.7, w: 0.4, ww: 0.17 }, { x: 0.8, t: 0.7, w: 0.4, ww: 0.17 }] },
        { x: 0, z: 0.05, y: 1.54, w: 1.0, h: 0.62, d: 1.2, wall: 'timber', c: M(0xe9c79a, 'plaster'), base: 0, beam: 0.08, windows: [{ x: 0, y: 1.9, w: 0.4, h: 0.34, shut: M(0xc8542c, 'wood') }], roof: { axis: 'z', s: 'shingle', rise: 0.6, over: 0.1, front: 0.12, c: [0x4f7f86, 0x477279, 0x5a8c92].map(c => M(c, 'clay', { g: 0.3, wear: 0.6, j: 0.055 })) } }],
      door: { s: 'arch', w: 0.68, h: 1.26, c: M(0xc8542c, 'wood') }, props: [['steps', 0, 0.02, 0.86, 1, 0.08], ['lantern', -0.5, 1.34, 0.16, 0.16], ['lantern', 0.5, 1.34, 0.16, 0.16], ['hangsign', 1.14, 1.62, 0.14, 0.74, 'INN'], ['barrel', -0.98, 0.16, 0.9], ['barrel', -0.68, 0.2, 0.75], ['bloom', 0.74, 0.12, 0.15], ['crate', 1.06, 0.14, 0.24]] },
    way_hut: { world: 'mira', name: 'Hermit’s hut', w: 2.0, fw: 3, fh: 2, left: 1, seed: 87, passing: 1,
      blocks: [{ x: 0, w: 1.62, h: 1.24, d: 1.3, wall: 'board', c: M(0x9a7a54, 'wood', { j: 0.12, wear: 1 }), windows: [{ x: 0.55, y: 0.8, w: 0.26, s: 'round', frame: M(0x7c5a3a, 'wood') }], roof: { axis: 'z', s: 'shingle', rise: 1.12, over: 0.2, front: 0.22, sag: 0.09, trim: M(0x7c5a3a, 'wood'), c: [0x8f9a4c, 0x7f8c42, 0xa3a858, 0x957f48].map(c => M(c, 'clay', { g: 0.1, wear: 0.8, j: 0.08 })) }, chimney: { x: 0.5, z: -0.9, y0: 1.5, y1: 2.5, w: 0.26 } }],
      door: { s: 'arch', w: 0.58, h: 1.12, c: M(0x5d7a45, 'wood') }, props: [['steps', 0, 0.02, 0.66, 1, 0.06], ['ivy', -0.78, 0.1, 1.2, -0.02, 0.1], ['logs', -0.72, 0.16, 3, 1], ['lantern', -0.42, 1.2, 0.18], ['bush', 0.98, 0.0, 0.18], ['tuft', -1.02, 0.1, 0.14], ['tuft', 0.82, 0.18, 0.12]] },
    way_mill: { world: 'mira', name: 'Old mill', w: 2.6, fw: 3, fh: 2, left: 1, seed: 91, passing: 1,
      blocks: [{ x: 0, w: 1.8, h: 1.86, d: 1.5, wall: 'timber', posts: [-0.46, 0.46], rails: [1.3], windows: [{ x: 0.66, y: 0.94, w: 0.24, h: 0.32 }, { x: -0.62, y: 1.56, w: 0.22, h: 0.26 }], roof: { axis: 'z', s: 'shingle', rise: 1.1, over: 0.14, front: 0.12, sag: 0.05, c: [0xa3553a, 0x94492f, 0xb1654a].map(c => M(c, 'clay', { g: 0.2, wear: 0.9, j: 0.07 })) } }],
      door: { s: 'plank', c: M(0x7d6248, 'wood') }, props: [['steps', 0, 0.0, 0.7, 1, 0.07], ['ivy', 0.86, 0.1, 1.5, -0.02, 0.1], ['hay', -0.98, 0.12, 0.3], ['tuft', 0.6, 0.1, 0.16], ['tuft', -0.62, 0.12, 0.13], ['rock', 1.06, 0.12, 0.12], ['lantern', -0.44, 1.3, 0.12, 0.12]],
      draw(k, W) { rocks(k, W.stone, -0.92, -0.36, 0, 0.42, 0.06, 0.18); rocks(k, W.stone, 0.36, 0.92, 0, 0.42, 0.06, 0.18); k.tube(W.beam, [[0, 2.36, -0.3], [0, 2.4, 0.26]], 0.09, { sq: 1, up: [0, 1, 0] }); },
      turn: { id: 'way_mill_turn', world: 'mira', seed: 91, air: true, passing: 1, at: [0, 2.4, 0.34], rate: 0.12, draw(k, W) { k.lathe(W.iron, [0, 0, 0], [[0.12, -0.05], [0.13, 0.03], [0.07, 0.08], [0, 0.1]], { rot: [PI / 2, 0, 0], seg: 14 }); const old = M(0x7d6248, 'wood', { wear: 1, j: 0.1 }), rag = M(0xd9c9a4, 'cloth', { j: 0.05 }); range(4, i => k.at([0, 0, 0], () => { const l = [1.3, 1.24, 0.9, 1.3][i]; k.tube(old, [[0, 0.05, 0], [0, l, 0]], 0.036, { sq: 1 }); if (i !== 2) { k.tube(old, [[0.3, 0.34, 0], [0.3, l - 0.04, 0]], 0.02, { sq: 1 }); range(5, j => k.box(old, [0.15, 0.36 + j * (l - 0.42) / 4, 0.014], [0.31, 0.03, 0.03], 0.008)); if (i !== 1) k.grid(rag, 8, 4, (u, v) => [0.02 + v * 0.28, 0.36 + u * (l - 0.42) * (0.62 + 0.3 * sin(v * 5 + i)), -0.015 + 0.03 * sin(u * PI) * sin(v * PI)]); } }, [0, 0, i * PI / 2 + 0.55])); } } },
    cinder_forge: { world: 'cinder', name: 'Foundry Forge', sprite: 'bldg_cinder_blacksmith', w: 2.3, fw: 3, fh: 2, left: 1, seed: 14,
      blocks: [{ x: 0, w: 2.1, h: 1.62, d: 1.4, wall: 'block', windows: [{ x: 0.76, y: 1.12, w: 0.36, h: 0.2, s: 'slit' }], roof: { s: 'flat', rise: 0.22, c: [0x37323a, 0x2f2b32, 0x413b43].map(c => M(c, 'metal', { g: 0.5 })), r: 0.05, deck: M(0x2a262b, 'stone') }, holes: [[-1.03, -0.45, -1, 0.86]], chimney: { x: -0.66, z: -0.42, y0: 1.55, y1: 3.0, w: 0.42, step: 1, c: M(0x877b75, 'stone', { j: 0.13 }), hot: M(0xff5a1c, 'glow', { glow: 1 }) } }],
      door: { s: 'iron', w: 0.66, h: 1.24 }, props: [['hearth', -0.74, -0.08, 0.42, 0.62], ['caps', [-1.05, 1.62, -0.04, 0.42], [1.05, 1.62, -0.04, 0.42]], ['strips', [0.0, 1.73, 0.06, 0.42], [0.62, 1.73, 0.06, 0.3], [-0.55, 1.73, 0.06, 0.3]], ['tools', 0.76, 0.84, -0.01], ['anvil', 0.86, 0.24, 0.85], ['steps', 0, 0.02, 0.8, 1, 0.07], ['pile', -1.08, 0.18, 0.14, 'coal'], ['basalt', [1.2, -0.1, 0.62, 0.11], [1.3, 0.06, 0.36, 0.1], [-1.24, -0.12, 0.7, 0.11], [1.13, 0.1, 0.22, 0.08]], ['cone', 0.35, -0.7]] },
    sorn_guild: { world: 'sorn', name: 'Salvage Guild', sprite: 'bldg_sorn_traders_guild', w: 3.0, fw: 3, fh: 2, left: 1, seed: 40,
      blocks: [{ x: 0, w: 2.15, h: 1.62, d: 1.35, wall: 'adobe', base: 0, windows: [{ x: 0.72, y: 0.96, w: 0.32, h: 0.34 }, { x: -0.78, y: 1.0, w: 0.28, s: 'round', bolts: 1, frame: M(0xb7bcc0, 'metal', { wear: 0.8 }), b: 0.07 }], roof: { axis: 'x', s: 'patch', rise: 0.72, front: 0.16, over: 0.1, sag: 0.06 } }],
      door: { s: 'plank', w: 0.62 }, props: [['fin', -0.62, 2.12, -0.62], ['dish', 0.72, 2.18, -0.6, 0.27, -0.35], ['hangsign', -1.12, 1.62, 0.12, -0.74, 'GUILD'], ['awning', 0, 1.52, 0.11, 0.92, 0.26, [0xd8672f, 0xf4e3bd]], ['steps', 0, 0.02, 0.72, 1, 0.07], ['crate', 0.72, 0.16, 0.28], ['crate', 1.02, 0.14, 0.24], ['crate', 0.76, 0.14, 0.2, 0.28], ['barrel', -0.62, 0.16, 0.85], ['barrel', -0.94, 0.12, 1.0], ['banner', 1.12, 1.6, 0.12, 0.58, 0.72, 0x7c9a4a], ['drift', -0.8, 0.1, 0.9, 0.07], ['drift', 0.9, 0.12, 0.8, 0.06], ['tuft', 0.46, 0.2, 0.13], ['tuft', -1.16, 0.18, 0.16], ['lantern', -0.5, 1.1, 0.14, 0.14]] },
    dusk_cottage: { world: 'dusk', name: 'Cottage', sprite: 'bldg_dusk_town_house', w: 2.4, fw: 3, fh: 2, left: 1, seed: 52,
      blocks: [{ x: 0, w: 1.86, h: 1.4, d: 1.4, wall: 'log', windows: [{ x: -0.66, y: 0.92, w: 0.27, h: 0.34, box: 1 }, { x: 0.66, y: 0.92, w: 0.27, h: 0.34, box: 1 }, { x: 0, y: 1.98, w: 0.24, h: 0.28 }], roof: { axis: 'z', s: 'shingle', rise: 1.3, over: 0.2, front: 0.16, vw: 0.06, snow: { th: 0.13, to: 0.72, wide: 1.08 } }, chimney: { x: 0.52, z: -0.95, y0: 1.8, y1: 2.85, w: 0.28, snow: 1 } }],
      door: { s: 'arch', w: 0.62, h: 1.24 }, props: [['porch', 0, 0.98, 1.36, 0.22, { snow: 1, wall: M(0x986139, 'wood') }], ['steps', 0, 0.02, 0.76, 1, 0.08], ['wreath', 0, 0.86, 0.08, 0.1], ['logs', 0.82, 0.14, 3, 1], ['drift', -0.86, 0.06, 0.7, 0.16], ['drift', 0.98, 0.02, 0.5, 0.14], ['drift', 0.44, 0.1, 0.3, 0.07], ['lantern', -0.47, 1.28, 0.28], ['barrel', -0.68, 0.16, 0.75, 'snow'], ['eaveice']] },
    vesper_deck: { world: 'vesper', name: 'Deck House', sprite: 'bldg_vesper_town_house', w: 2.4, fw: 3, fh: 2, left: 1, seed: 61,
      blocks: [{ x: 0, y: 0.24, z: -0.3, w: 1.84, h: 1.46, d: 1.3, wall: 'panel', base: 0, windows: [{ x: -0.64, y: 1.16, w: 0.3, h: 0.42 }, { x: 0.64, y: 1.16, w: 0.3, h: 0.42 }], roof: { axis: 'z', s: 'seam', rise: 0.9, over: 0.24, front: 0.3, vw: 0.075, trim: M(0xa9b4ba, 'metal', { g: 0.8, wear: 0 }) } }],
      door: { s: 'plank', w: 0.62, h: 1.22, y: 0.24, z: -0.27, pane: 1 }, props: [['frond', -1.0, 0.95, -1.5, 1.1, 7, 1.7], ['frond', 1.0, 1.05, -1.5, 1.15, 7, 1.7], ['deck', 0, 2.2, 0.24, -0.5, 0.06], ['posts', 0.86], ['rail', -1.05, -0.45, 0.24, 0.0, 3], ['rail', 0.45, 1.05, 0.24, 0.0, 3], ['steps', 0, 0.04, 0.72, 2, 0.2], ['gem', 0, 2.02], ['vine', -1.02, 1.75, 0.04, 0.6], ['vine', -0.86, 1.9, 0.04, 0.4], ['vine', 1.05, 1.72, 0.04, 0.7], ['vine', 0.9, 1.88, 0.04, 0.35], ['vine', 0.74, 2.02, 0.04, 0.25], ['frond', -1.12, 0, 0.1, 0.36, 5, 1.5], ['frond', 1.14, 0, 0.12, 0.34, 5, 1.5], ['shroom', -0.62, 0.16, 1.2], ['shroom', -0.5, 0.2, 0.8], ['shroom', 0.7, 0.18, 1.0], ['lantern', -0.44, 1.52, -0.04, 0.2], ['mosses']] },
    selene_dome: { world: 'selene', name: 'Base Dome', sprite: 'bldg_selene_shelter', w: 2.6, fw: 3, fh: 2, left: 1, seed: 77,
      blocks: [{ x: 0, z: -0.42, w: 2.2, h: 1.28, d: 2.2, wall: 'dome', ring: 0.26, glass: [[1, -0.898], [1, 0.898], [2, -0.314], [2, 0.314]], windows: [] }],
      door: { s: 'airlock', w: 0.66, h: 1.24, z: -0.06 }, props: [['tunnel', 0, 0.94, 1.4, -0.7, -0.05], ['tank', -0.96, -0.18, 0.15, 0.74], ['tank', -1.2, -0.42, 0.13, 0.6], ['dish', 0.62, 1.32, -0.95, 0.24, -0.4], ['beacon', 0, 1.62, -1.5], ['solar', 1.12, -0.05, 0.1], ['steps', 0, 0.0, 0.8, 1, 0.05], ['crate', 0.7, 0.1, 0.22], ['strip2']] },
  };
  Object.assign(PROPS, {                                             // pieces that belong to one building
    towerwin: (k, W, [x, z]) => { windowAt(k, W, { x, y: 1.55, w: 0.26, h: 0.42, s: 'arch' }, z + 0.07); windowAt(k, W, { x, y: 0.8, w: 0.22, h: 0.36, s: 'arch', box: 1 }, z + 0.07); },
    loft: (k, W, [x, y]) => { const f = M(0xf5ecda, 'wood'); k.box(W.glass, [x, y, 0.0], [0.34, 0.34, 0.04], 0.004); for (const s of [-1, 1]) { k.box(f, [x + s * 0.2, y, 0.03], [0.07, 0.46, 0.05], 0.014); k.box(f, [x, y + s * 0.2, 0.034], [0.46, 0.07, 0.05], 0.014); } k.box(f, [x, y, 0.025], [0.035, 0.34, 0.03], 0.01); k.box(f, [x, y, 0.025], [0.34, 0.035, 0.03], 0.01); range(6, i => k.blob(M(0xe2b955, 'thatch'), [x - 0.13 + i * 0.05, y - 0.14, 0.03], [0.05, 0.04, 0.03], { n: 0.6, u: 4, v: 7 })); k.light([x, y, 0.2], W.lamp, 0.5); k.tube(W.beam, [[x, y + 0.4, -0.05], [x, y + 0.4, 0.26]], 0.03, { sq: 1, up: [0, 1, 0] }); },
    corner: (k, W, [x, h]) => { const f = M(0xf5ecda, 'wood'); for (const s of [-1, 1]) k.box(f, [s * (x - 0.03), h / 2 + 0.08, 0.0], [0.1, h - 0.18, 0.08], 0.018); k.box(f, [0, h + 0.0, -0.005], [x * 2 - 0.05, 0.085, 0.07], 0.018); },
    cone: (k, W, [x, z]) => { k.lathe(W.panels[0], [x, 1.6, z], [[0.2, 0], [0.21, 0.03], [0.21, 0.34], [0.17, 0.42], [0.06, 0.46], [0, 0.46]], { seg: 16 }); for (const y of [0.08, 0.28]) k.lathe(W.steel, [x, 1.6 + y, z], [[0.205, -0.025], [0.222, -0.018], [0.222, 0.018], [0.205, 0.025]], { seg: 16 }); k.box(W.hot, [x, 1.78, z + 0.205], [0.05, 0.1, 0.02], 0.008); k.tube(W.steel, [[x, 2.05, z], [x, 2.2, z], [x + 0.22, 2.24, z], [x + 0.34, 2.05, z], [x + 0.36, 1.7, z]], 0.045, { n: 4 }); },
    eaveice: (k, W) => { const b = DEFS.dusk_cottage.blocks[0], S = [-1, 1].map(s => slopeZ(norm1(b), s)); for (const s of S) { for (let i = 0; i < 5; i++) { const p = s(-0.52, 0.5 + i * 0.12), l = 0.08 + k.rnd() * 0.12; k.tube(ICE, [[p[0], p[1] - 0.05, p[2] + 0.02], [p[0], p[1] - 0.06 - l, p[2] + 0.02]], t => 0.02 * (1 - t * 0.93), { seg: 6 }); } } },
    posts: (k, W, [x]) => { for (const s of [-1, 1]) { k.tube(W.beam, [[s * (x + 0.04), 0.2, -0.24], [s * (x + 0.02), 1.62, -0.24]], 0.052, { sq: 1 }); k.tube(W.beam, [[s * 0.86, 0.32, -0.24], [s * 0.62, 0.66, -0.24], [s * 0.44, 0.88, -0.24]], 0.038, { sq: 1, n: 3 }); k.tube(W.beam, [[s * 0.4, 0.24, -0.245], [s * 0.4, 1.56, -0.245]], 0.036, { sq: 1 }); } k.box(W.beam, [0, 1.62, -0.24], [1.98, 0.1, 0.1], 0.022); k.box(W.beam, [0, 0.3, -0.25], [1.86, 0.07, 0.06], 0.018); },
    gem: (k, W, [x, y]) => { windowAt(k, W, { x, y, w: 0.28, s: 'round', b: 0.06, frame: W.steel }, -0.25); k.box(W.hot, [x, 1.75, -0.2], [0.5, 0.035, 0.03], 0.01); k.light([x, 1.75, -0.02], W.hotLight, 0.4); },
    mosses: (k, W) => { const S = [-1, 1].map(s => slopeZ(norm1(DEFS.vesper_deck.blocks[0]), s)); range(22, i => k.within(onto(S[i % 2], k.jit(0.45), 0.35 + k.rnd() * 0.6, 0.03), () => foliage(k, i % 3 ? W.moss : W.leaf, [0, -0.04, 0.01], [0.1 + k.rnd() * 0.05, 0.075, 0.07], 5))); for (const s of S) for (const [u, t] of [[-0.4, 0.68], [-0.46, 0.9], [-0.2, 0.86], [0.1, 0.72]]) k.within(onto(s, u, t, 0.05), () => sprig(k, W, 0.2, 7)); },
    strip2: (k, W) => { for (const s of [-1, 1]) { k.box(M(0xb8ffd0, 'glow', { glow: 0.9, j: 0 }), [s * 0.43, 0.75, -0.03], [0.03, 0.5, 0.03], 0.012); k.light([s * 0.43, 0.75, 0.12], [0.45, 1, 0.65], 0.34); } },
  });
  const norm1 = b => Object.assign({ x: 0, y: 0, z: -0.06 }, b);

  const OUT = { log: 0.075, adobe: 0.09, block: 0.05, panel: 0.05, board: 0.03 };   // how far a wall's skin stands out
  const holeOf = q => { const w = q.w / 2 + 0.05, h = (q.h || q.w) / 2 + 0.05; return [q.x - w, q.x + w, q.y - h, q.y + h]; };
  // Seen from a corner a building shows one side as well: its wall again, turned, up into the gable, with windows of its own. side: 1 right, -1 left.
  function flank(k, W, b, side) {
    const wide = b.d > 1.1, gable = b.roof && b.roof.axis !== 'z' && b.roof.s !== 'flat', e = b.d / 2, wins = !wide ? [] : [{ x: 0, y: b.y + min(1, b.h * 0.62), w: 0.28, h: 0.36 }, ...(gable && b.roof.rise > 0.7 ? [{ x: 0, y: b.y + b.h + b.roof.rise * 0.34, w: 0.2, h: 0.24, b: 0.04 }] : [])];
    const q = { ...b, x: 0, z: 0, w: b.d, d: 0.05, h: b.h - (b.roof && b.roof.axis === 'z' ? 0.08 : 0),   // under a roof that slopes this way the top rail keeps below it
      roof: gable ? { axis: 'z', rise: b.roof.rise } : null, posts: [], rails: wide ? [b.h * 0.36] : [], braces: wide ? [-1, 1].map(s => [s * (e - 0.09), b.h * 0.4, s * (e - 0.45), b.h * 0.72]) : [], holes: [] };
    k.at([b.x + side * b.w / 2, 0, b.z - e], () => { walls(k, W, q, wins.map(holeOf)); for (const o of wins) windowAt(k, W, o, OUT[b.wall] || 0); }, [0, side * PI / 2, 0]);
  }
  function build(def, side = 0) {
    const W = WORLDS[def.world], k = kit(def.seed * 7919 + 13), D = def.door && Object.assign({ x: 0, y: 0, z: -0.06 }, def.door), blocks = (def.blocks || []).map(norm1);
    blocks.forEach(b => {
      const wins = b.windows || [], holes = (b.holes || []).concat(wins.map(holeOf)); if (D && b === blocks[0]) holes.push([D.x - (D.w || 0.64) / 2 - 0.06, D.x + (D.w || 0.64) / 2 + 0.06, -1, D.y + (D.h || 1.22) + 0.06]);
      walls(k, W, b, holes); for (const q of wins) windowAt(k, W, q, b.z + (OUT[b.wall] || 0));
      if (b.roof) { const S = roof(k, W, b); for (const d of b.dormers || []) dormer(k, W, b, S[0], d); } if (b.chimney) chimney(k, W, b.chimney);
    });
    if (D) door(k, W, Object.assign({}, D, { z: D.z + (blocks[0].wall === 'log' ? 0.05 : blocks[0].wall === 'adobe' ? 0.12 : blocks[0].wall === 'block' ? 0.03 : 0.02) }));
    for (const [n, ...a] of def.props || []) PROPS[n](k, W, a); if (def.draw) def.draw(k, W);
    if (side) for (const b of blocks) if (b.wall !== 'dome') flank(k, W, b, side);
    // one slow bend through the whole thing, so nothing is quite straight
    const P = k.pos; for (let i = 0; i < P.length; i += 3) { const x = P[i], y = P[i + 1], z = P[i + 2], g = min(1, y * 1.5) * 0.022; P[i] += noise(x * 1.1 + 5, y * 1.3, z) * g; P[i + 1] += noise(x * 1.4, y * 1.1 + 9, z) * g; }
    return k;
  }

  // ── drawing ─────────────────────────────────────────────────────────────
  // Light directions: 16 across a soft key, 48 over the sky. Their depth maps share one atlas:
  // the key at 512 px (4 x 4), the sky at 256 px (8 x 6) below it.
  const AW = 2048, AH = 3584, NK = 16, NS = 48, toWorld = v => [v[0], v[1] * CP + v[2] * SP, -v[1] * SP + v[2] * CP], GOLD = PI * (3 - sqrt(5));
  const FRONT = { id: '', right: [1, 0, 0], up: [0, CP, -SP], eye: [0, SP, CP], sun: norm(toWorld([-0.5, 0.56, 0.78])), soft: 0.13 };
  const dirsOf = ({ sun: KEY, soft }) => { const X = norm(cross([0, 1, 0], KEY)), Y = cross(KEY, X), a = range2(NK, i => { const r = soft * sqrt((i + 0.5) / NK), t = i * GOLD; return norm(add(KEY, add(mul(X, r * cos(t)), mul(Y, r * sin(t))))); }); return a.concat(range2(NS, i => { const y = 0.06 + 0.93 * (i + 0.5) / NS, r = sqrt(1 - y * y), t = i * GOLD; return [r * cos(t), y, r * sin(t)]; })); };
  const cell = i => i < NK ? [i % 4 * 512, (i >> 2) * 512, 512] : [(i - NK) % 8 * 256, 2048 + ((i - NK) >> 3) * 256, 256];
  const BASIS = 'void basis(vec3 d, out vec3 u, out vec3 v) { u = normalize(cross(abs(d.y) > 0.95 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0), d)); v = cross(d, u); }';
  const VERT_D = `uniform vec3 uDir; uniform vec4 uBall; ${BASIS} void main() { vec3 u, v, p = position - uBall.xyz; basis(uDir, u, v); gl_Position = vec4(dot(p, u) / uBall.w, dot(p, v) / uBall.w, -dot(p, uDir) / uBall.w, 1.0); }`;
  const VERT = `invariant gl_Position; attribute vec4 aCol; attribute vec4 aMat; attribute vec3 aLoc; uniform vec4 uRect; uniform vec3 uRight; uniform vec3 uUp; uniform vec3 uEye; varying vec3 vN; varying vec3 vP; varying vec4 vC; varying vec4 vM; varying vec3 vL;
    void main() { vN = normal; vP = position; vC = aCol; vM = aMat; vL = aLoc; float sx = dot(position, uRight), sy = dot(position, uUp), z = dot(position, uEye);
      gl_Position = vec4((sx - uRect.x) / uRect.z * 2.0 - 1.0, (sy - uRect.y) / uRect.w * 2.0 - 1.0, -z / 8.0, 1.0); }`;
  const FRAG = `
    precision highp sampler2DShadow;
    uniform sampler2DShadow uDepth; uniform vec3 uDirs[${NK + NS}]; uniform vec4 uBall; uniform float uNight; uniform vec4 uLP[16]; uniform vec3 uLC[16]; uniform int uLN; uniform vec4 uGround; uniform vec3 uEye; uniform vec3 uSun; uniform float uApart;
    varying vec3 vN; varying vec3 vP; varying vec4 vC; varying vec4 vM; varying vec3 vL;
    ${BASIS}
    float h3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
    float vn(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y), mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
    float tap(vec3 p, vec3 d, vec2 o, float s) { vec3 u, v; basis(d, u, v); vec3 q = vec3(dot(p, u), dot(p, v), -dot(p, d)) / uBall.w * 0.5 + 0.5; return texture(uDepth, vec3((o + clamp(q.xy, 0.004, 0.996) * s) / vec2(${AW}.0, ${AH}.0), q.z)); }
    void main() {
      vec3 V = uEye, n0 = normalize(vN); vec3 dx = dFdx(vP), dy = dFdy(vP); if (dot(n0, cross(dx, dy)) < 0.0) n0 = -n0; float fv = dot(n0, V); if (fv < 0.02) n0 = normalize(n0 + V * (0.02 - fv));
      float kind = floor(vM.y * 255.0 / 16.0 + 0.5), gl = vM.x, wear = vM.z, glow = vM.w, edge = vC.a, b = 0.0, amp = 0.0035; vec3 L = vL, col = vC.rgb;
      float big = vn(vP * 2.3 + L.z), mid = vn(L * 14.0), fine = vn(L * 60.0);
      if (kind == 1.0) { b = vn(vP * vec3(7.0, 11.0, 7.0)) * 0.7 + vn(vP * 26.0) * 0.3; amp = 0.012; col *= 0.93 + 0.1 * big + 0.05 * vn(vP * 9.0); col = mix(col, col * vec3(0.72, 0.62, 0.5), smoothstep(0.55, 0.0, vP.y + 0.2 * big) * 0.55); }
      else if (kind == 2.0) { float s = vn(vec3(L.x * 3.0, L.y * 42.0, L.z * 42.0)), t = vn(vec3(L.x * 1.6 + 3.0, L.y * 16.0, L.z * 16.0)); b = s * 0.6 + t * 0.5; amp = 0.009; col *= 0.8 + 0.17 * s * wear + 0.24 * t; col = mix(col, col * vec3(0.6, 0.5, 0.45), smoothstep(0.74, 0.9, t) * 0.55); }
      else if (kind == 3.0) { b = vn(L * 9.0) * 0.6 + vn(L * 24.0) * 0.4; amp = 0.018; col *= 0.84 + 0.24 * vn(L * 6.0) + 0.1 * (fine - 0.5); }
      else if (kind == 4.0) { b = vn(vec3(L.x * 5.0, L.y * 50.0, L.z * 9.0)) * 0.5 + mid * 0.5; amp = 0.004; float r = smoothstep(0.62, 0.82, vn(L * 7.0) * 0.7 + mid * 0.35 + edge * 0.12) * wear; col = mix(col * (0.94 + 0.1 * mid), vec3(0.62, 0.33, 0.17), r * 0.75); gl = mix(gl, 0.1, r); }
      else if (kind == 5.0) { b = vn(vP * 6.0) * 0.8 + fine * 0.2; amp = 0.012; col *= 0.97 + 0.04 * big; }
      else if (kind == 8.0) { b = mid; amp = 0.01; col *= 0.86 + 0.26 * mid; }
      else if (kind == 9.0) { b = vn(L * vec3(90.0, 90.0, 20.0)) * 0.6 + mid * 0.4; amp = 0.006; col *= 0.93 + 0.12 * mid; }
      else { b = mid * 0.6 + fine * 0.4; col *= 0.92 + 0.12 * mid + 0.05 * wear * (big - 0.5); }
      vec3 r1 = cross(dy, n0), r2 = cross(n0, dx); float det = dot(dx, r1); vec3 g = sign(det) * (dFdx(b) * r1 + dFdy(b) * r2); g *= amp / max(abs(det), 1e-8); vec3 n = normalize(n0 - g * min(1.0, 0.7 / max(length(g), 1e-5)));
      vec3 alb = pow(clamp(col, 0.0, 1.0), vec3(2.2)); if (kind != 6.0 && kind != 7.0) alb = mix(alb, alb * 1.25 + 0.035, edge * edge * 0.75);
      vec3 p = vP - uBall.xyz; float key = 0.0, a = 0.0, w = 0.0;
      if (uNight < 0.5) for (int i = 0; i < ${NK}; i++) key += tap(p + n0 * 0.016, uDirs[i], vec2(float(i % 4), float(i / 4)) * 512.0, 512.0);
      for (int i = 0; i < ${NS}; i++) { vec3 d = uDirs[i + ${NK}]; float c = max(dot(n0, d), 0.0) + 0.03; a += c * tap(p + n0 * 0.03, d, vec2(float(i % 8) * 256.0, 2048.0 + float(i / 8) * 256.0), 256.0); w += c; }
      key /= ${NK}.0; float ao = a / w; vec3 Kd = uSun;
      vec3 lamp = vec3(0.0); if (uNight > 0.5) for (int i = 0; i < uLN; i++) { vec3 d = uLP[i].xyz - vP; float r = uLP[i].w, q = dot(d, d) / (r * r), f = 1.0 / (1.0 + 9.0 * q) * smoothstep(1.5, 0.2, sqrt(q)); lamp += uLC[i] * f * (0.35 + 0.65 * clamp(dot(n, normalize(d)) * 0.7 + 0.3, 0.0, 1.0)); }
      if (kind == 15.0) {                                            // the ground only catches shadow and lamplight
        vec2 e = (vP.xz - uGround.xy) / uGround.zw; float fade = 1.0 - smoothstep(0.62, 1.0, max(abs(e.x), abs(e.y)));
        if (uNight > 0.5) { vec3 c = pow(lamp * vec3(0.55, 0.48, 0.40) * fade * (0.4 + 0.6 * ao), vec3(0.4545)); c = max(c - 0.05, 0.0); gl_FragColor = vec4(c, max(c.r, max(c.g, c.b))); return; }
        if (uApart > 0.5) { vec2 m = uGround.zw - abs(vP.xz - uGround.xy); float a = (1.0 - (1.0 - 0.56 * (1.0 - key)) * (1.0 - 0.62 * pow(1.0 - ao, 1.4))) * smoothstep(0.0, 0.25, min(m.x, m.y)); gl_FragColor = vec4(vec3(0.045, 0.05, 0.11) * a, a); return; }
        float shade = 1.0 - (0.55 * key + 0.45 * ao); gl_FragColor = vec4(vec3(0.05, 0.05, 0.10) * shade * 0.72 * fade, shade * 0.72 * fade); return;
      }
      vec3 pane = vec3(0.0); if (kind == 6.0) { vec2 q = vL.xy; float d = clamp(1.0 - 0.55 * dot(q * vec2(0.8, 0.9), q * vec2(0.8, 0.9)), 0.0, 1.0), cl = vn(vec3(q * 2.2, vL.z)); pane = mix(alb * vec3(0.75, 0.38, 0.2), alb * vec3(1.35, 1.5, 1.9) + 0.06, d * (0.6 + 0.5 * cl)); }
      if (uNight > 0.5) { vec3 c = alb * lamp * 1.5 * (0.35 + 0.65 * ao); if (kind == 6.0) c = pane * 1.55; c += pow(vC.rgb, vec3(2.2)) * glow * 1.7; c = c / (1.0 + max(c - 0.72, 0.0) * 0.55); c = max(pow(clamp(c, 0.0, 1.0), vec3(0.4545)) - 0.03, 0.0); gl_FragColor = vec4(c, max(c.r, max(c.g, c.b))); return; }
      float nl = dot(n, Kd), k = smoothstep(-0.30, 0.95, nl) * mix(0.10, 1.0, key), sky = 0.5 + 0.5 * n.y, ao2 = mix(ao, 1.0, 0.25);
      vec3 amb = mix(vec3(0.32, 0.28, 0.23), vec3(0.47, 0.51, 0.60), sky) * mix(vec3(ao), vec3(sqrt(ao), ao, ao * 0.95), 0.45);
      vec3 c = alb * (k * vec3(1.42, 1.28, 1.08) * ao2 + amb * 1.05 + max(dot(n, normalize(vec3(0.75, 0.35, 0.45))), 0.0) * vec3(0.10, 0.11, 0.14) * ao);
      float nh = max(dot(n, normalize(Kd + V)), 0.0), nv = max(dot(n, V), 0.0), fr = pow(1.0 - nv, 3.0);
      c += (pow(nh, mix(10.0, 95.0, gl)) * mix(0.03, 0.75, gl * gl) + pow(nh, 5.0) * 0.04) * ao * mix(0.25, 1.0, key) * vec3(1.0, 0.96, 0.9);
      if (kind == 4.0) c += alb * pow(vn(vec3(reflect(-V, n) * 2.2)), 2.0) * 0.8 * gl * ao; if (kind == 10.0) c += vec3(0.16, 0.24, 0.3) * fr;
      c += fr * (0.06 + 0.16 * smoothstep(-0.1, 0.8, n.y)) * mix(vec3(1.0, 0.95, 0.85), alb * 2.2, 0.55) * ao;
      if (kind == 5.0) c = mix(c, vec3(0.62, 0.74, 0.95) * (0.35 + 0.6 * ao), 0.32 * (1.0 - k)) * 0.92;
      if (kind == 6.0) { float s = smoothstep(0.08, 0.0, abs(vL.x * 0.8 + vL.y * 0.6 - 0.35)) + smoothstep(0.05, 0.0, abs(vL.x * 0.8 + vL.y * 0.6 - 0.62)); c = pane * (0.72 + 0.28 * ao) + s * 0.10; }
      if (uApart > 0.5) c = mix(vec3(dot(c, vec3(0.3, 0.59, 0.11))), c, 0.76) * vec3(0.93, 0.90, 0.87);   // out on open land its colours are a little weathered
      c = mix(c, pow(vC.rgb, vec3(2.2)) * 1.6, glow); c = c / (1.0 + max(c - 0.72, 0.0) * 0.55);
      gl_FragColor = vec4(pow(clamp(c, 0.0, 1.0), vec3(0.4545)), 1.0);
    }`;

  let gpu = null; const cache = {}, stats = {};
  function open() {                                                  // draws with the characters' renderer; null while there is none
    const r = typeof CharRig === 'undefined' ? null : CharRig.renderer(); if (!r) return null;
    if (gpu) return gpu;
    const depth = new THREE.DepthTexture(AW, AH, THREE.UnsignedShortType); depth.compareFunction = THREE.LessEqualCompare; depth.minFilter = depth.magFilter = THREE.LinearFilter;
    const rt = new THREE.WebGLRenderTarget(AW, AH, { depthTexture: depth, format: THREE.RedFormat }), u = { uDepth: { value: depth }, uDirs: { value: [] }, uRight: { value: new THREE.Vector3() }, uUp: { value: new THREE.Vector3() }, uEye: { value: new THREE.Vector3() }, uSun: { value: new THREE.Vector3() }, uApart: { value: 0 }, uDir: { value: new THREE.Vector3() }, uBall: { value: [0, 0, 0, 1] }, uRect: { value: [0, 0, 1, 1] }, uNight: { value: 0 }, uLP: { value: new Float32Array(64) }, uLC: { value: new Float32Array(48) }, uLN: { value: 0 }, uGround: { value: [0, 0, 1, 1] } };
    const mat = (vertexShader, fragmentShader, o) => new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms: u, side: THREE.DoubleSide, blending: THREE.NoBlending, ...o }), flat = 'void main() { gl_FragColor = vec4(1.0); }';
    return gpu = { r, canvas: r.domElement, back: [r.domElement.width, r.domElement.height], rt, u, cam: new THREE.OrthographicCamera(), lit: mat(VERT, FRAG), first: mat(VERT, flat, { colorWrite: false }), deep: mat(VERT_D, flat) };
  }
  const available = () => !!open();
  function release() { if (!gpu) return; gpu.rt.dispose(); gpu.rt.depthTexture.dispose(); gpu.lit.dispose(); gpu.first.dispose(); gpu.deep.dispose(); gpu.r.setSize(...gpu.back, false); gpu = null; }

  function sculpt(def, view = FRONT) {                                             // typed arrays, bounds and screen rectangle; runs without a DOM
    const k = build(def, view === FRONT ? 0 : view.eye[0] > 0 ? 1 : -1), P = k.pos, lo = [99, 99, 99], hi = [-99, -99, -99]; let y0 = 99, y1 = -99, x0 = 99, x1 = -99; const apart = view !== FRONT, { right: Q, up: S, sun } = view, far = [99, -99, 99, -99];
    for (let i = 0; i < P.length; i += 3) { for (let a = 0; a < 3; a++) { lo[a] = min(lo[a], P[i + a]); hi[a] = max(hi[a], P[i + a]); } const s = P[i] * S[0] + P[i + 1] * S[1] + P[i + 2] * S[2], q = P[i] * Q[0] + P[i + 2] * Q[2]; y0 = min(y0, s); y1 = max(y1, s); x0 = min(x0, q); x1 = max(x1, q); if (apart) { const t = max(P[i + 1], 0) / sun[1], a = P[i] - sun[0] * t, b = P[i + 2] - sun[2] * t; far[0] = min(far[0], a); far[1] = max(far[1], a); far[2] = min(far[2], b); far[3] = max(far[3], b); } }
    const c = mul(add(lo, hi), 0.5); let R = 0; for (let i = 0; i < P.length; i += 3) R = max(R, hypot(P[i] - c[0], P[i + 1] - c[1], P[i + 2] - c[2]));
    const solid = k.idx.length; let g = [(lo[0] + hi[0]) / 2 + 0.12, (min(lo[2], -0.3) + 0.35 + max(hi[2], 0)) / 2, (hi[0] - lo[0]) / 2 + 0.42, (max(hi[2], 0) - min(lo[2], -0.3)) / 2 + 0.35]; const b = P.length / 3; if (def.air) g = [c[0], c[2], 0, 0]; else if (apart) { const m = 0.4, a = min(lo[0], far[0]) - m, b = max(hi[0], far[1]) + m, d = min(lo[2], far[2]) - m, e = max(hi[2], far[3]) + m; g = [(a + b) / 2, (d + e) / 2, (b - a) / 2, (e - d) / 2]; }
    if (!def.air) for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { P.push(g[0] + x * g[2], 0, g[1] + z * g[3]); k.nrm.push(0, 1, 0); k.col.push(0, 0, 0, 0); k.mat.push(0, 240, 0, 0); k.loc.push(0, 0, 0); } if (!def.air) k.idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    let shade = null; if (apart && !def.air) { const X = abs(Q[0]) * g[2] + abs(Q[2]) * g[3], Y = abs(S[0]) * g[2] + abs(S[2]) * g[3], cx = g[0] * Q[0] + g[1] * Q[2], cy = g[0] * S[0] + g[1] * S[2]; shade = [cx - X, cy - Y, X * 2, Y * 2]; }
    if (apart) { x0 -= 0.03; x1 += 0.03; } else { x0 = min(lo[0] - 0.03, g[0] - g[2]); x1 = max(hi[0] + 0.03, g[0] + g[2]); } const s0 = def.air || apart ? y0 - 0.03 : min(y0 - 0.03, -(g[1] + g[3]) * SP), s1 = y1 + 0.03;
    return { pos: new Float32Array(P), nrm: new Int8Array(k.nrm.map(v => round(v * 127))), col: new Uint8Array(k.col), mat: new Uint8Array(k.mat), loc: new Float32Array(k.loc), idx: new Uint32Array(k.idx), solid, ball: [c[0], c[1], c[2], R * 1.03], ground: g, shade, rect: [x0, s0, x1 - x0, s1 - s0], top: y1, lights: k.lights, smoke: k.smoke };
  }

  function picture(id, scale = 2, view = FRONT) {
    const def = typeof id === 'string' ? DEFS[id] : id, apart = view !== FRONT, key = def.id + '@' + scale + view.id; if (cache[key]) return cache[key]; const g = open(); if (!g) return null;
    const t0 = performance.now(), d = sculpt(def, view), t1 = performance.now(), { r, u } = g, geo = new THREE.BufferGeometry(), A = (a, n, q) => new THREE.BufferAttribute(a, n, q);
    geo.setAttribute('position', A(d.pos, 3)); geo.setAttribute('normal', A(d.nrm, 3, true)); geo.setAttribute('aCol', A(d.col, 4, true)); geo.setAttribute('aMat', A(d.mat, 4, true)); geo.setAttribute('aLoc', A(d.loc, 3)); geo.setIndex(A(d.idx, 1));
    const scene = new THREE.Scene(), mesh = new THREE.Mesh(geo, g.deep); mesh.frustumCulled = false; scene.add(mesh); u.uBall.value = d.ball; u.uRect.value = d.rect; u.uGround.value = d.ground; const dirs = dirsOf(view), six = v => v.map(q => +q.toFixed(6)); u.uDirs.value = dirs.map(v => new THREE.Vector3(...v)); u.uRight.value.set(...six(view.right)); u.uUp.value.set(...six(view.up)); u.uEye.value.set(...six(view.eye)); u.uSun.value.set(...view.sun.map(q => +q.toFixed(5))); u.uApart.value = +apart;
    geo.setDrawRange(0, d.solid); dirs.forEach((v, i) => { const [x, y, s] = cell(i); u.uDir.value.set(...v); g.rt.viewport.set(x, y, s, s); g.rt.scissor.set(x, y, s, s); g.rt.scissorTest = true; r.setRenderTarget(g.rt); r.clear(); r.render(scene, g.cam); });
    const L = d.lights.slice().sort((a, b) => b.r - a.r).slice(0, 16);
    u.uLN.value = L.length; L.forEach((q, i) => { u.uLP.value.set([...q.p, q.r], i * 4); u.uLC.value.set(q.c, i * 3); });
    const C = g.canvas, rest = d.idx.length - d.solid; r.setRenderTarget(null); r.setScissorTest(false);
    const shot = (night, rect, scale, from, n) => { const W = ceil(rect[2] * UNIT * scale), H = ceil(rect[3] * UNIT * scale), ss = min(2, 2048 / max(W, H)), w = round(W * ss), h = round(H * ss); u.uRect.value = rect; geo.setDrawRange(from, n); if (C.width < w || C.height < h) r.setSize(max(w, C.width), max(h, C.height), false); r.setViewport(0, 0, w, h); u.uNight.value = night; r.clear(); for (const m of [g.first, g.lit]) { mesh.material = m; r.render(scene, g.cam); }   // depth first, so hidden faces are never lit
      const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(g.canvas, 0, g.canvas.height - h, w, h, 0, 0, W, H); return c; };
    const all = apart ? d.solid : Infinity, day = shot(0, d.rect, scale, 0, all), glow = apart ? null : shot(1, d.rect, scale, 0, all), dark = d.shade && shot(0, d.shade, scale / 2, d.solid, rest); geo.dispose(); if (!CharRig.available()) return null; const { right: Q, up: S } = view, px = p => ({ x: (p[0] * Q[0] + p[2] * Q[2]) * UNIT, y: -(p[0] * S[0] + p[1] * S[1] + p[2] * S[2]) * UNIT }), boxOf = (q, c, k) => ({ x: q[0] * UNIT, y: -(q[1] + q[3]) * UNIT, w: c.width / k, h: c.height / k }), box = boxOf(d.rect, day, scale);
    stats[key] = { sculpt: t1 - t0, draw: performance.now() - t1, verts: d.pos.length / 3, tris: d.idx.length / 3, bytes: day.width * day.height * (apart ? 4 : 8) + (dark ? dark.width * dark.height * 4 : 0) };
    const put = (c, b = box) => (ctx, x, y) => ctx.drawImage(c, x + b.x, y + b.y, b.w, b.h);
    return cache[key] = { id: def.id, def, bytes: stats[key].bytes, day, glow, scale, box, top: d.top * UNIT, fw: def.fw, fh: def.fh, left: def.left, door: { x: def.left, y: def.fh }, lights: d.lights.map(q => Object.assign(px(q.p), { r: q.r * UNIT, c: q.c })), smoke: d.smoke.map(px), draw: put(day), ...(dark ? { shade: dark, shadeBox: boxOf(d.shade, dark, scale / 2), drawShade: put(dark, boxOf(d.shade, dark, scale / 2)) } : apart ? {} : { drawGlow: put(glow) }) };
  }
  const forget = (gone = () => true) => { for (const k in cache) { if (!gone(cache[k])) continue; for (const c of [cache[k].day, cache[k].glow, cache[k].shade]) if (c) c.width = 0; delete cache[k]; } };
  for (const id in DEFS) DEFS[id].id = id;
  const parts = { kit, M, SNOW, ICE, tint, noise, range, range2, arch, rocks, planks, foliage, flowers, leaf, sprig, tuft, lantern, barrel, crate, windowAt, door, roof, walls, holeOf, OUT, frag: FRAG, prop: (k, W, n, ...a) => PROPS[n](k, W, a) };
  return { available, picture, release, forget, sculpt, parts, DEFS, WORLDS, TILE, UNIT, CP, stats };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = BldgRig;
