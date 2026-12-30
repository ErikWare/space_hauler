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
// Pieces are static clay PNGs (pipeline.py `sites`) drawn in the depth-sorted
// static pass; a missing PNG falls back to a flat colored rectangle so the
// game runs art-less (and headless). Defenders reuse the outpost garrison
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

const SITE_DEFS = {
  asteroid_cluster: {
    label: "asteroid cluster", glyph: "⬡", col: "#8f8778", mapCol: "#b9ae95",
    pieceKeys: ["asteroid_chunk_1", "asteroid_chunk_2", "asteroid_chunk_3",
                "asteroid_chunk_4", "asteroid_chunk_5", "asteroid_chunk_6"],
    pieceW: [300, 240, 170, 260, 250, 140],
    tumble: true,             // loose rocks spin; wreck/derelict pieces hang dead
    // Heavy body packs — no more lone pickets. Clear the garrison, confirm the
    // sector is empty, then SCAN to pop a towable cache chest.
    guards: [4, 6], guardFaction: "nox", guardTier: "rare",
    hpMult: 1.55, lootN: [2, 4],
  },
  shipwreck: {
    label: "shipwreck", glyph: "✕", col: "#8a5f4a", mapCol: "#d08a5e",
    pieceKeys: ["wreck_bow", "wreck_hull", "wreck_stern", "wreck_debris"],
    pieceW: [330, 330, 320, 290],
    tumble: false,
    guards: [5, 7], guardFaction: "nox", guardTier: "unique",
    hpMult: 1.8, lootN: [3, 5],
  },
  alien_derelict: {
    label: "alien derelict", glyph: "✦", col: "#7a6a9e", mapCol: "#c084ff",
    pieceKeys: ["alien_body", "alien_wing", "alien_glyph", "alien_conduit"],
    pieceW: [520, 380, 170, 200],
    tumble: false,
    guards: [4, 6], guardFaction: "nox", guardTier: "elite",
    guardName: "Ancient Sentinel", guardColor: "#c084ff",
    hpMult: 2.15, lootN: [4, 6],
  },
};

