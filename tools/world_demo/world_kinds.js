// Every kind of thing that stands on a world today, read from the game itself (game.html, landed on without drawing), and the piece of
// land_pieces.js that is its model on open land:   node tools/world_demo/world_kinds.js [world ...]          1 = a kind has no model
// kinds(world) plays it fresh, half built and finished: every house level, project, deed, wreck and find, and each place underground.
// The layouts are made from modelsOf(world); the sheet and check_pieces.js use the same tables: src/content/looks.js. A new world is a row there and in OWN_SHEETS.
const fs = require('fs'), path = require('path'), vm = require('vm');
const GAME = path.join(__dirname, '..', '..', 'game.html');

const { WORLDS, modelsOf } = require('../../src/content/looks.js');
// The sheets of sheet.js: piece, or piece:kind,kind. A house of the patch leads each for the size.
const SHEETS = {   // of what every world has
  buildings: ['house_1', 'hall', 'guild', 'cantina', 'forge', 'cottage_1', 'cottage_2', 'cottage_3', 'ruin'],
  town: ['house_1', 'stall', 'workbench', 'bench', 'lamp', 'lantern', 'sprinkler', 'sprinkler_big', 'sign', 'flowers', 'stock', 'well', 'dry_well', 'gate', 'fence', 'parapet', 'scarecrow', 'hay', 'trough', 'tractor', 'rover', 'pickup', 'van'],
  land: ['house_1', 'hauler', 'pod', 'wrecked_truck', 'fallen_relay', 'capsule', 'old_wreck', 'glyph', 'mossy', 'pebbles', 'stump', 'felled', 'bush', 'bramble'],
  below: ['house_1', 'mouth', 'hatch', 'old_hall', 'vault', 'records', 'core', 'deck_light', 'torch', 'sill', 'chest', 'rubble'],
  work: ['house_1', 'boulder', 'boulder_cut', 'ore', 'ore_cut', 'crystals', 'crystals_cut', 'chips', 'way_shrine', 'way_shrine_lit'],
};
const OWN_SHEETS = {
  mira: { own: ['house_1', 'windmill', 'relay', 'ring', 'great_oak', 'oak', 'birch', 'pine', 'crop_carrot', 'crop_grain', 'crop_tomato'] },
  dusk: { own: ['house_1', 'house_2', 'house_3', 'barn', 'dome', 'great_lantern', 'coil', 'frozen_falls', 'watch_bell', 'pine', 'frost_oak', 'spire', 'ice_rock', 'frost_bush', 'crop_leek', 'crop_turnip', 'crop_frostberry'] },
  cinder: { own: ['house_1', 'house_2', 'house_3', 'barn', 'dome', 'kiln', 'ember_peak', 'stayers', 'stone_organ', 'ember_tree', 'thorn', 'char_spire', 'columns', 'fire_rock', 'obsidian', 'fire_cactus', 'crop_pepper', 'crop_gourd', 'crop_root'] },
  sorn: { own: ['house_1', 'house_2', 'house_3', 'barn', 'dome', 'waiting_ship', 'great_valve', 'windgate', 'long_bones', 'acacia', 'cactus', 'joshua', 'palm', 'banded', 'scrap', 'prickly', 'crop_bean', 'crop_melon', 'crop_pear'], sand: ['dune', 'dune_low', 'ship_fin', 'hull_mouth', 'town_wall', 'town_gate', 'jars', 'slab', 'drift', 'drift_cut', 'bones', 'hull_rib', 'daylight', 'moonlight'] },
  vesper: { own: ['house_1', 'house_2', 'house_3', 'barn', 'dome', 'choir', 'great_steps', 'giant_caps', 'listener', 'great_tree', 'jungle', 'crystal_tree', 'tree_fern', 'mossrock', 'gemrock', 'glowbush', 'tangle', 'fence:15', 'crop_corn', 'crop_glowfruit', 'crop_grape'], hollow: ['split_tree', 'leaf_gate', 'song', 'song_lit', 'tree_stair'] },
  selene: { own: ['house_1', 'house_2', 'house_3', 'barn', 'dome', 'far_ear', 'first_rocket', 'cut_wall', 'lone_eye', 'glass_dome', 'glass_tube', 'moon_crystal', 'bone_tree', 'lichen', 'moonrock', 'meteor', 'bell_jar', 'orbs', 'fence:15', 'crop_domeberry', 'crop_sprout', 'crop_tuber'], power: ['house_1', 'windmill', 'mill', 'sun_house', 'way_inn', 'way_hut', 'way_mill'], dust: ['crater', 'dimple', 'prints', 'coolant', 'small_ear', 'sun_table', 'mast', 'tent', 'drill', 'footing', 'ward_lamp', 'ward_lamp_lit', 'ward_plate', 'ward_plate_lit', 'ward_gate', 'ward_open'] },
};
const sheetsOf = world => ({ ...SHEETS, ...OWN_SHEETS[world] });

