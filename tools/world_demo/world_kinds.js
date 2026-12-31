// Every kind of thing that stands on a world today, read from the game itself (game.html, landed on without drawing), and the piece of
// land_pieces.js that is its model on open land:   node tools/world_demo/world_kinds.js [world ...]          1 = a kind has no model
// kinds(world) plays it fresh, half built and finished: every house level, project, deed, wreck and find, and each place underground.
// The layouts are made from modelsOf(world); the sheet and check_pieces.js use the same tables. A new world is a row in OWN and in OWN_SHEETS.
const fs = require('fs'), path = require('path'), vm = require('vm');
const GAME = path.join(__dirname, '..', '..', 'game.html');

// kind -> what it looks like: any of these [piece, kind]; or, for what is worked at, one after another until nothing blocks the way; or who
// draws it, where it moves or is a room of its own.
const any = (piece, ...kinds) => ({ any: (kinds.length ? kinds : [0]).map(k => [piece, k]) }), stages = (...l) => ({ stages: l }), live = who => ({ live: who });
const rock = n => stages(['boulder', n], ['boulder_cut', n], ['boulder_cut', n + 3], ['chips', 0]), ore = n => stages(['ore', n], ['ore_cut', n], ['ore_cut', n + 2], ['ore_cut', n + 4], ['chips', 1]), worked = (id, last = 1) => stages([id, 0], [id, 1], [id, 2], ['chips', last]);
const cut = (id, n) => stages([id, n], [id, n + 2], [id, n + 4], ['chips', 0]);   // two looks in one piece, three stages of each
const RUBBLE = stages(['rubble', 0], ['rubble', 1], ['chips', 1]), OUT = any('sill'), VAULT = live('LandmarkRig, the vault\'s own room'), tree = (...l) => ({ any: l, stages: [l[0], ['felled', 0]] });
// What every world has, in its own colours.
const MODELS = {
  'animal:figure': live('CharRig'), 'npc:figure': live('CharRig'), 'player:figure': live('CharRig'), 'ship:launch': live('ShipRig, the piece ship'),
  'bldg:house_1': any('house_1'), 'bldg:house_2': any('house_2'), 'bldg:house_3': any('house_3'), 'bldg:barn': any('barn'), 'bldg:city_hall': any('hall'), 'bldg:traders_guild': any('guild'), 'bldg:cantina': any('cantina'), 'bldg:blacksmith': any('forge'),
  'bldg:town_house': any('cottage_1'), 'bldg:town_house_b': any('cottage_2'), 'bldg:town_house_c': any('cottage_3'), 'bldg:stall': any('stall'), 'bldg:craftbench': any('workbench'), 'prop:ruin_hut': any('ruin'), 'site:ruin_hut': any('ruin'),
  'door:cave_mouth': any('mouth'), 'door:hatch': any('hatch'), 'door:door': any('old_hall'), 'door sealed:cave_mouth': stages(['vault', 0], ['vault', 1]), 'door out:cave_mouth': OUT, 'door out:hatch': OUT, 'door out:door': OUT, 'door out:': VAULT, 'ring:': VAULT,
  'node:crystal': stages(['crystals', 0], ['crystals_cut', 0], ['crystals_cut', 2], ['chips', 1]),
  'site:wreck_ship': any('hauler'), 'site:wreck_pod': any('pod'), 'site:wreck_truck': any('wrecked_truck'), 'site:ruin_tower': any('fallen_relay'), 'site:cache': any('capsule'), 'prop:wreck': any('old_wreck'),
  'prop:tractor': any('tractor'), 'prop:rover': any('rover'), 'prop:pickup': any('pickup'), 'prop:van': any('van'),
  'well:well': any('well'), 'prop:well': any('dry_well'), 'prop:bale': any('hay'), 'prop:bench': any('bench'), 'prop:crates': any('stock', 0, 1, 2), 'prop:fence_h': any('fence'), 'prop:fence_h_b': any('fence'), 'fencev:fence_v': any('fence'), 'prop:gate': any('gate'), 'prop:railing': any('parapet', 0, 1),
  'prop:flowers': any('flowers'), 'prop:lamp': any('lamp'), 'prop:scarecrow': any('scarecrow'), 'prop:trough': any('trough'), 'sign:signpost': any('sign'),
  'chest:chest': stages(['chest', 0], ['chest', 1]), 'chest:chest_open': any('chest', 1), 'relic:shrine': any('glyph'), 'shrine:shrine': any('records'), 'pickup:core': any('core'), 'deco:lantern': any('torch'), 'deco:freighter_light': any('deck_light'),
  'deco:bush_round': any('bush', 0), 'deco:flower_pink': any('wild', 2), 'deco:flower_white': any('wild', 0), 'deco:grass_tuft_a': any('sedge', 0), 'deco:grass_tuft_b': any('sedge', 1), 'deco:pebble_cluster': any('pebbles'), 'deco:reed_clump': any('reeds', 0, 1), 'deco:stone_mossy': any('mossy'), 'deco:stump_small': any('stump'),
  'bed:sprinkler': any('sprinkler'), 'bed:lantern': any('lantern'), 'bed:dome': any('dome', 0, 1, 2, 3),
};
// What is a world's own: its trees, rocks, berries, crops and landmarks; lacks: what of the list above does not stand there.
const OWN = {
  mira: { crops: ['carrot', 'grain', 'tomato'],
    'landmark:windmill': any('windmill'), 'landmark:relay': any('relay'), 'landmark:ring': any('ring'), 'landmark:oak': any('great_oak'),
    'node:rock_a': rock(0), 'node:rock_b': rock(1), 'node:rock_mossy': rock(2), 'node:rock_a/ore': ore(0), 'node:rock_b/ore': ore(1), 'node:rock_mossy/ore': ore(0), 'node:rock_a/rubble': RUBBLE, 'node:rock_b/rubble': RUBBLE, 'node:rock_mossy/rubble': RUBBLE,
    'node:berry_bush': stages(['bush', 1], ['bush', 0]), 'node:berry_bramble': stages(['bramble', 1], ['bramble', 0]),
    'node:tree_oak_a': tree(['oak', 0], ['oak', 1]), 'node:tree_oak_b': tree(['oak', 2]), 'node:tree_birch': tree(['birch', 0], ['birch', 1]), 'node:tree_pine': tree(['pine', 0], ['pine', 1]), 'deco:tree_oak_a': any('oak', 0, 1), 'deco:tree_oak_b': any('oak', 2), 'deco:tree_birch': any('birch', 0, 1), 'deco:tree_pine': any('pine', 0, 1),
  },
  dusk: { crops: ['leek', 'turnip', 'frostberry'], lacks: ['node:crystal', 'prop:wreck'],
    'landmark:lantern': any('great_lantern'), 'landmark:coil': any('coil'), 'landmark:falls': any('frozen_falls'), 'landmark:bell': any('watch_bell'),
    'node:rock_a': rock(0), 'node:rock_snowcap': rock(2), 'node:rock_ice': worked('ice_rock', 2), 'node:rock_a/ore': ore(0), 'node:rock_ice/ore': ore(1), 'node:rock_snowcap/ore': ore(0), 'node:rock_a/rubble': RUBBLE, 'node:rock_ice/rubble': RUBBLE, 'node:rock_snowcap/rubble': RUBBLE,
    'node:berry_frost': stages(['frost_bush', 1], ['frost_bush', 0]), 'node:berry_night': stages(['bramble', 1], ['bramble', 0]),
    'node:tree_pine_a': tree(['pine', 0]), 'node:tree_pine_b': tree(['pine', 1]), 'node:tree_frostoak': tree(['frost_oak', 0]), 'node:tree_darkspire': tree(['spire', 0]), 'deco:tree_pine_a': any('pine', 0), 'deco:tree_pine_b': any('pine', 1), 'deco:tree_frostoak': any('frost_oak'), 'deco:tree_darkspire': any('spire'),
  },
  cinder: { crops: ['pepper', 'gourd', 'root'], lacks: ['deco:reed_clump'],
    'landmark:kiln': any('kiln'), 'landmark:peak': any('ember_peak'), 'landmark:statue': any('stayers'), 'landmark:organ': any('stone_organ'),
    'node:rock_basalt_a': worked('columns'), 'node:rock_basalt_b': worked('fire_rock'), 'node:rock_obsidian': worked('obsidian'), 'node:rock_basalt_a/ore': ore(0), 'node:rock_basalt_b/ore': ore(1), 'node:rock_obsidian/ore': ore(0), 'node:rock_basalt_a/rubble': RUBBLE, 'node:rock_basalt_b/rubble': RUBBLE, 'node:rock_obsidian/rubble': RUBBLE,
    'node:berry_cactus': stages(['fire_cactus', 1], ['fire_cactus', 0]), 'node:berry_firepod': stages(['bush', 1], ['bush', 0]),
    'node:tree_ember_a': tree(['ember_tree', 0]), 'node:tree_ember_b': tree(['ember_tree', 1]), 'node:tree_thorn': tree(['thorn', 0]), 'node:tree_charspire': tree(['char_spire', 0]), 'deco:tree_ember_a': any('ember_tree', 0), 'deco:tree_ember_b': any('ember_tree', 1), 'deco:tree_thorn': any('thorn'), 'deco:tree_charspire': any('char_spire'),
  },
  sorn: { crops: ['bean', 'melon', 'pear'], lacks: ['prop:railing'],
    'landmark:ship': any('waiting_ship'), 'landmark:valve': any('great_valve'), 'landmark:arch': any('windgate'), 'landmark:bones': any('long_bones'),
    'node:rock_sand_a': cut('banded', 0), 'node:rock_sand_b': cut('banded', 1), 'node:rock_scrap': worked('scrap'), 'node:rock_sand_a/ore': ore(0), 'node:rock_sand_b/ore': ore(1), 'node:rock_scrap/ore': ore(0), 'node:rock_sand_a/rubble': RUBBLE, 'node:rock_sand_b/rubble': RUBBLE, 'node:rock_scrap/rubble': RUBBLE,
    'node:berry_cactus': stages(['prickly', 1], ['prickly', 0]), 'node:berry_desertfig': stages(['bush', 1], ['bush', 0]),
    'node:tree_acacia': tree(['acacia', 0]), 'node:tree_cactus_a': tree(['cactus', 0]), 'node:tree_cactus_b': tree(['cactus', 1]), 'node:tree_joshua': tree(['joshua', 0]), 'deco:tree_acacia': any('acacia'), 'deco:tree_cactus_a': any('cactus', 0), 'deco:tree_cactus_b': any('cactus', 1), 'deco:tree_joshua': any('joshua'),
  },
  vesper: { crops: ['corn', 'glowfruit', 'grape'], lacks: [],
    'landmark:choir': any('choir'), 'landmark:steps': any('great_steps'), 'landmark:caps': any('giant_caps'), 'landmark:listener': any('listener'),
    'node:rock_a': cut('mossrock', 0), 'node:rock_b': cut('mossrock', 1), 'node:rock_crystal': worked('gemrock'), 'node:rock_a/ore': ore(0), 'node:rock_b/ore': ore(1), 'node:rock_crystal/ore': ore(1), 'node:rock_a/rubble': RUBBLE, 'node:rock_b/rubble': RUBBLE, 'node:rock_crystal/rubble': RUBBLE,
    'node:berry_glow': stages(['glowbush', 1], ['glowbush', 0]), 'node:berry_vine': stages(['tangle', 1], ['tangle', 0]),
    'node:tree_jungle_a': tree(['jungle', 0]), 'node:tree_jungle_b': tree(['jungle', 1]), 'node:tree_crystal': tree(['crystal_tree', 0]), 'node:tree_fern': tree(['tree_fern', 0]), 'deco:tree_jungle_a': any('jungle', 0), 'deco:tree_jungle_b': any('jungle', 1), 'deco:tree_crystal': any('crystal_tree'), 'deco:tree_fern': any('tree_fern'),
  },
  // A base, not a town: its houses have other names, and stand in the same places.
  selene: { crops: ['domeberry', 'sprout', 'tuber'], lacks: ['bldg:barn', 'bldg:city_hall', 'bldg:traders_guild', 'bldg:cantina', 'bldg:blacksmith', 'bldg:town_house', 'bldg:town_house_b', 'bldg:town_house_c', 'prop:railing', 'deco:reed_clump'],
    'bldg:ctrl_tower': any('hall'), 'bldg:cargo_bay': any('guild'), 'bldg:med_bay': any('cantina'), 'bldg:power_station': any('forge'), 'bldg:shelter': any('cottage_1'), 'bldg:barracks': any('cottage_2'), 'bldg:apartment': any('cottage_3'), 'bldg:hangar': any('barn'),
    'landmark:ear': any('far_ear'), 'landmark:rocket': any('first_rocket'), 'landmark:wall': any('cut_wall'), 'landmark:eye': any('lone_eye'),
    'node:rock_moon_a': cut('moonrock', 0), 'node:rock_moon_b': cut('moonrock', 1), 'node:rock_meteor': worked('meteor'), 'node:rock_moon_a/ore': ore(0), 'node:rock_moon_b/ore': ore(1), 'node:rock_meteor/ore': ore(0), 'node:rock_moon_a/rubble': RUBBLE, 'node:rock_moon_b/rubble': RUBBLE, 'node:rock_meteor/rubble': RUBBLE, 'deco:rock_moon_a': any('moonrock', 0), 'deco:rock_moon_b': any('moonrock', 1), 'deco:rock_meteor': any('meteor', 0),
    'node:berry_dome': stages(['bell_jar', 1], ['bell_jar', 0]), 'node:berry_glow': stages(['orbs', 1], ['orbs', 0]),
    'node:tree_crystal_a': tree(['moon_crystal', 0]), 'node:tree_crystal_b': tree(['moon_crystal', 1]), 'node:tree_dead': tree(['bone_tree', 0]), 'node:tree_lichen': tree(['lichen', 0]), 'deco:tree_crystal_a': any('moon_crystal', 0), 'deco:tree_crystal_b': any('moon_crystal', 1), 'deco:tree_dead': any('bone_tree'), 'deco:tree_lichen': any('lichen'),
  },
};
const modelsOf = world => { const { crops, lacks = [], ...own } = OWN[world], all = { ...MODELS, ...own }; for (const sp of crops) all['crop:' + sp] = stages(...[0, 1, 2].map(t => ['crop_' + sp, t])); for (const k of lacks) delete all[k]; return all; };
// The sheets of sheet.js: piece, or piece:kind,kind. A house of the patch leads each for the size.
const SHEETS = {   // of what every world has
  buildings: ['house_1', 'hall', 'guild', 'cantina', 'forge', 'cottage_1', 'cottage_2', 'cottage_3', 'ruin'],
  town: ['house_1', 'stall', 'workbench', 'bench', 'lamp', 'lantern', 'sprinkler', 'sign', 'flowers', 'stock', 'well', 'dry_well', 'gate', 'fence', 'parapet', 'scarecrow', 'hay', 'trough', 'tractor', 'rover', 'pickup', 'van'],
  land: ['house_1', 'hauler', 'pod', 'wrecked_truck', 'fallen_relay', 'capsule', 'old_wreck', 'glyph', 'mossy', 'pebbles', 'stump', 'felled', 'bush', 'bramble'],
  below: ['house_1', 'mouth', 'hatch', 'old_hall', 'vault', 'records', 'core', 'deck_light', 'torch', 'sill', 'chest', 'rubble'],
  work: ['house_1', 'boulder', 'boulder_cut', 'ore', 'ore_cut', 'crystals', 'crystals_cut', 'chips', 'way_shrine', 'way_shrine_lit'],
};
const OWN_SHEETS = {
  mira: { own: ['house_1', 'windmill', 'relay', 'ring', 'great_oak', 'oak', 'birch', 'pine', 'crop_carrot', 'crop_grain', 'crop_tomato'] },
  dusk: { own: ['house_1', 'house_2', 'house_3', 'barn', 'dome', 'great_lantern', 'coil', 'frozen_falls', 'watch_bell', 'pine', 'frost_oak', 'spire', 'ice_rock', 'frost_bush', 'crop_leek', 'crop_turnip', 'crop_frostberry'] },
  cinder: { own: ['house_1', 'house_2', 'house_3', 'barn', 'dome', 'kiln', 'ember_peak', 'stayers', 'stone_organ', 'ember_tree', 'thorn', 'char_spire', 'columns', 'fire_rock', 'obsidian', 'fire_cactus', 'crop_pepper', 'crop_gourd', 'crop_root'] },
  sorn: { own: ['house_1', 'house_2', 'house_3', 'barn', 'dome', 'waiting_ship', 'great_valve', 'windgate', 'long_bones', 'acacia', 'cactus', 'joshua', 'palm', 'banded', 'scrap', 'prickly', 'crop_bean', 'crop_melon', 'crop_pear'] },
  vesper: { own: ['house_1', 'house_2', 'house_3', 'barn', 'dome', 'choir', 'great_steps', 'giant_caps', 'listener', 'great_tree', 'jungle', 'crystal_tree', 'tree_fern', 'mossrock', 'gemrock', 'glowbush', 'tangle', 'fence:15', 'crop_corn', 'crop_glowfruit', 'crop_grape'] },
  selene: { own: ['house_1', 'house_2', 'house_3', 'barn', 'dome', 'far_ear', 'first_rocket', 'cut_wall', 'lone_eye', 'glass_dome', 'glass_tube', 'moon_crystal', 'bone_tree', 'lichen', 'moonrock', 'meteor', 'bell_jar', 'orbs', 'fence:15', 'crop_domeberry', 'crop_sprout', 'crop_tuber'] },
};
const WORLDS = Object.keys(OWN), sheetsOf = world => ({ ...SHEETS, ...OWN_SHEETS[world] });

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
    w = land('house level ' + house + ', homesteads ' + (deed === 1 ? 'bought' : 'repaired') + ', projects done', { day: 9, mw, mh, ox, oy, house, town: { lamps: 1, stall: 1, road: 1 }, plots: Object.fromEntries(wide.map(id => [id, /homestead/.test(id) ? deed : 1])), events: events.slice(), flags: { seeded: true, ['x_' + world + '_door_cave1_0']: 1 }, barn: [{ name: 'Clover' }], tilled: [], sprinklers: { [bed(4, 4)]: 1 }, lanterns: { [bed(5, 4)]: 1 }, domes: { [bed(2, 2)]: 1 } });
    for (const e of w.E.filter(e => e.ikind && e.ikind !== 'vault')) list(O._buildInterior(w, e), 'inside: ' + e.name);
    for (const [piece, at] of [['sprinkler', 'sprinklers'], ['lantern', 'lanterns'], ['dome', 'domes']]) if (Object.keys(w.sv[at]).length) note('bed:' + piece, { name: piece }, 'among the beds');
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
