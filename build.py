#!/usr/bin/env python3
"""
Space Hauler v4 build.

Concatenates src/modules/*.js (the eight Forge modules, in dependency order) then
src/**/*.js (the game, in load order), and wraps the result in a single
self-contained game.html with the HARNESS comment markers preserved.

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

HEAD = """<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<!-- viewport-fit=cover is REQUIRED for env(safe-area-inset-*) to report real
     values on notched iPhones. Without it the webview still draws edge-to-edge
     (Capacitor contentInset:never) but every env() reads 0 — the worst pairing:
     content under the Dynamic Island with nothing able to measure the inset. -->
<meta name="viewport" content="width=device-width, initial-scale=1, user-scalable=no, viewport-fit=cover">
<title>Space Hauler v4</title>
<link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><text y='.9em' font-size='90'>&#128640;</text></svg>">
<!--
=== HARNESS:HEADER ==========================================================
GAME:      space_hauler — SPACE HAULER v4 (2.5D burst-impulse mining / combat)
BUILT BY:  build.py  (src/modules/*.js + src/**/*.js → single game.html)
INTEGRATES the eight Forge modules (inlined below under HARNESS:MODULES):
  ForgeItemSystem  procedural item rolls / junk-drop mapping
  ForgeEquipment   flat 6-slot fit rack (any item any slot), derived stats, skill ticks
  ForgeHUD         shield/armor/hull bars, fuel, cargo, minimap, left-column skills, warp
  ForgeWorld       12k field: seeded stations, discovery, nebulae, warp gates
  ForgeStore       per-station storefront: buy/sell, set-home, warp-gate buy
  ForgeCombat      lock-on, weapon auto-fire, 3-layer typed damage, projectiles
  ForgeFaction     Vex/Krag/Nox alien groups + approach/kite/retreat AI
  ForgeNPC         station miners, reputation, docking fees, outlaw turrets
CONTROLS:  drag/hold empty space — aim + thrust (CONSTANT accel · BURST charge/release)
           tap a rock/scrap in beam range — tractor-tow it · tap an alien in scan
           range — lock on · tap a left-column skill button to toggle it · SPACE tractor ·
           E dock · F fuel · Q engine mode · B base · L launch · 1-6 skills · R restart
HEALTH:    3 layers — SHIELD (regen 5/s) → ARMOR (repair only) → HULL (0 = respawn home).
PHASE 3:   drone trade — refine ore→bars at dock, launch tiered trade convoys
           (Drone Bay tab); drones travel station-to-station as cyan minimap dots.
PHASE 4:   mercenary contracts — station boards (Contracts tab) offer strike/
           pirate-clear/salvage/escort/bounty/defense jobs; one active at a time,
           tracked in a HUD box top-right, turned in at the issuing station.
PHASE 5:   player fleet — own up to 5 drones with roles: 3 ESCORTS fly
           formation / spread targets / repair-retreat, the rest idle in the
           hangar or fly trade runs (FLEET tab assigns roles; teal trails).
PHASE 6:   galaxy map (M / MAP button — stations, warp routes, drones, traders,
           encounters, contract marker) + NPC traders looping station routes;
           pirates raid them ("save the convoy" bonus) and so can you (rep hit).
PHASE 7:   multi-ship — CONFIG.hulls registry (Vulture starter / Atlas / Aegis,
           bought for credits at the SHIPS market tab, progression-gated by
           outpost captures OR max danger reached; buying transfers the fitted
           modules and flies the new hull out at full health); per-ship loadouts
           persist on s.ships[i].slots, the ForgeEquipment singleton is always
           the ACTIVE ship's rack (switchActiveShip snapshots + reloads it).
