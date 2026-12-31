/*=== HARNESS:SECTORS ========================================================*/
// Sectors: a main outpost and the 2 to 4 outer places of the same owner nearest to it. Worked out from the outposts when the world is made,
// so they are the same in every game; what a sector is like now is read from who holds its outposts. Numbers: CONFIG.sector.
//   s.sectors             // [{ id (of the main outpost), main, outer: [], places: [main, ...outer], kind }], kind: a row of CONFIG.sector.kinds
//   o.sector              // the sector of outpost o; none: it stands alone
//   sectorState(sec)      // 'held' all by enemies, 'contested', 'cleared' all by the player
//   sectorAt(x, y)        // whose space this is: the sector of the nearest outpost
Object.assign(GAME, {
  // As many outer places as can be had first, then those that lie closest together: so the main outpost is the one in the middle.
  seedSectors() {
    const s = this.state, C = CONFIG.sector, free = new Set(s.outposts); s.sectors = [];
    const rows = s.outposts.map(o => ({ o, near: s.outposts.filter(p => p !== o && p.owner === o.owner).map(p => ({ p, d: this.dist(o.x, o.y, p.x, p.y) })).filter(q => q.d <= C.reach).sort((a, b) => a.d - b.d) }));
    for (let n = C.outer[1]; n >= C.outer[0]; n--) for (;;) {
      let best = null, least = Infinity;
      for (const r of rows) { if (!free.has(r.o)) continue; const have = r.near.filter(q => free.has(q.p)); if (have.length >= n && have[n - 1].d < least) { least = have[n - 1].d; best = { main: r.o, outer: have.slice(0, n).map(q => q.p) }; } }
      if (!best) break;
      const { main, outer } = best, sec = { id: main.id, main, outer, places: [main, ...outer], kind: C.kinds.findLast(k => main.dangerLevel >= k.from) };
      for (const o of sec.places) { o.sector = sec; free.delete(o); } s.sectors.push(sec);
    }
  },
  sectorState(sec) { const n = sec.places.filter(o => o.owner === "player").length; return !n ? "held" : n < sec.places.length ? "contested" : "cleared"; },
  sectorAt(x, y) {
    let best = null, least = CONFIG.sector.near ** 2;
    for (const o of this.state.outposts) { const dx = o.x - x, dy = o.y - y, d = dx * dx + dy * dy; if (d < least) { least = d; best = o; } }
    return best && best.sector || null;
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
    } catch (e) { fails.push("FAIL: sectorsSelfTest threw: " + (e && e.stack || e).slice(0, 400)); }
    finally { this.state = real; }
    return fails;
  },
});
