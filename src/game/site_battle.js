// site_battle.js — the fights of site_fight.js in the game: which site has one, what the ship's weapons do to it and it to the
// ship, its guards, its reward, the camera and the pictures of site_view.js.
//
//   t.fight                       // what stands at site t, game/sites.js seeds, saves and re-arms it; t.fight.armed: with turrets, so there is a fight
//   s.liveSites                   // the sites near the ship; only these are stepped, drawn and shot at
//   GAME.siteStands(t)            // the turrets of site t still hold it
//   GAME.siteTarget(t, q)         // part or missile q of t.fight as a combat target, see SiteTarget; siteTargetById(id) finds one
//   GAME.gunReach(w, target)      // how far weapon w reaches at this target
//
// A target of a site takes damage only through its takeDamage, which ForgeCombat.applyDamage calls: guns, missiles, torpedoes, bombs
// and drones. Shield, lids and rock are asked before a shot is spent (stop), so nobody burns fuel on what cannot be hurt.
const SITE_EYE = { from: 1500, full: 950, wide: 630, tall: 1120 };   // the camera eases out between these distances until a site of wide x tall fits

class SiteTarget {
  constructor(t, q) {
    this.id = t.id + ":" + q.id; this.kind = "sitePart"; this.siteId = t.id; this.site = t; this.part = q; this.r = q.r; this.vx = this.vy = 0;
    this.name = (q.kind === "missile" ? SITE_FIGHT.missile : SITE_FIGHT.kinds[q.kind]).name; this.jam = { emp: 0, web: 0, slow: 0, neut: 0, drain: 0 };
    this.hp = { shield: 0, shieldMax: 0, res: { shield: 0, armor: 0, hull: 0 }, _sinceHit: 99, get armor() { return q.armour || 0; }, set armor(v) { t.fight.hurt(q.id, this.armor - v); }, get armorMax() { return q.armourMax || 0; }, get hull() { return q.hull != null ? q.hull : Math.max(0, q.hp); }, get hullMax() { return q.hullMax || SITE_FIGHT.missile.hp; } };
    // The same target where it is seen: shots, blasts and their numbers are drawn on the flat plane (GAME.SF), a part stands on its rock on the tilted one.
    this.flat = Object.create(this, { y: { get: () => { const c = GAME.state.cam; return c.y + (q.y - c.y) * CONFIG.pitch - (t.view && q.kind !== "missile" ? t.view.lift(q) / c.zoom + 14 : 0); } } });
  }
  get x() { return this.part.x; }
  get y() { return this.part.y; }
  // Damage typed per layer: armour takes dA, what is left of the shot goes on as dH.
  takeDamage(dS, dA, dH) {
    const a = this.hp.armor, f = this.site.fight, hit = f.hurt(this.part.id, a <= 0 ? dH : dA <= a ? dA : a + dH * (1 - a / dA));
    if (hit.dealt && this.site.view) this.site.view.spark(this.part, null);
    GAME._provokeSite(this.site);
  }
  // Why a shot from (x, y) would do nothing now, in words, or null.
  stop(x, y) { const q = this.part; if (q.guarded) return q.guarded === "lids" ? "SHUT" : "SHIELDED"; return this.site.fight.block(x, y, q.x, q.y, q.on == null ? [] : [q.on]) < 1 ? "ROCK IN THE WAY" : null; }
  // The ship's modules on a turret: EMP stops it, a web and a neutralizer slow it down.
  get _empT() { return this.jam.emp; } set _empT(v) { this.jam.emp = v; }
  get _webT() { return this.jam.web; } set _webT(v) { this.jam.web = v; }
  get _webSlow() { return this.jam.slow; } set _webSlow(v) { this.jam.slow = v; }
  get _neutT() { return this.jam.neut; } set _neutT(v) { this.jam.neut = v; }
  get _neutDrain() { return this.jam.drain; } set _neutDrain(v) { this.jam.drain = v; }
  tick(dt) { const j = this.jam; j.emp = Math.max(0, j.emp - dt); j.web = Math.max(0, j.web - dt); j.neut = Math.max(0, j.neut - dt); this.part.pace = j.emp > 0 ? 0 : (j.web > 0 ? 1 - Math.min(0.75, j.slow) : 1) / (j.neut > 0 ? 1 + j.drain : 1); }
}

