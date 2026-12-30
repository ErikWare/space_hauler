# Overworld (planet surface) — handoff

Status as of 2026-09-09 (night: wilderness, salvage, homesteads, town arc, interiors, lore all landed — every step committed, suite green). Everything below is built into `game.html` and green in the
headless suite (`python3 build.py --check`). Read this first when picking the work back up.

## What exists

`src/game/overworld.js` is a top-down, Stardew-style walkable surface engine that replaced
the old isometric planet engine on every landable world. It is spliced in front of `PLANET`
at load (`PLANET.land/tick/draw/tap/launch` route to `OVERWORLD` for keys in `WORLD_DEFS`;
the iso engine is untouched and still owns its own headless selfTest).

Six worlds share ONE gameplay loop with per-world data:

| key    | theme            | liquid  | weather   | layout signature |
|--------|------------------|---------|-----------|------------------|
| mira   | earth farm       | water   | rain      | river N-S at x=40, lake W, village N, farm S (original layout, saves intact) |
| cinder | fire / foundry   | lava    | ash       | E-W lava river with two railed bridges, lava lake SE, village NE plateau |
| sorn   | desert salvage   | water   | sandstorm | 72 wide, no river, oasis by the town, pad SE |
| dusk   | snow / dark      | water   | motes     | big frozen lake W fed by a stream, pine wall N, pad SE |
| vesper | jungle / crystal | water   | warm rain | diagonal river (two bridges), dense jungle, village NW |
| selene | moon BASE        | coolant | static    | crater rim of boulders, base buildings (quarters/hangar/depot/tower), pad N |

Per world: own townsfolk art (9), own three-quest chain, three native crops (art + seeds),
own tint palette, weather effect, ambience, tree/rock/berry species, size and plan.

## Player loop (all worlds)

