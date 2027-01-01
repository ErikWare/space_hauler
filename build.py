#!/usr/bin/env python3
"""
Space Hauler v4 build.

Concatenates src/modules/*.js (the eight Forge modules, in dependency order) then
src/**/*.js (the game, in load order), and puts the result, with src/page.css,
into src/page.html: a single self-contained game.html with the HARNESS comment
markers preserved.

The nine modules are plain IIFEs that attach their global (ForgeItemSystem …
ForgeNPC); inlined first, they satisfy every bare-global reference the game code
makes. The one library, three.js, is vendored as a plain script (src/vendor/). No
build tooling — just string concatenation.

    python3 build.py            # → game.html
    python3 build.py --check    # build, then run the headless selfTest in Node
    python3 build.py --store    # game.html as it goes to the App Store: without the tester view
"""
import os
import subprocess
import sys

ROOT = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(ROOT, "src")
OUT = os.path.join(ROOT, "game.html")

# Dependency order matters: item_system + equipment before faction; item_system
# + combat before faction/npc; world before station_store. (All attach globals.)
MODULES = [
    "item_system", "equipment_system", "hud",
    "world", "station_store", "combat", "faction", "npc",
]

# Game load order: config (CONFIG + GAME) first, then camera/input/physics, the
# world builders (sprites defined before use), then the game systems, then main
# (init/update/draw/selfTest/boot) last.
GAME_FILES = [
    "content/stations.js", "content/residents.js", "content/mira_station.js", "content/vesper_station.js", "content/cinder_station.js", "content/arix_station.js", "content/dusk_station.js", "content/sorn_station.js", "content/wreck_station.js", "content/halveth_station.js", "content/noxprime_station.js", "content/shrine_station.js", "content/station_halls.js",   # the tables of stations and of their people; read while the files below load
    "content/neighbours.js",      # what the people of the worlds say about the player
    "core/config.js", "content/catalog.js", "content/sites.js", "content/interiors.js", "content/furnishing.js", "content/buildings.js", "content/orchard.js", "content/wilds.js", "content/caves.js", "content/wayside.js", "content/looks.js", "content/mira_land.js", "content/dusk_land.js", "content/sorn_land.js", "content/cinder_land.js", "content/vesper_land.js", "content/selene_land.js", "game/sprites.js", "core/camera.js", "core/input.js", "core/physics.js",
    "world/stars.js", "world/planets.js", "world/ores.js", "world/fields.js", "world/regions.js", "world/junk.js", "world/obstacles.js", "world/rendering.js", "world/fog.js",
    "game/drone_pilot.js", "game/drone_mend.js", "game/audio.js", "game/player.js", "game/economy.js", "game/item_icons.js", "game/ui.js", "game/encounters.js", "game/enemy_bases.js", "game/outposts.js", "game/sectors.js", "game/reinforce_net.js",
    "game/regions.js", "game/sites.js", "game/site_battle.js", "game/site_log.js", "game/sector_map.js", "game/scan.js", "game/lineage.js", "game/politics.js", "game/victory.js", "game/tutorial.js",
    "game/faction_campaign.js",
    "game/drones.js", "game/ships.js", "game/contracts.js", "game/site_quests.js", "game/quests.js", "game/radio.js", "game/fleet.js", "game/npc_traders.js", "game/trade_routes.js", "game/trade_lanes.js", "game/hail.js", "game/galaxy_map.js", "game/objectives.js",
    "game/battle_mode.js", "game/battle_arena.js", "game/battle_match.js", "game/battle_sandbox.js", "game/battle_opponent.js", "game/battle_control.js", "game/battle_ui.js",
    "game/save.js",
    "game/title.js",
    "game/visual_novel.js",
    "game/player_portraits.js",
    "game/onboarding.js",
    "game/story_quests.js",
    "lore/site_lore.js",
    "game/merc_quests.js",
    "game/station_merc.js",
    "game/skills.js",
    "vendor/three.bundle.js", "game/char_rig.js", "game/bldg_rig.js", "game/landmark_rig.js", "game/ship_rig.js", "game/hall_view.js", "game/hall_light.js", "game/hall_rig.js", "game/hall_pieces.js", "game/hall_krag.js", "game/hall_vex.js", "game/hall_nox.js", "game/hall_folk.js", "game/room_rig.js", "game/farm_rig.js", "game/animal_rig.js", "game/land_pieces.js", "game/orchard_rig.js", "game/land_rig.js", "game/land_wilds.js", "game/land_areas.js", "game/land_build.js", "game/land_vault.js", "game/land_marks.js", "game/land_caves.js", "game/inside_pieces.js", "game/inside_rig.js", "game/town_rooms.js", "game/station_rig.js", "game/site_rig.js", "game/site_fight.js", "game/site_view.js", "game/showroom.js",   # models: global THREE, CharRig, BldgRig, LandmarkRig, ShipRig, HallLight, HallRig, RoomRig, FarmRig, AnimalRig, OrchardRig, LandRig, LandWilds, LandAreas, LandBuild, LandMarks, InsideRig, TownRooms, StationRig, SiteRig, SiteFight, SiteView, SHOWROOM (models in the dock menus), in this order, all before overworld
    "game/ambient.js",            # Ambient: small life of the outdoor maps
    "game/build_screen.js",       # BuildScreen: how the build screen of claimed land looks
    "game/overworld.js",          # walkable top-down surfaces of the worlds, and the rooms
    "game/station_walk.js",       # STATION_WALK: a station of several halls with doors between them (content/mira_station.js)
    "game/station_room.js",       # STATION_ROOM: the rooms behind the docks, one data entry per station
    "game/wrist.js",              # WRIST: ship, quests, hold, fleet and map from anywhere; it only looks
    "game/phase7.js",
    "game/tester.js",   # reads its own address before main.js starts the game; not in a store build
    "main.js",
]
TEST_ONLY = {"game/tester.js"}   # what --store leaves out