Object.assign(GAME, {
  // ---- which site has guns ----------------------------------------------------
  // What stands at a site. saved: what fight.saved() gave; cleared: it is over.
  _makeFight(t, { saved = null, cleared = false } = {}) {
    const dl = clamp(Math.round(t.dangerLevel || 1), 1, 9), h = this._siteHash(t.regionId);
    return SiteFight.create(SiteFight.plan(t.type, dl, h, this._siteGuns(t, dl, h)), { x: t.x, y: t.y, tough: 1 + (t.clearWave | 0) * SITE_RESPAWN.hpStep, cleared, done: t.secret, ...saved });
  },
  // The strongest row of SITE_ARMS a site may take, 0: none. Bits 11-20 of the region hash decide, so it is the same in every init (the
  // type owns the low bits). t.guns: a site a player has fought at keeps what it had there, see _loadSiteFight.
  _siteGuns(t, dl, h) { return t.guns != null ? t.guns : this._siteAmongFirst(t, dl, h) || ((h >>> 11) & 1023) / 1023 < SITE_ARMED[dl] ? dl : 0; },
  _siteAmongFirst(t, dl, h) { return !!CONFIG.empThemeWeapon[t.type] && ((h >>> 11) & 1023) / 1023 < CONFIG.empChanceByDanger[dl]; },
  siteStands(t) { return t.fight.phase !== "cleared"; },
  siteIsFortress(t) { return t.fight.parts.some(q => q.kind === "core"); },
  _keptSiteFight(t) { return { guns: t.guns != null ? t.guns : t.fight.armed ? t.dangerLevel : null, emp: t.fight.armed ? { destroyed: !this.siteStands(t), ...t.fight.saved() } : null }; },
  // What a save says of the turrets, after the rest of the site is read. Before 1.1 a site had one turret with armor and hull: it is cleared
  // when that was down (0 hull too) or its cache is found. guns is new: a record without it is of a build with fewer guns.
  _loadSiteFight(t, { guns, emp }) {
    if (!t.fight.armed) return; const looted = t.lootScanned || t.chestClaimed, make = () => { t.fight = this._makeFight(t, emp ? { saved: emp, cleared: !!emp.destroyed || looted || !emp.broken && !(+emp.hull > 0) } : {}); };
    if (guns != null) t.guns = guns;
    else if (!emp) { if (looted || t.clearWave > 0 || !t.guardRecs.some(r => r.alive)) t.guns = 0; }   // it had no guns when it was taken, so it never gets them
    else if (t.dangerLevel > 6 && !this._siteAmongFirst(t, t.dangerLevel, this._siteHash(t.regionId))) {   // two turrets then: they stay where a player has hurt them, all others are fortresses now
      t.guns = 6; make(); if (t.clearWave > 0 || t.fight.parts.some((p, i) => !t.fight.plan.parts[i].fallen && (p.dead || p.armour + p.hull < p.armourMax + p.hullMax))) return; t.guns = null;
    }
    make();
  },

  // ---- targets ---------------------------------------------------------------
  siteTarget(t, q) { return q.target || (q.target = new SiteTarget(t, q)); },
  siteTargetById(id) {
    for (const t of this.state.liveSites) for (const q of t.fight.phase === "fight" ? t.fight.targets() : []) { const g = this.siteTarget(t, q); if (g.id === id) return g; }
    return null;
  },
  pickSiteTargetAt(sx, sy, range) {
    const s = this.state, z = s.cam.zoom; let best = null, bd = 1e9;
    for (const t of s.liveSites) if (t.fight.phase === "fight") for (const q of t.fight.targets()) {
      if (this.dist(s.x, s.y, q.x, q.y) > range) continue;
      const p = t.view ? t.view.heart(q) : this.S(q.x, q.y), d = Math.hypot(p.x - sx, p.y - sy);
      if (d < Math.max(CONFIG.tapPickR, q.r * z * 1.25) && d < bd) { bd = d; best = { target: this.siteTarget(t, q), d }; }
    }
    return best;
  },
  // All that a blast can touch, where it is seen.
  blastTargets() { const s = this.state, out = s.aliens.slice(); for (const t of s.liveSites) if (t.fight.phase === "fight") for (const q of t.fight.parts) if (!q.dead && !q.guarded) out.push(this.siteTarget(t, q).flat); return out; },
  gunReach(w, target) {
    const far = (w.weapon.range || 800) * (1 + (this.state.derived.weaponRange || 0) / 100) * this.wpnRangeMult(w.weapon.type), R = SITE_FIGHT.reach;
    return target && target.takeDamage && target.part.kind !== "missile" ? clamp(far * R.share, R.min, R.max) : far;
  },
  // Rock of a site between two points? Guards and the ship's guns ask it for shots at each other.
  siteRockBetween(x0, y0, x1, y1) { return this.state.liveSites.some(t => t.fight.block(x0, y0, x1, y1) < 1); },
  // May the ship's guns and skills go for this target now? If not, the sign on it says why.
  siteShotClear(target) {
    const s = this.state, stop = target.takeDamage ? target.stop(s.x, s.y) : s.liveSites.length && this.siteRockBetween(s.x, s.y, target.x, target.y) ? "ROCK IN THE WAY" : null;
    if (stop) { if (s.siteBlock[0] !== stop) toast(stop, "#c9d3e0", 1); s.siteBlock = [stop, s.t + 0.5]; }
    return !stop;
  },

  // ---- time --------------------------------------------------------------------
  _updateSiteFight(t, dt) {
    const s = this.state, f = t.fight, ship = s.dead || s.atStation || s.docked ? null : { x: s.x, y: s.y, vx: s.vx, vy: s.vy, r: CONFIG.shipR };
    for (const q of f.targets()) if (q.target) q.target.tick(dt);
    f.guards = t._ships.reduce((n, a) => n + (a.hp.hull > 0 && a.state !== "DEAD"), 0);
    f.crewed = t.guardRecs.length;
    this._hearSite(t, f.events.splice(0), ship);            // what the ship's guns did since the last step
    const c = s.cam, z = c.zoom, H = z * CONFIG.pitch;      // a turret the player cannot see holds its fire: the margins are bars and buttons
    f.step(dt, t.provoked || !this.quiet(t) ? ship : null, { x0: c.x + (8 - CONFIG.W / 2) / z, x1: c.x + (CONFIG.W / 2 - 8) / z, y0: c.y + (70 - CONFIG.H / 2) / H, y1: c.y + (CONFIG.H / 2 - 40) / H });
    this._hearSite(t, f.events.splice(0), ship);
    if (t.view) t.view.step(dt, ship);
    // The lock goes on: from a missile back to the part before it, from a broken part to the next one.
    const lock = ForgeCombat.getLock().targetId, was = t.lockWas; t.lockWas = null;
    if (was && lock !== was && f.phase === "fight" && ship && !this.siteTargetById(was)) { const back = f.find(t.focus), q = back && !back.guarded ? back : f.next(ship); if (q) this.selectScanTarget(this.siteTarget(t, q).id, { quiet: true }); }
    const now = this.siteTargetById(ForgeCombat.getLock().targetId); if (now && now.site === t) { t.lockWas = now.id; if (now.part.kind !== "missile") t.focus = now.part.id; }
  },
  _hearSite(t, events, ship) {
    const s = this.state;
    for (const e of events) {
      if (t.view) t.view.hear(e, ship);
      if (e.type === "hit") this._siteHit(e);
      else if (e.type === "warn" || e.type === "fire") this._provokeSite(t);
      else if (e.type === "spawn") this._hatchSiteGuard(t, e.x, e.y);
      else if ((e.type === "shieldDown" || e.type === "open") && s.scanList && s.scanList.length) { const g = this.siteTarget(t, e.part); if (!s.scanList.some(c => c.id === g.id)) s.scanList.push(this._scanContactFromEntity(g, t.regionId)); }
      else if (e.type === "cleared") this._siteFallen(t, e.x, e.y);
    }
  },
  // The light gun hurts like the guns of a ship; missiles, beams and flak like a ram, but no hit shields from the next one.
  _siteHit(e) {
    const s = this.state; if (s.dead || s.invuln > CONFIG.invulnT) return;   // longer than after a hit: just respawned
    if (e.what !== "gun") { this.damageShip(e.dmg); return; }
    ForgeCombat.applyDamage(s, e.dmg, e.dmg, e.dmg); s.shieldFlash = Math.max(s.shieldFlash || 0, 0.2); s.flash = Math.max(s.flash || 0, CONFIG.flashT * 0.25); burst(s.x, s.y, s.hp.shield > 0 ? "#7df9ff" : "#ffb020", 3);
  },
  // The turrets are down: gold and a find, the reward for clearing a defended site (CONFIG.loot).
  _siteFallen(t, x, y) {
    const s = this.state, dl = t.dangerLevel || getDangerLevel(x, y), near = r => ({ x: x + (rnd() - 0.5) * r, y: y + (rnd() - 0.5) * r, vx: (rnd() - 0.5) * 24, vy: (rnd() - 0.5) * 24, t: 0 }), pool = Object.keys(ForgeItemSystem.DB.bases), cache = CONFIG.loot.site;
    AUDIO.play("explosion"); toast("★ SITE DEFENCES DESTROYED", "#ffb020");
    s.loot.push({ ...near(40), credits: Math.round(cache.gold * dangerLootMult(dl).credits) });
    for (let k = 0; k < cache.finds; k++) s.loot.push({ ...near(60), item: this.rollFind(dl, { base: pool[(rnd() * pool.length) | 0], good: true }) });
    this.placeTaken(this.siteIsFortress(t) ? "fortress" : "site", x, y); this._provokeSite(t);
  },
  // A hive sends a guard: the first of the garrison that has died flies again.
  _hatchSiteGuard(t, x, y, chase) {
    const i = t.streamed ? t.guardRecs.findIndex((r, k) => !r.alive && !t._ships.some(a => a._guardIdx === k && a.hp.hull > 0)) : -1; if (i < 0) return;
    t.guardRecs[i] = { frac: 1, alive: true }; t._ships = t._ships.filter(a => a._guardIdx !== i);
    const ship = this._siteGuardShip(t, i, chase); ship.x = x; ship.y = y; this.state.aliens.push(ship); t._ships.push(ship); ForgeFaction.activateGroup(ship, this.state.aliens);
  },
  // ---- camera: eases out near a site until it fits, answers { zoom: times the player's zoom, x: where to look } ----
  siteEye() {
    const s = this.state, W = CONFIG.W, H = CONFIG.H; let eye = null;
    for (const t of s.liveSites) {
      const d = this.dist(s.x, s.y, t.x, t.y), u = clamp((SITE_EYE.from - d) / (SITE_EYE.from - SITE_EYE.full), 0, 1), k = u * u * (3 - 2 * u); if (k <= 0 || eye && eye.k > k) continue;
      const fit = Math.min(1, W / SITE_EYE.wide, H / CONFIG.pitch / SITE_EYE.tall), zoom = 1 + (fit - 1) * k, room = Math.max(0, (W / 2 - 100) / (zoom * s.cam.tz));   // px between the ship and the edge, so that there is somewhere to tap when it leaves
      eye = { k, zoom, x: s.x + clamp(t.x - s.x, -room, room) * k };
    }
    return eye;
  },

  // ---- pictures ------------------------------------------------------------------
  // Models that will be needed soon, for the builder in world/rendering.js.
  siteModels() { const ids = new Set(); for (const t of this.state.liveSites) if (t.view) for (const id of t.view.built ? SiteRig.names(t.view.ids) : t.view.ids) ids.add(id); for (const o of this._surveyMarks()) ids.add(o.model); return ids; },
  // The models of one site take most of a second to make, and the ship is there sooner: those of the nearest site, however far, come after all that is near.
  nextSiteModels() { const s = this.state; let best = null, d = Infinity; for (const t of s.sites) { const q = this.dist(s.x, s.y, t.x, t.y); if (q < d) { d = q; best = t; } } return best ? SiteView.models(best.fight) : []; },
  buildSites(ms) { return this.state.liveSites.some(t => t.view && !t.view.built && !t.view.build(ms)); },
  // The bodies of a survey job that are near: single models of the sites (quests.js).
  _surveyMarks() { const s = this.state; return (s.tutorObjectives || []).filter(o => !o.done && this.dist(s.x, s.y, o.x, o.y) < 3200); },
  // Once per frame, before anything is drawn.
  siteFrame(dpr) {
    const s = this.state, c = s.cam;
    for (const t of s.sites) if (t.view && !s.liveSites.includes(t)) { t.view.rest(); t.view = null; }
    for (const t of s.liveSites) {
      const near = this.dist(s.x, s.y, t.x, t.y) < 3200; if (near && !t.view) t.view = SiteView.create(t.fight); if (!t.view) continue;
      const v = t.view; v.glow = this.isNewFind(t) ? NEW_FIND.lamps : 1; v.look(c, CONFIG.W, CONFIG.H); if (v.kick > 0) s.camKick = Math.max(s.camKick || 0, v.kick * 0.6);
      if (!v.built || !near) continue; if (!v.drawn) { v.drawn = true; if (!PLACES.busy()) StationRig.release(); } v.render(dpr);
    }
    const marks = this._surveyMarks().filter(o => o.pic || StationRig.ready(o.model)); if (!marks.length) return;
    for (const o of marks) if (!o.pic) o.pic = SiteRig.create(o.model, { heading: o.rot, size: o.r * 1.5 / SiteRig.MODELS[o.model].width });
    SiteRig.render(marks.map(o => o.pic), c.zoom, dpr);
  },
  _sitePilot() { const s = this.state; return s.dead ? null : s; },
  drawSiteUnder(g, t) {
    if (t.view) t.view.built ? t.view.under(g, this._sitePilot()) : t.view.plain(g, this._sitePilot());
  },
  drawSiteOver(g) {
    const s = this.state, lock = ForgeCombat.getLock(), aim = this.siteTargetById(lock.targetId);
    for (const t of s.liveSites) if (t.view && this.dist(s.x, s.y, t.x, t.y) < SITE_EYE.from * 1.2) {   // further off its marks would point at nothing in sight
      const mine = aim && aim.site === t ? aim : null, guns = mine ? this.activeWeaponSlots() : [], far = guns.length > 0 && guns.every(q => this.gunReach(q.item, aim) < this.dist(s.x, s.y, aim.x, aim.y)), block = s.siteBlock[1] > s.t ? s.siteBlock[0] : far ? "OUT OF RANGE" : "";
      t.view.over(g, this._sitePilot(), { lock: mine && mine.part, locked: lock.status === "locked", block });
    }
  },
  // What to do now, in one line over the buttons.
  drawSiteLine(g) {
    const s = this.state; for (const t of s.liveSites) if (t.view && this.dist(s.x, s.y, t.x, t.y) < SITE_EYE.full * 1.2) { const line = t.view.line(this._sitePilot()); if (line) { SiteView.lines(g, line, CONFIG.W / 2, (this.activeQuest() ? ForgeHUD.bottomCluster().quest.y : ForgeHUD.bottomCluster().gridY) - 14, Math.min(330, CONFIG.W - 40)); return; } }
  },
});
