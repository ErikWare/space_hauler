/*=== HARNESS:FLEET ==========================================================*/
// Player fleet. s.playerFleet is the OWNED drone list (cap DRONES.ownedMax=6);
// each drone carries a role — "escort" flies a formation slot around the player
// (cap = active hull.escortSlots, 1–6; FLEET.max is the fallback base),
// "hangar" idles docked (no AI, no position, no drawing),
// "trade" runs station-to-station for a payout; on arrival role becomes
// "claim" until the player banks the reward (satisfaction loop). Escorts
// spread targets across nearby aliens, fire their loadout weapon through
// ForgeCombat.applyDamage, and drop into repair/retreat when mauled. Roles are
// assigned from the FLEET dock tab (#fleetPanel); loadouts are edited on the
// LOADOUT screen's drone pages.
const FLEET = {
  max: 1,                   // BASE escort when hull omits escortSlots (starter tug = 1). Hull.escortSlots raises to 6.
  offsets: [[-80, 0], [80, 0], [0, 80], [-140, 60], [140, 60], [0, 150]],
  slotNames: ["LEFT WING", "RIGHT WING", "REAR", "PORT FLANK", "STARBOARD FLANK", "TAIL"],
  // Tank parks ahead of the bow and soaks fire (aliens prefer tank targets).
  tankOffset: [0, -110],
  maxSpeed: 200,            // u/s velocity clamp
  damping: 0.85,            // velocity retention per frame @60fps (lerp toward goal)
  scanRange: 520, fireRange: 240, standoff: 180,
  radioRange: 1900,         // command leash (≈ missile range); drones cannot hunt past this from the player
  // DPS nerf — drones were glass-cannon wiping packs alone (0.38× prior formula).
  dmgScale: 0.38,
  fireRateScale: 0.72,      // longer gap between volleys
  repairBelow: 0.30, repairResume: 0.80,   // hp fractions: enter / leave repair
  retreatHull: 0.50,        // retreat when shield 0 AND hp under this fraction
  retreatOffset: 40,        // retreat point sits this far behind the player
  snapDist: 3000,           // warp/respawn catch-up: teleport to slot beyond this
  trail: "#00e5cc",         // teal — distinct from trade-drone cyan (#00bcd4/#57e6ff)
  tankTrail: "#ffb45e",     // warm — tank intercept drone
  tierMult: { normal: 1, rare: 1.35, unique: 1.65, elite: 2.1 },   // cargo-item swap scaling
};

