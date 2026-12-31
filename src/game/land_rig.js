// land_rig.js — open land under the turned camera of hall_view.js: its ground, and everything that stands on it, built in code.
//
// A stretch of land is plain data (tools/world_demo/patch.js shows one). plan(def) turns it into what walking, taps and the
// picture have in common and needs no DOM; stage(plan, scale) draws it. The picture is cut into squares of CH px: only those on
// the screen and a step around it exist, and a frame paints a quarter of one. A square holds the ground, the shadows on it and
// all that stands there; people are drawn over it, and over() lays whatever hides them on top again.
//
//   def   world, w, h     tiles; rows: one letter each, '^' the upper level, '#' solid rock, '=' a bridge, 'p' boards one can walk on with the water still under them, 'f' a field, anything else open ground
//         earth           a name in GROUNDS, where it is not the world's own; cave: under the earth, lit by lamps only
//         walls           'stone', 'plates' or 'slabs': what is rock ('#') stands as a wall somebody built, of blocks, of metal or of large smooth stones; paving is laid the same way
//         peaks           [[x, y, height, radius, flat], ...]: mountains on the upper level past the edges x = 0 and y = 0; flat: cut off level at that height
//         falls           [[x0, x1, y, from, to], ...]: water that drops at the line y, heights in units; low water is at 0
//         top             how high the upper level lies, units; stairs: [[x0, y0, x1, y1]], rising to the back
//         edge            'stone': the upper level ends in a wall somebody built, straight and in courses (a quay), not in rock
//         ice             [[half width, [x, y], ...], ...]: smooth ice, as wide as a stream would be; one can walk on it (ground 'ice'), and a path leads over it as on land · under: [[x, y], ...]: something
//                         long and dark that goes round there below it
//         streams, paths  [half width, [x, y], ...] and [kind, half width, [x, y], ...] with kind 'dirt' or 'stone', in tiles
//         sight           [x0, y0, x1, y1]: the tiles the view may be on; rim: how far the land goes on past its edge, to be seen only
//         things          [piece, x, y, { turn, act, name, find, ... }]: x, y is the tile of its door, or its left front one;
//                         turn 1 faces down right (along x) instead of down left (along y); find: what the game may take away or change
//         woods           [[x0, y0, x1, y1, how thick 0..1, [pieces], room], ...]: grown by chance on free grass, `room` tiles off
//                         every way; pieces of the bank (reeds) grow in the water along it. A 7th value of 1: what grows can be taken away, as a
//                         thing with a `find` of the kind its piece names (node)
//         clear           [[x0, y0, x1, y1], ...]: where none of it grows · glade: the same for what has a crown · salt: a number that makes it fall otherwise than elsewhere
//         airy            1: none of it shuts in a spot of open ground; `ways` (land_areas.js) say where one comes in
//         outlook         [x, y, radius, zoom, up]: a spot from which the view widens, and lifts by `up` px
//   plan  gaze(x, y)      { up, zoom } of the view there: near the mountains it lifts, so that they show
//         open            under the sky, so the player may look from nearer and farther
//         view, see, spot, rise, sight, top      as a hall's; solid(x, y), ground(x, y)
//         things, finds   what stands there for good, each with its box; and what has a `find`, which stands only once place() says so
//         place([{ key, id, x, y, o }], bare)    all that stands there now and may change; returns the same as things, by key. What only
//                         covers the ground (walk) is gone from under it, and from the tiles [x, y] of bare
//         kept            pictures somebody else draws here (land_vault.js), held as long as the land's own
//         thing(id, x, y, o)   where a piece would stand: its tiles x0 y0 x1 y1, box, door, and at, where its picture is drawn
//   What turns on a model (its `turn`) turns in the plane of its front; side: 1 in that of its right side.
//   planning(def, placed)   the same a little at a time: a generator that returns the plan. prepareStep, ready, forget, bytes: the pictures
// What can stand on it: land_pieces.js. GROUNDS[world]: the colours of its earth.
const LandRig = (() => {
  'use strict';
  const { sin, cos, min, max, abs, sqrt, hypot, floor, ceil, round, PI, pow } = Math, TAU = PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, range = (n, f) => Array.from({ length: n }, (_, i) => f(i));
  const V = HallView.turned, { UNIT, TILE: T, U } = HallView, norm = v => { const l = hypot(...v) || 1; return v.map(q => q / l); }, rand = (i, k) => { let t = Math.imul(i * 73856093 ^ k * 19349663, 1274126177); t = Math.imul(t ^ t >>> 15, 1 | t); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const SUN = norm([-0.42, 1, 0.72]);   // towards the sun, in the scene: from the left of the screen and a little in front

  // ── the camera and the sun as a model turned by quarter turns sees them ──
  const turn = (v, q) => q ? [-v[2], v[1], v[0]] : v, VIEWS = [0, 1].map(q => ({ id: 'land' + q, right: turn(V.right, q), up: turn(V.up, q), eye: turn(V.eye, q), sun: turn(SUN, q), soft: 0.07 }));

  // ── the ground's colours ────────────────────────────────────────────────
  // grass: the body of it, where the sun has bleached it, in the hollows · earth: light, dark · stone: three of the paving, its joints · rock: light, dark · soil · water: by the bank, deep · ice: by the bank, two of its middle · the haze it fades into · foam: the light on its water, times this · hot: its water is fire, and lights the night in this colour · snow: from how high the mountains carry it, units
  const GROUNDS = {
    mira: { grass: [0x769448, 0x8da854, 0x5f8044], earth: [0xb98d5e, 0x9f7449], stone: [0xb4a792, 0xa0927e, 0xc6b9a2, 0x7a6a4e], rock: [0xb7a68c, 0x94826a], soil: [0x7a4c30], water: [0x5fb0a8, 0x2f7f8c], haze: 0xb4c6c6 },
    mira_cave: { grass: [0x3f8a6c, 0x58ab84, 0x2f6f58], earth: [0x7d7062, 0x63574c], stone: [0x8d8274, 0x776c60, 0x9d9284, 0x40372f], rock: [0x8a7c6e, 0x5e5247], soil: [0x3a2c22], water: [0x3fa4a4, 0x1c5f72], haze: 0x050408 },
    cinder: { grass: [0x51474a, 0x685b5b, 0x37302f], earth: [0x7a5546, 0x604135], stone: [0x655a5c, 0x544a4d, 0x786b6b, 0xd8561e], rock: [0x5e5054, 0x3e3439], soil: [0x3a2826], water: [0xff9a3c, 0xc03a16], haze: 0x7c5e54, foam: [1.35, 0.95, 0.5], snow: 99, hot: [1, 0.42, 0.14] },
    cinder_cave: { grass: [0x5c4440, 0x76544c, 0x45332f], earth: [0x74564a, 0x594038], stone: [0x80706c, 0x6a5c59, 0x948480, 0x382b29], rock: [0x7a6058, 0x4e3c38], soil: [0x33201c], water: [0xff8a30, 0xa82f12], haze: 0x080303, foam: [1.35, 0.95, 0.5] },
    sorn: { grass: [0xcaa574, 0xd8b686, 0xb8946a], earth: [0xbe8c60, 0xa3724a], stone: [0xcdbda0, 0xb8a78a, 0xdccdb2, 0x8a785a], rock: [0xcf8a5c, 0xa3603e], soil: [0x94623c], water: [0x5fb8b8, 0x2f8a9c], haze: 0xdcc6a2, snow: 99 },
    sorn_cave: { grass: [0x9c7c54, 0xb09064, 0x7c6142], earth: [0x927454, 0x735a40], stone: [0x9c8a70, 0x867559, 0xaf9e82, 0x4c3f2e], rock: [0x9a7650, 0x6a4f36], soil: [0x4a3220], water: [0x3fa4a4, 0x1c5f72], haze: 0x080502 },
    dusk: { grass: [0xa3b1ca, 0xccd6e8, 0x4e6a66], earth: [0x857882, 0x6a5e6c], stone: [0x949cab, 0x7f8899, 0xa9b1be, 0x525b6a], rock: [0x858ca6, 0x5e6482], soil: [0x5a4860], water: [0x3f629a, 0x142448], ice: [0xe6f0fa, 0x9fc4e4, 0x74a4d2], haze: 0xb0bcd8, foam: [1, 1, 1.1], snow: 0.9 },
    dusk_cave: { grass: [0x4c4478, 0x62589a, 0x393360], earth: [0x665a7c, 0x4e4462], stone: [0x7c7494, 0x686080, 0x8e86a6, 0x342e48], rock: [0x6e6490, 0x484064], soil: [0x2a2036], water: [0x4a78c8, 0x26408a], ice: [0xd8ecfa, 0x86b6e6, 0x5c90d4], haze: 0x040308, foam: [1, 0.95, 1.2] },
    under_ice: { grass: [0x8ea2c6, 0xb0c0da, 0x6c84ae], earth: [0x64769c, 0x53678e], stone: [0x9aa8c4, 0x8694b4, 0xb0bcd4, 0x4a587c], rock: [0x8fb8e0, 0x5a86c0], soil: [0x2a2036], water: [0x4a78c8, 0x26408a], ice: [0xc4dcec, 0x5f9cd4, 0x3670bc], haze: 0x060a1c, foam: [1, 0.95, 1.2] },
    vesper: { grass: [0x43896a, 0x5da27a, 0x2f6a58], earth: [0x8f7a5c, 0x725f48], stone: [0x9cb0aa, 0x869a96, 0xb0c2bc, 0x4c625e], rock: [0x80988f, 0x5a716c], soil: [0x4c3a2c], water: [0x52c0c4, 0x237c94], haze: 0x9ccac8 },
    vesper_cave: { grass: [0x2f7f74, 0x46a08e, 0x235e58], earth: [0x66706a, 0x4e5854], stone: [0x788a86, 0x657672, 0x8a9c98, 0x2f3e3c], rock: [0x6e827c, 0x475854], soil: [0x2a2a22], water: [0x3fb0b4, 0x1a6478], haze: 0x030607 },
    selene: { grass: [0x868999, 0x999cab, 0x707383], earth: [0x74767f, 0x5e606b], stone: [0xaab0bc, 0x989eab, 0xbcc2cc, 0x5f636f], rock: [0xb0b2be, 0x8a8c9a], soil: [0x5a5c68], water: [0xc6cad8, 0x8c91a6], ice: [0xdceef8, 0x9cc8e4, 0x6a9cc8], haze: 0x2c3040, foam: [1.1, 1.12, 1.25], snow: 99 },
    selene_cave: { grass: [0x7a7e8c, 0x9296a4, 0x606472], earth: [0x74767f, 0x5a5c66], stone: [0x9498a4, 0x80848f, 0xa6aab4, 0x3e424c], rock: [0x858894, 0x595c68], soil: [0x3a3c46], water: [0x50c4d8, 0x1c7494], haze: 0x040508, foam: [0.9, 1.05, 1.1] },
    selene_footings: { grass: [0x7a7e8c, 0x9296a4, 0x606472], earth: [0x74767f, 0x5a5c66], stone: [0x6c7488, 0x5e6578, 0x7a8296, 0x262a36], rock: [0x858894, 0x595c68], soil: [0x3a3c46], water: [0x50c4d8, 0x1c7494], haze: 0x040508, foam: [0.9, 1.05, 1.1] },
    freighter: { grass: [0x5f6a74, 0x707c86, 0x4c5660], earth: [0x5c666e, 0x485058], stone: [0x6c7782, 0x606b76, 0x7a8590, 0x20262c], rock: [0x7f8b97, 0x5a6672], soil: [0x2c3238], water: [0x3f8a9c, 0x1c4c5c], haze: 0x04060a },
  };
  const WALLS = { stone: 1, plates: 2, slabs: 3 };

  // ── plan: the land as numbers ───────────────────────────────────────────
  const K = 4;                                                        // dots of the ground's map per tile
  function nearest(pts, x, y) { let d = 1e9; for (let i = 0; i < pts.length - 1; i++) { const [ax, ay] = pts[i], [bx, by] = pts[i + 1], dx = bx - ax, dy = by - ay, t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1); d = min(d, hypot(x - ax - dx * t, y - ay - dy * t)); } return d; }
  const spot = (x, y) => (y + 99) * 999 + x + 99;                     // a tile as one number, past the edges too
  // Whether a line of half width r + more runs through a spot: lines [r, [x, y], ...]. Each is looked at only near its own legs. hit(n): every one that does.
  function reaches(lines, slack) {
    const legs = lines.flatMap(([r, ...pts], n) => pts.slice(1).map((q, k) => { const p = pts[k], m = r + slack; return { n, r, pts: [p, q], x0: min(p[0], q[0]) - m, x1: max(p[0], q[0]) + m, y0: min(p[1], q[1]) - m, y1: max(p[1], q[1]) + m }; }));
    return (x, y, more, hit) => { let any = false; for (const l of legs) if (x >= l.x0 && x <= l.x1 && y >= l.y0 && y <= l.y1 && nearest(l.pts, x, y) < l.r + more) { if (!hit) return true; any = true; hit(l.n); } return any; };
  }
  // Lumps of 0..1, for what the plan and the picture must agree on.
  const lump = (x, y, k) => { const i = floor(x), j = floor(y), e = t => t * t * (3 - 2 * t), u = e(x - i), v = e(y - j), q = (a, b) => rand((b + 500) * 1009 + a + 500, k); return lerp(lerp(q(i, j), q(i + 1, j), u), lerp(q(i, j + 1), q(i + 1, j + 1), u), v); };
  // How high the rock stands above its level, units: the mountains past the upper level, in ledges; or the walls of a cave, which
  // are cut down to a sill wherever they would hide a floor behind them.
  function crags(def, upper, rock) {
    const { peaks = [], falls = [], top = 0, walls } = def; return (x, y) => {
      if (rock(floor(x), floor(y))) { const open = (way, far) => { for (let k = 0.3; k < far; k += 0.45) for (const m of [-0.8, 0, 0.8]) if (!rock(floor(x + way * k + m), floor(y + way * k - m))) return true; return false; }; const low = open(-1, 7.5) || !open(1, 4); if (walls) return low ? 0.12 : 2.3; return low ? 0.07 + 0.08 * lump(x * 1.3, y * 1.3, 64) : 2.1 + 0.7 * lump(x * 0.6, y * 0.6, 65); }
      const out = max(-x, -y); if (!peaks.length || out < -0.4 || !upper(floor(x), floor(y))) return 0; let h = 0;
      const rough = 0.76 + 0.5 * lump(x * 0.5, y * 0.5, 61); for (const [px, py, high, wide, flat = 99] of peaks) { if (abs(x - px) > wide * 1.4 || abs(y - py) > wide * 1.4) continue; const d = hypot(x - px, y - py) / wide * rough; if (d < 1) h = max(h, min(flat, high * pow(1 - d, 0.72))); }
      h *= 0.80 + 0.40 * (1 - abs(2 * lump(x * 0.75 + 9, y * 0.75, 62) - 1)); const step = 0.8, k = floor(h / step), f = h / step - k; h = step * (k + (f < 0.6 ? f * 0.3 : 0.18 + (f - 0.6) * 2.05)) * clamp((out + 0.4) / 1.1, 0, 1);
      for (const [x0, x1, line, low, high] of falls) if (low >= top && x > x0 - 0.4 && x < x1 + 0.4) { if (y < line && y > line - 4) h = high - top; else if (y >= line && y < line + 2) h = 0; } return h;
    };
  }
  // Lays the land out, a little at a time: yields between its steps and returns the plan. placed: what stands there today (place()).
  function* planning(def, placed = []) {
    const { w, h, rows, top = 1.2, stairs = [], rim = 0 } = def, code = (x, y) => rows[clamp(y, 0, h - 1)][clamp(x, 0, w - 1)], stair = (x, y) => stairs.find(q => x >= q[0] && y >= q[1] && x <= q[2] && y <= q[3]);
    const upper = (x, y) => code(x, y) === '^' && !stair(x, y), bridge = (x, y) => code(x, y) === '=' || code(x, y) === 'p', rock = (x, y) => code(x, y) === '#', crag = crags(def, upper, rock), streams = reaches(def.streams, 1), icy = def.ice ? reaches(def.ice, 1) : () => false, ways = reaches(def.paths.map(q => q.slice(1)), 2), wet = (x, y) => !bridge(x, y) && !rock(x, y) && streams(x + 0.5, y + 0.5, 0.1);
    const kind = new Array(w * h), solid = new Uint8Array(w * h), i = (x, y) => y * w + x, inside = (x, y) => x >= 0 && y >= 0 && x < w && y < h, gap = (t, u, v) => !!t.P.open && t.P.open.includes(t.q ? t.y1 - 1 - v : u - t.x0), each = (t, f) => { for (let v = t.y0; v < t.y1; v++) for (let u = t.x0; u < t.x1; u++) if (inside(u, v) && !gap(t, u, v)) f(i(u, v)); };
    const kindAt = (x, y) => {
      if (rock(x, y) || crag(x + 0.5, y + 0.5) > 0.12) return 'rock'; const up = upper(x, y), edge = up && [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1]].some(([a, b]) => !upper(x + a, y + b) && !stair(x + a, y + b)), way = [0, 0]; ways(x + 0.5, y + 0.5, 0, n => { way[+(def.paths[n][0] === 'stone')] = 1; });
      return edge ? 'cliff' : wet(x, y) ? 'water' : bridge(x, y) || stair(x, y) || way[1] ? 'stone' : way[0] ? 'dirt' : icy(x + 0.5, y + 0.5, 0) ? 'ice' : code(x, y) === 'f' ? 'field' : 'grass';
    };
    for (let y = 0; y < h; y++) { for (let x = 0; x < w; x++) { const k = kind[i(x, y)] = kindAt(x, y); solid[i(x, y)] = +(k === 'cliff' || k === 'water' || k === 'rock'); } yield; }
    const known = (x, y) => inside(x, y) ? kind[i(x, y)] : kindAt(x, y), list = def.things.slice(), held = new Set(), salt = def.salt || 0; for (const [x0, y0, x1, y1] of def.clear || []) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) held.add(spot(x, y)); const glade = new Set(); for (const [x0, y0, x1, y1] of def.glade || []) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) glade.add(spot(x, y)); for (const [id, x, y] of list) { const P = PIECES[id], [a, b] = P.size, r = max(a, b); for (let v = y - r; v <= y + r; v++) for (let u = x - r; u <= x + r; u++) held.add(spot(u, v)); }
    // a ledge a tree can stand on, and be seen on
    const ledge = (x, y) => { const h = crag(x, y); if ([[0.4, 0], [-0.4, 0], [0, 0.4], [0, -0.4]].some(([a, b]) => abs(crag(x + a, y + b) - h) > 0.34)) return false; if (streams(x, y, 0.8)) return false; for (let k = 0.4; k < 7; k += 0.4) if (crag(x + V.eye[0] * k / U, y + V.eye[2] * k / U) > h + V.eye[1] * k + 0.1) return false; return true; };
    // between what grows and whatever stands beside it there is always a way through, or none that looks like one
    const WAY = 0.45, trunks = new Map(), around = (x, y, f) => { for (let v = -1; v < 2; v++) for (let u = -1; u < 2; u++) if ((u || v) && f(x + u, y + v, hypot(u, v) / 2)) return true; return false; };
    // whoever walks a way is not lost behind a crown on its near side
    const veils = ({ crown }, x, y) => { if (!crown) return false; const s = (crown[0] - 0.55) / V.eye[1] / U; return ways(x + 0.5 - V.eye[0] * s, y + 0.5 - V.eye[2] * s, crown[1] / U * 0.5); };
    for (const q of placed) { const t = thingOf(q.id, q.x, q.y, q.o, 0); for (let v = t.y0; v < t.y1; v++) for (let u = t.x0; u < t.x1; u++) { held.add(spot(u, v)); if (!t.P.walk) trunks.set(spot(u, v), t.P.girth || 0.5); } }
    for (const [n, [x0, y0, x1, y1, thick, pieces, room = 0.8, take]] of (def.woods || []).entries()) for (let y = y0; y <= y1; y++) { for (let x = x0; x <= x1; x++) {
      const k = spot(x, y); if (rand(k, n + 20 + salt) > thick || held.has(k)) continue; const id = pieces[floor(rand(k, n + 40 + salt) * pieces.length)]; if (PIECES[id].crown && glade.has(k)) continue; const bank = PIECES[id].bank, on = known(x, y); if ((on === 'rock' ? !PIECES[id].crag || rock(x, y) || !ledge(x + 0.5, y + 0.5) : on !== (bank ? 'water' : 'grass')) || (bank && upper(x, y)) || ways(x + 0.5, y + 0.5, room) || veils(PIECES[id], x, y)) continue;
      if (bank && ![[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => known(x + a, y + b) === 'grass')) continue; const g = PIECES[id].walk ? 0 : PIECES[id].girth; if (g && inside(x, y) && around(x, y, (u, v, d) => (inside(u, v) && solid[i(u, v)] ? d : 9) - g < WAY || hypot(u - x, v - y) - g - (trunks.get(spot(u, v)) ?? -9) < WAY)) continue;
      held.add(k); if (g) trunks.set(k, g); const N = take && inside(x, y) && PIECES[id].node; list.push(N ? [id, x, y, { find: { kind: 'node', ...N } }] : [id, x, y]);
    } yield; }
    if (def.airy) yield* air(list, def.things.length);
    const joined = new Set(list.filter(q => PIECES[q[0]].joins).map(q => q[0] + spot(q[1], q[2]))), beside = (id, x, y) => [[1, 0], [-1, 0], [0, 1], [0, -1]].reduce((m, [a, b], k) => m + (joined.has(id + spot(x + a, y + b)) << k), 0);
    // Takes away whatever grew (from list[n] on) between open ground and a way in: tile by tile, until all of it can be walked to.
    function* air(list, n) {
      const shut = solid.slice(), grew = new Map(), near = k => [k % w > 0 && k - 1, k % w < w - 1 && k + 1, k >= w && k - w, k < w * (h - 1) && k + w].filter(q => q !== false); list.forEach(([id, x, y, o], m) => { if (!PIECES[id].walk) each(thingOf(id, x, y, o, 0), k => { shut[k] = 1; if (m >= n) grew.set(k, m); }); });
      const seen = new Uint8Array(w * h), todo = Object.values(def.ways).map(q => i(...q.out)), gone = new Set(); todo.forEach(k => { seen[k] = 1; }); const flood = () => { while (todo.length) for (const k of near(todo.pop())) if (!seen[k] && !shut[k]) { seen[k] = 1; todo.push(k); } }; flood(); yield;
      for (let more = true; more;) { more = false; let deep = null; for (const [k, m] of grew) { if (gone.has(m)) continue; const l = near(k); if (!l.some(q => !shut[q] && !seen[q])) continue; if (!l.some(q => seen[q])) { deep = [k, m]; continue; } gone.add(m); shut[k] = 0; seen[k] = 1; todo.push(k); flood(); more = true; } if (!more && deep) { gone.add(deep[1]); shut[deep[0]] = 0; more = true; } yield; }   // deep: behind more than one tree
      if (gone.size) { const keep = list.filter((q, m) => !gone.has(m)); list.length = 0; list.push(...keep); }
    }
    // One thing where it stands: its tiles, its box in px and its kind; what it is on lifts it.
    function thingOf(id, x, y, o = {}, many) {
      const P = PIECES[id], [a, b] = P.size, left = P.left || 0, q = o.turn ? 1 : 0, x0 = q ? x - b + 1 : x - left, x1 = q ? x + 1 : x - left + a, y0 = q ? y - (a - left - 1) : y - b + 1, y1 = q ? y + left + 1 : y + 1, in_ = P.in || 0, F = P.foot || [0, b];   // foot: the rows it really takes, from its back
      const lift = upper(x, y) ? top + crag(x + 0.5, y + 0.5) : P.bank ? -0.2 : 0, box = { x0: x0 * T + in_, x1: x1 * T - in_, y0: (y0 + F[0]) * T + in_, y1: (y0 + F[1]) * T - in_, high: P.high || 0.6, lift, turn: q };
      const at = P.mid ? { x: (x0 + x1) / 2 * T, y: (y0 + y1) / 2 * T } : q ? { x: (x + 1) * T, y: (y + 0.5) * T } : { x: (x + 0.5) * T, y: (y + 1) * T };   // where the model's own middle lies
      return { id, o, P, q, at, box, many: o.kind === undefined ? many : o.kind, x0, y0, x1, y1, door: P.walk ? [x, y] : q ? [x + 1, y] : [x, y + 1] };
    }
    // What the walker bumps into, in px: small round things by their girth, a fence by its rails, houses whole but for the columns of their row that are `open` (a gate, an arch).
    const shapeOf = t => { const g = t.P.girth, b = t.box, m = { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 }; return g && !t.P.joins ? [[m.x, m.y, m.x, m.y, g * T]] : t.P.joins ? [[m.x, m.y, m.x, m.y, g * T], ...[[1, 0], [-1, 0], [0, 1], [0, -1]].filter((_, k) => t.many >> k & 1).map(([a, c]) => [min(m.x, m.x + a * T / 2), min(m.y, m.y + c * T / 2), max(m.x, m.x + a * T / 2), max(m.y, m.y + c * T / 2), g * T])] : !t.P.open ? [[b.x0, b.y0, b.x1, b.y1, 0]] : [...Array(t.P.size[0]).keys()].filter(k => !t.P.open.includes(k)).map(k => t.q ? [b.x0, (t.y1 - 1 - k) * T, b.x1, (t.y1 - k) * T, 0] : [(t.x0 + k) * T, b.y0, (t.x0 + k + 1) * T, b.y1, 0]); };
    const stands = new Map(), all = []; for (const [n, [id, x, y, o]] of list.entries()) { const P = PIECES[id], t = Object.assign(thingOf(id, x, y, o, P.joins ? beside(id, x, y) : floor(rand(n + 7, def.seed || 1) * (P.many || 1))), { n, X: x, Y: y }); all.push(t); if (!P.walk && !t.o.find) { const s = shapeOf(t); each(t, k => { solid[k] = 1; stands.set(k, s); }); } if (n % 64 === 63) yield; }
    const things = all.filter(t => !t.o.find), finds = all.filter(t => t.o.find);
    const rise = (x, y) => { const s = stair(floor(x), floor(y)); return s ? top * clamp((s[3] + 1 - y) / (s[3] + 1 - s[1]), 0, 1) : upper(floor(x), floor(y)) ? top : 0; }, floor_ = HallView.floor(V, (x, y) => rise(x / T, y / T), top);
    const drift = []; for (let y = 0; y < h; y++) { for (let x = 0; x < w; x++) if (kind[i(x, y)] === 'water' && !upper(x, y)) for (const n of [1, 2]) { let best = null, bd = 9; for (const [, ...pts] of def.streams) for (let j = 0; j < pts.length - 1; j++) { const d = nearest([pts[j], pts[j + 1]], x + 0.5, y + 0.5); if (d < bd) { bd = d; best = norm([pts[j + 1][0] - pts[j][0], pts[j + 1][1] - pts[j][1]]); } } if (bd < 0.75) drift.push([x + rand(x * 40 + y, n), y + rand(y * 40 + x, n + 2), rand(x + y * 9, n + 4), ...best]); } yield; }
    const s = def.sight, C = [[s[0], s[1]], [s[2], s[1]], [s[2], s[3]], [s[0], s[3]]].map(([x, y]) => V.to(x * T, y * T)), xs = C.map(p => p.x), ys = C.map(p => p.y);
    // what throws a shadow, by the tile of its middle
    const tall = new Map(), post = t => { if (t.P.walk || !(t.P.crown || t.box.high >= 0.7)) return; const k = spot(floor((t.x0 + t.x1) / 2), floor((t.y0 + t.y1) / 2)); if (!tall.has(k)) tall.set(k, []); tall.get(k).push(t); }; things.forEach(post);
    const now = new Uint8Array(w * h), held_ = new Map(), P = {
      def, open: !def.cave, w, h, top, stairs, crag, rock, mist: (x, y) => def.cave ? 0 : clamp((max(-x, -y, x - w, y - h) - 4) / (rim - 4), 0, 1), gaze: (x, y) => { const o = def.outlook, k = o && hypot(x - o[0], y - o[1]) < o[2]; return { up: k ? o[4] : def.peaks ? 160 * clamp((17 - min(y, x + 8)) / 14, 0, 1) : 0, zoom: k ? o[3] : 1.25 }; }, falls: (def.falls || []).map(([x0, x1, y, low, high]) => ({ x0, x1, y, low, high })), view: V, turned: true, x: 0, y: 0, see: floor_.see, spot: floor_.spot, rise, upper, wet, bridge, planks: (x, y) => code(x, y) === 'p', things, finds,
      solid: (x, y) => !inside(x, y) || !!solid[i(x, y)] || !!now[i(x, y)], shapes: (x, y) => inside(x, y) ? held_.get(i(x, y)) || stands.get(i(x, y)) : null, bare: (x, y) => inside(x, y) && !solid[i(x, y)], pace: 1.2, ground: (x, y) => inside(x, y) ? kind[i(x, y)] : 'cliff', zoom: 1.25, start: def.start, drift, sight: { x0: min(...xs), x1: max(...xs), y0: min(...ys), y1: max(...ys) }, bounds: { x0: V.to(-rim * T, (h + rim) * T).x, x1: V.to((w + rim) * T, -rim * T).x, y0: V.to(-rim * T, -rim * T, top).y, y1: V.to((w + rim) * T, (h + rim) * T).y },
      // What comes and goes: place([{ key, id, x, y, o }]) says all that stands there now, on top of the land's own things, and returns
      // each as a thing by its key. What did not change stays the very same object.
      placed: new Map(), bared: new Set(), kept: [], laid: '', version: 0, thing: thingOf, place(list, bare = []) {
        const was = P.placed, next = new Map(), row = new Set(list.filter(q => PIECES[q.id].joins).map(q => q.id + spot(q.x, q.y))); let change = false;
        for (const { key, id, x, y, o = {} } of list) { const J = PIECES[id].joins, many = J ? [[1, 0], [-1, 0], [0, 1], [0, -1]].reduce((m, [a, b], k) => m + (row.has(id + spot(x + a, y + b)) << k), 0) : o.kind !== undefined ? o.kind : floor(rand(spot(x, y), 7) * (PIECES[id].many || 1)), old = was.get(key); if (old && old.id === id && old.X === x && old.Y === y && old.many === many && old.q === (o.turn ? 1 : 0)) { next.set(key, old); continue; } next.set(key, Object.assign(thingOf(id, x, y, o, many), { X: x, Y: y, key })); change = true; }
        const open = bare.join(' '); if (open !== P.laid) { P.laid = open; change = true; } if (!change && next.size === was.size) return was; P.placed = next; P.version++; { const off = new Set(bare.map(q => spot(...q))); for (const t of next.values()) if (!t.P.walk) for (let v = t.y0; v < t.y1; v++) for (let u = t.x0; u < t.x1; u++) off.add(spot(u, v)); P.bared = new Set(off.size ? things.filter(t => t.P.walk && off.has(spot(t.x0, t.y0))) : []); } now.fill(0); held_.clear(); tall.clear(); things.forEach(post); for (const t of next.values()) { post(t); if (!t.P.walk) { const s = shapeOf(t); each(t, k => { now[k] = 1; held_.set(k, s); }); } } return next;
      },
      // f for whatever may throw its shadow on this tile, until f says true
      shades(x, y, f) { for (let v = y - 5; v <= y + 5; v++) for (let u = x - 5; u <= x + 5; u++) { const q = tall.get(spot(u, v)); if (q) for (const t of q) if (f(t)) return true; } return false; },
    };
    P.place(placed); return P;
  }
  const plan = (def, placed) => { const g = planning(def, placed); for (;;) { const n = g.next(); if (n.done) return n.value; } };
  // The same land as the shader reads it: how much earth, paving, water and upper level lies at each dot, 1/2 on the line between. Yields as planning() does.
  function* mapOf(P) {
    const { def } = P, rim = def.rim || 0, w = P.w + rim * 2, h = P.h + rim * 2, W = w * K, H = h * K, out = new Uint8Array(W * H * 4), ramp = d => clamp(0.5 + d / 2, 0, 1), at = (i) => (i + 0.5) / K - rim;
    function* soft(test) { let a = new Float32Array(W * H), b = new Float32Array(W * H), any = false; for (let v = 0; v < h; v++) for (let u = 0; u < w; u++) if (test(u - rim, v - rim)) { any = true; for (let k = 0; k < K; k++) a.fill(1, (v * K + k) * W + u * K, (v * K + k) * W + u * K + K); } yield; if (!any) return a;
      for (let n = 0; n < 2; n++) for (const s of [1, W]) { for (let y = 0; y < H; y++) { const up = s === 1 ? 0 : y ? -W : 0, dn = s === 1 ? 0 : y < H - 1 ? W : 0; for (let x = 0; x < W; x++) { const i = y * W + x; b[i] = s === 1 ? (a[x ? i - 1 : i] + a[i] + a[x < W - 1 ? i + 1 : i]) / 3 : (a[i + up] + a[i] + a[i + dn]) / 3; } if (y % 64 === 63) yield; } [a, b] = [b, a]; } return a; }
    // Ways and streams, each laid down only where it reaches.
    const lay = lines => { const out = new Float32Array(W * H), dot = (v, up) => max(0, up ? ceil((v + rim) * K) : floor((v + rim) * K)); for (const [r, ...pts] of lines) for (let n = 0; n < pts.length - 1; n++) { const seg = [pts[n], pts[n + 1]], [[ax, ay], [bx, by]] = seg, m = r + 1, x0 = dot(min(ax, bx) - m), x1 = min(W, dot(max(ax, bx) + m, 1)), y1 = min(H, dot(max(ay, by) + m, 1)); for (let y = dot(min(ay, by) - m); y < y1; y++) for (let x = x0; x < x1; x++) { const v = ramp(r - nearest(seg, at(x), at(y))); if (v > out[y * W + x]) out[y * W + x] = v; } } return out; };
    const up = yield* soft(P.upper), deck = yield* soft((x, y) => P.bridge(x, y) && !P.planks(x, y)), of = kind => lay(def.paths.filter(q => q[0] === kind).map(q => q.slice(1))), earth = of('dirt'); yield; const paved = of('stone'); yield; const brook = lay(def.streams); yield;
    for (let y = 0; y < H; y++) { for (let x = 0; x < W; x++) { const i = y * W + x, q = i * 4; out[q] = (def.cave && lump(at(x) * 0.45, at(y) * 0.45, 66) <= 0.73 ? 1 : earth[i]) * 255; out[q + 1] = max(paved[i], deck[i]) * 255; out[q + 2] = (def.edge && up[i] > 0.5 ? 0 : min(brook[i], 1 - deck[i])) * 255; out[q + 3] = up[i] * 255; } if (y % 32 === 31) yield; }
    let n = 0; for (const t of def.sites ? P.things : [...P.things, ...P.placed.values(), ...P.finds]) if (t.P.worn !== 0) {   // where one builds and clears nothing leaves its mark: what stood there is gone without a trace
      for (let y = max(0, floor((t.y0 - 1 + rim) * K)); y < min(H, (t.y1 + 1 + rim) * K); y++) for (let x = max(0, floor((t.x0 - 1 + rim) * K)); x < min(W, (t.x1 + 1 + rim) * K); x++) {   // trodden bare where things stand
      const X = at(x), Y = at(y), i = (y * W + x) * 4; out[i] = max(out[i], ramp((t.P.worn || 0.22) - hypot(max(t.x0 - X, X - t.x1, 0), max(t.y0 - Y, Y - t.y1, 0))) * 250);
    } if (++n % 64 === 0) yield; }
    if (!def.peaks && !def.cave) return { data: out, high: new Uint16Array(2), peak: 0, w: W, h: H, highW: 1, highH: 1 };
    const half = v => { if (v <= 0) return 0; const e = floor(Math.log2(v)); return e < -14 ? 0 : (e + 15 << 10) + floor((v / pow(2, e) - 1) * 1024); }, high = new Uint16Array(W * H * 2).fill(half(1)); let peak = 0;   // r: how high the rock stands, g: how much light is left there
    for (let y = 0; y < H; y++) { for (let x = 0; x < W; x++) { const X = at(x), Y = at(y), q = (y * W + x) * 2; if (!def.cave && X > 0.4 && Y > 0.4) { high[q] = 0; continue; } const c = P.crag(X, Y); let light = 1; if (def.cave && c) { let d = 9; for (let b = -3; b <= 3; b++) for (let a = -3; a <= 3; a++) if (!P.rock(floor(X) + a, floor(Y) + b)) d = min(d, hypot(max(floor(X) + a - X, X - floor(X) - a - 1, 0), max(floor(Y) + b - Y, Y - floor(Y) - b - 1, 0))); light = clamp(1.05 - d / 2.4, 0, 1); } peak = max(peak, c); high[q] = half(c); high[q + 1] = half(light); } if (y % 4 === 3) yield; }
    return { data: out, high, peak: peak && peak + 0.4, w: W, h: H, highW: W, highH: H };
  }

  // ── the ground's picture ────────────────────────────────────────────────
  // Each point of the picture is a line of sight: it comes down from the upper level until it meets rock, stairs, earth or water,
  // and on open ground once more through the grass. All noise is taken from the place on the land, so nothing repeats.
  const f = v => v.toFixed(5), rgb = c => [c >> 16 & 255, c >> 8 & 255, c & 255].map(v => pow(v / 255, 2.2)), A = V.right[0] * UNIT, B = -V.up[0] * UNIT, C = V.up[1] * UNIT, A1 = V.right[0], B1 = -V.up[0];
  const VERT = 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }';
  const FRAG = `
    precision highp float; precision highp int;
    uniform sampler2D uMap, uBeds, uHigh; uniform vec2 uSize; uniform vec4 uRect; uniform float uTop, uRim, uPeak, uCave, uWall, uSnow, uQuay, uIce; uniform vec3 uHaze, uFoam; uniform vec4 uFall[4]; uniform vec4 uStair[4]; uniform vec3 uC[18];
    const vec3 SUN = vec3(${SUN.map(f).join(', ')}), EYE = vec3(${V.eye.map(f).join(', ')}); const float U = ${f(U)}, WET = -0.2;
    float h1(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); vec3 q = vec3(p.xyx) * vec3(1.0, 1.0, 0.973); q = fract(q); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    vec2 h2(vec2 p) { return vec2(h1(p), h1(p + 71.7)); }
    float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x), f.y); }
    float lip(float d, float r) { d = clamp(d / r, 0.0, 1.0); return sqrt(d * (2.0 - d)); }                               // the rounded edge of a slab: d from its rim, r wide
    vec2 at(vec2 P, float h) { float d = P.x / ${f(A)}, s = (P.y + h * ${f(C)}) / ${f(B)}; return vec2(s + d, s - d) * 0.5; }
    vec2 wave(vec2 p) { return (vec2(vn(p * 1.1), vn(p * 1.1 + 31.0)) - 0.5) * 0.30 + (vec2(vn(p * 3.1 + 7.0), vn(p * 3.1 + 57.0)) - 0.5) * 0.08; }
    vec4 raw(vec2 p) { return texture2D(uMap, (p / U + uRim) / (uSize + 2.0 * uRim)); }                                   // earth, paving, water, upper level
    vec4 map(vec2 p) { return raw(p + wave(p)); }                                                                          // the same with edges cut by hand
    vec2 rock(vec2 p) { return texture2D(uHigh, (p / U + uRim) / (uSize + 2.0 * uRim)).rg; }
    // lumps pressed side by side: distance to the joint, the lump's own number, its cell
    vec4 lumps(vec2 p) { vec2 i = floor(p), f = fract(p), best = vec2(0.0); float a = 9.0, b = 9.0; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y), o = g + 0.5 + (h2(i + g) - 0.5) * 0.72 - f; float d = dot(o, o); if (d < a) { b = a; a = d; best = i + g; } else if (d < b) b = d; } return vec4(sqrt(b) - sqrt(a), h1(best + 3.1), best); }
    vec2 heart(vec4 v) { return v.zw + 0.5 + (h2(v.zw) - 0.5) * 0.72; }                                                    // the middle of a lump
    float swell(vec2 a) { return lip(lumps(vec2(a.x * 0.95 + vn(a * 1.3) * 0.5, a.y * 1.6 + vn(a * 0.9 + 4.0) * 0.5)).x, 0.6); }   // a face of rock: a along it and up
    float crag(vec2 p) { float h = rock(p).r; if (h < 0.02) return 0.0; if (uWall > 0.5) return h; float k = min(h, 1.0) * (1.0 - 0.85 * smoothstep(0.35, 0.6, raw(p).b)); return max(0.0, h + ((vn(p * 1.5) - 0.5) * 0.30 + (lip(lumps(p * 1.05 + wave(p)).x, 0.6) - 0.6) * 0.24) * k); }
    float upper(vec2 p) { return raw(p).a; }
    float bedAt(vec2 i) { return texture2D(uBeds, (i + 0.5) / uSize).b; }
    float iced(vec2 p) { vec2 q = (p + wave(p) * 1.3) / U - 0.5, i = floor(q), f = fract(q); return mix(mix(bedAt(i), bedAt(i + vec2(1, 0)), f.x), mix(bedAt(i + vec2(0, 1)), bedAt(i + vec2(1, 1)), f.x), f.y); }   // how far one is on the ice, 1/2 at its edge
    float bed(vec4 m) { return -0.62 * smoothstep(0.45, 0.78, m.b); }                                                      // how far the ground sinks to the water's bed
    float stair(vec2 p, out float n) { n = -1.0; for (int i = 0; i < 4; i++) { vec4 q = uStair[i] * U; if (q.z > q.x && p.x > q.x && p.x < q.z && p.y > q.y && p.y < q.w) { float k = floor((q.w - q.y) / 0.24 + 0.5), t = (q.w - p.y) / (q.w - q.y) * k; n = fract(t); return uTop * (floor(t) + lip(n, 0.22)) / k; } } return -9.0; }
    float hang(float a) { return uTop - 0.13 - 0.15 * vn(vec2(a * 2.4, 1.0)); }                                            // down to where the turf laps over the edge of the cliff
    float cliff(vec2 p, float h) { if (uQuay > 0.5) return upper(p) - 0.5 + (uTop - h < 0.15 ? 0.05 : 0.0); float a = p.x - p.y, over = smoothstep(-0.02, 0.03, h - hang(a)), r = clamp((uTop - h) / 0.12, 0.0, 1.0); return upper(p + wave(p) * 0.6) - 0.5 - h * 0.03 + mix(swell(vec2(a, h)) * 0.24 - 0.14 + 0.10 * smoothstep(0.35, 0.0, h), 0.15, over) - 0.24 * (1.0 - sqrt(r * (2.0 - r))); }
    bool within(vec3 q) { float n, s = stair(q.xz, n); return s > -1.0 ? q.y < s : q.y <= uTop && cliff(q.xz, q.y) > 0.0; }
    // Open ground: slabs laid on earth. Colour, and in w how high it stands. turf: how far one is on the grass (below 0: beside it), units
    vec3 slabs(vec2 b, vec2 s) { vec2 g = (0.5 - abs(fract(b) - 0.5)) * s; return vec3(min(g.x, g.y), h1(floor(b) + 5.0), g.x); }   // courses of one size: distance to the joint, the slab's own number
    vec4 open(vec2 p, out float turf, out float gloss) {
      gloss = 0.12; vec4 m = map(p); float big = vn(p * 0.50 + 3.0) * 0.66 + vn(p * 1.15 + 9.0) * 0.34, mid = vn(p * 2.2 + 4.0), low = vn(p * 5.2);
      vec3 c = mix(uC[4], uC[5], smoothstep(0.30, 0.72, mid * 0.6 + big * 0.4)); float h = (mid - 0.5) * 0.055 + (low - 0.5) * 0.016; turf = min(0.5 - m.r, 0.40 - m.b) * 2.0 * U;
      vec4 s = lumps(p * 4.2 + 40.0); if (s.y > 0.88 && m.b < 0.42) { float d = 0.27 - length(p * 4.2 + 40.0 - heart(s)) * (0.7 + 0.5 * fract(s.y * 77.0)); if (d > 0.0) { c = mix(uC[6], uC[8], fract(s.y * 37.0)); h += 0.055 * lip(d, 0.22); } else c *= 1.0 - 0.28 * smoothstep(-0.12, 0.0, d); }   // a stone here and there
      float pave = raw(p).g; if (pave > 0.15 && uWall > 1.5) { vec2 b = vec2(p.x / U * 0.5 + 0.5 * mod(floor(p.y / U), 2.0), p.y / U); vec3 v = slabs(b, vec2(2.0, 1.0) * U); float d = v.x - 0.014; turf = -0.2; gloss = 0.42; if (d > 0.0) { c = mix(uC[7], mix(uC[6], uC[8], v.y), 0.8) * (0.95 + 0.08 * low); h = 0.028 * lip(d, 0.03); vec2 t = abs(fract(p * 5.2) - 0.5); if (uWall < 2.5 && v.y > 0.45) h += 0.007 * step(max(t.x, t.y), 0.3) * step(0.09, v.x); } else { c = uC[9]; h = 0.0; } }   // deck plates, some with a tread
      else if (pave > 0.15) {                                                                           // paving: a stone lies there whole or not at all
        vec4 v = lumps(p * 2.7 + wave(p) * 0.8); vec2 o = (v.zw + 0.5) / 2.7; if (raw(o).g + (v.y - 0.5) * 0.26 > 0.5) { float d = v.x - 0.07, k = lip(d, 0.34); turf = -0.2; if (d > 0.0) { c = mix(mix(uC[6], uC[7], step(0.45, v.y)), uC[8], step(0.76, v.y)) * (0.92 + 0.16 * fract(v.y * 53.0)); h = 0.015 + 0.085 * k + (vn(p * 3.0) - 0.5) * 0.02; gloss = 0.2; } else { c = uC[9]; h = 0.0; } }
        else turf = min(turf, (v.x - 0.04) * 0.24); }
      vec2 tile = floor(p / U), q = (fract(p / U) - 0.5) * U; vec4 b = texture2D(uBeds, (tile + 0.5) / uSize);
      if (b.r > 0.25) { vec2 e = abs(q) - (U * 0.5 - 0.14); float d = 0.10 - length(max(e, 0.0)) - min(max(e.x, e.y), 0.0); turf = min(turf, -d - 0.005); if (d > 0.0) { float fur = 0.5 + 0.5 * cos(q.y / U * 6.2832 * 3.0 + (mid - 0.5) * 0.8); c = uC[12] * (0.74 + 0.40 * fur); h = 0.05 * lip(d, 0.10) + 0.062 * fur * lip(d, 0.16) + (low - 0.5) * 0.02; if (b.g > 0.25) { c *= vec3(0.50, 0.47, 0.50); gloss = 0.6; } } }
      if (uIce > 0.5) { float d = iced(p); if (d > 0.5) {                                                                     // ice: blue where it is deep, white by the bank, a few long cracks that somebody drew with a stick
          vec4 v = lumps(p * 0.52 + wave(p) * 0.5); float deep = smoothstep(0.5, 1.0, d + (big - 0.5) * 0.5), line = smoothstep(0.035, 0.0, v.x) * step(0.45, vn(p * 0.6 + 19.0)); turf = -0.2; gloss = 0.93;
          c = mix(uC[15], mix(uC[16], uC[17], smoothstep(0.50, 0.62, big)), deep); c = mix(c, uC[15] * 1.12, 0.55 * line + 0.35 * smoothstep(0.74, 0.80, mid * 0.6 + big * 0.4)); return vec4(c, -0.03 + 0.012 * lip(v.x, 0.05)); }
        turf = min(turf, (0.5 - d) * 1.5); }
      if (turf > 0.0) { float a = big + (mid - 0.5) * 0.16, up = smoothstep(0.55, 0.60, a), down = smoothstep(0.41, 0.36, a); gloss = 0.1;
        c = mix(mix(uC[0], uC[1], up), uC[2], down); h = 0.085 * lip(turf, 0.12) + (mid - 0.5) * 0.05 + 0.018 * up - 0.016 * down + (low - 0.5) * 0.012;
        s = lumps(p * 2.3 + 11.0); if (s.y > 0.72 && turf > 0.16) { vec2 o = p * 2.3 + 11.0 - heart(s); for (int i = 0; i < 3; i++) { float t = -2.356 + (float(i) - 1.0) * 0.62 + (s.y - 0.8) * 1.2; vec2 w = vec2(cos(t), sin(t)); float x = dot(o, w), d = 0.055 - length(vec2(max(abs(x - 0.15) - 0.10, 0.0), dot(o, vec2(-w.y, w.x)) * 0.8)); if (d > 0.0) { c = mix(c, uC[1], 0.7); h += 0.03 * lip(d, 0.05); } } } }   // three marks of the thumb
      else c *= 1.0 - 0.34 * smoothstep(-0.13, 0.0, turf);
      return vec4(c, h);
    }
    float lit(vec3 q) { float s = 1.0, t = 0.05, n; for (int i = 0; i < 22; i++) { vec3 o = q + SUN * t; if (o.y > uTop + 0.01) break; s = min(s, o.y < stair(o.xz, n) ? 0.0 : (0.58 - upper(o.xz)) / (0.06 + 0.16 * t)); t += 0.05 + t * 0.06; } return clamp(s, 0.0, 1.0); }
    vec3 shine(vec3 alb, vec3 n, float sun, float ao, float gloss) {                                                       // as the buildings, the trees and the people
      float nl = dot(n, SUN), k = smoothstep(-0.30, 0.95, nl) * mix(0.10, 1.0, sun), nv = max(dot(n, EYE), 0.0); vec3 amb = mix(vec3(0.32, 0.28, 0.23), vec3(0.47, 0.51, 0.60), 0.5 + 0.5 * n.y) * ao;
      if (uCave > 0.5) return alb * (max(dot(n, normalize(vec3(-0.2, 1.0, 0.5))), 0.0) * vec3(1.9, 1.64, 1.34) * mix(ao, 1.0, 0.2) + amb * 1.05) + pow(max(dot(n, normalize(vec3(0.2, 1.0, 0.5))), 0.0), 30.0) * gloss * 0.35;
      vec3 c = alb * (k * vec3(1.42, 1.28, 1.08) * mix(ao, 1.0, 0.25) + amb * 1.05 + max(dot(n, normalize(vec3(0.75, 0.35, 0.45))), 0.0) * vec3(0.10, 0.11, 0.14) * ao); float nh = max(dot(n, normalize(SUN + EYE)), 0.0), fr = pow(1.0 - nv, 3.0);
      return c + (pow(nh, mix(10.0, 95.0, gloss)) * mix(0.03, 0.75, gloss * gloss) + pow(nh, 5.0) * 0.03) * ao * mix(0.2, 1.0, sun) * vec3(1.0, 0.96, 0.9) + fr * 0.12 * alb * 2.0 * ao;
    }
    vec3 falling(float a, float h) { float s = vn(vec2(a * 7.0 + 0.5, h * 0.30)); return mix(mix(uC[14], uC[13], smoothstep(0.28, 0.42, s)), vec3(0.66, 0.84, 0.84) * uFoam, 0.75 * smoothstep(0.60, 0.72, s)); }
    void main() {
      vec2 P = uRect.xy + vec2(gl_FragCoord.x, uRect.w - gl_FragCoord.y) * uRect.z, p; vec3 q = vec3(0.0), c, n = vec3(0.0, 1.0, 0.0); int hit = 0;   // hit: 1 cliff, 2 stairs, 3 open ground, 4 water, 5 the bank under it, 6 rock
      float n0, prev = uTop;
      if (uPeak > 0.0) { float pv = uPeak; for (int i = 1; i <= 80; i++) { float h = uPeak * (1.0 - float(i) / 80.0) + 0.002; p = at(P, uTop + h); if (h < rock(p).r + 0.36 && h < crag(p)) { float lo = h, hi = pv; for (int j = 0; j < 5; j++) { float m = (lo + hi) * 0.5; if (m < crag(at(P, uTop + m))) lo = m; else hi = m; } p = at(P, uTop + lo); q = vec3(p.x, uTop + lo, p.y); hit = 6; break; } pv = h; } }
      p = at(P, uTop); if (hit == 0 && stair(p, n0) < -1.0 && upper(p) > 0.3 && cliff(p, uTop) > 0.0) { q = vec3(p.x, uTop, p.y); hit = map(p).b > 0.5 ? 4 : 3; }
      float reach = 0.0; if (hit == 0) { for (int i = 0; i < 5; i++) reach = max(reach, upper(at(P, uTop * float(i) / 4.0))); for (int j = 0; j < 7; j++) if (stair(at(P, uTop * float(j) / 6.0), n0) > -1.0) reach = 1.0; }
      if (hit == 0 && reach > 0.12) for (int i = 1; i <= 32; i++) { float h = uTop * (1.0 - float(i) / 32.0) + 0.001; p = at(P, h); if (within(vec3(p.x, h, p.y))) { float lo = h, hi = prev; for (int j = 0; j < 6; j++) { float m = (lo + hi) * 0.5; vec2 o = at(P, m); if (within(vec3(o.x, m, o.y))) lo = m; else hi = m; } p = at(P, lo); q = vec3(p.x, lo, p.y); hit = stair(p, n0) > -1.0 ? 2 : 1; break; } prev = h; }
      if (hit == 0) { p = at(P, 0.0); if (bed(map(p)) > -0.012) { q = vec3(p.x, 0.0, p.y); hit = 3; } else { for (int i = 1; i <= 10; i++) { float h = WET * float(i) / 10.0; p = at(P, h); if (h < bed(map(p))) { float lo = h, hi = h - WET / 10.0; for (int j = 0; j < 5; j++) { float m = (lo + hi) * 0.5; if (m < bed(map(at(P, m)))) lo = m; else hi = m; } p = at(P, lo); q = vec3(p.x, lo, p.y); hit = 5; break; } } if (hit == 0) { p = at(P, WET); q = vec3(p.x, WET, p.y); hit = 4; } } }
      float ao = 1.0, sun = 1.0, gloss = 0.1, near = 0.0; p = q.xz; vec4 m = map(p); for (int i = 0; i < 4; i++) near = max(near, max(upper(p + SUN.xz * 0.5 * float(i)), stair(p + SUN.xz * 0.5 * float(i), n0) > -1.0 ? 1.0 : 0.0)); if (hit != 6 && uCave < 0.5 && near > 0.05) sun = lit(q + vec3(0.0, 0.03, 0.0));
      if (hit == 3 || hit == 5) {
        const float e = 0.018; float turf, t1, g1; vec4 s = open(p, turf, gloss), sx = open(p + vec2(e, 0.0), t1, g1), sy = open(p + vec2(0.0, e), t1, g1); c = s.rgb; vec2 g = clamp(vec2(s.w - sx.w, s.w - sy.w) / e, -2.4, 2.4); n = normalize(vec3(g.x, 1.0, g.y));
        if (turf < 0.0) { float over = 0.0; for (int i = 1; i <= 3; i++) { vec2 o = p + SUN.xz * 0.045 * float(i); vec4 w = map(o); over = max(over, min(0.5 - w.r, 0.40 - w.b) - (raw(o).g > 0.4 ? 1.0 : 0.0)); } sun *= 1.0 - 0.55 * smoothstep(0.0, 0.05, over) * step(0.0, s.w); }   // the slab beside it throws a small shadow
        if (hit == 5) { vec2 d = vec2(map(p + vec2(0.06, 0.0)).b - m.b, map(p + vec2(0.0, 0.06)).b - m.b); n = normalize(vec3(d.x, 0.10, d.y)); c = mix(uC[5], uC[4], smoothstep(WET, 0.0, q.y)) * (0.9 + 0.2 * vn(p * 4.0)); ao = 0.55 + 0.45 * smoothstep(WET - 0.03, -0.03, q.y); gloss = 0.35; }
        if (q.y < 0.01) ao *= 1.0 - 0.5 * smoothstep(0.03, 0.45, raw(p).a); { float r = max(rock(p + vec2(0.16, 0.0)).r, max(rock(p - vec2(0.16, 0.0)).r, max(rock(p + vec2(0.0, 0.16)).r, rock(p - vec2(0.0, 0.16)).r))); ao *= 1.0 - 0.45 * min(r, 1.0); }
      } else if (hit == 2) {
        float up = stair(p, n0), j = abs(fract(p.x * 0.95 + h1(vec2(floor(up * 9.0), 2.0))) - 0.5); vec2 d = vec2(0.0, stair(p + vec2(0.0, 0.02), n0) - up) / 0.02; stair(p, n0); c = mix(uC[6], uC[8], vn(vec2(p.x * 1.3, floor(up * 9.0) * 3.0))); c *= 1.0 - 0.35 * smoothstep(0.468, 0.485, j); n = n0 < 0.24 ? normalize(vec3(0.0, 0.35 + n0 * 2.6, 1.0)) : normalize(vec3(0.0, 1.0, 0.1)); n.x += (vn(p * 2.6) - 0.5) * 0.25; n = normalize(n); ao = mix(0.62, 1.0, smoothstep(1.0, 0.72, n0)) * mix(0.75, 1.0, smoothstep(0.0, 0.2, n0));
      } else if (hit == 1) {
        const float e = 0.035; float h = q.y, k0 = cliff(p, h), a = p.x - p.y, turf = smoothstep(-0.02, 0.02, h - hang(a)); vec3 g = vec3(cliff(p + vec2(e, 0.0), h) - k0, cliff(p, h + e) - k0, cliff(p + vec2(0.0, e), h) - k0); n = normalize(vec3(-g.x, -g.y * 0.75 + 0.003, -g.z)); vec4 v = lumps(vec2(a * 0.95 + vn(vec2(a, h) * 1.3) * 0.5, h * 1.6 + vn(vec2(a, h) * 0.9 + 4.0) * 0.5));
        c = mix(uC[11], uC[10], 0.35 + 0.65 * fract(v.y * 43.0)) * (0.94 + 0.12 * vn(vec2(a, h) * 2.2)); ao = (0.55 + 0.45 * lip(v.x, 0.35)) * (0.6 + 0.4 * smoothstep(0.0, 0.35, h)); ao *= 1.0 - 0.4 * smoothstep(-0.20, 0.0, h - hang(a)) * (1.0 - turf); c = mix(c, uC[0], turf); ao = mix(ao, 0.95, turf);
        if (uQuay > 0.5) { vec2 z = vec2(0.66, 0.30), o = vec2(a, uTop - 0.15 - h) / z; bool cope = uTop - h < 0.15; if (cope) o = vec2(a / 0.9, 0.5); else o.x += 0.5 * mod(floor(o.y), 2.0); vec3 k = slabs(o, cope ? vec2(0.9, 9.0) : z); float round_ = lip(k.x - 0.012, 0.05); n = normalize(vec3(-g.x, 0.02, -g.z) + (cope ? vec3(0.0, 0.05, 0.0) : vec3(0.0))); c = mix(uC[7], cope ? uC[8] : uC[6], 0.15 + 0.85 * k.y) * (0.92 + 0.16 * vn(vec2(a, h) * 3.0)) * (cope ? 1.12 : 1.0); ao = (0.42 + 0.58 * round_) * (0.62 + 0.38 * smoothstep(0.0, 0.5, h)) * (cope ? 1.0 : 0.72 + 0.28 * smoothstep(0.0, 0.16, uTop - 0.15 - h)); }
        float damp = smoothstep(0.10, 0.42, raw(p).b), pour = uQuay > 0.5 ? 0.0 : smoothstep(0.46, 0.50, raw(p).b); c = mix(c, c * 0.72, uQuay > 0.5 ? damp * smoothstep(0.5, 0.1, h) : damp); gloss = 0.1 + 0.4 * damp; if (pour > 0.0) { c = mix(c, falling(a, h), pour); n = normalize(mix(n, vec3(0.0, 0.5, 1.0), pour)); ao = mix(ao, 0.95, pour); sun = max(sun, pour * 0.8); }
      } else if (hit == 6) {
        const float e = 0.05; float k0 = crag(p), kx = crag(p + vec2(e, 0.0)), kz = crag(p + vec2(0.0, e)), far = (crag(p + vec2(0.25, 0.0)) + crag(p - vec2(0.25, 0.0)) + crag(p + vec2(0.0, 0.25)) + crag(p - vec2(0.0, 0.25))) * 0.25; n = normalize(vec3((k0 - kx) / e, 1.0, (k0 - kz) / e)); ao = clamp(1.0 - (far - k0) * 1.1, 0.42, 1.0);
        float broad = normalize(vec3(rock(p + vec2(0.16, 0.0)).r - rock(p - vec2(0.16, 0.0)).r, 0.32, rock(p + vec2(0.0, 0.16)).r - rock(p - vec2(0.0, 0.16)).r)).y, flatness = smoothstep(0.50, 0.70, n.y); vec2 a = vec2(p.x - p.y, q.y); float s0 = swell(a), sx = swell(a + vec2(0.03, 0.0)), sy = swell(a + vec2(0.0, 0.03)), steep = 1.0 - flatness; n = normalize(n + (vec3(1.0, 0.0, -1.0) * (s0 - sx) * 0.7 + vec3(0.0, s0 - sy, 0.0)) * 2.6 * steep); ao *= mix(1.0, 0.6 + 0.4 * s0, steep); vec4 v = lumps(vec2(a.x * 0.95 + vn(a * 1.3) * 0.5, a.y * 1.6 + vn(a * 0.9 + 4.0) * 0.5)); c = mix(uC[11], uC[10], 0.30 + 0.70 * mix(vn(p * 1.4), fract(v.y * 43.0), steep)); if (uWall > 0.5) { vec2 z = uWall > 1.5 ? vec2(1.23, 0.92) : vec2(0.62, 0.345), o = a / z; if (uWall < 1.5) o.x += 0.5 * mod(floor(o.y), 2.0); vec3 k = slabs(o, z); n = normalize(vec3((k0 - kx) / e, 1.0, (k0 - kz) / e)); c = mix(uC[11], uC[10], mix(0.6, 0.15 + 0.85 * k.y, steep)); ao = mix(1.0, (0.6 + 0.4 * smoothstep(0.0, 0.5, q.y)) * (0.45 + 0.55 * smoothstep(0.004, 0.035, k.x)), steep); gloss = uWall > 1.5 ? 0.4 : 0.12; if (uWall > 1.5 && steep > 0.5) { c *= 0.92 + 0.16 * smoothstep(0.06, 0.08, k.x); if (uWall < 2.5 && q.y > 1.2 && q.y < 1.34) c = vec3(0.62, 0.26, 0.06); } }   // blocks in courses, or plates with a stripe along them
        if (uCave > 0.5) { c *= mix(1.0, 0.55, flatness); }
        else { float green = smoothstep(0.40, 0.44, vn(p * 0.9 + 12.0) * 0.6 + vn(p * 2.1) * 0.2 + 0.30 * (1.0 - (q.y - uTop) / 3.4)); c = mix(c, mix(uC[0], uC[2], vn(p * 0.8)), smoothstep(0.50, 0.55, broad) * green); float snow = smoothstep(uSnow, uSnow + 0.1, q.y - uTop + (vn(p * 1.1) - 0.5) * 1.2 + (vn(p * 3.0) - 0.5) * 0.3) * smoothstep(0.24, 0.32, broad); c = mix(c, vec3(0.80, 0.86, 0.92), snow); gloss = 0.1 + 0.15 * snow; for (int i = 1; i <= 12; i++) { vec3 o = q + SUN * (0.06 + 0.20 * float(i)); if (o.y - uTop < rock(o.xz).r) { sun = 0.0; break; } }
          float damp = smoothstep(0.10, 0.42, raw(p).b), pour = smoothstep(0.46, 0.50, raw(p).b); c = mix(c, c * 0.72, damp); if (pour > 0.0) { c = mix(c, mix(falling(a.x, q.y), mix(uC[14], uC[13], 0.25 + 0.5 * smoothstep(0.52, 0.60, vn(p * vec2(2.6, 0.9) + 5.0))), smoothstep(0.60, 0.80, broad)), pour); n = normalize(mix(n, vec3(0.1, 1.0, 0.4), pour)); sun = max(sun, 0.7 * pour); gloss = 0.4 * pour; } }
        c *= rock(p).g;
      } else {                                                                                                             // water: bands from the bank to the deep, each a soft step
        float d = clamp((m.b - 0.5) * 2.0, 0.0, 1.0) + (vn(p * 1.6) - 0.5) * 0.16; vec2 w = vec2(vn(p * vec2(1.7, 2.6) + 3.0), vn(p * vec2(2.6, 1.7) + 23.0)); c = mix(uC[13] * 1.18, uC[13], smoothstep(0.10, 0.16, d)); c = mix(c, mix(uC[13], uC[14], 0.55), smoothstep(0.34, 0.40, d)); c = mix(c, uC[14], smoothstep(0.62, 0.70, d)); n = normalize(vec3((w.x - 0.5) * 0.35, 1.0, (w.y - 0.5) * 0.35)); gloss = 0.62; ao = 0.95;
        float rib = abs(fract(d * 2.6 + vn(p * 0.9) * 1.5) - 0.5); c = mix(c, vec3(0.62, 0.80, 0.80) * uFoam, 0.22 * smoothstep(0.05, 0.02, rib) * smoothstep(0.45, 0.6, vn(p * 1.3 + 40.0)));
        if (q.y < 0.0) for (int i = 0; i < 4; i++) { vec4 l = uFall[i]; if (l.y > l.x && l.w < 0.01) { vec2 t = p / U; float r = length(vec2(max(max(l.x - t.x, t.x - l.y), 0.0), t.y - l.z)); vec4 v = lumps(p * 3.6); vec2 o = p * 3.6 - heart(v); float d = (1.0 - r * 0.62) * (0.42 + 0.35 * v.y) - length(o); if (d > 0.0) { float k = lip(d, 0.36); c = mix(uC[13] * 1.1, vec3(0.80, 0.90, 0.90) * uFoam, 0.35 + 0.65 * k); n = normalize(vec3(o.x, 0.35 + k, o.y)); ao = 0.86 + 0.14 * k; gloss = 0.3; } } }
      }
      c = shine(c, n, sun, ao, gloss);
      c = c / (1.0 + max(c - 0.72, 0.0) * 0.55); c = pow(clamp(c, 0.0, 1.0), vec3(0.4545)); vec2 e = max(-p, p - U * uSize) / U; if (uCave < 0.5) { float d = clamp((max(e.x, e.y) - 4.0 + (vn(p * 0.4) - 0.5) * 2.0) / (uRim - 4.0), 0.0, 1.0); c = mix(c, uHaze, d * (1.6 - 0.6 * d)); } gl_FragColor = vec4(c, 1.0);
    }`;

  let gpu = null;
  function open() {
    const r = CharRig.renderer(); if (!r) return null; if (gpu) return gpu;
    const u = { uMap: { value: null }, uBeds: { value: null }, uSize: { value: [1, 1] }, uRect: { value: [0, 0, 1, 1] }, uTop: { value: 1 }, uRim: { value: 0 }, uHigh: { value: null }, uPeak: { value: 0 }, uCave: { value: 0 }, uWall: { value: 0 }, uHaze: { value: [0, 0, 0] }, uFoam: { value: [1, 1, 1] }, uSnow: { value: 2.9 }, uFall: { value: new Float32Array(16) }, uStair: { value: new Float32Array(16) }, uC: { value: new Float32Array(54) }, uQuay: { value: 0 }, uIce: { value: 0 } };
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: u, depthTest: false, depthWrite: false, blending: THREE.NoBlending })); mesh.frustumCulled = false; const scene = new THREE.Scene(); scene.add(mesh);
    return gpu = { r, u, scene, cam: new THREE.OrthographicCamera(), mesh };
  }

  // The picture of a piece, its kind and the way it faces, at S canvas px for each px.
  const { PIECES, crop, modelOf } = LandPieces, picture = (id, many, q, world, S) => BldgRig.picture(modelOf(id, many, world), S, VIEWS[q]);

  // ── on the screen ───────────────────────────────────────────────────────
  const CH = 160, GRAINS = [1, 0.9, 0.8, 0.7, 0.6, 0.5, 0.36], TURN = 9, NEAR = 0.6, WET = 0.2, HERO = 68, E = 1e-3;          // side of a square of the picture, px; how fine it may be painted; ms a picture spends on another grain; how much of one beyond the screen is kept ready, less while a neighbour is painted too; how far the water lies below the banks
  const soft = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); return c; }, radial = (g, w, h, stops) => { g.setTransform(w / 2, 0, 0, h / 2, w / 2, h / 2); const q = g.createRadialGradient(0, 0, 0, 0, 0, 1); for (const [t, c] of stops) q.addColorStop(t, c); g.fillStyle = q; g.fillRect(-1, -1, 2, 2); };
  // Whoever takes less floor than a wall or a thing lies wholly behind it, or beside it: 1 a first, -1 b first, 0 either.
  const order = (a, b) => { const ab = a.x1 <= b.x0 + E || a.y1 <= b.y0 + E, ba = b.x1 <= a.x0 + E || b.y1 <= a.y0 + E; return ab === ba ? 0 : ab ? 1 : -1; }, meet = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  function sorted(list) {                                             // from the back to the front; only what overlaps on the screen has an order
    const left = list.slice().sort((a, b) => a.foot.x0 + a.foot.y0 - b.foot.x0 - b.foot.y0), wait = new Map(left.map(q => [q, []])), out = [], done = new Set(); for (let i = 0; i < left.length; i++) for (let j = i + 1; j < left.length; j++) if (meet(left[i].at, left[j].at)) { const o = order(left[i].foot, left[j].foot); if (o) wait.get(o > 0 ? left[j] : left[i]).push(o > 0 ? left[i] : left[j]); }
    const put = q => { if (done.has(q)) return; done.add(q); wait.get(q).forEach(put); out.push(q); }; left.forEach(put); return out;
  }
  function* stage(P, S) {                                             // yields between its steps; returns what draws the land
    const { def, view: V } = P, near = v => round(v * S) / S, M = yield* mapOf(P), G = GROUNDS[def.earth || def.world], Texture = new THREE.WebGLRenderTarget(1, 1).texture.constructor, tex = (d, w, h, f, type = 1009, format = 1023) => { const t = new Texture(); Object.assign(t, { isDataTexture: true, format, image: { data: d, width: w, height: h }, type, generateMipmaps: false, flipY: false, unpackAlignment: 1, magFilter: f, minFilter: f, needsUpdate: true }); return t; }, dug = new Uint8Array(P.w * P.h * 4).map((_, i) => def.ice && i % 4 === 2 && P.ground((i >> 2) % P.w, floor((i >> 2) / P.w)) === 'ice' ? 255 : 0), data = M.data.length + M.high.length * 2 + dug.length, foam = G.foam || [1, 1, 1], white = (r, g, b, a) => 'rgba(' + [r, g, b].map((v, i) => min(255, round(v * foam[i]))) + ',' + a + ')', map = tex(M.data, M.w, M.h, THREE.LinearFilter), high = tex(M.high, M.highW, M.highH, THREE.LinearFilter, 1016, 1030), haze = [16, 8, 0].map(k => (G.haze >> k & 255) / 255), fog = 'rgb(' + haze.map(v => round(v * 255)) + ')', beds = tex(dug, P.w, P.h, 1003), colours = [...G.grass, 0, ...G.earth, ...G.stone, ...G.rock, ...G.soil, ...G.water, ...G.ice || G.water.concat(0)].flatMap(rgb);
    // whether rock may stand in this part of the picture: only there the shader looks for it
    const aloft = (x, y, w, h) => { for (let v = y; v <= y + h + 20; v += 20) for (let u = x; u <= x + w + 20; u += 20) for (let k = 0; k <= M.peak; k += 0.3) { const p = V.from(u, v, P.top + k); if (P.crag(p.x / T, p.y / T) > 0) return true; } return false; };
    function ground(cv, X, Y, [a, b, w, h], S) {                      // the bare ground of the part a, b, w, h of a canvas whose corner is X, Y, at S canvas px for each px
      const g = open(); if (!g) return false; const { r, u } = g, C = r.domElement; u.uMap.value = map; u.uBeds.value = beds; u.uHigh.value = high; u.uPeak.value = M.peak && aloft(X + a / S, Y + b / S, w / S, h / S) ? M.peak : 0; u.uCave.value = def.cave ? 1 : 0; u.uWall.value = WALLS[def.walls] || 0; u.uQuay.value = def.edge === 'stone' ? 1 : 0; u.uIce.value = def.ice ? 1 : 0; u.uHaze.value = haze; u.uFoam.value = foam; u.uSnow.value = G.snow === undefined ? 2.9 : G.snow; u.uFall.value.fill(0); P.falls.forEach((q, i) => u.uFall.value.set([q.x0, q.x1, q.y, q.low], i * 4)); u.uSize.value = [P.w, P.h]; u.uRect.value = [X + a / S, Y + b / S, 1 / S, h]; u.uTop.value = P.top; u.uRim.value = def.rim || 0; u.uStair.value.fill(0); P.stairs.forEach((q, i) => u.uStair.value.set([q[0], q[1], q[2] + 1, q[3] + 1], i * 4)); u.uC.value.set(colours);
      if (C.width < w || C.height < h) r.setSize(max(w, C.width), max(h, C.height), false); r.setRenderTarget(null); r.setScissorTest(false); r.setViewport(0, 0, w, h); r.clear(); r.render(g.scene, g.cam); cv.getContext('2d').drawImage(C, 0, C.height - h, w, h, a, b, w, h); return CharRig.available();
    }
    // a thing with its picture: foot, the floor it takes; at, dark: what its picture and its shadow cover
    const stand = (pic, x, y, lift, foot) => { const p = V.to(x, y, lift), X = near(p.x), Y = near(p.y), on = b => b && { x: X + b.x, y: Y + b.y, w: b.w, h: b.h }; return { pic, x: X, y: Y, foot, at: on(pic.box), dark: on(pic.shadeBox) }; };
    // Water that burns lights its banks after dark: a lamp every few tiles of it.
    function embers() { const out = [], n = def.rim || 0; for (let y = -n; y < P.h + n; y += 3) for (let x = -n + (y / 3 & 1) * 2; x < P.w + n; x += 4) if (P.ground(x, y) === 'water') { const p = V.to((x + 0.5) * T, (y + 0.5) * T, P.rise(x + 0.5, y + 0.5)); out.push({ x: p.x, y: p.y, r: 120, c: G.hot }); } return out; }
    // What reaches into each square of the picture. up() takes a thing in, down() takes it out; false without a graphics card.
    const things = new Map(), sails = new Set(), smoke = new Set(), glows = new Set(), lamps = new Set(G.hot && !def.cave ? embers() : []), heap = new Map(), cell = (i, j) => i * 4096 + j, none = [], cells = (q, f) => { const b = q.at, d = q.dark || b, k = v => floor(v / CH); for (let j = k(min(b.y, d.y)); j <= k(max(b.y + b.h, d.y + d.h)); j++) for (let i = k(min(b.x, d.x)); i <= k(max(b.x + b.w, d.x + d.w)); i++) f(cell(i, j)); };
    // Where a light is seen a second time: in the first open water below it on the screen, not far off, the deeper the higher it hangs. Null: nowhere.
    const doubled = (x, y, foot) => { for (let d = 8; d < 330; d += 12) { const p = V.from(x, foot + d, -WET), u = floor(p.x / T), v = floor(p.y / T); if (P.ground(u, v) === 'water' && !P.upper(u, v)) return { y: foot + d + 16 + min(60, (foot - y) * 0.5), k: 1 - d / 420 }; } return null; };
    function up(t) {
      const pic = t.id === 'ship' ? parked(t, S) : picture(t.id, t.many, t.q, def.world, S); if (!pic) return false; const q = stand(pic, t.at.x, t.at.y, t.box.lift, t.box); q.t = t; q.mist = P.mist((t.x0 + t.x1) / 2, (t.y0 + t.y1) / 2); q.own = []; const own = (set, v) => { set.add(v); q.own.push([set, v]); };
      if (t.P.glow) own(glows, { x: q.x, y: q.y - t.P.glow[1] * UNIT * V.up[1], r: t.P.glow[2], col: t.P.glow[0], beam: t.P.beam }); for (const m of pic.smoke) own(smoke, { x: q.x + m.x, y: q.y + m.y }); for (const m of pic.lights || none) own(lamps, { x: q.x + m.x, y: q.y + m.y, r: m.r, c: m.c, deep: doubled(q.x + m.x, q.y + m.y, q.y) });
      const d = t.P.model && t.P.model.turn; if (d) { const W = VIEWS[t.q], [a, b, c] = d.at, flat = BldgRig.picture(d, S, { id: 'flat' + t.q, right: [1, 0, 0], up: [0, 1, 0], eye: [0, 0, 1], sun: W.sun, soft: 0.07 }); if (!flat) return false; own(sails, { flat, rate: d.rate, x: q.x + (a * W.right[0] + c * W.right[2]) * UNIT, y: q.y - (a * W.up[0] + b * W.up[1] + c * W.up[2]) * UNIT, m: d.side ? [-W.right[2], W.up[2], 0, W.up[1]] : [W.right[0], -W.up[0], 0, W.up[1]] }); }
      things.set(t, q); cells(q, K => { if (!heap.has(K)) heap.set(K, []); heap.get(K).push(q); }); return true;
    }
    function down(t) { const q = things.get(t); if (!q) return; things.delete(t); for (const [set, v] of q.own) set.delete(v); cells(q, K => { const l = heap.get(K), k = l.indexOf(q); if (k >= 0) l.splice(k, 1); }); touch(q.at); if (q.dark) touch(q.dark); }
    for (const t of [...P.things, ...P.placed.values()]) { yield; if (!P.bared.has(t) && !up(t)) return null; } let version = P.version, shown_ = P.placed;
    // What came or went since the last picture.
    function sync() { if (version === P.version) return; version = P.version; const now = new Set(P.placed.values()); for (const t of shown_.values()) if (!now.has(t)) down(t); for (const t of P.things) if (P.bared.has(t)) down(t); else if (t.P.walk) now.add(t); for (const t of now) if (!things.has(t) && up(t)) { const q = things.get(t); touch(q.at); if (q.dark) touch(q.dark); } shown_ = P.placed; dots.fill(-1); }
    const drift = P.drift.filter(([u, v]) => { const p = V.to(u * T, v * T, -WET), b = { x: p.x - 20, y: p.y - 4, w: 40, h: 8 }; return !(heap.get(cell(floor(p.x / CH), floor(p.y / CH))) || none).some(q => !q.t.P.walk && meet(q.at, b)); });   // light on the water, where nothing stands before it
    // the beds of the fields, as tend() last heard of them
    const plants = new Map(), told = new Map(), grown = name => { const id = 'crop_' + name; PIECES[id] = PIECES[id] || { size: [1, 1], mid: 1, draw: crop(name.slice(0, -1), +name.slice(-1)) }; return picture(id, 0, 0, def.world, S); };
    for (const sp of def.crops || []) for (let i = 0; i < 3; i++) { yield; if (!grown(sp + i)) return null; }
    const { bounds: B } = P, SIDE = ceil(CH * S) + 2, FINE = S, squares = new Map(); let ring = null, grain = 1, old = null;
    // Seen from farther off, a square of the same size holds more land: CH / grain px of it. old: the squares of the grain before, shown until the new ones are there.
    const drop = () => { if (old) for (const c of old) reuse(c.cv); old = null; };
    function fit(k) {                                                  // k: how large the land is shown, 1 as it was painted for
      if (old) return; const least = f => GRAINS.filter(v => v >= k * f).pop() || 1; let v = grain; if (k >= 1) v = 1; else if (v < k * 0.9) v = least(0.9); else v = min(v, least(0.94)); if (v === grain) return; grain = v; ring = null; if (squares.size) old = [...squares.values()]; squares.clear();
    }
    // The shade of the trees lies as one, with spots of sun let through. veiled: a picture as it looks through the haze.
    const shades = soft(SIDE, ceil(SIDE / 4) + 1, () => {}), hatch = shades.getContext('2d'), spots = soft(256, 256, g => { for (let i = 0; i < 90; i++) { const x = rand(i, 1) * 256, y = rand(i, 2) * 256, n = 3 + 9 * rand(i, 3) ** 2; for (const a of [-256, 0, 256]) for (const b of [-256, 0, 256]) { if (x + a < -40 || x + a > 296 || y + b < -40 || y + b > 296) continue; g.save(); g.translate(x + a, y + b); g.scale(1, 0.5); const q = g.createRadialGradient(0, 0, 0, 0, 0, n * 1.6); q.addColorStop(0, 'rgba(0,0,0,' + (0.55 + 0.45 * rand(i, 4)) + ')'); q.addColorStop(0.55, 'rgba(0,0,0,.45)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(-n * 2, -n * 2, n * 4, n * 4); g.restore(); } } });
    const clear = q => q.mist ? 1 - q.mist * (1.6 - 0.6 * q.mist) : 1; let mistCv = null; const veiled = (g, q) => { const { width: w, height: h } = q.pic.day, b = q.pic.box; mistCv = mistCv || soft(16, 16, () => {}); if (mistCv.width < w || mistCv.height < h) { mistCv.width = max(w, mistCv.width); mistCv.height = max(h, mistCv.height); } const c = mistCv.getContext('2d'); c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; c.clearRect(0, 0, mistCv.width, mistCv.height); c.drawImage(q.pic.day, 0, 0); c.globalCompositeOperation = 'source-atop'; c.globalAlpha = 1 - clear(q); c.fillStyle = fog; c.fillRect(0, 0, w, h); g.drawImage(mistCv, 0, 0, w, h, q.x + b.x, q.y + b.y, b.w, b.h); };
    const square = (i, j) => squares.get(cell(i, j)), out = c => c.i < ring[0] || c.j < ring[1] || c.i > ring[2] || c.j > ring[3];   // ring: the squares worth keeping
    const loose = () => { if (ring) for (const [k, q] of squares) if (out(q)) { squares.delete(k); return q.cv; } return null; };   // a canvas nobody here needs
    // Works at one square: the next part of what is left to paint of it, or all. False without a graphics card.
    function bake(i, j, all) {
      let c = square(i, j); if (!c) { let cv = pool.pop(); if (!cv) for (const { r } of works.values()) if (r && (cv = r.loose())) break; if (!cv || cv.width !== SIDE) cv = soft(SIDE, SIDE, () => {}); const s = FINE * grain; c = { i, j, s, x: i * CH / grain - 1 / s, y: j * CH / grain - 1 / s, cv, todo: range(4, k => { const a = round(SIDE * k / 4); return [0, a, SIDE, round(SIDE * (k + 1) / 4) - a]; }) }; squares.set(cell(i, j), c); }
      const g = c.cv.getContext('2d'), S = c.s, held = []; if (grain === 1) held.push(...heap.get(cell(i, j)) || none); else { const all = new Set(), k = v => floor(v / CH); for (let v = k(c.y); v <= k(c.y + SIDE / S); v++) for (let u = k(c.x); u <= k(c.x + SIDE / S); u++) for (const q of heap.get(cell(u, v)) || none) all.add(q); held.push(...all); } do {
        const b = c.todo[0]; g.setTransform(1, 0, 0, 1, 0, 0); if (!ground(c.cv, c.x, c.y, b, S)) return false; g.save(); g.beginPath(); g.rect(...b); g.clip(); g.setTransform(S, 0, 0, S, -c.x * S, -c.y * S); const here = { x: c.x + b[0] / S, y: c.y + b[1] / S, w: b[2] / S, h: b[3] / S }, list = held.slice(); for (const q of plants.values()) if (meet(q.at, here) || q.dark && meet(q.dark, here)) list.push(q);
        const dark = list.filter(q => q.dark && q.mist !== 1 && meet(q.dark, here)), leafy = q => q.t && q.t.P.crown; for (const q of dark) if (!leafy(q)) { g.globalAlpha = clear(q) ** 2; q.pic.drawShade(g, q.x, q.y); } g.globalAlpha = 1;
        if (dark.some(leafy)) { const h = hatch; h.setTransform(1, 0, 0, 1, 0, 0); h.globalCompositeOperation = 'source-over'; h.clearRect(0, 0, shades.width, shades.height); h.setTransform(S, 0, 0, S, -c.x * S - b[0], -c.y * S - b[1]); for (const q of dark) if (leafy(q)) { h.globalAlpha = clear(q) ** 2; q.pic.drawShade(h, q.x, q.y); } h.globalAlpha = 1; h.globalCompositeOperation = 'destination-out'; h.fillStyle = h.createPattern(spots, 'repeat'); h.fillRect(here.x, here.y, here.w, here.h); g.globalAlpha = 0.86; g.drawImage(shades, 0, 0, b[2], b[3], here.x, here.y, here.w, here.h); g.globalAlpha = 1; }
        for (const q of sorted(list.filter(q => q.mist !== 1 && meet(q.at, here)))) if (q.mist) veiled(g, q); else q.pic.draw(g, q.x, q.y); g.restore(); c.todo.shift();
      } while (all && c.todo.length); return true;
    }
    // Leaving: only the squares round one spot of the floor stay, the rest of the canvases go to whoever paints next.
    function shrink(x, y, W, H) { const p = P.see(x, y); const n = CH / grain; drop(); for (const [k, c] of squares) if (abs(c.x + n / 2 - p.x) > (W + n) / 2 || abs(c.y + n / 2 - p.y) > (H + n) / 2) { squares.delete(k); reuse(c.cv); } ring = null; }
    // Something changed within this box of the picture.
    function touch(b) { for (const c of squares.values()) { const S = c.s, x0 = max(0, floor((b.x - c.x) * S)), y0 = max(0, floor((b.y - c.y) * S)), x1 = min(SIDE, ceil((b.x + b.w - c.x) * S)), y1 = min(SIDE, ceil((b.y + b.h - c.y) * S)); if (x1 > x0) for (let y = y0, n = floor(SIDE / 4); y < y1; y += n) c.todo.push([x0, y, x1 - x0, min(n, y1 - y)]); } }   // in strips no higher than the canvas of the shade under leaves
    // ── people on it ──
    const flat = V.px([-SUN[0] / SUN[1], 0, -SUN[2] / SUN[1]]), l = hypot(SUN[0], SUN[2]), side = V.px([-SUN[2] / l, 0, SUN[0] / l]), s = side.x < 0 ? -1 : 1, fall = [s * side.x / UNIT, s * side.y / UNIT, -flat.x / C, -flat.y / C], Q = 1.25, slip = soft(118 * Q, 118 * Q, () => {}), ink = slip.getContext('2d'), foot = soft(96, 64, (g, w, h) => radial(g, w, h, [[0, 'rgba(8,8,14,.8)'], [0.45, 'rgba(8,8,14,.5)'], [1, 'rgba(8,8,14,0)']])), froth = soft(64, 64, (g, w, h) => radial(g, w, h, [[0, white(236, 246, 248, 0.9)], [0.5, white(226, 240, 242, 0.4)], [1, white(220, 236, 240, 0)]])), pour = soft(128, 256, g => { g.lineCap = 'round'; for (let i = 0; i < 26; i++) { const x = 8 + rand(i, 11) * 112, y = rand(i, 12) * 256, l = 40 + rand(i, 13) * 90, w = 3 + rand(i, 14) * 7; for (const d of [-256, 0]) { g.strokeStyle = white(240, 250, 250, 0.22 + 0.34 * rand(i, 15)); g.lineWidth = w; g.beginPath(); g.moveTo(x, y + d); g.lineTo(x, y + d + l); g.stroke(); } } g.globalCompositeOperation = 'destination-in'; g.setTransform(1, 0, 0, 1, 0, 0); const e = g.createLinearGradient(0, 0, 128, 0); e.addColorStop(0, 'rgba(0,0,0,0)'); e.addColorStop(0.14, '#000'); e.addColorStop(0.86, '#000'); e.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = e; g.fillRect(0, 0, 128, 256); }), sky = def.cave ? null : soft(256, 256, g => { for (let i = 0; i < 9; i++) for (const a of [-256, 0, 256]) for (const b of [-256, 0, 256]) { const x = rand(i, 21) * 256 + a, y = rand(i, 22) * 256 + b, n = 30 + 46 * rand(i, 23), q = g.createRadialGradient(x, y, 0, x, y, n); q.addColorStop(0, 'rgba(10,20,34,.12)'); q.addColorStop(1, 'rgba(10,20,34,0)'); g.fillStyle = q; g.fillRect(x - n, y - n, n * 2, n * 2); } }), cloud = soft(64, 64, (g, w, h) => radial(g, w, h, [[0, 'rgba(226,220,210,.5)'], [0.6, 'rgba(226,220,210,.2)'], [1, 'rgba(226,220,210,0)']])), glint = soft(64, 16, (g, w, h) => radial(g, w, h, [[0, 'rgba(236,246,240,.9)'], [0.4, 'rgba(214,234,230,.35)'], [1, 'rgba(210,230,230,0)']]));
    // How much of the sun reaches someone at a spot of the floor, 0..1: worked out once for each dot, three to a tile.
    const DOT = T / 3, DW = P.w * 3 + 1, dots = new Float32Array(DW * (P.h * 3 + 1)).fill(-1), dotAt = (i, j) => { const k = clamp(j, 0, P.h * 3) * DW + clamp(i, 0, DW - 1); if (dots[k] < 0) dots[k] = (sunOn(i * DOT, j * DOT, 0.35) + sunOn(i * DOT, j * DOT, 0.8)) / 2; return dots[k]; };
    const sunAt = (x, y) => { const u = x / DOT, v = y / DOT, i = floor(u), j = floor(v); return lerp(lerp(dotAt(i, j), dotAt(i + 1, j), u - i), lerp(dotAt(i, j + 1), dotAt(i + 1, j + 1), u - i), v - j); };
    function sunOn(x, y, h) {
      const a = [x / UNIT, P.rise(x / T, y / T) + h, y / UNIT]; if (P.shades(floor(x / T), floor(y / T), ({ box: b, P: p, x0, x1, y0, y1 }) => {
        if (p.crown) { const c = [(x0 + x1) / 2 * U - a[0], b.lift + p.crown[0] - a[1], (y0 + y1) / 2 * U - a[2]], t = c[0] * SUN[0] + c[1] * SUN[1] + c[2] * SUN[2]; return t > 0 && c[0] ** 2 + c[1] ** 2 + c[2] ** 2 - t * t < p.crown[1] ** 2; }
        let t0 = 0.02, t1 = 9; for (const [o, d, lo, hi] of [[a[0], SUN[0], b.x0 / UNIT, b.x1 / UNIT], [a[1], SUN[1], b.lift, b.lift + b.high * 0.85], [a[2], SUN[2], b.y0 / UNIT, b.y1 / UNIT]]) { const p = (lo - o) / d, q = (hi - o) / d; t0 = max(t0, min(p, q)); t1 = min(t1, max(p, q)); } return t0 < t1;
      })) return 0;
      for (let t = 0.2; t < 2; t += 0.2) { const u = floor((a[0] + SUN[0] * t) / U), v = floor((a[2] + SUN[2] * t) / U); if (u >= 0 && v < P.h && P.upper(u, v) && a[1] + SUN[1] * t < P.top) return 0; } return 1;
    }
    const css = c => [16, 8, 0].map(k => c >> k & 255).join(), once = make => { const kept = {}; return c => kept[c] = kept[c] || make(c); };
    const halo = once(c => soft(128, 96, (g, w, h) => radial(g, w, h, [[0, 'rgba(' + css(c) + ',.9)'], [0.35, 'rgba(' + css(c) + ',.34)'], [1, 'rgba(' + css(c) + ',0)']]))), mote = soft(16, 16, (g, w, h) => radial(g, w, h, [[0, 'rgba(255,240,190,1)'], [1, 'rgba(255,230,160,0)']]));
    const ray = once(c => soft(32, 128, g => { const q = g.createLinearGradient(0, 0, 0, 128); q.addColorStop(0, 'rgba(' + css(c) + ',0)'); q.addColorStop(1, 'rgba(' + css(c) + ',.75)'); g.fillStyle = q; g.fillRect(0, 0, 32, 128); g.globalCompositeOperation = 'destination-in'; const e = g.createLinearGradient(0, 0, 32, 0); e.addColorStop(0, 'rgba(0,0,0,0)'); e.addColorStop(0.5, '#000'); e.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = e; g.fillRect(0, 0, 32, 128); }));
    const dot = d => [V.right, V.up, V.eye].map(q => d[0] * q[0] + d[1] * q[1] + d[2] * q[2]), KEY = dot(SUN), SKY = dot(norm([0.5, 1, -0.3])), covers = new Set();
    const hides = HallRig.hides, stone = { x: 0, y: 0, w: 104, h: 128 }, veil = soft(stone.w * S, stone.h * S, () => {}), mask = veil.getContext('2d');
    // The falls as they are now: two sheets of streaks that run down at their own speeds, and foam where they land.
    // Something long that goes round under the ice: seen where the ice is clear and nothing stands before it.
    const loop = def.under && def.under.map((p, i, l) => { const q = l[(i + 1) % l.length]; return [p, q, hypot(q[0] - p[0], q[1] - p[1])]; }), round_ = loop && loop.reduce((n, q) => n + q[2], 0), shape = loop && soft(96, 64, (g, w, h) => radial(g, w, h, [[0, 'rgba(8,18,52,.62)'], [0.55, 'rgba(8,18,52,.4)'], [1, 'rgba(8,18,52,0)']]));
    const alongIt = s => { s = (s % round_ + round_) % round_; for (const [p, q, n] of loop) { if (s < n) return [lerp(p[0], q[0], s / n), lerp(p[1], q[1], s / n)]; s -= n; } return loop[0][0]; };
    function below(g, x, y, t, view) {
      for (let i = 17; i >= 0; i--) { const s = t * 0.42 - i * 0.5, [a, b] = alongIt(s - 1.2), [c, d] = alongIt(s + 1.2), sway = 0.3 * sin(s * 1.5), u = (a + c) / 2 + sway, v = (b + d) / 2 - sway; if (P.ground(floor(u), floor(v)) !== 'ice') continue; const p = V.to(u * T, v * T), n = (i ? 46 - i * 2 : 54), at = { x: p.x - n * 0.5, y: p.y - n * 0.25, w: n, h: n * 0.5 };
        if (!shown(p.x, p.y, n, view) || (heap.get(cell(floor(p.x / CH), floor(p.y / CH))) || none).some(q => !q.t.P.walk && meet(q.at, at))) continue; g.drawImage(shape, x + p.x - n, y + p.y - n * 0.55, n * 2, n * 1.1); }
    }
    let clouds = null; const shown = (x, y, n, b) => x > b.x - n && x < b.x + b.w + n && y > b.y - n && y < b.y + b.h + n;
    function falling(g, x, y, t, view) {
      for (const f of P.falls) { const a = V.to(f.x0 * T, (f.y + 0.1) * T, f.high), b = V.to(f.x1 * T, (f.y + 0.1) * T, f.high), low = f.low || -WET, long = (f.high - low) * UNIT * V.up[1]; if (!shown((a.x + b.x) / 2, a.y + long / 2, long / 2 + 70, view)) continue;
        g.save(); g.translate(x + a.x, y + a.y); g.transform((b.x - a.x) / 128, (b.y - a.y) / 128, 0, 1, 0, 0); g.beginPath(); g.rect(0, 0, 128, long); g.clip(); for (const [v, k] of [[128, 0.95], [205, 0.7]]) { const o = t * v % 256; g.globalAlpha = k; for (let d = o - 256; d < long; d += 256) g.drawImage(pour, 0, d); } g.restore();
        for (let i = 0; i < 16; i++) { const k = (t * (0.45 + 0.25 * rand(i, 31)) + rand(i, 32)) % 1, u = lerp(f.x0 + 0.1, f.x1 - 0.1, rand(i, 33)) + (rand(i, 34) - 0.5) * k, p = V.to(u * T, (f.y + 0.12 + k * 0.9) * T, low), n = 7 + 13 * k; g.globalAlpha = 0.75 * sin(k * PI); g.drawImage(froth, x + p.x - n, y + p.y - n * 0.5, n * 2, n); } g.globalAlpha = 1;
      }
    }
    return {
      plan: P, views: [], things: [], square, squares, bake, fog, shrink, loose, sync, fit, get grain() { return grain; }, get late() { return !!old; }, free() { for (const t of [map, high, beds]) t.dispose(); },
      get bytes() { let n = 0; for (const c of [...squares.values(), ...old || none]) n += c.cv.width * c.cv.height * 4; return n + data; },   // its own squares and maps; the pictures of things are shared: LandRig.bytes()
      get pics() { return [...[...things.values(), ...plants.values()].map(q => q.pic), ...[...sails].map(q => q.flat), ...P.kept]; },
      // The beds as they are: [[x, y, { wet, crop: its name and how far it is 0..2, or null, cover: what lies on it, or none }], ...], all that are dug
      tend(list) {
        let change = false; const left = new Set(told.keys()), put = (x, y, b, v, key) => { change = true; if (b) told.set(key, v); else told.delete(key); dug.set([b ? 255 : 0, b && b.wet ? 255 : 0, dug[key * 4 + 2], 255], key * 4); plants.delete(key); plants.delete(-1 - key);
          if (b && b.cover) { const pic = picture(b.cover, 0, 0, def.world, S), lies = !PIECES[b.cover].over, at = lies ? y * T : (y + 1) * T - 2; if (pic) plants.set(-1 - key, stand(pic, (x + 0.5) * T, (y + 0.5) * T, 0, { x0: x * T + 4, x1: (x + 1) * T - 4, y0: at, y1: at + 2, high: 0.05 })); }   // ash and cracks under the crop, vines over it
          if (b && b.crop) { const pic = grown(b.crop); if (pic) plants.set(key, stand(pic, (x + 0.5) * T, (y + 0.5) * T, 0, { x0: x * T + 4, x1: (x + 1) * T - 4, y0: y * T + 4, y1: (y + 1) * T - 4, high: 0.3 })); } const p = V.to((x + 0.5) * T, (y + 0.5) * T); touch({ x: p.x - 46, y: p.y - 52, w: 108, h: 80 }); };
        for (const [x, y, b] of list) { const v = (b.wet ? 'w' : 'd') + (b.crop || '') + ' ' + (b.cover || ''), key = y * P.w + x; left.delete(key); if (told.get(key) !== v) put(x, y, b, v, key); } for (const key of left) put(key % P.w, floor(key / P.w), null, '', key);
        if (change) beds.needsUpdate = true;
      },
      // For the next steps: quarters of the squares round what was drawn last, for up to ms.
      ahead(ms) { if (!ring || old) return; const t0 = performance.now(); for (let j = ring[1]; j <= ring[3]; j++) for (let i = ring[0]; i <= ring[2]; i++) for (let c = square(i, j); !c || c.todo.length; c = square(i, j)) if (!bake(i, j) || performance.now() - t0 >= ms) return; },
      draw(g, x, y, k0, t = 0, [hero] = []) {
        const m = g.getTransform(), N = CH / grain, x0 = -m.e / m.a - x, y0 = -m.f / m.d - y, view = { x: x0, y: y0, w: g.canvas.width / m.a, h: g.canvas.height / m.d }, I0 = floor((B.x0 - 40) / N), J0 = floor((B.y0 - 40) / N), I1 = floor((B.x1 + 40) / N), J1 = floor((B.y1 + 40) / N), i0 = max(I0, floor(x0 / N)), i1 = min(I1, floor((x0 + view.w) / N)), j0 = max(J0, floor(y0 / N)), j1 = min(J1, floor((y0 + view.h) / N));
        const slim = [...works.values()].some(({ r }) => r && r.plan !== P && r.squares.size) ? 0.4 : 1, e = (v, o) => floor(v / N + o * NEAR * slim), put = c => g.drawImage(c.cv, x + c.x, y + c.y, SIDE / c.s, SIDE / c.s), here = [];
        ring = [max(I0, e(x0, -1)), max(J0, e(y0, -1)), min(I1, e(x0 + view.w, 1)), min(J1, e(y0 + view.h, 1))];
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) here.push([i, j]);
        if (old) {                                                     // another grain: what shows nothing yet comes first, a few to a picture
          old = old.filter(c => { const on = meet({ x: c.x, y: c.y, w: SIDE / c.s, h: SIDE / c.s }, view); if (!on) reuse(c.cv); return on; }); old.forEach(put); const t0 = performance.now(), held = ([i, j]) => [[0.1, 0.1], [0.9, 0.1], [0.1, 0.9], [0.9, 0.9], [0.5, 0.5]].every(([a, b]) => old.some(c => { const u = clamp((i + a) * N, view.x, view.x + view.w), v = clamp((j + b) * N, view.y, view.y + view.h); return u >= c.x && u <= c.x + SIDE / c.s && v >= c.y && v <= c.y + SIDE / c.s; })) ? 1 : 0; let left = 0;
          for (const [i, j] of here.map(q => [q, held(q)]).sort((a, b) => a[1] - b[1]).map(q => q[0])) { let c = square(i, j); if (!c || c.todo.length) { if (performance.now() - t0 > TURN || !bake(i, j, true)) { left++; continue; } c = square(i, j); } put(c); } if (!left) drop();
        } else for (const [i, j] of here) { let c = square(i, j); if (!c || c.todo.length) { if (!bake(i, j, true)) continue; c = square(i, j); } put(c); }
        if (def.cave && hero) { const p = P.see(hero.x - x, hero.y - y); g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.30 + 0.02 * sin(t * 9) * sin(t * 5.3); g.drawImage(halo(0xd8924c), x + p.x - 190, y + p.y - 120, 380, 240); g.restore(); }   // the lamp the hero carries
        falling(g, x, y, t, view); if (loop) below(g, x, y, t, view);
        for (const q of sails) { g.save(); g.translate(x + q.x, y + q.y); g.transform(...q.m, 0, 0); g.rotate(t * q.rate); q.flat.draw(g, 0, 0); g.restore(); }
        if (grain > 0.7) { g.save(); g.globalCompositeOperation = 'lighter'; for (const [u, v, w, dx, dy] of drift) { const f = (t * 0.16 * (0.7 + w * 0.6) + w) % 1, p = V.to((u + dx * (f - 0.5) * 1.6) * T, (v + dy * (f - 0.5) * 1.6) * T, -WET); if (p.x < x0 - 30 || p.x > x0 + g.canvas.width / m.a + 30 || p.y < y0 - 30 || p.y > y0 + g.canvas.height / m.d + 30) continue; g.globalAlpha = 0.34 * sin(f * PI) ** 2; const a = Math.atan2((dx + dy) * B1, (dx - dy) * A1), n = 13 + 12 * w; g.save(); g.translate(x + p.x, y + p.y); g.rotate(a); g.drawImage(glint, -n, -1.6, n * 2, 3.2); g.restore(); } g.restore(); }   // from far off the small things rest
        clouds = null; if (sky && k0 < 1) { const p = g.createPattern(sky, 'repeat'), k = 3.4, u = t * 9, v = t * 4.5; clouds = (g, x, y, b) => { g.save(); g.globalAlpha = 1 - k0; g.translate(x + u, y + v); g.scale(k, k * 0.6); g.fillStyle = p; g.fillRect((b.x - u) / k, (b.y - v) / k / 0.6, b.w / k, b.h / k / 0.6); g.restore(); }; clouds(g, x, y, view); }   // the shadows of clouds
      },
      cast(g, X, Y, h, L, c) {                                        // their own outline laid on the ground away from the sun, and the dark right under the feet
        const sun = L.sun; if (sun > 0.05) { ink.setTransform(Q, 0, 0, Q, 0, 0); ink.globalCompositeOperation = 'source-over'; ink.clearRect(0, 0, 118, 118); if (c.draw(ink, 59, 96)) { ink.globalCompositeOperation = 'source-in'; ink.fillStyle = '#0b0d1c'; ink.fillRect(0, 0, 118, 118); g.save(); g.globalAlpha = 0.52 * sun; g.translate(X, Y); g.transform(...fall, 0, 0); g.drawImage(slip, -59, -96, 118, 118); g.restore(); } }
        const w = 40 * h / HERO; g.save(); g.globalAlpha = 0.8; g.drawImage(foot, X - w / 2, Y - w / 4, w, w / 2); g.restore();
      },
      // Whoever stands behind something is drawn first, so what hides them is laid over them again: see-through for the hero.
      over(g, x, y, fx, fy, own) {
        const p = P.see(fx, fy); stone.x = near(p.x - 34); stone.y = near(p.y - 88); covers.clear(); let any = false; const look = q => { if (meet(q.at, stone)) { covers.add(q); if (hides(q.foot, fx, fy)) any = true; } };
        for (let j = floor(stone.y / CH); j <= floor((stone.y + stone.h) / CH); j++) for (let i = floor(stone.x / CH); i <= floor((stone.x + stone.w) / CH); i++) (heap.get(cell(i, j)) || none).forEach(look);
        const u = floor(fx / T), v = floor(fy / T); for (let j = v - 3; j <= v + 3; j++) for (let i = u - 3; i <= u + 3; i++) for (const k of [j * P.w + i, -1 - j * P.w - i]) { const q = plants.get(k); if (q) look(q); } if (!any) return;
        const laid = sorted([...covers]).filter((q, i, all) => q.over = hides(q.foot, fx, fy) || all.slice(0, i).some(b => b.over && meet(b.at, q.at) && order(b.foot, q.foot) > 0)), see = own && laid.some(q => q.at.h > 60); mask.setTransform(1, 0, 0, 1, 0, 0); mask.clearRect(0, 0, veil.width, veil.height); mask.setTransform(S, 0, 0, S, -stone.x * S, -stone.y * S);
        for (const q of laid) q.pic.draw(mask, q.x, q.y); if (clouds) { mask.globalCompositeOperation = 'source-atop'; clouds(mask, 0, 0, stone); mask.globalCompositeOperation = 'source-over'; } if (see) g.globalAlpha = 0.42; g.drawImage(veil, x + stone.x, y + stone.y, stone.w, stone.h); g.globalAlpha = 1;
      },
      shine(x, y, t, night = 0) { if (def.cave) return { key: [2.0, 1.7, 1.32], dir: SKY, key2: [0.10, 0.20, 0.24], dir2: KEY, amb: [0.62, 0.60, 0.64], grit: 0.35, casts: [], sun: 0 }; const sun = sunAt(x, y) * (1 - night), k = 0.10 + 0.90 * max(sun, night * 0.8); return { key: [1.75 * k, 1.56 * k, 1.28 * k], dir: KEY, key2: [0.16, 0.20, 0.27], dir2: SKY, amb: [0.47, 0.48, 0.52], grit: 0.35, casts: [], sun }; },
      // After dark, over the tint: warm light round every lamp and lit window. pools(f): f for each in view, to thin the tint there.
      pools(view, f) { for (const q of lamps) if (shown(q.x, q.y, 160, view)) f(q.x, q.y, q.r); },
      drawLamps(g, x, y, night, t, view) { g.save(); g.globalCompositeOperation = 'lighter'; for (const q of lamps) { if (!shown(q.x, q.y, 160, view)) continue; const n = q.r * 0.9, c = q.c.map(v => round(255 * min(1, v / max(...q.c)))); g.globalAlpha = 0.5 * night * (0.92 + 0.08 * sin(t * 3 + q.x)); g.drawImage(halo(c[0] << 16 | c[1] << 8 | c[2]), x + q.x - n, y + q.y - n * 0.8, n * 2, n * 1.6); const e = q.deep; if (e) { const sway = 1.5 * sin(t * 1.7 + q.y); for (let i = 0; i < 4; i++) { g.globalAlpha = night * e.k * (1 - i * 0.17) * (0.85 + 0.15 * sin(t * 2.3 + i * 1.9 + q.x)); g.drawImage(halo(c[0] << 16 | c[1] << 8 | c[2]), x + q.x - 25 + i * 3 + sway * (i % 2 ? 1 : -1), y + e.y - 16 + i * 17, 50 - i * 6, 32); } } } g.restore(); },
      drawNight(g, x, y, k0, t = 0) {
        const m = g.getTransform(), view = { x: -m.e / m.a - x, y: -m.f / m.d - y, w: g.canvas.width / m.a, h: g.canvas.height / m.d };
        for (const f of P.falls) { const p = V.to((f.x0 + f.x1) / 2 * T, (f.y + 0.5) * T, f.low); if (shown(p.x, p.y, 130, view)) for (let i = 0; i < 9; i++) { const k = (t * 0.11 + i / 9) % 1, n = 20 + 46 * k; g.globalAlpha = 0.30 * sin(k * PI); g.drawImage(froth, x + p.x + (rand(i, 41) - 0.5) * 80 + sin(t * 0.4 + i) * 8 - n, y + p.y - 6 - k * 58 - n * 0.7, n * 2, n * 1.4); } }
        g.save(); g.globalCompositeOperation = 'lighter'; for (const q of glows) { if (!shown(q.x, q.y, 260, view)) continue; const k = 0.82 + 0.18 * sin(t * 1.4 + q.x), n = q.r * T; g.globalAlpha = 0.42 * k; g.drawImage(halo(q.col), x + q.x - n, y + q.y - n * 0.75, n * 2, n * 1.5); if (q.beam) { g.globalAlpha = 0.5 * k; g.drawImage(ray(q.col), x + q.x - 13, y + q.y - q.beam * UNIT, 26, q.beam * UNIT); } }
        if (!def.cave && grain > 0.7) for (let i = 0; i < 26; i++) { const k = (t * (0.03 + 0.03 * rand(i, 51)) + rand(i, 52)) % 1, X = floor(view.x / 420) + i % 2, Y = floor(view.y / 420) + (i >> 1) % 3, u = (X + rand(i + X * 7, 53)) * 420 + sin(t * 0.5 + i) * 16 + k * 40, v = (Y + rand(i + Y * 5, 54)) * 420 - k * 40; g.globalAlpha = 0.5 * sin(k * PI) * (0.6 + 0.4 * sin(t * 2 + i)); g.drawImage(mote, x + u - 3, y + v - 3, 6, 6); } g.restore();
        for (const q of smoke) for (let i = 0; i < 7; i++) { const f = (t * 0.09 + i / 7 + rand(i, q.x | 0)) % 1, r = 5 + f * 20; g.globalAlpha = 0.55 * min(1, f * 7) * (1 - f) ** 1.4; g.drawImage(cloud, x + q.x + f * 30 + sin(t * 0.7 + i * 2 + f * 4) * 4 - r, y + q.y - f * 78 - r, r * 2, r * 2); } g.globalAlpha = 1;
      },
    };
  }
  // The ship on its pad: a picture of ship_rig.js, and its outline as the shadow.
  function parked(t, S) {
    const { hull, width, heading } = t.o; ShipRig.prepareStep([hull], 1e4, true); const r = ShipRig.create(hull, { width, auto: false, cold: true, pitch: 0.52, persp: 0.1 }), side = ceil(width * 1.25), box = { x: -side / 2, y: -side / 2 - 20, w: side, h: side }, shadeBox = { x: box.x + 14, y: box.y + 14, w: side, h: side }; r.heading = heading; r.close = true; if (!ShipRig.render([r], S)) return null;
    const day = soft(round(side * S), round(side * S), g => { g.scale(S, S); r.draw(g, side / 2, side / 2); g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(120,88,58,.16)'; g.fillRect(0, 0, side, side); }), shade = soft(day.width >> 1, day.width >> 1, (g, w) => { g.filter = 'blur(3px)'; g.drawImage(day, 0, 0, w, w); g.filter = 'none'; g.globalCompositeOperation = 'source-in'; g.fillStyle = 'rgba(11,12,28,.58)'; g.fillRect(0, 0, w, w); });
    const put = (c, b) => (g, x, y) => g.drawImage(c, x + b.x, y + b.y, b.w, b.h); return { day, box, shadeBox, smoke: [], bytes: day.width * day.height * 5, draw: put(day, box), drawShade: put(shade, shadeBox) };
  }
  // Works for up to ms at the stage of a plan and then at the squares a W x H px screen shows round a tile (W 0: none) when the land is shown k times its size: 0 once all is there.
  // Several lands can be worked at; whoever moves on calls forget(...plans to keep).
  const works = new Map(), pool = [], reuse = cv => { if (pool.length < 8) pool.push(cv); else cv.width = 0; };
  function prepareStep(P, S, ms, W, H, at = P.start, k = 1) {
    let work = works.get(P); if (!work || work.S !== S) works.set(P, work = { S, run: stage(P, S), r: null, all: '' }); const t0 = performance.now(), late = () => performance.now() - t0 >= ms;
    while (!work.r) { const n = work.run.next(); if (n.done) { if (!n.value) { works.delete(P); return 1; } work.r = n.value; } if (late()) return 1; } if (!W) { work.all = work.at = ''; return 0; }
    const { r } = work; r.fit(k); const name = [at.x, at.y, W, H, r.grain].join(), N = CH / r.grain; if (work.all === name) return 0;
    if (work.at !== name) { work.at = name; r.shrink((at.x + 0.5) * T, (at.y + 0.75) * T, W * 1.2, H * 1.2); } const p = P.see((at.x + 0.5) * T, (at.y + 0.75) * T), i0 = (v, o) => floor((v + o) / N);
    for (let j = i0(p.y, -H * 0.6); j <= i0(p.y, H * 0.6); j++) for (let i = i0(p.x, -W * 0.6); i <= i0(p.x, W * 0.6); i++) if (!r.square(i, j)) { r.bake(i, j, true); if (late()) return 1; } work.all = name; return 0;
  }
  const ready = P => { const w = works.get(P); return w ? w.r : null; };
  function forget(...keep) { for (const [P, w] of works) if (!keep.includes(P)) { works.delete(P); if (w.r) { for (const c of w.r.squares.values()) reuse(c.cv); w.r.squares.clear(); w.r.free(); } } if (keep.length && [...works.values()].every(w => w.r)) { const used = new Set([...works.values()].flatMap(w => w.r.pics)); BldgRig.forget(p => p.def.passing && !used.has(p)); } if (!keep.length) { for (const c of pool) c.width = 0; pool.length = 0; gpu = null; } }
  // All the pictures there are: of every land worked at, and those of the things on them, which they share.
  function bytes() { let n = 0; const pics = new Set(); for (const { r } of works.values()) if (r) { n += r.bytes; for (const p of r.pics) pics.add(p); } for (const p of pics) n += p.bytes; for (const c of pool) n += c.width * c.height * 4; return n; }
  return { plan: (def, placed) => !placed && [...works.keys()].find(P => P.def === def) || plan(def, placed), planning, bytes, picture, sorted, turn, prepareStep, ready, forget, GROUNDS, VIEWS, SUN, CH };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = LandRig;
