/*=== HARNESS:CONFIG =========================================================*/
// Space Hauler v4 — CONFIG, constants, world sizing, engine helpers, sprite
// framework. Everything below this point is game-side glue; the nine Forge
// modules are inlined ABOVE (see HARNESS:MODULES) and are referenced here by
// their globals (ForgeItemSystem, ForgeEquipment, ForgeHUD, ForgeWorld,
// ForgeStore, ForgeCombat, ForgeFaction, ForgeNPC). The item catalogue is game
// content in src/content/catalog.js, injected via ForgeItemSystem.loadDB().
const HEADLESS = !!globalThis.__HARNESS_HEADLESS__;
let DEBUG = !HEADLESS && typeof location !== "undefined" && location.hash.includes("debug");
const TAU = 6.283185307179586;

// The one faction colour table (map, outposts, title, ships). Cyan is only the player's own.
const FACTION_COL = { vex: "#ff5060", krag: "#ffb040", nox: "#b06cff", player: "#22cccc", pirate: "#6a7380" };

const CONFIG = {
  // Dev: when true (or when DEBUG is toggled on with G / #debug), held quests
  // can be turned in without completing objectives so you can skip ahead to
  // the rung you want to play-test. Production: leave false and DEBUG off.
  debugQuestSkip: false,
  W: 390, H: 700,
  // ---- dual engine (kept from v3) ----
  //   CONSTANT: hold = accelerate toward click, burn fuel/sec
  //   BURST:    hold = charge, release = one impulse toward it
  thrustFuelRate: 5, chargeTime: 2.5, burstCost: 12,
  dragFree: 0.994, dragTow: 0.985,     // velocity ×/frame @60fps (overridden by nebula)
  // Dry-tank: slow solar trickle only (never a hard softlock) — NOT enough to
  // keep thrusters alive. Engines stay dead until fuel recovers past fuelOutRecover
  // (must be ≤ solarMax so the trickle can eventually restart the engines).
  solarRegen: 0.45, solarMax: 10,
  fuelOutRecover: 8,                   // absolute fuel needed to clear fuelOut
  // Brownout: below this fraction of fuelMax, guns track poorly and skills can
  // fail to fire (shared-pool drama before full fuelOut).
  fuelBrownoutFrac: 0.12,
  fuelBrownoutSkillFail: 0.38,         // chance an active skill fizzles on fire
  fuelBrownoutHitPenalty: 0.18,       // subtract from hit chance while brownout
  fuelBrownoutThrustMul: 0.72,        // engines limp
  fuelOutDrag: 0.972,                  // heavier coast drag while engines are dead
  accel: 1100, impulse: 560,           // base magnitudes; scaled by derived.thrust/100
  // Tap-to-fly (mobile-friendly): rocket icon toggles; tap sets a world waypoint.
  // Ship burns at thrustPower toward the point, then coasts when it arrives.
  tapFlyArrive: 52,                    // world units — engines cut when this close
  tapFlyOvershoot: 140,                // also cut if we pass the point within this band
  // ---- hull / physics ----
  shipR: 16, shipMass: 2, invulnT: 0.8, flashT: 0.3, dockHeal: 8, junkMass: 0.4,
  // ---- tractor / tow ----
  leashBase: 48, leashStep: 40, towPull: 0.30, towBodyDrag: 0.86,
  tapPickR: 30, towK: 0.50, baseTows: 3,
  // ---- economy / progression ----
  fuelPerCredit: 2.5, rationFuel: 30, dockR: 160,
  junkFuel: 50,                      // siphoned per junk floater turned in at a dock
  // Station action row (DOCK / FUEL / WARP) appears together at this range.
  // Actual berth latch still uses dockR; UI is unified so warp is not early.
  stationActionR: 200,
  defeatPenalty: 100,
  equipSlots: 12,                    // MAX rack (4 guns + 8 systems). Per-hull weaponSlots/systemSlots are smaller.
  // ---- HULL registry (multi-ship) ------------------------------------------
  // Each hull is a full base stat block (ForgeEquipment.getActiveStats input;
  // 3-layer health: shield regens after shieldDelay, armor repairs only via
  // fuel-cost modules, hull is FIXED per hull — stronger hulls are better
  // SHIPS, never modules).
  //
  // PROGRESSION (slots drive capability):
  //   weaponSlots — TOP row hardpoints (guns only). 2 → 4.
  //   systemSlots — BOTTOM rows (skills + non-guns). 3 → 8 (Albion kit depth).
  //   equipSlots  — weaponSlots + systemSlots (save / rack length).
  //   escortSlots — drone wing that flies with you (1 → 6). Hangar can still own
  //                 up to DRONES.ownedMax; only escortSlots leave the bay in combat.
  // Starter teaches a small kit (2 guns / 3 systems / 1 drone). MK III lines
  // push 5–8 utility slots; Nox Eclipse keeps the 6-drone crown deck.
  //
  // cost:null = starter; buyable hulls at SHIPS market. unlock = outposts OR
  // maxDangerReached (either condition). Four LINES (shipLines carousel):
  //   hauler — freighter progression (balanced)
  //   krag   — armor brawlers + mid wing
  //   vex    — gun platforms + mid wing
  //   nox    — tank carriers + largest wing
  // baseShip.mass feeds ship↔rock/junk collision; faction hulls may cost exotic ore.
  hulls: {
    // ---- HAULER LINE ----
    vulture: {
      name: "Vulture Tug", tier: "STARTER", line: "hauler",
      desc: "starter tug — 2 guns, 3 systems, one drone hardpoint. Learn the lanes before you buy a deck.",
      cost: null, baseTows: 2, weaponSlots: 2, systemSlots: 3, equipSlots: 5, escortSlots: 1,
      baseShip: {
        shieldMax: 1100, shieldRegen: 55, shieldDelay: 3.2,
        armorMax: 900, armorRepair: 0,
        hullMax: 700,
        res: { shield: 0, armor: 0.12, hull: 0 },
        fuelMax: 1200, solarRegen: 1.8,
        thrust: 105, turnSpeed: 105,
        scanRange: 850,
        tractorRange: 550, tractorStr: 0.9,
        fuelCostK: 1,
        weaponDmg: 8, fireRate: 1, weaponRange: 0,
        mass: 1.8,
      },
    },
    atlas: {
      name: "Atlas Freighter", tier: "MID-TIER", line: "hauler",
      desc: "workhorse freighter — 2 guns + 5 systems, two-drone wing, big tows.",
      cost: { credits: 45000 }, baseTows: 4, weaponSlots: 2, systemSlots: 5, equipSlots: 7, escortSlots: 2,
      unlock: { outposts: 2, danger: 3 },
      baseShip: {
        shieldMax: 1900, shieldRegen: 75, shieldDelay: 3.0,
        armorMax: 1700, armorRepair: 0,
        hullMax: 1400,
        res: { shield: 0, armor: 0.20, hull: 0 },
        fuelMax: 1600, solarRegen: 2.4,
        thrust: 92, turnSpeed: 92,
        scanRange: 1000,
        tractorRange: 700, tractorStr: 1.4,
        fuelCostK: 1,
        weaponDmg: 11, fireRate: 1,
        mass: 3.2,
      },
    },
    aegis: {
      name: "Aegis Warhauler", tier: "HEAVY", line: "hauler",
      desc: "null-sec hauler — 3 guns + 5 systems, four-drone wing. Can push high ranks.",
      cost: { credits: 220000 }, baseTows: 4, weaponSlots: 3, systemSlots: 5, equipSlots: 8, escortSlots: 4,
      unlock: { outposts: 8, danger: 6 },
      baseShip: {
        shieldMax: 3000, shieldRegen: 100, shieldDelay: 2.5,
        armorMax: 2800, armorRepair: 1,
        hullMax: 2200,
        res: { shield: 0.08, armor: 0.28, hull: 0.05 },
        fuelMax: 1700, solarRegen: 2.4,
        thrust: 118, turnSpeed: 112,
        scanRange: 1150,
        tractorRange: 650, tractorStr: 1.3,
        fuelCostK: 1,
        weaponDmg: 15, fireRate: 1.05,
        mass: 4.5,
      },
    },
    // ---- KRAG battlecruisers (armor + mass; wing grows with tier) ----
    krag_ironclad: {
      name: "Krag Ironclad", tier: "BC MK I", line: "krag",
      desc: "riveted brawler — 2 guns + 3 systems, one wing drone. Armor first.",
      cost: { credits: 35000 }, baseTows: 3, weaponSlots: 2, systemSlots: 3, equipSlots: 5, escortSlots: 1,
      unlock: { outposts: 2, danger: 3 },
      baseShip: {
        shieldMax: 1500, shieldRegen: 65, shieldDelay: 3.2,
        armorMax: 2600, armorRepair: 0,
        hullMax: 1600,
        res: { shield: 0, armor: 0.32, hull: 0 },
        fuelMax: 1600, solarRegen: 2.2,
        thrust: 95, turnSpeed: 85,
        scanRange: 950,
        tractorRange: 650, tractorStr: 1.2,
        fuelCostK: 1,
        weaponDmg: 13, fireRate: 1,
        mass: 4.2,
      },
    },
    krag_warbarge: {
      name: "Krag Warbarge", tier: "BC MK II", line: "krag",
      desc: "rolling fortress — 2 guns + 5 systems, three-drone wing. Hauls and holds.",
      cost: { credits: 120000, ore: { iridium: 4 } }, baseTows: 4, weaponSlots: 2, systemSlots: 5, equipSlots: 7, escortSlots: 3,
      unlock: { outposts: 5, danger: 5 },
      baseShip: {
        shieldMax: 2100, shieldRegen: 80, shieldDelay: 3.0,
        armorMax: 3600, armorRepair: 1,
        hullMax: 2300,
        res: { shield: 0.02, armor: 0.38, hull: 0.06 },
        fuelMax: 1750, solarRegen: 2.5,
        thrust: 100, turnSpeed: 90,
        scanRange: 1000,
        tractorRange: 720, tractorStr: 1.45,
        fuelCostK: 1,
        weaponDmg: 16, fireRate: 1,
        mass: 6.5,
      },
    },
    krag_dreadnought: {
      name: "Krag Dreadnought", tier: "BC MK III", line: "krag",
      desc: "flying fortress — 3 guns + 5 systems, four-drone wing. Endgame armor path.",
      cost: { credits: 280000, ore: { iridium: 8, cryonite: 4 } }, baseTows: 5, weaponSlots: 3, systemSlots: 5, equipSlots: 8, escortSlots: 4,
      unlock: { outposts: 10, danger: 7 },
      baseShip: {
        shieldMax: 3000, shieldRegen: 95, shieldDelay: 2.8,
        armorMax: 5200, armorRepair: 3,
        hullMax: 3200,
        res: { shield: 0.08, armor: 0.45, hull: 0.12 },
        fuelMax: 1900, solarRegen: 2.8,
        thrust: 108, turnSpeed: 95,
        scanRange: 1100,
        tractorRange: 780, tractorStr: 1.7,
        fuelCostK: 1,
        weaponDmg: 20, fireRate: 1.05,
        mass: 9,
      },
    },
    // ---- VEX destroyers (guns + speed; wing grows with tier) ----
    vex_lance: {
      name: "Vex Lance", tier: "DD MK I", line: "vex",
      desc: "knife destroyer — 2 guns + 3 systems, one wing drone. First to the fight.",
      cost: { credits: 70000 }, baseTows: 3, weaponSlots: 2, systemSlots: 3, equipSlots: 5, escortSlots: 1,
      unlock: { outposts: 3, danger: 4 },
      baseShip: {
        shieldMax: 2100, shieldRegen: 90, shieldDelay: 2.7,
        armorMax: 1500, armorRepair: 0,
        hullMax: 1250,
        res: { shield: 0.06, armor: 0.18, hull: 0 },
        fuelMax: 1500, solarRegen: 2,
        thrust: 135, turnSpeed: 128,
        scanRange: 1250,
        tractorRange: 600, tractorStr: 1,
        fuelCostK: 1,
        weaponDmg: 18, fireRate: 1.2,
        mass: 3.4,
      },
    },
    vex_saber: {
      name: "Vex Saber", tier: "DD MK II", line: "vex",
      desc: "twin spinals — 3 guns + 5 systems, three-drone wing. Executioner's mid-tier.",
      cost: { credits: 230000, ore: { iridium: 5, cryonite: 3 } }, baseTows: 3, weaponSlots: 3, systemSlots: 5, equipSlots: 8, escortSlots: 3,
      unlock: { outposts: 8, danger: 6 },
      baseShip: {
        shieldMax: 3000, shieldRegen: 105, shieldDelay: 2.5,
        armorMax: 2100, armorRepair: 0,
        hullMax: 1750,
        res: { shield: 0.12, armor: 0.24, hull: 0 },
        fuelMax: 1650, solarRegen: 2.3,
        thrust: 145, turnSpeed: 132,
        scanRange: 1350,
        tractorRange: 620, tractorStr: 1.1,
        fuelCostK: 1,
        weaponDmg: 24, fireRate: 1.3,
        mass: 5.2,
      },
    },
    vex_executor: {
      name: "Vex Executor", tier: "DD MK III", line: "vex",
      desc: "siege destroyer — 4 guns + 5 systems, four-drone wing. Glass-cannon endgame.",
      cost: { credits: 550000, ore: { cryonite: 7, solarite: 4 } }, baseTows: 4, weaponSlots: 4, systemSlots: 5, equipSlots: 9, escortSlots: 4,
      unlock: { outposts: 13, danger: 8 },
      baseShip: {
        shieldMax: 4000, shieldRegen: 125, shieldDelay: 2.3,
        armorMax: 2600, armorRepair: 0,
        hullMax: 2100,
        res: { shield: 0.16, armor: 0.28, hull: 0.05 },
        fuelMax: 1750, solarRegen: 2.5,
        thrust: 155, turnSpeed: 138,
        scanRange: 1500,
        tractorRange: 660, tractorStr: 1.2,
        fuelCostK: 1,
        weaponDmg: 32, fireRate: 1.4,
        mass: 7.2,
      },
    },
    // ---- NOX carriers (tank + largest wing; soft main guns) ----
    nox_veil: {
      name: "Nox Veil", tier: "CV MK I", line: "nox",
      desc: "escort carrier — 1 gun + 5 systems, three-drone wing. Tank-and-wing pattern.",
      cost: { credits: 160000, ore: { iridium: 5 } }, baseTows: 4, weaponSlots: 1, systemSlots: 5, equipSlots: 6, escortSlots: 3,
      unlock: { outposts: 5, danger: 5 },
      baseShip: {
        shieldMax: 3600, shieldRegen: 115, shieldDelay: 2.4,
        armorMax: 2500, armorRepair: 1,
        hullMax: 2300,
        res: { shield: 0.14, armor: 0.24, hull: 0.05 },
        fuelMax: 1850, solarRegen: 2.9,
        thrust: 105, turnSpeed: 85,
        scanRange: 1450,
        tractorRange: 720, tractorStr: 1.35,
        fuelCostK: 1,
        weaponDmg: 9, fireRate: 0.9,
        mass: 7.5,
      },
    },
    nox_umbra: {
      name: "Nox Umbra", tier: "CV MK II", line: "nox",
      desc: "fleet carrier — 2 guns + 6 systems, five-drone wing. High-rank siege tank.",
      cost: { credits: 400000, ore: { solarite: 5, cryonite: 5 } }, baseTows: 5, weaponSlots: 2, systemSlots: 6, equipSlots: 8, escortSlots: 5,
      unlock: { outposts: 10, danger: 7 },
      baseShip: {
        shieldMax: 5200, shieldRegen: 150, shieldDelay: 2.15,
        armorMax: 3800, armorRepair: 2,
        hullMax: 3100,
        res: { shield: 0.20, armor: 0.32, hull: 0.08 },
        fuelMax: 2100, solarRegen: 3.3,
        thrust: 108, turnSpeed: 88,
        scanRange: 1650,
        tractorRange: 760, tractorStr: 1.55,
        fuelCostK: 1,
        weaponDmg: 10, fireRate: 0.9,
        mass: 11,
      },
    },
    nox_eclipse: {
      name: "Nox Eclipse", tier: "CV MK III", line: "nox",
      desc: "cathedral supercarrier — 4 guns + 8 systems, SIX-drone wing. Crown deck.",
      cost: { credits: 850000, ore: { voidium: 5, solarite: 6 } }, baseTows: 6, weaponSlots: 4, systemSlots: 8, equipSlots: 12, escortSlots: 6,
      unlock: { outposts: 15, danger: 8 },
      baseShip: {
        shieldMax: 7200, shieldRegen: 180, shieldDelay: 1.95,
        armorMax: 5200, armorRepair: 5,
        hullMax: 4200,
        res: { shield: 0.28, armor: 0.38, hull: 0.14 },
        fuelMax: 2500, solarRegen: 4.0,
        thrust: 110, turnSpeed: 90,
        scanRange: 1900,
        tractorRange: 820, tractorStr: 1.9,
        fuelCostK: 1,
        weaponDmg: 10, fireRate: 0.85,
        mass: 15,
      },
    },
    // NPC interceptor — same sim as the player, fighter-grade. Not sold.
    npc_fighter: {
      name: "Interceptor", tier: "NPC", line: null, npc: true,
      desc: "faction interceptor — 1 gun, 1 system. Swarm hull.",
      cost: null, baseTows: 0, weaponSlots: 1, systemSlots: 1, equipSlots: 2, escortSlots: 0,
      baseShip: {
        shieldMax: 90, shieldRegen: 8, shieldDelay: 2.4,
        armorMax: 55, armorRepair: 0,
        hullMax: 45,
        res: { shield: 0, armor: 0.08, hull: 0 },
        fuelMax: 80, solarRegen: 1,
        thrust: 128, turnSpeed: 130,
        scanRange: 700,
        tractorRange: 80, tractorStr: 0.4,
        fuelCostK: 1,
        weaponDmg: 8, fireRate: 1.05,
        mass: 0.7,
      },
    },
  },
  // SHIPS-market carousel line order + labels (ships.js).
  shipLines: {
    hauler: { name: "Hauler Guild",  sub: "freighter-tug line · slots & wing scale with tier", col: "#57d1c9" },
    krag:   { name: "Krag Foundry",  sub: "battlecruisers · armor tanks + mid wing",           col: FACTION_COL.krag },
    vex:    { name: "Vex Arsenal",   sub: "destroyers · firepower + mid wing",                 col: FACTION_COL.vex },
    nox:    { name: "Nox Grove",     sub: "carriers · max wing + fortress plate (crown deck)", col: FACTION_COL.nox },
  },
  // ---- AGE-OF-SAIL combat retune (GAME.tuneCombatCatalog applies these to the
  // shared weapon catalog at load; player AND aliens draw from the same bases so
  // their DPS stays symmetric). rate ×2 + damage ×2 is DPS-NEUTRAL — same kill
  // times, but each shot is a slow, heavy, committed broadside instead of a
  // fire-and-forget stream. fuelPerShot ×2.3 puts a premium on opening fire, so
  // sustained shooting draws down the shared fuel pool you also need for the
  // shield booster and for escaping. Tune here, rebuild, re-run the TTK sim. ----
  // Broadside retune: slow cadence + heavy punch so each shot is anticipated.
  // fireRateMult > 1 lengthens cooldowns; dmgMult is raised MORE than the rate
  // stretch so a hit still feels decisive. fuelPerShotMult keeps opening fire
  // expensive (shared pool with thrust / skills). Per-weapon CDs stay independent.
  combat: { fireRateMult: 2.65, dmgMult: 3.15, fuelPerShotMult: 2.15 },
  // ---- weapon projectiles / cooldown fallbacks ----
  rockHp: (mass) => Math.round(mass * 16 + 8),
  junkHp: 14, projLife: 1.4, projR: 5, weaponCd: 0.6,
  // ---- collision broadphase (GAME.rockPairPass) ----
  collNear: 4000,   // ship-centred radius the rock pair pass considers
  collCell: 128,    // grid cell; must exceed the largest rock's diameter (~67)
  // ---- camera (pitch = foreshortened world-y) ----
  pitch: 0.82, zoom0: 1.0, zoomMin: 0.08, zoomMax: 3.0, zoomStep: 1.18, zoomLerp: 0.12,
  // ---- ORE rings (ore sells directly, separate from Forge salvage items) ----
  // n = per-station spawn count for the starting flavor patch. Only rings[0]
  // ("junk") has n>0 — main.js seeds it in a ring around EVERY station so the
  // local ForgeNPC miners have something nearby to start on. It no longer
  // refills: NOTHING in the world does, so a picked-over home system stays
  // picked over and its miners eventually idle.
  // Every other ore (n:0) is a map-only find distributed by CONFIG.oreBands
  // (distance-weighted variety) — mine it out and it's gone until you expand.
  //   INDUSTRIAL (refine→bars, drone economy): copper/silver/gold/platinum
  //   PRECIOUS   (raw-sell variety, indices 9-12): hematite/titanium/malachite/cobalt
  //   EXOTIC     (raw-sell, veins + rare map sprinkle, indices 5-8): iridium…voidium
  // Indices 0-4 are load-bearing (belt/nebula/fieldTier index CONFIG.rings by
  // position) — APPEND new ores, never reorder the first five.
  rings: [
    { r: 400,  n: 8, type: "junk",     value: 8,     mass: 1.0, col: "#8a8f98", rarity: "normal" },
    { r: 1000, n: 0, type: "copper",   value: 30,    mass: 1.4, col: "#c9784a", rarity: "normal" },
    { r: 2200, n: 0, type: "silver",   value: 90,    mass: 1.8, col: "#c8d4e0", rarity: "rare" },
    { r: 4000, n: 0, type: "gold",     value: 240,   mass: 2.4, col: "#ffd24a", rarity: "unique" },
    { r: 7000, n: 0, type: "platinum", value: 600,   mass: 3.2, col: "#7ff0e8", rarity: "elite" },
    { r: 0,    n: 0, type: "iridium",  value: 1500,  mass: 3.6, col: "#b78aff", rarity: "exotic" },
    { r: 0,    n: 0, type: "cryonite", value: 3200,  mass: 4.0, col: "#4a86ff", rarity: "exotic" },
    { r: 0,    n: 0, type: "solarite", value: 7000,  mass: 4.4, col: "#ff5a4a", rarity: "exotic" },
    { r: 0,    n: 0, type: "voidium",  value: 15000, mass: 5.0, col: "#ff4ad8", rarity: "exotic" },
    // precious variety ores — interleave the classic value tiers, own distinct hues
    { r: 0,    n: 0, type: "hematite", value: 45,    mass: 1.5, col: "#b5533a", rarity: "normal" },
    { r: 0,    n: 0, type: "titanium", value: 65,    mass: 1.6, col: "#6b7f9c", rarity: "normal" },
    { r: 0,    n: 0, type: "malachite",value: 150,   mass: 2.0, col: "#3fae72", rarity: "rare"   },
    { r: 0,    n: 0, type: "cobalt",   value: 430,   mass: 2.8, col: "#4468c8", rarity: "unique" },
  ],
  oreNames: { junk: "Slag Ore", copper: "Copper Ore", silver: "Silver Ore", gold: "Gold Ore", platinum: "Platinum Ore",
              iridium: "Iridium Ore", cryonite: "Cryonite Ore", solarite: "Solarite Ore", voidium: "Voidium Ore",
              hematite: "Hematite Ore", titanium: "Titanium Ore", malachite: "Malachite Ore", cobalt: "Cobalt Ore" },
  // Distance-weighted ore mix for ordinary fields (world/ores.js zoneOreRing).
  // Each band lists {type: weight}; deeper bands trend richer. This is what makes
  // the general map varied instead of "gold/silver/platinum everywhere". Belt +
  // nebula fields bypass this (guaranteed gold/platinum paydays).
  oreBands: [
    { maxDist: 20000, w: { junk: 12, copper: 30, hematite: 26, titanium: 18, silver: 10, malachite: 4 } },
    { maxDist: 45000, w: { copper: 8, hematite: 10, titanium: 18, silver: 24, malachite: 20, gold: 10, cobalt: 12 } },
    { maxDist: 1e9,   w: { titanium: 8, silver: 14, malachite: 20, gold: 15, cobalt: 26, platinum: 17 } },
  ],
  startCredits: 1000,              // opening purse — enough for a first module, not a free deck
  ringSpread: 60,
  // ---- solar system layout ----
  WORLD_RADIUS: 85000,
  STAR_RADIUS: 1800,
  // Fog lattice + reveal bubble (world/fog.js). The tile is deliberately much
  // finer than a region so the cleared area reads as a bubble around the ship
  // rather than a chunk of the map; fogRevealR is what you actually uncover as
  // you fly, and it wants to stay well inside the on-screen world so there is
  // always fog at the edges to push into.
  FOG_TILE: 400,
  fogRevealR: 650,
  // Three capitals share the HOME_RING, 120° apart. Inner/outer worlds sit in
  // that same sky-third at other radii — factions are not inner/mid/outer shells.
  // Which station is at which planet, and its faction: STATION_TABLE (content/stations.js).
  solarPlanets: [
    { name: "Vesper",    orbit: 12000, r: 1000, type: "cratered",   moons: 0, rings: false, angleDeg: 330 },
    { name: "Cinder",    orbit: 20000, r: 1250, type: "lava",       moons: 1, rings: false, angleDeg: 40 },
    { name: "Arix",      orbit: 52000, r: 2250, type: "tan_gas",    moons: 2, rings: true,  angleDeg: 0 },
    { name: "Dusk",      orbit: 26000, r: 1500, type: "ice",        moons: 1, rings: false, angleDeg: 85 },
    { name: "Mira",      orbit: 52000, r: 1750, type: "life",       moons: 2, rings: false, angleDeg: 120,
      moonNames: [
        { name: "Selene", landKey: "selene" },
        { name: "Mira Minor", landKey: null },
      ],
    },
    { name: "Sorn",      orbit: 64000, r: 1375, type: "desert",     moons: 1, rings: false, angleDeg: 155 },
    { name: "Halveth",   orbit: 52000, r: 2500, type: "purple_gas", moons: 3, rings: true,  angleDeg: 240 },
    { name: "Nox Prime", orbit: 78000, r: 2000, type: "dark",       moons: 1, rings: false, angleDeg: 265 },
  ],
  // Station claim = hub gravity well. Outpost claim = constellation fringe.
  // Overlapping same-faction wells merge into one nebula; gaps stay pirate void.
  factionClaimR: 30000,
  outpostClaimR: 12000,
  asteroidBelt: { innerR: 37000, outerR: 40000 },   // rock count: beltRocksMin/Max below
  factionZones: {
    vex:  { innerR: 0,     outerR: 27000 },
    krag: { innerR: 27000, outerR: 65000 },
    nox:  { innerR: 65000, outerR: 85000 },
  },
  homeGround: { beds: 48, most: 336, gold: [1500, 4000, 10000, 20000, 35000, 50000] },   // the field at home: every step lets so many beds more be dug, for so much gold (game/overworld.js)
  jumpGates: { mira: 10000, selene: 20000, dusk: 35000, sorn: 50000, cinder: 60000, vesper: 75000 },   // gold to fix the gate of each world, by the flight from Mira (game/overworld.js)
  tradeNetworkBonus: 10000,
  // ---- planets (rendering; gravity in gravZone×r; ring ore = +50%) ----
  planetGrav: 2, gravZone: 1.5, pRingIn: 1.4, pRingOut: 2.2, pRingRocks: 3,
  planetRingDotsMin: 30, planetRingDotsMax: 130,
  planetDefs: {
    cratered:    { base:"#b0a89a", mid:"#8a7f70", dark:"#4a4238", halo:"rgba(160,150,130,0.25)", ring:"#7a7060", label:"VESPER" },
    lava:        { base:"#ff9944", mid:"#cc4411", dark:"#661100", halo:"rgba(255,120,40,0.35)",  ring:"#5a4a42", label:"CINDER" },
    tan_gas:     { base:"#e8d0a0", mid:"#c4a060", dark:"#6a5030", halo:"rgba(220,190,130,0.30)", ring:"#d0c090", label:"ARIX" },
    ice:         { base:"#d8eef8", mid:"#8ec8e8", dark:"#3a6888", halo:"rgba(140,210,240,0.35)", ring:"#c8d4e0", label:"DUSK" },
    life:        { base:"#70c890", mid:"#3090a0", dark:"#184858", halo:"rgba(80,200,160,0.35)",  ring:"#60a878", label:"MIRA" },
    desert:      { base:"#d8884a", mid:"#b05820", dark:"#603010", halo:"rgba(210,130,60,0.25)",  ring:"#a07040", label:"SORN" },
    purple_gas:  { base:"#c0a0d0", mid:"#7a5898", dark:"#3a2050", halo:"rgba(180,140,220,0.30)", ring:"#b090c0", label:"HALVETH" },
    dark:        { base:"#3a3840", mid:"#222028", dark:"#0e0c14", halo:"rgba(60,50,80,0.20)",    ring:"#2a2830", label:"NOX PRIME" },
    ice_world:   { base:"#eef8fd", mid:"#9fcfe8", dark:"#3d6b8c", halo:"rgba(120,220,255,0.35)", ring:"#c8d4e0", label:"ICE WORLD" },
    fire_world:  { base:"#ffb066", mid:"#d84a20", dark:"#5a1005", halo:"rgba(255,90,50,0.30)",  ring:"#5a4a42", label:"FIRE WORLD" },
    gas_giant:   { base:"#d9b8f0", mid:"#8a5cb8", dark:"#32224e", halo:"rgba(200,160,255,0.30)", ring:"#a8d890", label:"GAS GIANT" },
  },
  // ---- inert junk floaters (→ Forge salvage items when hauled in) ----
  // World Density Pass: ~850 floaters across five zone types — planet halos,
  // orbital lane scatter, station debris fields, hotspot clusters, whole-map
  // fill. Every floater drifts 0.1–0.4 u/s. Hauling one off is permanent — none
  // of these zones respawn (world/junk.js consumeJunk); expand to find more.
  // counts −30% (2026-07-17 look/feel pass — clay sprites made the old density
  // read as clutter)
  junkPlanetHaloMin: 12, junkPlanetHaloMax: 18,
  junkHaloDistMin: 1500, junkHaloDistMax: 4000,
  junkLaneMin: 8, junkLaneMax: 14, junkLaneSpread: 2000,
  junkClusterMin: 7, junkClusterMax: 10,
  junkClusterRMin: 200, junkClusterRMax: 400, junkClusterStationGap: 1200,
  junkHotspotMin: 3, junkHotspotMax: 5,
  junkFillMin: 28, junkFillMax: 42,
  stationDebrisMin: 8, stationDebrisMax: 14,
  stationDebrisDistMin: 500, stationDebrisDistMax: 800,
  junkDriftMin: 0.1, junkDriftMax: 0.4,
  // THE WORLD IS A FINITE BUDGET. Every rock and floater is consumed for good the
  // moment anything takes it — player deposit, weapon fire, or an NPC miner
  // (world/ores.js consumeRock, world/junk.js consumeJunk). Field stock and field
  // salvage are counted per field and never regrow; both are persisted, so the
  // depletion survives a reload. Expanding into new territory is the only way to
  // find more. No exemptions — not the station junk patch, not field salvage.
  junkTypes: [   // keys match ForgeItemSystem drop_map exactly
    // r drives collision + tap radius AND draw scale (rendering.js j.r×5). Bumped
    // ~1.5× (2026-07-16) so salvage reads at the same visual weight as ore rocks
    // (rocks draw at size×54 ≈ 42–90px; junk now ≈ 55–75px) instead of tiny specks.
    { key: "junk_can",    r: 14 },
    { key: "junk_panel",  r: 15 },
    { key: "junk_crate",  r: 13 },
    { key: "junk_debris", r: 11 },
  ],
  // ---- zone rock density (World Density Pass; ~1000 rocks total) ----
  // asteroidBelt (r=37k–40k between Dusk and Mira) is the payday zone: 200–240
  // gold/platinum bonus rocks. Each planet gets a full-360° ore torus at its
  // orbital radius ±oreRingSpread; each moon a tight cluster; enemy bases a
  // scatter field; the remainder is background clusters of 3–8.
  // −30% across static zones (2026-07-17 look/feel pass): with the clay rock
  // sprites the old density read as clutter — fields should feel like finds,
  // not wallpaper.
  beltRocksMin: 100, beltRocksMax: 124,
  oreRingRocksMin: 24, oreRingRocksMax: 34, oreRingSpread: 3000,
  moonRocksMin: 4, moonRocksMax: 7, moonRockDist: 600,
  bgRocksMin: 48, bgRocksMax: 70, bgClusterMin: 3, bgClusterMax: 5,
  baseRocksMin: 10, baseRocksMax: 15, baseRockDist: 2000,
  // ---- streaming mining fields (world/fields.js) ------------------------------
  // A field is a dormant descriptor + map icon until the ship comes within
  // (field.r + fieldActivatePad); then its `stock` rocks instantiate into
  // s.rocks and drain back to the descriptor on exit. Live rock count therefore
  // tracks only the 1–4 active fields, not total world capacity (~7k rocks).
  // Mining a field rock depletes its stock permanently — there is no regen. A
  // dormant field used to refill toward cap, which made the world infinite: fly
  // away, come back, full field. Fields now only ever shrink.
  fieldActivatePad: 2200,     // activate margin beyond field radius (off-screen)
  fieldDeactivatePad: 4200,   // deactivate margin — hysteresis vs activate
  // ship within this of a field/site/outpost → identified for good. Cut from
  // 4200 when fog became the exploration feel: overflying no longer auto-reveals
  // (the || isTileExplored disjunct is gone), so you must nearly touch a thing
  // to learn what it is. A region survey only ever gives you a vague contact.
  fieldDiscoverR: 1800,
  // field radii exceed the 2000 half-sector so neighboring regions' drops
  // overlap at the edges — a continuous resource fabric, not island clusters.
  // makeFieldRock biases toward the center (fieldSpreadPow) but reaches the rim.
  fieldSpreadPow: 0.7,        // radius = r·u^pow — 0.5 uniform, higher = denser core
  fieldJunkFrac: 0.32,        // junk floaters spawned per field = frac × rock cap
  fieldBeltCount: 6,   fieldBeltR: 2400,  fieldBeltCapMin: 72, fieldBeltCapMax: 108,
  fieldRingPerPlanet: 3, fieldRingR: 2700, fieldRingCapMin: 26, fieldRingCapMax: 48,
  fieldMoonR: 900,     fieldMoonCapMin: 6, fieldMoonCapMax: 10,
  fieldBaseR: 1600,    fieldBaseCapMin: 10, fieldBaseCapMax: 16,
  fieldNebulaR: 1800,  fieldNebulaCapMin: 16, fieldNebulaCapMax: 30,
  fieldBgRMin: 2400,   fieldBgRMax: 3000, fieldBgCapMin: 12, fieldBgCapMax: 38,
  // ---- exotic ore veins (world/fields.js kind "exotic") ------------------------
  // Tight, rare pockets of the four exotic ores; the vein's whole stock is ONE
  // ore. Tier is by distance band (deeper = better), roll chance per band keeps
  // rarer ores in rarer veins. Veins never land in a station's sector, and
  // seedOutposts skips any sector holding one (region.exotic) — exotics are
  // always a trip into open space.
  exoticOres: [
    { maxDist: 32000, type: "iridium",  chance: 0.040 },
    { maxDist: 52000, type: "cryonite", chance: 0.030 },
    { maxDist: 68000, type: "solarite", chance: 0.022 },
    { maxDist: 1e9,   type: "voidium",  chance: 0.015 },
  ],
  exoticMinDist: 8000,        // keep veins out of the star's glare (cf. outposts' 6000)
  exoticFieldR: 1300, exoticCapMin: 10, exoticCapMax: 16,
  // Beyond the veins, a trace of exotic ore is salted into ORDINARY fields
  // map-wide (past exoticMinDist) — the "AHH what's that?" single-rock surprise.
  // Type follows the same distance bands as the veins (exoticRingFor). Kept low
  // so exotics stay a premium find, not a staple.
  exoticSprinkleChance: 0.0016,
  // ---- obstacle terrain bodies (world/obstacles.js) ---------------------------
  // Large, solid, non-minable planetoids scattered in open space — no ore, not
  // lockable/tappable/towable, they just have mass and get in the way. The ship
  // bounces off them (elastic circleHit); a fast ram stings (speed-scaled, invuln-
  // gated), a slow nudge is free. Seeded deterministically at world build, clear
  // of stations/planets/outposts and the home tutorial bubble; slow drift + spin.
  obstacleCount: 170,          // total bodies scattered across the disc
  obstacleMinDist: 2600,       // min spacing between bodies (no clumping)
  obstacleClearStation: 3200,  // keep clear of station centers
  obstacleClearPlanet: 2600,   // keep clear of planet surfaces (+ planet.r)
  obstacleClearOutpost: 1400,  // keep clear of outpost platforms
  obstacleClearHome: 9000,     // empty tutorial bubble around the start
  obstacleTiers: [             // radius range + spawn weight per size class
    { rMin: 90,  rMax: 160, w: 5 },     // small
    { rMin: 175, rMax: 285, w: 3 },     // medium
    { rMin: 300, rMax: 470, w: 1.4 },   // large
  ],
  obstacleMassK: 0.02,         // mass = r·r·K → very heavy, so the ship bounces off
  obstacleDriftMax: 5,         // u/s slow drift ("floatable")
  obstacleSpinMax: 0.12,       // rad/s slow tumble
  obstacleRamDmg: 8,           // base ram damage; + speed·K, capped, invuln-gated
  obstacleRamSpeedK: 0.05,     // extra ram damage per u/s of impact speed
  obstacleRamMax: 34,          // ram damage ceiling
  obstacleRamMinSpeed: 90,     // impacts slower than this do no damage (just a bump)
  siteMass: 4000,             // pieces collide as effectively immovable walls (ship bounces off)
  // ---- garrison avoidance steering (faction.js reads alien._avoid, sites.js fills it) ----
  // Enemies pursuing the player blend a perpendicular repulsion away from nearby
  // heavy-body circles so they flank around site chunks instead of grinding into
  // them. Zero footprint when _avoid is unset (all non-site combat unchanged).
  avoidPad: 150,              // avoidance influence reaches this far past a body's surface
  avoidPush: 0.35,            // small outward bias layered on the tangent so hulls aren't grazed
  guardLoseSightT: 3,         // s a garrison guard may lose sight of the player before giving up
  guardLoseSightDist: 800,    // ...and only past this range, so hugging a chunk never shakes them
  // ---- site base emplacements (game/sites.js) ---------------------------------
  // Which weapon an armed heavy body has, by theme; resource clusters stay unarmed. Its strength: content/sites.js.
  empThemeWeapon: { alien_derelict: "laser", shipwreck: "missile" },
  // Rarity gate. MOST guarded sites are just a garrison fleet — a base emplacement
  // is a depth layer, not the default, so meeting one has to feel like walking
  // into a stronghold. Odds are indexed by the wedge's danger rating (1-9): the
  // home wedges never fortify, null-sec often does. Rolled deterministically per
  // region, so a site's fortification is stable across inits and saves.
  empChanceByDanger: [0, 0, 0.02, 0.06, 0.12, 0.20, 0.30, 0.44, 0.58, 0.72],
  // ---- static sector grid + region content (world/regions.js) -----------------
  // The disc is tiled by a fixed square grid; every in-disc cell is a numbered
  // REGION guaranteed at least one resource field. Anchors (belt / planet ring /
  // moon / nebula / base / station) claim their region's field type; the rest
  // get a distance-tiered background field. Rich regions roll 2–3 fields with
  // mixed ore. sectorSize 4000 ⇒ region radius 2000; at max zoom-out (~4875u of
  // world visible) that shows 1–3 field targets, the intended navigation feel.
  // The Region Event Manager (updateRegions) tracks the ship's region + scales
  // content by quest progress. Regions and the map are STATIC (seed-deterministic).
  sectorSize: 4000,           // cell side; region "radius" = sectorSize/2
  // how far out the HUD dial carries rim-clamped markers (outposts / stations /
  // sites / survey contacts). ~5×5 regions — the dial answers "what's around
  // here", not "what have I ever found" (world/rendering.js buildMinimap).
  minimapLocalR: 10000,
  regionRich2Chance: 0.16,    // P(a plain region rolls a 2nd field)
  regionRich3Chance: 0.05,    // P(a plain region rolls a 3rd field) — very rich
  regionFieldJitter: 900,     // field center offset from region center
  regionStreamRadius: 1,      // manager window in cells around the ship (1 ⇒ 3×3)
  fieldOverviewZoom: 0.14,    // below this zoom, only landmark fields draw markers
  // ---- faction outposts + territory game (game/outposts.js) -------------------
  // Organic min-distance placement lands ~1 outpost per 5 regions. 3–5 guards
  // aggro when the player enters turret range; kill them → dock captures the outpost
  // and claims its region. Owned outposts: local full-price turn-in + up to 3
  // purchased guard drones. Hold >reclaimFreeHolds and factions send waves.
  // Live SEC rating (getDangerLevel): distance to nearest station → danger 1–9.
  // Political REGIONS.dangerLevel remains lore/frontier index for map/home picks.
  // Bands: maxDist inclusive upper edge for that level (first match wins).
  dangerDistBands: [
    { maxDist: 4000,  level: 1 },
    { maxDist: 8000,  level: 2 },
    { maxDist: 14000, level: 3 },
    { maxDist: 22000, level: 4 },
    { maxDist: 32000, level: 5 },
    { maxDist: 42000, level: 6 },
    { maxDist: 52000, level: 7 },
    { maxDist: 65000, level: 8 },
    { maxDist: 1e12,  level: 9 },
  ],
  // ---- what may spawn at danger 1..9, for every squad in the game (generateGroup, src/modules/faction.js) ----
  spawn: {
    ships:  [3, 4, 5, 6, 7, 8, 9, 10, 12],   // in a squad; also how many leave their post to follow the player at once, all squads together
    lead:   ["rare", "rare", "unique", "elite", "elite", "elite", "elite", "elite", "elite"],       // best tier of a leader
    crew:   ["normal", "rare", "rare", "unique", "unique", "elite", "elite", "elite", "elite"],     // of the others
    hull:   ["raider", "raider", "raider", "gunship", "gunship", "gunship", "gunship", "carrier", "carrier"],   // biggest class
    tricks: [0, 0, 1, 2, 3, 4, 4, 5, 6],     // ships with web, neuter or EMP in a squad
    siege:  [0, 0, 0, 0, 1, 1, 2, 2, 3],     // bombers and torpedo boats in a squad
    kinds:  { swarm: 1, escort: 1, logi: 4, tackle: 4, peer: 5, carrier: 8 },   // first danger of each kind of pack; below it a swarm comes
  },
  // ---- what is found in space (game/economy.js), backlog/v1.1.0-loot.md: few finds, good ones, and gold ----
  // Lists of nine are by danger 1 to 9. tiers: normal, rare, unique, elite in %; what a ship itself carries is DANGER.tiers.
  loot: {
    chance: { leader: 1, trick: 0.2, crew: 0.1 },   // that a destroyed ship leaves its one find; trick: it has web, neuter, bomb or the like
    bounty: { normal: 15, rare: 40, unique: 70, elite: 120 }, times: [1.7, 1.8, 3, 4.3, 6.2, 7.8, 10.5, 12.6, 16.2],   // gold for a ship by its tier, times this
    tiers: [[60, 35, 5, 0], [50, 40, 10, 0], [38, 46, 14, 2], [25, 51, 20, 4], [10, 52, 30, 8], [0, 50, 37, 13], [0, 38, 42, 20], [0, 28, 44, 28], [0, 20, 44, 36]],
    light: { find: 74, named: 150 },   // height of the light over a find in flight, px
    outpost: { gold: 120, finds: 1 }, site: { gold: 600, finds: 1 },   // the strongbox of an outpost taken, the cache of an armed site; gold times dangerLootMult; never a normal find
    // A crate towed home from a site, a wreck met on the way: up to danger `to`; gold from, to; chance of elite, else of unique, else rare; ilvl at least, or the danger.
    crate: { finds: 2, rows: [{ to: 3, gold: [180, 270], unique: 0.22, elite: 0, ilvl: 5 }, { to: 6, gold: [220, 550], unique: 0.35, elite: 0, ilvl: 6 }, { to: 9, gold: [800, 1200], unique: 0.55, elite: 0.18, ilvl: 7 }] },
    wreck: { finds: 2, rows: [{ to: 3, gold: [180, 450], unique: 0.35, elite: 0, ilvl: 6 }, { to: 6, gold: [220, 550], unique: 0.35, elite: 0, ilvl: 6 }, { to: 9, gold: [400, 1000], unique: 0.35, elite: 0, ilvl: 6 }] },
    voidGold: 1.3,                                  // times the gold of a wreck in pirate space
    // Named finds: elite modules with a knack, one thing more that they do when tapped at the right moment (KNACKS, src/modules/equipment_system.js).
    // chance: that one lies where a place was taken, on top of what else is there (of a sector: its kind, below); each lamp lit, that is each place
    // taken since the last docking, adds `more` of it, up to so many lamps. price: times that of the plain module.
    named: {
      chance: { outpost: 0.002, quiet: 0.01, site: 0.03, fortress: 0.15 }, lamps: 4, more: 0.5, price: 60, ilvl: 9, col: "#57f0ff",
      finds: {   // by the module; tag: on its button; the numbers are those of the knack
        shield_regen_module: { name: "Last Candle", tag: "LAST", says: "Tapped under 25 % shield: a third more", under: 0.25, more: 1 / 3 },
        combat_hardener: { name: "The Door", tag: "DOOR", says: "Three or more firing at you: free, and 2 s longer", foes: 3, secs: 2 },
        emp_bomb: { name: "Quiet Bell", tag: "BELL", says: "Thrown at three or more close together: keeps its charge", foes: 3, reach: 260 },
        overload_pulse: { name: "Harvest Song", tag: "SONG", says: "On a ship under half its strength: free, and 2 s longer", under: 0.5, secs: 2 },
        energy_neut: { name: "Old Debt", tag: "DEBT", says: "On a ship that is firing at you: gives back twice its fuel", back: 2 },
      },
    },
  },
  // ---- where enemies belong (updateAlienAI): units from home, seconds of play ----
  // limit: that far they follow, then they break off and fly home. wake: a player this close to their home is attacked again.
  // dead: a killed ship is missing that long, saved with the game.
  home: {
    squad:   { limit: 3500, wake: 900, dead: 1800 },   // a pack on the map, and whatever has no other place: where it was woken
    patrol:  { limit: 3000, wake: 500, dead: 600 },    // its outpost; dead: until that outpost sends the next one
    outpost: { limit: 2500, wake: 800, dead: 1800 },
    base:    { limit: 4000, wake: 1000, dead: 1800 },
    help:    { limit: 3000, wake: 2000 },              // on the way to a place of its sector that is in a fight: at home there (game/sectors.js)
    site:    { limit: 2600, wake: 1100 },              // its dead come back with the site's own waves (SITE_RESPAWN)
  },
  homePost: 450, homeHide: 900,   // u: this near counts as at home; a badly hurt ship keeps this far behind its home
  homeMend: 300,                  // s at home without a hit, from wreck to whole
  // ---- sectors: a main outpost and the outer places round it (game/sectors.js), backlog/v1.1.0-sectors.md ----
  sector: {
    outer: [2, 4], reach: 13000,   // so many outer places, at most so far from the main one
    near: 10000,                   // space belongs to the sector of the nearest outpost, if that is nearer than this
    help: 14000, calm: 30,         // a place in a fight calls those that near, each sends half of its ships; after so many seconds without a fight they go home
    // from: the lowest danger at the main outpost. squads of the usual size at it (spawn, below)
    // grade: its ships are of so many dangers more than the place itself; outer: the same for the outer places
    // lock: seconds its guards need to aim when they first see the ship, time to turn back; their platform does not fall while one of them lives
    // yard: seconds until an outer place that stands sends the main one a new ship, while that has less than one squad; none: never
    // earned once, when all of it is the player's: credits, one of three finds of that tier (the other two are paid out), and named, the chance of a named find on top
    kinds: [
      { from: 1, name: "OPEN", squads: 0, credits: 500, named: 0.02, find: "rare" },   // the garrison of any outpost
      { from: 3, name: "HELD", squads: 0, grade: -1, outer: -1, yard: 200, credits: 1500, named: 0.05, find: "unique" },
      { from: 5, name: "STRONGHOLD", squads: 2, yard: 45, lock: 3, credits: 4000, named: 0.12, find: "unique" },
      { from: 7, name: "CITADEL", squads: 3, grade: 2, yard: 60, lock: 6, credits: 12000, named: 0.3, find: "elite" },
    ],
    back: { after: 3600, warn: 240 },   // s of play: so long after it was cleared its old owner attacks one outer place, once; and how long before they are there the player hears of it
  },
  outpostMinDist: 7200,       // organic spacing (≈1-in-5 of the 1425 regions)
  outpostDockR: 110,          // turn-in / capture radius
  outpostGuardStreamR: 5200,  // materialize guards inside this ship distance
  outpostDroneMax: 3,
  outpostDroneCosts: [400, 800, 1400],
  outpostDroneHp: 120,
  reclaimFreeHolds: 3,        // own this many before factions notice
  reclaimHeavyHolds: 10,      // holdings where raids turn serious
  reclaimWaveMin: 180, reclaimWaveMax: 420,   // seconds between raids (by heat)
  reclaimResolveT: 45,        // travel time before a raid lands
  reclaimDmgPerStrength: 60,  // abstract damage per strength vs stationed drones
  // ---- outpost capture + fortify (player-owned platforms) ----
  outpostDefendR: 800,        // enemy inside this of a player outpost → stationed drones launch
  outpostModuleSlots: 4,      // FORTIFY hardpoints per outpost
  outpostStationedMax: 3,     // FORTIFY drone berths per outpost
  // ---- mending by drones (game/drone_mend.js) ----
  // In a fight, drones with x points of mending a second between them give one friend cap * x / (cap + x): never the
  // cap itself, less for each further drone, and more from a better module at any danger. cap is about 45% of the
  // damage a second the smallest usual enemy group deals there (median of 40 fights: 13, 16, 21, 41, 57, 75, 166, 248,
  // 347 at danger 1 to 9). battleCap is for duels, where the gentlest hull still loses about 52 a second.
  mend: {
    cap: [6, 7, 9, 18, 25, 33, 75, 110, 150], battleCap: 20,
    droneCap: 0.13,             // of cap, for a drone as the friend: enemies hit drones about 7 times softer than a ship
                                // (2, 2, 3, 6, 8, 11, 20, 44, 51 a second on a whole wing), and shoot at them first
    self: 0.2,                  // of cap, for all drones of a wing or garrison together that withdrew to mend themselves: under
                                // what enemies deal to a wing, so they can be chased down
    share: 0.85,                // of a shield module, on an Attack or Tank drone: it charges the ship's shield only
    range: 420, near: 900,      // u: reach of a beam; friends this close to the ship are looked after
    clear: 1100, quiet: 4,      // the fight is over with no enemy this close and no damage for this many seconds
    start: 0.03, hold: 4,       // share missing before a drone comes in a fight; seconds it stays with a patient
    low: 0.35,                  // the ship below this: every drone comes at once
    think: 4,                   // times a second a drone looks for a patient
    after: 0.03, lone: 0.01,    // after a fight, on top: share of the friend's pool a second; a drone mending itself
                                // (after also for withdrawn drones)
  },
  // ---- extra game-side nebula clouds (on top of ForgeWorld's 6) ----
  // 2–3 per orbital zone; the asteroid-belt clouds are larger and denser.
  extraNebulaZones: [
    { rMin: 6000,  rMax: 19000, nMin: 2, nMax: 3, sizeMin: 1800, sizeMax: 3000, dense: false },
    { rMin: 20000, rMax: 36000, nMin: 2, nMax: 3, sizeMin: 1800, sizeMax: 3200, dense: false },
    { rMin: 37000, rMax: 40000, nMin: 2, nMax: 3, sizeMin: 2500, sizeMax: 4000, dense: true },
    { rMin: 45000, rMax: 80000, nMin: 2, nMax: 3, sizeMin: 2000, sizeMax: 3500, dense: false },
  ],
  // ---- living world (ForgeWorld authoritative; nebula spawns ForgeFaction groups) ----
  factions: ["vex", "krag", "nox"],
  groupsPerNebula: 2,          // 2–3 alien groups seeded per nebula cloud
  nebulaOre: 4,                // rich gold/platinum rocks seeded per nebula
  lootPickR: 46,
  lootDriftR: 280,             // inside this a dropped module drifts to the ship
  // ---- enemy bases (spread across solar system) ----
  enemyBaseMin: 2, enemyBaseMax: 3,
  enemyBaseRMin: 20000, enemyBaseRMax: 75000, enemyBaseGap: 8000,
  enemyBaseHp: 500, enemyBaseR: 60,
  enemyBaseSpawnMin: 45, enemyBaseSpawnMax: 90,   // patrol timer range (per base)
  enemyBasePatrolCap: 9,       // max live patrol ships per base (3 waves of 3)
  enemyBaseDropMin: 3, enemyBaseDropMax: 5,
};

