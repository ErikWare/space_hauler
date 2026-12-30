/*=== HARNESS:ART ============================================================*/
// External AI-generated PNG art layer (sprites/*.png, served over HTTP right
// next to game.html — no base64). This is a SEPARATE system from the procedural
// bake `SPRITES` in config.js: SPRITES draws pseudo-3D fallback shapes on a
// canvas, ART blits real PNGs. Every ART draw SITE keeps its prior SPRITES /
// canvas draw as a fallback, so the headless selfTest (Image never loads) and
// the pre-load first frames still render correctly.
//
// Naming note: the integration brief called this global `SPRITES`, but that
// identifier is already the procedural system above — a second `const SPRITES`
// is a duplicate declaration that breaks the whole concatenated bundle. Renamed
// to `ART`; the draw-site snippets were adapted from `SPRITES[key]` to
// `ART.get(key)` / `ART.draw(...)`.
//
// The art was regenerated as 1280×720 side-view HERO SHOTS (not the square
// top-down sprites the manifest text describes), so ART.draw preserves each
// image's native aspect ratio and, for ships, mirrors vertically instead of
// rolling belly-up when the heading points left.
const ART_MANIFEST = {
  // Ships — hauler-line player hulls (clay top-down, nose-right, sprites/space/
  // via pipeline.py `playerlines`). Their thrust/fire frames and showroom
  // beauty shots are registered with the other lines in PLAYER_LINE_HULLS below.
  ship_vulture: "sprites/space/ship_vulture.png",
  ship_atlas:   "sprites/space/ship_atlas.png",
  ship_aegis:   "sprites/space/ship_aegis.png",
  npc_miner:    "sprites/space/npc_miner.png",
  npc_hauler:   "sprites/space/npc_hauler.png",
  npc_trader:   "sprites/space/npc_trader.png",
  npc_tug:      "sprites/space/npc_tug.png",
  // Player drone quality tiers (clay top-down; colours match DRONES.tierCol)
  drone_t0:     "sprites/space/drone_t0.png",
  drone_t1:     "sprites/space/drone_t1.png",
  drone_t2:     "sprites/space/drone_t2.png",
  ship_vex:     "sprites/vex_fighter.png",
  ship_krag:    "sprites/krag_raider.png",
  ship_nox:     "sprites/nox_phantom.png",
  ship_drone:   "sprites/companion_drone.png",
  // World — clay space packs (sprites/space/, pipeline.py `space <civ>`)
  // supersede the old hero-shot station PNGs; per-civ outposts + battle-group
  // ship classes are new with the clay line.
  station_vex:    "sprites/space/station_vex.png",
  station_krag:   "sprites/space/station_krag.png",
  station_nox:    "sprites/space/station_nox.png",
  outpost_vex:    "sprites/space/outpost_vex.png",
  outpost_krag:   "sprites/space/outpost_krag.png",
  outpost_nox:    "sprites/space/outpost_nox.png",
  ship_vex_fighter:  "sprites/space/ship_vex_fighter.png",
  ship_vex_raider:   "sprites/space/ship_vex_raider.png",
  ship_vex_gunship:  "sprites/space/ship_vex_gunship.png",
  ship_vex_carrier:  "sprites/space/ship_vex_carrier.png",
  ship_krag_fighter: "sprites/space/ship_krag_fighter.png",
  ship_krag_raider:  "sprites/space/ship_krag_raider.png",
  ship_krag_gunship: "sprites/space/ship_krag_gunship.png",
  ship_krag_carrier: "sprites/space/ship_krag_carrier.png",
  // Onboarding wing leads (special_scout / special_end)
  ship_reva:         "sprites/space/ship_reva.png",
  ship_nox_fighter:  "sprites/space/ship_nox_fighter.png",
  ship_nox_raider:   "sprites/space/ship_nox_raider.png",
  ship_nox_gunship:  "sprites/space/ship_nox_gunship.png",
  ship_nox_carrier:  "sprites/space/ship_nox_carrier.png",
  ship_pirate_fighter: "sprites/space/ship_pirate_fighter.png",
  ship_pirate_raider:  "sprites/space/ship_pirate_raider.png",
  ship_pirate_gunship: "sprites/space/ship_pirate_gunship.png",
  ship_pirate_carrier: "sprites/space/ship_pirate_carrier.png",
  outpost_player: "sprites/outpost_player.png",
  outpost_enemy:  "sprites/outpost_enemy.png",
  asteroid:       "sprites/asteroid_ore.png",
  // Clay world bodies (sprites/space/, pipeline.py `world`): ore rocks (neutral
  // grey, tinted per ore at draw time), planet globes per CONFIG.planetDefs
  // type, moon + big-planetoid variants.
  asteroid_a:       "sprites/space/asteroid_a.png",
  asteroid_b:       "sprites/space/asteroid_b.png",
  asteroid_c:       "sprites/space/asteroid_c.png",
  asteroid_crystal: "sprites/space/asteroid_crystal.png",
  planet_cratered:  "sprites/space/planet_cratered.png",
  planet_lava:      "sprites/space/planet_lava.png",
  planet_tan_gas:   "sprites/space/planet_tan_gas.png",
  planet_ice:       "sprites/space/planet_ice.png",
  planet_life:      "sprites/space/planet_life.png",
  planet_desert:    "sprites/space/planet_desert.png",
  planet_purple_gas:"sprites/space/planet_purple_gas.png",
  planet_dark:      "sprites/space/planet_dark.png",
  planet_gas_giant: "sprites/space/planet_gas_giant.png",
  moon_a:           "sprites/space/moon_a.png",
  moon_b:           "sprites/space/moon_b.png",
  moon_c:           "sprites/space/moon_c.png",
  planetoid_a:      "sprites/space/planetoid_a.png",
  planetoid_b:      "sprites/space/planetoid_b.png",
  planetoid_c:      "sprites/space/planetoid_c.png",
  // Inert junk/salvage floaters — keys match CONFIG.junkTypes / j.key exactly so
  // the world draw site can blit ART.draw(g, j.key, …) directly. Clay versions
  // from pipeline.py `world junk`.
  junk_can:       "sprites/space/junk_can.png",
  junk_panel:     "sprites/space/junk_panel.png",
  junk_crate:     "sprites/space/junk_crate.png",
  junk_debris:    "sprites/space/junk_debris.png",
  // Region-site landmarks (pipeline.py `sites`, Phase 4): asteroid-cluster
  // rocks, human shipwreck parts, derelict alien station. Placed by
  // game/sites.js at region centres.
  asteroid_chunk_1: "sprites/space/asteroid_chunk_1.png",
  asteroid_chunk_2: "sprites/space/asteroid_chunk_2.png",
  asteroid_chunk_3: "sprites/space/asteroid_chunk_3.png",
  asteroid_chunk_4: "sprites/space/asteroid_chunk_4.png",
  asteroid_chunk_5: "sprites/space/asteroid_chunk_5.png",
  asteroid_chunk_6: "sprites/space/asteroid_chunk_6.png",
  wreck_bow:        "sprites/space/wreck_bow.png",
  wreck_hull:       "sprites/space/wreck_hull.png",
  wreck_stern:      "sprites/space/wreck_stern.png",
  wreck_debris:     "sprites/space/wreck_debris.png",
  alien_body:       "sprites/space/alien_body.png",
  alien_wing:       "sprites/space/alien_wing.png",
  alien_glyph:      "sprites/space/alien_glyph.png",
  alien_conduit:    "sprites/space/alien_conduit.png",
  emp_laser_a:      "sprites/space/emp_laser_a.png",
  emp_laser_b:      "sprites/space/emp_laser_b.png",
  emp_missile_a:    "sprites/space/emp_missile_a.png",
  emp_missile_b:    "sprites/space/emp_missile_b.png",
  warp_gate:      "sprites/warp_gate.png",
  nebula_blue:    "sprites/nebula_blue.png",
  nebula_red:     "sprites/nebula_red.png",
  nebula_green:   "sprites/nebula_green.png",
  // Characters
  portrait_commander: "sprites/commander_portrait.png",
  portrait_vex:       "sprites/vex_leader.png",
  portrait_krag:      "sprites/krag_leader.png",
  portrait_nox:       "sprites/nox_leader.png",
  portrait_station:   "sprites/station_commander.png",
  // Story scenes
  scene_opening:  "sprites/opening_scene.png",
  scene_victory:  "sprites/victory_scene.png",
  // Icons
  icon_vex:       "sprites/icon_vex.png",
  icon_krag:      "sprites/icon_krag.png",
  icon_nox:       "sprites/icon_nox.png",
  relic_broken_nav_core:        "sprites/relics/relic_broken_nav_core.png",
  relic_silent_comms_bead:      "sprites/relics/relic_silent_comms_bead.png",
  relic_hull_saint_plate:       "sprites/relics/relic_hull_saint_plate.png",
  relic_ember_capacitor:        "sprites/relics/relic_ember_capacitor.png",
  relic_web_spinner_filament:   "sprites/relics/relic_web_spinner_filament.png",
  relic_null_flag:              "sprites/relics/relic_null_flag.png",
  relic_delegates_seal:         "sprites/relics/relic_delegates_seal.png",
  relic_miners_last_claim:      "sprites/relics/relic_miners_last_claim.png",
  relic_lane_ghost_transponder: "sprites/relics/relic_lane_ghost_transponder.png",
  relic_vampire_coil:           "sprites/relics/relic_vampire_coil.png",
  relic_empyrean_fuse:          "sprites/relics/relic_empyrean_fuse.png",
  relic_unlisted_twelfth:       "sprites/relics/relic_unlisted_twelfth.png",
  // (Terrain tile sets are registered dynamically below — see TERRAIN_TILESETS.)
  // Mira building sprites — cute 3D iso PNGs with alpha (sprites/pipeline.py).
  // Keys are 'bldg_' + the CITY_BTYPES/BTYPES type key; drawBuilding tries the
  // sprite first and falls back to its procedural isoBox when absent.
  bldg_ctrl_tower:    'sprites/mira/bldg_ctrl_tower.png',
  bldg_hangar:        'sprites/mira/bldg_hangar.png',
  bldg_cargo_bay:     'sprites/mira/bldg_cargo_bay.png',
  bldg_fuel_depot:    'sprites/mira/bldg_fuel_depot.png',
  bldg_comms_tower:   'sprites/mira/bldg_comms_tower.png',
  bldg_repair_shop:   'sprites/mira/bldg_repair_shop.png',
  bldg_power_station: 'sprites/mira/bldg_power_station.png',
  bldg_med_bay:       'sprites/mira/bldg_med_bay.png',
  bldg_round_guard:   'sprites/mira/bldg_round_guard.png',
  bldg_city_hall:     'sprites/mira/bldg_city_hall.png',
  bldg_city_market:   'sprites/mira/bldg_city_market.png',
  bldg_traders_guild: 'sprites/mira/bldg_traders_guild.png',
  bldg_cantina:       'sprites/mira/bldg_cantina.png',
  bldg_hotel:         'sprites/mira/bldg_hotel.png',
  bldg_blacksmith:    'sprites/mira/bldg_blacksmith.png',
  bldg_city_shop:     'sprites/mira/bldg_city_shop.png',
  bldg_apartment:     'sprites/mira/bldg_apartment.png',
  bldg_town_house:    'sprites/mira/bldg_town_house.png',
  bldg_sky_deco:      'sprites/mira/bldg_sky_deco.png',
  bldg_sky_glass:     'sprites/mira/bldg_sky_glass.png',
  bldg_sky_rect:      'sprites/mira/bldg_sky_rect.png',
  bldg_sky_cyl:       'sprites/mira/bldg_sky_cyl.png',
  bldg_sky_med:       'sprites/mira/bldg_sky_med.png',
  bldg_sawmill:       'sprites/mira/bldg_sawmill.png',
  bldg_quarry:        'sprites/mira/bldg_quarry.png',
  bldg_barn:          'sprites/mira/bldg_barn.png',
  bldg_well:          'sprites/mira/bldg_well.png',
  bldg_shelter:       'sprites/mira/bldg_shelter.png',
  bldg_market:        'sprites/mira/bldg_market.png',
  bldg_city_inn:      'sprites/mira/bldg_city_inn.png',
  bldg_city_gate:     'sprites/mira/bldg_city_gate.png',
  bldg_silo:          'sprites/mira/bldg_silo.png',
  // landmarks + housing variety sheet (faction-styled per MARA_PLANET_LORE_SPEC.md)
  bldg_obelisk:        'sprites/mira/bldg_obelisk.png',
  bldg_pyramid:        'sprites/mira/bldg_pyramid.png',
  bldg_stepped_temple: 'sprites/mira/bldg_stepped_temple.png',
  bldg_water_tower:    'sprites/mira/bldg_water_tower.png',
  bldg_barracks:       'sprites/mira/bldg_barracks.png',
  bldg_ore_depot:      'sprites/mira/bldg_ore_depot.png',
  bldg_town_house_b:   'sprites/mira/bldg_town_house_b.png',
  bldg_town_house_c:   'sprites/mira/bldg_town_house_c.png',
  bldg_apartment_b:    'sprites/mira/bldg_apartment_b.png',
};

