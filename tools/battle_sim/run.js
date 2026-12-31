#!/usr/bin/env node
// Battles without a screen:  node tools/battle_sim/run.js [scenario,scenario|all|sectors|hulls|finds|spawns] [pilots=none,all,managed] [runs=200] [seed=0] [json=<file>]
//                            node tools/battle_sim/run.js modules    what every module, passive and affix is worth, measured (modules.js)
//                            node tools/battle_sim/run.js loot [runs=300] [seed=0]   finds, gold and time to the next ship, today and as proposed (loot.js); finds: fights with the named ones
//                            node tools/battle_sim/run.js --check    both in short: the fixed set, with bounds; exit 1 if one is broken
// The same seed gives the same battle. What is what: scenarios.js (the battles), sectors.js (whole sectors; hulls: every ship at every kind, takes long), spawns.js (every way enemies come), pilots.js (who flies), fight.js (stage and measures).
const fs = require('fs'), os = require('os'), path = require('path'), vm = require('vm'), { fork } = require('child_process');
const PARTS = ['loot', 'loot_tables', 'sectors', 'sites', 'spawns', 'scenarios', 'pilots', 'fight', 'modules'];
function load() { require('./load.js')(); parts(); }
function parts() { for (const f of PARTS) vm.runInThisContext(fs.readFileSync(path.join(__dirname, f + '.js'), 'utf8'), { filename: f + '.js' }); }

if (process.send) {   // a helper: plays what it is sent
  load(); process.on('message', m => { const out = []; for (let i = m.from; i < m.to; i++) out.push(FIGHT.play(SCENARIOS[m.sc], m.pilot, i)); process.send({ m, out }); });
  process.send({ ready: true });
} else main();

async function main() {
  const args = process.argv.slice(2), opt = Object.fromEntries(args.filter(a => a.includes('=')).map(a => a.split('=')));
  if (args.includes('--check')) return check();
  if (args[0] === 'loot') { const G = require('../world_sim/game.js'); parts(); return LOOT_TABLES(G, +(opt.runs || 300), +(opt.seed || 0)); }
  load(); if (args[0] === 'modules') return MODULES.check((ok, t) => console.log((ok ? 'GREEN  ' : 'FAIL   ') + t));
  const GROUPS = { sectors: q => q.sector && !q.hulls, hulls: q => q.hulls, finds: q => q.finds, spawns: q => q.spawns };
  const want = args.find(a => !a.includes('=')) || 'all', names = want === 'all' ? Object.keys(SCENARIOS).filter(n => !SCENARIOS[n].sector && !SCENARIOS[n].finds && !SCENARIOS[n].spawns) : GROUPS[want] ? Object.keys(SCENARIOS).filter(n => GROUPS[want](SCENARIOS[n])) : want.split(','), jobs = [];
  for (const n of names) { if (!SCENARIOS[n]) { console.error('no scenario ' + n + '; there are: ' + Object.keys(SCENARIOS).join(' ')); process.exit(1); } for (const p of (opt.pilots ? opt.pilots.split(',') : SCENARIOS[n].pilots || ['none', 'all', 'managed'])) jobs.push([n, p]); }
  const rows = await many(jobs, +(opt.runs || 200), +(opt.seed || 0)); head(); for (const r of rows) line(r.sc, r.pilot, r.runs); if (opt.json) fs.writeFileSync(opt.json, JSON.stringify(rows));
}

// Shared out over the processors, ten battles at a time; the order of the results does not depend on who was first.
function many(jobs, runs, seed) {
  const rows = jobs.map(([sc, pilot, n]) => ({ sc, pilot, runs: new Array(n || runs) })), todo = []; rows.forEach((r, row) => { for (let i = 0; i < r.runs.length; i += 10) todo.push({ row, sc: r.sc, pilot: r.pilot, from: seed + i, to: seed + Math.min(r.runs.length, i + 10) }); });
  return new Promise((ok, no) => { let left = todo.length; const n = Math.min(todo.length, Math.max(1, os.cpus().length - 2)), next = k => { const m = todo.shift(); if (m) k.send(m); else k.kill(); };
    for (let i = 0; i < n; i++) { const k = fork(__filename); k.on('message', x => { if (x.m) { x.out.forEach((r, j) => rows[x.m.row].runs[x.m.from - seed + j] = r); if (!--left) ok(rows); } next(k); }); k.on('exit', c => c && no(new Error('a helper ended with ' + c))); } });
}