// Alias: the starter hull's stat block. Kept so engine-facing call sites and
// selfTests that predate multi-ship (main.js state literal, §22 reset checks)
// keep reading a valid base block; live code should prefer GAME.activeHull().
CONFIG.baseShip = CONFIG.hulls.vulture.baseShip;

/*=== HARNESS:ENGINE =========================================================*/
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
let _seed = 42;
function setSeed(s) { _seed = (s >>> 0) || 1; }
function rnd() { _seed = (_seed * 1103515245 + 12345) & 0x7fffffff; return _seed / 0x7fffffff; }
const hexRGB = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const hexA = (h, a) => { const c = hexRGB(h); return `rgba(${c[0]},${c[1]},${c[2]},${a})`; };
const shade = (h, f) => { const c = hexRGB(h).map(v => clamp(Math.round(f > 0 ? v + (255 - v) * f : v * (1 + f)), 0, 255)); return `rgb(${c[0]},${c[1]},${c[2]})`; };
function chargeColor(c) {  // dim blue → orange → white (mirrors ForgeHUD.chargeColor)
  const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
  const blue = [74, 123, 255], orange = [255, 154, 60], white = [255, 255, 255];
  const rgb = c < 0.5 ? mix(blue, orange, c * 2) : mix(orange, white, (c - 0.5) * 2);
  return `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
}

// ---- SFX (procedural WebAudio; counted headless so tests can assert plays) ----
const SFX_DEFS = {
  grab:  { type: "triangle", f0: 380, f1: 980, dur: 0.30, vol: 0.12 },
  drop:  { type: "square", f0: 500, f1: 180, dur: 0.16, vol: 0.10 },
  sell:  { type: "square", f0: 800, f1: 1500, dur: 0.12, vol: 0.11 },
  buy:   { type: "triangle", f0: 500, f1: 1100, dur: 0.22, vol: 0.11 },
  warn:  { type: "sawtooth", f0: 300, f1: 140, dur: 0.25, vol: 0.10 },
  boost: { noise: true, f0: 900, f1: 90, dur: 0.45, vol: 0.20 },
  crunch:{ noise: true, f0: 500, f1: 60, dur: 0.22, vol: 0.24 },
  boom:  { noise: true, f0: 700, f1: 30, dur: 0.9, vol: 0.30 },
};
let sfxPlays = 0, audioCtx = null;
function sfx(name) {
  const p = SFX_DEFS[name]; if (!p) return; sfxPlays++;
  if (HEADLESS) return;
  if (GAME.state && GAME.state.sfxMuted) return;   // HUD SFX mute (count stays for tests)
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const t0 = audioCtx.currentTime, gn = audioCtx.createGain();
    gn.gain.setValueAtTime(p.vol, t0); gn.gain.exponentialRampToValueAtTime(0.001, t0 + p.dur);
    gn.connect(audioCtx.destination);
    if (p.noise) {
      const len = (audioCtx.sampleRate * p.dur) | 0, buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
      const d = buf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      const src = audioCtx.createBufferSource(); src.buffer = buf;
      const f = audioCtx.createBiquadFilter(); f.type = "lowpass";
      f.frequency.setValueAtTime(p.f0 * 4, t0); f.frequency.exponentialRampToValueAtTime(Math.max(40, p.f1), t0 + p.dur);
      src.connect(f).connect(gn); src.start(t0); src.stop(t0 + p.dur);
    } else {
      const o = audioCtx.createOscillator(); o.type = p.type;
      o.frequency.setValueAtTime(p.f0, t0); o.frequency.exponentialRampToValueAtTime(Math.max(30, p.f1), t0 + p.dur);
      o.connect(gn); o.start(t0); o.stop(t0 + p.dur);
    }
  } catch (e) {}
}

// ---- input schema (see core/input.js + main.js boot for the DOM wiring) ----
const input = {
  ax: 0, ay: 0,                    // held thrust direction (screen-aligned, up = -y)
  tractorEdge: false, zoomEdge: 0,
  returnToBase: false, toggleMode: false,
  pickX: null, pickY: null,        // world tap → lock alien (in scan) or tow rock/junk
  dock: false, refuel: false, closeMenu: false,
  skillTap: null,                  // skill slot index (0/1) to toggle
  uiClick: null,                   // {x,y} routed to the active dock overlay
  dockTab: null,                   // "loadout" | "store" | "warp" | "ships" | "drones" | "fleet" | "contracts" request
  warpToggle: false,
  mapToggle: false,                // M key / MAP button → galaxy map overlay
  radioToggle: false,              // T key → cockpit radio on/off (game/radio.js)
  radioCycle: false,               // Y key → cycle radio channel
  deepScan: false,                 // K key / SURVEY button → region sensor sweep (game/scan.js)
  landEdge: false,                 // L key near a planet → land; also used as launch key in space
};

// ---- particles + toasts (iOS-friendly: cap + swap-remove, no mid-array splice) ----
const particles = [];
const PARTICLE_MAX = 96;          // hard cap (mobile GC / fill-rate)
const PARTICLE_MAX_BATTLE = 56;   // tighter in battle arenas
function burst(x, y, color, n = 8) {
  // Battle / low-power: fewer sparks, hard cap
  const inBattle = typeof GAME !== "undefined" && GAME.state && GAME.state.playMode === "battle";
  const max = inBattle ? PARTICLE_MAX_BATTLE : PARTICLE_MAX;
  let count = inBattle ? Math.min(n, 4) : n;
  if (particles.length + count > max) count = Math.max(0, max - particles.length);
  for (let i = 0; i < count; i++) {
    particles.push({
      x, y, vx: (rnd() * 2 - 1) * 110, vy: (rnd() * 2 - 1) * 110,
      life: 0.25 + rnd() * 0.35, t: 0, color,
    });
  }
}
function stepParticles(dt) {
  // Swap-remove dead particles (O(1) vs splice O(n))
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.t >= p.life) {
      const last = particles.pop();
      if (i < particles.length) particles[i] = last;
    }
  }
}
const toasts = [];   // kept for self-tests; forceHud is rare — prefer radio / crit chat
// Gameplay chatter streams to the cockpit radio so it does not paint over
// ship vitals. Pass { hud: true } only when a full-screen flash is required.
// Critical alerts (raids, under-attack) use GAME.critNotify → radio + lower-left
// chat card (same lane as wing/quest banter), never the top vitals strip.
function toast(text, col, life, opts) {
  const o = (opts && typeof opts === "object") ? opts : null;
  const forceHud = !!(o && o.hud) || opts === true;
  const asCrit = !!(o && o.crit);
  // Battle: skip radio mirror spam (DOM + string work) unless forced/crit
  const inBattle = typeof GAME !== "undefined" && GAME.state && GAME.state.playMode === "battle";
  toasts.push({ text: text, age: 0, col, life, forceHud: forceHud && !asCrit });
  if (toasts.length > (inBattle ? 5 : 8)) toasts.shift();
  // Docked: the opaque dock panels cover the canvas, so canvas toasts/radio are
  // invisible — every refusal ("pick a match first", warp/refuel denials) read
  // as a dead click. Mirror the message into a small DOM pill above the panels.
  if (typeof document !== "undefined" && typeof GAME !== "undefined" && GAME.state && GAME.state.docked)
    dockToast(text, col, life);
  if (asCrit && typeof GAME !== "undefined" && GAME.critNotify) {
    try { GAME.critNotify(text, col, o.channel || "dispatch"); } catch (e) { /* soft */ }
    return;
  }
  if (!forceHud && !inBattle && typeof GAME !== "undefined" && GAME.radioFeed)
    try { GAME.radioFeed(text, col); } catch (e) { /* soft */ }
}
// One lazily-built fixed pill (z above every dock panel/modal, pointer-events
// none so it can never block a tap). Shows the LATEST toast while docked.
function dockToast(text, col, life) {
  let el = document.getElementById("dockToast");
  if (!el) {
    el = document.createElement("div"); el.id = "dockToast";
    el.style.cssText = "position:fixed;left:50%;bottom:14%;transform:translateX(-50%);z-index:300;" +
      "padding:9px 16px;border-radius:9px;background:rgba(10,16,28,.94);border:1px solid #2a3a52;" +
      "font:700 12px ui-monospace,Menlo,monospace;letter-spacing:.5px;pointer-events:none;" +
      "opacity:0;transition:opacity .18s ease;max-width:80vw;text-align:center";
    document.body.appendChild(el);
  }
  el.textContent = text; el.style.color = col || "#e8edf4"; el.style.opacity = "1";
  clearTimeout(dockToast._t);
  dockToast._t = setTimeout(() => { el.style.opacity = "0"; }, Math.min((life || 3), 3.2) * 1000);
}
function stepToasts(dt) {
  for (let i = toasts.length - 1; i >= 0; i--) {
    toasts[i].age += dt;
    if (toasts[i].age > (toasts[i].life || 3)) {
      const last = toasts.pop();
      if (i < toasts.length) toasts[i] = last;
    }
  }
}

/*=== HARNESS:ASSETS =========================================================
  Procedural baked sprites (2.5D pseudo-sphere / 3/4 iso), rastered on demand
  by _bake(). draw() blits in SCREEN space. (External PNG art is the separate
  ART layer in game/sprites.js.)
============================================================================*/
const SS = 2;
const SPRITES = {
  defs: {}, cache: {},
  define(k, spec) { this.defs[k] = spec; },
  _bake(k) {
    if (this.cache[k]) return this.cache[k];
    const s = this.defs[k], c = document.createElement("canvas");
    c.width = s.w * SS; c.height = s.h * SS;
    const g = c.getContext("2d"); g.scale(SS, SS); s.bake(g, s.w, s.h);
    this.cache[k] = c; return c;
  },
  draw(g, k, sx, sy, scale, rot) {
    const s = this.defs[k]; if (!s || HEADLESS) return;
    g.save(); g.translate(sx, sy); if (rot) g.rotate(rot); g.scale(scale, scale);
    g.drawImage(this._bake(k), -s.w / 2, -s.h / 2, s.w, s.h);
    g.restore();
  },
};

/*=== HARNESS:GAME ===========================================================*/
// The whole game is one GAME object; methods are attached across the src files
// (camera / physics / world / player / economy / ui / main) and composed at
// build time. State is renderer-free so selfTest plays the loop headless.
const GAME = { state: null };
