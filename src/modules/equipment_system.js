/* forge/modules/equipment_system.js — Forge flat-slot fit manager (v4.1).
 *
 * Global: ForgeEquipment  (plain IIFE — paste directly into an inline <script> block).
 * Blueprint: forge/SYSTEMS_SPEC.md §1.9 (stat application).
 *
 * v4.1 UI revamp: the old High/Mid/Low/Rig/Skill slot groups are gone. The rack is
 * now a single flat array of 6 GENERIC slots — any item fits any slot, no slot-type
 * validation. An item is "activatable" (a skill button) automatically when it carries
 * an active descriptor: item.skill (repair/regen loop) or item.weapon (auto-fire).
 *
 * Key exports:
 *   initEquipment(slotCount=6)       → reset to a flat array of `slotCount` empty slots
 *   equip(slotIndex, item)           → {ok, index, swapped} — puts item in slots[0..n-1]
 *   unequip(slotIndex)               → {ok, index, item} — removes and returns the item
 *   getEquipped()                    → { slots: [ …6 items or null ] }
 *   getActiveStats(baseStats)        → derived ship stat block (every slot, any category)
 *   applyItemsToStats(baseStats, items) → stateless derivation (aliens build their own fits)
 *   activateSkill(i) / deactivateSkill(i) → start / stop the active loop on ANY slot 0..n-1
 *   tickSkills(deltaMs, shipState)   → advance skill cooldowns, fire skill_fn (mutates shipState)
 *   getSkillState()                  → [{item,active,cooldownRemaining,cooldownTotal} ×slotCount]
 *   fireWeapon(i, targetPos, ship)   → {ok, projectile} for the weapon in slots[i]
 *   restockAmmo(i?)                  → refill ammo-limited weapons (station restock)
 *   getState(), selfTest()
 */
