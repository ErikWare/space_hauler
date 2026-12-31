// Armed heavy body sites: the game's own sites with their guards, one after the other by the seed, and how a sensible player flies there.
//   SITES.scene({ ship, ..., danger, bare, only, calm })   a scenario at the armed sites of that danger; bare: without their guards; only(site): which of them; calm: at those without guns, guards only
// The pilot: the guards first, outside the reach of the turrets, for they follow; then the part that can be hurt, circling, with clear sight of it; away from the site when it leaves.
const SITES = (() => {
  const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y); let now = null;
  const mine = () => now._ships.filter(a => a.hp.hull > 0 && a.state !== 'DEAD'), parts = () => now && GAME.state.sites[0] === now && now.fight.phase === 'fight' ? now.fight.parts.filter(q => !q.dead) : [], guns = () => parts().filter(q => q.turret);

  function scene(o) {
    const sc = { limit: 400, home: 5000, pilots: ['careful', 'leave'], ...o };
    sc.place = (s, seed) => {
      const list = s.sites.filter(t => t.fight.armed === !sc.calm && t.dangerLevel === sc.danger && (!sc.only || sc.only(t))); now = list[seed % list.length]; now.discovered = true; if (sc.bare) now.guardRecs.forEach(r => { r.alive = false; }); rest = false; stay = null;
      const a = (seed * 0.618034 % 1) * TAU; return { x: now.x + Math.cos(a) * (now.r + 1100), y: now.y + Math.sin(a) * (now.r + 1100) };   // from every side
    };
    sc.sites = () => [now]; sc.won = () => GAME.siteGarrisonClear(now); return sc;
  }
  // Out of here: the clear way that leads away from the middle, and no turret or missile near any more.
  function wayOut(run) { const s = GAME.state, f = now.fight, out = Math.atan2(s.y - now.y, s.x - now.x); for (let i = 0; i < 24; i++) { const a = out + (i % 2 ? 1 : -1) * (i + 1 >> 1) * TAU / 24, x = s.x + Math.cos(a) * 1500, y = s.y + Math.sin(a) * 1500; if (free(s, { x, y })) { run.home = { x: s.x + Math.cos(a) * 5000, y: s.y + Math.sin(a) * 5000 }; return; } } run.home = { x: s.x + Math.cos(out) * 5000, y: s.y + Math.sin(out) * 5000 }; }
  const shut = run => !!now && GAME.state.sites[0] === now && !free(GAME.state, toward(GAME.state, run.home, 260));   // a rock came in the way
  const toward = (a, b, d) => { const l = gap(a, b) || 1; return { x: a.x + (b.x - a.x) / l * d, y: a.y + (b.y - a.y) / l * d }; };
  const gone = () => !now || GAME.state.sites[0] !== now || gap(GAME.state, now) > now.r + 700 && !now.fight.missiles.length;

  // Room for the ship from a to b?
  function free(a, b) { const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy || 1; return now.fight.bodies.every(q => { if (gap(a, q) < q.r + 36) return (q.x - a.x) * dx + (q.y - a.y) * dy < 0; const t = Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / l2)); return Math.hypot(a.x + dx * t - q.x, a.y + dy * t - q.y) > q.r + 34; }); }
  const open = p => now.fight.bodies.every(q => gap(p, q) > q.r + 40);
  // The next leg towards p: straight, or by the corner that costs least.
  function leg(s, p) {
    if (free(s, p)) return p; let best = null, least = 1e9;
    for (const q of now.fight.bodies) for (let i = 0; i < 8; i++) { const c = { x: q.x + Math.cos(i * TAU / 8) * (q.r + 62), y: q.y + Math.sin(i * TAU / 8) * (q.r + 62) }; if (!open(c) || !free(s, c)) continue; const d = gap(s, c) + gap(c, p) + (free(c, p) ? 0 : 400); if (gap(s, c) > 40 && d < least) { least = d; best = c; } }
    return best || p;
  }
  // Where to be: { x, y, r }, or null for the usual place at an enemy ship.
  let side = 1, rest = false, stay = null;
  function go(c, reach) {
    const s = GAME.state, t = c.tgt; if (!guns().length && !parts().length || !t) return null;
    if (!t.part) {   // a guard: out where no turret reaches, for it comes along
      const near = p => guns().reduce((m, q) => Math.min(m, gap(q, p)), 1e9), d = gap(s, now) || 1; if (near(s) > 700 && near(t) > 650 || !fighting().length) return null;
      return { ...leg(s, toward(now, s, 1250)), r: 30 };
    }
    // A shield that is down comes back for nothing out there, and what is broken stays broken.
    if (s.hp.shield < s.hp.shieldMax * 0.3) rest = true; if (s.hp.shield > s.hp.shieldMax * 0.95) rest = false; if (rest) { const d = gap(s, now) || 1; return { ...leg(s, toward(now, s, 1250)), r: 30 }; }
    const q = t.part, base = now.fight.bodies[q.on].r + 60, seen = p => guns().filter(g => g !== q && gap(g, p) < now.fight.range(g) + 20 && now.fight.block(g.x, g.y, p.x, p.y, [g.on]) === 1).length, at = Math.atan2(s.y - q.y, s.x - q.x);
    const can = p => gap(p, q) < reach * 0.95 && open(p) && now.fight.block(p.x, p.y, q.x, q.y, [q.on]) === 1;
    if (!q.turret) {   // a building does not shoot: where no turret sees the ship it stays, if there is such a place; stay: do not think it over every time
      if (stay && stay.q === q && can(stay) && stay.n === seen(stay)) { if (!stay.n || gap(stay, s) > 60) return { ...leg(s, stay), r: can(s) ? 25 : 5 }; } let least = 1e9; stay = null;
      for (let i = 0; i < 32; i++) for (const r of [0.9, 0.7, 0.5]) { const a = i * TAU / 32, d = Math.max(reach * r, base), p = { x: q.x + Math.cos(a) * d, y: q.y + Math.sin(a) * d, q }; if (!can(p)) continue; p.n = seen(p); const cost = p.n * 900 + gap(p, s) + (p.n && gap(p, s) < 150 ? 600 : 0); if (cost < least) { least = cost; stay = p; } }
      return stay && { ...leg(s, stay), r: can(s) ? 25 : 5 };
    }
    for (const k of [side, -side]) for (let i = 1; i < 13; i++) for (const r of [0.8, 0.56, 0.4]) { const a = at + k * i * TAU / 24, d = Math.max(reach * r, base), p = { x: q.x + Math.cos(a) * d, y: q.y + Math.sin(a) * d }; if (can(p) && (i > 3 || free(s, p))) { side = k; return { ...leg(s, p), r: 20 }; } }   // round a turret, it turns slowly
    return null;
  }
  const fighting = () => mine().filter(a => a.state !== 'RETREAT' && a.state !== 'HOME' && a.state !== 'IDLE');
  // The part to go for, once no guard fights; which one, the lock of the game says by itself.
  function pick(c) { if (!parts().length || fighting().length || mine().length && !now.provoked) return null; const q = now.fight.next(GAME.state); return q ? GAME.siteTarget(now, q) : null; }
  return { scene, parts, pick, go, gone, shut, wayOut, get now() { return now; } };
})();
globalThis.SITES = SITES;
