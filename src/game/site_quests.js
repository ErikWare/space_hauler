// site_quests.js — the three jobs at heavy body sites: bring a named fortress down, steal its core and tow it home, wake three beacons
// that point to a place on no chart. Texts and numbers: SITE_QUESTS in content/sites.js. They are quests like all others (quests.js: held,
// tracked, saved, given up, paid at the station), which asks here, by q.action, for what is different:
//
//   SITE_JOBS[q.action].make(G, q, station)   // fills in the offer; false: nothing here suits the player
//   ....tick(G, q)                            // every frame while the job is held; it sets q.collected when the work is done
//   ....text(G, q); ....points(G, q)          // the line on the job; where to go now, the first one is the nearest
//   ....end(G, q)                             // paid or given up: what of it lies in space goes
//   GAME.offerSiteQuest(q, station)           // turns a blank offer into one of them, or answers false
//   GAME.coreHome(id)                         // the core of job id was handed in at a berth (economy.js)
//
// Nothing here can get stuck: what is done is kept on the job, and all else is read from the sites themselves, so it is the same after a
// death or a load. The core lies where it was lost (q.cacheX, q.cacheY) and comes back there when it is gone from the world.
const SITE_JOBS = (() => {
  const site = (G, q) => G.siteById(q.siteId), row = q => SITE_QUESTS[q.action];
  const say = (q, t, danger) => { const fill = s => s.replace('%name', t.name).replace('%danger', danger); q.title = fill(row(q).title); q.description = fill(row(q).text); };
  const near = (G, p) => (a, b) => G.dist(p.x, p.y, a.x, a.y) - G.dist(p.x, p.y, b.x, b.y);
  // One of the nearest fortresses that stand and suit the player.
  function fortress(G, q, station) {
    const list = G.state.sites.filter(t => G.siteIsFortress(t) && G.siteStands(t) && G.dangerSuits(t.dangerLevel)).sort(near(G, station.pos)).slice(0, row(q).near); if (!list.length) return false;
    const t = list[(rnd() * list.length) | 0]; q.siteId = t.id; q.regionId = t.regionId; q.reward = G._sitePay(t, row(q).pay); say(q, t, t.dangerLevel); return true;
  }
  const standing = (G, q) => { const t = site(G, q), all = t.fight.parts.filter((p, i) => !t.fight.plan.parts[i].fallen); return all.filter(p => p.dead).length + '/' + all.length + ' parts of it are down'; };

  // ---- the core ----
  const crate = (G, q) => G.state.junk.findIndex(j => j.active && j.coreOf === q.id);
  // Nobody can pick a load up beside a berth, so the core never stays there.
  function clearOfBerths(G, j) { for (const [at, r] of [...ForgeWorld.getStations().map(st => [st.pos, CONFIG.dockR]), ...G.state.outposts.map(o => [o, CONFIG.outpostDockR])]) { const d = G.dist(j.x, j.y, at.x, at.y) || 1; if (d < r + 60) { j.x = at.x + (j.x - at.x) / d * (r + 60); j.y = at.y + (j.y - at.y) / d * (r + 60); j.vx = j.vy = 0; } } }
  function remove(G, q) { const i = crate(G, q); if (i < 0) return; G.state.tows = G.state.tows.filter(t => t.arr !== 'junk' || t.i !== i); G.consumeJunk(i); }

  return {
    raze: {
      make: fortress, text: standing, end() {},
      tick(G, q) { const t = site(G, q); t.marked = true; if (!G.siteStands(t)) { q.collected = true; toast('★ ' + t.name + ' is down', '#ffd27a', 2.6); } },
      points: (G, q) => [site(G, q)],
    },
    core: {
      make: fortress, end: remove,
      text: (G, q) => !q.phase ? standing(G, q) : G.isTowed('junk', crate(G, q)) ? 'the core is in tow: bring it to a station' : 'take the core in tow',
      tick(G, q) {
        const t = site(G, q), s = G.state; t.marked = true;
        if (!q.phase) { if (G.siteStands(t)) return; const p = t.fight.parts.find(p => p.kind === 'core'), at = G.siteFreePoint(t, p.x, p.y + p.r); q.phase = 'adrift'; q.cacheX = at.x; q.cacheY = at.y; toast('★ The core is loose: take it in tow', '#d6ff7a', 3); }
        let i = crate(G, q); if (i < 0) i = G._spawnJunk({ key: 'junk_crate', r: 24, x: q.cacheX, y: q.cacheY, vx: 0, vy: 0, rot: 0.2, spinV: 0.12, zone: null, fieldId: null, active: true, coreOf: q.id });
        const j = s.junk[i], held = G.isTowed('junk', i); if (!held) clearOfBerths(G, j); q.cacheX = j.x; q.cacheY = j.y;
        if (held && q.phase === 'adrift') { q.phase = 'tow'; G.siteLastShips(t, row(q).chase); }
      },
      points(G, q) { if (!q.phase) return [site(G, q)]; const home = G._questStation(q).pos; return [G.isTowed('junk', crate(G, q)) ? { x: home.x, y: home.y } : { x: q.cacheX, y: q.cacheY }]; },
    },
    beacons: {
      end() {},
      make(G, q, station) {
        const own = ownablesOfTerritory(q.territory).filter(e => e.type === 'site' && G.dangerSuits(e.entity.dangerLevel + row(q).spare)).map(e => e.entity).sort(near(G, station.pos)), three = own.filter(t => t.fight.thing && t.fight.thing.kind === 'beacon' && !t.secret).slice(0, row(q).n); if (three.length < row(q).n) return false;
        const mid = { x: three.reduce((n, t) => n + t.x, 0) / three.length, y: three.reduce((n, t) => n + t.y, 0) / three.length }, hidden = own.filter(t => !t.discovered && !t.marked && !three.includes(t)).sort(near(G, mid))[0]; if (!hidden) return false;
        q.siteId = hidden.id; q.regionId = hidden.regionId; q.tiers = three.map(t => ({ regionId: t.regionId, type: 'site', refId: t.id, done: false })); q.reward = G._sitePay(hidden, row(q).pay); say(q, hidden, Math.max(hidden.dangerLevel, ...three.map(t => t.dangerLevel))); return true;
      },
      text: (G, q) => { const n = q.tiers.filter(t => t.done).length; return n < q.tiers.length ? n + '/' + q.tiers.length + ' beacons awake' : 'find ' + site(G, q).name; },
      tick(G, q) {
        const t = site(G, q); for (const b of q.tiers) if (!b.done && G.siteById(b.refId).secret) { b.done = true; const n = q.tiers.filter(b => b.done).length; toast(n < q.tiers.length ? '⌖ Bearing ' + n + ' of ' + q.tiers.length : '⌖ The bearings cross at ' + t.name, '#7fdfff', 3); }
        if (!q.tiers.every(b => b.done)) return; t.marked = true; if (t.discovered) q.collected = true;
      },
      points(G, q) { const left = q.tiers.filter(b => !b.done).map(b => G.siteById(b.refId)).sort(near(G, G.state)); return left.length ? left : [site(G, q)]; },
    },
  };
})();