FLIGHT is on the canvas; docked UI is seven DOM overlay tabs — LOADOUT (#loadoutPanel:
ship-portrait carousel over ships + drones, 6 flat slots, tap-for-delta previews via
the stateless applyItemsToStats), STORE, WARP, SHIPS (hull market), HANGAR (refine
ore + build drones), FLEET (drone role command), JOBS. All game logic is
renderer-free and runs headless — selfTest plays the whole loop in Node.
=============================================================================
-->
<style>
  html,body{margin:0;height:100%;background:#05070d;overflow:hidden;
    user-select:none;-webkit-user-select:none;-moz-user-select:none;-ms-user-select:none;
    -webkit-touch-callout:none;-webkit-tap-highlight-color:transparent}
  #stage{width:100vw;height:100vh;display:flex;align-items:center;justify-content:center;
    user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}
  /* canvas fills the viewport; block iOS long-press copy / text selection while thrusting */
  canvas#game{background:#05070d;display:block;touch-action:none;
    user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;
    -webkit-user-drag:none;outline:none}

  /* ---- iPhone safe area ----------------------------------------------------
     env() is CSS-only, so this hidden probe is how main.js fit() reads the notch
     / home-indicator insets in JS (getComputedStyle → padding). The canvas keeps
     a full-bleed backing buffer but its logical draw rect is inset to these, so
     every canvas-drawn element — HUD, galaxy map, planet UI — lands in the safe
     area from one place instead of ~20 duplicated y-anchors. Page background
     matches the game's own fill (#05070d), so the inset reads as bezel. */
  /* Measured GEOMETRICALLY (getBoundingClientRect), not by parsing computed
     padding — WKWebView reported padding:env(...) as 0px on a zero-size probe
     even while the same env() correctly offset #vnSkip. Sizing a real box and
     measuring it is unambiguous. */
  #safeT{position:fixed;top:0;left:0;width:1px;height:env(safe-area-inset-top,0px);
    visibility:hidden;pointer-events:none}
  #safeB{position:fixed;bottom:0;left:0;width:1px;height:env(safe-area-inset-bottom,0px);
    visibility:hidden;pointer-events:none}
  #safeL{position:fixed;top:0;left:0;height:1px;width:env(safe-area-inset-left,0px);
    visibility:hidden;pointer-events:none}
  #safeR{position:fixed;top:0;right:0;height:1px;width:env(safe-area-inset-right,0px);
    visibility:hidden;pointer-events:none}
  /* DOM overlays stay full-bleed (their art should reach the bezel) but their
     CONTENT is padded clear of the notch and the home indicator. */
  #loadoutPanel,#dronePanel,#contractsPanel,#fleetPanel,#storePanel,#warpPanel,
  #shipsPanel,#skillsPanel,#titlePanel,#fortifyPanel,#battlePanel{
    padding-top:env(safe-area-inset-top,0px);
    padding-bottom:env(safe-area-inset-bottom,0px);
    box-sizing:border-box}

  /* ---- STATION BAY · loadout tab (DOM overlay; shown only while docked on LOADOUT) ---- */
  #loadoutPanel{position:fixed;inset:0;display:none;flex-direction:column;z-index:20;touch-action:none;
    background:radial-gradient(120% 90% at 50% 0%,#122036 0%,#0a1120 55%,#070a12 100%);
    color:#e8edf4;font-family:ui-monospace,Menlo,Consolas,monospace;
    user-select:none;-webkit-user-select:none}
  #loadoutPanel.show{display:flex}
  #loHead{display:flex;align-items:center;gap:10px;padding:12px 16px;border-bottom:1px solid #223047;
    background:rgba(8,12,22,.6);flex-wrap:wrap}
  #loHead h1{font-size:14px;letter-spacing:2px;margin:0;color:#8fd0ff;text-transform:uppercase}
  .ghSp{flex:1}
  .ghPill{padding:5px 10px;border-radius:8px;background:#16202f;border:1px solid #2a3a52;font-size:12px}
  .ghPill b{color:#ffd27a}
  .ghTab,.ghBtn{padding:8px 13px;border-radius:9px;border:1px solid #2a3a52;background:#16202f;color:#e8edf4;
    font-family:inherit;font-size:12px;font-weight:700;cursor:pointer;letter-spacing:.5px}
  .ghTab:hover,.ghBtn:hover{background:#1e2b3e}
  .ghTab.on{background:#1c5a54;border-color:#2c8b82;color:#dffdf8}
  .toRoom{display:none} .hasRoom .toRoom{display:inline-block;order:-1}   /* only docked where there is a room: station_room.js */
  .ghBtn.go{background:#1c5a54;border-color:#2c8b82;color:#dffdf8}
  #loBody{flex:1;display:flex;flex-direction:column;gap:12px;padding:12px 16px;overflow:auto;min-height:0;touch-action:pan-y}
  #loBody .ghCol{flex:none}
  .ghCol{background:rgba(13,20,32,.66);border:1px solid #223047;border-radius:12px;padding:12px;
    display:flex;flex-direction:column;min-height:0}
  .ghCol h2{margin:0 0 8px;font-size:11px;letter-spacing:1.2px;color:#7f8ea6;text-transform:uppercase}
  /* ship carousel: arrows · 3 slots · portrait · 3 slots · arrows */
  #loShipRow{display:flex;align-items:center;justify-content:center;gap:8px}
  .loArrow{padding:16px 8px;font-size:13px;flex:none}
  /* slots now live in a 3-col grid below the portrait, not flanking it */
  #loSlotsGrid{display:flex;flex-direction:column;gap:8px;margin-top:10px}
  #loSlotsGrid .ghSlot{aspect-ratio:auto}
  .loSlotBandLbl{font:700 9px/1 monospace;color:#7a8aa0;letter-spacing:.08em;margin-bottom:4px}
  .loSlotRow{display:grid;grid-template-columns:repeat(4,minmax(56px,1fr));gap:6px}
  #loPortrait{flex:none;display:flex;flex-direction:column;align-items:center;gap:5px;padding:2px 4px;min-width:140px;max-width:160px}
  #loShipCanvas{width:132px;height:132px}
  #loShipName{font-size:14px;font-weight:700;letter-spacing:1px;color:#8fd0ff;text-align:center;overflow-wrap:break-word;word-break:break-word}
  #loShipSub{font-size:10px;color:#7f8ea6;text-align:center;overflow-wrap:break-word;word-break:break-word}
  #loPageLbl{color:#57d1c9;letter-spacing:.5px}
  /* Drone wing hardpoints for the active hull (escortSlots). Empty = grey;
     filled escort = teal; tank = warm; .on = the drone page you're editing. */
  #loWingDots{display:flex;align-items:center;justify-content:center;gap:6px;flex-wrap:wrap;
    min-height:18px;margin:2px 0 0}
  #loWingDots .loWingLbl{font-size:9px;letter-spacing:.8px;color:#7f8ea6;margin-right:2px}
  #loWingDots .loWingDot{width:11px;height:11px;border-radius:50%;padding:0;border:2px solid #3a4558;
    background:#1a2230;box-shadow:none;cursor:default;flex:none;transition:transform .12s,box-shadow .12s,border-color .12s}
  #loWingDots .loWingDot.filled{border-color:#00e5cc;background:#00e5cc;box-shadow:0 0 6px rgba(0,229,204,.45);cursor:pointer}
  #loWingDots .loWingDot.tank{border-color:#ffb45e;background:#ffb45e;box-shadow:0 0 6px rgba(255,180,94,.45);cursor:pointer}
  #loWingDots .loWingDot.repair{border-color:#7bd88f;background:#7bd88f;box-shadow:0 0 6px rgba(123,216,143,.45);cursor:pointer}
  #loWingDots .loWingDot.on{transform:scale(1.35);border-color:#fff;box-shadow:0 0 0 2px rgba(255,255,255,.55),0 0 10px rgba(143,208,255,.7)}
  #loWingDots .loWingDot:disabled{opacity:1}
  #loActiveBtn{font-size:10px;padding:6px 14px}
  #loActiveBtn.on{background:#1c4a30;border-color:#3a8a50;color:#7bd88f;cursor:default}
  #loStats{display:flex;flex-direction:column;gap:6px}
  #loInvWrap{flex:1;min-height:140px}
  #loInv{flex:1;overflow:auto;display:grid;grid-template-columns:repeat(auto-fill,minmax(64px,1fr));gap:6px;padding-right:4px;
    align-content:start}
  .ghTile{border:1px solid #223047;border-radius:10px;background:#0e1626;cursor:pointer;
    display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;
    padding:6px 4px;touch-action:none;position:relative}
  .ghTile:hover{background:#132033}
  .ghTile .ghBadge{width:30px;height:30px;font-size:12px;border-radius:8px}
  .ghTileName{font-size:8px;line-height:1.15;text-align:center;color:#c7d2e0;max-height:20px;overflow:hidden;
    word-break:break-all}
  .ghRow{display:flex;align-items:center;gap:9px;padding:8px 10px;border:1px solid #223047;border-radius:9px;
    background:#0e1626;cursor:pointer;touch-action:none}
  .ghRow:hover{background:#132033}
  .ghRow.sel{border-color:#57d1c9;background:#123028;box-shadow:inset 0 0 14px rgba(87,209,201,.25)}
  .ghDot{width:10px;height:10px;border-radius:50%;flex:none}
  .ghName{flex:1;font-size:12px;line-height:1.2;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .ghRar{font-size:10px;font-weight:700;letter-spacing:.4px}
  .ghVal{font-size:11px;font-weight:700;color:#ffd27a;flex:none}
  .ghBadge{width:22px;height:22px;flex:none;border-radius:6px;display:flex;align-items:center;justify-content:center;
    font-size:10px;font-weight:700;color:#fff;text-shadow:0 1px 1px rgba(0,0,0,.5)}

  /* ---- item modal ---- */
  #ghModal{position:fixed;inset:0;z-index:30;display:none;align-items:center;justify-content:center;
    background:rgba(4,8,16,.75)}
  #ghModal.show{display:flex}
  .ghMBox{background:#0e1626;border:1px solid #2a3a52;border-radius:14px;padding:16px 20px;
    width:320px;max-width:90vw;max-height:85vh;overflow:auto;display:flex;flex-direction:column;gap:10px;color:#e8edf4}
  .ghMName{font-size:16px;font-weight:700;letter-spacing:.6px}
  .ghMRar{font-size:11px;font-weight:700;letter-spacing:.5px}
  .ghMVal{font-size:12px;color:#ffd27a;font-weight:700}
  .ghMSep{border:none;border-top:1px solid #223047;margin:2px 0}
  .ghMStatRow{display:flex;justify-content:space-between;font-size:11px;padding:2px 0}
  .ghMStatLbl{color:#8a9bb0}
  .ghMStatVal{font-weight:700;color:#e8edf4}
  .ghMActions{display:flex;gap:8px;margin-top:4px}
  .ghMActions button{flex:1;padding:10px;border-radius:9px;border:1px solid #2a3a52;background:#16202f;
    color:#e8edf4;font-family:inherit;font-size:12px;font-weight:700;cursor:pointer;letter-spacing:.5px}
  .ghMActions .eq{background:#1c5a54;border-color:#2c8b82;color:#dffdf8}
  .ghMActions .sl{background:#4a2030;border-color:#8b2c42;color:#ffdce4}
  .ghMQty{display:flex;flex-direction:column;gap:8px;padding:8px 0 2px}
  .ghMQtyRow{display:flex;justify-content:space-between;align-items:baseline;font-size:12px}
  .ghMQtyN{font-size:15px;font-weight:700;color:#dffdf8}
  .ghMQtyTotal{font-weight:700;color:#ffd27a}
  .ghMQtyStepper{display:flex;align-items:center;gap:10px}
  .ghMQtyStepper button{width:34px;height:34px;flex:none;border-radius:9px;border:1px solid #2a3a52;
    background:#16202f;color:#e8edf4;font-size:18px;font-weight:700;cursor:pointer;line-height:1}
  .ghMQtySlider{flex:1;-webkit-appearance:none;appearance:none;height:6px;border-radius:4px;
    background:#223047;outline:none;cursor:pointer}
  .ghMQtySlider::-webkit-slider-thumb{-webkit-appearance:none;appearance:none;width:20px;height:20px;
    border-radius:50%;background:#2c8b82;border:2px solid #dffdf8;cursor:pointer}
  .ghMQtySlider::-moz-range-thumb{width:20px;height:20px;border-radius:50%;background:#2c8b82;
    border:2px solid #dffdf8;cursor:pointer}
  .ghSlot{aspect-ratio:1;border:2px dashed #33465f;border-radius:12px;background:#0e1626;cursor:pointer;
    display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;padding:6px;
    position:relative;overflow:hidden;touch-action:none}
  .ghSlot.filled{border-style:solid;border-color:#2c4a6a}
  .ghSlot.hot{border-color:#57d1c9;background:#123028;box-shadow:inset 0 0 18px rgba(87,209,201,.3)}
  .ghSlot .ghBadge{width:30px;height:30px;font-size:12px;border-radius:8px}
  .ghSlotName{font-size:9px;line-height:1.15;text-align:center;color:#c7d2e0;max-height:24px;overflow:hidden}
  .ghEmpty{color:#3a4a60;font-size:10px;letter-spacing:1px}
  .ghNote{color:#5a6a82;font-size:12px;padding:10px 2px}

  /* ---- STATION BAY · drone bay tab (DOM overlay; shown only while docked on DRONES) ---- */
  #dronePanel{position:fixed;inset:0;display:none;flex-direction:column;z-index:20;touch-action:none;
    background:radial-gradient(120% 90% at 50% 0%,#122036 0%,#0a1120 55%,#070a12 100%);
    color:#e8edf4;font-family:ui-monospace,Menlo,Consolas,monospace;
    user-select:none;-webkit-user-select:none}
  #dronePanel.show{display:flex}
  #drHead{display:flex;align-items:center;gap:10px;padding:12px 16px;border-bottom:1px solid #223047;
    background:rgba(8,12,22,.6);flex-wrap:wrap}
  #drHead h1{font-size:14px;letter-spacing:2px;margin:0;color:#8fd0ff;text-transform:uppercase}
  #drBody{flex:1;display:flex;flex-direction:column;gap:12px;padding:12px 16px;overflow:auto;min-height:0;touch-action:pan-y}
  #drBody .ghCol{flex:none}
  #drBody #drActiveWrap{flex:1;min-height:120px}
  .drRow{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
  .drPill{display:flex;align-items:center;gap:6px;padding:5px 9px;border-radius:8px;background:#16202f;
    border:1px solid #2a3a52;font-size:11px}
  .drDot{width:9px;height:9px;border-radius:50%;flex:none}
  .drSq{width:9px;height:9px;border-radius:2px;flex:none}
  #drTiers{display:flex;gap:10px;flex-wrap:wrap}
  .drCard{flex:1;min-width:160px;border:1px solid #223047;border-radius:12px;background:#0e1626;
    padding:10px 12px;cursor:pointer;display:flex;flex-direction:column;gap:4px}
  .drCard:hover{background:#132033}
  .drCard.sel{border-color:#57d1c9;background:#123028;box-shadow:inset 0 0 14px rgba(87,209,201,.25)}
  .drCard.cant{opacity:.55}
  .drCardName{font-size:12px;font-weight:700;letter-spacing:.6px;color:#8fd0ff}
  .drCardLine{font-size:10.5px;color:#c7d2e0}
  .drCardLine.gold{color:#ffd27a;font-weight:700}
  .drCardLine.dim{color:#7f8ea6}
  .drLbl{font-size:10px;letter-spacing:1px;color:#7f8ea6;text-transform:uppercase}
  .drNum{width:30px;height:30px;border-radius:8px;border:1px solid #2a3a52;background:#16202f;color:#e8edf4;
    font-family:inherit;font-size:12px;font-weight:700;cursor:pointer;margin-right:4px}
  .drNum.on{background:#1c5a54;border-color:#2c8b82;color:#dffdf8}
  .drEsc{display:flex;align-items:center;gap:6px;font-size:11px;color:#c7d2e0;cursor:pointer}
  #drList{display:flex;flex-direction:column;gap:6px;overflow:auto;min-height:0}
  .drDrone{display:flex;align-items:center;gap:9px;padding:7px 10px;border:1px solid #223047;border-radius:9px;
    background:#0e1626;font-size:11px}
  .drTag{flex:none;padding:2px 7px;border-radius:6px;font-size:9px;font-weight:700;letter-spacing:.5px;border:1px solid transparent}
  .drTag.t0{background:#12314d;color:#bfe0ff;border-color:#5aa9e6}   /* Basic — steel blue */
  .drTag.t1{background:#0d3d3a;color:#c8fff7;border-color:#00e5cc}   /* Reinforced — teal */
  .drTag.t2{background:#2f1d52;color:#ecdcff;border-color:#b06cff}   /* Armored — purple */
  .drRoute{flex:1;min-width:80px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .drBarOut{flex:none;width:110px;height:7px;border-radius:4px;background:#1c2430;overflow:hidden}
  .drDrone .drBarOut{flex-shrink:1;min-width:40px}   /* the bar gives way, so a row fits a phone */
  .drBarFill{height:100%;background:#57e6ff;border-radius:4px}
  .drBarFill.dead{background:#ff5060}
  .drDots{flex:none;display:flex;gap:2px;align-items:center}
  .drPip{width:5px;height:5px;border-radius:50%;background:#1c2430}
  .drPip.hp.on{background:#7bd88f}
  .drPip.sh.on{background:#57d1c9}
  .drPip.sh{margin-top:0}
  .drEta{flex:none;width:38px;text-align:right;color:#ffd27a;font-weight:700}
  .drStatus{flex:none;width:96px;text-align:right;font-size:9.5px;font-weight:700;letter-spacing:.5px}
  @media (max-width:720px){ #drTiers{flex-direction:column} .drStatus{width:auto} }

  /* ---- STATION BAY · contracts tab (DOM overlay; shown only while docked on CONTRACTS) ---- */
  #contractsPanel{position:fixed;inset:0;display:none;flex-direction:column;z-index:20;touch-action:none;
    background:radial-gradient(120% 90% at 50% 0%,#122036 0%,#0a1120 55%,#070a12 100%);
    color:#e8edf4;font-family:ui-monospace,Menlo,Consolas,monospace;
    user-select:none;-webkit-user-select:none}
  #contractsPanel.show{display:flex}
  #ctHead{display:flex;align-items:center;gap:10px;padding:12px 16px;border-bottom:1px solid #223047;
    background:rgba(8,12,22,.6);flex-wrap:wrap}
  #ctHead h1{font-size:14px;letter-spacing:2px;margin:0;color:#8fd0ff;text-transform:uppercase}
  #ctBody{flex:1;display:flex;flex-direction:column;gap:12px;padding:12px 16px;overflow:auto;min-height:0;touch-action:pan-y}
  #ctBody .ghCol{flex:none}
  #ctBody #ctListWrap{flex:1;min-height:120px}
  #ctActive{display:flex;flex-direction:column;gap:8px}
  #ctList{display:flex;flex-direction:column;gap:8px;overflow:auto;min-height:0}
  .ctCard{border:1px solid #223047;border-radius:10px;background:#0e1626;padding:10px 12px;
    display:flex;flex-direction:column;gap:5px}
  .ctCard.done{border-color:#8a6f1e;box-shadow:inset 0 0 14px rgba(255,210,74,.12)}
  .ctHeadRow{display:flex;align-items:center;gap:8px}
  .ctTitle{flex:1;font-size:12px;font-weight:700;letter-spacing:.4px;color:#8fd0ff}
  .ctStars{font-size:11px;flex:none}
  .ctDesc{font-size:11px;line-height:1.4;color:#9aa7b8}
  .ctMeta{font-size:11px;font-weight:700;color:#ffd27a}
  .ctBtnRow{display:flex;gap:8px;margin-top:2px;flex-wrap:wrap}
  .ctBtnRow .ghBtn:disabled{opacity:.45;cursor:default}
  .ctAbandon{border-color:#5a2a34;color:#ff8a8a}
  #qsHeld,#qsList{display:flex;flex-direction:column;gap:8px}
  .ctCard.qActive{border-color:#57e6ff;box-shadow:inset 0 0 14px rgba(87,230,255,.14)}
  /* Work lounge — talk to contacts for jobs */
  #ctLounge{display:flex;flex-direction:row;gap:10px;overflow-x:auto;padding:4px 2px 10px;flex-wrap:nowrap}
  .ctContact{flex:0 0 118px;display:flex;flex-direction:column;align-items:center;gap:5px;
    border:1px solid #223047;border-radius:12px;background:#0e1626;padding:10px 8px;cursor:pointer;
    color:inherit;font:inherit;text-align:center}
  .ctContact.on{background:#152238;box-shadow:0 0 0 1px rgba(87,230,255,.35)}
  .ctFace{width:64px;height:64px;border-radius:50%;overflow:hidden;background:#1a2438;
    display:flex;align-items:center;justify-content:center}
  .ctFace img{width:100%;height:100%;object-fit:cover}
  .ctContactName{font-size:12px;font-weight:700;letter-spacing:.6px}
  .ctContactRole{font-size:9px;color:#8a93a3;line-height:1.25}
  .ctContactBadge{font-size:9px;font-weight:700;letter-spacing:.5px;margin-top:2px}
  #ctDetail{display:flex;flex-direction:column;gap:8px;margin-bottom:8px}
  .ctDetailHead{padding:2px 0 4px}
  .ctDetailName{font-size:15px;font-weight:700;letter-spacing:1px}
  #ctWork{display:flex;flex-direction:column;gap:8px}
  #ctWork h2{font-size:11px;letter-spacing:1px;color:#8fd0ff;margin:4px 0 0;text-transform:uppercase}

  /* ---- STATION BAY · fleet tab (DOM overlay; role-assignment command board) ---- */
  #fleetPanel{position:fixed;inset:0;display:none;flex-direction:column;z-index:20;touch-action:pan-y;
    background:radial-gradient(120% 90% at 50% 0%,#122036 0%,#0a1120 55%,#070a12 100%);
    color:#e8edf4;font-family:ui-monospace,Menlo,Consolas,monospace;
    user-select:none;-webkit-user-select:none}
  #fleetPanel.show{display:flex}
  #ftHead{display:flex;align-items:center;gap:10px;padding:12px 16px;border-bottom:1px solid #223047;
    background:rgba(8,12,22,.6);flex-wrap:wrap}
  #ftHead h1{font-size:14px;letter-spacing:2px;margin:0;color:#8fd0ff;text-transform:uppercase}
  #ftBody{flex:1;display:flex;flex-direction:column;gap:12px;padding:12px 16px;overflow:auto;min-height:0;touch-action:pan-y}
  #ftBody .ghCol{flex:none}
  /* Size to content (not flex:1). flex:1 pinned a short viewport height and the
     last drone cards hung past the ghCol / ftSection borders on mobile. */
  #ftBody #ftListWrap{flex:none;min-height:0;overflow:visible}
  #ftSummary{font-size:12px;color:#c7d2e0;letter-spacing:.4px;padding:2px 0}
  .ftRelics{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0 4px}
  .ftRelic{width:44px;height:44px;border-radius:8px;border:1px solid #223047;background:#0b1526;
    display:flex;align-items:center;justify-content:center;overflow:hidden;opacity:.35}
  .ftRelic.have{opacity:1;border-color:#5a4a20;background:#14120c;box-shadow:inset 0 0 10px rgba(255,210,74,.12)}
  .ftRelic img{width:100%;height:100%;object-fit:contain}
  /* Escort wing ↔ hangar bay buckets — drag cards between them */
  #ftSections{display:flex;flex-direction:column;gap:12px;min-height:0;width:100%}
  @media (min-width:900px){
    #ftSections{display:grid;grid-template-columns:1fr 1fr;gap:12px;align-items:start}
  }
  .ftSection{border:1px solid #223047;border-radius:12px;background:rgba(10,16,28,.55);padding:10px 12px;
    min-height:72px;height:auto;overflow:visible;box-sizing:border-box;width:100%;
    display:flex;flex-direction:column;gap:0;
    transition:border-color .12s,box-shadow .12s}
  .ftSection.ddOver{border-color:#57d1c9 !important;box-shadow:inset 0 0 18px rgba(87,209,201,.22)}
  #ftHangarSec.ddOver{border-color:#8a8f98 !important;box-shadow:inset 0 0 18px rgba(138,143,152,.18)}
  .ftSecHead{font-size:11px;letter-spacing:1.2px;color:#7f8ea6;text-transform:uppercase;margin:0 0 4px;flex:none}
  #ftWingSec .ftSecHead{color:#00e5cc}
  .ftSecHint{font-size:9.5px;color:#7f8ea6;letter-spacing:.3px;margin:0 0 8px;flex:none}
  .ftDropList{display:flex;flex-direction:column;gap:8px;min-height:36px;flex:none;width:100%;overflow:visible}
  .flCard{border:1px solid #223047;border-radius:10px;background:#0e1626;padding:10px 12px;
    display:flex;flex-direction:column;gap:6px;box-sizing:border-box;width:100%;min-width:0;flex:none}
  .flCard[data-drag]{cursor:grab}
  .flCard.flDragging{opacity:.4}
  @media (max-width:600px){
    .ftSection{padding:8px 9px}
    .flCard{padding:8px 9px}
    .flToHangar,.flToEscort,.flTrade,.flRemove{padding:4px 7px;font-size:9px}
    .flBarOut{width:72px}
  }
  .flTop{display:flex;align-items:center;gap:8px}
  .flRole{flex:none;padding:2px 8px;border-radius:6px;border:1px solid;font-size:9px;font-weight:700;letter-spacing:.6px}
  .flSlotLbl{flex:1;font-size:10px;font-weight:700;letter-spacing:.6px;color:#00e5cc}
  .flRemove{border-color:#5a2a34;color:#ff8a8a;padding:4px 9px;font-size:10px}
  .flToHangar,.flToEscort,.flTrade{padding:4px 9px;font-size:10px}
  .flToEscort{border-color:#1c5a54;color:#dffdf8}
  .flToEscort:disabled{opacity:.45;cursor:default}
  .flClassRow{display:flex;gap:6px}
  .flClass{flex:1;min-width:0;min-height:44px;padding:4px 2px;font-size:11px;font-weight:700;letter-spacing:.6px;color:#8a97ab}
  .flClass.on{background:#1b2a3f;border-color:currentColor}
  .flClass:disabled{opacity:.45;cursor:default}
  .flClaim{padding:8px 14px;font-size:12px;font-weight:700;letter-spacing:.6px;
    background:#1c5a54;border-color:#2c8b82;color:#dffdf8}
  .flClaim:hover{background:#247a72}
  .flClaimCard{border-color:#2c8b82;background:#0e1f24;box-shadow:inset 0 0 18px rgba(87,209,201,.18)}
  .flBars{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
  .flBarOut{width:90px}
  .drBarFill.flHp{background:#7bd88f}
  .drBarFill.flSh{background:#57d1c9}
  .flState{font-size:9px;font-weight:700;letter-spacing:.6px;color:#7f8ea6}
  /* ---- trade run: greyed in-flight card + ETA + destination picker ---- */
  .flTradeCard{opacity:.62;border-color:#2a3f52;background:#0b1420}
  .flEta{margin-left:auto;font-size:10px;font-weight:700;letter-spacing:.4px}
  .flTradeBar{width:100%;height:7px}
  .flNote{font-size:9.5px;color:#7f8ea6;letter-spacing:.3px}
  .flDest{display:flex;flex-direction:column;gap:5px;margin-top:6px;padding:8px 8px 20px;border:1px dashed #2c4a6a;
    border-radius:9px;background:#0b1526;max-height:min(42vh,280px);overflow-y:auto;overflow-x:hidden;
    min-height:0;-webkit-overflow-scrolling:touch;touch-action:pan-y;overscroll-behavior:contain}
  .flDestHead{font-size:9.5px;color:#7f8ea6;letter-spacing:.4px;text-transform:uppercase}
  .flDestRow{display:flex;align-items:center;gap:8px;padding:7px 10px;border:1px solid #223047;border-radius:8px;
    background:#0e1626;color:#e8edf4;font-family:inherit;cursor:pointer;text-align:left;width:100%}
  .flDestRow:hover{background:#14243a;border-color:#2c4a6a}
  .flDestName{flex:1;font-size:11px;font-weight:700;color:#8fd0ff}
  .flDestEta{flex:none;font-size:10px;color:#9ab8e0}
  .flDestPay{flex:none;font-size:11px;font-weight:700;color:#ffd27a;min-width:56px;text-align:right}
  .flDestCancel{align-self:flex-start;padding:3px 10px;font-size:9px;border-color:#5a2a34;color:#ff8a8a}
  /* ---- trade convoy builder (3-step: ships → route → launch) ---- */
  #ftConvoy{display:flex;flex-direction:column;gap:10px}
  .ftConvoyIdle{border:1px solid #223047;border-radius:12px;background:rgba(10,16,28,.55);
    padding:12px 14px;display:flex;flex-direction:column;gap:8px}
  .ftConvoyIdleTitle{font-size:13px;font-weight:700;letter-spacing:.8px;color:#ffd27a}
  .ftConvoyIdleStat{font-size:12px;color:#c7d2e0;letter-spacing:.3px}
  .ftConvoyIdleStat b{color:#57d1c9}
  .ftConvoyIdleTip{font-size:9.5px;color:#7f8ea6;letter-spacing:.3px;line-height:1.35}
  .ftConvoyNew{align-self:flex-start}
  .ftConvoyStep{border:1px solid #223047;border-radius:12px;background:rgba(10,16,28,.55);
    padding:10px 12px;display:flex;flex-direction:column;gap:8px;box-sizing:border-box}
  .ftConvoyStepHead{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
  .ftStepPill{flex:none;width:22px;height:22px;border-radius:50%;background:#1c5a54;border:1px solid #2c8b82;
    color:#dffdf8;font-size:11px;font-weight:700;display:flex;align-items:center;justify-content:center}
  .ftStepPill.dim{background:#16202f;border-color:#2a3a52;color:#7f8ea6}
  .ftStepTitle{flex:1;font-size:11px;letter-spacing:1px;color:#8fd0ff;text-transform:uppercase;font-weight:700}
  .ftStepChip{flex:none;padding:2px 8px;border-radius:6px;border:1px solid #2c4a6a;background:#0e1626;
    font-size:10px;font-weight:700;letter-spacing:.4px;color:#57d1c9}
  .ftStepHint{font-size:9.5px;color:#7f8ea6;letter-spacing:.3px;line-height:1.35}
  #ftConvoyShips,.ftConvoyShips,#ftConvoyDests,.ftConvoyDests{
    display:flex;flex-direction:column;gap:6px;max-height:min(42vh,280px);overflow-y:auto;overflow-x:hidden;
    min-height:0;padding-bottom:24px;-webkit-overflow-scrolling:touch;touch-action:pan-y;overscroll-behavior:contain}
  #ftConvoyDests .flDestRow:last-child,.ftConvoyDests .flDestRow:last-child,
  .flDest .flDestRow:last-child,#ftConvoyShips .ftShipRow:last-child{margin-bottom:12px}
  .ftListPad{flex:none;height:18px;pointer-events:none}
  .ftShipRow{display:flex;align-items:center;gap:9px;padding:8px 10px;border:1px solid #223047;border-radius:9px;
    background:#0e1626;color:#e8edf4;font-family:inherit;cursor:pointer;text-align:left;width:100%;box-sizing:border-box}
  .ftShipRow:hover{background:#14243a;border-color:#2c4a6a}
  .ftShipRow.sel{border-color:#57d1c9;background:#123028;box-shadow:inset 0 0 12px rgba(87,209,201,.22)}
  .ftShipChk{flex:none;width:18px;height:18px;border-radius:5px;border:1px solid #2c4a6a;display:flex;
    align-items:center;justify-content:center;font-size:11px;font-weight:700;color:#57d1c9}
  .ftShipRow.sel .ftShipChk{background:#1c5a54;border-color:#2c8b82;color:#dffdf8}
  .ftShipMeta{flex:1;display:flex;flex-direction:column;gap:2px;min-width:0}
  .ftShipName{font-size:11px;font-weight:700;color:#e8edf4;letter-spacing:.3px}
  .ftShipHp{font-size:9.5px;color:#9ab8e0}
  .ftUncharted{flex:none;padding:1px 6px;border-radius:5px;border:1px solid #3a5070;background:#152033;
    font-size:8.5px;font-weight:700;letter-spacing:.5px;color:#9ab8e0;text-transform:uppercase}
  .flDestRow.sel{border-color:#57d1c9;background:#123028;box-shadow:inset 0 0 12px rgba(87,209,201,.22)}
  .flDestRow.muted{opacity:.55}
  .ftConvoyConfirm{border:1px solid #2c5a4a;border-radius:12px;background:rgba(18,40,36,.55);
    padding:12px 14px;display:flex;flex-direction:column;gap:10px}
  .ftConvoyConfirm.ready{border-color:#2c8b82;box-shadow:inset 0 0 16px rgba(87,209,201,.12)}
  .ftConvoyRoute{font-size:13px;font-weight:700;letter-spacing:.4px;color:#e8edf4}
  .ftConvoyRoute span{color:#57d1c9}
  .ftConvoyStats{display:flex;flex-wrap:wrap;gap:6px}
  .ftConvoyStat{flex:1;min-width:88px;padding:6px 8px;border-radius:8px;border:1px solid #223047;
    background:#0e1626;display:flex;flex-direction:column;gap:2px}
  .ftConvoyStatLbl{font-size:8.5px;letter-spacing:.6px;color:#7f8ea6;text-transform:uppercase}
  .ftConvoyStatVal{font-size:13px;font-weight:700;color:#ffd27a}
  .ftConvoyStatVal.ok{color:#7bd88f}
  .ftConvoyStatVal.eta{color:#8fd0ff}
  .ftConvoyExplain{font-size:9.5px;color:#7f8ea6;letter-spacing:.3px;line-height:1.35}
  .ftConvoyActions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
  .ftConvoyLaunch{flex:1;min-width:140px;padding:10px 14px;font-size:12px}
  .ftConvoyCancel{flex:none;padding:8px 12px;font-size:10px;border-color:#5a2a34;color:#ff8a8a}
  @media (max-width:600px){
    #ftConvoyShips,.ftConvoyShips,#ftConvoyDests,.ftConvoyDests,.flDest{max-height:min(38vh,220px)}
    .ftConvoyActions{flex-direction:column;align-items:stretch}
    .ftConvoyLaunch,.ftConvoyCancel{width:100%;min-width:0}
  }

  /* ---- hangar ship showroom cards ---- */
  #drShips{display:flex;gap:10px;flex-wrap:wrap}
  .shCard{cursor:default}
  .shCard.owned{border-color:#2a5a34;box-shadow:inset 0 0 12px rgba(123,216,143,.10)}
  .drShipBuy{margin-top:4px;align-self:flex-start;border-color:#1c5a54;color:#dffdf8}
  .drShipBuy:disabled{opacity:.45;cursor:default}

  /* ---- ore rows in the Gear cargo list ---- */
  .ghOreSep{height:1px;background:#223047;margin:2px 0 4px}
  .ghOreRow{background:#0f1a28;border-color:#1e3040}
  .ghOreRow:hover{background:#14243a}
  .ghOreSell{padding:4px 10px;border-radius:7px;border:1px solid #2a5a34;background:#153020;color:#7bd88f;
    font-family:inherit;font-size:10px;font-weight:700;cursor:pointer;letter-spacing:.5px;flex:none}
  .ghOreSell:hover{background:#1c4a30;border-color:#3a8a50}
  .ghSellAll{margin-top:2px;padding:6px 12px;border-radius:8px;border:1px solid #2a5a34;background:#153020;
    color:#7bd88f;font-family:inherit;font-size:11px;font-weight:700;cursor:pointer;letter-spacing:.5px;width:100%}
  .ghSellAll:hover{background:#1c4a30;border-color:#3a8a50}

  /* ---- ship loadout stats panel ---- */
  .ghStatRow{display:flex;align-items:center;gap:8px;font-size:11px}
  .ghStatLabel{flex:none;width:60px;color:#7f8ea6;font-weight:700;letter-spacing:.6px;text-transform:uppercase;font-size:9px}
  .ghStatBarOut{flex:1;height:8px;border-radius:4px;background:#1c2430;overflow:hidden;min-width:60px}
  .ghStatBarFill{height:100%;border-radius:4px;transition:width .2s}
  .ghStatVal{flex:none;width:52px;text-align:right;font-weight:700;font-size:11px}
  .ghDpsStat{color:#ff5060} .ghShieldStat{color:#57d1c9} .ghArmorStat{color:#ffd24a}
  .ghHullStat{color:#7bd88f} .ghSpeedStat{color:#8fd0ff} .ghCargoStat{color:#c7d2e0}
  .ghWeaponType{font-size:10px;color:#7f8ea6;padding:2px 0}

  /* ---- unequip button on equipped slots ---- */
  .ghSlotUneq{position:absolute;top:4px;right:4px;width:18px;height:18px;border-radius:50%;border:1px solid #5a2a34;
    background:#2a1520;color:#ff8a8a;font-size:10px;font-weight:700;cursor:pointer;display:flex;align-items:center;
    justify-content:center;padding:0;font-family:inherit;line-height:1;z-index:2}
  .ghSlotUneq:hover{background:#401828;border-color:#ff5060}

  /* ---- item action buttons (equip/sell) on cargo rows ---- */
  .ghItemBtn{padding:3px 8px;border-radius:6px;border:1px solid #2a3a52;background:#16202f;color:#e8edf4;
    font-family:inherit;font-size:9px;font-weight:700;cursor:pointer;letter-spacing:.4px;flex:none}
  .ghItemBtn:hover{background:#1e2b3e}
  .ghItemBtn.eq{border-color:#1c5a54;color:#dffdf8}
  .ghItemBtn.eq:hover{background:#1c5a54}
  .ghItemBtn.sl{border-color:#5a5a2a;color:#ffd27a}
  .ghItemBtn.sl:hover{background:#3a3a18}

  /* ---- sell all ore confirm tooltip ---- */
  .ghSellAllTip{font-size:10px;color:#7bd88f;text-align:center;padding:2px 0}

  /* ---- fleet drone stat bars ---- */
  .flStatRow{display:flex;align-items:center;gap:6px;font-size:10px;padding:1px 0}
  .flStatLbl{flex:none;width:32px;color:#7f8ea6;font-weight:700;font-size:9px;letter-spacing:.4px}
  .flStatVal{flex:none;width:40px;text-align:right;font-weight:700;font-size:10px}

  /* ---- store error/success toast flash ---- */
  .ghToastErr{color:#ff5060;font-weight:700}

  /* ---- STATION BAY · store tab (DOM overlay; shown only while docked on STORE) ---- */
  #storePanel{position:fixed;inset:0;display:none;flex-direction:column;z-index:20;touch-action:none;
    background:radial-gradient(120% 90% at 50% 0%,#122036 0%,#0a1120 55%,#070a12 100%);
    color:#e8edf4;font-family:ui-monospace,Menlo,Consolas,monospace;
    user-select:none;-webkit-user-select:none}
  #storePanel.show{display:flex}
  #stHead{display:flex;align-items:center;gap:10px;padding:12px 16px;border-bottom:1px solid #223047;
    background:rgba(8,12,22,.6);flex-wrap:wrap}
  #stHead h1{font-size:14px;letter-spacing:2px;margin:0;color:#8fd0ff;text-transform:uppercase}
  #stBody{flex:1;display:flex;flex-direction:column;gap:12px;padding:12px 16px;overflow:auto;min-height:0;touch-action:pan-y}
  #stBody .ghCol{flex:none}
  #stBody #stStockWrap{flex:1;min-height:120px}
  #stBody #stCargoWrap{flex:1;min-height:80px}
  #stStock{display:grid;grid-template-columns:repeat(auto-fill,minmax(64px,1fr));gap:6px;overflow:auto;min-height:0;align-content:start}
  #stCargo{display:grid;grid-template-columns:repeat(auto-fill,minmax(64px,1fr));gap:6px;overflow:auto;min-height:0;align-content:start}
  .stRow{display:flex;align-items:center;gap:9px;padding:8px 10px;border:1px solid #223047;border-radius:9px;
    background:#0e1626;font-size:12px}
  .stRow:hover{background:#132033}
  .stStat{font-size:10px;color:#9aa7b8;flex:none;max-width:120px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .stPrice{font-size:11px;font-weight:700;color:#ffd27a;flex:none}
  .stSellBtn{padding:5px 12px;border-radius:7px;border:1px solid #5a5a2a;background:#16202f;color:#ffd27a;
    font-family:inherit;font-size:10px;font-weight:700;cursor:pointer;letter-spacing:.5px;flex:none}
  .stSellBtn:hover{background:#3a3a18}
  .stHomeBtn{padding:5px 12px;border-radius:7px;border:1px solid #2a5a34;background:#153020;color:#7bd88f;
    font-family:inherit;font-size:11px;font-weight:700;cursor:pointer;letter-spacing:.5px}
  .stHomeBtn:hover{background:#1c4a30}
  .stHomeBtn.active{border-color:#3a8a50;background:#1c4a30}

  /* ---- STATION BAY · warp tab (DOM overlay; shown only while docked on WARP) ---- */
  #warpPanel{position:fixed;inset:0;display:none;flex-direction:column;z-index:20;touch-action:none;
    background:radial-gradient(120% 90% at 50% 0%,#122036 0%,#0a1120 55%,#070a12 100%);
    color:#e8edf4;font-family:ui-monospace,Menlo,Consolas,monospace;
    user-select:none;-webkit-user-select:none}
  #warpPanel.show{display:flex}
  #wpHead{display:flex;align-items:center;gap:10px;padding:12px 16px;border-bottom:1px solid #223047;
    background:rgba(8,12,22,.6);flex-wrap:wrap}
  #wpHead h1{font-size:14px;letter-spacing:2px;margin:0;color:#8fd0ff;text-transform:uppercase}
  #wpBody{flex:1;display:flex;flex-direction:column;gap:12px;padding:12px 16px;overflow:auto;min-height:0;touch-action:pan-y}
  #wpBody .ghCol{flex:none}
  #wpBody #wpListWrap{flex:1;min-height:120px}
  #wpList{display:flex;flex-direction:column;gap:6px;overflow:auto;min-height:0}
  .wpRow{display:flex;align-items:center;gap:9px;padding:10px 12px;border:1px solid #223047;border-radius:9px;
    background:#0e1626;font-size:12px}
  .wpRow:hover{background:#132033}
  .wpRow.current{border-color:#2c8b82;background:#0f2028}
  .wpStName{flex:1;font-size:12px;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .wpPlanet{font-size:10px;color:#7f8ea6;flex:none}
  .wpDist{font-size:10px;color:#9aa7b8;flex:none}
  .wpGateBadge{padding:3px 8px;border-radius:6px;font-size:9px;font-weight:700;letter-spacing:.5px;flex:none}
  .wpGateBadge.built{background:#1a3a2a;border:1px solid #2a5a34;color:#7bd88f}
  .wpGateBadge.none{background:#1c2430;border:1px solid #2a3a52;color:#7f8ea6}
  .wpGateBadge.marked{background:#2a2418;border:1px solid #5a4a2a;color:#ffd27a}
  .wpSubHead{font-size:9px;font-weight:700;letter-spacing:1px;color:#7f8ea6;padding:8px 2px 2px;text-transform:uppercase}
  .wpRow.uncharted{border-style:dashed;border-color:#2a3346}
  .wpRow.uncharted .wpStName{color:#9aa7b8}
  .wpJumpBtn,.wpBuildBtn,.wpMarkBtn{padding:5px 12px;border-radius:7px;border:1px solid #2a3a52;background:#16202f;color:#e8edf4;
    font-family:inherit;font-size:10px;font-weight:700;cursor:pointer;letter-spacing:.5px;flex:none}
  .wpJumpBtn{border-color:#1c5a54;color:#dffdf8}
  .wpJumpBtn:hover{background:#1c5a54}
  .wpJumpBtn:disabled{opacity:.45;cursor:default;background:#16202f}
  .wpBuildBtn{border-color:#5a5a2a;color:#ffd27a}
  .wpBuildBtn:hover{background:#3a3a18}
  .wpBuildBtn:disabled{opacity:.45;cursor:default;background:#16202f}
  .wpMarkBtn{border-color:#4a4270;color:#c9b8ff}
  .wpMarkBtn:hover{background:#241f3a}
  .wpMarkBtn.marked{border-color:#5a4a2a;color:#ffd27a;background:#221d10}
  .wpProgress{display:flex;gap:16px;font-size:11px;color:#7f8ea6;padding:4px 0}
  .wpProgress b{color:#e8edf4}

  /* ---- STATION BAY · ships tab (DOM overlay; shown only while docked on SHIPS) ---- */
  #shipsPanel{position:fixed;inset:0;display:none;flex-direction:column;z-index:20;touch-action:none;
    background:radial-gradient(120% 90% at 50% 0%,#122036 0%,#0a1120 55%,#070a12 100%);
    color:#e8edf4;font-family:ui-monospace,Menlo,Consolas,monospace;
    user-select:none;-webkit-user-select:none}
  #shipsPanel.show{display:flex}
  #spHead{display:flex;align-items:center;gap:10px;padding:12px 16px;border-bottom:1px solid #223047;
    background:rgba(8,12,22,.6);flex-wrap:wrap}
  #spHead h1{font-size:14px;letter-spacing:2px;margin:0;color:#8fd0ff;text-transform:uppercase}
  #spBody{flex:1;display:flex;flex-direction:column;gap:12px;padding:12px 16px;overflow:auto;min-height:0;touch-action:pan-y}
  /* showroom carousel — the loadout arrow pattern with a widescreen beauty render */
  #spShowroom{box-sizing:border-box;max-width:806px;width:100%;margin:0 auto}
  #spShipRow{display:flex;align-items:center;justify-content:center;gap:10px}
  #spPortrait{flex:1;display:flex;flex-direction:column;align-items:center;gap:6px;min-width:0}
  #spShipCanvas{width:100%;max-width:540px;height:auto;border:1px solid #223047;border-radius:14px;
    background:radial-gradient(95% 85% at 50% 38%,#101c30 0%,#0a1120 62%,#070a12 100%)}
  #spShipName{font-size:16px;font-weight:700;letter-spacing:1px;color:#8fd0ff;display:flex;gap:8px;
    align-items:center;flex-wrap:wrap;justify-content:center;text-align:center}
  #spShipSub{font-size:11px;color:#7f8ea6;text-align:center;line-height:1.45;max-width:540px}
  #spLineTag{color:#57d1c9}
  .spTier{padding:2px 8px;border-radius:6px;font-size:9px;font-weight:700;letter-spacing:.6px;border:1px solid;
    border-color:#2a3a52;color:#c7d2e0;background:#16202f}
  .spCur{padding:2px 8px;border-radius:6px;font-size:9px;font-weight:700;letter-spacing:.6px;
    background:#1c5a54;border:1px solid #2c8b82;color:#dffdf8}
  #spSpecs{display:flex;gap:7px;flex-wrap:wrap;justify-content:center;margin-top:8px}
  .spSpec{padding:4px 10px;border-radius:8px;border:1px solid #2a3a52;background:#16202f;font-size:10.5px;color:#7f8ea6}
  .spSpec b{color:#c7d2e0}
  #spStats{display:grid;grid-template-columns:1fr 1fr;gap:4px 22px;border:1px solid #223047;border-radius:12px;
    background:#0e1626;padding:10px 14px;margin-top:8px}
  @media (max-width:560px){ #spStats{grid-template-columns:1fr} }
  #spBuyRow{display:flex;align-items:center;gap:12px;justify-content:center;flex-wrap:wrap;margin-top:10px;min-height:38px}
  .spPrice{font-size:15px;font-weight:700;color:#ffd27a}
  .spOreChip{padding:3px 9px;border-radius:7px;border:1px solid #2a3a52;font-size:10.5px;font-weight:700;background:#16202f}
  .spOreChip.ok{border-color:#2c8b82;color:#57d1c9}
  .spOreChip.short{border-color:#7a2c2c;color:#ff8a8a}
  .spLock{font-size:10px;color:#ff8a8a;letter-spacing:.3px;line-height:1.4;text-align:center;width:100%}
  .spOwnNote{font-size:11px;color:#57d1c9}
  #spBuyBtn:disabled{opacity:.45;cursor:default}

  /* ---- STATION BAY · skills tab (DOM overlay; skill tree, shown while docked on SKILLS) ---- */
  #skillsPanel{position:fixed;inset:0;display:none;flex-direction:column;z-index:20;touch-action:none;
    background:radial-gradient(120% 90% at 50% 0%,#122036 0%,#0a1120 55%,#070a12 100%);
    color:#e8edf4;font-family:ui-monospace,Menlo,Consolas,monospace;
    user-select:none;-webkit-user-select:none}
  #skillsPanel.show{display:flex}
  #skHead{display:flex;align-items:center;gap:10px;padding:12px 16px;border-bottom:1px solid #223047;
    background:rgba(8,12,22,.6);flex-wrap:wrap}
  #skHead h1{font-size:14px;letter-spacing:2px;margin:0;color:#8fd0ff;text-transform:uppercase}
  #skXpWrap{flex:1 0 140px;min-width:120px;max-width:280px;height:8px;border-radius:5px;background:#0e1626;border:1px solid #223047;overflow:hidden}
  #skXpFill{height:100%;width:0;background:linear-gradient(90deg,#2c8b82,#57d1c9)}
  #skBody{flex:1;display:flex;gap:12px;flex-wrap:wrap;align-content:start;padding:12px 16px;overflow:auto;min-height:0;touch-action:pan-y}
  .skCard{flex:1;min-width:225px;max-width:330px;border:1px solid #223047;border-radius:12px;background:#0e1626;
    padding:10px 12px;display:flex;flex-direction:column;gap:6px}
  .skCardHead{font-size:13px;font-weight:700;letter-spacing:.6px;display:flex;align-items:center;gap:7px}
  .skIcon{font-size:15px}
  .skPerk{display:flex;align-items:center;gap:8px;padding:6px 8px;border:1px solid #1a2740;border-radius:8px;background:#0b1220}
  .skPerkInfo{flex:1;min-width:0}
  .skPerkName{font-size:11.5px;font-weight:700;color:#e8edf4}
  .skPerkDesc{font-size:9.5px;color:#7f8ea6;margin:1px 0 3px}
  .skPips{display:flex;gap:3px}
  .skPip{width:12px;height:6px;border-radius:2px;background:#22304a}
  .skBuy{width:30px;height:30px;flex:none;border-radius:8px;border:1px solid #2a3a52;background:#16202f;color:#7f8ea6;
    font-family:inherit;font-size:15px;font-weight:700;cursor:pointer;line-height:1}
  .skBuy:hover:not(:disabled){background:#1e2b3e}
  .skBuy:disabled{opacity:.4;cursor:default}
  @media (max-width:560px){ .skCard{max-width:none} }

  /* ---- OUTPOST · FORTIFY tab (DOM overlay; shown only while docked at a player outpost) ---- */
  #fortifyPanel{position:fixed;inset:0;display:none;flex-direction:column;z-index:20;touch-action:none;
    background:radial-gradient(120% 90% at 50% 0%,#0e2a2a 0%,#0a1720 55%,#070a12 100%);
    color:#e8edf4;font-family:ui-monospace,Menlo,Consolas,monospace;
    user-select:none;-webkit-user-select:none}
  #fortifyPanel.show{display:flex}
  #foHead{display:flex;align-items:center;gap:10px;padding:12px 16px;border-bottom:1px solid #1c4744;
    background:rgba(8,18,20,.6);flex-wrap:wrap}
  #foHead h1{font-size:14px;letter-spacing:2px;margin:0;color:#22cccc;text-transform:uppercase}
  #foBody{flex:1;display:flex;flex-direction:column;gap:12px;padding:12px 16px;overflow:auto;min-height:0;touch-action:pan-y}
  #foBody .ghCol{flex:none}
  /* Cargo grows to fit its tiles and #foBody does the scrolling (same as the
     loadout tab). This rule MUST NOT set flex:1 — it outranks the .ghCol rule
     above, which squeezed cargo into a ~113px nested-scroll porthole that
     showed 4 of 24 items and read as "no scroll" on touch. */
  #foBody #foInvWrap{flex:none;min-height:120px}
  /* hardpoint + berth slots share the compact loadout/cargo sizing (auto-fill 64px, content height) */
  #foSlots{display:grid;grid-template-columns:repeat(auto-fill,minmax(64px,1fr));gap:6px}
  #foStats{display:flex;flex-direction:column;gap:2px;margin-top:8px}
  #foDrones{display:flex;flex-direction:column;gap:8px}
  .foBerth{display:flex;flex-direction:column;gap:6px;padding:8px;border:1px solid #1c4744;border-radius:9px;background:#0e1a1a}
  .foBerthTop{display:flex;align-items:center;gap:9px}
  .foBerthStats{font-size:10px;color:#7f8ea6;letter-spacing:.3px}
  .foBerthSlots{display:grid;grid-template-columns:repeat(auto-fill,minmax(64px,1fr));gap:6px}
  #foInv{flex:1;overflow:auto;display:grid;grid-template-columns:repeat(auto-fill,minmax(64px,1fr));gap:6px;
    padding-right:4px;align-content:start}

  /* ---- VICTORY overlay (EMPIRE ESTABLISHED — all 10 regions taken; GAME.renderVictoryPanel) ---- */
  #victoryPanel{position:fixed;inset:0;display:none;align-items:center;justify-content:center;z-index:40;
    /* scene_victory hero shot behind a dimming gradient (gradient layer sits on
       top of the image so the EMPIRE ESTABLISHED text stays readable) */
    background:radial-gradient(120% 120% at 50% 40%,rgba(10,32,34,.78) 0%,rgba(5,9,16,.86) 60%,rgba(3,5,10,.92) 100%),
      url(sprites/victory_scene.png) center/cover no-repeat,#05070d;
    color:#e8edf4;font-family:ui-monospace,Menlo,Consolas,monospace;
    user-select:none;-webkit-user-select:none}
  #victoryPanel.show{display:flex}
  #vicBox{display:flex;flex-direction:column;align-items:center;gap:14px;padding:34px 44px;max-width:92vw;
    border:1px solid #1c5a54;border-radius:16px;background:rgba(8,16,20,.72);
    box-shadow:0 0 60px rgba(34,204,204,.18),inset 0 0 40px rgba(34,204,204,.05)}
  #vicTitle{font-size:22px;font-weight:700;letter-spacing:4px;color:#22cccc;text-align:center;
    text-shadow:0 0 18px rgba(34,204,204,.6)}
  #vicSub{font-size:12px;line-height:1.7;color:#9ab8c0;text-align:center;letter-spacing:.4px}
  #vicStats{display:flex;flex-direction:column;gap:6px;min-width:250px;margin:4px 0;
    border-top:1px solid #1c4744;border-bottom:1px solid #1c4744;padding:12px 6px}
  .vicRow{display:flex;justify-content:space-between;gap:24px;font-size:12px}
  .vicLbl{color:#7f8ea6;letter-spacing:.5px}
  .vicVal{font-weight:700;color:#dffdf8}
  #vicBtns{display:flex;gap:12px;flex-wrap:wrap;justify-content:center}
  #vicBtns .ghBtn{padding:11px 18px;font-size:12px}
  #vicNewGame{border-color:#5a2a34;color:#ff8a8a}
  @media (max-width:480px){ #vicBox{padding:24px 20px} #vicTitle{font-size:17px} }

  /* ---- OPENING scene (intro cutscene; fades in/out for ~3s on a brand-new
     game, before the tutorial coach marks; GAME.showOpeningScene) ---- */
  #openingScene{position:fixed;inset:0;z-index:60;display:flex;align-items:center;justify-content:center;
    background:#05070d;opacity:0;pointer-events:none;transition:opacity .6s ease}
  #openingScene.show{opacity:1}
  #openingScene.show.fade{opacity:0}
  /* contain (not cover): intro plates are 16:9; cover on a tall phone only
     showed a thin vertical slice of the art. */
  #openingSceneImg{width:100%;height:100%;object-fit:contain;object-position:center}

  /* ---- VISUAL NOVEL overlay (faction prologues + story scenes; GAME.vnStart in
     game/visual_novel.js — portrait-over-background compositing, typewriter
     dialogue box, choice buttons; replaces the static opening cutscene) ---- */
  #vnPanel{position:fixed;inset:0;z-index:62;display:none;background:#04060c;overflow:hidden;
    color:#e8edf4;font-family:ui-monospace,Menlo,Consolas,monospace;
    user-select:none;-webkit-user-select:none;touch-action:manipulation}
  #vnPanel.show{display:block}
  /* Quest / VN plates are authored 1280×720 (16:9). background-size:cover on a
     portrait phone crops to ~center third of the width — a "slice" of the scene.
     contain snaps the full plate into the viewport; panel fill (#04060c) is the
     letterbox. Desktop 16:9 monitors still fill edge-to-edge when art matches. */
  #vnBg,#vnBgFade{position:absolute;inset:0;background-color:#04060c;background-position:center;
    background-size:contain;background-repeat:no-repeat;
    filter:brightness(.62) saturate(.9)}
  #vnPanel.splash #vnBg,#vnPanel.splash #vnBgFade{filter:none}
  #vnBgFade{opacity:0;transition:opacity .5s ease}
  #vnBgFade.in{opacity:1}
  /* Talker card: modestly smaller so more of the 16:9 plate stays readable. */
  #vnChar{position:absolute;bottom:34vh;width:min(34vw,250px);aspect-ratio:3/4;border-radius:14px;
    background:#0a1120 center 8%/cover no-repeat;border:1px solid #2a3a52;display:none;
    box-shadow:0 10px 40px rgba(0,0,0,.65)}
  #vnChar.pos-left{left:6%}
  #vnChar.pos-right{right:6%}
  #vnChar.pos-center{left:50%;transform:translateX(-50%)}
  #vnBox{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(2.4vh + env(safe-area-inset-bottom,0px));width:min(92vw,880px);
    min-height:19vh;background:rgba(6,10,18,.9);border:1px solid #1c3a52;border-radius:14px;
    padding:14px 18px 26px;box-shadow:0 0 44px rgba(0,0,0,.6);cursor:pointer}
  #vnSpeaker{font-size:12px;font-weight:700;letter-spacing:2.5px;color:#8fd0ff;margin-bottom:8px;min-height:14px}
  #vnText{font-size:14px;line-height:1.65;color:#e8edf4;min-height:4.6em;white-space:pre-wrap}
  #vnText.narr{color:#9fb2c8;font-style:italic}
  #vnChoices{display:none;flex-direction:column;gap:8px;margin-top:12px}
  #vnChoices.show{display:flex}
  .vnChoice{padding:10px 14px;border-radius:9px;border:1px solid #2a3a52;background:#16202f;color:#e8edf4;
    font-family:inherit;font-size:12px;font-weight:700;cursor:pointer;letter-spacing:.5px;text-align:left}
  .vnChoice:hover{background:#1e2b3e;border-color:#57d1c9}
  #vnHint{position:absolute;right:16px;bottom:8px;color:#57d1c9;font-size:11px;animation:vnBlink 1.1s ease infinite}
  @keyframes vnBlink{0%,100%{opacity:.15}50%{opacity:.9}}
  /* top offset includes the notch inset — an absolutely positioned child is laid
     out from the container's PADDING BOX, so the overlay's safe-area padding does
     not move it. Without this the SKIP button sits under the status bar and is
     physically untappable on a notched iPhone. */
  #vnSkip{position:absolute;top:calc(12px + env(safe-area-inset-top,0px));right:12px;padding:8px 13px;border-radius:9px;border:1px solid #2a3a52;
    background:rgba(22,32,47,.85);color:#7f8ea6;font-family:inherit;font-size:11px;font-weight:700;
    cursor:pointer;letter-spacing:1px}
  #vnSkip:hover{color:#e8edf4;border-color:#57d1c9}
  @media(max-width:600px){ #vnChar{width:42vw;bottom:40vh} #vnText{font-size:12px} #vnBox{min-height:22vh} }

  /* ---- TITLE screen (boot landing: NEW GAME / LOAD GAME · faction pick ·
     save-slot cards; game/title.js drives the pages) ---- */
  #titlePanel{position:fixed;inset:0;display:none;align-items:center;justify-content:center;z-index:55;
    background:linear-gradient(rgba(4,7,14,.5),rgba(3,5,10,.82)),url(sprites/opening_scene.png) center/cover no-repeat,#05070d;
    color:#e8edf4;font-family:ui-monospace,Menlo,Consolas,monospace;
    user-select:none;-webkit-user-select:none;overflow-y:auto}
  #titlePanel.show{display:flex}
  #titleBox{display:flex;flex-direction:column;align-items:center;gap:18px;padding:30px 40px;max-width:94vw;margin:16px 0;
    border:1px solid #1c3a52;border-radius:16px;background:rgba(6,10,18,.7);
    box-shadow:0 0 60px rgba(87,155,209,.16)}
  #titleLogo{font-size:30px;font-weight:700;letter-spacing:8px;color:#8fd0ff;text-align:center;
    text-shadow:0 0 22px rgba(87,155,255,.55)}
  #titleSub{font-size:10px;letter-spacing:2px;color:#7f8ea6;text-align:center}
  .titlePage{display:flex;flex-direction:column;align-items:center;gap:12px}
  .titleHead{font-size:12px;font-weight:700;letter-spacing:3px;color:#57d1c9}
  #titleHome .ghBtn{min-width:220px;padding:13px 18px;font-size:13px;letter-spacing:2px}
  #titleLoad:disabled{opacity:.35;cursor:default}
  #titleLegal{margin-top:4px;font-size:10px;letter-spacing:1px;color:#7f8ea6;text-align:center;line-height:1.8;max-width:90vw}
  #titleLegal a{color:#9ab8e0;text-decoration:none;padding:6px 4px;display:inline-block}
  #titleLegal a:hover{color:#8fd0ff;text-decoration:underline}
  /* ---- battle mode panels ---- */
  #battlePanel{position:fixed;inset:0;display:none;flex-direction:column;z-index:20;touch-action:none;
    background:linear-gradient(180deg,#0a101c 0%,#0d1524 100%);color:#e8edf4;font-family:ui-monospace,monospace}
  #battlePanel.show{display:flex}
  #btBody{flex:1;overflow:auto;padding:12px 14px 20px;display:flex;flex-direction:column;gap:10px;min-height:0}
  .btMatchCard{display:block;width:100%;text-align:left;padding:12px 14px;border-radius:10px;
    border:1px solid #2a3a52;background:#0e1626;color:#e8edf4;font-family:inherit;cursor:pointer}
  .btMatchCard:hover{background:#14243a;border-color:#3a5a7a}
  .btMatchCard.dim{opacity:.55}
  .btMatchName{font-size:12px;font-weight:700;letter-spacing:1px;color:#ffb45e;margin-bottom:4px}
  .btMatchBlurb{font-size:10px;color:#9ab8e0;line-height:1.35}
  .btRow{display:flex;gap:8px;flex-wrap:wrap;margin-top:8px}
  .btResult{padding:16px;border-radius:12px;border:1px solid #2a3a52;background:#0e1626}
  .btResult.win{border-color:#2c8b82;box-shadow:inset 0 0 24px rgba(87,209,201,.15)}
  .btResult.loss{border-color:#5a2a34}
  .btResult h3{margin:0 0 8px;font-size:16px;letter-spacing:1px}
  .btResult.win h3{color:#57e6ff}
  .btResult.loss h3{color:#ff8a8a}
  .btMeta{font-size:11px;color:#9ab8e0}
  #titleFactionRow,#titleSlotRow,#titlePortraitRow{display:flex;gap:14px;flex-wrap:wrap;justify-content:center}
  #titlePortraitRow{max-width:920px;max-height:min(62vh,560px);overflow-y:auto;padding:4px}
  .titlePortraitCard{width:132px;padding:10px 8px}
  .titlePortraitCard .tpFace{width:96px;height:128px;object-fit:cover;border-radius:8px;border:1px solid #2a3a52;background:#0a1018}
  .titlePortraitCard:hover .tpFace{border-color:#57d1c9}
  .titleCard{position:relative;display:flex;flex-direction:column;align-items:center;gap:8px;width:176px;padding:14px 12px;
    border:1px solid #2a3a52;border-radius:12px;background:rgba(10,16,26,.85);cursor:pointer;text-align:center}
  .titleCard:hover{border-color:#57d1c9;box-shadow:0 0 16px rgba(87,209,201,.35)}
  .titleCard img{width:64px;height:64px}
  .titleCard .tcName{font-size:13px;font-weight:700;letter-spacing:1.5px}
  .titleCard .tcBlurb{font-size:10px;line-height:1.5;color:#9aa7b8}
  .titleCard .tcHome{font-size:9px;color:#7f8ea6;letter-spacing:.5px}
  .titleCard.empty{cursor:default;opacity:.55}
  .titleCard.empty:hover{border-color:#2a3a52;box-shadow:none}
  .tsSlotLbl{font-size:10px;font-weight:700;letter-spacing:2px;color:#57d1c9}
  .tsTrash{position:absolute;top:6px;right:6px;width:28px;height:28px;padding:0;border:1px solid #3a4558;
    border-radius:6px;background:rgba(13,16,23,.9);color:#ff8a8a;font-size:14px;line-height:26px;cursor:pointer;z-index:2}
  .tsTrash:hover{border-color:#ff6b6b;background:rgba(40,12,16,.95);box-shadow:0 0 10px rgba(255,80,80,.35)}

  /* ---- RADIO LOG expand (scrollable history; GAME.openRadioLog) ---- */
  #radioLogPanel{position:fixed;inset:0;display:none;align-items:flex-end;justify-content:center;z-index:35;
    background:rgba(3,5,10,.72);padding:12px;padding-bottom:calc(12px + env(safe-area-inset-bottom,0px));
    user-select:none;-webkit-user-select:none}
  #radioLogPanel.show{display:flex}
  #radioLogBox{width:min(96vw,420px);max-height:min(70vh,520px);display:flex;flex-direction:column;
    background:rgba(8,12,20,.96);border:1px solid #1c5a54;border-radius:14px;
    box-shadow:0 0 40px rgba(0,0,0,.55);overflow:hidden}
  #radioLogHead{display:flex;align-items:center;gap:10px;padding:12px 14px;border-bottom:1px solid #1c3a52;flex-wrap:wrap}
  #radioLogHead h2{margin:0;font-size:13px;letter-spacing:1.5px;color:#8fd0ff;flex:1;min-width:120px}
  #radioLogCh{font-size:10px;font-weight:700;letter-spacing:1px;padding:4px 8px;border-radius:6px;
    border:1px solid #2a3a52;background:#0d1520}
  #radioLogBody{flex:1;overflow:auto;padding:10px 12px;min-height:180px;touch-action:pan-y;
    -webkit-overflow-scrolling:touch;user-select:text;-webkit-user-select:text}
  .rlLine{font-size:11px;line-height:1.45;color:#e8edf4;padding:4px 0;border-bottom:1px solid rgba(42,58,82,.35);
    word-wrap:break-word;white-space:pre-wrap}
  .rlLine .rlTag{font-weight:700;margin-right:6px;letter-spacing:.5px;opacity:.95}
  #radioLogClose{padding:8px 14px;border-radius:8px;border:1px solid #2a3a52;background:#16202f;color:#e8edf4;
    font-family:inherit;font-size:11px;font-weight:700;cursor:pointer}
  .tsRow{display:flex;justify-content:space-between;gap:12px;width:100%;font-size:10px}
  .tsRow span{color:#7f8ea6}
  .tsRow b{color:#dff4fd}
  .tsDate{font-size:9px;color:#5a6b80}
  @media(max-width:480px){ #titleBox{padding:20px 14px} #titleLogo{font-size:22px;letter-spacing:5px} .titleCard{width:44vw} }

  /* ---- TUTORIAL coach marks (first-run contextual tips; GAME.renderTutorialDOM
     positions the panel near the UI element each tip explains) ---- */
  #tutPanel{position:fixed;display:none;z-index:15;max-width:min(300px,calc(100vw - 24px));
    background:rgba(10,16,26,.92);border:1px solid #57d1c9;border-radius:10px;padding:10px 12px;
    color:#e8edf4;font-family:ui-monospace,Menlo,Consolas,monospace;
    box-shadow:0 0 24px rgba(87,209,201,.25);user-select:none;-webkit-user-select:none;touch-action:manipulation}
  #tutPanel.show{display:block}
  #tutTag{font-size:10px;font-weight:700;letter-spacing:1.5px;color:#57d1c9;margin-bottom:6px}
  #tutText{font-size:11px;line-height:1.55;color:#c7d2e0}
  #tutBtns{display:flex;justify-content:space-between;gap:10px;margin-top:9px}
  #tutBtns .ghBtn{padding:7px 12px;font-size:10px}
  #tutSkip{border-color:#3a4a5e;color:#7f8ea6}
  #tutArrow{position:absolute;width:0;height:0;border:8px solid transparent;display:none}
  #tutArrow.up{display:block;top:-16px;border-bottom-color:#57d1c9}
  #tutArrow.down{display:block;bottom:-16px;border-top-color:#57d1c9}
  #tutArrow.edge-right{right:22px}
  #tutArrow.edge-left{left:22px}
  #tutArrow.edge-center{left:50%;margin-left:-8px}

  /* ---- MOBILE: scrollable tab header so tabs don't wrap and push content off-screen ---- */
  @media(max-width:600px){
    #loHead,#stHead,#drHead,#ftHead,#ctHead,#wpHead,#spHead,#foHead{
      flex-wrap:nowrap;overflow-x:auto;-webkit-overflow-scrolling:touch;gap:6px;padding-right:10px}
    #loHead .ghSp,#stHead .ghSp,#drHead .ghSp,#ftHead .ghSp,#ctHead .ghSp,#wpHead .ghSp,#spHead .ghSp{display:none}
    #loHead h1,#stHead h1,#drHead h1,#ftHead h1,#ctHead h1,#wpHead h1,#spHead h1{font-size:12px;white-space:nowrap}
    /* Compact portrait on small phones — slots are in the grid below so no width constraint needed */
    #loPortrait{min-width:94px;max-width:120px}
    #loShipCanvas{width:90px !important;height:90px !important}
    .loArrow{padding:8px 5px;font-size:11px}
  }

  /* ---- DRAG-AND-DROP: ghost label following finger + drop-zone highlights ---- */
  #ddGhost{position:fixed;z-index:100;pointer-events:none;display:none;cursor:grabbing;
    background:#0e1626;border:2px solid #57d1c9;border-radius:10px;
    padding:4px 12px;color:#57d1c9;font-family:ui-monospace,Menlo,Consolas,monospace;
    font-size:11px;font-weight:700;white-space:nowrap;
    box-shadow:0 4px 20px rgba(87,209,201,.4);transform:translate(-50%,-130%)}
  /* Draggable affordance on desktop */
  .ghTile[data-inv],.ghTile[data-cargoIdx]{cursor:grab}
  .ghSlot.loSlot.filled{cursor:grab}
  .ghSlot.ddOver{border-color:#57d1c9 !important;border-style:solid !important;
    background:#0c1e30 !important;box-shadow:0 0 14px rgba(87,209,201,.55) !important}
  #loInvWrap.ddOver{border-color:#7bd88f !important;box-shadow:0 0 10px rgba(123,216,143,.3) !important}
  /* Cargo wrap acts as a sell target when a cargo/inventory item is dragged over it */
  #stStockWrap.ddOver{outline:2px dashed #ffd27a;outline-offset:-3px;background:rgba(255,210,122,.06)}
  .ftSection.ddOver{outline:2px dashed #57d1c9;outline-offset:-2px}
  /* Sell value shown directly on cargo tiles in the store */
  .ghTileSell{font-size:8px;color:#ffd27a;text-align:center;line-height:1.2}
  /* Sell All button + modal */
  .stSellAllBtn{margin-top:6px;width:100%;padding:6px 12px;border-radius:7px;border:1px solid #1c5a54;
    background:#0e1626;color:#57d1c9;font-family:inherit;font-size:11px;font-weight:700;
    cursor:pointer;letter-spacing:.5px}
  .stSellAllBtn:hover{background:#13343a}
  #sellAllModal,#lostModal{position:fixed;inset:0;z-index:200;display:flex;align-items:center;justify-content:center;
    background:rgba(2,5,12,.66);font-family:inherit}
  #sellAllModal .saCard,#lostModal .saCard{width:340px;max-width:88vw;background:rgba(6,10,22,.98);border:1px solid #1c5a54;
    border-radius:12px;padding:18px 20px;box-shadow:0 0 26px rgba(87,209,201,.28);color:#e8edf4}
  #sellAllModal h3{margin:0 0 12px;color:#57d1c9;font-size:15px;letter-spacing:.5px;font-weight:700}
  #sellAllModal .saLbl{font-size:12px;color:#9aa7b8;margin-bottom:8px}
  #sellAllModal .saGrid{display:grid;grid-template-columns:1fr 1fr;gap:8px 12px;margin-bottom:12px}
  #sellAllModal label{display:flex;align-items:center;gap:7px;font-size:12px;color:#e8edf4;cursor:pointer}
  #sellAllModal input[type=checkbox]{appearance:none;-webkit-appearance:none;width:15px;height:15px;flex:none;
    border:1px solid #2a5a54;border-radius:4px;background:#0e1626;cursor:pointer;position:relative}
  #sellAllModal input[type=checkbox]:checked{background:#57d1c9;border-color:#57d1c9}
  #sellAllModal input[type=checkbox]:checked::after{content:"";position:absolute;left:4px;top:1px;width:4px;height:8px;
    border:solid #06131a;border-width:0 2px 2px 0;transform:rotate(45deg)}
  #sellAllModal .saDiv{border-top:1px solid #1c3a44;margin:4px 0 12px}
  #sellAllModal .saOre{margin-bottom:14px}
  #sellAllModal .saBtns{display:flex;justify-content:space-between;gap:10px}
  #sellAllModal button{padding:7px 14px;border-radius:7px;border:1px solid #2a3a52;background:#16202f;
    color:#e8edf4;font-family:inherit;font-size:11px;font-weight:700;cursor:pointer;letter-spacing:.5px}
  #sellAllModal .saCancel:hover{background:#22314a}
  #sellAllModal .saConfirm{border-color:#1c5a54;color:#57d1c9}
  #sellAllModal .saConfirm:hover{background:#13343a}
  #sellAllModal .saConfirm:disabled{opacity:.45;cursor:default}
  /* Ship lost: who, where, what it cost, what was kept (player.js showLoss) */
  #lostModal{font-family:ui-monospace,Menlo,monospace} #lostModal .saCard{box-sizing:border-box}
  #lostModal h3{margin:0 0 12px;color:#ff6b6b;font-size:17px;letter-spacing:.5px}
  #lostModal p{margin:0 0 10px;font-size:14px;line-height:1.4}
  #lostModal button{width:100%;min-height:46px;margin-top:8px;border-radius:8px;border:1px solid #1c5a54;
    background:#13343a;color:#57d1c9;font-family:inherit;font-size:14px;font-weight:700}
  #lostModal button:disabled{opacity:.45}
</style>
</head>
<body>
<div id="safeT"></div><div id="safeB"></div><div id="safeL"></div><div id="safeR"></div>
<div id="stage"><canvas id="game"></canvas></div>

<!-- ===== STATION BAY · LOADOUT tab (DOM overlay; populated by GAME.renderLoadoutPanel) ===== -->
<div id="loadoutPanel">
  <div id="loHead">
    <h1>Station Bay · Loadout</h1>
    <span class="ghPill">◇ <b id="loCred">0</b> cr</span>
    <span class="ghPill">⛽ <b id="loFuel">0/0</b></span>
    <span class="ghSp"></span>
    <button class="ghTab toRoom" data-tab="room">◂ Room</button>
    <button class="ghTab on" data-tab="loadout">⚙ Loadout</button>
    <button class="ghTab" data-tab="store">☰ Store</button>
    <button class="ghTab" data-tab="fortify" style="display:none">⛨ Fortify</button>
    <button class="ghTab" data-tab="warp">⌘ Warp</button>
    <button class="ghTab" data-tab="ships">⛭ Ships</button>
    <button class="ghTab" data-tab="drones">◈ Hangar</button>
    <button class="ghTab" data-tab="fleet">▲ Fleet</button>
    <button class="ghTab" data-tab="battle" style="display:none">⚔ Matches</button>
    <button class="ghTab" data-tab="contracts">✦ Jobs</button>
    <button class="ghTab" data-tab="skills">◆ Skills</button>
    <button class="ghBtn" id="loSaveBtn">SAVE</button>
    <button class="ghBtn" id="loNewGame">MENU</button>
    <button class="ghBtn go" id="loLaunch">Launch ▸</button>
  </div>
  <div id="loBody">
    <div class="ghCol" id="loShipCol">
      <h2>Hangar Bay · <span id="loPageLbl">1 / 1</span> — your ship &amp; drones · swap hulls on the SHIPS tab</h2>
      <div id="loShipRow">
        <button class="ghBtn loArrow" id="loPrev">◀</button>
        <div id="loPortrait">
          <canvas id="loShipCanvas" width="264" height="264"></canvas>
          <div id="loShipName">—</div>
          <div id="loShipSub"></div>
          <div id="loWingDots" aria-label="Drone wing slots"></div>
          <button class="ghBtn" id="loActiveBtn">SET ACTIVE</button>
        </div>
        <button class="ghBtn loArrow" id="loNext">▶</button>
      </div>
      <!-- Equipment / skill slots — full-width 3-col grid below the portrait -->
      <div id="loSlotsGrid"></div>
    </div>
    <div class="ghCol" id="loStatsWrap">
      <h2>Ship Systems — tap a slot to see what it's doing</h2>
      <div id="loStats"></div>
    </div>
    <div class="ghCol" id="loInvWrap">
      <h2>Cargo — tap an item to fit or sell</h2>
      <div id="loInv"></div>
    </div>
  </div>
</div>
<div id="ghModal"></div>
<div id="ddGhost"></div>

<!-- ===== STATION BAY · HANGAR tab (refine ore + build drones; GAME.renderDronePanel) ===== -->
<div id="dronePanel">
  <div id="drHead">
    <h1>Station Bay · Hangar</h1>
    <span class="ghPill">◇ <b id="drCred">0</b> cr</span>
    <span class="ghSp"></span>
    <button class="ghTab toRoom" data-tab="room">◂ Room</button>
    <button class="ghTab" data-tab="loadout">⚙ Loadout</button>
    <button class="ghTab" data-tab="store">☰ Store</button>
    <button class="ghTab" data-tab="fortify" style="display:none">⛨ Fortify</button>
    <button class="ghTab" data-tab="warp">⌘ Warp</button>
    <button class="ghTab" data-tab="ships">⛭ Ships</button>
    <button class="ghTab on" data-tab="drones">◈ Hangar</button>
    <button class="ghTab" data-tab="fleet">▲ Fleet</button>
    <button class="ghTab" data-tab="battle" style="display:none">⚔ Matches</button>
    <button class="ghTab" data-tab="contracts">✦ Jobs</button>
    <button class="ghTab" data-tab="skills">◆ Skills</button>
    <button class="ghBtn go" id="drUndock">Launch ▸</button>
  </div>
  <div id="drBody">
    <div class="ghCol">
      <h2>Refine Ore — 2 ore → 1 bar · odd ore stays raw</h2>
      <div class="drRow" id="drOres"></div>
      <div class="drRow" style="margin-top:8px">
        <button class="ghBtn go" id="drRefine">⚒ Refine All</button>
        <span class="drRow" id="drBars"></span>
      </div>
    </div>
    <div class="ghCol">
      <h2>Drone Works — build companions · <span id="drCap">owned 0/6</span></h2>
      <div id="drTiers"></div>
      <div class="drRow" style="margin-top:10px">
        <span class="ghSp"></span>
        <button class="ghBtn go" id="drBuild">⚒ BUILD</button>
      </div>
    </div>
    <div class="ghCol">
      <h2>Your Drones — modules edited in LOADOUT · salvage returns 50% parts + fitted modules</h2>
      <div id="drList"></div>
    </div>
  </div>
</div>

<!-- ===== STATION BAY · FLEET tab (drone role assignment; GAME.renderFleetPanel) ===== -->
<div id="fleetPanel">
  <div id="ftHead">
    <h1>Station Bay · Fleet Command</h1>
    <span class="ghPill">◇ <b id="ftCred">0</b> cr</span>
    <span class="ghSp"></span>
    <button class="ghTab toRoom" data-tab="room">◂ Room</button>
    <button class="ghTab" data-tab="loadout">⚙ Loadout</button>
    <button class="ghTab" data-tab="store">☰ Store</button>
    <button class="ghTab" data-tab="warp">⌘ Warp</button>
    <button class="ghTab" data-tab="ships">⛭ Ships</button>
    <button class="ghTab" data-tab="drones">◈ Hangar</button>
    <button class="ghTab on" data-tab="fleet">▲ Fleet</button>
    <button class="ghTab" data-tab="battle" style="display:none">⚔ Matches</button>
    <button class="ghTab" data-tab="contracts">✦ Jobs</button>
    <button class="ghTab" data-tab="skills">◆ Skills</button>
    <button class="ghBtn go" id="ftLaunch">Launch ▸</button>
  </div>
  <div id="ftBody">
    <div class="ghCol">
      <h2>Wing Status</h2>
      <div id="ftSummary">—</div>
    </div>
    <div class="ghCol" id="ftListWrap">
      <h2>Drones — drag between wing and hangar · buttons still work</h2>
      <div id="ftSections">
        <div class="ftSection" id="ftWingSec" data-drop="escort">
          <div class="ftSecHead">Wing · <span id="ftWingCount">0/1</span></div>
          <div class="ftSecHint">On your ship — drag here from the hangar (or use JOIN WING)</div>
          <div id="ftWingList" class="ftDropList"></div>
        </div>
        <div class="ftSection" id="ftHangarSec" data-drop="hangar">
          <div class="ftSecHead">Hangar Bay · <span id="ftHangarCount">0</span></div>
          <div class="ftSecHint">Idle bay drones — drag to the wing · trade / claim stay here (not draggable)</div>
          <div id="ftHangarList" class="ftDropList"></div>
        </div>
      </div>
    </div>
    <div class="ghCol" id="ftConvoyWrap">
      <h2>Trade Convoy — send hangar drones for payout</h2>
      <div id="ftConvoy"></div>
    </div>
  </div>
</div>

<!-- ===== BATTLE MODE hub / match browser (game/battle_ui.js) ===== -->
<div id="battlePanel">
  <div id="loHead">
    <h1 id="btTitle">Battle Hub</h1>
    <span class="ghSp"></span>
    <button class="ghTab" data-tab="loadout">⚙ Loadout</button>
    <button class="ghTab" data-tab="store">☰ Store</button>
    <button class="ghTab" data-tab="ships">⛭ Ships</button>
    <button class="ghTab" data-tab="drones">◈ Hangar</button>
    <button class="ghTab" data-tab="fleet">▲ Fleet</button>
    <button class="ghTab on" data-tab="battle">⚔ Matches</button>
    <button class="ghBtn" id="btExit">TITLE</button>
    <button class="ghBtn go" id="btUndock">Close ▸</button>
  </div>
  <div id="btBody"></div>
</div>

<!-- ===== STATION BAY · CONTRACTS tab (DOM overlay; populated by GAME.renderContractsPanel) ===== -->
<div id="contractsPanel">
  <div id="ctHead">
    <h1>Station Bay · Work</h1>
    <span class="ghPill">◇ <b id="ctCred">0</b> cr</span>
    <span class="ghSp"></span>
    <button class="ghTab toRoom" data-tab="room">◂ Room</button>
    <button class="ghTab" data-tab="loadout">⚙ Loadout</button>
    <button class="ghTab" data-tab="store">☰ Store</button>
    <button class="ghTab" data-tab="warp">⌘ Warp</button>
    <button class="ghTab" data-tab="ships">⛭ Ships</button>
    <button class="ghTab" data-tab="drones">◈ Hangar</button>
    <button class="ghTab" data-tab="fleet">▲ Fleet</button>
    <button class="ghTab on" data-tab="contracts">✦ Jobs</button>
    <button class="ghTab" data-tab="skills">◆ Skills</button>
    <button class="ghBtn go" id="ctLaunch">Launch ▸</button>
  </div>
  <div id="ctBody">
    <div class="ghCol">
      <h2>Bay lounge — talk to people for work</h2>
      <div id="ctLounge"></div>
    </div>
    <div class="ghCol" id="ctDetailWrap">
      <div id="ctDetail"></div>
    </div>
    <div class="ghCol" id="ctWorkWrap">
      <div id="ctWork"></div>
    </div>
    <!-- legacy nodes kept for DOM cache fallbacks (hidden in lounge mode) -->
    <div class="ghCol" id="qsHeldWrap" style="display:none"><div id="qsHeld"></div></div>
    <div class="ghCol" id="qsListWrap" style="display:none"><div id="qsList"></div></div>
    <div class="ghCol" id="ctActiveWrap" style="display:none"><div id="ctActive"></div></div>
    <div class="ghCol" id="ctListWrap" style="display:none"><div id="ctList"></div></div>
  </div>
</div>

<!-- ===== STATION BAY · STORE tab (DOM overlay; populated by GAME.renderStorePanel) ===== -->
<div id="storePanel">
  <div id="stHead">
    <h1>Station Bay · Store</h1>
    <span class="ghPill">◇ <b id="stCred">0</b> cr</span>
    <span class="ghSp"></span>
    <button class="ghTab toRoom" data-tab="room">◂ Room</button>
    <button class="ghTab" data-tab="loadout">⚙ Loadout</button>
    <button class="ghTab on" data-tab="store">☰ Store</button>
    <button class="ghTab" data-tab="fortify" style="display:none">⛨ Fortify</button>
    <button class="ghTab" data-tab="warp">⌘ Warp</button>
    <button class="ghTab" data-tab="ships">⛭ Ships</button>
    <button class="ghTab" data-tab="drones">◈ Hangar</button>
    <button class="ghTab" data-tab="fleet">▲ Fleet</button>
    <button class="ghTab" data-tab="battle" style="display:none">⚔ Matches</button>
    <button class="ghTab" data-tab="contracts">✦ Jobs</button>
    <button class="ghTab" data-tab="skills">◆ Skills</button>
    <button class="ghBtn go" id="stLaunch">Launch ▸</button>
  </div>
  <div id="stBody">
    <div class="ghCol" id="stStockWrap">
      <h2 id="stStockHead">Station Stock</h2>
      <div id="stStock"></div>
    </div>
    <div class="ghCol" id="stCargoWrap">
      <h2>Your Cargo — drag an item up to the FOR SALE card to sell</h2>
      <div id="stCargo"></div>
      <button id="stSellAllBtn" class="stSellAllBtn">Sell All…</button>
    </div>
  </div>
</div>

<!-- ===== STATION BAY · WARP tab (DOM overlay; populated by GAME.renderWarpPanel) ===== -->
<div id="warpPanel">
  <div id="wpHead">
    <h1>Station Bay · Warp Network</h1>
    <span class="ghPill">◇ <b id="wpCred">0</b> cr</span>
    <span class="ghSp"></span>
    <button class="ghTab toRoom" data-tab="room">◂ Room</button>
    <button class="ghTab" data-tab="loadout">⚙ Loadout</button>
    <button class="ghTab" data-tab="store">☰ Store</button>
    <button class="ghTab on" data-tab="warp">⌘ Warp</button>
    <button class="ghTab" data-tab="ships">⛭ Ships</button>
    <button class="ghTab" data-tab="drones">◈ Hangar</button>
    <button class="ghTab" data-tab="fleet">▲ Fleet</button>
    <button class="ghTab" data-tab="contracts">✦ Jobs</button>
    <button class="ghTab" data-tab="skills">◆ Skills</button>
    <button class="ghBtn go" id="wpLaunch">Launch ▸</button>
  </div>
  <div id="wpBody">
    <div class="ghCol" id="wpListWrap">
      <h2 id="wpListHead">Warp Destinations</h2>
      <div id="wpList"></div>
      <div class="wpProgress" id="wpProgress"></div>
    </div>
  </div>
</div>

<!-- ===== STATION BAY · SHIPS tab (ship market; GAME.renderShipsPanel) ===== -->
<div id="shipsPanel">
  <div id="spHead">
    <h1>Station Bay · Ship Market</h1>
    <span class="ghPill">◇ <b id="spCred">0</b> cr</span>
    <span class="ghSp"></span>
    <button class="ghTab toRoom" data-tab="room">◂ Room</button>
    <button class="ghTab" data-tab="loadout">⚙ Loadout</button>
    <button class="ghTab" data-tab="store">☰ Store</button>
    <button class="ghTab" data-tab="warp">⌘ Warp</button>
    <button class="ghTab on" data-tab="ships">⛭ Ships</button>
    <button class="ghTab" data-tab="drones">◈ Hangar</button>
    <button class="ghTab" data-tab="fleet">▲ Fleet</button>
    <button class="ghTab" data-tab="battle" style="display:none">⚔ Matches</button>
    <button class="ghTab" data-tab="contracts">✦ Jobs</button>
    <button class="ghTab" data-tab="skills">◆ Skills</button>
    <button class="ghBtn go" id="spLaunch">Launch ▸</button>
  </div>
  <div id="spBody">
    <div class="ghCol" id="spShowroom">
      <h2>Shipyard · <span id="spPageLbl">1 / 1</span> · <span id="spLineTag"></span> — your modules transfer on upgrade</h2>
      <div id="spShipRow">
        <button class="ghBtn loArrow" id="spPrev">◀</button>
        <div id="spPortrait">
          <canvas id="spShipCanvas" width="540" height="310"></canvas>
          <div id="spShipName">—</div>
          <div id="spShipSub"></div>
        </div>
        <button class="ghBtn loArrow" id="spNext">▶</button>
      </div>
      <div id="spSpecs"></div>
      <div id="spStats"></div>
      <div id="spBuyRow"></div>
    </div>
  </div>
</div>

<!-- ===== STATION BAY · SKILLS tab (skill tree; populated by GAME.renderSkillsPanel) ===== -->
<div id="skillsPanel">
  <div id="skHead">
    <h1>Station Bay · Skills</h1>
    <span class="ghPill">✦ Lv <b id="skLevel">1</b></span>
    <div id="skXpWrap"><div id="skXpFill"></div></div>
    <span class="ghPill">XP <b id="skXp">0/0</b></span>
    <span class="ghPill" id="skPtsPill">◆ <b id="skPts">0</b> pts</span>
    <span class="ghSp"></span>
    <button class="ghTab toRoom" data-tab="room">◂ Room</button>
    <button class="ghTab" data-tab="loadout">⚙ Loadout</button>
    <button class="ghTab" data-tab="store">☰ Store</button>
    <button class="ghTab" data-tab="warp">⌘ Warp</button>
    <button class="ghTab" data-tab="ships">⛭ Ships</button>
    <button class="ghTab" data-tab="drones">◈ Hangar</button>
    <button class="ghTab" data-tab="fleet">▲ Fleet</button>
    <button class="ghTab" data-tab="contracts">✦ Jobs</button>
    <button class="ghTab on" data-tab="skills">◆ Skills</button>
    <button class="ghBtn" id="skRespec" style="border-color:#5a4a2a;color:#ffd27a">Respec ✦ 10000cr</button>
    <button class="ghBtn go" id="skLaunch">Launch ▸</button>
  </div>
  <div id="skBody"></div>
</div>

<!-- ===== OUTPOST · FORTIFY tab (DOM overlay; populated by GAME.renderFortifyPanel) ===== -->
<div id="fortifyPanel">
  <div id="foHead">
    <h1>Outpost · Fortify</h1>
    <span class="ghPill" id="foName" style="color:#22cccc"></span>
    <span class="ghPill">◇ <b id="foCred">0</b> cr</span>
    <span class="ghSp"></span>
    <button class="ghTab" data-tab="loadout">⚙ Loadout</button>
    <button class="ghTab" data-tab="store">☰ Store</button>
    <button class="ghTab on" data-tab="fortify">⛨ Fortify</button>
    <button class="ghTab" data-tab="drones">◈ Hangar</button>
    <button class="ghBtn go" id="foLaunch">Launch ▸</button>
  </div>
  <div id="foBody">
    <div class="ghCol">
      <h2>Module Slots — 4 hardpoints reinforce shields, armor, hull &amp; turret</h2>
      <div id="foSlots"></div>
      <div id="foStats"></div>
    </div>
    <div class="ghCol">
      <h2>Stationed Drones — 3 berths · launch when enemies close within 800u</h2>
      <div id="foDrones"></div>
    </div>
    <div class="ghCol" id="foInvWrap">
      <h2>Cargo — tap an item to fit or sell</h2>
      <div id="foInv"></div>
    </div>
  </div>
</div>

<!-- ===== TUTORIAL coach mark (first-run contextual tips; GAME.renderTutorialDOM) ===== -->
<div id="tutPanel">
  <div id="tutArrow"></div>
  <div id="tutTag"></div>
  <div id="tutText"></div>
  <div id="tutBtns">
    <button class="ghBtn" id="tutSkip">SKIP</button>
    <button class="ghBtn go" id="tutNext">NEXT ▸</button>
  </div>
</div>

<!-- ===== OPENING scene (intro cutscene; GAME.showOpeningScene on a brand-new game) ===== -->
<div id="openingScene"><img id="openingSceneImg" alt=""></div>

<!-- ===== VISUAL NOVEL overlay (faction story prologues; GAME.vnStart in game/visual_novel.js) ===== -->
<div id="vnPanel">
  <div id="vnBg"></div><div id="vnBgFade"></div>
  <div id="vnChar"></div>
  <div id="vnBox">
    <div id="vnSpeaker"></div>
    <div id="vnText"></div>
    <div id="vnChoices"></div>
    <div id="vnHint">&#9660;</div>
  </div>
  <button id="vnSkip">SKIP &#9656;&#9656;</button>
</div>

<!-- ===== TITLE screen (boot landing; game/title.js drives the pages + cards) ===== -->
<div id="titlePanel">
  <div id="titleBox">
    <div id="titleLogo">SPACE HAULER</div>
    <div id="titleSub">HAUL &middot; FIGHT &middot; CONQUER THE PIE</div>
    <div class="titlePage" id="titleHome">
      <button class="ghBtn go" id="titleNew">NEW GAME</button>
      <button class="ghBtn" id="titleLoad">LOAD GAME</button>
      <button class="ghBtn" id="titleBattle">BATTLE</button>
    </div>
    <div class="titlePage" id="titleBattlePick" style="display:none">
      <div class="titleHead">BATTLE MODE</div>
      <div class="titleHint" style="margin-bottom:10px;font-size:10px;color:#7f8ea6;letter-spacing:1px">SANDBOX = FREE-BUILD &middot; CAREER = LADDER SNAPSHOT</div>
      <button class="ghBtn go" id="titleBattleSandbox">SANDBOX</button>
      <button class="ghBtn" id="titleBattleCareer">CAREER (LADDER)</button>
      <button class="ghBtn" id="titleBattleBack">&#9666; BACK</button>
    </div>
    <div class="titlePage" id="titleFactions" style="display:none">
      <div class="titleHead">CHOOSE YOUR FACTION</div>
      <div id="titleFactionRow"></div>
      <button class="ghBtn" id="titleFacBack">&#9666; BACK</button>
    </div>
    <div class="titlePage" id="titlePortraits" style="display:none">
      <div class="titleHead">CHOOSE YOUR PILOT</div>
      <div class="titleHint" style="margin-bottom:4px;font-size:10px;color:#7f8ea6;letter-spacing:1px">FACE PICKS GENDER &amp; SPECIES &middot; 12 OPTIONS</div>
      <div id="titlePortraitRow"></div>
      <button class="ghBtn" id="titlePortBack">&#9666; BACK</button>
    </div>
    <div class="titlePage" id="titleSlots" style="display:none">
      <div class="titleHead" id="titleSlotsHead">LOAD GAME</div>
      <div id="titleSlotRow"></div>
      <button class="ghBtn" id="titleSlotBack">&#9666; BACK</button>
    </div>
    <nav id="titleLegal">
      <a href="https://erikware.github.io/space_hauler/privacy.html" target="_blank" rel="noopener noreferrer">Privacy</a>
      &middot;
      <a href="https://erikware.github.io/space_hauler/terms.html" target="_blank" rel="noopener noreferrer">Terms</a>
      &middot;
      <a href="https://erikware.github.io/space_hauler/eula.html" target="_blank" rel="noopener noreferrer">EULA</a>
      &middot;
      <a href="https://erikware.github.io/space_hauler/support.html" target="_blank" rel="noopener noreferrer">Support</a>
    </nav>
  </div>
</div>

<!-- ===== RADIO LOG expand (scrollable history; GAME.openRadioLog) ===== -->
<div id="radioLogPanel">
  <div id="radioLogBox">
    <div id="radioLogHead">
      <h2>◎ COCKPIT RADIO</h2>
      <span id="radioLogCh">ALL</span>
      <button type="button" class="ghBtn" id="radioLogClose">CLOSE</button>
    </div>
    <div id="radioLogBody"></div>
  </div>
</div>

<!-- ===== VICTORY overlay (all 10 political regions player-controlled; GAME.renderVictoryPanel) ===== -->
<div id="victoryPanel">
  <div id="vicBox">
    <div id="vicTitle">⬡ EMPIRE ESTABLISHED ⬡</div>
    <div id="vicSub">You have united the solar system under your banner.<br>All factions have fallen. The void is yours.</div>
    <div id="vicStats"></div>
    <div id="vicBtns">
      <button class="ghBtn go" id="vicContinue">CONTINUE EXPLORING</button>
      <button class="ghBtn" id="vicNewGame">NEW GAME</button>
    </div>
  </div>
</div>

<script>
"use strict";
/*=== HARNESS:CODE:BEGIN ===*/
"""

TAIL = """</script>
</body>
</html>
"""


def read(path):
    with open(path, "r", encoding="utf-8") as f:
        return f.read().rstrip() + "\n"


def build():
    parts = [HEAD]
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
    parts.append(TAIL)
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
