/*=== HARNESS:ENCOUNTERS =====================================================*/
// Phase 2 — Skyrim-style dynamic encounters. Random events spawn near the
// player while flying (max 5 active, 650–2200 out, never near a station),
// trigger on approach (<450) and despawn if ignored. Forge modules are called
// by API only: ForgeFaction spawns the hostile squads, ForgeItemSystem rolls
// the salvage. Minimap icons overlay ForgeHUD's minimap (same geometry) so the
// forge module stays untouched.
const ENCOUNTERS = {
  maxActive: 5,
  spawnEveryFaction: 32,                   // quieter inside claimed nebulae
  spawnEveryVoid: 16,                      // voids hunt you
  spawnMin: 650, spawnMax: 2200,           // spawn ring around the player
  triggerR: 450, stationClearR: 600,       // approach trigger / station keep-out
  lifeMin: 120, lifeMax: 180,              // seconds before an ignored event despawns
  markerR: 1500,                           // world-space marker visible range
  types: [                                 // color / label lookup (weights unused)
    { type: "pirate_ambush",   w: 0.40, drift: true,  col: "#ff5060" },
    { type: "faction_battle",  w: 0.25, drift: true,  col: "#b06cff" },
    { type: "derelict",        w: 0.20, drift: false, col: "#ffd24a" },
    { type: "distress_signal", w: 0.15, drift: false, col: "#ff9a3c" },
  ],
  // Claimed space: navy drama + salvage. Pirate voids: ambushes + wrecks.
  typesFaction: [
    { type: "faction_battle",  w: 0.32, drift: true,  col: "#b06cff" },
    { type: "distress_signal", w: 0.26, drift: false, col: "#ff9a3c" },
    { type: "derelict",        w: 0.24, drift: false, col: "#ffd24a" },
    { type: "pirate_ambush",   w: 0.18, drift: true,  col: "#ff5060" },
  ],
  typesVoid: [
    { type: "pirate_ambush",   w: 0.56, drift: true,  col: "#ff5060" },
    { type: "derelict",        w: 0.22, drift: false, col: "#ffd24a" },
    { type: "distress_signal", w: 0.14, drift: false, col: "#ff9a3c" },
    { type: "faction_battle",  w: 0.08, drift: true,  col: "#b06cff" },
  ],
};

// Faction patrols — territory-aware wings distinct from the random encounter
// ring above. A 2–3 ship group spawns at a faction outpost near the player and
// slowly orbits it; it engages when the player has recent blood on their hands
// against that faction (any kill in the 5-min ledger → 500u picket, 3+ kills →
// aggressive-on-sight at 1500u — see game/politics.js), or joins any firefight
// that strays into its picket line. A patrol nobody provokes stands down after
// its 3-minute shift.
const PATROLS = {
  maxActiveFaction: 3, spawnEveryFaction: 36,
  maxActiveVoid: 0,                    // no navy pickets in pirate space
  spawnMin: 2500, spawnMax: 7000,      // candidate outposts this far from the ship
  stationClearR: 3000,                 // no patrol theater on station approaches
  orbitMin: 800, orbitMax: 1200,       // orbit radius around the outpost
  orbitOmega: 0.05,                    // rad/s (~50 u/s at 1000u)
  engageR: 500, aggroEngageR: 1500,    // picket trigger / aggressive-on-sight
  life: 180,                           // seconds before an unbothered patrol stands down
  strayR: 9000,                        // a squad of no place, home again and this far from the player, is gone
  despawnR: 12000,                     // player past this → fold the patrol out
};

