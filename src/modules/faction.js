/* forge/modules/faction.js — Forge alien factions: ship generation + squad AI.
 *
 * Global: ForgeFaction  (plain IIFE — paste directly into an inline <script> block).
 * Blueprint: the faction build request. Alien ships are generated with the SAME
 * equipment rules as the player (Shield/Armor/Hull layers, rolled item modules);
 * a faction just dictates which item bases roll into the loadout.
 *
 * Cross-module use is by GLOBAL only (never by reaching into private state):
 *   ForgeItemSystem.generateItem   — roll the same item instances the player gets
 *   ForgeEquipment.applyItemsToStats — stateless derivation over the alien's own
 *                                      item list (never touches the player fit rack)
 *   ForgeCombat.fireWeapon / weaponCooldownMs — aliens fire with the same rules
 * Under Node these are require()'d on demand so the module self-bootstraps for tests;
 * in a browser/inlined build the globals already exist and the require branch is dead.
 *
 * Key exports:
 *   initFactions()                                  → reset counters
 *   generateAlienShip(faction, tier, opts?)         → full alien object (hp, items, loot pool)
 *   generateGroup(faction, pos, opts?)              → { leader, followers, groupId }
 *   activateGroup(alienOrGroupId, allAliens)        → mark a squad ALERT (call on player lock-on)
 *   updateAlienAI(alien, playerState, allAliens, delta) → mutate alien; returns {state,fired,shot}
 *   getDrops(alien, opts?)                          → rolled loot items[] on death
 *   drawAlienShip(ctx, alien, camera)               → world-space ship sprite (no HUD)
 *   FACTIONS, getState(), selfTest()
 */
