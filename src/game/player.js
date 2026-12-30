/*=== HARNESS:PLAYER =========================================================*/
// Ship state (3-layer health block), the burst/constant impulse engine, fuel,
// health regen, the tractor tow chain, and the combat wiring that delegates to
// ForgeEquipment (skills/stats), ForgeCombat (lock/fire/death) and
// ForgeFaction (alien AI/loot).
Object.assign(GAME, {
  // ---- multi-ship registry (per-ship loadouts live on s.ships[i].slots; the
  // ForgeEquipment singleton is always "the ACTIVE ship's rack") ----
  activeShip() {
    const s = this.state;
    return (s && s.ships && s.ships.find(sh => sh.id === s.activeShipId)) || null;
  },
  activeHull() {
    const sh = this.activeShip();
    return (sh && CONFIG.hulls[sh.hullKey]) || CONFIG.hulls.vulture;   // fallback: freshHp() runs mid-state-literal, before s.ships exists
  },
  // Per-hull module rack. Guns on the top row, systems on the bottom.
  hullWeaponSlots(hull) {
    hull = hull || this.activeHull();
    if (hull && hull.weaponSlots != null) return Math.max(0, Math.min(4, hull.weaponSlots | 0));
    const n = this.hullEquipSlots(hull);
    return Math.min(4, Math.max(1, Math.ceil(n / 2)));
  },
  hullSystemSlots(hull) {
    hull = hull || this.activeHull();
    // Cap matches HUD system rows (4 cols × 2 bottom rows = 8).
    if (hull && hull.systemSlots != null) return Math.max(0, Math.min(8, hull.systemSlots | 0));
    return Math.max(0, this.hullEquipSlots(hull) - this.hullWeaponSlots(hull));
  },
  hullEquipSlots(hull) {
    hull = hull || this.activeHull();
    if (hull && (hull.weaponSlots != null || hull.systemSlots != null))
      return this.hullWeaponSlots(hull) + this.hullSystemSlots(hull);
    const n = (hull && hull.equipSlots != null) ? hull.equipSlots : CONFIG.equipSlots;
    return Math.max(1, Math.min(CONFIG.equipSlots, n | 0));
  },
  // Slot kind: guns 0..weaponSlots-1, systems after that.
  slotKind(slotIndex, hull) {
    const w = this.hullWeaponSlots(hull);
    return (slotIndex | 0) < w ? "weapon" : "system";
  },
  itemFitsSlot(item, slotIndex, hull) {
    if (!item) return true;
    const kind = this.slotKind(slotIndex, hull);
    if (kind === "weapon") return !!item.weapon;
    return !item.weapon;
  },
  firstFitSlot(slots, item, hull) {
    if (!slots) return -1;
    for (let i = 0; i < slots.length; i++) {
      if (slots[i] == null && this.itemFitsSlot(item, i, hull)) return i;
    }
    return -1;
  },
  // Resize a slots array to n: keep fitted modules that fit, dump overflow to inventory.
  _resizeShipSlots(slots, n, s) {
    slots = Array.isArray(slots) ? slots.slice() : [];
    while (slots.length < n) slots.push(null);
    if (slots.length > n) {
      const dump = slots.splice(n);
      if (s) {
        s.inventory = s.inventory || [];
        for (const it of dump) if (it) s.inventory.push(it);
      }
    }
    return slots;
  },
  // Re-seat modules into gun/system rows. Overflow goes to inventory.
  _rebinShipSlots(slots, hull, s) {
    const n = this.hullEquipSlots(hull);
    const items = (Array.isArray(slots) ? slots : []).filter(Boolean);
    const next = new Array(n).fill(null);
    for (const it of items) {
      const i = this.firstFitSlot(next, it, hull);
      if (i >= 0) next[i] = it;
      else if (s) { s.inventory = s.inventory || []; s.inventory.push(it); }
    }
    return next;
  },
  // mirror the live rack into the active ship's record (call after any equip change)
  _syncActiveShipSlots() {
    const sh = this.activeShip();
    if (sh) sh.slots = ForgeEquipment.getEquipped().slots;
  },
  freshHp() {
    const b = this.activeHull().baseShip;
    return { shield: b.shieldMax, shieldMax: b.shieldMax, armor: b.armorMax, armorMax: b.armorMax,
             hull: b.hullMax, hullMax: b.hullMax, res: { shield: b.res.shield, armor: b.res.armor, hull: b.res.hull },
             shieldRegen: b.shieldRegen, armorRepair: b.armorRepair, shieldDelay: b.shieldDelay, _sinceHit: 99 };
  },

  // Swap the live rack to another owned ship (docked only). Snapshot the
  // outgoing loadout, atomically wipe slots+skills (initEquipment — no stale
  // auto-fire/cooldowns), then load the incoming loadout into the empty rack.
  // opts.quiet skips the toast (buyShipUpgrade announces the new hull itself).
  switchActiveShip(shipId, opts) {
    const s = this.state;
    if (!s.docked) { toast("ship swap needs a dock"); sfx("warn"); return { ok: false, reason: "not docked" }; }
    const next = s.ships.find(sh => sh.id === shipId);
    if (!next) return { ok: false, reason: "no such ship" };
    if (shipId === s.activeShipId) return { ok: false, reason: "already active" };
    const cur = this.activeShip();
    if (cur) {
      cur.slots = ForgeEquipment.getEquipped().slots;      // snapshot OUT before the wipe
      const curHull = CONFIG.hulls[cur.hullKey] || CONFIG.hulls.vulture;
      cur.slots = this._rebinShipSlots(cur.slots, curHull, s);
    }
    const nextHull = CONFIG.hulls[next.hullKey] || CONFIG.hulls.vulture;
    const nSlots = this.hullEquipSlots(nextHull);
    next.slots = this._rebinShipSlots(next.slots, nextHull, s);
    ForgeEquipment.initEquipment(nSlots);
    next.slots.forEach((item, i) => { if (item) ForgeEquipment.equip(i, item); });
    s.activeShipId = shipId;
    ForgeEquipment.restockAmmo();
    this.recomputeDerived();
    if (this.enforceEscortCap) this.enforceEscortCap(s);   // larger→smaller hull shrinks the wing
    s.hp = this.freshHp();                                        // fresh boat off the dock (dock heals anyway)
    s.fuel = Math.min(s.fuel, s.fuelMax);
    s.weaponCd = 0;
    if (!(opts && opts.quiet)) { toast("★ " + next.name + " is now active", "#57d1c9"); sfx("buy"); }
    return { ok: true, shipId };
  },

  homeStationObj() {
    const s = this.state, stations = ForgeWorld.getStations();
    return stations.find(st => st.id === s.homeStationId) || stations[0];
  },

  // derive all ship performance from the equipped fit each frame (ForgeEquipment)
  _sumAttr(items, key) {
    let v = 0;
    for (const it of items) {
      if (it.base_stats && it.base_stats[key]) v += it.base_stats[key];
      if (it.specials) for (const sp of it.specials) if (sp.key === key) v += sp.val;
    }
    return v;
  },
  recomputeDerived() {
    const hull = this.activeHull();
    const s = this.state, d = ForgeEquipment.getActiveStats(hull.baseShip), h = s.hp;
    s.derived = d;
    // Tractor derivations first — tow slots need the hull base + affixes resolved
    // BEFORE the skill tree adds to them (else the skill bonus gets overwritten).
    const eq = ForgeEquipment.getEquipped().slots.filter(Boolean);
    d.tractorLock = 600 * (1 + this._sumAttr(eq, "tractor_lock_pct") / 100);
    // base tow slots from the active hull (+1 per Additional Tow Slots module)
    d.tractorSlots = hull.baseTows + this._sumAttr(eq, "tractor_slots_flat");
    d.towDrag = Math.max(0.3, 1 - this._sumAttr(eq, "tractor_drag_pct") / 100);
    d.towCapacity = 1 * (1 + this._sumAttr(eq, "tractor_cap_pct") / 100);
    // Skill tree: stack allocated perks on top of the equipped fit and build the
    // per-weapon modifier block (d.wpnSkill) the fire path reads. (skills.js)
    if (this.applySkillsToDerived) this.applySkillsToDerived(d, s.skills);
    // Mirror the finalized maxes onto live hp (after equipment AND skills).
    h.shieldMax = d.shieldMax; h.armorMax = d.armorMax; h.hullMax = d.hullMax;
    h.shieldRegen = d.shieldRegen; h.armorRepair = d.armorRepair; h.shieldDelay = d.shieldDelay;
    h.res.shield = d.res.shield; h.res.armor = d.res.armor; h.res.hull = d.res.hull;
    if (h.shield > h.shieldMax) h.shield = h.shieldMax;
    if (h.armor > h.armorMax) h.armor = h.armorMax;
    if (h.hull > h.hullMax) h.hull = h.hullMax;
    s.fuelMax = d.fuelMax;
    if (s.fuel > s.fuelMax) s.fuel = s.fuelMax;
    // Phase 6: +1 permanent slot per claimed 3-shipwreck territory milestone —
    // added to the hard cap too, so the reward is never dead on a maxed fit
    const cargoBonus = this.objectiveCargoBonus ? this.objectiveCargoBonus() : 0;
    d.tractorSlots += cargoBonus;
    s.towsCap = Math.min(6 + cargoBonus, d.tractorSlots);
    if (this.reapplyDroneStats) this.reapplyDroneStats(s);   // drone-skill max HP/shield/fuel (skills.js)
    const radioPct = this._sumAttr(eq, "radio_range_pct");
    d.radioRange = Math.round((typeof FLEET !== "undefined" ? FLEET.radioRange : 1900) * (1 + radioPct / 100));
    return d;
  },

  // ---- tap-to-fly (mobile) -------------------------------------------------
  // Rocket icon toggles between hold-to-thrust and tap-a-point autopilot.
  // Dest is a world {x,y}; engines burn at thrustPower until arrival, then coast.
  toggleTapFly() {
    const s = this.state;
    s.tapFly = !s.tapFly;
    s.tapFlyDest = null;
    s.holdT = 0; s.charge = 0; s.thrusting = false;
    if (!HEADLESS && typeof localStorage !== "undefined")
      localStorage.setItem("sh_tapFly", s.tapFly ? "1" : "0");
    if (typeof toast === "function")
      toast(s.tapFly ? "🚀 TAP FLY — tap space to set course" : "🚀 HOLD THRUST — hold to steer",
        s.tapFly ? "#57d1c9" : "#7fdfff", 2.2);
    if (typeof sfx === "function") sfx("buy");
    return s.tapFly;
  },

  setTapFlyDest(sx, sy) {
    const s = this.state;
    if (!s || !s.tapFly || s.docked || s.onPlanet || s.dead) return false;
    if ((s.scrambledT || 0) > 0) {
      if (typeof toast === "function") toast("drive scrambled", "#ff6b6b", 1.4);
      return false;
    }
    if (s.fuelOut || s.fuel <= 0.01) {
      if (typeof toast === "function") toast("engines dead — no course", "#ff6b6b", 1.4);
      return false;
    }
    const w = this.worldFromScreen ? this.worldFromScreen(sx, sy)
      : { x: s.x, y: s.y };
    s.tapFlyDest = { x: w.x, y: w.y };
    if (typeof sfx === "function") sfx("grab");
    return true;
  },

  clearTapFlyDest() {
    const s = this.state;
    if (s) s.tapFlyDest = null;
  },

  // ---- dual engine (CONSTANT accelerate / BURST charge-release) ----
  // fuelOut = engines hard-dead. Solar trickle alone is too weak to fly on; the
  // player is helpless until the tank recovers past fuelOutRecover.
  //
  // Tap-fly: when enabled + a dest is set, inject full-power aim toward the
  // waypoint (respects thrustPower %). On arrival engines cut and the ship coasts.
  tickEngine(dt) {
    const s = this.state, towing = s.tows.length > 0;
    let towMass = 0;
    for (const t of s.tows) towMass += (t.arr === "rocks" ? this.towBody(t).mass : CONFIG.junkMass);
    // tractorStr (Magnetic Grip skill / tow affixes) eases the tow-mass penalty:
    // a stronger beam hauls heavy loads with less fuel cost + speed loss.
    const towMult = (1 + towMass * CONFIG.towK / (s.derived.tractorStr || 1)) * (s.derived.fuelCostK || 1);
    const burnMul = (s.buffs && s.buffs.burn && s.buffs.burn.t > 0)
      ? (1 + (s.buffs.burn.thrust_pct || 0) / 100) : 1;
    const evadeMul = (s.buffs && s.buffs.evade && s.buffs.evade.t > 0)
      ? (1 + (s.buffs.evade.thrust_pct || 0) / 100) : 1;
    const brownMul = this.isBrownout() ? (CONFIG.fuelBrownoutThrustMul != null ? CONFIG.fuelBrownoutThrustMul : 0.72) : 1;
    // How much better than its bare hull the ship turns: it changes course faster, most of all straight back.
    const turnUp = s.derived.turnSpeed / this.activeHull().baseShip.turnSpeed - 1;
    const thrustMul = s.derived.thrust / 100 * (s.thrustPower || 0.75) * burnMul * evadeMul * brownMul;

    // Resolve thrust intent: keyboard/hold input, or tap-fly waypoint.
    let ax = input.ax || 0, ay = input.ay || 0;
    const keyMag = Math.hypot(ax, ay);
    // Manual keys cancel an active course (player took the stick back)
    if (keyMag > 0.02 && s.tapFlyDest) s.tapFlyDest = null;

    let tapNav = false;
    if (s.tapFly && s.tapFlyDest && keyMag < 0.02) {
      const dx = s.tapFlyDest.x - s.x, dy = s.tapFlyDest.y - s.y;
      const d = Math.hypot(dx, dy);
      const arriveR = CONFIG.tapFlyArrive || 52;
      const overR = CONFIG.tapFlyOvershoot || 140;
      // Closing past the point, or inside the arrive bubble → cut engines, coast
      const closing = d > 1e-3 ? -((s.vx || 0) * dx + (s.vy || 0) * dy) / d : 0;
      const passed = closing < -20 && d < overR;
      if (d <= arriveR || passed) {
        s.tapFlyDest = null;
        ax = 0; ay = 0;
      } else {
        ax = dx / d; ay = dy / d;
        tapNav = true;
      }
    }

    const dirMag = Math.hypot(ax, ay);
    if (dirMag > 0.02) {
      s.aimX = ax / dirMag; s.aimY = ay / dirMag;
      s.heading = Math.atan2(s.aimY, s.aimX);
    }
    const spd = Math.hypot(s.vx, s.vy), turnMul = spd > 1 ? 1 + turnUp * (1 - (s.vx * s.aimX + s.vy * s.aimY) / spd) / 2 : 1;
    // Dead engines: may aim / face, but no acceleration whatsoever
    if (s.fuelOut || s.fuel <= 0.01) {
      s.thrusting = false;
      s.holdT = 0;
      s.charge = lerp(s.charge, 0, Math.min(1, 14 * dt));
      s.flare = Math.max(0, s.flare - 2.2 * dt);
      return towing;
    }
    // Tap-nav always burns continuous thrust (ignore burst mode) — mobile needs
    // predictable "go here" behaviour, not charge-and-release.
    if (tapNav || s.mode === "constant") {
      if (dirMag > 0.02 && s.fuel > 0.01) {
        const cost = CONFIG.thrustFuelRate * towMult * dt, eff = cost > 0 ? Math.min(1, s.fuel / cost) : 0;
        const acc = CONFIG.accel * thrustMul * turnMul * eff;
        s.vx += s.aimX * acc * dt; s.vy += s.aimY * acc * dt;
        s.fuel = Math.max(0, s.fuel - cost * eff);
        if (!s.thrusting) sfx("boost"); s.thrusting = true;
        s.charge = lerp(s.charge, eff, Math.min(1, 12 * dt));
      } else { s.thrusting = false; s.charge = lerp(s.charge, 0, Math.min(1, 12 * dt)); }
    } else {
      if (dirMag > 0.02) { s.thrusting = true; if (s.fuel > 0.01) s.holdT += dt; s.charge = clamp(s.holdT / CONFIG.chargeTime, 0, 1); }
      else if (s.holdT > 0) {
        const c = s.charge, cost = c * CONFIG.burstCost * towMult, eff = cost > 0 ? Math.min(1, s.fuel / cost) : 0;
        if (eff > 0) { const imp = c * CONFIG.impulse * thrustMul * turnMul * eff;
          s.vx += s.aimX * imp; s.vy += s.aimY * imp; s.fuel = Math.max(0, s.fuel - cost * eff); s.flare = 0.5 + c * 0.8; sfx("boost"); }
        s.holdT = 0; s.charge = 0; s.thrusting = false;
      }
    }
    s.flare = Math.max(0, s.flare - 2.2 * dt);
    return towing;
  },

  // fuel floor: slow solar trickle ONLY while under solarMax (emergency floor,
  // never fills the whole tank). Engines stay hard-dead until fuelOutRecover.
  tickFuel(dt) {
    const s = this.state;
    if (s.fuel <= 0.01 && !s.fuelOut) {
      s.fuelOut = true; sfx("warn");
      if (s.tows.length) { this.dropAllTows(); toast("FUEL OUT — loads dropped", "#ff6b6b"); }
      toast("ENGINES DEAD — solar trickle only · helpless until recharged", "#ff6b6b", 3.2);
    }
    // Emergency floor only. A dry ship has the bare trickle, plus what its solar modules add.
    const solar = s.fuelOut
      ? CONFIG.solarRegen + s.derived.solarRegen - this.activeHull().baseShip.solarRegen
      : s.derived.solarRegen;
    if (s.fuel < CONFIG.solarMax)
      s.fuel = Math.min(CONFIG.solarMax, s.fuel + solar * dt);
    // Recover once the floor has crawled to fuelOutRecover (≤ solarMax).
    // ~15–25s of helplessness, then a limp tank — not a free "sip and fly".
    const recoverAt = Math.min(CONFIG.solarMax || 10, CONFIG.fuelOutRecover || 8);
    if (s.fuelOut && s.fuel >= recoverAt - 1e-6) {
      s.fuelOut = false;
      toast("engines online — limp fuel only", "#7bd88f", 1.8);
      sfx("grab");
    }
    if (!s.warned && s.fuel < s.fuelMax * 0.25) { s.warned = true; sfx("warn"); toast("fuel low"); }
    if (s.fuel > s.fuelMax * 0.3) s.warned = false;
    // Brownout band: drama before engines die completely.
    const bf = CONFIG.fuelBrownoutFrac != null ? CONFIG.fuelBrownoutFrac : 0.12;
    const wasBrown = !!s.brownout;
    s.brownout = !s.fuelOut && s.fuelMax > 0 && (s.fuel / s.fuelMax) < bf;
    if (s.brownout && !wasBrown) {
      sfx("warn");
      toast("BROWNOUT — guns stutter · skills may fail", "#ff9a3c", 2.4);
    }
  },

  isBrownout() {
    const s = this.state;
    if (s.brownout != null) return !!s.brownout;
    const bf = CONFIG.fuelBrownoutFrac != null ? CONFIG.fuelBrownoutFrac : 0.12;
    return !!(s.fuelMax > 0 && (s.fuel / s.fuelMax) < bf && !s.fuelOut);
  },

  // health regen: shield after shieldDelay since last hit; armor only if a
  // repair module grants passive armorRepair. Hull never regens passively.
  tickHealth(dt) {
    const s = this.state, h = s.hp;
    h._sinceHit += dt; s.invuln = Math.max(0, s.invuln - dt); s.flash = Math.max(0, s.flash - dt);
    s.shieldFlash = Math.max(0, (s.shieldFlash || 0) - dt);
    s.fireAnimT = Math.max(0, (s.fireAnimT || 0) - dt);   // muzzle-flash frame timer (rendering.js)
    if (h._sinceHit >= (h.shieldDelay || 3) && h.shield < h.shieldMax) h.shield = Math.min(h.shieldMax, h.shield + h.shieldRegen * dt);
    if (h.armorRepair > 0 && h.armor < h.armorMax) h.armor = Math.min(h.armorMax, h.armor + h.armorRepair * dt);
  },

  // ---- skill slots (ForgeEquipment) ----
  tickSkills(dt) {
    const s = this.state;
    if (!s.buffs) s.buffs = {};
    for (const k of Object.keys(s.buffs)) {
      const b = s.buffs[k];
      if (!b || b.t == null) continue;
      b.t -= dt;
      if (b.t <= 0) delete s.buffs[k];
    }
    // Hardener overlays derived resists while the buff lasts.
    const d = s.derived || {}, h = s.hp;
    if (d.res) {
      const hard = s.buffs.hardener;
      const add = (hard && hard.t > 0) ? (hard.resist || 0) : 0;
      h.res.shield = Math.min(0.75, (d.res.shield || 0) + add);
      h.res.armor = Math.min(0.75, (d.res.armor || 0) + add);
      const sealed = s.buffs.sealed;   // damage control
      h.res.hull = Math.min(0.75, (d.res.hull || 0) + add + (sealed ? sealed.resist : 0));
      if (sealed) h.hull = Math.min(h.hullMax, h.hull + sealed.perSec * dt);
    }
    let lockTarget = null;
    if (typeof ForgeCombat !== "undefined" && ForgeCombat.getLock) {
      const lk = ForgeCombat.getLock();
      if (lk && lk.targetId != null && this.findCombatTarget)
        lockTarget = this.findCombatTarget(lk.targetId);
    }
    if (!s.skillShots) s.skillShots = [];
    const ship = {
      x: s.x, y: s.y, vx: s.vx, vy: s.vy,
      shield: s.hp.shield, shieldMax: s.hp.shieldMax, armor: s.hp.armor, armorMax: s.hp.armorMax,
      hull: s.hp.hull, hullMax: s.hp.hullMax, fuel: s.fuel, fuelMax: s.fuelMax,
      fuelCostK: (s.derived && s.derived.fuelCostK) || 1,
      buffs: s.buffs, lockTarget, size: this.hullSize(), inbound: (r) => this.inboundWarhead(r),
      brownout: this.isBrownout(),
      brownoutFail: CONFIG.fuelBrownoutSkillFail != null ? CONFIG.fuelBrownoutSkillFail : 0.38,
      onBrownoutFizzle: (item) => {
        if (typeof toast === "function") toast((item && item.name ? item.name : "skill") + " fizzled — brownout", "#ff9a3c", 1.4);
        if (typeof sfx === "function") sfx("warn");
      },
      spawnSkillShot: (shot) => { if (shot) s.skillShots.push(shot); }
    };
    const fired = ForgeEquipment.tickSkills(dt * 1000, ship);
    s.hp.shield = ship.shield; s.hp.armor = ship.armor; s.hp.hull = ship.hull; s.fuel = ship.fuel;
    if (ship._evadeKick) { s.vx = ship.vx; s.vy = ship.vy; }
    s.buffs = ship.buffs || s.buffs;
    if (fired && fired.length) {
      sfx("buy");
      const eq = ForgeEquipment.getEquipped();
      for (let k = 0; k < fired.length; k++) {
        const slot = fired[k];
        const it = eq && eq.slots ? eq.slots[slot] : null;
        const base = (it && it.base) || "";
        const col = base === "emp_bomb" ? "#b06cff"
          : base === "heavy_torpedo" ? "#ff9a3c"
          : base === "cluster_bomb" ? "#57d1c9"
          : base === "stasis_web" ? "#ff8a3c"
          : base === "energy_neut" || base === "shield_vampire" || base === "armor_vampire" ? "#c47cff"
          : base === "burn_drive" || base === "afterburner" ? "#ff9a3c"
          : "#7df9ff";
        if (typeof burst === "function") { burst(s.x, s.y, col, 7); burst(s.x, s.y, "#ffffff", 3); }
        if (this.pushCombatFx) {
          if (base === "stasis_web" && lockTarget)
            this.pushCombatFx({ kind: "beam", x: s.x, y: s.y, x1: lockTarget.x, y1: lockTarget.y, color: col, life: 0.5 });
          else if ((base === "energy_neut" || base === "shield_vampire" || base === "armor_vampire") && lockTarget)
            this.pushCombatFx({ kind: "beam", x: s.x, y: s.y, x1: lockTarget.x, y1: lockTarget.y, color: col, life: 0.45 });
          else if (base === "burn_drive" || base === "afterburner")
            this.pushCombatFx({ kind: "ring", x: s.x, y: s.y, color: col, life: 0.35, r0: 10, r1: 36 });
        }
      }
    }
    this.updateSkillShots(dt);
    this.tickCombatFx(dt);
    return fired;
  },

  // The hull's size against the starter's, by its bare pools: what a module's points are multiplied with.
  hullSize() { const p = b => b.shieldMax + b.armorMax + b.hullMax; return p(this.activeHull().baseShip) / p(CONFIG.hulls.vulture.baseShip); },
  // The nearest warhead or missile on its way to the ship within r, with the way to take it out of the air.
  inboundWarhead(r) {
    const s = this.state, near = [];
    for (const p of s.skillShots) if (p.hostile) near.push({ x: p.x, y: p.y, drop: () => s.skillShots.splice(s.skillShots.indexOf(p), 1) });
    for (const p of ForgeCombat.inbound(s.hp)) near.push({ x: p.x, y: p.y, drop: () => ForgeCombat.shootDown(p) });
    const d = p => Math.hypot(p.x - s.x, p.y - s.y), best = near.filter(p => d(p) < r).sort((a, b) => d(a) - d(b))[0];
    return best && { x: best.x, y: best.y, drop: () => {
      best.drop(); burst(best.x, best.y, "#ffd24a", 8);
      this.pushCombatFx({ kind: "beam", x: s.x, y: s.y, x1: best.x, y1: best.y, color: "#ffd24a", life: 0.25 });
    } };
  },
  updateSkillShots(dt) {
    const s = this.state;
    if (!s.skillShots || !s.skillShots.length) return;
    for (let i = s.skillShots.length - 1; i >= 0; i--) {
      const p = s.skillShots[i];
      let tgt = p.target;
      if (p.targetId != null && this.findCombatTarget) {
        const live = this.findCombatTarget(p.targetId);
        if (live) { tgt = live; p.target = live; }
      }
      const tx = tgt ? tgt.x : p.tx, ty = tgt ? tgt.y : p.ty;
      if (tx == null || ty == null) { s.skillShots.splice(i, 1); continue; }
      const dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy) || 1;
      const step = (p.speed || 400) * dt;
      if (step >= d) {
        this._detonateSkillShot(p, tgt);
        s.skillShots.splice(i, 1);
      } else {
        p.x += dx / d * step;
        p.y += dy / d * step;
      }
    }
  },

  _detonateSkillShot(p, tgt) {
    const s = this.state;
    const applyEmp = (t, ms) => {
      if (!t) return;
      t._empT = Math.max(t._empT || 0, (ms || 3000) / 1000);
    };
    const applyDmg = (t, dS, dA, dH) => {
      if (!t || !t.hp) return;
      if (typeof ForgeCombat !== "undefined" && ForgeCombat.applyDamage) {
        ForgeCombat.applyDamage(t, dS || 0, dA || 0, dH || 0);
        if (t.hp.hull <= 0) {
          if (t.kind === "subsystem") this._onSubsystemDestroyed(t);
          else if (t.kind !== "enemyBase" && t.kind !== "outpost" && t.kind !== "emplacement") {   // their own update sees them fall
            if (this.onAlienKilled) this.onAlienKilled(t);
          }
        }
      }
    };
    const splash = (cx, cy, r, fn) => {
      if (!(r > 0) || !s.aliens) return;
      const r2 = r * r;
      for (const a of s.aliens) {
        if (!a || a.state === "DEAD" || !a.hp) continue;
        const dx = a.x - cx, dy = a.y - cy;
        if (dx * dx + dy * dy <= r2) fn(a);
      }
    };
    const col = p.color || "#ffd24a";
    if (typeof burst === "function") {
      burst(p.x, p.y, col, p.kind === "cluster_bomb" ? 22 : p.kind === "emp_bomb" ? 18 : 14);
      burst(p.x, p.y, "#ffffff", 7);
      if (p.kind === "cluster_bomb") burst(p.x, p.y, "#7df9ff", 10);
      if (p.kind === "emp_bomb") burst(p.x, p.y, "#e0b0ff", 12);
    }
    this.pushCombatFx && this.pushCombatFx({
      kind: p.kind === "emp_bomb" ? "emp_ring" : p.kind === "cluster_bomb" ? "blast" : "ring",
      x: p.x, y: p.y, color: col,
      life: p.kind === "emp_bomb" ? 0.55 : 0.35,
      r0: 10, r1: p.kind === "cluster_bomb" ? (p.aoe || 280) * 0.45 : 70
    });
    // Hostile warheads (NPC specialists) hit the player ship.
    if (p.hostile) {
      if (p.kind === "emp_bomb") {
        s._empT = Math.max(s._empT || 0, (p.empMs || 2800) / 1000);
        if (typeof toast === "function") toast("EMP HIT", "#b06cff", 1.2);
      } else if (p.kind === "heavy_torpedo" || p.kind === "cluster_bomb") {
        const dmg = ((p.dmgShield || 0) + (p.dmgArmor || 0) + (p.dmgHull || 0)) / 3;
        if (typeof this.damageShip === "function") this.damageShip(Math.max(12, dmg * 0.85));
        if (typeof toast === "function")
          toast(p.kind === "heavy_torpedo" ? "TORPEDO HIT" : "CLUSTER HIT", col, 1.0);
      }
      if (typeof sfx === "function") sfx("crunch");
      return;
    }
    if (p.kind === "emp_bomb") {
      applyEmp(tgt, p.empMs);
      splash(p.x, p.y, p.aoe || 0, (a) => applyEmp(a, (p.empMs || 3500) * 0.7));
      if (typeof toast === "function") toast("EMP!", "#b06cff", 1.2);
    } else if (p.kind === "heavy_torpedo") {
      applyDmg(tgt, p.dmgShield, p.dmgArmor, p.dmgHull);
      if (typeof toast === "function") toast("TORPEDO", "#ff9a3c", 1.0);
    } else if (p.kind === "cluster_bomb") {
      applyDmg(tgt, p.dmgShield, p.dmgArmor, p.dmgHull);
      splash(p.x, p.y, p.aoe || 280, (a) => {
        if (a === tgt) return;
        applyDmg(a, (p.dmgShield || 0) * 0.55, (p.dmgArmor || 0) * 0.55, (p.dmgHull || 0) * 0.55);
      });
      // Splash also chips nearby hardpoints on capitals.
      for (const a of (s.aliens || [])) {
        if (!a || a.state === "DEAD" || !a.subsystems) continue;
        for (const sub of a.subsystems) {
          if (!sub || sub.dead || sub === tgt) continue;
          const dx = sub.x - p.x, dy = sub.y - p.y;
          if (dx * dx + dy * dy <= (p.aoe || 280) * (p.aoe || 280))
            applyDmg(sub, (p.dmgShield || 0) * 0.45, (p.dmgArmor || 0) * 0.45, (p.dmgHull || 0) * 0.45);
        }
      }
      if (typeof toast === "function") toast("CLUSTER", "#57d1c9", 1.0);
    }
    if (typeof sfx === "function") sfx(p.kind === "emp_bomb" ? "boost" : "hit_armor");
  },
  toggleSkill(i) {
    const st = ForgeEquipment.getSkillState()[i];
    if (!st || !st.item) return false;
    if (st.active) { ForgeEquipment.deactivateSkill(i); toast(st.item.name + " off"); }
    else { ForgeEquipment.activateSkill(i); toast(st.item.name + " ON"); sfx("boost"); }
    return true;
  },

  // ---- weapons (ForgeCombat) ----
  // First equipped weapon whose skill is ON (HUD / legacy callers).
  // Auto-fire uses activeWeaponSlots() so multiple armed guns keep independent
  // fire rates — laser + missile both ON no longer share one global cooldown.
  activeWeaponItem() {
    const slots = this.activeWeaponSlots();
    return slots.length ? slots[0].item : null;
  },
  activeWeaponSlots() {
    const eq = ForgeEquipment.getEquipped(), sk = ForgeEquipment.getSkillState();
    const out = [];
    for (let i = 0; i < eq.slots.length; i++) {
      const it = eq.slots[i];
      if (it && it.weapon && sk[i] && sk[i].active) out.push({ slot: i, item: it });
    }
    return out;
  },
  _tickWeaponCds(dt) {
    const s = this.state;
    if (!s.weaponCds) s.weaponCds = [];
    const ms = dt * 1000;
    for (let i = 0; i < s.weaponCds.length; i++)
      s.weaponCds[i] = Math.max(0, (s.weaponCds[i] || 0) - ms);
    // legacy single CD mirror (HUD/scripts): min of active weapons, else 0
    s.weaponCd = Math.max(0, (s.weaponCd || 0) - ms);
  },
  _setWeaponCd(slot, ms) {
    const s = this.state;
    if (!s.weaponCds) s.weaponCds = [];
    while (s.weaponCds.length <= slot) s.weaponCds.push(0);
    s.weaponCds[slot] = ms;
    // keep legacy field as the soonest next shot for UI
    let soon = ms;
    for (let i = 0; i < s.weaponCds.length; i++)
      if (s.weaponCds[i] > 0 && s.weaponCds[i] < soon) soon = s.weaponCds[i];
    s.weaponCd = soon;
  },
  _weaponCdReady(slot) {
    const s = this.state;
    if (!s.weaponCds) s.weaponCds = [];
    return (s.weaponCds[slot] || 0) <= 0;
  },
  // Muzzle punch: recoil, camera kick, flare, fire-frame, bow sparks.
  _onWeaponFired(type) {
    const s = this.state;
    const hx = Math.cos(s.heading || 0), hy = Math.sin(s.heading || 0);
    const kick = type === "cannon" ? 110 : type === "missile" ? 70 : 55;
    s.vx -= hx * kick; s.vy -= hy * kick;
    s.flare = Math.max(s.flare || 0, type === "cannon" ? 1.05 : 0.85);
    s.fireAnimType = type;
    s.fireAnimT = type === "cannon" ? 0.4 : type === "missile" ? 0.34 : 0.3;
    s.camKick = Math.max(s.camKick || 0, type === "cannon" ? 0.62 : type === "missile" ? 0.48 : 0.42);
    const mx = s.x + hx * (CONFIG.shipR || 16) * 1.2;
    const my = s.y + hy * (CONFIG.shipR || 16) * 1.2;
    const col = type === "laser" ? "#4ad2ff" : type === "cannon" ? "#ffb040" : "#57d1c9";
    if (typeof burst === "function") {
      burst(mx, my, col, type === "cannon" ? 12 : 8);
      burst(mx, my, "#ffffff", 3);
    }
  },
  tryFireWeapon(dt) {
    const s = this.state;
    this._tickWeaponCds(dt);
    if (s.hailMode) return; // hail = comms, no combat
    if ((s._empT || 0) > 0) return; // EMP silence — match alien behavior
    if (!ForgeCombat.isLocked()) return;
    const armed = this.activeWeaponSlots();
    if (!armed.length) return;
    // Prefer sticky scan active target when it matches the lock (one target at a time)
    const lockId = ForgeCombat.getLock().targetId;
    const preferId = (s.scanActiveId != null && s.scanActiveId === lockId) ? s.scanActiveId : lockId;
    const target = this.findCombatTarget(preferId);
    if (!target) return;

    for (const { slot, item: w } of armed) {
      if (!this._weaponCdReady(slot)) continue;
      if (typeof target.hp === "number") { this.fireAtRock(target, w, slot); continue; }
      if (target.kind === "outpost") { this.fireAtOutpost(target, w, slot); continue; }
      if (target.kind === "emplacement") { this.fireAtEmplacement(target, w, slot); continue; }
      if (target.kind === "torpedo") { this.fireAtTorpedo(target, w, slot); continue; }
      if (target.kind === "p2drone") { this.fireAtP2Drone(target, w, slot); continue; }
      if (target.kind === "trader") { this.fireAtTrader(target, w, slot); continue; }
      // Range gate per weapon (missile can still fire when laser is out of range)
      const weapRange = (w.weapon.range || 800) * (1 + (s.derived.weaponRange || 0) / 100) * this.wpnRangeMult(w.weapon.type);
      const tgtDist = Math.hypot(target.x - s.x, target.y - s.y);
      if (tgtDist > weapRange) { s._outOfRange = 60; continue; }
      s._outOfRange = 0;
      const over = (s.buffs && s.buffs.overload && s.buffs.overload.t > 0) ? (1 + (s.buffs.overload.damage_pct || 0) / 100) : 1;
      const paint = (s.buffs && s.buffs.painter && s.buffs.painter.t > 0) ? (s.buffs.painter.hitBonus || 0) : 0;
      const brownHit = this.isBrownout() ? -(CONFIG.fuelBrownoutHitPenalty != null ? CONFIG.fuelBrownoutHitPenalty : 0.18) : 0;
      const shipState = {
        x: s.x, y: s.y, vx: s.vx, vy: s.vy,
        weaponDmg: s.derived.weaponDmg * this.territoryDamageMult(s.x, s.y) * over,
        fireRate: s.derived.fireRate, fuel: s.fuel, fuelCostK: s.derived.fuelCostK,
        transversal: true
      };
      this.applyWpnMods(shipState, w.weapon.type);
      shipState.hitBonus = (shipState.hitBonus || 0) + paint + brownHit;
      const preShield = target.hp.shield;
      const res = ForgeCombat.fireWeapon(w, target, s.aliens, shipState);
      if (res.ok) {
        AUDIO.play("shoot");
        s.fuel = shipState.fuel;
        this._setWeaponCd(slot, ForgeCombat.weaponCooldownMs(w, shipState));
        this._onWeaponFired(w.weapon.type);
        if (res.hit) { AUDIO.play(preShield > 0 ? "hit_shield" : "hit_armor");
          const tag = res.crit ? "CRIT " + res.damage : res.glancing ? "graze " + res.damage : "-" + res.damage;
          toast(tag, res.crit ? "#ffd27a" : res.glancing ? "#9aa7b8" : "#ff8f6b"); }
        if (res.dead) {
          if (target.kind === "subsystem") this._onSubsystemDestroyed(target);
          else if (target.kind === "enemyBase") this.onEnemyBaseDestroyed(target);
          else if (target.kind === "battlePilot") {
            target.dead = true; target.state = "DEAD";
            if (this.isBattleMatch && this.isBattleMatch()) this.endBattleMatch("p2_down");
          } else this.onAlienKilled(target);
        }
      } else if (res.reason === "insufficient fuel") { toast("no fuel to fire"); break; }
    }
  },
  // P2 wing drones use flat shield+hp pools — stable combat shell so lasers AND
  // deferred missiles write through to the live drone (see wrapP2Drone).
  fireAtP2Drone(wrap, w, slot) {
    const s = this.state;
    const d = wrap && wrap._drone;
    if (!d || (d.hp || 0) <= 0) { ForgeCombat.clearLock(); return; }
    // Prefer a fresh wrapper so shell + coords match the live drone this frame
    const live = (this.wrapP2Drone && this.wrapP2Drone(d)) || wrap;
    live.x = d.x; live.y = d.y;
    const shipState = { x: s.x, y: s.y, weaponDmg: s.derived.weaponDmg * this.territoryDamageMult(s.x, s.y),
                        fireRate: s.derived.fireRate, fuel: s.fuel, fuelCostK: s.derived.fuelCostK };
    this.applyWpnMods(shipState, w.weapon.type);
    const weapRange = (w.weapon.range || 800) * (1 + (s.derived.weaponRange || 0) / 100) * this.wpnRangeMult(w.weapon.type);
    if (Math.hypot(d.x - s.x, d.y - s.y) > weapRange) { s._outOfRange = 60; return; }
    s._outOfRange = 0;
    const preShield = live.hp.shield;
    const preHull = d.hp;
    const res = ForgeCombat.fireWeapon(w, live, [], shipState);
    if (res.ok) {
      AUDIO.play("shoot");
      s.fuel = shipState.fuel;
      if (slot != null) this._setWeaponCd(slot, ForgeCombat.weaponCooldownMs(w, shipState));
      this._onWeaponFired(w.weapon.type);
      // Instant weapons (laser/cannon) already mutated the shared shell
      if (this._syncDroneFromCombatShell) this._syncDroneFromCombatShell(d);
      else { d.shield = live.hp.shield; d.hp = live.hp.hull; }
      if (res.hit && !res.deferred) {
        AUDIO.play(preShield > 0 ? "hit_shield" : "hit_armor");
        const dealt = Math.max(0, (preShield + preHull) - ((d.shield || 0) + (d.hp || 0)));
        const tag = res.crit ? "CRIT " + (res.damage || Math.round(dealt))
          : res.glancing ? "graze " + (res.damage || Math.round(dealt))
          : "-" + (res.damage || Math.round(dealt));
        toast(tag, res.crit ? "#ffd27a" : res.glancing ? "#9aa7b8" : "#ff8f6b");
      }
      if ((d.hp || 0) <= 0) {
        d.hp = 0;
        burst(d.x, d.y, "#ffb45e", 10);
        sfx("boom");
        if (ForgeCombat.getLock().targetId === d.id) ForgeCombat.clearLock();
        if (s.scanActiveId === d.id) s.scanActiveId = null;
        if (this.advanceScanTarget) this.advanceScanTarget();
        toast("wing drone down", "#ffb45e");
      }
    } else if (res.reason === "insufficient fuel") { toast("no fuel to fire"); }
  },
  // Manual rock fire is allowed but gives NO reward — rocks yield ore only by
  // towing them home. A towed rock is immune. Destroying a rock is pure loss.
  fireAtRock(rock, w, slot) {
    const s = this.state;
    const idx = s.rocks.indexOf(rock);
    if (idx >= 0 && this.isTowed("rocks", idx)) { ForgeCombat.clearLock(); return; }  // towed = immune
    const wrapper = { id: rock.id, x: rock.x, y: rock.y,
                      hp: { shield: 0, armor: 0, hull: rock.hp, res: {} } };
    const shipState = { x: s.x, y: s.y, weaponDmg: s.derived.weaponDmg, fireRate: s.derived.fireRate,
                        fuel: s.fuel, fuelCostK: s.derived.fuelCostK };
    this.applyWpnMods(shipState, w.weapon.type);   // per-weapon skill perks
    const res = ForgeCombat.fireWeapon(w, wrapper, [], shipState);
    if (res.ok) {
      AUDIO.play("shoot");
      s.fuel = shipState.fuel;
      if (slot != null) this._setWeaponCd(slot, ForgeCombat.weaponCooldownMs(w, shipState));
      else s.weaponCd = ForgeCombat.weaponCooldownMs(w, shipState);
      this._onWeaponFired(w.weapon.type);
      if (res.hit) { rock.hp = Math.max(0, wrapper.hp.hull); rock.hitFlash = 0.3; }
      if (rock.hp <= 0) {                              // destroyed → no ore, just gone
        if (idx >= 0) { burst(rock.x, rock.y, rock.col, 12); sfx("crunch"); this.consumeRock(idx); }
        ForgeCombat.clearLock();
      }
    } else if (res.reason === "insufficient fuel") { toast("no fuel to fire"); }
  },

  // Active SCAN (orange pulse): arms quest / site first, then quietly loads
  // every hostile in the current region into the sticky scan queue. Target
  // selection is a separate click on the list (or a world tap).
  scanNearestEnemy() {
    const s = this.state;
    // Wing survey marks take priority — always arm even while combat CD is hot.
    if (this.tryTutorObjectiveScan && this.tryTutorObjectiveScan()) {
      if (this.beginActiveScanPulse) this.beginActiveScanPulse(true);
      return true;
    }
    // Heavy-body CACHE sweep only when the body is actually ready (or already
    // sweeping). A live garrison must not eat combat SCAN — we still need to
    // paint those ships onto the contact list to target them.
    const siteHud = this._siteScanHud && this._siteScanHud();
    if (siteHud && (siteHud.mode === "ready" || siteHud.mode === "scanning")) {
      if (this.trySiteScan && this.trySiteScan()) return true;
    }
    // Cooldown blocks combat spam (same cadence as SURVEY)
    if ((s.scanPulseCd || 0) > 0 && !s.scanPulse) {
      if (typeof toast === "function")
        toast("⊕ scan recharging · " + Math.ceil(s.scanPulseCd) + "s", "#ff8a3c", 1.1);
      return false;
    }
    if (this.beginActiveScanPulse) this.beginActiveScanPulse(false);
    // Pulse itself populates the list at ping; also seed immediately for
    // responsiveness so the first frame after tap already shows contacts.
    if (this.scanRegionIntoList) {
      const reg = this.regionAt(s.x, s.y);
      const before = (s.scanList && s.scanList.length) || 0;
      const n = this.scanRegionIntoList(reg, { aggro: false });
      if (n === 0 && (!s.scanList || !s.scanList.length)) {
        if (typeof toast === "function") toast("⊕ no hostiles in this sector", "#ff8a3c", 1.3);
      } else if (n === 0 && before > 0 && typeof toast === "function") {
        // Rescan with no new contacts still re-sorts by range — confirm that
        toast("⊕ re-sorted · nearest first", "#ff8a3c", 1.2);
      }
    }
    return true;
  },
  lockAlien(al) {
    const s = this.state, shipState = { x: s.x, y: s.y, scanRange: s.derived.scanRange, targets: s.aliens };
    const ok = ForgeCombat.lockOn(al, shipState);
    if (ok) {
      // Mirror into the sticky scan queue + active target so drones + markers track it
      if (this.selectScanTarget) this.selectScanTarget(al.id, { quiet: true });
      else s.scanActiveId = al.id;
      if (al.kind === "battlePilot") {
        sfx("grab"); toast("locking enemy pilot…");
      } else if (al.kind === "p2drone") {
        sfx("grab"); toast("locking wing drone…");
      } else if (al.kind === "subsystem") {
        const parent = s.aliens.find(a => a.id === al.parentId);
        if (parent) ForgeFaction.activateGroup(parent, s.aliens);
        sfx("grab"); toast("locking " + (al.shortName || "hardpoint") + "…", al.color || "#ffd24a");
      } else if (al.kind === "enemyBase") {
        for (const a of s.aliens) if (a._baseId === al.id && a.state === "IDLE") ForgeFaction.activateGroup(a, s.aliens);
        sfx("grab"); toast("acquiring lock…");
      } else if (al.kind === "outpost") {
        this._provokeOutpost(al);
        sfx("grab"); toast("acquiring lock…");
      } else if (al.kind === "emplacement") {
        this._provokeSite(this.siteById(al.siteId));   // waking the platform wakes the garrison
        sfx("grab"); toast("acquiring lock…");
      } else if (al.kind === "torpedo") {
        sfx("grab"); toast("acquiring lock…");
      } else {
        // World-tap lock still wakes the target — deliberate engage, not quiet scan
        ForgeFaction.activateGroup(al, s.aliens);
        sfx("grab"); toast("acquiring lock…");
      }
    } else toast("target out of scan range");
    return ok;
  },

  // Hardpoint kill: cripple parent systems; expose hull when all are down.
  _onSubsystemDestroyed(sub) {
    const s = this.state;
    if (!sub || sub.kind !== "subsystem") return false;
    const parent = s.aliens.find(a => a.id === sub.parentId && a.state !== "DEAD");
    if (!parent || typeof ForgeFaction === "undefined" || !ForgeFaction.onSubsystemDestroyed)
      return false;
    const exposed = ForgeFaction.onSubsystemDestroyed(sub, parent);
    if (typeof burst === "function") {
      burst(sub.x, sub.y, sub.color || "#ffd24a", 18);
      burst(sub.x, sub.y, "#ffffff", 8);
      burst(parent.x, parent.y, "#ff8a3c", 10);
    }
    if (typeof sfx === "function") sfx("boom");
    const label = sub.shortName || "HARDPOINT";
    if (typeof toast === "function") {
      if (sub.subKind === "shield") toast(label + " DOWN — shields offline", "#4ad2ff", 1.8);
      else if (sub.subKind === "engines") toast(label + " DOWN — engines crippled", "#ff9a3c", 1.8);
      else if (sub.subKind === "weapons") toast(label + " DOWN — guns silent", "#ff6b6b", 1.8);
      else toast(label + " DESTROYED", "#ffd24a", 1.5);
      if (exposed) toast("HULL EXPOSED", "#ffd24a", 2.2);
    }
    this.pushCombatFx && this.pushCombatFx({
      kind: "sub_kill", x: sub.x, y: sub.y, color: sub.color || "#ffd24a", life: 0.7
    });
    if (ForgeCombat.getLock().targetId === sub.id) ForgeCombat.clearLock();
    if (s.scanActiveId === sub.id) s.scanActiveId = null;
    if (this.pruneScanList) this.pruneScanList();
    // Auto-lock next hardpoint, or the exposed hull.
    if (this.advanceScanTarget) this.advanceScanTarget();
    else if (exposed && this.lockAlien) this.lockAlien(parent);
    return true;
  },

  pushCombatFx(fx) {
    const s = this.state;
    if (!s.combatFx) s.combatFx = [];
    if (!fx) return;
    s.combatFx.push({
      kind: fx.kind || "ring",
      x: fx.x || 0, y: fx.y || 0,
      x1: fx.x1, y1: fx.y1,
      color: fx.color || "#ffd24a",
      life: fx.life != null ? fx.life : 0.45,
      t: 0,
      r0: fx.r0 || 8,
      r1: fx.r1 || 48,
    });
    if (s.combatFx.length > 48) s.combatFx.splice(0, s.combatFx.length - 48);
  },

  tickCombatFx(dt) {
    const s = this.state;
    if (!s.combatFx || !s.combatFx.length) return;
    for (let i = s.combatFx.length - 1; i >= 0; i--) {
      const f = s.combatFx[i];
      f.t += dt;
      if (f.t >= f.life) s.combatFx.splice(i, 1);
    }
  },
  _provokeOutpost(o) {   // locking or shooting the platform wakes its garrison
    const s = this.state;
    if (o.provoked) return;
    o.provoked = true;
    const g0 = (o._ships || []).find(sh => sh.state !== "DEAD" && sh.hp.hull > 0);
    if (g0) ForgeFaction.activateGroup(g0, s.aliens);
  },
  // Player weapons vs an enemy outpost structure: the platform's flat 3-layer
  // pools wrap into a ForgeCombat-shaped target for one shot (same trick as
  // fireAtRock), then write back. Hull to 0 flips the platform to player
  // control — outposts are captured, never destroyed.
  fireAtOutpost(o, w, slot) {
    const s = this.state;
    if (o.owner === "player") { ForgeCombat.clearLock(); return; }
    const wrapper = { id: o.id, x: o.x, y: o.y,
      hp: { shield: o.shield, shieldMax: o.shieldMax, armor: o.armor, armorMax: o.armorMax,
            hull: o.hull, hullMax: o.hullMax, res: { shield: 0, armor: 0, hull: 0 }, _sinceHit: 0 } };
    const shipState = { x: s.x, y: s.y, weaponDmg: s.derived.weaponDmg * this.territoryDamageMult(s.x, s.y),
                        fireRate: s.derived.fireRate, fuel: s.fuel, fuelCostK: s.derived.fuelCostK };
    this.applyWpnMods(shipState, w.weapon.type);   // per-weapon skill perks
    const res = ForgeCombat.fireWeapon(w, wrapper, [], shipState);
    if (res.ok) {
      AUDIO.play("shoot");
      s.fuel = shipState.fuel;
      if (slot != null) this._setWeaponCd(slot, ForgeCombat.weaponCooldownMs(w, shipState));
      else s.weaponCd = ForgeCombat.weaponCooldownMs(w, shipState);
      this._onWeaponFired(w.weapon.type);
      this._provokeOutpost(o);
      if (res.hit) {
        AUDIO.play(o.shield > 0 ? "hit_shield" : "hit_armor");
        o.shield = wrapper.hp.shield; o.armor = wrapper.hp.armor; o.hull = wrapper.hp.hull;
        const tag = res.crit ? "CRIT " + res.damage : res.glancing ? "graze " + res.damage : "-" + res.damage;
        toast(tag, res.crit ? "#ffd27a" : res.glancing ? "#9aa7b8" : "#ff8f6b");
      }
      if (o.hull <= 0) this._captureOutpostByForce(o);
    } else if (res.reason === "insufficient fuel") { toast("no fuel to fire"); }
  },
  // Player weapons vs a site base emplacement. The platform carries a real 3-layer
  // hp block (armor+hull), so it wraps like an alien; at hull 0 updateSites destroys it
  // (loot payout), as after any other last hit. Firing wakes the site garrison.
  fireAtEmplacement(emp, w, slot) {
    const s = this.state;
    if (emp.destroyed) { ForgeCombat.clearLock(); return; }
    const wrapper = { id: emp.id, x: emp.x, y: emp.y, hp: emp.hp };   // applyDamage mutates emp.hp in place
    const shipState = { x: s.x, y: s.y, weaponDmg: s.derived.weaponDmg * this.territoryDamageMult(s.x, s.y),
                        fireRate: s.derived.fireRate, fuel: s.fuel, fuelCostK: s.derived.fuelCostK };
    this.applyWpnMods(shipState, w.weapon.type);
    const res = ForgeCombat.fireWeapon(w, wrapper, [], shipState);
    if (res.ok) {
      AUDIO.play("shoot"); s.fuel = shipState.fuel;
      if (slot != null) this._setWeaponCd(slot, ForgeCombat.weaponCooldownMs(w, shipState));
      else s.weaponCd = ForgeCombat.weaponCooldownMs(w, shipState);
      this._onWeaponFired(w.weapon.type);
      this._provokeSite(this.siteById(emp.siteId));
      if (res.hit) {
        AUDIO.play(emp.hp.armor > 0 ? "hit_shield" : "hit_armor");
        const tag = res.crit ? "CRIT " + res.damage : res.glancing ? "graze " + res.damage : "-" + res.damage;
        toast(tag, res.crit ? "#ffd27a" : res.glancing ? "#9aa7b8" : "#ff8f6b");
      }
    } else if (res.reason === "insufficient fuel") { toast("no fuel to fire"); }
  },
  // Shoot down an inbound torpedo drone (its own small hull pool). Death is settled
  // by _updateEmpProjectiles the next frame (burst + delist + clear lock).
  fireAtTorpedo(tp, w, slot) {
    const s = this.state;
    const wrapper = { id: tp.id, x: tp.x, y: tp.y, hp: tp.hp };
    const shipState = { x: s.x, y: s.y, weaponDmg: s.derived.weaponDmg * this.territoryDamageMult(s.x, s.y),
                        fireRate: s.derived.fireRate, fuel: s.fuel, fuelCostK: s.derived.fuelCostK };
    this.applyWpnMods(shipState, w.weapon.type);
    const res = ForgeCombat.fireWeapon(w, wrapper, [], shipState);
    if (res.ok) {
      AUDIO.play("shoot"); s.fuel = shipState.fuel;
      if (slot != null) this._setWeaponCd(slot, ForgeCombat.weaponCooldownMs(w, shipState));
      else s.weaponCd = ForgeCombat.weaponCooldownMs(w, shipState);
      this._onWeaponFired(w.weapon.type);
      if (res.hit) { AUDIO.play("hit_armor"); burst(tp.x, tp.y, "#ff9a3c", 4); }
    } else if (res.reason === "insufficient fuel") { toast("no fuel to fire"); }
  },
  lockRock(rockIdx) {
    const s = this.state, r = s.rocks[rockIdx];
    const ok = ForgeCombat.lockOn(r, { x: s.x, y: s.y, scanRange: s.derived.scanRange });
    if (ok) { sfx("grab"); toast("targeting asteroid…"); }
    else toast("asteroid out of range");
    return ok;
  },
  updateLock(dt) {
    const s = this.state, lock = ForgeCombat.getLock();
    if (lock.targetId == null) return;
    const t = this.findCombatTarget(lock.targetId);
    if (!t) { ForgeCombat.clearLock(); return; }
    ForgeCombat.lockOn(t, { x: s.x, y: s.y, scanRange: s.derived.scanRange, targets: s.aliens });
  },

  // ---- alien AI (ForgeFaction) — aliens fire on the player inside updateAlienAI ----
  updateAliens(dt) {
    const s = this.state;
    // Live wing refs — alien AI mutates shield/hp on these objects.
    const fleet = (s.playerFleet || []).filter(d => this.onWing(d) && (d.hp || 0) > 0);
    // Battle duel: expose P2 as a targetable entity so NPC noise doesn't
    // only punish P1 (which skewed even-match balance hard toward P2).
    if (s.playMode === "battle" && s.battle && s.battle.p2 && !s.battle.p2.dead
        && s.battle.p2.hp && s.battle.p2.hp.hull > 0) {
      const p2 = s.battle.p2;
      fleet.push({
        id: p2.id, x: p2.x, y: p2.y, cls: "tank",
        // Flat pools for hitDrone path — map 3-layer into shield+hp
        shield: p2.hp.shield, hp: p2.hp.armor + p2.hp.hull,
        _battleP2: true, _p2Ref: p2,
      });
    }
    if (!s.skillShots) s.skillShots = [];
    const playerState = {
      x: s.x, y: s.y, vx: s.vx, vy: s.vy, hp: s.hp, fuel: s.fuel,
      fleet,
      nebulae: ForgeWorld.getNebulas().map(n => ({ x: n.pos.x, y: n.pos.y })),
      scrambled: false, evade: s.buffs.evade ? s.buffs.evade.dmg_reduce : 0,
      _webT: s._webT || 0, _webSlow: s._webSlow || 0, _empT: s._empT || 0,
      onAlienHit: (shot) => {
        if (!shot || !shot.hit) return;
        s.hp._sinceHit = 0;
        s.shieldFlash = Math.max(s.shieldFlash || 0, 0.35);
        s.flash = Math.max(s.flash || 0, CONFIG.flashT * 0.45);
        if (typeof sfx === "function") sfx("crunch");
        if (typeof burst === "function")
          burst(s.x, s.y, (s.hp.shield > 0) ? "#7df9ff" : "#ffb020", 7);
      },
      spawnHostileSkillShot: (shot) => {
        if (!shot) return;
        shot.hostile = true;
        shot.target = shot.target || { x: s.x, y: s.y, id: "player" };
        s.skillShots.push(shot);
      },
      onSpecialistProc: (kind, alien) => {
        if (kind === "web" && typeof toast === "function") toast("WEBBED", "#ff8a3c", 1.0);
        if (kind === "neut" && typeof toast === "function") toast("NEUTED — fuel drain", "#ff9a3c", 1.1);
        if (kind === "emp" && typeof toast === "function") toast("EMP HIT — systems stutter", "#b06cff", 1.2);
        if (typeof sfx === "function") sfx("warn");
        // Beam / ring FX from the specialist to the player.
        if (alien && this.pushCombatFx) {
          const col = kind === "web" ? "#ff8a3c" : kind === "neut" ? "#c47cff" : kind === "emp" ? "#b06cff"
            : kind === "torpedo" ? "#ff9a3c" : kind === "bomber" ? "#57d1c9" : "#ffd24a";
          this.pushCombatFx({
            kind: (kind === "web" || kind === "neut") ? "beam" : "ring",
            x: alien.x, y: alien.y, x1: s.x, y1: s.y,
            color: col, life: kind === "web" ? 0.55 : 0.4,
            r0: 6, r1: kind === "emp" ? 90 : 40
          });
          if (typeof burst === "function") burst(s.x, s.y, col, 8);
        }
      },
    };
    if (s.scrambledT > 0) s.scrambledT = Math.max(0, s.scrambledT - dt);
    if (s.core == null) s.core = 1;
    const sysOn = (ForgeEquipment.getSkillState() || []).some(sk => sk && sk.active && sk.item && !sk.item.weapon);
    if (sysOn) s.core = Math.max(0, s.core - 0.12 * dt);
    else s.core = Math.min(1, s.core + 0.16 * dt);
    for (const al of s.aliens) {
      if (al.state === "DEAD") continue;
      // Warp-in: hold still + no AI until the portal finishes, then go hot.
      // Negative t = staggered delay before the portal opens.
      if (al._warpIn) {
        al._warpIn.t = (al._warpIn.t || 0) + dt;
        al.vx = al.vy = 0;
        if (al._warpIn.t < 0) continue;
        if (al._warpIn.t >= (al._warpIn.dur || 0.9)) {
          delete al._warpIn;
          al.aggro = true;
          // COMBAT is the dogfight state (ATTACK is not a valid AI node)
          if (al.state !== "DEAD") al.state = "COMBAT";
        } else continue;
      }
      ForgeFaction.updateAlienAI(al, playerState, s.aliens, dt);
      if (playerState.scrambled) s.scrambledT = Math.max(s.scrambledT || 0, 1.15);
      // Heavy NPCs shove nearby asteroids (sandbox presence). Near-player only.
      const pdx = al.x - s.x, pdy = al.y - s.y;
      if ((al.mass || 0) >= 2.2 && (pdx * pdx + pdy * pdy) < 2.8e6 && typeof this.circleHit === "function") {
        const ar = al.r || 20, am = al.mass;
        for (let ri = 0; ri < s.rocks.length; ri++) {
          const rock = s.rocks[ri];
          if (!rock || rock.active === false) continue;
          const rdx = rock.x - al.x, rdy = rock.y - al.y;
          const lim = ar + rock.size * 20 + 60;
          if (rdx * rdx + rdy * rdy > lim * lim) continue;
          this.circleHit(al, ar, am, rock, rock.size * 20, rock.mass);
        }
      }
      if (al.packRole === "carrier" && al.state === "COMBAT" && !al._warpIn) {
        al._dripT = (al._dripT || 0) + dt;
        if (al._dripT >= 7.5 && (al._dripN || 0) < 4) {
          al._dripT = 0; al._dripN = (al._dripN || 0) + 1;
          const spawned = ForgeFaction.generateAlienShip(al.faction, "normal", {
            rng: rnd, x: al.x + 40, y: al.y + 30, groupId: al.groupId,
            isLeader: false, role: "fighter", packRole: "fighter"
          });
          spawned.aggro = true; spawned.state = "COMBAT";
          spawned._warpIn = { t: 0, dur: 0.7 };
          if (typeof applyDangerToShip === "function")
            applyDangerToShip(spawned, al._dangerLevel || getDangerLevel(al.x, al.y));
          s.aliens.push(spawned);
        }
      }
      if (al.x != null) { const d = this.dist(s.x, s.y, al.x, al.y);
        if (d < (al.r || 15) + CONFIG.shipR && s.invuln <= 0 && !s.atStation) this.damageShip(4 + (al.isLeader ? 4 : 0)); }  // ram — no collision inside station exclusion zone
    }
    // Specialist pressure — write back shared pools / status.
    if (playerState.fuel != null && playerState.fuel !== s.fuel) s.fuel = Math.max(0, playerState.fuel);
    if (playerState._webT != null) s._webT = playerState._webT;
    if (playerState._webSlow != null) s._webSlow = playerState._webSlow;
    if (playerState._empT != null) s._empT = playerState._empT;
    if (playerState.vx != null && playerState._webT > 0) { s.vx = playerState.vx; s.vy = playerState.vy; }
    // Age player web / EMP
    if (s._webT > 0) {
      s._webT = Math.max(0, s._webT - dt);
      if (s._webT <= 0) s._webSlow = 0;
      else {
        const slow = Math.min(0.7, s._webSlow || 0.4);
        s.vx *= (1 - slow * dt * 1.8);
        s.vy *= (1 - slow * dt * 1.8);
      }
    }
    if (s._empT > 0) s._empT = Math.max(0, s._empT - dt);
    // Cull drones killed by alien fire this frame
    if (s.playerFleet) {
      for (let i = s.playerFleet.length - 1; i >= 0; i--) {
        const d = s.playerFleet[i];
        if (this.onWing(d) && (d.hp || 0) <= 0)
          this.destroyFleetDrone(d);
      }
    }
    if (s.hp.hull <= 0 && !s.dead) this.onShipDestroyed();
    for (let i = s.aliens.length - 1; i >= 0; i--) {
      const al = s.aliens[i];
      // Deferred missile impacts can kill hardpoints without going through tryFireWeapon.
      if (al.subsystems) {
        for (const sub of al.subsystems) {
          if (sub && !sub.dead && sub.hp && sub.hp.hull <= 0) this._onSubsystemDestroyed(sub);
        }
      }
      if (al.hp.hull <= 0 && !al._looted) this.onAlienKilled(al);
    }
  },
  onAlienKilled(al) {
    if (al._looted) return; al._looted = true; al.state = "DEAD";
    const s = this.state;
    // Battle kill ledger — aliens are spliced out below, so match tick never sees DEAD.
    if (s.playMode === "battle" && s.battle && s.battle.objectives) {
      s.battle.objectives.kills = (s.battle.objectives.kills || 0) + 1;
      if (s.battle._seenDead && al.id != null) s.battle._seenDead.add(al.id);
    }
    burst(al.x, al.y, al.color, 22); burst(al.x, al.y, "#ffd27a", 14); AUDIO.play("explosion");
    // ForgeFaction.getDrops decides WHICH items drop; the danger table decides
    // their tier — kill in null-sec, loot rolls toward Unique/Elite
    const dl = al._dangerLevel || getDangerLevel(al.x, al.y);
    for (const it of ForgeFaction.getDrops(al)) {
      const item = ForgeItemSystem.generateItem(it.base, rollDangerTier(dl, rnd), { ilvl: al.ilvl || 1, rng: rnd });
      s.loot.push({ x: al.x + (rnd() - 0.5) * 24, y: al.y + (rnd() - 0.5) * 24, vx: (rnd() - 0.5) * 24, vy: (rnd() - 0.5) * 24, item, t: 0 });
    }
    // credit bounty orb — base by ship tier × the wedge's reward multiplier
    const rw = al._rewardMult != null ? al._rewardMult : dangerEnemyMult(dl).reward;
    const bounty = Math.round((DANGER.bounty[al.tier] || DANGER.bounty.normal) * rw);
    if (bounty > 0)
      s.loot.push({ x: al.x + (rnd() - 0.5) * 24, y: al.y + (rnd() - 0.5) * 24, vx: (rnd() - 0.5) * 24, vy: (rnd() - 0.5) * 24, credits: bounty, t: 0 });
    toast(al.isLeader ? "ELITE DOWN" : "alien down", al.isLeader ? "#ffb020" : "#e8edf4");
    if (ForgeCombat.getLock().targetId === al.id) ForgeCombat.clearLock();
    if (s.scanActiveId === al.id) s.scanActiveId = null;
    const i = s.aliens.indexOf(al); if (i >= 0) s.aliens.splice(i, 1);
    this.onContractKill(al);   // Phase 4: strike/pirate/bounty progress
    this.onTraderRaiderKilled(al);   // Phase 6: "save the convoy" bonus check
    this.onFactionShipKilled(al);    // faction politics: kill ledger → patrol aggression
    this.onObjectiveKill(al);        // Phase 6: territory pirate/battle ledgers (game/objectives.js)
    // Auto-advance sticky scan queue (EVE flow) — keep weapons hot on next contact
    if (this.pruneScanList) this.pruneScanList();
    if (this.activeWeaponItem() && this.advanceScanTarget) this.advanceScanTarget();
  },
  updateLoot(dt) {
    const s = this.state;
    for (let i = s.loot.length - 1; i >= 0; i--) {
      const L = s.loot[i]; L.x += L.vx * dt; L.y += L.vy * dt; L.vx *= 0.95; L.vy *= 0.95; L.t += dt;
      if (this.dist(s.x, s.y, L.x, L.y) < CONFIG.lootPickR) {
        // Phase 6 trader spills: credit orbs bank directly, ore orbs stack in the hold
        if (L.credits) { s.credits += L.credits; sfx("sell"); toast(`+${L.credits}cr salvaged`, "#ffd24a"); this.checkWin(); }
        else if (L.ore) {
          const slot = s.ore[L.ore] || (s.ore[L.ore] = { count: 0, bonus: false }); slot.count += 1;
          sfx("grab"); toast("+ " + (CONFIG.oreNames[L.ore] || L.ore), (CONFIG.rings.find(r => r.type === L.ore) || {}).col);
        } else {
          s.inventory.push(L.item); sfx("grab"); toast("+ " + L.item.name, CONFIG.rarityCol[L.item.tier]);
          this.onContractItem(L.item);   // Phase 4: salvage-contract pickup hook
        }
        s.loot.splice(i, 1);
      } else if (L.t > 90) s.loot.splice(i, 1);
    }
  },
  onShipDestroyed() {
    const s = this.state;
    // Battle: deaths are match events — deathmatch ends, control respawns at
    // the rally outpost (battle_control intercept). Never the campaign
    // savePoint recovery, which would teleport out of the arena.
    if (s.playMode === "battle") {
      if (this.isBattleMatch && this.isBattleMatch()) this.endBattleMatch("death");
      return;
    }
    const home = this.homeStationObj();
    // Onboarding specials: death is a scripted exit (scout survive / end trap).
    const scripted = !!(this.onTutorSpecialDeath && this.onTutorSpecialDeath());
    if (scripted) {
      // Scout path already advanced the ladder; still need a recovery berth.
      // End path fires the ambush VN / merc restart and may wipe holdings.
      if (s.mercenary) return;
    }
    // recover at the last SAVE point, not the home berth — saving is the only
    // thing that moves your respawn, so an unsaved deep run is a real gamble
    const sp = s.savePoint;
    const at = sp ? { x: sp.x, y: sp.y, name: sp.name } : { x: home.pos.x, y: home.pos.y, name: home.name };
    const lost = this.lossReport(at.name);   // before the ship is moved: it reads who was shooting, and where
    ForgeCombat.onPlayerDeath(s, { x: at.x, y: at.y });
    s.onPlanet = false; s.tapFlyDest = null;   // the old course would fly the new ship straight back
    s.cam.x = s.x; s.cam.y = s.y;
    s.fuel = Math.max(s.fuel, s.fuelMax * 0.5); s.invuln = CONFIG.invulnT * 4;
    if (s.tows.length) this.dropAllTows();
    for (const al of s.aliens) { al.aggro = false; if (al.state !== "DEAD") al.state = "IDLE"; }
    sfx("boom"); toast("SHIP DESTROYED — recovered at " + at.name + " (−" + CONFIG.defeatPenalty + "cr)");
    this.onPlayerDeathContracts();   // Phase 4: defender down → defense contract fails
    if (!scripted) this.showLoss(lost);      // the story missions tell their own ending
  },
  // What a lost ship cost, one line each. By the existing rules the fee and the towed bodies go;
  // everything aboard (goods, ore, items) stays.
  lossReport(berth) {
    const s = this.state, near = (a) => this.dist(s.x, s.y, a.x, a.y);
    const foe = s.aliens.filter(a => a.state === "COMBAT" && near(a) < 1600).sort((a, b) => near(a) - near(b))[0];
    const F = foe && ForgeFaction.FACTIONS[foe.faction], R = this.regionAt(s.x, s.y), where = R ? " in " + this.regionLabel(R) : "";
    const goods = Object.values(s.planetCargo || {}).reduce((n, v) => n + Math.max(0, v | 0), 0);
    const out = [(F ? F.name + " raiders shot you down" : "Your ship broke up") + where + ".",
      "You are back at " + berth + " with the ship repaired.",
      "Recovery fee: " + Math.min(s.credits, CONFIG.defeatPenalty) + "cr."];
    if (s.tows.length) out.push("What you had in tow was left behind.");
    out.push(goods ? "Your hold is safe: " + goods + (goods === 1 ? " good" : " goods") + " still aboard." : "Nothing aboard was lost.");
    return out;
  },
  showLoss(lines) {
    if (HEADLESS || typeof document === "undefined") return;
    const old = document.getElementById("lostModal"); if (old) old.remove();
    const box = document.createElement("div"); box.id = "lostModal";
    box.innerHTML = '<div class="saCard"><h3>SHIP DESTROYED</h3>' + lines.map(() => "<p></p>").join("") + "<button disabled>Continue</button></div>";
    box.querySelectorAll("p").forEach((p, i) => { p.textContent = lines[i]; });
    const b = box.querySelector("button"); b.addEventListener("click", () => box.remove());
    setTimeout(() => { b.disabled = false; }, 700);   // a tap meant for flying must not dismiss it unread
    document.body.appendChild(box);
  },

  // ---- tractor tow chain ----
  towBody(t) { return t.arr === "rocks" ? this.state.rocks[t.i] : this.state.junk[t.i]; },
  towRadius(t) { const b = this.towBody(t); return t.arr === "rocks" ? b.size * 20 : b.r; },
  isTowed(arr, i) { return this.state.tows.some(t => t.arr === arr && t.i === i); },
  nearestGrabbable(range) {
    const s = this.state; let best = null, bd = range;
    for (let i = 0; i < s.rocks.length; i++) { if (!s.rocks[i].active || this.isTowed("rocks", i)) continue;
      const d = this.shipTo(s.rocks[i]); if (d < bd) { bd = d; best = { arr: "rocks", i }; } }
    for (let i = 0; i < s.junk.length; i++) { if (!s.junk[i].active || this.isTowed("junk", i)) continue;
      const d = this.shipTo(s.junk[i]); if (d < bd) { bd = d; best = { arr: "junk", i }; } }
    return best;
  },
  // dock zones (station dockR / outpost dockR) auto-deposit tows, so grabbing
  // NEW tows inside one would bank rocks/junk without ever flying to them.
  // Blocking the grab (not the deposit) forces the intended loop: fly out,
  // tractor the haul, pull it back in. Releasing a tow is always allowed.
  inDockZone() {
    const s = this.state;
    if (s.atStation) return true;
    if (s.outposts) for (const o of s.outposts)
      if (this.dist(s.x, s.y, o.x, o.y) < CONFIG.outpostDockR) return true;
    return false;
  },
  grabTow(arr, i) {
    const s = this.state;
    if (this.isTowed(arr, i)) return false;
    if (this.inDockZone()) { toast("tractor offline in dock zone — haul from open space"); sfx("warn"); return false; }
    if (s.tows.length >= s.towsCap) { toast(`tractor full (${s.towsCap})`); sfx("warn"); return false; }
    const b = arr === "rocks" ? s.rocks[i] : s.junk[i];
    // stamp the sec rating of the grab site — turn-in yields scale by where the
    // haul CAME FROM, not by the (usually safe) wedge it gets sold in
    s.tows.push({ arr, i, dangerLevel: getDangerLevel(b.x, b.y) });
    b.vx = s.vx; b.vy = s.vy;
    const label = arr === "rocks" ? b.type.toUpperCase() : (b.siteChest ? "CACHE CHEST" : "DEBRIS");
    sfx("grab"); toast(`tractor lock: ${label} (${s.tows.length}/${s.towsCap})`);
    return true;
  },
  releaseTowAt(arr, i) {
    const s = this.state, k = s.tows.findIndex(t => t.arr === arr && t.i === i);
    if (k < 0) return false;
    const b = this.towBody(s.tows[k]); b.vx = s.vx * 0.6; b.vy = s.vy * 0.6;
    s.tows.splice(k, 1); sfx("drop"); toast("released"); return true;
  },
  dropAllTows() {
    const s = this.state; if (!s.tows.length) return;
    for (const t of s.tows) { const b = this.towBody(t); b.vx = s.vx * 0.6; b.vy = s.vy * 0.6; }
    s.tows = []; sfx("drop"); toast("all loads released");
  },
  toggleGrabAt(arr, i) { if (this.isTowed(arr, i)) this.releaseTowAt(arr, i); else this.grabTow(arr, i); },
  // Longest reach of link k, middle to middle. Only the first grows with the hull, to clear its stern.
  towLeash(k) { return CONFIG.leashBase + (k ? k * CONFIG.leashStep : this.leashExtra()) + this.towRadius(this.state.tows[k]); },
  tickTows(dt) {
    const s = this.state;
    const dragK = 1 - (1 - CONFIG.towBodyDrag) * (s.derived.towDrag || 1);
    const bd = Math.pow(dragK, dt * 60), pull = 1 - Math.pow(1 - CONFIG.towPull, dt * 60);
    for (let k = 0; k < s.tows.length; k++) {
      const b = this.towBody(s.tows[k]), a = k === 0 ? s : this.towBody(s.tows[k - 1]);
      const leash = this.towLeash(k);
      const dx = b.x - a.x, dy = b.y - a.y, dd = Math.hypot(dx, dy) || 0.001;
      if (dd > leash) { const over = (dd - leash) / dd; b.x -= dx * over; b.y -= dy * over;
        b.vx = lerp(b.vx, a.vx, pull); b.vy = lerp(b.vy, a.vy, pull); }
      b.vx *= bd; b.vy *= bd;
    }
  },
});
