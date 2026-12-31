# Architecture

How the source is built up and the rules for new code. Plain JavaScript in `src/`, joined in the explicit order of the file list in `build.py` into one `game.html`. The page and its styles are `src/page.html` and `src/page.css`; `build.py` only builds and runs the checks. No framework, no bundler; that stays.

## Who owns what
Layer | Owns | May call
---|---|---
`src/content/` | data only: items, stations, residents | nothing
`src/core/` | config, input, camera, physics | content
`src/modules/` | the rules engine | core, content; never GAME
rigs, `src/game/*_rig.js` | data in, picture out | rigs earlier in the load order; never read GAME or write saves
`src/world/` | space; `rendering.js` links game objects to models | rigs, modules, core, content
`src/game/` | features on GAME | everything above, and each other by name
`src/main.js` | init, update, draw, boot | everything

- `overworld.js`: planets, walking, rooms on planets. `station_room.js`: what a place or person in a station's halls opens; `content/station_halls.js`: which stations have halls. `wrist.js`: the wrist console; it only reads state, never changes it. `save.js`: the only reader and writer of save slots.
- `station_walk.js`: a station of several halls, from data in the form of `mira_station.js`: the way between them, the list, building the next hall ahead. `hall_rig.js`: a hall from its data: floor, walls, doorways (`doors`: side, tile, where to), what is drawn over whom, the picture; `hall_pieces.js`: what stands in it; `hall_light.js`: materials, lamps, shadows. `hall_krag.js`, `hall_vex.js`, `hall_nox.js`: the walls, the outside, the light and the furniture of a faction's stations (Mira's own are in the two files before), as rows in `HallRig.WALLS`, `OUTSIDES`, `LIGHTS` and pieces; `hall_folk.js`: how the people there look.
- A new station: a data file in `content/` like `dusk_station.js`, a line in `station_halls.js`, its people in `residents.js` and `hall_folk.js`, then `tools/mira_demo/check_mira.js <id>`; `tools/mira_demo/portraits.js` takes their portraits.
- `sectors.js`: which outposts belong together, how they help each other, what a cleared sector is and brings; `sector_map.js`: its ring and card on the map.
- `hall_view.js` alone knows how a turned floor lies on the screen: draw, tap, sort and steer through it. It serves the halls and the open land.
- `economy.js`: what is found in space (`rollFind`, `shipLoot`, `crateLoot`) by the numbers of `CONFIG.loot`; which module a ship leaves says `ForgeFaction.getDrop`. `QUESTS.rewards` is the only table of pay; fixers and contracts go by `_middlePay`. `rollNamed`, `placeTaken` (lamps); `newTrip`, `haul` (brought since the last docking, `s.trip`); all earnings are counted by `countCredits`. What a named find does: `KNACKS` in `equipment_system.js`, numbers in `CONFIG.loot.named`; the choice of three (`sec.choice`, `s.asking`) is in `sectors.js`.
- `ship_rig.js`: a hull's `mounts` (x, y, z, size) are its gun slots in slot order; FITTINGS holds the guns by catalog base, else by weapon type; the game says what a hull wears with `fit(slots)`, or once with `ShipRig.wears(fn)` for ships made without a loadout.
- `land_rig.js`: open land under the same turned camera: ground, plants, rock, falls, caves.
- `land_pieces.js`: everything that stands on open land. A new thing is a row in `PIECES` and an entry in `MODELS` or `OWN` (`tools/world_demo/world_kinds.js`). How it looks on another world: a DEFS row with `as`, a row in `SHAPES`, or nothing, and `DRESS` colours it. `check_pieces.js` holds it to its tiles, its door and both street sides.
- `land_areas.js`: a world of several joined areas: ways between them, the neighbour made ready ahead, discovery and changes kept per area. It makes WORLDS from LANDS. A world with a layout opens turned, has no pictures in `sprites.js`, and shows `#noLandPanel` where WebGL is missing.
- `content/<world>_land.js`: a world's layout (LANDS), one file each. All six worlds have one; none is drawn straight. `content/looks.js`: what each thing of a world looks like on turned land; a world's look is WORLDS + DRESS + SHAPES, never a branch in code. `hot: [r, g, b]` in GROUNDS: its water gives light at night. `glade` rects: nothing with a crown grows there; `clear`: nothing grows at all. `d` in `rects`: an upper level of boards on posts. `find.tells`: the words of a way that asks first. A cave's or world's own rule is data in its land file; `overworld.js` only runs it.
- `content/neighbours.js`: what people say about the player, by world and place in life; `overworld.js` finds what is new (`notice`) and who tells it (`tell`). A friend's gifts go by place in life, never by name; no code lowers `sv.friend`. A content file `overworld.js` reads also goes into `tools/mira_demo/build_demo.py`.
- `content/furnishing.js`: what the player's house can be furnished with, data only; a new thing needs a row there and a piece in `inside_pieces.js` with `high`. `sv.home` absent: nothing was chosen. `InsideRig.fits()` alone decides what goes where. A building in other colours: `BldgRig.painted()`. A keepsake is three things: words in `neighbours.js`, a row in `furnishing.js`, a model in `inside_pieces.js`.
- Going into a room (`overworld.js`): the dark is drawn once, then `due()` gives the free frames to the room until the room, its people, 'stool' and 'lantern' are ready; no `setSize` and no `BldgRig.release()` meanwhile. Room work goes in small steps: a kit made with `later` throws its dice at once and works out its points in `settling()`; a piece over 4 ms at 4x slowdown must `yield`. `HallRig.parts` is a generator: drain it. `HallLight.unroll()` and `warm()` run at landing and in idle frames, so no canvas grows and no shader compiles at a door.
- The player's house: `setHouse` (`overworld.js`) sets its model by level on every world; the room comes from that model. Level 1 is a cottage except on Mira. The ground right of it (four tiles by two from its left edge) stays free in every home area; `check_rooms.js` holds it. `sv.home.grown`: its places are those of the house as it stands outside; without it `homeNow` moves an old house over. `InsideRig.settle(places, home, from)` is the one way from one house into another.
- Evening (`overworld.js`): `hourAt` is the only pace of the clock, `EVENING` the one place for who is in the cantina; `late` in `neighbours.js` holds the dock hand's lines after 8 pm. `world.scar` is never saved: a landing sets it, dawn clears it. `CharRig.setSeat` and `setLantern` go on under any action. A thing outdoors to be used is a land row with `find.kind: 'thing'` and `act`.
- `land_marks.js`: what one does at a landmark; rows `LANDS.<world>.pastimes`, save flag `did_<id>`. `closeBy()` in `overworld.js`: things near the hero by squares; trees and rocks never move. Ice in an area needs a `rule`.
- `tester.js`: the tester view and `?qa_land`; test builds only (`TEST_ONLY` in `build.py`, `--store` leaves it out), so no other file names it. `GAME._ownStore`: a page that keeps its run to itself. Settings go through `_saveStore()`, never straight to localStorage.
- `land_build.js`: what one builds on land one owns: a row in `content/buildings.js` (price, draw, limits, piece), the area's record in `sv.areas[id]`; draws nothing. `build_screen.js` only draws. Overworld pays, asks `fits` and `lacks`, then `put`. Beds of an area come from `fieldOf(world)`, never from `sv.tilled`.
- `land_wilds.js`: wild areas without end from a seed (`content/wilds.js`) and which building stands there on a day (`content/wayside.js`); a world's own are `WAYSIDE_OF` and `on: '<world>'`; own dice, no state; a world takes it with `...LandWilds.of({...})` in its `LandAreas.WORLDS` row.
- `tools/world_demo/touch_land.js`: plays any world with a layout by touch; a new world adds its rows there. `old_<world>.json` beside it: a save of the build before the switch, for `check_move.js` and the act `kept`.
- `tools/rig_checks/`: checks of the rigs that need no page of their own. A new wall kind with a thick skin needs a row in the door table of `build()` in `bldg_rig.js`.
- `land_caves.js`: every place under the ground, dug from `content/caves.js` and a seed, for today's view and the turned one, and joined to a world's areas behind its doors; a world's own cave rule goes in as data. `land_vault.js`: the vault's hall and its turning stones. `check_caves.js` holds both.
- `inside_rig.js` (after `land_rig.js`): rooms inside buildings, made from `BldgRig.DEFS` and a row of `content/interiors.js`; furniture in `inside_pieces.js`; drawn by `hall_rig.js`, walked by `station_walk.js`, where a part may be open land.
- `town_rooms.js` (after `inside_rig.js`): which room is behind which door of a world on turned land. A room is a row of `INTERIORS`, a door a row of `TOWN_ROOMS`, what differs on a world a row of `ROOMS_OF` (all `content/interiors.js`); what is done with a thing is the table in `useThing` of `overworld.js`. `check_rooms.js` holds it.
- Talks: story and job briefings run through `vnStart`; small talk is lines in the resident's data. No other format.

## Rules
1. A new station or resident is a row of data. No `if (station === ...)` in code.
2. Never read meaning from an id string; put a field on the row.
3. Never reassign another module's function. Call the hook by name inside the original function.
4. Station ids 0 to 9, `st<id>_r<rank>` ids and existing save fields never change. A new save field has a default when absent and is covered by an old-save fixture.
5. No new `rnd()` call during world setup: the world is regenerated from one seed, so an extra call moves old players' worlds. Decoration uses its own seeded generator.
6. A new room adds data, not a function named after a station.
7. No new `typeof X !== "undefined"` guard for a module that is always built in. Browser and WebGL checks are fine.
8. A replacement deletes the old code and pictures in the same change, unless they are the fallback without WebGL.