// Gameplay sprites are disabled until the art is polished — with this off, every
// in-world draw (ships, stations, outposts, asteroids, warp gates, junk) falls
// back to its original procedural canvas shape. Story/lore art still shows: the
// opening cinematic + victory scene are DOM/CSS blits (not ART.draw), and the
// dock portrait banner + character/faction art route through ART.draw/get with a
// STORY key. Flip to true to re-enable the gameplay PNGs.
const GAMEPLAY_SPRITES = false;
const STORY_KEYS = new Set([
  'scene_opening', 'scene_victory',
  'portrait_commander', 'portrait_vex', 'portrait_krag', 'portrait_nox', 'portrait_station',
  'icon_vex', 'icon_krag', 'icon_nox',
  'relic_broken_nav_core', 'relic_silent_comms_bead', 'relic_hull_saint_plate',
  'relic_ember_capacitor', 'relic_web_spinner_filament', 'relic_null_flag',
  'relic_delegates_seal', 'relic_miners_last_claim', 'relic_lane_ghost_transponder',
  'relic_vampire_coil', 'relic_empyrean_fuse', 'relic_unlisted_twelfth',
]);
const RELIC_KEYS = new Set([
  'relic_broken_nav_core', 'relic_silent_comms_bead', 'relic_hull_saint_plate',
  'relic_ember_capacitor', 'relic_web_spinner_filament', 'relic_null_flag',
  'relic_delegates_seal', 'relic_miners_last_claim', 'relic_lane_ghost_transponder',
  'relic_vampire_coil', 'relic_empyrean_fuse', 'relic_unlisted_twelfth',
]);
// Mira terrain tiles always render (not gated by GAMEPLAY_SPRITES).
// Terrain tile sets on disk (sprites/<set>/<set>_flat_<variant>.png), one per
// planet culture, generated by sprites/pipeline.py `tiles <planet>`. The
// pipeline prints the name to append here when a new planet's set lands;
// PLANET_DEFS[planet].tileset picks the prefix at draw time (planets without
// their own art keep tileset:'mira'). Only listed sets are fetched — never
// register a set whose PNGs aren't on disk or every boot 404s nine times.
const TERRAIN_TILESETS = ['mira', 'vesper', 'cinder', 'dusk', 'sorn', 'selene'];
const TERRAIN_VARIANTS = [
  'grass_base', 'grass_pebbles', 'soil_tilled', 'soil_seedling',
  'crop_harvest', 'road_dirt', 'path_stone', 'water_stream', 'wildflowers',
];
const MIRA_TERRAIN_KEYS = new Set();
for (const set of TERRAIN_TILESETS)
  for (const v of TERRAIN_VARIANTS) {
    const k = `${set}_flat_${v}`;
    ART_MANIFEST[k] = `sprites/${set}/${k}.png`;
    MIRA_TERRAIN_KEYS.add(k);
  }

