// land_areas.js — a world made of several areas that join at their edges, as data. Pure: no DOM, no world state. overworld.js walks in it.
//
// An area is its base, made by hand or from a seed, and on top of it whatever the player has done there. Only the second is saved, by the
// area's id: sv.areas[id] = { seen, seed, ... }. An area from a seed that was changed keeps its seed in there for good.
//
//   WORLDS[key]    the layout of a world whose land is turned (land_rig.js), from its row in LANDS (content/mira_land.js); a world without one is drawn as before
//     lay          the number of this layout; the save remembers the one it was last seen with (sv.lay)
//     home         the id of the area that lies on today's map: same size, same tile numbers, so whatever is owned, planted or felled keeps its place
//     areas        { id: def }: the areas made by hand
//     wilds        what land_wilds.js wants for the land without end behind them; from it come
//     seeded(id, seed)   the def of an area that is not in the list; seed: the one it was changed under, else undefined; null: no such area
//     ways(id)     only the ways of such an area, for whoever looks for a route: they are the same under any seed (land_wilds.js)
//   def            as land_rig.js wants it (its things and woods are the base), with its id, and
//     rects        in place of rows: [[letter, x0, y0, x1, y1], ...], the first that holds a tile counts, all else is open ground
//     name         over the map
//     at           [x, y]: where its first tile lies on the map of the whole world, in tiles
//     ways         { id: { at: [x0, y0, x1, y1], to: area, into: id of the way there, out: [x, y] } }: tiles at the edge that lead on, the
//                  way one comes out of in the other area, and the tile one stands on after coming in through this one. out lies clear of at
//                  asks: 1: nobody walks through by chance, its door or pit asks first
//     ikind        the place under the ground this is, a kind of content/caves.js (land_caves.js): it is on no map but its own
//     caves        in WORLDS[key], { kind: { earth, grows, walls, rule } }: what this world's caves have of their own (land_caves.js)
//     kept         [[id, x, y, { turn, piece }], ...]: things of today's map that stand in this area, by the name they have in the save; their
//                  tile is the one of their door. In the home area: only those that do not stay where they are
//     bare         [[x0, y0, x1, y1], ...], home only: where nothing of today's map stands any more but what the kept lists name
//     pave         [i, ...]: the paths that are laid with stone once the town has built its road
//     fleeting     1: what is discovered there is not saved until somebody owns it
//     spots        { slot: [[x, y], ...] }: where the people with these places in the town's list go about; they live in this area
//
//   area(L, id, sv)             the def
//   way(L, from, to, through, sv)   the id of the first way to take, or null. through(id): whether an area may be walked through
//   box(L, ids, sv)             the tiles these areas take on the map of the world: [x0, y0, x1, y1]
//   stand(e, set, o)            what today's thing e looks like on open land: [{ id, x, y, o }] of land_pieces.js, or null for nothing; left(e, set): what is left of it once it is gone, or null
const LandAreas = (() => {
  'use strict';
  const flat = d => d.rows ? d : { ...d, rows: Array.from({ length: d.h }, (_, y) => Array.from({ length: d.w }, (_, x) => (d.rects.find(([, a, b, c, e]) => x >= a && y >= b && x <= c && y <= e) || '.')[0]).join('')) };
  const world = (key, L) => ({ ...L, ...(L.wilds && LandWilds.of({ world: key, ...L.wilds })), areas: Object.fromEntries(Object.entries(L.areas).map(([id, d]) => [id, { id, world: key, stairs: [], streams: [], ...flat(d) }])) });
  const paved = d => ({ ...d, paths: d.paths.map((q, i) => d.pave.includes(i) ? ['stone', ...q.slice(1)] : q) });   // once the town has its road
  const WORLDS = Object.fromEntries(Object.entries(LANDS).map(([key, L]) => [key, world(key, L)])), KEEP = 9, roads = new WeakMap(), made = [];   // made: the seeded ones asked for last

  function area(L, id, sv) {
    const own = L.areas[id]; if (own && own.pave && sv && sv.town && sv.town.road <= sv.day) return roads.get(own) || (roads.set(own, paved(own)), roads.get(own)); if (own || !L.seeded) return own || null; const seed = sv && sv.areas && sv.areas[id] ? sv.areas[id].seed : undefined;
    let k = made.findIndex(q => q.L === L && q.id === id && q.seed === seed); if (k < 0) { made.push({ L, id, seed, def: L.seeded(id, seed) }); k = made.length - 1; }
    const [q] = made.splice(k, 1); made.push(q); if (made.length > KEEP) made.shift(); return q.def;
  }
  function way(L, from, to, through = () => true, sv) {
    const seen = new Set([from]), q = [[from, null]];                  // breadth first
    for (const [id, first] of q) { if (id === to) return first; if (id !== from && !through(id)) continue; const { ways = {} } = L.areas[id] || (L.ways ? { ways: L.ways(id) } : area(L, id, sv)); for (const k in ways) { const next = ways[k].to; if (!seen.has(next)) { seen.add(next); q.push([next, first || k]); } } }
    return null;
  }
  function box(L, ids, sv) { const b = [1e9, 1e9, -1e9, -1e9]; for (const id of ids) { const d = area(L, id, sv), [x, y] = d.at; b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x + d.w); b[3] = Math.max(b[3], y + d.h); } return b; }

  // ── what the things of today's map look like here: content/looks.js ─────
  const looks = {}, bare = (set, s) => s.replace(/^(way|scat|veh|site|dng|prop|node|bldg)_/, '').replace(set + '_', '');   // the last part of a picture's name
  const lookOf = (e, set) => { const all = looks[set] = looks[set] || LOOKS.modelsOf(set), name = bare(set, (e.model && (e.model.id || e.model)) || e.key || ''), kind = e.kind + (e.sealed ? ' sealed' : ''); return all[kind + ':' + name + (e.node === 'ore' || e.node === 'rubble' ? '/' + e.node : '')] || null; };
  function stand(e, set, o = {}) {
    if (e.tx == null && e.kind !== 'deco') return null; const x = e.tx != null ? e.tx : Math.floor(e.x / HallView.TILE), y = e.ty != null ? e.ty : Math.floor((e.y - 1) / HallView.TILE), one = (id, more) => [{ id, x, y, o: { ...more, ...o } }];
    if (o.piece) return one(o.piece); if (e.kind === 'ship') return one('ship', { hull: 'vulture', width: 300, heading: -0.5 }); if (e.pen && e.fw > 2) return [{ id: 'trough', x, y: y - e.fh + 1, o }];   // the inside of the pen
    const q = lookOf(e, set), l = q && (q.any || q.stages); if (!l) return null; const [id, kind] = q.any ? l[(x * 7 + y * 13) % l.length] : l[e.opened ? 1 : 0], fw = id === 'fence' ? e.fw || 1 : 1;
    return fw > 1 ? Array.from({ length: fw }, (_, i) => ({ id, x: x - Math.floor(fw / 2) + i, y, o })) : one(id, LandPieces.PIECES[id].many ? { kind } : null);
  }
  // What is left of a thing that was taken away: [piece, kind], or null.
  const left = (e, set) => { const q = lookOf(e, set), l = q && q.stages; return l && e.node ? l[l.length - 1] : null; };
  return { WORLDS, area, way, box, stand, left };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = LandAreas;
