// The pieces the worlds are laid out from, checked: node tools/world_demo/check_pieces.js [world ...]   (0 = all green)   Needs areas_demo.html (build_demo.py).
// Every kind of thing that stands on a world today has a model; each draws from its two street sides, stands on its own tiles, looks the same
// every time, and leaves a tile before its door that one can walk to; behind every door people live or work behind there is a room.
const { load } = require('./areas_page.js'), { WORLDS, modelsOf, sheetsOf, kinds } = require('./world_kinds.js'), { BldgRig, INTERIORS, InsideRig, LandPieces, LandRig, OVERWORLD, world, T, S } = load();
const fails = [], ck = (c, m) => { if (!c) fails.push(m); return c; }, U = T / BldgRig.UNIT, { PIECES } = LandPieces, half = h => [Math.cos(h), Math.sin(h)];
// How far a foot may come over the edge of its tiles, in units: a sill, a tuft of grass, a step before the door. The approved houses reach as far.
const EDGE = 0.2, STEP = 0.34, OLD = new Set(['house_1', 'house_2', 'house_3', 'barn', 'well', 'dome', 'camp', 'parapet']);   // on the patch since it was approved, and left as they are

for (const world of process.argv[2] ? process.argv.slice(2) : WORLDS) {
  const { list } = kinds(world), MODELS = modelsOf(world); for (const { kind, name } of list) ck(MODELS[kind], kind + ' ' + name + ' has no model'); for (const kind in MODELS) ck(list.some(k => k.kind === kind), kind + ' stands nowhere on ' + world);
  const used = new Map(); for (const kind in MODELS) for (const [id, k] of [...(MODELS[kind].any || []), ...(MODELS[kind].stages || [])]) used.set(id + ':' + k, [id, k]);
  for (const q of ['way_shrine', 'way_shrine_lit', ...sheetsOf(world).own || []]) { const id = q.split(':')[0]; for (let k = 0; PIECES[id] && !PIECES[id].joins && k < (PIECES[id].many || 1); k++) used.set(id + ':' + k, [id, k]); }   // and what a layout may ask for
  const shown = new Set(Object.values(sheetsOf(world)).flat().map(q => q.split(':')[0])); let doors = 0, most = 0, biggest = '';
  const plan = LandRig.plan({ id: 'pieces', world, w: 24, h: 24, seed: 1, rim: 0, sight: [0, 0, 24, 24], rows: Array(24).fill('.'.repeat(24)), stairs: [], streams: [], paths: [], things: [], woods: [] }, []);
  for (const [id, kind] of used.values()) {
    const crop = /^crop_(.*)/.exec(id), who = id + ' ' + kind, P = crop ? { size: [1, 1], mid: 1, walk: 1 } : PIECES[id]; if (!ck(P, who + ' is no piece')) continue;
    if (!crop && !OLD.has(id)) ck(shown.has(id) || PIECES[id].node || P.walk, id + ' is on no sheet'); if (!crop) ck(kind < (P.joins ? 16 : P.many || 1), who + ': there is no such kind');
    const m = crop ? { id: 'check_' + who, world, seed: 1, draw: LandPieces.crop(crop[1], kind) } : LandPieces.modelOf(id, kind, world), def = typeof m === 'string' ? BldgRig.DEFS[m] : m, [a, b] = P.size, l = P.left || 0, box = P.mid ? [-a * U / 2, a * U / 2, -b * U / 2, b * U / 2] : [-(l + 0.5) * U, (a - l - 0.5) * U, -b * U, 0];
    LandRig.VIEWS.forEach((view, turn) => {
      const d = BldgRig.sculpt(def, view), again = BldgRig.sculpt(def, view), n = d.pos.length / 3 - 4, foot = [9, -9, 9, -9]; ck(d.solid > 0 && d.pos.every(Number.isFinite) && d.rect.every(Number.isFinite) && d.shade, who + ': a clean mesh with a shadow'); ck(d.pos.length === again.pos.length && d.pos.every((v, i) => v === again.pos[i]), who + ': the same every time');
      for (let i = 0; i < n; i++) if (d.pos[i * 3 + 1] < 0.35) { const x = d.pos[i * 3], z = d.pos[i * 3 + 2]; foot[0] = Math.min(foot[0], x); foot[1] = Math.max(foot[1], x); foot[2] = Math.min(foot[2], z); foot[3] = Math.max(foot[3], z); }
      ck(foot[0] < 9, who + ' stands on the ground'); if (!OLD.has(id)) { const over = [box[0] - foot[0], foot[1] - box[1], box[2] - foot[2], foot[3] - box[3]]; over.forEach((v, i) => ck(v < (i === 3 && !P.mid ? STEP : EDGE), who + ' reaches ' + v.toFixed(2) + ' over its tiles on the ' + ['left', 'right', 'back', 'front'][i])); }
      // seen from this side: a rough picture of what is turned to the eye, by the triangles whose own plane is
      let seen = 0; const E = view.eye, p = i => [d.pos[i * 3], d.pos[i * 3 + 1], d.pos[i * 3 + 2]]; for (let i = 0; i < d.solid; i += 3) { const [q, r, s] = [0, 1, 2].map(j => p(d.idx[i + j])), u = r.map((v, j) => v - q[j]), v = s.map((w, j) => w - q[j]); seen += Math.abs((u[1] * v[2] - u[2] * v[1]) * E[0] + (u[2] * v[0] - u[0] * v[2]) * E[1] + (u[0] * v[1] - u[1] * v[0]) * E[2]) / 2; }
      ck(seen > a * b * 0.02, who + ' shows nothing from side ' + turn);
      if (crop) return; const mb = (Math.ceil(d.rect[2] * BldgRig.UNIT * 2) * Math.ceil(d.rect[3] * BldgRig.UNIT * 2) + Math.ceil(d.shade[2] * BldgRig.UNIT) * Math.ceil(d.shade[3] * BldgRig.UNIT)) * 4 / 1048576; if (mb > most) { most = mb; biggest = who; }
      const t = plan.thing(id, 12, 12, { turn, kind }); if (P.walk) return; const [x, y] = t.door, out = x >= t.x1 || x < t.x0 || y >= t.y1 || y < t.y0, near = x >= t.x0 - 1 && x <= t.x1 && y >= t.y0 - 1 && y <= t.y1; ck(out && near && !plan.solid(x, y), who + ': the tile before it is free from side ' + turn);
      if (def.door) { doors++; const D = def.door.x || 0, w = (def.door.w || 0.64) / 2; ck(Math.abs(D) + w < U * 0.75, id + ': its door is at the tile one walks to'); ck(def.blocks.some(b => (b.x || 0) - b.w / 2 < D - w && (b.x || 0) + b.w / 2 > D + w && (b.y || 0) <= (def.door.y || 0)), id + ': its door is in a wall'); }
    });
  }
  // the rooms behind the doors of the town
  for (const [id, room] of Object.entries({ hall: 'manor', guild: 'shop', cantina: 'inn', forge: 'forge', cottage_1: 'farmhouse', cottage_2: 'farmhouse', cottage_3: 'cottage' })) for (const turn of [0, 1]) for (const seed of [3, 11]) {
    const building = LandPieces.modelOf(id, 0, world), def = BldgRig.DEFS[building], kind = def && def.blocks[0].wall === 'dome' ? 'dome' : room;   // under a dome lies a dome's room
    ck(INTERIORS[kind], kind); const R = InsideRig.room(kind, { seed, turn, building }); ck(R && R.things && R.things.length > 4, id + ': a room behind its door, turned ' + turn);
  }
  console.log(world + ': ' + list.length + ' kinds, ' + used.size + ' looks and stages, ' + doors / 2 + ' with a door; the largest picture is ' + biggest + ', ' + most.toFixed(1) + ' MB at 2x');
}
for (const f of [...new Set(fails)].slice(0, 60)) console.log('FAIL', f); console.log(fails.length ? 'PIECES TEST FAILED' : 'PIECES TEST ALL GREEN'); process.exit(fails.length ? 1 : 0);