// Decorative clay ground-scatter props (CLAY_GROUND_SPEC.md pivot): flat
// procedural ground + rich clay props on top. Generated by pipeline.py
// `props <planet>` → sprites/<set>/prop_<variant>.png. Pure decoration —
// draw sites skip silently when art is missing (no procedural fallback).
// Per-world prop packs (earth / barren / lava / ice / desert). Mirror variants
// (*_m) double variety without new art — drawn with flip OR as separate files.
const PROP_SETS = ['mira', 'vesper', 'cinder', 'dusk', 'sorn', 'selene'];
const PROP_VARIANTS = [
  'grass_tuft_a', 'grass_tuft_b', 'flower_white', 'flower_pink',
  'pebble_cluster', 'bush_round', 'reed_clump', 'stone_mossy', 'stump_small',
];
const PROP_KEYS = new Set();
for (const set of PROP_SETS)
  for (const v of PROP_VARIANTS) {
    const k = `prop_${set}_${v}`;
    ART_MANIFEST[k] = `sprites/${set}/prop_${v}.png`;
    PROP_KEYS.add(k);
    // Horizontal-mirror variant files (pipeline / recolor pass)
    const km = `prop_${set}_${v}_m`;
    ART_MANIFEST[km] = `sprites/${set}/prop_${v}_m.png`;
    PROP_KEYS.add(km);
  }

// 3D-clay isometric floor SLABS (CLAY_GROUND_SPEC.md v2): each ground tile is
// a diamond clay slab OBJECT (top face + rounded edges + thickness), blitted
// per tile in the iso grid. The grout line between slabs is intentional.
// Slabs are lit objects — NEVER rotate/flip variants (light stays upper-left).
// Generated by pipeline.py `slabs <planet>` → sprites/<set>/slab_<variant>.png
const SLAB_SETS = ['mira', 'vesper', 'cinder', 'dusk', 'sorn', 'selene'];
const SLAB_VARIANTS = [
  'grass_a', 'grass_b', 'grass_c', 'grass_flowers', 'dirt', 'dirt_b', 'stone_path', 'water',
  'soil_tilled', 'soil_seedling', 'soil_harvest',
];

// Large collidable landmarks (optional art; emoji fallback if missing).
// Must stay in the fetch gate (LANDMARK_KEYS) — otherwise GAMEPLAY_SPRITES=false
// deletes them and surface landmarks never load.
const LANDMARK_SETS = ['mira', 'vesper', 'cinder', 'dusk', 'sorn', 'selene'];
const LANDMARK_VARIANTS = ['mesa', 'boulder', 'ridge', 'mountain', 'volcano', 'dune'];
const LANDMARK_KEYS = new Set();
for (const set of LANDMARK_SETS)
  for (const v of LANDMARK_VARIANTS) {
    if (set === 'sorn' ? v === 'volcano' : v === 'dune') continue;   // the desert has dune art and no volcano; the rest the reverse
    const k = `landmark_${set}_${v}`;
    ART_MANIFEST[k] = `sprites/${set}/landmark_${v}.png`;
    LANDMARK_KEYS.add(k);
  }

// Per-world FEATURE packs (WORLD_TYPES.md): oriented cliffs + peaks + flora.
// Packs: mira=earth, dusk=ice, cinder=lava, sorn=desert, selene=moon base.
const FEAT_SETS = ['mira', 'dusk', 'cinder', 'sorn', 'selene'];
const FEAT_VARIANTS = [
  'cliff_s', 'cliff_e', 'cliff_n', 'cliff_w',
  'peak', 'boulder', 'outcrop', 'plant_a', 'plant_b', 'accent',
];
const FEAT_KEYS = new Set();
for (const set of FEAT_SETS)
  for (const v of FEAT_VARIANTS) {
    const k = `feat_${set}_${v}`;
    ART_MANIFEST[k] = `sprites/${set}/feat_${v}.png`;
    FEAT_KEYS.add(k);
  }
// Optional dish accent for moon base
ART_MANIFEST['feat_selene_dish'] = 'sprites/selene/feat_dish.png';
FEAT_KEYS.add('feat_selene_dish');
// Cliff rock-face panels (pipeline.py `cliffs`). drawCliff clips one of these
// into each facet of an elevation drop; without it cliffs render as flat bands.
const CLIFFWALL_SETS = ['mira', 'dusk', 'cinder', 'sorn'];
for (const set of CLIFFWALL_SETS) {
  const k = `cliffwall_${set}`;
  ART_MANIFEST[k] = `sprites/${set}/cliff_wall.png`;
  FEAT_KEYS.add(k);          // surface art: loads with the planet pack, not at boot
}

// Large lunar ground plates / crater bowls / cliff walls (authored look, not cell stamps)
const PLATE_KEYS = new Set();
for (let i = 0; i < 4; i++) {
  ART_MANIFEST[`plate_selene_crater_${i}`] = `sprites/selene/plate_crater_${i}.png`;
  ART_MANIFEST[`plate_selene_regolith_${i}`] = `sprites/selene/plate_regolith_${i}.png`;
  PLATE_KEYS.add(`plate_selene_crater_${i}`);
  PLATE_KEYS.add(`plate_selene_regolith_${i}`);
}
for (const f of ['s', 'e', 'n', 'w']) {
  ART_MANIFEST[`plate_selene_cliff_${f}`] = `sprites/selene/plate_cliff_${f}.png`;
  PLATE_KEYS.add(`plate_selene_cliff_${f}`);
}
// Vesper barren → share mira earth features
for (const v of FEAT_VARIANTS) {
  const k = `feat_vesper_${v}`;
  ART_MANIFEST[k] = `sprites/mira/feat_${v}.png`;
  FEAT_KEYS.add(k);
}
const SLAB_KEYS = new Set();
for (const set of SLAB_SETS)
  for (const v of SLAB_VARIANTS) {
    const k = `slab_${set}_${v}`;
    ART_MANIFEST[k] = `sprites/${set}/slab_${v}.png`;
    SLAB_KEYS.add(k);
  }

