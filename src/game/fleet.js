/*=== HARNESS:FLEET ==========================================================*/
// Player fleet. s.playerFleet is the OWNED drone list (cap DRONES.ownedMax=6);
// each drone carries a role, its duty — "escort" flies with the player in the wing
// (cap = active hull.escortSlots, 1–6; FLEET.max is the fallback base),
// "hangar" idles docked (no AI, no position, no drawing),
// "trade" runs station-to-station for a payout; on arrival role becomes
// "claim" until the player banks the reward (satisfaction loop). Its class,
// d.cls, is separate and stays with it through every duty: attack (also when
// absent), tank or repair (game/drone_mend.js). Read it with droneClass(d). Escorts
// spread targets across nearby aliens, fire their loadout weapon through
// ForgeCombat.applyDamage, and drop into repair/retreat when mauled. Roles are
// assigned from the FLEET dock tab (#fleetPanel); loadouts are edited on the
// LOADOUT screen's drone pages.
const FLEET = {
  max: 1,                   // BASE escort when hull omits escortSlots (starter tug = 1). Hull.escortSlots raises to 6.
  slotNames: ["LEFT WING", "RIGHT WING", "REAR", "PORT FLANK", "STARBOARD FLANK", "TAIL"],
  maxSpeed: 200,            // u/s velocity clamp (more only to keep up with a faster ship)
  scanRange: 520, fireRange: 240, standoff: 180,
  radioRange: 1900,         // command leash (≈ missile range); drones cannot hunt past this from the player
  // DPS nerf — drones were glass-cannon wiping packs alone (0.38× prior formula).
  dmgScale: 0.38,
  fireRateScale: 0.72,      // longer gap between volleys
  repairBelow: 0.30, repairResume: 0.80,   // hp fractions: enter / leave repair
  retreatHull: 0.50,        // retreat when shield 0 AND hp under this fraction
  snapDist: 3000,           // warp/respawn catch-up: teleport to slot beyond this
  trail: "#00e5cc",         // teal — distinct from trade-drone cyan (#00bcd4/#57e6ff)
  tankTrail: "#ffb45e",     // warm — tank intercept drone
  classes: {                // the three stances, as the player reads them
    attack: { name: "ATTACK", col: "#00e5cc", say: "attack drone hunts what you target" },
    tank: { name: "TANK", col: "#ffb45e", say: "tank drone on point — will draw fire" },
    repair: { name: "REPAIR", col: "#7bd88f", say: "repair drone will mend your fleet" },
  },
  tierMult: { normal: 1, rare: 1.35, unique: 1.65, elite: 2.1 },   // cargo-item swap scaling
};

