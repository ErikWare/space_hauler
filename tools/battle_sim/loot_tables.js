// run.js loot: the tables of backlog/v1.1.0-loot.md. G: the jobs and prices of tools/world_sim/game.js.
const LOOT_TABLES = (G, runs, seed) => {
  const { PLAN, TIERS, run, price } = LOOT, I = ForgeItemSystem, HOLD = GAME.state.inventoryMax;
  const q = (a, p) => { const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; }, avg = a => a.reduce((n, x) => n + x, 0) / a.length, k0 = v => Math.round(v).toLocaleString('en-US'), span = a => k0(q(a, 0.1)) + ' / ' + k0(q(a, 0.5)) + ' / ' + k0(q(a, 0.9));
  const row = (...c) => console.log(c.map((x, i) => i ? String(x).padStart(i === 1 ? 7 : 22) : String(x).padEnd(24)).join(' ')), title = t => console.log('\n' + t), each = f => Array.from({ length: runs }, (_, i) => f(seed + i));
  // Whole sectors as flown by the ship that fits, 300 runs each (run.js sectors): minutes of a won run, dockings, share won. Outer places first; an open one head on.
  const FLOWN = { OPEN: { min: 3, docks: 1, won: 1 }, HELD: { min: 11.8, docks: 4, won: 0.88 }, STRONGHOLD: { min: 11.4, docks: 4, won: 0.97 }, CITADEL: { min: 4.2, docks: 1, won: 0.91 } };
  const KEPT = { today: 0.5, plan: 0.75 };   // of the finds sold: today as in tools/world_sim (the rest is fitted or left behind); with a fifth as many the hold never fills
  const held = (o, docks, plan) => { const v = o.finds.map(price).sort((a, b) => b - a).slice(0, HOLD * (docks + 1)); return v.reduce((n, x) => n + x, 0) * KEPT[plan ? 'plan' : 'today']; };
  const worth = (kind, d, i, plan) => { const docks = (FLOWN[kind] || { docks: 0 }).docks, o = run(kind, d, i, plan, docks); return { n: o.finds.length, gold: o.gold, all: o.gold + held(o, docks, plan), o }; };

  // 1. What a place leaves, by danger.
  const KINDS = [['squad', [1, 2, 3, 4, 5, 6, 7, 8, 9]], ['outpost', [1, 2, 3, 4, 5, 6, 7, 8, 9]], ['quiet', [1, 2, 3, 4, 5, 6, 7, 8, 9]], ['site', [2, 3, 4, 5, 6, 7, 8, 9]], ['crate', [2, 5, 8]], ['wreck', [2, 5, 8]], ['OPEN', [2]], ['HELD', [3]], ['STRONGHOLD', [5]], ['CITADEL', [7]]];
  for (const plan of [false, true]) {
    title((plan ? 'PROPOSED' : 'TODAY') + ': what a place leaves, ' + runs + ' runs each. Finds and gold (gold, bounties, and the finds as sold) as low / middle / high: a tenth of the runs get less than low, a tenth more than high.'); row('place', 'danger', 'finds', 'gold', 'plain rare unique elite', 'runs with a named find');
    for (const [kind, ds] of KINDS) for (const d of ds) { const l = each(i => worth(kind, d, i, plan)), f = l.flatMap(x => x.o.finds.filter(y => !y.named)); row(kind + (kind === 'site' && d >= 7 ? ', fortress' : ''), kind === kind.toUpperCase() ? 'any' : d, span(l.map(x => x.n)), span(l.map(x => x.all)), TIERS.map(t => (100 * f.filter(x => x.tier === t).length / (f.length || 1)).toFixed(0)).join(' ') + ' %', (100 * l.filter(x => x.o.finds.some(y => y.named)).length / runs).toFixed(1) + ' %'); }
  }

  // 2. How soon the gear of a ship is as good as the danger gives: runs until every slot holds a find of that tier or better, and finds worth fitting in the first five runs.
  title('Gear: runs of the same kind until every slot holds that tier or better (low / middle / high), and how many finds of the first five runs were better than what was fitted'); row('sector and ship', '', 'today', 'proposed', 'worth fitting, today', 'proposed');
  const cls = it => it.weapon ? 'gun' : 'system';
  for (const [kind, hull, from, to] of [['OPEN', 'vulture', 'normal', 'rare'], ['HELD', 'vulture', 'normal', 'rare'], ['STRONGHOLD', 'atlas', 'rare', 'unique'], ['CITADEL', 'vex_executor', 'unique', 'elite']]) {
    const H = CONFIG.hulls[hull], guns = GAME.hullWeaponSlots(H), n = GAME.hullEquipSlots(H);
    const life = plan => Array.from({ length: Math.ceil(runs / 5) }, (_, i) => { const have = { gun: Array(guns).fill(TIERS.indexOf(from)), system: Array(n - guns).fill(TIERS.indexOf(from)) }; let better = 0; for (let k = 1; k <= 60; k++) { for (const it of run(kind, 0, seed + i * 61 + k, plan, FLOWN[kind].docks).finds) { const a = have[cls(it)], t = TIERS.indexOf(it.tier), w = a.indexOf(Math.min(...a)); if (t > a[w]) { a[w] = t; if (k <= 5) better++; } } if ([...have.gun, ...have.system].every(t => t >= TIERS.indexOf(to))) return { k, better }; } return { k: 60, better }; });
    const a = life(false), b = life(true); row(kind + ', ' + hull + ', all ' + to, '', span(a.map(x => x.k)), span(b.map(x => x.k)), span(a.map(x => x.better)), span(b.map(x => x.better)));
  }

  // 3. An hour of each way to earn. Jobs: pay, way and time as in tools/world_sim/run.js.
  const DESK = 90, SEARCH = 60, SHIPS = [{ hull: 'vulture', danger: 3, fight: 300, lost: 0.25, flies: ['OPEN', 'HELD'] }, { hull: 'krag_ironclad', danger: 4, fight: 200, lost: 0.15, flies: ['HELD', 'STRONGHOLD'] }, { hull: 'krag_warbarge', danger: 5, fight: 150, lost: 0.1, flies: ['STRONGHOLD'] }, { hull: 'krag_dreadnought', danger: 6, fight: 120, lost: 0.1, flies: ['CITADEL'] }];
  const job = S => { const list = G.jobs.filter(j => j.danger <= S.danger); return (r, plan, i) => { const j = list[(r() * list.length) | 0], w = j.fight ? worth('squad', j.danger, i, plan).all : 0; return { gold: (r() < S.lost ? 0 : j.pay) - j.way * G.flight.gold + w, secs: DESK + SEARCH + j.way / G.flight.speed + j.fight * S.fight }; }; };
  const clear = S => (r, plan, i, k) => { const kind = S.flies[k % S.flies.length], F = FLOWN[kind], won = r() < F.won, w = worth(kind, 0, i, plan); return { gold: won ? w.all : w.all / 2, secs: DESK + (won ? F.min : 25) * 60 }; };   // a run that is not won: 25 minutes, half of what is there
  const WAYS = { 'jobs only': S => job(S), 'sectors only': S => clear(S), 'a job, a sector, in turn': S => { const a = job(S), b = clear(S); return (r, p, i, k) => k % 2 ? b(r, p, i, k >> 1) : a(r, p, i); } };
  title('Gold an hour'); row('ship, way', '', 'today', 'proposed', 'so many times');
  const hourly = (act, plan) => { let g = 0, t = 0; const r = I.seedRng(seed + 99); for (let i = 0; i < runs; i++) { const x = act(r, plan, seed + i, i); g += x.gold; t += x.secs; } return 3600 * g / t; };
  for (const S of SHIPS) for (const w in WAYS) { const a = hourly(WAYS[w](S), false), b = hourly(WAYS[w](S), true); row(S.hull + ', ' + w, '', k0(a), k0(b), (b / a).toFixed(2)); }
  title('Hours to the next ship, ' + runs + ' games each (low / middle / high)'); row('from, way', '', 'today', 'proposed', 'middle, times today'); let bad = 0;
  SHIPS.slice(0, 3).concat({ ...SHIPS[3], next: 'vex_executor' }).forEach((S, n) => { const goal = CONFIG.hulls[S.next || SHIPS[n + 1].hull].cost.credits; for (const w in WAYS) { const act = WAYS[w](S), game = plan => each(i => { const r = I.seedRng(i * 13 + 5); let g = 0, t = 0; for (let k = 0; g < goal && k < 2000; k++) { const x = act(r, plan, i * 97 + k, k); g += x.gold; t += x.secs; } return t / 3600; }), a = game(false), b = game(true), f = l => [0.1, 0.5, 0.9].map(p => q(l, p).toFixed(2)).join(' / '), m = q(b, 0.5) / q(a, 0.5); if (m < 0.8 || m > 1.2) bad++; row(S.hull + ', ' + w, '', f(a), f(b), m.toFixed(2) + (m < 0.8 || m > 1.2 ? '  OUT OF 0.8 TO 1.2' : '')); } });

  // 4. Contracts and fixers beside the jobs: pay, and an hour of each with a fight in it, for the ship that takes that danger.
  const mid = ([a, b]) => (a + b) / 2, up = r => 1 + (r - 1) / 9, shipAt = d => SHIPS.find(S => S.danger >= d) || SHIPS[3], kills = CONTRACTS.strikeKills, HUNT = 1.3;   // proposed contract: one, two or three squads, each at the pay of a board job and so much more for the hunt
  const hour = (d, pay, squads, way) => { const S = shipAt(d), w = avg(each(i => worth('squad', d, i, false).all)); return 3600 * (pay * (1 - S.lost) + squads * w) / (DESK + Math.ceil(squads) * (SEARCH + S.fight) + way / G.flight.speed); };
  title('Pay by danger, and gold an hour of a job with a fight, a fixer\'s job of rank 5 (station) or a roaming one, and a combat contract, today (7 kills) / proposed (two squads)');
  row('danger', '', 'board pays', 'station fixer, rank 1-10', 'proposed', 'contract, 1 / 2 / 3 squads'); for (let d = 1; d <= 9; d++) { const m = mid(QUESTS.rewards[d]), b = STATION_MERC_BASE_REWARD[d]; row(d, '', QUESTS.rewards[d].map(k0).join(' to '), k0(b) + ' to ' + k0(4 * b), k0(m * up(1)) + ' to ' + k0(m * up(10)), d < 3 ? [1, 2, 3].map(n => k0(m * HUNT * n)).join(' / ') : ''); }
  console.log(); row('danger', '', 'board, an hour', 'station fixer', 'roaming fixer', 'contract'); const roam = avg(MERC_QUEST_POOL.map(s => s.reward)), two = (a, b) => k0(a) + ' / ' + k0(b);
  for (let d = 1; d <= 6; d++) { const js = G.jobs.filter(j => j.danger === d), way = avg(js.map(j => j.way)), m = mid(QUESTS.rewards[d]), f = G.jobs.filter(j => j.danger === d && j.fight), pay = f.length ? avg(f.map(j => j.pay)) : m; row(d, '', k0(hour(d, pay, 1, way)), two(hour(d, STATION_MERC_BASE_REWARD[d] * 1.5, 1, way), hour(d, m * up(5), 1, way)), two(hour(d, roam, 1, way), hour(d, pay, 1, way)), d < 3 ? two(hour(d, mid(CONTRACTS.rewards[3]), kills[2] / CONFIG.spawn.ships[d - 1], 0), hour(d, m * HUNT * 2, 2, 0)) : ''); }
  console.log(bad ? '\nFAIL  ' + bad + ' ways to the next ship are out of 0.8 to 1.2 of today' : '\nGREEN  the next ship comes in 0.8 to 1.2 of today\'s time, by every way'); process.exitCode = bad ? 1 : 0;
};
globalThis.LOOT_TABLES = LOOT_TABLES;
