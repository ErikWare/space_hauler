/*=== HARNESS:SAVE ===========================================================*/
// Persistence — THREE JSON slots in localStorage["space_hauler_save_1..3"] plus
// a card-metadata index ["space_hauler_saves_meta"] the title screen reads
// without parsing full blobs. The world itself regenerates deterministically
// (setSeed(42) in init), so a save only carries what the PLAYER changed: purse,
// ships + per-ship loadouts, cargo (ore + refined bars), inventory, companion
// fleet, outpost ownership/fortify state, the political map, charted space,
// the chosen faction, and the unlock-stat counters.
// serializeGame()/applySaveData() are pure data (headless-testable); the slot
// plumbing goes through _saveStore() (localStorage, or an injected mock in the
// selfTest) and fails soft everywhere (private browsing → console.warn, the
// game plays on without persistence). The pre-slot single save
// ["space_hauler_save"] auto-migrates to slot 1 on boot (migrateLegacySave).
const SAVE_SLOTS = 3;
const SAVE_KEY_LEGACY = "space_hauler_save";           // pre-slot single-save key
const SAVE_META_KEY = "space_hauler_saves_meta";
const saveSlotKey = n => "space_hauler_save_" + n;

Object.assign(GAME, {
  // Snapshot the run as a plain JSON-safe object. Returns live references —
  // stringify before storing (saveGame does; the selfTest round-trips through
  // JSON.parse(JSON.stringify(...)) for the same isolation).
  serializeGame() {
    const s = this.state, stations = ForgeWorld.getStations();
    const controllers = {};
    for (const r of REGIONS) controllers[r.id] = r.controller;
    return {
      v: 1, savedAt: (typeof Date !== "undefined" && Date.now) ? Date.now() : 0,
      // ---- player ----
      credits: s.credits,
      playerFaction: s.playerFaction || null,   // chosen at the title screen's faction pick (game/title.js)
      playerPortraitId: s.playerPortraitId || null, // face pick after faction (game/player_portraits.js)
      playerGender: s.playerGender === "f" ? "f" : (s.playerGender === "m" ? "m" : null),
      playerRace: s.playerRace || null,         // species of the chosen face (krag|vex|nox)
      mercenary: !!s.mercenary,                 // survived the Q10 ambush and works for nobody (game/onboarding.js)
      factionCampaign: s.factionCampaign ? {
        homeId: s.factionCampaign.homeId, targetId: s.factionCampaign.targetId,
        faction: s.factionCampaign.faction || s.playerFaction,
        phase: s.factionCampaign.phase || "home",
        raidDone: !!s.factionCampaign.raidDone,
        seen: s.factionCampaign.seen || {},
      } : null,
      ships: s.ships, activeShipId: s.activeShipId,   // hull ownership + per-ship 6-slot loadouts (covers ship/equipped)
      inventory: s.inventory,
      ore: s.ore, refinedBars: s.refinedBars,          // the cargo hold
      fleet: s.playerFleet,
      factionKills: s.factionKills,
      // ---- world ----
      clock: this.clock(),   // seconds of play; the times below are read against it (game/outposts.js)
      squads: s.squads.filter(q => Object.keys(q.lost).length).map(q => ({ k: q.k, lost: q.lost })),   // killed ships of the map's packs (game/encounters.js)
      sectors: s.sectors.filter(q => q.paid).map(q => ({ id: q.id, hitAt: q.hitAt, choice: q.choice || undefined, later: q.later || undefined })),   // those that were cleared once (game/sectors.js)
      enemyBases: s.enemyBases.map(b => ({ id: b.id, hull: b.hp.hull, destroyed: b.destroyed, lost: b.lost })),
      outposts: s.outposts.map(o => (this._noteGuards(o), { id: o.id, owner: o.owner, faction: o.faction,
        guards: o.guardRecs, patrolLost: o.patrolLost,
        discovered: !!o.discovered, shield: o.shield, armor: o.armor, hull: o.hull,
        modules: o.modules || [], stationedDrones: o.stationedDrones || [], droneGuards: o.droneGuards || [],
        // Per-network reinforce backlog lives on the network root outpost
        reinforceQueue: o.reinforceQueue || [],
        reinforceTransit: (o.reinforceTransit || []).map(t => ({
          drone: t.drone, path: t.path, hop: t.hop, destId: t.destId, originId: t.originId,
        })),
      })),
      sites: (s.sites || []).map(t => {
        this._syncSiteGuardRecs(t);
        const chest = (s.junk || []).find(j => j && j.active && j.siteChest && j.siteId === t.id);
        return { id: t.id, discovered: !!t.discovered,
          lootScanned: !!t.lootScanned, chestClaimed: !!t.chestClaimed, secret: !!t.secret, marked: !!t.marked,
          chest: chest ? { x: chest.x, y: chest.y } : null,
          clearWave: t.clearWave | 0,
          respawnIn: t.respawnIn != null ? +t.respawnIn : null,
          guardRecs: t.guardRecs.map(r => ({ frac: r.frac, alive: !!r.alive })),
          ...this._keptSiteFight(t) };
      }),
      regionControllers: controllers,
      politicsEvents: (s.politicsEvents || []).slice(0, POLITICS.maxEvents),
      stations: stations.map(st => ({ id: st.id, discovered: !!st.discovered, warpActive: !!st.warpActive })),
      markedStations: (s.markedStations || []).slice(),   // galaxy-map waypoints for uncharted stations
      navWaypoint: s.navWaypoint && typeof s.navWaypoint.x === "number" ? { x: s.navWaypoint.x, y: s.navWaypoint.y } : null,   // user-placed nav target
      savePoint: s.savePoint && typeof s.savePoint.x === "number"   // reload spawn + death respawn (game/save.js saveAtDock)
        ? { x: s.savePoint.x, y: s.savePoint.y, kind: s.savePoint.kind, id: s.savePoint.id, name: s.savePoint.name } : null,
      exploredTiles: [...s.exploredTiles],
      scannedRegions: [...(s.scannedRegions || [])],   // surveyed sectors (game/scan.js)
      // ---- resource depletion (one-way; nothing in the world respawns) ----
      // Per-field remaining ore + salvage, positional by field index. World gen
      // is seed-deterministic so index alignment holds; the length guard on
      // restore covers a future gen change rather than trusting it blindly.
      // WITHOUT this the whole depletion model is a no-op — every reload
      // rebuilt s.fields at full cap.
      fieldStock: (s.fields || []).map(f => Math.round(f.stock)),
      fieldJunk: (s.fields || []).map(f => Math.round(f.junkStock || 0)),
      consumedZone: [...(s.consumedZone || [])],
      homeStationId: s.homeStationId, refineBonus: s.refineBonus,
      tradeNetworkComplete: s.tradeNetworkComplete, won: s.won,
      musicMuted: !!s.musicMuted,   // BGM beds (game/audio.js)
      sfxMuted: !!s.sfxMuted,       // one-shots + tractor + config.js sfx()
      audioMuted: !!(s.sfxMuted && s.musicMuted),   // older readers: both off
      radioOn: s.radioOn !== false,
      radioChannel: s.radioChannel | 0,
      tutorialDone: !!s.tutorialDone,   // first-run coach marks dismissed (game/tutorial.js)
      vn: s.vn || { flags: {}, seen: {} },   // visual-novel story flags + seen chains (game/visual_novel.js)
      // ---- planet surfaces (game/planet_surface.js) ----
      planetProgress: s.planetProgress || {},   // per-planet farms/buildings/stores
      planetCargo: s.planetCargo || {},         // crops loaded aboard the ship
      seedBag: s.seedBag || {},                 // seeds travel with the ship
      questState: s.questState || null,         // City Hall jobs (active + offers)
      overworld: s.overworld || {},             // walkable surface diffs (game/overworld.js)
      picked: s.picked || {},                   // fruits picked at least once: orders ask for them (game/overworld.js)
      gates: s.gates || {},                     // jump gates that are fixed, by world (game/overworld.js)
      tools: s.tools || null,                   // farm tool levels, shared by all worlds (game/overworld.js)
      landZoom: s.landZoom || 1,                // how close open land is seen, 0.6 to 1.25 (game/overworld.js)
      hallZoom: s.hallZoom || 1,                // and the halls of a station, 0.75 to 1.15
      // ---- station region quests (game/quests.js) ----
      quests: (s.quests || []).map(q => this._serializeQuest(q)),   // held quests incl. tier/boost progress
      activeQuestId: s.activeQuestId != null ? s.activeQuestId : null,
      trip: s.trip.home == null ? s.trip : undefined,   // since the last docking (game/economy.js)
      lamps: s.lamps,   // places taken since the last docking, saved on a planet (game/economy.js)
      contracts: this.serializeContracts(),   // the running combat contract (game/contracts.js)
      mercCompleted: (s.mercCompleted || []).slice(),   // merc spec IDs completed, never reoffered (game/merc_quests.js)
      // ---- territory objectives (game/objectives.js) ----
      territoryObjectives: this._serializeObjectives(),   // pirate/battle counters + one-time milestone flags
      // ---- stats (unlock conditions) ----
      capturedOutpostCount: s.capturedOutpostCount || 0,
      maxDangerReached: s.maxDangerReached || 1,
      shipsLost: s.shipsLost | 0,
      // ---- skills / XP (game/skills.js) ----
      xp: s.xp || 0, level: s.level || 1, skillPoints: s.skillPoints || 0, skills: s.skills || {},
      // ---- outpost trade lanes (game/trade_routes.js) ----
      tradeRouteEarnings: s.tradeRouteEarnings || 0,
      _tutorConvoyClaimed: !!s._tutorConvoyClaimed,
      _tutorConvoySent: !!s._tutorConvoySent,
      tradeLocks: s.tradeLocks || {},
      relics: (s.relics || []).slice(),
      relicGate: !!s.relicGate,
      hailShips: (s.hailShips || []).map(h => ({
        id: h.id, namedId: h.namedId, name: h.name, kind: h.kind, elite: !!h.elite,
        fromX: h.fromX, fromY: h.fromY, toX: h.toX, toY: h.toY,
        progress: h.progress, speed: h.speed, size: h.size, art: h.art,
        hp: h.hp, maxHp: h.maxHp, shield: h.shield, maxShield: h.maxShield,
        dead: !!h.dead, hailFirst: !!h.hailFirst,
      })),
      // ---- endgame (game/victory.js) ----
      timePlayed: s.timePlayed || 0, creditsEarned: s.creditsEarned || 0,
      empireWon: !!s.empireWon, factionsDefeated: s.factionsDefeated,
    };
  },

  // Restore a parsed save onto a freshly init()'d state. Call ONLY with parsed
  // JSON (never live references) — the restored objects BECOME the live state.
  applySaveData(data) {
    if (!data || data.v !== 1) return false;
    const s = this.state, stations = ForgeWorld.getStations();
    // ---- player ----
    if (typeof data.credits === "number") s.credits = data.credits;
    s.playerFaction = typeof data.playerFaction === "string" ? data.playerFaction : null;   // pre-faction saves → unaligned
    s.playerPortraitId = typeof data.playerPortraitId === "string" ? data.playerPortraitId : null;
    s.playerGender = data.playerGender === "f" ? "f" : (data.playerGender === "m" ? "m" : null);
    s.playerRace = typeof data.playerRace === "string" ? data.playerRace : null;
    // Old saves: no face pick — keep null so VN falls back to commander_portrait.
    s.mercenary = !!data.mercenary;   // pre-catastrophe saves → still employed
    if (data.factionCampaign && data.factionCampaign.homeId && data.factionCampaign.targetId) {
      s.factionCampaign = {
        homeId: data.factionCampaign.homeId,
        targetId: data.factionCampaign.targetId,
        faction: data.factionCampaign.faction || s.playerFaction,
        phase: data.factionCampaign.phase || "home",
        raidDone: !!data.factionCampaign.raidDone,
        seen: data.factionCampaign.seen || {},
      };
    } else if (s.playerFaction && this.stampFactionCampaign) {
      this.stampFactionCampaign(s.playerFaction);   // pre-campaign saves: stamp from start faction
    }
    // ---- skills / XP (set BEFORE the ships block so its recomputeDerived picks
    // up perk bonuses into the fresh hp maxes; game/skills.js) ----
    if (typeof data.xp === "number") s.xp = data.xp;
    if (typeof data.level === "number") s.level = clamp(data.level, 1, 50);
    if (typeof data.skillPoints === "number") s.skillPoints = data.skillPoints;
    if (data.skills && typeof data.skills === "object" && !Array.isArray(data.skills)) s.skills = data.skills;
    if (Array.isArray(data.inventory)) s.inventory = data.inventory;
    if (data.ore) s.ore = data.ore;
    if (data.refinedBars) s.refinedBars = data.refinedBars;
    if (data.factionKills) for (const f of CONFIG.factions) {
      s.factionKills[f] = data.factionKills[f] || 0;
      s.factionKillTimer[f] = s.factionKills[f] > 0 ? POLITICS.killMemory : 0;   // restored heat decays normally
    }
    // ---- ships + the live equipment rack (same wipe→reload as switchActiveShip) ----
    if (Array.isArray(data.ships) && data.ships.length) {
      s.ships = data.ships;
      s.activeShipId = s.ships.some(sh => sh.id === data.activeShipId) ? data.activeShipId : s.ships[0].id;
      this._nextShipId = 1 + s.ships.reduce((m, sh) => Math.max(m, sh.id || 0), 0);
      const active = this.activeShip();
      const nSlots = this.hullEquipSlots
        ? this.hullEquipSlots(CONFIG.hulls[active.hullKey] || CONFIG.hulls.vulture)
        : CONFIG.equipSlots;
      const hull = CONFIG.hulls[active.hullKey] || CONFIG.hulls.vulture;
      active.slots = this._rebinShipSlots
        ? this._rebinShipSlots(active.slots, hull, s)
        : this._resizeShipSlots
          ? this._resizeShipSlots(active.slots, nSlots, s)
          : (active.slots || []).slice(0, nSlots);
      ForgeEquipment.initEquipment(nSlots);
      active.slots.forEach((item, i) => { if (item) ForgeEquipment.equip(i, item); });
      ForgeEquipment.restockAmmo();
      this.recomputeDerived();
      s.hp = this.freshHp();
      s.fuel = s.fuelMax; s.weaponCd = 0;
    }
    // ---- companion fleet (trade-run drones keep their wall-clock route) ----
    if (Array.isArray(data.fleet)) {
      s.playerFleet = data.fleet;
      s.playerFleet.forEach(this.migrateDrone, this);
      for (const d of s.playerFleet) if (d.role !== "trade") { d.x = s.x; d.y = s.y; d.vx = d.vy = 0; d.targetAlienId = null; }
      this.reindexFormation(s);
    }
    s.tradeLocks = data.tradeLocks && typeof data.tradeLocks === "object" ? data.tradeLocks : {};
    s.relics = Array.isArray(data.relics) ? data.relics.slice() : [];
    s.relicGate = !!data.relicGate;
    if (Array.isArray(data.hailShips) && data.hailShips.length) s.hailShips = data.hailShips;
    // ---- enemies the player has killed (saved since v1.1.0; in an older save all are alive) ----
    s.clock0 = (+data.clock || 0) - s.t;
    for (const rec of data.squads || []) {
      const q = s.squads[rec.k]; if (!q) continue;
      q.lost = rec.lost; s.aliens = s.aliens.filter(a => !(q.ships.indexOf(a) in q.lost));
    }
    for (const rec of data.enemyBases || []) {
      const b = s.enemyBases.find(b => b.id === rec.id); if (!b) continue;
      b.hp.hull = clamp(+rec.hull || 0, 0, b.hp.hullMax); b.destroyed = !!rec.destroyed; b.lost = rec.lost || [];
    }
    for (const rec of data.sectors || []) { const q = s.sectors.find(q => q.id === rec.id); if (q) { q.paid = true; q.hitAt = rec.hitAt; q.choice = rec.choice || null; q.later = !!rec.later; } }
    // ---- outposts (deterministic world gen → records match by id) ----
    // The worlds of July 2026 had up to 258 outposts, today's has 247: one the player held beyond that
    // moves to a free platform, with its modules and drones.
    const held = new Set((data.outposts || []).filter(r => r.owner === "player").map(r => r.id)), movedTo = {};
    if (Array.isArray(data.outposts)) for (const rec of data.outposts) {
      let o = this.outpostById(rec.id);
      if (!o && rec.owner === "player" && (o = s.outposts.slice().reverse().find(f => !held.has(f.id)))) { held.add(o.id); movedTo[rec.id] = o.id; }
      if (!o) continue;
      o.owner = rec.owner || o.owner;
      o.faction = rec.faction || o.faction;
      o.discovered = !!rec.discovered || o.owner === "player";
      o.patrolLost = rec.patrolLost;
      if (rec.guards) o.guardRecs = o.guardRecs.map((r, i) => rec.guards[i] || r);
      if (typeof getDangerLevel === "function") o.dangerLevel = getDangerLevel(o.x, o.y);
      o.modules = Array.isArray(rec.modules) ? rec.modules : [];
      o.stationedDrones = Array.isArray(rec.stationedDrones) ? rec.stationedDrones : [];
      // guards bought with credits: saved since v1.1.0, none in older saves
      o.droneGuards = Array.isArray(rec.droneGuards) ? rec.droneGuards : [];
      for (const d of o.droneGuards) { d.x = o.x; d.y = o.y; d.vx = d.vy = 0; }
      // normalize restored freighters back to their berth — wall-clock trade legs
      // (route.departMs) are stale across sessions; loops re-depart on their own
      for (const d of o.stationedDrones) {
        delete d.route; d.state = "stationed"; d.tradeDwellT = 0; d.outpostId = o.id;
        d.x = o.x; d.y = o.y; d.vx = d.vy = 0; d.targetAlienId = null;
      }
      // Network reinforce queue (parked at root) + mid-flight requeues to berth
      o.reinforceQueue = Array.isArray(rec.reinforceQueue) ? rec.reinforceQueue : [];
      for (const d of o.reinforceQueue) {
        d.role = "reinforce"; d.state = "queued"; d.formationIdx = null;
        d.x = o.x; d.y = o.y; d.vx = d.vy = 0;
      }
      // In-flight legs are ephemeral — snap mid-transit drones back into the queue
      o.reinforceTransit = [];
      if (Array.isArray(rec.reinforceTransit)) {
        for (const t of rec.reinforceTransit) {
          if (!t || !t.drone) continue;
          const d = t.drone;
          d.role = "reinforce"; d.state = "queued";
          d.x = o.x; d.y = o.y; d.vx = d.vy = 0;
          o.reinforceQueue.push(d);
        }
      }
      for (const list of [o.stationedDrones, o.droneGuards, o.reinforceQueue]) list.forEach(this.migrateDrone, this);
      const region = this.regionGet(o.regionId);
      if (o.owner === "player") {
        o.capturable = false; o.provoked = false;
        o.guardRecs.forEach(r => { r.alive = false; r.frac = 0; });   // the garrison fell at capture
        if (region) region.owner = "player";
      } else if (region) region.owner = region.faction;
      this.recomputeOutpostDefense(o);   // rebuild maxes from _def0 + restored modules
      if (typeof rec.shield === "number") o.shield = clamp(rec.shield, 0, o.shieldMax);
      if (typeof rec.armor === "number") o.armor = clamp(rec.armor, 0, o.armorMax);
      if (typeof rec.hull === "number") o.hull = clamp(rec.hull, 1, o.hullMax);   // 0 would re-trigger the capture net
    }
    // ---- region sites (deterministic world gen → records match by id; only
    // discovery + the garrison's fate are player-made; pre-site saves skip) ----
    if (Array.isArray(data.sites)) for (const rec of data.sites) {
      const t = this.siteById(rec.id);
      if (!t) continue;
      t.discovered = !!rec.discovered;
      t.lootScanned = !!rec.lootScanned;
      t.chestClaimed = !!rec.chestClaimed;
      t.marked = !!rec.marked; if (rec.secret) { t.secret = true; if (t.fight.thing) t.fight.thing.done = true; }   // since 1.1; older saves have neither
      if (rec.clearWave != null) t.clearWave = rec.clearWave | 0;
      t.respawnIn = rec.respawnIn != null ? +rec.respawnIn : null;
      if (Array.isArray(rec.guardRecs)) rec.guardRecs.forEach((rr, i) => {   // a later wave has more guards than the site began with
        if (rr && (t.guardRecs[i] || t.clearWave > 0)) t.guardRecs[i] = { frac: clamp(+rr.frac || 0, 0, 1), alive: !!rr.alive };
      });
      this._loadSiteFight(t, rec);
      this._siteWave(t);   // from the wave alone: old records hold the numbers of their time
      if (t.lootScanned && !t.chestClaimed) this._spawnSiteChest(t, rec.chest);   // after the fight: the crate keeps clear of its rocks
    }
    // drone id counter must clear everything restored (fleet, outpost berths, guards, queues)
    let maxDrone = 0;
    for (const d of s.playerFleet) maxDrone = Math.max(maxDrone, d.id || 0);
    for (const o of s.outposts) for (const d of [...(o.stationedDrones || []), ...(o.droneGuards || []), ...(o.reinforceQueue || [])]) maxDrone = Math.max(maxDrone, d.id || 0);
    this._nextDroneId = Math.max(this._nextDroneId || 1, maxDrone + 1);
    // ---- political map (the saved controllers are authoritative over any recalc) ----
    if (data.regionControllers) for (const id in data.regionControllers) setRegionController(id, data.regionControllers[id]);
    if (Array.isArray(data.politicsEvents))
      s.politicsEvents = data.politicsEvents.slice(0, POLITICS.maxEvents)
        .map(e => ({ msg: String(e.msg), col: e.col || "#c7d2e0", t: +e.t || 0 }));
    // ---- charted space (discovery only ever adds — home starts true) ----
    if (Array.isArray(data.stations)) for (const rec of data.stations) {
      const st = stations.find(x => x.id === rec.id);
      if (!st) continue;
      st.discovered = st.discovered || !!rec.discovered;
      st.warpActive = st.warpActive || !!rec.warpActive || st.discovered;   // charting a station now grants warp (migrates pre-gate-removal saves)
    }
    if (Array.isArray(data.markedStations))
      s.markedStations = data.markedStations.filter(id => stations.some(st => st.id === id && !st.discovered));
    if (data.navWaypoint && typeof data.navWaypoint.x === "number" && typeof data.navWaypoint.y === "number")
      s.navWaypoint = { x: data.navWaypoint.x, y: data.navWaypoint.y };
    if (data.homeStationId != null && stations.some(st => st.id === data.homeStationId)) s.homeStationId = data.homeStationId;
    // spawn where the player last pressed SAVE (home berth if this save predates
    // save points). Set before exploredTiles so its reveal is centred correctly.
    if (data.savePoint && typeof data.savePoint.x === "number" && typeof data.savePoint.y === "number")
      s.savePoint = { x: data.savePoint.x, y: data.savePoint.y,
        kind: data.savePoint.kind || "station", id: data.savePoint.id, name: data.savePoint.name || "berth" };
    if (s.savePoint) Object.assign(s.savePoint, this._berthToday(s.savePoint, movedTo));
    this.spawnAtSavePoint();
    if (Array.isArray(data.exploredTiles)) { s.exploredTiles = new Set(data.exploredTiles); this._exploreTilesAround(s.x, s.y); }
    // surveyed sectors, and the visited flag they imply — region.visited has
    // never been persisted, so the map's visited outlines used to reset on load
    if (Array.isArray(data.scannedRegions)) {
      s.scannedRegions = new Set(data.scannedRegions);
      for (const rid of s.scannedRegions) { const r = this.regionGet(rid); if (r) r.visited = true; }
    }
    // ---- resource depletion ----
    // spawnAtSavePoint() above already ran tickFields, so the berth's fields are
    // live at FULL cap. Drain them back to descriptors first: writing stock into
    // an active field does nothing (its live rocks are its stock) and the next
    // deactivation would recount the survivors straight back over the restore.
    if (Array.isArray(data.fieldStock) || Array.isArray(data.fieldJunk))
      for (const f of s.fields) if (f.active) this.deactivateField(f);
    if (Array.isArray(data.fieldStock) && data.fieldStock.length === s.fields.length)
      for (let i = 0; i < s.fields.length; i++) s.fields[i].stock = Math.min(s.fields[i].cap, data.fieldStock[i] | 0);
    if (Array.isArray(data.fieldJunk) && data.fieldJunk.length === s.fields.length)
      for (let i = 0; i < s.fields.length; i++) s.fields[i].junkStock = Math.max(0, data.fieldJunk[i] | 0);
    if (Array.isArray(data.consumedZone)) {
      s.consumedZone = new Set(data.consumedZone);
      for (let i = 0; i < s.rocks.length; i++)
        if (s.rocks[i].active && s.rocks[i].sIdx != null && s.consumedZone.has("r" + s.rocks[i].sIdx)) this._freeRockSlot(i);
      for (let i = 0; i < s.junk.length; i++)
        if (s.junk[i].active && s.junk[i].sIdx != null && s.consumedZone.has("j" + s.junk[i].sIdx)) this._freeJunkSlot(i);
    }
    this.tickFields(0);   // re-stream the berth's fields, now at their restored stock
    if (typeof data.refineBonus === "number") s.refineBonus = data.refineBonus;
    s.tradeNetworkComplete = !!data.tradeNetworkComplete;
    s.won = !!data.won;
    // Split mute flags. Legacy `audioMuted: true` with no new keys mutes both.
    if (data.musicMuted != null || data.sfxMuted != null) {
      s.musicMuted = !!data.musicMuted;
      s.sfxMuted = !!data.sfxMuted;
    } else {
      s.musicMuted = s.sfxMuted = !!data.audioMuted;   // pre-split / pre-audio → sound on
    }
    s.audioMuted = !!(s.sfxMuted && s.musicMuted);
    s.audioMenuOpen = false;
    s.radioOn = data.radioOn !== false;
    s.radioChannel = (typeof data.radioChannel === "number") ? data.radioChannel | 0 : 0;
    if (this.initRadio) this.initRadio(s);
    s.tutorialDone = data.tutorialDone !== false;   // any save = a seen run (pre-tutorial saves too); false only if saved mid-tutorial
    s.vn = (data.vn && typeof data.vn === "object")   // story flags/seen (pre-story saves → nothing seen; prologue only fires on NEW GAME)
      ? { flags: data.vn.flags || {}, seen: data.vn.seen || {} }
      : { flags: {}, seen: {} };
    // ---- planet surfaces (absent in older saves → fresh farms) ----
    if (data.planetProgress && typeof data.planetProgress === "object") s.planetProgress = data.planetProgress;
    if (data.planetCargo && typeof data.planetCargo === "object") s.planetCargo = data.planetCargo;
    if (data.seedBag && typeof data.seedBag === "object") s.seedBag = data.seedBag;
    if (data.questState && typeof data.questState === "object") s.questState = data.questState;
    if (data.overworld && typeof data.overworld === "object") s.overworld = data.overworld;
    s.picked = data.picked && typeof data.picked === "object" ? data.picked : {};   // absent in older saves: none
    s.gates = data.gates && typeof data.gates === "object" ? data.gates : {};   // absent in older saves: all broken
    s.tools = data.tools || null;   // absent in older saves: overworld.js works them out on landing
    s.landZoom = data.landZoom || 1;   // absent in older saves
    s.hallZoom = data.hallZoom || 1;
    // ---- station region quests (absent in older saves → empty log) ----
    if (Array.isArray(data.quests)) {
      s.quests = data.quests.map(q => this._serializeQuest(q));   // re-pick fields = sanitize the blob
      s.nextQuestId = 1 + s.quests.reduce((m, q) => Math.max(m, q.id || 0), 0);
      s.activeQuestId = s.quests.some(q => q.id === data.activeQuestId) ? data.activeQuestId : null;
    }
    s.lamps = data.lamps || 0;
    this.loadContracts(data.contracts);   // absent in older saves: none runs
    // Guided onboarding ore marks are session fields (not in the save blob).
    // Re-seed them after quests restore so a mid-rung load still has a target.
    if (this.ensureTutorOreField) this.ensureTutorOreField();
    // Wing lead + survey bodies for specials are session-only — respawn if needed.
    if (s.quests) {
      const sp = s.quests.find(q => q.kind === "tutor"
        && (q.action === "special_scout" || q.action === "special_end")
        && !q.survived && !q.trapSprung);
      if (sp) {
        const st = this._questStation ? this._questStation(sp) : this.homeStationObj();
        if (st && this._spawnTutorWing && !s.tutorWing) this._spawnTutorWing(sp, st);
        if (this._spawnTutorObjectives) this._spawnTutorObjectives(sp);
      }
    }
    // ---- mercenary contract completion list (absent in pre-merc saves → empty) ----
    if (Array.isArray(data.mercCompleted)) s.mercCompleted = data.mercCompleted.slice();
    // ---- territory objectives (absent in older saves → fresh counters; restoring
    // the claimed flags BEFORE any milestone sweep is the no-double-grant guard) ----
    this._applyObjectivesData(data.territoryObjectives);
    // ---- stats (unlock conditions) ----
    s.capturedOutpostCount = data.capturedOutpostCount || 0;
    s.maxDangerReached = clamp(data.maxDangerReached || 1, 1, 9);
    s.shipsLost = data.shipsLost | 0;
    if (typeof data.tradeRouteEarnings === "number") s.tradeRouteEarnings = data.tradeRouteEarnings;
    s._tutorConvoyClaimed = !!data._tutorConvoyClaimed;
    s._tutorConvoySent = !!data._tutorConvoySent;
    // ---- endgame (game/victory.js; absent in pre-victory saves → defaults) ----
    if (typeof data.timePlayed === "number") s.timePlayed = data.timePlayed;
    if (typeof data.creditsEarned === "number") s.creditsEarned = data.creditsEarned;
    s._lastCredits = s.credits;   // a restored purse is not "earnings"
    if (data.trip) s.trip = data.trip; else this.newTrip();
    s.empireWon = !!data.empireWon;   // won overlay never re-fires on load
    if (data.factionsDefeated) for (const f of CONFIG.factions) s.factionsDefeated[f] = !!data.factionsDefeated[f];
    if (this.rebuildPoliticalGeometry) this.rebuildPoliticalGeometry();
    s.empireRegions = this.empireRegionCount();   // recount from the restored controllers
    return true;
  },

  // ---- slot plumbing (fail-soft everywhere) ----
  _activeSlot: 1,   // the slot saveGame/clearSave target; set by loadGame / the title's new-game flow
  // storage handle for saves and settings: real localStorage, _ownStore (a page that keeps its run to itself), or
  // _storeOverride (a mock the selfTest injects)
  _saveStore() {
    if (this._storeOverride || this._ownStore) return this._storeOverride || this._ownStore;
    try { return typeof localStorage !== "undefined" ? localStorage : null; }
    catch (e) { return null; }
  },
  slotUsed(n) {
    const store = this._saveStore(); if (!store) return false;
    try { return store.getItem(saveSlotKey(n)) != null; } catch (e) { return false; }
  },
  readSlot(n) {
    const store = this._saveStore(); if (!store) return null;
    try { const raw = store.getItem(saveSlotKey(n)); return raw ? JSON.parse(raw) : null; }
    catch (e) { console.warn("slot " + n + " unreadable:", e); return null; }
  },
  readSlotsMeta() {
    const store = this._saveStore(); if (!store) return {};
    try { const m = JSON.parse(store.getItem(SAVE_META_KEY) || "null"); return m && typeof m === "object" ? m : {}; }
    catch (e) { return {}; }
  },
  // title-card metadata derived from a SERIALIZED blob (works for migrated saves too)
  slotMetaFrom(data) {
    let territoriesHeld = 0;
    if (data.regionControllers) for (const id in data.regionControllers) if (data.regionControllers[id] === "player") territoriesHeld++;
    return {
      faction: data.playerFaction || null,
      mercenary: !!data.mercenary,
      credits: data.credits || 0,
      level: data.level || 1,
      outpostsOwned: Array.isArray(data.outposts) ? data.outposts.filter(o => o.owner === "player").length : 0,
      territoriesHeld,
      timePlayed: data.timePlayed || 0,
      lastSaved: data.savedAt || 0,
    };
  },
  writeSlot(n, data) {
    const store = this._saveStore(); if (!store) return false;
    try {
      store.setItem(saveSlotKey(n), JSON.stringify(data));
      const meta = this.readSlotsMeta();
      meta[n] = this.slotMetaFrom(data);
      store.setItem(SAVE_META_KEY, JSON.stringify(meta));
      return true;
    } catch (e) { console.warn("save failed (private browsing?):", e); return false; }
  },
  // one-time boot migration: pre-slot space_hauler_save → slot 1 (then the old
  // key is deleted). Never clobbers — an occupied slot 1 leaves the legacy key be.
  migrateLegacySave() {
    const store = this._saveStore(); if (!store) return false;
    try {
      const raw = store.getItem(SAVE_KEY_LEGACY);
      if (!raw) return false;
      if (this.slotUsed(1)) { console.warn("legacy save found but slot 1 is occupied — not migrating"); return false; }
      if (!this.writeSlot(1, JSON.parse(raw))) return false;
      store.removeItem(SAVE_KEY_LEGACY);
      console.log("space_hauler: migrated legacy single-slot save → slot 1");
      return true;
    } catch (e) { console.warn("legacy save migration failed:", e); return false; }
  },
  // Where the player may press SAVE: berthed at a station or an owned outpost,
  // or standing on a planet surface. Returns the save-point descriptor, or null
  // if the player is out in open space (the whole point — you have to find a
  // berth to bank a run).
  saveBerth() {
    const s = this.state;
    if (!s) return null;
    if (s.onPlanet) {
      const key = s.currentPlanetName || "surface";   // land key is lowercase
      return { x: s.x, y: s.y, kind: "planet", id: key,
        name: key.charAt(0).toUpperCase() + key.slice(1) };
    }
    if (!s.docked) return null;
    if (s.dockKind === "outpost") {
      const o = this.dockedOutpost();
      if (!o) return null;
      return this.outpostBerth(o);
    }
    const st = ForgeWorld.getStations().find(x => x.id === s.dockStationId);
    return st ? this.stationBerth(st) : null;
  },
  stationBerth(st) { return { x: st.pos.x, y: st.pos.y + 40, kind: "station", id: st.id, name: st.name }; },
  outpostBerth(o) { return { x: o.x, y: o.y, kind: "outpost", id: o.id, name: "Outpost " + this.regionLabel(this.regionGet(o.regionId)) }; },
  // Saves from before 2026-09-01 hold the berth's place in another world layout: the same station or
  // outpost, where it is now. A planet that is no longer near the saved spot: its station.
  _berthToday(sp, movedTo) {
    const stations = ForgeWorld.getStations();
    if (sp.kind === "outpost") { const o = this.outpostById(movedTo[sp.id] || sp.id); return o && this.outpostBerth(o); }
    const p = sp.kind === "planet" && this.state.planets.find(q => q.name.toLowerCase() === sp.id);
    if (p && this.dist(sp.x, sp.y, p.x, p.y) < p.r * 3) return null;
    const st = stations.find(q => q.id === (p ? p.stationIdx : sp.id));
    return st ? this.stationBerth(st) : null;
  },
  // Put the ship on its last save point. A planet save re-spawns in orbit above
  // the body rather than back on the surface — the surface engine owns its own
  // entry path, and dropping the player straight into it on boot would skip it.
  spawnAtSavePoint() {
    const s = this.state, sp = s.savePoint;
    if (!sp) {
      const homeSt = ForgeWorld.getStations().find(st => st.id === s.homeStationId);
      if (homeSt) this._spawnAtStation(homeSt);
      return;
    }
    s.x = sp.x; s.y = sp.y; s.vx = s.vy = 0;
    s.cam.x = sp.x; s.cam.y = sp.y;
    s.onPlanet = false; s.docked = false;
    if (sp.kind === "station" && sp.id != null) s.dockStationId = sp.id;
    this._exploreTilesAround(s.x, s.y);
    this.updateRegions();
    this.tickFields(0);   // stream the fields around the berth immediately
  },
  // `at`: a save point to use in place of the berth the ship is at (stampNewRun).
  saveGame(at) {
    if (HEADLESS || this._selfTesting) return false;   // the test harness must never clobber a real save
    if (this.state && this.state.titleOpen) return false;   // no run to save while the title screen is up
    if (this.state && this.state.playMode === "battle") return false;   // battle sessions never write campaign slots
    // Manual save points: banking a run requires a berth. Every ambient
    // autosave in the codebase funnels through here, so this one gate is what
    // makes exploration risky — fly out far and you fly back to bank it.
    const berth = at || this.saveBerth();
    if (!berth) return false;
    if (!this._saveStore()) { console.warn("save skipped: no localStorage"); return false; }
    this.state.savePoint = berth;
    return this.writeSlot(this._activeSlot || 1, this.serializeGame());
  },
  // A new game starts beside the home station, not docked, so no berth rule would
  // fire before the first dock. Its first save is written here, once, when the
  // opening story has closed (any earlier and it would lack the first quest),
  // with the home berth, where the ship is, as its save point.
  stampNewRun() {
    if (!this.state.newRun || this._vn) return false;
    this.state.newRun = false;
    const home = this.homeStationObj();
    return !!home && this.saveGame(this.stationBerth(home));
  },
  // The app is being hidden or closed, and iOS may not bring it back: bank the
  // run under saveGame's own rules. Not while a story scene is open (what it
  // hands out lands only when it closes), and not once the run has been given up.
  saveOnHide() {
    if (this._leaving || this._vn) return false;
    return this.saveGame();
  },
  // Docking banks the run by itself, the same way as hiding the app. `said`: the last message from before
  // the docking; if docking raised one (a fee, a pay) it stays, as only the latest shows while docked.
  saveOnDock(said) {
    if (this.saveOnHide() && toasts[toasts.length - 1] === said) toast("SAVED — " + this.state.savePoint.name, "#7bd88f", 2);
  },
  // The SAVE button action (dock header + planet HUD chip): bank the run at the
  // current berth and tell the player where their respawn now is.
  saveAtBerth() {
    const berth = this.saveBerth();
    if (!berth) { toast("can't save out here — dock at a berth", "#ff5060", 2); sfx("warn"); return false; }
    if (!this.saveGame()) { toast("save unavailable", "#ff5060", 2); return false; }
    toast("SAVED — " + berth.name, "#7bd88f", 2); sfx("buy");
    return true;
  },
  loadGame(slot) {
    if (HEADLESS) return false;
    const n = slot || this._activeSlot || 1;
    const data = this.readSlot(n);
    if (!data) return false;
    if (!this.applySaveData(data)) return false;   // spawns at the save point
    this._activeSlot = n;
    toast("SAVE LOADED", "#57d1c9", 2);
    return true;
  },
  clearSave() {   // clears the ACTIVE slot only (its meta card too)
    this._leaving = true;   // the caller reloads: saveOnHide must not write the run back
    return this.clearSaveSlot(this._activeSlot || 1);
  },
  // Wipe a specific save slot + its title meta card. Returns true if something was removed.
  clearSaveSlot(n) {
    const store = this._saveStore(); if (!store) return false;
    try {
      const key = saveSlotKey(n);
      const had = store.getItem(key) != null;
      store.removeItem(key);
      const meta = this.readSlotsMeta();
      if (meta[n]) { delete meta[n]; store.setItem(SAVE_META_KEY, JSON.stringify(meta)); }
      return had;
    } catch (e) { console.warn("clear save slot failed:", e); return false; }
  },

  // SAVE / MENU buttons in the loadout (main dock) header
  wireSaveUI() {
    if (HEADLESS || typeof document === "undefined") return;
    const save = document.getElementById("loSaveBtn"), fresh = document.getElementById("loNewGame");
    if (save) save.addEventListener("click", () => {
      if (this.saveAtBerth()) {
        save.textContent = "Saved!";
        setTimeout(() => { save.textContent = "SAVE"; }, 1000);
      }
    });
    if (fresh) fresh.addEventListener("click", () => {
      if (!confirm("Return to the title screen? Unsaved progress will be lost.")) return;
      this._leaving = true;   // the reload hides the page: saveOnHide must not bank what was just given up
      location.reload();   // boot lands on the title — saves stay in their slots
    });
  },
});
