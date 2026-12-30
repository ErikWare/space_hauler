// Whole sectors: a strong place (main) and the outposts nearest to it, all from the game's own map, garrisons and turrets by the game's rules.
// What the game does not have yet and SH-94 tries out is here and only here, switched on by a scenario's `try`:
//   second   a second squad of the usual size for that danger at the main place, killed ships stay away as at an outpost
//   help     a place under attack calls the others: each within 14000 u sends half of what it has there; what falls is missing at its own place
//   shield   every outer place still standing adds this share to the main platform's shield and mends it: with one standing it cannot be broken
// cut: outer places the player has already taken when the scenario begins.
const SECTORS = (() => {
  const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y), unit = (a, b) => { const d = gap(a, b) || 1; return { x: (b.x - a.x) / d, y: (b.y - a.y) / d }; };
  let now = null;

  // Put in place of the stage of one battle: where the ship starts (the berth, 9000 u off the main place, on the side away from the outer ones).
  function place(sc) {
    return s => {
      const held = s.outposts.filter(o => o.owner !== 'player'), near = o => held.filter(p => p !== o).sort((a, b) => gap(o, a) - gap(o, b)).slice(0, sc.outer);
      const main = held.filter(o => o.dangerLevel === sc.danger && gap(o, near(o)[sc.outer - 1]) < 13000).sort((a, b) => a.id < b.id ? -1 : 1)[sc.pickN || 0], outer = near(main);
      const mid = { x: outer.reduce((v, o) => v + o.x, 0) / outer.length, y: outer.reduce((v, o) => v + o.y, 0) / outer.length }, u = unit(mid, main);
      now = { sc, main, outer, called: new Set(), away: [], t: 0 }; return { x: main.x + u.x * 9000, y: main.y + u.y * 9000 };
    };
  }
  function outposts(s) {
    const { sc, main, outer } = now; outer.slice(0, sc.cut || 0).forEach(o => { o.owner = 'player'; o.guardRecs.forEach(r => { r.alive = false; r.frac = 0; }); });
    if (sc.try && sc.try.second) for (let i = CONFIG.spawn.ships[main.dangerLevel - 1] - 1; i > 0; i--) main.guardRecs.push({ frac: 1, alive: true, at: 0 });
    now.shield = main.shieldMax; return [main, ...outer];
  }
  const standing = () => now.outer.filter(o => o.owner !== 'player');

  function tick(run, dt) {
    const s = GAME.state, T = now.sc.try || {}, all = [now.main, ...now.outer];
    if (T.shield) { const n = standing().length; now.main.shieldMax = now.shield * (1 + T.shield * n); if (n && now.main.owner !== 'player') now.main.shield = Math.min(now.main.shieldMax, now.main.shield + 40 * dt); if (n) now.main.hull = Math.max(now.main.hull, 1); }
    if (!T.help) return;
    for (const o of all) {
      if (o.owner === 'player' || now.called.has(o) || !o._ships.some(a => a.state === 'COMBAT')) continue;
      now.called.add(o); run.note.calls = (run.note.calls || 0) + 1;
      for (const p of all) {
        if (p === o || p.owner === 'player' || gap(p, o) > 14000) continue;
        GAME._streamGuardsIn(p); const go = p._ships.filter(a => a.hp.hull > 0);   // the game takes the rest off the map again
        for (const a of go.slice(0, Math.ceil(go.length / 2))) {
          const rec = p.guardRecs[a._guardIdx]; rec.alive = false; rec.at = GAME.clock(); p._ships.splice(p._ships.indexOf(a), 1); now.away.push({ a, rec }); delete a._outpostId;
          a.home = { kind: 'base', x: o.x, y: o.y }; a.groupId = 'help_' + p.id; a.state = 'ALERT'; a.aggro = true; run.note.helped = (run.note.helped || 0) + 1;
        }
      }
    }
    // Nobody fights for half a minute: the helpers that live are back at their own places, and the next attack is a new call.
    now.t = s.aliens.some(a => a.state === 'COMBAT') ? 0 : now.t + dt; if (now.t < 30 || !now.called.size) return;
    for (const { a, rec } of now.away) if (a.hp.hull > 0) { rec.alive = true; rec.frac = (a.hp.armor + a.hp.hull) / (a.hp.armorMax + a.hp.hullMax); rec.at = GAME.clock(); s.aliens.splice(s.aliens.indexOf(a), 1); }
    now.away = []; now.called.clear();
  }
  // plan: which places in which order; 'lure' fights outside the reach of the platform's gun, 'in' where the enemy is
  const at = p => p === 'main' ? now.main : now.outer[p], done = p => !at(p) || at(p).owner === 'player';
  const scene = o => { const sc = { limit: 1500, ...o }; sc.place = place(sc); sc.outposts = outposts; sc.tick = tick; sc.won = () => sc.plan.every(done); return sc; };
  return { scene, at, done, unit, gap, places: () => [now.main, ...now.outer], get now() { return now; } };
})();
globalThis.SECTORS = SECTORS;