Object.assign(GAME, {
  initEncounters(s) { s = s || this.state; s.encounters = []; s.patrols = []; this._nextEncId = 1; },

  // ---- the packs of the map: round every planet and in the big clouds, the same in every game ----
  // squads: { k, x, y, faction, n, lost: { ship: clock() of its death } }. A dead ship is missing until its time is up,
  // over saves too; then the pack is whole again, but never while the player is near.
  seedSquads() {
    const s = this.state, at = (x, y, faction) => s.squads.push({ k: s.squads.length, x, y, faction, lost: {}, ships: [] });
    const rng = ForgeItemSystem.seedRng(4242); s.squads = [];
    for (const p of s.planets) for (let n = 1 + ((rng() * 2) | 0); n > 0; n--) {
      const a = rng() * TAU, d = p.r * 3 + rng() * p.r * 4;
      at(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, p.faction);
    }
    for (const neb of ForgeWorld.getNebulas()) for (let g = 0; g < CONFIG.groupsPerNebula; g++)   // pirate voids: the nearest hub's navy
      at(neb.pos.x + (rng() - 0.5) * neb.radius, neb.pos.y + (rng() - 0.5) * neb.radius, this.spawnFactionAt(neb.pos.x, neb.pos.y));
    for (const q of s.squads) this._fillSquad(q);
  },
  _fillSquad(q) {   // the same ships every time: rolled from the pack's own number
    const s = this.state, rng = ForgeItemSystem.seedRng(7000 + q.k), danger = getDangerLevel(q.x, q.y);
    const grp = ForgeFaction.generateGroup(q.faction, q, { rng, packRole: ForgeFaction.pickPackKind(danger, rng), danger });
    q.ships = [grp.leader, ...grp.followers];
    q.ships.forEach((a, i) => { if (q.lost[i] == null) s.aliens.push(applyDangerToShip(a, danger)); });
  },
  updateSquads() {
    const s = this.state, now = this.clock();
    for (const q of s.squads) {
      q.ships.forEach((a, i) => { if (a.hp.hull <= 0 && q.lost[i] == null) q.lost[i] = now; });
      const quiet = this.quiet(q), due = quiet ? q.ships.length : !q.ships.length || Object.values(q.lost).some(t => now - t > CONFIG.home.squad.dead);
      if (!due || this.dist(s.x, s.y, q.x, q.y) < PATROLS.strayR) continue;
      s.aliens = s.aliens.filter(a => !q.ships.includes(a)); q.ships = []; if (quiet) continue;
      for (const i in q.lost) if (now - q.lost[i] > CONFIG.home.squad.dead) delete q.lost[i];
      this._fillSquad(q);
    }
    if (s.aliens.some(a => a._stray)) s.aliens = s.aliens.filter(a => !(a._stray && a.state === "IDLE" && !a._raidTraderId && this.dist(s.x, s.y, a.x, a.y) > PATROLS.strayR));
  },

  // per-frame: age + drift + cull, roll a spawn, trigger on player approach
  updateEncounters(dt, s) {
    s = s || this.state;
    this.updateSquads();
    this.updateFactionPatrols(dt, s);
    const enc = s.encounters;
    for (let i = enc.length - 1; i >= 0; i--) {
      const e = enc[i];
      e.life -= dt; e.x += e.vx * dt; e.y += e.vy * dt;
      if (e.resolved || e.life <= 0) enc.splice(i, 1);
    }
    if (s.atStation || s.dead) return;
    const every = this._encSpawnEvery(s.x, s.y);
    if (enc.length < ENCOUNTERS.maxActive && rnd() < dt / every) this.spawnEncounter(s);
    for (const e of enc)
      if (!e.resolved && this.dist(s.x, s.y, e.x, e.y) < ENCOUNTERS.triggerR) this.triggerEncounter(e, s);
  },

  _encSpaceKind(x, y) {
    const f = (typeof claimFactionAt === "function") ? claimFactionAt(x, y) : null;
    return (!f || f === "pirate") ? "void" : "faction";
  },
  _encSpawnEvery(x, y) {
    const kind = this._encSpaceKind(x, y);
    let every = kind === "void" ? ENCOUNTERS.spawnEveryVoid : ENCOUNTERS.spawnEveryFaction;
    const dl = (typeof getDangerLevel === "function") ? getDangerLevel(x, y) : 3;
    if (kind === "faction" && dl <= 2) every *= 1.35;   // dock approaches stay quieter
    return every;
  },
  _encPickSpec(x, y, rng) {
    rng = rng || rnd;
    const table = this._encSpaceKind(x, y) === "void" ? ENCOUNTERS.typesVoid : ENCOUNTERS.typesFaction;
    let roll = rng(), spec = table[0];
    for (const t of table) { roll -= t.w; if (roll < 0) { spec = t; break; } }
    return spec;
  },
  // weighted type roll + a spawn point on the 650–2200 ring that is clear of
  // every station (a few placement attempts; a crowded sky just skips a beat)
  spawnEncounter(s) {
    s = s || this.state;
    if (s.encounters.length >= ENCOUNTERS.maxActive) return null;
    const spec = this._encPickSpec(s.x, s.y, rnd);
    const stations = ForgeWorld.getStations();
    let x = 0, y = 0, placed = false;
    for (let tries = 0; tries < 8 && !placed; tries++) {
      const a = rnd() * TAU, d = ENCOUNTERS.spawnMin + rnd() * (ENCOUNTERS.spawnMax - ENCOUNTERS.spawnMin);
      x = s.x + Math.cos(a) * d; y = s.y + Math.sin(a) * d;
      placed = stations.every(st => this.dist(x, y, st.pos.x, st.pos.y) >= ENCOUNTERS.stationClearR);
    }
    if (!placed || spec.type !== "derelict" && this.quiet({ x, y })) return null;
    const da = rnd() * TAU, dv = spec.drift ? 0.3 + rnd() * 0.2 : 0;   // slow drift or stationary
    const e = { id: this._nextEncId++, type: spec.type, x, y,
      life: ENCOUNTERS.lifeMin + rnd() * (ENCOUNTERS.lifeMax - ENCOUNTERS.lifeMin),
      resolved: false, vx: Math.cos(da) * dv, vy: Math.sin(da) * dv, data: {} };
    s.encounters.push(e);
    return e;
  },

  // spawn a squad at (x,y) already ALERT — flying into an encounter drags you
  // in. Size by local danger (dangerGroupSize), strength by CONFIG.spawn.
  _encGroup(s, faction, x, y, opts) {
    opts = opts || {};
    const dl = getDangerLevel(x, y);
    const size = dangerGroupSize(dl, rnd);
    const grp = ForgeFaction.generateGroup(faction, { x, y }, {
      rng: rnd, followerCount: size - 1, danger: dl,
    });
    const squad = [grp.leader, ...grp.followers];
    for (const a of squad) { applyDangerToShip(a, dl); a._stray = true; s.aliens.push(a); }
    if (opts.alert !== false) ForgeFaction.activateGroup(grp.leader, squad);
    return squad;
  },
  // Fleeing civilian for pirate ambush / distress — one-way to nearest station.
  _encSpawnPrey(s, e, civKind) {
    if (typeof this._spawnCivilian !== "function") return null;
    const stations = ForgeWorld.getStations();
    let nearest = stations[0], nd = Infinity;
    for (let i = 0; i < stations.length; i++) {
      const st = stations[i];
      const d = Math.hypot(st.pos.x - e.x, st.pos.y - e.y);
      if (d < nd) { nd = d; nearest = st; }
    }
    const route = nearest
      ? { from: { id: "distress", x: e.x, y: e.y, kind: "space" },
          to: { id: "st" + nearest.id, x: nearest.pos.x, y: nearest.pos.y, kind: "station" } }
      : null;
    const civ = this._spawnCivilian(civKind, { x: e.x, y: e.y }, {
      distress: true, progress: 0, noEscorts: true, route,
    });
    if (civ) this._hydrateNpc(civ, true);
    return civ;
  },
  // scatter a rolled salvage item near (x,y) as a loot orb (player.js updateLoot)
  _encLoot(s, x, y, item) {
    if (!item) return;
    s.loot.push({ x: x + (rnd() - 0.5) * 220, y: y + (rnd() - 0.5) * 220,
      vx: (rnd() - 0.5) * 16, vy: (rnd() - 0.5) * 16, item, t: 0 });
  },
  // derelict salvage: junk_crate pool base at a forced Rare/Unique tier
  // (rollDrop always tier-rolls by weight, so base and tier are picked apart)
  _encRareDrop() {
    const r = ForgeItemSystem.rollTier("junk_crate", { rng: rnd });
    return ForgeItemSystem.generateItem(r.baseType, rnd() < 0.65 ? "rare" : "unique", { ilvl: 6, rng: rnd });
  },

  // Combat-skill biased loot so fights teach the new hotbar kit.
  _encSkillDrop(pool, tier, ilvl) {
    const SKILL_BIAS = [
      "emp_bomb", "stasis_web", "burn_drive", "evade_boost", "combat_hardener",
      "shield_regen_module", "armor_repair_module", "cluster_bomb", "target_painter",
      "overload_pulse", "energy_neut", "heavy_torpedo"
    ];
    const prefer = SKILL_BIAS.filter(b => ForgeItemSystem.DB && ForgeItemSystem.DB.bases[b]);
    let baseType = null;
    if (prefer.length && rnd() < 0.72) baseType = prefer[(rnd() * prefer.length) | 0];
    else {
      const r = ForgeItemSystem.rollTier(pool || "junk_crate", { rng: rnd });
      baseType = r.baseType;
    }
    if (!baseType) return null;
    return ForgeItemSystem.generateItem(baseType, tier, { ilvl: ilvl || 4, rng: rnd });
  },

  _encTeachTip(type, s) {
    if (!s || s._encSkillTip) return;
    s._encSkillTip = true;
    const tips = {
      pirate_ambush: "TIP — peel the skipjacks off the hauler, then the wrecker",
      faction_battle: "TIP — Web holds runners · Neut hurts logi packs",
      distress_signal: "TIP — kill the raiders before they hole the tug",
    };
    const tip = tips[type];
    if (tip) toast(tip, "#8fd0ff", 3.5);
  },

  triggerEncounter(e, s) {
    s = s || this.state;
    if (e.resolved) return;
    e.resolved = true;
    const voided = this._encSpaceKind(e.x, e.y) === "void";
    const dl = getDangerLevel(e.x, e.y);
    if (e.type === "pirate_ambush") {
      const prey = this._encSpawnPrey(s, e, rnd() < 0.6 ? "hauler" : "trader");
      const squad = this._encGroup(s, "pirate", e.x + 90, e.y, { alert: false });
      if (prey) for (const al of squad) { al._raidTraderId = prey.id; al._raidCd = 0; }
      toast(voided ? "⚠ PIRATE AMBUSH — convoy under fire" : "⚠ PIRATE AMBUSH — save the hauler", "#ff5060");
      sfx("warn");
      this._encTeachTip(e.type, s);
    } else if (e.type === "faction_battle") {  // local navy vs a rival
      const here = (typeof spawnFactionAt === "function") ? spawnFactionAt(e.x, e.y) : "vex";
      const rivals = (CONFIG.factions || ["vex", "krag", "nox"]).filter(f => f !== here);
      const other = rivals.length ? rivals[(rnd() * rivals.length) | 0] : "krag";
      this._encGroup(s, here, e.x, e.y);
      this._encGroup(s, other, e.x + 200, e.y);
      toast("⚔ FACTION BATTLE", "#b06cff"); sfx("warn");
      this._encTeachTip(e.type, s);
    } else if (e.type === "derelict") {        // 4–7 high-tier salvage, no fight
      const n = 4 + (rnd() * 4 | 0) + (voided ? 1 : 0);
      for (let i = 0; i < n; i++) {
        const it = (i === 0)
          ? this._encSkillDrop("junk_crate", rnd() < 0.5 ? "unique" : "rare", Math.max(6, dl + 2))
          : this._encRareDrop();
        if (it) this._encLoot(s, e.x, e.y, it);
      }
      toast(voided ? "◈ DERELICT — void salvage" : "◈ DERELICT — salvage adrift", "#ffd24a"); sfx("grab");
    } else if (e.type === "distress_signal") {
      const civ = this._encSpawnPrey(s, e, rnd() < 0.55 ? "tug" : "hauler");
      const squad = this._encGroup(s, "pirate", e.x + 90, e.y, { alert: false });
      if (civ) for (const al of squad) { al._raidTraderId = civ.id; al._raidCd = 0; }
      toast("◈ DISTRESS — civilian under fire, save the tug", "#ff9a3c"); sfx("warn");
      this._encTeachTip(e.type, s);
    }
  },

  // ---- faction patrols --------------------------------------------------------
  updateFactionPatrols(dt, s) {
    s = s || this.state;
    if (!s.patrols) s.patrols = [];
    for (let i = s.patrols.length - 1; i >= 0; i--) {
      const p = s.patrols[i];
      p.ships = p.ships.filter(sh => sh.state !== "DEAD" && sh.hp.hull > 0 && s.aliens.includes(sh));
      if (!p.ships.length) { p.host.patrolLost = this.clock(); s.patrols.splice(i, 1); continue; }
      if (!p.engaged && p.ships.some(sh => sh.aggro || sh.hp._sinceHit < 1)) p.engaged = true;
      if (this.dist(s.x, s.y, p.cx, p.cy) > PATROLS.despawnR) { this._despawnPatrol(p, s, i); continue; }
      if (p.engaged && p.ships.every(sh => sh.state === "IDLE")) { p.engaged = false; p.t = PATROLS.life; p.r = CONFIG.homePost; for (const sh of p.ships) sh._woken = false; }   // home again: back to their rounds
      if (p.engaged) continue;   // ForgeFaction AI owns them once the shooting starts
      p.t -= dt;
      if (p.t <= 0 || p.host.owner === "player") { this._despawnPatrol(p, s, i); continue; }   // shift over, nothing happened
      p.angle += PATROLS.orbitOmega * dt;
      for (let j = 0; j < p.ships.length; j++) {
        const a = p.angle + j * 0.22;
        p.ships[j].x = p.cx + Math.cos(a) * p.r;
        p.ships[j].y = p.cy + Math.sin(a) * p.r;
      }
      // engagement: a bloodied player inside the picket (1500u once the faction
      // is hot, 500u after any recent kill), or an active firefight drifting in
      const heat = s.factionKills ? s.factionKills[p.faction] || 0 : 0;
      const er = this.isFactionAggro(p.faction) ? PATROLS.aggroEngageR : PATROLS.engageR;
      let engage = heat > 0 && p.ships.some(sh => this.dist(s.x, s.y, sh.x, sh.y) < er);
      if (!engage) for (const al of s.aliens) {
        if (al.faction === p.faction || al.state === "DEAD" || !al.aggro) continue;
        if (p.ships.some(sh => this.dist(al.x, al.y, sh.x, sh.y) < PATROLS.engageR)) { engage = true; break; }
      }
      if (engage) { p.engaged = true; ForgeFaction.activateGroup(p.ships[0], s.aliens); }
    }
    // spawn roll — needs a free wing, open space, and a faction outpost nearby
    const space = this._encSpaceKind(s.x, s.y);
    const maxP = space === "void" ? (PATROLS.maxActiveVoid || 0) : (PATROLS.maxActiveFaction || 3);
    if (s.dead || s.atStation || s.patrols.length >= maxP) return;
    if (space === "void") return;
    const every = PATROLS.spawnEveryFaction || 36;
    if (rnd() >= dt / every) return;
    for (const st of ForgeWorld.getStations())
      if (this.dist(s.x, s.y, st.pos.x, st.pos.y) < PATROLS.stationClearR) return;
    const cands = (s.outposts || []).filter(o => {
      if (!CONFIG.factions.includes(o.owner) || this.clock() - o.patrolLost < CONFIG.home.patrol.dead) return false;
      const d = this.dist(s.x, s.y, o.x, o.y);
      return d > PATROLS.spawnMin && d < PATROLS.spawnMax;
    });
    if (cands.length) this.spawnFactionPatrol(cands[(rnd() * cands.length) | 0], s);
  },
  spawnFactionPatrol(o, s) {
    s = s || this.state;
    const r = PATROLS.orbitMin + rnd() * (PATROLS.orbitMax - PATROLS.orbitMin);
    const angle = rnd() * TAU;
    const dl = o.dangerLevel || getDangerLevel(o.x, o.y);   // stats scale with local SEC
    const grp = ForgeFaction.generateGroup(o.owner, { x: o.x + Math.cos(angle) * r, y: o.y + Math.sin(angle) * r },
      { rng: rnd, followerCount: 1 + (rnd() * 2 | 0), danger: dl });   // 2–3 ships
    const ships = [grp.leader, ...grp.followers];
    for (const sh of ships) { applyDangerToShip(sh, dl); sh._patrol = true; sh.home = { kind: "patrol", x: o.x, y: o.y }; s.aliens.push(sh); }
    const p = { host: o, faction: o.owner, cx: o.x, cy: o.y,
      r, angle, t: PATROLS.life, engaged: false, ships };
    s.patrols.push(p);
    return p;
  },
  _despawnPatrol(p, s, idx) {
    for (const sh of p.ships) { const k = s.aliens.indexOf(sh); if (k >= 0) s.aliens.splice(k, 1); }
    s.patrols.splice(idx, 1);
  },

  encounterColor(type) { const t = ENCOUNTERS.types.find(k => k.type === type); return t ? t.col : "#e8edf4"; },

  // faint pulsing world-space ring while unresolved and the player is close
  // enough to notice. Flat projection (SF) so the marker sits exactly where
  // the triggered squad / loot will spawn.
  encounterLabel(type) {
    return { pirate_ambush: "⚠ PIRATES", faction_battle: "⚔ BATTLE",
             derelict: "◈ DERELICT", distress_signal: "◉ DISTRESS" }[type] || "◈ EVENT";
  },
  // World-space event beacon — the "something is HERE" cue. Bright double ring
  // with a glow core and a labeled callout; clamps to a minimum screen size so
  // it stays a real target at any zoom instead of a faint bobbing circle.
  drawEncounterMarkers(g) {
    if (HEADLESS) return;
    const s = this.state, z = s.cam.zoom;
    for (const e of s.encounters) {
      if (e.resolved || this.dist(s.x, s.y, e.x, e.y) > ENCOUNTERS.markerR) continue;
      const pt = this.SF(e.x, e.y), col = this.encounterColor(e.type);
      const pulse = 0.5 + 0.5 * Math.sin(s.t * 2.6 + e.id * 1.7);
      const r = Math.max(16, (46 + pulse * 30) * z);
      const glow = g.createRadialGradient(pt.x, pt.y, 0, pt.x, pt.y, r);
      glow.addColorStop(0, hexA(col, 0.35 + pulse * 0.2));
      glow.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = glow; g.beginPath(); g.arc(pt.x, pt.y, r, 0, TAU); g.fill();
      g.strokeStyle = col; g.globalAlpha = 0.55 + pulse * 0.4;
      g.lineWidth = Math.max(1.6, 2.5 * z);
      g.beginPath(); g.arc(pt.x, pt.y, r, 0, TAU); g.stroke();
      g.globalAlpha = 0.35 + pulse * 0.25; g.lineWidth = Math.max(1, 1.4 * z);
      g.beginPath(); g.arc(pt.x, pt.y, r * 0.55, 0, TAU); g.stroke();
      g.globalAlpha = 1;
      g.font = "bold 10px monospace"; g.textAlign = "center";
      g.fillStyle = col;
      g.fillText(this.encounterLabel(e.type), pt.x, pt.y - r - 6);
      g.textAlign = "left";
    }
  },

  // minimap overlay: one icon per unresolved in-range encounter, drawn over
  // ForgeHUD's minimap (same geometry: R=44k disc at (W−58k, 118k), k=min-scale,
  // kMap=R/scanRange — mirrors hud.js drawMinimap + rendering.js buildMinimap)
  drawEncounterIcons(g) {
    if (HEADLESS) return;
    const s = this.state, k = Math.min(CONFIG.W / 390, CONFIG.H / 700);
    const R = 44 * k, cx = CONFIG.W - 58 * k, cy = 118 * k;
    const kMap = R / (s.derived.scanRange || 1000);
    for (const e of s.encounters) {
      if (e.resolved) continue;
      const dx = (e.x - s.x) * kMap, dy = (e.y - s.y) * kMap;
      if (Math.hypot(dx, dy) > R - 5 * k) continue;        // outside minimap range
      const x = cx + dx, y = cy + dy, r = 4 * k;
      g.lineWidth = 1.5 * k;
      if (e.type === "pirate_ambush") {                    // red filled circle
        g.fillStyle = "#ff5060";
        g.beginPath(); g.arc(x, y, 3 * k, 0, TAU); g.fill();
      } else if (e.type === "faction_battle") {            // purple ring
        g.strokeStyle = "#b06cff";
        g.beginPath(); g.arc(x, y, r, 0, TAU); g.stroke();
      } else if (e.type === "derelict") {                  // yellow diamond ◇
        g.strokeStyle = "#ffd24a";
        g.beginPath(); g.moveTo(x, y - r); g.lineTo(x + r, y); g.lineTo(x, y + r); g.lineTo(x - r, y);
        g.closePath(); g.stroke();
      } else if (e.type === "distress_signal") {           // orange triangle △
        g.strokeStyle = "#ff9a3c";
        g.beginPath(); g.moveTo(x, y - r); g.lineTo(x + r * 0.87, y + r * 0.5); g.lineTo(x - r * 0.87, y + r * 0.5);
        g.closePath(); g.stroke();
      }
    }
  },
});
