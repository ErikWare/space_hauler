// hall_rig.js — big rooms you walk through: levels and stairs, tall walls, doors, things in front of the camera, lamplight.
// room_rig.js hands every room with a `map` to this file, so the rest of the game knows only RoomRig. The furniture is in
// hall_pieces.js, materials and light in hall_light.js. A hall is data:
//
//   name, high     its name; how tall the walls are, in units (a grown-up is 1)
//   zoom           how close the camera stands
//   view           how the floor lies, a name in hall_view.js; 'front' unless it says otherwise. See 'turned halls' below for the other
//   map            rows of tiles: '.' floor, '1' floor one level up, 'F' the front of that level, '=' stairs, '#' wall, ' ' nothing.
//                  A level is drawn one tile up the screen for its height, so walking, taps and sorting stay those of a flat floor:
//                  going up is going up the screen. A flight of stairs is two tiles long or more, 'F' row included.
//   floor, wall    material of level 0 and of level 1, and of the walls (WALLS)
//   door, start    column of the way out in the last row, or null; the tile you come in on
//   things         [piece, x, y, options] by the top left tile of its footprint; options.act: what it is used for, without one it only stands there
//   hung           [piece, x, row, options] on the wall that stands over that row
//   front          [piece, x, y, options] between the camera and the room: drawn over people, see-through when it hides the hero
//   lights, stains [x, y, height, options] as HallLight.kit().lamp; [x, y, size, kind] oil, scorch, ash
//   ship           [x, y, width px, heading]: the pilot's own ship, hanging there
//
// room(): what overworld.js draws. draw() everything still and what turns; things: what can stand in front of someone;
// drawNight() steam, glow and the front. shine(x, y) is the lamplight at a spot, for CharRig; cast() the shadows it throws.
const HallRig = (() => {
  'use strict';
  const { sin, cos, abs, min, max, hypot, PI, floor, ceil, round, exp } = Math;
  const { clamp, lerp, ss, norm } = CharRig.clay, { MAT, tint, kit, studio, rand, range } = HallLight, FRONT = HallView.front, [, CP] = FRONT.up, [, SP] = FRONT.eye;
  const TILE = BldgRig.TILE, UNIT = BldgRig.UNIT, U = TILE / UNIT, DZ = U / SP, LEVEL = U / CP, STEP = 0.42, ID = [0, 0, 0, 1];   // U: a tile in units; DZ: its depth; LEVEL: the height that looks one tile tall; STEP: the height of a level in a turned hall
  const PIECES = {}, ROOMS = {}, AMBIENT = [0.27, 0.225, 0.22];

  // ── tiles ───────────────────────────────────────────────────────────────
  const plans = {}, BUILT = { '.': 1, 1: 1, '=': 1 };
  function plan(id) {
    if (plans[id]) return plans[id];
    const R = ROOMS[id], h = R.map.length, w = max(...R.map.map(r => r.length)), at = (x, y) => (R.map[y] || '')[x] || ' ', grid = new Uint8Array(w * h), uses = [], V = HallView[R.view || 'front'], turned = V !== FRONT, boxes = []; let keeper = null, stand = null;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!BUILT[at(x, y)]) grid[x + y * w] = 1;
    const seat = i => { const [name, x0, y0, o = {}] = R.things[i], P = pieceOf(name, turned), [a, b] = P.size, q = o.turn ? (x, y) => [x0 + y, y0 + a - 1 - x] : (x, y) => [x0 + x, y0 + y]; return { P, o, x0, y0, a: o.turn ? b : a, b: o.turn ? a : b, q }; };
    R.things.forEach((t, i) => { const { P, o, x0, y0, a, b, q } = seat(i); boxes.push({ x0: x0 * TILE, y0: y0 * TILE, x1: (x0 + a) * TILE, y1: (y0 + b) * TILE, high: P.high || 1, turn: !!o.turn, open: P.open }); if (!P.open) for (let y = y0; y < y0 + b; y++) for (let x = floor(x0); x < ceil(x0 + a); x++) grid[x + y * w] = 1; if (P.keeper) { const [kx, ky] = q(...P.keeper); keeper = { x: kx, y: ky }; stand = { x: (keeper.x + 0.5) * TILE, y: (keeper.y + 0.8) * TILE }; grid[keeper.x + keeper.y * w] = 1; } });
    const solid = (x, y) => x === R.door && y === h ? false : x < 0 || y < 0 || x >= w || y >= h || !!grid[x + y * w];
    R.things.forEach(([name], i) => { const { P, o, q } = seat(i); if (o.act) for (const u of P.use || []) { const [X, y] = q(...u), x = floor(X); if (!solid(x, y)) uses.push({ x, y, act: o.act, name: P.name || name, thing: i, turn: !!o.turn }); } });
    // height of the floor at a spot, in units
    const rise = (tx, ty) => { const x = floor(tx), y = floor(ty), c = at(x, y); if (c === '1' || c === 'F') return top; if (c !== '=') return 0; let a = y, b = y; while (at(x, a - 1) === '=') a--; while (at(x, b + 1) === '=') b++; return top * clamp((b + 1 - ty) / (b + 1 - a), 0, 1); }, top = turned ? STEP : LEVEL, eyes = HallView.floor(V, (x, y) => rise(x / TILE, y / TILE), turned && R.map.some(r => r.includes('1')) ? top : 0);
    return plans[id] = { id, name: R.name, w, h, wall: R.high * CP * UNIT, zoom: R.zoom || 1.25, solid, uses, door: R.door === undefined ? null : { x: R.door, y: h }, start: R.start, keeper, stand, at, rise, pieces: PIECES, fill: '#0a0705', view: V, turned, boxes, ...eyes, ...(turned && { sight: sightOf(w, h, R.high) }) };
  }
  // What a piece is in this view: some take other tiles when a tile is as deep as it is wide.
  const pieceOf = (name, turned) => turned && PIECES[name].square ? { ...PIECES[name], ...PIECES[name].square } : PIECES[name];
  const deep = (row, y = 0) => row * DZ + y * CP / SP;                // depth of a point that is drawn on this row while y units up

  // ── floor, walls, stairs ────────────────────────────────────────────────
  const WALLS = {
    brick: { face: 'brick', post: 'timber', foot: 'iron', cap: 'char' },
    iron: { face: 'rust', post: 'iron', foot: 'black', cap: 'black' },
    timber: { face: 'timber', post: 'char', foot: 'char', cap: 'char' },
  };
  function shell(k, id) {
    const R = ROOMS[id], P = plan(id), { w, h, at } = P, H = R.high, W = WALLS[R.wall || 'brick'], isFloor = (x, y) => !!BUILT[at(x, y)] || at(x, y) === 'D', runs = (n, f, g) => { for (let i = 0; i < n; i++) if (f(i)) { let j = i; while (j + 1 < n && f(j + 1)) j++; g(i, j + 1); i = j; } };
    const mats = (R.floor || ['deck', 'plank']).map(n => MAT[n]);
    for (let y = 0; y < h; y++) for (const [c, up] of [['.', 0], ['1', LEVEL]]) runs(w, x => at(x, y) === c, (a, b) => { k.foot(up); k.flat([[a * U, up, deep(y + 1, up)], [b * U, up, deep(y + 1, up)], [b * U, up, deep(y, up)], [a * U, up, deep(y, up)]], [0, 1, 0], mats[up ? 1 : 0]); });
    k.foot(0);
    // the front of a level: masonry, a beam along its edge, struts
    for (let y = 0; y < h; y++) runs(w, x => at(x, y) === 'F', (a, b) => {
      const z = deep(y + 1), L = (b - a) * U, x = (a + b) / 2 * U; k.box(x, 0, z, L, LEVEL - 0.1, 0.3, MAT[W.face]); k.box(x, LEVEL - 0.13, z + 0.07, L + 0.02, 0.13, 0.3, MAT.timber, { b: 0.02 }); k.box(x, 0, z + 0.05, L, 0.09, 0.1, MAT[W.foot]);
      const n = max(1, round(L / 1.5)); for (let i = 0; i <= n; i++) k.box(clamp(a * U + i / n * L, a * U + 0.06, b * U - 0.06), 0, z + 0.06, 0.12, LEVEL - 0.1, 0.1, MAT.char, { b: 0.015 }); k.rivets([a * U + 0.1, LEVEL - 0.065, z + 0.08], [b * U - 0.1, LEVEL - 0.065, z + 0.08], round(L / 0.22), [0, 0, 1], 0.016);
    });
    // stairs
    const seen = {}; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (at(x, y) === '=' && !seen[x + ',' + y]) {
      let x1 = x, y1 = y; while (at(x1 + 1, y) === '=') x1++; while (at(x, y1 + 1) === '=') y1++; for (let b = y; b <= y1; b++) for (let a = x; a <= x1; a++) seen[a + ',' + b] = 1;
      const n = y1 - y + 1, N = 5, L = (x1 + 1 - x) * U, cx = (x + x1 + 1) / 2 * U, run = (n - 1) * DZ / N, zb = deep(y1 + 1); for (let j = 0; j < N; j++) { const top = (j + 1) / N * LEVEL; k.box(cx, 0, zb - j * run, L - 0.1, top - 0.045, zb - j * run - deep(y, LEVEL), MAT.black, { b: 0.004 }); k.box(cx, top - 0.05, zb - j * run + 0.03, L - 0.06, 0.05, run + 0.05, MAT.plank, { b: 0.012 }); }
      for (const s of [-1, 1]) { const X = cx + s * (L / 2 - 0.03); k.pipe([[X, 0, zb + 0.02], [X, 0.62, zb + 0.02], [X, LEVEL + 0.62, deep(y, LEVEL) + 0.05], [X, LEVEL, deep(y, LEVEL) + 0.05]], 0.026, MAT.old, { joint: 1 }); k.rod([X, LEVEL * 0.5, zb - 2.2 * run], [X, LEVEL * 0.5 + 0.6, zb - 2.2 * run], 0.02, MAT.black); }
    }
    // back walls: wherever floor has no floor behind it
    const open = (x, y) => isFloor(x, y) && !isFloor(x, y - 1) && at(x, y - 1) !== 'F'; for (let y = 0; y < h; y++) runs(w, x => open(x, y) && P.rise(x, y) === P.rise(floor(x), y), (a, b) => {
      const up = P.rise(a, y), z = deep(y, up), L = (b - a) * U, x = (a + b) / 2 * U, T = H - up; k.foot(up); k.box(x, up, z, L, T, 0.35, MAT[W.face], { b: 0.004 }); k.box(x, up, z + 0.06, L, 0.16, 0.08, MAT[W.foot]); k.box(x, H - 0.2, z + 0.12, L + 0.3, 0.24, 0.5, MAT[W.cap], { b: 0.03 }); k.box(x, up + T * 0.56, z + 0.045, L, 0.1, 0.06, MAT[W.post === 'timber' ? 'timber' : 'iron']);
      const n = max(1, round((b - a) / 2.6)); for (let i = 0; i <= n; i++) { const X = clamp(a * U + i / n * L, a * U + 0.09, b * U - 0.09); k.box(X, up, z + 0.12, 0.2, T - 0.1, 0.16, MAT[W.post], { b: 0.02 }); k.box(X, up + T * 0.56 - 0.05, z + 0.135, 0.24, 0.2, 0.03, MAT.black); k.rivets([X - 0.07, up + T * 0.56 + 0.05, z + 0.14], [X + 0.07, up + T * 0.56 + 0.05, z + 0.14], 2, [0, 0, 1], 0.02); }
    });
    k.foot(0);
    // side walls, seen from above and at their ends, with piers that stand into the room
    for (const s of [-1, 1]) for (let x = 0; x < w; x++) runs(h, y => (isFloor(x, y) || at(x, y) === 'F') && !isFloor(x + s, y) && at(x + s, y) !== 'F', (a, b) => {
      const X = (s > 0 ? x + 1 : x) * U + s * 0.17, up = P.rise(x, a), z0 = deep(a, up) - 0.35, z1 = deep(b, P.rise(x, b - 0.01)); k.box(X, 0, z1, 0.34, H, z1 - z0, MAT[W.face], { b: 0.02 }); k.box(X, H - 0.12, z1 + 0.05, 0.42, 0.2, z1 - z0, MAT[W.cap], { b: 0.03 });
      for (let i = 1; i < (b - a) / 3; i++) { const y = a + i * 3, l = P.rise(x, y); if (isFloor(x, y - 1) && isFloor(x, y)) k.box(X - s * 0.2, l, deep(y, l), 0.18, H - l, 0.2, MAT[W.post], { b: 0.02 }); }
    });
  }
  // What nobody sweeps up: nuts and washers, splinters, scraps of paper, rags, spilled coal, and plates laid over holes.
  function litter(k, id) {
    const R = ROOMS[id], { w, h, at, rise, view: V } = plan(id); for (let i = 0; i < (R.litter || 60); i++) { const x = rand(i, 31) * w, y = rand(i, 32) * h, c = at(floor(x), floor(y)); if (c !== '.' && c !== '1') continue; const up = rise(x, y) + (V === FRONT ? 0 : 0.014), a = rand(i, 33) * 6.3, s = 0.7 + rand(i, 34) * 0.8, [X, , Z] = V.place(x * TILE, y * TILE, up), q = CharRig.clay.qy(a);
      if (i % 13 === 0 && c === '.') { k.box(clamp(X, 0.5, w * U - 0.5), up, Z, 0.5 * s, 0.018, 0.42 * s, i % 2 ? MAT.rust : MAT.iron, { q: CharRig.clay.qy((a - 3) * 0.08) }); continue; }
      [() => k.ring([X, up + 0.012, Z], 0.026 * s, 0.01, MAT.steel, { q: CharRig.clay.qx(PI / 2), seg: 6, sides: 4 }), () => k.box(X, up, Z, 0.16 * s, 0.014, 0.022, MAT.plank, { q }), () => k.box(X, up, Z, 0.11 * s, 0.006, 0.08 * s, MAT.paper, { q, b: 0 }), () => k.ball(X, up + 0.02, Z, 0.032 * s, MAT.coal, { seg: 6 }), () => k.box(X, up, Z, 0.09 * s, 0.018, 0.018, MAT.rust, { q }), () => k.ball(X, up + 0.012, Z, [0.1 * s, 0.022, 0.07 * s], i % 2 ? MAT.rag : MAT.canvas, { seg: 9 })][i % 6](); }
  }
  // The near edge of the floor: a low broken wall over the feet of whoever stands there.
  function lips(k, id) {
    const R = ROOMS[id], { w, h, at } = plan(id), W = WALLS[R.wall || 'brick'], out = []; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const edge = q => BUILT[at(q, y)] && !BUILT[at(q, y + 1)] && at(q, y + 1) !== 'F' && !(q === R.door && y === h - 1); if (!edge(x)) continue; let e = x; while (edge(e + 1)) e++; const z = deep(y + 1) + 0.3, from = k.at(); for (let i = x; i <= e; i++) k.box((i + 0.5) * U, 0, z, U, 0.13 + rand(i, y) * 0.08, 0.3, MAT[W.face]); k.box((x + e + 1) / 2 * U, 0.12, z + 0.03, (e + 1 - x) * U + 0.05, 0.05, 0.1, MAT[W.cap]); out.push({ id: 'lip', from, to: k.at(), y: (y + 1) * TILE + 6 }); x = e; }
    return out;
  }

  // ── from data to parts ──────────────────────────────────────────────────
  function assemble(id) {
    const R = ROOMS[id], P = plan(id), k = kit(P.view), things = [], front = []; if (P.turned) return assembleTurned(id, k); shell(k, id); litter(k, id);
    for (const [name, x, row, o = {}] of R.hung || []) { const up = P.rise(x, row); k.foot(up); k.put([x * U, up, deep(row, up)], ID, () => PIECES[name].make(k, o, rand(x, row))); }
    const still = k.at(); for (const [name, x, y, o = {}] of R.things) {
      const D = PIECES[name], [a, b] = D.size, up = P.rise(x + 0.01, y + b - 0.01), from = k.at(); k.foot(up); k.put([(x + a / 2) * U, up, deep(y + b, up) - 0.1], ID, () => D.make && D.make(k, o, rand(x, y))); if (k.at() > from) things.push({ id: name, from, to: k.at(), y: (y + b) * TILE - 4, box: D.clear ? null : k.bounds(from, k.at()), flat: D.flat });
    }
    k.foot(0); things.push(...lips(k, id)); const solid = k.at();
    for (const [name, x, y, o = {}] of R.front || []) { const from = k.at(); k.foot(-9); k.put([x * U, 0, deep(y)], ID, () => PIECES[name].make(k, o, rand(x, y))); front.push({ from, to: k.at(), pin: [x * TILE, y * TILE], ...o }); }
    k.foot(0); for (const [x, y, up, o = {}] of R.lights || []) { const l = P.rise(x, y); k.lamp([x * U, up + l, deep(y, l)], o); }
    if (k.out.lamps.length > HallLight.MAXL) throw Error(id + ': more than ' + HallLight.MAXL + ' lamps');
    return { id, k, R, P, things, front, still, solid, lights: k.out.lamps, stains: (R.stains || []).map(([x, y, r, kind]) => [x * U, deep(y, P.rise(x, y)), r, { oil: 0, scorch: 1, ash: 2 }[kind]]), view: [-0.4, -P.h * U - 0.3, P.w * U + 0.8, P.h * U + R.high * CP + 0.7] };
  }

  // ── pictures ────────────────────────────────────────────────────────────
  const shared = {};                                                 // small soft pictures every hall uses
  function soft(name, w, h, paint) { if (shared[name]) return shared[name]; const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d'), w, h); return shared[name] = c; }
  const blob = (g, w, h, stops) => { const q = g.createRadialGradient(0, 0, 0, 0, 0, 1); for (const [t, c] of stops) q.addColorStop(t, c); g.setTransform(w / 2, 0, 0, h / 2, w / 2, h / 2); g.fillStyle = q; g.fillRect(-1, -1, 2, 2); };
  const halo = () => soft('halo', 128, 128, (g, w, h) => blob(g, w, h, [[0, 'rgba(255,214,150,.85)'], [0.12, 'rgba(255,176,92,.42)'], [0.35, 'rgba(255,140,56,.15)'], [1, 'rgba(255,110,30,0)']]));
  const puff = () => soft('puff', 96, 96, g => { for (let i = 0; i < 30; i++) { const a = i * 2.4, r = 27 * Math.sqrt(rand(i, 1)), x = 48 + cos(a) * r, y = 48 + sin(a) * r, s = 9 + rand(i, 2) * 12, q = g.createRadialGradient(x, y, 0, x, y, s); q.addColorStop(0, 'rgba(222,200,172,.1)'); q.addColorStop(1, 'rgba(226,208,184,0)'); g.fillStyle = q; g.fillRect(0, 0, 96, 96); } });
  const shade = () => soft('shade', 96, 64, (g, w, h) => blob(g, w, h, [[0, 'rgba(4,2,2,.8)'], [0.45, 'rgba(4,2,2,.55)'], [1, 'rgba(4,2,2,0)']]));
  const boxOf = q => ({ x: q[0] * UNIT, y: -(q[1] + q[3]) * UNIT, w: q[2] * UNIT, h: q[3] * UNIT });

  // Hand-painted letters, each a little crooked, worn off here and there.
  function letter(g, s, S, V) {
    const q = V.px(s.p), a = V.px(s.r), b = V.px(s.u), h = s.size * UNIT, c = document.createElement('canvas'), x = c.getContext('2d'), font = 'bold ' + round(h * S) + 'px "Copperplate", "Rockwell", "American Typewriter", Georgia, serif'; x.font = font; const wide = x.measureText(s.text).width * 1.12 + 8 * S; c.width = ceil(wide); c.height = ceil(h * S * 1.7); x.font = font; x.fillStyle = s.c; x.textBaseline = 'middle'; let at = 4 * S;
    [...s.text].forEach((ch, i) => { const w = x.measureText(ch).width; x.save(); x.translate(at + w / 2, c.height / 2 + (rand(i, 3) - 0.5) * h * S * 0.08); x.rotate((rand(i, 5) - 0.5) * 0.09); x.fillText(ch, -w / 2, 0); x.restore(); at += w * 1.1; });
    x.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 90; i++) { x.globalAlpha = 0.25 + 0.6 * rand(i, 9); x.beginPath(); x.ellipse(rand(i, 7) * c.width, rand(i, 8) * c.height, h * S * 0.09 * rand(i, 6), h * S * 0.05 * rand(i, 4), i, 0, 7); x.fill(); }
    g.save(); g.globalAlpha = s.a || 0.8; g.translate(q.x, q.y); g.transform(a.x / UNIT, a.y / UNIT, -b.x / UNIT, -b.y / UNIT, 0, 0); g.rotate(s.tilt || 0); g.drawImage(c, -c.width / S / 2, -c.height / S / 2, c.width / S, c.height / S); g.restore();
  }
  // The pilot's ship, drawn by its own rig and then dirtied and dimmed to sit in this light.
  function* parked([tx, ty, width, heading], hull, S) {
    if (!hull || !ShipRig.available()) return null; while (ShipRig.prepareStep([hull], 6, true)) yield; const r = ShipRig.create(hull, { width, auto: false, cold: true, pitch: 0.52, persp: 0.1 }), side = ceil(width * 1.25); r.heading = heading; r.close = true; if (!ShipRig.render([r], S)) return null;
    const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = round(side * S); g.scale(S, S); r.draw(g, side / 2, side / 2); g.globalCompositeOperation = 'source-atop';
    for (let i = 0; i < 420; i++) {                                   // soot in soft clouds, runs of rust and oil, scratches
      const x = side * rand(i, 1), y = side * (0.2 + 0.6 * rand(i, 2)); g.save(); g.translate(x, y); if (i % 3 === 0) { const a = side * (0.03 + 0.12 * rand(i, 3)); g.globalAlpha = 0.16 + 0.3 * rand(i, 4); g.rotate(rand(i, 6) * 3); g.drawImage(shade(), -a, -a * 0.6, a * 2, a * 1.2); } else if (i % 3 === 1) { g.globalAlpha = 0.12 + 0.3 * rand(i, 4); const h = 5 + 26 * rand(i, 3) ** 2, q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, i % 2 ? '#5a2c14' : '#120c09'); q.addColorStop(1, 'rgba(40,20,10,0)'); g.fillStyle = q; g.fillRect(0, 0, 1 + 2.4 * rand(i, 7), h); } else { g.globalAlpha = 0.2 + 0.3 * rand(i, 4); g.rotate(rand(i, 6) * 6); g.fillStyle = i % 2 ? '#0d0907' : '#b9a68c'; g.fillRect(0, 0, 3 + 9 * rand(i, 3) ** 2, 0.7); } g.restore();
    }
    g.globalAlpha = 1; g.globalCompositeOperation = 'multiply'; g.fillStyle = '#c9ad88'; g.fillRect(0, 0, side, side); g.globalCompositeOperation = 'saturation'; g.globalAlpha = 0.42; g.fillStyle = '#777'; g.fillRect(0, 0, side, side); g.globalAlpha = 1; g.globalCompositeOperation = 'multiply'; const q = g.createLinearGradient(side * 0.2, side * 0.2, side * 0.55, side * 0.8); q.addColorStop(0, '#fff0d2'); q.addColorStop(0.45, '#dcb488'); q.addColorStop(1, '#7a5c48'); g.fillStyle = q; g.fillRect(0, 0, side, side);
    const m = document.createElement('canvas'); m.width = m.height = c.width; const x = m.getContext('2d'); x.scale(S, S); r.draw(x, side / 2, side / 2); g.globalCompositeOperation = 'destination-in'; g.drawImage(m, 0, 0, side, side); return { canvas: c, side, x: tx * TILE - side / 2, y: ty * TILE - side / 2 };
  }

  const lampLevel = { flicker: t => { const a = sin(t * 2.1) + sin(t * 5.3 + 1) * 0.6; return a > 1.1 ? 0.12 + 0.5 * rand(floor(t * 17)) : 0.9 + 0.1 * sin(t * 23); }, fire: t => 0.78 + 0.13 * sin(t * 6.1) + 0.09 * sin(t * 14.7 + 1), pulse: t => 0.6 + 0.4 * sin(t * 1.4) };

  // A wheel's own plane on the picture, there and back: its picture is laid flat, turned and laid back.
  function faceOf(V, s) { const a = V.px(s.r), b = V.px(s.u), m = [a.x / UNIT, a.y / UNIT, -b.x / UNIT, -b.y / UNIT], d = m[0] * m[3] - m[1] * m[2]; return [m, [m[3] / d, -m[1] / d, -m[2] / d, m[0] / d]]; }

  function* compose(id, scale, hull) {
    const A = assemble(id); yield; if (A.P.turned) return yield* composeTurned(A, scale); const { k, P, R, lights, solid, view } = A, V = P.view, px = V.px, S = scale * P.zoom, SU = S * UNIT, L = studio(k.done(), solid, lights, A.stains, view); if (!L) return null;
    const steady = lights.map((l, i) => i).filter(i => !lights[i].live), all = lights.map((l, i) => i), amb = R.ambient || AMBIENT, mine = (s, q) => s.at > q.from && s.at <= q.to; yield* L.prepare();
    const wheels = k.out.spins, gaps = []; let a = 0; for (const s of wheels) { gaps.push([a, s.from]); a = s.to; } gaps.push([a, solid]);
    const base = yield* L.shoot(gaps, view, SU, { on: steady, amb }); if (!base) return L.close(), null;
    const frame = boxOf(view), g = base.getContext('2d'), world = (c, x, y) => { const q = c.getContext('2d'); q.setTransform(S, 0, 0, S, -x * S, -y * S); return q; };
    const shine = shiner(A), ship = R.ship ? yield* parked(R.ship, hull, S) : null; yield;
    const things = []; for (const q of A.things) { const rect = k.frame(q.from, q.to), c = yield* L.shoot([[q.from, q.to]], rect, SU, { on: steady, amb, cut: 1 }); if (!c) return L.close(), null; const b = boxOf(rect), x = world(c, b.x, b.y); for (const s of k.out.signs) if (mine(s, q)) letter(x, s, S, V); things.push({ id: q.id, y: q.y, canvas: c, box: b, flat: q.flat }); yield; }
    world(base, frame.x, frame.y); for (const s of k.out.signs) letter(g, s, S, V);
    if (ship) { const y = R.ship[1] * TILE + ship.side * 0.24, w = ship.side * 0.8; g.globalAlpha = 0.9; g.drawImage(shade(), ship.x + ship.side / 2 - w / 2, y - ship.side * 0.2, w, ship.side * 0.36); g.globalAlpha = 1; g.drawImage(ship.canvas, ship.x, ship.y, ship.side, ship.side); for (const q of things) if (q.y > y) g.drawImage(q.canvas, q.box.x, q.box.y, q.box.w, q.box.h); things.push({ id: 'ship', y, canvas: ship.canvas, box: { x: ship.x, y: ship.y, w: ship.side, h: ship.side } }); }
    // lamps that are never still: what each adds, as a picture of its own
    const live = []; for (const i of all.filter(i => lights[i].live)) { const l = lights[i], p = px(l.p), r = min(l.r, 4.2), rect = [max(view[0], l.p[0] - r), max(view[1], -p.y / UNIT - r * 0.95), 0, 0]; rect[2] = min(view[0] + view[2], l.p[0] + r) - rect[0]; rect[3] = min(view[1] + view[3], -p.y / UNIT + r * 0.95) - rect[1]; const c = yield* L.shoot(gaps, rect, SU / 2, { on: [i], lift: 0, ao: 0 }); if (!c) return L.close(), null; if (ship) { const b = boxOf(rect), q = c.getContext('2d'); q.setTransform(S / 2, 0, 0, S / 2, -b.x * S / 2, -b.y * S / 2); q.globalCompositeOperation = 'destination-out'; q.drawImage(ship.canvas, ship.x, ship.y, ship.side, ship.side); } live.push({ canvas: c, box: boxOf(rect), i, level: lampLevel[l.live] }); }
    const spins = []; for (const s of wheels) { const q = k.frame(s.from, s.to), r = max(q[2], q[3] / CP) / 2 + 0.03, f = [s.p[0] - r, s.p[1] * CP - s.p[2] * SP - r * CP, r * 2, r * 2 * CP], b = boxOf(f), at = px(s.p), c = yield* L.shoot([[s.from, s.to]], f, SU, { on: all, amb, ao: 0 }); if (!c) return L.close(), null; spins.push({ ...at, box: { ...b, x: b.x - at.x, y: b.y - at.y }, face: faceOf(V, s), canvas: c, speed: s.speed, teeth: s.teeth }); }
    const front = []; for (const q of A.front) { const rect = k.frame(q.from, q.to), c = yield* L.shoot([[q.from, q.to]], rect, SU, { on: steady, amb: amb.map(v => v * 0.5), ao: 0 }); if (!c) return L.close(), null; front.push({ canvas: c, box: boxOf(rect), sway: q.sway || 0, near: q.near || 0, veil: 1, pin: q.pin }); }
    L.close(); const pictures = [base, ...things.map(q => q.canvas), ...live.map(q => q.canvas), ...spins.map(q => q.canvas), ...front.map(q => q.canvas)];
    return { id, scale, hull, plan: P, views: [], lights, things: things.map(q => ({ y: q.y, draw: () => {}, ...q })), bytes: pictures.reduce((n, c) => n + c.width * c.height * 4, 0), verts: k.size(), ...player({ A, base, frame, things, live, spins, front, shine, S }) };
  }

  // ── turned halls ────────────────────────────────────────────────────────
  // One corner of a building seen from above: two whole walls behind, low edges in front, the floor a thick deck over the dark
  // of the station. Beside what is said at the top, such a hall has
  //   ground         rows as `map`: 'b' boards along x, 'v' along y, 'p' plates, 'e' trodden earth
  //   ways           [x, y, x, y, width] in tiles: where everybody walks, and what they leave there
  //   sun            how bright the light is that comes in from above, from one side for everything
  //   things' turn   1: its front looks along x, down to the right; else along y, down to the left. `square` in a piece: its tiles here
  //   hung           [piece, along, 'n' or 'w', options]: on the wall along x or the one along y
  // 'F' beside a '1' is the edge of a level: nobody walks there. Stairs are one tile long.
  const TURN = CharRig.clay.qy(PI / 2), BOARDS = [0x7a5a3c, 0x6a4c32, 0x5b4330, 0x84664a, 0x523c2b, 0x74583f].map(c => tint(MAT.plank, c)), DARKS = [0x4a3424, 0x3d2b1f, 0x553d2a, 0x33251b].map(c => tint(MAT.timber, c));
  const runs = (n, f, g) => { for (let i = 0; i < n; i++) { const v = f(i); if (!v) continue; let j = i; while (j + 1 < n && f(j + 1) === v) j++; g(i, j + 1, v); i = j; } };
  function sightOf(w, h, high) { const V = HallView.turned, r = V.to(w * TILE, 0).x, l = V.to(0, h * TILE).x, b = V.to(w * TILE, h * TILE).y; return { x0: l - 130, x1: r + 130, y0: -high * V.up[1] * UNIT - 120, y1: b + 300 }; }

  function deckOf(k, id) {
    const R = ROOMS[id], { w, h, at, rise } = plan(id), kind = (x, y) => BUILT[at(x, y)] || at(x, y) === 'F' ? at(x, y) === '=' ? '' : R.ground[y][x] : '', up = (x, y) => rise(x + 0.5, y + 0.5);
    const lay = (n, lane, along) => {                                // boards side by side, each its own length, colour and height
      for (let y = 0; y < n[1]; y++) runs(n[0], x => along(x, y), (a, b, v) => { const top = v - 1; k.foot(top); let z = y * U; for (let i = 0; i < 3; i++) { const wd = i === 2 ? (y + 1) * U - z : U * (0.27 + 0.13 * rand(y * 3 + i, lane)); let p = a * U; while (p < b * U - 0.01) { let e = p + 0.8 + 2.2 * rand(p * 7.1, y * 3 + i + lane); if (e > b * U - 0.45) e = b * U; const s = rand(p + i, y + lane), m = BOARDS[floor(s * 5.99)], H = 0.06, y0 = top - H - 0.012 * rand(p, y + i); if (s > 0.025) lane ? k.box(z + wd / 2, y0, e - 0.006, wd - 0.014, H, e - p - 0.012, m, { b: 0.009, grain: 2 }) : k.box((p + e) / 2, y0, z + wd - 0.007, e - p - 0.012, H, wd - 0.014, m, { b: 0.009, grain: 0 }); p = e; } z += wd; } });
    };
    lay([w, h], 0, (x, y) => kind(x, y) === 'b' ? 1 + up(x, y) : 0); lay([h, w], 1, (y, x) => kind(x, y) === 'v' ? 1 + up(x, y) : 0);
    for (let y = 0; y < h; y++) runs(w, x => BUILT[at(x, y)] || at(x, y) === 'F' ? 1 + (at(x, y) === '=' ? 0 : up(x, y)) : 0, (a, b, v) => { const t = v - 1 - 0.035; k.foot(t); k.flat([[a * U, t, (y + 1) * U], [b * U, t, (y + 1) * U], [b * U, t, y * U], [a * U, t, y * U]], [0, 1, 0], MAT.earth); });
    // plates of all sizes, each laid by hand
    const done = {}, isP = (x, y) => x < w && y < h && kind(x, y) === 'p' && !done[x + ',' + y]; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (isP(x, y)) {
      let a = 1 + floor(rand(x, y + 50) * 3), b = 1 + floor(rand(x + 9, y) * 2.4); const fits = () => { for (let j = 0; j < b; j++) for (let i = 0; i < a; i++) if (!isP(x + i, y + j)) return false; return true; }; while (!fits()) a > b ? a-- : b--; for (let j = 0; j < b; j++) for (let i = 0; i < a; i++) done[(x + i) + ',' + (y + j)] = 1;
      const s = rand(x * 3, y * 5), t = up(x, y) + 0.016 * rand(y, x), W = a * U - 0.016, D = b * U - 0.016, X = (x + a / 2) * U, Z = (y + b) * U - 0.008; k.foot(t); k.box(X, t - 0.06, Z, W, 0.06, D, s < 0.45 ? MAT.tread : s < 0.7 ? MAT.iron : s < 0.86 ? MAT.rust : MAT.black, { b: 0.014, grain: 0 });
      for (const e of [-1, 1]) { k.rivets([X - W / 2 + 0.06, t, Z - D / 2 + e * (D / 2 - 0.055)], [X + W / 2 - 0.06, t, Z - D / 2 + e * (D / 2 - 0.055)], a * 3, [0, 1, 0], 0.016); if (b > 1) k.rivets([X + e * (W / 2 - 0.055), t, Z - 0.28], [X + e * (W / 2 - 0.055), t, Z - D + 0.28], b * 2, [0, 1, 0], 0.016); }
    }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (kind(x, y) === 'e') { const t = up(x, y); k.foot(t); for (let i = 0; i < 3; i++) k.ball((x + rand(x + i, y)) * U, t - 0.035, (y + rand(y + i, x + 3)) * U, [0.34, 0.03 + 0.016 * rand(i, x), 0.3], MAT.earth, { seg: 14 }); for (let i = 0; i < 4; i++) k.ball((x + rand(x, y * 5 + i)) * U, t, (y + rand(y, x * 7 + i)) * U, 0.012 + 0.016 * rand(i, y), MAT.ash, { seg: 6 }); }
    // the edge of a level, and its stairs
    const low = (x, y) => (BUILT[at(x, y)] || at(x, y) === 'F') && (at(x, y) === '=' || !up(x, y)), high = (x, y) => (at(x, y) === '1' || at(x, y) === 'F'); k.foot(0);
    const face = (L, seed) => { k.box(0, 0, 0.0, L, STEP - 0.07, 0.1, MAT.brick); k.box(0, STEP - 0.1, 0.05, L + 0.05, 0.115, 0.2, MAT.timber, { b: 0.02 }); k.box(0, 0, 0.03, L, 0.06, 0.06, MAT.iron); for (let i = 0; i <= L / 1.1; i++) k.box(clamp((i - floor(L / 1.1) / 2) * 1.1, -L / 2 + 0.06, L / 2 - 0.06), 0, 0.035, 0.12, STEP - 0.09, 0.08, MAT.char, { b: 0.015 }); };
    for (let y = 0; y < h; y++) runs(w, x => high(x, y) && low(x, y + 1), (a, b) => k.put([(a + b) / 2 * U, 0, (y + 1) * U], ID, () => face((b - a) * U)));
    for (let x = 0; x < w; x++) runs(h, y => high(x, y) && low(x + 1, y), (a, b) => k.put([(x + 1) * U, 0, (a + b) / 2 * U], TURN, () => face((b - a) * U)));
    for (let y = 0; y < h; y++) runs(w, x => at(x, y) === '=', (a, b) => { const N = 3, L = (b - a) * U, d = U / N; for (let j = 0; j < N; j++) { const t = (j + 1) / N * STEP; k.box((a + b) / 2 * U, 0, (y + 1) * U - j * d, L - 0.03, t - 0.05, U - j * d, MAT.brick); k.box((a + b) / 2 * U, t - 0.05, (y + 1) * U - j * d + 0.035, L - 0.01, 0.05, d + 0.03, BOARDS[j], { b: 0.012 }); } });
  }

  // A stretch of wall L long and H high, from the floor at `up`; built round the middle of its foot, its face at z = 0.
  function wallOf(k, L, H, up, seed) {
    const dado = up + 0.92; k.foot(up); k.box(0, up, 0, L, 0.92, 0.42, MAT.brick, { b: 0.004 }); k.box(0, up, 0.05, L, 0.15, 0.09, MAT.iron); k.box(0, dado, 0.07, L, 0.1, 0.4, MAT.timber, { b: 0.02 }); k.box(0, dado, -0.12, L, H - dado, 0.3, MAT.char);
    for (let p = -L / 2, i = 0; p < L / 2 - 0.02; i++) { let e = p + 0.2 + 0.12 * rand(i, seed); if (e > L / 2 - 0.12) e = L / 2; const s = rand(i, seed + 3); k.box((p + e) / 2, dado + 0.1, -0.02 + 0.03 * s, e - p - 0.012, H - dado - 0.12, 0.12, DARKS[floor(s * 3.99)], { b: 0.01 }); p = e; }
    for (let i = 0; i < L * 1.4; i++) { const x = (rand(i, seed + 9) - 0.5) * (L - 0.7), y = dado + 0.3 + rand(i, seed + 8) * (H - dado - 0.9); if (i % 4 === 0) { k.box(x, y, 0.025, 0.4 + 0.3 * rand(i, 2), 0.26, 0.02, i % 8 ? MAT.rust : MAT.iron, { q: CharRig.clay.qz((rand(i, 6) - 0.5) * 0.1) }); k.rivets([x - 0.16, y + 0.2, 0.026], [x + 0.16, y + 0.2, 0.026], 3, [0, 0, 1], 0.016); } }
    const n = max(1, round(L / 2.3)); for (let i = 0; i <= n; i++) {
      const X = clamp((i / n - 0.5) * L, -L / 2 + 0.13, L / 2 - 0.13); k.box(X, up, 0.15, 0.26, H - up, 0.26, MAT.timber, { b: 0.025 }); k.box(X, up, 0.19, 0.34, 0.2, 0.3, MAT.black, { b: 0.02 }); k.box(X, dado - 0.03, 0.17, 0.3, 0.16, 0.06, MAT.black); k.rivets([X - 0.09, dado + 0.05, 0.172], [X + 0.09, dado + 0.05, 0.172], 2, [0, 0, 1], 0.022);
      k.box(X, H - 0.34, 1.05, 0.2, 0.22, 1.2, MAT.timber, { b: 0.025 }); k.box(X, H - 0.36, 1.07, 0.23, 0.26, 0.1, MAT.black, { b: 0.015 }); k.rod([X, H - 1.0, 0.12], [X, H - 0.3, 0.78], 0.06, MAT.timber);
    }
    k.box(0, H - 0.12, 0.1, L, 0.2, 0.62, MAT.char, { b: 0.03 }); k.rivets([-L / 2 + 0.2, H - 0.02, 0.1], [L / 2 - 0.2, H - 0.02, 0.1], round(L / 0.45), [0, 0, 1], 0.022);
  }
  function wallsOf(k, id) {
    const R = ROOMS[id], { w, h, rise } = plan(id), H = R.high;
    runs(w, x => 1 + rise(x + 0.5, 0.5), (a, b, v) => k.put([(a + b) / 2 * U, 0, 0], ID, () => wallOf(k, (b - a) * U, H, v - 1, a + 1))); runs(h, y => 1 + rise(0.5, y + 0.5), (a, b, v) => k.put([0, 0, (a + b) / 2 * U], TURN, () => wallOf(k, (b - a) * U, H, v - 1, a + 40)));
    k.foot(0); k.box(-0.2, 0, 0.0, 0.5, H + 0.12, 0.5, MAT.black, { b: 0.04 });
    // the deck's own thickness under the near edges: beam, joists, pipes, what it hangs on
    const under = (L, seed) => {
      k.foot(-2); k.box(0, -0.42, 0.2, L + 0.2, 0.4, 0.22, MAT.rust, { b: 0.03 }); k.box(0, -0.09, 0.24, L + 0.28, 0.11, 0.3, MAT.iron, { b: 0.025 }); k.box(0, -0.46, 0.24, L + 0.28, 0.08, 0.3, MAT.iron, { b: 0.02 }); k.rivets([-L / 2 + 0.1, -0.25, 0.2], [L / 2 - 0.1, -0.25, 0.2], round(L / 0.3), [0, 0, 1], 0.026);
      k.box(0, -0.85, -0.1, L, 0.4, 0.2, MAT.char); k.pipe([[-L / 2, -0.62, 0.08], [L * 0.2, -0.62, 0.08], [L * 0.2, -0.8, 0.08], [L / 2, -0.8, 0.08]], 0.06, MAT.copper, { joint: 1 }); k.pipe([[-L / 2, -0.82, 0.1], [L * 0.05, -0.82, 0.1], [L * 0.05, -1.3, 0.1]], 0.04, MAT.rust, { joint: 1 });
      const n = round(L / 1.9); for (let i = 0; i <= n; i++) { const X = clamp((i / n - 0.5) * L, -L / 2 + 0.15, L / 2 - 0.15); k.box(X, -0.95, 0.16, 0.2, 0.5, 0.24, MAT.timber, { b: 0.02 }); k.rod([X, -1.5, -0.1], [X, -0.5, 0.08], 0.05, MAT.black); }
    };
    k.put([w * U / 2, 0, h * U], ID, () => under(w * U, 1)); k.put([w * U, 0, h * U / 2], TURN, () => under(h * U, 2)); k.box(w * U + 0.16, -1.1, h * U + 0.16, 0.44, 1.2, 0.44, MAT.black, { b: 0.04 });
  }
  // The low edge towards the viewer, in short pieces: it stands before the feet of whoever comes close.
  function curbs(k, id, things) {
    const { w, h } = plan(id), piece = (L, s) => { k.box(0, 0, 0.17, L - 0.01, 0.1 + 0.05 * s, 0.15, s > 0.35 ? MAT.timber : MAT.brick, { b: 0.02 }); if (s > 0.72) { k.box(L * 0.3, 0, 0.2, 0.2, 0.46, 0.2, MAT.timber, { b: 0.02 }); k.box(L * 0.3, 0.4, 0.21, 0.22, 0.07, 0.22, MAT.rust); } if (s < 0.3) k.box(-L * 0.2, 0.08, 0.16, 0.3, 0.07, 0.14, MAT.brick, { q: CharRig.clay.qy(0.2) }); };
    for (const [n, put] of [[w, (m, f) => k.put([m * U, 0, h * U], ID, f)], [h, (m, f) => k.put([w * U, 0, m * U], TURN, f)]]) for (let i = 0; i < n; i += 2) { const e = min(n, i + 2), from = k.at(); put((i + e) / 2, () => piece((e - i) * U, rand(i, n + (put.length && n === w ? 0 : 5)))); things.push({ id: 'curb', ranges: [[from, k.at()]], low: 1 }); }
  }
  // The station round about: lower decks, pipes, gantries, windows with someone behind them. No lamp of the hall reaches it.
  function beyond(k, id) {
    const { w, h, sight, view: V } = plan(id), W = w * U, H = h * U, seen = (x, y, z, m) => { const p = V.px([x, y, z]); return p.x > sight.x0 - m && p.x < sight.x1 + m && p.y > sight.y0 - m && p.y < sight.y1 + m; }, S = 2.3, glows = []; k.foot(-99);
    k.flat([[-40, -9, 45], [45, -9, 45], [45, -9, -40], [-40, -9, -40]], [0, 1, 0], MAT.tread);
    for (let i = -16; i < 18; i++) for (let j = -16; j < 18; j++) {
      const s = rand(i, j + 60), x = i * S, z = j * S, out = max(-x - S, -z - S, x - W, z - H), behind = x < -1 || z < -1, top = behind && out > 0.4 ? -3 + 6.4 * rand(i, j) : -7.5 + 4.2 * rand(i, j) + min(1.2, max(0, out) * 0.25); if (!seen(x + S / 2, top, z + S / 2, 330) || (out < 0.4 && s > 0.6)) continue;
      const a = S * (0.72 + 0.26 * rand(i, 3)), b = S * (0.72 + 0.26 * rand(j, 4)), X = x + S / 2, Z = z + S / 2 + b / 2, m = [MAT.rust, MAT.iron, MAT.black, MAT.brick, DARKS[1]][floor(s * 4.99)]; k.box(X, -9, Z, a, top + 9, b, m, { b: 0.03 }); k.box(X, top - 0.05, Z + 0.06, a + 0.12, 0.14, b + 0.12, MAT.black, { b: 0.03 });
      for (let v = 0; v < 3; v++) for (let q = 0; q < 2; q++) { const on = rand(i * 5 + v, j * 3 + q), y = top - 0.9 - v * 1.15, M = on > 0.72 ? tint(MAT.dim, 0x8c360c) : on > 0.55 ? tint(MAT.dim, 0x3c1806) : MAT.hole; if (on < 0.25) continue; k.box(X + (q - 0.5) * a * 0.5, y, Z + 0.02, 0.42, 0.5, 0.04, M); k.box(X + (q - 0.5) * a * 0.5, y - 0.07, Z + 0.06, 0.54, 0.06, 0.1, MAT.iron); k.box(X + a / 2 + 0.02, y, Z - b * (0.25 + q * 0.5) + 0.2, 0.04, 0.5, 0.42, rand(on, v) > 0.6 ? M : MAT.hole); }
      if (s > 0.45) k.pipe([[X - a * 0.3, top, Z - b * 0.3], [X - a * 0.3, top + 0.7, Z - b * 0.3], [X - a * 0.3 + S, top + 0.7, Z - b * 0.3], [X - a * 0.3 + S, top - 1.5, Z - b * 0.3]], 0.09, s > 0.7 ? MAT.copper : MAT.rust, { joint: 1 }); if (s < 0.3) k.can(X, top, Z - b / 2, 0.32, 0.6, MAT.old);
    }
    for (const [x, y, z, L, t] of [[W * 0.5, -3.2, H + 2.4, 26, 0], [W + 2.6, -2.8, H * 0.5, 26, 1], [W * 0.5, 1.5, -3.4, 26, 0], [-3.2, 1.2, H * 0.5, 26, 1]]) k.put([x, y, z], t ? TURN : ID, () => { k.box(0, -0.08, 0.4, L, 0.08, 0.8, MAT.grate); for (const e of [0.4, -0.38]) { k.pipe([[-L / 2, 0.55, e], [L / 2, 0.55, e]], 0.03, MAT.old); k.box(0, -0.25, e + 0.02, L, 0.2, 0.06, MAT.rust); for (let i = -L / 2; i < L / 2; i += 1.1) k.rod([i, 0, e], [i, 0.55, e], 0.022, MAT.black); } for (let i = -L / 2 + 1; i < L / 2; i += 4.4) { k.rod([i, 0, -0.4], [i, 1.15, -0.4], 0.03, MAT.black); k.ball(i, 1.2, -0.4, 0.05, MAT.lamp); glows.push(k.spot([i, 1.2, -0.4])); } });
    return glows;
  }

  function assembleTurned(id, k) {
    const R = ROOMS[id], P = plan(id), { view: V, w, h } = P, things = []; deckOf(k, id); wallsOf(k, id); litter(k, id);
    for (const [name, along, wall, o = {}] of R.hung || []) { const n = wall === 'n', up = n ? P.rise(along, 0.5) : P.rise(0.5, along); k.foot(up); k.put(n ? [along * U, up, 0] : [0, up, along * U], n ? ID : TURN, () => PIECES[name].make(k, o, rand(along, n ? 1 : 2))); }
    const still = k.at(); R.things.forEach(([name, x, y, o = {}], i) => {
      const D = pieceOf(name, true), b = P.boxes[i], up = P.rise((b.x0 + b.x1) / 2 / TILE, (b.y0 + b.y1) / 2 / TILE), from = k.at(), first = k.out.parts.length; k.foot(up); k.put(o.turn ? [b.x1 / UNIT - 0.1, up, (b.y0 + b.y1) / 2 / UNIT] : [(b.x0 + b.x1) / 2 / UNIT, up, b.y1 / UNIT - 0.1], o.turn ? TURN : ID, () => D.make && D.make(k, { ...D.o, ...o }, rand(x, y))); if (D.flat || k.at() === from) return;
      const parts = {}, marks = [{ name: 'all', at: from }, ...k.out.parts.slice(first), { at: k.at() }]; for (let j = 0; j + 1 < marks.length; j++) if (marks[j + 1].at > marks[j].at) (parts[marks[j].name] = parts[marks[j].name] || []).push([marks[j].at, marks[j + 1].at]);
      for (const n in parts) things.push({ id: name, ranges: parts[n], up, box: D.clear ? null : k.bounds(from, k.at()) });
    });
    k.foot(0); curbs(k, id, things); const solid = k.at(), glows = beyond(k, id); k.foot(0); for (const [x, y, up, o = {}] of R.lights || []) k.lamp(V.place(x * TILE, y * TILE, up + P.rise(x, y)), o); if (k.out.lamps.length > HallLight.MAXL) throw Error(id + ': more than ' + HallLight.MAXL + ' lamps');
    for (const q of things) { const f = k.footing(q.ranges, (q.up || 0) + 1); q.foot = { x0: f[0] * UNIT, y0: f[1] * UNIT, x1: f[2] * UNIT, y1: f[3] * UNIT }; }
    const a = V.to(w * TILE, 0).x / UNIT, b = V.to(0, h * TILE).x / UNIT, down = V.to(w * TILE, h * TILE).y / UNIT; return {
      id, k, R, P, things, front: [], still, solid, glows, lights: k.out.lamps, stains: (R.stains || []).map(([x, y, r, kind]) => [x * U, y * U, r, { oil: 0, scorch: 1, ash: 2 }[kind]]), view: [b - 0.8, -down - 1.5, a - b + 1.6, down + 1.5 + R.high * V.up[1] + 0.5],
      ground: { plot: [0, 0, w * U, h * U], casters: [[still, solid]], ways: (R.ways || []).map(q => q.map(v => v * U)) },
    };
  }

  function* composeTurned(A, scale) {
    const { k, P, R, lights, solid, view, still } = A, { view: V, sight, w, h } = P, S = scale * P.zoom, SU = S * UNIT, L = studio(k.done(), solid, lights, A.stains, view, V, A.ground); if (!L) return null; const all = lights.map((l, i) => i), KEEP = 0.7, lit = { on: all, keep: KEEP, amb: R.ambient || AMBIENT, sun: R.sun }; yield* L.prepare();   // KEEP: what a restless lamp never goes below; only the rest is a layer of its own
    // boxes on whole pixels of the screen, so that what is laid over the room again falls on itself
    const grid = (x0, y0, x1, y1, s = S) => { x0 = floor(x0 * s) / s; y0 = floor(y0 * s) / s; return { x: x0, y: y0, w: ceil((x1 - x0) * s) / s, h: ceil((y1 - y0) * s) / s }; }, rect = b => [b.x / UNIT, -(b.y + b.h) / UNIT, b.w / UNIT, b.h / UNIT], around = (q, s) => { const b = boxOf(q); return grid(b.x, b.y, b.x + b.w, b.y + b.h, s); };
    const draw = (c, b, s = S) => { const g = c.getContext('2d'); g.setTransform(s, 0, 0, s, -b.x * s, -b.y * s); return g; }, frame = q => { const f = q.map(([a, b]) => k.frame(a, b)), x = min(...f.map(r => r[0])), y = min(...f.map(r => r[1])); return [x, y, max(...f.map(r => r[0] + r[2])) - x, max(...f.map(r => r[1] + r[3])) - y]; };
    const wheels = k.out.spins, gaps = []; let a = 0; for (const s of wheels) { gaps.push([a, s.from]); a = s.to; } gaps.push([a, solid]);
    // the station outside, small and soft: it lies far below and gets darker with every yard
    const fs = S * 0.45, fb = grid(sight.x0, sight.y0, sight.x1, sight.y1, fs), rough = yield* L.shoot([[solid, k.at()]], rect(fb), fs * UNIT, { on: [], amb: [0.34, 0.27, 0.24], ao: 0, sun: 0.5 }); if (!rough) return L.close(), null; const far = document.createElement('canvas'); far.width = rough.width; far.height = rough.height; const f = draw(far, fb, fs); f.fillStyle = '#0d0907'; f.fillRect(fb.x, fb.y, fb.w, fb.h); f.drawImage(rough, fb.x, fb.y, fb.w, fb.h); f.globalCompositeOperation = 'lighter'; f.globalAlpha = 0.4; for (const q of A.glows) { const p = V.px(q); f.drawImage(halo(), p.x - 45, p.y - 45, 90, 90); } f.globalCompositeOperation = 'source-over'; f.globalAlpha = 1;
    { const m = V.to(w * TILE / 2, h * TILE / 2), q = f.createRadialGradient(0, 0, 0.42, 0, 0, 1); q.addColorStop(0, 'rgba(10,7,5,0)'); q.addColorStop(1, 'rgba(10,7,5,.9)'); f.save(); f.transform(fb.w * 0.72, 0, 0, fb.h * 0.62, m.x, m.y); f.fillStyle = q; f.fillRect(-2, -2, 4, 4); f.restore(); } yield;
    // the room, in upright strips that end where it ends
    const base = [], X0 = view[0] * UNIT, X1 = (view[0] + view[2]) * UNIT, wide = 160; for (let x = X0; x < X1; x += wide) {
      const e = min(X1, x + wide), k0 = V.right[0], ends = [x, e].map(X => { const d = X / k0, t = max(d, -d, 0), b = min(2 * w * TILE - d, 2 * h * TILE + d, (w + h) * TILE); return [t, b].map(v => v * -V.up[0]); }), y0 = x < 0 && e > 0 ? 0 : min(ends[0][0], ends[1][0]), y1 = max(ends[0][1], ends[1][1], x < V.to(w * TILE, h * TILE).x && e > V.to(w * TILE, h * TILE).x ? V.to(w * TILE, h * TILE).y : -1e9);
      const b = grid(x, y0 - (R.high + 0.35) * V.up[1] * UNIT - 14, e, max(y1, y0) + 100), c = yield* L.shoot(gaps, rect(b), SU, lit); if (!c) return L.close(), null; base.push({ canvas: c, box: b });
    }
    const things = [], mine = (s, q) => q.ranges.some(([a, b]) => s.at > a && s.at <= b); for (const q of A.things) { const b = around(frame(q.ranges)), c = yield* L.shoot(q.ranges, rect(b), SU, { ...lit, cut: 1 }); if (!c) return L.close(), null; const g = draw(c, b); g.globalCompositeOperation = 'source-atop'; for (const s of k.out.signs) if (mine(s, q)) letter(g, s, S, V); things.push({ id: q.id, canvas: c, box: b, foot: q.foot, low: q.low }); yield; }
    for (const { canvas, box } of base) { const g = draw(canvas, box); for (const s of k.out.signs) if (s.at <= still || !A.things.some(q => mine(s, q))) letter(g, s, S, V); g.globalAlpha = 1; for (const q of things) if (q.box.x < box.x + box.w && q.box.x + q.box.w > box.x) g.drawImage(q.canvas, q.box.x, q.box.y, q.box.w, q.box.h); }
    const live = []; for (const i of all.filter(i => lights[i].live)) { const l = lights[i], p = V.px(l.p), r = min(l.r, 4) * UNIT * 0.92, b = grid(max(X0, p.x - r), p.y - r, min(X1, p.x + r), p.y + r, S / 2), c = yield* L.shoot(gaps, rect(b), SU / 2, { on: [i], lift: 0, ao: 0 }); if (!c) return L.close(), null; live.push({ canvas: c, box: b, i, level: t => lampLevel[l.live](t) - KEEP }); }
    const spins = []; for (const s of wheels) { const at = V.px(s.p), b = around(k.frame(s.from, s.to)), c = yield* L.shoot([[s.from, s.to]], rect(b), SU, { ...lit, ao: 0 }); if (!c) return L.close(), null; spins.push({ ...at, box: { ...b, x: b.x - at.x, y: b.y - at.y }, face: faceOf(V, s), canvas: c, speed: s.speed, teeth: s.teeth }); }
    L.close(); const pictures = [far, ...[base, things, live, spins].flatMap(l => l.map(q => q.canvas))], play = player({ A, things: [], live, spins, front: [], shine: shiner({ P, lights, R, things: A.things }), S });
    return { id: A.id, scale, plan: P, views: [], lights, things: [], bytes: pictures.reduce((n, c) => n + c.width * c.height * 4, 0), verts: k.size(), ...play, ...onDeck({ P, R, base, far: { canvas: far, box: fb }, things, moving: play.moving, S }) };
  }

  // A turned hall on the screen. Its things are in the picture already; over() lays those again over someone who stands behind
  // them, only where that one is, so the order among the things never matters.
  // Does a thing on this patch of floor stand between the viewer and whoever is at x, y? Told by the side of it they are on.
  const hides = (f, x, y) => max(x - f.x1, y - f.y1) < max(f.x0 - x, f.y0 - y);
  function onDeck({ P, R, base, far, things, moving, S }) {
    const V = P.view, lay = (g, q, x, y) => g.drawImage(q.canvas, x + q.box.x, y + q.box.y, q.box.w, q.box.h), D = HallLight.SUN, fall = V.px([-D[0] / D[1], 0, -D[2] / D[1]]), l = hypot(D[0], D[2]), side = V.px([-D[2] / l, 0, D[0] / l]), s = side.x < 0 ? -1 : 1, up = V.up[1] * UNIT;
    const M = [s * side.x / UNIT, s * side.y / UNIT, -fall.x / up, -fall.y / up], slip = document.createElement('canvas'), ink = slip.getContext('2d'), Q = 1.25, side0 = 118, foot0 = 96; slip.width = slip.height = side0 * Q;
    return {
      draw(g, x, y, k0, t = 0, who = []) { const m = g.getTransform(), x0 = -m.e / m.a - x, x1 = x0 + g.canvas.width / m.a; lay(g, far, x, y); for (const q of base) if (q.box.x < x1 && q.box.x + q.box.w > x0) lay(g, q, x, y); moving(g, x, y, t); },
      // Their own outline, laid on the floor away from the daylight, and the dark right under the feet.
      cast(g, X, Y, h, L, c) {
        ink.setTransform(Q, 0, 0, Q, 0, 0); ink.globalCompositeOperation = 'source-over'; ink.clearRect(0, 0, side0, side0); if (c.draw(ink, side0 / 2, foot0)) { ink.globalCompositeOperation = 'source-in'; ink.fillStyle = '#060302'; ink.fillRect(0, 0, side0, side0); g.save(); g.globalAlpha = 0.5; g.translate(X, Y); g.transform(...M, 0, 0); g.drawImage(slip, -side0 / 2, -foot0, side0, side0); g.restore(); }
        const b = shade(); g.save(); g.globalAlpha = 0.85; g.drawImage(b, X - 21, Y - 10, 42, 21); g.restore();
      },
      over(g, x, y, fx, fy, own) {
        const p = P.see(fx, fy), x0 = p.x - 34, x1 = p.x + 72, y0 = p.y - 88, y1 = p.y + 40; for (const q of things) {
          const b = q.box, f = q.foot; if (b.x > x1 || b.x + b.w < x0 || b.y > y1 || b.y + b.h < y0 || !hides(f, fx, fy)) continue;
          const u = floor(max(0, x0 - b.x) * S), v = floor(max(0, y0 - b.y) * S), W = min(q.canvas.width - u, ceil((x1 - x0) * S)), H = min(q.canvas.height - v, ceil((y1 - y0) * S)); if (W < 1 || H < 1) continue; if (own && b.h > 60 && !q.low) g.globalAlpha = 0.42; g.drawImage(q.canvas, u, v, W, H, x + b.x + u / S, y + b.y + v / S, W / S, H / S); g.globalAlpha = 1;
        }
      },
    };
  }

  // The lamplight at a spot of the floor: the two strongest lamps and what is left of the rest.
  function shiner({ P, lights, things, R }) {
    const V = P.view, dayl = P.turned && { v: R.sun, d: HallLight.SUN, c: HallLight.SUNC, h: 9, flat: [HallLight.SUN[0], HallLight.SUN[2]] }, boxes = things.filter(q => q.box && !q.flat).map(q => q.box), amb = R.ambient || AMBIENT;
    const clear = (a, b) => { for (const q of boxes) { if (a[0] > q[0] && a[0] < q[3] && a[2] > q[2] - 0.05 && a[2] < q[5] + 0.05 && a[1] < q[4] + 0.5) continue; let t0 = 0.02, t1 = 0.94; for (let i = 0; i < 3 && t0 < t1; i++) { const d = b[i] - a[i], lo = (q[i] + 0.05 - a[i]) / (d || 1e-6), hi = (q[i + 3] - 0.05 - a[i]) / (d || 1e-6); t0 = max(t0, min(lo, hi)); t1 = min(t1, max(lo, hi)); } if (t0 < t1) return 0.25; } return 1; };
    return (x, y, t = 0) => {
      const up = P.rise(x / TILE, y / TILE), p = V.place(x, y, up), hit = [], sum = [0, 0, 0]; p[1] += 0.6;
      for (const l of lights) { const d = [l.p[0] - p[0], l.p[1] - p[1], l.p[2] - p[2]], r2 = d[0] ** 2 + d[1] ** 2 + d[2] ** 2 * V.SQ, f = max(0, 1 - r2 / l.r ** 2); if (!f) continue; const v = f * f / (0.28 + r2) * l.k * clear(l.p, p) * (l.live ? lampLevel[l.live](t) : 1); if (v > 0.01) hit.push({ v, d: norm(d), c: l.c, h: l.p[1] - up, flat: [d[0], d[2]] }); }
      if (dayl) hit.push(dayl); hit.sort((a, b) => b.v - a.v); for (const q of hit.slice(2)) for (let i = 0; i < 3; i++) sum[i] += q.c[i] * q.v * 0.5; const [a, b] = hit, none = { v: 0, d: [0, 1, 0], c: [0, 0, 0] };
      const dot = CharRig.clay.dot, view = d => [dot(d, V.right), dot(d, V.up), dot(d, V.eye)], key = a || none, two = b || none; return { key: key.c.map(c => c * key.v), dir: view(key.d), key2: two.c.map(c => c * two.v), dir2: view(two.d), amb: amb.map((c, i) => c * 1.1 + sum[i] * 0.6), grit: 1, casts: hit.slice(0, 2) };
    };
  }

  // Everything that happens while a room is on the screen.
  function player({ A, base, frame, things, live, spins, front, shine, S }) {
    const { k, R, lights } = A, px = A.P.view.px, { steams, belts, flames } = k.out, motes = range(R.motes === undefined ? 26 : R.motes, i => [rand(i, 11), rand(i, 12), rand(i, 13)]), sight = A.P.sight, W = sight ? sight.x1 - sight.x0 : A.P.w * TILE, H = sight ? sight.y1 - sight.y0 - 420 : A.P.h * TILE, L0 = sight ? sight.x0 : 0, T0 = sight ? 0 : -A.P.wall * 0.55;
    const paste = (g, c, b, x, y) => g.drawImage(c, x + b.x, y + b.y, b.w, b.h);
    const covers = (q, e, x, y) => q.y > e.y - y && q.box.x < e.x - x + 16 && q.box.x + q.box.w > e.x - x - 16 && q.box.y < e.y - y - 2 && q.box.y + q.box.h > e.y - y - 66;
    return {
      shine, near: null,
      draw(g, x, y, k0, t = 0, who = []) {
        // only the part that shows; the rest of the picture is far larger than the screen
        const m = g.getTransform(), s = S, vx = -m.e / m.a - x - frame.x, vy = -m.f / m.d - y - frame.y, vw = g.canvas.width / m.a, vh = g.canvas.height / m.d, sx = clamp(floor(vx * s), 0, base.width - 1), sy = clamp(floor(vy * s), 0, base.height - 1), sw = min(base.width - sx, ceil(vw * s) + 2), sh = min(base.height - sy, ceil(vh * s) + 2); if (sw > 0 && sh > 0) g.drawImage(base, sx, sy, sw, sh, x + frame.x + sx / s, y + frame.y + sy / s, sw / s, sh / s);
        this.moving(g, x, y, t);
        const hero = who[0]; for (const q of this.things) { const e = !q.flat && who.filter(e => covers(q, e, x, y)); q.draw = e && e.length ? (g, x, y) => { const a = g.globalAlpha; if (e.includes(hero) && q.box.h > 70) g.globalAlpha = a * 0.45; paste(g, q.canvas, q.box, x, y); g.globalAlpha = a; } : () => {}; } this.hero = hero;
      },
      moving(g, x, y, t) {
        for (const q of belts) { const a = px(q.a), b = px(q.b), d = hypot(b.x - a.x, b.y - a.y), nx = -(b.y - a.y) / d, ny = (b.x - a.x) / d; for (const u of [-1, 1]) { const p = [x + a.x + nx * u * q.ra * UNIT, y + a.y + ny * u * q.ra * UNIT, x + b.x + nx * u * q.rb * UNIT, y + b.y + ny * u * q.rb * UNIT]; g.lineWidth = 5; g.strokeStyle = '#1b120d'; g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(p[2], p[3]); g.stroke(); g.lineWidth = 3.4; g.strokeStyle = '#3f2a1c'; g.setLineDash([9, 3]); g.lineDashOffset = -u * t * q.speed * q.ra * UNIT; g.stroke(); g.setLineDash([]); } }
        for (const q of spins) { const a = q.teeth ? round(t * q.speed * q.teeth * 3) / q.teeth / 3 * 0.35 + t * q.speed * 0.65 : t * q.speed; g.save(); g.translate(x + q.x, y + q.y); g.transform(...q.face[0], 0, 0); g.rotate(a); g.transform(...q.face[1], 0, 0); paste(g, q.canvas, q.box, 0, 0); g.restore(); }
        g.save(); g.globalCompositeOperation = 'lighter'; for (const q of live) { g.globalAlpha = clamp(q.level(t), 0, 1); paste(g, q.canvas, q.box, x, y); } g.restore();
        for (const f of flames) { const p = px(f.p); fire(g, x + p.x, y + p.y, f.r * UNIT, t + p.x); }
      },
      // Shadows of someone h px tall: away from the two lamps that light them most, and one right under the feet.
      cast(g, X, Y, h, L) {
        const c = shade(); g.save(); for (const q of L.casts) { const [dx, dz] = q.flat, d = hypot(dx, dz * SP) || 1, reach = clamp(hypot(dx, dz) / max(0.3, q.h - 0.4), 0.25, 1.5) * h * 0.75, a = Math.atan2(-dz * SP, -dx); g.save(); g.globalAlpha = clamp(q.v * 0.6, 0.1, 0.62); g.translate(X, Y - 3); g.rotate(a); g.drawImage(c, -10, -9, reach + 14, 18); g.restore(); } g.globalAlpha = 0.75; g.drawImage(c, X - 19, Y - 10, 38, 14); g.restore();
      },
      drawNight(g, x, y, k0, t = 0) {
        const hero = this.hero; g.save(); g.globalCompositeOperation = 'lighter';
        lights.forEach((l, i) => { if (!l.halo) return; const p = px(l.p), r = (34 + 11 * l.r) * l.halo, v = l.live ? lampLevel[l.live](t) : 0.94 + 0.06 * sin(t * 3 + i * 2); g.globalAlpha = 0.62 * v; g.drawImage(halo(), x + p.x - r, y + p.y - r, r * 2, r * 2); }); g.restore();
        for (const s of steams) { const p = px(s.p), on = s.gust ? ss(0.55, 0.8, sin(t * s.gust + p.x) * 0.5 + 0.5) : 1; if (on < 0.02) continue; for (let i = 0; i < s.n; i++) { const f = (t * s.rate + i / s.n + rand(i, p.x)) % 1, r = (0.12 + f * s.size) * UNIT; g.globalAlpha = on * s.a * 2.2 * min(1, f * 6) * (1 - f) ** 1.3; g.drawImage(puff(), x + p.x + (s.drift * f + sin(t * 0.8 + i * 2 + f * 3) * 0.05) * UNIT - r, y + p.y - f * s.rise * CP * UNIT - r, r * 2, r * 2); } } g.globalAlpha = 1;
        // dust that drifts through the lamplight, smoke under the roof
        g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = '#ffcf8e'; for (const [a, b, c] of motes) { const mx = (a * W + t * (4 + c * 7)) % W, my = (b * H + sin(t * 0.4 + a * 9) * 18 - t * 3 * c) % H; g.globalAlpha = 0.10 + 0.22 * (0.5 + 0.5 * sin(t * (0.6 + c) + b * 20)); g.fillRect(x + L0 + mx, y + (my + H) % H, 1 + c, 1 + c); } g.restore();
        for (let i = 0; i < 4; i++) { const r = 190 + 60 * rand(i, 21), mx = ((rand(i, 22) * W + t * (5 + 3 * i)) % (W + 2 * r)) - r; g.globalAlpha = R.haze === undefined ? 0.28 : R.haze; g.drawImage(puff(), x + L0 + mx - r, y + T0 + rand(i, 23) * H * 0.5 - r * 0.5, r * 2, r); } g.globalAlpha = 1;
        for (const q of front) { const m = g.getTransform(), cx = (g.canvas.width / 2 - m.e) / m.a - x, off = q.near * (q.pin[0] - cx), hid = hero && abs(hero.x - x - q.box.x - q.box.w / 2 - off) < q.box.w / 2 + 12 && hero.y - y > q.box.y && hero.y - y - 70 < q.box.y + q.box.h; q.veil += ((hid ? 0.22 : 1) - q.veil) * 0.12; g.save(); g.globalAlpha = q.veil; g.translate(x + off, y); if (q.sway) { const top = q.box.y; g.translate(q.pin[0], top); g.rotate(sin(t * 0.9 + q.pin[0]) * q.sway); g.translate(-q.pin[0], -top); } paste(g, q.canvas, q.box, 0, 0); g.restore(); }
      },
    };
  }
  function fire(g, x, y, r, t) { g.save(); g.globalCompositeOperation = 'lighter'; for (let i = 0; i < 5; i++) { const s = sin(t * (5 + i) + i * 2.1), h = r * (1.5 + 0.35 * s) * (1 - i * 0.14), w = r * (0.62 - i * 0.09), X = x + (i % 2 ? 1 : -1) * r * 0.26 * (i > 0) + s * r * 0.08; g.fillStyle = ['rgba(200,56,10,.55)', 'rgba(255,96,20,.5)', 'rgba(255,130,34,.5)', 'rgba(255,186,80,.5)', 'rgba(255,232,160,.6)'][i]; g.beginPath(); g.moveTo(X + s * r * 0.2, y - h); g.quadraticCurveTo(X + w * 1.3, y - h * 0.35, X + w * 0.7, y); g.quadraticCurveTo(X, y + r * 0.22, X - w * 0.7, y); g.quadraticCurveTo(X - w * 1.3, y - h * 0.35, X + s * r * 0.2, y - h); g.fill(); } g.restore(); }

  // ── what room_rig.js asks for ───────────────────────────────────────────
  const cache = {}, running = {}; let hull = null;
  function prepareStep(id, scale, ms) {
    const key = id + '@' + scale + '@' + (ROOMS[id].ship ? hull : ''); if (cache[key]) return 0; const t0 = performance.now(), j = running[key] || (running[key] = compose(id, scale, hull)); do { const r = j.next(); if (r.done) { delete running[key]; if (!r.value) return 1; for (const k in cache) if (cache[k].id === id) delete cache[k]; cache[key] = r.value; return 0; } } while (performance.now() - t0 < ms); return 1;
  }
  const room = (id, scale) => cache[id + '@' + scale + '@' + (ROOMS[id].ship ? hull : '')] || null;
  function forget() { for (const o of [cache, running, shared]) for (const k in o) delete o[k]; }
  return { PIECES, ROOMS, pieceOf, hides, add: (id, r) => { ROOMS[id] = r; }, piece: list => Object.assign(PIECES, list), plan, prepareStep, room, forget, assemble, flies: id => { hull = id; }, UNIT, U };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = HallRig;
