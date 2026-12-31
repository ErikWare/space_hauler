// site_log.js — what a heavy body site is called, what happened there, the moment it is found, and the log of all found on the galaxy map.
//
//   t.name                        // set by nameSites() when the world is made: the same in every run, no two alike
//   GAME.siteLore(t)              // two lines of its history
//   GAME.siteFate(t)              // what the log says of it: found, marked, cleared, secret, armed
//   t.secret, t.marked            // the one thing to do there is done; another site has pointed to it. Both are saved
//   s.mapSites                    // the log is open: { page, id of the site chosen }; null: closed
const SITE_ROW = 30;   // px of a row in the log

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
    if (t.guns === 0) t._lore[1] = SITE_LORE[t.type].quiet[h % SITE_LORE[t.type].quiet.length];   // it never got its guns
    return t._lore.map(s => s.replace("%ship", ship.name).replace("%crew", 40 + h % 600));
  },
  // The ship comes near a site for the first time. The line says what it is and whether it shoots; its name and history stand over it
  // when the player has eyes for them, see stepNewFinds (world/rendering.js).
  _findSite(t) {
    const s = this.state, def = SITE_DEFS[t.type], armed = this.siteStands(t), fort = armed && this.siteIsFortress(t), pay = this._sitePay(t, SITE_PAY.find); t.discovered = true; s.credits += pay;
    this.critNotify(def.glyph + " " + t.name + " — " + def.label + ", " + this.regionLabel(this.regionGet(t.regionId)) + (fort ? " · FORTRESS" : armed ? " · ARMED" : ""), armed ? "#ff9a3c" : def.mapCol, "local");
    s.newFinds.push({ of: t, at: t, name: t.name, sub: (fort ? "fortress" : def.label) + " · danger " + t.dangerLevel + " · +" + pay + "cr", colour: armed ? "#ff9a3c" : def.mapCol, lines: this.siteLore(t), time: 7, from: null });
  },
  _sitePay(t, base) { return Math.round(base * dangerLootMult(t.dangerLevel).credits); },

  // ---- the one thing to do at a site without guns: its hatch, beacon, recorder or vein ----
  _thingOpen(t) { const s = this.state, q = t.fight.thing; return !!q && !q.done && !s.dead && !s.docked && !s.atStation && this.siteGarrisonClear(t) && this.dist(s.x, s.y, q.x, q.y) < SITE_THINGS[q.kind].reach; },
  _thingInReach(kind) { return this.state.liveSites.find(t => t.fight.thing && t.fight.thing.kind === kind && this._thingOpen(t)) || null; },
  // The site whose beacon, recorder or vein is under the finger, or null.
  pickSiteThingAt(sx, sy) {
    const s = this.state; return s.liveSites.find(t => { const q = t.fight.thing; if (!q || q.done || q.kind === "hatch" || this.dist(s.x, s.y, q.x, q.y) > 900) return false; const p = t.view ? t.view.heart(q) : this.S(q.x, q.y); return Math.hypot(p.x - sx, p.y - sy) < Math.max(CONFIG.tapPickR, 46 * s.cam.zoom); }) || null;
  },
  tapSiteThing(t) { if (this._thingOpen(t)) this._doSiteThing(t); else toast(this.siteGarrisonClear(t) ? "Fly closer" : "Its guards first", "#c9d3e0", 1.2); },
  _doSiteThing(t) {
    const s = this.state, q = t.fight.thing, T = SITE_THINGS[q.kind], from = q.kind === "beacon" || q.kind === "recorder", to = from ? this._siteToPointAt(t) : null, says = from ? T.says[to ? 0 : 1] : T.says;
    q.done = t.secret = true; this.placeTaken("quiet", q.x, q.y); burst(q.x, q.y, "#d6ff7a", 16); sfx("sell");
    this.critNotify(says[this._siteHash(t.regionId) % says.length].replace("%name", to ? to.name : ""), "#d6ff7a", "local");
    if (to) { to.marked = true; if (!s.navWaypoint) s.navWaypoint = { x: to.x, y: to.y }; toast("⌖ " + to.name + " is on your map", "#7fdfff", 2.6); return; }
    if (q.kind === "vein") { for (let k = 0; k < T.rocks; k++) { const at = this.siteFreePoint(t, q.x + Math.cos(k * 2.1) * 60, q.y + 60 + Math.sin(k * 2.1) * 40), i = this._spawnRock({ ...this.makeFieldRock({ id: null, kind: "rich", x: at.x, y: at.y, r: 0 }) }); if (s.tows.length < s.towsCap) this.grabTow("rocks", i); } return; }
    const at = this.siteFreePoint(t, q.x, q.y + 50), pay = this._sitePay(t, SITE_PAY.thing), pool = Object.keys(ForgeItemSystem.DB.bases); s.loot.push({ ...at, vx: 0, vy: 0, t: 0, credits: pay });
    if (q.kind === "hatch") s.loot.push({ x: at.x + 26, y: at.y, vx: 0, vy: 0, t: 0, item: this.rollFind(t.dangerLevel, { base: pool[(rnd() * pool.length) | 0], good: true }) });
  },
  // The nearest site nobody has found, at most one step more dangerous than this one; one that is not marked yet goes first.
  _siteToPointAt(t) { const far = q => this.dist(t.x, t.y, q.x, q.y) + (q.marked ? 1e9 : 0); return this.state.sites.reduce((best, q) => q !== t && !q.discovered && q.dangerLevel <= t.dangerLevel + 1 && (!best || far(q) < far(best)) ? q : best, null); },

  // ---- the log on the galaxy map: a button in its legend and a panel like the one of the outposts ----
  siteFate(t) { if (!t.discovered) return "marked, not found"; const words = []; if (t.clearWave > 0 || t.lootScanned || t.chestClaimed || t.fight.armed && !this.siteStands(t)) words.push("cleared"); if (t.secret) words.push("secret"); if (this.siteStands(t)) words.push(this.siteIsFortress(t) ? "fortress" : "armed"); return words.length ? words.join(" · ") : "found"; },
  siteLogModel() {
    const s = this.state, r = this._empirePanelRect(), known = s.sites.filter(t => t.discovered || t.marked).sort((a, b) => this.dist(s.x, s.y, a.x, a.y) - this.dist(s.x, s.y, b.x, b.y)), n = Math.max(1, Math.floor((r.h - 158) / SITE_ROW)), pages = Math.max(1, Math.ceil(known.length / n)), page = clamp(s.mapSites ? s.mapSites.page : 0, 0, pages - 1);
    return { r, found: known.filter(t => t.discovered).length, all: s.sites.length, cleared: known.filter(t => /cleared/.test(this.siteFate(t))).length, secret: known.filter(t => t.secret).length, pages, page, chosen: s.mapSites && known.find(t => t.id === s.mapSites.id) || null,
      rows: known.slice(page * n, page * n + n).map((t, i) => ({ t, x: r.x + 8, y: r.y + 42 + i * SITE_ROW, w: r.w - 16, h: SITE_ROW - 3 })), back: { x: r.x + 8, y: r.y + r.h - 112, w: 44, h: 26 }, on: { x: r.x + r.w - 52, y: r.y + r.h - 112, w: 44, h: 26 }, close: { x: r.x + r.w - 36, y: r.y, w: 36, h: 34 } };
  },
  galaxyMapSitesClick(x, y) {
    const s = this.state, hit = r => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h, close = () => { s.mapSites = null; sfx("drop"); return true; };
    if (hit(this._mapLegendLayout().sitesBtn)) { if (s.mapSites) return close(); s.mapSites = { page: 0, id: null }; s.mapTerritoryPanel = null; s.mapEmpireOpen = false; s.mapEmpireNetId = null; s.mapEmpireOutpostId = null; sfx("grab"); return true; }
    if (!s.mapSites) return false; const m = this.siteLogModel(), row = m.rows.find(hit); if (!hit(m.r)) return false;
    if (hit(m.close)) return close();
    if (row) { s.mapSites.id = row.t.id; s.mapZoom = Math.max(s.mapZoom || 1, 4); const g = this._mapGeom(), clear = (CONFIG.W - m.r.w) / 2 - g.cx; s.mapFocusX = row.t.x - clear / g.scale * g.worldR; s.mapFocusY = row.t.y; this._mapClampFocus(); sfx("grab"); }   // into the middle of what the panel leaves free
    else if (hit(m.back) && m.page > 0 || hit(m.on) && m.page < m.pages - 1) { s.mapSites.page = m.page + (hit(m.on) ? 1 : -1); sfx("grab"); }
    return true;
  },
  drawSiteLog(g) {
    const s = this.state; if (!s.mapSites) return; const m = this.siteLogModel(), r = m.r, x = r.x + 12, cut = (t, w) => { while (t.length > 1 && g.measureText(t).width > w) t = t.slice(0, -2) + "…"; return t; };
    if (m.chosen) { const p = this.mapPoint(m.chosen.x, m.chosen.y); g.strokeStyle = SITE_DEFS[m.chosen.type].mapCol; g.lineWidth = 1.5; g.beginPath(); g.arc(p.x, p.y, 10 + 2 * Math.sin(s.t * 4), 0, TAU); g.stroke(); }
    g.fillStyle = "rgba(8,16,22,0.94)"; g.strokeStyle = "#2a6a72"; g.lineWidth = 1.2; g.beginPath(); g.roundRect(r.x, r.y, r.w, r.h, 10); g.fill(); g.stroke();
    g.textAlign = "left"; g.textBaseline = "alphabetic"; g.fillStyle = "#57e6ff"; g.font = "bold 10px monospace"; g.fillText("HEAVY BODY SITES", x, r.y + 18); g.fillStyle = "#9aa7b8"; g.font = "bold 12px monospace"; g.fillText("✕", r.x + r.w - 24, r.y + 18);
    g.font = "8px monospace"; g.fillText(m.found + "/" + m.all + " · " + m.cleared + " cleared · " + m.secret + " secret", x, r.y + 32);
    if (!m.rows.length) { g.fillStyle = "#5a6a82"; g.fillText("None yet. Fly near one.", x, r.y + 56); }
    for (const q of m.rows) {
      const t = q.t, def = SITE_DEFS[t.type], on = t === m.chosen; g.fillStyle = on ? "rgba(34,80,88,0.9)" : "rgba(16,24,32,0.5)"; g.fillRect(q.x, q.y, q.w, q.h);
      g.fillStyle = def.mapCol; g.font = "bold 9px monospace"; g.fillText(def.glyph, x, q.y + 11); g.fillStyle = on ? "#57e6ff" : "#c7d2e0"; g.fillText(cut(t.name, q.w - 22), x + 14, q.y + 11);
      g.fillStyle = this.siteStands(t) ? "#ff9a3c" : "#8aa0b0"; g.font = "8px monospace"; g.fillText("danger " + t.dangerLevel + " · " + this.siteFate(t), x + 14, q.y + 21);
    }
    if (m.pages > 1) for (const [b, sign, can] of [[m.back, "◂", m.page > 0], [m.on, "▸", m.page < m.pages - 1]]) { g.strokeStyle = "#2a6a72"; g.lineWidth = 1; g.beginPath(); g.roundRect(b.x, b.y, b.w, b.h, 6); g.stroke(); g.fillStyle = can ? "#57e6ff" : "#33454f"; g.font = "bold 12px monospace"; g.textAlign = "center"; g.fillText(sign, b.x + b.w / 2, b.y + 17); }
    g.textAlign = "center"; g.fillStyle = "#8aa0b0"; g.font = "8px monospace"; if (m.pages > 1) g.fillText((m.page + 1) + " / " + m.pages, r.x + r.w / 2, m.back.y + 16); g.textAlign = "left";
    let y = r.y + r.h - 72; g.fillStyle = "#c3ccd8"; for (const text of m.chosen ? m.chosen.discovered ? this.siteLore(m.chosen) : ["Another site points here. Nobody has been there yet."] : ["Tap one to see where it lies."]) { let row = ""; for (const w of text.split(" ")) if (row && g.measureText(row + " " + w).width > r.w - 24) { g.fillText(row, x, y); y += 11; row = w; } else row += (row && " ") + w; g.fillText(row, x, y); y += 11; }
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
      // pay: at the first find, never again, and not for what an old save had found
      const purse = s.credits; near(t); check(s.credits === purse, "a found site must not pay twice");
      const other = s.sites.find(q => !q.discovered && s.sites.every(p => p === q || this.dist(p.x, p.y, q.x, q.y) > 4000)); near(other); check(s.credits === purse + this._sitePay(other, SITE_PAY.find), "the first find must pay");
      near(t); const kept = JSON.parse(JSON.stringify(this.serializeGame())); this.init(); this.applySaveData(kept); s = this.state; const again = this.siteById(other.id), had = s.credits; near(again); check(again.discovered && s.credits === had && s.newFinds.every(f => f.of !== again), "after a load a found site is in the log and pays nothing");

      // the one thing to do, each kind once: needs the guards gone and the ship near, works once, is saved
      for (const kind in SITE_THINGS) {
        this.init(); s = this.state; s.newFinds = []; const u = s.sites.find(q => q.fight.thing && q.fight.thing.kind === kind && q.dangerLevel === 4), q = u.fight.thing, act = () => kind === "hatch" ? this.trySiteScan() : this.resolveTap(this.S(q.x, q.y).x, this.S(q.x, q.y).y);
        s.docked = s.atStation = false; u.discovered = u.lootScanned = true; const go = off => { s.x = q.x; s.y = q.y + off; s.cam.x = s.x; s.cam.y = s.y; s.liveSites = [u]; };
        go(150); check(!(act(), q.done), kind + ": the guards must go first"); u.guardRecs.forEach(r => { r.alive = false; }); u._ships = []; go(700); act(); check(!q.done, kind + ": out of reach"); go(150);
        if (kind === "hatch") check(this._siteScanHud().label === "⊕ HATCH", "the scan button must name the hatch"); const loot = s.loot.length, rocks = s.rocks.filter(r => r.active).length, tows = s.tows.length; act(); check(q.done && u.secret && /secret/.test(this.siteFate(u)), kind + ": must be done and in the log");
        const to = s.sites.find(q => q.marked); if (kind === "beacon" || kind === "recorder") check(to && !to.discovered && to.dangerLevel <= u.dangerLevel + 1 && s.navWaypoint.x === to.x, kind + " must point to a site of about this danger");
        else check(!to && (kind === "vein" ? s.rocks.filter(r => r.active).length === rocks + SITE_THINGS.vein.rocks && s.tows.length > tows : s.loot.length === loot + 2), kind + " must give something");
        const n = s.loot.length + s.rocks.length; act(); check(s.loot.length + s.rocks.length === n, kind + ": only once"); const data = JSON.parse(JSON.stringify(this.serializeGame())); this.init(); this.applySaveData(data); const v = this.siteById(u.id); check(v.secret && v.fight.thing.done && (!to || this.siteById(to.id).marked), kind + ": must stay after a load");
        if (to) { this.state.sites.forEach(q => { q.discovered = q.dangerLevel <= u.dangerLevel + 1; }); check(this._siteToPointAt(v) === null, "a site far above this danger is never pointed to"); }
      }
      this.init(); s = this.state;

      // the log on the map
      s.docked = false; s.sites.forEach((q, i) => { q.discovered = i < 40; }); this.openGalaxyMap(); const mid = b => this.galaxyMapClick(b.x + b.w / 2, b.y + b.h / 2);
      mid(this._mapLegendLayout().sitesBtn); let m = this.siteLogModel(); check(s.mapSites && m.found === 40 && m.pages > 1 && m.rows.length > 3 && m.rows.every(q => q.y + q.h < m.back.y), "the log opens with a page of rows");
      const first1 = m.rows[0].t; mid(m.on); m = this.siteLogModel(); check(m.page === 1 && m.rows[0].t !== first1, "the next page"); mid(m.rows[1]); const c = this.siteLogModel().chosen, at = this.mapPoint(c.x, c.y); check(c === m.rows[1].t && at.x > 8 && at.x < m.r.x - 8, "a tap on a row shows the site beside the panel: " + JSON.stringify(at));
      c.lootScanned = true; check(/cleared/.test(this.siteFate(c)), "a looted site is cleared in the log"); mid(this.siteLogModel().close); check(!s.mapSites, "the log closes"); this.closeGalaxyMap();
      this.init();
    } catch (e) { fails.push("FAIL: siteLogSelfTest threw: " + (e && e.stack)); }
    return fails;
  },
});
