/*=== HARNESS:OUTPOSTS =======================================================*/
// Faction outposts — the settled layer of the region map, and the territory
// game. ~1-in-5 regions gets an outpost via organic min-distance placement (no
// grid feel). Each is owned by its region's faction and garrisoned by 3–5
// guards that aggro when the player enters turret range. Dock to TURN IN tows
// for credits locally (raw
// price; full price at outposts you own). Kill the guards → dock captures the
// outpost and claims its region. Owned outposts accept up to 3 purchased guard
// drones (tap the outpost while docked). Hold more than reclaimFreeHolds and
// the factions send reconquest waves — real squads if you're there to fight,
// abstract drone-defense resolution if you're not.
// Procedural outpost — a compact hexagonal docking deck (distinct from the
// station's round rings) with support struts, a raised hub tower, rim lights,
// a stubby solar fin, and an amber beacon. Neutral grey; the ownership ring +
// orbiting drones (drawOutposts) carry the faction colour on top.
// Civ pads that always ship as real art — the last-resort deck for an owner
// with no pad of its own (battle "player"/"rival"; see drawOutposts).
const OUTPOST_CIV_PADS = ["outpost_vex", "outpost_krag", "outpost_nox"];
SPRITES.define("outpost", { w: 128, h: 128, brief: "hex outpost deck + hub tower",
  bake(g, w, h) {
    const cx = 64, cy = 74, rx = 44, ry = 19, hubY = cy - 22, P = ry / rx, rot = 0.12;
    g.lineJoin = "round"; g.lineCap = "round";
    // foreshortened hexagon deck path at scale k, y-offset dy
    const hexPath = (k, dy) => {
      g.beginPath();
      for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + rot;
        const px = cx + Math.cos(a) * rx * k, py = cy + dy + Math.sin(a) * ry * k;
        i ? g.lineTo(px, py) : g.moveTo(px, py); }
      g.closePath();
    };
    // deck underside (extruded thickness) + top plate
    hexPath(1, 7); g.fillStyle = "#1b2331"; g.fill();
    hexPath(1, 0); g.fillStyle = "#37455e"; g.fill(); g.strokeStyle = "#6d82a8"; g.lineWidth = 2.5; g.stroke();
    hexPath(0.66, -1); g.fillStyle = "#2b3850"; g.fill(); g.strokeStyle = "#455574"; g.lineWidth = 1.5; g.stroke();
    // rim lights at the hex vertices (amber/cyan)
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + rot;
      g.fillStyle = i % 2 === 0 ? "#ffd27a" : "#7fd0ff";
      g.beginPath(); g.arc(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry, 2, 0, TAU); g.fill(); }
    // stubby solar fin off one side
    g.strokeStyle = "#48597c"; g.lineWidth = 3; g.beginPath(); g.moveTo(cx, hubY + 6); g.lineTo(cx + rx + 8, hubY + 2); g.stroke();
    g.fillStyle = "#16294a"; g.fillRect(cx + rx + 6, hubY - 8, 16, 20);
    g.strokeStyle = "#3f6db0"; g.lineWidth = 1; g.strokeRect(cx + rx + 6, hubY - 8, 16, 20);
    g.beginPath(); g.moveTo(cx + rx + 14, hubY - 8); g.lineTo(cx + rx + 14, hubY + 12); g.stroke();
    // support struts: hub apex → alternating deck vertices
    for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + rot + 0.2;
      g.strokeStyle = "#3d4c6c"; g.lineWidth = 4; g.beginPath(); g.moveTo(cx, hubY); g.lineTo(cx + Math.cos(a) * rx * 0.94, cy + Math.sin(a) * ry * 0.94); g.stroke();
      g.strokeStyle = "#6d82a8"; g.lineWidth = 1.6; g.beginPath(); g.moveTo(cx, hubY); g.lineTo(cx + Math.cos(a) * rx * 0.94, cy + Math.sin(a) * ry * 0.94); g.stroke(); }
    // raised hub tower: base + drum + glowing core
    g.fillStyle = "#33405e"; g.beginPath(); g.ellipse(cx, hubY + 5, 16, 7, 0, 0, TAU); g.fill();
    g.strokeStyle = "#5570a0"; g.lineWidth = 1.3; g.stroke();
    g.fillStyle = "#3c4a6a"; g.beginPath(); g.ellipse(cx, hubY, 11, 5.2, 0, 0, TAU); g.fill();
    const glow = g.createRadialGradient(cx, hubY - 2, 1, cx, hubY - 2, 13);
    glow.addColorStop(0, "rgba(127,208,255,0.9)"); glow.addColorStop(1, "rgba(127,208,255,0)");
    g.fillStyle = glow; g.beginPath(); g.arc(cx, hubY - 2, 13, 0, TAU); g.fill();
    g.fillStyle = "#213050"; g.beginPath(); g.arc(cx, hubY - 2, 5, 0, TAU); g.fill();
    g.strokeStyle = "#7fd0ff"; g.lineWidth = 1.5; g.stroke();
    g.fillStyle = "#bfe9ff"; g.beginPath(); g.arc(cx, hubY - 2, 2.2, 0, TAU); g.fill();
    // antenna + amber beacon
    g.strokeStyle = "#8fa6cc"; g.lineWidth = 1.4; g.beginPath(); g.moveTo(cx, hubY - 7); g.lineTo(cx, hubY - 22); g.stroke();
    g.fillStyle = "#ffd24a"; g.beginPath(); g.arc(cx, hubY - 23, 2.2, 0, TAU); g.fill();
  },
});

