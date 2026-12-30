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
    "core/config.js", "content/catalog.js", "content/planet_data.js", "game/sprites.js", "core/camera.js", "core/input.js", "core/physics.js",
    "world/stars.js", "world/planets.js", "world/ores.js", "world/fields.js", "world/regions.js", "world/junk.js", "world/obstacles.js", "world/rendering.js", "world/fog.js",
    "game/drone_pilot.js", "game/drone_mend.js", "game/audio.js", "game/player.js", "game/economy.js", "game/item_icons.js", "game/ui.js", "game/encounters.js", "game/enemy_bases.js", "game/outposts.js", "game/reinforce_net.js",
    "game/regions.js", "game/sites.js", "game/scan.js", "game/lineage.js", "game/politics.js", "game/victory.js", "game/tutorial.js",
    "game/faction_campaign.js",
    "game/drones.js", "game/ships.js", "game/contracts.js", "game/quests.js", "game/radio.js", "game/fleet.js", "game/npc_traders.js", "game/trade_routes.js", "game/trade_lanes.js", "game/hail.js", "game/galaxy_map.js", "game/objectives.js",
    "game/battle_mode.js", "game/battle_arena.js", "game/battle_match.js", "game/battle_sandbox.js", "game/battle_opponent.js", "game/battle_control.js", "game/battle_net.js", "game/battle_ui.js",
    "game/save.js",
    "game/title.js",
    "game/visual_novel.js",
    "game/player_portraits.js",
    "game/onboarding.js",
    "game/story_quests.js",
    "lore/universe_history.js",
    "lore/named_ships.js",
    "lore/factions.js",
    "lore/site_lore.js",
    "game/merc_quests.js",
    "game/station_merc.js",
    "game/skills.js",
    "game/authored_map.js",        # hand-placed regions stamped over the generator
    "game/clay_world_engine.js",   # locked procedural clay diorama engine (before planet_surface)
    "game/planet_surface.js",
    "vendor/three.bundle.js", "game/char_rig.js", "game/bldg_rig.js", "game/landmark_rig.js", "game/room_rig.js", "game/farm_rig.js", "game/animal_rig.js", "game/ship_rig.js", "game/station_rig.js", "game/showroom.js",   # models: global THREE, CharRig, BldgRig, LandmarkRig, RoomRig, FarmRig, AnimalRig, ShipRig, StationRig, SHOWROOM (models in the dock menus), in this order, all before overworld
    "game/ambient.js",            # Ambient: small life of the outdoor maps
    "game/overworld.js",          # walkable top-down surface (Mira) — splices in front of PLANET
    "game/station_room.js",       # STATION_ROOM: the rooms behind the docks, one data entry per station
    "game/phase7.js",
    "main.js",
]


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