Object.assign(GAME, {
  dangerSuits(dl) { const s = this.state, S = SITE_QUESTS.suits; return dl <= Math.min(s.maxDangerReached + 1, S.base + (s.hp.shieldMax + s.hp.armorMax + s.hp.hullMax) / S.points); },
  offerSiteQuest(q, station) {
    const kinds = Object.keys(SITE_JOBS); for (let i = (rnd() * kinds.length) | 0, n = 0; n < kinds.length; i++, n++) { q.action = kinds[i % kinds.length]; if (SITE_JOBS[q.action].make(this, q, station)) return true; } return false;
  },
  coreHome(id) { const q = this.state.quests.find(q => q.id === id); if (q) q.collected = true; },
  // What is left of a broken hive comes after the ship: guards of the site that had died, on the leash that all of them have. Rocks do not shake these off (hunts).
  siteLastShips(t, chase) { const at = this._siteBerths(t); for (let i = 0; i < chase.n; i++) this._hatchSiteGuard(t, at[i].x, at[i].y, chase); toast('⚠ The last ships of the hive are after you', '#ff9a3c', 3); sfx('warn'); },
  // The core in space: its light, and what it is until it is in tow.
  drawCores(g) {
    const s = this.state, z = s.cam.zoom;
    s.junk.forEach((j, i) => { if (!j.active || j.coreOf == null) return; const p = this.SF(j.x, j.y), u = 0.5 + 0.5 * Math.sin(s.t * 3), r = (44 + 8 * u) * z; g.globalCompositeOperation = 'lighter'; g.drawImage(SiteView.art().green, p.x - r, p.y - r, r * 2, r * 2); g.globalCompositeOperation = 'source-over'; if (!this.isTowed('junk', i)) SiteView.label(g, 'THE CORE: TOW IT', p.x, p.y - 34 * z - 8, '#d6ff7a', 11); });
  },

  siteQuestsSelfTest() {
    const fails = [], check = (c, m) => { if (!c) fails.push('FAIL: ' + m); };
    try {
      const st = () => ForgeWorld.getStations()[7], begin = (action, danger = 8) => {   // the job, held, by a ship and a player it suits
        this.init(); const s = this.state; s.maxDangerReached = danger; s.hp.shieldMax = s.hp.shield = 9000; s.aliens = []; const q = { ...this.generateStationQuests(st(), s)[0], id: s.nextQuestId++, kind: 'godo', action, tiers: null, phase: null, collected: false, boosts: {}, status: 'offer' }; check(SITE_JOBS[action].make(this, q, st()), action + ': no offer'); check(this.acceptQuest(q, { act1: false }), action + ': not accepted'); return q; };
      const tick = n => { for (let i = 0; i < n; i++) { this.updateSites(1 / 60); this.updateQuests(1 / 60); } }, go = (p, off = 0) => { const s = this.state; s.docked = s.atStation = s.dead = false; s.invuln = 1e9; s.x = s.cam.x = p.x; s.y = s.cam.y = p.y + off; s.vx = s.vy = 0; };
      const reload = q => { const data = JSON.parse(JSON.stringify(this.serializeGame())); this.init(); this.applySaveData(data); this.state.aliens = []; return this.state.quests.find(p => p.id === q.id); }, dock = () => { const s = this.state; s.docked = true; s.dockStationId = st().id; };
      const fell = t => { const f = t.fight, core = f.parts.find(p => p.kind === 'core'); for (const p of f.parts) if (p !== core) f.fell(p); f.fell(core); for (let i = 0; i < 900 && f.phase !== 'cleared'; i++) f.step(1 / 60, null); };
      const paid = (q, what) => { const s = this.state, had = s.credits; dock(); check(this.questObjectiveDone(q) && this.turnInQuest(q) && s.credits === had + q.reward && !s.quests.length, what + ': must be paid at the station'); };

      // who is offered what
      this.init(); let s = this.state, seen = new Set(); const boards = (n = 60) => { seen = new Set(); for (let i = 0; i < n; i++) for (const q of this.generateStationQuests(ForgeWorld.getStations()[i % 10], s)) if (SITE_JOBS[q.action]) { seen.add(q.action); check(Math.max(this.siteById(q.siteId).dangerLevel, ...(q.tiers || []).map(b => this.siteById(b.refId).dangerLevel)) <= s.maxDangerReached + 1, 'an offer above the danger of the player'); check(!/%/.test(q.title + q.description) && q.reward > 0, 'a text is not filled in'); } };
      boards(); check(!seen.has('raze') && !seen.has('core'), 'no fortress for a new player'); s.maxDangerReached = 9; boards(); check(!seen.has('raze') && seen.has('beacons'), 'nor for a small ship, wherever it has been'); s.hp.shieldMax = 9000; boards(90); check(seen.size === 3, 'all three for a ship that suits them, got ' + [...seen]);

      // a named fortress
      let q = begin('raze'), t = this.siteById(q.siteId); check(this.siteIsFortress(t) && q.title.includes(t.name) && !Object.keys(q.boosts).length, 'the job must name its fortress'); tick(1); check(t.marked && this.state.navWaypoint.x === t.x, 'and show the way');
      t.fight.fell(t.fight.parts.find(p => p.kind === 'mast')); tick(1); q = reload(q); t = this.siteById(q.siteId); check(/^1\//.test(this.questProgressText(q)), 'reloaded halfway: ' + this.questProgressText(q)); fell(t); tick(1); this._respawnSiteDefense(t); tick(1); paid(q, 'raze'); q = begin('raze'); check(this.abandonQuest(q) && !this.state.quests.length, 'raze: given up');

      // its core: loose when the fortress falls, towed, lost, reloaded, home
      const lies = q => this.state.junk.findIndex(j => j.active && j.coreOf === q.id), alive = t => t._ships.filter(a => a.hp.hull > 0).length;
      q = begin('core'); t = this.siteById(q.siteId); go(t, 900); tick(2); check(lies(q) < 0, 'no core while the fortress stands'); t._ships.forEach(a => { a.hp.hull = 0; a.state = 'DEAD'; }); fell(t); tick(2); check(lies(q) >= 0 && q.phase === 'adrift', 'the core must lie there'); q = reload(q); t = this.siteById(q.siteId); go(t, 900); tick(2); check(lies(q) >= 0 && !alive(t), 'after a load too');
      this.state.outposts = []; check(this.grabTow('junk', lies(q)), 'the core can be towed'); tick(1); const n = alive(t); check(n === SITE_QUESTS.core.chase.n && t._ships.every(a => a.home.kind === 'site' || a.hp.hull <= 0), 'the last ships must come, on the leash of the site, got ' + n); check(this._questObjectivePoint(q).x === st().pos.x, 'now home'); tick(5); check(alive(t) === n, 'and only once');
      this.recomputeDerived(); this.state.buffs = {}; let far = 0; for (let k = 0; k < 40 * 30; k++) { const s = this.state; s.x = s.cam.x = t.x; s.y = s.cam.y = t.y + 900 + Math.min(4000, k * 7); s.invuln = 1e9; this.updateSites(1 / 30); this.updateAliens(1 / 30); for (const a of t._ships) far = Math.max(far, this.dist(a.x, a.y, a.home.x, a.home.y)); }
      check(far > 1500 && far <= CONFIG.home.site.limit + 50 && t._ships.every(a => a.state === 'IDLE' || a.state === 'HOME'), 'they follow the core a long way, to their limit and home, went ' + Math.round(far) + ' ' + t._ships.map(a => a.state));
      s = this.state; const j = s.junk[lies(q)]; j.x = t.x + 3000; tick(1); s.tows = []; q = reload(q); tick(1); check(lies(q) >= 0 && Math.abs(this.state.junk[lies(q)].x - t.x - 3000) < 1 && this._questObjectivePoint(q).x === q.cacheX, 'lost on the way and reloaded: it lies where it was lost');
      this.consumeJunk(lies(q)); tick(1); check(lies(q) >= 0, 'shot to pieces it comes back'); Object.assign(this.state.junk[lies(q)], { x: st().pos.x + 5, y: st().pos.y }); tick(1); check(this.dist(this.state.junk[lies(q)].x, this.state.junk[lies(q)].y, st().pos.x, st().pos.y) > CONFIG.dockR, 'it never lies where no tractor works');
      this.state.tows = [{ arr: 'junk', i: lies(q), dangerLevel: 7 }]; tick(1); this.depositTows(); tick(1); check(lies(q) < 0 && q.collected, 'handed in'); paid(q, 'core');
      q = begin('core'); fell(this.siteById(q.siteId)); tick(1); this.state.tows = [{ arr: 'junk', i: lies(q), dangerLevel: 7 }]; const was = q; this.abandonQuest(q); check(lies(was) < 0 && !this.state.tows.length, 'given up: the core is gone, also from the tow');

      // three beacons and the place they point to
      q = begin('beacons', 5); s = this.state; const wake = b => { this.siteById(b.refId).secret = true; }; tick(1); t = this.siteById(q.siteId); check(!t.discovered && !t.marked && !q.description.includes(t.name) && q.tiers.length === 3 && !q.tiers.some(b => b.refId === t.id), 'the place is a secret'); check(q.tiers.some(b => this.siteById(b.refId).x === s.navWaypoint.x), 'the way to a beacon');
      wake(q.tiers[1]); tick(1); check(/^1\/3/.test(this.questProgressText(q)), 'one awake'); q = reload(q); tick(1); check(/^1\/3/.test(this.questProgressText(q)), 'after a load too'); wake(q.tiers[0]); wake(q.tiers[2]); tick(1); t = this.siteById(q.siteId); check(t.marked && !q.collected && this.questProgressText(q).includes(t.name) && this.state.navWaypoint.x === t.x, 'three: the place is on the map'); t.discovered = true; tick(1); paid(q, 'beacons');
      this.init();
    } catch (e) { fails.push('FAIL: siteQuestsSelfTest threw: ' + (e && e.stack)); }
    return fails;
  },
});
