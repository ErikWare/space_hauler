/*=== HARNESS:MAIN ===========================================================*/
// Game loop: init → update → draw, wiring every Forge module together, plus the
// headless selfTest that plays the whole loop in Node.
Object.assign(GAME, {
  // Age-of-sail retune: slow, heavy, fuel-hungry guns. Applied ONCE to the shared
  // weapon catalog (idempotent — init() re-runs in selfTests) BEFORE loadDB, so
  // every generated weapon — player and alien alike — inherits the new cadence.
  // rate ×2 + damage ×2 is DPS-neutral; fuelPerShot ×2.3 is the opening-fire tax.
  tuneCombatCatalog() {
    const cat = SPACE_HAULER_CATALOG, T = CONFIG.combat;
    if (cat._combatTuned) return;
    const r2 = v => Math.round(v * 100) / 100;
    const scaleW = w => {
      if (!w) return;
      if (w.fireRate_ms) w.fireRate_ms = Math.round(w.fireRate_ms * T.fireRateMult);
      for (const L of ["dmgShield", "dmgArmor", "dmgHull"]) if (w[L]) w[L] = r2(w[L] * T.dmgMult);
      if (w.fuelPerShot) w.fuelPerShot = Math.round(w.fuelPerShot * T.fuelPerShotMult);
    };
    for (const key in cat.bases) {
      const b = cat.bases[key];
      scaleW(b.weapon);
      // named weapon variants carry additive stat deltas — scale them in step so
      // a Pulse Lance / Bore Hammer keeps its relative identity against the new base
      if (b.modifiers) for (const m of b.modifiers) {
        const md = m.mods; if (!md) continue;
        if (md.fireRate_ms) md.fireRate_ms = Math.round(md.fireRate_ms * T.fireRateMult);
        for (const L of ["dmgShield", "dmgArmor", "dmgHull"]) if (md[L]) md[L] = r2(md[L] * T.dmgMult);
        if (md.fuelPerShot) md.fuelPerShot = Math.round(md.fuelPerShot * T.fuelPerShotMult);
      }
    }
    cat._combatTuned = true;
  },
  init() {
    const prevMode = this.state ? this.state.mode : "constant";
    setSeed(42);
    this.tuneCombatCatalog();                       // slow/heavy gun retune (idempotent, pre-load)
    ForgeItemSystem.loadDB(SPACE_HAULER_CATALOG);   // inject game catalogue into the generic engine
    ForgeEquipment.initEquipment(
      (CONFIG.hulls.vulture && CONFIG.hulls.vulture.equipSlots) || CONFIG.equipSlots);
    ForgeCombat.initCombat();
    ForgeFaction.initFactions();
    // World discovery / nebula events go to radio, not center toasts — those
    // were covering the upper quest HUD.
    ForgeWorld.initWorld(42, { onToast: (t) => {
      if (typeof GAME !== "undefined" && GAME.radioSay)
        GAME.radioSay("local", String(t), "#57d1c9");
      else toast(t);
    } });
    const stations = ForgeWorld.getStations();

    // ── solar system: generate planets and relocate ForgeWorld stations ──
    const savedSeed = _seed;
    const planets = this.makePlanets();
    // Every row of STATION_TABLE takes its place. The engine has made the first eight; the others join its live list in the
    // same shape, BEFORE store/NPC/junk/region seeding, so every station consumer treats them alike.
    for (const row of STATION_TABLE) {
      const st = stations[row.id] || (stations[row.id] = { id: row.id, pos: { x: 0, y: 0 },
        discovered: false, warpActive: false, reputation: 0, stock: [], npcMiners: [] });
      st.name = row.name; st.faction = row.faction;
      const p = planets.find(q => q.stationIdx === row.id);
      if (!p) {
        const a = row.place.angleDeg * Math.PI / 180;
        st.pos.x = Math.cos(a) * row.place.dist; st.pos.y = Math.sin(a) * row.place.dist;
        continue;
      }
      // Outward-of-planet placement, EXCEPT when that would leave the region
      // grid (dist > WORLD_RADIUS − a sector margin — hit by Nox Prime once
      // planet radii grew): those flip to the sunward side so every station
      // keeps a region cell (regions.js asserts one station event per station).
      let stAngle = Math.atan2(p.y, p.x) + 0.3;
      const stDist = p.r * 2.8;
      if (p.orbit + stDist > CONFIG.WORLD_RADIUS - CONFIG.sectorSize)
        stAngle += Math.PI - 0.6;   // mirror to the inward side, same 0.3 skew
      st.pos.x = p.x + Math.cos(stAngle) * stDist;
      st.pos.y = p.y + Math.sin(stAngle) * stDist;
    }
    if (typeof stampStationTerritories === "function") stampStationTerritories();
    const homePos = { x: stations[0].pos.x, y: stations[0].pos.y };
    this._oreCenter = homePos;

    ForgeStore.initStore({ seed: 4242, stations });
    const npcStations = stations.map(st => ({ id: st.id, x: st.pos.x, y: st.pos.y }));
    ForgeNPC.initNPC(npcStations);

    this.state = {
      x: homePos.x, y: homePos.y + 40, vx: 0, vy: 0, heading: -1.5708, t: 0,
      charge: 0, aimX: 1, aimY: 0, thrusting: false, holdT: 0, flare: 0, mode: prevMode,
      fuel: CONFIG.baseShip.fuelMax, fuelMax: CONFIG.baseShip.fuelMax,
      hp: this.freshHp(),
      invuln: 0, flash: 0, shieldFlash: 0, dead: false, fuelOut: false, warned: false, rationsGiven: false,
      credits: CONFIG.startCredits, inventory: [], inventoryMax: 60, ore: {},
      homeStationId: stations[0].id, refineBonus: 0,
      playerFaction: null,   // chosen at the title screen's faction pick (persisted; game/title.js)
      playerPortraitId: null, // face from title picker (game/player_portraits.js)
      playerGender: null,    // "m"|"f" implied by face pick
      playerRace: null,      // "krag"|"vex"|"nox" species of the face
      mercenary: false,      // set once, by the Q10 catastrophe (game/onboarding.js): employed → free agent
      factionCampaign: null, // Act I home/invade stamp {homeId,targetId,phase} (game/faction_campaign.js)

      titleOpen: false,      // world idles under the title screen (session-only; set by showTitleScreen)
      playMode: "campaign",  // "campaign" | "battle" — battle never writes campaign saves
      battle: null,          // battle session blob (game/battle_mode.js); null in campaign
      lamps: 0, asking: null, tows: [], rocks: [], rockFree: [], junk: [], junkFree: [], planets: planets, loot: [], miners: [], aliens: [],
      fields: [], nextFieldId: 1,
      onPlanet: false, nearPlanetName: null, currentPlanetName: null, planetProgress: {},
      regions: [], regionById: null, regionGrid: null, currentRegionId: null,
      outposts: [], outpostShots: [], _reclaimT: null,
      atOutpost: null, dockKind: "station", outpostDockId: null,
      enemyBases: [], junkClusters: [], _stationDebris: 0, _moonList: [],
      obstacles: [], nextObstacleId: 1,   // large non-minable terrain bodies (world/obstacles.js)
      sites: [], nextSiteId: 1,           // region landmark sites (game/sites.js)
      liveSites: [], siteBlock: ["", 0],  // armed sites near the ship; why the last shot at one was held back, until when (game/site_battle.js)
      nextRockId: 1, weaponCd: 0, weaponCds: [],
      atStation: false, docked: false, dockStationId: stations[0].id, dockTab: "loadout", warpOverlay: false,
      newFinds: [],         // stations and sites found in flight whose moment is still to come (session-only; stepNewFinds, world/rendering.js)
      markedStations: [],   // station ids flagged from the warp screen → waypoints on the galaxy map (persisted)
      won: false, tradeNetworkComplete: false,
      capturedOutpostCount: 0, maxDangerReached: 1,   // lifetime unlock stats (persisted by the save system)
      timePlayed: 0, creditsEarned: 0, _lastCredits: CONFIG.startCredits,   // lifetime clock + summed positive purse deltas (persisted)
      xp: 0, level: 1, skillPoints: 0, skills: {},   // global XP / leveling + allocated skill-tree ranks (persisted; game/skills.js)
      tradeRouteEarnings: 0, tradeRaid: null, _tradeRaidT: null,   // outpost trade lanes (earnings persisted; game/trade_routes.js)
      empireRegions: 0, empireWon: false, victoryOpen: false,   // endgame: live player-region count · won flag · pause overlay
      factionsDefeated: { vex: false, krag: false, nox: false },   // one-time collapse-narrative flags (persisted)
      exploredTiles: new Set(),
      // region ids the player has run a sensor survey on (persisted). Fog =
      // "have I been here"; this = "do I know what's here" (game/scan.js).
      scannedRegions: new Set(), scanCh: null, _scanRings: [],
      // seed ids ("r12" / "j305") of zone rocks + debris consumed for good.
      // Field stock is tracked on the field itself; this covers everything
      // seeded outside a field (world/ores.js consumeRock, world/junk.js consumeJunk).
      consumedZone: new Set(),
      npcTraders: [], pirateTargetId: null, piracyHeat: 0, piracyHeatT: 0, galaxyMapOpen: false,
      hailMode: false, relics: [], relicGate: false, hailShips: [], tradeLocks: {},
      mapZoom: 1, mapFocusX: 0, mapFocusY: 0,   // galaxy-map view: zoom + panned focus (session-only, reset on open)
      navWaypoint: null, mapSetWaypointMode: false,   // user-placed nav target ({x,y}, persisted) + the map's "arm to place" flag (session-only)
      // where the player last pressed SAVE ({x, y, kind, id, name}). Saving is
      // only allowed docked at a station/outpost or on a planet, and this is
      // both the reload spawn and the death respawn. null = never saved → home.
      savePoint: null,
      thrustPower: 0.75,
      tapFly: false,          // rocket-icon toggle: tap empty space to set a course (mobile)
      tapFlyDest: null,       // {x,y} world waypoint while tap-fly is en route
      tutorialDone: false, tutorialActive: false, tutorialStep: 0,   // first-run coach marks (done flag persisted; armed by initTutorial after loadGame)
      audioMuted: false,   // convenience: both beds + SFX off (sfxMuted && musicMuted)
      musicMuted: false,   // BGM beds (AUDIO.setBgm)
      sfxMuted: false,     // procedural one-shots + tractor + config.js sfx()
      audioMenuOpen: false,   // HUD speaker popup (session-only)
      // multi-ship: owned hulls + per-ship persistent loadouts; the active
      // ship's slots mirror the live ForgeEquipment rack (_syncActiveShipSlots)
      ships: [{ id: 1, hullKey: "vulture", name: CONFIG.hulls.vulture.name,
        slots: new Array((CONFIG.hulls.vulture.equipSlots != null
          ? CONFIG.hulls.vulture.equipSlots : CONFIG.equipSlots)).fill(null) }],
      activeShipId: 1,
      derived: null, towsCap: CONFIG.hulls.vulture.baseTows,
      cam: { x: homePos.x, y: homePos.y, zoom: CONFIG.zoom0, tz: CONFIG.zoom0 },
      _nebMods: null, _npcStations: npcStations,
    };
    ForgeWorld.setPlayer(this.state);
    // flattened moon index → world position (anchors the "moon_N" rock zones)
    for (const p of planets) for (const m of p.moons) this.state._moonList.push({ x: m.x, y: m.y });

    const rocks = this.state.rocks;
    // every station keeps a small always-on "junk" patch nearby for its local
    // mining NPCs (CONFIG.rings[0]). Hauling it is permanent — it does not refill.
    const junkRing = CONFIG.rings[0];
    for (const st of stations) for (let i = 0; i < junkRing.n; i++) rocks.push(this.makeRock(junkRing, { x: st.pos.x, y: st.pos.y }));
    const tutRock = rocks[0];
    tutRock.x = homePos.x; tutRock.y = homePos.y - 260; tutRock.vx = 0; tutRock.vy = 0;
    for (let i = 0; i < planets.length; i++) for (let k = 0; k < CONFIG.pRingRocks; k++) rocks.push(this.makeZoneRock("planet_" + i));
    this.seedJunkField();

    this.seedWorld();
    this.initEncounters(this.state);
    this.initDrones(this.state);
    this.initFleet(this.state);
    if (this.initRadio) this.initRadio(this.state);
    this.initScan(this.state);   // region survey channel + scanned-region set (game/scan.js)
    this.initContracts(this.state);
    this.initQuests(this.state);   // Phase 5: station region quests (game/quests.js)
    this.initNpcTraders(this.state);
    if (this.initHail) this.initHail(this.state);
    this.initPolitics(this.state);   // faction politics: named regions + border skirmish clock
    this.initObjectives(this.state);   // Phase 6: per-territory passive objectives (game/objectives.js)
    if (this.initFactionCampaign) this.initFactionCampaign(this.state);
    // Vulture rack: 2 guns + 3 systems. Dart kit = laser + shield + burn.
    // EMP Bomb + Web + tractor in cargo — dock to fit the "in → EMP → out" loadout.
    const _sr = (n) => ForgeItemSystem.seedRng(n);
    ForgeEquipment.equip(0, ForgeItemSystem.generateItem("laser", "normal", { ilvl: 1, rng: _sr(100) }));
    ForgeEquipment.equip(2, ForgeItemSystem.generateItem("shield_regen_module", "normal", { ilvl: 1, rng: _sr(101) }));
    ForgeEquipment.equip(3, ForgeItemSystem.generateItem("burn_drive", "normal", { ilvl: 1, rng: _sr(105) }));
    this.state.inventory.push(ForgeItemSystem.generateItem("tractor_range", "normal", { ilvl: 1, rng: _sr(104) }));
    this.state.inventory.push(ForgeItemSystem.generateItem("emp_bomb", "normal", { ilvl: 1, rng: _sr(106) }));
    this.state.inventory.push(ForgeItemSystem.generateItem("stasis_web", "normal", { ilvl: 1, rng: _sr(107) }));
    this._nextShipId = 2;
    this._syncActiveShipSlots();
    this.recomputeDerived();
    this.state.fuel = this.state.fuelMax;
    this._exploreTilesAround(this.state.x, this.state.y);
    if (!HEADLESS && typeof localStorage !== "undefined") {
      const tp = parseFloat(localStorage.getItem("sh_thrustPower"));
      if (tp >= 0.25 && tp <= 1) this.state.thrustPower = tp;
      // Prefer tap-fly on touch-ish devices; still honor an explicit user choice.
      const savedFly = localStorage.getItem("sh_tapFly");
      if (savedFly === "1") this.state.tapFly = true;
      else if (savedFly === "0") this.state.tapFly = false;
      else if (typeof navigator !== "undefined" && (navigator.maxTouchPoints > 0 || "ontouchstart" in globalThis))
        this.state.tapFly = true;
    }
    toasts.length = 0;
  },

  // ── fog of war: tile-based exploration ──
  _tileKey(wx, wy) {
    const t = CONFIG.FOG_TILE;
    // Must match _exploreTilesAround (Math.floor). `| 0` truncates toward zero
    // and desyncs the entire negative-x/y half of the chart.
    return Math.floor(wx / t) + "," + Math.floor(wy / t);
  },
  // Reveal a BUBBLE, not a block. The old 3×3-of-2000u box cleared 6000u a step
  // — wider than the screen at any zoom you actually fly at, so the frontier was
  // never on screen and nothing ever felt uncharted. Now the lattice is fine and
  // only tiles whose centre falls inside CONFIG.fogRevealR light up.
  _exploreTilesAround(wx, wy) {
    const s = this.state, t = CONFIG.FOG_TILE, R = CONFIG.fogRevealR, R2 = R * R;
    const span = Math.ceil(R / t);
    const tx = Math.floor(wx / t), ty = Math.floor(wy / t);
    // which cells round this tile are known to be lit already: their keys need not be written again in every frame
    const lit = this._lit || (this._lit = { set: null, tx: 0, ty: 0, cells: new Uint8Array((2 * span + 1) ** 2) });
    if (lit.set !== s.exploredTiles || lit.tx !== tx || lit.ty !== ty) { lit.set = s.exploredTiles; lit.tx = tx; lit.ty = ty; lit.cells.fill(0); }
    for (let dx = -span, i = 0; dx <= span; dx++) for (let dy = -span; dy <= span; dy++, i++) {
      if (lit.cells[i]) continue;
      const cxw = (tx + dx) * t + t / 2 - wx, cyw = (ty + dy) * t + t / 2 - wy;
      if (cxw * cxw + cyw * cyw > R2 && (dx || dy)) continue;   // never leave the ship standing on fog
      lit.cells[i] = 1; s.exploredTiles.add((tx + dx) + "," + (ty + dy));
    }
  },
  isTileExplored(wx, wy) {
    return this.state.exploredTiles.has(this._tileKey(wx, wy));
  },

  seedWorld() {
    const s = this.state, nebs = ForgeWorld.getNebulas(), facs = CONFIG.factions;
    // rich ore inside the six ForgeWorld nebulas (zone-tagged; consumed for good)
    for (let ni = 0; ni < nebs.length; ni++)
      for (let k = 0; k < CONFIG.nebulaOre; k++) s.rocks.push(this.makeZoneRock("nebula_" + ni));
    this.seedSquads();          // the packs of the map (game/encounters.js), by a random row of their own
    // From here on the world is drawn as it always was behind the packs of 1.0: saves know outposts, sites and fields by number.
    setSeed(89082880);
    for (const st of ForgeWorld.getStations()) { const ms = ForgeNPC.spawnMiners({ id: st.id, x: st.pos.x, y: st.pos.y }); for (const m of ms) s.miners.push(m); }
    this.seedStationDebris();
    s.enemyBases = this.makeEnemyBases();
    this.seedRegions();         // static sector grid → every region gets ≥1 streaming field
    this.seedOutposts();        // organic faction outposts (~1 per 5 regions)
    this.rebuildPoliticalGeometry();  // merge station+outpost constellations
    this.seedSites();           // region landmark sites (after outposts → exclusion, before obstacles → clearance)
    this.seedObstacles();       // large non-minable terrain bodies (after outposts → clearance)
    this.seedExtraNebulas();    // after alien seeding so extras don't multiply squads
    // Stamp every SEEDED (non-field) rock and junk piece with its seed index.
    // World gen is deterministic, so this index is a stable identity across
    // reloads — which is how the save records that a specific zone rock or
    // debris floater is gone for good. Must run before any field activates,
    // since field entities reuse these slots and must NOT be stamped.
    for (let i = 0; i < s.rocks.length; i++) if (s.rocks[i].active) s.rocks[i].sIdx = i;
    for (let i = 0; i < s.junk.length; i++) if (s.junk[i].active) s.junk[i].sIdx = i;
    this.updateRegions();       // set the ship's starting region
    this.tickFields(0);         // activate whatever fields already surround the ship's start
  },

  // World Density Pass: 8–12 extra game-side nebula clouds pushed into
  // ForgeWorld's live nebula array (2–3 per orbital zone; belt clouds larger +
  // flagged dense for a thicker render). Extras get full nebula behavior
  // (drag/scan/tier modifiers, enter/exit toasts) but no alien/ore seeding.
  seedExtraNebulas() {
    const nebs = ForgeWorld.getNebulas(), colors = ["cyan", "purple", "orange"];
    for (const z of CONFIG.extraNebulaZones) {
      const n = z.nMin + ((rnd() * (z.nMax - z.nMin + 1)) | 0);
      for (let k = 0; k < n; k++) {
        const radius = z.sizeMin + rnd() * (z.sizeMax - z.sizeMin);
        let pos = null;
        for (const clear of [1200, 400]) {   // strict pass, then relaxed
          for (let t = 0; t < 40 && !pos; t++) {
            const a = rnd() * TAU, d = z.rMin + rnd() * (z.rMax - z.rMin);
            const p = { x: Math.cos(a) * d, y: Math.sin(a) * d };
            if (this._stationClear(p.x, p.y, radius + clear)) pos = p;
          }
          if (pos) break;
        }
        if (!pos) continue;
        nebs.push({ id: nebs.length, pos, radius,
          color: colors[(rnd() * colors.length) | 0], extra: true, dense: z.dense });
      }
    }
  },

  update(dt) {
    const s = this.state;
    if (s.titleOpen) { AUDIO.setBgm(null); return; }     // boot menu up — the sim (and its clocks) wait for NEW GAME / LOAD GAME
    if (s.victoryOpen) { AUDIO.setBgm(null); return; }   // EMPIRE ESTABLISHED — world frozen under the victory overlay
    if (s.asking) return;                                // one of three to choose (game/sectors.js)
    if (s.newRun) { this.armPlanetHint(); this.stampNewRun(); }
    // Menu-exit clicks are TOP priority — consumed before any warp/overlay
    // early-return below can starve them. (Launch ▸ / Escape only set this flag;
    // if an early return fires first the tap silently does nothing and the
    // player is stuck in the menu. On-planet the surface engine owns the flag.)
    if (input.closeMenu && !s.onPlanet) {
      input.closeMenu = false;
      if (s.galaxyMapOpen) this.closeGalaxyMap(); else if (s.docked) this.closeDock();
    }
    const inBattle = s.playMode === "battle";
    if (input.warpToggle) {
      input.warpToggle = false;
      if (!inBattle) { if (!s.warpOverlay) this.openWarpOverlay(); else this._closeWarpOverlay(); }
    }
    if (input.mapToggle && !s.onPlanet) {
      input.mapToggle = false;
      if (!inBattle) this.toggleGalaxyMap();
    }
    if (input.radioToggle) { input.radioToggle = false; if (!inBattle && this.toggleRadio) this.toggleRadio(); }
    if (input.radioCycle) { input.radioCycle = false; if (!inBattle && this.cycleRadioChannel) this.cycleRadioChannel(1); }
    if (input.deepScan) { input.deepScan = false; this.startRegionScan(); }   // K / SURVEY → region sensor sweep
    if (!inBattle) s.timePlayed += dt;   // lifetime clock — frozen in battle (session clone)
    if (s.credits > s._lastCredits) { s.creditsEarned += s.credits - s._lastCredits;   // lifetime earnings = summed positive purse deltas (spends ignored)
      AUDIO.play("credits"); }   // any purse gain chimes (sell, salvage, trade run, spoils)
    s._lastCredits = s.credits;
    this.updateAudio(dt);   // hit/tractor/low-shield watches — runs docked too so the hum can stop
    if (!inBattle) {
      this.updateDrones(dt);   // Phase 3: trade drones keep flying while docked/warping
      this.updateNpcTraders(dt, s);   // Phase 6: convoys + ambient piracy keep running too
      if (s.playMode !== "battle") this.updateTradeRoutes(dt); // campaign freighter loops only
      this.updateTradeRaids(dt);      // …and pirates keep scheming against them
      this.updatePolitics(s, dt);     // faction politics: borders keep shifting while docked too
      this.updateTutorial(s);         // first-run coach marks: tip 1 auto-advances on movement
    }

    // ── planet surface mode ────────────────────────────────────────────────────
    // When on a planet surface, the planet engine handles the whole update and we
    // return early.  Space systems (drones, traders, politics) already ticked above
    // at full speed — the "time dilation" effect is that the rest of the space game
    // (flight, aliens, enemy bases, rocks) is frozen while the player is on-surface.
    if (s.onPlanet) { OVERWORLD.tick(dt, s); stepToasts(dt); return; }
    // ── planet / moon proximity detection (space side) ─────────────────────────
    // Landable bodies: the worlds OVERWORLD has a map for, OR named moons with landKey
    // (e.g. Mira's moon "Selene" → moon base surface).
    // Proximity is announced on the radio (not a bottom HUD bar) so it never
    // covers the quest tracker.
    const prevNear = s.nearBodyLabel || null;
    s.nearPlanetName = null;
    s.nearLandKey = null;
    s.nearBodyLabel = null;
    s._nearLandDist = 1e9;
    // Closest landable wins — Mira's r*2.5 bubble used to swallow Selene so
    // flying the moon still offered LAND MIRA. Moons are tiny; pick by range.
    let bestD = 1e9;
    for (const p of s.planets) {
      if (OVERWORLD.handles(p.name)) {
        const d = Math.hypot(s.x - p.x, s.y - p.y);
        if (d < p.r * 2.5 && d < bestD) {
          bestD = d;
          s.nearPlanetName = p.name;
          s.nearLandKey = String(p.name).toLowerCase();
          s.nearBodyLabel = p.name;
        }
      }
      for (const m of (p.moons || [])) {
        if (!m.landKey) continue;
        const d = Math.hypot(s.x - m.x, s.y - m.y);
        const r = Math.max(m.r * 4.2, 320);
        if (d < r && d < bestD) {
          bestD = d;
          s.nearPlanetName = m.name;
          s.nearLandKey = m.landKey;
          s.nearBodyLabel = m.name + " (" + p.name + " moon)";
        }
      }
    }
    s._nearLandDist = s.nearLandKey ? bestD : 1e9;
    if (s.nearBodyLabel && s.nearBodyLabel !== prevNear) {
      this.radioSayCd("near_" + s.nearBodyLabel, "local",
        "Local net — near " + s.nearBodyLabel + (this.namesKeys() ? ". [L] to land." : ". Tap LAND to set down."),
        "#57d1c9", 12);
    }
    // Landing while BERTHED is forbidden: it left s.docked true on the surface,
    // where OVERWORLD.tick swallows every menu input — the dock overlay stayed up
    // over the planet and Launch/Escape were dead (hard player lockout).
    if (s.nearLandKey && input.landEdge && !s.docked) {
      input.landEdge = false;
      OVERWORLD.land(s, s.nearLandKey);
      return;
    }
    input.landEdge = false;

    if (s.warpOverlay) {
      const w = ForgeWorld.tickWarp(dt);
      if (w && w.arrived) this._closeWarpOverlay();   // tunnel done → drop the overlay so play resumes (was frozen: needed a full reload)
      stepToasts(dt); return;
    }

    // Dock / overlays cancel an in-flight tap-fly course (ship is no longer free-flying)
    if (s.docked || s.onPlanet || s.galaxyMapOpen || s.warpOverlay) {
      if (s.tapFlyDest) s.tapFlyDest = null;
    }
    if (input.dock && !STATION_ROOM.here(s)) { input.dock = false;   // in a room it is the key that uses what is near
      if (!s.docked) {
        if (s.atStation) this.openDock(s.dockStationId);
        else if (s.atOutpost) this.openOutpostDock(s.atOutpost);   // owned platform → gear/store/fortify
      }
    }
    // (input.closeMenu is consumed at the very top of update — never here, so a
    // warp/planet early-return can't starve an exit tap.)
    // Phase 6: the open map pauses pilot input (no thrust / taps / tractor /
    // skills / fire) while the world keeps ticking underneath.
    if (s.galaxyMapOpen) {
      input.ax = input.ay = 0;
      input.tractorEdge = false; input.pickX = input.pickY = null; input.skillTap = null;
    }
    if (s.docked) {
      if (input.refuel) { input.refuel = false; this.refuel(); }
      s.hp.shield = Math.min(s.hp.shieldMax, s.hp.shield + CONFIG.dockHeal * 3 * dt);
      s.hp.armor = Math.min(s.hp.armorMax, s.hp.armor + CONFIG.dockHeal * 1.5 * dt);
      s.hp.hull = Math.min(s.hp.hullMax, s.hp.hull + CONFIG.dockHeal * 2 * dt);
      // Battle: keep match clock + menu-gank alive while the player is in loadout/hangar
      if (inBattle && this.updateBattleMatch) this.updateBattleMatch(dt);
      if (STATION_ROOM.here(s)) STATION_ROOM.tick(dt, s);
      ForgeWorld.tickWarp(dt); stepToasts(dt); return;
    }

    if (input.refuel) { input.refuel = false; if (s.atStation) this.refuel(); }
    if (input.toggleMode) { input.toggleMode = false; s.mode = s.mode === "constant" ? "burst" : "constant";
      s.holdT = 0; s.charge = 0; s.thrusting = false; toast(s.mode === "constant" ? "engine: CONSTANT" : "engine: BURST"); sfx("buy"); }
    if (input.returnToBase) {
      input.returnToBase = false;
      if (inBattle) {
        // No "return home" in battle — fight until kill or zone/timer. B is a
        // campaign convenience, not a mid-match escape.
        if (this.isBattleMatch && this.isBattleMatch())
          toast("no home berth — fight until one pilot falls", "#ffd27a", 2);
        else
          toast("exit from the battle menu", "#ffd27a", 2);
        if (typeof sfx === "function") sfx("warn");
      } else {
        const home = this.homeStationObj();
        s.x = home.pos.x; s.y = home.pos.y; s.vx = 0; s.vy = 0; s.holdT = 0; s.charge = 0; s.thrusting = false; toast("↩ RETURNED HOME"); sfx("grab");
      }
    }
    if (input.zoomEdge) { this.applyZoom(input.zoomEdge); input.zoomEdge = 0; }

    s.t += dt;
    this.tickCamera(dt);
    stepParticles(dt); stepToasts(dt);
    if (s.dead) {
      if (inBattle && this.isBattleMatch && this.isBattleMatch()) this.endBattleMatch("death");
      return;
    }

    // Campaign: recompute every frame. Battle: throttle — fit rarely changes mid-fight
    // and full recompute was a measurable cost on control maps.
    if (!inBattle) this.recomputeDerived();
    else if (!s.derived || (s._battleDerCd = (s._battleDerCd || 0) - dt) <= 0) {
      s._battleDerCd = 0.4;
      this.recomputeDerived();
    }

    // engine + nebula-modified drag + gravity
    // Battle AI-pilot sims: movement is owned by updateBattleDuel — skip engine
    // so P1 doesn't get a free extra thrust stack vs P2.
    const aiPilotP1 = inBattle && s.battle && s.battle.aiPilotP1;
    let towing = false;
    if (!aiPilotP1) {
      towing = this.tickEngine(dt);
      const mods = ForgeWorld.getNebulaModifiers({ x: s.x, y: s.y }); s._nebMods = mods;
      // fuelOut: heavier drag so a dry ship bleeds speed and can't coast to safety
      let dragBase = towing ? mods.dragTowing : mods.dragFree;
      if (s.fuelOut && CONFIG.fuelOutDrag) dragBase = Math.min(dragBase, CONFIG.fuelOutDrag);
      const drag = Math.pow(dragBase, dt * 60);
      s.vx *= drag; s.vy *= drag;
      if (!inBattle) this.applyGravity(dt);
      s.x += s.vx * dt; s.y += s.vy * dt;
      if (this.clampBattleBounds) this.clampBattleBounds();
    } else {
      // still expose nebula mods for HUD/consistency
      s._nebMods = ForgeWorld.getNebulaModifiers({ x: s.x, y: s.y });
    }

    // AI duel sims: fuel/health regen is owned by _battlePilotTick for both sides
    // so P1 doesn't get a free tickHealth stack P2 lacks.
    if (!(inBattle && s.battle && s.battle.aiPilotP1)) {
      this.tickFuel(dt);
      this.tickHealth(dt);
    }

    if (input.tractorEdge) { input.tractorEdge = false;
      const g = this.nearestGrabbable(s.derived.tractorRange);
      if (g && s.tows.length < s.towsCap) this.grabTow(g.arr, g.i);
      else if (s.tows.length) this.dropAllTows();
      else toast("no target in beam range");
    }
    if (input.pickX != null) { this.resolveTap(input.pickX, input.pickY); input.pickX = input.pickY = null; }

    this.updateRegions();  // track the ship's current region (Region Event Manager)
    // Campaign mining stream — skip in battle (arena rocks are static scenery)
    if (!inBattle) this.tickFields(dt);
    for (let i = 0; i < s.rocks.length; i++) {
      const r = s.rocks[i]; if (!r || r.active === false) continue;
      // Battle clutter is frozen in place (still collides / drawable)
      if (inBattle && r.battle) {
        if (r.hitFlash > 0) r.hitFlash = Math.max(0, r.hitFlash - dt);
        continue;
      }
      r.rot += (r.spinV || 0) * dt; r.x += (r.vx || 0) * dt; r.y += (r.vy || 0) * dt;
      if (r.hitFlash > 0) r.hitFlash = Math.max(0, r.hitFlash - dt);
    }
    for (const j of s.junk) {
      if (!j || j.active === false) continue;
      if (inBattle && j.battle) { j.rot += (j.spinV || 0) * dt * 0.25; continue; }
      j.x += (j.vx || 0) * dt; j.y += (j.vy || 0) * dt; j.rot += (j.spinV || 0) * dt;
    }
    this.tickTows(dt);

    if (input.skillTap != null) { this.toggleSkill(input.skillTap); input.skillTap = null; }
    this.tickSkills(dt);
    this.updateLock(dt);
    // Battle AI-pilot sims drive fire through updateBattleDuel — skip normal
    // auto-fire so P1 doesn't double-spend fuel/cooldowns vs P2.
    const aiP1 = s.playMode === "battle" && s.battle && s.battle.aiPilotP1;
    if (!s.galaxyMapOpen) {
      if (!aiP1) this.tryFireWeapon(dt);
      if (s.playMode !== "battle") this.updatePiracy(dt);
    } else s.weaponCd = Math.max(0, (s.weaponCd || 0) - dt * 1000);
    ForgeCombat.updateProjectiles(dt);
    // Missile impact mutates the shared drone combat shell — push back to flat pools
    if (this.syncP2DroneCombatShells) this.syncP2DroneCombatShells();
    this.updateAliens(dt);
    this.updateFleet(dt);   // Phase 5: formation following + drone combat AI
    if (!inBattle) this.updateEnemyBases(dt);
    this.updateOutposts(dt);
    // Per-network reinforce queues (campaign + battle): undock drains into berths
    if (typeof this.updateNetworkReinforcements === "function"
        && !(typeof this.isBattleControl === "function" && this.isBattleControl()))
      this.updateNetworkReinforcements(dt);
    // Sites: full sim in campaign; battle only when near a site
    if (!inBattle) this.updateSites(dt);
    else if (s.sites && s.sites.length) {
      let nearSite = false;
      const sx = s.x, sy = s.y;
      for (let i = 0; i < s.sites.length; i++) {
        const t = s.sites[i]; if (!t) continue;
        const dx = t.x - sx, dy = t.y - sy;
        if (dx * dx + dy * dy < 4.5e6) { nearSite = true; break; }
      }
      if (nearSite) this.updateSites(dt);
    }
    if (this.updateBattleMatch) this.updateBattleMatch(dt); // includes P1/P2 duel AI
    // Outpost laser flashes: damage already applied on fire; just age the beam.
    if (s.outpostShots) {
      for (let i = s.outpostShots.length - 1; i >= 0; i--) {
        const sh = s.outpostShots[i];
        if (sh.type === "laser") {
          sh.life -= dt * 1000;
          if (sh.life <= 0) s.outpostShots.splice(i, 1);
          continue;
        }
        // Legacy ball projectiles (old saves / stray) — still resolve
        sh.x += (sh.vx || 0) * dt; sh.y += (sh.vy || 0) * dt;
        sh.life -= dt * 1000;
        if (sh.life <= 0) { s.outpostShots.splice(i, 1); continue; }
        if (sh.friendly) {
          for (const al of s.aliens) {
            if (al.state === "DEAD" || al.hp.hull <= 0) continue;
            if (Math.hypot(al.x - sh.x, al.y - sh.y) < (al.r || 15) + 4) {
              ForgeCombat.applyDamage(al, sh.dmg, sh.dmg, sh.dmg);
              burst(al.x, al.y, "#ffd24a", 4);
              s.outpostShots.splice(i, 1);
              break;
            }
          }
          continue;
        }
        if (Math.hypot(s.x - sh.x, s.y - sh.y) < CONFIG.shipR + 4 && s.invuln <= 0) {
          this.damageShip(sh.dmg);
          s.outpostShots.splice(i, 1);
        }
      }
    }
    if (!inBattle) {
      ForgeNPC.updateMiners(s.miners, s.rocks, dt);
      ForgeNPC.updateStationTurrets(s._npcStations, { x: s.x, y: s.y, hp: s.hp }, dt);
    }
    if (s.hp.hull <= 0 && !s.dead) this.onShipDestroyed();
    this.updateLoot(dt);
    if (!inBattle) {
      this.updateEncounters(dt, s);
      this.updateContracts(dt);   // Phase 4: escort convoys + defense raid waves
      this.updateQuests(dt);      // Phase 5: quest objectives + active-quest waypoint/boost
      this.updateObjectives(dt);  // Phase 6: territory objectives
    }
    if (this.updateHail) this.updateHail(dt);
    if (this.updateRadio) this.updateRadio(dt);   // cockpit radio channels (game/radio.js)
    if (this.updateCritChat) this.updateCritChat(dt);  // lower-left critical alerts
    this.updateRegionScan(dt);  // region sensor survey + echo rings (game/scan.js)
    if (!inBattle) {
      for (let i = 0; i < s.rocks.length; i++) { const r = s.rocks[i]; if (!r.active || !r.mined) continue;
        r.mined = false; r.towedBy = null;
        this.consumeRock(i); }

      const discEvents = ForgeWorld.updateDiscovery({ x: s.x, y: s.y });
      for (const ev of discEvents) if (ev.type === "discover" && ev.station) {
        ev.station.warpActive = true;
        if (ev.station.id !== s.homeStationId) { const f = TITLE_FACTIONS.find(f => f.key === ev.station.faction); s.newFinds.push({ of: ev.station, at: ev.station.pos, npc: ev.station.id, name: ev.station.name, sub: f.name, colour: f.color, lines: [], time: 3.4, from: null }); }   // world/rendering.js shows it; a home port is no find
        const mi = s.markedStations ? s.markedStations.indexOf(ev.station.id) : -1;
        if (mi >= 0) s.markedStations.splice(mi, 1);
        if (this.radioSay)
          this.radioSay("local", "⌘ WARP UNLOCKED — " + ev.station.name, "#8fd0ff");
        else toast("⌘ WARP UNLOCKED — " + ev.station.name, "#8fd0ff");
        this.checkWin();
      }
    }
    this._exploreTilesAround(s.x, s.y);

    // collisions — neighborhood of the ship only. Battle rocks are static scenery:
    // skip rock–rock pair pass (big win on iOS with belt clusters).
    const nearRocks = this._nearRocks || (this._nearRocks = []), nearR2 = (inBattle ? 900 * 900 : CONFIG.collNear * CONFIG.collNear);
    let nearN = 0;
    for (let i = 0; i < s.rocks.length; i++) {
      const r = s.rocks[i]; if (!r || r.active === false) continue;
      const ndx = r.x - s.x, ndy = r.y - s.y;
      if (ndx * ndx + ndy * ndy < nearR2) nearRocks[nearN++] = i;
    }
    nearRocks.length = nearN;
    const sMass = this.shipMass(), ramK = this.shipRamMult(2);
    for (let k = 0; k < nearRocks.length; k++) {
      const i = nearRocks[k];
      if (this.isTowed("rocks", i)) continue;
      const r = s.rocks[i];
      if (this.circleHit(s, CONFIG.shipR, sMass, r, r.size * 20, r.mass) && s.invuln <= 0 && !s.atStation) {
        const dmg = (5 + r.mass * 3) * ramK;
        if (dmg >= 1) this.damageShip(dmg);
      }
    }
    // Junk: only near ship in battle (full scan is fine for small counts)
    const junkR2 = inBattle ? 500 * 500 : 1e15;
    for (let i = 0; i < s.junk.length; i++) {
      const j = s.junk[i]; if (!j || j.active === false || this.isTowed("junk", i)) continue;
      if (inBattle) {
        const jdx = j.x - s.x, jdy = j.y - s.y;
        if (jdx * jdx + jdy * jdy > junkR2) continue;
      }
      if (this.circleHit(s, CONFIG.shipR, sMass, j, j.r, CONFIG.junkMass) && s.invuln <= 0 && !s.atStation && sMass < 5)
        this.damageShip(1);
    }
    if (!inBattle) this.rockPairPass(nearRocks);
    this.updateObstacles(dt);

    // nav waypoint reached → clear it (and its HUD arrow)
    if (s.navWaypoint && Math.hypot(s.x - s.navWaypoint.x, s.y - s.navWaypoint.y) < 240) {
      s.navWaypoint = null; toast("◎ waypoint reached", "#7fdfff"); sfx("grab"); this.saveGame();
    }

    // at-station: auto-bank haul + slow repair + emergency rations
    const near = this.nearestStationInfo();
    // atStation: inside hard dock ring (can open berth / refuel).
    // stationUI: same ring as WARP so DOCK/FUEL/WARP appear together.
    const actionR = (CONFIG.stationActionR != null) ? CONFIG.stationActionR : 200;
    s.atStation = !!(near.station && near.station.discovered && near.dist < CONFIG.dockR);
    s.stationUI = !!(near.station && near.station.discovered && near.dist < actionR)
      || !!s.atStation || !!s.docked;
    STATION_ROOM.approach(s, near.station, near.dist);
    if (s.atStation) {
      s.dockStationId = near.station.id;
      if (s.tows.length) { const got = this.depositTows(); if (got.ore || got.mods) { toast(`stored +${got.ore} ore, +${got.mods} salvage`); sfx("sell"); } }
      s.hp.hull = Math.min(s.hp.hullMax, s.hp.hull + CONFIG.dockHeal * dt);
      s.hp.armor = Math.min(s.hp.armorMax, s.hp.armor + CONFIG.dockHeal * 0.5 * dt);
      if (s.fuel < 20 && s.credits < 5 && !s.rationsGiven) { s.fuel = Math.min(s.fuelMax, s.fuel + CONFIG.rationFuel); s.fuelOut = false; s.rationsGiven = true; toast("station charity: rations"); sfx("buy"); }
    } else s.rationsGiven = false;
  },

  draw(g) {
    if (HEADLESS) return;
    const s = this.state;
    const inBattle = s.playMode === "battle";
    // DOM sync: only while docked / title overlays — undocked battle was paying
    // full panel walk every frame (expensive on iOS WebKit).
    // One trailing sweep after ANY undock: story beats (mercenary restart,
    // quest relocations) set s.docked = false directly without closeDock, and
    // with the sync walk gated off while undocked the open panel stayed
    // fullscreen forever — a dead menu eating every tap over the live game.
    if (this._wasDocked && !s.docked && this._syncAllDockDOM) this._syncAllDockDOM();
    this._wasDocked = s.docked;
    if (s.docked || s.titleOpen || s.victoryOpen) {
      this.syncLoadoutDOM();
      this.syncDroneDOM();
      this.syncContractsDOM();
      this.syncFleetDOM();
      this.syncStoreDOM();
      this.syncWarpDOM();
      this.syncShipsDOM();
      this.syncSkillsDOM();
      this.syncFortifyDOM();
      if (this.syncBattleDOM) this.syncBattleDOM();
      this.syncVictoryDOM();
      this.syncTutorialDOM();
    } else if (this.syncBattleDOM && inBattle) {
      // result/hub panel only
      this.syncBattleDOM();
    } else if (!inBattle) {
      // campaign flight: light sync (tutorial / victory only)
      this.syncVictoryDOM();
      this.syncTutorialDOM();
    }
    if (s.warpOverlay) { ForgeWorld.drawWarpUI(this._ctx, { width: CONFIG.W, height: CONFIG.H }); return; }
    if (s.onPlanet) { FLIGHT.rest(); OVERWORLD.draw(g, s); return; }
    if (STATION_ROOM.here(s)) { FLIGHT.rest(); STATION_ROOM.draw(g, s); return; }
    if (s.docked) {
      g.fillStyle = "#070a12"; g.fillRect(0, 0, CONFIG.W, CONFIG.H);
      return;
    }
    this.drawWorld(g);
    if (this.drawBattleBounds) this.drawBattleBounds(g);
    if (this.drawBattleP2) this.drawBattleP2(g);
    if (!inBattle) this.drawDronesWorld(g);      // trade drones — campaign only
    if (!inBattle) this.drawTradeRoutesWorld(g);
    if (!inBattle && this.drawConvoyLanesWorld) this.drawConvoyLanesWorld(g);
    if (!inBattle && this.drawHailShipsWorld) this.drawHailShipsWorld(g);
    if (!inBattle && this.drawHailTalkWorld) this.drawHailTalkWorld(g);
    if (this.drawBattleControlLanes) this.drawBattleControlLanes(g);
    this.drawDrones(g);
    if (!inBattle) {
      this.drawTradersWorld(g);
      this.drawEncounterMarkers(g);
      this.drawContractWorld(g);
      this.drawQuestWorld(g);
      if (this.drawTutorObjectives) this.drawTutorObjectives(g);
      if (this.drawTutorWing) this.drawTutorWing(g);
    }
    if (this.drawSiteLoot) this.drawSiteLoot(g);
    this.drawCores(g);
    this.drawScanWorld(g);
    if (!inBattle && this.drawSurveyPOIs) this.drawSurveyPOIs(g);
    ForgeHUD.drawHUD(this.buildHudState());
    this.drawSiteLine(g);
    if (!inBattle) this.drawXpBar(g);
    if (!inBattle) {
      this.drawEncounterIcons(g);
      this.drawEnemyBasesMinimap(g);
      this.drawDronesMinimap(g);
      this.drawTradersMinimap(g);
      this.drawContractMinimap(g);
    }
    this.drawFleetMinimap(g);
    this.drawObstaclesMinimap(g);
    if (!inBattle) {
      this.drawTradeMarkers(g);
      this.drawWaypointHUD(g);
    }
    this.drawControls(g);
    WRIST.draw(g);
    this.drawScanHUD(g);
    if (!inBattle) this.drawSecBadge(g);
    this.drawShipBadge(g);
    if (this.drawBattleHUD) this.drawBattleHUD(g);
    if (!inBattle) {
      this.drawMercBadge(g);
      this.drawContractHUD(g);
      this.drawQuestHUD(g);
      if (this.drawWingChatHUD) this.drawWingChatHUD(g);
      if (this.drawHailChatHUD) this.drawHailChatHUD(g);
      if (this.drawHailTalkHUD) this.drawHailTalkHUD(g);
      if (this.drawRelicPickupHUD) this.drawRelicPickupHUD(g);
      this.drawTraderAlert(g);
      if (this.drawPiracyHeat) this.drawPiracyHeat(g);
      this.drawTradeRouteAlert(g);
      if (s.tradeNetworkComplete) {
        g.fillStyle = "rgba(5,7,13,.62)"; g.fillRect(0, CONFIG.H / 2 - 46, CONFIG.W, 66);
        g.fillStyle = "#ffd27a"; g.font = "bold 16px monospace"; g.textAlign = "center";
        g.fillText("★ TRADE NETWORK COMPLETE ★", CONFIG.W / 2, CONFIG.H / 2 - 18);
        g.font = "11px monospace"; g.fillStyle = "#e8edf4";
        g.fillText(`${s.credits}cr banked · game continues`, CONFIG.W / 2, CONFIG.H / 2 + 4);
        g.textAlign = "left";
      }
      if (s.galaxyMapOpen) this.drawGalaxyMap(g);
    }
    if (this.drawCritChatHUD) this.drawCritChatHUD(g);
    // Radio draws in BOTH modes — updateRadio already runs in battle, and the
    // contact list bottom-anchors above this card, so suppressing it here left
    // a dead gap in the battle HUD and made the two modes look different.
    if (this.drawRadioHUD) this.drawRadioHUD(g);
    if (s.flash > 0) {
      g.fillStyle = `rgba(255,60,60,${(s.flash / CONFIG.flashT) * 0.32})`;
      g.fillRect(0, 0, CONFIG.W, CONFIG.H);
    }
  },

  // dock tab bar (game-owned chrome over the Forge overlays)
  dockTabs() {
    const w = 39, h = 30, y = 8, gap = 2;   // 7 tabs + launch fit the 390 canvas
    const t = (i) => ({ x: 8 + (w + gap) * i, y, w, h });
    return { loadout: t(0), store: t(1), warp: t(2), ships: t(3), drones: t(4), fleet: t(5), contracts: t(6),
             launch: { x: CONFIG.W - 88, y, w: 80, h } };
  },
  _dockTabDefs: [
    ["loadout", "⚙ FIT"], ["store", "☰ STORE"], ["warp", "⌘ WARP"], ["ships", "⛭ SHIPS"],
    ["drones", "◈ HANGAR"], ["fleet", "▲ FLEET"], ["contracts", "✦ JOBS"],
  ],
  hitDockTabs(x, y) {
    const tb = this.dockTabs(), hit = r => x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h;
    for (const [key] of this._dockTabDefs) if (hit(tb[key])) { this.setDockTab(key); return true; }
    if (hit(tb.launch)) { input.closeMenu = true; return true; }
    return false;
  },

  getState() {
    const s = this.state, sk = ForgeEquipment.getSkillState(), eq = ForgeEquipment.getEquipped();
    const fitted = eq.slots.filter(Boolean).length;
    return {
      credits: s.credits, fuel: +s.fuel.toFixed(1),
      shield: +s.hp.shield.toFixed(1), armor: +s.hp.armor.toFixed(1), hull: +s.hp.hull.toFixed(1),
      dead: s.dead, tows: s.tows.length, charge: +s.charge.toFixed(2), dist: Math.hypot(s.x, s.y) | 0,
      atStation: s.atStation, docked: s.docked, tradeNetworkComplete: s.tradeNetworkComplete, zoom: +s.cam.zoom.toFixed(2), mode: s.mode,
      oreTypes: Object.keys(s.ore).length, inventory: s.inventory.length, equipped: fitted, skills: sk.filter(x => x.item).length,
      aliens: s.aliens.length, miners: s.miners.length, loot: s.loot.length, encounters: s.encounters.length,
      enemyBases: s.enemyBases.filter(b => !b.destroyed).length,
      drones: s.drones.length, refinedBars: { ...s.refinedBars },
      fleet: s.playerFleet.length, escorts: this.escorts(s).length,
      ships: s.ships.length, activeShip: s.activeShipId,
      contracts: s.contracts.length,
      npcTraders: s.npcTraders.length, galaxyMapOpen: s.galaxyMapOpen,
      empireRegions: s.empireRegions, empireWon: s.empireWon, victoryOpen: s.victoryOpen, timePlayed: +s.timePlayed.toFixed(1),
      tutorialDone: !!s.tutorialDone, tutorialStep: s.tutorialActive ? s.tutorialStep : -1,
      lock: ForgeCombat.getLock().status, locked: ForgeCombat.isLocked(),
      discovered: ForgeWorld.getState().discovered, gated: ForgeWorld.getState().active,
      rocks: s.rocks.length, junk: s.junk.length, planets: s.planets.length, projectiles: ForgeCombat.getProjectiles().length,
      derived: { ...s.derived }, t: +s.t.toFixed(2),
    };
  },
  probe() { const s = this.state; return { fuel: s.fuel, hp: s.hp, x: s.x, y: s.y, vx: s.vx, vy: s.vy, charge: s.charge }; },

  selfTest() {
    const step = () => this.update(1 / 60);
    const FORGE = { ForgeItemSystem, ForgeEquipment, ForgeHUD, ForgeWorld, ForgeStore, ForgeCombat, ForgeFaction, ForgeNPC };
    this._selfTesting = true;   // disarm saveGame — the suite must never clobber a real save
    this.wireUI(null, null);
    this.init(); let s = this.state;

    // ===== 0) all 9 Forge module globals present + each own selfTest GREEN =====
    // faction/npc selfTests fire through ForgeCombat (85% hit on Math.random) —
    // seed a deterministic hitting rng so their turret/AI damage checks are stable.
    for (const k of Object.keys(FORGE)) {
      if (!FORGE[k] || typeof FORGE[k].selfTest !== "function") throw new Error("missing Forge global: " + k);
      if (k === "ForgeFaction" || k === "ForgeNPC") ForgeCombat.initCombat({ rng: () => 0.1 });
      const f = FORGE[k].selfTest();
      if (!Array.isArray(f) || f.length) throw new Error(k + ".selfTest: " + JSON.stringify(f));
    }
    ForgeCombat.initCombat();
    this.init(); s = this.state;   // re-init after Forge selfTests reset module state

    // ===== world composition: static sector grid + streaming fields =====
    const homeObj = this.homeStationObj();
    // tutorial rock (a legacy home-ring rock) is still eagerly seeded at home
    if (s.rocks[0].type !== "junk" || Math.abs(s.rocks[0].y - (homeObj.pos.y - 260)) > 1) throw new Error("tutorial rock missing");
    const fieldsOf = (k) => s.fields.filter(f => f.kind === k);
    // sector grid: numbered regions tiling the disc, each guaranteed content
    if (!s.regions.length || !s.regionGrid) throw new Error("no regions seeded");
    if (s.regions.length < 800 || s.regions.length > 2400) throw new Error("region count out of band: " + s.regions.length);
    for (const r of s.regions) {
      if (Math.hypot(r.cx, r.cy) > CONFIG.WORLD_RADIUS + 1) throw new Error("region center outside disc: " + r.id);
      if (r.fields.length < 1) throw new Error("region " + r.id + " has no field");        // coverage guarantee
      if (r.resources.length < 1) throw new Error("region " + r.id + " has no resource");   // ≥1 resource each
      if (r.fields.length > 3) throw new Error("region " + r.id + " over-dense: " + r.fields.length);
    }
    // every field belongs to exactly one region; region.fields references resolve
    if (s.fields.some(f => f.regionId == null || !s.regionById.has(f.regionId))) throw new Error("field with bad regionId");
    // regionAt(x,y) round-trips to the region whose cell contains the point
    for (const r of [s.regions[0], s.regions[(s.regions.length / 2) | 0], s.regions[s.regions.length - 1]]) {
      const got = this.regionAt(r.cx, r.cy);
      if (!got || got.id !== r.id) throw new Error("regionAt round-trip failed for " + r.id);
    }
    // station regions carry a station event; the ship starts inside a real region
    if (s.regions.filter(r => r.event && r.event.type === "station").length !== ForgeWorld.getStations().length) throw new Error("station region count");
    if (s.currentRegionId == null || !s.regionById.has(s.currentRegionId)) throw new Error("ship not in a valid region");
    // outposts: organic settlement layer — ~1-in-5 regions, min-distance spaced,
    // faction-aligned with their region, never sharing a station's region
    if (s.outposts.length < 150 || s.outposts.length > 400) throw new Error("outpost count out of band: " + s.outposts.length);
    for (let i = 0; i < s.outposts.length; i++) {
      const o = s.outposts[i], region = s.regionById.get(o.regionId);
      if (!region) throw new Error("outpost with bad region");
      if (o.owner !== "pirate" && o.owner !== "player"
          && region.faction !== o.owner && region.faction !== "pirate") {
        throw new Error("outpost owner " + o.owner + " != cell faction " + region.faction);
      }
      if (region.event && region.event.type === "station") throw new Error("outpost in a station region");
      if (o.guardRecs.length < 3 || o.guardRecs.length > 5 && !(o.sector && o.sector.main === o && o.sector.kind.squads)) throw new Error("outpost must start with 3–5 guards, got " + o.guardRecs.length);
      if (o.shieldMax <= 0 || o.turretRange <= 0) throw new Error("outpost missing health/turret fields");
      for (let j = i + 1; j < s.outposts.length; j++)
        if (this.dist(o.x, o.y, s.outposts[j].x, s.outposts[j].y) < CONFIG.outpostMinDist - 1) throw new Error("outposts too close");
    }
    if (s.outposts[0].shieldMax <= 0) throw new Error("outpost[0].shieldMax must be > 0");
    if (s.outposts[0].turretRange <= 0) throw new Error("outpost[0].turretRange must be > 0");
    // live rocks stay bounded — only nearby fields instantiate, never total
    // capacity (~6k). Dense zones (the belt ring) can reach ~1400 concurrently.
    const liveNow = () => s.rocks.reduce((a, r) => a + (r.active ? 1 : 0), 0);
    if (liveNow() > 2200) throw new Error("live rocks not bounded: " + liveNow());
    // belt fields sit within the 37k–40k annulus (± a sector)
    const beltFields = fieldsOf("belt");
    if (!beltFields.length) throw new Error("no belt fields");
    for (const f of beltFields) { const d = Math.hypot(f.x, f.y);
      if (d < CONFIG.asteroidBelt.innerR - CONFIG.sectorSize || d > CONFIG.asteroidBelt.outerR + CONFIG.sectorSize) throw new Error("belt field radius: " + d); }

    // activate a belt field → rocks instantiate inside the disc, gold/platinum + bonus
    const bf = beltFields[0];
    if (bf.active) this.deactivateField(bf);
    bf.stock = bf.cap;
    this.activateField(bf);
    const bfRocks = s.rocks.filter(r => r.active && r.fieldId === bf.id);
    if (bfRocks.length !== Math.floor(bf.cap)) throw new Error("belt field spawn count: " + bfRocks.length + " vs cap " + bf.cap);
    for (const r of bfRocks) {
      if (r.type !== "gold" && r.type !== "platinum") throw new Error("belt field ore: " + r.type);
      if (!r.ringBonus) throw new Error("belt field rock missing bonus");
      if (this.dist(r.x, r.y, bf.x, bf.y) > bf.r + 1) throw new Error("belt field rock outside its disc");
    }
    // depletion: mining a field rock frees its slot (does NOT respawn)
    const beforeLive = liveNow(), victim = s.rocks.indexOf(bfRocks[0]);
    this.consumeRock(victim);
    if (s.rocks[victim].active) throw new Error("mined field rock not freed");
    if (s.rockFree.indexOf(victim) < 0) throw new Error("freed slot not pooled for reuse");
    if (liveNow() !== beforeLive - 1) throw new Error("depletion did not drop live count");
    // deactivate captures the depleted stock; slot reuse keeps the array bounded
    this.deactivateField(bf);
    if (bf.active) throw new Error("field still active after deactivate");
    if (bf.stock >= bf.cap) throw new Error("stock not reduced by mining: " + bf.stock + "/" + bf.cap);
    // depletion is ONE-WAY: a dormant field must never regrow its stock
    const stockPre = bf.stock, junkPre = bf.junkStock;
    this.tickFields(30);   // 30 dormant seconds (ship is at home, far from the belt)
    if (bf.stock !== stockPre) throw new Error("dormant field regrew ore: " + stockPre + " → " + bf.stock);
    if (bf.junkStock !== junkPre) throw new Error("dormant field regrew salvage: " + junkPre + " → " + bf.junkStock);
    // …and a re-activated field only yields what is left, never a fresh cap
    this.activateField(bf);
    const reRocks = s.rocks.filter(r => r.active && r.fieldId === bf.id).length;
    if (reRocks !== Math.floor(bf.stock)) throw new Error("re-activated field spawned " + reRocks + " for stock " + bf.stock);
    if (reRocks >= Math.floor(bf.cap)) throw new Error("re-activation refilled the field to cap");
    this.deactivateField(bf);
    // a consumed ZONE rock is gone for good — it used to re-scatter into its zone,
    // which made shooting rocks and NPC mining a free infinite supply
    const zi = s.rocks.findIndex(r => r.active && r.zone && !r.fieldId);
    if (zi < 0) throw new Error("expected a live zone rock to consume");
    const zSeed = s.rocks[zi].sIdx;
    if (zSeed == null) throw new Error("seeded zone rock missing its stable sIdx");
    this.consumeRock(zi);
    if (s.rocks[zi].active) throw new Error("consumed zone rock must not re-scatter");
    if (!s.consumedZone.has("r" + zSeed)) throw new Error("zone rock loss not recorded for the save");
    // exotic ore veins: rare homogeneous pockets that never share a sector with
    // a station or an outpost (the premium-find layer over the ambient ore mix)
    const EXOTICS = ["iridium", "cryonite", "solarite", "voidium"];
    const veins = fieldsOf("exotic");
    if (veins.length < 8 || veins.length > 120) throw new Error("exotic vein count out of band: " + veins.length);
    for (const f of veins) {
      if (EXOTICS.indexOf(f.oreType) < 0) throw new Error("exotic vein bad ore: " + f.oreType);
      if (f.oreType !== this.exoticRingFor(Math.hypot(f.x, f.y)).type) throw new Error("exotic vein off its distance band");
      if (f.cap < CONFIG.exoticCapMin || f.cap > CONFIG.exoticCapMax) throw new Error("exotic vein cap: " + f.cap);
      const vr = s.regionById.get(f.regionId);
      if (!vr || !vr.exotic) throw new Error("exotic vein region not flagged");
      if (vr.event && vr.event.type === "station") throw new Error("exotic vein in a station sector");
      if (vr.outpostId) throw new Error("exotic vein sharing a sector with an outpost");
    }
    if (s.outposts.some(o => { const orr = s.regionById.get(o.regionId); return orr && orr.exotic; }))
      throw new Error("outpost seeded into an exotic vein sector");
    // activate a vein → every rock is the vein's stamped ore, bonus-tagged
    const ev = veins[0];
    if (ev.active) this.deactivateField(ev);
    ev.stock = ev.cap; this.activateField(ev);
    const evRocks = s.rocks.filter(r => r.active && r.fieldId === ev.id);
    if (evRocks.length !== Math.floor(ev.cap)) throw new Error("exotic vein spawn count: " + evRocks.length);
    for (const r of evRocks) {
      if (r.type !== ev.oreType) throw new Error("exotic vein rock type: " + r.type + " vs " + ev.oreType);
      if (!r.ringBonus) throw new Error("exotic vein rock missing bonus");
    }
    this.deactivateField(ev);
    // a PLAYER-towed field rock survives its field streaming out — the tow
    // chain references rocks by index, so freeing the slot mid-haul would let
    // the next activation swap a different rock into the player's beam
    ev.stock = ev.cap; this.activateField(ev);
    const towIdx = s.rocks.findIndex(r => r.active && r.fieldId === ev.id);
    const towRock = s.rocks[towIdx];
    s.tows = [{ arr: "rocks", i: towIdx, dangerLevel: 1 }];
    this.deactivateField(ev);
    if (s.rocks[towIdx] !== towRock || !towRock.active) throw new Error("player-towed rock freed by field deactivation");
    if (s.rocks.some((r, i) => r.active && r.fieldId === ev.id && i !== towIdx)) throw new Error("non-towed vein rocks should stream out");
    s.tows = [];
    this.consumeRock(towIdx);   // consume the orphan: dormant-field path frees the slot + decrements stock

    // ore variety pass: 4 precious ores widen the general map; distance-band mix
    // (CONFIG.oreBands) drives it, and each band names only valid non-exotic ores
    const PRECIOUS = ["hematite", "titanium", "malachite", "cobalt"];
    for (const t of PRECIOUS) {
      const rg = this.ringByType(t);
      if (!rg) throw new Error("missing precious ore: " + t);
      if (rg.rarity === "exotic") throw new Error("precious ore mis-tagged exotic: " + t);
      if (!CONFIG.oreNames[t]) throw new Error("precious ore missing name: " + t);
      if (!SPRITES.defs["rock_" + t]) throw new Error("precious ore missing sprite: " + t);
    }
    if (this.ringByType("copper").value >= this.ringByType("silver").value) throw new Error("ore value order broke");
    if (!CONFIG.oreBands || CONFIG.oreBands.length < 2) throw new Error("oreBands missing");
    const EXOTIC_SET = new Set(EXOTICS);
    for (const band of CONFIG.oreBands) {
      let sum = 0;
      for (const t in band.w) {
        if (!this.ringByType(t)) throw new Error("oreBand names unknown ore: " + t);
        if (EXOTIC_SET.has(t)) throw new Error("oreBand must not list exotic ore: " + t);
        sum += band.w[t];
      }
      if (sum <= 0) throw new Error("oreBand has no weight");
    }
    if (!(CONFIG.exoticSprinkleChance > 0 && CONFIG.exoticSprinkleChance < 0.02)) throw new Error("exotic sprinkle chance out of band");
    // industrial economy is unchanged: only the classic four refine into bars
    if (DRONES.barTypes.join(",") !== "copper,silver,gold,platinum") throw new Error("bar economy changed: " + DRONES.barTypes);
    if (ForgeStore.BAR_TYPES.join(",") !== "copper,silver,gold,platinum") throw new Error("store bar types changed: " + ForgeStore.BAR_TYPES);
    // zoneOreRing yields real non-exotic rings and genuine variety (≥6 distinct
    // types across the bands). Sampled here at the END-adjacent point; the RNG it
    // consumes is fine because the remaining sections re-init the state anyway.
    const seenOre = new Set();
    for (const d of [12000, 30000, 60000]) for (let k = 0; k < 400; k++) {
      const rg = this.zoneOreRing(d);
      if (!rg || !rg.type) throw new Error("zoneOreRing returned junk");
      if (EXOTIC_SET.has(rg.type)) throw new Error("zoneOreRing leaked an exotic: " + rg.type);
      seenOre.add(rg.type);
    }
    if (seenOre.size < 6) throw new Error("ore variety too low: " + seenOre.size + " types [" + [...seenOre].join(",") + "]");

    // ── obstacle terrain bodies: seeded, clear, heavy, non-minable, collidable ──
    const obs = s.obstacles;
    if (!Array.isArray(obs) || obs.length < CONFIG.obstacleCount * 0.75) throw new Error("obstacle count too low: " + (obs ? obs.length : "none"));
    const oRMin = Math.min.apply(null, CONFIG.obstacleTiers.map(t => t.rMin));
    const oRMax = Math.max.apply(null, CONFIG.obstacleTiers.map(t => t.rMax));
    const homeC = this._oreCenter || { x: 0, y: 0 };
    for (const o of obs) {
      if (o.r < oRMin - 1 || o.r > oRMax + 1) throw new Error("obstacle radius out of tiers: " + o.r);
      if (Math.abs(o.mass - o.r * o.r * CONFIG.obstacleMassK) > 1) throw new Error("obstacle mass wrong: " + o.mass);
      if (Math.hypot(o.x, o.y) > CONFIG.WORLD_RADIUS + o.r) throw new Error("obstacle outside disc");
      if (this.dist(o.x, o.y, homeC.x, homeC.y) < CONFIG.obstacleClearHome - 1) throw new Error("obstacle inside the home bubble");
      for (const st of ForgeWorld.getStations()) if (this.dist(o.x, o.y, st.pos.x, st.pos.y) < CONFIG.obstacleClearStation) throw new Error("obstacle on a station");
    }
    // obstacles live in their own array — never in the minable/lockable/towable pools
    if (obs.some(o => s.rocks.indexOf(o) >= 0 || s.junk.indexOf(o) >= 0 || s.aliens.indexOf(o) >= 0)) throw new Error("obstacle leaked into a minable/lockable array");
    // fast ram: the ship bounces OUT + takes damage; the heavy body barely moves
    this.init(); s = this.state; s.aliens = []; s.atStation = false;
    const ob = s.obstacles[0];
    s.x = ob.x - 6; s.y = ob.y; s.vx = 220; s.vy = 0; s.invuln = 0;   // overlapping, closing fast
    const preSh = s.hp.shield, obX0 = ob.x;
    this.updateObstacles(1 / 60);
    if (this.dist(s.x, s.y, ob.x, ob.y) < ob.r) throw new Error("ship not pushed clear of the obstacle");
    if (Math.abs(ob.x - obX0) > 5) throw new Error("heavy obstacle shoved too far: " + (ob.x - obX0));
    if (s.hp.shield >= preSh) throw new Error("a fast ram should deal damage (shield should drop)");   // Shield soaks first
    // slow bump: a free nudge, no damage
    this.init(); s = this.state; s.aliens = []; s.atStation = false;
    const ob2 = s.obstacles[0];
    s.x = ob2.x + ob2.r - 4; s.y = ob2.y; s.vx = 12; s.vy = 0; s.invuln = 0;
    const preSh2 = s.hp.shield;
    this.updateObstacles(1 / 60);
    if (s.hp.shield !== preSh2) throw new Error("a slow bump should not damage");
    // drift: a body with velocity moves when ticked
    this.init(); s = this.state;
    const ob3 = s.obstacles[0], dx0 = ob3.x; ob3.vx = 3;
    this.updateObstacles(1);
    if (Math.abs(ob3.x - dx0) < 0.5) throw new Error("obstacle did not drift");
    if (s.planets.length !== CONFIG.solarPlanets.length) throw new Error("planet count: " + s.planets.length);
    for (const p of s.planets) { if (p.orbit < 5000) throw new Error("planet orbit too small"); if (p.r < 800 || p.r > 2800) throw new Error("planet radius: " + p.r); }   // range tracks solarPlanets r (+25% 2026-07-17)
    // junk field: static floaters across halos / lanes / stations / hotspots /
    // fill (thinned so trade traffic can own the lanes). Streamed field junk
    // + freed tombstones are excluded.
    const jz = (z) => s.junk.filter(j => j.zone === z);
    const sts0 = ForgeWorld.getStations();
    const staticJunk = s.junk.filter(j => j.active && !j.fieldId).length;
    if (staticJunk < 250 || staticJunk > 620) throw new Error("junk count out of band: " + staticJunk);
    if (s._stationDebris < CONFIG.stationDebrisMin * sts0.length || s._stationDebris > CONFIG.stationDebrisMax * sts0.length) throw new Error("station debris: " + s._stationDebris);
    for (let i = 0; i < sts0.length; i++) {
      const deb = jz("station_" + i);
      if (deb.length < CONFIG.stationDebrisMin || deb.length > CONFIG.stationDebrisMax) throw new Error("station_" + i + " debris: " + deb.length);
      for (const j of deb) if (this.dist(j.x, j.y, sts0[i].pos.x, sts0[i].pos.y) > CONFIG.stationDebrisDistMax + 1) throw new Error("station debris too far");
    }
    for (let i = 0; i < s.planets.length; i++) {
      const h = jz("halo_" + i), L = jz("lane_" + i);
      if (h.length < CONFIG.junkPlanetHaloMin || h.length > CONFIG.junkPlanetHaloMax) throw new Error("halo_" + i + " junk: " + h.length);
      if (L.length < CONFIG.junkLaneMin || L.length > CONFIG.junkLaneMax) throw new Error("lane_" + i + " junk: " + L.length);
      for (const j of h) { const d = this.dist(j.x, j.y, s.planets[i].x, s.planets[i].y);
        if (d < CONFIG.junkHaloDistMin - 1 || d > CONFIG.junkHaloDistMax + 1) throw new Error("halo dist: " + d); }
      for (const j of L) if (Math.abs(Math.hypot(j.x, j.y) - s.planets[i].orbit) > CONFIG.junkLaneSpread + 1) throw new Error("lane radius off orbit");
    }
    // every live floater drifts slowly (0.1–0.4 u/s); inert streamed-out slots skip
    for (const j of s.junk) { if (!j.active) continue; const sp = Math.hypot(j.vx, j.vy);
      if (sp < CONFIG.junkDriftMin - 1e-9 || sp > CONFIG.junkDriftMax + 1e-9) throw new Error("junk drift speed: " + sp); }
    // field junk streams with its field: present while active, freed on deactivate
    { const af = s.fields.find(f => f.active);
      if (af) {
        const fj = (i0 => { let n = 0; for (const j of s.junk) if (j.active && j.fieldId === af.id) n++; return n; })();
        if (fj < 1) throw new Error("active field has no junk mixed in");
        this.deactivateField(af);
        for (const j of s.junk) if (j.active && j.fieldId === af.id) throw new Error("field junk survived deactivation");
        this.activateField(af);
      } }
    for (const cl of s.junkClusters) for (const st of sts0)
      if (this.dist(cl.x, cl.y, st.pos.x, st.pos.y) < CONFIG.junkClusterStationGap) throw new Error("junk cluster overlaps station");
    // hauled zone junk is GONE — it used to re-scatter back into its own zone
    { const hi = s.junk.indexOf(jz("halo_3")[0]);
      const hSeed = s.junk[hi].sIdx;
      if (hSeed == null) throw new Error("seeded zone junk missing its stable sIdx");
      this.consumeJunk(hi);
      if (s.junk[hi].active) throw new Error("consumed zone junk must not re-scatter");
      if (!s.consumedZone.has("j" + hSeed)) throw new Error("zone junk loss not recorded for the save"); }
    // field junk is finite too: hauling it off must not refill on re-activation
    { const af2 = s.fields.find(f => f.active && f.junkStock > 1);
      if (af2) {
        const ji = s.junk.findIndex(j => j.active && j.fieldId === af2.id);
        const jPre = af2.junkStock;
        this.consumeJunk(ji);
        this.deactivateField(af2);
        if (af2.junkStock >= jPre) throw new Error("field salvage not depleted: " + jPre + " → " + af2.junkStock);
        this.activateField(af2);
        const liveJ = s.junk.filter(j => j.active && j.fieldId === af2.id).length;
        if (liveJ !== Math.floor(af2.junkStock)) throw new Error("re-activated field junk " + liveJ + " vs stock " + af2.junkStock);
        this.deactivateField(af2);
      } }
    // nebulas: 6 ForgeWorld + 8–12 game-side extras; belt clouds large + dense
    const nebAll = ForgeWorld.getNebulas(), nebExtra = nebAll.filter(n => n.extra);
    if (nebAll.length < 14 || nebAll.length > 18) throw new Error("nebula count: " + nebAll.length);
    if (nebExtra.length !== nebAll.length - 6) throw new Error("extra nebula flags: " + nebExtra.length);
    const beltNebs = nebExtra.filter(n => n.dense);
    if (beltNebs.length < 2) throw new Error("no dense belt nebulas");
    for (const n of beltNebs) {
      if (n.radius < 2499 || n.radius > 4001) throw new Error("belt nebula radius: " + n.radius);
      const d = Math.hypot(n.pos.x, n.pos.y);
      if (d < CONFIG.asteroidBelt.innerR - 1 || d > CONFIG.asteroidBelt.outerR + 1) throw new Error("belt nebula off belt: " + d);
    }
    for (const n of nebExtra) if (!n.dense && (n.radius < 1799 || n.radius > 3501)) throw new Error("extra nebula radius: " + n.radius);
    if (s.enemyBases.length < CONFIG.enemyBaseMin || s.enemyBases.length > CONFIG.enemyBaseMax) throw new Error("enemy base count: " + s.enemyBases.length);
    for (const b of s.enemyBases) {
      const bd = Math.hypot(b.x, b.y);
      if (bd < CONFIG.enemyBaseRMin || bd > CONFIG.enemyBaseRMax) throw new Error("enemy base distance: " + bd);
      if (!CONFIG.factions.includes(b.faction)) throw new Error("enemy base faction: " + b.faction);
      if (b.destroyed || b.hp.hull !== CONFIG.enemyBaseHp || b.maxHp !== CONFIG.enemyBaseHp) throw new Error("enemy base hp init");
      if (b.spawnCooldown < CONFIG.enemyBaseSpawnMin || b.spawnCooldown > CONFIG.enemyBaseSpawnMax) throw new Error("enemy base spawn cooldown");
      for (const st of ForgeWorld.getStations()) if (this.dist(b.x, b.y, st.pos.x, st.pos.y) < CONFIG.enemyBaseGap) throw new Error("enemy base too close to station");
      for (const o of s.enemyBases) if (o !== b && this.dist(b.x, b.y, o.x, o.y) < CONFIG.enemyBaseGap) throw new Error("enemy bases too close");
    }
    if (!s.aliens.length) throw new Error("no aliens seeded");
    if (!s.miners.length) throw new Error("no miners seeded");

    // ===== 1) 3-LAYER HEALTH MATH (Shield → Armor → Hull, overflow penetrates) =====
    this.init(); s = this.state;
    s.hp.res.shield = s.hp.res.armor = s.hp.res.hull = 0;   // pure overflow math
    s.hp.shield = 100; s.hp.armor = 80; s.hp.hull = 60; s.invuln = 0;
    let toHull = this.damageShip(150);                       // 100 → shield, 50 → armor
    if (s.hp.shield !== 0 || Math.abs(s.hp.armor - 30) > 1e-6 || s.hp.hull !== 60 || toHull !== 0) throw new Error("3-layer step1: " + JSON.stringify(s.hp));
    toHull = this.damageShip(50); s.invuln = 0;              // 30 → armor, 20 → hull
    if (s.hp.armor !== 0 || Math.abs(s.hp.hull - 40) > 1e-6 || Math.abs(toHull - 20) > 1e-6) throw new Error("3-layer step2: " + JSON.stringify(s.hp));

    // ===== 2) CONSTANT thrust: accelerate while held + burn fuel/sec + throttle glow =====
    // (planets/miners cleared as before; rocks/junk too — the density pass fills
    //  the y=9000 lane with Vesper's ring torus + lane junk, and a bounce would
    //  break the exact velocity/fuel math.)
    this.init(); s = this.state; s.aliens = []; s.planets = []; s.miners = []; s.rocks.length = 0; s.rockFree = []; s.junkFree = []; s.fields = []; s.outposts = []; s.junk.length = 0; s.x = 0; s.y = 9000; s.vx = s.vy = 0;
    input.ax = 1; input.ay = 0; const f0 = s.fuel;
    for (let i = 0; i < 60; i++) step();
    const v1 = s.vx;
    if (!(v1 > 400 && v1 < CONFIG.accel)) throw new Error("thrust accel: " + v1);
    if (Math.abs(f0 - s.fuel - CONFIG.thrustFuelRate) > 0.6) throw new Error("thrust fuel cost: " + (f0 - s.fuel));
    if (!(s.charge > 0.9)) throw new Error("throttle glow did not ramp: " + s.charge);
    const fCoast = s.fuel; input.ax = 0; step();
    if (s.vx >= v1) throw new Error("thrust did not stop on release");
    if (Math.abs(fCoast - s.fuel) > 0.02) throw new Error("fuel burned while coasting");

    // ===== 3) drift drag free vs towing (nebula modifiers, clear space) + no fuel while drifting =====
    this.init(); s = this.state; s.aliens = []; s.planets = []; s.miners = []; s.junk.length = 0; s.rocks = [s.rocks[0]]; s.rockFree = []; s.junkFree = []; s.fields = []; s.outposts = [];
    s.encounters = []; s.patrols = [];
    s.x = 0; s.y = 9000; s.vx = 100; s.vy = 0; s.buffs = {}; s.brownout = false;
    input.ax = 0; input.ay = 0; s.thrusting = false; s.holdT = 0; s.charge = 0; s.tapFlyDest = null;
    const f1 = s.fuel;
    const dragExpect = ForgeWorld.getNebulaModifiers({ x: s.x, y: s.y });
    for (let i = 0; i < 60; i++) step();
    const vFree = s.vx;
    if (Math.abs(vFree - 100 * Math.pow(dragExpect.dragFree, 60)) > 3) throw new Error("free drag: " + vFree);
    const ti = 0; s.tows = [{ arr: "rocks", i: ti }];
    s.x = 0; s.y = 9100; s.vx = 100; s.vy = 0; s.rocks[ti].x = 0; s.rocks[ti].y = 9160; s.rocks[ti].vx = s.rocks[ti].vy = 0;
    input.ax = 0; input.ay = 0;
    const dragTowExpect = ForgeWorld.getNebulaModifiers({ x: s.x, y: s.y });
    for (let i = 0; i < 60; i++) step();
    const vTow = s.vx;
    if (Math.abs(vTow - 100 * Math.pow(dragTowExpect.dragTowing, 60)) > 3) throw new Error("tow drag: " + vTow);
    if (!(vTow < vFree * 0.7)) throw new Error("tow drag not stronger");
    if (Math.abs(s.fuel - f1) > 0.001) throw new Error("drift consumed fuel");
    const towLeash = this.towLeash(0) + 3;
    if (this.shipTo(s.rocks[ti]) > towLeash) throw new Error("tow exceeded leash: " + this.shipTo(s.rocks[ti]));
    // The first link keeps hull and load apart on the screen, whatever the hull, with the largest rock and the tallest
    // floater. The reach of both pictures was measured in the browser: a hull at most 0.46 of its width, the can 37.4.
    const flown = s.ships[0].hullKey, can = { ...this.makeJunkAt(0, 0, 0, null), key: "junk_can", r: 14 }, slack = { rocks: 1.9 * 20 * 1.22, junk: 37.4 }, small = s.rocks[ti].size;
    s.junk.push(can);
    for (const key in CONFIG.hulls) {
      s.ships[0].hullKey = key;
      for (const arr of ["rocks", "junk"]) for (const a of [0, Math.PI / 2]) {
        const b = arr === "rocks" ? s.rocks[ti] : can, cx = Math.cos(a), cy = Math.sin(a), hull = this.hullWidth(key) * CONFIG.shipR * 0.46; s.tows = [{ arr, i: 0 }]; if (arr === "rocks") b.size = 1.9;
        s.x = 0; s.y = 9100; s.vx = s.vy = 0; b.x = -cx * 300; b.y = 9100 - cy * 300; b.vx = b.vy = 0;
        const fly = (what, n, steer) => { for (let i = 0; i < n; i++) { const [x, y] = steer(); input.ax = x; input.ay = y; s.fuel = s.fuelMax; s.aliens.length = s.encounters.length = 0; step();
          const gap = Math.hypot(b.x - s.x, (b.y - s.y) * CONFIG.pitch) - hull - slack[arr]; if (gap < 0) throw new Error(key + ": the load covers the ship by " + -gap + ", " + arr + ", " + what); } };
        fly("flying", 60, () => [cx, cy]); fly("braking", 90, () => s.vx * cx + s.vy * cy > 40 ? [-cx, -cy] : [0, 0]); fly("at rest", 60, () => [0, 0]);
        fly("flying on", 60, () => [cx, cy]); fly("turning", 60, () => [-cy, cx]);
      }
      s.rocks[ti].size = small; s.tows = [{ arr: "rocks", i: ti }]; input.ax = input.ay = 0;
      // a second load hangs on the first as it does behind the Vulture, whatever the hull
      const a = s.rocks[ti], b = { ...a, x: a.x - 900, vx: 0, vy: 0 }; s.rocks.push(b); s.tows.push({ arr: "rocks", i: s.rocks.length - 1 }); step();
      const link = this.dist(a.x, a.y, b.x, b.y) - this.towRadius(s.tows[1]); s.tows.pop(); s.rocks.pop();
      if (Math.abs(link - 88) > 3) throw new Error(key + " second link is " + link + ", not 88");
    }
    s.ships[0].hullKey = flown; step();

    // ===== 4) collision: bounce + damage to hull + invuln window =====
    // (shield/armor 0 so damage lands on hull; _sinceHit=0 so shield doesn't
    //  regen a sliver this frame; hull starts at hullMax since recompute clamps.)
    this.init(); s = this.state; s.aliens = []; s.hp.res.shield = s.hp.res.armor = s.hp.res.hull = 0;
    s.hp.shield = 0; s.hp.armor = 0; s.hp.hull = s.hp.hullMax; s.hp._sinceHit = 0;
    s.miners = []; s.junk.length = 0; s.rocks = [s.rocks[3]]; s.rockFree = []; s.junkFree = []; s.fields = []; s.outposts = [];   // exactly one collider in the lane
    const rk = s.rocks[0]; rk.x = 0; rk.y = 9030; rk.vx = rk.vy = 0;
    s.x = 0; s.y = 9000; s.vx = 0; s.vy = 50; s.invuln = 0;
    const hullMax = s.hp.hullMax; step();
    if (Math.abs(hullMax - s.hp.hull - (5 + rk.mass * 3)) > 1e-6) throw new Error("collision hull dmg: drop=" + (hullMax - s.hp.hull));
    if (!(rk.vy > s.vy)) throw new Error("no elastic bounce");
    if (!(s.invuln > 0)) throw new Error("no invuln window");
    const hp1 = s.hp.hull; rk.x = s.x; rk.y = s.y + 20; rk.vx = rk.vy = 0; step();
    if (s.hp.hull !== hp1) throw new Error("invuln window failed");

    // ===== 5) planet gravity: pull inside 1.5r, silent outside =====
    // (isolate one well: 6–8 seeded planets can overlap the probe point, so keep
    //  only planets[0]; miners cleared so nothing mines/respawns its ring rocks.)
    this.init(); s = this.state; s.aliens = []; s.miners = []; s.junk.length = 0; s.rocks.length = 0; s.rockFree = []; s.junkFree = []; s.fields = []; s.outposts = [];
    s.planets = [s.planets[0]];
    const p0 = s.planets[0]; s.x = p0.x - p0.r * 1.2; s.y = p0.y; s.vx = s.vy = 0;
    for (let i = 0; i < 30; i++) step();
    if (!(s.vx > 0.4)) throw new Error("gravity pull: " + s.vx);
    s.x = p0.x; s.y = p0.y - p0.r * 2.6; s.vx = s.vy = 0;
    for (let i = 0; i < 30; i++) step();
    if (Math.hypot(s.vx, s.vy) > 0.2) throw new Error("gravity leaks outside zone");

    // ===== 6) zoom clamped 0.08–3.0 =====
    for (let i = 0; i < 40; i++) { input.zoomEdge = -1; step(); }
    if (Math.abs(s.cam.tz - CONFIG.zoomMin) > 1e-9) throw new Error("zoom min clamp");
    for (let i = 0; i < 40; i++) { input.zoomEdge = 1; step(); }
    if (Math.abs(s.cam.tz - CONFIG.zoomMax) > 1e-9) throw new Error("zoom max clamp");
    s.cam.tz = CONFIG.zoom0;

    // ===== 7) FORGE EQUIPMENT: equip derives new stats; unequip reverts =====
    this.init(); s = this.state;
    const base = ForgeEquipment.getActiveStats(CONFIG.baseShip).fuelMax;
    const cell = ForgeItemSystem.generateItem("fuel_cell", "elite", { rng: rnd });
    const eq = ForgeEquipment.equip(0, cell); if (!eq.ok) throw new Error("equip fuel_cell failed: " + eq.reason);
    this.recomputeDerived();
    if (!(s.derived.fuelMax > base)) throw new Error("equip did not raise fuelMax: " + s.derived.fuelMax + " vs " + base);
    ForgeEquipment.unequip(eq.index); this.recomputeDerived();
    if (Math.abs(s.derived.fuelMax - base) > 1e-6) throw new Error("unequip did not revert fuelMax");

    // ===== 8) FORGE EQUIPMENT SKILLS: tickSkills fires skill_fn on cooldown =====
    this.init(); s = this.state; s.aliens = []; s.x = 0; s.y = 9000; s.vx = s.vy = 0;
    const regen = ForgeItemSystem.generateItem("shield_regen_module", "normal", { rng: rnd });
    const cd = regen.skill.cooldown_ms, amt = regen.skill.regen_amount;
    const er = ForgeEquipment.equip(0, regen); if (!er.ok) throw new Error("equip skill failed: " + er.reason);
    if (!ForgeEquipment.activateSkill(0).ok) throw new Error("activateSkill failed");
    s.hp.shield = 5; const sh0 = s.hp.shield;
    const shipState = { shield: s.hp.shield, shieldMax: s.hp.shieldMax, armor: s.hp.armor, armorMax: s.hp.armorMax, hull: s.hp.hull, hullMax: s.hp.hullMax, fuel: s.fuel, fuelMax: s.fuelMax };
    let fired = [];
    for (let i = 0; i < Math.ceil(cd / 16.7) + 3 && !fired.length; i++) fired = fired.concat(ForgeEquipment.tickSkills(20, shipState));
    if (!fired.length) throw new Error("tickSkills never fired skill_fn");
    if (!(shipState.shield > sh0)) throw new Error("skill_fn did not regen shield: " + shipState.shield);
    if (Math.abs(shipState.shield - Math.min(s.hp.shieldMax, sh0 + amt)) > 1e-6) throw new Error("skill regen amount wrong: " + shipState.shield);
    // and via the game wrapper
    this.init(); s = this.state; s.aliens = []; s.x = 0; s.y = 9000; s.vx = s.vy = 0;
    ForgeEquipment.equip(0, ForgeItemSystem.generateItem("shield_regen_module", "normal", { rng: rnd }));
    ForgeEquipment.activateSkill(0); s.hp.shield = 5;
    for (let i = 0; i < 260; i++) step();
    if (!(s.hp.shield > 5)) throw new Error("game tickSkills did not regen: " + s.hp.shield);

    // ===== 9) FORGE COMBAT: lock-on returns true in range; completes; weapon fires =====
    this.init(); s = this.state; s.aliens = []; s.x = 0; s.y = 0; s.vx = s.vy = 0;
    ForgeCombat.clearLock();
    const foe = ForgeFaction.generateAlienShip("krag", "normal", { rng: rnd, x: 300, y: 0 }); s.aliens = [foe];
    const lockScreen = this.SF(foe.x, foe.y);
    const kind = this.resolveTap(lockScreen.x, lockScreen.y);   // tap alien in scan range → lock
    if (kind !== "lock") throw new Error("tap did not lock alien: " + kind);
    if (ForgeCombat.getLock().targetId !== foe.id) throw new Error("lock target not set");
    // ForgeCombat.lockOn direct contract
    if (ForgeCombat.lockOn(foe, { x: s.x, y: s.y, scanRange: s.derived.scanRange, targets: s.aliens }) !== true) throw new Error("ForgeCombat.lockOn should return true in range");
    if (ForgeCombat.lockOn(foe, { x: s.x, y: s.y, scanRange: 10, targets: s.aliens }) !== false) throw new Error("lockOn should return false out of range");
    ForgeCombat.lockOn(foe, { x: s.x, y: s.y, scanRange: s.derived.scanRange, targets: s.aliens });
    for (let i = 0; i < 40; i++) ForgeCombat.updateProjectiles(1 / 60);
    if (!ForgeCombat.isLocked()) throw new Error("lock did not complete");
    // weapon fire damages the locked alien (forced-hit rng for determinism)
    const wpn = ForgeItemSystem.generateItem("cannon", "elite", { rng: rnd });
    const foeHpBefore = foe.hp.shield + foe.hp.armor + foe.hp.hull;
    const shot = ForgeCombat.fireWeapon(wpn, foe, s.aliens, { x: s.x, y: s.y, weaponDmg: s.derived.weaponDmg, fireRate: 1, fuel: 999, fuelCostK: 1 }, { rng: () => 0.5 });
    if (!shot.ok || !shot.hit) throw new Error("forced weapon shot missed: " + JSON.stringify(shot.reason));
    if (!(foe.hp.shield + foe.hp.armor + foe.hp.hull < foeHpBefore)) throw new Error("weapon fire did not damage alien");
    // smoke-test the game-side firing path (weapon must be toggled active to fire; must not throw)
    ForgeEquipment.equip(0, wpn); ForgeEquipment.activateSkill(0); this.recomputeDerived(); s.weaponCd = 0; this.tryFireWeapon(1 / 60);

    // ===== 10) FORGE WORLD: updateDiscovery triggers at the correct radius =====
    this.init(); s = this.state;
    const d0 = ForgeWorld.getState().discovered;
    const st1 = ForgeWorld.getStations().find(x => !x.discovered);
    s.x = st1.pos.x + 1200; s.y = st1.pos.y;                    // >800 away → no discovery
    ForgeWorld.updateDiscovery({ x: s.x, y: s.y });
    if (ForgeWorld.getState().discovered !== d0) throw new Error("discovered too far (>800)");
    s.x = st1.pos.x + 400; s.y = st1.pos.y;                     // ≤800 → discovers
    ForgeWorld.updateDiscovery({ x: s.x, y: s.y });
    if (ForgeWorld.getState().discovered !== d0 + 1) throw new Error("did not discover within 800");
    if (!st1.discovered) throw new Error("station not flagged discovered");
    // its moment (world/rendering.js): waits until the station is in view and no fight is on, shows once, is not saved
    const st2 = ForgeWorld.getStations().find(x => !x.discovered);
    s.x = st2.pos.x + 700; s.y = st2.pos.y; step();
    const looking = (x, battle) => { s.cam.x = x; s.cam.y = st2.pos.y; s._battle = battle; this.stepNewFinds(); return this.isNewFind(st2); };
    if (s.newFinds.length !== 1 || looking(st2.pos.x + 5000, null) || looking(st2.pos.x, { t: 0, quiet: 0, kills: {} })) throw new Error("a found station must wait for its moment");
    if (!looking(st2.pos.x, null)) throw new Error("a found station in view must show its name");
    s.t += s.newFinds[0].time + 0.1; if (looking(st2.pos.x, null) || s.newFinds.length) throw new Error("a found station shows its name once");

    // ===== 11) FORGE STORE: buy needs credits, deducts price, moves item to cargo; sell refunds =====
    this.init(); s = this.state;
    const store = ForgeWorld.getStations()[0];
    ForgeStore.openStore(store, s, {});
    if (!store.stock.length) throw new Error("store not stocked");
    const item0 = store.stock[0], price = ForgeStore.buyPrice(item0);
    s.credits = price - 1; const bad = ForgeStore.buyItem(0, s); if (bad.success) throw new Error("bought without funds");
    s.credits = price + 20; const invN = s.inventory.length;
    const buy = ForgeStore.buyItem(0, s); if (!buy.success) throw new Error("buy failed: " + buy.reason);
    if (s.inventory.length !== invN + 1) throw new Error("bought item not delivered");
    if (s.credits !== 20) throw new Error("price not deducted: " + s.credits);
    const sold = s.inventory[s.inventory.length - 1], cr0 = s.credits;
    ForgeStore.sellItem(sold, s);
    if (!(s.credits > cr0)) throw new Error("sell did not refund");
    ForgeStore.closeStore();

    // ===== 12) FORGE FACTION: group formation (leader + minions) + AI progression =====
    this.init(); s = this.state;
    const grp = ForgeFaction.generateGroup("vex", { x: 20000, y: 0 }, { rng: rnd });
    if (!grp.leader || !grp.leader.isLeader) throw new Error("group has no leader");
    if (grp.followers.length < 2) throw new Error("group too small");
    if (grp.followers.some(f => f.groupId !== grp.leader.groupId)) throw new Error("group ids mismatch");
    const alien = grp.leader, hp0 = alien.hp.hull;
    ForgeFaction.activateGroup(alien, [alien, ...grp.followers]);
    const pStub = { x: alien.x + 100, y: alien.y, hp: { shield: 200, shieldMax: 200, armor: 100, armorMax: 100, hull: 100, hullMax: 100, res: { shield: 0, armor: 0, hull: 0 }, _sinceHit: 99 }, nebulae: [] };
    let moved = false; const ax0 = alien.x, ay0 = alien.y;
    for (let i = 0; i < 120; i++) { ForgeFaction.updateAlienAI(alien, pStub, [alien, ...grp.followers], 1 / 60); if (alien.x !== ax0 || alien.y !== ay0) moved = true; }
    if (!moved) throw new Error("alien AI never moved");

    // ===== 13) FORGE NPC: reputation events move rep; canDock allowed with fee/status =====
    this.init(); s = this.state;
    const sid = ForgeWorld.getStations()[0].id;
    const r0 = ForgeNPC.getReputation(sid);
    ForgeNPC.updateReputation(sid, "sell");
    if (!(ForgeNPC.getReputation(sid) > r0)) throw new Error("sell did not raise reputation");
    const dock = ForgeNPC.canDock(sid);
    if (!dock.allowed) throw new Error("canDock should always allow");
    ForgeNPC.updateReputation(sid, "kill_miner"); ForgeNPC.updateReputation(sid, "kill_miner"); ForgeNPC.updateReputation(sid, "kill_miner");
    if (ForgeNPC.getStatus(sid).status !== "outlaw" && ForgeNPC.getStatus(sid).status !== "hostile") throw new Error("rep did not drop with kills: " + ForgeNPC.getStatus(sid).status);

    // ===== 14) BURST engine: hold charges, release fires one impulse + fuel =====
    this.init(); s = this.state; s.aliens = []; s.planets = []; s.miners = []; s.rocks.length = 0; s.rockFree = []; s.junkFree = []; s.fields = []; s.outposts = []; s.junk.length = 0; s.mode = "burst"; s.x = 0; s.y = 9000; s.vx = s.vy = 0;
    s.fuel = Math.max(200, s.fuelMax * 0.5); s.brownout = false; // above brownout band for a clean impulse assert
    input.ax = 1; input.ay = 0;
    for (let i = 0; i < 150; i++) step();
    if (Math.abs(s.charge - 1) > 0.03) throw new Error("burst charge accum: " + s.charge);
    if (s.vx > 1) throw new Error("burst thrust before release");
    const bf0 = s.fuel; input.ax = 0; step();
    if (!(s.vx > 380 && s.vx <= CONFIG.impulse * (s.derived.thrust / 100) + 1)) throw new Error("burst impulse: " + s.vx);
    if (Math.abs(bf0 - s.fuel - CONFIG.burstCost) > 0.6) throw new Error("burst fuel cost: " + (bf0 - s.fuel));
    if (s.charge !== 0 || s.holdT !== 0) throw new Error("burst not reset");
    s.mode = "constant";

    // ===== 15) FULL LOOP: fly → grab → tow home → auto-bank ore =====
    this.init(); s = this.state; s.aliens = []; s.hp.shield = 100;
    const flyTo = (target, cond, maxF) => {
      let f = 0;
      while (f < maxF) {
        if (cond()) { input.ax = input.ay = 0; step(); return true; }
        const dx = target.x - s.x, dy = target.y - s.y, d = Math.hypot(dx, dy) || 1, wv = Math.min(200, Math.max(40, d * 0.9));
        const dvx = dx / d * wv - s.vx, dvy = dy / d * wv - s.vy, need = Math.hypot(dvx, dvy);
        if (need > 25) { input.ax = dvx / need; input.ay = dvy / need; } else { input.ax = input.ay = 0; }
        step(); f++;
        s.encounters.length = 0;   // isolate the haul from random ambushes (same idea as s.aliens = [])
      }
      input.ax = input.ay = 0; return cond();
    };
    const rock0 = s.rocks[0];
    rock0.x = s.x; rock0.y = s.y - 1200;
    if (!flyTo(rock0, () => this.shipTo(rock0) < s.derived.tractorRange, 5000)) throw new Error("never reached tutorial rock");
    this.grabTow("rocks", 0); step();
    if (s.tows.length !== 1) throw new Error("tractor grab failed");
    const home = this.homeStationObj();
    if (!flyTo({ x: home.pos.x, y: home.pos.y }, () => s.atStation, 9000)) throw new Error("never reached home station");
    if (s.tows.length !== 0) throw new Error("haul not auto-banked");
    if (!s.ore.junk || s.ore.junk.count !== 1) throw new Error("ore not auto-stored: " + JSON.stringify(s.ore));

    // the same load behind the largest hull, brought to an outpost of the player's
    const pad = s.outposts[0]; pad.owner = "player"; pad.discovered = true; s.ships[0].hullKey = "nox_eclipse"; s.x = pad.x; s.y = pad.y + 900; s.vx = s.vy = 0; step();
    const rock1 = s.rocks[1]; rock1.active = true; rock1.x = s.x; rock1.y = s.y + 100; if (!this.grabTow("rocks", 1)) throw new Error("grab before the outpost");
    if (!flyTo(pad, () => !s.tows.length, 3000) || s.rocks[1].active) throw new Error("haul not banked at the outpost");

    // ===== 15b) dock zone refuses NEW grabs (anti "mine from the pad" exploit) =====
    // Auto-deposit + tap-to-tow from the pad banked rocks without ever flying out;
    // grabs must be refused in a dock zone while releases/deposits still work.
    this.init(); s = this.state; s.aliens = []; s.encounters = [];
    const homeD = this.homeStationObj();
    s.x = homeD.pos.x; s.y = homeD.pos.y; s.vx = s.vy = 0; step();   // sit on the pad → atStation
    if (!s.atStation) throw new Error("expected atStation on the pad");
    const padRock = s.rocks[0];
    padRock.x = s.x + 80; padRock.y = s.y;                            // grabbable right beside the pad
    if (this.grabTow("rocks", 0) !== false || s.tows.length) throw new Error("dock-zone grab must be refused");
    s.outposts = [];                                                  // isolate: no outpost dock rings in the way
    s.x = homeD.pos.x + CONFIG.dockR + 300; s.vx = s.vy = 0; step();  // hop off the pad → open space
    if (s.atStation) throw new Error("should be clear of the dock ring");
    padRock.x = s.x + 80; padRock.y = s.y;
    if (!this.grabTow("rocks", 0)) throw new Error("open-space grab should work");
    this.dropAllTows();

    // ===== 15c) depositing a zone rock/junk is gone for good; the per-station
    // junk patch is the one exception (anti "spam-mine forever" — expanding
    // territory is now the only way to find more) =====
    this.init(); s = this.state; s.aliens = []; s.encounters = [];
    const depRockI = s.rocks.findIndex(r => r.active && !r.fieldId && r.zone);
    const depJunkI = s.junk.findIndex(j => j.active && !j.fieldId);
    if (depRockI < 0 || depJunkI < 0) throw new Error("no zone rock/junk to test deposit respawn");
    s.tows = [{ arr: "rocks", i: depRockI, dangerLevel: 1 }, { arr: "junk", i: depJunkI, dangerLevel: 1 }];
    s.fuel = 80; s.fuelOut = true;
    this.depositTows();
    if (s.fuel !== 80 + CONFIG.junkFuel) throw new Error("junk turn-in should siphon fuel: " + s.fuel);
    if (s.fuelOut) throw new Error("junk fuel siphon should clear fuelOut");
    if (s.rocks[depRockI].active) throw new Error("deposited zone rock must free its slot, not respawn");
    if (s.junk[depJunkI].active) throw new Error("deposited zone junk must free its slot, not respawn");
    this.tickFields(9999);   // even far in the future, nothing brings a freed zone rock/junk back
    if (s.rocks[depRockI].active) throw new Error("zone rock must never respawn");
    if (s.junk[depJunkI].active) throw new Error("zone junk must never respawn");
    // the per-station junk patch used to be exempt (it refilled instantly to keep
    // local mining NPCs fed). Nothing is exempt now — the home system depletes too.
    const junkPatchI = s.rocks.findIndex(r => r.active && !r.fieldId && !r.zone && r.type === "junk");
    if (junkPatchI < 0) throw new Error("no station junk-patch rock to test");
    s.tows = [{ arr: "rocks", i: junkPatchI, dangerLevel: 1 }];
    this.depositTows();
    if (s.rocks[junkPatchI].active) throw new Error("station junk patch must deplete like everything else");
    this.tickFields(9999);
    if (s.rocks[junkPatchI].active) throw new Error("station junk patch must never come back");
    // depletion survives a save/load round trip — without this the whole model is
    // a no-op, since s.fields is rebuilt at full cap by seedRegions on every load
    const wornField = s.fields.find(f => !f.active && f.cap > 4);
    wornField.stock = 2; wornField.junkStock = 1;
    const depBlob = this.serializeGame();
    const zoneGone = [...s.consumedZone];
    if (!zoneGone.length) throw new Error("expected consumed zone entities to record");
    const wornIdx = s.fields.indexOf(wornField);
    this.init(); s = this.state;
    this.applySaveData(depBlob);
    if (this.state.fields[wornIdx].stock !== 2) throw new Error("field ore depletion not restored: " + this.state.fields[wornIdx].stock);
    if (this.state.fields[wornIdx].junkStock !== 1) throw new Error("field salvage depletion not restored");
    for (const k of zoneGone) if (!this.state.consumedZone.has(k)) throw new Error("consumed zone entity not restored: " + k);
    for (const r of this.state.rocks) if (r.active && r.sIdx != null && this.state.consumedZone.has("r" + r.sIdx))
      throw new Error("a consumed zone rock came back after load");
    for (const j of this.state.junk) if (j.active && j.sIdx != null && this.state.consumedZone.has("j" + j.sIdx))
      throw new Error("a consumed zone junk piece came back after load");
    s = this.state;

    // ===== 16) SELL ore + TRADE NETWORK WIN =====
    this.init(); s = this.state;
    s.ore.platinum = { count: 6, bonus: false }; s.dockStationId = 0;
    const purse = s.credits;
    const sale = this.sellAllOre();
    if (!(sale > 0) || s.credits !== purse + sale) throw new Error("ore sell failed");
    // trade network: not complete until all stations discovered + warp-gated
    this.checkWin(); if (s.tradeNetworkComplete) throw new Error("trade network complete too early");
    const sts16 = ForgeWorld.getStations();
    for (const st of sts16) { st.discovered = true; st.warpActive = true; }
    this.checkWin();
    if (!s.tradeNetworkComplete) throw new Error("trade network should be complete");
    if (s.credits !== purse + sale + CONFIG.tradeNetworkBonus) throw new Error("trade network bonus not awarded");

    // ===== 17) DEFEAT → respawn at the last SAVE point (no permadeath), −100cr =====
    // With no save yet, that falls back to the home berth.
    this.init(); s = this.state; s.aliens = []; s.credits = 250; s.savePoint = null;
    s.x = 5000; s.y = 5000; s.hp.shield = 0; s.hp.armor = 0; s.hp.hull = 3; s.invuln = 0;
    this.onShipDestroyed();
    const home2 = this.homeStationObj();
    if (s.dead) throw new Error("defeat should not be permadeath");
    if (Math.hypot(s.x - home2.pos.x, s.y - home2.pos.y) > 250) throw new Error("unsaved defeat must fall back to home");
    if (s.hp.hull !== s.hp.hullMax) throw new Error("hull not restored on respawn");
    if (s.credits !== 150) throw new Error("defeat penalty wrong: " + s.credits);

    // ===== 17b) A lost ship keeps its hold, drops its course, and the report says who, where and what =====
    this.init(); s = this.state; s.savePoint = null; s.credits = 60; s.planetCargo = { carrot: 10, stone: 3 };
    s.x = 5000; s.y = 5000; s.tapFlyDest = { x: 9000, y: 5000 };
    s.aliens = [ForgeFaction.generateAlienShip("nox", "normal", { rng: rnd, x: 5300, y: 5000 })]; s.aliens[0].state = "COMBAT";
    let lossLines = null; const showLoss = this.showLoss; this.showLoss = (l) => { lossLines = l; };
    s.hp.shield = 0; s.hp.armor = 0; s.hp.hull = 1; s.invuln = 0;
    try { this.damageShip(500); } finally { this.showLoss = showLoss; }
    if (JSON.stringify(s.planetCargo) !== '{"carrot":10,"stone":3}') throw new Error("a lost ship must keep its hold: " + JSON.stringify(s.planetCargo));
    if (s.tapFlyDest) throw new Error("a lost ship must drop its course");
    const lossText = (lossLines || []).join(" ");
    for (const bit of ["Nox raiders shot you down in ", "back at " + home2.name, "fee: 60cr", "13 goods still aboard"])
      if (lossText.indexOf(bit) < 0) throw new Error("loss report lacks '" + bit + "': " + lossText);

    // ===== 17a) SAVE POINTS: berth-gated saving; save point drives respawn =====
    // Saving is only legal at a station/outpost berth or on a planet — that is
    // what forces the player to fly a haul home instead of banking it anywhere.
    this.init(); s = this.state; s.aliens = []; s.savePoint = null;
    const spSt = ForgeWorld.getStations()[5];
    s.x = spSt.pos.x + 40000; s.y = spSt.pos.y + 40000; s.docked = false; s.onPlanet = false;
    if (this.saveBerth() !== null) throw new Error("open space must not be a save berth");
    // ...and every ambient autosave in the codebase funnels through this gate
    if (this.saveGame() !== false) throw new Error("saveGame must refuse outside a berth");
    // station berth
    s.x = spSt.pos.x; s.y = spSt.pos.y; s.vx = s.vy = 0; this.update(1 / 60);
    this.openDock(spSt.id);
    const spBerth = this.saveBerth();
    if (!spBerth || spBerth.kind !== "station" || spBerth.name !== spSt.name)
      throw new Error("station berth wrong: " + JSON.stringify(spBerth));
    s.savePoint = spBerth;   // saveGame() itself is HEADLESS-blocked, so stamp directly
    this.closeDock();
    // death now recovers at the save point, NOT the home berth
    s.x = 0; s.y = 0; s.hp.shield = 0; s.hp.armor = 0; s.hp.hull = 1; s.invuln = 0;
    this.onShipDestroyed();
    if (Math.hypot(s.x - spBerth.x, s.y - spBerth.y) > 250) throw new Error("defeat must recover at the save point");
    if (Math.hypot(s.x - home2.pos.x, s.y - home2.pos.y) < 250) throw new Error("defeat must not snap to home once saved");
    // a save point round-trips and drives the reload spawn
    const spBlob = JSON.parse(JSON.stringify(this.serializeGame()));
    if (!spBlob.savePoint || spBlob.savePoint.name !== spSt.name) throw new Error("save point not serialized");
    this.init(); s = this.state;
    if (!this.applySaveData(spBlob)) throw new Error("applySave savePoint");
    if (Math.hypot(s.x - spBerth.x, s.y - spBerth.y) > 250) throw new Error("reload must spawn at the save point");
    // a save with no save point (pre-save-point saves) still spawns at home
    delete spBlob.savePoint;
    this.init(); s = this.state;
    if (!this.applySaveData(spBlob)) throw new Error("applySave without savePoint");
    if (s.savePoint) throw new Error("missing savePoint must stay null");
    const homeSp = this.homeStationObj();
    if (Math.hypot(s.x - homeSp.pos.x, s.y - homeSp.pos.y) > 250) throw new Error("save-point-less reload must spawn home");
    // planet surfaces are berths too
    this.init(); s = this.state;
    s.onPlanet = true; s.currentPlanetName = "mira";
    const spPl = this.saveBerth();
    if (!spPl || spPl.kind !== "planet" || spPl.name !== "Mira") throw new Error("planet berth wrong: " + JSON.stringify(spPl));
    s.onPlanet = false;

    // ===== 17b) ENCOUNTERS: init empty · spawn ring + cap · every type triggers =====
    this.init(); s = this.state;
    if (!Array.isArray(s.encounters) || s.encounters.length) throw new Error("encounters not empty on init");
    s.aliens = []; s.x = 0; s.y = 40000; s.atStation = false;   // clear of every station
    for (let i = 0; i < 10; i++) this.spawnEncounter(s);
    if (s.encounters.length > 5) throw new Error("encounter cap exceeded: " + s.encounters.length);
    if (s.encounters.length !== 5) throw new Error("open-space spawns should fill the cap: " + s.encounters.length);
    for (const e of s.encounters) {
      const d = this.dist(s.x, s.y, e.x, e.y);
      if (d < 650 || d > 2200) throw new Error("encounter spawn distance: " + d);
      if (e.life < 120 || e.life > 180) throw new Error("encounter life range: " + e.life);
      if (e.resolved) throw new Error("encounter should spawn unresolved");
      for (const st of ForgeWorld.getStations())
        if (this.dist(e.x, e.y, st.pos.x, st.pos.y) < 600) throw new Error("encounter spawned inside station keep-out");
    }
    s.encounters.length = 0;
    // each type: triggerEncounter resolves + fires the right side effects
    // Pick a deep-null point (far from every station) so squad-size assertions (≥3, ≥6) hold.
    let encXY = { x: 65000, y: 45000 };
    {
      let bestMin = -1;
      const sts = ForgeWorld.getStations();
      for (let a = 0; a < 360; a += 10) {
        for (const d of [70000, 82000]) {
          const x = Math.cos(a * Math.PI / 180) * d, y = Math.sin(a * Math.PI / 180) * d;
          let mn = Infinity;
          for (const st of sts) mn = Math.min(mn, Math.hypot(x - st.pos.x, y - st.pos.y));
          if (mn > bestMin) { bestMin = mn; encXY = { x, y }; }
        }
      }
      if (getDangerLevel(encXY.x, encXY.y) < 7)
        throw new Error("encounter test point must be danger ≥7, got " + getDangerLevel(encXY.x, encXY.y));
    }
    {
      let voidP = 0, homeP = 0;
      const home = ForgeWorld.getStations()[0].pos;
      for (let i = 0; i < 100; i++) {
        if (this._encPickSpec(encXY.x, encXY.y, rnd).type === "pirate_ambush") voidP++;
        if (this._encPickSpec(home.x, home.y, rnd).type === "pirate_ambush") homeP++;
      }
      if (voidP < 40) throw new Error("void space should roll pirate ambushes often, got " + voidP + "/100");
      if (homeP > 32) throw new Error("faction space should roll fewer pirate ambushes, got " + homeP + "/100");
    }
    const mkEnc = (type) => ({ id: 900 + this._nextEncId++, type, x: encXY.x, y: encXY.y, life: 150, resolved: false, vx: 0, vy: 0, data: {} });
    let encT = mkEnc("pirate_ambush"), a0 = s.aliens.length;
    this.triggerEncounter(encT, s);
    if (!encT.resolved) throw new Error("pirate_ambush not resolved");
    if (s.aliens.length < a0 + 3) throw new Error("pirate_ambush spawned no squad");
    if (!s.aliens.slice(a0).every(a => a.faction === "pirate")) throw new Error("ambush hostiles must be pirate hulls");
    const ambushPrey = (s.npcTraders || []).find(t => t.distress && !t.dead);
    if (!ambushPrey) throw new Error("pirate ambush must spawn a civilian target");
    if (!s.aliens.slice(a0).every(a => a._raidTraderId === ambushPrey.id))
      throw new Error("ambush raiders must lock onto the civilian");
    this.triggerEncounter(encT, s);   // resolved encounters are inert
    if (s.aliens.slice(a0).length > 5) throw new Error("re-trigger should be a no-op");
    encT = mkEnc("faction_battle"); a0 = s.aliens.length;
    this.triggerEncounter(encT, s);
    const battle = s.aliens.slice(a0);
    if (battle.length < 6) throw new Error("faction_battle should spawn two squads: " + battle.length);
    if (new Set(battle.map(a => a.faction)).size < 2) throw new Error("faction_battle needs two factions");
    encT = mkEnc("derelict"); const l0 = s.loot.length;
    this.triggerEncounter(encT, s);
    const salvage = s.loot.slice(l0);
    const wreck = CONFIG.loot.wreck, finds = salvage.filter(L => L.item), gold = salvage.filter(L => L.credits > 0);
    if (finds.length !== wreck.finds || gold.length !== 1 || salvage.length !== finds.length + 1) throw new Error("a wreck leaves " + wreck.finds + " finds and gold: " + salvage.length);
    if (!finds.every(L => L.item.tier === "rare" || L.item.tier === "unique")) throw new Error("derelict loot must be Rare/Unique");
    // what is found (CONFIG.loot): a ship leaves gold and one find at most, a leader's for sure; an outpost's box its number, none of them normal
    { const was = s.loot, L = CONFIG.loot; for (let d = 1; d <= 9; d++) {
        if (L.tiers[d - 1].reduce((n, x) => n + x) !== 100) throw new Error("tiers at danger " + d + " are not 100 %");
        const g = ForgeFaction.generateGroup("krag", { x: s.x, y: s.y }, { rng: rnd, followerCount: 3, danger: d });
        for (const al of [g.leader, ...g.followers]) { s.loot = []; applyDangerToShip(al, d); s.aliens.push(al); al.hp.hull = 0; this.onAlienKilled(al);
          const items = s.loot.filter(q => q.item), gold = s.loot.filter(q => q.credits); if (items.length > 1 || al.isLeader && !items.length || gold.length !== 1 || gold[0].credits !== Math.round(L.bounty[al.tier] * L.times[d - 1])) throw new Error("loot of a ship at danger " + d + ": " + items.length + " finds, " + JSON.stringify(gold.map(q => q.credits))); }
        for (let k = 0; k < 40; k++) if (this.rollFind(d, { good: true }).tier === "normal" || d > 5 && this.rollFind(d).tier === "normal") throw new Error("a normal find at danger " + d); }
      const o = s.outposts.find(o => o.owner !== "player"); s.loot = []; this.captureOutpost(o); if (s.loot.length !== L.outpost.finds || s.loot.some(q => q.item.tier === "normal")) throw new Error("the box of an outpost: " + s.loot.length);
      s.loot = was; }
    encT = mkEnc("distress_signal"); a0 = s.aliens.length; const l1 = s.loot.length;
    const civ0 = (s.npcTraders || []).length;
    this.triggerEncounter(encT, s);
    if (s.aliens.length < a0 + 3) throw new Error("distress_signal spawned no hostiles");
    if (!s.aliens.slice(a0).every(a => a.faction === "pirate")) throw new Error("distress raiders must be pirate hulls");
    if (s.loot.length !== l1) throw new Error("distress should not drop salvage on trigger");
    if (!(s.npcTraders.length > civ0)) throw new Error("distress civilian not added to traffic");
    const raidId = s.aliens[a0] && s.aliens[a0]._raidTraderId;
    const distressCiv = (s.npcTraders || []).find(t => t.id === raidId);
    if (!distressCiv || (distressCiv.kind !== "tug" && distressCiv.kind !== "hauler"))
      throw new Error("distress must spawn a civilian tug/hauler to save");
    if (!s.aliens.slice(a0).every(a => a._raidTraderId === distressCiv.id))
      throw new Error("distress raiders must be locked onto the civilian");
    // update loop: approach (<450) triggers, then the resolved event is culled; expiry despawns
    s.aliens = [];
    const near = { id: 9001, type: "derelict", x: s.x + 300, y: s.y, life: 150, resolved: false, vx: 0, vy: 0, data: {} };
    s.encounters.push(near); step();
    if (!near.resolved) throw new Error("approach did not trigger encounter");
    step();
    if (s.encounters.includes(near)) throw new Error("resolved encounter not culled");
    const stale = { id: 9002, type: "derelict", x: s.x + 5000, y: s.y, life: 0.001, resolved: false, vx: 0, vy: 0, data: {} };
    s.encounters.push(stale); step();
    if (s.encounters.includes(stale)) throw new Error("expired encounter not despawned");

    // ===== 17c) ENEMY BASES: patrol timer · damage · destroy → elite loot, spawning stops =====
    this.init(); s = this.state; s.x = 0; s.y = 9000; s.vx = s.vy = 0;
    s.outposts = [];   // alien-count assertions below — keep outpost guards out of s.aliens
    s.encounters = []; s.sites = [];
    const eb = s.enemyBases[0];
    ForgeCombat.applyDamage(eb, 0, 0, 40);
    if (!(eb.hp.hull < eb.maxHp)) throw new Error("enemy base did not take damage");
    if (ForgeCombat.lockOn(eb, { x: eb.x - 500, y: eb.y, scanRange: 900 }) !== true) throw new Error("lockOn enemy base failed");
    ForgeCombat.clearLock();
    let alienN = s.aliens.length;
    for (const b of s.enemyBases) b.spawnTimer = 999;
    eb.spawnTimer = 0.001; step();
    if (s.aliens.length !== alienN + 3) throw new Error("base patrol should add 1 elite + 2 normals: +" + (s.aliens.length - alienN));
    const pat = s.aliens.slice(-3);
    if (!pat.some(a => a.isLeader && a.tier === "elite")) throw new Error("patrol missing elite leader");
    if (pat.some(a => a._baseId !== eb.id || a.faction !== eb.faction)) throw new Error("patrol not tagged to its base");
    if (Math.abs(eb.spawnTimer - eb.spawnCooldown) > 0.1) throw new Error("spawn timer did not reset");
    const lootN = s.loot.length;
    eb.hp.hull = 0; step();
    if (!eb.destroyed) throw new Error("base not marked destroyed at 0 hull");
    const dropped = s.loot.length - lootN;
    if (dropped < CONFIG.enemyBaseDropMin || dropped > CONFIG.enemyBaseDropMax) throw new Error("base should drop 3–5 items: " + dropped);
    if (!s.loot.slice(lootN).every(L => L.item.tier === "elite")) throw new Error("base drops must be Elite tier");
    if (!toasts.some(t => t.text === "ENEMY BASE DESTROYED")) throw new Error("destroy toast missing");
    alienN = s.aliens.length;
    eb.spawnTimer = 0.001; step(); step();
    if (s.aliens.length !== alienN) throw new Error("destroyed base must not keep spawning");

    // ===== 17d) PHASE 3 DRONES: refinery · launch · travel · pirate checks =====
    this.init(); s = this.state;
    if (!Array.isArray(s.drones) || s.drones.length) throw new Error("drones not empty on init");
    if (!s.refinedBars || typeof s.refinedBars !== "object" || Object.keys(s.refinedBars).length) throw new Error("refinedBars not initialized empty");
    // refinery: 6 copper ore → 3 bars (2:1, floor), ore fully consumed; odd ore stays raw
    s.ore.copper = { count: 6, bonus: false };
    this.refineAllOre();
    if (s.refinedBars.copper !== 3) throw new Error("refine: want 3 copper bars, got " + s.refinedBars.copper);
    if (s.ore.copper) throw new Error("refine did not consume the copper ore");
    s.ore.silver = { count: 5, bonus: false }; this.refineAllOre();
    if (s.refinedBars.silver !== 2 || !s.ore.silver || s.ore.silver.count !== 1) throw new Error("refine floor/remainder: " + s.refinedBars.silver + "/" + JSON.stringify(s.ore.silver));
    // launch: tier 0 = 25cr + 2 copper bars; destination = another DISCOVERED station
    const stD = ForgeWorld.getStations()[1];
    ForgeWorld.updateDiscovery({ x: stD.pos.x, y: stD.pos.y });   // reveal a destination
    s.dockStationId = 0; s.credits = 10;
    if (this.launchDrones(0, 1, false).ok) throw new Error("launched without credits");
    s.credits = 100;
    const lr = this.launchDrones(0, 1, false);
    if (!lr.ok) throw new Error("launch failed: " + lr.reason);
    if (s.credits !== 75) throw new Error("launch credit deduction: " + s.credits);
    if (s.refinedBars.copper !== 1) throw new Error("launch bar deduction: " + s.refinedBars.copper);
    if (s.drones.length !== 1) throw new Error("drone not pushed to s.drones");
    const dr = s.drones[0];
    if (dr.fromId !== 0 || dr.toId === 0 || dr.tier !== 0 || dr.payout !== 125) throw new Error("drone fields: " + JSON.stringify([dr.fromId, dr.toId, dr.tier, dr.payout]));
    if (dr.hp !== DRONES.tiers[0].maxHp || dr.shield !== DRONES.tiers[0].maxShield || dr.fuel !== 80 || Math.abs(dr.successRate - 0.72) > 1e-9) throw new Error("tier-0 stat block");
    if (!dr.loadout.length || dr.loadout[0].type !== "weapon") throw new Error("tier-0 loadout");
    // travel: progress → 1 arrives + pays out exactly once
    dr.pirateClock = 9999; dr.progress = 0.999; dr.travelTime = 4;
    const cr1 = s.credits;
    this.updateDrones(0.1, s);
    if (!dr.arrived || dr.progress < 1) throw new Error("drone did not arrive at progress 1");
    if (s.credits !== cr1 + 125) throw new Error("arrival payout: " + (s.credits - cr1));
    this.updateDrones(0.1, s);
    if (s.credits !== cr1 + 125) throw new Error("payout credited twice");
    // pirate: forced ambush — successRate 1 survives with chip damage, 0 destroys on the first event
    s.refinedBars.copper = 2;
    const lr2 = this.launchDrones(0, 1, false);
    if (!lr2.ok) throw new Error("second launch failed: " + lr2.reason);
    const d2 = s.drones[s.drones.length - 1];
    d2.pirateClock = 9999;
    d2.piratePending = true; d2.pirateTimer = 0.5; d2.successRate = 1;
    const hp0d = d2.hp + d2.shield;
    for (let k = 0; k < 30; k++) this.updateDrones(1 / 30, s);
    if (d2.destroyed) throw new Error("successRate-1 drone must survive its pirate event");
    if (!(d2.hp + d2.shield < hp0d)) throw new Error("pirate fight dealt no damage");
    if (d2.piratePending) throw new Error("piratePending did not clear");
    if (d2.pirateEvents !== 1) throw new Error("pirate event not counted");
    d2.pirateEvents = 0; d2.successRate = 0; d2.piratePending = true; d2.pirateTimer = 0.1;
    const cr2 = s.credits;
    for (let k = 0; k < 8; k++) this.updateDrones(1 / 30, s);
    if (!d2.destroyed) throw new Error("successRate-0 drone must be destroyed on its first pirate event");
    for (let k = 0; k < 40; k++) this.updateDrones(1 / 30, s);   // ride out the 0.5s red-flash window
    if (s.drones.includes(d2)) throw new Error("destroyed drone not culled after flash");
    if (s.credits !== cr2) throw new Error("destroyed drone must not pay out");

    // ===== 17e) PHASE 4 CONTRACTS: board generation bands · strike kills · salvage ·
    // escort arrive/die · bounty flagship · defense waves · turn-in =====
    this.init(); s = this.state;
    if (!Array.isArray(s.contracts) || s.contracts.length || s.escorts.length) throw new Error("contracts not empty on init");
    if (!s.stationContracts || Object.keys(s.stationContracts).length) throw new Error("station boards not empty on init");
    // generation: one to three squads and their pay, rough type weights
    const bandSt = [{ id: 101, name: "Near", pos: { x: 800, y: 0 } },
                    { id: 102, name: "Mid", pos: { x: 2500, y: 0 } },
                    { id: 103, name: "Far", pos: { x: 4800, y: 0 } }];
    const typeCount = {}; let totalC = 0;
    for (let rep = 0; rep < 60; rep++) for (let bi = 0; bi < 3; bi++) {
      const list = this.generateStationContracts(bandSt[bi], s);
      if (list.length < 3 || list.length > 4) throw new Error("contracts per dock: " + list.length);
      if (s.stationContracts[bandSt[bi].id] !== list) throw new Error("board not stored by stationId");
      for (const c of list) {
        totalC++; typeCount[c.type] = (typeCount[c.type] || 0) + 1;
        if (!(c.difficulty >= 1 && c.difficulty <= CONTRACTS.squads)) throw new Error("a contract is for one to three squads: " + c.difficulty);
        if (![1, 2, 3, 4, 5, 6, 7, 8, 9].some(d => c.reward === this.contractPay(d, c.difficulty))) throw new Error("reward: " + c.reward + " for " + c.difficulty + " squads");
        if (c.status !== "available" || c.stationId !== bandSt[bi].id) throw new Error("new contract state");
        if (c.type === "salvage" && c.amountNeeded !== c.difficulty * 2) throw new Error("salvage amount: " + c.amountNeeded);
        if ((c.type === "faction_strike" || c.type === "pirate_clear") && !(c.killsNeeded > 0 && c.killsDone === 0)) throw new Error("kill fields missing");
        if (c.type === "pirate_clear" && c.targetFaction !== "pirate") throw new Error("a pirate clear is after pirates");
        if (c.type === "escort" && (c.targetStationId == null || c.targetStationId === bandSt[bi].id)) throw new Error("escort target station");
        if (c.type === "defense" && c.raidNeeded !== c.difficulty) throw new Error("defense waves: " + c.raidNeeded);
      }
    }
    for (const tp of CONTRACTS.types) {
      const frac = (typeCount[tp.type] || 0) / totalC;
      if (Math.abs(frac - tp.w) > 0.10) throw new Error("type weight off: " + tp.type + " " + frac.toFixed(2) + " vs " + tp.w);
    }
    delete s.stationContracts[101]; delete s.stationContracts[102]; delete s.stationContracts[103];
    const mkC = (over) => Object.assign({
      id: 9000 + this._nextContractId++, type: "faction_strike", title: "T", description: "t", reward: 300,
      stationId: 0, difficulty: 1, targetFaction: null, killsNeeded: null, killsDone: null,
      targetStationId: null, escortNpcId: null, amountNeeded: null, amountDone: null,
      targetKilled: null, targetId: null, raidWave: null, raidDone: null, raidNeeded: null,
      status: "available", expiresAt: null }, over);
    // faction_strike: accept (1-slot rule) → 5 kills → complete → turn in for the reward
    const strike = mkC({ title: "STRIKE: VEX", targetFaction: "vex", killsNeeded: 5, killsDone: 0 });
    s.stationContracts[0] = [strike];
    if (!this.acceptContract(strike)) throw new Error("accept failed");
    if (s.contracts.length !== 1 || strike.status !== "active") throw new Error("accept state");
    if (this.acceptContract(mkC({}))) throw new Error("second accept must be blocked (slot full)");
    for (let i = 0; i < 5; i++) this.onContractKill({ id: "fake" + i, faction: i === 2 ? "krag" : "vex" });
    if (strike.killsDone !== 4) throw new Error("off-faction kill counted: " + strike.killsDone);
    this.onContractKill({ id: "fake9", faction: "vex" });
    if (strike.status !== "complete" || strike.killsDone !== 5) throw new Error("strike not complete: " + strike.status + "/" + strike.killsDone);
    if (!toasts.some(t => t.text === "CONTRACT COMPLETE: " + strike.title)) throw new Error("complete toast missing");
    if (this.turnInContract(strike)) throw new Error("turn-in must require docking at the issuer");
    s.docked = true; s.dockStationId = 0;
    const crBefore = s.credits;
    if (!this.turnInContract(strike)) throw new Error("turn-in failed");
    if (s.credits !== crBefore + strike.reward) throw new Error("reward not credited: " + s.credits);
    if (s.contracts.length) throw new Error("turned-in contract not removed");
    s.docked = false;
    // salvage: only Rare+ items advance the count
    const sal = mkC({ type: "salvage", title: "SALVAGE RUN", amountNeeded: 2, amountDone: 0 });
    s.stationContracts[0] = [sal];
    if (!this.acceptContract(sal)) throw new Error("salvage accept failed");
    this.onContractItem({ tier: "normal" });
    if (sal.amountDone !== 0) throw new Error("normal item must not count");
    this.onContractItem({ tier: "rare" }); this.onContractItem({ tier: "elite" });
    if (sal.status !== "complete" || sal.amountDone !== 2) throw new Error("salvage not complete: " + sal.amountDone);
    s.contracts.length = 0;
    // escort: NPC spawns at the issuer and arrival at the target station completes…
    s.aliens = [];
    const stA = ForgeWorld.getStations()[0], stB = ForgeWorld.getStations()[1];
    const esc1 = mkC({ type: "escort", title: "ESCORT: TEST", stationId: stA.id, targetStationId: stB.id });
    s.stationContracts[stA.id] = [esc1];
    if (!this.acceptContract(esc1)) throw new Error("escort accept failed");
    if (s.escorts.length !== 1 || esc1.escortNpcId !== s.escorts[0].id) throw new Error("escort NPC not spawned");
    if (this.dist(s.escorts[0].x, s.escorts[0].y, stA.pos.x, stA.pos.y) > 200) throw new Error("escort must spawn at the issuer");
    s.escorts[0].x = stB.pos.x + 80; s.escorts[0].y = stB.pos.y;   // teleport to the doorstep
    this.updateContracts(1 / 60);
    if (esc1.status !== "complete") throw new Error("escort arrival should complete: " + esc1.status);
    if (s.escorts.length) throw new Error("arrived escort should despawn");
    s.contracts.length = 0;
    // …and the freighter dying fails the contract + frees the slot
    const esc2 = mkC({ type: "escort", title: "ESCORT: TEST2", stationId: stA.id, targetStationId: stB.id });
    s.stationContracts[stA.id] = [esc2];
    if (!this.acceptContract(esc2)) throw new Error("escort2 accept failed");
    const eNpc = s.escorts[0];
    eNpc.hp.shield = 0; eNpc.hp.armor = 0; eNpc.hp.hull = 0;
    this.updateContracts(1 / 60);
    if (esc2.status !== "failed") throw new Error("dead escort should fail: " + esc2.status);
    if (s.contracts.length || s.escorts.length) throw new Error("failed escort should clear slot + npc");
    if (!toasts.some(t => t.text.indexOf("CONTRACT FAILED") === 0)) throw new Error("fail toast missing");
    // bounty (difficulty 3): flagship + up to 5 guards, 3× hp named lead; killing the lead completes
    const alienN0 = s.aliens.length;
    const bty = mkC({ type: "bounty", title: "BOUNTY: Krag Warchief Dorn", difficulty: 3,
      targetFaction: "krag", targetName: "Krag Warchief Dorn", targetKilled: false });
    s.stationContracts[0] = [bty];
    if (!this.acceptContract(bty)) throw new Error("bounty accept failed");
    if (s.aliens.length !== alienN0 + Math.min(6, CONFIG.spawn.ships[s.aliens[alienN0]._dangerLevel - 1])) throw new Error("flagship group should be lead + 5 guards, or what its danger allows: +" + (s.aliens.length - alienN0));
    const lead = s.aliens.find(a => a.id === bty.targetId);
    if (!lead || !lead._flagship || lead.name !== "Krag Warchief Dorn") throw new Error("bounty lead wrong");
    if (!(lead.hp.hullMax >= 2 * s.aliens[alienN0 + 1].hp.hullMax && lead.hp.hull === lead.hp.hullMax)) throw new Error("bounty lead should carry 3× hp: " + lead.hp.hullMax);
    this.onContractKill(s.aliens.find(a => a !== lead && a.faction === "krag"));   // guards don't count
    if (bty.targetKilled) throw new Error("guard kill must not complete a bounty");
    this.onContractKill(lead);
    if (!bty.targetKilled || bty.status !== "complete") throw new Error("bounty kill should complete");
    s.contracts.length = 0; s.aliens = [];
    // defense: wave 1 on accept (3 ships) → clear → wave 2 → clear → complete
    const def = mkC({ type: "defense", title: "STATION DEFENSE", raidNeeded: 2, raidWave: 0, raidDone: 0 });
    s.stationContracts[0] = [def];
    if (!this.acceptContract(def)) throw new Error("defense accept failed");
    if (def.raidWave !== 1 || def.raidHp !== CONTRACTS.defenseHp) throw new Error("wave 1 should spawn on accept");
    let raiders = s.aliens.filter(a => a._contractId === def.id);
    if (raiders.length !== 3) throw new Error("a wave should be 3 ships: " + raiders.length);
    for (const r of raiders) { r.hp.hull = 0; this.onAlienKilled(r); }
    this.updateContracts(1 / 60);
    if (def.raidWave !== 2 || def.raidDone !== 1) throw new Error("wave 2 should spawn after a clear: " + def.raidWave + "/" + def.raidDone);
    raiders = s.aliens.filter(a => a._contractId === def.id);
    for (const r of raiders) { r.hp.hull = 0; this.onAlienKilled(r); }
    this.updateContracts(1 / 60);
    if (def.status !== "complete" || def.raidDone !== 2) throw new Error("defense should complete after the final wave");
    s.contracts.length = 0; s.aliens = []; s.loot.length = 0;
    // …and an emptied station HP pool fails it
    const def2 = mkC({ type: "defense", title: "STATION DEFENSE", raidNeeded: 2, raidWave: 0, raidDone: 0 });
    s.stationContracts[0] = [def2];
    if (!this.acceptContract(def2)) throw new Error("defense2 accept failed");
    def2.raidHp = 0;
    this.updateContracts(1 / 60);
    if (def2.status !== "failed") throw new Error("overrun station should fail the contract");
    if (s.contracts.length) throw new Error("failed defense should free the slot");
    s.aliens = []; s.escorts.length = 0;
    // each kind half done, saved and loaded: it goes on where it was and pays what it promised
    const mine = c => this.state.aliens.filter(a => a._contractId === c.id && a.state !== "DEAD"), kill = l => l.forEach(a => { a.hp.hull = 0; this.onAlienKilled(a); });
    const half = {
      faction_strike: [{ targetFaction: "vex", killsNeeded: 4, killsDone: 0 }, () => [1, 2].forEach(i => this.onContractKill({ id: "k" + i, faction: "vex" })), c => c.killsDone === 2],
      pirate_clear: [{ targetFaction: "pirate", killsNeeded: 3, killsDone: 0 }, () => this.onContractKill({ id: "k", faction: "pirate" }), c => c.killsDone === 1],
      salvage: [{ amountNeeded: 4, amountDone: 0 }, () => this.onContractItem({ tier: "rare" }), c => c.amountDone === 1],
      escort: [{ targetStationId: 1 }, () => { const e = this.state.escorts[0]; e.x += 900; e.hp.hull = 31; }, (c, was) => { const e = this.state.escorts[0]; return e.x === was.escorts[0].x && e.hp.hull === 31 && e.id === c.escortNpcId; }],
      bounty: [{ difficulty: 3, targetFaction: "krag", targetName: "Krag Warchief Dorn", targetKilled: false }, c => { const l = mine(c); kill(l.slice(1, 2)); l[0].hp.hull *= 0.4; l[0].x += 300; }, c => { const t = this.state.aliens.find(a => a.id === c.targetId); return t && t._flagship && t.name === c.targetName; }],
      defense: [{ raidNeeded: 3, raidWave: 0, raidDone: 0 }, c => { kill(mine(c)); this.updateContracts(1 / 60); kill(mine(c).slice(0, 1)); c.raidHp = 222; }, c => c.raidWave === 2 && c.raidDone === 1 && c.raidHp === 222 && mine(c).length === 2],
    };
    const ships = c => mine(c).map(a => [a.name, a.faction, a._contractShip, a.x | 0, a.y | 0, a.hp.hull.toFixed(3), a.hp.hullMax.toFixed(3), a.weapon && a.weapon.name]).join("|");
    for (const type in half) {
      this.init(); this.state.aliens = []; const [over, play, holds] = half[type], c0 = mkC({ type, title: type, reward: 4321, ...over });
      if (!this.acceptContract(c0)) throw new Error(type + ": accept failed"); play(c0);
      const was = this.state, fleet = ships(c0), blob = JSON.parse(JSON.stringify(this.serializeGame())); this.init(); if (!this.applySaveData(blob)) throw new Error("save refused");
      s = this.state; const c = s.contracts[0]; if (!c || c.status !== "active" || !holds(c, was) || ships(c) !== fleet) throw new Error(type + " after a reload: " + JSON.stringify(c) + " " + fleet + " > " + (c && ships(c)));
      if (this.openSlotBusy(s) !== true || this._newContract({ id: 0 }, 1, 1).id <= c.id) throw new Error(type + ": the slot is taken, and numbers go on");
      for (let k = 0; k < 9 && c.status === "active"; k++) { kill(mine(c)); this.onContractKill({ id: "x", faction: c.targetFaction }); this.onContractItem({ tier: "rare" }); if (s.escorts[0]) { const at = ForgeWorld.getStations()[1].pos; s.escorts[0].x = at.x; s.escorts[0].y = at.y; } this.updateContracts(1 / 60); }
      s.docked = true; s.dockStationId = 0; const purse = s.credits; if (!this.turnInContract(c) || s.credits !== purse + 4321) throw new Error(type + ": did not pay what it promised after a reload: " + c.status);
    }
    { const z = JSON.parse(JSON.stringify(this.serializeGame())); delete z.contracts; this.init(); if (!this.applySaveData(z) || this.state.contracts.length) throw new Error("an older save has no contract running"); }

    // ===== 17f) PHASE 6: NPC traders spawn/travel/flip · piracy loot + rep · galaxy map =====
    this.init(); s = this.state;
    if (!Array.isArray(s.npcTraders)) throw new Error("npcTraders missing from state");
    const civs = s.npcTraders.filter(t => t.kind !== "escort");
    if (civs.length < NPC_TRADERS.countMin || civs.length > NPC_TRADERS.countMax)
      throw new Error("civilian count: " + civs.length);
    for (const k of Object.keys(NPC_KINDS))
      if (!civs.some(t => t.kind === k)) throw new Error("missing civilian kind: " + k);
    const tug0 = civs.find(t => t.kind === "tug");
    if (tug0) this._hydrateNpc(tug0, true);
    if (!s.npcTraders.some(t => t.kind === "escort" && t.parentId === (tug0 && tug0.id)))
      throw new Error("hydrated tug should spawn drone escorts");
    for (const t of s.npcTraders) {
      if (t.type !== "trader" || t.dead) throw new Error("trader init flags");
      if (t.fromId === t.toId) throw new Error("trader route ids: " + t.fromId + "→" + t.toId);
      if (!(t.progress >= 0 && t.progress < 1) && t.kind !== "escort") throw new Error("trader spawn progress: " + t.progress);
      if (t.hp !== t.maxHp || t.shield !== t.maxShield) throw new Error("trader stat block");
      if (t.kind !== "escort" && (!Array.isArray(t.cargo) || t.cargo.length < 1 || t.cargo.length > 4))
        throw new Error("trader cargo: " + JSON.stringify(t.cargo));
      if (!(t.credits > 0)) throw new Error("trader credits: " + t.credits);
    }
    // travel: progress advances by speed/dist; hitting 1 docks them out (no U-turn)
    s.aliens = [];   // keep ambient piracy rolls out of the math
    const tr0 = s.npcTraders.find(t => t.kind !== "escort" && !t.distress) || s.npcTraders[0];
    const trId = tr0.id, trTo = tr0.toId;
    tr0.progress = 0.9999; this.updateNpcTraders(1, s);
    if (tr0.dead) throw new Error("lane traffic should recycle into a new leg, not die");
    if (tr0.id !== trId || tr0.fromId !== trTo) throw new Error("docked trader should undock from the arrival pad");
    if (tr0.toId === trTo) throw new Error("recycled trader still bound for the same pad");
    if (tr0.progress > 0.15) throw new Error("recycled progress: " + tr0.progress);
    const live = s.npcTraders.find(t => t.kind !== "escort" && !t.dead);
    if (live) {
      this._traderSyncPos(live);
      const lane = live.lane || 0;
      const dx = live.toX - live.fromX, dy = live.toY - live.fromY, d = Math.hypot(dx, dy) || 1;
      const ex = live.fromX + dx * live.progress - dy / d * lane;
      if (Math.abs(live.x - ex) > 1e-6) throw new Error("trader x not synced to progress");
    }
    s._npcSpawnT = 0;
    const before = this._civCount(s.npcTraders);
    this._refillNpcTraffic(0, s);
    if (before < NPC_TRADERS.countMax && this._civCount(s.npcTraders) <= before)
      throw new Error("fleet spawn should undock new civilians");
    {
      const routes = this._npcRouteCatalog();
      if (routes.length < 20) throw new Error("trade catalog too thin: " + routes.length);
      const stHits = {};
      for (const t of s.npcTraders) {
        if (t.dead || t.kind === "escort") continue;
        if (String(t.fromId).indexOf("st") === 0) stHits[t.fromId] = (stHits[t.fromId] || 0) + 1;
        if (String(t.toId).indexOf("st") === 0) stHits[t.toId] = (stHits[t.toId] || 0) + 1;
      }
      for (const st of ForgeWorld.getStations()) {
        if (!(stHits["st" + st.id] > 0)) throw new Error("station has no traffic: " + st.name);
      }
      const home = ForgeWorld.getStations()[0].pos;
      s.x = home.x; s.y = home.y;
      let near = 0;
      for (const t of s.npcTraders) {
        if (t.dead || t.kind === "escort") continue;
        if (this.dist(s.x, s.y, t.x, t.y) < 9000) near++;
      }
      if (near < 12) throw new Error("home lane should feel busy, nearby civs: " + near);
      if (civs.length < NPC_TRADERS.countMin) throw new Error("ghost traffic too thin for a highway: " + civs.length);
    }
    // piracy: shield soaks first, kill drops a credit orb + cargo ore orbs + −10 rep nearby
    const vic = s.npcTraders.find(t => t.kind !== "escort" && t.cargo && t.cargo.length) || s.npcTraders[1];
    const vicCr = vic.credits, vicCargo = vic.cargo.length;
    this._damageTrader(vic, 10, true);
    if (vic.dead || vic.shield !== vic.maxShield - 10 || vic.hp !== vic.maxHp) throw new Error("shield should soak first: " + vic.shield + "/" + vic.hp);
    const trLootN = s.loot.length, trRepSt = this.nearestStationInfo().station;
    const trRep0 = ForgeNPC.getReputation(trRepSt.id);
    if (typeof this.wrapTrader === "function") {
      const wtr = this.wrapTrader(vic);
      if (!wtr || wtr.kind !== "trader" || !wtr.hp) throw new Error("wrapTrader combat shell missing");
    }
    if (!this.attackTrader(vic, 99999)) throw new Error("piracy kill failed");
    if (!vic.dead) throw new Error("trader not flagged dead");
    if (s.loot.length < trLootN + 1 + vicCargo) throw new Error("trader loot drop: +" + (s.loot.length - trLootN));
    if (!(s.piracyHeat > 0)) throw new Error("piracy heat should rise on a civilian kill");
    if (!s.loot.slice(trLootN).some(L => L.credits === vicCr)) throw new Error("credit orb missing");
    if (!s.loot.slice(trLootN).some(L => NPC_TRADERS.cargoTypes.includes(L.ore))) throw new Error("cargo ore orbs missing");
    if (ForgeNPC.getReputation(trRepSt.id) !== trRep0 + NPC_TRADERS.repPenalty)
      throw new Error("piracy rep penalty: " + ForgeNPC.getReputation(trRepSt.id));
    if (!toasts.some(t => t.text.indexOf("Pirate!") === 0)) throw new Error("piracy toast missing");
    {
      const px = s.x, py = s.y;
      const miner = this._spawnCivilian("miner", { x: s.x + 40, y: s.y }, { noEscorts: true, progress: 0 });
      const tug = this._spawnCivilian("tug", { x: s.x + 80, y: s.y }, { noEscorts: true, progress: 0 });
      const nLoot = s.loot.length;
      this.attackTrader(miner, 99999);
      const minerDrop = s.loot.slice(nLoot);
      if (!minerDrop.some(L => L.ore)) throw new Error("miner should dump ore");
      if (!minerDrop.some(L => L.item)) throw new Error("miner should dump a module");
      const n2 = s.loot.length;
      this.attackTrader(tug, 99999);
      const tugDrop = s.loot.slice(n2);
      if (!tugDrop.some(L => L.item && (L.item.tier === "unique" || L.item.tier === "elite")))
        throw new Error("tug should drop unique/elite loot");
      const heat0 = s.piracyHeat;
      const st = this.nearestStationInfo().station;
      s.credits = 5000;
      this.settlePiracyDock("station", st.pos.x, st.pos.y);
      const expectedFine = Math.min(PIRACY.maxFine, Math.floor(heat0) * PIRACY.finePerStar);
      if (s.credits !== 5000 - Math.min(5000, expectedFine)) throw new Error("piracy station fine: " + (5000 - s.credits));
      if (s.piracyHeat !== 0) throw new Error("dock should clear heat");
      s.piracyHeat = 3; s.piracyHeatT = 10;
      const pr = politicalRegionAt(st.pos.x, st.pos.y);
      const prevCtl = pr.controller;
      setRegionController(pr.id, "player");
      s.credits = 5000;
      this.settlePiracyDock("station", st.pos.x, st.pos.y);
      if (s.credits !== 5000) throw new Error("owned-space station should waive piracy fine");
      setRegionController(pr.id, prevCtl);
      s.piracyHeat = 2.2; s.piracyHeatT = 8; s._piracyWaveT = 0;
      s.docked = false; s.dead = false; s.atStation = false;
      s.x = st.pos.x + 400; s.y = st.pos.y;
      const aN = s.aliens.length;
      this.updatePiracyHeat(0.05, s);
      if (s.aliens.length <= aN) throw new Error("heat ≥2 should warp a response wing");
      if (!s.aliens.slice(aN).every(a => a._heatResponse && a._warpIn))
        throw new Error("response wing should warp in");
      if (!s.aliens.slice(aN).every(a => a.name === "Navy Response"))
        throw new Error("faction space should send navy, not mercs");
      s.aliens.length = aN;
      s.piracyHeat = 2.2; s._piracyWaveT = 0;
      const well = s.outposts.find(o => o.owner === "player") || s.outposts[0];
      if (well) { well.owner = "player"; well.faction = "player"; }
      if (this.rebuildPoliticalGeometry) this.rebuildPoliticalGeometry();
      s.x = well.x; s.y = well.y;
      this.updatePiracyHeat(0.05, s);
      if (!s.aliens.slice(aN).length) throw new Error("owned space should still send a response");
      if (!s.aliens.slice(aN).every(a => a.name === "Merc Interdictor"))
        throw new Error("owned space should send mercs: " + (s.aliens[aN] && s.aliens[aN].name));
      s.aliens.length = aN;
      s.x = px; s.y = py;
    }
    for (let k = 0; k < 40; k++) this.updateNpcTraders(1 / 30, s);
    if (s.npcTraders.includes(vic)) throw new Error("dead trader not culled after flash");
    // credit orb pickup banks directly
    const trOrb = s.loot.find(L => L.credits === vicCr);
    const trCr0 = s.credits; s.x = trOrb.x; s.y = trOrb.y;
    this.updateLoot(1 / 60);
    if (s.credits !== trCr0 + vicCr) throw new Error("credit orb not banked: " + (s.credits - trCr0));
    // a dropped module drifts to a ship near it, waiting or passing; further off, and with a full hold, it stays put
    { const hold = s.inventory, at = [s.x, s.y, s.vx, s.vy], R = CONFIG.lootDriftR, item = ForgeItemSystem.generateItem(Object.keys(ForgeItemSystem.DB.bases)[0], "normal", { rng: () => 0.5 });
      const pass = (what, vx, off, n = 0) => { s.inventory = Array(n).fill(item); s.loot = [{ x: 0, y: off, vx: 0, vy: 0, t: 0, ...what }]; s.x = vx ? -400 : 0; s.y = 0; s.vx = vx; s.vy = 0; const L = s.loot[0], v = [];
        for (let i = 0; i < 480 && s.loot.length; i++) { s.x += vx / 60; this.updateLoot(1 / 60); v.push(Math.hypot(L.vx, L.vy)); } return { got: !s.loot.length, moved: Math.hypot(L.x, L.y - off), v, t: L.t }; };
      const still = pass({ item }, 0, R - 5); if (!still.got || s.inventory.length !== 1) throw new Error("a drop near the ship must come aboard");
      if (still.v[still.v.length - 1] < still.v[20] * 1.5) throw new Error("a drop must come faster the closer it is: " + still.v.map(Math.round));
      if (!pass({ item }, 60, 200).got || !pass({ item }, 400, 150).got) throw new Error("a drop must reach a slow and a passing ship");
      if (!pass({ credits: 5 }, 0, R - 5, s.inventoryMax).got) throw new Error("gold must come aboard too, also with a full hold");
      if (pass({ item }, 0, R + 5).moved) throw new Error("a drop out of reach must stay put");
      if (pass({ ore: "gold" }, 0, R / 2).moved) throw new Error("ore does not drift");
      const kept = pass({ item }, 0, 30, s.inventoryMax); if (kept.got || kept.moved || kept.t > 1e-6 || s.inventory.length !== s.inventoryMax || !s.holdTold) throw new Error("a full hold must leave the drop where it is and say so");
      if (pass({ item }, 200, 100, s.inventoryMax).moved || s.holdTold) throw new Error("a full hold must not drag a drop along");
      s.inventory = hold; [s.x, s.y, s.vx, s.vy] = at; s.loot = []; }
    // galaxy map: open pauses pilot input while the loop keeps ticking; close restores
    this.openGalaxyMap();
    if (!s.galaxyMapOpen) throw new Error("galaxy map did not open");
    input.ax = 1; input.ay = 0;
    for (let k = 0; k < 3; k++) step();   // must not throw with the map up
    if (s.thrusting || s.charge > 0.05) throw new Error("map must pause thrust input");
    input.ax = 0;
    this.closeGalaxyMap();
    if (s.galaxyMapOpen) throw new Error("galaxy map did not close");
    step();
    input.mapToggle = true; step();       // toggle path through update()
    if (!s.galaxyMapOpen) throw new Error("mapToggle did not open the map");
    input.mapToggle = true; step();
    if (s.galaxyMapOpen) throw new Error("mapToggle did not close the map");

    // ===== 17g) PHASE 5 FLEET: buildDrone · wing cap · formation · combat AI ·
    // repair/retreat · remove · permanent death =====
    // Starter Vulture is 1-drone; multi-escort AI tests use a 3-wing hull.
    this.init(); s = this.state;
    if (!Array.isArray(s.playerFleet) || s.playerFleet.length) throw new Error("playerFleet not empty on init");
    s.dockStationId = 0; s.aliens = []; s.docked = true;
    // Free mid-tier 3-wing hull for escort AI tests (Warbarge: escortSlots 3)
    const wingHull = CONFIG.hulls.krag_warbarge;
    const wingShip = {
      id: 99, hullKey: "krag_warbarge", name: wingHull.name,
      slots: new Array(wingHull.equipSlots || 4).fill(null),
    };
    s.ships.push(wingShip);
    if (!this.switchActiveShip(99).ok) throw new Error("switch to warbarge for fleet test failed");
    if (this.escortCap() !== 3) throw new Error("warbarge escortCap must be 3, got " + this.escortCap());
    const mkCompanion = (tier) => {
      s.credits += 500;
      for (const m of DRONES.tiers[tier].materials) s.refinedBars[m.type] = (s.refinedBars[m.type] || 0) + m.n;
      const r = this.buildDrone(tier);
      if (!r.ok) throw new Error("buildDrone failed: " + r.reason);
      return r.drone;
    };
    const fd = mkCompanion(1);
    if (s.playerFleet[0] !== fd) throw new Error("drone did not enter playerFleet");
    if (fd.role !== "escort" || fd.formationIdx !== 0 || fd.state !== "follow" || fd.targetAlienId !== null || fd.tier !== 1)
      throw new Error("fleet fields: " + JSON.stringify([fd.role, fd.formationIdx, fd.state, fd.targetAlienId, fd.tier]));
    if (fd.offsetX !== -80 || fd.offsetY !== 0) throw new Error("slot-0 offset: " + fd.offsetX + "," + fd.offsetY);
    for (let k = 1; k < 3; k++) mkCompanion(0);
    if (s.playerFleet.length !== 3) throw new Error("fleet should hold 3: " + s.playerFleet.length);
    if (this.escorts(s).some((d, k) => d.formationIdx !== k)) throw new Error("formation indices not 0–2");
    // builds beyond the 3-slot escort wing overflow into the hangar until ownedMax, then block
    const four = this.buildDrone(0);
    if (four.ok) throw new Error("4th build must fail unpaid");
    const hangDrones = [];
    for (let k = 3; k < DRONES.ownedMax; k++) hangDrones.push(mkCompanion(0));
    if (hangDrones.some(d => d.role !== "hangar")) throw new Error("overflow drones must wait in hangar");
    if (hangDrones.some(d => d.formationIdx !== null)) throw new Error("hangar drones must not hold formation slots");
    if (s.playerFleet.length !== DRONES.ownedMax) throw new Error("owned list should hold ownedMax: " + s.playerFleet.length);
    s.credits += 500; for (const m of DRONES.tiers[0].materials) s.refinedBars[m.type] = (s.refinedBars[m.type] || 0) + m.n;
    if (this.buildDrone(0).ok) throw new Error("build beyond ownedMax must be blocked");
    if (s.playerFleet.length !== DRONES.ownedMax) throw new Error("blocked build must not grow the owned list");
    const hang1 = hangDrones[0];
    const hangX = hang1.x, hangY = hang1.y;
    this.updateFleet(0.5, s);
    if (hang1.x !== hangX || hang1.y !== hangY) throw new Error("hangar drone moved");
    const foeFl = ForgeFaction.generateAlienShip("vex", "normal", { rng: rnd, x: s.x + 200, y: s.y });
    s.aliens = [foeFl];
    s.scanList = [{ id: foeFl.id }]; s.scanActiveId = foeFl.id;
    fd.x = s.x + 50; fd.y = s.y; fd.wcd = 0;
    const foeHp0 = foeFl.hp.shield + foeFl.hp.armor + foeFl.hp.hull;
    this.updateFleet(0.016, s);
    if (fd.state !== "attack" || fd.targetAlienId !== foeFl.id) throw new Error("fleet did not acquire: " + fd.state);
    if (!(foeFl.hp.shield + foeFl.hp.armor + foeFl.hp.hull < foeHp0)) throw new Error("fleet weapon applyDamage not applied");
    if (!(fd.wcd > 0)) throw new Error("fleet weapon cooldown not set");
    const foeFl2 = ForgeFaction.generateAlienShip("krag", "normal", { rng: rnd, x: s.x + 260, y: s.y });
    s.aliens.push(foeFl2);
    s.scanList = [{ id: foeFl.id }, { id: foeFl2.id }];
    s.scanActiveId = null;
    const fd2 = s.playerFleet[1];
    fd2.x = s.x + 40; fd2.y = s.y; fd2.state = "follow"; fd2.targetAlienId = null;
    fd.state = "follow"; fd.targetAlienId = null;
    this.updateFleet(0.016, s);
    if (fd2.targetAlienId !== foeFl2.id && fd.targetAlienId !== foeFl2.id)
      throw new Error("fleet drones did not pick scanned contacts: " + fd.targetAlienId + "/" + fd2.targetAlienId);
    if (fd.targetAlienId === fd2.targetAlienId) throw new Error("fleet drones did not spread scanned targets");
    s.aliens = s.aliens.filter(a => a !== foeFl);
    this.updateFleet(0.016, s);
    if (fd.targetAlienId === foeFl.id) throw new Error("dead target not cleared");
    s.aliens = [];
    for (const d of s.playerFleet) { d.targetAlienId = null; d.state = "follow"; }
    // Radio leash ≈ missile range: far hostiles (and a sticky scan lock) must not pull the wing.
    if (!(this.radioControlRange() > 0)) throw new Error("radioControlRange missing");
    if (Math.abs(this.radioControlRange() - FLEET.radioRange) > 1)
      throw new Error("base radio should match FLEET.radioRange, got " + this.radioControlRange());
    const farFl = ForgeFaction.generateAlienShip("vex", "normal", { rng: rnd, x: s.x + 8000, y: s.y });
    s.aliens = [farFl];
    fd.x = s.x + 50; fd.y = s.y; fd.hp = fd.maxHp; fd.shield = fd.maxShield;
    fd.state = "follow"; fd.targetAlienId = null;
    this.updateFleet(0.016, s);
    if (fd.state === "attack" || fd.targetAlienId === farFl.id)
      throw new Error("fleet acquired out-of-radio hostile: " + fd.state);
    s.scanActiveId = farFl.id;
    fd.state = "attack"; fd.targetAlienId = farFl.id;
    this.updateFleet(0.016, s);
    if (fd.targetAlienId === farFl.id || fd.state === "attack")
      throw new Error("scan lock must not send drones past radio range");
    s.scanActiveId = null; s.scanList = [];
    const sneakFl = ForgeFaction.generateAlienShip("nox", "normal", { rng: rnd, x: s.x + 180, y: s.y });
    s.aliens = [sneakFl];
    fd.state = "follow"; fd.targetAlienId = null;
    this.updateFleet(0.016, s);
    if (fd.state === "attack" || fd.targetAlienId === sneakFl.id)
      throw new Error("fleet must ignore hostiles that are not on the scan list");
    const nearFl = ForgeFaction.generateAlienShip("krag", "normal", { rng: rnd, x: s.x + 200, y: s.y });
    s.aliens = [nearFl];
    s.scanList = [{ id: nearFl.id }]; s.scanActiveId = nearFl.id;
    fd.state = "follow"; fd.targetAlienId = null;
    this.updateFleet(0.016, s);
    if (fd.state !== "attack" || fd.targetAlienId !== nearFl.id)
      throw new Error("scanned in-radio hostile should still acquire");
    const link = ForgeItemSystem.generateItem("command_link", "normal", { ilvl: 1, rng: rnd });
    if (!link || !(link.base_stats && link.base_stats.radio_range_pct > 0))
      throw new Error("command_link missing radio_range_pct");
    const linkEq = ForgeEquipment.equip(0, link);
    if (!linkEq.ok) throw new Error("equip command_link failed: " + (linkEq && linkEq.reason));
    this.recomputeDerived();
    const boostedRadio = this.radioControlRange();
    if (!(boostedRadio > FLEET.radioRange * 1.2))
      throw new Error("command_link should raise radio range, got " + boostedRadio);
    ForgeEquipment.unequip(linkEq.index); this.recomputeDerived();
    if (Math.abs(this.radioControlRange() - FLEET.radioRange) > 1)
      throw new Error("unequip command_link should restore base radio");
    s.aliens = [];
    for (const d of s.playerFleet) { d.targetAlienId = null; d.state = "follow"; }
    fd.hp = fd.maxHp * 0.2; fd.shield = fd.maxShield;
    this.updateFleet(0.016, s);
    if (fd.state !== "repair" || fd.targetAlienId !== null) throw new Error("low hp should enter repair: " + fd.state);
    const hpR0 = fd.hp;
    for (let k = 0; k < 60; k++) this.updateFleet(1 / 60, s);
    if (!(fd.hp > hpR0)) throw new Error("repair module did not tick hull");
    fd.hp = fd.maxHp * 0.85; this.updateFleet(0.016, s);
    if (fd.state !== "follow") throw new Error("repaired drone should resume follow: " + fd.state);
    fd.shield = 0; fd.hp = fd.maxHp * 0.4;
    this.updateFleet(0.016, s);
    if (fd.state !== "retreat") throw new Error("dry shield + low hull should retreat: " + fd.state);
    fd.hp = fd.maxHp * 0.6; this.updateFleet(0.016, s);
    if (fd.state === "retreat") throw new Error("recovered drone stuck in retreat");
    fd.shield = fd.maxShield; fd.hp = fd.maxHp;
    fd.state = "follow";
    fd.hp = Math.max(1, fd.maxHp * 0.2); fd.shield = 0; fd.fuel = 0; fd.state = "repair";
    const patched = this.repairDronesOnDock();
    if (!(patched >= 1)) throw new Error("repairDronesOnDock should patch a hurt wing");
    if (fd.hp !== fd.maxHp || fd.shield !== fd.maxShield || fd.fuel !== fd.maxFuel)
      throw new Error("dock must fully repair fleet drones");
    if (fd.state !== "follow" || fd.targetAlienId !== null)
      throw new Error("dock repair should return drones to follow");
    fd.state = "follow"; fd.x = s.x + 600; fd.y = s.y; fd.vx = fd.vy = 0;
    const slotFl = this.fleetSlotPos(fd, s);
    if (Math.abs(slotFl.x - (s.x - 80)) > 1 || Math.abs(slotFl.y - s.y) > 1) throw new Error("slot-0 world pos: " + JSON.stringify(slotFl));
    const dSlot0 = this.dist(fd.x, fd.y, slotFl.x, slotFl.y);
    for (let k = 0; k < 300; k++) {
      this.updateFleet(1 / 60, s);
      if (Math.hypot(fd.vx, fd.vy) > FLEET.maxSpeed + 1e-6) throw new Error("fleet speed clamp broken: " + Math.hypot(fd.vx, fd.vy));
    }
    if (!(this.dist(fd.x, fd.y, slotFl.x, slotFl.y) < Math.min(60, dSlot0))) throw new Error("drone did not converge on its slot");
    if (!this.removeFromFleet(0)) throw new Error("fleet remove failed");
    if (s.playerFleet.length !== DRONES.ownedMax - 1) throw new Error("remove counts wrong: " + s.playerFleet.length);
    if (this.escorts(s).some((d, k) => d.formationIdx !== k)) throw new Error("formation not re-packed after remove");
    if (this.escorts(s).length !== 2) throw new Error("escort count after remove: " + this.escorts(s).length);
    s.docked = true;
    const hangDr = s.playerFleet.find(d => d.role === "hangar");
    const hangIdx = s.playerFleet.indexOf(hangDr);
    if (!this.setDroneRole(hangIdx, "escort").ok) throw new Error("hangar→escort with a free slot must work");
    if (this.escorts(s).length !== 3) throw new Error("promotion should fill the wing");
    if (this.setDroneRole(s.playerFleet.indexOf(s.playerFleet.find(d => d.role === "hangar")), "escort").ok)
      throw new Error("4th escort must be blocked at the wing cap");
    // one-way trade run: dispatch to a chosen station, payout ∝ distance, and on
    // arrival the drone parks as "claim" until the player banks the payout
    s.docked = true;
    // all 8 outposts are tradeable even while UNCHARTED (follow the convoy to
    // discover them); the picker just flags the undiscovered ones. Prove it with
    // the spare hangar drone so the escort wing below is unaffected.
    const allStations = ForgeWorld.getStations();
    if (allStations.filter(st => !st.discovered).length < 1) throw new Error("test needs some undiscovered stations at init");
    const openDests = this.tradeDestinations();
    if (openDests.length !== allStations.length - 1) throw new Error("all stations minus origin must be tradeable regardless of discovery: " + openDests.length);
    const unchartedDest = openDests.find(dd => !dd.discovered);
    if (!unchartedDest) throw new Error("uncharted stations must appear as trade destinations");
    const spareHangar = s.playerFleet.find(d => d.role === "hangar");
    if (spareHangar) {
      if (!this.sendOnTradeRun(s.playerFleet.indexOf(spareHangar), unchartedDest.id).ok) throw new Error("dispatch to an uncharted station must succeed");
      if (ForgeWorld.getStations().find(st => st.id === unchartedDest.id).discovered) throw new Error("dispatching a drone must NOT auto-discover the destination");
    }
    ForgeWorld.getStations().forEach(st => { st.discovered = true; });
    const dests = this.tradeDestinations();
    if (!dests.length) throw new Error("trade destinations should list stations");
    if (dests.some((a, i) => i > 0 && a.dist < dests[i - 1].dist)) throw new Error("destinations should sort by distance");
    const nearDst = dests[0], farDst = dests[dests.length - 1];
    if (!(farDst.payout > nearDst.payout)) throw new Error("farther destination must pay more (payout ∝ distance)");
    if (Math.abs(nearDst.payout - Math.round(nearDst.dist * DRONES.tradeCrPerUnit)) > 0.5) throw new Error("payout not distance-scaled");
    const escDr = this.escorts(s)[0], escDrIdx = s.playerFleet.indexOf(escDr);
    const creditsPre = s.credits;
    const disp = this.sendOnTradeRun(escDrIdx, farDst.id);
    if (!disp.ok || disp.payout !== farDst.payout) throw new Error("escort trade dispatch failed");
    if (escDr.role !== "trade" || escDr.formationIdx !== null) throw new Error("trade run must vacate the formation slot");
    if (this.escorts(s).length !== 2) throw new Error("wing should shrink while trading");
    if (this.sendOnTradeRun(escDrIdx, nearDst.id).ok) throw new Error("a flying drone can't take a second mission");
    // mid-flight: progress advances by wall clock, no payout yet
    escDr.departMs = this._nowMs() - 1000; escDr.arriveMs = this._nowMs() + 1000;
    this.updateFleet(0.05, s);
    if (!(escDr.progress > 0.3 && escDr.progress < 0.7)) throw new Error("wall-clock progress mid-flight: " + escDr.progress);
    if (s.credits !== creditsPre) throw new Error("payout must not bank before arrival");
    // force arrival → payout held, drone parks as claim (not auto-banked)
    // (surviveP pinned like the convoy test below — the parking contract must not
    //  flake on the global rnd stream, which any content addition shifts)
    escDr.surviveP = 1;
    escDr.arriveMs = this._nowMs() - 1;
    this.updateFleet(0.05, s);
    if (escDr.role !== "claim" || escDr.state !== "follow") throw new Error("arrived trade drone should await claim: " + escDr.role);
    if (escDr.stationId !== farDst.id) throw new Error("arrived drone should note its destination station");
    if (s.credits !== creditsPre) throw new Error("arrival must NOT auto-bank — player claims later");
    if (escDr.payout !== farDst.payout) throw new Error("claim holds the route payout");
    if (escDr.arriveMs != null) throw new Error("flight clocks should clear on arrival");
    if (this.escorts(s).some((d, k) => d.formationIdx !== k)) throw new Error("formation not re-packed on arrival");
    // claim → bank + park hangar
    const claimIdx = s.playerFleet.indexOf(escDr);
    const claimR = this.claimTradePayout(claimIdx);
    if (!claimR.ok || claimR.payout !== farDst.payout) throw new Error("claimTradePayout failed: " + JSON.stringify(claimR));
    if (s.credits !== creditsPre + farDst.payout) throw new Error("claim must bank exactly the payout");
    if (escDr.role !== "hangar") throw new Error("claim should park the drone in the hangar");
    if (escDr.payout != null || escDr.toId != null) throw new Error("trade fields not cleared on claim");
    if (this.claimTradePayout(claimIdx).ok) throw new Error("double-claim must fail");
    // reversible drone modules: any module fits any free slot (untyped), the
    // module remembers its source item, and unfit returns it to cargo
    const modItem = ForgeItemSystem.generateItem("laser", "rare", { ilvl: 2, rng: ForgeItemSystem.seedRng(5) });
    s.inventory.push(modItem);
    const invModN = s.inventory.length;
    const dr0 = s.playerFleet[0], preLen = dr0.loadout.length;
    if (preLen >= DRONES.slotCount) throw new Error("test drone has no free slot");
    if (!this.fleetSwapModule(0, preLen, s.inventory.length - 1)) throw new Error("drone module fit failed");
    if (s.inventory.length !== invModN - 1) throw new Error("fit must consume the cargo item");
    const fitIdx = dr0.loadout.findIndex(m => m && m.srcItem === modItem);
    if (fitIdx < 0) throw new Error("module must remember its source item");
    // untyped slots: a weapon can share the rack with the factory weapon (glass cannon)
    if (dr0.loadout.filter(m => m.type === "weapon").length < 2) throw new Error("weapon must fit alongside another weapon");
    if (!this.fleetUnequipModule(0, fitIdx)) throw new Error("drone module unequip failed");
    if (!s.inventory.includes(modItem)) throw new Error("unequip must return the item to cargo");
    // factory built-ins can now be removed too — frees the slot, nothing returns to cargo
    const facLen = dr0.loadout.length, facInv = s.inventory.length;
    if (!this.fleetUnequipModule(0, 0)) throw new Error("factory module should now unequip");
    if (dr0.loadout.length !== facLen - 1) throw new Error("factory unequip must free the slot");
    if (s.inventory.length !== facInv) throw new Error("factory unequip must not add a cargo item");
    // reorder: fit two modules, swap their slots
    s.inventory.push(ForgeItemSystem.generateItem("laser", "rare", { ilvl: 2, rng: ForgeItemSystem.seedRng(6) }));
    s.inventory.push(ForgeItemSystem.generateItem("cannon", "rare", { ilvl: 2, rng: ForgeItemSystem.seedRng(7) }));
    this.fleetSwapModule(0, dr0.loadout.length, s.inventory.length - 2);
    this.fleetSwapModule(0, dr0.loadout.length, s.inventory.length - 1);
    const dslot0 = dr0.loadout[0], dslot1 = dr0.loadout[1];
    if (!this.fleetReorderModule(0, 0, 1)) throw new Error("drone module reorder failed");
    if (dr0.loadout[0] !== dslot1 || dr0.loadout[1] !== dslot0) throw new Error("reorder must swap the two slots");

    // ===== 17h) MULTI-SHIP: unlock gates · buyShipUpgrade module transfer ·
    // switch conservation · inactive refits =====
    this.init(); s = this.state;
    if (s.ships.length !== 1 || s.activeShipId !== 1 || s.ships[0].hullKey !== "vulture") throw new Error("ship registry boot state");
    if (s.ships[0].slots.filter(Boolean).length !== 3) throw new Error("starter loadout not mirrored into the ship record");
    if ((CONFIG.hulls.vulture.equipSlots || 0) !== 5 || (CONFIG.hulls.vulture.systemSlots || 0) !== 3
        || (CONFIG.hulls.vulture.escortSlots || 0) !== 1)
      throw new Error("vulture must be 5 equip / 3 systems / 1 escort");
    if (this.escortCap() !== 1) throw new Error("starter escortCap must be 1");
    s.docked = true;
    if (this.buyShip("vulture").ok) throw new Error("starter hull must not be for sale");
    // progression gates: a fresh pilot sees LOCKED regardless of purse
    s.credits = 500000;
    if (this.shipUnlockStatus("atlas").unlocked) throw new Error("atlas must boot locked");
    if (this.buyShip("atlas").ok) throw new Error("locked hull must not sell");
    s.maxDangerReached = 3;                       // atlas unlock: danger 3+
    if (!this.shipUnlockStatus("atlas").unlocked) throw new Error("danger 3 must unlock the atlas");
    s.credits = 100;
    if (this.buyShip("atlas").ok) throw new Error("broke buyShip must fail");
    s.credits = 60000;
    // upgrade: fitted modules ride along (clipped to new rack if smaller), old rack empties
    const rackIds = ForgeEquipment.getEquipped().slots.filter(Boolean).map(i => i.id).join();
    const invPreSwitch = s.inventory.length;
    s.hp.shield = 10; s.hp.hull = 100;
    const shipBuy = this.buyShipUpgrade("atlas");
    if (!shipBuy.ok) throw new Error("atlas upgrade failed: " + shipBuy.reason);
    if (s.credits !== 60000 - CONFIG.hulls.atlas.cost.credits) throw new Error("upgrade credits not deducted");
    if (s.activeShipId !== shipBuy.ship.id) throw new Error("upgrade must switch to the new hull");
    if (ForgeEquipment.getEquipped().slots.filter(Boolean).map(i => i.id).join() !== rackIds) throw new Error("modules must transfer to the new ship");
    if (s.ships[0].slots.some(Boolean)) throw new Error("old hull must hand its modules over");
    if (s.inventory.length !== invPreSwitch) throw new Error("upgrade leaked items into cargo");
    if (s.derived.hullMax !== CONFIG.hulls.atlas.baseShip.hullMax) throw new Error("derived stats must follow the atlas hull");
    if (s.hp.hull !== s.hp.hullMax || s.hp.shield !== s.hp.shieldMax || s.hp.armor !== s.hp.armorMax) throw new Error("upgrade must restore full health");
    if (this.escortCap() !== 2) throw new Error("atlas escortCap must be 2");
    if (this.buyShip("atlas").ok) throw new Error("duplicate hull must be refused");
    // aegis gates on captures / danger 6
    if (this.shipUnlockStatus("aegis").unlocked) throw new Error("aegis must still be locked early");
    s.capturedOutpostCount = 8;
    if (!this.shipUnlockStatus("aegis").unlocked) throw new Error("8 captures must unlock the aegis");
    ForgeEquipment.activateSkill(1);
    s.docked = false;
    if (this.switchActiveShip(1).ok) throw new Error("undocked switch must be refused");
    s.docked = true;
    if (!this.switchActiveShip(1).ok) throw new Error("switch back to the vulture failed");
    if (!ForgeEquipment.getEquipped().slots.every(x => x === null)) throw new Error("vulture rack should now be empty");
    if (s.derived.hullMax !== CONFIG.hulls.vulture.baseShip.hullMax) throw new Error("derived not back on the vulture hull");
    if (ForgeEquipment.getSkillState().some(sk => sk.active)) throw new Error("skills must deactivate on switch");
    if (!this.switchActiveShip(shipBuy.ship.id).ok) throw new Error("switch to atlas failed");
    if (ForgeEquipment.getEquipped().slots.filter(Boolean).map(i => i.id).join() !== rackIds) throw new Error("atlas rack not restored");
    if (s.hp.hullMax !== CONFIG.hulls.atlas.baseShip.hullMax || s.fuel > s.fuelMax + 1e-9) throw new Error("hp/fuel not resynced on switch");
    if (s.inventory.length !== invPreSwitch) throw new Error("switch leaked items into cargo");
    const vultureShip = s.ships.find(sh => sh.hullKey === "vulture");
    const spareItem = ForgeItemSystem.generateItem("shield_extender", "rare", { ilvl: 3, rng: ForgeItemSystem.seedRng(9) });
    s.inventory.push(spareItem);
    const rackSnap = ForgeEquipment.getEquipped().slots.filter(Boolean).map(i => i.id).join();
    if (!this.loadoutEquip(vultureShip.id, s.inventory.length - 1, null)) throw new Error("inactive-ship equip failed");
    if (vultureShip.slots[2] !== spareItem || s.inventory.includes(spareItem)) throw new Error("inactive equip must move item cargo→slots");
    if (ForgeEquipment.getEquipped().slots.filter(Boolean).map(i => i.id).join() !== rackSnap) throw new Error("inactive refit touched the live rack");
    const prevSlots = vultureShip.slots.slice();
    const dl = this._loShipDeltas(vultureShip, new Array(this.hullEquipSlots(CONFIG.hulls.vulture)).fill(null));
    if (!dl.some(x => x.label === "Shield" && x.to < x.from)) throw new Error("delta preview should report the shield loss");
    if (vultureShip.slots.join() !== prevSlots.join()) throw new Error("delta preview mutated ship slots");
    if (ForgeEquipment.getEquipped().slots.filter(Boolean).map(i => i.id).join() !== rackSnap) throw new Error("delta preview touched the live rack");
    if (!this.loadoutUnequip(vultureShip.id, 2)) throw new Error("inactive-ship unequip failed");
    if (!s.inventory.includes(spareItem)) throw new Error("inactive unequip must return the item");
    // endgame wings: top tier ≥4, only Eclipse has 6
    if ((CONFIG.hulls.aegis.escortSlots || 0) < 4) throw new Error("aegis should field a 4-drone wing");
    if ((CONFIG.hulls.krag_dreadnought.escortSlots || 0) < 4) throw new Error("dread should field a 4-drone wing");
    if ((CONFIG.hulls.vex_executor.escortSlots || 0) < 4) throw new Error("executor should field a 4-drone wing");
    if ((CONFIG.hulls.nox_eclipse.escortSlots || 0) !== 6) throw new Error("eclipse is the only 6-drone crown deck");

    // ===== 17i) TRADE CONVOYS: stacked payout · survival scaling · casualties =====
    this.init(); s = this.state;
    s.docked = true; s.dockStationId = 0;
    ForgeWorld.getStations().forEach(st => { st.discovered = true; });
    const cvGive = (t) => { s.credits += 500; for (const m of DRONES.tiers[t].materials) s.refinedBars[m.type] = (s.refinedBars[m.type] || 0) + m.n; };
    for (let k = 0; k < DRONES.ownedMax; k++) { cvGive(0); if (!this.buildDrone(0).ok) throw new Error("convoy test build " + k); }
    // 3 are escorts, the rest hangar; move all escorts to the hangar so we have a pool
    this.escorts(s).slice().forEach(d => this.setDroneRole(s.playerFleet.indexOf(d), "hangar"));
    if (s.playerFleet.some(d => d.role !== "hangar")) throw new Error("convoy setup: all drones should be hangar");
    // payout math: full first share + 90% each extra → 2 ships double a route ≈ ×1.9
    const perShip0 = 2000;
    if (this._convoyTotal(perShip0, 1) !== 2000) throw new Error("solo convoy total must equal per-ship");
    if (this._convoyTotal(perShip0, 2) !== 3800) throw new Error("2-ship convoy total should be 3800 (10% fleet penalty): " + this._convoyTotal(perShip0, 2));
    // survival rises with convoy size and tier, capped
    if (!(this._convoySurvive(1, 0) < this._convoySurvive(3, 0))) throw new Error("bigger convoy must be safer");
    if (!(this._convoySurvive(1, 0) < this._convoySurvive(1, 2))) throw new Error("higher tier must be safer");
    if (this._convoySurvive(5, 2) > DRONES.surviveCap + 1e-9) throw new Error("survival must cap");
    // eligibility guards (a convoy run is capped separately at DRONES.tradeConvoyMax,
    // independent of the ownership cap DRONES.ownedMax)
    if (this.launchTradeConvoy([], 3).ok) throw new Error("empty convoy must fail");
    if (this.launchTradeConvoy([0, 1], 0).ok) throw new Error("convoy to the origin station must fail");
    // (the tradeConvoyMax length guard short-circuits before destId is ever resolved, so any id works here)
    if (DRONES.ownedMax > DRONES.tradeConvoyMax &&
        this.launchTradeConvoy(Array.from({ length: DRONES.ownedMax }, (_, i) => i), 3).ok)
      throw new Error("convoy larger than tradeConvoyMax must be rejected");
    // launch a 2-ship convoy to a chosen station
    const dest = this.tradeDestinations()[3];
    const perShipD = this._tradePerShip(ForgeWorld.getStations().find(st => st.id === dest.id));
    const expectTotal = this._convoyTotal(perShipD, 2), expectShare = Math.round(expectTotal / 2);
    const convoy = this.launchTradeConvoy([0, 1], dest.id);
    if (!convoy.ok || convoy.count !== 2 || convoy.total !== expectTotal) throw new Error("convoy launch payout: " + JSON.stringify(convoy));
    const flying = s.playerFleet.filter(d => d.role === "trade");
    if (flying.length !== 2) throw new Error("both convoy ships should be flying");
    if (flying[0].convoyId == null || flying[0].convoyId !== flying[1].convoyId) throw new Error("convoy ships must share a convoyId");
    if (flying.some(d => d.payout !== expectShare)) throw new Error("each convoy ship should carry an equal share");
    if (flying.some(d => d.laneOffset === undefined)) throw new Error("convoy ships need a lane offset for spread");
    if (this.launchTradeConvoy([0], dest.id).ok) throw new Error("a flying (non-hangar) drone can't be re-convoyed");
    if (this.launchTradeConvoy([2], dest.id).ok) throw new Error("second convoy on the same directed route must be refused");
    const destBack = this.tradeDestinations().find(dd => dd.id === s.dockStationId);
    // opposite directed lane is a different lock — send hangar leftover the other way from dest
    // (we're still docked at origin, so B→A isn't launchable from here; just assert lock keys differ)
    if (this._laneKey(s.dockStationId, dest.id) === this._laneKey(dest.id, s.dockStationId))
      throw new Error("directed lock keys must distinguish A→B from B→A");
    // arrival, all survive → both await claim with shares held (not auto-banked)
    const credB = s.credits;
    flying.forEach(d => { d.surviveP = 1; d.departMs = this._nowMs() - 1000; d.arriveMs = this._nowMs() - 1; });
    this.updateFleet(0.05, s);
    if (s.credits !== credB) throw new Error("surviving convoy must not auto-bank: " + (s.credits - credB));
    const claimers = s.playerFleet.filter(d => d.role === "claim");
    if (claimers.length !== 2) throw new Error("arrived convoy should await claim (2): " + claimers.length);
    if (claimers.some(d => d.payout !== expectShare)) throw new Error("claim holds should match share");
    // claim each → bank both shares, both park hangar
    while (s.playerFleet.some(d => d.role === "claim")) {
      const i = s.playerFleet.findIndex(d => d.role === "claim");
      if (!this.claimTradePayout(i).ok) throw new Error("convoy claim failed at " + i);
    }
    if (s.credits !== credB + expectShare * 2) throw new Error("claiming convoy should bank both shares: " + (s.credits - credB));
    if (s.playerFleet.filter(d => d.role === "hangar").length !== DRONES.ownedMax) throw new Error("claimed convoy should park (all " + DRONES.ownedMax + " hangar drones)");
    // a doomed run destroys the ship (no bank, removed from the fleet)
    const owned0 = s.playerFleet.length, cred1 = s.credits;
    const solo = this.sendOnTradeRun(0, dest.id);
    if (!solo.ok) throw new Error("solo dispatch for casualty test failed");
    const doomed = s.playerFleet.find(d => d.role === "trade");
    doomed.surviveP = 0; doomed.departMs = this._nowMs() - 1000; doomed.arriveMs = this._nowMs() - 1;
    this.updateFleet(0.05, s);
    if (s.playerFleet.length !== owned0 - 1) throw new Error("a lost trade drone must be removed from the fleet");
    if (s.credits !== cred1) throw new Error("a lost trade drone must bank nothing");

    // ===== 18) SOLAR SYSTEM LAYOUT =====
    this.init(); s = this.state;
    if (s.planets.length !== 8) throw new Error("solar system: need 8 planets, got " + s.planets.length);
    const pNames = s.planets.map(p => p.name);
    for (const expected of ["Vesper","Cinder","Arix","Dusk","Mira","Sorn","Halveth","Nox Prime"])
      if (!pNames.includes(expected)) throw new Error("missing planet: " + expected);
    const mira = s.planets.find(p => p.name === "Mira");
    if (!mira || mira.orbit !== 52000) throw new Error("Mira orbit wrong");
    const homeSt = this.homeStationObj();
    if (!homeSt.name.includes("Mira")) throw new Error("home station not at Mira: " + homeSt.name);
    const homeDist = Math.hypot(homeSt.pos.x - mira.x, homeSt.pos.y - mira.y);
    if (homeDist > mira.r * 5) throw new Error("home station too far from Mira: " + homeDist);
    // station positions must match their planet's orbital neighborhood
    for (const p of s.planets) {
      const st = ForgeWorld.getStations()[p.stationIdx];
      const d = Math.hypot(st.pos.x - p.x, st.pos.y - p.y);
      if (d > p.r * 5) throw new Error(p.name + " station too far from planet: " + d);
    }
    // player starts near Mira
    if (Math.hypot(s.x - mira.x, s.y - mira.y) > mira.r * 6) throw new Error("player not near Mira");
    // Moons (Selene) must not share the parent planet's screen cull — at Mira
    // station the globe center goes off-screen at mid/high zoom while the moon
    // can still be on camera. drawWorld draws moons outside that continue.
    if (!(mira.moons && mira.moons.length)) throw new Error("Mira should have moons");
    {
      const saved = { x: s.cam.x, y: s.cam.y, z: s.cam.zoom };
      let sawPlanetCulled = false;
      for (const z of [0.25, 0.5, 1, 1.5, 2.5, 4, 6]) {
        s.cam.x = homeSt.pos.x; s.cam.y = homeSt.pos.y; s.cam.zoom = z;
        const sp = this.S(mira.x, mira.y);
        const off = Math.hypot(sp.x - CONFIG.W / 2, sp.y - CONFIG.H / 2);
        if (off > Math.max(CONFIG.W, CONFIG.H) * 0.65)
          sawPlanetCulled = true;
      }
      s.cam.x = saved.x; s.cam.y = saved.y; s.cam.zoom = saved.z;
      if (!sawPlanetCulled)
        throw new Error("Mira station cam never culls Mira globe — moon cull regression setup broken");
    }

    // ===== 19) FACTION TERRITORIES =====
    // Capitals share one far ring, 120° apart — not inner/mid/outer shells.
    {
      const arix = s.planets.find(p => p.name === "Arix");
      const halv = s.planets.find(p => p.name === "Halveth");
      if (!mira || !arix || !halv) throw new Error("missing capital planets");
      if (Math.abs(mira.orbit - 52000) > 1 || Math.abs(arix.orbit - 52000) > 1 || Math.abs(halv.orbit - 52000) > 1)
        throw new Error("three homes must share the far capital ring");
      const ang = (p) => (Math.atan2(p.y, p.x) * 180 / Math.PI + 360) % 360;
      const angs = [ang(arix), ang(mira), ang(halv)].sort((a, b) => a - b);
      const gap = (a, b) => { let d = Math.abs(b - a); return d > 180 ? 360 - d : d; };
      const g01 = gap(angs[0], angs[1]), g12 = gap(angs[1], angs[2]), g20 = gap(angs[2], angs[0] + 360);
      if (Math.min(g01, g12, g20) < 90 || Math.max(g01, g12, g20) > 150)
        throw new Error("capital angles should sit ~120° apart, got " + angs.map(a => a.toFixed(0)).join(","));
      for (const p of s.planets) {
        const row = STATION_TABLE[p.stationIdx];
        if (row.place.planet !== p.name || p.faction !== row.faction) throw new Error(p.name + " does not match its station " + row.name);
      }
    }

    // ===== 20) FOG OF WAR =====
    this.init(); s = this.state;
    if (!(s.exploredTiles instanceof Set) || s.exploredTiles.size === 0) throw new Error("fog: no explored tiles at start");
    const startKey = this._tileKey(s.x, s.y);
    if (!s.exploredTiles.has(startKey)) throw new Error("fog: starting tile not explored");
    const farKey = this._tileKey(80000, 80000);
    if (s.exploredTiles.has(farKey)) throw new Error("fog: far tile should be unexplored");
    if (this.isTileExplored(s.x, s.y) !== true) throw new Error("fog: isTileExplored wrong for explored tile");
    if (this.isTileExplored(80000, 80000) !== false) throw new Error("fog: isTileExplored wrong for unexplored tile");

    // ===== 21) TRADE NETWORK WIN =====
    this.init(); s = this.state;
    this.checkWin();
    if (s.tradeNetworkComplete) throw new Error("trade network: should not be complete at start");
    const allSts = ForgeWorld.getStations();
    for (const st of allSts) { st.discovered = true; st.warpActive = true; }
    const crPre = s.credits;
    this.checkWin();
    if (!s.tradeNetworkComplete) throw new Error("trade network: should be complete after all gates");
    if (s.credits !== crPre + CONFIG.tradeNetworkBonus) throw new Error("trade network: bonus not awarded");
    this.checkWin();
    if (s.credits !== crPre + CONFIG.tradeNetworkBonus) throw new Error("trade network: bonus awarded twice");

    // ===== 21b) FACTION POLITICS: station-claim blobs · pirate voids · majority
    // control · border skirmishes · kill heat · patrols =====
    this.init(); s = this.state;
    if (!Array.isArray(s.politicsEvents)) throw new Error("politicsEvents not an array");
    if (typeof REGIONS === "undefined" || REGIONS.length !== STATION_TABLE.length) throw new Error("REGIONS must have one entry per station");
    const polCount = { vex: 0, krag: 0, nox: 0 };
    for (const pr of REGIONS) {
      if (!pr.id || !pr.name || !pr.lore) throw new Error("political region fields: " + pr.id);
      if (!CONFIG.factions.includes(pr.faction)) throw new Error("political region faction: " + pr.id);
      if (pr.seedStationIdx == null) throw new Error("region missing seedStationIdx: " + pr.id);
      if (!Array.isArray(pr.neighbors) || !pr.neighbors.length) throw new Error("region without neighbors: " + pr.id);
      if (!pr.sectorIds || !pr.sectorIds.length) throw new Error("region has no claimed cells: " + pr.id);
      for (const nid of pr.neighbors) {
        const nb = getRegion(nid);
        if (!nb) throw new Error("unresolved neighbor: " + pr.id + "→" + nid);
        if (!nb.neighbors.includes(pr.id)) throw new Error("neighbor link not symmetric: " + pr.id + "↔" + nid);
      }
      polCount[pr.faction]++;
    }
    if (polCount.vex !== 3 || polCount.krag !== 4 || polCount.nox !== 3) throw new Error("region split must be 3 vex / 4 krag / 3 nox");
    const polSeams = new Set();
    for (const pr of REGIONS) for (const nid of pr.neighbors) {
      const nb = getRegion(nid);
      if (nb.faction !== pr.faction) polSeams.add([pr.id, nid].sort().join("~"));
    }
    if (polSeams.size < 1) throw new Error("expected at least one cross-faction seam");
    // Station docks sit in their seeded territory; pirate voids exist.
    for (const st of ForgeWorld.getStations()) {
      const pr = politicalRegionAt(st.pos.x, st.pos.y);
      if (!pr) throw new Error("station " + st.name + " must sit in named territory");
      if (pr.seedStationIdx !== st.id) throw new Error("station " + st.name + " mapped to " + pr.id);
    }
    if (!s.regions.some(c => c.faction === "pirate")) throw new Error("expected pirate-void cells");
    const seenOp = new Set();
    for (const pr of REGIONS) {
      const inside = getOutpostsInRegion(pr.id, s.outposts);
      if (!inside.length) throw new Error("region has no outposts: " + pr.id);
      for (const o of inside) {
        if (seenOp.has(o.id)) throw new Error("outpost in two territories: " + o.id);
        seenOp.add(o.id);
        if (o.owner === "pirate") throw new Error("pirate den counted as territorial: " + o.id);
        const cell = this.regionGet(o.regionId);
        if (!cell || cell.politicalId !== pr.id)
          throw new Error("outpost cell not in claimed territory: " + pr.id);
      }
    }
    if (!s.outposts.some(o => o.owner === "pirate")) throw new Error("expected pirate dens in the voids");
    // station-claim seeding: every named territory opens under its founder's majority
    for (const pr of REGIONS) if (pr.controller !== pr.faction) throw new Error("pristine controller: " + pr.id + " → " + pr.controller);
    if (getRegionController("vex_crucible") !== "vex") throw new Error("getRegionController broken");
    const vexFronts = getContestableRegions("vex");
    if (!vexFronts.length) throw new Error("Vex must have a contestable front");
    if (!vexFronts.every(r => r.faction !== "vex" || r.controller !== "vex"))
      throw new Error("Vex contestable set should be foreign-held");
    // 60% majority control: a challenger needs ≥60% of outposts to take a
    // region; under 60% the incumbent holds (prevents rapid oscillation).
    const mjR = getRegion("krag_ashfield"), mjO = getOutpostsInRegion(mjR.id, s.outposts);
    const mj60 = Math.ceil(mjO.length * 0.6);
    const mjInsufficient = (mjO.length >> 1) + 1;
    for (let i = 0; i < mjInsufficient; i++) this._politicsFlipOutpost(mjO[i], "nox");
    this._recalcRegionController(mjR, s);
    if (mjR.controller !== "krag") throw new Error("sub-60% must not flip: " + mjR.controller);
    for (let i = 0; i < mjInsufficient; i++) this._politicsFlipOutpost(mjO[i], "krag");
    for (let i = 0; i < mj60; i++) this._politicsFlipOutpost(mjO[i], "nox");
    this._recalcRegionController(mjR, s);
    if (mjR.controller !== "nox") throw new Error("60% flip did not move control: " + mjR.controller);
    for (let i = 0; i < mj60; i++) this._politicsFlipOutpost(mjO[i], "krag");
    this._recalcRegionController(mjR, s);
    if (mjR.controller !== "krag") throw new Error("control restore failed");
    if (!s.factionKills || CONFIG.factions.some(f => typeof s.factionKills[f] !== "number")) throw new Error("factionKills missing keys");
    if (!s.factionKillTimer || CONFIG.factions.some(f => typeof s.factionKillTimer[f] !== "number")) throw new Error("factionKillTimer missing keys");
    // kill heat: 3 kills inside the window → aggressive; 5 quiet minutes reset the ledger
    this.onFactionShipKilled({ faction: "krag" }); this.onFactionShipKilled({ faction: "krag" });
    if (this.isFactionAggro("krag")) throw new Error("2 kills must not read aggressive");
    this.onFactionShipKilled({ faction: "krag" });
    if (s.factionKills.krag !== 3 || !this.isFactionAggro("krag")) throw new Error("3 kills should turn krag aggressive");
    this._tickFactionHeat(s, 301);
    if (s.factionKills.krag !== 0 || this.isFactionAggro("krag")) throw new Error("kill heat did not decay");
    // pushEvent: newest-first ring buffer capped at 8
    for (let i = 0; i < 12; i++) this.pushEvent(s, "evt " + i);
    if (s.politicsEvents.length !== 8 || s.politicsEvents[0].msg !== "evt 11") throw new Error("politicsEvents ring buffer");
    s.politicsEvents.length = 0;
    // forced skirmish win: ONE enemy outpost inside a contested border flips, or the sector it belongs to
    const polOwners = () => s.outposts.map(o => o.owner);
    const ownBefore = polOwners();
    const skm = this.resolveBorderSkirmish(s, { forceWin: true }), fell = skm && skm.outpost ? this.warPlaces(skm.outpost) : [];
    if (!skm || !skm.win || !skm.outpost) throw new Error("forced skirmish did not resolve");
    if (skm.outpost.owner !== skm.attacker || skm.outpost.faction !== skm.attacker) throw new Error("skirmish did not flip the outpost");
    {
      const prHere = politicalRegionAt(skm.outpost.x, skm.outpost.y);
      if (!prHere || prHere.id !== skm.region.id) throw new Error("skirmish flipped an outpost outside its region");
    }
    const ownAfter = polOwners();
    let polDiff = 0;
    for (let i = 0; i < ownAfter.length; i++) if (ownAfter[i] !== ownBefore[i]) polDiff++;
    if (polDiff < 1 || polDiff > fell.length || fell.some(o => o.owner !== skm.attacker)) throw new Error("skirmish must flip one outpost or one sector: " + polDiff);
    if (!s.politicsEvents.length || typeof s.politicsEvents[0].msg !== "string") throw new Error("skirmish pushed no event");
    if (s.politicsEvents[0].msg.indexOf("{") >= 0) throw new Error("event tokens not substituted: " + s.politicsEvents[0].msg);
    if (skm.region.lastContestT !== s.t) throw new Error("contest pulse timestamp not set");
    // defender hold leaves the map untouched
    const holdOwners = polOwners().join();
    const skh = this.resolveBorderSkirmish(s, { forceWin: false });
    if (!skh || skh.win || polOwners().join() !== holdOwners) throw new Error("defender hold must not flip outposts");
    // the politics clock fires a skirmish and re-arms in the 90–150s band
    s.politicsTimer = 0; s._politicsNext = 5; s.politicsEvents.length = 0;
    this.updatePolitics(s, 6);
    if (!s.politicsEvents.length) throw new Error("politics clock did not fire a skirmish");
    if (s.politicsTimer !== 0 || s._politicsNext < 90 || s._politicsNext > 150) throw new Error("politics clock did not re-arm: " + s._politicsNext);
    // simulateFactionWar: N instant skirmishes, returns faction tally + flip list
    const warResult = this.simulateFactionWar(s, 10);
    if (typeof warResult.vex !== "number" || typeof warResult.krag !== "number" || typeof warResult.nox !== "number") throw new Error("simulateFactionWar tally missing");
    if (!Array.isArray(warResult.flips)) throw new Error("simulateFactionWar flips not an array");
    // SEC badge state: getDangerLevel returns 1-9 for any valid position
    const secDL = getDangerLevel(s.x, s.y);
    if (secDL < 1 || secDL > 9) throw new Error("getDangerLevel out of range: " + secDL);
    if (typeof dangerColor(secDL) !== "string") throw new Error("dangerColor must return a string");
    // Distance-SEC landing checks: every dock soft; near-station outposts soft; far voids hard.
    {
      const sts = ForgeWorld.getStations();
      for (const st of sts) {
        const dl = getDangerLevel(st.pos.x, st.pos.y);
        if (dl > 2) throw new Error("station SEC must be ≤2 at " + st.name + ", got " + dl);
      }
      let nearSoft = 0, farHard = 0;
      for (const o of s.outposts) {
        let mn = Infinity;
        for (const st of sts) mn = Math.min(mn, Math.hypot(o.x - st.pos.x, o.y - st.pos.y));
        const live = getDangerLevel(o.x, o.y);
        if (o.dangerLevel !== live)
          throw new Error("outpost " + o.id + " stamped danger " + o.dangerLevel + " ≠ live " + live);
        if (mn < 4000) { nearSoft++; if ((o.dangerLevel || 1) > 2) throw new Error("near-station outpost must be ≤2: " + o.id); }
        if (mn > 42000) { farHard++; if ((o.dangerLevel || 1) < 6) throw new Error("deep-void outpost should be ≥6: " + o.id); }
      }
      if (!nearSoft) throw new Error("expected at least one outpost inside a station soft bubble");
      // Live low-sec swarm must not include siege boats (torpedo/bomber).
      let siege = 0;
      for (let i = 0; i < 30; i++) {
        const home = sts[0].pos;
        const grp = ForgeFaction.generateGroup("krag", home, {
          rng: rnd, followerCount: 5, packRole: "swarm", danger: getDangerLevel(home.x, home.y),
        });
        for (const sh of [grp.leader, ...grp.followers])
          if (sh.packRole === "torpedo" || sh.packRole === "bomber") siege++;
      }
      if (siege) throw new Error("home-station swarms rolled " + siege + " siege roles");
      // Hull-key NPCs must take HP/dmg danger scale (null-sec out-tanks dock rats).
      const soft = ForgeFaction.generateAlienShip("vex", "rare", { rng: rnd, role: "officer", danger: 1 });
      const hard = ForgeFaction.generateAlienShip("vex", "rare", { rng: rnd, role: "officer", danger: 9 });
      applyDangerToShip(soft, 1); applyDangerToShip(hard, 9);
      if (!(hard.hp.hullMax > soft.hp.hullMax * 2.5))
        throw new Error("SEC9 hull scale too weak: " + hard.hp.hullMax + " vs " + soft.hp.hullMax);
      if (!(hard.weaponDmg > soft.weaponDmg * 2.5))
        throw new Error("SEC9 dmg scale too weak: " + hard.weaponDmg + " vs " + soft.weaponDmg);
      if (!(hard.items.length > soft.items.length))
        throw new Error("SEC9 should field denser modules: " + hard.items.length + " vs " + soft.items.length);
      if (!(hard.ilvl > soft.ilvl))
        throw new Error("SEC9 ilvl should exceed SEC1: " + hard.ilvl + " vs " + soft.ilvl);
    }
    // faction patrols: 2–3 ships spawn at a faction outpost, hold their orbit,
    // ignore a clean player, engage a bloodied one, and stand down off-shift
    s.patrols = []; s.aliens = [];
    const patHost = s.outposts.find(o => CONFIG.factions.includes(o.owner));
    const patA = this.spawnFactionPatrol(patHost, s);
    if (!patA || patA.ships.length < 2 || patA.ships.length > 3) throw new Error("patrol size: " + (patA && patA.ships.length));
    if (patA.faction !== patHost.owner) throw new Error("patrol faction mismatch");
    if (!(patA.r >= 800 && patA.r <= 1200)) throw new Error("patrol orbit radius: " + patA.r);
    if (!patA.ships.every(sh => sh._patrol && s.aliens.includes(sh))) throw new Error("patrol ships not registered");
    s.x = patHost.x + 9000; s.y = patHost.y;   // in streaming range, out of engage range
    const patX0 = patA.ships[0].x, patY0 = patA.ships[0].y;
    for (let i = 0; i < 60; i++) this.updateFactionPatrols(1 / 60, s);
    if (patA.engaged) throw new Error("patrol engaged with nobody near");
    if (patA.ships[0].x === patX0 && patA.ships[0].y === patY0) throw new Error("patrol not moving along its orbit");
    if (Math.abs(this.dist(patA.ships[0].x, patA.ships[0].y, patHost.x, patHost.y) - patA.r) > 1) throw new Error("patrol drifted off its orbit");
    s.x = patA.ships[0].x + 100; s.y = patA.ships[0].y;   // clean record: picket ignores you
    this.updateFactionPatrols(1 / 60, s);
    if (patA.engaged) throw new Error("patrol must ignore a clean player");
    s.factionKills[patA.faction] = 1; s.factionKillTimer[patA.faction] = 300;
    this.updateFactionPatrols(1 / 60, s);
    if (!patA.engaged) throw new Error("patrol must engage a bloodied player in its picket");
    s.factionKills[patA.faction] = 0; s.factionKillTimer[patA.faction] = 0;
    // aggressive-on-sight: 3+ kills extends the trigger to 1500u
    s.patrols = []; s.aliens = [];
    const pat2 = this.spawnFactionPatrol(patHost, s);
    s.factionKills[pat2.faction] = 3; s.factionKillTimer[pat2.faction] = 300;
    s.x = pat2.ships[0].x + 1300; s.y = pat2.ships[0].y;   // between 500 and 1500
    this.updateFactionPatrols(1 / 60, s);
    if (!pat2.engaged) throw new Error("hot faction must engage at 1500u");
    s.factionKills[pat2.faction] = 0; s.factionKillTimer[pat2.faction] = 0;
    // an unbothered patrol stands down when its shift ends
    s.patrols = []; s.aliens = [];
    const pat3 = this.spawnFactionPatrol(patHost, s);
    pat3.t = 0.01; s.x = patHost.x + 9000; s.y = patHost.y;
    this.updateFactionPatrols(0.1, s);
    if (s.patrols.includes(pat3)) throw new Error("off-shift patrol must stand down");
    if (pat3.ships.some(sh => s.aliens.includes(sh))) throw new Error("off-shift patrol ships not removed");

    // ===== 21c) OUTPOST CAPTURE FLOW: player weapons vs the platform · hull 0
    // flips (never destroys) · FORTIFY modules + stationed-drone defense =====
    this.init(); s = this.state;
    const cap = s.outposts.find(o => CONFIG.factions.includes(o.owner));
    if (cap.kind !== "outpost" || !Array.isArray(cap.modules) || !Array.isArray(cap.stationedDrones)) throw new Error("outpost missing capture-flow fields");
    if (this.findCombatTarget(cap.id) !== cap) throw new Error("findCombatTarget must resolve an enemy outpost");
    s.x = cap.x + 200; s.y = cap.y;
    if (!ForgeCombat.lockOn(cap, { x: s.x, y: s.y, scanRange: s.derived.scanRange })) throw new Error("enemy outpost must be lockable");
    ForgeCombat.clearLock();
    // player weapons chew the structure shield-first (deterministic plain hit)
    ForgeCombat.initCombat({ rng: () => 0.5 });
    const capW = ForgeItemSystem.generateItem("laser", "normal", { ilvl: 1, rng: ForgeItemSystem.seedRng(70) });
    const capSh0 = cap.shield;
    this.fireAtOutpost(cap, capW);
    if (!(cap.shield < capSh0)) throw new Error("outpost shield must take weapon damage: " + cap.shield);
    if (!cap.provoked) throw new Error("attacking the platform must provoke the garrison");
    // hull to 0 → capture, not destruction: player owner, full pools, news wire
    const capRegion = politicalRegionAt(cap.x, cap.y), capPrevOwner = cap.owner;
    cap.shield = 0; cap.armor = 0; cap.hull = 1;
    s.politicsEvents.length = 0;
    this.fireAtOutpost(cap, capW);
    ForgeCombat.initCombat();
    if (cap.owner !== "player") throw new Error("hull 0 must flip the outpost to the player");
    if (cap.shield !== cap.shieldMax || cap.armor !== cap.armorMax || cap.hull !== cap.hullMax) throw new Error("captured outpost must restore to full");
    if (cap.shieldMax !== 300 || cap.armorMax !== 200 || cap.hullMax !== 150) throw new Error("captured outpost pools must be 300/200/150");
    if (!s.politicsEvents.length || s.politicsEvents[0].msg.indexOf("captured by player") < 0) throw new Error("capture must push the politics headline");
    if (capRegion.contestFrom !== capPrevOwner) throw new Error("capture must touch the region controller recalc");
    if (this.outpostFactionCol(cap) !== "#22cccc") throw new Error("player outpost must render cyan #22cccc");
    if (this.findCombatTarget(cap.id)) throw new Error("a player outpost must not stay a combat target");
    // 60%+ player ownership takes the region (same majority rule as factions)
    const capO = getOutpostsInRegion(capRegion.id, s.outposts);
    const capNeed = Math.ceil(capO.length * 0.6);
    for (let i = 0; i < capNeed; i++) capO[i].owner = "player";
    this._recalcRegionController(capRegion, s);
    if (capRegion.controller !== "player") throw new Error("player 60% majority must take the region");
    for (const oo of capO) if (oo !== cap && oo.owner === "player") oo.owner = oo.faction;
    this._recalcRegionController(capRegion, s);
    // FORTIFY: modules move cargo → hardpoints (cap 4) and rebuild the defense block
    const capMod = ForgeItemSystem.generateItem("shield_extender", "normal", { ilvl: 1, rng: ForgeItemSystem.seedRng(71) });
    s.inventory.push(capMod);
    if (!this.fortifyEquipModule(cap, s.inventory.indexOf(capMod))) throw new Error("fortify equip failed");
    if (cap.modules.length !== 1 || s.inventory.includes(capMod)) throw new Error("fortify equip must move the item out of cargo");
    if (cap.shieldMax <= 300) throw new Error("shield module must raise outpost shieldMax: " + cap.shieldMax);
    const capWep = ForgeItemSystem.generateItem("cannon", "normal", { ilvl: 1, rng: ForgeItemSystem.seedRng(72) });
    const capTd0 = cap.turretDmg;
    s.inventory.push(capWep);
    this.fortifyEquipModule(cap, s.inventory.indexOf(capWep));
    if (cap.turretDmg <= capTd0) throw new Error("weapon module must raise turretDmg");
    const capFill = [];
    for (let i = 0; i < 3; i++) { const it = ForgeItemSystem.generateItem("hull_plating", "normal", { ilvl: 1, rng: ForgeItemSystem.seedRng(73 + i) }); s.inventory.push(it); capFill.push(it); }
    this.fortifyEquipModule(cap, s.inventory.indexOf(capFill[0]));
    this.fortifyEquipModule(cap, s.inventory.indexOf(capFill[1]));
    if (cap.modules.length !== 4) throw new Error("outpost should hold 4 modules: " + cap.modules.length);
    if (this.fortifyEquipModule(cap, s.inventory.indexOf(capFill[2]))) throw new Error("5th module must be rejected");
    const capInvN = s.inventory.length;
    this.fortifyUnequipModule(cap, 0);
    if (cap.modules.length !== 3 || s.inventory.length !== capInvN + 1) throw new Error("fortify unequip must return the item");
    if (cap.shieldMax !== 300) throw new Error("unequip must recompute the defense block: " + cap.shieldMax);
    // stationed drones: fleet → berth (cap 3), launch at a threat inside 800u,
    // kill it, return, re-station, recall back to the fleet
    s.credits = 100000; s.refinedBars = { copper: 99, silver: 99, gold: 99, platinum: 99 };
    this.buildDrone(0); this.buildDrone(0); this.buildDrone(0); this.buildDrone(1);
    const capFleetN = s.playerFleet.length;
    if (!this.assignDroneToOutpost(cap, 0).ok) throw new Error("assign to outpost failed");
    this.assignDroneToOutpost(cap, 0); this.assignDroneToOutpost(cap, 0);
    if (cap.stationedDrones.length !== 3 || s.playerFleet.length !== capFleetN - 3) throw new Error("3 drones should be stationed");
    if (this.assignDroneToOutpost(cap, 0).ok) throw new Error("4th stationed drone must be rejected");
    if (!cap.stationedDrones.every(dd => dd.role === "stationed")) throw new Error("stationed role not set");
    s.x = cap.x + 500; s.y = cap.y;   // player on-site: local sim is live
    s.aliens = [];
    // Single light fighter — class EHP scaling made group leaders too tanky for this drone DPS assert.
    const capRaider = ForgeFaction.generateAlienShip("vex", "normal", {
      rng: rnd, role: "fighter", packRole: "fighter", x: cap.x + 400, y: cap.y
    });
    capRaider.hp.shield = capRaider.hp.shieldMax = 35;
    capRaider.hp.armor = capRaider.hp.armorMax = 15;
    capRaider.hp.hull = capRaider.hp.hullMax = 25;
    capRaider.state = "COMBAT"; capRaider.aggro = true;
    s.aliens.push(capRaider);
    this.updateOutpostDefense(cap, 1 / 60);
    if (!cap.stationedDrones.some(dd => dd.state === "defend")) throw new Error("drones must launch at a threat inside 800u");
    for (let i = 0; i < 4000 && s.aliens.includes(capRaider); i++) this.updateOutpostDefense(cap, 1 / 30);
    if (s.aliens.includes(capRaider)) throw new Error("stationed drones failed to down the raider");
    for (let i = 0; i < 4000 && !cap.stationedDrones.every(dd => dd.state === "stationed"); i++) this.updateOutpostDefense(cap, 1 / 30);
    if (!cap.stationedDrones.every(dd => dd.state === "stationed")) throw new Error("drones must return and re-station once the perimeter clears");
    const capBackN = s.playerFleet.length;
    if (!this.recallDroneFromOutpost(cap, 0).ok) throw new Error("recall failed");
    if (cap.stationedDrones.length !== 2 || s.playerFleet.length !== capBackN + 1) throw new Error("recall must return the drone to the fleet");
    if (s.playerFleet[s.playerFleet.length - 1].role !== "hangar") throw new Error("recalled drone should wait in the hangar");

    // ---- berthed-drone module editing (fortify uses the shared drone-object cores) ----
    const bd = cap.stationedDrones[0], bdLen0 = bd.loadout.length;
    const bmod = ForgeItemSystem.generateItem("laser", "rare", { ilvl: 2, rng: ForgeItemSystem.seedRng(11) });
    s.inventory.push(bmod);
    if (!this.droneFitModule(bd, bd.loadout.length, s.inventory.length - 1)) throw new Error("berth drone fit failed");
    if (bd.loadout.length !== bdLen0 + 1) throw new Error("berth fit must add a module");
    const bfi = bd.loadout.findIndex(m => m && m.srcItem === bmod);
    if (bfi < 0) throw new Error("berth module must remember its source item");
    if (!this.droneUnequipModule(bd, bfi)) throw new Error("berth drone unequip failed");
    if (!s.inventory.includes(bmod)) throw new Error("berth unequip must return the module to cargo");

    // ---- recall-with-swap when the hangar is full ----
    s.credits = 100000; s.refinedBars = { copper: 99, silver: 99, gold: 99, platinum: 99 };
    while (s.playerFleet.length < DRONES.ownedMax && this.buildDrone(0).ok) { /* fill hangar */ }
    if (s.playerFleet.length !== DRONES.ownedMax) throw new Error("could not fill hangar for swap test");
    if (this.recallDroneFromOutpost(cap, 0).ok) throw new Error("recall must fail when hangar is full");
    const berthedRef = cap.stationedDrones[0], swapRef = s.playerFleet[0];
    const swBerthN = cap.stationedDrones.length, swFleetN = s.playerFleet.length;
    if (!this.recallDroneWithSwap(cap, 0, 0).ok) throw new Error("recall-with-swap failed");
    if (cap.stationedDrones.length !== swBerthN || s.playerFleet.length !== swFleetN) throw new Error("swap must preserve counts");
    if (cap.stationedDrones[0] !== swapRef || swapRef.role !== "stationed") throw new Error("swapped drone must take the berth");
    if (!s.playerFleet.includes(berthedRef) || berthedRef.role !== "hangar") throw new Error("recalled drone must join the hangar");
    if (this.escorts(s).some((d, k) => d.formationIdx !== k)) throw new Error("formation not re-packed after swap");
    const swTrade = s.playerFleet.find(d => d.role !== "trade");
    if (swTrade) { swTrade.role = "trade"; if (this.recallDroneWithSwap(cap, 0, s.playerFleet.indexOf(swTrade)).ok) throw new Error("swap must reject a trade-run drone"); swTrade.role = "hangar"; }

    // ---- salvageDrone: 50% bars + 50% credits + player-fitted modules to cargo ----
    s.credits = 0; s.refinedBars = { copper: 0, silver: 0, gold: 0, platinum: 0 };
    const sd = s.playerFleet.find(d => d.tier === 0 && d.role !== "trade"), sdIdx = s.playerFleet.indexOf(sd);
    const smod = ForgeItemSystem.generateItem("laser", "rare", { ilvl: 2, rng: ForgeItemSystem.seedRng(12) });
    s.inventory.push(smod);
    this.droneFitModule(sd, sd.loadout.length, s.inventory.length - 1);
    const svInvN = s.inventory.length, svFleetN = s.playerFleet.length;
    const salvR = this.salvageDrone(sdIdx);
    if (!salvR.ok) throw new Error("salvage failed");
    if (s.credits !== Math.floor(DRONES.tiers[0].cost * DRONES.salvageFrac)) throw new Error("salvage credit refund wrong: " + s.credits);
    if ((s.refinedBars.copper || 0) !== Math.floor(2 * DRONES.salvageFrac)) throw new Error("salvage bar refund wrong");
    if (!s.inventory.includes(smod)) throw new Error("salvage must return player modules to cargo");
    if (s.inventory.length !== svInvN + 1) throw new Error("salvage returns only player modules (factory discarded)");
    if (s.playerFleet.length !== svFleetN - 1) throw new Error("salvage must remove the drone");
    const svTrade = s.playerFleet.find(d => d.role !== "trade");
    if (svTrade) { svTrade.role = "trade"; if (this.salvageDrone(s.playerFleet.indexOf(svTrade)).ok) throw new Error("salvage must reject a trade-run drone"); svTrade.role = "hangar"; }
    // outpost dock: DOCK near the owned platform opens the trimmed 3-tab menu
    const dockWing = s.playerFleet.find(d => d && (d.hp || 0) > 0 && d.role !== "trade");
    if (dockWing) {
      dockWing.hp = Math.max(1, (dockWing.maxHp || 10) * 0.25);
      dockWing.shield = 0; dockWing.fuel = 0; dockWing.state = "retreat";
    }
    const berthedHurt = cap.stationedDrones && cap.stationedDrones[0];
    if (berthedHurt && (berthedHurt.hp || 0) > 0) {
      berthedHurt.hp = Math.max(1, (berthedHurt.maxHp || 10) * 0.25);
      berthedHurt.shield = 0;
    }
    this.openOutpostDock(cap.id);
    if (!s.docked || s.dockKind !== "outpost" || s.outpostDockId !== cap.id || s.dockTab !== "loadout") throw new Error("outpost dock did not open");
    if (dockWing && (dockWing.hp !== dockWing.maxHp || dockWing.shield !== dockWing.maxShield || dockWing.fuel !== dockWing.maxFuel))
      throw new Error("outpost dock must fully repair the player's drones");
    if (berthedHurt && (berthedHurt.hp !== berthedHurt.maxHp || berthedHurt.shield !== berthedHurt.maxShield))
      throw new Error("outpost dock must fully repair stationed drones");
    const capStore = this._dockStation();
    if (!capStore || String(capStore.name).indexOf("Outpost") !== 0) throw new Error("outpost store station missing");
    if (!Array.isArray(capStore.stock) || !capStore.stock.length) throw new Error("outpost store rolled no stock");
    this.closeDock();
    if (s.docked || s.outpostDockId) throw new Error("closeDock did not clear the outpost dock");

    // ===== 21d) SAVE SYSTEM: serialize → fresh init → applySaveData restores the
    // run (pure-data round trip; localStorage itself is browser-only + fail-soft) =====
    if (!(s.capturedOutpostCount >= 1)) throw new Error("captureOutpost must count captures: " + s.capturedOutpostCount);
    // Deep null: maximize distance from every station so SEC climbs into high bands.
    {
      let best = { x: 0, y: 0 }, bestMin = -1;
      const sts = ForgeWorld.getStations();
      for (let a = 0; a < 360; a += 8) {
        for (const d of [55000, 70000, 82000]) {
          const x = Math.cos(a * Math.PI / 180) * d, y = Math.sin(a * Math.PI / 180) * d;
          let mn = Infinity;
          for (const st of sts) mn = Math.min(mn, Math.hypot(x - st.pos.x, y - st.pos.y));
          if (mn > bestMin) { bestMin = mn; best = { x, y }; }
        }
      }
      s.x = best.x; s.y = best.y;
      this.updateRegions();
      const deepDL = getDangerLevel(s.x, s.y);
      if (deepDL < 7) throw new Error("deep-null probe should reach danger ≥7, got " + deepDL + " at dist " + bestMin.toFixed(0));
      if (s.maxDangerReached < deepDL) throw new Error("maxDangerReached must track live SEC: " + s.maxDangerReached + " < " + deepDL);
    }
    // dirty every persisted field to a distinctive value
    s.credits = 4321;
    s.ore = { gold: { count: 7, bonus: false } };
    s.refinedBars = { copper: 3 };
    s.inventory = [ForgeItemSystem.generateItem("laser", "rare", { ilvl: 3, rng: ForgeItemSystem.seedRng(777) })];
    s.factionKills.vex = 2; s.factionKillTimer.vex = 100;
    this.pushEvent(s, "save-system probe headline", "#ffffff");
    setRegionController("krag_frontier", "vex");
    cap.shield = 123;   // partial damage must survive the round trip (clamped to max)
    const svSt = ForgeWorld.getStations()[1];
    svSt.discovered = true; svSt.warpActive = true;
    s.homeStationId = svSt.id; s.refineBonus = 0.10;
    const svN = { ships: s.ships.length, active: s.activeShipId, fitted: ForgeEquipment.getEquipped().slots.filter(Boolean).length,
      fleet: s.playerFleet.length, mods: cap.modules.length, berthed: cap.stationedDrones.length,
      captured: s.capturedOutpostCount, tiles: s.exploredTiles.size, maxDanger: s.maxDangerReached };
    const svTile = [...s.exploredTiles][0];
    const snap = JSON.parse(JSON.stringify(this.serializeGame()));   // storage-realistic: pure data, no live refs
    if (this.applySaveData(null) || this.applySaveData({ v: 99 })) throw new Error("bad save payloads must be rejected");
    this.init(); s = this.state;   // fresh world — everything above is gone
    if (s.credits === 4321 || this.outpostById(cap.id).owner === "player" || getRegionController("krag_frontier") !== "krag")
      throw new Error("fresh init should not retain run state");
    if (!this.applySaveData(snap)) throw new Error("applySaveData rejected a valid save");
    if (s.credits !== 4321) throw new Error("credits not restored: " + s.credits);
    if (!s.ore.gold || s.ore.gold.count !== 7 || (s.refinedBars.copper || 0) !== 3) throw new Error("cargo not restored");
    if (s.inventory.length !== 1 || s.inventory[0].base !== "laser") throw new Error("inventory not restored");
    if (s.ships.length !== svN.ships || s.activeShipId !== svN.active) throw new Error("ship registry not restored");
    if (ForgeEquipment.getEquipped().slots.filter(Boolean).length !== svN.fitted) throw new Error("active loadout not re-equipped");
    if (s.playerFleet.length !== svN.fleet) throw new Error("fleet not restored: " + s.playerFleet.length);
    if (s.factionKills.vex !== 2 || !(s.factionKillTimer.vex > 0)) throw new Error("faction heat not restored");
    const svCap = this.outpostById(cap.id);
    if (svCap.owner !== "player" || !svCap.discovered) throw new Error("outpost ownership not restored");
    if (svCap.modules.length !== svN.mods || svCap.stationedDrones.length !== svN.berthed) throw new Error("outpost fortify state not restored");
    if (Math.abs(svCap.shield - 123) > 0.01) throw new Error("outpost damage not restored: " + svCap.shield);
    if (svCap.guardRecs.some(r => r.alive) || svCap.capturable) throw new Error("captured outpost must not re-arm its garrison");
    if (getRegionController("krag_frontier") !== "vex") throw new Error("region controller not restored");
    if (!s.politicsEvents.length || s.politicsEvents[0].msg !== "save-system probe headline") throw new Error("politics events not restored");
    if (s.capturedOutpostCount !== svN.captured || s.maxDangerReached !== svN.maxDanger)
      throw new Error("unlock stats not restored: caps=" + s.capturedOutpostCount + " danger=" + s.maxDangerReached);
    const svSt2 = ForgeWorld.getStations()[1];
    if (!svSt2.discovered || !svSt2.warpActive) throw new Error("charted space not restored");
    if (s.homeStationId !== svSt2.id || s.refineBonus !== 0.10) throw new Error("home port not restored");
    if (s.exploredTiles.size < svN.tiles || !s.exploredTiles.has(svTile)) throw new Error("fog exploration not restored");
    // a headless saveGame must fail SOFT, never throw (no localStorage in Node)
    if (this.saveGame() !== false) throw new Error("headless saveGame must return false");

    // ===== 21d-2) SAVE SLOTS: playerFaction round-trip · legacy-key migration
    // → slot 1 · 3 independent slots + meta cards · faction home ports =====
    this.init(); s = this.state;
    if (s.playerFaction !== null) throw new Error("playerFaction must boot null");
    s.playerFaction = "nox"; s.credits = 777;
    const facSnap = JSON.parse(JSON.stringify(this.serializeGame()));
    this.init(); s = this.state;
    if (!this.applySaveData(facSnap)) throw new Error("applySaveData rejected the faction save");
    if (s.playerFaction !== "nox") throw new Error("playerFaction not restored: " + s.playerFaction);
    // migration: a mock store (injected via _storeOverride) holding only the legacy key
    const mkStore = () => { const m = new Map(); return {
      getItem: k => m.has(k) ? m.get(k) : null,
      setItem: (k, v) => m.set(k, String(v)),
      removeItem: k => m.delete(k) }; };
    this._storeOverride = mkStore();
    this._storeOverride.setItem("space_hauler_save", JSON.stringify(facSnap));
    if (!this.migrateLegacySave()) throw new Error("legacy migration must run");
    if (this._storeOverride.getItem("space_hauler_save") !== null) throw new Error("legacy key must be deleted after migration");
    const mig = this.readSlot(1);
    if (!mig || mig.credits !== 777 || mig.playerFaction !== "nox") throw new Error("legacy save must land intact in slot 1");
    const migMeta = this.readSlotsMeta();
    if (!migMeta[1] || migMeta[1].faction !== "nox" || migMeta[1].credits !== 777 || migMeta[1].territoriesHeld !== 0)
      throw new Error("migration must stamp the slot-1 meta card: " + JSON.stringify(migMeta[1]));
    if (this.migrateLegacySave()) throw new Error("migration must be one-shot");
    // save on hide: goes through saveGame (and its berth rules), but not mid-scene
    // and not once the run has been given up (title button, cleared slot)
    {
      let n = 0; const realSave = this.saveGame; this.saveGame = () => { n++; return true; };
      this._activeSlot = 1; this.saveOnHide(); this.saveOnHide();
      if (n !== 2) throw new Error("saveOnHide must save the run");
      this._vn = {}; this.saveOnHide(); this._vn = null;
      this.clearSave(); this.saveOnHide(); this._leaving = false;
      this.saveGame = realSave;
      if (n !== 2) throw new Error("saveOnHide must not save mid-scene or into a cleared slot");
    }
    // a new run's first save: after the opening story, once, at the home berth
    {
      const at = [], realSave = this.saveGame, st = this.state; this.saveGame = b => { at.push(b); return true; };
      st.newRun = true; this._vn = {}; this.stampNewRun(); this._vn = null;
      if (at.length) throw new Error("a new run must not be saved before the story closes");
      this.stampNewRun(); this.stampNewRun();
      this.saveGame = realSave;
      if (at.length !== 1 || !at[0] || at[0].kind !== "station" || at[0].id !== st.homeStationId)
        throw new Error("a new run must be saved once, at the home berth: " + JSON.stringify(at));
    }
    // 3 slots save + load independently, each with its own meta card
    for (let n = 1; n <= SAVE_SLOTS; n++) {
      const d = JSON.parse(JSON.stringify(facSnap));
      d.credits = 1000 + n; d.playerFaction = CONFIG.factions[n - 1];
      if (!this.writeSlot(n, d)) throw new Error("writeSlot " + n + " failed");
    }
    for (let n = 1; n <= SAVE_SLOTS; n++) {
      const d = this.readSlot(n);
      if (!d || d.credits !== 1000 + n || d.playerFaction !== CONFIG.factions[n - 1])
        throw new Error("slot " + n + " must round-trip independently");
      this.init(); s = this.state;
      if (!this.applySaveData(d) || s.credits !== 1000 + n || s.playerFaction !== CONFIG.factions[n - 1])
        throw new Error("slot " + n + " must restore onto a fresh world");
    }
    const slotsMeta = this.readSlotsMeta();
    for (let n = 1; n <= SAVE_SLOTS; n++)
      if (!slotsMeta[n] || slotsMeta[n].credits !== 1000 + n || slotsMeta[n].faction !== CONFIG.factions[n - 1])
        throw new Error("slot " + n + " meta card wrong: " + JSON.stringify(slotsMeta[n]));
    if (!this.slotUsed(2)) throw new Error("slotUsed must see a written slot");
    delete this._storeOverride;
    if (this.slotUsed(2)) throw new Error("slotUsed must fail soft without a store");
    // faction home ports: three distinct own-wedge stations; krag keeps Homeport Mira
    const facHomes = {};
    for (const f of CONFIG.factions) {
      const st = this.factionHomeStation(f);
      if (!st) throw new Error("no home station for " + f);
      const reg = politicalRegionAt(st.pos.x, st.pos.y);
      if (!reg || reg.faction !== f) throw new Error(f + " home must sit in its own wedge: " + (reg && reg.id));
      facHomes[f] = st;
    }
    if (facHomes.krag.id !== ForgeWorld.getStations()[0].id) throw new Error("krag home must stay Homeport Mira");
    if (new Set(Object.values(facHomes).map(st => st.id)).size !== 3) throw new Error("faction homes must be distinct");
    this._spawnAtStation(facHomes.vex);
    if (Math.hypot(s.x - facHomes.vex.pos.x, s.y - (facHomes.vex.pos.y + 40)) > 1)
      throw new Error("_spawnAtStation must move the ship to the berth");
    // Berth SEC is distance-to-station: must be soft (≤2) at every faction home.
    if (getDangerLevel(s.x, s.y) > 2) throw new Error("faction home berth must be low-sec, got " + getDangerLevel(s.x, s.y));
    for (const st of ForgeWorld.getStations()) {
      const dl = getDangerLevel(st.pos.x, st.pos.y);
      if (dl > 2) throw new Error("station " + st.name + " must sit in danger ≤2, got " + dl);
    }

    // ===== 21e) ENDGAME: empire progress · faction collapse · 10/10 victory
    // pause + resume · lifetime clock/earnings · save round trip =====
    this.init(); s = this.state;   // pristine map — founders hold everything
    this.checkEmpireProgress(s);
    if (s.empireRegions !== 0 || s.empireWon || s.victoryOpen) throw new Error("no empire at start");
    if (this.fmtTimePlayed(3725) !== "01:02:05" || this.fmtTimePlayed(0) !== "00:00:00") throw new Error("fmtTimePlayed must format HH:MM:SS");
    const vicT0 = s.timePlayed;
    this.update(1 / 60);
    if (!(s.timePlayed > vicT0)) throw new Error("timePlayed must tick");
    const vicC0 = s.creditsEarned;
    s.credits += 500; this.update(1 / 60);
    if (s.creditsEarned !== vicC0 + 500) throw new Error("creditsEarned must sum positive deltas: " + s.creditsEarned);
    const vicC1 = s.creditsEarned;
    s.credits -= 400; this.update(1 / 60);
    if (s.creditsEarned !== vicC1) throw new Error("spending must not count as earnings");
    // faction collapse: vex loses all 3 home regions → ONE narrative newsline;
    // its outposts stay vex-flagged (remnants, not despawns)
    for (const r of REGIONS) if (r.faction === "vex") setRegionController(r.id, "krag");
    this.checkEmpireProgress(s);
    if (!s.factionsDefeated.vex || s.factionsDefeated.krag) throw new Error("vex collapse flag wrong");
    if (s.politicsEvents[0].msg.indexOf("Vex Collective has been shattered") < 0) throw new Error("vex defeat newsline missing: " + s.politicsEvents[0].msg);
    const vicEvN = s.politicsEvents.length;
    this.checkEmpireProgress(s);
    if (s.politicsEvents.length !== vicEvN) throw new Error("defeat newsline must fire only once");
    if (!s.outposts.some(o => o.owner === "vex")) throw new Error("defeated faction must keep its remnant outposts");
    // 10/10 player regions → victory fires through the live politics path:
    // pause flag up, world frozen, CONTINUE resumes, overlay never re-fires
    for (const r of REGIONS) setRegionController(r.id, "player");
    this.updatePolitics(s, 1 / 60);
    if (s.empireRegions !== 10 || !s.empireWon || !s.victoryOpen) throw new Error("10/10 regions must trigger victory");
    if (!s.factionsDefeated.krag || !s.factionsDefeated.nox) throw new Error("total conquest must collapse every faction");
    const vicT1 = s.timePlayed, vicWorldT = s.t;
    this.update(1 / 60);
    if (s.timePlayed !== vicT1 || s.t !== vicWorldT) throw new Error("victory must pause the update loop");
    this.continueVictory();
    if (s.victoryOpen || !s.empireWon) throw new Error("CONTINUE must resume with the win intact");
    this.update(1 / 60);
    if (!(s.timePlayed > vicT1)) throw new Error("world must resume after CONTINUE");
    this.checkEmpireProgress(s);
    if (s.victoryOpen) throw new Error("victory overlay must not re-fire");
    // save round trip: the endgame fields ride the whitelist
    s.timePlayed = 4321.5; s.creditsEarned = 98765;
    const vicSnap = JSON.parse(JSON.stringify(this.serializeGame()));
    this.init(); s = this.state;
    if (s.empireWon || s.timePlayed !== 0 || s.factionsDefeated.vex) throw new Error("fresh init must reset the endgame");
    if (!this.applySaveData(vicSnap)) throw new Error("applySaveData rejected the endgame save");
    if (Math.abs(s.timePlayed - 4321.5) > 0.01 || s.creditsEarned !== 98765) throw new Error("clock/earnings not restored");
    if (!s.empireWon || !s.factionsDefeated.vex || !s.factionsDefeated.nox) throw new Error("endgame flags not restored");
    if (s.empireRegions !== 10) throw new Error("restored controllers must recount the empire: " + s.empireRegions);
    if (s.victoryOpen) throw new Error("a loaded won save must not re-open the overlay");

    // ===== 21f) TUTORIAL: brand-new game shows · tip 1 auto-advances on
    // movement · NEXT walks / SKIP dismisses · done flag rides the save =====
    this.init(); s = this.state;
    if (s.tutorialDone || s.tutorialActive) throw new Error("tutorial flags must boot clean");
    this.initTutorial(s);
    if (!s.tutorialActive || s.tutorialStep !== 0) throw new Error("fresh game must arm the tutorial at tip 1");
    this.updateTutorial(s);
    if (s.tutorialStep !== 0) throw new Error("tip 1 must wait for movement");
    s.vx = 30; this.updateTutorial(s); s.vx = 0;
    if (s.tutorialStep !== 1) throw new Error("tip 1 must auto-advance on movement");
    for (let i = 1; i < TUTORIAL_TIPS.length - 1; i++) this.advanceTutorial();
    if (!s.tutorialActive || s.tutorialStep !== TUTORIAL_TIPS.length - 1) throw new Error("NEXT must walk the tips");
    this.advanceTutorial();   // NEXT on the last tip completes
    if (s.tutorialActive || !s.tutorialDone) throw new Error("finishing the tutorial must set tutorialDone");
    this.advanceTutorial(); this.updateTutorial(s);   // finished → both no-op
    if (s.tutorialActive || s.tutorialStep !== TUTORIAL_TIPS.length - 1) throw new Error("finished tutorial must stay finished");
    this.init(); s = this.state; this.initTutorial(s);
    this.advanceTutorial();   // mid-sequence...
    this.skipTutorial();      // ...SKIP dismisses the rest
    if (s.tutorialActive || !s.tutorialDone) throw new Error("SKIP must dismiss + mark done");
    // save round trip: a loaded save never re-shows the tutorial
    const tutSnap = JSON.parse(JSON.stringify(this.serializeGame()));
    if (tutSnap.tutorialDone !== true) throw new Error("tutorialDone must ride the save whitelist");
    this.init(); s = this.state;
    if (!this.applySaveData(tutSnap)) throw new Error("applySaveData rejected the tutorial save");
    this.initTutorial(s);
    if (!s.tutorialDone || s.tutorialActive) throw new Error("a loaded save must skip the tutorial");
    delete tutSnap.tutorialDone;   // pre-tutorial saves = veteran runs → skip too
    this.init(); s = this.state; this.applySaveData(tutSnap); this.initTutorial(s);
    if (!s.tutorialDone || s.tutorialActive) throw new Error("pre-tutorial saves must skip the tutorial");

    {
      // tips follow the steering setting, and name keys only where there is a keyboard
      const realKeys = this.namesKeys, KEY_NAMES = /WASD|SPACE|keys|\b(press|or) [A-Z]\b/;
      for (const tapFly of [true, false]) for (const keys of [true, false]) {
        s.tapFly = tapFly; this.namesKeys = () => keys;
        const all = TUTORIAL_TIPS.map(t => t.text(s, keys)).join(" ");
        if (KEY_NAMES.test(all) !== keys) throw new Error("tips must name keys only with a keyboard: " + all);
        if (/Tap empty space/.test(all) !== tapFly || /Hold anywhere/.test(all) === tapFly) throw new Error("tip 1 must match the steering setting");
        if (KEY_NAMES.test(this.planetHintText()) !== keys) throw new Error("planet hint keys: " + this.planetHintText());
      }
      // the planet hint: a new game only, after the first job, in flight, once
      this.init(); s = this.state; this.namesKeys = () => false;
      s.playerFaction = "krag"; s.homeStationId = this.factionHomeStation("krag").id;
      const seen = this._vnSave().seen, stepHint = () => { this.updateTutorial(s); return s.planetHint; };
      seen.onb_haul_rock = true;
      if (stepHint()) throw new Error("a save from before the hint must never get it");
      delete seen.onb_haul_rock; this.armPlanetHint();
      if (stepHint()) throw new Error("the hint must wait for the first job");
      seen.onb_haul_rock = true; s.docked = true;
      if (stepHint()) throw new Error("the hint must wait for launch");
      const hintSnap = JSON.parse(JSON.stringify(this.serializeGame()));
      s.docked = false;
      const jobs = JSON.stringify([s.quests, s.activeQuestId, s.navWaypoint]);
      if (!stepHint() || !/^Mira has a farm/.test(this.planetHintText())) throw new Error("the hint must show and name Mira: " + this.planetHintText());
      if (JSON.stringify([s.quests, s.activeQuestId, s.navWaypoint]) !== jobs) throw new Error("the hint must not touch jobs or course");
      this.advanceTutorial();
      if (stepHint()) throw new Error("the hint must show once");
      const toldSnap = JSON.parse(JSON.stringify(this.serializeGame()));
      this.init(); s = this.state; this.applySaveData(hintSnap); s.docked = false;
      if (!stepHint()) throw new Error("a hint still owed must survive a save");
      s.docked = true;
      if (stepHint()) throw new Error("docking must put the hint away");
      this.init(); s = this.state; this.applySaveData(toldSnap); s.docked = false;
      if (stepHint()) throw new Error("a told hint must stay told after a load");
      this.init(); s = this.state; this.applySaveData(hintSnap); s.docked = false;
      s.onPlanet = true; stepHint(); s.onPlanet = false;
      if (stepHint()) throw new Error("a player who has already landed needs no hint");
      // near a world: the button says what it does, and lands
      this.init(); s = this.state; s.docked = false;
      const mira = s.planets.find(p => p.name === "Mira");
      s.x = mira.x + mira.r; s.y = mira.y; s.vx = s.vy = 0; s._radioLog = []; s._radioCd = {};
      this.update(1 / 60);
      const landB = this.landButton(), landLine = () => (s._radioLog.find(e => /near Mira/.test(e.text)) || {}).text || "";
      if (!landB || landB.label !== "◈ LAND ON MIRA") throw new Error("land button label: " + JSON.stringify(landB));
      if (!/Tap LAND/.test(landLine()) || /\[L\]/.test(landLine())) throw new Error("radio on touch: " + landLine());
      if (!this.flightTap(landB.x + landB.w - 3, landB.y + 5) || !input.landEdge) throw new Error("the whole land button must land");
      input.landEdge = input.closeMenu = false;
      s.nearBodyLabel = null; s._radioLog = []; s._radioCd = {}; this.namesKeys = () => true;
      this.update(1 / 60);
      if (!/\[L\] to land/.test(landLine())) throw new Error("radio with a keyboard: " + landLine());
      this.namesKeys = realKeys;
    }

    // ===== 21g) BATTLE MODE: hub · duel · AI tiers · multi-hull · save isolation =====
    this.init(); s = this.state;
    if (s.playMode !== "campaign" || s.battle !== null) throw new Error("boot playMode must be campaign");
    if (!this.startBattleSandbox) throw new Error("battle_mode not loaded");
    // AI profiles exist
    if (!this.battleAiProfile("easy") || !this.battleAiProfile("boss")) throw new Error("BATTLE_AI tiers missing");
    // Sandbox hub (profile slot) — sessionReady, no career writeback
    if (!this.enterBattleSandboxHub) throw new Error("enterBattleSandboxHub missing");
    this._selfTesting = true;   // don't touch real localStorage sandbox keys
    const rHub = this.enterBattleSandboxHub(1, { seed: 111, fresh: true });
    if (!rHub.ok) throw new Error("enterBattleSandboxHub failed");
    s = this.state;
    if (s.playMode !== "battle" || !s.battle || s.battle.phase !== "hub") throw new Error("sandbox hub phase");
    if (s.battle.lane !== "sandbox" || s.battle.sandboxSlot !== 1) throw new Error("sandbox hub lane/slot");
    if (!s.battle.sessionReady) throw new Error("hub must mark sessionReady");
    if (s.credits < 100000) throw new Error("fresh sandbox should start at 100k");
    if (!s.docked || s.dockTab !== "battle") throw new Error("hub must open docked on matches");
    // Launch match from hub without wiping fit
    const fitHull = s.ships && s.ships[0] && s.ships[0].hullKey;
    const rMatch = this.startBattleMatch("dm_1x1", { aiDifficulty: "normal", noiseGroups: 0 });
    if (!rMatch.ok) throw new Error("hub → match failed");
    if (s.battle.phase !== "match") throw new Error("match phase");
    if (!(s.ships && s.ships[0] && s.ships[0].hullKey === fitHull)) throw new Error("hub fit must survive match start");
    // Direct free-fit duel (tests / rematch path)
    const rSb = this.startBattleSandbox({ seed: 424242, noiseGroups: 0, aiDifficulty: "hard" });
    if (!rSb.ok) throw new Error("startBattleSandbox failed");
    s = this.state;
    if (s.playMode !== "battle") throw new Error("sandbox must set playMode battle");
    if (!s.battle || s.battle.phase !== "match" || s.battle.kind !== "sandbox_1x1") throw new Error("sandbox session shape");
    if (!s.battle.duel || !s.battle.p2) throw new Error("sandbox must spawn P1 vs P2 duel");
    if (s.battle.aiDifficulty !== "hard") throw new Error("aiDifficulty not applied");
    if (s.battle.p2.aiDifficulty !== "hard") throw new Error("P2 AI profile not applied");
    if (!s.battle.bounds) throw new Error("arena bounds missing");
    if (!s.regions.length || s.regions.length !== 1) throw new Error("1×1 arena region count: " + s.regions.length);
    // survey allowed in sandbox/DM (quiet SCAN vs loud SURVEY aggro tradeoff)
    if (!this.state.battle.rules.surveyAllowed) throw new Error("sandbox should allow survey for contact/aggro flow");
    // nebula sky plate assigned per arena seed
    if (!s.battle.sky || !s.battle.sky.plate) throw new Error("battle sky nebula missing");
    // scan list model exists
    if (!Array.isArray(s.scanList)) throw new Error("scanList must init as array");
    // hard walls
    s.x = s.battle.bounds.maxX + 500; s.vx = 50;
    this.clampBattleBounds();
    if (s.x > s.battle.bounds.maxX + 0.01) throw new Error("clampBattleBounds failed high-x");
    // campaign save must refuse in battle
    s.docked = true; s.dockKind = "station"; s.dockStationId = 0;
    s.savePoint = { x: s.x, y: s.y, kind: "station", id: 0, name: "test" };
    if (this.saveGame() !== false) throw new Error("saveGame must refuse in battle mode");
    this._selfTesting = false;
    // pure even-duel sim (all hulls have a key)
    if (!this.simEvenDuel) throw new Error("simEvenDuel missing");
    const sim = this.simEvenDuel({ seed: 7, hullKey: "vulture", noDrones: true, maxSec: 5, aDifficulty: "normal", bDifficulty: "normal" });
    if (!sim.even) throw new Error("even duel must start even");
    if (!this.battleHullKeys || this.battleHullKeys().length < 8) throw new Error("expected full hull roster");
    // control map size
    this.startBattleMatch("ctrl_2x2", { seed: 99, economy: "free", noiseGroups: 0, aiDifficulty: "easy" });
    if (this.state.regions.length !== 4) throw new Error("2×2 must be 4 regions: " + this.state.regions.length);
    if (!this.state.battle.rules.surveyAllowed) throw new Error("control map should allow survey");
    // exit restores campaign world under title flag path
    this.exitBattleToTitle();
    s = this.state;
    if (s.playMode !== "campaign" || s.battle !== null) throw new Error("exitBattle must clear battle session");
    if (!s.regions || s.regions.length < 10) throw new Error("exitBattle must re-init full world");
    // leave title closed for remaining tests (HEADLESS has no DOM title)
    s.titleOpen = false;

    // ===== 22) reset =====
    this.init(); const gs = this.getState();
    if (gs.credits !== CONFIG.startCredits || gs.tradeNetworkComplete || gs.hull !== CONFIG.baseShip.hullMax || gs.equipped !== 3 || gs.inventory !== 3) throw new Error("init reset");
    if (gs.ships !== 1 || gs.activeShip !== 1 || gs.escorts !== 0) throw new Error("init reset: ship registry");
    this._selfTesting = false;
    return true;
  },
});