// Surface explorer avatar — 4 facings × 4 walk frames (clay diorama style).
// Generated sheet: sprites/mira/player_explorer.png (see planet_surface drawPlayer).
// PLAYER_KEYS keeps these out of the GAMEPLAY_SPRITES fetch-gate purge.
const PLAYER_DIRS = ['s', 'e', 'n', 'w'];
const PLAYER_FRAMES = 8;
const PLAYER_KEYS = new Set();
for (const d of PLAYER_DIRS)
  for (let f = 0; f < PLAYER_FRAMES; f++) {
    const k = `player_explorer_${d}_${f}`;
    ART_MANIFEST[k] = `sprites/mira/player_explorer_${d}_${f}.png`;
    PLAYER_KEYS.add(k);
  }
// Walkable-surface hero (game/overworld.js): pipeline.py `hero` — one 1x9
// sheet per facing (idle + 8-pose walk cycle), west = east mirrored in-engine.
for (const d of ['s', 'n', 'e'])
  for (let f = 0; f < 9; f++) {
    const k = `hero_${d}_${f}`;
    ART_MANIFEST[k] = `sprites/mira/hero_${d}_${f}.png`;
    PLAYER_KEYS.add(k);
  }

// Minable resource NODES (trees / rocks / berry bushes) — the interactive
// layer, replacing emoji placeholders. Same clay language as the buildings.
// Generated by pipeline.py `nodes <planet>` → sprites/<set>/node_<variant>.png
// Per-world kits (pipeline.py `kits <world>`): 4 trees (one 'hill' species),
// 3 rocks, 2 berries. Mira also keeps its legacy species for the iso engine
// (planet_surface.js) and old saves.
const NODE_KIT = {
  mira:   ['tree_oak_a', 'tree_oak_b', 'tree_birch', 'tree_pine', 'rock_a', 'rock_b', 'rock_mossy', 'berry_bush', 'berry_bramble',
           'tree_palm', 'tree_cactus', 'tree_dead'],
  cinder: ['tree_ember_a', 'tree_ember_b', 'tree_thorn', 'tree_charspire', 'rock_basalt_a', 'rock_basalt_b', 'rock_obsidian', 'berry_cactus', 'berry_firepod'],
  sorn:   ['tree_cactus_a', 'tree_cactus_b', 'tree_acacia', 'tree_joshua', 'rock_sand_a', 'rock_sand_b', 'rock_scrap', 'berry_cactus', 'berry_desertfig'],
  dusk:   ['tree_pine_a', 'tree_pine_b', 'tree_frostoak', 'tree_darkspire', 'rock_ice', 'rock_a', 'rock_snowcap', 'berry_frost', 'berry_night'],
  vesper: ['tree_jungle_a', 'tree_jungle_b', 'tree_fern', 'tree_crystal', 'rock_a', 'rock_crystal', 'rock_b', 'berry_glow', 'berry_vine'],
  selene: ['tree_crystal_a', 'tree_crystal_b', 'tree_lichen', 'tree_dead', 'rock_moon_a', 'rock_moon_b', 'rock_meteor', 'berry_glow', 'berry_dome'],
};
const NODE_KEYS = new Set();
for (const set of Object.keys(NODE_KIT))
  for (const v of NODE_KIT[set]) {
    const k = `node_${set}_${v}`;
    ART_MANIFEST[k] = `sprites/${set}/node_${v}.png`;
    NODE_KEYS.add(k);
  }

// Surface LIFE: townsfolk, town traffic, crop plants. These were the last
// three emoji layers on a planet — flat stickers walking through painted clay
// streets. Same render language as the buildings and nodes.
// Generated by pipeline.py `folk|vehicles|crops <planet>`.
// Only Mira has art so far; every world draws the Mira set, and the emoji path
// stays as the fallback for anything that fails to load.
const FOLK_VARIANTS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'];
// One vocabulary per category, per-world art (pipeline.py `kits <world>`).
const KIT_SETS = ['mira', 'cinder', 'sorn', 'dusk', 'vesper', 'selene'];
const VEH_VARIANTS = ['pickup', 'van', 'hauler', 'rover', 'tractor', 'trike'];
const WAY_VARIANTS = ['signpost', 'well', 'craftbench', 'wreck', 'bench', 'lamp',
  'fence_h', 'fence_h_b', 'fence_v', 'fence_post', 'gate', 'railing'];
const SCAT_VARIANTS = ['flowers', 'critter', 'bale', 'scarecrow', 'crates', 'trough'];
const SITE_VARIANTS = ['wreck_ship', 'wreck_pod', 'ruin_hut', 'ruin_tower', 'cache', 'wreck_truck'];   // salvage sites (pipeline.py `kits <world> salvage`)
const DNG_VARIANTS = ['cave_mouth', 'hatch', 'door', 'chest', 'chest_open', 'shrine', 'lantern', 'core', 'crystal'];   // interiors (pipeline.py `kits <world> dungeon`)
// Native crops per world (pipeline.py `crops <planet>` → sprites/<set>/crop_<name>_<1..3>.png)
const CROP_DEFS = {
  mira: ['carrot', 'grain', 'tomato'], cinder: ['pepper', 'gourd', 'root'], sorn: ['melon', 'bean', 'pear'],
  dusk: ['leek', 'turnip', 'frostberry'], vesper: ['glowfruit', 'grape', 'corn'], selene: ['sprout', 'tuber', 'domeberry'],
};
// Every life key is prefix_<set>_<variant>; _artPackMatch loads one world's worth.
const LIFE_KEYS = new Set();
for (const set of KIT_SETS) {
  const reg = (prefix, variants) => {
    for (const v of variants) {
      const k = `${prefix}_${set}_${v}`;
      ART_MANIFEST[k] = `sprites/${set}/${prefix}_${v}.png`;
      LIFE_KEYS.add(k);
    }
  };
  reg('folk', FOLK_VARIANTS);
  reg('veh', VEH_VARIANTS);
  reg('scat', SCAT_VARIANTS);
  reg('way', WAY_VARIANTS);
  reg('site', SITE_VARIANTS);
  reg('dng', DNG_VARIANTS);
  for (const n of CROP_DEFS[set]) for (let st = 1; st <= 3; st++) {
    const k = `crop_${set}_${n}_${st}`; ART_MANIFEST[k] = `sprites/${set}/crop_${n}_${st}.png`; LIFE_KEYS.add(k);
  }
}

// The downed freighter's tiles, one set for all worlds; fetched on first use inside it.
for (const v of ['deck', 'wall', 'wall_top', 'light']) { ART_MANIFEST['freighter_' + v] = `sprites/interior/freighter_${v}.png`; LIFE_KEYS.add('freighter_' + v); }

