// Whole sectors: a strong place (main) and the outposts nearest to it, all from the game's own map, garrisons and turrets by the game's rules.
// What the game does not have yet and SH-94 tries out is here and only here, switched on by a scenario's `try`:
//   squads   so many more squads of the usual size for that danger at the main place, killed ships stay away as at an outpost
//   grade    the ships of the main place are those of so many dangers more
//   help     a place under attack calls the others: each within 14000 u sends half of what it has there; what falls is missing at its own place
//   yard     while the main place misses ships, every outer place still standing sends it a new one after so many seconds; it flies in from there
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
      now = { sc, main, outer, called: new Set(), away: [], t: 0, due: 0 }; return { x: main.x + u.x * 9000, y: main.y + u.y * 9000 };
    };
  }
  function outposts(s) {
    const { sc, main, outer } = now; outer.slice(0, sc.cut || 0).forEach(o => { o.owner = 'player'; o.guardRecs.forEach(r => { r.alive = false; r.frac = 0; }); });
    if (sc.try && sc.try.grade) main.dangerLevel = Math.min(9, main.dangerLevel + sc.try.grade);
    if (sc.try && sc.try.squads) for (let i = CONFIG.spawn.ships[main.dangerLevel - 1] * (1 + sc.try.squads) - main.guardRecs.length; i > 0; i--) main.guardRecs.push({ frac: 1, alive: true, at: 0 });
    return [main, ...outer];
  }
  const standing = () => now.outer.filter(o => o.owner !== 'player');

  // New ships for the main place, one at a time, from the nearest outer place that stands.
  function supply(run, every, dt) {
    const o = now.main, n = standing().length; GAME._noteGuards(o); const i = o.guardRecs.findIndex(r => !r.alive && !now.away.some(h => h.rec === r && h.a.hp.hull > 0));
    if (!n || i < 0) { now.due = 0; return; } if ((now.due += n * dt / every) < 1) return; now.due = 0;
    const rec = o.guardRecs[i], d = o.dangerLevel; Object.assign(rec, { alive: true, frac: 1, at: GAME.clock() }); run.note.sent = (run.note.sent || 0) + 1; if (!o.streamed) return;
    const u = unit(o, standing().sort((a, b) => gap(a, o) - gap(b, o))[0]);
    add(o, i, { x: o.x + u.x * 3000, y: o.y + u.y * 3000 }, 'yard_' + run.note.sent, true);
  }
  function add(o, i, at, group, awake) {
    const a = applyDangerToShip(ForgeFaction.generateGroup(o.faction, o, { rng: Math.random, followerCount: 1, danger: o.dangerLevel }).followers[0], o.dangerLevel), rec = o.guardRecs[i];
    Object.assign(a, { ...at, _outpostId: o.id, _guardIdx: i, home: awake ? { kind: 'base', x: o.x, y: o.y } : { kind: 'outpost', ...at }, groupId: group }); for (const l of ['shield', 'armor', 'hull']) a.hp[l] *= rec.frac;
    o._ships = o._ships.filter(b => b._guardIdx !== i); o.capturable = false; if (awake) ForgeFaction.activateGroup(a, [a]); o._ships.push(a); GAME.state.aliens.push(a);
  }
  // The game sends one squad to a place; the others stand on the far sides of it, each its own squad with its own sight.
  function extra(o) {
    if (!o.streamed) { now.full = false; return; } if (now.full || o.owner === 'player') return; now.full = true; const size = CONFIG.spawn.ships[o.dangerLevel - 1];
    o.guardRecs.forEach((r, i) => { if (!r.alive || o._ships.some(a => a._guardIdx === i)) return; const k = Math.floor(i / size), w = k * TAU / 3 + i; add(o, i, { x: o.x + Math.cos(k * TAU / 3) * 600 + Math.cos(w) * 120, y: o.y + Math.sin(k * TAU / 3) * 600 + Math.sin(w) * 120 }, 'squad_' + o.id + k); });
  }

  function tick(run, dt) {
    const s = GAME.state, T = now.sc.try || {}, all = [now.main, ...now.outer];
    if (T.squads) extra(now.main);
    if (T.yard && now.main.owner !== 'player') supply(run, T.yard, dt);
    if (!T.help) return;
    for (const o of all) {
      if (o.owner === 'player' || now.called.has(o) || !o._ships.some(a => a.state === 'COMBAT')) continue;
      now.called.add(o); run.note.calls = (run.note.calls || 0) + 1;
      for (const h of now.away) if (h.from === o && h.a.hp.hull > 0) { h.a.home = { kind: 'base', x: o.x, y: o.y }; h.a.state = 'HOME'; }   // its own ships turn round and fly back
      for (const p of all) {
        if (p === o || p.owner === 'player' || gap(p, o) > 14000) continue;
        GAME._streamGuardsIn(p); const go = p._ships.filter(a => a.hp.hull > 0);   // the game takes the rest off the map again
        for (const a of go.slice(0, Math.ceil(go.length / 2))) {
          const rec = p.guardRecs[a._guardIdx]; rec.alive = false; rec.at = GAME.clock(); p._ships.splice(p._ships.indexOf(a), 1); now.away.push({ a, rec, from: p }); delete a._outpostId;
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