// small-rock/junk crowding scatter shared by all themes (existing clay keys)
const SITE_SCATTER = [
  { key: "asteroid_a", w: 110 }, { key: "asteroid_b", w: 120 }, { key: "asteroid_c", w: 100 },
  { key: "junk_can", w: 70 }, { key: "junk_panel", w: 90 }, { key: "junk_crate", w: 75 },
  { key: "junk_debris", w: 95 },
];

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
  },

  _makeSite(region, forceType) {
    const s = this.state, h = this._siteHash(region.id);
    const type = forceType || SITE_TYPE_ORDER[h % 3];
    const rng = this._siteRng(h);
    const site = {
      id: "site" + (s.nextSiteId++), kind: "site", type, regionId: region.id,
      x: region.cx + (rng() - 0.5) * 900, y: region.cy + (rng() - 0.5) * 900,
      r: 120, dangerLevel: 1, discovered: false, streamed: false, provoked: false,
      guardRecs: [], _ships: [], pieces: [],
    };
    site.dangerLevel = getDangerLevel(site.x, site.y);
    this._buildSitePieces(site, rng);
    region.site = site;           // region ownership: outpost OR site, never both
    s.sites.push(site);
    return site;
  },

  // Regenerate a site in place under a new theme (coverage pass only).
  _rethemeSite(site, type) {
    site.type = type;
    site.pieces = []; site.guardRecs = []; site.r = 120;
    this._buildSitePieces(site, this._siteRng(this._siteHash(site.regionId) ^ 0x9e3779b9));
  },

  // 3-5 theme pieces + 2-4 crowding scatter pieces, mild non-overlapping
  // spread off the anchor. First theme piece is the centrepiece at the anchor.
  _buildSitePieces(site, rng) {
    const def = SITE_DEFS[site.type];
    site._avoidCircles = null;   // pieces are being rebuilt → drop the cached collision circles
    const nTheme = 3 + ((rng() * 3) | 0), nScatter = 2 + ((rng() * 3) | 0);
    const order = def.pieceKeys.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i--) {
      const j = (rng() * (i + 1)) | 0; [order[i], order[j]] = [order[j], order[i]];
    }
    const place = (key, w, tumble, scatter) => {
      let dx = 0, dy = 0;
      if (site.pieces.length) {
        for (let t = 0; t < 26; t++) {   // widen the ring until the piece fits
          const a = rng() * TAU, d = 100 + rng() * 380 + t * 26;
          dx = Math.cos(a) * d; dy = Math.sin(a) * d * 0.8;
          let ok = true;
          for (const q of site.pieces)
            if (Math.hypot(dx - q.dx, dy - q.dy) < (w + q.w) * 0.55) { ok = false; break; }
          if (ok) break;
        }
      }
      site.pieces.push({ key, dx, dy, w,
        rot: tumble ? rng() * TAU : (rng() - 0.5) * 1.2,
        spinV: tumble ? (rng() * 2 - 1) * 0.1 : 0, scatter });
    };
    for (let i = 0; i < nTheme; i++) {
      const idx = order[i % order.length];   // wraps when nTheme > distinct keys
      place(def.pieceKeys[idx], def.pieceW[idx] * (0.85 + rng() * 0.3), def.tumble, false);
    }
    for (let i = 0; i < nScatter; i++) {
      const sc = SITE_SCATTER[(rng() * SITE_SCATTER.length) | 0];
      place(sc.key, sc.w * (0.8 + rng() * 0.5), true, true);
    }
    for (const p of site.pieces) site.r = Math.max(site.r, Math.hypot(p.dx, p.dy) + p.w / 2);
    // garrison packs — 3–6 hulls depending on theme (was 1–3)
    const n = def.guards[0] + ((rng() * (def.guards[1] - def.guards[0] + 1)) | 0);
    for (let i = 0; i < n; i++) site.guardRecs.push({ frac: 1, alive: true });
    // base emplacement: a fixed heavy-weapon platform on the two guarded themes
    // (alien_derelict → charged laser, shipwreck → missile barrage; both also
    // launch homing torpedoes). Resource clusters spawn none. Co-located with the
    // centrepiece (pieces[0], at the anchor) so the chunk shields the platform.
    site.emplacement = this._makeEmplacement(site);
    // SCAN the cleared body to pop a towable cache chest (not free on discover)
    site.lootScanned = false;
    site.chestClaimed = false;
    site.scanArmed = false;
    site.scanT = 0;
    site.scanHold = 3.2;
    site.clearWave = 0;
    site.respawnIn = null;
    site.guardHpMult = def.hpMult || 1;
    site.baseGuardN = site.guardRecs.length;
  },

  // Build the stationary weapon platform for a site, or null if its theme is
  // unarmed. Hull + armor pools scale with the site's danger wedge (like guards),
  // so a null-sec fortress is a genuine grind. Timers start staggered so a fresh
  // stream-in never fires on frame one.
  _makeEmplacement(site) {
    const weapon = CONFIG.empThemeWeapon[site.type];
    if (!weapon) return null;
    // Rarity gate — most guarded sites are just a garrison fleet. Odds climb with
    // the wedge's danger rating, so home space is plain fights and null-sec holds
    // the strongholds. Rolled off bits 11-20 of the region hash (the theme picker
    // owns the low bits, the art variant bit 5), so it is stable across inits and
    // independent of both.
    const dl = clamp(Math.round(site.dangerLevel || 1), 1, 9);
    const roll = ((this._siteHash(site.regionId) >>> 11) & 1023) / 1023;
    if (roll >= (CONFIG.empChanceByDanger[dl] || 0)) return null;
    const C = CONFIG, m = dangerEnemyMult(site.dangerLevel || 1).hp;
    const dmgM = dangerEnemyMult(site.dangerLevel || 1).dmg;
    // Heavier platforms — fortresses should feel like bosses, not pop-tarts
    const body = 1.45;
    const hullMax = Math.round(C.empHpBase * m * body);
    const armorMax = Math.round(C.empHpBase * 0.65 * m * body);
    // Two clay looks per weapon so ~100 armed sites don't read identically.
    // Bit 5 of the region hash — the theme picker already spent the low bits
    // (h % 3), so a different bit keeps look and theme uncorrelated.
    const art = "emp_" + weapon + (((this._siteHash(site.regionId) >>> 5) & 1) ? "_b" : "_a");
    return {
      id: site.id + "_emp", kind: "emplacement", siteId: site.id, weapon, art,
      x: site.x, y: site.y, r: 30, destroyed: false,
      hp: { shield: 0, shieldMax: 0, armor: armorMax, armorMax, hull: hullMax, hullMax,
            res: { shield: 0, armor: 0, hull: 0 }, _sinceHit: 99 },
      missileDmg: Math.round(C.empMissileDmg * dmgM * 10) / 10,
      torpedoDmg: Math.round(C.empTorpedoDmg * dmgM * 10) / 10,
      primaryCd: 2500 + (weapon === "laser" ? 1500 : 0),   // brief spin-up before the first shot
      torpedoCd: C.empTorpedoCdMin,
      locking: false, lockT: 0, aimX: site.x, aimY: site.y,
      beamT: 0, beamX: site.x, beamY: site.y,
    };
  },

  // ---- defenders: the outpost garrison pattern (persistent recs + streaming)
  _streamSiteGuardsIn(t) {
    if (t.streamed) return;
    t.streamed = true; t._ships = [];
    if (!t.guardRecs.some(r => r.alive)) return;
    const s = this.state, def = SITE_DEFS[t.type];
    const dl = t.dangerLevel || getDangerLevel(t.x, t.y);
    for (let i = 0; i < t.guardRecs.length; i++) {
      const rec = t.guardRecs[i];
      if (!rec.alive) continue;
      // Pack mix: leader is top tier; wingmen step down one tier for variety
      let tier = def.guardTier || "normal";
      if (i > 0 && tier === "elite") tier = "unique";
      else if (i > 2 && tier === "unique") tier = "rare";
      else if (i > 0 && tier === "rare" && i % 2 === 1) tier = "normal";
      const ship = ForgeFaction.generateAlienShip(def.guardFaction, tier,
        { rng: rnd, x: t.x, y: t.y, groupId: t.id, isLeader: i === 0, orbitRadius: t.r + 150, danger: dl });
      if (def.guardName) {
        ship.name = def.guardName + (t.guardRecs.length > 1 ? " " + (i + 1) : "");
        ship.color = def.guardColor;
      }
      applyDangerToShip(ship, dl);   // scale full pools first, then the saved frac
      // Theme HP bump — heavy bodies hit harder to clear (and harder still on respawn waves)
      const hm = t.guardHpMult || def.hpMult || 1;
      if (hm !== 1 && ship.hp) {
        ship.hp.shieldMax = Math.round(ship.hp.shieldMax * hm);
        ship.hp.armorMax = Math.round(ship.hp.armorMax * hm);
        ship.hp.hullMax = Math.round(ship.hp.hullMax * hm);
        ship.hp.shield = ship.hp.shieldMax;
        ship.hp.armor = ship.hp.armorMax;
        ship.hp.hull = ship.hp.hullMax;
      }
      const a = i / t.guardRecs.length * TAU + 0.4;
      ship.x = t.x + Math.cos(a) * (t.r + 130); ship.y = t.y + Math.sin(a) * (t.r + 130);
      ship.hp.shield *= rec.frac; ship.hp.armor *= rec.frac; ship.hp.hull *= rec.frac;
      const dm = t.guardDmgMult || 1;
      if (dm !== 1 && ship.weaponDmg) ship.weaponDmg = Math.round(ship.weaponDmg * dm * 10) / 10;
      ship._siteId = t.id; ship._guardIdx = i;
      ship.retreatHull = Math.max(0.08, 0.14 - 0.015 * (t.clearWave || 0));
      s.aliens.push(ship); t._ships.push(ship);
    }
    const near = s && this.dist(s.x, s.y, t.x, t.y) < (t.r || 200) + 850;
    if (t.provoked || near) {
      t.provoked = true;
      if (t._ships[0]) ForgeFaction.activateGroup(t._ships[0], s.aliens);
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
    this._updateEmpProjectiles(dt);   // emplacement missiles/torpedoes advance even while dead
    for (const al of s.aliens) if (al._avoid) al._avoid = null;   // reset per-frame flank targets
    if (s.dead) return;
    const C = CONFIG, streamR = C.outpostGuardStreamR;
    for (const t of s.sites) {
      const d = this.dist(s.x, s.y, t.x, t.y);
      if (!t.discovered && d < C.fieldDiscoverR) {   // proximity only — a survey gives a contact, not an ID
        t.discovered = true;
        const def = SITE_DEFS[t.type];
        // a fortified site is the exception — say so, the player is about to be shot at
        const fort = t.emplacement && !t.emplacement.destroyed;
        const msg = def.glyph + " " + def.label + " sighted — " +
          this.regionLabel(this.regionGet(t.regionId)) + (fort ? " · FORTIFIED" : "") +
          (t.lootScanned ? "" : " · clear garrison, SCAN when sector empty");
        if (this.critNotify) this.critNotify(msg, fort ? "#ff9a3c" : (def.mapCol || "#c8a96e"), "local");
        else toast(msg, fort ? "#ff9a3c" : def.mapCol);
      }
      // Site survey channel — hold SCAN on the heavy body to unlock the loot cache
      this._tickSiteScan(t, dt, d);
      if (d < t.r + C.shipR + 4) this._collideSite(t);   // solid pieces block the ship
      // enemies: after their AI has moved them this frame (updateAliens runs
      // first), push any that ended up inside a piece back out, and mark the site's
      // chunks as flank-avoidance targets so their pursuit curves around instead of
      // grinding in. Gated to sites that can hold combatants — aliens only exist
      // near the ship, so a streamed or ship-near site is the only place one can be.
      if (t.streamed || d < streamR) {
        const reach = t.r + C.avoidPad + 80;   // wide enough that they start flanking early
        const circles = this._siteAvoidCircles(t);
        for (const al of s.aliens) {
          if (al.x == null || al.state === "DEAD") continue;
          const adx = al.x - t.x, ady = al.y - t.y;
          if (adx * adx + ady * ady < reach * reach) {
            this._pushOutOfSite(t, al, al.r || 15);
            al._avoid = al._avoid ? al._avoid.concat(circles) : circles;   // read-only share
            this._guardSightCheck(t, al, dt);   // cover can shake a pursuing garrison
          }
        }
      }
      if (!t.streamed && d < streamR) this._streamSiteGuardsIn(t);
      else if (t.streamed && d > streamR + 1500) this._streamSiteGuardsOut(t);
      if (t.streamed && t._ships && t._ships.length) {
        const engageR = (t.r || 200) + 850;
        if (!t.provoked && d < engageR) {
          t.provoked = true;
          ForgeFaction.activateGroup(t._ships[0], s.aliens);
        }
        if (!t.provoked) {
          for (const ship of t._ships)
            if (ship.hp.hull < ship.hp.hullMax || ship.aggro) {
              t.provoked = true;
              ForgeFaction.activateGroup(ship, s.aliens);
              break;
            }
        }
      }
      if (t.emplacement && !t.emplacement.destroyed) {
        if (t.emplacement.hp.hull <= 0) this._destroyEmplacement(t.emplacement);   // whatever took the last of it, late hits too
        else this._updateEmplacements(t, dt, d);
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
    if (al._siteId !== t.id || al.state === "IDLE" || al.state === "DEAD") return;
    const s = this.state, C = CONFIG;
    const far = this.dist(al.x, al.y, s.x, s.y) > C.guardLoseSightDist;
    if (far && this._losBlocked(al.x, al.y, s.x, s.y, t)) {
      al._losLostT = (al._losLostT || 0) + dt;
      if (al._losLostT > C.guardLoseSightT) {
        al.state = "IDLE"; al.aggro = false; al._losLostT = 0;
      }
    } else al._losLostT = 0;
  },

  // World-space collision circles for a site's chunks, cached (pieces are static).
  // Rebuilt lazily; invalidated in _buildSitePieces when a site is (re)themed.
  _siteAvoidCircles(t) {
    if (t._avoidCircles) return t._avoidCircles;
    const k = CONFIG.siteCollK, arr = [];
    for (const pc of t.pieces) arr.push({ x: t.x + pc.dx, y: t.y + pc.dy, r: pc.w * k });
    return (t._avoidCircles = arr);
  },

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

  // Solid pieces — a site is a landmark you fly AROUND, not through. Each piece
  // is a static, effectively immovable circle (siteMass ≫ shipMass), so the ship
  // bounces off it via the shared elastic circleHit. We collide PER PIECE, never
  // against the bounding radius t.r: a site is a cluster with gaps, and walling
  // off the whole disc would block the empty lanes between chunks. A fast ram
  // into a substantial theme piece stings on the shared obstacleRam* budget;
  // scatter debris just blocks (a soft bump). Like the s.obstacles terrain
  // bodies, only the player ship is blocked — garrison ships are AI-driven
  // (position-set, not velocity) and orbit outside the pieces anyway.
  _collideSite(t) {
    const s = this.state, C = CONFIG, shipR = C.shipR;
    const impact = Math.hypot(s.vx, s.vy);   // incoming closing speed (pieces are static)
    let ramSolid = false;
    for (const pc of t.pieces) {
      const px = t.x + pc.dx, py = t.y + pc.dy, pr = pc.w * C.siteCollK;
      const dx = px - s.x, dy = py - s.y, reach = pr + shipR;
      if (dx * dx + dy * dy > reach * reach) continue;
      const body = { x: px, y: py, vx: 0, vy: 0 };   // discarded: the landmark never moves
      if (this.circleHit(s, shipR, this.shipMass(), body, pr, C.siteMass) && !pc.scatter) ramSolid = true;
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
    const k = CONFIG.siteCollK;
    for (const pc of t.pieces) {
      const px = t.x + pc.dx, py = t.y + pc.dy, rr = pc.w * k + er;
      const dx = ent.x - px, dy = ent.y - py, d2 = dx * dx + dy * dy;
      if (d2 >= rr * rr) continue;
      const d = Math.sqrt(d2) || 0.001, push = rr - d;
      ent.x += dx / d * push; ent.y += dy / d * push;
    }
  },

  /*=== SITE BASE EMPLACEMENTS ==============================================*/
  // A fixed weapon platform bolted to a guarded site's centrepiece. It engages
  // the player inside empRange with a danger-scaled arsenal, every shot honoring
  // line of sight so the site's own heavy chunks are cover. It has its own hull
  // pool, is lockable + destroyable (fireAtEmplacement, player.js), and pays out
  // like an enemy base when it falls. Provoking it wakes the garrison too.

  emplacementById(id) {
    for (const t of (this.state.sites || [])) {
      const e = t.emplacement;
      if (e && e.id === id && !e.destroyed) return e;
    }
    return null;
  },

  _provokeSite(t) {
    if (!t || t.provoked) return;
    t.provoked = true;
    const s = this.state;
    const g0 = (t._ships || []).find(sh => sh.state !== "DEAD" && sh.hp.hull > 0);
    if (g0) ForgeFaction.activateGroup(g0, s.aliens);
  },

  // Per-site emplacement tick (updateSites; d = ship→platform distance).
  _updateEmplacements(t, dt, d) {
    const emp = t.emplacement, s = this.state, C = CONFIG, dtMs = dt * 1000;
    emp.primaryCd = Math.max(0, emp.primaryCd - dtMs);
    emp.torpedoCd = Math.max(0, emp.torpedoCd - dtMs);
    if (emp.beamT > 0) emp.beamT = Math.max(0, emp.beamT - dtMs);
    emp.hp._sinceHit = (emp.hp._sinceHit || 0) + dt;
    const inRange = !s.dead && !s.atStation && d <= C.empRange;
    if (emp.weapon === "laser") this._empLaserTick(t, emp, inRange, dtMs);
    else this._empMissileTick(t, emp, inRange);
    // both armed themes also launch homing torpedo drones on their own timer
    if (inRange && emp.torpedoCd <= 0) {
      this._empLaunchTorpedo(t, emp);
      emp.torpedoCd = C.empTorpedoCdMin + rnd() * (C.empTorpedoCdMax - C.empTorpedoCdMin);
    }
  },

  // Charged laser cannon: a 3s telegraphed lock that fires a near-instant heavy
  // beam. Breaking line of sight (duck behind a chunk) or leaving range during
  // the lock cancels it — that is the whole fight.
  _empLaserTick(t, emp, inRange, dtMs) {
    const s = this.state, C = CONFIG;
    if (emp.locking) {
      if (!inRange || this._losBlocked(emp.x, emp.y, s.x, s.y, t)) {   // dodged out of the kill line
        emp.locking = false; emp.lockT = 0;
        return;
      }
      emp.lockT += dtMs; emp.aimX = s.x; emp.aimY = s.y;   // track the ship through the charge
      if (emp.lockT >= C.empLaserLockMs) {
        emp.locking = false; emp.lockT = 0; emp.primaryCd = C.empLaserCdMs;
        this._empFireBeam(t, emp);
      }
    } else if (inRange && emp.primaryCd <= 0 && !this._losBlocked(emp.x, emp.y, s.x, s.y, t)) {
      emp.locking = true; emp.lockT = 0; emp.aimX = s.x; emp.aimY = s.y;
      this._provokeSite(t);
      AUDIO.play("warning");
      toast("⚠ CANNON LOCK-ON — break line of sight!", "#ff3b3b");
    }
  },

  _empFireBeam(t, emp) {
    const s = this.state, C = CONFIG;
    emp.beamT = C.empLaserBeamMs; emp.beamX = s.x; emp.beamY = s.y;
    AUDIO.play("explosion");
    // fires at the player's live position; only lands if LoS is still clear and
    // they are still in range (they had the full lock window to break it)
    const d = Math.hypot(s.x - emp.x, s.y - emp.y);
    if (d > C.empRange + C.empLaserR || this._losBlocked(emp.x, emp.y, s.x, s.y, t)) {
      toast("beam grazed the rocks — you're clear", "#7fdfff"); return;
    }
    if (s.dead || s.atStation || s.invuln > 0) return;
    s.hp.shield = 0; s.shieldFlash = 0.3;                       // shields instantly gone
    this.damageShip(s.hp.armorMax * C.empLaserArmorFrac);       // + 50% max-armor bite (armor→hull overflow)
    burst(s.x, s.y, "#ff2b2b", 18); AUDIO.play("hit_armor");
    toast("✖ CHARGED BEAM HIT — shields down!", "#ff2b2b");
  },

  // Missile barrage: a cone of dumb-fire missiles — area denial. Held while LoS
  // is blocked so it does not waste a volley into a rock.
  _empMissileTick(t, emp, inRange) {
    const s = this.state, C = CONFIG;
    if (!inRange || emp.primaryCd > 0) return;
    if (this._losBlocked(emp.x, emp.y, s.x, s.y, t)) return;
    emp.primaryCd = C.empMissileCdMin + rnd() * (C.empMissileCdMax - C.empMissileCdMin);
    this._provokeSite(t);
    const n = C.empMissileCount[0] + ((rnd() * (C.empMissileCount[1] - C.empMissileCount[0] + 1)) | 0);
    const base = Math.atan2(s.y - emp.y, s.x - emp.x), spread = C.empMissileSpreadDeg * Math.PI / 180;
    const shots = s.empShots || (s.empShots = []), arm2 = (t.r * 1.08) * (t.r * 1.08);
    for (let i = 0; i < n; i++) {
      const frac = n > 1 ? (i / (n - 1) - 0.5) * 2 : 0;   // spread across the cone (-1..1)
      const a = base + frac * spread;
      shots.push({ kind: "missile", siteId: t.id, x: emp.x, y: emp.y, ox: emp.x, oy: emp.y, arm2, armed: false,
        vx: Math.cos(a) * C.empMissileSpeed, vy: Math.sin(a) * C.empMissileSpeed,
        dmg: emp.missileDmg, life: C.empMissileLife, r: C.empMissileR });
    }
    sfx("boom");
  },

  // Homing torpedo drone: slow, relentless, one-shots a weak ship. Destroyed by
  // any heavy body (lead it into a cluster) and shootable (own hp pool + id).
  _empLaunchTorpedo(t, emp) {
    const s = this.state, C = CONFIG;
    const a = Math.atan2(s.y - emp.y, s.x - emp.x), arm2 = (t.r * 1.08) * (t.r * 1.08);
    const list = s.empTorpedoes || (s.empTorpedoes = []);
    list.push({ kind: "torpedo", id: "tp" + (s.nextTorpedoId++), siteId: t.id,
      x: emp.x, y: emp.y, ox: emp.x, oy: emp.y, arm2, armed: false, angle: a,
      vx: Math.cos(a) * C.empTorpedoSpeed, vy: Math.sin(a) * C.empTorpedoSpeed,
      dmg: emp.torpedoDmg, r: C.empTorpedoR, life: C.empTorpedoLife,
      hp: { shield: 0, shieldMax: 0, armor: 0, armorMax: 0, hull: C.empTorpedoHp, hullMax: C.empTorpedoHp, res: {}, _sinceHit: 99 } });
    this._provokeSite(t);
    AUDIO.play("warning"); toast("◈ TORPEDO INBOUND — lead it into the rocks", "#ff9a3c");
  },

  // Advance all live emplacement projectiles (runs every frame, even while dead,
  // so nothing lingers). Missiles fly straight; torpedoes home. Both arm only
  // after clearing their own site so they never self-detonate on launch.
  _updateEmpProjectiles(dt) {
    const s = this.state, C = CONFIG, dtMs = dt * 1000;
    const hittable = !s.dead && !s.atStation && s.invuln <= 0;
    const ms = s.empShots;
    if (ms) for (let i = ms.length - 1; i >= 0; i--) {
      const m = ms[i];
      m.x += m.vx * dt; m.y += m.vy * dt; m.life -= dtMs;
      if (!m.armed && (m.x - m.ox) * (m.x - m.ox) + (m.y - m.oy) * (m.y - m.oy) > m.arm2) m.armed = true;
      if (m.life <= 0) { ms.splice(i, 1); continue; }
      if (this._pointInHeavyBody(m.x, m.y, m)) { burst(m.x, m.y, "#ffb08a", 5); ms.splice(i, 1); continue; }
      if (hittable && Math.hypot(s.x - m.x, s.y - m.y) < C.shipR + m.r) {
        this.damageShip(m.dmg); burst(m.x, m.y, "#ff8a5a", 8); ms.splice(i, 1);
      }
    }
    const ts = s.empTorpedoes;
    if (ts) for (let i = ts.length - 1; i >= 0; i--) {
      const tp = ts[i];
      tp.life -= dtMs;
      if (tp.life <= 0 || tp.hp.hull <= 0) {
        if (tp.hp.hull <= 0) { burst(tp.x, tp.y, "#ff5060", 12); sfx("boom"); }
        if (ForgeCombat.getLock().targetId === tp.id) ForgeCombat.clearLock();
        ts.splice(i, 1); continue;
      }
      if (!s.dead) {   // continuous homing toward the player
        let da = Math.atan2(s.y - tp.y, s.x - tp.x) - tp.angle;
        while (da > Math.PI) da -= TAU; while (da < -Math.PI) da += TAU;
        const mt = C.empTorpedoTurn * dt;
        tp.angle += da > mt ? mt : da < -mt ? -mt : da;
      }
      tp.vx = Math.cos(tp.angle) * C.empTorpedoSpeed; tp.vy = Math.sin(tp.angle) * C.empTorpedoSpeed;
      tp.x += tp.vx * dt; tp.y += tp.vy * dt;
      if (!tp.armed && (tp.x - tp.ox) * (tp.x - tp.ox) + (tp.y - tp.oy) * (tp.y - tp.oy) > tp.arm2) tp.armed = true;
      if (this._pointInHeavyBody(tp.x, tp.y, tp)) {   // smashed into terrain — dead
        burst(tp.x, tp.y, "#ff5060", 16); sfx("boom");
        if (ForgeCombat.getLock().targetId === tp.id) ForgeCombat.clearLock();
        ts.splice(i, 1); continue;
      }
      if (hittable && Math.hypot(s.x - tp.x, s.y - tp.y) < C.shipR + tp.r) {   // direct hit — massive
        this.damageShip(tp.dmg); burst(tp.x, tp.y, "#ff2b2b", 22); AUDIO.play("explosion");
        if (ForgeCombat.getLock().targetId === tp.id) ForgeCombat.clearLock();
        ts.splice(i, 1);
      }
    }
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
    const C = CONFIG;
    if (site) for (const pc of site.pieces) {
      const px = site.x + pc.dx, py = site.y + pc.dy, pr = pc.w * C.siteCollK;
      if ((x1 - px) * (x1 - px) + (y1 - py) * (y1 - py) <= pr * pr) continue;
      if (this._segCircleHit(x1, y1, x2, y2, px, py, pr)) return true;
    }
    const obs = this.state.obstacles;
    if (obs) for (const o of obs) if (this._segCircleHit(x1, y1, x2, y2, o.x, o.y, o.r * 0.92)) return true;
    return false;
  },

  // Is a world point buried in a heavy body (site chunk or terrain obstacle)?
  // A projectile skips its own site until armed so it clears the launch tube.
  _pointInHeavyBody(x, y, proj) {
    const C = CONFIG, s = this.state;
    if (s.sites) for (const t of s.sites) {
      if (proj && !proj.armed && t.id === proj.siteId) continue;
      const rr = t.r + 40;
      if ((x - t.x) * (x - t.x) + (y - t.y) * (y - t.y) > rr * rr) continue;
      for (const pc of t.pieces) {
        const px = t.x + pc.dx, py = t.y + pc.dy, pr = pc.w * C.siteCollK;
        if ((x - px) * (x - px) + (y - py) * (y - py) <= pr * pr) return true;
      }
    }
    if (s.obstacles) for (const o of s.obstacles)
      if ((x - o.x) * (x - o.x) + (y - o.y) * (y - o.y) <= (o.r * 0.9) * (o.r * 0.9)) return true;
    return false;
  },

  // Destroy the platform: burst + payout (a danger-scaled bounty and a couple of
  // elite-leaning drops), the reward for clearing a defended site.
  _destroyEmplacement(emp) {
    if (emp.destroyed) return;
    emp.destroyed = true; emp.hp.hull = 0; emp.locking = false; emp.beamT = 0;
    const s = this.state, t = this.siteById(emp.siteId);
    burst(emp.x, emp.y, "#ff5060", 30); burst(emp.x, emp.y, "#ffd27a", 20); burst(emp.x, emp.y, "#ffffff", 12);
    AUDIO.play("explosion"); sfx("boom");
    toast("★ BASE EMPLACEMENT DESTROYED", "#ffb020");
    const dl = t ? (t.dangerLevel || getDangerLevel(emp.x, emp.y)) : getDangerLevel(emp.x, emp.y);
    const bounty = Math.round(600 * dangerLootMult(dl).credits);
    s.loot.push({ x: emp.x + (rnd() - 0.5) * 40, y: emp.y + (rnd() - 0.5) * 40,
                  vx: (rnd() - 0.5) * 24, vy: (rnd() - 0.5) * 24, credits: bounty, t: 0 });
    const pool = Object.keys(ForgeItemSystem.DB.bases), n = 2 + ((rnd() * 2) | 0);
    for (let k = 0; k < n; k++) {
      const it = ForgeItemSystem.generateItem(pool[(rnd() * pool.length) | 0], rollDangerTier(dl, rnd), { rng: rnd });
      s.loot.push({ x: emp.x + (rnd() - 0.5) * 60, y: emp.y + (rnd() - 0.5) * 60,
                    vx: (rnd() - 0.5) * 30, vy: (rnd() - 0.5) * 30, item: it, t: 0 });
    }
    if (ForgeCombat.getLock().targetId === emp.id) ForgeCombat.clearLock();
    this._provokeSite(t);
  },

  // ---- rendering: pieces join the depth-sorted static pass ----------------
  drawSites(g, items, isWorldVisible, z) {
    const s = this.state;
    if (!s.sites) return;
    for (const t of s.sites) {
      if (!isWorldVisible(t.x, t.y, t.r + 300)) continue;
      const def = SITE_DEFS[t.type];
      for (const pc of t.pieces) {
        const p = this.S(t.x + pc.dx, t.y + pc.dy), W = Math.max(12, pc.w * z);
        items.push({ y: p.y, f: () => {
          const rot = pc.spinV ? pc.rot + s.t * pc.spinV : pc.rot;
          if (!ART.draw(g, pc.key, p.x, p.y, W, rot)) {
            // PNG missing/still loading → flat colored stand-in keeps the site
            ART.warnMissing(pc.key, "placeholder rect");
            g.save(); g.translate(p.x, p.y); g.rotate(rot);
            g.globalAlpha = 0.85; g.fillStyle = def.col;
            g.fillRect(-W / 2, -W * 0.35, W, W * 0.7);
            g.globalAlpha = 1; g.restore();
          }
        } });
      }
    }
    // NB: the platform itself is NOT pushed into `items` — it sits at the site
    // anchor, so any chunk with a larger world-y sorts after it and would bury
    // the one thing the player needs to see and shoot. It is drawn in its own
    // pass (drawEmpProjectiles) above the whole static layer instead.
  },

  // The base structure: an angular battery on the centrepiece. Colored by weapon
  // (laser = violet-red, missile = amber). Shows a charge/HP overlay, a pulsing
  // LOCK ring while a laser charges, and the player's lock reticle when targeted.
  _drawEmplacement(g, t, p, z) {
    const emp = t.emplacement, s = this.state;
    const wpnCol = emp.weapon === "laser" ? "#c23bd6" : "#ffae42";
    const W = Math.max(30, 94 * z), R = W * 0.36;
    // The turret art is strict top-down with the muzzle at rot 0 (pointing right)
    // and its base plate recentred on the image pivot (pipeline recenter_pivot),
    // so it can be spun to track the player without the base wandering.
    // The aim angle is measured in SCREEN space — the platform projects through
    // the pitched S() while the ship draws through the flat SF(), so a world-space
    // atan2 would aim slightly off the ship you actually see.
    const shipP = this.SF(s.x, s.y);
    const ang = emp.destroyed ? (emp._aimAng || 0) : Math.atan2(shipP.y - p.y, shipP.x - p.x);
    if (!emp.destroyed) emp._aimAng = ang;   // a dead turret freezes where it died
    if (emp.destroyed) {
      g.save(); g.globalAlpha = 0.3;
      if (!ART.draw(g, emp.art, p.x, p.y, W, ang)) {
        g.translate(p.x, p.y); g.fillStyle = "#3a2630"; this._empBattery(g, R);
      }
      g.globalAlpha = 1; g.restore();
      return;
    }
    if (!ART.draw(g, emp.art, p.x, p.y, W, ang)) {
      ART.warnMissing(emp.art, "procedural battery");
      g.save(); g.translate(p.x, p.y);
      g.fillStyle = "#20141c"; this._empBattery(g, R * 1.15);
      g.fillStyle = hexA(wpnCol, 0.9); this._empBattery(g, R);
      g.strokeStyle = hexA(wpnCol, 0.9); g.lineWidth = Math.max(1, 1.6 * z);
      this._empBattery(g, R, true);
      g.rotate(ang); g.fillStyle = "#12060c";                 // barrel tracks the ship
      g.fillRect(0, -R * 0.22, R * 1.5, R * 0.44);
      g.fillStyle = emp.locking ? "#ff3b3b" : hexA(wpnCol, 0.8);
      g.fillRect(R * 1.1, -R * 0.16, R * 0.5, R * 0.32);
      g.restore();
    }
    // laser lock telegraph: pulsing red ring that fills as the charge completes
    if (emp.locking) {
      const frac = Math.min(1, emp.lockT / CONFIG.empLaserLockMs);
      const pr = R + 6 + Math.sin(s.t * 16) * 3;
      g.strokeStyle = "#ff2b2b"; g.lineWidth = Math.max(1.5, 2.5 * z);
      g.globalAlpha = 0.5 + 0.5 * Math.abs(Math.sin(s.t * 10));
      g.beginPath(); g.arc(p.x, p.y, pr, 0, TAU); g.stroke();
      g.globalAlpha = 1;
      g.strokeStyle = "#ffd24a"; g.lineWidth = Math.max(2, 3 * z);
      g.beginPath(); g.arc(p.x, p.y, pr, -Math.PI / 2, -Math.PI / 2 + frac * TAU); g.stroke();
      g.lineWidth = 1;
    }
    if (ForgeCombat.getLock().targetId === emp.id) this.drawSelectRing(g, p, (R + 8), "#ff8a3c", z);
    if (z > 0.3) {   // HP bar + tag
      const dmgd = emp.hp.hull < emp.hp.hullMax || emp.hp.armor < emp.hp.armorMax;
      if (dmgd) {
        const bw = Math.max(28, R * 2), by = p.y - R * 1.5 - 8;
        g.fillStyle = "#1c2430"; g.fillRect(p.x - bw / 2, by, bw, 4);
        g.fillStyle = "#ff5060"; g.fillRect(p.x - bw / 2, by, bw * Math.max(0, emp.hp.hull / emp.hp.hullMax), 4);
        if (emp.hp.armorMax > 0) { g.fillStyle = hexA("#ffb020", 0.9);
          g.fillRect(p.x - bw / 2, by - 3, bw * Math.max(0, emp.hp.armor / emp.hp.armorMax), 2); }
      }
      g.font = `bold ${Math.max(8, 9 * z) | 0}px monospace`; g.textAlign = "center";
      g.fillStyle = wpnCol;
      g.fillText(emp.weapon === "laser" ? "⚡ ION CANNON" : "❖ MISSILE BATTERY", p.x, p.y - R * 1.5 - 12);
      g.textAlign = "left";
    }
  },
  _empBattery(g, r, stroke) {   // 6-sided battery silhouette centered at origin
    g.beginPath();
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + 0.26, x = Math.cos(a) * r, y = Math.sin(a) * r;
      if (i === 0) g.moveTo(x, y); else g.lineTo(x, y); }
    g.closePath(); stroke ? g.stroke() : g.fill();
  },

  // Flat (SF) pass for emplacement projectiles + beams — drawn with the ship /
  // combat layer so tracers line up with the ship they target. Called from draw().
  drawEmpProjectiles(g) {
    if (HEADLESS) return;
    const s = this.state, z = s.cam.zoom;
    // base platforms first, on the pitched plane with their host chunks but above
    // the whole static layer so a chunk in front can never bury the target
    if (s.sites) for (const t of s.sites) {
      if (!t.emplacement) continue;
      const p = this.S(t.emplacement.x, t.emplacement.y);
      if (p.x < -120 || p.x > CONFIG.W + 120 || p.y < -120 || p.y > CONFIG.H + 120) continue;
      this._drawEmplacement(g, t, p, z);
    }
    // charged-laser beams (bright thick flash, fades over beamT)
    if (s.sites) for (const t of s.sites) {
      const emp = t.emplacement;
      if (!emp || emp.beamT <= 0) continue;
      const a = this.SF(emp.x, emp.y), b = this.SF(emp.beamX, emp.beamY);
      const al = Math.min(1, emp.beamT / CONFIG.empLaserBeamMs);
      g.strokeStyle = hexA("#ff3bd0", al); g.lineWidth = Math.max(3, 7 * z);
      g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
      g.strokeStyle = hexA("#ffffff", al); g.lineWidth = Math.max(1, 2.5 * z);
      g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
      g.lineWidth = 1;
    }
    // missiles: small amber darts with a stub trail
    if (s.empShots) for (const m of s.empShots) {
      const p = this.SF(m.x, m.y), tr = this.SF(m.x - m.vx * 0.04, m.y - m.vy * 0.04);
      g.strokeStyle = hexA("#ff8a3c", 0.7); g.lineWidth = Math.max(1, 2 * z);
      g.beginPath(); g.moveTo(tr.x, tr.y); g.lineTo(p.x, p.y); g.stroke();
      g.fillStyle = "#ffd27a"; g.beginPath(); g.arc(p.x, p.y, Math.max(2, 3 * z), 0, TAU); g.fill();
    }
    // torpedoes: unmistakable glowing red drone + long trail
    if (s.empTorpedoes) for (const tp of s.empTorpedoes) {
      const p = this.SF(tp.x, tp.y), tr = this.SF(tp.x - tp.vx * 0.06, tp.y - tp.vy * 0.06);
      const grd = g.createLinearGradient(tr.x, tr.y, p.x, p.y);
      grd.addColorStop(0, "rgba(255,40,60,0)"); grd.addColorStop(1, "rgba(255,80,90,0.85)");
      g.strokeStyle = grd; g.lineWidth = Math.max(2, 4 * z);
      g.beginPath(); g.moveTo(tr.x, tr.y); g.lineTo(p.x, p.y); g.stroke();
      const rr = Math.max(3, tp.r * z);
      const gl = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, rr * 2.2);
      gl.addColorStop(0, "rgba(255,90,96,0.95)"); gl.addColorStop(1, "rgba(255,90,96,0)");
      g.fillStyle = gl; g.beginPath(); g.arc(p.x, p.y, rr * 2.2, 0, TAU); g.fill();
      g.fillStyle = "#ff2b2b"; g.beginPath(); g.arc(p.x, p.y, rr, 0, TAU); g.fill();
      if (ForgeCombat.getLock().targetId === tp.id) this.drawSelectRing(g, p, rr + 6, "#ff8a3c", z);
      g.lineWidth = 1;
    }
  },

  // Combat telegraph for emplacement lock/torps — mid-screen, not over vitals.
  // Also pushes a one-shot crit/radio line when lock starts.
  drawEmpAlert(g) {
    if (HEADLESS) return;
    const s = this.state, C = CONFIG, W = CONFIG.W;
    let locking = null;
    if (s.sites) for (const t of s.sites) {
      const emp = t.emplacement;
      if (emp && !emp.destroyed && emp.locking) { locking = emp; break; }
    }
    const torps = (s.empTorpedoes || []).length;
    if (locking && !s._empLockLatch) {
      s._empLockLatch = true;
      if (this.critNotify)
        this.critNotify("Emplacement locking on — break line of sight!", "#ff3b3b", "traffic");
    }
    if (!locking) s._empLockLatch = false;
    if (!locking && !torps) return;
    const H = CONFIG.H, k = Math.min(W / 390, H / 700);
    let y = H * 0.42;   // clear of top vitals / under the ship band
    g.save(); g.textAlign = "center";
    if (locking) {
      const frac = Math.min(1, locking.lockT / C.empLaserLockMs);
      const pulse = 0.55 + 0.45 * Math.abs(Math.sin(s.t * 12));
      g.fillStyle = "rgba(5,7,13,0.55)"; g.fillRect(W * 0.15, y - 13 * k, W * 0.7, 26 * k);
      g.fillStyle = hexA("#ff3b3b", pulse); g.font = `bold ${12 * k | 0}px monospace`;
      g.fillText("⚠ LOCKED ON — BREAK LOS", W / 2, y);
      g.fillStyle = "#1c2430"; g.fillRect(W / 2 - 70 * k, y + 6 * k, 140 * k, 5 * k);
      g.fillStyle = "#ff2b2b"; g.fillRect(W / 2 - 70 * k, y + 6 * k, 140 * k * frac, 5 * k);
      y += 26 * k;
    }
    if (torps) {
      g.fillStyle = hexA("#ff9a3c", 0.5 + 0.5 * Math.abs(Math.sin(s.t * 8)));
      g.font = `bold ${11 * k | 0}px monospace`;
      g.fillText("◈ " + torps + " TORPEDO" + (torps > 1 ? "ES" : "") + " INBOUND", W / 2, y);
    }
    g.textAlign = "left"; g.restore();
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
    if (t.lootScanned && !t.chestClaimed) { t.respawnIn = null; return; }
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
    t.guardHpMult = (def.hpMult || 1) * (1 + wave * SITE_RESPAWN.hpStep);
    t.guardDmgMult = 1 + wave * SITE_RESPAWN.dmgStep;
    if (t.emplacement) {
      const fresh = this._makeEmplacement(t);
      if (fresh) {
        const m = 1 + wave * SITE_RESPAWN.hpStep;
        fresh.hp.hullMax = Math.round(fresh.hp.hullMax * m);
        fresh.hp.armorMax = Math.round(fresh.hp.armorMax * m);
        fresh.hp.hull = fresh.hp.hullMax;
        fresh.hp.armor = fresh.hp.armorMax;
        fresh.destroyed = false;
        t.emplacement = fresh;
      }
    }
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
  // Loop: kill the garrison (and emplacement), SCAN until the sector returns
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
    if (t.emplacement && !t.emplacement.destroyed) return false;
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
    const t = this._nearUnscannedSite();
    if (!t) return null;
    if (t.scanArmed) {
      const hold = t.scanHold || 3.2;
      return { mode: "scanning", frac: Math.min(1, (t.scanT || 0) / hold) };
    }
    if (this.siteChestReady(t)) return { mode: "ready" };
    return null;
  },

  trySiteScan() {
    const s = this.state;
    if (!s || s.docked || s.dead) return false;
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
    const a = 0.9;
    const off = (t.r || 120) * 0.55;
    const j = {
      key: "junk_crate", r: 18,
      x: pos && typeof pos.x === "number" ? pos.x : t.x + Math.cos(a) * off,
      y: pos && typeof pos.y === "number" ? pos.y : t.y + Math.sin(a) * off,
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

      // 4. composition: 3-5 theme pieces + 2-4 scatter, 1-3 defenders, known keys
      for (const t of s.sites) {
        const def = SITE_DEFS[t.type];
        const themed = t.pieces.filter(p => !p.scatter), scatter = t.pieces.filter(p => p.scatter);
        check(themed.length >= 3 && themed.length <= 5, t.id + " has " + themed.length + " theme pieces");
        check(scatter.length >= 2 && scatter.length <= 4, t.id + " has " + scatter.length + " scatter pieces");
        check(t.guardRecs.length >= 3 && t.guardRecs.length <= 8, t.id + " has " + t.guardRecs.length + " defenders");
        for (const p of themed) check(def.pieceKeys.includes(p.key), t.id + " off-theme piece '" + p.key + "'");
      }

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
      const sc = this.state, site = sc.sites[0], p0 = site.pieces.find(p => !p.scatter);
      const pcx = site.x + p0.dx, pcy = site.y + p0.dy, pr = p0.w * CONFIG.siteCollK;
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

      // 8. base emplacements: RARE, and only on the two guarded themes. Most
      //    guarded sites are just a garrison fleet — a fortified one is the exception.
      this.init();
      const se = this.state;
      const laserSite = se.sites.find(t => t.type === "alien_derelict" && t.emplacement);
      const missileSite = se.sites.find(t => t.type === "shipwreck" && t.emplacement);
      check(laserSite && laserSite.emplacement.weapon === "laser", "some alien_derelict must mount a laser cannon");
      check(missileSite && missileSite.emplacement.weapon === "missile", "some shipwreck must mount a missile battery");
      check(!se.sites.some(t => t.type === "asteroid_cluster" && t.emplacement), "resource clusters must never be armed");
      check(laserSite.emplacement.hp.hullMax > 0 && laserSite.emplacement.hp.armorMax > 0, "emplacement must have an armor+hull pool");

      // rarity: a clear minority of eligible sites, and biased to dangerous space
      const eligible = se.sites.filter(t => CONFIG.empThemeWeapon[t.type]);
      const armed = se.sites.filter(t => t.emplacement);
      const frac = armed.length / Math.max(1, eligible.length);
      check(frac > 0.02 && frac < 0.45,
        "fortified sites must stay a minority of eligible sites, got " +
        (frac * 100).toFixed(0) + "% (" + armed.length + "/" + eligible.length + ")");
      const mean = list => list.reduce((a, t) => a + (t.dangerLevel || 1), 0) / Math.max(1, list.length);
      const dArmed = mean(armed), dPlain = mean(eligible.filter(t => !t.emplacement));
      check(dArmed > dPlain + 0.5,
        "fortification must skew to dangerous wedges (armed avg danger " +
        dArmed.toFixed(2) + " vs plain " + dPlain.toFixed(2) + ")");
      check(!armed.some(t => (t.dangerLevel || 1) <= 1), "danger-1 space must never fortify");

      // clay art: valid key, both looks per weapon in play, and stable across inits
      check(armed.every(t => /^emp_(laser|missile)_[ab]$/.test(t.emplacement.art)),
        "every emplacement must carry a valid clay art key");
      check(armed.every(t => t.emplacement.art.startsWith("emp_" + t.emplacement.weapon)),
        "art key must match the platform's weapon type");
      const looks = new Set(armed.map(t => t.emplacement.art));
      check(looks.size === 4, "both looks of both weapons should appear across the map, got " + [...looks].sort().join(","));
      const artSig = t => armed.slice(0, 8).map(x => x.id + ":" + x.emplacement.art).join("|");
      const sigBefore = artSig();
      this.init();
      const armed2 = this.state.sites.filter(t => t.emplacement);
      check(armed2.slice(0, 8).map(x => x.id + ":" + x.emplacement.art).join("|") === sigBefore,
        "emplacement art must be deterministic across inits (hashed off the region)");

      // line of sight: a chunk on the line blocks; a clear lane doesn't
      const stub = { x: 0, y: 0, pieces: [{ dx: 300, dy: 0, w: 200, scatter: false }] };
      se.obstacles = [];
      check(this._losBlocked(-100, 0, 500, 0, stub) === true, "a chunk on the sightline blocks LoS");
      check(this._losBlocked(-100, 0, -100, 900, stub) === false, "a clear lane is not blocked");

      // charged laser: enters range with clear LoS → begins locking; break LoS → cancel;
      // full charge → beam fires, drops shields to 0, chews armor, goes on cooldown
      this.init();
      const sl = this.state, lst = sl.sites.find(t => t.type === "alien_derelict" && t.emplacement), le = lst.emplacement;
      sl.obstacles = []; sl.aliens = []; sl.atStation = false; sl.dead = false; sl.invuln = 0;
      lst.pieces = lst.pieces.slice(0, 1); lst._avoidCircles = null;   // keep only the (skipped) centrepiece → clear LoS
      sl.x = le.x + 400; sl.y = le.y; sl.vx = sl.vy = 0;
      le.primaryCd = 0; le.locking = false; le.lockT = 0; le.beamT = 0;
      this._updateEmplacements(lst, 1 / 60, 400);
      check(le.locking === true, "laser must begin locking on a clear in-range shot");
      lst.pieces.push({ dx: 200, dy: 0, w: 400, scatter: false }); lst._avoidCircles = null;   // block the line
      this._updateEmplacements(lst, 1 / 60, 400);
      check(le.locking === false, "breaking line of sight must cancel the lock");
      lst.pieces = lst.pieces.slice(0, 1); lst._avoidCircles = null;
      le.primaryCd = 0; le.locking = false; le.lockT = 0; le.torpedoCd = 9e9;
      sl.hp.shield = sl.hp.shieldMax; sl.hp.armor = sl.hp.armorMax;
      let beamed = false;
      for (let k = 0; k < 220 && !beamed; k++) { this._updateEmplacements(lst, 1 / 60, 400); if (le.beamT > 0) beamed = true; }
      check(beamed, "laser must fire a beam after the lock window");
      check(sl.hp.shield === 0, "beam must drop shields to zero");
      check(sl.hp.armor < sl.hp.armorMax, "beam must deal armor damage");
      check(le.primaryCd > 0, "laser must go on cooldown after firing");

      // missile barrage: a clear in-range shot launches a cone volley
      this.init();
      const sm = this.state, mst = sm.sites.find(t => t.type === "shipwreck" && t.emplacement), me = mst.emplacement;
      sm.obstacles = []; sm.empShots = []; sm.dead = false; sm.atStation = false;
      mst.pieces = mst.pieces.slice(0, 1); mst._avoidCircles = null;
      sm.x = me.x + 400; sm.y = me.y; me.primaryCd = 0; me.torpedoCd = 9e9;
      this._updateEmplacements(mst, 1 / 60, 400);
      check(sm.empShots.length >= CONFIG.empMissileCount[0], "missile barrage must launch a volley");
      check(sm.empShots.every(m => m.siteId === mst.id && m.dmg > 0), "each missile is tagged + damaging");

      // torpedo drone: launches, homes toward the player, dies on terrain, is shootable
      this.init();
      const st = this.state, tst = st.sites.find(t => t.type === "alien_derelict" && t.emplacement), te = tst.emplacement;
      st.obstacles = []; st.empTorpedoes = []; st.dead = false; st.atStation = false; st.invuln = 0;
      st.x = te.x + 400; st.y = te.y; te.torpedoCd = 0;
      this._updateEmplacements(tst, 1 / 60, 400);
      check(st.empTorpedoes.length === 1, "emplacement must launch a homing torpedo");
      const tp = st.empTorpedoes[0];
      const angDiff = (a, b) => { let dd = (a - b) % TAU; if (dd > Math.PI) dd -= TAU; if (dd < -Math.PI) dd += TAU; return Math.abs(dd); };
      st.x = te.x; st.y = te.y + 500;   // player now off to the side
      const d1 = angDiff(tp.angle, Math.atan2(st.y - tp.y, st.x - tp.x));
      this._updateEmpProjectiles(1 / 60);
      const d2 = angDiff(tp.angle, Math.atan2(st.y - tp.y, st.x - tp.x));
      check(d2 <= d1 + 1e-6, "torpedo must turn toward the player each frame");
      // destroyed on contact with a heavy body
      st.sites = []; st.obstacles = [{ x: 0, y: 0, r: 300 }]; st.dead = true;
      st.empTorpedoes = [{ kind: "torpedo", id: "tpTerr", siteId: "none", x: 0, y: 0, ox: -9e9, oy: 0, arm2: 1, armed: true,
        angle: 0, vx: 0, vy: 0, dmg: 10, r: 14, life: 5000, hp: { shield: 0, armor: 0, hull: 14, hullMax: 14, res: {} } }];
      this._updateEmpProjectiles(1 / 60);
      check(st.empTorpedoes.length === 0, "a torpedo must be destroyed by a heavy body");
      // shot down (hull to 0)
      st.sites = []; st.obstacles = [];
      st.empTorpedoes = [{ kind: "torpedo", id: "tpShot", siteId: "none", x: 9e9, y: 0, ox: 9e9, oy: 0, arm2: 1, armed: true,
        angle: 0, vx: 0, vy: 0, dmg: 10, r: 14, life: 5000, hp: { shield: 0, armor: 0, hull: 0, hullMax: 14, res: {} } }];
      this._updateEmpProjectiles(1 / 60);
      check(st.empTorpedoes.length === 0, "a torpedo shot to 0 hull is destroyed");

      // destruction pays out (bounty + drops)
      this.init();
      const sd = this.state, dst = sd.sites.find(t => t.emplacement), de = dst.emplacement;
      sd.loot = []; de.hp.hull = 0;
      this._destroyEmplacement(de);
      check(de.destroyed === true, "emplacement must flip to destroyed at 0 hull");
      check(sd.loot.length > 0, "destroying an emplacement must drop loot/credits");
      check(this.emplacementById(de.id) === null, "a destroyed emplacement is no longer a combat target");

      // the last hit may come from anything: the turret dies the same way, once, with its reward
      const warhead = kind => (s, e) => { s.skillShots = [{ kind, x: e.x, y: e.y, target: e, targetId: e.id, dmgShield: 1e6, dmgArmor: 1e6, dmgHull: 1e6, aoe: 280 }]; };
      const last = {
        gun: (s, e) => { ForgeCombat.initCombat({ rng: () => 0.1 }); this.fireAtEmplacement(e, { weapon: { type: "laser", dmgShield: 1e6, dmgArmor: 1e6, dmgHull: 1e6 } }); },
        "late missile": (s, e) => { ForgeCombat.applyDamage({ hp: e.hp }, 1e6, 1e6, 1e6); },
        torpedo: warhead("heavy_torpedo"), "cluster bomb": warhead("cluster_bomb"),
        drone: (s, e) => {
const q = DRONES.tiers[0];
          s.playerFleet.push({ id: 1, tier: 0, role: "escort", state: "follow", x: e.x + 60, y: e.y, vx: 0, vy: 0, wcd: 0, hp: q.maxHp, maxHp: q.maxHp, shield: q.maxShield, maxShield: q.maxShield,
            fuel: q.maxFuel, maxFuel: q.maxFuel, loadout: [{ type: "weapon", dmg: 1e7, fireRate: 1 }] });
          s.scanActiveId = e.id;
        },
      };
      for (const by in last) {
        this.init();
        const s = this.state, t = s.sites.find(t => t.emplacement), e = t.emplacement;
        s.x = e.x + 200; s.y = e.y; s.loot = []; s.playerFleet = []; s.obstacles = []; t.guardRecs.forEach(r => { r.alive = false; }); s.aliens = [];
        last[by](s, e); this.updateFleet(1 / 60); this.updateSkillShots(1 / 60); this.updateSites(1 / 60);
        check(e.destroyed && e.hp.hull === 0, by + ": the turret must be destroyed");
        check(s.loot.filter(L => L.credits === Math.round(600 * dangerLootMult(t.dangerLevel).credits)).length === 1 && s.loot.filter(L => L.item).length >= 2, by + ": its reward, once");
        check(this.siteGarrisonClear(t), by + ": the cache must open");
      }
      ForgeCombat.initCombat();

      // every quest point of every site can be reached: flood the free space from outside the site
      this.init();
      let shut = [];
      for (const t of this.state.sites) {
        const rocks = this._siteAvoidCircles(t), step = 24, n = Math.ceil((t.r + 120) / step), W = 2 * n + 1, at = new Uint8Array(W * W), todo = [0];
        const cell = (x, y) => (Math.round((y - t.y) / step) + n) * W + Math.round((x - t.x) / step) + n;
        for (let i = 0; i < W * W; i++) { const x = t.x + (i % W - n) * step, y = t.y + ((i / W | 0) - n) * step; if (rocks.some(q => Math.hypot(x - q.x, y - q.y) < q.r + CONFIG.shipR)) at[i] = 2; }
        at[0] = 1;
        while (todo.length) { const i = todo.pop(), x = i % W; for (const j of [x ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) if (j >= 0 && j < W * W && !at[j]) { at[j] = 1; todo.push(j); } }
        const points = [{ dx: 0, dy: 0 }].map(nd => this._questNodePos({ siteId: t.id }, nd));
        for (let id = 1; id <= 8; id++) points.push(this._questSiteCachePos({ id, siteId: t.id }));
        for (const p of points) {
          const solid = rocks.some(q => Math.hypot(p.x - q.x, p.y - q.y) < q.r + CONFIG.shipR), c = cell(p.x, p.y);
          if (solid || ![c, c - 1, c + 1, c - W, c + W].some(i => at[i] === 1)) shut.push(t.id);
        }
      }
      check(this.state.sites.length > 300 && !shut.length, "quest points out of reach: " + shut.join());

      // a save of a build that left a turret at 0 hull standing loads it as destroyed
      this.init();
      const stuck = this.state.sites.find(t => t.emplacement), old = JSON.parse(JSON.stringify(this.serializeGame()));
      Object.assign(old.sites.find(r => r.id === stuck.id).emp, { destroyed: false, armor: 0, hull: 0 });
      this.init(); this.applySaveData(old);
      check(this.siteById(stuck.id).emplacement.destroyed, "a turret saved at 0 hull must load as destroyed");

      // save round-trip: emplacement wear + fate persist
      this.init();
      const sv = this.state, vst = sv.sites.find(t => t.emplacement), ve = vst.emplacement;
      ve.hp.hull = ve.hp.hullMax * 0.5; ve.hp.armor = 0;
      const blob = JSON.parse(JSON.stringify(this.serializeGame()));
      this.init(); this.applySaveData(blob);
      const rest = this.siteById(vst.id).emplacement;
      check(Math.abs(rest.hp.hull - ve.hp.hullMax * 0.5) < 1 && rest.hp.armor === 0, "emplacement damage must survive a save round-trip");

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
      const stubSite = { id: "stubSite", x: 0, y: 0, pieces: [{ dx: 0, dy: 0, w: 500, scatter: false }] };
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
      if (ast.emplacement) ast.emplacement.destroyed = true;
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
      this._spawnSiteChest(cst, { x: cst.x + 80, y: cst.y - 40 });
      const blobC = JSON.parse(JSON.stringify(this.serializeGame()));
      this.init(); this.applySaveData(blobC);
      const rst = this.siteById(cst.id);
      check(!!rst && rst.lootScanned && !rst.chestClaimed, "unclaimed cache flag must survive a save");
      const rj = this.state.junk.find(j => j && j.active && j.siteChest && j.siteId === rst.id);
      check(!!rj, "unclaimed chest must respawn on load");
      check(Math.abs(rj.x - (cst.x + 80)) < 1 && Math.abs(rj.y - (cst.y - 40)) < 1,
        "restored chest keeps its world position");

      // 12. site re-arms after a claimed cache, harder each wave, then stops
      this.init();
      const rw = this.state;
      const rsite = rw.sites.find(t => t.type === "asteroid_cluster") || rw.sites[0];
      const n0g = rsite.guardRecs.length;
      rsite.discovered = true;
      rsite.guardRecs.forEach(r => { r.alive = false; r.frac = 0; });
      if (rsite.emplacement) rsite.emplacement.destroyed = true;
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