const withdrew = d => (d.state === "repair" || d.state === "retreat") && GAME.onWing(d);
Object.assign(GAME, {
  initFleet(s) { (s || this.state).playerFleet = []; },

  // ---- roles ----------------------------------------------------------------
  // Flies with the ship, in whatever class.
  onWing(d) { return d.role === "escort"; },
  droneClass(d) { return FLEET.classes[d.cls] ? d.cls : "attack"; },
  // What a drone is, in a list: its class in the wing, else its duty.
  droneLabel(d) { return this.onWing(d) ? FLEET.classes[this.droneClass(d)].name : (d.role || "hangar").toUpperCase(); },
  // Saves from before the class was kept apart had a role "tank" beside "escort".
  migrateDrone(d) {
    if (d.role === "tank") { d.role = "escort"; d.cls = "tank"; }
    d.cls = this.droneClass(d); delete d._logiBeam;
    return d;
  },
  escorts(s) { return ((s || this.state).playerFleet || []).filter(this.onWing); },
  tanks(s) { return ((s || this.state).playerFleet || []).filter(d => this.onWing(d) && this.droneClass(d) === "tank"); },
  // escort wing cap from active hull (1–6). Starter = 1; Eclipse crown = 6.
  // All classes share the same deck slots.
  escortCap() {
    const h = this.activeHull ? this.activeHull() : null;
    const n = (h && h.escortSlots != null) ? h.escortSlots : FLEET.max;
    return Math.max(0, Math.min(FLEET.slotNames.length, n | 0));
  },
  // How far from the PLAYER a companion may acquire or chase a hostile.
  radioControlRange() {
    const d = this.state && this.state.derived;
    const r = d && d.radioRange;
    return (r > 0 ? r : FLEET.radioRange);
  },
  _inRadioControl(x, y) {
    const s = this.state;
    return this.dist(s.x, s.y, x, y) <= this.radioControlRange();
  },
  // Drones only hunt what the player has painted: scan-list contacts, the
  // sticky scan target, a live weapon lock, or a marked pirate hull.
  _fleetCommandIds() {
    const s = this.state, ids = new Set();
    if (!s) return ids;
    if (s.scanActiveId != null) ids.add(s.scanActiveId);
    for (const c of (s.scanList || [])) if (c && c.id != null) ids.add(c.id);
    if (typeof ForgeCombat !== "undefined" && ForgeCombat.getLock) {
      const lk = ForgeCombat.getLock();
      if (lk && lk.targetId != null && lk.status !== "none" && lk.status !== "broken")
        ids.add(lk.targetId);
    }
    if (s.pirateTargetId != null) ids.add(s.pirateTargetId);
    if (s.playMode === "battle") ids.add("battle_p2");
    return ids;
  },
  _fleetMayHunt(id) {
    return id != null && this._fleetCommandIds().has(id);
  },
  // hull swap can SHRINK the wing (carrier → tug): demote surplus escorts to
  // the hangar so formation slots never exceed the active hull's deck space.
  enforceEscortCap(s) {
    s = s || this.state;
    const cap = this.escortCap(), esc = this.escorts(s);
    for (let i = esc.length - 1; i >= cap; i--) { esc[i].role = "hangar"; esc[i].state = "follow"; esc[i].targetAlienId = null; }
    if (esc.length > cap) toast(`wing trimmed to ${cap} — hull deck space`, "#ffd27a");
    this.reindexFormation(s);
  },
  // re-pack formation slots 0..n over the wing, tanks last, so that escorts fill the
  // wing places without a gap (hangar/trade drones keep formationIdx:null)
  reindexFormation(s) {
    s = s || this.state;
    const tanks = this.tanks(s), crew = this.escorts(s).filter(d => !tanks.includes(d)), cap = this.escortCap();
    for (const d of s.playerFleet) d.formationIdx = null;
    crew.concat(tanks).forEach((d, k) => {
      d.formationIdx = k;
      const off = k >= crew.length ? DronePilot.pointSlot(tanks.length, k - crew.length, cap) : DronePilot.slot(crew.length, k, cap);
      d.offsetX = off[0]; d.offsetY = off[1];
    });
  },
  // hangar ↔ wing transitions (docked only; trade role is entered via
  // sendOnTradeRun and left via claimTradePayout after arrival)
  setDroneRole(fleetIdx, role) {
    const s = this.state, d = s.playerFleet[fleetIdx];
    if (!d) return { ok: false, reason: "no such drone" };
    if (!s.docked) { toast("role changes need a dock"); sfx("warn"); return { ok: false, reason: "not docked" }; }
    if (d.role === "trade") return { ok: false, reason: "on a trade run" };
    if (d.role === "claim") { toast("claim the trade payout first"); sfx("warn"); return { ok: false, reason: "awaiting claim" }; }
    if (d.role === role) return { ok: false, reason: "already " + role };
    if (role === "escort") {
      if (this.escorts(s).length >= this.escortCap()) {
        toast(`wing full (${this.escortCap()})`); sfx("warn"); return { ok: false, reason: "escort full" };
      }
      d.role = role; this._takePlace(d);
      toast("companion joins your wing", FLEET.trail); sfx("buy");
    } else if (role === "hangar") {
      d.role = "hangar"; d.state = "follow"; d.targetAlienId = null;
      this.reindexFormation(s);
      toast("companion docked in the hangar"); sfx("drop");
    } else return { ok: false, reason: "bad role" };
    return { ok: true, role };
  },

  _takePlace(d) {
    const s = this.state;
    d.state = "follow"; d.targetAlienId = null; d.wcd = 0; d.vx = 0; d.vy = 0;
    this.reindexFormation(s);
    const slot = this.fleetSlotPos(d, s);
    DronePilot.place(d, slot.x, slot.y, s.heading);
  },
  // Attack, tank or repair, in the wing or in the hangar. The drone keeps it whatever it does next.
  setDroneClass(fleetIdx, cls) {
    const s = this.state, d = s.playerFleet[fleetIdx], C = FLEET.classes[cls];
    if (!d || !C) return { ok: false, reason: "no such drone or class" };
    if (!s.docked) { toast("class changes need a dock"); sfx("warn"); return { ok: false, reason: "not docked" }; }
    if (!this.onWing(d) && d.role !== "hangar") return { ok: false, reason: "away" };
    if (cls === "repair" && !DroneMend.able(d)) { toast("fit a repair or shield module first"); sfx("warn"); return { ok: false, reason: "no module" }; }
    d.cls = cls;
    if (this.onWing(d)) this._takePlace(d);
    toast(C.say, C.col); sfx("buy");
    return { ok: true, cls };
  },

  // world position of a drone's formation slot (player frame, heading-rotated)
  fleetSlotPos(d, s) {
    s = s || this.state;
    const a = s.heading + Math.PI / 2, ox = d.offsetX || 0, oy = d.offsetY || 0;
    return { x: s.x + ox * Math.cos(a) - oy * Math.sin(a),
             y: s.y + ox * Math.sin(a) + oy * Math.cos(a) };
  },

  // Flat shield→hull soak for alien fire / lasers.
  damageFleetDrone(d, amount) {
    if (!d || amount <= 0) return false;
    let left = amount;
    if ((d.shield || 0) > 0) {
      const take = Math.min(d.shield, left);
      d.shield -= take; left -= take;
    }
    if (left > 0) d.hp = Math.max(0, (d.hp || 0) - left);
    return (d.hp || 0) <= 0;
  },
  // Station / owned-outpost berth: full patch on every living owned drone so
  // fitted wings come out of dock ready to fight. Does not resurrect wrecks.
  repairDronesOnDock() {
    const s = this.state;
    if (!s) return 0;
    const lists = [s.playerFleet];
    if (s.dockKind === "outpost" && s.outpostDockId != null && this.outpostById) {
      const o = this.outpostById(s.outpostDockId);
      if (o && o.stationedDrones) lists.push(o.stationedDrones);
    }
    let n = 0;
    DroneMend.stop(s.playerFleet);
    for (const list of lists) {
      if (!list) continue;
      for (const d of list) {
        if (!d || (d.hp || 0) <= 0) continue;
        const hurt = d.hp < d.maxHp || (d.shield || 0) < (d.maxShield || 0)
          || (d.maxFuel > 0 && (d.fuel || 0) < d.maxFuel);
        if (this._setDronePools) this._setDronePools(d, d.maxShield || 0, d.maxHp);
        else { d.hp = d.maxHp; d.shield = d.maxShield || 0; }
        if (d.maxFuel > 0) d.fuel = d.maxFuel;
        d.targetAlienId = null;
        if (this.onWing(d) || d.role === "hangar") {
          d.state = "follow";
          d.vx = 0; d.vy = 0;
        }
        if (hurt) n++;
      }
    }
    if (n) toast("wing patched — " + n + " drone" + (n === 1 ? "" : "s"), "#7bd88f");
    return n;
  },
  destroyFleetDrone(d) {
    const s = this.state;
    if (!s || !d) return;
    const i = (s.playerFleet || []).indexOf(d);
    if (i < 0) return;
    const seen = DronePilot.view(d);
    if (typeof burst === "function") burst(seen.x, seen.y, "#ff8a3c", 14);
    if (typeof toast === "function") toast("✖ drone destroyed", "#ff6b6b", 2);
    if (typeof sfx === "function") sfx("warn");
    const fromId = d.fromId, toId = d.toId;
    s.playerFleet.splice(i, 1);
    this.reindexFormation(s);
    if (fromId != null && toId != null && this.unlockTradeRouteIfDone)
      this.unlockTradeRouteIfDone(fromId, toId);
  },

  removeFromFleet(fleetIdx) {
    const s = this.state, d = s.playerFleet[fleetIdx];
    if (!d) return false;
    if (d.role === "trade") { toast("drone is mid trade run"); sfx("warn"); return false; }
    if (d.role === "claim") { toast("claim the trade payout first"); sfx("warn"); return false; }
    s.playerFleet.splice(fleetIdx, 1);
    this.reindexFormation(s);
    toast("companion dismissed"); sfx("drop");
    return true;
  },

  // Bank a finished trade run. Drones park as role "claim" on arrival with the
  // payout held until the player taps CLAIM — intentional delay for the joy of
  // collecting rewards later (dock → FLEET tab).
  claimTradePayout(fleetIdx) {
    const s = this.state, d = s.playerFleet[fleetIdx];
    if (!d) return { ok: false, reason: "no such drone" };
    if (d.role !== "claim") return { ok: false, reason: "nothing to claim" };
    if (!s.docked) { toast("dock to claim a trade payout"); sfx("warn"); return { ok: false, reason: "not docked" }; }
    const pay = Math.max(0, d.payout | 0);
    const stName = this._stName(d.stationId != null ? d.stationId : d.toId);
    s.credits += pay;
    if (pay > 0 && typeof GAME.addXpFromCredits === "function") GAME.addXpFromCredits(pay);
    toast(`★ Claimed +${pay}cr from ${stName}`, "#57e6ff"); sfx("sell");
    s._tutorConvoyClaimed = true;
    if (typeof this.checkWin === "function") this.checkWin();
    d.role = "hangar"; d.state = "follow"; d.targetAlienId = null;
    d.fuel = d.maxFuel; d.shield = d.maxShield;
    const fromId = d.fromId, toId = d.toId != null ? d.toId : d.stationId;
    delete d.fromId; delete d.toId; delete d.fromX; delete d.fromY; delete d.toX; delete d.toY;
    delete d.departMs; delete d.arriveMs; delete d.travelTime; delete d.payout; delete d.progress;
    delete d.surviveP; delete d.convoyId; delete d.laneOffset;
    delete d.laneKey; delete d.laneClicks; delete d.laneMarks; delete d.lanePuzzle;
    delete d._afterAction;
    this.reindexFormation(s);
    if (fromId != null && toId != null && this.unlockTradeRouteIfDone)
      this.unlockTradeRouteIfDone(fromId, toId);
    return { ok: true, payout: pay };
  },

  updateFleet(dt, sArg) {
    const s = sArg || this.state;
    if (!s || !s.playerFleet || !s.playerFleet.length) return;
    DronePilot.wing(s, dt, this.escorts(s).length);
    this._mendFleet(dt);
    const lockId = ForgeCombat.getLock().targetId, aimedAt = lockId != null && this.findCombatTarget ? this.findCombatTarget(lockId) : null;
    for (let fi = s.playerFleet.length - 1; fi >= 0; fi--) {
      const d = s.playerFleet[fi];
      if (d.role === "hangar") continue;   // in the bay: no AI
      if (d.role === "claim") { this._moorClaim(d, dt); continue; }
      if ((d.hp || 0) <= 0) { this.destroyFleetDrone(d); continue; }

      // one-way trade run: wall-clock progress along fromX→toX (with a small
      // perpendicular lane offset so a convoy fans out). On arrival a survival
      // roll fires — success parks the ship as "claim" (payout held); failure
      // destroys it (pirates). No auto-return leg; advances across a background gap.
      if (d.role === "trade") {
        const span = Math.max(1, d.arriveMs - d.departMs);
        d.progress = clamp((this._nowMs() - d.departMs) / span, 0, 1);
        const pos = this.dronePos(d);
        if (d.laneOffset) {   // shift perpendicular to the route
          const a = Math.atan2(d.toY - d.fromY, d.toX - d.fromX) + Math.PI / 2;
          pos.x += Math.cos(a) * d.laneOffset; pos.y += Math.sin(a) * d.laneOffset;
        }
        d.x = pos.x; d.y = pos.y;
        const from = { x: d.fromX, y: d.fromY }, to = { x: d.toX, y: d.toY }, off = d.laneOffset || 0;
        DronePilot.lane(this, d, dt, { key: d.departMs, p: d.progress, dur: span / 1000, O: from, T: to, off,
          start: DronePilot.stationPad(from, to, off), end: DronePilot.stationPad(to, from, -off), busy: d.combat });
        if (this._tickTradeLaneProgress) this._tickTradeLaneProgress(d, dt);
        if (d.progress >= 1) {
          if (this._finishTradeArrival) this._finishTradeArrival(d, fi);
          else {
            const survived = rnd() < (d.surviveP != null ? d.surviveP : 1);
            if (!survived) {
              burst(DronePilot.view(d).x, DronePilot.view(d).y, "#ff5060", 16); sfx("warn");
              toast(`✖ ${DRONES.tiers[d.tier].name} lost to pirates en route to ${this._stName(d.toId)}`, "#ff5060");
              s.playerFleet.splice(fi, 1);
              this.reindexFormation(s);
              continue;
            }
            const destId = d.toId, destName = this._stName(destId), held = d.payout;
            d.role = "claim"; d.state = "follow"; d.targetAlienId = null;
            d.stationId = destId; d.fuel = d.maxFuel; d.shield = d.maxShield;
            d.progress = 1;
            delete d.fromId; delete d.fromX; delete d.fromY; delete d.toX; delete d.toY;
            delete d.departMs; delete d.arriveMs; delete d.travelTime;
            delete d.surviveP; delete d.convoyId; delete d.laneOffset;
            toast(`Trade run arrived at ${destName} — claim +${held}cr in FLEET`, "#ffd27a"); sfx("buy");
            this.reindexFormation(s);
          }
        }
        continue;
      }

      d.wcd = Math.max(0, (d.wcd || 0) - dt);

      if (d.state !== "retreat" && d.shield <= 0 && d.hp < d.maxHp * FLEET.retreatHull) { d.state = "retreat"; d.targetAlienId = null; }
      else if ((d.state === "follow" || d.state === "attack") && d.hp < d.maxHp * FLEET.repairBelow) { d.state = "repair"; d.targetAlienId = null; }
      if (d.state === "retreat" && d.hp >= d.maxHp * FLEET.retreatHull) d.state = "repair";
      if (d.state === "repair" && d.hp > d.maxHp * FLEET.repairResume) d.state = "follow";

      // Attack drones pick targets and go for them at reduced power. Tanks and
      // repair drones keep their place and fire sparingly (their job is another).
      // Radio control: only hostiles inside the player's command bubble
      // (missile-range leash).
      const hunts = this.droneClass(d) === "attack";
      const radioR = this.radioControlRange();
      const inRadio = (x, y) => this.dist(s.x, s.y, x, y) <= radioR;
      if (d.state === "follow" || d.state === "attack" || !hunts) {
        // Resolve current target: prefer player's sticky scan selection (one focus)
        // — but only if that contact is still inside radio control.
        let tgt = null;
        const focusId = s.scanActiveId;
        if (focusId != null) {
          if (focusId === "battle_p2" && s.battle && s.battle.p2 && !s.battle.p2.dead)
            tgt = s.battle.p2;
          else if (this.findCombatTarget)
            tgt = this.findCombatTarget(focusId);
          if (tgt && !inRadio(tgt.x, tgt.y)) tgt = null;
          if (tgt) {
            d.targetAlienId = focusId === "battle_p2" ? "battle_p2" : focusId;
            if (hunts) d.state = "attack";
          }
        }
        if (!tgt && d.targetAlienId === "battle_p2" && s.battle && s.battle.p2 && !s.battle.p2.dead)
          tgt = s.battle.p2;
        else if (!tgt && d.targetAlienId != null)
          tgt = (this.findCombatTarget && this.findCombatTarget(d.targetAlienId))
            || s.aliens.find(a => a.id === d.targetAlienId && a.state !== "DEAD");
        if (tgt && !inRadio(tgt.x, tgt.y)) tgt = null;
        if (tgt && d.targetAlienId != null && !this._fleetMayHunt(d.targetAlienId)
            && !(s.playMode === "battle" && d.targetAlienId === "battle_p2")) tgt = null;
        if (d.targetAlienId != null && !tgt) { d.targetAlienId = null; if (hunts) d.state = "follow"; }
        if (!tgt) {
          // Battle duel: P2 is always a legal command target.
          if (s.playMode === "battle" && s.battle && s.battle.p2 && !s.battle.p2.dead
              && s.battle.p2.hp && s.battle.p2.hp.hull > 0) {
            const p2 = s.battle.p2;
            if (inRadio(p2.x, p2.y) && this.dist(d.x, d.y, p2.x, p2.y) < FLEET.scanRange) {
              tgt = p2; d.targetAlienId = "battle_p2";
              if (hunts) d.state = "attack";
            }
          }
        }
        if (!tgt) {
          // Only hunt painted contacts (scan list / lock / pirate mark).
          const allow = this._fleetCommandIds();
          const taken = new Set();
          for (const o of s.playerFleet) if (o !== d && o.targetAlienId != null) taken.add(o.targetAlienId);
          let best = null, bd = radioR, bestFree = null, bdFree = radioR;
          for (const a of s.aliens) {
            if (a.state === "DEAD" || a._warpIn) continue;
            if (!allow.has(a.id)) continue;
            if (!inRadio(a.x, a.y)) continue;
            const dd = this.dist(d.x, d.y, a.x, a.y);
            if (dd < bd) { bd = dd; best = a; }
            if (dd < bdFree && !taken.has(a.id)) { bdFree = dd; bestFree = a; }
          }
          tgt = bestFree || best;
          if (tgt) { d.targetAlienId = tgt.id; if (hunts) d.state = "attack"; }
        }
        if (tgt && (d.state === "attack" || !hunts)) {
          const ws = (d.loadout || []).filter(m => m.type === "weapon");
          const rateMul = (hunts ? 1 : 0.55) * (FLEET.fireRateScale || 1);
          // p2drone wrappers need live coords from the drone ref
          if (tgt.kind === "p2drone" && tgt._drone) { tgt.x = tgt._drone.x; tgt.y = tgt._drone.y; }
          if (ws.length && d.wcd <= 0 && this.dist(d.x, d.y, tgt.x, tgt.y) <= FLEET.fireRange && !(tgt.takeDamage && tgt.stop(d.x, d.y))) {
            const raw = ws.reduce((a, w) => a + w.dmg, 0);
            const dmg = Math.max(1, Math.round(raw * (FLEET.dmgScale || 0.38) * (hunts ? 1 : 0.55)));
            if (tgt.kind === "p2drone" && tgt._drone) {
              const dr = tgt._drone;
              let left = dmg;
              const sh = Math.min(dr.shield || 0, left);
              const newSh = (dr.shield || 0) - sh; left -= sh;
              const newHp = left > 0 ? Math.max(0, (dr.hp || 0) - left) : (dr.hp || 0);
              if (this._setDronePools) this._setDronePools(dr, newSh, newHp);
              else { dr.shield = newSh; dr.hp = newHp; }
              if ((dr.hp || 0) <= 0) {
                dr.hp = 0; burst(dr.x, dr.y, "#ffb45e", 8);
                if (s.scanActiveId === dr.id) s.scanActiveId = null;
              }
            } else {
              ForgeCombat.applyDamage(tgt, dmg, dmg, dmg);
              if (tgt.kind === "battlePilot") {
                if (tgt.hp && tgt.hp.hull <= 0) {
                  tgt.dead = true; tgt.state = "DEAD";
                  if (this.isBattleMatch && this.isBattleMatch()) this.endBattleMatch("p2_down");
                }
              } else if (!tgt.takeDamage && tgt.hp && tgt.hp.hull <= 0) this.onAlienKilled(tgt);
            }
            d.wcd = (1 / ((ws[0].fireRate || 1) * rateMul));
            DronePilot.shot(d, ws[0]);
            { const at = tgt.flat || tgt; burst(at.x, at.y, FLEET.classes[this.droneClass(d)].col, 2); }
          }
        }
      }

      if (this.dist(d.x, d.y, s.x, s.y) > FLEET.snapDist) {
        const slot = this.fleetSlotPos(d, s);
        DronePilot.place(d, slot.x, slot.y, s.heading);
        continue;
      }
      const leashed = this.dist(d.x, d.y, s.x, s.y) > radioR;
      if (leashed && d.state === "attack") { d.state = "follow"; d.targetAlienId = null; }
      const job = DroneMend.job(d);
      if (this.droneClass(d) === "tank") DronePilot.tank(this, d, dt, this._tankThreat(d, radioR));
      else if (!hunts && job && job.visit && d.state !== "retreat") DronePilot.beside(this, d, dt, job.to);
      else {
        const tgt = d.state === "attack" ? this._wingTarget(d.targetAlienId) : null;
        if (tgt && inRadio(tgt.x, tgt.y)) DronePilot.attack(this, d, dt, tgt);
        else if (d.state === "retreat") DronePilot.retreat(this, d, dt, aimedAt);
        else DronePilot.escort(this, d, dt, aimedAt);
      }
    }
  },
  // Repair drones and shield modules at work, for the ship, its wing and the guards of an outpost close by.
  _mendFleet(dt) {
    const s = this.state, C = CONFIG.mend, q = DroneMend.side(s);
    q.fleet = s.playerFleet; q.burning = !!(s.buffs && s.buffs.burn && s.buffs.burn.t > 0);
    if (DroneMend.due(q)) {
      const p2 = s.battle && s.battle.p2;
      q.cap = s.playMode === "battle" ? C.battleCap : C.cap[getDangerLevel(s.x, s.y) - 1];
      q.foe = !!(p2 && !p2.dead && this.dist(p2.x, p2.y, s.x, s.y) < C.clear);
      for (const a of s.aliens) if (a.state !== "DEAD" && this.dist(a.x, a.y, s.x, s.y) < C.clear) { q.foe = true; break; }
      q.guards.length = 0;
      for (const o of s.outposts || []) if (o.owner === "player" && this.dist(o.x, o.y, s.x, s.y) < C.near + 400) q.guards.push(...(o.stationedDrones || []), ...(o.droneGuards || []));
    }
    DroneMend.tick(this, q, dt);
    DroneMend.mendSelf(s.playerFleet, withdrew, q.cap, q.fight, dt);
  },
  _wingTarget(id) {
    const s = this.state, p2 = s.battle && s.battle.p2;
    if (id == null) return null;
    if (id === "battle_p2") return p2 && !p2.dead ? p2 : null;
    return (this.findCombatTarget && this.findCombatTarget(id)) || s.aliens.find(a => a.id === id && a.state !== "DEAD") || null;
  },
  // Whom a tank shields the ship from: its own target, else the nearest hostile the player has painted.
  _tankThreat(d, radioR) {
    const s = this.state, own = this._wingTarget(d.targetAlienId);
    if (own && this.dist(s.x, s.y, own.x, own.y) <= radioR) return own;
    const allow = this._fleetCommandIds();
    let foe = null, bd = radioR;
    for (const a of s.aliens) {
      if (a.state === "DEAD" || !allow.has(a.id)) continue;
      const dd = this.dist(s.x, s.y, a.x, a.y);
      if (dd < bd) { bd = dd; foe = a; }
    }
    return foe;
  },
  // Arrived, payout not claimed yet: the drone waits on its pad at the station it flew to.
  _moorClaim(d, dt) {
    const st = ForgeWorld.getStations(), at = st.find(x => x.id === (d.stationId != null ? d.stationId : d.toId)), from = st.find(x => x.id === d.fromId) || st.find(x => x !== at);
    if (!at || !from) return;
    const mates = this.state.playerFleet.filter(q => q.role === "claim" && q.stationId === d.stationId && q.fromId === d.fromId);
    const pad = DronePilot.stationPad(at.pos, from.pos, -(mates.indexOf(d) - (mates.length - 1) / 2) * DRONES.laneSpacing);
    d.x = pad.x; d.y = pad.y;
    DronePilot.follow(this, d, dt, () => ({ x: pad.x, y: pad.y, vx: 0, vy: 0, face: pad.face }), true);
  },

  // ---- world drawing: every drone in view, whoever owns it and whatever its duty ----
  // FLYING is filled once a frame by the FLIGHT source at the end of this file.
  drawDrones(g) {
    if (HEADLESS) return;
    const s = this.state, z = s.cam.zoom, sz = 9 * z;
    for (const q of FLYING) {
      const d = q.o, t = d.state === "attack" ? this._wingTarget(d.targetAlienId) : d.state === "defend" ? s.aliens.find(a => a.id === d.targetAlienId) : null;
      if (t) {   // faint red line to its target
        g.strokeStyle = "rgba(255,80,96,0.30)"; g.lineWidth = Math.max(0.8, z);
        g.beginPath(); g.moveTo(q.x, q.y); g.lineTo((t.x - s.cam.x) * z + CONFIG.W / 2, (t.y - s.cam.y) * z + CONFIG.H / 2); g.stroke();
      }
      if (FLIGHT.draw(g, d, q.x, q.y)) continue;
      // no model: the sprite of its tier, else a drawn wedge; with a ring for the shield
      if (!ART.draw(g, "drone_t" + (d.tier || 0), q.x, q.y, q.width, q.heading))
        this.drawDroneShape(g, q.x, q.y, q.heading, sz, q.side === "foe" ? "#ff6a5e" : (DRONES.tierCol && DRONES.tierCol[d.tier]) || FLEET.trail);
      if (d.maxShield > 0 && d.shield > 0) {
        g.globalAlpha = 0.6 * Math.min(1, d.shield / d.maxShield); g.strokeStyle = "#4ad2ff"; g.lineWidth = 1;
        g.beginPath(); g.arc(q.x, q.y, sz + 4 * z, 0, TAU); g.stroke(); g.globalAlpha = 1;
      }
    }
    FLIGHT.beams(g);
    // bars and names over everything: red for the other side's drones, as on enemies
    const barW = 26 * z, px = Math.max(6, Math.round(7 * z)); g.font = `bold ${px}px monospace`; g.textAlign = "center";
    const bar = (x, y, h, part, col) => { g.fillStyle = "#1c2430"; g.fillRect(x, y, barW, h); g.fillStyle = col; g.fillRect(x, y, barW * clamp(part, 0, 1), h); };
    let names = 0;
    for (const q of FLYING) {
      const d = q.o, x = q.x - barW / 2, y = q.y - sz - 8 * z, model = FLIGHT.drew(d) && d.maxShield > 0;
      bar(x, y, 3 * z, d.hp / d.maxHp, q.side === "foe" ? "#ff5060" : "#7bd88f");
      if (model) bar(x, y - 3 * z, 2 * z, d.shield / d.maxShield, "#4ad2ff");
      if (d.role === "snd" && d.maxFuel) bar(x, y + 4 * z, 2 * z, d.fuel / d.maxFuel, "#c7d2e0");
      const name = d.role === "trade" ? "TRADE" : d.role === "claim" ? "READY" : this.onWing(d) && q.side !== "foe" ? WING_TAGS[d.formationIdx] : null;
      if (!name) continue;
      let ny = y - (model ? 4 * z : 0) - 3; const w = name.length * px * 0.6 + 2;
      for (let i = 0; i < names; i++) { const n = NAMED[i]; if (Math.abs(n.x - q.x) < (n.w + w) / 2 && Math.abs(n.y - ny) < px) { ny = n.y - px - 1; i = -1; } }   // taken: a line higher
      const n = NAMED[names] || (NAMED[names] = {}); names++; n.x = q.x; n.y = ny; n.w = w;
      g.fillStyle = "#e8edf4"; g.fillText(name, q.x, ny);
    }
    g.textAlign = "left";
  },

  // teal ▲ on the minimap disc, player-marker sized (same overlay geometry
  // trick as encounters/bases/trade drones — hud.js untouched)
  drawFleetMinimap(g) {
    if (HEADLESS) return;
    const s = this.state; if (!s.playerFleet.length) return;
    const k = Math.min(CONFIG.W / 390, CONFIG.H / 700);
    const R = 44 * k, cx = CONFIG.W - 58 * k, cy = 118 * k;
    const kMap = R / ((s.derived && s.derived.scanRange) || 1000);
    g.save(); g.beginPath(); g.arc(cx, cy, R, 0, TAU); g.clip();
    for (const d of s.playerFleet) {
      if (d.role === "hangar") continue;
      const v = DronePilot.view(d), dx = (v.x - s.x) * kMap, dy = (v.y - s.y) * kMap;
      if (dx * dx + dy * dy > R * R) continue;
      const px = cx + dx, py = cy + dy, t = 3 * k;
      g.fillStyle = d.role === "trade" ? "#ffd27a" : ((DRONES.tierCol && DRONES.tierCol[d.tier]) || FLEET.trail);   // trade runs gold-flagged, else quality-tier colour
      g.beginPath(); g.moveTo(px, py - t); g.lineTo(px + t, py + t); g.lineTo(px - t, py + t);
      g.closePath(); g.fill();
    }
    g.restore();
  },

  // HUD markers for in-flight trade runs: an on-screen ring + ETA over the drone,
  // or a clamped edge arrow pointing to it (with ETA) when it's off the viewport.
  // Drawn on top of the flight HUD; a no-op while docked (panel covers the canvas).
  drawTradeMarkers(g) {
    if (HEADLESS) return;
    const s = this.state;
    const runs = (s.playerFleet || []).filter(d => d.role === "trade");
    if (!runs.length) return;
    const now = this._nowMs(), W = CONFIG.W, H = CONFIG.H, inset = 20;
    for (const d of runs) {
      const p = this.dronePos(d), pt = this.SF(p.x, p.y);
      const eta = "⇪ " + this._fmtEta((d.arriveMs - now) / 1000);
      const on = pt.x >= 0 && pt.x <= W && pt.y >= 0 && pt.y <= H;
      g.fillStyle = "#57e6ff"; g.strokeStyle = "#57e6ff";
      if (on) {
        g.lineWidth = 1.5; g.beginPath(); g.arc(pt.x, pt.y, 10, 0, TAU); g.stroke();
        g.font = "bold 9px monospace"; g.textAlign = "center";
        g.fillText(eta, pt.x, pt.y - 15); g.textAlign = "left";
      } else {
        const cx = W / 2, cy = H / 2, a = Math.atan2(pt.y - cy, pt.x - cx);
        const ex = clamp(cx + Math.cos(a) * W, inset, W - inset);
        const ey = clamp(cy + Math.sin(a) * H, inset, H - inset);
        g.save(); g.translate(ex, ey); g.rotate(a);
        g.beginPath(); g.moveTo(9, 0); g.lineTo(-6, -6); g.lineTo(-6, 6); g.closePath(); g.fill();
        g.restore();
        g.font = "bold 9px monospace"; g.textAlign = "center";
        g.fillText(eta, clamp(ex, 26, W - 26), ey < inset + 12 ? ey + 18 : ey - 12);
        g.textAlign = "left";
      }
    }
  },

  // ---- loadout editing: cargo item → drone module entry ----
  // Slots are UNTYPED: any module fits any of the drone's DRONES.slotCount slots.
  // The item's own nature decides how it BEHAVES on the drone — a weapon deals
  // damage, a repair module heals hull, everything else recharges shield — so a
  // player can build a 3-weapon glass cannon or an all-repair tank by choice.
  // The module keeps a reference to its source item (srcItem) so a later swap
  // or unequip returns the real item to cargo — refits are reversible. Factory
  // built-ins (DRONES.tiers loadouts) have no srcItem and are simply replaced.
  fleetItemToModule(item) {
    if (!item) return null;
    const mult = FLEET.tierMult[item.tier] || 1;
    const base = item.base || "";
    const fn = (item.skill && item.skill.skill_fn) || "";
    const roleOf = (m) => this._modRole ? this._modRole(m) : null;
    if (item.weapon) {
      const w = item.weapon;
      // Nerf: was 10× layer-avg (drones melted packs). Now ~3.8× before dmgScale in fire.
      const mod = { type: "weapon", name: item.name, srcItem: item, base, skillFn: fn, itemTier: item.tier,
        dmg: Math.max(1, Math.round(3.8 * (w.dmgShield + w.dmgArmor + w.dmgHull) / 3 * mult)),
        amount: 0, fuelCost: 1,
        fireRate: Math.round(10000 / ForgeCombat.weaponCooldownMs(item, { fireRate: 1 })) / 10 };
      mod.role = roleOf(mod) || "dps";
      return mod;
    }
    // Read the item's REAL rolled stats (base_stats + specials) via _sumAttr —
    // items carry armor_repair / shield_regen flat values (catalog.js) that a
    // rarer roll pushes higher; a bare fallback would silently ignore all of it.
    const armorRepair = this._sumAttr([item], "armor_repair") + ((fn === "armor_repair" || fn === "hull_repair") ? (item.skill.regen_amount || 0) : 0);
    if (armorRepair > 0 || fn === "armor_repair" || fn === "hull_repair" || (item.base && item.base.indexOf("repair") >= 0)) {
      const amt = armorRepair || 4;
      const mod = { type: "repair", name: item.name, srcItem: item, base, skillFn: fn, itemTier: item.tier, dmg: 0,
        amount: Math.round(amt * mult * 10) / 10, fuelCost: 0.5, fireRate: 0.5 };
      mod.role = roleOf(mod);
      return mod;
    }
    // fallback: anything else acts as a shield-recharge utility module
    const shieldRegen = this._sumAttr([item], "shield_regen") + (fn === "shield_regen" ? (item.skill.regen_amount || 0) : 0);
    const amt = shieldRegen || 5;
    const mod = { type: "remote", name: item.name, srcItem: item, base, skillFn: fn, itemTier: item.tier, dmg: 0,
      amount: Math.round(amt * mult * 10) / 10, fuelCost: 0.4, fireRate: 0.5, range: 420 };
    mod.role = roleOf(mod);
    return mod;
  },
  // fit a cargo item into a slot by INDEX; a displaced player-fitted module hands
  // its source item back to cargo (factory built-ins just vanish). slotIdx beyond
  // the current rack appends into the next free slot (up to DRONES.slotCount).
  fleetSwapModule(fleetIdx, slotIdx, invIdx) { return this.droneFitModule(this.state.playerFleet[fleetIdx], slotIdx, invIdx); },
  fleetUnequipModule(fleetIdx, slotIdx) { return this.droneUnequipModule(this.state.playerFleet[fleetIdx], slotIdx); },
  fleetReorderModule(fleetIdx, fromIdx, toIdx) { return this.droneReorderModule(this.state.playerFleet[fleetIdx], fromIdx, toIdx); },

  // ---- drone-object module cores (shared by hangar drones AND berthed outpost
  // drones): operate on a drone struct `d` directly, drawing from / returning to
  // the player's ship cargo (s.inventory). Any module fits any of DRONES.slotCount
  // untyped slots; slotIdx past the rack appends into the next free slot. ----
  droneFitModule(d, slotIdx, invIdx) {
    const s = this.state;
    if (!d) return false;
    if (!d.loadout) d.loadout = [];
    const mod = this.fleetItemToModule(s.inventory[invIdx]);
    if (!mod) { toast("nothing to fit"); sfx("warn"); return false; }
    if (slotIdx >= d.loadout.length && d.loadout.length >= DRONES.slotCount) {
      toast(`all ${DRONES.slotCount} slots full — unfit one first`); sfx("warn"); return false;
    }
    s.inventory.splice(invIdx, 1);
    if (slotIdx < d.loadout.length) {
      if (d.loadout[slotIdx].srcItem) s.inventory.push(d.loadout[slotIdx].srcItem);
      d.loadout[slotIdx] = mod;
    } else d.loadout.push(mod);
    if (this.reapplyDroneStats) this.reapplyDroneStats(s);   // bake drone-skill dmg into the fresh module
    toast("fitted " + mod.name); sfx("grab");
    return true;
  },
  // pull ANY module off the drone by slot index, freeing the slot. Player-fitted
  // modules return their source item to cargo; factory built-ins have no item to
  // give back, so they're simply discarded (the slot opens up for your own pick).
  droneUnequipModule(d, slotIdx) {
    const s = this.state;
    if (!d || !d.loadout || !d.loadout[slotIdx]) return false;
    const mod = d.loadout[slotIdx];
    d.loadout.splice(slotIdx, 1);
    if (mod.srcItem) { s.inventory.push(mod.srcItem); toast("module returned to cargo"); }
    else toast("removed built-in " + (mod.name || "module"));   // factory: nothing to return
    if (this.droneClass(d) === "repair" && !DroneMend.able(d)) toast("no repair module left — this drone cannot mend", "#ffd27a");
    if (this.reapplyDroneStats) this.reapplyDroneStats(s);   // pulling a cap-boosting module must shrink maxHp/maxShield back down
    sfx("drop");
    return true;
  },
  // swap two occupied module slots (drag one drone slot onto another to reorder)
  droneReorderModule(d, fromIdx, toIdx) {
    if (!d || !d.loadout) return false;
    const n = d.loadout.length;
    if (fromIdx < 0 || fromIdx >= n || toIdx < 0 || toIdx >= n || fromIdx === toIdx) return false;
    const tmp = d.loadout[toIdx]; d.loadout[toIdx] = d.loadout[fromIdx]; d.loadout[fromIdx] = tmp;
    sfx("grab");
    return true;
  },

  // ================= DOM FLEET PANEL (#fleetPanel — build.py <body>) ===========
  // Role-assignment command board (its own dock tab): every OWNED drone as a
  // card with badge + hp/shield, its class (attack, tank, repair) and per-role
  // actions — wing ⇄ hangar, dispatch on trade runs, dismiss. Module refits live on the LOADOUT screen.
  _flDOM() {
    if (HEADLESS || typeof document === "undefined") return null;
    if (this._fl) return this._fl;
    const $ = id => document.getElementById(id);
    const panel = $("fleetPanel");
    if (!panel) return null;
    this._fl = {
      panel, cred: $("ftCred"), summary: $("ftSummary"),
      sections: $("ftSections"),
      wingList: $("ftWingList"), hangarList: $("ftHangarList"),
      wingCount: $("ftWingCount"), hangarCount: $("ftHangarCount"),
      // legacy alias — click wiring + older callers used fl.list
      list: $("ftSections") || $("ftList"),
      convoy: $("ftConvoy"), _shown: false, _tick: 0,
    };
    return this._fl;
  },
  syncFleetDOM() {
    const fl = this._flDOM(); if (!fl) return;
    const s = this.state, show = !!(s.docked && s.dockTab === "fleet");
    fl.panel.classList.toggle("show", show);
    if (show) this._syncDockTabs(fl.panel);
    if (!show) { fl._shown = false; return; }
    if (!fl._shown) { fl._shown = true; fl._tick = 0; this.renderFleetPanel(); }
    fl._tick++;
    // ~3Hz live trade progress/hp — but NEVER rebuild under a held finger: a tap
    // whose press/release straddles a rebuild targets a destroyed node and its
    // click never fires (reads as "the button ignored me"). Next tick catches up.
    // Also freeze while a fleet-card drag is in flight.
    if (fl._tick % 20 === 1 && !(this.uiPointerHeld && this.uiPointerHeld())
        && !this._flDragging)
      this.renderFleetPanel();
  },
  // One drone card into a wing/hangar bucket. Trade/claim land in hangar but
  // are not draggable; wing and hangar cards carry data-drag for DnD.
  _renderFleetCard(d, fi, parent) {
    const s = this.state, ui = this._flUI = this._flUI || { pick: null };
    const esc = this.escorts(s).length;
    const flying = d.role === "trade";
    const awaiting = d.role === "claim";
    const onWing = this.onWing(d), cls = this.droneClass(d);
    const canDrag = onWing || d.role === "hangar";
    const card = this._drEl("flCard" + (flying ? " flTradeCard" : "") + (awaiting ? " flClaimCard" : ""), null, parent);
    card.dataset.fi = String(fi);
    if (canDrag) card.dataset.drag = "1";
    const top = this._drEl("flTop", null, card);
    this._drEl("drTag t" + d.tier, DRONES.tiers[d.tier].name, top);
    const roleBadge = {
      escort: [FLEET.classes[cls].name, FLEET.classes[cls].col],
      hangar: ["HANGAR", "#8a8f98"], trade: ["TRADE RUN", "#ffd27a"],
      claim: ["READY", "#57e6ff"],
    };
    const [rl, rc] = roleBadge[d.role] || [d.role, "#c7d2e0"];
    const roleEl = this._drEl("flRole", rl, top); roleEl.style.color = rc; roleEl.style.borderColor = rc;
    if (onWing && d.formationIdx != null)
      this._drEl("flSlotLbl",
        cls === "tank" ? "POINT" : (FLEET.slotNames[d.formationIdx] || `SLOT ${d.formationIdx + 1}`),
        top);
    const bars = this._drEl("flBars", null, card);
    const bar = (v, max, cls) => {
      const out = this._drEl("drBarOut flBarOut", null, bars);
      const fill = this._drEl("drBarFill " + cls, null, out);
      fill.style.width = Math.round(clamp(max > 0 ? v / max : 0, 0, 1) * 100) + "%";
    };
    bar(d.hp, d.maxHp, "flHp"); bar(d.shield, d.maxShield, "flSh");

    if (flying) {
      const etaSec = Math.max(0, (d.arriveMs - this._nowMs()) / 1000);
      const trRow = this._drEl("flBars", null, card);
      this._drEl("drRoute", `${this._stName(d.fromId)} → ${this._stName(d.toId)}`, trRow);
      this._drEl("flEta", "ETA " + this._fmtEta(etaSec), trRow).style.color = "#57e6ff";
      const barOut = this._drEl("drBarOut flTradeBar", null, card);
      const fill = this._drEl("drBarFill", null, barOut);
      fill.style.width = Math.round(clamp(d.progress || 0, 0, 1) * 100) + "%";
      this._drEl("flNote", `+${d.payout}cr ready to claim on arrival · in flight, can't redirect`, card);
      return card;
    }

    if (awaiting) {
      const dest = this._stName(d.stationId != null ? d.stationId : d.toId);
      this._drEl("flNote", `Arrived at ${dest} — payout waiting`, card);
      if (d._afterAction && d._afterAction.length)
        this._drEl("flNote", "after-action: " + d._afterAction.join(" · "), card);
      const actRow = this._drEl("flBars", null, card);
      const claim = this._drEl("btn:ghBtn go flClaim", `★ CLAIM +${d.payout}cr`, actRow);
      claim.dataset.act = "claim"; claim.dataset.fi = String(fi);
      return card;
    }

    // Class: one of three. Repair needs something to mend with.
    const able = DroneMend.able(d), clsRow = this._drEl("flClassRow", null, card);
    for (const k in FLEET.classes) {
      const C = FLEET.classes[k], on = k === cls, b = this._drEl("btn:ghBtn flClass" + (on ? " on" : ""), (on ? "▣ " : "") + C.name, clsRow);
      b.dataset.act = "class"; b.dataset.fi = String(fi); b.dataset.cls = k;
      b.setAttribute("aria-pressed", String(on));
      if (on) b.style.color = C.col;
      if (k === "repair" && !able) b.disabled = true;
    }
    if (!able) this._drEl("flNote", "⚠ Repair needs a repair or shield module", card);
    else if (cls === "repair") {
      const p = DroneMend.power(d), what = [p.canHull && "hull and armour", p.canShield && "shields"].filter(Boolean).join(", ");
      this._drEl("flNote", "● mends " + what, card).style.color = FLEET.classes.repair.col;
    }

    const actRow = this._drEl("flBars", null, card);
    if (onWing) {
      const hg = this._drEl("btn:ghBtn flToHangar", "→ HANGAR", actRow);
      hg.dataset.act = "hangar"; hg.dataset.fi = String(fi);
    } else if (d.role === "hangar") {
      const es = this._drEl("btn:ghBtn flToEscort", "JOIN WING", actRow);
      es.dataset.act = "escort"; es.dataset.fi = String(fi);
      es.disabled = esc >= this.escortCap();
    }
    if (this.dockedOutpost && this.dockedOutpost() && this.dockedOutpost().owner === "player"
        && d.role !== "trade" && d.role !== "claim") {
      const rfb = this._drEl("btn:ghBtn flToEscort", "→ QUEUE", actRow);
      rfb.dataset.act = "reinforce"; rfb.dataset.fi = String(fi);
    }
    if (s.playMode !== "battle") {   // an arena has no stations to trade with
      const tr = this._drEl("btn:ghBtn flTrade", ui.pick === fi ? "▾ CHOOSE DESTINATION" : "SEND ON TRADE RUN", actRow);
      tr.dataset.act = "trade"; tr.dataset.fi = String(fi);
    }
    const rm = this._drEl("btn:ghBtn flRemove", "DISMISS", actRow);
    rm.dataset.act = "remove"; rm.dataset.fi = String(fi);

    if (ui.pick === fi) {
      const picker = this._drEl("flDest", null, card);
      const dests = this.tradeDestinations([d]);
      if (!dests.length) {
        this._drEl("ghNote", "No other stations to trade with.", picker);
      } else {
        this._drEl("flDestHead", `From ${this._stName(s.dockStationId)} — outbound lanes only · live success for THIS drone`, picker);
        for (const dst of dests) {
          const row = this._drEl("btn:flDestRow" + (dst.locked ? " muted" : ""), null, picker);
          row.dataset.act = "dispatch"; row.dataset.fi = String(fi); row.dataset.dest = String(dst.id);
          if (dst.locked) row.disabled = true;
          const nm = this._drEl("flDestName", (dst.discovered ? "" : "◇ ") + dst.name
            + (dst.locked ? "  LOCKED" : ""), row);
          if (!dst.discovered) nm.style.color = "#9ab8e0";
          this._drEl("flDestEta", (dst.band ? dst.band.label + " · " : "") + this._fmtEta(dst.etaSec), row);
          const payEl = this._drEl("flDestPay",
            (dst.success != null ? Math.round(dst.success * 100) + "% · " : "") + "+" + dst.payout + "cr", row);
          if (dst.success != null) payEl.style.color = dst.success >= 0.7 ? "#7bd88f" : dst.success >= 0.45 ? "#ffd27a" : "#ff8a8a";
          if (dst.hint) row.title = (dst.flavor ? dst.flavor + " — " : "") + dst.hint;
        }
        this._drEl("ftListPad", null, picker);
      }
      const cancel = this._drEl("btn:ghBtn flDestCancel", "cancel", picker);
      cancel.dataset.act = "cancelpick";
    }
    return card;
  },
  _renderRelicGrid(fl) {
    if (HEADLESS || typeof document === "undefined" || !fl) return;
    let grid = document.getElementById("ftRelics");
    if (!grid) {
      grid = document.createElement("div");
      grid.id = "ftRelics";
      grid.className = "ftRelics";
      const wrap = fl.summary && fl.summary.parentNode;
      if (!wrap) return;
      wrap.appendChild(grid);
    }
    grid.innerHTML = "";
    if (typeof HAIL_RELICS === "undefined") return;
    const have = new Set(this.state.relics || []);
    for (const r of HAIL_RELICS) {
      const cell = document.createElement("div");
      cell.className = "ftRelic" + (have.has(r.id) ? " have" : "");
      cell.title = have.has(r.id) ? r.name : "unknown relic";
      if (have.has(r.id)) {
        const img = document.createElement("img");
        img.src = "sprites/relics/" + r.art + ".png";
        img.alt = r.name;
        cell.appendChild(img);
      }
      grid.appendChild(cell);
    }
  },
  renderFleetPanel() {
    const fl = this._flDOM(); if (!fl) return;
    const s = this.state;
    fl.cred.textContent = Math.round(s.credits);
    const esc = this.escorts(s).length;
    const cap = this.escortCap();
    const trade = s.playerFleet.filter(d => d.role === "trade").length;
    const claimN = s.playerFleet.filter(d => d.role === "claim").length;
    const hangarN = s.playerFleet.filter(d => d.role === "hangar").length;
    fl.summary.textContent = `Owned ${s.playerFleet.length}/${DRONES.ownedMax} · Wing ${esc}/${cap} · On trade runs ${trade}`
      + (claimN ? ` · Ready to claim ${claimN}` : "")
      + ` · Relics ${(s.relics || []).length}/12`;   // always: it names the empty shelf below
    this._renderRelicGrid(fl);
    if (fl.wingCount) fl.wingCount.textContent = esc + "/" + cap;
    if (fl.hangarCount) fl.hangarCount.textContent = String(hangarN + trade + claimN);
    this.renderConvoyCard();

    const wingList = fl.wingList, hangarList = fl.hangarList;
    // Fallback if an old game.html is still open without the split sections.
    if (!wingList || !hangarList) {
      const list = fl.list; if (!list) return;
      list.innerHTML = "";
      if (!s.playerFleet.length) { this._drEl("ghNote", "No drones yet — build one in the HANGAR tab.", list); return; }
      s.playerFleet.forEach((d, fi) => this._renderFleetCard(d, fi, list));
      return;
    }

    wingList.innerHTML = "";
    hangarList.innerHTML = "";
    if (!s.playerFleet.length) {
      this._drEl("ghNote", "No drones yet — build one in the HANGAR tab.", hangarList);
      this._drEl("ghNote", "Wing empty — drag a hangar drone here.", wingList);
      return;
    }

    const entries = s.playerFleet.map((d, fi) => ({ d, fi }));
    const wing = entries.filter(e => this.onWing(e.d))
      .sort((a, b) => (a.d.formationIdx ?? 99) - (b.d.formationIdx ?? 99));
    // Hangar bucket: idle hangar by tier desc, then claim, then in-flight trade.
    const roleRank = { hangar: 0, claim: 1, trade: 2 };
    const bay = entries.filter(e => !this.onWing(e.d))
      .sort((a, b) => {
        const ra = roleRank[a.d.role] ?? 9, rb = roleRank[b.d.role] ?? 9;
        if (ra !== rb) return ra - rb;
        return (b.d.tier || 0) - (a.d.tier || 0) || a.fi - b.fi;
      });

    if (!wing.length) this._drEl("ghNote", "Wing empty — drag a hangar drone here (or JOIN WING).", wingList);
    else wing.forEach(({ d, fi }) => this._renderFleetCard(d, fi, wingList));

    if (!bay.length) this._drEl("ghNote", "Hangar empty — dismiss a wing drone or build one in HANGAR.", hangarList);
    else bay.forEach(({ d, fi }) => this._renderFleetCard(d, fi, hangarList));
  },
  // ================= TRADE CONVOY (#ftConvoy) ==================================
  // 3-step builder: hangar drones → destination → confirm/launch. Payout stacks
  // (10% fleet penalty per extra ship); bigger/hardier force = better survival.
  _convoyUI() {
    const u = this._flUI = this._flUI || { pick: null };
    if (!u.convoy) u.convoy = { open: false, selIds: [], dest: null };
    return u.convoy;
  },
  _ftConvoyStep(parent, num, title, chipText, hint, active) {
    const step = this._drEl("ftConvoyStep", null, parent);
    const head = this._drEl("ftConvoyStepHead", null, step);
    const pill = this._drEl("ftStepPill" + (active ? "" : " dim"), String(num), head);
    this._drEl("ftStepTitle", title, head);
    if (chipText != null) this._drEl("ftStepChip", chipText, head);
    if (hint) this._drEl("ftStepHint", hint, step);
    return step;
  },
  renderConvoyCard() {
    const fl = this._flDOM(); if (!fl || !fl.convoy) return;
    const s = this.state, cv = this._convoyUI(), battle = s.playMode === "battle";
    fl.convoy.parentNode.style.display = battle ? "none" : "";
    if (battle) return;
    fl.convoy.innerHTML = "";
    const eligible = s.playerFleet.filter(d => d.role === "hangar")
      .slice()
      .sort((a, b) => (b.tier || 0) - (a.tier || 0) || (a.id || 0) - (b.id || 0));
    // drop any selections that are no longer eligible (dispatched/dismissed)
    cv.selIds = cv.selIds.filter(id => eligible.some(d => d.id === id));

    if (!cv.open) {
      const idle = this._drEl("ftConvoyIdle", null, fl.convoy);
      this._drEl("ftConvoyIdleTitle", "Trade Convoy", idle);
      const stat = this._drEl("ftConvoyIdleStat", null, idle);
      if (eligible.length) {
        stat.innerHTML = `<b>${eligible.length}</b> hangar drone${eligible.length === 1 ? "" : "s"} free · up to <b>${DRONES.tradeConvoyMax}</b> per run`;
      } else {
        stat.textContent = "No hangar drones free right now";
      }
      const btn = this._drEl("btn:ghBtn go ftConvoyNew", "＋ START CONVOY", idle);
      btn.dataset.cv = "open"; btn.disabled = !eligible.length;
      this._drEl("ftConvoyIdleTip", eligible.length
        ? "Pick idle hangar drones, choose a station, launch together. More ships → safer trip, shared payout."
        : "Build drones in the HANGAR tab, or drag a wing drone back to the Hangar Bay above.", idle);
      return;
    }

    const nSel = cv.selIds.length;
    const nPay = Math.max(1, nSel);
    const hasShips = nSel > 0;
    const selected = cv.selIds.map(id => eligible.find(d => d.id === id)).filter(Boolean);
    const dests = this.tradeDestinations(hasShips ? selected : []);
    const destObj = dests.find(dd => dd.id === cv.dest) || null;
    const pct = hasShips && destObj && destObj.success != null
      ? Math.round(destObj.success * 100)
      : (hasShips ? Math.round(this._convoySurvive(nSel, Math.max(0, ...selected.map(d => d.tier || 0))) * 100) : 0);
    const total = destObj ? this._convoyTotal(destObj.payout, nPay) : 0;
    const ready = hasShips && !!destObj;

    // ---- 1 · Ships ----
    const step1 = this._ftConvoyStep(fl.convoy, 1, "Choose drones",
      nSel + "/" + DRONES.tradeConvoyMax,
      "Hangar bay only — wing drones stay with the ship.",
      true);
    const ships = this._drEl("ftConvoyShips", null, step1);
    ships.id = "ftConvoyShips";
    if (!eligible.length) {
      this._drEl("ghNote", "No hangar drones free — pull one from the wing or build in HANGAR.", ships);
    } else {
      eligible.forEach(d => {
        const on = cv.selIds.indexOf(d.id) >= 0;
        const spec = DRONES.tiers[d.tier] || { name: "Drone" };
        const row = this._drEl("btn:ftShipRow" + (on ? " sel" : ""), null, ships);
        row.dataset.cv = "toggle"; row.dataset.id = String(d.id);
        this._drEl("ftShipChk", on ? "✔" : "", row);
        const tag = this._drEl("drTag t" + d.tier, spec.name, row);
        if (DRONES.tierCol && DRONES.tierCol[d.tier]) tag.style.borderColor = DRONES.tierCol[d.tier];
        const meta = this._drEl("ftShipMeta", null, row);
        this._drEl("ftShipName", "T" + d.tier + " · " + spec.name, meta);
        this._drEl("ftShipHp",
          "HP " + Math.round(d.hp) + "/" + d.maxHp + " · SH " + Math.round(d.shield) + "/" + Math.max(1, d.maxShield),
          meta);
      });
    }

    // ---- 2 · Route ----
    const fromName = this._stName(s.dockStationId);
    const step2 = this._ftConvoyStep(fl.convoy, 2, "Choose destination",
      destObj ? destObj.name : "none",
      "From " + fromName + " — outbound only. Flavor + hint + band + live success. Locked = convoy on that directed lane.",
      hasShips);
    const destWrap = this._drEl("ftConvoyDests", null, step2);
    destWrap.id = "ftConvoyDests";
    if (!dests.length) {
      this._drEl("ghNote", "No other stations to trade with.", destWrap);
    } else {
      for (const dst of dests) {
        const pay = this._convoyTotal(dst.payout, nPay);
        const on = cv.dest === dst.id;
        const row = this._drEl("btn:flDestRow" + (on ? " sel" : "") + (hasShips && !dst.locked ? "" : " muted"), null, destWrap);
        row.dataset.cv = "dest"; row.dataset.dest = String(dst.id);
        if (dst.locked) row.disabled = true;
        const nm = this._drEl("flDestName", dst.name + (dst.locked ? "  LOCKED" : ""), row);
        if (!dst.discovered) {
          nm.style.color = "#9ab8e0";
          this._drEl("ftUncharted", "◇ Uncharted", row);
        }
        const bandLbl = dst.band ? dst.band.label : "";
        this._drEl("flDestEta", (bandLbl ? bandLbl + " · " : "") + this._fmtEta(dst.etaSec), row);
        const suc = dst.success != null ? Math.round(dst.success * 100) + "% · " : "";
        const payEl = this._drEl("flDestPay",
          hasShips ? (suc + "+" + pay + "cr") : ("+" + dst.payout + "cr"), row);
        if (dst.success != null) payEl.style.color = dst.success >= 0.7 ? "#7bd88f" : dst.success >= 0.45 ? "#ffd27a" : "#ff8a8a";
        if (!hasShips) payEl.title = "Solo payout — select drones to see convoy total";
        if (dst.hint) row.title = (dst.flavor ? dst.flavor + " — " : "") + dst.hint;
      }
      this._drEl("ftListPad", null, destWrap);
    }

    // ---- 3 · Confirm ----
    const confirm = this._drEl("ftConvoyConfirm" + (ready ? " ready" : ""), null, fl.convoy);
    const route = this._drEl("ftConvoyRoute", null, confirm);
    if (ready) {
      route.innerHTML = `<span>${nSel}</span> drone${nSel === 1 ? "" : "s"} → <span>${destObj.name}</span>`;
    } else if (hasShips) {
      route.textContent = nSel + " drone" + (nSel === 1 ? "" : "s") + " selected — pick a destination";
    } else if (destObj) {
      route.textContent = "Route set to " + destObj.name + " — pick drones";
    } else {
      route.textContent = "Select drones and a destination";
    }
    const stats = this._drEl("ftConvoyStats", null, confirm);
    const chip = (lbl, val, cls) => {
      const el = this._drEl("ftConvoyStat", null, stats);
      this._drEl("ftConvoyStatLbl", lbl, el);
      const v = this._drEl("ftConvoyStatVal" + (cls ? " " + cls : ""), val, el);
      return v;
    };
    chip("Payout", ready ? ("+" + total + " cr") : "—");
    chip("Survival", ready ? ("~" + pct + "%") : "—", ready ? "ok" : "");
    chip("ETA", ready ? this._fmtEta(destObj.etaSec) : "—", ready ? "eta" : "");
    const explain = destObj
      ? ((destObj.flavor ? destObj.flavor + " " : "") + (destObj.hint || "")
        + (destObj.puzzle ? " · " + destObj.puzzle.name : "")
        + " · " + (destObj.attacks || "?") + " attacks / " + (destObj.clicks || "?") + " clicks")
      : "Extra ships share the payout (−" + Math.round(DRONES.convoyPenalty * 100) + "% each beyond the first). Survival is the lane puzzle, not raw hull count.";
    this._drEl("ftConvoyExplain", explain, confirm);
    const actions = this._drEl("ftConvoyActions", null, confirm);
    const go = this._drEl("btn:ghBtn go ftConvoyLaunch",
      ready ? ("LAUNCH · +" + total + "cr") : "LAUNCH CONVOY", actions);
    go.dataset.cv = "launch"; go.disabled = !ready;
    const cancel = this._drEl("btn:ghBtn ftConvoyCancel", "Cancel", actions);
    cancel.dataset.cv = "close";
  },

  // Drop a fleet card onto escort/hangar section (from touch DnD in ui.js).
  fleetDropRole(fi, dropRole) {
    const d = this.state.playerFleet[fi];
    if (!d) return { ok: false, reason: "no such drone" };
    if (d.role === "trade" || d.role === "claim") {
      toast("finish the trade run first"); sfx("warn");
      return { ok: false, reason: "busy" };
    }
    if (dropRole === "escort") {
      if (this.onWing(d)) return { ok: true, role: d.role }; // already on wing
      return this.setDroneRole(fi, "escort");
    }
    if (dropRole === "hangar") {
      if (d.role === "hangar") return { ok: true, role: "hangar" };
      return this.setDroneRole(fi, "hangar");
    }
    return { ok: false, reason: "bad drop" };
  },

  // ---- DOM event wiring (boot-time, non-headless; mirrors wireContractsDOM) ----
  wireFleetDOM() {
    const fl = this._flDOM(); if (!fl) return;
    fl.panel.querySelectorAll(".ghTab").forEach(btn => {
      btn.addEventListener("click", () => this.setDockTab(btn.dataset.tab));
    });
    const launch = document.getElementById("ftLaunch");
    if (launch) launch.addEventListener("click", () => { input.closeMenu = true; });
    const clickRoot = fl.sections || fl.list;
    if (clickRoot) clickRoot.addEventListener("click", (e) => {
      const btn = e.target.closest ? e.target.closest("[data-act]") : null;
      if (!btn) return;
      const ui = this._flUI = this._flUI || { pick: null };
      const fi = btn.dataset.fi != null ? +btn.dataset.fi : -1;
      const act = btn.dataset.act;
      if (act === "remove") { ui.pick = null; this.removeFromFleet(fi); }
      else if (act === "escort") { ui.pick = null; this.setDroneRole(fi, "escort"); }
      else if (act === "class") { ui.pick = null; this.setDroneClass(fi, btn.dataset.cls); }
      else if (act === "hangar") { ui.pick = null; this.setDroneRole(fi, "hangar"); }
      else if (act === "reinforce") {
        ui.pick = null;
        if (this.enqueueNetworkReinforcement) this.enqueueNetworkReinforcement(fi);
        else if (this.enqueueReinforcement) this.enqueueReinforcement(fi);
      }
      else if (act === "claim") { ui.pick = null; this.claimTradePayout(fi); }
      else if (act === "trade") { ui.pick = ui.pick === fi ? null : fi; }   // toggle the picker
      else if (act === "cancelpick") { ui.pick = null; }
      else if (act === "dispatch") { const r = this.sendOnTradeRun(fi, +btn.dataset.dest); if (r.ok) ui.pick = null; }
      this.renderFleetPanel();
    });
    if (fl.convoy) fl.convoy.addEventListener("click", (e) => {
      const btn = e.target.closest ? e.target.closest("[data-cv]") : null;
      if (!btn) return;
      const cv = this._convoyUI(), act = btn.dataset.cv;
      if (act === "open") { cv.open = true; }
      else if (act === "close") { cv.open = false; cv.selIds = []; cv.dest = null; }
      else if (act === "toggle") {
        const id = +btn.dataset.id, at = cv.selIds.indexOf(id);
        if (at >= 0) cv.selIds.splice(at, 1);
        else if (cv.selIds.length < DRONES.tradeConvoyMax) cv.selIds.push(id);
        else { toast(`convoy holds ${DRONES.tradeConvoyMax} ships max`); sfx("warn"); }
      }
      else if (act === "dest") {
        const destId = +btn.dataset.dest;
        if (this.tradeRouteLocked && this.tradeRouteLocked(this.state.dockStationId, destId)) {
          toast("route locked — claim the arriving fleet first"); sfx("warn"); return;
        }
        cv.dest = destId;
      }
      else if (act === "launch") {
        const idxs = cv.selIds.map(id => this.state.playerFleet.findIndex(d => d.id === id)).filter(i => i >= 0);
        const r = this.launchTradeConvoy(idxs, cv.dest);
        if (r.ok) { cv.open = false; cv.selIds = []; cv.dest = null; }
      }
      this.renderFleetPanel();
    });
  },
});

