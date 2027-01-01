// looks.js: what today's things look like on open land (game/land_rig.js), for every world. Data only; a new world is a row in OWN.
//   A thing's name here is its kind, a colon, and the last part of its picture's name or of its model's: prop:bench, node:tree_oak_a, landmark:windmill.
//   any: one of these pieces of game/land_pieces.js, [piece, kind], by the tile it stands on · stages: one after another as it is worked at; the last
//   one is what is left of it once it is gone · live: somebody else draws it, or it is a room of its own · fence_h, fence_h_b: one piece a tile
//   tools/world_demo/world_kinds.js walks every world and says what has no row here.
const LOOKS = (() => {
  'use strict';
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
    'bed:sprinkler': any('sprinkler'), 'bed:sprinkler_big': any('sprinkler_big'), 'bed:lantern': any('lantern'), 'bed:dome': any('dome', 0, 1, 2, 3),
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
  const modelsOf = world => { const { crops = [], lacks = [], ...own } = OWN[world] || {}, all = { ...MODELS, ...own }; for (const sp of crops) all['crop:' + sp] = stages(...[0, 1, 2].map(t => ['crop_' + sp, t])); for (const k of lacks) delete all[k]; return all; };
  return { WORLDS: Object.keys(OWN), modelsOf };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = LOOKS;