;(function (root) {
  "use strict";

  /* ── lazy cross-module handles (global first, Node require() fallback) ─────── */
  function IS() { return root.ForgeItemSystem || (typeof require !== "undefined" ? require("./item_system.js") : null); }
  function EQ() { return root.ForgeEquipment || (typeof require !== "undefined" ? require("./equipment_system.js") : null); }
  function CB() { return root.ForgeCombat || (typeof require !== "undefined" ? require("./combat.js") : null); }

  var TIER_ORDER = ["normal", "rare", "unique", "elite"], CLASS_ORDER = ["fighter", "raider", "gunship", "carrier"];
  var ILVL_BY_TIER = { normal: 3, rare: 8, unique: 11, elite: 15 };
  var WEAPON_DMG = { normal: 8, rare: 11, unique: 13, elite: 15 };
  var DROP_CHANCE = { normal: 0.30, rare: 0.40, unique: 0.45, elite: 0.50 };
  // Ship CLASS + hull radius by tier — capability reads as size/shape. A leader
  // is the group's flagship (bumped a class up + bigger), so a squad reads as a
  // big carrier/cruiser escorted by little fighters. (drawn by rendering.js)
  var CLASS_BY_TIER = { normal: "fighter", rare: "raider", unique: "gunship", elite: "carrier" };
  // Collision + tap radius. Visual size is r × enemySpriteW in rendering.js —
  // carriers must dwarf escorts so the sprite can "hold" a fighter.
  var HULLR_BY_CLASS = { fighter: 14, raider: 22, gunship: 36, carrier: 56 };
  // Thruster+glide flight. Guns free-track — nose follows velocity in slow banks
  // (EVE-style), not snap-to-player. Orbit = preferred combat band.
  // Small hulls are fast closers (web/neut); capitals stay slow and drifty.
  var FLIGHT_BY_CLASS = {
    fighter: { maxSpeed: 195, accel: 210, turn: 0.95, orbit: 250 },
    raider:  { maxSpeed: 165, accel: 170, turn: 0.70, orbit: 360 },
    gunship: { maxSpeed: 78,  accel: 70,  turn: 0.38, orbit: 560 },
    // Stay inside typical weapon range so capitals actually shoot.
    carrier: { maxSpeed: 55,  accel: 38,  turn: 0.22, orbit: 780 }
  };
  var MASS_BY_CLASS = { fighter: 0.85, raider: 2.4, gunship: 7.5, carrier: 16 };
  // Moderate DPS from all; tankiness scales hard so frigates don't delete capitals.
  var EHP_BY_CLASS = { fighter: 1.0, raider: 1.65, gunship: 3.1, carrier: 7.2 };
  var DMG_BY_CLASS = { fighter: 0.62, raider: 0.88, gunship: 1.18, carrier: 1.45 };

  var BASE_SPEED = 78;    // legacy label; live speed comes from FLIGHT_BY_CLASS × speedMul
  var TURN_RATE = 0.70;   // default bank rate if class flight missing
  var SCATTER_TIME = 3;   // seconds followers scatter after their leader dies
  var DEFAULT_FIRE_MS = 1200;
  var SOFT_RETREAT = 0.22; // all factions peel when hull drops below this (if no faction override)

  /* Three factions. base.* are the ship-theme stats from the build request; the
   * loadout() decides which item bases roll into each ship (same catalog the player
   * draws from). Where the request names a conceptual rig with no catalog base
   * ("shield capacity rig", "missile ammo rig", "damage rig") the effect is folded
   * into a real base (shield_extender / armor bases) or a direct stat (missileAmmo,
   * dmgMul) — documented inline. */
  var FACTIONS = {
    vex: {
      key: "vex", name: "Vex", weapon: "laser", dmgMul: 0.7,
      base: { shield: 50, armor: 15, hull: 25, scanRange: 700, speedMul: 1.4, armorRes: 0.0, shieldRegen: 3, armorRepair: 0 },
      ranks: { normal: "Vex Scout", rare: "Vex Hunter", unique: "Vex Adept", elite: "Vex Commander" },
      behavior: "kite", priority: "lowShield", preferredRange: 480, retreatHull: 0.18
    },
    krag: {
      key: "krag", name: "Krag", weapon: "cannon", dmgMul: 1.25, // "high damage" = the damage rig
      base: { shield: 40, armor: 140, hull: 80, scanRange: 500, speedMul: 0.65, armorRes: 0.1, shieldRegen: 0, armorRepair: 3 },
      ranks: { normal: "Krag Grunt", rare: "Krag Enforcer", unique: "Krag Breaker", elite: "Krag Warlord" },
      behavior: "advance", priority: "lowArmor", preferredRange: 280, retreatHull: 0.20
    },
    nox: {
      key: "nox", name: "Nox", weapon: "missile", dmgMul: 1.0, missileAmmo: 40, // the ammo rig
      base: { shield: 80, armor: 80, hull: 100, scanRange: 450, speedMul: 0.9, armorRes: 0.1, shieldRegen: 4, armorRepair: 0 },
      ranks: { normal: "Nox Drone", rare: "Nox Striker", unique: "Nox Warden", elite: "Nox Overlord" },
      behavior: "hold", priority: null, preferredRange: 340, retreatHull: 0.30
    },
    // Non-political raiders — clay skipjack/cutter/marauder/wrecker art, not navy.
    pirate: {
      key: "pirate", name: "Pirate", weapon: "cannon", dmgMul: 1.15,
      base: { shield: 45, armor: 70, hull: 90, scanRange: 520, speedMul: 1.15, armorRes: 0.05, shieldRegen: 2, armorRepair: 1 },
      ranks: { normal: "Pirate Skipjack", rare: "Pirate Cutter", unique: "Pirate Marauder", elite: "Pirate Wrecker" },
      behavior: "advance", priority: "lowShield", preferredRange: 260, retreatHull: 0.16
    }
  };
  // Colour comes from core's table, looked up on read: this module loads before core.
  Object.keys(FACTIONS).forEach(function (k) {
    Object.defineProperty(FACTIONS[k], "color", { enumerable: true, get: function () { return FACTION_COL[k]; } });
  });

  // Specialist kits: signature module + orbit band + display tag.
  // Drops bias heavily toward signatureBase so killing a bomber teaches bombs.
  var SPECIALISTS = {
    webber:  { signatureBase: "stasis_web",      orbit: 210, tag: "WEB",   close: true },
    neuter:  { signatureBase: "energy_neut",     orbit: 240, tag: "NEUT",  close: true },
    emp:     { signatureBase: "emp_bomb",        orbit: 320, tag: "EMP",   close: true },
    torpedo: { signatureBase: "heavy_torpedo",   orbit: 720, tag: "TORP",  close: false },
    bomber:  { signatureBase: "cluster_bomb",    orbit: 580, tag: "BOMB",  close: false }
  };
  var NEUT_FUEL = 25;   // what a neuter takes from the tank each time; it never comes back in flight
  var SPECIALIST_ROLES = ["webber", "neuter", "emp", "torpedo", "bomber"], TRICKS = { webber: 1, neuter: 1, emp: 1, tackle: 1 };

  // Floor module tier by SEC so high-null fits are not "normal" tack-ons on elite hulls.
  function moduleTierFloor(danger) {
    var d = danger || 1;
    if (d >= 8) return "unique";
    if (d >= 6) return "rare";
    if (d >= 4) return "rare";
    return "normal";
  }
  function bumpTier(a, b) {
    var ia = TIER_ORDER.indexOf(a), ib = TIER_ORDER.indexOf(b);
    if (ia < 0) ia = 0; if (ib < 0) ib = 0;
    return TIER_ORDER[Math.max(ia, ib)];
  }
  function loadout(F, tier, role, danger) {
    var L = [{ base: F.weapon, tier: tier }];
    var elitePlus = (tier === "elite" || tier === "unique");
    var d = danger != null ? danger : 1;
    var floor = moduleTierFloor(d);
    role = role || "fighter";
    if (role === "logi") {
      L.push({ base: "shield_booster", tier: bumpTier(tier, floor) });
      L.push({ base: "shield_regen_module", tier: floor });
      L.push({ base: F.key === "krag" ? "armor_repair_module" : "hull_repair_module", tier: floor });
      if (d >= 6) L.push({ base: "combat_hardener", tier: floor });
      return L;
    }
    if (role === "tackle") {
      L.push({ base: "engine_booster", tier: floor });
      L.push({ base: "stasis_web", tier: bumpTier(tier, floor) });
      L.push({ base: "energy_neut", tier: floor });
      L.push({ base: "burn_drive", tier: floor });
      if (d >= 5) L.push({ base: "evade_boost", tier: floor });
      return L;
    }
    if (role === "webber") {
      L.push({ base: "stasis_web", tier: bumpTier(tier, floor) });
      L.push({ base: "burn_drive", tier: floor });
      L.push({ base: "engine_booster", tier: floor });
      if (d >= 6) L.push({ base: "energy_neut", tier: floor });
      return L;
    }
    if (role === "neuter") {
      L.push({ base: "energy_neut", tier: bumpTier(tier, floor) });
      L.push({ base: "burn_drive", tier: floor });
      L.push({ base: "evade_boost", tier: floor });
      if (d >= 6) L.push({ base: "stasis_web", tier: floor });
      return L;
    }
    if (role === "emp") {
      L.push({ base: "emp_bomb", tier: bumpTier(tier, floor) });
      L.push({ base: "burn_drive", tier: floor });
      L.push({ base: "shield_regen_module", tier: floor });
      if (d >= 6) L.push({ base: "combat_hardener", tier: floor });
      return L;
    }
    if (role === "torpedo") {
      L.push({ base: "heavy_torpedo", tier: bumpTier(tier, floor) });
      L.push({ base: "target_painter", tier: floor });
      L.push({ base: "armor_plate", tier: floor });
      if (d >= 7) L.push({ base: "combat_hardener", tier: floor });
      return L;
    }
    if (role === "bomber") {
      L.push({ base: "cluster_bomb", tier: bumpTier(tier, floor) });
      L.push({ base: "overload_pulse", tier: floor });
      L.push({ base: "shield_hardener", tier: floor });
      if (d >= 7) L.push({ base: "armor_plate", tier: floor });
      return L;
    }
    if (F.key === "vex") {
      L.push({ base: "shield_regen_module", tier: floor });
      if (elitePlus || d >= 4) L.push({ base: "shield_booster", tier: bumpTier(tier, floor) });
      L.push({ base: "engine_booster", tier: floor });
      if (d >= 5) L.push({ base: "shield_hardener", tier: floor });
      if (d >= 7) L.push({ base: "target_painter", tier: floor });
    } else if (F.key === "krag") {
      L.push({ base: "armor_repair_module", tier: floor });
      if (elitePlus || d >= 4) L.push({ base: "armor_plate", tier: bumpTier(tier, floor) });
      L.push({ base: "armor_coating", tier: floor });
      if (d >= 5) L.push({ base: "combat_hardener", tier: floor });
      if (d >= 7) L.push({ base: "overload_pulse", tier: floor });
    } else if (F.key === "nox") {
      L.push({ base: "fuel_cell_module", tier: floor });
      L.push({ base: "hull_repair_module", tier: floor });
      if (d >= 4) L.push({ base: "shield_regen_module", tier: floor });
      if (d >= 5) L.push({ base: "shield_hardener", tier: floor });
      if (d >= 7) L.push({ base: "target_painter", tier: floor });
    } else if (F.key === "pirate") {
      L.push({ base: "burn_drive", tier: floor });
      L.push({ base: "evade_boost", tier: floor });
      if (d >= 3) L.push({ base: "stasis_web", tier: bumpTier(tier, floor) });
      if (d >= 5) L.push({ base: "emp_bomb", tier: floor });
      if (d >= 7) L.push({ base: "cluster_bomb", tier: floor });
    }
    return L;
  }
  function pickFollowerTier(danger, rng) {
    rng = rng || Math.random;
    if (typeof rollDangerTier === "function") return rollDangerTier(danger, rng);
    var d = danger || 1;
    var r = rng();
    if (d <= 2) return r < 0.85 ? "normal" : "rare";
    if (d <= 4) return r < 0.55 ? "normal" : r < 0.90 ? "rare" : "unique";
    if (d <= 6) return r < 0.25 ? "normal" : r < 0.65 ? "rare" : r < 0.90 ? "unique" : "elite";
    return r < 0.15 ? "rare" : r < 0.50 ? "unique" : "elite";
  }
  // What the game may send at this danger: one column of CONFIG.spawn.
  function spawnRow(danger) {
    var S = CONFIG.spawn, i = clamp(Math.round(danger || 1), 1, 9) - 1;
    return { ships: S.ships[i], lead: S.lead[i], crew: S.crew[i], hull: S.hull[i], tricks: S.tricks[i], siege: S.siege[i], kinds: S.kinds };
  }
  function lower(order, a, b) { return order.indexOf(a) < order.indexOf(b) ? a : b; }
  function pickLeaderTierByDanger(danger, rng) {
    rng = rng || Math.random;
    var d = danger || 1;
    var r = rng();
    if (d <= 2) return r < 0.70 ? "rare" : "normal";
    if (d <= 4) return r < 0.55 ? "rare" : "elite";
    if (d <= 6) return r < 0.35 ? "rare" : r < 0.85 ? "elite" : "unique";
    return r < 0.25 ? "unique" : "elite";
  }
  function ilvlForDanger(tier, danger, optsIlvl) {
    if (optsIlvl != null) return optsIlvl;
    var base = ILVL_BY_TIER[tier] != null ? ILVL_BY_TIER[tier] : 3;
    var bonus = 0;
    try {
      if (typeof dangerIlvlBonus === "function") bonus = dangerIlvlBonus(danger);
      else if (typeof DANGER !== "undefined" && DANGER.ilvlBonus)
        bonus = DANGER.ilvlBonus[Math.max(1, Math.min(9, Math.round(danger) || 1))] || 0;
    } catch (e) {}
    return base + bonus;
  }

  function pickHullKey(F, role, tier) {
    if (role === "fighter" || role === "tackle" || role === "swarm"
        || role === "webber" || role === "neuter" || role === "emp") return "npc_fighter";
    if (role === "bomber") {
      if (F.key === "krag") return "krag_ironclad";
      if (F.key === "nox") return "nox_veil";
      return "vex_lance";
    }
    if (role === "torpedo") {
      if (F.key === "nox") return "nox_veil";
      if (F.key === "krag") return "krag_ironclad";
      return "atlas";
    }
    if (role === "logi") {
      if (F.key === "krag") return "krag_ironclad";
      if (F.key === "nox") return "nox_veil";
      return "atlas";
    }
    if (role === "carrier") {
      if (F.key === "nox") return "nox_veil";
      if (F.key === "krag") return "krag_warbarge";
      return "aegis";
    }
    // officer / default leader
    if (F.key === "vex") return (tier === "elite" || tier === "unique") ? "vex_saber" : "vex_lance";
    if (F.key === "krag") return (tier === "elite" || tier === "unique") ? "krag_warbarge" : "krag_ironclad";
    return (tier === "elite" || tier === "unique") ? "nox_umbra" : "nox_veil";
  }

  function pickSpecialistRole(rng, danger) {
    var table = (danger || 3) <= 5
      ? [["webber", 0.28], ["neuter", 0.22], ["emp", 0.22], ["bomber", 0.16], ["torpedo", 0.12]]
      : [["webber", 0.18], ["neuter", 0.18], ["emp", 0.22], ["bomber", 0.22], ["torpedo", 0.20]];
    var r = (rng || Math.random)(), acc = 0;
    for (var i = 0; i < table.length; i++) {
      acc += table[i][1];
      if (r < acc) return table[i][0];
    }
    return "webber";
  }

  function hullBase(hullKey) {
    try {
      if (typeof CONFIG !== "undefined" && CONFIG.hulls && CONFIG.hulls[hullKey])
        return CONFIG.hulls[hullKey];
    } catch (e) {}
    return null;
  }

  function hpScaleForRole(role, row) {   // these fly a player's hull, the others npc_fighter
    if (role === "logi") return 0.25;
    if (role === "carrier") return 0.38;
    if (role === "officer") return row.hull === "raider" ? 0.15 : 0.40;
    if (role === "bomber" || role === "torpedo") return 0.15;
    return 1;
  }

  // Which kind of pack; generateGroup turns one that CONFIG.spawn does not have yet at this danger into a swarm.
  function pickPackKind(danger, rng) {
    var r = (rng || Math.random)(), d = danger || 1;
    if (d <= 4) return r < 0.45 ? "swarm" : r < 0.75 ? "tackle" : r < 0.92 ? "logi" : "peer";
    if (d <= 6) return r < 0.35 ? "swarm" : r < 0.60 ? "tackle" : r < 0.82 ? "peer" : r < 0.94 ? "logi" : "carrier";
    // Null-sec: mostly big specialist clouds; capitals uncommon (~8%).
    return r < 0.30 ? "swarm" : r < 0.55 ? "tackle" : r < 0.78 ? "peer" : r < 0.92 ? "logi" : "carrier";
  }

  /* ── helpers ─────────────────────────────────────────────────────────────── */

  var _count = 0, _gid = 0;
  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function dist(a, b) { return Math.hypot((a.x || 0) - (b.x || 0), (a.y || 0) - (b.y || 0)); }
  function normFaction(f) {
    if (!f) return null;
    if (FACTIONS[f]) return FACTIONS[f];
    var k = String(f).toLowerCase();
    return FACTIONS[k] || null;
  }
  function normTier(t) { return TIER_ORDER.indexOf(t) !== -1 ? t : "normal"; }

  /* ── ship generation ─────────────────────────────────────────────────────── */

  function generateAlienShip(faction, tier, opts) {
    opts = opts || {};
    var F = normFaction(faction);
    if (!F) throw new Error("ForgeFaction: unknown faction '" + faction + "'");
    var danger = opts.danger != null ? opts.danger : 1, row = spawnRow(danger);
    tier = lower(TIER_ORDER, normTier(tier), opts.isLeader ? row.lead : row.crew);
    var Items = IS(), Equip = EQ();
    if (!Items || !Equip) throw new Error("ForgeFaction: ForgeItemSystem + ForgeEquipment required");
    var rng = opts.rng || Math.random;
    var ilvl = ilvlForDanger(tier, danger, opts.ilvl);
    var role = opts.role || "fighter";
    var hullKey = opts.hullKey || pickHullKey(F, role, tier);
    var hull = hullBase(hullKey);
    var spec = hull && hull.baseShip;

    // Roll the loadout as real item instances (these double as the loot pool).
    // SEC drives module count/tier so null-sec packs fly harder fits than dock swarms.
    var specs = loadout(F, tier, role, danger);
    var items = specs.map(function (spec) {
      return Items.generateItem(spec.base, spec.tier || tier, { ilvl: ilvl, rng: rng });
    });
    var weapon = null;
    for (var i = 0; i < items.length; i++) if (items[i].weapon) { weapon = items[i]; break; }
    // Nox "missile ammo rig": aliens fight with limited missiles even though the
    // player's missile is unlimited (base ammo null) — the rig seeds the counter.
    if (F.key === "nox" && weapon && weapon.weapon && F.missileAmmo != null) {
      weapon.weapon.ammo = F.missileAmmo;
      weapon.ammo = F.missileAmmo;
    }

    // Same rules as the player: hull.baseShip + catalog modules.
    var scale = opts.hpScale != null ? opts.hpScale : hpScaleForRole(role, row);
    var base;
    if (spec) {
      base = {
        shieldMax: spec.shieldMax * scale, armorMax: spec.armorMax * scale, hullMax: spec.hullMax * scale,
        shieldRegen: spec.shieldRegen, shieldDelay: spec.shieldDelay, armorRepair: spec.armorRepair || 0,
        res: { shield: spec.res.shield, armor: spec.res.armor, hull: spec.res.hull },
        scanRange: spec.scanRange, thrust: spec.thrust, turnSpeed: spec.turnSpeed,
        weaponDmg: spec.weaponDmg * (F.dmgMul || 1), fireRate: spec.fireRate || 1,
        fuelMax: spec.fuelMax || 100, cargoMax: 20, oreYield: 1, miningSpeed: 1,
        tractorRange: spec.tractorRange || 140, tractorStr: spec.tractorStr || 1,
        fuelCostK: spec.fuelCostK || 1, cargoWeightK: 1, refineYield: 0
      };
    } else {
      base = {
        shieldMax: F.base.shield, armorMax: F.base.armor, hullMax: F.base.hull,
        shieldRegen: F.base.shieldRegen, shieldDelay: 3.0, armorRepair: F.base.armorRepair,
        res: { shield: 0, armor: F.base.armorRes || 0, hull: 0 },
        scanRange: F.base.scanRange, thrust: 100, turnSpeed: 100,
        weaponDmg: WEAPON_DMG[tier] * (F.dmgMul || 1), fireRate: 1,
        fuelMax: 100, cargoMax: 20, oreYield: 1, miningSpeed: 1,
        tractorRange: 140, tractorStr: 1, fuelCostK: 1, cargoWeightK: 1, refineYield: 0
      };
    }
    var d = Equip.applyItemsToStats(base, items);

    var hp = {
      shield: d.shieldMax, shieldMax: d.shieldMax,
      armor: d.armorMax, armorMax: d.armorMax,
      hull: d.hullMax, hullMax: d.hullMax,
      res: d.res,
      shieldRegen: d.shieldRegen, shieldDelay: d.shieldDelay, armorRepair: d.armorRepair,
      _sinceHit: 99
    };

    // An enemy with a hull repair module mends a little all the time (the player's works by tap and costs fuel).
    var hullRegenAmt = items.some(function (it) { return it.base === "hull_repair_module"; }) ? 5 : 0, hullRegenInterval = 10000;

    var Combat = CB();
    var fireCdMax = Combat ? Combat.weaponCooldownMs(weapon, { fireRate: d.fireRate })
      : DEFAULT_FIRE_MS / (d.fireRate || 1);

    _count += 1;
    // capability → class → hull radius; a leader flies the flagship (one class up)
    var shipClass = CLASS_BY_TIER[tier] || "fighter";
    if (opts.isLeader) shipClass = { fighter: "raider", raider: "gunship", gunship: "carrier", carrier: "carrier" }[shipClass];
    // Role can force class for pack composition (tackle stays small, carrier stays huge).
    var packRole = opts.packRole || role;
    if (packRole === "carrier") shipClass = "carrier";
    else if (packRole === "torpedo" || packRole === "bomber")
      shipClass = (shipClass === "fighter") ? "raider" : shipClass;
    else if (packRole === "tackle" || packRole === "swarm"
        || packRole === "webber" || packRole === "neuter" || packRole === "emp")
      shipClass = (shipClass === "carrier" || shipClass === "gunship") ? "raider" : (shipClass === "raider" ? "fighter" : shipClass);
    shipClass = lower(CLASS_ORDER, lower(CLASS_ORDER, shipClass, row.hull), opts.maxClass || "carrier");
    var hullR = HULLR_BY_CLASS[shipClass] || 14;
    var ehpMul = EHP_BY_CLASS[shipClass] || 1;
    var dmgMul = DMG_BY_CLASS[shipClass] || 1;
    hp.shieldMax = Math.round(hp.shieldMax * ehpMul); hp.shield = hp.shieldMax;
    hp.armorMax = Math.round(hp.armorMax * ehpMul); hp.armor = hp.armorMax;
    hp.hullMax = Math.round(hp.hullMax * ehpMul); hp.hull = hp.hullMax;
    var logiRate = packRole === "logi" ? 38 : 0;
    var scramble = packRole === "tackle";
    var speedMul = F.base.speedMul * ((d.thrust || 100) / 100);
    if (packRole === "carrier") speedMul *= 0.55;
    if (packRole === "logi") speedMul *= 0.8;
    // Close-range specialists get extra legs to burn down a fleeing player.
    if (packRole === "tackle" || packRole === "webber" || packRole === "neuter" || packRole === "emp")
      speedMul *= 1.35;
    if (packRole === "fighter" || packRole === "swarm") speedMul *= 1.12;
    if (packRole === "bomber") speedMul *= 0.9;
    if (packRole === "torpedo") speedMul *= 0.85;
    var mass = MASS_BY_CLASS[shipClass] || 1;
    if (spec && spec.mass) mass = Math.max(mass, spec.mass * 0.85);
    var specDef = SPECIALISTS[packRole] || null;
    var signatureBase = specDef ? specDef.signatureBase : null;
    // Name specialists so the furball reads clearly.
    var dispName = F.ranks[tier] || (F.name + " " + tier);
    if (specDef) {
      var tags = { webber: "Webber", neuter: "Neuter", emp: "EMP Frigate",
        torpedo: "Torpedo Boat", bomber: "Bomber" };
      dispName = F.name + " " + (tags[packRole] || packRole);
    }
    var orbit0 = opts.orbitRadius || (specDef ? specDef.orbit : 0);
    return {
      id: "npc_" + F.key + "_" + _count + "_" + Math.floor(rng() * 1e6).toString(36),
      faction: F.key, tier: tier, name: dispName,
      color: F.color, kind: "alien", shipClass: shipClass, r: hullR, mass: mass,
      x: opts.x || 0, y: opts.y || 0, vx: 0, vy: 0, angle: 0,
      hp: hp,
      scanRange: d.scanRange, speed: speedMul,
      weaponDmg: d.weaponDmg * dmgMul, fireRate: d.fireRate,
      weapon: weapon, ammoMax: weapon && weapon.ammo != null ? weapon.ammo : null,
      items: items, ilvl: ilvl, hullKey: hullKey, packRole: packRole, _genDanger: danger,
      signatureBase: signatureBase, specialistTag: specDef ? specDef.tag : null,
      logiRate: logiRate, scramble: scramble || packRole === "webber",
      state: "IDLE", groupId: opts.groupId || null, isLeader: !!opts.isLeader, aggro: false,
      behavior: F.behavior, targetPriority: F.priority,
      preferredRange: F.preferredRange, orbitRadius: orbit0, retreatHull: F.retreatHull || 0,
      _fireCd: 0, _fireCdMax: fireCdMax,
      _specCd: 0.5 + rng() * 1.5,
      _hullRegenAmt: hullRegenAmt, _hullRegenInterval: hullRegenInterval, _hullRegenAccum: 0,
      _scatterT: 0, _leaderDeadHandled: false, _jitter: (rng() - 0.5) * 1.2,
      _logiT: 0, _dripT: 0, _dripN: 0, _logiBeam: null,
      _orbitSign: rng() < 0.5 ? 1 : -1
    };
  }

  /* ── multi-target hardpoints (gunship + carrier) ─────────────────────────── */
  // Capitals/gunships expose Shield Gen / Engines / Weapons as separate locks.
  // Hardpoints-only until all are down — then the hull unlocks ("HULL EXPOSED").

  function attachSubsystems(alien, rng) {
    if (!alien) return null;
    if (alien.shipClass !== "gunship" && alien.shipClass !== "carrier") return null;
    if (alien.subsystems && alien.subsystems.length) return alien.subsystems;
    var isCap = alien.shipClass === "carrier";
    var ehp = isCap ? 1.15 : 0.72;
    var rHit = isCap ? 20 : 13;
    var defs = [
      { key: "shield",  name: "Shield Gen", ang: -2.15, dist: 0.52, color: "#4ad2ff",
        sm: Math.round(110 * ehp), am: Math.round(45 * ehp), hm: Math.round(70 * ehp) },
      { key: "engines", name: "Engines",    ang: Math.PI, dist: 0.60, color: "#ff9a3c",
        sm: Math.round(45 * ehp), am: Math.round(85 * ehp), hm: Math.round(95 * ehp) },
      { key: "weapons", name: "Weapons",    ang: 0.95, dist: 0.55, color: "#ff6b6b",
        sm: Math.round(60 * ehp), am: Math.round(65 * ehp), hm: Math.round(85 * ehp) }
    ];
    alien.subsystems = defs.map(function (d) {
      return {
        id: alien.id + "_sub_" + d.key,
        kind: "subsystem",
        subKind: d.key,
        name: (alien.name || "Hostile") + " · " + d.name,
        shortName: d.name,
        parentId: alien.id,
        angOff: d.ang,
        distFrac: d.dist,
        color: d.color,
        r: rHit,
        dead: false,
        x: alien.x || 0, y: alien.y || 0, vx: 0, vy: 0,
        hp: {
          shield: d.sm, shieldMax: d.sm,
          armor: d.am, armorMax: d.am,
          hull: d.hm, hullMax: d.hm,
          res: { shield: 0.08, armor: 0.12, hull: 0.05 },
          shieldRegen: 0, shieldDelay: 99, armorRepair: 0, _sinceHit: 99
        }
      };
    });
    alien._subShieldDown = false;
    alien._subEnginesDown = false;
    alien._subWeaponsDown = false;
    syncSubsystems(alien);
    return alien.subsystems;
  }

  function syncSubsystems(alien) {
    if (!alien || !alien.subsystems) return;
    var ang = alien.angle || 0;
    var R = alien.r || 48;
    for (var i = 0; i < alien.subsystems.length; i++) {
      var sub = alien.subsystems[i];
      if (!sub || sub.dead) continue;
      var a = ang + (sub.angOff || 0);
      var d = R * (sub.distFrac != null ? sub.distFrac : 0.55);
      sub.x = (alien.x || 0) + Math.cos(a) * d;
      sub.y = (alien.y || 0) + Math.sin(a) * d;
      sub.vx = alien.vx || 0;
      sub.vy = alien.vy || 0;
    }
  }

  function hullExposed(alien) {
    if (!alien || !alien.subsystems || !alien.subsystems.length) return true;
    for (var i = 0; i < alien.subsystems.length; i++)
      if (alien.subsystems[i] && !alien.subsystems[i].dead) return false;
    return true;
  }

  function liveSubsystems(alien) {
    if (!alien || !alien.subsystems) return [];
    var out = [];
    for (var i = 0; i < alien.subsystems.length; i++) {
      var s = alien.subsystems[i];
      if (s && !s.dead && s.hp && s.hp.hull > 0) out.push(s);
    }
    return out;
  }

  function findSubsystemById(allAliens, id) {
    if (id == null || !allAliens) return null;
    for (var i = 0; i < allAliens.length; i++) {
      var a = allAliens[i];
      if (!a || a.state === "DEAD" || !a.subsystems) continue;
      for (var j = 0; j < a.subsystems.length; j++) {
        var sub = a.subsystems[j];
        if (sub && sub.id === id && !sub.dead && sub.hp && sub.hp.hull > 0) {
          syncSubsystems(a);
          return sub;
        }
      }
    }
    return null;
  }

  // Returns true if the parent hull is now exposed (all hardpoints down).
  function onSubsystemDestroyed(sub, parent) {
    if (!sub || !parent) return hullExposed(parent);
    sub.dead = true;
    if (sub.hp) sub.hp.hull = 0;
    if (sub.subKind === "shield") {
      parent._subShieldDown = true;
      if (parent.hp) {
        parent.hp.shield = 0;
        parent.hp.shieldMax = 0;
        parent.hp.shieldRegen = 0;
      }
    } else if (sub.subKind === "engines") {
      parent._subEnginesDown = true;
      parent._engineCrippled = true;
      parent.speed = (parent.speed || 1) * 0.22;
    } else if (sub.subKind === "weapons") {
      parent._subWeaponsDown = true;
      parent._weaponsCrippled = true;
      parent.weaponDmg = 0;
    }
    return hullExposed(parent);
  }

  /* ── group formation ─────────────────────────────────────────────────────── */

  // Packs are compositions, not clones. Same sim as the player.
  function generateGroup(faction, pos, opts) {
    opts = opts || {};
    var F = normFaction(faction);
    if (!F) throw new Error("ForgeFaction: unknown faction '" + faction + "'");
    pos = pos || { x: 0, y: 0 };
    var rng = opts.rng || Math.random;
    var dang = opts.danger != null ? opts.danger : 1;
    var leaderTier = opts.leaderTier != null ? opts.leaderTier : pickLeaderTierByDanger(dang, rng);
    var row = spawnRow(dang), tricks = row.tricks, siege = row.siege;   // the last two: how many of them are still allowed
    var kind = opts.packRole || opts.kind || (opts.followerCount != null ? "escort" : "swarm");
    if (dang < row.kinds[kind]) kind = "swarm";
    var count;
    if (opts.followerCount != null) count = opts.followerCount;
    else if (kind === "swarm") {
      count = dang <= 2 ? (5 + Math.floor(rng() * 3))                 // 5–7
            : dang <= 4 ? (7 + Math.floor(rng() * 3))                 // 7–9
            : (8 + Math.floor(rng() * 5));                            // 8–12 null
    }
    else if (kind === "logi") count = 5 + Math.floor(rng() * 3);       // 5–7 screen
    else if (kind === "tackle") count = 6 + Math.floor(rng() * 3);     // 6–8 web cloud
    else if (kind === "carrier") count = 5 + Math.floor(rng() * 3);    // capital + fat wing
    else if (kind === "peer") count = 6 + Math.floor(rng() * 3);       // gunship lead + mix
    else count = 4 + Math.floor(rng() * 3);
    count = clamp(count, 0, row.ships - 1);
    _gid += 1;
    var groupId = "grp_" + F.key + "_" + _gid;

    // Swarm/tackle leads stay small; peer = gunship (not capital); carrier rare boss.
    var leadRole = "officer";
    if (kind === "swarm" || kind === "escort") leadRole = (tricks && rng() < 0.55) ? "emp" : "fighter";
    else if (kind === "logi") leadRole = "logi";
    else if (kind === "tackle") leadRole = "webber";
    else if (kind === "carrier") leadRole = "carrier";
    else if (kind === "peer") leadRole = "officer"; // gunship-class perimeter gun

    if (TRICKS[leadRole]) tricks--;

    var leader = generateAlienShip(faction, leaderTier, {
      rng: rng, x: pos.x, y: pos.y, groupId: groupId, isLeader: true, ilvl: opts.ilvl,
      role: leadRole, packRole: leadRole === "officer" ? "officer" : leadRole,
      danger: dang, maxClass: kind === "carrier" ? "carrier" : kind === "peer" ? "gunship" : "raider"
    });
    leader.orbitRadius = leadRole === "carrier" ? 780
      : leadRole === "webber" || leadRole === "tackle" ? 220
      : leadRole === "emp" ? 300
      : leadRole === "logi" ? 460
      : leadRole === "officer" ? 620
      : 280;
    if (kind === "logi") leader.name = F.name + " Logi";
    if (kind === "tackle") leader.name = F.name + " Disruptor";
    if (kind === "carrier") leader.name = F.name + " Carrier";
    if (kind === "peer") leader.name = F.name + " Gunship";
    if (leader.shipClass === "gunship" || leader.shipClass === "carrier")
      attachSubsystems(leader, rng);

    var followers = [];
    for (var i = 0; i < count; i++) {
      var a = (i / Math.max(1, count)) * Math.PI * 2;
      var fRole = "fighter";
      if (kind === "tackle") fRole = (i % 2 === 0) ? "webber" : "neuter";
      else if (kind === "peer" && i === 0) fRole = "logi";
      else if (kind === "carrier") {
        // Capital wing: tacklers + EMP + siege on the perimeter (siege only when legal).
        if (i === 0) fRole = "webber";
        else if (i === 1) fRole = "emp";
        else if (i === 2) fRole = "bomber";
        else fRole = pickSpecialistRole(rng, dang);
      } else if (kind === "swarm" || kind === "escort") {
        // Swarm cloud: mostly close specialists + a few gun drones.
        fRole = (rng() < 0.62) ? pickSpecialistRole(rng, dang) : "fighter";
        // Keep siege roles rarer in pure swarms even when legal.
        if ((fRole === "torpedo" || fRole === "bomber") && rng() < 0.55) fRole = "webber";
      } else if (kind === "logi" && i === 0) fRole = "webber";
      if (TRICKS[fRole] && --tricks < 0 || (fRole === "bomber" || fRole === "torpedo") && --siege < 0) fRole = "fighter";
      var fTier = pickFollowerTier(dang, rng);
      var f = generateAlienShip(faction, fTier, {
        rng: rng, x: pos.x + Math.cos(a) * 70, y: pos.y + Math.sin(a) * 70,
        groupId: groupId, isLeader: false, ilvl: opts.ilvl,
        role: fRole, packRole: fRole, danger: dang
      });
      // Stagger orbits so the pack reads as a swarm, not a single ring.
      var baseOrb = roleOrbitRadius(f);
      f.orbitRadius = baseOrb + Math.round((i % 4) * 28 - 40);
      f._orbitSign = (i % 2 === 0) ? 1 : -1;
      followers.push(f);
    }
    return { leader: leader, followers: followers, groupId: groupId, packRole: kind };
  }

  // Player locked ANY member → the whole squad wakes and pathfinds toward the player.
  function activateGroup(alienOrId, allAliens) {
    var gid = (alienOrId && typeof alienOrId === "object") ? alienOrId.groupId : alienOrId;
    var n = 0;
    if (alienOrId && typeof alienOrId === "object" && !gid) { // solo alien, no squad
      if (alienOrId.state !== "DEAD") { wake(alienOrId); n = 1; }
      return n;
    }
    (allAliens || []).forEach(function (a) {
      if (a && a.groupId === gid && a.state !== "DEAD") { wake(a); n++; }
    });
    return n;
  }
  function wake(a) { a.state = "ALERT"; a.aggro = true; a._woken = true; }

  /* ── home: where a ship belongs, how far it follows (CONFIG.home) ─────────── */

  // alien.home = { kind, x, y } comes from the place that sends it (outpost, base, patrol); a ship without one belongs where it wakes.
  function homeRule(alien) {
    if (!alien.home) alien.home = { kind: "squad", x: alien.x, y: alien.y };
    return CONFIG.home[alien.home.kind];
  }
  // Break off: too far from home, or enough others are out there already. `player._out` counts them over one frame.
  function atLimit(alien, rule) {   // before the limit: it flies on while it turns, big ships for long
    var dx = alien.x - alien.home.x, dy = alien.y - alien.home.y, far = Math.hypot(dx, dy) || 1;
    return far + 3 / flightStats(alien).turn * Math.max(0, ((alien.vx || 0) * dx + (alien.vy || 0) * dy) / far) > rule.limit;
  }
  function mustTurnBack(alien, rule, player) {
    var far = dist(alien, alien.home);
    if (atLimit(alien, rule) || dist(player, alien.home) > rule.limit + 1500) return true;   // out of its reach, or the player long gone
    if (far < CONFIG.homePost + 150) return false;
    player._out = (player._out || 0) + 1;
    return player._out > spawnRow(alien._dangerLevel || alien._genDanger).ships;
  }
  function goHome(alien) { alien.state = "HOME"; alien.aggro = false; alien._homeT = 0; }
  function mendAtHome(alien, delta) {
    var hp = alien.hp; if (hp._sinceHit < 8) return;
    var k = delta / CONFIG.homeMend;
    hp.armor = Math.min(hp.armorMax, hp.armor + hp.armorMax * k);
    hp.hull = Math.min(hp.hullMax, hp.hull + hp.hullMax * k);
  }

  /* ── AI ──────────────────────────────────────────────────────────────────── */

  function regenTick(alien, delta, dtMs) {
    var hp = alien.hp; if (!hp) return;
    hp._sinceHit = (hp._sinceHit || 0) + delta;
    if (hp.shieldRegen > 0 && hp._sinceHit >= (hp.shieldDelay || 3))
      hp.shield = Math.min(hp.shieldMax, hp.shield + hp.shieldRegen * delta);
    if (hp.armorRepair > 0)
      hp.armor = Math.min(hp.armorMax, hp.armor + hp.armorRepair * delta);
    if (alien._hullRegenAmt > 0) {
      alien._hullRegenAccum += dtMs;
      while (alien._hullRegenAccum >= alien._hullRegenInterval) {
        alien._hullRegenAccum -= alien._hullRegenInterval;
        hp.hull = Math.min(hp.hullMax, hp.hull + alien._hullRegenAmt);
      }
    }
  }

  // Heavy-body avoidance. When the game tags an alien with `_avoid` (a list of
  // {x,y,r} circles — the site chunks it should flank around), blend a repulsion
  // into the pursuit heading so it curves around cover instead of grinding into
  // it. Each near chunk contributes an outward push plus a one-handed tangential
  // swirl so a head-on approach deflects to a side rather than stalling. Renormal-
  // ized to full speed → the alien still commits, just along a curved path. No
  // `_avoid` (all non-site combat) → returns null and the caller is unchanged.
  function avoidBlend(alien, vx, vy, speed) {
    var list = alien && alien._avoid;
    if (!list || !list.length || speed <= 0) return null;
    // read tunables lazily — CONFIG is a later const in the bundle (TDZ at module
    // load); by the time steering runs it is initialized. Absent (standalone node
    // require) → sane defaults.
    var AV = (typeof CONFIG !== "undefined" && CONFIG) ? CONFIG : {};
    var pad = AV.avoidPad || 150, push = AV.avoidPush || 0.35;
    var ux = vx / speed, uy = vy / speed;   // desired pursuit heading (unit)
    // The most threatening chunk is the closest one we are actually driving INTO;
    // anything already behind us is irrelevant (that check is what keeps pursuit
    // from decaying into a standoff once the chunk has been rounded).
    var best = null, bestP = 0;
    for (var i = 0; i < list.length; i++) {
      var c = list[i], dx = c.x - alien.x, dy = c.y - alien.y;
      var d = Math.hypot(dx, dy) || 0.001, reach = c.r + pad;
      if (d >= reach) continue;
      var nx = dx / d, ny = dy / d;
      if (nx * ux + ny * uy <= 0) continue;                 // chunk is behind — ignore
      var p = (reach - d) / pad; if (p > 1) p = 1;
      if (p > bestP) { bestP = p; best = { nx: nx, ny: ny, p: p }; }
    }
    if (!best) return null;
    // Steer along the chunk's tangent, taking whichever side still carries us
    // forward. Close in → almost pure tangent (slide around the hull); far out →
    // almost pure pursuit. A small outward term keeps the hull from being grazed.
    var tx = -best.ny, ty = best.nx;
    if (tx * ux + ty * uy < 0) { tx = -tx; ty = -ty; }
    var w = best.p;
    var bx = ux * (1 - w) + tx * w - best.nx * w * push;
    var by = uy * (1 - w) + ty * w - best.ny * w * push;
    var bl = Math.hypot(bx, by) || 1;
    return { vx: bx / bl * speed, vy: by / bl * speed };
  }

  // Smooth bank toward wantAngle (rad). Guns track independently of nose.
  function smoothTurn(alien, wantAngle, delta, turnRate) {
    var a = alien.angle || 0;
    var da = wantAngle - a;
    while (da > Math.PI) da -= Math.PI * 2;
    while (da < -Math.PI) da += Math.PI * 2;
    var max = (turnRate != null ? turnRate : TURN_RATE) * (delta || 0);
    if (Math.abs(da) <= max) alien.angle = wantAngle;
    else alien.angle = a + (da > 0 ? 1 : -1) * max;
  }

  function flightStats(alien) {
    var f = FLIGHT_BY_CLASS[alien.shipClass] || FLIGHT_BY_CLASS.fighter;
    var mul = alien.speed || 1;
    var turn = f.turn;
    if (alien._engineCrippled) {
      mul *= 0.35;
      turn *= 0.35;
    }
    if (alien._webT > 0) mul *= Math.max(0.25, 1 - (alien._webSlow || 0));   // stasis web
    return {
      maxSpeed: f.maxSpeed * mul,
      accel: f.accel * mul,
      turn: turn,
      orbit: f.orbit
    };
  }

  // Bank slowly toward desired heading, then thrust mostly along the nose
  // (EVE-style). Guns free-track — no need to face the target to fire.
  function accelToward(alien, dirX, dirY, wantSpeed, delta) {
    var fs = flightStats(alien);
    var dl = Math.hypot(dirX, dirY) || 1;
    var ux = dirX / dl, uy = dirY / dl;
    var targetSpd = clamp(wantSpeed, 0, fs.maxSpeed);
    var wantAng = Math.atan2(uy, ux);
    // Avoid: bias desired heading around cover, then bank.
    var tvx = ux * targetSpd, tvy = uy * targetSpd;
    var av = avoidBlend(alien, tvx, tvy, targetSpd || fs.maxSpeed);
    if (av) {
      wantAng = Math.atan2(av.vy, av.vx);
      ux = Math.cos(wantAng); uy = Math.sin(wantAng);
    }
    smoothTurn(alien, wantAng, delta, fs.turn);
    var nose = alien.angle || wantAng;
    var nx = Math.cos(nose), ny = Math.sin(nose);
    // Only burn hard when roughly pointed along the arc; otherwise coast while banking.
    var align = nx * ux + ny * uy; // -1..1
    var thrust = fs.accel * (delta || 0) * clamp(align, 0.15, 1);
    if (targetSpd > 8 && align > 0.05) {
      alien.vx = (alien.vx || 0) + nx * thrust;
      alien.vy = (alien.vy || 0) + ny * thrust;
    }
    // Glide / soft damp — keep arcs readable, bleed sideways slip
    var damp = Math.pow(0.985, (delta || 0) * 60);
    alien.vx = (alien.vx || 0) * damp;
    alien.vy = (alien.vy || 0) * damp;
    var spd = Math.hypot(alien.vx, alien.vy);
    if (spd > fs.maxSpeed) {
      alien.vx *= fs.maxSpeed / spd;
      alien.vy *= fs.maxSpeed / spd;
      spd = fs.maxSpeed;
    }
    // Nudge toward cruise speed along nose once aligned
    if (align > 0.7 && spd > 1) {
      var cruise = targetSpd;
      var errSpd = cruise - spd;
      var fix = clamp(errSpd * 0.08, -fs.accel * delta, fs.accel * delta);
      alien.vx += nx * fix;
      alien.vy += ny * fix;
    }
    alien.x += alien.vx * delta;
    alien.y += alien.vy * delta;
  }

  function steerTo(alien, tx, ty, speed, delta) {
    var dx = tx - alien.x, dy = ty - alien.y;
    var fs = flightStats(alien);
    var want = speed != null ? speed : fs.maxSpeed;
    accelToward(alien, dx, dy, want, delta);
  }

  function roleOrbitRadius(alien) {
    var roleBand = null;
    if (alien.packRole === "tackle" || alien.packRole === "webber") roleBand = 210;
    else if (alien.packRole === "neuter") roleBand = 240;
    else if (alien.packRole === "emp") roleBand = 320;
    else if (alien.packRole === "bomber") roleBand = 580;
    else if (alien.packRole === "torpedo") roleBand = 720;
    else if (alien.packRole === "logi") roleBand = 440;
    else if (alien.packRole === "carrier") roleBand = 780;
    else if (alien.packRole === "officer") roleBand = 620;
    else if (alien.packRole === "fighter" || alien.packRole === "swarm") roleBand = 260;
    if (alien.orbitRadius > 0) {
      var fs0 = flightStats(alien);
      return clamp(alien.orbitRadius, 160, Math.max(fs0.orbit * 1.35, 900));
    }
    if (roleBand != null) return roleBand;
    var fs = flightStats(alien);
    return fs.orbit || alien.preferredRange || 360;
  }

  // EVE-style orbit: glide on a clean circular arc. Guns free-track — facing
  // the target is NOT required. Mostly tangential thrust + soft radial correction.
  function holdRange(alien, px, py, desired, speed, delta) {
    if (alien._orbitSign == null)
      alien._orbitSign = (alien._jitter || 0) >= 0 ? 1 : -1;
    // Rarely reverse orbit direction — keeps long clean arcs.
    alien._strafeT = (alien._strafeT || 0) + delta;
    var flipEvery = (alien.shipClass === "carrier" || alien.shipClass === "gunship") ? 90 : 28;
    if (alien._strafeT > flipEvery) {
      alien._strafeT = 0;
      if (Math.random() < 0.06) alien._orbitSign *= -1;
    }

    var want = desired;
    if (alien.behavior === "kite") want *= 1.08;
    else if (alien.behavior === "advance") want *= 0.92;

    var dx = alien.x - px, dy = alien.y - py, d = Math.hypot(dx, dy) || 1;
    var ux = dx / d, uy = dy / d;           // radial: target → alien
    var sign = alien._orbitSign || 1;
    var tx = -uy * sign, ty = ux * sign;   // tangent (orbit direction)
    var err = d - want;

    // Blend: far = burn inward with some tangent; near = peel out; in-band = pure arc.
    var band = Math.max(40, want * 0.12);
    var mx, my;
    if (err > band) {
      // Too far — spiral in (more radial until near the band)
      var inW = clamp(err / Math.max(want, 1), 0.35, 0.85);
      mx = -ux * inW + tx * (1.15 - inW);
      my = -uy * inW + ty * (1.15 - inW);
    } else if (err < -band) {
      // Too close — spiral out
      mx = ux * 0.55 + tx * 0.85;
      my = uy * 0.55 + ty * 0.85;
    } else {
      // In band — almost pure tangential glide; tiny radial nudge
      var rk = clamp(-err / band, -0.35, 0.35);
      mx = tx + ux * rk;
      my = ty + uy * rk;
    }

    var fs = flightStats(alien);
    var wantSpd = speed != null ? Math.min(speed, fs.maxSpeed) : fs.maxSpeed;
    // Steady orbit cruise — capitals drift; tackle keeps speed up to re-web if you burn out.
    if (Math.abs(err) <= band) {
      wantSpd *= (alien.packRole === "tackle") ? 0.95
        : (alien.shipClass === "fighter" || alien.shipClass === "raider") ? 0.90
        : 0.82;
    } else if (err > band && (alien.packRole === "tackle" || alien.shipClass === "fighter")) {
      // Closing the gap: full burn to catch / web.
      wantSpd = fs.maxSpeed;
    }
    accelToward(alien, mx, my, wantSpd, delta);
  }

  // Pick player or escort drone. Tank drones pull more heat; closer = higher score.
  function pickCombatTarget(alien, player) {
    var ax = alien.x || 0, ay = alien.y || 0, dx = ax - (player.x || 0), dy = ay - (player.y || 0);
    var drone = null, bestS = 1 / Math.max(80, Math.sqrt(dx * dx + dy * dy));
    var fleet = player.fleet;
    for (var i = 0; fleet && i < fleet.length; i++) {
      var d = fleet[i];
      if (!d || (d.hp != null && d.hp <= 0)) continue;
      var threat = d.cls === "tank" ? 2.6 : 1.35;
      dx = ax - (d.x || 0); dy = ay - (d.y || 0);
      var s = threat / Math.max(60, Math.sqrt(dx * dx + dy * dy));
      if (s > bestS) { bestS = s; drone = d; }
    }
    return drone ? { kind: "drone", x: drone.x, y: drone.y, ref: drone, drone: drone }
      : { kind: "player", x: player.x || 0, y: player.y || 0, ref: player, drone: null };
  }

  function hitDrone(drone, amount) {
    if (!drone || amount <= 0) return false;
    var left = amount;
    if ((drone.shield || 0) > 0) {
      var take = Math.min(drone.shield, left);
      drone.shield -= take; left -= take;
    }
    if (left > 0) drone.hp = Math.max(0, (drone.hp || 0) - left);
    return (drone.hp || 0) <= 0;
  }

  function findLeaderAlive(allAliens, gid) {
    if (!allAliens || !gid) return null;
    for (var i = 0; i < allAliens.length; i++) {
      var a = allAliens[i];
      if (a && a.groupId === gid && a.isLeader && a.state !== "DEAD" && a.hp && a.hp.hull > 0) return a;
    }
    return null;
  }

  // Guns free-track — range check only, no facing requirement.
  function tickLogi(alien, allAliens, delta) {
    alien._logiBeam = null;
    if (!alien.logiRate || !allAliens) return;
    var best = null, bd = 1e9;
    for (var i = 0; i < allAliens.length; i++) {
      var a = allAliens[i];
      if (!a || a === alien || a.state === "DEAD" || a.groupId !== alien.groupId || !a.hp) continue;
      var need = (a.hp.shieldMax || 0) - (a.hp.shield || 0);
      if (need < 6) continue;
      var dd = dist(alien, a);
      if (dd > 540) continue;
      if (dd < bd) { bd = dd; best = a; }
    }
    if (!best) return;
    best.hp.shield = Math.min(best.hp.shieldMax, best.hp.shield + alien.logiRate * delta);
    alien._logiBeam = { x: best.x, y: best.y, id: best.id };
  }

  function tryFire(alien, target, player) {
    var Combat = CB();
    if (!Combat || alien._fireCd > 0) return { fired: false, shot: null, killedDrone: false };
    if (alien._weaponsCrippled) return { fired: false, shot: null, killedDrone: false };
    if ((alien._empT || 0) > 0 || alien._blind) return { fired: false, shot: null, killedDrone: false };   // _blind: rock between (the host says so)
    // Energy neut stretches fire cooldown (slower volleys / weaker logi tempo).
    if ((alien._neutT || 0) > 0 && alien._fireCd > 0) {
      /* already waiting */
    }
    var w = alien.weapon, range = (w && w.weapon && w.weapon.range) || 0;
    if (!target || dist(alien, target) > range) return { fired: false, shot: null, killedDrone: false };

    // Drone hulls are flat shield/hp — not the 3-layer player model.
    if (target.kind === "drone" && target.drone) {
      var base = alien.weaponDmg != null ? alien.weaponDmg : 10;
      var mult = 0.85;
      var killed = hitDrone(target.drone, base * mult);
      alien._fireCd = alien._fireCdMax;
      return { fired: true, shot: { ok: true, hit: true, damage: base * mult, drone: true }, killedDrone: killed };
    }

    var tgtObj = target.ref || target;
    // Capitals free-track with a slightly softer transversal hit so long orbits still land.
    var npcHit = (alien.shipClass === "carrier" || alien.shipClass === "gunship") ? 0.16 : 0.10;
    var shot = Combat.fireWeapon(w, tgtObj, [tgtObj], {
      x: alien.x, y: alien.y,
      vx: alien.vx || 0, vy: alien.vy || 0,
      weaponDmg: alien.weaponDmg, fireRate: alien.fireRate,
      transversal: true, hitBonus: npcHit - (target.kind === "player" && player.evade || 0)   // a dodging ship is missed more
    });
    if (shot && shot.ok) {
      var cd = alien._fireCdMax || 1000;
      if ((alien._neutT || 0) > 0) cd *= (1 + (alien._neutDrain || 0.5));
      alien._fireCd = cd;
      // Player hit feedback (shield flash / crunch) — damage already on shared hp ref.
      if (shot.hit && target.kind === "player" && player && typeof player.onAlienHit === "function")
        player.onAlienHit(shot, alien);
      return { fired: true, shot: shot, killedDrone: false };
    }
    return { fired: false, shot: shot, killedDrone: false };
  }

  // Advance one alien: regen, state machine, movement, and (in COMBAT) firing.
  // delta is seconds. Mutates alien; returns { state, fired, shot, scattering? }.
  // playerState may include .fleet: [{x,y,hp,shield,cls,id}] wing drones.
  function updateAlienAI(alien, playerState, allAliens, delta) {
    if (!alien) return null;
    delta = delta || 0;
    var dtMs = delta * 1000;
    var player = playerState || { x: 0, y: 0 };

    if (alien.hp && alien.hp.hull <= 0) { alien.state = "DEAD"; alien.vx = 0; alien.vy = 0; return { state: "DEAD", fired: false, shot: null }; }

    regenTick(alien, delta, dtMs);
    alien._fireCd -= dtMs;
    // Keep hardpoint positions glued to the hull (lock / draw / fire).
    if (alien.subsystems) syncSubsystems(alien);

    // Leader-death scatter: first frame the leader is gone, scatter for SCATTER_TIME.
    if (!alien.isLeader && alien.groupId && alien.state !== "IDLE" && alien.state !== "DEAD") {
      if (!findLeaderAlive(allAliens, alien.groupId) && !alien._leaderDeadHandled) {
        alien._scatterT = SCATTER_TIME; alien._leaderDeadHandled = true;
      }
    }
    if (alien._scatterT > 0) alien._scatterT = Math.max(0, alien._scatterT - delta);

    var speed = BASE_SPEED * (alien.speed || 1);
    // Player stasis web: age and apply slow while tagged.
    if (alien._webT > 0) {
      alien._webT = Math.max(0, alien._webT - delta);
      if (alien._webT <= 0) alien._webSlow = 0;
    }
    if (alien._empT > 0) alien._empT = Math.max(0, alien._empT - delta);
    if (alien._neutT > 0) {
      alien._neutT = Math.max(0, alien._neutT - delta);
      if (alien._neutT <= 0) alien._neutDrain = 0;
    }

    if (alien._scatterT > 0 && !(alien.home && atLimit(alien, homeRule(alien)))) {   // flee erratically away from the player, then resume
      var sa = Math.atan2(alien.y - player.y, alien.x - player.x) + (alien._jitter || 0);
      steerTo(alien, alien.x + Math.cos(sa) * 300, alien.y + Math.sin(sa) * 300, speed, delta);
      return { state: alien.state, scattering: true, fired: false, shot: null };
    }

    var fired = false, shot = null, killedDrone = false;
    var ward = alien.ward, tgt = ward || pickCombatTarget(alien, player);   // ward: { x, y } it stays with while it is awake, and does not shoot
    var dp = dist(alien, tgt);
    var desired = ward ? 150 : roleOrbitRadius(alien);
    var retreatAt = (alien.retreatHull != null && alien.retreatHull > 0) ? alien.retreatHull : SOFT_RETREAT;
    var fs = flightStats(alien);
    var cruise = fs.maxSpeed;
    var rule = alien.state !== "IDLE" || alien.home ? homeRule(alien) : null, atHome = rule && dist(alien, alien.home) < CONFIG.homePost, near = rule && dist(player, alien.home) < rule.wake;
    if (rule && (alien.state === "APPROACH" || alien.state === "COMBAT") && mustTurnBack(alien, rule, player)) goHome(alien);

    switch (alien.state) {
      case "IDLE":                               // dormant until activateGroup wakes it, or the player comes back
        if (!rule) break;
        if (alien._woken && near) wake(alien);
        else if (alien._woken && !atHome) goHome(alien);
        else mendAtHome(alien, delta);
        break;
      case "HOME":                               // breaks off: does not fire, turns only on whoever hits it or comes to its home
        alien._raidTraderId = null;              // no trader is worth another turn (npc_traders.js would send it off again)
        alien._homeT = (alien._homeT || 0) + delta;
        if (dist(alien, alien.home) < rule.limit * 0.7 && (near || alien._homeT > 4 && alien.hp._sinceHit < 0.5 && dist(player, alien.home) < rule.limit)) { wake(alien); break; }
        if (dist(alien, alien.home) < 150) { alien.state = "IDLE"; alien.vx = alien.vy = 0; break; }
        steerTo(alien, alien.home.x, alien.home.y, Math.min(cruise, 30 + dist(alien, alien.home) * fs.turn * 0.45), delta);   // slower near it: a fast one would circle it for ever
        break;
      case "ALERT":
        alien.state = "APPROACH";
        steerTo(alien, tgt.x, tgt.y, cruise, delta);
        break;
      case "APPROACH":
        if (dp <= desired + 140) alien.state = "COMBAT";
        else steerTo(alien, tgt.x, tgt.y, cruise, delta);
        break;
      case "COMBAT":
        if (alien.hp.hull / alien.hp.hullMax < retreatAt) { alien.state = "RETREAT"; break; }
        holdRange(alien, tgt.x, tgt.y, desired, cruise, delta);
        if (ward) break;
        if (alien.logiRate > 0) {
          var savedLogi = alien.logiRate;
          if ((alien._neutT || 0) > 0) alien.logiRate *= Math.max(0.15, 1 - (alien._neutDrain || 0.5));
          tickLogi(alien, allAliens, delta);
          alien.logiRate = savedLogi;
        }
        // Tackle + specialists: web/scram/neut/EMP/siege kits.
        tickSpecialistKit(alien, tgt, player, delta);
        if (alien.scramble || alien.packRole === "tackle" || alien.packRole === "webber") {
          var td = dist(alien, player);
          if (td < 380) player.scrambled = true;
        }
        var r = tryFire(alien, tgt, player);
        fired = r.fired; shot = r.shot; killedDrone = !!r.killedDrone;
        break;
      case "RETREAT":
        // Home, and behind it from the player's side, until the hull is well above the threshold again
        if (alien.hp.hull / alien.hp.hullMax >= retreatAt + 0.12) { alien.state = near ? "COMBAT" : "HOME"; break; }
        mendAtHome(alien, delta);
        var hd = dist(alien.home, player) || 1, hx = alien.home.x + (alien.home.x - player.x) / hd * CONFIG.homeHide, hy = alien.home.y + (alien.home.y - player.y) / hd * CONFIG.homeHide;
        if (Math.hypot(hx - alien.x, hy - alien.y) > 80) steerTo(alien, hx, hy, cruise, delta);
        else { alien.vx = 0; alien.vy = 0; }
        break;
      default: break;
    }
    return { state: alien.state, fired: fired, shot: shot, killedDrone: killedDrone };
  }

  /* ── specialist module use ───────────────────────────────────────────────── */

  function findSignatureItem(alien) {
    if (!alien || !alien.items || !alien.signatureBase) return null;
    for (var i = 0; i < alien.items.length; i++)
      if (alien.items[i] && alien.items[i].base === alien.signatureBase) return alien.items[i];
    return null;
  }

  function tickSpecialistKit(alien, tgt, player, delta) {
    if (!alien || !SPECIALISTS[alien.packRole]) return;
    alien._specCd = (alien._specCd || 0) - delta;
    if (alien._specCd > 0) return;
    var spec = SPECIALISTS[alien.packRole];
    var dPlayer = dist(alien, player);
    var dTgt = tgt ? dist(alien, tgt) : dPlayer;
    var item = findSignatureItem(alien);
    var sk = item && item.skill;

    if (alien.packRole === "webber" && dPlayer < 360) {
      player._webT = Math.max(player._webT || 0, 3.2);
      player._webSlow = Math.max(player._webSlow || 0, 0.4);
      if (player.vx != null) { player.vx *= 0.72; player.vy *= 0.72; }
      alien._specCd = 5.5;
      if (typeof player.onSpecialistProc === "function") player.onSpecialistProc("web", alien);
      return;
    }
    if (alien.packRole === "neuter" && dPlayer < 400) {
      if (player.fuel != null) player.fuel = Math.max(0, player.fuel - NEUT_FUEL);
      player.scrambled = true;
      alien._specCd = 6.0;
      if (typeof player.onSpecialistProc === "function") player.onSpecialistProc("neut", alien);
      return;
    }
    if (alien.packRole === "emp" && dTgt < 520) {
      // Instant close EMP, or lob a hostile warhead if the game provides a spawn hook.
      var empMs = (sk && sk.emp_ms) || 2800;
      if (typeof player.spawnHostileSkillShot === "function" && dTgt > 220) {
        player.spawnHostileSkillShot({
          kind: "emp_bomb", hostile: true,
          x: alien.x, y: alien.y, target: player, targetId: "player",
          speed: 480, color: "#b06cff", empMs: empMs, aoe: 90
        });
      } else {
        player._empT = Math.max(player._empT || 0, empMs / 1000);
      }
      alien._specCd = 9.0;
      if (typeof player.onSpecialistProc === "function") player.onSpecialistProc("emp", alien);
      return;
    }
    if (alien.packRole === "torpedo" && dTgt < 1100 && typeof player.spawnHostileSkillShot === "function") {
      var dmg = (sk && sk.damage) || 180;
      player.spawnHostileSkillShot({
        kind: "heavy_torpedo", hostile: true,
        x: alien.x, y: alien.y, target: player, targetId: "player",
        speed: 340, color: "#ff9a3c",
        dmgShield: dmg, dmgArmor: dmg, dmgHull: dmg * 1.05, aoe: 0
      });
      alien._specCd = 11.0;
      if (typeof player.onSpecialistProc === "function") player.onSpecialistProc("torpedo", alien);
      return;
    }
    if (alien.packRole === "bomber" && dTgt < 900 && typeof player.spawnHostileSkillShot === "function") {
      var bd = (sk && sk.damage) || 85;
      player.spawnHostileSkillShot({
        kind: "cluster_bomb", hostile: true,
        x: alien.x, y: alien.y, target: player, targetId: "player",
        speed: 420, color: "#57d1c9",
        dmgShield: bd, dmgArmor: bd, dmgHull: bd, aoe: 260
      });
      alien._specCd = 9.5;
      if (typeof player.onSpecialistProc === "function") player.onSpecialistProc("bomber", alien);
    }
  }

  /* ── loot ────────────────────────────────────────────────────────────────── */

  // Equipped items roll for drops; signature module is much more likely
  // (killing a bomber teaches bombs).
  function getDrops(alien, opts) {
    opts = opts || {};
    var Items = IS();
    if (!Items || !alien || !alien.items) return [];
    var rng = opts.rng || Math.random;
    var chance = DROP_CHANCE[alien.tier] != null ? DROP_CHANCE[alien.tier] : 0.30;
    var shipIdx = TIER_ORDER.indexOf(alien.tier); if (shipIdx < 0) shipIdx = 0;
    var sig = alien.signatureBase;
    var out = [];
    alien.items.forEach(function (it) {
      if (!it) return;
      var c = chance;
      if (sig && it.base === sig) c = Math.min(0.92, chance + 0.55); // signature bias
      else if (it.weapon) c = chance * 0.85;
      if (rng() >= c) return;
      var idx = rng() < 0.5 ? shipIdx : Math.max(0, shipIdx - 1);
      // Signature often drops at full ship tier.
      if (sig && it.base === sig && rng() < 0.65) idx = shipIdx;
      out.push(Items.generateItem(it.base, TIER_ORDER[idx], { ilvl: alien.ilvl, rng: rng, faction: alien.faction }));
    });
    // If nothing dropped but this was a specialist, still roll a chance at the signature.
    if (!out.length && sig && rng() < 0.40) {
      out.push(Items.generateItem(sig, TIER_ORDER[shipIdx], { ilvl: alien.ilvl, rng: rng, faction: alien.faction }));
    }
    return out;
  }

  /* ── drawing (world-space ship only — never HUD) ─────────────────────────── */

  function project(camera, wx, wy) {
    var c = camera || {}, z = c.zoom || 1;
    return { x: (wx - (c.x || 0)) * z + (c.offX || 0), y: (wy - (c.y || 0)) * z + (c.offY || 0) };
  }

  function drawAlienShip(ctx, alien, camera) {
    if (!ctx || !alien) return;
    var z = (camera && camera.zoom) || 1;
    var p = project(camera, alien.x, alien.y);
    var s = 12 * z;
    var ang = alien.angle || 0;
    // hull triangle
    ctx.save && ctx.save();
    ctx.fillStyle = alien.color || "#e8edf4";
    ctx.strokeStyle = "#0d1017";
    ctx.beginPath();
    ctx.moveTo(p.x + Math.cos(ang) * s, p.y + Math.sin(ang) * s);
    ctx.lineTo(p.x + Math.cos(ang + 2.5) * s, p.y + Math.sin(ang + 2.5) * s);
    ctx.lineTo(p.x + Math.cos(ang - 2.5) * s, p.y + Math.sin(ang - 2.5) * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // shield ring proportional to remaining shield
    var hp = alien.hp || {};
    if (hp.shieldMax > 0) {
      ctx.globalAlpha = 0.6 * clamp((hp.shield || 0) / hp.shieldMax, 0, 1);
      ctx.strokeStyle = "#4ad2ff";
      ctx.beginPath();
      ctx.arc(p.x, p.y, s + 4 * z, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    // hull bar + name for leaders / damaged ships
    var barW = 26 * z;
    ctx.fillStyle = "#1c2430";
    ctx.fillRect(p.x - barW / 2, p.y - s - 8 * z, barW, 3 * z);
    ctx.fillStyle = "#ff5060";
    ctx.fillRect(p.x - barW / 2, p.y - s - 8 * z, barW * clamp((hp.hull || 0) / (hp.hullMax || 1), 0, 1), 3 * z);
    if (alien.isLeader) {
      ctx.fillStyle = alien.color || "#e8edf4";
      ctx.font = "bold " + Math.max(1, Math.round(8 * z)) + "px monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "bottom";
      ctx.fillText(alien.name || alien.faction, p.x, p.y - s - 11 * z);
    }
    ctx.restore && ctx.restore();
  }

  /* ── inspection ──────────────────────────────────────────────────────────── */

  function initFactions() { _count = 0; _gid = 0; return getState(); }
  function getState() { return { factions: Object.keys(FACTIONS).length, generated: _count, groups: _gid }; }

  /* ── selfTest ────────────────────────────────────────────────────────────── */

  function makeStubCtx(ops) {
    var names = ["save", "restore", "beginPath", "closePath", "moveTo", "lineTo",
      "arc", "arcTo", "rect", "fill", "stroke", "fillRect", "strokeRect",
      "clearRect", "fillText", "strokeText", "clip", "setLineDash"];
    var c = {};
    names.forEach(function (n) { c[n] = function () { ops.push([n, Array.prototype.slice.call(arguments)]); }; });
    return c;
  }
  function seedRng(seed) {
    var t = seed >>> 0;
    return function () { t = (t + 0x6D2B79F5) >>> 0; var r = Math.imul(t ^ (t >>> 15), 1 | t); r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r; return ((r ^ (r >>> 14)) >>> 0) / 4294967296; };
  }

  function selfTest() {
    var fails = [];
    function check(cond, msg) { if (!cond) fails.push("FAIL: " + msg); }

    try {
      if (!IS() || !EQ()) { return ["FAIL: ForgeItemSystem + ForgeEquipment must load before faction"]; }
      initFactions();
      var rng = seedRng(4242);

      // 1. Vex interceptor: same-rules fighter hull, laser, fast.
      var vex = generateAlienShip("vex", "normal", { rng: rng, x: 0, y: 0, role: "fighter" });
      check(vex.faction === "vex" && vex.name === "Vex Scout", "vex name/faction wrong: " + vex.name);
      check(vex.weapon && vex.weapon.weapon && vex.weapon.weapon.type === "laser", "vex should carry a laser");
      check(vex.hullKey === "npc_fighter", "vex fighter should use npc_fighter hull, got " + vex.hullKey);
      check(vex.hp.shieldMax >= 45 && vex.hp.hullMax >= 25, "vex fighter pools too small: " + vex.hp.shieldMax + "/" + vex.hp.hullMax);
      check(vex.scanRange >= 700, "vex scanRange should be ≥700, got " + vex.scanRange);
      check(vex.speed > 1.2, "vex fighter should be fast, got " + vex.speed);
      check(vex.state === "IDLE" && vex.hp.shield === vex.hp.shieldMax, "new ship starts IDLE at full shield");

      // 2. Krag: heavily armored, cannon, resist above base, high damage (damage rig).
      var krag = generateAlienShip("krag", "elite", { rng: rng, role: "officer", isLeader: true, danger: 5 });
      check(krag.weapon.weapon.type === "cannon", "krag should carry a cannon");
      check(krag.hp.armorMax > 400, "krag officer armor should be player-grade, got " + krag.hp.armorMax);
      check(krag.hp.res.armor > 0.1, "krag armor resist should exceed 0.1, got " + krag.hp.res.armor);
      check(krag.weaponDmg > 10, "krag should have real guns, got " + krag.weaponDmg);
      check(krag.hp.armorRepair >= 1, "krag should have an armor repair rate, got " + krag.hp.armorRepair);
      check(krag.items.some(function (i) { return i.base === "armor_repair_module"; }), "krag loadout should include armor repair");

      // 3. Nox: missile with the 40-ammo rig + passive hull regen module.
      var nox = generateAlienShip("nox", "rare", { rng: rng, role: "officer" });
      check(nox.weapon.weapon.type === "missile", "nox should carry a missile");
      check(nox.weapon.ammo === 40 && nox.ammoMax === 40, "nox missile ammo rig should start at 40, got " + nox.weapon.ammo);
      check(nox.hp.hullMax >= 150, "nox officer hull should be solid, got " + nox.hp.hullMax);
      check(nox._hullRegenAmt === 5 && nox._hullRegenInterval === 10000, "nox should regen 5 hull / 10s");
      check(nox.items.some(function (i) { return i.base === "hull_repair_module"; }), "nox loadout must include the hull repair module");

      // 4. Passive hull regen actually ticks (5 hull every 10s).
      nox.hp.hull = 50;
      updateAlienAI(nox, { x: 99999, y: 0 }, [], 10);  // 10 s elapsed, out of range → no combat
      check(nox.hp.hull === 55, "nox hull should regen 50→55 after 10s, got " + nox.hp.hull);

      // 5. Group: elite swarm lead (fighter/EMP closer) + specialist wing, shared id.
      var grp = generateGroup("vex", { x: 0, y: 0 }, { rng: seedRng(7), leaderTier: "elite", followerCount: 3, packRole: "swarm", danger: 4 });
      check(grp.leader.isLeader && grp.leader.tier === "elite" && grp.leader.orbitRadius >= 200,
        "leader wrong orbit=" + grp.leader.orbitRadius);
      check(grp.followers.length === 3, "should spawn 3 followers, got " + grp.followers.length);
      var small = generateGroup("vex", { x: 0, y: 0 }, { rng: seedRng(3), followerCount: 2, leaderTier: "rare" });
      check(small.followers.length === 2, "followerCount 2 must spawn 2, got " + small.followers.length);
      // Specialist orbits span close web (~170) through siege (~720); stagger stays in band.
      check(grp.followers.every(function (f) { return f.groupId === grp.groupId && !f.isLeader && f.orbitRadius >= 150 && f.orbitRadius <= 800; }),
        "followers should share groupId and orbit 150–800: " + grp.followers.map(function (f) { return f.orbitRadius; }));
      var logiG = generateGroup("vex", { x: 0, y: 0 }, { rng: seedRng(19), packRole: "logi", followerCount: 3, leaderTier: "rare", danger: 5 });
      check(logiG.leader.packRole === "logi" && logiG.leader.logiRate > 0, "logi pack leader should transmit shields");
      check(logiG.followers.some(function (f) { return f.packRole === "webber" || f.packRole === "fighter"; }),
        "logi screen should include support wing");

      // 5b. No squad is more than CONFIG.spawn allows at its danger, whatever is asked for.
      ["swarm", "escort", "tackle", "logi", "peer", "carrier"].forEach(function (kind, k) {
        for (var d = 1; d <= 9; d++) for (var n = 0; n < 12; n++) {
          var g = generateGroup("vex", { x: 0, y: 0 }, { rng: seedRng(1000 + n + d * 20 + k * 200), leaderTier: "elite", followerCount: 14, packRole: kind, danger: d });
          var all = [g.leader].concat(g.followers), row = spawnRow(d), of = function (roles) { return all.filter(function (a) { return roles.indexOf(a.packRole) !== -1; }).length; };
          check(all.length === row.ships && of(["webber", "neuter", "emp", "tackle"]) <= row.tricks && of(["bomber", "torpedo"]) <= row.siege
            && all.every(function (a) { return lower(CLASS_ORDER, a.shipClass, row.hull) === a.shipClass && lower(TIER_ORDER, a.tier, a.isLeader ? row.lead : row.crew) === a.tier; }),
            kind + " at danger " + d + " breaks the table");
        }
      });

      // 5c. High-SEC fits + HP scale: null-sec officers out-tank / out-gun dock rats.
      var softOff = generateAlienShip("vex", "rare", { rng: seedRng(9), role: "officer", danger: 1 });
      var hardOff = generateAlienShip("vex", "rare", { rng: seedRng(9), role: "officer", danger: 9 });
      check(hardOff.items.length > softOff.items.length,
        "SEC9 officer should carry more modules than SEC1 (" + hardOff.items.length + " vs " + softOff.items.length + ")");
      check(hardOff.ilvl > softOff.ilvl, "SEC9 ilvl must exceed SEC1 (" + hardOff.ilvl + " vs " + softOff.ilvl + ")");
      // applyDangerToShip is game-global; when present, HP must scale for hullKey ships.
      if (typeof applyDangerToShip === "function") {
        var s1 = generateAlienShip("krag", "normal", { rng: seedRng(11), role: "fighter", danger: 1 });
        var s9 = generateAlienShip("krag", "normal", { rng: seedRng(11), role: "fighter", danger: 9 });
        var h1 = s1.hp.hullMax, d1 = s1.weaponDmg;
        applyDangerToShip(s1, 1); applyDangerToShip(s9, 9);
        check(s9.hp.hullMax > s1.hp.hullMax * 2.5,
          "SEC9 hull after danger scale must dwarf SEC1 (" + s9.hp.hullMax + " vs " + s1.hp.hullMax + ")");
        check(s9.weaponDmg > s1.weaponDmg * 2.5,
          "SEC9 weaponDmg must dwarf SEC1 (" + s9.weaponDmg + " vs " + s1.weaponDmg + ")");
        check(s1.hp.hullMax > h1 * 0.4 && s1.weaponDmg > d1 * 0.4, "SEC1 scale must still apply to hullKey ships");
      }

      // 6. activateGroup wakes the whole squad on a single lock-on.
      var squad = [grp.leader].concat(grp.followers);
      check(activateGroup(grp.followers[0], squad) === 4, "locking one member should wake all 4");
      check(squad.every(function (a) { return a.state === "ALERT" && a.aggro; }), "all squad members should be ALERT");

      // 7. AI progression ALERT → APPROACH → COMBAT, and it fires once in range.
      // Start inside cruise reach — thruster+glide needs time, not a 2km snap.
      var player = { id: "player", x: 300, y: 0, vx: 0, vy: 0,
        hp: { shield: 200, shieldMax: 200, armor: 100, armorMax: 100, hull: 100, hullMax: 100, res: { shield: 0, armor: 0, hull: 0 } },
        hits: 0 };
      player.onAlienHit = function () { player.hits++; };
      var lead = grp.leader; lead.x = 900; lead.y = 0; lead.state = "ALERT"; lead.vx = 0; lead.vy = 0;
      var sawApproach = false, sawCombat = false, everFired = false;
      for (var t = 0; t < 480; t++) {
        var ev = updateAlienAI(lead, player, squad, 1 / 30);
        if (ev.state === "APPROACH") sawApproach = true;
        if (ev.state === "COMBAT") sawCombat = true;
        if (ev.fired) everFired = true;
      }
      check(sawApproach, "leader should pass through APPROACH");
      check(sawCombat, "leader should reach COMBAT");
      check(everFired, "leader should fire in COMBAT (combat.js present)");
      check(player.hp.shield < 200, "player should have taken alien fire, shield=" + player.hp.shield);

      // 8. Home: a hurt ship flees to it, a drawn out one breaks off at the limit, does not fire, and rests there; the table caps how many follow.
      var foe = function (id, danger) { var a = generateAlienShip("nox", "normal", { rng: seedRng(id), x: id * 20, y: 0, role: "fighter", danger: danger }); activateGroup(a, [a]); return a; };
      var hurt = foe(3, 1); hurt._hullRegenAmt = 0; hurt.state = "COMBAT"; hurt.x = 1500; hurt.home = { kind: "squad", x: 0, y: 0 }; hurt.hp.hull = hurt.hp.hullMax * 0.2;
      var far = { x: 1700, y: 0 };
      check(updateAlienAI(hurt, far, [hurt], 0.1).state === "RETREAT", "low-hull nox should RETREAT, got " + hurt.state);
      for (t = 0; t < 300; t++) updateAlienAI(hurt, far, [hurt], 1 / 30);
      check(hurt.x < 700, "a hurt ship should flee home, is at " + hurt.x);
      var one = foe(1, 1), run = { x: 0, y: 0, hp: { shield: 1e9, shieldMax: 1e9, armor: 1, armorMax: 1, hull: 1, hullMax: 1, res: {} } }, out = 0, shots = 0;
      for (t = 0; t < 1800; t++) { run.x = Math.min(9000, run.x + 10); run._out = 0; var ho = updateAlienAI(one, run, [one], 1 / 30); out = Math.max(out, dist(one, one.home)); if (ho.state === "HOME" && ho.fired) shots++; }
      check(out > 1500 && out < CONFIG.home.squad.limit, "should follow to its limit, went " + Math.round(out));
      check(one.state === "IDLE" && dist(one, one.home) < CONFIG.homePost && !shots, "should be home and quiet, is " + one.state + " at " + Math.round(dist(one, one.home)));
      var ten = []; for (t = 0; t < 10; t++) ten.push(foe(t + 20, 2));
      for (t = 0; t < 240; t++) { run.x = 2500; run._out = 0; ten.forEach(function (a) { updateAlienAI(a, run, ten, 1 / 30); }); }
      check(ten.filter(function (a) { return dist(a, a.home) > CONFIG.homePost + 200; }).length <= spawnRow(2).ships, "no more than the table's number may follow");

      // 9. Leader death → followers scatter for ~3s, then resume.
      var grp2 = generateGroup("krag", { x: 0, y: 0 }, { rng: seedRng(11), leaderTier: "rare", followerCount: 2, packRole: "swarm" });
      var squad2 = [grp2.leader].concat(grp2.followers);
      squad2.forEach(function (a) { a.state = "COMBAT"; });
      grp2.leader.hp.hull = 0;
      updateAlienAI(grp2.leader, { x: 0, y: 0 }, squad2, 0.1); // leader → DEAD
      var fol = grp2.followers[0];
      var evS = updateAlienAI(fol, { x: 0, y: 0 }, squad2, 0.1);
      check(evS.scattering === true && fol._scatterT > 0, "follower should scatter when leader dies");
      for (var s = 0; s < 40; s++) updateAlienAI(fol, { x: 0, y: 0 }, squad2, 0.1); // 4s
      check(fol._scatterT === 0, "scatter should end after ~3s");

      // 10. getDrops: forced drops re-roll from the ship's own item bases at valid tiers.
      var dropAll = getDrops(krag, { rng: function () { return 0; } }); // rng 0 → always drop, same tier
      check(dropAll.length === krag.items.length, "rng<chance should drop every item, got " + dropAll.length);
      check(dropAll.every(function (d) { return krag.items.some(function (it) { return it.base === d.base; }) && TIER_ORDER.indexOf(d.tier) !== -1; }),
        "drops must come from the ship's bases at valid tiers");
      var dropNone = getDrops(krag, { rng: function () { return 0.99; } });
      check(dropNone.length === 0, "rng>chance should drop nothing");

      // 11. dead ship: AI returns DEAD, halts.
      var dead = generateAlienShip("vex", "normal", { rng: seedRng(1) });
      dead.hp.hull = 0;
      check(updateAlienAI(dead, player, [], 0.1).state === "DEAD", "hull 0 → DEAD");

      // 12. drawAlienShip headless-safe.
      var ops = [];
      drawAlienShip(makeStubCtx(ops), grp.leader, { x: 0, y: 0, zoom: 1, offX: 195, offY: 350 });
      check(ops.some(function (o) { return o[0] === "fill"; }), "drawAlienShip should fill the hull");
      drawAlienShip(null, grp.leader, {}); // headless no-op

      // 13. Unknown faction throws; getState counts.
      var threw = false; try { generateAlienShip("zorg", "normal"); } catch (e) { threw = true; }
      check(threw, "unknown faction should throw");
      check(getState().factions === 4, "there should be 3 navies + pirate raiders");
      var pir = generateAlienShip("pirate", "rare", { rng: seedRng(9), x: 0, y: 0, role: "fighter" });
      check(pir.faction === "pirate" && /Pirate/.test(pir.name), "pirate hull should name a raider, got " + pir.name);

      // 14. Gunship/carrier hardpoints: lock hull only after all subs down.
      var peer = generateGroup("vex", { x: 0, y: 0 }, { rng: seedRng(42), packRole: "peer", followerCount: 2, danger: 5 });
      check(peer.leader.shipClass === "gunship" || peer.leader.shipClass === "carrier",
        "peer lead should be gunship/carrier, got " + peer.leader.shipClass);
      check(peer.leader.subsystems && peer.leader.subsystems.length === 3, "gunship should attach 3 hardpoints");
      check(hullExposed(peer.leader) === false, "hull should stay locked while hardpoints live");
      peer.leader.subsystems.forEach(function (sub) {
        var exposed = onSubsystemDestroyed(sub, peer.leader);
        check(sub.dead === true, "destroyed hardpoint should be dead");
        if (sub.subKind === "shield") check(peer.leader._subShieldDown === true, "shield gen down flag");
        if (sub.subKind === "engines") check(peer.leader._engineCrippled === true, "engines crippled flag");
        if (sub.subKind === "weapons") check(peer.leader._weaponsCrippled === true, "weapons crippled flag");
        if (exposed) check(hullExposed(peer.leader) === true, "final hardpoint should expose hull");
      });
      check(hullExposed(peer.leader) === true, "all hardpoints down → hull exposed");
      var cap = generateGroup("krag", { x: 10, y: 10 }, { rng: seedRng(7), packRole: "carrier", followerCount: 2, danger: 9 });
      check(cap.leader.subsystems && cap.leader.subsystems.length === 3, "carrier should attach 3 hardpoints");
      var swarm = generateGroup("nox", { x: 0, y: 0 }, { rng: seedRng(3), packRole: "swarm", followerCount: 3 });
      check(!swarm.leader.subsystems || swarm.leader.subsystems.length === 0
        || (swarm.leader.shipClass !== "gunship" && swarm.leader.shipClass !== "carrier"),
        "swarm lead should not be a capital hardpoint boss");
    } catch (e) {
      fails.push("FAIL: selfTest threw: " + (e && e.stack ? e.stack.split("\n").slice(0, 3).join(" | ") : e));
    }
    return fails;
  }

  /* ── export ──────────────────────────────────────────────────────────────── */

  var Api = {
    initFactions: initFactions,
    generateAlienShip: generateAlienShip,
    generateGroup: generateGroup,
    pickPackKind: pickPackKind,
    activateGroup: activateGroup,
    updateAlienAI: updateAlienAI,
    getDrops: getDrops,
    drawAlienShip: drawAlienShip,
    attachSubsystems: attachSubsystems,
    syncSubsystems: syncSubsystems,
    hullExposed: hullExposed,
    liveSubsystems: liveSubsystems,
    findSubsystemById: findSubsystemById,
    onSubsystemDestroyed: onSubsystemDestroyed,
    FACTIONS: FACTIONS,
    getState: getState,
    selfTest: selfTest
  };

  root.ForgeFaction = Api;
  if (typeof module !== "undefined" && module.exports) module.exports = Api;
})(typeof globalThis !== "undefined" ? globalThis : this);
