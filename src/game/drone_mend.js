/*=== HARNESS:DRONE_MEND =====================================================*/
// Repair drones: whom they mend, with what, how fast. The numbers are CONFIG.mend. The player's fleet and a battle
// opponent's run through the same tick(), so neither side has a rule the other lacks.
//
//   A repair module mends hull and armour (of the ship) or hull (of a drone), a shield module shields.
//   Order: the ship, tank drones, attack drones, other repair drones, outpost guards. Among equals the most hurt.
//   In a fight the rate on any one friend is capped, whoever mends it, on a drone lower than on the ship. After it, a round without the cap until all
//   are whole. A drone mends itself only after a fight and only when it is the last one hurt.
//   Shield modules on Attack and Tank drones charge the ship's shield, under the same cap.
//   mendSelf(): drones that withdrew, and guards at an outpost, under a cap of their own.
//
// job(d) is what a drone is doing now, or null: { to, ship, hull, shield, rate, visit }. to is the friend (ship: it is
// the ship itself, the state object or the battle pilot), hull and shield say which beams are on, rate is points a
// second, visit asks the pilot to fly to it. Renderers read it as DronePilot.view(d).mend. Nothing of this is saved.
//
// Cost: who is hurt and who goes where is worked out CONFIG.mend.think times a second, from one list shared by all
// drones; every frame only adds up and pays out. Records are kept and reused: a frame creates no objects.
const DroneMend = (() => {
  const { min, max, hypot } = Math;
  const jobs = new WeakMap(), sides = new WeakMap(), friends = new WeakMap();
  const RANK = { tank: 1, attack: 2, repair: 3 }, GUARD = 4;

  // Points a second. The active modules carry the amount of one use, so theirs is spread over the time between uses.
  const perSecond = m => { const k = m.srcItem && m.srcItem.skill; return (m.amount || 0) / (k && k.regen_amount && k.cooldown_ms ? k.cooldown_ms / 1000 : 1); };
  function load(o, d) {
    o.canHull = o.canShield = 0;
    if (d.loadout) for (const m of d.loadout) if (m) { if (m.type === "repair") o.canHull += perSecond(m); else if (m.type === "remote" || m.type === "utility") o.canShield += perSecond(m); }
    return o;
  }
  const power = d => load({}, d), able = d => { const p = power(d); return p.canHull + p.canShield > 0; };

  // One shape for ship, drone and guard: what is there, what could be, and what is asked of it this frame.
  function friend(ref, rank) {
    let f = friends.get(ref);
    if (!f) friends.set(ref, f = { ref, rank, hull: 0, hullMax: 0, shield: 0, shieldMax: 0, was: -1, askHull: 0, askShield: 0, round: false, k: 0 });
    f.rank = rank; return read(f);
  }
  function read(f) {
    const r = f.ref, h = r.hp;
    if (f.rank === 0) { f.hull = h.hull + h.armor; f.hullMax = h.hullMax + h.armorMax; f.shield = h.shield; f.shieldMax = h.shieldMax; }
    else { f.hull = h; f.hullMax = r.maxHp; f.shield = r.shield || 0; f.shieldMax = r.maxShield || 0; }
    return f;
  }
  // Share missing of what this drone could give back.
  function missing(f, j) {
    const top = (j.canHull ? f.hullMax : 0) + (j.canShield ? f.shieldMax : 0), have = (j.canHull ? min(f.hull, f.hullMax) : 0) + (j.canShield ? min(f.shield, f.shieldMax) : 0);
    return top > 0 ? 1 - have / top : 0;
  }
  function give(G, f, hull, shield) {
    const r = f.ref, h = r.hp;
    if (f.rank === 0) {
      h.shield = min(max(h.shield, h.shieldMax), h.shield + shield);
      const a = min(hull, max(0, h.hullMax - h.hull)); h.hull += a; h.armor = min(max(h.armor, h.armorMax), h.armor + hull - a);
    } else G._setDronePools(r, shield ? min(f.shieldMax, f.shield + shield) : null, hull ? min(f.hullMax, f.hull + hull) : null);
  }

  // One per ship, kept by the ship. The caller sets fleet every tick, and foe, cap, guards when due() says so.
  function side(ship) {
    let q = sides.get(ship);
    if (!q) sides.set(ship, q = { ship, fleet: null, guards: [], foe: false, cap: 1, burning: false, fight: false, t: 0, next: 0, hurtAt: -1e9, away: 0, x: ship.x, y: ship.y, list: [] });
    return q;
  }
  const due = q => q.t >= q.next;
  const flies = (G, d) => G.onWing(d) && d.hp > 0;
  function idle(j) { j.to = null; j.f = null; j.hull = j.shield = j.visit = j.near = j.self = false; j.rate = 0; }

  // Whom to mend: a few times a second.
  function think(G, q) {
    const C = CONFIG.mend, ship = q.ship, list = q.list; list.length = 0;
    list.push(friend(ship, 0));
    for (const d of q.fleet) if (flies(G, d) && hypot(d.x - ship.x, d.y - ship.y) <= C.near) list.push(friend(d, RANK[G.droneClass(d)]));
    for (const d of q.guards) if (d.hp > 0 && hypot(d.x - ship.x, d.y - ship.y) <= C.near) list.push(friend(d, GUARD));
    for (const d of q.fleet) {
      let j = jobs.get(d);
      if (!j) { jobs.set(d, j = { to: null, f: null, ship: false, hull: false, shield: false, rate: 0, visit: false, since: 0, near: false, self: false, repairs: false, canHull: 0, canShield: 0 }); }
      if (!flies(G, d)) { idle(j); continue; }
      load(j, d); j.repairs = G.droneClass(d) === "repair";
      if (!j.repairs) { idle(j); j.canHull = 0; if (j.canShield) { j.canShield *= C.share; j.f = list[0]; j.to = ship; j.ship = true; } continue; }
      let best = null, gone = 0, now = null, left = 0;
      if (j.canHull || j.canShield) for (const f of list) {
        if (f.ref === d) continue;
        const g = missing(f, j); if (g <= 1e-6) continue;
        if (f === j.f) { now = f; left = g; } else if (q.fight && g <= C.start) continue;
        if (!best || f.rank < best.rank || f.rank === best.rank && g > gone) { best = f; gone = g; }
      }
      // stay with a patient for a while, unless the ship is in danger
      const sos = best && best.rank === 0 && gone > 1 - C.low;
      let f = !now || sos || q.t - j.since >= C.hold && (best.rank < now.rank || gone > left + 0.15) ? best : now, self = false;
      if (!f && !q.fight && (j.canHull || j.canShield)) { const me = friends.get(d); if (me && list.includes(me) && missing(me, j) > 1e-6) { f = me; self = true; } }
      if (!f) { idle(j); continue; }
      if (f !== j.f || self !== j.self) { j.f = f; j.to = f.ref; j.ship = f.rank === 0; j.self = self; j.since = q.t; j.near = false; }
      // from its place in the wing while the beam reaches, else beside the patient; on the round always beside it
      j.near = f.rank > 0 && !self && (j.near || !q.fight || hypot(f.ref.x - d.x, f.ref.y - d.y) > C.range * 0.8);
      j.visit = j.near && q.away <= 0 && hypot(d.x - ship.x, d.y - ship.y) < C.near;
    }
  }

  function tick(G, q, dt) {
    const C = CONFIG.mend, ship = q.ship, h = ship.hp;
    let look = due(q);   // before the clock moves on, as the caller asked it
    q.t += dt;
    // a warp or an afterburner: nobody sets out for a patient until the wing has caught up
    if (q.burning || hypot(ship.x - q.x, ship.y - q.y) > 1500) { q.away = 2; look = true; } else q.away = max(0, q.away - dt);
    q.x = ship.x; q.y = ship.y;
    if (!(h.hull > 0)) { stop(q.fleet); q.next = 0; return; }
    if (h._sinceHit < dt * 1.5) q.hurtAt = q.t;
    for (const f of q.list) { read(f); if (f.was >= 0 && f.hull + f.shield < f.was - 0.01) q.hurtAt = q.t; f.askHull = f.askShield = 0; f.round = false; }
    q.fight = q.foe || q.t - q.hurtAt < C.quiet;
    if (look) { think(G, q); q.next = q.t + 1 / C.think; }

    for (const d of q.fleet) {
      const j = jobs.get(d), f = j && j.f; if (!f) continue;
      const reach = flies(G, d) && (f.rank === 0 || f.ref.hp > 0) && !(j.self && q.fight) && hypot(f.ref.x - d.x, f.ref.y - d.y) <= C.range;
      j.hull = reach && j.canHull > 0 && f.hull < f.hullMax; j.shield = reach && j.canShield > 0 && f.shield < f.shieldMax; j.rate = 0;
      if (j.hull) f.askHull += j.self ? f.hullMax * C.lone : j.canHull;
      if (j.shield) f.askShield += j.self ? f.shieldMax * C.lone : j.canShield;
      if (j.repairs && !j.self && (j.hull || j.shield)) f.round = !q.fight;
    }
    for (const f of q.list) {
      const x = f.askHull + f.askShield;
      if (x > 0) {
        const cap = q.cap * (f.rank ? C.droneCap : 1), k = q.fight ? cap / (cap + x) : 1;
        const hull = f.askHull * k + (f.round && f.askHull ? f.hullMax * C.after : 0), shield = f.askShield * k + (f.round && f.askShield ? f.shieldMax * C.after : 0);
        f.k = (hull + shield) / x; give(G, f, hull * dt, shield * dt);
      }
      read(f); f.was = f.hull + f.shield;
    }
    for (const d of q.fleet) {
      const j = jobs.get(d); if (!j || !j.hull && !j.shield) continue;
      j.rate = j.f.k * ((j.hull ? j.self ? j.f.hullMax * C.lone : j.canHull : 0) + (j.shield ? j.self ? j.f.shieldMax * C.lone : j.canShield : 0));
    }
  }

  // Drones that withdrew mend themselves with their own modules, on the spot, repair for hull and utility for shield.
  // All of them share one cap, by the same formula; after a fight each also gets a share of its pool.
  const own = (m, type) => m && m.type === type ? perSecond(m) : 0;
  function mendSelf(drones, out, cap, fight, dt) {
    const C = CONFIG.mend; let x = 0;
    for (const d of drones) if (out(d) && d.hp > 0) for (const m of d.loadout || []) x += (d.hp < d.maxHp ? own(m, "repair") : 0) + (d.shield < d.maxShield ? own(m, "utility") : 0);
    if (!x) return;
    const k = cap * C.self / (cap * C.self + x), more = fight ? 0 : C.after;
    for (const d of drones) if (out(d) && d.hp > 0) {
      let h = 0, q = 0; for (const m of d.loadout || []) { h += own(m, "repair"); q += own(m, "utility"); }
      if (h) d.hp = min(d.maxHp, d.hp + (h * k + d.maxHp * more) * dt); if (q) d.shield = min(d.maxShield, d.shield + (q * k + d.maxShield * more) * dt);
    }
  }

  function job(d) { const j = d.role === "escort" ? jobs.get(d) : null; return j && j.to ? j : null; }
  function stop(drones) { for (const d of drones || []) { const j = jobs.get(d); if (j) idle(j); } }
  return { power, able, side, due, tick, mendSelf, job, stop };
})();