;(function (root) {
  "use strict";

  var SLOT_COUNT = 6;   // flat generic rack: any item type fits any slot

  /* attribute key → ship-stat mutation. Generic stat schema; unknown affix keys
   * (game-specific stats the engine doesn't model) are ignored, not fatal.
   * unit: flat|perSec|pct; attrs affecting res.* are additive fractions capped at 0.75. */
  var ATTRS = {
    shield_cap_pct:    { affects: "shieldMax",    unit: "pct",    dir: 1 },
    shield_regen:      { affects: "shieldRegen",  unit: "perSec", dir: 1 },
    shield_regen_pct:  { affects: "shieldRegen",  unit: "pct",    dir: 1 },
    shield_resist:     { affects: "res.shield",   unit: "pct",    dir: 1 },
    shield_delay_pct:  { affects: "shieldDelay",  unit: "pct",    dir: -1 },
    armor_hp:          { affects: "armorMax",     unit: "flat",   dir: 1 },
    armor_hp_pct:      { affects: "armorMax",     unit: "pct",    dir: 1 },
    armor_resist:      { affects: "res.armor",    unit: "pct",    dir: 1 },
    armor_repair:      { affects: "armorRepair",  unit: "perSec", dir: 1 },
    hull_hp:           { affects: "hullMax",      unit: "flat",   dir: 1 },
    hull_hp_pct:       { affects: "hullMax",      unit: "pct",    dir: 1 },
    hull_resist:       { affects: "res.hull",     unit: "pct",    dir: 1 },
    damage_pct:        { affects: "weaponDmg",    unit: "pct",    dir: 1 },
    rof_pct:           { affects: "fireRate",     unit: "pct",    dir: 1 },
    scan_range_pct:    { affects: "scanRange",    unit: "pct",    dir: 1 },
    radio_range_pct:   { affects: "radioRange",   unit: "pct",    dir: 1 },
    weapon_range_pct:  { affects: "weaponRange",  unit: "flat",   dir: 1 },   // percent points on top of every gun's own range
    tractor_range_pct: { affects: "tractorRange", unit: "pct",    dir: 1 },
    tractor_str_pct:   { affects: "tractorStr",   unit: "pct",    dir: 1 },
    tractor_slots_flat:{ affects: "tractorSlots", unit: "flat",   dir: 1 },
    fuel_eff_pct:      { affects: "fuelCostK",    unit: "pct",    dir: -1 },
    fuel_cap_pct:      { affects: "fuelMax",      unit: "pct",    dir: 1 },
    solar_regen:       { affects: "solarRegen",   unit: "perSec", dir: 1 },
    thrust_pct:        { affects: "thrust",       unit: "pct",    dir: 1 },
    turn_pct:          { affects: "turnSpeed",    unit: "pct",    dir: 1 }
  };

  var RESIST_CAP = 0.75;

  /* Baseline ship stat block used only when getActiveStats is called without one;
   * games normally pass their own base (Space Hauler passes CONFIG.baseShip). */
  var DEFAULT_BASE = {
    shieldMax: 1500, shieldRegen: 75, shieldDelay: 3.0,
    armorMax: 1200, armorRepair: 0,
    hullMax: 900,
    res: { shield: 0.0, armor: 0.15, hull: 0.0 },
    fuelMax: 1500, solarRegen: 2,
    thrust: 100, turnSpeed: 100,
    scanRange: 1600,
    tractorRange: 140, tractorStr: 1, tractorSlots: 1,
    fuelCostK: 1,
    weaponDmg: 10, fireRate: 1, weaponRange: 0
  };

  var state = { slots: null, skills: null };

  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  /* An item is "activatable" — i.e. it becomes a skill button — when it carries an
   * active descriptor: a skill loop (item.skill) OR an auto-fire weapon (item.weapon). */
  function isActivatable(item) { return !!(item && (item.skill || item.weapon)); }

  /* ── skill helpers (activatable "skill"-slot modules) ─────────────────────────
   * A skill item carries item.skill = { skill_fn, cooldown_ms, regen_amount|fuel_amount }.
   * skill_fn is a STRING KEY resolved here to a real function that mutates the ship
   * state directly. Per-item affixes (skill_amount_pct, skill_cooldown_pct) tune it. */

  function specialSum(item, key) {
    var t = 0;
    ((item && item.specials) || []).forEach(function (s) { if (s.key === key) t += s.val; });
    return t;
  }

  function skillAmount(item) {
    var sk = (item && item.skill) || {};
    var base = sk.regen_amount != null ? sk.regen_amount : (sk.fuel_amount != null ? sk.fuel_amount : 0);
    return base * (1 + specialSum(item, "skill_amount_pct") / 100);
  }
  // Points of shield, armor, hull or damage: the catalog's number is for the smallest hull, a bigger one drives it harder (ship.size).
  function points(ship, n) { return n * (ship.size || 1); }
  function blastRadius(item, r) { return r * (1 + specialSum(item, "aoe_radius_pct") / 100); }

  // Take up to n points of a layer from the target, give them to the ship.
  function drainLayer(layer) {
    return function (item, ship) {
      var hp = ship.lockTarget.hp, got = Math.min(hp[layer], points(ship, skillAmount(item)));
      hp[layer] -= got; hp._sinceHit = 0;
      ship[layer] = Math.min(ship[layer + "Max"], ship[layer] + got);
    };
  }
  function hasLayer(layer) { return function (item, ship) { var t = ship.lockTarget; return !!(t && t.hp && t.hp[layer] > 0); }; }
  // Skills that wait, armed and free of cost, until there is something to work on.
  var READY = {
    shield_vamp: hasLayer("shield"),
    armor_vamp: hasLayer("armor"),
    point_defense: function (item, ship) { return !!(ship.inbound && ship.inbound(blastRadius(item, item.skill.range))); }
  };

  // Cooldown in ms after skill_cooldown_pct reduction (dir −1); floored at 1ms.
  // Weapons (no item.skill) have no skill cooldown here (0) — combat.js clocks them.
  function skillCooldown(item) {
    var sk = (item && item.skill);
    if (!sk) return 0;
    var base = sk.cooldown_ms != null ? sk.cooldown_ms : 0;
    var cd = base * (1 - specialSum(item, "skill_cooldown_pct") / 100);
    return cd > 1 ? cd : 1;
  }

  function ensureBuffs(ship) {
    if (!ship.buffs) ship.buffs = {};
    return ship.buffs;
  }

  var SKILL_FNS = {
    // Restore shield toward shieldMax.
    shield_regen: function (item, ship) {
      var cap = ship.shieldMax != null ? ship.shieldMax : Infinity;
      ship.shield = Math.min(cap, (ship.shield || 0) + points(ship, skillAmount(item)));
    },
    // Restore armor toward armorMax.
    armor_repair: function (item, ship) {
      var cap = ship.armorMax != null ? ship.armorMax : Infinity;
      ship.armor = Math.min(cap, (ship.armor || 0) + points(ship, skillAmount(item)));
    },
    // Restore fuel toward fuelMax.
    fuel_cell: function (item, ship) {
      var cap = ship.fuelMax != null ? ship.fuelMax : Infinity;
      ship.fuel = Math.min(cap, (ship.fuel || 0) + skillAmount(item));
    },
    // Restore hull toward hullMax (hull otherwise never passively regens).
    hull_repair: function (item, ship) {
      var cap = ship.hullMax != null ? ship.hullMax : Infinity;
      ship.hull = Math.min(cap, (ship.hull || 0) + points(ship, skillAmount(item)));
    },
    // Brief resist window (all layers). duration_ms + resist_pct on skill desc.
    reactive_hardener: function (item, ship) {
      var sk = item.skill || {};
      var buffs = ensureBuffs(ship);
      var dur = ((sk.duration_ms != null ? sk.duration_ms : 4000) * (1 + specialSum(item, "skill_amount_pct") / 200)) / 1000;
      var resist = ((sk.resist_pct != null ? sk.resist_pct : 25) * (1 + specialSum(item, "skill_amount_pct") / 100)) / 100;
      buffs.hardener = { t: dur, resist: resist };
    },
    // Speed spike for duration_ms. thrust_pct on skill desc.
    afterburner: function (item, ship) {
      var sk = item.skill || {};
      var buffs = ensureBuffs(ship);
      var dur = ((sk.duration_ms != null ? sk.duration_ms : 3000) * (1 + specialSum(item, "skill_amount_pct") / 200)) / 1000;
      var thrust = (sk.thrust_pct != null ? sk.thrust_pct : 55) * (1 + specialSum(item, "skill_amount_pct") / 100);
      buffs.burn = { t: dur, thrust_pct: thrust };
    },
    // Slow the current lock target. slow_pct + duration_ms on skill desc.
    stasis_web: function (item, ship) {
      var tgt = ship.lockTarget;
      if (!tgt) return;
      var sk = item.skill || {};
      var dur = ((sk.duration_ms != null ? sk.duration_ms : 4500) * (1 + specialSum(item, "skill_amount_pct") / 200)) / 1000;
      var slow = ((sk.slow_pct != null ? sk.slow_pct : 45) * (1 + specialSum(item, "skill_amount_pct") / 100)) / 100;
      if (slow > 0.75) slow = 0.75;
      tgt._webT = Math.max(tgt._webT || 0, dur);
      tgt._webSlow = Math.max(tgt._webSlow || 0, slow);
    },
    // Thrown EMP — silence guns on impact.
    emp_bomb: function (item, ship) {
      var tgt = ship.lockTarget;
      if (!tgt || !ship.spawnSkillShot) return;
      var sk = item.skill || {};
      var amt = 1 + specialSum(item, "skill_amount_pct") / 100;
      ship.spawnSkillShot({
        kind: "emp_bomb",
        x: ship.x || 0, y: ship.y || 0,
        target: tgt, targetId: tgt.id,
        speed: sk.proj_speed != null ? sk.proj_speed : 520,
        color: "#b06cff",
        empMs: (sk.emp_ms != null ? sk.emp_ms : 3500) * amt,
        aoe: blastRadius(item, sk.aoe != null ? sk.aoe : 90)
      });
    },
    // Heavy single-target torpedo.
    heavy_torpedo: function (item, ship) {
      var tgt = ship.lockTarget;
      if (!tgt || !ship.spawnSkillShot) return;
      var sk = item.skill || {};
      var amt = 1 + specialSum(item, "skill_amount_pct") / 100;
      var dmg = points(ship, (sk.damage != null ? sk.damage : 220) * amt);
      ship.spawnSkillShot({
        kind: "heavy_torpedo",
        x: ship.x || 0, y: ship.y || 0,
        target: tgt, targetId: tgt.id,
        speed: sk.proj_speed != null ? sk.proj_speed : 380,
        color: "#ff9a3c",
        dmgShield: dmg, dmgArmor: dmg, dmgHull: dmg * 1.1,
        aoe: 0
      });
    },
    // Splash warhead at lock.
    cluster_bomb: function (item, ship) {
      var tgt = ship.lockTarget;
      if (!tgt || !ship.spawnSkillShot) return;
      var sk = item.skill || {};
      var amt = 1 + specialSum(item, "skill_amount_pct") / 100;
      var dmg = points(ship, (sk.damage != null ? sk.damage : 95) * amt);
      ship.spawnSkillShot({
        kind: "cluster_bomb",
        x: ship.x || 0, y: ship.y || 0,
        target: tgt, targetId: tgt.id,
        speed: sk.proj_speed != null ? sk.proj_speed : 450,
        color: "#57d1c9",
        dmgShield: dmg, dmgArmor: dmg, dmgHull: dmg,
        aoe: blastRadius(item, sk.aoe != null ? sk.aoe : 280)
      });
    },
    // Painter: brief hit-chance buff vs small/fast (ship-wide).
    target_painter: function (item, ship) {
      var sk = item.skill || {};
      var buffs = ensureBuffs(ship);
      var dur = ((sk.duration_ms != null ? sk.duration_ms : 6000) * (1 + specialSum(item, "skill_amount_pct") / 200)) / 1000;
      var hit = ((sk.hit_bonus != null ? sk.hit_bonus : 18) * (1 + specialSum(item, "skill_amount_pct") / 100)) / 100;
      buffs.painter = { t: dur, hitBonus: hit };
    },
    // Overload: short weapon damage window.
    overload_pulse: function (item, ship) {
      var sk = item.skill || {};
      var buffs = ensureBuffs(ship);
      var dur = ((sk.duration_ms != null ? sk.duration_ms : 3500) * (1 + specialSum(item, "skill_amount_pct") / 200)) / 1000;
      var dmg = (sk.damage_pct != null ? sk.damage_pct : 35) * (1 + specialSum(item, "skill_amount_pct") / 100);
      buffs.overload = { t: dur, damage_pct: dmg };
    },
    shield_vamp: drainLayer("shield"),
    armor_vamp: drainLayer("armor"),
    // Shoots down the nearest warhead on its way to the ship.
    point_defense: function (item, ship) { ship.inbound(blastRadius(item, item.skill.range)).drop(); },
    // Seals the breach: the hull takes less and is mended while it lasts.
    damage_control: function (item, ship) {
      var sk = item.skill, dur = sk.duration_ms / 1000;
      ensureBuffs(ship).sealed = { t: dur, resist: sk.hull_resist_pct / 100, perSec: points(ship, skillAmount(item)) / dur };
    },
    // Neut: drain target fire cadence / logi.
    energy_neut: function (item, ship) {
      var tgt = ship.lockTarget;
      if (!tgt) return;
      var sk = item.skill || {};
      var dur = ((sk.duration_ms != null ? sk.duration_ms : 5000) * (1 + specialSum(item, "skill_amount_pct") / 200)) / 1000;
      var drain = ((sk.drain_pct != null ? sk.drain_pct : 50) * (1 + specialSum(item, "skill_amount_pct") / 100)) / 100;
      tgt._neutT = Math.max(tgt._neutT || 0, dur);
      tgt._neutDrain = Math.max(tgt._neutDrain || 0, drain);
    },
    // Short dodge: thrust bump + damage reduction.
    evade_boost: function (item, ship) {
      var sk = item.skill || {};
      var buffs = ensureBuffs(ship);
      var amt = 1 + specialSum(item, "skill_amount_pct") / 100;
      var dur = ((sk.duration_ms != null ? sk.duration_ms : 1600) * (1 + specialSum(item, "skill_amount_pct") / 200)) / 1000;
      buffs.evade = {
        t: dur,
        thrust_pct: (sk.thrust_pct != null ? sk.thrust_pct : 35) * amt,
        dmg_reduce: Math.min(0.55, ((sk.dmg_reduce != null ? sk.dmg_reduce : 30) * amt) / 100)
      };
      // Lateral kick so the dodge reads in-world.
      if (ship.vx != null && ship.vy != null) {
        var spd = Math.hypot(ship.vx, ship.vy) || 1;
        var px = -ship.vy / spd, py = ship.vx / spd;
        var kick = sk.kick != null ? sk.kick : 220;
        ship.vx += px * kick;
        ship.vy += py * kick;
        ship._evadeKick = true;
      }
    }
  };

  // What a named find does beyond its module (CONFIG.loot.named; N: its row there), by base. when: is this the right moment? free: it costs no fuel;
  // keeps: no charge either; does: what comes on top, once it has fired (paid: the fuel it took). Nothing here works without a tap.
  // ship.firing(): the ships that are firing at this one.
  var KNACKS = {
    shield_regen_module: { when: function (ship, N) { return ship.shield < ship.shieldMax * N.under; },
      does: function (item, ship, N) { ship.shield = Math.min(ship.shieldMax, ship.shield + points(ship, skillAmount(item)) * N.more); } },
    combat_hardener: { free: true, when: function (ship, N) { return ship.firing().length >= N.foes; }, does: function (item, ship, N) { ship.buffs.hardener.t += N.secs; } },
    emp_bomb: { keeps: true, when: function (ship, N) { var t = ship.lockTarget; return ship.firing().filter(function (a) { return Math.hypot(a.x - t.x, a.y - t.y) < N.reach; }).length >= N.foes; } },
    overload_pulse: { free: true, when: function (ship, N) { var h = ship.lockTarget && ship.lockTarget.hp; return !!h && h.shield + h.armor + h.hull < N.under * (h.shieldMax + h.armorMax + h.hullMax); },
      does: function (item, ship, N) { ship.buffs.overload.t += N.secs; } },
    energy_neut: { when: function (ship) { return ship.firing().some(function (a) { return a.id === ship.lockTarget.id; }); },
      does: function (item, ship, N, paid) { ship.fuel = Math.min(ship.fuelMax, ship.fuel + N.back * paid); } }
  };

  function emptySkill() { return { item: null, active: false, cooldownRemaining: 0, cooldownTotal: 0 }; }

  // Fresh runtime skill slot for a just-fitted item (inactive, ready to fire).
  function skillFor(item) {
    if (!isActivatable(item)) return emptySkill();
    return { item: item, active: false, cooldownRemaining: 0, cooldownTotal: skillCooldown(item) };
  }

  function initEquipment(slotCount) {
    var n = (slotCount != null && slotCount > 0) ? (slotCount | 0) : SLOT_COUNT;
    state.slots = new Array(n).fill(null);
    state.skills = new Array(n).fill(null).map(emptySkill);
    return getEquipped();
  }

  function ensureInit() { if (!state.slots) initEquipment(); }

  function inRange(i) { return typeof i === "number" && i >= 0 && i < state.slots.length; }

  // What a saved item says it does is the catalog's word: only its rolls (quality, affixes) are its own. So a mended or
  // rebalanced module is mended in every old save too, on its way into the rack.
  function upToDate(item) {
    var base = SPACE_HAULER_CATALOG.bases[item.base];
    if (!base || !item.quality) return item;
    item.quality.forEach(function (q) { if (base.stats[q.key] != null) { q.from = base.stats[q.key]; q.to = Math.round(q.from * (100 + q.pct)) / 100; } });
    Object.keys(base.stats || {}).forEach(function (k) {
      var q = item.quality.filter(function (l) { return l.key === k; })[0]; item.base_stats[k] = q ? q.to : base.stats[k];
    });
    if (base.skill) { item.skill = clone(base.skill); ForgeItemSystem.applyQualityToPayload(item); }
    if (base.weapon && item.weapon) item.weapon.fuelPerShot = base.weapon.fuelPerShot + variantOf(base, item, "fuelPerShot");
    return item;
  }
  function variantOf(base, item, key) {
    var v = (base.variants || []).filter(function (x) { return item.name.indexOf(x.name) >= 0; })[0];
    return (v && v.mods[key]) || 0;
  }

  // Put an item in slots[slotIndex] (0..n-1). Any item fits any slot — no validation.
  function equip(slotIndex, item) {
    ensureInit();
    if (!item) return { ok: false, reason: "no item" };
    if (!inRange(slotIndex)) return { ok: false, reason: "slot index " + slotIndex + " out of range (0.." + (state.slots.length - 1) + ")" };
    var prev = state.slots[slotIndex];
    upToDate(item);
    state.slots[slotIndex] = item;
    state.skills[slotIndex] = skillFor(item);   // (re)seed the runtime skill slot
    return { ok: true, index: slotIndex, swapped: prev || null };
  }

  // Remove and return the item in slots[slotIndex]. With no index, clears the first
  // occupied slot (keeps parity with the old convenience form).
  function unequip(slotIndex) {
    ensureInit();
    var i = slotIndex;
    if (i == null) {
      i = -1;
      for (var j = 0; j < state.slots.length; j++) if (state.slots[j]) { i = j; break; }
      if (i === -1) return { ok: false, reason: "nothing equipped" };
    } else if (!inRange(i)) {
      return { ok: false, reason: "slot index " + i + " out of range" };
    } else if (!state.slots[i]) {
      return { ok: false, reason: "slot " + i + " is empty" };
    }
    var item = state.slots[i];
    state.slots[i] = null;
    state.skills[i] = emptySkill();   // stop any running skill / auto-fire
    return { ok: true, index: i, item: item };
  }

  function getEquipped() {
    ensureInit();
    return { slots: state.slots.slice() };
  }

  function allEquipped() {
    ensureInit();
    return state.slots.filter(function (it) { return !!it; });
  }

  /* ── stat application (spec §1.9) ─────────────────────────────────────────
   * Apply order, deterministic: (1) flat adds, (2) perSec + resist adds,
   * (3) pct multipliers last. base_stats apply the same way as specials.
   * pct: stat *= (1 + val/100), dir −1 attrs use (1 − val/100).
   * resist attrs are additive fractions (val/100), hard-capped at 0.75. */

  function getPath(obj, path) {
    var parts = path.split("."), cur = obj;
    for (var i = 0; i < parts.length; i++) {
      if (cur == null) return undefined;
      cur = cur[parts[i]];
    }
    return cur;
  }

  function setPath(obj, path, val) {
    var parts = path.split("."), cur = obj;
    for (var i = 0; i < parts.length - 1; i++) {
      if (cur[parts[i]] == null || typeof cur[parts[i]] !== "object") cur[parts[i]] = {};
      cur = cur[parts[i]];
    }
    cur[parts[parts.length - 1]] = val;
  }

  function attrPhase(a) {
    if (a.affects.indexOf("res.") === 0) return "resist";
    if (a.unit === "flat") return "flat";
    if (a.unit === "perSec") return "perSec";
    return "pct";
  }

  function collectMods(items) {
    var mods = [];
    items.forEach(function (it) {
      var bs = it.base_stats || {};
      Object.keys(bs).forEach(function (k) { mods.push({ key: k, val: bs[k] }); });
      (it.specials || []).forEach(function (s) { mods.push({ key: s.key, val: s.val }); });
    });
    return mods;
  }

  function round6(v) { return Math.round(v * 1e6) / 1e6; }

  function roundStats(obj) {
    Object.keys(obj).forEach(function (k) {
      if (typeof obj[k] === "number") obj[k] = round6(obj[k]);
      else if (obj[k] && typeof obj[k] === "object") roundStats(obj[k]);
    });
  }

  /* Stateless derivation: apply an explicit item list to a base stat block
   * (spec §1.9). getActiveStats is the singleton wrapper over the player's fit;
   * other systems (e.g. faction.js building alien ships) call this directly with
   * their own item list so they never touch the shared player rack. */
  function applyItemsToStats(baseStats, items) {
    var derived = clone(baseStats || DEFAULT_BASE);
    if (!derived.res) derived.res = { shield: 0, armor: 0, hull: 0 };

    var mods = collectMods(items || []);
    var phases = { flat: [], perSec: [], resist: [], pct: [] };
    mods.forEach(function (m) {
      var a = ATTRS[m.key];
      if (!a) return; // unknown keys are ignored, not fatal
      phases[attrPhase(a)].push({ a: a, val: m.val });
    });

    phases.flat.forEach(function (m) {
      setPath(derived, m.a.affects, (getPath(derived, m.a.affects) || 0) + m.val);
    });
    phases.perSec.forEach(function (m) {
      setPath(derived, m.a.affects, (getPath(derived, m.a.affects) || 0) + m.val);
    });
    phases.resist.forEach(function (m) {
      var cur = (getPath(derived, m.a.affects) || 0) + m.val / 100;
      setPath(derived, m.a.affects, Math.min(RESIST_CAP, cur));
    });
    phases.pct.forEach(function (m) {
      var factor = m.a.dir < 0 ? (1 - m.val / 100) : (1 + m.val / 100);
      setPath(derived, m.a.affects, (getPath(derived, m.a.affects) || 0) * factor);
    });

    if (!derived.res) derived.res = { shield: 0, armor: 0, hull: 0 };
    ["shield", "armor", "hull"].forEach(function (layer) {
      if (derived.res[layer] > RESIST_CAP) derived.res[layer] = RESIST_CAP;
    });
    roundStats(derived);
    return derived;
  }

  function getActiveStats(baseStats) {
    ensureInit();
    return applyItemsToStats(baseStats, allEquipped());
  }

  function getState() {
    ensureInit();
    var fitted = allEquipped().length;
    var active = state.skills.filter(function (sk) { return sk && sk.item; }).length;
    return { slots: state.slots.length, fitted: fitted, active: active, total: fitted };
  }

  /* ── skill loop (spec: activate → fire → cooldown → refire while active) ──────
   * Every slot can be activated. A slot holding a skill module runs its repair/regen
   * loop off tickSkills; a slot holding a weapon just flips its active (auto-fire)
   * flag — combat.js drives the actual shots. Contract:
   *   activateSkill   → marks the slot active. A fresh slot has cooldownRemaining 0,
   *                     so the next tick fires immediately.
   *   tickSkills(dt)  → decrements cooldownRemaining on active skill slots; on hitting
   *                     0 it runs skill_fn(item, shipState) and re-arms cooldownTotal.
   *   deactivateSkill → clears active; the loop / auto-fire stops. */

  function activateSkill(slotIndex) {
    ensureInit();
    var sk = state.skills[slotIndex];
    if (!sk || !sk.item) return { ok: false, reason: "no active module in slot " + slotIndex };
    sk.active = true;
    return { ok: true, index: slotIndex };
  }

  function deactivateSkill(slotIndex) {
    ensureInit();
    var sk = state.skills[slotIndex];
    if (!sk || !sk.item) return { ok: false, reason: "no active module in slot " + slotIndex };
    sk.active = false;
    return { ok: true, index: slotIndex };
  }

  // Advance every active SKILL slot's cooldown; fire skill_fn when it elapses. Weapon
  // slots have no skill_fn so they are ignored here (combat.js fires them). Returns the
  // list of slot indices that fired this tick (drives HUD pulses / sfx game-side).
  function tickSkills(deltaMs, shipState) {
    ensureInit();
    var fired = [];
    for (var i = 0; i < state.skills.length; i++) {
      var sk = state.skills[i];
      if (!sk || !sk.item || !sk.item.skill) continue;
      // Always cool down — once-skills deactivate after fire but still need CD to elapse.
      if (sk.cooldownRemaining > 0) {
        sk.cooldownRemaining -= deltaMs;
        if (sk.cooldownRemaining < 0) sk.cooldownRemaining = 0;
      }
      if (!sk.active) continue;
      if (sk.cooldownRemaining <= 0) {
        var desc = sk.item.skill;
        // Lock-gated attack/control skills: wait for a target (no fuel / no CD burn).
        if (desc.needs_lock && shipState && !shipState.lockTarget) continue;
        // Charge-gated skills (EMP / torpedo): wait for a charge; dock restocks.
        var maxCh = desc.charges != null ? desc.charges : null;
        if (maxCh != null) {
          if (sk.item.charges == null) sk.item.charges = maxCh;
          if (sk.item.charges <= 0) continue;
        }
        if (READY[desc.skill_fn] && !READY[desc.skill_fn](sk.item, shipState || {})) continue;
        var row = sk.item.named && shipState && CONFIG.loot.named.finds[sk.item.base], knack = row && KNACKS[sk.item.base].when(shipState, row) ? KNACKS[sk.item.base] : null;
        // Fuel-gated skills (repairs) cost fuel to fire and draw the shared pool.
        // If the ship can't afford it, skip WITHOUT re-arming — retry next tick.
        var fcost = knack && knack.free ? 0 : desc.fuel_cost || 0, paid = 0;
        if (fcost > 0 && shipState && shipState.fuel != null) {
          var fk = shipState.fuelCostK != null ? shipState.fuelCostK : 1;
          var need = round6(fcost * fk);
          if (shipState.fuel < need) continue;
          shipState.fuel = round6(shipState.fuel - need); paid = need;
        }
        // Brownout: skills can fizzle after paying fuel (grid unstable).
        if (shipState && shipState.brownout && shipState.brownoutFail != null
            && (shipState.rng || Math.random)() < shipState.brownoutFail) {
          sk.cooldownRemaining = sk.cooldownTotal * 0.35;
          if (desc.once) sk.active = false;
          if (shipState.onBrownoutFizzle) shipState.onBrownoutFizzle(sk.item);
          continue;
        }
        var fn = SKILL_FNS[desc.skill_fn];
        if (fn && shipState) { fn(sk.item, shipState); fired.push(i); }
        if (maxCh != null && sk.item.charges > 0 && !(knack && knack.keeps)) sk.item.charges -= 1;
        if (knack) { if (knack.does) knack.does(sk.item, shipState, row, paid); if (shipState.onKnack) shipState.onKnack(sk.item); }
        sk.cooldownRemaining = sk.cooldownTotal;
        // Burst / duration skills: fire once then clear active (tap again after CD).
        if (desc.once) sk.active = false;
      }
    }
    return fired;
  }

  // Read-only snapshot of every slot's runtime skill state (for the HUD).
  function getSkillState() {
    ensureInit();
    return state.skills.map(function (sk) {
      return sk ? {
        item: sk.item, active: sk.active,
        cooldownRemaining: sk.cooldownRemaining, cooldownTotal: sk.cooldownTotal
      } : emptySkill();
    });
  }

  /* ── weapons (active offense) ─────────────────────────────────────────────────
   * fireWeapon(slotIndex, targetPos, shipState) resolves the weapon in slots[slotIndex],
   * gates on ammo (missiles) and fuel, consumes both, and returns a projectile. Games
   * usually route combat through ForgeCombat; this is the self-contained fallback. */

  function fireWeapon(slotIndex, targetPos, shipState) {
    ensureInit();
    var item = state.slots[slotIndex];
    if (!item || !item.weapon) {
      return { ok: false, reason: "no weapon in slot " + slotIndex, projectile: null };
    }
    var w = item.weapon, ship = shipState || {};
    var ammoLimited = (w.ammo != null);
    if (ammoLimited && (item.ammo == null || item.ammo <= 0)) {
      return { ok: false, reason: "out of ammo", projectile: null };
    }

    var fuelCostK = ship.fuelCostK != null ? ship.fuelCostK : 1;
    var fuelCost = round6(w.fuelPerShot * fuelCostK);
    if (ship.fuel != null && ship.fuel < fuelCost) {
      return { ok: false, reason: "insufficient fuel", projectile: null };
    }

    // Consume resources.
    if (ship.fuel != null) ship.fuel = round6(ship.fuel - fuelCost);
    if (ammoLimited) item.ammo -= 1;

    var baseDmg = ship.weaponDmg != null ? ship.weaponDmg : 10;
    var rangeBonus = specialSum(item, "weapon_range_pct") / 100;
    var aoeBonus = specialSum(item, "aoe_radius_pct") / 100;

    var projectile = {
      type: w.type,
      from: { x: ship.x || 0, y: ship.y || 0 },
      to: targetPos ? { x: targetPos.x, y: targetPos.y } : null,
      x: ship.x || 0, y: ship.y || 0,
      dmgShield: round6(baseDmg * w.dmgShield),
      dmgArmor: round6(baseDmg * w.dmgArmor),
      dmgHull: round6(baseDmg * w.dmgHull),
      range: round6(w.range * (1 + rangeBonus)),
      aoe: round6(w.aoe * (1 + aoeBonus)),
      fuelCost: fuelCost,
      ammoLeft: ammoLimited ? item.ammo : null,
      sourceId: item.id
    };
    return { ok: true, projectile: projectile };
  }

  // Refill ammo-limited weapons (missiles) and skill charges — station restock.
  // Pass a slotIndex to restock one slot; omit to restock all.
  function restockAmmo(slotIndex) {
    ensureInit();
    for (var i = 0; i < state.slots.length; i++) {
      if (slotIndex != null && i !== slotIndex) continue;
      var it = state.slots[i];
      if (it && it.weapon && it.weapon.ammo != null) it.ammo = it.weapon.ammo;
      if (it && it.skill && it.skill.charges != null) it.charges = it.skill.charges;
    }
  }

  /* ── selfTest ────────────────────────────────────────────────────────────── */

  function mkItem(base, base_stats, specials) {
    return {
      id: "t_" + base + "_" + Math.floor(Math.random() * 1e6),
      base: base, cat: "test", tier: "rare", name: base,
      ilvl: 1, base_stats: base_stats || {}, specials: specials || [], value: 1
    };
  }

  function selfTest() {
    var fails = [];
    function check(cond, msg) { if (!cond) fails.push("FAIL: " + msg); }

    try {
      // 1. Flat rack: default is 6 empty slots; getEquipped exposes .slots.
      initEquipment();
      check(getEquipped().slots.length === 6, "default rack should be 6 slots, got " + getEquipped().slots.length);
      check(getEquipped().slots.every(function (x) { return x === null; }), "fresh rack must be all null");

      // 2. Spec §1.9 invariant: +20% shield_cap on a 100-shield ship → 120; unequip → 100.
      var base = { shieldMax: 100, armorMax: 80, hullMax: 60, res: { shield: 0, armor: 0.15, hull: 0 }, fuelCostK: 1 };
      var ext = mkItem("shield_extender", { shield_cap_pct: 20 });
      var r = equip(0, ext);
      check(r.ok && r.index === 0, "equip slot 0 failed: " + JSON.stringify(r));
      check(getActiveStats(base).shieldMax === 120, "shieldMax should be exactly 120, got " + getActiveStats(base).shieldMax);
      var u = unequip(0);
      check(u.ok && u.item === ext, "unequip should return the item");
      check(getActiveStats(base).shieldMax === 100, "shieldMax should restore to 100");
      check(base.shieldMax === 100 && base.res.armor === 0.15, "baseStats must not be mutated");

      // 3. Any item fits any slot — no slot-type validation; bad index / null still fail.
      initEquipment();
      var mid = mkItem("shield_extender", { shield_cap_pct: 20 });
      var high = mkItem("test_util", { scan_range_pct: 25 });
      check(equip(5, mid).ok === true, "a 'mid' item must fit slot 5 (no slot typing)");
      check(equip(3, high).ok === true, "a 'high' item must fit slot 3 (no slot typing)");
      check(equip(6, mid).ok === false, "index 6 must be out of range");
      check(equip(-1, mid).ok === false, "negative index must fail");
      check(equip(0, null).ok === false, "null item must fail");

      // 4. Every occupied slot contributes stats regardless of category.
      initEquipment();
      equip(0, mkItem("armor_plate", { armor_hp: 40 }));
      equip(4, mkItem("fuel_cell", { fuel_cap_pct: 50 }));
      var d = getActiveStats(base);
      check(d.armorMax === 120, "armor from slot 0 should apply: expected 120, got " + d.armorMax);
      check(getState().fitted === 2 && getState().slots === 6, "getState counts wrong: " + JSON.stringify(getState()));

      // 5. equip swaps the occupant of a filled slot.
      initEquipment();
      var a1 = mkItem("shield_booster", { shield_regen: 6 });
      var a2 = mkItem("afterburner", { thrust_pct: 30 });
      equip(1, a1);
      var sw = equip(1, a2);
      check(sw.ok && sw.swapped === a1, "re-equipping a filled slot should return the old occupant");
      check(getEquipped().slots[1] === a2, "slot 1 should now hold the new item");

      // 6. Apply order: flat before pct → (80 + 40) × 1.5 = 180.
      initEquipment();
      equip(0, mkItem("armor_plate", { armor_hp: 40 }, [{ key: "armor_hp_pct", val: 50 }]));
      check(getActiveStats(base).armorMax === 180, "apply order broken: expected (80+40)*1.5=180, got " + getActiveStats(base).armorMax);

      // 7. Resists are additive fractions, hard-capped at 0.75.
      initEquipment();
      equip(0, mkItem("shield_hardener", { shield_resist: 30 }));
      equip(1, mkItem("shield_hardener", { shield_resist: 30 }));
      equip(2, mkItem("shield_hardener", { shield_resist: 30 }));
      check(getActiveStats(base).res.shield === 0.75, "resist must cap at 0.75, got " + getActiveStats(base).res.shield);

      // 8. dir −1 pct reduces the stat: −10% fuel cost → fuelCostK 0.9.
      initEquipment();
      equip(0, mkItem("fuel_cell", {}, [{ key: "fuel_eff_pct", val: 10 }]));
      check(getActiveStats(base).fuelCostK === 0.9, "fuel_eff_pct should reduce fuelCostK to 0.9, got " + getActiveStats(base).fuelCostK);

      // 9. perSec adds: shield_regen 6 base + 2 special on default block (regen 75) → 83.
      initEquipment();
      equip(0, mkItem("shield_booster", { shield_regen: 6 }, [{ key: "shield_regen", val: 2 }]));
      check(getActiveStats().shieldRegen === 83, "perSec adds wrong: expected 83, got " + getActiveStats().shieldRegen);

      // 10. getEquipped returns a snapshot, not live state.
      initEquipment();
      equip(0, mkItem("turret", { damage_pct: 20 }));
      var snap = getEquipped();
      snap.slots[0] = null;
      check(getEquipped().slots[0] !== null, "getEquipped must be a snapshot");
      check(unequip(0).ok === true, "unequip by index failed");
      check(unequip(0).ok === false, "unequip of empty slot must fail");

      // 11. Skill slot: any slot activates. A skill module ticks; activate → tick fires
      //     skill_fn → deactivate stops the loop.
      initEquipment();
      var regen = mkItem("shield_regen_module", {});
      regen.cat = "shield";
      regen.skill = { skill_fn: "shield_regen", cooldown_ms: 3000, regen_amount: 15 };
      var esk = equip(2, regen);   // put it in a middle slot to prove "any slot"
      check(esk.ok && esk.index === 2, "equip skill failed: " + JSON.stringify(esk));
      check(getSkillState()[2].item === regen && getSkillState()[2].cooldownTotal === 3000,
        "skill runtime slot should hold the module with its cooldown");
      var ship = { shield: 50, shieldMax: 100, armor: 40, armorMax: 80, fuel: 30, fuelMax: 100 };
      check(tickSkills(3000, ship).length === 0 && ship.shield === 50, "inactive skill must not fire");
      activateSkill(2);
      var fired = tickSkills(3000, ship);
      check(fired.indexOf(2) !== -1 && ship.shield === 65,
        "shield_regen should fire once and add 15 (50→65), got shield=" + ship.shield);
      ship.shield = 95;
      tickSkills(3000, ship);
      check(ship.shield === 100, "shield regen must cap at shieldMax, got " + ship.shield);
      deactivateSkill(2);
      ship.shield = 50;
      var fired2 = tickSkills(3000, ship);
      check(fired2.length === 0 && ship.shield === 50, "deactivated skill must not fire, shield=" + ship.shield);
      // skill_amount_pct affix scales the amount: 10 base +50% = 15 armor.
      initEquipment();
      var arep = mkItem("armor_repair_module", {}, [{ key: "skill_amount_pct", val: 50 }]);
      arep.skill = { skill_fn: "armor_repair", cooldown_ms: 5000, regen_amount: 10 };
      equip(0, arep);
      activateSkill(0);
      var ashipe = { armor: 0, armorMax: 80 };
      tickSkills(5000, ashipe);
      check(ashipe.armor === 15, "skill_amount_pct +50% should make armor_repair heal 15, got " + ashipe.armor);

      // 12. A weapon is activatable too: getSkillState exposes it, activate flips its
      //     auto-fire flag, but tickSkills never "fires" a weapon (no skill_fn).
      initEquipment();
      var wpn = mkItem("laser", {});
      wpn.cat = "weapons";
      wpn.weapon = { type: "laser", dmgShield: 1.6, dmgArmor: 0.6, dmgHull: 1.0, range: 600, fuelPerShot: 8, aoe: 0, ammo: null };
      equip(1, wpn);
      check(getSkillState()[1].item === wpn, "weapon slot should surface as an activatable skill");
      activateSkill(1);
      check(getSkillState()[1].active === true, "activating a weapon slot should set active");
      check(tickSkills(9000, { shield: 0, shieldMax: 100 }).length === 0, "tickSkills must never fire a weapon slot");
      deactivateSkill(1);
      check(getSkillState()[1].active === false, "deactivating a weapon slot should clear active");

      // 13. Fire a laser: damage profile + fuel cost, fuel deducted from ship.
      initEquipment();
      var laser = mkItem("laser", {});
      laser.cat = "weapons";
      laser.weapon = { type: "laser", dmgShield: 1.6, dmgArmor: 0.6, dmgHull: 1.0, range: 600, fuelPerShot: 8, aoe: 0, ammo: null };
      equip(0, laser);
      var wship = { weaponDmg: 10, fuel: 100, fuelCostK: 1, x: 0, y: 0 };
      var shot = fireWeapon(0, { x: 300, y: 0 }, wship);
      check(shot.ok && shot.projectile, "fireWeapon should return a projectile");
      check(shot.projectile.type === "laser", "projectile type should be laser");
      check(shot.projectile.dmgShield === 16 && shot.projectile.dmgArmor === 6 && shot.projectile.dmgHull === 10,
        "laser damage profile wrong: " + JSON.stringify(shot.projectile));
      check(shot.projectile.range === 600 && shot.projectile.aoe === 0 && shot.projectile.fuelCost === 8,
        "laser range/aoe/fuel wrong: " + JSON.stringify(shot.projectile));
      check(wship.fuel === 92, "fireWeapon should deduct fuel (100-8=92), got " + wship.fuel);
      var wship2 = { weaponDmg: 10, fuel: 100, fuelCostK: 0.5 };
      check(fireWeapon(0, null, wship2).projectile.fuelCost === 4, "fuelCostK 0.5 should halve fuel cost to 4");

      // 14. Missile is ammo-limited; fireWeapon decrements and refuses when empty; restock refills.
      initEquipment();
      var missile = mkItem("missile", {});
      missile.cat = "weapons";
      missile.weapon = { type: "missile", dmgShield: 1.0, dmgArmor: 1.0, dmgHull: 1.0, range: 400, fuelPerShot: 3, aoe: 120, ammo: 2 };
      missile.ammo = 2;
      equip(0, missile);
      var mship = { weaponDmg: 10, fuel: 100, fuelCostK: 1 };
      var s1 = fireWeapon(0, { x: 0, y: 0 }, mship);
      check(s1.ok && s1.projectile.aoe === 120 && s1.projectile.ammoLeft === 1, "missile shot 1 → aoe 120, 1 ammo left");
      var s2 = fireWeapon(0, { x: 0, y: 0 }, mship);
      check(s2.ok && s2.projectile.ammoLeft === 0, "missile shot 2 → 0 ammo left");
      var s3 = fireWeapon(0, { x: 0, y: 0 }, mship);
      check(s3.ok === false && s3.projectile === null, "missile fire with 0 ammo must fail");
      restockAmmo();
      check(missile.ammo === 2, "restockAmmo should refill the missile to 2");

      // 15. fireWeapon on an empty or non-weapon slot fails cleanly.
      initEquipment();
      check(fireWeapon(0, { x: 0, y: 0 }, {}).ok === false, "fireWeapon on empty slot must fail");
      equip(0, mkItem("test_util", { scan_range_pct: 25 }));
      check(fireWeapon(0, { x: 0, y: 0 }, {}).ok === false, "fireWeapon on a non-weapon module must fail");

      // 16. Custom slot count.
      initEquipment(4);
      check(getEquipped().slots.length === 4, "custom slot count not applied");
      check(equip(3, mkItem("turret", {})).ok === true && equip(4, mkItem("turret", {})).ok === false,
        "custom rack should accept index 3 but reject 4");

      // 17. The knacks of the named finds: at the right moment and only then; the plain module of the same rolls has none.
      var foe = function (n) { return { id: "f" + n, x: 300 + n * 20, y: 0, hp: { shield: 0, shieldMax: 50, armor: 0, armorMax: 50, hull: 20, hullMax: 50 } }; }, whole = { id: "w", x: 5000, y: 0, hp: { shield: 50, shieldMax: 50, armor: 50, armorMax: 50, hull: 50, hullMax: 50 } };
      var use = function (base, named, right) {
        initEquipment(); var it = named ? ForgeItemSystem.namedItem(base, { ilvl: 9, rng: ForgeItemSystem.seedRng(5) }) : ForgeItemSystem.generateItem(base, "elite", { ilvl: 9, rng: ForgeItemSystem.seedRng(5) }), said = 0;
        equip(0, it); activateSkill(0); var few = base === "energy_neut" ? [foe(1)] : [foe(0), foe(1)];
        var sh = { x: 0, y: 0, shield: right ? 240 : 260, shieldMax: 1000, fuel: 500, fuelMax: 1000, buffs: {}, lockTarget: right ? foe(0) : whole, firing: function () { return right ? [foe(0), foe(1), foe(2)] : few; }, spawnSkillShot: function () {}, onKnack: function () { said++; } };
        tickSkills(16, sh); return { shield: sh.shield - (right ? 240 : 260), spent: 500 - sh.fuel, charges: it.charges, t: (sh.buffs.hardener || sh.buffs.overload || {}).t, said: said };
      };
      Object.keys(CONFIG.loot.named.finds).forEach(function (base) {
        var N = CONFIG.loot.named.finds[base], plain = use(base, false, true), good = use(base, true, true), bad = use(base, true, false), was = use(base, false, false), near = function (a, b) { return Math.abs(a - b) < 0.01; };
        check(plain.said === 0 && bad.said === 0 && good.said === 1 && JSON.stringify(bad) === JSON.stringify(was), N.name + ": works at the wrong moment, or not at the right one: " + JSON.stringify([plain, good, bad]));
        check(base === "shield_regen_module" ? near(good.shield, plain.shield * 4 / 3) && good.spent === plain.spent : base === "emp_bomb" ? good.charges === plain.charges + 1 && good.spent === plain.spent
          : base === "energy_neut" ? near(good.spent, -plain.spent) : good.spent === 0 && plain.spent > 0 && near(good.t, plain.t + 2), N.name + " does not do what it says: " + JSON.stringify([plain, good]));
      });
      initEquipment();
    } catch (e) {
      fails.push("FAIL: selfTest threw: " + (e && e.message));
    }
    return fails;
  }

  /* ── export ──────────────────────────────────────────────────────────────── */

  var Api = {
    initEquipment: initEquipment,
    equip: equip,
    unequip: unequip,
    getActiveStats: getActiveStats,
    applyItemsToStats: applyItemsToStats,
    getEquipped: getEquipped,
    activateSkill: activateSkill,
    deactivateSkill: deactivateSkill,
    tickSkills: tickSkills,
    getSkillState: getSkillState,
    fireWeapon: fireWeapon,
    restockAmmo: restockAmmo,
    getState: getState,
    selfTest: selfTest,
    isActivatable: isActivatable,
    SLOT_COUNT: SLOT_COUNT,
    DEFAULT_BASE: DEFAULT_BASE
  };

  root.ForgeEquipment = Api;
  if (typeof module !== "undefined" && module.exports) module.exports = Api;
})(typeof globalThis !== "undefined" ? globalThis : this);