// Building sprites, ungated like the terrain tiles — every draw site keeps its
// procedural isoBox fallback for headless mode and missing art.
const MIRA_BLDG_KEYS = new Set([
  'bldg_ctrl_tower', 'bldg_hangar', 'bldg_cargo_bay', 'bldg_fuel_depot',
  'bldg_comms_tower', 'bldg_repair_shop', 'bldg_power_station', 'bldg_med_bay',
  'bldg_round_guard', 'bldg_city_hall', 'bldg_city_market', 'bldg_traders_guild',
  'bldg_cantina', 'bldg_hotel', 'bldg_blacksmith', 'bldg_city_shop',
  'bldg_apartment', 'bldg_town_house', 'bldg_sky_deco', 'bldg_sky_glass',
  'bldg_sky_rect', 'bldg_sky_cyl', 'bldg_sky_med', 'bldg_sawmill',
  'bldg_quarry', 'bldg_barn', 'bldg_well', 'bldg_shelter', 'bldg_market',
  'bldg_city_inn', 'bldg_city_gate', 'bldg_silo',
  'bldg_obelisk', 'bldg_pyramid', 'bldg_stepped_temple', 'bldg_water_tower',
  'bldg_barracks', 'bldg_ore_depot', 'bldg_town_house_b', 'bldg_town_house_c',
  'bldg_apartment_b',
]);

// Per-planet building sets (sprites/<set>/bldg_<set>_<type>.png), generated by
// pipeline.py `buildings <sheet> <planet>` with the faction accent from the
// lore spec. drawMiraBldg tries the planet set first, then the shared pool
// above. Add a set name here only once its PNGs are on disk.
const BLDG_SETS = ['vesper', 'cinder', 'dusk', 'sorn', 'selene'];
const MIRA_CORE_BLDG = new Set(MIRA_BLDG_KEYS);
for (const set of BLDG_SETS)
  for (const key of MIRA_CORE_BLDG) {
    const k = key.replace('bldg_', `bldg_${set}_`);
    ART_MANIFEST[k] = `sprites/${set}/${k}.png`;
    MIRA_BLDG_KEYS.add(k);
  }

// Clay space pack (stations / outposts / battle-group ships) — always renders,
// like the terrain + building sets: these ARE the polished art line, not the
// dormant hero-shot gameplay PNGs the GAMEPLAY_SPRITES gate exists for.
const SPACE_CLAY_KEYS = new Set();
for (const f of ['vex', 'krag', 'nox']) {
  SPACE_CLAY_KEYS.add(`station_${f}`);
  SPACE_CLAY_KEYS.add(`outpost_${f}`);
  for (const c of ['fighter', 'raider', 'gunship', 'carrier'])
    SPACE_CLAY_KEYS.add(`ship_${f}_${c}`);
}
for (const c of ['fighter', 'raider', 'gunship', 'carrier'])
  SPACE_CLAY_KEYS.add(`ship_pirate_${c}`);
// Wing companions (always load — used on the live onboarding ladder)
SPACE_CLAY_KEYS.add('ship_reva');
// drone tiers (pipeline.py `fleet`; the player hulls moved to PLAYER_LINE_HULLS below)
for (const k of ['drone_t0', 'drone_t1', 'drone_t2'])
  SPACE_CLAY_KEYS.add(k);
for (const k of ['npc_miner', 'npc_hauler', 'npc_trader', 'npc_tug'])
  SPACE_CLAY_KEYS.add(k);
// Player ship lines (pipeline.py `playerlines`): ALL 12 buyable hulls
// (CONFIG.hulls keys — the hauler line included since its 2026-07-18 re-cut),
// each with registered top-down flight frames — idle, 2-frame thrust burn,
// afterburner boost, shield-hit, hull-damage, and one muzzle-flash frame per
// weapon type (rendering.js swaps them live) — plus showroom beauty/hero shots
// for the SHIPS market carousel (STORY-gated, so they render even with
// gameplay art off).
const PLAYER_LINE_HULLS = ['vulture', 'atlas', 'aegis',
                           'krag_ironclad', 'krag_warbarge', 'krag_dreadnought',
                           'vex_lance', 'vex_saber', 'vex_executor',
                           'nox_veil', 'nox_umbra', 'nox_eclipse'];
for (const h of PLAYER_LINE_HULLS) {
  for (const suf of ['', '_thrust', '_thrust_b', '_fire_laser', '_fire_cannon', '_fire_missile',
                     '_thrust_boost', '_shield_hit', '_damage']) {
    ART_MANIFEST['ship_' + h + suf] = 'sprites/space/ship_' + h + suf + '.png';
    SPACE_CLAY_KEYS.add('ship_' + h + suf);
  }
  // Cache-bust showroom URLs so Cap/WKWebView doesn't keep a stale decoded
  // beauty after we regenerate PNGs under the same path (ships menu bug).
  for (const suf of ['_beauty', '_hero', '_beauty_front', '_beauty_rear']) {
    ART_MANIFEST['ship_' + h + suf] = 'sprites/space/ship_' + h + suf + '.png?v=20260910b';
    STORY_KEYS.add('ship_' + h + suf);
  }
}
// world bodies (pipeline.py `world`): junk, ore rocks, planets, moons
for (const k of ['junk_can', 'junk_panel', 'junk_crate', 'junk_debris',
                 'asteroid_a', 'asteroid_b', 'asteroid_c', 'asteroid_crystal',
                 'planet_cratered', 'planet_lava', 'planet_tan_gas', 'planet_ice',
                 'planet_life', 'planet_desert', 'planet_purple_gas', 'planet_dark',
                 'planet_gas_giant', 'moon_a', 'moon_b', 'moon_c',
                 'planetoid_a', 'planetoid_b', 'planetoid_c'])
  SPACE_CLAY_KEYS.add(k);
// region-site landmarks (pipeline.py `sites`): asteroid clusters, shipwreck,
// derelict alien station — placed by game/sites.js
for (const k of ['asteroid_chunk_1', 'asteroid_chunk_2', 'asteroid_chunk_3',
                 'asteroid_chunk_4', 'asteroid_chunk_5', 'asteroid_chunk_6',
                 'wreck_bow', 'wreck_hull', 'wreck_stern', 'wreck_debris',
                 'alien_body', 'alien_wing', 'alien_glyph', 'alien_conduit',
                 // site base emplacements (pipeline.py `sites emplacements`) —
                 // two looks per weapon, picked off the site hash in sites.js
                 'emp_laser_a', 'emp_laser_b', 'emp_missile_a', 'emp_missile_b'])
  SPACE_CLAY_KEYS.add(k);
// Battle / sky nebula plates (parallax backgrounds — not gameplay hero shots)
for (const k of ['nebula_blue', 'nebula_red', 'nebula_green'])
  SPACE_CLAY_KEYS.add(k);

// Fetch-gate the dormant gameplay art: draw()/drawTint() refuse these keys while
// GAMEPLAY_SPRITES is false, so fetching them would spend ~18 MB of boot
// bandwidth on PNGs that can never draw. STORY_KEYS and the Mira ground/building
// sets always render, so they always load.
if (!GAMEPLAY_SPRITES)
  for (const k of Object.keys(ART_MANIFEST))
    if (!STORY_KEYS.has(k) && !MIRA_TERRAIN_KEYS.has(k) && !SLAB_KEYS.has(k) &&
        !PROP_KEYS.has(k) && !NODE_KEYS.has(k) && !MIRA_BLDG_KEYS.has(k) &&
        !SPACE_CLAY_KEYS.has(k) && !LANDMARK_KEYS.has(k) && !PLAYER_KEYS.has(k) &&
        !FEAT_KEYS.has(k) && !PLATE_KEYS.has(k) && !RELIC_KEYS.has(k) &&
        !LIFE_KEYS.has(k))
      delete ART_MANIFEST[k];

