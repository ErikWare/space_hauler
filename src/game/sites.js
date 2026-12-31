/*=== HARNESS:SITES ==========================================================*/
// Region sites (Phase 4) — landmark POIs that give empty sector-grid cells an
// ownable identity: asteroid clusters, human shipwrecks, and derelict alien
// stations. A site lives in exactly one R-#### cell (world/regions.js) and the
// cell can hold an outpost OR a site, never both — seedSites runs after
// seedOutposts and skips claimed cells, and nothing spawns outposts later.
// Density: eligible cells in the 8-neighbourhood of the outposts, ~1 per 3-4,
// plus a guarantee pass so EVERY outpost keeps at least one neighbouring site
// (quests in later phases send the player "next door"). Everything about a
// site derives from a hash of its region id (theme, layout, garrison size), so
// sites are stable across inits regardless of the global rnd() stream.
//
// What stands at a site is t.fight (game/site_battle.js), a plan from type,
// danger and id, armed or not; site_view.js draws it. Defenders reuse the outpost garrison
// pattern exactly: persistent guardRecs (dead stays dead), real ForgeFaction
// ships streamed into s.aliens inside CONFIG.outpostGuardStreamR, written back
// out on leave. Alien-derelict sentinels are the heaviest hull (nox elite →
// carrier) renamed + retinted — there is no fourth species in the engine.
const SITE_TYPE_ORDER = ["asteroid_cluster", "shipwreck", "alien_derelict"];
const SITE_RESPAWN = {
  delayS: 150,          // seconds after a clear (or claimed cache) before the body re-arms
  delayStepS: 35,       // extra wait per wave
  maxWaves: 6,          // after this, the site stays dead — no infinite farm
  extraGuards: 1,       // +N hulls per wave
  guardCap: 12,
  hpStep: 0.45,         // × (1 + wave * hpStep) on guard pools
  dmgStep: 0.28,
};

// span: widths of the parts its size is rolled from; loose: they may lie at any angle, see _rollSite.
const SITE_DEFS = {
  asteroid_cluster: {
    label: "asteroid cluster", glyph: "⬡", col: "#8f8778", mapCol: "#b9ae95",
    span: [300, 240, 170, 260, 250, 140], loose: true,
    // Heavy body packs — no more lone pickets. Clear the garrison, confirm the
    // sector is empty, then SCAN to pop a towable cache chest.
    guards: [4, 6], guardFaction: "nox", guardTier: "rare",
    hpMult: 1.55, lootN: [2, 4],
  },
  shipwreck: {
    label: "shipwreck", glyph: "✕", col: "#8a5f4a", mapCol: "#d08a5e",
    span: [330, 330, 320, 290],
    guards: [5, 7], guardFaction: "nox", guardTier: "unique",
    hpMult: 1.8, lootN: [3, 5],
  },
  alien_derelict: {
    label: "alien derelict", glyph: "✦", col: "#7a6a9e", mapCol: "#c084ff",
    span: [520, 380, 170, 200],
    guards: [4, 6], guardFaction: "nox", guardTier: "elite",
    guardName: "Ancient Sentinel", guardColor: "#c084ff",
    hpMult: 2.15, lootN: [4, 6],
  },
};

const SITE_SCATTER = [110, 120, 100, 70, 90, 75, 95];   // the same, of the small parts of every type