function kinds(world) {
  const box = { console, performance, setTimeout, __HARNESS_HEADLESS__: true }; box.globalThis = box; vm.createContext(box);
  vm.runInContext(fs.readFileSync(GAME, 'utf8').match(/<script>([\s\S]*?)<\/script>/)[1] + '\n;globalThis.OUT = { OVERWORLD, BldgRig, LandPieces };', box, { timeout: 60000 });
  const { OVERWORLD: O, LandPieces } = box.OUT, seen = {};
  const note = (kind, e, at) => { const k = seen[kind] = seen[kind] || { kind, name: e.name || '', n: 0, tiles: [e.fw || 1, e.fh || 1], solid: !!e.solid, at }; k.n++; };
  // what its picture shows: the last part of the picture's name, or its model
  const bare = s => s.replace(new RegExp('^(way_|scat_|veh_|site_|dng_|prop_|node_|bldg_|folk_)?(' + world + '_)?'), '');
  const look = (e, w) => e.model || e.key && e.use !== 'bed' ? bare((e.model && (e.model.id || e.model)) || e.key) : e.use === 'bed' ? 'house_' + w.sv.house : e.use || '';
  const list = (w, at) => { for (const e of w.E) note(e.kind + (e.exit ? ' out' : e.sealed ? ' sealed' : '') + ':' + (['npc', 'player', 'animal'].includes(e.kind) ? 'figure' : look(e, w) + (e.node === 'rubble' || e.node === 'ore' ? '/' + e.node : '')), e, at); };
  const land = (at, save) => { const S = { onPlanet: false, credits: 1e5, seedBag: {}, planetCargo: {}, hp: { shield: 1, shieldMax: 5, armor: 1, armorMax: 5, hull: 1, hullMax: 5 }, fuel: 1, fuelMax: 9, overworld: save ? { [world]: save } : undefined }; O.land(S, world); const w = O._world(); list(w, at); return w; };
  let w = land('fresh'); const wide = w.plots.map(p => p.id), { mw, mh, ox, oy } = w.sv, [fx, fy] = w.farm, bed = (x, y) => (fy + y) * mw + fx + x;
  for (const e of w.E.filter(e => e.ikind)) { w.sv.quests['q_core_' + world] = 1; list(O._buildInterior(w, e), 'inside: ' + e.name); }
  const events = ['wreck_pod', 'cache', 'wreck_ship', 'wreck_truck'].map((type, i) => ({ id: 'ev_1_' + i, type, tx: 20 + i * 5, ty: 40, until: 99 }));
  for (const [house, deed] of [[2, 1], [3, 2]]) {
    w = land('house level ' + house + ', homesteads ' + (deed === 1 ? 'bought' : 'repaired') + ', projects done', { day: 9, mw, mh, ox, oy, house, town: { lamps: 1, stall: 1, road: 1 }, plots: Object.fromEntries(wide.map(id => [id, /homestead/.test(id) ? deed : 1])), events: events.slice(), flags: { seeded: true, ['x_' + world + '_door_cave1_0']: 1 }, barn: [{ name: 'Clover' }], tilled: [], sprinklers: { [bed(4, 4)]: 1 }, bigsprinklers: { [bed(6, 4)]: 1 }, lanterns: { [bed(5, 4)]: 1 }, domes: { [bed(2, 2)]: 1 } });
    for (const e of w.E.filter(e => e.ikind && e.ikind !== 'vault')) list(O._buildInterior(w, e), 'inside: ' + e.name);
    for (const [piece, at] of [['sprinkler', 'sprinklers'], ['sprinkler_big', 'bigsprinklers'], ['lantern', 'lanterns'], ['dome', 'domes']]) if (Object.keys(w.sv[at]).length) note('bed:' + piece, { name: piece }, 'among the beds');
  }
  for (const sp of O.WORLD_DEFS[world].crops) note('crop:' + sp, { name: O.SEEDS[sp].name }, 'on the beds');
  return { list: Object.values(seen).sort((a, b) => a.kind < b.kind ? -1 : 1), PIECES: LandPieces.PIECES, GROWS: LandPieces.GROWS };
}
module.exports = { WORLDS, modelsOf, sheetsOf, kinds };

if (require.main === module) {
  let none = 0; for (const world of process.argv[2] ? process.argv.slice(2) : WORLDS) {
    const { list, PIECES, GROWS } = kinds(world), MODELS = modelsOf(world), there = ([id]) => PIECES[id] || id.startsWith('crop_') && GROWS[id.slice(5)], tell = l => { const by = {}; for (const [id, k] of l) (by[id] = by[id] || []).push(k); return Object.entries(by).map(([id, k]) => id + ((PIECES[id] || {}).many || id.startsWith('crop_') ? ' ' + k.join() : '')).join(' > '); }; console.log('== ' + world);
    for (const { kind, n, tiles, name } of list) { const m = MODELS[kind], l = m && [...(m.any || []), ...(m.stages || [])], ok = m && (m.live || l.every(there)); if (!ok) none++; console.log([kind.padEnd(24), String(n).padStart(5), tiles.join('x'), (name || '-').slice(0, 18).padEnd(18), ok ? m.live || tell(m.stages && !m.any ? m.stages : l) : 'MISSING' + (m ? ': ' + [...new Set(l.filter(q => !there(q)).map(q => q[0]))].join(', ') : '')].join('  ')); }
    console.log(list.length + ' kinds, ' + none + ' without a model');
  }
  process.exit(none ? 1 : 0);
}
