// land_caves.js — caves, old halls and wrecks dug from a seed, and how they lie on open land. Pure: no DOM, no world state.
// overworld.js walks in them. The kinds are data: content/caves.js.
//
//   dig(K, rnd, key, ent)   one level of the kind K behind the door `ent` (its id in the save, door_cave1) of the world `key`:
//     { w, h, open: 1 for each tile one can stand on, ex, ey: the tile inside the way out, rooms, deep: the middle of the room farthest in,
//       things: [{ what: 'lantern' | 'chest' | 'records' | 'core' | 'node', x, y, id, name, node, look: 0..1, which rock it is }] }
//     The same numbers give the same place and the same ids for ever: they are in every save.
//   area(...)               the same place as an area of land_areas.js. Its things have a `find` with the id they have in the save
//   join(L, key, doors, rng, kept)   the layout L with everything that lies behind its doors: a copy, for one stay on the world.
//     doors: [{ id, ikind, area, x, y, piece, turn, seed }], where each door stands now and the seed of what is behind it
//     A door one walks through (its piece can be walked on) takes one in; every other is asked first (asks), as is a way down.
//     What is found in a cave made by hand (an area with an ikind) gets its id here, the way today's caves name it.
//     L.caves[kind] is what a world does otherwise there: { earth, grows, walls, rule }
//
//   rule   what a cave does by itself, for one made by hand as well (def.rule): its own data and one function tick(q), called with every
//          step of whoever is in it. q: { R the rule, t seconds since one came in, dt, hour, x, y the hero in tiles, go: [x, y] his step
//          -1..1, which may be changed, stand: { name: [piece, x, y, { kind }] } what the rule has standing there, which may be changed
//          and shuts the way if the piece does, mem: {} its own memory for this stay, say(text), ground(x, y), free(x, y): what a tile is, and
//          whether one can stand on it, halt: set to 1, the walk that was ordered is over, glide: 1 while he moves without his feet }. Nothing is ever set on the hero.
//          An area under the sky may have one as well.
const LandCaves = (() => {
  'use strict';
  const range = (n, f) => Array.from({ length: n }, (_, i) => f(i)), NAMES = { ore: 'Ore', crystal: 'Crystal', rubble: 'Rubble' };

  function dig(K, rnd, key, ent) {
    const [w, h] = K.size, open = new Uint8Array(w * h), at = (x, y) => y * w + x, rooms = [], ex = w >> 1, ey = h - 3;
    const carve = r => { for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) if (x > 0 && y > 0 && x < w - 1 && y < h - 1) open[at(x, y)] = 1; rooms.push(r); };
    carve({ x0: ex - 2, y0: ey - 2, x1: ex + 2, y1: ey, cx: ex, cy: ey - 1 });
    for (let i = 0, tries = 0; i < 6 && tries < 120; tries++) {
      const rw = 3 + Math.floor(rnd() * 5), rh = 2 + Math.floor(rnd() * 4), x0 = 2 + Math.floor(rnd() * (w - 5 - rw)), y0 = 2 + Math.floor(rnd() * (h - 8 - rh)), r = { x0, y0, x1: x0 + rw, y1: y0 + rh, cx: x0 + (rw >> 1), cy: y0 + (rh >> 1) };
      if (rooms.some(o => !(r.x1 + 1 < o.x0 || r.x0 - 1 > o.x1 || r.y1 + 1 < o.y0 || r.y0 - 1 > o.y1))) continue; carve(r); i++;
    }
    const plugs = [], corr = new Set();                                // corridors; what stops up the long ones
    for (let i = 1; i < rooms.length; i++) {
      let best = 0, bd = 1e9; for (let j = 0; j < i; j++) { const d = Math.abs(rooms[j].cx - rooms[i].cx) + Math.abs(rooms[j].cy - rooms[i].cy); if (d < bd) { bd = d; best = j; } }
      const a = rooms[i], b = rooms[best], tiles = []; let x = a.cx, y = a.cy; const step = () => { if (!open[at(x, y)]) { open[at(x, y)] = 1; tiles.push([x, y]); corr.add(at(x, y)); } };
      const across = () => { while (x !== b.cx) { x += Math.sign(b.cx - x); step(); } }, along = () => { while (y !== b.cy) { y += Math.sign(b.cy - y); step(); } }; if (rnd() < 0.5) { across(); along(); } else { along(); across(); }
      if (tiles.length > 4 && rnd() < 0.65) plugs.push(tiles[tiles.length >> 1]);
    }
    const things = [], taken = new Set([at(ex, ey), at(ex, ey - 1)]), add = (what, x, y, o) => { things.push({ what, x, y, ...o }); taken.add(at(x, y)); }, free = ([x, y]) => !taken.has(at(x, y));
    // Its own spots first; where corridors take all of them, whatever is free in that room off its middle.
    const place = (what, r, spots, o) => { const c = spots.find(free) || range((r.x1 - r.x0 + 1) * (r.y1 - r.y0 + 1), i => [r.x0 + i % (r.x1 - r.x0 + 1), r.y0 + Math.floor(i / (r.x1 - r.x0 + 1))]).find(q => free(q) && (Math.abs(q[0] - r.cx) > 1 || Math.abs(q[1] - r.cy) > 1)); if (c) add(what, ...c, o); };
    // Nothing that stays for good may stand where a corridor comes into a room.
    for (const r of rooms) for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => corr.has(at(x + a, y + b)))) taken.add(at(x, y));
    const dist = r => Math.abs(r.cx - ex) + Math.abs(r.cy - ey), far = rooms.slice(1).sort((a, b) => dist(b) - dist(a)), node = (n, x, y) => add('node', x, y, { id: 'i_' + ent + '_' + x + '_' + y, node: n, name: NAMES[n], look: n === 'crystal' ? 0 : rnd() });
    for (const r of rooms) place('lantern', r, [[r.x0, r.y0], [r.x1, r.y0], [r.cx, r.y0], [r.x0, r.y1]], { id: 'lt_' + r.cx + '_' + r.cy });
    far.slice(0, K.chests).forEach((r, n) => place('chest', r, [[r.x1, r.y1], [r.x0, r.y1], [r.x1, r.y0]], { id: 'x_' + key + '_' + ent + '_' + n, name: 'Chest' }));
    if (K.shrine && far.length > 1) { const r = far[1]; place('records', r, [[r.x0, r.y0 + 1], [r.x1, r.y0 + 1], [r.x0, r.y0]], { id: 'sh_' + ent, name: 'Records' }); }
    if (K.core && far.length) { const r = far[0]; place('core', r, [[r.cx, r.cy], [r.cx + 1, r.cy], [r.cx, r.cy + 1]], { id: 'core_' + key, name: 'Power Core' }); }
    for (const [x, y] of plugs) if (!taken.has(at(x, y))) node(K.plug, x, y);
    for (const r of rooms.slice(1)) for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) {
      if (taken.has(at(x, y)) || (Math.abs(x - r.cx) <= 1 && Math.abs(y - r.cy) <= 1)) continue; const roll = rnd(); let sum = 0;
      for (const [n, p] of K.fill) { sum += p; if (roll < sum) { node(n, x, y); break; } }
    }
    return { w, h, open, ex, ey, rooms, deep: far.length ? [far[0].cx, far[0].cy] : null, things };
  }

  const PIECE = { chest: () => ['chest', 'chest'], records: () => ['records', 'shrine'], node: q => [{ ore: 'ore', crystal: 'crystals', rubble: 'rubble' }[q.node], 'node', { kind: q.node === 'rubble' ? 0 : Math.floor(q.look * 2) }] };
  // id: the area's; way: what its way out leads to; down: the id of the level under it, or null.
  function area(K, d, key, id, way, down, own) {
    const { w, h, ex, ey } = d, land = { ...K.land, ...own }, things = [['sill', ex, ey + 1]], ways = { out: { at: [ex, ey + 1, ex + 1, ey + 1], ...way, out: [ex, ey - 1] } };
    for (const q of d.things) if (q.what === 'lantern') things.push([land.light, q.x, q.y]); else if (PIECE[q.what]) { const [piece, kind, o] = PIECE[q.what](q); things.push([piece, q.x, q.y, { ...o, find: { kind, id: q.id, name: q.name, ...(q.node ? { node: q.node } : null) } }]); }
    if (down && d.deep) { const [x, y] = d.deep; things.push(['pit', x, y, { find: { kind: 'door', id: 'down', name: 'Way down', asks: 1 } }]); ways.down = { at: [x, y, x, y], to: down, into: 'out', out: [x, y + 1], asks: 1 }; }
    const core = d.things.find(q => q.what === 'core');
    return { id, name: K.name, world: key, earth: land.earth || key + '_cave', cave: 1, below: K, fleeting: 1, at: [0, 0], top: 0, seed: ex, w, h, rim: 4, sight: [1, 1, w - 1, h - 1], walls: land.walls, stairs: [], streams: [], paths: land.paved ? [['stone', h, [0, h / 2], [w, h / 2]]] : [],
      rows: range(h, y => range(w, x => d.open[y * w + x] || (y === ey + 1 && (x === ex || x === ex + 1)) ? '.' : '#').join('')), start: { x: ex, y: ey - 1 }, things, woods: land.grows ? [[1, 1, w - 2, h - 2, land.grows[1], land.grows[0]]] : [], ways, rule: land.rule, core: core && [core.x, core.y] };
  }
  const levels = K => [K, ...(K.below || []).map(q => ({ ...K, ...q }))];

  function join(L, key, doors, rng) {
    const areas = { ...L.areas }, own = L.caves || {};
    for (const id in areas) if (areas[id].ikind) { let n = 0; areas[id] = { ...areas[id], things: areas[id].things.map(([piece, x, y, o]) => [piece, x, y, o && o.find ? { ...o, find: { id: o.find.kind === 'chest' ? 'x_' + key + '_' + id + '_' + n++ : 'i_' + id + '_' + x + '_' + y, ...o.find } } : o]) }; }
    for (const { id, ikind, area: host, x, y, piece, turn, seed } of doors) {
      const walk = LandPieces.PIECES[piece].walk, out = turn ? [x + 1, y] : [x, y + 1], at = !walk ? [...out, ...out] : turn ? [x, y - 1, x, y] : [x, y, x + 1, y], K = CAVES.KINDS[ikind], way = { to: host, into: id }, H = areas[host];
      areas[host] = { ...H, ways: { ...H.ways, [id]: { at, to: id, into: 'out', out, ...(walk ? null : { asks: 1 }) } } };
      if (ikind === 'vault') { areas[id] = LandVault.area(K, key, id, way); continue; }
      const all = levels(K), name = n => n ? id + '_' + (n + 1) : id; all.forEach((k, n) => { areas[name(n)] = { ikind, ...area(k, dig(k, rng(seed + n * 7919), key, name(n)), key, name(n), n ? { to: name(n - 1), into: 'down' } : way, all[n + 1] ? name(n + 1) : null, own[ikind]) }; });
    }
    return { ...L, areas };
  }
  return { dig, area, levels, join };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = LandCaves;
