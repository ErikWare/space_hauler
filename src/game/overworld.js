/*=== OVERWORLD: walkable 3/4 top-down planet surfaces ===========*/
// Square tile grid, seamless <set>_flat_* ground textures baked per chunk, Y-sorted clay
// sprites (trees / rocks / buildings / folk / crops / player) on top. The player walks
// (WASD, drag-joystick, or tap-to-walk with BFS pathing) and interacts contextually: hoe
// the farm plot, plant, water, harvest, chop, mine, talk, trade, sleep, launch. One world
// module owns tick/draw/tap, for the worlds listed in OW_WORLDS and for station rooms.
const OVERWORLD = (() => {
  const T = 48;                 // world px per tile at zoom 1
  const BODY = 9;               // the hero on a turned floor: round, so nothing catches a corner of him
  const PR = 11;                // body half-width for collision + path clearance
  let MW = 56, MH = 44;         // map size in tiles — set per world by buildWorld
  const CS = 12;                // chunk size (tiles)  → 576px bakes
  // Data-driven worlds. Every world shares the layout generator, farming,
  // NPC roster, quests and HUD; a def only swaps the art set, species,
  // liquid, weather, light and ambience so the SAME gameplay lands on each.
  // Art: <set>_flat_* ground, node_<set>_*, prop_<set>_*, bldg_<set>_* (mira
  // buildings are the un-namespaced core set). Folk/crops/hero are shared.
  const WORLD_DEFS = {
    mira:   { crops: ['carrot', 'grain', 'tomato'], name: 'Mira', set: 'mira', bldgPrefix: 'bldg_', trees: ['tree_oak_a', 'tree_oak_b', 'tree_birch'], hill: 'tree_pine', rocks: ['rock_a', 'rock_b', 'rock_mossy'], berries: ['berry_bush', 'berry_bramble'],
              liquid: 'water', weather: { kind: 'rain', p: 0.28, sub: 'Rain — the beds water themselves' }, ambientDay: 'ow_bird', ambientNight: 'ow_cricket', seed: 1337 },
    cinder: { crops: ['pepper', 'gourd', 'root'], name: 'Cinder', set: 'cinder', trees: ['tree_ember_a', 'tree_ember_b', 'tree_thorn'], hill: 'tree_charspire', rocks: ['rock_basalt_a', 'rock_basalt_b', 'rock_obsidian'], berries: ['berry_cactus', 'berry_firepod'],
              liquid: 'lava', weather: { kind: 'ash', p: 0.35, sub: 'Ashfall: brush the beds with the Hand' }, ambientDay: 'ow_rumble', ambientNight: 'ow_rumble', seed: 2201,
              tint: [[5, [40, 16, 10, 0.55]], [6.5, [255, 120, 60, 0.22]], [8, [255, 200, 150, 0.06]], [12, [255, 240, 220, 0.03]], [17, [255, 150, 60, 0.12]], [18.5, [255, 90, 30, 0.25]], [20, [80, 20, 30, 0.4]], [21, [40, 16, 10, 0.55]]] },
    sorn:   { crops: ['melon', 'bean', 'pear'], name: 'Sorn', set: 'sorn', trees: ['tree_cactus_a', 'tree_cactus_b', 'tree_acacia'], hill: 'tree_joshua', rocks: ['rock_sand_a', 'rock_sand_b', 'rock_scrap'], berries: ['berry_cactus', 'berry_desertfig'],
              liquid: 'water', weather: { kind: 'sand', p: 0.3, sub: 'Sandstorm — the wind is up' }, ambientDay: 'ow_wind', ambientNight: 'ow_cricket', seed: 3303,
              tint: [[5, [30, 20, 60, 0.55]], [6.5, [255, 170, 110, 0.2]], [8, [255, 235, 200, 0.06]], [12, [255, 250, 235, 0.05]], [17, [255, 210, 140, 0.1]], [18.5, [255, 130, 60, 0.22]], [20, [90, 50, 110, 0.35]], [21, [30, 20, 60, 0.55]]] },
    dusk:   { crops: ['leek', 'turnip', 'frostberry'], name: 'Dusk', set: 'dusk', trees: ['tree_pine_a', 'tree_pine_b', 'tree_frostoak'], hill: 'tree_darkspire', rocks: ['rock_ice', 'rock_a', 'rock_snowcap'], berries: ['berry_frost', 'berry_night'],
              liquid: 'water', weather: { kind: 'motes', p: 0.4, sub: 'Dark tide — motes drift up from the ground' }, ambientDay: 'ow_hum', ambientNight: 'ow_hum', seed: 4404,
              tint: [[5, [10, 10, 40, 0.6]], [7, [120, 80, 160, 0.3]], [10, [80, 70, 140, 0.16]], [14, [70, 60, 130, 0.14]], [18, [110, 60, 150, 0.28]], [20, [20, 14, 60, 0.5]], [21, [10, 10, 40, 0.6]]] },
    vesper: { crops: ['glowfruit', 'grape', 'corn'], name: 'Vesper', set: 'vesper', trees: ['tree_jungle_a', 'tree_jungle_b', 'tree_fern'], hill: 'tree_crystal', rocks: ['rock_a', 'rock_crystal', 'rock_b'], berries: ['berry_glow', 'berry_vine'],
              liquid: 'water', weather: { kind: 'rain', p: 0.4, sub: 'Warm rain — the beds water themselves' }, ambientDay: 'ow_bird', ambientNight: 'ow_cricket', seed: 5505 },
    selene: { crops: ['sprout', 'tuber', 'domeberry'], name: 'Selene', set: 'selene', trees: ['tree_crystal_b', 'tree_lichen', 'tree_dead'], hill: 'tree_crystal_a', rocks: ['rock_moon_a', 'rock_moon_b', 'rock_meteor'], berries: ['berry_glow', 'berry_dome'],
              liquid: 'coolant', base: true, weather: { kind: 'motes', p: 0.2, sub: 'Static bloom — dust lifts in the low gravity' }, ambientDay: 'ow_hum', ambientNight: 'ow_hum', seed: 6606,
              tint: [[5, [10, 12, 30, 0.6]], [7, [200, 200, 230, 0.12]], [12, [255, 255, 255, 0]], [18, [180, 190, 230, 0.1]], [20, [20, 24, 60, 0.45]], [21, [10, 12, 30, 0.6]]] },
  };
  const OW_WORLDS = {}; for (const k of Object.keys(WORLD_DEFS)) OW_WORLDS[k] = true;

  // ── world plans ──────────────────────────────────────────────────────────
  // One generator, one plan per world. Anchors are top-left tiles; the pad
  // apron, farmstead, village, roads and bridges are derived from them, so a
  // plan is small but every world gets its own size, shape and water. Mira's
  // plan reproduces the original layout tile-for-tile (saves keep their beds).
  //   stream: ns (x=at) | ew (y=at) | diag (x=at+y*slope) | none; `to` clips an ns stream
  //   lake:   w | e | se | center{at,r} | none
  //   zones:  rects with tree/rock/berry densities (hill = the world's hill species)
  //   rim:    a ring of boulders (Selene's crater wall)
  // Every anchor below is in SETTLEMENT coordinates (the original small map). `origin`
  // places that settlement inside the much larger `size`; the ring outside it is
  // wilderness (biome patches + trails, generated in buildWorld). `legacy` is the old
  // map size, used to remap tile-indexed saves written before the resize.
  const PLANS = {
    mira:   { size: [150, 120], origin: [47, 38], legacy: [56, 44], pad: [6, 35], farm: [14, 30], village: [22, 16], stream: { kind: 'ns', at: 40 }, lake: { kind: 'w' },
              zones: [{ r: [44, 4, 55, 43], tree: 0.26, rock: 0.08, berry: 0.04 }, { r: [12, 4, 36, 11], tree: 0.16, hill: true }], quarry: [2, 3, 9, 11], base: 0.035, rockBase: 0.012 },
    cinder: { size: [168, 128], origin: [52, 40], legacy: [64, 48], pad: [4, 40], farm: [12, 33], village: [44, 10], stream: { kind: 'ew', at: 24 }, lake: { kind: 'se' },
              zones: [{ r: [52, 4, 60, 47], tree: 0.2, rock: 0.1 }, { r: [20, 4, 40, 9], tree: 0.1, rock: 0.06, hill: true }, { r: [26, 27, 40, 31], rock: 0.16 }, { r: [4, 18, 12, 22], rock: 0.16 }], quarry: [30, 38, 40, 46], base: 0.03, rockBase: 0.025 },
    sorn:   { size: [176, 128], origin: [52, 40], legacy: [72, 48], pad: [60, 38], farm: [40, 32], village: [30, 12], stream: { kind: 'none' }, lake: { kind: 'center', at: [34, 27], r: [5, 3] },
              zones: [{ r: [4, 4, 20, 44], tree: 0.12, berry: 0.05 }, { r: [56, 4, 68, 30], tree: 0.08, rock: 0.05 }], quarry: [4, 30, 14, 44], base: 0.02, rockBase: 0.01 },
    dusk:   { size: [160, 136], origin: [50, 42], legacy: [60, 52], pad: [48, 44], farm: [30, 38], village: [36, 14], stream: { kind: 'ns', at: 20, to: 26 }, lake: { kind: 'center', at: [20, 32], r: [8, 6] },
              zones: [{ r: [4, 4, 56, 9], tree: 0.3, hill: true }, { r: [4, 10, 10, 48], tree: 0.2, rock: 0.05 }, { r: [40, 26, 56, 40], tree: 0.14, berry: 0.05 }], quarry: [50, 4, 57, 12], base: 0.03, rockBase: 0.012 },
    vesper: { size: [168, 144], origin: [52, 44], legacy: [64, 56], pad: [8, 48], farm: [40, 40], village: [20, 16], stream: { kind: 'diag', at: 22, slope: 0.36 }, lake: { kind: 'none' },
              zones: [{ r: [56, 4, 60, 52], tree: 0.3, berry: 0.06 }, { r: [4, 30, 30, 44], tree: 0.18, berry: 0.05 }, { r: [46, 4, 60, 26], tree: 0.16 }], quarry: [52, 8, 58, 16], base: 0.09, rockBase: 0.012 },
    selene: { size: [150, 128], origin: [47, 40], legacy: [56, 48], pad: [10, 4], farm: [8, 30], village: [22, 22], stream: { kind: 'none' }, lake: { kind: 'center', at: [42, 36], r: [4, 3] },
              zones: [{ r: [40, 26, 52, 44], tree: 0.08 }], quarry: [44, 6, 52, 14], base: 0.02, rockBase: 0.03, rim: { at: [28, 26], r: 21 } },
  };
  const SAVE_V = 1;

  // ── ground ──────────────────────────────────────────────────────────────
  const G = { GRASS: 0, PEBBLE: 1, FLOWER: 2, PATH: 3, ROAD: 4, WATER: 5, SOIL: 6, HARVEST: 7, WALL: 8 };
  const GTEX = ['grass_base', 'grass_pebbles', 'wildflowers', 'path_stone', 'road_dirt', 'water_stream', 'soil_tilled', 'crop_harvest', 'path_stone'];   // WALL reuses the paving texture, darkened in the bake
  const GFAM = [0, 0, 0, 1, 1, 2, 3, 3, 4];      // blob family: grass / paving / water / soil / wall (interiors)
  // Flat colour of each world's ground for both maps, and for tiles whose texture is still
  // decoding: [ground, paving, road, liquid, soil]. Each is the average of the
  // <set>_flat_* texture, pushed apart only where two averages would merge on a map
  // (Sorn, Dusk and Cinder paint their roads with the ground texture). Dusk includes the
  // violet cast it wears even at noon.
  const GCOL = {
    mira:   ['#72a34c', '#a59579', '#c89363', '#50769f', '#82513c'],
    cinder: ['#31313b', '#6a4a3a', '#5a5560', '#d9482f', '#5e3328'],
    sorn:   ['#ecca8a', '#d9a866', '#c89f62', '#6fc4ba', '#c98340'],
    dusk:   ['#c4c1d2', '#94a9cb', '#9e9bb8', '#4d74ad', '#7a6e82'],
    vesper: ['#5b8248', '#b08a58', '#80603f', '#2f8a96', '#54392a'],
    selene: ['#c1c6c2', '#929ba6', '#a4a6a3', '#8fdbe0', '#615e5b'],
  };
  const WALL_COL = '#282430';
  const groundCol = (D, gt) => gt === G.WALL ? WALL_COL : GCOL[D.set][gt === G.PATH ? 1 : gt === G.ROAD ? 2 : gt === G.WATER ? 3 : GFAM[gt] === 3 ? 4 : 0];
  const GSOLID = { 5: true, 8: true };

  // Every world grows three native crops; seeds are sold only at home, and a
  // crop sold on a foreign world fetches EXPORT_MULT — the reason to haul.
  // n: crops a bed gives, before the bonus for full care (+1, RULES.care) and a 30% chance of +1. Cheap crops come in bunches, so that
  // tap for tap every cared-for crop beats raw stone at equal tool levels (selfTest "income").
  const S = (home, name, cost, sell, days, em, n) => ({ home, name, cost, sell, days, em, n, key: 'crop_' + home + '_' });
  const SEEDS = {
    carrot: S('mira', 'Carrot', 8, 14, 3, '🥕', 3), grain: S('mira', 'Grain', 6, 10, 4, '🌾', 5), tomato: S('mira', 'Tomato', 10, 18, 5, '🍅', 3),
    pepper: S('cinder', 'Ember Pepper', 9, 16, 3, '🌶', 3), gourd: S('cinder', 'Ash Gourd', 7, 12, 4, '🎃', 4), root: S('cinder', 'Cinder Root', 11, 20, 5, '🫚', 3),
    melon: S('sorn', 'Sun Melon', 10, 18, 4, '🍈', 3), bean: S('sorn', 'Dune Bean', 6, 10, 3, '🫘', 4), pear: S('sorn', 'Cactus Pear', 9, 16, 5, '🍐', 4),
    leek: S('dusk', 'Ice Leek', 8, 14, 4, '🧅', 3), turnip: S('dusk', 'Snow Turnip', 7, 12, 3, '🥬', 4), frostberry: S('dusk', 'Frost Berry', 11, 20, 5, '🫐', 2),
    glowfruit: S('vesper', 'Glow Fruit', 10, 18, 4, '🍋', 2), grape: S('vesper', 'Vine Grape', 9, 16, 5, '🍇', 3), corn: S('vesper', 'Crystal Corn', 7, 12, 3, '🌽', 4),
    sprout: S('selene', 'Lunar Sprout', 6, 10, 3, '🌱', 4), tuber: S('selene', 'Star Tuber', 9, 16, 4, '🥔', 3), domeberry: S('selene', 'Dome Berry', 11, 20, 5, '🍒', 2),
  };
  for (const k of Object.keys(SEEDS)) SEEDS[k].key = 'crop_' + SEEDS[k].home + '_' + k + '_';   // crop_<set>_<crop>_<stage>
  const EXPORT_MULT = 2;
  const GD = (k) => GOODS[k] || SEEDS[k];   // any good: node yield or crop
  const GOODS = {
    wood: { name: 'Wood', sell: 5, em: '🪵' }, stone: { name: 'Stone', sell: 7, em: '🪨' },
    berry: { name: 'Berries', sell: 4, em: '🫐' },
    ore: { name: 'Ore', sell: 16, em: '⛏️' }, crystal: { name: 'Crystal', sell: 30, em: '💎' },
    power_core: { name: 'Power Core', sell: 0, em: '🔋' },   // quest item, not for sale
    sprinkler: { name: 'Sprinkler', sell: 0, em: '💦' }, sprinkler_big: { name: 'Large Sprinkler', sell: 0, em: '⛲' }, lantern: { name: 'Bed Lantern', sell: 0, em: '🏮' }, dome: { name: 'Dome', sell: 0, em: '🫧' },   // PIECES: set among the beds, not for sale
  };
  // Barn animals, one species a world, drawn by animal_rig.js. top: px from feet to the bubble; lamp: px its own light reaches at night. One native crop a day gives one product the next morning.
  // The product sells for a little more than the dearest native crop, so feeding always beats selling the feed (selfTest "barn").
  const STALLS = 4, ANIMAL_PRICE = 300;
  const ANIMALS = {
    mira:   { name: 'Cloudcow',    top: 72, em: '🐄', good: 'milk',   gives: ['Milk', '🥛'],            dish: ['Milk Pudding', '🍮'],  names: ['Clover', 'Biscuit', 'Moss', 'Butter'] },
    cinder: { name: 'Embertusk',   top: 66, em: '🦏', good: 'salt',   gives: ['Ember Salt', '🧂'],      dish: ['Salt-baked Roast', '🍖'], names: ['Cobble', 'Soot', 'Flint', 'Toast'] },
    sorn:   { name: 'Dunestrider', top: 90, em: '🐪', good: 'butter', gives: ['Dune Butter', '🧈'],     dish: ['Butter Flatbread', '🫓'], names: ['Saffron', 'Date', 'Amber', 'Drift'] },
    dusk:   { name: 'Lanternhorn', top: 88, lamp: 46, em: '🦌', good: 'cheese', gives: ['Night Cheese', '🧀'],    dish: ['Cheese Pie', '🥧'],    names: ['Wick', 'Frost', 'Tallow', 'Hush'] },
    vesper: { name: 'Bloomtail',   top: 68, em: '🦎', good: 'nectar', gives: ['Petal Nectar', '🍯'],    dish: ['Nectar Cake', '🍰'],   names: ['Fern', 'Petal', 'Willow', 'Dew'] },
    selene: { name: 'Moonlop',     top: 82, em: '🐇', good: 'cream',  gives: ['Moon Cream', '🍦'],      dish: ['Moon Trifle', '🍨'],   names: ['Puff', 'Comet', 'Nib', 'Halo'] },
  };
  for (const k of Object.keys(ANIMALS)) { const A = ANIMALS[k]; GOODS[A.good] = { name: A.gives[0], em: A.gives[1], sell: Math.max(...WORLD_DEFS[k].crops.map(c => SEEDS[c].sell)) + 6, home: k }; }
  Object.assign(GOODS, ORCHARD.GOODS);
  // what each roster slot likes as a gift (crop indexes refer to the world's native crops)
  const LIKES = ['crop0', 'stone', 'crop1', 'wood', 'berry', 'crop2', 'wood', 'berry', 'stone'];
  const LUCK = 0.3;   // chance of one crop more
  // Tools travel with the hero: s.tools {hoe, can, axe, pick: level 1 to 3}. The price of a level.
  const LEVELS = { 2: { ore: 6, crystal: 2, credits: 150 }, 3: { ore: 8, crystal: 4, credits: 400 } };
  // What is bought at the forge and set among the beds with the Hand: sv[at] = {tile: 1}, the tile being the middle one. reach: beds each way; solid: takes up its bed and blocks the way.
  const PIECES = {   // waters: as a sprinkler
    sprinkler: { at: 'sprinklers', reach: 1, solid: true, waters: 1, cost: (({ gold, ore, crystal }) => ({ ore, crystal, credits: gold }))(BUILDINGS.THINGS.sprinkler) },
    sprinkler_big: { at: 'bigsprinklers', reach: 2, solid: true, waters: 1, cost: { ore: 24, crystal: 12, credits: 1200 } },   // dearer for each bed than the small one, which stays the better at an edge
    lantern:   { at: 'lanterns',   reach: 2, solid: true, cost: { wood: 4, credits: 80 },   gives: 'lights 24 beds',  about: 'It lights the beds up to two away, and lit crops grow at full speed.' },
    dome:      { at: 'domes',      reach: 1,              cost: { stone: 6, credits: 120 }, gives: 'covers 3×3 beds',        about: 'It covers 3×3 beds, and crops grow under it.' },
  };
  // One farming rule per world (Mira has none). A rule can make a crop wait, never harm it. It starts with sv.flags.rules: at once in a new save, the next morning in an older one.
  //   grime: what comes over the beds each night, crop.over 0..3 deep (0: cleared, absent: never had any); from `stops` on the crop waits; `job` clears it with the Hand
  //   noon: the hour the beds dry (crop.sip: it had its first drink) · moist: beds never dry · care: extra crops for full care, 1 if not given · piece: what the crops need nearby
  const RULES = {
    cinder: { grime: 'ash', job: 'brush', stops: 2, spray: 'waters and rinses 8 beds', wait: 'Buried in ash. Brush it off with the Hand', clear: 'Tap an ashy bed to brush it, or drag along the row',
      card: 'Ash settles on the beds from now on. Ask Sable about it', tell: ['Ash comes down every night here. A dusting does no harm, but let it pile up and the crop under it stops growing.', 'Brush it off with the Hand: tap a bed, or drag along the row. Then water. Nothing dies under ash, it only waits. A better hoe brushes more beds at once.'] },
    sorn: { noon: 12, care: 2, spray: 'waters 8 beds, noon too', guild: 'Watered again after noon, a bed gives 2 more.',
      card: 'From now on the beds dry at noon. Ask Nadia about it', tell: ['The noon sun dries every bed. Water once a day and your crops still grow as they should.', 'Water again after noon, every day, and a bed gives you two more. Half a drop on a bed means it has had its first drink.'] },
    dusk: { piece: 'lantern',
      card: 'Crops grow best by lantern light from now on. Ask Ingrid about it', tell: ['Crops want light out here. Near a lantern they grow as they should. In the dark they take twice as long.', 'I put a lantern in your bag. With the Hand, tap an empty bed to set it. It lights two beds each way, and the forge makes more.'] },
    vesper: { grime: 'vine', job: 'cut', stops: 1, moist: true, spray: 'keeps vines off 8 beds', wait: 'Under vines. Cut them with the Hand', clear: 'Tap the vines to cut them, or drag along the row', guild: 'Kept clear of vines, a bed gives 1 more.',
      card: 'The beds never dry now, but vines creep in. Ask Tamsin about it', tell: ['Leave the can at home. Beds here never dry.', 'It is the vines you watch. They creep in every night, and a crop under them waits. Cut them with the Hand: tap, or drag along the row. A bed you keep clear gives one more, and a better axe cuts more at once.'] },
    selene: { piece: 'dome', wait: 'No dome over this bed, so the crop waits. The forge sells domes',
      card: 'Crops grow under domes from now on. Yours are up already. Ask Okoro about it', tell: ['Nothing grows in the open here. A crop needs a dome, and one dome covers three beds by three.', 'What you had planted is covered, free of charge. For more, buy a dome at the forge and tap an open bed with the Hand.'] },
  };
  // Fruit trees (content/orchard.js), only on the home field: each on 2 by 2 beds, known by the front left one. A sapling lies with the seeds (s.seedBag) and travels with them.
  //   sv.trees   { bed: { id, prog: nights it has grown, wet } }, absent: none · s.picked   { fruit: 1 } once one was picked anywhere, absent: none
  const TREE = Object.fromEntries(ORCHARD.TREES.map(t => [t.id, t])), laden = t => t.prog >= TREE[t.id].days, young = t => t.prog < TREE[t.id].days - TREE[t.id].every, thirsts = t => TREE[t.id].thirsty && young(t) && !t.wet;
  const four = (i, mw) => [i, i + 1, i - mw, i - mw + 1], treeOn = (F, j) => F.trees && [j, j - 1, j + F.mw, j + F.mw - 1].find(i => F.trees[i]);   // the beds of tree i; the tree that stands on bed j, or undefined
  const moveFee = t => Math.round(TREE[t.id].sapling * ORCHARD.move / 5) * 5, sapName = k => TREE[k].name + ' sapling', lying = (k, s) => TREE[k] ? (s.seedBag || {})[k] | 0 : 0;
  const CAN_HOLDS = [8, 14, 20], TOOL_IDS = ['hoe', 'can', 'axe', 'pick'];
  const level = (id, s) => ((s || (w && w.state) || {}).tools || {})[id] || 1;
  const friendLvl = (sv, id) => { const p = sv.friend[id] | 0; return p >= 30 ? 3 : p >= 15 ? 2 : p >= 5 ? 1 : 0; };
  // The ship's hold (s.planetCargo) travels; the bag (sv.inv) stays on its world. Older saves
  // may hold goods this engine does not know: they are left alone and take no room.
  const CARGO = 40, SELL_ASK = 500;   // hold size without modules; Sell all asks first above this many credits
  // With the fitted modules (Cargo Expander). What is over it after taking one off stays aboard. The test pages have no ship to fit.
  const holdMax = () => GAME._sumAttr ? Math.round(CARGO * (1 + GAME._sumAttr(ForgeEquipment.getEquipped().slots.filter(Boolean), 'cargo_cap_pct') / 100)) : CARGO;
  const shown = (k, more = '') => GD(k).fruit ? { pic: k, em: GD(k).em, label: GD(k).name + more } : { label: GD(k).em + ' ' + GD(k).name + more };   // in a list: a fruit has its own picture
  const picOf = k => { if (typeof Image === 'undefined') return null; const im = itemIconImage(k); return im.complete && im.naturalWidth ? im : null; };   // null until it is there: the sign stands in for it
  const sellable = (k) => !!GD(k) && GD(k).sell > 0;
  const held = (s, k) => Math.max(0, s.planetCargo[k] | 0);
  const holdUsed = (s) => Object.keys(s.planetCargo).reduce((n, k) => n + (sellable(k) ? held(s, k) : 0), 0);
  const cargoKeys = () => [...Object.keys(SEEDS), ...Object.keys(GOODS)].filter(sellable);
  const NODES = {
    tree:  { hits: 3, yield: 'wood',  n: [2, 3], regrow: 3, verb: 'chop' },
    rock:  { hits: 3, yield: 'stone', n: [2, 3], regrow: 4, verb: 'mine' },
    berry: { hits: 1, yield: 'berry', n: [2, 2], regrow: 2, verb: 'pick' },
    ore:     { hits: 4, yield: 'ore',     n: [2, 3], regrow: 30, verb: 'mine' },     // interiors only
    crystal: { hits: 3, yield: 'crystal', n: [1, 2], regrow: 30, verb: 'mine' },
    rubble:  { hits: 2, yield: 'stone',   n: [1, 2], regrow: 30, verb: 'clear' },
  };
  const MINEY = { rock: 1, ore: 1, crystal: 1, rubble: 1 };
  // The six Warden rings, one in each world's vault. Each works on every world: flag relic_ring_<world> in that world's save.
  const RINGS = {
    mira:   { quote: 'The vaults were meant to open when the sky was clear.', gives: 'One harvest in four now returns a seed.' },
    cinder: { quote: 'The last kiln still holds its charge.', gives: 'Trees and rocks now need one hit fewer, or give one more if one hit is all they need.' },
    sorn:   { quote: 'A valve, not a spring. Someone is still turning it.', gives: 'Your watering can now holds 6 more.' },
    dusk:   { quote: 'The light held the Hollow at the shore.', gives: 'You now see much further in caves.' },
    vesper: { quote: 'The network is still listening.', gives: 'Unread glyph stones now show on your map.' },
    selene: { quote: 'The Wardens watched from here.', gives: 'New worlds now start with 20% more of the map.' },
  };
  const hasRing = (k, s) => { const o = ((s || (w && w.state) || {}).overworld || {})[k]; return !!(o && o.flags && o.flags['relic_ring_' + k]); };
  const ringsFound = (s) => Object.keys(RINGS).filter(k => hasRing(k, s)).length;
  const TITLE = 'Warden of the Six Worlds', titled = (s) => { const o = ((s || (w && w.state) || {}).overworld || {}).selene; return !!(o && o.flags && o.flags.ending); };
  const canMax = (s) => CAN_HOLDS[level('can', s) - 1] + (hasRing('sorn', s) ? 6 : 0);
  // Hits a node takes: one fewer per level of its tool, one fewer again with the Forge Ring, never below 1. bonusOf: what the ring gives when there is no hit left to save.
  const toolFor = { tree: 'axe', rock: 'pick', ore: 'pick', crystal: 'pick', rubble: 'pick' }, forged = (node, s) => (node === 'tree' || node === 'rock') && hasRing('cinder', s) ? 1 : 0;
  const hitsLeft = (node, s, lvl) => NODES[node].hits - (toolFor[node] ? (lvl || level(toolFor[node], s)) - 1 : 0) - forged(node, s);
  const hitsOf = (node, s, lvl) => Math.max(1, hitsLeft(node, s, lvl)), bonusOf = (node, s, lvl) => forged(node, s) && hitsLeft(node, s, lvl) < 1 ? 1 : 0;
  // Salvage sites: derelicts scattered through the wilderness. Loot is drawn from the
  // world's own economy (raw goods, native crops + seeds, crafted goods). Fixed sites
  // reset after SITE_RESET days (sv.gone, like nodes); daily crash EVENTS are stored in
  // sv.events and vanish after a few days whether or not you reach them.
  const SITES = {
    wreck_ship:  { name: 'Crashed Hauler',   hits: 5, h: 164, fw: 3, rolls: [3, 5], rich: 1 },
    wreck_pod:   { name: 'Escape Pod',       hits: 3, h: 104, fw: 2, rolls: [2, 3] },
    ruin_hut:    { name: 'Derelict Hut',     hits: 4, h: 144, fw: 2, rolls: [2, 4] },
    ruin_tower:  { name: 'Fallen Relay',     hits: 4, h: 152, fw: 2, rolls: [2, 4] },
    cache:       { name: 'Supply Capsule',   hits: 2, h: 86,  fw: 1, rolls: [2, 3], credits: [25, 70] },
    wreck_truck: { name: 'Overturned Truck', hits: 3, h: 106, fw: 2, rolls: [2, 4] },
  };
  const SITE_RESET = 8, EVENT_DAYS = 3;
  const EVENT_TYPES = ['wreck_pod', 'wreck_pod', 'cache', 'cache', 'wreck_ship', 'wreck_truck'];
  function lootPool(D, key) {
    const pool = [];
    for (const g of ['wood', 'stone', 'berry']) pool.push({ w: 5, k: g, n: [2, 4] });
    for (const c of D.crops) { pool.push({ w: 4, k: c, n: [1, 3] }); pool.push({ w: 3, seed: c, n: [2, 3] }); }
    for (const r of RECIPES) if (!r.home) pool.push({ w: 2, k: r.id, n: [1, 2] }); else if (r.home === key && r.id !== 'dish_' + key) pool.push({ w: 1, k: r.id, n: [1, 1] });
    return pool;
  }
  function rollLoot(world, s, def) {
    const sv = world.sv, pool = world.loot, tot = pool.reduce((a, e) => a + e.w, 0), got = {}, add = (k, q) => { got[k] = (got[k] | 0) + q; };
    const n = def.rolls[0] + Math.floor(Math.random() * (def.rolls[1] - def.rolls[0] + 1)) + (def.rich | 0);
    for (let i = 0; i < n; i++) {
      let r = Math.random() * tot, e = pool[0]; for (const c of pool) { r -= c.w; if (r <= 0) { e = c; break; } }
      const q = e.n[0] + Math.floor(Math.random() * (e.n[1] - e.n[0] + 1));
      if (e.seed) { s.seedBag[e.seed] = (s.seedBag[e.seed] | 0) + q; add(SEEDS[e.seed].name + ' seeds', q); }
      else { inv(sv, e.k, q); add(GD(e.k).name, q); }
    }
    const out = Object.keys(got).map(k => got[k] + ' ' + k);
    if (def.credits) { const c = def.credits[0] + Math.floor(Math.random() * (def.credits[1] - def.credits[0] + 1)); s.credits = (s.credits | 0) + c; sv.stats.earned = (sv.stats.earned | 0) + c; out.push(c + '◈'); }
    return out;
  }
  // Wrecks pay better the farther they lie from the farm: one roll more per 30 tiles.
  const farOut = (world, e) => Math.hypot(e.tx - world.farm[0], e.ty - world.farm[1]);
  const lootFor = (world, e) => { const def = SITES[e.site], d = farOut(world, e); return Object.assign({}, def, { rich: (def.rich | 0) + Math.floor(d / 30), credits: def.credits && def.credits.map(c => Math.round(c * (1 + d / 60))) }); };
  // The best find of a region lies at its landmark, once.
  const landmarkLoot = (world, e) => { const d = farOut(world, e); return { rolls: [4, 5], rich: 2 + Math.floor(d / 30), credits: [Math.round(100 + d * 2), Math.round(140 + d * 3)] }; };
  const HOUR = 20, LATE_HOUR = 40;   // real seconds per game hour: by day, and from BEDTIME on, so the evening is as long as the day
  const DAY_START = 6, DAY_END = 24, BEDTIME = 18;   // BEDTIME: a bed takes you from then on; at DAY_END the next day comes by itself, wherever you are
  const hourAt = t => t < BEDTIME ? HOUR : LATE_HOUR;
  const WALK = 150, NPC_WALK = 55;
  const RUN = 250 / 180, RUN_IN = 0.8, RUN_WAY = 6;   // over open land: how much faster than its walk; after so many seconds of a full push, or with so many tiles of a way ahead
  const HOLD = 0.3, DRAG = 14;   // a press acts on release (tap) or after resting HOLD seconds; moving DRAG px first makes it a steer
  const WORK_GAP = 0.45;   // seconds between swings while the press is HELD on a node/site (a tap is one hit)
  // Explorer walk cycles — only frames whose alpha is clean (some generated
  // frames carry a ghosted double or are fully faded; see sprites/mira/*.bak).
  // Hero frames (pipeline.py `hero`): hero_<s|n|e>_<0 idle, 1-8 walk cycle>.
  // West is the east sheet mirrored. Frames within a facing come from one
  // generated sheet and are pixel-registered, so the cycle never jitters.
  const WALK8 = d => Array.from({ length: 8 }, (_, i) => 'hero_' + d + '_' + (i + 1));
  const PFRAMES = {
    s: { idle: 'hero_s_0', walk: WALK8('s') },
    n: { idle: 'hero_n_0', walk: WALK8('n') },
    e: { idle: 'hero_e_0', walk: WALK8('e') },
    w: { idle: 'hero_e_0', walk: WALK8('e'), flip: true },
  };
  const STRIDE = 86;     // px of ground covered by one 8-frame cycle (two footfalls)
  const HERO_H = 68;

  // ── NPC + quest content ───────────────────────────────────────────────────
  // Nine roster SLOTS are shared by every world (same wander spots, same role:
  // farmer / smith / trader / leader / kid / elder / dock / grower / wanderer);
  // each world supplies its own people, lines and a chained three-quest line.
  // Quest: { giver, need{good:n}, reward, after?, intro[], remind[], done[] }.
  const SLOTS = [
    { spots: [[15, 33], [18, 34], [20, 28]] }, { spots: [[33, 21], [34, 23], [31, 21]] }, { spots: [[21, 21], [23, 20]], role: 'shop' },
    { spots: [[27, 21], [26, 19], [29, 20]] }, { spots: [[25, 18], [23, 19], [28, 18], [26, 21], [16, 22]], kid: true }, { spots: [[37, 21], [36, 19]] },
    { spots: [[13, 37], [14, 35], [15, 38]] }, { spots: [[10, 26], [12, 28], [9, 29]] }, { spots: [[38, 26], [39, 30], [37, 24], [38, 15]] },
  ];
  // Which of a world's nine figures (a..i: sprite and 3D look alike) plays each slot. Mira's were painted in another order.
  const FOLK_ART = { mira: 'bdcfihaeg' }, folkArt = (set, slot) => (FOLK_ART[set] || 'abcdefghi')[slot];
  const Q = (giver, need, reward, after, intro, remind, done) => ({ giver, need, reward, after, intro, remind, done });
  const CONTENT = {
    mira: {
      quests: {
        q_carrots: Q('mara', { carrot: 4 }, 60, null, ['The soil here is the best in the belt, but my back is not what it was.', 'Grow me four carrots and I will pay you well. The plot by your house is fine ground.'], ['Four carrots. Water them every morning and they will come in fast.'], ['Look at those! Sweet as the day I landed here.', 'Here, take this. And Bram asks for you, at the forge in town: over the bridge, then follow the lamps.']),
        q_stone: Q('bram', { stone: 6 }, 80, 'q_carrots', ['Mara says you can be trusted with real work. Forge is cold and I am out of stone.', 'The boulders below your landing pad split easy. Bring me six stone.'], ['Six stone. Hit the rocks below your pad until they crack.'], ['Good stone. Heavy stone.', 'Here is your cut. Forge will be warm tonight.']),
        q_wood: Q('holt', { wood: 8 }, 100, 'q_stone', ['Bram vouches for you, and the props under the bridge are rotting through.', 'Eight wood and the town pays for the repair.'], ['Eight wood. The oaks across the bridge are the closest.'], ['That is good timber. I will have the props in by morning.', 'The town owes you. Take this.']),
      },
      folk: [
        { id: 'mara', name: 'Mara', quest: 'q_carrots', chat: ['Do your beds look thirsty? Mine always do.', 'Tomatoes want five days. Worth every one.', 'The well never runs dry. Never has.'] },
        { id: 'bram', name: 'Bram', quest: 'q_stone', chat: ['Forge is cold. Sit anyway, if you like.', 'Rocks regrow slow out here. Mind your take.', 'Ship of yours makes a racket landing.'] },
        { id: 'tessa', name: 'Tessa', chat: ['Buying and selling. Seeds are fresh.', 'Carrots sell best off-world.'] },
        { id: 'holt', name: 'Mayor Holt', quest: 'q_wood', chat: ['Small town. Good people. Stay a while.', 'The plaza well is the oldest thing here.'] },
        { id: 'pip', name: 'Pip', chat: ['Did you fly here? Really? Can I see the ship?', 'I saw a butterfly the size of my hand!', 'Race you to the well!', 'There is a whole ship lying at the far end of the long lake! I am not allowed to climb it.'] },
        { id: 'wen', name: 'Old Wen', chat: ['The first haulers landed right where your pad is.', 'Stream runs cold from the north hills. Always has.', 'A hot meal in the cantina and the belt feels far away.'] },
        { id: 'rook', name: 'Rook', chat: ['Pad is clear whenever you want to lift.', 'Tap your ship when you are ready to go. I will keep the apron swept.', 'Refueled and patched. Crew works fast.'] },
        { id: 'lina', name: 'Lina', gift: 'grain', chat: ['The berry rows are mine, but pick what you need.', 'Orchard is quiet in the mornings. I like it that way.'] },
        { id: 'juno', name: 'Juno', chat: ['Fish never bite here. I keep trying.', 'Bridge creaks. Holt keeps saying he will fix it.'] },
      ],
    },
    cinder: {
      quests: {
        c_grain: Q('sable', { pepper: 3 }, 70, null, ['Ember stew keeps the foundry crews standing. I am out of peppers.', 'Three ember peppers from your beds. Water them, the ash dries the soil by noon.'], ['Three peppers. The well is by the plaza if the beds dry out.'], ['Hot stew tonight. The crews will sing.', 'Your share of the batch, in credits.']),
        c_basalt: Q('vorn', { stone: 6 }, 90, 'c_grain', ['Sable says you keep your word. The forge lining has cracked.', 'Six basalt from the boulders past the lava run and I can reline it.'], ['Six stone. The dark boulders east of the crossing split cleanest.'], ['That is good black stone.', 'Forge is lit. Here is what a lining is worth.']),
        c_beams: Q('ashra', { wood: 8 }, 120, 'c_basalt', ['Vorn vouches for you. The lava bridge props are charring through.', 'Eight timber from the grove and the foundry pays for new props.'], ['Eight wood. Cut in the grove, not by the lava, the heat spoils the grain.'], ['Solid beams. The crossing will hold another season.', 'The foundry keeps its promises.']),
      },
      folk: [
        { id: 'sable', name: 'Sable', quest: 'c_grain', chat: ['Ash on the beds again. Sweep before you water.', 'Everything here grows angry and strong.'] },
        { id: 'vorn', name: 'Vorn', quest: 'c_basalt', chat: ['The forge never sleeps. Neither do I.', 'Basalt rings when it is good. Listen for it.'] },
        { id: 'kesh', name: 'Kesh', chat: ['Soot on everything, but the prices are honest.', 'Grain sells high here. Nothing grows without work.'] },
        { id: 'ashra', name: 'Overseer Ashra', quest: 'c_beams', chat: ['The foundry feeds the belt. Remember that.', 'Stay off the lava run after dark.'] },
        { id: 'tik', name: 'Tik', chat: ['I can hold my breath the whole way across the bridge!', 'The lava glows orange at night. Come see!'] },
        { id: 'moro', name: 'Old Moro', chat: ['We dug this town out of a cinder cone.', 'When the ash falls, the crops go quiet. Do not worry.'] },
        { id: 'brannoc', name: 'Brannoc', chat: ['Pad plates are hot. Boots on.', 'Your hull took the heat fine. Lift when you like.'] },
        { id: 'ila', name: 'Ila', gift: 'gourd', chat: ['Glasshouse gourds. The only mild thing on Cinder.', 'Take some seeds. They like heat.'] },
        { id: 'dree', name: 'Dree', chat: ['I fish the lava for glass. Nobody believes me.', 'The bridge props creak. Ashra knows.'] },
      ],
    },
    sorn: {
      quests: {
        s_tomato: Q('nadia', { melon: 4 }, 70, null, ['Dust bowl or not, sun melons grow if you water twice a day.', 'Four melons and the caravan crews taste something sweet for once.'], ['Four sun melons. The well is your friend out here.'], ['Gold as a sunset. The crews will fight over these.', 'Caravan credit, as promised.']),
        s_scrap: Q('gorm', { stone: 5 }, 90, 's_tomato', ['Nadia says you work. My grinder needs new stone.', 'Five stone from the outcrops and I can dress a wheel.'], ['Five stone. The pale outcrops east of the wadi.'], ['That will grind for a year.', 'Scrap money. Spend it on seeds.']),
        s_caravan: Q('reyes', { berry: 6 }, 110, 's_scrap', ['Gorm vouches for you. The caravan needs cactus fruit for the crossing.', 'Six berries from the cactus groves and the town pays road tax on your behalf.'], ['Six berries. Cactus fruit past the bridge, mind the spines.'], ['Enough to cross the dunes twice.', 'The marshal pays her debts.']),
      },
      folk: [
        { id: 'nadia', name: 'Nadia', quest: 's_tomato', chat: ['Water at dawn and at dusk. Noon burns it off.', 'The wind moves the dunes, not the fences.'] },
        { id: 'gorm', name: 'Gorm', quest: 's_scrap', chat: ['Half this town is bolted together from wrecks.', 'The arm? Lost it to a rig. The new one is better.'] },
        { id: 'zafira', name: 'Zafira', chat: ['Caravan prices. Take them or wait a month.', 'Berries travel well. Tomatoes do not.'] },
        { id: 'reyes', name: 'Marshal Reyes', quest: 's_caravan', chat: ['Nobody starts trouble in Sorn twice.', 'Sandstorm coming? Stay near the buildings.'] },
        { id: 'bo', name: 'Bo', chat: ['My kite flew over the bridge yesterday!', 'Sand in my boots again.'] },
        { id: 'hessa', name: 'Old Hessa', chat: ['There was a sea here once. The bones of it are in the sand.', 'Cactus fruit cures a bad mood.'] },
        { id: 'tarq', name: 'Tarq', chat: ['Pad is swept. Wind will fill it again by noon.', 'Your ship is fuelled. Dust filters changed too.'] },
        { id: 'sumi', name: 'Sumi', gift: 'bean', chat: ['Cactus grove is mine, but the fruit is anyone\'s.', 'Dune beans grow deep. They like the cool sand.'] },
        { id: 'ravel', name: 'Ravel', chat: ['I walk the dunes. They walk back.', 'The bridge is the only shade for a mile.'] },
      ],
    },
    dusk: {
      quests: {
        d_grain: Q('ingrid', { leek: 4 }, 70, null, ['Ice leek is stubborn but it is all that grows out here.', 'Four leeks from your beds. Water them before the freeze sets.'], ['Four ice leeks. Watered beds grow through the cold.'], ['Crisp, even here. You have the touch.', 'For the soup. And for your trouble.']),
        d_ice: Q('bjorn', { stone: 6 }, 90, 'd_grain', ['Ingrid trusts you, so I will. The ice cellar walls need stone.', 'Six stone from the frozen boulders across the bridge.'], ['Six stone. Cold rock cracks loud, you will hear it.'], ['Solid. The cellar will keep all winter.', 'Miner pay. Warm yourself.']),
        d_lanterns: Q('vale', { wood: 8 }, 120, 'd_ice', ['Bjorn vouches for you. The lantern posts along the road are rotting.', 'Eight wood and the warden keeps the road lit all night.'], ['Eight wood. Pines by the lake burn cleanest.'], ['The road will glow tonight.', 'The warden pays in full.']),
      },
      folk: [
        { id: 'ingrid', name: 'Ingrid', quest: 'd_grain', chat: ['Snow on the beds is fine. Ice is not.', 'Long nights here. Sleep when you can.'] },
        { id: 'bjorn', name: 'Bjorn', quest: 'd_ice', chat: ['Ice miner, thirty years. Fingers still work.', 'The crystals sing when it is cold enough.'] },
        { id: 'sol', name: 'Rurik', chat: ['Furs, seeds, tools. All cost more in the dark.', 'Grain sells well when the storms come.'] },
        { id: 'vale', name: 'Warden Vale', quest: 'd_lanterns', chat: ['The dark comes early. We keep the lanterns lit.', 'Nothing walks the road at night. Nothing we have seen.'] },
        { id: 'nils', name: 'Nils', chat: ['My sled goes faster than your ship!', 'I saw motes over the lake. Purple ones!'] },
        { id: 'greta', name: 'Old Greta', chat: ['We came for the crystals and stayed for the quiet.', 'Amber light keeps the cold out. Sit by it.'] },
        { id: 'oskar', name: 'Oskar', chat: ['Pad is de-iced. Careful on the plates.', 'Fuel lines heated. Lift whenever.'] },
        { id: 'maren', name: 'Maren', gift: 'turnip', chat: ['Greenhouse is the warmest room on Dusk.', 'Take some turnip seed. It forgives the cold.'] },
        { id: 'kai', name: 'Kai', chat: ['The lake never fully freezes. Something warms it.', 'I walk at night. The motes follow.'] },
      ],
    },
    vesper: {
      quests: {
        v_berry: Q('tamsin', { berry: 5 }, 70, null, ['Glow berries ripen fast in this heat, and the garrison eats them faster.', 'Five berries from the grove and the terrace kitchen owes you.'], ['Five berries. The glowing bushes past the bridge.'], ['Still glowing. Perfect.', 'Kitchen credit, as promised.']),
        v_crystal: Q('dax', { stone: 6 }, 90, 'v_berry', ['Tamsin says you can be trusted near the cutting floor. I need raw stone.', 'Six stone from the crystal outcrops and I can seat a new blade.'], ['Six stone. The crystal rocks east of the stream.'], ['Clean stone. Good seating.', 'Cutter pay. Mind the shards.']),
        v_palisade: Q('orin', { wood: 8 }, 120, 'v_crystal', ['Dax vouches for you. The palisade stakes are rotting in this damp.', 'Eight wood from the grove and the garrison pays for the wall.'], ['Eight wood. Any tree in the grove will do.'], ['Straight stakes. The wall stands another year.', 'The garrison pays its debts.']),
      },
      folk: [
        { id: 'tamsin', name: 'Tamsin', quest: 'v_berry', chat: ['Everything grows here. Too much of it.', 'Rain twice a day. Do not bother with the can.'] },
        { id: 'dax', name: 'Dax', quest: 'v_crystal', chat: ['Crystal cuts clean if you respect it.', 'The visor stays on. Shards fly.'] },
        { id: 'mirela', name: 'Mirela', chat: ['Fortress prices, but fair.', 'Glow berries fetch a fortune off-world.'] },
        { id: 'orin', name: 'Captain Orin', quest: 'v_palisade', chat: ['The garrison keeps the jungle out. Mostly.', 'Stay inside the palisade after dark.'] },
        { id: 'fen', name: 'Fen', chat: ['My crystal glows when I sing to it!', 'The vines grow a hand a day. I measured.'] },
        { id: 'yara', name: 'Elder Amsel', chat: ['The crystals were here before us. They will be here after.', 'Listen to the grove. It hums.'] },
        { id: 'cal', name: 'Cal', chat: ['Pad is cleared of vines. For now.', 'Fuelled and patched. Watch the canopy on lift.'] },
        { id: 'sable', name: 'Sable', gift: 'grape', chat: ['Orchard is mine, but the berries share themselves.', 'Vine grapes go wild here. Take seeds.'] },
        { id: 'rhys', name: 'Rhys', chat: ['I range the far bank. Nothing out there but trees. Probably.', 'The bridge is older than the fort.'] },
      ],
    },
    selene: {
      quests: {
        l_carrot: Q('okoro', { tuber: 4 }, 70, null, ['Hydroponics lost a rack. The crew is down to ration paste.', 'Four star tubers from the beds and the galley is yours.'], ['Four star tubers. Regolith beds water fine, just keep them wet.'], ['Real food. The crew will remember this.', 'Galley credit, in your account.']),
        l_ore: Q('dunn', { stone: 6 }, 90, 'l_carrot', ['Okoro says you deliver. The drill bit is dull and I need rock to test it.', 'Six stone from the crater boulders.'], ['Six stone. Crater rocks past the coolant pool.'], ['Bit is sharp again.', 'Drill pay. Spend it at the depot.']),
        l_struts: Q('adair', { wood: 6 }, 130, 'l_ore', ['Dunn vouches for you. The dome struts need bracing and the printer is out of feedstock.', 'Six wood from the dead grove and the base pays for the print.'], ['Six wood. The dead trees past the pool are dry and light.'], ['Struts are printed. The dome holds pressure.', 'The base pays in full.']),
      },
      folk: [
        { id: 'okoro', name: 'Okoro', quest: 'l_carrot', chat: ['Low gravity, tall carrots. Physics.', 'Keep the beds wet. Dust wicks it away.'] },
        { id: 'dunn', name: 'Dunn', quest: 'l_ore', chat: ['Drilled three craters. This one is the quiet one.', 'Coolant pool glows at night. Do not swim.'] },
        { id: 'pryce', name: 'Pryce', chat: ['Depot prices are what the freighter charges me.', 'Carrots go for a lot up here.'] },
        { id: 'adair', name: 'Commander Adair', quest: 'l_struts', chat: ['The dome holds. That is the whole job.', 'Static bloom lifts the dust. Wear your visor.'] },
        { id: 'juno', name: 'Juno', chat: ['I can jump over the fence in one go!', 'Dad says the sky is the ground here.'] },
        { id: 'bram', name: 'Old Bram', chat: ['I landed here when it was three tents and a drill.', 'The stars do not twinkle up here. Miss that.'] },
        { id: 'lea', name: 'Lea', chat: ['Pad is vacuumed. Really.', 'Fuelled. Watch the dust on lift.'] },
        { id: 'viv', name: 'Viv', gift: 'domeberry', chat: ['Botany bay is mine, but the sprouts share.', 'Take seeds. Dome berries love regolith.'] },
        { id: 'sato', name: 'Sato', chat: ['Surveyed the far crater. Nothing but crystal and quiet.', 'The pool is warmer than it looks.'] },
      ],
    },
  };

  for (const k of Object.keys(CONTENT)) if (WORLD_DEFS[k]) { WORLD_DEFS[k].quests = CONTENT[k].quests; WORLD_DEFS[k].folk = CONTENT[k].folk; }
  // Fourth link on every chain: recover the power core from the downed freighter
  // (an interior — see CAVES.KINDS). The core only spawns while this quest is active.
  for (const k of Object.keys(WORLD_DEFS)) {
    const D = WORLD_DEFS[k]; if (!D.quests) continue;
    const ids = Object.keys(D.quests); let last = ids.find(id => !D.quests[id].after); while (ids.find(id => D.quests[id].after === last)) last = ids.find(id => D.quests[id].after === last);
    const giver = D.folk.find(f => !f.quest) || D.folk[3]; const qid = 'q_core_' + k; giver.quest = qid;
    D.quests[qid] = Q(giver.id, { power_core: 1 }, 220, last,
      ['Years back our supply freighter came down out in the wild. The crew walked home; the power core did not.', 'The hatch is still open. Go in, find the core in her belly and bring it back — the town could light every street with it.'],
      ['Any sign of the core? Follow the trails out into the wild; the hatch faces the path.'],
      ['That is the core! You just lit ' + D.name + ' for a decade. The council will remember who did that.']);
  }

  // ── crafting: one bench cooks and builds ─────────────────────────────────
  // Shared recipes everywhere; each world adds a stew and a preserve from its
  // native crops (their `home` makes them exports elsewhere). Fertilizer is
  // consumed on planting (+1 growth), meals are eaten for the day's speed buff.
  const RECIPES = [
    { id: 'plank', name: 'Plank', em: '🟫', need: { wood: 2 }, sell: 14 },
    { id: 'brick', name: 'Brick', em: '🧱', need: { stone: 2 }, sell: 18 },
    { id: 'jam', name: 'Berry Jam', em: '🫙', need: { berry: 3 }, sell: 20 },
    { id: 'fertilizer', name: 'Fertilizer', em: '🧪', need: { berry: 1, wood: 1 }, sell: 8, use: 'fert' },
  ];
  const feedOf = (key) => WORLD_DEFS[key].crops.slice().sort((a, b) => SEEDS[a].sell - SEEDS[b].sell);   // what the animals eat, cheapest first
  for (const wk of Object.keys(WORLD_DEFS)) {
    const c = WORLD_DEFS[wk].crops, nm = WORLD_DEFS[wk].name;
    RECIPES.push({ id: 'stew_' + wk, name: nm + ' Stew', em: '🍲', need: { [c[0]]: 2, [c[1]]: 1 }, sell: Math.round((2 * SEEDS[c[0]].sell + SEEDS[c[1]].sell) * 1.6), home: wk, use: 'meal' });
    RECIPES.push({ id: 'preserve_' + wk, name: SEEDS[c[2]].name + ' Preserve', em: '🫙', need: { [c[2]]: 2, berry: 1 }, sell: Math.round((2 * SEEDS[c[2]].sell + 4) * 1.7), home: wk });
    const A = ANIMALS[wk]; RECIPES.push({ id: 'dish_' + wk, name: A.dish[0], em: A.dish[1], need: { [A.good]: 1, [feedOf(wk)[0]]: 1 }, sell: Math.round((GOODS[A.good].sell + SEEDS[feedOf(wk)[0]].sell) * 1.6), home: wk, use: 'meal' });
  }
  for (const r of RECIPES) GOODS[r.id] = { name: r.name, em: r.em, sell: r.sell, home: r.home, use: r.use };
  const many = (n, k) => { const { name: q, plural } = GD(k); return n + ' ' + (plural && n !== 1 ? plural : n === 1 || !SEEDS[k] || /(Grain|Corn|Fruit)$/.test(q) ? q : /y$/.test(q) ? q.slice(0, -1) + 'ies' : q + (/o$/.test(q) ? 'es' : 's')); };
  const needText = (need) => Object.keys(need).map(k => GD(k).em + need[k]).join(' ');
  const canMake = (sv, r) => Object.keys(r.need).every(k => (sv.inv[k] | 0) >= r.need[k]);

  // ── rng / helpers ────────────────────────────────────────────────────────
  function mulberry(seed) {
    let a = seed >>> 0;
    return () => { a += 0x6D2B79F5; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const idx = (tx, ty) => ty * MW + tx;
  const inMap = (tx, ty) => tx >= 0 && ty >= 0 && tx < MW && ty < MH;
  const normKey = (k) => String(k || '').toLowerCase().trim().replace(/\s+/g, '_');
  const art = (k) => (typeof ART !== 'undefined' && ART.get) ? ART.get(k) : null;
  const say = (t, c, l) => { if (typeof toast === 'function') toast(t, c || '#e8e2c8', l || 2.4); };

  // ── world state ──────────────────────────────────────────────────────────
  let w = null;          // live world (rebuilt on land)
  let cam = { x: 0, y: 0, z: 1 };
  let zoomTgt = 1;
  let chunks = null;     // baked ground canvases
  let pats = {};         // texture patterns
  let ui = null;         // hit rects rebuilt each draw
  let listeners = false;
  let ptr = null;        // the finger on the world: see press()
  let hitFx = {};        // entity id → wobble timer
  let parts = [];        // particles
  let floats = [];       // rising pickup text
  let tapMark = null;
  let tool = 'hand';     // the tool bar: hand / hoe / seeds / can; back to hand on landing and every morning
  let rain = null;       // screen-space rain streaks
  const sfx = (n) => { if (typeof AUDIO !== 'undefined' && AUDIO.play) AUDIO.play(n); };
  function floatText(fx, fy, text, col) { const { x, y } = drawnAt({ x: fx, y: fy }); floats.push({ x, y: y - 40, text, col: col || '#fff', life: 1.3 }); }

  // Tool levels. A save from before them starts at 1, and whoever owned the big can on any world has the level 2 can.
  function ensureTools(s) {
    const t = s.tools = s.tools && typeof s.tools === 'object' ? s.tools : {};
    for (const id of TOOL_IDS) t[id] = clamp(t[id] | 0, 1, 3);
    for (const sv of Object.values(s.overworld)) if (sv && sv.canMax) { if (sv.canMax === CAN_HOLDS[1]) t.can = Math.max(t.can, 2); delete sv.canMax; }
  }
  // Save slot per world. Never wipes on a version bump: missing fields are
  // filled with defaults and malformed ones are coerced, so a farm survives
  // every engine update and a corrupted blob cannot throw mid-landing.
  function ensureSave(s, key) {
    if (!s.overworld || typeof s.overworld !== 'object') s.overworld = {};
    ensureTools(s); let sv = s.overworld[key];
    if (!sv || typeof sv !== 'object') sv = s.overworld[key] = {};
    const isObj = o => o && typeof o === 'object' && !Array.isArray(o);
    // Map resize: tile indices (tilled/crops) and node ids (gone/hits) were written
    // against the old MW; shift them by the settlement origin delta so beds survive.
    { const P0 = PLANS[key] || PLANS.mira, [ox, oy] = P0.origin || [0, 0];
      MW = P0.size[0]; MH = P0.size[1];
      const omw = (sv.mw | 0) || (P0.legacy ? P0.legacy[0] : MW), oox = sv.mw ? (sv.ox | 0) : 0, ooy = sv.mw ? (sv.oy | 0) : 0;
      if ((omw !== MW || oox !== ox || ooy !== oy) && (Array.isArray(sv.tilled) || isObj(sv.crops))) {
        const dx = ox - oox, dy = oy - ooy;
        const mapI = i => { const x = i % omw + dx, y = Math.floor(i / omw) + dy; return inMap(x, y) ? idx(x, y) : -1; };
        if (Array.isArray(sv.tilled)) sv.tilled = sv.tilled.filter(Number.isInteger).map(mapI).filter(i => i >= 0);
        for (const f of ['crops', 'sprinklers', 'bigsprinklers', 'lanterns', 'domes', 'trees']) if (isObj(sv[f])) { const nc = {}; for (const k of Object.keys(sv[f])) { const ni = mapI(+k); if (ni >= 0) nc[ni] = sv[f][k]; } sv[f] = nc; }
        const mapId = id => { const m = /^n_(\d+)_(\d+)$/.exec(id); return m ? 'n_' + (+m[1] + dx) + '_' + (+m[2] + dy) : id; };
        for (const f of ['gone', 'hits']) if (isObj(sv[f])) { const o = {}; for (const k of Object.keys(sv[f])) o[mapId(k)] = sv[f][k]; sv[f] = o; }
      }
      sv.mw = MW; sv.mh = MH; sv.ox = ox; sv.oy = oy; }
    const def = { day: 1, time: DAY_START + 2, can: CAN_HOLDS[0], weather: 'clear' };
    for (const k of Object.keys(def)) if (typeof sv[k] !== typeof def[k] || (typeof sv[k] === 'number' && !isFinite(sv[k]))) sv[k] = def[k];
    for (const k of ['crops', 'gone', 'quests', 'inv', 'flags', 'hits', 'chat', 'friend', 'talked', 'gifted', 'stats', 'plots', 'marks', 'sprinklers', 'bigsprinklers', 'lanterns', 'domes', 'trees', 'chest', 'town', 'told']) if (!isObj(sv[k])) sv[k] = {};
    const L = sv.last; if (!isObj(L) || !(L.t >= 0) || !['seen', 'hold', 'often'].every(k => isObj(L[k])) || !Array.isArray(L.hulls)) delete sv.last; sv.news = Array.isArray(sv.news) ? sv.news.filter(q => isObj(q) && NEIGHBOURS.SHARED[q.k] && q.b > 0 && q.n > 0).slice(0, NEWS) : [];
    for (const k in sv.told) if (!Array.isArray(sv.told[k])) delete sv.told[k];
    if (!isObj(sv.bond)) sv.bond = {}; for (const k in sv.bond) if (!isObj(sv.bond[k])) delete sv.bond[k];
    if (sv.home !== undefined) { const H = sv.home, ok = (q, k) => Array.isArray(q) && (FURNISHING.PRICE[k] ? Number.isInteger(q[0]) && q[0] >= 0 && q[0] < stuffs(k, key).length : !!FURNISHING.THINGS[q[0]]) && q[1] >= 0 && q[2] >= 0; if (!isObj(H) || !isObj(H.at)) delete sv.home; else { for (const k in H.at) if (!ok(H.at[k], k)) delete H.at[k]; H.box = Array.isArray(H.box) ? H.box.filter(q => ok(q)) : []; if (!isObj(H.said)) H.said = {}; H.n = Math.max(H.n | 0, ...Object.values(H.at).map(q => q[2])); } }
    sv.house = clamp(sv.house | 0, 1, 3); for (const k of Object.keys(sv.chest)) if (!GD(k) || !(sv.chest[k] > 0)) delete sv.chest[k]; for (const k of Object.keys(sv.town)) if (!TOWN[k] || !(sv.town[k] > 0)) delete sv.town[k];
    sv.tilled = Array.isArray(sv.tilled) ? sv.tilled.filter(i => Number.isInteger(i) && i >= 0 && i < MW * MH) : [];
    for (const k of Object.keys(sv.trees)) { const t = sv.trees[k], row = isObj(t) && TREE[t.id], i = +k; if (!row || !(i >= MW && i < MW * MH) || i % MW === MW - 1) { delete sv.trees[k]; continue; } t.prog = clamp(+t.prog || 0, 0, row.days); t.wet = t.wet ? 1 : 0; sv.tilled.push(...four(i, MW)); }
    sv.tilled = Array.from(new Set(sv.tilled));
    for (const k of Object.keys(sv.crops)) { const c = sv.crops[k]; if (!isObj(c) || !SEEDS[c.sp] || !(+k >= 0 && +k < MW * MH)) delete sv.crops[k]; else { c.prog = +c.prog || 0; c.wet = c.wet ? 1 : 0; if (c.over != null) c.over = clamp(c.over | 0, 0, 3); } }
    sv.day = Math.max(1, sv.day | 0); if (sv.time >= DAY_END - 0.05) { sv.day++; sv.time = DAY_START; } else if (sv.time < DAY_START) sv.time = DAY_START; sv.can = clamp(sv.can | 0, 0, canMax(s));
    if (!['clear', 'rain', 'ash', 'sand', 'motes'].includes(sv.weather)) sv.weather = 'clear';
    if (sv.orders) sv.orders = Array.isArray(sv.orders) ? sv.orders.filter(o => isObj(o) && ORDERS.includes(o.kind) && sellable(o.k) && o.n > 0 && o.pay > 0 && Number.isInteger(o.until)) : [];
    const herd = l => Array.isArray(l) ? l.filter(isObj).slice(0, STALLS).map(a => ({ name: String(a.name || ANIMALS[key].name), fed: clamp(a.fed | 0, 0, sv.day), due: a.due ? 1 : 0, ready: Math.max(0, a.ready | 0), love: Math.max(0, a.love | 0) })) : [];
    sv.barn = herd(sv.barn); milk(sv.barn, sv.day);
    if (isObj(sv.areas)) for (const rec of Object.values(sv.areas).filter(isObj)) { LandBuild.mend(rec); for (const q of rec.built || []) if ((BUILDINGS.THINGS[q[0]] || {}).herd) q[4] = herd(q[4]); }
    sv.v = SAVE_V;
    return sv;
  }

  // ── layout ───────────────────────────────────────────────────────────────
  const heroAt = (x, y) => ({ kind: 'player', x, y, vx: 0, vy: 0, dir: 'n', heading: -Math.PI / 2, headTo: -Math.PI / 2, speed: 0, pace: WALK, gait: 0, path: null, act: null, swing: null });
  function buildWorld(key, sv) {
    const D = WORLD_DEFS[key] || WORLD_DEFS.mira, P0 = PLANS[key] || PLANS.mira;
    MW = P0.size[0]; MH = P0.size[1];
    const [ox, oy] = P0.origin || [0, 0];
    const shr = r => [r[0] + ox, r[1] + oy, r[2] + ox, r[3] + oy];
    const P = Object.assign({}, P0, {
      pad: [P0.pad[0] + ox, P0.pad[1] + oy], farm: [P0.farm[0] + ox, P0.farm[1] + oy], village: [P0.village[0] + ox, P0.village[1] + oy],
      stream: Object.assign({}, P0.stream, P0.stream.kind === 'ew' ? { at: P0.stream.at + oy } : P0.stream.kind === 'none' ? {} : { at: P0.stream.at + ox, to: P0.stream.to != null ? P0.stream.to + oy : undefined }),
      lake: Object.assign({}, P0.lake, P0.lake.at ? { at: [P0.lake.at[0] + ox, P0.lake.at[1] + oy] } : {}),
      zones: P0.zones.map(z => Object.assign({}, z, { r: shr(z.r) })), quarry: shr(P0.quarry),
      rim: P0.rim ? Object.assign({}, P0.rim, { at: [P0.rim.at[0] + ox, P0.rim.at[1] + oy] }) : undefined,
      home: [ox, oy, ox + (P0.legacy ? P0.legacy[0] : MW), oy + (P0.legacy ? P0.legacy[1] : MH)],   // settlement rect
    });
    const home = P.home, inHome = (x, y) => x >= home[0] - 2 && x < home[2] + 2 && y >= home[1] - 2 && y < home[3] + 2;
    const rnd = mulberry(D.seed || 1337);
    const NODE = v => 'node_' + D.set + '_' + v, PROP = v => 'prop_' + D.set + '_' + v;
    const WAY = v => 'way_' + D.set + '_' + v, SCAT = v => 'scat_' + D.set + '_' + v, VEH = v => 'veh_' + D.set + '_' + v;
    // berry species by tile hash (not rnd()) so the layout stream is untouched
    const BERRY = (x, y) => NODE(D.berries[(x * 7 + y * 13) % D.berries.length]);
    const pick = arr => arr[Math.floor(rnd() * arr.length)];
    const hasLiquid = D.liquid !== 'none';
    const ground = new Uint8Array(MW * MH);
    const reserved = new Uint8Array(MW * MH);   // 1 = keep scatter off, 2 = footprint
    const farmable = new Uint8Array(MW * MH);
    for (let i = 0; i < ground.length; i++) { const r = rnd(); ground[i] = r < 0.08 ? G.PEBBLE : r < 0.15 ? G.FLOWER : G.GRASS; }
    const fill = (x0, y0, x1, y1, tt, res) => { for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) if (inMap(x, y)) { if (tt >= 0) ground[idx(x, y)] = tt; if (res) reserved[idx(x, y)] = 1; } };
    const [px, py] = P.pad, [fx, fy] = P.farm, [vx, vy] = P.village, streetY = vy + 6;

    // ── roads first: pad apron, pad column, main street, farm lane, plaza ──
    fill(px, py, px + 6, py + 4, G.ROAD, true);
    fill(px + 2, py - 1, px + 3, streetY, G.ROAD, true);
    const sx0 = Math.min(vx - 8, px + 2, fx + 3), sx1 = Math.max(vx + 14, px + 3, fx + 3);
    fill(sx0, streetY, sx1, streetY, G.ROAD, true);
    fill(fx + 3, streetY + 1, fx + 3, fy - 1, G.ROAD, true);
    fill(vx, vy, vx + 8, vy + 5, G.PATH, true);
    for (const [cx, cy] of [[vx, vy], [vx + 8, vy], [vx, vy + 5], [vx + 8, vy + 5], [vx + 1, vy], [vx + 7, vy]]) ground[idx(cx, cy)] = G.GRASS;
    fill(vx + 8, vy + 12, vx + 14, vy + 12, G.PATH, true); fill(vx + 11, vy + 7, vx + 11, vy + 12, G.PATH, true);
    fill(sx0 - 1, streetY - 1, sx1 + 1, streetY + 1, -1, true);
    for (const sl of SLOTS) for (const sp of sl.spots) fill(sp[0] + ox - 1, sp[1] + oy - 1, sp[0] + ox + 1, sp[1] + oy + 1, -1, true);
    for (let y = fy - 1; y <= fy + 6; y++) for (let x = fx - 1; x <= fx + 8; x++) reserved[idx(x, y)] = 1;
    for (let y = fy; y <= fy + 5; y++) for (let x = fx; x <= fx + 7; x++) farmable[idx(x, y)] = 1;
    // ── trails: one winding dirt path from a street end toward each far quadrant ──
    const trails = [];
    for (const [qx, qy] of [[0.14, 0.14], [0.86, 0.14], [0.14, 0.86], [0.86, 0.86]]) {
      const tx = clamp(Math.round(MW * qx + (rnd() - 0.5) * 12), 6, MW - 7), ty = clamp(Math.round(MH * qy + (rnd() - 0.5) * 10), 6, MH - 7);
      if (inHome(tx, ty)) continue;
      trails.push([tx, ty]);
      let x = tx < (home[0] + home[2]) / 2 ? sx0 : sx1, y = streetY, guard = 0;
      while ((x !== tx || y !== ty) && guard++ < 900) {
        const i = idx(x, y); if (GFAM[ground[i]] !== 1) ground[i] = G.ROAD; reserved[i] = 1;
        const dx = Math.sign(tx - x), dy = Math.sign(ty - y), r = rnd();
        if (r < 0.5 && dx) x += dx; else if (r < 0.92 && dy) y += dy; else if (dx) x += dx; else y += dy;
      }
    }
    // ── wilderness: biome patches scattered outside the settlement ──
    const WILD = [{ tree: 0.34, hill: true }, { tree: 0.22, berry: 0.07 }, { rock: 0.2, tree: 0.04 }, { tree: 0.14, rock: 0.08, berry: 0.04 }, { tree: 0.3 }, { rock: 0.12, berry: 0.06 }];
    for (let i = 0, tries = 0; i < 10 && tries < 60; tries++) {
      const wdt = 12 + Math.floor(rnd() * 14), hgt = 10 + Math.floor(rnd() * 12);
      const x0 = 5 + Math.floor(rnd() * Math.max(1, MW - 10 - wdt)), y0 = 5 + Math.floor(rnd() * Math.max(1, MH - 10 - hgt));
      if (inHome(x0 + wdt / 2, y0 + hgt / 2)) continue;
      P.zones.push(Object.assign({ r: [x0, y0, x0 + wdt, y0 + hgt] }, WILD[i % WILD.length])); i++;
    }

    // ── water: stream + lake carve around roads; road tiles they cross become bridges ──
    const bridges = [];
    const carve = (x, y) => {
      if (!inMap(x, y)) return; const i = idx(x, y);
      if (reserved[i] === 2) return;
      if (GFAM[ground[i]] === 1) { if (bridges.indexOf(i) < 0) bridges.push(i); ground[i] = G.PATH; return; }
      ground[i] = G.WATER; reserved[i] = 1;
    };
    const wob = (v) => Math.round(Math.sin(v * 0.35) * 1.4 + Math.sin(v * 0.11) * 1.2);
    if (hasLiquid && P.stream.kind === 'ns') for (let y = 0; y < (P.stream.to || MH); y++) { const near = Math.abs(y - streetY) <= 3; const cx = P.stream.at + (near ? 0 : wob(y)); for (let x = cx - 1; x <= cx + 1; x++) carve(x, y); }
    if (hasLiquid && P.stream.kind === 'ew') for (let x = 0; x < MW; x++) { const near = Math.abs(x - (px + 2)) <= 3 || Math.abs(x - (fx + 3)) <= 3; const cy = P.stream.at + (near ? 0 : wob(x)); for (let y = cy - 1; y <= cy + 1; y++) carve(x, y); }
    if (hasLiquid && P.stream.kind === 'diag') for (let y = 0; y < MH; y++) { const cx = Math.round(P.stream.at + (y - oy) * P.stream.slope + wob(y) * 0.5); for (let x = cx - 1; x <= cx + 1; x++) carve(x, y); }
    const blob = (cx, cy, rx, ry) => { for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) { const dx = (x - cx) / rx, dy = (y - cy) / ry; if (dx * dx + dy * dy < 1 + (rnd() - 0.5) * 0.25) carve(x, y); } };
    if (hasLiquid && P.lake.kind === 'w') for (let y = 0; y < MH; y++) { const sx = 3 + Math.round(Math.sin(y * 0.5) * 1.2 + Math.sin(y * 0.17) * 1.5); for (let x = 0; x <= Math.max(1, sx); x++) carve(x, y); }
    if (hasLiquid && P.lake.kind === 'e') for (let y = 0; y < MH; y++) { const sx = 3 + Math.round(Math.sin(y * 0.5) * 1.2 + Math.sin(y * 0.17) * 1.5); for (let x = MW - 1 - Math.max(1, sx); x < MW; x++) carve(x, y); }
    if (hasLiquid && P.lake.kind === 'se') blob(home[2] - 7, home[3] - 8, 9, 6);
    if (hasLiquid && P.lake.kind === 'center') blob(P.lake.at[0], P.lake.at[1], P.lake.r[0], P.lake.r[1]);

    const E = [];
    let nid = 0;
    const add = (o) => { o.id = o.id || (o.kind === 'node' && o.tx != null ? 'n_' + o.tx + '_' + o.ty : o.kind === 'site' && o.tx != null ? 's_' + o.tx + '_' + o.ty : 'e' + (nid++)); E.push(o); return o; };
    const bldg = (id, bkey, tx, ty, fw, fh, wTiles, name, use) => {
      if (D.base && BASE[bkey]) { name = BASE[bkey][1]; bkey = BASE[bkey][0]; }
      if (use === 'cottage') name = D.folk[id === 'h1' ? 0 : LIVES.indexOf(id, 5)].name + (D.base ? '\'s Quarters' : '\'s Cottage');
      const o = add({ id, kind: 'bldg', key: (D.bldgPrefix || ('bldg_' + D.set + '_')) + bkey, x: (tx - Math.floor(fw / 2) + fw / 2) * T, y: (ty + 1) * T, w: wTiles * T, fw, fh, name, use, solid: true, tx, ty, sink: T * 0.22 });
      for (let y = ty - fh + 1; y <= ty; y++) for (let x = tx - Math.floor(fw / 2); x < tx - Math.floor(fw / 2) + fw; x++) if (inMap(x, y)) { reserved[idx(x, y)] = 2; if (ground[idx(x, y)] === G.WATER) ground[idx(x, y)] = G.GRASS; }
      if (inMap(tx, ty + 1)) { reserved[idx(tx, ty + 1)] = 1; if (ground[idx(tx, ty + 1)] === G.WATER) ground[idx(tx, ty + 1)] = G.PATH; }
      return o;
    };
    const prop = (pkey, tx, ty, h, name, kind, extra) => {
      const fw = (extra && extra.fw) || 1;
      for (let x = tx - Math.floor(fw / 2); x < tx - Math.floor(fw / 2) + fw; x++) if (inMap(x, ty) && !reserved[idx(x, ty)]) reserved[idx(x, ty)] = 1;
      return add(Object.assign({ kind: kind || 'prop', key: pkey, x: (tx - Math.floor(fw / 2) + fw / 2) * T, y: (ty + 0.95) * T, h, name, tx, ty }, extra || {}));
    };
    const dry = (x, y) => inMap(x, y) && ground[idx(x, y)] !== G.WATER;

    // ── bridge rails: water beside a bridge tile gets a rail ──────────────
    const railed = new Set();
    for (const bi of bridges) {
      const bx = bi % MW, by = (bi / MW) | 0;
      for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
        const nx = bx + dx, ny = by + dy; if (!inMap(nx, ny)) continue; const ni = idx(nx, ny);
        if (ground[ni] !== G.WATER || railed.has(ni)) continue; railed.add(ni);
        if (dy) prop(WAY('railing'), nx, ny, 0, null, 'prop', { w: T + 6, y: (ny + 0.85) * T, rail: true });
        else prop(WAY('fence_v'), nx, ny, 0, null, 'fencev', { post: WAY('fence_post'), rail: true });
      }
    }

    // ── farmstead ─────────────────────────────────────────────────────────
    const house = bldg('farmhouse', 'town_house', fx + 10, fy + 4, 3, 2, 2.6, 'Your House', 'bed');
    const barn = bldg('barn', 'barn', fx + 15, fy + 3, 3, 2, 3.2, 'Barn', 'barn'), well = prop(WAY('well'), fx + 7, fy - 2, 78, 'Well', 'well', { solid: true });
    if (key === 'mira') { house.model = 'mira_house_1'; barn.model = 'mira_barn'; well.model = 'mira_well'; }   // drawn by bldg_rig.js, on the same tiles
    prop(WAY('craftbench'), fx + 12, fy + 5, 44, 'Craft Bench', 'bldg', { solid: true, use: 'craft', w: T * 1.4, fw: 1, fh: 1 });
    prop(SCAT('scarecrow'), fx - 1, fy + 1, 70, null, 'prop', { solid: true });
    prop(SCAT('bale'), fx + 17, fy + 5, 40, null, 'prop', { solid: true });
    prop(SCAT('bale'), fx + 18, fy + 5, 40, null, 'prop', { solid: true });
    prop(SCAT('trough'), fx + 13, fy + 2, 30);
    prop(VEH('tractor'), fx + 17, fy + 7, 62, null, 'prop', { solid: true, flip: true });
    prop(SCAT('crates'), fx + 12, fy + 6, 44, null, 'prop', { solid: true });
    prop(SCAT('flowers'), fx + 13, fy, 52);
    prop(SCAT('flowers'), fx - 2, fy + 4, 52);
    const fenceH = (x, y, i) => prop(WAY(i % 2 ? 'fence_h_b' : 'fence_h'), x, y, 0, null, 'prop', { solid: true, fw: 2, w: T * 2 + 6 });
    [fx, fx + 2, fx + 6, fx + 8].forEach((x, i) => fenceH(x, fy - 1, i));
    [fx, fx + 2, fx + 4, fx + 6].forEach((x, i) => fenceH(x, fy + 6, i + 1));
    prop(WAY('gate'), fx + 4, fy - 1, 54, null, 'prop', { fw: 2 });   // north gate (open, walkable); sized by height so any aspect matches the fence
    prop(WAY('gate'), fx + 8, fy + 6, 54, null, 'prop', { fw: 2 });   // south gate
    for (let y = fy; y <= fy + 5; y++) { prop(WAY('fence_v'), fx - 1, y, 0, null, 'fencev', { solid: true, post: WAY('fence_post') }); prop(WAY('fence_v'), fx + 8, y, 0, null, 'fencev', { solid: true, post: WAY('fence_post') }); }
    fill(fx + 3, fy - 1, fx + 4, fy - 1, G.ROAD, true);   // north gate; south gate is the gap at fx+7..fx+8

    // ── pad ───────────────────────────────────────────────────────────────
    add({ id: 'ship', kind: 'ship', x: (px + 3.5) * T, y: (py + 3.2) * T, w: 3.4 * T, name: 'Your Ship', use: 'launch', solid: true, tx: px + 3, ty: py + 2, fw: 3, fh: 2 });
    for (let y = py + 1; y <= py + 3; y++) for (let x = px + 2; x <= px + 4; x++) reserved[idx(x, y)] = 2;
    prop(SCAT('crates'), px, py + 1, 44, null, 'prop', { solid: true });
    prop(WAY('signpost'), px + 5, py - 1, 64, 'Signpost', 'sign', { solid: true, text: '← Pad   Town ↑   Farm →' });
    if (dry(px + 6, py + 4)) prop(VEH('rover'), px + 6, py + 4, 54, null, 'prop', { solid: true });

    // ── village ───────────────────────────────────────────────────────────
    bldg('guild', 'traders_guild', vx - 2, vy + 4, 3, 2, 3.0, 'Traders Guild', 'shop');
    bldg('hall', 'city_hall', vx + 4, vy - 2, 4, 2, 3.6, 'Town Hall', 'board');
    bldg('cantina', 'cantina', vx + 11, vy + 4, 3, 2, 3.0, 'Cantina', 'cantina');
    bldg('h1', 'town_house_b', vx - 6, vy + 4, 2, 2, 2.3, 'Cottage', 'cottage');
    bldg('h2', 'town_house_c', vx + 8, vy + 4, 2, 2, 2.3, 'Cottage', 'cottage');
    bldg('h3', 'town_house', vx + 15, vy + 4, 2, 2, 2.4, 'Cottage', 'cottage');
    bldg('h4', 'town_house_b', vx + 9, vy + 11, 2, 2, 2.3, 'Cottage', 'cottage');
    bldg('h5', 'town_house_c', vx + 13, vy + 11, 2, 2, 2.3, 'Cottage', 'cottage');
    // The forge used to stand here, squeezed between h4 and h5. Its old footprint stays
    // reserved until the scatter is done, so every tree and rock keeps its place.
    const oldForge = [[vx + 10, vy + 10], [vx + 11, vy + 10], [vx + 10, vy + 11], [vx + 11, vy + 11]].map(([x, y]) => idx(x, y));
    for (const i of oldForge) { reserved[i] = 2; if (ground[i] === G.WATER) ground[i] = G.GRASS; }
    // buildings dry out the water they stand on: a bridge rail left there guards nothing
    for (let i = E.length - 1; i >= 0; i--) if (E[i].rail && ground[idx(E[i].tx, E[i].ty)] !== G.WATER) E.splice(i, 1);
    prop(WAY('well'), vx + 4, vy + 2, 78, 'Plaza Well', 'well', { solid: true });
    prop(WAY('bench'), vx + 1, vy + 1, 34, null, 'prop', { solid: true });
    prop(WAY('bench'), vx + 7, vy + 1, 34, null, 'prop', { solid: true, flip: true });
    prop(WAY('lamp'), vx + 2, vy + 2, 60, null, 'prop', { solid: true });
    prop(WAY('lamp'), vx + 6, vy + 2, 60, null, 'prop', { solid: true });
    prop(WAY('signpost'), vx + 1, vy + 5, 64, 'Signpost', 'sign', { solid: true, text: 'Plaza · Guild ←  Hall ↑  Cantina →' });
    if (dry(vx - 9, vy + 5)) prop(VEH('pickup'), vx - 9, vy + 5, 58, null, 'prop', { solid: true });
    if (dry(vx + 14, vy + 7)) prop(VEH('van'), vx + 14, vy + 7, 58, null, 'prop', { solid: true, flip: true });
    prop(SCAT('crates'), vx - 4, vy + 5, 44, null, 'prop', { solid: true });
    if (dry(vx - 15, vy + 1) && !reserved[idx(vx - 15, vy + 1)]) prop(WAY('wreck'), vx - 15, vy + 1, 70, 'Old Wreck', 'prop', { solid: true });

    // ── orchard, quarry, zones, rim, border ───────────────────────────────
    for (const y of [fy - 5, fy - 3, fy - 2]) for (const x of [fx - 5, fx - 3, fx - 1]) if (dry(x, y) && !reserved[idx(x, y)]) prop(BERRY(x, y), x, y, 44, 'Berry Bush', 'node', { node: 'berry', solid: true });
    const [qx0, qy0, qx1, qy1] = P.quarry;
    for (let i = 0; i < 14; i++) { const x = qx0 + Math.floor(rnd() * (qx1 - qx0 + 1)), y = qy0 + Math.floor(rnd() * (qy1 - qy0 + 1)); if (dry(x, y) && !reserved[idx(x, y)]) prop(NODE(pick(D.rocks)), x, y, 46, 'Rock', 'node', { node: 'rock', solid: true }); }
    const SITE = v => 'site_' + D.set + '_' + v, siteKeys = Object.keys(SITES);
    const siteSpots = [];
    const siteAt = (x, y, type) => {
      const def = SITES[type], half = Math.floor(def.fw / 2);
      for (let yy = y - 1; yy <= y + 1; yy++) for (let xx = x - half - 1; xx <= x - half + def.fw; xx++) if (!inMap(xx, yy) || reserved[idx(xx, yy)] || GSOLID[ground[idx(xx, yy)]] || band(xx, yy)) return false;
      if (siteSpots.some(([sx, sy]) => Math.abs(sx - x) + Math.abs(sy - y) < 12)) return false;
      for (let yy = y - 1; yy <= y + 1; yy++) for (let xx = x - half - 1; xx <= x - half + def.fw; xx++) reserved[idx(xx, yy)] = 1;   // apron keeps scatter off
      prop(SITE(type), x, y, def.h, def.name, 'site', { site: type, solid: true, fw: def.fw });
      siteSpots.push([x, y]); return true;
    };
    const band = (x, y) => x < 4 || x >= MW - 4 || y < 4 || y >= MH - 4;
    for (const [tx, ty] of trails) { const type = pick(siteKeys); for (let k = 0; k < 20 && !siteAt(tx + Math.round((rnd() - 0.5) * 6), ty + Math.round((rnd() - 0.5) * 6), type); k++); }
    for (let i = 0, tries = 0; i < 12 && tries < 400; tries++) {
      const x = 6 + Math.floor(rnd() * (MW - 12)), y = 6 + Math.floor(rnd() * (MH - 12));
      if (inHome(x, y)) continue;
      if (siteAt(x, y, pick(siteKeys))) i++;
    }
    const tree = (x, y, kind) => prop(kind, x, y, /pine|spire|crystal|joshua|jungle_b/.test(kind) ? 104 : /cactus|fern|lichen/.test(kind) ? 80 : 96, 'Tree', 'node', { node: 'tree', solid: true });
    // ── old homesteads: two overgrown, broken-fenced farms out in the wilderness ──
    // Bought as a deed once the planet quest line has progressed, then repaired with
    // materials (see openHomesteadDialog). Overgrowth is seeded here so it is there to clear.
    const homesteads = [];
    const HOMES = [{ name: 'Harrow Farm', price: 700, repair: { wood: 8, stone: 6 } }, { name: 'Ridge Steading', price: 1300, repair: { wood: 10, stone: 8, plank: 2 } }, { name: 'Far Acre', price: 2200, repair: { wood: 12, stone: 10, plank: 4, brick: 2 } }];
    for (let n = 0, tries = 0; n < 3 && tries < 600; tries++) {
      // one per third of the compass so the farms ring the town instead of clustering
      const ang = (n + 0.15 + rnd() * 0.7) * Math.PI * 2 / 3 + 0.4, dist = 24 + n * 5 + rnd() * 12, cx = Math.round(fx + 4 + Math.cos(ang) * dist), cy = Math.round(fy + 3 + Math.sin(ang) * dist);
      const r = [cx - 5, cy - 3, cx + 4, cy + 3];
      let ok = true;
      for (let y = r[1] - 2; y <= r[3] + 2 && ok; y++) for (let x = r[0] - 2; x <= r[2] + 2; x++) if (!inMap(x, y) || reserved[idx(x, y)] || GSOLID[ground[idx(x, y)]] || band(x, y) || inHome(x, y) && Math.hypot(x - fx, y - fy) < 22) { ok = false; break; }
      if (!ok || homesteads.some(h => Math.abs(h.cx - cx) + Math.abs(h.cy - cy) < 24)) continue;
      for (let y = r[1] - 1; y <= r[3] + 1; y++) for (let x = r[0] - 1; x <= r[2] + 1; x++) reserved[idx(x, y)] = 1;
      homesteads.push(Object.assign({ id: 'homestead' + (n + 1), kind: 'homestead', cx, cy, r, open: '', gate: n }, HOMES[n]));
      for (let y = r[1]; y <= r[3]; y++) for (let x = r[0]; x <= r[2]; x++) {
        if (y <= r[1] + 1 && Math.abs(x - cx) <= 1) continue;   // farmhouse footprint stays clear
        if (rnd() < 0.32) { const rr = rnd(); if (y === r[3] && x <= r[0] + 2) continue;   // deed sign tile + neighbours stay clear so the sign can be tapped
          if (rr < 0.5) tree(x, y, NODE(pick(D.trees))); else if (rr < 0.8) prop(NODE(pick(D.rocks)), x, y, 46, 'Rock', 'node', { node: 'rock', solid: true }); else prop(BERRY(x, y), x, y, 44, 'Berry Bush', 'node', { node: 'berry', solid: true }); }
      }
      n++;
    }
    // ── interior entrances: a cave, the freighter, the old hall, and the Warden vault, sealed until the chain is done ──
    const DNG = v => 'dng_' + D.set + '_' + v;
    for (const en of CAVES.DOORS) {
      for (let tries = 0; tries < 300; tries++) {
        const ang = rnd() * Math.PI * 2, dist = 18 + rnd() * 30, x = Math.round(fx + 4 + Math.cos(ang) * dist), y = Math.round(fy + 3 + Math.sin(ang) * dist);
        let ok = true; for (let yy = y - 1; yy <= y + 1 && ok; yy++) for (let xx = x - 2; xx <= x + 2; xx++) if (!inMap(xx, yy) || reserved[idx(xx, yy)] || GSOLID[ground[idx(xx, yy)]] || band(xx, yy) || (inHome(xx, yy) && Math.hypot(xx - fx, yy - fy) < 16)) { ok = false; break; }
        if (!ok || E.some(e => e.kind === 'door' && Math.abs(e.tx - x) + Math.abs(e.ty - y) < 16)) continue;
        for (let yy = y - 1; yy <= y + 1; yy++) for (let xx = x - 2; xx <= x + 2; xx++) reserved[idx(xx, yy)] = 1;
        prop(DNG(en.art), x, y, 112, en.name, 'door', Object.assign({}, en, { solid: true, fw: 3, id: 'door_' + en.id, door: en.id }));
        break;
      }
    }
    // ── glyph stones (lore) ──
    for (let n = 0, tries = 0; n < CAVES.STONES && tries < 400; tries++) {
      const x = 5 + Math.floor(rnd() * (MW - 10)), y = 5 + Math.floor(rnd() * (MH - 10));
      if (reserved[idx(x, y)] || GSOLID[ground[idx(x, y)]] || (n < CAVES.STONES - 2 ? inHome(x, y) && Math.hypot(x - fx, y - fy) < 14 : false)) continue;
      if (E.some(e => e.kind === 'relic' && Math.abs(e.tx - x) + Math.abs(e.ty - y) < 14)) continue;
      prop(DNG('shrine'), x, y, 58, 'Glyph Stone', 'relic', { solid: true, id: 'relic_' + n }); n++;
    }
    const zoneAt = (x, y) => P.zones.find(z => x >= z.r[0] && x <= z.r[2] && y >= z.r[1] && y <= z.r[3]);
    for (let y = 1; y < MH - 1; y++) for (let x = 1; x < MW - 1; x++) {
      const i = idx(x, y); if (reserved[i] || GSOLID[ground[i]] || band(x, y)) continue;
      const z = zoneAt(x, y), dT = z && z.tree != null ? z.tree : P.base, dR = z && z.rock != null ? z.rock : P.rockBase, dB = z && z.berry != null ? z.berry : 0;
      const r = rnd();
      if (r < dT) tree(x, y, NODE(z && z.hill ? D.hill : (rnd() < 0.85 ? pick(D.trees) : D.hill)));
      else if (r < dT + dR) prop(NODE(pick(D.rocks)), x, y, 46, 'Rock', 'node', { node: 'rock', solid: true });
      else if (r < dT + dR + dB) prop(BERRY(x, y), x, y, 44, 'Berry Bush', 'node', { node: 'berry', solid: true });
    }
    if (P.rim) { const [rcx, rcy] = P.rim.at; for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) { const d = Math.hypot(x - rcx, y - rcy); const i = idx(x, y); if (Math.abs(d - P.rim.r) < 0.8 && !reserved[i] && !GSOLID[ground[i]]) { add({ kind: 'deco', key: NODE(pick(D.rocks)), x: (x + 0.5) * T, y: (y + 0.95) * T, h: 46 + rnd() * 20, flip: rnd() < 0.5, solid: true, tx: x, ty: y }); reserved[i] = 2; } } }
    const wood = (x, y, dense) => {
      if (!inMap(x, y)) return; const i = idx(x, y); if (reserved[i] === 2 || GFAM[ground[i]] !== 0) return;
      if (!dense && rnd() < 0.45) return;
      const k = NODE(rnd() < 0.3 ? D.hill : pick(D.trees));
      add({ kind: 'deco', key: k, x: (x + 0.5 + (rnd() - 0.5) * 0.7) * T, y: (y + 0.95 + (rnd() - 0.5) * 0.5) * T, h: 88 + rnd() * 26, flip: rnd() < 0.5, solid: true, tx: x, ty: y });
      reserved[i] = 2;
    };
    for (let x = 0; x < MW; x++) { for (let y = 0; y < 3; y++) wood(x, y, true); wood(x, 3, false); for (let y = MH - 3; y < MH; y++) wood(x, y, true); wood(x, MH - 4, false); }
    for (let y = 0; y < MH; y++) { if (P.lake.kind !== 'e' || !hasLiquid) { for (let x = MW - 3; x < MW; x++) wood(x, y, true); wood(MW - 4, y, false); } if (P.lake.kind !== 'w' || !hasLiquid) { for (let x = 0; x < 3; x++) wood(x, y, true); wood(3, y, false); } }
    const SC = ['bush_round', 'flower_pink', 'flower_white', 'grass_tuft_a', 'grass_tuft_b', 'pebble_cluster', 'stone_mossy', 'stump_small'];
    for (let i = 0; i < (MW * MH) / 14; i++) {
      const x = 1 + Math.floor(rnd() * (MW - 2)), y = 1 + Math.floor(rnd() * (MH - 2));
      const g = ground[idx(x, y)];
      if (reserved[idx(x, y)] || GFAM[g] !== 0) continue;
      let k = SC[Math.floor(rnd() * SC.length)];
      const nearWater = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => inMap(x + dx, y + dy) && ground[idx(x + dx, y + dy)] === G.WATER);
      if (nearWater && D.liquid === 'water') k = 'reed_clump';
      const h = k === 'bush_round' ? 40 : k.indexOf('flower') === 0 ? 22 : k === 'stump_small' ? 28 : k === 'stone_mossy' ? 26 : k === 'reed_clump' ? 40 : 20;
      add({ kind: 'deco', key: PROP(k), x: (x + rnd()) * T, y: (y + 0.4 + rnd() * 0.6) * T, h, flip: rnd() < 0.5 });
    }

    // ── late additions: nothing above may move, so these draw no rnd() ─────
    for (const i of oldForge) reserved[i] = 1;
    bldg('h6', 'blacksmith', vx + 5, vy + 9, 2, 2, 2.3, 'Forge', 'forge');   // open ground on all six maps
    // A cramped map (Vesper) can miss homesteads in the pass above. The rest go in here,
    // with their own generator, around the trees already standing: those become the
    // overgrowth to clear. The fence line, house, well and sign tiles must be free, so the
    // search ring widens until a clearing turns up.
    if (homesteads.length < HOMES.length) {
      const rnd2 = mulberry((D.seed || 1337) ^ 0x5eed), nodeAt = new Set(), full = new Set();
      for (const e of E) if (e.tx != null) { full.add(idx(e.tx, e.ty)); if (e.kind === 'node') nodeAt.add(idx(e.tx, e.ty)); }
      for (let n = homesteads.length, tries = 0; n < HOMES.length && tries < 20000; tries++) {
        const ang = rnd2() * Math.PI * 2, dist = 24 + n * 5 + rnd2() * (12 + tries / 500), cx = Math.round(fx + 4 + Math.cos(ang) * dist), cy = Math.round(fy + 3 + Math.sin(ang) * dist);
        const r = [cx - 5, cy - 3, cx + 4, cy + 3];
        if (homesteads.some(h => Math.abs(h.cx - cx) + Math.abs(h.cy - cy) < 24)) continue;
        let ok = true;
        for (let y = r[1] - 2; y <= r[3] + 2 && ok; y++) for (let x = r[0] - 2; x <= r[2] + 2; x++) {
          const i = idx(x, y), ring = x === r[0] - 1 || x === r[2] + 1 || y === r[1] - 1 || y === r[3] + 1;
          const kept = ring || (y <= r[1] + 2 && Math.abs(x - cx) <= 1) || (x === r[2] - 1 && y === r[1] + 1) || (y === r[3] && x <= r[0] + 2);
          if (!inMap(x, y) || band(x, y) || GFAM[ground[i]] !== 0 || (reserved[i] && !nodeAt.has(i)) || (kept && full.has(i)) || (inHome(x, y) && Math.hypot(x - fx, y - fy) < 22)) { ok = false; break; }
        }
        if (!ok) continue;
        for (let y = r[1] - 1; y <= r[3] + 1; y++) for (let x = r[0] - 1; x <= r[2] + 1; x++) reserved[idx(x, y)] = 1;
        homesteads.push(Object.assign({ id: 'homestead' + (n + 1), kind: 'homestead', cx, cy, r, open: '', gate: n }, HOMES[n])); n++;
      }
    }

    // Landmarks: one near the end of each trail, with a path on to it. They have their own generator and
    // take open ground only (loose tufts are all that is cleared), with a free ring round them, so no
    // tree, farm or way in moves and no way is ever closed.
    const marks = [], rnd3 = mulberry((D.seed || 1337) ^ 0x1a4d), shut = new Uint8Array(MW * MH);
    for (let i = 0; i < shut.length; i++) if (GSOLID[ground[i]]) shut[i] = 1;
    for (const e of E) if (e.solid) footprint(e, i => { shut[i] = 1; });
    for (const h of homesteads) for (let y = h.r[1] - 1; y <= h.r[3] + 1; y++) for (let x = h.r[0] - 1; x <= h.r[2] + 1; x++) shut[idx(x, y)] = 1;
    (typeof LandmarkRig === 'undefined' ? [] : LandmarkRig.of(key)).forEach((d, n) => {
      if (!trails[n]) return; const [ex, ey] = trails[n];
      const from = new Int32Array(MW * MH).fill(-1), q = [idx(ex, ey)]; from[q[0]] = q[0];   // every tile the trail's end leads to
      for (let k = 0; k < q.length; k++) for (const j of [1, -1, MW, -MW]) { const i = q[k] + j; if (from[i] < 0 && !shut[i]) { from[i] = q[k]; q.push(i); } }   // the border is solid, so i stays on the map
      for (let tries = 0; tries < 9000; tries++) {
        const r = 4 + tries / 250, x0 = ex + Math.round((rnd3() - 0.5) * 2 * r) - d.left, y1 = ey + Math.round((rnd3() - 0.5) * 2 * r), y0 = y1 - d.fh + 1, x1 = x0 + d.fw - 1;
        let ok = true;
        for (let y = y0 - 1; y <= y1 + 2 && ok; y++) for (let x = x0 - 1; x <= x1 + 1; x++) if (!inMap(x, y) || band(x, y) || inHome(x, y) || reserved[idx(x, y)] || GFAM[ground[idx(x, y)]] !== 0) { ok = false; break; }
        const tx = x0 + d.left, door = idx(tx, y1 + 1);
        if (!ok || from[door] < 0 || E.some(e => (e.kind === 'door' || e.kind === 'relic' || e.kind === 'site') && e.tx >= x0 - 2 && e.tx <= x1 + 2 && e.ty >= y0 - 6 && e.ty <= y1 + 4)) continue;   // it is tall: nothing worth finding may hide behind it
        const path = new Set(); for (let i = door; from[i] !== i; i = from[i]) { if (GFAM[ground[i]] === 0) ground[i] = G.ROAD; reserved[i] = 1; path.add(i); }
        const e = add({ id: 'lm_' + d.id, kind: 'landmark', lm: d, model: d.id, key: 'site_' + D.set + '_ruin_tower', name: d.name, x: (tx + 0.5) * T, y: (y1 + 1) * T, h: 152, tx, ty: y1, fw: d.fw, fh: d.fh, left: d.left, open: d.open, solid: true });
        for (let y = y0 - 1; y <= y1 + 2; y++) for (let x = x0 - 1; x <= x1 + 1; x++) reserved[idx(x, y)] = 1;
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) path.add(idx(x, y));
        footprint(e, i => { shut[i] = 1; reserved[i] = 2; });
        for (let i = E.length - 1; i >= 0; i--) if (E[i].kind === 'deco' && !E[i].solid && path.has(idx(Math.floor(E[i].x / T), Math.floor(E[i].y / T)))) E.splice(i, 1);
        marks.push(e); break;
      }
    });

    // ── people: slots relative to the anchors ─────────────────────────────
    const b0 = bridges.length ? bridges[Math.floor(bridges.length / 2)] : null, bx = b0 != null ? b0 % MW : vx + 4, by = b0 != null ? (b0 / MW) | 0 : vy + 2;
    const SPOTS = [
      [[fx + 1, fy + 3], [fx + 4, fy + 4], [fx + 6, fy - 2]], [[vx + 11, vy + 5], [vx + 12, vy + 7], [vx + 9, vy + 5]], [[vx - 1, vy + 5], [vx + 1, vy + 4]],
      [[vx + 5, vy + 5], [vx + 4, vy + 3], [vx + 7, vy + 4]], [[vx + 3, vy + 2], [vx + 1, vy + 3], [vx + 6, vy + 2], [vx + 4, vy + 5], [vx - 6, vy + 6]], [[vx + 15, vy + 5], [vx + 14, vy + 3]],
      [[px + 7, py + 2], [px + 8, py], [px + 9, py + 3]], [[fx - 4, fy - 4], [fx - 2, fy - 2], [fx - 5, fy - 1]], [[bx - 2, by + 4], [bx - 1, by + 8], [bx - 3, by + 2], [bx - 2, by - 6]],
    ];
    const npcs = D.folk.map((f, si) => { const n = Object.assign({ slot: si, spots: SPOTS[si], role: SLOTS[si].role, kid: SLOTS[si].kid, key: 'folk_' + D.set + '_' + folkArt(D.set, si) }, f), look = typeof CharRig !== 'undefined' ? CharRig.look(D.set, folkArt(D.set, si)) : null; return { id: n.id, kind: 'npc', def: n, key: n.key, look, name: n.name, h: HERO_H * (look && look.h || 1), x: (n.spots[0][0] + 0.5) * T, y: (n.spots[0][1] + 0.9) * T, path: null, wait: 2 + Math.random() * 5, heading: Math.PI / 2, spot: 0 }; });
    for (const n of npcs) E.push(n);
    const player = heroAt((px + 6.5) * T, (py + 2.4) * T);
    E.push(player);

    const world = { key, def: D, plan: P, sv, ground, reserved, farmable, E, npcs, player, trails, marks, loot: lootPool(D, key), street: [sx0, sx1, streetY], solid: null, byId: {}, dlg: null, fade: 1, fadeDir: -1, fadeMsg: '', launching: false, seedSel: 0, dayT: 0, farm: [fx, fy], grove: P.zones[0] ? [(P.zones[0].r[0] + P.zones[0].r[2]) >> 1, (P.zones[0].r[1] + P.zones[0].r[3]) >> 1] : [vx, vy] };
    for (const e of E) if (e.id) world.byId[e.id] = e;
    for (const k of Object.keys(sv.gone)) if (/^[ns]_/.test(k) && !world.byId[k]) delete sv.gone[k];   // interior ids (i_…) keep their state
    if (sv.hits) for (const k of Object.keys(sv.hits)) if (/^[ns]_/.test(k) && !world.byId[k]) delete sv.hits[k];
    for (const i of sv.tilled) ground[i] = G.SOIL;
    world.lots = definePlots(world, fx, fy).concat(homesteads); world.plots = world.lots.filter(pl => pl.kind === 'homestead' || sv.plots[pl.id]);   // lots: kept free by what is built later, so that it stands where it always stood
    for (const pl of world.plots) { if (pl.kind === 'homestead') setHomestead(world, pl, sv.plots[pl.id] | 0, true); else applyPlot(world, pl); }
    if (!sv.flags.seeded) {
      sv.flags.seeded = true;
      for (let y = fy + 1; y <= fy + 2; y++) for (let x = fx + 1; x <= fx + 4; x++) { ground[idx(x, y)] = G.SOIL; sv.tilled.push(idx(x, y)); }
      sv.crops[idx(fx + 1, fy + 1)] = { sp: D.crops[0], prog: 0, wet: 1 };
      sv.crops[idx(fx + 2, fy + 1)] = { sp: D.crops[1], prog: 2, wet: 0 };
      sv.crops[idx(fx + 3, fy + 1)] = { sp: D.crops[2], prog: 9, wet: 0 };
      startRules(world);
    }
    rebuildSolid(world); addPen(world); setHouse(world); buildTown(world); if (sv.flags.mayor) deputise(world);
    world.folk = [player, ...npcs].map(who => ({ who, x: 0, y: 0, dir: 0 }));
    world.life = Ambient.start(key, { seed: D.seed, ground: (tx, ty) => inMap(tx, ty) && !world.stands[ty * MW + tx] ? LIFE_GROUND[world.ground[ty * MW + tx]] || 'solid' : 'solid', lamps: E.filter(e => e.key === WAY('lamp')).map(e => ({ x: e.x, y: e.y, h: 46 })) });
    // every waypoint and spawn must be walkable: nudge to the nearest open tile
    clearSpots(world); for (const n of npcs) { const s0 = n.def.spots[0]; n.x = (s0[0] + 0.5) * T; n.y = (s0[1] + 0.9) * T; }
    { const ps = nearestOpen(world, Math.floor(player.x / T), Math.floor(player.y / T)); player.x = (ps[0] + 0.5) * T; player.y = (ps[1] + 0.5) * T; }
    settleFolk(world); return world;
  }

  // The tiles e stands on; `open` lists the columns one can walk through (an arch).
  function footprint(e, f) {
    const fw = e.fw || 1, fh = e.fh || 1, x0 = e.tx - (e.left != null ? e.left : Math.floor(fw / 2));
    for (let y = e.ty - fh + 1; y <= e.ty; y++) for (let k = 0; k < fw; k++) if (inMap(x0 + k, y) && !(e.open && e.open.includes(k))) f(idx(x0 + k, y));
  }
  const LIFE_GROUND = { [G.GRASS]: 'soft', [G.PEBBLE]: 'soft', [G.FLOWER]: 'soft', [G.PATH]: 'dust', [G.ROAD]: 'dust', [G.WATER]: 'wet', [G.SOIL]: 'bed', [G.HARVEST]: 'bed' };   // for ambient.js
  // Each fruit tree as a thing of the world that can be tapped; the land draws it. Only its trunk is in the way (`stem` in orchard_rig.js).
  function standTrees(world) {
    const { trees } = world.sv, was = new Map(); for (const e of world.E) if (e.kind === 'fruit') was.set(e.tree, e); if (!was.size && !Object.keys(trees).length) return;
    world.E = world.E.filter(e => e.kind !== 'fruit'); for (const e of was.values()) delete world.byId[e.id]; world.staticSorted = null;
    for (const k in trees) { const i = +k, t = trees[k], row = TREE[t.id], tx = i % MW, ty = (i / MW) | 0, e = Object.assign(was.get(i) || {}, { id: 'tree_' + i, kind: 'fruit', tree: i, t, name: row.name, tx, ty, left: 0, fw: 2, fh: 2, x: (tx + 1) * T, y: ty * T, look: { id: OrchardRig.pieceOf(t.id, OrchardRig.stateOf(row, t.prog)), X: tx, Y: ty, o: {}, many: 0 } }); world.E.push(e); world.byId[e.id] = e; }
  }
  function rebuildSolid(world) {
    if (!world.interior && !world.top) standTrees(world);
    const own = !(world.areas && world.areas.whole) && world.tract && world.tract.wild; if (own) standTract(world); if (areaOf(world)) { standMet(world); standCore(world); }
    world.dig = null; const sol = new Uint8Array(MW * MH), stands = new Uint8Array(MW * MH);   // stands: anything at all, walked through or not
    for (let i = 0; i < sol.length; i++) if (GSOLID[world.ground[i]]) sol[i] = 1;
    for (const e of world.E) {
      if (MOVERS[e.kind] || isGone(world, e)) continue;
      if (e.tx == null) { const x = Math.floor(e.x / T), y = Math.floor((e.y - 1) / T); if (inMap(x, y)) stands[idx(x, y)] = 1; continue; }
      footprint(e, i => { stands[i] = 1; if (e.solid) sol[i] = 1; });
    }
    if (!world.interior && !world.top) for (const P of Object.values(PIECES)) if (P.solid) for (const i in world.sv[P.at]) sol[i] = 1;
    world.solid = sol; world.stands = stands; if (!world.room || !world.room.plan.place) return;
    if (world.areas && world.areas.whole) { const { plan } = world.room; for (let i = 0; i < sol.length; i++) if (!plan.bare(i % MW, (i / MW) | 0)) sol[i] = 1; return; }
    if (world.areas && !world.top) scatter(world); settleLand(world); if (own) settleHerds(world); if (world.interior && world.top) lightCave(world);
  }
  // Underground: the core lies there while it is looked for, and whatever shines there now lights the dark.
  function standCore(world) {
    const at = world.room.plan.def.core, id = 'core_' + world.key, was = world.byId[id], on = !!at && coreHunt(world); if (!!was === on || !at) return; world.E = world.E.filter(e => e !== was); delete world.byId[id];
    if (on) world.E.push(world.byId[id] = { ...coreOf(world), light: null, tx: at[0], ty: at[1], x: (at[0] + 0.5) * T, y: (at[1] + 0.5) * T });
  }
  function lightCave(world) { const { plan } = world.room; world.E = [...world.E.filter(e => !e.glim), ...[...plan.things, ...plan.placed.values()].filter(t => t.P.glow).map(t => ({ kind: 'deco', glim: 1, light: t.P.glow[2], x: t.at.x, y: t.at.y }))]; }
  // The rule of this cave, if it has one (land_caves.js says what it may do).
  function tickRule(dt) {
    const R = w.room.plan.def.rule, p = w.player, x = p.x / T, y = p.y / T; if (!R) return; const q = w.ruled = w.ruled || { R, t: 0, stand: {}, mem: {}, say: text => say(text, '#cfd8ff', 3), ground: w.room.plan.ground, free: (a, b) => walkable(w, a, b) };
    Object.assign(q, { t: q.t + dt, dt, hour: w.sv.time, x, y, go: [p.vx, p.vy] }); R.tick(q); [p.vx, p.vy] = q.go; if (q.halt) { q.halt = 0; p.path = null; p.wpT = 0; p.wpD = null; p.queue = null; if (p.act && Math.hypot(p.act.x - p.x, p.act.y - p.y) > p.act.range) p.act = null; } const now = JSON.stringify(q.stand); if (q.now === now) return;
    const here = Object.values(q.stand).some(([id, a, b]) => !LandPieces.PIECES[id].walk && Math.hypot(a + 0.5 - x, b + 0.5 - y) < 1); if (!here) { q.now = now; q.stands = JSON.parse(now); rebuildSolid(w); }   // nothing is set on the hero: it waits until they have gone on
  }
  const isGone = (world, e) => !!e.in || !!((e.kind === 'node' || e.kind === 'site') && world.sv.gone[e.id]);
  const walkable = (world, tx, ty) => inMap(tx, ty) && !world.solid[idx(tx, ty)];

  // ── discovery ────────────────────────────────────────────────────────────
  // Both maps are dark until the hero has been near. Land is remembered in 4 x 4 tile cells: world.seen while
  // landed, sv.seen (hex, four cells a digit) in the save. sv.marks: places a record told of, shown before they are seen.
  const CELL = 4, SIGHT = 9, REACH = 4, VISTA = 20, EXPLORE = [[50, 200], [100, 600]];   // tiles, tiles, tiles, tiles; [percent, credits], each paid once
  const cellAt = (world, tx, ty) => Math.floor(ty / CELL) * world.cw + Math.floor(tx / CELL);
  const known = (world, tx, ty) => inMap(tx, ty) && !!world.seen[cellAt(world, tx, ty)];
  const explored = (world) => { const M = world.areas ? Object.values(world.areas.maps).filter(m => !m.fleeting) : [world]; return Math.floor(100 * M.reduce((n, m) => n + m.seenN, 0) / M.reduce((n, m) => n + m.seen.length, 0)); };
  const coreHunt = (world) => (world.sv.quests['q_core_' + world.key] | 0) === 1 && !world.sv.flags['core_' + world.key];   // the job names the freighter, and the compass points at it
  const foundOut = (world, e) => known(world, e.tx, e.ty) || !!world.sv.marks[e.id] || (e.id === 'door_wreck1' && coreHunt(world)) || (e.sealed && sealReady(world)) || (e.kind === 'relic' && hasRing('vesper', world.state));
  const sealReady = (world) => questChain(world.def).every(q => (world.sv.quests[q] | 0) === 2);   // the job board is done: the vault may be opened
  const lostCrashes = (world) => (world.sv.events || []).filter(ev => !ev.found);
  // Where to look for a crash: a circle (tiles) with the wreck somewhere inside.
  const searchArea = (ev) => { let h = 7; for (const c of ev.id) h = (h * 31 + c.charCodeAt(0)) >>> 0; return { x: ev.tx + h % 9 - 4, y: ev.ty + (h >> 5) % 9 - 4, r: 8 }; };
  const hexOf = S => { let hex = ''; for (let i = 0; i < S.length; i += 4) hex += (S[i] | S[i + 1] << 1 | S[i + 2] << 2 | S[i + 3] << 3).toString(16); return hex; };
  function see(world, tx, ty, r) {
    const sv = world.sv, S = world.seen, n0 = world.seenN;
    for (let cy = Math.max(0, Math.floor((ty - r) / CELL)); cy < world.ch && cy * CELL <= ty + r; cy++) for (let cx = Math.max(0, Math.floor((tx - r) / CELL)); cx < world.cw && cx * CELL <= tx + r; cx++) {
      const i = cy * world.cw + cx; if (!S[i] && Math.hypot((cx + 0.5) * CELL - tx - 0.5, (cy + 0.5) * CELL - ty - 0.5) <= r) { S[i] = 1; world.seenN++; }
    }
    if (world.seenN === n0) return;
    if (!world.top) sv.seen = hexOf(S); else { const id = world.room.area, m = world.areas.maps[id]; m.seenN = world.seenN; if (!m.fleeting) (sv.areas[id] = sv.areas[id] || {}).seen = hexOf(S); }
    for (const [pct, pay] of EXPLORE) if (explored(world) >= pct && !sv.flags['map_' + pct]) { sv.flags['map_' + pct] = 1; s_credits(world, pay); sfx('ow_quest'); say((pct < 100 ? 'Half of ' + world.def.name + ' is on your map' : 'Every corner of ' + world.def.name + ' is on your map') + ': +' + pay + '◈', '#ffd24a', 4); }
  }
  // On landing. A save from before the dark map keeps all it can prove: the settlement, owned land, and
  // the ground round everything felled, mined, salvaged, opened or read.
  function openMap(world) {
    const sv = world.sv, H = world.plan.home;
    world.cw = Math.ceil(MW / CELL); world.ch = Math.ceil(MH / CELL); world.seen = new Uint8Array(world.cw * world.ch); world.seenN = 0;
    const n = Math.ceil(world.seen.length / 4);
    if (typeof sv.seen === 'string' && sv.seen.length === n && /^[0-9a-f]+$/.test(sv.seen)) { for (let i = 0; i < world.seen.length; i++) if (parseInt(sv.seen[i >> 2], 16) >> (i & 3) & 1) { world.seen[i] = 1; world.seenN++; } return; }
    const rect = (x0, y0, x1, y1) => { for (let y = y0; y <= y1; y += CELL) for (let x = x0; x <= x1; x += CELL) see(world, x, y, CELL); };
    const fresh = world.fresh = sv.day === 1 && !Object.keys(sv.gone).length; rect(H[0], H[1], H[2] - 1, H[3] - 1);
    const goal = explored(world) + 20; if (fresh && hasRing('selene', world.state)) for (let n = CELL; explored(world) < goal; n += CELL) rect(Math.max(0, H[0] - n), Math.max(0, H[1] - n), Math.min(MW, H[2] + n) - 1, Math.min(MH, H[3] + n) - 1);
    for (const pl of world.plots) if (sv.plots[pl.id]) rect(pl.r[0] - 2, pl.r[1] - 2, pl.r[2] + 2, pl.r[3] + 2);
    const been = [...Object.keys(sv.gone), ...Object.keys(sv.hits), ...Object.keys(sv.flags)];
    for (const id of been) { const m = /^[ns]_(\d+)_(\d+)$/.exec(id); if (m) see(world, +m[1], +m[2], SIGHT); }
    for (const e of world.E) {
      if (e.kind === 'relic' ? sv.flags['relic_' + e.id] : e.kind === 'landmark' ? sv.flags[e.id] : e.kind === 'door' && been.some(id => id.indexOf('i_' + e.door + '_') === 0 || id.indexOf('x_' + world.key + '_' + e.door + '_') === 0 || id === 'sh_' + e.door || (e.door === 'wreck1' && id === 'core_' + world.key))) see(world, e.tx, e.ty, SIGHT);
    }
    for (const ev of Array.isArray(sv.events) ? sv.events : []) if (ev) ev.found = 1;   // the old map had shown them
  }
  // The hero looks round from a new tile.
  function look(world, tx, ty) {
    if (world.lookAt === idx(tx, ty)) return; world.lookAt = idx(tx, ty);
    see(world, tx, ty, SIGHT);
    if (!world.top) for (const ev of lostCrashes(world)) if (Math.hypot(ev.tx - tx, ev.ty - ty) <= SIGHT) ev.found = 1;
    for (const e of world.marks) if (!world.sv.flags[e.id] && isHere(world, e) && Math.hypot(e.tx - tx, e.ty + 1 - ty) <= REACH) {
      world.sv.flags[e.id] = 1; see(world, e.tx, e.ty, VISTA); sfx('ow_quest');
      world.card = { text: e.lm.region, sub: 'You found ' + e.name.replace(/^The /, 'the ') + '. Your map opens up here.', t: 3.2, at: 0.6 };
    }
  }

  // The shortest way on the tile grid → array of tile centres (world px); on a turned floor diagonals count as steps too.
  // Target may be solid: we then path to the nearest walkable neighbour.
  // `only` keeps the way to land it accepts: the path then ends at the accepted tile nearest the target.
  function findPath(world, fx, fy, tx, ty, sx, sy, only) {
    // Between two round things he stands on a tile that is taken: the way begins on the side he can still get out to.
    if (sx != null && hallOf(world) && !walkable(world, fx, fy)) {
      const mid = ([x, y]) => [(x + 0.5) * T, (y + 0.5) * T], from = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]].map(([x, y]) => [fx + x, fy + y]).filter(q => { const [x, y] = mid(q), l = 14 / Math.hypot(x - sx, y - sy); return walkable(world, ...q) && lineClear(world, sx + (x - sx) * l, sy + (y - sy) * l, x, y); }).sort((a, b) => Math.hypot(a[0] - tx, a[1] - ty) - Math.hypot(b[0] - tx, b[1] - ty))[0];
      const on = from && findTilePath(world, ...from, tx, ty, only); if (on) { const [x, y] = mid(from); return [{ x, y }, ...smoothPath(world, x, y, on)]; }
    }
    const raw = findTilePath(world, fx, fy, tx, ty, only);
    return raw ? smoothPath(world, sx != null ? sx : (fx + 0.5) * T, sy != null ? sy : (fy + 0.5) * T, raw) : raw;
  }
  // Straight segment clear for the body (as moveBody tests it)?
  function lineClear(world, x0, y0, x1, y1) {
    const L = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.ceil(L / 8)), round = !!hallOf(world);
    for (let i = 1; i <= n; i++) {
      const x = x0 + (x1 - x0) * i / n, y = y0 + (y1 - y0) * i / n; if (round) { if (touch(world, x, y)) return false; continue; }
      for (const [px, py] of [[x - PR, y - PR * 0.6], [x + PR, y - PR * 0.6], [x - PR, y], [x + PR, y]]) if (!walkable(world, Math.floor(px / T), Math.floor(py / T))) return false;
    }
    return true;
  }
  // Greedy string-pull: from each kept point jump to the farthest waypoint reachable
  // in a straight line, so the tile staircase becomes a few diagonal legs.
  // A way that keeps off smooth ice stays off it when it is pulled straight.
  function smoothPath(world, sx, sy, pts) {
    if (pts.length < 2) return pts; const P = world.room && world.room.plan, slick = P && P.def && P.def.ice && P.def.ice.length ? (x, y) => P.ground(Math.floor(x / T), Math.floor(y / T)) === 'ice' : null, wet = slick && pts.map(q => slick(q.x, q.y));
    const dry = (a, b, x, y) => { const n = Math.ceil(Math.hypot(x - a, y - b) / 6), [u, v] = [(y - b) / n, (a - x) / n]; for (let i = 0; i <= n; i++) for (const s of [-1, 0, 1]) if (slick(a + (x - a) * i / n + u * s, b + (y - b) * i / n + v * s)) return false; return true; };   // 6 px to either side of it as well
    const out = []; let cx = sx, cy = sy, i = -1;
    while (i < pts.length - 1) {
      let j = pts.length - 1;
      while (j > i + 1 && !(lineClear(world, cx, cy, pts[j].x, pts[j].y) && (!slick || wet.slice(i + 1, j + 1).some(v => v) || dry(cx, cy, pts[j].x, pts[j].y)))) j--;
      out.push(pts[j]); cx = pts[j].x; cy = pts[j].y; i = j;
    }
    return out;
  }
  // Nobody goes over smooth ice who can go round it.
  function findTilePath(world, fx, fy, tx, ty, only) {
    if (!inMap(tx, ty)) return null; const P = world.room && world.room.plan;
    if (!only && P && P.def && P.def.ice && [[fx, fy], [tx, ty]].every(q => P.ground(...q) !== 'ice')) { const dry = findTilePath(world, fx, fy, tx, ty, (x, y) => P.ground(x, y) !== 'ice'), end = dry && dry[dry.length - 1]; if (dry && (!end || Math.abs(end.x / T - tx - 0.5) + Math.abs(end.y / T - ty - 0.5) < 2.1)) return dry; }
    const goal = new Set();
    if (walkable(world, tx, ty)) goal.add(idx(tx, ty));
    else for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) if (walkable(world, tx + dx, ty + dy)) goal.add(idx(tx + dx, ty + dy));
    const start = idx(fx, fy);
    if (goal.has(start)) return [];   // (an empty goal set falls through to the nearest-reachable search)
    const prev = new Int32Array(MW * MH).fill(-1), cost = new Int32Array(MW * MH).fill(1e9), rings = [], mid = i => [(i % MW + 0.5) * T, (((i / MW) | 0) + 0.5) * T];   // 5 a step and 7 a diagonal one; rings[c]: tiles over which the way is at least c long, so those towards the goal come first
    const left = (x, y) => { const a = Math.abs(x - tx), b = Math.abs(y - ty); return Math.max(0, 5 * Math.max(a, b) + 2 * Math.min(a, b) - 7); };   // the least that is still to go, to a tile beside the goal
    const steps = hallOf(world) ? [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]] : [[1, 0], [-1, 0], [0, 1], [0, -1]];
    prev[start] = start; cost[start] = 0; const first = left(fx, fy); rings[first] = [start];
    let found = -1;
    for (let at = first; at < rings.length && found < 0; at++) for (const c of rings[at] || []) {
      const cx = c % MW, cy = (c / MW) | 0, gone = cost[c]; if (gone + left(cx, cy) !== at) continue; if (goal.has(c)) { found = c; break; }
      for (const [dx, dy] of steps) {
        const nx = cx + dx, ny = cy + dy, n = idx(nx, ny), far = gone + (dx && dy ? 7 : 5); if (!walkable(world, nx, ny) || cost[n] < far || (cost[n] === far && cost[prev[n]] <= gone) || (only && !only(nx, ny))) continue;   // of two ways as long as each other the one that goes straight first
        if (dx && dy && (stemAt(world, cx, cy) || !(walkable(world, nx, cy) && walkable(world, cx, ny))) && !lineClear(world, ...mid(c), ...mid(n))) continue;
        prev[n] = c; if (cost[n] === far) continue; cost[n] = far; const f = far + left(nx, ny); (rings[f] = rings[f] || []).push(n);
      }
    }
    if (found < 0) {
      // nothing reachable at the goal: settle for the visited tile closest to it
      let best = -1, bd = Infinity;
      for (let i = 0; i < prev.length; i++) { if (prev[i] < 0) continue; const d = Math.hypot(i % MW - tx, ((i / MW) | 0) - ty); if (d < bd) { bd = d; best = i; } }
      if (best < 0 || best === start) return null;
      found = best;
    }
    const out = [];
    for (let c = found; c !== start; c = prev[c]) out.push({ x: (c % MW + 0.5) * T, y: ((c / MW | 0) + 0.5) * T });
    return out.reverse();
  }

  // ── movement / collision ─────────────────────────────────────────────────
  // What stands on a tile of a turned floor, as rounded boxes in world px: [x0, y0, x1, y1, r]. A floor that says nothing fills its tiles.
  const stemAt = ({ room }, tx, ty) => !!room && !!room.plan.stem && room.plan.stem(tx, ty);   // open, but for a trunk at its corner
  function shapesAt(world, tx, ty) {
    if (walkable(world, tx, ty) && !stemAt(world, tx, ty)) return []; const { x, y, plan } = world.room, own = plan.shapes && plan.shapes(tx - x / T, ty - y / T);
    if (own) return own.map(q => [x + q[0], y + q[1], x + q[2], y + q[3], q[4]]); const px = (tx + 0.5) * T, py = (ty + 0.7) * T;
    return plan.solid(tx - x / T, ty - y / T) ? [[tx * T, ty * T, (tx + 1) * T, (ty + 1) * T, 0]] : [[px, py, px, py, 0.22 * T]];   // else someone stands there
  }
  // Where the round body at x, y goes deepest into something: which way out, how far, and whether that thing is small enough to step round.
  function touch(world, x, y) {
    let best = null; const tx = Math.floor(x / T), ty = Math.floor(y / T);
    for (let j = ty - 1; j <= ty + 1; j++) for (let i = tx - 1; i <= tx + 1; i++) for (const [x0, y0, x1, y1, r] of shapesAt(world, i, j)) {
      const dx = x - clamp(x, x0, x1), dy = y - clamp(y, y0, y1), d = Math.hypot(dx, dy), deep = BODY + r - d;
      if (deep > 0.01 && (!best || deep > best.deep)) best = { nx: d ? dx / d : 0, ny: d ? dy / d : 0, deep, inside: !d, small: x1 - x0 + y1 - y0 + r * 2 < T * 1.2 };
    }
    return best;
  }
  // On a turned floor walls run slantwise over the screen, so a push nearly always meets them at an angle: the round body slides along
  // them without losing much speed, and steps round whatever is small.
  function moveRound(world, b, dx, dy) {
    const L = Math.hypot(dx, dy), n = Math.ceil(L / 5), first = touch(world, b.x, b.y);
    if (first && first.inside) { b.x += dx; b.y += dy; return; }   // something was set on him: any move leads out
    for (let k = 0; k < n; k++) {
      const x = b.x, y = b.y, ux = dx / L, uy = dy / L, step = L / n; b.x += dx / n; b.y += dy / n;
      let q = touch(world, b.x, b.y); if (!q) continue;
      const along = q.ny * -ux + q.nx * uy, keep = q.small ? 0.9 : Math.min(0.9, Math.abs(along) * 1.4), more = Math.max(0, keep - Math.abs(along)) * step * (along < 0 ? -1 : 1);
      if (Math.abs(along) > 0.12 || q.small) { b.x -= q.ny * more; b.y += q.nx * more; }
      for (let i = 0; i < 4 && (q = touch(world, b.x, b.y)); i++) { b.x += q.nx * q.deep; b.y += q.ny * q.deep; }
      if (q && touch(world, b.x, b.y)) { b.x = x; b.y = y; return; }
    }
  }
  function moveBody(world, b, dx, dy) {
    if (hallOf(world)) { const { x, y } = b; moveRound(world, b, dx, dy); if (world.vault) pastRing(world, b, x, y); b.x = clamp(b.x, 0, MW * T); b.y = clamp(b.y, 0, MH * T); return; }
    const hits = (x, y) => [[x - PR, y - PR * 0.6], [x + PR, y - PR * 0.6], [x - PR, y], [x + PR, y]].some(([px, py]) => !walkable(world, Math.floor(px / T), Math.floor(py / T)));
    if (b.freeing && !hits(b.x, b.y)) b.freeing = false;   // out from under what was set on him
    const inside = b.freeing || !walkable(world, Math.floor(b.x / T), Math.floor(b.y / T));   // wedged in a solid tile → any move is an escape
    const tryAxis = (ax, ay) => {
      const nx = b.x + ax, ny = b.y + ay; if (world.vault && vaultHit(world, nx, ny)) return false;
      if (inside) { b.x = nx; b.y = ny; return true; }
      if (hits(nx, ny)) return false;
      b.x = nx; b.y = ny; return true;
    };
    if (dx) tryAxis(dx, 0);
    if (dy) tryAxis(0, dy);
    const e = world.room ? 0 : T; b.x = clamp(b.x, e, MW * T - e); b.y = clamp(b.y, e, MH * T - e);   // in a room the walls hold, and a hall's doorways lie at the edge
  }

  // ── time / days ──────────────────────────────────────────────────────────
  let _testing = false;
  function autosave() { if (_testing) return; try { if (typeof GAME !== 'undefined' && GAME.saveGame) GAME.saveGame(); } catch (e) { /* soft */ } }
  // Where the beds are: { mw, tilled, crops, sprinklers, lanterns, domes }. At home the save itself, in another area that area's own (land_build.js).
  const fieldOf = world => world.tract ? roofed(world, world.tract) : world.sv;
  // Where crops need a dome, the beds on land of one's own come with theirs: side by side in threes over whatever is dug there.
  function roofed(world, t) {
    const now = t.version + '/' + t.tilled.length; if (t.roofs === now || (ruleOf(world) || {}).piece !== 'dome') return t; t.roofs = now; t.domes = {}; const left = new Set(t.tilled);
    for (const i of [...t.tilled].sort((a, b) => a - b)) if (left.has(i)) { t.domes[i + 1 + t.mw] = 1; for (const k of [0, 1, 2]) for (const n of [0, 1, 2]) left.delete(i + k + n * t.mw); } return t;
  }
  // Every land with beds, home first, each as a world to ask about its beds.
  const farmed = top => [top, ...(top.areas ? Object.keys(top.sv.areas).filter(id => top.sv.areas[id].claimed && defOf(top, id)).map(id => Object.assign(Object.create(top), { tract: tractOf(top, id) })) : [])];
  const ruleOf = (world) => world.sv.flags.rules ? RULES[world.key] : null;
  // Is bed i within n beds of such a piece? On the surface's own grid, so it also works from inside a cave.
  function near(sv, kind, i, n = PIECES[kind].reach) {
    const M = sv.mw, x = i % M, y = (i / M) | 0; for (const k in sv[PIECES[kind].at]) if (Math.abs(k % M - x) <= n && Math.abs(((k / M) | 0) - y) <= n) return true;
    return false;
  }
  // waits: the crop stands still until ash or vines are off or a dome is up. dim: out of the lantern light, half speed.
  const waits = (world, i) => { const R = ruleOf(world), c = fieldOf(world).crops[i]; return !!R && !!c && !ripe(c) && (R.grime ? (c.over | 0) >= R.stops : R.piece === 'dome' && !near(fieldOf(world), 'dome', i)); };
  const dim = (world, i) => { const R = ruleOf(world), c = fieldOf(world).crops[i]; return !!R && !!c && !ripe(c) && R.piece === 'lantern' && !near(fieldOf(world), 'lantern', i); };
  const WATERS = Object.keys(PIECES).filter(k => PIECES[k].waters), sprayed = (sv) => new Set(WATERS.flatMap(k => Object.keys(sv[PIECES[k].at] || {}).flatMap(i => square(+i, sv.mw, PIECES[k].reach))));
  function startRules(world) {
    const sv = world.sv, M = sv.mw, R = RULES[world.key], top = topOf(world); sv.flags.rules = 1; if (!R) return;
    if (R.piece === 'lantern') inv(sv, 'lantern', 1);
    if (R.moist) for (const k in sv.crops) sv.crops[k].wet = 1;
    if (R.piece === 'dome') for (const k in sv.crops) {   // free domes over all that grows, side by side in threes from the corner of its field
      if (near(sv, 'dome', +k)) continue;
      const x = k % M, y = (k / M) | 0, pl = top.plots.find(p => inRect(p.r, x, y)), [x0, y0] = pl ? [pl.r[0], pl.r[1] + (pl.kind === 'homestead' ? 2 : 0)] : top.farm;   // a homestead's first rows are the house
      sv.domes[(y0 + Math.floor((y - y0) / 3) * 3 + 1) * M + x0 + Math.floor((x - x0) / 3) * 3 + 1] = 1;
    }
  }
  function noonDry(world) {
    let n = 0; for (const F of farmed(topOf(world)).map(fieldOf)) { const wet = sprayed(F); for (const k in F.crops) { const c = F.crops[k]; if (ripe(c)) continue; if (wet.has(+k)) { c.sip = c.wet = 1; continue; } if (c.wet) c.sip = 1; c.wet = 0; n++; } if (F.rec) LandBuild.keep(F); }
    if (n) say('Noon: the beds have dried. Water again for a bigger harvest.', '#ffd98a', 3.5);
  }
  // A night indoors is a night outside too: everything happens to the surface, and what stands inside grows back round the hero.
  function newDay(world, viaSleep) {
    onTop(world, top => dawn(top, world, viaSleep)); const top = topOf(world); if (top.areas && top.sv.town.road === top.sv.day) repave(top, world); if (top !== world) { rebuildSolid(world); if (world.top) settleFolk(world); world.card = top.card; top.card = null; }
  }
  // The road is paved: the land is laid out once more, where the hero is and at home; every other area is when it is next walked into.
  function repave(top, world) {
    const A = top.areas, size = [MW, MH]; A.next = null; for (const [id, x] of A.worlds) if (x !== world) A.worlds.delete(id);
    for (const x of new Set([top, world])) { const id = areaOf(x); if (!id || !(A.L.areas[id] || {}).pave) continue; const { size: [mw, mh] } = x.plan; [MW, MH] = [mw, mh]; const plan = LandRig.plan(defOf(top, id), onLand(x)); Object.assign(x.room, { plan, pics: landPics(plan) }); rebuildSolid(x); if (x === w) addJob(x, x.room.pics.job); }
    [MW, MH] = size;
  }
  // fn(surface), with the grid set to the surface's size and everything of its map in the place it has there
  function onTop(world, fn) {
    const top = topOf(world), size = [MW, MH], A = top.areas; [MW, MH] = top.plan.size; if (A) { A.whole = true; gather(top); } fn(top);
    if (A) { A.whole = false; rebuildSolid(top); for (const [id, x] of A.worlds) x.E = [...(A.away[id] || []), ...x.E.filter(e => e.look || MOVERS[e.kind])]; } [MW, MH] = size;
  }
  function dawn(world, at, viaSleep) {
    const sv = world.sv;
    sv.day++; sv.time = DAY_START; tool = 'hand'; at.player.queue = null;
    const WD = world.def.weather, wasWet = sv.weather === 'rain', old = ruleOf(world), lands = farmed(world);
    for (const land of lands) for (const [k, c] of Object.entries(fieldOf(land).crops)) {
      const wet = c.wet || c.sip || wasWet, still = waits(land, +k), slow = dim(land, +k);
      if (!ripe(c) && (old && old.moist ? still : !still && !(old && old.noon ? c.wet && c.sip : wet))) c.dry = 1;   // a day of care missed; a day the crop only waited is none
      if (!still) c.prog += wet && !slow ? 1 : 0.5; c.wet = 0; delete c.sip;
    }
    for (const t of Object.values(sv.trees)) {   // only a young one asks for water; the rules of the world are for crops
      const row = TREE[t.id], dry = row.thirsty && young(t) && !t.wet && !wasWet && !(old && old.moist); t.prog = Math.min(row.days, t.prog + (dry ? 0.5 : 1) * (row.world === world.key ? 1 : ORCHARD.away)); t.wet = 0;
    }
    if (!sv.flags.rules) startRules(world); const R = ruleOf(world);
    for (const id of Object.keys(sv.gone)) {
      if (sv.gone[id] > sv.day) continue;
      const here = at !== world && Object.hasOwn(at.byId, id) ? at : world, e = here.byId[id];
      const occupied = e && [here.player, ...here.npcs].some(b => Math.abs(b.x - (e.tx + 0.5) * T) < T / 2 + PR + 2 && b.y > e.ty * T - PR * 0.6 - 2 && b.y < (e.ty + 1) * T + 2);
      if (e && e.kind === 'node' && e.node !== 'berry' && here === world && onOwn(world, e)) sv.gone[id] = FOREVER;   // an older build felled it: cleared ground stays cleared
      else if (occupied) sv.gone[id] = sv.day + 1; else delete sv.gone[id];   // regrow tomorrow instead of on top of someone
    }
    sv.weather = (sv.weather === 'clear' && Math.random() < WD.p) ? WD.kind : 'clear';
    for (const F of lands.map(fieldOf)) { const spray = sprayed(F); for (const [k, c] of Object.entries(F.crops)) {
      const by = spray.has(+k); if (by || sv.weather === 'rain' || (R && R.moist)) c.wet = 1;
      if (ripe(c)) delete c.over; else if (R && R.grime) c.over = by ? 0 : Math.min(3, (c.over | 0) + (sv.weather === 'ash' ? 2 : 1));
    } }
    { const spray = sprayed(sv); for (const k in sv.trees) if (sv.weather === 'rain' || (R && R.moist) || four(+k, sv.mw).some(j => spray.has(j))) sv.trees[k].wet = 1; }
    milk(sv.barn, sv.day); const brought = lands.slice(1).reduce((n, { tract }) => n + harvestLand(tract, sv.day), 0); if (sv.orders) fillOrders(world);
    const news = [buildTown(world), tickEvents(world), atTheDoor(world), brought && brought + ' crops brought to your barn'].filter(Boolean).join('. '), due = (sv.orders || []).filter(o => o.until === sv.day).map(o => many(o.n, o.k)).join(', ');
    if (sv.flags.mayor) { const levy = 15 * farmsOwned(world) + 20; s_credits(world, levy); sv.stats.levy = (sv.stats.levy | 0) + levy; }
    world.scar = 0; if (world.state) notice(world, world.state); rebuildSolid(world); clearSpots(world); settleFolk(world); freshModels(world); at.player.freeing = true;   // something new may stand where he does
    world.card = { text: 'Day ' + sv.day, sub: (R && !old ? R.card + (news ? '. ' + news : '') : news || (sv.weather !== 'clear' ? WD.sub : viaSleep ? 'You slept well' : 'A new morning')) + (due ? '. Last day for an order: ' + due : ''), t: 3.2 };
    sfx('ow_morning');
  }

  // ── actions ──────────────────────────────────────────────────────────────
  // ── the field at home ────────────────────────────────────────────────────
  // On turned land the beds at home may lie anywhere on the player's land, homeLand(), on cleared ground; gold buys how many (CONFIG.homeGround).
  //   sv.ground   beds bought on top of what is fenced in: the 48 of the start, the plot, the homesteads. Absent: none
  // A tree or rock felled there is gone for good, and so is a bush pulled with the Hoe; one that is only picked bears again.
  const FOREVER = 1e9;
  const atHome = world => !!world.areas && areaOf(world) === world.areas.L.home, homeLand = ({ farm: [fx, fy] }) => [fx - 24, fy - 16, fx + 31, fy + 21], onOwn = (world, e) => atHome(world) && inRect(homeLand(world), e.tx, e.ty);
  const postOn = (F, i) => Object.values(PIECES).some(P => P.solid && F[P.at] && F[P.at][i]), posted = (F, i) => postOn(F, i) || treeOn(F, i) !== undefined;   // a post takes up its bed, a tree its four
  // What each tile is to the hoe: 0 closed, 1 open, 2 open once it is cleared. Worked out when it is asked for, again after every change of what stands there.
  function groundOf(world) {
    if (Object.hasOwn(world, 'dig') && world.dig) return world.dig; const out = world.dig = Uint8Array.from(world.farmable); if (!atHome(world)) return out;
    const { plan } = world.room, [x0, y0, x1, y1] = homeLand(world), shut = new Uint8Array(out.length), set = (a, b, c, d) => { for (let y = b; y <= d; y++) for (let x = a; x <= c; x++) if (inMap(x, y) && !world.farmable[idx(x, y)]) { out[idx(x, y)] = 0; shut[idx(x, y)] = 1; } };
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (inMap(x, y)) { const k = plan.ground(x, y); out[idx(x, y)] = +((k === 'grass' || k === 'dirt') && !plan.road(x, y) && plan.bare(x, y)); }
    const trees = []; for (const e of world.E) {
      if (MOVERS[e.kind] || e.tx == null) continue; const [dx, dy] = doorOf(e); if (e.kind === 'node') { if (!isGone(world, e)) trees.push(idx(e.tx, e.ty)); continue; }
      if (e.kind === 'site') footprint(e, i => set(i % MW, (i / MW) | 0, i % MW, (i / MW) | 0)); if (e.kind === 'bldg' || e.kind === 'door' || e.kind === 'landmark' || e.kind === 'ship') set(dx - 1, dy - 1, dx + 1, dy + 1);
      else if (e.kind === 'gate') set(dx - 3, dy - 3, dx + 3, dy + 1); else if (e.kind === 'sign') set(e.tx - 1, e.ty - 1, e.tx + 1, e.ty + 1); else if (e.seats) for (const [x, y] of e.seats) set(x, y, x, y);
    }
    if (world.pen) { const [a, b, c, d] = world.pen.r; set(a - 1, b - 1, c + 1, d + 2); } for (const n of world.npcs) for (const [x, y] of n.def.spots) set(x, y, x, y); for (const { out: [x, y] } of Object.values(plan.def.ways || {})) set(x - 1, y - 1, x + 1, y + 1);
    { const e = world.byId.farmhouse, model = world.def.set + '_house_3', [q] = LandAreas.stand({ ...e, model, ...BldgRig.DEFS[model] }, world.def.set, { ...e.turned }), t = plan.thing(q.id, q.x, q.y, q.o, 0); set(t.x0 - 1, t.y0 - 1, t.x1, t.y1); }   // the house as it is once it has grown
    for (let i = 0; i < out.length; i++) if (out[i] && plan.solid(i % MW, (i / MW) | 0)) out[i] = 0; for (const i of trees) if (!shut[i] && plan.bare(i % MW, (i / MW) | 0) && (world.farmable[i] || inRect([x0, y0, x1, y1], i % MW, (i / MW) | 0) && !plan.road(i % MW, (i / MW) | 0) && ['grass', 'dirt'].includes(plan.ground(i % MW, (i / MW) | 0)))) out[i] = 2;
    return out;
  }
  // Whether n by n beds may lie with their first one, back left, on tile i: open ground or beds already.
  const digs = (world, i, n = 1) => { const ok = groundOf(world); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const j = i + y * MW + x; if (i % MW + x >= MW || ok[j] !== 1 && world.ground[j] !== G.SOIL) return false; } return true; };
  const fenced = world => world.farmable.reduce((n, v) => n + v, 0), mostBeds = world => world.tract ? THINGS.beds.most : atHome(world) ? Math.max(fenced(world), Math.min(CONFIG.homeGround.most, fenced(world) + (world.sv.ground | 0))) : Infinity;
  // The next step for sale, by how many beds may lie here now: { beds, gold }, or null.
  function nextGround(world) { const { beds, most, gold } = CONFIG.homeGround, now = mostBeds(world), left = most - now; return left <= 0 ? null : { beds: left < beds * 1.5 ? left : beds, gold: gold[clamp(Math.round(now / beds) - 1, 0, gold.length - 1)] }; }
  function fullText(world) { const most = mostBeds(world), q = world.tract ? null : nextGround(world); return most + ' of ' + most + ' beds dug. ' + (q ? 'More: the sign at your fence, ' + goldOf(q.gold) : world.tract ? 'That is all this land takes' : 'The next field is on land you claim'); }
  const looseTile = e => e.tx != null ? idx(e.tx, e.ty) : idx(Math.floor(e.x / T), Math.floor((e.y - 1) / T)), loose = e => (e.kind === 'deco' || e.kind === 'prop') && !e.solid && !e.light;
  const overgrown = (world, i) => world.room.plan.things.some(t => t.P.walk && t.x0 === i % MW && t.y0 === ((i / MW) | 0)) || world.E.some(e => loose(e) && looseTile(e) === i);
  function fillIn(world, i) {
    const F = fieldOf(world); delete F.crops[i]; F.tilled = F.tilled.filter(k => k !== i); world.ground[i] = G.GRASS; dirtyTile(i); burst((i % MW + 0.5) * T, (((i / MW) | 0) + 0.5) * T, '#8fb060', 8); sfx('ow_dig');
    if (world.tract) { LandBuild.keep(world.tract); rebuildSolid(world); } else if (atHome(world) && overgrown(world, i)) settleLand(world);
  }
  // On landing. Whoever has more beds than he may dig keeps the right to as many.
  function claimHome(top) {
    const { sv } = top, over = sv.tilled.length - mostBeds(top); if (over > 0) sv.ground = (sv.ground | 0) + over; dropFence(top);
  }
  // With the first step bought the fence round the old beds goes, and that of the plot with it: old and new beds are one field. A homestead keeps its own.
  function dropFence(top) {
    if (!(top.sv.ground > 0)) return; const [fx, fy] = top.farm, rings = [[fx, fy, fx + 7, fy + 5], ...top.plots.filter(q => q.kind !== 'homestead' && top.sv.plots[q.id]).map(q => q.r)], rail = new RegExp('^way_' + top.def.set + '_(fence_|gate$)');
    for (const e of top.E.filter(e => !e.pen && rail.test(e.key || '') && rings.some(([a, b, c, d]) => inRect([a - 1, b - 1, c + 1, d + 1], e.tx, e.ty)))) removeEntity(top, e);
  }
  function openField(world, s) {
    const q = nextGround(world), dug = world.sv.tilled.length, most = mostBeds(world), lacks = q && q.gold - (s.credits | 0), name = 'Your land · ' + world.def.name;
    openDialog(world, { name, text: 'Beds dug: ' + dug + ' of ' + most + '.\n' + (!q ? 'That is all one can work at home. The next field is on wild land you claim.' : q.beds + ' more beds: ' + goldOf(q.gold) + '.\n' + (lacks > 0 ? 'You have ' + goldOf(s.credits | 0) + '.' : 'Clear the ground, then dig where you like, in one go.')),
      choices: [...(q && lacks <= 0 ? [['Buy the ground', () => { s.credits -= q.gold; world.sv.ground = (world.sv.ground | 0) + q.beds; onTop(world, dropFence); rebuildSolid(world); tool = 'hoe'; say(mostBeds(world) + ' beds are yours to dig. Anywhere on your land, as soon as it is cleared.', '#ffd24a', 4); sfx('ow_quest'); }]] : []), ['Close', null]] });
  }
  // ── farm expansion plots ─────────────────────────────────────────────────
  // Fields beside the first one, sold until build 11; since then the sign at the fence sells all ground.
  // Who bought one keeps it: sv.plots[id] = 1, fenced, cleared for good and tillable (re-applied at build).
  const BASE = { town_house: ['shelter', 'Your Quarters'], barn: ['hangar', 'Hangar'], traders_guild: ['cargo_bay', 'Supply Depot'], city_hall: ['ctrl_tower', 'Control Tower'], cantina: ['med_bay', 'Mess Hall'], town_house_b: ['apartment', 'Crew Block'], town_house_c: ['barracks', 'Barracks'], blacksmith: ['power_station', 'Power Station'] };
  const inRect = (r, x, y) => x >= r[0] && x <= r[2] && y >= r[1] && y <= r[3];
  function definePlots(world, fx, fy) {
    // candidates in preference order; the first four that are ≥85% open grass (no pad,
    // buildings, water or roads to speak of) become the plots. What was bought stays a plot, whatever was dug in it since
    const defs = [['west', fx - 10, fy, fx - 3, fy + 5, 'e'], ['south', fx, fy + 8, fx + 7, fy + 13, 'n'], ['north', fx, fy - 7, fx + 7, fy - 3, 's'],
      ['southwest', fx - 10, fy + 8, fx - 3, fy + 13, ''], ['southeast', fx + 9, fy + 8, fx + 16, fy + 13, ''], ['northwest', fx - 10, fy - 7, fx - 3, fy - 3, ''], ['far west', fx - 19, fy, fx - 12, fy + 5, ''], ['far south', fx, fy + 15, fx + 7, fy + 20, '']];
    const out = [];
    for (const [id, x0, y0, x1, y1, open] of defs) {
      const mine = world.sv.plots[id]; if (out.length >= 1 && !mine) continue;   // the first that fits was for sale, and its ground is still kept free
      let usable = 0, total = 0;
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { total++; if (inMap(x, y) && world.reserved[idx(x, y)] !== 2 && (GFAM[world.ground[idx(x, y)]] === 0 || world.ground[idx(x, y)] === G.SOIL)) usable++; }   // nodes inside are fine (they are what you clear)
      if (mine || usable / total >= 0.85) out.push({ id, r: [x0, y0, x1, y1], open });
    }
    return out;
  }
  const plotBlockers = (world, pl, all) => world.E.filter(e => (e.kind === 'node' || e.kind === 'site' || (e.kind === 'deco' && e.solid)) && e.tx != null && inRect(pl.r, e.tx, e.ty) && (all || !isGone(world, e)));
  function applyPlot(world, pl) {
    const [x0, y0, x1, y1] = pl.r, sv = world.sv;
    for (const e of plotBlockers(world, pl, true)) { removeEntity(world, e); delete sv.gone[e.id]; }
    for (const e of world.E.filter(e => e.kind === 'deco' && inRect(pl.r, Math.floor(e.x / T), Math.floor(e.y / T)))) removeEntity(world, e);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { if (!inMap(x, y)) continue; const i = idx(x, y); if (world.reserved[i] !== 2 && (GFAM[world.ground[i]] === 0 || world.ground[i] === G.SOIL)) { world.farmable[i] = 1; world.reserved[i] = 1; } }
    const sign = world.byId['plot_' + pl.id]; if (sign) removeEntity(world, sign);
    if (pl.kind === 'homestead' || !(world.sv.ground > 0)) addFence(world, pl.r, pl.open);
    world.staticSorted = null;
  }
  // Post-and-rail ring around a rect: 2-tile straight runs top and bottom (with a 2-tile
  // gap in the middle), end-on strips down the sides; `open` names sides left unfenced
  // because they face the home farm's own fence.
  function addFence(world, r, open, skip) {
    const [x0, y0, x1, y1] = r, W_ = v => 'way_' + world.def.set + '_' + v, ok = (x, y) => inMap(x, y) && GFAM[world.ground[idx(x, y)]] === 0;
    const push = e => { if (!world.byId[e.id]) { world.E.push(e); world.byId[e.id] = e; } };
    const mid = (x0 + x1 - 1) >> 1; let n = 0;
    for (const [y, side] of [[y0 - 1, 'n'], [y1 + 1, 's']]) { if (open.indexOf(side) >= 0) continue;
      for (let x = x0; x <= x1 - 1; x += 2) { if (x <= mid && x + 1 >= mid) continue; if (!ok(x, y) || !ok(x + 1, y) || (skip && skip(x, y))) continue;
        push({ id: 'pf_' + (x + 1) + '_' + y, kind: 'prop', key: W_(skip || n++ % 2 ? 'fence_h_b' : 'fence_h'), x: (x + 1) * T, y: (y + 0.95) * T, h: 0, w: T * 2 + 6, tx: x + 1, ty: y, fw: 2, solid: true }); } }
    for (const [x, side] of [[x0 - 1, 'w'], [x1 + 1, 'e']]) { if (open.indexOf(side) >= 0) continue;
      for (let y = y0; y <= y1; y++) { if (!ok(x, y) || (skip && skip(x, y))) continue; push({ id: 'pf_' + x + '_' + y, kind: 'fencev', key: W_('fence_v'), post: W_('fence_post'), x: (x + 0.5) * T, y: (y + 0.95) * T, tx: x, ty: y, solid: true }); } }
  }
  // ── the barn and its animals ─────────────────────────────────────────────
  // sv.barn: up to STALLS of { name, fed: last day fed, due: that feed has not paid yet, ready: products waiting, love: days fed }.
  // An unfed day gives no product and nothing worse. milk() turns the feed of a day gone by into a product.
  function milk(herd, day) { for (const a of herd) if (a.due && a.fed < day) { a.due = 0; a.ready += a.love >= 15 && Math.random() < 0.25 ? 2 : 1; } }   // a full heart gives a second one now and then
  // The pen goes on to a finished map: the open grass nearest the barn that holds nothing, where neither a building nor the
  // barn itself hides it, and only if every place that could be walked to still can be. Nothing makes way for it but loose tufts.
  const PENS = [[6, 3], [4, 3]];   // tiles inside the fence; the small one where the big one would end up far away
  function addPen(world) {
    const [fx, fy] = world.farm, full = new Set(), bx = fx + 15, by = fy + 4, spots = [];
    for (const e of world.E) if (e.tx != null) footprint(e, i => full.add(i));
    const free = (x, y) => inMap(x, y) && !full.has(idx(x, y)) && !world.reserved[idx(x, y)] && !world.farmable[idx(x, y)] && GFAM[world.ground[idx(x, y)]] === 0 && !world.lots.some(q => x >= q.r[0] - 2 && x <= q.r[2] + 2 && y >= q.r[1] - 2 && y <= q.r[3] + 2);
    const hides = world.E.filter(e => e.kind === 'bldg' || e.node === 'tree');
    const walk = () => { const seen = new Uint8Array(MW * MH), q = [idx(bx, by)]; seen[q[0]] = 1; for (const i of q) for (const j of [i + 1, i - 1, i + MW, i - MW]) if (!seen[j] && !world.solid[j]) { seen[j] = 1; q.push(j); } return seen; };
    for (const [pw, ph] of PENS) for (let y0 = by - 14; y0 < by + 16; y0++) for (let x0 = bx - 20; x0 < bx + 16; x0++) {
      const x1 = x0 + pw - 1, y1 = y0 + ph - 1; let ok = true;
      for (let y = y0 - 1; y <= y1 + 1 && ok; y++) for (let x = x0 - 1; x <= x1 + 1 && ok; x++) ok = free(x, y);
      if (!ok) continue;
      let cost = Math.abs(x0 + pw / 2 - bx - 0.5) * 1.5 + Math.abs(y0 + ph / 2 - by) + (6 - pw) * 2;
      for (const e of hides) if (e.tx + (e.fw || 1) / 2 >= x0 && e.tx - (e.fw || 1) / 2 <= x1 + 1 && e.ty > y1 && e.ty - (e.kind === 'bldg' ? 5 : 3) <= y1) cost += e.kind === 'bldg' ? 40 : 2;
      spots.push([cost, x0, y0, pw, ph]);
    }
    spots.sort((a, b) => a[0] - b[0]);
    const was = walk();
    for (const [, x0, y0, pw, ph] of spots) {
      const x1 = x0 + pw - 1, y1 = y0 + ph - 1, gx = x0 + pw - 3, fence = (x, y) => x >= x0 - 1 && x <= x1 + 1 && y >= y0 - 1 && y <= y1 + 1;
      for (let y = y0 - 1; y <= y1 + 1; y++) for (let x = x0 - 1; x <= x1 + 1; x++) world.solid[idx(x, y)] = 1;
      const now = walk(); if (!now[idx(gx, y1 + 2)] || was.some((v, i) => v && !now[i] && !fence(i % MW, (i / MW) | 0))) { rebuildSolid(world); continue; }
      const n = world.E.length, W_ = v => 'way_' + world.def.set + '_' + v, push = e => { world.E.push(e); world.byId[e.id] = e; }, side = { kind: 'prop', x: gx * T, tx: gx, fw: 2, solid: true };
      addFence(world, [x0, y0, x1, y1], '');   // leaves a gap in the middle of both long sides
      push(Object.assign({ id: 'pf_' + gx + '_' + (y0 - 1), key: W_('fence_h'), y: (y0 - 0.05) * T, h: 0, w: T * 2 + 6, ty: y0 - 1 }, side));
      push(Object.assign({ id: 'pen_gate', key: W_('gate'), y: (y1 + 1.95) * T, h: 54, ty: y1 + 1 }, side));
      push({ id: 'pen', kind: 'prop', key: 'scat_' + world.def.set + '_trough', x: (x0 + 1) * T, y: (y0 + 0.72) * T, h: 30, tx: x0, ty: y1, left: 0, fw: pw, fh: ph, solid: true });   // the trough; its tiles are the whole inside, so nobody walks in
      for (const e of world.E.slice(n)) { e.pen = true; if (e.kind === 'fencev') e.x += e.tx < x0 ? T / 2 : -T / 2; }   // the sides meet the ends of the rails
      for (let i = world.E.length - 1; i >= 0; i--) if (world.E[i].kind === 'deco' && !world.E[i].solid && fence(Math.floor(world.E[i].x / T), Math.floor(world.E[i].y / T))) world.E.splice(i, 1);
      for (let y = y0 - 1; y <= y1 + 1; y++) for (let x = x0 - 1; x <= x1 + 1; x++) world.reserved[idx(x, y)] = 1;
      world.pen = { gap: pw > 4 ? 76 : 62, r: [x0, y0, x1, y1], box: [x0 * T + 42, y0 * T + 66, (x1 + 1) * T - 42, (y1 + 1) * T - 8] };
      break;
    }
    rebuildSolid(world); world.animals = []; settle(world);
  }
  // Distance between two animals; depth counts 1.7 times. They keep pen.gap apart.
  const apart = (a, b) => Math.hypot(a.x - b.x, (a.y - b.y) * 1.7);
  // Everyone in the barn stands in the pen; the first takes a corner, a newcomer the roomiest place.
  function settle(world) {
    if (!world.pen) return; const [l, t, r, b] = world.pen.box;
    for (const a of world.sv.barn.slice(world.animals.length)) {
      let best = null, room = -1;
      for (let k = 0; k < 28; k++) { const at = { x: l + (r - l) * (k % 7) / 6, y: t + (b - t) * ((k / 7) | 0) / 3 }, gap = Math.min(999 - k, ...world.animals.map(o => apart(o, at))); if (gap > room) { room = gap; best = at; } }
      const n = { id: 'animal_' + world.animals.length, kind: 'animal', use: 'barn', a, name: a.name, x: best.x, y: best.y, w: 60, h: 62, heading: Math.PI / 2 + (world.animals.length % 2 ? 0.9 : -0.9), wait: 1 + Math.random() * 3, to: null, eat: true, glad: 0 };
      world.animals.push(n); world.E.push(n); world.byId[n.id] = n;
    }
  }
  function tickAnimal(n, dt) {
    const p = w.player, pen = n.pen || w.pen, [l, t, r, b] = pen.box; if ((n.glad -= dt) > 0) return;
    if (n.to) {
      const dx = n.to.x - n.x, dy = n.to.y - n.y, L = Math.hypot(dx, dy), go = Math.min(L, 26 * dt), at = { x: n.x + dx / (L || 1) * go, y: n.y + dy / (L || 1) * go };
      if (L < 1 || w.animals.some(o => o !== n && apart(at, o) < Math.min(pen.gap, apart(n, o)))) { n.to = null; n.eat = Math.random() < 0.75; n.wait = L < 1 ? 4 + Math.random() * 7 : 0.6; return; }
      n.heading = Math.atan2(dy, dx); n.x = at.x; n.y = at.y; return;
    }
    if (n.a.fed !== w.sv.day && Math.hypot(p.x - n.x, p.y - n.y) < T * 3.5) { n.heading = Math.atan2(p.y - n.y, p.x - n.x); return; }   // hungry: looks up at whoever comes by
    if ((n.wait -= dt) <= 0 && nightAlpha(w.sv.time) < 0.6) { const to = { x: l + Math.random() * (r - l), y: t + Math.random() * (b - t) }; if (n.pen && !lineClear(w, n.x, n.y, to.x, to.y)) n.wait = 0.5; else n.to = to; }   // without a fence they go where the way is clear
  }
  const poseAnimal = (n) => poseFigure(n, w.key, HERO_H, n.heading, n.glad > 0 ? 'happy' : !n.to && n.eat && n.a.fed === w.sv.day ? 'graze' : null);
  // Crops for up to n meals, cheapest first, from the bag and then the hold: { crop: count }.
  function ration(world, s, n) { const out = {}; for (const k of feedOf(world.key)) { const m = Math.min(n, stock(world, s, k)); if (m > 0) { out[k] = m; n -= m; } } return out; }
  const herdOf = (world, at) => at.built ? at.built.row[4] : world.sv.barn;
  const hearts = a => '♥'.repeat(1 + (a.love >= 5) + (a.love >= 15));
  function openBarn(world, s, at = world.byId.barn) {
    const sv = world.sv, herd = herdOf(world, at), A = ANIMALS[world.key], good = A.gives[0], hungry = herd.filter(a => a.fed !== sv.day), have = feedOf(world.key).filter(k => stock(world, s, k) > 0), meal = ration(world, s, hungry.length), n = Object.values(meal).reduce((x, y) => x + y, 0);
    const rows = herd.map(a => {
      const fed = a.fed === sv.day, acts = [];
      if (a.ready) acts.push(['collect', 'Collect', 72, GOLD]); if (!fed) acts.push(['feed', 'Feed', 58, n ? GREEN : DIM]);
      return { a, hot: !fed, label: (fed ? '' : '⚠ ') + a.name + '  ' + hearts(a), sub: (fed ? 'fed' : 'hungry') + ' · ' + (a.ready ? (a.ready > 1 ? a.ready + ' ' : '') + good + ' ready' : fed ? good + ' tomorrow' : a.fed && a.fed === sv.day - 1 ? 'feed for ' + good + ' tomorrow' : 'no ' + good + ' today'), acts };
    });
    const store = at.built ? Object.entries(world.tract.rec.store) : [], all = store.reduce((q, [, k]) => q + k, 0); if (!at.built) while (rows.length < STALLS) rows.push(buyRow(world, s, '(empty stall)', A.em + ' ' + A.name));
    openDialog(world, { name: at.name + ' · ' + (at.built ? world.room.plan.def : world.def).name, at, shop: true, rows, text: (at.built ? 'In store: ' + (store.map(([k, q]) => SEEDS[k].em + ' ' + SEEDS[k].name + ' ×' + q).join(' · ') || 'nothing yet') + '\n' : '') + 'Feed: ' + (have.map(k => SEEDS[k].em + ' ' + SEEDS[k].name + ' ×' + stock(world, s, k)).join(' · ') || 'none. They eat ' + feedOf(world.key).map(k => SEEDS[k].name).join(', ') + '.'),
      foot: herd.length || all ? [...(all ? [['fetch', 'Take the crops', GREEN]] : []), ['feedAll', !hungry.length ? 'All fed today' : !n ? 'Feed all: nothing to feed' : (n < hungry.length ? 'Feed ' + n + ' of ' + hungry.length : 'Feed all') + ': ' + Object.keys(meal).map((k, i, all) => meal[k] + ' ' + (all.length > 1 ? SEEDS[k].em : SEEDS[k].name)).join(', '), n ? GREEN : DIM]] : null });
  }
  const buyRow = (world, s, label, sub) => ({ mode: 'buyAnimal', label, sub, acts: [['buyAnimal', 'Buy ' + ANIMAL_PRICE + '◈', 82, (s.credits | 0) >= ANIMAL_PRICE && world.sv.barn.length < STALLS ? GREEN : DIM]] });
  function feed(world, s, a) {
    const k = Object.keys(ration(world, s, 1))[0]; if (!k || a.fed === world.sv.day) return false;
    spend(world, s, k, 1); a.fed = world.sv.day; a.due = 1; a.love++;
    const n = (world.animals || []).find(q => q.a === a); if (n) { n.glad = 1.3; n.to = null; n.eat = true; n.wait = 5; floatText(n.x, n.y - 30, '♥', '#ff8fb0'); }
    return true;
  }
  // Homestead states: 0 derelict (deed for sale), 1 owned (clear + repair), 2 repaired
  // (fenced, farmable, a house you can sleep in, a working well).
  function setHomestead(world, h, state, atBuild) {
    const set = world.def.set, D = world.def, [x0, y0, x1, y1] = h.r, cx = h.cx;
    const push = e => { if (!world.byId[e.id]) { world.E.push(e); world.byId[e.id] = e; } return e; };
    for (const e of world.E.filter(e => e.id && (e.id.indexOf('hh_' + h.id) === 0 || (e.id.indexOf('pf_') === 0 && inRect([x0 - 1, y0 - 1, x1 + 1, y1 + 1], e.tx, e.ty))))) removeEntity(world, e);
    if (state < 2) {
      push({ id: 'hh_' + h.id + '_house', kind: 'prop', key: 'site_' + set + '_ruin_hut', x: (cx + 0.5) * T, y: (y0 + 1.95) * T, h: 132, name: 'Old Farmhouse', tx: cx, ty: y0 + 1, fw: 3, solid: true });
      push({ id: 'hh_' + h.id + '_well', kind: 'prop', key: 'way_' + set + '_well', x: (x1 - 0.5) * T, y: (y0 + 1.95) * T, h: 70, name: 'Dry Well', tx: x1 - 1, ty: y0 + 1, solid: true });
      addFence(world, h.r, '', (x, y) => ((x * 7 + y * 3) % 10) < 4);   // broken run: ~40% of segments missing
      if (!world.byId['plot_' + h.id]) push({ id: 'plot_' + h.id, kind: 'sign', key: 'way_' + set + '_signpost', x: (x0 + 1.5) * T, y: (y1 + 0.95) * T, h: 64, name: 'Deed', plot: h.id, tx: x0 + 1, ty: y1 });
    } else {
      applyPlot(world, h);
      const bkey = D.base && BASE.town_house ? BASE.town_house[0] : 'town_house';
      const hs = push({ id: 'hh_' + h.id + '_house', kind: 'bldg', key: (D.bldgPrefix || ('bldg_' + set + '_')) + bkey, x: (cx + 0.5) * T, y: (y0 + 2) * T, w: 2.6 * T, fw: 3, fh: 2, name: h.name, use: 'bed', solid: true, tx: cx, ty: y0 + 1, sink: T * 0.22 });
      for (let y = y0; y <= y0 + 1; y++) for (let x = cx - 1; x <= cx + 1; x++) { world.reserved[idx(x, y)] = 2; world.farmable[idx(x, y)] = 0; }
      push({ id: 'hh_' + h.id + '_well', kind: 'well', key: 'way_' + set + '_well', x: (x1 - 0.5) * T, y: (y0 + 1.95) * T, h: 78, name: 'Well', tx: x1 - 1, ty: y0 + 1, solid: true });
      world.farmable[idx(x1 - 1, y0 + 1)] = 0;
      void hs;
    }
    if (!atBuild) rebuildSolid(world);
    world.staticSorted = null;
  }
  // ── interiors: caves, the downed freighter, the old hall ─────────────────
  // Small sub-maps run by the same engine (w is swapped; parent kept on w.parent), dug by land_caves.js from content/caves.js. Walls are
  // G.WALL; rooms join by corridors, some plugged by a minable node; lanterns light the dark; chests roll loot once (sv.flags[id]); the
  // shrine gives lore + a hint to the nearest unsalvaged wreck; the wreck holds the power core while q_core_<world> is active.
  // Node ids i_<door>_<x>_<y> live in sv.gone/hits. On turned land the same places are areas: LandCaves.join().
  const ROOM = { tint: [0, 0, 0, 0] }, digSeed = (D, x, y) => (D.seed || 1337) * 7 + x * 31 + y * 17;
  function analyzeRelic(world, s, e) {
    const sv = world.sv, pack = CAVES.LORE[world.key] || CAVES.LORE.mira, found = sv.flags['relic_' + e.id] | 0;
    if (!found) { sv.lore = sv.lore || []; const n = sv.lore.length; if (n < pack.length) { sv.lore.push(n); sv.flags['relic_' + e.id] = n + 1; } }
    const n = (sv.flags['relic_' + e.id] | 0) - 1, text = n >= 0 ? pack[n] : 'Weathered past reading.';
    sfx('ow_talk'); burst(e.x, e.y - 30, '#9fe8ff', 6);
    openDialog(world, { name: 'Analysis · Glyph Stone ' + (n + 1) + '/' + pack.length, text: text + (!found && n === pack.length - 1 ? '\n\nYou have read every stone on ' + world.def.name + '.' : ''), choices: [['Close', null]] });
  }
  const indoorsOf = (D, { tint }) => Object.assign({}, D, { weather: { kind: 'none', p: 0, sub: '' }, tint: [[5, tint], [21, tint]], ambientDay: 'ow_hum', ambientNight: 'ow_hum' });
  function inside(parent, ent, def, o) {
    const world = Object.assign({ key: parent.key, interior: def, ikind: ent.ikind, entrance: ent, parent, def: indoorsOf(parent.def, def), plan: { size: [MW, MH] }, sv: parent.sv, state: parent.state, npcs: [], flies: [], trails: [], plots: parent.plots, loot: parent.loot, solid: null, dlg: null, fade: 1, fadeDir: -1, fadeMsg: ent.name, launching: false, seedSel: parent.seedSel, dayT: 0, farm: parent.farm, wallCol: def.wallCol }, o);
    rebuildSolid(world);
    return world;
  }
  function buildInterior(parent, ent) {
    if (hasRoom(parent, ent)) return buildRoom(parent, ent); if (ent.ikind === 'vault') return buildVault(parent, ent);
    const D = parent.def, def = CAVES.KINDS[ent.ikind], { sv } = parent, d = LandCaves.dig(def, mulberry(digSeed(D, ent.tx, ent.ty)), parent.key, ent.id); MW = d.w; MH = d.h;
    const DNG = v => 'dng_' + D.set + '_' + v, player = heroAt((d.ex + 0.5) * T, (d.ey - 0.4) * T), E = [player, { id: 'exit', kind: 'door', exit: true, key: DNG(ent.art), h: 100, name: 'Way out', tx: d.ex, ty: d.ey + 1, x: (d.ex + 0.5) * T, y: (d.ey + 1.95) * T }];
    const AS = {
      lantern: q => ({ kind: 'deco', key: DNG('lantern'), h: 46, light: true, solid: true, ...(def.tex ? { key: 'freighter_light', flat: true, solid: false, y: q.y * T } : null) }), records: () => ({ kind: 'shrine', key: DNG('shrine'), h: 62, solid: true, light: true }),
      chest: q => ({ kind: 'chest', key: DNG(sv.flags[q.id] ? 'chest_open' : 'chest'), h: 44, opened: !!sv.flags[q.id], solid: true }), core: () => (coreHunt(parent) ? coreOf(parent) : null),
      node: q => ({ kind: 'node', node: q.node, key: q.node === 'crystal' ? DNG('crystal') : 'node_' + D.set + '_' + D.rocks[Math.floor(q.look * D.rocks.length)], h: q.node === 'crystal' ? 40 : 44, solid: true }),
    };
    for (const q of d.things) { const e = AS[q.what](q); if (e) E.push({ id: q.id, name: q.name, tx: q.x, ty: q.y, x: (q.x + 0.5) * T, y: (q.y + 0.95) * T, ...e }); }
    return inside(parent, ent, def, { ground: Uint8Array.from(d.open, v => v ? G.PATH : G.WALL), reserved: new Uint8Array(MW * MH), farmable: new Uint8Array(MW * MH), E, player, byId: Object.fromEntries(E.filter(e => e.id).map(e => [e.id, e])), grove: [d.ex, d.ey], rooms: d.rooms });
  }
  const coreOf = world => ({ id: 'core_' + world.key, kind: 'pickup', key: 'dng_' + world.def.set + '_core', h: 44, name: 'Power Core', good: 'power_core', solid: true, light: true });
  // ── one thing more to do at a landmark (land_marks.js) ──
  // Its row is in the world's land. sv.flags['did_' + id]: the day it was last done; what it gives comes with the first time.
  const pastimeOf = (world, e) => { const { areas } = topOf(world); return areas && areas.L.pastimes && areas.L.pastimes[e.id]; };
  const footOf = e => { const q = w.room, p = q.plan.view.to(e.x - q.x, e.y - q.y, (e.box && e.box.lift) || 0); return { x: p.x + q.x, y: p.y + q.y }; };   // its front step, in the picture
  function startPlay(world, s, e, row) {
    const p = world.player; if (row.do === 'pass') { const [tx, ty] = p.y > (row.gate[1] + 0.5) * T ? row.to : [e.tx, e.ty + 1]; orderAction(world, s, { type: 'walk', x: (tx + 0.5) * T, y: (ty + 0.5) * T, goal: { tx, ty } }); return; }
    Object.assign(p, { path: null, act: null, queue: null, swing: null, carry: null, vx: 0, vy: 0 }); ptr = null; if (world.ruled && world.ruled.glide) world.ruled = null; faceToward(p, e.x, e.y - T); world.play = Object.assign(LandMarks.begin(row, footOf(e), drawnAt(p), w.room.plan.view), { e }); p.off = world.play.off;
  }
  // A finger, or a push of the stick, while it runs. True: that was all it meant.
  function touchPlay(x, y) { const q = w.play; if (!q || q.free) return false; return (x == null ? LandMarks.next(q) : LandMarks.tap(q, x, y)) || LandMarks.stop(q); }
  function dropPlay(world) { world.play = null; world.player.off = null; if (world.room.pics.r) world.room.pics.r.by = 0; }
  function tickPlay(dt, s) {
    const p = w.player, by = Math.floor(p.x / T), ty = Math.floor(p.y / T); if (w.play && w.fadeDir) { dropPlay(w); return; }
    if (!w.play && p.walking && !w.fadeDir) for (const e of w.marks) { const row = pastimeOf(w, e); if (row && row.do === 'pass' && isHere(w, e) && by === row.gate[0] && ty === row.gate[1]) w.play = Object.assign(LandMarks.begin(row, footOf(e), drawnAt(p), w.room.plan.view), { e }); }
    const q = w.play; if (!q) return; const { sv } = w, { row, e } = q, id = 'did_' + e.id; LandMarks.tick(q, dt, sfx); if (w.room.pics.r) w.room.pics.r.by = q.by;
    if (q.face) { const [ax, ay] = w.room.plan.view.steer(...q.face); p.headTo = Math.atan2(ay, ax); } if (q.eye) see(w, Math.floor(q.eye[0]), Math.floor(q.eye[1]), SIGHT);
    if (q.done === 1) {
      q.done = 2; if (row.do === 'climb') see(w, e.tx, e.ty, VISTA * 1.4); const first = !sv.flags[id], got = []; sv.flags[id] = sv.day; if (row.do === 'leave' && first) rebuildSolid(w);
      if (first) { for (const k in row.gives) { const n = row.gives[k]; if (k === 'credits') { s_credits(w, n); got.push(n + '◈'); } else if (SEEDS[k]) { s.seedBag[k] = (s.seedBag[k] | 0) + n; got.push(n + ' ' + SEEDS[k].name + ' seeds'); } else { inv(sv, k, n); got.push(n + ' ' + GOODS[k].name); } } sfx('ow_harvest'); }
      say(row.done + (got.length ? ' You found ' + got.join(', ') + '.' : ''), '#ffe3a0', 5);
    }
    if (q.over) dropPlay(w);
  }
  // Drawn with the world: layer 'below' under the people, 'above' over the night. What was lit today is lit until morning.
  function drawPlay(g, layer, now) {
    if (!areaOf(w) || w.interior) return; if (layer === 'below') drawGate(g, now); if (w.play) LandMarks[layer](g, w.play, now); if (layer !== 'above') return;
    for (const e of w.marks) if (w.sv.flags['did_' + e.id] === w.sv.day && !(w.play && w.play.e === e) && isHere(w, e) && inView(e)) { const row = pastimeOf(w, e); if (row) LandMarks.stay(g, row, footOf(e), now); }
  }

  // ── the jump gates ──
  // One stands on every world (a row of its land, find.kind 'gate'), broken until it is paid for. s.gates: { world: 1 }, those that are fixed, one list for the whole save.
  const gateFixed = (s, key) => !!(s && s.gates && s.gates[key]), goldOf = n => Math.floor(n).toLocaleString('en-US') + ' gold', worldName = key => WORLD_DEFS[key].name, gateHere = world => { const e = world.byId.jump_gate; return e && areaOf(world) && isHere(world, e) ? e : null; };
  // Why no gate opens now, or null: what the ship drags, guards or flies with would stay behind.
  function gateShut(s) {
    if (s.tows && s.tows.length) return 'You have a load in tow. It does not fit through: bring it in first.';
    const c = (s.contracts || []).find(c => c.status === 'active' && (c.type === 'escort' || c.type === 'defense')); if (c) return c.type === 'escort' ? 'A freighter flies under your guard. See it home first.' : 'A station counts on your guns. See its contract through first.';
    return s.tutorWing ? 'Your wing waits for you up there. Fly this one with them.' : null;
  }
  function openGate(world, s, e) {
    const all = CONFIG.jumpGates, price = all[world.key], gold = s.credits | 0;
    if (!gateFixed(s, world.key)) return openDialog(world, { name: e.name, shop: true, text: e.about + ' Two of its stones have fallen out. Whole again, it leads to every other gate that is fixed.', rows: [{ em: '🪨', label: 'To fix it: ' + goldOf(price), sub: 'You have ' + goldOf(gold), hot: gold < price, acts: [] }], foot: [['gateFix', 'FIX THE GATE', gold < price ? DIM : GOLD]] });
    const shut = gateShut(s), others = Object.keys(all).filter(k => k !== world.key), some = others.some(k => gateFixed(s, k));
    openDialog(world, { name: e.name, shop: true, text: !some ? 'It hums, and has nowhere to go yet: a second gate is needed. Every world has one.' : shut ? 'The gate stays shut. ' + shut : 'Where to? Your ship comes along, and jumping costs nothing.',
      rows: others.map(k => gateFixed(s, k) ? { k, label: worldName(k), sub: 'its gate is lit', acts: [['gateJump', 'JUMP', 82, shut ? DIM : GREEN]] } : { k, have: 0, label: worldName(k), sub: 'gate is broken · ' + goldOf(all[k]), acts: [] }) });
  }
  // A spot of its ring in the picture: the angle a, k times as far from the middle as the stones.
  function ringSpot(e, a, k = 1) { const q = w.room, { r, y } = LandPieces.GATE, p = q.plan.view.to(e.x - q.x + Math.cos(a) * r * k * HallView.UNIT, e.y - q.y, ((e.box && e.box.lift) || 0) + y + Math.sin(a) * r * k); return { x: p.x + q.x, y: p.y + q.y }; }
  const gateCol = key => '#' + LandPieces.hue(key, LandPieces.GATE.hue).toString(16).padStart(6, '0');
  function fixGate(world, s, e) {
    s.credits -= CONFIG.jumpGates[world.key]; (s.gates = s.gates || {})[world.key] = 1; world.dlg = null; rebuildSolid(world); faceToward(world.player, e.x, e.y); cam.shake = 3; sfx('ow_quest'); burst(e.x, e.y - 20, gateCol(world.key), 26);
    const at = footOf(e), lamps = Array.from({ length: 15 }, (_, i) => { const p = ringSpot(e, Math.PI * (1.5 - i / 7)); return [p.x - at.x, p.y - at.y]; });   // stone by stone, once round
    world.play = Object.assign(LandMarks.begin({ do: 'pass', lamps, voice: 'bell', col: gateCol(world.key), done: 'The gate is whole again. It hums, very low, like something glad to be awake.' }, at, drawnAt(world.player), w.room.plan.view), { e }); autosave();
  }
  // Behind the light: this world is left as by a launch and the other is landed on, but the hero comes out of its gate and the ship stands on its pad.
  function jump(s, key) {
    const top = topOf(w), { wayBack } = top, body = (s.planets || []).flatMap(p => [{ key: p.name.toLowerCase(), r: p.r, x: p.x, y: p.y, p }, ...p.moons.map(m => ({ key: m.landKey, r: m.r, x: m.x, y: m.y, p }))]).find(q => q.key === key);
    notice(top, s); ptr = null; unloadWorld();
    if (body) { const st = ForgeWorld.getStations().find(q => q.id === body.p.stationIdx).pos, a = Math.atan2(st.y - body.y, st.x - body.x), d = body.r * 1.6; s.x = s.cam.x = body.x + Math.cos(a) * d; s.y = s.cam.y = body.y + Math.sin(a) * d; s.vx = s.vy = 0; ForgeCombat.clearLock(); }   // over the new world, on the side of its station
    land(s, key, true); if (wayBack) w.wayBack = wayBack; autosave();
  }
  // The light that stands in the ring of a gate that is whole, under the people.
  function drawGate(g, now) {
    const e = gateHere(w); if (!e || !gateFixed(topOf(w).state, w.key) || !inView(e)) return; const col = gateCol(w.key), m = ringSpot(e, 0, 0), n = 28; g.save(); g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 4; i++) { const k = 0.84 * (1 - (now * 0.22 + i / 4) % 1); g.globalAlpha = 0.34 * Math.min(1, (0.84 - k) * 5) * (0.4 + k); g.strokeStyle = g.fillStyle = col; g.lineWidth = 2; g.beginPath(); for (let j = 0; j <= n; j++) { const p = ringSpot(e, j / n * Math.PI * 2, k * (1 + 0.03 * Math.sin(j * 1.35 + now * 2 + i))); g[j ? 'lineTo' : 'moveTo'](p.x, p.y); } g.stroke(); g.globalAlpha *= 0.4; g.fill(); }
    g.globalAlpha = 0.5 + 0.12 * Math.sin(now * 2.1); g.drawImage(LandMarks.gleam(col), m.x - 46, m.y - 46, 92, 92); g.restore();
  }

  // The Warden vault: one hall, the same on every world, drawn by landmark_rig.js. A ring of stones turns round the plinth;
  // its gap is the only way in, and stones that meet the hero carry him along. world.vault: x, y the middle of the hall, flat how far a step to the front is on this floor,
  // turn the ring's angle, pics its pictures, end the seconds since Selene's panel began to light (null: not playing).
  const SY = Math.sin(27 * Math.PI / 180), RING_TURN = 0.22;   // the rig's camera squash; radians a second
  function buildVault(parent, ent) {
    MW = 17; MH = 24; const key = parent.key, x0 = 3, y0 = 8, O = { x: 8.5 * T, y: 12 * T }, ground = new Uint8Array(MW * MH).fill(G.WALL);
    for (let y = y0; y < y0 + 8; y++) for (let x = x0; x < x0 + 11; x++) ground[idx(x, y)] = G.PATH;
    const player = heroAt(O.x, O.y + 140);
    const exit = { id: 'exit', kind: 'door', exit: true, name: 'Way out', x: O.x, y: O.y + 194, tx: 8, ty: y0 + 8, w: 84, h: 40 };
    const ring = { id: 'ring', kind: 'ring', name: LandmarkRig.RELIC[key].name, x: O.x, y: O.y, tx: 8, ty: 12, w: 60, h: 92 };
    return inside(parent, ent, CAVES.KINDS.vault, { ground, reserved: new Uint8Array(MW * MH), farmable: new Uint8Array(MW * MH), E: [player, exit, ring], player, byId: { exit, ring }, grove: [8, 12], rooms: [], fill: '#08080d', vault: { x: O.x, y: O.y, flat: SY, turn: 0, pics: null, end: null } });
  }
  // Walls, plinth, corner lamps and the turning stones, for a foot at (x, y).
  function vaultHit(world, x, y) {
    const dx = x - world.vault.x, dy = y - world.vault.y;
    return Math.abs(dx) > 242 || dy < (world.key === 'selene' ? -144 : -176) || dy > 172 || ringStops(world, x, y) || Math.hypot(dx, dy / SY) < 40 || [-127, 170].some(b => Math.hypot(Math.abs(dx) - 235, (dy - b) * 1.5) < 24);
  }
  const ringStops = ({ vault: v }, x, y) => LandmarkRig.ringHit(v.turn, x - v.x, (y - v.y) / v.flat * SY), atPlinth = ({ vault: v }, x, y) => Math.hypot(x - v.x, (y - v.y) / v.flat) < 141;   // inside the ring of stones
  const vaultHint = () => hasRing(w.key) || atPlinth(w, w.player.x, w.player.y) ? null : 'The stones turn: go in when the gap comes round to you';
  const panelLit = world => titled() || world.vault.end > 2.6;
  const ENDING = 4.2;   // s of light before the story takes over
  function tickVault(dt) {
    const v = w.vault, p = w.player, d = dt * RING_TURN; v.turn += d;
    if (ringStops(w, p.x, p.y)) { const x = p.x - v.x, z = (p.y - v.y) / v.flat, a = d + 0.001, c = Math.cos(a), n = Math.sin(a); p.x = v.x + x * c + z * n; p.y = v.y + (z * c - x * n) * v.flat; }
    if (w.key !== 'selene' || w.dlg || w.fadeDir || titled()) return;
    if (v.end == null) { if (ringsFound() < 6) return; v.end = 0; p.path = p.act = null; ptr = null; }
    const t0 = v.end, past = t => t0 < t && v.end >= t; v.end += dt;
    for (let i = 0; i < 6; i++) if (past(0.3 + i * 0.35)) sfx('ow_pick');
    if (past(2.6)) { cam.shake = 5; sfx('ow_quest'); if (v.panel) rebuildSolid(w); burst(v.x, v.panel ? v.panel[1] * T : v.y - 230, '#9fe8ff', 30); }
    if (past(ENDING)) {
      const world = w, done = () => { world.sv.flags.ending = 1; world.vault.end = null; world.card = { text: TITLE, sub: 'The title is yours on every world.', t: 3.2, at: 0.68 }; sfx('ow_quest'); autosave(); };
      paintEnding(); if (typeof GAME === 'undefined' || !GAME.vnStart || !GAME.vnStart('warden_01', done)) done();
    }
  }
  // The stones on a turned floor: whoever walks into one goes along it, and stops where that does not lead on either.
  function pastRing(world, b, x0, y0) {
    const v = world.vault; if (!ringStops(world, b.x, b.y)) return; const r = Math.hypot(x0 - v.x, y0 - v.y), a = Math.atan2(b.y - v.y, b.x - v.x); b.x = v.x + Math.cos(a) * r; b.y = v.y + Math.sin(a) * r; if (ringStops(world, b.x, b.y) || touch(world, b.x, b.y)) { b.x = x0; b.y = y0; }
  }
  // The story's plate: the six rings in their circle, drawn by the rig.
  function paintEnding() {
    const S = 1200, plates = typeof document !== 'undefined' && rigged() && Object.keys(RINGS).map(k => LandmarkRig.relic(k, 2, 180)); if (!plates || !plates.every(Boolean)) return;
    const cv = document.createElement('canvas'), g = cv.getContext('2d'), rnd = mulberry(6), C = S / 2; cv.width = cv.height = S;
    const bg = g.createRadialGradient(C, C, 40, C, C, S * 0.7); bg.addColorStop(0, '#2b4a72'); bg.addColorStop(0.35, '#13213c'); bg.addColorStop(1, '#05070f'); g.fillStyle = bg; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 420; i++) { g.fillStyle = 'rgba(220,235,255,' + (0.15 + rnd() * 0.6) + ')'; g.fillRect(rnd() * S, rnd() * S, 1 + rnd() * 1.6, 1 + rnd() * 1.6); }
    g.lineCap = 'round'; for (const [wd, a] of [[22, 0.12], [10, 0.3], [3, 1]]) { g.strokeStyle = 'rgba(190,230,255,' + a + ')'; g.lineWidth = wd; g.beginPath(); g.arc(C, C, 110, -Math.PI / 2 + 0.38, Math.PI * 1.5 - 0.38); g.stroke(); }
    plates.forEach((q, i) => { const a = -Math.PI / 2 + (i + 0.5) / 6 * Math.PI * 2, x = C + Math.cos(a) * 275, y = C + Math.sin(a) * 275; g.globalCompositeOperation = 'source-over'; q.draw(g, x, y); g.globalCompositeOperation = 'lighter'; q.drawGlow(g, x, y); });
    VN_ASSETS.warden_rings.src = cv.toDataURL('image/jpeg', 0.9);
  }
  function openRing(world, s) {
    const k = world.key, got = hasRing(k, s), R = RINGS[k];
    openDialog(world, { name: LandmarkRig.RELIC[k].name, ring: k, text: '"' + R.quote + '"\n\n' + R.gives + '\nWorks on every world.', choices: got ? [['Close', null]] : [['Take it', () => {
      world.sv.flags['relic_ring_' + k] = 1; world.player.carry = { t: CARRY }; burst(world.vault.x, world.vault.y - 50, '#ffd24a', 24); sfx('ow_quest'); autosave();
      const n = ringsFound(s); if (n < 6 || k !== 'selene') say(LandmarkRig.RELIC[k].name + ' is yours. ' + (n < 6 ? n + ' of 6 rings found.' : 'All six rings found: take them to the panel in the vault on Selene.'), '#ffd24a', 4);
    }], ['Leave it', null]] });
  }
  // Six dots and a count: on the ring's card and on top of the journal's Lore tab. `also`: a ring to count as found.
  function drawRings(g, x, y, wd, also) {
    const on = k => k === also || hasRing(k), ks = Object.keys(RINGS); g.textAlign = 'left';
    ks.forEach((k, i) => { const cx = x + 6 + (i % 3) * (wd - 40) / 3, cy = y + 10 + ((i / 3) | 0) * 21; g.beginPath(); g.arc(cx, cy, 5, 0, Math.PI * 2); g.lineWidth = 1.5; g.strokeStyle = on(k) ? '#ffd24a' : '#7a8494'; g.stroke(); if (on(k)) { g.fillStyle = '#ffd24a'; g.fill(); } g.font = '13px sans-serif'; g.fillStyle = on(k) ? '#f0eadb' : '#9aa7b8'; g.fillText(WORLD_DEFS[k].name, cx + 12, cy + 4.5); });
    g.textAlign = 'right'; g.font = 'bold 13px sans-serif'; g.fillStyle = '#ffd98a'; g.fillText(ks.filter(on).length + '/6', x + wd, y + 35.5); g.textAlign = 'left';
  }
  // What stands in the hall this frame, for the sorted draw list. Found rings sit in the wall; Selene's wall has the panel.
  function vaultPieces() {
    if (hallOf(w)) {
      const { room } = w, sel = w.key === 'selene', v = w.vault, on = k => hasRing(k) && (!sel || titled() || v.end > 0.3 + LandmarkRig.SETS.indexOf(k) * 0.35);
      return !room.pics.r ? [] : LandVault.parts(room.plan, w.key, picScale() * room.plan.zoom, { turn: v.turn, t: w.dayT, own: !hasRing(w.key), found: LandmarkRig.SETS.map(on) }).map(q => { const at = drawnAt(q); return { kind: 'part', pic: q.pic, veil: 1, at: [at.x, at.y - q.up * BldgRig.UNIT * room.plan.view.up[1]], x: q.back ? T : q.x, y: q.back ? T : q.y }; });
    }
    const v = w.vault, h = v.pics, R = LandmarkRig.ROOM, out = [], add = (pic, x, y, sort) => { if (pic) out.push({ kind: 'part', pic, veil: 1, at: [v.x + x, v.y + y], x: v.x + x, y: v.y + (sort == null ? y : sort) }); };
    if (!h || !h.floor) return [{ kind: 'part', plain: true, x: v.x, y: v.y - 9e3 }];   // no WebGL
    const sel = w.key === 'selene', slab = sel ? R.panel : R.wall, lit = sel && panelLit(w);
    add(h.floor, 0, 0, -9e3); add(h.wall, R.wall.x, R.wall.y, -8e3); if (sel) add(lit ? h.panel_lit : h.panel, slab.x, slab.y, -7e3);
    LandmarkRig.SETS.forEach((k, i) => { const q = (sel ? R.sockets : R.niches)[i]; if (hasRing(k) && (!sel || titled() || v.end > 0.3 + i * 0.35)) add(h.small[i], slab.x + q.x, slab.y + q.y, -6e3); });
    add(h.plinth, 0, 0); if (!hasRing(w.key)) add(h.own, R.relic.x, R.relic.y + Math.sin(w.dayT * 2) * 2, 0.1);
    for (const b of LandmarkRig.ringBlocks(w.key, picScale(), v.turn)) add(b, b.x, b.y);
    return out;
  }
  function drawPlainVault(g) {
    const v = w.vault, col = groundCol(w.def, G.ROAD); g.save(); g.translate(v.x, v.y); g.fillStyle = '#3a3d46'; g.fillRect(-264, -192, 528, 384); g.fillStyle = '#565a66'; g.fillRect(-264, -292, 528, 100); g.fillRect(-264, 178, 222, 14); g.fillRect(42, 178, 222, 14);
    LandmarkRig.SETS.forEach((k, i) => { g.lineWidth = 5; g.strokeStyle = hasRing(k) ? '#ffd24a' : '#2b2e36'; g.beginPath(); g.arc((i - 2.5) * 80, -242, 20, 0, Math.PI * 2); g.stroke(); });
    g.save(); g.scale(1, SY); g.lineWidth = 42; g.strokeStyle = col; g.beginPath(); g.arc(0, 0, 172, Math.PI / 2 - v.turn + Math.PI / 8, Math.PI / 2 - v.turn - Math.PI / 8 + Math.PI * 2); g.stroke(); g.fillStyle = '#8a8f9c'; g.beginPath(); g.arc(0, 0, 36, 0, Math.PI * 2); g.fill(); g.restore();
    if (!hasRing(w.key)) { g.lineWidth = 5; g.strokeStyle = '#ffd24a'; g.beginPath(); g.arc(0, -26, 16, -1.1, Math.PI + 1.1); g.stroke(); } g.restore();
  }
  function vaultJobs(world) {
    const k = world.key, h = world.vault.pics = { small: [] }, sets = LandmarkRig.SETS;
    return [q => { h.big = LandmarkRig.relic(k, q, 150); }, q => { h.own = LandmarkRig.relic(k, q); }, ...sets.map((n, i) => q => { h.small[i] = LandmarkRig.relic(n, q, 34); }), ...LandmarkRig.vaultParts(k).map(id => q => { h[id.slice(k.length + 7)] = LandmarkRig.picture(id, q); })];
  }
  // ── the door outside ──
  // Opens once the job board is done, in a scene (world.scene: when it began); a tap skips it.
  function openSeal(world, s, e) {
    world.sv.flags.vault_open = 1; autosave();
    world.scene = { e, s, t: 0 }; world.player.path = world.player.act = null; ptr = null; sfx('ow_mine'); world.tip = { text: 'Tap to skip', t: LandmarkRig.DOOR.seconds };
  }
  function tickScene(dt) {
    const q = w.scene, t0 = q.t, past = t => t0 < t && q.t >= t; q.t += dt;
    if ([0.3, 0.6, 0.9, 1.2].some(past)) sfx('ow_mine'); if (past(1.45)) sfx('ow_quest'); if (past(2.5)) { cam.shake = 6; sfx('ow_fall'); if (areaOf(w)) rebuildSolid(w); }
    if (!q.e.pic && !areaOf(w) || q.t >= LandmarkRig.DOOR.seconds) endScene();
  }
  function endScene() { const q = w.scene; w.scene = w.tip = null; if (wayOf(w, q.e)) { rebuildSolid(w); goThrough(q.e.id); } else enterInterior(w, q.s, q.e); }

  function switchWorld(next) {
    landWork(w); dropCast(); w = next; MW = next.plan.size[0]; MH = next.plan.size[1]; chunks = null; pats = {}; parts = []; floats = []; hitFx = {}; tapMark = null; ptr = null; next.staticSorted = null; next.dlg = null;
    cam.x = next.room ? MW * T / 2 : next.player.x; cam.y = next.room ? roomCam() : (next.vault ? next.vault.y - 30 : next.player.y) - 20; cam.shake = 0;
  }
  // Fade out, go into ent, fade in. From inside a room it can be the same building again, grown a size. A room whose picture is there
  // already takes a short dark and the same step goes on inside, as between two areas.
  function enterInterior(world, s, ent, msg) {
    const top = world.parent || world, room = hasRoom(top, ent), turned = room && !!top.areas, got = turned && !msg && rigged() && RoomRig.room(roomNow(top, ent), top.key, picScale()), pics = room ? Object.assign(roomPics(top, s, ent), got && { r: got }) : null;
    Object.assign(world, { fade: 0, fadeDir: 1, swift: !!got, fadeMsg: got ? '' : msg || ent.name }); if (pics && !got) addJob(world, pics.job);
    world.afterFade = () => {
      const hold = turned && ptr, inner = buildInterior(top, ent); Object.assign(world, { fade: 0, fadeDir: 0, swift: false, models: (world.models || []).filter(j => !pics || j !== pics.job) }); switchWorld(inner); Object.assign(inner, { fade: 1, fadeDir: -1, swift: !!got, fadeMsg: world.fadeMsg }); if (hold) ptr = hold;
      if (pics) { inner.room.pics = pics; inner.models = [...(got ? [] : [pics.job]), ...(inner.animals ? [() => AnimalRig.prepare(top.key)] : [])]; inner.sculpt = !got || inner.models.length > 0 || inner.npcs.some(n => !CharRig.ready(n.look)); if (turned) { cam.z = zoomTgt = inner.room.plan.zoom; cam.x = roomCamX(0); cam.y = roomCam(); if (LIVES.includes(ent.id) && !inner.npcs.length) say(whoLives(top, ent), '#cfd8ff', 3); } return; }
      if (inner.vault) buildPics(inner, vaultJobs); greet(inner, s);
    };
  }
  const greet = (world, s) => say(!world.vault ? world.interior.enter : world.key === 'selene' && !titled(s) && ringsFound(s) < 6 ? 'Six sockets in the panel. Rings found: ' + ringsFound(s) + ' of 6.' : 'The gap in the ring is the way in.', '#cfd8ff', 3.5);
  function leaveInterior(world) {
    if (world.fadeDir > 0) return;
    const swift = !!areaOf(world.parent) && !!world.room && !!LandRig.ready(world.parent.room.plan); Object.assign(world, { fade: 0, fadeDir: 1, swift, fadeMsg: swift ? '' : 'Back outside' });
    world.afterFade = () => {
      const par = world.parent, p = par.player, b = world.room && world.room.b, hold = swift && ptr; switchWorld(par); par.swift = swift; if (hold) ptr = hold; settleFolk(par); par.fade = 1; par.fadeDir = -1;
      if (areaOf(par)) { rebuildSolid(par); paintLand(par); } else if (!par.rig) buildPics(par, surfaceJobs);   // the vault's pictures took their place, or they were lost
      if (b) { const [x, y] = doorOf(b), way = b.turned && b.turned.turn ? 0 : Math.PI / 2; Object.assign(p, { x: (x + 0.5) * T, y: (y + 0.6) * T, vx: 0, vy: 0, dir: 's', heading: way, headTo: way }); cam.x = p.x; cam.y = p.y - 20; if (!areaOf(par)) RoomRig.forget(); }
      if (areaOf(par)) { cam.z = zoomTgt = zoomOf(par.room); cam.x = roomCamX(0); cam.y = roomCam(); }
      freshModels(par);
    };
  }
  // A house that grew or a stall that opened gets its picture.
  function freshModels(world) { if (rigged() && !areaOf(world)) for (const e of world.E) if (e.model && e.shown !== e.model) { e.shown = e.model; addJob(world, q => { e.veil = 1; e.pic = modelPic(e, q); }); } }
  const modelPic = (e, q) => (e.lm ? LandmarkRig : BldgRig).picture(e.model, q);
  const addJob = (world, job) => { world.models = [...(world.models || []), job]; world.sculpt = true; world.held = 0; };

  // ── rooms: five buildings you can walk into, drawn by room_rig.js ────────
  // A room hangs on its building's id and never on a place, so a building can move without touching what is inside.
  // world.room: b the building, plan the rig's tiles, x y the floor's corner in px, pics.r its pictures (null until they are ready).
  const ROOMS = { farmhouse: 'house', guild: 'guild', hall: 'hall', cantina: 'cantina', h6: 'forge' };
  const LIVES = ['h1', 'h6', 'guild', 'hall', 'h2', 'h2', 'h3', 'h4', 'h5'];   // the door of each of the nine; smith, trader and leader live where they work
  const hasRoom = (world, b) => topOf(world).areas ? TownRooms.has(world.key, b) : !!ROOMS[b.id], canEnter = (world, b) => hasRoom(world, b) && RoomRig.available();   // without WebGL the menus open at the door
  // The name of the room behind b's door; on turned land it is made as it is at this hour.
  const isDark = ({ sv }) => sv.time >= 18.8 || sv.time < DAY_START - 0.1, turnOf = b => +!!(b.turned && b.turned.turn);
  function roomNow(world, b) {
    const { sv } = world; if (!topOf(world).areas) return ROOMS[b.id] + (b.id === 'farmhouse' ? sv.house : ''); const [q] = LandAreas.stand(b, world.def.set, { ...b.turned });
    return TownRooms.make(world.key, b, painted(world, b, q.id), { turn: turnOf(b), level: b.id === 'farmhouse' ? sv.house : 1, night: isDark(world), state: b.id === 'farmhouse' ? { found: ringsHere(world.state), home: sv.home && { at: homeNow(world).at } } : b.use === 'barn' ? { herd: sv.barn.length } : null });
  }
  const ringsHere = s => Object.keys(RINGS).filter(k => hasRing(k, s));
  // Everybody of this world, in whatever area; and those of them who are in b now.
  const townsfolk = world => { const top = topOf(world); return [...top.npcs, ...((top.areas && top.areas.folk) || [])]; };
  const whoIs = (world, b) => townsfolk(world).filter(n => world.npcs.includes(n) ? n.in === b.id : goesIn(world, n) === b.id);
  const whoLives = (world, b) => { const l = townsfolk(world).filter(n => LIVES[n.def.slot] === b.id).map(n => n.name); return l.length ? l.join(' and ') + (l.length > 1 ? ' are' : ' is') + ' out and about.' : 'Nobody is in.'; };
  // Which building someone is in at this hour, or null: out and about. Six spend the evening in the cantina, the elder and the wanderer first, and the child leaves early; smith, trader and leader keep their doors open.
  const EVENING = { 0: [18.5, 23], 4: [18.5, 22], 5: [17.5, 23], 6: [18.5, 23], 7: [18.5, 23], 8: [17.5, 23] };   // by slot
  const whereIs = (slot, t) => { const E = EVENING[slot]; return !E ? LIVES[slot] : t >= E[0] && t < E[1] ? 'cantina' : t >= 20 || t < 6.5 ? LIVES[slot] : null; };
  const goesIn = (world, n) => isLate(world, n) ? LIVES[n.def.slot] : whereIs(n.def.slot, world.sv.time);
  const isLate = (world, n) => n.late === world.sv.day;   // the dock hand, who came to the pad by lantern light: from there he goes home
  // Where one goes for a building: its door, or from another area the way that leads there.
  const goalOf = (world, id) => { const e = world.byId[id], k = isHere(world, e) ? null : leadsTo(world, e.area || world.areas.L.home); return k ? world.room.plan.def.ways[k].out : doorOf(e); };
  const isHere = (world, e) => !areaOf(world) || (e.area || world.areas.L.home) === world.room.area;
  // n.in: the building n is in. Nobody sees, meets or draws him then, but he keeps standing at its door, or where he left this area for it.
  function goIn(world, n, id) { const [x, y] = goalOf(world, id); Object.assign(n, { in: id, path: null, walking: false, tries: 0, x: (x + 0.5) * T, y: (y + 0.6) * T, wait: Math.random() * 4 }); }
  function settleFolk(world) { for (const n of world.npcs) { const at = goesIn(world, n); if (at) goIn(world, n, at); else n.in = null; } }
  const SEATS = { 5: [1, 5], 8: [8, 5] };   // floor tiles in the cantina
  const DOES = { rest: 'sleep', cook: 'cook', store: 'open', rings: 'look', read: 'read', plan: 'plans', smelt: 'tools', forge: 'tools', stall: 'animals', home: 'look' }, SELLS = { shop: 'trade', board: 'orders', forge: 'tools', cantina: 'eat' };
  const RX = 1, RY = 3;   // the tile of a room's map where its floor begins
  const cookOf = key => CharRig.LOOKS[key === 'mira' ? 'dusk_keeper' : 'mira_cook'];
  const looksIn = (world, b) => [...whoIs(world, b).map(n => n.look), ...(b.id === 'cantina' ? [cookOf(world.key)] : []), ...(b.met && b.met.row.who ? [CharRig.LOOKS[b.met.row.who.look]] : [])];   // of everybody one will meet there
  function buildRoom(parent, b) {
    const turned = !!topOf(parent).areas, plan = RoomRig.plan(roomNow(parent, b)), x = RX * T, y = RY * T, key = parent.key, npcs = whoIs(parent, b).map(n => Object.assign({}, n, { in: null, fig: null, talkT: 0, path: null, wait: 0 }));
    if (b.id === 'cantina') { const look = cookOf(key); npcs.push({ id: 'cook', kind: 'npc', def: { id: 'cook', name: 'The cook', slot: -1 }, look, key: '', name: 'The cook', h: HERO_H * (look.h || 1), keeper: true }); }
    if (b.met && b.met.row.who) npcs.push(metFolk(b.met, [0, 0])); const works = n => n.def.slot < 4 && n.def.slot !== 0;
    if (turned) { const free = npcs.filter(n => !(n.keeper = !!plan.stand && works(n))), at = TownRooms.spots(plan, free.length); for (const n of npcs) { const q = at[free.indexOf(n)], face = q ? q.turn : Math.PI / 2; Object.assign(n, q ? { x: x + (q.x + 0.5) * T, y: y + (q.y + 0.8) * T } : { x: x + plan.stand.x, y: y + plan.stand.y }, { face, heading: face, still: !!q, ...(q && b.id === 'cantina' ? { sits: true, act: 'talk' } : null) }); } }
    else for (const n of npcs) {
      const at = SEATS[n.def.slot]; if (!at) n.keeper = true; Object.assign(n, { face: at ? Math.PI / 2 + (at[0] < 4 ? -0.7 : 0.7) : Math.PI / 2 }, at ? { x: x + (at[0] + 0.5) * T, y: y + (at[1] + 0.8) * T } : { x: x + plan.stand.x, y: y + plan.stand.y }); n.heading = n.face;
    }
    const does = b.met && b.met.row.does, world = furnish(parent, b, plan, npcs, (act, who) => ({ does: act === 'out' ? 'leave' : does ? does[act] || 'look' : who || (b.id === 'cantina' && act === 'cook') || (b.id === 'guild' && act === 'store') ? SELLS[b.use] : DOES[act] }));
    if (b.use === 'barn') { world.animals = []; stable(world); } return world;
  }
  // The animals in their stalls: those of the pen outside, for as long as the hero is in here.
  function stable(world) {
    const { x, y, plan } = world.room, pens = plan.boxes.filter((b, i) => RoomRig.ROOMS[plan.id].things[i][0] === 'pen'); world.sv.barn.slice(0, pens.length).forEach((a, i) => { if (world.animals.some(n => n.a === a)) return;
      const { x0, y0, x1, y1, turn } = pens[i], ax = x + (turn ? x0 + (x1 - x0) * 0.6 : (x0 + x1) / 2), ay = y + (turn ? (y0 + y1) / 2 : y0 + (y1 - y0) * 0.6), n = { id: 'animal_' + i, kind: 'animal', use: 'barn', a, name: a.name, x: ax, y: ay, tx: Math.floor((x + (turn ? x1 + T / 2 : (x0 + x1) / 2)) / T), ty: Math.floor((y + (turn ? (y0 + y1) / 2 : y1 + T / 2)) / T), w: 60, h: 62, heading: turn ? 0 : Math.PI / 2, wait: 3 + i, to: null, eat: true, glad: 0, pen: { box: [ax, ay, ax, ay], gap: 0 } };
      world.animals.push(n); world.E.push(n); world.byId[n.id] = n; world.staticSorted = null; });
  }
  // The world inside a room of RoomRig: the hero at its start, its people, what can be used and the way out.
  // about(act, who) adds what the room itself has to say about a thing; who: whoever stands behind it.
  function furnish(parent, b, plan, npcs, about) {
    const X = RX, Y = RY, x = X * T, y = Y * T, E = [], byId = Object.create(parent.byId); MW = plan.w + 2; MH = plan.h + Y + 2;
    const ground = new Uint8Array(MW * MH).fill(G.WALL), put = e => { E.push(e); byId[e.id] = e; }; for (let ty = -1; ty <= plan.h; ty++) for (let tx = -1; tx <= plan.w; tx++) if (!plan.solid(tx, ty)) ground[idx(tx + X, ty + Y)] = G.PATH;   // one tile more all round: the doorways of a hall
    const player = heroAt(x + (plan.start.x + 0.5) * T, y + (plan.start.y + 0.75) * T), into = plan.doors && plan.doors[0]; if (into) player.heading = player.headTo = Math.atan2(-into.out[1], -into.out[0]); E.push(player); npcs.forEach(put); for (const n of npcs) if (n.still) ground[idx(Math.floor(n.x / T), Math.floor((n.y - 0.3 * T) / T))] = G.WALL;   // nobody walks through them
    RoomRig.ROOMS[plan.id].things.forEach(([what, tx, ty], i) => {
      const P = plan.pieces[what], [tw, th] = P.size, uses = plan.uses.filter(u => u.thing === i && u.act !== 'sit'); if (!uses.length) return;
      const act = uses[0].act, who = act === 'talk' && npcs.find(n => n.keeper);
      const box = plan.boxes && plan.boxes[i], front = !box ? [tx + tw / 2, ty + th] : box.turn ? [box.x1 / T, (box.y0 + box.y1) / 2 / T] : [(box.x0 + box.x1) / 2 / T, box.y1 / T];
      put({ id: 'thing_' + i, kind: 'thing', i, act, counter: !!who, keeps: !!P.keeper, name: who ? who.name : P.name, ...about(act, who), x: x + front[0] * T, y: y + front[1] * T, w: tw * T, h: th * T + (who ? 90 : 56), seats: uses.map(u => [u.x + X, u.y + Y]) });
    });
    for (const d of plan.doors || []) put({ id: 'door_' + d.to, kind: 'thing', way: d, act: d.to, name: d.sign || 'Way out', x: x + d.mid.x * T, y: y + d.mid.y * T, w: 2 * T, h: 2 * T, seats: d.tiles.map(q => [q[0] + X, q[1] + Y]) });
    if (plan.door) put({ id: 'exit', kind: 'door', exit: true, name: 'Way out', x: x + (plan.door.x + 0.5) * T, y: y + (plan.h + 0.9) * T, tx: plan.door.x + X, ty: plan.h + Y, w: 70, h: 44 });
    return inside(parent, b, ROOM, { ground, reserved: new Uint8Array(MW * MH), farmable: new Uint8Array(MW * MH), E, player, npcs, byId, grove: [X, Y], rooms: [], icons: parent.icons, fill: plan.fill || '#17131a', room: { b, plan, x, y, pics: {} } });
  }
  // The same for open land: its map is the plan's own, with fields to work and a herd.
  function afield(parent, b, plan, npcs, host) {
    const X = RX, Y = RY, x = X * T, y = Y * T, sv = parent.sv, E = [], byId = Object.create(parent.byId), put = e => { E.push(e); byId[e.id] = e; }; MW = plan.w + 2; MH = plan.h + Y + 2;
    const KIND = { grass: G.GRASS, field: G.GRASS, water: G.WATER }, ground = new Uint8Array(MW * MH).fill(G.WALL), farmable = new Uint8Array(MW * MH), player = heroAt(x + (plan.start.x + 0.5) * T, y + (plan.start.y + 0.75) * T);
    for (let ty = 0; ty < plan.h; ty++) for (let tx = 0; tx < plan.w; tx++) { const i = idx(tx + X, ty + Y), k = plan.ground(tx, ty); ground[i] = k !== 'water' && plan.solid(tx, ty) ? G.WALL : k in KIND ? KIND[k] : G.PATH; farmable[i] = +(k === 'field'); }
    if (!host.save) for (const [bx, by, sp, prog, wet] of host.beds) { const i = idx(bx + X, by + Y); ground[i] = G.SOIL; sv.tilled.push(i); if (sp) sv.crops[i] = { sp, prog, wet: +wet }; }
    E.push(player); npcs.forEach(put); for (const t of plan.things) if (t.o.act) put({ id: 'thing_' + t.n, box: t.box, kind: t.o.act === 'well' ? 'well' : 'thing', i: t.n, act: t.o.act, ...host.places[t.o.act], ...(t.o.name ? { name: t.o.name } : null), x: x + (t.q ? t.box.x1 : t.at.x), y: y + (t.q ? t.at.y : t.box.y1), w: T, h: T, seats: [[t.door[0] + X, t.door[1] + Y]] });
    for (const t of [...plan.finds, ...plan.things]) { const F = t.o.find, tx = t.x0 + X, ty = t.y0 + Y, id = 'f_' + plan.def.id + '_' + t.x0 + '_' + t.y0; if (F) { ground[idx(tx, ty)] = G.PATH; put({ id, i: t.n, box: t.box, look: t, tx, ty, solid: true, opened: !!sv.flags[id], ...F, x: x + t.at.x, y: y + t.at.y }); } if (t.P.glow) E.push({ kind: 'deco', light: t.P.glow[2], of: F && id, x: x + t.at.x, y: y + t.at.y }); }
    const H = host.herd || { box: [0, 0, 1, 1], n: 0 }, [l, t, r, d] = H.box, animals = Array.from({ length: H.n }, (_, n) => ({ id: 'animal_' + n, kind: 'animal', name: ANIMALS[parent.key].names[n], a: { fed: sv.day }, x: x + (l + (r - l) * (n + 0.5) / H.n) * T, y: y + (t + (d - t) * (0.3 + 0.4 * (n % 2))) * T, heading: n * 2, glad: 0, eat: true, wait: 2 + n * 2 })); E.push(...animals);
    return inside(parent, b, plan.def.cave ? CAVES.KINDS.cave : ROOM, { ground, reserved: new Uint8Array(MW * MH), farmable, E, player, npcs, byId, animals, pen: { box: [x + l * T, y + t * T, x + r * T, y + d * T], gap: H.gap }, grove: [X, Y], rooms: [], icons: null, fill: '#0b0c09', room: { b, plan, x, y, pics: {} } });
  }
  // What stands against the wall is drawn further back than the tiles it takes: the line its picture stands on.
  const frontOf = e => { const q = e.kind === 'thing' && w.room.pics.r && w.room.pics.r.things[e.i]; return q ? w.room.y + q.y : e.y; };
  // The room's pictures, a few ms at a time: from the moment the door is tapped, and on behind the dark screen.
  function roomPics(top, s, b) {
    if (!top.areas) RoomRig.found = ringsHere(s); return picsOf(roomNow(top, b), top.key);
  }
  // It gets dark, or light again, while the hero is inside: the same room in another light, once its picture is there.
  function relight(world) {
    const { room } = world, id = roomNow(world, room.b), { r } = room.pics; room.dark = isDark(world); if (id === room.plan.id) return;
    room.pics = picsOf(id, world.key, () => { room.plan = RoomRig.plan(id); HallRig.keep([id]); }); room.pics.r = r; addJob(world, room.pics.job);
  }
  function picsOf(id, key, done) {
    const pics = { r: null }; let left = 600;
    pics.job = q => { if (w.host && w.room.plan.hall) q = sharp(topOf(w).state); if (RoomRig.prepareStep(id, key, q, w.host ? 8 : ROOMY * idle)) { if (left--) w.models.push(pics.job); } else { pics.r = RoomRig.room(id, key, q); if (done) done(); } };
    return pics;
  }
  function landPics(plan) {
    const pics = { r: null }; pics.job = q => { const k = Math.min(1, closer(plan)), z = plan.zoom * k, p = w.player, at = w.host ? plan.start : { x: Math.floor(p.x / T), y: Math.floor(p.y / T) }; if (LandRig.prepareStep(plan, q * plan.zoom, 12, CONFIG.W / z, CONFIG.H / z, at, k)) w.models.push(pics.job); else pics.r = LandRig.ready(plan); }; return pics;
  }
  function paintLand(world) { const { room } = world; if (!rigged() || room.pics.r && LandRig.ready(room.plan) === room.pics.r) return; dropPics(world); LandRig.forget(room.plan); room.pics = landPics(room.plan); world.models = [...landJobs(world), room.pics.job]; world.sculpt = true; world.held = 0; if (world.areas) world.areas.next = null; }
  const landJobs = world => [q => { topOf(world).icons = q; }, ...FarmRig.icons.map(id => q => FarmRig.picture(id, q)), () => AnimalRig.prepare(world.key)];
  // The room stands in the middle of the screen, and moves up from under an open panel as far as the clock.
  function roomCam() {
    const hall = hallOf(w); if (hall) return hallCam(hall, 0, w.lookY || 0).y;
    const q = w.room, z = cam.z, high = (q.plan.h * T + 116) * z, free = (CONFIG.H - high) / 2 - 20, at = w.dlg && ui && ui.panel ? clamp(ui.panel.y - high - 8, Math.min(60, free), free) : free;
    return q.y - 104 + (CONFIG.H / 2 - at) / z;
  }
  function drawPlainRoom(g) {   // the pictures are late, or the context was lost
    const { x, y, plan } = w.room, [wall, floor, thing] = ['#5d4636', '#8a6a4c', '#6b4c33']; if (plan.turned) { if (!plan.gaze) HallRig.plain(plan.id).draw(g, x, y); return; } g.fillStyle = wall; g.fillRect(x, y - plan.wall, plan.w * T, plan.wall); g.fillStyle = floor; g.fillRect(x, y, plan.w * T, plan.h * T); g.fillStyle = thing;
    for (let ty = 0; ty < plan.h; ty++) for (let tx = 0; tx < plan.w; tx++) if (plan.solid(tx, ty)) g.fillRect(x + tx * T, y + ty * T, T, T);
  }

  // ── worlds of several areas ──────────────────────────────────────────────
  // A world with a layout in land_areas.js is walked as open land under the turned camera, area by area. The home area is the world
  // buildWorld() makes, tile for tile, so everything owned stays where the save has it; only what the layout names moves to another area,
  // under its old name. Every other area is a world of its own that stands on the home world: `top` is the home world there, and what it
  // does not have itself it reads from it. top.areas:
  //   L          the layout
  //   away       { area: [things of today's map that stand in it] }; aside: those that stand nowhere any more
  //   maps       { area: { cw, ch, seen, seenN, chart } }: what is discovered there
  //   tracts     { area: what the player has done there (land_build.js) }
  //   worlds     the areas walked last; next: the one being made ready, { id, way, plan, world }
  const indoors = world => !!(world.room && world.room.b), topOf = world => { const a = world.parent || world; return a.top || a; }, areaOf = world => world.areas && world.room && !world.room.b ? world.room.area : null;
  const ownDefs = new WeakMap(), defOf = (top, id) => { const d = LandAreas.area(top.areas.L, id, top.sv); if (id !== top.areas.L.home) return d; let q = ownDefs.get(d); if (!q) ownDefs.set(d, q = { ...d, own: homeLand(top) }); return q; };
  // Things of today go to their areas. Whatever is built anew at home later goes the same way, from rebuildSolid().
  function scatter(top) {
    const { L, away, aside } = top.areas, home = L.areas[L.home], bare = e => { const x = e.tx != null ? e.tx : Math.floor(e.x / T), y = e.ty != null ? e.ty : Math.floor(e.y / T); return (home.bare || []).some(r => inRect(r, x, y)); }, gone = new Set();
    for (const id in L.areas) for (const [name, x, y, o] of L.areas[id].kept || []) { const e = top.byId[name]; if (!e || e.here) continue; e.here = [e.tx, e.ty, e.x, e.y]; Object.assign(e, { area: id, tx: x, ty: y, x: (x + 0.5) * T, y: (y + 1) * T, turned: o || null }); if (id !== L.home) { (away[id] = away[id] || []).push(e); gone.add(e); } }
    for (const e of top.E) if (!e.here && !e.look && !e.event && !MOVERS[e.kind] && !e.pen && bare(e)) { aside.push(e); gone.add(e); }
    if (gone.size) top.E = top.E.filter(e => !gone.has(e));
  }
  // And back, for as long as something is decided on the whole of today's map.
  function gather(top) {
    const A = top.areas, back = e => { if (!e.here) return; [e.tx, e.ty, e.x, e.y] = e.here; e.here = e.area = null; };
    top.E.forEach(back); for (const e of [...Object.values(A.away).flat(), ...A.aside]) { back(e); if (!e.id || top.byId[e.id] === e) top.E.push(e); } A.away = {}; A.aside = []; top.staticSorted = null;
  }
  // How a thing looks once it has been struck: the kinds of its own model that has pieces off it follow each other, for rubble the second of its two.
  function cutAway(q, left, all) {
    if (left == null || left >= all) return q; const { PIECES } = LandPieces, P = PIECES[q.id], C = PIECES[q.id + '_cut'], kind = (q.o && q.o.kind) || 0; if (!C) return q.id === 'rubble' ? { ...q, o: { ...q.o, kind: 1 } } : q;
    const n = P.many || 1, steps = Math.floor((C.many || 1) / n), k = Math.min(steps - 1, Math.floor((all - left - 1) / Math.max(1, all - 1) * steps)); return { ...q, id: q.id + '_cut', o: { ...q.o, kind: kind % n + k * n } };
  }
  // What stands in an area now, as LandRig.plan().place() wants it.
  function onLand(world, sv = world.sv) {
    const out = [], home = !world.top, set = world.def.set, hull = typeof GAME !== 'undefined' && GAME.activeShip && GAME.activeShip() && GAME.activeShip().hullKey;
    world.E.forEach((e, n) => {
      if (MOVERS[e.kind] || e.kind === 'deco' && e.light) return; const key = (e.id || e.key + e.x + ',' + e.y) + (e.kind === 'ship' && world.scar ? '/scarred' : ''); if (isGone(world, e)) { const left = LandAreas.left(e, world.key); if (left) out.push({ key: key + '/', id: left[0], x: e.tx, y: e.ty, o: { kind: left[1] } }); return; }
      const put = (e, key, q) => out.push({ e, key, ...(e && e.kind === 'node' ? cutAway(q, sv.hits && sv.hits[e.id], hitsOf(e.node, topOf(world).state)) : q) });
      if (e.look) { put(e, key, { id: e.look.id + (e.kind === 'gate' && gateFixed(topOf(world).state, world.key) ? '_lit' : ''), x: e.look.X, y: e.look.Y, o: { ...e.look.o, kind: e.kind === 'chest' ? +e.opened : e.look.many } }); return; }
      if (home && loose(e) && world.ground[looseTile(e)] === G.SOIL) return;   // flowers a bed was dug over
      (LandAreas.stand(e, set, { ...e.turned, ...(e.kind === 'ship' && hull ? { hull, ...(world.scar ? { damage: world.scar } : null) } : null), ...(e.sealed ? { kind: +!!(sv.flags.vault_open && !(world.scene && world.scene.t < 2.5)) } : null) }) || []).forEach((q, k) => { if (e.solid || e.kind === 'door' || LandPieces.PIECES[q.id].walk) put(k ? null : e, key + (k ? '/' + k : ''), e.kind === 'bldg' && hasRoom(world, e) ? { ...q, id: TownRooms.gate(world.key, e, painted(world, e, q.id), turnOf(e)) } : q); });
    });
    if (world.vault && world.vault.panel) out.push({ key: 'panel', id: panelLit(world) ? 'vault_panel_lit' : 'vault_panel', x: world.vault.panel[0], y: world.vault.panel[1] });
    for (const [k, [id, x, y, o]] of Object.entries((world.ruled || {}).stands || {})) out.push({ key: 'rule/' + k, id, x, y, o });
    if (world.top) for (const e of world.E) if (e.kind === 'landmark') { const row = pastimeOf(world, e); if (row && row.do === 'leave' && sv.flags['did_' + e.id]) out.push({ key: 'left/' + e.id, id: row.piece, x: row.to[0], y: row.to[1] }); }
    if (home || world.tract) for (const [piece, p] of Object.entries(home ? PIECES : { dome: PIECES.dome })) for (const i in (home ? sv : fieldOf(world))[p.at]) { const x = i % MW, y = (i / MW) | 0, key = p.at + i; if (p.at === 'domes') for (let n = 0; n < 4; n++) out.push({ key: key + '/' + n, id: 'dome', x: x + (n & 1 ? 1 : -1), y: y + (n & 2 ? 1 : -1), o: { kind: n } }); else out.push({ key, id: piece, x, y }); }
    return out;
  }
  // The land says what is in the way, and each thing knows the ground it takes.
  function settleLand(world) {
    const { plan } = world.room, rows = onLand(world), at = plan.place(rows, world.tract || atHome(world) ? fieldOf(world).tilled.map(i => [i % MW, (i / MW) | 0]) : []), sol = world.solid; world.dig = null; world.doors = []; for (const { e, key } of rows) if (e) { const t = at.get(key); e.box = t.box; e.door = t.door; if (e.kind === 'bldg' && hasRoom(world, e)) world.doors.push([e, TownRooms.door(e, turnOf(e), t.P.gate)]); }
    if (!world.host) for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) sol[idx(x, y)] = +plan.solid(x, y);
  }
  const doorOf = e => e.door || [e.tx, e.ty + 1];                       // the tile before a building
  // On landing, once everything of today's map is there. A save that comes here for the first time finds what it knew on the new maps as well.
  function openAreas(top) {
    const L = LandAreas.WORLDS[top.key]; if (!L || !RoomRig.available()) return; const { sv } = top, home = L.areas[L.home], A = top.areas = { L, away: {}, aside: [], maps: {}, tracts: {}, worlds: new Map(), next: null };
    const fresh = sv.lay !== L.lay, met = fresh && !top.fresh ? top.E.filter(e => e.tx != null && foundOut(top, e)) : []; if (!sv.areas || typeof sv.areas !== 'object' || Array.isArray(sv.areas)) sv.areas = {};
    scatter(top); A.L = LandCaves.join(L, top.key, [...top.E, ...Object.values(A.away).flat()].filter(e => e.kind === 'door' && e.ikind).map(e => { const [q] = LandAreas.stand(e, top.def.set, { ...e.turned }), [x, y] = e.here || [e.tx, e.ty]; return { id: e.id, ikind: e.ikind, area: e.area || L.home, x: q.x, y: q.y, piece: q.id, turn: q.o.turn, seed: digSeed(top.def, x, y) }; }), mulberry); A.maps[L.home] = top; for (const id in L.areas) if (id !== L.home) mapOf(top, id);
    const plan = LandRig.plan(defOf(top, L.home), onLand(top)); for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) { const i = idx(x, y), wet = plan.ground(x, y) === 'water'; if (wet !== (top.ground[i] === G.WATER)) top.ground[i] = wet ? G.WATER : G.GRASS; }
    Object.assign(top, { room: { b: null, area: L.home, plan, x: 0, y: 0, pics: landPics(plan) }, fill: '#0b0c09' }); layFinds(top, L.home, plan, top.ground, top.E, top.byId); claimHome(top); rebuildSolid(top); landLife(top);
    for (const n of top.npcs.slice()) for (const id in L.areas) if (L.areas[id].spots && L.areas[id].spots[n.def.slot]) { n.area = id; n.def = Object.assign({}, n.def, { spots: L.areas[id].spots[n.def.slot] }); const [x, y] = n.def.spots[0]; Object.assign(n, { x: (x + 0.5) * T, y: (y + 0.9) * T, in: null }); if (id === L.home) continue; top.npcs.splice(top.npcs.indexOf(n), 1); top.E.splice(top.E.indexOf(n), 1); (A.folk = A.folk || []).push(n); }
    if (fresh) { for (const e of met) for (const id in A.away) if (A.away[id].includes(e)) lightUp(top, id, e.tx, e.ty); sv.lay = L.lay; }
  }
  // What is known of an area's land; the home area's is the world's own.
  function mapOf(top, id) {
    const M = top.areas.maps; if (M[id]) return M[id]; const d = defOf(top, id), cw = Math.ceil(d.w / CELL), ch = Math.ceil(d.h / CELL), was = (top.sv.areas[id] || {}).seen, m = M[id] = { cw, ch, seen: new Uint8Array(cw * ch), seenN: 0, fleeting: !!d.fleeting && !(top.sv.areas[id] || {}).claimed };
    if (typeof was === 'string' && was.length === Math.ceil(m.seen.length / 4) && /^[0-9a-f]+$/.test(was)) for (let i = 0; i < m.seen.length; i++) if (parseInt(was[i >> 2], 16) >> (i & 3) & 1) { m.seen[i] = 1; m.seenN++; } return m;
  }
  function lightUp(top, id, tx, ty) { const d = defOf(top, id), size = [MW, MH], m = mapOf(top, id); [MW, MH] = [d.w, d.h]; see(Object.assign(Object.create(top), m, { room: { area: id }, top }), tx, ty, SIGHT); m.seenN = m.seen.reduce((a, b) => a + b, 0); [MW, MH] = size; }
  // What an area's own data lays out to be found, read or worked at: each is a thing of the world like any other.
  function layFinds(top, id, plan, ground, E, byId) {
    for (const t of plan.finds) { if (plan.def.own && t.o.find.kind === 'node' && top.farmable[idx(t.x0, t.y0)]) continue;   // the old fields and bought plots are cleared
      const name = t.o.find.id || 'f_' + id + '_' + t.x0 + '_' + t.y0, e = { id: name, look: t, tx: t.x0, ty: t.y0, solid: true, opened: !!top.sv.flags[name], ...t.o.find, x: t.at.x, y: t.at.y }; if (e.kind === 'thing') e.seats = [0, 1].map(i => t.o.turn ? [t.x0 + 1, t.y0 + i] : [t.x0 + i, t.y0 + 1]);   // the tiles before a bench
      if (t.o.find.kind !== 'node' || !plan.def.sites && !plan.def.own) ground[idx(t.x0, t.y0)] = G.PATH; E.push(e); byId[name] = e; }
  }
  // Small life over an area, in the picture's own px. It settles where nothing stands, nor stands in front: a crown four tiles nearer still covers the spot.
  function landLife(world) {
    const { plan } = world.room, C = Ambient.TILE, { w, h } = plan;
    world.folk = [world.player, ...world.npcs].map(who => ({ who, x: 0, y: 0, dir: 0 }));
    world.life = Ambient.start(world.key, { seed: world.def.seed, plants: false, lamps: [], ground: (cx, cy) => {
      const p = plan.spot((cx + 0.5) * C, (cy + 0.5) * C), x = Math.floor(p.x / T), y = Math.floor(p.y / T); if (x < 0 || y < 0 || x + 4 >= w || y + 4 >= h) return 'solid';
      const kind = LIFE_GROUND[world.ground[y * w + x]] || 'solid'; if (kind !== 'wet') for (let k = 0; k < 5; k++) if (world.solid[(y + k) * w + x + k]) return 'solid'; return kind;
    } });
  }
  // An area other than home, on its plan. Its people and the things that moved there are always the same ones.
  function areaWorld(top, id, plan) {
    const A = top.areas, def = plan.def, size = [MW, MH]; [MW, MH] = [plan.w, plan.h]; const byId = Object.create(top.byId), E = (A.away[id] || []).slice(), npcs = (A.folk || []).filter(n => n.area === id), KIND = { grass: G.GRASS, water: G.WATER }, ground = new Uint8Array(MW * MH);
    for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) { const k = plan.ground(x, y); ground[idx(x, y)] = k !== 'water' && !plan.bare(x, y) ? G.WALL : k in KIND ? KIND[k] : k === 'stone' ? G.PATH : G.ROAD; }
    layFinds(top, id, plan, ground, E, byId);
    const m = mapOf(top, id), K = def.below || CAVES.KINDS[def.ikind], world = Object.assign(Object.create(top), { top, tract: tractOf(top, id), met: LandWilds.met(def, top.sv.day, top.sv.areas[id]), plan: { ...top.plan, size: [MW, MH] }, ground, reserved: new Uint8Array(MW * MH), farmable: new Uint8Array(MW * MH), E: [...E, ...npcs, top.player], npcs, animals: null, pen: null, plots: [], marks: E.filter(e => e.kind === 'landmark'), byId, cw: m.cw, ch: m.ch, seen: m.seen, seenN: m.seenN, trails: [], rig: null, vault: null, scene: null, staticSorted: null, models: [],
      dlg: null, journal: null, bigMap: false, card: null, tip: null, near: null, hint: null, trip: null, sculpt: false, held: 0, lookAt: -1, lookX: 0, lookY: 0, fade: 0, fadeDir: 0, afterFade: null, calm: false, messy: 0, room: { b: null, area: id, plan, x: 0, y: 0, pics: landPics(plan) } }, def.ikind && { interior: K, ikind: def.ikind, def: indoorsOf(top.def, K), life: null, ...(def.vault ? { vault: { x: LandVault.MID[0] * T, y: LandVault.MID[1] * T, flat: 1, turn: 0, pics: {}, end: null, panel: def.panel } } : null) });
    if (def.vault) { const [x, y] = LandVault.MID, e = byId.ring = { id: 'ring', kind: 'ring', name: LandmarkRig.RELIC[top.key].name, x: x * T, y: y * T, tx: x, ty: y, box: { x0: (x - 0.8) * T, y0: (y - 0.8) * T, x1: (x + 0.8) * T, y1: (y + 0.8) * T, high: 1.6 } }; world.E.push(e); }
    rebuildSolid(world); if (!def.ikind) landLife(world); clearSpots(world); settleFolk(world); [MW, MH] = size; return world;
  }

  // ── land of one's own ──
  // What the player has done to an area lies in its tract (land_build.js); here it becomes things to see, walk round and use, and is
  // paid for. A thing built has built: its row there, and lives in byId as b_<area>_<x>_<y>.
  const { THINGS, LAND, TABS } = BUILDINGS, tractOf = (top, id) => { const A = top.areas; return A.tracts[id] = A.tracts[id] || LandBuild.open(defOf(top, id), top.sv.areas[id] || {}, sp => SEEDS[sp] && SEEDS[sp].days); };
  const ownLand = world => !!world.tract && !!world.tract.rec.claimed, notYours = world => !!world.tract && world.tract.wild && !world.tract.rec.claimed;
  const surveyOf = world => LandBuild.survey(world.tract, world.room.plan, world.sv.day), nameOfThing = r => r.site != null ? 'Power station' : THINGS[r.id].name.split(',')[0];
  function standTract(world) {
    const t = world.tract, id = world.room.area, was = Object.assign({}, world.byId), now = [], N = surveyOf(world), put = (key, e) => { const old = was[key]; e = old && old.built && e.built && old.turned.piece === e.turned.piece && old.built.row === e.built.row ? Object.assign(old, { built: e.built }) : { id: key, h: 60, ...e }; now.push(e); world.byId[key] = e; };
    for (const r of N.things) { const P = r.P, D = THINGS[r.id] || {}, used = r.site != null || D.homes || D.stores || D.gathers; put('b_' + id + '_' + r.key, { ...(r.tree ? { kind: 'node', node: 'tree', name: 'Tree' } : { kind: used ? 'bldg' : 'prop', use: used ? 'built' : null, name: nameOfThing(r) }), built: r, tx: r.x, ty: r.y, x: (r.x + 0.5) * T, y: (r.y + (P.mid ? 0.5 : 1)) * T, solid: !P.walk, turned: { piece: r.piece, turn: r.turn } }); }
    t.bare.sites.forEach((q, n) => { if (!(t.rec.stations || []).includes(n)) for (const x of [q.x0, q.x1 - 1]) for (const y of [q.y0, q.y1 - 1]) if (!N.nodes.some(k => k.x0 === x && k.y0 === y)) put('peg_' + x + '_' + y, { kind: 'prop', built: { row: null }, tx: x, ty: y, x: (x + 0.5) * T, y: (y + 0.5) * T, turned: { piece: 'peg' } }); });
    const gone = e => e.built ? !now.includes(e) : e.look && e.kind === 'node' && t.gone.has(idx(e.tx, e.ty)); for (const e of world.E) if (gone(e)) delete world.byId[e.id];
    world.E = [...world.E.filter(e => !e.built && !gone(e)), ...now]; world.staticSorted = null; const dug = new Set(t.tilled);
    for (let i = 0; i < world.ground.length; i++) { if (dug.has(i)) world.ground[i] = G.SOIL; else if (world.ground[i] === G.SOIL) world.ground[i] = G.GRASS; world.farmable[i] = +(ownLand(world) && (dug.has(i) || N.kind[i] === LandBuild.FREE)); }
  }
  // The animals of every barn go about in front of it, on whatever is free.
  function settleHerds(world) {
    const all = []; for (const r of surveyOf(world).things) if (r.row && THINGS[r.id].herd) {
      const box = [Math.max(1, r.x - 4) * T, Math.max(1, r.y - 3) * T, Math.min(MW - 1, r.x + 6) * T, Math.min(MH - 1, r.y + 6) * T], barn = world.byId['b_' + world.room.area + '_' + r.key];
      r.row[4].forEach((a, k) => {
        const id = 'animal_' + r.key + '_' + k, old = world.byId[id], n = old && old.a === a ? old : { id, kind: 'animal', use: 'barn', a, name: a.name, x: 0, y: 0, w: 60, h: 62, heading: k * 1.7, wait: 1 + k * 1.5, to: null, eat: true, glad: 0 }; Object.assign(n, { barn, pen: { box, gap: 54 } });
        if (!n.x || world.solid[idx(Math.floor(n.x / T), Math.floor(n.y / T))]) { const [x, y] = nearestOpen(world, r.door[0] + k % 2 * 2 - 1, r.door[1] + 1 + (k >> 1)); Object.assign(n, { x: (x + 0.5) * T, y: (y + 0.5) * T, to: null }); } all.push(n); world.byId[id] = n; });
    }
    for (const e of world.E) if (e.kind === 'animal' && !all.includes(e)) delete world.byId[e.id]; world.E = [...world.E.filter(e => e.kind !== 'animal'), ...all]; world.animals = all;
  }
  // Dawn in an area that is not looked at: collectors, then the milk. How many crops came in.
  function harvestLand(t, day) { const n = LandBuild.gather(t, c => ripe(c) ? SEEDS[c.sp].n : 0); for (const q of t.rec.built) if (THINGS[q[0]] && THINGS[q[0]].herd) milk(q[4], day); LandBuild.keep(t); return n; }
  const claims = s => Object.values(s.overworld).reduce((n, sv) => n + Object.values(sv.areas || {}).filter(a => a && a.claimed).length, 0), worldsOwn = k => k === 'credits' ? '◈' : ' ' + GOODS[k].name.toLowerCase();
  const costOf = p => { const c = { credits: p.gold || 0 }; for (const k of ['wood', 'stone', 'ore', 'crystal']) if (p[k]) c[k] = p[k]; return c; }, priced = c => Object.keys(c).filter(k => c[k]).map(k => c[k] + worldsOwn(k)).join(', ');
  function openDeed(world, s) {
    const t = world.tract, { name } = world.room.plan.def, seen = Math.floor(100 * world.seenN / world.seen.length), need = Math.round(LAND.explored * 100), cost = costOf(LAND.deed(claims(s))), close = ['Close', null];
    if (ownLand(world)) return openDialog(world, { name, text: 'This land is yours. ' + powerText(t) + ' Fell its trees and break its rocks for wood and stone.', choices: [['Build', () => openBuild(world, s)], close] });
    if (seen < need) return openDialog(world, { name: name + ' · for sale', text: 'Nobody works this land. Its deed is ' + cost.credits + '◈, once you know what you buy: you have seen ' + seen + ' of 100 parts, and it takes ' + need + '.', choices: [close] });
    openDialog(world, { name: name + ' · for sale', text: 'Nobody works this land. With the deed its woods and rocks are yours to clear, and there are ' + t.def.sites.length + ' places for a power station.', choices: [['Buy the deed (' + cost.credits + '◈)', () => {
      if (missing(world, s, cost).length) { say('Not enough credits.', '#ff9a3c'); return; } pay(world, s, cost); const { areas } = world.sv; LandBuild.claim(t, areas[world.room.area] = areas[world.room.area] || {}); const m = world.areas.maps[world.room.area]; if (m.fleeting) { m.fleeting = false; t.rec.seen = hexOf(m.seen); } world.met = null; rebuildSolid(world); sfx('ow_quest'); world.card = { text: name, sub: 'This land is yours. Clear a site and build a power station first.', t: 3.2 }; }], ['Not yet', null]] });
  }
  const powerText = t => { const { have, used } = LandBuild.power(t); return have ? used + ' of ' + have + ' power in use.' : 'There is no power here yet.'; };
  function useBuilt(world, s, e) {
    const r = e.built, D = THINGS[r.id], build = ['Build', () => openBuild(world, s)], close = ['Close', null]; if (D && D.stores) return openBarn(world, s, e);
    openDialog(world, { name: e.name, text: r.site != null ? 'It gives ' + LAND.power + ' power. ' + powerText(world.tract) : D.gathers ? 'At dawn it brings the ripe crops of up to ' + D.gathers + ' beds, ' + D.reach + ' tiles round it, to the barn.' + (LandBuild.stored(world.tract) ? '' : ' There is no barn here yet, so they wait on their beds.') : D.about, choices: [build, close] });
  }

  // ── the build screen ──
  // w.build: { tab, pick: a thing or the number of a site, at: [x, y] or null, turn, sel: what is chosen to go, tear: waiting for it, look: the middle of the
  // view, zoom, scroll }. It has a zoom of its own, so the player's own is as it was when it closes. The hero and the clock wait.
  function openBuild(world, s) {
    const p = world.player; landWork(world); Object.assign(p, { path: null, act: null, queue: null, work: null, vx: 0, vy: 0 }); world.dlg = null; world.near = null; ui = null; cam.quick = true; sfx('ow_ui');
    world.build = { s, tab: (world.tract.rec.stations || []).length ? 'farm' : 'power', pick: null, at: null, turn: 0, sel: null, look: { x: p.x, y: p.y }, zoom: endsOf(VIEWS.land)[0], scroll: 0 };
  }
  const heroTile = world => [Math.floor(world.player.x / T), Math.floor(world.player.y / T)];
  // Whether the thing in hand may stand where it is, and why not: power first, then the place, then what is in the bag.
  function weigh(world) {
    const b = world.build, t = world.tract; if (b.pick == null) return null; const no = LandBuild.lacks(t, b.pick), cost = costOf(LandBuild.price(t, b.pick)), f = b.at && LandBuild.fits(t, world.room.plan, world.sv.day, b.pick, ...b.at, b.turn, heroTile(world)), poor = wanting(world, b.s, cost);
    return { cost, f, no: no || f && f.why || (poor ? poor + ' needed' : null) };
  }
  function choose(world, pick) {
    const b = world.build, site = typeof pick === 'number', t = world.tract; Object.assign(b, { pick, sel: null, tear: false }); if (site) { const q = t.bare.sites[pick]; b.at = t.def.sites[pick].at; b.turn = q.q; b.look = { x: (q.x0 + q.x1) / 2 * T, y: (q.y0 + q.y1) / 2 * T }; if (t.rec.stations.includes(pick)) { b.sel = surveyOf(world).things.find(r => r.site === pick); b.pick = null; } }
    else { b.at = b.at || [Math.floor(b.look.x / T), Math.floor(b.look.y / T)]; }
  }
  // Something set where the hero stands: he is beside it, on ground that leads somewhere.
  function makeRoom(world) { const p = world.player, N = surveyOf(world), [x, y] = heroTile(world); if (!N.shut[idx(x, y)] && N.reach[idx(x, y)]) return; let best = -1, bd = 1e9; N.reach.forEach((on, i) => { const d = Math.hypot(i % MW - x, ((i / MW) | 0) - y); if (on && d < bd) { bd = d; best = i; } }); if (N.shut[idx(x, y)] && best >= 0) Object.assign(p, { x: (best % MW + 0.5) * T, y: (((best / MW) | 0) + 0.5) * T, vx: 0, vy: 0 }); }
  function placeIt(world) {
    const b = world.build, k = weigh(world), D = THINGS[b.pick] || {}; if (!k) return; if (k.no || !k.f) { sfx('ow_ui'); return; } const A = ANIMALS[world.key];
    pay(world, b.s, k.cost); LandBuild.put(world.tract, world.room.plan, world.sv.day, b.pick, ...b.at, b.turn, D.grows ? world.sv.day : D.herd ? A.names.slice(0, D.herd).map(name => ({ name, fed: 0, due: 0, ready: 0, love: 0 })) : null);
    rebuildSolid(world); makeRoom(world); sfx('ow_plant'); burst((b.at[0] + 0.5) * T, (b.at[1] + 0.5) * T, '#ffd98a', 10); b.at = null; if (typeof b.pick === 'number') b.pick = null;
  }
  function tearIt(world) {
    const b = world.build, t = world.tract, sv = world.sv; if (!b.sel) { Object.assign(b, { pick: null, at: null, tear: true }); return; } if (LandBuild.hold(t, b.sel)) { sfx('ow_ui'); return; }
    for (const i of b.sel.beds || []) { const c = t.crops[i]; if (c && ripe(c)) inv(sv, c.sp, SEEDS[c.sp].n); else if (c) b.s.seedBag[c.sp] = (b.s.seedBag[c.sp] | 0) + 1; }
    if (b.sel.row && b.sel.row[4] && b.sel.row[4].length) inv(sv, ANIMALS[world.key].good, b.sel.row[4].reduce((n, a) => n + a.ready, 0));
    const { back, store } = LandBuild.take(t, b.sel); for (const k in back) if (k === 'gold') b.s.credits += back.gold; else inv(sv, k, back[k]); for (const k in store) inv(sv, k, store[k]); b.sel = null; rebuildSolid(world); makeRoom(world); sfx('ow_fall');
  }
  // A tap on the land: the thing in hand goes there; with nothing in hand, what stands there is chosen.
  function point(x, y) {
    const b = w.build, tx = Math.floor(x / T), ty = Math.floor(y / T); if (!inMap(tx, ty)) return; if (b.pick != null && typeof b.pick !== 'number') { b.at = [tx, ty]; return; }
    const N = surveyOf(w), r = N.things.find(q => !q.tree && tx >= q.x0 && tx < q.x1 && ty >= q.y0 && ty < q.y1), n = w.tract.bare.sites.findIndex(q => tx >= q.x0 && tx < q.x1 && ty >= q.y0 && ty < q.y1), beds = w.tract.tilled.filter(i => Math.abs(i % MW - tx) < 2 && Math.abs(((i / MW) | 0) - ty) < 2);
    if (r) Object.assign(b, { sel: r, pick: null, at: null }); else if (n >= 0) { b.tab = 'power'; choose(w, n); } else Object.assign(b, { sel: w.ground[idx(tx, ty)] === G.SOIL ? { beds } : null, pick: null, at: null });
  }
  // What a finger that goes along moves: the thing in hand if it is on it, else the land. (dx, dy) => ..., logical px from where it came down
  function grip(tx, ty) {
    const b = w.build, k = weigh(w), { view } = w.room.plan, { x, y } = b.look, from = b.at, on = typeof b.pick === 'string' && k.f && k.f.tiles.includes(idx(tx, ty)), floor = (dx, dy) => view.from(dx / cam.z, dy / cam.z);
    return on ? (dx, dy) => { const d = floor(dx, dy); b.at = [clamp(from[0] + Math.round(d.x / T), 0, MW - 1), clamp(from[1] + Math.round(d.y / T), 0, MH - 1)]; } : (dx, dy) => { const d = floor(dx, dy); b.look = { x: clamp(x - d.x, 0, MW * T), y: clamp(y - d.y, 0, MH * T) }; cam.quick = true; };
  }
  const tilesPath = list => { const g = new Path2D(); for (const i of list) tilePath(g, i, 2); return g; };
  function drawPlan(g) {
    const b = w.build, N = surveyOf(w), k = weigh(w), { plan } = w.room, r = b.sel && (b.sel.beds || b.sel); if (b.gridOf !== N) { b.gridOf = N; b.grid = new Path2D(); N.kind.forEach((v, i) => { if (v === LandBuild.FREE || v === LandBuild.BED) tilePath(b.grid, i, 0); }); }
    const m = { grid: b.grid, edge: r && tilesPath(b.sel.beds || range(r.x0, r.x1).flatMap(x => range(r.y0, r.y1).map(y => idx(x, y)))) }; if (k && k.f) {
      const q = k.f.thing, i = k.f.tiles, mid = q ? { x: (q.x0 + q.x1) / 2 * T, y: (q.y0 + q.y1) / 2 * T } : { x: (b.at[0] + 0.5) * T, y: (b.at[1] + 0.5) * T }, at = drawnAt(mid), pic = q && LandRig.picture(q.id, 0, q.q, plan.def.world, picScale() * plan.zoom);
      Object.assign(m, { tiles: tilesPath(i), ok: !k.no, name: nameOfThing(typeof b.pick === 'number' ? { site: b.pick } : { id: b.pick }).toUpperCase(), size: far(), at: { x: at.x, y: at.y - (q ? q.box.high * 34 + 16 : 44) }, picture: pic && (g => { const p = plan.view.to(q.at.x, q.at.y, q.box.lift); pic.draw(g, p.x, p.y); }) }); }
    BuildScreen.land(g, m);
  }
  const range = (a, b) => Array.from({ length: b - a }, (_, i) => a + i), KINDS = Object.keys(TABS).filter(k => k === 'power' || Object.values(THINGS).some(D => D.tab === k));
  function drawBuild(g, s) {
    const b = w.build, t = w.tract, P = LandBuild.power(t), k = weigh(w), sel = b.sel, W = CONFIG.W, H = CONFIG.H, built = t.rec.stations;
    const row = (pick, name, draw) => { const cost = costOf(LandBuild.price(t, pick)), done = built.includes(pick); return { name, draw, on: b.pick === pick || sel && sel.site === pick && done, short: draw > P.have - P.used, run: () => choose(w, pick), cost: done ? [['built', true]] : Object.keys(cost).filter((k, i) => !i || cost[k]).map(k => [k === 'credits' ? (cost[k] ? cost[k] + 'cr' : 'free') : GOODS[k].name.toLowerCase() + ' ' + cost[k], owned(w, s, k) >= cost[k]]) }; };
    const rows = b.tab === 'power' ? t.def.sites.map((q, n) => row(n, q.name, -LAND.power)) : Object.keys(THINGS).filter(id => THINGS[id].tab === b.tab).map(id => row(id, THINGS[id].name.split(',')[0], THINGS[id].draw));
    let say, bad = false; if (sel) { const why = LandBuild.hold(t, sel), back = sel.beds ? 'every seed, or its crop if it is ripe' : priced(costOf(LandBuild.worth(t, sel))) || 'nothing'; bad = !!why; say = why ? '⚠ ' + why : (sel.beds ? 'These beds' : nameOfThing(sel)) + ': tearing down brings back ' + back + '.'; }
    else if (k && k.no) { bad = true; say = '⚠ ' + k.no; } else if (k) say = !b.at ? 'Tap where the next one goes.' : THINGS[b.pick] ? THINGS[b.pick].name + '. It fits here: drag it, turn it, or place it.' : 'The site is clear: a station here gives ' + LAND.power + ' power.';
    else say = b.tear ? 'Tap what should go.' : 'Pick what to build, or tap what stands here.'; const gold = '#ffd98a', pale = '#f0eadb', off = '#6b7280';
    ui = { rects: [] }; const purse = '◈ ' + (s.credits | 0); g.font = 'bold 13px sans-serif'; const pw = Math.ceil(g.measureText(purse).width) + 24; pill(g, W - 12 - pw, 12, pw, 28, purse, '#ffd24a'); wristButton(g, W - 12 - pw);
    const { list, panel, scroll } = BuildScreen.panel(g, { W, H, title: w.def.name + ' · ' + w.room.plan.def.name, power: P, stations: [built.length, t.def.sites.length], tabs: KINDS.map(id => [id, TABS[id], () => Object.assign(b, { tab: id, scroll: 0 })]), tab: b.tab, rows, scroll: b.scroll, say, bad, keys: [['Turn', () => { if (typeof b.pick === 'string') b.turn = 1 - b.turn; }, typeof b.pick === 'string' ? pale : off], ['Tear down', () => tearIt(w), sel && !bad || b.tear ? '#ff9a7a' : pale], ['Place', () => placeIt(w), k && k.f && !k.no ? '#9fd36a' : off], ['Done', () => { w.build = null; ui = null; cam.quick = true; }, gold]] },
      { pill, button, target: r => ui.rects.push(r), wrap: wrapText }); Object.assign(ui, { list, panel }); b.scroll = scroll; drawZoom(g);
  }

  // ── from one area into the next ──
  // One walks through a way: a short dark, and the same step goes on in the other area at the same place across the way. The way one came
  // by stays shut until one has left it or let go of the stick, so nobody is thrown back.
  const SWIFT = 12, NEARER = 6, SOON = 18, ROUGH = 0.6;                // fades a second; tiles a second way must be nearer before it is made ready instead; how near a way must be for the ground behind it to be painted, and how finely: it gets sharp as one walks in
  const beyond = ([x0, y0, x1, y1], x, y) => Math.hypot(Math.max(x0 - x, x - x1 - 1, 0), Math.max(y0 - y, y - y1 - 1, 0));   // tiles from a way
  // Into a building: its room is made ready while one comes to its door, not to whoever only passes, and whoever pushes on against the open door is in.
  const PUSH = 0.12, NEXT = 7, BY = 2.5, ROOMY = 4;                    // s one has to push on; from how far a room is made ready, tiles, for whoever is on the way to it and for anybody; and for how many ms of a frame
  function tickDoors(dt, steered) {
    const p = w.player; let near = null; for (const [b, d] of w.doors || []) { const q = HallRig.before(d, p.x / T, p.y / T, p.vx, p.vy); if (q.far < (near ? near.far : p.act && p.act.ent === b ? NEXT : BY)) near = { b, ...q }; }
    if (!near || w.fadeDir || w.dlg || w.scene) { w.pushed = 0; if (!near && w.ahead && !w.fadeDir) { w.ahead = null; RoomRig.forget(); } return false; }
    w.pushed = steered && near.into ? (w.pushed || 0) + dt : 0; if (w.pushed > PUSH) { w.pushed = 0; enterInterior(w, w.state, near.b); return true; }
    if (w.sculpt || !rigged()) return false; if (!idle || near.b.id === 'farmhouse' && !scouted(w, spare(ROOMY * idle) - 4)) return true; const id = roomNow(w, near.b); if (w.ahead !== id) { HallRig.keep([w.ahead = id]); return true; }   // to say what is in it is enough for one tick
    return !!(RoomRig.prepareStep(id, w.key, picScale(), spare(ROOMY * idle)) || CharRig.prepareStep(looksIn(w, near.b), spare(ROOMY * idle)));
  }
  function tickWays(steered, busy) {
    const p = w.player, { ways = {} } = w.room.plan.def, x = p.x / T, y = p.y / T, id = Object.keys(ways).find(k => !ways[k].asks && beyond(ways[k].at, x, y) <= 0);
    if (w.shut && (!ways[w.shut] || beyond(ways[w.shut].at, x, y) > 1.5 || !(steered || p.path))) w.shut = null;
    if (id && id !== w.shut && !w.fadeDir && !w.dlg && !w.scene) goThrough(id); else if (!id && !w.fadeDir && !busy && idle && !HallLight.warm() && ((topOf(w).areas.next || {}).soon || !tickFolk(spare(3 * idle)))) tickAhead(spare(5 * idle));
  }
  const wayOf = (world, e) => areaOf(world) && (world.room.plan.def.ways || {})[e.id];
  function goThrough(id) { const from = w; Object.assign(w, { fade: 0, fadeDir: 1, swift: true, fadeMsg: '', afterFade: () => pass(from, from.room.plan.def.ways[id]) }); }
  // Whoever is met behind the doors of this area is sculpted, as long as no other area is near. True while somebody is left.
  function tickFolk(ms) { return rigged() && !w.sculpt && !!w.doors && !!w.doors.length && CharRig.prepareStep(w.doors.flatMap(([b]) => looksIn(w, b)), ms) > 0; }
  // The area behind the way that is nearest, or the one the hero is on the way to, is laid out and painted a few ms at a time.
  function tickAhead(ms) {
    const top = topOf(w), A = top.areas, q = w.room, { ways = {} } = q.plan.def, p = w.player, far = k => beyond(ways[k].at, p.x / T, p.y / T), ids = Object.keys(ways); if (!ids.length || !q.pics.r || w.sculpt) return;
    const now = A.next && ways[A.next.way] ? A.next.way : null; let best = w.trip ? LandAreas.way(A.L, q.area, w.trip.area, id => visited(top, id), top.sv) : ids.reduce((a, b) => far(b) < far(a) ? b : a); if (!best) return; if (now && !w.trip && far(best) > far(now) - NEARER) best = now;
    if (best !== now || A.next.id !== ways[best].to) { const id = ways[best].to, old = id === A.L.home ? top : A.worlds.get(id); A.next = { id, way: best, plan: old && old.room.plan }; for (const k of [...A.worlds.keys()]) if (k !== id && k !== q.area && k !== A.L.home) leaveBehind(A, k); LandRig.forget(q.plan, ...(A.next.plan ? [A.next.plan] : [])); }
    const N = A.next, soon = far(best) < SOON + (N.soon ? 5 : 0); if (N.soon !== soon) { N.soon = soon; N.ready = false; const r = !soon && N.plan && LandRig.ready(N.plan); if (r) r.shrink(0, 0, 0, 0); } if (N.ready) return; const t0 = performance.now(), late = () => performance.now() - t0 > ms;
    if (!N.plan) { N.run = N.run || LandRig.planning(defOf(top, N.id), standingAway(top, N.id)); do { const r = N.run.next(); if (r.done) { N.plan = r.value; N.run = null; } } while (!N.plan && !late()); return; }
    if (N.id !== A.L.home && !A.worlds.has(N.id)) { if (ms < 4 * idle && (N.wait = (N.wait || 0) + 1) < 20) return; A.worlds.set(N.id, areaWorld(top, N.id, N.plan)); return; }
    const k = Math.min(1, closer(N.plan)), z = N.plan.zoom * k, [ax, ay] = N.plan.def.ways[ways[N.way].into].out; if (!rigged() || !LandRig.prepareStep(N.plan, picScale() * N.plan.zoom, ms, soon ? CONFIG.W / z : 0, CONFIG.H / z, { x: ax, y: ay }, k * ROUGH)) N.ready = true;
  }
  // Out of reach: what can be made again goes, so that a long walk weighs no more than a short one.
  function leaveBehind(A, id) { A.worlds.delete(id); const t = A.tracts[id]; if (t && !t.rec.claimed) delete A.tracts[id]; else if (t) t.bare = t.now = null; for (const k in A.maps) if (k !== A.L.home && !A.worlds.has(k)) Object.assign(A.maps[k], { chart: null, chartOf: null, mask: null, maskOf: null }); }
  const visited = (top, id) => id === top.areas.L.home || mapOf(top, id).seenN > 0;
  const standingAway = (top, id) => { const d = defOf(top, id), size = [MW, MH]; [MW, MH] = [d.w, d.h]; const out = onLand({ top, E: top.areas.away[id] || [], def: top.def, sv: top.sv }); [MW, MH] = size; return out; };
  // way: the one that is walked, or null to be put down anywhere.
  function pass(from, way, to = way.to) {
    const top = topOf(from), A = top.areas, p = from.player, hold = ptr; let next = to === A.L.home ? top : A.worlds.get(to); if (!next) A.worlds.set(to, next = areaWorld(top, to, A.next && A.next.id === to && A.next.plan || LandRig.plan(defOf(top, to), standingAway(top, to))));
    const { plan } = next.room, z = plan.zoom * Math.min(1, closer(plan)), back = way && plan.def.ways[way.into], trip = from.trip, first = !visited(top, to);
    if (way) {   // as far to the side as one was in the way out
      const [x0, y0, x1, y1] = way.at, [u0, v0, u1, v1] = back.at, wide = u1 - u0 > v1 - v0, half = (wide ? u1 - u0 : v1 - v0) / 2, side = clamp(x1 - x0 > y1 - y0 ? p.x / T - (x0 + x1 + 1) / 2 : p.y / T - (y0 + y1 + 1) / 2, -half, half), [x, y] = back.out;
      p.x = (x + 0.5 + (wide ? side : 0)) * T; p.y = (y + 0.5 + (wide ? 0 : side)) * T; if (plan.solid(Math.floor(p.x / T), Math.floor(p.y / T))) { p.x = (x + 0.5) * T; p.y = (y + 0.5) * T; }
    }
    Object.assign(p, { path: null, act: null, queue: null, freeing: false }); from.fade = from.fadeDir = 0; from.swift = false; from.trip = null; const { dayT, seedSel, lookX, lookY } = from;
    switchWorld(next); Object.assign(next, { dayT, seedSel, lookX, lookY, fade: 1, fadeDir: -1, fadeMsg: '', swift: true, shut: way ? way.into : null, trip, near: null }); ptr = hold; if (next.top) tool = 'hand';
    if (next.top) next.met = LandWilds.met(plan.def, top.sv.day, top.sv.areas[to]); rebuildSolid(next); settleFolk(next); const r = LandRig.ready(plan), was = LandRig.ready(from.room.plan); if (r) { next.room.pics.r = r; next.sculpt = next.npcs.some(n => !CharRig.ready(n.look)); } else { next.room.pics = landPics(plan); addJob(next, next.room.pics.job); }
    if (next.vault) for (const job of LandVault.jobs(plan, next.key)) addJob(next, q => job(q * plan.zoom)); if (next.interior && from.interior !== next.interior) greet(next, topOf(next).state);
    LandRig.forget(plan, ...(way ? [from.room.plan] : [])); if (was && way) was.shrink(0, 0, 0, 0); if (from !== top) A.worlds.set(from.room.area, from); A.next = way && was ? { id: from.room.area, way: way.into, plan: from.room.plan, ready: false, soon: true } : null;
    cam.z = zoomTgt = zoomOf(next.room); cam.x = roomCamX(0); cam.y = roomCam(); if (first && plan.def.name) next.card = { text: plan.def.name, sub: plan.def.about || '', t: 3.2 }; if (trip) nextLeg(next);
  }
  // Puts the hero on a tile of an area at once (harness only).
  function goArea(id, x, y) { const p = w.player; if (id !== areaOf(w)) pass(w, null, id); Object.assign(p, { x: (x + 0.5) * T, y: (y + 0.5) * T, path: null }); cam.x = roomCamX(0); cam.y = roomCam(); w.shut = null; }
  // A walk to a place in another area: to the way there, through it, and on.
  // The way out of here that leads to another area. Looked for once, however far that is.
  const leadsTo = (world, to) => { const q = world.leads, at = world.room.area; return (q && q.at === at && q.to === to ? q : world.leads = { at, to, id: LandAreas.way(world.areas.L, world.room.area, to, undefined, world.sv) }).id; };
  function setOut(world, s, area, tx, ty) {
    const top = topOf(world), inside = [(tx + 0.5) * T, (ty + 0.5) * T]; if (area === world.room.area) { world.trip = null; return orderAction(world, s, { type: 'walk', x: inside[0], y: inside[1], goal: { tx, ty }, dark: !known(world, tx, ty) }); }
    if (!LandAreas.way(top.areas.L, world.room.area, area, id => visited(top, id), top.sv)) { say('No way there that you know of.', '#ff9a3c'); return; } world.trip = { area, tx, ty, s }; nextLeg(world);
  }
  function nextLeg(world) {
    const { area, tx, ty, s } = world.trip; if (area === world.room.area) return setOut(world, s, area, tx, ty); const top = topOf(world), k = world.room.plan.def.ways[LandAreas.way(top.areas.L, world.room.area, area, id => visited(top, id), top.sv)], [x0, y0, x1, y1] = k.at, x = (x0 + x1 + 1) / 2, y = (y0 + y1 + 1) / 2, trip = world.trip;
    orderAction(world, s, { type: 'walk', x: x * T, y: y * T, goal: { tx: Math.floor(x), ty: Math.floor(y) } }); world.trip = world.player.path ? trip : null;
  }

  // ── met by chance ──
  // world.met: the building that stands in this area, as LandWilds.met() says it (content/wayside.js). It is settled when the hero comes in and stays
  // until they have gone, so none goes before their eyes or with them inside. What was done there today is in sv.talked, as with everybody one meets.
  const MET = id => 'way_' + id;
  function standMet(world) {
    const q = world.met, was = world.E.find(e => e.met && e.kind === 'bldg'); if (was ? was.met === q : !q) return; if (was) delete world.byId[was.id]; world.E = world.E.filter(e => !e.met); world.npcs = world.npcs.filter(n => !n.met); world.staticSorted = null; if (!q) return;
    const R = q.row, [x, y, turn] = q.at, id = MET(q.id), e = world.byId[id] = { id, kind: 'bldg', use: 'met', met: q, name: R.name, tx: x, ty: y, x: (x + 0.5) * T, y: (y + 1) * T, solid: true, turned: { piece: world.sv.talked[id] === world.sv.day && LandPieces.PIECES[id + '_lit'] ? id + '_lit' : id, turn } }; world.E.push(e);
    if (R.who && !R.room) { const n = metFolk(q, turn ? [x + 2, y + 1] : [x + 1, y + 2]); world.E.push(n); world.npcs.push(n); }
  }
  function metFolk(q, at) { const { name, look, keeper } = q.row.who, L = CharRig.LOOKS[look], id = 'who_' + q.id; return { id, kind: 'npc', met: q, def: { id, name, slot: -1, spots: [at] }, look: L, key: '', name, keeper, h: HERO_H * (L.h || 1), x: (at[0] + 0.5) * T, y: (at[1] + 0.8) * T, face: Math.PI / 4, heading: Math.PI / 4, path: null, wait: 6, walking: false, talkT: 0 }; }
  function openMet(world, s, q, act) {
    const sv = world.sv, R = q.row, key = MET(q.id), npc = R.who && world.npcs.find(n => n.met), name = R.who ? R.who.name : R.thing, box = (text, choices) => { if (npc) npc.talkT = 3; openDialog(world, { name, npc: npc || undefined, text, choices }); }, leave = ['Leave', null];
    if (R.looks && R.looks[act]) return openDialog(world, { name: R.looks[act][0], text: R.looks[act][1], choices: [['Close', null]] }); if (sv.talked[key] === sv.day) return box(R.after, [leave]);
    const steps = R.tales[q.seed % R.tales.length], { gift } = R, short = need => Object.keys(need || {}).filter(k => (sv.inv[k] | 0) < need[k]);
    const end = (text, give) => { sv.talked[key] = sv.day; if (LandPieces.PIECES[key + '_lit']) { world.byId[key].turned.piece = key + '_lit'; rebuildSolid(world); } const got = { ...gift.inv, ...give }, l = Object.keys(got).map(k => '+' + got[k] + ' ' + GD(k).name); for (const k in got) inv(sv, k, got[k]); for (const k in gift.seeds) { s.seedBag[k] = (s.seedBag[k] | 0) + gift.seeds[k]; l.push('+' + gift.seeds[k] + ' ' + SEEDS[k].name + ' seeds'); }
      if (gift.fed) { sv.flags.fed = sv.day; l.push('You walk faster for the day'); } if (gift.look) text += ' ' + overLook(world); burst(world.player.x, world.player.y - 20, '#ffd98a', 14); sfx('ow_harvest'); box(text, [leave]); if (l.length) say(l.join(' · '), '#9fd36a', 3.5); };
    const step = n => { const [text, choices] = steps[n]; box(text, [...choices.map(([label, answer, o = {}]) => [label, () => { const no = short(o.need); if (no.length) return box('You have not got enough ' + no.map(k => GD(k).name.toLowerCase()).join(' and ') + ' with you.', [['Something else', () => step(n)], leave]); if (o.no) return box(answer, [['Try again', () => step(n)], leave]); for (const k in o.need) inv(sv, k, -o.need[k]); sfx('ow_ui'); if (n + 1 < steps.length) step(n + 1); else end(answer, o.give); }]), leave]); }; step(0);
  }
  // From up there: all of this area, and what lies beyond its ways.
  function overLook(world) {
    see(world, MW >> 1, MH >> 1, MW + MH); const { ways, name } = world.room.plan.def, top = topOf(world); return Object.keys(ways).map(k => { const { to } = ways[k], d = defOf(top, to), q = LandWilds.met(d, world.sv.day, world.sv.areas[to]); return (k[0].toUpperCase() + k.slice(1)) + ': ' + d.name + (q ? ', and there ' + q.row.name.replace(/^(The|A) /, m => m.toLowerCase()) : '') + '.'; }).join(' ');
  }

  // ── how often open land is drawn ──
  // tick() runs with every frame of the screen, a picture is drawn when it is due: 30 a second while anybody walks or anything
  // happens, 12 while only water, smoke and breath move, 15 while others walk and it is seen from far off. Whoever owns the canvas asks before wiping it. Elsewhere always.
  const LIVELY = 1000 / 30, QUIET = 1000 / 12, STROLL = 1000 / 15, EARLY = 5, FULL = 11, AWAY = 500; let drawnLast = -1e9, idle = 1, began = 0; const spare = ms => Math.min(ms, FULL - (performance.now() - began));   // ms; EARLY: a frame of the screen this much too soon will do; FULL: once a tick has taken this long what can wait does wait (spare); AWAY: no tick for so long, and something else is on the screen
  // idle: how much of what can wait (people, rooms, ground and areas to come) is done with this frame: 0 in one that is drawn, twice as much in one that is not, 1 where every one is drawn.
  function due(t) {
    if (w && w.room && w.fade >= 1 && w.sculpt) { if (w.dark) { idle = 2.5; return false; } w.dark = true; idle = 0; return true; }   // the dark is drawn once, then all time goes to what comes after it
    if (w) w.dark = false; const every = idle < 2; idle = 1; if (!w || !hallOf(w) || !w.room.plan.gaze) return true;
    const calm = w.calm && !ptr && !w.fadeDir && !w.sculpt && !(typeof input !== 'undefined' && (input.ax || input.ay || input.dock));
    if (t >= drawnLast && t - drawnLast < (!calm ? LIVELY : w.calm === 'stroll' ? STROLL : QUIET) - EARLY) { idle = 2; return false; } drawnLast = t; if (!every) idle = 0; return true;
  }
  const inView = e => { const p = drawnAt(e), z = cam.z; return Math.abs(p.x - cam.x) < CONFIG.W / 2 / z + 60 && Math.abs(p.y - cam.y) < CONFIG.H / 2 / z + 90; };
  const strolls = l => !l.length || (far() > 1.2 || l.every(n => n.pen)) && 'stroll';
  const isCalm = (p, dx, dy) => !w.play && !p.walking && !p.path && !p.swing && !p.carry && !w.dlg && !w.card && !floats.length && !parts.length && !tapMark && Math.abs(dx) + Math.abs(dy) < 0.5 && Math.abs(zoomTgt - cam.z) < 0.002 && strolls([...w.npcs, ...(w.animals || [])].filter(n => (n.walking || n.to) && inView(n)));

  // ── a hall on no planet ──
  // visit(s, host) puts the hero in a hall of HallRig with nothing around it: the same floor, people, walking, taps and
  // dialogs as in a room, but no clock, nothing saved and no surface to go back to. The view follows the hero. What a thing or a
  // person means is the host's own affair, and asked of it:
  //   room                  the hall's name in RoomRig
  //   title                 the name over it, or [text, run]
  //   folk                  [{ id, name, sub, look, portrait: an image, at: [x, y] in floor tiles, turn: radians, keeper }], and
  //                         act: a clip of CharRig they are at; rounds: [[x, y, act or null, turn], ...] they go to and fro between
  //   start                 { x, y, turn }: where the hero stands; going: 1 when they are on their way in: the stick stays in the hand
  //   places[act]           { name, sub } for what the pieces call act
  //   use(act), talk(npc)   what the hero does; a doorway's act is where it leads
  //   mark(npc)             '!', '✓' or null, over a head
  //   button                [text, run], under the hall
  //   hud(g, hit)           draws over the screen; hit(rect, run) makes a part of it answer a tap, before anything below
  // Or, in place of a room, open land under a turned camera:
  //   land                  a stretch of land of LandRig. Its things with an act answer as a room's do, `well` fills the can, and
  //                         its fields are worked with the tools; places[act] { name, sub, does }. A thing with find { kind, node, name } is a node,
  //                         a chest or a relic of the game, under the game's own rules
  //   beds                  [[x, y, crop or null, days grown, watered], ...] dug before the visit
  //   save                  the farm as a former visit left it (its world's sv): nothing is dug anew
  //   herd                  { box: [x0, y0, x1, y1] in tiles, n, gap }: animals of the world, on their own
  // ready(s, host, ms) works ahead for up to ms, until it returns true: then visit() opens at once. quit() ends the visit.
  function visit(s, host) {
    dropCast(); const plan = host.land ? LandRig.plan(host.land) : RoomRig.plan(host.room), b = { id: 'host', ikind: host.land && host.land.cave && 'cave', name: [].concat(host.title)[0] }, x = RX * T, y = RY * T, sv = host.save || ensureSave({}, 'mira'); sv.time = 12;   // the farm of nobody, at noon
    const top = { key: 'mira', def: WORLD_DEFS.mira, sv, state: s, seedSel: 0, E: [], byId: {}, loot: lootPool(WORLD_DEFS.mira, 'mira') };
    const npcs = host.folk.map(f => { const look = CharRig.LOOKS[f.look], at = f.keeper ? plan.stand : { x: (f.at[0] + 0.5) * T, y: (f.at[1] + 0.8) * T }; return { ...f, kind: 'npc', def: f, look, key: '', h: HERO_H * (look.h || 1), x: x + at.x, y: y + at.y, face: f.turn, heading: f.turn, path: null, wait: 0, talkT: 0 }; });
    const next = host.land ? afield(top, b, plan, npcs, host) : furnish(top, b, plan, npcs, (act, who) => who ? { sub: who.sub } : host.places[act]); if (host.start) { const q = next.player, S = host.start; q.x = x + (S.x + 0.5) * T; q.y = y + (S.y + 0.75) * T; q.heading = q.headTo = S.turn; }
    for (const f of host.folk) if (f.at && !f.rounds) next.ground[idx(f.at[0] + RX, f.at[1] + RY)] = G.WALL;   // nobody walks through them
    next.host = host; rebuildSolid(next); w = next; if (host.land) LandRig.forget(plan); w.room.pics = host.land ? landPics(plan) : picsOf(host.room); w.models = [...(host.herd ? [() => AnimalRig.prepare(top.key)] : []), w.room.pics.job]; w.sculpt = true; w.calm = false;
    chunks = null; parts = []; floats = []; hitFx = {}; tapMark = ui = null; tool = 'hand'; cam.shake = 0; cam.z = zoomTgt = zoomOf(w.room); cam.x = roomCamX(0); cam.y = roomCam(); const on = host.going && steering(); if (!on) ptr = null;
    if (typeof input !== 'undefined') { if (!host.going) input.ax = input.ay = 0; input.dock = false; } wireListeners(); return w;
  }
  const ready = (s, host, ms) => rigged() && !(w && (pinch || cam.z !== zoomTgt)) && !HallRig.prepareStep(host.room, RoomRig.plan(host.room).hall ? sharp(s) : picScale(), ms) && !CharRig.prepareStep([CharRig.LOOKS.hero, ...host.folk.map(f => CharRig.LOOKS[f.look]), ...toolsOf(host.folk)], ms);
  const toolsOf = folk => [...new Set(folk.flatMap(f => [f.act, ...(f.rounds || []).map(r => r[2])]).filter(a => a && a !== 'talk'))];
  // Behind the dark screen: run() opens what comes next.
  function fadeTo(run) { if (!w || w.fadeDir > 0) return; w.fade = 0; w.fadeDir = 1; w.fadeMsg = ''; w.afterFade = run; w.player.path = w.player.act = null; }
  function quit() { if (!w || !w.host) return; dropCast(); w = chunks = ptr = ui = null; parts = []; floats = []; }
  function roomCamX(ahead) { const q = hallOf(w); if (q) return hallCam(q, ahead, 0).x; const { x, plan } = w.room, all = plan.w * T + 28, half = CONFIG.W / 2 / cam.z, at = w.player.x + ahead - x + 14; return x - 14 + (all < half * 2 ? all / 2 : clamp(at, half, all - half)); }
  const gazeOf = q => w.play && w.play.gaze || q.plan.gaze((w.player.x - q.x) / T, (w.player.y - q.y) / T);
  // On open land and in the halls of a station the player sets how close the view is: 1 as it was made, each kept in the save under its key. Rooms and caves have their own.
  const VIEWS = { land: { key: 'landZoom', notch: [0.6, 0.7, 0.8, 0.9, 1, 1.12, 1.25] }, hall: { key: 'hallZoom', notch: [0.75, 0.82, 0.9, 1, 1.07, 1.15] } }, fingers = new Map(); let pinch = null, notched = 0;   // notch: what a button or a turn of the wheel goes through, from the farthest to the nearest
  const viewOf = plan => plan.open ? VIEWS.land : plan.hall ? VIEWS.hall : null, endsOf = ({ notch }) => [notch[0], notch[notch.length - 1]];
  const zooms = () => w && w.room && topOf(w).state ? viewOf(w.room.plan) : null;   // what two fingers, the wheel and the buttons change here
  const closer = plan => { const V = plan && viewOf(plan), s = topOf(w).state; return w.build ? w.build.zoom : V && s && s[V.key] || 1; };
  const zoomOf = q => { const V = viewOf(q.plan), z = q.plan.gaze ? gazeOf(q).zoom : q.plan.zoom, c = closer(q.plan); return c < 1 ? Math.min(z, Math.max(q.plan.zoom * endsOf(V)[0], z * c)) : z * c; };
  const far = () => w.room ? Math.max(w.room.plan.hall ? 0 : 1, 1 / closer(w.room.plan)) : 1;   // names, marks and fingers keep their size from far off, in a hall from near too
  const sharp = s => picScale() * (s[VIEWS.hall.key] > 1 ? endsOf(VIEWS.hall)[1] : 1);   // how fine a hall is made: seen from nearer than it was made for, as fine as the nearest view needs
  const isOpen = () => !!w.room && !!w.room.plan.open;
  function setCloser(v) { const V = zooms(); v = clamp(v, ...endsOf(V)); if (w.build) w.build.zoom = v; else topOf(w).state[V.key] = Math.abs(v - 1) < 0.03 ? 1 : Math.round(v * 100) / 100; cam.quick = true; }
  function notch(d) { const { notch } = zooms(), c = closer(w.room.plan), v = d > 0 ? notch.find(n => n > c + 0.01) : notch.filter(n => n < c - 0.01).pop(); if (v) setCloser(v); }
  function atSize(g, x, y, run) { const k = far(); if (k === 1) return run(); g.save(); g.translate(x, y); g.scale(k, k); g.translate(-x, -y); run(); g.restore(); }
  const HEAD = 48;   // what the names above take, px
  // A middle of the view from which nothing past the picture of a hall is seen; one smaller than the screen stands in the middle. Under the names above, and the
  // phone's own bars, its end may show; not in a station seen from farther off, where the end would come into view far more often.
  function heldIn(q, x, y) { const { sight, hall, zoom } = q.plan, { t, b } = CONFIG.EDGE, whole = hall ? clamp((1 - cam.z / zoom) * 10, 0, 1) : 0, head = HEAD - (HEAD + t) * whole, foot = b * whole, W2 = CONFIG.W / 2 / cam.z, H2 = CONFIG.H / 2 / cam.z, hold = (v, lo, hi) => hi < lo ? (lo + hi) / 2 : clamp(v, lo, hi); return { x: hold(x, q.x + sight.x0 + W2, q.x + sight.x1 - W2), y: hold(y, q.y + sight.y0 + H2 - head / cam.z, q.y + sight.y1 - H2 - foot / cam.z) }; }
  // In a hall the view is on the hero, as far as there is something to see.
  function hallCam(q, ahead, down) {
    if (w.build) { const p = drawnAt(w.build.look), foot = ui && ui.panel ? ui.panel.y : CONFIG.H * 0.65; return { x: p.x, y: p.y + (CONFIG.H / 2 - (76 + foot) / 2) / cam.z }; }   // in the middle of what the build screen leaves free
    if (w.dlg && w.dlg.look) { const p = drawnAt(w.dlg.look); return { x: p.x, y: p.y + (CONFIG.H / 2 - (108 + CONFIG.H * HALF) / 2) / cam.z }; }   // his house while he furnishes it: above the list
    const p = w.play && w.play.eye ? drawnAt({ x: w.play.eye[0] * T, y: w.play.eye[1] * T }) : drawnAt(w.player), d = w.dlg, { x, y } = heldIn(q, p.x + ahead, p.y - 34 + down - (q.plan.gaze ? gazeOf(q).up : 0));
    return { x, y: d && ui && ui.panel ? Math.max(y, drawnAt(d.npc || w.player).y + 34 - (ui.panel.y - CONFIG.H / 2) / cam.z) : y };
  }

  // ── what is done in there ──
  // A person's business with the hero: '!' something to tell, '✓' a job to hand in.
  const inHand = (world, q) => Object.keys(q.need).every(k => (world.sv.inv[k] | 0) >= q.need[k]);
  function business(world, def) {
    if (world.host) return world.host.mark(def);
    const sv = world.sv, q = def.quest && world.def.quests[def.quest], st = q ? sv.quests[def.quest] | 0 : -1;
    return untold(world, def) || (st === 0 && questOpen(world, def.quest)) ? '!' : st === 1 && inHand(world, q) ? '✓' : def.gift && !sv.flags['gift_' + def.id] ? '!' : null;
  }
  // Asked over the counter, or at the door without WebGL: a job or news first, then the trade. Whoever puts a job off gets the trade at once.
  const MENU = { shop: (world, s) => openShop(world, s), board: (world, s) => openHall(world, s), forge: (world, s) => openForge(world, s), cantina: openMeal, bed: openBed };
  function serve(world, s, b) {
    const n = world.npcs.find(n => LIVES[n.def.slot] === b.id), menu = () => MENU[b.use](world, s);
    if (n) n.menu = () => { n.later = true; menu(); }; if (n && (!n.later && business(world, n.def) || hasNews(world, n.def))) openTalk(world, s, n); else menu();
  }
  const talkKey = (world, slot) => { const n = world.npcs.find(n => n.def.slot === slot); return n && (indoors(world) || !RoomRig.available()) ? [['talk', 'Talk to ' + n.name.split(' ').pop(), '#cfd6e0']] : []; };
  function useThing(world, s, e) {
    if (world.host) return e.counter ? openTalk(world, s, world.npcs.find(n => n.keeper)) : world.host.use(e.act); if (e.act === 'sit') return openSeat(world, e);
    const b = world.room.b, act = e.act, own = b.id === 'farmhouse', does = { rest: () => openBed(world, s, !own), cook: own && (() => openCraft(world, s)), store: own && (() => openChest(world, s)), rings: () => { world.journal = { tab: 3 }; sfx('ow_ui'); }, plan: () => openHall(world, s, world.sv.flags.mayor ? 'projects' : 'standing'), read: () => openHall(world, s, 'jobs'), stall: () => openBarn(world, s), home: () => openDialog(world, { name: b.name, text: world.npcs.length ? 'Two cups, and a loaf just cut.' : whoLives(world, b), choices: [['Close', null]] }) };
    if (e.way) leaveInterior(world); else if (b.met) openMet(world, s, b.met, act); else (does[act] || (() => serve(world, s, b)))();
  }
  // ── the bench at the house door ──
  // Says first what the beds still want, then lets him sit; the clock runs ahead (w.lapse) only if he asks for the lamps, and stops as soon as he gets up.
  function openSeat(world, e) {
    const R = ruleOf(world), rain = world.sv.weather === 'rain'; let all = 0, dry = 0, under = 0; for (const land of farmed(topOf(world))) for (const k in fieldOf(land).crops) if (!ripe(fieldOf(land).crops[k])) { all++; if (waits(land, +k)) under++; else if (!rain && takes(land, +k, 'water')) dry++; }
    const beds = n => (n === 1 ? 'One bed ' : n + ' beds ') + (n === 1 ? 'is' : 'are') + ' ', by = R && R.grime === 'ash' ? 'under ash' : R && R.grime ? 'under vines' : 'without a dome';
    const text = [dry && beds(dry) + 'still dry.', under && beds(under) + by + '.', all && !dry && !under && 'No bed is dry.', dry < all - under && R && world.sv.time < R.noon && 'At noon the sun dries them again.', e.text].filter(Boolean).join(' ');
    openDialog(world, { name: e.name, text, choices: [...(world.sv.time < BEDTIME ? [['Sit until the lamps are lit', () => sit(world, e, true)], ['Just sit down', () => sit(world, e)]] : [['Sit down', () => sit(world, e)]]), ['Not now', null]] });
  }
  const LAPSE = 2, SEAT_UP = 19.1;   // hours a second; px from the ground to the seat
  // He stays on the tile before the bench, and only his picture (p.off) goes to the seat: up again, he can walk on at once.
  function sit(world, e, lapse) {
    const p = world.player, q = hallOf(world), turn = +!!e.look.o.turn, at = { x: e.x + (turn ? 4 : 0), y: e.y + (turn ? 0 : 4) }; p.off = null; const to = drawnAt(at, q), from = drawnAt(p, q);
    p.headTo = turn ? 0 : Math.PI / 2; p.sit = { u: 0, x: to.x - from.x, y: to.y - from.y }; world.lapse = lapse;
  }
  function tickSeat(dt, moved) {
    const p = w.player, q = p.sit; if (moved || p.path || p.act || p.swing || w.fadeDir) { q.up = true; w.lapse = false; }
    q.u = clamp(q.u + (q.up ? -dt : dt) / 0.25, 0, 1); p.off = { x: q.x * q.u, y: q.y * q.u }; if (q.up && !q.u) p.sit = p.off = null;
  }
  function knock(world, s, b) {
    const who = world.npcs.filter(n => LIVES[n.def.slot] === b.id), at = who.filter(n => n.in === b.id), n = at.find(n => business(world, n.def)); if (n) return openTalk(world, s, n);
    openDialog(world, { name: b.name, text: at.length ? 'Locked for the night. A lamp is lit inside.' : 'Locked. ' + who[who.length - 1].name + ' is out and about.', choices: [['Close', null]] });
  }
  function openMeal(world, s) {
    const elder = world.npcs.find(n => n.def.slot === 5 && (indoors(world) || n.in === 'cantina'));
    openDialog(world, { name: world.byId.cantina.name, text: 'The stew is on and the room is warm.' + (elder ? ' ' + elder.name + ' nods from the corner table.' : ''), choices: [['Eat (5◈)', () => { if (s.credits >= 5) { s.credits -= 5; say('Warm and full. Walk speed up for the day.', '#ffd98a'); world.sv.flags.fed = world.sv.day; } else say('Not enough credits.', '#ff9a3c'); }], ['Leave', null]] });
  }
  function openBed(world, s, away) {
    const more = indoors(world) || away ? [] : [['Open the chest', () => openChest(world, s)], ['A bigger house', () => openHouse(world, s)]];
    if (world.sv.time < BEDTIME) return openDialog(world, { name: world.byId.farmhouse.name, text: 'Too much daylight to sleep! The bed will be warm for you from 6 pm.', choices: [...more, ['Close', null]] });
    openDialog(world, { name: world.byId.farmhouse.name, text: 'Rest until morning? Crops grow overnight.', choices: [['Sleep', () => { world.fade = 0; world.fadeDir = 1; world.fadeMsg = 'Sleeping…'; world.afterFade = () => { newDay(world, true); autosave(); world.fadeDir = -1; }; }], ...more, ['Not yet', null]] });
  }

  // ── building: a bigger house, and the mayor's town projects ──
  // Paid from the bag, then the hold, then the chest at home.
  const HOUSE = { 2: { cost: { plank: 20, brick: 10, credits: 900 }, gives: 'a second room and a bigger chest' }, 3: { cost: { plank: 30, brick: 20, credits: 2000 }, gives: 'a real bedroom and the biggest chest' } }, CHEST = [0, 30, 60, 120];
  const TOWN = {
    lamps: { name: 'Street lamps', em: '🏮', cost: { plank: 6, credits: 400 }, days: 2, news: 'The main street has lamps' },
    stall: { name: 'Market stall', em: '🧺', cost: { plank: 10, credits: 600 }, days: 2, news: 'The market stall is open' },
    road: { name: 'Paved road', em: '🧱', cost: { brick: 12, credits: 800 }, days: 3, news: 'The road is paved' },
  };
  const owned = (world, s, k) => k === 'credits' ? s.credits | 0 : stock(world, s, k) + (world.sv.chest[k] | 0);
  const missing = (world, s, c) => Object.keys(c).filter(k => owned(world, s, k) < c[k]);
  const bill = (world, s, c) => Object.keys(c).map(k => (k === 'credits' ? 'Credits' : GOODS[k].name) + ' ' + owned(world, s, k) + '/' + c[k]).join('   ');
  const wanting = (world, s, c) => missing(world, s, c).map(k => { const n = c[k] - owned(world, s, k); return n + ' more ' + (k === 'credits' ? 'credits' : GOODS[k].name.toLowerCase() + (n > 1 && !['wood', 'stone', 'ore'].includes(k) ? 's' : '')); }).join(' and ');
  function pay(world, s, c) { for (const k of goodsOf(c)) { const n = Math.min(c[k], stock(world, s, k)); spend(world, s, k, n); if (c[k] > n) world.sv.chest[k] -= c[k] - n; } s.credits -= c.credits; }
  function openHouse(world, s) {
    const l = world.sv.house, N = HOUSE[l + 1], no = N && wanting(world, s, N.cost);
    openDialog(world, { name: world.byId.farmhouse.name + ' · level ' + l, shop: true, text: N ? 'Next: level ' + (l + 1) + ', ' + N.gives + '\n' + bill(world, s, N.cost) : 'There is no finer house on ' + world.def.name + '.', empty: 'The chest holds ' + CHEST[l] + '.',
      rows: N ? [{ mode: 'build', cost: N.cost, hot: !!no, label: no ? '⚠ ' + no + ' needed' : 'Everything is here', acts: [['build', 'Build', 76, no ? DIM : GREEN]] }] : [] });
  }
  // The house outside follows the level. small: the first one here is a cottage like the others, and until the end of 2026 it stayed that at every level.
  function setHouse(world) { const e = world.byId.farmhouse, { house } = world.sv, model = world.def.set + '_house_' + house, { fw, fh, left } = BldgRig.DEFS[model]; e.small = e.small || !e.model; Object.assign(e, { model: e.small && house < 2 ? null : model, fw, fh, left }); rebuildSolid(world); }
  // The chest at home, one a world. The list works like the ship's.
  function openChest(world, s) {
    const sv = world.sv, cap = CHEST[sv.house], used = Object.values(sv.chest).reduce((a, b) => a + b, 0), rows = [];
    for (const k of [...Object.keys(SEEDS), ...Object.keys(GOODS)]) { const bag = sv.inv[k] | 0, put = sv.chest[k] | 0; if (k !== 'power_core' && bag + put) rows.push({ k, ...shown(k), cols: [bag, put], acts: [['store', 'Store', 58, bag && used < cap ? GREEN : DIM], ['take', 'Take', 64, put ? GOLD : DIM]] }); }
    openDialog(world, { name: 'Chest', shop: true, cap, used, rows, text: '', heads: ['In bag', 'In chest'], empty: 'Nothing to put away yet.', foot: indoors(world) && topOf(world).areas ? [['h_open', 'Furnish the house', '#ffd98a'], ['h_house', 'A bigger house', '#f0eadb']] : [], note: used < cap ? 'Stays on ' + world.def.name + ' · hold a button to move many' : '⚠ Chest full' });
  }

  // ── the house he furnishes himself ──
  // sv.home: { at, box } as content/furnishing.js says, and { n: the last number given, said: { who: the number of the thing they spoke of },
  // grown: the places in `at` are those of the house as it stands outside }.
  // Absent: nobody has chosen yet, and the house is as it came. Whatever is taken away gives back all it cost.
  const HALF = 0.46, stuffs = (k, key) => ({ floor: FURNISHING.FLOORS[key], rug: FURNISHING.RUGS[key], curtains: FURNISHING.CURTAINS[key] })[k] || FURNISHING.COLOURS, PARTS = { floor: 'Floor', rug: 'Rug', curtains: 'Curtains', door: 'Front door', roof: 'Roof' }, ICONS = { floor: '🪵', rug: '🧶', curtains: '🪟', door: '🚪', roof: '🏠' };   // HALF: how much of the screen the room keeps
  const dyesOf = (k, row) => row.slice(k === 'floor' || k === 'rug' ? 2 : 1), KINDLY = { small: 'Small', large: 'Large', wall: 'Walls', dyes: 'Colours' };
  // The name of the building's piece in the colours he chose for its door and roof.
  function painted(world, b, id) {
    const at = b.id === 'farmhouse' && world.sv.home && world.sv.home.at; if (!at || !at.door && !at.roof) return id; const { PIECES } = LandPieces, [door, roof] = ['door', 'roof'].map(k => at[k] && FURNISHING.COLOURS[at[k][0]][1]), name = [id, world.key, door || '', roof || ''].join('|');
    if (!PIECES[name]) PIECES[name] = { ...PIECES[id], model: BldgRig.painted(LandPieces.modelOf(id, 0, world.key), door, roof, FURNISHING.ALSO[world.key]) }; return name;
  }
  function houseOf(world, more) {
    const top = topOf(world), b = { ...top.byId.farmhouse, ...more }, [q] = LandAreas.stand(b, top.def.set, { ...b.turned }), [kind, seed] = TOWN_ROOMS.every.farmhouse[top.sv.house - 1]; return [kind, { seed, turn: turnOf(b), building: LandPieces.modelOf(q.id, 0, top.key) }];
  }
  const placesOf = (world, more) => InsideRig.places(...houseOf(world, more)), SMALL = { model: null }, movesOver = world => { const { sv } = world, H = sv.home; return !!H && !H.grown && sv.house > 1 && topOf(world).byId.farmhouse.small; };
  // Its places take up to 80 ms to look for: done a little at a time while he comes to the door, in steps of up to 7 ms at a slow phone's pace. True once they are known.
  function scouted(world, ms) {
    const { sv } = world, t0 = performance.now(); if (!sv.home || world.scouted === sv.house) return true; const run = world.scout = world.scout || (function* () { const { house } = sv; if (movesOver(world)) yield* InsideRig.scout(...houseOf(world, SMALL)); yield* InsideRig.scout(...houseOf(world)); return house; })();
    do { const r = run.next(); if (r.done) { world.scout = null; world.scouted = r.value; } } while (world.scout && performance.now() - t0 < ms); return !world.scout;
  }
  // His home as it is now. One furnished while the house outside stayed small (no `grown`) moves over the first time he comes to its door.
  function homeNow(world) {
    const H = world.sv.home; if (movesOver(world)) { const by = moveHome(world, placesOf(world, SMALL)); if (by) say(by, '#ffd24a', 4); } return H;
  }
  // All he has at home into the house as it stands now, out of the one with the places `was`. Says what found no place there.
  function moveHome(world, was) {
    const H = world.sv.home, n = H.box.length; Object.assign(H, InsideRig.settle(placesOf(world), H, was), { grown: 1 }); return H.box.length > n ? 'Put by for you: ' + H.box.slice(n).map(q => callIt(q).toLowerCase()).join(', ') + '.' : '';
  }
  const homeOf = (world, P) => { const H = homeNow(world); return { n: 0, said: {}, grown: 1, ...H, ...(H ? InsideRig.settle(P, H) : { at: { ...P.starts }, box: [] }) }; };
  // What was earned and stands nowhere: the keepsakes of this world, a frame for each ring, a pennant for each sector cleared, the shelf for finds.
  function earned(world, s, home) {
    const { sv } = world, all = [...world.def.folk.map((f, i) => (sv.bond[f.id] || {}).up === 4 && [FURNISHING.KEEPSAKES[world.key][NEIGHBOURS.PLACES[i]]]).filter(q => q && q[0]), ...ringsHere(s).map(k => ['ringframe', k]), ...(s.sectors || []).filter(q => q.paid).map(q => ['pennant', q.id]), ['curios']], have = [...Object.values(home.at), ...home.box];
    return all.filter(([id, of]) => !have.some(q => q[0] === id && q[3] == of)).map(([id, of]) => [id, 0, 0, of]);
  }
  const callIt = ([id, , , of]) => id === 'ringframe' ? 'The ' + LandmarkRig.RELIC[of].name : FURNISHING.THINGS[id].name;
  const spotFor = (P, home, id, at) => { const free = { ...home.at }; delete free[at]; return (at ? [at] : Object.keys(P.places).filter(k => !free[k]).sort((a, b) => (P.places[a].kind !== FURNISHING.THINGS[id].kind) - (P.places[b].kind !== FURNISHING.THINGS[id].kind))).find(k => InsideRig.fits(P, free, k, id)); };
  // tab: what is listed; at: the place he tapped, or null; part: whose colours are open.
  function openHome(world, s, tab = 'small', at = null, part = null) {
    const { room, sv } = world, P = placesOf(world), home = homeOf(world, P), all = Object.values(P.places), rows = [], used = f => all.filter(p => f(p) && home.at[p.id]).length + '/' + all.filter(f).length, big = p => p.kind === 'large', T_ = FURNISHING.THINGS, tabs = Object.keys(KINDLY).filter(k => k !== 'wall' || !P.dome);
    if (tab === 'dyes') {
      if (!part) for (const k in PARTS) { if (k === 'curtains' && P.dome) continue; const q = home.at[k], row = q && stuffs(k, world.key)[q[0]]; rows.push({ part: k, label: PARTS[k], sub: row ? row[0] : 'as it came', ...(row ? { dyes: dyesOf(k, row) } : { em: ICONS[k] }), acts: [['h_part', 'Choose', 76, '#ffd98a']] }); }
      else { const now = home.at[part], cost = FURNISHING.PRICE[part]; rows.push({ part: null, label: PARTS[part], em: ICONS[part], acts: [['h_part', 'Back', 76, '#f0eadb']] }); stuffs(part, world.key).forEach((row, i) => rows.push({ part, i, label: row[0], sub: now && now[0] === i ? 'yours, ' + now[1] + '◈ back' : cost + '◈', dyes: dyesOf(part, row), acts: [now && now[0] === i ? ['h_lift', 'Take', 76, GOLD] : ['h_lay', 'Place', 76, s.credits + (now ? now[1] : 0) >= cost ? GREEN : DIM]] })); }
    } else {
      const stands = Object.keys(P.places).filter(k => home.at[k] && T_[home.at[k][0]].kind === tab).sort((a, b) => (b === at) - (a === at)).map(k => { const q = home.at[k], t = T_[q[0]]; return { from: k, label: callIt(q), em: t.em, sub: 'stands' + (q[1] ? ' · gives back ' + q[1] + '◈' + (t.plank ? ' and ' + t.plank + ' planks' : '') : ''), acts: [['h_take', 'Take', 76, GOLD]] }; });
      const mine = new Map(); for (const q of [...home.box, ...earned(world, s, home)]) if (T_[q[0]].kind === tab) { const k = callIt(q); if (mine.has(k)) mine.get(k).many++; else mine.set(k, { q, id: q[0], label: k, em: T_[q[0]].em, sub: 'yours', many: 1 }); }
      const sold = FURNISHING.SOLD[world.key].filter(id => T_[id].kind === tab).map(id => { const t = T_[id], cost = { credits: t.gold, ...(t.plank && { plank: t.plank }) }, short = missing(world, s, cost).length > 0; return { id, cost, label: t.name, em: t.em, sub: t.gold + '◈' + (t.plank ? ' and ' + t.plank + ' planks' : ''), hot: short, short }; });
      const give = [...mine.values(), ...sold].map(r => ({ ...r, sub: r.many > 1 ? r.many + ' of them yours' : r.sub, acts: [['h_place', 'Place', 76, !r.short && spotFor(P, home, r.id, at) ? GREEN : DIM]] })); if (at && home.at[at]) rows.push(stands.shift(), ...give, ...stands); else rows.push(...give, ...stands);
    }
    const p = P.places[at], up = p && home.at[at]; openDialog(world, { name: 'Your house', shop: true, tab, tabs: tabs.map(k => [k, KINDLY[k]]), open: t => openHome(world, s, t), rows: rows.filter(Boolean), at, part, marks: { P, home }, look: { x: room.x + room.plan.w * T / 2, y: room.y + room.plan.h * T / 2 },
      text: used(p => !big(p)) + ' small   ' + used(big) + ' large\n' + (tab === 'dyes' ? 'Taking it away gives all of it back.' : up ? 'Place something else here, or take it away.' : p ? 'This place is free. Now pick a thing.' : 'Tap a place, then a thing.'), foot: [['h_done', 'Done', '#ffd98a']] });
  }
  // Where the mark of a place is: a spot on the floor, and how high above it, in units.
  const markAt = ({ room }, p) => { const c = p.out ? p.out / HallRig.U : 0, [x, y] = p.kind !== 'wall' ? [p.x + (p.turn ? 1 : p.wide) / 2, p.y + (p.turn ? p.wide : 1) / 2] : p.side === 'n' ? [p.along, c] : [c, p.along]; return { x: room.x + x * T, y: room.y + y * T, up: p.kind === 'wall' ? 1.2 + (p.up || 0) : 0 }; };
  // A place on the wall behind something tall is none.
  const usable = ({ P, home }, p) => home.at[p.id] || p.kind !== 'wall' || InsideRig.fits(P, home.at, p.id, 'picture');
  const onScreen = q => { const { x, y } = w.room, p = w.room.plan.view.to(q.x - x, q.y - y, q.up); return [CONFIG.W / 2 + (p.x + x - cam.x) * cam.z, CONFIG.H / 2 + (p.y + y - cam.y) * cam.z]; };
  function markPlaces(g, d) {
    if (d.tab === 'dyes') return; for (const p of Object.values(d.marks.P.places)) { const [x, y] = onScreen(markAt(w, p)), on = p.id === d.at, full = d.marks.home.at[p.id], mine = (p.kind === 'wall') === (d.tab === 'wall') && (d.tab !== 'large' || p.kind === 'large'), r = on ? 13 : full ? 4 : p.kind === 'large' ? 11 : 8; if (!mine && !on || !usable(d.marks, p)) continue;
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); if (!full || on) { g.lineWidth = 5; g.strokeStyle = 'rgba(16,14,20,0.6)'; g.stroke(); g.lineWidth = 2.5; g.strokeStyle = on ? '#ffd24a' : '#fff3d0'; g.stroke(); } else { g.fillStyle = 'rgba(16,14,20,0.6)'; g.fill(); g.lineWidth = 1.5; g.strokeStyle = '#fff3d0'; g.stroke(); } }
  }
  function tapPlace(world, s, sx, sy) {
    const d = world.dlg, { P, home } = d.marks; let best = null, far = 34; for (const p of Object.values(P.places).filter(p => usable(d.marks, p))) { const [x, y] = onScreen(markAt(world, p)), l = Math.hypot(x - sx, y - sy) + (d.tab === p.kind ? 0 : 8); if (l < far) { far = l; best = p; } }
    sfx('ow_ui'); const q = best && home.at[best.id]; openHome(world, s, best ? q ? FURNISHING.THINGS[q[0]].kind : d.tab === 'small' && best.kind === 'large' ? 'small' : best.kind : d.tab, best && best.id !== d.at ? best.id : null); world.dlg.shown = 999;
  }
  function homeTap(world, s, row, mode) {
    const d = world.dlg, tell = (d, why) => { if (why) d.text = d.text.split('\n')[0] + '\n' + why; }, no = why => { tell(d, why); sfx('ow_deny'); }; if (mode === 'h_open') return openHome(world, s); if (mode === 'h_house') return openHouse(world, s); if (mode === 'h_done') { world.dlg = null; return; }
    if (mode === 'h_part') { sfx('ow_ui'); openHome(world, s, 'dyes', null, row.part); return; }
    const P = placesOf(world), home = homeOf(world, P), { sv } = world, back = k => { const q = home.at[k], t = !FURNISHING.PRICE[k] && FURNISHING.THINGS[q[0]]; delete home.at[k]; if (q[1]) { s.credits += q[1]; if (t && t.plank) inv(sv, 'plank', t.plank); } else if (t && t.gold) home.box.push(q); return q; };
    let news = ''; if (mode === 'h_take') { if (!home.at[row.from]) return no(); const q = back(row.from); news = q[1] ? '+' + q[1] + '◈' + (FURNISHING.THINGS[q[0]].plank ? ' and the planks' : '') + ' back.' : 'Put by for you: ' + callIt(q).toLowerCase() + '.'; }
    else if (mode === 'h_lift') { if (!home.at[row.part]) return no(); news = '+' + back(row.part)[1] + '◈ back.'; }
    else if (mode === 'h_lay') { const cost = FURNISHING.PRICE[row.part], was = home.at[row.part]; if (s.credits + (was ? was[1] : 0) < cost) return no('You need ' + wanting(world, s, { credits: cost }) + '.'); if (was) back(row.part); s.credits -= cost; home.at[row.part] = [row.i, cost, ++home.n]; }
    else {
      const at = spotFor(P, home, row.id, d.at); if (!at) { const T_ = FURNISHING.THINGS[row.id], p = P.places[d.at]; return no(!p ? (T_.kind === 'small' ? 'Every place is taken.' : 'No free place for that.') + ' Take something away first.' : T_.kind === 'wall' ? 'That belongs on a wall.' : p.kind === 'wall' ? 'That belongs on the floor.' : p.kind !== T_.kind ? 'Too large for this place.' : p.hides.some(q => home.at[q]) ? 'Too tall while something hangs behind it.' : 'Too tall or too wide for this place.'); } if (row.cost && missing(world, s, row.cost).length) return no('You need ' + wanting(world, s, row.cost) + '.');
      if (home.at[at]) back(at); if (row.cost) pay(world, s, { ...row.cost }); else if (home.box.includes(row.q)) home.box.splice(home.box.indexOf(row.q), 1); home.at[at] = [row.id, row.cost ? row.cost.credits : row.q[1], ++home.n, ...(row.q && row.q[3] != null ? [row.q[3]] : [])];
    }
    sv.home = home; world.hush = world.dayT + 0.3; sfx('ow_quest'); if (row.part === 'door' || row.part === 'roof') onTop(world, () => {}); refit(world); openHome(world, s, d.tab, null, d.part); Object.assign(world.dlg, { scroll: d.scroll, shown: 999 }); tell(world.dlg, news); autosave();
  }
  // The same room with other things in it, at once: what is in the way and what can be used; the picture when it is ready.
  function refit(world) {
    const { room, player: p, parent } = world, r = room.pics.r, next = buildRoom(parent, room.b), { E, byId, ground, solid } = next, id = next.room.plan.id; E[E.indexOf(next.player)] = p; Object.assign(world, { E, byId, ground, solid, room: next.room, staticSorted: null });
    if (!walkable(world, Math.floor(p.x / T), Math.floor((p.y - 1) / T))) { const [x, y] = E.find(e => e.act === 'store').seats.find(q => walkable(world, ...q)); Object.assign(p, { x: (x + 0.5) * T, y: (y + 0.6) * T }); }
    world.room.dark = isDark(world); world.room.pics = picsOf(id, world.key, () => HallRig.keep([id])); world.room.pics.r = r; addJob(world, world.room.pics.job);
  }
  // Who is close enough to say so names the newest thing in his house, once.
  function homeWords(world, def) {
    const { home } = world.sv; if (!home || friendLvl(world.sv, def.id) < 3) return null; const [k, q] = Object.entries(home.at).reduce((a, b) => b[1][2] > a[1][2] ? b : a, ['', [0, 0, 0]]); if (q[2] <= (home.said[def.id] | 0)) return null; home.said[def.id] = q[2];
    const place = NEIGHBOURS.PLACES[def.slot], part = PARTS[k], name = part ? 'the new ' + part.toLowerCase() : callIt(q), [any, love, own] = NEIGHBOURS.HOME[place]; return (!part && FURNISHING.KEEPSAKES[world.key][place] === q[0] ? own : !part && FURNISHING.LOVES[place].includes(q[0]) ? love : any).replace('{v}', part || /’s |^The /.test(name) ? name.replace(/^The /, 'the ') : 'the ' + name[0].toLowerCase() + name.slice(1));
  }

  // sv.town[id]: the day a project is finished, one at a time. It goes on to a finished map: on free ground that is open
  // all round, so nothing moves and no way is closed.
  const pending = (sv) => Object.keys(sv.town).find(id => sv.town[id] > sv.day);
  function buildTown(world) {
    const sv = world.sv, [x0, x1, sy] = world.street, hall = world.byId.hall, set = world.def.set, road0 = world.road0 = world.road0 || world.ground.slice(), [fx, fy] = world.farm, [px, py] = world.plan.pad;
    // Judged by what the map always has, felled trees and yesterday's wrecks aside, and in the order things were built: so everything stands in the same place after every landing.
    const full = new Set(), doors = new Set(); for (const e of world.E) if (e.tx != null && !e.event && !MOVERS[e.kind]) { footprint(e, i => full.add(i)); if (e.kind === 'bldg') doors.add(idx(e.tx, e.ty + 1)); }
    const open = (tx, ty, fw) => { for (let y = ty - 1; y <= ty + 1; y++) for (let x = tx - 1; x <= tx + fw; x++) { const i = idx(x, y); if (!inMap(x, y) || full.has(i) || GSOLID[road0[i]] || world.farmable[i] || doors.has(i) || (y === ty && x >= tx && x < tx + fw && road0[i] === G.ROAD)) return false; } return !world.lots.some(q => tx + fw > q.r[0] - 2 && tx < q.r[2] + 2 && ty > q.r[1] - 2 && ty < q.r[3] + 2); };
    const put = e => { world.E.push(e); world.byId[e.id] = e; footprint(e, i => { world.reserved[i] = 2; full.add(i); }); world.staticSorted = null; };
    const build = {
      lamps() { for (let x = x0 + 1, n = 0; x <= x1; x++) for (const y of [sy + 1, sy - 1]) if (open(x, y, 1)) { put({ id: n ? 'town_lamps_' + n : 'town_lamps', kind: 'prop', key: 'way_' + set + '_lamp', x: (x + 0.5) * T, y: (y + 0.95) * T, h: 60, tx: x, ty: y, solid: true }); n++; x += 5; break; } },
      stall() {
        const seen = (x, y) => !world.E.some(e => (e.kind === 'bldg' || e.node === 'tree') && Math.abs(e.tx - x - 1) < 2 + (e.fw || 1) / 2 && (e.ty > y ? e.ty - y < (e.node ? 4 : 6) : !e.node && y - e.ty < 4));   // in plain sight, and hides no door
        let best = null, bd = 1e9; for (let y = sy - 8; y < sy + 8; y++) for (let x = hall.tx - 12; x < hall.tx + 12; x++) { const d = Math.hypot(x + 1 - hall.tx, (y - hall.ty - 5) * 1.3); if (d < bd && open(x, y, 3) && seen(x, y)) { bd = d; best = [x, y]; } }
        if (best) { const [x, y] = best; put({ id: 'town_stall', kind: 'bldg', use: 'stall', name: 'Market stall', key: 'scat_' + set + '_crates', model: stallDef(world.key), x: (x + 1.5) * T, y: (y + 1) * T, w: 1.6 * T, tx: x + 1, ty: y, fw: 3, fh: 1, left: 1, solid: true }); }
      },
      road() { const G0 = world.ground, pave = (a, b, c, d) => { for (let y = b; y <= d; y++) for (let x = a; x <= c; x++) if (G0[idx(x, y)] === G.ROAD) G0[idx(x, y)] = G.PATH; }; pave(x0, sy, x1, sy); pave(fx + 3, sy + 1, fx + 3, fy - 1); pave(px + 2, Math.min(py - 1, sy), px + 3, Math.max(py - 1, sy)); },
    };
    for (const id of Object.keys(TOWN).filter(id => sv.town[id] <= sv.day && !world.byId['town_' + id]).sort((a, b) => sv.town[a] - sv.town[b])) build[id]();
    rebuildSolid(world);
    const fresh = Object.keys(TOWN).filter(id => sv.town[id] === sv.day); if (fresh.length && w && (w === world || w.parent === world)) chunks = w === world ? null : chunks; return fresh.length ? TOWN[fresh[0]].news : null;
  }
  const stallDef = (key) => ({ id: key + '_stall', world: key, seed: 21, fw: 3, fh: 1, left: 1, blocks: [], props: [], draw(k, V) {
    const { crate, lantern, prop } = BldgRig.parts, W = { beam: V.trim, ...V }; prop(k, W, 'awning', 0, 1.42, -0.1, 2.0, 0.62, [0xc4513b, 0xf6e4c2]);
    for (const x of [-0.92, 0.92]) { k.box(W.beam, [x, 0.72, -0.1], [0.08, 1.44, 0.08], 0.015); k.box(W.beam, [x, 0.55, 0.42], [0.07, 1.1, 0.07], 0.015); }
    k.box(W.trim, [0, 0.52, 0.3], [1.9, 0.07, 0.5], 0.02); k.box(W.crate, [0, 0.26, 0.5], [1.84, 0.44, 0.05], 0.02);
    [0xd8472f, 0xe9a23b, 0x7fae3e].forEach((c, i) => { const x = -0.58 + i * 0.44; k.box(W.crate, [x, 0.6, 0.3], [0.36, 0.1, 0.34], 0.015); for (let n = 0; n < 6; n++) k.blob(BldgRig.parts.M(c), [x - 0.1 + (n % 3) * 0.1, 0.68, 0.22 + (n >> 1 & 1) * 0.14], [0.06, 0.06, 0.06], { u: 6, v: 8 }); });
    lantern(k, W, [0.78, 1.0, 0.36]); crate(k, W, [-0.62, -0.05], 0.28); crate(k, W, [0.5, -0.05], 0.24);
  } });
  // Once the hero is mayor, the old leader stays on as deputy.
  function deputise(world) { const name = 'Deputy ' + world.def.folk[3].name.split(' ').pop(), n = world.npcs.find(n => n.def.slot === 3); world.def = Object.assign({}, world.def, { folk: world.def.folk.map((f, i) => i === 3 ? Object.assign({}, f, { name }) : f) }); if (!n) return; for (const e of world.E) if (e.counter && e.name === n.name) e.name = name; n.def = Object.assign({}, n.def, { name }); n.name = name; }

  // Standing: how many working farms you hold (more ground at home, once any is bought, + repaired homesteads).
  // Townsfolk greet by rank, the Guild sharpens its prices, and at the top rank the
  // Town Hall lets you stand for mayor.
  const RANKS = ['Newcomer', 'Settler', 'Landholder', 'Notable', 'Pillar of the Town'];
  const landOf = world => topOf(world).plots || [], fieldBought = world => landOf(world).some(p => p.kind !== 'homestead') || !(topOf(world).sv.ground > 0) ? 0 : 1;
  const farmsOwned = world => landOf(world).filter(p => (world.sv.plots[p.id] | 0) >= (p.kind === 'homestead' ? 2 : 1)).length + fieldBought(world), farmsIn = world => landOf(world).length + +!landOf(world).some(p => p.kind !== 'homestead');
  const standing = world => world.sv.flags.mayor ? RANKS.length : Math.min(RANKS.length - 1, farmsOwned(world));
  const rankName = world => world.sv.flags.mayor ? 'Mayor' : RANKS[standing(world)];
  const GREET = [null, 'Settling in, then. ', 'Landholder — good to see you. ', 'Half the fields round here are yours now. ', 'The town would be lost without you. ', 'Mayor! '];
  const MAYOR_FEE = 600, MAYOR_FRIENDS = 5;
  function mayorEligible(world) { const sv = world.sv; const friends = world.def.folk.filter(f => friendLvl(sv, f.id) >= 1).length; const chain = questChain(world.def); return { rank: standing(world) >= RANKS.length - 1, quests: chain.every(q => (sv.quests[q] | 0) === 2), friends, ok: false }; }
  // quest ids in chain order (root first)
  // the one job in progress (state 1) with its giver and the giver's entity
  function activeQuest(world) {
    const sv = world.sv, f = world.def.folk.find(f => f.quest && (sv.quests[f.quest] | 0) === 1);
    return f ? { f, q: world.def.quests[f.quest], npc: townsfolk(world).find(n => n.id === f.id) || null } : null;
  }
  function questChain(D) { const ids = Object.keys(D.quests), out = []; let cur = ids.find(id => !D.quests[id].after); while (cur && out.length < ids.length) { out.push(cur); cur = ids.find(id => D.quests[id].after === out[out.length - 1]); } return out; }
  function openHomesteadDialog(world, s, h) {
    const sv = world.sv, state = sv.plots[h.id] | 0, name = h.name + (state >= 2 ? '' : ' (derelict)');
    if (state === 0) {
      const chain = questChain(world.def), gateQ = chain[h.gate], done = !gateQ || (sv.quests[gateQ] | 0) === 2;
      if (!done) { const giver = world.def.folk.find(f => f.id === world.def.quests[gateQ].giver); return openDialog(world, { name, text: 'An abandoned farm — overgrown, fence down, roof half gone. The Town Hall holds the deed and will not part with it to a stranger. Finish ' + (giver ? giver.name + "'s" : 'the town\'s') + ' job first.', choices: [['Close', null]] }); }
      if ((s.credits | 0) < h.price) return openDialog(world, { name, text: 'The deed is yours for ' + h.price + '◈ — you have ' + (s.credits | 0) + '◈.', choices: [['Close', null]] });
      return openDialog(world, { name, text: 'The deed is yours for ' + h.price + '◈. It needs clearing and repairs before it will grow anything, but it is a second farm — and a bed out here.', choices: [['Buy the deed (' + h.price + '◈)', () => { s.credits -= h.price; sv.plots[h.id] = 1; sv.stats.plots = (sv.stats.plots | 0) + 1; say('Deed signed. Clear the overgrowth, then bring ' + needText(h.repair) + ' to repair it.', '#ffd24a', 4); sfx('ow_quest'); }], ['Not now', null]] });
    }
    if (state === 1) {
      const bl = plotBlockers(world, h);
      if (bl.length) return openDialog(world, { name, text: bl.length + ' trees, rocks or bushes still choke the plot. Clear them, then bring ' + needText(h.repair) + ' for the repair.', choices: [['Close', null]] });
      const has = Object.keys(h.repair).every(k => (sv.inv[k] | 0) >= h.repair[k]);
      if (!has) return openDialog(world, { name, text: 'Cleared. Repairs need ' + needText(h.repair) + ' (fence, roof and well).', choices: [['Close', null]] });
      return openDialog(world, { name, text: 'Cleared and you have the materials. Repair the fence, roof and well?', choices: [['Repair (' + needText(h.repair) + ')', () => { for (const k of Object.keys(h.repair)) inv(sv, k, -h.repair[k]); sv.plots[h.id] = 2; setHomestead(world, h, 2, false); say('Homestead repaired — sleep here, refill at the well, and get planting.', '#ffd24a', 4); sfx('ow_quest'); }], ['Not now', null]] });
    }
    openDialog(world, { name, text: h.name + ' is yours and working. The house sleeps you and the well is sweet again.', choices: [['Close', null]] });
  }
  const nearestOpen = (world, tx, ty) => { for (let r = 0; r < 6; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (walkable(world, tx + dx, ty + dy)) return [tx + dx, ty + dy]; return [tx, ty]; };
  const clearSpots = (world) => { for (const n of world.npcs) n.def.spots = n.def.spots.map(q => nearestOpen(world, ...q)); };
  function s_credits(world, d) { const st = world.state || (typeof GAME !== 'undefined' && GAME.state); if (st) { st.credits = (st.credits | 0) + d; world.sv.stats.earned = (world.sv.stats.earned | 0) + d; } }
  function removeEntity(world, e) {
    const i = world.E.indexOf(e); if (i >= 0) world.E.splice(i, 1);
    delete world.byId[e.id]; world.staticSorted = null;
  }
  // Drop expired crash events, roll today's (0–2), and add their entities. Returns the
  // morning notice for the day card, or null.
  function tickEvents(world) {
    const sv = world.sv; sv.events = Array.isArray(sv.events) ? sv.events : [];
    for (const ev of sv.events.filter(ev => ev.until <= sv.day)) { const e = world.byId[ev.id]; if (e) removeEntity(world, e); }
    sv.events = sv.events.filter(ev => ev.until > sv.day);
    let news = null;
    const fh = world.byId.farmhouse, count = Math.random() < 0.7 ? (Math.random() < 0.3 ? 2 : 1) : 0;
    for (let n = 0; n < count; n++) {
      const type = EVENT_TYPES[Math.floor(Math.random() * EVENT_TYPES.length)], def = SITES[type], half = Math.floor(def.fw / 2);
      for (let tries = 0; tries < 200; tries++) {
        const x = 6 + Math.floor(Math.random() * (MW - 12)), y = 6 + Math.floor(Math.random() * (MH - 12));
        if (fh && Math.hypot(x - fh.tx, y - fh.ty) < 22) continue;
        let ok = true;
        for (let yy = y - 1; yy <= y + 1 && ok; yy++) for (let xx = x - half - 1; xx <= x - half + def.fw; xx++) { const i = idx(xx, yy); if (!inMap(xx, yy) || world.reserved[i] || GSOLID[world.ground[i]] || world.solid[i] || world.ground[i] === G.SOIL) { ok = false; break; } }
        if (!ok) continue;
        const ev = { id: 'ev_' + sv.day + '_' + n + '_' + x + '_' + y, type, tx: x, ty: y, until: sv.day + EVENT_DAYS };
        sv.events.push(ev); spawnEvent(world, ev);
        if (fh) { const dir = HallView.bearing(x - fh.tx, y - fh.ty, !world.areas); news = (type === 'cache' ? 'A supply capsule came down to the ' : 'Something crashed to the ') + dir + '. Your map shows where to look, for ' + EVENT_DAYS + ' days'; }
        break;
      }
    }
    return news;
  }
  // a crash saved by an older build may lie where a building, a landmark or its path stands now
  const eventBlocked = (world, ev) => { const fw = SITES[ev.type].fw, x0 = ev.tx - Math.floor(fw / 2); for (let x = x0; x < x0 + fw; x++) if (!walkable(world, x, ev.ty) || world.reserved[idx(x, ev.ty)] || world.ground[idx(x, ev.ty)] === G.SOIL) return true; return false; };
  function clearEvent(world, ev) {   // nudge it to the nearest free ground
    for (let r = 0; r <= 9; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const at = { type: ev.type, tx: ev.tx + dx, ty: ev.ty + dy }; if (Math.max(Math.abs(dx), Math.abs(dy)) === r && !eventBlocked(world, at)) { ev.tx = at.tx; ev.ty = at.ty; return true; } }
    return false;
  }
  function spawnEvent(world, ev) {
    const def = SITES[ev.type];
    const e = { id: ev.id, kind: 'site', key: 'site_' + world.def.set + '_' + ev.type, x: (ev.tx - Math.floor(def.fw / 2) + def.fw / 2) * T, y: (ev.ty + 0.95) * T, h: def.h, name: def.name, tx: ev.tx, ty: ev.ty, site: ev.type, event: true, solid: true, fw: def.fw };
    world.E.push(e); world.byId[e.id] = e; world.staticSorted = null; return e;
  }
  function inv(sv, k, d) { sv.inv[k] = Math.max(0, (sv.inv[k] || 0) + d); return sv.inv[k]; }
  function burst(fx, fy, col, n) { const { x, y } = drawnAt({ x: fx, y: fy }); for (let i = 0; i < n; i++) parts.push({ x, y: y - 20, vx: (Math.random() - 0.5) * 120, vy: -60 - Math.random() * 90, life: 0.5 + Math.random() * 0.3, col }); }

  // ── work: the swing behind an action ─────────────────────────────────────
  // doAction() is the effect: soil turns, wood drops, sound and chips. A job done by hand
  // plays a move on the hero, and the effect lands on that move's contact frame. The
  // wind-up runs during the last steps of the walk, so an ordered job lands on arrival as
  // it always has; ordered from where the hero already stands it lands LEAD later. From
  // arrival on the job is accepted: moving, a new touch or leaving lands it at once
  // (landWork), so a hit is never lost, doubled, or paid for twice.
  //   clip: rig clip · from/top/hit/end: clip phases where it starts, is fully raised, lands,
  //   and lets go · tail: seconds from hit to end · reach: px from the feet to the contact spot ·
  //   row: seconds given to each bed of a stroke before walking on
  const LEAD = 0.08, WIND = 0.2, CARRY = 1.6, SLIDE = 1 / 14;   // SLIDE: s the hero coasts after the stick or path lets go
  const MOVES = {
    hoe:   { clip: 'hoe',   from: 0.12, top: 0.34, hit: 0.47, end: 0.8,  tail: 0.42, reach: [21, 12], row: 0.2 },
    chop:  { clip: 'chop',  from: 0.12, top: 0.33, hit: 0.46, end: 0.7,  tail: 0.32, reach: [30, 18] },
    mine:  { clip: 'mine',  from: 0.12, top: 0.36, hit: 0.48, end: 0.72, tail: 0.32, reach: [26, 14] },
    water: { clip: 'water', from: 0,    top: 0.1,  hit: 0.2,  end: 0.55, tail: 0.8,  reach: [20, 12], row: 0.3 },
    reach: { clip: 'pick',  from: 0,    top: 0.12, hit: 0.24, end: 0.34, tail: 0.22, reach: [19, 12], row: 0.15 },
    pull:  { clip: 'pick',  from: 0,    top: 0.2,  hit: 0.36, end: 0.9,  tail: 0.95, reach: [19, 12], row: 0.3 },
  };
  const BESIDE = { reach: [36, 30] };
  const JOB = { till: 'hoe', fill: 'hoe', plant: 'reach', water: 'water', refill: 'water', harvest: 'pull', brush: 'reach', cut: 'reach', salvage: 'mine', chest: 'reach', pickup: 'reach', fruit: 'reach', fell: 'chop' };
  const moveOf = a => MOVES[a.type === 'node' ? (MINEY[a.ent.node] ? 'mine' : a.ent.node === 'berry' ? 'reach' : 'chop') : JOB[a.type]] || null;
  // What each tool does to a bed, and whether tile i can take it now.
  const TOOLS = { hand: 'harvest', hoe: 'till', seeds: 'plant', can: 'water' };
  const ripe = c => c.prog >= SEEDS[c.sp].days;
  function takes(world, i, job) {
    const F = fieldOf(world), c = F.crops[i], g = world.ground[i], R = ruleOf(world), k = treeOn(F, i); if (k !== undefined) return job === 'water' && thirsts(F.trees[k]); if (postOn(F, i)) return false;
    if (job === 'brush' || job === 'cut') return !!R && R.job === job && !!c && !ripe(c) && c.over > 0;
    return job === 'till' ? g !== G.SOIL && GFAM[g] < 2 && digs(world, i) && !world.solid[i] : job === 'fill' ? g === G.SOIL && !(c && ripe(c)) : job === 'plant' ? !c && g === G.SOIL : job === 'water' ? !!c && !ripe(c) && !c.wet && !waits(world, i) : !!c && ripe(c);
  }
  const handJob = (world, i) => { const R = ruleOf(world); return R && R.job && takes(world, i, R.job) ? R.job : 'harvest'; };
  const seedOf = (world) => world.def.crops[world.seedSel % world.def.crops.length];
  const bedJob = (world, i, job, dir) => ({ type: job, i, dir, sp: seedOf(world), x: (i % MW + 0.5) * T, y: (((i / MW) | 0) + 0.5) * T, goal: { tx: i % MW, ty: (i / MW) | 0 }, range: T * 1.3 });
  const square = (i, mw, n) => range(-n, n + 1).flatMap(dy => range(-n, n + 1).map(dx => i + dy * mw + dx)), around = (i, mw) => square(i, mw, 1).filter(j => j !== i);   // beds never touch the map's edge
  // The beds one swing works (the hoe's level also counts for brushing ash, the axe's for cutting vines), the ordered one first: 1, then 3 in a line, then 3x3.
  // A tap centres on its bed. In a stroke a.dir is the way the finger went, and the tool reaches ahead that way.
  const reachOf = (s, a) => a.type === 'till' ? level('hoe', s) : a.type === 'water' ? level('can', s) : a.type === 'brush' ? level('hoe', s) : a.type === 'cut' ? level('axe', s) : 1;
  function swingBeds(s, a) {
    const lvl = reachOf(s, a), [dx, dy] = a.dir || [0, 0], c = a.i + dx + dy * MW;
    return [...new Set(lvl === 1 ? [a.i] : [a.i, ...(lvl === 2 ? (dy ? [c - MW, c, c + MW] : [c - 1, c, c + 1]) : [c, ...around(c, MW)])])].filter(i => takes(w, i, a.type));
  }
  // Is there work at a bed of a stroke? At level 3 the beds either side of the stroke count too.
  const wanted = (world, s, a) => (reachOf(s, a) === 3 ? a.dir[0] ? [a.i, a.i - MW, a.i + MW] : [a.i, a.i - 1, a.i + 1] : [a.i]).some(i => takes(world, i, a.type));
  // Nothing to swing at: doAction only says why (no seeds, dry can, empty chest).
  const refused = (world, s, a) => a.type === 'node' ? notYours(world) : a.type === 'till' ? fieldOf(world).tilled.length >= mostBeds(world) : a.type === 'fill' ? !!fieldOf(world).crops[a.i] : a.type === 'plant' ? (s.seedBag[a.sp] | 0) <= 0 : a.type === 'water' ? world.sv.can <= 0 : a.type === 'chest' && a.ent.opened;
  // Distance to the job in reaches: 1 = the tool lands on it. ahead: seconds of coasting to allow for.
  const reaches = (p, a, m, ahead) => Math.hypot((a.x - p.x - (p.vx || 0) * p.pace * ahead) / m.reach[0], (a.y - p.y - (p.vy || 0) * p.pace * ahead) / m.reach[hallOf(w) ? 0 : 1]);   // a turned floor is not squashed
  function newSwing(world, s, a) {
    const m = moveOf(a), old = world.player.swing;
    world.player.carry = null;
    return { m, a, s, u: 0, hit: false, t: 0, step: 30, from: old && old.m.clip === m.clip ? swingPhase(world.player) : m.from,   // struck again mid follow-through: lift from there
      item: a.type === 'harvest' ? SEEDS[fieldOf(world).crops[a.i].sp].key + '3' : null };
  }
  function startWork(world, s, a) {
    const p = world.player, m = moveOf(a);
    faceToward(p, a.x, a.y);
    if (!m || refused(world, s, a)) { p.swing = null; doAction(world, s, a); return; }
    if (!p.swing || p.swing.a !== a || p.swing.hit) p.swing = newSwing(world, s, a);
    p.swing.due = true; if (p.swing.u > 0.85) landWork(world);
  }
  // A stroke: dragging from a bed queues all beds from there to the finger that can take the tool, a straight row, or a block once the finger is two rows off; the
  // hero works them in order, up one row and down the next. Each bed is checked again when its turn comes, so nothing is wasted.
  function crossBeds(world, x, y) {
    const p = world.player, q = ptr, tx = clamp(Math.floor(x / T), 0, MW - 1), ty = clamp(Math.floor(y / T), 0, MH - 1), at = idx(tx, ty); if (!q.from) { q.from = [Math.floor(q.wx / T), Math.floor(q.wy / T)]; q.kept = p.queue.slice(); } if (q.tile === at) return; q.tile = at;
    const [fx, fy] = q.from, over = Math.abs(tx - fx) >= Math.abs(ty - fy), along = over ? tx - fx : ty - fy, off = over ? ty - fy : tx - fx, side = Math.abs(off) < 2 && Math.abs(along) > 1 ? 0 : off, u = Math.sign(along) || 1, v = Math.sign(side) || 1, n = Math.abs(along) + 1, rows = Math.abs(side) + 1;
    const job = i => q.stroke === 'harvest' ? handJob(world, i) : q.stroke, wide = rows > 2 && reachOf(q.s, { type: job(idx(fx, fy)) }) === 3, lanes = wide ? range(0, Math.ceil(rows / 3)).map(k => Math.min(k * 3 + 1, rows - 2)) : range(0, rows);   // a tool that works three rows at once walks down the middle one
    const doing = p.act || (p.swing && p.swing.due ? p.swing.a : null), list = q.kept.filter(a => p.queue.includes(a)), have = new Set(list.map(a => a.i)); if (doing) have.add(doing.i);
    lanes.forEach((r, k) => { for (let c = 0; c < n; c++) { const d = k % 2 ? n - 1 - c : c, go = k % 2 ? -u : u, i = over ? idx(fx + d * u, fy + r * v) : idx(fx + r * v, fy + d * u); if (have.has(i)) continue; const a = bedJob(world, i, job(i), over ? [go, 0] : [0, go]); if (wanted(world, q.s, a)) { have.add(i); list.push(a); } } });
    p.queue = list;
  }
  function nextBed(world, s) {
    const p = world.player;
    while (p.queue.length) {
      const a = p.queue.shift(); if (!wanted(world, s, a)) continue;
      if (refused(world, s, a)) { doAction(world, s, a); p.queue = null; return; }   // says what ran out
      p.path = findPath(world, Math.floor(p.x / T), Math.floor(p.y / T), a.goal.tx, a.goal.ty, p.x, p.y); if (!p.path) continue;
      p.act = a; p.wpT = 0; p.wpD = null; return;
    }
    if (!(ptr && ptr.stroke)) p.queue = null;
  }
  function landWork(world) {
    const q = world.player.swing; if (!q || !q.due) return;
    q.due = false; q.hit = true; q.u = 1; q.t = 0; doAction(world, q.s, q.a);
  }
  function tickWork(world, dt) {
    const p = world.player, q = p.swing;
    if (p.talk > 0) p.talk = world.dlg ? p.talk - dt : 0;
    if (!q) { if (p.carry && (p.carry.t -= dt) <= 0) p.carry = null; return; }
    if (q.due) { q.u += dt / LEAD; if (q.u > 0.999) landWork(world); }
    else if (q.hit) { q.t += dt; if (!p.work && q.t >= q.m.tail) p.swing = null; }
    else if (p.act !== q.a) p.swing = null;   // the walk there was called off
  }
  // Phase of the clip for the job in hand: lift, strike, then follow-through, or the next lift while holding.
  function swingPhase(p) {
    const q = p.swing, m = q.m, ease = t => t * t * (3 - 2 * t), mix = (a, b, t) => a + (b - a) * t, strike = t => mix(m.top, m.hit, Math.pow(t, 1.6));
    if (!q.hit) return q.u < 0.5 ? mix(q.from, m.top, ease(q.u * 2)) : strike(Math.min(1, q.u * 2 - 1));
    if (!p.work) return mix(m.hit, m.end, Math.min(1, q.t / m.tail));
    const k = clamp(1 - p.work.t / WORK_GAP, 0, 1);
    return k < 0.2 ? m.hit + k * 0.35 : k < 0.68 ? mix(m.hit + 0.07, 1 + m.top, ease((k - 0.2) / 0.48)) % 1 : strike((k - 0.68) / 0.32);
  }

  function doAction(world, s, a) { act(world, s, a); if (world.tract) LandBuild.keep(world.tract); }
  function act(world, s, a) {
    const sv = world.sv, p = world.player, F = fieldOf(world);
    p.jolt = 0.25; p.punch = 0.22;
    if (a.type === 'till') {
      const want = swingBeds(s, a), beds = want.slice(0, Math.max(0, mostBeds(world) - F.tilled.length)); if (beds.length < want.length) world.tip = { text: fullText(world), t: 6 }; if (!beds.length) return;
      for (const i of beds) { world.ground[i] = G.SOIL; F.tilled.push(i); dirtyTile(i); burst((i % MW + 0.5) * T, (((i / MW) | 0) + 0.5) * T, '#8a5a30', 8); } if (world.tract) rebuildSolid(world); else if (atHome(world)) { for (const i of beds) for (const id of ['n_', 'f_home_']) { const k = id + i % MW + '_' + ((i / MW) | 0); if (sv.gone[k]) sv.gone[k] = FOREVER; } if (beds.some(i => overgrown(world, i))) settleLand(world); } sfx('ow_dig'); cam.shake = 2; return;
    }
    if (a.type === 'fill') {
      const c = F.crops[a.i]; if (!c) { fillIn(world, a.i); return; }
      openDialog(world, { name: SEEDS[c.sp].name, text: 'This is still growing. Dig it up? The seed is lost, and the bed is filled in.', choices: [['Dig it up', () => fillIn(world, a.i)], ['Leave it', null]] }); return;
    }
    if (a.type === 'plant') {
      if (F.crops[a.i]) return;
      const sp = a.sp || seedOf(world);
      if ((s.seedBag[sp] | 0) <= 0) { say('No ' + SEEDS[sp].name.toLowerCase() + ' seeds. ' + world.def.folk[2].name + ' at the ' + world.byId.guild.name + ' sells them.', '#ff9a3c'); return; }
      s.seedBag[sp]--; const fert = (sv.inv.fertilizer | 0) > 0; if (fert) inv(sv, 'fertilizer', -1);
      const R = ruleOf(world), c = F.crops[a.i] = { sp, prog: fert ? 1 : 0, wet: sv.weather === 'rain' || (R && R.moist) ? 1 : 0 }; if (R && R.noon && sv.time >= R.noon) c.sip = 1;   // planted in the afternoon: the noon drink is not held against it
      if (waits(world, a.i)) world.tip = { text: R.wait, t: 4 }; burst(a.x, a.y, '#9fd36a', 6); sfx('ow_plant'); floatText(a.x, a.y, SEEDS[sp].name + (fert ? ' +fertilizer' : ''), '#cfe8b0'); return;
    }
    if (a.type === 'water') {
      const beds = swingBeds(s, a); if (!beds.length) return;
      if (sv.can <= 0) { say('Watering can is empty. Refill at a well or the stream.', '#6fb7ff'); return; }
      for (const i of beds) { if (sv.can <= 0) break; const k = treeOn(F, i), c = k === undefined ? F.crops[i] : F.trees[k]; if (c.wet) continue; sv.can--; c.wet = 1; burst((i % MW + 0.5) * T, (((i / MW) | 0) + 0.5) * T, '#6fb7ff', 8); } sfx('ow_water'); return;
    }
    if (a.type === 'brush' || a.type === 'cut') {
      const beds = swingBeds(s, a); for (const i of beds) { F.crops[i].over = 0; for (const col of a.type === 'cut' ? ['#3f9a70', '#ff8fc0'] : ['#a9a2a2', '#8a8484']) burst((i % MW + 0.5) * T, (((i / MW) | 0) + 0.7) * T, col, 5); } if (beds.length) sfx('ow_pick'); return;
    }
    if (a.type === 'harvest') {
      const c = F.crops[a.i]; if (!c) return; delete F.crops[a.i];
      const n = SEEDS[c.sp].n + (c.dry ? 0 : (ruleOf(world) || {}).care || 1) + (Math.random() < LUCK ? 1 : 0);   // full care: watered every day it grew, or what the world's rule asks instead
      inv(sv, c.sp, n); sv.stats.harvest = (sv.stats.harvest | 0) + n; const seed = hasRing('mira', s) && Math.random() < 0.25; if (seed) s.seedBag[c.sp] = (s.seedBag[c.sp] | 0) + 1;
      floatText(a.x, a.y, '+' + n + ' ' + SEEDS[c.sp].name + (c.dry ? '' : ' · full care') + (seed ? ' +1 seed' : ''), '#ffd24a'); burst(a.x, a.y, '#ffd24a', 10); sfx('ow_harvest'); return;
    }
    if (a.type === 'piece') { openPiece(world, a.i); return; }
    if (a.type === 'tree') { openTree(world, a.ent); return; }
    if (a.type === 'fruit') {
      const { ent: e, ent: { t } } = a, row = TREE[t.id], [k, many_] = row.fruit; if (!laden(t) || sv.trees[e.tree] !== t) return;
      t.prog = row.days - row.every; inv(sv, k, row.n); sv.stats.harvest = (sv.stats.harvest | 0) + row.n; (s.picked = s.picked || {})[k] = 1; hitFx[e.id] = 0.45; cam.shake = 1;
      floatText(e.x, e.y - 40, '+' + row.n + ' ' + (row.n > 1 ? many_ : row.name), '#ffd24a'); for (const c of [row.look.fruit.c, row.look.leaf[1]]) burst(e.x, e.y - 30, '#' + c.toString(16).padStart(6, '0'), 9); sfx('ow_harvest'); rebuildSolid(world); return;
    }
    if (a.type === 'fell') {
      const e = a.ent; if (sv.trees[e.tree] !== e.t) return; const n = ORCHARD.wood[young(e.t) ? 'young' : 'grown']; delete sv.trees[e.tree]; inv(sv, 'wood', n); cam.shake = 2; sfx('ow_fall'); burst(e.x, e.y - 30, '#a86a3a', 12); floatText(e.x, e.y - 20, '+' + n + ' Wood', '#ffd24a'); rebuildSolid(world); return;
    }
    if (a.type === 'refill') { sv.can = canMax(s); floatText(p.x, p.y, 'Can filled', '#9fd0ff'); burst(a.x, a.y, '#6fb7ff', 6); sfx('ow_water'); return; }
    if (a.type === 'node') {
      const e = a.ent, nd = NODES[e.node]; if (notYours(world)) { say('This wood is not yours yet. The deed is at the sign.', '#ffb45e'); return; }
      sv.hits = sv.hits || {};
      const left = Math.min(sv.hits[e.id] == null ? 9 : sv.hits[e.id], hitsOf(e.node, s)) - 1;
      hitFx[e.id] = 0.3; cam.shake = e.node === 'berry' ? 0.5 : 1.2;
      sfx(MINEY[e.node] ? 'ow_mine' : e.node === 'berry' ? 'ow_pick' : 'ow_chop');
      burst(e.x, e.y - 10, e.node === 'crystal' ? '#9fe8ff' : MINEY[e.node] ? '#c8c8d0' : e.node === 'berry' ? '#7a4cff' : '#a86a3a', 6);
      if (left > 0) { sv.hits[e.id] = left; p.work = { a, t: WORK_GAP, on: ownLand(world) }; if (areaOf(world)) settleLand(world); return; }
      delete sv.hits[e.id]; p.work = null;
      const n = nd.n[0] + Math.floor(Math.random() * (nd.n[1] - nd.n[0] + 1)) + bonusOf(e.node, s);
      inv(sv, nd.yield, n); sv.stats[e.node] = (sv.stats[e.node] | 0) + 1; floatText(e.x, e.y - 20, '+' + n + ' ' + GOODS[nd.yield].name, '#ffd24a');
      burst(e.x, e.y - 30, '#ffffff', 10); sfx('ow_fall');
      if (ownLand(world)) { LandBuild.fell(world.tract, e.node, e.tx, e.ty); world.near = null; } else sv.gone[e.id] = onOwn(world, e) && (e.node !== 'berry' || tool === 'hoe') ? FOREVER : sv.day + nd.regrow;   // on one's own land it is gone for good
      rebuildSolid(world); return;
    }
    if (a.type === 'salvage') {
      const e = a.ent, def = SITES[e.site];
      sv.hits = sv.hits || {};
      const left = (sv.hits[e.id] == null ? def.hits : sv.hits[e.id]) - 1;
      hitFx[e.id] = 0.3; cam.shake = 1.2; sfx('ow_mine'); burst(e.x, e.y - 20, '#c8b48a', 7);
      if (left > 0) { sv.hits[e.id] = left; p.work = { a, t: WORK_GAP }; return; }
      delete sv.hits[e.id]; p.work = null;
      const got = rollLoot(world, s, lootFor(world, e));
      sv.stats.salvage = (sv.stats.salvage | 0) + 1;
      floatText(e.x, e.y - 30, 'Salvaged!', '#ffd24a'); burst(e.x, e.y - 30, '#ffffff', 12); sfx('ow_harvest');
      say('Salvaged: ' + got.join(', '), '#ffd24a', 3.2);
      if (e.event) { sv.events = (sv.events || []).filter(ev => ev.id !== e.id); removeEntity(world, e); }
      else sv.gone[e.id] = sv.day + SITE_RESET;
      p.carry = { t: CARRY }; rebuildSolid(world); return;
    }
    if (a.type === 'chest') {
      const e = a.ent; if (e.opened) { say('Empty. Someone was here first — you.', '#9aa7b8', 2); return; }
      const got = rollLoot(world, s, { rolls: [3, 4], credits: [40, 120], rich: 1 });
      if (world.ikind === 'cave') { inv(sv, 'crystal', 2); got.push('2 Crystal'); }
      p.carry = { t: CARRY }; sv.flags[e.id] = 1; e.opened = true; e.key = 'dng_' + world.def.set + '_chest_open'; sv.stats.chests = (sv.stats.chests | 0) + 1;
      burst(e.x, e.y - 20, '#ffd24a', 12); sfx('ow_harvest'); say('Chest: ' + got.join(', '), '#ffd24a', 3.2); rebuildSolid(world); return;
    }
    if (a.type === 'shrine') {
      const e = a.ent, seen = sv.flags[e.id] | 0, L = CAVES.RECORDS[world.ikind] || CAVES.RECORDS.cave, text = L[Math.min(seen, L.length - 1)];
      let hint = '';
      const par = topOf(world), fh = par.byId.farmhouse, hid = x => x.event ? lostCrashes(par).some(ev => ev.id === x.id) : !sv.marks[x.id] && !par.seen[Math.floor(x.ty / CELL) * par.cw + Math.floor(x.tx / CELL)];
      const target = par.E.filter(x => x.kind === 'site' && !isGone(par, x)).sort((a1, b1) => hid(b1) - hid(a1) || Math.hypot(a1.x - fh.x, a1.y - fh.y) - Math.hypot(b1.x - fh.x, b1.y - fh.y))[0];   // something new first
      if (target) { if (target.event) for (const ev of sv.events) { if (ev.id === target.id) ev.found = 1; } else sv.marks[target.id] = 1; hint = ' Your map now marks ' + (target.event ? 'a fresh crash' : 'a wreck') + ' to the ' + HallView.bearing(target.tx - fh.tx, target.ty - fh.ty, !par.areas) + ' of your farm.'; }
      if (!seen) { const c = world.def.crops[0]; s.seedBag[c] = (s.seedBag[c] | 0) + 3; hint += ' Tucked behind the slab: 3 ' + SEEDS[c].name + ' seeds.'; }
      sv.flags[e.id] = seen + 1; sfx('ow_talk');
      openDialog(world, { name: 'Records', text: text + hint, choices: [['Close', null]] }); return;
    }
    if (a.type === 'relic') { analyzeRelic(world, s, a.ent); return; }
    if (a.type === 'ring') { openRing(world, s); return; }
    if (a.type === 'landmark') {
      const e = a.ent; let text = e.lm.about;
      if (sv.flags[e.id] !== 2) {
        const got = rollLoot(world, s, landmarkLoot(world, e)), n = 2 + Math.floor(farOut(world, e) / 30); inv(sv, 'crystal', n); got.push(n + ' Crystal');
        sv.flags[e.id] = 2; p.carry = { t: CARRY }; burst(e.x, e.y - 20, '#ffd24a', 14); sfx('ow_harvest'); text += '\n\nSomeone left a store here: ' + got.join(', ') + '.';
      }
      const row = pastimeOf(world, e), carry = p.carry; openDialog(world, { name: e.name, text, choices: [...(row ? [[row.ask, () => startPlay(world, s, e, row)]] : []), ['Close', null]] }); p.carry = carry; return;
    }
    if (a.type === 'jump') { if (gateShut(s)) return; world.jumping = a.to; world.fade = 0; world.fadeDir = 1; world.fadeMsg = ''; world.light = gateCol(a.to); burst(p.x, p.y - 20, gateCol(world.key), 22); sfx('mark_bell_4'); return; }
    if (a.type === 'pickup') {
      const e = a.ent; p.carry = { t: CARRY, item: e.key }; inv(sv, e.good, 1); sv.flags['core_' + world.key] = 1; removeEntity(world, e); rebuildSolid(world);
      const q = world.def.quests['q_core_' + world.key], giver = q && world.def.folk.find(f => f.id === q.giver);
      burst(e.x, e.y - 20, '#9fe8ff', 14); sfx('ow_quest'); say('Power core recovered — take it back to ' + (giver ? giver.name : 'town') + '.', '#9fe8ff', 4); return;
    }
    if (a.type === 'talk') { openTalk(world, s, a.ent); return; }
    if (a.type === 'use') {
      const e = a.ent;
      if (e.field) openField(world, s);
      else if (e.deed) openDeed(world, s);
      else if (e.kind === 'gate') openGate(world, s, e);
      else if (e.built) useBuilt(world, s, e);
      else if (e.met && !canEnter(world, e)) openMet(world, s, e.met);
      else if (e.kind === 'thing') useThing(world, s, e);
      else if (canEnter(world, e)) enterInterior(world, s, e);
      else if (e.use === 'launch') openShip(world, s);
      else if (e.use === 'bed' && e.id !== 'farmhouse') openBed(world, s, true);
      else if (e.use === 'cottage') knock(world, s, e);
      else if (e.use === 'stall') openShop(world, s);
      else if (e.use === 'craft') openCraft(world, s);
      else if (e.use === 'barn') openBarn(world, s, e.barn);
      else if (MENU[e.use]) serve(world, s, e);
      else if (e.kind === 'door' && e.exit) leaveInterior(world);
      else if (e.kind === 'door') {
        if (e.sealed && !sealReady(world)) openDialog(world, { name: e.name, text: 'A round stone door, shut tight. A ring is cut into it, and the ring has a gap. The town knows this place: finish the job board and it will open for you.', choices: [['Close', null]] });
        else if (e.sealed && !sv.flags.vault_open) openSeal(world, s, e);
        else if (e.asks) openDialog(world, { name: e.name, text: e.tells || 'It goes on down, and it is darker there. Whoever dug here went on. Nothing below will hurt you, and nothing here is lost if you stay up.', choices: [['Go down', () => goThrough(e.id)], ['Not now', null]] });
        else if (wayOf(world, e)) goThrough(e.id);
        else enterInterior(world, s, e);
      }
      else if (e.kind === 'sign' && e.plot) openHomesteadDialog(world, s, world.plots.find(p => p.id === e.plot));
      else if (e.kind === 'sign') openDialog(world, { name: 'Signpost', text: e.text, choices: [['Close', null]] });
      return;
    }
  }

  const questOpen = (world, qid) => { const q = world.def.quests[qid]; return !!q && (!q.after || (world.sv.quests[q.after] | 0) === 2); };
  // ── Town Hall orders ─────────────────────────────────────────────────────
  // Three at a time, one of each kind: a native crop, another world's crop, something cooked. sv.orders appears at the
  // first visit to the hall. until = last day it can be filled; a missed one is simply replaced by another.
  const ORDERS = ['crop', 'haul', 'cook'];
  function fillOrders(world, filled) {
    const sv = world.sv, D = world.def, one = a => a[Math.floor(Math.random() * a.length)], some = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
    sv.orders = (sv.orders || []).filter(o => o !== filled && o.until >= sv.day);
    for (const kind of ORDERS) {
      if (sv.orders.some(o => o.kind === kind)) continue;
      const away = one(Object.keys(WORLD_DEFS).filter(k => k !== world.key)), A = WORLD_DEFS[away];
      const k = one((kind === 'crop' ? [...D.crops, ...Object.keys(ORCHARD.GOODS).filter(k => GOODS[k].home === world.key && (!GOODS[k].afterPick || (world.state.picked || {})[k]))] : kind === 'haul' ? A.crops : ['stew_' + world.key, 'preserve_' + world.key, ...(sv.barn.length ? ['dish_' + world.key, ANIMALS[world.key].good] : [])]).filter(k => !filled || k !== filled.k));
      const n = GD(k).fruit ? GD(k).n : kind === 'crop' ? some(4, 8) : kind === 'haul' ? some(5, 10) : some(2, 3), v = n * GD(k).sell, grow = GD(k).days || 5;
      const pay = clamp(Math.round(v * (kind === 'haul' ? 2.8 + Math.random() * 0.2 : 1.5 + Math.random() * 0.9) / 5) * 5, Math.ceil(v * 1.5), v * 3);   // a haul beats the Guild's 2x and its best friend price
      const who = kind === 'cook' ? (D.base ? BASE.cantina[1] : 'Cantina') : kind === 'crop' && Math.random() < 0.5 ? one(A.folk).name + ', ' + A.name : one(D.folk).name;
      sv.orders.push({ kind, who, k, n, pay, until: sv.day + clamp(grow + some(1, 3), 3, 8) });
    }
    sv.orders.sort((a, b) => ORDERS.indexOf(a.kind) - ORDERS.indexOf(b.kind));
  }
  const daysLeft = (sv, o) => o.until === sv.day ? 'today' : o.until - sv.day + (o.until - sv.day === 1 ? ' day' : ' days');
  // Orders and the forge take goods from the bag first, then from the ship's hold.
  const stock = (world, s, k) => (world.sv.inv[k] | 0) + held(s, k);
  function spend(world, s, k, n) { const b = Math.min(n, world.sv.inv[k] | 0); inv(world.sv, k, -b); if (n > b) s.planetCargo[k] = held(s, k) - (n - b); }
  function jobList(world) {
    const sv = world.sv, QS = world.def.quests;
    return Object.keys(QS).map(q => {
      const st = sv.quests[q] | 0, Qd = QS[q], open = questOpen(world, q);
      return { mark: st === 2 ? '✓ ' : st === 1 ? '▸ ' : open ? '• ' : '🔒 ', text: (world.def.folk.find(n => n.id === Qd.giver) || {}).name + ': ' + Object.keys(Qd.need).map(k => many(Qd.need[k], k).toLowerCase()).join(', '), pay: Qd.reward + '◈', state: st === 2 ? 'done' : st === 1 ? 'active' : open ? '' : 'later' };
    });
  }
  const boardText = (world) => jobList(world).map(j => j.mark + j.text + ' — ' + j.pay + (j.state && ' (' + j.state + ')')).join('\n');
  function openHall(world, s, tab, swap) {
    const sv = world.sv, el = mayorEligible(world), farms = farmsOwned(world), total = farmsIn(world), mayor = sv.flags.mayor;
    if (!sv.orders) fillOrders(world);
    const d = { name: world.byId.hall.name + ' (' + world.def.name + ')', shop: true, tabs: [['orders', 'Orders'], ['jobs', 'Town jobs'], ['standing', 'Standing'], ...(mayor ? [['projects', 'Projects']] : [])], slot: 3, foot: talkKey(world, 3), tab: tab || 'orders', open: t => openHall(world, s, t), rows: [] };
    if (d.tab === 'orders') {
      d.text = swap ? 'Which one would you rather not see again?' : 'Paid on delivery, from your bag and the ship\'s hold.';
      if (friendAt(world, 3) && sv.swapped !== sv.day) d.foot = [...d.foot, swap ? ['keep', 'Keep them', '#cfd6e0'] : ['choose', 'Swap one today', GREEN]];
      for (const o of sv.orders) { const have = Math.min(o.n, stock(world, s, o.k)); d.rows.push({ order: o, mode: 'deliver', ...(GD(o.k).fruit ? { pic: o.k, em: GD(o.k).em } : null), label: (GD(o.k).fruit ? '' : GD(o.k).em + ' ') + many(o.n, o.k) + (o.kind === 'haul' ? ' from ' + WORLD_DEFS[SEEDS[o.k].home].name : '') + ' · ' + o.pay + '◈', sub: (o.until === sv.day ? '⚠ ' : '') + o.who + ' · ' + daysLeft(sv, o) + ' · have ' + have + '/' + o.n, hot: o.until === sv.day, acts: [swap ? ['swap', 'Swap', 76, GOLD] : ['deliver', 'Deliver', 76, have >= o.n ? GREEN : DIM]] }); }
    } else if (d.tab === 'jobs') {
      d.text = 'Talk to the giver to take a job or hand it in.';
      for (const j of jobList(world)) d.rows.push({ label: j.mark + j.text, sub: j.pay + (j.state && ' · ' + j.state), acts: [] });
    } else if (d.tab === 'projects') {
      const busy = pending(sv); d.text = 'What the town builds next, one thing at a time. The stall trades like the ' + world.byId.guild.name + '.';
      for (const id of Object.keys(TOWN)) { const P = TOWN[id], day = sv.town[id], left = day - sv.day; d.rows.push({ id, mode: 'project', cost: P.cost, em: P.em, label: P.name + (day ? '' : ' · ' + P.days + ' days'), sub: !day ? bill(world, s, P.cost) : left > 0 ? 'Being built: ready in ' + left + (left === 1 ? ' day' : ' days') : '✓ Built', acts: day ? [] : [['project', 'Build', 76, busy || missing(world, s, P.cost).length ? DIM : GREEN]] }); }
    } else {
      const jobs = questChain(world.def), done = jobs.filter(q => (sv.quests[q] | 0) === 2).length, row = (ok, label, sub) => d.rows.push({ label: (ok ? '✓ ' : '○ ') + label, sub, acts: [] });
      d.text = 'Standing: ' + rankName(world) + '. ' + (mayor ? 'Your hall now. The levy comes in each morning.' : 'Meet all four and the council will back you for mayor.');
      row(el.rank, 'Working farms ' + farms + '/' + total, 'more ground at home, and the three homesteads');
      row(el.quests, 'Town jobs ' + done + '/' + jobs.length, 'see the Town jobs tab');
      row(el.friends >= MAYOR_FRIENDS, 'Friends ' + el.friends + '/' + MAYOR_FRIENDS, 'townsfolk at ♥');
      if (!mayor) { const rich = (s.credits | 0) >= MAYOR_FEE; row(rich, 'Campaign fund ' + MAYOR_FEE + '◈', 'you have ' + (s.credits | 0) + '◈'); d.foot = [...d.foot, ['mayor', 'Run for mayor (' + MAYOR_FEE + '◈)', rich && el.rank && el.quests && el.friends >= MAYOR_FRIENDS ? GREEN : DIM]]; }
    }
    openDialog(world, d);
  }
  // ── the forge: tool levels, and the pieces that stand among the beds ─────
  const goodsOf = c => Object.keys(c).filter(k => k !== 'credits');
  const lacks = (world, s, c) => (s.credits | 0) < c.credits || goodsOf(c).some(k => stock(world, s, k) < c[k]);
  const sprayText = (world, k = 'sprinkler') => ((ruleOf(world) || {}).spray || 'waters 8 beds a day').replace('8', (2 * PIECES[k].reach + 1) ** 2 - 1);
  function openForge(world, s) {
    const cost = c => { const no = lacks(world, s, c), of = (have, need, txt) => (no && have < need ? have + '/' : '') + need + txt; return (no ? '✕ have ' : '') + goodsOf(c).map(k => of(stock(world, s, k), c[k], ' ' + GOODS[k].name) + ' · ').join('') + of(s.credits | 0, c.credits, '◈'); };
    const hits = (node, l) => { const n = hitsOf(node, s, l), b = bonusOf(node, s, l); return n + (n > 1 ? ' hits' : ' hit') + ' a ' + node + (b ? ', +1 ' + NODES[node].yield : ''); };
    const does = { hoe: l => ['1 bed', '3 beds', '3×3 beds'][l - 1] + ' a swing', can: l => ['', 'waters 3, ', 'waters 3×3, '][l - 1] + 'holds ' + (CAN_HOLDS[l - 1] + (hasRing('sorn', s) ? 6 : 0)), axe: l => hits('tree', l), pick: l => hits('rock', l) };
    const cut = forgeCut(world), off = c => c && { ...c, credits: Math.round(c.credits * cut) };
    const rows = TOOL_IDS.map(id => { const l = level(id, s), c = off(LEVELS[l + 1]), name = id[0].toUpperCase() + id.slice(1);   // the dots under the icon are the level
      return c ? { id, mode: 'upgrade', cost: c, icon: [id, l + 1], label: name + ' ' + l + ' → ' + (l + 1) + ' · ' + does[id](l + 1), sub: cost(c), acts: [['upgrade', 'Upgrade', 76, lacks(world, s, c) ? DIM : GREEN]] } : { id, icon: [id, l], label: name + ' · ' + does[id](l), sub: 'the best there is', acts: [] }; });
    const R = ruleOf(world), piece = (id, gives, late, price = off(PIECES[id].cost)) => rows.push({ id, mode: 'piece', cost: price, late, em: GOODS[id].em, label: GOODS[id].name + ' · ' + gives, sub: late ? '✕ needs the level 3 can first' : cost(price), acts: [['piece', 'Buy', 76, late || lacks(world, s, price) ? DIM : GREEN]] });
    if (R && R.piece) piece(R.piece, PIECES[R.piece].gives); for (const k of WATERS) piece(k, sprayText(world, k), level('can', s) < 3);
    openDialog(world, { name: world.def.folk[1].name + '\'s ' + world.byId.h6.name, shop: true, slot: 1, foot: talkKey(world, 1), rows, text: 'Tools travel with you. Paid from your bag and the hold.' + (cut < 1 ? ' Friends pay ' + Math.round(100 - cut * 100) + '% less gold.' : '') });
  }
  // Where a dome over bed i can stand: on it, or beside it if another dome is in the way. -1: no room.
  const domeSpot = (world, i) => [i, i - 1, i + 1, i - MW, i + MW, ...around(i, MW)].find(j => !near(world.sv, 'dome', j, 2) && !square(j, MW, 1).some(k => treeOn(world.sv, k) !== undefined)) ?? -1;
  // What the Hand can set on bed i from the bag, and what it can take up there.
  const settable = (world, i) => world.tract || world.top ? [] : [...Object.keys(PIECES).filter(k => world.sv.inv[k] > 0 && (k === 'dome' ? world.ground[i] === G.SOIL && !near(world.sv, 'dome', i) && domeSpot(world, i) >= 0 : takes(world, i, 'plant') && !wallsOff(world, i))), ...saplings(world).filter(() => !weighTree(world, squareAt(world, i)))];
  const saplings = world => Object.keys(TREE).filter(k => lying(k, topOf(world).state || {}) > 0), treesOf = world => Object.keys(world.sv.trees).length, crowded = world => treesOf(world) + ' of ' + ORCHARD.most + ' trees stand here';
  // Why a tree can not stand with its front left bed on i, or null. from: where it stands now, if it is moved.
  function weighTree(world, i, from) {
    const F = world.sv, beds = four(i, MW); if (i === from) return 'It stands here now'; if (beds.some(j => world.ground[j] !== G.SOIL)) return 'It takes 2 by 2 beds, dug side by side'; if (beds.some(j => postOn(F, j) || ![undefined, from].includes(treeOn(F, j)))) return 'Something stands on these beds';
    return beds.some(j => F.crops[j]) ? 'Something grows on these beds' : beds.some(j => near(F, 'dome', j)) ? 'A dome is in the way' : from === undefined && treesOf(world) >= ORCHARD.most ? crowded(world) + ': no room for more' : null;
  }
  // The square of a tree that is meant with bed i: one that fits and has i in it, else with i at its front left.
  const squareAt = (world, i, from) => [i, i - 1, i + MW, i + MW - 1].find(j => !weighTree(world, j, from)) ?? i;
  function putTree(world, k, i, from) {
    const { sv } = world, s = topOf(world).state, row = TREE[k], R = ruleOf(world); if (from === undefined) s.seedBag[k]--; else { s.credits -= moveFee(sv.trees[from]); delete sv.trees[from]; }
    sv.trees[i] = { id: k, prog: from === undefined ? 0 : row.days - row.every, wet: sv.weather === 'rain' || (R && R.moist) ? 1 : 0 }; rebuildSolid(world); sfx('ow_plant'); burst((i % MW + 1) * T, ((i / MW) | 0) * T, '#9fd36a', 10);
    if (from === undefined && treesOf(world) === 1) world.tip = { text: R && R.moist ? 'It grows night by night. Beds here never dry' : 'Water it every day until it has grown, then never again', t: 6 };
  }
  // What is known of a tree that has nothing to pick: how long it takes, and what can be done with it.
  function openTree(world, e) {
    const { t } = e, row = TREE[t.id], fee = moveFee(t), s = topOf(world).state, rate = row.world === world.key ? 1 : ORCHARD.away, n = Math.ceil((row.days - t.prog) / rate), nights = n + (n === 1 ? ' night' : ' nights'), R = ruleOf(world);
    openDialog(world, { name: row.name, text: row.line + '\n' + (young(t) ? 'First fruit in ' + nights + (row.thirsty && !(R && R.moist) ? ', if it is watered every day. ' + (t.wet ? 'It has had its water today.' : 'It is dry today.') : '.') : 'Fruit again in ' + nights + '. It needs no more water.') + (rate < 1 ? ' Away from ' + WORLD_DEFS[row.world].name + ' it grows at half speed.' : ''), choices: [
      ...(young(t) ? [] : [(s.credits | 0) < fee ? ['To move it takes ' + goldOf(fee), null] : ['Move it · ' + goldOf(fee), () => { world.hold = { k: t.id, i: e.tree, from: e.tree }; }]]),
      ['Fell it', () => openDialog(world, { name: row.name, text: 'Fell this tree? It gives ' + ORCHARD.wood[young(t) ? 'young' : 'grown'] + ' wood, and its four beds are free again. The sapling is lost.', choices: [['Leave it', null], ['Fell it', () => orderAction(world, s, treeJob(world, e, 'fell'))]] })], ['Leave it', null]] });
  }
  // What the hero does at a tree with what is in hand, from the nearest of its beds; null: nothing. type: that, whatever is in hand.
  function treeJob(world, e, type) {
    const p = world.player, far = j => Math.hypot((j % MW + 0.5) * T - p.x, (((j / MW) | 0) + 0.5) * T - p.y), [i] = four(e.tree, MW).sort((a, b) => far(a) - far(b)), { t } = e; type = type || (laden(t) ? 'fruit' : tool === 'can' && thirsts(t) ? 'water' : tool === 'hand' ? 'tree' : null);
    return !type ? null : type === 'water' ? bedJob(world, i, type) : { type, ent: e, x: e.x, y: e.y, goal: { tx: i % MW, ty: (i / MW) | 0 }, range: T * 1.3 };
  }
  const pieceAt = (world, i) => world.tract ? [] : Object.keys(PIECES).filter(k => world.sv[PIECES[k].at][i]);
  // A post set where the hero stands: he steps to the nearest free tile beside it.
  function stepOff(world, i) {
    const p = world.player, tx = i % MW, ty = (i / MW) | 0; if (!world.solid[i] || Math.abs(p.x - (tx + 0.5) * T) > T / 2 + PR || p.y < ty * T || p.y > (ty + 1) * T + PR) return;
    const to = [[0, 1], [1, 0], [-1, 0], [0, -1]].map(([x, y]) => [tx + x, ty + y]).filter(q => walkable(world, ...q)).map(([x, y]) => ({ x: (x + 0.5) * T, y: (y + 0.5) * T })).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
    if (to) { p.freeing = true; p.path = [to]; p.wpT = 0; p.wpD = null; }
  }
  const nameOfPiece = k => TREE[k] ? sapName(k) : GOODS[k].name.toLowerCase();
  function putPiece(world, k, i, on) { const { sv } = world; if (on) sv[PIECES[k].at][i] = 1; else delete sv[PIECES[k].at][i]; inv(sv, k, on ? -1 : 1); rebuildSolid(world); if (on) stepOff(world, i); sfx(on ? 'ow_plant' : 'ow_pick'); }
  function openPiece(world, i) {
    const up = pieceAt(world, i), set = settable(world, i); if (!up.length && !set.length) return; const at = k => k === 'dome' ? domeSpot(world, i) : i, first = [...up, ...set][0], saps = set.filter(k => TREE[k]), far = saps.filter(k => TREE[k].world !== world.key);
    openDialog(world, { name: TREE[first] ? sapName(first) : GOODS[first].name, reach: { k: first, i: up.length ? i : at(first) }, text: [...up, ...set.filter(k => !TREE[k])].map(k => PIECES[k].about || 'The ' + nameOfPiece(k) + ' ' + sprayText(world, k) + '.').concat(!saps.length ? [] : [(set.length > 1 ? '' : TREE[first].line + ' ') + 'A tree takes the 4 beds of its square. ' + crowded(world) + '.' + (far.length ? ' ' + far.map(k => TREE[k].name).join(', ') + ': so far from home at half speed.' : '')]).join(' '),
      choices: [...up.flatMap(k => [['Take up the ' + nameOfPiece(k), () => putPiece(world, k, i, false)], ['Move it', () => { putPiece(world, k, i, false); world.hold = { k, i }; }]]), ...set.map(k => ['Set the ' + nameOfPiece(k) + ' here', () => TREE[k] ? putTree(world, k, squareAt(world, i)) : putPiece(world, k, at(k), true)]), ...(set.length ? [['Try it in other places', () => { world.hold = { k: set[0], i: at(set[0]) }; }]] : []), ['Leave it', null]] });
  }
  // A piece in hand, world.hold: { k, i: the bed it would stand on }. Taps move it over the field, its reach shows, and it is set from where the hero is; the next of its kind follows.
  function weighHold(world) {
    const { k, i, from } = world.hold, F = world.sv; if (TREE[k]) return weighTree(world, squareAt(world, i, from), from); if (world.ground[i] !== G.SOIL) return 'Only on a bed'; if (k === 'dome') return near(F, 'dome', i, 2) ? 'Another dome is in the way' : square(i, MW, 1).some(j => treeOn(F, j) !== undefined) ? 'A tree is in the way' : null;
    if (posted(F, i)) return 'Something stands on this bed'; if (F.crops[i]) return 'Something grows on this bed'; return wallsOff(world, i) ? 'This would close the only way' : null;
  }
  // Whether a post on tile i would cut off ground one can walk to now.
  function wallsOff(world, i) {
    const open = [i - 1, i + 1, i - MW, i + MW].filter(j => !world.solid[j]); if (open.length < 2) return false; const seen = new Set([i, open[0]]), q = [open[0]];   // round the post from one side to all others; what takes longer is a way nobody would find
    for (const j of q) { if (q.length > 900 || open.every(k => seen.has(k))) break; for (const k of [j - 1, j + 1, j - MW, j + MW]) if (!seen.has(k) && !world.solid[k]) { seen.add(k); q.push(k); } } return !open.every(k => seen.has(k));
  }
  function drawHold(g, by) {
    const h = w.hold, W = CONFIG.W, row = TREE[h.k], moved = h.from !== undefined, n = moved ? 1 : row ? lying(h.k, w.state) : w.sv.inv[h.k] | 0, no = weighHold(w), kinds = moved ? [] : [...Object.keys(PIECES).filter(k => w.sv.inv[k] > 0), ...saplings(w)], y = by - 78; if (!n) { w.hold = null; return; }
    const own = row ? [] : square(h.i, MW, PIECES[h.k].reach).filter(i => w.ground[i] === G.SOIL && !posted(w.sv, i) && i !== h.i), had = row ? null : reached(w, h.k), twice = own.filter(i => had.has(i)).length;
    g.fillStyle = 'rgba(14,18,26,0.92)'; g.beginPath(); g.roundRect(12, y, W - 24, 116, 14); g.fill(); ui.rects.push({ x: 12, y, w: W - 24, h: 116, id: 'bigpanel' }); g.textAlign = 'left'; g.fillStyle = '#ffd98a'; g.font = 'bold 14px sans-serif'; g.fillText(moved ? row.name + ' · ' + goldOf(moveFee(w.sv.trees[h.from])) + ' to move' : (row ? sapName(h.k) : GOODS[h.k].name) + ' · ' + n + ' in the bag', 26, y + 24);
    g.font = '13px sans-serif'; g.fillStyle = no ? '#ff9a7a' : '#f0eadb'; g.fillText(no || (row ? moved ? 'It starts anew on its next fruit. Tap a bed to choose.' : 'Takes 4 beds · ' + crowded(w) : null) || 'Reaches ' + own.length + ' beds' + (twice ? ', ' + twice + ' of them already reached' : '') + (row ? '' : '. Tap a bed to move it.'), 26, y + 46);
    const keys = [['Set it here', no ? '#6b7280' : '#9fd36a', () => { if (weighHold(w)) return; if (row) putTree(w, h.k, squareAt(w, h.i, h.from), h.from); else putPiece(w, h.k, h.i, true); if (moved || !(row ? lying(h.k, w.state) : w.sv.inv[h.k] > 0)) w.hold = null; }], ...(kinds.length > 1 ? [['Other', '#cfd6e0', () => { h.k = kinds[(kinds.indexOf(h.k) + 1) % kinds.length]; }]] : []), ['Done', '#ffd98a', () => { w.hold = null; }]], wd = (W - 48 - (keys.length - 1) * 8) / keys.length;
    const rects = ui.rects; ui.rects = []; keys.forEach(([text, col, run], k) => button(g, { x: 24 + k * (wd + 8), y: y + 60, w: wd, h: 44, run }, text, col)); ui.rects = [...ui.rects, ...rects];   // before the panel under them
  }
  // The beds pieces that do the same as k reach already.
  const reached = (world, k) => PIECES[k].waters ? sprayed(world.sv) : new Set(Object.keys(world.sv[PIECES[k].at]).flatMap(i => square(+i, MW, PIECES[k].reach)));
  // Marks on the field, for what is in hand: with the Hoe a faint grid on open ground, with the Can or a sprinkler the beds no sprinkler reaches, with a piece its reach. Only round the hero, and drawn anew only when something changed.
  const ROUND = 13;
  function fieldMarks(world) {
    const p = world.player, tx = Math.floor(p.x / T), ty = Math.floor(p.y / T), F = fieldOf(world), h = world.hold || world.dlg && world.dlg.reach, R = ruleOf(world), grid = tool === 'hoe' && !h, sap = h && !!TREE[h.k], dry = !(R && R.moist) && (h ? !sap && PIECES[h.k].waters : tool === 'can'); if (!grid && !dry && !h) return null;
    const key = [tx, ty, tool, h ? h.k + h.i : '', F.tilled.length, WATERS.map(k => Object.keys(F[PIECES[k].at] || {})).join('/')].join(); const M = world.marked; if (Object.hasOwn(world, 'marked') && M && M.key === key && M.dig === groundOf(world)) return M;
    const out = world.marked = { key, dig: groundOf(world), grid: null, dry: null, own: null, had: null }, path = (list, m) => { if (!list.length) return null; const g = new Path2D(); for (const i of list) tilePath(g, i, m); return g; }, here = []; for (let y = Math.max(0, ty - ROUND); y <= Math.min(MH - 1, ty + ROUND); y++) for (let x = Math.max(0, tx - ROUND); x <= Math.min(MW - 1, tx + ROUND); x++) here.push(idx(x, y));
    const beds = here.filter(i => world.ground[i] === G.SOIL && !posted(F, i)); if (grid) out.grid = path(here.filter(i => world.ground[i] !== G.SOIL && groundOf(world)[i] === 1 && !world.solid[i]), 0);
    const thirsty = wet => { for (const k in F.trees) { const l = four(+k, MW); if (TREE[F.trees[k].id].thirsty && young(F.trees[k]) && !l.some(j => wet.has(j))) beds.push(...l); } };   // a sapling is marked as a dry bed is
    if (sap) { const at = squareAt(world, h.i, h.from), l = four(at, MW), no = weighTree(world, at, h.from), wet = sprayed(F); out.had = path(beds.filter(i => wet.has(i) && !l.includes(i)), 3); out[no ? 'no' : 'own'] = path(l, 3); out.at = path(l, 1); }
    else if (h) { const had = reached(world, h.k), own = new Set(square(h.i, MW, PIECES[h.k].reach)); out.had = path(beds.filter(i => had.has(i) && !own.has(i)), 3); out.both = path(beds.filter(i => had.has(i) && own.has(i)), 3); out.own = path([...own].filter(i => !had.has(i) || !beds.includes(i)), 3); out.at = path([h.i], 1); if (dry) { thirsty({ has: i => had.has(i) || own.has(i) }); out.dry = path(beds.filter(i => !had.has(i) && !own.has(i)), 6); } }
    else if (dry) { const wet = sprayed(F); thirsty(wet); out.dry = path(beds.filter(i => !wet.has(i)), 6); } return out;
  }
  function drawMarks(g) {
    const M = fieldMarks(w); if (!M) return; const fill = (q, col) => { if (q) { g.fillStyle = col; g.fill(q); } }, line = (q, col, wd) => { if (q) { g.strokeStyle = col; g.lineWidth = wd; g.stroke(q); } }; g.save();
    line(M.grid, 'rgba(255,255,255,0.2)', 1); fill(M.had, 'rgba(90,120,190,0.26)'); fill(M.both, 'rgba(190,130,240,0.34)'); fill(M.own, 'rgba(110,210,255,0.36)'); fill(M.no, 'rgba(255,110,80,0.34)'); line(M.own, 'rgba(190,240,255,0.7)', 1.5); g.setLineDash([5, 5]); line(M.dry, 'rgba(255,190,90,0.75)', 2); g.setLineDash([]); line(M.at, '#ffffff', 3); g.restore();
  }

  // ── what the people know of the player: content/neighbours.js ────────────
  // On landing, each morning and on lifting off a world compares the player with how it last saw him. What has changed is news, and waits for somebody who cares about it.
  //   sv.last   { t: clock(), seen: { kind: a count, or a bit for each }, hulls: [key], hold: { good: n }, often: { kind: how often it was news }, calls: greetings so far }
  //   sv.news   [{ k: kind, v: what, n: the how manieth of its kind, b: it came with the b-th lot of news, by: who has said it, a bit a place }], newest first
  //   sv.told   { id: ['kind:what', ...] }: what was talked about with whom, a kind once, the latest first
  //   sv.bond   { id: { up: the step they have spoken of, 4 once the keepsake is given, ans: what the hero told of himself, day: when } }
  const NEWS = 8, HARD = 0.5, rowOf = (world, def) => (NEIGHBOURS.WORLDS[world.key] || {})[NEIGHBOURS.PLACES[def.slot]] || {}, clockOf = s => (s.clock0 || 0) + (s.t || 0);
  const bits = (list, f) => list.reduce((m, x, i) => f(x) ? m | 1 << i : m, 0), abroadIn = (world, s) => Object.fromEntries(cargoKeys().filter(k => GD(k).home && GD(k).home !== world.key && !GD(k).onePrice && held(s, k)).map(k => [k, held(s, k)])), hullOf = s => ((s.ships || []).find(q => q.id === s.activeShipId) || {}).hullKey;
  const seenNow = (world, s) => { const { sv } = world; return {
    lost: s.shipsLost | 0, level: s.level | 0, sector: (s.sectors || []).filter(q => q.paid).length, outpost: s.capturedOutpostCount | 0, deep: s.maxDangerReached | 0, station: s.ships ? bits(ForgeWorld.getStations(), q => q.discovered) : 0,
    order: sv.stats.orders | 0, harvest: sv.stats.harvest ? 1 : 0, house: sv.house, animal: sv.barn.length, job: bits(world.def.folk, f => f.quest && sv.quests[f.quest] === 2), town: bits(Object.keys(TOWN), id => sv.town[id] <= sv.day), ring: bits(Object.keys(RINGS), k => hasRing(k, s)) }; };
  // What of it has a name: the last of those that are new.
  const WHICH = { level: (w, s) => s.level, deep: (w, s) => s.maxDangerReached, animal: ({ sv }) => sv.barn[sv.barn.length - 1].name, station: (w, s, i) => ForgeWorld.getStations()[i].id, job: (w, s, i) => w.def.folk[i].id, town: (w, s, i) => Object.keys(TOWN)[i], ring: (w, s, i) => Object.keys(RINGS)[i] };
  // worn: what is left of hull and armour, 0 to 1, when he has just landed; else he was here all the time, and only what he did here is news.
  function notice(world, s, worn) {
    const { sv } = world, L = sv.last, now = seenNow(world, s), hull = hullOf(s), hold = abroadIn(world, s), fresh = [], landed = worn != null;
    if (L) for (const k in now) { const more = now[k] - (L.seen[k] === undefined ? now[k] : L.seen[k]); if (more > 0) fresh.push([k, WHICH[k] && WHICH[k](world, s, 31 - Math.clz32(now[k] & ~L.seen[k]))]); }
    if (L && hull && !L.hulls.includes(hull)) fresh.push(['ship', hull]); if (L && landed && clockOf(s) - L.t >= LAND.workDay * 60) fresh.push(['away']);
    if (landed) { if (worn < HARD) fresh.push(['hurt']); const more = Object.keys(hold).filter(k => hold[k] > ((L && L.hold[k]) | 0)).sort((a, b) => !!SEEDS[b] - !!SEEDS[a] || hold[b] - hold[a]); if (more.length) fresh.push(['cargo', more[0]]); }
    const often = L ? L.often : {}, b = sv.news.length ? sv.news[0].b + 1 : 1;
    if (fresh.length) sv.news = [...fresh.map(([k, v]) => ({ k, v, n: often[k] = (often[k] | 0) + 1, b, by: 0 })), ...sv.news.filter(q => !fresh.some(f => f[0] === q.k))].slice(0, NEWS);
    sv.last = { t: clockOf(s), seen: now, hulls: [...new Set([...(L ? L.hulls : []), ...(hull ? [hull] : [])])], hold, often, calls: L ? L.calls : 0 };
  }
  // The news somebody has not talked about yet, the latest first, then what matters most to them; nobody is told what was done for themselves.
  const cares = (world, def, q) => (rowOf(world, def).news || {})[q.k] && !(q.by & 1 << def.slot) && !(q.k === 'job' && q.v === def.id);
  const hasNews = (world, def) => def.slot >= 0 && !world.host && (world.sv.news.some(q => cares(world, def, q)) || !!nextStep(world, def));
  function newsFor(world, def) { const order = Object.keys(rowOf(world, def).news || {}); return world.sv.news.filter(q => cares(world, def, q)).sort((a, b) => b.b - a.b || order.indexOf(a.k) - order.indexOf(b.k))[0]; }
  function inWords(world, text, k, v) {
    const name = v == null ? '' : k === 'ship' ? CONFIG.hulls[v].name : k === 'station' ? ForgeWorld.getStations().find(q => String(q.id) === String(v)).name : k === 'job' ? world.def.folk.find(f => f.id === v).name : k === 'town' ? TOWN[v].name.toLowerCase() : k === 'ring' ? WORLD_DEFS[v].name : String(v), goods = GD(v) ? many(2, v).slice(2).toLowerCase() : '';
    return text.replace(/\b(A|a) \{v\}/g, (all, a) => (/^[AEIOU]/.test(name) ? a + 'n ' : a + ' ') + name).replace(/\{v\}/g, name).replace(/\{goods\}/g, goods).replace(/\{Goods\}/g, goods && goods[0].toUpperCase() + goods.slice(1)).replace(/\{from\}/g, goods && GD(v).home ? WORLD_DEFS[GD(v).home].name : '');
  }
  // The first time something of a kind is shared they are closer for it.
  function share(world, def, k, v) { const { told, friend } = world.sv, was = told[def.id] || []; if (!was.some(q => q.split(':')[0] === k)) friend[def.id] = (friend[def.id] | 0) + SHARE; told[def.id] = [v == null ? k : k + ':' + v, ...was.filter(q => q.split(':')[0] !== k)]; }
  // Somebody says their next piece of news: the words, or null.
  function tell(world, def) { const q = hasNews(world, def) && newsFor(world, def); if (!q) return null; const l = rowOf(world, def).news[q.k]; q.by |= 1 << def.slot; share(world, def, q.k, q.v); return inWords(world, l[(q.n - 1) % l.length], q.k, q.v); }
  const smallTalk = (world, def, i) => { const q = (rowOf(world, def).now || []).find(q => q[0] === i && world.sv.quests[q[1]] === 2); return q ? q[2] : def.chat[i]; };
  const inShort = (world, told) => { const [k, ...v] = told.split(':'); return NEIGHBOURS.SHARED[k] ? inWords(world, NEIGHBOURS.SHARED[k], k, v.length ? v.join(':') : null) : ''; };

  // ── growing closer: a heart at 5, 15 and 30 points; like family with 30 and five kinds of things shared ──
  // What each place in life gives at the first and second heart holds on every world. Nothing here ever lowers a heart.
  const SHARE = 4, FAMILY = 5, MORNINGS = 1 / 3, BEDS = 8;
  const friendAt = (world, slot) => friendLvl(world.sv, world.def.folk[slot].id), forgeCut = world => 1 - 0.1 * Math.min(2, friendAt(world, 1));
  // The next step somebody has still to speak of, or 0. A step at which nothing new is given has no words.
  function nextStep(world, def) {
    const lvl = friendLvl(world.sv, def.id); if (!lvl) return 0; const { up = 0 } = world.sv.bond[def.id] || {}, R = rowOf(world, def), G = R.gives || R.story || [];
    for (let n = up + 1; n <= lvl; n++) if (G[n - 1]) return n; return up < 4 && lvl === 3 && R.keepsake && (world.sv.told[def.id] || []).length >= FAMILY ? 4 : 0;
  }
  // They speak of it: the words. What is given once is given here.
  function takeStep(world, def, n) {
    const sv = world.sv, R = rowOf(world, def); (sv.bond[def.id] = sv.bond[def.id] || {}).up = n;
    if (n === 4) { say(def.name + ' gave you ' + R.keepsake[0] + '.', '#ffb3c6', 4); return R.keepsake.slice(1); }
    if (def.slot === 4) return [showFind(world) ? R.gives[n - 1] : NEIGHBOURS.KNOWN];
    if (def.slot === 5) { const name = showPlace(world, n).replace(/^The /, 'the '); say('Your map opens round ' + name + '.', '#ffd98a', 4); return R.story[n - 1].map(l => l.replace(/\{v\}/g, name)); }
    return [R.gives[n - 1]];
  }
  // f(the land e lies on), with the grid set to its size
  function onLandOf(top, e, f) { if (top.areas) return inArea(top, e.area || top.areas.L.home, f); const size = [MW, MH]; [MW, MH] = top.plan.size; try { return f(top); } finally { [MW, MH] = size; } }
  // The child: a wreck nobody has seen yet is on the map.
  function showFind(world) {
    const top = topOf(world), e = [...top.E, ...Object.values((top.areas || {}).away || {}).flat()].find(e => e.kind === 'site' && !e.event && !isGone(top, e) && !onLandOf(top, e, there => foundOut(there, e))); if (e) top.sv.marks[e.id] = 1; return !!e;
  }
  // The elder: the map opens round a landmark, one not yet found if there is one. It is still there to be found. Its name.
  function showPlace(world, n) {
    const top = topOf(world), e = top.marks.find(e => !top.sv.flags[e.id] && !onLandOf(top, e, there => known(there, e.tx, e.ty))) || top.marks[n - 1]; onLandOf(top, e, there => see(there, e.tx, e.ty, VISTA)); return e.name;
  }
  // Left at the door on some mornings. What the card says of it.
  function atTheDoor(world) {
    const { sv, def: { folk } } = world, out = [], put = (f, goods) => { for (const [k, n] of goods) inv(sv, k, n); out.push(folk[f].name + ' left ' + goods.map(([k, n]) => n + ' ' + GD(k).name).join(' and ') + ' at your door'); }, far = friendAt(world, 8);
    if (friendAt(world, 0) && Math.random() < MORNINGS) put(0, [['fertilizer', 1]]);
    if (far && Math.random() < MORNINGS) put(8, [[['berry', 'wood', 'stone'][Math.floor(Math.random() * 3)], 2], ...(far > 1 ? [['ore', 1]] : [])]);
    return out.join('. ');
  }
  // When he lands: dry beds are watered, a hot cup waits.
  function welcomeHelp(world) {
    const { sv, def: { folk } } = world, dry = friendAt(world, 0) > 1 ? Object.values(sv.crops).filter(c => !c.wet && !ripe(c)).slice(0, BEDS) : [];
    for (const c of dry) c.wet = 1; if (dry.length) say(folk[0].name + ' has watered ' + (dry.length > 1 ? dry.length + ' beds' : 'a bed') + ' for you.', '#9fd0ff', 4);
    if (friendAt(world, 6) > 1 && sv.flags.fed !== sv.day) { sv.flags.fed = sv.day; say(folk[6].name + ' has a hot cup for you: you walk faster today.', '#ffd98a', 4); }
  }
  // At the second heart they ask something, once. The answer comes back on another day.
  function askHim(world, npc) {
    const { def, menu = null } = npc, sv = world.sv, q = NEIGHBOURS.ASKS[NEIGHBOURS.PLACES[def.slot]], b = sv.bond[def.id];
    openDialog(world, { name: def.name, npc, text: q.ask, choices: q.answers.map(([mine, theirs], i) => [mine, () => { b.ans = i; b.day = sv.day; openDialog(world, { name: def.name, npc, lines: [theirs], li: 0, text: theirs, then: menu }); }]) });
  }
  // Small talk, the i-th: every third has the town's regard before it, every third something shared; in place of every sixth, what the hero told of himself.
  function chatOf(world, def, i) {
    const { bond: { [def.id]: b = {} }, told: { [def.id]: told = [] }, day } = world.sv, l = smallTalk(world, def, i % def.chat.length), about = told.find(q => q.split(':')[0] !== 'lost');
    if (i % 6 === 3 && b.ans != null && b.day < day) return NEIGHBOURS.ASKS[NEIGHBOURS.PLACES[def.slot]].answers[b.ans][2];
    return (i % 3 === 1 ? GREET[standing(world)] || '' : i % 3 === 2 && about && friendLvl(world.sv, def.id) ? NEIGHBOURS.RECALLS.replace('{v}', inShort(world, about)) : '') + l;
  }
  // What the hero could give today: what they like, and of the crops of other worlds the one he has most of.
  function giftsFor(world, s, def) {
    const like = LIKES[def.slot].indexOf('crop') === 0 ? world.def.crops[+LIKES[def.slot][4]] : LIKES[def.slot], far = Object.keys(SEEDS).filter(k => SEEDS[k].home !== world.key && stock(world, s, k)).sort((a, b) => stock(world, s, b) - stock(world, s, a))[0];
    const fruit = NEIGHBOURS.FRUIT[NEIGHBOURS.PLACES[def.slot]] && Object.keys(ORCHARD.GOODS).filter(k => stock(world, s, k)).sort((a, b) => stock(world, s, b) - stock(world, s, a))[0];
    return world.sv.gifted[def.id] === world.sv.day ? [] : [...((world.sv.inv[like] | 0) > 0 ? [like] : []), ...(far ? [far] : []), ...(fruit ? [fruit] : [])];
  }
  function giveTo(world, s, npc, k) {
    const { def, menu = null } = npc, sv = world.sv, { fruit } = GD(k), taste = (!!SEEDS[k] || !!fruit) && GD(k).home !== world.key, l = fruit ? [NEIGHBOURS.FRUIT[NEIGHBOURS.PLACES[def.slot]][taste ? 'away' : fruit]] : NEIGHBOURS.THANKS[+taste], text = inWords(world, l[sv.day % l.length], 'taste', k);
    spend(world, s, k, 1); sv.gifted[def.id] = sv.day; sv.friend[def.id] = (sv.friend[def.id] | 0) + 3; share(world, def, taste ? 'taste' : 'gift', taste ? k : null); floatText(npc.x, npc.y - 30, '♥ ' + def.name, '#ff8fb0'); sfx('ow_harvest');
    openDialog(world, { name: def.name, npc, lines: [text], li: 0, text, then: menu });
  }

  // The dock hand is at the pad when somebody lands, whatever the hour: looks up, takes two steps towards him and says a line about this flight. No tap, nothing to close.
  // world.hail: { n, first, t: s since the picture came, text, till }. Whoever walks off before has not heard it, and is told in a talk.
  const LATE = 20, HAIL = { from: 4.2, to: 2.6, wait: 0.4, lasts: 5, far: 7 };   // tiles from the hero, seconds
  function comeOver(world, first) {
    const n = world.npcs.find(n => n.def.slot === 6), p = world.player, t = v => Math.floor(v / T); if (!n) return; const way = findPath(world, t(p.x), t(p.y), t(n.x), t(n.y), p.x, p.y) || []; let from = p, left = HAIL.from * T;
    for (const q of [...way, null]) { const d = q && Math.hypot(q.x - from.x, q.y - from.y); if (!q || d >= left) { if (q) Object.assign(n, { x: from.x + (q.x - from.x) * left / d, y: from.y + (q.y - from.y) * left / d }); break; } left -= d; from = q; }
    Object.assign(n, { in: null, path: null, walking: false, wait: 9, late: world.sv.time >= LATE ? world.sv.day : 0 }); world.hail = { n, first, t: 0 };
  }
  // Of the gate he speaks once, on whichever world he first gets to it.
  function gateNews(world) { const { state, sv } = topOf(world); if (!gateHere(world) || state.gates && Object.keys(state.gates).length || Object.values(state.overworld).some(q => q.flags && q.flags.gate_told)) return null; sv.flags.gate_told = 1; return NEIGHBOURS.GATE; }
  function tickHail(world, dt) {
    const h = world.hail, { n } = h, p = world.player, d = Math.hypot(n.x - p.x, n.y - p.y) / T, t = v => Math.floor(v / T); if (world.fadeDir) return;
    if (!world.npcs.includes(n) || d > HAIL.far || world.dlg) { topOf(world).hail = null; return; } h.t += dt; n.wait = 2;
    if (h.text) { n.talkT = 0.1; if (h.t > h.till) topOf(world).hail = null; return; }
    if (h.t < HAIL.wait) return; if (!h.came) { h.came = true; if (d > HAIL.to) { const way = findPath(world, t(n.x), t(n.y), t(p.x), t(p.y), n.x, n.y); if (way && way.length) n.path = way; } }
    if (d <= HAIL.to) n.path = null; if (n.path && h.t < 2.5 || world.card) return;
    const { sv } = world, R = rowOf(world, n.def); h.text = h.first ? R.first : gateNews(world) || tell(world, n.def) || (l => l[sv.last.calls++ % l.length])(isLate(world, n) ? R.late : R.greet); h.till = h.t + HAIL.lasts; n.path = null; sfx('ow_talk');
  }

  // ── dialog ───────────────────────────────────────────────────────────────
  function openDialog(world, d) { if (d.npc) world.player.talk = 1.9; world.player.carry = null; d.shown = 0; world.dlg = d; world.player.path = null; world.player.act = null; world.player.work = null; world.player.queue = null; sfx('ow_talk'); }
  const untold = (world, def) => def.slot === 0 && !!ruleOf(world) && !world.sv.flags.rule_told;   // the farmer explains the world's rule, once
  function openTalk(world, s, npc, told) {
    const { menu = null } = npc; if (world.host) { npc.talkT = 3; return world.host.talk(npc); } if (npc.met) { npc.talkT = 3; return openMet(world, s, npc.met); }
    const def = npc.def, sv = world.sv, q = def.quest && world.def.quests[def.quest], st = def.quest ? (sv.quests[def.quest] | 0) : 2;
    npc.talkT = 3; npc.path = null;
    const lines = (arr, then) => openDialog(world, { name: def.name, npc, lines: arr, li: 0, text: arr[0], then });
    if (untold(world, def)) { sv.flags.rule_told = 1; lines(ruleOf(world).tell, null); return; }
    // friendship: first chat of the day is worth a point; growers hand a friend a seed
    if (sv.talked[def.id] !== sv.day) { sv.talked[def.id] = sv.day; sv.friend[def.id] = (sv.friend[def.id] | 0) + 1; if (def.gift && friendLvl(sv, def.id) >= 1) { const n = Math.min(2, friendLvl(sv, def.id)); s.seedBag[def.gift] = (s.seedBag[def.gift] | 0) + n; say(def.name + ' slips you ' + (n > 1 ? 'two ' : 'a ') + SEEDS[def.gift].name.toLowerCase() + (n > 1 ? ' seeds.' : ' seed.'), '#9fd36a'); } }
    if (def.gift && !sv.flags['gift_' + def.id]) { sv.flags['gift_' + def.id] = 1; s.seedBag[def.gift] = (s.seedBag[def.gift] | 0) + 3; lines(['New neighbour! Here, take some ' + SEEDS[def.gift].name.toLowerCase() + ' seeds. They like this soil.'], null); say('+3 ' + SEEDS[def.gift].name + ' seeds', '#9fd36a'); return; }
    const step = told ? 0 : nextStep(world, def); if (step) { floatText(npc.x, npc.y - 30, '♥'.repeat(step), '#ff8fb0'); lines(takeStep(world, def, step), () => openTalk(world, s, npc, true)); return; }   // one a talk, then whatever else there is to say
    if (q && st === 0 && questOpen(world, def.quest)) { lines(q.intro, () => openDialog(world, { name: def.name, npc, text: 'Take the job?', choices: [['Accept', () => { sv.quests[def.quest] = 1; sfx('ow_quest'); say('Quest accepted: ' + Object.keys(q.need).map(k => many(q.need[k], k).toLowerCase()).join(', '), '#ffd98a', 3); }], ['Later', menu]] })); return; }
    if (q && st === 1) {
      if (inHand(world, q)) { const rw = Math.round(q.reward * (def.slot === 3 && friendLvl(sv, def.id) >= 2 ? 1.5 : 1)); for (const k of Object.keys(q.need)) inv(sv, k, -q.need[k]); sv.quests[def.quest] = 2; s.credits = (s.credits | 0) + rw; sv.stats.earned = (sv.stats.earned | 0) + rw; lines(q.done, null); floatText(npc.x, npc.y - 30, '+' + rw + '◈', '#ffd24a'); sfx('ow_quest'); if (sealReady(world)) say('Every job is done. A sealed door out there has begun to hum: it is on your map.', '#ffd24a', 5); return; }
      const heard = tell(world, def); lines(heard ? [heard, ...q.remind] : q.remind, menu); return;
    }
    const heard = tell(world, def), { up, ans } = sv.bond[def.id] || {}; if (!heard && !told && up >= 2 && ans == null) { askHim(world, npc); return; }
    const ci = sv.chat[def.id] | 0, gifts = giftsFor(world, s, def), one = GD(gifts[0]) || {}, seen = heard ? null : homeWords(world, def); if (!heard && !seen) sv.chat[def.id] = ci + 1;
    lines([heard || seen || chatOf(world, def, ci)], gifts.length ? () => openDialog(world, { name: def.name, npc, text: gifts.length > 1 ? 'Give ' + def.name + ' something?' : 'Give ' + def.name + (one.home && one.home !== world.key ? ' a taste of ' + WORLD_DEFS[one.home].name + '?' : (/^[AEIOU]/.test(one.name) ? ' an ' : ' a ') + one.name.toLowerCase() + '?'), choices: [...gifts.map(k => ['Give ' + GD(k).em + ' ' + GD(k).name, () => giveTo(world, s, npc, k)]), ['Not today', menu]] }) : menu);
  }
  function advanceDialog(world, s) {
    const d = world.dlg; if (!d) return;
    if (d.choices) return;                       // waits for a choice tap
    if (d.lines && d.li < d.lines.length - 1) { d.li++; d.text = d.lines[d.li]; d.shown = 0; sfx('ow_talk'); return; }
    world.dlg = null; if (d.then) d.then();
  }
  // List dialogs (Guild, ship, bench): rows scroll, each row carries its buttons as
  // acts [mode, label, width, colour]. A tap reopens the list in place, same tab and scroll.
  const GREEN = '#9fd36a', GOLD = '#ffd24a', DIM = '#6b7280';
  function reopen(world, open) { const d = world.dlg; open(); if (d) { world.dlg.scroll = d.scroll; world.dlg.shown = (world.dlg.text || '').length; } }
  function openShop(world, s, tab, keep) {
    const sv = world.sv, trader = world.def.folk[2], lvl = friendLvl(sv, trader.id), rk = standing(world), disc = 1 - 0.1 * lvl - 0.02 * rk, bonus = 1 + 0.1 * lvl + 0.02 * rk;
    const abroad = k => !!GD(k).home && GD(k).home !== world.key && !GD(k).onePrice, rows = [];
    if (!tab) tab = cargoKeys().some(k => abroad(k) && held(s, k) + (sv.inv[k] | 0) > 0) ? 'sell' : 'buy';   // a hauler came to sell
    if (tab === 'buy') {
      const buy = (o) => rows.push(Object.assign(o, { acts: [[o.mode, 'Buy ' + o.price + '◈', 82, (s.credits | 0) >= o.price ? GREEN : DIM]] }));
      for (const k of world.def.crops) buy({ k, label: SEEDS[k].em + ' ' + SEEDS[k].name + ' seed', sub: 'have ' + (s.seedBag[k] | 0) + ' · ' + SEEDS[k].days + ' days · ' + SEEDS[k].n + ' a bed', price: Math.max(1, Math.round(SEEDS[k].cost * disc)), mode: 'buy' });
      for (const t of ORCHARD.TREES) if (t.world === world.key) buy({ k: t.id, pic: t.id, em: t.fruit[2], label: sapName(t.id), sub: '4 beds · ' + t.days + ' days, then ' + t.every + ' · have ' + lying(t.id, s), price: Math.round(t.sapling * disc), mode: 'buy' });
      const A = ANIMALS[world.key]; rows.push(buyRow(world, s, A.em + ' ' + A.name, sv.barn.length + '/' + STALLS + ' stalls · 1 crop a day gives 1 ' + A.gives[0]));
    } else {
      for (const k of cargoKeys()) for (const src of ['hold', 'bag']) {
        const have = src === 'hold' ? held(s, k) : sv.inv[k] | 0, id = src + ':' + k; if (have <= 0 && !(keep && keep.has(id))) continue;   // sold out: the row stays, so the next tap cannot hit another one
        const price = Math.round(GD(k).sell * (abroad(k) ? EXPORT_MULT : 1) * bonus);
        rows.push({ k, id, src, have, price, abroad: abroad(k), mode: 'sell', ...shown(k, ' ×' + have), sub: src + ' · ' + price + '◈ each' + (abroad(k) ? ' · ' + EXPORT_MULT + '×' : ''),
          acts: [['sell', 'Sell 1', 60, have ? GOLD : DIM], ['sellAll', 'All ' + price * have + '◈', 86, have ? GOLD : DIM]] });
      }
      rows.sort((a, b) => b.abroad - a.abroad || b.price - a.price);
    }
    openDialog(world, { name: trader.name + ' · ' + world.byId.guild.name + ' (' + world.def.name + ')', shop: true, slot: 2, foot: talkKey(world, 2), tabs: [['buy', 'Buy'], ['sell', 'Sell']], tab, open: t => openShop(world, s, t), rows, empty: 'Nothing to sell. Harvest, gather or haul something in.',
      text: (tab === 'sell' ? 'Foreign goods sell for double here.' : 'Seeds grow on their own world only. ' + ((ruleOf(world) || {}).guild || 'Watered every day, a bed gives 1 more.') + ' Trees at home: ' + treesOf(world) + ' of ' + ORCHARD.most + '.') + (lvl ? ' ' + '♥'.repeat(lvl) + ' friend prices.' : '') + (rk ? ' ' + rankName(world) + ' rates.' : '') });
  }
  function sell(world, s, row, n) {
    if (row.src === 'hold') s.planetCargo[row.k] = held(s, row.k) - n; else inv(world.sv, row.k, -n);
    s.credits = (s.credits | 0) + row.price * n; world.sv.stats.earned = (world.sv.stats.earned | 0) + row.price * n;
  }
  function openShip(world, s) {
    const sv = world.sv, used = holdUsed(s), cap = holdMax(), rows = [];
    for (const k of cargoKeys()) {
      const here = sv.inv[k] | 0, aboard = held(s, k); if (here + aboard <= 0) continue;
      rows.push({ k, mode: 'load', ...shown(k), cols: [here, aboard], acts: [['load', 'Load', 58, here && used < cap ? GREEN : DIM], ['unload', 'Unload', 64, aboard ? GOLD : DIM]] });
    }
    const crops = rows.some(r => SEEDS[r.k] && r.cols[0]);
    openDialog(world, { name: 'Your Ship', shop: true, ship: true, cap, used, rows, text: '', heads: ['On ' + world.def.name, 'In hold'], empty: 'Nothing to load yet. Harvest or gather first.',
      note: used < cap ? '⚠ Room for ' + (cap - used) + ' more · hold a button to move many' : '⚠ Hold full', foot: [['loadCrops', 'Load all crops', crops && used < cap ? GREEN : DIM], ['launch', 'Launch', '#ffd98a']] });
  }
  // Move n of good k from this world's bag to the hold (n < 0: back), as far as stock and room allow.
  function stow(world, s, k, n) {
    n = n > 0 ? Math.min(n, world.sv.inv[k] | 0, Math.max(0, holdMax() - holdUsed(s))) : -Math.min(-n, held(s, k));
    if (n) { inv(world.sv, k, -n); s.planetCargo[k] = held(s, k) + n; }
    return n;
  }
  // wayBack, on a world somebody came to by another way than flight: leads there; a button in the picture does too.
  function liftOff(world) { const { wayBack } = topOf(world); if (wayBack) return wayBack(); world.dlg = null; world.launching = true; world.fadeDir = 1; world.fadeMsg = 'Launching…'; }
  function openCraft(world, s) {
    const sv = world.sv, rows = [];
    for (const r of RECIPES) if (!r.home || r.home === world.key) { const can = canMake(sv, r); rows.push({ k: r.id, label: r.em + ' ' + r.name, sub: needText(r.need), mode: 'craft', have: can ? 1 : 0, recipe: r, acts: [['craft', 'Make', 82, can ? GREEN : DIM]] }); }
    for (const k of Object.keys(sv.inv)) if ((sv.inv[k] | 0) > 0 && GD(k) && GD(k).use === 'meal') rows.push({ k, label: GD(k).em + ' ' + GD(k).name + ' ×' + sv.inv[k], sub: 'walk faster today', mode: 'eat', have: 1, acts: [['eat', 'Eat', 82, '#ffd98a']] });
    openDialog(world, { name: indoors(world) ? 'Hearth' : 'Craft Bench', shop: true, rows, text: 'Cook and build from what you grew and gathered. Meals feed you for the day; fertilizer goes in with the next seed.' });
  }
  function shopTap(world, s, row, mode) {
    const sv = world.sv, no = (why) => { if (why) say(why, '#ff9a3c'); sfx('ow_deny'); };
    mode = mode || row.mode;
    if (mode === 'launch') { liftOff(world); return; }
    if (mode.startsWith('h_')) { homeTap(world, s, row, mode); return; }
    if (world.hush > world.dayT) return;   // a double tap must not deliver the order that took this one's place, or buy two levels
    const done = (open) => { world.hush = world.dayT + 0.6; sfx('ow_quest'); reopen(world, open); };
    if (mode === 'gateFix') { const n = CONFIG.jumpGates[world.key] - (s.credits | 0); if (n > 0) return no('It takes ' + goldOf(n) + ' more.'); fixGate(world, s, world.byId.jump_gate); return; }
    if (mode === 'gateJump') {   // he walks into the ring; whoever steers him elsewhere has thought better of it
      const shut = gateShut(s), e = world.byId.jump_gate; if (shut) return no(shut); const [tx, y] = doorOf(e), ty = y - 1; world.dlg = null; world.play = null;
      orderAction(world, s, { type: 'jump', ent: e, to: row.k, x: (tx + 0.5) * T, y: (ty + 0.5) * T, goal: { tx, ty }, range: T * 0.4 }); return;
    }
    if (mode === 'talk') { openTalk(world, s, world.npcs.find(n => n.def.slot === world.dlg.slot)); return; }
    if (mode === 'choose' || mode === 'keep') { sfx('ow_ui'); reopen(world, () => openHall(world, s, 'orders', mode === 'choose')); return; }
    if (mode === 'swap') { if (!sv.orders.includes(row.order) || sv.swapped === sv.day) return no(); sv.swapped = sv.day; fillOrders(world, row.order); done(() => openHall(world, s, 'orders')); return; }
    if (mode === 'deliver') {
      const o = row.order; if (!sv.orders.includes(o)) return no(); if (stock(world, s, o.k) < o.n) return no('You need ' + many(o.n, o.k) + '.');
      spend(world, s, o.k, o.n); s.credits = (s.credits | 0) + o.pay; sv.stats.earned = (sv.stats.earned | 0) + o.pay; sv.stats.orders = (sv.stats.orders | 0) + 1; say('Delivered ' + many(o.n, o.k) + ': +' + o.pay + '◈', '#ffd24a', 3);
      fillOrders(world, o); done(() => openHall(world, s, 'orders')); return;
    }
    if (mode === 'upgrade' || mode === 'piece') {
      const c = row.cost; if (row.late) return no('The smith wants to see a level 3 can first.'); if (lacks(world, s, c)) return no('You are short of ' + [...goodsOf(c).filter(k => stock(world, s, k) < c[k]).map(k => GOODS[k].name.toLowerCase()), ...((s.credits | 0) < c.credits ? ['credits'] : [])].join(' and ') + '.');
      for (const k of goodsOf(c)) spend(world, s, k, c[k]); s.credits -= c.credits;
      if (mode === 'piece') { inv(sv, row.id, 1); say(GOODS[row.id].name + ' bought. With the Hand, tap ' + (row.id === 'dome' ? 'a bed in the open' : 'an empty bed') + ' to set it up.', '#9fd0ff', 4); }
      else { s.tools[row.id]++; if (row.id === 'can') sv.can = canMax(s); say('Your ' + row.id + ' is now level ' + s.tools[row.id] + '.', '#ffd24a', 3); }
      done(() => openForge(world, s)); return;
    }
    if (mode === 'build' || mode === 'project') {
      const lack = wanting(world, s, row.cost); if (mode === 'project' && pending(sv)) return no('One project at a time.'); if (lack) return no('You need ' + lack + '.');
      pay(world, s, row.cost);
      if (mode === 'project') { const P = TOWN[row.id]; sv.town[row.id] = sv.day + P.days; say('Work begins: ' + P.name.toLowerCase() + ' in ' + P.days + ' days.', '#ffd24a', 3); done(() => openHall(world, s, 'projects')); return; }
      const home = homeNow(world), was = placesOf(world); sv.house++; world.dlg = null; onTop(world, setHouse); const by = home ? moveHome(world, was) : ''; sfx('ow_quest'); say('Your house is now level ' + sv.house + '. ' + by, '#ffd24a', by ? 4 : 3); autosave();
      if (indoors(world)) enterInterior(world, s, world.room.b, 'Building…'); return;
    }
    if (mode === 'store' || mode === 'take') {
      const k = row.k, room = CHEST[sv.house] - Object.values(sv.chest).reduce((a, b) => a + b, 0); if (mode === 'store' ? !sv.inv[k] || room <= 0 : !sv.chest[k]) return no();
      inv(sv, k, mode === 'store' ? -1 : 1); sv.chest[k] = (sv.chest[k] | 0) + (mode === 'store' ? 1 : -1); if (!sv.chest[k]) delete sv.chest[k]; sfx('ow_ui'); reopen(world, () => openChest(world, s)); return;
    }
    if (mode === 'mayor') {
      const el = mayorEligible(world); if (!el.rank || !el.quests || el.friends < MAYOR_FRIENDS || (s.credits | 0) < MAYOR_FEE) return no('Not yet: the list above shows what is missing.');
      s.credits -= MAYOR_FEE; sv.flags.mayor = 1; sv.stats.mayorDay = sv.day; world.dlg = null; for (const q of new Set([world, world.parent, topOf(world)])) if (q) deputise(q); world.card = { text: 'Mayor ' + (s.pilotName || ''), sub: 'The town voted — ' + world.def.name + ' is yours to run', t: 4 }; say('Elected! The levy arrives every morning, and the town plan in the hall is yours.', '#ffd24a', 4); sfx('ow_quest'); return;
    }
    if (mode === 'feed' || mode === 'feedAll') {
      const { at } = world.dlg, hungry = row.a ? [row.a] : herdOf(world, at).filter(a => a.fed !== sv.day); if (!hungry.length) return no();
      if (!hungry.filter(a => feed(world, s, a)).length) return no('No feed. They eat ' + feedOf(world.key).map(k => SEEDS[k].name.toLowerCase()).join(', ') + '.');
      sfx('ow_harvest'); reopen(world, () => openBarn(world, s, at)); return;
    }
    if (mode === 'fetch') { const { at } = world.dlg, { rec } = world.tract; for (const k in rec.store) inv(sv, k, rec.store[k]); rec.store = {}; sfx('ow_harvest'); reopen(world, () => openBarn(world, s, at)); return; }
    if (mode === 'collect') {
      const g = ANIMALS[world.key].good, n = row.a.ready, { at } = world.dlg, e = (world.animals || []).find(q => q.a === row.a); if (!n) return no();
      inv(sv, g, n); row.a.ready = 0; sv.stats.collected = (sv.stats.collected | 0) + n; if (e) floatText(e.x, e.y - 30, '+' + n + ' ' + GOODS[g].name, '#ffd24a'); sfx('ow_coin'); reopen(world, () => openBarn(world, s, at)); return;
    }
    if (mode === 'buyAnimal') {
      const A = ANIMALS[world.key], guild = !!world.dlg.tab; if (sv.barn.length >= STALLS) return no('The barn is full.'); if ((s.credits | 0) < ANIMAL_PRICE) return no('Not enough credits.');
      const name = A.names.find(q => !sv.barn.some(a => a.name === q)) || A.name; s.credits -= ANIMAL_PRICE; sv.barn.push({ name, fed: 0, due: 0, ready: 0, love: 0 }); settle(topOf(world)); if (indoors(world) && world.animals) stable(world);
      say(name + ' the ' + A.name + ' has moved in' + (guild ? '. Feed at the ' + world.byId.barn.name + '.' : '.'), '#ffd24a', 4); done(() => guild ? openShop(world, s, 'buy') : openBarn(world, s)); return;
    }
    if (mode === 'load' || mode === 'unload') { if (!stow(world, s, row.k, mode === 'load' ? 1 : -1)) return no(); sfx('ow_ui'); reopen(world, () => openShip(world, s)); return; }
    if (mode === 'loadCrops') { let n = 0; for (const k of Object.keys(SEEDS).sort((a, b) => SEEDS[b].sell - SEEDS[a].sell)) n += stow(world, s, k, Infinity); if (!n) return no(); sfx('ow_harvest'); reopen(world, () => openShip(world, s)); return; }   // the dearest first when room is short
    if (mode === 'craft') { const r = row.recipe; if (!canMake(sv, r)) return no(); for (const k of Object.keys(r.need)) inv(sv, k, -r.need[k]); inv(sv, r.id, 1); sv.stats.crafted = (sv.stats.crafted | 0) + 1; floatText(world.player.x, world.player.y, '+1 ' + r.name, '#ffd24a'); sfx('ow_harvest'); reopen(world, () => openCraft(world, s)); return; }
    if (mode === 'eat') { inv(sv, row.k, -1); sv.flags.fed = sv.day; floatText(world.player.x, world.player.y, 'Fed for the day', '#ffd98a'); sfx('ow_coin'); reopen(world, () => openCraft(world, s)); return; }
    const d = world.dlg, keep = new Set((d && d.rows || []).map(r => r.id)), back = () => { const n = world.dlg; world.dlg = n || d; reopen(world, () => openShop(world, s, row.src ? 'sell' : 'buy', keep)); };
    if (mode === 'sell' || mode === 'sellAll') {
      if (row.have <= 0) return no();
      const n = mode === 'sell' ? 1 : row.have, total = n * row.price, go = () => { sell(world, s, row, n); sfx('ow_coin'); back(); };
      if (mode === 'sellAll' && total > SELL_ASK) { openDialog(world, { name: d ? d.name : '', text: 'Sell ' + n + ' × ' + GD(row.k).name + ' for ' + total + '◈?', choices: [['Sell all', go], ['Keep them', back]] }); return; }
      go(); return;
    }
    if ((s.credits | 0) < row.price) return no('Not enough credits.');
    s.credits -= row.price;
    s.seedBag[row.k] = (s.seedBag[row.k] | 0) + 1; if (TREE[row.k]) say('At home, with the Hand, tap an empty bed: you see the square it takes.', '#9fd36a', 4);
    sfx('ow_coin'); back();
  }

  // ── tap resolution ───────────────────────────────────────────────────────
  // Drawing starts inside the safe area (main.js fit()), so on a notched phone the canvas is larger than CONFIG.W x H.
  // These two alone know by how much: the whole canvas in logical units, and the piece of map on it in world px.
  const full = () => { const e = CONFIG.EDGE; return { x: -e.l, y: -e.t, w: CONFIG.W + e.l + e.r, h: CONFIG.H + e.t + e.b }; };
  const inSight = () => { const F = full(), at = (c, v, size) => c + (v - size / 2) / cam.z; return [at(cam.x, F.x, CONFIG.W), at(cam.y, F.y, CONFIG.H), at(cam.x, F.x + F.w, CONFIG.W), at(cam.y, F.y + F.h, CONFIG.H)]; };
  // A hall says itself how its floor lies on the screen (hall_view.js): drawnAt() is where a spot of the ground is drawn, and what
  // the camera follows; spotOf() is the way back. Everywhere else the ground is the picture.
  const inCave = world => { const { room } = world; return !!(room && room.plan.gaze && room.plan.def && room.plan.def.cave); };   // under the ground of open land: its own light, and the dark
  const hallOf = world => { const q = world && world.room; return q && q.plan.turned ? q : null; };
  const drawnAt = (e, q = hallOf(w)) => { if (!q) return e; const p = q.plan.see(e.x - q.x, e.y - q.y), { off } = e; return off ? { x: p.x + q.x + off.x, y: p.y + q.y + off.y } : { x: p.x + q.x, y: p.y + q.y }; };   // off: he is up on something, or on a swing (w.play)
  const spotOf = (x, y, q = hallOf(w)) => { if (!q) return { x, y }; const p = q.plan.spot(x - q.x, y - q.y); return { x: p.x + q.x, y: p.y + q.y, seen: { x, y } }; };   // seen: the spot of the picture itself, which in front of a cliff no floor gives back
  const screenToWorld = (sx, sy) => spotOf((sx - CONFIG.W / 2) / cam.z + cam.x, (sy - CONFIG.H / 2) / cam.z + cam.y);
  const LARGE = 1.5, OVERHEAD = 1.3;   // heights in heroes
  const boxOf = (q, e) => e.way ? e.way.box : e.box || (q.plan.boxes && e.i != null ? q.plan.boxes[e.i] : null);   // what it takes of a turned floor, null for people
  const wayOut = (q, e, n) => { const { out, mid } = e.way, p = q.plan.view.to((mid.x + out[0] * n) * T, (mid.y + out[1] * n) * T); return { x: p.x + q.x, y: p.y + q.y }; };   // n tiles out of a doorway, in the picture
  // Whether a finger on the box of something large means the land beyond it: where nothing of it is drawn, beside a gable or through an arch; and for
  // whoever stands under something one walks through, above his head, if one can walk to what lies there.
  function past(q, e, b, at, h) {
    if (b.high < LARGE || e.kind === 'gate') return false; const { r } = q.pics; if (r && r.paints && !r.paints(b, at.x - q.x, at.y - q.y)) return true; if (!e.open || h < OVERHEAD) return false;   // in the ring of a jump gate the finger means the gate
    const p = w.player, X = p.x - q.x, Y = p.y - q.y, g = q.plan.spot(at.x - q.x, at.y - q.y); return X > b.x0 && X < b.x1 && Y > b.y0 - T && Y < b.y1 + T / 4 && walkable(w, Math.floor((g.x + q.x) / T), Math.floor((g.y + q.y) / T));
  }
  // How far from the middle of someone or something a spot of a turned hall's picture is, 1 at the rim. People come before what they stand at.
  function pickTurned(q, e, at) {
    if (e.way && !w.host) {   // the way out of a room: its sign, its floor and the step before it come before all that stands near, the open door above them after it
      const { out, mid, wide } = e.way, s = wayOut(q, e, 1); if (Math.abs(at.x - s.x) < 52 * far() && Math.abs(at.y - s.y - 26 * far()) < 22 * far()) return 0;
      for (let h = 0; h <= 1.4; h += 0.1) { const p = q.plan.view.from(at.x - q.x, at.y - q.y, h), a = p.x / T - mid.x, b = p.y / T - mid.y, deep = a * out[0] + b * out[1]; if (deep > -0.5 && deep < (h ? 0.5 : 1.6) && Math.abs(a * out[1] - b * out[0]) < wide / 2) return h ? 1.02 : 0.5; } return 9;
    }
    if (e.kind === 'fruit' && e.box) {   // whatever is drawn of it; of two the one in front
      const { crown: [up, wide] = [0.35, 0.35] } = LandPieces.PIECES[e.look.id], U = BldgRig.UNIT, p = drawnAt(e, q), { r } = q.pics; return Math.abs(at.x - p.x) < wide * U * 1.3 && at.y < p.y + 8 && at.y > p.y - (up + wide * 1.3) * U && (!r || !r.paints || r.paints(e.box, at.x - q.x, at.y - q.y)) ? 1.01 - (e.x + e.y) * 1e-7 : 9;
    }
    const b = boxOf(q, e); if (!b) { const p = drawnAt(e, q); return Math.hypot((at.x - p.x) / 22, (at.y - p.y + 34) / 42) / far(); }
    const h0 = e.way ? 0 : q.plan.rise((b.x0 + b.x1) / 2 / T, (b.y0 + b.y1) / 2 / T);
    for (let i = 24; i >= 0; i--) { const h = h0 + b.high * i / 24, p = q.plan.view.from(at.x - q.x, at.y - q.y, h); if (p.x >= b.x0 && p.x <= b.x1 && p.y >= b.y0 && p.y <= b.y1) return past(q, e, b, at, h - h0) ? 9 : (e.kind === 'node' ? 1.02 : 1) - h * 0.01; } return 9;   // of two the finger goes through, the one before the other, and a tree or a rock last
  }
  function spriteBox(e) { if (e.pic) { const q = e.pic, x0 = (e.tx - q.left) * T, y1 = (e.ty + 1) * T; return { x0, x1: x0 + q.fw * T, y0: y1 - q.top, y1, w: q.fw * T, h: q.top }; } const h = entH(e), im = art(e.key); const wpx = e.w || (im ? h * im.naturalWidth / im.naturalHeight : h * 0.7); const hpx = e.w && im ? e.w * im.naturalHeight / im.naturalWidth : h; return { x0: e.x - wpx / 2, x1: e.x + wpx / 2, y0: e.y - hpx, y1: e.y, w: wpx, h: hpx }; }
  function entH(e) { return e.h || 64; }
  const TOUCHED = new Set(['npc', 'node', 'site', 'well', 'sign', 'ship', 'door', 'chest', 'shrine', 'pickup', 'relic', 'landmark', 'ring', 'animal', 'thing', 'gate', 'fruit']), touchable = e => TOUCHED.has(e.kind) || e.kind === 'bldg' && !!e.use;
  function pickEntity(world, wx, wy, seen) {
    const q = hallOf(world), at = q && (seen || drawnAt({ x: wx, y: wy }, q)); let best = null, bd = 1.05;
    for (const e of world.E) {
      if (!touchable(e) || isGone(world, e)) continue; if (world.host && e.kind === 'animal') continue;
      const b = spriteBox(e);
      const nd = q ? pickTurned(q, e, at) : Math.hypot((wx - (b.x0 + b.x1) / 2) / (b.w / 2), (wy - (b.y0 + b.y1) / 2) / (b.h / 2));
      if (nd < bd) { bd = nd; best = e; }
    }
    return best;
  }
  function actionFor(world, s, wx, wy, e = pickEntity(world, wx, wy)) {
    if (e && e.keeper) e = world.E.find(q => q.counter || q.keeps);   // over the counter
    const on = e && inMap(Math.floor(wx / T), Math.floor(wy / T)) ? idx(Math.floor(wx / T), Math.floor(wy / T)) : -1, wants = on >= 0 && e.built && world.ground[on] === G.SOIL && [tool === 'hand' ? handJob(world, on) : TOOLS[tool], 'harvest'].some(job => takes(world, on, job));
    if (e && e.kind === 'fruit') { const bed = on >= 0 && !laden(e.t) && [tool === 'hand' ? handJob(world, on) : TOOLS[tool], 'harvest'].some(job => takes(world, on, job)), a = bed ? null : treeJob(world, e); if (a) return a; e = null; }   // a bed behind the leaves that wants work comes first
    const under = wants || e && e.open && walkable(world, Math.floor(wx / T), Math.floor(wy / T)) && wy > e.y - e.fh * T;   // a bed that wants work behind what was built, or the way through an arch
    if (e && !under) {
      const tx = e.tx != null ? e.tx : Math.floor(e.x / T), ty = e.ty != null ? e.ty : Math.floor(e.y / T);
      // reach the door tile for buildings, an adjacent tile for everything else
      const goal = e.kind === 'bldg' || e.kind === 'landmark' || e.kind === 'gate' ? { tx: doorOf(e)[0], ty: doorOf(e)[1] } : { tx, ty };
      if (e.kind === 'thing') { const p = world.player, far = q => Math.hypot((q[0] + 0.5) * T - p.x, (q[1] + 0.5) * T - p.y), q = e.seats.slice().sort((a, b) => far(a) - far(b))[0]; return { type: 'use', ent: e, x: e.x, y: e.y, goal: { tx: q[0], ty: q[1] }, range: T * 2.2 }; }
      if (e.kind === 'npc') return { type: 'talk', ent: e, x: e.x, y: e.y, goal, range: T * 1.7 };
      if (e.kind === 'node') return { type: 'node', ent: e, x: e.x, y: e.y, goal, range: T * 1.5 };
      if (e.kind === 'site') return { type: 'salvage', ent: e, x: e.x, y: e.y, goal, range: T * (1.2 + SITES[e.site].fw * 0.6) };
      if (e.kind === 'chest' || e.kind === 'shrine' || e.kind === 'pickup' || e.kind === 'relic') return { type: e.kind, ent: e, x: e.x, y: e.y, goal, range: T * 1.6 };
      if (e.kind === 'landmark') return { type: 'landmark', ent: e, x: e.x, y: e.y, goal, range: T * 1.6 };
      if (e.kind === 'ring') return { type: 'ring', ent: e, x: e.x, y: e.y, goal, range: 60 };
      if (e.kind === 'door') return { type: 'use', ent: e, x: e.x, y: e.y, goal, range: T * 2.2 };
      if (e.kind === 'well') return { type: 'refill', ent: e, x: e.x, y: e.y, goal, range: T * 1.6 };
      if (e.kind === 'animal') return { type: 'use', ent: e, x: e.x, y: e.y, goal: e.pen ? goal : { tx, ty: world.pen.r[3] + 2 }, range: T * (e.pen ? 1.7 : 5) };   // from the front of the fence
      return { type: 'use', ent: e, x: e.x, y: e.y, goal, range: T * (e.kind === 'ship' ? 2.6 : 1.7) };
    }
    const tx = Math.floor(wx / T), ty = Math.floor(wy / T);
    if (!inMap(tx, ty)) return null;
    const i = idx(tx, ty), g = world.ground[i], cx = (tx + 0.5) * T, cy = (ty + 0.5) * T;
    if (g === G.WATER) return world.def.liquid === 'water' ? { type: 'refill', x: cx, y: cy, goal: { tx, ty }, range: T * 1.6 } : { type: 'walk', x: wx, y: wy, goal: { tx, ty } };
    const tree = !world.interior && !world.top && g === G.SOIL ? treeOn(world.sv, i) : undefined, job_ = tree !== undefined && treeJob(world, world.byId['tree_' + tree]); if (job_) return job_;
    const up = world.interior ? [] : pieceAt(world, i); if (up.some(k => PIECES[k].solid)) return bedJob(world, i, 'piece');
    for (const job of [tool === 'hand' ? handJob(world, i) : TOOLS[tool], 'harvest']) if (takes(world, i, job)) return bedJob(world, i, job);   // a ripe bed is picked whatever is in hand
    if (tool === 'hoe' && !world.interior && takes(world, i, 'fill')) return bedJob(world, i, 'fill');
    if (tool === 'hand' && !world.interior && (up.length || settable(world, i).length)) return bedJob(world, i, 'piece');
    return { type: 'walk', x: wx, y: wy, goal: { tx, ty } };
  }
  const MARK = { walk: '#ffffff', till: '#e0a45e', fill: '#b8c890', plant: '#9fd36a', water: '#6fb7ff', refill: '#6fb7ff', harvest: '#ffd24a', fruit: '#ffd24a', tree: '#cfe8b0', brush: '#d8d2d2', cut: '#8fe0b0' };
  function orderAction(world, s, a) {
    const p = world.player;
    if (!a) return;
    const ptx = Math.floor(p.x / T), pty = Math.floor(p.y / T);
    let path = findPath(world, ptx, pty, a.goal.tx, a.goal.ty, p.x, p.y, a.dark ? (x, y) => known(world, x, y) : null);
    if (!path) { say(a.dark ? 'Unexplored land starts here. Walk on to map it.' : 'Can\'t get there.', '#ff9a3c', a.dark ? 2.4 : 1.4); return; }
    if (a.dark) say('Unexplored land: walking as far as your map goes.', '#cfd8ff'); else if (a.type === 'walk' && hallOf(world)) { const e = path[path.length - 1] || p; if (!touch(world, a.x, a.y) && Math.hypot(a.x - e.x, a.y - e.y) < T * 1.5) path = smoothPath(world, p.x, p.y, [...path.slice(0, -1), { x: a.x, y: a.y }]); }
    else if (a.type === 'walk' && walkable(world, a.goal.tx, a.goal.ty)) path.push({ x: a.x, y: a.y });
    p.path = path; p.act = a.type === 'walk' ? null : a; p.queue = null; p.wpT = 0; p.wpD = null;
    if (a.type === 'walk' && !world.interior) {   // say what this bed wants
      const i = idx(a.goal.tx, a.goal.ty), R = ruleOf(world), hand = tool === 'hand', want = waits(world, i) ? R.wait : tool === 'can' && R && R.moist && fieldOf(world).crops[i] ? 'Beds here never dry. No need for the can' : tool === 'hoe' && groundOf(world)[i] === 2 ? 'Clear it first: fell the tree, break the rock, pull the bush' : !hand ? null : takes(world, i, 'water') ? 'Pick the Can to water' : takes(world, i, 'plant') ? 'Pick Seeds to plant here' : world.farmable[i] && takes(world, i, 'till') ? 'Pick the Hoe to dig here' : dim(world, i) ? 'Too far from a lantern: this grows at half speed' : null;
      if (want) world.tip = { text: want, t: 3 };
    }
    if (typeof input !== 'undefined') { p.axIgn = input.ax; p.ayIgn = input.ay; }   // whatever the stick reads now is not a new command
    tapMark = { x: a.x, y: a.y, t: 0.8, col: MARK[a.type] || '#ffd24a' };
  }
  // What the hero could turn to, in the order of world.E. Trees and rocks, nearly all there is, never move: of them only those in the squares round him.
  // Sorted out once for a list: a thing that comes, goes or takes another's place gives it another end, another length or another list.
  const PATCH = 6 * T;
  function closeBy(world, p) {
    const { E } = world, last = E[E.length - 1]; let C = world.close;
    if (!C || C.E !== E || C.n !== E.length || C.last !== last) { C = world.close = { E, n: E.length, last, rest: [], near: new Map(), at: null, list: null }; E.forEach((e, i) => { if (!touchable(e)) return; if (e.kind !== 'node' || e.seats) { C.rest.push([i, e]); return; } const k = Math.floor(e.x / PATCH) + ',' + Math.floor(e.y / PATCH); if (!C.near.has(k)) C.near.set(k, []); C.near.get(k).push([i, e]); }); }
    const u = Math.floor(p.x / PATCH), v = Math.floor(p.y / PATCH), at = u + ',' + v; if (C.at === at) return C.list; const l = C.rest.slice(); for (let y = v - 1; y <= v + 1; y++) for (let x = u - 1; x <= u + 1; x++) l.push(...C.near.get(x + ',' + y) || []);
    C.at = at; return C.list = l.sort((a, b) => a[0] - b[0]).map(q => q[1]);
  }
  function nearest(world, s) {
    const p = world.player; let best = null, bd = 1e9;
    for (const e of closeBy(world, p)) {
      if (!e.seats && (Math.abs(e.x - p.x) > 6 * T || Math.abs(e.y - p.y) > 6 * T)) continue;
      if (e.keeper || e.way || isGone(world, e)) continue;   // a doorway needs no asking: one walks through
      if (world.host && e.kind === 'animal') continue;
      const D = (e.kind === 'bldg' || e.kind === 'gate') && doorOf(e), ax = D ? (D[0] + 0.5) * T : e.x, ay = D ? (D[1] + 1) * T : e.y;
      const d = e.seats ? Math.min(...e.seats.map(q => Math.hypot((q[0] + 0.5) * T - p.x, (q[1] + 0.5) * T - p.y))) : Math.hypot(p.x - ax, p.y - ay) - (e.kind === 'ship' ? T : 0);
      if (d < bd) { bd = d; best = e; }
    }
    return bd < T * 1.7 && !(best.kind === 'ring' && !atPlinth(world, p.x, p.y)) ? best : null;
  }

  // ── chunks (baked ground) ────────────────────────────────────────────────
  function dirtyTile(i) {
    if (!chunks) return; const tx = i % MW, ty = (i / MW) | 0;
    for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) { const cx = Math.floor((tx + dx) / CS), cy = Math.floor((ty + dy) / CS); if (cx < 0 || cy < 0 || cx >= chunks.cw) continue; const c = chunks[cy * chunks.cw + cx]; if (c) { c.dirty = true; c.retryAt = 0; } }
  }
  function pattern(g, key) {
    if (pats[key]) return pats[key];
    const im = art(key); if (!im) return null;
    const p = g.createPattern(im, 'repeat');
    if (p && p.setTransform && typeof DOMMatrix !== 'undefined') p.setTransform(new DOMMatrix().translate(1, 1).scale(2 * T / im.naturalWidth, T / im.naturalHeight));
    pats[key] = p; return p;
  }
  function blobPath(g, world, tx, ty, x, y, fam) {
    const same = (dx, dy) => inMap(tx + dx, ty + dy) && GFAM[world.ground[idx(tx + dx, ty + dy)]] === fam;
    const r = 14, n = same(0, -1), s_ = same(0, 1), e = same(1, 0), w_ = same(-1, 0);
    const rtl = (n || w_) ? 0 : r, rtr = (n || e) ? 0 : r, rbr = (s_ || e) ? 0 : r, rbl = (s_ || w_) ? 0 : r;
    g.beginPath();
    g.moveTo(x + rtl, y); g.lineTo(x + T - rtr, y); g.quadraticCurveTo(x + T, y, x + T, y + rtr);
    g.lineTo(x + T, y + T - rbr); g.quadraticCurveTo(x + T, y + T, x + T - rbr, y + T);
    g.lineTo(x + rbl, y + T); g.quadraticCurveTo(x, y + T, x, y + T - rbl);
    g.lineTo(x, y + rtl); g.quadraticCurveTo(x, y, x + rtl, y); g.closePath();
  }
  function bakeChunk(world, c) {
    const g = c.cv.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.cv.width, c.cv.height);
    let complete = true;
    const fillTile = (tx, ty, gt, blob) => {
      const x = (tx - c.tx0) * T + 1, y = (ty - c.ty0) * T + 1;
      const tex = world.interior && world.interior.tex, open = (yy) => inMap(tx, yy) && world.ground[idx(tx, yy)] !== G.WALL;
      const key = !tex ? world.def.set + '_flat_' + GTEX[gt] : gt !== G.WALL ? tex.floor : open(ty + 1) ? tex.wall : tex.top, p = pattern(g, key);
      if (!p) complete = false;
      g.fillStyle = p || groundCol(world.def, gt);
      if (!blob && (gt === G.PEBBLE || gt === G.FLOWER)) {   // variant = base + 55% overlay
        const pb = pattern(g, world.def.set + '_flat_' + GTEX[G.GRASS]); if (!pb) complete = false;
        g.fillStyle = pb || groundCol(world.def, G.GRASS); g.fillRect(x, y, T, T);
        g.globalAlpha = 0.55; g.fillStyle = p || groundCol(world.def, gt); g.fillRect(x, y, T, T); g.globalAlpha = 1; return;
      }
      if (tex) { g.fillRect(x, y, T, T); if (gt !== G.WALL && !open(ty - 1)) { const q = g.createLinearGradient(0, y, 0, y + 14); q.addColorStop(0, 'rgba(0,0,0,0.5)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(x, y, T, 14); } }   // plates, not blobs; the wall throws a shadow
      else if (blob) {
        blobPath(g, world, tx, ty, x, y, GFAM[gt]); g.fill();
        if (gt === G.WALL) { g.fillStyle = world.wallCol || 'rgba(20,14,10,0.78)'; g.fill(); }
      }
      else g.fillRect(x, y, T, T);
    };
    // Shade the outline of a family (no inner grid). One path, one stroke: straight runs
    // overlap by 2px so inner corners close, rounded corners follow blobPath.
    const outline = (fam) => {
      const r = 14; g.beginPath();
      for (let ty = c.ty0 - 1; ty <= c.ty0 + CS; ty++) for (let tx = c.tx0 - 1; tx <= c.tx0 + CS; tx++) {
        const same = (dx, dy) => inMap(tx + dx, ty + dy) && GFAM[world.ground[idx(tx + dx, ty + dy)]] === fam;
        if (!same(0, 0)) continue;
        const x = (tx - c.tx0) * T + 1, y = (ty - c.ty0) * T + 1, n = same(0, -1), s_ = same(0, 1), w_ = same(-1, 0), e = same(1, 0);
        const lo = open => open ? -2 : r, hi = open => open ? T + 2 : T - r;
        if (!n) { g.moveTo(x + lo(w_), y + 1); g.lineTo(x + hi(e), y + 1); }
        if (!s_) { g.moveTo(x + lo(w_), y + T - 1); g.lineTo(x + hi(e), y + T - 1); }
        if (!w_) { g.moveTo(x + 1, y + lo(n)); g.lineTo(x + 1, y + hi(s_)); }
        if (!e) { g.moveTo(x + T - 1, y + lo(n)); g.lineTo(x + T - 1, y + hi(s_)); }
        for (const [open, x0, y0, sx, sy] of [[n || w_, x + 1, y + 1, 1, 1], [n || e, x + T - 1, y + 1, -1, 1], [s_ || w_, x + 1, y + T - 1, 1, -1], [s_ || e, x + T - 1, y + T - 1, -1, -1]])
          if (!open) { g.moveTo(x0, y0 + sy * (r - 1)); g.quadraticCurveTo(x0, y0, x0 + sx * (r - 1), y0); }
      }
      g.strokeStyle = 'rgba(0,0,0,0.20)'; g.lineWidth = 2; g.stroke();
    };
    // pass order: grass family → soil → paving → water (later families sit on top)
    for (let pass = 0; pass < 5; pass++) {
      const fam = [0, 3, 1, 2, 4][pass];
      for (let ty = c.ty0 - 1; ty <= c.ty0 + CS; ty++) for (let tx = c.tx0 - 1; tx <= c.tx0 + CS; tx++) {   // one ring of neighbours = the bleed
        if (!inMap(tx, ty)) continue;
        const gt = world.ground[idx(tx, ty)];
        if (pass === 0) fillTile(tx, ty, GFAM[gt] === 0 ? gt : world.interior ? G.PATH : G.GRASS, false);   // under everything, so rounded corners show this world's ground
        else if (GFAM[gt] === fam) fillTile(tx, ty, gt, true);
      }
      if (pass && !(world.interior && world.interior.tex)) outline(fam);
    }
    // final only when EVERY ground texture of this world is decoded — a chunk baked
    // mid-load (some tiles on fallback colour) keeps retrying a few times a second
    const allLoaded = world.interior && world.interior.tex ? Object.values(world.interior.tex).every(art) : GTEX.every(v => !!art(world.def.set + '_flat_' + v));
    c.dirty = !(complete && allLoaded);
    if (c.dirty) c.retryAt = (world.dayT || 0) + 0.35;   // textures still decoding: retry a few times a second, not every frame
  }
  function ensureChunks(world) {
    if (chunks && chunks.world === world) return;
    const cw = Math.ceil(MW / CS), ch = Math.ceil(MH / CS);
    chunks = []; chunks.cw = cw; chunks.world = world;
    for (let cy = 0; cy < ch; cy++) for (let cx = 0; cx < cw; cx++) chunks.push({ cv: null, tx0: cx * CS, ty0: cy * CS, dirty: true, retryAt: 0, used: 0 });
  }
  // Canvases are created on first view and the least-recently-seen ones are freed past
  // CHUNK_CAP, so memory is bounded by the viewport, not the map (≈1.3 MB per canvas).
  const CHUNK_CAP = 24;
  function chunkCanvas(c) {
    if (!c.cv) { c.cv = document.createElement('canvas'); c.cv.width = c.cv.height = CS * T + 2; c.dirty = true; c.retryAt = 0; }   // +1px bleed each side
    return c.cv;
  }
  function trimChunks(now) {
    const live = chunks.filter(c => c.cv); if (live.length <= CHUNK_CAP) return;
    live.sort((a, b) => a.used - b.used);
    for (let i = 0; i < live.length - CHUNK_CAP; i++) { live[i].cv = null; live[i].dirty = true; }
  }

  // ── drawing ──────────────────────────────────────────────────────────────
  // One pre-rendered radial shadow, scaled per use (was a createRadialGradient
  // per sprite per frame — hundreds of allocations a frame on a phone).
  let _shadow = null, _glow = null;
  function drawShadow(g, x, y, rx, ry, a) {
    if (!_shadow) {
      _shadow = document.createElement('canvas'); _shadow.width = _shadow.height = 64;
      const c = _shadow.getContext('2d'), gr = c.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, 'rgba(0,0,0,0.34)'); gr.addColorStop(0.7, 'rgba(0,0,0,0.18)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = gr; c.fillRect(0, 0, 64, 64);
    }
    if (a !== 1) g.globalAlpha = a;
    g.drawImage(_shadow, x - rx, y - ry, rx * 2, ry * 2);
    if (a !== 1) g.globalAlpha = 1;
  }
  function drawSprite(g, e, x, y, h, flip, wPx) {
    const im = art(e.key);
    let wpx, hpx;
    if (im) { if (wPx) { wpx = wPx; hpx = wPx * im.naturalHeight / im.naturalWidth; } else { hpx = h; wpx = h * im.naturalWidth / im.naturalHeight; } }
    else { hpx = wPx ? wPx * 0.9 : h; wpx = wPx || h * 0.7; }
    // soft contact shadow — wide for buildings/props so they read as sitting on the ground
    const big = e.kind === 'bldg' || e.kind === 'ship';
    const rx = wpx * (big ? 0.5 : e.kind === 'npc' ? 0.34 : 0.42), ry = Math.max(4, rx * (big ? 0.3 : 0.32));
    drawShadow(g, x, y - 3, rx, ry, big ? 1 : 0.85);
    g.save(); g.translate(x, y + (e.sink || 0)); if (flip) g.scale(-1, 1);
    if (im) g.drawImage(im, -wpx / 2, -hpx, wpx, hpx);
    else { g.fillStyle = e.kind === 'npc' ? '#d9a066' : e.kind === 'bldg' ? '#a67c52' : '#5f9e4a'; g.beginPath(); g.roundRect(-wpx / 2, -hpx, wpx, hpx, 8); g.fill(); }
    g.restore();
  }
  function nightAlpha(t) { if (t < 5) return 0.62; if (t < 6.4) return 0.62 * (6.4 - t) / 1.4; if (t < 18) return 0; if (t < 21) return 0.62 * (t - 18) / 3; return 0.62; }
  // How bright lamps and windows are, 0 to 1: lit a little before 6 pm, while there is light to see by.
  const lampsAt = t => Math.max(nightAlpha(t) / 0.62, t < 12 ? 0 : 0.55 * clamp((t - 17.7) / 0.3, 0, 1) + 0.45 * clamp((t - 18) / 2, 0, 1));
  // [r,g,b,a] overlay for the hour: blends dawn → day → golden → dusk → night
  const TINT_MIRA = [[5, [20, 26, 80, 0.6]], [6, [255, 176, 132, 0.17]], [7.5, [255, 230, 190, 0.05]], [12, [255, 255, 255, 0]], [16.5, [255, 235, 200, 0.03]], [18.3, [255, 160, 70, 0.2]], [19.6, [150, 80, 140, 0.32]], [21, [20, 26, 80, 0.6]]];
  function dayTint(t, K) {
    K = K || TINT_MIRA;
    if (t <= K[0][0] || t >= K[K.length - 1][0]) return K[0][1];
    for (let i = 1; i < K.length; i++) if (t <= K[i][0]) { const [t0, a] = K[i - 1], [t1, b] = K[i], f = (t - t0) / (t1 - t0); return [Math.round(a[0] + (b[0] - a[0]) * f), Math.round(a[1] + (b[1] - a[1]) * f), Math.round(a[2] + (b[2] - a[2]) * f), a[3] + (b[3] - a[3]) * f]; }
    return [0, 0, 0, 0];
  }
  // Screen-space weather: rain streaks, drifting ash, horizontal sand, rising motes
  const TOUCH = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)');
  const CALM = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)');
  function drawWeather(g, F, kind) {
    const X = d => F.x + d.x * F.w, Y = d => F.y + d.y * F.h;
    const v = CALM && CALM.matches ? 0.12 : 1;   // asked for less motion: it only drifts
    if (!rain || rain.kind !== kind) { rain = []; rain.kind = kind; for (let i = 0; i < (kind === 'rain' ? 110 : 70); i++) rain.push({ x: Math.random(), y: Math.random(), s: 0.7 + Math.random() * 0.6, ph: Math.random() * 7 }); }
    if (kind === 'rain') {
      g.strokeStyle = 'rgba(210,225,245,0.35)'; g.lineWidth = 1.2; g.beginPath();
      for (const d of rain) { d.y += 0.012 * d.s * v; d.x -= 0.0025 * d.s * v; if (d.y > 1) { d.y = -0.05; d.x = Math.random(); } if (d.x < 0) d.x += 1; g.moveTo(X(d), Y(d)); g.lineTo(X(d) - 3, Y(d) + 11 * d.s); }
      g.stroke(); return;
    }
    if (kind === 'sand') {
      g.strokeStyle = 'rgba(240,210,150,0.45)'; g.lineWidth = 1.5; g.beginPath();
      for (const d of rain) { d.x += 0.02 * d.s * v; d.y += Math.sin(d.ph += 0.05 * v) * 0.001 * v; if (d.x > 1) { d.x = -0.05; d.y = Math.random(); } g.moveTo(X(d), Y(d)); g.lineTo(X(d) - 16 * d.s, Y(d) + 1); }
      g.stroke(); return;
    }
    const up = kind === 'motes';
    for (const d of rain) {
      d.y += (up ? -0.0018 : 0.0025) * d.s * v; d.x += Math.sin(d.ph += 0.02 * v) * 0.0015 * v;
      if (d.y < -0.02) { d.y = 1.02; d.x = Math.random(); } if (d.y > 1.02) { d.y = -0.02; d.x = Math.random(); }
      g.fillStyle = up ? 'rgba(200,150,255,' + (0.35 + 0.3 * Math.sin(d.ph * 3)) + ')' : 'rgba(210,200,190,0.55)';
      g.beginPath(); g.arc(X(d), Y(d), up ? 1.8 : 2.4 * d.s, 0, Math.PI * 2); g.fill();
    }
  }
  // ── rigged characters ────────────────────────────────────────────────────
  // Anyone on the map can be a rigged model: poseFigure() once per drawn frame, one
  // CharRig.render() for everybody posed, then drawFigure() at the character's place in
  // the y-sorted pass. drawFigure returns false whenever the rig cannot draw (no WebGL,
  // context lost), and the caller draws its sprite instead.
  let cast = [];   // entities holding a figure on this map
  const rigged = () => typeof CharRig !== 'undefined' && CharRig.available();
  // look: CharRig look data; h: world px tall; heading: radians, + = south. Speed is the
  // ground e really covered since its last pose, so nothing walks in place. phase drives the
  // clip by hand (0..1); without it the clip runs at its own pace. weight: least blend-in.
  function poseFigure(e, look, h, heading, action, phase, weight) {
    let f = e.fig; const first = !f || f.look !== look, V = hallOf(w) && w.room.plan.view;
    if (first) { if (f) f.c.dispose(); else cast.push(e); f = e.fig = { look, c: (e.kind === 'animal' ? AnimalRig : CharRig).create(look, { height: h, view: V ? V.body : null, seed: 1 + Math.floor(e.x * 7 + e.y) }), x: e.x, y: e.y, t: w.dayT }; }
    const c = f.c, dt = w.dayT - f.t; let dx = e.x - f.x, dy = e.y - f.y; f.x = e.x; f.y = e.y; f.t = w.dayT;
    const jump = first || dt > 0.5 || Math.hypot(dx, dy) > T; if (jump) dx = dy = 0;   // placed, or back from off screen
    if (V) { heading = V.facing(heading); [dx, dy] = V.step(dx, dy); } c.setHeading(heading, jump); c.setAction(action || null);
    if (action && phase != null) { const k = c.acts[action]; k.t = phase; k.w = Math.max(k.w, weight); }
    c.advance(dt, dx, dy);
    return c;
  }
  const CAN_SIDE = 1.4, CAN_BIG = 1.5;   // watering away from us he turns his side to it, or his body hides the can; at its true size the hands cover it
  function poseHero(p) {
    const q = p.swing, clip = q ? q.m.clip : p.talk > 0 || w.play && w.play.busy > 0 ? 'talk' : p.carry ? 'carry' : null, t0 = p.fig ? p.fig.t : w.dayT;
    const V = hallOf(w) && w.room.plan.view, a = V ? V.facing(p.headTo) : p.headTo;   // the way he turns on the screen
    const c = poseFigure(p, CharRig.LOOKS.hero, HERO_H, clip === 'water' && Math.sin(a) < -0.5 ? p.headTo - a - Math.PI / 2 + (Math.cos(a) < -0.3 ? -CAN_SIDE : CAN_SIDE) : p.headTo, clip, q ? swingPhase(p) : null, q ? Math.min(1, q.u * 1.8) : 0), tip = c.toolTip(); c.setSeat(p.sit && !p.sit.up ? SEAT_UP : null);
    if (c.tool === 'water') { for (let i = 0; i < 12; i++) c.toolM[i] *= CAN_BIG; if (tip) { const hand = c.screen(c.tc); tip.x += (tip.x - hand.x) * (CAN_BIG - 1); tip.y += (tip.y - hand.y) * (CAN_BIG - 1); } }
    // the real crop or relic instead of the rig's stand-in
    if (q) p.item = q.item; else if (p.carry) p.item = p.carry.item; else if (c.tool !== 'pick' && c.tool !== 'carry') p.item = null;   // kept while the hands let go
    p.held = null;
    if (c.tool === 'pick' || p.item) { c.toolS = 0; if (tip && p.item) p.held = { key: p.item, x: tip.x, y: tip.y, h: 26 }; }
    if (tip && q && q.a.type === 'water' && q.hit && q.t < 0.6) {   // the pour
      p.pour = (p.pour || 0) + (w.dayT - t0) * 90; const at = drawnAt(p);
      for (; p.pour >= 1; p.pour--) parts.push({ x: at.x + tip.x + (Math.random() - 0.5) * 5, y: at.y + tip.y, vx: Math.cos(a) * 22 + (Math.random() - 0.5) * 16, vy: Math.sin(a) * 14, life: 0.3 + Math.random() * 0.08, col: '#8fd0ff' });
    }
    return c;
  }
  // Talking is a gesture for as long as the conversation is open; a keeper's is the list on the counter.
  const talksTo = (n) => { const d = w.dlg; return !!d && (d.npc === n || (!!n.keeper && !!d.shop)); };
  const saying = n => !!w.hail && w.hail.n === n && !!w.hail.text;
  // In a hall they work, and take turns when they talk among themselves.
  const poseNPC = (n) => { const c = poseFigure(n, n.look, HERO_H, n.heading, talksTo(n) || saying(n) ? 'talk' : n.walking || (n.act === 'talk' && Math.sin(w.dayT * 0.9 + n.x) < 0) ? null : n.act); c.setSeat(n.sits ? 0 : null); c.setLantern(isLate(w, n)); return c; };
  // Sculpting a world's people takes about a second in all, so it runs a slice per frame: the landing fade waits
  // for it (HOLD_FADE seconds at most), then whoever is left keeps a sprite until their turn. Nearest people first.
  const HOLD_FADE = 2.5, picScale = () => document.getElementById('game').width / full().w;
  function dropPics(world) { BldgRig.release(); BldgRig.forget(); const top = topOf(world); top.rig = null; top.icons = 0; for (const e of top.E) e.pic = null; }
  // The system can end the graphics process while the game sleeps. It takes the pixels of every 2D canvas along, and
  // nothing says so but the WebGL context coming back (CharRig.revived). Whatever was painted once is painted again;
  // the surface around a cave or a room follows on the way out.
  let revived = 0;
  function repaint() {
    chunks = null; pats = {}; _shadow = _glow = _dark = lamps = mm = null; RoomRig.forget(); LandRig.forget(); Ambient.forget();
    if (areaOf(w)) { w.room.pics.r = null; paintLand(w); } else if (w.vault) buildPics(w, vaultJobs); else if (!w.interior) buildPics(w, surfaceJobs);
    else { dropPics(w); w.models = []; if (w.room) { w.room.pics.r = null; addJob(w, w.room.pics.job); } }
  }
  // The pictures of what we leave go before the next ones are built, one job a tick, last job first.
  function buildPics(world, jobs) {
    if (!rigged()) return;
    dropPics(world);
    world.models = jobs(world); world.sculpt = true; world.held = 0;
  }
  function surfaceJobs(world) {
    const put = (e, pic) => { e.veil = 1; e.pic = pic; e.shown = e.model; }, door = world.byId.door_cave2;
    const seal = door ? [q => { const d = LandmarkRig.door(world.key, q); put(door, d && Object.assign(d, { fw: 3, fh: 1, left: 1, smoke: [] })); }, ...LandmarkRig.doorParts(world.key).map(id => q => LandmarkRig.picture(id, q))] : [];
    const props = [q => { world.rig = FarmRig.kit(world.key, q); world.icons = q; }, ...[...FarmRig.icons, ...FarmRig.parts(world.key)].map(id => q => FarmRig.picture(id, q))];   // the kit is put together last
    return [...props, () => AnimalRig.prepare(world.key), ...world.E.filter(e => e.model).map(e => q => put(e, modelPic(e, q))), ...seal];
  }
  function sculptCast() {
    const room = !w.host && (w.fadeDir > 0 || w.room && w.room.b); if (room && !idle) return;   // for a room: only in the frames in which nothing is drawn, so that going in is as smooth as walking
    if (w.models.length) {   // buildings take 20 to 110 ms each, so they come first, in the dark; the farm's small ones go several to a tick
      const t0 = performance.now(); do w.models.pop()(picScale()); while (w.models.length && performance.now() - t0 < (room ? ROOMY * idle : 12));
      if (!w.models.length && !room) BldgRig.release();        // takes 20 ms: not while somebody goes in
      return;
    }
    const p = w.player, far = (n) => Math.hypot(n.x - p.x, n.y - p.y), black = w.fadeDir < 0 && w.fade >= 1;
    const list = [CharRig.LOOKS.hero, ...w.npcs.slice().sort((a, b) => far(a) - far(b)).map(n => n.look), ...(w.host && !w.host.land ? toolsOf(w.host.folk) : ['stool', 'lantern', 'hoe', 'chop', 'mine', 'water', 'pick', 'carry'])];   // first what those who sit or carry a light are seen with
    const ms = room ? ROOMY * idle : black || w.host || w.areas && !CharRig.ready(CharRig.LOOKS.hero) ? 8 * Math.min(1, idle) : 3 * idle; if (ms && !CharRig.prepareStep(list, ms)) w.sculpt = false;
  }
  // Buildings with a `model` are pictures from bldg_rig.js, anchored on the front edge of the door tile; the
  // sprite is the fallback. Their lit windows go on a layer of their own, painted in the same order as the
  // scene, so whatever stands in front rubs the light out.
  const drawModel = (g, e, layer = 'draw') => { const a = g.globalAlpha; g.globalAlpha = a * e.veil; const [x, y] = e.at || [(e.tx + 0.5) * T, (e.ty + 1) * T]; e.pic[layer](g, x, y, e.sealed ? (!w.sv.flags.vault_open ? 0 : w.scene ? w.scene.t : Infinity) : w.dayT); g.globalAlpha = a; };
  // These are tall enough to hide the hero: one he stands behind turns see-through.
  function veilModels(dt) {
    if (areaOf(w)) return; const p = w.player;                      // on turned land the rig does it: a look at every tree in each tick for nothing
    for (const e of w.E) if (e.pic) { const b = spriteBox(e), hid = p.y < b.y1 - e.pic.fh * T + 4 && p.y > b.y0 + 20 && p.x > b.x0 - 14 && p.x < b.x1 + 14; e.veil = e.veil + ((hid ? 0.4 : 1) - e.veil) * Math.min(1, dt * 8); }
  }
  let lamps = null;
  // A layer the size of the canvas, empty or in one colour, with the world's own transform.
  function lampLayer(g, col) {
    const cv = g.canvas, L = lamps = lamps || document.createElement('canvas').getContext('2d'), m = g.getTransform();
    if (L.canvas.width !== cv.width || L.canvas.height !== cv.height) { L.canvas.width = cv.width; L.canvas.height = cv.height; }
    L.setTransform(1, 0, 0, 1, 0, 0); L.clearRect(0, 0, cv.width, cv.height); if (col) { L.globalCompositeOperation = 'source-over'; L.fillStyle = col; L.fillRect(0, 0, cv.width, cv.height); }
    L.setTransform(m.a * cam.z, 0, 0, m.d * cam.z, m.e + w.view[0] * m.a, m.f + w.view[1] * m.d); return L;
  }
  function drawLamps(g, list, now, night) {
    const lit = list.filter(e => e.pic || e.glow); if (!lit.length) return;
    const L = lampLayer(g);
    const over = (e) => w.vault || lit.some(b => { const q = b.pic ? b.pic.box : b.glow, x = (b.pic ? (b.tx + 0.5) * T : b.x) + q.x, y = (b.pic ? (b.ty + 1) * T : b.edge) + q.y; return e.x > x - 60 && e.x < x + q.w + 60 && e.y > y && e.y - 170 < y + q.h; });
    for (const e of list.slice(list.indexOf(lit[0]))) {
      if (!over(e)) continue;
      L.globalCompositeOperation = 'destination-out'; paintEntity(L, e, now);
      if (e.pic) { L.globalCompositeOperation = 'lighter'; drawModel(L, e, 'drawGlow'); }
      if (e.glow) { L.globalCompositeOperation = 'lighter'; w.rig[e.piece + 'Glow'](L, e.x, e.edge); }
    }
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'lighter'; g.globalAlpha = Math.min(1, night / 0.62); g.drawImage(L.canvas, 0, 0); g.restore();
  }
  // The night tint, thinner round every bed lantern: what stands there keeps its own colours.
  function drawTint(g, col, lanterns, night) {
    const L = lampLayer(g, col); L.globalCompositeOperation = 'destination-out'; for (const e of lanterns) w.rig.light(L, e.x, e.edge, night);
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(L.canvas, 0, 0); g.restore();
  }
  // The night over open land, thinner round every lamp and lit window.
  function thinTint(g, col, land, night) {
    const L = lampLayer(g, col), { x, y } = w.room, [x0, y0, x1, y1] = inSight(); L.globalCompositeOperation = 'destination-out';
    land.pools({ x: x0 - x, y: y0 - y, w: x1 - x0, h: y1 - y0 }, (u, v, r) => { const n = r * 1.5, q = L.createRadialGradient(0, 0, 0, 0, 0, n); q.addColorStop(0, 'rgba(0,0,0,' + 0.75 * night + ')'); q.addColorStop(1, 'rgba(0,0,0,0)'); L.save(); L.translate(x + u, y + v); L.scale(1, 0.7); L.fillStyle = q; L.beginPath(); L.arc(0, 0, n, 0, 7); L.fill(); L.restore(); });
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(L.canvas, 0, 0); g.restore();
  }
  // Whoever stays where they are is drawn anew ten times a second and kept in between, shadow and all. From far off five times, and who walks 15.
  const REST = 0.095, KEPT = { x: 62, y: 100, w: 150, h: 124 };   // s; px round the feet
  // So do the animals on land of one's own at any distance, three of them to a picture: a full pasture costs as much as a small one.
  let woken = 0;
  function rest(e, now) {
    const own = e.kind === 'animal' && !!e.pen, off = own || far() > 1.2, stays = !(e.walking || e.to) && e.keptX === e.x && e.keptY === e.y, still = !!e.fig && e.kept !== undefined && (stays || off); const moved = e.hidden && !stays; e.asleep = still && !!e.kept && !moved && now - e.keptAt < (!off ? REST : stays ? REST * 2 : 0.06) && now >= e.keptAt; if (own && still && e.kept && !moved && !e.asleep && ++woken > 3) e.asleep = true; e.still = still; e.stays = stays; e.keptX = e.x; e.keptY = e.y; if (e.kept === undefined) e.kept = null;
  }
  const hide = (g, e, own) => w.room.pics.r.over(g, w.room.x, w.room.y, e.x - w.room.x, e.y - w.room.y, own);
  function drawFigure(g, e) {
    if (!e.fig || !rigged()) return false;
    if (e.still) {
      const at = drawnAt(e), k = g.getTransform().a, W = Math.ceil(KEPT.w * k), H = Math.ceil(KEPT.h * k); if (!e.asleep) {
        if (!e.kept || e.kept.width !== W) { e.kept = document.createElement('canvas'); e.kept.width = W; e.kept.height = H; }
        const c = e.kept.getContext('2d'); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, W, H); c.setTransform(k, 0, 0, k, (KEPT.x - at.x) * k, (KEPT.y - at.y) * k); if (!paintFigure(c, e)) return false; e.keptAt = w.dayT;
        if (e.hidden = e.stays) { c.globalCompositeOperation = 'source-atop'; hide(c, e); c.globalCompositeOperation = 'source-over'; }   // what stands before them is laid over them here, once for as long as this is kept and they stay
      }
      g.drawImage(e.kept, at.x - KEPT.x, at.y - KEPT.y, W / k, H / k); return true;
    }
    return paintFigure(g, e);
  }
  function paintFigure(g, e) {
    const k = e.fig.c.height / HERO_H, q = e.kind === 'animal' && e.fig.c.look.shadow, c = Math.abs(Math.cos(e.heading)) * HERO_H, n = Math.abs(Math.sin(e.heading)) * HERO_H;
    const lit = w.room && w.room.pics.r, at = drawnAt(e); if (e.off) { /* no ground under him */ } else if (e.fig.c.light && lit) lit.cast(g, at.x, at.y, HERO_H * k, e.fig.c.light, e.fig.c); else if (q) drawShadow(g, e.x, e.y - 3, q[0] * n + q[1] * c, (q[0] * c + q[1] * n) * 0.5, 0.9); else drawShadow(g, e.x, e.y - 3, 18 * k, 6 * k, 0.9);
    return e.fig.c.draw(g, at.x, at.y);
  }
  // Give the GPU its buffers back; the sculpted meshes stay in memory and upload again on the next draw.
  function dropCast() {
    for (const e of cast) { const o = e.fig.c.gl; if (o) for (const m of [o.mesh, ...Object.values(o.tools)]) { m.geometry.dispose(); m.skeleton.dispose(); } e.fig = null; e.kept = undefined; }
    cast = [];
  }

  function drawNPC(g, e) {
    if (!e.fig && !e.key) return;   // a room's people have no sprite: nothing of them shows until the figure is built
    if (!drawFigure(g, e) && e.key) drawSprite(g, e, e.x, e.y, e.h + (e.walking ? Math.abs(Math.sin(e.anim * 9)) * 3 : Math.sin(w.dayT * 2 + e.x) * 0.8), Math.cos(e.heading) < -0.05);
    // bubbles: quest available (!) / ready to turn in (✓) / something to tell (♪) / passing thought
    const glyph = business(w, e.def) || (hasNews(w, e.def) && !talksTo(e) ? '♪' : e.mood > 0 ? '…' : null);
    if (glyph && !saying(e)) { const at = drawnAt(e); bubble(g, at.x, at.y - e.h - 16, glyph, HUE[glyph] || '#e8e2c8'); }
  }

  const HUE = { '!': '#ffd24a', '✓': '#9fd36a', '♪': '#ffb3c6' };
  const bubble = (g, x, y, glyph, col) => atSize(g, x, y, () => {
    y += Math.sin(w.dayT * 3) * 2; g.fillStyle = 'rgba(20,24,30,0.8)'; g.beginPath(); g.roundRect(x - 10, y - 10, 20, 20, 7); g.fill();
    g.fillStyle = col; g.font = 'bold 13px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(glyph, x, y + 1); g.textBaseline = 'alphabetic';
  });
  // A line somebody says, over their head and whole on the screen.
  function drawSaid(g, h) {
    const at = drawnAt(h.n), k = far(), font = '14px sans-serif', half = CONFIG.W / 2 / cam.z; g.save(); g.font = font;
    if (!h.lines) { let wide = 224; const n = wrapText(g, h.text, wide).length; while (wrapText(g, h.text, wide - 12).length === n) wide -= 12; h.lines = wrapText(g, h.text, wide); h.wide = Math.max(...h.lines.map(l => g.measureText(l).width)) + 24; }
    const wd = h.wide * k, x = clamp(at.x, cam.x - half + wd / 2 + 8, cam.x + half - wd / 2 - 8); g.globalAlpha = clamp(Math.min((h.t - h.till + HAIL.lasts) * 5, (h.till - h.t) * 3), 0, 1);
    atSize(g, x, at.y - h.n.h - 10, () => {
      const y = at.y - h.n.h - 10, high = h.lines.length * 19 + 16, tail = clamp((at.x - x) / k, 20 - h.wide / 2, h.wide / 2 - 20); g.fillStyle = 'rgba(250,244,228,0.96)'; g.beginPath(); g.roundRect(x - h.wide / 2, y - high - 8, h.wide, high, 12); g.fill();
      g.beginPath(); g.moveTo(x + tail - 8, y - 9); g.lineTo(x + tail + 8, y - 9); g.lineTo(x + tail, y); g.fill(); g.fillStyle = '#2b2430'; g.textAlign = 'center'; h.lines.forEach((l, i) => g.fillText(l, x, y - high + 13 + i * 19));
    }); g.restore();
  }
  function drawAnimal(g, e) {
    const A = ANIMALS[w.key];
    if (!drawFigure(g, e)) { drawShadow(g, e.x, e.y - 3, 22, 8, 0.9); g.fillStyle = '#fff'; g.font = '40px sans-serif'; g.textAlign = 'center'; g.fillText(A.em, e.x, e.y - 4); }   // no WebGL: there is no sprite for them
  }
  function drawWants(g, e) {   // over whatever stands before them
    const A = ANIMALS[w.key], at = drawnAt(e); if (e.a.ready) bubble(g, at.x, at.y - A.top, A.gives[1], '#ffd24a'); else if (e.a.fed !== w.sv.day) bubble(g, at.x, at.y - A.top, SEEDS[feedOf(w.key)[0]].em, '#e8e2c8');   // wants
  }
  function paintEntity(g, e, now) {
    if (e.kind === 'crop') {
      const sp = SEEDS[e.c.sp] || SEEDS.carrot, st = e.c.prog >= sp.days ? 3 : e.c.prog >= sp.days / 2 ? 2 : 1;
      const im = art(sp.key + st); const h = st === 1 ? 18 : st === 2 ? 26 : 34;
      g.save(); g.translate(e.x, e.y); g.rotate(Math.sin(now * 1.6 + e.x * 0.05) * 0.03); g.translate(-e.x, -e.y);
      if (im) g.drawImage(im, e.x - h * im.naturalWidth / im.naturalHeight / 2, e.y - h, h * im.naturalWidth / im.naturalHeight, h);
      else { g.fillStyle = st === 3 ? '#ffb347' : '#5fb04a'; g.beginPath(); g.arc(e.x, e.y - h / 2, h / 2, 0, Math.PI * 2); g.fill(); }
      g.restore();
      if (!w.behind.has(e.i)) bedMarks(g, e.i); const lies = coverOf(w, e.i); if (lies && w.rig) w.rig.front(g, lies, e.x, (((e.i / MW) | 0) + 1) * T, e.i);
      return;
    }
    if (e.kind === 'piece') { drawPiece(g, e, now); return; }
    if (e.kind === 'player') { drawPlayer(g, w.player); return; }
    let wob = 0; if (hitFx[e.id] > 0) wob = Math.sin(hitFx[e.id] * 40) * 3;
    if (e.kind === 'ship') { drawShip(g, e); return; }
    if (e.kind === 'npc') { drawNPC(g, e); return; }
    if (e.kind === 'animal') { drawAnimal(g, e); return; }
    if (e.pic) { drawModel(g, e); return; }
    if (e.plain) { drawPlainVault(g); return; }
    if (e.thing) { e.thing.draw(g, w.room.x, w.room.y, now); return; }
    if (e.kind === 'ring' || e.kind === 'thing' || e.kind === 'fruit' || (w.fill && e.kind === 'door')) return;   // drawn with the hall or the room
    if (e.kind === 'fencev') { drawFenceV(g, e); return; }
    if (e.flat) { const im = art(e.key); if (im) g.drawImage(im, e.x - T / 2, e.y, T, T); return; }   // lies on the floor
    // wind: trees, bushes and reeds sway about their base
    const k = e.key || '', sways = k.indexOf('tree') >= 0 || k.indexOf('bush') >= 0 || k.indexOf('reed') >= 0 || k.indexOf('sunflower') >= 0;
    const sw = sways ? Math.sin(now * 1.1 + e.x * 0.012 + e.y * 0.017) * 0.014 * (w.sv.weather === 'rain' ? 1.8 : 1) : 0;
    const punch = hitFx[e.id] > 0 ? 1 + hitFx[e.id] * 0.25 : 1;
    g.save(); if (wob || sw || punch !== 1) { g.translate(e.x, e.y); g.rotate(wob * 0.02 + sw); g.scale(punch, 2 - punch); g.translate(-e.x, -e.y); }
    drawSprite(g, e, e.x, e.y, e.h, e.flip, e.w);
    g.restore();
  }

  const MOVERS = { npc: 1, animal: 1, player: 1 };
  function draw(g, s) {
    if (!w) return;
    const W = CONFIG.W, H = CONFIG.H, F = full(), flood = col => { g.fillStyle = col; g.fillRect(F.x, F.y, F.w, F.h); }, sv = w.sv, p = w.player, z = cam.z, dim_ = () => { if (w.light) { g.save(); g.globalAlpha = w.fade; flood('#eef6ff'); g.globalAlpha = w.fade * 0.35; flood(w.light); g.restore(); return; } flood('rgba(0,0,0,' + w.fade + ')'); if (w.fade > 0.4) { g.fillStyle = '#e8e2c8'; g.font = 'bold 18px sans-serif'; g.textAlign = 'center'; g.fillText(w.fadeMsg, W / 2, H / 2); } };
    if (w.fade >= 1) { ui = { rects: [] }; dim_(); return; }           // nothing shows through
    ensureChunks(w);
    g.save();
    flood((w.room && w.room.pics.r && w.room.pics.r.fog) || w.fill || groundCol(w.def, w.interior ? G.WALL : G.GRASS));
    // pixel-snap the camera so chunk edges never land on a half pixel (bilinear seams)
    const shk = cam.shake > 0 ? cam.shake : 0, sx_ = shk ? (Math.random() - 0.5) * shk * 2 : 0, sy_ = shk ? (Math.random() - 0.5) * shk * 2 : 0;
    w.view = [Math.round(W / 2 - cam.x * z + sx_), Math.round(H / 2 - cam.y * z + sy_)]; g.translate(...w.view); g.scale(z, z);
    const [vx0, vy0, vx1, vy1] = inSight();
    // pass 1: ground chunks
    if (!w.fill) for (const c of chunks) {
      const x = c.tx0 * T, y = c.ty0 * T;
      if (x > vx1 || y > vy1 || x + CS * T < vx0 || y + CS * T < vy0) continue;
      chunkCanvas(c); c.used = w.dayT;
      if (c.dirty && w.dayT >= c.retryAt) bakeChunk(w, c);
      g.drawImage(c.cv, x - 1, y - 1);   // 1:1 blit; the baked bleed covers the seam
    }
    if (((chunks.frame = (chunks.frame | 0) + 1) & 63) === 0) trimChunks(w.dayT);
    const room = w.room, hall = hallOf(w), lit = room && room.pics.r, dusk = nightAlpha(sv.time) / 0.62; 
    if (lit && lit.tend) lit.sync(); if (lit && lit.tend && (p.swing || p.work || w.dlg || w.build || !(w.dayT - lit.tended < 0.2 && w.dayT >= lit.tended))) { lit.tended = w.dayT;   // looked over five times a second, and with every picture while anybody works
      lit.tend(fieldOf(w).tilled.map(i => [i % MW - room.x / T, ((i / MW) | 0) - room.y / T, bedLook(i)]).filter(q => q[2])); }
    if (lit) lit.draw(g, room.x, room.y, dusk, w.dayT, [p, ...w.npcs]); else if (room) drawPlainRoom(g);
    if (lit && lit.shake) for (const id in hitFx) { const e = w.byId[id]; if (e && e.kind === 'fruit' && e.box && hitFx[id] > 0) lit.shake(g, room.x, room.y, e.box, Math.sin(hitFx[id] * 42) * hitFx[id] * 9); }
    // wet soil + water shimmer + farm plot outline
    const tx0 = Math.max(0, Math.floor(vx0 / T)), ty0 = Math.max(0, Math.floor(vy0 / T)), tx1 = Math.min(MW - 1, Math.ceil(vx1 / T)), ty1 = Math.min(MH - 1, Math.ceil(vy1 / T));
    const now = w.dayT, R = w.interior || w.top ? null : ruleOf(w); w.messy = 0;
    if (!w.interior && !hall) for (const k in sv.lanterns) { const x = (k % MW + 0.5) * T, y = (((k / MW) | 0) + 1) * T; if (w.rig) w.rig.pool(g, x, y); else { g.fillStyle = 'rgba(255,196,110,0.22)'; g.beginPath(); g.arc(x, y - T / 2, 2.5 * T, 0, 7); g.fill(); } }
    if (!hall) for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
      const i = idx(tx, ty), gt = w.ground[i];
      if (gt === G.WATER) {
        const ph = (now * 0.6 + tx * 0.7 + ty * 1.3) % 1;
        g.fillStyle = 'rgba(255,255,255,' + (0.10 + 0.10 * Math.sin(ph * Math.PI * 2)) + ')';
        g.fillRect(tx * T + 6 + ph * 20, ty * T + 12 + ((tx * 7) % 20), 14, 2);
      } else if (gt === G.SOIL && sv.crops[i]) {   // ripe glows gold, watered is dark, dry is pale
        const ripe = takes(w, i, 'harvest'), lies = coverOf(w, i), lay = () => { if (w.rig) w.rig.bed(g, lies, (tx + 0.5) * T, (ty + 1) * T, i); else plainCover(g, R.grime || 'crack', sv.crops[i].over, tx * T, ty * T); }; if (sv.crops[i].over > 0 && !ripe) w.messy++;
        if (lies && R.grime !== 'vine') lay();   // ash and cracks lie under the tint, vines over it
        g.fillStyle = ripe ? 'rgba(255,200,60,0.3)' : sv.crops[i].wet ? 'rgba(22,16,30,0.5)' : 'rgba(255,228,178,0.24)'; g.beginPath(); g.roundRect(tx * T + 3, ty * T + 3, T - 6, T - 6, 8); g.fill();
        if (ripe) { g.strokeStyle = 'rgba(255,214,90,0.85)'; g.lineWidth = 2; g.stroke(); }
        if (lies && R.grime === 'vine') lay();
      }
    }
    if (w.life) w.life.below(g);   // under every label, ring and mark
    if (lit && lit.tend && !w.interior && !w.build) drawMarks(g);
    drawPlay(g, 'below', now);
    const prices = []; if (!w.interior) for (const pl of w.plots) {
      const st = sv.plots[pl.id] | 0; if (pl.kind !== 'homestead' || st >= 2) continue;
      const label = st === 0 ? pl.name + ' · deed ' + pl.price + '◈' : pl.name + ' · repair ' + needText(pl.repair);
      const [x0, y0, x1, y1] = pl.r, X = x0 * T, Y = y0 * T, Wd = (x1 - x0 + 1) * T, Hd = (y1 - y0 + 1) * T;
      if (hall) {   // stakes on a turned floor: the edge of the ground, its price at the near corner
        if (Math.hypot(X + Wd / 2 - p.x, Y + Hd / 2 - p.y) > 22 * T) continue; const c = [[X, Y], [X + Wd, Y], [X + Wd, Y + Hd], [X, Y + Hd]].map(([x, y]) => drawnAt({ x, y }));
        g.save(); g.setLineDash([10, 8]); g.strokeStyle = 'rgba(255,230,150,0.55)'; g.lineWidth = 2; g.beginPath(); for (const q of c) g.lineTo(q.x, q.y); g.closePath(); g.stroke(); g.restore(); const foot = (CONFIG.H - 92 - w.view[1]) / z; if (c[0].y < foot - 60) prices.push([label, c[3].x, c[2].x, Math.min(c[2].y - 14, foot)]); continue;   // over the tools while the corner lies under them
      }
      if (X > vx1 || Y > vy1 || X + Wd < vx0 || Y + Hd < vy0) continue;
      g.save(); g.setLineDash([10, 8]); g.strokeStyle = 'rgba(255,230,150,0.55)'; g.lineWidth = 2; g.strokeRect(X + 2, Y + 2, Wd - 4, Hd - 4); g.setLineDash([]);
      g.restore(); prices.push([label, X, X + Wd / 2, Y + Hd - 8]);
    }
    if (p.queue) for (const [i, type] of new Map(p.queue.flatMap(a => swingBeds(s, a).map(i => [i, a.type])))) { g.strokeStyle = MARK[type]; g.lineWidth = 3; g.beginPath(); if (hall) tilePath(g, i, 5); else g.roundRect(i % MW * T + 4, ((i / MW) | 0) * T + 4, T - 8, T - 8, 8); g.stroke(); }
    if (tapMark && tapMark.t > 0) { g.strokeStyle = tapMark.col; g.globalAlpha = Math.min(1, tapMark.t * 2); g.lineWidth = 2; const at = drawnAt(tapMark), n = 10 + (0.8 - tapMark.t) * 14; g.beginPath(); g.ellipse(at.x, at.y, n, hall ? n / 2 : n, 0, 0, Math.PI * 2); g.stroke(); g.globalAlpha = 1; }
    const near0 = w.near, doorstep = !!near0 && near0.exit && !!room;
    if (near0 && hall) markTurned(g, hall, near0, 0.35 + 0.2 * Math.sin(now * 5)); else if (near0 && !doorstep) { const b = spriteBox(near0); g.strokeStyle = 'rgba(255,255,255,' + (0.35 + 0.2 * Math.sin(now * 5)) + ')'; g.lineWidth = 2; g.beginPath(); g.ellipse(near0.x, frontOf(near0) - 2, Math.max(16, b.w * 0.42), Math.max(6, b.w * 0.14), 0, 0, Math.PI * 2); g.stroke(); }
    // pass 2: Y-sorted entities + crops
    // statics were sorted once at build; only the movers + crops are sorted per frame, then merged
    if (!w.staticSorted) { w.staticSorted = w.E.filter(e => !MOVERS[e.kind]).sort((a, b) => a.y - b.y); }
    const dyn = [];
    for (const e of w.E) if (MOVERS[e.kind] && !e.in) { const { x, y } = drawnAt(e); if (y < vy0 - 160 || y > vy1 + 40 || x < vx0 - 120 || x > vx1 + 120) continue; dyn.push(e); }
    if (!w.interior && !hall) {
      for (const k in sv.crops) { const i = +k, tx = i % MW, ty = (i / MW) | 0; const cy = (ty + 0.92) * T; if (cy < vy0 || cy > vy1 + 40) continue; dyn.push({ kind: 'crop', i, x: (tx + 0.5) * T, y: cy, c: sv.crops[k] }); }
      for (const piece in PIECES) for (const k in sv[PIECES[piece].at]) {   // edge: the front edge it is drawn from. A dome is three pictures with the beds between them
        const x = (k % MW + 0.5) * T, edge = (((k / MW) | 0) + 1 + (piece === 'dome' ? 1 : 0)) * T, e = { kind: 'piece', piece, i: +k, x, edge }, glow = w.rig && { x: -80, y: -170, w: 160, h: 175 };
        if (x < vx0 - 120 || x > vx1 + 120 || edge < vy0 - 40 || edge > vy1 + 180) continue;
        if (piece === 'dome') { for (const layer of ['back', 'mid', 'front']) dyn.push(Object.assign({ layer, y: edge + { back: -3, mid: -1.5, front: 0 }[layer] * T }, e, layer === 'front' ? { glow } : null)); } else dyn.push(Object.assign({ y: edge - 0.2 * T }, e, piece === 'lantern' ? { glow } : null));
      }
    }
    if (w.vault) dyn.push(...vaultPieces()); if (lit) for (const q of lit.things) dyn.push({ kind: 'part', thing: q, y: room.y + q.y });
    dyn.sort(hall ? (a, b) => hall.plan.view.depth(a.x, a.y) - hall.plan.view.depth(b.x, b.y) : (a, b) => a.y - b.y);
    if (lit && lit.shine) for (const e of dyn) if (e.fig) e.fig.c.light = lit.shine(e.x - room.x, e.y - room.y, now, dusk);
    const rests = lit && (room.plan.gaze || room.plan.hall && far() > 1); woken = 0; for (const e of dyn) if (e.kind === 'npc' || e.kind === 'animal') { if (rests) rest(e, now); else e.still = e.asleep = false; }   // in a station's hall only from farther off, where more of them are in view
    if (rigged()) CharRig.render(dyn.map(e => e.asleep ? null : e.kind === 'player' ? CharRig.ready(CharRig.LOOKS.hero) && poseHero(p) : e.kind === 'npc' && CharRig.ready(e.look) && poseNPC(e) || e.kind === 'animal' && poseAnimal(e)), g.getTransform().a);
    const list = []; let di = 0;
    if (!hall) for (const e of w.staticSorted) {   // a turned hall has its things in the picture
      const over = e.kind === 'landmark' ? 200 : 0;   // these reach far past their tiles
      if (isGone(w, e) || e.y < vy0 - 160 || e.y > vy1 + 40 + over || e.x < vx0 - 120 - over || e.x > vx1 + 120 + over) continue;
      while (di < dyn.length && dyn[di].y <= e.y) list.push(dyn[di++]);
      list.push(e);
    }
    while (di < dyn.length) list.push(dyn[di++]);
    w.behind = new Set();   // beds whose mark is already drawn, behind the hero
    for (const e of list) {
      if (e.kind === 'player') for (const c of list) if (c.kind === 'crop' && c.y > e.y && Math.abs(c.x - e.x) < 44 && Math.abs(c.y - 0.92 * T + 10 - e.y + HERO_H / 2) < HERO_H / 2 + 8) { bedMarks(g, c.i); w.behind.add(c.i); }
      paintEntity(g, e, now); if (hall && lit && !e.pic && !e.off && !(e.still && e.kept && e.hidden)) hide(g, e, e === p); if (e.kind === 'animal' && !w.host) drawWants(g, e);
    }
    if (lit) lit.drawNight(g, room.x, room.y, dusk, now); if (lit && lit.tend) { const F = fieldOf(w).crops; for (const k in F) {   // only what is on the screen is looked at any closer
      const c = F[k]; if (R && c.over > 0 && !ripe(c)) w.messy++; const at = drawnAt({ x: (k % MW + 0.5) * T, y: (((k / MW) | 0) + 0.5) * T }); if (!(at.x > vx0 - 20 && at.x < vx1 + 20 && at.y > vy0 && at.y < vy1 + 40)) continue;
      const state = ripe(c) ? 'ripe' : waits(w, +k) ? 'waits' : dim(w, +k) ? 'dim' : 'dry'; if (takes(w, +k, TOOLS[tool]) || state !== 'ripe' && state !== 'dry') bedBadge(g, at.x, at.y - 34, state);
    } if (tool === 'can') for (const e of w.E) if (e.kind === 'fruit' && thirsts(e.t)) { const at = drawnAt(e); if (at.x > vx0 - 20 && at.x < vx1 + 20 && at.y > vy0 && at.y < vy1 + 90) bedBadge(g, at.x, at.y - 52, 'dry'); } }   // what the tool in hand can do
    if (w.build && lit) drawPlan(g);
    if (!w.interior && !w.host && isHere(w, w.byId.ship) && !w.scar && friendAt(w, 6)) { const n = now / 1.7 | 0, k = Math.sin(Math.min(1, now % 1.7 / 0.6) * Math.PI) * 13, b = w.byId.ship.box, at = drawnAt(b ? { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 } : w.byId.ship), x = at.x + [-52, 46, 6, -20][n % 4], y = at.y - [26, 54, 46, 34][n % 4]; if (k > 0.5) { g.fillStyle = '#fff8dc'; g.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, r = i % 2 ? k * 0.22 : k; g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } g.fill(); } }   // polished by the dock hand
    for (const n of w.npcs) { const b = n.in && w.byId[n.in], q = b && isHere(w, b) && (business(w, n.def) || (hasNews(w, n.def) ? '♪' : null)); if (q) { const at = hall ? overIt(hall, b) : { x: b.x, y: b.y - 92 }; bubble(g, at.x, at.y, q, HUE[q]); } }   // whoever is in has something for you
    if (w.life) w.life.above(g);
    // pickup text
    for (const f of floats) { g.globalAlpha = Math.min(1, f.life * 1.5); g.font = 'bold ' + 13 * far() + 'px sans-serif'; g.textAlign = 'center'; g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,0.55)'; g.strokeText(f.text, f.x, f.y); g.fillStyle = f.col; g.fillText(f.text, f.x, f.y); }
    g.globalAlpha = 1;
    // particles
    for (const q of parts) { if (q.smoke) { g.globalAlpha = Math.min(0.5, q.life * 0.25); g.fillStyle = q.col; g.beginPath(); g.arc(q.x, q.y, 4 + (2.4 - q.life) * 4, 0, Math.PI * 2); g.fill(); continue; } g.globalAlpha = Math.max(0, q.life * 2); g.fillStyle = q.col; g.fillRect(q.x - 2, q.y - 2, 4, 4); }
    g.globalAlpha = 1;
    // plot prices: over whatever grows there, and beside the minimap, not under it
    g.font = 'bold ' + 13 * far() + 'px sans-serif'; g.textAlign = 'center'; g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,0.5)'; g.fillStyle = 'rgba(255,230,150,0.95)';
    for (const [label, X, mid, y] of prices) { const half = g.measureText(label).width / 2 + 6, x = y - 14 < (MM.y + MM.s - w.view[1]) / z ? Math.min(mid, Math.max(X + half, (MM.x() - w.view[0]) / z - half)) : mid; g.strokeText(label, x, y); g.fillText(label, x, y); }
    // nameplate for the nearest interactable
    const ne = w.near && saying(w.near) ? null : w.near; if (hall && !w.host && !w.dlg && indoors(w)) for (const e of w.E) if (e.way) drawWayOut(g, e);
    if (w.host) drawSigns(g);
    else if (ne && hall) { const at = overIt(hall, ne), label = plateText(w, ne); atSize(g, at.x, at.y, () => { g.font = 'bold 11px sans-serif'; const tw = g.measureText(label).width + 16; g.fillStyle = 'rgba(20,24,30,0.78)'; g.beginPath(); g.roundRect(at.x - tw / 2, at.y - 20, tw, 18, 9); g.fill(); g.fillStyle = '#fff'; g.textAlign = 'center'; g.fillText(label, at.x, at.y - 7); }); }
    else if (ne) {
      const b = spriteBox(ne); const label = plateText(w, ne);
      g.font = 'bold 11px sans-serif'; const tw = g.measureText(label).width + 16;
      const top = doorstep ? ne.y - 22 : b.y0 - 22; g.fillStyle = 'rgba(20,24,30,0.78)'; g.beginPath(); g.roundRect(ne.x - tw / 2, top, tw, 18, 9); g.fill();
      g.fillStyle = '#fff'; g.textAlign = 'center'; g.fillText(label, ne.x, top + 13);
    }
    g.restore();
    // time-of-day colour: dawn rose → clear day → golden hour → violet dusk → deep night
    const tint = dayTint(sv.time, w.def.tint);
    const WX = w.interior ? null : { rain: 'rgba(70,90,120,0.16)', ash: 'rgba(90,60,40,0.2)', sand: 'rgba(220,180,110,0.22)', motes: 'rgba(60,20,90,0.18)' }[sv.weather];
    if (WX) flood(WX);
    const na = w.vault ? 0.62 : w.interior ? 0 : nightAlpha(sv.time), lanterns = na > 0.01 && w.rig && w.rig.light ? list.filter(e => e.piece === 'lantern') : [];
    if (tint[3] > 0.005 && !(inCave(w) && !w.vault)) { const col = 'rgba(' + tint[0] + ',' + tint[1] + ',' + tint[2] + ',' + tint[3] + ')'; if (lanterns.length) drawTint(g, col, lanterns, na / 0.62); else if (na > 0.01 && lit && lit.pools) thinTint(g, col, lit, na / 0.62); else flood(col); }
    if (sv.weather !== 'clear' && !w.interior) drawWeather(g, F, sv.weather);
    if (w.interior && (inCave(w) ? !w.vault : !w.fill)) drawDarkness(g, F, z);
    // vignette
    if (!w._vig || w._vig.w !== F.w || w._vig.h !== F.h || w._vig.x !== F.x) { const cx = F.x + F.w / 2, cy = F.y + F.h / 2, vg = g.createRadialGradient(cx, cy, Math.min(F.w, F.h) * 0.45, cx, cy, Math.max(F.w, F.h) * 0.78); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.28)'); w._vig = { ...F, vg }; }
    flood(w._vig.vg);
    const bright = w.vault ? 1 : w.interior ? 0 : lampsAt(sv.time); if (bright > 0.01 && hall && lit) { g.save(); g.translate(...w.view); g.scale(z, z); lit.drawLamps(g, room.x, room.y, bright, now, { x: vx0 - room.x, y: vy0 - room.y, w: vx1 - vx0, h: vy1 - vy0 }); g.restore(); } else if (na > 0.01) drawLamps(g, list, now, na);
    g.save(); g.translate(...w.view); g.scale(z, z); if (w.life) w.life.glow(g); drawPlay(g, 'above', now); g.restore(); if (w.play) LandMarks.lens(g, w.play, F);
    if (na > 0.2) {
      g.save(); g.globalCompositeOperation = 'lighter'; g.translate(W / 2, H / 2); g.scale(z, z); g.translate(-cam.x, -cam.y);
      if (!_glow) { _glow = document.createElement('canvas'); _glow.width = _glow.height = 64; const c = _glow.getContext('2d'), gr = c.createRadialGradient(32, 32, 2, 32, 32, 32); gr.addColorStop(0, 'rgba(255,190,90,0.55)'); gr.addColorStop(1, 'rgba(255,190,90,0)'); c.fillStyle = gr; c.fillRect(0, 0, 64, 64); }
      g.globalAlpha = na;
      const post = 'way_' + w.def.set + '_lamp'; for (const e of w.E) if ((e.kind === 'bldg' || e.kind === 'sign' || e.key === post) && !e.pic && !hall && e.x > vx0 - 200 && e.x < vx1 + 200 && e.y > vy0 - 200 && e.y < vy1 + 200) {
        const r = e.kind === 'bldg' ? 90 : e.kind === 'sign' ? 50 : 76; g.drawImage(_glow, e.x - r, e.y - 30 - r, r * 2, r * 2);
      }
      const lamp = !w.interior && ANIMALS[w.key].lamp; if (lamp) for (const n of w.animals || []) { const at = drawnAt(n); g.drawImage(_glow, at.x + Math.cos(n.heading) * 22 - lamp, at.y - 48 - lamp, lamp * 2, lamp * 2); }
      for (const n of w.npcs) { const q = isLate(w, n) && !n.in && n.fig && n.fig.c.toolTip(), at = q && drawnAt(n); if (q) g.drawImage(_glow, at.x + q.x - 95, at.y + q.y - 85, 190, 190); }   // his lantern
      g.globalAlpha = 1;
      g.restore();
    }
    if (w.hail && w.hail.text) { g.save(); g.translate(...w.view); g.scale(z, z); drawSaid(g, w.hail); g.restore(); }   // over rain and night: it is there to be read
    drawHUD(g, s);
    if (w.fade > 0.001) dim_();
  }
  const bedLook = i => { const F = fieldOf(w), c = F.crops[i], k = treeOn(F, i); return w.ground[i] !== G.SOIL ? null : { wet: !!c && !!c.wet || k !== undefined && !!F.trees[k].wet, cover: c && c.over > 0 && !ripe(c) && ruleOf(w).grime === 'vine' ? 'vine' + c.over : coverOf(w, i), crop: c ? c.sp + (ripe(c) ? 2 : c.prog >= SEEDS[c.sp].days / 2 ? 1 : 0) : null }; };
  function tilePath(g, i, m) { const x = i % MW * T, y = ((i / MW) | 0) * T; [[m, m], [T - m, m], [T - m, T - m], [m, T - m]].forEach(([a, b], k) => { const p = drawnAt({ x: x + a, y: y + b }); if (k) g.lineTo(p.x, p.y); else g.moveTo(p.x, p.y); }); g.closePath(); }   // a tile of a turned floor
  // What lies on bed i under its world's rule: a name from FarmRig.BEDS, or null.
  function coverOf(world, i) {
    const R = ruleOf(world), sv = world.sv, c = fieldOf(world).crops[i]; if (!R || !c || ripe(c)) return null;
    return R.grime === 'ash' ? (c.over ? 'ash' + c.over : c.over === 0 ? 'brushed' : null) : R.grime === 'vine' ? (c.over ? 'vine' + c.over + (i % 2 ? 'w' : 'e') : null) : R.noon && sv.time >= R.noon && !c.wet ? 'crack' : null;
  }
  function bedMarks(g, i) {
    const c = w.sv.crops[i], x = (i % MW + 0.5) * T, y = ((i / MW) | 0) * T + 10;
    bedBadge(g, x + 15, y, ripe(c) ? 'ripe' : waits(w, i) ? 'waits' : c.wet ? 'wet' : c.sip ? 'half' : 'dry'); if (dim(w, i)) bedBadge(g, x - 14, y, 'dim');
  }
  function drawPiece(g, e, now) {
    const t = w.sv.time, R = ruleOf(w), x = e.x, y = e.edge;
    if (PIECES[e.piece].waters) { const on = t < DAY_START + 1 || !!(R && R.noon && t >= R.noon && t < R.noon + 1); if (w.rig) w.rig.sprinkler(g, x, y, now, on); }
    else if (w.rig) w.rig[e.piece](g, ...(e.layer ? [e.layer] : []), x, y);
    if (!w.rig) {   // no WebGL: plain shapes
      g.lineWidth = 4; g.strokeStyle = e.piece === 'dome' ? 'rgba(225,245,250,0.8)' : '#8a5a34'; g.beginPath();
      if (e.piece !== 'dome') { g.moveTo(x, y - 8); g.lineTo(x, y - 40); g.stroke(); g.fillStyle = e.piece === 'lantern' ? '#ffd27a' : '#6fb7ff'; g.beginPath(); g.arc(x, y - 42, 8, 0, 7); g.fill(); }
      else if (e.layer === 'front') { g.roundRect(x - 1.5 * T + 2, y - 3 * T + 2, 3 * T - 4, 3 * T - 4, 40); g.fillStyle = 'rgba(190,232,240,0.15)'; g.fill(); g.stroke(); }
    }
    if (e.layer === 'front') for (const j of [e.i, ...around(e.i, MW)]) if (w.sv.crops[j] && !w.behind.has(j)) bedMarks(g, j);   // the frame must not hide a mark
  }
  function plainCover(g, what, deep, x, y) {   // no WebGL
    g.lineWidth = 3; g.strokeStyle = what === 'vine' ? '#2f8a5c' : 'rgba(90,50,24,0.7)';
    if (what === 'ash') { g.fillStyle = 'rgba(165,158,158,' + 0.28 * deep + ')'; g.beginPath(); g.roundRect(x + 3, y + 3, T - 6, T - 6, 8); g.fill(); return; }
    g.beginPath(); for (let k = 0; k < (deep || 3); k++) { g.moveTo(x + 2, y + 12 + k * 12); g.lineTo(x + 18, y + 6 + k * 13); g.lineTo(x + 30, y + 14 + k * 11); g.lineTo(x + T - 4, y + 9 + k * 13); } g.stroke();
  }
  // Told apart by shape as well as colour: gold tick, full drop, half drop (its first drink of two), empty drop, two bars (the crop waits), moon (half speed).
  const bedBadge = (g, x, y, state) => atSize(g, x, y, () => {
    g.lineWidth = 2; g.lineJoin = 'round'; g.beginPath();
    if (state === 'ripe') { g.arc(x, y, 8, 0, Math.PI * 2); g.fillStyle = '#ffd24a'; g.fill(); g.strokeStyle = '#3a2408'; g.beginPath(); g.moveTo(x - 4, y); g.lineTo(x - 1, y + 3.5); g.lineTo(x + 4, y - 3.5); g.stroke(); return; }
    if (state === 'waits' || state === 'dim') {
      g.arc(x, y, 8, 0, Math.PI * 2); g.fillStyle = 'rgba(24,20,34,0.82)'; g.fill(); g.strokeStyle = state === 'dim' ? '#b9b4e6' : '#ffb45e'; g.lineWidth = 1.5; g.stroke(); g.fillStyle = g.strokeStyle;
      if (state === 'waits') { g.fillRect(x - 3.6, y - 3.8, 2.6, 7.6); g.fillRect(x + 1, y - 3.8, 2.6, 7.6); } else { g.beginPath(); g.arc(x - 0.5, y, 4.6, 0.9, 5.4); g.quadraticCurveTo(x - 1.5, y, x + 2.4, y + 3.6); g.fill(); } return;
    }
    g.moveTo(x, y - 8); g.quadraticCurveTo(x + 6, y - 1, x + 5, y + 2.5); g.arc(x, y + 2.5, 5, 0, Math.PI); g.quadraticCurveTo(x - 6, y - 1, x, y - 8); g.closePath();
    g.fillStyle = state === 'wet' ? '#58b4ff' : 'rgba(30,18,8,0.55)'; g.fill(); g.strokeStyle = state === 'dry' ? '#ffe9c4' : '#dff1ff'; g.lineWidth = 1.5; g.stroke(); if (state === 'half') { g.fillStyle = '#58b4ff'; g.beginPath(); g.arc(x, y + 2.5, 4.4, 0, Math.PI); g.fill(); }
  });
  // The spot over someone or something on a turned floor, for what is written there.
  const overIt = (q, e) => { const b = boxOf(q, e); if (!b || !b.high) { const at = drawnAt(e, q); return { x: at.x, y: at.y - (e.h || 60) - 8 }; } const at = q.plan.view.to((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (b.lift || 0) + b.high + 0.1); return { x: at.x + q.x, y: at.y + q.y - 6 }; };
  // What the hero could use: a ring round a person, the edge of the floor it takes round a thing.
  function markTurned(g, q, e, a) {
    g.strokeStyle = 'rgba(255,240,205,' + a + ')'; g.lineWidth = 2; g.beginPath(); const b = boxOf(q, e); if (!b) { const p = drawnAt(e, q); g.ellipse(p.x, p.y, 20, 10, 0, 0, Math.PI * 2); g.stroke(); return; }
    const m = 5, list = [[b.x0 - m, b.y1 + m], [b.x1 + m, b.y1 + m], [b.x1 + m, b.y0 - m]]; for (const [x, y] of list) { const p = drawnAt({ x: x + q.x, y: y + q.y }, q); g.lineTo(p.x, p.y); } g.lineJoin = 'round'; g.stroke();
  }
  // Before the door of a room, on its step: the way out, with the arrow that points there.
  function drawWayOut(g, e) {
    const at = wayOut(w.room, e, 1), to = wayOut(w.room, e, 2), a = Math.atan2(to.y - at.y, to.x - at.x), s = Math.sin(w.dayT * 3) * 2;
    atSize(g, at.x, at.y, () => { g.font = 'bold 12px sans-serif'; const m = g.measureText(e.name).width + 34, k = far(), side = CONFIG.W / 2 / cam.z, room = m / 2 + 6, x = at.x + Math.min(Math.max(0, room + (cam.x - side - at.x) / k), 60) - Math.min(Math.max(0, room + (at.x - cam.x - side) / k), 60), y = at.y + 26;   // whole, at the edge of a narrow screen too
      g.fillStyle = 'rgba(16,20,28,0.78)'; g.beginPath(); g.roundRect(x - m / 2, y - 12, m, 24, 12); g.fill(); g.fillStyle = '#ffe9c4'; g.textBaseline = 'middle'; g.fillText(e.name, x + 8, y + 1); g.textBaseline = 'alphabetic';
      g.save(); g.translate(x - m / 2 + 14 + Math.cos(a) * s, y + Math.sin(a) * s); g.rotate(a); g.beginPath(); g.moveTo(6, 0); g.lineTo(-3, -5); g.lineTo(-3, 5); g.closePath(); g.fill(); g.restore(); });
  }
  // A hall has its own painted signs, so only people carry their names, close by.
  function drawSigns(g) {
    g.textAlign = 'center'; g.lineJoin = 'round';
    for (const e of w.E) if (e.counter || (e.kind === 'npc' && !e.keeper)) {
      const who = e.counter ? w.npcs.find(n => n.keeper) : e, on = e === w.near; if (!who.fig || (w.dlg ? w.dlg.npc !== e : !on && Math.hypot(e.x - w.player.x, e.y - w.player.y) > T * 2.4)) continue;   // no name before the figure it names
      const at = drawnAt(who), x = at.x, y = at.y + 17; atSize(g, x, at.y, () => { g.font = 'bold 12px sans-serif'; g.lineWidth = 3; g.strokeStyle = 'rgba(10,12,18,0.85)'; g.strokeText(e.name, x, y); g.fillStyle = on ? '#ffd98a' : '#fff'; g.fillText(e.name, x, y);
      if (e.sub) { g.font = '11px sans-serif'; g.strokeText(e.sub, x, y + 16); g.fillStyle = '#e8e2d4'; g.fillText(e.sub, x, y + 16); } });
    }
  }
  function plateText(world, e) {
    if (world.host && ['npc', 'thing', 'door'].includes(e.kind)) return e.name + ' · ' + (e.kind === 'npc' || e.counter ? 'talk' : e.does || 'open');
    if (e.kind === 'npc') { const l = friendLvl(world.sv, e.id); return e.name + (l ? ' ' + '♥'.repeat(l) : '') + ' · talk'; }
    if (e.kind === 'node') { const left = world.sv.hits && world.sv.hits[e.id]; return e.name + ' · ' + NODES[e.node].verb + (left ? ' (' + left + ')' : ''); }
    if (e.kind === 'site') { const left = world.sv.hits && world.sv.hits[e.id]; return e.name + ' · salvage' + (left ? ' (' + left + ')' : ''); }
    if (e.kind === 'door') return e.name + (e.exit ? ' · leave' : e.asks ? ' · look' : !e.sealed || world.sv.flags.vault_open ? ' · enter' : sealReady(world) ? ' · open' : ' · sealed');
    if (e.kind === 'thing') return e.name + ' · ' + e.does;
    if (e.kind === 'fruit') { const row = TREE[e.t.id], n = Math.ceil((row.days - e.t.prog) / (row.world === world.key ? 1 : ORCHARD.away)); return e.name + ' · ' + (!n ? 'pick' : thirsts(e.t) && !(ruleOf(world) || {}).moist ? 'needs water' : 'fruit in ' + n + (n === 1 ? ' night' : ' nights')); }
    if (canEnter(world, e)) return e.name + ' · enter'; if (e.met) return e.name + ' · ' + e.met.row.does.met;
    if (e.kind === 'ring') return e.name + (hasRing(world.key) ? ' · look' : ' · take');
    if (e.kind === 'gate') return e.name + ' · ' + (gateFixed(topOf(world).state, world.key) ? 'jump' : 'broken');
    if (e.kind === 'chest') return 'Chest · ' + (e.opened ? 'empty' : 'open');
    if (e.kind === 'shrine') return 'Records · read';
    if (e.kind === 'pickup') return e.name + ' · take';
    if (e.kind === 'relic') return 'Glyph Stone · ' + (world.sv.flags['relic_' + e.id] ? 'analyzed' : 'analyze');
    if (e.kind === 'well') return e.name + ' · refill can';
    if (e.kind === 'landmark') return e.name + ' · ' + (world.sv.flags[e.id] === 2 ? (pastimeOf(world, e) || { verb: 'look' }).verb : 'search');
    if (e.kind === 'animal') return e.name + ' · ' + (e.a.ready ? ANIMALS[world.key].gives[0] + ' ready' : e.a.fed === world.sv.day ? 'fed' : 'hungry');
    if (e.use === 'craft') return 'Craft Bench · craft';
    if (e.kind === 'ship') return 'Your Ship · hold and launch';
    if (e.field) return e.name + ' · ' + w.sv.tilled.length + ' of ' + mostBeds(w) + ' beds';
    if (e.deed) return e.name + (ownLand(world) ? ' · your land' : ' · read');
    if (e.built) return e.name + ' · ' + (e.built.site != null ? 'power' : BUILDINGS.THINGS[e.built.id].herd ? 'animals' : 'look');
    if (e.kind === 'sign') return e.plot ? 'Old farm · deed' : 'Signpost · read';
    return e.name + ' · ' + ({ bed: 'sleep', shop: 'trade', board: 'orders', cantina: 'enter', forge: 'tools', barn: 'animals', cottage: 'locked', stall: 'trade' }[e.use] || 'use');
  }
  // Side fence (N-S run): one end-on strip per tile, drawn tall enough to overlap
  // the tile above so the rails read as continuous. Falls back to a post sprite
  // (or a plain block) with stroked rails when the strip art is missing.
  function drawFenceV(g, e) {
    const x = e.x, y = e.y;
    drawShadow(g, x, y - 3, 9, 4, 0.85);
    const strip = art(e.key);
    if (strip) { const dw = 22, dh = dw * strip.naturalHeight / strip.naturalWidth; g.drawImage(strip, x - dw / 2, y - dh, dw, dh); return; }
    g.strokeStyle = '#8a5a34'; g.lineWidth = 4; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x, y - T - 22); g.lineTo(x, y - 22); g.moveTo(x, y - T - 10); g.lineTo(x, y - 10); g.stroke();
    const post = e.post && art(e.post);
    if (post) { const dh = 40, dw = dh * post.naturalWidth / post.naturalHeight; g.drawImage(post, x - dw / 2, y - dh + 3, dw, dh); }
    else { g.fillStyle = '#b07a48'; g.fillRect(x - 4, y - 36, 8, 38); }
  }
  function drawShip(g, e) {
    // pad decal
    g.fillStyle = 'rgba(0,0,0,0.25)'; g.beginPath(); g.ellipse(e.x, e.y - 8, e.w * 0.45, e.w * 0.16, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(255,220,120,0.5)'; g.lineWidth = 3; g.beginPath(); g.ellipse(e.x, e.y - 8, e.w * 0.55, e.w * 0.2, 0, 0, Math.PI * 2); g.stroke();
    const hk = (typeof GAME !== 'undefined' && GAME.activeShip && GAME.activeShip() && GAME.activeShip().hullKey) || 'vulture';
    // Flight sprites are nose-right top-down. Kick decode (non-starter hulls are
    // not in the boot set) and draw them HORIZONTAL on the apron — the old
    // -90° rotate stood the ship on its tail like a rocket.
    if (typeof ART !== 'undefined' && ART.ensure) ART.ensure('ship_' + hk);
    const key = art('ship_' + hk) ? 'ship_' + hk : 'ship_vulture';
    const im = art(key);
    if (im) {
      const hullScale = GAME.hullWidth(hk) / GAME.hullWidth('vulture');
      const wpx = Math.min(e.w * 2.35, e.w * hullScale * 1.55);
      const hpx = wpx * im.naturalHeight / Math.max(1, im.naturalWidth);
      const footY = e.y - 10;
      const model = key === 'ship_' + hk && FLIGHT.parked(hk, wpx, g.getTransform().a);
      if (model) model.draw(g, e.x, footY - hpx / 2); else g.drawImage(im, e.x - wpx / 2, footY - hpx, wpx, hpx);
    } else {
      g.fillStyle = '#c8ccd6'; g.beginPath(); g.roundRect(e.x - 40, e.y - 50, 80, 40, 12); g.fill();
    }
    // blinking beacon above the parked craft
    if (Math.sin(w.dayT * 6) > 0.6) {
      g.fillStyle = '#ff5050';
      g.beginPath(); g.arc(e.x, e.y - (im ? 10 + (e.w * 0.55) : 84), 3, 0, Math.PI * 2); g.fill();
    }
  }
  function drawPlayer(g, p) {
    const it = p.held, im0 = it && art(it.key), held = () => { const wd = it.h * im0.naturalWidth / im0.naturalHeight, at = drawnAt(p); g.drawImage(im0, at.x + it.x - wd / 2, at.y + it.y - it.h * 0.8, wd, it.h); };
    if (im0 && Math.sin(p.headTo) < -0.3 && rigged()) held();   // facing away: the body hides it
    const { off } = p; if (off && off.hidden) return; if (off && off.a) { const at = drawnAt(p); g.save(); g.translate(at.x, at.y); g.rotate(off.a); g.translate(-at.x, -at.y); const drawn = drawFigure(g, p); g.restore(); if (drawn) return; }
    if (drawFigure(g, p)) { if (im0 && Math.sin(p.headTo) >= -0.3) held(); return; }
    const cyc = PFRAMES[p.dir]; const key = p.walking ? cyc.walk[Math.floor(p.gait / STRIDE * cyc.walk.length) % cyc.walk.length] : cyc.idle;
    const im = art(key), h = HERO_H, wpx = im ? h * im.naturalWidth / im.naturalHeight : 40;
    drawShadow(g, p.x, p.y - 3, 18, 6, 0.9);
    g.save(); g.translate(p.x, p.y);
    if (cyc.flip) g.scale(-1, 1);
    if (!p.walking) g.scale(1 - 0.012 * Math.sin(w.dayT * 2.4), 1 + 0.018 * Math.sin(w.dayT * 2.4));   // breathing
    if (p.punch > 0) { const q = p.punch / 0.22; g.scale(1 + 0.14 * q, 1 - 0.12 * q); }               // action squash
    if (p.jolt > 0) g.rotate(Math.sin(p.jolt * 25) * 0.12);
    if (p.swing && !p.swing.hit) g.scale(1 - 0.07 * p.swing.u, 1 + 0.07 * p.swing.u);                 // wind-up
    if (im) g.drawImage(im, -wpx / 2, -h, wpx, h);
    else { g.fillStyle = '#e0563c'; g.beginPath(); g.roundRect(-14, -h + 6, 28, h - 6, 10); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(0, -h + 14, 10, 0, Math.PI * 2); g.fill(); }
    g.restore();
  }

  // HUD: every tappable rect is registered in `ui` so hitUI() shares geometry.
  function pill(g, x, y, wpx, h, text, col, align, size = 13) {
    g.fillStyle = 'rgba(16,20,28,0.72)'; g.beginPath(); g.roundRect(x, y, wpx, h, h / 2); g.fill();
    g.fillStyle = col || '#f0eadb'; g.font = 'bold ' + size + 'px sans-serif'; g.textAlign = align || 'center'; g.textBaseline = 'middle';
    g.fillText(text, align === 'left' ? x + 12 : x + wpx / 2, y + h / 2 + 1); g.textBaseline = 'alphabetic';
  }
  // Interiors are dark: a cover the player's lantern radius and every light entity punch through.
  let _dark = null;
  function drawDarkness(g, F, z) {
    const W = Math.ceil(F.w), H = Math.ceil(F.h); if (!_dark || _dark.width !== W || _dark.height !== H) { _dark = document.createElement('canvas'); _dark.width = W; _dark.height = H; }
    const d = _dark.getContext('2d'), [cover, reach] = w.interior.dark || ['rgba(3,2,6,0.93)', 200]; d.globalCompositeOperation = 'source-over'; d.clearRect(0, 0, W, H); d.fillStyle = cover; d.fillRect(0, 0, W, H);
    d.globalCompositeOperation = 'destination-out';
    const hole = (x, y, r) => { const gr = d.createRadialGradient(x, y, r * 0.25, x, y, r); gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); d.fillStyle = gr; d.beginPath(); d.arc(x, y, r, 0, Math.PI * 2); d.fill(); };
    const sx = x => CONFIG.W / 2 - F.x + (x - cam.x) * z, sy = y => CONFIG.H / 2 - F.y + (y - cam.y) * z;
    const own = drawnAt(w.player); hole(sx(own.x), sy(own.y - 24), reach * z * (hasRing('dusk') ? 1.8 : 1));
    for (const e of w.E) if (e.light && !isGone(w, e) && !(e.of && isGone(w, w.byId[e.of]))) { const at = drawnAt(e); hole(sx(at.x), sy(e.flat ? e.y + T / 2 : at.y - 20), (e.kind === 'pickup' ? 150 : e.light > 1 ? e.light * 62 : 110) * z); }
    g.drawImage(_dark, F.x, F.y);
  }
  // ── minimap ───────────────────────────────────────────────────────────────
  // 1 px per tile terrain cache (rebuilt every couple of seconds so tilled soil shows),
  // a 48-tile window at 2 px/tile under the credits pill, and a tap-to-expand full map
  // that pauses the clock and walks you to wherever you tap. Interiors only show tiles
  // the player has been near (w.mmSeen), so the dark stays dark until you explore it.
  // Outdoors the land not yet seen (w.seen) is dark, with a soft edge.
  const MM = { x: () => CONFIG.W - 108, y: 46, s: 96, sc: 2, pad: 14 };
  let mm = null; const DARK = [[9, 11, 18], [30, 35, 48]];   // hatched, so it never passes for dark ground
  function mmTerrain() {
    if (mm && mm.world === w && w.dayT - mm.t < (w.interior || mm.seen !== w.seenN ? 0.4 : 2)) return mm.cv;
    if (typeof document === 'undefined') return null;
    const cv = mm && mm.world === w ? mm.cv : document.createElement('canvas'); cv.width = MW; cv.height = MH;
    const c = cv.getContext('2d'), img = c.createImageData(MW, MH), d = img.data;
    const cols = GTEX.map((_, gt) => { const h = groundCol(w.def, gt); return [1, 3, 5].map(k => parseInt(h.slice(k, k + 2), 16)); });
    const cell = (cx, cy) => w.seen[clamp(cy, 0, w.ch - 1) * w.cw + clamp(cx, 0, w.cw - 1)];
    const lit = (i) => { const u = (i % MW + 0.5) / CELL - 0.5, v = (((i / MW) | 0) + 0.5) / CELL - 0.5, a = Math.floor(u), b = Math.floor(v), f = u - a, k = v - b;
      return clamp(((cell(a, b) * (1 - f) + cell(a + 1, b) * f) * (1 - k) + (cell(a, b + 1) * (1 - f) + cell(a + 1, b + 1) * f) * k - 0.3) / 0.4, 0, 1); };
    for (let i = 0; i < MW * MH; i++) {
      const gt = w.ground[i], col = gt === G.PATH && w.interior ? [150, 140, 120] : cols[gt];
      const q = w.interior ? 1 : lit(i), un = DARK[(i % MW + ((i / MW) | 0)) % 6 ? 0 : 1]; for (let k = 0; k < 3; k++) d[i * 4 + k] = un[k] + (col[k] - un[k]) * q; d[i * 4 + 3] = !w.interior || (w.mmSeen && w.mmSeen[i]) ? 255 : 0;
    }
    c.putImageData(img, 0, 0); mm = { world: w, cv, t: w.dayT, seen: w.seenN };
    return cv;
  }
  function mmSee(world, ptx, pty) {   // interiors: reveal a disc of tiles around the player
    if (!world.mmSeen) world.mmSeen = new Uint8Array(MW * MH);
    if (world.mmTile === ptx + pty * MW) return; world.mmTile = ptx + pty * MW;
    for (let y = -6; y <= 6; y++) for (let x = -6; x <= 6; x++) if (x * x + y * y <= 40 && inMap(ptx + x, pty + y)) world.mmSeen[idx(ptx + x, pty + y)] = 1;
  }
  const here = () => w;
  // markers shared by both maps: tile (tx,ty) → screen (ox + (tx - x0) * sc, oy + (ty - y0) * sc)
  function drawMapMarks(g, ox, oy, sc, x0, y0, big, P = (tx, ty) => [ox + (tx - x0 + 0.5) * sc, oy + (ty - y0 + 0.5) * sc], w = here(), turned) {
    const lost = w.interior || w.top ? [] : lostCrashes(w), seen = e => w.interior && !w.top ? w.mmSeen && w.mmSeen[idx(e.tx, e.ty)] : e.event ? !lost.some(ev => ev.id === e.id) : foundOut(w, e);
    const rim = 'rgba(16,20,24,0.6)';   // dark edge: marks must read on pale ground too
    const dot = (tx, ty, col, r) => { const [x, y] = P(tx, ty); g.fillStyle = rim; g.beginPath(); g.arc(x, y, r + 0.8, 0, Math.PI * 2); g.fill(); g.fillStyle = col; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); };
    const aq = w.interior ? null : activeQuest(w), r1 = Math.min(4, Math.max(big ? 2.3 : 1.5, sc * 0.7));   // capped: interior maps scale up ~10×
    for (const ev of lost) {   // a crash somewhere in here
      const a = searchArea(ev), [x, y] = P(a.x, a.y), r = a.r * sc; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fillStyle = 'rgba(255,106,90,0.2)'; g.fill();
      g.save(); g.setLineDash([4, 3]); g.strokeStyle = '#ff8a7a'; g.lineWidth = 1.5; g.stroke(); g.restore(); mapText(g, '?', x, y + 5, '#ffb0a0', 14);
    }
    for (const e of w.E) {
      if (e.kind === 'gate') { const [x, y] = P(e.tx + 1, e.ty), lit = gateFixed(topOf(w).state, w.key); for (const [wd, c] of [[5, 'rgba(16,20,24,0.85)'], [2.4, lit ? gateCol(w.key) : '#b9c0cc']]) { g.lineWidth = wd; g.strokeStyle = c; g.beginPath(); g.arc(x, y, big ? 6 : 5, 0, Math.PI * 2); g.stroke(); } if (big) mapText(g, e.name, x, y - 11, '#fff6dc', 11); continue; }   // known from the first day
      if (e.kind === 'node' || e.kind === 'prop' || e.tx == null || isGone(w, e) || !seen(e)) continue;   // trees, rocks and fences have no mark
      if (e.kind === 'bldg' && turned) { const n = Math.max(3, sc * (e.fw || 2) * 0.7), [x, y] = P(e.tx, e.ty - 0.5); g.beginPath(); for (const [a, b] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) g.lineTo(x + a * n, y + b * n); g.closePath(); g.strokeStyle = rim; g.lineWidth = 1.6; g.stroke(); g.fillStyle = e.id === 'farmhouse' ? '#ffd24a' : '#e6d3aa'; g.fill(); }
      else if (e.kind === 'bldg') { const fw = e.fw || 2, fh = e.fh || 2, bx = ox + (e.tx - (e.left != null ? e.left : Math.floor(fw / 2)) - x0) * sc, by = oy + (e.ty - fh + 1 - y0) * sc; g.fillStyle = rim; g.fillRect(bx - 0.8, by - 0.8, fw * sc + 1.6, fh * sc + 1.6); g.fillStyle = e.id === 'farmhouse' ? '#ffd24a' : '#e6d3aa'; g.fillRect(bx, by, fw * sc, fh * sc); }
      else if (e.sealed) { const [x, y] = P(e.tx, e.ty); gapRing(g, x, y, big ? 6 : 5, sealReady(w) ? '#ffd24a' : '#8b93a0'); }
      else if (e.kind === 'door') { const [x, y] = P(e.tx, e.ty); g.fillStyle = e.exit ? '#ffffff' : '#cfd8ff'; g.beginPath(); g.moveTo(x, y - r1 * 1.6); g.lineTo(x + r1 * 1.6, y); g.lineTo(x, y + r1 * 1.6); g.lineTo(x - r1 * 1.6, y); g.closePath(); g.strokeStyle = rim; g.lineWidth = 1.6; g.stroke(); g.fill(); }
      else if (e.kind === 'landmark') { const [x, y] = P(e.tx, e.ty); star(g, x, y, big ? 7 : 6, w.sv.flags[e.id] ? '#ffd24a' : '#8b93a0'); }
      else if (e.kind === 'site') dot(e.tx, e.ty, e.event ? (Math.sin(w.dayT * 6) > 0 ? '#ff6a5a' : '#ffb0a0') : '#e8c070', r1);
      else if (e.kind === 'ship') { const [x, y] = P(e.tx, e.ty); g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(x, y - r1 * 2); g.lineTo(x + r1 * 1.5, y + r1 * 1.5); g.lineTo(x - r1 * 1.5, y + r1 * 1.5); g.closePath(); g.strokeStyle = rim; g.lineWidth = 1.6; g.stroke(); g.fill(); }
      else if (e.kind === 'well') dot(e.tx, e.ty, '#6fb7ff', r1);
      else if (e.kind === 'chest') dot(e.tx, e.ty, e.opened ? '#8a7a55' : '#ffd24a', r1);
      else if (e.kind === 'shrine' || e.kind === 'pickup') dot(e.tx, e.ty, '#9fe8ff', r1);
      else if (e.kind === 'relic' && !w.sv.flags['relic_' + e.id]) dot(e.tx, e.ty, '#9fe8ff', r1 * 0.8);
      else if (e.light && e.kind === 'deco') dot(e.tx, e.ty, '#ffd98a', r1 * 0.7);
      else if (e.kind === 'sign' && e.plot) dot(e.tx, e.ty, '#ffd98a', r1 * 0.8);
    }
    for (const n of w.npcs || []) { if (n.in && !(aq && aq.npc === n)) continue; const tx = n.x / T, ty = n.y / T; if (aq && aq.npc === n) { const [x, y] = P(tx - 0.5, ty - 0.5); g.fillStyle = '#ffd24a'; g.font = 'bold ' + Math.round(sc * 5) + 'px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('!', x, y); g.textBaseline = 'alphabetic'; } else dot(tx - 0.5, ty - 0.5, '#ffb3c6', r1 * 0.8); }
    if (big && turned) for (const e of (w.marks || []).filter(e => w.sv.flags[e.id] && isHere(w, e))) { const [x, y] = P(e.tx, e.ty - 4); mapText(g, e.name, x, y, '#fff6dc', 11); }
    else if (big && !w.interior) {   // names: the town, the farm and every landmark reached
      const names = [[w.byId.hall.tx, w.byId.hall.ty - 3, 'Town'], [w.byId.farmhouse.tx, w.byId.farmhouse.ty - 3, 'Farm'], ...w.marks.filter(e => w.sv.flags[e.id]).map(e => [e.tx, e.ty - 4, e.name])];
      g.font = 'bold 11px sans-serif'; for (const [tx, ty, name] of names) { const [x, y] = P(tx, ty), half = g.measureText(name).width / 2 + 3; mapText(g, name, clamp(x, ox + half, ox + MW * sc - half), Math.max(oy + 11, y), '#fff6dc', 11); }
    }
    if (turned) return;
    if (big) { g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 1; g.strokeRect(ox + (cam.x / T - CONFIG.W / 2 / T / cam.z - x0) * sc, oy + (cam.y / T - CONFIG.H / 2 / T / cam.z - y0) * sc, CONFIG.W / T / cam.z * sc, CONFIG.H / T / cam.z * sc); }
    // the player: an orange heading arrow, larger than and unlike every other mark, drawn last
    const p = w.player, [px, py] = P(p.x / T - 0.5, p.y / T - 0.5), r = big ? 10 : 8;
    mapArrow(g, big ? px : clamp(px, ox + r, ox + MM.s - r), big ? py : clamp(py, oy + r, oy + MM.s - r), p.heading, r);
  }
  function mapArrow(g, x, y, way, r) {
    g.save(); g.translate(x, y); g.rotate(way);
    g.beginPath(); g.moveTo(r, 0); g.lineTo(-r * 0.75, -r * 0.7); g.lineTo(-r * 0.35, 0); g.lineTo(-r * 0.75, r * 0.7); g.closePath();
    g.lineJoin = 'round'; g.strokeStyle = '#101418'; g.lineWidth = 5; g.stroke(); g.strokeStyle = '#ffffff'; g.lineWidth = 2.5; g.stroke(); g.fillStyle = '#ff6a1a'; g.fill();
    g.restore();
  }
  function mapText(g, text, x, y, col, px) { g.font = 'bold ' + px + 'px sans-serif'; g.textAlign = 'center'; g.lineJoin = 'round'; g.lineWidth = 3; g.strokeStyle = 'rgba(16,20,24,0.85)'; g.strokeText(text, x, y); g.fillStyle = col; g.fillText(text, x, y); }
  function gapRing(g, x, y, r, col) { for (const [wd, c] of [[5, 'rgba(16,20,24,0.85)'], [2.4, col]]) { g.lineWidth = wd; g.strokeStyle = c; g.beginPath(); g.arc(x, y, r, Math.PI / 2 + 0.6, Math.PI * 2.5 - 0.6); g.stroke(); } }
  function star(g, x, y, r, col) {
    g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * 0.45 : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath();
    g.lineJoin = 'round'; g.lineWidth = 3; g.strokeStyle = '#101418'; g.stroke(); g.fillStyle = col; g.fill();
  }
  // ── the maps of a world of several areas: turned as the land is, with every area visited in its place ──
  const S2 = Math.SQRT1_2, hex = c => '#' + c.toString(16).padStart(6, '0');
  // The plain picture of an area, a dot a tile, drawn from its data; and the dark over what is not discovered yet.
  function chart(top, id) {
    const m = mapOf(top, id), d = defOf(top, id), sv = top.sv, home = id === top.areas.L.home, own = top.areas.tracts[id], key = home ? sv.tilled.length + ',' + farmsOwned(top) : own ? own.version + ',' + own.tilled.length : ''; if (typeof document === 'undefined') return null; const make = (wd, h, f) => { const cv = document.createElement('canvas'); cv.width = wd; cv.height = h; f(cv.getContext('2d')); return cv; };
    if (!m.chart || m.chartOf !== key) { m.chartOf = key; m.chart = make(d.w * 2, d.h * 2, g => {
      const C = LandRig.GROUNDS[d.earth || d.world], line = (col, r, pts) => { g.strokeStyle = hex(col); g.lineWidth = Math.max(1, r * 2); g.beginPath(); for (const [x, y] of pts) g.lineTo(x, y); g.stroke(); }; g.scale(2, 2); g.lineCap = g.lineJoin = 'round'; g.fillStyle = hex(C.grass[0]); g.fillRect(0, 0, d.w, d.h);
      for (const [x0, y0, x1, y1, thick, list] of d.woods || []) if (list.some(k => LandPieces.PIECES[k].crown)) { g.fillStyle = 'rgba(24,52,30,' + Math.min(0.55, thick * 1.4) + ')'; g.fillRect(x0, y0, x1 - x0 + 1, y1 - y0 + 1); }
      d.rows.forEach((r, y) => { for (let x = 0; x < d.w; x++) if ('#^d'.includes(r[x])) { g.fillStyle = hex(r[x] === '#' ? C.rock[1] : r[x] === 'd' ? C.stone[0] : C.grass[1]); g.fillRect(x, y, 1, 1); } }); for (const [r, ...pts] of d.streams) line(C.water[0], r, pts); for (const [kind, r, ...pts] of d.paths) line(kind === 'stone' ? C.stone[0] : C.earth[0], r, pts);
      if (home || own) { g.fillStyle = hex(C.soil[0]); for (const i of (own || sv).tilled) g.fillRect(i % d.w, (i / d.w) | 0, 1, 1); }
    }); }
    if (m.maskOf !== m.seenN) { m.maskOf = m.seenN; m.mask = make(m.cw, m.ch, g => { g.fillStyle = 'rgb(' + DARK[0] + ')'; for (let i = 0; i < m.seen.length; i++) if (!m.seen[i]) g.fillRect(i % m.cw, (i / m.cw) | 0, 1, 1); }); }
    return m;
  }
  // The areas on the map: those visited; in a cave that alone, as it lies under all of them.
  const onMap = (f = () => true) => { const top = topOf(w), at = areaOf(w); return w.interior ? [at] : Object.keys(top.areas.maps).filter(id => !defOf(top, id).cave && visited(top, id) && f(id)); };
  // An area as a world of its own for whoever asks what is known there, though the hero stands in another one.
  const knownIn = (top, id) => id === areaOf(w) ? w : id === top.areas.L.home ? top : Object.assign(Object.create(top), mapOf(top, id), { top, E: top.areas.away[id] || [], npcs: [], room: { area: id }, marks: (top.areas.away[id] || []).filter(e => e.kind === 'landmark') });
  const inArea = (top, id, f) => { const size = [MW, MH], d = defOf(top, id); [MW, MH] = [d.w, d.h]; try { return f(knownIn(top, id)); } finally { [MW, MH] = size; } };
  // Every area visited, with its marks, about the spot ox, oy of the screen, where the whole world's first tile lies.
  function drawLand(g, ox, oy, sc, big) {
    const top = topOf(w), A = top.areas, at = areaOf(w), near = id => { const { at: [x, y], w: a, h: b } = defOf(top, id), [ax, ay] = defOf(top, at).at, u = ax + w.player.x / T, v = ay + w.player.y / T; return beyond([x, y, x + a, y + b], u, v) < 60; }, ids = onMap(big ? () => true : near), size = [MW, MH];
    for (const id of ids) { const d = defOf(top, id), m = chart(top, id); if (!m) continue; g.save(); g.translate(ox, oy); g.rotate(Math.PI / 4); g.scale(sc, sc); g.translate(...d.at); g.drawImage(m.chart, 0, 0, d.w, d.h); g.beginPath(); g.rect(0, 0, d.w, d.h); g.clip(); g.drawImage(m.mask, 0, 0, m.cw * CELL, m.ch * CELL); g.restore(); }
    for (const id of ids) {
      const d = defOf(top, id), [ax, ay] = d.at, P = (tx, ty) => { const x = ax + tx + 0.5, y = ay + ty + 0.5; return [ox + (x - y) * S2 * sc, oy + (x + y) * S2 * sc]; }, there = knownIn(top, id);
      [MW, MH] = [d.w, d.h]; drawMapMarks(g, ox, oy, sc, 0, 0, big, P, there, true); if (d.cave) for (const k of Object.values(d.ways)) if (known(there, ...k.out)) { const [x, y] = P((k.at[0] + k.at[2]) / 2, (k.at[1] + k.at[3]) / 2); g.fillStyle = '#ffffff'; g.strokeStyle = 'rgba(16,20,24,0.6)'; g.lineWidth = 1.6; g.beginPath(); for (const [a, b] of [[0, -4], [4, 0], [0, 4], [-4, 0]]) g.lineTo(x + a, y + b); g.closePath(); g.stroke(); g.fill(); }
      if (big && d.name && !d.cave) { const [x, y] = P(d.w / 2, d.h / 2); mapText(g, d.name, x, y, id === at ? '#ffd98a' : '#fff6dc', 13); }
    }
    [MW, MH] = size; if (!big) return; const [ax, ay] = defOf(top, at).at, p = w.player, x = ax + p.x / T, y = ay + p.y / T; mapArrow(g, ox + (x - y) * S2 * sc, oy + (x + y) * S2 * sc, p.heading + Math.PI / 4, 10);
  }
  function drawMiniMap(g, s) {
    if (areaOf(w)) {
      const x = MM.x(), y = MM.y, S = MM.s, sc = MM.sc, p = w.player, [ax, ay] = defOf(topOf(w), areaOf(w)).at, u = ax + p.x / T, v = ay + p.y / T; ui.rects.push({ x, y, w: S, h: S, id: 'mmap' }); g.save(); g.fillStyle = 'rgb(' + DARK[0] + ')'; g.beginPath(); g.roundRect(x, y, S, S, 10); g.fill(); g.clip();
      const at = [(u - v) * S2 * sc, (u + v) * S2 * sc], D = g.getTransform().a, R = MM.pad, side = Math.ceil((S + 2 * R) * D);   // drawn a little larger than it shows, once a second, and moved along
      let k = topOf(w).areas.mini; if (!k || k.w !== w || k.cv.width !== side || Math.abs(w.dayT - k.t) > 1 || Math.hypot(at[0] - k.at[0], at[1] - k.at[1]) > R - 1) {
        const cv = k ? k.cv : document.createElement('canvas'); if (cv.width !== side) cv.width = cv.height = side; const c = cv.getContext('2d'); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, side, side); c.setTransform(D, 0, 0, D, 0, 0); drawLand(c, S / 2 + R - at[0], S / 2 + R - at[1], sc, false); k = topOf(w).areas.mini = { w, cv, at, t: w.dayT };
      }
      g.drawImage(k.cv, x - R + k.at[0] - at[0], y - R + k.at[1] - at[1], side / D, side / D); mapArrow(g, x + S / 2, y + S / 2, p.heading + Math.PI / 4, 8); g.restore(); g.strokeStyle = 'rgba(255,220,150,0.35)'; g.lineWidth = 1.5; g.beginPath(); g.roundRect(x, y, S, S, 10); g.stroke(); return;
    }
    const cv = mmTerrain(); if (!cv) return;
    const x = MM.x(), y = MM.y, S = MM.s, sc = w.interior ? 3 : MM.sc, p = w.player, n = S / sc, m = g.getTransform();
    // Window origin in tiles: centred on the player, stopped at the world edges (a map
    // smaller than the window is centred), then landed on a whole device pixel — a
    // fractional origin resamples the tiles differently every frame and shimmers.
    const from = (c, size) => size <= n ? (size - n) / 2 : clamp(c / T - n / 2, 0, size - n);
    const snap = (at, v0, k, o) => (at - (Math.round((at - v0 * sc) * k + o) - o) / k) / sc;
    const x0 = snap(x, from(p.x, MW), m.a, m.e), y0 = snap(y, from(p.y, MH), m.d, m.f);
    ui.rects.push({ x, y, w: S, h: S, id: 'mmap' });
    g.save(); g.fillStyle = 'rgba(16,20,28,0.78)'; g.beginPath(); g.roundRect(x, y, S, S, 10); g.fill(); g.clip();
    g.imageSmoothingEnabled = false; g.globalAlpha = 0.9; g.drawImage(cv, 0, 0, MW, MH, x - x0 * sc, y - y0 * sc, MW * sc, MH * sc); g.globalAlpha = 1; g.imageSmoothingEnabled = true;
    drawMapMarks(g, x, y, sc, x0, y0, false);
    g.restore();
    g.strokeStyle = 'rgba(255,220,150,0.35)'; g.lineWidth = 1.5; g.beginPath(); g.roundRect(x, y, S, S, 10); g.stroke();
  }
  function drawBigMap(g, s) {
    const land = areaOf(w), top = topOf(w), cv = land ? null : mmTerrain(); if (!cv && !land) return;
    const W = CONFIG.W, H = CONFIG.H, bx = 12, by = 52, bw = W - 24, out = !w.interior, foot = out ? 136 : 40, x0 = bx + 16, B = land && LandAreas.box(top.areas.L, onMap(), top.sv), wide = land ? (B[2] - B[0] + B[3] - B[1]) * S2 : 0;
    const sc = land ? Math.min(bw - 24, H - 130 - 52 - foot) / wide : Math.min((bw - 24) / MW, (H - 130 - 52 - foot) / MH), mw = land ? wide * sc : MW * sc, mh = land ? wide * sc : MH * sc, bh = 52 + mh + foot, ox = bx + (bw - mw) / 2, oy = by + 52;   // the panel is as tall as the map needs
    const put = (txt, x, y, col, f, al) => { g.fillStyle = col; g.font = f || '12px sans-serif'; g.textAlign = al || 'left'; g.fillText(txt, x, y); };
    g.fillStyle = 'rgba(14,18,26,0.94)'; g.beginPath(); g.roundRect(bx, by, bw, bh, 14); g.fill();
    g.strokeStyle = 'rgba(255,220,150,0.35)'; g.lineWidth = 1.5; g.stroke();
    put(out ? w.def.name : w.interior.name, x0, by + 31, '#ffd98a', 'bold 14px sans-serif');
    put(out ? 'Explored ' + explored(w) + '%' : 'explored so far', bx + bw - 84, by + 31, '#f0eadb', out ? 'bold 13px sans-serif' : '12px sans-serif', 'right');
    button(g, { x: bx + bw - 76, y: by + 4, w: 64, h: 44, id: 'bigclose' }, 'Close', '#f0eadb');
    const lx = ox + (B ? (B[3] - B[0]) * S2 * sc : 0), ly = oy - (B ? (B[0] + B[1]) * S2 * sc : 0); ui.rects.push(land ? { x: ox, y: oy, w: mw, h: mh, id: 'bigland', ox: lx, oy: ly, sc } : { x: ox, y: oy, w: mw, h: mh, id: 'bigmap', ox, oy, sc });
    g.save(); g.beginPath(); g.rect(ox, oy, mw, mh); g.clip();
    if (land) drawLand(g, lx, ly, sc, true); else { g.imageSmoothingEnabled = false; g.drawImage(cv, 0, 0, MW, MH, ox, oy, mw, mh); g.imageSmoothingEnabled = true; drawMapMarks(g, ox, oy, sc, 0, 0, true); } g.restore();
    let y = oy + mh + 20;
    if (!out) put('◆ way out · ● chest · ● records · ● lantern', bx + bw / 2, y, '#9aa7b8', '11px sans-serif', 'center');
    else {
      const sv = w.sv, lost = lostCrashes(w), days = Math.min(...lost.map(ev => ev.until - sv.day)), read = e => e.kind === 'relic' && sv.flags['relic_' + e.id], at = (id, f) => land ? inArea(top, id, f) : f(w), n = f => (land ? onMap() : [0]).reduce((s, id) => s + at(id, there => there.E.filter(e => f(there, e)).length), 0);
      // legend: each mark as it looks on the map
      const dot = col => x => { g.fillStyle = col; g.beginPath(); g.arc(x, y - 4, 4, 0, Math.PI * 2); g.fill(); }, box = col => x => { g.fillStyle = col; g.fillRect(x - 5, y - 9, 10, 10); g.strokeStyle = 'rgba(255,255,255,0.3)'; g.lineWidth = 1; g.strokeRect(x - 5, y - 9, 10, 10); };
      const poly = (col, ...pts) => x => { g.fillStyle = col; g.beginPath(); for (const [u, v] of pts) g.lineTo(x + u, y - 4 + v); g.closePath(); g.fill(); };
      const items = [['unexplored', x => { box('rgb(' + DARK[0] + ')')(x); g.beginPath(); g.moveTo(x - 4, y); g.lineTo(x + 4, y - 8); g.stroke(); }], ['you', poly('#ff6a1a', [6, 0], [-5, -5], [-2, 0], [-5, 5])], ['ship', poly('#ffffff', [0, -5], [4, 4], [-4, 4])], ['landmark', x => star(g, x, y - 4, 6, '#ffd24a')],
        ['cave or ruin', poly('#cfd8ff', [0, -5], [5, 0], [0, 5], [-5, 0])], ['wreck', dot('#e8c070')], ['glyph stone', dot('#9fe8ff')], ['well', dot('#6fb7ff')], ['people', dot('#ffb3c6')]];
      if (foundOut(w, w.byId.door_cave2)) items.push([sealReady(w) ? 'Warden vault' : 'sealed vault', x => gapRing(g, x, y - 4, 5, sealReady(w) ? '#ffd24a' : '#8b93a0')]);
      if (lost.length) items.push([(lost.length > 1 ? lost.length + ' crashes, ' : 'crash, ') + days + (days === 1 ? ' day left' : ' days left'), x => { g.strokeStyle = '#ff8a7a'; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y - 4, 6, 0, Math.PI * 2); g.stroke(); put('?', x, y, '#ffb0a0', 'bold 10px sans-serif', 'center'); }]);
      let x = x0; g.font = '11px sans-serif';
      for (const [label, icon] of items) { const wd = g.measureText(label).width; if (x + 13 + wd > bx + bw - 12) { x = x0; y += 18; } icon(x + 5); put(label, x + 15, y, '#aab4c2', '11px sans-serif'); x += wd + 27; }
      y += 25; put('Landmarks ' + top.marks.filter(e => sv.flags[e.id]).length + '/' + top.marks.length + '  ·  Wrecks ' + n((there, e) => e.kind === 'site' && !e.event && foundOut(there, e)) + ' found  ·  Stones ' + (n((there, e) => e.kind === 'relic' && !read(e) && known(there, e.tx, e.ty)) + (land ? [...top.E, ...Object.values(top.areas.away).flat()] : w.E).filter(read).length) + '/' + CAVES.STONES, x0, y, '#f0eadb', 'bold 12px sans-serif');
      const next = EXPLORE.find(([pct]) => !sv.flags['map_' + pct]); y += 20; put(next ? 'Next reward at ' + next[0] + '%: ' + next[1] + '◈' : 'Every reward for this map is yours.', x0, y, '#ffd24a');
      const far = lost.filter(ev => !at(land && top.areas.L.home, there => known(there, ev.tx, ev.ty))).length; y += 20; put(far ? '⚠ ' + (far > 1 ? far + ' crash sites are' : 'Crash site is') + ' in unexplored land' : 'Tap a spot to walk there.', x0, y, far ? '#ffb45e' : '#9aa7b8');
    }
    ui.rects.push({ x: bx, y: by, w: bw, h: bh, id: 'bigpanel' }, { x: 0, y: 0, w: W, h: H, id: 'bigclose' });
  }
  function drawHint(g, hint, idle) {
    if (w.dlg || !(hint || w.dayT < 60)) return; const W = CONFIG.W, y = CONFIG.H - 10;
    g.fillStyle = 'rgba(240,234,219,' + (hint ? 0.9 : Math.max(0, Math.min(0.85, (60 - w.dayT) / 8))) + ')'; g.font = '12px sans-serif'; g.textAlign = 'center'; g.lineWidth = 3; g.strokeStyle = 'rgba(10,14,20,' + (hint ? 0.6 : 0) + ')'; const line = hint || idle; g.strokeText(line, W / 2, y); g.fillText(line, W / 2, y);
  }
  function drawStick(g) { if (steering()) { g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 2; g.beginPath(); g.arc(ptr.x, ptr.y, 34, 0, Math.PI * 2); g.stroke(); g.fillStyle = 'rgba(255,255,255,0.5)'; g.beginPath(); g.arc(ptr.x + ptr.dx * 30, ptr.y + ptr.dy * 30, 14, 0, Math.PI * 2); g.fill(); } }
  // The wrist console's button, left of the purse. A dialog, the journal or the big map puts the console away.
  function wristButton(g, end) {
    const x = end - 62, free = !w.dlg && !w.journal && !w.bigMap; if (free) ui.rects.push({ x, y: 2, w: 56, h: 44, id: 'wrist' }); else WRIST.close();
    pill(g, x, 12, 56, 28, 'CONSOLE', WRIST.isOpen() ? '#ffd98a' : null, 'center', 11);
  }
  function drawHostHUD(g, s) {
    const [title, menu] = [].concat(w.host.title), W = CONFIG.W, H = CONFIG.H, purse = '◈ ' + (s.credits | 0), bw = Math.min(W - 24, 220); ui = { rects: [] };
    g.font = 'bold 13px sans-serif'; const pw = Math.ceil(g.measureText(purse).width) + 24; const tw = Math.ceil(g.measureText(title).width) + 24; pill(g, 12, 12, tw, 28, title, null, 'left'); if (menu) ui.rects.push({ x: 0, y: 0, w: tw + 24, h: 48, run: menu }); pill(g, W - 12 - pw, 12, pw, 28, purse, '#ffd24a'); wristButton(g, W - 12 - pw);
    if (w.host.land && w.farmable.includes(1)) drawTools(g, s, H - 70); if (w.host.button) { const r = w.host.land ? { x: 12, y: 44, w: 120, h: 44, id: 'host' } : { x: W / 2 - bw / 2, y: H - 66, w: bw, h: 44, id: 'host' }; g.fillStyle = 'rgba(16,20,28,0.78)'; g.beginPath(); g.roundRect(r.x, r.y + 4, r.w, r.h - 8, 10); g.fill(); button(g, r, w.host.button[0], '#ffd98a'); }
    drawHint(g, (w.tip && w.tip.text) || w.hint || (w.host.land && { hoe: 'Tap grass inside the fence to dig · drag from a bed to dig a row', seeds: 'Tap an empty bed, or drag from one to plant a row', can: 'Tap a dry bed, or drag from one to water a row' }[tool]), 'Tap to walk · tap things to use them · drag to steer'); drawZoom(g); drawStick(g); if (w.dlg) drawDialog(g, s); else if (w.host.hud) { const mine = []; w.host.hud(g, (r, run) => mine.push({ ...r, run }), zooms() && ZOOMS()); ui.rects.unshift(...mine); }
  }
  // Nearer and farther, over the tools at the right edge; the one that can go no further is dim.
  const ZOOMS = () => ({ x: CONFIG.W - 56, y: w.build && ui.panel ? ui.panel.y - 98 : CONFIG.H - 206, w: 44, h: 92 });
  function drawZoom(g) {
    const V = zooms(); if (!V || w.dlg || w.journal || w.bigMap || w.scene) return; const { x, y } = ZOOMS(), c = closer(w.room.plan), [least, most] = endsOf(V);
    [[1, y, c < most], [-1, y + 48, c > least]].forEach(([d, v, on]) => { ui.rects.push({ x: x - 4, y: v - 2, w: 60, h: 48, run: () => notch(d) }); g.fillStyle = 'rgba(16,20,28,0.6)'; g.beginPath(); g.roundRect(x + 4, v + 4, 36, 36, 12); g.fill(); g.strokeStyle = on ? '#f0eadb' : 'rgba(240,234,219,0.3)'; g.lineWidth = 2.5; g.lineCap = 'round'; g.beginPath(); g.moveTo(x + 15, v + 22); g.lineTo(x + 29, v + 22); if (d > 0) { g.moveTo(x + 22, v + 15); g.lineTo(x + 22, v + 29); } g.stroke(); g.lineCap = 'butt'; });
  }
  function drawWayBack(g) {
    const { wayBack } = topOf(w); if (!wayBack || w.dlg || w.journal || w.bigMap || w.scene) return; const y = CONFIG.H - 174;
    ui.rects.push({ x: 8, y, w: 84, h: 44, id: 'back', run: wayBack }); pill(g, 12, y + 8, 76, 28, '◂ Worlds', '#57d1c9', 'center');
  }
  // Tool bar (44 px targets); the tool in hand is lit, tapping Seeds again changes the crop.
  function drawTools(g, s, by) {
    const W = CONFIG.W, sp = seedOf(w), bag = s.seedBag[sp] | 0, dry = w.sv.can <= 0;
    let bx = 12; const cell = (id, wd, col, l1, l2) => {
      const on = tool === id; ui.rects.push({ x: bx, y: by, w: wd, h: 44, id: 'tool', tool: id });
      g.fillStyle = on ? '#ffd98a' : 'rgba(16,20,28,0.78)'; g.beginPath(); g.roundRect(bx, by, wd, 44, 12); g.fill();
      g.textAlign = 'center'; g.fillStyle = on ? '#1a1f28' : col; g.font = 'bold 13px sans-serif'; g.fillText(l1, bx + wd / 2, by + (l2 ? 18 : 27)); if (l2) { g.font = '12px sans-serif'; g.fillText(l2, bx + wd / 2, by + 35); }
      bx += wd + 6;
    };
    cell('hand', 60, '#f0eadb', 'Hand'); cell('hoe', 56, '#e8c39a', 'Hoe');
    cell('seeds', W - 24 - 60 - 56 - 72 - 18, bag ? '#cfe8b0' : '#8b93a0', 'Seeds', SEEDS[sp].em + ' ' + SEEDS[sp].name + ' ×' + bag + ' ▸');
    cell('can', 72, dry ? '#ff9a3c' : '#9fd0ff', 'Can', w.sv.can + '/' + canMax(s));
  }
  function drawHUD(g, s) {
    if (w.host) return drawHostHUD(g, s); if (w.build) return drawBuild(g, s);
    const W = CONFIG.W, H = CONFIG.H, sv = w.sv;
    ui = { rects: [] };
    const hr = Math.floor(sv.time), mn = Math.floor((sv.time - hr) * 60);
    const clock = 'Day ' + sv.day + ' · ' + ((hr + 11) % 12 + 1) + ':' + (mn < 10 ? '0' : '') + mn + (hr < 12 ? ' am' : ' pm') + (nightAlpha(sv.time) > 0.3 ? ' 🌙' : ' ☀');
    pill(g, 12, 12, 168, 28, clock, null, 'left'); wristButton(g, W - 110);
    // quest tracker: the active job's needs, live, under the clock — and once they are
    // all in hand the edge compass points at the giver instead of home
    const aq = activeQuest(w); let qReady = false;
    if (aq) {
      const parts = Object.keys(aq.q.need).map(k => GD(k).em + ' ' + Math.min(sv.inv[k] | 0, aq.q.need[k]) + '/' + aq.q.need[k]);
      qReady = inHand(w, aq.q);
      const label = (qReady ? '✓ ' : '') + aq.f.name + ' · ' + parts.join(' ');
      g.font = 'bold 13px sans-serif'; const pw = Math.min(W - 132, Math.ceil(g.measureText(label).width) + 26);   // stops short of the minimap
      pill(g, 12, 46, pw, 24, label, qReady ? '#9fd36a' : '#ffd98a', 'left');
    }
    const coreQ = w.sv.quests['q_core_' + w.key] | 0; let fh = w.interior || w.hail && w.hail.text ? null : (qReady && aq.npc && (w.byId[aq.npc.in] || aq.npc)) || (coreQ === 1 && !w.sv.flags['core_' + w.key] && w.byId.door_wreck1) || w.byId.farmhouse;
    if (fh) {   // on open land: the thing itself, or the way that leads to its area
      const target = fh; { const id = areaOf(w) && !isHere(w, target) && leadsTo(w, target.area || w.areas.L.home); if (id) { const [x0, y0, x1, y1] = w.room.plan.def.ways[id].at; fh = { kind: target.kind, x: (x0 + x1 + 1) / 2 * T, y: (y0 + y1 + 1) / 2 * T }; } if (areaOf(w)) fh = Object.assign({ kind: fh.kind }, drawnAt(fh)); }
        // home compass (or the freighter while the core quest is active): edge marker pointing back to the farmhouse once it is off screen
      const dx = (fh.x - cam.x) * cam.z, dy = (fh.y - 40 - cam.y) * cam.z;
      if (Math.abs(dx) > W / 2 - 40 || dy > H / 2 - 104 || -dy > H / 2 - 40) {
        const k = Math.min((W / 2 - 46) / Math.max(1, Math.abs(dx)), (dy > 0 ? H / 2 - 104 : H / 2 - 52) / Math.max(1, Math.abs(dy)));   // bigger margin at the bottom: the seed/can pills live there
        let x = W / 2 + dx * k, y = H / 2 + dy * k; const a = Math.atan2(dy, dx), tiles = Math.round(Math.hypot(fh.x - cam.x, fh.y - cam.y) / T);
        if (!w.interior && x > MM.x() - 22 && y < MM.y + MM.s + 34) x = MM.x() - 22;   // keep clear of the minimap
        if (isOpen()) { const q = ZOOMS(); if (x > q.x - 24 && y > q.y - 34 && y < q.y + q.h + 24) x = q.x - 24; }   // and of the buttons
        if (topOf(w).wayBack && x < 120 && y > H - 214 && y < H - 112) x = 120;
        g.save(); g.globalAlpha = 0.85; g.fillStyle = 'rgba(20,24,30,0.8)'; g.beginPath(); g.arc(x, y, 15, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#ffd98a'; g.font = 'bold 14px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(fh.kind === 'door' ? '🔋' : qReady ? '!' : '⌂', x, y + 1);
        g.translate(x + Math.cos(a) * 20, y + Math.sin(a) * 20); g.rotate(a); g.beginPath(); g.moveTo(6, 0); g.lineTo(-4, -5); g.lineTo(-4, 5); g.closePath(); g.fill();
        g.restore(); g.fillStyle = '#ffd98a'; g.font = '11px sans-serif'; g.textAlign = 'center'; g.lineWidth = 3; g.strokeStyle = 'rgba(10,14,20,0.75)'; g.strokeText(tiles + ' tiles', x, y + 28); g.fillText(tiles + ' tiles', x, y + 28); g.textBaseline = 'alphabetic';
      }
    }
    const jr = { x: W - 110, y: 12, w: 98, h: 28, id: 'journal' }; ui.rects.push({ ...jr, y: 2, h: 44 });   // down to the edge of the minimap
    pill(g, jr.x, jr.y, jr.w, jr.h, '◈ ' + (s.credits | 0) + '  📖', '#ffd24a');
    // inventory strip
    const pics = [], sign = (k, em, n) => { const im = picOf(k); if (!im) return em + n; const t = '     ' + n; pics.push([t, im]); return t; };   // room for a picture of 16 px
    const items = [...Object.keys(sv.inv).filter(k => (sv.inv[k] | 0) > 0 && GD(k)).map(k => GD(k).fruit ? sign(k, GD(k).em, sv.inv[k] | 0) : GD(k).em + (sv.inv[k] | 0)), ...saplings(w).map(k => sign(k, '🌱', lying(k, s)))];
    if (items.length) {   // below the quest tracker when one is up; wraps short of the minimap, and above the toasts
      g.font = 'bold 13px sans-serif';
      const wide = a => Math.ceil(g.measureText(a.join('  ')).width) + 24, room = W - 132, most = aq ? 2 : 3, rows = [[]];
      for (const t of items) { const r = rows[rows.length - 1]; if (r.length && wide(r.concat(t)) > room) rows.push([t]); else r.push(t); }
      if (rows.length > most) { const r = rows[most - 1]; let more = rows.slice(most).reduce((n, q) => n + q.length, 0); while (wide(r.concat('+' + more)) > room) { r.pop(); more++; } r.push('+' + more); rows.length = most; }
      rows.forEach((r, i) => { const y = (aq ? 76 : 46) + i * 28; pill(g, 12, y, wide(r), 26, r.join('  '), null, 'left'); g.font = 'bold 13px sans-serif'; r.forEach((t, n) => { if (pics.length && pics[0][0] === t) { const x = 24 + g.measureText(r.slice(0, n).join('  ') + (n ? '  ' : '')).width; g.drawImage(pics.shift()[1], x, y + 5, 16, 16); } }); });
    }
    const by = H - 70, sp = seedOf(w), bag = s.seedBag[sp] | 0, dry = sv.can <= 0;
    if (w.hold) drawHold(g, by); else if (!indoors(w)) { if (!w.top || ownLand(w)) drawTools(g, s, by); if (ownLand(w)) { g.fillStyle = 'rgba(16,20,28,0.78)'; g.beginPath(); g.roundRect(12, by - 46, 84, 36, 10); g.fill(); button(g, { x: 12, y: by - 50, w: 84, h: 44, run: () => openBuild(w, s) }, 'Build', '#ffd98a'); } } else if (w.room.b.id === 'farmhouse' && !(w.dlg && w.dlg.look)) button(g, { x: W / 2 - 110, y: by, w: 220, h: 44, id: 'house' }, w.room.b.name + ' · level ' + sv.house, '#ffd98a');
    const low = w.dlg || w.interior || w.hold ? null : tool === 'can' && sv.can <= 2 ? (dry ? '⚠ Can empty: refill at a well' + (w.def.liquid === 'water' ? ' or the water' : '') : '⚠ Can nearly empty: ' + sv.can + ' left') : tool === 'seeds' && !bag ? '⚠ No ' + SEEDS[sp].name.toLowerCase() + ' seeds: the ' + w.byId.guild.name + ' sells them' : null;
    if (low) { g.font = 'bold 13px sans-serif'; const tw = g.measureText(low).width + 24; pill(g, W / 2 - tw / 2, by - 34, tw, 26, low, '#ffb45e'); }
    // hint (the generic one fades out after the first minute on the surface)
    const how = w.vault ? vaultHint() : w.interior || w.hold ? null : { hoe: atHome(w) ? 'Tap open ground to dig · drag from a bed for a row or block' : 'Tap grass to dig · drag from a bed for a row or block', seeds: 'Tap an empty bed, or drag from one to plant a row', can: 'Tap a dry bed, or drag from one to water a row', hand: w.messy ? ruleOf(w).clear : null }[tool];
    drawHint(g, (w.tip && w.tip.text) || w.hint || (w.hold ? TREE[w.hold.k] ? 'Tap a bed to see the square there · drag to walk' : 'Tap a bed to see what it reaches there · drag to walk' : how), 'Tap to walk · tap things to use them · drag to steer');
    // morning card
    if (w.card) { const a = Math.min(1, w.card.t * 1.5, (3.2 - w.card.t) * 2); g.globalAlpha = Math.max(0, a); g.font = '13px sans-serif'; const sub = wrapText(g, w.card.sub, W - 32); g.fillStyle = 'rgba(14,18,26,0.55)'; const cy = H * (w.card.at || 0.3); g.fillRect(0, cy, W, 60 + sub.length * 18); g.fillStyle = '#ffd98a'; g.font = 'bold 26px sans-serif'; g.textAlign = 'center'; g.fillText(w.card.text, W / 2, cy + 34); g.fillStyle = '#f0eadb'; g.font = '13px sans-serif'; sub.forEach((l, i) => g.fillText(l, W / 2, cy + 58 + i * 18)); g.globalAlpha = 1; }
    if (!w.hold) drawZoom(g); drawWayBack(g); drawStick(g);
    // toasts (planet draws its own; ForgeHUD is space-only)
    if (typeof toasts !== 'undefined') {
      let ty = MM.y + MM.s + 8;   // below the minimap, so a message can use the full width
      for (const t of toasts.slice(-2)) {
        const a = clamp(Math.min(t.age * 4, (t.life - t.age) * 2), 0, 1); if (a <= 0) continue;
        g.font = 'bold 13px sans-serif'; const lines = wrapText(g, t.text, W - 48), tw = Math.max(...lines.map(l => g.measureText(l).width)) + 24, th = lines.length * 16 + 10;
        g.globalAlpha = a; g.fillStyle = 'rgba(16,20,28,0.72)'; g.beginPath(); g.roundRect(W / 2 - tw / 2, ty, tw, th, 13); g.fill();
        g.fillStyle = t.col || '#f0eadb'; g.textAlign = 'center'; lines.forEach((l, i) => g.fillText(l, W / 2, ty + 17 + i * 16)); g.globalAlpha = 1; ty += th + 5;
      }
    }
    if (w.dlg) drawDialog(g, s);
    if (!w.dlg && !w.journal && !w.bigMap && (!w.fill || areaOf(w)) && w.fade < 0.9) drawMiniMap(g, s);
    if (w.journal && !w.dlg) drawJournal(g, s);
    if (w.bigMap && !w.dlg && !w.journal) drawBigMap(g, s);
  }
  // Journal: quests on this world, friendships, lifetime stats — the sense of progress
  function drawJournal(g, s) {
    const W = CONFIG.W, H = CONFIG.H, sv = w.sv, J = w.journal, bx = 12, by = 52, bw = W - 24, bh = H - 130;
    ui.rects.push({ x: 0, y: 0, w: W, h: H, id: 'dlg' });
    g.fillStyle = 'rgba(14,18,26,0.94)'; g.beginPath(); g.roundRect(bx, by, bw, bh, 14); g.fill();
    g.strokeStyle = 'rgba(255,220,150,0.35)'; g.lineWidth = 1.5; g.stroke();
    const tabs = ['Quests', 'Friends', 'Stats', 'Lore'];
    const tp = Math.floor((bw - 24 - 78) / tabs.length);   // tabs share the row left of Close
    tabs.forEach((tn, i) => { const r = { x: bx + 12 + i * tp, y: by + 12, w: tp - 6, h: 28, id: 'jtab', i }; ui.rects.push({ ...r, y: by + 4, h: 44 }); pill(g, r.x, r.y, r.w, r.h, tn, J.tab === i ? '#ffd98a' : '#9aa7b8'); });
    const cl = { x: bx + bw - 70, y: by + 12, w: 58, h: 28, id: 'jclose' }; ui.rects.push({ ...cl, y: by + 4, h: 44 }); pill(g, cl.x, cl.y, cl.w, cl.h, 'Close');
    g.font = '13px sans-serif'; g.textAlign = 'left'; let y = by + 66;
    const line = (txt, col) => { g.fillStyle = col || '#f0eadb'; g.fillText(txt, bx + 18, y); y += 20; };
    if (J.tab === 0) {
      line(w.def.name + ' — job line', '#ffd98a');
      for (const l of boardText(w).split('\n')) line(l);
      const done = Object.keys(w.def.quests).filter(q => sv.quests[q] === 2).length;
      y += 6; line(done + ' / ' + Object.keys(w.def.quests).length + ' complete', '#9aa7b8');
      if (sv.orders) { y += 6; line('Orders at the ' + w.byId.hall.name, '#ffd98a'); for (const o of sv.orders) line(GD(o.k).em + ' ' + many(o.n, o.k) + ' — ' + o.pay + '◈ · ' + daysLeft(sv, o), o.until === sv.day ? '#ffb45e' : null); }
    } else if (J.tab === 1) {
      line('Share your news, bring what they like', '#ffd98a'); const x0 = bx + 18, wide = bw - 36, put = (txt, x, col, al) => { g.fillStyle = col; g.textAlign = al || 'left'; g.fillText(txt, x, y); }; y += 6;
      w.def.folk.forEach((f, si) => {
        const told = sv.told[f.id] || [], family = (sv.bond[f.id] || {}).up === 4, lvl = friendLvl(sv, f.id), lk = LIKES[si].indexOf('crop') === 0 ? w.def.crops[+LIKES[si][4]] : LIKES[si], news = hasNews(w, w.npcs.find(n => n.def.id === f.id)?.def || { ...f, slot: si });
        put(f.name, x0, lvl ? '#ffb3c6' : '#f0eadb'); put('♥'.repeat(lvl + family) || '·', x0 + 118, '#ff8fb0'); put('likes ' + GD(lk).em, x0 + 184, '#9aa7b8'); if (family || news) put(news ? '♪ has news' : 'like family', x0 + wide, news ? HUE['♪'] : '#ffd98a', 'right');
        const last = told.slice(0, 2).map(q => inShort(w, q)); if (family) last.splice(0, 2, (['five', 'six', 'seven', 'eight', 'nine', 'ten'][told.length - FAMILY] || told.length) + ' things', 'gave you: ' + rowOf(w, { slot: si }).keepsake[0]); g.font = '12px sans-serif'; while (last.length > 1 && g.measureText(last.join(' · ')).width > wide - 10) last.pop(); y += 17; put(last.join(' · '), x0 + 10, '#9aa7b8'); g.font = '13px sans-serif'; y += 25;
      });
    } else if (J.tab === 3) {
      const pack = CAVES.LORE[w.key] || CAVES.LORE.mira, got = sv.lore || [];
      line('Warden rings', '#ffd98a'); drawRings(g, bx + 18, y - 14, bw - 36); y += 48;
      line('Glyph stones of ' + w.def.name + ' — ' + got.length + ' / ' + pack.length + ' analyzed', '#ffd98a');
      g.font = '12px sans-serif';
      for (let i = 0; i < pack.length; i++) { const had = i < got.length, txt = had ? pack[i] : '· · ·  (find another stone)'; wrapText(g, txt, bw - 56).forEach((chunk, ci) => line((ci ? '     ' : had ? (i + 1) + '. ' : '   ') + chunk, had ? '#f0eadb' : '#5f6a7a')); }
      g.font = '13px sans-serif';
    } else {
      const st = sv.stats; line('Day ' + sv.day + ' on ' + w.def.name, '#ffd98a'); if (titled()) line('Title: ' + TITLE, '#ffd24a');
      line('Harvested: ' + (st.harvest | 0)); line('Trees felled: ' + (st.tree | 0)); line('Rocks mined: ' + (st.rock | 0)); line('Bushes picked: ' + (st.berry | 0)); line('Standing: ' + rankName(w) + ' · farms ' + farmsOwned(w) + '/' + (w.plots || []).length); line('Sites salvaged: ' + (st.salvage | 0)); line('Plots bought: ' + (st.plots | 0)); if (st.levy) line('Levy collected: ' + st.levy + '◈'); if (st.chests) line('Chests opened: ' + st.chests);
      line('Credits earned here: ' + (st.earned | 0)); line('Crafted: ' + (st.crafted | 0)); line('Orders filled: ' + (st.orders | 0)); line('Tools: ' + TOOL_IDS.map(id => id + ' ' + level(id, s)).join(', '));
      const homeCrops = w.def.crops.map(k => SEEDS[k].em + ' ' + SEEDS[k].name).join(', '); y += 6; wrapText(g, 'Native crops: ' + homeCrops, bw - 36).forEach(l => line(l, '#9aa7b8'));
      line('Foreign crops sell here at ' + EXPORT_MULT + '× — haul them in.', '#9aa7b8');
    }
  }
  function wrapText(g, text, maxW) {
    const out = [];
    for (const para of text.split('\n')) { let line = ''; for (const word of para.split(' ')) { const t = line ? line + ' ' + word : word; if (g.measureText(t).width > maxW) { out.push(line); line = word; } else line = t; } out.push(line); }
    return out;
  }
  // A 44 px touch target drawn as a slimmer pill.
  function button(g, r, text, col) { r.text = text; ui.rects.push(r); key(g, r.x, r.y + 4, r.w, r.h - 8, text, col); }
  function key(g, x, y, wd, h, text, col) { g.globalAlpha = 0.13; g.fillStyle = col; g.beginPath(); g.roundRect(x, y, wd, h, 10); g.fill(); g.globalAlpha = 1; g.fillStyle = col; g.font = 'bold 13px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, x + wd / 2, y + h / 2 + 1); g.textBaseline = 'alphabetic'; }
  const ROW = 48;   // the panel's top stays below three rows of the bag strip (136), its foot above the tool bar (80); on a phone held sideways only the credits stay free
  function drawList(g, d) {
    const W = CONFIG.W, H = CONFIG.H, bx = 12, bw = W - 24, x0 = bx + 16, x1 = bx + bw - 12, font = '13px sans-serif';
    g.font = font; const text = d.text ? wrapText(g, d.text, bw - 32) : [];
    const head = 52 + (d.tabs ? 48 : 0) + (d.cap ? 28 : 0) + text.length * 17 + (d.heads ? 18 : 0) + 4, tail = (d.note ? 24 : 0) + (d.foot && d.foot.length ? 48 : 0) + 10;
    const all = Math.max(1, d.rows.length) * ROW, [above, below] = H < 500 ? [42, 4] : d.look ? [H * HALF, 14] : [136, 80], room = H - below - above - head - tail, over = all > room, lh = over ? room - 20 : all, bh = head + lh + (over ? 20 : 0) + tail, by = H - below - bh;
    d.scroll = clamp(d.scroll || 0, 0, all - lh);
    ui.rects = ui.rects.filter(r => r.y + r.h <= by || r.y >= by + bh);   // nothing under the panel takes its taps
    ui.rects.push({ x: 0, y: 0, w: W, h: H, id: 'dlg' }); ui.panel = { x: bx, y: by, w: bw, h: bh };
    g.fillStyle = 'rgba(14,18,26,0.94)'; g.beginPath(); g.roundRect(bx, by, bw, bh, 14); g.fill();
    g.strokeStyle = 'rgba(255,220,150,0.35)'; g.lineWidth = 1.5; g.stroke();
    const put = (txt, x, y, col, f, al) => { g.fillStyle = col; g.font = f || font; g.textAlign = al || 'left'; g.textBaseline = 'alphabetic'; g.fillText(txt, x, y); };
    put(d.name, x0, by + 30, '#ffd98a', 'bold 14px sans-serif'); button(g, { x: x1 - 64, y: by + 4, w: 64, h: 44, id: 'close' }, 'Close', '#f0eadb');
    let y = by + 52;
    if (d.tabs) { const tw = (bw - 32) / d.tabs.length; d.tabs.forEach((q, i) => button(g, { x: x0 + i * tw, y, w: tw - 6, h: 44, id: 'tab', tab: q[0] }, q[1], d.tab === q[0] ? '#ffd98a' : '#9aa7b8')); y += 48; }
    if (d.cap) {
      const count = (d.ship ? 'Hold ' : 'Chest ') + d.used + '/' + d.cap; put(count, x0, y + 14, '#f0eadb', 'bold 13px sans-serif');
      const gx = x0 + Math.max(84, Math.ceil(g.measureText(count).width) + 10), gw = x1 - gx - 4; g.fillStyle = 'rgba(255,255,255,0.14)'; g.beginPath(); g.roundRect(gx, y + 4, gw, 12, 6); g.fill();
      if (d.used) { g.fillStyle = d.used >= d.cap ? '#ff9a3c' : '#ffd24a'; g.beginPath(); g.roundRect(gx, y + 4, Math.max(12, gw * Math.min(1, d.used / d.cap)), 12, 6); g.fill(); }
      y += 28;
    }
    for (const l of text) { put(l, x0, y + 12, '#cfd6e0'); y += 17; }
    const colX = i => x1 - 58 - 64 - 6 - 26 - (1 - i) * 52;
    if (d.heads) { d.heads.forEach((h, i) => put(h, colX(i), y + 12, '#9aa7b8', '11px sans-serif', 'center')); y += 18; }
    y += 4; ui.list = { x: bx, y, w: bw, h: lh };
    if (!d.rows.length) put(d.empty, x0, y + 28, '#9aa7b8');
    g.save(); g.beginPath(); g.rect(bx, y, bw, lh); g.clip();
    d.rows.forEach((r, i) => {
      const ry = y + i * ROW - d.scroll; if (ry + ROW <= y || ry >= y + lh) return;
      if (i) { g.fillStyle = 'rgba(255,255,255,0.07)'; g.fillRect(x0, ry, bw - 32, 1); }
      let bxr = x1 - r.acts.reduce((n, a) => n + a[2] + 6, -6), xt = x0;
      if (r.icon || r.em) { xt += 44; const im = r.pic && picOf(r.pic); if (im) g.drawImage(im, x0 + 2, ry + 8, 32, 32); else if (r.icon && w.icons) FarmRig.icon(...r.icon, w.icons).draw(g, x0 + 18, ry + 24, 40); else put(r.em || '🛠', x0 + 18, ry + 32, '#f0eadb', '22px sans-serif', 'center'); }
      if (r.dyes) { xt += 44; r.dyes.forEach((c, i) => { g.fillStyle = '#' + c.toString(16).padStart(6, '0'); g.fillRect(x0 + 2 + i * 32 / r.dyes.length, ry + 9, 32 / r.dyes.length, 30); }); }
      const dim = r.have === 0, tw = (r.cols ? colX(0) - 24 : bxr - 8) - (r.cols ? xt : x0); g.font = font;
      const lab = r.cols ? wrapText(g, r.label, tw) : [r.label];
      if (r.sub) lab.push(r.sub);
      lab.slice(0, 2).forEach((l, k) => put(l, xt, ry + (lab.length > 1 ? 21 + k * 16 : 29), r.sub && k ? r.hot ? '#ffb45e' : '#9aa7b8' : dim ? '#8b93a0' : '#f0eadb', r.sub && k ? '12px sans-serif' : font));
      if (r.cols) r.cols.forEach((n, k) => put(n, colX(k), ry + 29, n ? '#f0eadb' : '#6b7280', 'bold 14px sans-serif', 'center'));
      for (const [mode, txt, bwid, col] of r.acts) {   // the touch target ends where the list does
        const t0 = Math.max(y, ry + 2), t1 = Math.min(y + lh, ry + 46); if (t1 > t0) ui.rects.push({ x: bxr, y: t0, w: bwid, h: t1 - t0, id: 'shop', row: r, mode });
        key(g, bxr, ry + 6, bwid, 36, txt, col); bxr += bwid + 6;
      }
    });
    g.restore(); y += lh;
    if (over) { const up = Math.round(d.scroll / ROW), down = Math.round((all - lh - d.scroll) / ROW); put([up ? '▲ ' + up + ' more' : '', down ? '▼ ' + down + ' more' : ''].filter(Boolean).join('   '), W / 2, y + 15, '#ffd98a', '12px sans-serif', 'center'); y += 20; }
    if (d.note) { put(d.note, x0, y + 16, d.used >= d.cap ? '#ff9a3c' : '#9aa7b8', '12px sans-serif'); y += 24; }
    if (d.foot && d.foot.length) { const fw = (bw - 32 + 6) / d.foot.length; d.foot.forEach((f, i) => button(g, { x: x0 + i * fw, y, w: fw - 6, h: 44, id: 'shop', row: {}, mode: f[0] }, f[1], f[2])); }
  }
  function drawDialog(g, s) {
    const W = CONFIG.W, H = CONFIG.H, d = w.dlg;
    const face = d.npc && (d.npc.portrait || art(d.npc.key)), im = face && face.naturalWidth ? face : null, bx = 12, bw = W - 24, cx = im ? bx + 70 : bx + 16, maxW = bw - (cx - bx) - 16;
    g.font = '13px sans-serif';
    if (d.look) markPlaces(g, d); if (d.shop) { drawList(g, d); if (d.look) ui.rects.push({ x: 0, y: 0, w: W, h: ui.panel.y, id: 'place' }); return; }
    if (d.ring) { const F = full(); g.fillStyle = 'rgba(8,8,13,0.66)'; g.fillRect(F.x, F.y, F.w, F.h); }
    const nLines = wrapText(g, d.text || '', maxW).length;
    const bh = Math.min(H - 100, Math.max(d.lines || d.choices ? 132 : 118, 62 + nLines * 17 + (d.ring ? 52 : 0)) + (d.choices ? d.choices.length * 48 : 0));
    const byy = H - 80 - bh;
    ui.rects.push({ x: 0, y: 0, w: W, h: H, id: 'dlg' }); ui.panel = { x: bx, y: byy, w: bw, h: bh };
    g.fillStyle = 'rgba(14,18,26,0.92)'; g.beginPath(); g.roundRect(bx, byy, bw, bh, 14); g.fill();
    g.strokeStyle = 'rgba(255,220,150,0.35)'; g.lineWidth = 1.5; g.stroke();
    if (im) { const k = 48 / Math.min(im.naturalWidth, im.naturalHeight), iw = im.naturalWidth * k; g.save(); g.beginPath(); g.arc(bx + 36, byy + 34, 24, 0, Math.PI * 2); g.clip(); g.drawImage(im, bx + 36 - iw / 2, byy + 8, iw, im.naturalHeight * k); g.restore(); }
    g.fillStyle = '#ffd98a'; g.font = 'bold 14px sans-serif'; g.textAlign = 'left'; g.fillText(d.name, cx, byy + 26);
    const text = (d.text || '').slice(0, Math.ceil(d.shown || 0));
    g.fillStyle = '#f0eadb'; g.font = '13px sans-serif';
    let ly = byy + 48;
    for (const line of wrapText(g, text, maxW)) { g.fillText(line, cx, ly); ly += 17; }
    if (d.ring) {
      drawRings(g, cx, byy + 48 + nLines * 17, bw - 32, d.ring);
      const big = hallOf(w) ? LandmarkRig.relic(w.key, picScale(), 150) : w.vault.pics && w.vault.pics.big; if (big) { big.draw(g, W / 2, byy - 96); g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.35; big.drawGlow(g, W / 2, byy - 96); g.restore(); }
    }
    if (d.choices && d.shown >= (d.text || '').length) {
      let cy = byy + bh - 8 - d.choices.length * 48;
      d.choices.forEach((c, i) => { button(g, { x: bx + 24, y: cy, w: bw - 48, h: 44, id: 'choice', i }, c[0], i === 0 ? '#ffd98a' : '#cfd6e0'); cy += 48; });
    } else if (!d.choices) { g.fillStyle = 'rgba(255,255,255,0.6)'; g.font = '12px sans-serif'; g.textAlign = 'right'; g.fillText(d.shown >= (d.text || '').length ? 'tap ▸' : '', bx + bw - 14, byy + bh - 10); }
  }
  const within = (r, x, y) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
  function hitUI(s, sx, sy) {
    if (!ui) return false;
    for (const r of ui.rects) {
      if (r.id === 'dlg') continue;
      if (within(r, sx, sy)) {
        if (r.id === 'tool') { if (tool === 'seeds' && r.tool === 'seeds') w.seedSel = (w.seedSel + 1) % w.def.crops.length; tool = r.tool; w.tip = null; sfx('ow_ui'); return true; }
        if (r.id === 'journal') { w.journal = w.journal ? null : { tab: 0 }; w.bigMap = false; sfx('ow_ui'); return true; }
        if (r.id === 'wrist') { WRIST.toggle(); return true; }
        if (r.id === 'mmap') { w.bigMap = true; sfx('ow_ui'); return true; }
        if (r.id === 'bigpanel') return true;
        if (r.id === 'bigmap') { w.bigMap = false; const tx = Math.floor((sx - r.ox) / r.sc), ty = Math.floor((sy - r.oy) / r.sc); if (!w.interior && inMap(tx, ty)) orderAction(w, s, { type: 'walk', x: (tx + 0.5) * T, y: (ty + 0.5) * T, goal: { tx, ty }, dark: !known(w, tx, ty) }); return true; }
        if (r.id === 'bigland') {
          w.bigMap = false; const u = (sx - r.ox) / r.sc * S2, v = (sy - r.oy) / r.sc * S2, X = u + v, Y = v - u, top = topOf(w), id = Object.keys(top.areas.maps).find(k => { const d = defOf(top, k); return visited(top, k) && X >= d.at[0] && Y >= d.at[1] && X < d.at[0] + d.w && Y < d.at[1] + d.h; });
          if (id) { const { at } = defOf(top, id); setOut(w, s, id, Math.floor(X - at[0]), Math.floor(Y - at[1])); } return true;
        }
        if (r.id === 'bigclose') { w.bigMap = false; return true; }
        if (r.id === 'jtab') { w.journal.tab = r.i; sfx('ow_ui'); return true; }
        if (r.id === 'jclose') { w.journal = null; return true; }
        if (r.run) { sfx('ow_ui'); r.run(); return true; }
        if (r.id === 'host') { sfx('ow_ui'); w.host.button[1](); return true; }
        if (r.id === 'house') { openHouse(w, s); return true; }
        if (r.id === 'place') { tapPlace(w, s, sx, sy); return true; }
        if (r.id === 'shop') { shopTap(w, s, r.row, r.mode); return true; }
        if (r.id === 'tab') { if (w.dlg.tab !== r.tab) { w.dlg.open(r.tab); w.dlg.shown = 999; } return true; }
        if (r.id === 'close') { w.dlg = null; return true; }
        if (r.id === 'choice') { const d = w.dlg; if (!d || !d.choices || !d.choices[r.i]) return true; w.dlg = null; const fn = d.choices[r.i][1]; if (fn) fn(); return true; }
      }
    }
    if (w.dlg) { if (!(w.dlg.shop && ui.panel && within(ui.panel, sx, sy))) advanceDialog(w, s); return true; }   // a near miss inside a list must not close it
    return false;
  }

  // ── pointer: press comes via tap() (logical coords); drag/up are ours ─
  // HUD, dialogs and maps react on the press. A press on the world only records where
  // it landed; it acts when lifted (tap) or once the finger has rested HOLD seconds
  // (so a pointerup iOS never delivers still acts), and never once it became a drag.
  // In a scrolling list the press waits too: dragging scrolls, lifting presses the button,
  // and resting on Load or Unload repeats it.
  function press(sx, sy, s) {
    const at = screenToWorld(sx, sy), tx = Math.floor(at.x / T), ty = Math.floor(at.y / T);
    const bed = !w.hold && !!w.farmable && inMap(tx, ty) && w.ground[idx(tx, ty)] === G.SOIL && (tool !== 'hand' || takes(w, idx(tx, ty), handJob(w, idx(tx, ty))));   // a drag from here works beds; from anywhere else it steers
    ptr = null; if (fingers.size > 1) return; landWork(w); if (w.scene) { endScene(); return; } if (w.vault && w.vault.end != null) return;
    if ((w.build || w.dlg && w.dlg.shop) && ui && ui.list && within(ui.list, sx, sy)) { ptr = { pid: null, list: (w.build || w.dlg).scroll || 0, x: sx, y: sy, s, still: 0, moved: false, fired: false }; return; }
    if (hitUI(s, sx, sy)) return;
    if (w.build) { if (!ui || !ui.panel || !within(ui.panel, sx, sy)) ptr = { pid: null, x: sx, y: sy, wx: at.x, wy: at.y, s, moved: false, fired: false, hand: grip(tx, ty) }; return; }
    if (w.dlg) { advanceDialog(w, s); return; }   // dialog open but no HUD geometry yet (first frame / headless)
    if (w.journal || w.fade > 0.5 || touchPlay(at.seen ? at.seen.x : at.x, at.seen ? at.seen.y : at.y)) return;
    ptr = { pid: null, bed, x: sx, y: sy, wx: at.x, wy: at.y, seen: at.seen, s, dx: 0, dy: 0, restX: 0, restY: 0, still: 0, moved: false, fired: false };
  }
  function drag(dx, dy) {   // finger offset from the press, logical px
    if (!ptr) return;
    const L = Math.hypot(dx, dy) || 1, m = Math.min(1, L / 40);
    if (ptr.list != null) { if (L > DRAG) ptr.moved = true; if (ptr.moved && (w.build || w.dlg)) (w.build || w.dlg).scroll = ptr.list - dy; return; }
    if (ptr.hand) { if (L > DRAG) ptr.moved = true; if (ptr.moved) ptr.hand(dx, dy); return; }
    if (Math.hypot(dx - ptr.restX, dy - ptr.restY) > 4) { ptr.restX = dx; ptr.restY = dy; ptr.still = 0; }   // still travelling: a slow drag is not a hold
    const p = w.player;
    if (!ptr.moved && L > DRAG) {
      ptr.moved = true;
      if (ptr.bed) { ptr.stroke = TOOLS[tool]; landWork(w); if (!p.queue) { p.path = p.act = null; p.queue = []; } }   // a second stroke joins the first
      else { p.path = p.act = p.queue = null; landWork(w); p.swing = null; }
    }
    if (ptr.stroke) { ptr.ox = dx; ptr.oy = dy; if (p.queue) { const at = screenToWorld(ptr.x + dx, ptr.y + dy); crossBeds(w, at.x, at.y); } return; }
    if (ptr.moved) { ptr.dx = dx / L * m; ptr.dy = dy / L * m; }
  }
  const steering = () => !!ptr && ptr.moved && ptr.list == null && !ptr.stroke && !ptr.hand;
  function release() { const q = ptr; ptr = null; if (q && !q.moved && !q.fired) { if (q.list != null) hitUI(q.s, q.x, q.y); else firePress(q); } }
  function firePress(q) {
    q.fired = true; if (q.hand) return point(q.wx, q.wy); landWork(w); if (w.hold && !w.dlg) { const x = Math.floor(q.wx / T), y = Math.floor(q.wy / T); if (x > 1 && y > 1 && x < MW - 2 && y < MH - 2) w.hold.i = idx(x, y); return; }
    if (!w.dlg && !w.journal && !w.bigMap && w.fade <= 0.5) orderAction(w, q.s, actionFor(w, q.s, q.wx, q.wy, pickEntity(w, q.wx, q.wy, q.seen)));
  }
  function tapAt(sx, sy, s) { press(sx, sy, s); release(); }
  function wireListeners() {
    if (listeners || typeof window === 'undefined') return; listeners = true;
    const scale = () => { const c = document.getElementById('game'); const r = c ? c.getBoundingClientRect() : null; return r && r.width ? full().w / r.width : 1; };
    // Two fingers on open land and in a hall set how close it is seen, while it is played: not under a tab of the station. They are counted before the press comes in, so the second one never taps.
    const between = () => { const [a, b] = fingers.values(); return Math.max(20, Math.hypot(a[0] - b[0], a[1] - b[1])); }, lift = e => { fingers.delete(e.pointerId); if (pinch) input.zoomEdge = 0; pinch = null; };
    window.addEventListener('pointerdown', e => { if (e.isPrimary) fingers.clear(); fingers.set(e.pointerId, [e.clientX, e.clientY]); pinch = fingers.size === 2 && zooms() && performance.now() - began < AWAY && !w.dlg && !w.journal && !w.bigMap ? { from: between(), was: closer(w.room.plan) } : null; }, true);
    window.addEventListener('pointermove', e => { if (!fingers.has(e.pointerId)) return; fingers.set(e.pointerId, [e.clientX, e.clientY]); if (pinch && zooms()) setCloser(pinch.was * between() / pinch.from); }, { passive: true });
    window.addEventListener('pointerup', lift, true); window.addEventListener('pointercancel', lift, true);
    window.addEventListener('pointermove', e => { if (ptr && w && ptr.pid === e.pointerId) { const k = scale(); drag((e.clientX - ptr.cx) * k, (e.clientY - ptr.cy) * k); } }, { passive: true });
    window.addEventListener('pointerup', e => { if (ptr && w && ptr.pid === e.pointerId) release(); });
    window.addEventListener('pointercancel', e => { if (ptr && ptr.pid === e.pointerId) ptr = null; });
    window.addEventListener('pointerdown', e => {   // bubble phase: runs AFTER the canvas handler that calls press()
      if (!ptr) return;
      if (ptr.pid == null) { ptr.pid = e.pointerId; ptr.cx = e.clientX; ptr.cy = e.clientY; }
      else if (ptr.pid !== e.pointerId) { if (ptr.stroke) w.player.queue = null; ptr = null; }   // second finger = pinch, never steer or farm
    });
  }

  // ── tick ─────────────────────────────────────────────────────────────────
  function tick(dt, s) {
    if (!w) return; const t0 = performance.now(); if (t0 - began > AWAY && typeof input !== 'undefined') input.zoomEdge = 0; began = t0;   // the wheel turned elsewhere meanwhile
    dt = Math.min(dt, 0.05);
    const sv = w.sv, p = w.player;
    w.dayT += dt; tickWork(w, dt);
    if (rigged() && CharRig.revived() !== revived) { revived = CharRig.revived(); repaint(); }
    // fades
    const pace = dt * (w.swift ? SWIFT : w.host ? 6 : 1.6), turns = w.fadeDir > 0 && w.fade + pace >= 1;   // the tick in which one goes in does nothing else
    if (w.sculpt && rigged()) { if (!turns) sculptCast(); } else w.sculpt = false;
    if (w.sculpt && w.fadeDir < 0 && w.fade >= 1 && (w.held = (w.held || 0) + dt) < (w.host ? 0.15 : HOLD_FADE) && !(w.room && w.room.pics.r && (w.areas || w.room.b && !w.host && [...w.npcs.map(n => n.look), 'stool', 'lantern'].every(q => CharRig.ready(q))))) { /* still black */ }
    else if (w.fadeDir) { w.fade = clamp(w.fade + w.fadeDir * pace, 0, 1); if (w.fadeDir > 0 && w.fade >= 1) { w.fadeDir = 0; if (w.launching) { w.launching = false; notice(topOf(w), s); autosave(); s.onPlanet = false; s.docked = false; ptr = null; unloadWorld(); return; } if (w.jumping) { jump(s, w.jumping); return; } if (w.afterFade) { const f = w.afterFade; w.afterFade = null; f(); } } if (w.fadeDir < 0 && w.fade <= 0) { w.fadeDir = 0; w.swift = false; w.light = null; } }
    // inputs
    if (ptr && !_testing && typeof GAME !== 'undefined' && GAME.uiPointerHeld && !GAME.uiPointerHeld()) ptr = null;   // the up never reached us (the self-test's finger is not a real one)
    if (ptr && ptr.list != null) {
      const r = !ptr.moved && (ptr.still += dt) >= HOLD && ui && ui.rects.find(q => ['load', 'unload', 'store', 'take'].includes(q.mode) && within(q, ptr.x, ptr.y));
      if (r) { ptr.fired = true; ptr.still = HOLD - 0.08; hitUI(s, ptr.x, ptr.y); }
    } else if (ptr && !ptr.hand && !ptr.moved && !ptr.fired && (ptr.still += dt) >= HOLD) firePress(ptr);
    // typewriter runs on the clock, not on draw frames (120 Hz phones were 2× faster)
    if (w.dlg && w.dlg.text) w.dlg.shown = Math.min(w.dlg.text.length, (w.dlg.shown || 0) + dt * 48);
    if (w.play && w.play.free === false && (input.ax || input.ay) && !w.dlg) LandMarks.stop(w.play);
    w.near = w.dlg || w.build || w.scene || p.sit || w.play && !w.play.free || (w.vault && w.vault.end != null) ? null : nearest(w, s);
    if (typeof input !== 'undefined') {
      if (input.closeMenu) { input.closeMenu = false; if (w.build) w.build = null; else if (w.dlg) w.dlg = null; else if (w.journal) w.journal = null; else if (w.bigMap) w.bigMap = false; }
      if (input.dock) { input.dock = false; if (w.build) { /* its own buttons */ } else if (w.scene) endScene(); else if (w.vault && w.vault.end != null) { /* the ending plays */ } else if (w.dlg) { if (w.dlg.choices) { const d = w.dlg; if (d.shown >= (d.text || '').length) { w.dlg = null; const fn = d.choices[0][1]; if (fn) fn(); } } else if (w.dlg.ship) liftOff(w); else advanceDialog(w, s); } else if (w.play && !w.play.free) touchPlay(); else { landWork(w); const ne = w.near; if (ne && !isGone(w, ne)) orderAction(w, s, actionFor(w, s, ne.x, ne.y - 10)); } }
      if (input.zoomEdge && zooms()) { if (pinch) input.zoomEdge = 0; else if (w.dayT - notched > 0.05 || w.dayT < notched) { notch(input.zoomEdge); notched = w.dayT; input.zoomEdge = 0; } }
      else if (input.zoomEdge) { zoomTgt = clamp(zoomTgt * (input.zoomEdge > 0 ? 1.15 : 1 / 1.15), 0.75, 1.6); input.zoomEdge = 0; }
      input.mapToggle = false; input.landEdge = false;
    }
    const land = hallOf(w), wide = !!land && !!land.plan.gaze; if (wide || zooms()) { zoomTgt = zoomOf(land); if (isOpen() && land.pics.r) land.pics.r.fit(closer(land.plan) < 1 ? zoomTgt / land.plan.zoom : 1); }
    if (land && land.plan.hall && land.pics.r) land.pics.r = HallRig.room(land.plan.id, sharp(topOf(w).state)) || land.pics.r;   // made anew as fine as this view needs (station_walk.js)
    if (wide && isOpen() && land.pics.r && idle) land.pics.r.ahead(spare(2 * idle));
    cam.z += (zoomTgt - cam.z) * Math.min(1, dt * (wide && !cam.quick ? 3 : 8)); if (Math.abs(zoomTgt - cam.z) < 0.002) { cam.z = zoomTgt; cam.quick = false; }
    // time
    if (!w.host && !w.build && !w.dlg && !w.journal && !w.bigMap && !w.fadeDir && !w.scene && !(w.vault && w.vault.end != null)) { const t0 = sv.time, R = ruleOf(w); sv.time += w.lapse ? Math.min(LAPSE * dt, BEDTIME - t0) : dt / hourAt(t0); if (w.lapse && sv.time >= BEDTIME) { w.lapse = false; say('The lamps are lit.', '#ffd98a'); } if (R && t0 < R.noon && sv.time >= R.noon) noonDry(w); if (sv.time >= DAY_END) { sv.time = DAY_END - 0.01; if (!w.hail) { w.fade = 0; w.fadeDir = 1; w.fadeMsg = 'Midnight…'; w.afterFade = () => { newDay(w, false); w.fadeDir = -1; }; } } }
    (w.interior && !w.top ? mmSee : look)(w, Math.floor(p.x / T), Math.floor(p.y / T));
    // player movement
    let ax = 0, ay = 0, steered = false; const hall = hallOf(w);
    if (w.vault) tickVault(dt); if (w.scene) tickScene(dt);
    if (areaOf(w) && !w.interior && !w.dlg) tickPlay(dt, s);
    const show = w.scene || w.play && !w.play.free || (w.vault && w.vault.end != null);   // something to watch: the hero stands still and the clock waits
    if (!w.dlg && !w.build && !w.journal && w.fade < 0.6 && !show) {
      if (p.queue && !p.path && !p.act && !(p.swing && (p.swing.due || (p.swing.hit && p.swing.t < p.swing.m.row)))) nextBed(w, s);
      if (steering()) { ax = ptr.dx; ay = ptr.dy; steered = true; }
      else if (typeof input !== 'undefined' && (input.ax || input.ay) && !(p.axIgn != null && input.ax === p.axIgn && input.ay === p.ayIgn)) { ax = input.ax; ay = input.ay; steered = true; p.path = null; p.act = null; p.queue = null; p.axIgn = null; landWork(w); p.swing = null; }
      else if (p.path) {
        const tgt = p.path[0], a = p.act, m = a && moveOf(a);
        if (a && a.type === 'talk') { a.x = a.ent.x; a.y = a.ent.y; }   // they wander while you walk over
        if (p.swing && p.swing.a !== a) p.swing = null;   // walking off ends the follow-through
        // a spot on the ground is worked from its near side: stop where the tool reaches it
        // and talk from arm's length, not from inside the other person's tile
        if (a && (a.type === 'talk' ? reaches(p, a, BESIDE, SLIDE) : m && !a.ent ? reaches(p, a, m, SLIDE) : 2) <= 1) p.path = [];
        else if (tgt) {
          const dx = tgt.x - p.x, dy = tgt.y - p.y, L = Math.hypot(dx, dy);
          if (L < 6) { p.path.shift(); p.wpT = 0; p.wpD = null; }
          else { ax = dx / L; ay = dy / L;
            if (m && p.path.length === 1 && !refused(w, s, a) && Math.hypot(a.x - tgt.x, a.y - tgt.y) <= a.range) {   // wind up over the last steps
              const left = a.ent ? L - 6 : L * Math.max(0, 1 - 1 / reaches(p, a, m, SLIDE)), u = 1 - left / (p.pace * WIND);
              if (u > 0) { if (!p.swing) p.swing = newSwing(w, s, a); p.swing.u = Math.max(p.swing.u, u); }
            }
            if (p.wpD == null || L < p.wpD - 0.5) { p.wpD = L; p.wpT = 0; } else p.wpT = (p.wpT || 0) + dt; }
        }
        if (!p.path.length || p.wpT > 0.5) { p.path = null; p.wpT = 0; p.wpD = null; }   // reached, or no progress for half a second (wedged)
      }
      if (!p.path && p.act) {
        const a = p.act;
        if (Math.hypot(a.x - p.x, a.y - p.y) <= a.range) { p.act = null; startWork(w, s, a); }
        else if (!a.retried) { a.retried = true; p.path = [{ x: a.x, y: a.y }]; p.wpT = 0; p.wpD = null; }   // close the last gap head-on
        else { p.act = null; if (w.vault) say('The stones are in the way. Wait for the gap, then walk through.', '#cfd8ff', 3); }
      }
      // Holding the press on a node keeps swinging; lifting the finger (or dragging,
      // or any new order) stops it. A plain tap is exactly one hit; on one's own land (on) it is the whole job.
      if (p.work && (p.path || p.act || steered || !p.work.on && (!ptr || !ptr.fired || ptr.moved))) p.work = null;
      else if (p.work) {
        const wk = p.work; wk.t -= dt;
        if (wk.t <= 0) { const e = wk.a.ent; if (isGone(w, e) || Math.hypot(e.x - p.x, e.y - p.y) > wk.a.range + 8) p.work = null; else { wk.t = WORK_GAP; faceToward(p, e.x, e.y); if (p.swing) p.swing.t = 0; doAction(w, s, wk.a); } }
      }
    }
    if (p.sit) tickSeat(dt, steered);
    if (areaOf(w)) { if (w.trip && (steered || !p.path && !w.fadeDir)) w.trip = null; tickWays(steered, tickDoors(dt, steered)); }
    if (w.room && !w.fadeDir && !w.dlg && (w.room.plan.door ? p.y > w.room.y + w.room.plan.h * T + 10 : w.room.b && !w.host && w.room.plan.way(Math.floor((p.x - w.room.x) / T), Math.floor((p.y - w.room.y) / T)))) leaveInterior(w);   // out through the door
    if (indoors(w) && !w.host && w.room.plan.turned && isDark(w) !== w.room.dark) relight(w);
    // settle into reach while the tool is already moving (a small step, legs only)
    const job = p.swing && (p.swing.due || p.swing.hit) ? p.swing : null;
    if (job && job.step > 0 && !ax && !ay) {
      const n = reaches(p, job.a, job.m, SLIDE), L = Math.hypot(job.a.x - p.x, job.a.y - p.y);
      if (n > 1 && L > 1) { ax = (job.a.x - p.x) / L; ay = (job.a.y - p.y) / L; } else job.step = 0;
    }
    if (hall && steered) [ax, ay] = hall.plan.view.steer(ax, ay);   // a push goes where it points on the screen
    if (typeof input !== 'undefined' && !input.ax && !input.ay) p.axIgn = null;   // stick released → next press steers again
    // Ease the heading toward the command so waypoint turns arc instead of snapping.
    { const Lc = Math.hypot(ax, ay); if (Lc > 1) { ax /= Lc; ay /= Lc; } }
    const ek = Math.min(1, dt * 14);
    p.vx = (p.vx || 0) + (ax - (p.vx || 0)) * ek; p.vy = (p.vy || 0) + (ay - (p.vy || 0)) * ek;
    if (!ax && !ay && Math.hypot(p.vx, p.vy) < 0.05) { p.vx = 0; p.vy = 0; } if (areaOf(w)) tickRule(dt);
    const L = Math.hypot(p.vx, p.vy);
    const brisk = hall && hall.plan.pace, way = brisk && !steered && p.path ? p.path.reduce((d, q, i, a) => d + Math.hypot(q.x - (i ? a[i - 1] : p).x, q.y - (i ? a[i - 1] : p).y), 0) : 0;
    p.push = steered && Math.hypot(ax, ay) > 0.95 ? (p.push || 0) + dt : 0; p.pace += (WALK * (sv.flags.fed === sv.day ? 1.2 : 1) * (brisk ? brisk * (p.push > RUN_IN || way > (p.pace > WALK * brisk * 1.1 ? 1.5 : RUN_WAY) * T ? RUN : 1) : 1) - p.pace) * (brisk ? Math.min(1, dt * 6) : 1);
    const spd = p.pace;
    const ox = p.x, oy = p.y;
    if (L > 0.05) {
      moveBody(w, p, p.vx * spd * dt, p.vy * spd * dt); p.headTo = Math.atan2(p.vy, p.vx);
      // Facing only flips once the other axis clearly dominates (no e/s thrash on diagonals).
      const hx = Math.abs(p.vx), hy = Math.abs(p.vy), horiz = p.dir === 'e' || p.dir === 'w';
      if (horiz ? hy > hx * 1.4 : hx > hy * 1.4) p.dir = hx > hy ? (p.vx > 0 ? 'e' : 'w') : (p.vy > 0 ? 's' : 'n');
      else if (horiz && hx > 0.05 && (p.vx > 0) !== (p.dir === 'e')) p.dir = p.vx > 0 ? 'e' : 'w';
      else if (!horiz && hy > 0.05 && (p.vy > 0) !== (p.dir === 's')) p.dir = p.vy > 0 ? 's' : 'n';
    }
    // The walk runs on ground really covered: a wall stops the legs, and every walk
    // starts on frame 1. `heading` (radians, unwrapped, 0 = east, + = south) and
    // `speed` (px/s, ~50 ms smoothing) are the rig's inputs; `dir` only picks a sprite.
    const moved = Math.hypot(p.x - ox, p.y - oy);
    if (job) job.step -= Math.max(moved, spd * dt * 0.8);   // blocked: give up soon
    if (p.swing && (job || p.swing.u > 0.4)) faceToward(p, p.swing.a.x, p.swing.a.y);
    if (dt > 0) p.speed += ((w.ruled && w.ruled.glide ? 0 : moved) / dt - p.speed) * Math.min(1, dt * 20);
    p.heading += Math.atan2(Math.sin(p.headTo - p.heading), Math.cos(p.headTo - p.heading)) * Math.min(1, dt * 16);
    if (w.play && w.play.moving) p.speed = 80; p.walking = p.speed > 8;
    if (!p.walking) { p.gait = 0; p.foot = null; if (!moved) p.speed = 0; }
    else {
      p.gait += moved;
      const foot = p.fig && rigged() ? Math.floor(p.fig.c.p * 2) : Math.floor(p.gait / STRIDE * 2), fell = p.foot != null && foot !== p.foot; p.foot = foot;
      if (fell) {   // footfall (the rig's own feet when it is drawing): print, dust and sound keyed to the ground
        const gt = w.ground[idx(Math.floor(p.x / T), Math.floor(p.y / T))];
        const dusty = GFAM[gt] === 1 || GFAM[gt] === 3;
        if (w.life) { const q = drawnAt(p), hall = hallOf(w); w.life.foot(q.x, q.y, hall ? hall.plan.view.facing(p.heading) : p.heading, foot & 1 ? 1 : -1); }
        sfx(dusty ? 'ow_step_dirt' : 'ow_step_grass');
      }
    }
    if (p.jolt > 0) p.jolt -= dt;
    if (p.punch > 0) p.punch -= dt;
    // camera look-ahead + decaying hit shake
    const [vx, vy] = hall ? hall.plan.view.step(p.vx, p.vy) : [p.vx, p.vy];
    if (p.walking) { w.lookX = (w.lookX || 0) + ((vx * 26) - (w.lookX || 0)) * Math.min(1, dt * 2); w.lookY = (w.lookY || 0) + ((vy * (hall ? 13 : 20)) - (w.lookY || 0)) * Math.min(1, dt * 2); }
    else { w.lookX = (w.lookX || 0) * (1 - Math.min(1, dt * 2)); w.lookY = (w.lookY || 0) * (1 - Math.min(1, dt * 2)); }
    if (cam.shake > 0) cam.shake = Math.max(0, cam.shake - dt * 14);
    if (!w.host) tickAmbient(dt);
    // NPCs
    if (w.hail) tickHail(w, dt); for (const n of w.npcs) tickNPC(n, dt);
    if (w.animals) for (const n of w.animals) tickAnimal(n, dt);
    veilModels(dt);
    for (const f of floats) { f.life -= dt; f.y -= 28 * dt; }
    floats = floats.filter(f => f.life > 0);
    if (w.card) { w.card.t -= dt; if (w.card.t <= 0) w.card = null; }
    if (w.tip && (w.tip.t -= dt) <= 0) w.tip = null;
    // chimney smoke
    w.smokeT = (w.smokeT || 0) - dt;
    if (w.smokeT <= 0 && !w.interior && !w.room) { w.smokeT = 0.35; for (const b of [w.byId.farmhouse, w.byId.cantina, ...(w.marks || []).filter(e => e.pic && Math.hypot(e.x - p.x, e.y - p.y) < 14 * T)]) { if (b) for (const q of b.pic ? b.pic.smoke : [{ x: b.w * 0.28, y: -b.w * 0.95 }]) parts.push({ x: b.x + q.x, y: b.y + q.y, vx: 6 + Math.random() * 8, vy: -14, life: 2.4, col: 'rgba(235,235,240,0.45)', smoke: true }); } }
    for (const id of Object.keys(hitFx)) { hitFx[id] -= dt; if (hitFx[id] <= 0) delete hitFx[id]; }
    for (let i = parts.length - 1; i >= 0; i--) { const q = parts[i]; q.life -= dt; q.x += q.vx * dt; q.y += q.vy * dt; if (!q.smoke) q.vy += 300 * dt; if (q.life <= 0) parts.splice(i, 1); }
    if (tapMark) { tapMark.t -= dt; if (tapMark.t <= 0) tapMark = null; }
    // camera follow (clamped to the map)
    const W = CONFIG.W, H = CONFIG.H, z = cam.z, e = w.fill ? { l: 0, t: 0, r: 0, b: 0 } : CONFIG.EDGE;   // around a hall or a room there is only its plain fill, so it keeps to the safe area
    const x0 = (W / 2 + e.l) / z, x1 = MW * T - (W / 2 + e.r) / z, y0 = (H / 2 + e.t) / z, y1 = MH * T - (H / 2 + e.b) / z;   // the camera stops where the canvas meets the edge of the map
    const hold = (v, lo, hi, size) => hi < lo ? size / 2 : clamp(v, lo, hi), aim = w.vault ? { x: w.vault.end != null ? w.vault.x : p.x, y: w.vault.y - 50 + (p.y - w.vault.y) * 0.15 } : p;   // the hall fits the screen from wall to door
    const cx = w.room ? roomCamX(w.lookX) : hold(aim.x + (w.lookX || 0), x0, x1, MW * T), cy = w.room ? roomCam() : hold(aim.y - 20 + (w.lookY || 0), y0, y1, MH * T);
    if (ptr && ptr.stroke) {   // hold the view still under the finger; slide it when the finger nears an edge it was drawn towards
      const fx = ptr.x + ptr.ox, fy = ptr.y + ptr.oy, slide = (f, o, lo, hi) => f < lo && o < -60 ? -1 : f > hi && o > 60 ? 1 : 0, mx = W / 2 / z, my = H / 2 / z;
      const q = drawnAt(p), S = hall && hall.plan.sight, lim = hall ? [hall.x + S.x0 + mx, hall.x + S.x1 - mx, hall.y + S.y0 + my, hall.y + S.y1 - my] : [x0, x1, y0, y1];
      cam.x = clamp(clamp(cam.x + slide(fx, ptr.ox, 48, W - 48) * WALK * dt, q.x - mx + 40, q.x + mx - 40), lim[0], lim[1]);
      cam.y = clamp(clamp(cam.y + slide(fy, ptr.oy, 150, H - 130) * WALK * dt, q.y - my + 100, q.y + my - 100), lim[2], lim[3]);
      if (p.queue) { const at = screenToWorld(fx, fy); crossBeds(w, at.x, at.y); }
    } else { const k = Math.min(1, dt * 6); cam.x += (cx - cam.x) * k; cam.y += (cy - cam.y) * k; if (hall && hall.plan.hall && z !== zoomTgt) Object.assign(cam, heldIn(hall, cam.x, cam.y)); }   // going farther off never shows what lies past a hall
    w.calm = !!hall && isCalm(p, cx - cam.x, cy - cam.y);
    if (w.life) {
      const lit = hall && w.room.pics.r; if (lit && w.life.lit !== lit) { w.life.lit = lit; w.life.lamps.length = 0; lit.pools({ x: -1e6, y: -1e6, w: 2e6, h: 2e6 }, (x, y) => w.life.lamps.push({ x, y, h: 0 })); }
      for (const f of w.folk) { const q = drawnAt(f.who); f.x = f.who.in ? -1e4 : q.x; f.y = q.y; f.dir = hall ? hall.plan.view.facing(f.who.heading) : f.who.heading; }
      w.life.weather = w.sv.weather; w.life.step(dt, ...inSight(), w.folk, nightAlpha(w.sv.time) / 0.62);
    }
    // contextual hint
    const ne = w.near; w.hint = w.play && !w.play.free ? w.play.row.hint : ne ? plateText(w, ne).replace(' · ', ': ') + (TOUCH && TOUCH.matches ? '  (tap)' : '  (tap or E)') : null;
  }
  let _amb = { bird: 1.5, cricket: 2, wind: 3, rain: 0 };
  function tickAmbient(dt) {
    const t = w.sv.time, night = t < 6 || t >= 20, wx = w.sv.weather, D = w.def;
    for (const k of Object.keys(_amb)) _amb[k] -= dt;
    if (wx === 'rain') { if (_amb.rain <= 0) { _amb.rain = 0.9; sfx('ow_rain'); } }
    else if (wx === 'sand') { if (_amb.rain <= 0) { _amb.rain = 1.6; sfx('ow_wind'); } }
    else if (!night && D.ambientDay && _amb.bird <= 0) { _amb.bird = 2 + Math.random() * 5; sfx(D.ambientDay); }
    if (night && wx === 'clear' && D.ambientNight && _amb.cricket <= 0) { _amb.cricket = 2.5 + Math.random() * 5; sfx(D.ambientNight); }
    if (_amb.wind <= 0) { _amb.wind = 5 + Math.random() * 7; sfx('ow_wind'); }
  }
  function faceToward(p, x, y) { const dx = x - p.x, dy = y - p.y; if (Math.hypot(dx, dy) < 6) return; p.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'e' : 'w') : (dy > 0 ? 's' : 'n'); p.headTo = Math.atan2(dy, dx); }
  // From one place of their round to the next: there they turn to their work for a while.
  function nextRound(n, dt) {
    if ((n.wait -= dt) > 0) return; n.leg = ((n.leg | 0) + 1) % n.rounds.length; const [x, y, act, turn] = n.rounds[n.leg]; n.wait = 4 + Math.random() * 6; n.act = act; n.face = turn;
    n.path = findPath(w, Math.floor(n.x / T), Math.floor(n.y / T), x + RX, y + RY, n.x, n.y);
  }
  function tickNPC(n, dt) {
    const p = w.player, near = Math.hypot(p.x - n.x, p.y - n.y) < T * 2.2, home = w.host || indoors(w) || (w.hail && w.hail.n === n) ? null : goesIn(w, n);
    if (n.in) { if (n.in !== home && (n.wait -= dt) <= 0) n.in = null; return; }   // steps out of the door he stands at
    n.mood = (n.mood || 0) - dt;
    if (n.mood < -8 - Math.random() * 10 && !near) n.mood = 2.2;   // a passing thought
    const toHero = () => { n.heading = Math.atan2(p.y - n.y, p.x - n.x); };
    if (n.talkT > 0 || talksTo(n)) { n.talkT -= dt; n.path = null; n.walking = false; toHero(); return; }
    if (near && !n.path && !(home && isLate(w, n))) { toHero(); n.wait = Math.max(n.wait, 1.5); }
    if ((w.host || indoors(w)) && !(n.path && n.path.length)) { n.walking = false; if (!near) n.heading = n.face; if (n.rounds) nextRound(n, dt); return; }
    if (n.path && n.path.length) {
      const t = n.path[0], dx = t.x - n.x, dy = t.y - n.y, L = Math.hypot(dx, dy);
      if (L < 4) { n.path.shift(); n.wpT = 0; n.wpD = null; }
      else { n.x += dx / L * NPC_WALK * dt; n.y += dy / L * NPC_WALK * dt; n.heading = Math.atan2(dy, dx); if (n.wpD == null || L < n.wpD - 0.5) { n.wpD = L; n.wpT = 0; } else n.wpT = (n.wpT || 0) + dt; }
      if (n.wpT > 1) { n.path = null; n.wpT = 0; n.wpD = null; }
      n.walking = true; n.anim = (n.anim || 0) + dt; return;
    }
    n.walking = false; n.wait -= dt;
    if (home) {   // to the door, and in; whoever cannot get there in three tries is let in all the same
      const [bx, by] = goalOf(w, home); if (Math.hypot(n.x - (bx + 0.5) * T, n.y - (by + 0.5) * T) < T || n.tries > 2) return goIn(w, n, home);
      if (n.wait <= 0) { n.tries = (n.tries | 0) + 1; n.wait = 2; const path = findPath(w, Math.floor(n.x / T), Math.floor(n.y / T), bx, by, n.x, n.y); if (path && path.length) n.path = path; } return;
    }
    if (n.wait <= 0) {
      n.wait = 4 + Math.random() * 9;
      const sp = n.def.spots[Math.floor(Math.random() * n.def.spots.length)];
      const tx = sp[0] + Math.floor(Math.random() * 3) - 1, ty = sp[1] + Math.floor(Math.random() * 3) - 1;
      const path = findPath(w, Math.floor(n.x / T), Math.floor(n.y / T), tx, ty, n.x, n.y);
      if (path && path.length) n.path = path;
    }
  }

  // Free the baked chunks / patterns / pack / rig buffers when leaving (≈26 MB of canvases).
  function unloadWorld() {
    LandRig.forget(); landWork(w); dropCast(); lamps = null; w.rig = null; for (const e of w.E) e.pic = null; if (typeof BldgRig !== 'undefined') BldgRig.forget();
    chunks = null; pats = {}; parts = []; floats = []; rain = null; hitFx = {};
    if (typeof ART !== 'undefined' && ART.dropSurfacePacks && !(typeof HEADLESS !== 'undefined' && HEADLESS)) { try { ART.dropSurfacePacks(); } catch (e) { /* soft */ } }
  }
  // ── entry points ─────────────────────────────────────────────────────────
  // Landing as the game asks for it. Open land has no other pictures than those of the rig: where it cannot draw, a card says so.
  function landOrSay(s, key) { if (LandAreas.WORLDS[normKey(key)] && !HEADLESS && !RoomRig.available()) document.getElementById('noLandPanel').classList.add('show'); else land(s, key); }
  const SCAR = 0.1;   // damage that still shows on the pad until morning (world.scar), though hull and tank are full at once
  // gate: he comes out of the jump gate there, not out of the ship.
  function land(s, key, gate) {
    key = normKey(key); if (!WORLD_DEFS[key]) key = 'mira';
    const D = WORLD_DEFS[key];
    MW = (PLANS[key] || PLANS.mira).size[0]; MH = (PLANS[key] || PLANS.mira).size[1];   // ensureSave validates tile indices against this world's grid
    if (typeof ART !== 'undefined' && ART.loadPack) ART.loadPack(D.set);
    s.seedBag = s.seedBag || {}; s.planetCargo = s.planetCargo || {};
    if (s.credits == null) s.credits = 0;
    const sv = ensureSave(s, key);
    const worn = s.hp && s.hp.hullMax ? (s.hp.hull + s.hp.armor) / (s.hp.hullMax + s.hp.armorMax) : 1, first = !sv.flags.welcomed;   // before the crew has mended her
    if (first) { sv.flags.welcomed = 1; for (const k of D.crops.slice(0, 2)) s.seedBag[k] = Math.max(s.seedBag[k] | 0, 3); say('Touchdown on ' + D.name + '. Your home is up the lane.', '#9fd36a', 3.5); }
    if (s.hp) { s.hp.shield = s.hp.shieldMax; s.hp.armor = s.hp.armorMax; s.hp.hull = s.hp.hullMax; }
    if (s.fuelMax) s.fuel = s.fuelMax;
    dropCast(); w = buildWorld(key, sv); w.state = s; openMap(w);
    if (rigged()) { CharRig.keep([CharRig.LOOKS.hero, ...w.npcs.map(n => n.look)]); if (!LandAreas.WORLDS[key]) buildPics(w, surfaceJobs); else HallLight.unroll(); }   // the last world's people go
    w.scar = worn < 1 - SCAR ? 1 - worn : 0; openAreas(w);
    sv.events = Array.isArray(sv.events) ? sv.events.filter(ev => ev && SITES[ev.type] && inMap(ev.tx, ev.ty) && ev.until > sv.day && clearEvent(w, ev)) : [];
    for (const ev of sv.events) spawnEvent(w, ev); if (areaOf(w) && sv.events.length) rebuildSolid(w); welcomeHelp(w); notice(w, s, worn); const ring = gate && gateHere(w);
    if (ring) { const [x, y] = doorOf(ring), p = w.player; Object.assign(p, { x: (x + 0.5) * T, y: (y + 0.5) * T }); p.heading = p.headTo = Math.PI / 2; see(w, x, y, SIGHT); w.light = gateCol(key); } else comeOver(w, first);   // the dock hand is at the pad
    if (areaOf(w)) paintLand(w); else if (rigged() && LandAreas.WORLDS[key]) buildPics(w, surfaceJobs);
    s.onPlanet = true; s.currentPlanetName = key;   // only once the world exists
    // Space flight (tap-fly / hold-to-aim) leaves its last thrust vector in the
    // shared input axes; on the surface that read as "manual steering" and
    // cancelled every tap. Landing starts from a clean stick.
    if (typeof input !== 'undefined') { input.ax = input.ay = 0; input.dock = input.closeMenu = input.mapToggle = input.landEdge = false; }
    s.tapFlyDest = null;
    chunks = null; pats = {}; parts = []; floats = []; rain = null; hitFx = {}; tapMark = null; tool = 'hand'; ptr = null; ui = null; cam.shake = 0; w.staticSorted = null;
    w.card = { text: D.name, sub: sv.weather !== 'clear' ? D.weather.sub : 'Day ' + sv.day, t: 3.2 };
    cam.z = zoomTgt = 1; cam.x = w.player.x; cam.y = w.player.y - 20; if (areaOf(w)) { cam.z = zoomTgt = zoomOf(w.room); cam.x = roomCamX(0); cam.y = roomCam(); }
    w.fade = 1; w.fadeDir = -1; w.fadeMsg = '';
    wireListeners();
  }

  // selfTest: other modules' functions replaced for a while. Returns the way back.
  function swapIn(list) { const old = list.map(([o, f]) => [o, Object.fromEntries(Object.keys(f).map(k => [k, o[k]]))]); for (const [o, f] of list) Object.assign(o, f); return () => { for (const [o, f] of old) Object.assign(o, f); }; }
  // selfTest: a phone with a notch, and pictures lost with the graphics process. Draws into a recorder that keeps the transform.
  function testScreen(ck) {
    const { W, H, EDGE } = CONFIG, bare = typeof document === 'undefined', q = { onPlanet: false, credits: 9999, seedBag: {}, planetCargo: {} }, near_ = (a, b) => Math.abs(a - b) < 0.01;
    const recorder = m => { let st = []; const calls = [], o = { calls, canvas: { width: 0, height: 0 }, save: () => st.push([...m]), restore: () => { m = st.pop() || m; }, translate: (x, y) => { m[2] += x * m[0]; m[3] += y * m[1]; }, scale: (x, y) => { m[0] *= x; m[1] *= y; }, setTransform: (a, b, c, d, e, f) => { m = [a, d, e, f]; }, getTransform: () => ({ a: m[0], d: m[1], e: m[2], f: m[3] }), measureText: t => ({ width: String(t).length * 7 }), createRadialGradient: () => ({ addColorStop() {} }), createLinearGradient: () => ({ addColorStop() {} }) };
      return new Proxy(o, { get: (o, k) => k in o ? o[k] : (...a) => { calls.push([k, m[0], m[1], m[2], m[3], ...a]); }, set: (o, k, v) => { if (k !== 'canvas') o[k] = v; return true; } }); };
    if (bare) globalThis.document = { createElement: () => { const cv = { width: 0, height: 0 }, g = recorder([1, 1, 0, 0]); g.createImageData = (a, b) => ({ data: new Uint8ClampedArray(a * b * 4) }); cv.getContext = () => g; return cv; }, getElementById: () => ({ width: 780 }) };
    try {
      Object.assign(CONFIG, { W: 390, H: 762, EDGE: { l: 7, r: 11, t: 55, b: 30 } }); land(q, 'mira'); w.fade = w.fadeDir = 0; const p = w.player, K = [2.2, 2.3, 7 * 2.2, 55 * 2.3], big = [408 * 2.2, 847 * 2.3];   // the canvas, device px
      const frame = () => { const g = recorder([...K]); g.canvas.width = big[0]; g.canvas.height = big[1]; draw(g, q); return g.calls; }, at = (c, x, y, wd, h) => [c[1] * x + c[3], c[2] * y + c[4], c[1] * wd, c[2] * h];
      const floods = calls => calls.filter(c => c[0] === 'fillRect').map(c => at(c, ...c.slice(5))).filter(r => r[2] > big[0] * 0.8 && r[3] > big[1] * 0.8), whole = r => near_(r[0], 0) && near_(r[1], 0) && near_(r[2], big[0]) && near_(r[3], big[1]);
      w.sv.time = 23; w.sv.weather = 'rain'; w.fade = 0.5; w.card = null; { const f = floods(frame()); ck(f.length === 5 && f.every(whole), 'ground colour, weather, night, vignette and fade reach under the notch (' + f.length + ')'); } w.fade = 0;
      const covered = calls => { const r = calls.filter(c => c[0] === 'drawImage' && chunks.some(k => k.cv === c[5])).map(c => at(c, c[6], c[7], CS * T + 2, CS * T + 2)); return [1, big[0] / 2, big[0] - 1].every(x => [1, big[1] / 3, big[1] - 1].every(y => r.some(b => x >= b[0] && x <= b[0] + b[2] && y >= b[1] && y <= b[1] + b[3]))); };
      let bald = 0; for (const x of [0.03, 0.2, 0.43, 0.6, 0.97]) for (let y = 0.03; y < 1; y += 0.047) { p.x = x * MW * T; p.y = y * MH * T; cam.x = p.x; cam.y = p.y; for (let n = 0; n < 80; n++) tick(0.05, q); if (!covered(frame())) bald++; } ck(!bald, 'there is ground under the notch and the home bar everywhere (' + bald + ' bald views)');
      { const e = w.byId.farmhouse, was = e.pic, seen = {}, spot = g => { const m = g.getTransform(); return [m.a, m.d, m.e, m.f]; }; e.veil = 1; e.pic = { box: { x: -90, y: -170, w: 180, h: 175 }, fh: 2, smoke: [], draw: g => { seen.day = seen.day || spot(g); }, drawGlow: g => { seen.glow = spot(g); } };
        cam.x = e.x; cam.y = e.y; w.sv.time = 23; frame(); ck(seen.glow && seen.day.every((v, i) => near_(v, seen.glow[i])), 'lit windows sit on their house (' + seen.day + ' / ' + seen.glow + ')'); e.pic = was; }
      // the plot price over what grows there and clear of the minimap; a bed's mark behind the hero; the clue in the vault; the journal's target
      w.sv.time = 12; w.sv.weather = 'clear'; { const pl = w.plots.find(q => q.kind === 'homestead'), [x0, y0, x1, y1] = pl.r, z = cam.z, price = () => { const c = frame(), i = c.findIndex(q => q[0] === 'fillText' && / · deed /.test(q[5])); return [c, i, at(c[i], c[i][6], c[i][7], 0, 0)]; };
        cam.x = (x0 + x1 + 1) / 2 * T; cam.y = y1 * T; { p.x = cam.x; p.y = cam.y; const [c, i] = price(); ck(i > c.findLastIndex(q => q[0] === 'roundRect' && q[5] === -14), 'the price of a deed is drawn over what stands on its land'); } }
      { const i = +Object.keys(w.sv.crops).find(k => ripe(w.sv.crops[k])), order = () => { const c = frame(); return [c.findIndex(q => q[0] === 'arc' && q[7] === 8 && q[5] === (i % MW + 0.5) * T + 15), c.findIndex(q => q[0] === 'roundRect' && q[5] === -14)]; };
        p.x = (i % MW + 0.5) * T; p.y = (((i / MW) | 0) + 0.8) * T; cam.x = p.x; cam.y = p.y; p.path = null; const [mark, hero] = order(); ck(mark >= 0 && hero > mark, 'a bed\'s mark is behind the hero (' + mark + ', ' + hero + ')'); }
      frame(); { const j = ui.rects.find(r => r.id === 'journal'); ck(j.h >= 44 && j.y >= 0 && j.y + j.h <= MM.y, 'a full touch target for the journal, off the minimap'); }
      { w.dlg = null; openChest(w, q); w.dlg.used = w.dlg.cap = 120; const c = frame(), t = c.find(r => r[0] === 'fillText' && r[5] === 'Chest 120/120'), bar = c.find((r, i) => i > c.indexOf(t) && r[0] === 'roundRect'); ck(bar[5] >= t[6] + 13 * 7, 'the chest count is clear of its bar'); w.dlg = null; }
      ck(GOODS.wood.em !== GOODS.plank.em, 'wood and planks look different');
      { const F = full(); ck(F.w === 408 && F.h === 847 && near_(inSight()[1], cam.y - (762 / 2 + 55) / cam.z), 'one full screen for all'); }
      // held sideways, the Guild shows three rows
      Object.assign(CONFIG, { W: 773, H: 390 }); for (const tab of ['sell', 'buy']) { w.sv.inv = { wood: 3, stone: 3, ore: 3, crystal: 3, berry: 3 }; openShop(w, q, tab); ui = { rects: [{ x: 700, y: 60, w: 60, h: 60, id: 'mmap' }, { x: 12, y: 320, w: 60, h: 44, id: 'tool' }] }; drawDialog(recorder([...K]), q); ck(ui.list.h >= 3 * ROW && ui.panel.y >= 42 && ui.panel.y + ui.panel.h <= 390, tab + ': three rows with the phone held sideways (' + ui.list.h + ')'); ck(!ui.rects.some(r => r.id === 'mmap' || r.id === 'tool'), 'nothing under the list takes its taps'); } w.dlg = null; ui = null;
      Object.assign(CONFIG, { W: 390, H: 762 });
      // the graphics process ends and comes back
      const was = revived, made = new Map(); let back = was; const swapBack = swapIn([[CharRig, { available: () => true, keep() {}, revived: () => back, render: () => true, ready: () => false, prepareStep: () => 0 }], [BldgRig, { picture: id => ({ id: (id.id ? id : BldgRig.DEFS[id]).id, run: back, box: { x: 0, y: 0, w: 9, h: 9 }, day: {}, glow: {}, smoke: [], lights: [], draw() {}, drawGlow() {} }), release() {}, forget() {} }], [RoomRig, { available: () => true, prepareStep: () => 0, room: () => ({ run: back, things: [], views: [], draw() {}, drawNight() {} }) }], [LandRig, { prepareStep: plan => (made.has(plan) || made.set(plan, new Proxy({ run: back, things: [], fog: '' }, { get: (o, k) => k in o ? o[k] : () => 0 })), 0), ready: plan => made.get(plan) || null, picture: () => null, forget: (...kept) => { for (const k of [...made.keys()]) if (!kept.includes(k)) made.delete(k); } }]]);
      try {
        const run = n => { for (let k = 0; k < n; k++) tick(0.05, q); }; land(q, 'mira'); newDay(w, true); run(200); const top = w, ok = n => !!areaOf(top) && !!top.room.pics.r && top.room.pics.r.run === n; ck(ok(was), 'the surface has its pictures, also when the first day ends before they are painted'); draw(recorder([...K]), q);
        const life = Ambient.start('vesper', { seed: 1, ground: () => 'soft', lamps: [] }), glows = () => { const g = recorder([...K]); life.step(0.1, 0, 0, 800, 800, [{ x: 0, y: 0, dir: 0 }], 1); life.glow(g); return g.calls.filter(c => c[0] === 'drawImage').map(c => c[5]); }, lit = glows();
        back++; run(200); ck(ok(back), 'they are painted again after a loss'); { const now = glows(); ck(lit.length > 5 && now.length > 5 && !now.some(c => lit.includes(c)), 'and so are the small glows of the night'); }
        const enter = id => { enterInterior(w, q, w.byId[id]); run(200); }, leave = () => { leaveInterior(w); run(200); };
        enter('farmhouse'); ck(w.room.pics.r.run === back, 'a room has its picture'); back++; run(200); ck(w.room.pics.r.run === back, 'and gets it back'); leave(); ck(w === top && ok(back), 'the surface follows on the way out of a room');
        const under = id => { goArea(id, 7, 13); run(200); return w.room.pics; }, up = () => { goArea('home', 62, 82); run(200); };
        ck(under('door_cave1').r.run === back, 'a cave has its pictures'); back++; run(200); ck(w.room.pics.r.run === back, 'and gets them back'); up(); ck(w === top && ok(back), 'and out of a cave');
        ck(under('door_cave2').r.run === back && w.vault, 'the vault has its pictures'); back++; run(200); ck(w.room.pics.r.run === back, 'and gets them back'); up(); ck(w === top && ok(back), 'and out of the vault');
      } finally { swapBack(); revived = CharRig.revived(); }
    } finally { Object.assign(CONFIG, { W, H, EDGE }); if (bare) delete globalThis.document; _shadow = _glow = _dark = lamps = mm = ui = null; }
  }
  // selfTest: the farming rule of one world, from an older save with crops in every field.
  // selfTest: a full save of this world moved into a layout of bare areas, home and town, saved and loaded again. No bed, piece, plot,
  // flag or cell may differ from the same save in the world of today; then the hero walks about in it.
  function testAreas(wk, ck) {
    const [W, H] = PLANS[wk].size, copy = o => JSON.parse(JSON.stringify(o)), q = { onPlanet: false, credits: 90000, seedBag: {}, planetCargo: {} }, rows = (w, h) => Array(h).fill('.'.repeat(w)), dice = Math.random; Math.random = () => 0.5;
    land(q, wk); let sv = w.sv; const D = w.def, Q = q.overworld[wk], houses = w.E.filter(e => e.kind === 'bldg' && !e.pen && ['shop', 'board', 'cantina', 'cottage', 'forge', 'stall'].includes(e.use)), foot = e => { const x0 = e.tx - Math.floor((e.fw || 1) / 2); return [x0 - 1, e.ty - (e.fh || 1), x0 + (e.fw || 1), e.ty + 1]; }, street = w.byId.guild.ty + 1;
    for (const pl of w.plots) Q.plots[pl.id] = pl.kind === 'homestead' ? 2 : 1; Q.house = 3; land(q, wk); sv = w.sv;
    // everything a save can hold, some of it on every plot
    const spots = []; for (let i = 0; i < w.farmable.length; i++) if (w.farmable[i] && !w.solid[i]) spots.push(i); sv.tilled = spots.filter((i, k) => k % 3); sv.tilled.forEach((i, k) => { if (k % 4) sv.crops[i] = { sp: D.crops[k % 2], prog: k % 5 / 2, wet: k & 1, ...(k % 7 ? null : { over: k % 4 }) }; });
    const dug = sv.tilled.filter(i => !sv.crops[i]); [['sprinklers', 0], ['lanterns', 1], ['domes', 2]].forEach(([k, n]) => { for (let m = n; m < 40; m += 3) sv[k][dug[m]] = 1; });
    w.E.filter(e => e.kind === 'node').forEach((e, n) => { if (n % 3 === 0) sv.gone[e.id] = 9 + n % 30; else if (n % 11 === 0) sv.hits[e.id] = 1; }); for (const e of w.E) if (['relic', 'landmark', 'site'].includes(e.kind)) sv.flags[e.kind === 'relic' ? 'relic_' + e.id : e.id] = 1;
    Object.assign(sv, { day: 31, chest: { ...sv.chest, wood: 40 }, inv: { ...sv.inv, stone: 7 }, barn: [{ name: 'A', fed: 30, due: 1, ready: 1, love: 3 }], can: 5 }); for (const n of w.npcs) sv.friend[n.id] = 9; for (const id of Object.keys(D.quests)) sv.quests[id] = 2;
    for (let y = 3; y < H; y += 17) for (let x = (y * 7) % 11; x < W; x += 13) see(w, x, y, 3); land(q, wk);
    const full = copy(q), away = houses.map(e => e.id).filter(Boolean), L = { lay: 1, home: 'home', areas: {
      home: { id: 'home', name: 'Home', world: wk, at: [0, 0], w: W, h: H, seed: 3, rim: 8, top: 1.7, sight: [-9, -9, W + 9, H + 9], start: { x: 5, y: 5 }, rows: rows(W, H), stairs: [], streams: [], paths: [], things: [], woods: [], ways: { east: { at: [W - 1, street - 1, W - 1, street + 1], to: 'town', into: 'west', out: [W - 4, street] } }, bare: [...houses.map(foot), [W - 9, street - 2, W - 1, street + 2]] },
      town: { id: 'town', name: 'Town', world: wk, at: [W, street - 20], w: 60, h: 40, seed: 4, rim: 8, top: 1.7, sight: [-9, -9, 69, 49], start: { x: 5, y: 20 }, rows: rows(60, 40), stairs: [], streams: [], paths: [['dirt', 1, [0, 20.5], [59, 20.5]]], things: [], woods: [], ways: { west: { at: [0, 19, 0, 21], to: 'home', into: 'east', out: [3, 20] } }, kept: away.map((id, n) => [id, 8 + n % 6 * 8, n < 6 ? 12 : 30]), spots: { 1: [[20, 20]], 2: [[30, 20], [34, 22]] } },
    } };
    const today = () => { land(copy(full), wk); const s = copy(w.state), names = [...w.E.filter(e => e.id).map(e => e.id)].sort().join(); return { s, names, size: w.E.length }; }, moved = s => { const o = copy(s), v = o.overworld[wk]; delete v.lay; delete v.areas; return JSON.stringify(o); }, A = today(), before = JSON.stringify(A.s);
    ck(!('lay' in A.s.overworld[wk]) && !('areas' in A.s.overworld[wk]) && !w.areas, wk + ': without a layout a save stays as it is');
    const back = swapIn([[RoomRig, { available: () => true }], [LandRig, { prepareStep: () => 0, ready: () => null, forget() {} }]]); const its = LandAreas.WORLDS[wk]; LandAreas.WORLDS[wk] = L;
    try {
      let s = copy(full); land(s, wk); const parts = ['tilled', 'crops', 'sprinklers', 'lanterns', 'domes', 'plots', 'flags', 'gone', 'hits', 'seen', 'quests', 'friend', 'barn', 'chest', 'inv', 'marks', 'town'], same = when => { const a = A.s.overworld[wk], b = s.overworld[wk]; for (const k of parts) ck(JSON.stringify(a[k]) === JSON.stringify(b[k]), wk + ': ' + k + ' kept ' + when); ck(moved(s) === before, wk + ': nothing else in the save differs ' + when); };
      same('on moving'); ck(w.sv.lay === 1 && areaOf(w) === 'home', wk + ': the save knows its layout'); s = copy(s); land(s, wk); same('after saving and loading'); s = copy(s); land(s, wk); same('the second time');
      const all = () => [...w.E, ...Object.values(w.areas.away).flat(), ...w.areas.aside, ...(w.areas.folk || [])]; ck(all().filter(e => e.id).map(e => e.id).sort().join() === A.names, wk + ': everything of today stands somewhere'); ck(away.length > 6 && away.every(id => w.byId[id].area === 'town'), wk + ': the houses stand in the town');
      ck(w.sv.tilled.every(i => w.ground[i] === G.SOIL), wk + ': every bed lies where it was'); ck(w.plots.every(pl => farmsOwned(w) === w.plots.length), wk + ': all land is still owned');
      { const P = w.room.plan.placed, want = Object.keys(w.sv.sprinklers).length + Object.keys(w.sv.lanterns).length + 4 * Object.keys(w.sv.domes).length, have = [...P.keys()].filter(k => /^(sprinklers|lanterns|domes)/.test(k)).length; ck(have === want, wk + ': every piece stands on the new land (' + have + ' of ' + want + ')'); ck(!LOOKS.WORLDS.includes(wk) || ['farmhouse', 'barn', 'ship'].every(k => !w.byId[k] || P.has(k)), wk + ': house, barn and ship stand'); }
      // out by the way, in at the same place of the other side, no bouncing back
      const run = (until, most = 20) => { let t = 0; while (t < most && !until()) { tick(1 / 60, s); t += 1 / 60; } return t; }, put = (x, y) => Object.assign(w.player, { x: x * T, y: y * T, path: null }); w.fade = w.fadeDir = 0; put(W - 3.5, street - 0.4); input.ax = input.ay = 0; const V = w.room.plan.view, push = (x, y) => { const [a, b] = V.step(x, y); input.ax = a; input.ay = b; };
      push(1, 0); const home = w; let last = 0; run(() => w !== home || !(last = w.player.y / T - street - 0.5) && false, 5); ck(areaOf(w) === 'town', wk + ': the way leads into the town'); const t1 = run(() => !w.fadeDir, 5), side = w.player.y / T - 20.5; ck(Math.abs(side - last) < 0.7 && w.player.x / T < 7, wk + ': one comes out at the matching place'); ck(t1 < 0.3, wk + ': the light is back within 0.3 s'); run(() => false, 0.5); ck(areaOf(w) === 'town', wk + ': and is not thrown back');
      ck(w.sv === s.overworld[wk] && w.sv.areas.town.seen && Object.keys(w.sv.areas).join() === 'town', wk + ': the town has its own discovery'); push(-1, 0); run(() => areaOf(w) === 'home', 8); ck(areaOf(w) === 'home' && w === home, wk + ': and one walks back home'); input.ax = input.ay = 0; run(() => !w.fadeDir, 2);
      // a walk to a far place, its people and doors, a night, a visit indoors, and home again
      setOut(w, s, 'town', 30, 25); run(() => areaOf(w) === 'town' && !w.player.path && !w.fadeDir, 60); ck(areaOf(w) === 'town' && Math.hypot(w.player.x / T - 30.5, w.player.y / T - 25.5) < 1, wk + ': a tap on the map leads there'); ck(w.npcs.length === 2 && w.npcs.every(n => n.area === 'town'), wk + ': its people live there');
      const beds = JSON.stringify([w.sv.tilled, w.sv.sprinklers, w.sv.plots]), day = w.sv.day; newDay(w, false); ck(w.sv.day === day + 1 && areaOf(w) === 'town' && JSON.stringify([w.sv.tilled, w.sv.sprinklers, w.sv.plots]) === beds && MW === 60, wk + ': a night in the town changes nothing at home but what grows');
      { const g = w.byId.guild, d = doorOf(g); w.dlg = null; Object.assign(w.player, { x: (d[0] + 0.5) * T, y: (d[1] + 0.6) * T, path: null }); ck(walkable(w, ...d), wk + ': the guild door is free'); doAction(w, s, { type: 'use', ent: g }); ck(!!w.dlg || w.fadeDir > 0, wk + ': the guild is open'); if (w.fadeDir > 0) { run(() => indoors(w), 4); ck(indoors(w), wk + ': one goes in'); leaveInterior(w); run(() => areaOf(w) === 'town', 4); ck(areaOf(w) === 'town' && Math.hypot(w.player.x / T - d[0] - 0.5, w.player.y / T - d[1] - 0.6) < 1.5, wk + ': and out before the same door'); } w.dlg = null; w.fade = w.fadeDir = 0; }
      // nearer and farther: kept, the same finger finds the same place, nothing more is discovered by it, and two fingers never tap
      { const p = w.player, seenN = w.seenN, Z = w.room.plan.zoom, turn = (d, n) => { for (let i = 0; i < n; i++) { input.zoomEdge = d; run(() => false, 0.1); } run(() => false, 1.5); }; Object.assign(p, { path: null, act: null }); w.dlg = null; ck(!('landZoom' in full) && Math.abs(cam.z - Z) < 1e-6, wk + ': seen as ever until it is changed');
        for (const [d, want] of [[-1, 0.6], [1, 1.25]]) { turn(d, 9); ck(s.landZoom === want && Math.abs(cam.z - Z * want) < 1e-6, wk + ': as far as ' + want + ' (' + s.landZoom + ', ' + cam.z + ')'); const at = drawnAt(p), q = screenToWorld((at.x - cam.x) * cam.z + CONFIG.W / 2, (at.y - cam.y) * cam.z + CONFIG.H / 2); ck(Math.hypot(q.x - p.x, q.y - p.y) < 1, wk + ': a finger on the hero is on the hero at ' + want); }
        ck(w.seenN === seenN, wk + ': looking from afar discovers nothing'); fingers.set(1, [0, 0]); fingers.set(2, [9, 9]); tapAt(CONFIG.W * 0.4, CONFIG.H * 0.6, s); ck(!p.path && !p.act && !ptr, wk + ': two fingers do not tap'); fingers.clear(); turn(-1, 9); }
      const kept = copy(s); land(kept, wk); ck(kept.landZoom === 0.6 && Math.abs(cam.z - w.room.plan.zoom * 0.6) < 1e-6, wk + ': and it stays so on the next landing'); ck(areaOf(w) === 'home' && visited(w, 'town') && mapOf(w, 'town').seenN > 3, wk + ': what is discovered in the town is saved'); land(copy(s), wk); setOut(w, w.state, 'town', 20, 20); ck(!!w.trip, wk + ': and can be walked to at once');
      // the house he furnishes: as it came until he chooses, every price back in full, a broken save mended, a friend who says so once
      { land(copy(s), wk); const q = w.state, top = w, { sv } = top, inn = () => { [MW, MH] = [LL, HH]; w = buildInterior(top, top.byId.farmhouse); }, [LL, HH] = [MW, MH], tap = (mode, f = () => true) => { w.hush = 0; const r = w.dlg.rows.find(r => r.acts.some(a => a[0] === mode) && f(r)); shopTap(w, q, r, mode); }, sum = () => [q.credits, sv.inv.plank | 0].join(), stands = () => RoomRig.ROOMS[w.room.plan.id].things.map(t => t.slice(0, 3)).sort().join(' '); delete sv.home; Object.assign(sv.inv, { plank: 40 }); q.credits = 5000; inn();
        const came = stands(), had = sum(), T_ = FURNISHING.THINGS; openHome(w, q); ck(!sv.home && stands() === came, wk + ': looking changes nothing in his house'); const n = Object.keys(placesOf(w).starts).length; for (const t of ['small', 'large', 'wall']) for (let i = 0; i < 20 && (openHome(w, q, t), w.dlg.rows.some(r => r.from)); i++) tap('h_take'); ck(!Object.keys(sv.home.at).length && sv.home.box.length === n && sum() === had, wk + ': what came with the house is put by, for nothing');
        openHome(w, q, 'large'); tap('h_place', r => r.id === 'stove'); openHome(w, q); tap('h_place', r => r.cost && r.id === 'cat'); openHome(w, q, 'dyes', null, 'floor'); tap('h_lay'); ck(q.credits === 5000 - T_.stove.gold - T_.cat.gold - FURNISHING.PRICE.floor && sv.inv.plank === 40 - T_.stove.plank && stands().includes('stove'), wk + ': a thing is paid for and stands there');
        const elder = { ...w.def.folk[5], slot: 5 }; sv.friend[elder.id] = 29; ck(!homeWords(w, elder), wk + ': only close friends speak of his house'); sv.friend[elder.id] = 30; ck(/the new floor/.test(homeWords(w, elder)) && !homeWords(w, elder), wk + ': a close friend names the newest thing, once');
        const kept = JSON.stringify(sv.home), again = copy(q); again.overworld[wk].home.at.s99 = ['nothing', 1, 1]; again.overworld[wk].home.at.roof = [99, 0, 1]; ck(JSON.stringify(ensureSave(again, wk).home) === kept && !('home' in ensureSave({ overworld: { [wk]: { home: 7 } } }, wk)), wk + ': a broken house in a save is mended'); [MW, MH] = [w.room.plan.w + 2, w.room.plan.h + RY + 2];
        openHome(w, q, 'dyes', null, 'floor'); tap('h_lift'); openHome(w, q, 'large'); tap('h_take'); openHome(w, q); tap('h_take', r => r.sub.includes('back')); ck(sum() === had && !Object.keys(sv.home.at).length, wk + ': all of it is given back'); w = top; [MW, MH] = [LL, HH]; w.dlg = null; }
    } finally { if (its) LandAreas.WORLDS[wk] = its; else delete LandAreas.WORLDS[wk]; back(); input.ax = input.ay = 0; Math.random = dice; }
    land(copy(full), wk); ck(JSON.stringify(w.state) === before && !w.areas, wk + ': the world of today is as before');
  }
  function testRule(wk, ck) {
    const M = PLANS[wk].size[0], D = WORLD_DEFS[wk], R = RULES[wk], sp = D.crops[0], days = SEEDS[sp].days, W0 = D.weather, rand = Math.random, state = () => ({ onPlanet: false, credits: 900, seedBag: { [sp]: 9 }, planetCargo: {} });
    const dry = () => { w.def.weather = Object.assign({}, W0, { p: 0 }); w.sv.weather = 'clear'; }, water = () => { for (const k in w.sv.crops) if (takes(w, +k, 'water')) { w.sv.can = 9; doAction(w, q, { type: 'water', i: +k }); } }, tend = () => { for (const k in w.sv.crops) if (R && R.job && takes(w, +k, R.job)) doAction(w, q, { type: R.job, i: +k }); water(); if (R && R.noon) { noonDry(w); water(); } };
    let q = state(); land(q, wk); ck(!!ruleOf(w) === !!R, wk + ': a new save has the rule at once'); const [fx, fy] = w.farm, homes = w.plots.filter(p => p.kind === 'homestead'), I = (x, y) => y * M + x;
    const beds = []; for (let y = 0; y < 6; y++) for (let x = 0; x < 8; x++) beds.push(I(fx + x, fy + y)); for (const h of homes) for (let y = h.r[1] + 2; y <= h.r[3]; y++) for (let x = h.r[0]; x <= h.r[2]; x++) beds.push(I(x, y));
    const old = { v: 1, day: 9, time: 9, mw: M, mh: MH, ox: PLANS[wk].origin[0], oy: PLANS[wk].origin[1], tilled: beds, crops: {}, plots: Object.fromEntries(homes.map(h => [h.id, 2])), flags: { seeded: true, welcomed: 1 } }; for (const i of beds) old.crops[i] = { sp, prog: 1, wet: i % 2 };
    const load = () => { q = state(); q.overworld = { [wk]: JSON.parse(JSON.stringify(old)) }; land(q, wk); dry(); return w.sv; };
    let sv = load(); ck(!ruleOf(w) && beds.every(i => !waits(w, i) && takes(w, i, 'water') === !(i % 2)), wk + ': an old save plays its day as before');
    newDay(w, true); ck(beds.every(i => sv.crops[i].prog === (i % 2 ? 2 : 1.5) && !waits(w, i) === !(R && R.stops === 1)), wk + ': its first night grows as before, and no crop is stopped by surprise');
    if (R) ck(ruleOf(w) === R && w.card.sub.indexOf(R.card) === 0, wk + ': the rule starts in the morning and says so');
    if (R && R.piece === 'dome') { const at = Object.keys(sv.domes).map(Number); ck(beds.every(i => near(sv, 'dome', i)) && at.every(i => !around(i, M).concat(i).some(j => at.some(k => k !== i && around(k, M).concat(k).includes(j)))), wk + ': free domes cover every crop on ' + (1 + homes.length) + ' farms (' + at.length + ') and do not overlap'); }
    // forty days without a hand: nothing dies, nothing shrinks
    { let last = {}, ok = true; for (let n = 0; n < 40; n++) { newDay(w, true); for (const i of beds) { const c = sv.crops[i]; ok = ok && !!c && c.prog >= (last[i] || 0); last[i] = c && c.prog; } } ck(ok && beds.every(i => R && R.grime ? waits(w, i) && takes(w, i, R.job) : takes(w, i, 'harvest')), wk + ': forty days of neglect kill nothing' + (R && R.grime ? ', the crops wait' : ', the crops ripen')); }
    w.def.weather = W0; if (!R) return;
    // the farmer explains it once
    { const f = w.npcs[0], n0 = q.credits; w.dlg = null; ck(untold(w, f.def), wk + ': the farmer has something to say'); openTalk(w, q, f); ck(w.dlg.lines === R.tell, wk + ': explained'); w.dlg = null; openTalk(w, q, f); ck(w.dlg.lines !== R.tell && !untold(w, f) && q.credits === n0, wk + ': once'); w.dlg = null; }
    // cared for, a crop ripens in its days and gives the whole bonus; left alone for a day it only takes longer, or gives the plain harvest
    const bed = I(fx + 6, fy + 5), grow = skip => { sv = load(); if (R.piece) sv[PIECES[R.piece].at][I(fx + 5, fy + 4)] = 1; sv.crops = {}; sv.flags.rules = 1; sv.time = 8; doAction(w, q, { type: 'plant', i: bed, sp }); let n = 0; for (; !ripe(sv.crops[bed]) && n < 30; n++) { if (n !== skip) tend(); newDay(w, true); } Math.random = () => 0.9; sv.inv = {}; doAction(w, q, { type: 'harvest', i: bed, x: 0, y: 0 }); Math.random = rand; return [n, sv.inv[sp]]; };
    { const a = grow(-1), b = grow(1); w.def.weather = W0; ck(a[0] === days && a[1] === SEEDS[sp].n + (R.care || 1) && b[0] >= days && b[1] >= SEEDS[sp].n, wk + ': cared for ' + a + ' (days, crops), one day missed ' + b); }
    if (R.grime) {
      sv = load(); newDay(w, true); while (!waits(w, bed)) newDay(w, true); const p0 = sv.crops[bed].prog; newDay(w, true); ck(sv.crops[bed].prog === p0 && coverOf(w, bed) === (R.grime === 'ash' ? 'ash3' : 'vine2' + (bed % 2 ? 'w' : 'e')), wk + ': under ' + R.grime + ' a crop stands still'); w.def.weather = W0;
      tool = 'can'; let a = actionFor(w, q, (bed % M + 0.5) * T, ((bed / M | 0) + 0.5) * T); ck(a.type === 'walk', wk + ': no water on a buried bed'); orderAction(w, q, a); ck(w.tip && w.tip.text === R.wait, wk + ': and the game says why'); tool = 'hand'; a = actionFor(w, q, a.x, a.y); ck(a.type === R.job, wk + ': the Hand clears it');
      const id = R.job === 'brush' ? 'hoe' : 'axe', left = () => beds.filter(i => sv.crops[i].over > 0).length, n0 = left(), mid = I(fx + 3, fy + 3); q.tools[id] = 2; doAction(w, q, bedJob(w, mid, R.job)); ck(left() === n0 - 3, wk + ': level 2 clears three beds'); q.tools[id] = 3; doAction(w, q, bedJob(w, mid, R.job)); ck(left() === n0 - 9, wk + ': level 3 clears 3x3');
      sv.crops[I(fx + 1, fy)].prog = 9; ck(handJob(w, I(fx, fy)) === R.job && handJob(w, I(fx + 1, fy)) === 'harvest', wk + ': a Hand stroke clears beds and picks ripe ones');
      sv.sprinklers[mid] = 1; const c = sv.crops[mid + 1]; c.prog = 0; c.over = 2; newDay(w, true); newDay(w, true); ck(!waits(w, mid + 1) && c.wet && !c.over && c.prog >= 1, wk + ': the sprinkler ' + R.spray); w.def.weather = W0; }
    if (R.noon) { sv = load(); newDay(w, true); sv.sprinklers[I(fx + 3, fy + 3)] = 1; water(); w.fade = w.fadeDir = 0; w.dlg = null; const c = sv.crops[bed], s1 = sv.crops[I(fx + 2, fy + 3)]; s1.wet = 1; for (const k of [bed, I(fx + 2, fy + 3)]) Object.assign(sv.crops[k], { prog: 0, dry: 0 }); sv.time = R.noon - 0.001; for (let n = 0; n < 9; n++) tick(1 / 30, q); ck(!c.wet && c.sip && coverOf(w, bed) === 'crack' && takes(w, bed, 'water') && s1.wet, wk + ': beds dry at noon, those by a sprinkler are watered again');
      const kept = JSON.parse(JSON.stringify(q)); land(kept, wk); const k = w.sv.crops[bed]; w.sv.can = 9; doAction(w, kept, { type: 'water', i: bed }); w.fade = w.fadeDir = 0; for (let n = 0; n < 60; n++) tick(1 / 30, kept); ck(k.wet && k.sip, wk + ': the second drink stays, also after loading'); newDay(w, true); ck(k.prog === 1 && !k.dry && !k.sip, wk + ': two drinks are full care'); w.def.weather = W0; }
    if (R.piece) {   // bought, set, felt, saved, taken up
      sv = load(); newDay(w, true); w.def.weather = W0; const P = PIECES[R.piece], n0 = sv.inv[R.piece] | 0; sv[P.at] = {}; ck(beds.every(i => R.piece === 'dome' ? waits(w, i) : dim(w, i)), wk + ': without a ' + R.piece + ' every bed shows it'); { const p0 = sv.crops[bed].prog; sv.crops[bed].wet = 1; newDay(w, true); ck(sv.crops[bed].prog === p0 + (R.piece === 'dome' ? 0 : 0.5), wk + ': and grows ' + (R.piece === 'dome' ? 'not at all' : 'at half speed')); }
      for (const k of goodsOf(P.cost)) sv.inv[k] = P.cost[k]; w.hush = 0; doAction(w, q, { type: 'use', ent: w.byId.h6 }); shopTap(w, q, w.dlg.rows.find(x => x.id === R.piece)); w.dlg = null; ck(sv.inv[R.piece] === n0 + 1 && q.credits === 900 - P.cost.credits && goodsOf(P.cost).every(k => !sv.inv[k]), wk + ': the forge sells a ' + R.piece);
      const at = I(fx + 4, fy + 3); if (P.solid) delete sv.crops[at]; tool = 'hand'; const tapAt_ = i => actionFor(w, q, (i % M + 0.5) * T, ((i / M | 0) + 0.5) * T); let a = tapAt_(at); ck(a.type === 'piece', wk + ': the Hand sets it'); doAction(w, q, a); w.dlg.choices[0][1](); w.dlg = null; ck(sv[P.at][at] && sv.inv[R.piece] === n0 && !!w.solid[at] === !!P.solid, wk + ': and it stands' + (P.solid ? ' in the way' : ', open to walk in'));
      if (P.solid) { const p = w.player; w.fade = w.fadeDir = 0; sv[P.at] = {}; rebuildSolid(w); p.path = null; p.x = (at % M + 0.5) * T; p.y = ((at / M | 0) + 0.8) * T; sv.inv[R.piece] = 1; doAction(w, q, tapAt_(at)); w.dlg.choices[0][1](); w.dlg = null; for (let n = 0; n < 90; n++) tick(1 / 60, q); const y0 = p.y; p.path = findPath(w, Math.floor(p.x / T), Math.floor(p.y / T), at % M, (at / M | 0) + 2); for (let n = 0; n < 120; n++) tick(1 / 60, q); ck(!p.freeing && p.y > y0 + 20, wk + ': set where he stands, the hero steps out and walks on'); sv.inv[R.piece] = n0; }
      const good = beds.filter(i => i !== at || !P.solid).filter(i => !waits(w, i) && !dim(w, i)).length; ck(good === (P.solid ? 24 : 9), wk + ': it reaches ' + good + ' beds');
      if (R.piece === 'dome') { sv.inv.dome = 1; ck(!settable(w, at + 1).length && settable(w, at + 2).length && domeSpot(w, at + 2) === at + 3, wk + ': the next dome stands beside it, not over it'); }
      const kept = JSON.parse(JSON.stringify(q)); land(kept, wk); ck(w.sv[P.at][at], wk + ': it is saved'); const c = w.sv.crops[at]; if (c && !ripe(c)) c.wet = 1; a = tapAt_(at); ck(a.type === 'piece', wk + ': a tap takes it up'); doAction(w, kept, a); w.dlg.choices[0][1](); w.dlg = null; ck(!w.sv[P.at][at] && w.sv.inv[R.piece] >= 1 && !w.solid[at], wk + ': and it is back in the bag'); }
  }

  return {
    T, G, SEEDS, GOODS, RECIPES, ANIMALS, WORLD_DEFS, PLANS, CONTENT, EXPORT_MULT, size: () => [MW, MH],
    handles: (key) => !!OW_WORLDS[normKey(key)],
    _buildInterior: (world, ent) => buildInterior(world, ent),   // harness only
    active: (s) => !!(w && s && s.onPlanet && OW_WORLDS[normKey(s.currentPlanetName)]),
    land: landOrSay, tick, draw, visit, ready, quit, say: (npc, d) => openDialog(w, { npc, ...d }),
    // Walks to a thing or a person and uses or addresses it. false: there is no way.
    order: e => { orderAction(w, w.state, actionFor(w, w.state, e.x, e.y - 10, e)); return !!w.player.path; },
    fadeTo,
    // Is somebody steering, with a finger or the keys?
    steered: () => steering() || (typeof input !== 'undefined' && !!(input.ax || input.ay)),
    // Sends the hero to a spot, straight on.
    walk: at => { w.player.path = [at]; w.player.act = null; },
    map: () => { w.bigMap = true; },
    hush: () => { const open = !!(w && w.dlg); if (open) w.dlg = null; return open; },
    // tap = the press; the window listeners feed drag/release.
    tap(sx, sy, s) { press(sx, sy, s); return true; }, drag, release,
    launch(s) { if (w) liftOff(w); },
    due, drawnAt, _goArea: goArea, _trip: (s, area, tx, ty) => setOut(w, s, area, tx, ty), _world: () => w, _groundOf: groundOf, _mostBeds: mostBeds, _rebuild: rebuildSolid, _cam: () => cam, _spot: screenToWorld, _tapAt: tapAt, _findPath: findPath, _nearest: nearest, _pick: pickEntity, _order: orderAction, _explored: explored, _onMap: onMap, _rects: () => ui ? ui.rects : [], _doAction: doAction, _actionFor: actionFor, _newDay: newDay,

    selfTest() {
      const fails = [];
      const ck = (c, m) => { if (!c) fails.push('FAIL: ' + m); };
      // On a live page the player's game goes on afterwards as if nothing had happened: no pictures, art, sound or radio are touched, and the rest is put back.
      // The body runs without WebGL, as in Node (doors open menus); testScreen brings its own stand-ins for the pictures.
      const live = { w, chunks, cast, zoomTgt, tool, parts, floats, hitFx, rain }, saveCam = Object.assign({}, cam), saveSize = [MW, MH], saveInput = Object.assign({}, input), saveToasts = toasts.slice(), dice = Math.random; _testing = true; cast = [];
      const swapBack = swapIn([[CharRig, { available: () => false }], [BldgRig, { forget() {} }], [ART, { loadPack() {}, dropSurfacePacks() {}, ensure: () => null }], [AUDIO, { play() {} }], [GAME, { radioFeed() {} }]]);
      try {
        const s = { onPlanet: false, credits: 100, seedBag: {}, planetCargo: {}, hp: { shield: 1, shieldMax: 5, armor: 1, armorMax: 5, hull: 1, hullMax: 5 }, fuel: 1, fuelMax: 9 };
        land(s, 'mira');
        ck(s.onPlanet && w && w.E.length > 100, 'world built');
        ck(s.hp.hull === 5 && s.fuel === 9, 'landing repairs + refuels');
        const p = w.player;
        ck(walkable(w, Math.floor(p.x / T), Math.floor(p.y / T)), 'spawn tile walkable');
        const guild = w.byId.guild, hall = w.byId.hall, farmhouse = w.byId.farmhouse;
        ck(guild && hall && farmhouse, 'key buildings exist');
        ck(findPath(w, Math.floor(p.x / T), Math.floor(p.y / T), guild.tx, guild.ty + 1), 'pad → guild door reachable');
        const [OX, OY] = PLANS.mira.origin;
        ck(findPath(w, Math.floor(p.x / T), Math.floor(p.y / T), 50 + OX, 30 + OY), 'pad → east grove reachable (bridge)');
        for (const n of w.npcs) ck(walkable(w, Math.floor(n.x / T), Math.floor(n.y / T)), 'npc ' + n.id + ' spawns on walkable tile');
        // farm loop: till → plant → water → grow → harvest
        const sv = w.sv, i = idx(19 + OX, 33 + OY);
        ck(w.farmable[i] && w.ground[i] !== G.SOIL, 'farm tile starts untilled');
        p.x = (19.5 + OX) * T; p.y = (34.5 + OY) * T;
        let a = actionFor(w, s, (19.5 + OX) * T, (33.5 + OY) * T); ck(a && a.type === 'walk', 'Hand on farm grass only walks'); tool = 'hoe'; a = actionFor(w, s, (19.5 + OX) * T, (33.5 + OY) * T); ck(a && a.type === 'till', 'grass in plot → till'); doAction(w, s, a);
        ck(w.ground[i] === G.SOIL && sv.tilled.includes(i), 'tilled + recorded');
        s.seedBag.carrot = 1; w.seedSel = 0; tool = 'seeds';
        a = actionFor(w, s, (19.5 + OX) * T, (33.5 + OY) * T); ck(a && a.type === 'plant', 'soil → plant'); doAction(w, s, a);
        ck(sv.crops[i] && sv.crops[i].sp === 'carrot' && s.seedBag.carrot === 0, 'planted, seed consumed');
        tool = 'can'; sv.can = 0; a = actionFor(w, s, (19.5 + OX) * T, (33.5 + OY) * T); ck(a.type === 'water', 'dry crop → water'); doAction(w, s, a); ck(!sv.crops[i].wet, 'empty can refuses');
        doAction(w, s, { type: 'refill', x: 0, y: 0 }); ck(sv.can === CAN_HOLDS[0], 'refill fills can');
        // friendship: daily talk point, liked gift, hearts on the nameplate
        const smith = w.byId.bram; sv.inv.stone = 2; sv.news = []; openTalk(w, s, smith); ck((sv.friend.bram | 0) === 1 && w.dlg && w.dlg.then, 'first chat = 1 point + gift offer'); w.dlg.then(); ck(w.dlg && w.dlg.choices, 'gift prompt'); w.dlg.choices[0][1](); w.dlg = null;
        ck(sv.friend.bram === 8 && sv.inv.stone === 1 && sv.gifted.bram === sv.day, 'liked gift = +3, one per day, and 4 for the first ever');
        sv.friend.bram = 15; ck(plateText(w, smith).indexOf('♥♥') > 0, 'hearts on nameplate');
        s.credits = 100;
        w.journal = { tab: 0 }; ck(!!w.journal, 'journal opens'); tick(0.1, s); ck(w.journal, 'journal pauses without closing'); w.journal = null;
        // crafting: plank from wood, stew from native crops, eat it, fertilizer speeds the next seed
        sv.inv.wood = 2; openCraft(w, s); let row = w.dlg.rows.find(r => r.k === 'plank'); ck(row && row.have === 1, 'plank makeable'); shopTap(w, s, row); ck(sv.inv.plank === 1 && !sv.inv.wood, 'plank crafted');
        sv.inv.carrot = 2; sv.inv.grain = 1; openCraft(w, s); row = w.dlg.rows.find(r => r.k === 'stew_mira'); ck(row && row.have === 1, 'stew makeable'); shopTap(w, s, row); ck(sv.inv.stew_mira === 1, 'stew cooked');
        row = w.dlg.rows.find(r => r.mode === 'eat'); ck(!!row, 'eat row'); shopTap(w, s, row); ck(!sv.inv.stew_mira && sv.flags.fed === sv.day, 'meal eaten');
        ck(!w.dlg.rows.some(r => r.k === 'stew_cinder'), 'foreign stew not cookable here'); w.dlg = null;
        sv.inv.fertilizer = 1; s.seedBag.carrot = 1; w.ground[idx(20 + OX, 33 + OY)] = G.SOIL; doAction(w, s, { type: 'plant', i: idx(20 + OX, 33 + OY), x: 0, y: 0 }); ck(sv.crops[idx(20 + OX, 33 + OY)].prog === 1 && !sv.inv.fertilizer, 'fertilizer consumed on planting');
                doAction(w, s, a); ck(sv.crops[i].wet === 1 && sv.can === canMax(s) - 1, 'watered');
        const d0 = sv.day; newDay(w, true); newDay(w, false); newDay(w, false); ck(tool === 'hand', 'mornings start with the Hand');
        ck(sv.day === d0 + 3 && sv.crops[i].prog >= 2, 'days advance + growth (' + sv.crops[i].prog + ')');
        sv.crops[i].prog = 3;
        a = actionFor(w, s, (19.5 + OX) * T, (33.5 + OY) * T); ck(a.type === 'harvest', 'ripe → harvest'); doAction(w, s, a);
        ck(!sv.crops[i] && (sv.inv.carrot | 0) >= 1, 'harvested into inv');
        // node loop
        const tree = w.E.find(e => e.node === 'tree'); ck(!!tree, 'a tree exists');
        for (let k = 0; k < 3; k++) doAction(w, s, { type: 'node', ent: tree });
        ck(sv.gone[tree.id] === sv.day + 3 && (sv.inv.wood | 0) >= 2, 'tree felled → wood + regrow day');
        ck(!w.solid[idx(tree.tx, tree.ty)], 'felled tree no longer blocks');
        sv.day = sv.gone[tree.id] - 1; newDay(w, false); ck(!sv.gone[tree.id] && w.solid[idx(tree.tx, tree.ty)], 'tree regrows and blocks again');
        // quest loop
        const mara = w.byId.mara; openTalk(w, s, mara); ck(w.dlg && w.dlg.lines === CONTENT.mira.quests.q_carrots.intro, 'quest intro dialog');
        advanceDialog(w, s); advanceDialog(w, s); ck(w.dlg && w.dlg.choices, 'accept prompt'); w.dlg.choices[0][1](); w.dlg = null;
        ck(sv.quests.q_carrots === 1, 'quest active');
        sv.inv.carrot = 4; const c0 = s.credits; openTalk(w, s, mara); w.dlg = null;
        ck(sv.quests.q_carrots === 2 && s.credits === c0 + 60 && sv.inv.carrot === 0, 'quest turned in');
        // chain: stone quest opens only after the carrot quest
        const bramE = w.byId.bram; sv.quests.q_carrots = 0; sv.bond.bram = { up: 2, ans: 0 }; openTalk(w, s, bramE); ck(w.dlg && w.dlg.lines !== CONTENT.mira.quests.q_stone.intro, 'locked quest stays chatter'); w.dlg = null;
        sv.quests.q_carrots = 2; openTalk(w, s, bramE); ck(w.dlg && w.dlg.lines === CONTENT.mira.quests.q_stone.intro, 'chain unlocks next quest'); w.dlg = null;
        // shop
        openShop(w, s); const buy = w.dlg.rows.find(r => r.mode === 'buy' && r.k === 'grain'); const cr = s.credits, g0 = s.seedBag.grain | 0; shopTap(w, s, buy);
        ck(s.credits === cr - SEEDS.grain.cost && s.seedBag.grain === g0 + 1, 'shop buy'); w.dlg = null;
        // save roundtrip
        const blob = JSON.parse(JSON.stringify(s.overworld));
        const s2 = { onPlanet: false, credits: 0, seedBag: {}, overworld: blob };
        land(s2, 'mira'); ck(w.sv.day === sv.day && w.ground[idx(19 + OX, 33 + OY)] === G.SOIL && w.sv.quests.q_carrots === 2, 'save diff re-applied on land');
        // launch
        w.launching = true; w.fadeDir = 1; w.fade = 0.99; tick(0.1, s2); ck(!s2.onPlanet, 'launch leaves planet');
        // the haul: grow carrots on Mira, load them, save, fly, sell from the hold on Cinder at 2×
        {
          let h = { onPlanet: false, credits: 0, seedBag: {}, planetCargo: { glowcap: 60, old: 'junk' } }; land(h, 'mira');   // goods of the old engine take no room and stay
          const tapRow = (mode, k) => shopTap(w, h, k ? w.dlg.rows.find(r => r.k === k) : {}, mode), beds = [];
          for (let i = 0; i < w.farmable.length && beds.length < 3; i++) if (w.farmable[i] && w.ground[i] === G.GRASS) beds.push(i);
          const at = i => ({ i, x: (i % MW + 0.5) * T, y: (((i / MW) | 0) + 0.5) * T });
          for (const i of beds) { doAction(w, h, { type: 'till', ...at(i) }); doAction(w, h, { type: 'plant', ...at(i) }); }
          ck(h.seedBag.carrot === 0, 'the welcome seeds are planted'); for (let d = 0; d < 6; d++) newDay(w, true);
          for (const i of beds) doAction(w, h, { type: 'harvest', ...at(i) });
          const n = w.sv.inv.carrot; ck(n >= 3, 'carrots harvested'); w.sv.inv.wood = 50;
          doAction(w, h, { type: 'use', ent: w.E.find(e => e.kind === 'ship') }); ck(w.dlg.ship && w.dlg.used === 0 && w.dlg.rows.some(r => r.k === 'carrot' && r.cols[0] === n), 'the ship lists the bag');
          tapRow('load', 'carrot'); ck(h.planetCargo.carrot === 1 && w.sv.inv.carrot === n - 1, 'Load moves one'); tapRow('unload', 'carrot'); ck(h.planetCargo.carrot === 0 && w.sv.inv.carrot === n, 'Unload brings it back');
          tapRow('loadCrops'); ck(h.planetCargo.carrot === n && !w.sv.inv.carrot && !h.planetCargo.wood, 'Load all crops takes crops only');
          for (let k = 0; k < 45; k++) tapRow('load', 'wood'); ck(holdUsed(h) === CARGO && h.planetCargo.wood === CARGO - n && w.sv.inv.wood === 50 - CARGO + n, 'the hold stops at ' + CARGO + ' and nothing is lost');
          ck(h.planetCargo.glowcap === 60 && h.planetCargo.old === 'junk', 'unknown cargo is left alone');
          { const had = ForgeEquipment.equip(0, ForgeItemSystem.generateItem('cargo_expander', 'normal', { ilvl: 1, rng: () => 0.5 })).swapped, more = holdMax(), wood = h.planetCargo.wood; w.sv.inv.wood = 50; openShip(w, h); ck(more >= CARGO * 1.25 && w.dlg.cap === more && w.dlg.note.includes('Room for ' + (more - CARGO)), 'a Cargo Expander makes room on foot: ' + more);
            for (let k = 0; k < 30; k++) tapRow('load', 'wood'); ck(holdUsed(h) === more, 'and it can be filled'); ForgeEquipment.unequip(0); if (had) ForgeEquipment.equip(0, had); openShip(w, h); tapRow('load', 'wood'); ck(holdUsed(h) === more && w.dlg.cap === CARGO && /full/.test(w.dlg.note), 'taken off, nothing is lost and nothing more fits');
            h.planetCargo.wood = wood; w.sv.inv.wood = 50 - wood; openShip(w, h); }
          tapRow('launch'); w.fade = 0.99; tick(0.1, h); ck(!h.onPlanet, 'Launch lifts off');
          h = JSON.parse(JSON.stringify(h)); land(h, 'cinder'); ck(holdUsed(h) === CARGO && !w.sv.inv.carrot, 'the hold survives a save; bags stay home');
          openShop(w, h); let c = w.dlg.rows.find(r => r.k === 'carrot'); ck(w.dlg.tab === 'sell' && w.dlg.rows[0] === c && c.src === 'hold' && c.have === n && c.price === SEEDS.carrot.sell * EXPORT_MULT, 'the Guild opens on Sell, foreign goods first, from the hold at 2×');
          ck(w.dlg.rows.find(r => r.k === 'wood').price === GOODS.wood.sell, 'goods with no home world sell at par');
          tapRow('sell', 'carrot'); ck(h.credits === c.price && h.planetCargo.carrot === n - 1, 'Sell 1'); tapRow('sellAll', 'carrot'); ck(h.credits === c.price * n && h.planetCargo.carrot === 0, 'Sell all'); ck(w.dlg.rows.some(r => r.k === 'carrot' && !r.have), 'a sold-out row keeps its place');
          tapRow('sellAll', 'carrot'); ck(h.credits === c.price * n && h.planetCargo.carrot === 0, 'and sells nothing more');
          w.sv.inv.crystal = 20; openShop(w, h, 'sell'); const c1 = h.credits; tapRow('sellAll', 'crystal'); ck(h.credits === c1 && w.dlg.choices, 'above ' + SELL_ASK + '◈ Sell all asks'); w.dlg.choices[1][1](); ck(w.sv.inv.crystal === 20 && w.dlg.tab === 'sell', 'Keep them returns to the list');
          tapRow('sellAll', 'crystal'); w.dlg.choices[0][1](); ck(h.credits === c1 + 600 && !w.sv.inv.crystal && w.dlg.shop, 'yes sells the lot');
          openShop(w, h, 'buy'); ck(w.dlg.rows.length === 7 && w.dlg.rows.every(r => !r.src), 'Buy lists seeds, saplings and the animal'); w.dlg = null;
          // a long list drawn and driven by finger: every row can be reached, dragging never presses, resting repeats
          const rec = new Proxy({}, { get: (o, k) => k in o ? o[k] : k === 'measureText' ? s => ({ width: String(s).length * 7 }) : () => {} }), show = () => { ui = { rects: [] }; drawDialog(rec, h); };
          const bag = w.sv.inv; for (const k of cargoKeys()) bag[k] = 2; openShop(w, h, 'sell'); const all = w.dlg.rows.length, seen = new Set(); let guard = 0;
          for (;;) { show(); for (const q of ui.rects) if (q.id === 'shop' && q.row.id && q.h >= 44) seen.add(q.row.id); const L = ui.list, was = w.dlg.scroll; if (guard++ > 40) break; press(L.x + 20, L.y + 200, h); drag(0, -150); release(); show(); if (w.dlg.scroll === was) break; }
          ck(all > 20 && seen.size === all, 'scrolling reaches every row at full size (' + seen.size + '/' + all + ')');
          let b = ui.rects.find(q => q.mode === 'sell'); const c2 = h.credits; press(b.x + 5, b.y + 20, h); drag(0, 60); release(); ck(h.credits === c2 && w.dlg, 'a scroll that starts on a button sells nothing'); show(); b = ui.rects.find(q => q.mode === 'sell' && q.h >= 44); press(b.x + 5, b.y + 20, h); ck(h.credits === c2, 'a press alone sells nothing'); release(); ck(h.credits > c2, 'lifting does');
          h.planetCargo = {}; bag.stone = 30; openShip(w, h); show(); b = ui.rects.find(q => q.mode === 'load' && q.row.k === 'stone') || ui.rects.find(q => q.mode === 'load'); const k0 = b.row.k; bag[k0] = 30; press(b.x + 5, b.y + 5, h); for (let k = 0; k < 120; k++) { tick(1 / 60, h); if (w.dlg) show(); } release(); ck(h.planetCargo[k0] > 12 && h.planetCargo[k0] + bag[k0] === 30, 'resting on Load keeps loading (' + h.planetCargo[k0] + ')');
          show(); press(ui.panel.x + 3, ui.panel.y + 60, h); release(); ck(w.dlg, 'a near miss inside the list keeps it open'); w.dlg = null; ui = null;
        }
        // ambient life: every outdoor map has its own, it knows the ground, and nothing of it is left on a bed or indoors
        for (const wk of Object.keys(WORLD_DEFS)) { const q = { onPlanet: false, credits: 0, seedBag: {}, planetCargo: {} }; land(q, wk); const L = w.life, p = w.player, F = Ambient.WORLDS[wk].foot, [fx, fy] = w.farm, printed = () => JSON.parse(L.state()).pop(), step = (x, y) => { const n = printed(); L.foot((x + 0.5) * T, (y + 0.5) * T, 0, 1); return printed() - n; };
          w.fade = w.fadeDir = 0; w.sv.weather = w.def.weather.kind; for (let n = 0; n < 60; n++) tick(1 / 60, q); ck(L && L.world === wk && L.weather === w.def.weather.kind && Math.abs(w.folk[0].x - p.x) < 1 && w.folk.length === w.npcs.length + 1, wk + ': the small life sees the weather and the people');
          ck(step(fx + 1, fy + 1) === 0, wk + ': no footprint on a bed'); const at = [...w.ground.keys()].find(i => w.ground[i] === G.GRASS && !w.stands[i]), road = [...w.ground.keys()].find(i => w.ground[i] === G.PATH && !w.stands[i]); ck(step(at % MW, at / MW | 0) === (F.soft.print ? 1 : 0) && step(road % MW, road / MW | 0) === 0, wk + ': prints only where the ground takes them'); }
        { const inner = buildInterior(w, w.E.find(e => e.ikind)); ck(!inner.life, 'no small life indoors'); }
        // income: work a bed from digging to harvest, count every tap (one per swing, seed, crop and refill), and compare with mining at the same tool level
        // On each world with its own rule: waterings, clearings and the bonus for care. No world may lie more than a third off Mira
        { const rock = l => { const nd = NODES.rock; return (nd.n[0] + nd.n[1]) / 2 * GOODS.stone.sell / hitsOf('rock', {}, l); }, beds = [1, 3, 9];
          const crop = (k, l) => { const c = SEEDS[k], R = RULES[c.home] || {}, d = c.days, p = WORLD_DEFS[c.home].weather.p, drinks = R.moist ? 0 : R.noon ? 2 * d : d, clear = !R.grime ? 0 : R.stops === 1 ? d - 1 : (d - 1) / 2 * (1 + p / (1 + p));   // an ashfall (a share p / (1 + p) of days) buries at once
            const net = (c.n + (R.care || 1) + LUCK) * c.sell - c.cost; return { tap: net / ((1 + drinks + clear) / beds[l - 1] + 1 + 1 + drinks / CAN_HOLDS[l - 1]), day: net / d }; };
          for (const k of Object.keys(SEEDS)) for (const l of [1, 2, 3]) ck(crop(k, l).tap > rock(l), 'level ' + l + ': a tap on cared-for ' + k + ' earns ' + crop(k, l).tap.toFixed(1) + ', on rock ' + rock(l).toFixed(1));
          const mean = (wk, f) => WORLD_DEFS[wk].crops.reduce((n, k) => n + f(k) / 3, 0);
          for (const wk of Object.keys(RULES)) for (const [what, f] of [['bed and day', k => crop(k, 1).day], ...[1, 2, 3].map(l => ['tap at level ' + l, k => crop(k, l).tap])]) { const x = mean(wk, f) / mean('mira', f); ck(Math.abs(x - 1) < 1 / 3, wk + ' earns ' + x.toFixed(2) + ' of Mira, per ' + what); }
          // the same by doing it: one carrot bed, no luck
          const q = { onPlanet: false, credits: 0, seedBag: {}, planetCargo: {} }; land(q, 'mira'); const sv = w.sv, rand = Math.random, i = idx(w.farm[0] + 5, w.farm[1] + 4), go = type => doAction(w, q, { type, i, sp: 'carrot', x: 0, y: 0 }), W0 = w.def.weather; w.def.weather = Object.assign({}, W0, { p: 0 }); Math.random = () => 0.9;
          const grow = (skip) => { let taps = 2; go('till'); go('plant'); q.seedBag.carrot = 3; for (let d = 0; !takes(w, i, 'harvest'); d++) { if (d !== skip) { go('water'); taps++; sv.can = 8; } newDay(w, true); } newDay(w, true); sv.inv.carrot = 0; go('harvest'); return [taps + 1, sv.inv.carrot]; };
          const care = grow(-1), missed = grow(1); Math.random = rand; w.def.weather = W0; ck(care.join() === '6,4' && missed[1] === 3, 'full care gives one crop more (' + care + ' / ' + missed + '), and waiting when ripe costs nothing');
          // old saves: levels start at 1, a big can on any world is a level 2 can, a growing crop goes on
          const old = { onPlanet: false, credits: 0, seedBag: {}, planetCargo: {}, overworld: { mira: { canMax: 8, can: 8, day: 4 }, dusk: { canMax: 14, can: 14, day: 9 } } }; land(old, 'mira'); ck(JSON.stringify(old.tools) === '{"hoe":1,"can":2,"axe":1,"pick":1}' && canMax(old) === 14 && !w.sv.orders, 'an old save has level 1 tools and keeps its big can'); }
        // barn: buy, feed, sleep, collect, cook, order, skip a day; nothing is ever lost
        // fruit trees: bought, set on four beds, grown with and without water, picked twice, moved, felled; what a save can not mean is dropped
        for (const wk of Object.keys(WORLD_DEFS)) for (const row of ORCHARD.TREES.filter(t => t.world === wk)) {
          const q = { onPlanet: false, credits: 9000, seedBag: {}, planetCargo: {} }, W0 = WORLD_DEFS[wk].weather; WORLD_DEFS[wk].weather = { ...W0, p: 0 }; land(q, wk); let sv = w.sv; const [fx, fy] = w.farm, at = idx(fx + 4, fy + 4), to = idx(fx + 1, fy + 5), k = row.fruit[0], name = wk + ', ' + row.name + ': ';
          for (const i of [...four(at, MW), ...four(to, MW)]) { w.ground[i] = G.SOIL; if (!sv.tilled.includes(i)) sv.tilled.push(i); } openShop(w, q, 'buy'); shopTap(w, q, w.dlg.rows.find(r => r.k === row.id)); ck(q.seedBag[row.id] === 1 && q.credits === 9000 - row.sapling, name + 'the sapling is bought'); w.dlg = null; tool = 'hand';
          ck(settable(w, at).includes(row.id) && squareAt(w, at) === at, name + 'it may be set'); sv.crops[at + 1] = { sp: w.def.crops[0], prog: 0, wet: 0 }; ck(weighTree(w, at), name + 'not where something grows'); delete sv.crops[at + 1]; putTree(w, row.id, at); ck(sv.trees[at] && !q.seedBag[row.id] && !takes(w, at - MW, 'plant') && !takes(w, at, 'fill'), name + 'it has its four beds');
          sv.flags.rules = 1; let n = 0; const moist = !!(RULES[wk] || {}).moist, t = () => sv.trees[at], e = () => w.byId['tree_' + at]; while (!laden(t()) && n < 30) { if (!moist && young(t())) { sv.can = 9; doAction(w, q, { type: 'water', i: at + 1 }); ck(t().wet && sv.can === 8, name + 'one can for the whole tree'); } newDay(w, true); n++; } ck(n === row.days, name + 'fruit after ' + n + ' nights');
          const pick = () => doAction(w, q, actionFor(w, q, e().x + 9, e().y + 9)); pick(); n = 0; while (!laden(t()) && n < 30) { newDay(w, true); n++; } pick(); ck(n === row.every && sv.inv[k] === 2 * row.n && q.picked[k] === 1, name + 'picked twice, ' + n + ' nights between'); const gold = q.credits; putTree(w, row.id, to, at); ck(!sv.trees[at] && sv.trees[to] && q.credits === gold - Math.round(row.sapling * ORCHARD.move / 5) * 5, name + 'moved for its fee');
          Object.assign(sv.trees, { 7: { id: 'nothing', prog: 1 }, [MW * 9 - 1]: { id: row.id, prog: 1 }, x: 5 }); const s2 = JSON.parse(JSON.stringify(q)); land(s2, wk); sv = w.sv; ck(Object.keys(sv.trees).join() === String(to) && sv.trees[to].prog === row.days - row.every, name + 'saved, and nonsense dropped'); doAction(w, s2, { type: 'fell', ent: w.byId['tree_' + to] }); ck(!Object.keys(sv.trees).length && sv.inv.wood >= ORCHARD.wood.grown && takes(w, to, 'plant'), name + 'felled'); WORLD_DEFS[wk].weather = W0;
        }
        { const b = { onPlanet: false, credits: 700, seedBag: {}, planetCargo: { carrot: 1 }, overworld: { mira: { day: 5, inv: { grain: 1 } } } }; land(b, 'mira'); const sv = w.sv, row = n => w.dlg.rows[n], tap = (n, mode) => { w.dayT += 1; shopTap(w, b, row(n), mode); }, barn = w.byId.barn;
          ck(sv.barn.length === 0 && sv.day === 5 && sv.inv.grain === 1, 'an old save starts with an empty barn');
          doAction(w, b, actionFor(w, b, barn.x, barn.y - 40)); ck(w.dlg && w.dlg.rows.length === STALLS && !w.dlg.foot, 'the barn opens on empty stalls'); tap(0, 'buyAnimal'); openShop(w, b, 'buy'); tap(3, 'buyAnimal'); ck(b.credits === 100 && sv.barn.length === 2 && w.dlg.tab === 'buy', 'animals are bought in the barn and at the Guild'); shopTap(w, b, row(3), 'buyAnimal'); tap(3, 'buyAnimal'); ck(b.credits === 100 && sv.barn.length === 2, 'not without credits');
          openBarn(w, b); ck(/1 🌾, 1 🥕/.test(w.dlg.foot[0][1]), 'Feed all names the crops, cheapest first (' + w.dlg.foot[0][1] + ')'); shopTap(w, b, {}, 'feedAll'); ck(sv.inv.grain === 0 && b.planetCargo.carrot === 0 && sv.barn.every(a => a.fed === 5), 'fed from the bag, then the hold'); shopTap(w, b, {}, 'feedAll'); w.dlg = null;
          newDay(w, true); openBarn(w, b); ck(sv.barn.every(a => a.ready === 1) && /ready/.test(row(0).sub), 'a fed animal gives one product the next morning'); tap(0, 'collect'); tap(0, 'collect'); ck(sv.inv.milk === 1 && sv.barn[0].ready === 0, 'collected once'); tap(0, 'feed'); ck(sv.barn[0].fed === 5, 'no crop, no meal'); w.dlg = null;
          newDay(w, true); newDay(w, true); ck(sv.barn.length === 2 && sv.barn[0].ready === 0 && sv.barn[1].ready === 1 && sv.barn[0].love === 1, 'unfed days give nothing and take nothing'); openBarn(w, b); ck(/no Milk today/.test(row(0).sub) && row(0).hot, 'the list says so');
          sv.inv.grain = 1; openCraft(w, b); const dish = w.dlg.rows.find(r => r.k === 'dish_mira'); shopTap(w, b, dish); ck(sv.inv.dish_mira === 1 && !sv.inv.milk, 'the product cooks'); w.dlg = null;
          let asked = 0; for (let k = 0; k < 80; k++) { sv.orders = null; fillOrders(w); if (sv.orders.some(o => o.k === 'milk')) asked++; } const herd = sv.barn; sv.barn = []; for (let k = 0; k < 80; k++) { sv.orders = null; fillOrders(w); if (sv.orders.some(o => o.k === 'milk' || o.k === 'dish_mira')) asked = -999; } sv.barn = herd; ck(asked > 0, 'the hall asks for products only of those who keep animals');
          sv.barn[0].fed = sv.day; sv.barn[0].due = 1; sv.time = DAY_END; const back = JSON.parse(JSON.stringify(b)); land(back, 'mira'); ck(w.sv.barn.length === 2 && w.sv.barn[0].ready === 1 && w.animals.length === 2, 'the barn survives saving, and midnight'); w.dlg = null;
          { const A = w.sv.barn[0], dice = Math.random, got = (love, roll) => { Object.assign(A, { love, due: 1, ready: 0, fed: w.sv.day - 1 }); Math.random = () => roll; milk(w.sv.barn, w.sv.day); Math.random = dice; return A.ready; }; ck(got(15, 0.1) === 2 && got(15, 0.9) === 1 && got(14, 0.1) === 1, 'a full heart gives a second product now and then'); } }
        // movement, press gestures and maps, driven like a finger: tap / drag / release / tick
        {
          const s9 = { onPlanet: false, credits: 0, seedBag: {}, planetCargo: {} }; land(s9, 'mira'); w.fade = 0; w.fadeDir = 0; w.npcs = []; tool = 'hoe';
          const p = w.player, W = CONFIG.W, H = CONFIG.H, run = t => { for (let k = 0; k < t * 60; k++) tick(1 / 60, s9); };
          const put = (x, y) => { Object.assign(p, { x, y, vx: 0, vy: 0, path: null, act: null, work: null }); cam.x = x; cam.y = y - 20; run(0.3); };
          const pressAt = (x, y) => OVERWORLD.tap(W / 2 + (x - cam.x) * cam.z, H / 2 + (y - cam.y) * cam.z, s9);
          const fx = w.farm[0] + 5, fy = w.farm[1] + 5, plot = [idx(fx, fy), idx(fx + 1, fy)], at = (tx, ty) => [(tx + 0.5) * T, (ty + 0.5) * T], soil = i => w.ground[i] === G.SOIL, beds = w.sv.tilled.length;
          put(...at(fx, fy)); pressAt(...at(fx, fy)); run(0.15); ck(!soil(plot[0]) && !p.path && !p.act, 'a press alone orders nothing');
          const x0 = p.x; OVERWORLD.drag(40, 0); run(0.4); OVERWORLD.release(); run(0.5); ck(w.sv.tilled.length === beds && p.x > x0 + 20, 'a drag off a farm tile steers and never tills');
          put(...at(fx, fy)); pressAt(...at(fx, fy)); for (let k = 1; k <= 24; k++) { OVERWORLD.drag(k * 1.5, 0); run(0.05); } OVERWORLD.release(); run(0.5); ck(w.sv.tilled.length === beds, 'a slow drag is not a hold');
          put(...at(fx, fy)); pressAt(...at(fx, fy)); OVERWORLD.release(); run(0.3); ck(soil(plot[0]), 'a tap still tills');
          put(...at(fx + 1, fy)); pressAt(...at(fx + 1, fy)); run(0.6); ck(soil(plot[1]), 'a resting press acts without a pointerup'); OVERWORLD.release();
          const free = (x, y) => walkable(w, x, y), tree = w.E.find(e => e.node === 'tree' && [1, 2].every(k => [-1, 0, 1].every(j => free(e.tx + j, e.ty + k))) && pickEntity(w, e.x, e.y - 25) === e), hits = () => isGone(w, tree) ? 0 : w.sv.hits && w.sv.hits[tree.id] != null ? w.sv.hits[tree.id] : 3;
          const byTree = () => { put(tree.x, (tree.ty + 1.6) * T); pressAt(tree.x, tree.y - 25); };
          byTree(); OVERWORLD.drag(0, 40); run(0.3); OVERWORLD.release(); run(0.5); ck(hits() === 3, 'a drag off a tree never chops');
          byTree(); OVERWORLD.release(); run(1.5); ck(hits() === 2, 'a tap is one hit');
          byTree(); run(1.5); ck(hits() === 0, 'holding on a node keeps swinging'); OVERWORLD.release();
          // work: the effect lands on the contact frame, once, however it is interrupted
          { const frames = (done, max) => { let n = 0; while (!done() && n < max) { tick(1 / 60, s9); n++; } return n; }, sv = w.sv, bag = s9.seedBag;
            let bed = -1; for (let i = 0; i < w.farmable.length && bed < 0; i++) { const x = i % MW, y = (i / MW) | 0, a = w.farmable[i] && [0, 1, 2, 3].every(k => walkable(w, x - k, y)) && (tool = 'hoe') && actionFor(w, s9, ...at(x, y)); if (a && a.type === 'till') bed = i; }
            const spot = at(bed % MW, (bed / MW) | 0), near = [spot[0] - 20, spot[1]];
            const clear = () => { p.swing = null; p.carry = null; w.ground[bed] = G.GRASS; delete sv.crops[bed]; sv.tilled = sv.tilled.filter(i => i !== bed); }, tapBed = () => { pressAt(...spot); OVERWORLD.release(); };
            clear(); put(...near); tapBed(); tick(1 / 60, s9); ck(p.swing && p.swing.due && !soil(bed), 'a tap starts the swing at once'); let n = 1 + frames(() => soil(bed), 60);
            ck(n <= 6, 'and lands within 0.1 s (' + n + ' frames)'); ck(swingPhase(p) === MOVES.hoe.hit && Math.abs(Math.sin(p.headTo)) < 0.1 && Math.cos(p.headTo) > 0, 'on the contact frame, facing the tile'); run(1); ck(!p.swing, 'the follow-through ends');
            clear(); put(spot[0] - 3 * T, spot[1]); tapBed(); n = frames(() => soil(bed), 200); ck(n <= Math.ceil(3 * T / WALK * 60) + 5, 'a job walked to is done on arrival (' + n + ' frames)'); ck(spot[0] - p.x > 8, 'from beside the tile');
            clear(); put(...near); tapBed(); tick(1 / 60, s9); pressAt(...spot); OVERWORLD.drag(-40, 0); ck(soil(bed) && !p.swing, 'steering away lands the hit and drops the tool'); run(0.5); OVERWORLD.release(); ck(sv.tilled.filter(i => i === bed).length === 1, 'exactly once');
            clear(); put(...near); pressAt(...spot); frames(() => p.swing && p.swing.due, 60); OVERWORLD.drag(-40, 0); ck(soil(bed) && !p.swing, 'so does dragging off after a hold'); OVERWORLD.release(); run(0.5);
            tool = 'seeds'; bag.carrot = 5; bag.grain = 5; w.seedSel = 0; put(...near); tapBed(); tick(1 / 60, s9); ui = { rects: [{ id: 'tool', tool: 'seeds', x: 0, y: 0, w: 9, h: 9 }] }; OVERWORLD.tap(4, 4, s9); ui = null; run(0.3); ck(sv.crops[bed] && sv.crops[bed].sp === 'carrot' && bag.grain === 5 && w.seedSel === 1, 'switching seeds mid-swing plants the one ordered'); delete sv.crops[bed];
            bag.carrot = 5; w.seedSel = 0; put(...near); tapBed(); tick(1 / 60, s9); tapBed(); run(0.5); ck(sv.crops[bed] && bag.carrot === 4, 'an impatient second tap wastes no seed');
            tool = 'can'; sv.crops[bed].wet = 0; sv.can = 5; put(...near); tapBed(); tick(1 / 60, s9); tapBed(); run(0.5); ck(sv.crops[bed].wet === 1 && sv.can === 4, 'nor water');
            sv.crops[bed].wet = 0; put(...near); tapBed(); tick(1 / 60, s9); openDialog(w, { name: '', text: '' }); run(0.2); ck(sv.crops[bed].wet === 1 && sv.can === 3, 'a dialog cannot swallow the hit'); w.dlg = null;
            sv.crops[bed].wet = 0; sv.can = 0; put(...near); p.swing = null; tapBed(); tick(1 / 60, s9); ck(!p.swing && !sv.crops[bed].wet, 'a dry can is not swung'); sv.can = 5;
            const regrow = () => { delete sv.gone[tree.id]; delete sv.hits[tree.id]; rebuildSolid(w); p.swing = null; };
            regrow(); byTree(); OVERWORLD.release(); run(0.2); for (let k = 0; k < 2; k++) { pressAt(tree.x, tree.y - 25); OVERWORLD.release(); run(0.05); } run(0.2); ck(hits() === 0, 'three quick taps are three hits');
            regrow(); byTree(); const at_ = []; let left = 3; for (let k = 0; k < 120; k++) { tick(1 / 60, s9); if (hits() !== left) { left = hits(); at_.push(k); } } OVERWORLD.release(); ck(at_.length === 3 && at_.every((v, i) => !i || Math.abs(v - at_[i - 1] - WORK_GAP * 60) <= 1), 'held swings keep their pace (' + at_ + ')');
            regrow(); put(tree.x, (tree.ty + 2.6) * T); pressAt(tree.x, tree.y - 25); OVERWORLD.release(); frames(() => p.swing, 60); ck(p.swing && !p.swing.due, 'the wind-up starts on the way'); OVERWORLD.tap(W / 2, H / 2, s9); OVERWORLD.drag(0, 40); run(0.5); OVERWORLD.release(); ck(hits() === 3 && !p.swing, 'turning back before arrival strikes nothing');
            // no rig (or its context lost): the sprite draws
            const sh = _shadow, got = []; _shadow = {}; if (!rigged()) { p.fig = { c: { draw: () => { got.push('rig'); return true; } } }; drawPlayer(new Proxy({}, { get: (o, k) => k in o ? o[k] : () => { got.push(k); } }), p); p.fig = null; ck(!got.includes('rig') && (got.includes('fill') || got.filter(k => k === 'drawImage').length === 2), 'the sprite stands in for the rig'); } _shadow = sh;
            clear(); regrow(); }
          // the tool bar and strokes: one drag per row, from a bed only
          { const sv = w.sv, bag = s9.seedBag, [x0, y0] = [w.farm[0], w.farm[1] + 4], row = [0, 1, 2, 3, 4, 5, 6, 7].map(k => idx(x0 + k, y0)), n = f => row.filter(f).length, mid = () => put(...at(x0 + 3.5, y0 + 1));
            const finish = () => { let k = 0; while ((p.queue || p.act || p.swing) && k++ < 1200) tick(1 / 60, s9); return k; }, stroke = (a, b) => { pressAt(...at(a, y0)); const d = (b - a) * T; for (let k = 1; k <= 12; k++) { OVERWORLD.drag(d * k / 12, 0); tick(1 / 60, s9); } OVERWORLD.release(); };
            for (const i of row) { delete sv.crops[i]; w.ground[i] = G.GRASS; } sv.tilled = sv.tilled.filter(i => !row.includes(i)); p.swing = null;
            for (const id of ['hand', 'hoe', 'seeds', 'can']) { tool = id; mid(); const x = p.x; pressAt(...at(x0, y0)); OVERWORLD.drag(40, 0); run(0.4); ck(p.x > x + 20 && !p.queue, id + ': a drag from grass steers'); OVERWORLD.release(); run(0.3); } ck(!n(soil), 'and digs nothing');
            tool = 'hand'; mid(); pressAt(...at(x0 + 3, y0)); OVERWORLD.release(); run(1.5); ck(!n(soil), 'Hand never digs');
            tool = 'hoe'; pressAt(...at(x0, y0)); OVERWORLD.release(); finish(); ck(soil(row[0]) && n(soil) === 1, 'a tap digs one bed'); mid(); stroke(x0, x0 + 7); ck(p.queue && p.queue.length >= 6, 'a drag from a bed queues the row'); finish(); ck(n(soil) === 8 && sv.tilled.filter(i => row.includes(i)).length === 8, 'and digs it, each bed once');
            tool = 'hand'; bag.carrot = 9; w.seedSel = 0; pressAt(...at(x0 + 2, y0)); OVERWORLD.release(); run(1.5); ck(!n(i => sv.crops[i]) && bag.carrot === 9, 'Hand never plants'); mid(); { const x = p.x; pressAt(...at(x0 + 2, y0)); OVERWORLD.drag(40, 0); run(0.4); OVERWORLD.release(); ck(p.x > x + 20 && !p.queue, 'Hand steers from an empty bed'); }
            tool = 'seeds'; bag.carrot = 6; mid(); stroke(x0, x0 + 7); finish(); ck(n(i => sv.crops[i]) === 6 && bag.carrot === 0, 'seeds run out cleanly'); bag.carrot = 5; mid(); stroke(x0, x0 + 7); finish(); ck(n(i => sv.crops[i]) === 8 && bag.carrot === 3, 'planted beds are skipped');
            for (const i of row) sv.crops[i].wet = 0; sv.crops[row[1]].wet = 1; sv.crops[row[2]].prog = 9; tool = 'can'; sv.can = 8; mid(); stroke(x0, x0 + 7); const f = finish(); ck(sv.can === 2 && n(i => sv.crops[i].wet) === 7 && !sv.crops[row[2]].wet, 'one drag waters the row; wet and ripe beds cost no water'); ck(f < 8 * 60, 'in good time (' + f + ' frames)');
            for (const i of row) sv.crops[i].wet = 0; sv.can = 3; mid(); stroke(x0 + 7, x0); finish(); ck(sv.can === 0 && n(i => sv.crops[i].wet) === 3 && !p.queue, 'a dry can ends the stroke');
            for (const i of row) sv.crops[i].prog = 9; sv.crops[row[4]].prog = 0; tool = 'hand'; sv.inv.carrot = 0; mid(); stroke(x0, x0 + 7); finish(); ck(n(i => sv.crops[i]) === 1 && sv.crops[row[4]] && sv.inv.carrot >= 7, 'one drag harvests the ripe beds');
            tool = 'seeds'; bag.carrot = 9; mid(); stroke(x0, x0 + 3); stroke(x0 + 5, x0 + 7); finish(); ck(n(i => sv.crops[i]) === 8, 'a second stroke joins the first');
            for (const i of row) sv.crops[i].wet = 0; tool = 'can'; sv.can = 8; mid(); stroke(x0, x0 + 7); run(1); const wet = n(i => sv.crops[i].wet); steer_(); ck(!p.queue && wet >= 1 && n(i => sv.crops[i].wet) <= wet + 1 && 8 - sv.can === n(i => sv.crops[i].wet), 'steering away stops the row'); function steer_() { OVERWORLD.tap(W / 2, H / 2 + 200, s9); OVERWORLD.drag(0, 40); run(0.5); OVERWORLD.release(); run(0.3); }
            // levels 2 and 3: the tool reaches ahead along the stroke, so a row of eight takes three swings
            { const rows = [0, -1, 1].flatMap(k => row.map(i => i + k * MW)), clear = () => { for (const i of rows) { delete sv.crops[i]; w.ground[i] = G.GRASS; } sv.tilled = sv.tilled.filter(i => !rows.includes(i)); p.swing = null; }, m = f => rows.filter(f).length;
              let swings = 0; const was = p.jolt; const count = () => { let k = 0; swings = 0; p.jolt = 0; while ((p.queue || p.act || p.swing) && k++ < 1200) { const j = p.jolt; tick(1 / 60, s9); if (p.jolt > j) swings++; } };
              for (const l of [2, 3]) for (const back of [false, true]) { const [a, b] = back ? [x0 + 7, x0] : [x0, x0 + 7], all = l === 2 ? 8 : 24; clear(); s9.tools.hoe = s9.tools.can = l; w.ground[idx(a, y0)] = G.SOIL; sv.tilled.push(idx(a, y0)); w.ground[idx(back ? a - 1 : a + 1, y0)] = G.GRASS;
                tool = 'hoe'; mid(); stroke(a, b); count(); ck(m(soil) === all && new Set(sv.tilled).size === sv.tilled.length && swings <= 4, 'hoe level ' + l + (back ? ' leftwards' : '') + ': ' + m(soil) + ' beds in ' + swings + ' swings');
                for (const i of rows.slice(0, all)) sv.crops[i] = { sp: 'carrot', prog: 0, wet: 0 }; sv.crops[row[3]].wet = 1; tool = 'can'; sv.can = 30; mid(); stroke(a, b); count(); ck(m(i => sv.crops[i] && sv.crops[i].wet) === all && sv.can === 31 - all && swings === 3, 'can level ' + l + (back ? ' leftwards' : '') + ': wet beds cost no water, ' + swings + ' swings'); }
              for (const i of rows) sv.crops[i].wet = 0; sv.can = 4; mid(); pressAt(...at(x0 + 3, y0)); OVERWORLD.release(); count(); ck(sv.can === 0 && m(i => sv.crops[i].wet) === 4 && sv.crops[row[3]].wet, 'a can that runs dry waters the bed you tapped first'); clear(); s9.tools.hoe = s9.tools.can = 1; p.jolt = was; }
            for (const i of row) { delete sv.crops[i]; w.ground[i] = G.GRASS; } sv.tilled = sv.tilled.filter(i => !row.includes(i)); tool = 'hoe'; p.swing = null; }
          // legs follow the ground: blocked = idle, a walk starts on frame 1, footfalls every half stride
          const steer = (dx, dy) => { OVERWORLD.tap(W / 2, H / 2, s9); OVERWORLD.drag(dx, dy); }, fh = w.byId.farmhouse;
          put(fh.x, (fh.ty + 1.6) * T); steer(0, -40); run(1); const wy = p.y; run(0.5); ck(p.y === wy && !p.walking && p.speed === 0 && p.gait === 0, 'pushing a wall stands idle'); ck(Math.abs(p.heading + Math.PI / 2) < 0.01, 'heading faces the push'); OVERWORLD.release();
          let lane = null; for (let y = MH >> 1; y < MH - 12 && !lane; y++) for (let x = 14; x < MW - 30 && !lane; x++) { let k = 0; while (k < 12 && free(x + k, y) && free(x + k, y - 1)) k++; if (k === 12) lane = at(x, y); }
          let falls = 0; const play = typeof AUDIO !== 'undefined' && AUDIO.play; if (play) AUDIO.play = n => { if (/^ow_step/.test(n)) falls++; };
          put(...lane); steer(40, 0); let first = null; for (let k = 0; k < 60 && first == null; k++) { tick(1 / 60, s9); if (p.walking) first = p.gait; } ck(first != null, 'steering sets off'); const g0 = p.gait, d0x = p.x; run(1.5);
          if (play) AUDIO.play = play;
          ck(first < STRIDE / 8, 'a walk starts on its first frame'); ck(Math.abs((p.gait - g0) - (p.x - d0x)) < 0.01 && p.x > d0x + 150, 'the cycle advances by distance moved'); ck(!play || falls === Math.floor(p.gait / STRIDE * 2), 'one footfall per half stride'); ck(Math.abs(p.speed - WALK) < 1 && Math.abs(Math.sin(p.heading)) < 0.01, 'speed and heading are live');
          OVERWORLD.drag(30, 30); run(0.6); ck(Math.abs(Math.sin(p.heading) - Math.SQRT1_2) < 0.01, 'heading takes any angle'); OVERWORLD.release(); run(0.6); ck(!p.walking && p.gait === 0, 'letting go stands idle');
          // maps, drawn into a recording context at a fractional phone scale
          let calls = []; const K = 2.2051, rec = new Proxy({}, { get: (o, k) => k in o ? o[k] : k === 'getTransform' ? () => ({ a: K, d: K, e: 0, f: 0 }) : k === 'measureText' ? s => ({ width: String(s).length * 7 }) : (...a) => { calls.push([k, ...a]); } });
          const hud = () => { calls = []; mm = { world: w, cv: 'terrain', t: w.dayT }; drawHUD(rec, s9); const c = calls.find(q => q[0] === 'drawImage' && q[1] === 'terrain'); return { x: c[6], y: c[7], w: c[8], h: c[9], turn: calls.filter(q => q[0] === 'rotate').pop()[1] }; };
          const inside = m => m.x <= MM.x() + 0.5 && m.y <= MM.y + 0.5 && m.x + m.w >= MM.x() + MM.s - 0.5 && m.y + m.h >= MM.y + MM.s - 0.5;
          for (const [x, y] of [[T, T], [MW * T - T, MH * T - T], [T, MH * T - T], [MW * T - T, T]]) { p.x = x; p.y = y; ck(inside(hud()), 'minimap window stops at the world edge'); }
          for (let k = 0; k < 9; k++) { p.x = MW / 2 * T + k * 2.5; const m = hud(), px = m.x * K; ck(Math.abs(px - Math.round(px)) < 1e-6, 'minimap terrain sits on whole device pixels'); }
          p.heading = 0.7; ck(hud().turn === 0.7, 'minimap arrow shows the heading');
          const mapTap = (tx, ty) => { w.bigMap = true; ck(hud().turn === p.heading, 'big map arrow shows the heading'); const r = ui.rects.find(q => q.id === 'bigmap'); OVERWORLD.tap(r.ox + (tx + 0.5) * r.sc, r.oy + (ty + 0.5) * r.sc, s9); OVERWORLD.release(); ui = null; };
          const n0 = w.sv.tilled.length; put(...at(fx, fy + 3)); mapTap(fx + 2, fy); ck(!w.bigMap && p.path && !p.act, 'big-map tap orders a walk'); run(2); ck(w.sv.tilled.length === n0 && Math.hypot(p.x - (fx + 2.5) * T, p.y - (fy + 0.5) * T) < 12, 'big-map tap arrives without tilling');
          const t2 = w.E.find(e => e.node === 'tree' && !isGone(w, e) && free(e.tx, e.ty + 1)); put(t2.x, (t2.ty + 1.6) * T); mapTap(t2.tx, t2.ty); run(1); ck(!(w.sv.hits && w.sv.hits[t2.id]) && !isGone(w, t2), 'big-map tap on a tree does not chop');
          // messages wrap inside the screen and stay clear of the minimap
          if (typeof toasts !== 'undefined') { const keep = toasts.slice(), msg = 'Salvaged: 4 Wood, 3 Berries, 2 Carrot seeds, 2 Grain seeds, 1 Berry Jam, 1 Fertilizer'; toasts.length = 0; toasts.push({ text: msg, col: '#abcdef', age: 1, life: 9 }); hud(); toasts.length = 0; toasts.push(...keep);
            const said = calls.filter(q => q[0] === 'fillText' && msg.indexOf(q[1]) >= 0 && q[1].length > 8); ck(said.length > 1 && said.map(q => q[1]).join(' ') === msg && said.every(q => q[1].length * 7 <= W - 24 && q[3] - 13 >= MM.y + MM.s), 'long messages wrap below the minimap'); }
          ptr = null; mm = null; ui = null;
        }
        testScreen(ck);
        // every registered world builds on the shared gameplay
        for (const wk of Object.keys(WORLD_DEFS)) {
          const s3 = { onPlanet: false, credits: 50, seedBag: { carrot: 1 }, planetCargo: {} };
          land(s3, wk);
          const pl = w.player, gd = w.byId.guild;
          ck(w.def === WORLD_DEFS[wk] && s3.onPlanet, wk + ': lands');
          ck(walkable(w, Math.floor(pl.x / T), Math.floor(pl.y / T)), wk + ': spawn walkable');
          ck(!!findPath(w, Math.floor(pl.x / T), Math.floor(pl.y / T), gd.tx, gd.ty + 1), wk + ': guild reachable');
          ck(!!findPath(w, Math.floor(pl.x / T), Math.floor(pl.y / T), w.grove[0], w.grove[1]), wk + ': grove reachable');
          ck(!!findPath(w, Math.floor(pl.x / T), Math.floor(pl.y / T), w.byId.farmhouse.tx, w.byId.farmhouse.ty + 1), wk + ': farmhouse reachable');
          ck(!!findPath(w, Math.floor(pl.x / T), Math.floor(pl.y / T), w.byId.hall.tx, w.byId.hall.ty + 1), wk + ': hall reachable');
          ck(!!w.E.find(e => e.use === 'craft'), wk + ': craft bench placed');
          for (const n of w.npcs) ck(walkable(w, Math.floor(n.x / T), Math.floor(n.y / T)), wk + ': npc ' + n.id + ' walkable');
          const [ffx, ffy] = w.farm, fi = idx(ffx + 5, ffy + 4); pl.x = (ffx + 5.5) * T; pl.y = (ffy + 5.5) * T;
          const a1 = (tool = 'hoe') && actionFor(w, s3, (ffx + 5.5) * T, (ffy + 4.5) * T); ck(a1 && a1.type === 'till', wk + ': plot tills'); doAction(w, s3, a1); ck(w.ground[fi] === G.SOIL, wk + ': soil set');
          const a2 = (tool = 'seeds') && actionFor(w, s3, (ffx + 5.5) * T, (ffy + 4.5) * T); ck(a2 && a2.type === 'plant', wk + ': soil plants');
          const treeE = w.E.find(e => e.node === 'tree'), rockE = w.E.find(e => e.node === 'rock'), berryE = w.E.find(e => e.node === 'berry');
          ck(treeE && rockE && berryE && treeE.key.indexOf('node_' + WORLD_DEFS[wk].set) === 0, wk + ': species keyed to its set');
          if (typeof ART_MANIFEST !== 'undefined' && !LandAreas.WORLDS[wk]) { const missing = new Set(); for (const e of w.E) if (e.key && !ART_MANIFEST[e.key]) missing.add(e.key); ck(!missing.size, wk + ': unregistered art keys ' + [...missing].join(',')); }
          ck(w.byId.farmhouse.key.indexOf(WORLD_DEFS[wk].bldgPrefix || ('bldg_' + WORLD_DEFS[wk].set + '_')) === 0, wk + ': buildings keyed to its set');
          if (wk === 'mira') { const P0 = PLANS.mira, [ox, oy] = P0.origin, L = P0.legacy[0]; const s4 = { overworld: { mira: { tilled: [30 * L + 14], crops: { [30 * L + 15]: { sp: 'carrot', prog: 1, wet: 0 } }, gone: { n_44_4: 5 } } } }; const sv4 = ensureSave(s4, 'mira'); ck(sv4.tilled[0] === idx(14 + ox, 30 + oy) && !!sv4.crops[idx(15 + ox, 30 + oy)] && sv4.gone['n_' + (44 + ox) + '_' + (4 + oy)] === 5 && sv4.mw === MW, 'legacy save remaps into the shifted settlement'); ck(MW >= 140 && w.trails.length >= 3, 'map is wilderness-sized with trails');
            const site = w.E.find(e => e.kind === 'site' && !e.event); ck(!!site && site.key.indexOf('site_' + WORLD_DEFS[wk].set) === 0, 'salvage sites placed, keyed to set');
            if (site) { const s5 = { credits: 0, seedBag: {} }, inv0 = JSON.stringify(w.sv.inv); for (let k = 0; k < SITES[site.site].hits; k++) doAction(w, s5, { type: 'salvage', ent: site, x: site.x, y: site.y }); ck(JSON.stringify(w.sv.inv) !== inv0 || Object.keys(s5.seedBag).length > 0, 'salvage yields loot'); ck(w.sv.gone[site.id] === w.sv.day + SITE_RESET && isGone(w, site), 'stripped site resets later'); }
            const n0 = w.E.length; let spawned = 0; for (let k = 0; k < 6 && !spawned; k++) { tickEvents(w); spawned = w.sv.events.length; } ck(spawned > 0 && w.E.length > n0 && w.byId[w.sv.events[0].id], 'crash events spawn as site entities'); w.sv.day += EVENT_DAYS; tickEvents(w); ck(w.sv.events.every(ev => ev.until > w.sv.day), 'expired events are dropped');
            ck(w.plots.length === 3 && !w.byId.plot_west && farmsOwned(w) === 0, 'no single field is for sale any more');
            { const pl = w.lots.find(q => q.kind !== 'homestead'), sv = w.sv; sv.plots[pl.id] = 1; const own = buildWorld(wk, sv), n = own.farmable.reduce((a, b) => a + b, 0) - w.farmable.reduce((a, b) => a + b, 0); delete sv.plots[pl.id];
              ck(n > 20 && own.plots.length === 4 && own.E.some(e => e.id && e.id.indexOf('pf_') === 0) && plotBlockers(own, pl, true).length === 0, 'who bought a field keeps it: farmable, fenced, cleared'); sv.ground = 48; ck(farmsOwned(w) === 1, 'bought ground counts as a farm'); }
            { const hs = w.plots.filter(p => p.kind === 'homestead'); ck(hs.length === 3 && hs.every(h => w.byId['hh_' + h.id + '_house'] && w.byId['plot_' + h.id]), 'three derelict homesteads placed'); ck(new Set(hs.map(h => Math.round(Math.atan2(h.cy - w.farm[1], h.cx - w.farm[0]) / (Math.PI * 2 / 3)))).size >= 2, 'homesteads spread around the town');
              const h = hs[0], s7 = { credits: 5000, seedBag: {}, planetCargo: {} }; openHomesteadDialog(w, s7, h); ck(w.dlg && w.dlg.choices.length === 1 && /job first/.test(w.dlg.text), 'homestead deed gated on the quest line'); w.dlg = null;
              for (const q of questChain(w.def)) w.sv.quests[q] = 2; openHomesteadDialog(w, s7, h); ck(w.dlg && w.dlg.choices.length === 2, 'deed offered after quests'); w.dlg.choices[0][1](); w.dlg = null;
              ck(w.sv.plots[h.id] === 1 && s7.credits === 5000 - h.price, 'deed bought');
              openHomesteadDialog(w, s7, h); ck(w.dlg && /choke|Clear/.test(w.dlg.text), 'repair blocked by overgrowth'); w.dlg = null;
              for (const e of plotBlockers(w, h)) w.sv.gone[e.id] = w.sv.day + 5; for (const k of Object.keys(h.repair)) w.sv.inv[k] = h.repair[k];
              openHomesteadDialog(w, s7, h); ck(w.dlg && w.dlg.choices.length === 2 && /Repair/.test(w.dlg.choices[0][0]), 'repair offered with materials'); w.dlg.choices[0][1](); w.dlg = null;
              const house = w.byId['hh_' + h.id + '_house'], well = w.byId['hh_' + h.id + '_well']; let ft = 0; for (let y = h.r[1]; y <= h.r[3]; y++) for (let x = h.r[0]; x <= h.r[2]; x++) ft += w.farmable[idx(x, y)];
              ck(w.sv.plots[h.id] === 2 && house && house.use === 'bed' && well && well.kind === 'well' && ft > 40 && (w.sv.inv.wood | 0) === 0 && !w.byId['plot_' + h.id], 'repaired homestead: bed, well, farmable, materials spent');
              ck(farmsOwned(w) === 2 && standing(w) === 2 && rankName(w) === 'Landholder', 'standing counts working farms');
              const run = () => { openHall(w, s7, 'standing'); const d = w.dlg; shopTap(w, s7, {}, 'mayor'); return d; }, d0 = run(); ck(/Standing: Landholder/.test(d0.text) && d0.rows[0].label === '○ Working farms 2/4' && !w.sv.flags.mayor, 'hall shows standing, no run yet'); w.dlg = null;
              for (const h2 of hs.slice(1)) { w.sv.plots[h2.id] = 2; setHomestead(w, h2, 2, false); } ck(standing(w) === 4, 'top rank at four farms');
              ck(run().rows.map(r => r.label[0]).join('') === '✓✓○✓' && !w.sv.flags.mayor, 'mayor run gated on friends/credits'); w.dlg = null;
              for (const f of w.def.folk.slice(0, MAYOR_FRIENDS)) w.sv.friend[f.id] = 6; s7.credits = MAYOR_FEE; ck(run().rows.every(r => r.label[0] === '✓'), 'mayor run offered'); w.dlg = null;
              ck(w.sv.flags.mayor === 1 && s7.credits === 0 && rankName(w) === 'Mayor', 'elected mayor');
              const relics = w.E.filter(e => e.kind === 'relic'); ck(relics.length === CAVES.STONES, 'glyph stones scattered');
              { const s9 = {}; analyzeRelic(w, s9, relics[3]); ck(w.dlg && /Glyph Stone 1\//.test(w.dlg.name) && w.sv.lore.length === 1, 'first stone reveals entry 1 whichever it is'); w.dlg = null; analyzeRelic(w, s9, relics[0]); ck(w.sv.lore.length === 2 && w.sv.flags['relic_' + relics[0].id] === 2, 'second stone reveals entry 2'); w.dlg = null; analyzeRelic(w, s9, relics[3]); ck(w.sv.lore.length === 2 && /Stone 1\//.test(w.dlg.name), 're-reading a stone repeats its entry'); w.dlg = null; }
              const doors = w.E.filter(e => e.kind === 'door'); ck(doors.length === 4 && doors.every(d => d.key.indexOf('dng_' + w.def.set) === 0), 'four interior entrances placed');
              const outer = w, OM = [MW, MH], wd = w.byId.door_wreck1, s8 = { credits: 0, seedBag: {} };
              w.sv.quests['q_core_' + w.key] = 1; const inner = buildInterior(outer, wd);
              ck(inner.rooms.length >= 3 && inner.byId.exit && inner.E.filter(e => e.kind === 'chest').length >= 1 && walkable(inner, Math.floor(inner.player.x / T), Math.floor(inner.player.y / T)), 'freighter interior: rooms, exit, chests, walkable spawn');
              const core = inner.byId['core_' + w.key]; ck(!!core && core.kind === 'pickup', 'power core spawns while the quest is active');
              // every room of every interior must be reachable once the minable plugs are gone
              // (findPath's nearest-tile fallback hides a walled-off room, so BFS the tiles)
              { let bad = [];
                for (const d of doors) { const inn = buildInterior(outer, d); for (const e of inn.E) if (e.kind === 'node') w.sv.gone[e.id] = w.sv.day + 1; rebuildSolid(inn);
                  const seen = new Uint8Array(inn.plan.size[0] * inn.plan.size[1]), q = [[Math.floor(inn.player.x / T), Math.floor(inn.player.y / T)]]; seen[q[0][1] * inn.plan.size[0] + q[0][0]] = 1;
                  for (let qi = 0; qi < q.length; qi++) { const [x, y] = q[qi]; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy, i = ny * inn.plan.size[0] + nx; if (!walkable(inn, nx, ny) || seen[i]) continue; seen[i] = 1; q.push([nx, ny]); } }
                  for (const r of inn.rooms) { let ok = false; for (let y = r.y0; y <= r.y1 && !ok; y++) for (let x = r.x0; x <= r.x1; x++) if (seen[y * inn.plan.size[0] + x]) { ok = true; break; } if (!ok) bad.push(d.id + ':' + r.cx + ',' + r.cy); }
                  for (const e of inn.E) if (e.kind === 'node') delete w.sv.gone[e.id]; }
                MW = inner.plan.size[0]; MH = inner.plan.size[1];   // buildInterior moved the globals; the freighter checks below need theirs back
                ck(bad.length === 0, 'every interior room reachable (lanterns/chests/shrine off the corridor mouths)' + (bad.length ? ' — blocked: ' + bad.join(' ') : '')); }
              for (const e of inner.E) if (e.kind === 'node') w.sv.gone[e.id] = w.sv.day + 1;   // pretend the plugs are mined
              rebuildSolid(inner); ck(!!findPath(inner, Math.floor(inner.player.x / T), Math.floor(inner.player.y / T), core.tx, core.ty), 'core reachable once plugs are cleared');
              for (const e of inner.E) if (e.kind === 'node') delete w.sv.gone[e.id];
              const chest = inner.E.find(e => e.kind === 'chest'), inv1 = JSON.stringify(w.sv.inv); w = inner; doAction(inner, s8, { type: 'chest', ent: chest, x: chest.x, y: chest.y }); ck(chest.opened && w.sv.flags[chest.id] === 1 && JSON.stringify(w.sv.inv) !== inv1, 'chest rolls loot once');
              doAction(inner, s8, { type: 'pickup', ent: core, x: core.x, y: core.y }); ck((w.sv.inv.power_core | 0) === 1 && w.sv.flags['core_' + w.key] === 1 && !inner.byId['core_' + w.key], 'power core picked up');
              w = outer; MW = OM[0]; MH = OM[1]; const inner2 = buildInterior(outer, wd); ck(!inner2.byId['core_' + w.key] && inner2.byId[chest.id].opened, 'interior state persists (core gone, chest open)'); w = outer; MW = OM[0]; MH = OM[1]; w.state = s7; const c0 = s7.credits; newDay(w, false); ck(s7.credits > c0, 'mayor collects the morning levy'); w.state = null; } }
          const Dk = WORLD_DEFS[wk], qids = Object.keys(Dk.quests);
          land({ onPlanet: false, credits: 50, seedBag: {}, planetCargo: {} }, wk);
          // three homesteads and a step of ground = the mayor's rank; every deed can be walked to
          { const near = (tx, ty) => { const q = findPath(w, Math.floor(w.player.x / T), Math.floor(w.player.y / T), tx, ty), e = q && q[q.length - 1]; return !!e && Math.hypot(e.x / T - tx - 0.5, e.y / T - ty - 0.5) < 1.5; };
            ck(w.plots.length === 3 && w.plots.filter(h => h.kind === 'homestead').every(h => w.byId['hh_' + h.id + '_house']) && w.plots.every(h => w.byId['plot_' + h.id] && near(w.byId['plot_' + h.id].tx, w.byId['plot_' + h.id].ty)), wk + ': three homesteads for sale, all reachable');
            for (const h of w.plots) { w.sv.plots[h.id] = 2; setHomestead(w, h, 2, false); } w.sv.ground = 48; ck(mayorEligible(w).rank, wk + ': they and more ground at home reach the mayor rank');
            for (const e of w.E) if (e.kind === 'node') w.sv.gone[e.id] = 99; rebuildSolid(w); ck(w.plots.every(h => near((h.r[0] + h.r[2]) >> 1, h.r[1] + 3)), wk + ': all three farms can be walked into once the way is cleared'); }
          { const bl = w.E.filter(e => e.kind === 'bldg' && e.fh), fg = w.byId.h6;
            ck(bl.every(b => b === fg || Math.abs(b.ty - fg.ty) > 3 || Math.abs(b.x - fg.x) >= (b.w + fg.w) / 2), wk + ': forge clear of its neighbours');
            ck(w.E.every(e => !e.rail || (w.ground[idx(e.tx, e.ty)] === G.WATER && !bl.some(b => { const x0 = b.tx - Math.floor(b.fw / 2); return e.ty <= b.ty && e.ty > b.ty - b.fh && e.tx >= x0 && e.tx < x0 + b.fw; }))), wk + ': no bridge rail inside a building'); }
          { const trader = Dk.folk[2].name, elder = Dk.folk[5].name; w.dlg = null; openShop(w, s3); ck(w.dlg.name.indexOf(trader + ' · ') === 0, wk + ': shop names the local trader');
            doAction(w, s3, { type: 'use', ent: w.byId.cantina }); ck(w.dlg.text.indexOf(elder) < 0 && w.dlg.name === w.byId.cantina.name, wk + ': no elder in the cantina by day'); w.sv.time = 18; settleFolk(w); doAction(w, s3, { type: 'use', ent: w.byId.cantina }); ck(w.dlg.text.indexOf(elder) > 0, wk + ': cantina names the local elder in the evening'); w.dlg = null; w.sv.time = 9; settleFolk(w);
            const keep = typeof toasts !== 'undefined' ? toasts.slice() : null; s3.seedBag = {}; doAction(w, s3, { type: 'plant', i: 0, x: 0, y: 0 });
            if (keep) { ck(toasts.length && toasts[toasts.length - 1].text.indexOf(trader + ' at the ' + w.byId.guild.name) > 0, wk + ': no-seeds message names the local trader'); toasts.length = 0; toasts.push(...keep); } }
          { const rgb = gt => [1, 3, 5].map(k => parseInt(groundCol(Dk, gt).slice(k, k + 2), 16)), kinds = [G.GRASS, G.ROAD, G.WATER, G.SOIL].map(rgb);
            ck(kinds.every((a, i) => kinds.every((b, j) => j <= i || Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) > 30)), wk + ': ground, roads, liquid and soil differ on the map'); }
          ck(Dk.crops.length === 3 && Dk.crops.every(c => SEEDS[c] && SEEDS[c].home === wk), wk + ': three native crops');
          if (typeof ART_MANIFEST !== 'undefined' && !LandAreas.WORLDS[wk]) ck(Dk.crops.every(c => [1, 2, 3].every(st => ART_MANIFEST[SEEDS[c].key + st])), wk + ': crop art registered');
          ck(Dk.folk.every(f => !f.gift || SEEDS[f.gift].home === wk), wk + ': gifts are native seeds');
          { const M3 = w.E.filter(e => e.model && !e.lm); ck(M3.length === (wk === 'mira' ? 3 : 0), wk + ': only the Mira farm has building models');   // same solid tiles as the sprites, so no save loses a bed
            if (typeof BldgRig !== 'undefined') ck(M3.every(e => { const d = BldgRig.DEFS[e.model]; return d && d.fw === (e.fw || 1) && d.fh === (e.fh || 1) && d.left === Math.floor((e.fw || 1) / 2) && (e.kind === 'well' || walkable(w, e.tx, e.ty + 1)); }), wk + ': models keep the footprint and the door tile is free'); }
          // landmarks: added to a finished map. PLACED is every tree, rock, wreck, door, stone and homestead as the build before them placed it, with the stakes of the field that was for sale then.
          { const PLACED = { mira: 1145621577, cinder: 2561745244, sorn: 1429275631, dusk: 3031593430, vesper: 1617927748, selene: 103084848 }, s4 = { onPlanet: false, credits: 0, seedBag: {}, planetCargo: {} }; land(s4, wk);
            const all = w.E.filter(e => e.tx != null && e.kind !== 'npc' && e.kind !== 'landmark' && !e.pen).map(e => [e.kind, e.key, Math.round(e.x), Math.round(e.y)].join()).concat(['sign', 'way_' + w.def.set + '_signpost', ((w.lots[0].r[0] + w.lots[0].r[2] >> 1) + 0.5) * T, Math.round((w.lots[0].r[1] + 1.95) * T)].join()).sort().join('|'); let h = 2166136261; for (let i = 0; i < all.length; i++) h = Math.imul(h ^ all.charCodeAt(i), 16777619) >>> 0;
            ck(h === PLACED[wk], wk + ': nothing on the map has moved (' + h + ')');
            const pt = [Math.floor(w.player.x / T), Math.floor(w.player.y / T)], reach = () => { const seen = new Set([idx(...pt)]), q = [...seen]; for (const i of q) for (const j of [i + 1, i - 1, i + MW, i - MW]) if (!seen.has(j) && !w.solid[j]) { seen.add(j); q.push(j); } return seen; }, on = reach();
            ck(w.marks.length === 4 && new Set(w.marks.map(e => e.lm.region)).size === 4 && w.marks.every(e => LandmarkRig.DEFS[e.model].world === wk), wk + ': four landmarks in four regions');
            ck(w.marks.every(e => on.has(idx(e.tx, e.ty + 1)) && w.ground[idx(e.tx, e.ty + 1)] === G.ROAD), wk + ': a path leads to each landmark, with every tree standing');
            ck(w.marks.every(e => { let ok = true; for (let k = 0; k < e.fw; k++) for (let y = e.ty - e.fh + 1; y <= e.ty; y++) ok = ok && !!w.solid[idx(e.tx - e.left + k, y)] === !(e.open || []).includes(k); return ok && (e.open || []).every(k => on.has(idx(e.tx - e.left + k, e.ty - e.fh))); }), wk + ': arches let you through, the rest is solid');
            // the pen: by the barn, shut, on free ground, and the animals stay in it and apart
            { const [x0, y0, x1, y1] = w.pen ? w.pen.r : [0, 0, 0, 0], barn = w.byId.barn, mine = w.E.filter(e => e.pen), was = new Set(), hit = [];
              for (const e of w.E) if (e.tx != null && !e.pen) footprint(e, i => was.add(i)); for (const e of mine) footprint(e, i => { if (was.has(i) || w.farmable[i] || GFAM[w.ground[i]] !== 0) hit.push(e.id); });
              ck(w.pen && Math.hypot((x0 + x1) / 2 - barn.tx, (y0 + y1) / 2 - barn.ty) < 14 && !hit.length, wk + ': a pen stands on free ground by the barn (' + hit + ')');
              let shut = true, open = 0; for (let y = y0 - 1; y <= y1 + 1; y++) for (let x = x0 - 1; x <= x1 + 1; x++) if ((x >= x0 && x <= x1) || (y >= y0 && y <= y1)) { shut = shut && !!w.solid[idx(x, y)]; if (on.has(idx(x, y))) open++; } ck(shut && !open && on.has(idx(barn.tx, barn.ty + 1)) && on.has(idx(w.byId.pen_gate.tx, y1 + 2)), wk + ': the pen is shut, barn door and gate can be reached');
              ck([1, 2, 3, 4].every(() => { w.dlg = { shop: true }; w.hush = 0; s4.credits = ANIMAL_PRICE; w.dayT += 1; shopTap(w, s4, {}, 'buyAnimal'); return s4.credits === 0; }) && w.animals.length === STALLS && new Set(w.sv.barn.map(a => a.name)).size === STALLS, wk + ': four animals, four names'); w.dlg = null; w.fade = w.fadeDir = 0;
              for (const a of w.sv.barn) a.fed = w.sv.day; let near = 1e9, out = 0, went = 0; const [l, tp, r, b] = w.pen.box, at0 = w.animals.map(n => n.x);
              for (let k = 0; k < 9000; k++) { for (const n of w.animals) tickAnimal(n, 1 / 30); w.animals.forEach((n, i) => { if (n.x < l - 1 || n.x > r + 1 || n.y < tp - 1 || n.y > b + 1) out++; went = Math.max(went, Math.abs(n.x - at0[i])); for (const o of w.animals.slice(i + 1)) near = Math.min(near, apart(n, o)); }); }
              ck(near >= w.pen.gap - 1 && !out && went > 40, wk + ': animals keep apart (' + near.toFixed(0) + ') and stay in the pen while they roam');
              const A = ANIMALS[wk], dear = Math.max(...w.def.crops.map(k => SEEDS[k].sell)); ck(GOODS[A.good].sell > dear && GOODS[A.good].sell < dear * 1.5 && GOODS['dish_' + wk].sell > GOODS[A.good].sell + SEEDS[feedOf(wk)[0]].sell && cargoKeys().includes(A.good), wk + ': feeding pays a little better than selling any native crop, cooking more, and the hold takes it'); }
            const e0 = w.marks[0], far = e => lootFor(w, e).rich - (SITES[e.site].rich | 0), wrecks = w.E.filter(e => e.kind === 'site').sort((a, b) => farOut(w, a) - farOut(w, b)); ck(far(wrecks[wrecks.length - 1]) > far(wrecks[0]) && w.marks.every(e => { const L = landmarkLoot(w, e); return wrecks.every(q => farOut(w, q) > farOut(w, e) + 8 || L.rolls[0] + L.rich >= SITES[q.site].rolls[0] + lootFor(w, q).rich); }), wk + ': loot grows with distance and is best at landmarks');
            // the dark map
            ck(explored(w) >= 8 && explored(w) < 25 && known(w, w.farm[0], w.farm[1]) && w.npcs.every(n => known(w, Math.floor(n.x / T), Math.floor(n.y / T))) && w.marks.every(e => !known(w, e.tx, e.ty)), wk + ': only the settlement is on the map at first (' + explored(w) + '%)');
            { const c0 = s4.credits, d = w.marks[1]; look(w, d.tx, d.ty + 1); ck(w.sv.flags[d.id] === 1 && known(w, d.tx - 12, d.ty) + known(w, d.tx + 12, d.ty) > 0 && w.card.text === d.lm.region, wk + ': reaching a landmark names it and opens the land around it');
              doAction(w, s4, { type: 'landmark', ent: d }); const inv0 = JSON.stringify([w.sv.inv, s4]); ck(w.sv.flags[d.id] === 2 && w.sv.inv.crystal >= 2 && s4.credits > c0, wk + ': a landmark pays'); doAction(w, s4, { type: 'landmark', ent: d }); ck(JSON.stringify([w.sv.inv, s4]) === inv0, wk + ': once'); w.dlg = null; }
            { const c0 = s4.credits, S0 = w.seenN, pay = []; w.state = s4; for (const i of reach()) { look(w, i % MW, (i / MW) | 0); if (s4.credits !== c0 + pay.reduce((a, b) => a + b, 0)) pay.push(s4.credits - c0 - pay.reduce((a, b) => a + b, 0)); }
              ck(w.seenN > S0 && explored(w) === 100 && pay.join() === '200,600', wk + ': all of it can be explored on foot, and 50% and 100% pay once (' + explored(w) + '%, ' + pay + ')'); }
            const kept = w.sv.seen; land(s4, wk); ck(w.sv.seen === kept && explored(w) === 100, wk + ': the map is saved'); }
          // a save from before the dark map: beds, crops and farms stay, what was found stays on the map, nothing else shows
          { const M = MW, W0 = w.lots[0], [fx, fy] = w.farm, hs = w.plots.filter(h => h.kind === 'homestead'), site = w.E.filter(e => e.kind === 'site')[5], tree = w.E.filter(e => e.node === 'tree').pop(), stone = w.byId.relic_1, beds = [fy * M + fx + 5, (W0.r[1] + 1) * M + W0.r[0] + 1, (hs[0].r[1] + 4) * M + hs[0].r[0] + 1, (hs[1].r[1] + 4) * M + hs[1].r[0] + 6], lm = w.marks[2];
            const old = { v: 1, day: 9, time: 9, mw: MW, mh: MH, ox: PLANS[wk].origin[0], oy: PLANS[wk].origin[1], tilled: beds.slice(), crops: { [beds[1]]: { sp: Dk.crops[0], prog: 2, wet: 1 }, [beds[3]]: { sp: Dk.crops[1], prog: 1, wet: 0 } }, plots: { [W0.id]: 1, homestead1: 2, homestead2: 2 }, gone: { [site.id]: 12, [tree.id]: 11, i_cave1_5_5: 30 }, hits: {}, flags: { seeded: true, welcomed: 1, relic_relic_1: 1 }, lore: [0], inv: { wood: 7 }, quests: {}, events: [{ id: 'ev_8_0_9_9', type: 'cache', tx: lm.tx, ty: lm.ty, until: 11 }] };
            const s5 = { onPlanet: false, credits: 77, seedBag: {}, planetCargo: {}, overworld: { [wk]: JSON.parse(JSON.stringify(old)) } }; land(s5, wk); const sv = w.sv;
            ck(sv.tilled.join() === beds.join() && JSON.stringify(sv.crops) === JSON.stringify(old.crops) && beds.every(i => w.ground[i] === G.SOIL) && JSON.stringify([sv.gone, sv.plots, sv.inv, sv.lore]) === JSON.stringify([old.gone, old.plots, old.inv, old.lore]), wk + ': an old save keeps its beds, crops, farms and finds');
            ck(w.marks.every(e => { const x0 = e.tx - e.left; return w.plots.every(p => p.r[2] < x0 - 1 || p.r[0] > x0 + e.fw || p.r[3] < e.ty - e.fh || p.r[1] > e.ty + 1); }), wk + ': no landmark on farm land');
            ck([site, tree, stone, w.byId.door_cave1, ...beds.map(i => ({ tx: i % MW, ty: (i / MW) | 0 }))].every(e => known(w, e.tx, e.ty)) && explored(w) < 45 && w.marks.some(e => !known(w, e.tx, e.ty)), wk + ': an old save keeps what it found on the map, and only that');
            const ev = sv.events[0], e = w.byId.ev_8_0_9_9; ck(ev && ev.found && e && !w.marks.some(m => Math.abs(m.tx - e.tx) < 2 && Math.abs(m.ty - e.ty) < 1), wk + ': a crash under a landmark is moved beside it'); }
          // crashes, hints and taps into the dark
          { const s6 = { onPlanet: false, credits: 0, seedBag: {}, planetCargo: {} }; land(s6, wk); const sv = w.sv, ev = { id: 'ev_1_0_3_3', type: 'cache', tx: w.marks[3].tx, ty: w.marks[3].ty + 1, until: 4 }; sv.events = [ev]; const e = spawnEvent(w, ev), a = searchArea(ev);
            ck(lostCrashes(w).length === 1 && Math.hypot(a.x - ev.tx, a.y - ev.ty) < a.r, wk + ': crash news is a circle round the wreck'); look(w, ev.tx + 5, ev.ty); ck(ev.found && !lostCrashes(w).length, wk + ': seen from nearby, it is on the map'); removeEntity(w, e); sv.events = [];
            const outer = w, cave = buildInterior(w, w.byId.door_cave1); w = cave; doAction(w, s6, { type: 'shrine', ent: { id: 'sh_x' } }); w = outer; [MW, MH] = PLANS[wk].size; const told = Object.keys(sv.marks); ck(told.length === 1 && foundOut(w, w.byId[told[0]]) && !known(w, w.byId[told[0]].tx, w.byId[told[0]].ty), wk + ': a shrine marks a wreck on the map');
            const d = w.marks[0], p = w.player; w.fade = 0; w.dlg = null; orderAction(w, s6, { type: 'walk', x: 0, y: 0, goal: { tx: d.tx, ty: d.ty + 1 }, dark: true }); const last = p.path && p.path[p.path.length - 1]; ck(last && known(w, Math.floor(last.x / T), Math.floor(last.y / T)) && Math.hypot(last.x / T - d.tx, last.y / T - d.ty) < Math.hypot(p.x / T - d.tx, p.y / T - d.ty), wk + ': a tap into the dark walks to its edge'); }
          // the vault: sealed until the jobs are done, opened in a scene, the turning ring, its relic; an old save that emptied the cave here
          // Rooms: each opens on its building, everything in it can be reached, and what is done there works
          { const s8 = { onPlanet: false, credits: 9000, seedBag: {}, planetCargo: {} }; land(s8, wk); const outer = w, sv = w.sv, size = [MW, MH], home = w.byId.farmhouse, back = () => { w = outer; [MW, MH] = size; }; sv.time = 18; settleFolk(w);
            for (const id in ROOMS) for (const l of id === 'farmhouse' ? [1, 2, 3] : [1]) {
              sv.house = l; const b = outer.byId[id], r = buildInterior(outer, b), p = r.player, seen = new Set([idx(Math.floor(p.x / T), Math.floor(p.y / T))]); for (const i of seen) for (const j of [i + 1, i - 1, i + MW, i - MW]) if (!r.solid[j]) seen.add(j);
              const things = r.E.filter(e => e.kind === 'thing'); ck(things.length > 1 && seen.has(idx(r.byId.exit.tx, r.byId.exit.ty)) && things.every(e => e.seats.every(q => seen.has(idx(...q)))), wk + ': every use in ' + id + l + ' can be reached');
              const keeper = r.npcs.find(n => n.keeper); ck(id === 'farmhouse' ? !keeper : !!keeper && things.some(e => e.counter), wk + ': ' + id + ' has its keeper'); if (id === 'cantina') ck(r.npcs.length === 3, wk + ': the elder and the wanderer spend the evening in the cantina');
              w = r; for (const e of things) { r.dlg = null; r.journal = null; for (const n of r.npcs) n.later = true; doAction(r, s8, { type: 'use', ent: e }); ck(!!(r.dlg || r.journal), wk + ': ' + e.id + ' in ' + id + ' does something'); } back();
            }
            sv.house = 1; setHouse(outer); const inner = buildInterior(outer, home); w = inner; Object.assign(sv.inv, { plank: 60, brick: 40, carrot: 40 });
            const press = m => shopTap(w, s8, w.dlg.rows.find(r => r.acts.some(a => a[0] === m) && (m !== 'store' && m !== 'take' || r.k === 'carrot')), m);
            openChest(w, s8); for (let i = 0; i < 35; i++) press('store'); ck(sv.chest.carrot === 30 && sv.inv.carrot === 10, wk + ': the first chest holds 30'); press('take'); ck(sv.chest.carrot === 29 && sv.inv.carrot === 11, wk + ': and gives back');
            w.dlg = null; sv.inv.plank = 5; openHouse(w, s8); press('build'); ck(sv.house === 1 && s8.credits === 9000 && /^⚠ 15 more planks needed/.test(w.dlg.rows[0].label), wk + ': no house without the planks'); sv.inv.plank = 45; sv.chest.plank = 5;
            for (const l of [2, 3]) { openHouse(w, s8); press('build'); ck(sv.house === l, wk + ': house level ' + l); w.fade = w.fadeDir = 0; w.afterFade = null; } openHouse(w, s8); ck(!w.dlg.rows.length && s8.credits === 6100 && !sv.inv.plank && !sv.chest.plank && sv.inv.brick === 10, wk + ': paid from the bag, then the chest'); w.dlg = null;
            { const has = l => w.dlg.choices.find(c => c[0] === l), at = t => { sv.time = t; w.dlg = null; openBed(w, s8); return has('Sleep'); };
              for (const t of [DAY_START, 12, BEDTIME - 0.01]) { const d = sv.day; ck(!at(t) && /from 6 pm/.test(w.dlg.text) && has('Close') && sv.day === d && !w.fadeDir, wk + ': no sleep by day, and the bed says when (' + t + ')'); }
              for (const t of [BEDTIME, 21, DAY_END - 0.06]) { const d = sv.day, bed = at(t); ck(!!bed, wk + ': the bed takes you at ' + t); bed[1](); w.afterFade(); w.afterFade = null; w.fade = w.fadeDir = 0; w.dlg = null; ck(sv.day === d + 1 && sv.time === DAY_START, wk + ': and the next morning comes'); }
              for (const t of [3, 11, 19, 23.99]) { const q = JSON.parse(JSON.stringify({ ...s8, onPlanet: false })); q.overworld[wk].time = t; const keep = w, size = [MW, MH]; land(q, wk); const d = w.sv.day; w.dlg = w.card = null; w.sv.time = Math.max(w.sv.time, DAY_END - 0.05); for (let n = 0; n < 400 && w.sv.day === d; n++) tick(0.05, q); ck(w.sv.day === d + 1 && w.sv.time < 7, wk + ': a game saved at ' + t + ' and staying up both end in a morning'); w = keep; [MW, MH] = size; } }
            const night = sv.day; newDay(w, true); ck(sv.day === night + 1 && w === inner && !!w.card && MW === inner.plan.size[0], wk + ': a night in your own bed'); back(); ck(outer.npcs.every(n => n.in), wk + ': everybody is in at six');
            ck(home.model === outer.def.set + '_house_3' && !walkable(outer, home.tx + 2, home.ty) && walkable(outer, home.tx, home.ty + 1), 'the farmhouse has grown outside');
            sv.flags.mayor = 1; deputise(outer); ck(outer.npcs[3].name === 'Deputy ' + WORLD_DEFS[wk].folk[3].name.split(' ').pop() && WORLD_DEFS[wk].folk[3].name.indexOf('Deputy') < 0, wk + ': the old leader is deputy');
            Object.assign(sv.inv, { plank: 40, brick: 40 }); const paved = () => { let n = 0; for (let x = outer.street[0]; x <= outer.street[1]; x++) if (outer.ground[idx(x, outer.street[2])] === G.PATH) n++; return n; }, p0 = paved();
            for (const id of ['stall', 'lamps', 'road']) { w.hush = 0; openHall(w, s8, 'projects'); shopTap(w, s8, w.dlg.rows.find(r => r.id === id), 'project'); w.hush = 0; const c = s8.credits; shopTap(w, s8, w.dlg.rows.find(r => r.id !== id && !sv.town[r.id]) || w.dlg.rows[0], 'project'); ck(pending(sv) === id && s8.credits === c, wk + ': one project at a time'); w.dlg = null; for (let i = 0; i < TOWN[id].days; i++) newDay(w, true); }
            const where = q => q.E.filter(e => /^town_/.test(e.id)).map(e => e.id + e.tx + ',' + e.ty).sort().join(), at = where(outer), st = outer.byId.town_stall; ck(!!st && at.split('town_lamps').length > 3 && paved() > p0, wk + ': stall, lamps and road are built');
            const reach = new Set([idx(home.tx, home.ty + 1)]); for (const i of reach) for (const j of [i + 1, i - 1, i + MW, i - MW]) if (j >= 0 && j < outer.solid.length && !outer.solid[j]) reach.add(j);
            ck(outer.E.filter(e => e.use && e.use !== 'craft').every(e => reach.has(idx(e.tx, e.ty + 1))), wk + ': every door can still be reached'); doAction(w, s8, { type: 'use', ent: st }); ck(w.dlg && w.dlg.name.indexOf(outer.byId.guild.name) > 0, wk + ': the stall trades'); w.dlg = null;
            const tree = outer.E.filter(e => e.node && Math.abs(e.tx - outer.street[0]) < 40 && Math.abs(e.ty - outer.street[2]) < 9); for (const e of tree) sv.gone[e.id] = 999; land(s8, wk); ck(where(w) === at, wk + ': the town stands where it stood, trees or none'); for (const e of tree) delete sv.gone[e.id]; }
          { const s7 = { onPlanet: false, credits: 0, seedBag: {}, planetCargo: {} }; land(s7, wk); const sv = w.sv, seal = w.byId.door_cave2, use = () => doAction(w, s7, { type: 'use', ent: seal }), run = (n, stop) => { for (let i = 0; i < n * 60 && !(stop && stop()); i++) tick(1 / 60, s7); };
            for (let n = 0; n < 3; n++) sv.flags['x_' + wk + '_cave2_' + n] = 1; sv.gone.i_cave2_9_9 = 30; sv.inv.crystal = 5; run(2);
            use(); ck(w.dlg && !w.scene && !sv.flags.vault_open && (known(w, seal.tx, seal.ty) || !foundOut(w, seal)), wk + ': the vault is sealed while jobs are open'); w.dlg = null;
            for (const q of questChain(w.def)) sv.quests[q] = 2; ck(foundOut(w, seal), wk + ': with the jobs done the map marks the vault');
            seal.pic = { left: 1, fw: 3, fh: 1, top: 152, smoke: [] }; use(); const t0 = sv.time; run(2); ck(w.scene && !w.dlg && sv.flags.vault_open === 1 && sv.time === t0, wk + ': the door opens in a scene'); press(200, 300, s7); ck(!w.scene && w.fadeDir > 0 && !w.dlg, wk + ': a tap skips it, and in he goes');
            w.fade = w.fadeDir = 0; w.afterFade = null; use(); ck(!w.scene && w.fadeDir > 0, wk + ': it stays open'); const outer = w; run(3, () => w !== outer && !w.fadeDir); const v = w.vault, p = w.player; ck(!!v && p.y > v.y, wk + ': the way in leads to the vault');
            const tapRing = () => orderAction(w, s7, actionFor(w, s7, v.x, v.y - 40)), stuck = () => vaultHit(w, p.x, p.y);
            ck(/gap/.test(vaultHint()), wk + ': a clue at the ring'); v.turn = Math.PI; tapRing(); run(3); ck(!w.dlg && !atPlinth(w, p.x, p.y) && !hasRing(wk, s7), wk + ': the stones bar the way while the gap is elsewhere');
            p.x = v.x; p.y = v.y + 78; v.turn = 0.3; { const a0 = Math.atan2(p.x - v.x, p.y - v.y); run(6); ck(Math.atan2(p.x - v.x, (p.y - v.y) / SY) > a0 + 0.8 && !stuck(), wk + ': stones that meet the hero carry him along, and he is not caught in them'); }
            p.x = v.x; p.y = v.y + 140; v.turn = -0.25; tapRing(); run(4, () => w.dlg); ck(w.dlg && w.dlg.ring === wk && w.dlg.choices[0][0] === 'Take it' && atPlinth(w, p.x, p.y), wk + ': through the gap to the relic'); ck(!vaultHint(), wk + ': no clue once inside');
            const b4 = JSON.stringify(sv.inv); w.dlg.choices[0][1](); w.dlg = null; ck(sv.flags['relic_ring_' + wk] === 1 && hasRing(wk, s7) && ringsFound(s7) === 1 && JSON.stringify(sv.inv) === b4 && sv.flags['x_' + wk + '_cave2_2'] === 1, wk + ': whoever emptied the old cave keeps the loot and still earns the ring');
            openRing(w, s7); ck(w.dlg.choices[0][0] === 'Close', wk + ': once'); w.dlg = null; v.turn = 0; p.x = v.x; p.y = v.y + 30; orderAction(w, s7, actionFor(w, s7, w.byId.exit.x, w.byId.exit.y - 10)); run(8, () => w === outer); ck(w === outer && MW === PLANS[wk].size[0], wk + ': and out again'); }
          // the rings' powers hold on this world whichever world they came from
          { const with_ = (...ks) => { const o = {}; for (const k of ks) o[k] = { flags: { ['relic_ring_' + k]: 1 } }; return { onPlanet: false, credits: 0, seedBag: {}, planetCargo: {}, overworld: o }; }, go = (...ks) => { const q = with_(...ks); land(q, wk); return q; }, rand = Math.random;
            let q = go('mira'); const sp = Dk.crops[0], seeds = q.seedBag[sp] | 0; Math.random = () => 0.2; w.sv.crops[9] = { sp, prog: 9, wet: 0 }; doAction(w, q, { type: 'harvest', i: 9, x: 0, y: 0 }); Math.random = () => 0.3; w.sv.crops[9] = { sp, prog: 9, wet: 0 }; doAction(w, q, { type: 'harvest', i: 9, x: 0, y: 0 }); Math.random = rand; ck(q.seedBag[sp] === seeds + 1, wk + ': Seed Ring');
            q = go('cinder'); for (const node of ['tree', 'rock', 'berry']) { const e = w.E.find(e => e.node === node); let n = 0; while (!isGone(w, e) && n < 9) { doAction(w, q, { type: 'node', ent: e }); n++; } ck(n === (node === 'berry' ? 1 : 2), wk + ': Forge Ring, ' + node); }
            q = go('sorn'); doAction(w, q, { type: 'refill' }); ck(w.sv.can === 14, wk + ': Valve Ring'); land(q, wk); ck(w.sv.can === 14, wk + ': a full can stays full on landing');
            q = go('vesper'); ck(w.E.filter(e => e.kind === 'relic').every(e => foundOut(w, e)) && w.E.some(e => e.kind === 'site' && !foundOut(w, e)), wk + ': Listening Ring');
            if (wk !== 'selene') { go(); const plain = explored(w); q = go('selene'); ck(explored(w) >= plain + 20 && explored(w) < 50, wk + ': Watcher Ring (' + plain + ' to ' + explored(w) + '%)'); }
            q = go(); ck(ringsFound(q) === 0 && canMax(q) === 8 && hitsOf('tree', q) === 3, wk + ': no ring, no power');
            if (wk === 'selene') { q = go(...Object.keys(RINGS)); w.sv.quests = {}; for (const k of questChain(w.def)) w.sv.quests[k] = 2; w.sv.flags.vault_open = 1; const outer = w; enterInterior(w, q, w.byId.door_cave2); const run = (n, stop) => { for (let i = 0; i < n * 60 && !(stop && stop()); i++) tick(1 / 60, q); };
              run(3, () => w !== outer && !w.fadeDir); run(5, () => GAME._vn); ck(GAME._vn && GAME._vn.id === 'warden_01' && !w.sv.flags.ending, 'six rings: the panel lights and the ending plays'); for (let i = 0; i < 40 && GAME._vn; i++) GAME.vnAdvance(); ck(!GAME._vn && w.sv.flags.ending === 1 && titled(q), 'and grants the title'); run(6); ck(!GAME._vn && w.vault.end == null, 'once');
              const out = w.parent; w = out; [MW, MH] = PLANS[wk].size; } }
          // orders: three at a time, paid 1.5 to 3x, filled from bag and hold; the forge and its levels; the sprinkler
          { const q = { onPlanet: false, credits: 0, seedBag: {}, planetCargo: {} }; land(q, wk); const sv = w.sv, hall = () => { w.hush = 0; doAction(w, q, { type: 'use', ent: w.byId.hall }); return w.dlg.rows; }, O = () => sv.orders;
            newDay(w, true); ck(!sv.orders, wk + ': no order runs out before the first visit');
            let ok = true, short = 9, long = 0; for (let n = 0; n < 60; n++) { sv.orders = null; hall(); ok = ok && O().length === 3 && O().every(o => { const x = o.pay / (o.n * GD(o.k).sell); short = Math.min(short, o.until - sv.day); long = Math.max(long, o.until - sv.day); return x >= 1.5 && x <= 3; }) && SEEDS[O()[0].k].home === wk && SEEDS[O()[1].k].home !== wk && canMake({ inv: { [Dk.crops[0]]: 9, [Dk.crops[1]]: 9, [Dk.crops[2]]: 9, berry: 9 } }, RECIPES.find(r => r.id === O()[2].k)); }
            ck(ok && short >= 3 && long <= 8, wk + ': three orders, one of them for another world, 1.5 to 3x, ' + short + ' to ' + long + ' days');
            const [home, haul] = O(), row = o => w.dlg.rows.find(r => r.order === o); sv.inv[home.k] = home.n - 1; hall(); shopTap(w, q, row(home)); ck(O().includes(home) && q.credits === 0 && sv.inv[home.k] === home.n - 1, wk + ': one short delivers nothing');
            q.planetCargo[haul.k] = haul.n + 2; hall(); shopTap(w, q, row(haul)); ck(q.credits === haul.pay && q.planetCargo[haul.k] === 2 && O().length === 3 && !O().includes(haul) && O()[1].k !== haul.k, wk + ': an order is filled from the ship\'s hold and a new one comes');
            sv.inv[O()[1].k] = 99; hall(); shopTap(w, q, w.dlg.rows[1]); const c1 = q.credits, k1 = O()[1].k; sv.inv[k1] = 99; shopTap(w, q, w.dlg.rows[1]); ck(q.credits === c1 && sv.inv[k1] === 99, wk + ': a double tap delivers once');
            q.planetCargo[home.k] = 5; hall(); shopTap(w, q, row(home)); ck(q.credits === c1 + home.pay && !sv.inv[home.k] && q.planetCargo[home.k] === 4, wk + ': the bag goes first, the hold makes up the rest');
            const left = O().slice(), c2 = q.credits, last = Math.max(...left.map(o => o.until)); while (sv.day < last) { newDay(w, true); ck(left.every(o => O().includes(o) === (o.until >= sv.day)) && O().length === 3, wk + ': orders last to their day'); } newDay(w, true); ck(q.credits === c2 && !left.some(o => O().includes(o)), wk + ': a missed order costs nothing');
            // the forge
            const pt = [Math.floor(w.player.x / T), Math.floor(w.player.y / T)], way = findPath(w, ...pt, w.byId.h6.tx, w.byId.h6.ty + 1), end = way[way.length - 1]; ck(Math.hypot(end.x / T - w.byId.h6.tx - 0.5, end.y / T - w.byId.h6.ty - 1.5) < 0.5, wk + ': the forge door can be walked to');
            const forge = (id) => { w.hush = 0; doAction(w, q, { type: 'use', ent: w.byId.h6 }); shopTap(w, q, w.dlg.rows.find(r => r.id === id)); }; sv.inv.ore = 5; sv.inv.crystal = 99; q.credits = 9999; q.planetCargo = {}; forge('hoe'); ck(q.tools.hoe === 1 && sv.inv.ore === 5, wk + ': no upgrade without the ore');
            q.planetCargo.ore = 95; forge('sprinkler'); ck(!sv.inv.sprinkler, wk + ': the sprinkler comes after the level 3 can'); for (const id of TOOL_IDS) { forge(id); ck(q.tools[id] === 2, wk + ': ' + id + ' level 2'); if (id === 'hoe') { ck(!sv.inv.ore && q.planetCargo.ore === 94 && sv.inv.crystal === 97 && q.credits === 9849, wk + ': paid from bag and hold'); shopTap(w, q, w.dlg.rows[0]); ck(q.tools.hoe === 2, wk + ': a double tap buys one level'); } forge(id); ck(q.tools[id] === 3, wk + ': ' + id + ' level 3'); } forge('sprinkler'); ck(sv.inv.sprinkler === 1 && sv.can === 20, wk + ': sprinkler bought, the can comes full'); w.dlg = null;
            ck(['tree', 'rock', 'ore', 'crystal', 'rubble', 'berry'].map(n => [1, 2, 3].map(l => hitsOf(n, q, l)).join('')).join() === '321,321,432,321,211,111', wk + ': axe and pick need fewer hits');
            { const e = w.E.find(e => e.node === 'rock'), rand = Math.random; Math.random = () => 0; sv.inv.stone = 0; sv.hits[e.id] = 3; doAction(w, q, { type: 'node', ent: e }); ck(isGone(w, e) && sv.inv.stone === 2, wk + ': level 3 splits a rock at one blow, even one begun before'); delete sv.gone[e.id]; q.overworld.cinder = Object.assign(q.overworld.cinder || {}, { flags: Object.assign((q.overworld.cinder || {}).flags || {}, { relic_ring_cinder: 1 }) }); ck(hitsOf('rock', q, 2) === 1 && hitsOf('ore', q, 1) === 4, wk + ': the Forge Ring saves a hit on top of the level'); doAction(w, q, { type: 'node', ent: e }); ck(sv.inv.stone === 5, wk + ': or gives one more stone'); Math.random = rand; }
            // sprinkler: a dry field of nine, one night
            const [fx, fy] = w.farm, mid = idx(fx + 4, fy + 4); tool = 'hoe'; w.player.x = (fx + 4.5) * T; w.player.y = (fy + 5.6) * T; let a = actionFor(w, q, (fx + 4.5) * T, (fy + 4.5) * T); doAction(w, q, a); const nine = [mid, ...around(mid, MW)]; ck(a.type === 'till' && nine.every(i => w.ground[i] === G.SOIL && sv.tilled.filter(j => j === i).length === 1), wk + ': the level 3 hoe digs 3x3');
            tool = 'hand'; a = actionFor(w, q, a.x, a.y); ck(a.type === 'piece', wk + ': with a sprinkler in the bag, the Hand sets it on an empty bed'); doAction(w, q, a); w.dlg.choices[0][1](); w.dlg = null; ck(sv.sprinklers[mid] && !sv.inv.sprinkler && !takes(w, mid, 'plant'), wk + ': and it takes up that bed');
            for (const i of around(mid, MW)) sv.crops[i] = { sp: Dk.crops[0], prog: 0, wet: 0 }; if (wk === 'dusk') sv.lanterns[mid - 2] = sv.lanterns[mid + 2] = 1; if (wk === 'selene') sv.domes[mid] = 1; sv.weather = 'clear'; const W0 = w.def.weather; w.def.weather = Object.assign({}, W0, { p: 0 }); newDay(w, true); const wet = around(mid, MW).filter(i => sv.crops[i].wet).length; newDay(w, true); ck(wet === 8 && around(mid, MW).every(i => sv.crops[i].prog === 1.5 && sv.crops[i].wet), wk + ': it waters eight beds every morning'); w.def.weather = W0;
            const kept = JSON.parse(JSON.stringify(q)); land(kept, wk); ck(w.sv.sprinklers[mid] && kept.tools.axe === 3, wk + ': tools and sprinklers are saved'); doAction(w, kept, actionFor(w, kept, a.x, a.y)); w.dlg.choices[0][1](); w.dlg = null; ck(!w.sv.sprinklers[mid] && w.sv.inv.sprinkler === 1, wk + ': and it can be taken up again'); tool = 'hand'; }
          testRule(wk, ck);
          testAreas(wk, ck);
          land({ onPlanet: false, credits: 50, seedBag: {}, planetCargo: {} }, wk);
          { const n = w.npcs[0], p = w.player, a0 = [p.x, p.y, w.dlg]; p.x = n.x - 40; p.y = n.y - 30; n.path = [{ x: n.x + 200, y: n.y }]; n.talkT = 0;   // a long talk: stays put, faces the hero, then walks where it looks
            openDialog(w, { name: n.name, npc: n, text: 'x' }); for (let k = 0; k < 400; k++) tickNPC(n, 1 / 60); ck(talksTo(n) && !n.path && Math.abs(n.heading - Math.atan2(-30, -40)) < 1e-6, wk + ': stays and faces the hero for the whole talk');
            w.dlg = null; n.talkT = 0; n.path = [{ x: n.x, y: n.y + 60 }]; tickNPC(n, 1 / 60); ck(!talksTo(n) && Math.abs(n.heading - Math.PI / 2) < 1e-6, wk + ': looks where it walks'); n.path = null; [p.x, p.y, w.dlg] = a0; }
          ck(new Set(w.npcs.map(n => n.look)).size === 9 && w.npcs.find(n => n.def.kid).look.build === 'kid' && w.npcs[5].look.id.indexOf('elder') > 0, wk + ': nine looks, the child is a child and the elder an elder');
          ck(Dk.folk.length === 9 && new Set(Dk.folk.map(f => f.id)).size === 9, wk + ': nine unique folk');
          ck(qids.length === 4 && qids.every(q => { const Qd = Dk.quests[q]; return Dk.folk.some(f => f.id === Qd.giver && f.quest === q) && Object.keys(Qd.need).every(k => GD(k) && (!SEEDS[k] || SEEDS[k].home === wk)) && (!Qd.after || Dk.quests[Qd.after]) && Qd.intro.length && Qd.remind.length && Qd.done.length; }), wk + ': quest line valid');
          ck(qids.filter(q => !Dk.quests[q].after).length === 1, wk + ': one chain root');
          ck(w.npcs.every(n => n.key === 'folk_' + Dk.set + '_' + folkArt(Dk.set, n.def.slot) && n.look && n.look.set === Dk.set && n.key.endsWith(n.look.slot)), wk + ': folk keyed to its set, sprite and look alike');
          if (WORLD_DEFS[wk].liquid === 'lava') { const wt = []; for (let i = 0; i < w.ground.length; i++) if (w.ground[i] === G.WATER) { wt.push(i); break; } if (wt.length) { const a3 = actionFor(w, s3, (wt[0] % MW + 0.5) * T, ((wt[0] / MW | 0) + 0.5) * T); ck(a3.type !== 'refill', wk + ': lava does not refill'); } }
        }
      } catch (e) { fails.push('FAIL: exception ' + (e && e.stack || e)); }
      swapBack(); Math.random = dice; Object.assign(input, saveInput); toasts.splice(0, toasts.length, ...saveToasts);
      ({ w, chunks, cast, zoomTgt, tool, parts, floats, hitFx, rain } = live); [MW, MH] = saveSize; Object.assign(cam, saveCam); pats = {}; tapMark = ptr = ui = null; _testing = false;
      return fails;
    },
  };
})();

// Surface sound set — tiny synth cues on the shared AUDIO module (no assets).
if (typeof AUDIO !== 'undefined' && AUDIO.SOUNDS) Object.assign(AUDIO.SOUNDS, {
  ow_step_grass(a, t0) { a._noise(t0, { dur: 0.05, vol: 0.035, fr0: 700, fr1: 300 }); },
  ow_step_dirt(a, t0)  { a._noise(t0, { dur: 0.06, vol: 0.05, fr0: 400, fr1: 150 }); },
  ow_dig(a, t0)        { a._noise(t0, { dur: 0.16, vol: 0.14, fr0: 500, fr1: 120 }); a._tone(t0, { type: 'sine', f0: 140, f1: 70, dur: 0.14, vol: 0.1 }); },
  ow_chop(a, t0)       { a._noise(t0, { dur: 0.09, vol: 0.16, fType: 'bandpass', fr0: 900, fr1: 300 }); a._tone(t0, { type: 'triangle', f0: 220, f1: 110, dur: 0.1, vol: 0.12 }); },
  ow_mine(a, t0)       { a._noise(t0, { dur: 0.07, vol: 0.16, fType: 'highpass', fr0: 2500 }); a._tone(t0, { type: 'square', f0: 1400, f1: 900, dur: 0.05, vol: 0.05 }); },
  ow_pick(a, t0)       { a._tone(t0, { type: 'sine', f0: 660, f1: 880, dur: 0.08, vol: 0.08 }); },
  ow_fall(a, t0)       { a._noise(t0, { dur: 0.35, vol: 0.18, fr0: 600, fr1: 80 }); a._tone(t0 + 0.05, { type: 'sine', f0: 110, f1: 50, dur: 0.3, vol: 0.14 }); },
  ow_plant(a, t0)      { a._tone(t0, { type: 'sine', f0: 520, f1: 780, dur: 0.09, vol: 0.09 }); },
  ow_water(a, t0)      { a._noise(t0, { dur: 0.3, vol: 0.08, fType: 'bandpass', fr0: 1800, fr1: 700 }); },
  ow_harvest(a, t0)    { a._notes(t0, [659.25, 987.77], 0.07, 0.09, 'triangle'); },
  ow_coin(a, t0)       { a._notes(t0, [1046.5, 1318.5], 0.05, 0.08, 'square'); },
  ow_quest(a, t0)      { a._notes(t0, [523.25, 659.25, 783.99, 1046.5], 0.1, 0.09, 'triangle'); },
  ow_morning(a, t0)    { a._notes(t0, [392, 523.25, 659.25], 0.16, 0.07, 'sine'); },
  ow_talk(a, t0)       { a._tone(t0, { type: 'sine', f0: 620, f1: 700, dur: 0.05, vol: 0.05 }); },
  ow_ui(a, t0)         { a._tone(t0, { type: 'sine', f0: 900, dur: 0.04, vol: 0.05 }); },
  ow_deny(a, t0)       { a._tone(t0, { type: 'square', f0: 220, f1: 160, dur: 0.12, vol: 0.06 }); },
  ow_bird(a, t0)       { const f = 1500 + Math.random() * 900; a._tone(t0, { type: 'sine', f0: f, f1: f * 1.35, dur: 0.07, vol: 0.03 }); a._tone(t0 + 0.11, { type: 'sine', f0: f * 1.2, f1: f * 0.9, dur: 0.09, vol: 0.025 }); },
  ow_cricket(a, t0)    { for (let i = 0; i < 3; i++) a._tone(t0 + i * 0.07, { type: 'square', f0: 4200, dur: 0.03, vol: 0.012 }); },
  ow_wind(a, t0)       { a._noise(t0, { dur: 1.8, vol: 0.02, fr0: 220, fr1: 420 }); },
  ow_rain(a, t0)       { a._noise(t0, { dur: 1.0, vol: 0.035, fr0: 1200, fr1: 900 }); },
  ow_rumble(a, t0)     { a._noise(t0, { dur: 2.2, vol: 0.03, fr0: 90, fr1: 60 }); a._tone(t0, { type: 'sine', f0: 48, f1: 40, dur: 2.0, vol: 0.03 }); },
  ow_hum(a, t0)        { a._tone(t0, { type: 'sine', f0: 210, f1: 230, dur: 1.6, vol: 0.02 }); a._tone(t0 + 0.4, { type: 'sine', f0: 315, f1: 300, dur: 1.4, vol: 0.012 }); },
});

if (typeof globalThis !== "undefined") globalThis.OVERWORLD = OVERWORLD;   // headless runner (build.py --check) reads it off globalThis
