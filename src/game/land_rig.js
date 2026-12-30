// land_rig.js — open land under the turned camera of hall_view.js: its ground, and everything that stands on it, built in code.
//
// A stretch of land is plain data (tools/world_demo/patch.js shows one). plan(def) turns it into what walking, taps and the
// picture have in common and needs no DOM; stage(plan, scale) draws it. The picture is cut into squares of CH px: only those on
// the screen and a step around it exist, and a frame paints a quarter of one. A square holds the ground, the shadows on it and
// all that stands there; people are drawn over it, and over() lays whatever hides them on top again.
//
//   def   world, w, h     tiles; rows: one letter each, '^' the upper level, '=' a bridge, 'f' a field, anything else open ground
//         top             how high the upper level lies, units; stairs: [[x0, y0, x1, y1]], rising to the back
//         streams, paths  [half width, [x, y], ...] and [kind, half width, [x, y], ...] with kind 'dirt' or 'stone', in tiles
//         sight           [x0, y0, x1, y1]: the tiles the view may be on; rim: how far the land goes on past its edge, to be seen only
//         things          [piece, x, y, { turn, act, name, ... }]: x, y is the tile of its door, or its left front one;
//                         turn 1 faces down right (along x) instead of down left (along y)
//         woods           [[x0, y0, x1, y1, how thick 0..1, [pieces], room], ...]: grown by chance on free grass, `room` tiles off
//                         every way; pieces of the bank (reeds) grow in the water along it
//   plan  view, see, spot, rise, sight, top      as a hall's; solid(x, y), ground(x, y), boxes: one for each thing
//   PIECES[name]          { size: [along, deep], left, high, walk, model: a BldgRig id, or draw(kit, W, n) with `many` kinds }
//   GROUNDS[world]        the colours of its earth
const LandRig = (() => {
  'use strict';
  const { sin, cos, min, max, abs, sqrt, hypot, floor, ceil, round, PI, pow } = Math, TAU = PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, range = (n, f) => Array.from({ length: n }, (_, i) => f(i));
  const V = HallView.turned, { UNIT, TILE: T, U } = HallView, norm = v => { const l = hypot(...v) || 1; return v.map(q => q / l); }, rand = (i, k) => { let t = Math.imul(i * 73856093 ^ k * 19349663, 1274126177); t = Math.imul(t ^ t >>> 15, 1 | t); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const SUN = norm([-0.42, 1, 0.72]);   // towards the sun, in the scene: from the left of the screen and a little in front

  // ── the camera and the sun as a model turned by quarter turns sees them ──
  const turn = (v, q) => q ? [-v[2], v[1], v[0]] : v, VIEWS = [0, 1].map(q => ({ id: 'land' + q, right: turn(V.right, q), up: turn(V.up, q), eye: turn(V.eye, q), sun: turn(SUN, q), soft: 0.07 }));

  // ── the ground's colours ────────────────────────────────────────────────
  // grass: root, blade, dry blade, bloom · earth: light, dark · stone: three of the paving, its joints · rock: light, dark · soil · water: shallow, deep
  const GROUNDS = {
    mira: { grass: [0x23291a, 0x5b682f, 0x85784a, 0xe4d9ba], earth: [0x806548, 0x55402c], stone: [0x8d8373, 0x776c5f, 0x9b8d76, 0x4a3c2a], rock: [0x8b7a63, 0x54463a], soil: [0x5a3b26], water: [0x4c6a60, 0x17323a], blade: 0.125 },
  };

  // ── plan: the land as numbers ───────────────────────────────────────────
  const K = 4;                                                        // dots of the ground's map per tile
  function nearest(pts, x, y) { let d = 1e9; for (let i = 0; i < pts.length - 1; i++) { const [ax, ay] = pts[i], [bx, by] = pts[i + 1], dx = bx - ax, dy = by - ay, t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1); d = min(d, hypot(x - ax - dx * t, y - ay - dy * t)); } return d; }
  function plan(def) {
    const { w, h, rows, top = 1.2, stairs = [], rim = 0 } = def, code = (x, y) => rows[clamp(y, 0, h - 1)][clamp(x, 0, w - 1)], stair = (x, y) => stairs.find(q => x >= q[0] && y >= q[1] && x <= q[2] && y <= q[3]);
    const upper = (x, y) => code(x, y) === '^' && !stair(x, y), bridge = (x, y) => code(x, y) === '=', wet = (x, y) => !bridge(x, y) && !upper(x, y) && def.streams.some(([r, ...pts]) => nearest(pts, x + 0.5, y + 0.5) < r + 0.1);
    const kind = new Array(w * h), solid = new Uint8Array(w * h), i = (x, y) => y * w + x, spot = (x, y) => (y + 99) * 999 + x + 99, inside = (x, y) => x >= 0 && y >= 0 && x < w && y < h;
    const kindAt = (x, y) => {
      const up = upper(x, y), edge = up && [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1]].some(([a, b]) => !upper(x + a, y + b) && !stair(x + a, y + b)), way = def.paths.filter(([, r, ...pts]) => nearest(pts, x + 0.5, y + 0.5) < r).map(q => q[0]);
      return edge ? 'cliff' : wet(x, y) ? 'water' : bridge(x, y) || stair(x, y) || way.includes('stone') ? 'stone' : way.includes('dirt') ? 'dirt' : code(x, y) === 'f' ? 'field' : 'grass';
    };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const k = kind[i(x, y)] = kindAt(x, y); solid[i(x, y)] = +(k === 'cliff' || k === 'water'); }
    const list = def.things.slice(), held = new Set(); for (const [id, x, y, o = {}] of list) { const P = PIECES[id], [a, b] = P.size, r = max(a, b); for (let v = y - r; v <= y + r; v++) for (let u = x - r; u <= x + r; u++) held.add(spot(u, v)); }
    (def.woods || []).forEach(([x0, y0, x1, y1, thick, pieces, room = 0.8], n) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const k = spot(x, y), id = pieces[floor(rand(k, n + 40) * pieces.length)], bank = PIECES[id].bank; if (rand(k, n + 20) > thick || held.has(k) || kindAt(x, y) !== (bank ? 'water' : 'grass') || def.paths.some(([, r, ...pts]) => nearest(pts, x + 0.5, y + 0.5) < r + room)) continue;
      if (bank && ![[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => kindAt(x + a, y + b) === 'grass')) continue; held.add(k); list.push([id, x, y]);
    } });
    const things = list.map(([id, x, y, o = {}], n) => {
      const P = PIECES[id], [a, b] = P.size, left = P.left || 0, q = o.turn ? 1 : 0, x0 = q ? x - b + 1 : x - left, x1 = q ? x + 1 : x - left + a, y0 = q ? y - (a - left - 1) : y - b + 1, y1 = q ? y + left + 1 : y + 1, in_ = P.in || 0;
      const lift = upper(x, y) ? top : P.bank ? -0.2 : 0, box = { x0: x0 * T + in_, x1: x1 * T - in_, y0: y0 * T + in_, y1: y1 * T - in_, high: P.high || 0.6, lift, turn: q };
      if (!P.walk) for (let v = y0; v < y1; v++) for (let u = x0; u < x1; u++) if (inside(u, v)) solid[i(u, v)] = 1;
      const at = P.mid ? { x: (x0 + x1) / 2 * T, y: (y0 + y1) / 2 * T } : q ? { x: (x + 1) * T, y: (y + 0.5) * T } : { x: (x + 0.5) * T, y: (y + 1) * T };   // where the model's own middle lies
      return { id, n, o, P, q, at, box, many: P.joins ? [[1, 0], [-1, 0], [0, 1], [0, -1]].reduce((m, [a, b], k) => m + (list.some(q => q[0] === id && q[1] === x + a && q[2] === y + b) << k), 0) : o.kind === undefined ? floor(rand(n + 7, def.seed || 1) * (P.many || 1)) : o.kind, x0, y0, x1, y1, door: q ? [x + 1, y] : [x, y + 1] };
    });
    const rise = (x, y) => { const s = stair(floor(x), floor(y)); return s ? top * clamp((s[3] + 1 - y) / (s[3] + 1 - s[1]), 0, 1) : upper(floor(x), floor(y)) ? top : 0; }, floor_ = HallView.floor(V, (x, y) => rise(x / T, y / T), top);
    const fields = [], drift = []; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { if (kind[i(x, y)] === 'field') fields.push([x, y]); if (kind[i(x, y)] === 'water') for (const n of [1, 2]) { let best = null, bd = 9; for (const [, ...pts] of def.streams) for (let j = 0; j < pts.length - 1; j++) { const d = nearest([pts[j], pts[j + 1]], x + 0.5, y + 0.5); if (d < bd) { bd = d; best = norm([pts[j + 1][0] - pts[j][0], pts[j + 1][1] - pts[j][1]]); } } if (bd < 0.75) drift.push([x + rand(x * 40 + y, n), y + rand(y * 40 + x, n + 2), rand(x + y * 9, n + 4), ...best]); } }
    const s = def.sight, C = [[s[0], s[1]], [s[2], s[1]], [s[2], s[3]], [s[0], s[3]]].map(([x, y]) => V.to(x * T, y * T)), xs = C.map(p => p.x), ys = C.map(p => p.y);
    return { def, w, h, top, stairs, view: V, turned: true, x: 0, y: 0, see: floor_.see, spot: floor_.spot, rise, upper, wet, bridge, things, boxes: things.map(t => t.box), solid: (x, y) => !inside(x, y) || !!solid[i(x, y)], ground: (x, y) => inside(x, y) ? kind[i(x, y)] : 'cliff', zoom: 1.25, start: def.start, fields, drift, sight: { x0: min(...xs), x1: max(...xs), y0: min(...ys), y1: max(...ys) }, bounds: { x0: V.to(-rim * T, (h + rim) * T).x, x1: V.to((w + rim) * T, -rim * T).x, y0: V.to(-rim * T, -rim * T, top).y, y1: V.to((w + rim) * T, (h + rim) * T).y } };
  }
  // The same land as the shader reads it: how much earth, paving, water and upper level lies at each dot, 1/2 on the line between.
  function mapOf(P) {
    const { def } = P, rim = def.rim || 0, w = P.w + rim * 2, h = P.h + rim * 2, W = w * K, H = h * K, out = new Uint8Array(W * H * 4), ramp = d => clamp(0.5 + d / 2, 0, 1), at = (i) => (i + 0.5) / K - rim;
    const soft = test => { let a = new Float32Array(W * H), b = new Float32Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) a[y * W + x] = test(floor(x / K) - rim, floor(y / K) - rim) ? 1 : 0; for (let n = 0; n < 2; n++) for (const [dx, dy] of [[1, 0], [0, 1]]) { for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let s = 0; for (let k = -1; k <= 1; k++) s += a[clamp(y + dy * k, 0, H - 1) * W + clamp(x + dx * k, 0, W - 1)]; b[y * W + x] = s / 3; } [a, b] = [b, a]; } return a; };
    const up = soft(P.upper), deck = soft((x, y) => P.bridge(x, y));
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const X = at(x), Y = at(y), i = y * W + x; let dirt = 0, stone = 0, wet = 0;
      for (const [k, r, ...pts] of def.paths) { const v = ramp(r - nearest(pts, X, Y)); if (k === 'dirt') dirt = max(dirt, v); else stone = max(stone, v); }
      for (const [r, ...pts] of def.streams) wet = max(wet, ramp(r - nearest(pts, X, Y)));
      wet = min(wet, 1 - deck[i], 1 - up[i]); stone = max(stone, deck[i]); out.set([dirt * 255, stone * 255, wet * 255, up[i] * 255], i * 4);
    }
    for (const t of P.things) if (t.P.worn !== 0) for (let y = max(0, floor((t.y0 - 1 + rim) * K)); y < min(H, (t.y1 + 1 + rim) * K); y++) for (let x = max(0, floor((t.x0 - 1 + rim) * K)); x < min(W, (t.x1 + 1 + rim) * K); x++) {   // trodden bare where things stand
      const X = at(x), Y = at(y), i = (y * W + x) * 4; out[i] = max(out[i], ramp((t.P.worn || 0.35) - hypot(max(t.x0 - X, X - t.x1, 0), max(t.y0 - Y, Y - t.y1, 0))) * 250);
    }
    return { data: out, w: W, h: H };
  }

  // ── the ground's picture ────────────────────────────────────────────────
  // Each point of the picture is a line of sight: it comes down from the upper level until it meets rock, stairs, earth or water,
  // and on open ground once more through the grass. All noise is taken from the place on the land, so nothing repeats.
  const f = v => v.toFixed(5), rgb = c => [c >> 16 & 255, c >> 8 & 255, c & 255].map(v => pow(v / 255, 2.2)), A = V.right[0] * UNIT, B = -V.up[0] * UNIT, C = V.up[1] * UNIT, A1 = V.right[0], B1 = -V.up[0];
  const VERT = 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }';
  const FRAG = `
    precision highp float; precision highp int;
    uniform sampler2D uMap, uBeds; uniform vec2 uSize; uniform vec4 uRect; uniform float uTop, uBlade, uRim; uniform vec4 uStair[4]; uniform vec3 uC[16];
    const vec3 SUN = vec3(${SUN.map(f).join(', ')}), EYE = vec3(${V.eye.map(f).join(', ')}); const float U = ${f(U)}, WET = -0.2;
    float h1(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); vec3 q = vec3(p.xyx) * vec3(1.0, 1.0, 0.973); q = fract(q); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    vec2 h2(vec2 p) { return vec2(h1(p), h1(p + 71.7)); }
    float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x), f.y); }
    float vn3(vec3 p) { float i = floor(p.z), f = fract(p.z); f = f * f * (3.0 - 2.0 * f); return mix(vn(p.xy + i * 17.3), vn(p.xy + (i + 1.0) * 17.3), f); }
    float fbm(vec2 p) { return vn(p) * 0.5 + vn(p * 2.03 + 5.1) * 0.27 + vn(p * 4.1 + 9.7) * 0.15 + vn(p * 8.3 + 3.3) * 0.08; }
    vec2 at(vec2 P, float h) { float d = P.x / ${f(A)}, s = (P.y + h * ${f(C)}) / ${f(B)}; return vec2(s + d, s - d) * 0.5; }
    vec4 map(vec2 p) { return texture2D(uMap, (p / U + uRim) / (uSize + 2.0 * uRim)); }                              // earth, paving, water, upper level
    vec2 rough(vec2 p) { return (vec2(fbm(p * 1.7), fbm(p * 1.7 + 31.0)) - 0.5) * 0.42; }
    float upper(vec2 p) { return map(p).a; }
    float bed(vec2 p, vec4 m) { return -0.62 * smoothstep(0.40, 0.72, m.b + (fbm(p * 3.1) - 0.5) * 0.24 + (vn(p * 9.0) - 0.5) * 0.05); }       // how far the ground sinks to the water's bed
    float stair(vec2 p, out float n) { n = -1.0; for (int i = 0; i < 4; i++) { vec4 q = uStair[i] * U; if (q.z > q.x && p.x > q.x && p.x < q.z && p.y > q.y && p.y < q.w) { float k = floor((q.w - q.y) / 0.2 + 0.5), t = (q.w - p.y) / (q.w - q.y) * k; n = fract(t); return uTop * (floor(t) + 1.0) / k; } } return -9.0; }
    float cliff(vec2 p, float h) { float s = h * 5.5 + vn(p * 1.3) * 2.0; return upper(p) + (vn3(vec3(p * 2.1, h * 1.4)) - 0.5) * 0.16 + (vn3(vec3(p * 7.0, h * 5.0)) - 0.5) * 0.05 + (h1(vec2(floor(s), floor(vn(p * 0.9) * 3.0))) - 0.5) * 0.05 - h * 0.035 - 0.5; }
    bool inside(vec3 q) { vec2 p = q.xz; float n, s = stair(p, n); if (s > -1.0) return q.y < s; if (q.y > 0.0) return q.y <= uTop && cliff(p, q.y) > 0.0; return q.y < bed(p, map(p)); }
    // stones of a paving or pebbles in the earth: distance to the joint, the stone's own number, its middle
    vec4 stones(vec2 p) { vec2 i = floor(p), f = fract(p), best = vec2(0.0); float a = 9.0, b = 9.0; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y), o = g + 0.5 + (h2(i + g) - 0.5) * 0.72 - f; float d = dot(o, o); if (d < a) { b = a; a = d; best = i + g; } else if (d < b) b = d; } return vec4(sqrt(b) - sqrt(a), h1(best + 3.1), best); }
    // open ground: colour, and in w how high it stands
    vec4 open(vec2 p, vec4 m, out float grass, out float gloss) {
      gloss = 0.0; vec2 r = rough(p); vec4 w = map(p + r); float big = fbm(p * 0.55), mid = fbm(p * 2.6 + 4.0), fine = vn(p * 38.0), grit = vn(p * 90.0);
      float earth = smoothstep(0.36, 0.60, w.r + (mid - 0.5) * 0.42), bank = smoothstep(0.22, 0.44, map(p + r * 0.5).b); earth = max(earth, bank);
      vec3 c = mix(uC[4], uC[5], clamp(mid * 0.9 + (big - 0.5) * 0.9 + (fine - 0.5) * 0.3, 0.0, 1.0)); float h = mid * 0.05 + fine * 0.008 + grit * 0.004;
      float hollow = smoothstep(0.58, 0.40, fbm(p * 1.35 + 50.0)); c *= (0.80 + 0.34 * grit) * (1.0 - 0.30 * hollow) * (0.86 + 0.28 * vn(p * 17.0)); h -= hollow * 0.02; c = mix(c, c * vec3(0.62, 0.60, 0.58), bank * 0.75);
      float strewn = fbm(p * 1.9 + 77.0); vec4 s = stones(p * 15.0); if (s.y > 1.02 - 0.62 * strewn) { float k = smoothstep(0.16, 0.42, s.x); c = mix(c, mix(uC[7], uC[8], fract(s.y * 37.0)) * (0.55 + 0.45 * fract(s.y * 91.0)), k * 0.9); h += k * 0.014; }
      s = stones(p * 7.0 + 40.0); if (s.y > 1.17 - 0.5 * strewn) { float k = smoothstep(0.14 + 0.2 * fract(s.y * 11.0), 0.46, s.x); c = mix(c * (1.0 - 0.4 * smoothstep(0.0, 0.2, s.x)), mix(uC[6], uC[8], fract(s.y * 37.0)) * (0.62 + 0.4 * fract(s.y * 91.0)), k); h += k * 0.035; }
      grass = (1.0 - earth) * smoothstep(0.18, 0.62, fbm(p * 1.1 + 13.0) + 0.10);
      vec3 turf = mix(uC[0], uC[1], 0.20 + 0.35 * mid); turf = mix(turf, uC[5], 0.42); c = mix(c, turf * (0.6 + 0.5 * fine), (1.0 - earth) * 0.85);
      // paving: a stone lies there whole or not at all
      vec4 v = stones(p * 4.3 + rough(p) * 0.35); vec2 mp = (v.zw + 0.5) / 4.3; float lies = step(0.5, map(mp).g + (h1(v.zw + 9.0) - 0.5) * 0.34);
      if (lies > 0.5) { float chip = vn(p * 21.0) * 0.10 + vn(p * 9.0 + v.y * 9.0) * 0.10, k = smoothstep(0.02 + chip, 0.17 + chip, v.x), wear = fbm(p * 5.0 + v.y * 40.0), crack = smoothstep(0.035, 0.0, abs(vn(p * 5.0 + v.y * 30.0) - 0.5)) * step(0.6, fract(v.y * 7.0)); vec3 t = mix(mix(uC[6], uC[7], step(0.45, v.y)), uC[8], step(0.78, v.y)) * (0.52 + 0.46 * wear + 0.24 * (grit - 0.5)) * (0.74 + 0.42 * fract(v.y * 53.0)) * (1.0 - 0.45 * crack); t = mix(t, uC[5] * 0.8, 0.5 * smoothstep(0.42, 0.66, fbm(p * 2.3 + 90.0))); float moss = smoothstep(0.52, 0.72, fbm(p * 1.9 + 7.0));
        c = mix(mix(uC[9], uC[0], moss * 0.8) * (0.7 + 0.5 * grit), mix(t, t * vec3(0.8, 0.86, 0.66), moss * 0.4), k); h = k * (0.045 + 0.03 * fract(v.y * 17.0)) + wear * 0.016 * k - crack * 0.012 * k; grass *= (1.0 - k) * 0.55; gloss = 0.12 * k; }
      else if (map(p).g > 0.42) { grass *= 0.5; c *= 0.8; }
      // a dug bed
      vec2 tile = floor(p / U), q = (fract(p / U) - 0.5) * U + (rough(p * 2.0) * 0.10); vec4 b = texture2D(uBeds, (tile + 0.5) / uSize);
      if (b.r > 0.25) { vec2 e = abs(q) - (U * 0.5 - 0.075); float d = length(max(e, 0.0)) + min(max(e.x, e.y), 0.0) - 0.04; float k = smoothstep(0.03, -0.03, d), rim = smoothstep(0.10, 0.0, abs(d)); float fur = 0.5 + 0.5 * cos(q.y / U * 6.2832 * 3.0 + (mid - 0.5) * 1.4), clod = vn(p * 16.0) * 0.6 + vn(p * 34.0) * 0.4;
        vec3 t = uC[12] * (0.66 + 0.5 * clod) * (0.62 + 0.5 * fur); if (b.g > 0.25) { t *= vec3(0.44, 0.42, 0.46); gloss = 0.55; } c = mix(mix(c, uC[12] * (0.8 + 0.4 * clod), rim * 0.8), t, k); h = mix(h + rim * 0.03 * clod, fur * 0.085 + clod * 0.035, k); grass *= 1.0 - max(k, rim); }
      return vec4(c, h);
    }
    float turfAt(vec2 p) {                                           // how thick the grass stands
      vec4 w = map(p + rough(p)); float g = (1.0 - smoothstep(0.30, 0.62, max(w.r, w.b * 1.35) + (vn(p * 2.6) - 0.5) * 0.36)) * smoothstep(0.18, 0.62, fbm(p * 1.1 + 13.0) + 0.10); g *= 1.0 - 0.9 * smoothstep(0.36, 0.5, map(p).g);
      vec2 q = abs(fract(p / U) - 0.5) * U; if (texture2D(uBeds, (floor(p / U) + 0.5) / uSize).r > 0.25 && max(q.x, q.y) < U * 0.5 - 0.02) g = 0.0; return g;
    }
    float lit(vec3 q, float seed) { float s = 0.0; for (int j = 0; j < 4; j++) { vec3 d = normalize(SUN + (vec3(h1(gl_FragCoord.xy + float(j) * 7.0 + seed), 0.0, h1(gl_FragCoord.yx + float(j) * 13.0 + seed)) - 0.5) * 0.10); float t = 0.05; bool hit = false; for (int i = 0; i < 22; i++) { vec3 o = q + d * t; if (o.y > uTop + 0.01) break; if (inside(o)) { hit = true; break; } t += 0.045 + t * 0.06; } s += hit ? 0.0 : 0.25; } return s; }
    vec3 shine(vec3 alb, vec3 n, float sun, float ao, float gloss) {                          // as the buildings' and the trees'
      float nl = dot(n, SUN), k = smoothstep(-0.30, 0.95, nl) * mix(0.10, 1.0, sun), sky = 0.5 + 0.5 * n.y; vec3 amb = mix(vec3(0.32, 0.28, 0.23), vec3(0.47, 0.51, 0.60), sky) * ao;
      return alb * (k * vec3(1.42, 1.28, 1.08) * mix(ao, 1.0, 0.25) + amb * 1.05) + pow(max(dot(n, normalize(SUN + EYE)), 0.0), 60.0) * gloss * sun * vec3(1.0, 0.95, 0.85);
    }
    void main() {
      vec2 P = uRect.xy + vec2(gl_FragCoord.x, uRect.w - gl_FragCoord.y) * uRect.z; vec3 q = vec3(0.0), c, n = vec3(0.0, 1.0, 0.0); int hit = 0;   // hit: 1 rock, 2 stairs, 3 open ground, 4 water
      float n0, prev = uTop; vec2 p = at(P, uTop); if (stair(p, n0) < -1.0 && cliff(p, uTop) > 0.0) { q = vec3(p.x, uTop, p.y); hit = 3; }
      float reach = 0.0; if (hit == 0) for (int i = 0; i < 5; i++) reach = max(reach, upper(at(P, uTop * float(i) / 4.0))); for (int i = 0; i < 4; i++) { float s0; for (int j = 0; j < 7; j++) if (stair(at(P, uTop * float(j) / 6.0), s0) > -1.0) reach = 1.0; }
      if (hit == 0 && reach > 0.2) for (int i = 1; i <= 40; i++) { float h = uTop * (1.0 - float(i) / 40.0) + 0.001; p = at(P, h); if (inside(vec3(p.x, h, p.y))) { float lo = h, hi = prev; for (int j = 0; j < 6; j++) { float m = (lo + hi) * 0.5; vec2 o = at(P, m); if (inside(vec3(o.x, m, o.y))) lo = m; else hi = m; } p = at(P, lo); q = vec3(p.x, lo, p.y); hit = stair(p, n0) > -1.0 ? 2 : 1; break; } prev = h; }
      if (hit == 0) { p = at(P, 0.0); if (bed(p, map(p)) > -0.015) { q = vec3(p.x, 0.0, p.y); hit = 3; } else { for (int i = 1; i <= 12; i++) { float h = WET * float(i) / 12.0; p = at(P, h); if (inside(vec3(p.x, h, p.y))) { q = vec3(p.x, h, p.y); hit = 5; break; } } if (hit == 0) { p = at(P, WET); q = vec3(p.x, WET, p.y); hit = 4; } } }
      float ao = 1.0, sun = 1.0, gloss = 0.0, near = 0.0; p = q.xz; vec4 m = map(p); for (int i = 0; i < 4; i++) near = max(near, max(upper(p + SUN.xz * 0.5 * float(i)), stair(p + SUN.xz * 0.5 * float(i), n0) > -1.0 ? 1.0 : 0.0)); if (near > 0.05 || hit >= 4) sun = lit(q + vec3(0.0, 0.012, 0.0), 0.0);
      if (hit == 3 || hit == 5) {
        float g, gl, g1; vec4 s = open(p, m, g, gl), sx = open(p + vec2(0.012, 0.0), m, g1, gloss), sy = open(p + vec2(0.0, 0.012), m, g1, gloss); gloss = gl; c = s.rgb; n = normalize(vec3((s.w - sx.w) / 0.012, 1.0, (s.w - sy.w) / 0.012)); ao = 0.62 + 0.38 * smoothstep(-0.02, 0.05, s.w);
        if (hit == 5) { n = normalize(vec3(-0.3, 0.5, -0.3) + vec3(map(p - vec2(0.2, 0.0)).b - map(p + vec2(0.2, 0.0)).b, 0.0, map(p - vec2(0.0, 0.2)).b - map(p + vec2(0.0, 0.2)).b) * 3.0); c = mix(uC[5], uC[11], 0.4) * (0.45 + 0.5 * vn(p * 14.0)) * (0.75 + 0.5 * vn3(vec3(p * 9.0, q.y * 30.0))); { vec4 s2 = stones(vec2((p.x - p.y) * 5.0, q.y * 11.0 + vn(p * 3.0))); if (s2.y > 0.45) c = mix(c, mix(uC[6], uC[7], fract(s2.y * 9.0)) * 0.62, smoothstep(0.08, 0.3, s2.x)); } c *= 0.55 + 0.45 * smoothstep(WET - 0.02, WET + 0.07, q.y); g = q.y > -0.05 ? g : 0.0; }
        if (q.y < 0.01) ao *= 1.0 - 0.55 * smoothstep(0.03, 0.45, m.a);
        // the grass itself: down through its blades
        float tall = uBlade * (0.72 + 0.6 * smoothstep(0.35, 0.7, fbm(p * 0.8 + 40.0))), turf = 0.0; vec2 lean = (vec2(vn(p * 1.4), vn(p * 1.4 + 8.0)) - 0.35) * 0.9; bool cut = false;
        if (hit == 3) for (int i = 0; i < 20 && !cut; i++) { float h = tall * 1.25 * (1.0 - (float(i) + 0.5) / 20.0); vec2 o = at(P, q.y + h) - lean * h * (0.6 + h / tall);
          for (int l = 0; l < 2; l++) { vec2 e = l == 0 ? o / 0.052 : vec2(o.x * 0.8 + o.y * 0.6, o.y * 0.8 - o.x * 0.6) / 0.043 + 91.0, id = floor(e), r = h2(id + 0.5); float gg = g; if (l == 0 && i % 3 == 0) { gg = g = turfAt(o); }
            float up = tall * (0.40 + 0.85 * h1(id + 7.7)) * (0.35 + 0.65 * gg); if (h < up && h1(id + 3.3) < gg * 1.12) { float w = 0.33 * (1.0 - 0.8 * h / up); vec2 d = fract(e) - 0.5 - (r - 0.5) * 0.35; if (dot(d, d) < w * w) { float t = clamp(h / up * 0.65 + h / tall * 0.35, 0.0, 1.0), dry = smoothstep(0.42, 0.72, fbm(o * 1.3 + 60.0)) * 0.75 + (r.x > 0.86 ? 0.4 : 0.0); vec3 b = mix(uC[1], uC[2], clamp(dry, 0.0, 1.0)) * (0.60 + 0.55 * r.y) * (0.82 + 0.3 * fbm(o * 0.45 + 2.0)); c = mix(uC[0], b, smoothstep(0.0, 0.75, t)); ao = 0.38 + 0.62 * t; n = normalize(vec3(d.x * 0.9 + lean.x * 0.3, 1.0, d.y * 0.9 + lean.y * 0.3)); if (r.x < 0.010 && h > up * 0.72 && vn(o * 0.7 + 21.0) > 0.52) c = fract(r.y * 9.0) > 0.4 ? uC[3] : uC[3] * vec3(1.0, 0.72, 0.25); gloss = 0.0; cut = true; break; } } } }
        if (q.y < 0.01 && cut) ao *= 1.0 - 0.55 * smoothstep(0.03, 0.45, m.a);
      } else if (hit == 2) {
        float up = stair(p, n0), k = up - q.y < 0.012 ? 1.0 : 0.0, s = vn(p * vec2(5.0, 20.0)), j = abs(fract(p.x * 1.9 + h1(vec2(floor(up * 20.0), 2.0))) - 0.5); c = mix(uC[7], uC[8], vn(p * 4.0)) * (0.7 + 0.4 * vn(p * 30.0)) * mix(0.72, 1.0, k); c *= 0.55 + 0.45 * smoothstep(0.485, 0.46, j); if (k > 0.5) { ao = 0.55 + 0.45 * smoothstep(0.95, 0.45, n0); c = mix(c, uC[0], smoothstep(0.6, 0.8, vn(p * 6.0)) * smoothstep(0.7, 1.0, n0) * 0.6); n = normalize(vec3((s - 0.5) * 0.1, 1.0, (s - 0.5) * 0.1 + smoothstep(0.12, 0.0, n0) * 0.8)); } else n = vec3(0.0, 0.05, 1.0);
      } else if (hit == 1) {
        const float e = 0.03; float h = q.y, k0 = cliff(p, h); vec3 g = vec3(cliff(p + vec2(e, 0.0), h) - k0, cliff(p, h + e) - k0, cliff(p + vec2(0.0, e), h) - k0); n = normalize(vec3(-g.x, -g.y * 0.8 + 0.004, -g.z)); vec2 a = vec2(p.x - p.y, h); vec4 blk = stones(vec2(a.x * 1.5 + vn(a * 2.0) * 0.5, h * 3.4 + vn(a * 1.1) * 1.2)); vec2 bn = vec2(stones(vec2((a.x + 0.02) * 1.5 + vn(a * 2.0) * 0.5, h * 3.4 + vn(a * 1.1) * 1.2)).x, stones(vec2(a.x * 1.5 + vn(a * 2.0) * 0.5, (h + 0.02) * 3.4 + vn(a * 1.1) * 1.2)).x) - blk.x; float split = smoothstep(0.0, 0.05 + 0.14 * vn(a * 7.0), blk.x); n = normalize(n + (vec3(1.0, 0.0, -1.0) * -bn.x + vec3(0.0, -bn.y, 0.0)) * 5.0 * (1.0 - smoothstep(0.1, 0.3, blk.x)) + (fract(blk.y * vec3(7.0, 13.0, 29.0)) - 0.5) * 0.45); float lay = vn(vec2(a.x * 0.9, h * 9.0 + vn(a * 1.4) * 2.4)), cr = abs(vn(vec2(a.x * 4.0, h * 1.6)) - 0.5), fine = vn(vec2(a.x * 26.0, h * 26.0));
        c = mix(uC[11], uC[10], clamp(lay * 0.75 + (fbm(a * 2.2) - 0.35) * 0.8, 0.0, 1.0)) * (0.78 + 0.35 * fine); c *= (0.72 + 0.28 * smoothstep(0.0, 0.05, cr)) * (0.66 + 0.34 * split) * (0.80 + 0.34 * fract(blk.y * 43.0)); { float f1 = fbm(vec2(a.x * 3.0, h * 8.0) + 20.0), f2 = vn(vec2(a.x * 11.0 + h * 5.0, h * 19.0)); c *= 0.62 + 0.75 * f1 * (0.6 + 0.6 * f2); } float moss = smoothstep(0.5, 0.75, fbm(a * 1.7 + 3.0) + 0.25 * n.y); c = mix(c, uC[0] * 1.3, moss * 0.55);
        float hang = uTop - 0.05 - 0.22 * vn(vec2(a.x * 9.0, 1.0)) * vn(vec2(a.x * 2.0, 5.0)); if (h > hang) { c = mix(uC[0], uC[1], vn(vec2(a.x * 40.0, h * 8.0))) * 0.9; } ao = 0.42 + 0.58 * smoothstep(0.0, 0.55, h); ao *= 0.75 + 0.25 * smoothstep(uTop, uTop - 0.2, h);
      } else {
        float deep = clamp(-bed(p, m) / 0.6, 0.0, 1.0), t1 = fbm(p * vec2(1.6, 6.5) + rough(p) * 2.0), t2 = fbm(p * vec2(3.4, 15.0) + 11.0 + t1 * 2.0); vec2 w = vec2(t1 - 0.5, t2 - 0.5); vec4 s = stones((p + w * 0.12) * 5.0); vec3 under = mix(uC[5], uC[7], step(0.45, s.y)) * (0.35 + 0.5 * smoothstep(0.02, 0.2, s.x)); c = mix(mix(under, uC[13], 0.45), uC[14], smoothstep(0.25, 0.95, deep + (t1 - 0.5) * 0.4)); n = normalize(vec3(w.x * 0.9, 1.0, w.y * 0.9)); float edge = smoothstep(0.38, 0.30, deep + (t2 - 0.5) * 0.25);
        ao = 0.8; gloss = 0.5; c = mix(c, vec3(0.42, 0.52, 0.52), 0.16 * smoothstep(0.35, 0.75, t1) + 0.22 * smoothstep(0.035, 0.0, abs(t2 - 0.56)) * smoothstep(0.45, 0.6, t1) + 0.45 * edge * smoothstep(0.42, 0.6, vn(p * vec2(9.0, 14.0)))); 
      }
      c = shine(c, n, sun, ao, gloss * 0.35) * 1.16;
      vec2 e = max(-p, p - U * uSize) - U * uRim + (fbm(p * 1.5) - 0.5) * 1.2; c *= smoothstep(0.0, -1.6, max(e.x, e.y));
      c = c / (1.0 + max(c - 0.72, 0.0) * 0.55); gl_FragColor = vec4(pow(clamp(c, 0.0, 1.0), vec3(0.4545)), 1.0);
    }`;

  let gpu = null;
  function open() {
    const r = CharRig.renderer(); if (!r) return null; if (gpu) return gpu;
    const u = { uMap: { value: null }, uBeds: { value: null }, uSize: { value: [1, 1] }, uRect: { value: [0, 0, 1, 1] }, uTop: { value: 1 }, uRim: { value: 0 }, uBlade: { value: 0.08 }, uStair: { value: new Float32Array(16) }, uC: { value: new Float32Array(48) } };
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: u, depthTest: false, depthWrite: false, blending: THREE.NoBlending })); mesh.frustumCulled = false; const scene = new THREE.Scene(); scene.add(mesh);
    return gpu = { r, u, scene, cam: new THREE.OrthographicCamera(), mesh };
  }

  // ── what stands on it ───────────────────────────────────────────────────
  // draw(k, W, n) builds a piece with the kit of bldg_rig.js, in units; its middle is at 0, 0 (`mid`) and +z is the way it faces.
  const { M, tint, lantern, crate, barrel, tuft } = BldgRig.parts, each = (n, f) => { for (let i = 0; i < n; i++) f(i); }, ball = (k, a = k.rnd() * TAU, y = k.rnd() * 2 - 1) => { const r = sqrt(1 - y * y); return [cos(a) * r, y, sin(a) * r]; };
  // Leaves by the hundred, straight into the mesh: each a folded kite that hangs outwards and down. shape(k) gives [where, the way out, size].
  function leaves(k, cols, n, shape) {
    each(n, () => {
      const [p, out, s] = shape(k), c = k.pick(cols), a = norm([out[0] + k.jit(0.9), out[1] - 0.35 + k.jit(0.7), out[2] + k.jit(0.9)]), side = norm([a[1] * out[2] - a[2] * out[1] + 0.001, a[2] * out[0] - a[0] * out[2] + 0.001, a[0] * out[1] - a[1] * out[0]]), N = norm([out[0] + k.jit(0.35), out[1] + 0.25 + k.jit(0.35), out[2] + k.jit(0.35)]), b = k.pos.length / 3, j = 0.80 + 0.36 * k.rnd(), deep = clamp(0.72 + 0.28 * (out[1] + 0.6), 0.55, 1);
      for (const [u, v, h] of [[-0.5, 0, 0], [0.1, 0.34, 0.1], [0.6, 0, 0], [0.1, -0.34, 0.1]]) { for (let i = 0; i < 3; i++) k.pos.push(p[i] + (a[i] * u + side[i] * v + N[i] * h) * s); k.nrm.push(...N); k.col.push(...[16, 8, 0].map(q => clamp((c >> q & 255) * j * deep, 0, 255)), 0); k.mat.push(70, 128, 80, 0); k.loc.push(p[0] * 3, p[1] * 3, p[2] * 3); }
      k.idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    });
  }
  const bough = (cols, dark, k, [x, y, z], [rx, ry, rz], n, s) => { k.blob(M(dark, 'leaf', { g: 0 }), [x, y, z], [rx * 0.84, ry * 0.84, rz * 0.84], { n: 0.25, f: 3, u: 7, v: 11 }); leaves(k, cols, n, k => { const o = ball(k), r = 0.80 + 0.26 * k.rnd(); return [[x + o[0] * rx * r, y + o[1] * ry * r, z + o[2] * rz * r], o, s * (0.75 + 0.5 * k.rnd())]; }); };
  const roots = (k, bark, r) => each(5, i => { const a = i / 5 * TAU + k.jit(0.4), l = r * (2.2 + k.rnd()); k.tube(bark, [[cos(a) * r * 0.4, r * 1.3, sin(a) * r * 0.4], [cos(a) * r * 1.1, r * 0.3, sin(a) * r * 1.1], [cos(a) * l, -0.03, sin(a) * l]], t => r * 0.5 * (1 - t * 0.75), { n: 4, seg: 7 }); });
  const OAK = [[0x5d7a30, 0x6b8a38, 0x50692b, 0x7d9742], [0x62762f, 0x748439, 0x536a2a, 0x8a9445], [0x4f7036, 0x5f8240, 0x446130, 0x729148], [0x8f7a34, 0xa38a3c, 0x7a6a2e, 0xb79a48]], BARK = M(0x6d5140, 'wood', { j: 0.05, wear: 1, g: 0.05 });
  function oak(k, W, n) {
    const c = OAK[n], dark = tint(c[2], -0.3), lean = k.jit(0.12), h = 1.15 + k.rnd() * 0.25; k.tube(BARK, [[0, -0.05, 0], [lean * 0.4, h * 0.5, 0.02], [lean, h, 0], [lean * 1.4, h + 0.6, 0]], t => 0.17 - 0.09 * t + 0.09 * pow(1 - t, 6), { n: 5, seg: 11 }); roots(k, BARK, 0.13);
    each(4, i => { const a = i / 4 * TAU + 0.5 + k.jit(0.3); k.tube(BARK, [[lean, h - 0.15, 0], [lean + cos(a) * 0.3, h + 0.2, sin(a) * 0.3], [lean + cos(a) * 0.62, h + 0.42, sin(a) * 0.62]], t => 0.07 * (1 - t * 0.6), { n: 3, seg: 6 }); });
    each(6, i => { const a = i / 6 * TAU + k.jit(0.35), r = 0.52 + k.jit(0.08); bough(c, dark, k, [lean + cos(a) * r, h + 0.40 + k.jit(0.14), sin(a) * r], [0.46, 0.36, 0.46], 380, 0.10); });
    each(3, i => { const a = i / 3 * TAU + k.rnd(); bough(c, dark, k, [lean + cos(a) * 0.27, h + 0.88 + k.jit(0.08), sin(a) * 0.27], [0.45, 0.36, 0.45], 400, 0.10); }); bough(c, dark, k, [lean, h + 1.2, 0], [0.36, 0.28, 0.36], 280, 0.095);
  }
  function birch(k, W, n) {
    const c = [[0x7f9440, 0x91a34a, 0x6d8238, 0xa8b055], [0xa69440, 0xbba348, 0x8c8038, 0xc9b257]][n], bark = M((p, u, v) => sin(u * 60 + v * 9) + sin(u * 23) > 1.15 ? 0x3b332d : 0xd3cbb9, 'wood', { j: 0.03, wear: 0.4 }), dark = tint(c[2], -0.25);
    each(2, i => { const x = i * 0.2 - 0.08, l = (i ? 0.22 : -0.14), h = i ? 1.7 : 2.1; k.tube(bark, [[x, -0.03, i * 0.1], [x + l * 0.4, h * 0.5, i * 0.1], [x + l, h, i * 0.05]], t => 0.065 * (1 - t * 0.7), { n: 9, seg: 8 }); each(6, j => { const t = 0.55 + j * 0.1, a = j * 2.4 + i; bough(c, dark, k, [x + l * t + cos(a) * 0.24 * (1.25 - t), h * t + 0.22, i * 0.08 + sin(a) * 0.24 * (1.25 - t)], [0.25, 0.27, 0.25], 270, 0.08); }); });
  }
  function pine(k, W, n) {
    const c = [[0x3f5c36, 0x4b6a3c, 0x35502f, 0x597645], [0x4a6038, 0x566d3e, 0x3d5230, 0x68794a]][n], H = 2.8 + n * 0.25; k.tube(BARK, [[0, -0.05, 0], [0.01, H * 0.5, 0], [0, H, 0]], t => 0.12 * (1 - t * 0.9) + 0.05 * pow(1 - t, 8), { n: 4, seg: 9 }); roots(k, BARK, 0.09);
    each(11, i => { const t = i / 10, y = 1.16 + (H - 1.16) * t, R = 0.62 * pow(1 - t, 0.82) + 0.07; k.lathe(M(tint(c[2], -0.3), 'leaf', { g: 0 }), [0, y, 0], [[R * 0.72, -0.10], [R * 0.4, 0.06], [0, 0.26]], { seg: 11 }); leaves(k, c, round(80 + 290 * (1 - t)), k => { const a = k.rnd() * TAU, r = R * (0.45 + 0.6 * sqrt(k.rnd())), wave = 0.05 * sin(a * 7 + i * 2); return [[cos(a) * r, y - r * 0.32 + wave + k.jit(0.04), sin(a) * r], [cos(a) * 0.8, 0.5, sin(a) * 0.8], 0.115]; }); });
  }
  function bush(k, W, n) {
    const c = OAK[n % 3], dark = tint(c[2], -0.3); each(5, i => { const a = i / 5 * TAU + k.jit(0.3), r = i ? 0.19 : 0; bough(c, dark, k, [cos(a) * r, 0.17 + k.jit(0.04) + (i ? 0 : 0.08), sin(a) * r], [0.21, 0.19, 0.21], 150, 0.07); });
    if (n) leaves(k, n === 1 ? [0xb8443a, 0xc95a40] : [0xe6dcc4, 0xd8cda8], 46, k => { const o = ball(k, undefined, k.rnd()); return [[o[0] * 0.4, 0.2 + o[1] * 0.26, o[2] * 0.4], o, 0.05]; });
  }
  const STONE = [0x857a6a, 0x776c5e, 0x928672].map(c => M(c, 'stone', { j: 0.1, wear: 1 }));
  function boulder(k, W, n) {
    const s = 0.8 + n * 0.16, rock = (x, y, z, r, m) => { k.blob(STONE[m], [x, y, z], [r, r * 0.82, r * 0.86], { q: 0.72, n: 0.34, f: 1.5, u: 14, v: 20 }); each(3, () => { const a = k.rnd() * TAU, b = 0.35 + k.rnd() * 0.5; k.box(STONE[(m + 1) % 3], [x + cos(a) * r * 0.45, y + r * 0.2 * b, z + sin(a) * r * 0.45], [r * 1.0, r * (0.75 + b * 0.5), r * 0.8], r * 0.16, [k.jit(0.4), a, k.jit(0.4)], 2); }); };
    k.at([0, 0, 0], () => { rock(-0.03, 0.12 * s, -0.04, 0.27 * s, 0); rock(0.24 * s, 0.05, 0.15 * s, 0.12, 1); rock(-0.27 * s, 0.03, 0.16 * s, 0.085, 2); }, [0, n * 1.3, 0]); each(5, i => tuft(k, M(0x5f7030, 'leaf'), [-0.34 + i * 0.17, 0, 0.27 + k.jit(0.05)], 0.15, 4));
  }
  const RAIL = [0x7d6248, 0x6c533c, 0x8a6f53].map(c => M(c, 'wood', { wear: 1, j: 0.09 })), post = (k, x, h = 0.56) => k.tube(RAIL[1], [[x, -0.05, 0], [x + k.jit(0.012), h, k.jit(0.012)]], 0.05, { sq: 1 });
  // A post, and rails to the fences beside it: n adds up 1 (+x), 2 (-x), 4 (+z), 8 (-z).
  function fence(k, W, n) { post(k, 0); [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([a, b], i) => { if (n & 1 << i) for (const y of [0.24, 0.43]) { const l = U / 2 + 0.005, o = a ? [0, 0.05] : [0.05, 0]; k.tube(RAIL[(i >> 1) + (y > 0.3 ? 1 : 0)], [[o[0], y, o[1]], [a * l + o[0], y - 0.008, b * l + o[1]]], 0.032, { sq: 1, n: 1, cap: 0 }); } }); each(3, () => tuft(k, M(0x66772f, 'leaf'), [k.jit(0.3), 0, 0.08], 0.13, 3)); }
  function lamp(k, W) { k.tube(RAIL[1], [[0, -0.05, 0], [0.01, 1.42, 0]], 0.045, { sq: 1 }); k.box(STONE[1], [0, 0.05, 0], [0.2, 0.14, 0.2], 0.04, [0, 0.3, 0], 2); k.tube(RAIL[1], [[-0.05, 1.3, 0], [0.3, 1.36, 0]], 0.03, { sq: 1 }); k.tube(RAIL[1], [[0.02, 1.1, 0], [0.18, 1.32, 0]], 0.02, { sq: 1 }); lantern(k, W, [0.27, 1.32, 0], { s: 1.25 }); }
  function sign(k, W) { k.tube(RAIL[1], [[0, -0.05, 0], [0, 1.0, 0]], 0.045, { sq: 1 }); [[0.84, 1, 0.16], [0.64, -1, -0.12]].forEach(([y, s, r]) => k.at([s * 0.14, y, 0.05], () => { k.plate(RAIL[2], s > 0 ? [[-0.24, -0.075], [0.22, -0.075], [0.32, 0], [0.22, 0.075], [-0.24, 0.075]] : [[-0.32, 0], [-0.22, -0.075], [0.24, -0.075], [0.24, 0.075], [-0.22, 0.075]], 0, 0.035, 0.01); each(5, i => k.box(M(0x3d2c1e, 'wood'), [-0.14 + i * 0.07, 0.005, 0.004], [0.04, 0.05 + k.jit(0.015), 0.008], 0.002)); }, [0, r, k.jit(0.05)])); k.blob(STONE[0], [0.08, 0.03, 0.06], [0.1, 0.07, 0.08], { q: 0.7, n: 0.3 }); }
  function stock(k, W, n) { crate(k, W, [-0.13, -0.08], 0.34); if (n) crate(k, W, [0.2, 0.05], 0.26); else barrel(k, W, [0.2, 0.02], 1); crate(k, W, [-0.1, -0.08], 0.24, { y: 0.34 }); if (n === 2) each(9, i => k.blob(M([0xc8542c, 0xd0702c, 0xb9462a][i % 3], 'clay'), [0.2 + k.jit(0.08), 0.29, 0.05 + k.jit(0.08)], [0.045, 0.042, 0.045])); }
  function bench(k) { for (const x of [-0.38, 0.38]) { k.box(STONE[1], [x, 0.11, 0], [0.12, 0.24, 0.24], 0.03, null, 2); } each(3, i => k.box(RAIL[i], [0, 0.25, -0.09 + i * 0.09], [1.04, 0.045, 0.082], 0.012, [0, k.jit(0.01), 0])); each(2, i => k.box(RAIL[i], [0, 0.42 + i * 0.13, -0.17], [1.04, 0.1, 0.035], 0.012, [-0.1, 0, 0])); for (const x of [-0.4, 0.4]) k.tube(RAIL[1], [[x, 0.2, -0.13], [x, 0.62, -0.19]], 0.028, { sq: 1 }); }
  // A wall beside a bridge of five tiles, on the edge next to it: n 0 on the far side of the middle, 1 on the near side.
  function parapet(k, W, n) {
    const z = n ? -0.27 : 0.27, L = U * 2.5 - 0.04, span = U * 1.35;
    for (let j = -2; j < 2; j++) { let x = -L; while (x < L - 0.02) { let w = 0.17 + k.rnd() * 0.12; if (L - x - w < 0.1) w = L - x; const y = 0.02 + j * 0.17; if (j >= 0 || abs(x + w / 2) > span * 0.8 || j === -1) k.box(k.pick(STONE), [x + w / 2, y, z], [w * 0.985, 0.175, 0.2], 0.035, [0, 0, k.jit(0.02)], 2); x += w; } }
    let x = -L - 0.03; while (x < L) { let w = 0.34 + k.rnd() * 0.1; if (L + 0.03 - x - w < 0.15) w = L + 0.03 - x; k.box(STONE[2], [x + w / 2, 0.315, z], [w * 0.985, 0.075, 0.27], 0.03, [0, k.jit(0.012), 0], 2); x += w; } for (const x of [-L, L]) { k.box(STONE[0], [x, 0.18, z], [0.27, 0.56, 0.3], 0.045, [0, k.jit(0.04), 0], 2); k.box(STONE[2], [x, 0.49, z], [0.33, 0.09, 0.36], 0.035, null, 2); }
  }
  function reeds(k, W, n) { const c = [0x6c7a35, 0x7f8a3e, 0x596a2e].map(q => M(q, 'leaf')); each(26, i => { const a = k.rnd() * TAU, r = 0.27 * sqrt(k.rnd()), h = 0.42 + 0.4 * k.rnd(), x = cos(a) * r, z = sin(a) * r, l = k.jit(0.16), m = k.jit(0.12); k.tube(k.pick(c), [[x, -0.12, z], [x + l * 0.3, h * 0.55, z + m * 0.3], [x + l, h, z + m]], t => 0.017 * (1 - t * 0.85), { n: 3, seg: 4 }); if (i % 6 === n) k.tube(M(0x5d3b22, 'cloth'), [[x + l * 0.25, h * 0.86, z], [x + l * 0.3, h * 1.12, z]], 0.028, { seg: 7 }); }); }
  function wild(k, W, n) { const c = [[0xe4d9ba, 0xf0e8d0], [0xc9a13a, 0xdab54a], [0x8d7fb8, 0xa394c8]][n]; each(7, i => tuft(k, M([0x5f7030, 0x70803a][i % 2], 'leaf'), [k.jit(0.27), 0, k.jit(0.27)], 0.17, 4)); each(15, i => { const x = k.jit(0.3), z = k.jit(0.3), h = 0.13 + 0.13 * k.rnd(); k.tube(M(0x66762f, 'leaf'), [[x, 0, z], [x + k.jit(0.03), h, z]], 0.007, { seg: 4 }); k.blob(M(c[i % 2], 'leaf'), [x, h + 0.01, z], [0.032, 0.017, 0.032], { u: 4, v: 7 }); k.blob(M(0xb98a2c, 'leaf'), [x, h + 0.024, z], [0.012, 0.01, 0.012], { u: 3, v: 5 }); }); }
  function hay(k) { k.lathe(M(0xb99a52, 'thatch', { j: 0.03 }), [0, 0, 0], [[0.42, 0], [0.47, 0.12], [0.45, 0.36], [0.33, 0.62], [0.14, 0.82], [0, 0.88]], { seg: 18 }); leaves(k, [0xc4a65a, 0xab8d48, 0xd3b76c, 0x99803f], 420, k => { const t = k.rnd(), a = k.rnd() * TAU, r = 0.47 * pow(1 - pow(t, 1.7), 0.7) + 0.02; return [[cos(a) * r, t * 0.85 + 0.02, sin(a) * r], [cos(a), 0.4, sin(a)], 0.1]; }); k.tube(RAIL[1], [[0, 0.7, 0], [0.02, 1.08, 0]], 0.025); }
  function trough(k) { for (const z of [-0.13, 0.13]) k.box(RAIL[0], [0, 0.17, z], [0.86, 0.2, 0.05], 0.015); for (const x of [-0.42, 0.42]) k.box(RAIL[1], [x, 0.17, 0], [0.05, 0.24, 0.32], 0.015); k.box(M(0x4a6a70, 'glass', { g: 0.9 }), [0, 0.2, 0], [0.8, 0.04, 0.24], 0.005); }

  // What grows on a bed, on its three furrows: [draw(k, x, z, how far)] for a young, a half grown and a ripe plant.
  const GROWS = {
    carrot(k, x, z, t) { const c = [0x557c32, 0x688f3c, 0x476a2a]; each(3 + t * 3, i => { const a = i * 2.4 + x * 9, l = 0.09 + t * 0.07, tip = [x + cos(a) * l * 0.7, 0.03 + l * 1.15, z + sin(a) * l * 0.7]; k.tube(M(c[0], 'leaf'), [[x, 0.02, z], [x + cos(a) * l * 0.25, 0.03 + l * 0.7, z + sin(a) * l * 0.25], tip], 0.006, { n: 2, seg: 4 }); leaves(k, c, 6 + t * 5, k => { const u = 0.35 + 0.7 * k.rnd(); return [[lerp(x, tip[0], u) + k.jit(0.02), lerp(0.03, tip[1], u), lerp(z, tip[2], u) + k.jit(0.02)], norm([cos(a), 0.6, sin(a)]), 0.036 + t * 0.008]; }); }); if (t === 2) k.blob(M(0xc4622a, 'clay'), [x, 0.05, z], [0.034, 0.04, 0.034]); },
    grain(k, x, z, t) { const c = t === 2 ? [0xc9a24a, 0xb78f3e, 0xd8b75f] : [0x7f9440, 0x93a24a, 0x6c8236]; each(4 + t * 2, i => { const h = 0.13 + t * 0.17 + k.jit(0.03), dx = k.jit(0.045), dz = k.jit(0.05), l = k.jit(0.05); k.tube(M(c[i % 3], 'leaf'), [[x + dx, 0.02, z + dz], [x + dx + l * 0.4, h * 0.6, z + dz], [x + dx + l, h, z + dz]], 0.008, { n: 2, seg: 4 }); if (t) k.blob(M(c[(i + 1) % 3], 'leaf'), [x + dx + l, h + 0.03, z + dz], [0.017, 0.055, 0.017], { u: 5, v: 6 }); }); },
    tomato(k, x, z, t) { const c = [0x4f7a34, 0x5d8a3c, 0x456c2e], h = 0.12 + t * 0.16; if (t) k.tube(RAIL[2], [[x, 0, z], [x + 0.01, h + 0.16, z]], 0.012, { seg: 5 }); leaves(k, c, 14 + t * 26, k => { const o = ball(k); return [[x + o[0] * (0.05 + t * 0.03), 0.06 + h * k.rnd(), z + o[2] * (0.05 + t * 0.03)], o, 0.055 + t * 0.012]; }); if (t === 2) each(4, i => k.blob(M(0xc23a26, 'clay', { g: 0.5 }), [x + cos(i * 1.9) * 0.085, 0.1 + i * 0.055, z + sin(i * 1.9) * 0.085], [0.032, 0.03, 0.032])); },
  };
  const crop = (sp, t) => k => each(9, i => GROWS[sp](k, (i % 3 - 1) * U * 0.31 + k.jit(0.02), (floor(i / 3) - 1) * U / 3, t));
  const PIECES = {
    house_1: { size: [3, 2], left: 1, high: 2.2, model: 'mira_house_1' }, house_2: { size: [3, 2], left: 1, high: 2.2, model: 'mira_house_2' }, house_3: { size: [3, 2], left: 1, high: 2.4, model: 'mira_house_3' }, barn: { size: [3, 2], left: 1, high: 2.2, model: 'mira_barn' }, well: { size: [1, 1], high: 1.2, model: 'mira_well' },
    windmill: { size: [3, 3], left: 1, high: 3.4, model: LandmarkRig.DEFS.mira_windmill },
    oak: { size: [1, 1], mid: 1, many: 4, high: 1.0, crown: [1.95, 0.85], draw: oak }, birch: { size: [1, 1], mid: 1, many: 2, high: 1.0, crown: [1.8, 0.4], draw: birch }, pine: { size: [1, 1], mid: 1, many: 2, high: 0.8, crown: [1.5, 0.6], draw: pine },
    bush: { size: [1, 1], mid: 1, many: 3, high: 0.4, draw: bush }, boulder: { size: [1, 1], mid: 1, many: 3, high: 0.4, draw: boulder }, fence: { size: [1, 1], mid: 1, joins: 1, high: 0.5, worn: 0, draw: fence }, lamp: { size: [1, 1], mid: 1, high: 0.4, worn: 0.1, draw: lamp }, sign: { size: [1, 1], mid: 1, high: 0.9, worn: 0.1, draw: sign },
    stock: { size: [1, 1], mid: 1, many: 3, high: 0.6, draw: stock }, bench: { size: [2, 1], mid: 1, high: 0.5, draw: bench }, parapet: { size: [5, 1], mid: 1, many: 2, high: 0.35, worn: 0, draw: parapet }, reeds: { size: [1, 1], mid: 1, many: 3, high: 0.4, worn: 0, walk: 1, bank: 1, draw: reeds }, wild: { size: [1, 1], mid: 1, many: 3, high: 0.2, worn: 0, walk: 1, draw: wild },
    hay: { size: [1, 1], mid: 1, high: 0.8, draw: hay }, trough: { size: [2, 1], mid: 1, high: 0.3, draw: trough }, ship: { size: [3, 3], mid: 1, high: 0.9, worn: 0.8 },
  };
  // The picture of a piece, its kind and the way it faces, at S canvas px for each px.
  const defs = {};
  function modelOf(id, many, world) { const P = PIECES[id], key = id + many + world; return P.model || (defs[key] = defs[key] || { id: 'land_' + key, world, seed: 11 + many * 7, fw: P.size[0], fh: P.size[1], left: 0, draw: (k, W) => P.draw(k, W, many) }); }
  const picture = (id, many, q, world, S) => BldgRig.picture(modelOf(id, many, world), S, VIEWS[q]);

  // ── on the screen ───────────────────────────────────────────────────────
  const CH = 160, WET = 0.2, HERO = 68, E = 1e-3;          // side of a square of the picture, px; how far the water lies below the banks
  const soft = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); return c; }, radial = (g, w, h, stops) => { g.setTransform(w / 2, 0, 0, h / 2, w / 2, h / 2); const q = g.createRadialGradient(0, 0, 0, 0, 0, 1); for (const [t, c] of stops) q.addColorStop(t, c); g.fillStyle = q; g.fillRect(-1, -1, 2, 2); };
  // Whoever takes less floor than a wall or a thing lies wholly behind it, or beside it: 1 a first, -1 b first, 0 either.
  const order = (a, b) => { const ab = a.x1 <= b.x0 + E || a.y1 <= b.y0 + E, ba = b.x1 <= a.x0 + E || b.y1 <= a.y0 + E; return ab === ba ? 0 : ab ? 1 : -1; }, meet = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  function sorted(list) {                                             // from the back to the front; only what overlaps on the screen has an order
    const left = list.slice().sort((a, b) => a.foot.x0 + a.foot.y0 - b.foot.x0 - b.foot.y0), wait = new Map(left.map(q => [q, []])), out = [], done = new Set(); for (let i = 0; i < left.length; i++) for (let j = i + 1; j < left.length; j++) if (meet(left[i].at, left[j].at)) { const o = order(left[i].foot, left[j].foot); if (o) wait.get(o > 0 ? left[j] : left[i]).push(o > 0 ? left[i] : left[j]); }
    const put = q => { if (done.has(q)) return; done.add(q); wait.get(q).forEach(put); out.push(q); }; left.forEach(put); return out;
  }
  function* stage(P, S) {                                             // yields between its steps; returns what draws the land
    const { def, view: V } = P, near = v => round(v * S) / S, M = mapOf(P), G = GROUNDS[def.world], Texture = new THREE.WebGLRenderTarget(1, 1).texture.constructor, tex = (d, w, h, f) => { const t = new Texture(); Object.assign(t, { isDataTexture: true, image: { data: d, width: w, height: h }, generateMipmaps: false, flipY: false, unpackAlignment: 1, magFilter: f, minFilter: f, needsUpdate: true }); return t; }, dug = new Uint8Array(P.w * P.h * 4), map = tex(M.data, M.w, M.h, THREE.LinearFilter), beds = tex(dug, P.w, P.h, 1003), colours = [...G.grass, ...G.earth, ...G.stone, ...G.rock, ...G.soil, ...G.water].flatMap(rgb);
    function ground(cv, X, Y, [a, b, w, h]) {                         // the bare ground of the part a, b, w, h of a canvas whose corner is X, Y
      const g = open(); if (!g) return false; const { r, u } = g, C = r.domElement; u.uMap.value = map; u.uBeds.value = beds; u.uSize.value = [P.w, P.h]; u.uRect.value = [X + a / S, Y + b / S, 1 / S, h]; u.uTop.value = P.top; u.uRim.value = def.rim || 0; u.uBlade.value = G.blade; u.uStair.value.fill(0); P.stairs.forEach((q, i) => u.uStair.value.set([q[0], q[1], q[2] + 1, q[3] + 1], i * 4)); u.uC.value.set(colours);
      if (C.width < w || C.height < h) r.setSize(max(w, C.width), max(h, C.height), false); r.setRenderTarget(null); r.setScissorTest(false); r.setViewport(0, 0, w, h); r.clear(); r.render(g.scene, g.cam); cv.getContext('2d').drawImage(C, 0, C.height - h, w, h, a, b, w, h); return CharRig.available();
    }
    // a thing with its picture: foot, the floor it takes; at, dark: what its picture and its shadow cover
    const stand = (pic, x, y, lift, foot) => { const p = V.to(x, y, lift), X = near(p.x), Y = near(p.y), on = b => b && { x: X + b.x, y: Y + b.y, w: b.w, h: b.h }; return { pic, x: X, y: Y, foot, at: on(pic.box), dark: on(pic.shadeBox) }; };
    const things = [], sails = [], smoke = [];
    for (const t of P.things) {
      yield; const pic = t.id === 'ship' ? parked(t, S) : picture(t.id, t.many, t.q, def.world, S); if (!pic) return null; const q = stand(pic, t.at.x, t.at.y, t.box.lift, t.box); q.t = t; things.push(q); for (const m of pic.smoke) smoke.push({ x: q.x + m.x, y: q.y + m.y });
      const d = t.P.model && t.P.model.turn; if (d) { yield; const W = VIEWS[t.q], [a, b, c] = d.at, flat = BldgRig.picture(d, S, { id: 'flat' + t.q, right: [1, 0, 0], up: [0, 1, 0], eye: [0, 0, 1], sun: W.sun, soft: 0.07 }); if (!flat) return null; sails.push({ flat, rate: d.rate, x: q.x + (a * W.right[0] + c * W.right[2]) * UNIT, y: q.y - (a * W.up[0] + b * W.up[1] + c * W.up[2]) * UNIT, m: [W.right[0], -W.up[0], 0, W.up[1]] }); }
    }
    const drift = P.drift.filter(([u, v]) => { const p = V.to(u * T, v * T, -WET); return !things.some(q => !q.t.P.walk && meet(q.at, { x: p.x - 20, y: p.y - 4, w: 40, h: 8 })); });   // light on the water, where nothing stands before it
    const heap = new Map(), cell = (i, j) => i * 4096 + j, none = []; for (const q of things) { const b = q.at, d = q.dark || b, k = v => floor(v / CH); for (let j = k(min(b.y, d.y)); j <= k(max(b.y + b.h, d.y + d.h)); j++) for (let i = k(min(b.x, d.x)); i <= k(max(b.x + b.w, d.x + d.w)); i++) { const K = cell(i, j); if (!heap.has(K)) heap.set(K, []); heap.get(K).push(q); } }   // what reaches into each square
    // the beds of the fields, as tend() last heard of them
    const plants = new Map(), told = new Map(), grown = (name, many) => { const id = 'crop_' + name; PIECES[id] = PIECES[id] || { size: [1, 1], mid: 1, draw: crop(name.slice(0, -1), +name.slice(-1)) }; return picture(id, many, 0, def.world, S); };
    for (const sp of def.crops || []) for (let i = 0; i < 3; i++) { yield; if (!grown(sp + i, 0)) return null; }
    const { bounds: B } = P, I0 = floor((B.x0 - 40) / CH), J0 = floor((B.y0 - 40) / CH), I1 = floor((B.x1 + 40) / CH), J1 = floor((B.y1 + 40) / CH), SIDE = ceil(CH * S) + 2, squares = new Map(); let ring = null;
    const square = (i, j) => squares.get(cell(i, j)), out = c => c.i < ring[0] || c.j < ring[1] || c.i > ring[2] || c.j > ring[3];   // ring: the squares worth keeping
    // Works at one square: the next part of what is left to paint of it, or all. False without a graphics card.
    function bake(i, j, all) {
      let c = square(i, j); if (!c) { let old = null; if (ring) for (const q of squares.values()) if (out(q)) { old = q; squares.delete(cell(q.i, q.j)); break; } c = { i, j, x: i * CH - 1 / S, y: j * CH - 1 / S, cv: old ? old.cv : soft(SIDE, SIDE, () => {}), todo: range(4, k => { const a = round(SIDE * k / 4); return [0, a, SIDE, round(SIDE * (k + 1) / 4) - a]; }) }; squares.set(cell(i, j), c); }
      const g = c.cv.getContext('2d'); do {
        const b = c.todo[0]; g.setTransform(1, 0, 0, 1, 0, 0); if (!ground(c.cv, c.x, c.y, b)) return false; g.save(); g.beginPath(); g.rect(...b); g.clip(); g.setTransform(S, 0, 0, S, -c.x * S, -c.y * S); const here = { x: c.x + b[0] / S, y: c.y + b[1] / S, w: b[2] / S, h: b[3] / S }, list = [...heap.get(cell(i, j)) || none, ...plants.values()];
        for (const q of list) if (q.dark && meet(q.dark, here)) q.pic.drawShade(g, q.x, q.y); for (const q of sorted(list.filter(q => meet(q.at, here)))) q.pic.draw(g, q.x, q.y); g.restore(); c.todo.shift();
      } while (all && c.todo.length); return true;
    }
    // Something changed within this box of the picture.
    function touch(b) { for (const c of squares.values()) { const x0 = max(0, floor((b.x - c.x) * S)), y0 = max(0, floor((b.y - c.y) * S)), x1 = min(SIDE, ceil((b.x + b.w - c.x) * S)), y1 = min(SIDE, ceil((b.y + b.h - c.y) * S)); if (x1 > x0 && y1 > y0) c.todo.push([x0, y0, x1 - x0, y1 - y0]); } }
    // ── people on it ──
    const flat = V.px([-SUN[0] / SUN[1], 0, -SUN[2] / SUN[1]]), l = hypot(SUN[0], SUN[2]), side = V.px([-SUN[2] / l, 0, SUN[0] / l]), s = side.x < 0 ? -1 : 1, fall = [s * side.x / UNIT, s * side.y / UNIT, -flat.x / C, -flat.y / C], Q = 1.25, slip = soft(118 * Q, 118 * Q, () => {}), ink = slip.getContext('2d'), foot = soft(96, 64, (g, w, h) => radial(g, w, h, [[0, 'rgba(8,8,14,.8)'], [0.45, 'rgba(8,8,14,.5)'], [1, 'rgba(8,8,14,0)']])), cloud = soft(64, 64, (g, w, h) => radial(g, w, h, [[0, 'rgba(226,220,210,.5)'], [0.6, 'rgba(226,220,210,.2)'], [1, 'rgba(226,220,210,0)']])), glint = soft(64, 16, (g, w, h) => radial(g, w, h, [[0, 'rgba(236,246,240,.9)'], [0.4, 'rgba(214,234,230,.35)'], [1, 'rgba(210,230,230,0)']]));
    // How much of the sun reaches someone at a spot of the floor, 0..1: worked out once for each dot, three to a tile.
    const DOT = T / 3, DW = P.w * 3 + 1, dots = new Float32Array(DW * (P.h * 3 + 1)).fill(-1), dotAt = (i, j) => { const k = clamp(j, 0, P.h * 3) * DW + clamp(i, 0, DW - 1); if (dots[k] < 0) dots[k] = (sunOn(i * DOT, j * DOT, 0.35) + sunOn(i * DOT, j * DOT, 0.8)) / 2; return dots[k]; };
    const sunAt = (x, y) => { const u = x / DOT, v = y / DOT, i = floor(u), j = floor(v); return lerp(lerp(dotAt(i, j), dotAt(i + 1, j), u - i), lerp(dotAt(i, j + 1), dotAt(i + 1, j + 1), u - i), v - j); };
    function sunOn(x, y, h) {
      const a = [x / UNIT, P.rise(x / T, y / T) + h, y / UNIT]; for (const { box: b, P: p, x0, x1, y0, y1 } of P.things) {
        if (p.walk) continue; if (p.crown) { const c = [(x0 + x1) / 2 * U - a[0], b.lift + p.crown[0] - a[1], (y0 + y1) / 2 * U - a[2]], t = c[0] * SUN[0] + c[1] * SUN[1] + c[2] * SUN[2]; if (t > 0 && c[0] ** 2 + c[1] ** 2 + c[2] ** 2 - t * t < p.crown[1] ** 2) return 0; continue; }
        if (b.high < 0.7) continue; let t0 = 0.02, t1 = 9; for (const [o, d, lo, hi] of [[a[0], SUN[0], b.x0 / UNIT, b.x1 / UNIT], [a[1], SUN[1], b.lift, b.lift + b.high * 0.85], [a[2], SUN[2], b.y0 / UNIT, b.y1 / UNIT]]) { const p = (lo - o) / d, q = (hi - o) / d; t0 = max(t0, min(p, q)); t1 = min(t1, max(p, q)); } if (t0 < t1) return 0;
      }
      for (let t = 0.2; t < 2; t += 0.2) { const u = floor((a[0] + SUN[0] * t) / U), v = floor((a[2] + SUN[2] * t) / U); if (u >= 0 && v < P.h && P.upper(u, v) && a[1] + SUN[1] * t < P.top) return 0; } return 1;
    }
    const dot = d => [V.right, V.up, V.eye].map(q => d[0] * q[0] + d[1] * q[1] + d[2] * q[2]), KEY = dot(SUN), SKY = dot(norm([0.5, 1, -0.3])), covers = new Set();
    const hides = HallRig.hides, stone = { x: 0, y: 0, w: 104, h: 128 }, veil = soft(stone.w * S, stone.h * S, () => {}), mask = veil.getContext('2d');
    return {
      plan: P, views: [], things: [], near: null, square, squares, bake,
      get bytes() { let n = 0; for (const c of squares.values()) n += c.cv.width * c.cv.height * 4; for (const p of new Set([...things, ...plants.values()].map(q => q.pic).concat(sails.map(q => q.flat)))) n += p.bytes; return n; },
      // tell(x, y): null for a bed that is not dug, else { wet, crop: its name and how far it is 0..2, or null }
      tend(tell) {
        let change = false; for (const [x, y] of P.fields) { const b = tell(x, y), v = b ? (b.wet ? 'w' : 'd') + (b.crop || '') : '', key = y * P.w + x; if ((told.get(key) || '') === v) continue; told.set(key, v); change = true; dug.set([b ? 255 : 0, b && b.wet ? 255 : 0, 0, 255], key * 4); plants.delete(key);
          if (b && b.crop) { const pic = grown(b.crop, 0); if (pic) plants.set(key, stand(pic, (x + 0.5) * T, (y + 0.5) * T, 0, { x0: x * T + 4, x1: (x + 1) * T - 4, y0: y * T + 4, y1: (y + 1) * T - 4, high: 0.3 })); } const p = V.to((x + 0.5) * T, (y + 0.5) * T); touch({ x: p.x - 46, y: p.y - 52, w: 108, h: 80 }); }
        if (change) beds.needsUpdate = true;
      },
      draw(g, x, y, k0, t = 0) {
        const m = g.getTransform(), x0 = -m.e / m.a - x, y0 = -m.f / m.d - y, i0 = max(I0, floor(x0 / CH)), i1 = min(I1, floor((x0 + g.canvas.width / m.a) / CH)), j0 = max(J0, floor(y0 / CH)), j1 = min(J1, floor((y0 + g.canvas.height / m.d) / CH)); ring = [max(I0, i0 - 1), max(J0, j0 - 1), min(I1, i1 + 1), min(J1, j1 + 1)]; let spare = true;
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { let c = square(i, j); if (!c || c.todo.length) { spare = false; if (!bake(i, j, true)) continue; c = square(i, j); } g.drawImage(c.cv, x + c.x, y + c.y, SIDE / S, SIDE / S); }
        for (let j = ring[1]; spare && j <= ring[3]; j++) for (let i = ring[0]; spare && i <= ring[2]; i++) { const c = square(i, j); if (!c || c.todo.length) { bake(i, j); spare = false; } }   // a quarter of one more each frame, for the next steps
        for (const q of sails) { g.save(); g.translate(x + q.x, y + q.y); g.transform(...q.m, 0, 0); g.rotate(t * q.rate); q.flat.draw(g, 0, 0); g.restore(); }
        g.save(); g.globalCompositeOperation = 'lighter'; for (const [u, v, w, dx, dy] of drift) { const f = (t * 0.16 * (0.7 + w * 0.6) + w) % 1, p = V.to((u + dx * (f - 0.5) * 1.6) * T, (v + dy * (f - 0.5) * 1.6) * T, -WET); if (p.x < x0 - 30 || p.x > x0 + g.canvas.width / m.a + 30 || p.y < y0 - 30 || p.y > y0 + g.canvas.height / m.d + 30) continue; g.globalAlpha = 0.34 * sin(f * PI) ** 2; const a = Math.atan2((dx + dy) * B1, (dx - dy) * A1), n = 13 + 12 * w; g.save(); g.translate(x + p.x, y + p.y); g.rotate(a); g.drawImage(glint, -n, -1.6, n * 2, 3.2); g.restore(); } g.restore();
      },
      cast(g, X, Y, h, L, c) {                                        // their own outline laid on the ground away from the sun, and the dark right under the feet
        const sun = L.sun; if (sun > 0.05) { ink.setTransform(Q, 0, 0, Q, 0, 0); ink.globalCompositeOperation = 'source-over'; ink.clearRect(0, 0, 118, 118); if (c.draw(ink, 59, 96)) { ink.globalCompositeOperation = 'source-in'; ink.fillStyle = '#0b0d1c'; ink.fillRect(0, 0, 118, 118); g.save(); g.globalAlpha = 0.52 * sun; g.translate(X, Y); g.transform(...fall, 0, 0); g.drawImage(slip, -59, -96, 118, 118); g.restore(); } }
        const w = 40 * h / HERO; g.save(); g.globalAlpha = 0.8; g.drawImage(foot, X - w / 2, Y - w / 4, w, w / 2); g.restore();
      },
      // Whoever stands behind something is drawn first, so what hides them is laid over them again: see-through for the hero.
      over(g, x, y, fx, fy, own) {
        const p = P.see(fx, fy); stone.x = near(p.x - 34); stone.y = near(p.y - 88); covers.clear(); let any = false; const look = q => { if (meet(q.at, stone)) { covers.add(q); if (hides(q.foot, fx, fy)) any = true; } };
        for (let j = floor(stone.y / CH); j <= floor((stone.y + stone.h) / CH); j++) for (let i = floor(stone.x / CH); i <= floor((stone.x + stone.w) / CH); i++) (heap.get(cell(i, j)) || none).forEach(look); plants.forEach(look); if (!any) return;
        const laid = sorted([...covers]).filter((q, i, all) => q.over = hides(q.foot, fx, fy) || all.slice(0, i).some(b => b.over && meet(b.at, q.at) && order(b.foot, q.foot) > 0)), see = own && laid.some(q => q.at.h > 60); mask.setTransform(1, 0, 0, 1, 0, 0); mask.clearRect(0, 0, veil.width, veil.height); mask.setTransform(S, 0, 0, S, -stone.x * S, -stone.y * S);
        for (const q of laid) q.pic.draw(mask, q.x, q.y); if (see) g.globalAlpha = 0.42; g.drawImage(veil, x + stone.x, y + stone.y, stone.w, stone.h); g.globalAlpha = 1;
      },
      shine(x, y) { const sun = sunAt(x, y), k = 0.10 + 0.90 * sun; return { key: [1.75 * k, 1.56 * k, 1.28 * k], dir: KEY, key2: [0.16, 0.20, 0.27], dir2: SKY, amb: [0.47, 0.48, 0.52], grit: 0.35, casts: [], sun }; },
      drawNight(g, x, y, k0, t = 0) { for (const q of smoke) for (let i = 0; i < 7; i++) { const f = (t * 0.09 + i / 7 + rand(i, q.x | 0)) % 1, r = 5 + f * 20; g.globalAlpha = 0.55 * min(1, f * 7) * (1 - f) ** 1.4; g.drawImage(cloud, x + q.x + f * 30 + sin(t * 0.7 + i * 2 + f * 4) * 4 - r, y + q.y - f * 78 - r, r * 2, r * 2); } g.globalAlpha = 1; },
    };
  }
  // The ship on its pad: a picture of ship_rig.js, and its outline as the shadow.
  function parked(t, S) {
    const { hull, width, heading } = t.o; ShipRig.prepareStep([hull], 1e4, true); const r = ShipRig.create(hull, { width, auto: false, cold: true, pitch: 0.52, persp: 0.1 }), side = ceil(width * 1.25), box = { x: -side / 2, y: -side / 2 - 20, w: side, h: side }, shadeBox = { x: box.x + 14, y: box.y + 14, w: side, h: side }; r.heading = heading; r.close = true; if (!ShipRig.render([r], S)) return null;
    const day = soft(round(side * S), round(side * S), g => { g.scale(S, S); r.draw(g, side / 2, side / 2); g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(120,88,58,.16)'; g.fillRect(0, 0, side, side); }), shade = soft(day.width >> 1, day.width >> 1, (g, w) => { g.filter = 'blur(3px)'; g.drawImage(day, 0, 0, w, w); g.filter = 'none'; g.globalCompositeOperation = 'source-in'; g.fillStyle = 'rgba(11,12,28,.58)'; g.fillRect(0, 0, w, w); });
    const put = (c, b) => (g, x, y) => g.drawImage(c, x + b.x, y + b.y, b.w, b.h); return { day, box, shadeBox, smoke: [], bytes: day.width * day.height * 5, draw: put(day, box), drawShade: put(shade, shadeBox) };
  }
  // Works for up to ms at the stage of a plan and then at the squares a W x H px screen shows round its start: 0 once all is there.
  let work = null;
  function prepareStep(P, S, ms, W, H) {
    if (!work || work.P !== P || work.S !== S) work = { P, S, run: stage(P, S), r: null, all: false }; const t0 = performance.now(), late = () => performance.now() - t0 >= ms;
    while (!work.r) { const n = work.run.next(); if (n.done) { if (!n.value) { work = null; return 1; } work.r = n.value; } if (late()) return 1; }
    if (!work.all) { const p = P.see((P.start.x + 0.5) * T, (P.start.y + 0.75) * T), at = (v, o) => floor((v + o) / CH); for (let j = at(p.y, -H * 0.6); j <= at(p.y, H * 0.6); j++) for (let i = at(p.x, -W * 0.6); i <= at(p.x, W * 0.6); i++) if (!work.r.square(i, j)) { work.r.bake(i, j, true); if (late()) return 1; } work.all = true; } return 0;
  }
  const ready = P => work && work.P === P ? work.r : null, forget = () => { work = null; gpu = null; };
  return { plan, picture, modelOf, sorted, turn, prepareStep, ready, forget, PIECES, GROWS, GROUNDS, VIEWS, SUN, CH };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = LandRig;
