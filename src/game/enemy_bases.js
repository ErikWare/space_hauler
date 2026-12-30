/*=== HARNESS:ENEMY_BASES ====================================================*/
// Phase 1 enemy bases: 2–3 permanent hostile stations in distant sectors. Each
// has a faction, spawns a patrol group (1 elite + 2 normals via ForgeFaction)
// on its own 45–90s timer, and can be locked + destroyed with player weapons
// (ForgeCombat.applyDamage path) for a 3–5 Elite-item payout.
SPRITES.define("enemy_base", { w: 200, h: 200, brief: "hostile base, dark red angular station",
  bake(g) {
    const cx = 100, cy = 100, spikes = 8;
    g.save(); g.translate(cx, cy);
    g.fillStyle = "#2a0d12";
    g.beginPath();
    for (let i = 0; i < spikes * 2; i++) {
      const a = i / (spikes * 2) * TAU, r = i % 2 === 0 ? 88 : 46;
      const x = Math.cos(a) * r, y = Math.sin(a) * r;
      if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.closePath(); g.fill();
    g.strokeStyle = "#7a1f28"; g.lineWidth = 3; g.stroke();
    const grd = g.createRadialGradient(-14, -14, 6, 0, 0, 46);
    grd.addColorStop(0, "#8c2833"); grd.addColorStop(0.6, "#571620"); grd.addColorStop(1, "#20080c");
    g.fillStyle = grd;
    g.beginPath();
    for (let i = 0; i < spikes; i++) { const a = i / spikes * TAU + 0.39;
      const x = Math.cos(a) * 46, y = Math.sin(a) * 46;
      if (i === 0) g.moveTo(x, y); else g.lineTo(x, y); }
    g.closePath(); g.fill();
    g.strokeStyle = "#a03040"; g.lineWidth = 2; g.stroke();
    const eye = g.createRadialGradient(0, 0, 1, 0, 0, 18);
    eye.addColorStop(0, "rgba(255,90,96,0.95)"); eye.addColorStop(1, "rgba(255,90,96,0)");
    g.fillStyle = eye; g.beginPath(); g.arc(0, 0, 18, 0, TAU); g.fill();
    g.fillStyle = "#ff5060"; g.beginPath(); g.arc(0, 0, 5, 0, TAU); g.fill();
    g.fillStyle = "#d8404e";
    for (let i = 0; i < spikes; i++) { const a = i / spikes * TAU;
      g.beginPath(); g.arc(Math.cos(a) * 74, Math.sin(a) * 74, 3, 0, TAU); g.fill(); }
    g.restore();
  },
});

Object.assign(GAME, {
  // 2–3 bases at 3500–5500 from origin, ≥1500 from every station and each other.
  makeEnemyBases() {
    const stations = ForgeWorld.getStations(), bases = [];
    const n = CONFIG.enemyBaseMin + ((rnd() * (CONFIG.enemyBaseMax - CONFIG.enemyBaseMin + 1)) | 0);
    for (let i = 0; i < n; i++) {
      let pos = null;
      for (let tries = 0; tries < 300 && !pos; tries++) {
        const a = rnd() * TAU, d = CONFIG.enemyBaseRMin + rnd() * (CONFIG.enemyBaseRMax - CONFIG.enemyBaseRMin);
        const p = { x: Math.cos(a) * d, y: Math.sin(a) * d };
        if (stations.every(st => this.dist(p.x, p.y, st.pos.x, st.pos.y) >= CONFIG.enemyBaseGap) &&
            bases.every(b => this.dist(p.x, p.y, b.x, b.y) >= CONFIG.enemyBaseGap)) pos = p;
      }
      if (!pos) continue;
      const hp = CONFIG.enemyBaseHp;
      bases.push({
        id: "base_" + i, kind: "enemyBase", x: pos.x, y: pos.y, r: CONFIG.enemyBaseR,
        faction: CONFIG.factions[(rnd() * CONFIG.factions.length) | 0],
        hp: { shield: 0, shieldMax: 0, armor: 0, armorMax: 0, hull: hp, hullMax: hp,
              res: { shield: 0, armor: 0, hull: 0 }, _sinceHit: 99 },
        maxHp: hp,
        spawnCooldown: CONFIG.enemyBaseSpawnMin + rnd() * (CONFIG.enemyBaseSpawnMax - CONFIG.enemyBaseSpawnMin),
        spawnTimer: 0, destroyed: false, _ships: [], lost: [],   // lost: when each of its ships fell, clock()
      });
      bases[bases.length - 1].spawnTimer = bases[bases.length - 1].spawnCooldown;
    }
    return bases;
  },

  // Stable 3-layer shell for a wing drone (flat shield/hp pools). Shared across
  // lock, fire, and missile impact so deferred damage still kills the live drone.
  // Once created, the shell is authoritative for combat; flat pools mirror it via
  // _syncDroneFromCombatShell. External edits (regen / fleet DPS) must update BOTH
  // (see _setDronePools) so nothing heals a half-dead shell by accident.
  _droneCombatShell(d) {
    if (!d) return null;
    if (!d._combatHp) {
      d._combatHp = {
        shield: d.shield || 0, shieldMax: d.maxShield || d.shield || 0,
        armor: 0, armorMax: 0,
        hull: d.hp || 0, hullMax: d.maxHp || d.hp || 1,
        res: { shield: 0, armor: 0, hull: 0 }, _sinceHit: 0,
      };
    } else {
      d._combatHp.shieldMax = d.maxShield != null ? d.maxShield : (d._combatHp.shieldMax || 0);
      d._combatHp.hullMax = d.maxHp != null ? d.maxHp : (d._combatHp.hullMax || 1);
    }
    return d._combatHp;
  },

  // Write shell → flat drone pools. Call after fireWeapon / updateProjectiles.
  _syncDroneFromCombatShell(d) {
    if (!d || !d._combatHp) return;
    d.shield = Math.max(0, d._combatHp.shield || 0);
    d.hp = Math.max(0, d._combatHp.hull || 0);
  },

  // Mutate flat pools + shell together (regen, fleet hits, scripted damage).
  _setDronePools(d, shield, hp) {
    if (!d) return;
    if (shield != null) d.shield = Math.max(0, shield);
    if (hp != null) d.hp = Math.max(0, hp);
    if (d._combatHp) {
      if (shield != null) d._combatHp.shield = d.shield;
      if (hp != null) d._combatHp.hull = d.hp;
    }
  },

  // After projectiles resolve (esp. deferred missiles), push shell damage into
  // live P2 wing drones and cull / advance targets when they die.
  syncP2DroneCombatShells() {
    const s = this.state;
    if (s.playMode !== "battle" || !s.battle || !s.battle.p2 || !s.battle.p2.fleet) return;
    for (const d of s.battle.p2.fleet) {
      if (!d || !d._combatHp) continue;
      const wasAlive = (d.hp || 0) > 0;
      this._syncDroneFromCombatShell(d);
      if (wasAlive && (d.hp || 0) <= 0) {
        d.hp = 0;
        if (typeof burst === "function") burst(d.x, d.y, "#ffb45e", 10);
        if (typeof sfx === "function") sfx("boom");
        if (typeof toast === "function") toast("wing drone down", "#ffb45e");
        if (ForgeCombat.getLock().targetId === d.id) ForgeCombat.clearLock();
        if (s.scanActiveId === d.id) {
          s.scanActiveId = null;
          if (this.advanceScanTarget) this.advanceScanTarget();
        }
      }
    }
  },

  wrapP2Drone(d) {
    if (!d || (d.hp || 0) <= 0) return null;
    const hp = this._droneCombatShell(d);
    return {
      id: d.id, kind: "p2drone", _p2drone: true, _drone: d,
      x: d.x, y: d.y, tier: d.tier, r: 10,
      name: "Wing Drone T" + (d.tier || 0),
      hp,
    };
  },

  findCombatTarget(id) {
    if (id == null) return null;
    const s = this.state;
    // Battle duel P2 is a full player-ship combatant (3-layer hp).
    if (s.playMode === "battle" && s.battle && s.battle.p2 && s.battle.p2.id === id
        && !s.battle.p2.dead && s.battle.p2.hp && s.battle.p2.hp.hull > 0)
      return s.battle.p2;
    // P2 wing drones (flat pools, wrapped for fireWeapon)
    if (s.playMode === "battle" && s.battle && s.battle.p2 && s.battle.p2.fleet) {
      const d = s.battle.p2.fleet.find(dr => dr.id === id && (dr.hp || 0) > 0);
      if (d) return this.wrapP2Drone(d);
    }
    // Gunship/carrier hardpoints (Shield Gen / Engines / Weapons).
    if (typeof ForgeFaction !== "undefined" && ForgeFaction.findSubsystemById) {
      const sub = ForgeFaction.findSubsystemById(s.aliens, id);
      if (sub) return sub;
    }
    const alien = s.aliens.find(a => a.id === id && a.state !== "DEAD");
    // Hardpoints-only until crippled: parent hull is not lockable while any
    // subsystem is still alive.
    if (alien) {
      if (typeof ForgeFaction !== "undefined" && ForgeFaction.hullExposed
          && !ForgeFaction.hullExposed(alien))
        return null;
      return alien;
    }
    const civ = (s.npcTraders || []).find(t => t.id === id && !t.dead);
    if (civ) return this.wrapTrader(civ);
    return s.enemyBases.find(b => b.id === id && !b.destroyed)
        || (s.outposts || []).find(o => o.id === id && o.owner !== "player")
        || this.emplacementById(id)                                   // site base emplacement (game/sites.js)
        || (s.empTorpedoes || []).find(tp => tp.id === id)            // shootable inbound torpedo
        || s.rocks.find(r => r.active && r.id === id) || null;
  },
  spawnBasePatrol(b) {   // 1 elite leader + 2 normals, tagged to the base
    const s = this.state;
    const pos = { x: b.x + (rnd() - 0.5) * 300, y: b.y + (rnd() - 0.5) * 300 };
    const dl = getDangerLevel(b.x, b.y);   // patrol strength follows local SEC
    const grp = ForgeFaction.generateGroup(b.faction, pos,
      { rng: rnd, leaderTier: "elite", followerCount: 2, packRole: "escort", danger: dl });
    for (const a of [grp.leader, ...grp.followers]) {
      a._baseId = b.id; a.home = { kind: "base", x: a.x, y: a.y };
      b._ships.push(a); s.aliens.push(applyDangerToShip(a, dl));
    }
    return grp;
  },
  updateEnemyBases(dt) {
    const s = this.state;
    for (const b of s.enemyBases) {
      if (b.destroyed) continue;
      if (b.hp.hull <= 0) { this.onEnemyBaseDestroyed(b); continue; }
      const now = this.clock();
      b._ships = b._ships.filter(a => { if (a.state !== "DEAD" && a.hp.hull > 0) return true; b.lost.push(now); return false; });
      b.lost = b.lost.filter(t => now - t < CONFIG.home.base.dead);
      b.spawnTimer -= dt;
      if (b.spawnTimer <= 0) {
        b.spawnTimer = b.spawnCooldown;
        if (b._ships.length + b.lost.length <= CONFIG.enemyBasePatrolCap - 3) this.spawnBasePatrol(b);   // a lost ship is not replaced at once
      }
    }
  },
  onEnemyBaseDestroyed(b) {
    if (b.destroyed) return;
    b.destroyed = true; b.hp.hull = 0;
    const s = this.state;
    burst(b.x, b.y, "#ff5060", 30); burst(b.x, b.y, "#ffd27a", 20); burst(b.x, b.y, "#ffffff", 12);
    sfx("boom");
    toast("ENEMY BASE DESTROYED", "#ffb020");
    const pool = Object.keys(ForgeItemSystem.DB.bases);
    const n = CONFIG.enemyBaseDropMin + ((rnd() * (CONFIG.enemyBaseDropMax - CONFIG.enemyBaseDropMin + 1)) | 0);
    for (let k = 0; k < n; k++) {
      const it = ForgeItemSystem.generateItem(pool[(rnd() * pool.length) | 0], "elite", { rng: rnd });
      s.loot.push({ x: b.x + (rnd() - 0.5) * 80, y: b.y + (rnd() - 0.5) * 80,
                    vx: (rnd() - 0.5) * 30, vy: (rnd() - 0.5) * 30, item: it, t: 0 });
    }
    if (ForgeCombat.getLock().targetId === b.id) ForgeCombat.clearLock();
  },

  // ---- drawing (world sprite via the pitched S(); called from the depth-sorted pass) ----
  drawEnemyBase(g, b, pt, z) {
    const s = this.state, P = CONFIG.pitch, model = PLACES.draw(g, b, pt.x, pt.y);
    if (b.destroyed) {   // burnt-out wreck: dim, no ring, no bar
      if (model) return;
      g.globalAlpha = 0.35;
      SPRITES.draw(g, "enemy_base", pt.x, pt.y, b.r * 2.4 / 200 * z, 0.4);
      g.globalAlpha = 1;
      return;
    }
    const fcol = (ForgeFaction.FACTIONS[b.faction] || {}).color || "#ff5060";
    if (!model || b.r * 2.4 * z < PLACES.LAMPS) {   // whose it is; close up the model's lamps say so
      g.strokeStyle = hexA(fcol, Math.min(0.8, 0.35 + Math.sin(s.t * 2.5) * 0.15));
      g.lineWidth = Math.max(1, 2.5 * z);
      if (g.setLineDash) g.setLineDash([8 * z, 6 * z]);
      g.beginPath(); g.ellipse(pt.x, pt.y, b.r * 1.7 * z, b.r * 1.7 * z * P, 0, 0, TAU); g.stroke();
      if (g.setLineDash) g.setLineDash([]);
    }
    if (!model) SPRITES.draw(g, "enemy_base", pt.x, pt.y, b.r * 2.4 / 200 * z, s.t * 0.05);
    if (ForgeCombat.getLock().targetId === b.id)
      this.drawSelectRing(g, pt, (b.r + 10) * z, "#ff8a3c", z);
    if (z > 0.35) {   // HP bar + tag, visible when zoomed in
      const bw = Math.max(30, b.r * 1.6 * z), by = pt.y - b.r * 1.3 * z - 10;
      g.fillStyle = "#1c2430"; g.fillRect(pt.x - bw / 2, by, bw, 4);
      g.fillStyle = "#ff5060"; g.fillRect(pt.x - bw / 2, by, bw * Math.max(0, b.hp.hull / b.hp.hullMax), 4);
      g.font = `bold ${Math.max(8, 10 * z) | 0}px monospace`; g.textAlign = "center";
      g.fillStyle = fcol; g.fillText("⛔ " + b.faction.toUpperCase() + " BASE", pt.x, by - 4);
      g.textAlign = "left";
    }
  },

  // Red hostile triangles on the minimap disc. ForgeHUD owns the minimap render
  // (module untouched), so this overlays the same disc geometry after drawHUD.
  drawEnemyBasesMinimap(g) {
    if (HEADLESS) return;
    const s = this.state, k = Math.min(CONFIG.W / 390, CONFIG.H / 700);
    const R = 44 * k, cx = CONFIG.W - 58 * k, cy = 118 * k;
    const range = (s.derived && s.derived.scanRange) || 1000, kMap = R / range;
    g.save(); g.beginPath(); g.arc(cx, cy, R, 0, TAU); g.clip();
    for (const b of s.enemyBases) {
      if (b.destroyed) continue;
      const dx = (b.x - s.x) * kMap, dy = (b.y - s.y) * kMap;
      if (dx * dx + dy * dy > (R - 4 * k) * (R - 4 * k)) continue;   // hostile signal only in scan range
      const px = cx + dx, py = cy + dy, t = 4 * k;
      g.fillStyle = "#ff5060";
      g.beginPath(); g.moveTo(px, py - t); g.lineTo(px + t, py + t); g.lineTo(px - t, py + t);
      g.closePath(); g.fill();
    }
    g.restore();
  },
});
