// The evening, the bench at the house door, the ship's scars, the lantern and the cantina's six (overworld.js), played in the built game without a screen, on all
// six worlds:  node tools/world_demo/check_evening.js     exit 1 names what is wrong. By touch, with pictures: touch_land.js, act evening.
globalThis.__HARNESS_HEADLESS__ = true; const fs = require('fs'), path = require('path'), html = fs.readFileSync(path.join(__dirname, '../../game.html'), 'utf8'), mark = /\n  return \{\n    T, G, SEEDS,/, code = html.match(/<script>([\s\S]*?)<\/script>/)[1];
if (!mark.test(code)) throw new Error('overworld.js hands out its parts in another way: mend this check'); (0, eval)(code.replace(mark, m => m.replace('return {', 'return { _in: c => eval(c),')) + ';globalThis.N = NEIGHBOURS; globalThis.LAND = BUILDINGS.LAND; globalThis.RoomRig = RoomRig;');
const fails = [], ck = (c, m) => { if (!c && !fails.includes(m)) fails.push(m); }, O = OVERWORLD, I = O._in, copy = o => JSON.parse(JSON.stringify(o)), KEYS = Object.keys(O.WORLD_DEFS), DT = 0.05; Math.random = (a => () => (a = a * 16807 % 2147483647) / 2147483647)(7); RoomRig.available = () => true;   // the open lands, as they are with a screen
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
for (const k of KEYS) {
  // ── the bench ──
  const s = S(), sv = land(s, k), R = I('ruleOf')(w()), e = w().E.find(q => q.act === 'sit'), p = w().player, door = w().byId.farmhouse.door, [MW] = O.size(), hush = () => { w().card = w().dlg = w().hail = null; }; ck(e && Math.hypot(e.tx - door[0], e.ty - door[1]) <= 5, k + ': a bench by the house door'); if (!e) continue;
  ck(e.seats.length === 2 && e.seats.every(([x, y]) => !w().solid[y * MW + x]) && w().solid[e.ty * MW + e.tx], k + ': the two tiles before it are free');
  const go = pick => { hush(); const [x, y] = e.seats[0]; Object.assign(p, { x: (x + 0.5) * 48, y: (y + 0.5) * 48, path: null, act: null, sit: null, off: null }); I('useThing')(w(), s, e); const d = w().dlg, c = d.choices.find(q => q[0].startsWith(pick)); w().dlg = null; if (c && c[1]) c[1](); return [d.text, !!c]; };
  // the clock: from any hour, dry or rain, exactly to 6 pm, the noon rule as if he had waited; not a second without being asked
  for (const wet of ['clear', 'rain']) for (const from of [6, 9.5, 11.99, 14, 17.9]) {
    sv.weather = wet; sv.time = from; const F = I('fieldOf')(w()), i = Object.keys(F.crops)[0] || (F.crops[e.ty * MW + e.tx + 9] = { sp: w().def.crops[0], prog: 0, wet: 1 }, Object.keys(F.crops)[0]), day = sv.day; Object.assign(F.crops[i], { prog: 0, over: 0, wet: 1 }); delete F.crops[i].sip;
    const [text, ok] = go('Sit until'); ck(ok && text, k + ': it asks'); const took = until(s, () => sv.time >= 18, 20); ck(took < 8 && near(sv.time, 18, 1e-6) && sv.day === day, k + ': from ' + from + ' it is 6 pm, not ' + sv.time.toFixed(2)); ck(p.sit && !w().lapse, k + ': he sits, and the clock is itself again'); const c = F.crops[i]; ck(!R || !R.noon || from >= 12 || c.sip, k + ': at noon the beds dried while he sat');
    const t = sv.time; until(s, () => false, 4); ck(near(sv.time, t + 4 / 40, 0.01), k + ': after 6 pm no faster than ever'); ck(!go('Sit until')[1], k + ': after 6 pm nobody offers him the lamps'); p.sit = p.off = null; }
  sv.time = 9; go('Not now'); until(s, () => false, 2); ck(!p.sit && near(sv.time, 9.1, 0.01), k + ': not now is not now'); go('Just sit'); until(s, () => false, 2); ck(p.sit && near(sv.time, 9.2, 0.01), k + ': just sitting moves no clock');
  go('Sit until'); until(s, () => false, 1); const t = sv.time; p.path = [{ x: p.x + 40, y: p.y }]; until(s, () => false, 1); ck(!p.sit && !p.off && !w().lapse && near(sv.time, t + 0.05, 0.11), k + ': up again, the clock is itself again');
  { sv.time = 9; const F = I('fieldOf')(w()), all = Object.values(F.crops); all.forEach(c => { c.prog = 0; c.wet = c.over = 0; }); sv.weather = 'clear'; const n = go('Not now')[0]; sv.weather = 'rain'; const r = go('Not now')[0]; if (!R || !R.moist && !R.piece) { ck(/^(One bed is|\d+ beds are) still dry\./.test(n), k + ': says first how many beds are dry: ' + n); ck(/^No bed is dry\./.test(r), k + ': in the rain none is: ' + r); } }
  sv.weather = 'clear'; sv.time = 23.9; go('Sit down'); const d = sv.day; until(s, () => sv.day > d, 20); until(s, () => !w().fadeDir && !w().fade, 9); ck(sv.day === d + 1 && !p.sit && !p.off, k + ': midnight comes to him on the bench too');
}
for (const k of KEYS) {
  // ── scars: as she came down, until the next morning; mended all the same ──
  const s = S(), fly = left => { s.onPlanet = false; s.hp.hull = s.hp.hullMax * left; s.hp.armor = s.hp.armorMax * left; s.fuel = 1; land(s, k); }, ship = () => I('onLand')(w()).find(q => q.id === 'ship'), laid = () => w().room.plan.placed.get(ship().key);
  fly(1); ck(!ship().o.damage, k + ': no scars after a calm flight'); fly(0.95); ck(!ship().o.damage, k + ': nor after a scratch'); fly(0.3); ck(near(ship().o.damage, 0.7, 1e-6) && laid().o.damage === ship().o.damage, k + ': scars after a hard flight'); ck(s.hp.hull === s.hp.hullMax && s.hp.armor === s.hp.armorMax && s.fuel === s.fuelMax, k + ': hull and tank are full at once');
  O._newDay(w(), true); ck(!ship().o.damage && !laid().o.damage, k + ': gone the next morning'); until(s, () => false, 1); fly(0.3); O.launch(s); until(s, () => !s.onPlanet, 5); ck(!s.onPlanet, k + ': lifting off at once works'); fly(1); ck(!ship().o.damage, k + ': and the next calm landing shows none');
}
for (const k of KEYS) {
  // ── the late greeting: a lantern, words for the hour, and home; the evening's six ──
  const s = S(), D = N.WORLDS[k].dock, come = t => { s.onPlanet = false; const sv = s.overworld && s.overworld[k]; if (sv) sv.time = t; O.land(s, k); until(s, () => (w().hail || {}).text, 9); return [w().hail && w().hail.text, w().npcs.find(n => n.def.slot === 6)]; };
  come(8); come(8); { const [text, n] = come(12); ck(D.greet.includes(text) && !I('isLate')(w(), n), k + ': by day the usual greeting, no lantern: ' + text); }
  for (const t of [20.05, 23.94]) { const [text, n] = come(t); ck(D.late.includes(text) && I('isLate')(w(), n), k + ': at ' + t + ' he has a lantern and words for the hour: ' + text); ck(I('goesIn')(w(), n) === I('LIVES')[6], k + ': and then he goes home'); if (t < 21) { until(s, () => n.in, 240); ck(n.in === I('LIVES')[6], k + ': he is at home at last, not ' + n.in); } }
  const { sv } = w(), b = w().byId.cantina, all = I('townsfolk')(w()), inn = t => { sv.time = t; sv.day++; return all.filter(n => I('goesIn')(w(), n) === 'cantina').length; }; ck(inn(12) === 0 && inn(18.6) === 6 && inn(21.9) === 6 && inn(23.1) === 0, k + ': six in the cantina from half past six to ten, none at noon or at midnight');
  for (const t of [18.6, 21]) { sv.time = t; I('settleFolk')(w()); const r = I('buildRoom')(w(), b), at = r.npcs.filter(n => n.sits); ck(at.length === 6 && new Set(at.map(n => n.x + ',' + n.y)).size === 6, k + ': six sit there, each in a place of their own, not ' + at.length); }
  sv.time = 21; ck([1, 2, 3].every(i => I('whereIs')(i, 21) === I('LIVES')[i]), 'smith, trader and leader stay at their work');
}
{ // a day of work on land of one's own is minutes of play, whatever the hour
  const s = S(), sv = land(s, 'mira'), c0 = GAME.clock ? GAME.clock() : 0; ck(LAND.workDay === 20, 'a day of work is 20 minutes'); sv.time = 18; for (let i = 0; i < 200; i++) { GAME.state.t += DT; O.tick(DT, s); } ck(near(GAME.clock() - c0, 10, 0.1), 'the clock of the lands is play time'); ck(near(sv.time, 18.25, 0.01), 'ten seconds are a quarter of an evening hour, not ' + sv.time.toFixed(2)); }
console.log(fails.length ? fails.map(f => 'FAIL  ' + f).join('\n') : 'evening: ' + KEYS.length + ' worlds, all green'); process.exitCode = +!!fails.length;
