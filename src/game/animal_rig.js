// animal_rig.js — rigged four-legged animals, one species per world, drawn by char_rig.js.
//
// A species is plain data (AnimalRig.SPECIES): proportions, coat and parts on one shared
// skeleton. It is sculpted like the people of char_rig.js (signed distance shapes, surface
// nets, baked occlusion, smooth skin weights) and lit with the same clay shading. Motion is
// procedural: planted feet are held on the ground until lift-off, legs are IK, and idle,
// walk, graze and happy blend. There is no second WebGL context: an animal goes into the
// same CharRig.render() call as the people, in any order.
//
//   if (AnimalRig.available()) {                    // same answer as CharRig.available()
//     const a = AnimalRig.create('mira', { height: 68 });   // world id; height = the HERO's px height
//     a.setHeading(Math.atan2(dy, dx));             // screen angle, y down
//     a.setAction('graze');                         // graze, happy, or null (stands or walks)
//     a.advance(dt, dx, dy);                        // px really moved; omit for heading * setSpeed(v)
//     CharRig.render([...people, a], zoom * dpr);   // once per frame, everyone together
//     a.draw(ctx, footX, footY);                    // then in y-sort order; false = not drawn
//   }
//
// a.look.shadow = [half width, half length] in hero heights, for the ground shadow.
// AnimalRig.prepare(id) sculpts ahead of time. { detail: 1 } makes a finer mesh for close-ups.
const AnimalRig = (() => {
  'use strict';
  const { sin, cos, abs, min, max, sqrt, hypot, PI, exp, ceil, atan2, acos } = Math;
  const TAU = PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;
  const ss = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const wrap = a => { a = (a + PI) % TAU; return (a < 0 ? a + TAU : a) - PI; };

  // Camera and scale of char_rig.js. LEAN: how much of the ground's tilt the body follows;
  // the legs take up the rest, so the animal is seen a little from above but still in profile.
  const BODY_PITCH = 27 * PI / 180, GROUND_PITCH = 48 * PI / 180, TILT = GROUND_PITCH - BODY_PITCH;
  const DEPTH = sin(GROUND_PITCH), CT = cos(TILT), ST = sin(TILT), VIS = 0.97, LEAN = 0.6;

  // ── vectors and quaternions, as in char_rig.js ──────────────────────────
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const len = a => hypot(a[0], a[1], a[2]), norm = a => mul(a, 1 / (len(a) || 1)), mirror = v => [-v[0], v[1], v[2]];
  const ortho = (v, n) => norm(sub(v, mul(n, dot(v, n))));
  const qm = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
  const qr = (q, v) => { const u = [q[0], q[1], q[2]], t = mul(cross(u, v), 2); return add(add(v, mul(t, q[3])), cross(u, t)); };
  const qc = q => [-q[0], -q[1], -q[2], q[3]];
  const qx = a => [sin(a / 2), 0, 0, cos(a / 2)], qy = a => [0, sin(a / 2), 0, cos(a / 2)], qz = a => [0, 0, sin(a / 2), cos(a / 2)];
  const qe = (p, y, r) => qm(qm(qy(y), qx(p)), qz(r));           // pitch forward, yaw left, roll
  function qb(X, Y, Z) {                                         // rotation with columns X, Y, Z
    const t = X[0] + Y[1] + Z[2]; let s;
    if (t > 0) { s = 0.5 / sqrt(t + 1); return [(Y[2] - Z[1]) * s, (Z[0] - X[2]) * s, (X[1] - Y[0]) * s, 0.25 / s]; }
    if (X[0] > Y[1] && X[0] > Z[2]) { s = 2 * sqrt(1 + X[0] - Y[1] - Z[2]); return [0.25 * s, (Y[0] + X[1]) / s, (Z[0] + X[2]) / s, (Y[2] - Z[1]) / s]; }
    if (Y[1] > Z[2]) { s = 2 * sqrt(1 + Y[1] - X[0] - Z[2]); return [(Y[0] + X[1]) / s, 0.25 * s, (Z[1] + Y[2]) / s, (Z[0] - X[2]) / s]; }
    s = 2 * sqrt(1 + Z[2] - X[0] - Y[1]); return [(Z[0] + X[2]) / s, (Z[1] + Y[2]) / s, 0.25 * s, (X[1] - Y[0]) / s];
  }
  const basis = (dir, pole) => { const z = ortho(pole, dir); return qb(cross(dir, z), dir, z); };   // Y = dir, Z = pole side

  // ── signed distance shapes { f(x,y,z), b: bounds }, as in char_rig.js ───
  const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; }, smax = (a, b, k) => -smin(-a, -b, k);
  const ell = (rx, ry, rz) => ({ b: [-rx, -ry, -rz, rx, ry, rz], f: (x, y, z) => { const a = x / rx, b = y / ry, c = z / rz, k0 = hypot(a, b, c), k1 = hypot(a / rx, b / ry, c / rz); return k1 < 1e-9 ? -min(rx, ry, rz) : k0 * (k0 - 1) / k1; } });
  const tor = (rx, rz, r) => ({ b: [-rx - r, -r, -rz - r, rx + r, r, rz + r], f: (x, y, z) => { const a = atan2(x / rx, z / rz); return hypot(x - rx * sin(a), y, z - rz * cos(a)) - r; } });   // ring round y
  // Polyline tube; pts [[x,y,z,r],...]; flat < 1 squashes it along z (leaves, ears).
  function tube(pts, fz = 1) {
    const P = pts.map(p => [p[0], p[1], p[2] / fz, p[3]]), n = P.length - 1, b = [9, 9, 9, -9, -9, -9];
    for (const p of pts) for (let i = 0; i < 3; i++) { const r = i === 2 ? p[3] * fz : p[3]; b[i] = min(b[i], p[i] - r); b[i + 3] = max(b[i + 3], p[i] + r); }
    return { b, f: (x, y, z) => { z /= fz; let d = 9; for (let i = 0; i < n; i++) { const A = P[i], B = P[i + 1], bx = B[0] - A[0], by = B[1] - A[1], bz = B[2] - A[2], px = x - A[0], py = y - A[1], pz = z - A[2], h = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz + 1e-12), 0, 1); d = min(d, hypot(px - bx * h, py - by * h, pz - bz * h) - A[3] - (B[3] - A[3]) * h); } return d * fz; } };
  }
  const uni = (k, s) => { const b = s[0].b.slice(), n = s.length; for (const e of s) for (let i = 0; i < 3; i++) { b[i] = min(b[i], e.b[i] - k * 0.25); b[i + 3] = max(b[i + 3], e.b[i + 3] + k * 0.25); }
    return { b, f: (x, y, z) => { let d = 9; for (let i = 0; i < n; i++) { const c = s[i].b, m = d + k; if (x < c[0] - m || x > c[3] + m || y < c[1] - m || y > c[4] + m || z < c[2] - m || z > c[5] + m) continue; const e = s[i].f(x, y, z); d = k > 0 && d < 9 ? smin(d, e, k) : min(d, e); } return d; } }; };
  const cut = (a, c, k = 0.01) => ({ b: a.b, f: (x, y, z) => smax(a.f(x, y, z), -c.f(x, y, z), k) });
  const slab = (c, n, h) => ({ f: (x, y, z) => abs((x - c[0]) * n[0] + (y - c[1]) * n[1] + (z - c[2]) * n[2]) - h });
  const gem = (w, h) => ({ b: [-w, -h, -w, w, h, w], f: (x, y, z) => { let d = -9; for (let i = 0; i < 3; i++) d = max(d, abs(x * cos(i * PI / 3 + 0.3) + z * sin(i * PI / 3 + 0.3))); const k = h * 0.45, sl = w / (h - k); return max(d - w, (d + (abs(y) - k) * sl - w) / hypot(1, sl)); } });
  function at(a, p, q) {
    if (!q) return { b: a.b.map((v, i) => v + p[i % 3]), f: (x, y, z) => a.f(x - p[0], y - p[1], z - p[2]) };
    const b = [9, 9, 9, -9, -9, -9], i = qc(q), X = qr(i, [1, 0, 0]), Y = qr(i, [0, 1, 0]), Z = qr(i, [0, 0, 1]);
    for (let c = 0; c < 8; c++) { const v = add(qr(q, [a.b[c & 1 ? 3 : 0], a.b[c & 2 ? 4 : 1], a.b[c & 4 ? 5 : 2]]), p); for (let k = 0; k < 3; k++) { b[k] = min(b[k], v[k]); b[k + 3] = max(b[k + 3], v[k]); } }
    return { b, f: (x, y, z) => { x -= p[0]; y -= p[1]; z -= p[2]; return a.f(X[0] * x + Y[0] * y + Z[0] * z, X[1] * x + Y[1] * y + Z[1] * z, X[2] * x + Y[2] * y + Z[2] * z); } };
  }

  // ── meshing: surface nets snapped to the surface, as in char_rig.js ─────
  const hex = h => [(h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255], mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
  function meshPart({ f, b }, c, out) {
    const x0 = b[0] - c * 1.1, y0 = b[1] - c * 1.1, z0 = b[2] - c * 1.1, nx = ceil((b[3] - x0) / c) + 2, ny = ceil((b[4] - y0) / c) + 2, nz = ceil((b[5] - z0) / c) + 2, sy = nx, sz = nx * ny;
    const D = new Float32Array(sz * nz), V = new Int32Array(sz * nz).fill(-1), O = [0, 1, sy, sy + 1, sz, sz + 1, sz + sy, sz + sy + 1];
    for (let k = 0; k < nz; k += 4) for (let j = 0; j < ny; j += 4) for (let l = 0; l < nx; l += 4) {
      const m = f(x0 + (l + 1.5) * c, y0 + (j + 1.5) * c, z0 + (k + 1.5) * c), far = abs(m) > c * 5.5;   // a block far from the surface needs no detail
      for (let a = k; a < min(nz, k + 4); a++) for (let e = j; e < min(ny, j + 4); e++) for (let d = l; d < min(nx, l + 4); d++) D[d + e * sy + a * sz] = far ? m : f(x0 + d * c, y0 + e * c, z0 + a * c);
    }
    const base = out.pos.length / 3, e = c * 0.08;
    for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let l = 0; l < nx - 1; l++) {
      const i = l + j * sy + k * sz; let m = 0, n = 0, px = 0, py = 0, pz = 0; for (let q = 0; q < 8; q++) if (D[i + O[q]] < 0) m |= 1 << q;
      if (m === 0 || m === 255) continue;
      for (let q = 0; q < 8; q++) for (let a = 1; a < 8; a <<= 1) if (!(q & a) && (m >> q & 1) !== (m >> (q | a) & 1)) { const A = D[i + O[q]], t = A / (A - D[i + O[q | a]]); px += (q & 1) + (a === 1 ? t : 0); py += (q >> 1 & 1) + (a === 2 ? t : 0); pz += (q >> 2) + (a === 4 ? t : 0); n++; }
      let X = x0 + (l + px / n) * c, Y = y0 + (j + py / n) * c, Z = z0 + (k + pz / n) * c, gx = 0, gy = 1, gz = 0;
      for (let it = 0; it < 3; it++) {
        const A = f(X + e, Y - e, Z - e), B = f(X - e, Y - e, Z + e), C = f(X - e, Y + e, Z - e), E = f(X + e, Y + e, Z + e);
        gx = (A - B - C + E) / (4 * e); gy = (C + E - A - B) / (4 * e); gz = (B + E - A - C) / (4 * e); const g = gx * gx + gy * gy + gz * gz; if (g < 1e-6 || it === 2) break;
        const s = clamp((A + B + C + E) / 4 / g, -c * 0.6, c * 0.6); X -= gx * s; Y -= gy * s; Z -= gz * s;
      }
      const g = hypot(gx, gy, gz) || 1; V[i] = out.pos.length / 3; out.pos.push(X, Y, Z); out.nrm.push(gx / g, gy / g, gz / g);
    }
    const quad = (a, p, q, d, flip) => { if (a >= 0 && p >= 0 && q >= 0 && d >= 0) flip ? out.idx.push(a, q, p, a, d, q) : out.idx.push(a, p, q, a, q, d); };
    for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let l = 1; l < nx - 1; l++) {
      const i = l + j * sy + k * sz, s = D[i] < 0;
      if (s !== D[i + 1] < 0) quad(V[i - sy - sz], V[i - sz], V[i], V[i - sy], !s);
      if (s !== D[i + sy] < 0) quad(V[i - 1 - sz], V[i - 1], V[i], V[i - sz], !s);
      if (s !== D[i + sz] < 0) quad(V[i - 1 - sy], V[i - sy], V[i], V[i - 1], !s);
    }
    return base;
  }
  // Parts to typed vertex data. Runs without a DOM.
  function sculpt(parts, detail) {
    const out = { pos: [], nrm: [], idx: [] }, col = [], mat = [], si = [], sw = [], solid = parts.filter(p => !p.ghost).map(p => p.s);
    for (const p of parts) {
      const base = meshPart(p.s, (p.cell || 0.016) / detail, out), n = out.pos.length / 3, flat = typeof p.c === 'number' ? hex(p.c) : null, pb = p.s.b, S = solid.filter(e => e.b.every((v, i) => i < 3 ? v < pb[i + 3] + 0.13 : v > pb[i - 3] - 0.13));
      const near = (x, y, z, m) => { for (const s of S) { const b = s.b; if (x < b[0] - m || y < b[1] - m || z < b[2] - m || x > b[3] + m || y > b[4] + m || z > b[5] + m) continue; m = min(m, s.f(x, y, z)); } return m; };
      for (let i = base; i < n; i++) {
        const x = out.pos[i * 3], y = out.pos[i * 3 + 1], z = out.pos[i * 3 + 2], a = out.nrm[i * 3], b = out.nrm[i * 3 + 1], c = out.nrm[i * 3 + 2];
        let o = 0; for (const [d, w] of [[0.012, 0.3], [0.03, 0.3], [0.065, 0.24], [0.12, 0.16]]) o += w * clamp(1 - near(x + a * d, y + b * d, z + c * d, d) / d, 0, 1);
        const C = flat || p.c(x, y, z); col.push(C[0] * 255, C[1] * 255, C[2] * 255, 255 * clamp(1 - o * 1.05, p.ao || 0.12, 1));
        mat.push(255 * (p.g === undefined ? 0.2 : p.g), 0, 255 * (p.grain === undefined ? 0.4 : p.grain), 255 * (p.glow || 0));
        const W = typeof p.b === 'number' ? [[p.b, 1]] : p.b(x, y, z), w = [0, 1, 2, 3].map(q => W[q] ? Math.round(W[q][1] * 255) : 0); w[0] += 255 - w[0] - w[1] - w[2] - w[3];   // heaviest bone first
        for (let q = 0; q < 4; q++) { si.push(W[q] ? W[q][0] : 0); sw.push(w[q]); }
      }
    }
    return { pos: new Float32Array(out.pos), nrm: new Int8Array(out.nrm.map(v => Math.round(v * 127))), col: new Uint8Array(col), mat: new Uint8Array(mat), si: new Uint8Array(si), sw: new Uint8Array(sw), idx: new Uint32Array(out.idx) };
  }

  // ── the shared skeleton ─────────────────────────────────────────────────
  // Legs in order: left front, right front, left hind, right hind. +x is the animal's left, +z its front.
  const LEGS = ['LF', 'RF', 'LH', 'RH'], BONES = ['hip', 'chest', 'neck', 'head', 'eyes', 'glad', 'smile', 'mouth', 'earL', 'earR', 'tail1', 'tail2', 'tail3', ...LEGS.flatMap(l => ['up' + l, 'lo' + l, 'ft' + l])];
  const B = {}; BONES.forEach((n, i) => { B[n] = i; });

  // ── species ─────────────────────────────────────────────────────────────
  // Lengths are hero heights. Pure data; buildParts says what each field does.
  //   leg   h joint height, z [front, hind], x spread, r [top, middle, ankle], an ankle height, bend [out, front, hind]: rest offset of the middle joint
  //   foot  [half width, height, half length], colour, toes
  //   body  ellipsoids [y, z, rx, ry, rz], split between hip and chest
  //   neck  base [y, z, r]; head centre [y, z]; end radius    bow, dip: how far the front sinks and the head nods to graze
  //   skull [rx, ry, rz]; snout [y, z, rx, ry, rz] from the head centre
  //   coat  base colour; spots [[x, y, z], [rx, ry, rz], colour, one side only]
  //   ear   {p base, d direction, n facing, l length, w width, c, c2 inner, tip}
  const SPECIES = {
    mira: { id: 'mira', name: 'Cloudcow', shadow: [0.23, 0.36],
      leg: { h: 0.27, z: [0.155, -0.165], x: 0.105, r: [0.062, 0.044, 0.04], an: 0.05, bend: [0, 0.035, -0.04] }, foot: [0.047, 0.05, 0.052, 0x5a4038],
      body: [[0.41, 0, 0.17, 0.155, 0.27]], neck: [0.44, 0.2, 0.09], head: [0.56, 0.38, 0.08], bow: 0.13, dip: 0.5, skull: [0.118, 0.116, 0.112], snout: [-0.05, 0.1, 0.092, 0.066, 0.062],
      coat: 0xa9673f, spots: [[[0, 0.505, 0.485], [0.12, 0.07, 0.066], 0xf3b7a4], [[0, 0.62, 0.48], [0.032, 0.11, 0.1], 0xfaf0dc], [[0.105, 0.09, 0.155], [0.09, 0.09, 0.09], 0xf7ead2], [[0.105, 0.09, -0.165], [0.09, 0.09, 0.09], 0xf7ead2]],
      eye: [0.62, 0.1, 1], nostril: [0.026, 0.0], wool: { c: 0xfbf1dc, c2: 0xe7d2b0, at: [0.45, -0.015], r: [0.185, 0.165, 0.265], puff: 0.074, n: 50, top: [[0, 0.655, 0.35, 0.052], [0.052, 0.635, 0.335, 0.045], [-0.052, 0.635, 0.335, 0.045]] },
      ear: { p: [0.1, 0.03, -0.005], d: [1, -0.3, 0.05], n: [0.1, -0.2, 1], l: 0.12, w: 0.034, c: 0xa9673f, c2: 0xf3b7a4 }, horn: { c: 0xf2dfb4, p: [[0.07, 0.08, 0, 0.026], [0.122, 0.115, 0.005, 0.022], [0.134, 0.175, 0.015, 0.008]] },
      tail: [[0.47, -0.25, 0.022], [0.38, -0.325, 0.018], [0.29, -0.335, 0.018], [0.22, -0.335, 0.04]], tailC: 0xfbf1dc, collar: { c: 0xf28524, at: [0.47, 0.262], r: [0.1, 0.092], tip: 0.75, bell: 0xe3b04b } },
    cinder: { id: 'cinder', name: 'Embertusk', shadow: [0.27, 0.38],
      leg: { h: 0.2, z: [0.17, -0.17], x: 0.15, r: [0.075, 0.062, 0.056], an: 0.045, bend: [0, 0.025, -0.03] }, foot: [0.062, 0.042, 0.066, 0x37302f, 3],
      body: [[0.27, 0, 0.21, 0.13, 0.3]], neck: [0.27, 0.22, 0.11], head: [0.27, 0.38, 0.095], bow: 0.05, dip: 0.3, skull: [0.125, 0.1, 0.115], snout: [-0.035, 0.1, 0.083, 0.062, 0.07],
      coat: 0xb4603f, spots: [[[0, 0.235, 0.5], [0.12, 0.05, 0.06], 0xdd9a72], [[0, 0.13, 0], [0.2, 0.06, 0.3], 0xd58d64]],
      eye: [0.66, 0.24, 1], nostril: [0.03, 0.008], shell: { c: 0x4b4347, c2: 0x2f292d, hot: 0xff7a1e, at: [0.29, -0.02], r: [0.262, 0.2, 0.33], spikes: [[0.17, 0.085], [0.03, 0.115], [-0.12, 0.1], [-0.25, 0.07]] },
      ear: { p: [0.1, 0.075, -0.03], d: [1, 0.45, -0.2], n: [0, 0, 1], l: 0.085, w: 0.03, c: 0xb4603f, c2: 0x7a3526, tip: 0.4 }, horn: { c: 0xf6e2bd, p: [[0.07, -0.045, 0.1, 0.026], [0.118, -0.03, 0.155, 0.023], [0.125, 0.05, 0.185, 0.008]] }, nose: { c: 0xf6e2bd, p: [[0, 0.01, 0.13, 0.034], [0, 0.075, 0.17, 0.02], [0, 0.125, 0.17, 0.007]] },
      tail: [[0.24, -0.28, 0.06], [0.2, -0.38, 0.045], [0.19, -0.46, 0.036], [0.21, -0.55, 0.036]], club: { c: 0x4b4347, r: 0.075, hot: 0xff7a1e } },
    sorn: { id: 'sorn', name: 'Dunestrider', shadow: [0.18, 0.3],
      leg: { h: 0.52, z: [0.14, -0.16], x: 0.078, r: [0.062, 0.036, 0.027], an: 0.04, bend: [0, 0.04, -0.055] }, foot: [0.046, 0.038, 0.056, 0x8a5a36, 2],
      body: [[0.58, 0, 0.128, 0.122, 0.235]], neck: [0.6, 0.18, 0.072], head: [0.955, 0.33, 0.045], bow: 0.2, dip: 0.75, bendNeck: 0.05, skull: [0.074, 0.074, 0.08], snout: [-0.03, 0.085, 0.052, 0.045, 0.066],
      coat: 0xe3aa62, spots: [[[0, 0.92, 0.45], [0.09, 0.055, 0.075], 0xf8e2b8], [[0, 0.47, 0], [0.14, 0.07, 0.24], 0xf6dba8], [[0.078, 0.1, 0.14], [0.08, 0.13, 0.09], 0xa9683c], [[0.078, 0.1, -0.16], [0.08, 0.13, 0.09], 0xa9683c], [[0, 0.72, 0.2], [0.09, 0.15, 0.03], 0xf6dba8]],
      eye: [0.72, 0.16, 0.8], nostril: [0.018, 0.006], lash: 1, hump: [0.69, -0.03, 0.1, 0.1, 0.125, 0xc07c42], tuft: { c: 0x9a5530, at: [[0, 0.085, 0.01, 0.036], [0.025, 0.07, 0.035, 0.026], [-0.025, 0.07, 0.035, 0.026], [0, 0.06, -0.05, 0.03]] },
      ear: { p: [0.048, 0.055, -0.015], d: [0.75, 1, -0.15], n: [0.3, -0.1, 1], l: 0.13, w: 0.026, c: 0xe3aa62, c2: 0xd98a6a, tip: 0.35 }, rug: { c: 0xc4472f, c2: 0xf4d58c, c3: 0x2f8d8c, z: 0.105 },
      tail: [[0.63, -0.225, 0.026], [0.53, -0.29, 0.018], [0.44, -0.3, 0.016], [0.37, -0.3, 0.036]], tailC: 0x9a5530 },
    dusk: { id: 'dusk', name: 'Lanternhorn', shadow: [0.17, 0.3],
      leg: { h: 0.38, z: [0.13, -0.15], x: 0.075, r: [0.06, 0.032, 0.025], an: 0.045, bend: [0, 0.03, -0.055] }, foot: [0.034, 0.045, 0.042, 0x2e2a3c, 2],
      body: [[0.44, 0.03, 0.12, 0.125, 0.18], [0.44, -0.12, 0.112, 0.112, 0.14]], neck: [0.48, 0.16, 0.08], head: [0.68, 0.27, 0.058], bow: 0.18, dip: 0.55, skull: [0.082, 0.08, 0.086], snout: [-0.032, 0.088, 0.05, 0.044, 0.06],
      coat: 0x5d7fb0, spots: [[[0, 0.635, 0.375], [0.075, 0.045, 0.07], 0xdfe9f6], [[0, 0.33, -0.02], [0.12, 0.065, 0.25], 0xdfe9f6], [[0.08, 0.6, -0.14], [0.022, 0.022, 0.022], 0xdfe9f6], [[0.08, 0.53, -0.07], [0.03, 0.022, 0.024], 0xdfe9f6], [[0.09, 0.54, -0.19], [0.03, 0.022, 0.024], 0xdfe9f6], [[0.09, 0.53, 0.02], [0.03, 0.022, 0.022], 0xdfe9f6], [[0.075, 0.1, 0.13], [0.07, 0.11, 0.08], 0x3c4a74], [[0.075, 0.1, -0.15], [0.07, 0.11, 0.08], 0x3c4a74]],
      eye: [0.7, 0.14, 0.85], pad: 0x2e2a3c, tuft: { c: 0xf3f1ea, wide: 1, at: [[0, 0.5, 0.235, 0.075], [0.06, 0.53, 0.2, 0.06], [-0.06, 0.53, 0.2, 0.06], [0, 0.42, 0.21, 0.055], [0, 0.575, 0.215, 0.06], [0, 0.57, 0.12, 0.05]] },
      ear: { p: [0.07, 0.025, -0.03], d: [1, 0.12, -0.25], n: [0, 0, 1], l: 0.105, w: 0.028, c: 0x5d7fb0, c2: 0xdfb9c8, tip: 0.35 },
      antler: { c: 0xf0dcb8, lamp: 0xf28a22, cap: 0x6a4a34, main: [[0.035, 0.065, -0.02, 0.018], [0.1, 0.15, -0.06, 0.017], [0.2, 0.22, -0.065, 0.016], [0.23, 0.335, -0.02, 0.012]], tines: [[[0.085, 0.135, -0.05, 0.015], [0.09, 0.225, 0.02, 0.01]], [[0.2, 0.22, -0.065, 0.014], [0.285, 0.23, -0.03, 0.011]], [[0.155, 0.19, -0.065, 0.014], [0.14, 0.315, -0.09, 0.01]]], lamps: [[0.285, 0.165, -0.03, 0.036], [0.09, 0.175, 0.028, 0]] },
      tail: [[0.5, -0.24, 0.03], [0.51, -0.27, 0.035], [0.515, -0.295, 0.04], [0.52, -0.315, 0.032]], tailC: 0xf3f1ea },
    vesper: { id: 'vesper', name: 'Bloomtail', shadow: [0.2, 0.42],
      leg: { h: 0.17, z: [0.17, -0.16], x: 0.13, r: [0.05, 0.036, 0.032], an: 0.03, bend: [0.075, 0.01, -0.02] }, foot: [0.046, 0.026, 0.054, 0xf5b83d, 3],
      body: [[0.215, 0.06, 0.12, 0.098, 0.2], [0.205, -0.12, 0.115, 0.092, 0.17]], neck: [0.24, 0.2, 0.082], head: [0.335, 0.36, 0.078], bow: 0.03, dip: 0.3, skull: [0.118, 0.098, 0.105], snout: [-0.03, 0.075, 0.092, 0.05, 0.06],
      coat: 0x22a6a0, spots: [[[0, 0.27, 0.42], [0.13, 0.045, 0.12], 0xe9f0a4], [[0, 0.115, 0], [0.13, 0.05, 0.36], 0xe9f0a4], [[0.07, 0.3, 0.05], [0.03, 0.03, 0.034], 0x126e7c], [[0.075, 0.28, -0.05], [0.03, 0.03, 0.03], 0x126e7c], [[0.07, 0.27, -0.14], [0.028, 0.028, 0.03], 0x126e7c], [[0, 0.24, -0.38], [0.08, 0.1, 0.022], 0x126e7c], [[0, 0.24, -0.47], [0.08, 0.1, 0.02], 0x126e7c]],
      eye: [0.68, 0.32, 0.9], eyeR: 1.25, nostril: [0.022, 0.014], petals: { c: 0xf2577f, c2: 0xffc25a, n: 10, at: [0.29, 0.255], l: 0.165, w: 0.048 }, crest: { c: 0x8fd14a, c2: 0x4f9a35, at: [[0.3, 0.13, 0.1], [0.3, 0.045, 0.115], [0.295, -0.045, 0.11], [0.285, -0.13, 0.095]] },
      tail: [[0.2, -0.24, 0.078], [0.19, -0.38, 0.055], [0.24, -0.48, 0.04], [0.33, -0.53, 0.028]], fan: { c: 0x8fd14a, c2: 0x4f9a35, l: 0.16, w: 0.036 } },
    selene: { id: 'selene', name: 'Moonlop', shadow: [0.17, 0.24],
      leg: { h: 0.17, z: [0.1, -0.09], x: 0.075, r: [0.055, 0.042, 0.036], an: 0.035, bend: [0, 0.022, -0.03] }, foot: [0.04, 0.034, 0.055, 0xf4effb],
      body: [[0.24, -0.02, 0.135, 0.125, 0.165]], neck: [0.29, 0.09, 0.08], head: [0.4, 0.19, 0.08], bow: 0.05, dip: 0.5, skull: [0.125, 0.112, 0.112], snout: [-0.035, 0.085, 0.052, 0.038, 0.045],
      coat: 0xb39ae0, spots: [[[0, 0.35, 0.3], [0.085, 0.055, 0.08], 0xf6f0ff], [[0, 0.2, 0.12], [0.1, 0.1, 0.07], 0xf6f0ff], [[0, 0.13, -0.02], [0.12, 0.05, 0.15], 0xf6f0ff], [[0.085, 0.375, 0.29], [0.026, 0.02, 0.05], 0xf0a3c8]],
      eye: [0.62, 0.12, 1], eyeR: 1.3, pad: 0xe07aa8,
      ear: { p: [0.055, 0.085, -0.03], d: [0.42, 1, -0.16], n: [0.25, 0.1, 1], l: 0.36, w: 0.054, c: 0xb39ae0, c2: 0xf3b6d6, tip: 0.8 }, gems: { c: 0x8ff0d0, at: [[0, 0.385, -0.03, 0.036, 0.11, 0], [0.062, 0.355, -0.055, 0.027, 0.08, 0.5], [-0.062, 0.355, -0.065, 0.027, 0.075, -0.5]] },
      tail: [[0.27, -0.16, 0.05], [0.31, -0.2, 0.06], [0.36, -0.235, 0.06], [0.39, -0.25, 0.06]], brush: { c: 0xf6f0ff, c2: 0xb39ae0, r: 0.1, n: 16, puff: 0.05 } },
  };

  // Joints, leg lengths and parts of a species; worked out once.
  const frames = {};
  function frameOf(k) {
    if (frames[k.id]) return frames[k.id];
    const L = k.leg, J = {}, T = k.tail, mz = [0, k.snout[0] - k.snout[3] * 0.5, k.snout[1] + k.snout[4]];
    J.hip = [0, L.h, L.z[1]]; J.chest = [0, L.h, L.z[0]]; J.neck = [0, k.neck[0], k.neck[1]]; J.head = [0, k.head[0], k.head[1]];
    J.eyes = J.glad = J.smile = J.mouth = J.head; if (k.ear) { J.earL = add(J.head, k.ear.p); J.earR = mirror(J.earL); } else J.earL = J.earR = J.head;
    for (let i = 0; i < 3; i++) J['tail' + (i + 1)] = [0, T[i][0], T[i][1]];
    const feet = LEGS.map((n, i) => { const s = i % 2 ? -1 : 1, z = L.z[i >> 1], h = [s * L.x, L.h, z], a = [s * (L.x + L.bend[0] * 0.8), L.an, z], m = [s * (L.x + L.bend[0]), (L.h + L.an) / 2 + (i > 1 ? 0.03 : 0) * L.h, z + L.bend[1 + (i >> 1)]]; J['up' + n] = h; J['lo' + n] = m; J['ft' + n] = a;
      return { n, s, x: a[0], z, pole: norm([s * L.bend[0], 0, L.bend[1 + (i >> 1)]]), l1: len(sub(m, h)), l2: len(sub(a, m)), d1: norm(sub(m, h)), d2: norm(sub(a, m)) }; });
    const F = frames[k.id] = { J, feet, mz, H: L.h, an: L.an, ll: L.h - L.an }; F.parts = buildParts(k, F); return F;
  }

  // ── parts of a species ──────────────────────────────────────────────────
  function buildParts(k, F) {
    const J = F.J, L = k.leg, out = [], H = J.head, put = (s, c, b, o) => out.push(Object.assign({ s, c, b }, o)), both = fn => { fn(1); fn(-1); };
    const trunk = z => { const w = ss(L.z[1] * 0.75, L.z[0] * 0.75, z); return w > 0.5 ? [[B.chest, w], [B.hip, 1 - w]] : [[B.hip, 1 - w], [B.chest, w]]; }, onTrunk = (x, y, z) => trunk(z);
    const hP = (p, r) => [H[0] + p[0], H[1] + p[1], H[2] + p[2], r], tone = (a, b, y0, y1) => { a = hex(a); b = hex(b); return (x, y) => mix(b, a, ss(y0, y1, y)); };
    // A leaf, petal or ear: base p, along d, facing n; the front shows c2 inside.
    const leaf = (p, d, n, l, w, c, c2, bone, o = {}) => { d = norm(d); const q = basis(d, n), i = qc(q), t = o.t || 0.4, tip = o.tip === undefined ? 0.5 : o.tip, a = hex(c), e = hex(c2); const prof = [0, 0.12, 0.25, 0.4, 0.55, 0.7, 0.85, 1].map(u => [0, l * u, 0.012 * sin(PI * u), w * (u < 0.4 ? lerp(0.45, 1, ss(-0.15, 0.4, u)) : lerp(1, tip, ss(0.4, 1.15, u) * 1.12))]);
      put(at(tube(prof, t), p, q), (x, y, z) => { const v = qr(i, [x - p[0], y - p[1], z - p[2]]), u = clamp(v[1] / l, 0, 1.2); return mix(a, e, v[2] > 0 || o.twoSided ? ss(0.78, 0.6, abs(v[0]) / (w * lerp(1, 0.75, abs(u - 0.4) * 1.6))) * ss(1.02, 0.86, u) * ss(0.02, 0.16, u) : 0); }, bone, Object.assign({ cell: 0.0115, grain: 0.3, ao: 0.4 }, o)); };
    // Puffs of wool over an ellipsoid.
    const puffs = (c, r, n, s) => { const a = [at(ell(...r), c)]; for (let i = 0; i < n; i++) { const y = 1 - 2 * (i + 0.5) / n, w = sqrt(1 - y * y), t = i * 2.39996; a.push(at(ell(s * (0.92 + 0.16 * sin(i * 7.3)), s * 0.92, s), [c[0] + w * cos(t) * r[0], c[1] + y * r[1], c[2] + w * sin(t) * r[2]])); } return uni(0.018, a); };

    // the hide: body, neck, head, legs and tail in one skin, weighted by the nearest shapes
    const flesh = [], fl = (b, s) => flesh.push({ b, s });
    for (const [y, z, a, b, c] of k.body) fl(-1, at(ell(a, b, c), [0, y, z]));
    const nb = [0, k.neck[0], k.neck[1], k.neck[2]], nm = [0, lerp(k.neck[0], H[1], 0.5) - (k.bendNeck || 0), lerp(k.neck[1], H[2], 0.5) + (k.bendNeck || 0), lerp(k.neck[2], k.head[2], 0.6)]; fl(B.neck, tube([nb, nm, [0, H[1], H[2] - 0.01, k.head[2]]]));
    const skull = uni(0.05, [at(ell(...k.skull), H), at(ell(...k.snout.slice(2)), hP([0, k.snout[0], k.snout[1]]))]); fl(B.head, skull);
    F.feet.forEach(f => { const [r0, r1, r2] = L.r, h = J['up' + f.n], m = J['lo' + f.n], a = J['ft' + f.n], hind = f.z < 0 ? 1.18 : 1; fl(B['up' + f.n], tube([[...h, r0 * hind], [...m, r1]])); fl(B['lo' + f.n], tube([[...m, r1], [...a, r2]])); });
    const T = k.tail; for (let i = 0; i < 3; i++) if (!(k.brush && i)) fl(B['tail' + (i + 1)], tube([[0, ...T[i]], [0, ...T[i + 1]]]));
    const skinW = (x, y, z) => { const d = flesh.map(e => [e.b, e.s.f(x, y, z)]).sort((a, b) => a[1] - b[1]), d0 = d[0][1], w = {}; let sum = 0; for (const [b, v] of d) { const e = exp((d0 - v) / 0.02); if (e < 0.03) break; sum += e; if (b < 0) for (const [t, u] of trunk(z)) w[t] = (w[t] || 0) + e * u; else w[b] = (w[b] || 0) + e; } return Object.keys(w).map(b => [+b, w[b] / sum]).sort((a, b) => b[1] - a[1]).slice(0, 4); };
    const coat = hex(k.coat), spots = k.spots.map(([p, r, c, one]) => ({ p, r, c: hex(c), one })), tc = k.tailC && hex(k.tailC);
    put(uni(0.035, flesh.map(e => e.s)), (x, y, z) => { let c = coat; for (const s of spots) { const d = hypot(((s.one ? x : abs(x)) - s.p[0]) / s.r[0], (y - s.p[1]) / s.r[1], (z - s.p[2]) / s.r[2]); if (d < 1.2) c = mix(c, s.c, ss(1.15, 0.85, d)); } if (tc && z < T[2][1] + 0.01 && y < T[2][0] + 0.02 || tc && k.id === 'dusk' && z < T[1][1] + 0.02) c = tc; return c; },
      skinW, { cell: 0.0135, grain: 0.3 });

    // hooves, pads and toes
    F.feet.forEach(f => { const [w, h, l, c, toes] = k.foot, a = J['ft' + f.n], z = a[2] + l * 0.25, s = []; if (!toes) s.push(at(ell(w, h, l), [a[0], h * 0.55, z])); else for (let i = 0; i < toes; i++) { const u = (i - (toes - 1) / 2) / toes * 2; s.push(tube([[a[0] + u * w * 0.35, h * 0.62, z - l * 0.4, h * 0.62], [a[0] + u * w * 0.8, h * 0.5, z + l * (0.75 - 0.25 * abs(u)), h * 0.56]])); }
      const body = uni(toes ? 0.012 : 0, s); put({ b: [body.b[0], max(0, body.b[1]), ...body.b.slice(2)], f: (x, y, q) => smax(body.f(x, y, q), -y, 0.012) }, c, B['ft' + f.n], { cell: 0.0105, g: 0.4, grain: 0.2, ao: 0.35 }); });

    // the face: eyes on the skull's surface, happy arcs, nose and mouth
    const march = d => { d = norm(d); let t = 0; for (let i = 0; i < 60; i++) t += max(0.0004, -skull.f(...add(H, mul(d, t)))) * 0.8; return add(H, mul(d, t)); }, grad = p => { const e = 0.002; return norm([0, 1, 2].map(i => { const a = p.slice(), b = p.slice(); a[i] += e; b[i] -= e; return skull.f(...a) - skull.f(...b); })); };
    const front = (x, y) => { let z = H[2] + 0.3; for (let i = 0; i < 60; i++) z -= skull.f(x, H[1] + y, z) * 0.8; return z; }, er = 0.0165 * (k.eyeR || 1.1);
    J.eyes = J.glad = [0, march(k.eye)[1], H[2]];
    both(s => { const p = march([s * k.eye[0], k.eye[1], k.eye[2]]), n = grad(p), up = ortho([0, 1, 0], n), q = basis(up, n), e = v => add(p, qr(q, v)), g = { ghost: 1, grain: 0 };
      put(at(ell(er, er * 1.45, er * 0.55), p, q), 0x2a1712, B.eyes, { g: 1, cell: 0.0068, ...g }); put(at(ell(er * 0.4, er * 0.42, er * 0.3), e([-er * 0.3, er * 0.6, er * 0.45])), 0xffffff, B.eyes, { glow: 0.85, g: 0, cell: 0.004, ...g });
      put(tube([[-1.15, -0.35], [-0.6, 0.45], [0, 0.72], [0.6, 0.45], [1.15, -0.35]].map(([x, y]) => [...e([x * er, y * er, er * 0.12]), er * 0.26])), 0x2a1712, B.glad, { cell: 0.006, g: 0.2, ...g });
      if (k.lash) put(tube([[1.3, 0.9, 0.2], [0.2, 1.7, 0.32], [-1.0, 1.25, 0.2]].map(([x, y, r]) => [...e([x * er * s, y * er, er * 0.3]), er * r])), 0x7a4228, B.head, { cell: 0.006, ...g });
      if (k.nostril) put(at(ell(0.008, 0.0095, 0.005), [s * k.nostril[0], H[1] + k.snout[0] + k.nostril[1] + 0.012, front(s * k.nostril[0], k.snout[0] + k.nostril[1] + 0.012)]), 0x8a4a40, B.head, { cell: 0.0055, ...g }); });
    if (k.pad) put(at(ell(0.021, 0.015, 0.013), [0, H[1] + k.snout[0] + 0.017, front(0, k.snout[0] + 0.017)]), k.pad, B.head, { cell: 0.0075, g: 0.8, ghost: 1 });
    { const my = k.snout[0] - k.snout[3] * 0.42, w = k.snout[2] * 0.42; J.smile = J.mouth = [0, H[1] + my, front(0, my)]; put(tube([-1, -0.5, 0, 0.5, 1].map(u => [u * w, H[1] + my + u * u * 0.011, front(u * w, my + u * u * 0.011), 0.0042])), 0x5c2a24, B.smile, { cell: 0.006, ghost: 1, grain: 0 }); put(at(ell(w * 0.62, 0.016, 0.009), J.mouth), 0x7a2c2a, B.mouth, { cell: 0.0068, ghost: 1, grain: 0 }); }

    // what makes each species itself
    const E = k.ear; if (E) both(s => leaf(hP([s * E.p[0], E.p[1], E.p[2]]).slice(0, 3), [s * E.d[0], E.d[1], E.d[2]], [s * E.n[0], E.n[1], E.n[2]], E.l, E.w, E.c, E.c2, s > 0 ? B.earL : B.earR, { tip: E.tip }));
    const horn = (h, b) => put(tube(h.p.map(p => hP(p, p[3]))), tone(0xffffff, h.c, H[1] + h.p[0][1], H[1] + h.p[0][1] + 0.4), b, { cell: 0.0105, g: 0.55, grain: 0.15, ao: 0.35 });
    if (k.horn) both(s => horn({ c: k.horn.c, p: k.horn.p.map(p => [s * p[0], p[1], p[2], p[3]]) }, B.head)); if (k.nose) horn(k.nose, B.head);
    const W = k.wool; if (W) { const c = [0, ...W.at]; put(puffs(c, W.r, W.n, W.puff), tone(W.c, W.c2, c[1] - W.r[1] - 0.04, c[1] - 0.02), onTrunk, { cell: 0.0155, g: 0.05, grain: 1, ao: 0.42 }); put(uni(0.016, W.top.map(([x, y, z, r]) => at(ell(r, r, r), [x, y, z]))), W.c, B.head, { cell: 0.0125, g: 0.05, grain: 1, ao: 0.45 }); }
    if (k.collar) { const C = k.collar, p = [0, ...C.at], q = qx(C.tip); put(at(tor(C.r[0], C.r[1], 0.017), p, q), C.c, B.neck, { cell: 0.0105, ao: 0.4 }); const b = add(p, qr(q, [0, -0.03, C.r[1] + 0.008])); put(uni(0.01, [at(ell(0.03, 0.03, 0.03), b), at(ell(0.036, 0.01, 0.036), add(b, [0, -0.022, 0]))]), C.bell, B.neck, { cell: 0.0095, g: 0.85, grain: 0.1, ao: 0.4 }); }
    const S = k.shell; if (S) { const c = [0, ...S.at], r = S.r, rim = c[1] - 0.05, dome = d => { const e = at(ell(r[0] - d, r[1] - d, r[2] - d), c); return { b: [e.b[0], rim - 0.03, ...e.b.slice(2)], f: (x, y, z) => smax(e.f(x, y, z), rim + 0.05 * (abs(z - c[2]) / r[2]) - y, 0.02) }; };
      let p = dome(0); for (const z of [0.2, 0.065, -0.085, -0.22]) p = cut(p, slab([0, c[1], c[2] + z], norm([0, -z * 0.8, 1]), 0.0105), 0.012); both(s => { p = cut(p, slab([s * 0.105, c[1] + 0.16, 0], norm([1, s * -0.55, 0]), 0.0095), 0.012); });
      put(p, tone(S.c, S.c2, rim, c[1] + 0.12), onTrunk, { cell: 0.0115, g: 0.35, grain: 0.9, ao: 0.4 }); put(dome(0.022), S.hot, onTrunk, { cell: 0.016, glow: 0.8, grain: 0.2, ao: 0.8, ghost: 1 });
      for (const [z, h] of S.spikes) { const u = (z - c[2]) / r[2], y = c[1] + r[1] * sqrt(1 - u * u); put(tube([[0, y - 0.03, z, 0.05], [0, y + h * 0.5, z - h * 0.2, 0.03], [0, y + h, z - h * 0.55, 0.007]]), tone(0xe58a4a, S.c, y + h * 0.35, y + h), onTrunk, { cell: 0.0115, g: 0.4, grain: 0.7, ao: 0.4 }); } }
    if (k.club) { const [y, z] = T[3], c = k.club, a = [at(ell(c.r, c.r * 0.85, c.r), [0, y, z])], b = []; for (let i = 0; i < 5; i++) { const t = i * TAU / 5 + 0.3; b.push(tube([[0, y, z, 0.03], [cos(t) * c.r * 1.35, y + sin(t) * c.r * 1.15, z - 0.02, 0.009]])); } put(uni(0.012, a.concat(b)), tone(c.c, 0x2f292d, y - 0.06, y + 0.05), B.tail3, { cell: 0.0115, g: 0.35, grain: 0.9, ao: 0.4 }); }
    if (k.hump) { const [y, z, a, b, c, col] = k.hump; put(uni(0.05, [at(ell(a, b, c), [0, y, z]), at(ell(a * 0.6, b * 0.5, c * 0.6), [0, y + b * 0.62, z - 0.012])]), tone(col, k.coat, y - 0.06, y + 0.08), onTrunk, { cell: 0.013, g: 0.08, grain: 0.9, ao: 0.4 }); }
    if (k.tuft) { const U = k.tuft, p = U.wide ? U.at : U.at.map(q => hP(q, q[3])); put(uni(0.02, p.map(([x, y, z, r]) => at(ell(r, r, r), [x, y, z]))), U.c, U.wide ? skinW : B.head, { cell: 0.012, g: 0.05, grain: 1, ao: 0.42, ghost: U.wide }); }
    if (k.rug) { const R = k.rug, [y, z0, a, b, c] = k.body[0], e = at(ell(a + 0.013, b + 0.013, c + 0.013), [0, y, z0]), z1 = k.hump[1], c1 = hex(R.c), c2 = hex(R.c2), c3 = hex(R.c3), low = y - 0.055;
      put({ b: [e.b[0], low - 0.01, z1 - R.z - 0.01, e.b[3], e.b[4], z1 + R.z + 0.01], f: (x, q, z) => max(smax(abs(e.f(x, q, z)) - 0.013, abs(z - z1) - R.z, 0.01), low - q) }, (x, q, z) => { const u = abs(z - z1) / R.z, h = q - low; return u > 0.82 || h < 0.02 ? c2 : u > 0.6 || h > 0.05 && h < 0.075 ? c3 : c1; }, onTrunk, { cell: 0.0105, g: 0.05, grain: 0.9, ao: 0.4 });
      both(s => { for (const d of [-0.075, 0, 0.075]) { let x = 0.2; const Y = low - 0.012; for (let i = 0; i < 30; i++) x -= e.f(x, Y, z1 + d) * 0.7; put(at(ell(0.014, 0.022, 0.014), [s * x, Y - 0.008, z1 + d]), R.c3, onTrunk, { cell: 0.0095, ao: 0.5 }); } }); }
    const A = k.antler; if (A) both(s => { const m = p => hP([s * p[0], p[1], p[2]], p[3]); put(uni(0.012, [A.main, ...A.tines].map(t => tube(t.map(m)))), A.c, B.head, { cell: 0.0105, g: 0.3, grain: 0.5, ao: 0.45 });
      for (const [x, y, z, r] of A.lamps) if (r) { const p = m([x, y, z, 0]).slice(0, 3); put(at(ell(r, r * 1.15, r), p), A.lamp, B.head, { cell: 0.0105, glow: 0.9, grain: 0, g: 0.5, ghost: 1 }); put(uni(0, [at(ell(r * 0.75, r * 0.32, r * 0.75), add(p, [0, r * 1.05, 0])), at(ell(r * 0.65, r * 0.28, r * 0.65), add(p, [0, -r * 1.1, 0])), tube([[...add(p, [0, r, 0]), 0.007], [...add(p, [0, 0.062, 0]), 0.007]])]), A.cap, B.head, { cell: 0.0088, g: 0.5, ao: 0.5 }); } });
    const Q = k.petals; if (Q) { const c = [0, ...Q.at], ax = norm([0, 0.42, 1]); for (let i = 0; i < Q.n; i++) { const t = (i + 0.5) / Q.n * TAU, r = qr(basis(ax, [0, 1, 0]), [sin(t), 0, cos(t)]), low = r[1] < 0 ? 1 - 0.45 * -r[1] : 1; leaf(add(c, mul(r, 0.075)), add(r, mul(ax, 0.38 + 0.1 * (i % 2))), ax, Q.l * low, Q.w, Q.c, Q.c2, B.neck, { tip: 0.55, t: 0.34 }); } }
    if (k.crest) for (const [y, z, l] of k.crest.at) leaf([0, y - 0.012, z], [0, 1, -0.75], [1, 0, 0], l, 0.036, k.crest.c, k.crest.c2, onTrunk, { tip: 0.2, twoSided: 1 });
    if (k.fan) { const p = [0, T[3][0], T[3][1]], a = k.fan; for (const s of [-1, -0.4, 0.25, 0.9]) leaf(p, [s * 0.75, 1 - abs(s) * 0.35, -0.35], [0, 0.35, 1], a.l * (1 - 0.15 * abs(s)), a.w, a.c, a.c2, B.tail3, { tip: 0.25, twoSided: 1 }); }
    if (k.gems) for (const [x, y, z, w, h, r] of k.gems.at) put(at(gem(w, h), [x, y, z], qe(-0.35, 0, -r)), tone(0xe8fff6, k.gems.c, y - h * 0.3, y + h), onTrunk, { cell: 0.0088, glow: 0.3, g: 0.95, grain: 0, ao: 0.6 });
    if (k.brush) { const p = [0, T[3][0], T[3][1]], a = k.brush; put(puffs(p, [a.r * 0.78, a.r, a.r * 0.78], a.n, a.puff), tone(a.c, a.c2, p[1] - a.r * 1.1, p[1] + a.r * 0.4), B.tail2, { cell: 0.013, g: 0.05, grain: 1, ao: 0.45 }); }
    return out;
  }

  // ── motion ──────────────────────────────────────────────────────────────
  const CLIPS = { graze: 4.6, happy: 0.66 };                       // seconds per loop; idle and walk come from speed
  const gnd = (x, z, h) => [x, h * CT - z * ST, h * ST + z * CT], UP = gnd(0, 0, 1), LT = qx(LEAN * TILT), LU = qr(LT, [0, 1, 0]);
  class Animal {
    constructor(look, o = {}) {
      this.look = look; this.F = frameOf(look); this.detail = o.detail || 0.7; this.height = o.height || 68; this.unit = this.height / VIS;
      this.seed = o.seed || 1; this.rnd = () => (this.seed = (this.seed * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 3; i++) this.rnd();
      this.time = this.rnd() * 9; this.speed = this.v = this.p = this.gx = this.gz = this.turn = this.lastPsi = this.drop = this.air = this.go = this.trot = this.blink = this.flick = 0; this.nextBlink = 1 + this.rnd() * 3; this.nextLook = 1 + this.rnd() * 3; this.look2 = [0, 0]; this.lookTo = [0, 0]; this.lag = [0, 0]; this.bob = null; this.vb = 0;
      this.w = { graze: 0, happy: 0 }; this.t = { graze: 0, happy: 0 }; this.action = null; this.moving = false;
      this.feet = this.F.feet.map(f => ({ s: f.s, hop: -1, planted: true, x: 0, z: 0, rx: 0, rz: 0, h: 0, pitch: 0, yaw: 0 }));
      this.m = new Float32Array(BONES.length * 16); this.toolS = 0; this.tool = null; this.frame = -1; this.setHeading(PI / 2, true); this.advance(0);
    }
    setHeading(a, now) { this.heading = a; this.goal = atan2(cos(a), sin(a) / DEPTH); if (now) { this.psi = this.lastPsi = this.goal; this.feet.forEach((f, i) => { this.home(f, i); f.x = this.gx + f.nx; f.z = this.gz + f.nz; f.yaw = this.psi; f.hop = -1; f.planted = true; }); } }
    setSpeed(v) { this.speed = v; }
    setAction(n) { n = CLIPS[n] ? n : null; if (n && n !== this.action && this.w[n] < 0.05) this.t[n] = 0; this.action = n; }
    home(f, i) { const r = this.F.feet[i], a = this.psi; f.nx = r.x * cos(a) + r.z * sin(a); f.nz = -r.x * sin(a) + r.z * cos(a); }   // where a foot rests under the body
    advance(dt, dx, dy) {
      dt = min(dt, 0.1); this.time += dt; if (dx === undefined) { dx = cos(this.heading) * this.speed * dt; dy = sin(this.heading) * this.speed * dt; }
      const mx = dx / this.unit, mz = dy / this.unit / DEPTH, dist = hypot(mx, mz); this.gx += mx; this.gz += mz; if (dt > 0) this.v += (dist / dt - this.v) * (1 - exp(-dt * 14));
      this.psi = wrap(this.psi + clamp(wrap(this.goal - this.psi) * (1 - exp(-dt * 9)), -6 * dt, 6 * dt)); const turn = dt > 0 ? wrap(this.psi - this.lastPsi) / dt : 0; this.lastPsi = this.psi; this.turn = lerp(this.turn, turn, 1 - exp(-dt * 10));
      for (const n in CLIPS) { this.w[n] = clamp(this.w[n] + (n === this.action ? dt : -dt) / 0.4, 0, 1); if (this.w[n] > 0) this.t[n] = (this.t[n] + dt / CLIPS[n]) % 1; }
      this.step(dt, dist); this.solve(dt);
    }
    // Walk: hind left, front left, hind right, front right. Faster: a trot on diagonal pairs.
    step(dt, dist) {
      const l = this.F.ll, s = this.v / sqrt(l), was = this.moving; this.moving = dist > 0 && this.v > 0.05; const trot = this.trot = clamp(ss(1, 1.8, s), this.trot - dt / 0.3, this.trot + dt / 0.3), D = l * (0.7 + 0.5 * s), duty = this.duty = min(lerp(0.68, 0.5, trot), 0.95 * l / D), L = duty * D, fx = sin(this.psi), fz = cos(this.psi), off = [lerp(0.25, 0.5, trot), lerp(0.75, 1, trot), 0, 0.5];
      if (this.moving) { if (!was) this.p = duty; this.p = (this.p + dist / D) % 1; }
      const busy = this.feet.map(f => f.hop >= 0);
      this.feet.forEach((f, i) => {
        this.home(f, i); const q = (this.p - off[i] + 2) % 1, lift = () => { f.planted = false; f.fx = f.rx; f.fz = f.rz; f.h0 = f.h; f.p0 = f.pitch; f.y0 = f.yaw; }, dy = () => wrap(this.psi - f.y0);
        const swing = (e, x, z) => { f.rx = lerp(f.fx, x, e); f.rz = lerp(f.fz, z, e); f.yaw = f.y0 + dy() * e; }, plant = (x, z) => { f.planted = true; f.hop = -1; f.x = this.gx + x; f.z = this.gz + z; f.rx = x; f.rz = z; f.h = f.pitch = 0; f.yaw = this.psi; };
        if (f.planted) { f.rx = f.x - this.gx; f.rz = f.z - this.gz; }
        const stance = this.moving && q < duty, a = L / 2 - q * D, tx = f.nx + (stance ? fx * a : 0), tz = f.nz + (stance ? fz * a : 0);
        if (f.hop >= 0) {                                         // a quick step back under the body
          f.hop += dt / (0.09 + 0.18 * l); const t = min(1, f.hop); swing(ss(0, 1, t), tx, tz); f.h = f.h0 * (1 - t) + sin(PI * t) * 0.14 * l; f.pitch = f.p0 * (1 - t) + 0.3 * sin(PI * t); if (t === 1) plant(tx, tz);
        } else if (stance) {
          if (!f.planted) plant(tx, tz); else if (hypot(f.rx - f.nx, f.rz - f.nz) > max(0.6 * L, 0.25 * l) || f.far || abs(wrap(this.psi - f.yaw)) > 0.6) { lift(); f.hop = 0; }
        } else if (this.moving) {
          if (f.planted) { lift(); f.s0 = (q - duty) / (1 - duty); }
          const u = (q - duty) / (1 - duty), t = clamp((u - f.s0) / (1 - f.s0 + 1e-6), 0, 1); swing(ss(0, 1, t) * 0.7 + t * 0.3, f.nx + fx * L / 2, f.nz + fz * L / 2); f.h = f.h0 * (1 - t) + sin(PI * Math.pow(t, 0.8)) * l * lerp(0.2, 0.32, trot); f.pitch = 0.75 * sin(PI * Math.pow(t, 0.6)) * (1 - 0.4 * t);
        } else if (!f.planted || (hypot(f.rx - f.nx, f.rz - f.nz) > 0.02 || abs(wrap(this.psi - f.yaw)) > 0.3) && !busy.some((b, j) => b && j !== 3 - i)) { lift(); f.hop = 0; busy[i] = true; }
      });
    }
    solve(dt) {
      const k = this.look, F = this.F, J = F.J, l = F.ll, G = {}, R = {}, t = this.time, m = this.go = clamp(this.go + clamp(ss(0.05, 0.35, this.v) - this.go, -dt / 0.3, dt / 0.3), 0, 1), trot = this.trot, wg = ss(0, 1, this.w.graze) * (1 - m), wh = ss(0, 1, this.w.happy) * (1 - m), hd = qy(this.psi);
      this.nextBlink -= dt; if (this.nextBlink < 0) { this.blink = 0.15; this.nextBlink = 1.5 + this.rnd() * 3.5; } this.blink = max(0, this.blink - dt);
      this.nextLook -= dt; if (this.nextLook < 0) { this.lookTo = this.rnd() < 0.4 ? [0, 0] : [this.rnd() * 0.2 - 0.08, this.rnd() * 1.2 - 0.6]; this.nextLook = 1.2 + this.rnd() * 3; this.flick = this.rnd() < 0.6 ? 0.36 : 0; this.fs = this.rnd() < 0.5 ? 1 : -1; } this.flick = max(0, this.flick - dt);
      for (let i = 0; i < 2; i++) this.look2[i] += (this.lookTo[i] - this.look2[i]) * (1 - exp(-dt * 5));
      const ph = this.p * TAU, br = sin(t * 2.2), hp = this.t.happy, up = clamp(hp / 0.62, 0, 1), air = this.air = sin(PI * up) * 0.3 * l * wh + sin(PI * up) * 0.035 * wh, sq = wh * (hp > 0.62 ? sin(PI * (hp - 0.62) / 0.38) : 0), gt = this.t.graze, chew = sin(gt * TAU * 11), g = wg * (1 - 0.8 * ss(0.62, 0.76, gt) * ss(1, 0.88, gt));   // grazing: mostly down, one look up while chewing
      const R0 = qm(LT, hd), Rb = qm(R0, qe(k.bow * 1.6 * g + 0.03 * cos(2 * ph) * trot * m - 0.1 * wh * cos(PI * up), 0, 0.05 * sin(ph) * m * (1 - trot) - clamp(this.turn * this.v * 0.05, -0.16, 0.16) + 0.07 * wh * sin(t * 9)));
      const bob = l * (0.035 * cos(2 * ph) * m * (0.4 + trot) - 0.03 * m) + br * 0.0025 * (1 - m) - sq * 0.16 * l - k.bow * 0.35 * g; const C = add(qr(LT, [0.012 * sin(ph) * m, F.H + bob, 0]), mul(UP, air));
      const want = this.feet.map(f => { const q = qm(LT, qm(qy(f.yaw), qx(f.pitch))); return { q, a: add(gnd(f.rx, f.rz, f.h + air), qr(q, [0, F.an, 0])) }; });
      const joint = (n, par, q) => { G[n] = add(G[par], qr(R[par], sub(J[n], J[par]))); R[n] = q; }, sway = 0.07 * cos(ph) * m, c0 = [0, F.H, 0];
      R.hip = qm(Rb, qe(0, sway - this.turn * 0.02, 0.04 * cos(ph) * m)); R.chest = qm(Rb, qe(0, -sway + this.turn * 0.03, -0.04 * cos(ph) * m)); G.hip = add(C, qr(Rb, sub(J.hip, c0))); G.chest = add(C, qr(Rb, sub(J.chest, c0)));
      // sink until every foot can reach the ground; one that would need too much is told to step
      let need = 0; F.feet.forEach((f, i) => { const par = i < 2 ? 'chest' : 'hip', h = add(G[par], qr(R[par], sub(J['up' + f.n], J[par]))), d = sub(want[i].a, h), a = -dot(d, LU), rr = (f.l1 + f.l2) * 0.993, o = sqrt(max(0, dot(d, d) - a * a)), low = o < rr ? a - sqrt(rr * rr - o * o) : 0.4 * l; this.feet[i].far = low > 0.3 * l; need = max(need, low); });
      this.drop = need > this.drop ? need : lerp(this.drop, need, 1 - exp(-dt * 16)); const dn = mul(LU, -min(this.drop, 0.42 * l)); G.hip = add(G.hip, dn); G.chest = add(G.chest, dn);
      F.feet.forEach((f, i) => { const par = i < 2 ? 'chest' : 'hip', h = add(G[par], qr(R[par], sub(J['up' + f.n], J[par]))); limb(f, h, want[i].a, qr(R0, f.pole), G, R); R['ft' + f.n] = want[i].q; });
      // neck and head; when grazing the neck angle that puts the muzzle on the ground is solved exactly
      const gl = (1 - wg) * (1 - m), look = this.look2, hy = look[1] * gl + clamp(wrap(this.goal - this.psi) * 0.4, -0.5, 0.5); joint('neck', 'chest', R.chest);
      const pitch = lerp(look[0] * gl + 0.05 * cos(2 * ph) * m - 0.02 - 0.22 * wh, k.dip + 0.05 * chew, g), headR = qm(qx(LEAN * TILT * g), qm(hd, qe(pitch, hy + 0.12 * wh * sin(t * 6), 0.14 * wh * sin(t * 9) + 0.05 * sin(ph) * m)));
      const a = sub(J.head, J.neck), n = qr(qc(R.chest), UP), cc = n[1] * a[1] + n[2] * a[2], cs = n[2] * a[1] - n[1] * a[2], hh = hypot(cc, cs), tgt = 0.012 - dot(UP, G.neck) - dot(UP, qr(headR, F.mz)), solved = atan2(cs, cc) + acos(clamp(tgt / hh, -1, 1));
      const np = lerp(0.035 * br * (1 - m) - 0.06 * cos(2 * ph - 0.6) * m - 0.08 * wh + look[0] * 0.3 * gl, wrap(solved), g); joint('neck', 'chest', qm(R.chest, qe(np, hy * 0.35, 0))); joint('head', 'neck', headR); for (const b of ['eyes', 'glad', 'smile', 'mouth']) joint(b, 'head', headR);
      // ears and tail follow late
      const y = G.head[1], vb = this.bob === null || dt <= 0 ? 0 : (y - this.bob) / dt, acc = dt > 0 ? clamp((vb - this.vb) / dt, -25, 25) : 0; this.bob = y; this.vb = vb; const h = dt / 2; for (let i = 0; i < 2; i++) { this.lag[1] += (-170 * this.lag[0] - 13 * this.lag[1] + acc * 1.1) * h; this.lag[0] = clamp(this.lag[0] + this.lag[1] * h, -0.5, 0.5); }
      const ear = s => qm(headR, qe(-0.45 * g - 0.28 * m * trot + this.lag[0] * 0.5, 0, -s * (this.lag[0] * 0.7 + 0.16 * g) + (this.fs === s ? 0.4 * sin(this.flick / 0.36 * TAU * 1.5) * (this.flick > 0 ? 1 : 0) : 0))); joint('earL', 'head', ear(1)); joint('earR', 'head', ear(-1));
      const wag = 0.2 * sin(t * 1.9) * (1 - wh) + 0.55 * wh * sin(t * 15) + 0.12 * sin(ph) * m - clamp(this.turn * 0.08, -0.4, 0.4), late = 0.24 * sin(t * 1.9 - 0.9) * (1 - wh) + 0.4 * wh * sin(t * 15 - 0.9) + 0.14 * sin(ph - 0.8) * m, lift = 0.12 * trot * m + 0.18 * wh;
      joint('tail1', 'hip', qm(R.hip, qe(lift - this.lag[0] * 0.3, wag * 0.7, 0))); joint('tail2', 'tail1', qm(R.tail1, qe(lift * 0.6, late * 0.7, 0))); joint('tail3', 'tail2', qm(R.tail2, qe(lift * 0.4, late * 0.7, 0)));
      const glad = wh > 0.5, open = max(wg * (0.35 + 0.35 * chew), wh * 0.9); for (let i = 0; i < BONES.length; i++) { const b = BONES[i]; let s = 1, sy = 1; if (b === 'eyes') { sy = this.blink > 0 ? 0.14 : 1; if (glad) s = sy = 0.001; } else if (b === 'glad') s = sy = glad ? 1 : 0.001; else if (b === 'smile') s = sy = open > 0.25 ? 0.001 : 1; else if (b === 'mouth') { s = open > 0.25 ? 1 : 0.001; sy = open > 0.25 ? open : 0.001; } mat4(this.m, i * 16, G[b], R[b], s, sy); }
      this.muzzle = dot(UP, add(G.head, qr(headR, F.mz)));        // height of the mouth above the ground
    }
    screen(v) { return { x: v[0] * this.unit, y: -(v[1] * cos(BODY_PITCH) - v[2] * sin(BODY_PITCH)) * this.unit }; }
    // Screen offset of the middle of a sole from the foot point, for drift checks.
    footPoint(i) { const m = this.m, o = B['ft' + LEGS[i]] * 16, a = -this.F.an; return this.screen([m[o + 4] * a + m[o + 12], m[o + 5] * a + m[o + 13], m[o + 6] * a + m[o + 14]]); }
    // What CharRig.render reads: a scene with one skinned mesh. Built on first use.
    get gl() { const o = this.own; if (o && o.detail === this.detail) return o; this.dispose(); const scene = new THREE.Scene(); scene.matrixWorldAutoUpdate = false; const mesh = skinned(prepare(this.look.id, this.detail), this.F.J); scene.add(mesh); return this.own = { detail: this.detail, scene, mesh, tools: {} }; }
    draw(ctx, x, y) { return person().draw.call(this, ctx, x, y); }
    dispose() { if (this.own) { this.own.mesh.skeleton.dispose(); this.own = null; } }
  }
  function limb(f, s, tgt, pole, G, R) {
    let d = sub(tgt, s), L = len(d) || 1e-5; const u = mul(d, 1 / L); L = clamp(L, abs(f.l1 - f.l2) + 1e-4, (f.l1 + f.l2) * 0.9995); const p = ortho(pole, u), ca = clamp((f.l1 * f.l1 + L * L - f.l2 * f.l2) / (2 * f.l1 * L), -1, 1), k = add(s, add(mul(u, f.l1 * ca), mul(p, f.l1 * sqrt(1 - ca * ca)))), e = add(s, mul(u, L));
    G['up' + f.n] = s; G['lo' + f.n] = k; G['ft' + f.n] = e; R['up' + f.n] = qm(basis(norm(sub(k, s)), p), qc(basis(f.d1, f.pole))); R['lo' + f.n] = qm(basis(norm(sub(e, k)), p), qc(basis(f.d2, f.pole)));
  }
  function mat4(M, o, p, q, s, sy) { const [x, y, z, w] = q; M[o] = (1 - 2 * (y * y + z * z)) * s; M[o + 1] = 2 * (x * y + w * z) * s; M[o + 2] = 2 * (x * z - w * y) * s; M[o + 3] = 0; M[o + 4] = 2 * (x * y - w * z) * sy; M[o + 5] = (1 - 2 * (x * x + z * z)) * sy; M[o + 6] = 2 * (y * z + w * x) * sy; M[o + 7] = 0; M[o + 8] = 2 * (x * z + w * y) * s; M[o + 9] = 2 * (y * z - w * x) * s; M[o + 10] = (1 - 2 * (x * x + y * y)) * s; M[o + 11] = 0; M[o + 12] = p[0]; M[o + 13] = p[1]; M[o + 14] = p[2]; M[o + 15] = 1; }

  // ── drawing: CharRig's renderer and atlas, its clay shading ─────────────
  const VERT = `
    #include <common>
    #include <skinning_pars_vertex>
    attribute vec4 aCol; attribute vec4 aMat;
    varying vec3 vN; varying vec3 vV; varying vec3 vR; varying vec4 vC; varying vec4 vM;
    void main() {
      vec3 objectNormal = normal; vec3 transformed = position;
      #include <skinbase_vertex>
      #include <skinnormal_vertex>
      #include <skinning_vertex>
      vec4 mv = modelViewMatrix * vec4(transformed, 1.0);
      vN = normalMatrix * objectNormal; vV = mv.xyz; vR = position; vC = aCol; vM = aMat;
      gl_Position = projectionMatrix * mv;
    }`;
  // Studio clay: wrapped warm key from the upper left, cool fill, bounce from the
  // ground, a rim along the top edge, vinyl gloss, and light bleeding red in skin.
  const FRAG = `
    varying vec3 vN; varying vec3 vV; varying vec3 vR; varying vec4 vC; varying vec4 vM;
    float h3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
    float vn(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y), mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
    void main() {
      vec3 n = normalize(vN); vec3 alb = pow(vC.rgb, vec3(2.2)); float gl = vM.x, skin = vM.y, gr = vM.z, glow = vM.w;
      float b = vn(vR * 34.0) * 0.6 + vn(vR * 105.0) * 0.4 * gr;
      vec3 dx = dFdx(vV), dy = dFdy(vV); float dbx = dFdx(b), dby = dFdy(b);
      vec3 r1 = cross(dy, n), r2 = cross(n, dx); float det = dot(dx, r1);
      vec3 g = sign(det) * (dbx * r1 + dby * r2);
      n = normalize(abs(det) * n - g * 0.0035 * (0.35 + gr));
      alb *= 0.93 + 0.14 * b;
      float ao = vC.a, ao2 = mix(ao, 1.0, 0.35);
      vec3 L = normalize(vec3(-0.5, 0.72, 0.62)), F = normalize(vec3(0.75, 0.1, 0.55)), V = vec3(0.0, 0.0, 1.0);
      float nl = dot(n, L), k = smoothstep(-0.38, 0.95, nl); vec3 kc = mix(vec3(k), vec3(smoothstep(-0.6, 0.9, nl), k, k * 0.97), 0.35 + 0.65 * skin);
      float sky = 0.5 + 0.5 * n.y;
      vec3 amb = mix(vec3(0.30, 0.27, 0.22), vec3(0.46, 0.50, 0.58), sky) * mix(vec3(ao), vec3(sqrt(ao), ao, ao * 0.96), 0.4 + 0.6 * skin);
      vec3 c = alb * (kc * vec3(1.22, 1.12, 0.98) * ao2 + amb + max(dot(n, F), 0.0) * vec3(0.10, 0.11, 0.14) * ao);
      vec3 H = normalize(L + V); float nh = max(dot(n, H), 0.0), fr = pow(1.0 - max(n.z, 0.0), 3.0);
      c += (pow(nh, mix(10.0, 95.0, gl)) * mix(0.035, 0.75, gl * gl) + pow(nh, 5.0) * 0.05) * ao * vec3(1.0, 0.96, 0.9);
      c += fr * (0.10 + 0.24 * smoothstep(-0.1, 0.8, n.y)) * mix(vec3(1.0, 0.95, 0.85), alb * 2.2, 0.55) * ao;
      c = mix(c, pow(vC.rgb, vec3(2.2)) * 1.9, glow);
      c = c / (1.0 + max(c - 0.72, 0.0) * 0.55);
      gl_FragColor = vec4(pow(clamp(c, 0.0, 1.0), vec3(0.4545)), 1.0);
    }`;

  const cache = {}; let mat = null, proto = null;
  const person = () => proto || (proto = Object.getPrototypeOf(CharRig.create(CharRig.LOOKS.hero)));   // people and animals leave the atlas the same way
  const available = () => typeof CharRig !== 'undefined' && CharRig.available();
  // Sculpt once per species and detail; the herd shares the mesh.
  function prepare(id, detail = 0.7) {
    const key = id + '@' + detail; if (cache[key]) return cache[key]; const d = sculpt(frameOf(SPECIES[id]).parts, detail), g = new THREE.BufferGeometry();
    for (const [n, a, size, unit] of [['position', d.pos, 3], ['normal', d.nrm, 3, true], ['aCol', d.col, 4, true], ['aMat', d.mat, 4, true], ['skinIndex', d.si, 4], ['skinWeight', d.sw, 4, true]]) g.setAttribute(n, new THREE.BufferAttribute(a, size, unit)); g.setIndex(new THREE.BufferAttribute(d.idx, 1)); return cache[key] = g;
  }
  function skinned(geo, J) {
    mat = mat || new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG }); const list = BONES.map(() => { const b = new THREE.Bone(); b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false; return b; }), inv = BONES.map(n => new THREE.Matrix4().makeTranslation(-J[n][0], -J[n][1], -J[n][2]));
    const m = new THREE.SkinnedMesh(geo, mat); m.frustumCulled = false; m.matrixAutoUpdate = false; m.bind(new THREE.Skeleton(list, inv), new THREE.Matrix4()); return m;
  }
  return { available, create: (id, o) => new Animal(SPECIES[id], o), prepare, SPECIES, CLIPS: Object.keys(CLIPS), DEPTH, BONES,
    sculpt: (id, detail = 0.7) => { const F = frameOf(SPECIES[id]); return Object.assign(sculpt(F.parts, detail), { J: F.J }); } };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = AnimalRig;
