// hall_rig.js — big rooms you walk through: levels and stairs, tall walls, doors, things in front of the camera, lamplight.
// room_rig.js hands every room with a `map` to this file, so the rest of the game knows only RoomRig. The furniture is in
// hall_pieces.js, materials and light in hall_light.js. A hall is data:
//
//   name, high     its name; how tall the walls are, in units (a grown-up is 1)
//   zoom           how close the camera stands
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
  const { clamp, lerp, ss, norm } = CharRig.clay, { MAT, kit, studio, rand, range, CP, SP } = HallLight;
  const TILE = BldgRig.TILE, UNIT = BldgRig.UNIT, U = TILE / UNIT, DZ = U / SP, LEVEL = U / CP, ID = [0, 0, 0, 1];   // U: a tile in units; DZ: its depth; LEVEL: the height that looks one tile tall
  const PIECES = {}, ROOMS = {}, AMBIENT = [0.27, 0.225, 0.22];

  // ── tiles ───────────────────────────────────────────────────────────────
  const plans = {}, BUILT = { '.': 1, 1: 1, '=': 1 };
  function plan(id) {
    if (plans[id]) return plans[id];
    const R = ROOMS[id], h = R.map.length, w = max(...R.map.map(r => r.length)), at = (x, y) => (R.map[y] || '')[x] || ' ', grid = new Uint8Array(w * h), uses = []; let keeper = null, stand = null;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!BUILT[at(x, y)]) grid[x + y * w] = 1;
    R.things.forEach(([name, x0, y0, o = {}]) => { const P = PIECES[name], [a, b] = P.size; if (!P.open) for (let y = y0; y < y0 + b; y++) for (let x = floor(x0); x < ceil(x0 + a); x++) grid[x + y * w] = 1; if (P.keeper) { keeper = { x: x0 + P.keeper[0], y: y0 + P.keeper[1] }; stand = { x: (keeper.x + 0.5) * TILE, y: (keeper.y + 0.8) * TILE }; grid[keeper.x + keeper.y * w] = 1; } });
    const solid = (x, y) => x === R.door && y === h ? false : x < 0 || y < 0 || x >= w || y >= h || !!grid[x + y * w];
    R.things.forEach(([name, x0, y0, o = {}], i) => { if (o.act) for (const [dx, dy] of PIECES[name].use || []) { const x = floor(x0 + dx), y = y0 + dy; if (!solid(x, y)) uses.push({ x, y, act: o.act, name: PIECES[name].name || name, thing: i }); } });
    // height of the floor at a spot, in units
    const rise = (tx, ty) => { const x = floor(tx), y = floor(ty), c = at(x, y); if (c === '1' || c === 'F') return LEVEL; if (c !== '=') return 0; let a = y, b = y; while (at(x, a - 1) === '=') a--; while (at(x, b + 1) === '=') b++; return LEVEL * clamp((b + 1 - ty) / (b + 1 - a), 0, 1); };
    return plans[id] = { id, name: R.name, w, h, wall: R.high * CP * UNIT, zoom: R.zoom || 1.25, solid, uses, door: R.door === undefined ? null : { x: R.door, y: h }, start: R.start, keeper, stand, at, rise, pieces: PIECES, fill: '#0a0705' };
  }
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
    const R = ROOMS[id], { w, h, at, rise } = plan(id); for (let i = 0; i < (R.litter || 60); i++) { const x = rand(i, 31) * w, y = rand(i, 32) * h, c = at(floor(x), floor(y)); if (c !== '.' && c !== '1') continue; const up = rise(x, y), a = rand(i, 33) * 6.3, s = 0.7 + rand(i, 34) * 0.8, X = x * U, Z = deep(y, up), q = CharRig.clay.qy(a);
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
    const R = ROOMS[id], P = plan(id), k = kit(), things = [], front = []; shell(k, id); litter(k, id);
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
  const px = p => ({ x: p[0] * UNIT, y: (p[2] * SP - p[1] * CP) * UNIT });   // a point of the room on its picture, world px from the floor's top left
  const boxOf = q => ({ x: q[0] * UNIT, y: -(q[1] + q[3]) * UNIT, w: q[2] * UNIT, h: q[3] * UNIT });

  // Hand-painted letters, each a little crooked, worn off here and there.
  function letter(g, s, S) {
    const q = px(s.p), h = s.size * UNIT, c = document.createElement('canvas'), x = c.getContext('2d'), font = 'bold ' + round(h * S) + 'px "Copperplate", "Rockwell", "American Typewriter", Georgia, serif'; x.font = font; const wide = x.measureText(s.text).width * 1.12 + 8 * S; c.width = ceil(wide); c.height = ceil(h * S * 1.7); x.font = font; x.fillStyle = s.c; x.textBaseline = 'middle'; let at = 4 * S;
    [...s.text].forEach((ch, i) => { const w = x.measureText(ch).width; x.save(); x.translate(at + w / 2, c.height / 2 + (rand(i, 3) - 0.5) * h * S * 0.08); x.rotate((rand(i, 5) - 0.5) * 0.09); x.fillText(ch, -w / 2, 0); x.restore(); at += w * 1.1; });
    x.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 90; i++) { x.globalAlpha = 0.25 + 0.6 * rand(i, 9); x.beginPath(); x.ellipse(rand(i, 7) * c.width, rand(i, 8) * c.height, h * S * 0.09 * rand(i, 6), h * S * 0.05 * rand(i, 4), i, 0, 7); x.fill(); }
    g.save(); g.globalAlpha = s.a || 0.8; g.translate(q.x, q.y); g.rotate(s.tilt || 0); g.scale(1, CP); g.drawImage(c, -c.width / S / 2, -c.height / S / 2, c.width / S, c.height / S); g.restore();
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

  function* compose(id, scale, hull) {
    const A = assemble(id); yield; const { k, P, R, lights, solid, view } = A, S = scale * P.zoom, SU = S * UNIT, L = studio(k.done(), solid, lights, A.stains, view); if (!L) return null;
    const steady = lights.map((l, i) => i).filter(i => !lights[i].live), all = lights.map((l, i) => i), amb = R.ambient || AMBIENT, mine = (s, q) => s.at > q.from && s.at <= q.to; yield* L.prepare();
    const wheels = k.out.spins, gaps = []; let a = 0; for (const s of wheels) { gaps.push([a, s.from]); a = s.to; } gaps.push([a, solid]);
    const base = yield* L.shoot(gaps, view, SU, { on: steady, amb }); if (!base) return L.close(), null;
    const frame = boxOf(view), g = base.getContext('2d'), world = (c, x, y) => { const q = c.getContext('2d'); q.setTransform(S, 0, 0, S, -x * S, -y * S); return q; };
    const shine = shiner(A), ship = R.ship ? yield* parked(R.ship, hull, S) : null; yield;
    const things = []; for (const q of A.things) { const rect = k.frame(q.from, q.to), c = yield* L.shoot([[q.from, q.to]], rect, SU, { on: steady, amb, cut: 1 }); if (!c) return L.close(), null; const b = boxOf(rect), x = world(c, b.x, b.y); for (const s of k.out.signs) if (mine(s, q)) letter(x, s, S); things.push({ id: q.id, y: q.y, canvas: c, box: b, flat: q.flat }); yield; }
    world(base, frame.x, frame.y); for (const s of k.out.signs) letter(g, s, S);
    if (ship) { const y = R.ship[1] * TILE + ship.side * 0.24, w = ship.side * 0.8; g.globalAlpha = 0.9; g.drawImage(shade(), ship.x + ship.side / 2 - w / 2, y - ship.side * 0.2, w, ship.side * 0.36); g.globalAlpha = 1; g.drawImage(ship.canvas, ship.x, ship.y, ship.side, ship.side); for (const q of things) if (q.y > y) g.drawImage(q.canvas, q.box.x, q.box.y, q.box.w, q.box.h); things.push({ id: 'ship', y, canvas: ship.canvas, box: { x: ship.x, y: ship.y, w: ship.side, h: ship.side } }); }
    // lamps that are never still: what each adds, as a picture of its own
    const live = []; for (const i of all.filter(i => lights[i].live)) { const l = lights[i], p = px(l.p), r = min(l.r, 4.2), rect = [max(view[0], l.p[0] - r), max(view[1], -p.y / UNIT - r * 0.95), 0, 0]; rect[2] = min(view[0] + view[2], l.p[0] + r) - rect[0]; rect[3] = min(view[1] + view[3], -p.y / UNIT + r * 0.95) - rect[1]; const c = yield* L.shoot(gaps, rect, SU / 2, { on: [i], lift: 0, ao: 0 }); if (!c) return L.close(), null; if (ship) { const b = boxOf(rect), q = c.getContext('2d'); q.setTransform(S / 2, 0, 0, S / 2, -b.x * S / 2, -b.y * S / 2); q.globalCompositeOperation = 'destination-out'; q.drawImage(ship.canvas, ship.x, ship.y, ship.side, ship.side); } live.push({ canvas: c, box: boxOf(rect), i, level: lampLevel[l.live] }); }
    const spins = []; for (const s of wheels) { const q = k.frame(s.from, s.to), r = max(q[2], q[3] / CP) / 2 + 0.03, f = [s.p[0] - r, s.p[1] * CP - s.p[2] * SP - r * CP, r * 2, r * 2 * CP], c = yield* L.shoot([[s.from, s.to]], f, SU, { on: all, amb, ao: 0 }); if (!c) return L.close(), null; spins.push({ ...px(s.p), r: r * UNIT, canvas: c, speed: s.speed, teeth: s.teeth }); }
    const front = []; for (const q of A.front) { const rect = k.frame(q.from, q.to), c = yield* L.shoot([[q.from, q.to]], rect, SU, { on: steady, amb: amb.map(v => v * 0.5), ao: 0 }); if (!c) return L.close(), null; front.push({ canvas: c, box: boxOf(rect), sway: q.sway || 0, near: q.near || 0, veil: 1, pin: q.pin }); }
    L.close(); const pictures = [base, ...things.map(q => q.canvas), ...live.map(q => q.canvas), ...spins.map(q => q.canvas), ...front.map(q => q.canvas)];
    return { id, scale, hull, plan: P, views: [], lights, things: things.map(q => ({ y: q.y, draw: () => {}, ...q })), bytes: pictures.reduce((n, c) => n + c.width * c.height * 4, 0), verts: k.size(), ...player({ A, base, frame, things, live, spins, front, shine, S }) };
  }

  // The lamplight at a spot of the floor: the two strongest lamps and what is left of the rest.
  function shiner({ P, lights, things, R }) {
    const boxes = things.filter(q => q.box && !q.flat).map(q => q.box), amb = R.ambient || AMBIENT;
    const clear = (a, b) => { for (const q of boxes) { if (a[0] > q[0] && a[0] < q[3] && a[2] > q[2] - 0.05 && a[2] < q[5] + 0.05 && a[1] < q[4] + 0.5) continue; let t0 = 0.02, t1 = 0.94; for (let i = 0; i < 3 && t0 < t1; i++) { const d = b[i] - a[i], lo = (q[i] + 0.05 - a[i]) / (d || 1e-6), hi = (q[i + 3] - 0.05 - a[i]) / (d || 1e-6); t0 = max(t0, min(lo, hi)); t1 = min(t1, max(lo, hi)); } if (t0 < t1) return 0.25; } return 1; };
    return (x, y, t = 0) => {
      const up = P.rise(x / TILE, y / TILE), p = [x / UNIT, up + 0.6, deep(y / TILE, up)], hit = [], sum = [0, 0, 0];
      for (const l of lights) { const d = [l.p[0] - p[0], l.p[1] - p[1], l.p[2] - p[2]], r2 = d[0] ** 2 + d[1] ** 2 + d[2] ** 2 * 0.42, f = max(0, 1 - r2 / l.r ** 2); if (!f) continue; const v = f * f / (0.28 + r2) * l.k * clear(l.p, p) * (l.live ? lampLevel[l.live](t) : 1); if (v > 0.01) hit.push({ v, d: norm(d), c: l.c, h: l.p[1] - up, flat: [d[0], d[2]] }); }
      hit.sort((a, b) => b.v - a.v); for (const q of hit.slice(2)) for (let i = 0; i < 3; i++) sum[i] += q.c[i] * q.v * 0.5; const [a, b] = hit, none = { v: 0, d: [0, 1, 0], c: [0, 0, 0] };
      const view = d => [d[0], d[1] * CP - d[2] * SP, d[1] * SP + d[2] * CP], key = a || none, two = b || none; return { key: key.c.map(c => c * key.v), dir: view(key.d), key2: two.c.map(c => c * two.v), dir2: view(two.d), amb: amb.map((c, i) => c * 1.1 + sum[i] * 0.6), grit: 1, casts: hit.slice(0, 2) };
    };
  }

  // Everything that happens while a room is on the screen.
  function player({ A, base, frame, things, live, spins, front, shine, S }) {
    const { k, R, lights } = A, { steams, belts, flames } = k.out, motes = range(R.motes === undefined ? 26 : R.motes, i => [rand(i, 11), rand(i, 12), rand(i, 13)]), W = A.P.w * TILE, H = A.P.h * TILE;
    const paste = (g, c, b, x, y) => g.drawImage(c, x + b.x, y + b.y, b.w, b.h);
    const covers = (q, e, x, y) => q.y > e.y - y && q.box.x < e.x - x + 16 && q.box.x + q.box.w > e.x - x - 16 && q.box.y < e.y - y - 2 && q.box.y + q.box.h > e.y - y - 66;
    return {
      shine, near: null,
      draw(g, x, y, k0, t = 0, who = []) {
        // only the part that shows; the rest of the picture is far larger than the screen
        const m = g.getTransform(), s = S, vx = -m.e / m.a - x - frame.x, vy = -m.f / m.d - y - frame.y, vw = g.canvas.width / m.a, vh = g.canvas.height / m.d, sx = clamp(floor(vx * s), 0, base.width - 1), sy = clamp(floor(vy * s), 0, base.height - 1), sw = min(base.width - sx, ceil(vw * s) + 2), sh = min(base.height - sy, ceil(vh * s) + 2); if (sw > 0 && sh > 0) g.drawImage(base, sx, sy, sw, sh, x + frame.x + sx / s, y + frame.y + sy / s, sw / s, sh / s);
        for (const q of belts) { const a = px(q.a), b = px(q.b), d = hypot(b.x - a.x, b.y - a.y), nx = -(b.y - a.y) / d, ny = (b.x - a.x) / d; for (const u of [-1, 1]) { const p = [x + a.x + nx * u * q.ra * UNIT, y + a.y + ny * u * q.ra * UNIT, x + b.x + nx * u * q.rb * UNIT, y + b.y + ny * u * q.rb * UNIT]; g.lineWidth = 5; g.strokeStyle = '#1b120d'; g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(p[2], p[3]); g.stroke(); g.lineWidth = 3.4; g.strokeStyle = '#3f2a1c'; g.setLineDash([9, 3]); g.lineDashOffset = -u * t * q.speed * q.ra * UNIT; g.stroke(); g.setLineDash([]); } }
        for (const q of spins) { const a = q.teeth ? round(t * q.speed * q.teeth * 3) / q.teeth / 3 * 0.35 + t * q.speed * 0.65 : t * q.speed; g.save(); g.translate(x + q.x, y + q.y); g.scale(1, CP); g.rotate(a); g.drawImage(q.canvas, -q.r, -q.r, q.r * 2, q.r * 2); g.restore(); }
        g.save(); g.globalCompositeOperation = 'lighter'; for (const q of live) { g.globalAlpha = clamp(q.level(t), 0, 1); paste(g, q.canvas, q.box, x, y); } g.restore();
        for (const f of flames) { const p = px(f.p); fire(g, x + p.x, y + p.y, f.r * UNIT, t + p.x); }
        const hero = who[0]; for (const q of this.things) { const e = !q.flat && who.filter(e => covers(q, e, x, y)); q.draw = e && e.length ? (g, x, y) => { const a = g.globalAlpha; if (e.includes(hero) && q.box.h > 70) g.globalAlpha = a * 0.45; paste(g, q.canvas, q.box, x, y); g.globalAlpha = a; } : () => {}; } this.hero = hero;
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
        g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = '#ffcf8e'; for (const [a, b, c] of motes) { const mx = (a * W + t * (4 + c * 7)) % W, my = (b * H + sin(t * 0.4 + a * 9) * 18 - t * 3 * c) % H; g.globalAlpha = 0.10 + 0.22 * (0.5 + 0.5 * sin(t * (0.6 + c) + b * 20)); g.fillRect(x + mx, y + (my + H) % H, 1 + c, 1 + c); } g.restore();
        for (let i = 0; i < 4; i++) { const r = 190 + 60 * rand(i, 21), mx = ((rand(i, 22) * W + t * (5 + 3 * i)) % (W + 2 * r)) - r; g.globalAlpha = R.haze === undefined ? 0.28 : R.haze; g.drawImage(puff(), x + mx - r, y - A.P.wall * 0.55 + rand(i, 23) * H * 0.5 - r * 0.5, r * 2, r); } g.globalAlpha = 1;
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
  return { PIECES, ROOMS, add: (id, r) => { ROOMS[id] = r; }, piece: list => Object.assign(PIECES, list), plan, prepareStep, room, forget, assemble, flies: id => { hull = id; }, UNIT, U, DZ, LEVEL };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = HallRig;