Object.assign(GAME, {
  // ---- deterministic per-region randomness --------------------------------
  _siteHash(id) {
    let h = (id * 2654435761) >>> 0;
    h ^= h >>> 13; h = (h * 2246822519) >>> 0; h ^= h >>> 16;
    return h >>> 0;
  },
  _siteRng(seed) {   // tiny LCG over the region hash — independent of global rnd()
    let x = (seed >>> 0) || 1;
    return () => { x = (x * 1103515245 + 12345) & 0x7fffffff; return x / 0x7fffffff; };
  },

  siteById(id) { return (this.state.sites || []).find(t => t.id === id) || null; },

  // Can `region` host a site? relax 0 = strict, 1 = allow exotic-vein cells,
  // 2 = also allow star-glare cells (guarantee-pass fallbacks only).
  _siteRegionEligible(region, relax) {
    if (!region || region.site || region.outpostId) return false;
    if (region.event && region.event.type === "station") return false;
    if (relax < 1 && region.exotic) return false;
    if (relax < 2 && region.dist < 6000) return false;
    return true;
  },

  // ---- seeding (seedWorld: after seedOutposts, before seedObstacles) ------
  seedSites() {
    const s = this.state;
    s.sites = []; s.nextSiteId = 1;
    // density pass: eligible cells ringing any outpost, ~1 site per 3.5 cells
    const nearIds = new Set();
    for (const o of s.outposts) {
      const reg = this.regionGet(o.regionId);
      if (!reg) continue;
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        if (!dr && !dc) continue;
        const nb = this.regionByColRow(reg.col + dc, reg.row + dr);
        if (nb) nearIds.add(nb.id);
      }
    }
    for (const id of [...nearIds].sort((a, b) => a - b)) {   // Set order → stable order
      const region = this.regionGet(id);
      if (!this._siteRegionEligible(region, 0)) continue;
      if (this._siteHash(id) % 7 >= 2) continue;
      if (!this._stationClear(region.cx, region.cy, 2200)) continue;
      this._makeSite(region, null);
    }
    // guarantee pass: every outpost keeps ≥1 neighbouring site
    for (const o of s.outposts) {
      const reg = this.regionGet(o.regionId);
      if (!reg) continue;
      let has = false; const cands = [];
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        if (!dr && !dc) continue;
        const nb = this.regionByColRow(reg.col + dc, reg.row + dr);
        if (!nb) continue;
        if (nb.site) has = true; else cands.push(nb);
      }
      for (let relax = 0; relax <= 2 && !has; relax++)
        for (const nb of cands)
          if (this._siteRegionEligible(nb, relax)) { this._makeSite(nb, null); has = true; break; }
      if (!has) console.warn("sites: outpost " + o.id + " has no eligible neighbour cell");
    }
    // coverage pass: hash theming all but guarantees the three types over this
    // many sites — still, retheme tail sites of over-represented types if not
    for (const ty of SITE_TYPE_ORDER) {
      if (s.sites.some(t => t.type === ty)) continue;
      const counts = {};
      for (const t of s.sites) counts[t.type] = (counts[t.type] || 0) + 1;
      for (let i = s.sites.length - 1; i >= 0; i--) {
        const t = s.sites[i];
        if (counts[t.type] > 1) { this._rethemeSite(t, ty); break; }
      }
    }
    this.nameSites();   // game/site_log.js
  },

  _makeSite(region, forceType) {
    const s = this.state, h = this._siteHash(region.id);
    const type = forceType || SITE_TYPE_ORDER[h % 3];
    const rng = this._siteRng(h);
    const site = {
      id: "site" + (s.nextSiteId++), kind: "site", type, regionId: region.id,
      x: region.cx + (rng() - 0.5) * 900, y: region.cy + (rng() - 0.5) * 900,
      r: 120, dangerLevel: 1, discovered: false, streamed: false, provoked: false,
      guardRecs: [], _ships: [],
    };
    site.dangerLevel = getDangerLevel(site.x, site.y);
    this._rollSite(site, rng);
    region.site = site;           // region ownership: outpost OR site, never both
    s.sites.push(site);
    return site;
  },

  // Regenerate a site in place under a new theme (coverage pass only).
  _rethemeSite(site, type) {
    site.type = type;
    site.guardRecs = []; site.r = 120;
    this._rollSite(site, this._siteRng(this._siteHash(site.regionId) ^ 0x9e3779b9));
  },

  // How far a site reaches (t.r: garrison, quest points and the terrain around keep to it) and how many guards it has: the rolls of the
  // first sites, which laid out 3 to 5 large and 2 to 4 small parts. The world and old saves rest on them, so their order stays.
  _rollSite(site, rng) {
    const def = SITE_DEFS[site.type], span = def.span, laid = [];
    const nTheme = 3 + ((rng() * 3) | 0), nScatter = 2 + ((rng() * 3) | 0);
    const order = span.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i--) {
      const j = (rng() * (i + 1)) | 0; [order[i], order[j]] = [order[j], order[i]];
    }
    const place = (w, loose) => {
      let dx = 0, dy = 0;
      if (laid.length) for (let t = 0; t < 26; t++) {   // widen the ring until the part fits
        const a = rng() * TAU, d = 100 + rng() * 380 + t * 26;
        dx = Math.cos(a) * d; dy = Math.sin(a) * d * 0.8;
        if (laid.every(q => Math.hypot(dx - q.dx, dy - q.dy) >= (w + q.w) * 0.55)) break;
      }
      laid.push({ dx, dy, w }); rng(); if (loose) rng();
      site.r = Math.max(site.r, Math.hypot(dx, dy) + w / 2);
    };
    for (let i = 0; i < nTheme; i++) place(span[order[i % order.length]] * (0.85 + rng() * 0.3), def.loose);
    for (let i = 0; i < nScatter; i++) place(SITE_SCATTER[(rng() * SITE_SCATTER.length) | 0] * (0.8 + rng() * 0.5), true);
    // garrison packs — 3–6 hulls depending on theme (was 1–3)
    const n = def.guards[0] + ((rng() * (def.guards[1] - def.guards[0] + 1)) | 0);
    for (let i = 0; i < n; i++) site.guardRecs.push({ frac: 1, alive: true });
    // SCAN the cleared body to pop a towable cache chest (not free on discover)
    site.lootScanned = false;
    site.chestClaimed = false;
    site.scanArmed = false;
    site.scanT = 0;
    site.scanHold = 3.2;
    site.clearWave = 0;
    site.fight = this._makeFight(site);
    const early = this._siteEarly(site); if (early) site.guardRecs.length = Math.min(n, early.guards[site.dangerLevel - 1]);
    site.respawnIn = null;
    this._siteWave(site);
    site.baseGuardN = site.guardRecs.length;
  },

  _siteEarly(t) { const E = SITE_FIGHT.early[t.fight.armed ? "arms" : "calm"]; return t.dangerLevel <= E.guards.length ? E : null; },
  // How strong the guards of this wave are.
  _siteWave(t) { const w = t.clearWave | 0, e = this._siteEarly(t); t.guardHpMult = (e ? e.hp : SITE_DEFS[t.type].hpMult) * (1 + w * SITE_RESPAWN.hpStep); t.guardDmgMult = 1 + w * SITE_RESPAWN.dmgStep; },

  // ---- defenders: the outpost garrison pattern (persistent recs + streaming)
  _siteGuardShip(t, i, chase = null) {   // chase: one of those that come after a stolen core (SITE_QUESTS.core.chase): small and fast
    const def = SITE_DEFS[t.type], dl = t.dangerLevel || getDangerLevel(t.x, t.y), rec = t.guardRecs[i];
    // Pack mix: leader is top tier; wingmen step down one tier for variety
    let tier = def.guardTier || "normal";
    if (i > 0 && tier === "elite") tier = "unique";
    else if (i > 2 && tier === "unique") tier = "rare";
    else if (i > 0 && tier === "rare" && i % 2 === 1) tier = "normal";
    const duty = !chase && Object.values(SITE_FIGHT.roles).find(q => q.at === i && dl >= q.from), pack = duty && duty.pack;
    const ship = ForgeFaction.generateAlienShip(def.guardFaction, tier,
      { rng: rnd, x: t.x, y: t.y, groupId: t.id, isLeader: i === 0, packRole: pack, danger: dl, maxClass: chase ? 'fighter' : null });
    if (chase) { ship.speed = chase.speed; ship.hunts = true; }
    if (duty) { ship.look = duty.look; ship.mends = duty.rate || 0; }
    if (def.guardName) {
      ship.name = def.guardName + (t.guardRecs.length > 1 ? " " + (i + 1) : "");
      ship.color = def.guardColor;
    }
    applyDangerToShip(ship, dl);   // scale full pools first, then the saved frac
    // Theme HP bump — heavy bodies hit harder to clear (and harder still on respawn waves)
    const hm = t.guardHpMult;
    if (hm !== 1) {
      ship.hp.shieldMax = Math.round(ship.hp.shieldMax * hm);
      ship.hp.armorMax = Math.round(ship.hp.armorMax * hm);
      ship.hp.hullMax = Math.round(ship.hp.hullMax * hm);
      ship.hp.shield = ship.hp.shieldMax;
      ship.hp.armor = ship.hp.armorMax;
      ship.hp.hull = ship.hp.hullMax;
    }
    const at = this._siteBerths(t)[i]; ship.x = at.x; ship.y = at.y; ship.angle = at.a;
    ship.hp.shield *= rec.frac; ship.hp.armor *= rec.frac; ship.hp.hull *= rec.frac;
    const dm = t.guardDmgMult;
    if (dm !== 1 && ship.weaponDmg) ship.weaponDmg = Math.round(ship.weaponDmg * dm * 10) / 10;
    ship._siteId = t.id; ship._guardIdx = i; ship.home = { kind: "site", x: ship.x, y: ship.y };
    ship.retreatHull = Math.max(0.08, 0.14 - 0.015 * (t.clearWave || 0));
    return ship;
  },
  _streamSiteGuardsIn(t) {
    if (t.streamed) return;
    t.streamed = true; t._ships = [];
    if (!t.guardRecs.some(r => r.alive)) return;
    const s = this.state;
    for (let i = 0; i < t.guardRecs.length; i++) {
      if (!t.guardRecs[i].alive) continue;
      const ship = this._siteGuardShip(t, i);
      s.aliens.push(ship); t._ships.push(ship);
    }
    if (t.provoked || this._siteSees(t)) {
      t.provoked = true;
      if (t._ships[0]) ForgeFaction.activateGroup(t._ships[0], s.aliens);
    }
  },
  // Its guards take off when the player can see them do it: their berths are on the screen; or when the ship is that near. In a cleared sector they and
  // the turrets (site_battle.js) keep still until the player starts it.
  _siteSees(t) {
    if (this.quiet(t)) return false;
    const s = this.state, d = this.dist(s.x, s.y, t.x, t.y), b = this._siteBerths(t)[0]; if (d > CONFIG.home.site.wake + 300) return false; if (d < 700) return true;
    const p = this.S(b.x, b.y); return p.x > 20 && p.x < CONFIG.W - 20 && p.y > 80 && p.y < CONFIG.H - 60;
  },
  // Where the guards stand and come home to: in front of the hive, or of the largest body that carries no turret. { x, y, a }: a, the way they look.
  _siteBerths(t) {
    const f = t.fight; if (f.berths) return f.berths; const list = f.berths = [], hive = f.parts.find(q => q.kind === "hive"), held = new Set(f.parts.filter(q => q.turret).map(q => q.on)), free = f.bodies.filter((b, i) => !held.has(i));
    const b = hive ? f.bodies[hive.on] : (free.length ? free : f.bodies).reduce((m, q) => q.r > m.r ? q : m), rocks = this._siteAvoidCircles(t);
    for (let r = b.r + 48; list.length < SITE_RESPAWN.guardCap; r += 58) for (let k = 0, n = (r * TAU / 62) | 0; k < n && list.length < SITE_RESPAWN.guardCap; k++) {
      const a = Math.PI / 2 + (k % 2 ? 1 : -1) * ((k + 1) >> 1) * TAU / n, x = b.x + Math.cos(a) * r, y = b.y + Math.sin(a) * r;
      if (rocks.every(q => Math.hypot(x - q.x, y - q.y) > q.r + 34) && list.every(q => Math.hypot(x - q.x, y - q.y) > 56)) list.push({ x, y, a });
    }
    return list;
  },
  // At home they settle on their berths; the one that repairs flies to the turret that is worst off.
  _siteGuardsWork(t, dt) {
    const f = t.fight, k = Math.min(1, 2 * dt);
    for (const a of t._ships) {
      if (a.state === "IDLE") { const at = f.berths[a._guardIdx]; a.x += (at.x - a.x) * k; a.y += (at.y - a.y) * k; a.angle = at.a; }
      if (!a.mends) continue;
      a._logiBeam = null; const q = f.phase === "fight" && a.state !== "DEAD" ? f.patient() : null; a.ward = q;
      if (q && (a.state === "COMBAT" || a.state === "APPROACH") && !(a._empT > 0) && this.dist(a.x, a.y, q.x, q.y) < SITE_FIGHT.roles.repair.reach) { f.mend(q, a.mends * f.k * f.plan.tough * dt); const at = this.siteTarget(t, q).flat; a._logiBeam = { x: at.x, y: at.y, col: a.look.col }; }
    }
  },
  _streamSiteGuardsOut(t) {
    if (!t.streamed) return;
    const s = this.state;
    for (const ship of t._ships) {
      const rec = t.guardRecs[ship._guardIdx];
      if (!rec) continue;
      rec.frac = Math.max(0, ship.hp.hull / ship.hp.hullMax);
      rec.alive = ship.hp.hull > 0 && ship.state !== "DEAD";
    }
    s.aliens = s.aliens.filter(a => a._siteId !== t.id);
    t._ships = []; t.streamed = false;
  },

  updateSites(dt) {
    const s = this.state;
    if (!s.sites) return;
    const C = CONFIG, streamR = C.outpostGuardStreamR;
    for (const al of s.aliens) { if (al._avoid) al._avoid = null; al._blind = false; }   // reset per-frame flank targets
    s.liveSites = s.sites.filter(t => this.dist(s.x, s.y, t.x, t.y) < streamR);
    for (const t of s.liveSites) this._updateSiteFight(t, dt);   // shots in the air fly on when the ship is gone
    if (s.dead) return;
    for (const t of s.sites) {
      const d = this.dist(s.x, s.y, t.x, t.y);
      if (!t.discovered && d < C.fieldDiscoverR) this._findSite(t);   // by nearness only: a survey gives a contact, not a name
      // Site survey channel — hold SCAN on the heavy body to unlock the loot cache
      this._tickSiteScan(t, dt, d);
      if (d < SITE_SPAN.x + SITE_SPAN.y + C.shipR) this._collideSite(t);   // its bodies block the ship
      // enemies: after their AI has moved them this frame (updateAliens runs
      // first), push any that ended up inside a piece back out, and mark the site's
      // chunks as flank-avoidance targets so their pursuit curves around instead of
      // grinding in. Gated to sites that can hold combatants — aliens only exist
      // near the ship, so a streamed or ship-near site is the only place one can be.
      if (t.streamed || d < streamR) {
        const reach = Math.max(t.r, SITE_SPAN.y) + C.avoidPad + 80;   // wide enough that they start flanking early
        const circles = this._siteAvoidCircles(t);
        for (const al of s.aliens) {
          if (al.x == null || al.state === "DEAD") continue;
          const adx = al.x - t.x, ady = al.y - t.y;
          if (adx * adx + ady * ady < reach * reach) {
            if (al._siteId === t.id && this._flyOver(al, circles, dt)) continue;
            this._pushOutOfSite(t, al, Math.min(al.r, C.shipR));   // a wide guard gets through wherever the ship does
            if (t.fight.block(al.x, al.y, s.x, s.y) < 1) al._blind = true;   // rock stops their guns too
            al._avoid = al._avoid ? al._avoid.concat(circles) : circles;   // read-only share
            this._guardSightCheck(t, al, dt);   // cover can shake a pursuing garrison
          }
        }
      }
      if (!t.streamed && d < streamR) this._streamSiteGuardsIn(t);
      else if (t.streamed && d > streamR + 1500) this._streamSiteGuardsOut(t);
      if (t.streamed && t._ships && t._ships.length) {
        this._siteGuardsWork(t, dt);
        if (t.provoked && d > C.home.site.wake + 400 && t._ships.every(a => a.state === "IDLE" || a.state === "DEAD")) t.provoked = false;   // home again (CONFIG.home.site)
        if (!t.provoked && this._siteSees(t)) {
          t.provoked = true;
          ForgeFaction.activateGroup(t._ships[0], s.aliens);
        }
        if (!t.provoked) {
          for (const ship of t._ships)
            if (ship.state !== "DEAD" && (ship.aggro || ship.hp._sinceHit < 1)) {
              t.provoked = true;
              ForgeFaction.activateGroup(ship, s.aliens);
              break;
            }
        }
      }
      this._tickSiteRespawn(t, dt);
    }
  },

  // Heavy bodies are cover in both directions: a garrison guard that loses sight
  // of the player for guardLoseSightT seconds AND is beyond guardLoseSightDist
  // gives up and drops back to dormant watch — duck behind a chunk and burn
  // distance and you genuinely shake pursuit. Hugging a chunk at knife range
  // never works (the distance gate), and a lock or a hit re-provokes instantly
  // through the existing paths. t.provoked is deliberately left set so a merely
  // wounded guard doesn't re-aggro itself on the very next frame.
  _guardSightCheck(t, al, dt) {
    if (al._siteId !== t.id || al.state === "IDLE" || al.state === "DEAD" || al.hunts || this.siteStands(t)) return;   // while its turrets stand they do not lose it
    const s = this.state, C = CONFIG;
    const far = this.dist(al.x, al.y, s.x, s.y) > C.guardLoseSightDist;
    if (far && this._losBlocked(al.x, al.y, s.x, s.y, t)) {
      al._losLostT = (al._losLostT || 0) + dt;
      if (al._losLostT > C.guardLoseSightT) {
        al.state = "IDLE"; al.aggro = false; al._losLostT = 0;
      }
    } else al._losLostT = 0;
  },

  // A guard on its way that a pocket between two rocks has held for a second flies over them, until it is clear of all of them.
  _flyOver(al, rocks, dt) {
    if (al.over) { if (rocks.every(q => this.dist(al.x, al.y, q.x, q.y) > q.r + al.r)) al.over = false; return al.over; }
    const s = this.state, goes = al.state === "HOME" || (al.state === "APPROACH" || al.state === "COMBAT") && this.dist(al.x, al.y, s.x, s.y) > 700, m = al.held;
    if (!goes || !m || this.dist(al.x, al.y, m.x, m.y) > 60) { al.held = { x: al.x, y: al.y, t: 0 }; return false; }
    m.t += dt; if (m.t > 1) { al.over = true; al.held = null; } return !!al.over;
  },

  // What is solid at a site: its bodies. soft: a ram into it does not hurt. One list for each fight, they are static.
  _siteAvoidCircles(t) { const f = t.fight; return f.solid || (f.solid = f.bodies.map(b => ({ x: b.x, y: b.y, r: b.r, soft: b.r < 60 }))); },

  // The place nearest to (x, y), a world point at the site, where the ship fits between the pieces: quest points stand here.
  siteFreePoint(t, x, y) {
    const rocks = this._siteAvoidCircles(t), gap = CONFIG.shipR + 14;
    const free = (px, py) => rocks.every(q => Math.hypot(px - q.x, py - q.y) >= q.r + gap);
    if (free(x, y)) return { x, y };
    for (let d = 12; ; d += 12) for (let i = 0; i < 32; i++) {
      const px = x + Math.cos(i * TAU / 32) * d, py = y + Math.sin(i * TAU / 32) * d;
      if (free(px, py)) return { x: px, y: py };
    }
  },

  // Solid bodies — a site is a landmark you fly AROUND, not through. Each body
  // is a static, effectively immovable circle (siteMass ≫ shipMass), so the ship
  // bounces off it via the shared elastic circleHit. We collide PER BODY, never
  // against the bounding radius t.r: a site is a cluster with gaps, and walling
  // off the whole disc would block the empty lanes between them. A fast ram
  // into a large one stings on the shared obstacleRam* budget; a small one
  // just blocks (a soft bump). Like the s.obstacles terrain
  // bodies, only the player ship is blocked — garrison ships are AI-driven
  // (position-set, not velocity) and orbit outside the pieces anyway.
  _collideSite(t) {
    const s = this.state, C = CONFIG, shipR = C.shipR;
    const impact = Math.hypot(s.vx, s.vy);   // incoming closing speed (pieces are static)
    let ramSolid = false;
    for (const q of this._siteAvoidCircles(t)) {
      const dx = q.x - s.x, dy = q.y - s.y, reach = q.r + shipR;
      if (dx * dx + dy * dy > reach * reach) continue;
      const body = { x: q.x, y: q.y, vx: 0, vy: 0 };   // discarded: the landmark never moves
      if (this.circleHit(s, shipR, this.shipMass(), body, q.r, C.siteMass) && !q.soft) ramSolid = true;
    }
    if (ramSolid && s.invuln <= 0 && !s.atStation && impact > C.obstacleRamMinSpeed) {
      this.damageShip(Math.max(1, Math.min(C.obstacleRamMax, C.obstacleRamDmg + impact * C.obstacleRamSpeedK) * this.shipRamMult(3)));
      sfx("crunch");
    }
  },

  // Push a position-driven entity (x, y; radius er) out of every piece it
  // overlaps, along the piece→entity normal. Velocity-free, so it works for
  // AI-steered ships whose vx/vy is recomputed each frame toward a target: the
  // penetrating normal component is corrected while tangential motion survives,
  // so over frames the entity slides along the hull instead of phasing through.
  _pushOutOfSite(t, ent, er) {
    for (const q of this._siteAvoidCircles(t)) {
      const rr = q.r + er, dx = ent.x - q.x, dy = ent.y - q.y, d2 = dx * dx + dy * dy;
      if (d2 >= rr * rr) continue;
      const d = Math.sqrt(d2) || 0.001, push = rr - d;
      ent.x += dx / d * push; ent.y += dy / d * push;
    }
  },

  _provokeSite(t) {
    if (!t || t.provoked) return;
    t.provoked = true;
    const s = this.state;
    const g0 = (t._ships || []).find(sh => sh.state !== "DEAD" && sh.hp.hull > 0);
    if (g0) ForgeFaction.activateGroup(g0, s.aliens);
  },

  // Segment (x1,y1)-(x2,y2) intersects circle (cx,cy,r)?
  _segCircleHit(x1, y1, x2, y2, cx, cy, r) {
    const dx = x2 - x1, dy = y2 - y1, fx = x1 - cx, fy = y1 - cy;
    const a = dx * dx + dy * dy, c = fx * fx + fy * fy - r * r;
    if (a < 1e-6) return c <= 0;
    const b = 2 * (fx * dx + fy * dy);
    let disc = b * b - 4 * a * c;
    if (disc < 0) return false;
    disc = Math.sqrt(disc);
    const t1 = (-b - disc) / (2 * a), t2 = (-b + disc) / (2 * a);
    return (t1 >= 0 && t1 <= 1) || (t2 >= 0 && t2 <= 1);
  },

  // Is the sightline from (x1,y1) to (x2,y2) blocked by a heavy body? Checks the
  // given site's own chunks (skipping any the origin sits inside — a platform
  // sees out past its own centrepiece) plus every large terrain obstacle.
  _losBlocked(x1, y1, x2, y2, site) {
    if (site) for (const q of this._siteAvoidCircles(site)) {
      if ((x1 - q.x) * (x1 - q.x) + (y1 - q.y) * (y1 - q.y) <= q.r * q.r) continue;
      if (this._segCircleHit(x1, y1, x2, y2, q.x, q.y, q.r)) return true;
    }
    const obs = this.state.obstacles;
    if (obs) for (const o of obs) if (this._segCircleHit(x1, y1, x2, y2, o.x, o.y, o.r * 0.92)) return true;
    return false;
  },

  // ---- rendering ----------------------------------------------------------
  drawSites(g, items, isWorldVisible, z) {
    const s = this.state;
    for (const t of s.liveSites)
      if (isWorldVisible(t.x, t.y, SITE_SPAN.y + 200)) items.push({ y: -1e9, f: () => this.drawSiteUnder(g, t) });   // under everything that flies
  },

  // After a clear (and after a claimed cache), the body re-arms. Each wave is
  // denser and tankier so farming the same wreck gets worse, then stops.
  _tickSiteRespawn(t, dt) {
    if (!t) return;
    const s = this.state;
    const wave = t.clearWave | 0;
    if (wave >= SITE_RESPAWN.maxWaves) { t.respawnIn = null; return; }
    if (t.scanArmed) { t.respawnIn = null; return; }
    if (!this.siteGarrisonClear(t)) { t.respawnIn = null; return; }
    if (t.lootScanned && !t.chestClaimed || this.quiet(t)) { t.respawnIn = null; return; }
    if (t.respawnIn == null)
      t.respawnIn = SITE_RESPAWN.delayS + wave * SITE_RESPAWN.delayStepS;
    t.respawnIn -= dt;
    if (t.respawnIn <= 0) this._respawnSiteDefense(t);
  },
  _respawnSiteDefense(t) {
    const s = this.state;
    if (!t) return;
    const def = SITE_DEFS[t.type] || {};
    const wave = (t.clearWave | 0) + 1;
    t.clearWave = wave;
    t.respawnIn = null;
    t.lootScanned = false;
    t.chestClaimed = false;
    t.scanArmed = false;
    t.scanT = 0;
    t.provoked = false;
    if (s && s.junk) {
      for (let i = s.junk.length - 1; i >= 0; i--) {
        const j = s.junk[i];
        if (j && j.active && j.siteChest && j.siteId === t.id) {
          if (this.consumeJunk) this.consumeJunk(i);
          else j.active = false;
        }
      }
    }
    const baseN = t.baseGuardN || (def.guards && def.guards[0]) || 4;
    const n = Math.min(SITE_RESPAWN.guardCap, baseN + wave * SITE_RESPAWN.extraGuards);
    t.guardRecs = [];
    for (let i = 0; i < n; i++) t.guardRecs.push({ frac: 1, alive: true });
    if (t.view) { t.view.rest(); t.view = null; }
    t.fight = this._makeFight(t); this._siteWave(t);
    if (t.streamed) {
      this._streamSiteGuardsOut(t);
      this._streamSiteGuardsIn(t);
    }
    const defL = (SITE_DEFS[t.type] && SITE_DEFS[t.type].label) || "heavy body";
    if (typeof toast === "function")
      toast("⚠ " + defL + " re-arming — wave " + wave, "#ff9a3c", 2.2);
    if (this.critNotify)
      this.critNotify("The " + defL + " is waking up again. Harder this time.", "#ff9a3c", "local");
  },

  // ---- SCAN a cleared heavy body → towable cache chest ----------------------
  // Loop: kill the garrison (and the turrets), SCAN until the sector returns
  // empty, then hold SCAN on the body. A crate pops that you tractor to a
  // station or outpost; deposit rolls derelict-grade salvage scaled by danger.
  _syncSiteGuardRecs(t) {
    if (!t || !t.streamed || !t._ships) return;
    for (const ship of t._ships) {
      const rec = t.guardRecs[ship._guardIdx];
      if (!rec) continue;
      rec.frac = Math.max(0, ship.hp.hull / Math.max(1, ship.hp.hullMax));
      rec.alive = ship.hp.hull > 0 && ship.state !== "DEAD";
    }
  },
  siteGarrisonClear(t) {
    if (!t) return false;
    this._syncSiteGuardRecs(t);
    if (this.siteStands(t)) return false;
    if (t.streamed && t._ships && t._ships.length)
      return t._ships.every(sh => !sh || sh.state === "DEAD" || (sh.hp && sh.hp.hull <= 0));
    return !(t.guardRecs || []).some(r => r.alive);
  },
  siteRegionEmpty(t) {
    if (!t || typeof this.regionHostiles !== "function") return true;
    const region = this.regionGet(t.regionId);
    const hostiles = this.regionHostiles(region) || [];
    for (const ent of hostiles) {
      if (!ent) continue;
      if (ent.kind === "enemyBase" && ent.destroyed) continue;
      if (ent.state === "DEAD") continue;
      if (ent.hp && ent.hp.hull <= 0) continue;
      return false;
    }
    return true;
  },
  siteChestReady(t) {
    return !!(t && t.discovered && !t.lootScanned && this.siteGarrisonClear(t) && this.siteRegionEmpty(t));
  },
  _nearUnscannedSite() {
    const s = this.state;
    if (!s || !s.sites) return null;
    let best = null, bd = 1e9;
    const reach = (this.activeScanRange && this.activeScanRange() * 0.5) || 700;
    for (const t of s.sites) {
      if (!t.discovered || t.lootScanned) continue;
      const d = this.dist(s.x, s.y, t.x, t.y);
      const maxD = (t.r || 120) + reach;
      if (d < maxD && d < bd) { bd = d; best = t; }
    }
    return best;
  },
  _siteScanHud() {
    const s = this.state;
    if (!s || s.docked || s.dead) return null;
    if (this._thingInReach("hatch")) return { mode: "ready", label: "⊕ HATCH" };
    const t = this._nearUnscannedSite();
    if (!t) return null;
    if (t.scanArmed) {
      const hold = t.scanHold || 3.2;
      return { mode: "scanning", frac: Math.min(1, (t.scanT || 0) / hold) };
    }
    if (this.siteChestReady(t)) return { mode: "ready", label: "⊕ CACHE" };
    return null;
  },

  trySiteScan() {
    const s = this.state;
    if (!s || s.docked || s.dead) return false;
    const lid = this._thingInReach("hatch"); if (lid) { this.beginActiveScanPulse(true); this._doSiteThing(lid); return true; }   // game/site_log.js
    const best = this._nearUnscannedSite();
    if (!best) return false;
    if (best.scanArmed) {
      if (this.critNotify)
        this.critNotify("Already sweeping the body — hold position.", "#ffb45e", "local");
      return true;
    }
    // Live garrison / leftover hostiles: do NOT consume the SCAN button.
    // Combat scan (scanNearestEnemy) needs to list those ships so drones can hunt.
    if (!this.siteGarrisonClear(best) || !this.siteRegionEmpty(best)) return false;
    best.scanArmed = true;
    best.scanT = 0;
    if (this.beginActiveScanPulse) this.beginActiveScanPulse(true);
    const def = SITE_DEFS[best.type] || {};
    if (typeof toast === "function")
      toast("⊕ SCAN — surveying " + (def.label || "site") + "…", "#ff8a3c", 1.8);
    if (this.radioSay)
      this.radioSay("local", "Local net — deep scan on " + (def.label || "heavy body") + ". Hold the window.", "#c8a96e");
    return true;
  },
  _tickSiteScan(t, dt, d) {
    if (!t || t.lootScanned) return;
    const hold = t.scanHold || 3.2;
    const reach = (t.r || 120) + ((this.activeScanRange && this.activeScanRange() * 0.55) || 750);
    if (t.scanArmed) {
      if (!this.siteGarrisonClear(t) || !this.siteRegionEmpty(t)) {
        t.scanArmed = false;
        t.scanT = 0;
        if (this.critNotify)
          this.critNotify("Scan aborted — hostiles in the sector.", "#ff8a8a", "local");
        return;
      }
      if (d <= reach * 1.15) {
        t.scanT = Math.min(hold, (t.scanT || 0) + dt);
        if (t.scanT >= hold) this._finishSiteScan(t);
      } else {
        t.scanArmed = false;
        t.scanT = 0;
        if (this.critNotify)
          this.critNotify("Scan lock broken — get back on the body and SCAN.", "#ff8a8a", "local");
      }
    }
  },
  // Derelict encounter is 4–7 Rare/Unique at ilvl 6. Site chests match that
  // in mid-sec and scale: high-sec a bit below, null-sec a bit above.
  _siteChestRollSpec(dangerLevel) {
    const dl = clamp(Math.round(dangerLevel || 1), 1, 9);
    return {
      nMin: dl <= 3 ? 4 : dl <= 6 ? 4 : 6,
      nMax: dl <= 3 ? 5 : dl <= 6 ? 7 : 8,
      uniqueP: dl <= 3 ? 0.22 : dl <= 6 ? 0.35 : 0.55,
      eliteP: dl >= 7 ? 0.18 : 0,
      ilvl: dl <= 3 ? 5 : dl <= 6 ? 6 : Math.min(9, 7 + (dl - 7)),
      dl,
    };
  },
  _spawnSiteChest(t, pos) {
    const s = this.state;
    if (!t || !s) return null;
    const existing = (s.junk || []).find(j => j && j.active && j.siteChest && j.siteId === t.id);
    if (existing) return existing;
    const at = this.siteFreePoint(t, pos ? pos.x : t.x + Math.cos(0.9) * t.r * 0.55, pos ? pos.y : t.y + Math.sin(0.9) * t.r * 0.55);   // also a saved one: a rock may stand there now
    const j = {
      key: "junk_crate", r: 18, x: at.x, y: at.y,
      vx: 0, vy: 0, rot: 0.2, spinV: 0.18,
      zone: null, fieldId: null, active: true,
      siteChest: true, siteId: t.id,
      dangerLevel: t.dangerLevel || getDangerLevel(t.x, t.y),
    };
    this._spawnJunk(j);
    t.chestClaimed = false;
    return j;
  },
  _finishSiteScan(t) {
    const s = this.state;
    if (!t || t.lootScanned) return;
    t.lootScanned = true;
    t.scanArmed = false;
    t.scanT = 0;
    t.chestClaimed = false;
    const def = SITE_DEFS[t.type] || {};
    this._spawnSiteChest(t);
    if (typeof sfx === "function") sfx("sell");
    if (typeof burst === "function") burst(t.x, t.y, "#ffd24a", 18);
    const msg = "Cache ejected — tractor the chest to a station or outpost.";
    if (this.critNotify) this.critNotify(msg, "#ffd24a", "local");
    else if (typeof toast === "function") toast("★ " + msg, "#ffd24a", 2.8);
    if (this.radioSay)
      this.radioSay("local", "Local net — cache crate off the " + (def.label || "body") + ". Tow it home.", "#ffd24a");
  },
  // Banked at a station/outpost: derelict-grade salvage into inventory.
  openSiteChest(j) {
    const s = this.state;
    if (!s || !j) return 0;
    const spec = this._siteChestRollSpec(j.dangerLevel);
    const n = spec.nMin + ((rnd() * (spec.nMax - spec.nMin + 1)) | 0);
    let pushed = 0;
    for (let i = 0; i < n; i++) {
      const r = ForgeItemSystem.rollTier("junk_crate", { rng: rnd });
      if (!r.baseType) continue;
      const tier = rnd() < spec.eliteP ? "elite" : rnd() < spec.uniqueP ? "unique" : "rare";
      const item = ForgeItemSystem.generateItem(r.baseType, tier, { ilvl: spec.ilvl, rng: rnd });
      s.inventory.push(item);
      if (this.onContractItem) this.onContractItem(item);
      pushed++;
    }
    const site = this.siteById(j.siteId);
    if (site) site.chestClaimed = true;
    if (typeof toast === "function")
      toast("★ CACHE OPENED — " + pushed + " salvage pieces", "#ffd24a", 2.8);
    return pushed;
  },
  // World draw: glowing crate until the player tows it off
  drawSiteLoot(g) {
    if (HEADLESS) return;
    const s = this.state;
    if (!s.junk) return;
    const z = s.cam.zoom;
    for (const j of s.junk) {
      if (!j || !j.active || !j.siteChest) continue;
      const p = this.SF(j.x, j.y);
      const pulse = 0.5 + 0.5 * Math.sin((s.t || 0) * 3.2);
      g.strokeStyle = `rgba(255,210,74,${0.4 + 0.45 * pulse})`;
      g.lineWidth = 2;
      g.beginPath(); g.arc(p.x, p.y, Math.max(14, (j.r || 18) * 2.2 * z) + 4 * pulse, 0, TAU); g.stroke();
      g.font = `bold ${Math.max(8, 9 * z) | 0}px monospace`;
      g.textAlign = "center"; g.fillStyle = "#ffd27a";
      g.fillText("★ TOW CACHE", p.x, p.y - Math.max(18, 22 * z));
      g.textAlign = "left";
    }
  },

  // ---- selfTest (build.py --check wires this in) --------------------------
  sitesSelfTest() {
    const fails = [];
    const check = (c, m) => { if (!c) fails.push("FAIL: " + m); };
    try {
      this.init();
      const s = this.state;
      check(Array.isArray(s.sites) && s.sites.length > 0, "no sites seeded");

      // 1. every outpost has ≥1 neighbouring region with a site
      for (const o of s.outposts) {
        const reg = this.regionGet(o.regionId);
        let ok = false;
        for (let dr = -1; dr <= 1 && !ok; dr++) for (let dc = -1; dc <= 1 && !ok; dc++) {
          if (!dr && !dc) continue;
          const nb = this.regionByColRow(reg.col + dc, reg.row + dr);
          if (nb && nb.site) ok = true;
        }
        check(ok, "outpost " + o.id + " has no neighbouring site");
      }

      // 2. region ownership is mutually exclusive, and back-links are sound
      for (const r of s.regions)
        check(!(r.outpostId && r.site), "region R-" + r.id + " holds both an outpost and a site");
      const seenRegion = new Set();
      for (const t of s.sites) {
        const r = this.regionGet(t.regionId);
        check(!!r && r.site === t, t.id + " region back-link broken (R-" + t.regionId + ")");
        check(!seenRegion.has(t.regionId), "two sites share region R-" + t.regionId);
        seenRegion.add(t.regionId);
      }

      // 3. all three themes exist somewhere on the map
      for (const ty of SITE_TYPE_ORDER)
        check(s.sites.some(t => t.type === ty), "no '" + ty + "' site spawned");

      // 4. every site has bodies and a garrison; one without guns has a thing to do; neighbours do not look alike
      const look = t => { const p = t.fight.plan; return JSON.stringify([p.bodies.map(b => [b[0], Math.round(b[1] / 40), Math.round(b[2] / 40)]), p.parts.map(q => [q.kind, q.fallen])]); };
      const looks = new Map();
      for (const t of s.sites) {
        check(t.fight.bodies.length >= 3, t.id + " has " + t.fight.bodies.length + " bodies");
        const early = this._siteEarly(t); check(early ? t.guardRecs.length === early.guards[t.dangerLevel - 1] : t.guardRecs.length >= 3 && t.guardRecs.length <= 8, t.id + " has " + t.guardRecs.length + " defenders");
        check(t.fight.armed === !t.fight.thing && t.fight.armed === this.siteStands(t), t.id + " needs guns or a thing to do");
        for (const q of looks.get(look(t)) || []) check(this.dist(t.x, t.y, q.x, q.y) > 3 * CONFIG.sectorSize, t.id + " looks like its neighbour " + q.id);
        looks.set(look(t), [...looks.get(look(t)) || [], t]);
      }
      check(looks.size > 0.95 * s.sites.length, "sites must look different: " + looks.size + " looks for " + s.sites.length);

      // 5. garrison streaming: approach → real ships in s.aliens; leave → recs
      const t0 = s.sites[0];
      s.x = t0.x + t0.r + 200; s.y = t0.y; s.vx = s.vy = 0;
      this.update(1 / 60);
      check(t0.streamed === true, "guards must stream in on approach");
      const alive = t0.guardRecs.filter(r => r.alive).length;
      check(t0._ships.length === alive, "streamed " + t0._ships.length + " ships for " + alive + " live recs");
      check(t0._ships.every(sh => s.aliens.includes(sh)), "streamed guards must live in s.aliens");
      s.x = t0.x + CONFIG.outpostGuardStreamR + 4000; this.update(1 / 60);
      check(t0.streamed === false, "guards must stream out after leaving");
      check(!s.aliens.some(a => a._siteId === t0.id), "streamed-out guards must leave s.aliens");

      // 6. solid pieces: a ship overlapping a chunk is pushed clear (rigid body),
      //    and a fast ram into a substantial theme piece deals damage
      this.init();
      const sc = this.state, site = sc.sites[0], { x: pcx, y: pcy, r: pr } = this._siteAvoidCircles(site).find(q => !q.soft);
      sc.aliens = []; sc.atStation = false;
      sc.x = pcx - 2; sc.y = pcy; sc.vx = 220; sc.vy = 0; sc.invuln = 0;   // overlapping, closing fast
      const preSh = sc.hp.shield;
      this._collideSite(site);
      check(this.dist(sc.x, sc.y, pcx, pcy) >= pr + CONFIG.shipR - 1, "ship must be pushed clear of a solid site piece");
      check(sc.hp.shield < preSh, "a fast ram into a site piece should deal damage");

      // 7. enemies: an alien whose AI drove it into a piece is pushed back out to
      //    the hull surface (position-only depenetration — no velocity needed)
      const foe = { x: pcx + 1, y: pcy, r: 16, state: "IDLE" };   // buried in the centrepiece
      this._pushOutOfSite(site, foe, foe.r);
      check(this.dist(foe.x, foe.y, pcx, pcy) >= pr + foe.r - 0.5, "enemy must be pushed clear of a site piece");

      // 8. armed sites: a third of all, of every type, few and weak where a run begins, fortresses from danger 7
      this.init();
      const se = this.state, armed = se.sites.filter(t => t.fight.armed);
      for (const ty of SITE_TYPE_ORDER) check(armed.filter(t => t.type === ty).length > 20, "some " + ty + " must be armed");
      const first = se.sites.filter(t => CONFIG.empThemeWeapon[t.type] && ((this._siteHash(t.regionId) >>> 11) & 1023) / 1023 < CONFIG.empChanceByDanger[t.dangerLevel]);
      check(first.length === 50 && first.every(t => t.fight.armed), "the 50 sites that were armed first must be so still, got " + first.length);
      check(Math.abs(armed.length / se.sites.length - 1 / 3) < 0.04, "a third of the sites must be armed, got " + armed.length);
const strong = armed.filter(t => t.dangerLevel >= 7); check(strong.length > 15 && armed.every(t => this.siteIsFortress(t) === t.dangerLevel >= 7), "danger 7 and up: fortresses, all of them, and none below, got " + strong.length);
      { const t = strong.find(t => !first.includes(t)), load = rec => { const q = { ...t, clearWave: 0, guns: null, guardRecs: [{ frac: 1, alive: true }] }; q.fight = this._makeFight(q); this._loadSiteFight(q, rec); return q; }, whole = { destroyed: false, broken: [], hurt: {} };
        const small = this._makeFight({ ...t, guns: 6 }), gun = small.parts.find(q => q.turret), torn = load({ emp: { ...whole, broken: [gun.id] } }), again = load(JSON.parse(JSON.stringify(this._keptSiteFight(torn))));
        check(this.siteIsFortress(load({ emp: whole })), "a site that nobody has touched becomes a fortress in an old save"); check([torn, again].every(q => !this.siteIsFortress(q) && q.fight.parts.find(p => p.id === gun.id).dead && this.siteStands(q)), "one that was hurt keeps its two turrets, for good");
        check(load({ emp: { ...whole, destroyed: true } }).fight.phase === "cleared", "a won one stays won"); const kept = this._keptSiteFight(load({ emp: whole })); kept.emp.broken = ["mast5"]; const f = load(kept); check(this.siteIsFortress(f) && f.fight.parts[5].dead, "a fortress is saved as one"); }
      check(armed.filter(t => t.dangerLevel <= 2).length <= 4 && armed.every(t => t.dangerLevel > 2 || t.fight.parts.filter(q => !q.dead).length === 1), "where a run begins: few, and one turret each");
      const mean = list => list.reduce((a, t) => a + (t.dangerLevel || 1), 0) / Math.max(1, list.length);
      check(mean(armed) > mean(se.sites.filter(t => !t.fight.armed)) + 0.5 && !armed.some(t => (t.dangerLevel || 1) <= 1), "arms must skew to dangerous wedges, danger 1 has none");
      const plans = () => JSON.stringify(this.state.sites.map(t => [t.id, t.fight.plan]));
      const before = plans(); this.init();
      check(plans() === before, "a site must be the same after every start");
      check(new Set(armed.map(t => JSON.stringify([t.fight.plan.bodies, t.fight.plan.parts]))).size > 40, "armed sites must differ from each other");

      // line of sight: a chunk on the line blocks; a clear lane doesn't
      const stub = { x: 0, y: 0, fight: { solid: [{ x: 300, y: 0, r: 80 }] } };
      this.state.obstacles = [];
      check(this._losBlocked(-100, 0, 500, 0, stub) === true, "a chunk on the sightline blocks LoS");
      check(this._losBlocked(-100, 0, -100, 900, stub) === false, "a clear lane is not blocked");

      // A site with its garrison gone, and a way to put the ship in front of one of its parts with no rock between.
      const step = n => { for (let i = 0; i < n; i++) this.updateSites(1 / 60); };
      const meet = (want = () => true) => {
        this.init(); const s = this.state, t = s.sites.find(t => t.fight.armed && want(t.fight)); t.discovered = true; t.guardRecs.forEach(r => { r.alive = false; });
        s.aliens = []; s.obstacles = []; s.loot = []; s.playerFleet = []; s.dead = s.atStation = s.docked = false; s.invuln = 0; s.fuel = s.fuelMax; s.cam.zoom = 0.6; ForgeCombat.clearLock();   // zoom: a turret out of the picture holds its fire
        const front = q => { for (const r of [240, 300, 200, 180, 350]) for (let i = 0; i < 48; i++) { const a = i * TAU / 48, x = q.x + Math.cos(a) * r, y = q.y + Math.sin(a) * r; if (t.fight.block(x, y, q.x, q.y, [q.on]) === 1) { s.x = s.cam.x = x; s.y = s.cam.y = y; s.vx = s.vy = 0; return; } } throw new Error("no place in front of " + q.id); };
        return { s, t, f: t.fight, front, aim: q => this.siteTarget(t, q) };
      };
      const gun = { base: "test", weapon: { type: "laser", dmgShield: 5, dmgArmor: 5, dmgHull: 5, range: 950, fuelPerShot: 10, fireRate_ms: 1 } }, slots = this.activeWeaponSlots;
      const shoot = (m, w) => {   // one shot at m; answers the fuel it took
        this.activeWeaponSlots = () => [{ slot: 0, item: w || gun }]; ForgeCombat.initCombat({ rng: () => 0.5 });
        this.selectScanTarget(m.id, { quiet: true }); ForgeCombat.updateProjectiles(1);
        const s = this.state, fuel = s.fuel; s.weaponCds = []; this.tryFireWeapon(1 / 60); this.activeWeaponSlots = slots; return fuel - s.fuel;
      };

      // the turrets hurt the ship that they see, and not the one that is out of range
      { const big = q => q.turret && q.kind !== "flak", { s, t, f, front } = meet(f => f.parts.some(big)), q = f.parts.find(big), full = s.hp.shield + s.hp.armor + s.hp.hull; front(q); const x = s.x, y = s.y;
        for (let i = 0; i < 60 * 12; i++) { s.x = x; s.y = y; step(1); }
        check(s.hp.shield + s.hp.armor + s.hp.hull < full - 150, "a turret must hurt a ship that hangs in front of it");
        s.x = t.x + 1500; f.missiles.length = 0; const left = s.hp.shield; step(300); check(s.hp.shield === left, "no turret may hit a ship 1500 off"); }
      // shield and rock hold the guns back before a shot is spent; without them the shot goes through the fight
      { const { s, f, front, aim } = meet(f => f.links.some(l => l.does === "shield")), to = f.links.find(l => l.does === "shield").to; step(1); front(to); step(1);
        check(to.guarded === "shield" && shoot(aim(to)) === 0 && to.armour === to.armourMax, "a shielded part must hold: no shot, no fuel, no damage");
        for (const m of f.links) if (m.to === to && m.does === "shield") f.hurt(m.from.id, 1e6); step(1);
        check(!to.guarded && shoot(aim(to)) > 0 && to.armour < to.armourMax, "with its generators down the same part must take the shot");
        const b = f.bodies.find(b => b !== f.bodies[to.on]), a = Math.atan2(b.y - to.y, b.x - to.x), r = Math.hypot(b.y - to.y, b.x - to.x) + b.r + 40; s.x = to.x + Math.cos(a) * r; s.y = to.y + Math.sin(a) * r;
        check(aim(to).stop(s.x, s.y) === "ROCK IN THE WAY" && !this.siteShotClear(aim(to)), "rock between must stop the guns"); }
      // a missile of the site is a target like any other
      { const { s, t, f, aim } = meet(), q = f.parts.find(q => q.turret); s.x = t.x; s.y = t.y + 900; step(1); f.missiles.push({ id: "missileT", kind: "missile", by: q, x: t.x, y: t.y + 700, a: 0, v: 1, t: 0, r: 13, hp: SITE_FIGHT.missile.hp, off: true, dmg: 1 });
        const m = aim(f.missiles[0]); check(this.findCombatTarget(m.id) === m, "a missile must be lockable"); ForgeCombat.applyDamage(m, 99, 99, 99); check(!f.missiles.length && !this.findCombatTarget(m.id), "a missile must be shot down");
        f.missiles.push({ id: "missileU", kind: "missile", by: q, x: s.x, y: s.y - 60, a: 0, v: 1, t: 0, r: 13, hp: SITE_FIGHT.missile.hp, off: true, dmg: 1 }); s.skillShots = []; this.inboundWarhead(300).drop(); check(!f.missiles.length, "point defence must take a missile of the site");
        const e = aim(q), was = q.armour; if (!q.guarded) { e.hp.armor -= 50; check(q.armour === was - 50, "an armour vampire must drink from the part"); } }

      // the last hit may come from anything: the part dies the same way, and the site falls once, with its reward
      const warhead = kind => (s, e) => { s.skillShots = [{ kind, x: e.flat.x, y: e.flat.y, target: e.flat, targetId: e.id, dmgShield: 1e6, dmgArmor: 1e6, dmgHull: 1e6, aoe: 280 }]; };
      const last = {
        gun: (s, e) => { shoot(e, { base: "test", weapon: { ...gun.weapon, dmgArmor: 1e6, dmgHull: 1e6 } }); },
        "late missile": (s, e) => { ForgeCombat.applyDamage(e.flat, 1e6, 1e6, 1e6); },
        torpedo: warhead("heavy_torpedo"), "cluster bomb": warhead("cluster_bomb"),
        drone: (s, e) => {
          const q = DRONES.tiers[0];
          s.playerFleet.push({ id: 1, tier: 0, role: "escort", state: "follow", x: s.x, y: s.y, vx: 0, vy: 0, wcd: 0, hp: q.maxHp, maxHp: q.maxHp, shield: q.maxShield, maxShield: q.maxShield,
            fuel: q.maxFuel, maxFuel: q.maxFuel, loadout: [{ type: "weapon", dmg: 1e7, fireRate: 1 }] });
          s.scanActiveId = e.id;
        },
      };
      for (const by in last) {
        const { s, t, f, front, aim } = meet(); step(1);
        for (const q of f.parts) if (!q.turret) f.hurt(q.id, 1e6); const turrets = f.parts.filter(q => q.turret), end = turrets.pop(); for (const q of turrets) f.hurt(q.id, 1e6); front(end); step(1);
        last[by](s, aim(end)); this.updateFleet(1 / 60); this.updateSkillShots(1 / 60);
        check(end.dead, by + ": the last turret must fall"); check(!this.siteGarrisonClear(t), by + ": not cleared while it still blows up");
        s.x = t.x + 3000; step(60 * 12);
        check(f.phase === "cleared" && this.siteGarrisonClear(t), by + ": the cache must open");
        check(s.loot.filter(L => L.credits === Math.round(600 * dangerLootMult(t.dangerLevel).credits)).length === 1 && s.loot.filter(L => L.item).length >= 2, by + ": its reward, once");
      }
      ForgeCombat.initCombat();

      // out of the ring and back: broken parts, damage and dead guards stay; the guards follow for a while, fly home and fight on
      { this.init(); const s = this.state, t = s.sites.find(t => t.fight.parts.filter(q => q.turret).length > 1), f = t.fight; s.obstacles = []; s.atStation = s.docked = false; s.invuln = 1e9; s.x = s.cam.x = t.x; s.y = s.cam.y = t.y + 690; step(2);
        const [p, q] = f.parts.filter(q => !q.guarded); f.hurt(p.id, 1e6); if (q) f.hurt(q.id, 100);
        check(t.provoked && t._ships.length > 0 && t._ships.every(a => a.state !== "IDLE"), "the garrison must wake up");
        const lost = t._ships[1]; lost.hp.hull = 0; s.aliens.splice(s.aliens.indexOf(lost), 1); lost.state = "DEAD"; const live = t._ships.filter(a => a !== lost);
        s.x = t.x + CONFIG.home.site.limit - 100; s.y = t.y; step(2); const worn = JSON.stringify(f.saved().hurt); check(t.provoked && live.every(a => a.state !== "IDLE"), "guards must follow well past the ring");
        live.forEach(a => { a.x = t.x + 2000; a.hp.hull *= 0.6; }); s.x = t.x + CONFIG.home.site.limit + 1500; s.buffs = {}; for (let i = 0; i < 60 * 60; i++) { this.updateAliens(1 / 60); step(1); }
        check(!t.provoked && live.every(a => a.state === "IDLE" && this.dist(a.x, a.y, a.home.x, a.home.y) < CONFIG.homePost), "further off they must go home and stay calm");
        check(p.dead && JSON.stringify(f.saved().hurt) === worn, "the fight must not start over"); s.x = t.x; s.y = t.y + 690; step(2); check(t.provoked && live.every(a => a.state !== "IDLE"), "coming back must go on with the same fight");
        s.x = t.x + 9000; step(1); const blob = JSON.parse(JSON.stringify(this.serializeGame())); this.init(); this.applySaveData(blob); check(this.siteById(t.id).guardRecs.filter(r => r.alive).length === live.length, "a guard that was drawn out and killed must stay dead"); }

      // guards: on their berths, clear of the rock and near enough to be seen; up with the ship in sight; one with the shield from danger 4, one that repairs from 6
      for (const t of this.state.sites) {
        const at = this._siteBerths(t).slice(0, t.guardRecs.length), rocks = this._siteAvoidCircles(t); check(at.every((b, i) => rocks.every(q => Math.hypot(q.x - b.x, q.y - b.y) > q.r + 30) && Math.abs(b.x - t.x) < SITE_SPAN.x + 260 && Math.abs(b.y - t.y) < SITE_SPAN.y + 260 && at.every((c, k) => k === i || Math.hypot(b.x - c.x, b.y - c.y) > 50)), t.id + ": a berth in the rock or far away");
        const role = tag => [0, 1, 2, 3].filter(i => i < t.guardRecs.length && (this._siteGuardShip(t, i).look || {}).tag === tag).length; check(role("SHIELD") === (t.dangerLevel >= 4 ? 1 : 0) && role("REPAIR") === (t.dangerLevel >= 6 ? 1 : 0), t.id + ": wrong roles at danger " + t.dangerLevel);
      }
      { this.init(); const s = this.state, t = s.sites.find(t => t.dangerLevel >= 6 && t.fight.parts.filter(q => q.turret).length > 1), f = t.fight; s.obstacles = []; s.atStation = s.docked = false; s.x = s.cam.x = t.x; s.y = s.cam.y = t.y + 4000; step(2);
        check(t._ships.every((a, i) => a.state === "IDLE" && a.x === f.berths[i].x && a.home.y === f.berths[i].y), "guards must wait on their berths"); const a = t._ships[2], q = f.parts.find(q => q.turret), down = f.parts.find(p => p.turret && p !== q);
        f.wound(q, q.armourMax + 50); f.fell(down); const hull = q.hull, x0 = a.x; a.state = "COMBAT"; step(1); check(a.ward === q && f.patient() === q, "the one that repairs must go to the turret that is hurt"); a.x = q.x; a.y = q.y + 100; step(60);
        check(q.hull > hull + 10 && a._logiBeam && down.dead, "and mend it, not the one that is down"); a._empT = 9; const was = q.hull; step(5); check(q.hull === was, "not while it is jammed"); a.hp.hull = 0; a.state = "DEAD"; step(5); check(q.hull === was, "nor when it is shot down"); }
      // a hive sends guards while it stands, and none after
      { const { s, t, f } = meet(f => f.parts.some(q => q.kind === "hive")), hive = f.parts.find(q => q.kind === "hive"); s.x = hive.x; s.y = hive.y + 200; t._ships = []; const up = () => t._ships.filter(a => a.hp.hull > 0).length; for (let i = 0; i < 60 * 12; i++) { s.hp.shield = s.hp.shieldMax; step(1); } const n = up(); check(n > 0, "a hive must send a guard");
        t._ships.forEach(a => { a.hp.hull = 0; }); f.fell(hive); for (let i = 0; i < 60 * 24; i++) { s.hp.shield = s.hp.shieldMax; step(1); } check(up() === 0, "a broken hive must send none"); }

      // the camera eases out at a fight, only there, and a tap still hits what is under it
      { const { s, t } = meet(); s.x = t.x + 4000; step(1); const far = this.siteEye(); s.x = s.cam.x = t.x; s.y = s.cam.y = t.y + 300; step(1); const near = this.siteEye(), fit = Math.min(1, CONFIG.W / SITE_EYE.wide, CONFIG.H / CONFIG.pitch / SITE_EYE.tall);
        check(!far && near && Math.abs(near.zoom - fit) < 1e-6, "the camera must ease out at a site and nowhere else");
        s.x = t.x + 700; const side = this.siteEye(); check(side.x < s.x && CONFIG.W / 2 - (s.x - side.x) * side.zoom * s.cam.tz > 99, "a ship beside the site must keep room on the screen to tap away from it"); s.x = t.x;
        const z = s.cam.zoom; s.cam.zoom = fit; const q = t.fight.targets()[0], p = this.S(q.x, q.y), hit = this.resolveTap(p.x, p.y), aim = this.findCombatTarget(ForgeCombat.getLock().targetId); s.cam.zoom = z; check(hit === "lock" && aim && aim.site === t, "a tap on a part must lock it at that zoom, got " + hit); }

      // a CLEAR job waits for the turrets too; one taken before 1.1 does not
      { const { s, t } = meet(); s.x = t.x + 3000; s.y = t.y; step(1); const job = { siteId: t.id, regionId: t.regionId, turrets: true }; check(this._questDefendersLeft(job) > 0 && this._questDefendersLeft({ ...job, turrets: false }) === 0, "clear must count the turrets, for new jobs");
        for (let k = 0; k < 3; k++) for (const q of t.fight.parts) t.fight.hurt(q.id, 1e6); step(60 * 12); check(this._questDefendersLeft(job) === 0, "the job must end with the last turret"); }

      // every quest point, the crate and the thing of every site can be reached: flood the free space from outside the site
      this.init();
      let shut = [];
      for (const t of this.state.sites) {
        const rocks = this._siteAvoidCircles(t), step = 24, n = Math.ceil((Math.max(t.r, SITE_SPAN.y) + 120) / step), W = 2 * n + 1, at = new Uint8Array(W * W), todo = [0];
        const cell = (x, y) => (Math.round((y - t.y) / step) + n) * W + Math.round((x - t.x) / step) + n;
        for (let i = 0; i < W * W; i++) { const x = t.x + (i % W - n) * step, y = t.y + ((i / W | 0) - n) * step; if (rocks.some(q => Math.hypot(x - q.x, y - q.y) < q.r + CONFIG.shipR)) at[i] = 2; }
        at[0] = 1;
        while (todo.length) { const i = todo.pop(), x = i % W; for (const j of [x ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) if (j >= 0 && j < W * W && !at[j]) { at[j] = 1; todo.push(j); } }
        const points = [{ dx: 0, dy: 0 }].map(nd => this._questNodePos({ siteId: t.id }, nd));
        for (let id = 1; id <= 8; id++) points.push(this._questSiteCachePos({ id, siteId: t.id }));
        points.push(this._spawnSiteChest(t)); if (t.fight.thing) points.push(this.siteFreePoint(t, t.fight.thing.x, t.fight.thing.y));
        for (const p of points) {
          const solid = rocks.some(q => Math.hypot(p.x - q.x, p.y - q.y) < q.r + CONFIG.shipR), c = cell(p.x, p.y);
          if (solid || ![c, c - 1, c + 1, c - W, c + W].some(i => at[i] === 1)) shut.push(t.id);
        }
      }
      check(this.state.sites.length > 300 && !shut.length, "quest points out of reach: " + shut.join());

      // saves of builds with one flat turret: down (0 hull too), or its cache found, is a cleared site; a damaged one stands whole
      for (const [emp, more, over] of [[{ destroyed: false, armor: 0, hull: 0 }, {}, true], [{ destroyed: true, armor: 0, hull: 0 }, {}, true], [{ destroyed: false, armor: 0, hull: 90 }, {}, false], [{ destroyed: false, armor: 40, hull: 90 }, { lootScanned: true, chestClaimed: true }, true]]) {
        this.init();
        const t = this.state.sites.find(t => t.fight.armed), old = JSON.parse(JSON.stringify(this.serializeGame()));
        Object.assign(old.sites.find(r => r.id === t.id), { emp }, more);
        this.init(); this.applySaveData(old); const now = this.siteById(t.id);
        check(this.siteStands(now) === !over && (over || !Object.keys(now.fight.saved().hurt).length), "an old turret record must load right: " + JSON.stringify([emp, more]));
      }
      // round trip: broken parts and damage by part, dead guards and the guards of a later wave
      { this.init(); let t = this.state.sites.find(t => t.fight.armed && t.fight.parts.filter(q => !q.guarded).length > 1); this._respawnSiteDefense(t);
        const f = t.fight, [a, b] = f.parts.filter(q => !q.guarded); f.hurt(a.id, 1e6); f.hurt(b.id, b.armourMax + 7); t.guardRecs[0].alive = false; const was = JSON.stringify([f.saved(), t.guardRecs]);
        const blob = JSON.parse(JSON.stringify(this.serializeGame())); this.init(); this.applySaveData(blob); t = this.siteById(t.id);
        const now = JSON.stringify([t.fight.saved(), t.guardRecs]); check(now === was, "the state of a fight must survive a save: " + was + " / " + now); }

      // 9. flank avoidance: with thruster+glide banking, deflection builds over
      //    a short burn — compare lateral drift with vs without an avoid chunk.
      // Stay in APPROACH (huge orbit band) so we compare pursuit curves, not orbit entry.
      const mkAl = (avoid) => ({
        x: 200, y: 0, vx: 50, vy: 0, angle: 0, state: "APPROACH", speed: 1,
        shipClass: "fighter", packRole: "fighter",
        orbitRadius: 5000, preferredRange: 5000, retreatHull: 0, _fireCd: 0, _fireCdMax: 1000,
        _strafeT: 0, _orbitSign: 1, _jitter: 0,
        hp: { shield: 0, shieldMax: 0, armor: 0, armorMax: 0, hull: 100, hullMax: 100 },
        _avoid: avoid
      });
      const al = mkAl([{ x: 450, y: 0, r: 160 }]);
      const al2 = mkAl(null);
      const pl = { x: 2000, y: 0 };
      for (let k = 0; k < 90; k++) {
        ForgeFaction.updateAlienAI(al, pl, [al], 1 / 30);
        ForgeFaction.updateAlienAI(al2, pl, [al2], 1 / 30);
      }
      check(al.state === "APPROACH" && al2.state === "APPROACH", "test ships must stay in APPROACH");
      check(Math.abs(al.y) > 12, "avoidance must deflect pursuit off the straight line");
      check(Math.abs(al.y) > Math.abs(al2.y) + 8,
        "avoidance must deflect more than open dogfight strafe");

      // 10. cover shakes pursuit: sight blocked AT RANGE for guardLoseSightT drops a
      //     guard back to dormant; clear sight, or a close hug, keeps it hunting
      const sg = this.state;
      const stubSite = { id: "stubSite", x: 0, y: 0, fight: { phase: "cleared", solid: [{ x: 0, y: 0, r: 200 }] } };
      sg.obstacles = [];
      const mkGuard = (x, y) => ({ _siteId: "stubSite", state: "COMBAT", aggro: true, x, y, r: 15 });
      const gFar = mkGuard(-900, 0);
      sg.x = 900; sg.y = 0;   // player on the far side of the chunk, well out of reach
      check(this._losBlocked(gFar.x, gFar.y, sg.x, sg.y, stubSite) === true, "a chunk between guard and player blocks sight");
      for (let k = 0; k < 4 * 60; k++) this._guardSightCheck(stubSite, gFar, 1 / 60);
      check(gFar.state === "IDLE" && !gFar.aggro, "losing sight at range must break pursuit");
      const gSee = mkGuard(900, 400);   // clear lane to the player
      for (let k = 0; k < 4 * 60; k++) this._guardSightCheck(stubSite, gSee, 1 / 60);
      check(gSee.state === "COMBAT", "a guard with clear sight keeps pursuing");
      const gNear = mkGuard(-300, 0);
      sg.x = 300; sg.y = 0;   // blocked, but only 600 apart — too close to shake
      for (let k = 0; k < 4 * 60; k++) this._guardSightCheck(stubSite, gNear, 1 / 60);
      check(gNear.state === "COMBAT", "hugging a chunk at close range must not shake pursuit");

      // 11. cache chest: garrison + empty sector gate SCAN; crate tows home
      //     and banks derelict-grade salvage scaled by the wedge's danger
      this.init();
      const chs = this.state;
      const ast = chs.sites.find(t => t.type === "asteroid_cluster") || chs.sites[0];
      ast.discovered = true;
      chs.x = ast.x; chs.y = ast.y; chs.vx = chs.vy = 0; chs.docked = false; chs.dead = false;
      chs.aliens = []; chs.enemyBases = [];   // isolate the sector-empty gate
      check(this.trySiteScan() === false, "guarded site must not eat combat SCAN");
      check(!ast.scanArmed && !ast.lootScanned, "SCAN must not arm while the garrison lives");
      const gShip = ForgeFaction.generateAlienShip("nox", "normal", { rng: rnd, x: ast.x + 40, y: ast.y });
      gShip._siteId = ast.id;
      chs.aliens = [gShip];
      const n0 = (chs.scanList && chs.scanList.length) || 0;
      this.scanNearestEnemy();
      check((chs.scanList || []).some(c => c.id === gShip.id),
        "combat SCAN must list live site guards so they can be targeted");
      check(this.trySiteScan() === false, "combat scan must still not arm cache while guards live");
      chs.aliens = [];
      if (chs.scanList) chs.scanList = chs.scanList.filter(c => c.id !== gShip.id);
      ast.guardRecs.forEach(r => { r.alive = false; r.frac = 0; });
      ast.fight = this._makeFight(ast, { cleared: true });
      const dummy = { id: "dummy_host", state: "COMBAT", hp: { hull: 10 }, x: ast.x, y: ast.y };
      chs.aliens = [dummy];
      this.trySiteScan();
      check(!ast.scanArmed, "SCAN must refuse while the sector still has hostiles");
      chs.aliens = [];
      this.trySiteScan();
      check(ast.scanArmed === true, "SCAN must arm on a cleared empty site");
      ast.scanT = 99;
      this._finishSiteScan(ast);
      check(ast.lootScanned === true, "finish marks the site scanned");
      const chest = chs.junk.find(j => j && j.active && j.siteChest && j.siteId === ast.id);
      check(!!chest, "cleared SCAN must pop a towable cache chest");
      check(!(chs.loot || []).some(L => L._siteLoot === ast.id), "cache must not dump free orbs");
      const specMid = this._siteChestRollSpec(5);
      check(specMid.nMin === 4 && specMid.nMax === 7 && specMid.ilvl === 6,
        "mid-sec chest must match derelict 4–7 / ilvl 6");
      const specLo = this._siteChestRollSpec(2), specHi = this._siteChestRollSpec(8);
      check(specLo.nMax < specHi.nMin || specLo.uniqueP < specHi.uniqueP,
        "null-sec chests must scale above high-sec");
      const ji = chs.junk.indexOf(chest);
      chs.tows = [{ arr: "junk", i: ji, dangerLevel: ast.dangerLevel || 5 }];
      chs.inventory = [];
      const got = this.depositTows();
      check(got.mods >= 4, "chest deposit must roll a derelict-sized haul, got " + got.mods);
      check(chs.inventory.length === got.mods, "chest items land in inventory");
      check(chs.inventory.every(it => it.tier === "rare" || it.tier === "unique" || it.tier === "elite"),
        "chest rolls rare+ (derelict floor)");
      check(ast.chestClaimed === true, "deposit claims the chest");
      check(!chs.junk.some(j => j && j.active && j.siteChest && j.siteId === ast.id),
        "claimed chest leaves the world");

      this.init();
      const csv = this.state, cst = csv.sites[0];
      cst.discovered = true; cst.lootScanned = true; cst.chestClaimed = false;
      cst.guardRecs.forEach(r => { r.alive = false; r.frac = 0; });
      const put = this._spawnSiteChest(cst, { x: cst.x + 80, y: cst.y - 40 });
      const blobC = JSON.parse(JSON.stringify(this.serializeGame()));
      this.init(); this.applySaveData(blobC);
      const rst = this.siteById(cst.id);
      check(!!rst && rst.lootScanned && !rst.chestClaimed, "unclaimed cache flag must survive a save");
      const rj = this.state.junk.find(j => j && j.active && j.siteChest && j.siteId === rst.id);
      check(!!rj, "unclaimed chest must respawn on load");
      check(Math.abs(rj.x - put.x) < 1 && Math.abs(rj.y - put.y) < 1,
        "restored chest keeps its world position");

      // 12. site re-arms after a claimed cache, harder each wave, then stops
      this.init();
      const rw = this.state;
      const rsite = rw.sites.find(t => t.type === "asteroid_cluster") || rw.sites[0];
      const n0g = rsite.guardRecs.length;
      rsite.discovered = true;
      rsite.guardRecs.forEach(r => { r.alive = false; r.frac = 0; });
      rsite.fight = this._makeFight(rsite, { cleared: true });
      rsite.lootScanned = true; rsite.chestClaimed = true;
      rsite.respawnIn = 0.01;
      this._tickSiteRespawn(rsite, 0.02);
      check(rsite.clearWave === 1, "claimed cache should schedule a harder re-arm");
      check(rsite.guardRecs.some(r => r.alive), "respawn must restore live guards");
      check(rsite.guardRecs.length > n0g, "wave 1 must field more hulls than the first garrison");
      check(rsite.lootScanned === false && rsite.chestClaimed === false, "respawn reopens the cache");
      const hp1 = rsite.guardHpMult;
      rsite.guardRecs.forEach(r => { r.alive = false; r.frac = 0; });
      rsite.lootScanned = true; rsite.chestClaimed = true;
      rsite.respawnIn = 0.01;
      this._tickSiteRespawn(rsite, 0.02);
      check(rsite.clearWave === 2, "second clear should bump the wave");
      check(rsite.guardHpMult > hp1, "each wave must raise guard HP");
      rsite.clearWave = SITE_RESPAWN.maxWaves;
      rsite.guardRecs.forEach(r => { r.alive = false; r.frac = 0; });
      rsite.lootScanned = true; rsite.chestClaimed = true;
      rsite.respawnIn = 0.01;
      const nCap = rsite.guardRecs.length;
      this._tickSiteRespawn(rsite, 1);
      check(rsite.clearWave === SITE_RESPAWN.maxWaves, "max waves must stop re-arming");
      check(rsite.guardRecs.length === nCap, "exhausted site must not grow another pack");

      this.init();   // leave a clean world behind (the walk moved the ship)
    } catch (e) {
      fails.push("FAIL: sitesSelfTest threw: " + (e && e.message));
    }
    return fails;
  },
});