def build():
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
    for gf in GAME_FILES:
        p = os.path.join(SRC, gf)
        if not os.path.exists(p):
            sys.exit("missing game file: " + p)
        parts.append(read(p))
    parts.append(tail)
    out = "".join(parts)
    with open(OUT, "w", encoding="utf-8") as f:
        f.write(out)
    kb = len(out.encode("utf-8")) / 1024.0
    print("built %s  (%d modules + %d game files, %.0f KB)" % (OUT, len(MODULES), len(GAME_FILES), kb))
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
    const forge = ['ForgeItemSystem','ForgeEquipment','ForgeHUD',
                   'ForgeWorld','ForgeStore','ForgeCombat','ForgeFaction','ForgeNPC'];
    let bad = 0;
    for (const g of forge) {
      if (!globalThis[g]) { console.log('MISSING  ' + g); bad++; continue; }
      // faction/npc fire through ForgeCombat (85% hit) — seed a hitting rng for a stable status readout
      if (g === 'ForgeFaction' || g === 'ForgeNPC') globalThis.ForgeCombat.initCombat({ rng: () => 0.1 });
      const f = globalThis[g].selfTest();
      const ok = Array.isArray(f) && f.length === 0;
      console.log((ok ? 'GREEN ' : 'FAIL  ') + g + (ok ? '' : ' ' + JSON.stringify(f)));
      if (!ok) bad++;
    }
    globalThis.ForgeCombat.initCombat();
    const ok = globalThis.GAME.selfTest();
    console.log(ok === true ? 'GREEN  GAME.selfTest' : 'FAIL   GAME.selfTest');
    if (ok !== true) bad++;
    const skf = globalThis.GAME.skillsSelfTest ? globalThis.GAME.skillsSelfTest() : ['skillsSelfTest missing'];
    const skok = Array.isArray(skf) && skf.length === 0;
    console.log((skok ? 'GREEN  ' : 'FAIL   ') + 'GAME.skillsSelfTest' + (skok ? '' : ' ' + JSON.stringify(skf)));
    if (!skok) bad++;
    const trf = globalThis.GAME.tradeRoutesSelfTest ? globalThis.GAME.tradeRoutesSelfTest() : ['tradeRoutesSelfTest missing'];
    const trok = Array.isArray(trf) && trf.length === 0;
    console.log((trok ? 'GREEN  ' : 'FAIL   ') + 'GAME.tradeRoutesSelfTest' + (trok ? '' : ' ' + JSON.stringify(trf)));
    if (!trok) bad++;
    const dpf = globalThis.GAME.dronePilotSelfTest ? globalThis.GAME.dronePilotSelfTest() : ['dronePilotSelfTest missing'];
    const dpok = Array.isArray(dpf) && dpf.length === 0;
    console.log((dpok ? 'GREEN  ' : 'FAIL   ') + 'GAME.dronePilotSelfTest' + (dpok ? '' : ' ' + JSON.stringify(dpf)));
    if (!dpok) bad++;
    const dmf = globalThis.GAME.droneMendSelfTest ? globalThis.GAME.droneMendSelfTest() : ['droneMendSelfTest missing'];
    const dmok = Array.isArray(dmf) && dmf.length === 0;
    console.log((dmok ? 'GREEN  ' : 'FAIL   ') + 'GAME.droneMendSelfTest' + (dmok ? '' : ' ' + JSON.stringify(dmf)));
    if (!dmok) bad++;
    const sdf = globalThis.GAME.sndPilotSelfTest ? globalThis.GAME.sndPilotSelfTest() : ['sndPilotSelfTest missing'];
    const sdok = Array.isArray(sdf) && sdf.length === 0;
    console.log((sdok ? 'GREEN  ' : 'FAIL   ') + 'GAME.sndPilotSelfTest' + (sdok ? '' : ' ' + JSON.stringify(sdf)));
    if (!sdok) bad++;
    const gaf = globalThis.GAME.garrisonSelfTest ? globalThis.GAME.garrisonSelfTest() : ['garrisonSelfTest missing'];
    const gaok = Array.isArray(gaf) && gaf.length === 0;
    console.log((gaok ? 'GREEN  ' : 'FAIL   ') + 'GAME.garrisonSelfTest' + (gaok ? '' : ' ' + JSON.stringify(gaf)));
    if (!gaok) bad++;
    const tlf = globalThis.GAME.tradeLanesSelfTest ? globalThis.GAME.tradeLanesSelfTest() : ['tradeLanesSelfTest missing'];
    const tlok = Array.isArray(tlf) && tlf.length === 0;
    console.log((tlok ? 'GREEN  ' : 'FAIL   ') + 'GAME.tradeLanesSelfTest' + (tlok ? '' : ' ' + JSON.stringify(tlf)));
    if (!tlok) bad++;
    const hf = globalThis.GAME.hailSelfTest ? globalThis.GAME.hailSelfTest() : ['hailSelfTest missing'];
    const hok = Array.isArray(hf) && hf.length === 0;
    console.log((hok ? 'GREEN  ' : 'FAIL   ') + 'GAME.hailSelfTest' + (hok ? '' : ' ' + JSON.stringify(hf)));
    if (!hok) bad++;
    const lnf = globalThis.GAME.lineageSelfTest ? globalThis.GAME.lineageSelfTest() : ['lineageSelfTest missing'];
    const lnok = Array.isArray(lnf) && lnf.length === 0;
    console.log((lnok ? 'GREEN  ' : 'FAIL   ') + 'GAME.lineageSelfTest' + (lnok ? '' : ' ' + JSON.stringify(lnf)));
    if (!lnok) bad++;
    const gmf = globalThis.GAME.galaxyMapSelfTest ? globalThis.GAME.galaxyMapSelfTest() : ['galaxyMapSelfTest missing'];
    const gmok = Array.isArray(gmf) && gmf.length === 0;
    console.log((gmok ? 'GREEN  ' : 'FAIL   ') + 'GAME.galaxyMapSelfTest' + (gmok ? '' : ' ' + JSON.stringify(gmf)));
    if (!gmok) bad++;
    const stf = globalThis.GAME.sitesSelfTest ? globalThis.GAME.sitesSelfTest() : ['sitesSelfTest missing'];
    const stok = Array.isArray(stf) && stf.length === 0;
    console.log((stok ? 'GREEN  ' : 'FAIL   ') + 'GAME.sitesSelfTest' + (stok ? '' : ' ' + JSON.stringify(stf)));
    if (!stok) bad++;
    const fgf = globalThis.GAME.fogSelfTest ? globalThis.GAME.fogSelfTest() : ['fogSelfTest missing'];
    const fgok = Array.isArray(fgf) && fgf.length === 0;
    console.log((fgok ? 'GREEN  ' : 'FAIL   ') + 'GAME.fogSelfTest' + (fgok ? '' : ' ' + JSON.stringify(fgf)));
    if (!fgok) bad++;
    const rsf = globalThis.GAME.scanSelfTest ? globalThis.GAME.scanSelfTest() : ['scanSelfTest missing'];
    const rsok = Array.isArray(rsf) && rsf.length === 0;
    console.log((rsok ? 'GREEN  ' : 'FAIL   ') + 'GAME.scanSelfTest' + (rsok ? '' : ' ' + JSON.stringify(rsf)));
    if (!rsok) bad++;
    const qsf = globalThis.GAME.questsSelfTest ? globalThis.GAME.questsSelfTest() : ['questsSelfTest missing'];
    const qsok = Array.isArray(qsf) && qsf.length === 0;
    console.log((qsok ? 'GREEN  ' : 'FAIL   ') + 'GAME.questsSelfTest' + (qsok ? '' : ' ' + JSON.stringify(qsf)));
    if (!qsok) bad++;
    const lof = globalThis.GAME.loungeSelfTest ? globalThis.GAME.loungeSelfTest() : ['loungeSelfTest missing'];
    const look = Array.isArray(lof) && lof.length === 0;
    console.log((look ? 'GREEN  ' : 'FAIL   ') + 'GAME.loungeSelfTest' + (look ? '' : ' ' + JSON.stringify(lof)));
    if (!look) bad++;
    const mq = globalThis.GAME.mercQuestsSelfTest ? globalThis.GAME.mercQuestsSelfTest() : ['mercQuestsSelfTest missing'];
    const mqok = Array.isArray(mq) && mq.length === 0;
    console.log((mqok ? 'GREEN  ' : 'FAIL   ') + 'GAME.mercQuestsSelfTest' + (mqok ? '' : ' ' + JSON.stringify(mq)));
    if (!mqok) bad++;
    const sm = globalThis.GAME.stationMercSelfTest ? globalThis.GAME.stationMercSelfTest() : ['stationMercSelfTest missing'];
    const smok = Array.isArray(sm) && sm.length === 0;
    console.log((smok ? 'GREEN  ' : 'FAIL   ') + 'GAME.stationMercSelfTest' + (smok ? '' : ' ' + JSON.stringify(sm)));
    if (!smok) bad++;
    const sc = globalThis.GAME.storyCampaignSelfTest ? globalThis.GAME.storyCampaignSelfTest() : ['storyCampaignSelfTest missing'];
    const scok = Array.isArray(sc) && sc.length === 0;
    console.log((scok ? 'GREEN  ' : 'FAIL   ') + 'GAME.storyCampaignSelfTest' + (scok ? '' : ' ' + JSON.stringify(sc)));
    if (!scok) bad++;
    const obf = globalThis.GAME.objectivesSelfTest ? globalThis.GAME.objectivesSelfTest() : ['objectivesSelfTest missing'];
    const obok = Array.isArray(obf) && obf.length === 0;
    console.log((obok ? 'GREEN  ' : 'FAIL   ') + 'GAME.objectivesSelfTest' + (obok ? '' : ' ' + JSON.stringify(obf)));
    if (!obok) bad++;
    const p7f = globalThis.GAME.phase7SelfTest ? globalThis.GAME.phase7SelfTest() : ['phase7SelfTest missing'];
    const p7ok = Array.isArray(p7f) && p7f.length === 0;
    console.log((p7ok ? 'GREEN  ' : 'FAIL   ') + 'GAME.phase7SelfTest' + (p7ok ? '' : ' ' + JSON.stringify(p7f)));
    if (!p7ok) bad++;
    const vnf = globalThis.GAME.vnSelfTest ? globalThis.GAME.vnSelfTest() : ['vnSelfTest missing'];
    const vnok = Array.isArray(vnf) && vnf.length === 0;
    console.log((vnok ? 'GREEN  ' : 'FAIL   ') + 'GAME.vnSelfTest' + (vnok ? '' : ' ' + JSON.stringify(vnf)));
    if (!vnok) bad++;
    const onbf = globalThis.GAME.onboardingSelfTest ? globalThis.GAME.onboardingSelfTest() : ['onboardingSelfTest missing'];
    const onbok = Array.isArray(onbf) && onbf.length === 0;
    console.log((onbok ? 'GREEN  ' : 'FAIL   ') + 'GAME.onboardingSelfTest' + (onbok ? '' : ' ' + JSON.stringify(onbf)));
    if (!onbok) bad++;
    const rdf = globalThis.GAME.radioSelfTest ? globalThis.GAME.radioSelfTest() : ['radioSelfTest missing'];
    const rdok = Array.isArray(rdf) && rdf.length === 0;
    console.log((rdok ? 'GREEN  ' : 'FAIL   ') + 'GAME.radioSelfTest' + (rdok ? '' : ' ' + JSON.stringify(rdf)));
    if (!rdok) bad++;
    const fcf = globalThis.GAME.factionCampaignSelfTest ? globalThis.GAME.factionCampaignSelfTest() : ['factionCampaignSelfTest missing'];
    const fcok = Array.isArray(fcf) && fcf.length === 0;
    console.log((fcok ? 'GREEN  ' : 'FAIL   ') + 'GAME.factionCampaignSelfTest' + (fcok ? '' : ' ' + JSON.stringify(fcf)));
    if (!fcok) bad++;
    const plf = (globalThis.PLANET && globalThis.PLANET.selfTest) ? globalThis.PLANET.selfTest() : ['PLANET.selfTest missing'];
    const plok = Array.isArray(plf) && plf.length === 0;
    console.log((plok ? 'GREEN  ' : 'FAIL   ') + 'PLANET.selfTest' + (plok ? '' : ' ' + JSON.stringify(plf)));
    if (!plok) bad++;
    const owf = (globalThis.OVERWORLD && globalThis.OVERWORLD.selfTest) ? globalThis.OVERWORLD.selfTest() : ['OVERWORLD.selfTest missing'];
    const owok = Array.isArray(owf) && owf.length === 0;
    console.log((owok ? 'GREEN  ' : 'FAIL   ') + 'OVERWORLD.selfTest' + (owok ? '' : ' ' + JSON.stringify(owf)));
    if (!owok) bad++;
    const srf = globalThis.STATION_ROOM ? globalThis.STATION_ROOM.selfTest() : ['STATION_ROOM missing'];
    console.log((srf.length ? 'FAIL   ' : 'GREEN  ') + 'STATION_ROOM.selfTest' + (srf.length ? ' ' + JSON.stringify(srf) : ''));
    if (srf.length) bad++;
    console.log(bad ? ('SELFTEST FAILED (' + bad + ')') : 'ALL GREEN');
    process.exit(bad ? 1 : 0);
    """
    if subprocess.run(["node", os.path.join(ROOT, "tests", "check_saves.js"), OUT], cwd=ROOT, timeout=120).returncode:
        print("SELFTEST FAILED (old saves)")
        return 1

    r = subprocess.run(["node", "-e", runner, OUT], cwd=ROOT)
    return r.returncode


if __name__ == "__main__":
    build()
    if "--check" in sys.argv:
        sys.exit(check())