Object.assign(GAME, {
  droneMendSelfTest() {
    const fails = [], check = (c, m) => { if (!c) fails.push("FAIL: " + m); };
    const real = this.state, realNow = this._nowMs, C = CONFIG.mend, H = 1 / 60, M = DroneMend;
    const FIX = { type: "repair", name: "R", amount: 7 }, SHD = { type: "remote", name: "S", amount: 9 }, GUN = { type: "weapon", name: "G", dmg: 2, fireRate: 1 };
    const item = (fn, amount, ms) => ({ amount, type: fn, name: fn, srcItem: { skill: { regen_amount: amount, cooldown_ms: ms } } });
    let s, id = 970000, clock = 5e6;
    const drone = (cls, mods, tier = 0) => { const q = DRONES.tiers[tier]; return { id: id++, tier, cls, role: "escort", state: "follow", x: s.x, y: s.y, vx: 0, vy: 0, wcd: 1e9, targetAlienId: null,
      hp: q.maxHp, maxHp: q.maxHp, shield: q.maxShield, maxShield: q.maxShield, fuel: 80, maxFuel: 80, loadout: mods.map(m => ({ ...m })) }; };
    const fresh = (...crew) => { this.init(); s = this.state; Object.assign(s, { aliens: [], docked: false, outposts: [], playMode: "campaign", battle: null }); s.playerFleet = crew.map(c => drone(...c)); this.reindexFormation(s); return s.playerFleet; };
    const foe = () => { s.aliens = [{ id: "mend-foe", x: s.x + 700, y: s.y, vx: 0, vy: 0, state: "COMBAT", hp: { hull: 1e9, hullMax: 1e9, armor: 0, shield: 0 } }]; };
    const fly = (sec, each) => { for (let i = 0; i < sec / H; i++) { s.t += H; clock += H; if (each) each(i * H); this.updateFleet(H); } };
    const pool = () => s.hp.hull + s.hp.armor + s.hp.shield, hurtShip = (f = 0.5) => { s.hp.hull = s.hp.hullMax * f; s.hp.armor = s.hp.armorMax * f; s.hp.shield = s.hp.shieldMax * f; };
    const ship = () => { s.hp.hull = s.hp.hullMax; s.hp.armor = s.hp.armorMax; s.hp.shield = s.hp.shieldMax; }, to = d => { const j = M.job(d); return j && j.to; };
    try {
      this._nowMs = () => clock * 1000;

      // order in a fight: ship, tank, attack (the most hurt), repair, guard
      let [r, tk, a1, a2, r2] = fresh(["repair", [FIX, SHD]], ["tank", [GUN]], ["attack", [GUN]], ["attack", [GUN]], ["repair", [GUN]]);
      const guard = drone("attack", [GUN]); Object.assign(guard, { role: "stationed", state: "stationed", x: s.x + 300, y: s.y });
      s.outposts = [{ id: "mend-op", x: s.x + 300, y: s.y, owner: "player", stationedDrones: [guard], droneGuards: [] }];
      foe(); hurtShip(); tk.hp *= 0.6; a1.hp *= 0.6; a2.hp *= 0.3; r2.hp *= 0.2; guard.hp *= 0.1;
      const turn = []; for (const [f, whole] of [[s, ship], [tk], [a2], [a1], [r2], [guard]]) { fly(0.4); turn.push(to(r) === f); if (whole) whole(); else f.hp = f.maxHp; }
      check(turn.every(Boolean), "order: ship, tank, the most hurt attack drone, the other, repair drone, outpost guard: " + turn);
      fly(0.4); check(to(r) === null, "nobody hurt, nobody mended");

      // what mends what
      [r] = fresh(["repair", [FIX]]); foe(); hurtShip(); let h = { ...s.hp }; fly(2);
      check(s.hp.hull > h.hull && s.hp.shield === h.shield && s.hp.armor === h.armor, "a repair module mends hull first and no shield");
      s.hp.hull = s.hp.hullMax; h = { ...s.hp }; fly(2); check(s.hp.armor > h.armor, "then armour");
      [r, tk] = fresh(["repair", [SHD]], ["tank", [GUN]]); foe(); hurtShip(); h = { ...s.hp }; fly(2);
      check(s.hp.shield > h.shield && s.hp.hull === h.hull && s.hp.armor === h.armor, "a shield module mends the shield only");
      ship(); tk.hp = 50; tk.shield = 20; fly(2); check(tk.shield > 20 && tk.hp === 50, "of a drone too");

      // the cap: at every danger, for any wing, on ship and drones; falling returns; better modules worth having
      const rate = (crew, cap, hurt) => { const w = fresh(...crew); foe(); hurtShip(); fly(0.5); if (hurt) hurt(w); DroneMend.side(s).cap = cap; const p = pool(); DroneMend.side(s).next = 1e9; fly(1); return pool() - p; };
      const BIG = [item("repair", 338, 2800), item("remote", 635, 2400), item("remote", 635, 2400)], MID = [item("repair", 140, 2800)], n = k => Array.from({ length: k }, () => ["repair", BIG]);
      C.cap.forEach((cap, i) => { const one = rate(n(1), cap), two = rate(n(2), cap), six = rate(n(6), cap);
        check(six < cap && two > one && six > two && two - one < one, "danger " + (i + 1) + ": six elite repair drones stay under " + cap + ", each further one adds less: " + [one, two, six].map(v => v.toFixed(1)));
        check(rate([["repair", BIG]], cap) > rate([["repair", MID]], cap) && rate([["repair", MID]], cap) > rate([["repair", [FIX]]], cap), "danger " + (i + 1) + ": a better module mends more"); });
      const elite = item("remote", 635, 2400); check(rate([["attack", [elite]], ["tank", [elite]], ["attack", [elite]]], 25) < 25, "shield modules on attack and tank drones are under the same cap");
      check(rate([["attack", [elite]]], 25) < rate([["repair", [elite]]], 25), "and give less than on a repair drone");
      const deals = [9, 11, 14, 31, 40, 49, 123, 190, 202];   // the gentlest tenth of the smallest groups, damage a second
      const soft = [2, 2, 3, 6, 8, 11, 20, 44, 51]; check(C.cap.every((cap, i) => cap * C.droneCap < soft[i] * 0.5), "a drone is mended at less than half of what enemies deal to a wing");
      [r, tk] = fresh(["repair", BIG], ["tank", [GUN], 2]); foe(); tk.hp = 100; tk.shield = 0; fly(1); let was = tk.hp + tk.shield; fly(4);
      check(tk.hp + tk.shield > was && tk.hp + tk.shield - was < 4 * C.cap[getDangerLevel(s.x, s.y) - 1] * C.droneCap, "a hurt tank drone gains, under the cap for drones");
      check(C.cap.every((cap, i) => cap < deals[i] * 0.8), "the cap is clearly below what the gentlest fights deal");

      // holding a patient: two that are hurt in turn do not make it flit; the ship in danger does
      [r, a1, a2] = fresh(["repair", [FIX]], ["attack", [GUN]], ["attack", [GUN]]); foe(); let swaps = 0, last = null;
      fly(24, t => { const k = (t | 0) % 2; a1.hp = 160 * (k ? 0.3 : 0.6); a2.hp = 160 * (k ? 0.6 : 0.3); const now = to(r); if (now !== last) { swaps++; last = now; } });
      check(swaps <= 7, "it does not flit between two, " + swaps + " changes in 24 s"); s.hp.hull = s.hp.armor = 1; fly(0.3); check(to(r) === s, "it leaves at once when the ship is in danger");
      [r] = fresh(["repair", [FIX]]); foe(); r.hp = 100; fly(5); check(r.hp === 100, "in a fight it does not mend itself");

      // drones that withdrew mend themselves: in a fight all together under one cap, which enemies can beat; after it soon whole
      const REP = [item("repair", 338, 2800)], CAP = [{ type: "utility", name: "U", amount: 9 }], runs = (crew, sec, foes = true, lvl = 0, st = "retreat") => { const w = fresh(...crew); if (foes) foe(); for (const d of w) { d.hp = d.maxHp * 0.1; d.shield = 0; d.state = st; } fly(0.05); const q = M.side(s); if (lvl) q.cap = C.cap[lvl - 1]; q.next = 1e9; const b = w.reduce((a, d) => a + d.hp + d.shield, 0); fly(sec); return w.reduce((a, d) => a + d.hp + d.shield, 0) - b; };
      soft.forEach((hit, i) => { const one = runs([["attack", [FIX]]], 1, true, i + 1), best = runs([["attack", REP]], 1, true, i + 1), all = runs(Array.from({ length: 6 }, () => ["attack", [...REP, ...REP, ...CAP]]), 1, true, i + 1);
        check(all < hit * 0.75 && all < C.cap[i] * C.self, "danger " + (i + 1) + ": six withdrawn drones with elite modules mend " + all.toFixed(1) + " a second, enemies deal " + hit); check(best > one && one > 0, "danger " + (i + 1) + ": a better module still mends more, " + one.toFixed(2) + " and " + best.toFixed(2)); });
      check(runs([["attack", CAP]], 1) > 0 && s.playerFleet[0].hp < 17, "a shield module of its own mends only the shield"); check(runs([["attack", [GUN]]], 2, false) === 0, "without modules it does not mend itself");
      [a1] = fresh(["attack", [FIX]]); a1.hp = 20; a1.shield = 0; let left = 0; fly(60, () => { if (a1.state !== "follow") left += H; }); check(left > 4 && left < 25, "after a fight a drone is back in the wing in " + left.toFixed(0) + " s");
      { [a1] = fresh(); const w = drone("attack", REP), o = { id: "mend-op2", x: s.x + 2500, y: s.y, owner: "player", stationedDrones: [w], droneGuards: [] }; Object.assign(w, { role: "stationed", state: "stationed", x: o.x, y: o.y, hp: 20, shield: 0 }); s.outposts = [o];
        const beat = (sec, at) => { o.underAttack = at; const b = w.hp; for (let i = 0; i < sec / H; i++) { s.t += H; this.updateOutpostDefense(o, H); } return (w.hp - b) / sec; };
        const top = C.cap[getDangerLevel(o.x, o.y) - 1] * C.self, hot = beat(1, { t: 9 }), after = beat(1, null), calm = (beat(5, null), w.hp = 20, beat(0.5, null)); check(hot > 0 && hot < top && after < top && calm > top * 3, "a guard under attack and shortly after is capped, later not: " + [hot, after, calm].map(v => v.toFixed(1))); }

      // after the fight: no input, everyone whole, faster than in it, and back to the wing
      let crew = fresh(["repair", [FIX, SHD], 1], ["tank", [GUN], 2], ["attack", [GUN]], ["repair", [FIX, SHD]]); foe(); crew.forEach(d => { d.hp *= 0.6; d.shield *= 0.6; }); hurtShip(0.6); fly(1);
      const p0 = pool(); fly(3); const inFight = (pool() - p0) / 3; s.aliens = []; fly(1.2); const p1 = pool(); fly(2); const inRound = (pool() - p1) / 2;
      check(inFight < C.cap[getDangerLevel(s.x, s.y) - 1] && inRound > inFight * 3, "the round is faster than the fight: " + inFight.toFixed(1) + " and " + inRound.toFixed(1) + " a second");
      let went = 0; const whole = () => crew.every(d => d.hp >= d.maxHp - 1e-6 && d.shield >= d.maxShield - 1e-6) && pool() >= s.hp.hullMax + s.hp.armorMax + s.hp.shieldMax - 1e-6;
      fly(110, () => { for (const d of crew) { const j = M.job(d); if (j && j.visit) went++; } }); check(whole(), "everyone is whole after the round: " + crew.map(d => Math.round(d.hp) + "+" + Math.round(d.shield)) + ", ship " + Math.round(pool())); check(went > 30, "they fly to their patients");
      check(crew.every(d => { const q = this.fleetSlotPos(d, s); return !M.job(d) && Math.hypot(q.x - d.x, q.y - d.y) < 14; }), "and are back in formation");
      [r] = fresh(["repair", [FIX, SHD]]); r.hp *= 0.5; r.shield *= 0.5; fly(10); const half = r.hp / r.maxHp; fly(80); check(half < 0.7 && r.hp === r.maxHp && r.shield === r.maxShield, "alone it mends itself, slowly");

      // it stops cleanly: a new fight, an afterburner, a warp, a dock
      crew = fresh(["repair", [FIX, SHD]], ["tank", [GUN], 2]); crew[1].hp = 40; fly(1); check(M.job(crew[0]) && M.job(crew[0]).visit, "on its round");
      crew[1].hp -= 10; const cap = C.cap[getDangerLevel(s.x, s.y) - 1]; fly(H); const b0 = crew[1].hp + crew[1].shield; fly(1); check(crew[1].hp + crew[1].shield - b0 < cap, "the first hit of a new fight puts the cap back");
      s.buffs = { burn: { t: 9 } }; fly(0.3); check(!M.job(crew[0]).visit, "an afterburner calls it back"); s.buffs = {}; fly(3);
      s.x += 9000; fly(0.1); check(!(M.job(crew[0]) || {}).visit, "so does a warp"); this.repairDronesOnDock(); check(M.job(crew[0]) === null, "and a dock");

      // the class stays through every duty
      this.init(); s = this.state; s.docked = true; s.dockKind = "station"; const st = ForgeWorld.getStations(), [A, B] = st; s.dockStationId = A.id; s.x = A.pos.x; s.y = A.pos.y;
      const bare = drone("attack", [GUN]), it = drone("attack", [GUN, FIX]); s.playerFleet = [bare]; this.reindexFormation(s);
      check(!this.setDroneClass(0, "repair").ok && this.droneClass(bare) === "attack", "no repair class without a module"); s.playerFleet = [it]; this.reindexFormation(s);
      const is = when => check(this.droneClass(it) === "repair" && DronePilot.view(it).model === "drone_repair_t0", "still a repair drone " + when);
      check(this.setDroneClass(0, "repair").ok, "class set"); is("in the wing"); this.setDroneRole(0, "hangar"); is("in the hangar"); this.setDroneRole(0, "escort"); is("back in the wing");
      check(this.sendOnTradeRun(0, B.id).ok, "sent on a run"); it.surviveP = 1; is("on a trade run"); clock += it.travelTime + 1; this.updateFleet(H); check(it.role === "claim", "arrived"); is("waiting to be claimed"); check(this.claimTradePayout(0).ok, "claimed"); is("after the claim");
      const o = s.outposts[0]; o.owner = "player"; check(this.assignDroneToOutpost(o, 0).ok, "stationed"); is("at an outpost"); check(this.recallDroneFromOutpost(o, 0).ok, "recalled"); is("after the recall");
      Object.assign(s, { dockKind: "outpost", outpostDockId: o.id }); const root = this.networkRootOf ? this.networkRootOf(o) : o; this.enqueueNetworkReinforcement(0); check(it.role === "reinforce", "queued"); is("in the queue");
      let blob = JSON.parse(JSON.stringify(this.serializeGame())); this.init(); s = this.state; this.applySaveData(blob);
      check(s.outposts.some(q => (q.reinforceQueue || []).some(d => d.id === it.id && this.droneClass(d) === "repair")), "and after save and load");

      // saves from before
      this.init(); s = this.state; s.playerFleet = [drone("attack", [GUN]), drone("tank", [GUN]), drone("tank", [GUN])]; blob = JSON.parse(JSON.stringify(this.serializeGame()));
      blob.fleet.forEach((d, i) => { delete d.cls; d.role = ["escort", "tank", "hangar"][i]; d.hp -= i; }); const old = JSON.stringify(blob.fleet.map(d => [d.id, d.tier, d.hp, d.loadout])), raw = JSON.parse(JSON.stringify(blob));
      this.init(); s = this.state; this.applySaveData(blob); check(JSON.stringify(s.playerFleet.map(d => [d.role, d.cls])) === '[["escort","attack"],["escort","tank"],["hangar","attack"]]' && JSON.stringify(s.playerFleet.map(d => [d.id, d.tier, d.hp, d.loadout])) === old, "an old escort opens as Attack, an old tank as Tank, nothing else changed");
      raw.ships[0].hullKey = "krag_warbarge"; check(JSON.stringify(this.combatantFromSaveData(raw).fleet.map(d => d.cls)) === '["attack","tank"]', "also as a battle opponent, unopened");

      // both sides of a battle by the same rules: the player's own update and the opponent's
      const mods = [["repair", [FIX, SHD]], ["attack", [SHD, GUN]], ["tank", [GUN], 2]], got = [];
      for (const mine of [true, false]) {
        const w = fresh(...mods), hp = { ...s.hp, shieldRegen: 0, armorRepair: 0, _sinceHit: 99 }; for (const k of ["hull", "armor", "shield"]) hp[k] = hp[k + "Max"] * 0.4; w[2].hp *= 0.5;
        s.playMode = "battle"; const pilot = { id: "battle_p2", x: s.x + 600, y: s.y, vx: 0, vy: 0, heading: 0, thrust: 0, turnSpeed: 0, hp: mine ? { ...s.hp } : hp, fleet: null, weapons: [], ai: { standoff: 600, strafe: 1, repath: 0 }, fuel: 1, fuelMax: 1 }; s.battle = { p2: pilot };
        if (mine) { s.hp = hp; fly(6); } else { pilot.fleet = w.map(d => ({ ...d, x: pilot.x, y: pilot.y })); s.playerFleet = []; for (let i = 0; i < 6 / H; i++) { hp._sinceHit = 1; this._battlePilotTick(pilot, { id: "battle_p1", x: pilot.x - 600, y: pilot.y, hp: { ...s.hp } }, H, {}); } }
        got.push(["hull", "armor", "shield"].map(k => hp[k] - hp[k + "Max"] * 0.4).reduce((a, b) => a + b));
      }
      check(got[0] > 20 && Math.abs(got[0] - got[1]) < got[0] * 0.05 && got[0] < C.battleCap * 6, "both sides of a battle mend the same: " + got.map(v => v.toFixed(1)));
    } catch (e) { fails.push("FAIL: droneMendSelfTest threw: " + (e && e.stack || e).slice(0, 600)); }
    finally { this.state = real; this._nowMs = realNow; }
    return fails;
  },
});
