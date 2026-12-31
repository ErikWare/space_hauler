// run.js loot: the tables of backlog/v1.1.0-loot.md on the game's own rules, beside what the document promised and how it was before SH-121. G: the jobs and prices of tools/world_sim/game.js.
const LOOT_TABLES = (G, runs, seed) => {
  const { TIERS, run, price } = LOOT, I = ForgeItemSystem, HOLD = GAME.state.inventoryMax;
  const q = (a, p) => { const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; }, pc = v => (100 * v).toFixed(0) + ' %', avg = a => a.reduce((n, x) => n + x, 0) / a.length, k0 = v => Math.round(v).toLocaleString('en-US'), span = a => k0(q(a, 0.1)) + ' / ' + k0(q(a, 0.5)) + ' / ' + k0(q(a, 0.9));
  const row = (...c) => console.log(c.map((x, i) => i ? String(x).padStart(i === 1 ? 7 : 22) : String(x).padEnd(24)).join(' ')), title = t => console.log('\n' + t), fails = [], each = f => Array.from({ length: runs }, (_, i) => f(seed + i));
  // Whole sectors as flown by the ship that fits, 300 runs each (run.js sectors): minutes of a won run, dockings, share won. Outer places first; an open one head on.
  const FLOWN = { OPEN: { min: 3, docks: 1, won: 1 }, HELD: { min: 11.8, docks: 4, won: 0.88 }, STRONGHOLD: { min: 11.4, docks: 4, won: 0.97 }, CITADEL: { min: 4.2, docks: 1, won: 0.91 } };
  const SOLD = 0.75;   // of the finds, as in tools/world_sim: the rest is fitted or left behind
  const held = (o, docks) => SOLD * o.finds.map(price).sort((a, b) => b - a).slice(0, HOLD * (docks + 1)).reduce((n, x) => n + x, 0);
  const worth = (kind, d, i) => { const o = run(kind, d, i); return { n: o.finds.length, all: o.gold + held(o, (FLOWN[kind] || { docks: 0 }).docks), o }; };
  // Finds of a run on average, as the document planned them: its section 3 played 1,500 times, named ones left out. It has one find for a cleared sector (SH-123); what CONFIG.sector gives beyond that is added.
  const DOC = { squad: { 1: 1.22,  2: 1.31,  3: 1.43,  4: 1.62,  5: 1.87,  6: 2.07,  7: 2.20,  8: 2.37,  9: 2.70 }, outpost: { 1: 2.20,  2: 2.20,  3: 2.23,  4: 2.41,  5: 2.46,  6: 2.49,  7: 2.65,  8: 2.64,  9: 2.66 }, quiet: { 1: 2.22,  2: 2.31,  3: 2.43,  4: 2.62,  5: 2.87,  6: 3.07,  7: 3.20,  8: 3.37,  9: 3.70 }, site: { 2: 2.29,  3: 2.43,  4: 2.62,  5: 2.88,  6: 3.06,  7: 3.23,  8: 3.38,  9: 3.73 }, crate: { 2: 2.00,  5: 2.00,  8: 2.00 }, wreck: { 2: 2.00,  5: 2.00,  8: 2.00 }, OPEN: { 2: 11.13 }, HELD: { 3: 11.78 }, STRONGHOLD: { 5: 12.92 }, CITADEL: { 7: 19.65 } };
  // Before SH-121, 300 games, seed 0: hours to the next ship (middle) and gold an hour; jobs only, sectors only, in turn.
  const BEFORE = { vulture: { hours: [1.43, 0.96, 1.15], gold: [24394, 34289, 32003] }, krag_ironclad: { hours: [2.82, 2.4, 2.41], gold: [41946, 59214, 57820] }, krag_warbarge: { hours: [4.93, 3.23, 3.61], gold: [56147, 86816, 87634] }, krag_dreadnought: { hours: [8.78, 0.57, 0.99], gold: [62279, 768720, 521433] } };
  const within = (x, lo, hi, what) => { const ok = x >= lo && x <= hi; if (!ok) fails.push(what + ' ' + x.toFixed(2) + ' not in ' + lo + '..' + hi); return x.toFixed(2) + (ok ? '' : ' !'); };

  // 1. What a place leaves, by danger.
  title('What a place leaves, ' + runs + ' runs each. Finds and gold (gold, bounties, and the finds as sold) as low / middle / high: a tenth of the runs get less than low, a tenth more than high.'); row('place', 'danger', 'finds', 'gold', 'plain rare unique elite', 'finds, times planned');
  for (const kind in DOC) for (const d in DOC[kind]) { const l = each(i => worth(kind, +d, i)), f = l.flatMap(x => x.o.finds); row(kind + (kind === 'site' && d >= 7 ? ', fortress' : ''), FLOWN[kind] ? 'any' : d, span(l.map(x => x.n)), span(l.map(x => x.all)), TIERS.map(t => (100 * f.filter(x => x.tier === t).length / (f.length || 1)).toFixed(0)).join(' ') + ' %', within(avg(l.map(x => x.n)) / (DOC[kind][d] + (FLOWN[kind] ? CONFIG.sector.kinds.find(k => k.name === kind).finds.length - 1 : 0)), 0.9, 1.1, 'finds of ' + kind + ' ' + d)); }

  // 2. How soon the gear of a ship is as good as the danger gives: runs until every slot holds a find of that tier or better, and finds worth fitting in the first five runs.
  title('Gear: runs of the same kind until every slot holds that tier or better (low / middle / high), and how many finds of the first five runs were better than what was fitted'); row('sector and ship', '', 'runs', 'worth fitting');
  const cls = it => it.weapon ? 'gun' : 'system';
  for (const [kind, hull, from, to] of [['OPEN', 'vulture', 'normal', 'rare'], ['HELD', 'vulture', 'normal', 'rare'], ['STRONGHOLD', 'atlas', 'rare', 'unique'], ['CITADEL', 'vex_executor', 'unique', 'elite']]) {
    const H = CONFIG.hulls[hull], guns = GAME.hullWeaponSlots(H), n = GAME.hullEquipSlots(H);
    const life = Array.from({ length: Math.ceil(runs / 5) }, (_, i) => { const have = { gun: Array(guns).fill(TIERS.indexOf(from)), system: Array(n - guns).fill(TIERS.indexOf(from)) }; let better = 0; for (let k = 1; k <= 60; k++) { for (const it of run(kind, 0, seed + i * 61 + k).finds) { const a = have[cls(it)], t = TIERS.indexOf(it.tier), w = a.indexOf(Math.min(...a)); if (t > a[w]) { a[w] = t; if (k <= 5) better++; } } if ([...have.gun, ...have.system].every(t => t >= TIERS.indexOf(to))) return { k, better }; } return { k: 60, better }; });
    row(kind + ', ' + hull + ', all ' + to, '', span(life.map(x => x.k)), span(life.map(x => x.better)));
  }

  // A new ship has one gun, and a held sector asks for a second: found in an open sector, else in the held one after it.
  { const guns = kind => each(i => run(kind, 0, i * 7 + 3).finds.some(f => f.weapon)), a = guns('OPEN'), b = guns('HELD'), p = l => l.filter(Boolean).length / runs; console.log('\nA second gun: after the first sector in ' + pc(p(a)) + ', after two in ' + within(100 * p(a.map((x, i) => x || b[i])), 90, 100, 'a second gun within two sectors, %') + ' % of ' + runs + ' games'); }

  // 3. An hour of each way to earn. Jobs: pay, way and time as in tools/world_sim/run.js.
  const DESK = 90, SEARCH = 60, SHIPS = [{ hull: 'vulture', danger: 3, fight: 300, lost: 0.25, flies: ['OPEN', 'HELD'] }, { hull: 'krag_ironclad', danger: 4, fight: 200, lost: 0.15, flies: ['HELD', 'STRONGHOLD'] }, { hull: 'krag_warbarge', danger: 5, fight: 150, lost: 0.1, flies: ['STRONGHOLD'] }, { hull: 'krag_dreadnought', danger: 6, fight: 120, lost: 0.1, flies: ['CITADEL'] }];
  const job = S => { const list = G.jobs.filter(j => j.danger <= S.danger); return (r, i) => { const j = list[(r() * list.length) | 0], w = j.fight ? worth('squad', j.danger, i).all : 0; return { gold: (r() < S.lost ? 0 : j.pay) - j.way * G.flight.gold + w, secs: DESK + SEARCH + j.way / G.flight.speed + j.fight * S.fight }; }; };
  const clear = S => (r, i, k) => { const kind = S.flies[k % S.flies.length], F = FLOWN[kind], won = r() < F.won, w = worth(kind, 0, i); return { gold: won ? w.all : w.all / 2, secs: DESK + (won ? F.min : 25) * 60 }; };   // a run that is not won: 25 minutes, half of what is there
  const WAYS = { 'jobs only': S => job(S), 'sectors only': S => clear(S), 'a job, a sector, in turn': S => { const a = job(S), b = clear(S); return (r, i, k) => k % 2 ? b(r, i, k >> 1) : a(r, i); } };
  title('Gold an hour'); row('ship, way', '', 'before', 'now', 'so many times');
  const hourly = act => { let g = 0, t = 0; const r = I.seedRng(seed + 99); for (let i = 0; i < runs; i++) { const x = act(r, seed + i, i); g += x.gold; t += x.secs; } return 3600 * g / t; };
  for (const S of SHIPS) Object.keys(WAYS).forEach((w, k) => { const a = BEFORE[S.hull].gold[k], b = hourly(WAYS[w](S)); row(S.hull + ', ' + w, '', k0(a), k0(b), (b / a).toFixed(2)); });
  title('Hours to the next ship, ' + runs + ' games each (low / middle / high)'); row('from, way', '', 'before, middle', 'now', 'middle, times before');
  SHIPS.forEach((S, n) => { const goal = CONFIG.hulls[(SHIPS[n + 1] || { hull: 'vex_executor' }).hull].cost.credits; Object.keys(WAYS).forEach((w, k) => { const act = WAYS[w](S), was = BEFORE[S.hull].hours[k], l = each(i => { const r = I.seedRng(i * 13 + 5); let g = 0, t = 0; for (let k = 0; g < goal && k < 2000; k++) { const x = act(r, i * 97 + k, k); g += x.gold; t += x.secs; } return t / 3600; }); row(S.hull + ', ' + w, '', was, [0.1, 0.5, 0.9].map(p => q(l, p).toFixed(2)).join(' / '), within(q(l, 0.5) / was, 0.8, 1.2, 'hours from ' + S.hull + ', ' + w)); }); });

  // 4. Contracts and fixers beside the jobs: pay, and an hour of each with a fight in it, for the ship that takes that danger.
  const mid = ([a, b]) => (a + b) / 2, up = r => 1 + (r - 1) / 9, shipAt = d => SHIPS.find(S => S.danger >= d) || SHIPS[3], kills = CONTRACTS.strikeKills, HUNT = 1.3;   // proposed contract: one, two or three squads, each at the pay of a board job and so much more for the hunt
  const hour = (d, pay, squads, way) => { const S = shipAt(d), w = avg(each(i => worth('squad', d, i).all)); return 3600 * (pay * (1 - S.lost) + squads * w) / (DESK + Math.ceil(squads) * (SEARCH + S.fight) + way / G.flight.speed); };
  title('Pay by danger, and gold an hour of a job with a fight, a fixer\'s job of rank 5 (station) or a roaming one, and a combat contract, today (7 kills) / proposed (two squads)');
  row('danger', '', 'board pays', 'station fixer, rank 1-10', 'proposed', 'contract, 1 / 2 / 3 squads'); for (let d = 1; d <= 9; d++) { const m = mid(QUESTS.rewards[d]), b = STATION_MERC_BASE_REWARD[d]; row(d, '', QUESTS.rewards[d].map(k0).join(' to '), k0(b) + ' to ' + k0(4 * b), k0(m * up(1)) + ' to ' + k0(m * up(10)), d < 3 ? [1, 2, 3].map(n => k0(m * HUNT * n)).join(' / ') : ''); }
  console.log(); row('danger', '', 'board, an hour', 'station fixer', 'roaming fixer', 'contract'); const roam = avg(MERC_QUEST_POOL.map(s => s.reward)), two = (a, b) => k0(a) + ' / ' + k0(b);
  for (let d = 1; d <= 6; d++) { const js = G.jobs.filter(j => j.danger === d), way = avg(js.map(j => j.way)), m = mid(QUESTS.rewards[d]), f = G.jobs.filter(j => j.danger === d && j.fight), pay = f.length ? avg(f.map(j => j.pay)) : m; row(d, '', k0(hour(d, pay, 1, way)), two(hour(d, STATION_MERC_BASE_REWARD[d] * 1.5, 1, way), hour(d, m * up(5), 1, way)), two(hour(d, roam, 1, way), hour(d, pay, 1, way)), d < 3 ? two(hour(d, mid(CONTRACTS.rewards[3]), kills[2] / CONFIG.spawn.ships[d - 1], 0), hour(d, m * HUNT * 2, 2, 0)) : ''); }
  console.log(fails.length ? '\nFAIL  ' + fails.join('; ') : '\nGREEN  finds as planned, a second gun in time, and the next ship in 0.8 to 1.2 of the time before'); process.exitCode = fails.length ? 1 : 0;
};
globalThis.LOOT_TABLES = LOOT_TABLES;