/*=== HARNESS:BOOT ===========================================================*/
CONFIG.EDGE = { l: 0, r: 0, t: 0, b: 0 };   // set by fit()
if (HEADLESS) {
  globalThis.GAME = GAME; globalThis.GAME_CONFIG = CONFIG;
  GAME.wireUI(null, null); GAME.init();
} else {
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  GAME._canvas = canvas; GAME._ctx = ctx;
  GAME._input = input;
  // Bind a LOGICAL-dims proxy (not the raw canvas) so warp-UI draw + hit-boxes
  // use CONFIG.W/H units, matching the logical tap coords — the backing buffer
  // is now physical (device) pixels and would mis-scale both.
  ForgeWorld.setContext({ get width() { return CONFIG.W; }, get height() { return CONFIG.H; } }, ctx);
  // Aspect-adaptive viewport: the canvas fills the window in ANY orientation
  // instead of being locked to a 390×700 portrait box (which shrank to a tiny
  // letterboxed strip on rotation). We keep the SHORT screen axis ≈ VIEW_BASE
  // logical units so UI density feels the same portrait vs landscape, and let
  // the long axis grow. CONFIG.W/H are read live by the camera projection and
  // every corner-anchored HUD element, so they reflow automatically; the HUD's
  // cached scale is refreshed via ForgeHUD.resizeHUD.
  // Phones stay at 390 logical units on the short axis. On anything bigger the
  // base grows with the window, so a desktop browser shows MORE WORLD instead of
  // a magnified phone UI. Note k*scale is invariant under VIEW_BASE (see the
  // HUD's k = min(W/390, H/700)), so HUD elements keep their physical size —
  // this only buys visible world, it doesn't shrink the controls to nothing.
  const VIEW_BASE_MIN = 390, VIEW_BASE_MAX = 760;
  const viewBase = short => Math.max(VIEW_BASE_MIN, Math.min(VIEW_BASE_MAX, Math.round(short * 0.78)));
  // Logical→device pixel scale + origin for the per-frame base transform (set by
  // fit()). The origin is non-zero on notched phones — see the safe-area note below.
  let renderScaleX = 1, renderScaleY = 1, renderOffX = 0, renderOffY = 0;
  // Read the iPhone safe-area insets (CSS px) off the #safeProbe element. env()
  // is not reachable from JS directly, so the probe's padding carries the values.
  // Returns zeros on desktop/Android-without-cutout, which makes this a no-op there.
  // Cached — getComputedStyle forces layout, and toLog() runs on every
  // pointermove. Insets only change on resize / orientation, so fit() refreshes it.
  // CONFIG.EDGE holds the same insets in logical units, for what must reach under them (overworld.js full()).
  let safeIns = { t: 0, b: 0, l: 0, r: 0 }, safePoll = 0;
  const safeInsets = () => safeIns;
  // Measure the four probe boxes rather than parsing computed padding: WKWebView
  // reported `padding:env(safe-area-inset-*)` as 0px on a zero-size element even
  // while the identical env() correctly offset the VN skip button. A laid-out box
  // measured with getBoundingClientRect cannot lie about its own height.
  const probeSize = (id, axis) => {
    const el = document.getElementById(id);
    if (!el || !el.getBoundingClientRect) return 0;
    const r = el.getBoundingClientRect();
    return Math.max(0, axis === "h" ? r.height : r.width);
  };
  const readSafeInsets = () => ({
    t: probeSize("safeT", "h"), b: probeSize("safeB", "h"),
    l: probeSize("safeL", "w"), r: probeSize("safeR", "w"),
  });
  const fit = () => {
    // Cap the backing-buffer density at 2×. On dpr-3 phones the town's neon fills
    // and shadow-blurs are pixel-bound on the mobile GPU; rasterizing 3× the pixels
    // saturates it, the browser falls back to lower-res compositing (the "pixels
    // get bigger" + lag), and frames tank. 2× is still retina-sharp and cuts pixel
    // cost ~2.25× vs 3×. Purely a resolution cap — all layout stays in logical units.
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const vw = Math.max(1, innerWidth), vh = Math.max(1, innerHeight);
    // Safe-area inset (iPhone notch / Dynamic Island / home indicator). The
    // logical draw rect shrinks to the safe box while the backing buffer stays
    // full-bleed, so EVERY canvas-drawn element lands clear of the hardware from
    // this one place — the alternative was offsetting ~20 duplicated top-anchored
    // y-anchors across hud.js / ui.js / galaxy_map.js / overworld.js and
    // keeping them in sync forever. Before this, the VN SKIP button sat under the
    // status bar and was literally untappable. Zeros on non-notched devices.
    const ins = safeIns = readSafeInsets();
    const sw = Math.max(1, vw - ins.l - ins.r), sh = Math.max(1, vh - ins.t - ins.b);
    const scale = Math.min(sw, sh) / viewBase(Math.min(sw, sh));   // css px per logical unit
    CONFIG.W = Math.max(320, Math.round(sw / scale));
    CONFIG.H = Math.max(320, Math.round(sh / scale));
    // Backing buffer at FULL device resolution (css px × dpr) — not the logical
    // CONFIG.W/H, which would render a low-res buffer that CSS then stretches to
    // fill the viewport (blurry, esp. on Retina/dpr=2). All draw code stays in
    // logical units; the frame loop applies renderScale to map them onto the
    // physical buffer, so world coords / camera / HUD are untouched.
    canvas.width = Math.max(1, Math.round(vw * dpr));
    canvas.height = Math.max(1, Math.round(vh * dpr));
    canvas.style.width = vw + "px"; canvas.style.height = vh + "px";   // fill the viewport (no letterbox)
    renderScaleX = (sw * dpr) / CONFIG.W;                // logical unit → device px
    renderScaleY = (sh * dpr) / CONFIG.H;
    CONFIG.EDGE = { l: ins.l * dpr / renderScaleX, r: ins.r * dpr / renderScaleX, t: ins.t * dpr / renderScaleY, b: ins.b * dpr / renderScaleY };
    renderOffX = ins.l * dpr; renderOffY = ins.t * dpr;  // logical origin → inside the safe box
    // ForgeHUD lays out from the dims it's handed — feed it LOGICAL, not the
    // physical buffer, so its k/font sizing stays in logical units.
    if (typeof ForgeHUD !== "undefined" && ForgeHUD.resizeHUD) ForgeHUD.resizeHUD({ width: CONFIG.W, height: CONFIG.H });
  };
  fit();
  requestAnimationFrame(fit);                 // re-fit once first layout settles
  addEventListener("load", fit);              // and after full load (fonts/among late layout)
  addEventListener("resize", fit);
  addEventListener("orientationchange", () => { setTimeout(fit, 100); setTimeout(fit, 300); });
  if (window.visualViewport) visualViewport.addEventListener("resize", fit);
  GAME.wireUI(canvas, ctx); GAME.wireLoadoutDOM(); GAME.wireDroneDOM(); GAME.wireContractsDOM(); GAME.wireFleetDOM(); GAME.wireStoreDOM(); GAME.wireWarpDOM(); GAME.wireShipsDOM(); GAME.wireFortifyDOM(); GAME.wireSkillsUI(); GAME.wireVictoryDOM(); GAME.wireSaveUI(); GAME.wireTutorialDOM(); GAME.wireTitleDOM();
  if (GAME.wireBattleDOM) GAME.wireBattleDOM();
  if (GAME.wireRadioLogDOM) GAME.wireRadioLogDOM();
  GAME.init();
  GAME.migrateLegacySave();   // pre-slot space_hauler_save → slot 1 (one-time; logs to console)
  GAME.showTitleScreen();     // boot lands on the title — NEW GAME / LOAD GAME drive the run from there
  // Preload the external AI PNG art (sprites/*.png) behind the title screen
  // (its hero shot is a plain CSS background, loaded by the browser itself).
  // The intro cutscene now fires from the title's new-game flow (_beginRun).
  // Safety timeout: never let a stalled image block boot forever.
  ART.load(() => {});
  setTimeout(() => { ART.ready = true; }, 6000);

  // Landing UX QA: open game.html?qa_land=mira (or vesper/cinder/dusk/sorn/selene).
  // Skips title, lands, and marks window.__LANDING_QA_READY
  // once a few frames have painted (for headless screenshot harnesses).
  (function wireLandingQA() {
    try {
      const q = new URLSearchParams(location.search || "");
      const planet = (q.get("qa_land") || "").toLowerCase();
      if (!planet) return;
      const allowed = { mira:1, vesper:1, cinder:1, dusk:1, sorn:1, selene:1 };
      if (!allowed[planet]) { console.warn("qa_land: unknown planet", planet); return; }
      const go = () => {
        try {
          const s = GAME.state;
          if (!s) { window.__LANDING_QA_ERROR = "no GAME.state"; return; }
          s.titleOpen = false;
          s.docked = false;
          s.galaxyMapOpen = false;
          s.victoryOpen = false;
          if (typeof GAME._hideTitle === "function") GAME._hideTitle();
          const tp = document.getElementById("titlePanel");
          if (tp) { tp.classList.remove("show"); tp.style.display = "none"; }
          OVERWORLD.land(s, planet);
          if (!s.ships || !s.ships.length) {
            s.ships = [{ id: 1, hullKey: "vulture", name: "Vulture" }];
            s.activeShipId = 1;
          }
          for (let i = 0; i < 10; i++) {
            try { OVERWORLD.tick(0.05, s); } catch (e) {}
          }
          let n = 0;
          const wait = () => {
            n++;
            if (n < 90 && !(typeof ART !== "undefined" && ART.ready)) {
              requestAnimationFrame(wait); return;
            }
            let frames = 0;
            const paint = () => {
              frames++;
              if (frames < 24) { requestAnimationFrame(paint); return; }
              window.__LANDING_QA_READY = true;
              window.__LANDING_QA_PLANET = planet;
              window.__LANDING_QA_ONPLANET = !!s.onPlanet;
              document.title = "QA land:" + planet + (s.onPlanet ? " OK" : " FAIL");
            };
            requestAnimationFrame(paint);
          };
          requestAnimationFrame(wait);
        } catch (err) {
          console.error("qa_land failed", err);
          window.__LANDING_QA_ERROR = String(err && err.message || err);
        }
      };
      setTimeout(go, 250);
    } catch (_) { /* ignore */ }
  })();
  // The worst-case battle with its numbers on screen: game.html?qa_stress=1.
  if (new URLSearchParams(location.search).has("qa_stress")) document.head.appendChild(Object.assign(document.createElement("script"), { src: "tools/stress/scene.js" }));
  // Web Audio unlocks only inside a user gesture; left attached so a
  // browser-suspended context (tab switch) resumes on the next input too
  addEventListener("pointerdown", () => AUDIO.unlock());
  // Kill iOS/WebView long-press text selection / callout while flying
  document.addEventListener("selectstart", (e) => {
    if (e.target && e.target.id === "game") e.preventDefault();
    if (GAME.state && !GAME.state.docked && !GAME.state.titleOpen && !GAME.state.radioExpanded)
      e.preventDefault();
  });
  document.addEventListener("gesturestart", (e) => e.preventDefault());
  addEventListener("keydown", () => AUDIO.unlock());
  // RAF pauses hidden — don't leave the hum running; and save, as iOS may close a hidden app
  document.addEventListener("visibilitychange", () => { if (document.hidden) { AUDIO.stopAll(); GAME.saveOnHide(); } });
  addEventListener("pagehide", () => GAME.saveOnHide());

  // ---- keyboard ----
  const held = {};
  const applyKeys = () => { input.ax = (held.right ? 1 : 0) - (held.left ? 1 : 0); input.ay = (held.down ? 1 : 0) - (held.up ? 1 : 0); };
  const keyDir = k => ({ arrowleft: "left", a: "left", arrowright: "right", d: "right", arrowup: "up", w: "up", arrowdown: "down", s: "down" }[k]);
  addEventListener("keydown", e => {
    if (e.repeat) return;   // held keys never re-fire edge intents (E on a confirm dialog would launch)
    input.keyed = true;     // a keyboard is in use: texts may name keys (tutorial.js namesKeys)
    const m = keyDir(e.key.toLowerCase());
    if (m) { held[m] = true; applyKeys(); e.preventDefault(); }
    if (e.key === " ") { input.tractorEdge = true; e.preventDefault(); }
    if (e.key === "=" || e.key === "+") { if (GAME.state.galaxyMapOpen) GAME.mapZoomBy(1.5, CONFIG.W / 2, CONFIG.H / 2 + 10); else input.zoomEdge = 1; }
    if (e.key === "-" || e.key === "_") { if (GAME.state.galaxyMapOpen) GAME.mapZoomBy(1 / 1.5, CONFIG.W / 2, CONFIG.H / 2 + 10); else input.zoomEdge = -1; }
    if (e.key === "q" || e.key === "Q") input.toggleMode = true;
    if (e.key === "e" || e.key === "E" || e.key === "Enter") input.dock = true;
    if (e.key === "f" || e.key === "F") input.refuel = true;
    if (e.key === "b" || e.key === "B") input.returnToBase = true;
    if (e.key === "m" || e.key === "M") input.mapToggle = true;
    if (e.key === "t" || e.key === "T") input.radioToggle = true;
    if (e.key === "y" || e.key === "Y") input.radioCycle = true;
    if (e.key === "c" || e.key === "C") GAME.openWaitingChoice();
    if (e.key === "k" || e.key === "K") input.deepScan = true;
    if (e.key === "l" || e.key === "L") { input.landEdge = true; input.closeMenu = true; }
    if (e.key === "Escape" && !WRIST.close() && !STATION_ROOM.back(GAME.state)) input.closeMenu = true;
    if (e.key >= "1" && e.key <= "6") input.skillTap = +e.key - 1;   // toggle skill/weapon in slot 0–5
    if (e.key === "g" || e.key === "G") {
      DEBUG = !DEBUG;
      // Mirror into the quest-skip flag so turn-in skip tracks the G toggle.
      if (typeof CONFIG !== "undefined") CONFIG.debugQuestSkip = !!DEBUG;
      if (typeof toast === "function")
        toast(DEBUG ? "DEBUG ON — quest turn-in skips objectives" : "DEBUG OFF",
          DEBUG ? "#ffd24a" : "#9aa7b8", 2.2);
    }
  });
  addEventListener("keyup", e => { const m = keyDir(e.key.toLowerCase()); if (m) { held[m] = false; applyKeys(); } });
  addEventListener("wheel", e => {
    if (GAME.state.galaxyMapOpen) {
      const p = toLog(e);
      GAME.mapZoomBy(e.deltaY < 0 ? 1.18 : 1 / 1.18, p.x, p.y); return;
    }
    input.zoomEdge = e.deltaY < 0 ? 1 : -1;
  }, { passive: true });

  // ---- pointer ----
  // Client px → logical units. The canvas is full-bleed but drawing is inset to
  // the safe area (see fit()), so the same inset MUST come off here or every tap
  // lands ~59pt above what the player sees on a notched iPhone.
  const toLog = e => {
    const r = canvas.getBoundingClientRect(), ins = safeInsets();
    const sw = Math.max(1, r.width - ins.l - ins.r), sh = Math.max(1, r.height - ins.t - ins.b);
    return { x: (e.clientX - r.left - ins.l) / sw * CONFIG.W,
             y: (e.clientY - r.top - ins.t) / sh * CONFIG.H };
  };
  // Held-pointer flag (window-wide, capture phase — sees DOM-panel taps too).
  // Live dock panels (fleet/ships) check this before their periodic re-render:
  // rebuilding a button between a tap's press and release kills its click.
  const heldPtrs = new Set();
  addEventListener("pointerdown", e => heldPtrs.add(e.pointerId), true);
  const dropHeld = e => heldPtrs.delete(e.pointerId);
  addEventListener("pointerup", dropHeld, true); addEventListener("pointercancel", dropHeld, true);
  GAME.uiPointerHeld = () => heldPtrs.size > 0;
  const ptrs = new Map();
  let aimPtr = null, aimId = null, pinch0 = 0, pending = null, mapPtr = null, flyPending = null;
  const MOVE_THRESH = 12, HOLD_MS = 180;
  // gear tab is the #gearPanel DOM overlay (own listeners); it eats canvas pointers while shown
  const overlayActive = () => { const s = GAME.state; return s.warpOverlay || s.docked || s.galaxyMapOpen || s.victoryOpen || s.onPlanet; };
  canvas.addEventListener("pointerdown", e => {
    const p = toLog(e); ptrs.set(e.pointerId, p);
    const s = GAME.state;
    if (overlayActive()) {
      // On the planet surface a single-finger tap sets a walk destination; a
      // second finger is a pinch-zoom, handled by OVERWORLD's own touch listeners, so
      // don't let it register as a tap.
      if (s.onPlanet) { if (e.isPrimary) GAME.overlayClick(p.x, p.y); return; }   // primary finger, not ptrs.size: a lost pointerup must not deaden taps
      // Galaxy map: one finger drags to pan, two pinch to zoom; a clean tap (no
      // drag) falls through to the on-map buttons on pointerup.
      if (s.galaxyMapOpen) {
        if (ptrs.size >= 2) { const a = [...ptrs.values()]; pinch0 = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y); mapPtr = null; }
        else mapPtr = { id: e.pointerId, x: p.x, y: p.y, moved: false };
        return;
      }
      if (s.docked && !STATION_ROOM.here(s) && GAME.hitDockTabs(p.x, p.y)) return;
      GAME.overlayClick(p.x, p.y); return;
    }
    if (WRIST.tap(p.x, p.y)) { ptrs.delete(e.pointerId); return; }   // before the count: a finger that steers goes on steering
    if (ptrs.size === 1) {
      if (GAME.flightTap(p.x, p.y)) { ptrs.delete(e.pointerId); return; }
      if (GAME.pickGrabbableAt(p.x, p.y) || GAME.pickAlienAt(p.x, p.y) || GAME.pickTraderAt(p.x, p.y) || GAME.pickSiteThingAt(p.x, p.y)) pending = { id: e.pointerId, x: p.x, y: p.y, t: performance.now() };
      else if (s.tapFly) {
        // Tap-to-fly: empty-space press becomes a course on clean pointerup
        // (not hold-to-aim). Drag past MOVE_THRESH still cancels into a no-op.
        flyPending = { id: e.pointerId, x: p.x, y: p.y, t: performance.now(), moved: false };
      } else { aimPtr = p; aimId = e.pointerId; }
    } else if (ptrs.size === 2) {
      const a = [...ptrs.values()];
      pinch0 = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y);
      aimPtr = aimId = null; pending = null; flyPending = null; input.ax = input.ay = 0;
    }
  });
  addEventListener("pointermove", e => {
    if (!ptrs.has(e.pointerId)) return; const p = toLog(e); ptrs.set(e.pointerId, p);
    if (GAME.state.galaxyMapOpen) {
      if (ptrs.size >= 2) {   // pinch → zoom toward the gesture midpoint
        const a = [...ptrs.values()], d = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y);
        if (pinch0 > 0 && d > 0) GAME.mapZoomBy(d / pinch0, (a[0].x + a[1].x) / 2, (a[0].y + a[1].y) / 2);
        pinch0 = d;
      } else if (mapPtr && mapPtr.id === e.pointerId) {   // one finger → pan
        const dx = p.x - mapPtr.x, dy = p.y - mapPtr.y;
        if (Math.abs(dx) + Math.abs(dy) > 1) mapPtr.moved = true;
        GAME.mapPanBy(dx, dy); mapPtr.x = p.x; mapPtr.y = p.y;
      }
      return;
    }
    if (ptrs.size >= 2) { const a = [...ptrs.values()], d = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y);
      if (pinch0 && Math.abs(d - pinch0) > 26) { input.zoomEdge = d > pinch0 ? 1 : -1; pinch0 = d; } return; }
    if (pending && e.pointerId === pending.id) {
      if (Math.hypot(p.x - pending.x, p.y - pending.y) > MOVE_THRESH) { aimPtr = p; aimId = pending.id; pending = null; } else return;
    }
    if (flyPending && e.pointerId === flyPending.id) {
      if (Math.hypot(p.x - flyPending.x, p.y - flyPending.y) > MOVE_THRESH) flyPending.moved = true;
    }
    if (aimId === e.pointerId) aimPtr = p;
  });
  const endPtr = e => {
    if (GAME.state.galaxyMapOpen) {
      const last = ptrs.get(e.pointerId); ptrs.delete(e.pointerId);
      if (mapPtr && mapPtr.id === e.pointerId) {
        if (!mapPtr.moved && last) GAME.galaxyMapClick(last.x, last.y);   // a tap that didn't pan → the on-map buttons
        mapPtr = null;
      }
      if (ptrs.size < 2) pinch0 = 0;
      return;
    }
    const last = ptrs.get(e.pointerId);
    ptrs.delete(e.pointerId);
    if (pending && e.pointerId === pending.id) { input.pickX = pending.x; input.pickY = pending.y; pending = null; }
    if (flyPending && e.pointerId === flyPending.id) {
      // Clean tap → set / replace course. Drag cancelled the course set.
      if (!flyPending.moved && last && GAME.state.tapFly)
        GAME.setTapFlyDest(flyPending.x, flyPending.y);
      flyPending = null;
    }
    if (e.pointerId === aimId) { aimPtr = aimId = null; input.ax = input.ay = 0; applyKeys(); }
    if (ptrs.size < 2) pinch0 = 0;
  };
  addEventListener("pointerup", endPtr); addEventListener("pointercancel", endPtr);
  // iOS drops pointerup after system gestures → phantom pointers; purge on focus loss
  const purgePtrs = () => { ptrs.clear(); heldPtrs.clear(); aimPtr = aimId = null; pending = flyPending = mapPtr = null; pinch0 = 0; for (const k in held) held[k] = false; applyKeys(); input.ax = input.ay = 0; };
  addEventListener("blur", purgePtrs); document.addEventListener("visibilitychange", () => { if (document.hidden) purgePtrs(); });

  const applyAim = () => {
    // Hold-to-thrust only — tap-fly never latches aim from a held finger
    if (GAME.state && GAME.state.tapFly) return;
    if (pending && performance.now() - pending.t > HOLD_MS) { aimPtr = { x: pending.x, y: pending.y }; aimId = pending.id; pending = null; }
    if (!aimPtr) return;
    const v = GAME.aimVector(aimPtr.x, aimPtr.y); input.ax = v.ax; input.ay = v.ay;
  };

  const drawLoadingScreen = () => {
    ctx.fillStyle = "#05070d"; ctx.fillRect(0, 0, CONFIG.W, CONFIG.H);
    ctx.textAlign = "center";
    ctx.fillStyle = "#8fd0ff"; ctx.font = "bold 18px monospace";
    ctx.fillText("SPACE HAULER", CONFIG.W / 2, CONFIG.H / 2 - 12);
    ctx.fillStyle = "#7f8ea6"; ctx.font = "12px monospace";
    ctx.fillText("Loading assets…", CONFIG.W / 2, CONFIG.H / 2 + 14);
    ctx.textAlign = "left";
  };
  let last = performance.now(), threw = 0; const took = GAME.took = { logic: 0, draw: 0, gap: 0 };   // ms: the last frame's work, and the time since the one before
  (function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, 1 / 20), before = last; last = now;
    // Base transform: map logical CONFIG.W/H units onto the physical (device-px)
    // buffer. Re-applied every frame (canvas.width= in fit() resets the context,
    // and it defends against any sub-draw that might touch the transform). All
    // sub-draws use balanced save/restore, so this persists through the frame.
    // iOS resolves the safe-area insets asynchronously — WKWebView reports 0 for
    // the first frames and fires no resize event when they land, so a one-shot
    // read at boot is permanently stale (CSS env() self-updates; a JS snapshot
    // does not). Re-measure periodically and re-fit when the values move.
    if ((safePoll = (safePoll + 1) % 30) === 0) {
      const now = readSafeInsets();
      if (now.t !== safeIns.t || now.b !== safeIns.b || now.l !== safeIns.l || now.r !== safeIns.r) fit();
    }
    // Wipe the FULL backing buffer, not just the logical rect: the safe-area
    // inset leaves a band outside the drawn area that the game's own background
    // fill never touches, so stale pixels from a pre-inset frame linger in the
    // notch strip forever.
    // On foot the world says when a picture is due (30 a second at most); until then the last one stays.
    const s = GAME.state, rests = ART.ready && (s.onPlanet || STATION_ROOM.here(s)) && !s.titleOpen && !s.warpOverlay && !OVERWORLD.due(now);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (!rests) { ctx.fillStyle = "#05070d"; ctx.fillRect(0, 0, canvas.width, canvas.height); }
    ctx.setTransform(renderScaleX, 0, 0, renderScaleY, renderOffX, renderOffY);
    if (!ART.ready) { drawLoadingScreen(ctx); return; }   // hold the first frames until PNG art settles
    try {
      if (!overlayActive()) applyAim();
      const t0 = performance.now(); GAME.update(dt); const t1 = performance.now(); if (!rests) GAME.draw(ctx);
      took.logic = t1 - t0; took.draw = performance.now() - t1; took.gap = now - before; FLIGHT.pace(took.logic + took.draw, took.gap);
    }
    catch (e) { if (threw++ < 3) setTimeout(() => { throw e; }, 0); }
  })(last);
}
/*=== HARNESS:CODE:END ===*/