function sums(runs) {
  const n = runs.length, av = (a, f) => a.length ? a.reduce((v, x) => v + f(x), 0) / a.length : 0, of = e => runs.filter(r => r.end === e), done = runs.filter(r => r.end === 'won' || r.end === 'away');
  return { n, won: of('won').length / n, away: of('away').length / n, died: of('died').length / n, secs: av(done.length ? done : runs, r => r.t), taken: [0, 1, 2].map(i => av(runs, r => r.taken[i])), pool: [0, 1, 2].map(i => av(runs, r => r.pool[i])), foe: av(runs, r => r.foePool), fuel: av(runs, r => r.fuel), left: av(runs, r => r.left), dry: runs.filter(r => r.left < 0.02).length / n, far: av(runs, r => r.far), most: av(runs, r => r.most), trips: av(runs, r => r.trips), safe: runs.filter(r => r.end === 'won' || r.end === 'away').length / n, hurt: runs.filter(r => r.taken[0] + r.taken[1] + r.taken[2] > 0).length / n, stray: Math.max(...runs.map(r => r.stray)), kills: av(runs, r => r.kills) };
}
const pc = v => (100 * v).toFixed(0) + '%';
function head() { console.log('scenario                   pilot    won  away  died  secs | lost: shield armour  hull (own pool)     enemy pool | fuel used  left  dry | travelled  behind it  trips  killed'); }
function line(sc, pilot, runs) { const v = sums(runs); console.log(sc.padEnd(26), pilot.padEnd(8), pc(v.won).padStart(4), pc(v.away).padStart(5), pc(v.died).padStart(5), v.secs.toFixed(0).padStart(5), '|', v.taken.map(x => x.toFixed(0).padStart(6)).join(' '), (' (' + v.pool.map(x => x.toFixed(0)).join('/') + ')').padEnd(18), v.foe.toFixed(0).padStart(8), '|', pc(v.fuel).padStart(8), pc(v.left).padStart(6), pc(v.dry).padStart(4), '|', v.far.toFixed(0).padStart(8), v.most.toFixed(1).padStart(7), v.trips.toFixed(1).padStart(8), v.kills.toFixed(1).padStart(7)); return v; }

// Few battles, wide bounds: it finds a rule that broke, not a number that moved a little.
async function check() {
  load(); const CHECKS = globalThis.SCENARIO_CHECKS, runs = 40; let bad = 0; const say = (ok, t) => { console.log((ok ? 'GREEN  ' : 'FAIL   ') + t); if (!ok) bad++; };
  const one = () => JSON.stringify(FIGHT.play(SCENARIOS.early, 'managed', 7)), a = one(); FIGHT.play(SCENARIOS.middle, 'all', 3); say(a === one(), 'the same seed gives the same battle');
  const rows = await many(CHECKS.map(c => [c.sc, c.pilot, c.runs]), runs, 0);
  rows.forEach((r, i) => { const v = sums(r.runs), c = CHECKS[i], out = Object.entries({ ...c.want, stray: [0, 1] }).filter(([k, [lo, hi]]) => v[k] < lo || v[k] > hi).map(([k, w]) => k + ' ' + v[k].toFixed(2) + ' not in ' + w.join('..')); say(!out.length, c.sc + ' / ' + c.pilot + ': ' + (out.join(', ') || Object.keys(c.want).map(k => k + ' ' + v[k].toFixed(2)).join(', '))); });
  SPAWNS.check(say);
  MODULES.check((ok, t) => { if (!ok) say(false, t); }); if (!bad) say(true, 'every module, passive and affix does what it says');
  console.log(bad ? 'BATTLE SIM FAILED (' + bad + ')' : 'BATTLE SIM GREEN'); process.exit(bad ? 1 : 0);
}
