// The evening, the bench at the house door, the ship's scars, the lantern and the cantina's six (overworld.js), played in the built game without a screen, on all
// six worlds:  node tools/world_demo/check_evening.js     exit 1 names what is wrong. By touch, with pictures: touch_land.js, act evening.
globalThis.__HARNESS_HEADLESS__ = true; const fs = require('fs'), path = require('path'), html = fs.readFileSync(path.join(__dirname, '../../game.html'), 'utf8'), mark = /\n  return \{\n    T, G, SEEDS,/, code = html.match(/<script>([\s\S]*?)<\/script>/)[1];
if (!mark.test(code)) throw new Error('overworld.js hands out its parts in another way: mend this check'); (0, eval)(code.replace(mark, m => m.replace('return {', 'return { _in: c => eval(c),')) + ';globalThis.N = NEIGHBOURS; globalThis.LAND = BUILDINGS.LAND;');
const fails = [], ck = (c, m) => { if (!c && !fails.includes(m)) fails.push(m); }, O = OVERWORLD, I = O._in, copy = o => JSON.parse(JSON.stringify(o)), KEYS = Object.keys(O.WORLD_DEFS), DT = 0.05; Math.random = (a => () => (a = a * 16807 % 2147483647) / 2147483647)(7);
const w = () => O._world(), near = (a, b, d) => Math.abs(a - b) <= d, S = () => { GAME.init(); const s = GAME.state; Object.assign(s, { onPlanet: false, docked: false }); return s; };
// Lands, and lets the picture come. until(f, most): seconds until f holds.
const until = (s, f, most = 400) => { let t = 0; for (; t < most && !f(); t += DT) O.tick(DT, s); return t; }, land = (s, k) => { s.onPlanet = false; O.land(s, k); until(s, () => !w().fadeDir && !w().fade, 9); w().hail = w().dlg = w().card = null; return w().sv; };

for (const k of KEYS) {
  // ── the evening ──
  const s = S(), sv = land(s, k), R = I('ruleOf')(w()), d = sv.day; sv.weather = 'clear'; sv.time = 6;
  const noon = R && R.noon ? until(s, () => sv.time >= R.noon) : 0; ck(!noon || near(noon, (R.noon - 6) * 20, 1), k + ': noon comes after ' + noon.toFixed(0) + ' s'); const day = noon + until(s, () => sv.time >= 18), late = until(s, () => sv.day > d); ck(near(day, 240, 1), k + ': the day lasts ' + day.toFixed(0) + ' s'); ck(near(late, 240, 2), k + ': the evening lasts ' + late.toFixed(0) + ' s'); ck(sv.time < 6.1 && sv.day === d + 1, k + ': after midnight comes the next morning');
  until(s, () => !w().fadeDir && !w().fade, 9); w().dlg = w().card = null; const bed = t => { sv.time = t; w().dlg = null; I('openBed')(w(), s); const has = w().dlg.choices.some(c => c[0] === 'Sleep'); w().dlg = null; return has; }; ck(!bed(17.99) && bed(18) && bed(23.9), k + ': the bed takes you from 6 pm to midnight');
  const at = I('lampsAt'); ck(at(12) === 0 && at(17) === 0 && at(18) > 0.5 && at(21) === 1 && at(3) === 1 && at(7) === 0, k + ': lamps are lit at 6 pm and out by day'); let was = 0; for (let t = 12; t < 24; t += 0.05) { ck(at(t) >= was, k + ': the lamps go down at ' + t.toFixed(1)); was = at(t); }
}
{ // a day of work on land of one's own is minutes of play, whatever the hour
  const s = S(), sv = land(s, 'mira'), c0 = GAME.clock ? GAME.clock() : 0; ck(LAND.workDay === 20, 'a day of work is 20 minutes'); sv.time = 18; for (let i = 0; i < 200; i++) { GAME.state.t += DT; O.tick(DT, s); } ck(near(GAME.clock() - c0, 10, 0.1), 'the clock of the lands is play time'); ck(near(sv.time, 18.25, 0.01), 'ten seconds are a quarter of an evening hour, not ' + sv.time.toFixed(2)); }
console.log(fails.length ? fails.map(f => 'FAIL  ' + f).join('\n') : 'evening: ' + KEYS.length + ' worlds, all green'); process.exitCode = +!!fails.length;