def page_parts():
    """src/page.html with src/page.css put in, split where the script goes."""
    with open(os.path.join(SRC, "page.html"), "r", encoding="utf-8") as f:
        page = f.read()
    with open(os.path.join(SRC, "page.css"), "r", encoding="utf-8") as f:
        css = f.read()
    for mark in ("/*@@CSS@@*/\n", "/*@@CODE@@*/\n"):
        if page.count(mark) != 1:
            sys.exit("src/page.html needs exactly one line " + mark.strip())
    return page.replace("/*@@CSS@@*/\n", css).split("/*@@CODE@@*/\n")


def read(path):
    with open(path, "r", encoding="utf-8") as f:
        return f.read().rstrip() + "\n"


def build(store=False):
    head, tail = page_parts()
    parts = [head]
    # ---- inlined Forge modules ----
    parts.append("/*=== HARNESS:MODULES ===*/\n/*=== HARNESS:MODULES:BEGIN ===*/\n")
    for m in MODULES:
        p = os.path.join(SRC, "modules", m + ".js")
        if not os.path.exists(p):
            sys.exit("missing module: " + p)
        parts.append("/* ---- forge/modules/%s.js ---- */\n" % m)
        parts.append(read(p))
    parts.append("/*=== HARNESS:MODULES:END ===*/\n")
    # ---- game code ----
    files = [gf for gf in GAME_FILES if not (store and gf in TEST_ONLY)]
    for gf in files:
        p = os.path.join(SRC, gf)
        if not os.path.exists(p):
            sys.exit("missing game file: " + p)
        parts.append(read(p))
    parts.append(tail)
    out = "".join(parts)
    with open(OUT, "w", encoding="utf-8") as f:
        f.write(out)
    kb = len(out.encode("utf-8")) / 1024.0
    print("built %s  (%d modules + %d game files, %.0f KB)" % (OUT, len(MODULES), len(files), kb))
    return out


