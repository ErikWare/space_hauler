// hall_rig.js — the halls of a station: big rooms seen from a corner, with levels and stairs, two tall walls behind, low edges
// in front, dark open doorways, lamplight, and the station all round. room_rig.js hands every room with a `map` to this file,
// so the rest of the game knows only RoomRig. The furniture is in hall_pieces.js, materials and light in hall_light.js, how the
// floor lies on the screen in hall_view.js. A hall is data:
//
//   name, high     its name; how tall the walls are, in units (a grown-up is 1)
//   zoom           how close the camera stands; in a station's hall the player goes nearer and farther from there (overworld.js, VIEWS)
//   map            rows of tiles: ' ' none (so a hall can have its corners cut), '.' floor, '1' floor one level up, 'F' the edge of that level, where nobody walks; stairs, one tile
//                  long: '=' up to the north (towards y = 0), '|' up to the west (towards x = 0)
//   ground         rows as `map`: 'b' boards along x, 'v' along y, 'p' plates, 'e' trodden earth, 's' flagstones, 'g' grating, or a letter of FLATS
//   wall, outside, light   names in WALLS, OUTSIDES and LIGHTS: what it is built of, what lies round about, what light falls in. The
//                  rows beside Mira's own are in the file of each faction: hall_krag.js, hall_vex.js, hall_nox.js
//   start          the tile where one stands at first
//   doors          { to, side: 'n' | 'w' | 'e' | 's', at, sign }: a doorway two tiles wide from tile `at` of that side. n and w open
//                  in a wall; e and s are gates in the near edge, over stairs that go down into the dark. Behind it lies one tile
//                  outside the floor (plan().doors, `tiles`): who stands on it is through
//   things         [piece, x, y, options] by the top left tile of its footprint; options.act: what it is used for, without one it only
//                  stands there; options.turn: 1: its front looks along x, down to the right; else along y, down to the left
//   hung           [piece, along, 'n' or 'w', options]: on the wall along x or the one along y
//   ways           [x, y, x, y, width] in tiles: where everybody walks, and what they leave there
//   lights, stains [x, y, height, options] as HallLight.kit().lamp; [x, y, size, kind] oil, scorch, ash
//   sun            how bright the light is that comes in from above, from one side for everything
//   A room inside a building (inside_rig.js) is such a hall too, in clay, and brings what is its own:
//   pieces         its own table in place of PIECES; seed: other chance in them; fill: the colour round the room; rim: [side, top,
//                  foot] px of it around the picture; still: 1: drawn as rarely as open land while nothing happens
//   shell(k, plan, things)   a generator that builds floor and walls; shade(k): what keeps the daylight out, never seen;
//                  sunFrom: where that light comes from; sunAt(p): how much of it reaches a spot; sketch(poly, block), tones: for plain()
//   doors[].wide   in tiles, where it is not two
//   ship           { at: [x, y], up, width: px, turn }: the pilot's own ship, hanging there over the piece it stands above
//
// room(): what overworld.js draws. draw() everything still and what turns; over() what stands before someone; drawNight() steam
// and glow. shine(x, y) is the lamplight at a spot, for CharRig; cast() the shadows it throws. plain(): the hall in flat colours
// at once, for as long as its picture is being made. before(): walking up to a doorway from land.
const HallRig = (() => {
  'use strict';
  const { sin, cos, min, max, hypot, PI, floor, ceil, round, exp } = Math;
  const { clamp, lerp, ss, norm } = CharRig.clay, { MAT, tint, kit, studio, rand, range } = HallLight, V = HallView.turned, { UNIT, TILE, U } = HallView;   // U: a tile in units
  const STEP = 0.42, ID = [0, 0, 0, 1], TURN = CharRig.clay.qy(PI / 2), PIECES = {}, BITS = {}, ROOMS = {}, AMBIENT = [0.34, 0.285, 0.27], ambOf = R => R.ambient || (LIGHTS[R.light] || {}).amb || AMBIENT, sunOf = R => R.sun === undefined ? (LIGHTS[R.light] || {}).sun0 : R.sun;   // STEP: the height of a level; BITS: the small parts of hall_pieces.js, for the files of the factions

  // ── tiles ───────────────────────────────────────────────────────────────
  const plans = {}, STAIR = { '=': 1, '|': 1 }, BUILT = { '.': 1, 1: 1, ...STAIR }, OUT = { n: [0, -1], w: [-1, 0], e: [1, 0], s: [0, 1] }, WIDE = 2, SINK = 0.5;   // OUT: the way out through a side; WIDE: a doorway, in tiles; SINK: how far the stairs of a near one go down over its tile
  function plan(id) {
    if (plans[id]) return plans[id];
    const R = ROOMS[id], book = R.pieces || PIECES, h = R.map.length, w = max(...R.map.map(r => r.length)), at = (x, y) => (R.map[y] || '')[x] || ' ', grid = new Uint8Array(w * h), uses = [], boxes = []; let keeper = null, stand = null;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!BUILT[at(x, y)]) grid[x + y * w] = 1;
    const doors = (R.doors || []).map(d => { const [ox, oy] = OUT[d.side], x = d.side === 'w' ? -1 : d.side === 'e' ? w : d.at, y = d.side === 'n' ? -1 : d.side === 's' ? h : d.at, wide = d.wide || WIDE, tiles = range(wide, i => ox ? [x, y + i] : [x + i, y]); const X = x * TILE, Y = y * TILE, L = wide * TILE, box = ox + oy > 0 ? { x0: X, y0: Y, x1: X + (ox ? 1.75 * TILE : L), y1: Y + (oy ? 1.75 * TILE : L), high: 1.9 } : { x0: ox ? -0.4 * TILE : X, y0: oy ? -0.4 * TILE : Y, x1: ox ? 0.35 * TILE : X + L, y1: oy ? 0.35 * TILE : Y + L, high: 2.3 };   // box: where a tap means the doorway
      return { ...d, wide, out: [ox, oy], near: ox + oy > 0, tiles, box, mid: { x: x + (ox ? 0.5 : wide / 2), y: y + (ox ? wide / 2 : 0.5) } }; });
    const way = (x, y) => doors.find(d => d.tiles.some(t => t[0] === x && t[1] === y));
    const seat = i => { const [name, x0, y0, o = {}] = R.things[i], P = book[name], [a, b] = P.size, q = o.turn ? (x, y) => [x0 + y, y0 + a - 1 - x] : (x, y) => [x0 + x, y0 + y]; return { P, o, x0, y0, a: o.turn ? b : a, b: o.turn ? a : b, q }; };
    R.things.forEach((t, i) => { const { P, o, x0, y0, a, b, q } = seat(i); boxes.push({ x0: x0 * TILE, y0: y0 * TILE, x1: (x0 + a) * TILE, y1: (y0 + b) * TILE, high: P.high || 1, turn: !!o.turn, open: P.open }); if (!P.open) for (let y = y0; y < y0 + b; y++) for (let x = floor(x0); x < ceil(x0 + a); x++) grid[x + y * w] = 1; if (P.keeper) { const [kx, ky] = q(...P.keeper); keeper = { x: kx, y: ky }; stand = { x: (kx + 0.5) * TILE, y: (ky + 0.8) * TILE }; grid[kx + ky * w] = 1; } });
    const solid = (x, y) => x < 0 || y < 0 || x >= w || y >= h ? !way(x, y) : !!grid[x + y * w];
    R.things.forEach(([name], i) => { const { P, o, q } = seat(i); if (o.act) for (const u of P.use || []) { const [x, y] = q(...u); if (!solid(x, y)) uses.push({ x, y, act: o.act, name: P.name || name, thing: i, turn: !!o.turn }); } });
    // height of the floor at a spot, in units
    const rise = (tx, ty) => {
      const x = floor(tx), y = floor(ty), c = at(x, y); if (c === '1' || c === 'F') return STEP; if (c === '=') return STEP * clamp(y + 1 - ty, 0, 1); if (c === '|') return STEP * clamp(x + 1 - tx, 0, 1); if (c !== ' ') return 0;
      const d = way(x, y); return !d ? 0 : d.near ? -(R.shell ? 0 : SINK) * clamp(max(tx - w, ty - h), 0, 1) : rise(max(tx, 0), max(ty, 0));
    };
    const gaze = () => ({ up: 0, zoom: R.zoom });
    return plans[id] = { id, name: R.name, w, h, get gaze() { return R.still && pictured(id) ? gaze : null; }, zoom: R.zoom || 1.25, hall: !R.shell, solid, uses, doors, way, start: R.start, keeper, stand, at, rise, pieces: book, fill: R.fill || '#0a0705', view: V, turned: true, boxes, sight: sightOf(w, h, R.high, R.rim), ...HallView.floor(V, (x, y) => rise(x / TILE, y / TILE), R.map.some(r => r.includes('1')) ? STEP : 0) };
  }

  // A doorway met from the other side, from land: where somebody at tile x, y is before it, and whether they walk in, going vx, vy.
  function before(d, x, y, vx = 0, vy = 0) {
    const [a, b] = d.out, deep = (d.mid.x - x) * a + (d.mid.y - y) * b - 0.5, side = Math.abs((d.mid.x - x) * b - (d.mid.y - y) * a); return { far: hypot(d.mid.x - x, d.mid.y - y), into: deep > 0 && deep < 0.6 && side < d.wide / 2 && vx * a + vy * b > 0.5 };
  }

  // ── the floor ───────────────────────────────────────────────────────────
  const BOARDS = [0x7a5a3c, 0x6a4c32, 0x5b4330, 0x84664a, 0x523c2b, 0x74583f].map(c => tint(MAT.plank, c)), DARKS = [0x4a3424, 0x3d2b1f, 0x553d2a, 0x33251b].map(c => tint(MAT.timber, c));
  // The floors that are one even surface: letter, material, colour in the plain picture.
  const FLATS = [['s', MAT.stone, '#575048'], ['g', MAT.grate, '#3a3531'], ['t', MAT.tiles, '#34373d'], ['w', tint(MAT.tiles, 0x8f949a), '#8b8f94'], ['i', MAT.snow, '#a9b9cb'], ['d', MAT.sand, '#8d6a40'], ['m', MAT.grown, '#3c2f50'], ['o', MAT.obsidian, '#14121a'], ['r', MAT.tread, '#3f3a36']];
  const runs = (n, f, g) => { for (let i = 0; i < n; i++) { const v = f(i); if (!v) continue; let j = i; while (j + 1 < n && f(j + 1) === v) j++; g(i, j + 1, v); i = j; } };
  function deckOf(k, id) {
    const R = ROOMS[id], { w, h, at, rise } = plan(id), kind = (x, y) => BUILT[at(x, y)] || at(x, y) === 'F' ? STAIR[at(x, y)] ? '' : R.ground[y][x] : '', up = (x, y) => rise(x + 0.5, y + 0.5);
    const lay = (n, lane, along) => {                                // boards side by side, each its own length, colour and height
      for (let y = 0; y < n[1]; y++) runs(n[0], x => along(x, y), (a, b, v) => { const top = v - 1; k.foot(top); let z = y * U; for (let i = 0; i < 3; i++) { const wd = i === 2 ? (y + 1) * U - z : U * (0.27 + 0.13 * rand(y * 3 + i, lane)); let p = a * U; while (p < b * U - 0.01) { let e = p + 0.8 + 2.2 * rand(p * 7.1, y * 3 + i + lane); if (e > b * U - 0.45) e = b * U; const s = rand(p + i, y + lane), m = BOARDS[floor(s * 5.99)], H = 0.06, y0 = top - H - 0.012 * rand(p, y + i); if (s > 0.025) lane ? k.box(z + wd / 2, y0, e - 0.006, wd - 0.014, H, e - p - 0.012, m, { b: 0.009, grain: 2 }) : k.box((p + e) / 2, y0, z + wd - 0.007, e - p - 0.012, H, wd - 0.014, m, { b: 0.009, grain: 0 }); p = e; } z += wd; } });
    };
    lay([w, h], 0, (x, y) => kind(x, y) === 'b' ? 1 + up(x, y) : 0); lay([h, w], 1, (y, x) => kind(x, y) === 'v' ? 1 + up(x, y) : 0);
    for (let y = 0; y < h; y++) runs(w, x => BUILT[at(x, y)] || at(x, y) === 'F' ? 1 + (STAIR[at(x, y)] ? 0 : up(x, y)) : 0, (a, b, v) => { const t = v - 1 - 0.035; k.foot(t); k.flat([[a * U, t, (y + 1) * U], [b * U, t, (y + 1) * U], [b * U, t, y * U], [a * U, t, y * U]], [0, 1, 0], MAT.earth); });
    for (const [c, m] of FLATS) for (let y = 0; y < h; y++) runs(w, x => kind(x, y) === c ? 1 + up(x, y) : 0, (a, b, v) => { const t = v - 1; k.foot(t); k.flat([[a * U, t, (y + 1) * U], [b * U, t, (y + 1) * U], [b * U, t, y * U], [a * U, t, y * U]], [0, 1, 0], m); });
    // plates of all sizes, each laid by hand
    const done = {}, isP = (x, y) => x < w && y < h && kind(x, y) === 'p' && !done[x + ',' + y]; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (isP(x, y)) {
      let a = 1 + floor(rand(x, y + 50) * 3), b = 1 + floor(rand(x + 9, y) * 2.4); const fits = () => { for (let j = 0; j < b; j++) for (let i = 0; i < a; i++) if (!isP(x + i, y + j)) return false; return true; }; while (!fits()) a > b ? a-- : b--; for (let j = 0; j < b; j++) for (let i = 0; i < a; i++) done[(x + i) + ',' + (y + j)] = 1;
      const s = rand(x * 3, y * 5), t = up(x, y) + 0.016 * rand(y, x), W = a * U - 0.016, D = b * U - 0.016, X = (x + a / 2) * U, Z = (y + b) * U - 0.008; k.foot(t); k.box(X, t - 0.06, Z, W, 0.06, D, s < 0.45 ? MAT.tread : s < 0.7 ? MAT.iron : s < 0.86 ? MAT.rust : MAT.black, { b: 0.014, grain: 0 });
      for (const e of [-1, 1]) { k.rivets([X - W / 2 + 0.06, t, Z - D / 2 + e * (D / 2 - 0.055)], [X + W / 2 - 0.06, t, Z - D / 2 + e * (D / 2 - 0.055)], a * 3, [0, 1, 0], 0.016); if (b > 1) k.rivets([X + e * (W / 2 - 0.055), t, Z - 0.28], [X + e * (W / 2 - 0.055), t, Z - D + 0.28], b * 2, [0, 1, 0], 0.016); }
    }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (kind(x, y) === 'e') { const t = up(x, y); k.foot(t); for (let i = 0; i < 3; i++) k.ball((x + rand(x + i, y)) * U, t - 0.035, (y + rand(y + i, x + 3)) * U, [0.34, 0.03 + 0.016 * rand(i, x), 0.3], MAT.earth, { seg: 14 }); for (let i = 0; i < 4; i++) k.ball((x + rand(x, y * 5 + i)) * U, t, (y + rand(y, x * 7 + i)) * U, 0.012 + 0.016 * rand(i, y), MAT.ash, { seg: 6 }); }
    // the edge of a level, and its stairs
    const low = (x, y) => (BUILT[at(x, y)] || at(x, y) === 'F') && (STAIR[at(x, y)] || !up(x, y)), high = (x, y) => (at(x, y) === '1' || at(x, y) === 'F'); k.foot(0);
    const face = (L, seed) => { k.box(0, 0, 0.0, L, STEP - 0.07, 0.1, MAT.brick); k.box(0, STEP - 0.1, 0.05, L + 0.05, 0.115, 0.2, MAT.timber, { b: 0.02 }); k.box(0, 0, 0.03, L, 0.06, 0.06, MAT.iron); for (let i = 0; i <= L / 1.1; i++) k.box(clamp((i - floor(L / 1.1) / 2) * 1.1, -L / 2 + 0.06, L / 2 - 0.06), 0, 0.035, 0.12, STEP - 0.09, 0.08, MAT.char, { b: 0.015 }); };
    for (let y = 0; y < h; y++) runs(w, x => high(x, y) && low(x, y + 1), (a, b) => k.put([(a + b) / 2 * U, 0, (y + 1) * U], ID, () => face((b - a) * U)));
    for (let x = 0; x < w; x++) runs(h, y => high(x, y) && low(x + 1, y), (a, b) => k.put([(x + 1) * U, 0, (a + b) / 2 * U], TURN, () => face((b - a) * U)));
    const flight = L => { const N = 3, d = U / N; for (let j = 0; j < N; j++) { const t = (j + 1) / N * STEP; k.box(0, 0, -j * d, L - 0.03, t - 0.05, U - j * d, MAT.brick); k.box(0, t - 0.05, 0.035 - j * d, L - 0.01, 0.05, d + 0.03, BOARDS[j], { b: 0.012 }); } };
    for (let y = 0; y < h; y++) runs(w, x => at(x, y) === '=', (a, b) => k.put([(a + b) / 2 * U, 0, (y + 1) * U], ID, () => flight((b - a) * U)));
    for (let x = 0; x < w; x++) runs(h, y => at(x, y) === '|', (a, b) => k.put([(x + 1) * U, 0, (a + b) / 2 * U], TURN, () => flight((b - a) * U)));
  }
  // What nobody sweeps up: nuts and washers, splinters, scraps of paper, rags, spilled coal, and plates laid over holes.
  function litter(k, id) {
    const R = ROOMS[id], { w, h, at, rise } = plan(id), own = wallsIn(R).litter; for (let i = 0; i < (R.litter === undefined ? 60 : R.litter); i++) { const x = rand(i, 31) * w, y = rand(i, 32) * h, c = at(floor(x), floor(y)); if (c !== '.' && c !== '1') continue; const up = rise(x, y) + 0.014, a = rand(i, 33) * 6.3, s = 0.7 + rand(i, 34) * 0.8, [X, , Z] = V.place(x * TILE, y * TILE, up), q = CharRig.clay.qy(a);
      if (own) { own[i % own.length](k, X, up, Z, s, q, i); continue; }
      if (i % 13 === 0 && c === '.') { k.box(clamp(X, 0.5, w * U - 0.5), up, Z, 0.5 * s, 0.018, 0.42 * s, i % 2 ? MAT.rust : MAT.iron, { q: CharRig.clay.qy((a - 3) * 0.08) }); continue; }
      [() => k.ring([X, up + 0.012, Z], 0.026 * s, 0.01, MAT.steel, { q: CharRig.clay.qx(PI / 2), seg: 6, sides: 4 }), () => k.box(X, up, Z, 0.16 * s, 0.014, 0.022, MAT.plank, { q }), () => k.box(X, up, Z, 0.11 * s, 0.006, 0.08 * s, MAT.paper, { q, b: 0 }), () => k.ball(X, up + 0.02, Z, 0.032 * s, MAT.coal, { seg: 6 }), () => k.box(X, up, Z, 0.09 * s, 0.018, 0.018, MAT.rust, { q }), () => k.ball(X, up + 0.012, Z, [0.1 * s, 0.022, 0.07 * s], i % 2 ? MAT.rag : MAT.canvas, { seg: 9 })][i % 6](); }
  }

  // What the two walls are made of: below the rail and above it, the posts, the rail itself. Or make(k, L, H, up, seed, over), which
  // builds a stretch as wallOf() does, in its own way. swap: [[a material, what is taken in its place], ...] in the whole hall;
  // flat: wall below and above, posts and edges in the plain picture; litter: what lies about, builders (k, X, up, Z, s, q, i).
  // OUTSIDES: what stands round about on a grid of `step` units, for scatter(). LIGHTS: DAYLOOK of hall_light.js and sun0, amb: how bright daylight and shade are;
  // lamp: the colour of every lamp, sign: of the letters over a doorway; halo, mist, mote: round a lamp, of steam and of dust;
  // far: { amb, sun, bg, fog } the light outside; ship: three tones laid over the pilot's ship from the lit side, soot: how dirty it is.
  const WALLS = {
    timber: { low: 'brick', high: 'boards', post: 'timber', rail: 'timber' },
    brick: { low: 'brick', high: 'brick', post: 'timber', rail: 'iron' },
    iron: { low: 'rust', high: 'plates', post: 'iron', rail: 'black' },
  }, OUTSIDES = {}, LIGHTS = { oil: { sign: '#ffe2a0', halo: [255, 176, 92], mist: [222, 200, 172], mote: '#ffcf8e', far: { amb: [0.34, 0.27, 0.24], sun: 0.5, bg: '#0d0907', fog: '10,7,5' }, ship: ['#fff4de', '#eccaa0', '#94745c'], soot: 1 } };
  const wallsIn = R => WALLS[R.wall] || {}, lightIn = R => ({ ...LIGHTS.oil, ...LIGHTS[R.light] }), swapOf = R => { const W = wallsIn(R), l = LIGHTS[R.light] || {}; return { swap: W.swap && new Map(W.swap), lamp: l.lamp }; };
  // A stretch of wall L long and H high, from `up` on; built round the middle of its foot, its face at z = 0. over: only what lies
  // above that height, for a doorway.
  function wallOf(k, L, H, up, seed, W, over = 0) {
    if (W.make) { k.foot(up); return W.make(k, L, H, up, seed, over); }
    const dado = over || up + 0.92, qz = CharRig.clay.qz, low = W.low === 'brick' ? MAT.brick : MAT[W.low]; k.foot(up);
    if (!over) { k.box(0, up, 0, L, 0.92, 0.42, low, { b: 0.004 }); k.box(0, up, 0.05, L, 0.15, 0.09, MAT.iron); k.box(0, dado, 0.07, L, 0.1, 0.4, MAT[W.rail], { b: 0.02 }); }
    k.box(0, dado, -0.12, L, H - dado, 0.3, MAT.char);
    if (W.high === 'brick') k.box(0, dado + 0.1, 0, L, H - dado - 0.12, 0.14, MAT.brick, { b: 0.004 });
    else if (W.high === 'plates') for (let r = 0, y = dado + 0.1; y < H - 0.2; r++) { const T = min(0.92, H - 0.14 - y); for (let p = -L / 2, i = 0; p < L / 2 - 0.02; i++) { let e = p + 0.9 + 0.5 * rand(i, seed + r * 7); if (e > L / 2 - 0.4) e = L / 2; const s = rand(i, seed + r * 5 + 3), X = (p + e) / 2, wd = e - p - 0.014; k.box(X, y, 0.02 * s, wd, T - 0.014, 0.1, s < 0.4 ? MAT.rust : s < 0.72 ? MAT.iron : s < 0.86 ? tint(MAT.rust, 0x3f3631) : MAT.black, { b: 0.012, grain: 0 }); for (const v of [0.05, T - 0.065]) k.rivets([X - wd / 2 + 0.05, y + v, 0.02 * s], [X + wd / 2 - 0.05, y + v, 0.02 * s], round(wd / 0.17), [0, 0, 1], 0.017); p = e; } y += T; }
    else for (let p = -L / 2, i = 0; p < L / 2 - 0.02; i++) { let e = p + 0.2 + 0.12 * rand(i, seed); if (e > L / 2 - 0.12) e = L / 2; const s = rand(i, seed + 3); k.box((p + e) / 2, dado + 0.1, -0.02 + 0.03 * s, e - p - 0.012, H - dado - 0.12, 0.12, DARKS[floor(s * 3.99)], { b: 0.01 }); p = e; }
    if (!over) for (let i = 0; i < L * 1.4; i++) { const x = (rand(i, seed + 9) - 0.5) * (L - 0.7), y = dado + 0.3 + rand(i, seed + 8) * (H - dado - 0.9); if (i % 4 === 0) { k.box(x, y, 0.025, 0.4 + 0.3 * rand(i, 2), 0.26, 0.02, i % 8 ? MAT.rust : MAT.iron, { q: qz((rand(i, 6) - 0.5) * 0.1) }); k.rivets([x - 0.16, y + 0.2, 0.026], [x + 0.16, y + 0.2, 0.026], 3, [0, 0, 1], 0.016); } }
    const n = over ? -1 : max(1, round(L / 2.3)), post = MAT[W.post]; for (let i = 0; i <= n; i++) {
      const X = clamp((i / n - 0.5) * L, -L / 2 + 0.13, L / 2 - 0.13); k.box(X, up, 0.15, 0.26, H - up, 0.26, post, { b: 0.025 }); k.box(X, up, 0.19, 0.34, 0.2, 0.3, MAT.black, { b: 0.02 }); k.box(X, dado - 0.03, 0.17, 0.3, 0.16, 0.06, MAT.black); k.rivets([X - 0.09, dado + 0.05, 0.172], [X + 0.09, dado + 0.05, 0.172], 2, [0, 0, 1], 0.022);
      k.box(X, H - 0.34, 1.05, 0.2, 0.22, 1.2, post, { b: 0.025 }); k.box(X, H - 0.36, 1.07, 0.23, 0.26, 0.1, MAT.black, { b: 0.015 }); k.rod([X, H - 1.0, 0.12], [X, H - 0.3, 0.78], 0.06, post);
    }
    k.box(0, H - 0.12, 0.1, L, 0.2, 0.62, MAT.char, { b: 0.03 }); k.rivets([-L / 2 + 0.2, H - 0.02, 0.1], [L / 2 - 0.2, H - 0.02, 0.1], round(L / 0.45), [0, 0, 1], 0.022);
  }

  // ── doorways ────────────────────────────────────────────────────────────
  // Black, with a worn bright rim, the name of what lies behind over it and a lamp on the name. Both are built round the middle
  // of the opening, on the line where the floor ends.
  const GATE = WIDE * U, OPEN = 1.62, DEEP = 1.75 * U;               // OPEN: how high the hole in a wall is; DEEP: how far the stairs of a near one reach out
  const nameplate = (k, text, y, z, s) => { const L = max(1.25, text.length * s * 0.86 + 0.3); k.box(0, y, z, L, s * 1.75, 0.06, MAT.char, { grain: 0 }); for (const e of [-1, 1]) { k.box(e * (L / 2 - 0.04), y - 0.02, z + 0.012, 0.07, s * 1.75 + 0.04, 0.07, MAT.iron); k.rivet([e * (L / 2 - 0.04), y + s * 0.87, z + 0.014], [0, 0, 1], 0.02, MAT.brass); } k.sign([0, y + s * 0.87, z + 0.005], text, { size: s, c: k.signs, a: 1 }); };
  const shade = (k, x, y, z) => { k.lathe([x, y, z], [[0.02, 0.1], [0, 0.11], [0.05, 0.08], [0.12, 0.03], [0.14, 0]], MAT.old, { edge: 1 }); k.ball(x, y - 0.01, z, [0.05, 0.045, 0.05], MAT.lamp); };
  // In a wall: a hole with a passage behind it.
  function portal(k, d, H, up, W) {
    k.put([0, 0, 0], ID, () => wallOf(k, GATE, H, up, d.at + 60, W, up + OPEN)); k.foot(up); const h = GATE / 2, x = h - 0.09, q = up + OPEN;
    k.box(0, up - 0.05, 0.02, GATE, 0.055, 0.42, MAT.tread); k.box(0, up - 0.05, -0.4, GATE, 0.055, 0.26, MAT.black); k.flat([[-h, up, -0.64], [h, up, -0.64], [h, q, -0.64], [-h, q, -0.64]], [0, 0, 1], MAT.hole);
    for (const s of [-1, 1]) { k.flat([[s * h, up, -0.3], [s * h, up, -0.64], [s * h, q, -0.64], [s * h, q, -0.3]], [-s, 0, 0], MAT.hole); k.box(s * x, up, 0.2, 0.18, OPEN, 0.56, MAT.black, { b: 0.025 }); k.box(s * (x - 0.1), up + 0.03, 0.215, 0.045, OPEN - 0.05, 0.05, MAT.brass, { b: 0.012 }); k.rivets([s * (x + 0.02), up + 0.14, 0.2], [s * (x + 0.02), up + OPEN - 0.1, 0.2], 8, [0, 0, 1], 0.024, MAT.steel); k.box(s * x, up, 0.25, 0.26, 0.2, 0.34, MAT.iron, { b: 0.02 }); }
    k.box(0, q - 0.02, 0.24, GATE + 0.14, 0.2, 0.42, MAT.black, { b: 0.03 }); k.box(0, q - 0.06, 0.215, GATE - 0.38, 0.045, 0.05, MAT.brass, { b: 0.012 }); k.rivets([-h + 0.1, q + 0.08, 0.245], [h - 0.1, q + 0.08, 0.245], 9, [0, 0, 1], 0.024, MAT.steel);
    k.box(0, up, 0.34, GATE - 0.3, 0.03, 0.2, MAT.hazard, { b: 0.01 }); nameplate(k, d.sign, q + 0.24, 0.28, 0.2);
    k.pipe([[0, q + 0.95, 0.02], [0, q + 0.95, 0.5], [0, q + 0.84, 0.56]], 0.022, MAT.old); shade(k, 0, q + 0.72, 0.56); k.lamp([0, q + 0.58, 0.86], { r: 3.4, c: [1, 0.66, 0.34], k: 2.3, halo: 0.6 });
  }
  // In a near edge: a gate of iron, and behind it stairs down into a shaft that hangs on the hall.
  function stairwell(k, d) {
    const h = GATE / 2, T = 1.72, low = -1.5; k.foot(-2); k.part('left'); const n = 5;
    const side = s => { k.box(s * (h + 0.07), low, DEEP + 0.14, 0.14, 0.06 - low, DEEP + 0.1, MAT.rust, { b: 0.02 }); k.box(s * (h + 0.07), 0.03, DEEP + 0.16, 0.2, 0.07, DEEP + 0.14, MAT.black, { b: 0.02 }); k.flat([[s * (h - 0.002), low, 0], [s * (h - 0.002), low, DEEP], [s * (h - 0.002), 0.02, DEEP], [s * (h - 0.002), 0.02, 0]], [-s, 0, 0], MAT.hole); k.pipe([[s * (h + 0.07), 0.08, 0.14], [s * (h + 0.07), 0.5, 0.14], [s * (h + 0.07), 0.42, DEEP * 0.6], [s * (h + 0.07), 0.08, DEEP + 0.04]], 0.026, MAT.old); };
    side(-1); k.part('right'); side(1);
    k.part('front'); k.box(0, low, DEEP + 0.14, GATE, 0.06 - low, 0.12, MAT.rust, { b: 0.02 }); k.box(0, 0.03, DEEP + 0.17, GATE + 0.3, 0.07, 0.18, MAT.hazard, { b: 0.02 }); for (const y of [-0.12, -0.8, -1.4]) k.rivets([-h, y, DEEP + 0.142], [h, y, DEEP + 0.142], 9, [0, 0, 1], 0.026); k.box(0, low, DEEP + 0.17, GATE + 0.3, 0.12, 0.2, MAT.black, { b: 0.02 });
    k.part('stairs'); for (let i = 0; i < n; i++) { const y = -(i + 1) * 0.17, z = (i + 1) * DEEP / n; k.box(0, y - 0.05, z, GATE, 0.05, DEEP / n + 0.02, [tint(MAT.tread, 0x2e2a27), tint(MAT.black, 0x161311), MAT.hole, MAT.hole, MAT.hole][i], { b: 0.01 }); k.flat([[-h, y, z - DEEP / n], [h, y, z - DEEP / n], [h, y + 0.17, z - DEEP / n], [-h, y + 0.17, z - DEEP / n]], [0, 0, 1], i ? MAT.hole : MAT.black); } k.flat([[-h, low, DEEP], [h, low, DEEP], [h, low, 0], [-h, low, 0]], [0, 1, 0], MAT.hole);
    k.part('gate'); k.box(0, -0.02, 0.06, GATE, 0.035, 0.22, MAT.hazard, { b: 0.01 });
    for (const s of [-1, 1]) { const x = s * (h + 0.07); k.box(x, 0, 0.12, 0.17, T, 0.17, MAT.black, { b: 0.025 }); k.box(x - s * 0.095, 0.03, 0.135, 0.04, T - 0.05, 0.05, MAT.brass, { b: 0.01 }); k.box(x, 0, 0.16, 0.27, 0.16, 0.26, MAT.iron, { b: 0.02 }); k.rivets([x, 0.24, 0.12], [x, T - 0.1, 0.12], 7, [0, 0, 1], 0.022, MAT.steel); k.ball(x, T + 0.2, 0.035, 0.07, MAT.brass); }
    k.box(0, T - 0.02, 0.14, GATE + 0.42, 0.17, 0.21, MAT.black, { b: 0.025 }); k.box(0, T - 0.055, 0.12, GATE - 0.06, 0.04, 0.05, MAT.brass, { b: 0.01 }); nameplate(k, d.sign, T - 0.42, 0.17, 0.2);
    k.pipe([[0, T + 0.14, 0.04], [0, T + 0.34, 0.04], [0, T + 0.34, 0.42]], 0.022, MAT.old); shade(k, 0, T + 0.18, 0.44); k.lamp([0, T + 0.04, 0.8], { r: 3.2, c: [1, 0.66, 0.34], k: 2.2, halo: 0.6 });
  }
  function wallsOf(k, id, things) {
    const R = ROOMS[id], { w, h, at: tile, rise, doors } = plan(id), H = R.high, W = WALLS[R.wall], floorAt = (x, y) => tile(x, y) !== ' ', behind = (x, y) => { for (let i = 1; i <= min(x, y); i++) if (floorAt(x - i, y - i)) return false; return true; };
    for (const [side, n, at, put, seed] of [['n', w, i => rise(i + 0.5, 0.5), (m, f) => k.put([m * U, 0, 0], ID, f), 1], ['w', h, i => rise(0.5, i + 0.5), (m, f) => k.put([0, 0, m * U], TURN, f), 40]]) {
      const mine = doors.filter(d => d.side === side), hole = i => mine.some(d => i >= d.at && i < d.at + WIDE), from = k.at(), there = i => side === 'n' ? floorAt(i, 0) : floorAt(0, i);
      runs(n, i => hole(i) || !there(i) ? 0 : 1 + at(i), (a, b, v) => put((a + b) / 2, () => wallOf(k, (b - a) * U, H, v - 1, a + seed, W))); for (const d of mine) put(d.at + WIDE / 2, () => portal(k, d, H, at(d.at), W));
      // who goes in is behind that wall: the part of it round the doorway is laid over them
      for (const d of mine) { const m = side === 'n' ? V.to((d.at + 1) * TILE, 0) : V.to(0, (d.at + 1) * TILE); things.push({ id: 'wall', ranges: [[from, k.at()]], low: 1, crop: [m.x - 75, m.y - 175, m.x + 75, m.y + 45], foot: side === 'n' ? { x0: 0, y0: -0.3 * TILE, x1: w * TILE, y1: 0 } : { x0: -0.3 * TILE, y0: 0, x1: 0, y1: h * TILE } }); }
    }
    // where a corner behind is cut, its walls follow the floor in steps
    for (let y = 1; y < h; y++) runs(w, x => floorAt(x, y) && !floorAt(x, y - 1) && behind(x, y) ? 1 : 0, (a, b) => k.put([(a + b) / 2 * U, 0, y * U], ID, () => wallOf(k, (b - a) * U, H, 0, a + y, W)));
    for (let x = 1; x < w; x++) runs(h, y => floorAt(x, y) && !floorAt(x - 1, y) && behind(x, y) ? 1 : 0, (a, b) => k.put([x * U, 0, (a + b) / 2 * U], TURN, () => wallOf(k, (b - a) * U, H, 0, a + x + 40, W)));
    k.foot(0); if (floorAt(0, 0)) k.box(-0.2, 0, 0.0, 0.5, H + 0.12, 0.5, MAT.black, { b: 0.04 });
    // the deck's own thickness under the near edges: beam, joists, pipes, what it hangs on
    const under = (L, seed) => {
      k.foot(-2); k.box(0, -0.42, 0.2, L + 0.2, 0.4, 0.22, MAT.rust, { b: 0.03 }); k.box(0, -0.09, 0.24, L + 0.28, 0.11, 0.3, MAT.iron, { b: 0.025 }); k.box(0, -0.46, 0.24, L + 0.28, 0.08, 0.3, MAT.iron, { b: 0.02 }); k.rivets([-L / 2 + 0.1, -0.25, 0.2], [L / 2 - 0.1, -0.25, 0.2], round(L / 0.3), [0, 0, 1], 0.026);
      k.box(0, -0.85, -0.1, L, 0.4, 0.2, MAT.char); k.pipe([[-L / 2, -0.62, 0.08], [L * 0.2, -0.62, 0.08], [L * 0.2, -0.8, 0.08], [L / 2, -0.8, 0.08]], 0.06, MAT.copper, { joint: 1 }); k.pipe([[-L / 2, -0.82, 0.1], [L * 0.05, -0.82, 0.1], [L * 0.05, -1.3, 0.1]], 0.04, MAT.rust, { joint: 1 });
      const n = round(L / 1.9); for (let i = 0; i <= n; i++) { const X = clamp((i / n - 0.5) * L, -L / 2 + 0.15, L / 2 - 0.15); k.box(X, -0.95, 0.16, 0.2, 0.5, 0.24, MAT.timber, { b: 0.02 }); k.rod([X, -1.5, -0.1], [X, -0.5, 0.08], 0.05, MAT.black); }
    };
    for (let y = 0; y < h; y++) runs(w, x => floorAt(x, y) && !floorAt(x, y + 1) ? 1 : 0, (a, b) => k.put([(a + b) * U / 2, 0, (y + 1) * U], ID, () => under((b - a) * U, 1)));
    for (let x = 0; x < w; x++) runs(h, y => floorAt(x, y) && !floorAt(x + 1, y) ? 1 : 0, (a, b) => k.put([(x + 1) * U, 0, (a + b) * U / 2], TURN, () => under((b - a) * U, 2)));
    if (floorAt(w - 1, h - 1)) k.box(w * U + 0.16, -1.1, h * U + 0.16, 0.44, 1.2, 0.44, MAT.black, { b: 0.04 });
    for (const d of doors.filter(d => d.near)) for (const _ of parts(k, 'gate', set(k, { make: () => stairwell(k, d) }, [d.side === 'e' ? w * U : d.mid.x * U, 0, d.side === 'e' ? d.mid.y * U : h * U], d.side === 'e' ? TURN : ID), q => things.push({ ...q, low: q.part !== 'gate' })));
  }
  // What f builds, by the parts it names (kit.part): where one can stand between the parts of a piece, each is a thing of its own.
  function* parts(k, id, job, add) {
    const from = k.at(), first = k.out.parts.length, all = {}; yield* job; const marks = [{ name: 'all', at: from }, ...k.out.parts.slice(first), { at: k.at() }];
    for (let j = 0; j + 1 < marks.length; j++) if (marks[j + 1].at > marks[j].at) (all[marks[j].name] = all[marks[j].name] || []).push([marks[j].at, marks[j + 1].at]); for (const part in all) add({ id, part, ranges: all[part] });
  }
  // A piece set down in the hall: at once, or where it can be made a little at a time (making), with pauses.
  function* set(k, D, p, q, o, s) { if (D.making) yield* k.within(p, q, D.making(k, o, s)); else k.put(p, q, () => D.make(k, o, s)); }
  // The low edge towards the viewer, in short pieces: it stands before the feet of whoever comes close. Open where a doorway is.
  function curbs(k, id, things) {
    const { w, h, at, doors } = plan(id), own = wallsIn(ROOMS[id]).curb, piece = own ? (L, s) => own(k, L, s) : (L, s) => { k.box(0, 0, 0.17, L - 0.01, 0.1 + 0.05 * s, 0.15, s > 0.35 ? MAT.timber : MAT.brick, { b: 0.02 }); if (s > 0.72) { k.box(L * 0.3, 0, 0.2, 0.2, 0.46, 0.2, MAT.timber, { b: 0.02 }); k.box(L * 0.3, 0.4, 0.21, 0.22, 0.07, 0.22, MAT.rust); } if (s < 0.3) k.box(-L * 0.2, 0.08, 0.16, 0.3, 0.07, 0.14, MAT.brick, { q: CharRig.clay.qy(0.2) }); };
    const edge = (dx, dy, n, m, tile) => range(m, r => m - 1 - r).map(r => [r + 1, i => { const [x, y] = tile(i, r); return at(x, y) !== ' ' && at(x + dx, y + dy) === ' '; }]);
    for (const [side, n, rows, spot, seed] of [['s', w, edge(0, 1, w, h, (i, r) => [i, r]), (m, r) => [[m * U, 0, r * U], ID], 0], ['e', h, edge(1, 0, h, w, (i, r) => [r, i]), (m, r) => [[r * U, 0, m * U], TURN], 5]]) for (const [r, bare] of rows) runs(n, i => !bare(i) || (r === (side === 's' ? h : w) && doors.some(d => d.side === side && i >= d.at && i < d.at + WIDE)) ? 0 : 1, (a, b) => { for (let i = a; i < b; i += 2) { const e = min(b, i + 2), from = k.at(); k.put(...spot((i + e) / 2, r), () => piece((e - i) * U, rand(i, n + seed))); things.push({ id: 'curb', ranges: [[from, k.at()]], low: 1 }); } });
  }
  // The station round about: lower decks, pipes, gantries, windows with someone behind them. No lamp of the hall reaches it.
  function* beyond(k, id) {
    const { w, h, sight } = plan(id), W = w * U, H = h * U, seen = (x, y, z, m) => { const p = V.px([x, y, z]); return p.x > sight.x0 - m && p.x < sight.x1 + m && p.y > sight.y0 - m && p.y < sight.y1 + m; }, S = 2.3, glows = []; k.foot(-99);
    k.flat([[-40, -9, 45], [45, -9, 45], [45, -9, -40], [-40, -9, -40]], [0, 1, 0], MAT.tread);
    for (let i = -16; i < 18; i++, yield) for (let j = -16; j < 18; j++) {
      const s = rand(i, j + 60), x = i * S, z = j * S, out = max(-x - S, -z - S, x - W, z - H), behind = x < -1 || z < -1, top = behind && out > 0.4 ? -3 + 6.4 * rand(i, j) : -7.5 + 4.2 * rand(i, j) + min(1.2, max(0, out) * 0.25); if (!seen(x + S / 2, top, z + S / 2, 330) || (out < 0.4 && s > 0.6)) continue;
      const a = S * (0.72 + 0.26 * rand(i, 3)), b = S * (0.72 + 0.26 * rand(j, 4)), X = x + S / 2, Z = z + S / 2 + b / 2, m = [MAT.rust, MAT.iron, MAT.black, MAT.brick, DARKS[1]][floor(s * 4.99)]; k.box(X, -9, Z, a, top + 9, b, m, { b: 0.03 }); k.box(X, top - 0.05, Z + 0.06, a + 0.12, 0.14, b + 0.12, MAT.black, { b: 0.03 });
      for (let v = 0; v < 3; v++) for (let q = 0; q < 2; q++) { const on = rand(i * 5 + v, j * 3 + q), y = top - 0.9 - v * 1.15, M = on > 0.72 ? tint(MAT.dim, 0x8c360c) : on > 0.55 ? tint(MAT.dim, 0x3c1806) : MAT.hole; if (on < 0.25) continue; k.box(X + (q - 0.5) * a * 0.5, y, Z + 0.02, 0.42, 0.5, 0.04, M); k.box(X + (q - 0.5) * a * 0.5, y - 0.07, Z + 0.06, 0.54, 0.06, 0.1, MAT.iron); k.box(X + a / 2 + 0.02, y, Z - b * (0.25 + q * 0.5) + 0.2, 0.04, 0.5, 0.42, rand(on, v) > 0.6 ? M : MAT.hole); }
      if (s > 0.45) k.pipe([[X - a * 0.3, top, Z - b * 0.3], [X - a * 0.3, top + 0.7, Z - b * 0.3], [X - a * 0.3 + S, top + 0.7, Z - b * 0.3], [X - a * 0.3 + S, top - 1.5, Z - b * 0.3]], 0.09, s > 0.7 ? MAT.copper : MAT.rust, { joint: 1 }); if (s < 0.3) k.can(X, top, Z - b / 2, 0.32, 0.6, MAT.old);
    }
    for (const [x, y, z, L, t] of [[W * 0.5, -3.2, H + 2.4, 26, 0], [W + 2.6, -2.8, H * 0.5, 26, 1], [W * 0.5, 1.5, -3.4, 26, 0], [-3.2, 1.2, H * 0.5, 26, 1]]) k.put([x, y, z], t ? TURN : ID, () => { k.box(0, -0.08, 0.4, L, 0.08, 0.8, MAT.grate); for (const e of [0.4, -0.38]) { k.pipe([[-L / 2, 0.55, e], [L / 2, 0.55, e]], 0.03, MAT.old); k.box(0, -0.25, e + 0.02, L, 0.2, 0.06, MAT.rust); for (let i = -L / 2; i < L / 2; i += 1.1) k.rod([i, 0, e], [i, 0.55, e], 0.022, MAT.black); } for (let i = -L / 2 + 1; i < L / 2; i += 4.4) { k.rod([i, 0, -0.4], [i, 1.15, -0.4], 0.03, MAT.black); k.ball(i, 1.2, -0.4, 0.05, MAT.lamp); glows.push(k.spot([i, 1.2, -0.4])); } });
    return glows;
  }

  // Another outside, from its row: { step, keep: how many spots are taken; ground: [material, height]; mats; shape: 'box' | 'slab' |
  // 'mesa' | 'lump' | 'spire' | 'stalk'; near, back: [lowest, how much more] top before the hall and behind it; cap: [material, thickness]; lit:
  // colours of windows, 0 a dark one; more(k, { W, H, glows }) }.
  function* scatter(k, P, O) {
    const W = P.w * U, H = P.h * U, { sight } = P, seen = (x, y, z, m) => { const p = V.px([x, y, z]); return p.x > sight.x0 - m && p.x < sight.x1 + m && p.y > sight.y0 - m && p.y < sight.y1 + m; }, S = O.step || 2.3, N = ceil(37 / S), glows = [], qz = CharRig.clay.qz, qx = CharRig.clay.qx; k.foot(-99);
    if (O.ground) { const [m, y] = O.ground; k.flat([[-40, y, 45], [45, y, 45], [45, y, -40], [-40, y, -40]], [0, 1, 0], m); }
    for (let i = -N; i <= N + 2; i++, yield) for (let j = -N; j <= N + 2; j++) {
      const s = rand(i + 3, j + 71), x = i * S, z = j * S, out = max(-x - S, -z - S, x - W, z - H), behind = x < -1 || z < -1; if (s > O.keep || (out < 0.4 && s > O.keep * 0.6)) continue; const [lo, span] = behind && out > 0.4 ? O.back : O.near, top = lo + span * rand(i, j + 5); if (!seen(x + S / 2, top, z + S / 2, 330)) continue;
      const a = S * (0.62 + 0.5 * rand(i, 3)), b = S * (0.62 + 0.5 * rand(j, 4)), X = x + S / 2, Z = z + S / 2, r = (a + b) / 4, m = O.mats[floor(rand(i * 3, j) * O.mats.length * 0.999)], tilt = (rand(j, i) - 0.5);
      if (O.shape === 'box') k.box(X, -9, Z + b / 2, a, top + 9, b, m, { b: 0.05 });
      else if (O.shape === 'slab') k.put([X, top - 1.2, Z], CharRig.clay.qm(qx(tilt * 0.9), qz(rand(i, 9) - 0.5)), () => k.box(0, -4, b / 2, a, 5.2, b * 0.7, m, { b: 0.06 }));
      else if (O.shape === 'mesa') { const q = range(7, t => [(t / 6) * (top + 9), r * (1.55 - 0.1 * t + 0.16 * rand(i + t, j))]).flatMap(([y, w], t) => [[y, w], [y + 0.12, w * (t % 2 ? 0.9 : 1.03)]]); k.lathe([X, -9, Z], [...q, [top + 9.15, 0]], m, { seg: 11, a0: s * 3, a1: s * 3 + PI * 2 }); }
      else if (O.shape === 'lump') k.ball(X, top - r * 1.1, Z, [a * 0.75, r * 1.25, b * 0.75], m, { seg: 16 });
      else if (O.shape === 'spire') k.lathe([X, -9, Z], [[0, r * 0.95], [top + 6, r * 0.62], [top + 9, 0.02]], m, { seg: 6 });
      else if (O.shape === 'stalk') { k.pipe([[X, -9, Z], [X + tilt, top * 0.5 - 4, Z], [X + tilt * 2.6, top, Z + tilt]], r * 0.3, m); k.ball(X + tilt * 2.6, top, Z + tilt, [r * 1.15, r * 0.8, r * 1.15], O.mats[(i * i + j * j) % O.mats.length], { seg: 16 }); }
      if (O.cap) k.box(X, top - 0.04, Z + b / 2 + 0.08, a + 0.16, O.cap[1], b + 0.16, O.cap[0], { b: min(0.12, O.cap[1] / 2) });
      if (O.lit) for (let v = 0; v < 3; v++) for (const side of [0, 1]) { const c = O.lit[floor(rand(i * 5 + v, j * 3 + side) * O.lit.length)]; if (!c) continue; const y = top - 0.8 - v * 1.05, w = O.slit ? [0.09, 0.62] : [0.34, 0.4]; side ? k.box(X + a / 2 + 0.03, y, Z + 0.1, 0.04, w[1], w[0], tint(MAT.dim, c)) : k.box(X - a * 0.15, y, Z + b / 2 + 0.03, w[0], w[1], 0.04, tint(MAT.dim, c)); }
    }
    if (O.more) O.more(k, { W, H, glows }); return glows;
  }

  // ── pictures ────────────────────────────────────────────────────────────
  const shared = {};                                                 // small soft pictures every hall uses
  function soft(name, w, h, paint) { if (shared[name]) return shared[name]; const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d'), w, h); return shared[name] = c; }
  const blob = (g, w, h, stops) => { const q = g.createRadialGradient(0, 0, 0, 0, 0, 1); for (const [t, c] of stops) q.addColorStop(t, c); g.setTransform(w / 2, 0, 0, h / 2, w / 2, h / 2); g.fillStyle = q; g.fillRect(-1, -1, 2, 2); };
  const halo = ([a, b, c]) => soft('halo' + [a, b, c], 128, 128, (g, w, h) => blob(g, w, h, [[0, `rgba(${a},${min(255, b + 38)},${min(255, c + 58)},.85)`], [0.12, `rgba(${a},${b},${c},.42)`], [0.35, `rgba(${a},${max(0, b - 36)},${max(0, c - 36)},.15)`], [1, `rgba(${a},${max(0, b - 66)},${max(0, c - 62)},0)`]]));
  const puff = m => soft('puff' + m, 96, 96, g => { for (let i = 0; i < 30; i++) { const a = i * 2.4, r = 27 * Math.sqrt(rand(i, 1)), x = 48 + cos(a) * r, y = 48 + sin(a) * r, s = 9 + rand(i, 2) * 12, q = g.createRadialGradient(x, y, 0, x, y, s); q.addColorStop(0, `rgba(${m},.1)`); q.addColorStop(1, `rgba(${m},0)`); g.fillStyle = q; g.fillRect(0, 0, 96, 96); } });
  const dark = () => soft('shade', 96, 64, (g, w, h) => blob(g, w, h, [[0, 'rgba(4,2,2,.8)'], [0.45, 'rgba(4,2,2,.55)'], [1, 'rgba(4,2,2,0)']]));
  const boxOf = q => ({ x: q[0] * UNIT, y: -(q[1] + q[3]) * UNIT, w: q[2] * UNIT, h: q[3] * UNIT });

  // Hand-painted letters, each a little crooked, worn off here and there.
  function letter(g, s, S) {
    const q = V.px(s.p), a = V.px(s.r), b = V.px(s.u), h = s.size * UNIT, c = document.createElement('canvas'), x = c.getContext('2d'), font = 'bold ' + round(h * S) + 'px "Copperplate", "Rockwell", "American Typewriter", Georgia, serif'; x.font = font; const wide = x.measureText(s.text).width * 1.12 + 8 * S; c.width = ceil(wide); c.height = ceil(h * S * 1.7); x.font = font; x.fillStyle = s.c; x.textBaseline = 'middle'; let at = 4 * S;
    [...s.text].forEach((ch, i) => { const w = x.measureText(ch).width; x.save(); x.translate(at + w / 2, c.height / 2 + (rand(i, 3) - 0.5) * h * S * 0.08); x.rotate((rand(i, 5) - 0.5) * 0.09); x.fillText(ch, -w / 2, 0); x.restore(); at += w * 1.1; });
    x.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 90; i++) { x.globalAlpha = 0.25 + 0.6 * rand(i, 9); x.beginPath(); x.ellipse(rand(i, 7) * c.width, rand(i, 8) * c.height, h * S * 0.09 * rand(i, 6), h * S * 0.05 * rand(i, 4), i, 0, 7); x.fill(); }
    g.save(); g.globalAlpha = s.a || 0.8; g.translate(q.x, q.y); g.transform(a.x / UNIT, a.y / UNIT, -b.x / UNIT, -b.y / UNIT, 0, 0); g.rotate(s.tilt || 0); g.drawImage(c, -c.width / S / 2, -c.height / S / 2, c.width / S, c.height / S); g.restore();
  }
  // The pilot's ship, drawn by its own rig and then dirtied and dimmed to sit in this light.
  function* parked({ at, width, turn, up }, hull, S, light) {
    if (!hull || !ShipRig.available()) return null; while (ShipRig.prepareStep([hull], 6, true)) yield; const r = ShipRig.create(hull, { width, auto: false, cold: true, pitch: V.pitch }), side = ceil(width * 1.25); r.heading = V.facing(turn); r.close = true; if (!ShipRig.render([r], S)) return null;
    const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = round(side * S); g.scale(S, S); r.draw(g, side / 2, side / 2); g.globalCompositeOperation = 'source-atop';
    for (let i = 0; i < 420 * light.soot; i++) {                                   // soot in soft clouds, runs of rust and oil, scratches
      const x = side * rand(i, 1), y = side * (0.2 + 0.6 * rand(i, 2)); g.save(); g.translate(x, y); if (i % 3 === 0) { const a = side * (0.03 + 0.12 * rand(i, 3)); g.globalAlpha = 0.16 + 0.3 * rand(i, 4); g.rotate(rand(i, 6) * 3); g.drawImage(dark(), -a, -a * 0.6, a * 2, a * 1.2); } else if (i % 3 === 1) { g.globalAlpha = 0.12 + 0.3 * rand(i, 4); const h = 5 + 26 * rand(i, 3) ** 2, q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, i % 2 ? '#5a2c14' : '#120c09'); q.addColorStop(1, 'rgba(40,20,10,0)'); g.fillStyle = q; g.fillRect(0, 0, 1 + 2.4 * rand(i, 7), h); } else { g.globalAlpha = 0.2 + 0.3 * rand(i, 4); g.rotate(rand(i, 6) * 6); g.fillStyle = i % 2 ? '#0d0907' : '#b9a68c'; g.fillRect(0, 0, 3 + 9 * rand(i, 3) ** 2, 0.7); } g.restore();
    }
    g.globalAlpha = 1; g.globalCompositeOperation = 'multiply'; if (light.soot === 1) { g.fillStyle = '#ead6b8'; g.fillRect(0, 0, side, side); } g.globalCompositeOperation = 'saturation'; g.globalAlpha = 0.42; g.fillStyle = '#777'; g.fillRect(0, 0, side, side); g.globalAlpha = 1; g.globalCompositeOperation = 'multiply'; const q = g.createLinearGradient(side * 0.2, side * 0.2, side * 0.55, side * 0.8); light.ship.forEach((c, i) => q.addColorStop(i / 2, c)); g.fillStyle = q; g.fillRect(0, 0, side, side);
    const m = document.createElement('canvas'); m.width = m.height = c.width; const x = m.getContext('2d'); x.scale(S, S); r.draw(x, side / 2, side / 2); g.globalCompositeOperation = 'destination-in'; g.drawImage(m, 0, 0, side, side); yield;
    // the dark under it: its own outline from straight above, laid on the floor a little away from the daylight, soft
    const f = ShipRig.create(hull, { width, auto: false, cold: true }), Q = 0.22, under = document.createElement('canvas'), d = under.getContext('2d'); under.width = under.height = ceil(side * Q); f.heading = turn; f.close = false; if (ShipRig.render([f], 1)) { d.scale(Q, Q); f.draw(d, side / 2, side / 2); d.globalCompositeOperation = 'source-in'; d.fillStyle = '#050302'; d.fillRect(0, 0, side, side); }
    const p = V.to(at[0] * TILE, at[1] * TILE, up); return { canvas: c, dark: under, side, x: p.x - side / 2, y: p.y - side / 2 };
  }

  const lampLevel = { flicker: t => { const a = sin(t * 2.1) + sin(t * 5.3 + 1) * 0.6; return a > 1.1 ? 0.12 + 0.5 * rand(floor(t * 17)) : 0.9 + 0.1 * sin(t * 23); }, fire: t => 0.78 + 0.13 * sin(t * 6.1) + 0.09 * sin(t * 14.7 + 1), pulse: t => 0.6 + 0.4 * sin(t * 1.4) };

  // A wheel's own plane on the picture, there and back: its picture is laid flat, turned and laid back.
  function faceOf(s) { const a = V.px(s.r), b = V.px(s.u), m = [a.x / UNIT, a.y / UNIT, -b.x / UNIT, -b.y / UNIT], d = m[0] * m[3] - m[1] * m[2]; return [m, [m[3] / d, -m[1] / d, -m[2] / d, m[0] / d]]; }

  // ── from data to parts ──────────────────────────────────────────────────
  function sightOf(w, h, high, [side, top, foot] = [130, 120, 300]) { const r = V.to(w * TILE, 0).x, l = V.to(0, h * TILE).x, b = V.to(w * TILE, h * TILE).y; return { x0: l - side, x1: r + side, y0: -high * V.up[1] * UNIT - top, y1: b + foot }; }
  function* assembling(id) {
    const R = ROOMS[id], P = plan(id), k = Object.assign(kit(swapOf(R)), { signs: lightIn(R).sign }), { w, h, pieces } = P, things = [], S = R.seed || 0; if (R.shell) yield* R.shell(k, P, things); else { deckOf(k, id); yield; wallsOf(k, id, things); litter(k, id); } yield;
    for (const [name, along, wall, o = {}] of R.hung || []) { const n = wall === 'n', up = n ? P.rise(along, 0.5) : P.rise(0.5, along); k.foot(up); yield* set(k, pieces[name], n ? [along * U, up, 0] : [0, up, along * U], n ? ID : TURN, o, rand(along + S, n ? 1 : 2)); yield; }
    const still = k.at(); for (let i = 0; i < R.things.length; i++) {
      const [name, x, y, o = {}] = R.things[i], D = pieces[name], b = P.boxes[i], up = P.rise((b.x0 + b.x1) / 2 / TILE, (b.y0 + b.y1) / 2 / TILE), from = k.at(); let box = null; k.foot(up);
      yield* parts(k, name, set(k, D, o.turn ? [b.x1 / UNIT - 0.1, up, (b.y0 + b.y1) / 2 / UNIT] : [(b.x0 + b.x1) / 2 / UNIT, up, b.y1 / UNIT - 0.1], o.turn ? TURN : ID, o, rand(x + S, y)), q => { if (!D.flat) things.push({ ...q, up, over: D.over === q.part, box: box || D.clear ? null : box = k.bounds(from, k.at()) }); }); yield;
    }
    k.foot(0); if (!R.shell) curbs(k, id, things); const solid = k.at(); let glows = []; yield; if (R.shell) R.shade(k); else glows = yield* (OUTSIDES[R.outside] ? scatter(k, P, OUTSIDES[R.outside]) : beyond(k, id)); yield; k.foot(0); for (const [x, y, up, o = {}] of R.lights || []) k.lamp(V.place(x * TILE, y * TILE, up + P.rise(x, y)), o); if (k.out.lamps.length > HallLight.MAXL) throw Error(id + ': more than ' + HallLight.MAXL + ' lamps');
    for (const q of things) if (!q.foot) { const f = k.footing(q.ranges, (q.up || 0) + 1); q.foot = { x0: f[0] * UNIT, y0: f[1] * UNIT, x1: f[2] * UNIT, y1: f[3] * UNIT }; yield; }
    const a = V.to(w * TILE, 0).x / UNIT, b = V.to(0, h * TILE).x / UNIT, down = V.to(w * TILE, h * TILE).y / UNIT; return {
      id, k, R, P, things, still, solid, glows, lights: k.out.lamps, stains: (R.stains || []).map(([x, y, r, kind]) => [x * U, y * U, r, { oil: 0, scorch: 1, ash: 2 }[kind]]), view: [b - 0.8, -down - 1.5, a - b + 1.6, down + 1.5 + R.high * V.up[1] + 0.5],
      ground: { sun: R.sunFrom, look: LIGHTS[R.light], plot: [0, 0, w * U, h * U], casters: [[still, R.shell ? k.at() : solid]], ways: (R.ways || []).map(q => q.map(v => v * U)) },
    };
  }
  const assemble = id => { const j = assembling(id); for (;;) { const r = j.next(); if (r.done) return r.value; } };

  // ── the picture ─────────────────────────────────────────────────────────
  const KEEP = 0.7, FAR = 0.32, THIN = 0.5, STRIP = 112, LAP = 3, sheet = (w, h) => { const c = document.createElement('canvas'); c.width = max(1, w); c.height = max(1, h); return c; };   // KEEP: what a restless lamp never goes below, only the rest is a layer of its own; FAR, THIN: how fine the station outside and the outlines of things are, 1 = as the hall; STRIP: px; LAP: how far a strip reaches into the next, px of the picture, so that no seam shows from nearer or farther
  const overKeep = kind => t => lampLevel[kind](t) - KEEP;            // made out here: a function made inside compose() would hold on to the whole mesh
  function* compose(id, scale, hull) {
    const A = yield* assembling(id); yield; const { k, P, R, lights, solid, view, still } = A, { sight, w, h } = P, S = scale * P.zoom, SU = S * UNIT, mesh = yield* k.packing(); const L = studio(mesh, solid, lights, A.stains, view, A.ground); if (!L) return null; try {
    const all = lights.map((l, i) => i), light = lightIn(R), lit = { on: all, keep: KEEP, amb: ambOf(R), sun: sunOf(R) }; yield* L.prepare();
    // boxes on whole pixels of the screen, so that what is laid over the hall again falls on itself
    const grid = (x0, y0, x1, y1, s = S) => { x0 = floor(x0 * s) / s; y0 = floor(y0 * s) / s; return { x: x0, y: y0, w: ceil((x1 - x0) * s) / s, h: ceil((y1 - y0) * s) / s }; }, rect = b => [b.x / UNIT, -(b.y + b.h) / UNIT, b.w / UNIT, b.h / UNIT], around = q => { const b = boxOf(q); return grid(b.x, b.y, b.x + b.w, b.y + b.h); };
    const draw = (c, b, s = S) => { const g = c.getContext('2d'); g.setTransform(s, 0, 0, s, -b.x * s, -b.y * s); return g; }, frame = q => { const f = q.map(([a, b]) => k.frame(a, b)), x = min(...f.map(r => r[0])), y = min(...f.map(r => r[1])); return [x, y, max(...f.map(r => r[0] + r[2])) - x, max(...f.map(r => r[1] + r[3])) - y]; };
    const wheels = k.out.spins, gaps = []; let a = 0; for (const s of wheels) { gaps.push([a, s.from]); a = s.to; } gaps.push([a, solid]);
    // the station outside, small and soft: it lies far below and gets darker with every yard
    let far = null; if (!R.shell) { const fs = S * FAR, fb = grid(sight.x0, sight.y0, sight.x1, sight.y1, fs), rough = yield* L.shoot([[solid, k.at()]], rect(fb), fs * UNIT, { on: [], amb: light.far.amb, ao: 0, sun: light.far.sun }); if (!rough) return null; const c = sheet(rough.width, rough.height), f = draw(c, fb, fs); f.fillStyle = light.far.bg; f.fillRect(fb.x, fb.y, fb.w, fb.h); f.drawImage(rough, fb.x, fb.y, fb.w, fb.h); f.globalCompositeOperation = 'lighter'; f.globalAlpha = 0.4; for (const q of A.glows) { const p = V.px(q); f.drawImage(halo(light.halo), p.x - 45, p.y - 45, 90, 90); } f.globalCompositeOperation = 'source-over'; f.globalAlpha = 1;
    { const m = V.to(w * TILE / 2, h * TILE / 2), q = f.createRadialGradient(0, 0, 0.42, 0, 0, 1); q.addColorStop(0, `rgba(${light.far.fog},0)`); q.addColorStop(1, `rgba(${light.far.fog},.9)`); f.save(); f.transform(fb.w * 0.72, 0, 0, fb.h * 0.62, m.x, m.y); f.fillStyle = q; f.fillRect(-2, -2, 4, 4); f.restore(); } far = { canvas: c, box: fb }; yield; }
    // the hall, in upright strips that end where it ends
    const base = [], X0 = view[0] * UNIT, X1 = (view[0] + view[2]) * UNIT, wells = P.doors.filter(d => d.near).map(d => { const D = (R.shell ? 1.1 : 1.95) * TILE, e = TILE * (d.wide / 2 + 0.3), [ox, oy] = d.out, x = d.side === 'e' ? w * TILE : d.mid.x * TILE, y = d.side === 'e' ? d.mid.y * TILE : h * TILE, c = [-e, e].flatMap(t => [0, D].map(o => V.to(x + ox * o + oy * t, y + oy * o + ox * t, -1.5))); return { x0: min(...c.map(p => p.x)), x1: max(...c.map(p => p.x)), y1: max(...c.map(p => p.y)) }; });
    for (let x = X0; x < X1; x += STRIP) {
      const e = min(X1, x + STRIP + LAP / S), k0 = V.right[0], low = V.to(w * TILE, h * TILE), ends = [x, e].map(X => { const d = X / k0, t = max(d, -d, 0), b = min(2 * w * TILE - d, 2 * h * TILE + d, (w + h) * TILE); return [t, b].map(v => v * -V.up[0]); }), y0 = x < 0 && e > 0 ? 0 : min(ends[0][0], ends[1][0]), y1 = max(ends[0][1], ends[1][1], x < low.x && e > low.x ? low.y : -1e9);
      const b = grid(x, y0 - (R.high + 0.35) * V.up[1] * UNIT - 14, e, max(max(y1, y0) + 100, ...wells.filter(q => q.x0 < e && q.x1 > x).map(q => q.y1 + 8))), c = yield* L.shoot(gaps, rect(b), SU, lit); if (!c) return null; base.push({ canvas: c, box: b });
    }
    const each = (b, f) => { for (const { canvas, box } of base) if (b.x < box.x + box.w && b.x + b.w > box.x) f(draw(canvas, box)); }, things = [], mine = (s, q) => q.ranges.some(([a, b]) => s.at > a && s.at <= b);
    for (const s of k.out.signs) if (s.at <= still || !A.things.some(q => mine(s, q))) each({ x: V.px(s.p).x - 150, w: 300 }, g => letter(g, s, S));
    // Of each thing only its outline is kept, at half the size: its colours are in the picture of the hall. The ship is no part of
    // the mesh: it is laid over what stands behind it, and what stands before it over the ship.
    const ship = R.ship ? yield* parked(R.ship, hull, S, light) : null, keep = (q, c, b, more) => { const m = sheet(ceil(b.w * S * THIN), ceil(b.h * S * THIN)); m.getContext('2d').drawImage(c, 0, 0, m.width, m.height); things.push({ id: q.id, mask: m, box: b, foot: q.foot, low: q.low, ...more }); };
    const hangs = ship && (() => { const [x, y] = R.ship.at.map(v => floor(v) * TILE), i = P.boxes.findIndex(b => x > b.x0 && x < b.x1 && y > b.y0 && y < b.y1); return P.boxes[i]; })(), before = q => q.over || !hides(hangs, (q.foot.x0 + q.foot.x1) / 2, (q.foot.y0 + q.foot.y1) / 2) && (q.foot.x0 + q.foot.x1 > hangs.x0 + hangs.x1 || q.foot.y0 + q.foot.y1 > hangs.y0 + hangs.y1), later = [];
    for (const q of A.things) { let b = around(frame(q.ranges)); if (q.crop) { const [x0, y0, x1, y1] = q.crop; b = grid(max(b.x, x0), max(b.y, y0), min(b.x + b.w, x1), min(b.y + b.h, y1)); } const c = yield* L.shoot(q.ranges, rect(b), SU, { ...lit, cut: 1 }); if (!c) return null; const g = draw(c, b), said = k.out.signs.filter(s => mine(s, q)); g.globalCompositeOperation = 'source-atop'; for (const s of said) letter(g, s, S); const lay = () => each(b, g => g.drawImage(c, b.x, b.y, b.w, b.h)); if (ship && before(q)) later.push(lay); else if (said.length) lay(); keep(q, c, b); yield; }
    if (ship) {
      const D = HallLight.SUN, n = ship.side, at = V.to(R.ship.at[0] * TILE - D[0] / D[1] * R.ship.up * UNIT * 0.6, R.ship.at[1] * TILE - D[2] / D[1] * R.ship.up * UNIT * 0.6), [i, j] = [V.right[0], -V.up[0]], b = { x: ship.x, y: ship.y, w: n, h: n };
      each({ x: at.x - n * 0.7, w: n * 1.4 }, g => { g.save(); g.imageSmoothingQuality = 'high'; g.globalAlpha = 0.2; g.translate(at.x, at.y); g.transform(i, j, -i, j, 0, 0); for (let t = 0; t < 7; t++) { const o = 11 * (t > 0), x = o * cos(t * PI / 3), y = o * sin(t * PI / 3); g.drawImage(ship.dark, x - n / 2, y - n / 2, n, n); } g.restore(); }); yield;
      each(b, g => g.drawImage(ship.canvas, b.x, b.y, n, n)); yield; for (const lay of later) lay(); keep({ id: 'ship', foot: hangs }, ship.canvas, b);
    }
    const live = []; for (const i of all.filter(i => lights[i].live)) { const l = lights[i], p = V.px(l.p), r = min(l.r, 4) * UNIT * 0.92, b = grid(max(X0, p.x - r), p.y - r, min(X1, p.x + r), p.y + r, S / 3), c = yield* L.shoot(gaps, rect(b), SU / 3, { on: [i], lift: 0, ao: 0 }); if (!c) return null; if (ship) { const g = draw(c, b, S / 3); g.globalCompositeOperation = 'destination-out'; g.drawImage(ship.canvas, ship.x, ship.y, ship.side, ship.side); } live.push({ canvas: c, box: b, i, level: overKeep(l.live) }); }
    const spins = []; for (const s of wheels) { const at = V.px(s.p), b = around(k.frame(s.from, s.to)), c = yield* L.shoot([[s.from, s.to]], rect(b), SU, { ...lit, ao: 0 }); if (!c) return null; spins.push({ ...at, box: { ...b, x: b.x - at.x, y: b.y - at.y }, face: faceOf(s), canvas: c, speed: s.speed, teeth: s.teeth }); }
    yield; halo(light.halo); puff(light.mist); yield; dark(); const pictures = [...(far ? [far.canvas] : []), ...things.map(q => q.mask), ...[base, live, spins].flatMap(l => l.map(q => q.canvas))];
    return { id, plan: P, things: [], bytes: pictures.reduce((n, c) => n + c.width * c.height * 4, 0), verts: k.size(), shine: shiner({ P, lights, R, things: A.things }), ...player({ P, R, light, lights, moves: k.out, base, far, things, live, spins, S }) };
    } finally { L.close(); }   // one that is given up half way too
  }

  // The lamplight at a spot of the floor: the two strongest lamps and what is left of the rest.
  function shiner({ P, lights, things, R }) {
    const dayl = { d: R.sunFrom || HallLight.SUN, c: (LIGHTS[R.light] || {}).sun || HallLight.SUNC }, sunAt = R.sunAt || (() => 1), boxes = things.filter(q => q.box).map(q => q.box), amb = ambOf(R);
    const clear = (a, b) => { for (const q of boxes) { if (a[0] > q[0] && a[0] < q[3] && a[2] > q[2] - 0.05 && a[2] < q[5] + 0.05 && a[1] < q[4] + 0.5) continue; let t0 = 0.02, t1 = 0.94; for (let i = 0; i < 3 && t0 < t1; i++) { const d = b[i] - a[i], lo = (q[i] + 0.05 - a[i]) / (d || 1e-6), hi = (q[i + 3] - 0.05 - a[i]) / (d || 1e-6); t0 = max(t0, min(lo, hi)); t1 = min(t1, max(lo, hi)); } if (t0 < t1) return 0.25; } return 1; };
    return (x, y, t = 0) => {
      const up = P.rise(x / TILE, y / TILE), p = V.place(x, y, up), hit = [], sum = [0, 0, 0], out = max(-x, -y, x - P.w * TILE, y - P.h * TILE, 0) / TILE, dim = 1 - 0.85 * ss(0, 0.8, out); p[1] += 0.6;   // dim: in a doorway the dark swallows whoever goes in
      for (const l of lights) { const d = [l.p[0] - p[0], l.p[1] - p[1], l.p[2] - p[2]], r2 = d[0] ** 2 + d[1] ** 2 + d[2] ** 2, f = max(0, 1 - r2 / l.r ** 2); if (!f) continue; const v = f * f / (0.28 + r2) * l.k * clear(l.p, p) * (l.live ? lampLevel[l.live](t) : 1); if (v > 0.01) hit.push({ v, d: norm(d), c: l.c }); }
      hit.push({ ...dayl, v: sunOf(R) * sunAt(p) }); hit.sort((a, b) => b.v - a.v); for (const q of hit.slice(2)) for (let i = 0; i < 3; i++) sum[i] += q.c[i] * q.v * 0.5; const [key, two = { v: 0, d: [0, 1, 0], c: [0, 0, 0] }] = hit, dot = CharRig.clay.dot, view = d => [dot(d, V.right), dot(d, V.up), dot(d, V.eye)]; return { key: key.c.map(c => c * key.v * dim), dir: view(key.d), key2: two.c.map(c => c * two.v * dim), dir2: view(two.d), amb: amb.map((c, i) => (c * 1.1 + sum[i] * 0.6) * dim), grit: 1 };
    };
  }

  // ── on the screen ───────────────────────────────────────────────────────
  // Does a thing on this patch of floor stand between the viewer and whoever is at x, y? Told by the side of it they are on.
  const hides = (f, x, y) => max(x - f.x1, y - f.y1) < max(f.x0 - x, f.y0 - y);
  // Everything that happens while a hall is on the screen. Its things are in the picture already; over() lays those again over
  // someone who stands behind them, only where that one is, so the order among the things never matters.
  function player({ P, R, light, lights, moves: { steams, belts, flames }, base, far, things, live, spins, S }) {
    const px = V.px, { sight } = P, W = sight.x1 - sight.x0, H = sight.y1 - sight.y0 - 420, L0 = sight.x0, motes = range(R.motes === undefined ? 26 : R.motes, i => [rand(i, 11), rand(i, 12), rand(i, 13)]), paste = (g, q, x, y) => g.drawImage(q.canvas, x + q.box.x, y + q.box.y, q.box.w, q.box.h);
    const D = HallLight.SUN, fall = px([-D[0] / D[1], 0, -D[2] / D[1]]), l = hypot(D[0], D[2]), side = px([-D[2] / l, 0, D[0] / l]), s = side.x < 0 ? -1 : 1, up = V.up[1] * UNIT, M = [s * side.x / UNIT, s * side.y / UNIT, -fall.x / up, -fall.y / up], Q = 1.25, side0 = 118, foot0 = 96, slip = sheet(ceil(side0 * Q), ceil(side0 * Q)), ink = slip.getContext('2d');
    const stone = { x: 0, y: 0, w: 106, h: 128 }, veil = sheet(ceil(stone.w * S), ceil(stone.h * S)), cover = veil.getContext('2d');
    return {
      draw(g, x, y, k0, t = 0) {
        const m = g.getTransform(), x0 = -m.e / m.a - x, x1 = x0 + g.canvas.width / m.a; if (far) paste(g, far, x, y); for (const q of base) if (q.box.x < x1 && q.box.x + q.box.w > x0) paste(g, q, x, y);
        for (const q of belts) { const a = px(q.a), b = px(q.b), d = hypot(b.x - a.x, b.y - a.y), nx = -(b.y - a.y) / d, ny = (b.x - a.x) / d; for (const u of [-1, 1]) { const p = [x + a.x + nx * u * q.ra * UNIT, y + a.y + ny * u * q.ra * UNIT, x + b.x + nx * u * q.rb * UNIT, y + b.y + ny * u * q.rb * UNIT]; g.lineWidth = 5; g.strokeStyle = '#1b120d'; g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(p[2], p[3]); g.stroke(); g.lineWidth = 3.4; g.strokeStyle = '#3f2a1c'; g.setLineDash([9, 3]); g.lineDashOffset = -u * t * q.speed * q.ra * UNIT; g.stroke(); g.setLineDash([]); } }
        for (const q of spins) { const a = q.teeth ? round(t * q.speed * q.teeth * 3) / q.teeth / 3 * 0.35 + t * q.speed * 0.65 : t * q.speed; g.save(); g.translate(x + q.x, y + q.y); g.transform(...q.face[0], 0, 0); g.rotate(a); g.transform(...q.face[1], 0, 0); paste(g, q, 0, 0); g.restore(); }
        g.save(); g.globalCompositeOperation = 'lighter'; for (const q of live) { g.globalAlpha = clamp(q.level(t), 0, 1); paste(g, q, x, y); } g.restore();
        for (const f of flames) { const p = px(f.p); fire(g, x + p.x, y + p.y, f.r * UNIT, t + p.x); }
      },
      // Their own outline, laid on the floor away from the daylight, and the dark right under the feet.
      cast(g, X, Y, h, L, c) {
        ink.setTransform(Q, 0, 0, Q, 0, 0); ink.globalCompositeOperation = 'source-over'; ink.clearRect(0, 0, side0, side0); if (c.draw(ink, side0 / 2, foot0)) { ink.globalCompositeOperation = 'source-in'; ink.fillStyle = '#060302'; ink.fillRect(0, 0, side0, side0); g.save(); g.globalAlpha = 0.5; g.translate(X, Y); g.transform(...M, 0, 0); g.drawImage(slip, -side0 / 2, -foot0, side0, side0); g.restore(); }
        g.save(); g.globalAlpha = 0.85; g.drawImage(dark(), X - 21, Y - 10, 42, 21); g.restore();
      },
      over(g, x, y, fx, fy, own) {
        const p = P.see(fx, fy), b = stone; b.x = floor((p.x - 34) * S) / S; b.y = floor((p.y - 88) * S) / S; let any = false;
        for (const q of things) { const a = q.box; if (a.x > b.x + b.w || a.x + a.w < b.x || a.y > b.y + b.h || a.y + a.h < b.y || !hides(q.foot, fx, fy)) continue; if (!any) { any = true; cover.setTransform(1, 0, 0, 1, 0, 0); cover.globalCompositeOperation = 'source-over'; cover.clearRect(0, 0, veil.width, veil.height); cover.setTransform(S, 0, 0, S, -b.x * S, -b.y * S); } cover.globalAlpha = own && a.h > 60 && !q.low ? 0.42 : 1; cover.drawImage(q.mask, a.x, a.y, a.w, a.h); }
        if (!any) return; cover.globalAlpha = 1; cover.globalCompositeOperation = 'source-atop'; for (const q of base) if (q.box.x < b.x + b.w && q.box.x + q.box.w > b.x) paste(cover, q, 0, 0); g.drawImage(veil, x + b.x, y + b.y, veil.width / S, veil.height / S);
      },
      drawNight(g, x, y, k0, t = 0) {
        g.save(); g.globalCompositeOperation = 'lighter';
        lights.forEach((l, i) => { if (!l.halo) return; const p = px(l.p), r = (34 + 11 * l.r) * l.halo, v = l.live ? lampLevel[l.live](t) : 0.94 + 0.06 * sin(t * 3 + i * 2); g.globalAlpha = 0.62 * v; g.drawImage(halo(light.halo), x + p.x - r, y + p.y - r, r * 2, r * 2); }); g.restore();
        for (const s of steams) { const p = px(s.p), on = s.gust ? ss(0.55, 0.8, sin(t * s.gust + p.x) * 0.5 + 0.5) : 1; if (on < 0.02) continue; for (let i = 0; i < s.n; i++) { const f = (t * s.rate + i / s.n + rand(i, p.x)) % 1, r = (0.12 + f * s.size) * UNIT; g.globalAlpha = on * s.a * 2.2 * min(1, f * 6) * (1 - f) ** 1.3; g.drawImage(puff(light.mist), x + p.x + (s.drift * f + sin(t * 0.8 + i * 2 + f * 3) * 0.05) * UNIT - r, y + p.y - f * s.rise * V.up[1] * UNIT - r, r * 2, r * 2); } } g.globalAlpha = 1;
        // dust that drifts through the lamplight, smoke under the roof
        g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = light.mote; for (const [a, b, c] of motes) { const mx = (a * W + t * (4 + c * 7)) % W, my = (b * H + sin(t * 0.4 + a * 9) * 18 - t * 3 * c) % H; g.globalAlpha = 0.10 + 0.22 * (0.5 + 0.5 * sin(t * (0.6 + c) + b * 20)); g.fillRect(x + L0 + mx, y + (my + H) % H, 1 + c, 1 + c); } g.restore();
        for (let i = 0; i < 4; i++) { const r = 190 + 60 * rand(i, 21), mx = ((rand(i, 22) * W + t * (5 + 3 * i)) % (W + 2 * r)) - r; g.globalAlpha = R.haze === undefined ? 0.16 : R.haze; g.drawImage(puff(light.mist), x + L0 + mx - r, y + rand(i, 23) * H * 0.5 - r * 0.5, r * 2, r); } g.globalAlpha = 1;
      },
    };
  }
  function fire(g, x, y, r, t) { g.save(); g.globalCompositeOperation = 'lighter'; for (let i = 0; i < 5; i++) { const s = sin(t * (5 + i) + i * 2.1), h = r * (1.5 + 0.35 * s) * (1 - i * 0.14), w = r * (0.62 - i * 0.09), X = x + (i % 2 ? 1 : -1) * r * 0.26 * (i > 0) + s * r * 0.08; g.fillStyle = ['rgba(200,56,10,.55)', 'rgba(255,96,20,.5)', 'rgba(255,130,34,.5)', 'rgba(255,186,80,.5)', 'rgba(255,232,160,.6)'][i]; g.beginPath(); g.moveTo(X + s * r * 0.2, y - h); g.quadraticCurveTo(X + w * 1.3, y - h * 0.35, X + w * 0.7, y); g.quadraticCurveTo(X, y + r * 0.22, X - w * 0.7, y); g.quadraticCurveTo(X - w * 1.3, y - h * 0.35, X + s * r * 0.2, y - h); g.fill(); } g.restore(); }

  // ── at once, while the picture is being made ────────────────────────────
  // The hall in flat colours from its data alone: the floor by what it is made of, walls, blocks where things stand, and the doorways as
  // dark and as named as they will be. Takes a few ms.
  const PLAIN = { b: '#5b432e', v: '#553e2a', p: '#4b443e', e: '#463526', ...Object.fromEntries(FLATS.map(([c, , f]) => [c, f])) };
  function plain(id) {
    if (sketch && sketch.id === id) return sketch; const R = ROOMS[id], P = plan(id), { w, h, at, rise, sight, doors } = P, S = 1, c = sheet(ceil((sight.x1 - sight.x0) * S), ceil((sight.y1 - sight.y0) * S)), g = c.getContext('2d'), H = R.high; g.setTransform(S, 0, 0, S, -sight.x0 * S, -sight.y0 * S); g.fillStyle = R.shell ? P.fill : lightIn(R).far.bg; g.fillRect(sight.x0, sight.y0, sight.x1, sight.y1 - sight.y0);
    const poly = (list, fill) => { g.beginPath(); for (const [x, y, z] of list) { const p = V.to(x * TILE, y * TILE, z); g.lineTo(p.x, p.y); } g.closePath(); g.fillStyle = fill; g.fill(); }, block = (x0, y0, x1, y1, a, b, f) => { poly([[x0, y1, a], [x1, y1, a], [x1, y1, b], [x0, y1, b]], f[1]); poly([[x1, y0, a], [x1, y1, a], [x1, y1, b], [x1, y0, b]], f[2]); poly([[x0, y0, b], [x1, y0, b], [x1, y1, b], [x0, y1, b]], f[0]); };
    const name = (d, x, y, z) => { const p = V.to(x * TILE, y * TILE, z), m = d.out[0] ? -0.5 : 0.5; g.save(); g.translate(p.x, p.y); g.transform(0.8, m * 0.8, 0, 1, 0, 0); g.font = 'bold 15px Georgia, serif'; g.textAlign = 'center'; const l = g.measureText(d.sign).width + 14; g.fillStyle = '#6a4c32'; g.fillRect(-l / 2, -13, l, 19); g.fillStyle = '#f3dfae'; g.fillText(d.sign, 0, 2); g.restore(); };
    if (R.shell) R.sketch(poly, block); else {
    const wall = WALLS[R.wall], [low, high, post] = wall.flat || [wall.low === 'brick' ? '#50352b' : '#3f3029', wall.high === 'brick' ? '#452e26' : wall.high === 'plates' ? '#352b26' : '#2f2219', '#241a13'], cut = P.at(0, 0) === ' ';
    if (!cut) for (const [n, q] of [[w, (i, z) => [i, 0, z]], [h, (i, z) => [0, i, z]]]) { poly([q(0, 0), q(n, 0), q(n, H), q(0, H)], high); poly([q(0, 0), q(n, 0), q(n, 0.92), q(0, 0.92)], low); for (let i = 0; i <= n; i += 3) poly([q(i, 0), q(min(n, i + 0.35), 0), q(min(n, i + 0.35), H), q(i, H)], post); }
    for (const d of doors) if (!d.near) { const q = (i, z) => d.side === 'n' ? [d.at + i, 0, z] : [0, d.at + i, z]; poly([q(0.1, 0), q(1.9, 0), q(1.9, OPEN), q(0.1, OPEN)], '#a5813f'); poly([q(0.2, 0), q(1.8, 0), q(1.8, OPEN - 0.06), q(0.2, OPEN - 0.06)], '#050302'); name(d, ...q(1, OPEN + 0.35)); }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = at(x, y); if (c === ' ' || c === '#') continue; const z = c === '1' || c === 'F' ? STEP : 0, f = PLAIN[R.ground[y][x]]; if (z) block(x, y, x + 1, y + 1, 0, z, [f, '#3a2820', '#33231c']); else poly([[x, y, 0], [x + 1, y, 0], [x + 1, y + 1, 0], [x, y + 1, 0]], f); if (rand(x, y) > 0.5) poly([[x, y, z], [x + 1, y, z], [x + 1, y + 1, z], [x, y + 1, z]], 'rgba(10,6,4,' + 0.16 * rand(y, x) + ')'); }
    if (!cut) poly([[0, h, 0], [w, h, 0], [w, h, -0.5], [0, h, -0.5]], '#3d2a1f'); if (!cut) poly([[w, 0, 0], [w, h, 0], [w, h, -0.5], [w, 0, -0.5]], '#33231a'); }
    for (const b of P.boxes.map((b, i) => ({ ...b, i })).sort((a, b) => a.x1 + a.y1 - b.x1 - b.y1)) if (!b.open) { const [x0, y0, x1, y1] = [b.x0, b.y0, b.x1, b.y1].map(v => v / TILE), z = rise((x0 + x1) / 2, (y0 + y1) / 2), t = P.pieces[R.things[b.i][0]].tall || 0.6; block(x0 + 0.12, y0 + 0.12, x1 - 0.12, y1 - 0.12, z, z + t, R.tones || ['#5e4732', '#3b2b1f', '#2f2219']); }
    if (!R.shell) for (const d of doors) if (d.near) { const q = (i, o, z) => d.side === 'e' ? [w + o, d.at + i, z] : [d.at + i, h + o, z]; poly([q(-0.15, 0, 0), q(2.15, 0, 0), q(2.15, 1.9, 0), q(-0.15, 1.9, 0)], '#8a6a34'); poly([q(0, 0, 0), q(2, 0, 0), q(2, 1.75, 0), q(0, 1.75, 0)], '#050302'); for (const i of [-0.1, 1.95]) poly([q(i, 0.1, 0), q(i + 0.15, 0.1, 0), q(i + 0.15, 0.1, 1.8), q(i, 0.1, 1.8)], '#a5813f'); name(d, ...q(1, 0.1, 1.5)); }
    const box = { x: sight.x0, y: sight.y0, w: c.width / S, h: c.height / S }; return sketch = { id, draw: (g, x, y) => g.drawImage(c, x + box.x, y + box.y, box.w, box.h) };
  }

  // ── what room_rig.js asks for ───────────────────────────────────────────
  // A hall is kept with the scale, and with the ship if one hangs in it. keep(ids): lets go of all others.
  const cache = {}, running = {}, keyOf = (id, scale) => id + '@' + scale + '@' + (ROOMS[id].ship ? hull : ''); let hull = null, sketch = null;
  function prepareStep(id, scale, ms) {
    const key = keyOf(id, scale); for (const k in running) if (k !== key && k.startsWith(id + '@')) drop(k); if (cache[key]) return 0; const t0 = performance.now(), j = running[key] || (running[key] = compose(id, scale, hull)); do { const r = j.next(); if (r.done) { delete running[key]; if (!r.value) return 1; for (const k in cache) if (cache[k].id === id) delete cache[k]; cache[key] = r.value; if (sketch && sketch.id === id) sketch = null; return 0; } } while (performance.now() - t0 < ms); return 1;
  }
  const drop = k => { running[k].return(); delete running[k]; };
  const room = (id, scale) => cache[keyOf(id, scale)] || null, pictured = id => Object.values(cache).some(r => r.id === id);
  // A room given anew under its old name is another room: what was made of the old one goes.
  function add(id, r) { ROOMS[id] = r; if (!plans[id]) return; delete plans[id]; if (sketch && sketch.id === id) sketch = null; keep([...Object.values(cache).map(q => q.id), ...Object.keys(running).map(k => k.split('@')[0])].filter(q => q !== id)); }
  function keep(ids) { for (const k in cache) if (!ids.includes(cache[k].id)) delete cache[k]; for (const k in running) if (!ids.includes(k.split('@')[0])) drop(k); }
  function forget() { for (const o of [cache, running, shared]) for (const k in o) delete o[k]; sketch = null; }
  return { PIECES, BITS, ROOMS, WALLS, OUTSIDES, LIGHTS, hides, add, before, piece: list => Object.assign(PIECES, list), plan, plain, prepareStep, room, keep, forget, assemble, flies: id => { hull = id; }, bytes: () => Object.values(cache).reduce((n, r) => n + r.bytes, 0), UNIT, U };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = HallRig;
