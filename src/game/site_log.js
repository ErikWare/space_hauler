// site_log.js — what a heavy body site is called, what happened there, and the moment it is found.
//
//   t.name                        // set by nameSites() when the world is made: the same in every run, no two alike
//   GAME.siteLore(t)              // two lines of its history
Object.assign(GAME, {
  // Every site draws its name, and the pair of lines of its history, by the hash of its region; one that is taken moves on to the next.
  // The order of the sites is fixed, so all of it is the same after every start and needs no saving.
  nameSites() {
    const names = new Set(), lore = new Set();
    const draw = (taken, key, n, start) => { let i = start % n; while (taken.has(key + i)) i = (i + 7) % n; taken.add(key + i); return i; };   // 7: no list has a multiple of it
    for (const t of this.state.sites) {
      const h = this._siteHash(t.regionId), N = SITE_NAMES[t.type], L = SITE_LORE[t.type], now = this.siteStands(t) ? L.armed : L.quiet, i = draw(names, t.type, N.first.length * N.second.length, h >>> 4);
      t.name = N.say.replace("%1", N.first[i % N.first.length]).replace("%2", N.second[(i / N.first.length) | 0]);
      const k = draw(lore, t.type + t.fight.armed, L.past.length * now.length, h >>> 9); t._lore = [L.past[k % L.past.length], now[(k / L.past.length) | 0]];
    }
  },
  siteLore(t) {
    const h = this._siteHash(t.regionId), ship = SITE_SHIPS.find(q => q.id === t.fight.plan.ship);
    if (t.spent) t._lore[1] = SITE_LORE[t.type].quiet[h % SITE_LORE[t.type].quiet.length];   // it never got its guns
    return t._lore.map(s => s.replace("%ship", ship.name).replace("%crew", 40 + h % 600));
  },
  // The ship comes near a site for the first time. The line says what it is and whether it shoots; its name and history stand over it
  // when the player has eyes for them, see stepNewFinds (world/rendering.js).
  _findSite(t) {
    const def = SITE_DEFS[t.type], armed = this.siteStands(t); t.discovered = true;
    this.critNotify(def.glyph + " " + t.name + " — " + def.label + ", " + this.regionLabel(this.regionGet(t.regionId)) + (armed ? " · ARMED" : ""), armed ? "#ff9a3c" : def.mapCol, "local");
    this.state.newFinds.push({ of: t, at: t, name: t.name, sub: def.label + " · danger " + t.dangerLevel, colour: armed ? "#ff9a3c" : def.mapCol, lines: this.siteLore(t), time: 7, from: null });
  },

  siteLogSelfTest() {
    const fails = [], check = (c, m) => { if (!c) fails.push("FAIL: " + m); };
    try {
      this.init(); let s = this.state;
      const told = () => this.state.sites.map(t => [t.name, ...this.siteLore(t)].join("|")), first = told();
      check(new Set(s.sites.map(t => t.name)).size === s.sites.length && new Set(s.sites.map(t => this.siteLore(t).join())).size === s.sites.length, "every site must have its own name and history");
      check(first.every(q => q.split("|").length === 3 && !/%|undefined/.test(q)), "a name or a line is not filled in");
      this.init(); check(told().join() === first.join(), "names must be the same after every start"); s = this.state;

      // the moment of finding: once, in view, slow, with no fight on
      const near = (t, off = 700) => { s.aliens = []; t.guardRecs.forEach(r => { r.alive = false; }); s.docked = s.atStation = s.dead = false; s._battle = null; s.outpostShots = []; s.x = t.x; s.y = t.y + off; s.vx = s.vy = 0; s.cam.x = s.x; s.cam.y = s.y; ForgeCombat.clearLock(); this.updateSites(1 / 60); this.stepNewFinds(); };
      const t = s.sites.find(t => !t.fight.armed), mine = () => s.newFinds.filter(f => f.of === t); s.newFinds = []; near(t, 1700);
      check(t.discovered && mine().length === 1 && !this.isNewFind(t), "a site off the screen is found, its moment waits");
      s.vy = 400; s.cam.y = t.y; this.stepNewFinds(); check(!this.isNewFind(t), "nor does it show to a ship in a hurry"); s.vy = 0;
      s._battle = { t: 0, quiet: 0, kills: {} }; this.stepNewFinds(); check(!this.isNewFind(t), "nor in a fight");
      near(t, 0); check(this.isNewFind(t) && mine()[0].name === t.name && mine()[0].lines.length === 2, "in view its name and history must show");
      s.t += mine()[0].time + 0.1; near(t, 0); check(!mine().length, "and only once");
      this.init();
    } catch (e) { fails.push("FAIL: siteLogSelfTest threw: " + (e && e.stack)); }
    return fails;
  },
});
