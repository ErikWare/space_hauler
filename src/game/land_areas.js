// land_areas.js — a world made of several areas that join at their edges, as data. Pure: no DOM, no world state. overworld.js walks in it.
//
// An area is its base, made by hand or from a seed, and on top of it whatever the player has done there. Only the second is saved, by the
// area's id: sv.areas[id] = { seen, seed, ... }. An area from a seed that was changed keeps its seed in there for good.
//
//   WORLDS[key]    the layout of a world whose land is turned (land_rig.js); a world without one is drawn as before. None is in here yet.
//     lay          the number of this layout; the save remembers the one it was last seen with (sv.lay)
//     home         the id of the area that lies on today's map: same size, same tile numbers, so whatever is owned, planted or felled keeps its place
//     areas        { id: def }: the areas made by hand
//     seeded(id, seed)   the def of an area that is not in the list; seed: the one it was changed under, else undefined; null: no such area
//     ways(id)     only the ways of such an area, for whoever looks for a route: they are the same under any seed (land_wilds.js)
//   def            as land_rig.js wants it (its things and woods are the base), and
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
//     fleeting     1: what is discovered there is not saved until somebody owns it
//     spots        { slot: [[x, y], ...] }: where the people with these places in the town's list go about; they live in this area
//
//   area(L, id, sv)             the def
//   way(L, from, to, through, sv)   the id of the first way to take, or null. through(id): whether an area may be walked through
//   box(L, ids, sv)             the tiles these areas take on the map of the world: [x0, y0, x1, y1]
//   stand(e, set, o)            what today's thing e looks like on open land: [{ id, x, y, o }] of land_pieces.js, or null for nothing
const LandAreas = (() => {
  'use strict';
  const WORLDS = {}, KEEP = 9, made = [];                              // made: the seeded ones asked for last

  function area(L, id, sv) {
    if (L.areas[id] || !L.seeded) return L.areas[id] || null; const seed = sv && sv.areas && sv.areas[id] ? sv.areas[id].seed : undefined;
    let k = made.findIndex(q => q.L === L && q.id === id && q.seed === seed); if (k < 0) { made.push({ L, id, seed, def: L.seeded(id, seed) }); k = made.length - 1; }
    const [q] = made.splice(k, 1); made.push(q); if (made.length > KEEP) made.shift(); return q.def;
  }
  function way(L, from, to, through = () => true, sv) {
    const seen = new Set([from]), q = [[from, null]];                  // breadth first
    for (const [id, first] of q) { if (id === to) return first; if (id !== from && !through(id)) continue; const { ways = {} } = L.areas[id] || (L.ways ? { ways: L.ways(id) } : area(L, id, sv)); for (const k in ways) { const next = ways[k].to; if (!seen.has(next)) { seen.add(next); q.push([next, first || k]); } } }
    return null;
  }
  function box(L, ids, sv) { const b = [1e9, 1e9, -1e9, -1e9]; for (const id of ids) { const d = area(L, id, sv), [x, y] = d.at; b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x + d.w); b[3] = Math.max(b[3], y + d.h); } return b; }

  // ── what the things of today's map look like here ───────────────────────
  // By the last part of their picture's name, or by what they are for. A list: one for each tile from the left. null: nothing stands there.
  const ART = {
    way: { well: 'well', lamp: 'lamp', signpost: 'sign', bench: 'bench', fence_v: 'fence', fence_h: ['fence', 'fence'], fence_h_b: ['fence', 'fence'], craftbench: 'stock', wreck: 'boulder' },
    scat: { scarecrow: 'sign', bale: 'hay', crates: 'stock', trough: 'trough', flowers: 'wild' }, veh: { tractor: 'stock', rover: 'stock', pickup: 'stock', van: 'stock' },
    site: { ruin_hut: 'house_1' }, prop: { bush_round: 'bush', flower_pink: 'wild', flower_white: 'wild', grass_tuft_a: 'sedge', grass_tuft_b: 'sedge', stone_mossy: 'fern' },
  };
  const USE = { bed: 'house_1', barn: 'barn', shop: 'house_2', board: 'house_3', cantina: 'house_2', cottage: 'house_1', forge: 'house_1', stall: 'stock', craft: 'stock' };
  const NODE = { tree: ['oak', 'pine', 'birch'], rock: ['boulder'], berry: ['bush'], ore: ['ore'], crystal: ['crystals'] }, KIND = { ship: 'ship', relic: 'glyph', chest: 'chest', site: 'stock', landmark: 'glyph', well: 'well', shrine: 'records', pickup: 'core' };
  const DOOR = { cave: 'mouth', wreck: 'hatch', ruin: 'old_hall', vault: 'vault' };   // the ways under the ground
  const looks = {};                                                   // per set of pictures: name of the picture to pieces
  const artOf = set => looks[set] = looks[set] || Object.fromEntries(Object.entries(ART).flatMap(([k, v]) => Object.entries(v).map(([n, p]) => [k + '_' + set + '_' + n, p])));
  const models = Object.fromEntries(Object.entries(LandPieces.PIECES).filter(([, P]) => P.model).map(([id, P]) => [P.model.id || P.model, id]));
  function stand(e, set, o = {}) {
    if (e.tx == null && e.kind !== 'deco') return null; const x = e.tx != null ? e.tx : Math.floor(e.x / HallView.TILE), y = e.ty != null ? e.ty : Math.floor((e.y - 1) / HallView.TILE), one = (id, more) => [{ id, x, y, o: { ...more, ...o } }];
    if (o.piece) return one(o.piece); if (e.model && models[e.model]) return one(models[e.model]);
    if (e.kind === 'ship') return one('ship', { hull: 'vulture', width: 300, heading: -0.5 });
    if (e.kind === 'node') { const l = NODE[e.node]; return one(l[l.length > 1 ? (x * 7 + y * 13) % l.length : 0], e.node === 'berry' ? { kind: 1 } : null); }
    const art = artOf(set)[e.key]; if (Array.isArray(art)) return art.map((id, i) => ({ id, x: x - Math.floor(e.fw / 2) + i, y, o }));
    if (e.pen && e.fw > 2) return [{ id: 'trough', x, y: y - e.fh + 1, o }];   // the inside of the pen
    const id = (e.kind === 'bldg' && USE[e.use]) || DOOR[e.ikind] || KIND[e.kind] || art; if (!id && e.kind === 'prop' && e.solid) return Array.from({ length: e.fw || 1 }, (_, i) => ({ id: 'fence', x: x - Math.floor((e.fw || 1) / 2) + i, y, o }));   // a shut gate, or whatever else stood in the way
    return id ? one(id, e.kind === 'chest' ? { kind: +!!e.opened } : null) : null;
  }
  return { WORLDS, area, way, box, stand };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = LandAreas;