Object.assign(GAME, {
  initFleet(s) { (s || this.state).playerFleet = []; },

  // ---- roles ----------------------------------------------------------------
  escorts(s) { return ((s || this.state).playerFleet || []).filter(d => d.role === "escort" || d.role === "tank"); },
  tanks(s) { return ((s || this.state).playerFleet || []).filter(d => d.role === "tank"); },
  // escort wing cap from active hull (1–6). Starter = 1; Eclipse crown = 6.
  // Tank and escort share the same deck slots.
  escortCap() {
    const h = this.activeHull ? this.activeHull() : null;
    const n = (h && h.escortSlots != null) ? h.escortSlots : FLEET.max;
    return Math.max(0, Math.min(FLEET.offsets.length, n | 0));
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
    if (esc.length > cap) toast(`escort wing trimmed to ${cap} — hull deck space`, "#ffd27a");
    this.reindexFormation(s);
  },
  // re-pack formation slots 0..n over ESCORTS ONLY (hangar/trade drones keep
  // formationIdx:null — indexing the whole owned list would hand them offsets)
  reindexFormation(s) {
    s = s || this.state;
    let k = 0;
    for (const d of s.playerFleet) {
      if (d.role !== "escort" && d.role !== "tank") { d.formationIdx = null; continue; }
      d.formationIdx = k;
      if (d.role === "tank") {
        d.offsetX = FLEET.tankOffset[0]; d.offsetY = FLEET.tankOffset[1];
      } else {
        d.offsetX = FLEET.offsets[k][0]; d.offsetY = FLEET.offsets[k][1];
      }
      k++;
    }
  },
  // hangar ↔ escort/tank transitions (docked only; trade role is entered via
  // sendOnTradeRun and left via claimTradePayout after arrival)
  setDroneRole(fleetIdx, role) {
    const s = this.state, d = s.playerFleet[fleetIdx];
    if (!d) return { ok: false, reason: "no such drone" };
    if (!s.docked) { toast("role changes need a dock"); sfx("warn"); return { ok: false, reason: "not docked" }; }
    if (d.role === "trade") return { ok: false, reason: "on a trade run" };
    if (d.role === "claim") { toast("claim the trade payout first"); sfx("warn"); return { ok: false, reason: "awaiting claim" }; }
    if (d.role === role) return { ok: false, reason: "already " + role };
    if (role === "escort" || role === "tank") {
      if (this.escorts(s).length >= this.escortCap() && d.role !== "escort" && d.role !== "tank") {
        toast(`escort wing full (${this.escortCap()})`); sfx("warn"); return { ok: false, reason: "escort full" };
      }
      // Switching escort↔tank while already deployed just flips the stance.
      const wasWing = d.role === "escort" || d.role === "tank";
      if (!wasWing && this.escorts(s).length >= this.escortCap()) {
        toast(`escort wing full (${this.escortCap()})`); sfx("warn"); return { ok: false, reason: "escort full" };
      }
      d.role = role; d.state = "follow"; d.targetAlienId = null; d.wcd = 0; d.vx = 0; d.vy = 0;
      this.reindexFormation(s);
      const slot = this.fleetSlotPos(d, s);
      d.x = slot.x; d.y = slot.y;
      if (role === "tank")
        toast("tank drone on point — will draw fire", FLEET.tankTrail);
      else
        toast("companion joins your wing", FLEET.trail);
      sfx("buy");
    } else if (role === "hangar") {
      d.role = "hangar"; d.state = "follow"; d.targetAlienId = null;
      this.reindexFormation(s);
      toast("companion docked in the hangar"); sfx("drop");
    } else return { ok: false, reason: "bad role" };
    return { ok: true, role };
  },

  // world position of a drone's formation slot (player frame, heading-rotated)
  fleetSlotPos(d, s) {
    s = s || this.state;
    const off = d.role === "tank"
      ? FLEET.tankOffset
      : (FLEET.offsets[d.formationIdx] || FLEET.offsets[0]);
    const a = s.heading + Math.PI / 2;
    return { x: s.x + off[0] * Math.cos(a) - off[1] * Math.sin(a),
             y: s.y + off[0] * Math.sin(a) + off[1] * Math.cos(a) };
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
        if (d.role === "escort" || d.role === "tank" || d.role === "hangar") {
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
    if (typeof burst === "function") burst(d.x, d.y, "#ff8a3c", 14);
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
    for (let fi = s.playerFleet.length - 1; fi >= 0; fi--) {
      const d = s.playerFleet[fi];
      if (d.role === "hangar" || d.role === "claim") continue;   // bay / awaiting claim: no AI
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
        if (this._tickTradeLaneProgress) this._tickTradeLaneProgress(d, dt);
        if (d.progress >= 1) {
          if (this._finishTradeArrival) this._finishTradeArrival(d, fi);
          else {
            const survived = rnd() < (d.surviveP != null ? d.surviveP : 1);
            if (!survived) {
              burst(d.x, d.y, "#ff5060", 16); sfx("warn");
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

      // Tank soaks: hold the intercept line, fire sparingly (aggro is the job).
      // Escorts pick targets and DPS at reduced power. Radio control: only
      // hostiles inside the player's command bubble (missile-range leash).
      const radioR = this.radioControlRange();
      const inRadio = (x, y) => this.dist(s.x, s.y, x, y) <= radioR;
      if (d.state === "follow" || d.state === "attack" || d.role === "tank") {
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
            if (d.role !== "tank") d.state = "attack";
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
        if (d.targetAlienId != null && !tgt) { d.targetAlienId = null; if (d.role !== "tank") d.state = "follow"; }
        if (!tgt) {
          // Battle duel: P2 is always a legal command target.
          if (s.playMode === "battle" && s.battle && s.battle.p2 && !s.battle.p2.dead
              && s.battle.p2.hp && s.battle.p2.hp.hull > 0) {
            const p2 = s.battle.p2;
            if (inRadio(p2.x, p2.y) && this.dist(d.x, d.y, p2.x, p2.y) < FLEET.scanRange) {
              tgt = p2; d.targetAlienId = "battle_p2";
              if (d.role !== "tank") d.state = "attack";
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
          if (tgt) { d.targetAlienId = tgt.id; if (d.role !== "tank") d.state = "attack"; }
        }
        if (tgt && (d.state === "attack" || d.role === "tank")) {
          const ws = (d.loadout || []).filter(m => m.type === "weapon");
          // Tanks fire half as often — they're bait, not the kill.
          const rateMul = (d.role === "tank" ? 0.55 : 1) * (FLEET.fireRateScale || 1);
          // p2drone wrappers need live coords from the drone ref
          if (tgt.kind === "p2drone" && tgt._drone) { tgt.x = tgt._drone.x; tgt.y = tgt._drone.y; }
          if (ws.length && d.wcd <= 0 && this.dist(d.x, d.y, tgt.x, tgt.y) <= FLEET.fireRange) {
            const raw = ws.reduce((a, w) => a + w.dmg, 0);
            const dmg = Math.max(1, Math.round(raw * (FLEET.dmgScale || 0.38) * (d.role === "tank" ? 0.55 : 1)));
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
              } else if (tgt.hp && tgt.hp.hull <= 0) this.onAlienKilled(tgt);
            }
            d.wcd = (1 / ((ws[0].fireRate || 1) * rateMul));
            burst(tgt.x, tgt.y, d.role === "tank" ? FLEET.tankTrail : FLEET.trail, 2);
          }
        }
      }

      if (d.state === "repair" || d.state === "retreat") {
        for (const m of d.loadout) {
          if (m.type === "repair") d.hp = Math.min(d.maxHp, d.hp + m.amount * dt);
          else if (m.type === "utility") d.shield = Math.min(d.maxShield, d.shield + m.amount * dt);
        }
      }
      // Remote shield: tank/escort drones charge the player's shield in range.
      if ((d.role === "escort" || d.role === "tank") && (d.hp || 0) > 0) {
        for (const m of (d.loadout || [])) {
          if (m.type !== "remote") continue;
          const range = m.range || 420;
          if (this.dist(d.x, d.y, s.x, s.y) > range) continue;
          const rate = (m.amount || 6) * (d.role === "tank" ? 1.25 : 0.85);
          s.hp.shield = Math.min(s.hp.shieldMax, s.hp.shield + rate * dt);
          d._logiBeam = true;
        }
      } else d._logiBeam = false;

      if (this.dist(d.x, d.y, s.x, s.y) > FLEET.snapDist) {
        const slot = this.fleetSlotPos(d, s);
        d.x = slot.x; d.y = slot.y; d.vx = d.vy = 0;
        continue;
      }
      let goal;
      const radioRMove = this.radioControlRange();
      const leashed = this.dist(d.x, d.y, s.x, s.y) > radioRMove;
      if (leashed && d.state === "attack") { d.state = "follow"; d.targetAlienId = null; }
      if (d.role === "tank") {
        // Sit between the player and the nearest hostile so fire hits the tank first.
        let foe = d.targetAlienId != null ? s.aliens.find(a => a.id === d.targetAlienId && a.state !== "DEAD") : null;
        if (foe && this.dist(s.x, s.y, foe.x, foe.y) > radioRMove) foe = null;
        if (!foe) {
          const allow = this._fleetCommandIds();
          let bd = radioRMove;
          for (const a of s.aliens) {
            if (a.state === "DEAD") continue;
            if (!allow.has(a.id)) continue;
            const dd = this.dist(s.x, s.y, a.x, a.y);
            if (dd < bd) { bd = dd; foe = a; }
          }
        }
        if (foe) {
          const dx = foe.x - s.x, dy = foe.y - s.y, dist = Math.hypot(dx, dy) || 1;
          const hold = Math.min(140, dist * 0.35);
          goal = { x: s.x + (dx / dist) * hold, y: s.y + (dy / dist) * hold };
        } else goal = this.fleetSlotPos(d, s);
      } else if (d.state === "attack" && !leashed) {
        let tgt = null;
        if (d.targetAlienId === "battle_p2" && s.battle && s.battle.p2 && !s.battle.p2.dead)
          tgt = s.battle.p2;
        else if (d.targetAlienId != null)
          tgt = (this.findCombatTarget && this.findCombatTarget(d.targetAlienId))
            || s.aliens.find(a => a.id === d.targetAlienId);
        if (tgt && this.dist(s.x, s.y, tgt.x, tgt.y) > radioRMove) tgt = null;
        goal = tgt && this.dist(d.x, d.y, tgt.x, tgt.y) > FLEET.standoff
          ? { x: tgt.x, y: tgt.y } : { x: d.x, y: d.y };
      } else if (d.state === "retreat") {
        goal = { x: s.x - Math.cos(s.heading) * FLEET.retreatOffset,
                 y: s.y - Math.sin(s.heading) * FLEET.retreatOffset };
      } else goal = this.fleetSlotPos(d, s);
      if (goal) {
        const gDist = this.dist(s.x, s.y, goal.x, goal.y);
        if (gDist > radioRMove) {
          const gx = goal.x - s.x, gy = goal.y - s.y, gL = Math.hypot(gx, gy) || 1;
          const capR = radioRMove * 0.92;
          goal = { x: s.x + gx / gL * capR, y: s.y + gy / gL * capR };
        }
      }

      // Formation follow is a velocity controller: FEED-FORWARD the ship's own
      // velocity (the slot is rigidly attached to the ship, so it moves at the
      // ship's speed) plus a proportional pull toward the slot to close residual
      // gap. Without the feed-forward the old `targetV = gap` law needed a gap
      // equal to the ship's speed to keep pace — so escorts trailed ~700u behind
      // a fast tug, then snapped back ("sit there → respawn"). Attack/retreat
      // chase an independent point, so they skip the feed-forward.
      const follow = !(d.state === "attack" || d.state === "retreat" || d.role === "tank");
      const shipSpd = Math.hypot(s.vx, s.vy);
      const cap = Math.max(FLEET.maxSpeed, shipSpd * 1.25 + 200);   // headroom above ship speed to close
      const kP = 3.5;
      let dvx = (follow ? s.vx : 0) + (goal.x - d.x) * kP;
      let dvy = (follow ? s.vy : 0) + (goal.y - d.y) * kP;
      const dm = Math.hypot(dvx, dvy);
      if (dm > cap) { dvx = dvx / dm * cap; dvy = dvy / dm * cap; }
      const keep = Math.pow(FLEET.damping, dt * 60);
      d.vx = d.vx * keep + dvx * (1 - keep);
      d.vy = d.vy * keep + dvy * (1 - keep);
      const sp = Math.hypot(d.vx, d.vy);
      if (sp > cap) { d.vx = d.vx / sp * cap; d.vy = d.vy / sp * cap; }
      d.x += d.vx * dt; d.y += d.vy * dt;
    }
  },

  // ---- world drawing (flat plane via SF, like aliens/miners) ----
  drawFleetWorld(g) {
    if (HEADLESS) return;
    const s = this.state; if (!s.playerFleet.length) return;
    const z = s.cam.zoom, viewR = Math.max(CONFIG.W, CONFIG.H) * 0.6 / z + 250;
    for (const d of s.playerFleet) {
      if (d.role === "hangar") continue;   // bay drones have no world presence
      if (this.dist(d.x, d.y, s.cam.x, s.cam.y) > viewR) continue;
      const p = this.SF(d.x, d.y), sz = 9 * z;
      const col = d.role === "tank"
        ? FLEET.tankTrail
        : ((DRONES.tierCol && DRONES.tierCol[d.tier]) || FLEET.trail);
      // thin leash to the formation slot (escorts only — traders fly routes)
      if (d.role !== "trade") {
        const slot = this.fleetSlotPos(d, s), sl = this.SF(slot.x, slot.y);
        g.strokeStyle = hexA(col, 0.20); g.lineWidth = Math.max(0.8, 1 * z);
        g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(sl.x, sl.y); g.stroke();
      }
      // faint red line to the target while attacking
      if (d.state === "attack" && d.targetAlienId != null) {
        let t = null;
        if (d.targetAlienId === "battle_p2" && s.battle && s.battle.p2 && !s.battle.p2.dead) t = s.battle.p2;
        else t = (this.findCombatTarget && this.findCombatTarget(d.targetAlienId))
          || s.aliens.find(a => a.id === d.targetAlienId);
        if (t) { const tp = this.SF(t.x, t.y);
          g.strokeStyle = "rgba(255,80,96,0.30)"; g.lineWidth = Math.max(0.8, 1 * z);
          g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(tp.x, tp.y); g.stroke(); }
      }
      // teal drive trail opposite the motion vector
      const sp = Math.hypot(d.vx, d.vy);
      const ang = sp > 8 ? Math.atan2(d.vy, d.vx) : s.heading;
      const tl = (10 + sp * 0.12) * z;
      const bx = p.x - Math.cos(ang) * sz, by = p.y - Math.sin(ang) * sz;
      const grd = g.createLinearGradient(bx, by, bx - Math.cos(ang) * tl, by - Math.sin(ang) * tl);
      grd.addColorStop(0, hexA(col, 0.7)); grd.addColorStop(1, hexA(col, 0));
      g.strokeStyle = grd; g.lineWidth = Math.max(1.5, 3 * z); g.lineCap = "round";
      g.beginPath(); g.moveTo(bx, by); g.lineTo(bx - Math.cos(ang) * tl, by - Math.sin(ang) * tl); g.stroke();
      g.lineCap = "butt";
      // hull — clay tier sprite first (drone_t0/1/2, cooler as tiers advance;
      // width grows a touch per tier), procedural wedge as fallback (the trail
      // above already renders the drive, so the fallback skips engine bloom)
      if (!ART.draw(g, "drone_t" + (d.tier || 0), p.x, p.y, sz * (2.8 + (d.tier || 0) * 0.4), ang))
        this.drawDroneShape(g, p.x, p.y, ang, sz, col, { thrust: false });
      // shield ring + health bar + name tag (alien bar geometry, friendly colors)
      if (d.maxShield > 0 && d.shield > 0) {
        g.globalAlpha = 0.6 * Math.min(1, d.shield / d.maxShield);
        g.strokeStyle = "#4ad2ff"; g.beginPath(); g.arc(p.x, p.y, sz + 4 * z, 0, TAU); g.stroke();
        g.globalAlpha = 1;
      }
      const barW = 26 * z, barY = p.y - sz - 8 * z;
      g.fillStyle = "#1c2430"; g.fillRect(p.x - barW / 2, barY, barW, 3 * z);
      g.fillStyle = "#7bd88f"; g.fillRect(p.x - barW / 2, barY, barW * clamp(d.hp / d.maxHp, 0, 1), 3 * z);
      g.fillStyle = "#e8edf4"; g.font = `bold ${Math.max(6, Math.round(7 * z))}px monospace`; g.textAlign = "center";
      g.fillText(d.role === "trade" ? "TRADE" : "FLEET-" + (d.formationIdx + 1), p.x, barY - 3);
      g.textAlign = "left";
    }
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
      const dx = (d.x - s.x) * kMap, dy = (d.y - s.y) * kMap;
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
  // card with role badge + hp/shield, and per-role actions — escort ⇄ hangar,
  // dispatch on trade runs, dismiss. Module refits live on the LOADOUT screen.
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
  // are not draggable; escort/tank/hangar cards carry data-drag for DnD.
  _renderFleetCard(d, fi, parent) {
    const s = this.state, ui = this._flUI = this._flUI || { pick: null };
    const esc = this.escorts(s).length;
    const flying = d.role === "trade";
    const awaiting = d.role === "claim";
    const onWing = d.role === "escort" || d.role === "tank";
    const canDrag = onWing || d.role === "hangar";
    const card = this._drEl("flCard" + (flying ? " flTradeCard" : "") + (awaiting ? " flClaimCard" : ""), null, parent);
    card.dataset.fi = String(fi);
    if (canDrag) card.dataset.drag = "1";
    const top = this._drEl("flTop", null, card);
    this._drEl("drTag t" + d.tier, DRONES.tiers[d.tier].name, top);
    const roleBadge = {
      escort: ["ESCORT", "#00e5cc"], tank: ["TANK", "#ffb45e"],
      hangar: ["HANGAR", "#8a8f98"], trade: ["TRADE RUN", "#ffd27a"],
      claim: ["READY", "#57e6ff"],
    };
    const [rl, rc] = roleBadge[d.role] || [d.role, "#c7d2e0"];
    const roleEl = this._drEl("flRole", rl, top); roleEl.style.color = rc; roleEl.style.borderColor = rc;
    if (onWing && d.formationIdx != null)
      this._drEl("flSlotLbl",
        d.role === "tank" ? "POINT" : (FLEET.slotNames[d.formationIdx] || `SLOT ${d.formationIdx + 1}`),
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

    const actRow = this._drEl("flBars", null, card);
    if (onWing) {
      const hg = this._drEl("btn:ghBtn flToHangar", "→ HANGAR", actRow);
      hg.dataset.act = "hangar"; hg.dataset.fi = String(fi);
      if (d.role === "escort") {
        const tk = this._drEl("btn:ghBtn flToTank", "→ TANK", actRow);
        tk.dataset.act = "tank"; tk.dataset.fi = String(fi);
      } else {
        const es = this._drEl("btn:ghBtn flToEscort", "→ ESCORT", actRow);
        es.dataset.act = "escort"; es.dataset.fi = String(fi);
      }
    } else if (d.role === "hangar") {
      const es = this._drEl("btn:ghBtn flToEscort", "JOIN ESCORT", actRow);
      es.dataset.act = "escort"; es.dataset.fi = String(fi);
      es.disabled = esc >= this.escortCap();
      const tk = this._drEl("btn:ghBtn flToTank", "JOIN AS TANK", actRow);
      tk.dataset.act = "tank"; tk.dataset.fi = String(fi);
      tk.disabled = esc >= this.escortCap();
    }
    if (this.dockedOutpost && this.dockedOutpost() && this.dockedOutpost().owner === "player"
        && d.role !== "trade" && d.role !== "claim") {
      const rfb = this._drEl("btn:ghBtn flToEscort", "→ QUEUE", actRow);
      rfb.dataset.act = "reinforce"; rfb.dataset.fi = String(fi);
    }
    const tr = this._drEl("btn:ghBtn flTrade", ui.pick === fi ? "▾ CHOOSE DESTINATION" : "SEND ON TRADE RUN", actRow);
    tr.dataset.act = "trade"; tr.dataset.fi = String(fi);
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
    fl.summary.textContent = `Owned ${s.playerFleet.length}/${DRONES.ownedMax} · Escorting ${esc}/${cap} · On trade runs ${trade}`
      + (claimN ? ` · Ready to claim ${claimN}` : "")
      + ((s.relics && s.relics.length) ? ` · Relics ${s.relics.length}/12` : "");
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
    const onWing = d => d.role === "escort" || d.role === "tank";
    const wing = entries.filter(e => onWing(e.d))
      .sort((a, b) => (a.d.formationIdx ?? 99) - (b.d.formationIdx ?? 99));
    // Hangar bucket: idle hangar by tier desc, then claim, then in-flight trade.
    const roleRank = { hangar: 0, claim: 1, trade: 2 };
    const bay = entries.filter(e => !onWing(e.d))
      .sort((a, b) => {
        const ra = roleRank[a.d.role] ?? 9, rb = roleRank[b.d.role] ?? 9;
        if (ra !== rb) return ra - rb;
        return (b.d.tier || 0) - (a.d.tier || 0) || a.fi - b.fi;
      });

    if (!wing.length) this._drEl("ghNote", "Wing empty — drag a hangar drone here (or JOIN ESCORT).", wingList);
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
    const s = this.state, cv = this._convoyUI();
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
        : "Build drones in the HANGAR tab, or drag an escort back to the Hangar Bay above.", idle);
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
      "Hangar bay only — wing escorts stay with the ship.",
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
      if (d.role === "escort" || d.role === "tank") return { ok: true, role: d.role }; // already on wing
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
      else if (act === "tank") { ui.pick = null; this.setDroneRole(fi, "tank"); }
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
