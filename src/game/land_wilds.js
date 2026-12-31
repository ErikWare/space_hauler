// land_wilds.js — wild land without end: areas for land_areas.js, laid out from a seed in the kinds of content/wilds.js. Pure: no DOM, no
// world state, and dice of its own. The same seed is the same land, whoever asks and whenever.
//
//   of({ seed, world, at, from: { area, way, x }, shut, ice })   { seeded, ways } for a layout. The wilds are a grid of areas of one size that goes on for
//               ever to the back and to both sides. at: the front left corner of its first area on the map of the world, tiles; there `from`,
//               a made area with its way, leads in, at its own tile x of the first one. shut: [[i0, j0, i1, j1], ...], places of the grid
//               where something made lies already. ice: the rule (land_caves.js) of an area with a frozen lake
//   seeded(id, seed)     the area, or null. What lies at its edges comes from the world's seed and its place alone, so both sides of a way
//               agree, whatever else an area was changed under
//   ways(id)    only its ways, for whoever looks for a route
//   A def also has
//     salt      sets its woods apart from those of every other area · airy: no tree shuts in a spot of ground · clear: where nothing grows (land_rig.js)
//     wayside   [[x, y, turn], ...]: where a building met by chance can stand, by the tile of its door as in the things of land_rig.js
//     lot       which of the day's buildings comes here, so that neighbours never have the same one
//   met(def, day, rec)   the building that stands there on a day: { id: a row of content/wayside.js, at, seed, row: that row as it is on this world }, or null. Never on land somebody owns
const LandWilds = (() => {
  'use strict';
  const { floor, max, min, hypot, imul } = Math, W = 56, H = 46, GUESTS = Object.keys(WAYSIDE), OFTEN = 0.75, RIM = 16;   // OFTEN: how often one stands there
  const mix = (...n) => { let t = 0x811c9dc5; for (const v of n) { t = imul(t ^ v, 0x01000193); t = imul(t ^ t >>> 15, 0x2c1b3c6d); t = imul(t ^ t >>> 12, 0x297a2d39); t ^= t >>> 15; } return t >>> 0; };
  const dice = (...n) => { let s = mix(...n); const f = () => { s = s + 0x6d2b79f5 >>> 0; let t = imul(s ^ s >>> 15, 1 | s); t ^= t + imul(t ^ t >>> 7, 61 | t); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; return { f, up: (a, b) => a + f() * (b - a), int: (a, b) => a + floor(f() * (b - a + 1)), of: l => l[floor(f() * l.length)], mixed: l => { l = l.slice(); for (let i = l.length - 1; i > 0; i--) { const j = floor(f() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; } }; };
  const away = (pts, x, y) => { let d = 1e9; for (let i = 0; i + 1 < pts.length; i++) { const [ax, ay] = pts[i], [bx, by] = pts[i + 1], u = bx - ax, v = by - ay, t = max(0, min(1, ((x - ax) * u + (y - ay) * v) / (u * u + v * v || 1))); d = min(d, hypot(x - ax - u * t, y - ay - v * t)); } return d; };   // from a line

  // Its own kinds of land, or the ones of no world in particular; and a building by the wayside, with what is otherwise about it there.
  const kindsOf = world => { const all = Object.keys(WILDS), own = all.filter(k => WILDS[k].on === world); return own.length ? own : all.filter(k => !WILDS[k].on); }, rows = {}, rowOf = (world, id) => rows[world + id] = rows[world + id] || { ...WAYSIDE[id], ...(WAYSIDE_OF[world] || {})[id] };

  function of(o) {
    const KINDS = kindsOf(o.world), name = (i, j) => 'wild_' + i + '_' + j, spot = id => { const m = /^wild_(-?\d+)_(\d+)$/.exec(id); return m && [+m[1], +m[2]]; }, there = (i, j) => j >= 0 && !o.shut.some(([a, b, c, d]) => i >= a && j >= b && i <= c && j <= d);
    const known = new Map();
    // The ways of the area i, j. To the back there always is one; to a side by chance, or where there is no other way in from the front.
    function ways(i, j) {
      const out = {}, back = (i, j) => dice(o.seed, i, j, 1).int(28, 42), aside = (i, j) => dice(o.seed, i, j, 2).int(18, 32), beside = i => there(i, j) && there(i + 1, j) && (!there(i, j - 1) || !there(i + 1, j - 1) || dice(o.seed, i, j, 3).f() < 0.5), put = (k, x, y, to, into) => { const n = k === 'north' || k === 'south'; out[k] = { at: n ? [x - 1, y, x + 1, y] : [x, y - 1, x, y + 1], to, into, out: k === 'north' ? [x, 3] : k === 'south' ? [x, H - 4] : k === 'west' ? [3, y] : [W - 4, y] }; };
      if (there(i, j + 1)) put('north', back(i, j), 0, name(i, j + 1), 'south'); if (there(i, j - 1)) put('south', back(i, j - 1), H - 1, name(i, j - 1), 'north'); else if (!i && !j) put('south', o.from.x, H - 1, o.from.area, o.from.way);
      if (beside(i)) put('east', W - 1, aside(i, j), name(i + 1, j), 'west'); if (beside(i - 1)) put('west', 0, aside(i - 1, j), name(i - 1, j), 'east'); return out;
    }
    const home = ([i, j]) => ['', 'Close to ', 'Not far from ', 'A good walk from ', 'A long way from '][min(4, max(1, Math.abs(i) + j + 1 >> 1))] + 'home, which lies to the ' + HallView.bearing(-i, j + 1) + '.';
    function seeded(id, seed) {
      const at = spot(id); if (!at || !there(...at)) return null; const [i, j] = at, own = seed === undefined ? mix(o.seed, i, j) : seed, k = dice(o.seed, i, floor(j / KINDS.length), 4).mixed(KINDS)[j % KINDS.length];
      const def = lay(WILDS[k], ways(i, j), own); return { ...def, ...(def.ice.length ? { rule: o.ice } : null), id, world: o.world, kind: k, about: home(at), at: [o.at[0] + i * W, o.at[1] - (j + 1) * H], seed: own, lot: ((i + j) % GUESTS.length + GUESTS.length) % GUESTS.length };
    }
    return { seeded, ways: id => { const at = spot(id); if (!at || !there(...at)) return {}; if (!known.has(id)) { if (known.size > 400) known.clear(); known.set(id, ways(...at)); } return known.get(id); } };
  }

  // One area of the kind K between its ways. Whatever one is meant to reach lies on a way of its own or at the side of one; water is bridged where a way
  // meets it, and what grows keeps off (salt, airy, clear).
  function lay(K, ways, seed) {
    const d = dice(seed), rows = Array.from({ length: H }, () => new Array(W).fill('.')), paths = [], streams = [], ice = [], held = [], things = [], stairs = [], clear = [], sites = [], wayside = [], hub = [d.int(24, 33) + 0.5, d.int(20, 26) + 0.5], lines = r => paths.map(([, w, ...p]) => [w + r, p]);
    const wide = K.way === 'stone' ? 0.9 : 1, road = (...p) => paths.push([K.way, wide, ...p]), upper = (x, y) => rows[min(H - 1, max(0, y))][min(W - 1, max(0, x))] === '^', dry = (x, y, r) => streams.every(([w, ...p]) => away(p, x, y) > w + r);
    // Free ground, tiles x0..x1, y0..y1: on one level, dry, inside, off every way by `gap` and off whatever holds its place.
    const free = (x0, y0, x1, y1, gap = 0.6, up = false) => { if (x0 < 2 || y0 < 2 || x1 > W - 3 || y1 > H - 3 || held.some(q => x0 <= q[2] && x1 >= q[0] && y0 <= q[3] && y1 >= q[1])) return false; const L = lines(gap); for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (upper(x, y) !== up || !dry(x + 0.5, y + 0.5, 1.2) || L.some(([r, p]) => away(p, x + 0.5, y + 0.5) < r)) return false; return true; };
    // ── the lie of the land: a hill in the corner at the back, water at the right or in front, with a bridge
    const hill = d.f() < K.hill && { w: d.int(13, 18), h: d.int(8, 11), n: d.int(4, 6) }; if (hill) for (let y = 0; y < hill.h; y++) for (let x = 0; x < hill.w + (y < hill.h - 4 ? hill.n : 0); x++) rows[y][x] = '^';
    const water = K.water === 'either' ? d.of(['stream', 'lake', null]) : K.water, right = d.f() < 0.5; let ford = null;
    if (water === 'stream') {
      const r = d.up(0.95, 1.5), c = right ? d.up(48.4, 49.6) : d.up(38.4, 39.4), long = right ? H : W, pts = []; for (let v = -20; v <= long + 20; v += 9) pts.push(right ? [c + d.up(-0.8, 0.8), v] : [v, c + d.up(-0.8, 0.8)]);
      const w = right ? ways.east : ways.south, at = w ? w.at[right ? 1 : 0] + 1 : right ? d.int(18, 32) : d.int(28, 42), a = floor(c - r - 1.8), b = Math.ceil(c + r + 1.8); streams.push([r, ...pts]); for (let u = a; u <= b; u++) for (let v = at - 1; v <= at + 1; v++) if (right) rows[v][u] = '='; else rows[u][v] = '=';
      ford = right ? { side: 'east', near: [a - 2.5, at + 0.5], over: [b + 1.2, at + 0.5] } : { side: 'south', near: [at + 0.5, a - 2.5], over: [at + 0.5, b + 1.2] };
    }
    // ── the ways: each from its edge to the middle, not quite straight
    const ends = { north: ([x]) => [[x + 1.5, -RIM], [x + 1.5, 4]], south: ([x]) => [[x + 1.5, H + RIM], [x + 1.5, H - 4]], west: ([, y]) => [[-RIM, y + 1.5], [4, y + 1.5]], east: ([, y]) => [[W + RIM, y + 1.5], [W - 4, y + 1.5]] };
    for (const k in ways) { const p = ends[k](ways[k].at), q = ford && ford.side === k ? ford.near : p[1], n = k === 'north' || k === 'south', mid = [(q[0] + hub[0]) / 2 + (n ? d.up(-3, 3) : 0), (q[1] + hub[1]) / 2 + (n ? 0 : d.up(-3, 3))]; road(p[0], q, mid, hub); }
    if (ford && !ways[ford.side]) road(ford.over, ford.near, [(ford.near[0] + hub[0]) / 2, (ford.near[1] + hub[1]) / 2], hub);
    if (hill) { const x = d.int(5, hill.w - 6); stairs.push([x, hill.h - 4, x + 2, hill.h - 1]); road([x + 1.5, hill.h + 1.5], [x + 1.5, hill.h + 5], hub); held.push([x - 1, hill.h - 5, x + 3, hill.h + 2]); }
    if (water === 'lake' || water === 'ice') for (let n = 0; n < 60; n++) { const r = d.up(2.2, 3.6), l = d.up(1, 3.5), x = d.int(7, W - 9), y = d.int(12, H - 8), R = Math.ceil(r + l + 1.6); if (!free(x - R, y - R, x + R, y + R, 0.8)) continue; (water === 'ice' ? ice : streams).push([r, [x - l, y + d.up(-1, 1)], [x, y], [x + l, y + d.up(-1, 1)]]); if (water === 'ice') held.push([x - R, y - R, x + R, y + R]); break; }
    // ── where a building met by chance can stand: a clearing a few steps off a way, its door towards the way
    const along = () => { const [, , ...p] = d.of(paths), n = d.int(0, p.length - 2), t = d.f(); return [p[n][0] + (p[n + 1][0] - p[n][0]) * t, p[n][1] + (p[n + 1][1] - p[n][1]) * t]; };
    for (let n = 0; n < 200 && !wayside.length; n++) {
      const [px, py] = along(), turn = d.int(0, 1), far = d.int(5, 8), x = floor(px) - (turn ? far : 0), y = floor(py) - (turn ? 0 : far), box = [x - 4, y - 4, x + 3, y + 3]; if (!free(...box, 0.2)) continue; const spur = turn ? [[x + 2.4, y + 0.5], [px, y + 0.5]] : [[x + 0.5, y + 2.4], [x + 0.5, py]]; if (!dry(...spur[1], 1)) continue;
      wayside.push([x, y, turn]); held.push(box); clear.push(box); road(...spur); paths[paths.length - 1][1] = 0.7;
    }
    // ── where power stations can stand once somebody owns it
    const site = (piece, name, up, near) => { for (let n = 0; n < 300; n++) { const x = up ? d.int(3, hill.w - 3) : d.int(5, W - 7), y = up ? d.int(4, hill.h - 3) : d.int(hill ? 6 : 5, H - 6); if (near && n < 200 && dry(x, y, 5)) continue; if (!free(x - 2, y - 3, x + 2, y + 1, 0.4, up)) continue; sites.push({ piece, name, at: [x, y] }); held.push([x - 2, y - 3, x + 2, y + 2]); return; } };
    site('windmill', hill ? 'Hill' : 'Open ground', !!hill); if (!sites.length) site('windmill', 'Open ground', false); if (streams.length) site('mill', 'Waterside', false, true); else site('sun_house', 'South bank', false); site('sun_house', 'Sunny patch', false);
    // ── by the wayside: the deed, and what else the kind has
    const beside = (id, more) => { const { size: [size, deep], left = 0 } = LandPieces.PIECES[id]; for (let n = 0; n < 200; n++) { const [px, py] = along(), x = floor(px + d.up(-3, 3)), y = floor(py + d.up(-3, 3)); if (!free(x, y - deep + 1, x + size - 1, y, 0.35) || lines(1.6).every(([r, p]) => away(p, x + 0.5, y + 0.5) > r)) continue; things.push([id, x + left, y, ...(more ? [more] : [])]); held.push([x - 1, y - deep, x + size, y + 1]); return true; } return false; };
    const title = d.of(K.first) + ' ' + d.of(K.last); beside('sign', { find: { kind: 'sign', deed: 1, name: title } }); for (let n = 0; n < K.stands.length; n += 2) for (let m = d.int(0, K.stands[n + 1]); m > 0; m--) beside(K.stands[n]);
    if (d.f() < 0.35) for (let n = 0; n < 200; n++) { const x = d.int(3, W - 4), y = d.int(3, H - 4); if (!free(x - 1, y - 1, x + 1, y + 1, 2.5)) continue; things.push(['chest', x, y, { find: { kind: 'chest', name: 'Chest' } }]); held.push([x - 1, y - 1, x + 1, y + 1]); break; }
    // ── what grows
    const [n, close, patch] = K.groves, all = [0, 0, W - 1, H - 1], woods = [[...all, K.thick, K.trees, 1.1, 1], [...all, K.rocks, [K.rock || 'boulder'], 0.9, 1], [...all, K.lush, K.low, 0.3]]; for (let m = 0; m < n; m++) { const x = d.int(3, W - 18), y = d.int(3, H - 15); woods.push([x, y, x + d.int(9, 15), y + d.int(7, 12), close, patch, 1.1, 1]); }
    if (streams.length) woods.push([-10, -10, W + 9, H + 9, 0.4, ['reeds']]); for (const q of [[-15, -15, W + 14, -1], [-15, H, W + 14, H + 14], [-15, 0, -1, H - 1], [W, 0, W + 14, H - 1]]) woods.push([...q, 0.48, [...K.trees, ...(K.edge || ['oak', 'pine'])], 1.2]);
    return { name: title, w: W, h: H, rim: RIM, sight: [-10, -10, W + 10, H + 10], top: 1.2, start: { x: floor(hub[0]), y: floor(hub[1]) }, fleeting: 1, salt: 100 + seed % 99991 * 100, airy: 1, rows: rows.map(r => r.join('')), stairs, streams, ice, paths, ways, sites, things, clear, wayside, woods, saplings: K.saplings };
  }

  function met(def, day, rec) {
    const l = def.wayside; if (!l || !l.length || rec && rec.claimed) return null; const d = dice(def.seed, day, 5); if (d.f() > OFTEN) return null; const at = d.of(l), order = dice(day, 6).mixed(GUESTS); return { id: order[def.lot % order.length], at, seed: mix(def.seed, day), row: rowOf(def.world, order[def.lot % order.length]) };
  }
  return { of, met };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = LandWilds;