function _artIsSurfaceKey(k) {
  return MIRA_TERRAIN_KEYS.has(k) || PROP_KEYS.has(k) || SLAB_KEYS.has(k) ||
    LANDMARK_KEYS.has(k) || FEAT_KEYS.has(k) || NODE_KEYS.has(k) ||
    MIRA_BLDG_KEYS.has(k) || PLATE_KEYS.has(k) || PLAYER_KEYS.has(k) ||
    LIFE_KEYS.has(k);
}
function _artIsBootKey(k) {
  if (!ART_MANIFEST[k]) return false;
  if (_artIsSurfaceKey(k) || RELIC_KEYS.has(k)) return false;
  if (k.indexOf("_beauty") >= 0 || k.indexOf("_hero") >= 0) return false;
  for (let i = 0; i < PLAYER_LINE_HULLS.length; i++) {
    const h = PLAYER_LINE_HULLS[i];
    if (h === "vulture") continue;
    if (k === "ship_" + h || k.indexOf("ship_" + h + "_") === 0) return false;
  }
  return true;
}
function _artPackMatch(k, set) {
  if (!set) return false;
  if (k.indexOf(set + "_flat_") === 0) return true;
  if (k.indexOf("prop_" + set + "_") === 0) return true;
  if (k.indexOf("slab_" + set + "_") === 0) return true;
  if (k.indexOf("landmark_" + set + "_") === 0) return true;
  if (k.indexOf("feat_" + set + "_") === 0) return true;
  if (k === "cliffwall_" + set) return true;
  if (k.indexOf("node_" + set + "_") === 0) return true;
  if (k.indexOf("bldg_" + set + "_") === 0) return true;
  if (k.indexOf("plate_" + set + "_") === 0) return true;
  if (LIFE_KEYS.has(k)) return k.split("_")[1] === set;   // prefix_<set>_variant: only this world's life art
  if (PLAYER_KEYS.has(k)) return true;   // shared hero (game/overworld.js) walks every world
  if (set === "mira" && MIRA_CORE_BLDG.has(k)) return true;
  return false;
}

