// char_rig.js — rigged 3D characters for the walkable worlds (hero + townsfolk).
//
// Every character is one skinned mesh on one shared skeleton. Meshes are sculpted
// in code: a look (plain data, CharRig.LOOKS) is turned into coloured signed
// distance shapes, meshed with surface nets, given analytic normals, baked ambient
// occlusion and smooth skin weights. Motion is procedural: feet are planted at a
// ground point and held there until lift-off, legs and arms are IK, work clips are
// keyed poses. three.js (src/vendor/three.bundle.js, global THREE) draws all visible
// characters into one transparent atlas that is copied into the 2D scene.
//
//   if (CharRig.available()) {                    // false: no DOM, no WebGL2, context lost
//     const c = CharRig.create(CharRig.LOOKS.hero, { height: 68 });   // world px tall
//     // { view: radians } in the options: a true camera that high above the ground, for the turned halls (hall_view.js)
//     c.setHeading(Math.atan2(dy, dx));           // screen angle, y down
//     c.setSpeed(150);                            // world px/s, or pass real displacement below
//     c.setAction('hoe');                         // hoe chop mine water pick carry talk, or null
//     c.setSeat(19); c.setLantern(true);          // seated 19 px above the ground (0: on a stool of their own, null: standing); with a light: both go on under any action
//     c.advance(dt, dx, dy);                      // dx,dy = px really moved (omit: heading*speed*dt)
//     c.light = { key, dir, key2, dir2, amb, grit };  // optional, colours and directions [x, y, z] on the screen: lamplight and soot (hall_rig.js shine)
//     CharRig.render([c, ...], zoom * dpr);       // once per frame: every visible character
//     c.draw(ctx, footX, footY);                  // then in y-sort order; false = draw the sprite
//   }
//
// c.onHit = name => {}   fires when a tool lands (particles, sound).
// c.toolTip()            {x, y} px from the foot point to the working end of the tool.
// CharRig.look(set, slot)  the look of a townsperson: 'mira', 'a'..'i' (or 0..8). LOOKS holds all 55 by id.
// CharRig.prepare(look)  sculpts a look at once (the first render does it otherwise).
// CharRig.prepareStep([looks and tool names], ms)  does the same a few ms at a time: call it every
//                        frame until it returns 0; ready(look) tells when one may be drawn.
// CharRig.renderer()    the three.js renderer the characters use, or null; bldg_rig.js draws with it too, so
//                        the page opens one WebGL context. Leave its size and render target as you found them.
// CharRig.keep([looks])  frees every other look's mesh; call it when a world is left.
// CharRig.clay          the clay kit the other rigs are built from: vectors, shapes, sculptor, shading, camera.
// { detail: 1 } makes a finer mesh for close-ups; the default 0.7 is for the map.
const CharRig = (() => {
  'use strict';
  const { sin, cos, abs, min, max, sqrt, hypot, PI, exp, floor, ceil, atan2 } = Math;
  const TAU = PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;
  const ss = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const rad = d => d * PI / 180;

  // The map is a flat top-down plane but its art is painted from about 26 degrees up.
  // The body is seen from BODY_PITCH; the ground the feet work on from GROUND_PITCH.
  const BODY_PITCH = rad(27), GROUND_PITCH = rad(48), TILT = GROUND_PITCH - BODY_PITCH;
  const DEPTH = sin(GROUND_PITCH), VIS = 0.97, seen = (pitch, depth, tilt) => ({ pitch, depth, tilt, ct: cos(tilt), st: sin(tilt) }), OWN = seen(BODY_PITCH, DEPTH, TILT);   // VIS: drawn height of a 1-unit figure

  // ── small vector / quaternion kit (plain arrays) ────────────────────────
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const len = a => hypot(a[0], a[1], a[2]), norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const ortho = (v, n) => norm(sub(v, mul(n, dot(v, n))));       // v made perpendicular to unit n
  const qm = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
  const qr = (q, v) => { const u = [q[0], q[1], q[2]], t = mul(cross(u, v), 2); return add(add(v, mul(t, q[3])), cross(u, t)); };
  const qx = a => [sin(a / 2), 0, 0, cos(a / 2)], qy = a => [0, sin(a / 2), 0, cos(a / 2)], qz = a => [0, 0, sin(a / 2), cos(a / 2)];
  const qe = (p, y, r) => qm(qm(qy(y), qx(p)), qz(r));           // pitch forward, yaw left, roll
  // Quaternion of the rotation whose matrix columns are X, Y, Z.
  function qb(X, Y, Z) {
    const m00 = X[0], m10 = X[1], m20 = X[2], m01 = Y[0], m11 = Y[1], m21 = Y[2], m02 = Z[0], m12 = Z[1], m22 = Z[2], t = m00 + m11 + m22; let s;
    if (t > 0) { s = 0.5 / sqrt(t + 1); return [(m21 - m12) * s, (m02 - m20) * s, (m10 - m01) * s, 0.25 / s]; }
    if (m00 > m11 && m00 > m22) { s = 2 * sqrt(1 + m00 - m11 - m22); return [0.25 * s, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s]; }
    if (m11 > m22) { s = 2 * sqrt(1 + m11 - m00 - m22); return [(m01 + m10) / s, 0.25 * s, (m12 + m21) / s, (m02 - m20) / s]; }
    s = 2 * sqrt(1 + m22 - m00 - m11); return [(m02 + m20) / s, (m12 + m21) / s, 0.25 * s, (m10 - m01) / s];
  }
  const basis = (dir, pole) => { const z = ortho(pole, dir); return qb(cross(dir, z), dir, z); };   // Y = dir, Z = pole side
  const qc = q => [-q[0], -q[1], -q[2], q[3]];

  // ── signed distance shapes: { f(x,y,z), b:[x0,y0,z0,x1,y1,z1] } ─────────
  const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; };
  const smax = (a, b, k) => -smin(-a, -b, k);
  const ell = (rx, ry, rz) => { const ix = 1 / rx, iy = 1 / ry, iz = 1 / rz; return { b: [-rx, -ry, -rz, rx, ry, rz], f: (x, y, z) => { const a = x * ix, b = y * iy, c = z * iz, k0 = sqrt(a * a + b * b + c * c), k1 = hypot(a * ix, b * iy, c * iz); return k1 < 1e-9 ? -min(rx, ry, rz) : k0 * (k0 - 1) / k1; } }; };
  const box = (hx, hy, hz, r) => ({ b: [-hx, -hy, -hz, hx, hy, hz], f: (x, y, z) => { const a = abs(x) - hx + r, b = abs(y) - hy + r, c = abs(z) - hz + r; return hypot(max(a, 0), max(b, 0), max(c, 0)) + min(max(a, b, c), 0) - r; } });
  const tor = (R, r) => ({ b: [-R - r, -R - r, -r, R + r, R + r, r], f: (x, y, z) => hypot(hypot(x, y) - R, z) - r });      // axis z
  // Polyline tube; pts [[x,y,z,r],...]; flat < 1 squashes it along z (cloth ends, blades).
  function tube(pts, flat) {
    const fz = flat || 1, P = pts.map(p => [p[0], p[1], p[2] / fz, p[3]]), n = P.length - 1;
    const b = [9, 9, 9, -9, -9, -9]; for (const p of pts) for (let i = 0; i < 3; i++) { const r = i === 2 ? p[3] * fz : p[3]; b[i] = min(b[i], p[i] - r); b[i + 3] = max(b[i + 3], p[i] + r); }
    return { b, f: (x, y, z) => { z /= fz; let d = 9; for (let i = 0; i < n; i++) { const A = P[i], B = P[i + 1], bx = B[0] - A[0], by = B[1] - A[1], bz = B[2] - A[2], px = x - A[0], py = y - A[1], pz = z - A[2]; const h = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz + 1e-12), 0, 1); const e = hypot(px - bx * h, py - by * h, pz - bz * h) - A[3] - (B[3] - A[3]) * h; if (e < d) d = e; } return d * fz; } };
  }
  // Closed ring round the y axis: elliptical, with thickness and height that vary by angle (0 = front).
  const ring = (rx, rz, r, yo) => { const rf = typeof r === 'function' ? r : () => r, yf = yo || (() => 0); let R = 0, Y0 = 9, Y1 = -9; for (let i = 0; i < 24; i++) { const a = i * TAU / 24; R = max(R, rf(a)); Y0 = min(Y0, yf(a)); Y1 = max(Y1, yf(a)); } return { b: [-rx - R, Y0 - R, -rz - R, rx + R, Y1 + R, rz + R], f: (x, y, z) => { const a = atan2(x / rx, z / rz); return hypot(x - rx * sin(a), y - yf(a), z - rz * cos(a)) - rf(a); } }; };
  // Body of revolution with an elliptical section; pts [[y, rx, rz], ...] bottom up.
  function lathe(pts, k) {
    const n = pts.length, y0 = pts[0][0], y1 = pts[n - 1][0], K = k || 0.02; let RX = 0, RZ = 0; for (const p of pts) { RX = max(RX, p[1]); RZ = max(RZ, p[2]); }
    const tan = (i, c) => i === 0 ? (pts[1][c] - pts[0][c]) / (pts[1][0] - pts[0][0]) : i === n - 1 ? (pts[i][c] - pts[i - 1][c]) / (pts[i][0] - pts[i - 1][0]) : (pts[i + 1][c] - pts[i - 1][c]) / (pts[i + 1][0] - pts[i - 1][0]);
    const T = pts.map((p, i) => [tan(i, 1), tan(i, 2)]);
    const at_ = (y, c) => { y = clamp(y, y0, y1); let i = 0; while (i < n - 2 && y > pts[i + 1][0]) i++; const A = pts[i], B = pts[i + 1], h = B[0] - A[0], t = (y - A[0]) / h, t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * A[c] + (t3 - 2 * t2 + t) * h * T[i][c - 1] + (3 * t2 - 2 * t3) * B[c] + (t3 - t2) * h * T[i + 1][c - 1]; };
    return { b: [-RX, y0, -RZ, RX, y1, RZ], rx: y => at_(y, 1), rz: y => at_(y, 2), f: (x, y, z) => { const rx = at_(y, 1), rz = at_(y, 2), q = hypot(x / rx, z / rz); return smax(smax((q - 1) * min(rx, rz), y - y1, K), y0 - y, K); } };
  }
  // Surface of revolution from a 2D [r, y] polyline with a thickness (brims, shells).
  const rev = (pts, r) => { const t = tube(pts.map(p => [p[0], p[1], 0, p[2] || r])); const R = t.b[3]; return { b: [-R, t.b[1], -R, R, t.b[4], R], f: (x, y, z) => t.f(hypot(x, z), y, 0) }; };
  const uni = (k, ...s) => { const b = s[0].b.slice(); for (const e of s) for (let i = 0; i < 3; i++) { b[i] = min(b[i], e.b[i] - k * 0.25); b[i + 3] = max(b[i + 3], e.b[i + 3] + k * 0.25); } const F = s.map(e => e.f), n = F.length, X = s.map(e => e.b);
    return { b, f: (x, y, z) => { let d = 9; for (let i = 0; i < n; i++) { const c = X[i], m = d + k; if (x < c[0] - m || x > c[3] + m || y < c[1] - m || y > c[4] + m || z < c[2] - m || z > c[5] + m) continue; const e = F[i](x, y, z); d = k > 0 && d < 9 ? smin(d, e, k) : min(d, e); } return d; } }; };
  const cut = (a, c, k) => ({ b: a.b, f: (x, y, z) => smax(a.f(x, y, z), -c.f(x, y, z), k || 0.01) });
  const and = (a, c, k) => ({ b: a.b.map((v, i) => i < 3 ? max(v, c.b[i]) : min(v, c.b[i])), f: (x, y, z) => smax(a.f(x, y, z), c.f(x, y, z), k || 0.01) });
  const off = (a, d) => ({ b: a.b.map((v, i) => i < 3 ? v - d : v + d), f: (x, y, z) => a.f(x, y, z) - d });
  const gem = (w, h) => ({ b: [-w, -h, -w, w, h, w], f: (x, y, z) => { let d = -9; for (let i = 0; i < 3; i++) d = max(d, abs(x * cos(i * PI / 3 + 0.3) + z * sin(i * PI / 3 + 0.3))); const k = h * 0.45, sl = w / (h - k); return max(d - w, (d + (abs(y) - k) * sl - w) / hypot(1, sl)); } });   // six-sided crystal
  const slab = (c, n, h) => ({ b: [-9, -9, -9, 9, 9, 9], f: (x, y, z) => abs((x - c[0]) * n[0] + (y - c[1]) * n[1] + (z - c[2]) * n[2]) - h });
  const half = (c, n) => ({ b: [-9, -9, -9, 9, 9, 9], f: (x, y, z) => (x - c[0]) * n[0] + (y - c[1]) * n[1] + (z - c[2]) * n[2] });   // keeps the side n points away from
  const sym = a => ({ b: [-max(-a.b[0], a.b[3]), a.b[1], a.b[2], max(-a.b[0], a.b[3]), a.b[4], a.b[5]], f: (x, y, z) => min(a.f(x, y, z), a.f(-x, y, z)) });
  function at(a, p, q, s) {
    s = s || 1; const i = q ? qc(q) : null, b = [9, 9, 9, -9, -9, -9];
    for (let c = 0; c < 8; c++) { let v = [a.b[c & 1 ? 3 : 0] * s, a.b[c & 2 ? 4 : 1] * s, a.b[c & 4 ? 5 : 2] * s]; if (q) v = qr(q, v); for (let k = 0; k < 3; k++) { b[k] = min(b[k], v[k] + p[k]); b[k + 3] = max(b[k + 3], v[k] + p[k]); } }
    if (!i) return { b, f: (x, y, z) => a.f((x - p[0]) / s, (y - p[1]) / s, (z - p[2]) / s) * s };
    const X = qr(i, [1, 0, 0]), Y = qr(i, [0, 1, 0]), Z = qr(i, [0, 0, 1]);
    return { b, f: (x, y, z) => { x = (x - p[0]) / s; y = (y - p[1]) / s; z = (z - p[2]) / s; return a.f(X[0] * x + Y[0] * y + Z[0] * z, X[1] * x + Y[1] * y + Z[1] * z, X[2] * x + Y[2] * y + Z[2] * z) * s; } };
  }

  // ── meshing: surface nets, snapped to the surface ───────────────────────
  const hex = h => [(h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255];
  const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
  function* meshPart(P, cell, out) {
    const { f, b } = P.s, c = cell, x0 = b[0] - c * 1.1, y0 = b[1] - c * 1.1, z0 = b[2] - c * 1.1;
    const nx = ceil((b[3] - x0) / c) + 2, ny = ceil((b[4] - y0) / c) + 2, nz = ceil((b[5] - z0) / c) + 2, sx = 1, sy = nx, sz = nx * ny;
    const D = new Float32Array(nx * ny * nz), V = new Int32Array(nx * ny * nz).fill(-1);
    // sample in 4-cell blocks; a block whose centre is far from the surface needs no detail
    for (let k = 0; k < nz; k += 4) for (let j = 0; j < ny; j += 4, yield) for (let l = 0; l < nx; l += 4) {
      const m = f(x0 + (l + 1.5) * c, y0 + (j + 1.5) * c, z0 + (k + 1.5) * c), far = abs(m) > c * 5.5, k1 = min(nz, k + 4), j1 = min(ny, j + 4), l1 = min(nx, l + 4);
      for (let a = k; a < k1; a++) for (let b1 = j; b1 < j1; b1++) for (let d = l, i = l + b1 * sy + a * sz; d < l1; d++, i++) D[i] = far ? m : f(x0 + d * c, y0 + b1 * c, z0 + a * c);
    }
    const base = out.pos.length / 3, e = c * 0.08;
    let snaps = 0; for (let k = 0; k < nz - 1; k++, k % 3 || (yield)) for (let j = 0; j < ny - 1; j++) for (let l = 0; l < nx - 1; l++) {
      const i = l + j * sy + k * sz; let m = 0, n = 0, px = 0, py = 0, pz = 0;
      for (let q = 0; q < 8; q++) if (D[i + (q & 1) * sx + (q >> 1 & 1) * sy + (q >> 2) * sz] < 0) m |= 1 << q;
      if (m === 0 || m === 255) continue;
      for (let q = 0; q < 8; q++) for (let a = 1; a < 8; a <<= 1) if (!(q & a) && ((m >> q & 1) !== (m >> (q | a) & 1))) {
        const A = D[i + (q & 1) * sx + (q >> 1 & 1) * sy + (q >> 2) * sz], w = q | a, B = D[i + (w & 1) * sx + (w >> 1 & 1) * sy + (w >> 2) * sz], t = A / (A - B);
        px += (q & 1) + (a === 1 ? t : 0); py += (q >> 1 & 1) + (a === 2 ? t : 0); pz += (q >> 2) + (a === 4 ? t : 0); n++;
      }
      if (++snaps % 60 === 0) yield; let X = x0 + (l + px / n) * c, Y = y0 + (j + py / n) * c, Z = z0 + (k + pz / n) * c, gx = 0, gy = 1, gz = 0;
      for (let it = 0; it < 3; it++) {                             // tetrahedral gradient, two snaps, then the normal
        const A = f(X + e, Y - e, Z - e), B1 = f(X - e, Y - e, Z + e), C1 = f(X - e, Y + e, Z - e), D1 = f(X + e, Y + e, Z + e);
        gx = (A - B1 - C1 + D1) / (4 * e); gy = (C1 + D1 - A - B1) / (4 * e); gz = (B1 + D1 - A - C1) / (4 * e);
        const g = gx * gx + gy * gy + gz * gz; if (g < 1e-6 || it === 2) break;
        const s = clamp((A + B1 + C1 + D1) / 4 / g, -c * 0.6, c * 0.6); X -= gx * s; Y -= gy * s; Z -= gz * s;
      }
      const gl = hypot(gx, gy, gz) || 1; V[i] = out.pos.length / 3; out.pos.push(X, Y, Z); out.nrm.push(gx / gl, gy / gl, gz / gl);
    }
    const quad = (a, b2, c2, d, flip) => { if (a < 0 || b2 < 0 || c2 < 0 || d < 0) return; flip ? out.idx.push(a, c2, b2, a, d, c2) : out.idx.push(a, b2, c2, a, c2, d); };
    for (let k = 1; k < nz - 1; k++, k % 8 || (yield)) for (let j = 1; j < ny - 1; j++) for (let l = 1; l < nx - 1; l++) {
      const i = l + j * sy + k * sz, s = D[i] < 0;
      if (s !== D[i + sx] < 0) quad(V[i - sy - sz], V[i - sz], V[i], V[i - sy], !s);
      if (s !== D[i + sy] < 0) quad(V[i - sx - sz], V[i - sx], V[i], V[i - sz], !s);
      if (s !== D[i + sz] < 0) quad(V[i - sx - sy], V[i - sy], V[i], V[i - sx], !s);
    }
    return base;
  }
  // Sculpt a list of parts into typed vertex data, pausing often so a caller can spread it
  // over frames. Runs without a DOM.
  function* sculptor(parts, detail) {
    const out = { pos: [], nrm: [], idx: [] }, col = [], mat = [], si = [], sw = [];
    const solid = parts.filter(p => !p.ghost).map(p => [p.s.b, p.s.f]);
    let S = solid; const near = (x, y, z, m) => { for (let i = 0; i < S.length; i++) { const b = S[i][0]; if (x < b[0] - m || y < b[1] - m || z < b[2] - m || x > b[3] + m || y > b[4] + m || z > b[5] + m) continue; const e = S[i][1](x, y, z); if (e < m) m = e; } return m; };
    for (const p of parts) {
      const base = yield* meshPart(p, (p.cell || 0.016) / detail, out), n = out.pos.length / 3, flat = typeof p.c === 'number' ? hex(p.c) : null, pb = p.s.b;
      S = solid.filter(e => e[0].every((v, i) => i < 3 ? v < pb[i + 3] + 0.13 : v > pb[i - 3] - 0.13)); yield;
      for (let i = base; i < n; i++) {
        if ((i - base) % 60 === 59) yield;
        const x = out.pos[i * 3], y = out.pos[i * 3 + 1], z = out.pos[i * 3 + 2], a = out.nrm[i * 3], b = out.nrm[i * 3 + 1], c = out.nrm[i * 3 + 2];
        let o = 0; for (const [d, w] of [[0.012, 0.3], [0.03, 0.3], [0.065, 0.24], [0.12, 0.16]]) o += w * clamp(1 - near(x + a * d, y + b * d, z + c * d, d) / d, 0, 1);
        const C = flat || p.c(x, y, z); col.push(C[0] * 255, C[1] * 255, C[2] * 255, 255 * clamp(1 - o * 1.05, p.ao || 0.12, 1));
        mat.push(255 * (p.g === undefined ? 0.25 : p.g), 255 * (p.skin || 0), 255 * (p.grain === undefined ? 0.35 : p.grain), 255 * (p.glow || 0));
        const W = typeof p.b === 'number' ? [p.b, 1] : p.b(x, y, z); let left = 255, best = 0, bw = -1; const o4 = si.length;
        for (let q = 0; q < 4; q++) { const w = q * 2 < W.length ? Math.round(W[q * 2 + 1] * 255) : 0; si.push(q * 2 < W.length ? W[q * 2] : 0); sw.push(w); left -= w; if (w > bw) { bw = w; best = q; } }
        sw[o4 + best] += left;
      }
    }
    return { pos: new Float32Array(out.pos), nrm: new Int8Array(out.nrm.map((v, i) => Math.round(v * 127))), col: new Uint8Array(col), mat: new Uint8Array(mat), si: new Uint8Array(si), sw: new Uint8Array(sw), idx: out.pos.length / 3 > 65535 ? new Uint32Array(out.idx) : new Uint16Array(out.idx) };
  }
  const finish = g => { for (;;) { const r = g.next(); if (r.done) return r.value; } }, sculpt = (parts, detail) => finish(sculptor(parts, detail));

  // ── skeleton ────────────────────────────────────────────────────────────
  const BONES = ['hips', 'spine', 'chest', 'neck', 'head', 'eyes', 'brow', 'smile', 'mouth', 'hair', 'armR', 'foreR', 'handR', 'armL', 'foreL', 'handL', 'legR', 'shinR', 'footR', 'legL', 'shinL', 'footL', 'tail1', 'tail2', 'bib', 'bag', 'skF', 'skB', 'skR', 'skL', 'cape', 'prop'];
  const B = {}; BONES.forEach((n, i) => { B[n] = i; });
  const FR = {
    slim: { hipY: 0.335, hipX: 0.055, knY: 0.2, anY: 0.058, shY: 0.57, shX: 0.108, aU: 0.108, aL: 0.1, aA: 0.52, spY: 0.4, chY: 0.49, nkY: 0.625, hdY: 0.787, hs: 1.04, legR: 0.044, armR: 0.037, foot: 1, prof: [[0.285, 0.088, 0.076], [0.335, 0.096, 0.082], [0.4, 0.093, 0.08], [0.48, 0.106, 0.086], [0.55, 0.106, 0.08], [0.605, 0.055, 0.052]] },
    stout: { hipY: 0.268, hipX: 0.068, knY: 0.162, anY: 0.055, shY: 0.522, shX: 0.147, aU: 0.105, aL: 0.098, aA: 0.56, spY: 0.34, chY: 0.44, nkY: 0.58, hdY: 0.742, hs: 1.2, legR: 0.058, armR: 0.048, foot: 1.1, prof: [[0.205, 0.112, 0.1], [0.27, 0.14, 0.122], [0.34, 0.148, 0.128], [0.43, 0.14, 0.114], [0.505, 0.13, 0.097], [0.57, 0.06, 0.056]] },
    kid: { hipY: 0.26, hipX: 0.058, knY: 0.158, anY: 0.055, shY: 0.478, shX: 0.115, aU: 0.09, aL: 0.084, aA: 0.56, spY: 0.32, chY: 0.4, nkY: 0.53, hdY: 0.718, hs: 1.3, legR: 0.05, armR: 0.037, foot: 1.08, prof: [[0.21, 0.092, 0.084], [0.27, 0.112, 0.1], [0.34, 0.118, 0.104], [0.42, 0.108, 0.092], [0.47, 0.096, 0.08], [0.52, 0.05, 0.05]] },
  };
  // What a person carries. at: grip = rigid in the right fist, R / L = hangs or stands
  // upright from that fist, two = between both fists, side = under the left arm.
  // arm: where the fist rests (chest frame), up: fist wraps an upright shaft, sway: swing with the step.
  const PROPS = {
    staff: { at: 'grip' }, crystal: { at: 'grip', two: 1 },
    cane: { at: 'R', arm: [-0.165, -0.19, 0.1], step: 0.05, sway: 0.1 }, pole: { at: 'R', arm: [-0.185, -0.1, 0.1], up: 1, step: 0.05, sway: 0.1 }, wand: { at: 'R', arm: [-0.185, -0.1, 0.1], up: 1, step: 0.05, sway: 0.1 },
    lantern: { at: 'R', arm: [-0.165, -0.1, 0.15], sway: 0.7 }, can: { at: 'L', arm: [0.175, -0.2, 0.05], step: 0.05, sway: 0.5 }, sled: { at: 'R', arm: [-0.18, -0.19, 0.06], step: 0.03, sway: 0.5 }, kite: { at: 'L', arm: [0.18, -0.06, 0.13], sway: 0.6 },
    icepick: { at: 'R', arm: [-0.1, -0.15, 0.16], sway: 0 }, ship: { at: 'R', arm: [-0.105, -0.12, 0.17], sway: 0 },
    lamp: { at: 'two', arm: [-0.04, -0.12, 0.175], sway: 0.6 }, cactus: { at: 'two', arm: [-0.052, -0.13, 0.175], up: 1, sway: 0 }, sprout: { at: 'two', arm: [-0.052, -0.13, 0.175], up: 1, sway: 0 }, slate: { at: 'two', arm: [-0.068, -0.125, 0.17], up: 1, sway: 0 },
    glass: { at: 'two', arm: [-0.05, -0.115, 0.18], up: 1, sway: 0 }, helm: { at: 'side', arm: [0.19, -0.165, 0.1], pos: [0.085, -0.115, 0.055] }, basket: { at: 'side', arm: [0.115, -0.165, 0.15], pos: [0.055, -0.075, 0.12] },
  };
  const PIV = [1.6, 0.5, 0];                                       // new props are sculpted clear of the body, so neither shades the other
  function frameOf(look) {
    const F = Object.assign({}, FR[look.build || 'stout']), k = look.head || 1; F.hdY -= 0.105 * F.hs * (1 - k); F.hs *= k; const a = [sin(F.aA), -cos(F.aA), 0], J = {}, m = v => [-v[0], v[1], v[2]];
    F.torso = lathe(F.prof, 0.03); F.front = F.torso.rz(F.chY);
    J.hips = [0, F.hipY, 0]; J.spine = [0, F.spY, 0]; J.chest = [0, F.chY, 0]; J.neck = [0, F.nkY, 0]; J.head = [0, F.hdY - 0.1 * F.hs, 0];
    F.HC = [0, F.hdY, 0.004]; const h = (x, y, z) => add(F.HC, mul([x, y, z], F.hs));
    J.eyes = h(0, 0.006, 0.12); J.brow = h(0, 0.05, 0.12); J.smile = J.mouth = h(0, -0.06, 0.12); J.hair = h(0, 0.02, -0.1);
    J.armL = [F.shX, F.shY, 0]; J.foreL = add(J.armL, mul(a, F.aU)); J.handL = add(J.foreL, mul(a, F.aL)); J.armR = m(J.armL); J.foreR = m(J.foreL); J.handR = m(J.handL);
    J.legL = [F.hipX, F.hipY - 0.01, 0]; J.shinL = [F.hipX, F.knY, 0]; J.footL = [F.hipX, F.anY, 0]; J.legR = m(J.legL); J.shinR = m(J.shinL); J.footR = m(J.footL);
    const nz = F.front * 0.72; J.tail1 = [0.03, F.nkY - 0.005, -nz - 0.02]; J.tail2 = add(J.tail1, [0.02, -0.075, -0.035]); J.bib = [0, F.nkY - 0.055, nz + 0.03];
    J.bag = [F.torso.rx(F.hipY + 0.06) + 0.012, F.hipY + 0.06, 0.01];
    const rx = F.torso.rx(F.hipY) * 0.8, rz = F.torso.rz(F.hipY) * 0.8, sy = F.hipY + 0.035; J.skF = [0, sy, rz]; J.skB = [0, sy, -rz]; J.skL = [rx, sy, 0]; J.skR = [-rx, sy, 0]; J.cape = [0, F.nkY - 0.02, -nz * 0.6]; J.prop = look.prop && PROPS[look.prop].at !== 'grip' ? PIV : J.handR;
    const ht = look.hat; if (ht && (ht.s === 'straw' || ht.s === 'brim')) F.brim = { y: F.HC[1] - J.head[1] + 0.06 * F.hs, z: -0.002, r: (ht.w || (ht.s === 'straw' ? 0.245 : 0.225)) * F.hs };
    if (ht && ['hood', 'helmet', 'dome'].includes(ht.s)) F.shell = { c: [0, F.HC[1] - J.head[1] + 0.005 * F.hs, -0.005], r: 0.225 * F.hs };
    F.J = J; F.arm = a; F.fist = 0.034; F.L1 = J.legL[1] - F.knY; F.L2 = F.knY - F.anY;
    F.ball = 0.045 * F.foot; F.heel = -0.032 * F.foot;
    return F;
  }

  // ── sculpting a look ────────────────────────────────────────────────────
  function buildParts(look, F) {
    const J = F.J, parts = [], put = (s, c, b, o) => { parts.push(Object.assign({ s, c, b }, o)); return s; };
    const HC = F.HC, hs = F.hs, H = (s, p, q) => at(p ? at(s, p, q) : s, HC, null, hs);
    const dark = (h, k) => mix(hex(h), [0.12, 0.05, 0.06], k === undefined ? 0.25 : k);
    // surface patterns laid over a base colour: { s, c }
    const blot = (x, y, z) => sin(x * 38 + 2 + sin(y * 27)) + sin(y * 33 + x * 21) + sin(z * 36 + y * 15);
    const scale = (x, y, z) => { const v = (y + 2) * 21, row = floor(v), u = atan2(x, z) * 3.4 + (row & 1) * 0.5, fu = abs(u - floor(u) - 0.5) * 2, fv = v - row; return clamp(1.25 - hypot(fu, 1 - fv * 0.95), 0, 1); };
    const PAT = {
      smudge: (x, y, z) => ss(1.25, 1.6, blot(x, y, z)), scales: (x, y, z) => 1 - ss(0.1, 0.4, scale(x, y, z)),
      frost: (x, y, z) => ss(F.shY - 0.045, F.shY + 0.05, y + 0.011 * blot(x * 2, y * 2, z * 2) + 0.012 * blot(z * 5, x * 5, y * 5)), spark: (x, y, z) => { const h = sin(floor(x * 74) * 12.99 + floor(y * 74) * 78.23 + floor(z * 74) * 37.72) * 43758.5; return h - floor(h) > 0.9 ? 1 : 0; },
      fur: (x, y, z) => 0.5 + 0.5 * sin(x * 120 + sin(y * 90) * 2) * sin(y * 110 + z * 60), leaf: (x, y, z) => ss(0.1, 0.7, abs(sin((x + y) * 62) * sin((z - y) * 62))),
    };
    const pat = (p, c) => { if (!p) return c; const f = PAT[p.s], C = hex(p.c), b = typeof c === 'number' ? () => hex(c) : c; return (x, y, z) => mix(b(x, y, z), C, f(x, y, z) * (p.k || 1)); };
    // weights
    const wTorso = (x, y) => { const a = ss(F.hipY, F.spY + 0.02, y), b = ss(F.spY + 0.01, F.chY + 0.03, y); return [B.hips, 1 - a, B.spine, a * (1 - b), B.chest, a * b]; };
    const wArm = s => { const S = s > 0 ? 'L' : 'R', sh = J['arm' + S], d = [F.arm[0] * s, F.arm[1], 0]; return (x, y, z) => { const t = (x - sh[0]) * d[0] + (y - sh[1]) * d[1], e = ss(F.aU - 0.028, F.aU + 0.028, t), c = 1 - ss(-0.045, 0.012, t); return [B['fore' + S], e, B['arm' + S], (1 - e) * (1 - c), B.chest, (1 - e) * c]; }; };
    const wLeg = s => { const S = s > 0 ? 'L' : 'R'; return (x, y) => { const e = 1 - ss(F.knY - 0.03, F.knY + 0.03, y), h = ss(F.hipY - 0.045, F.hipY + 0.02, y); return [B['shin' + S], e, B['leg' + S], (1 - e) * (1 - h), B.hips, (1 - e) * h]; }; };
    const wLegs = (x, y, z) => { const m = ss(-0.02, 0.02, x), l = wLeg(1)(x, y), r = wLeg(-1)(x, y); if (y > F.hipY - 0.05 && abs(x) < 0.02) return [B.legL, l[3] * m, B.legR, r[3] * (1 - m), B.hips, l[5]]; return x > 0 ? l : r; };
    const wSkirt = yb => (x, y, z) => { const top = F.hipY + 0.04; if (y > top + 0.02) return wTorso(x, y, z); const w = 1 - ss(yb, top + 0.02, y), n = hypot(x, z) || 1, a = x / n, c = z / n; return [c > 0 ? B.skF : B.skB, c * c * w, a > 0 ? B.skL : B.skR, a * a * w, B.hips, 1 - w]; };
    const wHead = (x, y, z) => { const w = ss(0.02, -0.12, (z - HC[2]) / hs) * ss(0.02, -0.14, (y - HC[1]) / hs); return [B.head, 1 - w, B.hair, w]; };
    const wTail = (x, y) => { const e = ss(J.tail1[1] - 0.05, J.tail1[1] - 0.095, y); return [B.tail1, 1 - e, B.tail2, e]; };
    const both = fn => { fn(1); fn(-1); };
    const T = F.torso, tr = (y, a, o) => [(T.rx(y) + (o || 0)) * sin(a), y, (T.rz(y) + (o || 0)) * cos(a)];   // a point on the torso, angle 0 = front
    const out = a => qy(a);                                                                                  // faces a panel outward at that angle

    // ─ head ─
    const skin = look.skin || 0xf4bd95, S0 = hex(skin), blush = look.blush || 0xea6a50;
    const cran = at(ell(0.13, 0.126, 0.127), [0, 0.022, -0.004]);
    const skull = uni(0.07, cran, at(ell(0.141, 0.094, 0.12), [0, -0.054, 0.007]));
    const faceZ = (x, y) => { let z = 0.25; for (let i = 0; i < 40; i++) z -= skull.f(x, y, z) * 0.8; return z; };
    const cheek = (x, y, z) => { x = (x - HC[0]) / hs; y = (y - HC[1]) / hs; z = (z - HC[2]) / hs; const d = hypot((abs(x) - 0.083) / 0.047, (y + 0.05) / 0.036), n = hypot(x, y + 0.03, z - 0.135) / 0.034; const k = z > 0 ? 0.74 * (1 - ss(0.2, 1.25, d)) : 0, e = abs(x) > 0.128 ? 0.4 * ss(0.05, 0.0, hypot(abs(x) - 0.162, y + 0.024, z - 0.025)) : 0; let c = mix(S0, hex(blush), max(k, e, 0.8 * (1 - ss(0.35, 0.95, n)))); if (look.stubble) c = mix(c, hex(look.stubble), 0.6 * ss(-0.03, -0.062, y + 0.25 * abs(x)) * ss(-0.06, 0.02, z)); return look.weathered ? mix(c, dark(skin, 0.55), 0.5 * ss(0.55, 0.75, sin(x * 41 + 1) * sin(y * 37 + x * 9) * 0.5 + 0.5)) : c; };
    const hat0 = look.hat && look.hat.s;                          // a hood hides the ears
    put(H(uni(0.02, skull, at(ell(0.0195, 0.018, 0.018), [0, -0.03, faceZ(0, -0.03) + 0.007]), ...(hat0 === 'hood' ? [] : [sym(at(cut(ell(0.034, 0.045, 0.022), at(ell(0.023, 0.029, 0.014), [0.005, 0, 0.022]), 0.012), [0.15, -0.024, -0.004], qe(0, -0.35, -0.12)))]))), cheek, B.head, { skin: 1, g: 0.3, cell: 0.0125, grain: 0.12 });
    put(at(tube([[0, F.nkY - 0.05, -0.004, 0.05], [0, F.nkY + 0.05, -0.004, 0.045]]), [0, 0, 0]), skin, (x, y) => { const w = ss(F.nkY - 0.02, F.nkY + 0.04, y); return [B.chest, 1 - w, B.head, w]; }, { skin: 1, cell: 0.02 });
    if (look.visor) {
      put(H(at(ell(0.15, 0.115, 0.153), [0, -0.018, 0.004])), look.visor[0], B.head, { cell: 0.0125, g: 1, grain: 0 });
      put(H(sym(at(ell(0.018, 0.024, 0.008), [0.053, -0.008, 0.144], qe(0, 0.36, 0)))), look.visor[1], B.eyes, { cell: 0.0068, glow: 1, g: 0, grain: 0, ghost: 1 });
    } else {
      const ex = 0.053, ey = 0.002, ez = faceZ(ex, ey), eo = qe(-0.02, 0.36, 0);
      if (look.eyes === 'shut') put(H(sym(tube([-0.021, -0.011, 0, 0.011, 0.021].map(d => { const x = ex + d, y = ey + 0.004 - d * d * 26; return [x, y, faceZ(x, y) + 0.001, abs(d) > 0.02 ? 0.003 : 0.0042]; })))), 0x4a2418, B.eyes, { cell: 0.0056, ghost: 1, grain: 0 });
      else put(H(sym(at(ell(0.0135, 0.0215, 0.0085), [ex, ey, ez], eo))), look.eyes || 0x2a1712, B.eyes, { g: 1, cell: 0.0062, grain: 0, ghost: 1, glow: look.eyes ? 1 : 0 });   // a colour: they burn
      if (look.eyes !== 'shut') put(H(uni(0, ...[ex, -ex].map(x => at(ell(0.0048, 0.0055, 0.004), [x - 0.0045, ey + 0.009, ez + 0.0068])))), 0xffffff, B.eyes, { g: 0, glow: 0.8, cell: 0.0036, grain: 0, ghost: 1 });
      if (look.freckles) put(H(sym(uni(0, ...[[0.064, -0.03], [0.08, -0.022], [0.094, -0.034], [0.076, -0.042]].map(p => at(ell(0.0042, 0.0042, 0.003), [p[0], p[1], faceZ(p[0], p[1])]))))), look.freckles, B.head, { cell: 0.0046, ghost: 1, grain: 0 });
      if (look.scar) { const [x0, y0, x1, y1, c] = look.scar; put(H(tube([0, 0.35, 0.65, 1].map((t, i) => { const x = lerp(x0, x1, t) + (i % 2 ? 0.004 : 0), y = lerp(y0, y1, t); return [x, y, faceZ(x, y) + 0.0005, i % 3 ? 0.0048 : 0.0026]; }))), c || (() => mix(S0, [0.45, 0.12, 0.1], 0.5)), B.head, { cell: 0.005, ghost: 1, grain: 0.3 }); }
      const br = look.brow || {}, bc = br.c || (look.hair && look.hair.c) || 0x3a2418, ba = (br.a || 0) - 0.45, bw = br.w || 1, by = 0.045 + (br.y || 0), bp = [[0.03, by - 0.003 - ba * 0.02], [0.052, by + 0.005], [0.075, by - 0.004 + ba * 0.012]];
      put(H(sym(tube(bp.map((p, i) => [p[0], p[1], faceZ(p[0], p[1]) + 0.002, [0.0062, 0.0085, 0.005][i] * bw])))), bc, B.brow, { cell: 0.0062, ghost: 1, g: 0.15 });
      const my = -0.068, mp = [-0.024, -0.012, 0, 0.012, 0.024].map(x => { const y = my + (look.frown ? -1 : 1) * (x * x * 24 - 0.006); return [x, y, faceZ(x, y) + 0.0005, abs(x) > 0.02 ? 0.0028 : 0.0038]; });
      put(H(tube(mp)), 0x7c2f22, B.smile, { cell: 0.0052, ghost: 1, g: 0.2, grain: 0 });
      put(H(at(ell(0.02, 0.017, 0.007), [0, my - 0.002, faceZ(0, my) - 0.001])), (x, y) => mix(hex(0x5a1a18), hex(0xd8685a), ss(0.002, -0.014, (y - HC[1]) / hs - my)), B.mouth, { cell: 0.006, ghost: 1, g: 0.3, grain: 0 });
    }
    if (look.mask) put(H(and(uni(0.03, off(skull, 0.013), at(ell(0.036, 0.036, 0.036), [0, -0.035, 0.128])), uni(0, { b: [-9, -9, -9, 9, 9, 9], f: (x, y, z) => max(y + 0.012 + abs(x) * 0.05, -z - 0.02, -y - 0.16) }), 0.01)), (x, y, z) => mix(dark(look.mask, 0.3), hex(look.mask), clamp(0.6 + 0.4 * sin((y - HC[1]) * 130 + x * 12), 0, 1)), B.head, { cell: 0.0115, g: 0.08, grain: 0.7 });

    // ─ hair: locks laid over the skull from (azimuth, elevation) to (azimuth, elevation); 0 = front, + = character's left ─
    const onSkull = (az, el, o) => { az = rad(az); el = rad(el); const d = [sin(az) * cos(el), sin(el), cos(az) * cos(el)]; let t = 0.3; for (let i = 0; i < 30; i++) t -= skull.f(d[0] * t, d[1] * t, d[2] * t) * 0.8; return mul(d, t + o); };
    const lock = (a0, e0, a1, e1, r0, r1, lift, end) => tube([0, 0.25, 0.5, 0.75, 1].map(t => { const p = onSkull(lerp(a0, a1, t), lerp(e0, e1, t), (lift || 0.008) * (0.6 + 0.8 * sin(t * PI)) + (end || 0) * t * t * t); return [p[0], p[1], p[2], lerp(r0, r1, t * t)]; }));
    const hair = look.hair, hat = look.hat || {};
    if (hair && !['hood', 'helmet', 'dome', 'wrap'].includes(hat.s)) {
      const st = hair.s, L = [], under = hat.s && !['goggles', 'flower', 'welder'].includes(hat.s), hc = hair.c, hcol = (x, y, z) => { const t = ((y - HC[1]) / hs) * 2.2 + 0.35; return mix(dark(hc, 0.3), hex(hc), clamp(0.45 + t, 0, 1)); };
      const cap = o => cut(off(uni(0.05, cran, at(ell(0.12, 0.1, 0.09), [0, -0.02, -0.035])), o || 0.012), uni(0.02, at(ell(0.116, 0.138, 0.13), [0, -0.046, 0.115]), half([0, -0.085, 0], [0, 1, 0])), 0.012);
      let k = 0.016;
      if (st === 'tousled') {
        L.push([20, 72, -66, 12, 0.03, 0.009, 0.012, 0.012], [18, 70, -42, 24, 0.031, 0.008, 0.016, 0.008], [16, 66, -17, 29, 0.03, 0.007, 0.018, 0.008], [14, 62, 6, 33, 0.026, 0.007, 0.016, 0.006], [20, 66, 34, 27, 0.029, 0.007, 0.018, 0.01], [24, 70, 62, 14, 0.03, 0.009, 0.012, 0.012]);
        both(s => L.push([s * 72, 60, s * 80, -4, 0.034, 0.013, 0.004], [s * 100, 60, s * 108, -16, 0.04, 0.01, 0.002, 0.022], [s * 126, 62, s * 133, -27, 0.042, 0.011, 0.0, 0.026], [s * 152, 64, s * 156, -36, 0.042, 0.012, 0.0, 0.016]));
        L.push([180, 66, 176, -36, 0.042, 0.016, 0.0, 0.008]);
        if (!under) L.push([-60, 80, 64, 56, 0.036, 0.009, 0.014, 0.05], [60, 80, -76, 58, 0.036, 0.009, 0.012, 0.044], [0, 82, 124, 50, 0.036, 0.009, 0.012, 0.05], [0, 82, -132, 52, 0.036, 0.009, 0.01, 0.046], [10, 84, 178, 56, 0.036, 0.009, 0.014, 0.054], [-150, 78, 20, 78, 0.034, 0.009, 0.02, 0.06]);
      } else if (st === 'spiky') { k = 0.007;
        for (let i = 0; i < 9; i++) { const a = i * 40 - 160; L.push([a, 76, a * 1.05, 34 + (i % 2) * 14, 0.04, 0.012, 0.014, abs(a) < 50 ? 0.012 : 0.075]); }
        for (let i = 0; i < 7; i++) { const a = 75 + i * 35; L.push([a, 48, a, -8 - (i % 2) * 14, 0.042, 0.012, 0.008, 0.05]); }
        L.push([0, 90, 30, 66, 0.036, 0.011, 0.014, 0.085], [60, 86, 100, 58, 0.036, 0.011, 0.014, 0.08], [-60, 86, -110, 58, 0.036, 0.011, 0.014, 0.08], [180, 86, 176, 60, 0.036, 0.011, 0.014, 0.08]);
      } else if (st === 'sides') { k = 0.035;                      // balding: cotton tufts over the ears
        both(s => L.push([s * 84, 34, s * 88, -10, 0.024, 0.022, 0.01], [s * 104, 36, s * 108, -18, 0.028, 0.024, 0.012], [s * 128, 34, s * 130, -24, 0.03, 0.025, 0.012], [s * 156, 34, s * 156, -26, 0.03, 0.025, 0.012]));
        if (hair.top) for (const x of [-42, -14, 14, 42]) L.push([x, 60, x * 0.3, 88, 0.024, 0.034, -0.002], [x, 88, x > 0 ? 160 : -160, 50, 0.034, 0.03, -0.002], [180, 70, 180, -28, 0.036, 0.03, 0.004]);
      } else if (st === 'crop') {
        L.push([-40, 58, 40, 50, 0.02, 0.016, 0.002]);
      } else {                                                   // side-swept: neat, short, bun, braid
        k = 0.014; L.push([-38, 58, 68, 14, 0.032, 0.013, 0.01], [-38, 60, 40, 24, 0.032, 0.011, 0.012], [-38, 58, 12, 32, 0.028, 0.01, 0.01], [-40, 58, -70, 14, 0.028, 0.013, 0.01], [-30, 66, 84, 8, 0.03, 0.013, 0.008]);
        both(s => L.push([s * 100, 60, s * 102, -20, 0.032, 0.016, 0.008], [s * 130, 60, s * 130, -34, 0.034, 0.018, 0.008], [s * 158, 60, s * 158, -38, 0.034, 0.018, 0.008]));
      }
      if (['cap', 'hard', 'ushanka'].includes(hat.s) && st !== 'sides') L.splice(0, L.findIndex(l => abs(l[0]) >= 72));   // no fringe under a peak
      const hd = [...L.map(l => lock(...l))]; if (st !== 'sides') hd.unshift(cap(under ? 0.006 : 0.013));
      if (under) for (let i = 0; i < hd.length; i++) hd[i] = cut(hd[i], half([0, hat.y || 0.064, 0.0], [0, -1, hat.s === 'brim' || hat.s === 'straw' ? 0 : 0.1]), 0.01);
      if (st === 'bun') hd.push(at(ell(0.046, 0.042, 0.046), [0, 0.165, -0.035]), at(ell(0.026, 0.02, 0.026), [0.012, 0.2, -0.04]));
      if (hair.tuft) hd.push(at(tube([[0.01, 0.13, 0.02, 0.022], [0.016, 0.168, 0.03, 0.016], [0.034, 0.182, 0.032, 0.006]]), [0, 0, 0]));
      const mop = uni(k, ...hd); if (hair.top) mop.b = mop.b.map((v, i) => i < 3 ? v - 0.02 : v + 0.02);   // deep blends bulge past the plain box
      put(H(mop), hcol, wHead, { cell: 0.0115, g: 0.35, grain: 0.25 });
      const plait = sd => { const bd = []; for (let i = 0; i < 7; i++) bd.push(at(ell(0.026 - i * 0.0012, 0.022, 0.024), [sd * (0.112 + 0.008 * sin(i * 2.6) - i * 0.003), -0.07 - i * 0.029, min(0.03 + i * 0.024, 0.115)])); put(H(uni(0.006, ...bd)), hc, (x, y) => { const e = ss(HC[1] - 0.07 * hs, HC[1] - 0.2 * hs, y); return [B.head, 1 - e, B.hair, e]; }, { cell: 0.011, g: 0.35 }); if (hair.tie) put(H(at(ell(0.021, 0.012, 0.021), [sd * 0.094, -0.262, 0.115])), hair.tie, B.hair, { cell: 0.008 }); };
      if (st === 'braid') plait(1); if (st === 'twin') both(s => plait(s));
    }
    const beard = look.beard;
    if (beard) {
      const bc = beard.c, fz = faceZ(0, -0.07), P = [];
      if (beard.s === 'long') { P.push(at(ell(0.105, 0.05, 0.05), [0, -0.092, 0.062]), tube([[0, -0.1, 0.085, 0.07], [0, -0.19, 0.105, 0.052], [0.006, -0.285, 0.1, 0.012]])); both(s => P.push(tube([[s * 0.118, -0.02, 0.03, 0.018], [s * 0.105, -0.075, 0.055, 0.03]]), tube([[s * 0.045, -0.12, 0.13, 0.026], [s * 0.03, -0.235, 0.12, 0.01]]))); }
      if (beard.s === 'short') { P.push(at(cut(ell(0.13, 0.075, 0.115), at(ell(0.075, 0.05, 0.06), [0, 0.055, 0.1]), 0.02), [0, -0.075, 0.016])); }
      if (beard.s === 'full') { P.push(at(ell(0.118, 0.07, 0.06), [0, -0.105, 0.058]), at(ell(0.08, 0.055, 0.05), [0, -0.15, 0.07])); both(s => P.push(tube([[s * 0.13, 0.0, 0.02, 0.018], [s * 0.118, -0.075, 0.045, 0.034]]))); }
      if (beard.s === 'goatee') { P.push(at(ell(0.04, 0.034, 0.024), [0, -0.112, faceZ(0, -0.11) - 0.002])); both(s => P.push(tube([[s * 0.058, -0.06, faceZ(0.058, -0.06), 0.011], [s * 0.046, -0.1, faceZ(0.046, -0.1), 0.014]]))); }
      if (P.length) put(H(uni(0.016, ...P)), (x, y) => mix(dark(bc, 0.22), hex(bc), ss(-0.3, -0.05, (y - HC[1]) / hs)), (x, y) => { const e = 0.6 * ss(HC[1] - 0.12 * hs, HC[1] - 0.28 * hs, y); return [B.head, 1 - e, B.bib, e]; }, { cell: 0.0125, g: 0.15 });
      put(H(uni(0.008, ...[1, -1].map(s => tube([[s * 0.006, -0.05, fz + 0.012, 0.014], [s * 0.035, -0.056, fz + 0.004, 0.0135], [s * 0.066, -0.07, faceZ(0.066, -0.07) + 0.002, 0.005]])))), beard.m || bc, B.head, { cell: 0.0085, g: 0.15 });
    }

    // ─ headgear ─
    if (look.goggles && look.goggles.ski) {                        // one wide lens over the hairline
      const p = onSkull(0, 47, 0.0), q = qx(-0.72), pane = (hx, hy, o) => and(off(uni(0.05, cran, at(ell(0.12, 0.1, 0.09), [0, -0.02, -0.035])), o), at(box(hx, hy, 0.09, 0.028), p, q), 0.008), gc = look.goggles;
      put(H(and(off(uni(0.05, cran, at(ell(0.12, 0.1, 0.09), [0, -0.02, -0.035])), 0.036), slab([0, 0.066, 0], norm([0, 1, -0.32]), 0.0165), 0.01)), gc.strap || 0x8a7b6c, B.head, { cell: 0.0105, g: 0.2 });
      put(H(pane(0.1, 0.046, 0.052)), gc.c, B.head, { cell: 0.0095, g: 0.4 }); put(H(cut(pane(0.083, 0.03, 0.0585), at(box(0.018, 0.016, 0.1, 0.012), add(p, qr(q, [0, -0.032, 0])), q), 0.008)), gc.lens || 0xc98a5a, B.head, { cell: 0.0085, g: 1, grain: 0 });
    } else if (hat.s === 'goggles' || look.goggles) {
      const n = norm([0, 1, -0.32]), gc = look.goggles || hat;
      put(H(and(off(uni(0.05, cran, at(ell(0.12, 0.1, 0.09), [0, -0.02, -0.035])), 0.0385), slab([0, 0.066, 0], n, 0.0165), 0.01)), gc.strap || 0x5b3524, B.head, { cell: 0.0095, g: 0.35 });
      for (const s of [1, -1]) {
        const p = onSkull(s * 23, 45, 0.044), q = qm(qy(s * 0.4), qx(-0.52));
        put(H(uni(0.006, at(tor(0.041, 0.0125), p, q), at(rev([[0.036, -0.02], [0.037, 0.0]], 0.008), p, qm(q, qx(PI / 2))))), gc.c || 0xa56f38, B.head, { cell: 0.0085, g: 0.75, grain: 0.1 });
        put(H(ell(0.037, 0.037, 0.012), p, q), (x, y) => mix(hex(0x59656a), hex(gc.lens || 0xb9c7c6), ss(-0.035, 0.035, (y - HC[1]) / hs - p[1] + (x - HC[0]) / hs * 0.6 - p[0] * 0.6)), B.head, { cell: 0.0085, g: 1, grain: 0 });
      }
      put(H(box(0.012, 0.007, 0.007, 0.005), onSkull(0, 45, 0.05), qx(-0.5)), gc.c || 0xa56f38, B.head, { cell: 0.007, g: 0.6 });
    }
    if (hat.s === 'straw' || hat.s === 'brim') {
      const w = hat.w || (hat.s === 'straw' ? 0.245 : 0.225), rag = hat.rag || 0, q = qx(-0.1), hy = 0.082, crown = hat.cone ? lathe([[-0.012, 0.142, 0.142], [0.06, 0.112, 0.112], [0.125, 0.05, 0.05]], 0.03) : hat.s === 'straw' ? uni(0.03, at(ell(0.125, 0.085, 0.125), [0, 0.035, 0]), at(ell(0.12, 0.03, 0.12), [0, 0.01, 0])) : cut(lathe([[-0.01, 0.132, 0.132], [0.05, 0.12, 0.122], [0.105, 0.098, 0.106]], 0.03), tube([[0, 0.125, -0.06, 0.03], [0, 0.12, 0.07, 0.03]]), 0.03);
      const weave = hat.s === 'straw' ? (x, y, z) => { const r = hypot(x, z - HC[2]) / hs, k = 0.5 + 0.5 * sin(r * 230); return mix(hex(hat.c), dark(hat.c, 0.3), 0.55 * k); } : hat.c, felt = pat(hat.pat, weave);
      const wave = { b: [-w - 0.03, -0.05, -w - 0.03, w + 0.03, 0.05, w + 0.03], f: (x, y, z) => { let r = hypot(x, z) + 1e-6; if (rag) { const a = atan2(x, z); r *= 1 + rag * (sin(a * 19) + 0.7 * sin(a * 31 + 1)); } const sag = -0.018 * ss(0.1, w, r) + 0.022 * (x * x / (r * r)) * ss(0.12, w, r) - 0.012 * ss(0.14, w, r) * max(0, z / r); return hypot(max(r - w, 0), y - sag) - 0.0085; } };
      put(H(uni(0.02, at(crown, [0, hy, -0.006], q), at(wave, [0, hy, -0.006], q))), felt, B.head, { brim: 1, cell: 0.0125, g: 0.12, grain: 0.7 });
      put(H(at(ring(0.131, 0.131, 0.012), [0, hy + 0.016, -0.007], q)), hat.band || 0x7a4a2c, B.head, { cell: 0.0105 });
    }
    if (hat.s === 'beanie') {
      const kn = (x, y, z) => { const a = atan2(x, z - HC[2]); return mix(hex(hat.c), dark(hat.c, 0.35), 0.5 + 0.5 * cos(a * 26)); };
      put(H(and(off(cran, 0.03), half([0, 0.07, 0], [0, -1, 0]), 0.012)), kn, B.head, { cell: 0.0105, g: 0.05, grain: 0.8 });
      put(H(at(ring(0.137, 0.135, 0.024), [0, 0.078, -0.003], qx(-0.08))), hat.c2 || kn, B.head, { cell: 0.0105, g: 0.05, grain: 0.8 });
      put(H(ell(0.036, 0.034, 0.036), [0, 0.2, -0.01]), hat.pom || hat.c, B.hair, { cell: 0.0105, g: 0, grain: 1 });
      if (hat.ties) both(s => put(H(uni(0.006, at(ell(0.018, 0.045, 0.026), [s * 0.142, 0.005, 0.0]), tube([[s * 0.147, -0.03, 0.004, 0.008], [s * 0.152, -0.1, 0.012, 0.008]]), at(ell(0.015, 0.022, 0.015), [s * 0.152, -0.12, 0.012]))), hat.c, wHead, { cell: 0.0085, g: 0.05, grain: 0.8 }));
    }
    if (hat.lamp) {                                                // headlamp on its strap
      const p = onSkull(0, 34, 0.036), q = qx(-0.32), o = hat.s === 'hard' ? 0.036 : 0.028;
      put(H(and(off(cran, o), slab([0, 0.098, 0], norm([0, 1, -0.06]), 0.014), 0.008)), hat.strap || 0x4a4040, B.head, { cell: 0.0095, g: 0.3 });
      put(H(uni(0.004, at(box(0.036, 0.036, 0.016, 0.014), p, q), at(tor(0.031, 0.009), add(p, qr(q, [0, 0, 0.016])), q))), hat.strap || 0x4a4040, B.head, { cell: 0.0085, g: 0.5 });
      put(H(at(ell(0.029, 0.029, 0.013), add(p, qr(q, [0, 0, 0.016])), q)), hat.lamp, B.head, { cell: 0.0075, glow: 0.6, g: 0.8, grain: 0 });
    }
    if (hat.band && hat.s === 'cap') put(H(and(off(cran, 0.034), slab([0, 0.1, 0], [0, 1, -0.05], 0.034), 0.014)), hat.band, B.head, { cell: 0.0115, g: 0.9, grain: 0.05 });
    if (hat.s === 'cap' || hat.s === 'hard') {
      put(H(uni(0.012, and(off(cran, hat.s === 'hard' ? 0.03 : 0.022), half([0, 0.072, 0], [0, -1, 0.05]), 0.012), hat.s === 'hard' ? at(ring(0.15, 0.158, 0.009), [0, 0.074, 0.006]) : at(ell(0.09, 0.0085, 0.07), [0, 0.078, 0.135], qx(0.12)))), hat.bill ? (x, y, z) => hex((z - HC[2]) / hs > 0.13 ? hat.bill : hat.c) : hat.c, B.head, { cell: 0.0115, g: hat.g || (hat.s === 'hard' ? 0.7 : 0.2) });
      if (hat.s === 'hard') put(H(uni(0.004, and(off(cran, 0.043), and(slab([0, 0, 0], [1, 0, 0], 0.03), half([0, 0.09, 0], [0, -1, 0])), 0.012), ...[-1, 1].map(x => and(off(cran, 0.037), and(slab([x * 0.074, 0, 0], [1, 0, 0], 0.009), half([0, 0.1, 0], [0, -1, 0])), 0.008)))), hat.c2 || hat.c, B.head, { cell: 0.0105, g: 0.7 });
    }
    if (hat.s === 'hood') {
      const sh = cut(uni(0.05, off(cran, 0.034), at(ell(0.178, 0.135, 0.15), [0, -0.035, -0.02]), at(ell(0.075, 0.06, 0.075), [0, 0.112, -0.07])), uni(0.03, at(ell(0.118, 0.128, 0.13), [0, -0.03, 0.128]), half([0, -0.15, 0], [0, 1, 0])), 0.016);
      put(H(sh), (x, y) => mix(dark(hat.c, 0.3), hex(hat.c), ss(-0.15, 0.06, (y - HC[1]) / hs)), wHead, { brim: 1, cell: 0.0135, g: 0.08, grain: 0.6 });
      const rim = tube(Array.from({ length: 17 }, (_, i) => { const a = -2.35 + i * 4.7 / 16; return [0.128 * sin(a), -0.022 + 0.14 * cos(a), 0.108 + 0.004 * cos(a), 0.0185]; }));
      put(H(rim), hat.c2 || dark2(hat.c), B.head, { cell: 0.0105, g: 0.1, grain: 0.6 });
      if (hair) put(H(uni(0.01, ...[[-30, 54, -44, 20], [-24, 56, -16, 24], [-22, 56, 14, 25], [-22, 56, 42, 20]].map(l => lock(...l, 0.024, 0.009, 0.006)))), hair.c, B.head, { cell: 0.0105 });
    }
    if (hat.s === 'dome' || hat.s === 'wrap') {                    // close to the skull, open at the face: metal shell or headscarf
      const m = hat.s === 'dome', sh = cut(off(uni(0.05, cran, at(ell(0.135, 0.11, 0.1), [0, -0.03, -0.03])), m ? 0.026 : 0.021), uni(0.02, at(ell(0.122, 0.135, 0.13), [0, -0.062, 0.115]), half([0, m ? -0.07 : -0.13, 0], [0, 1, 0])), 0.014), fold = (x, y, z) => mix(dark(hat.c, 0.3), hex(hat.c), clamp(0.7 + 0.4 * sin((y - HC[1]) * 60 + abs(x) * 34), 0, 1));
      put(H(sh), m ? hat.c : fold, B.head, { brim: m, cell: 0.0125, g: m ? 0.85 : 0.08, grain: m ? 0.06 : 0.7 });
      if (m) put(H(and(off(cran, 0.034), and(slab([0, 0, 0], [1, 0, 0], 0.03), half([0, 0.075, 0], [0, -1, 0.1])), 0.008)), hat.c3, B.head, { cell: 0.0115, g: 0.5, ghost: 1 });
      else put(H(uni(0.006, at(ell(0.026, 0.022, 0.022), [-0.148, -0.01, -0.03]), tube([[-0.15, -0.02, -0.03, 0.012], [-0.185, -0.055, -0.03, 0.03], [-0.2, -0.085, -0.028, 0.012]], 0.5), tube([[-0.15, -0.02, -0.04, 0.012], [-0.17, -0.09, -0.045, 0.028], [-0.176, -0.13, -0.045, 0.012]], 0.5))), fold, B.hair, { cell: 0.0098, g: 0.08, grain: 0.7 });
    }
    if (hat.s === 'welder') {                                      // mask tipped up on top of the head
      const p = [0, 0.158, 0.062], q = qx(-0.42), W = (s, v) => at(s, add(p, qr(q, v || [0, 0, 0])), q);
      put(H(uni(0.01, W(cut(box(0.104, 0.078, 0.07, 0.02), at(box(0.09, 0.09, 0.066, 0.02), [0, -0.03, -0.02]), 0.008)), and(off(uni(0.05, cran, at(ell(0.12, 0.1, 0.09), [0, -0.02, -0.035])), 0.034), slab([0, 0.066, 0], norm([0, 1, -0.32]), 0.014), 0.01))), hat.c, B.head, { cell: 0.0112, g: 0.45 });
      put(H(uni(0.003, ...[1, -1].map(k => W(box(0.066, 0.0065, 0.008, 0.003), [0, 0.02 + k * 0.026, 0.07])), ...[1, -1].map(k => W(box(0.0065, 0.03, 0.008, 0.003), [k * 0.062, 0.02, 0.07])))), dark2(hat.c), B.head, { cell: 0.0082, g: 0.5 });
      put(H(W(box(0.058, 0.022, 0.006, 0.003), [0, 0.02, 0.068])), hat.lens || 0x20242a, B.head, { cell: 0.0082, g: 1, grain: 0 }); both(s => put(H(at(ell(0.012, 0.022, 0.022), [s * 0.16, 0.055, 0.02])), dark2(hat.c), B.head, { cell: 0.0085, g: 0.6 }));
    }
    if (hat.s === 'ushanka') {
      const fz = pat({ s: 'fur', c: 0x8a6a54, k: 0.45 }, hat.c2);
      put(H(and(off(cran, 0.032), half([0, 0.07, 0], [0, -1, 0]), 0.012)), hat.c, B.head, { cell: 0.0125, g: 0.1, grain: 0.6 });
      put(H(uni(0.02, at(ring(0.136, 0.13, a => 0.034 + 0.008 * max(0, cos(a))), [0, 0.09, -0.002]), at(box(0.075, 0.04, 0.02, 0.018), [0, 0.112, 0.146], qx(-0.2)))), fz, B.head, { cell: 0.0125, g: 0, grain: 1 });
      both(s => put(H(uni(0.02, at(ell(0.032, 0.05, 0.056), [s * 0.158, 0.03, -0.004]), at(ell(0.03, 0.06, 0.05), [s * 0.172, -0.062, 0.004], qz(s * 0.16)))), fz, wHead, { cell: 0.0125, g: 0, grain: 1 }));
    }
    if (look.headset) {
      const [hc, pad] = look.headset;
      put(H(uni(0.006, and(tor(0.17, 0.0125), half([0, 0.0, 0], [0, -1, 0]), 0.006), ...[1, -1].map(s => at(ell(0.02, 0.044, 0.042), [s * 0.178, -0.02, 0])))), hc, B.head, { cell: 0.0102, g: 0.55 });
      put(H(sym(at(ell(0.02, 0.05, 0.05), [0.162, -0.02, 0]))), pad, B.head, { cell: 0.0105, g: 0.25 });
      const mz = faceZ(0.05, -0.08) + 0.022; put(H(tube([[0.182, -0.045, 0.015, 0.0062], [0.16, -0.082, 0.075, 0.0062], [0.075, -0.088, mz, 0.0062]])), hc, B.head, { cell: 0.0068 }); put(H(at(ell(0.021, 0.014, 0.014), [0.058, -0.087, mz + 0.004])), pad === hc ? 0x33302f : pad, B.head, { cell: 0.0078 });
    }
    if (hat.s === 'helmet') {
      put(H(cut(uni(0.03, off(cran, 0.045), at(ell(0.165, 0.12, 0.16), [0, -0.045, 0])), uni(0.02, at(box(0.108, 0.082, 0.12, 0.06), [0, -0.018, 0.14]), at(ell(0.142, 0.14, 0.135), [0, -0.012, 0.004])), 0.012)), hat.c, B.head, { brim: 1, cell: 0.0125, g: 0.75, grain: 0.08 });
      const fr = tube(Array.from({ length: 25 }, (_, i) => { const a = i * TAU / 24, sx = Math.sign(sin(a)) * Math.pow(abs(sin(a)), 0.6), sy = Math.sign(cos(a)) * Math.pow(abs(cos(a)), 0.6), x = 0.116 * sx, y = -0.018 + 0.088 * sy; return [x, y, 0.15 - 0.42 * x * x * 6 - 0.25 * y * y * 5, 0.0125]; }));
      put(H(fr), hat.c2, B.head, { cell: 0.0095, g: 0.5 });
      put(H(and(off(cran, 0.054), and(slab([0, 0, 0], [1, 0, 0], 0.024), half([0, 0.108, 0], [0, -1, -0.25])), 0.008)), hat.c3 || hat.c2, B.head, { cell: 0.0115, g: 0.6, ghost: 1 });
      both(s => put(H(uni(0.01, at(ell(0.022, 0.044, 0.044), [s * 0.168, -0.02, 0]), at(ell(0.012, 0.024, 0.024), [s * 0.186, -0.02, 0]))), (x) => abs(x) > 0.187 * hs ? hex(hat.c2) : hex(hat.c), B.head, { cell: 0.0105, g: 0.6 }));
      if (hair) put(H(uni(0.008, ...[[-30, 50, -40, 24], [-24, 52, -12, 27], [-22, 52, 16, 28], [-22, 52, 42, 24]].map(l => lock(...l, 0.018, 0.007, 0.003)))), hair.c, B.head, { cell: 0.0095 });
    }
    if (hat.s === 'flower' || look.flower) {
      const p = onSkull(62, 34, 0.03), q = qm(qy(1.0), qx(-0.5)), pet = []; for (let i = 0; i < 5; i++) { const a = i * TAU / 5; pet.push(at(ell(0.021, 0.026, 0.009), [0.03 * sin(a), 0.03 * cos(a), 0.003], qz(-a))); }
      put(H(uni(0.004, ...pet), p, q), look.flower || hat.c, B.head, { cell: 0.0075, g: 0.3 }); put(H(ell(0.014, 0.014, 0.012), add(p, qr(q, [0, 0, 0.008])), q), 0xf6c437, B.head, { cell: 0.0065 });
    }
    function dark2(c) { return () => dark(c, 0.3); }

    // ─ legs and boots ─
    const lg = look.legs || {}, bt = look.boots || {}, legC = lg.c === undefined ? 0x6f7040 : lg.c, bc = bt.c || 0x6d4330, fs = F.foot, topY = lg.short ? F.knY - 0.012 : bt.tall ? F.anY + 0.085 : F.anY + 0.045;
    const leg = s => uni(0.02, tube([[s * F.hipX, F.hipY - 0.005, 0, F.legR * 1.12], [s * F.hipX, F.knY, 0, F.legR * 0.98], [s * F.hipX, topY + 0.02, 0, F.legR * (lg.short ? 1.16 : 1.02)]]), at(ell(F.legR * 1.1, 0.022, F.legR * 1.1), [s * F.hipX, topY + 0.018, 0]));
    const seat = and(lathe(F.prof.slice(0, 3).map(p => [p[0], p[1] * 0.98, p[2] * 0.98]), 0.03), half([0, F.hipY + 0.05, 0], [0, 1, 0]));
    put(uni(0, ...[1, -1].map(s => uni(0.03, seat, cut(leg(s), half([0, topY - 0.004, 0], [0, 1, 0]), 0.01)))), pat(lg.pat, (x, y) => mix(dark(legC, 0.18), hex(legC), ss(topY, F.hipY, y))), wLegs, { cell: 0.0145, grain: 0.5, g: 0.12 });
    if (lg.pocket) both(s => put(at(box(0.012, 0.026, 0.024, 0.008), [s * (F.hipX + F.legR * 0.98), F.knY + 0.045, 0.006]), dark2(legC), B[s > 0 ? 'legL' : 'legR'], { cell: 0.0105 }));
    both(s => {
      const S = s > 0 ? 'L' : 'R', x = s * F.hipX, wB = (px, y) => { const e = ss(F.anY - 0.005, F.anY + 0.035, y); return [B['foot' + S], 1 - e, B['shin' + S], e]; };
      if (lg.short) { put(tube([[x, F.knY, 0, 0.03], [x, F.anY, 0, 0.028]]), skin, wLeg(s), { skin: 1, cell: 0.0145 }); put(tube([[x, F.anY + 0.05, 0, 0.034], [x, F.anY + 0.01, 0, 0.034]]), lg.sock || 0xf0e8d8, wB, { cell: 0.0125 }); }
      const legRing = (y, r, c, o) => put(at(ring(F.legR * r, F.legR * r, o || 0.0115), [x, y, 0]), c, wLeg(s), { cell: 0.0098, grain: 0.5 });
      if (lg.stripe) legRing(lerp(topY, F.hipY, 0.36), 0.98, lg.stripe, 0.0135);
      if (lg.roll) legRing(topY + 0.014, 0.98, lg.roll, 0.015);
      if (lg.side) put(at(tube([[0, topY + 0.02, 0, 0.012], [0, F.hipY - 0.03, 0, 0.012]], 1), [x + s * F.legR * 0.98, 0, 0]), lg.side, wLeg(s), { cell: 0.0105 });
      const foot = uni(0.03, at(ell(0.036, 0.036, 0.04), [0, 0.03, -0.004]), at(ell(0.043, 0.033, 0.044), [s * 0.003, 0.03, 0.042])), up = bt.tall ? tube([[0, 0.05, -0.003, 0.0385], [0, F.anY / fs + 0.075, -0.003, 0.0435]]) : tube([[0, 0.045, -0.003, 0.036], [0, F.anY / fs + 0.03, -0.003, 0.0375]]);
      const boot = at(cut(uni(0.02, foot, up), half([0, 0.004, 0], [0, 1, 0]), 0.008), [x, 0, 0], null, fs);
      put(boot, bt.bare ? skin : pat(bt.pat, (px, y, z) => mix(dark(bc, 0.25), hex(bc), ss(0.0, 0.07, y))), wB, { cell: 0.0112, g: bt.bare ? 0.25 : 0.45, skin: bt.bare ? 1 : 0 });
      if (bt.bare) put(at(uni(0.003, and(off(foot, 0.006), slab([0, 0, 0.034], [0, 0, 1], 0.011), 0.004), and(off(foot, 0.005), slab([0, 0.05, 0], [0, 1, 0.3], 0.008), 0.004)), [x, 0, 0], null, fs), bc, B['foot' + S], { cell: 0.0095 });
      if (bt.cuff) put(at(at(ring(0.043, 0.043, 0.0145), [0, F.anY / fs + (bt.tall ? 0.072 : 0.03), -0.003]), [x, 0, 0], null, fs), bt.cuff, B['shin' + S], { cell: 0.0105, grain: bt.fur ? 1 : 0.4, g: 0.1 });
      put(at(and(off(foot, 0.005), slab([0, 0.0085, 0], [0, 1, 0], 0.0095), 0.004), [x, 0, 0], null, fs), bt.sole || 0x3b2620, B['foot' + S], { cell: 0.0105, g: 0.2 });
      if (bt.tall) put(at(at(ring(0.0405, 0.0405, 0.009), [0, F.anY / fs + 0.082, -0.003]), [x, 0, 0], null, fs), dark2(bc), B['shin' + S], { cell: 0.0095 });
      if (bt.lace) { const lc = []; for (let i = 0; i < (bt.tall ? 5 : 3); i++) { const y = 0.062 + i * 0.0155, z = 0.041 + (i === 0 ? 0.012 : 0); lc.push(tube([[-0.019, y + 0.004, z - 0.008, 0.0036], [0, y, z, 0.0036], [0.019, y + 0.004, z - 0.008, 0.0036]])); } put(at(uni(0, ...lc), [x, 0, 0], null, fs), bt.lace, wB, { cell: 0.0062, ghost: 1 }); }
    });

    // ─ torso, sleeves, hands ─
    const top = look.top || {}, tc = top.c || 0xe9dcbf, th = top.puff ? 0.016 : 0.005, long = top.long || 0;
    const shirt = off(T, 0.001), sleeveC = top.sleeve || tc, bodyC = c => (x, y) => mix(dark(c, 0.2), hex(c), ss(F.hipY - 0.06, F.chY, y));
    put(cut(shirt, half([0, F.hipY - 0.004, 0], [0, 1, 0])), top.shirt || pat(top.pat, tc), wTorso, { cell: 0.0155, grain: 0.4, g: 0.1 });
    both(s => {
      const S = s > 0 ? 'L' : 'R', a = J['arm' + S], e = J['fore' + S], h = J['hand' + S], d = [F.arm[0] * s, F.arm[1], 0], r = F.armR + (top.puff ? 0.01 : 0), w = wArm(s), P = (p, k, rr) => [p[0] + d[0] * k, p[1] + d[1] * k, p[2], rr], metal = s < 0 && look.metal, flesh = metal || skin, fo = metal ? { g: 0.85, grain: 0.15 } : { skin: 1, grain: 0.1 };
      const cutAt = top.short ? 0.055 : F.aU + F.aL * (top.roll ? 0.72 : 0.96);
      let sl = tube([P(a, -0.03, r * 0.8), P(a, 0.012, r * 1.12), P(a, min(F.aU, cutAt - 0.01), r * (top.short ? 1.12 : 1)), ...(top.short ? [] : [P(a, cutAt - 0.012, r * (top.wide || 1.02))])]);
      if (top.puff) sl = uni(0.008, ...[0, 0.045, 0.09, 0.135, 0.175].filter(k => k < cutAt).map(k => at(ell(r * 1.12, 0.032, r * 1.12), P(a, k, 0), qz(s * F.aA))));
      if (top.pat && top.pat.s === 'scales') { const l = sl; sl = { b: l.b.map((v, i) => i < 3 ? v - 0.008 : v + 0.008), f: (x, y, z) => l.f(x, y, z) - 0.009 * scale(x - a[0] + d[1] * 0.2 * s, y, z) + 0.002 }; }
      if (!top.bare) put(and(sl, half(P(a, cutAt, 0), d), 0.01), top.sleeve ? sleeveC : pat(top.pat, sleeveC), w, { ao: 0.5, cell: top.pat && top.pat.s === 'scales' ? 0.0098 : 0.0125, grain: top.fur === 2 ? 1 : 0.45, g: top.g || 0.15 });
      if (top.cuff !== undefined && !top.bare) put(at(ring(r * 1.0 * (top.wide || 1), r * 1.0 * (top.wide || 1), top.fur ? 0.02 : top.cuffW || 0.0135), P(a, cutAt - 0.008, 0), qz(s * F.aA)), top.cuff, w, { cell: 0.0095, grain: top.fur ? 1 : 0.4, g: 0.05 });
      if (top.bare) put(tube([P(a, -0.03, r * 0.72), P(a, 0.012, r * 0.98), P(a, F.aU, 0.037), P(h, 0, 0.029)]), flesh, w, Object.assign({ cell: 0.0125 }, fo));
      else if (top.short || top.roll) put(tube([P(a, 0.03, 0.031), P(a, F.aU, 0.03), P(h, 0, 0.0265)]), flesh, w, Object.assign({ cell: 0.0125 }, fo));
      const ga = look.gaunt; if (ga && !(ga.right && s > 0)) { const k0 = F.aU + F.aL * (1 - (ga.k || 0.8)), k1 = F.aU + F.aL * (ga.end || 1); put(and(tube([P(a, k0, 0.045), P(a, k1, 0.036)]), and(half(P(a, k1, 0), d), half(P(a, k0, 0), mul(d, -1)), 0.004), 0.008), ga.c, w, { cell: 0.0105, g: ga.g || 0.35 }); put(at(ring(0.041, 0.041, 0.0098), P(a, k0 + 0.004, 0), qz(s * F.aA)), ga.rim || dark2(ga.c), w, { cell: 0.0088, g: ga.g || 0.35, glow: ga.glow || 0 }); }
      // fist, fingers curled round the grip axis (z), thumb forward
      const gl = Array.isArray(look.gloves) ? look.gloves[s > 0 ? 0 : 1] : look.gloves, g = (x, y, z) => { const v = [x * s, y, z]; return v; }, fg = []; for (let i = 0; i < 4; i++) { const z = 0.021 - i * 0.0145; fg.push(tube([[...g(0.012, -0.012, z), 0.0092], [...g(0.013, -0.04, z), 0.0095], [...g(-0.006, -0.05, z), 0.0092], [...g(-0.014, -0.036, z), 0.0085]])); }
      const hand = uni(0.007, at(ell(0.021, 0.026, 0.028), g(0.004, -0.018, 0)), ...fg, tube([[...g(0.002, -0.008, 0.02), 0.0105], [...g(-0.008, -0.026, 0.034), 0.0105], [...g(-0.012, -0.038, 0.032), 0.009]]));
      put(at(hand, h, qz(s * F.aA), F.hand || (look.build === 'slim' ? 1.08 : 1.2)), gl || flesh, B['hand' + S], Object.assign({ cell: 0.0088 }, gl ? { grain: 0.4 } : fo));
      if (gl) put(at(ring(0.031, 0.031, 0.011), P(h, -0.004, 0), qz(s * F.aA)), dark2(gl), w, { cell: 0.0095 });
      if (look.patch) put(at(box(0.008, 0.019, 0.016, 0.005), add(P(a, 0.052, 0).slice(0, 3), [s * cos(F.aA) * r * 1.02, sin(F.aA) * r * 1.02, 0.004]), qz(s * F.aA)), look.patch, B['arm' + S], { cell: 0.0072 });
      if (top.stripe) for (const k of [0.066, F.aU + 0.03]) put(at(ring(r * 0.93, r * 0.93, top.stripeW || 0.0105), P(a, k, 0), qz(s * F.aA)), top.stripe, w, { ao: 0.5, cell: 0.0092, g: 0.6 });
      if (top.band) for (const k of [0.03, 0.075, F.aU + 0.03]) put(at(ring(r * 0.99, r * 0.99, 0.0125), P(a, k, 0), qz(s * F.aA)), top.band, w, { ao: 0.5, cell: 0.0098, g: 0.35 });
      if (look.epaul) put(uni(0.01, at(ell(0.066, 0.034, 0.06), [s * (F.shX + 0.004), F.shY + 0.034, 0], qz(-s * 0.45)), at(ring(0.06, 0.055, 0.009), [s * (F.shX + 0.012), F.shY + 0.02, 0], qz(-s * 0.45))), look.epaul, (x, y, z) => [B['arm' + S], 0.45, B.chest, 0.55], { cell: 0.0105, g: 0.85 });
    });
    const front = (x, y) => F.fz ? F.fz(x, y) : (() => { let z = 0.3; for (let i = 0; i < 40; i++) z -= (T.f(x, y, z) - 0.008) * 0.7; return z; })();
    const hem = top.hem || (long ? 0 : F.hipY + 0.022), open = top.open || 0;
    if (top.s !== 'shirt') {
      // coat body: the torso profile carried down to the hem and flared
      const yb = long ? lerp(F.hipY, 0.03, long) : hem, pr = F.prof.filter(p => p[0] > yb + 0.03 && p[0] > F.hipY - 0.01).map(p => [p[0], p[1] + th + 0.008, p[2] + th + 0.008]), fl = top.flare || 0.03; pr.unshift([yb, T.rx(max(yb, F.hipY)) + th + 0.008 + (long ? fl : 0.004), T.rz(max(yb, F.hipY)) + th + 0.008 + (long ? fl : 0.004)]);
      let body = lathe(pr, 0.022);
      if (top.puff && !top.smooth) { const l = body, b0 = l.b; body = { b: b0.map((v, i) => i < 3 ? v - 0.008 : v + 0.008), f: (x, y, z) => l.f(x, y, z) - 0.007 * abs(sin((y - yb) * PI / 0.058)) + 0.002 }; }
      if (top.pat && top.pat.s === 'scales') { const l = body; body = { b: l.b.map((v, i) => i < 3 ? v - 0.01 : v + 0.01), f: (x, y, z) => l.f(x, y, z) - 0.01 * scale(x, y, z) + 0.002 }; }
      const full = body, wS = long ? wSkirt(yb) : wTorso;
      const gap = y => open * (long ? lerp(1.5, 0.75, ss(yb, F.chY, y)) : lerp(1.05, 1.2, ss(F.hipY, F.shY, y))); if (open) body = cut(body, { b: [0, 0, 0, 0, 0, 0], f: (x, y, z) => max(abs(x) - gap(y), -z) }, 0.012);
      const shade = (x, y, z) => mix(dark(tc, 0.22), hex(tc), ss(yb, F.chY, y));
      put(body, pat(top.pat, top.side ? (x, y, z) => mix(shade(x, y, z), hex(top.side), ss(0.055, 0.068, abs(x) - 0.02 * sin((y - F.hipY) * 14)) * ss(-0.06, -0.04, z)) : shade), wS, { cell: top.pat && (top.pat.s === 'scales' || top.pat.s === 'spark') ? 0.0105 : 0.0142, grain: top.fur === 2 ? 1 : 0.45, g: top.g || 0.18 });
      if (top.trim !== undefined && long) put(at(ring(T.rx(max(yb, F.hipY)) + th + fl - 0.002, T.rz(max(yb, F.hipY)) + th + fl - 0.002, top.fur ? 0.022 : 0.012), [0, yb + 0.012, 0]), top.trim, wS, { cell: 0.0115, grain: top.fur ? 1 : 0.4, g: 0.05 });
      const Bd = off(full, 0), fz = (x, y) => { let z = 0.3; for (let i = 0; i < 40; i++) z -= Bd.f(x, y, z) * 0.7; return z; };
      F.fz = fz;
      if (top.edge !== undefined) { put(and(off(full, 0.004), { b: [-9, -9, 0, 9, 9, 9], f: (x, y, z) => max(abs(abs(x) - gap(y) - 0.013) - (top.edgeW || 0.0125), 0.02 - z, y - F.shY - 0.03) }, 0.006), top.edge, wS, { cell: 0.0105, g: 0.12 }); }
      if (top.wrap !== undefined) put(tube([0, 0.25, 0.5, 0.75, 1].map(t => { const x = lerp(0.055, -0.07, t), y = lerp(F.shY + 0.018, F.hipY + 0.05, t); return [x, y, fz(x, y) - 0.003, 0.0135]; })), top.wrap, wS, { cell: 0.0102, g: 0.1 });
      if (top.frog !== undefined) { const bs = []; for (let i = 0; i < 3; i++) { const y = lerp(F.hipY + 0.085, F.shY - 0.035, i / 2); for (const x of top.frogs ? [-1, 1] : [1]) bs.push(tube([[0, y, fz(0, y) + 0.004, 0.0085], [x * 0.042, y + 0.004, fz(0.042, y) + 0.001, 0.0075]])); } put(uni(0.002, ...bs), top.frog, wS, { cell: 0.0078, g: 0.4, ghost: 1 }); }
      if (top.btn !== undefined) { const bs = []; for (let i = 0; i < 4; i++) { const y = lerp(yb + 0.055, F.shY - 0.02, i / 3), x = top.line === undefined ? 0.0 : 0.02; bs.push(at(ell(0.0095, 0.0095, 0.006), [x, y, fz(x, y) + 0.002])); } put(uni(0, ...bs), top.btn, wS, { cell: 0.0056, g: 0.7, ghost: 1 }); }
      if (top.pocket) both(s => { const y = long ? F.hipY + 0.02 : F.hipY + 0.07, x = s * T.rx(y) * 0.6, z = fz(x, y); put(uni(0.002, at(box(0.03, 0.026, 0.01, 0.008), [x, y, z - 0.002], qe(-0.05, s * 0.6, 0)), at(box(0.032, 0.009, 0.013, 0.006), [x, y + 0.021, z - 0.002], qe(-0.05, s * 0.6, 0))), () => dark(tc, 0.13), wS, { cell: 0.0085 }); });
      if (top.lapel !== undefined) both(s => { const p = [0.026, 0.05].map(k => k * s); put(at(uni(0.004, tube([[p[0] * 1.2, F.shY - 0.055, 0, 0.012], [p[1] * 1.15, F.shY - 0.012, 0, 0.024], [p[1] * 0.95, F.shY + 0.025, -0.02, 0.018]], 0.42)), [0, 0, fz(0.045, F.shY - 0.03) - 0.002]), top.lapel, B.chest, { cell: 0.0085, g: 0.25 }); });
    }
    if (top.line !== undefined) put(tube([0, 0.2, 0.4, 0.6, 0.8, 1].map(t => { const y = lerp((top.s === 'shirt' ? F.hipY : long ? lerp(F.hipY, 0.03, long) : hem) + 0.02, F.shY + 0.005, t); return [0, y, front(0, y) - 0.002, top.lineW || 0.006]; })), top.line, top.s !== 'shirt' && long ? wSkirt(lerp(F.hipY, 0.03, long)) : wTorso, { cell: 0.0082 });
    if (top.col === 'stand') put(at(cut(rev([[0.072, -0.035], [0.105, 0.0], [0.156, top.colH || 0.05]], 0.0125), { b: [0, 0, 0, 0, 0, 0], f: (x, y, z) => max(abs(x) - 0.03 - max(0, y) * 0.75, -z) }, 0.012), [0, F.nkY - 0.01, 0], null, F.hs / 1.2), top.collar, B.chest, { cell: 0.0105, g: top.g || 0.12, grain: 0.4 });
    else if (top.collar !== undefined) { const [cR, cr] = { ring: [0.13, 0.031], puff: [0.094, 0.047] }[top.col] || (top.fur ? [0.086, 0.046] : [0.066, 0.021]); put(at(ring(cR * (F.hs * 0.95), (cR - 0.005) * F.hs * 0.95, cr, a => 0.012 - (top.vee || 0.012) * max(0, cos(a))), [0, F.nkY - 0.012, 0]), top.collar, B.chest, { cell: 0.0112, grain: top.fur ? 1 : 0.4, g: 0.08 }); if (top.colLine) put(at(ring((cR + 0.022) * F.hs * 0.95, (cR + 0.017) * F.hs * 0.95, 0.009), [0, F.nkY - 0.016, 0]), top.colLine, B.chest, { cell: 0.0092 }); }
    if (top.stripe) { put(and(off(T, th + 0.017), uni(0, ...(top.stripes || [0.055]).map(y => slab([0, F.hipY + y, 0], [0, 1, 0], top.stripeW || 0.0125))), 0.004), top.stripe, wTorso, { cell: 0.0115, g: 0.6 }); both(s => put(and(off(T, th + 0.0175), and(slab([s * 0.07, 0, 0], [1, 0, 0], top.stripeW || 0.0115), half([0, F.hipY + (top.stripes ? max(...top.stripes) : -1), 0], [0, -1, 0])), 0.004), top.stripe, wTorso, { cell: 0.0125, g: 0.6 })); }
    const sk = look.skirt;
    if (sk) { const yb = lerp(F.hipY, 0.03, sk.long || 0.8), l = lathe([[yb, T.rx(F.hipY) + (sk.flare || 0.02), T.rz(F.hipY) + (sk.flare || 0.02)], [F.hipY, T.rx(F.hipY) + 0.007, T.rz(F.hipY) + 0.007], [F.chY, T.rx(F.chY) + 0.007, T.rz(F.chY) + 0.007], [F.shY, T.rx(F.shY) + 0.005, T.rz(F.shY) + 0.005]], 0.015); put(l, pat(sk.pat, (x, y) => mix(dark(sk.c, 0.25), hex(sk.c), ss(yb, F.hipY + 0.05, y))), wSkirt(yb), { cell: sk.pat ? 0.0115 : 0.0145, g: 0.12, grain: 0.5 }); }
    const ov = look.overalls;
    if (ov !== undefined) {
      const y1 = F.shY - 0.05; put(uni(0.004, and(off(T, 0.0125), half([0, F.hipY + 0.045, 0], [0, 1, 0]), 0.008), and(off(T, 0.0125), { b: [-9, -9, -9, 9, 9, 9], f: (x, y, z) => max(abs(x) - 0.072, y - y1, -abs(z) + 0.02) }, 0.012)), bodyC(ov), wTorso, { cell: 0.0125, grain: 0.7 });
      both(s => { put(and(off(T, 0.019), { b: [-9, -9, -9, 9, 9, 9], f: (x, y) => max(abs(x * s - 0.062) - 0.0145, y1 - 0.02 - y) }, 0.014), ov, wTorso, { cell: 0.009, grain: 0.6 }); put(at(ell(0.0125, 0.0125, 0.008), tr(y1 - 0.008, s * 0.5, 0.022), out(s * 0.5)), 0xe8b23c, B.chest, { cell: 0.0068, g: 0.8, ghost: 1 }); });
      put(uni(0.002, at(box(0.04, 0.03, 0.009, 0.008), tr(F.chY - 0.005, 0, 0.013), qx(0.05)), at(box(0.041, 0.006, 0.012, 0.004), tr(F.chY + 0.021, 0, 0.012))), () => dark(ov, 0.12), wTorso, { cell: 0.0085, grain: 0.6 });
    }
    const ap = look.apron;
    if (ap !== undefined) {
      const yb = look.apronY || 0.12, sk = lathe([[yb, T.rx(F.hipY) + 0.034, T.rz(F.hipY) + 0.036], [F.hipY, T.rx(F.hipY) + 0.021, T.rz(F.hipY) + 0.021], [F.chY, T.rx(F.chY) + 0.017, T.rz(F.chY) + 0.017], [F.shY, T.rx(F.shY) + 0.016, T.rz(F.shY) + 0.016]], 0.012);
      put(and(sk, { b: [-9, -9, -9, 9, 9, 9], f: (x, y, z) => max(-z + 0.03, abs(x) - (y > F.hipY + 0.05 ? look.apronW || 0.075 : 0.2), y - F.shY + 0.03) }, 0.016), pat(look.apronPat, bodyC(ap)), wSkirt(yb), { cell: 0.0105, grain: 0.6, g: 0.05 });
      put(and(off(sk, 0.011), slab([0, F.hipY + 0.05, 0], [0, 1, 0], 0.013), 0.014), () => dark(ap, 0.1), wTorso, { cell: 0.0105 });
      put(at(uni(0.004, sym(at(ell(0.022, 0.013, 0.008), [0.022, 0.004, 0], qz(0.3))), ell(0.009, 0.01, 0.01), sym(tube([[0.004, 0, 0, 0.006], [0.02, -0.045, 0.004, 0.007]]))), add([0, F.hipY + 0.05, 0], [0, 0, T.rz(F.hipY + 0.05) + 0.034])), ap, B.spine, { cell: 0.0072 });
      both(s => put(and(off(T, 0.018), { b: [-9, -9, -9, 9, 9, 9], f: (x, y) => max(abs(x * s - (look.apronW ? look.apronW - 0.03 : 0.06)) - 0.0125, F.shY - 0.055 - y) }, 0.014), ap, wTorso, { cell: 0.009 }));
    }

    // ─ neckwear ─
    const nk = look.neck;
    if (nk) {
      const c = nk.c, r = nk.r || 0.031, nz = F.front * 0.72, wv = (x, y, z) => mix(dark(c, 0.3), hex(c), ss(F.nkY - 0.1, F.nkY + 0.015, y)), R = 0.071 * F.hs, wN = (x, y, z) => { const e = 0.3 * ss(F.nkY, F.nkY + 0.05, y); return [B.chest, 1 - e, B.head, e]; };
      const wrap = uni(0.012, at(ring(R, R * 0.95, a => r * (0.92 + 0.12 * cos(a * 3 + 1)), a => 0.012 + 0.006 * sin(a * 2) - 0.014 * max(0, cos(a))), [0, F.nkY, 0]), at(ring(R * 1.12, R * 1.08, a => r * (0.72 + 0.1 * cos(a * 2 + 2)), a => -0.022 - 0.022 * max(0, cos(a)) + 0.004 * sin(a * 3)), [0, F.nkY, 0]));
      put(wrap, wv, wN, { cell: 0.0118, g: 0.08, grain: 0.75 });
      if (nk.s === 'scarf' || nk.s === 'bandana') {
        const bz = nz + 0.026, by = F.nkY - 0.05;
        put(at(tube([[0, by + 0.012, 0, 0.052], [0, by - 0.018, 0.012, 0.03]], 0.55), [0, 0, bz]), wv, B.chest, { cell: 0.0105, g: 0.08, grain: 0.75 });
        put(at(uni(0.006, ell(0.018, 0.016, 0.015), tube([[-0.006, -0.006, 0, 0.012], [-0.028, -0.052, 0.006, 0.021], [-0.034, -0.078, 0.006, 0.006]], 0.45), tube([[0.006, -0.006, 0, 0.012], [0.026, -0.05, 0.004, 0.02], [0.036, -0.082, 0.004, 0.006]], 0.45)), [0, by - 0.022, bz + 0.032]), wv, (x, y) => { const e = ss(by - 0.02, by - 0.05, y); return [B.chest, 1 - e, B.bib, e]; }, { cell: 0.0088, g: 0.08, grain: 0.75 });
      }
      if (nk.s === 'kerchief') { const by = F.nkY - 0.06; put(at(tube([[0, by + 0.028, -0.01, 0.088], [0, by - 0.03, 0.014, 0.056], [0, by - 0.105, 0.014, 0.008]], 0.42), [0, 0, nz + 0.03]), wv, B.chest, { cell: 0.0105, g: 0.08, grain: 0.75 }); }
      if (nk.end) { const x = 0.05, by = F.nkY - 0.045, Z = y => front(x, y) + 0.016, e = by - (nk.endL || 0.15); put(at(uni(0.004, tube([[x, by + 0.02, Z(by) - 0.004, 0.026], [x + 0.004, (by + e) / 2, Z((by + e) / 2), 0.029], [x + 0.006, e, Z(e), 0.03]], 0.45), ...[-0.02, 0, 0.02].map(o => tube([[x + o, e - 0.02, Z(e), 0.0085], [x + o * 1.1, e - 0.042, Z(e), 0.006]]))), [0, 0, 0]), wv, (x, y) => { const k = ss(by, e, y); return [B.chest, 1 - k * 0.7, B.bib, k * 0.7]; }, { cell: 0.0102, g: 0.08, grain: 0.75 }); }
      if (nk.tail) { const a = J.tail1, b = J.tail2, e = add(b, [0.012, -0.085, -0.03]); put(uni(0.004, tube([[a[0] - 0.012, a[1] + 0.012, a[2] + 0.022, 0.02], [a[0], a[1] - 0.012, a[2] - 0.004, 0.027], [b[0], b[1], b[2], 0.031], [e[0], e[1], e[2], 0.034]], 0.42), ...[-0.022, -0.0075, 0.0075, 0.022].map(o => tube([[e[0] + o, e[1] - 0.026, e[2] - 0.002, 0.008], [e[0] + o * 1.1, e[1] - 0.05, e[2] - 0.006, 0.0055]], 0.8))), (x, y, z) => { const t = (b[1] - y) / 0.085; return (nk.band !== undefined && t > 0.62 && t < 0.84) ? hex(nk.band) : wv(x, y + 0.08, z); }, wTail, { cell: 0.0096, g: 0.08, grain: 0.75 }); }
    }

    // ─ capes and cloaks ─
    const cp = look.cape;
    if (cp) {
      const yb = cp.y || 0.12, sx = F.shX, o = 0.03, cw = cp.w || 0, pts = [[F.hipY + 0.03, sx + 0.1 + cw, F.front + 0.07 + cw * 0.5], [F.chY, sx + 0.075 + cw, F.front + 0.048 + cw * 0.5], [F.shY + 0.02, sx + 0.045 + cw, F.front + 0.034 + cw * 0.4], [F.nkY + 0.01, 0.09 + cw, 0.088 + cw * 0.5]], l = lathe([[yb, sx + 0.115 + cw * 1.1, F.front + 0.09 + cw * 0.5], ...pts.filter(p => p[0] > yb + 0.05)], 0.02);
      const front = cp.open === undefined ? 0.045 : cp.open, shell = cut(cut(l, off(l, -0.032), 0.006), { b: l.b, f: (x, y, z) => max(abs(x) - front - (F.shY - y) * (cp.spread || 0.5) - 0.0, -z - 0.02) }, 0.012);
      const wC = (x, y, z) => { const t = 1 - ss(yb, F.shY + 0.02, y), bk = ss(0.06, -0.06, z); return [B.cape, t * bk, B.chest, 1 - t * bk - t * (1 - bk) * 0.35, B.hips, t * (1 - bk) * 0.35]; };
      const cape = (x, y, z) => mix(dark(cp.c, 0.3), hex(cp.c), ss(yb, F.shY, y)), hemD = (x, y, z) => min(y - yb, z > -0.01 ? max(0, abs(x) - front - (F.shY - y) * (cp.spread || 0.5)) : 9);
      put(shell, cp.trim === undefined ? cape : (x, y, z) => mix(hex(cp.trim), cape(x, y, z), ss(0.016, 0.026, hemD(x, y, z))), wC, { cell: cp.trim === undefined ? 0.0128 : 0.0112, g: 0.08, grain: 0.6 });
      if (cp.fringe) { const fr = []; for (let i = 0; i < 26; i++) { const a = 0.35 + i * (TAU - 0.7) / 25, x = l.rx(yb + 0.01) * sin(a) * 0.95, z = l.rz(yb + 0.01) * cos(a) * 0.95; if (z > 0 && abs(x) < front + (F.shY - yb) * (cp.spread || 0.5) + 0.01) continue; fr.push(tube([[x, yb + 0.006, z, 0.0065], [x * 1.03, yb - 0.026, z * 1.03, 0.0048]])); } put(uni(0, ...fr), cp.fringe, wC, { cell: 0.0088, grain: 0.8, g: 0.05 }); }
      if (cp.feather) { const fe = []; for (let i = 0; i < 9; i++) { const a = -1.35 + i * 2.7 / 8, x = 0.125 * sin(a), z = 0.06 + 0.075 * cos(a), y = F.shY + 0.012 - 0.02 * cos(a); fe.push(tube([[x, y, z, 0.012], [x * 1.16, y - 0.038, z + 0.026, 0.019], [x * 1.2, y - 0.078, z + 0.028, 0.004]], 0.6)); } put(uni(0.002, ...fe), (x, y) => mix(dark(cp.feather, 0.35), hex(cp.feather), 0.5 + 0.5 * sin(x * 150)), B.chest, { cell: 0.0088, g: 0.15 }); }
      put(at(ell(0.017, 0.017, 0.01), [0, F.nkY - 0.03, F.front * 0.72 + 0.048]), cp.clasp || 0xc9a24b, B.chest, { cell: 0.0072, g: 0.9 });
    }

    // ─ belts, bags and props ─
    const over = (y0, h, n, c, o, extra) => put(and(off(T, o), slab([0, y0, 0], n, h), 0.012), c, wTorso, Object.assign({ cell: 0.0095, g: 0.3 }, extra));
    const bl = look.belt, bo = th + (top.s === 'shirt' ? 0.009 : 0.016) + (look.skirt && top.s === 'shirt' ? 0.004 : 0);
    if (bl) { const y = bl.y || F.hipY + 0.008; over(y, bl.h || 0.0125, [0, 1, 0], bl.c, bo + (bl.o || 0)); if (bl.b) put(at(cut(box(0.021, 0.017, 0.008, 0.004), box(0.012, 0.0085, 0.02, 0.002), 0.003), tr(y, 0, bo + (bl.o || 0) + 0.004)), bl.b, B.hips, { cell: 0.0062, g: 0.9, ghost: 1 }); if (bl.sash) put(at(uni(0.006, ell(0.018, 0.016, 0.014), tube([[0, 0, 0, 0.014], [-0.012, -0.075, 0.012, 0.02], [-0.014, -0.13, 0.012, 0.018]], 0.5), tube([[0, 0, 0, 0.012], [0.022, -0.06, 0.012, 0.018], [0.026, -0.1, 0.012, 0.016]], 0.5)), tr(y, 0, bo + (bl.o || 0) + 0.012)), bl.c, wSkirt(0.08), { cell: 0.0095 }); }
    const sat = look.satchel;
    if (sat) {
      const m = sat.side || 1, sb = m > 0 ? B.bag : B.hips, bx = [J.bag[0] * m, J.bag[1], J.bag[2]], turn = q => sat.a ? at(q, [0, 0, 0], qy(rad(sat.a) * -m)) : q, n = norm([-0.72 * m, 1, 0]);
      put(and(off(T, bo + 0.003), slab([-0.012 * m, F.chY - 0.01, 0], n, 0.0098 * (sat.w || 1)), 0.012), sat.strap || 0x8a5a35, wTorso, { cell: 0.0088, g: 0.35 });
      const c = [bx[0] + 0.018 * m, bx[1] - 0.085, 0.012], bg = o => Object.assign({ cell: 0.0098, g: 0.4 }, o);
      put(turn(uni(0.004, at(box(0.023, 0.039, 0.048, 0.013), c, qz(0.08 * m), sat.k))), () => dark(sat.c, 0.2), sb, bg());
      put(turn(at(and(box(0.028, 0.044, 0.053, 0.015), half([0, -0.004, 0], [0, -1, 0]), 0.008), c, qz(0.08 * m), sat.k)), sat.c, sb, bg());
      put(turn(at(box(0.006, 0.017, 0.009, 0.004), add(c, [0.028 * m * (sat.k || 1), -0.008, 0]), qz(0.08 * m), sat.k)), 0x6b3f26, sb, { cell: 0.0062 }); put(turn(at(ell(0.005, 0.0075, 0.0075), add(c, [0.034 * m * (sat.k || 1), -0.016, 0]))), 0xd8aa4c, sb, { cell: 0.0045, g: 0.9 });
      put(turn(uni(0, tube([[bx[0] - 0.012 * m, bx[1] + 0.012, 0.03, 0.0075], [c[0], c[1] + 0.036, 0.035, 0.0075]]), tube([[bx[0] - 0.012 * m, bx[1] + 0.012, -0.012, 0.0075], [c[0], c[1] + 0.036, -0.015, 0.0075]]))), sat.strap || 0x8a5a35, sb, { cell: 0.0072 });
    }
    if (look.pouch) {
      const p = [-(T.rx(F.hipY) + bo + 0.014), F.hipY - 0.028, 0.026];
      put(at(box(0.018, 0.03, 0.027, 0.009), p), look.pouch, B.hips, { cell: 0.0092, g: 0.35 }); put(at(box(0.021, 0.008, 0.03, 0.005), add(p, [0, 0.02, 0])), () => dark(look.pouch, 0.2), B.hips, { cell: 0.0082 });
      put(at(uni(0.003, tube([[0, 0, 0, 0.0062], [0, 0.045, 0, 0.0062]]), at(cut(tor(0.0105, 0.0062), at(box(0.0065, 0.012, 0.02, 0.001), [0, 0.012, 0]), 0.002), [0, 0.056, 0])), add(p, [0, 0.022, 0.006]), qy(PI / 2)), 0xaeb4b8, B.hips, { cell: 0.0055, g: 0.9 });
    }
    const kit = look.kit;
    if (kit) for (const d of kit.a) {                              // pouches round the belt, tools standing in them
      const a = rad(d), y = (bl && bl.y || F.hipY + 0.008) - 0.03, p = tr(y, a, bo + 0.02), q = out(a), k = kit.k || 1, G1 = v => add(p, qr(q, v));
      put(uni(0.002, at(box(0.03 * k, 0.034 * k, 0.018, 0.009), p, q), at(box(0.033 * k, 0.01, 0.021, 0.006), G1([0, 0.022 * k, 0]), q)), kit.c2 && d < 0 ? kit.c2 : kit.c, wSkirt(0.1), { cell: 0.0092, g: 0.35 });
      if (kit.tool) put(uni(0.003, ...[-0.013, 0.013].map((x, i) => at(uni(0.003, tube([[0, 0, 0, 0.0068], [0, 0.036 + i * 0.012, 0, 0.0068]]), at(cut(tor(0.012, 0.0068), at(box(0.0068, 0.014, 0.02, 0.001), [0, 0.013, 0]), 0.002), [0, 0.05 + i * 0.012, 0])), G1([x * k, 0.028 * k, -0.002]), q))), kit.tool, B.hips, { cell: 0.0068, g: 0.85 });
    }
    if (look.cross) for (const m of look.cross.two ? [1, -1] : [1]) put(and(off(T, bo + 0.003), slab([0, F.chY - 0.01, 0], norm([-0.85 * m, 1, 0]), 0.013), 0.012), look.cross.c, wTorso, { cell: 0.0095, g: 0.35 });
    if (look.harness) both(s => put(and(off(T, bo + 0.004), { b: [-9, -9, -9, 9, 9, 9], f: (x, y) => max(abs(x * s - 0.088) - 0.0135, F.hipY + 0.05 - y) }, 0.012), look.harness, wTorso, { cell: 0.0098, g: 0.3 }));
    // sewn-on things: [where, x, y, half width, half height (0 = round), colour, inner colour]; f = chest front, l r = leg fronts, L R = outer arms
    for (const m of look.marks || []) {
      const [w, x, y, hw, hh, c, c2] = m, S = w === 'l' || w === 'L' ? 'L' : 'R', sg = S === 'L' ? 1 : -1, one = k => hh ? box(hw * k, hh * k, 0.0075, 0.004) : ell(hw * k, hw * k, 0.0075); let p, q, b;
      if (w === 'f') { const X = x, Y = F.chY + y; p = [X, Y, front(X, Y) + (look.overalls && Y < F.shY - 0.05 ? 0.004 : 0)]; q = qe(-0.05, X * 5.5, 0); b = long && Y < F.hipY + 0.03 ? wSkirt(lerp(F.hipY, 0.03, long)) : B.chest; if (Y < F.chY - 0.02 && b === B.chest) b = wTorso; }
      else if (w === 'l' || w === 'r') { p = [sg * F.hipX + x, F.knY + y, sqrt(max(0, F.legR * F.legR - x * x))]; q = qe(0, x * 16, 0); b = wLeg(sg); }
      else { const a = J['arm' + S], R = F.armR + (top.puff ? 0.012 : 0.001); p = [a[0] + sg * (sin(F.aA) * y + cos(F.aA) * R), a[1] - cos(F.aA) * y + sin(F.aA) * R, x]; q = qm(qz(sg * F.aA), qy(sg * PI / 2)); b = wArm(sg); }
      put(at(one(1), p, q), c, b, { cell: 0.0085, grain: 0.5, g: 0.2 }); if (c2 !== undefined) put(at(one(0.55), add(p, qr(q, [0, 0, 0.004])), q), c2, b, { cell: 0.0062, grain: 0.2, g: 0.3, ghost: 1 });
    }
    if (look.tie) { const y = F.shY - 0.03; put(uni(0.003, tube([[0, y + 0.018, front(0, y) + 0.004, 0.013], [0, y - 0.05, front(0, y - 0.05) + 0.003, 0.014], [0, y - 0.07, front(0, y - 0.07), 0.004]], 0.8)), look.tie, B.chest, { cell: 0.0082 }); }
    if (look.bibV) { const y = F.shY; put(tube([[0, y - 0.075, front(0, y - 0.075) - 0.002, 0.004], [0, y + 0.02, front(0, y + 0.01) - 0.012, 0.036]], 0.6), look.bibV, B.chest, { cell: 0.0092, g: 0.1 }); }
    if (look.pendant) { const y = F.shY - 0.055, z = front(0, y) + 0.012; both(s => put(tube([[s * 0.06, F.shY + 0.03, front(0.05, F.shY) - 0.01, 0.0045], [0, y + 0.018, z, 0.0045]]), 0x3a2a22, B.chest, { cell: 0.006 })); put(at(gem(0.02, 0.043), [0, y - 0.022, z]), look.pendant, B.bib, { cell: 0.0066, glow: 0.55, g: 1, grain: 0 }); }
    if (look.neckGoggles) { const [c, lens] = look.neckGoggles, y = F.nkY - 0.062; both(s => { const p = [s * 0.046, y, front(0.046, y) + 0.022], q = qe(-0.15, s * 0.3, 0); put(at(uni(0.004, tor(0.034, 0.0125), at(rev([[0.031, -0.022], [0.034, 0.0]], 0.008), [0, 0, 0], qx(PI / 2))), p, q), c, B.bib, { cell: 0.0085, g: 0.7, grain: 0.1 }); put(at(ell(0.031, 0.031, 0.01), p, q), lens, B.bib, { cell: 0.0085, g: 1, grain: 0 }); put(tube([[s * 0.075, y + 0.012, front(0.07, y) + 0.012, 0.008], [s * 0.1, F.nkY + 0.01, 0.01, 0.008]]), dark2(c), B.chest, { cell: 0.0078 }); }); }
    if (look.rope) { const p = [-F.shX * 0.86, F.chY + 0.022, front(0.09, F.chY) + 0.004], q = qe(-0.12, -0.55, -0.12); put(at(uni(0.002, ...[0, 1, 2, 3].map(i => at(tor(0.066 - i * 0.004, 0.0098), [i * 0.003, -i * 0.006, (i - 1.5) * 0.013], null))), p, q, 1.3), (x, y, z) => mix(dark(look.rope, 0.35), hex(look.rope), 0.5 + 0.5 * sin((x + y * 1.5 + z) * 190)), B.chest, { cell: 0.009, grain: 0.9, g: 0.1 }); }
    if (look.tank) {                                              // brass watering tank on the back, spout over the right shoulder
      const z = -(F.front + th + 0.075), c = look.tank; put(uni(0.012, at(lathe([[-0.1, 0.07, 0.066], [-0.085, 0.078, 0.072], [0.07, 0.078, 0.072], [0.115, 0.05, 0.047], [0.13, 0.03, 0.03]], 0.02), [-0.1, F.chY + 0.05, z]), tube([[-0.1, F.chY + 0.17, z, 0.03], [-0.1, F.chY + 0.215, z, 0.028]]), at(ring(0.03, 0.03, 0.012), [-0.1, F.chY + 0.22, z]), ...[-0.05, 0.07].map(k => at(ring(0.074, 0.069, 0.009), [-0.1, F.chY + 0.05 + k, z]))), c, B.chest, { cell: 0.0125, g: 0.85, grain: 0.15 });
      put(uni(0.008, tube([[-0.15, F.chY - 0.01, z, 0.017], [-0.25, F.chY + 0.09, z + 0.02, 0.0155], [-0.285, F.chY + 0.135, z + 0.03, 0.019]]), tube([[-0.285, F.chY + 0.135, z + 0.03, 0.02], [-0.31, F.chY + 0.162, z + 0.035, 0.04]])), c, B.chest, { cell: 0.0105, g: 0.85, grain: 0.15 });
    }
    if (look.bow) { const z = -(F.front + th + 0.055), y = F.chY + 0.03, arc = Array.from({ length: 13 }, (_, i) => { const t = i / 6 - 1; return [0.29 * t, y + 0.08 * t + 0.15 * (t * t), z, 0.0165 - 0.005 * abs(t)]; }); put(uni(0.002, tube(arc), ...[-1, 1].map(t => tube([[0.29 * t, y + 0.08 * t + 0.15, z, 0.0105], [0.318 * t, y + 0.08 * t + 0.135, z, 0.008]]))), look.bow, B.chest, { cell: 0.0082, g: 0.4 }); put(tube([[-0.29, y + 0.07, z, 0.0055], [0.29, y + 0.23, z, 0.0055]]), 0xe8dcc0, B.chest, { cell: 0.0062 }); }
    if (look.mast) { const z = -(F.front + th + 0.06), y0 = F.chY + 0.1; put(uni(0.003, tube([[0.1, y0, z, 0.0075], [0.115, y0 + 0.36, z, 0.0065]]), tube([[-0.1, y0, z, 0.0065], [-0.125, y0 + 0.27, z, 0.0055]]), at(ell(0.0125, 0.0125, 0.0125), [-0.125, y0 + 0.28, z]), at(box(0.036, 0.021, 0.02, 0.008), [0.115, y0 + 0.37, z])), look.mast[0], B.chest, { cell: 0.0082, g: 0.6 }); put(at(box(0.028, 0.013, 0.006, 0.004), [0.115, y0 + 0.37, z + 0.018]), look.mast[1], B.chest, { cell: 0.0075, glow: 0.5, g: 1 }); }
    if (look.star) { const st = []; for (let i = 0; i < 5; i++) { const a = i * TAU / 5; st.push(tube([[0, 0, 0, 0.016], [0.038 * sin(a), 0.038 * cos(a), 0, 0.005]], 0.6)); } const y = F.shY - 0.06, x = 0.062; put(at(uni(0.004, ...st), [x, y, F.fz ? F.fz(x, y) + 0.003 : 0.1], qe(-0.1, 0.45, 0)), look.star, B.chest, { cell: 0.0056, g: 0.95, ghost: 1 }); }
    if (look.badge) { const y = F.shY - 0.055, x = -0.055, z = F.fz ? F.fz(x, y) : 0.1; put(at(box(0.026, 0.017, 0.007, 0.004), [x, y, z], qe(-0.1, -0.4, 0)), look.badge[0], B.chest, { cell: 0.0066 }); put(at(box(0.015, 0.0055, 0.009, 0.002), [x, y, z + 0.0015], qe(-0.1, -0.4, 0)), look.badge[1], B.chest, { cell: 0.005, glow: 0.25, ghost: 1 }); }
    if (look.pack) { const z = -(F.front + th + 0.045); put(uni(0.02, at(box(0.085, 0.09, 0.045, 0.03), [0, F.chY, z]), at(box(0.055, 0.03, 0.04, 0.02), [0, F.chY + 0.09, z])), look.pack, B.chest, { cell: 0.0135, g: 0.5 }); both(s => put(at(tube([[0, -0.05, 0, 0.024], [0, 0.05, 0, 0.024]]), [s * 0.055, F.chY - 0.01, z - 0.035]), 0xc7ccd0, B.chest, { cell: 0.0115, g: 0.8 })); }
    const pr = look.prop;
    if (pr && PROPS[pr].at === 'grip') {                         // rigid in the right hand; grip axis = local z, up the staff = +z
      const h = J.handR, q = qz(-F.aA), base = add(h, qr(q, [-0.0, -0.034, 0])), K = (s, c, o) => put(at(s, base), c, B.prop, Object.assign({ cell: 0.0098 }, o));
      if (pr === 'staff') {
        K(tube([[0, 0, -0.27, 0.011], [0.004, 0, -0.1, 0.0125], [-0.004, 0, 0.1, 0.0125], [0.004, 0, 0.3, 0.014], [0, 0.0, 0.36, 0.015], [0, 0.035, 0.4, 0.015], [0, 0.075, 0.39, 0.0135], [0, 0.085, 0.355, 0.011]]), 0x7a4b2c, { g: 0.2, grain: 0.9 });
        K(uni(0, at(rev([[0.008, 0.045], [0.026, 0.028]], 0.0055), [0, 0.085, 0.27], qx(PI / 2)), at(rev([[0.002, -0.034], [0.024, -0.034]], 0.0065), [0, 0.085, 0.27], qx(PI / 2)), ...[0, 1, 2, 3].map(i => tube([[0.022 * sin(i * PI / 2 + 0.7), 0.085 + 0.022 * cos(i * PI / 2 + 0.7), 0.238, 0.0036], [0.022 * sin(i * PI / 2 + 0.7), 0.085 + 0.022 * cos(i * PI / 2 + 0.7), 0.298, 0.0036]])), at(tor(0.012, 0.0036), [0, 0.085, 0.328], qx(0))), 0x4a4038, { cell: 0.0062, g: 0.5 });
        K(at(ell(0.017, 0.017, 0.023), [0, 0.085, 0.264]), 0xffc860, { cell: 0.0078, glow: 1, g: 0, grain: 0 });
      }
      if (pr === 'crystal') { K(uni(0, at(box(0.02, 0.02, 0.036, 0.002), [0, 0, 0.035], qz(PI / 4)), at(box(0.013, 0.013, 0.058, 0.002), [0.0, 0, 0.038], qz(0.2))), 0xffe3cf, { cell: 0.0068, glow: 0.6, g: 1, grain: 0 }); }
    }
    if (pr && PROPS[pr].at !== 'grip') {                         // upright about its own pivot: x left, y up, z forward
      const pc = look.propC || [], big = { ship: 1.35, kite: 1.35, cactus: 1.3, sprout: 1.25, basket: 1.25, can: 1.2, lantern: 1.45, lamp: 1.4, sled: 1.15, icepick: 1.15, glass: 1.3 }[pr], K = (s, c, o) => put(at(s, PIV, null, big), c, B.prop, Object.assign({ cell: 0.0092 }, o)), [a, b2, c3] = pc, wood = a === undefined ? 0x7a4b2c : a;
      if (pr === 'lantern' || pr === 'lamp') { const [frame, light] = lampOf(pr === 'lamp' ? 1.15 : 1.1); K(frame, a, { cell: 0.0072, g: 0.55 }); K(light, b2, { cell: 0.0088, glow: 1, g: 0, grain: 0 }); }
      if (pr === 'cane') { const y = -(F.shY - 0.19 * (F.aU + F.aL) / 0.208) + 0.012; K(tube([[0, y, 0.02, 0.0115], [0.004, y * 0.5, 0.008, 0.0125], [0, -0.015, 0, 0.014], [0, 0.012, 0.004, 0.0165], [0, 0.016, 0.035, 0.0165], [0, 0.004, 0.056, 0.0125]]), wood, { grain: 0.8, g: 0.25 }); if (b2) K(at(ell(0.015, 0.014, 0.015), [0, y + 0.006, 0.02]), b2); }
      if (pr === 'pole' || pr === 'wand') {
        K(tube([[0, -0.38, 0, 0.0115], [0.006, -0.2, 0, 0.0135], [-0.005, 0, 0, 0.0145], [0.006, 0.18, 0, 0.0145], [0, 0.34, 0, 0.0155]]), wood, { grain: 0.9, g: 0.2 });
        if (pr === 'wand') { K(uni(0.004, ...[0, 1, 2].map(i => { const t = i * TAU / 3; return tube([[0, 0.32, 0, 0.015], [0.034 * sin(t), 0.36, 0.034 * cos(t), 0.0125], [0.03 * sin(t), 0.4, 0.03 * cos(t), 0.007]]); }), tube(Array.from({ length: 11 }, (_, i) => [0.013 * sin(i * 1.3), -0.02 + i * 0.034, 0.013 * cos(i * 1.3), 0.0085]))), wood, { grain: 0.9, g: 0.2 }); K(at(gem(0.036, 0.078), [0, 0.415, 0]), b2, { cell: 0.0082, glow: 0.65, g: 1, grain: 0 }); }
      }
      if (pr === 'kite') {
        const kx = 0.05, ky = 0.34, dia = (w, h, t) => ({ b: [-w, -h, -t, w, h, t], f: (x, y, z) => max((abs(x) / w + abs(y) / h - 1) * w * 0.78, abs(z) - t) }), P = s => at(s, [kx, ky, -0.02], qm(qz(-0.12), qx(-0.12)));
        K(tube([[0, -0.03, 0, 0.0062], [0.012, 0.1, 0, 0.0055], [kx - 0.012, ky - 0.13, -0.012, 0.0052]]), 0xf3ead8, { cell: 0.0068 }); K(P(dia(0.105, 0.128, 0.0085)), a, { cell: 0.0095, g: 0.3 }); K(P(uni(0, tube([[-0.098, 0, 0.006, 0.0055], [0.098, 0, 0.006, 0.0055]]), tube([[0, -0.12, 0.006, 0.0055], [0, 0.12, 0.006, 0.0055]]))), 0xfff4e2, { cell: 0.0068 });
        [[0.012, 0.08, 0xe8b43a], [0.02, 0.125, 0x4a9fb8], [0.028, 0.17, 0xd8433a]].forEach(v => K(at(uni(0, sym(at(ell(0.013, 0.0085, 0.006), [0.011, 0, 0], qz(0.35)))), [v[0], v[1], 0.002]), v[2], { cell: 0.0062 }));
      }
      if (pr === 'sled') {
        const P = s => at(s, [-0.045, -0.125, 0.02], qy(0.5)); K(P(uni(0, ...[-0.034, 0, 0.034].map(z => at(box(0.092, 0.0075, 0.0145, 0.004), [0, 0.012, z])))), wood, { cell: 0.0088, grain: 0.9 });
        K(P(uni(0.002, ...[-0.032, 0.032].map(z => uni(0.002, tube([[-0.09, -0.046, z, 0.0085], [0.07, -0.046, z, 0.0085], [0.1, -0.03, z, 0.0085], [0.108, 0.0, z, 0.008]]), ...[-0.05, 0.045].map(x => tube([[x, -0.046, z, 0.008], [x, 0.01, z, 0.008]])))))), b2 || 0x9a6236, { cell: 0.0085, grain: 0.8 }); K(tube([[0, 0.0, 0, 0.0062], [-0.03, -0.055, 0.03, 0.0062], [0.02, -0.112, 0.04, 0.0062]]), 0xe2cfa8, { cell: 0.0068 });
      }
      if (pr === 'can') TOOLS.water().forEach((p, i) => K(at(p.s, [0, 0.004, 0], qy(0.7), 0.92), pc[i], { cell: 0.0098, g: 0.75 }));
      if (pr === 'icepick') { const q = qz(-0.62); K(at(tube([[0, -0.13, 0, 0.0135], [0, 0.12, 0, 0.0125]]), [0, 0, 0], q), wood, { grain: 0.8 }); K(at(tube([[-0.085, 0.085, 0, 0.005], [-0.045, 0.122, 0, 0.0125], [0, 0.132, 0, 0.018], [0.045, 0.12, 0, 0.0125], [0.095, 0.07, 0, 0.005]]), [0, 0, 0], q), b2 || 0xc4ccd2, { g: 0.9, cell: 0.0085 }); }
      if (pr === 'ship') {
        const P = (s, v) => at(s, add([0.02, 0.062, 0.01], v || [0, 0, 0]), qy(0.25)); K(P(cut(uni(0.012, at(ell(0.092, 0.05, 0.04), [0, 0.008, 0]), at(box(0.085, 0.016, 0.033, 0.01), [0, -0.002, 0])), uni(0, half([0, 0.014, 0], [0, -1, 0]), at(box(0.07, 0.014, 0.024, 0.006), [0, 0.012, 0])), 0.004)), wood, { cell: 0.0092, grain: 0.8 }); K(P(uni(0.003, tube([[0, -0.01, 0, 0.0068], [0, 0.125, 0, 0.0062]]), tube([[-0.092, 0.014, 0, 0.0072], [0.092, 0.014, 0, 0.0072]]), at(box(0.018, 0.012, 0.022, 0.004), [-0.07, 0.024, 0]))), 0x5e3420, { cell: 0.0078 });
        K(P(uni(0.002, tube([[0.008, 0.028, 0.006, 0.006], [0.062, 0.028, 0.012, 0.006]]), { b: [0.004, 0.024, -0.006, 0.066, 0.116, 0.02], f: (x, y, z) => max(0.006 - x, 0.026 - y, x * 0.82 + (y - 0.02) * 0.56 - 0.056, abs(z - 0.006 - 0.012 * sin(x * 40)) - 0.0065) }, { b: [-0.05, 0.03, -0.006, -0.006, 0.096, 0.02], f: (x, y, z) => max(x + 0.008, 0.032 - y, -x * 0.82 + (y - 0.02) * 0.56 - 0.045, abs(z - 0.006) - 0.0065) })), b2 || 0xf3ead6, { cell: 0.0078, g: 0.1 });
      }
      if (pr === 'cactus' || pr === 'sprout') {
        K(uni(0.003, at(lathe([[-0.052, 0.036, 0.036], [0.018, 0.05, 0.05]], 0.008), [0, 0, 0]), at(ring(0.05, 0.05, 0.0115), [0, 0.022, 0])), a, { cell: 0.0105, g: 0.2 }); K(at(ell(0.046, 0.009, 0.046), [0, 0.022, 0]), 0x4a2f22);
        if (pr === 'cactus') { const rib = { b: [-0.05, 0.02, -0.05, 0.05, 0.14, 0.05], f: (x, y, z) => { const t = atan2(x, z), e = hypot(x / 0.047, (y - 0.068) / 0.068, z / 0.047); return (e - 1) * 0.042 - 0.0055 * cos(t * 8) * ss(0.15, 0.7, hypot(x, z) / 0.04); } }; K(rib, (x, y, z) => mix(dark(b2, 0.4), hex(b2), 0.5 + 0.5 * cos(atan2(x - PIV[0], z) * 8)), { cell: 0.0082, g: 0.35 }); const sp = []; for (let i = 0; i < 8; i++) for (let k = 0; k < 3; k++) { const t = i * TAU / 8, y = 0.045 + k * 0.03, R = 0.05 * sqrt(max(0, 1 - ((y - 0.068) / 0.068) ** 2)); sp.push(at(ell(0.005, 0.005, 0.005), [R * sin(t), y, R * cos(t)])); } K(uni(0, ...sp), 0xf4ecc4, { cell: 0.0056 }); }
        else { K(tube([[0, 0.02, 0, 0.0085], [0.002, 0.075, 0, 0.0075]]), 0x6fae3e); for (const t of [-1, 1]) K(at(tube([[0, 0, 0, 0.008], [0.03, 0.022, 0, 0.026], [0.072, 0.03, 0.004, 0.004]], 0.42), [0, 0.072, 0.004], t > 0 ? null : qy(PI)), b2, { cell: 0.0092, g: 0.35 }); }
      }
      if (pr === 'glass') { K(cut(at(lathe([[-0.045, 0.03, 0.03], [0.04, 0.036, 0.036]], 0.004), [0, 0.02, 0]), at(lathe([[-0.03, 0.022, 0.022], [0.06, 0.03, 0.03]], 0.004), [0, 0.022, 0]), 0.004), a, { cell: 0.0075, g: 1, grain: 0 }); K(uni(0.012, at(ell(0.05, 0.03, 0.03), [0.04, 0.012, 0.012]), at(ell(0.026, 0.05, 0.02), [0.062, -0.035, 0.016]), at(ell(0.02, 0.04, 0.016), [0.034, -0.045, 0.024])), b2, { cell: 0.0088, g: 0.05, grain: 0.9 }); }   // a glass and the cloth that polishes it
      if (pr === 'slate') { const q = qx(-0.5); K(at(box(0.082, 0.058, 0.0095, 0.008), [0, 0.022, 0], q), a, { cell: 0.0095, g: 0.3 }); K(at(box(0.07, 0.045, 0.006, 0.003), [0, 0.022, 0], q), b2, { cell: 0.0095, g: 0.6 }); K(at(uni(0.002, box(0.084, 0.0085, 0.013, 0.004), at(box(0.024, 0.0125, 0.0155, 0.004), [-0.03, 0, 0])), [0, 0.074, -0.03], q), c3, { cell: 0.0082, g: 0.8 }); }
      if (pr === 'helm') { K(cut(ell(0.096, 0.094, 0.096), at(box(0.07, 0.045, 0.08, 0.035), [0, 0.0, 0.09]), 0.01), a, { cell: 0.0115, g: 0.75, grain: 0.08 }); K(uni(0, ell(0.088, 0.085, 0.09)), c3, { cell: 0.0125, g: 1, grain: 0 }); K(tube(Array.from({ length: 21 }, (_, i) => { const t = i * TAU / 20, X = 0.074 * Math.sign(sin(t)) * Math.pow(abs(sin(t)), 0.6), Y = 0.05 * Math.sign(cos(t)) * Math.pow(abs(cos(t)), 0.6); return [X, Y, sqrt(max(0, 0.0098 - X * X - Y * Y)), 0.0095]; })), b2, { cell: 0.0085, g: 0.5 }); K(sym(at(ell(0.013, 0.027, 0.027), [0.094, 0, 0])), b2, { cell: 0.0095 }); }
      if (pr === 'basket') { K(cut(at(lathe([[-0.05, 0.034, 0.034], [-0.02, 0.058, 0.058], [0.018, 0.068, 0.068]], 0.012), [0, 0, 0]), at(ell(0.056, 0.03, 0.056), [0, 0.022, 0]), 0.006), (x, y, z) => mix(dark(a, 0.35), hex(a), 0.5 + 0.5 * sin(y * 260) * cos(atan2(x - PIV[0], z) * 11)), { cell: 0.0088, grain: 0.9, g: 0.1 }); K(at(ring(0.067, 0.067, 0.0105), [0, 0.018, 0]), a, { cell: 0.0088, grain: 0.9 }); [[-0.03, 0.02, 0xd8263c], [0.026, 0.028, 0xd8263c], [0.0, -0.026, 0xffd658], [0.034, -0.016, 0x4f8a4a], [-0.03, -0.024, 0xd8263c], [0.0, 0.012, 0xffe07a]].forEach((v, i) => K(at(ell(0.021, 0.02, 0.021), [v[0], 0.03 + (i === 5 ? 0.016 : 0), v[1]]), v[2], { cell: 0.0085, g: 0.6, glow: v[2] > 0xffd000 ? 0.7 : 0 })); }
    }
    return parts;
  }

  // A lantern that hangs from the fist by its ring: [its frame, its light].
  const lampOf = k => [uni(0.002, at(tor(0.024, 0.0052), [0, -0.012, 0]), at(lathe([[-0.012, 0.04, 0.04], [0.012, 0.022, 0.022], [0.026, 0.01, 0.01]], 0.006), [0, -0.054, 0]), at(lathe([[-0.012, 0.04, 0.04], [0.008, 0.034, 0.034]], 0.006), [0, -0.142, 0]), ...[0, 1, 2, 3].map(i => { const t = i * PI / 2 + PI / 4; return tube([[0.034 * sin(t), -0.064, 0.034 * cos(t), 0.0048], [0.034 * sin(t), -0.142, 0.034 * cos(t), 0.0048]]); })), at(ell(0.0285, 0.041, 0.0285), [0, -0.102, 0])].map(s => at(s, [0, -0.02, 0], null, k));

  // ── tools: held in the right hand, handle along +z, working edge toward +y ──
  const WOOD = 0xb07a45, STEEL = 0xaab3b8;
  const SEAT = 0.17;   // how high a stool is
  const TOOLS = {
    hoe: () => [{ s: tube([[0, 0, -0.17, 0.0115], [0, 0, 0.36, 0.0115]]), c: WOOD, grain: 0.8 }, { s: uni(0.008, tube([[0, 0, 0.345, 0.0165], [0, 0.035, 0.37, 0.011]]), at(box(0.052, 0.045, 0.0075, 0.005), [0, 0.072, 0.362], qx(0.32))), c: STEEL, g: 0.8, cell: 0.0085 }],
    chop: () => [{ s: tube([[0, 0, -0.15, 0.013], [0, 0, 0.1, 0.0115], [0, 0, 0.32, 0.013]]), c: WOOD, grain: 0.8 }, { s: uni(0.012, at(box(0.0165, 0.034, 0.03, 0.007), [0, 0.012, 0.285]), at(tube([[0, 0.02, 0, 0.026], [0, 0.075, 0, 0.05]], 1), [0, 0, 0.285], null)), c: STEEL, g: 0.8, cell: 0.0095, wedge: 1 }],
    mine: () => [{ s: tube([[0, 0, -0.16, 0.0125], [0, 0, 0.34, 0.0125]]), c: WOOD, grain: 0.8 }, { s: uni(0.006, at(box(0.018, 0.024, 0.022, 0.006), [0, 0, 0.325]), tube([[0, -0.17, 0.27, 0.0045], [0, -0.09, 0.318, 0.0145], [0, 0, 0.332, 0.0185], [0, 0.09, 0.318, 0.0145], [0, 0.17, 0.27, 0.0045]])), c: 0x8d989f, g: 0.85, cell: 0.0088 }],
    water: () => { const teal = 0x3f8f97, y = -0.105; return [{ s: uni(0.008, at(lathe([[-0.055, 0.056, 0.062], [0.0, 0.058, 0.064], [0.045, 0.05, 0.055]], 0.012), [0, y, 0]), tube([[0, y - 0.03, 0.05, 0.016], [0, y + 0.035, 0.145, 0.0105]]), at(ell(0.03, 0.03, 0.012), [0, y + 0.045, 0.158], qx(-0.95))), c: teal, g: 0.75, cell: 0.0105 }, { s: uni(0.004, tube([[0, y + 0.04, -0.045, 0.0085], [0, -0.012, -0.045, 0.0095], [0, 0.002, -0.012, 0.0105], [0, -0.004, 0.028, 0.0095], [0, y + 0.045, 0.04, 0.0085]]), at(ring(0.05, 0.055, 0.0075), [0, y + 0.046, 0])), c: 0xc79a4b, g: 0.85, cell: 0.0082 }]; },
    pick: () => [{ s: at(uni(0.006, tube([[0, 0.03, 0, 0.026], [0, -0.05, 0, 0.006]]), at(ell(0.028, 0.02, 0.028), [0, 0.03, 0])), [0, -0.018, 0]), c: 0xf0812c, g: 0.4, cell: 0.0082 }, { s: at(uni(0.004, tube([[0, 0.04, 0, 0.008], [0, 0.1, 0.006, 0.012]]), tube([[0, 0.04, 0, 0.007], [0.035, 0.085, 0, 0.011]]), tube([[0, 0.04, 0, 0.007], [-0.034, 0.088, 0, 0.011]])), [0, -0.018, 0]), c: 0x5fa53a, g: 0.2, cell: 0.0078 }],
    carry: () => { const w = 0xa8713e, P = [{ s: uni(0, box(0.098, 0.06, 0.068, 0.006)), c: 0x8a5a30, cell: 0.0125, grain: 0.8 }]; for (const y of [-0.04, 0, 0.04]) P.push({ s: box(0.103, 0.0165, 0.073, 0.005), c: w, cell: 0.0095, grain: 0.9, y }); P.push({ s: uni(0, ...[[-1, -1], [-1, 1], [1, -1], [1, 1]].map(k => at(box(0.0125, 0.064, 0.0125, 0.004), [k[0] * 0.094, 0, k[1] * 0.065]))), c: 0x7c4e29, cell: 0.0088, grain: 0.8 }); [[-0.055, 0.02, 0xe0503a], [0.0, -0.018, 0xf0812c], [0.052, 0.022, 0xe0503a], [-0.03, -0.03, 0xf2c14a], [0.045, -0.03, 0x74a843], [-0.002, 0.034, 0x74a843]].forEach(v => P.push({ s: at(ell(0.031, 0.029, 0.031), [v[0], 0.064, v[1]]), c: v[2], g: 0.55, cell: 0.0098 })); return P; },
    lantern: () => { const [frame, light] = lampOf(1.6); return [{ s: frame, c: 0x5a4632, g: 0.55, cell: 0.0088 }, { s: light, c: 0xffc860, glow: 1, g: 0, cell: 0.0098 }]; },
    stool: () => [{ s: at(lathe([[-0.018, 0.1, 0.1], [0.018, 0.1, 0.1]], 0.01), [0, SEAT - 0.02, 0]), c: WOOD, grain: 0.8 }, { s: uni(0.003, ...[0, 1, 2].map(i => { const a = i / 3 * TAU + 0.5; return tube([[0.05 * sin(a), SEAT - 0.03, 0.05 * cos(a), 0.015], [0.085 * sin(a), 0.004, 0.085 * cos(a), 0.012]]); })), c: 0x7c4e29, grain: 0.8 }],
  };
  const toolParts = n => TOOLS[n]().map(p => Object.assign({ cell: 0.0098 }, p, p.y ? { s: at(p.s, [0, p.y, 0]) } : 0, p.wedge ? { s: and(p.s, { b: [-9, -9, -9, 9, 9, 9], f: (x, y) => abs(x) - 0.017 * (1 - clamp((y - 0.02) / 0.11, 0, 0.88)) }, 0.004) } : 0, { b: 0 }));
  const TIP = { hoe: [0, 0.11, 0.36], chop: [0, 0.12, 0.285], mine: [0, 0.17, 0.27], water: [0, -0.055, 0.17], pick: [0, 0, 0], carry: [0, 0, 0], lantern: [0, -0.18, 0] };

  // ── poses ───────────────────────────────────────────────────────────────
  // One flat vector, so any two poses blend by lerp. Hands are fist targets in the
  // chest frame, measured from the middle of the shoulders; the IK does the rest.
  const N = 48, HIP = 0, HR = 3, SP = 6, CH = 9, GZ = 12, AR = 15, PR = 18, GR = 21, AL = 24, PL = 27, GL = 30, TP = 33, TD = 36, TW = 39, MOUTH = 42, TS = 43, BROW = 44, LON = 45, LOFF = 46;
  const set = (p, i, a, b, c) => { p[i] = a; p[i + 1] = b; p[i + 2] = c; };
  // keys: [t, v, ease]; ease 'i' accelerates into the key (a strike), 'o' settles into it
  function key(t, K) { let i = 0; while (i < K.length - 2 && t > K[i + 1][0]) i++; const a = K[i], b = K[i + 1]; let u = clamp((t - a[0]) / (b[0] - a[0]), 0, 1); u = b[2] === 'i' ? u * u * u : b[2] === 'o' ? 1 - (1 - u) * (1 - u) * (1 - u) : u * u * (3 - 2 * u); return typeof a[1] === 'number' ? lerp(a[1], b[1], u) : a[1].map((v, k) => lerp(v, b[1][k], u)); }
  const CLIPS = {
    // Overhead dig, then a drag back through the soil.
    hoe: { T: 1.3, hit: 0.46, stance: [0.012, 0.045, 0.006, -0.05], pose(p, t) {
      const K = k => key(t, k);
      const r = K([[0, [-0.07, -0.1, 0.17]], [0.3, [-0.085, 0.115, 0.13], 'o'], [0.36, [-0.085, 0.12, 0.125]], [0.46, [-0.03, -0.085, 0.215], 'i'], [0.54, [-0.03, -0.095, 0.21]], [0.78, [-0.06, -0.13, 0.12]], [1, [-0.07, -0.1, 0.17]]]);
      const d = K([[0, [0.05, -0.25, 0.95]], [0.3, [-0.38, 0.86, -0.28], 'o'], [0.36, [-0.38, 0.86, -0.32]], [0.46, [0.05, -0.5, 0.86], 'i'], [0.54, [0.05, -0.52, 0.85]], [0.78, [0.05, -0.55, 0.83]], [1, [0.05, -0.25, 0.95]]]);
      const c = K([[0, 0.12], [0.3, -0.2, 'o'], [0.36, -0.24], [0.46, 0.5, 'i'], [0.54, 0.54], [0.78, 0.4], [1, 0.12]]), tw = K([[0, -0.05], [0.33, -0.35, 'o'], [0.46, 0.12, 'i'], [0.78, -0.12], [1, -0.05]]);
      set(p, HIP, 0, K([[0, -0.02], [0.33, 0.004], [0.46, -0.05, 'i'], [0.54, -0.055], [0.78, -0.035], [1, -0.02]]), K([[0, 0], [0.33, -0.02], [0.46, 0.015, 'i'], [0.78, -0.03], [1, 0]]));
      set(p, HR, c * 0.35, tw * 0.3, 0); set(p, SP, c * 0.35, tw * 0.3, 0); set(p, CH, c * 0.4, tw * 0.5, 0);
      set(p, GZ, K([[0, 0.22], [0.33, 0.02], [0.46, 0.34, 'i'], [0.8, 0.3], [1, 0.22]]), 0, tw * -0.1);
      set(p, AR, ...r); set(p, TD, ...d); set(p, TW, 1, 0, 0); p[LON] = 1; p[LOFF] = 0.125; p[TS] = 1; p[BROW] = K([[0, 0], [0.33, 0.5], [0.46, -1, 'i'], [1, 0]]);
    } },
    // Flat woodcutter's swing from the right, a stop in the trunk, a wrench free.
    chop: { T: 1.15, hit: 0.45, stance: [0.018, 0.035, 0.018, -0.03], pose(p, t) {
      const K = k => key(t, k);
      const r = K([[0, [-0.04, -0.06, 0.18]], [0.3, [-0.15, 0.055, 0.075], 'o'], [0.35, [-0.155, 0.06, 0.07]], [0.45, [0.02, -0.045, 0.21], 'i'], [0.58, [0.018, -0.045, 0.208]], [0.68, [0.0, -0.05, 0.18], 'o'], [1, [-0.04, -0.06, 0.18]]]);
      const d = K([[0, [-0.35, 0.25, 0.9]], [0.3, [-0.72, 0.62, -0.3], 'o'], [0.35, [-0.72, 0.6, -0.36]], [0.45, [0.12, -0.03, 0.99], 'i'], [0.58, [0.1, -0.03, 0.99]], [0.68, [-0.1, 0.02, 0.99], 'o'], [1, [-0.35, 0.25, 0.9]]]);
      const y = K([[0, -0.2], [0.33, -0.95, 'o'], [0.45, 0.42, 'i'], [0.5, 0.36, 'o'], [0.58, 0.38], [0.68, 0.2, 'o'], [1, -0.2]]), jolt = t > 0.45 && t < 0.62 ? sin((t - 0.45) * 90) * exp(-(t - 0.45) * 26) * 0.05 : 0;
      set(p, HIP, K([[0, 0], [0.33, -0.022], [0.45, 0.02, 'i'], [1, 0]]), K([[0, -0.015], [0.33, -0.012], [0.45, -0.042, 'i'], [0.7, -0.03], [1, -0.015]]), 0);
      set(p, HR, 0.06, y * 0.35, 0); set(p, SP, 0.05, y * 0.25, jolt); set(p, CH, 0.07, y * 0.45, jolt); set(p, GZ, 0.1, K([[0, 0.0], [0.33, 0.12], [0.45, 0.1, 'i'], [1, 0]]), jolt * 1.5);
      set(p, AR, ...r); set(p, TD, ...d); const w = K([[0, [-0.2, 1, 0]], [0.33, [0.1, 0.8, 0.5]], [0.45, [0, 1, 0], 'i'], [1, [-0.2, 1, 0]]]); set(p, TW, ...w); p[LON] = 1; p[LOFF] = 0.115; p[TS] = 1; p[BROW] = K([[0, 0], [0.33, 0.4], [0.45, -1, 'i'], [1, 0]]);
    } },
    // The big one: up on the toes, all the way down, a bounce off the rock.
    mine: { T: 1.2, hit: 0.47, stance: [0.016, 0.04, 0.012, -0.045], pose(p, t) {
      const K = k => key(t, k);
      const r = K([[0, [-0.065, -0.08, 0.18]], [0.33, [-0.085, 0.135, 0.11], 'o'], [0.38, [-0.085, 0.14, 0.1]], [0.47, [-0.02, -0.06, 0.225], 'i'], [0.56, [-0.025, -0.025, 0.22], 'o'], [0.68, [-0.03, -0.065, 0.215]], [1, [-0.065, -0.08, 0.18]]]);
      const d = K([[0, [-0.05, 0.1, 1]], [0.33, [-0.42, 0.75, -0.5], 'o'], [0.38, [-0.42, 0.7, -0.58]], [0.47, [0.03, -0.28, 0.96], 'i'], [0.56, [0.0, -0.02, 1], 'o'], [0.68, [0.02, -0.24, 0.97]], [1, [-0.05, 0.1, 1]]]);
      const c = K([[0, 0.1], [0.33, -0.3, 'o'], [0.38, -0.33], [0.47, 0.52, 'i'], [0.56, 0.42, 'o'], [0.68, 0.46], [1, 0.1]]), tw = K([[0, -0.05], [0.35, -0.3, 'o'], [0.47, 0.1, 'i'], [1, -0.05]]);
      set(p, HIP, 0, K([[0, -0.02], [0.35, 0.012, 'o'], [0.47, -0.065, 'i'], [0.56, -0.05, 'o'], [0.68, -0.055], [1, -0.02]]), K([[0, 0], [0.35, -0.025], [0.47, 0.02, 'i'], [1, 0]]));
      set(p, HR, c * 0.35, tw * 0.3, 0); set(p, SP, c * 0.35, tw * 0.3, 0); set(p, CH, c * 0.4, tw * 0.5, 0); set(p, GZ, K([[0, 0.16], [0.35, 0.0], [0.47, 0.3, 'i'], [1, 0.16]]), 0, 0);
      set(p, AR, ...r); set(p, TD, ...d); set(p, TW, 1, 0, 0); p[LON] = 1; p[LOFF] = 0.12; p[TS] = 1; p[BROW] = K([[0, 0], [0.35, 0.6], [0.47, -1.2, 'i'], [1, 0]]);
    } },
    // Tip the can, sweep it over the bed, ease it back.
    water: { T: 2.4, hit: -1, stance: [0.01, 0.015, 0.01, -0.015], pose(p, t) {
      const on = ss(0.02, 0.2, t) * (1 - ss(0.84, 0.98, t)), s = sin(clamp((t - 0.16) / 0.7, 0, 1) * TAU) * on, bob = 0.012 * sin(t * TAU * 3) * on;
      set(p, HIP, -s * 0.012, -0.012 - 0.014 * on, 0); set(p, HR, 0.05 + 0.05 * on, s * 0.12, -s * 0.03); set(p, SP, 0.05 * on, s * 0.12, 0); set(p, CH, 0.06 + 0.08 * on, s * 0.16, 0.04 * on); set(p, GZ, 0.22 + 0.08 * on, s * 0.22, 0.06 * on + s * 0.04);
      set(p, AR, -0.05 + s * 0.02, -0.075 + 0.05 * on + bob, 0.185); set(p, TD, 0.12 + s * 0.12, -0.05 - 0.75 * on, 0.95); set(p, TW, -1, 0, 0); set(p, PR, -1, -0.1, -0.5);
      set(p, AL, 0.036 + s * 0.02, -0.17 + 0.035 * on + bob, 0.185); set(p, GL, -0.35, 0.8, 0.5); set(p, PL, 1, -0.5, -0.3); p[TS] = 1; p[BROW] = 0.3 * on;
    } },
    // Down, a tug, up with a small bounce, a look at it, into the bag.
    pick: { T: 1.9, hit: 0.36, stance: [0.012, 0.045, 0.01, -0.045], pose(p, t) {
      const K = k => key(t, k), dn = K([[0, 0], [0.22, 1], [0.34, 1.03], [0.5, 0, 'o'], [1, 0]]), tug = t > 0.24 && t < 0.36 ? sin((t - 0.24) / 0.12 * TAU * 1.5) : 0, show = K([[0, 0], [0.36, 0], [0.52, 1, 'o'], [0.78, 1], [0.94, 0], [1, 0]]);
      set(p, HIP, 0, -0.125 * dn + 0.008 * show, -0.05 * dn); set(p, HR, 0.5 * dn, -0.1 * dn, 0); set(p, SP, 0.3 * dn - 0.04 * show, -0.08 * dn, 0); set(p, CH, 0.34 * dn - 0.05 * show, -0.12 * dn + 0.1 * show, tug * 0.02); set(p, GZ, 0.5 * dn + 0.02 * show, -0.1 * show, 0.1 * show + tug * 0.03);
      const r = K([[0, [-0.17, -0.2, 0.04]], [0.22, [-0.045, -0.13, 0.205]], [0.34, [-0.045, -0.135, 0.205]], [0.52, [-0.095, 0.015, 0.2], 'o'], [0.78, [-0.09, 0.02, 0.2]], [0.92, [0.02, -0.17, 0.13]], [1, [-0.17, -0.2, 0.04]]]);
      set(p, AR, r[0], r[1] + tug * 0.012, r[2]); set(p, GR, 0.5 * (dn + show), 0.1, 1); set(p, PR, -1, -0.5, -0.5); set(p, TD, 0, 0, 1); set(p, TW, -1, 0, 0);
      const l = K([[0, [0.17, -0.2, 0.04]], [0.22, [0.12, -0.16, 0.12]], [0.34, [0.12, -0.16, 0.12]], [0.52, [0.165, -0.19, 0.04]], [1, [0.17, -0.2, 0.04]]]); set(p, AL, ...l);
      p[TS] = t > 0.35 && t < 0.92 ? min(1, (t - 0.35) * 14, (0.92 - t) * 14) : 0; p[BROW] = show; p[MOUTH] = 0.55 * show * (1 - ss(0.66, 0.8, t));
    } },
    // Upper body only: the legs keep walking underneath.
    carry: { T: 2.6, hit: -1, upper: 1, pose(p, t, w) {
      const b = 0.006 * sin(t * TAU); set(p, SP, -0.05, 0, 0); set(p, CH, -0.07, w * 0.04, w * 0.02); set(p, GZ, 0.02, 0, 0);
      set(p, TP, 0, -0.095 + b, 0.2); set(p, TD, 0, 0.02, 1); set(p, TW, -1, 0, 0); set(p, AR, -0.108, -0.125 + b, 0.185); set(p, AL, 0.108, -0.125 + b, 0.185); set(p, GR, 0.2, 0.25, 1); set(p, GL, -0.2, 0.25, 1); set(p, PR, -1, -0.5, -0.6); set(p, PL, 1, -0.5, -0.6); p[TS] = 1;
    } },
    // Seated: hands in the lap, a look about now and then; the hips and the legs are solve()'s, by how high the seat is.
    sit: { T: 9, hit: -1, pose(p, t) {
      const K = k => key(t, k), up = K([[0, 0], [0.42, 0], [0.52, 1], [0.7, 1], [0.8, 0], [1, 0]]), br = sin(t * TAU * 3) * 0.004;
      set(p, HR, -0.05, 0, 0); set(p, SP, 0.03 - 0.05 * up, 0, 0); set(p, CH, 0.05 - 0.07 * up, 0, 0.02 * sin(t * TAU)); p[GZ] += 0.05 - 0.2 * up;
      set(p, AR, -0.075, -0.2 + br, 0.12); set(p, AL, 0.075, -0.2 + br, 0.12); set(p, GR, 0.35, -0.2, 1); set(p, GL, -0.35, -0.2, 1); set(p, PR, -1, -0.3, -0.4); set(p, PL, 1, -0.3, -0.4);
    } },
    // The right arm holds the light out, whatever the rest does.
    lantern: { T: 2.8, hit: -1, upper: 1, pose(p, t) { set(p, AR, -0.15, -0.075 + 0.005 * sin(t * TAU), 0.16); set(p, GR, 0, 0.12, 1); set(p, PR, -0.8, -0.5, -0.6); p[TS] = 1; } },
    // Two phrases with different hands, then a nod to hand the turn over.
    talk: { T: 4.2, hit: -1, pose(p, t) {
      const K = k => key(t, k), a = K([[0, 0], [0.09, 1, 'o'], [0.34, 0.9], [0.44, 0], [1, 0]]), b = K([[0, 0], [0.4, 0], [0.5, 1, 'o'], [0.72, 0.9], [0.84, 0], [1, 0]]), beat = sin(t * TAU * 7), spk = (a + b) > 0.25 ? 1 : 0, nod = t > 0.84 ? sin((t - 0.84) / 0.16 * TAU * 1.5) * 0.12 : 0;
      set(p, HIP, 0.012 * (a - b), -0.004, 0); set(p, HR, 0, 0.08 * (b - a), 0.03 * (a - b)); set(p, SP, 0, 0.05 * (b - a), 0); set(p, CH, 0.02 + 0.02 * beat * spk, 0.1 * (b - a), 0); set(p, GZ, 0.02 + nod + 0.035 * beat * spk, 0.12 * (b - a), 0.09 * (a - b));
      set(p, AR, lerp(-0.17, -0.13, a), lerp(-0.2, -0.045 + 0.022 * beat, a), lerp(0.05, 0.19, a)); set(p, AL, lerp(0.17, 0.135, max(b, a * 0.35)), lerp(-0.2, -0.055 + 0.022 * beat, max(b, a * 0.35)), lerp(0.05, 0.185, max(b, a * 0.35)));
      set(p, GR, -0.75 * a, 0.35 * a, 1); set(p, GL, 0.75 * b, 0.35 * b, 1); set(p, PR, -1, -0.8, -0.5); set(p, PL, 1, -0.8, -0.5);
      p[MOUTH] = spk * (0.35 + 0.65 * abs(sin(t * 47) * cos(t * 29))); p[BROW] = 0.7 * a + 0.5 * b;
    } },
  };

  const LOCO = [[0, 0.24, 0.66], [0.5, 0.42, 0.62], [0.95, 0.6, 0.545], [1.5, 0.79, 0.41], [2.2, 1.02, 0.32], [3.1, 1.22, 0.27]];   // speed, ground per cycle, share of it on the ground
  const loco = v => { let i = 0; while (i < LOCO.length - 2 && v > LOCO[i + 1][0]) i++; const a = LOCO[i], b = LOCO[i + 1], t = clamp((v - a[0]) / (b[0] - a[0]), 0, 1); return [lerp(a[1], b[1], t), lerp(a[2], b[2], t)]; };
  const wrap = a => { a = (a + PI) % TAU; return a < 0 ? a + PI : a - PI; };
  // Damped springs for whatever hangs off a body: stiffness, damping, drag from speed, kick from bounce, swing from turning.
  const SPRINGS = [['tail1', 60, 7, 0.34, 0.9, 0.1], ['tail2', 46, 5.5, 0.3, 1.2, 0.16], ['bib', 120, 9, 0.1, 0.9, 0.05], ['bag', 90, 7, 0.1, 0.8, 0.05], ['hair', 150, 10, 0.05, 0.6, 0.05], ['cape', 55, 8, 0.17, 0.55, 0.06]];

  class Char {
    constructor(look, o) {
      this.look = look; this.detail = o && o.detail || 0.7; this.F = frameOf(look); this.height = (o && o.height || 68) * (look.h || 1); this.unit = this.height / VIS; this.view = o && o.view ? seen(o.view, 1, 0) : OWN;
      this.time = 0; this.heading = PI / 2; this.psi = 0; this.speed = 0; this.v = 0; this.action = null; this.acts = {}; this.kept = {}; this.seatY = SEAT; this.stool = false; this.onHit = null;
      this.p = 0; this.gx = this.gz = 0; this.moving = false; this.seed = (o && o.seed) || 1; this.nextBlink = 1.2; this.blink = 0; this.look2 = [0, 0, 0]; this.nextLook = 2; this.fwdY = 0;
      this.feet = [1, -1].map(s => ({ s, x: s * (this.F.hipX + 0.006), z: 0, yaw: 0, planted: true, u: 0, s0: 0, fx: 0, fz: 0, lift: 0, pitch: 0, rx: 0, rz: 0, h: 0 }));
      this.m = new Float32Array(BONES.length * 16); this.bs = BONES.map(() => 1); this.tool = null; this.toolM = new Float32Array(16); this.toolS = 0;
      this.spr = SPRINGS.map(() => [0, 0, 0, 0]); this.lastBob = 0; this.vb = 0; this.lastPsi = 0; this.frame = -1; this.rnd = () => (this.seed = (this.seed * 16807) % 2147483647) / 2147483647;
      this.setHeading(PI / 2, true); this.advance(0);
    }
    // Screen angle (y down). The body turns there smoothly unless now is set.
    setHeading(a, now) { this.heading = a; const x = cos(a), z = sin(a) / this.view.depth; this.goal = atan2(x, z); if (now) { this.psi = this.lastPsi = this.goal; for (const f of this.feet) { this.neutral(f); f.x = this.gx + f.nx; f.z = this.gz + f.nz; f.yaw = this.psi; } } }
    setSpeed(v) { this.speed = v; }
    setAction(n) { if (n === 'idle' || n === 'walk' || n === 'run') n = null; if (n === this.action) return; this.action = n && CLIPS[n] ? n : null; if (this.action) { const a = this.acts[n]; if (!a || a.w < 0.05) this.acts[n] = { w: a ? a.w : 0, t: 0 }; } }
    // What goes on under whatever they do: seated at px above the ground (0: on a stool of their own; null: they stand), a lantern in the hand.
    setSeat(px) { if (px != null) { this.seatY = px ? px / this.unit : SEAT; this.stool = !px; } this.keepUp('sit', px != null); }
    setLantern(on) { this.keepUp('lantern', on); }
    keepUp(n, on) { this.kept[n] = on; if (on && !this.acts[n]) this.acts = { [n]: { w: 0, t: 0 }, ...this.acts }; }   // first in the list: the others are laid over it
    // Where a foot rests when the body stands still.
    neutral(f) { const c = this.action && CLIPS[this.action].stance, k = this.F.foot, sx = f.s * (this.F.hipX + 0.004) + (c ? f.s * (f.s > 0 ? c[0] : c[2]) : 0), sz = c ? (f.s > 0 ? c[1] : c[3]) * k : -0.006 * f.s, a = this.psi; f.nx = sx * cos(a) + sz * sin(a); f.nz = -sx * sin(a) + sz * cos(a); f.nyaw = a + f.s * (c ? 0.22 : 0.16); }
    advance(dt, dx, dy) {
      dt = min(dt, 0.1); this.time += dt; const F = this.F, U = this.unit;
      if (dx === undefined) { dx = cos(this.heading) * this.speed * dt; dy = sin(this.heading) * this.speed * dt; }
      const mx = dx / U, mz = dy / U / this.view.depth, dist = hypot(mx, mz); this.gx += mx; this.gz += mz;
      if (dt > 0) this.v += (dist / dt - this.v) * (1 - exp(-dt * 16));
      const dpsi = wrap(this.goal - this.psi); this.psi = wrap(this.psi + dpsi * (1 - exp(-dt * 13))); const turn = dt > 0 ? wrap(this.psi - this.lastPsi) / dt : 0; this.lastPsi = this.psi; this.turn = lerp(this.turn || 0, clamp(turn, -9, 9), 1 - exp(-dt * 14));
      // actions
      for (const n in this.acts) { const a = this.acts[n], on = n === this.action || !!this.kept[n]; a.w = clamp(a.w + (on ? dt / 0.16 : -dt / 0.2), 0, 1); const T = CLIPS[n].T, h = CLIPS[n].hit, t0 = a.t; a.t = (a.t + dt / T) % 1; if (on && h > 0 && this.onHit && t0 < h && a.t >= h) this.onHit(n, this); if (a.w === 0 && !on) delete this.acts[n]; }
      this.stepFeet(dt, dist); this.solve(dt);
    }
    stepFeet(dt, dist) {
      const v = this.v, was = this.moving; this.moving = dist > 0 && v > 0.06; const F = this.F, ls = (F.L1 + F.L2) / 0.267, [D0, duty] = loco(v / sqrt(ls)), D = D0 * ls, run = this.run = ss(1.15, 1.75, v / sqrt(ls)), L = duty * D, fx = sin(this.psi), fz = cos(this.psi);
      this.duty = duty;
      if (this.moving) {
        if (!was) { const a = this.feet.map(f => (f.x - this.gx) * fx + (f.z - this.gz) * fz), back = a[0] < a[1] - 0.004 ? 0 : a[1] < a[0] - 0.004 ? 1 : this.p < 0.5 ? 0 : 1; this.p = (duty + (back ? 0.5 : 0)) % 1; }
        this.p = (this.p + dist / D) % 1;
      }
      for (const f of this.feet) {
        this.neutral(f); const side = f.s * F.hipX * lerp(0.82, 0.55, run), rt = [fz, -fx];           // rt: character's left on the ground
        if (this.moving) {
          const q = (this.p + (f.s > 0 ? 0 : 0.5)) % 1, st = q < duty, land = L * lerp(0.48, 0.45, run);
          if (f.settle) { f.settle = false; f.s0 = st ? 0 : (q - duty) / (1 - duty); f.fx = f.rx; f.fz = f.rz; f.h0 = f.h; f.p0 = f.pitch; f.y0 = f.yaw; }
          if (st) {
            // a planted foot the body has left behind (sharp turn, sudden start) hops back under it
            if (f.planted && hypot(f.x - this.gx, f.z - this.gz) > 0.225 * ls) { f.planted = false; f.hop = 0; f.fx = f.rx; f.fz = f.rz; f.p0 = f.pitch; f.y0 = f.yaw; }
            if (f.hop !== undefined) {
              f.hop = min(1, f.hop + dt / 0.1); const e = ss(0, 1, f.hop), at = land - q * D; f.rx = lerp(f.fx, fx * at + rt[0] * side, e); f.rz = lerp(f.fz, fz * at + rt[1] * side, e); f.h = sin(PI * f.hop) * 0.04; f.pitch = f.p0 * (1 - e); f.yaw = f.y0 + wrap(this.psi + f.s * 0.06 - f.y0) * e;
              if (f.hop === 1) { f.hop = undefined; f.planted = true; f.x = this.gx + f.rx; f.z = this.gz + f.rz; f.h = 0; }
              continue;
            }
            if (!f.planted && f.air) { f.planted = true; f.air = false; f.x = this.gx + fx * land + rt[0] * side - fx * q * D; f.z = this.gz + fz * land + rt[1] * side - fz * q * D; f.yaw = this.psi + f.s * 0.06; }
            else if (!f.planted) { f.planted = true; f.x = this.gx + f.rx; f.z = this.gz + f.rz; }
            f.rx = f.x - this.gx; f.rz = f.z - this.gz; f.h = 0; const u = q / duty; f.pitch = u < 0.16 ? lerp(-0.3 * (1 - run), 0, u / 0.16) : lerp(0, lerp(0.75, 0.95, run), Math.pow(ss(lerp(0.52, 0.42, run), 1.12, u), 1.15) * 1.35);
          } else {
            const s = (q - duty) / (1 - duty);
            if (f.planted || f.hop !== undefined) { f.hop = undefined; f.planted = false; f.air = true; f.s0 = s; f.fx = f.rx; f.fz = f.rz; f.h0 = f.h; f.p0 = f.pitch; f.y0 = f.yaw; }
            const t = clamp((s - f.s0) / (1 - f.s0 + 1e-6), 0, 1), e = t * t * (3 - 2 * t) * 0.72 + t * 0.28, sz = clamp(D / 0.62, 0.35, 1);
            f.rx = lerp(f.fx, fx * land + rt[0] * side, e); f.rz = lerp(f.fz, fz * land + rt[1] * side, e);
            f.h = f.h0 * (1 - t) + sin(PI * Math.pow(t, 0.75)) * lerp(0.036, 0.085, run) * sz; f.pitch = lerp(f.p0, -0.3 * (1 - run), ss(0.05, 0.95, t)) + run * 0.35 * sin(PI * t); f.yaw = f.y0 + wrap(this.psi + f.s * 0.06 - f.y0) * e;
          }
        } else {
          // Standing: a foot that is not where it belongs takes a small step there, one foot at a time.
          if (was || f.air || f.hop !== undefined) { f.air = false; f.hop = undefined; if (!f.planted || f.pitch !== 0) { f.settle = true; f.planted = false; f.t = 0; f.fx = f.rx; f.fz = f.rz; f.h0 = f.h; f.p0 = f.pitch; f.y0 = f.yaw; } }
          const o = this.feet[f.s > 0 ? 1 : 0];
          if (f.planted) { f.rx = f.x - this.gx; f.rz = f.z - this.gz; f.h = 0; f.pitch = 0; if (!o.settle && (hypot(f.rx - f.nx, f.rz - f.nz) > 0.022 || abs(wrap(f.yaw - f.nyaw)) > 0.4)) { f.settle = true; f.planted = false; f.t = 0; f.fx = f.rx; f.fz = f.rz; f.h0 = 0; f.p0 = 0; f.y0 = f.yaw; } }
          else if (f.settle) { f.t = min(1, f.t + dt / 0.17); const e = ss(0, 1, f.t); f.rx = lerp(f.fx, f.nx, e); f.rz = lerp(f.fz, f.nz, e); f.h = f.h0 * (1 - e) + sin(PI * f.t) * 0.028; f.pitch = f.p0 * (1 - e) + 0.25 * sin(PI * f.t); f.yaw = f.y0 + wrap(f.nyaw - f.y0) * e; if (f.t >= 1) { f.settle = false; f.planted = true; f.x = this.gx + f.nx; f.z = this.gz + f.nz; f.yaw = f.nyaw; f.pitch = 0; f.h = 0; } }
        }
      }
    }
    basePose(P) {
      const v = this.v, t = this.time, run = this.run, m = ss(0.05, 0.4, v), slim = this.look.build === 'slim', wad = slim ? 1 : 1.5, c = cos(this.p * TAU), c2 = cos(this.p * TAU - 0.35), s = sin(this.p * TAU), br = sin(t * 2.1 + this.height), sway = sin(t * 0.7 + this.height), amp = m * clamp(0.45 + v * 0.55, 0, 1);
      P.fill(0); const walkBob = cos(2 * TAU * (this.p - this.duty / 2)) * 0.009, runBob = -cos(2 * TAU * (this.p - this.duty / 2)) * 0.021;
      set(P, HIP, s * lerp(0.013, 0.005, run) * wad * amp + sway * 0.007 * (1 - m), lerp(-0.007 + br * 0.0015, lerp(-0.016 + walkBob, -0.03 + runBob, run), m), 0);
      const lean = m * lerp(0.05, 0.2, run), bank = clamp(this.turn * v * 0.028, -0.22, 0.22);
      set(P, HR, lean * 0.5, -c * lerp(0.13, 0.2, run) * amp, s * 0.045 * wad * amp - sway * 0.02 * (1 - m) - bank * 0.6); set(P, SP, lean * 0.3 + br * 0.008, c * 0.1 * amp, -s * 0.03 * wad * amp + sway * 0.014 * (1 - m)); set(P, CH, lean * 0.3 + br * 0.016, c * lerp(0.13, 0.26, run) * amp, -s * 0.04 * wad * amp - bank * 0.4);
      set(P, GZ, this.look2[0] * (1 - m) + m * lerp(0.03, 0.06, run) + walkBob * 1.5 * m, this.look2[1] * (1 - m) + clamp(wrap(this.goal - this.psi) * 0.35, -0.5, 0.5), -s * 0.025 * wad * amp);
      for (const k of [1, -1]) {                                 // k = 1: left arm
        const i = k > 0 ? AL : AR, f = (k > 0 ? -c2 : c2) * amp, up = max(0, f);
        const w = [k * ((slim ? 0.158 : 0.172) - 0.025 * up), -0.208 + 0.035 * abs(f) + 0.03 * up + br * 0.002, 0.03 + 0.115 * f], r = [k * (0.158 - 0.055 * up), -0.115 + 0.05 * f, 0.035 + 0.135 * f];
        set(P, i, lerp(w[0], r[0], run), lerp(w[1], r[1], run), lerp(w[2], r[2], run)); set(P, k > 0 ? PL : PR, k * (slim ? 0.45 : 0.7), -0.15, -1); set(P, k > 0 ? GL : GR, 0, lerp(0.12 + 0.3 * f, 0.75, run * 0.8), 1);
      }
      set(P, TD, 0, 0, 1); set(P, TW, 1, 0, 0);
      const pr = this.look.prop, PR0 = PROPS[pr]; if (pr === 'staff') { const k = 0.5 + 0.5 * c2; set(P, AR, -0.185, lerp(-0.12, -0.105 + 0.03 * k, m), lerp(0.13, 0.09 + 0.07 * k, m)); set(P, GR, -0.02, 1, lerp(0.02, 0.18 - 0.3 * k, m)); set(P, PR, -0.8, -0.6, -0.6); }
      if (pr === 'crystal') { set(P, AR, -0.022, -0.125, 0.165); set(P, AL, 0.032, -0.13, 0.163); set(P, GR, 0.35, 1, 0.1); set(P, GL, -0.35, 1, 0.1); set(P, PR, -1, -0.5, -0.5); set(P, PL, 1, -0.5, -0.5); }
      if (PR0 && PR0.arm) {
        const a = PR0.arm, two = PR0.at === 'two', st = (PR0.step || 0) * c2 * amp, y = a[1] + br * 0.002;
        if (PR0.at === 'R' || two) { set(P, AR, a[0], y, a[2] + st); set(P, GR, PR0.up ? 0.1 : 0, PR0.up ? 1 : 0.12, PR0.up ? 0.1 : 1); set(P, PR, two ? -1 : -0.8, -0.5, -0.6); }
        if (PR0.at !== 'R') { const m = two ? -1 : 1; set(P, AL, a[0] * m, y, a[2] + (two ? 0 : -st)); set(P, GL, PR0.up ? -0.1 : 0, PR0.up ? 1 : 0.12, PR0.up ? 0.1 : 1); set(P, PL, two || PR0.at === 'side' ? 1 : 0.8, -0.4, -0.6); }
      }
    }
    solve(dt) {
      const F = this.F, J = F.J, P = this.P || (this.P = new Float64Array(N)), Q = this.Q || (this.Q = new Float64Array(N)), G = {}, R = {}, M = this.m;
      // idle life: blinks and glances
      this.nextBlink -= dt; if (this.nextBlink < 0) { this.blink = 0.14; this.nextBlink = 1.5 + this.rnd() * 3.5; } this.blink = max(0, this.blink - dt); this.nextLook -= dt; if (this.nextLook < 0) { const a = this.rnd() < 0.45; this.lookTo = a ? [0, 0] : [this.rnd() * 0.16 - 0.06, this.rnd() * 1.1 - 0.55]; this.nextLook = 1 + this.rnd() * 2.6; }
      if (this.lookTo) for (let i = 0; i < 2; i++) this.look2[i] += (this.lookTo[i] - this.look2[i]) * (1 - exp(-dt * 7));
      this.basePose(P); const m = ss(0.1, 0.5, this.v), prop = PROPS[this.look.prop], two = prop && (prop.two || prop.at === 'two'), hold = !prop ? [] : two ? [AR, PR, GR, AL, PL, GL] : prop.at === 'L' || prop.at === 'side' ? [AL, PL, GL] : [AR, PR, GR]; let tool = null, tw = 0;
      for (const n in this.acts) {
        const a = this.acts[n], C = CLIPS[n], w = ss(0, 1, a.w); if (w <= 0) continue; Q.set(P); Q[TS] = 0; Q[LON] = 0; Q[MOUTH] = 0; Q[BROW] = 0; if ((prop && !two) || n !== 'talk') { set(Q, PR, -1, -0.45, -0.7); set(Q, PL, 1, -0.45, -0.7); }
        C.pose(Q, a.t, cos(this.p * TAU) * m); if (n === 'talk' || n === 'sit') for (const i of hold) for (let k = 0; k < 3; k++) Q[i + k] = P[i + k];
        for (let i = 0; i < N; i++) if (i !== TS) { const k = i < SP ? (C.upper ? 0 : w * (1 - m)) : i >= TP && i < MOUTH ? (w > tw ? 1 : 0) : w; P[i] = lerp(P[i], Q[i], k); }
        if (n !== 'talk' && n !== 'sit' && w > tw) { tw = w; tool = n; P[TS] = Q[TS] * clamp(w * 1.6 - 0.3, 0, 1); }
      }
      this.tool = tool; this.toolS = tool ? P[TS] : 0;
      const sit = this.acts.sit ? ss(0, 1, this.acts.sit.w) : 0; if (sit) P[HIP + 1] = lerp(P[HIP + 1], this.seatY + F.legR - F.hipY, sit);
      const g3 = i => [P[i], P[i + 1], P[i + 2]], hd = qy(this.psi);
      // ground plane point -> body frame (the ground tilts toward the viewer)
      const { ct, st, tilt } = this.view, gnd = (x, z, h) => [x, h * ct - z * st, h * st + z * ct];
      const joint = (n, par, q) => { G[n] = add(G[par], qr(R[par], sub(J[n], J[par]))); R[n] = q; };
      // hips, dropped just enough for both feet to reach
      const want = this.feet.map(f => { const q = qm([sin(tilt * 0.35), 0, 0, cos(tilt * 0.35)], qm(qy(f.yaw), qx(f.pitch))), pv = f.pitch >= 0 ? F.ball : F.heel, g = gnd(f.rx, f.rz, f.h), flat = qr(qy(f.yaw), [0, 0, pv - F.ball]), c = add(g, gnd(flat[0], flat[2], 0)); return { q, a: add(c, qr(q, [0, F.anY, -pv])) }; });
      R.hips = qm(hd, qe(P[HR], P[HR + 1], P[HR + 2])); G.hips = add([0, F.hipY - 0.004, 0], qr(hd, g3(HIP))); const reach = (F.L1 + F.L2) * 0.992;
      // seated: thighs forward over the edge, the feet on the ground or, from a high seat, dangling
      if (sit) want.forEach((q, i) => { const f = this.feet[i], hp = add(G.hips, qr(R.hips, sub(J[i ? 'legR' : 'legL'], J.hips))), y = max(F.anY, hp[1] - F.L1 * 0.2 - F.L2 * 0.97), free = ss(0.02, 0.07, y - F.anY), at = add([hp[0], y, hp[2]], qr(hd, [f.s * 0.012, 0, F.L1 * 0.9 + 0.03 * free * sin(this.time * 2.3 + i * 2.4)])); q.a = add(mul(q.a, 1 - sit), mul(at, sit)); });
      let drop = 0; for (let i = 0; i < 2; i++) { const hp = add(G.hips, qr(R.hips, sub(J[i ? 'legR' : 'legL'], J.hips))), d = sub(want[i].a, hp), h = hypot(d[0], d[2]); if (h < reach) drop = max(drop, -(d[1] + sqrt(reach * reach - h * h))); else drop = max(drop, 0.05); }
      this.drop = drop > (this.drop || 0) ? drop : lerp(this.drop || 0, drop, 1 - exp(-dt * 18)); G.hips[1] -= min(this.drop, 0.08);
      joint('spine', 'hips', qm(R.hips, qe(P[SP], P[SP + 1], P[SP + 2]))); joint('chest', 'spine', qm(R.spine, qe(P[CH], P[CH + 1], P[CH + 2])));
      const face = qm(hd, qe(P[GZ] - 0.05, P[GZ + 1], P[GZ + 2])); joint('neck', 'chest', R.chest); joint('head', 'neck', face);
      const up = G.head[1], vb = dt > 0 ? (up - this.lastBob) / dt : 0; const acc = dt > 0 ? clamp((vb - this.vb) / dt, -40, 40) : 0; this.vb = vb; this.lastBob = up;
      for (const n of ['eyes', 'brow', 'smile', 'mouth']) joint(n, 'head', face); const br = P[BROW]; G.brow = add(G.brow, qr(face, [0, 0.007 * br * F.hs, 0]));
      const mo = clamp(P[MOUTH], 0, 1); this.bs[B.eyes] = this.blink > 0 ? 0.16 : 1 - 0.12 * max(0, -br); this.bs[B.smile] = mo > 0.22 ? 0.001 : 1; this.bs[B.mouth] = mo > 0.22 ? 0.35 + mo * 0.75 : 0.001;
      // legs
      for (let i = 0; i < 2; i++) { const S = i ? 'R' : 'L', f = this.feet[i], hp = add(G.hips, qr(R.hips, sub(J['leg' + S], J.hips))), pole = qr(qm(hd, qy(wrap(f.yaw - this.psi) * 0.6 + f.s * 0.1)), [0, 0, 1]); this.limb('leg' + S, 'shin' + S, 'foot' + S, hp, want[i].a, F.L1, F.L2, [0, -1, 0], [0, 0, 1], pole, G, R); R['foot' + S] = want[i].q; }
      // arms and tool
      const ks = F.shX / 0.108, kr = (F.aU + F.aL) / 0.208, z0 = F.front - 0.082, sh = [0, F.shY - F.chY, 0], loc = i => [P[i] * ks, P[i + 1] * kr + sh[1], P[i + 2] * kr + z0 * clamp(P[i + 2] * 9, 0, 1)], inC = v => add(G.chest, qr(R.chest, v)), dirC = v => norm(qr(R.chest, v)), fist = F.fist * (this.look.build === 'slim' ? 1.08 : 1.2);
      const isCarry = tool === 'carry', held = tool && !isCarry && tool !== 'pick' && tool !== 'lantern', raised = held && P[LON] > 0; let hR = inC(loc(AR)); if (raised && F.shell) { const c = add(G.head, qr(face, F.shell.c)), v = sub(hR, c); hR = add(c, mul(v, max(1, F.shell.r / len(v)))); }
      const td = raised && (F.brim || F.shell) ? this[F.brim ? 'clearBrim' : 'clearShell'](dirC(g3(TD)), hR, G.head, face) : dirC(g3(TD)), tY = norm(cross(dirC(g3(TW)), td));
      const arm = (S, tgt, grip) => { const a = [F.arm[0] * (S === 'L' ? 1 : -1), F.arm[1], 0], sp = inC(sub(J['arm' + S], J.chest)); this.limb('arm' + S, 'fore' + S, 'hand' + S, sp, tgt, F.aU, F.aL + fist, a, [0, 0, -1], dirC(g3(S === 'L' ? PL : PR)), G, R); const fd = qr(R['fore' + S], a); G['hand' + S] = add(G['fore' + S], mul(fd, F.aL)); R['hand' + S] = qm(basis(ortho(fd, grip), grip), qc(basis(a, [0, 0, 1]))); return add(G['hand' + S], qr(R['hand' + S], mul(a, fist))); };
      const gR = held ? norm(add(mul(td, tw), mul(dirC(g3(GR)), 1 - tw))) : dirC(g3(GR)), cR = arm('R', hR, gR);
      let tL = inC(loc(AL)), gL = dirC(g3(GL)); const on = P[LON]; if (on > 0) { const h = sub(cR, mul(gR, P[LOFF])); tL = add(mul(tL, 1 - on), mul(h, on)); gL = norm(add(mul(gL, 1 - on), mul(gR, on))); } const cL = arm('L', tL, gL);
      // everything that hangs
      const vf = this.v, bal = this.look.build === 'slim' ? 1 : 0.9;
      SPRINGS.forEach((k, i) => { const s = this.spr[i], n = Math.max(1, ceil(dt / 0.012)), h = dt / n, tx = k[3] * min(vf, 3) * bal + 0.05 * sin(this.time * 1.7 + i) * (k[3] > 0.2 ? 1 : 0), tz = -k[5] * this.turn * 0.5 + 0.03 * sin(this.time * 1.3 + i * 2); for (let j = 0; j < n; j++) { s[1] += (k[1] * (tx - s[0]) - k[2] * s[1] - k[4] * acc * 0.55) * h; s[0] = clamp(s[0] + s[1] * h, -0.5, 1.5); s[3] += (k[1] * (tz - s[2]) - k[2] * s[3]) * h; s[2] = clamp(s[2] + s[3] * h, -0.9, 0.9); } });
      const S = i => qe(this.spr[i][0], 0, this.spr[i][2]); joint('tail1', 'chest', qm(R.chest, S(0))); joint('tail2', 'tail1', qm(R.tail1, qe(this.spr[1][0] * 0.55 + 0.1 * sin(this.time * 9) * min(vf * 0.5, 1), 0, this.spr[1][2] * 0.7)));
      joint('bib', 'chest', qm(R.chest, qe(-this.spr[2][0], 0, this.spr[2][2]))); joint('bag', 'hips', qm(R.hips, qe(this.spr[3][0] - P[HR] * 0.8, 0, max(0, this.spr[3][2]) + 0.04 * this.spr[3][0]))); joint('hair', 'head', qm(R.head, qe(this.spr[4][0], 0, this.spr[4][2]))); joint('cape', 'chest', qm(R.chest, qe(this.spr[5][0] - (P[CH] + P[SP]) * 0.6, 0, this.spr[5][2] * 0.6)));
      const iq = qc(R.hips), an = ['L', 'R'].map(s => { const d = qr(iq, sub(G['shin' + s], G['leg' + s])); return atan2(d[2], -d[1]); }), hi = max(an[0], an[1], 0), lo = max(-an[0], -an[1], 0), sp = this.spr[3][0] * 0.25;
      joint('skF', 'hips', qm(R.hips, qx(-min(hi * 0.55, 0.5)))); joint('skB', 'hips', qm(R.hips, qx(min(lo * 0.6, 0.6) + max(0, sp)))); joint('skL', 'hips', qm(R.hips, qz(0.06 * m + 0.1 * max(0, this.spr[3][2])))); joint('skR', 'hips', qm(R.hips, qz(-0.06 * m)));
      if (prop && prop.at !== 'grip') {
        const b = this.spr[3], w = prop.sway || 0, u = prop.pos; G.prop = u ? inC([u[0] * ks, u[1] * kr + sh[1], u[2] + z0 + 0.02]) : prop.at === 'R' ? cR : prop.at === 'L' ? cL : mul(add(cR, cL), 0.5); R.prop = u ? R.chest : qm(hd, qe(b[0] * w * 1.4 + (prop.step ? (prop.at === 'R' ? 1 : -1) * w * 0.35 * cos(this.p * TAU - 0.35) * m : 0), 0, b[2] * w));
      } else { G.prop = G.handR; R.prop = R.handR; }
      const ps = max(0.001, 1 - this.toolS);               // a prop makes way for a tool
      for (let i = 0; i < BONES.length; i++) { const p = i === B.prop; mat4(M, i * 16, G[BONES[i]], R[BONES[i]], p ? ps : 1, p ? ps : this.bs[i]); }
      if (tool) { let c = cR; if (isCarry) c = inC([0, P[TP + 1] * kr + sh[1], P[TP + 2] * kr + z0]); const q = qb(cross(tY, td), tY, td); if (tool === 'lantern') { const b = this.spr[3]; mat4(this.toolM, 0, c, this.tq = qm(hd, qe(b[0] * 0.8, 0, b[2] * 0.7)), this.toolS, this.toolS); } else if (tool === 'pick') { const u = qr(hd, [0, 0, 1]); mat4(this.toolM, 0, add(c, mul(u, 0.012)), qm(hd, qe(0.12, 0, -0.12)), this.toolS, this.toolS); this.tq = hd; } else { mat4(this.toolM, 0, c, q, this.toolS, this.toolS); this.tq = q; } this.tc = c; }
    }
    // A wide hat leaves no room for a tool raised past the ear: tip the handle out to the
    // side until it passes outside the brim, and stay under it otherwise.
    clearBrim(td, hand, head, face) {
      const b = this.F.brim, iq = qc(face), p = qr(iq, sub(hand, head)), d = qr(iq, td), rc = b.r + (this.tool === 'mine' ? 0.14 : 0.045), h = hypot(d[0], d[2]) || 1e-6, e = atan2(d[1], h), room = b.y - p[1] - 0.035;   // a pick is wide: keep it further out
      const lim = (x, z) => { const k = p[0] * x + (p[2] - b.z) * z, c = p[0] * p[0] + (p[2] - b.z) ** 2 - rc * rc; return atan2(max(0.02, room), max(0.02, sqrt(max(0, k * k - c)) - k)); };
      const x = d[0] / h, z = d[2] / h, w = ss(-0.25, 0.2, e - lim(x, z)); if (w <= 0) return td;
      const n = hypot(x * (1 - w) - 0.96 * w, z * (1 - w) + 0.28 * w), X = (x * (1 - w) - 0.96 * w) / n, Z = (z * (1 - w) + 0.28 * w) / n, E = min(e, lim(X, Z)); return norm(qr(face, [X * cos(E), sin(E), Z * cos(E)]));
    }
    // A hood or helmet is a ball: turn a handle that would pass through it until it only grazes the side.
    clearShell(td, hand, head, face) {
      const b = this.F.shell, iq = qc(face), p = sub(qr(iq, sub(hand, head)), b.c), d = qr(iq, td), D = len(p), u = mul(p, -1 / D), c = clamp(dot(d, u), -1, 1), s = Math.asin(min(1, (b.r + (this.tool === 'mine' ? 0.1 : 0)) / D)), a = Math.acos(c); if (a >= s) return td;
      const t = ortho(add(sub(d, mul(u, c)), [-0.4 * (1 - a / s), 0, 0]), u); return norm(qr(face, add(mul(u, cos(s)), mul(t, sin(s)))));
    }
    // Two-bone IK. Segments and pole are given at rest; the middle joint bends toward pole.
    limb(a, b, c, s, t, l1, l2, rd, rp, pole, G, R) {
      let d = sub(t, s), L = len(d) || 1e-5; const u = mul(d, 1 / L); L = clamp(L, abs(l1 - l2) + 1e-4, (l1 + l2) * 0.9995); const p = ortho(pole, u), ca = clamp((l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), -1, 1), sa = sqrt(1 - ca * ca), k = add(s, add(mul(u, l1 * ca), mul(p, l1 * sa))), e = add(s, mul(u, L));
      const r = qc(basis(rd, rp)); G[a] = s; G[b] = k; G[c] = e; R[a] = qm(basis(norm(sub(k, s)), p), r); R[b] = qm(basis(norm(sub(e, k)), p), r);
    }
    // Screen offset (px, y down) of a body-frame point from the foot point.
    screen(v) { return { x: v[0] * this.unit, y: -(v[1] * cos(this.view.pitch) - v[2] * sin(this.view.pitch)) * this.unit }; }
    toolTip() { return this.tool && this.toolS > 0.5 ? this.screen(add(this.tc, qr(this.tq, TIP[this.tool]))) : null; }
    // Screen offset of the ball (or heel) of a foot, for drift checks: 0 = left, 1 = right.
    footPoint(i, heel) { const m = this.m, o = B[i ? 'footR' : 'footL'] * 16, l = [0, -this.F.anY, heel ? this.F.heel : this.F.ball]; return this.screen([m[o] * l[0] + m[o + 4] * l[1] + m[o + 8] * l[2] + m[o + 12], m[o + 1] * l[0] + m[o + 5] * l[1] + m[o + 9] * l[2] + m[o + 13], m[o + 2] * l[0] + m[o + 6] * l[1] + m[o + 10] * l[2] + m[o + 14]]); }
    draw(ctx, x, y) { if (!gpu || !gpu.ok || this.frame !== gpu.frame) return false; const c = this.cell, k = 1 / gpu.scale; ctx.drawImage(gpu.copy, c.x, c.y, c.s, c.s, x - c.ox * k, y - c.oy * k, c.s * k, c.s * k); return true; }
    dispose() { if (this.gl) { this.gl.mesh.skeleton.dispose(); this.gl = null; } }
  }
  // Bone world matrix (column major) from position, rotation, scale and y scale.
  function mat4(M, o, p, q, s, sy) { const [x, y, z, w] = q; M[o] = (1 - 2 * (y * y + z * z)) * s; M[o + 1] = 2 * (x * y + w * z) * s; M[o + 2] = 2 * (x * z - w * y) * s; M[o + 3] = 0; M[o + 4] = 2 * (x * y - w * z) * sy; M[o + 5] = (1 - 2 * (x * x + z * z)) * sy; M[o + 6] = 2 * (y * z + w * x) * sy; M[o + 7] = 0; M[o + 8] = 2 * (x * z + w * y) * s; M[o + 9] = 2 * (y * z - w * x) * s; M[o + 10] = (1 - 2 * (x * x + y * y)) * s; M[o + 11] = 0; M[o + 12] = p[0]; M[o + 13] = p[1]; M[o + 14] = p[2]; M[o + 15] = 1; }

  // ── drawing: one WebGL renderer, one atlas, one skinned draw per character ──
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
    uniform vec3 uLamp[5]; uniform float uGrit;                     // the lamps of a hall: colour and direction of the two that count, then the rest; uGrit 0: studio light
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
      if (uGrit > 0.0) {                                             // lamplight, soot and wear
        float d1 = vn(vR * vec3(9.0, 6.0, 9.0) + 3.0), d2 = vn(vR * 27.0), dirt = smoothstep(0.42, 0.72, d1 * 0.65 + d2 * 0.35) * (1.0 - 0.45 * skin); alb = mix(alb, vec3(dot(alb, vec3(0.3, 0.55, 0.15))), 0.18); alb *= 0.62 + 0.3 * d2; alb = mix(alb, vec3(0.022, 0.015, 0.010), dirt * 0.62 * uGrit); alb = mix(alb, vec3(0.03, 0.02, 0.014), smoothstep(0.22, 0.0, vR.y) * 0.55);
        float a1 = dot(n, uLamp[1]), a2 = dot(n, uLamp[3]); c = alb * (uLamp[4] * (0.55 + 0.45 * sky) * ao + uLamp[0] * max(a1 + 0.18, 0.0) / 1.18 * ao2 + uLamp[2] * max(a2 + 0.18, 0.0) / 1.18 * ao2);
        c += (uLamp[0] * pow(max(dot(n, normalize(uLamp[1] + V)), 0.0), mix(9.0, 70.0, gl)) + uLamp[2] * pow(max(dot(n, normalize(uLamp[3] + V)), 0.0), mix(9.0, 70.0, gl))) * mix(0.025, 0.4, gl * gl) * ao; c += fr * 0.09 * (uLamp[0] * smoothstep(-0.3, 0.6, a1) + uLamp[2] * smoothstep(-0.3, 0.6, a2) + uLamp[4]) * ao;
        c = mix(c, pow(vC.rgb, vec3(2.2)) * 1.4, glow) * 1.9; c = c * (2.51 * c + 0.03) / (c * (2.43 * c + 0.59) + 0.14);
      } else
      c = c / (1.0 + max(c - 0.72, 0.0) * 0.55);
      gl_FragColor = vec4(pow(clamp(c, 0.0, 1.0), vec3(0.4545)), 1.0);
    }`;

  const aim = (cam, pitch) => { cam.position.set(0, 6 * sin(pitch), 6 * cos(pitch)); cam.lookAt(0, 0, 0); cam.userData.pitch = pitch; };
  let gpu = null, dead = false;                                   // gpu: renderer state; dead: this device cannot
  const cache = {};
  function initGL() {
    if (gpu || dead) return gpu;
    if (typeof document === 'undefined' || typeof THREE === 'undefined') { dead = true; return null; }
    try {
      const canvas = document.createElement('canvas'), context = canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true, depth: true, stencil: false, powerPreference: 'high-performance' });
      if (!context) { dead = true; return null; }
      const r = new THREE.WebGLRenderer({ canvas, context, alpha: true, antialias: true }); r.setPixelRatio(1); r.autoClear = false; r.setClearColor(0, 0);
      const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 12); aim(cam, BODY_PITCH);
      const copy = document.createElement('canvas');
      gpu = { r, cam, canvas, copy, ctx: copy.getContext('2d'), ok: true, revived: 0, frame: 0, scale: 1, mat: new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { uLamp: { value: new Float32Array(15) }, uGrit: { value: 0 } } }), id: new THREE.Matrix4() };
      canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); gpu.ok = false; });
      canvas.addEventListener('webglcontextrestored', () => { gpu.ok = true; gpu.revived++; });
    } catch (e) { dead = true; gpu = null; }
    return gpu;
  }
  const available = () => { const g = initGL(); return !!(g && g.ok); }, renderer = () => available() ? gpu.r : null;
  function geometry(d) {
    const g = new THREE.BufferGeometry(), A = (a, n, nrm) => new THREE.BufferAttribute(a, n, nrm);
    g.setAttribute('position', A(d.pos, 3)); g.setAttribute('normal', A(d.nrm, 3, true)); g.setAttribute('aCol', A(d.col, 4, true)); g.setAttribute('aMat', A(d.mat, 4, true)); g.setAttribute('skinIndex', A(d.si, 4)); g.setAttribute('skinWeight', A(d.sw, 4, true)); g.setIndex(A(d.idx, 1)); return g;
  }
  // Sculpt once per look and detail; every character with that look shares the mesh.
  function prepare(look, detail = 0.7) { const k = look.id + '@' + detail; return cache[k] || (cache[k] = geometry(sculpt(buildParts(look, frameOf(look)), detail))); }
  const jobs = {};
  // Sculpt looks (or tool names) for about ms milliseconds and stop; returns how many are still to do.
  function* sculptLook(q, detail) { const parts = typeof q === 'string' ? toolParts(q) : buildParts(q, frameOf(q)); yield; return yield* sculptor(parts, detail); }
  function prepareStep(list, ms = 4, detail = 0.7) {
    const t0 = performance.now(); let left = 0;
    for (const q of list) {
      const tool = typeof q === 'string', k = (tool ? 'tool:' + q : q.id) + '@' + detail; if (cache[k]) continue; left++;
      while (performance.now() - t0 < ms) { const j = jobs[k] || (jobs[k] = sculptLook(q, detail)), r = j.next(); if (r.done) { cache[k] = geometry(r.value); delete jobs[k]; left--; break; } }
    }
    return left;
  }
  const ready = (q, detail = 0.7) => !!cache[(typeof q === 'string' ? 'tool:' + q : q.id) + '@' + detail];   // a look, or the name of a tool
  // Free the meshes of every look not in the list (tools stay). Call it when a world is left.
  function keep(looks) { const ids = looks.map(l => l.id); for (const k in cache) if (!k.startsWith('tool:') && !ids.includes(k.split('@')[0])) { cache[k].dispose(); delete cache[k]; } for (const k in jobs) delete jobs[k]; }
  const toolGeo = (n, detail) => { const k = 'tool:' + n + '@' + detail; return cache[k] || (cache[k] = geometry(sculpt(toolParts(n), detail))); };
  let BALL = null;                                                  // or three.js works it out from every point of a figure, some 10 ms on a phone, as it is first drawn
  function skinned(geo, bones, J) {
    BALL = BALL || { center: new THREE.Vector3(), radius: 2 };
    const list = bones.map(() => { const b = new THREE.Bone(); b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false; return b; }), inv = bones.map((n, i) => new THREE.Matrix4().makeTranslation(-J[i][0], -J[i][1], -J[i][2]));
    const m = new THREE.SkinnedMesh(geo, gpu.mat); m.frustumCulled = false; m.boundingSphere = BALL; m.matrixAutoUpdate = false; m.bind(new THREE.Skeleton(list, inv), gpu.id); return m;
  }
  const UPRIGHT = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  function render(list, scale) {
    const g = initGL(); if (!g || !g.ok) return false;
    list = list.filter(Boolean); scale = scale || 1; let cells, W, Hh;
    for (;;) {                                                   // shrink until the atlas fits a phone's texture limit
    cells = []; for (const c of list) { const wide = c.toolS > 0.01 && !['carry', 'pick', 'lantern'].includes(c.tool), u = c.unit * scale, s = ceil(u * (wide ? 2.3 : 1.62)); cells.push({ c, x: 0, y: 0, s, ox: s / 2, oy: s - Math.round(u * (wide ? 0.62 : 0.32)), wide, u }); }
    // shelf packing, big cells first
    cells.sort((a, b) => b.s - a.s); let area = 0; for (const c of cells) area += c.s * c.s; const maxW = max(cells.length ? cells[0].s : 1, ceil(sqrt(area) * 1.08)); let x = 0, y = 0, row = 0; W = 1; for (const c of cells) { if (x + c.s > maxW && x > 0) { x = 0; y += row; row = 0; } c.x = x; c.y = y; x += c.s; row = max(row, c.s); W = max(W, x); } Hh = max(1, y + row); if (max(W, Hh) <= 4096) break; scale *= 0.8;
    }
    g.scale = scale;
    // the canvas is shared (ship_rig.js draws on it too): the copy keeps a size of its own
    const fit = (c, set) => { if (c.width < W || c.height < Hh) set(max(c.width, (W + 63) & ~63), max(c.height, (Hh + 63) & ~63)); }; fit(g.canvas, (w, h) => g.r.setSize(w, h, false)); fit(g.copy, (w, h) => { g.copy.width = w; g.copy.height = h; });
    const ch = g.canvas.height; g.r.setScissorTest(false); g.r.setViewport(0, 0, g.canvas.width, ch); g.r.clear(); g.r.setScissorTest(true); g.frame++;
    for (const q of cells) {
      const c = q.c; let o = c.gl;
      const detail = c.detail; if (!o || o.detail !== detail) { if (o) c.dispose(); const J = BONES.map(n => c.F.J[n]); o = c.gl = { detail, scene: new THREE.Scene(), mesh: skinned(prepare(c.look, detail), BONES, J), tools: {} }; o.scene.matrixWorldAutoUpdate = false; o.scene.add(o.mesh); }
      const bones = o.mesh.skeleton.bones, U = g.mat.uniforms, L = c.light; U.uGrit.value = L ? L.grit : 0; if (L) [L.key, L.dir, L.key2, L.dir2, L.amb].forEach((v, i) => U.uLamp.value.set(v, i * 3)); g.mat.uniformsNeedUpdate = true; for (let i = 0; i < bones.length; i++) bones[i].matrixWorld.fromArray(c.m, i * 16);
      const seated = c.stool && c.acts.sit, own = (n, on, m) => { let t = o.tools[n]; if (on && !t) { t = o.tools[n] = skinned(toolGeo(n, detail), ['t'], [[0, 0, 0]]); o.scene.add(t); } if (t) t.visible = on; if (on) t.skeleton.bones[0].matrixWorld.fromArray(m); };
      for (const n in o.tools) o.tools[n].visible = false; if (c.tool) own(c.tool, c.toolS > 0.01, c.toolM); own('stool', !!seated, UPRIGHT);
      const { pitch } = c.view || OWN; if (g.cam.userData.pitch !== pitch) aim(g.cam, pitch); const w = q.s / q.u, dn = (q.s - q.oy) / q.u; g.cam.left = -w / 2; g.cam.right = w / 2; g.cam.bottom = -dn; g.cam.top = w - dn; g.cam.updateProjectionMatrix();
      g.r.setViewport(q.x, ch - q.y - q.s, q.s, q.s); g.r.setScissor(q.x, ch - q.y - q.s, q.s, q.s); g.r.render(o.scene, g.cam); c.cell = q; c.frame = g.frame;
    }
    if (!g.ok) return false;
    g.ctx.clearRect(0, 0, g.copy.width, g.copy.height); g.ctx.drawImage(g.canvas, 0, 0); return true;
  }

  // ── looks ───────────────────────────────────────────────────────────────
  // Pure data. build: slim | stout | kid. See buildParts for what each field does.
  // head: size of the head, 1 = as built; 0.8 to 0.9 for the hard people of the stations. weathered, stubble: skin; scar: [x, y, x, y, colour] on the face.
  const HERO = { id: 'hero', name: 'You', build: 'slim', skin: 0xf6c19a, hair: { s: 'tousled', c: 0x9c4528 }, hat: { s: 'goggles', c: 0xa9743c, strap: 0x5c3725 },
    top: { s: 'jacket', c: 0x7d4a30, shirt: 0xe9dcbc, roll: 1, cuff: 0xe6d3ae, open: 0.03, hem: 0.366, lapel: 0x6d3f29, pocket: 1, g: 0.35 }, patch: 0xe3cfa2,
    legs: { c: 0x74753f, pocket: 1 }, boots: { c: 0x8f4a30, tall: 1, lace: 0x4a2a20, sole: 0x55301f }, neck: { s: 'scarf', c: 0xf28524, tail: 1, band: 0xc95f17 }, belt: { c: 0x553325, b: 0xc9b187, o: -0.008 }, satchel: { c: 0xb07a45 }, pouch: 0xb07a45 };
  // The nine people of each world in slot order a..i, matching sprites/<set>/folk_<a..i>.png.
  const FOLK = {
    mira: [
      { id: 'mira_docker', name: 'Dock worker', skin: 0xe09468, hair: { s: 'short', c: 0x3b2519 }, hat: { s: 'hard', c: 0xf6c21c }, top: { s: 'shirt', c: 0xec6a1e, collar: 0xec6a1e, stripe: 0xf2e36a, stripeW: 0.0165, stripes: [0.05, 0.125], cuff: 0xf6c21c, cuffW: 0.018 }, gloves: 0xf6c21c, legs: { c: 0xe8641c, stripe: 0xf2e36a }, boots: { c: 0x6b4032, lace: 0xe8b84a } },
      { id: 'mira_farmer', name: 'Farmer', skin: 0xdd9468, hair: { s: 'short', c: 0x3b2519 }, hat: { s: 'straw', c: 0xe6c078, band: 0xa8763c }, top: { s: 'shirt', c: 0x8a9440, roll: 1, cuff: 0x9aa450, collar: 0x8a9440 }, overalls: 0x4d7fb8, legs: { c: 0x4d7fb8 }, boots: { c: 0x80513a, lace: 0xd9b45a } },
      { id: 'mira_trader', name: 'Trader', skin: 0xc98058, hair: { s: 'swept', c: 0x5a3626 }, brow: { a: 0.1 }, top: { s: 'coat', c: 0x2fa3a0, long: 0.72, open: 0.03, shirt: 0xeadfc2, collar: 0x2fa3a0, col: 'stand', cuff: 0x3bb0ab, wide: 1.2, flare: 0.032, pocket: 1, edge: 0x258582 }, belt: { c: 0x6a4630, b: 0x9a7a4a }, satchel: { c: 0x66702f, strap: 0x7e4c30, k: 1.45, a: 38, w: 1.4 }, legs: { c: 0x34588a }, boots: { c: 0x4f3428, tall: 1 } },
      { id: 'mira_mechanic', name: 'Mechanic', skin: 0xe09468, hair: { s: 'short', c: 0x3f2a20 }, hat: { s: 'cap', c: 0xa9a49a }, goggles: { c: 0x8c8a86, strap: 0x6b4634, lens: 0xe8453c }, top: { s: 'shirt', c: 0x9f9a8f, roll: 1, cuff: 0xaba69b, pat: { s: 'smudge', c: 0x5d4334 } }, neck: { s: 'kerchief', c: 0xe2452f, tail: 1 }, marks: [['f', -0.062, 0.018, 0.026, 0.024, 0x8f8a80], ['f', 0.062, 0.018, 0.026, 0.024, 0x8f8a80, 0xe08a2c], ['l', 0.0, 0.03, 0.022, 0.026, 0x7d4a32]], legs: { c: 0x9f9a8f, pat: { s: 'smudge', c: 0x5d4334 }, roll: 0x959085 }, boots: { c: 0x5f4438, lace: 0xe0b04a } },
      { id: 'mira_cook', name: 'Baker', skin: 0xe09a72, hair: { s: 'bun', c: 0x7a4a34 }, top: { s: 'shirt', c: 0xd0342f, roll: 1, cuff: 0xe0453d, collar: 0xd0342f }, apron: 0xf2e6c8, legs: { c: 0x2d7f86 }, boots: { c: 0x75493a } },
      { id: 'mira_spacer', name: 'Spacer', skin: 0xf0aa80, hair: { s: 'swept', c: 0xf0d893 }, brow: { c: 0xe8cf90, a: -0.2 }, top: { s: 'suit', c: 0xf0ebdf, side: 0x3f83c8, collar: 0xf3efe4, col: 'ring', cuff: 0x3f83c8, cuffW: 0.018, g: 0.3 }, patch: 0xe3d2ae, marks: [['f', 0, 0.045, 0.036, 0.027, 0xf6f2e8, 0x3f8fd0], ['l', 0, 0.0, 0.03, 0.026, 0x3f83c8], ['r', 0, 0.0, 0.03, 0.026, 0x3f83c8]], belt: { c: 0x3f83c8, h: 0.015 }, gloves: 0x3a6ab8, legs: { c: 0xf0ebdf }, boots: { c: 0x86594a, lace: 0xcaa088 } },
      { id: 'mira_miner', name: 'Miner', skin: 0xb8693f, hair: { s: 'short', c: 0x2f1f18 }, hat: { s: 'hard', c: 0xa8492e, lamp: 0xffeeb0, strap: 0x4f4442, g: 0.45 }, top: { s: 'coat', c: 0x8a5232, hem: 0.255, open: 0.034, shirt: 0x8a8580, collar: 0xe0c088, col: 'stand', cuff: 0xe0bb72, cuffW: 0.02, pocket: 1 }, marks: [['f', -0.07, 0.03, 0.022, 0.022, 0x4c4a52], ['f', 0.07, 0.03, 0.022, 0.022, 0x40597c], ['r', -0.012, 0.02, 0.018, 0.026, 0x4c4a52], ['l', 0.012, 0.015, 0.018, 0.024, 0x4c4a52], ['L', 0, 0.05, 0.022, 0.024, 0xd98a3a], ['R', 0, 0.05, 0.022, 0.024, 0x4d6f98]], belt: { c: 0x4a3830, b: 0xb0aaa0 }, gloves: 0x4a3c38, legs: { c: 0x86502f }, boots: { c: 0x8a5230, tall: 1, lace: 0xe8b84a } },
      { id: 'mira_elder', name: 'Elder', h: 0.97, skin: 0xf0b088, hair: { s: 'sides', c: 0xeeeae4, top: 1 }, brow: { c: 0xf0ede6, w: 1.5, a: -0.1 }, top: { s: 'robe', c: 0x7a4b68, long: 0.86, open: 0.032, wide: 1.4, flare: 0.045, cuff: 0x6a3f5a, edge: 0x5f3850, edgeW: 0.015, shirt: 0xe8ddd4 }, skirt: { c: 0x6e4460, long: 0.8 }, bibV: 0xefe8e0, belt: { c: 0x5d374e, h: 0.02, y: 0.33 }, legs: { c: 0x5a3a4c }, boots: { c: 0x4f3428 }, prop: 'cane', propC: [0x9a6236] },
      { id: 'mira_kid', name: 'Child', build: 'kid', h: 0.84, skin: 0xf0a878, hair: { s: 'swept', c: 0x86523a, tuft: 1 }, brow: { a: -0.15 }, top: { s: 'coat', c: 0xf2bb1d, hem: 0.255, roll: 1, cuff: 0xf6c63a, collar: 0xf6c63a, btn: 0xd8961a }, legs: { c: 0x3f86cc, short: 1, sock: 0xf3efe6 }, boots: { c: 0x74463a }, prop: 'ship', propC: [0x9a5430, 0xf3ead6] },
    ],
    cinder: [
      { id: 'cinder_farmer', name: 'Ash farmer', skin: 0xc97a50, hair: { s: 'short', c: 0x33241f }, brow: { a: 0.3, w: 1.2 }, hat: { s: 'brim', c: 0x6d4a3c, band: 0x9c3a30, w: 0.24 }, top: { s: 'tunic', c: 0x9c2f28, long: 0.24, flare: 0.022, cuff: 0xb04436, cuffW: 0.022, wide: 1.15 }, cape: { c: 0x968c7e, y: 0.355, open: 0.0, spread: 0.32, w: 0.055, trim: 0x857b6e, clasp: 0x4a3a34 }, neck: { s: 'wrap', c: 0x8d8375, r: 0.026 }, belt: { c: 0x5b3a2c, b: 0xd0a868, y: 0.3, o: 0.006 }, gloves: 0x6b3f34, legs: { c: 0x5f3a30 }, boots: { c: 0x7c4434 } },
      { id: 'cinder_smith', name: 'Forge master', skin: 0xe09468, hair: { s: 'short', c: 0x33231d }, brow: { a: 0.4, w: 1.3 }, hat: { s: 'welder', c: 0x6b3a2c, lens: 0x2a2226 }, top: { s: 'shirt', c: 0xe09468, bare: 1 }, apron: 0x4a3a35, apronY: 0.14, apronW: 0.12, apronPat: { s: 'smudge', c: 0x7a4630, k: 0.35 }, belt: { c: 0x74452e, b: 0xd8a24a, h: 0.0165, y: 0.325, o: 0.014 }, gloves: 0x43332f, gaunt: { c: 0x43332f, k: 0.95, rim: 0xff8a1e, glow: 0.8 }, legs: { c: 0x5a3a2e }, boots: { c: 0x6a3f30 } },
      { id: 'cinder_trader', name: 'Soot trader', skin: 0xd88a60, hat: { s: 'hood', c: 0x4b4445, c2: 0x3b3536 }, brow: { c: 0xd8d4d0, w: 1.4, a: 0.1 }, top: { s: 'coat', c: 0x45403f, long: 0.76, flare: 0.034, cuff: 0x5e4238, cuffW: 0.022, wide: 1.2 }, neckGoggles: [0xb0683c, 0x3a3c40], satchel: { c: 0x5a3a30, strap: 0x7a4a34, side: -1, k: 1.7, w: 1.6 }, belt: { c: 0x74452f, b: 0xd08a5a, y: 0.315, h: 0.017 }, kit: { c: 0x7c4a34, a: [48], k: 0.8 }, gloves: 0x6b4034, legs: { c: 0x3a3434 }, boots: { c: 0x4a3028 } },
      { id: 'cinder_overseer', name: 'Overseer', skin: 0xe09468, hair: { s: 'swept', c: 0x8f8f92 }, brow: { a: 0.45, c: 0x77777c, w: 1.3 }, top: { s: 'coat', c: 0xc9302b, long: 0.42, collar: 0x3a3235, vee: 0.0, line: 0x3a3235, lineW: 0.008, btn: 0x3a3235, cuff: 0x3a3235, wide: 1.12, flare: 0.022 }, epaul: 0xd8a13e, gloves: 0x4a3a36, legs: { c: 0x3f3532 }, boots: { c: 0x4a312a } },
      { id: 'cinder_kid', name: 'Ember kid', build: 'kid', h: 0.86, skin: 0xe89a68, hair: { s: 'tousled', c: 0x6a3a2a }, goggles: { c: 0xb8743c, strap: 0x5f3a2c, lens: 0xaab4ac }, brow: { a: 0.35, w: 1.2 }, top: { s: 'parka', c: 0xf0801e, long: 0.3, puff: 1, flare: 0.026, collar: 0xf0801e, col: 'puff', cuff: 0xf0dcb8, cuffW: 0.022, line: 0xf0dcc0 }, gloves: 0x5a3830, legs: { c: 0x5a3428 }, boots: { c: 0xc8482a, sole: 0xf2ebe0, lace: 0xf6efe4 }, prop: 'lamp', propC: [0x6a4a3c, 0xffb84a] },
      { id: 'cinder_elder', name: 'Elder', skin: 0xf0b48c, hair: { s: 'sides', c: 0xe6e2da }, brow: { c: 0xf0ede6, w: 1.5 }, beard: { s: 'long', c: 0xf3f0ea }, top: { s: 'robe', c: 0x71655a, long: 0.8, wide: 1.45, cuff: 0x5d5249, collar: 0x645a50, flare: 0.035 }, belt: { c: 0xc23a30, sash: 1, h: 0.017, y: 0.33 }, legs: { c: 0x4d443d }, boots: { c: 0x5d3b2c }, prop: 'staff' },
      { id: 'cinder_padtech', name: 'Pad tech', skin: 0xe09468, brow: { a: 0.3, c: 0x8a8480, w: 1.2 }, hat: { s: 'dome', c: 0x8b9299, c3: 0xf0801e }, top: { s: 'suit', c: 0x868d95, collar: 0x7c838b, col: 'stand', cuff: 0xf0801e, cuffW: 0.02, line: 0xf0801e, lineW: 0.013, g: 0.85 }, epaul: 0xf0801e, gloves: 0x4f4644, legs: { c: 0x80878f, side: 0xf0801e }, boots: { c: 0x7e4a38 }, prop: 'helm', propC: [0x9aa1a8, 0xf0801e, 0x6c7278] },
      { id: 'cinder_keeper', name: 'Glasshouse keeper', skin: 0xc97a50, hair: { s: 'short', c: 0xa8a29c }, hat: { s: 'cap', c: 0x4c7630 }, top: { s: 'shirt', c: 0x4b7636, roll: 1, cuff: 0xe0d8ca, cuffW: 0.02 }, overalls: 0x3b622c, neck: { s: 'kerchief', c: 0xdc3f38, tail: 1 }, tank: 0xc7953e, harness: 0x6b4430, marks: [['l', 0, 0.02, 0.026, 0.026, 0x9a5aa0], ['r', 0, 0.02, 0.026, 0.026, 0xd8702c], ['f', 0.022, 0.0, 0.018, 0.02, 0xd8702c]], legs: { c: 0x3b622c }, boots: { c: 0x8a4e36 } },
      { id: 'cinder_fisher', name: 'Lava fisher', skin: 0xb8653f, hair: { s: 'short', c: 0x2c1f1b }, brow: { a: 0.35, w: 1.3 }, beard: { s: 'goatee', c: 0x3a2923 }, hat: { s: 'brim', c: 0x5a3830, band: 0xe0903a, w: 0.255, pat: { s: 'smudge', c: 0xb03a28, k: 0.6 } }, top: { s: 'coat', c: 0x5a4c49, long: 0.58, open: 0.012, shirt: 0xc23a28, pat: { s: 'scales', c: 0x231c1d }, collar: 0x3d3332, col: 'stand', cuff: 0xc23a2c, cuffW: 0.022, flare: 0.03 }, rope: 0xd8a860, gloves: 0xb83228, legs: { c: 0x4a2f2a }, boots: { c: 0x4a2f28, tall: 1 } },
    ],
    sorn: [
      { id: 'sorn_farmer', name: 'Dune farmer', skin: 0xd88a5c, hat: { s: 'wrap', c: 0xf0852c }, goggles: { c: 0xa87040, strap: 0x5e4030, lens: 0x9fb8b4 }, top: { s: 'coat', c: 0xc08d5a, long: 0.55, open: 0.03, shirt: 0x8a5a3c, cuff: 0xcf9f6c, cuffW: 0.02, pocket: 1, flare: 0.03, pat: { s: 'fur', c: 0x9a6a40, k: 0.35 } }, neck: { s: 'scarf', c: 0xf0852c, r: 0.052 }, belt: { c: 0x6a4630, b: 0xb8b8b4 }, legs: { c: 0x7a4e36 }, boots: { c: 0xc08a50, tall: 1, pat: { s: 'smudge', c: 0x7a5236 } } },
      { id: 'sorn_smith', name: 'Scrap smith', skin: 0xc97a50, hair: { s: 'short', c: 0x3a2820 }, hat: { s: 'goggles', c: 0xa87040, strap: 0x5e4030, lens: 0x8fa9a6 }, brow: { a: 0.1, w: 1.2 }, top: { s: 'coat', c: 0x74503c, hem: 0.29, open: 0.036, shirt: 0xe8c070, collar: 0x74503c, bare: 1, pocket: 1 }, metal: 0x9a5a2e, gaunt: { c: 0xa8642f, k: 0.95, end: 0.8, rim: 0x8a5430, g: 0.85 }, belt: { c: 0x6a4030, b: 0xc4c4c0, h: 0.016, y: 0.292 }, kit: { c: 0x9c5a38, a: [-52, 52], tool: 0xaeb4b8, k: 1.5 }, legs: { c: 0x4d8a64, roll: 0x5a9a72 }, boots: { c: 0xb8824c, tall: 1, pat: { s: 'smudge', c: 0x7a5236 } } },
      { id: 'sorn_trader', name: 'Caravan trader', skin: 0xc97a50, hair: { s: 'short', c: 0xb0aaa2 }, brow: { c: 0xd8d4cc, w: 1.4 }, hat: { s: 'straw', c: 0xe0b45c, w: 0.25 }, top: { s: 'robe', c: 0x3a8a9c, long: 0.78, open: 0.03, edge: 0xecdcb0, edgeW: 0.019, trim: 0xecdcb0, sleeve: 0xecdcb0, cuff: 0xdcc890, wide: 1.45, flare: 0.04 }, skirt: { c: 0xe8d6a8, long: 0.7 }, neck: { s: 'wrap', c: 0xf0e6c8, r: 0.046 }, belt: { c: 0x7a4c34, b: 0xb8b8b4, y: 0.315, h: 0.015 }, kit: { c: 0x9c5a38, a: [-46, 34, 66], tool: 0x5fa56a, k: 0.9 }, legs: { c: 0x8a6a48 }, boots: { c: 0x7a4c36 } },
      { id: 'sorn_marshal', name: 'Marshal', skin: 0xb8693f, hair: { s: 'short', c: 0x33211a }, brow: { a: 0.35, w: 1.3 }, beard: { s: 'short', c: 0x3b261c }, hat: { s: 'brim', c: 0x6e4630, band: 0xb07a45 }, top: { s: 'coat', c: 0x8a5333, long: 0.62, open: 0.024, shirt: 0x4a3226, lapel: 0x7a472b, collar: 0x7a472b, cuff: 0xa56a40, wide: 1.15, flare: 0.03 }, star: 0xe0b48a, belt: { c: 0x3f2a20, b: 0xc7c2b8, y: 0.305 }, legs: { c: 0x574030 }, boots: { c: 0x5f3a29, tall: 1 } },
      { id: 'sorn_kid', name: 'Kite kid', build: 'kid', h: 0.84, skin: 0xd98556, hair: { s: 'swept', c: 0x7a4c34 }, top: { s: 'tunic', c: 0xf2ae1e, long: 0.22, wide: 1.3, flare: 0.024, cuff: 0xe89a18, wrap: 0xdc8c18, pat: { s: 'smudge', c: 0xc98a28, k: 0.5 } }, neckGoggles: [0x7a5236, 0x7fb0a0], legs: { c: 0xf0a21c, short: 1, sock: 0xd98556 }, boots: { c: 0x7a4c3a }, prop: 'kite', propC: [0xf58a1e] },
      { id: 'sorn_elder', name: 'Sun elder', h: 0.96, skin: 0xe8a070, hair: { s: 'sides', c: 0xf0ece4, top: 1 }, brow: { c: 0xf4f1ea, w: 1.6, a: -0.3 }, eyes: 'shut', top: { s: 'robe', c: 0xf0e4c8, long: 0.78, wide: 1.45, flare: 0.04, cuff: 0xe0cfa8, wrap: 0xcf9a5a }, bibV: 0xf8f3e8, marks: [['f', 0.066, -0.01, 0.022, 0.022, 0xd0914c], ['f', 0.075, -0.2, 0.028, 0.03, 0xd0914c], ['f', -0.085, -0.17, 0.022, 0.026, 0xd0914c], ['L', 0, 0.11, 0.022, 0.024, 0xd0914c]], legs: { c: 0xd8c8a4 }, boots: { c: 0x74483a }, prop: 'pole', propC: [0x9a6236] },
      { id: 'sorn_mechanic', name: 'Rig mechanic', skin: 0xb8693f, hair: { s: 'short', c: 0xa8a098 }, brow: { c: 0x2c1f1a, a: 0.15, w: 1.3 }, hat: { s: 'cap', c: 0xcf4a38 }, top: { s: 'coat', c: 0xc89048, hem: 0.29, line: 0xa87434, shirt: 0xf0e8d8, sleeve: 0xf3ecdf, roll: 1, cuff: 0xf6f0e4, cuffW: 0.02, collar: 0xd09a54, pocket: 1 }, marks: [['f', -0.064, 0.03, 0.025, 0.021, 0xb88040], ['f', 0.064, 0.03, 0.025, 0.021, 0xb88040]], belt: { c: 0x7a4a34, b: 0xb8b8b4, h: 0.016, y: 0.29 }, kit: { c: 0x9c5438, a: [-62, 62], tool: 0xaeb4b8, k: 1.25 }, legs: { c: 0xc08840, roll: 0xd09a54 }, boots: { c: 0xc8904c, tall: 1, pat: { s: 'smudge', c: 0x7a5236 } } },
      { id: 'sorn_keeper', name: 'Grove keeper', skin: 0xb8693f, hair: { s: 'short', c: 0x3a2820 }, hat: { s: 'straw', c: 0xd8a850, band: 0x8a5434, w: 0.265 }, top: { s: 'robe', c: 0xd8b070, long: 0.82, wide: 1.5, flare: 0.036, cuff: 0xc89c5c }, apron: 0x2f7436, apronW: 0.105, apronY: 0.1, apronPat: { s: 'smudge', c: 0xa88a48, k: 0.6 }, marks: [['L', 0, 0.05, 0.02, 0.022, 0x9a6236]], legs: { c: 0x8a6a48 }, boots: { c: 0x74483a }, prop: 'cactus', propC: [0xc8552f, 0x4f9a45] },
      { id: 'sorn_nomad', name: 'Nomad', skin: 0xb8693f, hat: { s: 'hood', c: 0x434a78, c2: 0xc99a56 }, brow: { c: 0x2c1f1a, w: 1.3 }, mask: 0xd8b888, top: { s: 'robe', c: 0xc99a62, long: 0.82, flare: 0.022 }, cape: { c: 0x434a78, y: 0.1, open: 0.03, spread: 0.24, w: 0.05, trim: 0xc99a56, clasp: 0xc08a48 }, belt: { c: 0x8a5c3a, b: 0xb8b8b4, y: 0.32 }, legs: { c: 0x8a6a48 }, boots: { c: 0x6b4232 }, prop: 'pole', propC: [0x7a4b2c] },
    ],
    dusk: [
      { id: 'dusk_farmer', name: 'Frost farmer', skin: 0xf0a87e, hair: { s: 'swept', c: 0x7a3a28 }, hat: { s: 'beanie', c: 0xc3353a, pom: 0xd8484a, ties: 1 }, top: { s: 'parka', c: 0x4a78ad, long: 0.26, fur: 1, trim: 0xd8bd9c, cuff: 0xd8bd9c, collar: 0xd8bd9c, wide: 1.2, btn: 0xc9ccd2, line: 0x3a628f, pocket: 1, flare: 0.02 }, gloves: 0xc33a3d, legs: { c: 0x3d6187 }, boots: { c: 0x75452f, tall: 1, lace: 0xe8dcc8, sole: 0xe8dcc8 } },
      { id: 'dusk_miner', name: 'Ice miner', skin: 0xe8a078, hair: { s: 'short', c: 0xe4e2e0 }, brow: { c: 0x4a5a80, w: 1.2 }, hat: { s: 'cap', c: 0x4a6aa4, lamp: 0xfff0b8, strap: 0x44424a }, top: { s: 'parka', c: 0x77787f, long: 0.3, collar: 0x7f8088, col: 'puff', cuff: 0x9a9ba2, cuffW: 0.022, trim: 0x9a9ba2, wide: 1.15, btn: 0xc9ccd2, line: 0x5f6067, pocket: 1, flare: 0.022, pat: { s: 'frost', c: 0xe8f2fc } }, gloves: 0x4c484c, legs: { c: 0x55555c }, boots: { c: 0x70483a, tall: 1, lace: 0xe8dcc8 }, prop: 'icepick', propC: [0x9a6440, 0xc4ccd2] },
      { id: 'dusk_trader', name: 'Fur trader', skin: 0xd88e64, hair: { s: 'braid', c: 0x3f2c2c, tie: 0x2f9a9a }, top: { s: 'coat', c: 0xded4d2, long: 0.56, fur: 2, cuff: 0xe8dfdc, wide: 1.2, flare: 0.034, line: 0xbdb0ae, pat: { s: 'fur', c: 0xb8aaa8, k: 0.45 } }, neck: { s: 'wrap', c: 0x2f9696, r: 0.05, tail: 1 }, satchel: { c: 0x8a4a34, strap: 0x7a4230, k: 1.35, w: 1.3, a: 35 }, gloves: 0x54403c, legs: { c: 0x6a4a3c }, boots: { c: 0x7a4632, tall: 1, lace: 0xd8c4b0 } },
      { id: 'dusk_warden', name: 'Warden', h: 1.03, skin: 0xf0a880, hair: { s: 'swept', c: 0xf0eeec }, brow: { c: 0xf0eeec, a: 0.5, w: 1.5 }, frown: 1, top: { s: 'coat', c: 0x2f3a60, long: 0.62, lapel: 0x27304f, cuff: 0x39456e, cuffW: 0.02, wide: 1.15, btn: 0xd0d4da, line: 0x232b48, pocket: 1, flare: 0.032 }, neck: { s: 'wrap', c: 0xf2a02c, r: 0.04, end: 1 }, gloves: 0x6b625c, legs: { c: 0x2a3150 }, boots: { c: 0x70483a, tall: 1, lace: 0xd8c4b0 } },
      { id: 'dusk_kid', name: 'Snow kid', build: 'kid', h: 0.84, skin: 0xf4b088, blush: 0xf06a5a, hair: { s: 'swept', c: 0xd0683a }, eyes: 'shut', hat: { s: 'beanie', c: 0x7d5a92, c2: 0x7d7488, pom: 0x8a66a0 }, top: { s: 'parka', c: 0x6a4c86, hem: 0.235, puff: 1, collar: 0x735490, col: 'puff', cuff: 0x5c4076, line: 0x54396e }, gloves: 0x5c4478, legs: { c: 0x5f447a }, boots: { c: 0x6a4a80, tall: 1, lace: 0xf0ecf4, sole: 0xece6ee }, prop: 'sled', propC: [0xc8925a, 0xa8703e] },
      { id: 'dusk_elder', name: 'Shawl elder', h: 0.95, skin: 0xf0a880, hair: { s: 'bun', c: 0xc4c4cc }, brow: { c: 0xd8d8dc, w: 1.3, a: 0.2 }, frown: 1, top: { s: 'robe', c: 0x3f5a8c, long: 0.86, wide: 1.2, flare: 0.04, cuff: 0xa09aa4 }, cape: { c: 0x988c8c, y: 0.375, open: 0.0, spread: 0.22, w: 0.07, fringe: 0xb0a4a2, clasp: 0x887c7c }, neck: { s: 'wrap', c: 0xa09494, r: 0.062 }, legs: { c: 0x3a4c74 }, boots: { c: 0x5f4034 }, prop: 'cane', propC: [0xa8683c] },
      { id: 'dusk_padcrew', name: 'Pad crew', skin: 0xf0a880, hair: { s: 'short', c: 0x5a4034 }, hat: { s: 'ushanka', c: 0xe08a3c, c2: 0xb08a6c, y: 0.05 }, brow: { a: 0.2 }, top: { s: 'parka', c: 0xf0801e, long: 0.2, collar: 0xe87818, cuff: 0xe87818, stripe: 0xf6efc4, stripeW: 0.0165, stripes: [0.075], wide: 1.12, flare: 0.022, line: 0xc8c4c0 }, gloves: [0xc23a40, 0x6d7a9c], legs: { c: 0xe86f18 }, boots: { c: 0x5f5250, tall: 1, lace: 0xf0ece8, sole: 0xe8e2dc } },
      { id: 'dusk_keeper', name: 'Greenhouse keeper', skin: 0xd88e64, hair: { s: 'short', c: 0x8a7c74 }, brow: { c: 0xd0ccc4, w: 1.3 }, hat: { s: 'cap', c: 0x3f7046 }, top: { s: 'parka', c: 0x30603a, long: 0.2, puff: 1, cuff: 0x93c496, cuffW: 0.02, trim: 0x93c496, line: 0x9ccca0, pocket: 1, flare: 0.022 }, neck: { s: 'wrap', c: 0xa4dcc0, r: 0.042, end: 1 }, gloves: 0x5a4238, legs: { c: 0x2a4c30 }, boots: { c: 0xb0583a, tall: 1, lace: 0xf0e0d0 }, prop: 'can', propC: [0xa8adb2, 0xbcc0c4] },
      { id: 'dusk_walker', name: 'Night walker', skin: 0xc97a58, hat: { s: 'hood', c: 0x35303f, c2: 0x282430 }, brow: { a: 0.2, c: 0x8a7a80 }, top: { s: 'robe', c: 0x6a3fa0, long: 0.84, wide: 1.2, cuff: 0xc4c8d8, sleeve: 0x4a4458, flare: 0.03, pat: { s: 'spark', c: 0xe6c8ff, k: 0.75 } }, cape: { c: 0x3a3546, y: 0.1, w: 0.005, open: 0.012, spread: 0.2, clasp: 0x1c1a24 }, legs: { c: 0x3a3546 }, boots: { c: 0x5a3a34 }, prop: 'lantern', propC: [0x4a4a5c, 0xb4ecff] },
    ],
    vesper: [
      { id: 'vesper_farmer', name: 'Terrace farmer', skin: 0xc97a4c, hair: { s: 'short', c: 0x4a2c20 }, brow: { a: 0.4, w: 1.2 }, frown: 1, hat: { s: 'straw', cone: 1, c: 0x6f9632, band: 0x567a26, w: 0.24, rag: 0.035, pat: { s: 'leaf', c: 0x3c6020, k: 0.8 } }, top: { s: 'tunic', c: 0xeee0c0, long: 0.42, short: 1, flare: 0.026, cuff: 0xe0cfa8 }, belt: { c: 0x8aa04a, y: 0.315, h: 0.015, sash: 1 }, marks: [['f', 0.004, 0.06, 0.007, 0.034, 0x6a8f34], ['f', -0.016, 0.075, 0.013, 0.008, 0x7fa63c], ['f', 0.024, 0.058, 0.013, 0.008, 0x7fa63c], ['f', -0.014, 0.04, 0.013, 0.008, 0x7fa63c]], legs: { c: 0xd8c49a, short: 1, sock: 0xc97a4c }, boots: { c: 0x6a3f2c, bare: 1, sole: 0x6a3f2c } },
      { id: 'vesper_cutter', name: 'Crystal cutter', skin: 0xc97a4c, hair: { s: 'short', c: 0x33261f }, brow: { a: 0.35, w: 1.2 }, frown: 1, hat: { s: 'cap', c: 0x352a2a, bill: 0x9c182a, band: 0xa01a2c, g: 0.85 }, top: { s: 'coat', c: 0x3c3534, hem: 0.27, open: 0.034, shirt: 0xe2b48a, short: 1, cuff: 0x2e2827, collar: 0x3c3534, g: 0.6, btn: 0x6a6260 }, pendant: 0xffdcd0, belt: { c: 0x2e2827, b: 0xc0c0c0, h: 0.016, y: 0.29 }, gloves: 0x352e2d, gaunt: { c: 0x352e2d, k: 0.7, g: 0.5 }, legs: { c: 0x4a4240 }, boots: { c: 0x4f342a, tall: 1 } },
      { id: 'vesper_trader', name: 'Trader', skin: 0xc9784c, hair: { s: 'braid', c: 0x3f271f }, flower: 0xd3282b, brow: { a: 0.2 }, top: { s: 'robe', c: 0x2f8793, long: 0.72, wide: 1.4, flare: 0.045, cuff: 0x256e79, collar: 0x36929e }, satchel: { c: 0xb5743f, strap: 0x9a5c36 }, legs: { c: 0x4e3a30 }, boots: { c: 0x6b4430 } },
      { id: 'vesper_captain', name: 'Captain', h: 1.03, skin: 0xd88a5c, hair: { s: 'crop', c: 0x8a4c2c }, brow: { a: 0.5, w: 1.4, c: 0x6a3a22 }, frown: 1, top: { s: 'coat', c: 0xae2330, long: 0.42, collar: 0xae2330, col: 'stand', wide: 1.1, flare: 0.028, frog: 0x2e2828, frogs: 1, g: 0.45 }, epaul: 0x3c3636, belt: { c: 0x3a3230, b: 0xb8b8b6, h: 0.018, y: 0.318 }, gloves: 0x35302f, gaunt: { c: 0x35302f, k: 1, g: 0.5 }, legs: { c: 0x3a302e }, boots: { c: 0x3a2c28, tall: 1, cuff: 0x7a2a28 } },
      { id: 'vesper_kid', name: 'Vine kid', build: 'kid', h: 0.84, skin: 0xd98556, hair: { s: 'spiky', c: 0x8a4a2b }, brow: { a: 0.1 }, top: { s: 'tunic', c: 0x6f9a35, long: 0.14, collar: 0x7fab40, cuff: 0x83ad48, roll: 1, flare: 0.018, wide: 1.2 }, belt: { c: 0x7a4c2c, y: 0.3, o: -0.003 }, legs: { c: 0xd03a30, short: 1, sock: 0xd98556 }, boots: { c: 0x6a4130 }, prop: 'crystal' },
      { id: 'vesper_elder', name: 'Shaman elder', h: 0.97, skin: 0xd08458, hair: { s: 'twin', c: 0xf2ece0, tie: 0xe8dcc8 }, brow: { c: 0xf4efe6, a: 0.35, w: 1.6 }, frown: 1, top: { s: 'robe', c: 0x62742f, long: 0.88, open: 0.02, wide: 1.5, flare: 0.045, cuff: 0x5f7230, edge: 0x5f7230, pat: { s: 'smudge', c: 0x7d9634, k: 0.7 } }, skirt: { c: 0x8a7a38, long: 0.84 }, cape: { c: 0x6a7e34, y: 0.45, w: 0.02, open: 0.0, spread: 0.3, clasp: 0xa87850, feather: 0xb88460 }, belt: { c: 0x8a4e34, y: 0.33, sash: 1 }, legs: { c: 0x5a5a30 }, boots: { c: 0x5a3a2c }, prop: 'wand', propC: [0x7a4630, 0xffd0a0] },
      { id: 'vesper_docktech', name: 'Dock tech', skin: 0xd88a5c, hair: { s: 'swept', c: 0x84482c }, brow: { a: 0.3, w: 1.2 }, frown: 1, headset: [0xb8744a, 0x3c3432], top: { s: 'shirt', c: 0x6c7030, collar: 0xc93a30, line: 0xc93a30, lineW: 0.0115, roll: 1, cuff: 0xc93a30, cuffW: 0.02 }, marks: [['f', -0.062, 0.03, 0.025, 0.022, 0x5c6028], ['f', 0.062, 0.03, 0.025, 0.022, 0x5c6028], ['L', 0, 0.035, 0.02, 0.016, 0xc93a30], ['R', 0, 0.035, 0.02, 0.016, 0xc93a30]], belt: { c: 0x4a3c34, b: 0xc0c0bc, h: 0.016 }, kit: { c: 0x7a4634, a: [-55, 55], tool: 0xaeb4b8, k: 0.95 }, legs: { c: 0x6c7030, pocket: 1 }, boots: { c: 0x5f3a2c, tall: 1, cuff: 0xc93a30 } },
      { id: 'vesper_keeper', name: 'Orchard keeper', skin: 0xc97a4c, hair: { s: 'short', c: 0x6a3a26 }, brow: { a: 0.35, w: 1.2 }, frown: 1, hat: { s: 'straw', c: 0xdca548, band: 0x7a4c30, w: 0.262 }, top: { s: 'shirt', c: 0xe8b83c, roll: 1, cuff: 0xf0c650, cuffW: 0.018, collar: 0xe8b83c }, apron: 0x6e4029, apronW: 0.105, legs: { c: 0x5f4030 }, boots: { c: 0x6a4030 }, prop: 'basket', propC: [0xc8954a] },
      { id: 'vesper_ranger', name: 'Ranger', skin: 0xc97a4c, hair: { s: 'short', c: 0x4a2c20 }, hat: { s: 'hood', c: 0x506c2e, c2: 0x5f7c36 }, brow: { a: 0.35, w: 1.2 }, frown: 1, top: { s: 'coat', c: 0x5a3f30, hem: 0.25, roll: 1, cuff: 0x4a3226 }, cape: { c: 0x506c2e, y: 0.4, w: 0.02, open: 0.0, spread: 0.25, clasp: 0xb0a8a0 }, cross: { c: 0x8a5234, two: 1 }, gaunt: { c: 0x74452f, k: 0.75, end: 0.85, rim: 0x5a3424 }, belt: { c: 0x8a5234, b: 0xc8c4bc, h: 0.017, y: 0.29 }, kit: { c: 0xc88a3c, c2: 0x6f8a3c, a: [-55, 55], k: 1.05 }, bow: 0xa8603a, legs: { c: 0x4f3a2e }, boots: { c: 0x8a5438, tall: 1, cuff: 0x74452f } },
    ],
    selene: [
      { id: 'selene_grower', name: 'Dome crew', skin: 0xf0b48c, hair: { s: 'short', c: 0x6a432e }, hat: { s: 'helmet', c: 0xf1efe9, c2: 0x8c7d70, c3: 0x8fc29a }, top: { s: 'suit', c: 0xf0ede6, puff: 1, smooth: 1, collar: 0xe4e1d8, vee: 0, cuff: 0x8fc29a, line: 0x8fc29a, lineW: 0.012, g: 0.45 }, badge: [0xe4e1d8, 0x79b78a], belt: { c: 0x8fc29a, h: 0.009 }, gloves: 0x8fbf9b, legs: { c: 0xf0ede6 }, boots: { c: 0xeae6dc, sole: 0x8c7d70 }, pack: 0xe6e3db },
      { id: 'selene_driller', name: 'Drill operator', skin: 0xe8a478, hair: { s: 'sides', c: 0x8c8478, top: 1 }, brow: { c: 0x7c746a, w: 1.3 }, beard: { s: 'goatee', c: 0x9c948a }, top: { s: 'suit', c: 0xf0701e, puff: 1, smooth: 1, collar: 0xf0701e, col: 'ring', colLine: 0x5a4a42, cuff: 0x5a4a42, line: 0xf0ece2, lineW: 0.013, g: 0.3 }, badge: [0x6a5c50, 0xf0b83a], marks: [['l', 0.008, 0.01, 0.024, 0.03, 0x5a4a42], ['r', -0.008, 0.01, 0.024, 0.03, 0x5a4a42], ['L', 0, 0.02, 0.022, 0.02, 0x6a5a50]], gloves: 0x54443c, legs: { c: 0xf0701e }, boots: { c: 0x5f4838, tall: 1 }, prop: 'helm', propC: [0xf0701e, 0xe8651a, 0x3a2624] },
      { id: 'selene_quarter', name: 'Quartermaster', skin: 0xf0b088, hair: { s: 'bun', c: 0x8f4f32 }, brow: { a: 0.15 }, top: { s: 'coat', c: 0x74695c, hem: 0.27, lapel: 0x857a6c, collar: 0xf0ece4, cuff: 0xd0ccc4, cuffW: 0.012 }, bibV: 0xf4f0ea, tie: 0x33302e, belt: { c: 0xc8c4bc, h: 0.0095, y: 0.29 }, marks: [['f', -0.062, 0.082, 0.011, 0, 0xf0c232], ['f', 0.062, 0.082, 0.011, 0, 0xf0c232], ['L', 0, 0.04, 0.012, 0.022, 0xd0344a]], gloves: 0x6a6056, legs: { c: 0x6a5f53, stripe: 0xd0ccc4 }, boots: { c: 0x84725f }, prop: 'slate', propC: [0xb8b4ac, 0x7a7264, 0xe4e2dc] },
      { id: 'selene_commander', name: 'Commander', h: 1.03, skin: 0xf0b088, hair: { s: 'swept', c: 0xbab2a8 }, brow: { c: 0xc8c0b6, w: 1.3, a: -0.1 }, top: { s: 'coat', c: 0x2f3550, hem: 0.262, collar: 0x8ab4e4, col: 'stand', cuff: 0x9ac0ec, cuffW: 0.022, line: 0x222740 }, marks: [['f', 0.062, 0.05, 0.022, 0.0065, 0xf0d060], ['f', -0.06, 0.012, 0.025, 0.024, 0x272c44], ['f', 0.06, 0.012, 0.025, 0.024, 0x272c44], ['L', 0, 0.03, 0.013, 0.016, 0xf0c840], ['R', 0, 0.02, 0.026, 0.009, 0xd8d8dc], ['L', 0.0, 0.004, 0.026, 0.007, 0xd8d8dc]], belt: { c: 0x3a332f, b: 0xc8c4bc, h: 0.017, y: 0.29 }, gloves: 0x3c4056, legs: { c: 0x2c3148 }, boots: { c: 0x54443c } },
      { id: 'selene_kid', name: 'Moon kid', build: 'kid', h: 0.86, skin: 0xf4b48c, hair: { s: 'swept', c: 0xa04e28, tuft: 1 }, brow: { a: -0.3 }, freckles: 0xb8623c, top: { s: 'suit', c: 0xf2efe8, puff: 1, smooth: 1, collar: 0xf4f1ea, col: 'ring', cuff: 0x3f78cc, band: 0x3f78cc, g: 0.4 }, badge: [0xf2c22e, 0x3f98d8], belt: { c: 0x3f78cc, b: 0xb8c0b8, h: 0.014 }, gloves: 0x6e655e, legs: { c: 0xf2efe8, side: 0x3f78cc }, boots: { c: 0x74685e }, prop: 'helm', propC: [0xf4f1ea, 0x3f78cc, 0x2c2624] },
      { id: 'selene_elder', name: 'Old astronaut', h: 0.97, skin: 0xf0b088, hair: { s: 'sides', c: 0xf2efe8, top: 1 }, brow: { c: 0xf4f2ec, w: 1.6, a: -0.25 }, beard: { s: 'full', c: 0xf6f3ec }, top: { s: 'suit', c: 0xe4d6b8, puff: 1, smooth: 1, collar: 0x6a5c50, cuff: 0xd0bf9c, line: 0xf0e6d0, lineW: 0.012, g: 0.2, pat: { s: 'smudge', c: 0xb89c74, k: 0.5 } }, marks: [['f', -0.07, 0.025, 0.026, 0, 0x34466c, 0x7f9ac0], ['f', 0.066, 0.05, 0.026, 0.015, 0x3f7a8c, 0xe8b840], ['f', 0.064, 0.005, 0.02, 0, 0xd8483a, 0xf4efe4], ['f', -0.066, -0.048, 0.015, 0, 0x3a7ab8], ['f', 0.07, -0.048, 0.015, 0, 0x3a7ab8], ['R', 0, 0.035, 0.02, 0.018, 0xcf4438], ['L', 0, 0.035, 0.02, 0.018, 0xe0dcd8, 0xd87a88], ['r', 0, 0.015, 0.028, 0.03, 0x877660], ['l', 0, 0.015, 0.028, 0.03, 0x9a8a72]], gloves: 0x9c8c78, legs: { c: 0xe4d6b8, pat: { s: 'smudge', c: 0xb89c74, k: 0.5 } }, boots: { c: 0x8a745e }, prop: 'cane', propC: [0xe8702c, 0x6a5c50] },
      { id: 'selene_padcrew', name: 'Pad crew', skin: 0xb8693f, hair: { s: 'swept', c: 0x43302a }, headset: [0xe8e4dc, 0x3c3634], top: { s: 'coat', c: 0xf4c414, hem: 0.245, line: 0x857668, shirt: 0x857668, collar: 0xf4c414, stripe: 0xf4f0e6, stripeW: 0.0165, stripes: [0.03, 0.09], cuff: 0xf4f0e6, cuffW: 0.02 }, gloves: 0x84735f, legs: { c: 0x85745f }, boots: { c: 0x85705c } },
      { id: 'selene_botanist', name: 'Botanist', skin: 0xf0b088, hair: { s: 'short', c: 0xb0683a }, brow: { a: -0.2 }, goggles: { ski: 1, c: 0xd8d2c8, strap: 0x84725f, lens: 0xc08a5c }, top: { s: 'coat', c: 0xa6cc8c, long: 0.5, open: 0.034, shirt: 0xf2eee6, lapel: 0x98c07e, cuff: 0x98c07e, pocket: 1, flare: 0.028 }, gloves: 0xa8988a, legs: { c: 0xf0ece2 }, boots: { c: 0xf0ece4, sole: 0x9c8c7c }, prop: 'sprout', propC: [0xc8552f, 0x86cc3c] },
      { id: 'selene_surveyor', name: 'Surveyor', skin: 0x26282c, blush: 0x26282c, visor: [0x1e2226, 0x5ff0ff], hat: { s: 'helmet', c: 0xb4aea6, c2: 0x7c766e, c3: 0x9ca6a8 }, top: { s: 'suit', c: 0xb0a99f, puff: 1, smooth: 1, collar: 0x8a847a, vee: 0, cuff: 0xc4beb4, cuffW: 0.018, line: 0x958e84, g: 0.7 }, harness: 0x8a5438, badge: [0xc4beb4, 0x4a4640], gloves: 0xa49d93, legs: { c: 0xb0a99f }, boots: { c: 0xa8a198, sole: 0x6a645c }, pack: 0xd8d4cc, mast: [0xc8c4bc, 0x6ce8f4] },
    ],
  };
  // Who lives aboard the stations. Every resident has a look of their own; hands are the nameless ones.
  const CREW = [
    // the residents of content/residents.js
    { id: 'crew_brek', name: 'Brek', build: 'stout', head: 0.86, weathered: 1, stubble: 0x4a4644, skin: 0xa8684a, scar: [0.05, 0.075, 0.09, -0.03], hair: { s: 'crop', c: 0x8b8b8e }, brow: { a: 0.6, w: 1.6, c: 0x5a5552 }, frown: 1, top: { s: 'jacket', c: 0x35363a, shirt: 0xa04e22, collar: 0x3c3d42, lapel: 0x3c3d42, open: 0.04, cuff: 0x2a2b2e, pocket: 1, pat: { s: 'smudge', c: 0x6a3820, k: 0.6 } }, harness: 0x4a3020, belt: { c: 0x4a3a30, b: 0xb59a60 }, gloves: 0x4a382c, legs: { c: 0x3a3632, pocket: 1, pat: { s: 'smudge', c: 0x1c1815, k: 0.6 } }, boots: { c: 0x3a2a22, tall: 1 } },
    { id: 'crew_voss', name: 'Voss', build: 'stout', h: 1.2, head: 0.88, weathered: 1, skin: 0x6b6468, blush: 0x5a4a50, eyes: 0xff9a2c, scar: [-0.09, 0.05, -0.05, -0.05, 0x9a8c8c], brow: { a: 0.6, w: 1.8, c: 0x4c464a }, frown: 1, top: { s: 'coat', c: 0x5a231e, long: 0.5, flare: 0.03, collar: 0xb8ac8c, col: 'stand', cuff: 0x40181a, edge: 0x8c7f66, pat: { s: 'smudge', c: 0x2a1210, k: 0.6 } }, cross: { c: 0x4a2e22, two: 1 }, epaul: 0xb0a585, gaunt: { c: 0xa89c80, k: 0.85, rim: 0xc0b490 }, belt: { c: 0x4a3022, b: 0xc0b490, h: 0.02 }, gloves: 0x47403f, legs: { c: 0x2f2827 }, boots: { c: 0x8c8068, tall: 1, sole: 0x3a2c28 } },
    { id: 'crew_hobb', name: 'Hobb', build: 'stout', head: 0.88, weathered: 1, skin: 0xd08a64, blush: 0xc04a34, brow: { a: -0.15, w: 1.5, c: 0xb0501e }, beard: { s: 'full', c: 0xb8521c }, top: { s: 'shirt', c: 0x8c2a20, roll: 1, cuff: 0x7a231b, collar: 0x7a231b, pat: { s: 'smudge', c: 0x4a1712, k: 0.5 } }, apron: 0x8a7654, apronPat: { s: 'smudge', c: 0x4c3a26, k: 0.75 }, legs: { c: 0x34302e }, boots: { c: 0x3e2a20 }, prop: 'glass', propC: [0xb8c4a8, 0xa89a7c] },
    { id: 'crew_tolva', name: 'Tolva', build: 'slim', head: 0.9, weathered: 1, skin: 0x7a4a30, scar: [-0.075, -0.01, -0.04, -0.045], hair: { s: 'braid', c: 0x9a9690 }, hat: { s: 'cap', c: 0x5c4630 }, brow: { a: 0.25, w: 1.2, c: 0x6a6460 }, frown: 1, top: { s: 'suit', c: 0x9a7c50, side: 0x6a4e32, collar: 0x5c4630, cuff: 0x5c4630, cuffW: 0.018, pat: { s: 'smudge', c: 0x5a4228, k: 0.6 } }, neck: { s: 'scarf', c: 0x9a2a1e }, belt: { c: 0x3c2a1e, b: 0xa08850 }, gloves: 0x4a3626, legs: { c: 0x927448, pocket: 1, pat: { s: 'smudge', c: 0x4a3722, k: 0.6 } }, boots: { c: 0x3a2a20, tall: 1 }, pouch: 0x5a3c26 },
    { id: 'crew_jory', name: 'Jory', build: 'slim', head: 0.97, skin: 0xe8ac84, freckles: 0xa85a36, hair: { s: 'tousled', c: 0xcaa050 }, hat: { s: 'goggles', c: 0x8a6a3c, strap: 0x4a3020 }, brow: { a: -0.35 }, top: { s: 'coat', c: 0x324a68, long: 0.33, flare: 0.03, shirt: 0xb0a488, collar: 0x7a6a50, lapel: 0x7a6a50, open: 0.04, cuff: 0x283c55, pocket: 1, pat: { s: 'smudge', c: 0x1c2836, k: 0.55 } }, belt: { c: 0x4a3428, b: 0x9a8858 }, legs: { c: 0x4a4238, pocket: 1 }, boots: { c: 0x46301f, tall: 1, lace: 0x8a6a40 } },
    // those who work and drink there
    { id: 'hand_welder', name: 'Welder', build: 'stout', head: 0.85, weathered: 1, stubble: 0x2a1c14, skin: 0xa0603e, goggles: { c: 0x5c4a34, strap: 0x2c201a, lens: 0x3a4a3a }, frown: 1, hair: { s: 'crop', c: 0x2a1c16 }, top: { s: 'shirt', c: 0x7a7058, roll: 1, cuff: 0x6a6048, collar: 0x6a6048, pat: { s: 'smudge', c: 0x2c261e, k: 0.8 } }, apron: 0x4a2f20, gloves: 0x5a3a24, legs: { c: 0x34302c }, boots: { c: 0x2c211b, tall: 1 } },
    { id: 'hand_rigger', name: 'Rigger', build: 'slim', head: 0.88, weathered: 1, skin: 0x5c3826, scar: [0.03, 0.03, 0.085, -0.045], brow: { a: 0.4, w: 1.3 }, hat: { s: 'beanie', c: 0x6a3420 }, hair: { s: 'short', c: 0x1c1410 }, top: { s: 'shirt', c: 0x3a4c48, roll: 1, cuff: 0x2f3f3c, collar: 0x2f3f3c, pat: { s: 'smudge', c: 0x161c1a, k: 0.7 } }, harness: 0x8a5a2c, gloves: 0x3a2a1e, legs: { c: 0x584a34, pocket: 1, pat: { s: 'smudge', c: 0x2a2218, k: 0.7 } }, boots: { c: 0x33241b, tall: 1 } },
    { id: 'hand_loader', name: 'Loader', build: 'stout', head: 0.84, weathered: 1, stubble: 0x6a4a34, skin: 0xc08a68, hair: { s: 'sides', c: 0x6a4a34 }, brow: { a: 0.5, w: 1.5 }, frown: 1, top: { s: 'jacket', c: 0x5a4a2c, shirt: 0x6a6860, collar: 0x4a3c24, lapel: 0x4a3c24, open: 0.03, cuff: 0x4a3c24, pat: { s: 'smudge', c: 0x241d12, k: 0.7 } }, belt: { c: 0x2c2018, b: 0x8a7a50 }, legs: { c: 0x3c3a38 }, boots: { c: 0x2e221b } },
    { id: 'hand_gambler', name: 'Card player', build: 'slim', head: 0.88, weathered: 1, skin: 0xc49070, beard: { s: 'goatee', c: 0x2c2420 }, brow: { a: 0.35, w: 1.2 }, hat: { s: 'brim', c: 0x2e2622, band: 0x7a2a1c, w: 0.21 }, hair: { s: 'short', c: 0x2c2420 }, top: { s: 'coat', c: 0x2f2a30, long: 0.42, shirt: 0x8a7c60, collar: 0x26222a, lapel: 0x26222a, open: 0.035, cuff: 0x26222a, pat: { s: 'smudge', c: 0x141214, k: 0.5 } }, legs: { c: 0x2c2826 }, boots: { c: 0x241b17, tall: 1 } },
    { id: 'hand_smuggler', name: 'Card player', build: 'slim', head: 0.88, weathered: 1, skin: 0x8a5a3c, scar: [-0.03, 0.08, -0.07, -0.02], brow: { a: 0.45, w: 1.1 }, frown: 1, hair: { s: 'swept', c: 0x3a1c14 }, top: { s: 'jacket', c: 0x5c3022, shirt: 0x403c38, collar: 0x7a6a50, lapel: 0x7a6a50, open: 0.035, cuff: 0x47241a, pat: { s: 'smudge', c: 0x26120c, k: 0.6 } }, cross: { c: 0x3a281c }, belt: { c: 0x2a1e18, b: 0xa08a50 }, legs: { c: 0x38342c, pocket: 1 }, boots: { c: 0x2c1f18, tall: 1 } },
    { id: 'hand_miner', name: 'Miner', build: 'stout', head: 0.84, weathered: 1, skin: 0x9a6a4c, beard: { s: 'long', c: 0x5c5048 }, brow: { a: 0.3, w: 1.6, c: 0x5c5048 }, hat: { s: 'hard', c: 0x7a5a24, lamp: 0xffe0a0, strap: 0x3a2c22 }, hair: { s: 'short', c: 0x5c5048 }, top: { s: 'shirt', c: 0x54483c, roll: 1, collar: 0x463c32, cuff: 0x463c32, pat: { s: 'smudge', c: 0x1e1a16, k: 0.9 } }, cross: { c: 0x4a3020, two: 1 }, legs: { c: 0x3a332c }, boots: { c: 0x2a201a, tall: 1 } },
    { id: 'hand_organist', name: 'Organist', build: 'slim', head: 0.9, weathered: 1, skin: 0xb87a58, beard: { s: 'short', c: 0xa8a098 }, hair: { s: 'sides', c: 0xa8a098, top: 1 }, brow: { a: -0.2, w: 1.5, c: 0xa8a098 }, top: { s: 'coat', c: 0x3c2c3a, long: 0.42, shirt: 0xa89a7c, collar: 0x2e222c, lapel: 0x2e222c, open: 0.03, cuff: 0x2e222c }, legs: { c: 0x2c2628 }, boots: { c: 0x221a18 } },
    { id: 'hand_trader', name: 'Stall keeper', build: 'stout', head: 0.86, weathered: 1, skin: 0xb07a50, hat: { s: 'wrap', c: 0x8a5a24 }, brow: { a: 0.1, w: 1.3 }, beard: { s: 'short', c: 0x3a2a22 }, top: { s: 'robe', c: 0x5a4a30, long: 0.5, collar: 0x7a2e20, cuff: 0x7a2e20, pat: { s: 'smudge', c: 0x2c2416, k: 0.6 } }, belt: { c: 0x6a2a1c, b: 0x9a8448 }, pouch: 0x4a3020, legs: { c: 0x3a3228 }, boots: { c: 0x33251c } },
    { id: 'hand_buyer', name: 'Trader', build: 'slim', head: 0.89, weathered: 1, skin: 0xd8a07c, hair: { s: 'bun', c: 0x5a3a2a }, brow: { a: 0.3 }, frown: 1, top: { s: 'coat', c: 0x4a5a40, long: 0.42, shirt: 0x8c8064, collar: 0x3a4832, lapel: 0x3a4832, open: 0.03, cuff: 0x3a4832, pat: { s: 'smudge', c: 0x20281a, k: 0.55 } }, neck: { s: 'scarf', c: 0x6a4a2a }, satchel: { c: 0x5a3a24 }, legs: { c: 0x3c3630 }, boots: { c: 0x2e211a, tall: 1 } },
    { id: 'hand_clerk', name: 'Storekeeper', build: 'slim', head: 0.9, weathered: 1, skin: 0xc48c68, goggles: { c: 0xa08040, strap: 0x3a281c, lens: 0xc0a060 }, hair: { s: 'swept', c: 0x6a5a4c }, brow: { a: 0.2 }, top: { s: 'shirt', c: 0x6a5a40, roll: 1, collar: 0x5a4c36, cuff: 0x2c2826, pat: { s: 'smudge', c: 0x32291c, k: 0.5 } }, apron: 0x3a4a44, legs: { c: 0x302c2a }, boots: { c: 0x2a1f19 } },
    { id: 'hand_stoker', name: 'Stoker', build: 'stout', head: 0.84, weathered: 1, stubble: 0x1c1612, skin: 0x8a5438, neck: { s: 'scarf', c: 0x7a2418 }, brow: { a: 0.5, w: 1.5, c: 0x1c1410 }, frown: 1, hair: { s: 'crop', c: 0x1c1410 }, top: { s: 'shirt', c: 0x6a6458, roll: 1, collar: 0x5a5448, cuff: 0x5a5448, pat: { s: 'smudge', c: 0x151210, k: 0.95 } }, cross: { c: 0x3c281c, two: 1 }, gloves: 0x33261c, legs: { c: 0x2a2624 }, boots: { c: 0x1f1815, tall: 1 } },
    { id: 'hand_oiler', name: 'Oiler', build: 'slim', head: 0.89, weathered: 1, skin: 0x6a4430, hat: { s: 'cap', c: 0x2c3a3a }, goggles: { c: 0x8a6a34, strap: 0x33241a, lens: 0x8aa08a }, hair: { s: 'short', c: 0x18110e }, brow: { a: 0.15 }, top: { s: 'suit', c: 0x3a4a58, side: 0x2c3844, collar: 0x2c3844, cuff: 0x2c3844, pat: { s: 'smudge', c: 0x12161a, k: 0.85 } }, belt: { c: 0x4a3020, b: 0x9a8040 }, gloves: 0x33281f, legs: { c: 0x3a4a58, pat: { s: 'smudge', c: 0x12161a, k: 0.85 } }, boots: { c: 0x241b17, tall: 1 } },
  ];
  const LOOKS = { hero: HERO }, toolGap = {};
  for (const l of CREW) LOOKS[l.id] = l;
  for (const set in FOLK) FOLK[set].forEach((l, i) => { l.set = set; l.slot = 'abcdefghi'[i]; l.world = set[0].toUpperCase() + set.slice(1); LOOKS[l.id] = l; });
  // The look of a townsperson by art set and slot ('a'..'i' or 0..8); undefined when there is none.
  const look = (set, slot) => (FOLK[set] || [])[typeof slot === 'number' ? slot : 'abcdefghi'.indexOf(slot)];

  const clay = { clamp, lerp, ss, add, sub, mul, dot, cross, len, norm, ortho, qm, qr, qc, qx, qy, qz, qe, basis, smin, smax, ell, box, tor, tube, ring, lathe, rev, uni, cut, and, off, gem, slab, half, sym, at,
    hex, mix, sculptor, sculpt, geometry, skinned, mat4, BODY_PITCH, DEPTH, TILT, VIS };
  const revived = () => gpu ? gpu.revived : 0;                     // how often the context was lost and came back: other canvases lost their pixels too
  return { available, renderer, revived, clay, create: (look, o) => new Char(look, o), prepare, prepareStep, ready, keep, look, render, LOOKS, SETS: Object.keys(FOLK), CLIPS: Object.keys(CLIPS), DEPTH,
    sculptStats: (look, detail = 0.7) => { const s = sculpt(buildParts(look, frameOf(look)), detail); return { verts: s.pos.length / 3, tris: s.idx.length / 3 }; },
    // test hook: gap between the tool and a wide hat, hood or helmet, in figure heights (negative = it cuts the brim)
    brimGap: c => {
      if (!c.tool || c.toolS < 0.5) return 9; const hat = c.hatS || (c.hatS = buildParts(c.look, c.F).find(p => p.brim).s.f), v = (toolGap[c.tool] || (toolGap[c.tool] = sculpt(toolParts(c.tool), 0.7))).pos, T = c.toolM, M = c.m, o = B.head * 16, J = c.F.J.head; let d = 9;
      for (let i = 0; i < v.length; i += 3) { const w = [0, 1, 2].map(k => T[k] * v[i] + T[4 + k] * v[i + 1] + T[8 + k] * v[i + 2] + T[12 + k] - M[o + 12 + k]); d = min(d, hat(...[0, 1, 2].map(k => J[k] + M[o + k * 4] * w[0] + M[o + k * 4 + 1] * w[1] + M[o + k * 4 + 2] * w[2]))); }
      return d;
    },
    // test hook: drop or restore the WebGL context
    loseContext: on => { if (gpu) { const e = gpu.lose || (gpu.lose = gpu.r.getContext().getExtension('WEBGL_lose_context')); on ? e.loseContext() : e.restoreContext(); } } };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = CharRig;
