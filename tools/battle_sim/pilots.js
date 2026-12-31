// The pilots. They only do what a player's hands can: thrust, tap a module, pick a target, three times a second.
//   none     guns on, no other module            all      every module on, tapped again whenever it is ready
//   managed  each module when it does the most   flee     flies home from the first moment as on a phone: a tap at the edge of the screen, then the next
//                                                stick    the same with the course held by hand
//   careful  managed, and from under half of armour and hull or a quarter of the tank on as flee
//   leave    managed, and from under 40 % of the shield on as flee
//   turn     to the main outpost of a sector, and from the first hit on as flee
//   siege    there too, and shoots at the platform, whatever its guards do
//   raid     a whole sector (sectors.js): the places of the plan in turn, each fight as managed; home to the berth when fuel or hull run low, then back
//   idle     there too, guns on, no other module, and never home
const PILOTS = (() => {
  const near = (a, b) => Math.hypot(a.x - b.x, a.y - b.y), sum = hp => hp.shield + hp.armor + hp.hull;
  // When a module earns its fuel. c: what the pilot sees (look()).
  const WHEN = {
    shield_regen: c => c.hot && c.need(1.3) && c.hp.shield < c.hp.shieldMax * 0.3 && (!SITES.parts().length || c.hp.armor < c.hp.armorMax * 0.8),   // the tank has to last for a whole site
    armor_repair: c => c.hot && c.need(1.5) && c.hp.armor < c.hp.armorMax * 0.55,
    reactive_hardener: c => c.need(1.5) && c.firing >= 2,
    evade_boost: c => c.inbound || (c.firing >= 1 && c.hp.shield < c.hp.shieldMax * 0.35),
    afterburner: c => c.goal > 500 && !SITES.parts().length,   // at a site it is kept for the way out
    stasis_web: c => c.locked && (c.tgt.state === 'RETREAT' || c.goal > -80 && c.away),
    emp_bomb: c => c.need(1.5) && c.locked && c.firing >= 3,
    heavy_torpedo: c => c.need(2) && c.inReach && sum(c.tgt.hp) > 250,
    cluster_bomb: c => c.need(2) && c.inReach && c.foes.filter(a => near(a, c.tgt) < 280).length >= 2,
    target_painter: c => c.need(2) && c.inReach && c.fast(c.tgt) > 60 && sum(c.tgt.hp) > 150,
    overload_pulse: c => c.need(2) && c.inReach && sum(c.tgt.hp) > 200,
    energy_neut: c => c.need(2) && c.inReach && c.firing >= 1 && sum(c.tgt.hp) > 200,
    shield_vamp: c => c.need(2) && c.inReach && c.tgt.hp && c.tgt.hp.shield > 40 && c.gap('shield') > 150,
    armor_vamp: c => c.need(2) && c.inReach && c.tgt.hp && c.tgt.hp.armor > 40 && c.gap('armor') > 100,
    point_defense: c => c.inbound,
    damage_control: c => c.hot && c.hp.armor < c.hp.armorMax * 0.5 && c.hp.shield < 50,
  };

  function look(run) {
    const s = GAME.state, parts = SITES.parts(), live = run.foes.filter(a => a.state !== 'DEAD' && a.hp.hull > 0 && s.aliens.includes(a)), awake = live.filter(a => a.state !== 'IDLE');
    const c = { s, hp: s.hp, foes: live, awake, gap: l => s.hp[l + 'Max'] - s.hp[l], fast: a => Math.hypot(a.vx || 0, a.vy || 0) };
    c.firing = awake.filter(a => a.state === 'COMBAT' && a.weapon && near(a, s) < a.weapon.weapon.range).length + parts.filter(q => q.sees).length; c.hot = c.firing > 0 || s.hp._sinceHit < 4;
    // Will the ship outlast them? The rates of the fight so far; under k times the time it takes, it needs help.
    const mark = run.mark || { t: 0, took: 0, dealt: 0 }, mine = sum(s.hp), theirs = live.reduce((v, a) => v + sum(a.hp), 0) + parts.reduce((v, q) => v + q.armour + q.hull, 0); c.took = run.taken[0] + run.taken[1] + run.taken[2]; c.dealt = run.foePool - theirs;
    const took = c.took - mark.took, dealt = Math.max(1, c.dealt - mark.dealt); c.need = k => run.t - mark.t > 5 && mine / (took || 1) < k * theirs / dealt;
    c.inbound = (s.skillShots || []).some(p => p.hostile && near(p, s) < 420) || (s.empShots || []).some(p => near(p, s) < 420) || (s.empTorpedoes || []).some(p => near(p, s) < 500) || parts.length > 0 && SITES.now.fight.missiles.some(m => near(m, s) < 300) || parts.some(q => q.mode === 'warn' && q.modeT > 0.6 && near(q, s) < 650);
    return c;
  }
  const slots = () => ForgeEquipment.getSkillState().map((k, i) => ({ ...k, i })).filter(k => k.item);
  const set = (run, k, on) => { if (k.active !== on) { GAME.toggleSkill(k.i); if (on) run.used[k.item.base] = (run.used[k.item.base] || 0) + 1; } };

  // Which enemy: the one it has, until it is gone or out of reach; else the nearest, the soft ones first.
  function pick(run, c) {
    if (run.pilotKind === 'siege') { const o = SECTORS.at(run.sc.plan[0]); if (near(o, c.s) > c.s.derived.scanRange) return null; if (ForgeCombat.getLock().targetId !== o.id) GAME.lockAlien(o); return { ...o, vx: 0, vy: 0, hp: { shield: o.shield, armor: o.armor, hull: o.hull } }; }
    const part = SITES.pick(c); if (part) { if (ForgeCombat.getLock().targetId !== part.id) GAME.selectScanTarget(part.id, { quiet: true }); return part; }
    const lock = ForgeCombat.getLock().targetId, now = lock != null && GAME.findCombatTarget(lock), scan = c.s.derived.scanRange;
    if (now && !now.part && near(now, c.s) < scan) return now;
    const can = c.foes.map(a => GAME.findCombatTarget(a.id) || ForgeFaction.liveSubsystems(a)[0]).filter(Boolean); can.sort((a, b) => near(a, c.s) + sum(a.hp) * 0.15 - near(b, c.s) - sum(b.hp) * 0.15);
    const t = can[0]; if (t && near(t, c.s) < scan) { GAME.lockAlien(t); return GAME.findCombatTarget(t.id); } return t || null;
  }
  const thrust = (s, x, y) => { const d = Math.hypot(x - s.x, y - s.y) || 1; input.ax = (x - s.x) / d; input.ay = (y - s.y) / d; };

  function make(kind, run) {
    let wait = 0, go = null; const idle = kind === 'none' || kind === 'idle', raid = ['raid', 'turn', 'siege', 'idle'].includes(kind) && raider(run), manage = kind === 'managed' || kind === 'careful' || kind === 'leave' || !!raid && !idle; let away = kind === 'flee' || kind === 'stick';
    return dt => {
      const s = GAME.state; wait -= dt; if (raid && raid(dt)) return;
      if (!away && (kind === 'careful' && (s.fuel < s.fuelMax * 0.25 || s.hp.armor + s.hp.hull < 0.5 * (s.hp.armorMax + s.hp.hullMax)) || kind === 'leave' && s.hp.shield < 0.4 * s.hp.shieldMax || kind === 'turn' && run.taken.some(v => v > 0))) { away = run.flee = true; if (SITES.now === s.sites[0]) SITES.wayOut(run); for (const k of slots()) if (k.active) GAME.toggleSkill(k.i); }
      if (away) { if (wait <= 0 && SITES.shut(run)) { SITES.wayOut(run); s.tapFlyDest = null; } if (kind === 'stick') thrust(s, run.home.x, run.home.y); else { s.tapFly = true; if (wait <= 0 && !(s.tapFlyDest && near(s.tapFlyDest, s) > 200)) tap(s, run.home.x, run.home.y); } if (wait <= 0) { wait = 0.3; getAway(run); } return; } if (go) { if (near(go, s) > go.r) thrust(s, go.x, go.y); }
      if (wait > 0) return; wait = 0.3; go = null;
      const c = look(run), t = c.tgt = pick(run, c), all = slots(), guns = all.filter(k => k.item.weapon), reach = Math.min(...guns.map(k => t && t.part ? GAME.gunReach(k.item, t) : k.item.weapon.range), s.derived.scanRange);
      c.goal = t ? near(t, s) - reach : 0; c.locked = !!t && ForgeCombat.isLocked(); c.inReach = c.locked && c.goal < 0; c.away = !!t && t.vx * (t.x - s.x) + t.vy * (t.y - s.y) > 60 * near(t, s);
      if (t && near(t, s) > reach * 0.8) go = { x: t.x + (t.vx || 0) * 0.5, y: t.y + (t.vy || 0) * 0.5, r: reach * 0.6 };
      if (raid) go = raid.go(c, go); go = SITES.go(c, reach) || go;
      for (const g of guns) set(run, g, !manage || !t || useful(g, guns, t, s));
      if (idle) return;
      for (const k of all) { const sk = k.item.skill; if (!sk) continue; if (kind === 'all') { set(run, k, true); continue; }
        const f = WHEN[sk.skill_fn], ready = k.cooldownRemaining <= 0, spare = s.fuel > s.fuelMax * 0.12; if (!f) continue;
        if (sk.once) { if (ready && spare && !k.active && f(c, sk)) set(run, k, true); else if (k.active && !f(c, sk)) set(run, k, false); } else set(run, k, spare && !!f(c, sk)); }
    };
  }
  // The raid. Returns true while it flies by itself (home, at the berth); raid.go: where to be in a fight.
  function raider(run) {
    const s = GAME.state, { at, done, unit } = SECTORS, plan = SECTORS.plan(run.sc), lure = run.sc.lure, trick = run.sc.feint; let home = false, dock = 0, feint = trick != null, wait = 0;
    const next = () => plan.find(p => !done(p)), low = () => run.pilotKind !== 'idle' && (s.fuel < s.fuelMax * 0.2 || s.hp.hull < s.hp.hullMax * 0.55 || s.hp.shield < 1 && s.hp.armor < s.hp.armorMax * 0.15);
    const raid = dt => {
      if (dock > 0) { dock -= dt; Object.assign(s, { x: run.home.x, y: run.home.y, vx: 0, vy: 0, invuln: 1 }); if (dock <= 0) { for (const l of ['shield', 'armor', 'hull']) s.hp[l] = s.hp[l + 'Max']; s.fuel = s.fuelMax; s.fuelOut = false; run.trips++; feint = trick != null; wait = 0; const c = look(run); run.mark = { t: run.t, took: c.took, dealt: c.dealt }; } return true; }
      if (!home && low()) { home = true; ForgeCombat.clearLock(); for (const k of slots()) if (k.active) GAME.toggleSkill(k.i); }
      if (!home) return false; thrust(s, run.home.x, run.home.y); if (near(run.home, s) < CONFIG.dockR) { home = false; dock = 20; } return true;
    };
    raid.go = (c, go) => {
      if (feint) {   // wake an outer place until it calls, give the helpers time to leave the main one, then go there
        const p = at(trick); if (done(trick)) feint = false; else if (p.called && (wait += 0.3) > 8) { feint = false; ForgeCombat.clearLock(); } else return { x: p.x, y: p.y, r: 700 };
      }
      const o = at(next()); if (!o) return go; const seen = c.awake.filter(a => near(a, s) < 2500), left = o._ships.some(a => a.hp.hull > 0) || !o.streamed;
      if (!left && (!seen.length || o !== SECTORS.now.main)) return { x: o.x, y: o.y, r: 40 };       // nobody left of its own: take it, so it calls no more
      const u = unit(o, run.home), edge = { x: o.x + u.x * (o.turretRange + 450), y: o.y + u.y * (o.turretRange + 450), r: 150 };
      if (!seen.length) return { x: o.x, y: o.y, r: 700 };                                             // in, until they wake
      const out = lure && seen.length > 3;                                                             // a few it fights where they are
      if (out && near(s, o) < o.turretRange + 150) return edge;                                        // out again, they follow
      return out && go && near(go, o) < o.turretRange + 150 ? edge : go;
    };
    return raid;
  }
  // A tap as far that way as the free part of the screen goes, at the zoom the game starts with.
  function tap(s, x, y) { const o = GAME.S(s.x, s.y), ox = o.x - CONFIG.W / 2, oy = o.y - CONFIG.H / 2, dx = x - s.x, dy = (y - s.y) * CONFIG.pitch, room = (d, at, max) => Math.abs(d) < 1e-9 ? 1e9 : (max - Math.sign(d) * at) / Math.abs(d), k = Math.max(0, Math.min(room(dx, ox, 185), room(dy, oy, 280), s.cam.zoom)); return GAME.setTapFlyDest(o.x + dx * k, o.y + dy * k); }
  // Away: burn and evade whenever ready, the shield when it pays.
  function getAway(run) { const c = look(run); for (const k of slots()) { const f = k.item.skill && k.item.skill.skill_fn; if (f === 'afterburner' || f === 'evade_boost') { if (k.cooldownRemaining <= 0) set(run, k, true); } else if (f === 'shield_regen') set(run, k, WHEN[f](c, k.item.skill)); } }
  // A gun that can hardly hurt the layer that is up wastes fuel, if another gun can.
  function useful(g, guns, t, s) {
    if (!t.hp || typeof t.hp === 'number') return true; const layer = t.hp.shield > 1 ? 'dmgShield' : t.hp.armor > 1 ? 'dmgArmor' : 'dmgHull', worth = k => k.item.weapon[layer] / Math.max(1, k.item.weapon.fuelPerShot), best = Math.max(...guns.map(worth));
    return worth(g) >= best * 0.3;
  }
  return { make, look, WHEN, near };
})();
globalThis.PILOTS = PILOTS;
