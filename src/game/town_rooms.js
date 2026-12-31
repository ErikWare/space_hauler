// town_rooms.js — which room is behind which door of a world on turned land. The rooms themselves are made by inside_rig.js from the
// building and a row of content/interiors.js; which building has which says TOWN_ROOMS there, and content/wayside.js for those met by chance.
// overworld.js walks in and out, and says what is done with the things in them.
//
//   has(world, b)                  has b, a building of the overworld, a room there?
//   make(world, b, piece, now)     its room for RoomRig, as it is now; the name it is registered by. Asked again with the same it stays as it is.
//                                  piece: the building's model in LandPieces; now: { turn, level: how large the player's house is, night, state: of InsideRig.room }
//   gate(world, b, piece, turn)    the model with its door open, by its name in LandPieces.PIECES
//   door(b, turn)                  the doorway seen from outside, as plan().doors has them; its middle is in the building's wall
//   spots(plan, n)                 n places for people in a room, [{ x, y, turn }] in tiles: at its tables or by the fire first; whatever is
//                                  used, the way out and each of them stay within reach with all of them standing there
const TownRooms = (() => {
  'use strict';
  const made = {}, rows = (world, b) => { if (b.met) { const { room } = WAYSIDE[b.met.id]; return room ? [[room, b.met.seed]] : null; } const own = { ...TOWN_ROOMS.every, ...TOWN_ROOMS[world] }; return own[b.id] || (b.use === 'bed' && own.bed) || null; };
  const rowOf = (world, b, level = 1) => { const l = rows(world, b); return l[Math.min(l.length, level) - 1]; };
  function make(world, b, piece, { turn = 0, level = 1, night = false, state = null }) {
    const [kind, seed] = rowOf(world, b, level), id = 'in_' + b.id + '_' + kind + (night ? '_night' : ''), is = JSON.stringify([world, piece, seed, turn, state]);
    if (made[id] !== is) { made[id] = is; RoomRig.add(id, InsideRig.room(kind, { seed, turn, night, state, to: 'out', building: LandPieces.modelOf(piece, 0, world) })); } return id;
  }
  function gate(world, b, piece, turn = 0) {
    const [kind] = rowOf(world, b), id = ['open', world, piece, kind, turn].join('_'), { PIECES } = LandPieces; if (!PIECES[id]) PIECES[id] = { ...PIECES[piece], ...InsideRig.outside(kind, { turn, building: LandPieces.modelOf(piece, 0, world) }) }; return id;
  }
  const door = (b, turn, wide = 1) => { const out = turn ? [-1, 0] : [0, -1]; return { out, wide, mid: { x: b.door[0] + 0.5 + out[0], y: b.door[1] + 0.5 + out[1] } }; };

  function spots(plan, n) {
    const { w, h, start } = plan, held = new Set(), key = (x, y) => x + y * w, free = (x, y) => x >= 0 && y >= 0 && x < w && y < h && !plan.solid(x, y) && !held.has(key(x, y)), used = [...new Set(plan.uses.map(u => u.thing))].map(i => plan.uses.filter(u => u.thing === i));
    const sound = () => { const seen = new Set([key(start.x, start.y)]), todo = [[start.x, start.y]]; for (const [x, y] of todo) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (free(x + a, y + b) && !seen.has(key(x + a, y + b))) { seen.add(key(x + a, y + b)); todo.push([x + a, y + b]); } const by = (x, y) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => x + a >= 0 && x + a < w && seen.has(key(x + a, y + b))); return used.every(l => l.some(u => seen.has(key(u.x, u.y)))) && [...held].every(k => by(k % w, Math.floor(k / w))); };
    const all = [], add = (x, y, rank, cx, cy) => { if (free(x, y) && Math.hypot(x - start.x, y - start.y) >= 1.5) all.push({ x, y, rank: rank + ((x * 7 + y * 13) % 5) / 10, turn: Math.atan2(cy - y - 0.5, cx - x - 0.5) }); };
    RoomRig.ROOMS[plan.id].things.forEach(([name], i) => { const by = plan.pieces[name].by; if (!by) return; const b = plan.boxes[i], [x0, y0, x1, y1] = [b.x0, b.y0, b.x1, b.y1].map(v => v / HallView.TILE), at = [(x0 + x1) / 2, (y0 + y1) / 2]; let k = 0; for (let x = x0; x < x1; x++) for (const y of [y0 - 1, y1]) add(x, y, by + k++, ...at); for (let y = y0; y < y1; y++) for (const x of [x0 - 1, x1]) add(x, y, by + k++, ...at); });
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) add(x, y, 20 + Math.hypot(x + 0.5 - w / 2, y + 0.5 - h / 2), start.x + 0.5, start.y + 0.5);
    const out = []; for (const q of all.sort((a, b) => a.rank - b.rank)) { if (out.length === n) break; if (held.has(key(q.x, q.y))) continue; held.add(key(q.x, q.y)); if (sound()) out.push(q); else held.delete(key(q.x, q.y)); } return out;
  }
  return { has: (world, b) => !!rows(world, b), make, gate, door, spots };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = TownRooms;
