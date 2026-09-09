# Overworld (planet surface) — handoff

Status as of 2026-09-09. Everything below is built into `game.html` and green in the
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

Land → walk (tap-to-path with BFS, drag-joystick, WASD) → contextual taps: hoe the fenced
plot, plant the selected native seed, water (can refills at wells / water, not lava or
coolant), harvest; chop/mine/pick nodes (multi-hit, regrow after N days); talk (friendship
points, gifts, chained quests with locks); trade (native seeds, export bonus 2× on foreign
crops/meals, trader ♥ discounts, bigger can); craft at the single bench by the farmhouse
(planks/bricks/jam/fertilizer + a stew and a preserve per world; meals = day speed buff;
fertilizer auto-applies on the next planting); sleep in the farmhouse (new day, autosave);
journal (tap the credits pill: quests / friends / stats); tap the ship to launch (autosave,
surface memory freed).

## Data model (all in overworld.js)

- `WORLD_DEFS[key]` — name, set (art prefix), trees/hill/rocks/berry (node variants that
  MUST exist under `sprites/<set>/node_*.png`), liquid, weather {kind,p,sub}, tint keyframes
  (start at hour 5, end at 21), ambientDay/Night sfx names, seed, `base:true` (Selene
  building remap), `crops` (3 ids from SEEDS with `home === key`).
- `PLANS[key]` — size, pad/farm/village anchors (top-left tiles), stream {ns|ew|diag|none},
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
  hits{}, quests{}, inv{}, can, canMax, weather, friend{}, talked{}, gifted{}, stats{},
  chat{}, flags{}}. `ensureSave` MIGRATES (fills/coerces), never wipes. Whitelisted in
  `save.js`. Node ids are `n_<tx>_<ty>` so layout edits don't orphan felled nodes.

## Art pipeline (`sprites/pipeline.py`, xAI image API, token in ~/.grok/auth.json)

- `python3 pipeline.py folk <set>` — 3×3 townsfolk sheet (FOLK_SHEETS has all six).
- `python3 pipeline.py crops <set>` — 3 crops × 3 stages (CROP_SHEETS has all six).
- `python3 pipeline.py tiles <set>` — 9 seamless ground textures (PLANET_TILES; selene added).
- `python3 pipeline.py hero [s|n|e]` — player frames, one sheet per facing (HERO_*).
- `python3 pipeline.py craft mira` — the bench (`way_craftbench`).
- Re-run a sheet if a row comes out cropped at the head (sorn/dusk folk needed a 2nd run).
- Registration lives in `src/game/sprites.js`: FOLK_SETS, CROP_DEFS, WAY_VARIANTS,
  PLAYER_KEYS (hero), TERRAIN_TILESETS; `_artPackMatch` loads only the landing world's
  folk/crops. The engine selfTest asserts every emitted key is in ART_MANIFEST.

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
  canvas memory eviction after backgrounding (≈27 MB of baked chunks per world), first-view
  bake hitch on old phones, drag magnitude off slightly on notched screens.

## Known gaps / next ideas

- Mobile `www` sprite copy not refreshed for the iOS build (`build_mobile.py` copies ALL
  sprites; run it before `cap sync`).
- Vehicles/scatter/wayside art is still the shared Mira set on every world.
- A few generated ground textures carry a faint baked seam line (cinder/selene road);
  regenerate the tile or scrub the column (see the seam-scrub snippet in the session log:
  replace an outlier row/column by its neighbours' average).
- Selene has no crystal tree sprite (uses dead trees); `node_selene_tree_crystal` would
  need generating.
- Ideas queued: animals around the barn, surface music loop, festivals on a day cadence,
  interiors, per-world vehicles.

## Memory pointer

`~/.claude/projects/-Users-dstrading-game-dev-space-hauler/memory/overworld-engine.md`
holds the same facts plus the harness gotchas (bubble-phase pointer trap, stale flight
axes, cache-buster) for future sessions.