Land → walk (tap-to-path with BFS, drag-joystick, WASD) → contextual taps, with the tool in
hand deciding what a bed gets: Hoe digs, Seeds plants the selected native seed, Can waters (refills at wells /
water, not lava or coolant), Hand only harvests; chop/mine/pick nodes (multi-hit, regrow after N days); talk (friendship
points, gifts, chained quests with locks); trade (Buy and Sell tabs, native seeds, 2× for foreign
crops/meals straight from the ship's hold, trader ♥ discounts); orders at the Town Hall; tool levels, sprinkler, lantern and dome at the forge; one farming rule per world; barn animals fed with native crops; craft at the single bench by the farmhouse
(planks/bricks/jam/fertilizer + a stew and a preserve per world; meals = day speed buff;
fertilizer auto-applies on the next planting); sleep in the farmhouse (new day, autosave);
journal (tap the credits pill: quests / friends / stats); tap the ship to load its hold and launch (autosave,
surface memory freed).

## Data model (all in overworld.js)

- `WORLD_DEFS[key]` — name, set (art prefix), trees/hill/rocks/berries (node variants that
  MUST exist under `sprites/<set>/node_*.png`), liquid, weather {kind,p,sub}, tint keyframes
  (start at hour 5, end at 21), ambientDay/Night sfx names, seed, `base:true` (Selene
  building remap), `crops` (3 ids from SEEDS with `home === key`).
- `PLANS[key]` — `size` is the FULL map (150–176 × 120–144); every other anchor is in
  settlement coordinates and `origin` places the settlement inside it (`legacy` = the old
  size, used to remap tile-indexed saves — `sv.mw/mh/ox/oy` record what a save was written
  against). buildWorld makes a shifted copy `P` and exposes `P.home` (settlement rect).
  Outside it: 10 random biome patches (WILD table) and 4 winding dirt trails from the street
  ends to the far quadrants (`world.trails`), each ending at a salvage site.
  pad/farm/village anchors (top-left tiles), stream {ns|ew|diag|none},
  lake {w|e|se|center|none}, zones (rects with tree/rock/berry densities, `hill`), quarry,
  base/rockBase densities, `rim` (boulder ring). Everything else is derived in
  `buildWorld`: roads first (pad apron, pad column, main street at village y+6, farm lane),
  then water carved around them → road tiles the water crosses become bridges with rails.
  Mira's plan reproduces the original tile layout exactly so old saves keep their beds.
- `CONTENT[key]` — `quests` (3, chained via `after`, needs must be goods or native crops)
  and `folk` (9, slot order = roster role: farmer, smith, trader, leader, kid, elder,
  dock, grower, wanderer; art `folk_<set>_<a..i>` by slot). Bound onto WORLD_DEFS after
  definition.
- `SEEDS` (18 crops, `home`), `GOODS` (wood/stone/berry + crafted goods), `RECIPES`,
  `LIKES` (gift taste per slot), `SLOTS`.
- Save: `s.overworld[key]` = {v, day, time, tilled[], crops{idx:{sp,prog,wet}}, gone{},
  hits{}, quests{}, inv{}, can, weather, sprinklers{}, lanterns{}, domes{}, orders[], friend{}, talked{}, gifted{}, stats{},
  chat{}, flags{}, events[], plots{}, barn[], mw, mh, ox, oy}. `ensureSave` MIGRATES (fills/coerces), never wipes. Whitelisted in
  `save.js`. Node ids are `n_<tx>_<ty>` so layout edits don't orphan felled nodes.

- **Ship's hold**: `s.planetCargo` {good: n}, shared by all worlds, `CARGO` (40) items. `sv.inv` is the bag and
  stays on its world. Only `sellable` goods count (`holdUsed`); keys left by the old engine are kept and ignored,
  and a hold that an old save overfilled just takes nothing more. `openShip` / `stow` move goods, `openShop`
  sells from hold and bag.
- **Yields**: `SEEDS[k].n` a bed, +1 (Sorn +2) for full care (`crop.dry` is set when a growing bed goes a night unwatered), `LUCK` for one more.
  selfTest "income" keeps every cared-for crop above raw stone, tap for tap, at equal tool levels: rerun it before touching a price, a yield or `hits`.
- **Orders** (`fillOrders`, `sv.orders`, absent until the hall is first opened): one each of `crop`, `haul` (another world's crop) and `cook`;
  `until` is the last day. Orders and the forge spend from the bag first, then the hold (`stock`, `spend`). `world.hush` blocks a double tap after a deal.
- **Tool levels**: `s.tools` {hoe, can, axe, pick}, 1 to 3, shared by all worlds and saved; `ensureTools` turns an old `sv.canMax` 14 into can level 2.
  `hitsOf` (axe, pick, Forge Ring) and `canMax(s)` (can, Valve Ring) are the only readers. `swingBeds` is what one swing of hoe or can works.
- **Pieces** (`PIECES`): sprinkler (all worlds), bed lantern (Dusk), dome (Selene). Sold at the forge, bagged as goods, set and taken up with the Hand (`openPiece`), kept as `sv[at]{middle tile:1}`.
  Sprinkler and lantern are solid and take a bed; a dome does neither, and domes never overlap (`domeSpot`). `near(sv, kind, i)` answers whether a bed is in reach.
- **Farming rules** (`RULES[world]`, none on Mira), on once `sv.flags.rules` is set: at once in a new save, the first new morning in an older one (`startRules`, which also gives Selene
  enough domes for what grows and Dusk one lantern). Cinder: `crop.over` ash 1..3, waits from 2, `brush`. Vesper: `crop.over` vines, waits from 1, `cut`, always wet. Sorn: `noonDry` at 12:00, `crop.sip` = first
  drink had, both drinks = full care. Dusk: `dim` = half speed. Selene: `waits` without a dome. A rule only ever makes a crop wait or grow slower; selfTest `testRule` leaves a field alone for forty days.
  `waits` / `dim` / `coverOf` are the only readers for looks and growth. Brushing uses the hoe's level, cutting the axe's. A sprinkler rinses ash, keeps vines off and waters again at noon. Folk slot 0 explains (`rule_told`).
- **Ambient life** (`ambient.js`, worlds as data; `tools/ambient_demo/`): `world.life`, one layer per outdoor map, made in `buildWorld`; interiors have none. It draws tufts, butterflies, birds, lizards, drifting specks, fireflies and footprints.
  It asks for the ground through `LIFE_GROUND` and `world.stands` (every tile with anything on it, kept by `rebuildSolid`). Stepped last in `tick` with the final camera; `below` after the beds, `above` after the sorted pass, `glow` after the lamps.
  Bad weather sends it home, so it never doubles `drawWeather`. With reduced motion (read when the map is made) only still tufts, glints and prints remain.
- **Farm models**: `world.rig` = `FarmRig.kit`, `world.icons` = the scale of the tool icons, both built last in `surfaceJobs`, dropped in `buildPics` and `unloadWorld`. Without WebGL `drawPiece` and `plainCover` draw plain shapes.
  Light of lanterns and domes goes through `drawLamps` (`e.glow` = its box).
- **List dialogs** (`dlg.shop`: Guild, ship, bench, hall, forge) are drawn by `drawList`: rows carry their buttons in `acts`
  [mode, label, width, colour], `shopTap(world, s, row, mode)` does them; `dlg.open(tab)` switches tabs. The list scrolls by finger, so inside it a
  press acts on release; resting on Load or Unload repeats. A sold-out row stays until the panel closes.

## Art pipeline (`sprites/pipeline.py`, xAI image API, token in ~/.grok/auth.json)

- `python3 pipeline.py folk <set>` — 3×3 townsfolk sheet (FOLK_SHEETS has all six).
- `python3 pipeline.py crops <set>` — 3 crops × 3 stages (CROP_SHEETS has all six).
- `python3 pipeline.py tiles <set>` — 9 seamless ground textures (PLANET_TILES; selene added).
- `python3 pipeline.py hero [s|n|e] [saved_sheet]` — player frames, one sheet per facing (idle +
  8-frame walk). The cut is LAYOUT-FREE (`sheet_figures`): it finds the figure blobs on the black
  sheet, orders them row-major and cuts the first 9 with one shared window registered on head
  centre + foot line — the model asked for 3×3 drew 5×2 and that still cuts. `HERO_GRID` only
  shapes the prompt. Every facing is then scaled so the idle figure is `HERO_FIG_H` (300 px) so
  turning never pops the hero's size (the old east sheet was 30% taller than south). Saved sheets
  live in `sprites/mira/_debug/hero_mira_<d>_sheet.png`; pass one as the 2nd arg to re-cut
  without spending an API call. PFRAMES walks 8 frames at WALK_FPS=14; west = east mirrored.
  Since v1.1.0 these frames only draw when the 3D model cannot (see Rigged characters).
  Regenerated 2026-09-10 (all three facings consistent, ≤2 px head/feet drift across frames).
- `python3 pipeline.py kits <world|all> [fences|nodes|wayside|scatter|vehicles|props]` — the
  per-world prop kits (KITS table: one key vocabulary, per-world materials). Resumable:
  skips any sheet whose outputs exist, so re-run one category with a tweaked prompt via the
  single commands (`nodes selene`, `wayside sorn`, `fences cinder`, …). Fence kit keys:
  `fence_h`/`fence_h_b` (straight-on runs, tile end to end), `fence_v` (end-on strip for
  N-S runs), `fence_post`, `gate`, `railing`. Node kit per world = 4 trees (one `hill`
  species), 3 rocks, 2 berries (`WORLD_DEFS[key].berries`, picked by tile hash so the
  layout rnd() stream is untouched). Wayside/scatter/vehicle kits share generic keys
  (`signpost well craftbench wreck bench lamp` / `flowers critter bale scarecrow crates
  trough` / `pickup van hauler rover tractor trike`) and the engine addresses them via
  `WAY()/SCAT()/VEH()` with `D.set`. Ground decor `prop_*` (9 keys, engine hard-codes the
  names + heights) is per world too — `KITS[w].props`; `props <world>` also writes the `*_m`
  mirror files the manifest registers. NOTE `kits` skips categories whose outputs exist, so
  a prop refresh must be run per world with `props <world>` (old copies satisfy the check).
- If a sheet comes back with white grid lines between cells, re-cut it from
  `_debug/<kind>_<world>_sheet.png` with `grid_cells(..., inset=16)` (the border flood
  stops at the white line and keeps the whole cell otherwise). Baked captions under cells
  are harmless — the parser keeps only the main connected blob.
- Re-run a sheet if a row comes out cropped at the head (sorn/dusk folk needed a 2nd run).
- Registration lives in `src/game/sprites.js`: NODE_KIT (per-set node lists — only
  register what is on disk), KIT_SETS × WAY/SCAT/VEH_VARIANTS, CROP_DEFS, FOLK_VARIANTS,
  PLAYER_KEYS (hero), TERRAIN_TILESETS. Every life key is `prefix_<set>_variant` and
  `_artPackMatch` loads only the landing world's. The engine selfTest asserts every
  emitted key is in ART_MANIFEST. Mira keeps `tree_palm/cactus/dead` + `veh_*` legacy
  keys for the iso engine (planet_surface.js).

## Build / test / verify

```bash
python3 build.py --check     # bundles game.html and runs every headless selfTest (ALL GREEN)
```
- Browser: `game.html?qa_land=mira&v=<anything>` lands directly. The dev-server tab caches
  game.html — bump `v=` after every build or you test the old bundle.
- The automated preview pane freezes RAF and throttles timers: step with
  `for(...) GAME.update(1/60)` and draw with `GAME.draw(ctx)` after setting the transform
  `ctx.setTransform(canvas.width/CONFIG.W,0,0,canvas.height/CONFIG.H,0,0)`.
- Tap-driven regression pattern: `OVERWORLD._tapAt(sx, sy, GAME.state)` with
  `sx = W/2 + (wx - cam.x)*cam.z` (center the cam on the player first), then step ~200
  frames per action. `OVERWORLD.land(state, key)` switches worlds in place.
- Real-device risks still open: WebKit phantom-primary pointers after system gestures,
  first-view bake hitch on old phones.

## Notched screens and lost pictures

- Drawing starts inside the safe area, but the canvas is the whole screen. `CONFIG.EDGE` (`fit()` in main.js) holds the
  insets in logical units; `full()` is the whole canvas and `inSight()` the map on it. Anything that must fill the screen,
  or decides what is in view, uses these two and never `0, 0, W, H`. HUD and dialogs stay on `CONFIG.W/H`.
- A canvas drawn on top of the scene takes its transform from `g.getTransform()` (`drawLamps`), not from `canvas.width / CONFIG.W`.
- Outdoors and in caves the camera stops where the canvas, not the safe area, meets the edge of the map.
- When iOS ends the graphics process every 2D canvas loses its pixels too. `CharRig.revived()` counts the returns; `tick`
  then calls `repaint()`. A new cached canvas belongs in there. Test it by clearing the canvases as well as losing the
  context (`CharRig.loseContext`). Open: the glow pictures in `ambient.js` (`halos`) are kept for good and stay lost.

## Wilderness layer

- **Ground chunks are lazy**: `chunks[]` entries have `cv: null` until first seen; past
  `CHUNK_CAP` (24 ≈ 32 MB) the least-recently-used canvases are freed (`trimChunks`). Never
  pre-allocate them again — a 176×128 map is ~160 chunks.
- **Salvage sites** (`SITES`, kind `'site'`, ids `s_<tx>_<ty>`, art `site_<set>_<type>` from
  `pipeline.py kits <world> salvage`): 4 at trail ends + 12 scattered, multi-hit like nodes,
  `rollLoot` draws from `world.loot` (= `lootPool`: wood/stone/berry, native crops + their
  seeds → `s.seedBag`, shared crafted goods, this world's stew/preserve; capsules add
  credits). Stripped fixed sites use `sv.gone` and reset after `SITE_RESET` days.
- **Crash events**: `tickEvents` at every new day drops expired `sv.events`, rolls 0–2 new
  ones (`EVENT_TYPES`, ≥22 tiles from the farmhouse, on free walkable ground), spawns them
  via `spawnEvent` and returns the morning-card notice. `land()` respawns live events.
  Salvaged events are deleted outright.
- **Expansion plots** (`definePlots`): first four candidates around the farm that are ≥85%
  grass (pad/roads/buildings excluded) at `PLOT_PRICES`; unowned plots draw dashed stakes +
  price and carry a `sign` entity with `.plot`; `openPlotDialog` gates on `plotBlockers`
  (live nodes/sites/solid deco inside) then credits; `applyPlot` clears for good, marks
  `farmable`, removes the sign and calls `addFence` (fence kit, 2-tile gap top/bottom,
  `open` side facing the home farm left unfenced). Owned plots re-apply at build.
- Home compass: HUD edge marker to the farmhouse once it is off screen.

- **Late additions** (`buildWorld`, after the scatter): anything added to an existing map goes
  here, draws from its own `mulberry` and never from `rnd()`, so saved trees, beds and farms keep
  their tiles. The forge lives here; its old footprint stays reserved during the scatter.
- **Ground colours**: `GCOL[set]` = [ground, paving, road, liquid, soil], used by both maps and
  as the fallback while textures decode. Chunks bake this world's ground under every tile, then
  one `outline()` stroke per family, so road edges are continuous.

## Map discovery and landmarks

- **Dark map**: `openMap` / `see` / `look` ("discovery"). Land is seen in 4x4-tile cells, `SIGHT` 9 tiles round the hero:
  `world.seen` while landed, `sv.seen` (hex string) in the save. No `sv.seen` = a save from before: settlement, owned
  land and the ground round everything in `gone`, `hits` and `flags` is opened, and its live crashes stay marked. `EXPLORE` pays at 50% and 100%, once (`flags.map_<pct>`).
- `foundOut(world, e)` decides whether a map shows a place: seen, told of by a shrine (`sv.marks[id]`), or the freighter
  while its job is on. A crash is a circle (`searchArea`) until the hero is near (`ev.found`). A map tap into the dark
  (`dark: true`) walks to the edge of the known land (`findPath`'s `only`).
- **Landmarks** (`world.marks`, kind `landmark`, ids `lm_<model>`): four a world from `landmark_rig.js`, one near each
  trail's end with a path on to it, placed last with their own `mulberry` on ground nobody uses. `flags[id]`: 1 reached, 2 searched.
  selfTest `PLACED` is a fingerprint of everything else on each map; if it changes, saved worlds have moved.
- Loot: wrecks roll once more per 30 tiles from the farm (`lootFor`); a landmark pays once and best (`landmarkLoot`).
- The freighter has its own tiles (`INTERIORS.wreck.tex`, `sprites/interior/`), flat floor lights and a lighter dark (`dark`).

## Warden vaults and the six rings

- `door_cave2` (kind `vault`, `sealed`) is the Warden door from `landmark_rig.js`; the cave mouth sprite is its fallback.
  `sealReady` = every quest in `questChain` done; then the map marks it. First use plays `world.scene` (4 s, a tap skips)
  and sets `flags.vault_open`. Its place comes from the old cave's random draws: do not touch them.
- Inside: `buildVault`, the same hall on every world. `world.vault` holds the ring's `turn`; `vaultHit` is its collision,
  `tickVault` turns it and carries the hero, `vaultPieces` feeds the sorted draw list. The camera is nearly fixed, no minimap.
- Pictures: `buildPics(world, jobs)` drops the last place's pictures and builds the next behind the fade, one a tick.
- `RINGS`: flag `relic_ring_<world>` in that world's save; `hasRing(k, s)` reads it from any world. Effects sit where they
  act: harvest, `hitsOf`, `canMax`, `drawDarkness`, `foundOut`, `openMap`. At axe or pick level 3 the Forge Ring has no hit left to save and gives one more instead (`bonusOf`).
- All six and the hero in Selene's vault: the panel lights (`vault.end`), story `warden_01` to `_03` in `visual_novel.js`, then
  `overworld.selene.flags.ending` (`titled`). `openMap` needs `world.state`, so `land` calls it, not `buildWorld`.

## Town arc (farms → standing → mayor)

- `definePlots` keeps ONE cheap starter plot beside the farm; growth after that is the
  three **homesteads** (`HOMES`: Harrow Farm 700◈, Ridge Steading 1300◈, Far Acre 2200◈),
  placed one per third of the compass 24–41 tiles out (Vesper's map only fits one that way;
  its other two come from the "late additions" pass, 55 tiles out), seeded with overgrowth, broken
  fence (`addFence(..., skip)`), a derelict `site_*_ruin_hut` and a dry well.
  States in `sv.plots[id]`: 0 deed for sale (gated: `gate` = index into `questChain`,
  i.e. after quest 1/2/3), 1 owned (clear blockers, then repair with `h.repair`
  materials), 2 repaired (`setHomestead(world,h,2)`: fenced, farmable, a `bed` house of
  the world's town_house key, a working `well`). `openPlotDialog` routes homesteads to
  `openHomesteadDialog`.
- **Standing** = `farmsOwned` (starter plot + repaired homesteads) → `RANKS`
  Newcomer…Pillar of the Town; `GREET` prefixes every third chat, Guild prices shift 2%
  per rank, `openHall` shows rank and, at top rank with all quests done, ≥5 townsfolk at ♥
  and 600◈, offers **Run for mayor** → `sv.flags.mayor`, rank "Mayor", daily levy in
  `newDay` (`s_credits`, 15◈/farm + 20).
- **Mayor**: `deputise` renames the old leader "Deputy …" on a copy of the world's def. The hall's Projects tab (`TOWN`:
  lamps, stall, road) runs one at a time; `sv.town[id]` = the day it is finished. `buildTown` puts what is finished on the
  map at landing and on the morning itself: free ground by the permanent map (felled trees count as standing), in the
  order built, no random numbers, so it stands in the same place each time.

## Rooms (house, guild, cantina, hall, forge)

- `ROOMS` maps a building's **id** to a `room_rig.js` room, so a building can move without touching its room. Same world swap
  as the caves: `buildInterior` → `buildRoom` (floor offset 1,3), `w.room` = `{b, plan, x, y, pics}`. Tap = walk in
  (`canEnter`); past the door row = out. Without WebGL `canEnter` is false and the menu opens at the door (`serve`).
- `roomPics` makes the pictures from the tap on, 8 ms a tick, going on after the fade; `drawPlainRoom` stands in.
  `w.fill` (rooms, vault) = no ground chunks, darkness or minimap. `roomCam` lifts the room above an open panel.
- Things are entities of kind `thing` (`act`, `seats` = tiles to stand on) from the rig's `uses`; `useThing` says what they
  do. Tapping a keeper means the counter.
- `serve(world, s, b)`: news or a job of the keeper first (`business`), then `MENU[b.use]`. "Later" gives the menu.
- `LIVES[slot]` = who lives where, `whereIs(slot, t)` = indoors at this hour. `n.in` hides someone; `tickNPC` walks him to
  the door and in. Smith, trader and leader are always in; elder and wanderer in the cantina 17:30 to 23:00. Without WebGL
  too. A `!` or `✓` over a building means its occupant. Cottages are locked, unless the occupant has business.
- House: `sv.house` 1..3 (`HOUSE` costs), `setHouse` swaps the Mira model; other worlds only grow inside. Chest:
  `sv.chest`, 30/60/120, stays on its world. `pay` takes bag, then hold, then chest.
- `newDay` always runs on the surface (`dawn(top, …)`), also from a room or a cave. A save made inside loads as any other:
  the hero's place is not saved.

## Interiors (caves, freighter, old hall)

- `ENTRANCES` (4 per world, kind `'door'`, ids `door_cave1|wreck1|ruin1|cave2`; cave2 is
  `sealed` until the whole chain is done). Tap → `enterInterior` fades and
  `switchWorld`s to `buildInterior(parent, ent)`; `w.parent` holds the surface; the
  `exit` door calls `leaveInterior`. `switchWorld` resets MW/MH, chunks, particles, cam.
- `buildInterior`: all `G.WALL` (new ground type: GFAM 4, GSOLID, drawn as the paving
  texture under `world.wallCol`), 1 entrance room + up to 6 rooms joined by L corridors,
  ~65% of corridors plugged with a minable node (`INTERIORS[kind].plug`: ore/rubble),
  lanterns (`light:true`) in a room corner, `chests` (one-shot, `sv.flags[id]`, roll
  `rollLoot` + 2 crystal in caves), a `shrine` (lore line from `LORE[kind]` + hint to the
  nearest unsalvaged wreck + 3 seeds first time), and in the freighter the `pickup`
  power core while `q_core_<world>` is state 1 and `sv.flags.core_<world>` unset.
  **Corridor mouths** (room tiles touching a corridor tile, from the `corr` set) go into
  `taken` before anything solid is placed, and lantern/chest/shrine/core each try a short
  candidate list via `place()`. The lantern used to sit on the top-centre tile — exactly the
  mouth of every corridor arriving from above — and walled off rooms in 20 of 24 interiors
  (fixed 2026-09-10; selfTest now BFSes every room of all four interiors with plugs mined,
  because `findPath`'s nearest-tile fallback never fails and hid it). `OVERWORLD._buildInterior`
  is exposed for the harness. Node ids `i_<door>_<x>_<y>` persist in `sv.gone/hits` (the surface build only purges
  `n_`/`s_` ids). New NODES ore/crystal/rubble, GOODS ore/crystal/power_core (sell 0 →
  hidden from the shop). `tickEvents` no-ops inside.
- `drawDarkness`: offscreen cover with destination-out holes at the player and every
  `light` entity; weather/night are skipped inside; tint is the interior's fixed one.
- **Quest 4** (`q_core_<world>`, bound after CONTENT): given by the first folk without a
  quest, needs `power_core`, reward 220◈, after the old chain's last link. The HUD compass
  points at `door_wreck1` while it is active.

## Lore packs

- `LORE_PACK[world]` = 8 entries (the Wardens / the Hollow / the six-world seeding, one
  facet per world, last entry is colony-era steel tying to the power cores). `LORE_N`
  glyph stones (kind `relic`, shrine art) per world; `analyzeRelic` reveals entries in
  discovery order (`sv.lore[]`, `sv.flags.relic_<id>`); journal tab 4 "Lore" lists them.

## Movement

- **Press gestures** (`press` / `drag` / `release`; public as `tap` / `drag` / `release`): HUD, dialogs
  and maps react on the press. A press on the world only records its spot and acts when lifted (a tap)
  or after resting `HOLD` (0.3 s, so a pointerup iOS drops still acts); travelling `DRAG` (14 px) first
  makes it a steer that never acts. A slow drag keeps resetting the rest timer. `_tapAt` = press + release.
- **Tools and strokes**: `tool` (hand / hoe / seeds / can, `TOOLS`) is never saved; landing and every morning put
  the Hand back. `takes(world, i, job)` is the one rule for what a bed accepts, `bedJob` the order. A drag that
  starts on soil with a tool out (or on a ripe bed with the Hand) is a stroke: `crossBeds` queues beds into `p.queue`,
  `nextBed` walks and works them through the usual `startWork`, checking each again so nothing is wasted. Everywhere
  else a drag steers. At level 2 and 3 a stroke's `a.dir` makes hoe and can reach ahead, and at level 3 beds either side count (`wanted`). A second stroke joins the queue; a tap, steering, a dialog or a new day drops it. The camera
  holds still under the finger and slides only near the edge the finger moved towards. Ripe beds are also picked by
  a tap with any tool. Bed states: pale with an empty drop = dry, dark with a full drop = watered, half a drop = Sorn's first drink, gold tick = ripe, two bars = the crop waits, moon on the left = half speed.
- Multi-hit nodes/sites: a TAP is one hit by design (tree/rock 3 at tool level 1, berry 1) — the repeated tap is
  part of the gathering feel. HOLDING the press on the node keeps swinging every `WORK_GAP`
  (0.45 s) via `p.work`, which `tick` clears the moment `ptr` is gone/moved/not yet acted or a new order lands.
- Quest tracker pill under the clock (`activeQuest`: the one state-1 job, its giver and entity)
  shows every need live; at ✓ the edge compass points at the giver with a `!` instead of home.
  The pickup/items pill drops to y=76 while a tracker is up; the old bottom-bar need pill is gone.
- **Minimap** (`drawMiniMap`, 96 px under the credits pill, 2 px/tile outdoors, 3 inside):
  `mmTerrain` caches a 1 px/tile canvas of `w.ground` (rebuilt every 2 s so tilled soil shows,
  0.4 s inside), `drawMapMarks` overlays buildings/farmhouse/doors/sites/folk/quest giver `!`/
  wells/ship/relics, and the player as an orange heading arrow drawn last. The window stops at the
  world edges and its origin lands on whole device pixels (a fractional one makes the terrain shimmer). Tap it → `w.bigMap` full-world overlay (pauses the clock like the
  journal, Escape/closeMenu closes); tapping a spot on it orders a plain walk there, never the tile's action (outdoors only).
  Interiors show only tiles within ~6 of where the player has stood (`w.mmSeen`, filled by
  `mmSee` when the player's tile changes) so the dark stays unexplored. The home compass marker
  is pushed left of the panel. Headless: `mmTerrain` returns null without `document`.
- Tapping water anywhere (bank or deep) walks to the nearest reachable tile and refills.

Tap paths are BFS on the tile grid, then string-pulled (`smoothPath` / `lineClear`, same 4
body sample points as `moveBody`) into a few diagonal legs. Heading eases toward the
command (`p.vx/vy`, k = dt·14), sprite facing (`p.dir`) flips only when the other axis dominates by 1.4×,
and waypoint stalls are progress-based (`wpD`, 0.5 s player / 1 s NPC) — do NOT reintroduce
a fixed per-leg timer, legs are long now. NPCs share `findPath(..., n.x, n.y)`.

Walk animation runs on ground really covered: `p.gait` (px since the walk began) picks the frame, one
8-frame cycle per `STRIDE` (86 px), a footfall (sound + dust) every half stride; a blocked hero is idle.
The map arrow reads `p.heading` (radians, unwrapped, 0 = east, + = south, eases to `p.headTo`); `p.speed`
is actual px/s; `p.dir` only picks a sprite.

## Rigged characters

The hero and all townsfolk are live 3D models (`char_rig.js` over `src/vendor/three.bundle.js`, both inlined by `build.py`
just before `overworld.js`). Three calls:

- `poseFigure(e, look, h, heading, action, phase, weight)` once per drawn frame for everyone in view. It keeps the model
  on `e.fig`, and takes speed from the ground `e` covered since its last pose. `action` is a rig clip name or null; it runs at its own pace unless `phase`
  (0..1) drives it by hand. `poseHero` is the hero's use of it. The hero passes `p.headTo`:
  the model does its own turn smoothing, so `p.heading` would smooth twice and lag.
- `CharRig.render([...], scale)` once per frame with everyone posed.
- `drawFigure(g, e)` at the entity's place in the y-sorted list. It returns false when there is no WebGL
  or its context is lost: draw the sprite then (`drawPlayer` shows how). It recovers by itself.

**Work** (`MOVES`, `startWork`, `landWork`, `tickWork`, `swingPhase`): `doAction` is still the whole game
effect; `p.swing` is the move that leads to it. The wind-up runs over the last 0.2 s of the walk and the
effect lands on arrival, on the clip's contact frame. Ordered while already in place it lands `LEAD`
(0.08 s) after the tap. From arrival the job is `due`: a new touch, steering, a dialog or leaving calls
`landWork`, so it happens once and at once. Before arrival, turning away cancels it. Held swings loop on
`WORK_GAP`, unchanged. Ground jobs stop beside the tile (`reach`), talking stops at arm's length. Never
stretch `LEAD` to fit a clip; change the clip phases in `MOVES`. After salvage, a chest or a power core
`p.carry` shows a carry pose for 1.6 s; it never blocks walking or work. Harvest and power core show the
real art in the hand (`p.held`), because the rig's `pick` clip only knows a carrot.

**Townsfolk**: `e.look = CharRig.look(set, letter)`; `folkArt(set, slot)` gives the letter for sprite and look alike
(Mira's art is lettered in another order, `FOLK_ART`). `n.heading` is the way they walk or the hero they talk to; the
sprite's flip comes from it. `talksTo(n)` is true while their dialog (or the trader's Guild list) is open: they stand,
face the hero and play `talk`. `sculptCast` builds hero, nine people and tools a slice per tick; the landing fade
waits for it (`HOLD_FADE`, 2.5 s at most), anyone not `ready` draws as a sprite. `land` calls `CharRig.keep`, so only
the current world's people stay in memory.

Footfall dust and sound follow the model's own feet while it draws, `STRIDE` otherwise. `dropCast()` frees
the vertex buffers on launch, landing and entering or leaving an interior; sculpted meshes stay in memory
(about 0.1 s each to rebuild), and so does the small WebGL canvas, which `char_rig.js` cannot release.

## Barn animals

`ANIMALS[world]`: species, product (`good`), dish, names, bubble height. `sv.barn` = up to `STALLS` of `{name, fed, due, ready, love}`,
empty in older saves. `feed` takes the cheapest native crop from bag then hold; `milk(sv)`, on a new day and on load, turns
a past day's feed into `ready`. An unfed day costs that product only. Hearts count days fed and change nothing else.
Buying: Guild Buy tab or an empty stall (`buyAnimal`). Product = dearest native crop + 6◈ (selfTest holds it there);
`dish_<world>` cooks it; the hall asks for either only while the barn has animals.

- **Pen** (`addPen`): placed last in `buildWorld`, no random numbers: the nearest open ground to the barn (6x3 tiles, or 4x3 where that
  would be far off), only if nothing that could be reached is cut off. `e.pen` marks its parts; `PLACED` skips them.
  The entity `pen` is the trough and makes the whole inside solid.
- **Animals** (`w.animals`, kind `animal`): `tickAnimal` roams inside `pen.box` and never steps closer than `pen.gap`.
  `poseAnimal` / `drawFigure` / the shared `CharRig.render` draw them with `animal_rig.js`; without WebGL an emoji stands in. `AnimalRig.prepare`
  runs behind the landing fade. Tapping an animal opens the barn list from in front of the gate.

## Building models

`e.model` names a `bldg_rig.js` building; so far farmhouse (three levels), barn and well of the Mira farm (`buildWorld`) and the mayor's market stall (`stallDef`, all worlds); `freshModels` pictures one that appears or changes later; landmarks (`e.lm`) use the same path through `LandmarkRig.picture`. They stand
on the sprite's own tiles, so solid tiles and beds are the same with or without them. `sculptCast` draws one picture per
tick into `e.pic` behind the landing fade, before the people; without WebGL `e.pic` stays empty and the sprite draws.
`spriteBox` takes its size from the picture. `veilModels` turns a building see-through while the hero is behind it. At
night `drawLamps` paints the lit windows on a second canvas in scene order (`paintEntity`), so people in front hide the
light. Chimney smoke comes from `pic.smoke`. `unloadWorld` frees the pictures. To add one: give the entity a `model` whose
`fw`, `fh` and `left` match its tiles; selfTest checks this and that no other world has any yet.

## Known gaps / next ideas

- Polish pass 2026-09-10 (scripted exploration on Mira: 12 far walks eff ≤1.35, no fails/stalls;
  gather/farm/refill/talk/quest loops; drag-steer cancels tap path and stops on release).
- Real-device pass still owed (simulator boots fine): phantom pointers after system
  gestures, first-view bake hitch.
- Sorn wayside pieces carry small sand pads under them (cosmetic).
- Browser-verified 2026-09-09: glyph stones + analysis dialog, homestead deed sign/dialog,
  hall board, Lore tab, home compass. Fixes from that pass: dialog box height now follows
  the wrapped text (`wrapText`), deed-sign tile kept clear of overgrowth, compass marker
  keeps clear of the bottom pill row, journal tabs share the row with Close, Lore entries
  wrap by measured width. Repaired-homestead visuals (house/well/fence) and the mayor run
  dialog were verified by forcing `sv.plots`/quests/friends in the save and re-landing.
  Interiors verified visually earlier.
- Ideas queued next: crash-event rewards scaling with standing; more interior art
  variety (wall textures are the paving tile darkened); a 'six cores' meta-quest across
  worlds that the lore already points at.
- Fixed sites and events are only ever placed on `reserved === 0` ground, so a busy zone
  can leave fewer than 12 scattered sites.
- A few generated ground textures carry a faint baked seam line (cinder/selene road);
  regenerate the tile or scrub the column (replace an outlier row/column by its
  neighbours' average).
- Ideas queued: surface music loop, festivals on a day cadence,
  interiors.

## Memory pointer

`~/.claude/projects/-Users-dstrading-game-dev-space-hauler/memory/overworld-engine.md`
holds the same facts plus the harness gotchas (bubble-phase pointer trap, stale flight
axes, cache-buster) for future sessions.