// ---- who flies: every drone in view, with its class, tier and modules, in every duty and on both sides ----
const FLYING = [], NAMED = [], WING_TAGS = FLEET.slotNames.map((_, i) => "FLEET-" + (i + 1));
function flyDrone(G, see, d, side) {
  const v = DronePilot.view(d), q = see(d, v), m = v.mend; if (!q) return;   // where it is seen: on a run its record stays behind
  DronePilot.screen(G, d, q);
  q.id = v.model; q.width = 9 * G.state.cam.zoom * (2.8 + 0.4 * v.tier); q.loadout = v.loadout; q.side = side;
  q.heading = v.heading; q.bank = v.bank; q.thrust = v.thrust; q.boost = v.boost; q.hull = 1 - v.damage; q.shield = d.shield || 0;
  q.fired = v.shots; q.shot = v.shotKind; q.hitFrom = v.hits ? v.hitAngle : undefined;
  q.friend = m ? m.to : null; q.mends = !!(m && m.hull); q.charges = !!(m && m.shield);
  if (q.x > -80 && q.y > -80 && q.x < CONFIG.W + 80 && q.y < CONFIG.H + 80) FLYING.push(q);
}
FLIGHT.from(flyDrones);
function flyDrones(G, see) {
  const s = G.state, mine = "friend", foe = "foe"; FLYING.length = 0;
  for (const d of s.playerFleet) if (d.role !== "hangar") flyDrone(G, see, d, mine);   // the bay has no place in the world
  for (const o of s.outposts) {
    if (o.owner !== "player") continue;
    for (const d of o.stationedDrones || []) flyDrone(G, see, d, mine);
    for (const d of o.droneGuards || []) flyDrone(G, see, d, mine);
    for (const t of o.reinforceTransit || []) flyDrone(G, see, t.drone, mine);
  }
  const b = s.playMode === "battle" && s.battle; if (!b) return;
  const rf = b.reinforce, p2 = b.p2;
  if (rf) { for (const d of rf.snD) flyDrone(G, see, d, mine); for (const d of rf.rival.snD) flyDrone(G, see, d, foe); }
  if (p2 && !p2.dead && p2.fleet) for (const d of p2.fleet) if (d.hp > 0) flyDrone(G, see, d, foe);
}
