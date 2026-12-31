// One battle: puts a scenario (scenarios.js) into the game's state, flies it with a scripted pilot (pilots.js), measures it.
// The rules are the game's: GAME.update() runs the whole frame, here only the stage is set and the pilot's hands are moved.
// Works in Node (run.js) and in the page (browser.js) alike, on the game's globals.
const FIGHT = (() => {
  const LAYERS = ['shield', 'armor', 'hull'], real = { random: Math.random };
  let spots = null, warm = false;
  // The same numbers for the same seed, for everything the game rolls: its own rnd() and Math.random().
  function seeded(n) { let a = (n * 2654435761) >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  // Open space of each danger, away from planets, stations and clouds, found once on the game's map.
  function spot(danger) {
    if (!spots) {
      spots = {}; const s = GAME.state, clear = (x, y) => s.planets.every(p => Math.hypot(p.x - x, p.y - y) > p.r * 4 + 2000) && ForgeWorld.getNebulas().every(n => Math.hypot(n.pos.x - x, n.pos.y - y) > n.radius + 3000) && Math.hypot(x, y) < CONFIG.WORLD_RADIUS - 6000;
      for (let r = 9000; r < CONFIG.WORLD_RADIUS; r += 1500) for (let i = 0; i < 48; i++) { const x = Math.cos(i * TAU / 48) * r, y = Math.sin(i * TAU / 48) * r, d = getDangerLevel(x, y); if (!spots[d] && ForgeWorld.getStations().every(t => Math.hypot(t.pos.x - x, t.pos.y - y) > 2500) && clear(x, y)) spots[d] = { x, y }; }
    }
    return spots[danger];
  }

  // sc.enemies: { faction, danger, at: [dx, dy], asleep } and either count, lead, kind: a squad as the game rolls it; or ships: ['fighter elite', ...], the
  // leader first: always the same roles and tiers. Both by the game's generators and applyDangerToShip.
  function squad(e, at, rng) {
    const pos = { x: at.x + e.at[0], y: at.y + e.at[1] }, d = e.danger;
    let ships;
    if (e.ships) ships = e.ships.map((w, i) => { const [role, tier] = w.split(' '), r = i ? 70 : 0; return ForgeFaction.generateAlienShip(e.faction, tier, { rng, x: pos.x + Math.cos(i) * r, y: pos.y + Math.sin(i) * r, groupId: 'sim_' + e.at.join('_'), isLeader: !i, role, packRole: role, danger: d }); });
    else { const g = ForgeFaction.generateGroup(e.faction, pos, { rng, followerCount: Math.max(0, e.count - 1), leaderTier: e.lead, packRole: e.kind, danger: d }); ships = [g.leader, ...g.followers].slice(0, e.count); }
    for (const a of ships) GAME.state.aliens.push(applyDangerToShip(a, d));
    if (!e.asleep) ForgeFaction.activateGroup(ships[0], GAME.state.aliens);
    return ships;
  }

  const pool = a => a.hp.shieldMax + a.hp.armorMax + a.hp.hullMax;
  function start(sc, pilot, seed) {
    if (!warm) { GAME.init(); GAME.update(1 / 60); warm = true; }   // what the game rolls only once a session (its music) comes before the seed
    const rng = seeded(seed + 1); Math.random = rng; GAME.init(); setSeed(seed * 7919 + 13);
    const s = GAME.state; Object.assign(s, { titleOpen: false, tutorialDone: true, tutorialActive: false, newRun: false, docked: false, mode: 'constant', tapFly: false, quests: [], credits: 1e5, _lastCredits: 1e5, thrustPower: sc.power || 0.75 });
    if (GAME._hideTitle && !HEADLESS) GAME._hideTitle();
    ENCOUNTERS.maxActive = 0; PATROLS.maxActiveFaction = 0; ForgeCombat.initCombat({ rng });
    // the stage: nothing but what the scenario names
    const at = sc.place ? sc.place(s, seed) : spot(sc.danger); Object.assign(s, { aliens: [], miners: [], rocks: [], junk: [], rockFree: [], junkFree: [], fields: [], npcTraders: [], obstacles: [], encounters: [], loot: [], tows: [], hailShips: [], skillShots: [], empShots: [], empTorpedoes: [], outpostShots: [], scanList: [], scanActiveId: null });
    s.outposts = sc.outposts ? sc.outposts(s, at) : []; s.sites = sc.sites ? sc.sites(s, at) : []; s.enemyBases = sc.bases ? sc.bases(s, at) : [];
    const hull = CONFIG.hulls[sc.ship], n = GAME.hullEquipSlots(hull), guns = GAME.hullWeaponSlots(hull); s.ships = [{ id: 1, hullKey: sc.ship, name: hull.name, slots: [] }]; s.activeShipId = 1; ForgeEquipment.initEquipment(n);
    const make = (base, i) => { const it = ForgeItemSystem.generateItem(base, sc.tier, { ilvl: sc.ilvl || 1, rng: ForgeItemSystem.seedRng(seed * 31 + i) }); if (sc.knack && CONFIG.loot.named.finds[base]) it.named = true; return it; };   // knack: with the knacks of the named finds
    sc.guns.slice(0, guns).forEach((b, i) => ForgeEquipment.equip(i, make(b, i))); sc.systems.slice(0, n - guns).forEach((b, i) => ForgeEquipment.equip(guns + i, make(b, 10 + i))); ForgeEquipment.restockAmmo(); GAME._syncActiveShipSlots();
    s.playerFleet = []; s.refinedBars = {}; for (const [tier, cls] of sc.drones || []) { const spec = DRONES.tiers[tier]; s.credits += spec.cost; for (const m of spec.materials) s.refinedBars[m.type] = (s.refinedBars[m.type] || 0) + m.n; const r = GAME.buildDrone(tier); if (r.ok) r.drone.cls = cls; }
    s.credits = s._lastCredits = 1e5; s.x = at.x; s.y = at.y; s.vx = s.vy = 0; s.cam.x = s.x; s.cam.y = s.y; s.savePoint = null; s.hp = GAME.freshHp(); GAME.recomputeDerived(); for (const l of LAYERS) s.hp[l] = s.hp[l + 'Max'];
    s.fuel = s.fuelMax * (sc.fuel || 1); s.fuelOut = false; s._empT = s._webT = s.scrambledT = 0; s.buffs = {}; s.t = 0; s.weaponCds = []; if (s.respawn) delete s.respawn;
    const foes = (sc.enemies || []).flatMap(e => squad(e, at, rng)); if (sc.spawn) { sc.spawn(s, at); foes.push(...s.aliens); }
    const run = { sc, seed, at, foes, seen: new Set(foes), pool: LAYERS.map(l => s.hp[l + 'Max']), foePool: foes.reduce((v, a) => v + pool(a), SITES.parts().reduce((v, q) => v + q.armourMax + q.hullMax, 0)), tank: s.fuelMax, t: 0, taken: [0, 0, 0], healed: 0, fuel: 0, low: s.fuel, far: 0, used: {}, end: null, was: null, limit: sc.limit || 300, trips: 0, kills: 0, home: { x: at.x - (sc.home || 4000), y: at.y } };
    run.flee = pilot === 'flee' || pilot === 'stick'; if (run.flee && SITES.parts().length) SITES.wayOut(run); run.pilotKind = pilot; run.pilot = PILOTS.make(pilot, run); return run;
  }

  // Before the game's frame: the pilot. After it: the measuring.
  function before(run, dt) { const s = GAME.state; run.was = { hp: LAYERS.map(l => s.hp[l]), fuel: s.fuel }; input.ax = input.ay = 0; if (!run.end) run.pilot(dt); }
  function after(run, dt) {
    const s = GAME.state; if (run.end) return; run.t += dt; for (const a of s.aliens) if (!run.seen.has(a)) { run.seen.add(a); run.foes.push(a); run.foePool += pool(a); }
    if (s.respawn && s.respawn.phase) { run.taken[2] += run.was.hp[2]; run.end = 'died'; finish(run); run.left = run.was.fuel; return; }
    LAYERS.forEach((l, i) => { const d = run.was.hp[i] - s.hp[l]; if (d > 0) run.taken[i] += d; else run.healed -= d; });
    const f = run.was.fuel - s.fuel; if (f > 0) run.fuel += f; run.low = Math.min(run.low, s.fuel); run.far = Math.max(run.far, Math.hypot(s.x - run.at.x, s.y - run.at.y));
    run.kills = run.foes.filter(a => a.state === 'DEAD' || a.hp.hull <= 0).length;
    for (const a of s.aliens) if (a.home && a.state !== 'DEAD') { const far = Math.hypot(a.x - a.home.x, a.y - a.home.y) / CONFIG.home[a.home.kind].limit; if (far <= 1) a._at = a.home; if (a._at === a.home) run.stray = Math.max(run.stray || 0, far); }   // not on its first way there
    // Behind: enemies awake and near enough to matter. Home, or none of them behind for 5 s, is an escape.
    run.behind = s.aliens.filter(a => a.state !== 'DEAD' && a.state !== 'IDLE' && a.hp.hull > 0 && Math.hypot(a.x - s.x, a.y - s.y) < 2500).length; run.most = Math.max(run.most || 0, run.behind); run.free = run.behind ? 0 : (run.free || 0) + dt;
    const fled = run.flee && (Math.hypot(run.home.x - s.x, run.home.y - s.y) < CONFIG.dockR || run.free > 5 && SITES.gone());
    const won = run.sc.won ? run.sc.won(s, run) : run.kills === run.foes.length; if (won) run.end = 'won'; else if (fled) run.end = 'away'; else if (run.t >= run.limit) run.end = 'time'; if (run.end) finish(run);
  }
  function finish(run) { Math.random = real.random; const s = GAME.state; run.left = Math.max(0, s.fuel); }
  function result(run) { return { end: run.end, t: run.t, taken: run.taken, fuel: run.fuel / run.tank, left: run.left / run.tank, far: run.far, kills: run.kills, foes: run.foes.length, trips: run.trips, most: run.most, stray: run.stray || 0, used: run.used, pool: run.pool, foePool: run.foePool }; }
  function play(sc, pilot, seed, dt = 1 / 60) { const run = start(sc, pilot, seed); while (!run.end) { before(run, dt); GAME.update(dt); after(run, dt); } return result(run); }
  return { start, before, after, result, play, spot };
})();
globalThis.FIGHT = FIGHT;
