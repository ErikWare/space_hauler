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

// ---- planet surfaces (game/overworld.js) ----
// Every picture a landing can draw: SURFACE maps its key to its world, 'all' for the hero, or null when it is
// fetched on first use. loadPack() fetches one world's worth, so list only what OVERWORLD draws and what is on
// disk. Made by sprites/pipeline.py, except the freighter (tools/ground_art).
const SURFACE = new Map();
{
  const reg = (key, set, file) => { ART_MANIFEST[key] = `sprites/${file}.png`; SURFACE.set(key, set); };
  // One vocabulary per kind, painted for each world: key <kind>_<set>_<variant>, file <set>/<kind>_<variant>.png
  const KINDS = {
    prop: ['grass_tuft_a', 'grass_tuft_b', 'flower_white', 'flower_pink', 'pebble_cluster', 'bush_round', 'reed_clump', 'stone_mossy', 'stump_small'],
    folk: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'],
    veh: ['pickup', 'van', 'rover', 'tractor'],
    way: ['signpost', 'well', 'craftbench', 'wreck', 'bench', 'lamp', 'fence_h', 'fence_h_b', 'fence_v', 'fence_post', 'gate', 'railing'],
    scat: ['flowers', 'bale', 'scarecrow', 'crates', 'trough'],
    site: ['wreck_ship', 'wreck_pod', 'ruin_hut', 'ruin_tower', 'cache', 'wreck_truck'],   // salvage sites
    dng: ['cave_mouth', 'hatch', 'door', 'chest', 'chest_open', 'shrine', 'lantern', 'core', 'crystal'],   // interiors
  };
  const GROUND = ['grass_base', 'grass_pebbles', 'soil_tilled', 'crop_harvest', 'road_dirt', 'path_stone', 'water_stream', 'wildflowers'];
  const HOUSES = ['town_house', 'town_house_b', 'town_house_c', 'barn', 'traders_guild', 'city_hall', 'cantina', 'blacksmith'];
  // What differs by world: trees (the last one grows on hills), rocks and berries; the three native crops; the houses.
  const WORLDS = {
    mira:   { node: ['tree_oak_a', 'tree_oak_b', 'tree_birch', 'tree_pine', 'rock_a', 'rock_b', 'rock_mossy', 'berry_bush', 'berry_bramble'], crop: ['carrot', 'grain', 'tomato'] },
    cinder: { node: ['tree_ember_a', 'tree_ember_b', 'tree_thorn', 'tree_charspire', 'rock_basalt_a', 'rock_basalt_b', 'rock_obsidian', 'berry_cactus', 'berry_firepod'], crop: ['pepper', 'gourd', 'root'] },
    sorn:   { node: ['tree_cactus_a', 'tree_cactus_b', 'tree_acacia', 'tree_joshua', 'rock_sand_a', 'rock_sand_b', 'rock_scrap', 'berry_cactus', 'berry_desertfig'], crop: ['melon', 'bean', 'pear'] },
    dusk:   { node: ['tree_pine_a', 'tree_pine_b', 'tree_frostoak', 'tree_darkspire', 'rock_ice', 'rock_a', 'rock_snowcap', 'berry_frost', 'berry_night'], crop: ['leek', 'turnip', 'frostberry'] },
    vesper: { node: ['tree_jungle_a', 'tree_jungle_b', 'tree_fern', 'tree_crystal', 'rock_a', 'rock_crystal', 'rock_b', 'berry_glow', 'berry_vine'], crop: ['glowfruit', 'grape', 'corn'] },
    selene: { node: ['tree_crystal_b', 'tree_lichen', 'tree_dead', 'tree_crystal_a', 'rock_moon_a', 'rock_moon_b', 'rock_meteor', 'berry_glow', 'berry_dome'], crop: ['sprout', 'tuber', 'domeberry'],
      houses: ['shelter', 'apartment', 'barracks', 'hangar', 'cargo_bay', 'ctrl_tower', 'med_bay', 'power_station'] },   // the moon base
  };
  for (const [set, own] of Object.entries(WORLDS)) {
    for (const [kind, variants] of Object.entries({ ...KINDS, node: own.node }))
      for (const v of variants) reg(`${kind}_${set}_${v}`, set, `${set}/${kind}_${v}`);
    for (const v of GROUND) reg(`${set}_flat_${v}`, set, `${set}/${set}_flat_${v}`);
    for (const c of own.crop) for (const st of [1, 2, 3]) reg(`crop_${set}_${c}_${st}`, set, `${set}/crop_${c}_${st}`);
    for (const h of own.houses || HOUSES) { const k = set === 'mira' ? `bldg_${h}` : `bldg_${set}_${h}`; reg(k, set, `${set}/${k}`); }
  }
  // The hero without WebGL, one sheet per facing: idle + 8 poses of the walk; west is east mirrored.
  for (const d of ['s', 'n', 'e']) for (let f = 0; f < 9; f++) reg(`hero_${d}_${f}`, 'all', `mira/hero_${d}_${f}`);
  // The downed freighter's tiles, one set for all worlds.
  for (const v of ['deck', 'wall', 'wall_top', 'light']) reg('freighter_' + v, null, `interior/freighter_${v}`);
}

// Clay space pack (stations / outposts / battle-group ships) — always renders,
// like the planet art: these ARE the polished art line, not the dormant
// hero-shot gameplay PNGs the GAMEPLAY_SPRITES gate exists for.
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
// bandwidth on PNGs that can never draw. Story, planet and space pack art always renders.
if (!GAMEPLAY_SPRITES)
  for (const k of Object.keys(ART_MANIFEST))
    if (!STORY_KEYS.has(k) && !SURFACE.has(k) && !SPACE_CLAY_KEYS.has(k)) delete ART_MANIFEST[k];

function _artIsBootKey(k) {
  if (!ART_MANIFEST[k]) return false;
  if (SURFACE.has(k) || RELIC_KEYS.has(k)) return false;
  if (k.indexOf("_beauty") >= 0 || k.indexOf("_hero") >= 0) return false;
  for (let i = 0; i < PLAYER_LINE_HULLS.length; i++) {
    const h = PLAYER_LINE_HULLS[i];
    if (h === "vulture") continue;
    if (k === "ship_" + h || k.indexOf("ship_" + h + "_") === 0) return false;
  }
  return true;
}

const ART = {
  img: {},
  ready: false,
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
    for (const [k, of] of SURFACE) if (of === set || of === 'all') this.ensure(k);
  },
  dropSurfacePacks() {
    if (HEADLESS) return;
    for (const k of Object.keys(this.img)) {
      if (!SURFACE.has(k)) continue;
      const im = this.img[k];
      if (im) im.src = "";
      delete this.img[k];
    }
    this._surfacePack = null;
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
