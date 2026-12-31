/*=== HARNESS:SECTORS ========================================================*/
// Sectors: a main outpost and the 2 to 4 outer places of the same owner nearest to it. Worked out from the outposts when the world is made,
// so they are the same in every game; what a sector is like now is read from who holds its outposts. Numbers: CONFIG.sector.
//   s.sectors             // [{ id (of the main outpost), main, outer: [], places: [main, ...outer], kind }], kind: a row of CONFIG.sector.kinds
//   o.sector              // the sector of outpost o; none: it stands alone
//   sectorState(sec)      // 'held' all by enemies, 'contested', 'cleared' all by the player
//   sectorAt(x, y)        // whose space this is: the sector of the nearest outpost
//   sectorLine(o)         // what outpost o does for its sector, in a line
// Its places help each other as long as they have the same owner. One in a fight calls the others, once: each sends half of its ships there, and what
// falls is missing at home. And while the main outpost lacks ships, the outer places send new ones. All of them fly the whole way.
//   s.help                // the helpers under way: [{ ship, rec: its record at home, from, to, back: going home }]
Object.assign(GAME, {
  // As many outer places as can be had first, then those that lie closest together: so the main outpost is the one in the middle.
  seedSectors() {
    const s = this.state, C = CONFIG.sector, free = new Set(s.outposts); s.sectors = []; s.help = [];
    const rows = s.outposts.map(o => ({ o, near: s.outposts.filter(p => p !== o && p.owner === o.owner).map(p => ({ p, d: this.dist(o.x, o.y, p.x, p.y) })).filter(q => q.d <= C.reach).sort((a, b) => a.d - b.d) }));
    for (let n = C.outer[1]; n >= C.outer[0]; n--) for (;;) {
      let best = null, least = Infinity;
      for (const r of rows) { if (!free.has(r.o)) continue; const have = r.near.filter(q => free.has(q.p)); if (have.length >= n && have[n - 1].d < least) { least = have[n - 1].d; best = { main: r.o, outer: have.slice(0, n).map(q => q.p) }; } }
      if (!best) break;
      const { main, outer } = best, sec = { id: main.id, main, outer, places: [main, ...outer], kind: C.kinds.findLast(k => main.dangerLevel >= k.from) };
      for (const o of sec.places) { o.sector = sec; free.delete(o); } s.sectors.push(sec);
      for (let n = sec.kind.squads * CONFIG.spawn.ships[this.guardDanger(main) - 1] - main.guardRecs.length; n > 0; n--) main.guardRecs.push({ frac: 1, alive: true, at: 0 });
    }
  },
  guardDanger(o) { const sec = o.sector; return Math.min(9, o.dangerLevel + (sec && sec.main === o && sec.kind.grade || 0)); },
  sectorState(sec) { const n = sec.places.filter(o => o.owner === "player").length; return !n ? "held" : n < sec.places.length ? "contested" : "cleared"; },
  // The raids of outposts.js leave a cleared sector alone, and one the player is at work on: so long as the ships killed there stay away. sec.busy: clock() at the last fight or capture.
  sectorSpared(o) { const sec = o.sector; return !!sec && (this.sectorState(sec) === "cleared" || this.clock() - sec.busy < CONFIG.home.outpost.dead); },
  // What changes hands in the factions' own war when o falls (politics.js): all of its sector, and nothing where the player holds a place or is at work.
  warPlaces(o) { const sec = o.sector; return !sec ? [o] : this.sectorState(sec) === "held" && !this.sectorSpared(o) ? sec.places : []; },
  sectorAt(x, y) {
    let best = null, least = CONFIG.sector.near ** 2;
    for (const o of this.state.outposts) { const dx = o.x - x, dy = o.y - y, d = dx * dx + dy * dy; if (d < least) { least = d; best = o; } }
    return best && best.sector || null;
  },

  isStrong(o) { return !!o.sector && o.sector.main === o && o.sector.kind.squads > 0; },   // the main outpost of a stronghold or citadel
  // The places that help o: of its sector, of its owner, near enough. The main one of those left is what the outer ones send new ships to.
  helpersOf(o) { return !o.sector || o.owner === "player" ? [] : o.sector.places.filter(p => p !== o && p.owner === o.owner && this.dist(p.x, p.y, o.x, o.y) < CONFIG.sector.help); },
  yardsOf(sec) { return sec.kind.yard && sec.main.owner !== "player" ? sec.outer.filter(o => o.owner === sec.main.owner) : []; },
  sectorLine(o) {
    const sec = o.sector; if (!sec) return ""; const main = this.regionLabel(this.regionGet(sec.main.regionId));
    if (o !== sec.main) return sec.main.owner === o.owner ? "sends ships to " + main : ""; const n = this.yardsOf(sec).length;
    return n ? "new ships come from " + n + " outer place" + (n > 1 ? "s" : "") : "";
  },
  updateSectors(dt) {
    const s = this.state; if (s.playMode === "battle" || !s.outposts.length) return;
    for (const sec of s.sectors) {
      let fight = false;
      for (const o of sec.places) if (o.streamed && o.owner !== "player" && o._ships.some(a => a.state === "COMBAT")) { fight = true; if (!o.called) this._callHelp(o); }
      if (fight || s.help.some(h => h.ship.state === "COMBAT" && h.from.sector === sec)) { sec.calm = 0; sec.busy = this.clock(); }
      else if (sec.calm != null && (sec.calm += dt) > CONFIG.sector.calm) { sec.calm = null; for (const o of sec.places) o.called = false; for (const h of s.help) if (h.from.sector === sec) this._sendHome(h); }
      this._supply(sec, dt);
    }
    if (s.help.length) s.help = s.help.filter(h => this._tickHelper(h));
  },
  _callHelp(o) {
    const s = this.state, from = []; let n = 0; o.called = true;
    for (const h of s.help) if (h.from === o) this._sendHome(h);   // its own ships turn round
    for (const p of this.helpersOf(o)) {
      if (!p.streamed) this.settleGuards(p.guardRecs, CONFIG.home.outpost.dead);
      const all = p.streamed ? p._ships.filter(a => a.hp.hull > 0) : this._guardShips(p), go = all.filter(a => a.state === "IDLE").slice(-Math.ceil(all.length / 2)); if (!go.length) continue;   // the leader stays
      for (const ship of go) { s.help.push({ ship, rec: p.guardRecs[ship._guardIdx], from: p, to: o, back: false }); if (!p.streamed) s.aliens.push(ship); this._sendOff(ship, o, "help_" + p.id); delete ship._outpostId; }
      p._ships = p._ships.filter(a => !go.includes(a)); from.push(this.regionLabel(this.regionGet(p.regionId))); n += go.length;
    }
    if (n) { toast("⚠ " + from.join(", ") + (from.length > 1 ? " send " : " sends ") + n + (n > 1 ? " ships" : " ship") + " to help", "#ff9a3c", 3, { crit: true }); sfx("warn"); }
  },
  // Off to outpost o: they fly there, and there they are at home.
  _sendOff(ship, o, group) { Object.assign(ship, { home: { kind: "help", x: o.x, y: o.y }, groupId: group, state: "HOME", _homeT: 0, _woken: true, _leaderDeadHandled: true }); },
  _sendHome(h) { if (h.back) return; h.back = true; Object.assign(h.ship, { home: { kind: "outpost", x: h.from.x, y: h.from.y }, state: "HOME", aggro: false, _homeT: 0 }); },
  _tickHelper(h) {   // false: no longer under way
    const s = this.state, { ship, rec, from } = h, alive = ship.hp.hull > 0 && ship.state !== "DEAD";
    if (from.owner === "player") { ship._stray = true; return false; }   // it has no home any more
    Object.assign(rec, { alive, frac: Math.max(0, (ship.hp.armor + ship.hp.hull) / (ship.hp.armorMax + ship.hp.hullMax)), at: this.clock() }); if (!alive) return false;
    if (!h.back) return true;
    if (from.streamed && this.dist(ship.x, ship.y, from.x, from.y) < CONFIG.homePost) { ship._outpostId = from.id; from._ships.push(ship); from.capturable = false; return false; }
    if (from.streamed || this.dist(ship.x, ship.y, s.x, s.y) < CONFIG.outpostGuardStreamR) return true;
    s.aliens = s.aliens.filter(a => a !== ship); return false;   // out of sight: it is home
  },
  // A new ship for the main outpost, one at a time, from the nearest outer place, until there is one squad again: more squads, once drawn out and beaten, stay away.
  _supply(sec, dt) {
    const s = this.state, o = sec.main; if (o.owner === "player" || !sec.kind.yard) return; const i = o.guardRecs.findIndex(r => !r.alive), yards = i < 0 ? [] : this.yardsOf(sec);
    if (!yards.length || o.guardRecs.filter(r => r.alive).length >= CONFIG.spawn.ships[this.guardDanger(o) - 1]) { sec.due = 0; return; } sec.due = (sec.due || 0) + yards.length * dt / sec.kind.yard; if (sec.due < 1) return; sec.due = 0;
    Object.assign(o.guardRecs[i], { alive: true, frac: 1, at: this.clock() }); if (!o.streamed) return;
    const y = yards.reduce((m, p) => this.dist(p.x, p.y, o.x, o.y) < this.dist(m.x, m.y, o.x, o.y) ? p : m);
    const ship = this._postGuard(o, ForgeFaction.generateGroup(o.faction, y, { rng: rnd, followerCount: 1, danger: this.guardDanger(o) }).followers[0], i, y.x, y.y);
    this._sendOff(ship, o, "yard_" + ship.id); o._ships = o._ships.filter(a => a._guardIdx !== i); o._ships.push(ship); s.aliens.push(ship); o.capturable = false;
  },

  sectorsSelfTest() {
    const fails = [], check = (c, m) => { if (!c) fails.push("FAIL: " + m); }, real = this.state, C = CONFIG.sector;
    try {
      this.init(); const list = this.state.sectors, look = l => JSON.stringify(l.map(q => [q.id, q.kind.name, q.outer.map(o => o.id)])), first = look(list);
      check(list.length === 49 && list.reduce((n, q) => n + q.places.length, 0) === 214, "49 sectors with 214 outposts, got " + list.length + " with " + list.reduce((n, q) => n + q.places.length, 0));
      const kinds = C.kinds.map(k => list.filter(q => q.kind === k).length).join(); check(kinds === "6,21,16,6", "open, held, strongholds, citadels: " + kinds);
      for (const q of list) {
        check(q.outer.length >= C.outer[0] && q.outer.length <= C.outer[1] && q.places.every(o => o.sector === q && o.owner === q.main.owner), q.id + ": wrong places");
        check(q.outer.every(o => this.dist(o.x, o.y, q.main.x, q.main.y) <= C.reach), q.id + ": an outer place too far off");
        check(this.sectorState(q) === "held" && this.sectorAt(q.main.x + 900, q.main.y) === q, q.id + ": not held, or its space is not its own");
      }
      check(new Set(list.flatMap(q => q.places)).size === 214, "no outpost in two sectors");
      const q = list[0]; q.outer.forEach(o => { o.owner = "player"; }); check(this.sectorState(q) === "contested", "with its main outpost standing it is contested");
      q.main.owner = "player"; check(this.sectorState(q) === "cleared", "all places the player's: cleared");
      this.init(); check(look(this.state.sectors) === first, "the same sectors in every game");

      // Help and new ships, at a stronghold.
      const s = this.state, sec = s.sectors.find(q => q.kind.name === "STRONGHOLD" && this.helpersOf(q.main).length === q.outer.length), o = sec.main, near = p => { s.x = p.x + 1500; s.y = p.y; }, alive = p => p.guardRecs.filter(r => r.alive).length;
      const wait = t => { for (let i = 0; i < t; i++) { s.t += 1; this.updateSectors(1); } };
      s.titleOpen = false; s.docked = false; s.aliens = []; near(o); this._streamGuardsIn(o);
      check(alive(o) === 2 * CONFIG.spawn.ships[o.dangerLevel - 1] && o._ships.length === alive(o) && new Set(o._ships.map(a => a.groupId)).size === 2, "two squads at a stronghold: " + o._ships.length);
      o._ships[0].state = "COMBAT"; this.updateSectors(0.1); const want = sec.outer.reduce((n, p) => n + Math.ceil(p.guardRecs.length / 2), 0), p0 = s.help[0] && s.help[0].from;
      check(s.help.length === want && s.help.every(h => s.aliens.includes(h.ship) && h.ship.home.kind === "help" && this.dist(h.ship.x, h.ship.y, h.from.x, h.from.y) < 1000), "half of every outer place sets out from there: " + s.help.length + " of " + want);
      check(this.guardsAt(p0).length === p0.guardRecs.length - s.help.filter(h => h.from === p0).length, "who helps is missing at home");
      this.updateSectors(0.1); check(s.help.length === want, "they are called once in a fight");
      const dead = s.help[0]; dead.ship.hp.hull = 0; this.updateSectors(0.1); check(!dead.rec.alive && !s.help.includes(dead), "a helper that falls is dead at home too");
      this._captureOutpostByForce(o); check(o.owner !== "player" && o.hull === 1, "the platform of a stronghold holds while its guards live");
      const lost = s.help[0], from = lost.from; from.owner = "player"; this.updateSectors(0.1); check(lost.ship._stray && !s.help.some(h => h.from === from), "helpers whose own place was taken are strays"); from.owner = o.owner;
      o._ships.forEach(a => { a.state = "IDLE"; }); s.help.forEach(h => { h.ship.state = "IDLE"; }); wait(CONFIG.sector.calm + 2);
      check(!o.called && s.help.every(h => h.back && h.ship.home.kind === "outpost"), "when it is quiet they go home");
      s.help.forEach(h => { h.ship.x = h.from.x; h.ship.y = h.from.y; h.from.streamed = false; }); s.x += 60000; this.updateSectors(0.1); check(!s.help.length && !s.aliens.some(a => a.home.kind === "outpost" && a._squad == null && !a._outpostId), "and are gone when home and out of sight");
      near(o); const size = CONFIG.spawn.ships[o.dangerLevel - 1]; o.guardRecs.forEach((r, i) => { r.alive = i < size - 1; }); wait(sec.kind.yard + 2);
      const made = o._ships.find(a => (a.groupId || "").startsWith("yard_")); check(alive(o) === size && made && Math.min(...sec.outer.map(p => this.dist(made.x, made.y, p.x, p.y))) < 1, "a new ship sets out from an outer place");
      wait(sec.kind.yard * 3); check(alive(o) === size, "no more than one squad is made again");
      o.guardRecs[0].alive = false; sec.outer.forEach(p => { p.owner = "player"; }); wait(sec.kind.yard * 3); check(alive(o) === size - 1 && !this.sectorLine(o), "no new ships without outer places");
    } catch (e) { fails.push("FAIL: sectorsSelfTest threw: " + (e && e.stack || e).slice(0, 400)); }
    finally { this.state = real; }
    return fails;
  },
});