def check():
    """Run the compiled game.html's selfTest headless in Node (proves the single
    file works exactly as shipped)."""
    runner = r"""
    const fs = require('fs');
    globalThis.__HARNESS_HEADLESS__ = true;
    const html = fs.readFileSync(process.argv[1], 'utf8');
    const m = html.match(/<script>([\s\S]*?)<\/script>/);
    if (!m) { console.error('no <script> found'); process.exit(1); }
    // eval the shipped script exactly as the browser would run it (headless)
    (0, eval)(m[1]);
    // Every self test, as global.method, in the order it runs (the tests share the game's state).
    const tests = [
      'ForgeItemSystem.selfTest', 'ForgeEquipment.selfTest', 'ForgeHUD.selfTest', 'ForgeWorld.selfTest',
      'ForgeStore.selfTest', 'ForgeCombat.selfTest', 'ForgeFaction.selfTest', 'ForgeNPC.selfTest',
      'GAME.selfTest',
      'GAME.skillsSelfTest', 'GAME.tradeRoutesSelfTest', 'GAME.dronePilotSelfTest', 'GAME.droneMendSelfTest',
      'GAME.sndPilotSelfTest', 'GAME.garrisonSelfTest', 'GAME.sectorsSelfTest', 'GAME.tradeLanesSelfTest', 'GAME.hailSelfTest',
      'GAME.lineageSelfTest', 'GAME.galaxyMapSelfTest', 'GAME.sitesSelfTest', 'GAME.siteLogSelfTest', 'GAME.sectorMapSelfTest', 'GAME.siteQuestsSelfTest', 'GAME.fogSelfTest',
      'GAME.scanSelfTest', 'GAME.questsSelfTest', 'GAME.loungeSelfTest', 'GAME.mercQuestsSelfTest',
      'GAME.stationMercSelfTest', 'GAME.storyCampaignSelfTest', 'GAME.objectivesSelfTest',
      'GAME.phase7SelfTest', 'GAME.vnSelfTest', 'GAME.onboardingSelfTest', 'GAME.radioSelfTest',
      'GAME.factionCampaignSelfTest',
      'OVERWORLD.selfTest', 'STATION_ROOM.selfTest',
      'WRIST.selfTest',
    ];
    let bad = 0;
    for (const name of tests) {
      const [g, method] = name.split('.');
      // faction/npc fire through ForgeCombat (85% hit): seed a hitting rng for a stable status readout
      if (g === 'ForgeFaction' || g === 'ForgeNPC') globalThis.ForgeCombat.initCombat({ rng: () => 0.1 });
      if (name === 'GAME.selfTest') globalThis.ForgeCombat.initCombat();   // the real rng again
      const obj = globalThis[g];
      const f = obj && typeof obj[method] === 'function' ? obj[method]() : [name + ' missing'];
      // GAME.selfTest answers true; every other test answers with its list of failures
      const ok = name === 'GAME.selfTest' ? f === true : Array.isArray(f) && f.length === 0;
      console.log((ok ? 'GREEN  ' : 'FAIL   ') + name + (ok ? '' : ' ' + JSON.stringify(f)));
      if (!ok) bad++;
    }
    console.log(bad ? ('SELFTEST FAILED (' + bad + ')') : 'ALL GREEN');
    process.exit(bad ? 1 : 0);
    """
    if subprocess.run(["node", os.path.join(ROOT, "tests", "check_saves.js"), OUT], cwd=ROOT, timeout=120).returncode:
        print("SELFTEST FAILED (old saves)")
        return 1

    r = subprocess.run(["node", "-e", runner, OUT], cwd=ROOT)
    return r.returncode


if __name__ == "__main__":
    build(store="--store" in sys.argv)
    if "--check" in sys.argv:
        sys.exit(check())
