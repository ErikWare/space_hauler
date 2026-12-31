// Whole sectors: a main outpost and its outer places as they are on the game's own map, by the game's own rules (src/game/sectors.js).
//   SECTORS.scene({ ship, ..., kind, plan, cut })   kind: a name of CONFIG.sector.kinds; each seed takes another sector of it; cut: outer places the player has already taken
//   plan: which places in which order, 'main' or the number of an outer one, 'outer' for all of them; what else a scene may ask of the pilot: pilots.js, raid
const SECTORS = (() => {
  const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y), unit = (a, b) => { const d = gap(a, b) || 1; return { x: (b.x - a.x) / d, y: (b.y - a.y) / d }; };
  let now = null;
  // The ship starts at the berth, 9000 u off the main place, on the side away from the outer ones.
  function place(s, sc, seed) {
    const list = s.sectors.filter(q => q.kind.name === sc.kind); now = list[seed % list.length]; const { main, outer } = now;
    const mid = { x: outer.reduce((v, o) => v + o.x, 0) / outer.length, y: outer.reduce((v, o) => v + o.y, 0) / outer.length }, u = unit(mid, main);
    if (sc.cut) outer.forEach(o => { o.owner = 'player'; o.guardRecs.forEach(r => { r.alive = false; r.frac = 0; }); });
    return { x: main.x + u.x * 9000, y: main.y + u.y * 9000 };
  }
  const plan = sc => sc.plan.flatMap(p => p === 'outer' ? now.outer.map((o, i) => i) : [p]), at = p => p === 'main' ? now.main : now.outer[p], done = p => !at(p) || at(p).owner === 'player';
  const scene = o => { const sc = { limit: 1500, pilots: ['raid'], ...o }; sc.place = (s, seed) => place(s, sc, seed); sc.outposts = s => { s.sectors = [now]; return now.places; }; sc.won = () => plan(sc).every(done); return sc; };
  return { scene, plan, at, done, unit, gap, get now() { return now; } };
})();
globalThis.SECTORS = SECTORS;