const ART = {
  img: {},
  ready: false,
  _tileCache: new Map(),
  _lastCacheHw: -1,
  _lastCacheHh: -1,
  _surfacePack: null,

  // Kick a decode. First draw may fall back until onload; that is cheaper than
  // holding every planet pack + unused hull in RAM for the whole session.
  ensure(key) {
    if (HEADLESS || typeof Image === "undefined") return null;
    if (this.img[key]) return this.img[key];
    const src = ART_MANIFEST[key];
    if (!src) return null;
    const im = new Image();
    im.decoding = "async";
    im.src = src;
    this.img[key] = im;
    return im;
  },

  // Space-flight boot set only (stations, pirates, vulture, world bodies).
  // Surface packs load on land(); other hulls / relics / shop art on first get().
  load(onDone) {
    if (HEADLESS || typeof Image === "undefined") { this.ready = true; if (onDone) onDone(); return; }
    const keys = Object.keys(ART_MANIFEST).filter(_artIsBootKey);
    let remaining = keys.length;
    if (!remaining) { this.ready = true; if (onDone) onDone(); return; }
    const settle = () => { if (--remaining <= 0) { this.ready = true; if (onDone) onDone(); } };
    for (const k of keys) {
      const im = this.ensure(k);
      if (!im) { settle(); continue; }
      if (im.complete) settle();
      else { im.addEventListener("load", settle, { once: true }); im.addEventListener("error", settle, { once: true }); }
    }
  },
  loadPack(set) {
    if (HEADLESS || !set) return;
    if (this._surfacePack && this._surfacePack !== set) this.dropSurfacePacks();
    this._surfacePack = set;
    for (const k of Object.keys(ART_MANIFEST))
      if (_artPackMatch(k, set)) this.ensure(k);
  },
  dropSurfacePacks() {
    if (HEADLESS) return;
    for (const k of Object.keys(this.img)) {
      if (!_artIsSurfaceKey(k)) continue;
      const im = this.img[k];
      if (im) im.src = "";
      delete this.img[k];
    }
    this._tileCache.clear();
    this._lastCacheHw = this._lastCacheHh = -1;
    if (this._slabCache) this._slabCache.clear();
    if (this._propCache) this._propCache.clear();
    this._surfacePack = null;
  },

  // Pre-bake each flat terrain tile into an OffscreenCanvas sized to the diamond
  // bounding box. Call when zoom changes (hw/hh change with _cam.z). Returns the
  // number of tiles cached (0 if OffscreenCanvas unavailable or images not ready).
  // Diamonds are baked PAD px oversized so adjacent tiles overlap slightly —
  // exact-size clips leave antialiased hairline gaps that read as a grid.
  _tilePad: 2,
  _cacheBuiltHw: -1,   // tile half-size the cache was baked at (for scaled blits mid-zoom)
  _cacheBuiltHh: -1,
  buildTileCache(hw, hh) {
    if (typeof OffscreenCanvas === 'undefined') return 0;
    this._tileCache.clear();
    this._cacheBuiltHw = hw; this._cacheBuiltHh = hh;
    const PAD = this._tilePad, HW = hw + PAD, HH = hh + PAD;
    const pack = this._surfacePack;
    for (const key of MIRA_TERRAIN_KEYS) {
      if (pack && key.indexOf(pack + "_flat_") !== 0) continue;
      const img = this.img[key];
      if (!img || !img.complete || !img.naturalWidth) continue;
      const w = img.naturalWidth, h = img.naturalHeight;
      const oc = new OffscreenCanvas(HW * 2, HH * 2);
      const octx = oc.getContext('2d');
      const cx = HW, cy = HH;
      octx.beginPath();
      octx.moveTo(cx,      cy - HH);
      octx.lineTo(cx + HW, cy);
      octx.lineTo(cx,      cy + HH);
      octx.lineTo(cx - HW, cy);
      octx.closePath();
      octx.clip();
      octx.transform(HW / w, HH / w, -HW / h, HH / h, cx, cy - HH);
      octx.drawImage(img, 0, 0);
      this._tileCache.set(key, oc);
      // 180°-rotated variant ('#r' suffix) — free per-tile variety. Draw sites
      // only request it for organic textures (grass/water/dirt) where a
      // reversed edge still blends; structured tiles (cobbles, furrows) would
      // show mismatched seams.
      const ocr = new OffscreenCanvas(HW * 2, HH * 2);
      const rctx = ocr.getContext('2d');
      rctx.translate(HW, HH); rctx.rotate(Math.PI); rctx.translate(-HW, -HH);
      rctx.drawImage(oc, 0, 0);
      this._tileCache.set(key + '#r', ocr);
    }
    return this._tileCache.size;
  },

  // A decodable, loaded <img> for `key`, or null (headless / not-loaded-yet /
  // failed). Draw sites use `if (ART.get(k)) …use PNG… else …fallback…`.
  get(key) {
    if (HEADLESS) return null;
    const im = this.ensure(key);
    return (im && im.complete && im.naturalWidth > 0) ? im : null;
  },
  has(key) { return !!this.get(key); },

  // Warn ONCE when an expected skin PNG never loaded (404/missing file after
  // load() settled) — the draw site falls back to generic art; this surfaces
  // the misconfiguration without spamming the console every frame. No-op while
  // images are still loading and under HEADLESS (where get() is always null).
  _warned: {},
  warnMissing(key, fallbackKey) {
    if (HEADLESS || this._warned[key]) return;
    const im = this.img[key];
    if (!im || !im.complete) return;   // not requested, or still decoding
    if (im.naturalWidth > 0) return;
    this._warned[key] = true;
    console.warn("ART: missing sprite '" + key + "' — falling back to '" + fallbackKey + "'");
  },

  // Blit a PNG centered at (sx,sy) in SCREEN space, sized to `wPx` wide with the
  // image's native aspect ratio preserved (these are 16:9 hero shots). rot spins
  // about the center. `upright` (ship art): a left-facing heading mirrors the
  // sprite vertically so a side-view hull never flies belly-up. Returns true if
  // it actually drew — the caller falls back on false.
  draw(g, key, sx, sy, wPx, rot, upright) {
    if (!GAMEPLAY_SPRITES && !STORY_KEYS.has(key) && !SPACE_CLAY_KEYS.has(key))
      return false;   // gameplay art off → procedural fallback
    const im = this.get(key); if (!im) return false;
    const hPx = wPx * (im.naturalHeight / im.naturalWidth);
    g.save();
    // These PNGs are hi-res photographic hero shots scaled down to world size —
    // keep bilinear smoothing on (canvas default, but assert it in case a
    // pixel-art draw site elsewhere left the context on nearest-neighbor).
    g.imageSmoothingEnabled = true;
    g.translate(sx, sy);
    if (rot) g.rotate(rot);
    if (upright && Math.cos(rot || 0) < 0) g.scale(1, -1);
    g.drawImage(im, -wPx / 2, -hPx / 2, wPx, hPx);
    g.restore();
    return true;
  },

  // ---- clay floor slabs ---------------------------------------------------------
  // Blit one clay slab tile with its TOP FACE filling the engine's grid diamond
  // (2hw × 2hh at sx,sy) and the slab thickness hanging below — pass 1 draws
  // back-to-front, so the nearer row covers the lip except at cliffs and
  // map/shore edges, where it reads as real depth. The art's top face is 2:1
  // (artW/2 tall); the engine diamond is 2hw × 2hh, so Y squashes by 2hh/hw
  // (0.8 at the 2.5:1 engine ratio) — clay tolerates the slight flattening.
  // `tint` (optional CSS color) bakes a multiply-recolor variant into the
  // cache — used to re-skin the green grass slab for jungle, the dirt slab
  // for mountain rock, etc. Cached per key|tint at 160px, so per-frame cost
  // is one small scaled drawImage per tile.
  _slabCache: new Map(),
  slabReady(key) { return !!this.get(key); },
  drawSlab(ctx, key, sx, sy, hw, hh, tint) {
    const ck = key + '|' + (tint || '');
    let oc = this._slabCache.get(ck);
    if (oc === undefined) {
      const im = this.get(key);
      if (!im) return false;
      const W = 160, s = W / im.naturalWidth;
      const H = Math.max(1, Math.round(im.naturalHeight * s));
      oc = (typeof OffscreenCanvas !== 'undefined')
        ? new OffscreenCanvas(W, H)
        : (() => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; })();
      const o = oc.getContext('2d');
      o.drawImage(im, 0, 0, W, H);
      if (tint) {
        o.globalCompositeOperation = 'multiply'; o.globalAlpha = 0.58;
        o.fillStyle = tint; o.fillRect(0, 0, W, H);
        o.globalAlpha = 1; o.globalCompositeOperation = 'destination-in';
        o.drawImage(im, 0, 0, W, H);
        o.globalCompositeOperation = 'source-over';
      }
      this._slabCache.set(ck, oc);
    }
    // Map the painted TOP FACE onto the iso cell — not the whole PNG.
    // A slab sprite is an object: a diamond top face with a clay lip below it,
    // plus transparent margin. Blitting the whole bitmap into the cell box (the
    // old behaviour) shrank the diamond by the lip's share and shifted it down,
    // so no two tiles ever met at their corners. That gap is the reason the
    // ground read as loose stickers and why groundOverlap had been cranked to
    // 1.88 to smear over it. With the face mapped corner-to-corner the lattice
    // is continuous at overlap 1.0 and the lip hangs below, where it belongs.
    const m = this._slabMetric(key, oc);
    if (m) {
      const hs = (2 * hw) / m.bw, vs = (2 * hh) / m.tf;
      ctx.drawImage(oc, m.x0, m.y0, m.bw, m.bh,
                    sx - hw, sy - m.eq * vs, m.bw * hs, m.bh * vs);
      return true;
    }
    ctx.drawImage(oc, sx - hw, sy - hh, 2 * hw, 2 * hh);
    return true;
  },

  // Opaque bounding box + the row where the diamond is widest (its equator),
  // in the raster's own pixels. Measured once per slab key, so regenerated art
  // with a different lip depth stays aligned without touching this code.
  _slabMetrics: new Map(),
  _slabMetric(key, oc) {
    let m = this._slabMetrics.get(key);
    if (m !== undefined) return m;
    m = null;
    try {
      const w = oc.width, h = oc.height;
      const d = oc.getContext('2d').getImageData(0, 0, w, h).data;
      let x0 = w, x1 = -1, y0 = -1, y1 = -1, bestW = -1, eqY = 0;
      for (let y = 0; y < h; y++) {
        let rx0 = -1, rx1 = -1;
        for (let x = 0; x < w; x++)
          if (d[(y * w + x) * 4 + 3] > 24) { if (rx0 < 0) rx0 = x; rx1 = x; }
        if (rx0 < 0) continue;
        if (y0 < 0) y0 = y;
        y1 = y;
        if (rx0 < x0) x0 = rx0;
        if (rx1 > x1) x1 = rx1;
        if (rx1 - rx0 > bestW) { bestW = rx1 - rx0; eqY = y; }
      }
      if (x1 >= x0 && y1 > y0) {
        const eq = eqY - y0, bh = y1 - y0 + 1;
        // top face = top vertex → equator → bottom vertex (symmetric)
        const tf = eq > 1 ? 2 * eq : bh;
        m = { x0, y0, bw: x1 - x0 + 1, bh, eq, tf };
      }
    } catch (e) { m = null; }   // no pixel readback available — keep the old blit
    this._slabMetrics.set(key, m);
    return m;
  },

  // ---- clay ground-scatter props ----------------------------------------------
  // Blit a small decorative prop, bottom-anchored at (sx, sy), wPx wide.
  // Each PNG is pre-rastered ONCE to a ≤96px offscreen (the emojiSprite
  // pattern) so per-frame cost is a single small scaled drawImage — never a
  // hi-res rescale. Returns false (and draws nothing) when art isn't loaded:
  // decos are pure decoration, the flat clay ground is valid without them.
  _propCache: new Map(),
  // flipX: mirror horizontally. Prefers prop_*_m.png if loaded, else runtime flip.
  drawProp(ctx, key, sx, sy, wPx, res, flipX) {
    let useKey = key;
    let runtimeFlip = !!flipX;
    if (flipX && this.get(key + '_m')) {
      useKey = key + '_m';
      runtimeFlip = false; // file is already mirrored
    }
    let oc = this._propCache.get(useKey);
    if (oc === undefined) {
      const src = this.get(useKey) || this.get(key);
      if (!src) return false;
      if (!this.get(useKey)) { useKey = key; runtimeFlip = !!flipX; }
      // Larger default cache: full-tile grass carpet needs crisp edges (was 96)
      const P = res || 192, s = P / Math.max(src.naturalWidth, src.naturalHeight);
      const w = Math.max(1, Math.round(src.naturalWidth * s));
      const h = Math.max(1, Math.round(src.naturalHeight * s));
      oc = (typeof OffscreenCanvas !== 'undefined')
        ? new OffscreenCanvas(w, h)
        : (() => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; })();
      oc.getContext('2d').drawImage(src, 0, 0, w, h);
      this._propCache.set(useKey, oc);
    }
    const hPx = wPx * (oc.height / oc.width);
    if (runtimeFlip) {
      ctx.save();
      ctx.translate(sx, sy);
      ctx.scale(-1, 1);
      ctx.drawImage(oc, -wPx / 2, -hPx, wPx, hPx);
      ctx.restore();
    } else {
      ctx.drawImage(oc, sx - wPx / 2, sy - hPx, wPx, hPx);
    }
    return true;
  },

  // Affine-map a flat square texture onto the iso diamond with pixel-perfect fit.
  // top-left→top, top-right→right, bottom-left→left, bottom-right→bottom.
  // Fast path: if buildTileCache was called for this hw/hh, blits a single
  // pre-clipped OffscreenCanvas (1 drawImage, no save/clip/transform/restore).
  drawFlatTexture(ctx, key, cx, cy, hw, hh) {
    // '#r' suffix = the 180°-rotated cache variant of the same texture
    const base = key.endsWith('#r') ? key.slice(0, -2) : key;
    if (!MIRA_TERRAIN_KEYS.has(base)) return false;
    const cached = this._tileCache.get(key);
    if (cached) {
      const bhw = this._cacheBuiltHw;
      if (bhw <= 0 || Math.abs(bhw - hw) < 0.01) {
        // cache matches the current zoom — pixel-perfect 1:1 blit
        ctx.drawImage(cached, cx - hw - this._tilePad, cy - hh - this._tilePad);
      } else {
        // zoom is mid-animation: scale the stale cache to the current tile
        // size (slightly soft for a beat) instead of re-baking every frame
        const sc = hw / bhw;
        ctx.drawImage(cached,
          cx - hw - this._tilePad*sc, cy - hh - this._tilePad*sc,
          cached.width*sc, cached.height*sc);
      }
      return true;
    }
    // Slow path — cache not built yet or OffscreenCanvas unavailable
    // (draws the unrotated image; rotation only exists in the cache)
    const img = this.get(base); if (!img) return false;
    const w = img.naturalWidth, h = img.naturalHeight;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(cx,      cy - hh);
    ctx.lineTo(cx + hw, cy);
    ctx.lineTo(cx,      cy + hh);
    ctx.lineTo(cx - hw, cy);
    ctx.closePath();
    ctx.clip();
    ctx.transform(hw / w, hh / w, -hw / h, hh / h, cx, cy - hh);
    ctx.drawImage(img, 0, 0);
    ctx.restore();
    return true;
  },

  // Mira building sprite — cute 3D iso PNG bottom-anchored on the footprint
  // diamond centered at (sx, sy) with half-extents (hw, hh). maxH caps the
  // on-screen height so tall art can't dwarf its procedural neighbors.
  // `set` (optional) picks a per-planet faction pack first, falling back to
  // the shared pool. Returns drawn pixel height (0 = not drawn → fall back).
  drawMiraBldg(g, type, sx, sy, hw, hh, maxH, set) {
    let key = set ? `bldg_${set}_${type}` : '';
    if (!key || !MIRA_BLDG_KEYS.has(key) || !this.get(key)) key = 'bldg_' + type;
    if (!MIRA_BLDG_KEYS.has(key)) return 0;
    const im = this.get(key); if (!im) return 0;
    let wPx = hw * 2.05, hPx = wPx * (im.naturalHeight / im.naturalWidth);
    if (maxH && hPx > maxH) { wPx *= maxH / hPx; hPx = maxH; }
    // `sy` is the FOOT on the tile (south of the iso centroid). One small
    // contact shadow, then the sprite sits on it — no second hover-shadow.
    g.save(); g.globalAlpha = 0.10; g.fillStyle = '#1a1810';
    g.beginPath(); g.ellipse(sx, sy - 1, Math.max(5, wPx * 0.22), Math.max(2.5, hh * 0.70), 0, 0, Math.PI * 2); g.fill();
    g.restore();
    g.imageSmoothingEnabled = true;
    g.drawImage(im, sx - wPx / 2, sy - hPx, wPx, hPx);
    return hPx;
  },

  // ---- per-ore-type tinting (asteroids) --------------------------------------
  // A single PNG (asteroid_ore.png) backs every rock, so distinct ore types are
  // recovered by overlaying each ring's colour. The tint MUST be composited on
  // an isolated offscreen canvas: `source-atop` on the live game canvas would
  // paint everything already drawn under the sprite's box (stars/planets/other
  // rocks), not just this rock's opaque pixels. Only a handful of (key,tint)
  // pairs ever exist (5 ore colours), so each tinted copy is baked once at the
  // PNG's native resolution and cached — no per-frame compositing.
  _tintCache: {},
  tinted(key, tint) {
    const im = this.get(key); if (!im) return null;
    const ck = key + "|" + tint;
    let c = this._tintCache[ck];
    if (!c) {
      if (typeof document === "undefined") return im;   // no offscreen host — draw untinted
      c = document.createElement("canvas");
      c.width = im.naturalWidth; c.height = im.naturalHeight;
      const cg = c.getContext("2d");
      cg.drawImage(im, 0, 0);
      cg.globalCompositeOperation = "source-atop";       // fill only over the sprite's opaque pixels
      cg.fillStyle = tint;
      cg.fillRect(0, 0, c.width, c.height);
      this._tintCache[ck] = c;
    }
    return c;
  },

  // Like draw(), but recolours the sprite's opaque pixels with `tint` (any CSS
  // colour, e.g. a semi-transparent rgba from hexA). Falls back (returns false)
  // whenever the PNG isn't ready, so the caller keeps its procedural fallback.
  drawTint(g, key, sx, sy, wPx, rot, tint) {
    if (!GAMEPLAY_SPRITES && !STORY_KEYS.has(key) && !SPACE_CLAY_KEYS.has(key))
      return false;   // gameplay art off → procedural fallback
    const src = this.tinted(key, tint); if (!src) return false;
    const iw = src.width, ih = src.height;
    const hPx = wPx * (ih / iw);
    g.save();
    g.imageSmoothingEnabled = true;
    g.translate(sx, sy);
    if (rot) g.rotate(rot);
    g.drawImage(src, -wPx / 2, -hPx / 2, wPx, hPx);
    g.restore();
    return true;
  },
};
