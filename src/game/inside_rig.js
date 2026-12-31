// inside_rig.js — the room inside a building, made from the building itself: a hall of hall_rig.js whose walls, roof edge, windows,
// door, chimney and colours come out of the building's row in BldgRig.DEFS, seen as if the roof and the two near walls had been
// lifted off. What kind of place it is and what stands in it says a row of content/interiors.js; the pieces are in
// inside_pieces.js. The same row with another seed is another room.
//
//   InsideRig.room(kind, { seed, turn, building, to, night, state })   a room for RoomRig.add or a part of STATION_WALK; building: a key of
//             BldgRig.DEFS or a row like those; to: the part its door leads to; night: by lamplight, the windows dark, the same room else;
//             state: what the pieces show that is not the room's own, { found: worlds whose ring is there, herd: animals that live here, home: the
//             player's own choice in place of the chance, as content/furnishing.js says, curios: what stands on that shelf };
//             turn as the building stands on its land: 0 its front looks down left, 1 down right. The room lies the same way, so
//             its door and windows are where they are outside
//   room.openings   every window of the building: { side: 'front' | 'left' | 'right', x, y, w, h (units, on that wall), shape,
//             seen: it stands in the room; else it lies above the cut and only its light comes in; aloft: in a gable on the roof }
//   InsideRig.places(kind, { seed, turn, building })   where the player's own things can go in his house: see places() below
//   InsideRig.outside(kind, { building, turn })   the building with its door open, without what hung on its leaf: a row for LandPieces.PIECES
const InsideRig = (() => {
  'use strict';
  const { sin, cos, PI, min, max, abs, floor, ceil, round, hypot, sqrt } = Math, TAU = PI * 2, { kit, M, SNOW, tint, range, range2, arch, rocks, planks, windowAt, walls, holeOf, OUT, prop } = BldgRig.parts;
  const { turned: V, U, TILE } = HallView, { PIECES } = InsidePieces, clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;
  const TALLER = 1.22, LOW = 0.34, THICK = 0.13, DARK = M(0x140e0b, 'glow', { glow: 1, j: 0 }), STILE = 0.055, DUSK = 0x1d2c52;   // TALLER: a room is this much higher than its building; LOW: what is left of the near walls
  const chance = seed => { let s = Math.imul(seed + 1, 2654435761) >>> 0; const f = () => { s = s + 0x6d2b79f5 >>> 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t ^= t + Math.imul(t ^ t >>> 7, 61 | t); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; f(); return f; };

  // ── the building ────────────────────────────────────────────────────────
  // Windows that are props of a building: x and y of each, wide, high.
  const PANES = { towerwin: ([x]) => [{ x, y: 1.55, w: 0.26, h: 0.42, s: 'arch' }, { x, y: 0.8, w: 0.22, h: 0.36, s: 'arch' }], loft: ([x, y]) => [{ x, y, w: 0.34, h: 0.34 }] };
  const SWING = [1.15, 2.5];                                         // how far a leaf stands open, on the left and on the right as the viewer sees them: neither hides the doorway or a window
  const WIDE = { barn: 2, airlock: 2 };                              // doors two tiles wide; all others are one
  const dress = {}, dressed = world => dress[world] = dress[world] || { logs: [0xa87246, 0x966239, 0xb57e4f].map(c => M(c, 'wood')), fire: M(0xff7a1c, 'glow', { glow: 0.8, j: 0 }), ember: M(0xff6a1e, 'glow', { glow: 0.95, j: 0.1 }), hot: M(0xff4a1c, 'glow', { glow: 1, j: 0 }), coal: M(0x2f282a, 'stone', { g: 0.4 }), steel: M(0x9299a2, 'metal', { g: 0.8, wear: 0.25 }), handle: M(0xa8683a, 'wood'), panels: [M(0xcfcabd, 'metal'), M(0xbdb7a8, 'metal'), M(0xdcd8cc, 'metal')], shell: M(0xb9a88a, 'metal', { g: 0.6 }), accent: M(0xb0652f, 'metal', { g: 0.6 }), fir: M(0x3f7a4d, 'leaf'), blocks2: [0, 0.1, -0.1].map(t => M(tint(BldgRig.WORLDS[world].stone.c, t), 'stone')), ...RoomRig.look(world), ...BldgRig.WORLDS[world], cast: !!BldgRig.WORLDS[world].shell };
  // The row of a room as it is in this building, and the building: with the floors and pieces of its world, then with what the row itself
  // says of that world. A piece that has nothing to do and would stand there twice after the swap stays away.
  function whose(kind, building) {
    const row = INTERIORS[kind], at = building || row.building, def = typeof at === 'string' ? BldgRig.DEFS[at] : at, { floors = {}, swap = {}, hung = {}, ...rest } = ROOMS_OF[def.world] || {}, mine = (row.worlds || {})[def.world], to = (l, names) => l.map(q => typeof q === 'number' ? q : typeof q === 'string' ? names[q] || q : [names[q[0]] || q[0], ...q.slice(1)]);
    const laid = floors[row.floor[0]] || row.floor, stands = to(row.stands, swap), its = { ...row, ...rest, air: row.air || rest.air, floor: laid, stands: stands.filter((q, i) => q[0] === row.stands[i][0] || q[2] || !stands.some((p, j) => row.stands[j][0] !== row.stands[i][0] && p[0] === q[0])), some: to(row.some, swap), hung: to(row.hung, hung), rug: swap[row.rug] || row.rug, ...mine };
    if (def.blocks[0].wall === 'dome') its.floor = ['plates', ...its.floor.slice(1)];   // the only one that is round
    return { row: its, def };
  }
  // How the building lies in tiles and units: what the room, the open door and the light have in common.
  function read(def, turn) {
    const b = { x: 0, y: 0, z: -0.06, ...def.blocks[0] }, D = { x: 0, y: 0, w: 0.64, h: 1.22, s: 'plank', ...def.door }, dome = b.wall === 'dome', props = def.props || [], tower = props.find(p => p[0] === 'turret' || p[0] === 'drum'), edge = [b.x - b.w / 2, tower ? tower[1] + tower[3] : b.x + b.w / 2], wings = def.blocks.slice(1).filter(q => (q.y || 0) === b.y && (q.windows || []).some(v => v.x < edge[0] || v.x > edge[1])), lo = min(edge[0], ...wings.map(q => q.x - q.w / 2)), hi = max(edge[1], ...wings.map(q => q.x + q.w / 2));   // a wing with windows of its own is part of the room
    const wide = 2 * def.fw, deep = dome ? wide : clamp(ceil(2 * b.d / U), 5, 6), k = wide * U / (hi - lo), at = x => (x - lo) * k / U, L = wide * U, H = b.h * TALLER, n = WIDE[D.s] || 1, i = clamp(round(at(D.x) - n / 2), 1, wide - n - 1), dx = (i + n / 2) * U - L / 2, along = x => x < D.x ? lerp(-L / 2, dx, (x - lo) / (D.x - lo)) : lerp(dx, L / 2, (x - D.x) / (hi - D.x)), roof = b.roof || null, axis = !roof || !roof.axis || roof.s === 'flat' ? null : roof.axis;
    const f = axis === 'z' ? min(1.5, k * 0.72) : 1.12, gable = axis && { axis: 'z', rise: roof.rise * f, prof: roof.prof && (q => roof.prof(q) * f) }, grown = q => ({ frame: q.frame, aloft: q.aloft, shape: q.s || 'square', w: q.w * 1.42, h: (q.h || q.w) * 1.32, y: (q.y - b.y) * TALLER });
    const front = [...(def.blocks || []).flatMap(q => q.windows || []), ...props.flatMap(([p, ...a]) => PANES[p] ? PANES[p](a) : []), ...(def.blocks || []).flatMap(q => (q.dormers || []).map(d => ({ x: d.x, y: b.y + b.h + 0.45, w: d.ww || 0.2, h: d.wh || 0.22 })))].map(q => ({ side: 'front', ...grown(q), x: along(q.x) }));
    const sideOf = q => dome || q.d <= 1.1 ? [] : [{ x: q === def.blocks[0] ? 0 : 0.5, aloft: q !== def.blocks[0], y: (q.y || 0) + min(1, q.h * 0.62), w: 0.28, h: 0.36 }, ...(q.roof && q.roof.axis === 'x' && q.roof.s !== 'flat' && q.roof.rise > 0.7 ? [{ x: 0, y: (q.y || 0) + q.h + q.roof.rise * 0.34, w: 0.2, h: 0.24 }] : [])], flank = def.blocks.flatMap(sideOf);   // as bldg_rig.js gives them to the side one sees
    const openings = [...front, ...['left', 'right'].flatMap(side => flank.map(q => ({ side, ...grown(q), x: 0 })))]; for (const q of openings) q.seen = q.y + q.h / 2 < H; if (axis === 'x') for (const q of openings) if (q.side !== 'front' && !q.seen) q.y = H + gable.rise * (q.x ? 0.2 : 0.34);
    for (const [row, lo] of b.glass || []) openings.push({ side: 'front', row, lo, shape: 'pane', seen: true });
    return { def, b, D: { ...D, tiles: n, u: i, x: dx }, dome, wide, deep, H, axis, gable, roof, openings, tower: tower && [along(tower[1] - tower[3]), L / 2], flue: b.chimney && along(b.chimney.x) / U + wide / 2, high: H + (axis || !roof ? 0 : roof.rise), stone: b.chimney && b.chimney.c, turn };
  }
  const trimOf = (B, W) => B.roof.trim || W.trim;                    // of walls of boards
  const softOf = (B, W) => B.b.wall === 'adobe' ? B.b.c || W.wall : null;   // walls of clay have no beams at their edges, all is rounded
  const roundOff = (k, sty, a, b, y, z, r) => k.tube(sty, range2(7, i => [lerp(a, b, i / 6), y + k.jit(0.01), z]), r, { b: 0.7, seg: 10, cap: 0.4 });
  // Which wall is which: n and w are the tall ones behind, s and e the near edges. In each the middle of its foot is at 0, x runs to
  // the right and z towards the viewer.
  const ROLES = [{ n: 'back', w: 'left', s: 'front', e: 'right' }, { w: 'back', n: 'right', e: 'front', s: 'left' }];
  const stand = (B, side) => { const [w, h] = B.turn ? [B.deep, B.wide] : [B.wide, B.deep], x = side === 'n' || side === 's', L = (x ? w : h) * U; return { L, p: x ? [L / 2, 0, side === 's' ? h * U : 0] : [side === 'e' ? w * U : 0, 0, L / 2], rot: [0, x ? 0 : PI / 2, 0], role: ROLES[B.turn][side], along: q => x ? (q + L / 2) / U : (L / 2 - q) / U }; };   // along: from the wall's x to tiles of the room
  const world = (s, [x, y, z]) => s.rot[1] ? [s.p[0] + z, y, s.p[2] - x] : [s.p[0] + x, y, s.p[2] + z];
  const topOf = (B, s) => { const g = B.axis && (B.axis === 'x') === (s.role === 'left' || s.role === 'right') ? B.gable : null; return { g, at: x => { if (!g) return B.H; const q = min(1, abs(x) / (s.L / 2)); return B.H + (g.prof ? g.prof(q) : g.rise * (1 - q) - 0.07 * sin(PI * q)); } }; };

  // ── the door ────────────────────────────────────────────────────────────
  // Its frame, and its leaf swung out; the same outside and in. hole: with the dark of the house behind it.
  function gate(k, W, D, o) {
    const { w, h, s } = D, b = 0.085, fr = D.frame || W.trim, sty = D.c || W.door, two = s === 'barn' || s === 'iron', lw = two ? w / 2 - 0.01 : w, top = s === 'arch' ? x => h - w / 2 + sqrt(max(0, w * w / 4 - (x - w / 2) ** 2)) * 0.98 : () => h;
    if (o.hole) { const pts = s === 'arch' || s === 'airlock' ? arch(w, h, s === 'arch' ? w / 2 : w * 0.4, 12) : [[-w / 2, 0], [w / 2, 0], [w / 2, h], [-w / 2, h]]; k.plate(DARK, pts, 0.015, 0.02, 0.002); }
    const leaf = q => { if (s === 'iron') { k.box(sty, [lw / 2, h / 2, 0], [lw, h - 0.02, 0.05], 0.02); for (const v of [0.24, 0.5]) k.box(fr, [lw / 2, h * v, 0.03], [lw - 0.05, 0.05, 0.02], 0.01); k.box(W.hot, [lw / 2, h * 0.78, 0.028], [lw * 0.6, 0.05, 0.02], 0.01); return; }
      planks(k, sty, 0, lw, 0.012, top, 0.025, 0.05, s === 'arch' ? 0.08 : 0.128); if (two) { for (const e of [0.035, lw - 0.035]) k.box(fr, [e, h / 2, 0.03], [0.065, h, 0.03], 0.012); for (const y of [0.04, h * 0.5, h - 0.04]) k.box(fr, [lw / 2, y, 0.03], [lw, 0.065, 0.03], 0.012); const a = Math.atan2(h * 0.42, lw); for (const [y, e] of [[h * 0.26, q], [h * 0.74, -q]]) k.box(fr, [lw / 2, y, 0.028], [hypot(h * 0.42, lw) - 0.08, 0.055, 0.026], 0.01, [0, 0, a * e]); }
      else { for (const y of [0.2, 0.74]) k.box(W.iron, [lw * 0.36, h * y, 0.036], [lw * 0.68, 0.036, 0.016], 0.007); k.blob(W.brass, [lw * 0.84, h * 0.46, 0.06], [0.034, 0.034, 0.03], { u: 6 }); } };
    if (s !== 'airlock') { k.at([-w / 2, 0, 0.03], () => leaf(1), [0, -SWING[o.turn], 0]); if (two) { const a = SWING[1 - o.turn]; k.at([w / 2, 0, 0.03], () => k.at([-lw * cos(a), 0, lw * sin(a)], () => leaf(-1), [0, a, 0])); } }
    if (s === 'arch') k.tube(fr, [[w / 2 + b / 2, 0, 0.03], [w / 2 + b / 2, (h - w / 2) * 0.55, 0.03], ...arch(w + b, h + b / 2, w / 2 + b / 2, 8).slice(2).map(p => [p[0], p[1], 0.03]), [-w / 2 - b / 2, (h - w / 2) * 0.55, 0.03], [-w / 2 - b / 2, 0, 0.03]], b * 0.62, { sq: 1, n: 2, b: 1.1 });
    else if (s !== 'airlock') { for (const q of [-1, 1]) k.box(fr, [q * (w + b) / 2, h / 2, 0.025], [b, h + 0.02, 0.12], 0.02); k.box(fr, [0, h + b * 0.55, 0.04], [w + b * 3, b * 1.2, 0.15], 0.022); }
    else if (!o.hole) { const W2 = D.tiles * U, rib = (z, g, c, r) => k.tube(c, [[W2 / 2 + g, 0, z], ...arch(W2 + g * 2, 1.5 + g, W2 * 0.42 + g, 10).slice(2).map(p => [p[0], p[1], z]), [-W2 / 2 - g, 0, z]], r, { sq: 1, n: 1 }); rib(0.1, 0, W.shell, 0.065); rib(0.24, 0.01, D.c || W.accent, 0.036); rib(0.4, 0, W.shell, 0.055); const lit = M(0xb8ffd0, 'glow', { glow: 0.9, j: 0 }); for (const q of [-1, 1]) k.box(lit, [q * (W2 / 2 + 0.01), 0.75, 0.47], [0.035, 0.5, 0.03], 0.012); }
    else if (D.c) k.tube(D.c, [[w / 2, 0, 0.05], ...arch(w, h, w * 0.4, 10).slice(2).map(p => [p[0], p[1], 0.05]), [-w / 2, 0, 0.05]], 0.05, { sq: 1, n: 1 });   // an airlock slides away: its colour is round it
  }
  // The building with its door open: the same row, the leaf in place of the shut door.
  function outside(kind, { building, turn = 0 } = {}) {
    const { row, def } = whose(kind, building), B = read(def, 0), D = { x: 0, y: 0, z: -0.06, w: 0.64, h: 1.22, s: 'plank', ...def.door }, b = B.b, out = { log: 0.05, block: 0.03 }[b.wall] || 0.02;
    const model = { ...def, id: [def.id, kind, turn].join('_'), door: null, blocks: [{ ...def.blocks[0], holes: [...(b.holes || []), [D.x - D.w / 2 - 0.06, D.x + D.w / 2 + 0.06, -1, D.y + D.h + 0.06]] }, ...def.blocks.slice(1)], props: [...(def.props || []).filter(p => p[0] !== 'wreath'), ...(row.front || []).map(p => p[0] === 'awning' ? [...p, row.stripes] : p)], draw: (k, W) => k.at([D.x, D.y, D.z + out], () => gate(k, W, D, { hole: 1, turn })) }; return { size: [def.fw, def.fh], left: def.left, high: B.high + 0.7, gate: B.D.tiles, model };
  }

  // ── the shell ───────────────────────────────────────────────────────────
  const daylight = W => M(p => p[1] > 0 ? W.sky : tint(W.sky, 0.1), 'glow', { glow: 0.62, j: 0.01 });
  // A tall wall with the skin of the building's own, up into the gable, and the roof's edge on top.
  function tall(k, B, W, s, wins, row) {
    const { b, H, roof } = B, { L } = s, t = topOf(B, s), z = OUT[b.wall] || 0, holes = wins.map(holeOf), n = max(1, round(L / 1.4)), clear = x => !wins.some(q => abs(q.x - x) < q.w / 2 + 0.12);
    walls(k, W, { x: 0, y: 0, z: 0, w: L, h: H, d: 0.14, wall: b.wall, c: b.c, base: 0, beam: 0.1, bw: 0.2, posts: range2(n - 1, i => ((i + 1) / n - 0.5) * L).filter(clear), rails: b.wall === 'timber' ? [H * 0.4] : [], braces: [], roof: t.g, holes: [] }, holes);
    if (t.g && b.wall === 'log') planks(k, M(W.logs[1].c, 'wood'), -L / 2 + 0.05, L / 2 - 0.05, H + 0.02, x => t.at(x) - 0.03, 0.02, 0.05, 0.2);
    const soft = softOf(B, W); if (soft) roundOff(k, soft, -L / 2, L / 2, 0.04, 0.05, 0.09); else k.box(b.wall === 'block' ? W.stone : W.beam, [0, 0.055, z + 0.03], [L, 0.11, 0.05], 0.014); if (t.g) k.box(b.wall === 'board' ? trimOf(B, W) : W.beam, [0, H, z + 0.035], [L, 0.1, 0.08], 0.02);
    const edge = b.wall === 'board' ? trimOf(B, W) : W.beam, tiles = roof && roof.c || W.roof, line = t.g ? (t.g.prof ? [-1, -0.62, 0, 0.62, 1] : [-1, -0.5, 0, 0.5, 1]).map(q => [q * L / 2, t.at(q * L / 2), 0]) : [[-L / 2, H, 0], [L / 2, H, 0]], lay = (sty, r, up, back, o) => { for (let i = 0; i + 1 < line.length; i++) k.tube(typeof sty === 'function' ? sty() : sty, [line[i], line[i + 1]].map(p => [p[0], p[1] + up, back]), r, { sq: 1, up: [0, 0, 1], ...o }); };
    if (B.axis || !roof) lay(edge, 0.065, 0.03, z - 0.01, { b: 0.9 });
    if (soft && !B.axis) { roundOff(k, soft, -L / 2, L / 2, H + 0.06, -0.02, 0.15); for (const e of [-1, 1]) k.blob(soft, [e * (L / 2 - 0.02), H + 0.12, -0.02], [0.15, 0.2, 0.15], { q: 0.5, u: 10, v: 14 }); range(round(L / 0.5), i => { const x = ((i + 0.5) / round(L / 0.5) - 0.5) * L * 0.96; k.tube(W.beam, [[x, H - 0.13, 0], [x + k.jit(0.02), H - 0.15, 0.42 + k.jit(0.05)]], 0.05, { seg: 9, cap: 0.25 }); }); return; }   // the poles that carry its flat roof
    if (!B.axis) { const c = roof.c, m = round(L / 0.36); range(m, i => k.box(k.pick(c), [(i + 0.5) / m * L - L / 2, H + roof.rise / 2, -0.05], [L / m * 0.98, roof.rise, 0.24], 0.045, null, 2)); range(4, i => { const x = (i - 1.5) * L / 4; k.box(W.steel, [x, H - 0.1, 0.24], [0.1, 0.035, 0.5], 0.008); k.box(W.steel, [x, H - 0.24, 0.24], [0.1, 0.035, 0.5], 0.008); k.box(W.steel, [x, H - 0.17, 0.24], [0.03, 0.12, 0.5], 0.006); k.box(W.iron, [x, H - 0.17, 0.06], [0.2, 0.26, 0.04], 0.01); }); return; }
    // the roof, cut off just above the wall: its shingles along the edge, its beams reaching into the room
    if (t.g) { for (let i = 0; i + 1 < line.length; i++) { const [p, q] = [line[i], line[i + 1]], l = hypot(q[0] - p[0], q[1] - p[1]), m = max(1, round(l / 0.2)), a = Math.atan2(q[1] - p[1], q[0] - p[0]); range(m, j => { const u = (j + 0.5) / m; k.box(k.pick(tiles), [lerp(p[0], q[0], u) - sin(a) * 0.12, lerp(p[1], q[1], u) + cos(a) * 0.12, -0.08], [l / m * 0.97, 0.06, 0.34], 0.022, [0.0, 0, a + k.jit(0.03)]); }); }
      for (const q of t.g.prof ? [0, -0.62, 0.62] : [0, -0.5, 0.5]) { const y = t.at(q * L / 2) - 0.13; k.box(W.beam, [q * L / 2, y, 0.2], [0.11, 0.13, 0.5], 0.02); }
    } else { const up = B.gable.rise / (B.axis === 'x' ? B.deep * U / 2 : B.wide * U / 2), a = min(1.1, B.gable.prof ? 1.0 : Math.atan(up)); range(round(L / 0.2), i => k.box(k.pick(tiles), [(i + 0.5) * 0.2 - L / 2 + (L % 0.2) / 2, H + 0.1, -0.05], [0.194, 0.06, 0.3], 0.022, [-a * 0.8, 0, k.jit(0.03)])); const m = B.gable.prof ? 0 : round(L / 1.05); if (m) range(m + 1, i => { const x = (i / m - 0.5) * (L - 0.16); k.tube(W.beam, [[x, H - 0.03, 0.0], [x, H - 0.03 + sin(a) * 0.5, cos(a) * 0.5]], 0.05, { sq: 1, up: [1, 0, 0] }); }); }
    if (roof.snow) { const r = 0.1; k.tube(SNOW, line.map(p => [p[0], p[1] + 0.23, -0.08]), v => r + 0.015 * sin(v * 23), { up: [0, 0, 1], b: 1.5, seg: 10, n: t.g ? 3 : 8 }); }
    if (row.curtains) for (const q of wins) if (q.w > 0.34) { const c = k.pick(row.curtains === 1 ? [W.red, W.other] : row.curtains.map(c => M(c, 'cloth'))), y1 = q.y + q.h / 2 + 0.09; k.tube(W.brass, [[q.x - q.w / 2 - 0.17, y1, z + 0.13], [q.x + q.w / 2 + 0.17, y1, z + 0.13]], 0.014, { seg: 6 }); for (const e of [-1, 1]) k.grid(c, 8, 14, (u, v) => { const x = q.x + e * (q.w / 2 + 0.15 - v * (0.15 - 0.06 * sin(u * PI * 0.9))); return [x, y1 - u * (q.h + 0.2), z + 0.12 + 0.022 * sin(v * 17)]; }); }
  }
  // A window whose wall is gone: its frame on two posts, open to the room.
  function sash(k, W, q, b) {
    const { x, y, w, h, shape } = q, fr = q.frame || W.trim, e = STILE, foot = shape === 'arch' ? y : y + h / 2; for (const s of [-1, 1]) k.box(fr, [x + s * (w + e) / 2, (LOW + foot) / 2, 0], [e, foot - LOW + 0.02, 0.07], 0.014); k.box(fr, [x, y - (h + e) / 2, 0.015], [w + e * 3, e * 1.1, 0.12], 0.016);
    if (shape === 'arch') k.tube(fr, arch(w + e, h + e / 2, w / 2 + e / 2, 10).slice(2).map(p => [p[0] + x, p[1] + y - h / 2, 0]), e * 0.6, { sq: 1, n: 1 }); else k.box(fr, [x, y + (h + e) / 2, 0.01], [w + e * 2.8, e * 1.25, 0.09], 0.016);
    if (shape === 'slit') range(2, i => k.box(fr, [x, y + (i - 0.5) * h * 0.4, 0], [w, 0.022, 0.03], 0.008)); else { k.box(fr, [x, y, 0], [0.026, h, 0.03], 0.008); k.box(fr, [x, y + h * 0.04, 0], [w, 0.026, 0.03], 0.008); }
  }
  // What is left of a near wall from a to b, with the building's own outside, on its footing.
  function low(k, B, W, a, b_, sty) {
    const { b } = B, L = b_ - a, x = (a + b_) / 2; if (L < 0.05) return; if (sty) { range(2, j => { const n = max(1, round(L / 0.24)); range(n, i => k.box(k.pick(sty), [a + (i + 0.5 + (j ? 0.2 : 0)) * L / n - (j ? 0.1 * L / n : 0), (j + 0.5) * LOW / 2, THICK / 2 + 0.02], [L / n * 0.98, LOW / 2 * 0.98, THICK + 0.06], 0.034, [0, k.jit(0.02), 0], 2)); }); }
    else { const soft = softOf(B, W); walls(k, W, { x, y: 0, z: THICK, w: L, h: LOW, d: THICK, wall: b.wall, c: b.c, beam: 0.1, posts: L > 1.6 ? range2(round(L / 1.4) - 1, i => a + (i + 1) * L / round(L / 1.4)) : [], rails: [], braces: [], holes: [], roof: null, ...(W.cast ? { base: 0 } : null) }, []); if (soft) { k.box(soft, [x, LOW / 2, 0.03], [L, LOW, 0.06], 0.02); roundOff(k, soft, a, b_, LOW, THICK / 2 + 0.01, 0.095); } else k.box(b.wall === 'block' ? (B.axis ? W.step || W.stone : B.roof.c[0]) : b.wall === 'board' ? trimOf(B, W) : W.beam, [x, LOW + 0.018, THICK / 2 + 0.01], [L, 0.045, THICK + 0.07], 0.014); }
    if (W.cast) { const n = max(1, round(L / 0.95)); range(n, i => k.box(k.pick(W.panels), [a + (i + 0.5) * L / n, -0.19, THICK / 2 + 0.03], [L / n - 0.02, 0.3, THICK + 0.1], 0.05, null, 2)); k.box(W.shell, [x, -0.37, THICK / 2 + 0.05], [L + 0.04, 0.1, THICK + 0.18], 0.03, null, 2); k.box(W.accent, [x, -0.05, THICK / 2 + 0.03], [L, 0.035, THICK + 0.12], 0.012); return; }   // cast in one, where nobody ever laid stones
    for (const [y, o] of [[-0.17, 0.02], [-0.34, 0.05]]) rocks(k, W.stone, a - 0.02, b_ + 0.02, y, 0.175, THICK + 0.02 + o, 0.22);
  }
  const FLOORS = {
    boards(k, W, cs, chord, w, h) { const n = round(h / 0.17), d = h / n; range(n, i => { const z = (i + 0.5) * d, [a, b] = chord(z); let x = a - k.rnd() * 0.9; while (x < b - 0.01) { const e = x + 0.95 + k.rnd() * 0.75, p = max(a, x), q = min(b, e); if (q - p > 0.03) k.box(M(k.pick(cs), 'wood', { j: 0.05, wear: 0.4 }), [(p + q) / 2, -0.03, z], [q - p - 0.008, 0.06, d - 0.008], 0.01); x = e; } }); },
    tiles(k, W, cs, chord, w, h) { const n = round(w / 0.34), m = round(h / 0.34); range(m, j => range(n, i => k.box(M(cs[(i + j) % 2], 'clay', { g: 0.45, j: 0.05 }), [(i + 0.5) * w / n, -0.03, (j + 0.5) * h / m], [w / n - 0.014, 0.06, h / m - 0.014], 0.014, [k.jit(0.006), 0, k.jit(0.006)]))); },
    slabs(k, W, cs, chord, w, h) { const m = round(h / 0.5); range(m, j => { let x = 0; while (x < w - 0.02) { let e = x + 0.42 + k.rnd() * 0.4; if (e > w - 0.25) e = w; k.box(M(k.pick(cs), 'stone', { g: 0.3 }), [(x + e) / 2, -0.03, (j + 0.5) * h / m], [e - x - 0.02, 0.06, h / m - 0.02], 0.02, [k.jit(0.008), 0, k.jit(0.008)]); x = e; } }); },
    earth(k, W, cs, chord, w, h) { k.grid(M(cs[0], 'plaster', { j: 0.01, wear: 0.4 }), 30, 26, (u, v) => [u * w, 0.012 * BldgRig.parts.noise(u * 9, v * 9, 3) - 0.004, h * (1 - v)]); range(150, () => { const x = 0.1 + k.rnd() * (w - 0.2), z = 0.1 + k.rnd() * (h - 0.2), a = k.rnd() * PI, l = 0.05 + k.rnd() * 0.06; k.tube(M(tint(cs[1], k.jit(0.14)), 'thatch'), [[x - cos(a) * l, 0.012, z - sin(a) * l], [x + cos(a) * l, 0.018, z + sin(a) * l]], 0.009, { seg: 4, cap: 0 }); }); },
    plates(k, W, cs, chord, w, h) { const c = [w / 2, h / 2], R = w / 2 + 0.4 * U; [[0, 0.55, 1], [0.55, 1.2, 8], [1.2, 1.8, 14], [1.8, R, 18]].forEach(([a, b, n], j) => range(n, i => { const g = 0.011, f = n === 1 ? range2(20, q => [cos(q / 20 * TAU) * (b - g), sin(q / 20 * TAU) * (b - g)]) : [...range2(5, q => [b - g, (i + (q / 4) * (1 - 2 * g / b) + g / b) / n * TAU]), ...range2(3, q => [a + g, (i + 1 - (q / 2)) / n * TAU - (1 - q) * g / max(a, 0.1) * 0.6])].map(([r, t]) => [cos(t) * r, sin(t) * r]); k.at([c[0], 0, c[1]], () => k.plate(M(cs[(i + j) % cs.length], 'metal', { g: 0.45, wear: 0.05, j: 0.03 }), f, 0, 0.05, 0.012), [-PI / 2, 0, 0]); })); },
  };
  const under = (k, W, w, h) => k.box(DARK, [w / 2, -0.1, h / 2], [w, 0.06, h], 0.01);

  // The room under a dome: its panels stand behind, before them only the ring and the ribs, so that one sees in.
  function vault(B) {
    const { b } = B, n = B.wide, c = n / 2 * U, R = c + 0.4 * U, y0 = (b.ring || 0.24) * 1.15, H = b.h * 1.5, dir = lo => B.turn ? [cos(lo), -sin(lo)] : [sin(lo), cos(lo)], P = (la, lo, q = 1) => { const [x, z] = dir(lo); return [c + x * cos(la) * R * q, y0 + sin(la) * H * q, c + z * cos(la) * R * q]; };
    return { c, R, y0, H, dir, P, ROWS: [[0.0, 0.36, 14], [0.36, 0.74, 14], [0.74, 1.1, 10], [1.1, 1.571, 6]], back: lo => { const [x, z] = dir(lo); return (x + z) * Math.SQRT1_2 < 0.05; }, panels: f => { const { ROWS } = vault(B); ROWS.forEach(([a, e, m], r) => range(m, i => { const lo = (i + (r % 2) * 0.5) / m * TAU - PI, d = TAU / m, mid = lo + d / 2; f({ r, a, e, lo, d, mid, glass: (b.glass || []).some(q => q[0] === r && abs(((mid - q[1] + PI * 3) % TAU) - PI) < d / 2) }); })); } };
  }

  // How a room lies on its tiles: its walls, what opens in them, the side and the tile of its door, the corners a round one has not got.
  function lieOf(B) {
    const { turn, D } = B, [w, h] = turn ? [B.deep, B.wide] : [B.wide, B.deep], F = B.dome ? vault(B) : null; return { w, h, F, sides: ['n', 'w', 's', 'e'].map(id => ({ id, ...stand(B, id) })), of: s => B.openings.filter(q => q.side === s.role && !F), side: turn ? 'e' : 's', at: turn ? B.wide - D.u - D.tiles : D.u, gone: (x, y) => F && hypot(x + 0.5 - w / 2, y + 0.5 - h / 2) > w / 2 + 0.05 };
  }

  // ── a room ──────────────────────────────────────────────────────────────
  function room(kind, { seed = 1, turn = 0, building, to, night = false, state = null } = {}) {
    const { row: plain, def } = whose(kind, building), B = read(def, turn), W = night ? { ...dressed(def.world), sky: DUSK } : dressed(def.world), SUN = LandRig.SUN, { D, H } = B, lie = lieOf(B), { w, h, F, sides, of, side, at, gone } = lie, home = state && state.home, row = home ? chosen(plain, def.world, home, F) : plain, peak = F ? F.y0 + F.H * sin(0.74) : max(...['n', 'w'].map(id => { const s = sides.find(q => q.id === id); return topOf(B, s).at(0); })) + 0.3;
    const plan = home ? theirs(schemeOf(plain, B, lie, seed), home, def.world) : furnish(plain, B, lie, chance(seed)), air = row.air || [[0.66, 0.60, 0.56], 1];
    // every window lets the day in: the holes the sun falls through, a soft light at those of the tall walls
    const holes = F ? [] : sides.flatMap(s => of(s).map(q => ({ s, q }))), mid = [w * U / 2, 0, h * U / 2], key = [0, 1, 2].map(i => mid[i] + SUN[i] * 5), px = p => [p[0] / U, p[2] / U, p[1]];
    const lights = [[...px(key), night ? { r: 11, c: [1, 0.72, 0.46], k: 6 * air[1], halo: 0 } : { r: 11, c: [1, 0.95, 0.87], k: 17 * air[1], halo: 0 }], ...holes.filter(({ s, q }) => q.seen && (s.id === 'n' || s.id === 'w')).map(({ s, q }) => [...px(world(s, [q.x, q.y, 0.5])), night ? { r: 2.4, c: [0.4, 0.55, 1], k: 0.35, halo: 0 } : { r: 3, c: [0.82, 0.92, 1], k: 0.55, halo: 0 }]), ...(F ? [[w / 2, h / 2, 1.9, { r: 4, c: W.lamp, k: 1.6, halo: 0 }]] : [])];
    const R = {
      name: row.name, kind, seed: seed % 9973 * 1.37, high: peak, zoom: F ? 1.15 : clamp(390 / ((w + h) * TILE * V.right[0] + 34), 0.78, 1.06), rim: [8, 64, 70], fill: '#120d0b', still: 1, map: range2(h, y => range2(w, x => gone(x, y) ? ' ' : '.').join('')), start: turn ? { x: w - 1, y: at } : { x: at, y: h - 1 }, doors: [{ to, side, at, wide: D.tiles }],
      things: plan.things, hung: plan.hung, lights, stains: [], sun: night ? 0 : 2.1, sunFrom: SUN, ambient: night ? air[0].map((v, i) => v * [0.5, 0.48, 0.62][i]) : air[0], motes: 12, haze: 0, openings: B.openings, building: def.id, tones: [W.wood, W.dark, W.dark].map((s, i) => '#' + tint(s.c, -0.12 * i).toString(16).padStart(6, '0')), pieces: book(W, B, row, state),
      sunAt: p => holes.some(({ s, q }) => { const f = s.rot[1] ? 0 : 2, t = (s.p[f] - p[f]) / SUN[f]; if (t <= 0) return false; const x = p[2 - f] + SUN[2 - f] * t, l = s.rot[1] ? s.p[2] - x : x - s.p[0]; return abs(l - q.x) < q.w / 2 && abs(p[1] + SUN[1] * t - q.y) < q.h / 2; }) ? 0.6 : 0,
      folk: (row.folk || []).map(f => ({ ...f })),
    };
    R.shell = (k, P, things) => shell(k, P, things, B, W, row, { sides, of, F, seed: floor(chance(seed + 77)() * 1e6), side, at });
    R.shade = k => F ? vaultShade(k, F) : shade(k, B, { sides, of, H });
    R.sketch = (poly, block) => sketch(poly, B, W, row, { sides, of, F, w, h, gone, side, at });
    return R;
  }
  function* shell(L, P, things, B, W, row, { sides, of, F, seed, side, at }) {
    const { D, H } = B, post = softOf(B, W) || B.b.wall === 'block' ? softOf(B, W) || W.trim : B.b.wall === 'board' ? trimOf(B, W) : W.beam, w = P.w * U, h = P.h * U; let n = seed; const T = TILE; function* lay(...fs) { const k = kit(++n, null, true); for (const f of fs) { f(k); yield; yield* k.settling(); } yield* L.laying(k); yield; } function* thing(id, foot, low, f) { const from = L.at(); yield* lay(f); things.push({ id, ranges: [[from, L.at()]], low, foot }); }
    const chord = F ? z => { const d = F.R - 0.03, q = sqrt(max(0, d * d - (z - F.c) ** 2)); return [F.c - q, F.c + q]; } : () => [0, w];
    L.foot(0); yield* lay(k => { if (!F) under(k, W, w, h); FLOORS[row.floor[0]](k, W, row.floor.slice(1), chord, w, h); });
    const mouth = sides.find(s => s.id === side), gap = [D.x - D.tiles * U / 2, D.x + D.tiles * U / 2], here = (s, f) => k => k.at(s.p, () => f(k), s.rot), strip = (s, a, b) => { const [p, q] = [s.along(a), s.along(b)].sort((x, y) => x - y); return s.id === 's' ? { x0: p * T, x1: q * T, y0: P.h * T, y1: P.h * T + 12 } : { y0: p * T, y1: q * T, x0: P.w * T, x1: P.w * T + 12 }; };
    if (F) {
      yield* lay(k => { k.lathe(W.shell, [F.c, 0, F.c], [[F.R * 0.99, -0.3], [F.R * 1.03, -0.28], [F.R * 1.03, -0.04], [F.R * 0.99, 0]], { seg: 48 }); k.grid(M(0x4c565a, 'metal'), 8, 40, (u, v) => { const lo = -PI + v * TAU; return F.P(F.back(lo) ? u * 0.74 : 0, lo, 1.02); });
        F.panels(({ r, a, e, lo, d, mid, glass }) => { if (r > 1 || !F.back(mid)) return; const g = 0.02, sty = glass ? daylight(W) : r === 0 && round(mid * 7) % 3 === 0 ? W.accent : k.pick(W.panels); k.grid(sty, 6, 6, (u, v) => { const ed = Math.pow(max(0, 1 - Math.pow(abs(2 * u - 1), 10)), 0.5) * Math.pow(max(0, 1 - Math.pow(abs(2 * v - 1), 10)), 0.5); return F.P(lerp(a + g, e - g, u), lerp(lo + g, lo + d - g, v), 1.012 - 0.03 * ed); }); if (glass) for (const f of [1 / 3, 2 / 3]) k.tube(W.iron, range2(5, j => F.P(lerp(a + g, e - g, j / 4), lerp(lo, lo + d, f), 0.975)), 0.014, { n: 1, seg: 6 }); });
        range(28, i => { const lo = (i + 0.5) / 28 * TAU - PI; if (!F.back(lo)) return; const [x, z] = F.dir(lo); k.at([F.c + x * F.R * 0.985, F.y0 / 2, F.c + z * F.R * 0.985], () => { k.box(W.shell, [0, 0, 0], [TAU * F.R / 28 * 0.98, F.y0, 0.05], 0.015); }, [0, Math.atan2(x, z), 0]); });
        for (const [la, c, r] of [[0, W.accent, 0.04], [0.36, W.iron, 0.02], [0.74, W.shell, 0.055]]) { const pts = range2(33, i => F.P(la, lerp(-PI, PI, i / 32) + (B.turn ? 0 : 0), 0.985)); for (let i = 0; i < 32; i++) if (F.back(lerp(-PI, PI, (i + 0.5) / 32))) k.tube(c, [pts[i], pts[i + 1]], r, { seg: 7, up: [0, 1, 0] }); } });
      const m = 28, half = D.tiles * U / 2 / F.R + 0.05; for (let i = 0; i < m; i += 2) { const los = [i, i + 1].map(j => (j + 0.5) / m * TAU - PI).filter(lo => !F.back(lo) && abs(lo) > half); if (!los.length) continue; const q = los.map(lo => F.dir(lo).map(v => (F.c + v * F.R) / U * T)), box = { x0: min(...q.map(p => p[0])) - 14, x1: max(...q.map(p => p[0])) + 14, y0: min(...q.map(p => p[1])) - 14, y1: max(...q.map(p => p[1])) + 14 }; yield* thing('wall', box, 1, k => los.forEach(lo => { const [x, z] = F.dir(lo); k.at([F.c + x * F.R, 0, F.c + z * F.R], () => { k.box(W.shell, [0, F.y0 / 2, 0], [TAU * F.R / m * 1.0, F.y0, 0.1], 0.02); k.box(W.accent, [0, F.y0, 0], [TAU * F.R / m * 1.01, 0.05, 0.13], 0.016); k.box(W.iron, [0, F.y0 * 0.5, 0.055], [0.05, F.y0 * 0.7, 0.02], 0.01); }, [0, Math.atan2(x, z), 0]); })); }
      const panes = []; F.panels(q => panes.push(q)); for (const { r, a, e, lo, d, glass, mid } of panes) { if (!glass || F.back(mid)) continue; const [x, z] = F.dir(mid), X = (F.c + x * F.R * 0.8) / U * T, Y = (F.c + z * F.R * 0.8) / U * T; if (r === 1) yield* thing('window', { x0: X - 10, y0: Y - 10, x1: X + 10, y1: Y + 10 }, 0, k => { for (const q of [lo + 0.02, lo + d - 0.02]) k.tube(W.shell, range2(6, j => F.P(lerp(-0.02, e, j / 5), q, 1)), 0.042, { n: 1, seg: 7 }); for (const la of [a, e]) k.tube(W.shell, range2(5, j => F.P(la, lerp(lo + 0.02, lo + d - 0.02, j / 4), 1)), 0.042, { n: 1, seg: 7 }); for (const f of [1 / 3, 2 / 3]) k.tube(W.iron, range2(5, j => F.P(lerp(a, e, j / 4), lerp(lo, lo + d, f), 1)), 0.02, { n: 1, seg: 6 }); }); }
    } else {
      for (const s of sides) if (s.id === 'n' || s.id === 'w') { const own = of(s).filter(q => !q.aloft); yield* lay(here(s, k => tall(k, B, W, s, own, row)), ...own.map(q => here(s, k => windowAt(k, W, { ...q, s: q.shape === 'square' ? null : q.shape, glass: daylight(W), lit: 0, b: STILE }, OUT[B.b.wall] || 0)))); }
      yield* lay(k => { const y = B.high; k.box(post, [0.03, y / 2, 0.03], [0.17, y, 0.17], 0.025); for (const [x, z] of [[w, 0], [0, h]]) k.box(post, [x, y / 2, z], [0.17, y, 0.17], 0.025); }); const s0 = sides.find(s => s.id === 's'), s1 = sides.find(s => s.id === 'e');
      for (const s of [s0, s1]) { const stone = B.tower && W.towers, E = s.L / 2, cuts = s === mouth ? [[-E, gap[0]], [gap[1], E]] : [[-E, E]]; for (const [a, b] of cuts) { const t = !stone ? b : s === mouth ? clamp(B.tower[0], a, b) : s.role === 'right' ? a + (b - a) * 0.55 : b; yield* thing('wall', strip(s, a, b), 1, here(s, k => { low(k, B, W, a + (a === gap[1] && 0.04), t); if (t < b) low(k, B, W, t, b, stone); })); } for (const q of of(s)) if (q.seen) yield* thing('window', strip(s, q.x - q.w / 2, q.x + q.w / 2), 0, here(s, k => k.at([0, 0, THICK / 2], () => sash(k, W, q)))); }
      yield* lay(k => { k.box(post, [w + THICK / 2, LOW / 2 - 0.1, h + THICK / 2], [0.2, LOW + 0.3, 0.2], 0.03); });
    }
    // the door, a step before it, and the dark
    const d = F ? F.R - F.c + 0.0 : 0.02; yield* lay(here(mouth, k => { const g = D.tiles * U; k.box(W.step || W.stone, [D.x, -0.05, d + 0.3], [g + 0.12, 0.1, 0.62], 0.03, null, 2); k.box(W.step || W.stone, [D.x, -0.14, d + 0.62], [g + 0.12, 0.1, 0.4], 0.03, null, 2); if (F) k.box(W.shell, [D.x, -0.04, (d - 0.02) / 2], [g, 0.05, d + 0.1], 0.01); }));
    yield* thing('gate', strip(mouth, ...gap), 0, here(mouth, k => k.at([D.x, 0, d], () => gate(k, W, { ...D, w: B.def.door.s === 'airlock' ? D.w : D.tiles * U - 0.1, h: D.h * (D.tiles > 1 ? 1.12 : 1.02) }, { turn: B.turn }))));
  }
  // Walls and roof as the sun meets them, never seen: light comes in where the windows are, and nowhere else.
  function shade(k, B, { sides, of, H }) {
    const top = max(...sides.map(s => topOf(B, s).at(0))) + 0.4, flat = p => k.flat(p, [0, 1, 0], HallLight.MAT.hole);
    for (const s of sides) { const hs = of(s).map(q => [q.x - q.w / 2, q.x + q.w / 2, q.y - q.h / 2, q.y + q.h / 2]), cut = (a, b, i) => [...new Set([a, b, ...hs.flatMap(q => [q[i], q[i + 1]])])].filter(v => v >= a && v <= b).sort((p, q) => p - q), X = cut(-s.L / 2, s.L / 2, 0), Y = cut(0, top, 2); for (let i = 0; i + 1 < X.length; i++) for (let j = 0; j + 1 < Y.length; j++) { const x = (X[i] + X[i + 1]) / 2, y = (Y[j] + Y[j + 1]) / 2; if (hs.some(q => x > q[0] && x < q[1] && y > q[2] && y < q[3])) continue; flat([[X[i], Y[j]], [X[i + 1], Y[j]], [X[i + 1], Y[j + 1]], [X[i], Y[j + 1]]].map(([a, b]) => world(s, [a, b, s.id === 's' || s.id === 'e' ? THICK : -0.1]))); } }
    const w = sides[0].L, h = sides[1].L; flat([[-0.2, top, -0.2], [w + 0.2, top, -0.2], [w + 0.2, top, h + 0.2], [-0.2, top, h + 0.2]]);
  }
  function vaultShade(k, F) { const flat = p => k.flat(p, [0, 1, 0], HallLight.MAT.hole); F.panels(({ a, e, lo, d, glass }) => { if (!glass) for (let i = 0; i < 2; i++) flat([F.P(a, lo + d * i / 2, 1.05), F.P(a, lo + d * (i + 1) / 2, 1.05), F.P(e, lo + d * (i + 1) / 2, 1.05), F.P(e, lo + d * i / 2, 1.05)]); }); for (let i = 0; i < 28; i++) { const [p, q] = [i, i + 1].map(j => F.P(0, j / 28 * TAU, 1.05)); flat([[p[0], 0, p[2]], [q[0], 0, q[2]], q, p]); } }

  // The same in flat colours, at once: floor, tall walls with their windows, what is left of the near ones, the doorway.
  function sketch(poly, B, W, row, { sides, of, F, w, h, gone, side, at }) {
    const hue = (c, t = 0) => '#' + tint(c, t).toString(16).padStart(6, '0'), skin = B.b.c || (W.blocks || W.logs && B.b.wall === 'log' && W.logs || [W.wall])[0], cs = row.floor.slice(1).filter(c => typeof c === 'number');
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!gone(x, y)) poly([[x, y, 0], [x + 1, y, 0], [x + 1, y + 1, 0], [x, y + 1, 0]], hue(cs[(x + y) % (row.floor[0] === 'tiles' ? 2 : 1)], -0.12));
    if (F) { F.panels(({ r, a, e, lo, d, mid, glass }) => { if (r < 2 && F.back(mid)) poly([[a, lo], [a, lo + d], [e, lo + d], [e, lo]].map(([la, l]) => { const p = F.P(r ? la : max(la, 0), l); return [p[0] / U, p[2] / U, r || la ? p[1] : 0]; }), glass ? hue(W.sky) : hue(W.panels[0].c, r ? -0.2 : -0.28)); }); }
    else for (const s of sides) { const to = (x, y) => s.id === 'n' ? [s.along(x), 0, y] : [0, s.along(x), y]; if (s.id !== 'n' && s.id !== 'w') continue; const t = topOf(B, s), E = s.L / 2; poly([to(-E, 0), to(E, 0), ...range2(9, i => to(E - i / 8 * 2 * E, t.at(E - i / 8 * 2 * E)))], hue(skin.c, s.id === 'n' ? -0.16 : -0.3)); for (const q of of(s)) poly([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => to(q.x + a * q.w / 2, q.y + b * q.h / 2)), hue(W.sky)); }
    const q = side === 's' ? (i, o, z) => [at + i, h + o, z] : (i, o, z) => [w + o, at + i, z], n = B.D.tiles; if (!F) { poly([[0, h, LOW], [w, h, LOW], [w, h, -0.3], [0, h, -0.3]], hue(skin.c, -0.3)); poly([[w, 0, LOW], [w, h, LOW], [w, h, -0.3], [w, 0, -0.3]], hue(skin.c, -0.42)); } poly([q(0, 0, 0), q(n, 0, 0), q(n, 1, 0), q(0, 1, 0)], '#241a14');
  }

  // ── what stands in it ───────────────────────────────────────────────────
  // The pieces as hall_rig.js wants them, in this building's materials.
  function book(W, B, row, state) {
    const out = {}, more = { h: B.H, stone: B.stone, stripes: row.stripes, ...state }; for (const id in PIECES) { const P = PIECES[id], run = function* (f, L, o, s) { const k = kit(floor(s * 1e6) + 7, null, true), lit = o.mine ? { ...L, lamp: (...q) => { if (L.out.lamps.length < o.mine) L.lamp(...q); } } : L; f(k, W, { ...more, ...o }, lit); yield; yield* k.settling(); if (o.out) for (let i = 0; i < k.pos.length; i += 3) { k.pos[i + 1] += o.up; k.pos[i + 2] += o.out; } yield* L.laying(k); }; out[id] = { ...P, *making(L, o, s) { if (typeof P.make === 'function') return yield* run(P.make, L, o, s); for (const part in P.make) { L.part(part); yield* run(P.make[part], L, o, s); } } }; } return out;
  }
  // What the floor of a room says to whatever is put on it: panes, the windows of the tall walls; way(x, y), kept free before the door; the
  // tiles a piece covers and those it is used from; sill(s, c): how high it may be there before it hides a window.
  function ground(B, { w, h, side, at, S, of }) {
    const panes = ['n', 'w'].flatMap(id => of(S(id)).filter(q => q.seen).map(q => { const [a, b] = [S(id).along(q.x - q.w / 2 - 0.1), S(id).along(q.x + q.w / 2 + 0.1)].sort((x, y) => x - y); return { id, a, b, sill: q.y - q.h / 2 }; }));
    return { panes, way: (x, y) => side === 's' ? x >= at && x < at + B.D.tiles && y >= h - 2 : y >= at && y < at + B.D.tiles && x >= w - 2, first: side === 's' ? [at, h - 1] : [w - 1, at],
      cells: (P, [x, y, t]) => { const [a, b] = t ? [P.size[1], P.size[0]] : P.size; return range2(a * b, i => [x + i % a, y + floor(i / a)]); }, uses: (P, [x, y, t]) => (P.use || []).map(([a, b]) => t ? [x + b, y + P.size[0] - 1 - a] : [x + a, y + b]),
      sill: (s, c) => min(9, ...panes.filter(q => (q.id === 'n' ? s[1] === 0 : s[0] === 0) && c.some(([x, y]) => { const v = q.id === 'n' ? (y ? -9 : x) : (x ? -9 : y); return v + 1 > q.a && v < q.b; })).map(q => q.sill)) };
  }
  // Puts the row's pieces where there is room: what has to be there first, then so many of the rest. Every free tile can be walked to
  // from the door, whatever is used can be stood at, and nothing tall stands before a window.
  function furnish(row, B, { w, h, gone, side, at, sides, of }, rnd) {
    const mix = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }, S = id => sides.find(s => s.id === id), back = B.turn ? 'w' : 'n', { panes, way, first, cells, uses, sill } = ground(B, { w, h, side, at, S, of });
    const far = ([x, y]) => hypot(x + 0.5 - w * 0.5, y + 0.5 - h * 0.5), spots = (P, where) => { const [a, b] = P.size, out = [], on = id => { if (id === 'n') for (let x = 0; x <= w - a; x++) out.push([x, 0, 0]); else for (let y = 0; y <= h - a; y++) out.push([0, y, 1]); };
      if (where === 'fire' && !B.dome) { const f = B.flue === undefined ? 1 : B.flue, x = clamp(round((back === 'n' ? f : h - f) - a / 2), 0, (back === 'n' ? w : h) - a); return [[x, 0]].map(([p]) => back === 'n' ? [p, 0, 0] : [0, p, 1]); }
      if (where === 'back' || where === 'wall' || where === 'row' || where === 'fire') on(back); if (where === 'side' || where === 'wall' || where === 'fire') on(back === 'n' ? 'w' : 'n'); if (where === 'near') { for (let x = 1; x <= w - a; x++) out.push([x, h - b, 0]); for (let y = 1; y <= h - a; y++) out.push([w - b, y, 1]); } if (where === 'mid' || where === 'heart') for (const t of [0, 1]) for (let x = 1; x <= w - (t ? b : a); x++) for (let y = 1; y <= h - (t ? a : b); y++) if (x + (t ? b : a) < w || y + (t ? a : b) < h) out.push([x, y, t]);
      return where === 'row' ? out : where === 'heart' ? out.sort((a, b) => far(a) - far(b)) : mix(out); };
    for (let go = 0; go < 60; go++) {
      const held = new Set(), things = [], key = (x, y) => x + y * w, free = (x, y) => x >= 0 && y >= 0 && x < w && y < h && !gone(x, y) && !held.has(key(x, y));
      const sound = () => { const seen = new Set([key(...first)]), todo = [first]; for (const [x, y] of todo) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (free(x + a, y + b) && !seen.has(key(x + a, y + b))) { seen.add(key(x + a, y + b)); todo.push([x + a, y + b]); } let n = 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) n += free(x, y); return n === seen.size && n >= w * h * 0.36 && things.every(t => !t.act || uses(t.P, t.at).some(q => free(...q))); };
      const put = ([name, where, o = {}]) => { const P = PIECES[name]; for (const s of spots(P, where)) { const c = cells(P, s); if (c.some(([x, y]) => !free(x, y) || way(x, y))) continue; if ((P.high || 1) > sill(s, c)) continue;
        for (const q of c) held.add(key(...q)); things.push({ name, P, at: s, act: o.act, o }); if (sound()) return true; things.pop(); for (const q of c) held.delete(key(...q)); } return false; };
      if (!row.stands.every(put)) continue; const [least, most, ...pool] = row.some, want = least + floor(rnd() * (most - least + 1)); let n = 0; for (const q of mix(pool)) if (n < want && put(q)) n++; if (n < least && go < 40) continue;
      const list = things.map(({ name, at: [x, y, t], o }) => [name, x, y, { ...o, turn: t }]); if (row.rug) { const P = PIECES[row.rug], all = [0, 1].flatMap(t => { const [a, b] = t ? [P.size[1], P.size[0]] : P.size; return range2((w - a + 1) * (h - b + 1), i => [i % (w - a + 1), floor(i / (w - a + 1)), t]); }).map(s => [s, cells(P, s).filter(q => free(...q)).length, rnd()]).filter(q => q[1] >= P.size[0] * P.size[1] - 2).sort((a, b) => b[1] - a[1] || a[2] - b[2]); if (all.length) { const [x, y, t] = all[0][0]; list.push([row.rug, x, y, { turn: t }]); } }
      return { things: list, hung: hang(row, B, { w, h, S, panes, things, cells }, rnd, mix) };
    }
    throw Error('no way to furnish ' + row.name);
  }
  // ── the player's own things ─────────────────────────────────────────────
  // A house to furnish (INTERIORS[kind].size) has places. What stood there by chance keeps its spot, which becomes one of them; the others are
  // looked for once, so that with all of them taken, or any of them, the bed, the chest, the hearth and the door are still reached from
  // wherever one can stand; behind others an empty place may be a corner nobody gets to. A place: { id, kind: 'small' | 'large', x, y, turn, wide: tiles along the wall, rest: which of them a narrow thing takes,
  // top: how high it may be, hides: the places on the wall behind it that a tall thing would cover } or { id, kind: 'wall', side: 'n' | 'w', along, out, up: off the wall, before a chimney }.
  const schemes = {};
  const schemeOf = (...a) => { const job = scheming(...a); for (;;) { const r = job.next(); if (r.done) return r.value; } };
  function* scheming(row, B, lie, seed) {                            // yields between its tries and returns the scheme
    const key = [B.def.as || B.def.id.split('|')[0], B.def.world, row.size, B.turn, seed].join(); if (schemes[key]) return schemes[key]; yield; const base = furnish(row, B, lie, chance(seed)); yield;
    const { w, h, gone, side, at, sides, of } = lie, S = id => sides.find(s => s.id === id), G = ground(B, { w, h, side, at, S, of }), [many, big] = FURNISHING.SIZES[row.size - 1], n = row.stands.length, fixed = base.things.slice(0, n).map(([name, x, y, o]) => ({ P: PIECES[name], name, at: [x, y, o.turn], act: o.act })), loose = base.things.slice(n).filter(t => !PIECES[t[0]].flat), num = (x, y) => x + y * w;
    const own = new Set(fixed.flatMap(t => G.cells(t.P, t.at).map(q => num(...q)))), HIGH = 1.45, NEAR = 1.05, cellsOf = q => range2(q.wide, i => q.turn ? [q.x, q.y + i] : [q.x + i, q.y]), before = (id, cells, v) => cells.some(([x, y]) => id === 'n' ? !y && v > x - 0.35 && v < x + 1.35 : !x && v > y - 0.35 && v < y + 1.35), towers = fixed.filter(t => t.P.high > TALL).map(t => G.cells(t.P, t.at));
    const attempt = rnd => {
      const floor_ = [], walls_ = [], mix = l => l.map(q => [rnd(), q]).sort((a, b) => a[0] - b[0]).map(q => q[1]);
      const sound = () => { const held = new Set([...own, ...floor_.flatMap(q => cellsOf(q).map(c => num(...c)))]), free = (x, y) => x >= 0 && y >= 0 && x < w && y < h && !gone(x, y) && !held.has(num(x, y)), seen = new Set([num(...G.first)]), todo = [G.first], round_ = (x, y) => [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]; for (const [x, y] of todo) for (const q of round_(x, y)) if (free(...q) && !seen.has(num(...q))) { seen.add(num(...q)); todo.push(q); }
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (free(x, y) && !seen.has(num(x, y))) return false; return fixed.every(t => !t.act || G.uses(t.P, t.at).some(q => free(...q))); };
      const taken = c => own.has(num(...c)) || floor_.some(q => cellsOf(q).some(p => p[0] === c[0] && p[1] === c[1])), put = (q, test = 1) => { const c = cellsOf(q); if (test && c.some(([x, y]) => x < 0 || y < 0 || x >= w || y >= h || gone(x, y) || G.way(x, y) || taken([x, y]))) return false; q.top = min(G.sill([q.x, q.y], c), q.x && q.y ? NEAR : 9); if (test && q.top < (q.least || 0.8)) return false; floor_.push(q); if (!test || sound()) return true; floor_.pop(); return false; };
      const hearth = fixed.find(t => t.name === 'hearth'); if (hearth && !B.dome) walls_.push({ kind: 'wall', side: hearth.at[2] ? 'w' : 'n', along: hearth.at[hearth.at[2] ? 1 : 0] + 1, out: 0.5, up: 0.12 });
      for (const [name, along, id] of base.hung.slice(1)) walls_.push({ kind: 'wall', side: id, along, from: name });
      const large = () => floor_.filter(q => q.kind === 'large').length; for (const [name, x, y, o] of loose) put({ kind: FURNISHING.THINGS[name].kind === 'large' || (!x && o.turn || !y && !o.turn) && large() < big && rnd() > 0.4 ? 'large' : 'small', x, y, turn: o.turn, wide: 1, rest: 0, from: name }, 0);
      const edge = wide => mix([...range2(w - wide + 1, x => [x, 0, 0]), ...range2(h - wide + 1, y => [0, y, 1])]);
      for (const q of floor_.slice()) if (q.kind === 'large' && rnd() > 0.3) { const i = floor_.indexOf(q); floor_.splice(i, 1); let ok = false; for (const back of mix([0, 1])) { if (ok) break; const p = { ...q, x: q.x - (q.turn ? 0 : back), y: q.y - (q.turn ? back : 0), wide: 2, rest: back }; if ((q.turn ? q.x : q.y) === 0) ok = put(p); } if (!ok) floor_.push(q); }
      for (const [wide, least] of [[2, HIGH], ...mix([[1, HIGH], [2, 0.8]]), [1, 0.8]]) for (const [x, y, turn] of edge(wide)) { if (large() >= big) break; put({ kind: 'large', x, y, turn, wide, least, rest: 0 }); }
      const clear = (id, v, off, thick) => v > 0.55 && v < (id === 'n' ? w : h) - 0.55 && !G.panes.some(q => q.id === id && v > q.a - off && v < q.b + off) && ![...towers, ...thick].some(c => before(id, c, v)) && ![...walls_, { side: base.hung.length && base.hung[0][2], along: base.hung.length && base.hung[0][1] }].some(q => q.side === id && abs(q.along - v) < off + 0.4);
      const hang = (most, ...how) => { if (!B.dome) for (const [id, v] of mix(['n', 'w'].flatMap(id => range2((id === 'n' ? w : h) * 4 - 3, i => [id, (i + 2) / 4])))) if (walls_.length < most() && clear(id, v, ...how)) walls_.push({ kind: 'wall', side: id, along: v }); }; hang(() => many / 2, 0.6, floor_.filter(q => q.kind === 'large' && q.top > TALL).map(cellsOf));
      for (const wide of [2, 1]) for (const [x, y] of mix(range2(w * h, i => [i % w, floor(i / w)]))) { if (large() >= big || wide > 1 && floor_.some(q => q.wide > 1)) break; if (x && y) put({ kind: 'large', x, y, turn: +(x === w - 1), wide, rest: 0 }); }
      const mid = [w / 2, h / 2], rim = mix(range2(w * h, i => [i % w, floor(i / w)])).map(([x, y]) => [max(abs(x + 0.5 - mid[0]) / w, abs(y + 0.5 - mid[1]) / h) + rnd() * 0.12, x, y]).sort((a, b) => b[0] - a[0]);
      for (const [, x, y] of rim) { if (floor_.length - large() + walls_.length >= many) break; put({ kind: 'small', x, y, turn: +(y > 0 && (x === 0 || x === w - 1)), wide: 1, rest: 0 }); }
      hang(() => many - floor_.length + large(), 0.32, []);           // where there is no other room: behind a large thing, if that is not tall
      const small = floor_.length - large() + walls_.length; return { floor_, walls_, score: small * 10 + large() * 10 + 2 * walls_.length + 8 * min(2, floor_.filter(q => q.top >= HIGH && q.kind === 'large').length) + 14 * floor_.some(q => q.wide > 1), full: small >= many && large() >= big, fine: small >= many && large() >= big && floor_.some(q => q.wide > 1) && floor_.some(q => q.kind === 'large' && q.top >= HIGH) };
    };
    let best = null; for (let i = 0; i < 60 && !(best && best.fine); i++) { const q = attempt(chance(seed * 131 + i)); if (!best || q.score > best.score) best = q; yield; }
    const places = {}, starts = {}, all = [...best.floor_, ...best.walls_], count = { small: 0, large: 0, wall: 0 }; for (const q of all) { const { from, least, ...rest } = q, id = q.kind[0] + count[q.kind]++; places[id] = { id, ...rest }; if (from) starts[id] = [from, 0, 0]; }
    for (const p of Object.values(places)) if (p.kind === 'large') p.hides = Object.values(places).filter(q => q.kind === 'wall' && !q.out && before(q.side, cellsOf(p), q.along)).map(q => q.id);
    return schemes[key] = { places, starts, full: best.full, size: [w, h], flat: base.things.slice(n).filter(t => PIECES[t[0]].flat), fixed: base.things.slice(0, n), lamp: base.hung.slice(0, 1), dome: B.dome,
      rug(name) { const P = PIECES[name], was = base.things.slice(n).find(t => PIECES[t[0]].flat); if (was && PIECES[was[0]].size + '' === P.size + '') return was.slice(1, 3).concat(was[3].turn); const c = was ? [was[1] + PIECES[was[0]].size[was[3].turn ? 1 : 0] / 2, was[2] + PIECES[was[0]].size[was[3].turn ? 0 : 1] / 2] : [w / 2, h / 2]; let top = null;
        for (const t of [0, 1]) { const [a, b] = t ? [P.size[1], P.size[0]] : P.size; for (let y = 0; y <= h - b; y++) for (let x = 0; x <= w - a; x++) { const bad = G.cells(P, [x, y, t]).filter(q => own.has(num(...q)) || gone(...q)).length, v = bad * 9 + hypot(x + a / 2 - c[0], y + b / 2 - c[1]); if (!top || v < top[0]) top = [v, x, y, t]; } } return top.slice(1); } };
  }
  // The places of a house, what stood in them when nobody had chosen yet, and whether there is a wall for curtains and pictures:
  // { places: { id: place }, starts: { id: [thing, 0, 0] }, full: as many as FURNISHING.SIZES says, dome }.
  const asked = (kind, { seed = 1, turn = 0, building } = {}) => { const { row, def } = whose(kind, building), B = read(def, turn); return [row, B, lieOf(B), seed]; }, places = (...a) => schemeOf(...asked(...a));
  // The same looked for a little at a time, before anybody asks for them.
  const scout = (...a) => scheming(...asked(...a));
  const pieceOf = id => PIECES[FURNISHING.THINGS[id].piece || id];
  const TALL = 0.95, isTall = q => !!q && !!FURNISHING.THINGS[q[0]] && (pieceOf(q[0]).high || 0) > TALL;
  // Can the thing stand or hang at that place of the scheme, with what is at the others?
  function fits(scheme, at, place, id) {
    const T = FURNISHING.THINGS[id], p = scheme.places[place]; if (!T || !p) return false; if (T.kind === 'wall' || p.kind === 'wall') return T.kind === p.kind && !Object.values(scheme.places).some(q => q.hides && q.hides.includes(place) && isTall(at[q.id]));
    const P = pieceOf(id); return (p.kind === 'large' || T.kind === 'small') && P.size[0] <= p.wide && (P.high || 1) <= p.top && !(isTall([id]) && p.hides && p.hides.some(q => at[q]));
  }
  // Where a place is in its room, back corner to front corner 0 to 1, and how high.
  const lies = ({ size: [w, h] }, p) => p.kind !== 'wall' ? [(p.x + (p.turn ? 1 : p.wide) / 2) / w, (p.y + (p.turn ? p.wide : 1) / 2) / h, 0] : p.side === 'n' ? [p.along / w, 0, 1] : [0, p.along / h, 1];
  // What was chosen in one house, in another. from: the places of the house it stood in, if that was another: then each thing goes to the nearest
  // place that fits, the large ones first. Else whatever has no place any more takes the first that fits. What finds none waits in the box.
  function settle(scheme, home, from) {
    const at = {}, box = [...home.box || []], left = [], all = Object.values(scheme.places); for (const id in home.at) { const q = home.at[id]; if (FURNISHING.PRICE[id] || !from && fits(scheme, at, id, q[0])) at[id] = q; else left.push([q, from && from.places[id]]); }
    const bulk = ([q]) => FURNISHING.THINGS[q[0]].kind === 'large' ? pieceOf(q[0]).size[0] + isTall(q) / 2 : 0; if (from) left.sort((a, b) => bulk(b) - bulk(a));
    for (const [q, was] of left) { const can = all.filter(p => !at[p.id] && fits(scheme, at, p.id, q[0])), far = p => (p.kind === was.kind ? 0 : 2) + hypot(...lies(scheme, p).map((v, i) => v - lies(from, was)[i])), p = was ? can.sort((a, b) => far(a) - far(b))[0] : can[0]; if (p) at[p.id] = q; else box.push(q); } return { at, box };
  }
  // The row as the player has it: floor and curtains.
  function chosen(row, world, home, F) {
    const { at } = home, floor_ = at.floor && FURNISHING.FLOORS[world][at.floor[0]], cur = at.curtains && FURNISHING.CURTAINS[world][at.curtains[0]]; return { ...row, ...(floor_ ? { floor: [F ? 'plates' : floor_[1], ...floor_.slice(2)] } : null), ...(cur ? { curtains: cur.slice(1) } : null) };
  }
  // The things of the row that never move, and the player's own.
  function theirs(scheme, home, world) {
    const LIT = HallLight.MAXL - 8, things = scheme.fixed.slice(), hung = scheme.lamp.slice(), rug = home.at.rug && FURNISHING.RUGS[world][home.at.rug[0]];
    for (const id in scheme.places) { const q = home.at[id], p = scheme.places[id]; if (!q || !fits(scheme, home.at, id, q[0])) continue; const name = FURNISHING.THINGS[q[0]].piece || q[0], o = { mine: LIT, of: q[3] }; if (p.kind === 'wall') { hung.push([name, p.along, p.side, { ...o, out: p.out, up: p.up }]); continue; } const i = pieceOf(q[0]).size[0] < p.wide ? p.rest : 0; things.push([name, p.x + (p.turn ? 0 : i), p.y + (p.turn ? i : 0), { ...o, turn: p.turn }]); }
    if (rug) { const [x, y, t] = scheme.rug(rug[1]); things.push([rug[1], x, y, { turn: t, c: rug.slice(2) }]); } else things.push(...scheme.flat); return { things, hung };
  }
  // On the walls: a lamp, and what else the row hangs there, clear of windows, corners and whatever tall stands below.
  function hang(row, B, { w, h, S, panes, things, cells }, rnd, mix) {
    if (B.dome) return []; const out = [], tallAt = (id, v) => things.some(t => t.P.high > 0.95 && cells(t.P, t.at).some(([x, y]) => id === 'n' ? !y && v > x - 0.35 && v < x + 1.35 : !x && v > y - 0.35 && v < y + 1.35)), room = (id, v) => v > 0.6 && v < (id === 'n' ? w : h) - 0.6 && !panes.some(q => q.id === id && v > q.a - 0.75 && v < q.b + 0.75) && !tallAt(id, v) && !out.some(q => q[2] === id && abs(q[1] - v) < 1.15);
    const spots = mix(['n', 'w'].flatMap(id => range2((id === 'n' ? w : h) * 2 - 1, i => [id, (i + 1) / 2]))), [least, most, ...pool] = row.hung, want = least + floor(rnd() * (most - least + 1)); for (const name of ['lampwall', ...mix(pool)]) { if (out.length > want) break; const s = spots.find(([id, v]) => room(id, v)); if (s) out.push([name, s[1], s[0]]); } return out;
  }
  return { room, outside, places, scout, fits, settle, KINDS: Object.keys(INTERIORS) };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = InsideRig;