const onDuty = d => d.state === "stationed";
Object.assign(GAME, {
  outpostById(id) {
    const s = this.state;
    // Invalidate cache when outpost list mutates length
    if (!s._outpostById || s._outpostByIdN !== (s.outposts || []).length) {
      s._outpostById = new Map();
      for (const o of s.outposts || []) s._outpostById.set(o.id, o);
      s._outpostByIdN = (s.outposts || []).length;
    }
    return s._outpostById.get(id);
  },
  outpostFactionCol(o) {
    return FACTION_COL[o.owner] || "#9aa7b8";
  },

  // Its look: the pad of its owner's civ, the player's by s.playerFaction (game/title.js). Owners without a civ (pirates,
  // battle rivals, nobody) and players of a pre-faction save keep the pad that was built there.
  outpostSkin(o) {
    const own = o.owner === "player" ? this.state.playerFaction : o.owner, fits = f => OUTPOST_CIV_PADS.includes("outpost_" + f);
    return "outpost_" + (fits(own) ? own : fits(o.faction) ? o.faction : "krag");
  },

  // organic placement: shuffled regions, min-distance rejection — settlements
  // cluster loosely and drift off cell centers, never reading as a grid.
  seedOutposts() {
    const s = this.state, C = CONFIG, half = C.sectorSize / 2;
    s.outposts = [];
    const order = s.regions.slice();
    for (let i = order.length - 1; i > 0; i--) { const j = (rnd() * (i + 1)) | 0; const t = order[i]; order[i] = order[j]; order[j] = t; }
    let nid = 1;
    for (const region of order) {
      if (region.event && region.event.type === "station") continue;   // main hubs keep their region
      if (region.exotic) continue;   // exotic ore veins keep their sector settlement-free
      if (region.dist < 6000) continue;                                // not in the star's glare
      const a = rnd() * TAU, jd = half * (0.25 + rnd() * 0.7);         // drift toward cell edges/borders
      const x = region.cx + Math.cos(a) * jd, y = region.cy + Math.sin(a) * jd;
      if (!s.outposts.every(o => this.dist(x, y, o.x, o.y) >= C.outpostMinDist)) continue;
      if (!this._stationClear(x, y, 2500)) continue;
      // turret bite scales with the wedge's sec rating: 6dmg/600u in danger 1
      // up to ~17dmg/1000u in danger 9 (guards scale on stream-in the same way)
      const dl = getDangerLevel(x, y);
      const nav = nearestStationHit(x, y);
      const navy = (nav.station && nav.station.faction) || spawnFactionAt(x, y);
      const claimed = nav.station && nav.dist <= factionClaimRadius();
      const owner = claimed ? navy : "pirate";
      const o = { id: "op" + (nid++), kind: "outpost", x, y, regionId: region.id,
        faction: navy, owner, den: !claimed, dangerLevel: dl,   // den: the pirates', who take it back from the player
        discovered: false, provoked: false, capturable: false, streamed: false,
        shieldMax: 300, shield: 300,
        armorMax: 200, armor: 200,
        hullMax: 150, hull: 150,
        shieldRegen: 5,
        turretCooldown: 0, turretFireRate: 1800,
        turretDmg: Math.round(9 * dangerEnemyMult(dl).dmg * 10) / 10,
        turretRange: 720 + (dl - 1) * 60,
        guardRecs: Array.from({ length: 3 + (dl >= 4 ? 1 : 0) + (dl >= 7 ? 1 : 0) },
          () => ({ frac: 1, alive: true, at: 0 })),   // share of armour and hull, and life, at that time of clock(); a main outpost gets more (seedSectors)
        _ships: [], droneGuards: [], underAttack: null,
        modules: [], stationedDrones: [] };
      // fortify recompute rebuilds from this pristine block (modules stack on top)
      o._def0 = { shieldMax: o.shieldMax, armorMax: o.armorMax, hullMax: o.hullMax,
                  shieldRegen: o.shieldRegen, turretDmg: o.turretDmg, turretRange: o.turretRange };
      s.outposts.push(o);
      region.outpostId = o.id;
      region.event = region.event || { type: "outpost", id: o.id };
    }
    this.seedSectors();               // which of them belong together (game/sectors.js)
    this.computeOutpostNeighbors();   // local-neighbor graph for trade routes (game/trade_routes.js)
  },

  // ---- guard streaming (same philosophy as fields: abstract records when far,
  // real ForgeFaction ships in s.aliens when the ship is close) ----
  _streamGuardsIn(o) {
    if (o.streamed) return;
    o.streamed = true; o._ships = [];
    if (o.owner === "player") return;                     // player outposts use drone guards
    this.settleGuards(o.guardRecs, CONFIG.home.outpost.dead);
    o.capturable = !this.guardsAt(o).length; if (o.capturable) return;
    const s = this.state;
    for (const ship of this._guardShips(o)) { s.aliens.push(ship); o._ships.push(ship); }
  },
  // Records of the guards that are alive and at their post, not out to help another place (game/sectors.js).
  guardsAt(o) { const out = this.state.help; return o.guardRecs.filter(r => r.alive && !out.some(h => h.rec === r)); },
  // Those guards as ships. The first squad stands round the platform, each further one of a main outpost on another side of it, with its own sight.
  _guardShips(o) {
    const here = new Set(this.guardsAt(o)), dl = this.guardDanger(o), size = Math.min(o.guardRecs.length, CONFIG.spawn.ships[dl - 1]), out = [];
    for (let k = 0; k * size < o.guardRecs.length; k++) {
      const recs = o.guardRecs.slice(k * size, (k + 1) * size); if (!recs.some(r => here.has(r))) continue;
      const side = k * TAU / 3 + 0.7, post = { x: o.x + (k && Math.cos(side) * 600), y: o.y + (k && Math.sin(side) * 600) };
      const grp = ForgeFaction.generateGroup(o.faction, post, { rng: rnd, followerCount: recs.length - 1, leaderTier: dl >= 6 ? "elite" : "unique", danger: dl });
      [grp.leader, ...grp.followers].forEach((ship, i) => {
        if (!here.has(recs[i])) return;
        const a = i / recs.length * TAU + 0.7;
        out.push(this._postGuard(o, ship, k * size + i, post.x + Math.cos(a) * 170, post.y + Math.sin(a) * 170)); ship._squad = k;
      });
    }
    return out;
  },
  _postGuard(o, ship, i, x, y) {
    const rec = o.guardRecs[i]; applyDangerToShip(ship, this.guardDanger(o));   // scale full pools first, then the saved frac
    for (const l of ["shield", "armor", "hull"]) ship.hp[l] *= rec.frac;
    return Object.assign(ship, { x, y, _outpostId: o.id, _guardIdx: i, home: { kind: "outpost", x, y }, retreatHull: 0.16 });
  },
  _streamGuardsOut(o) {
    if (!o.streamed) return;
    const s = this.state;
    this._noteGuards(o);
    s.aliens = s.aliens.filter(a => a._outpostId !== o.id);
    o._ships = []; o.streamed = false;
  },

  // Seconds of play since the game was started, over all sessions.
  clock() { return (this.state.clock0 || 0) + this.state.t; },
  // What became of guards while nobody watched: the dead are replaced after a time, the hurt mend.
  settleGuards(recs, dead) {
    const now = this.clock();
    for (const r of recs) {
      if (!r.alive && now - r.at > dead) { r.alive = true; r.frac = 1; }
      else if (r.alive) r.frac = Math.min(1, r.frac + (now - r.at) / CONFIG.homeMend);
      else continue;
      r.at = now;
    }
  },
  _noteGuards(o) {   // records of the ships that are out; a death counts from the moment it is first seen
    if (o.owner === "player") return;
    const now = this.clock();
    for (const ship of o._ships) {
      const rec = o.guardRecs[ship._guardIdx], alive = ship.hp.hull > 0 && ship.state !== "DEAD";
      if (!alive && !rec.alive) continue;
      rec.alive = alive; rec.frac = Math.max(0, (ship.hp.armor + ship.hp.hull) / (ship.hp.armorMax + ship.hp.hullMax)); rec.at = now;
    }
  },

  // dock turn-in: tows are stowed into cargo (raw ore + salvage), same as a
  // station — the player then chooses to sell raw or refine into bars, rather
  // than the outpost auto-selling rocks the instant they arrive.
  _outpostTurnIn(o) {
    const got = this.depositTows();
    if (got.ore) toast(`stored +${got.ore} ore`, "#7bd88f");
    if (got.mods) toast(`+${got.mods} salvage`, "#ffd27a");
    if (got.ore || got.mods) sfx("sell");
  },

  captureOutpost(o) {
    const s = this.state, region = this.regionGet(o.regionId);
    o.owner = "player"; o.capturable = false; o.provoked = false; if (o.sector) o.sector.busy = this.clock();
    o.droneGuards = []; o.underAttack = null;
    if (!o.modules) o.modules = [];
    if (!o.stationedDrones) o.stationedDrones = [];
    this._streamGuardsOut(o);
    o.guardRecs.forEach(r => { r.alive = false; r.frac = 0; });
    // the platform is repaired under new management (fresh 300/200/150 pools)
    this.recomputeOutpostDefense(o);
    o.shield = o.shieldMax; o.armor = o.armorMax; o.hull = o.hullMax;
    if (region) region.owner = "player";
    // capture spoils: the garrison's strongbox + 2 salvage items, both scaled
    // by the wedge's sec rating (danger tier table + credit multiplier)
    const dl = o.dangerLevel || getDangerLevel(o.x, o.y);
    const spoils = Math.round(120 * dangerLootMult(dl).credits);
    s.credits += spoils;
    GAME.addXpFromCredits(spoils); GAME.addXp(SKILLS.captureFlat);   // XP: taking an outpost (spoils + flat milestone)
    for (let k = 0; k < 2; k++) {
      const roll = ForgeItemSystem.rollTier("junk_crate", { rng: rnd });
      if (!roll.baseType) continue;
      s.loot.push({ x: o.x + (rnd() - 0.5) * 160, y: o.y + (rnd() - 0.5) * 160,
        vx: (rnd() - 0.5) * 20, vy: (rnd() - 0.5) * 20,
        item: ForgeItemSystem.generateItem(roll.baseType, rollDangerTier(dl, rnd), { ilvl: dl, rng: rnd }), t: 0 });
    }
    toast("★ OUTPOST " + this.regionLabel(region) + " CAPTURED  +" + spoils + "cr", "#22cccc"); AUDIO.play("capture");
    toast("tap outpost to station a guard drone", "#9aa7b8");
    s.capturedOutpostCount = (s.capturedOutpostCount || 0) + 1;   // lifetime unlock stat
    // Faction politics news wire is campaign-only — battle regions have
    // player/rival controllers the POLITICS msg tables don't know.
    if (s.playMode !== "battle" && this.rebuildPoliticalGeometry) this.rebuildPoliticalGeometry();
    if (s.playMode !== "battle" && this.onOutpostCaptured) this.onOutpostCaptured(o);
    if (s.playMode !== "battle" && this.tickFactionCampaign) this.tickFactionCampaign(0);
    if (typeof this.onBattleOutpostCaptured === "function") this.onBattleOutpostCaptured(o);
    // Battle sessions never write campaign saves
    if (s.playMode !== "battle") this.saveGame();
  },
  // Battering the platform's hull to 0 doesn't destroy it — it flips it. Same
  // spoils/news-wire path as a guards-down capture, plus an explicit headline.
  _captureOutpostByForce(o) {
    const s = this.state;
    if (o.owner === "player") return;
    if (this.isStrong(o) && this.guardsAt(o).length) { o.hull = 1; return; }
    this.captureOutpost(o);
    this.pushEvent(s, this._polOutpostName(o) + " captured by player!", "#22cccc");
    if (ForgeCombat.getLock().targetId === o.id) ForgeCombat.clearLock();
  },

  // ---- FORTIFY: modules + stationed companion drones on player outposts ----
  // Defense stats rebuild from the seeded _def0 block each time the module rack
  // changes: shield/armor/hull caps and regen read the same item attributes the
  // ship rack uses (_sumAttr over base_stats + specials); fitted weapons stack
  // their average per-layer damage onto the turret.
  recomputeOutpostDefense(o) {
    const base = o._def0 || { shieldMax: 300, armorMax: 200, hullMax: 150,
                              shieldRegen: 5, turretDmg: o.turretDmg || 6, turretRange: o.turretRange || 600 };
    const mods = (o.modules || []).filter(Boolean);
    const pct = k => this._sumAttr(mods, k) / 100;
    const flat = k => this._sumAttr(mods, k);
    o.shieldMax = Math.round(base.shieldMax * (1 + pct("shield_cap_pct")));
    o.armorMax = Math.round(base.armorMax * (1 + pct("armor_hp_pct")) + flat("armor_hp"));
    o.hullMax = Math.round(base.hullMax * (1 + pct("hull_hp_pct")) + flat("hull_hp"));
    o.shieldRegen = Math.round((base.shieldRegen * (1 + pct("shield_regen_pct")) + flat("shield_regen")) * 10) / 10;
    let tdmg = base.turretDmg * (1 + pct("damage_pct"));
    for (const m of mods) if (m.weapon)
      tdmg += 10 * (m.weapon.dmgShield + m.weapon.dmgArmor + (m.weapon.dmgHull || 0)) / 3;
    o.turretDmg = Math.round(tdmg * 10) / 10;
    o.turretRange = base.turretRange;
    o.shield = Math.min(o.shield, o.shieldMax);
    o.armor = Math.min(o.armor, o.armorMax);
    o.hull = Math.min(o.hull, o.hullMax);
    return o;
  },
  fortifyEquipModule(o, invIdx) {
    const s = this.state, item = s.inventory[invIdx];
    if (!o || o.owner !== "player" || !item) return false;
    if (!o.modules) o.modules = [];
    if (o.modules.length >= CONFIG.outpostModuleSlots) { toast(`all ${CONFIG.outpostModuleSlots} hardpoints fitted`); sfx("warn"); return false; }
    s.inventory.splice(invIdx, 1);
    o.modules.push(item);
    this.recomputeOutpostDefense(o);
    toast("outpost fitted: " + item.name, "#22cccc"); sfx("grab");
    return true;
  },
  fortifyUnequipModule(o, slotIdx) {
    const s = this.state;
    if (!o || !o.modules || !o.modules[slotIdx]) return false;
    s.inventory.push(o.modules[slotIdx]);
    o.modules.splice(slotIdx, 1);
    this.recomputeOutpostDefense(o);
    sfx("drop"); toast("module returned to cargo");
    return true;
  },
  // Move a companion drone from the player fleet into an outpost berth. The
  // drone struct transfers wholesale (same trick as Phase 5 lifted Phase 3's).
  assignDroneToOutpost(o, fleetIdx) {
    const s = this.state, d = s.playerFleet[fleetIdx];
    if (!o || o.owner !== "player") return { ok: false, reason: "not yours" };
    if (!d) return { ok: false, reason: "no such drone" };
    if (d.role === "trade") { toast("drone is mid trade run"); sfx("warn"); return { ok: false, reason: "on a trade run" }; }
    if (d.role === "claim") { toast("claim the trade payout first"); sfx("warn"); return { ok: false, reason: "awaiting claim" }; }
    if (!o.stationedDrones) o.stationedDrones = [];
    if (o.stationedDrones.length >= CONFIG.outpostStationedMax) { toast(`outpost berths full (${CONFIG.outpostStationedMax})`); sfx("warn"); return { ok: false, reason: "berths full" }; }
    s.playerFleet.splice(fleetIdx, 1);
    d.role = "stationed"; d.state = "stationed"; d.outpostId = o.id;
    d.formationIdx = null; d.targetAlienId = null; d.wcd = 0;
    const pad = DronePilot.pad(o, o.stationedDrones.length);
    DronePilot.place(d, pad.x, pad.y, pad.face);
    o.stationedDrones.push(d);
    this.reindexFormation(s);
    toast(`drone stationed (${o.stationedDrones.length}/${CONFIG.outpostStationedMax})`, "#22cccc"); sfx("buy");
    if (this.tickFactionCampaign) this.tickFactionCampaign(0);
    return { ok: true };
  },
  recallDroneFromOutpost(o, idx) {
    const s = this.state, d = o && o.stationedDrones && o.stationedDrones[idx];
    if (!d) return { ok: false, reason: "no drone in that berth" };
    if (s.playerFleet.length >= DRONES.ownedMax) { toast(`fleet full (${DRONES.ownedMax})`); sfx("warn"); return { ok: false, reason: "fleet full" }; }
    o.stationedDrones.splice(idx, 1);
    d.role = "hangar"; d.state = "follow"; delete d.outpostId;
    d.targetAlienId = null; d.x = s.x; d.y = s.y; d.vx = 0; d.vy = 0;
    s.playerFleet.push(d);
    this.reindexFormation(s);
    toast("drone recalled to your fleet"); sfx("drop");
    return { ok: true };
  },
  // Recall a berthed drone when the hangar is already full: a chosen fleet drone
  // takes its place in the berth (net counts preserved). Both keep their loadouts.
  recallDroneWithSwap(o, berthIdx, fleetIdx) {
    const s = this.state;
    const berthed = o && o.stationedDrones && o.stationedDrones[berthIdx];
    const swap = s.playerFleet[fleetIdx];
    if (!berthed) return { ok: false, reason: "no drone in that berth" };
    if (!swap) return { ok: false, reason: "no such drone" };
    if (swap.role === "trade") { toast("drone is mid trade run"); sfx("warn"); return { ok: false, reason: "on a trade run" }; }
    if (swap.role === "claim") { toast("claim the trade payout first"); sfx("warn"); return { ok: false, reason: "awaiting claim" }; }
    // splice both out first so indices don't invalidate, then place the swaps
    s.playerFleet.splice(fleetIdx, 1);
    o.stationedDrones.splice(berthIdx, 1);
    swap.role = "stationed"; swap.state = "stationed"; swap.outpostId = o.id;
    swap.formationIdx = null; swap.targetAlienId = null; swap.wcd = 0;
    const pad = DronePilot.pad(o, berthIdx);
    DronePilot.place(swap, pad.x, pad.y, pad.face);
    o.stationedDrones.splice(berthIdx, 0, swap);
    berthed.role = "hangar"; berthed.state = "follow"; delete berthed.outpostId;
    berthed.targetAlienId = null; berthed.x = s.x; berthed.y = s.y; berthed.vx = 0; berthed.vy = 0;
    s.playerFleet.push(berthed);
    this.reindexFormation(s);
    toast("drones swapped — berth held, companion recalled", "#22cccc"); sfx("drop");
    return { ok: true };
  },
  // Stationed-drone defense AI.
  // Campaign + battle control: enemies (or P2) inside outpostDefendR launch the
  // wing; cleared perimeter returns them home. Battle S&D sorties are owned by
  // battle_control.js (global 30s timer from full outposts) — berthed drones
  // stay as fortification backlog, not free-roaming hunters.
  updateOutpostDefense(o, dt) {
    const s = this.state, drones = o.stationedDrones || [], hired = o.droneGuards || [];
    if (!drones.length && !hired.length) return;
    const R = CONFIG.outpostDefendR;
    const control = s.playMode === "battle" && typeof this.isBattleControl === "function" && this.isBattleControl();
    const p2 = s.battle && s.battle.p2;

    // Threat: aliens near, or P2 inside the perimeter on control maps
    let threat = null;
    if (control && p2 && !p2.dead && p2.hp && p2.hp.hull > 0
        && this.dist(o.x, o.y, p2.x, p2.y) < R) threat = p2;
    if (!threat) {
      for (const al of s.aliens) {
        if (al.state === "DEAD" || al.hp.hull <= 0) continue;
        if (this.dist(o.x, o.y, al.x, al.y) < R) { threat = al; break; }
      }
    }
    // Bought guards fight only on paper (_tickReclaim); in a live raid they screen the platform.
    const onPad = d => d.state !== "defend" && d.state !== "return" && d.tradeDwellT > 0 && !o.underAttack && this.tradeNeighborsOwned(o).length > 0;
    const crew = drones.filter(d => d.state !== "trade" && !(threat ? true : onPad(d))).concat(threat ? [] : hired);
    hired.forEach((g, i) => threat ? DronePilot.screenLine(this, o, g, i, hired.length, threat, dt) : DronePilot.guard(this, o, g, crew, dt));

    for (let di = 0; di < drones.length; di++) {
      const d = drones[di];
      if (d.state === "trade") continue;
      d.wcd = Math.max(0, (d.wcd || 0) - dt);
      if (threat && d.state !== "defend") {
        d.state = "defend";
        d.targetAlienId = null;
      } else if (!threat && d.state === "defend") {
        d.state = "return"; d.targetAlienId = null;
      }

      if (d.state === "defend") {
        let tgt = null;
        if (d.targetAlienId === "battle_p2" && p2 && !p2.dead && p2.hp && p2.hp.hull > 0)
          tgt = p2;
        else if (d.targetAlienId != null)
          tgt = s.aliens.find(a => a.id === d.targetAlienId && a.state !== "DEAD" && a.hp.hull > 0);

        if (tgt && this.dist(o.x, o.y, tgt.x, tgt.y) > R * 1.5) tgt = null;

        if (!tgt) {
          if (control && p2 && !p2.dead && p2.hp && p2.hp.hull > 0
              && this.dist(o.x, o.y, p2.x, p2.y) < R) {
            tgt = p2; d.targetAlienId = "battle_p2";
          } else {
            let bd = R;
            for (const al of s.aliens) {
              if (al.state === "DEAD" || al.hp.hull <= 0) continue;
              const ad = this.dist(o.x, o.y, al.x, al.y);
              if (ad < bd) { bd = ad; tgt = al; }
            }
            d.targetAlienId = tgt ? tgt.id : null;
          }
        }

        if (tgt) {
          const ws = (d.loadout || []).filter(m => m.type === "weapon");
          if (ws.length && d.wcd <= 0 && this.dist(d.x, d.y, tgt.x, tgt.y) <= FLEET.fireRange) {
            const dmg = ws.reduce((a, w) => a + w.dmg, 0);
            ForgeCombat.applyDamage(tgt, dmg, dmg, dmg);
            d.wcd = 1 / (ws[0].fireRate || 1);
            DronePilot.shot(d, ws[0]);
            burst(tgt.x, tgt.y, "#22cccc", 3);
            if (tgt.kind === "battlePilot") {
              if (tgt.hp && tgt.hp.hull <= 0) {
                tgt.dead = true; tgt.state = "DEAD";
                if (this.isBattleMatch && this.isBattleMatch()) this.endBattleMatch("p2_down");
              }
            } else if (tgt.hp.hull <= 0) this.onAlienKilled(tgt);
          }
          DronePilot.defend(this, o, d, tgt, dt);
        } else DronePilot.screenLine(this, o, d, di, drones.length, threat, dt);
      } else if (d.state === "return") {
        if (DronePilot.guard(this, o, d, crew, dt) < 40) { d.state = "stationed"; d.targetAlienId = null; }
      } else {
        d.state = "stationed";
        if (onPad(d)) DronePilot.park(this, o, d, di, dt);
        else DronePilot.guard(this, o, d, crew, dt);
      }
    }
    // on duty at the platform they mend themselves; for a while after the last enemy only as in a fight
    if (threat || o.underAttack) o._foeAt = s.t;
    DroneMend.mendSelf(drones, onDuty, s.playMode === "battle" ? CONFIG.mend.battleCap : CONFIG.mend.cap[getDangerLevel(o.x, o.y) - 1], s.t - o._foeAt < CONFIG.mend.quiet, dt);
  },
  buyOutpostDrone(o) {
    const s = this.state, n = o.droneGuards.length;
    if (o.owner !== "player") return false;
    if (n >= CONFIG.outpostDroneMax) { toast("outpost garrison full"); return false; }
    const cost = CONFIG.outpostDroneCosts[n];
    if (s.credits < cost) { toast(`need ${cost}cr for a guard drone`, "#ff6b6b"); return false; }
    s.credits -= cost;
    const tier = Math.min(n, DRONES.tiers.length - 1), hp = CONFIG.outpostDroneHp;
    o.droneGuards.push({ id: this._nextDroneId++, tier, cls: "attack", role: "guard", hp, maxHp: hp, shield: 0, maxShield: 0,
      loadout: DRONES.tiers[tier].loadout.map(m => ({ ...m })) });
    toast(`guard drone stationed (${o.droneGuards.length}/${CONFIG.outpostDroneMax})`, "#57d1c9"); sfx("buy");
    return true;
  },
  pickOutpostAt(sx, sy) {   // screen tap → docked-at outpost (for drone purchase)
    const s = this.state, z = s.cam.zoom;
    for (const o of s.outposts) {
      if (this.dist(s.x, s.y, o.x, o.y) > CONFIG.outpostDockR) continue;
      const p = this.S(o.x, o.y);
      if (Math.hypot(p.x - sx, p.y - sy) < Math.max(CONFIG.tapPickR, 34 * z)) return o;
    }
    return null;
  },

  // ---- faction reconquest: hold few, fly free; hold many, defend them ----
  _ownedOutposts() { return this.state.outposts.filter(o => o.owner === "player"); },
  _scheduleReclaim(dt) {
    const s = this.state, C = CONFIG, owned = this._ownedOutposts().filter(o => !this.sectorSpared(o));
    // Battle arenas: no faction reconquest waves — P2 is the threat
    if (s.playMode === "battle") { s._reclaimT = null; return; }
    if (owned.length <= C.reclaimFreeHolds) { s._reclaimT = null; return; }
    if (s._reclaimT == null) {
      const heat = Math.min(1, (owned.length - C.reclaimFreeHolds) / (C.reclaimHeavyHolds - C.reclaimFreeHolds));
      s._reclaimT = C.reclaimWaveMax - (C.reclaimWaveMax - C.reclaimWaveMin) * heat;
    }
    s._reclaimT -= dt;
    if (s._reclaimT > 0) return;
    s._reclaimT = null;
    const target = owned[(rnd() * owned.length) | 0];
    const excess = owned.length - C.reclaimFreeHolds;
    const strength = Math.min(6, 1 + excess + (owned.length >= C.reclaimHeavyHolds ? 2 : 0));
    this._sendRaid(target, strength, C.reclaimResolveT);
  },
  _sendRaid(o, strength, t) {   // there in t seconds
    o.underAttack = { strength, t, aliens: null };
    toast("⚠ " + this._raiders(o) + " strike force en route to " + this.regionLabel(this.regionGet(o.regionId)) + (t >= 60 ? ", there in " + Math.round(t / 60) + " min" : ""), "#ff6b6b", 4, { crit: t >= 60 });
    sfx("warn");
  },
  _raiders(o) { return o.den ? "PIRATE" : (o.faction || "").toUpperCase(); },
  _tickReclaim(o, dt) {
    const s = this.state, atk = o.underAttack;
    if (atk.aliens) {   // live battle — repelled when the whole squad is down
      const left = atk.aliens.filter(a => a.state !== "DEAD" && a.hp.hull > 0);
      if (!left.length) {
        o.underAttack = null;
        toast("★ raid on " + this.regionLabel(this.regionGet(o.regionId)) + " repelled", "#57d1c9"); sfx("sell");
        return;
      }
      if (this.dist(s.x, s.y, o.x, o.y) < CONFIG.outpostGuardStreamR + 1500) return;
      s.aliens = s.aliens.filter(a => !left.includes(a)); atk.aliens = null; atk.strength = Math.min(atk.strength, left.length);   // the player left: those that live settle it with the drones
    }
    atk.t -= dt;
    if (atk.t > 0) return;
    if (this.dist(s.x, s.y, o.x, o.y) < CONFIG.outpostGuardStreamR) {
      // player is on-site: the raid is a real fight
      const dl = o.dangerLevel || getDangerLevel(o.x, o.y);
      const grp = ForgeFaction.generateGroup(o.faction, { x: o.x + 900, y: o.y + 900 },
        { rng: rnd, followerCount: Math.min(4, 1 + atk.strength), danger: dl });
      const squad = [grp.leader, ...grp.followers];
      for (const a of squad) {
        applyDangerToShip(a, dl);
        a._raidOutpostId = o.id; s.aliens.push(a);
      }
      ForgeFaction.activateGroup(grp.leader, s.aliens);
      atk.aliens = squad;
      toast("⚠ raiders on site — defend the outpost!", "#ff6b6b"); sfx("warn");
      return;
    }
    // player absent: drones absorb the wave abstractly (guards first, then any
    // FORTIFY-stationed companions — those die for real if they run dry)
    let dmg = atk.strength * CONFIG.reclaimDmgPerStrength;
    while (dmg > 0 && o.droneGuards.length) {
      const d0 = o.droneGuards[0], soak = Math.min(d0.hp, dmg);
      d0.hp -= soak; dmg -= soak;
      if (d0.hp <= 0) o.droneGuards.shift();
    }
    while (dmg > 0 && o.stationedDrones && o.stationedDrones.length) {
      const d0 = o.stationedDrones[0], soak = Math.min(d0.hp, dmg);
      d0.hp -= soak; dmg -= soak;
      if (d0.hp <= 0) { o.stationedDrones.shift(); toast("✖ stationed drone destroyed", "#ff6b6b"); }
    }
    o.underAttack = null;
    const region = this.regionGet(o.regionId);
    if (dmg > 0) {   // defenses fell — the faction takes it back
      o.owner = o.den ? "pirate" : o.faction; o.droneGuards = [];
      o.guardRecs.forEach(r => { r.alive = true; r.frac = 1; r.at = this.clock(); });
      // surviving stationed companions escape home; fitted modules are seized
      if (o.stationedDrones && o.stationedDrones.length) {
        for (const d of o.stationedDrones) {
          d.role = "hangar"; d.state = "follow"; delete d.outpostId;
          delete d.route;   // a mid-route/recalling freighter drops its trade leg
          d.targetAlienId = null; s.playerFleet.push(d);
        }
        toast("stationed drones escaped to your fleet", "#22cccc");
        o.stationedDrones = [];
        this.reindexFormation(s);
      }
      o.modules = [];
      this.recomputeOutpostDefense(o);
      o.shield = o.shieldMax; o.armor = o.armorMax; o.hull = o.hullMax;   // new garrison repairs it
      if (region) region.owner = region.faction;
      if (o.streamed) { this._streamGuardsOut(o); }   // re-garrison on next approach
      toast("✖ OUTPOST " + this.regionLabel(region) + " LOST to " + this._raiders(o), "#ff6b6b"); sfx("boom");
      if (this.onOutpostLost) this.onOutpostLost(o);   // faction politics news wire
    } else {
      toast("★ drones held " + this.regionLabel(region) + " (" + o.droneGuards.length + " left)", "#57d1c9");
    }
  },

  updateOutposts(dt) {
    const s = this.state;
    if (!s.outposts || s.dead) return;
    this.updateSectors(dt);
    const C = CONFIG, streamR = C.outpostGuardStreamR;
    this._scheduleReclaim(dt);
    s.atOutpost = null;   // refreshed below: owned outpost in dock range → DOCK button
    for (const o of s.outposts) {
      const dx = o.x - s.x, dy = o.y - s.y, d = Math.sqrt(dx * dx + dy * dy);   // Math.hypot makes garbage
      // safety net: any damage path that zeroes the hull flips the platform
      if (o.hull <= 0 && o.owner !== "player") this._captureOutpostByForce(o);
      if (!o.discovered && d < C.fieldDiscoverR) {   // proximity only — a survey gives a contact, not an ID
        o.discovered = true;
        toast("◆ outpost sighted — " + this.regionLabel(this.regionGet(o.regionId)), this.outpostFactionCol(o));
      }
      if (!o.streamed && d < streamR) this._streamGuardsIn(o);
      else if (o.streamed && d > streamR + 1500) this._streamGuardsOut(o);
      if (o.streamed && o.owner !== "player" && o._ships && o._ships.length) {
        this._noteGuards(o);
        const engageR = Math.max(o.turretRange || 720, 800);
        for (const sh of o._ships) if (sh.state === "IDLE" && !sh._woken && (sh._squad ? this.dist(s.x, s.y, sh.home.x, sh.home.y) : d) < engageR) {
          const lock = this.isStrong(o) ? o.sector.kind.lock : 0; o.provoked = true;
          ForgeFaction.activateGroup(sh, s.aliens); if (lock) for (const a of o._ships) if (a.groupId === sh.groupId) { a._fireCd = lock * 1000; a._specCd = lock; }
        }
        if (!o.provoked) {
          for (const ship of o._ships)
            if (ship.state !== "DEAD" && (ship.aggro || ship.hp._sinceHit < 1)) { o.provoked = true; break; }
        }
      }
      if (o.streamed && !o.capturable && o.owner !== "player" &&
          o._ships.every(sh => sh.state === "DEAD" || sh.hp.hull <= 0)) {
        o.capturable = true;
        toast("outpost defenses down — dock to capture", "#ffd24a"); sfx("sell");
      }
      // Turret: hitscan laser (instant damage + short beam flash). Replaces the
      // old slow red ball that never felt like a weapon.
      o.turretCooldown = Math.max(0, o.turretCooldown - dt * 1000);
      if (o.turretCooldown <= 0) {
        if (!s.outpostShots) s.outpostShots = [];
        if (o.owner !== "player" && o.owner !== "rival") {
          if (d < o.turretRange && s.invuln <= 0) {
            o.turretCooldown = o.turretFireRate;
            // Prefer tank drones if they sit in the beam corridor, else the ship.
            let beamTgt = { x: s.x, y: s.y, kind: "player" };
            let bestDrone = null, bd = o.turretRange;
            for (const dr of (s.playerFleet || [])) {
              if (!this.onWing(dr) || (dr.hp || 0) <= 0) continue;
              const dd = this.dist(o.x, o.y, dr.x, dr.y);
              if (dd < bd) {
                // tanks are preferred even a bit farther
                const score = dd / (dr.cls === "tank" ? 1.35 : 1);
                if (score < bd) { bd = score; bestDrone = dr; }
              }
            }
            if (bestDrone && this.dist(o.x, o.y, bestDrone.x, bestDrone.y) < o.turretRange) {
              beamTgt = { x: bestDrone.x, y: bestDrone.y, kind: "drone", drone: bestDrone };
            }
            s.outpostShots.push({
              type: "laser", friendly: false,
              x0: o.x, y0: o.y, x1: beamTgt.x, y1: beamTgt.y,
              x: beamTgt.x, y: beamTgt.y, // for legacy culls
              dmg: o.turretDmg, life: 140,
            });
            if (beamTgt.kind === "drone" && beamTgt.drone) {
              if (this.damageFleetDrone && this.damageFleetDrone(beamTgt.drone, o.turretDmg))
                this.destroyFleetDrone(beamTgt.drone);
            } else if (s.invuln <= 0) {
              this.damageShip(o.turretDmg);
            }
            if (typeof sfx === "function") sfx("grab");
          }
        } else if (o.owner === "player" && d < streamR) {
          let tgt = null, td = o.turretRange;
          // Prefer enemy pilot in battle control
          const p2 = s.battle && s.battle.p2;
          if (p2 && !p2.dead && p2.hp && p2.hp.hull > 0) {
            const pd = this.dist(o.x, o.y, p2.x, p2.y);
            if (pd < td) { td = pd; tgt = p2; }
          }
          for (const al of s.aliens) {
            if (al.state === "DEAD" || al.hp.hull <= 0) continue;
            const ad = this.dist(o.x, o.y, al.x, al.y);
            if (ad < td) { td = ad; tgt = al; }
          }
          if (tgt) {
            o.turretCooldown = o.turretFireRate;
            s.outpostShots.push({
              type: "laser", friendly: true,
              x0: o.x, y0: o.y, x1: tgt.x, y1: tgt.y,
              x: tgt.x, y: tgt.y,
              dmg: o.turretDmg, life: 140,
            });
            ForgeCombat.applyDamage(tgt, o.turretDmg, o.turretDmg * 0.85, o.turretDmg * 0.7);
            if (typeof burst === "function") burst(tgt.x, tgt.y, "#ffd24a", 5);
            if (tgt.kind === "battlePilot" && tgt.hp && tgt.hp.hull <= 0) {
              tgt.dead = true; tgt.state = "DEAD";
              if (this.isBattleMatch && this.isBattleMatch()) this.endBattleMatch("p2_down");
            }
          }
        } else if (o.owner === "rival") {
          // Rival-held: fire on the player
          if (d < o.turretRange && s.invuln <= 0) {
            o.turretCooldown = o.turretFireRate;
            s.outpostShots.push({
              type: "laser", friendly: false,
              x0: o.x, y0: o.y, x1: s.x, y1: s.y,
              x: s.x, y: s.y, dmg: o.turretDmg, life: 140,
            });
            this.damageShip(o.turretDmg);
            if (typeof sfx === "function") sfx("grab");
          }
        }
      }
      // shield regen
      if (o.shield < o.shieldMax) o.shield = Math.min(o.shieldMax, o.shield + o.shieldRegen * dt);
      // Stationed drones and bought guards: campaign streams when near; battle CONTROL always
      // sim-live so sorties hunt the enemy pilot across the map.
      if (o.owner === "player") {
        const always = s.playMode === "battle" && typeof this.isBattleControl === "function" && this.isBattleControl();
        if (always || d < streamR + 1500) this.updateOutpostDefense(o, dt);
      }

      const docked = d < C.outpostDockR;
      if (docked) {
        if (o.capturable && o.owner !== "player") this.captureOutpost(o);
        else if (s.tows.length && (o.owner === "player" || !o.provoked)) this._outpostTurnIn(o);
        if (o.owner === "player") s.atOutpost = o.id;   // DOCK opens the outpost menu
      }
      // Faction reclaim waves are campaign-only (battle uses P2 + S&D pressure)
      if (o.underAttack && s.playMode !== "battle") this._tickReclaim(o, dt);
    }
  },

  // ---- rendering: world sprite + drone ring + HUD banner ----
  drawOutposts(g, items, isWorldVisible, z) {
    for (const o of this.state.outposts) if (o.discovered && isWorldVisible(o.x, o.y, 120)) this._drawOutpost(g, items, o, z);
  },
  _drawOutpost(g, items, o, z) {
    const s = this.state, P = CONFIG.pitch, pt = this.S(o.x, o.y), col = this.outpostFactionCol(o);
    items.push({ y: PLACES.under(o, o.y), f: () => {
      // 130→170px @ z=1 (Phase 2 size bump) with a 24px screen-size floor so a held pad never vanishes at max
      // zoom-out; ring/drones/label key off oW and follow the floor.
      const oW = Math.max(24, 170 * z), model = PLACES.draw(g, o, pt.x, pt.y), small = !model || oW < PLACES.LAMPS;
      const art = o.owner === "player" && !s.playerFaction ? "outpost_player" : this.outpostSkin(o);
      if (!model && !ART.draw(g, art, pt.x, pt.y, oW, 0) &&
          !(o.owner !== "player" && ART.draw(g, "outpost_enemy", pt.x, pt.y, oW, 0)))
        SPRITES.draw(g, "outpost", pt.x, pt.y, oW * 1.5 / 128, 0);   // procedural fallback (native 128, deck ≈ ownership ring)
      // ownership ring — hugs the platform edge (line width keeps a floor so
      // the stroke never vanishes, matching the ship's shield ring). The model's own lamps say both, once they can be seen.
      const oR = oW * 0.53;
      if (small) {
        g.strokeStyle = col; g.lineWidth = Math.max(1.2, 2 * z); g.globalAlpha = 0.85;
        g.beginPath(); g.ellipse(pt.x, pt.y, oR, oR * P, 0, 0, TAU); g.stroke();
        g.globalAlpha = 1;
      }
      if (small && o.underAttack) { const pulse = 0.5 + 0.5 * Math.sin(s.t * 6);
        g.strokeStyle = `rgba(255,80,96,${0.4 + pulse * 0.5})`; g.lineWidth = Math.max(1.5, 3 * z);
        g.beginPath(); g.ellipse(pt.x, pt.y, oW * 0.72, oW * 0.72 * P, 0, 0, TAU); g.stroke(); }
      if (z > 0.10) { g.font = `bold ${Math.max(8, 10 * z) | 0}px monospace`; g.textAlign = "center";
        g.fillStyle = col;
        const tag = o.owner === "player" ? "★ " : "◆ ";
        g.fillText(tag + "OUTPOST " + this.regionLabel(this.regionGet(o.regionId)), pt.x, pt.y - (model ? PLACES.top(o) : oR) - 6);
        g.textAlign = "left"; }
    } });
  },
  drawOutpostHUD(g) {   // screen-space banners (called after the world pass)
    const s = this.state;
    if (!s.outposts) return;
    // global under-attack alert
    // Banner band sits BELOW the mini-map (which reaches ~162k) — at y92/110
    // this text ran under the minimap disc and the station action row. Now
    // k-scaled too, so it tracks the rest of the HUD on large screens.
    const bk = Math.min(CONFIG.W / 390, CONFIG.H / 700);
    const hit = s.outposts.find(o => o.underAttack && o.owner === "player");
    if (hit) { const pulse = 0.6 + 0.4 * Math.sin(s.t * 5);
      g.font = "bold 13px monospace"; g.textAlign = "center";
      g.fillStyle = `rgba(255,80,96,${pulse})`;
      g.fillText("⚠ " + this.regionLabel(this.regionGet(hit.regionId)) + " UNDER ATTACK ⚠", CONFIG.W / 2, 178 * bk);
      g.textAlign = "left"; }
    // proximity banner for the nearest outpost
    let best = null, bd = 1600;
    for (const o of s.outposts) { if (!o.discovered) continue;
      const dx = o.x - s.x, dy = o.y - s.y, d = Math.sqrt(dx * dx + dy * dy); if (d < bd) { bd = d; best = o; } }
    if (!best) return;
    const col = this.outpostFactionCol(best), docked = bd < CONFIG.outpostDockR;
    const label = "OUTPOST " + this.regionLabel(this.regionGet(best.regionId)) +
      (best.owner === "player" ? " — YOURS" : " — " + (best.owner || "").toUpperCase());
    // Keep these short — the line is centred and the mute button sits at the
    // right edge of the same band.
    const sub = best.owner === "player"
        ? (docked ? "DOCK · gear/store/fortify · guards " + best.droneGuards.length + "/" + CONFIG.outpostDroneMax : "your territory")
      : best.capturable ? "DEFENSES DOWN — dock to capture"
      : docked ? "turn-in active — drop tows to sell"
      : this.sectorLine(best) || "dock to trade · attack to contest";
    g.font = "bold 12px monospace"; g.textAlign = "center";
    g.fillStyle = col; g.fillText("◆ " + label, CONFIG.W / 2, 196 * bk);
    g.font = "10px monospace"; g.fillStyle = "#9aa7b8"; g.fillText(sub, CONFIG.W / 2, 210 * bk);
    g.textAlign = "left";
  },

  // What was paid for is still there after save, close and load.
  garrisonSelfTest() {
    const fails = [], check = (c, m) => { if (!c) fails.push("FAIL: " + m); };
    const real = this.state;
    try {
      this.init(); let s = this.state;
      const o = s.outposts[0]; o.owner = "player"; s.credits = 1e5;
      while (this.buyOutpostDrone(o));
      check(o.droneGuards.length === CONFIG.outpostDroneMax, "a full garrison is bought");
      o.droneGuards[1].hp = 37; o.droneGuards[2].cls = "tank";
      const had = o.droneGuards.map(g => [g.tier, this.droneClass(g), g.hp, g.maxHp, g.loadout.map(m => m.name).join()]);
      const blob = JSON.parse(JSON.stringify(this.serializeGame()));
      this.init(); s = this.state; this.applySaveData(blob);
      const p = s.outposts.find(q => q.id === o.id);
      check(JSON.stringify(p.droneGuards.map(g => [g.tier, this.droneClass(g), g.hp, g.maxHp, (g.loadout || []).map(m => m.name).join()])) === JSON.stringify(had),
        "bought guards come back with tier, class, damage and modules, came back: " + JSON.stringify(p.droneGuards));
      for (let i = 0; i < 60; i++) { s.t += 1 / 60; this.updateOutpostDefense(p, 1 / 60); }
      check(p.droneGuards.every(g => this.dist(g.x, g.y, p.x, p.y) < 400), "and are on duty");
      check(new Set(p.droneGuards.map(g => g.id)).size === p.droneGuards.length && p.droneGuards.every(g => g.id < this._nextDroneId), "with numbers of their own");
      for (const r of blob.outposts) delete r.droneGuards;                      // a save from before this was kept
      this.init(); check(this.applySaveData(blob) && this.outpostById(o.id).droneGuards.length === 0, "an older save loads, with no guards");
    } catch (e) { fails.push("FAIL: garrisonSelfTest threw: " + (e && e.stack || e).slice(0, 400)); }
    finally { this.state = real; }
    return fails;
  },
});
