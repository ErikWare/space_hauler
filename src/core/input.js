/*=== HARNESS:INPUT ==========================================================*/
// Pointer/keyboard → game intent. The `input` object (config.js) is the shared
// mailbox the DOM handlers (main.js boot) fill; these helpers turn a screen
// point into a thrust vector or resolve a tap to a lock-on / tow target.
Object.assign(GAME, {
  // convert a held screen point into a normalized thrust direction from the
  // ship's on-screen position (undo the pitch on y so aim feels world-true).
  aimVector(px, py) {
    const shipS = this.S(this.state.x, this.state.y);
    const dx = px - shipS.x, dy = (py - shipS.y) / CONFIG.pitch;
    const L = Math.hypot(dx, dy);
    return L > 6 ? { ax: dx / L, ay: dy / L } : { ax: 0, ay: 0 };
  },

  // screen tap → nearest grabbable body (rock or junk) in tractor range that
  // isn't already towed. Returns { arr, i } or null.
  pickGrabbableAt(sx, sy) {
    const s = this.state, range = s.derived.tractorRange, z = s.cam.zoom;
    let best = null, bd = CONFIG.tapPickR;
    const test = (arr, i, body, worldR) => {
      if (this.shipTo(body) > range && !this.isTowed(arr, i)) return;
      const p = this.S(body.x, body.y), d = Math.hypot(p.x - sx, p.y - sy);
      const hitR = Math.max(CONFIG.tapPickR, worldR * z);
      if (d < hitR && d < bd + worldR * z) { bd = d; best = { arr, i }; }
    };
    for (let i = 0; i < s.rocks.length; i++) test("rocks", i, s.rocks[i], s.rocks[i].size * 20);
    for (let i = 0; i < s.junk.length; i++) test("junk", i, s.junk[i], s.junk[i].r);
    return best;
  },

  // screen tap → nearest living combat target (alien or enemy base) in scan range.
  // Aliens use the FLAT projection (SF) matching ForgeFaction.drawAlienShip; enemy
  // bases use the pitched S() matching their depth-sorted world sprite.
  pickAlienAt(sx, sy) {
    const s = this.state, z = s.cam.zoom, scan = s.derived.scanRange;
    let best = null, bd = CONFIG.tapPickR;
    // Battle P2 pilot (flat SF like aliens)
    if (s.playMode === "battle" && s.battle && s.battle.p2 && !s.battle.p2.dead
        && s.battle.p2.hp && s.battle.p2.hp.hull > 0) {
      const p2 = s.battle.p2;
      if (this.dist(s.x, s.y, p2.x, p2.y) <= scan * 1.35) {
        const p = this.SF(p2.x, p2.y), dd = Math.hypot(p.x - sx, p.y - sy);
        const r = (p2.r || CONFIG.shipR || 16) * z, hitR = Math.max(CONFIG.tapPickR, r);
        if (dd < hitR && dd < bd + r) { bd = dd; best = p2; }
      }
      if (p2.fleet) for (const dr of p2.fleet) {
        if ((dr.hp || 0) <= 0) continue;
        if (this.dist(s.x, s.y, dr.x, dr.y) > scan * 1.35) continue;
        const p = this.SF(dr.x, dr.y), dd = Math.hypot(p.x - sx, p.y - sy);
        // Generous hit pad — drones are small and need to be easy to lock mid-fight
        const r = 16 * z, hitR = Math.max(CONFIG.tapPickR * 1.15, r);
        if (dd < hitR && dd < bd + r) {
          bd = dd;
          best = (this.wrapP2Drone && this.wrapP2Drone(dr)) || {
            id: dr.id, kind: "p2drone", _p2drone: true, _drone: dr,
            x: dr.x, y: dr.y, tier: dr.tier, r: 10,
          };
        }
      }
    }
    for (const al of s.aliens) {
      if (al.state === "DEAD") continue;
      if (this.dist(s.x, s.y, al.x, al.y) > scan) continue;
      // Prefer hardpoints on gunships/carriers until the hull is exposed.
      const exposed = !(typeof ForgeFaction !== "undefined" && ForgeFaction.hullExposed)
        || ForgeFaction.hullExposed(al);
      if (!exposed && al.subsystems) {
        if (typeof ForgeFaction !== "undefined" && ForgeFaction.syncSubsystems)
          ForgeFaction.syncSubsystems(al);
        for (const sub of al.subsystems) {
          if (!sub || sub.dead || !sub.hp || sub.hp.hull <= 0) continue;
          const sp = this.SF(sub.x, sub.y), sdd = Math.hypot(sp.x - sx, sp.y - sy);
          const sr = Math.max(CONFIG.tapPickR * 1.1, (sub.r || 12) * z * 1.35);
          if (sdd < sr && sdd < bd + sr) { bd = sdd; best = sub; }
        }
        continue; // hull not lockable yet
      }
      const p = this.SF(al.x, al.y), dd = Math.hypot(p.x - sx, p.y - sy);
      const sprW = this.enemySpriteW ? this.enemySpriteW(al.shipClass) : 3.5;
      const r = (al.r || 15) * sprW * 0.45 * z, hitR = Math.max(CONFIG.tapPickR, r);
      if (dd < hitR && dd < bd + r) { bd = dd; best = al; }
    }
    for (const b of s.enemyBases) {
      if (b.destroyed) continue;
      if (this.dist(s.x, s.y, b.x, b.y) > scan) continue;
      const p = this.S(b.x, b.y), dd = Math.hypot(p.x - sx, p.y - sy);
      const r = (b.r || 55) * z, hitR = Math.max(CONFIG.tapPickR, r);
      if (dd < hitR && dd < bd + r) { bd = dd; best = b; }
    }
    // enemy-faction outposts are lockable structures (pitched S(), like bases)
    for (const o of (s.outposts || [])) {
      if (!o.discovered || o.owner === "player") continue;
      if (this.dist(s.x, s.y, o.x, o.y) > scan) continue;
      const p = this.S(o.x, o.y), dd = Math.hypot(p.x - sx, p.y - sy);
      const r = 34 * z, hitR = Math.max(CONFIG.tapPickR, r);
      if (dd < hitR && dd < bd + r) { bd = dd; best = o; }
    }
    // site base emplacements are lockable structures too (pitched S(), like bases)
    for (const t of (s.sites || [])) {
      const emp = t.emplacement;
      if (!emp || emp.destroyed) continue;
      if (this.dist(s.x, s.y, emp.x, emp.y) > scan) continue;
      const p = this.S(emp.x, emp.y), dd = Math.hypot(p.x - sx, p.y - sy);
      const r = 30 * z, hitR = Math.max(CONFIG.tapPickR, r);
      if (dd < hitR && dd < bd + r) { bd = dd; best = emp; }
    }
    // inbound torpedo drones are shootable (flat SF(), like aliens)
    for (const tp of (s.empTorpedoes || [])) {
      if (this.dist(s.x, s.y, tp.x, tp.y) > scan) continue;
      const p = this.SF(tp.x, tp.y), dd = Math.hypot(p.x - sx, p.y - sy);
      const r = (tp.r + 6) * z, hitR = Math.max(CONFIG.tapPickR, r);
      if (dd < hitR && dd < bd + r) { bd = dd; best = tp; }
    }
    return best;
  },

  pickRockAt(sx, sy) {
    const s = this.state, z = s.cam.zoom, scan = s.derived.scanRange;
    let best = null, bd = CONFIG.tapPickR;
    for (let i = 0; i < s.rocks.length; i++) {
      const r = s.rocks[i];
      if (this.dist(s.x, s.y, r.x, r.y) > scan) continue;
      const p = this.S(r.x, r.y), dd = Math.hypot(p.x - sx, p.y - sy);
      const rr = r.size * 20 * z, hitR = Math.max(CONFIG.tapPickR, rr);
      if (dd < hitR && dd < bd + rr) { bd = dd; best = i; }
    }
    return best;
  },

  resolveTap(sx, sy) {
    const s = this.state;
    if (this.hitHailTalk && this.hitHailTalk(sx, sy)) return "hail";
    // docked at an owned outpost: tapping the platform stations a guard drone
    const op = this.pickOutpostAt(sx, sy);
    if (op && op.owner === "player") { this.buyOutpostDrone(op); return "outpost"; }
    if (!s.tows.length) {
      if (s.hailMode && this.hailTarget) {
        const named = this.pickHailShipAt && this.pickHailShipAt(sx, sy);
        if (named) { this.hailTarget(named); return "hail"; }
        const trH = this.pickTraderAt(sx, sy);
        if (trH) { this.hailTarget(trH); return "hail"; }
        const alH = this.pickAlienAt(sx, sy);
        if (alH && alH.kind === "trader") { this.hailTarget(alH._trader || alH); return "hail"; }
      }
      const namedA = this.pickHailShipAt && this.pickHailShipAt(sx, sy);
      if (namedA && s.hailMode) { this.hailTarget(namedA); return "hail"; }
      const al = this.pickAlienAt(sx, sy);
      if (al) { this.lockAlien(al); return "lock"; }
      const tr = this.pickTraderAt(sx, sy);
      if (tr) {
        if (s.pirateTargetId === tr.id && ForgeCombat.getLock().targetId === tr.id) {
          s.pirateTargetId = null; ForgeCombat.clearLock();
          toast("piracy called off"); sfx("drop");
        } else this.lockTrader(tr);
        return "pirate";
      }
    }
    const hit = this.pickGrabbableAt(sx, sy);
    if (hit) { this.toggleGrabAt(hit.arr, hit.i); return "tow"; }
    const ri = this.pickRockAt(sx, sy);
    if (ri != null) { this.lockRock(ri); return "lock"; }
    return "none";
  },
});
