// The jump gates, checked: node tools/world_demo/check_gates.js   (0 = all green)
// One broken gate on each world, on foot from the pad and clear of doors, beds and every way; refused, paid for once, and then from each world to the
// next and back, by taps on its own buttons. What the ship drags or guards keeps it shut. Plays the page's own code without drawing.
const { load } = require('./areas_page.js'), fails = [], ck = (c, m) => { if (!c && fails.length < 30) fails.push(m); return !!c; }, ALL = ['mira', 'selene', 'dusk', 'sorn', 'cinder', 'vesper'];
const g = load(), { OVERWORLD: O, CONFIG, LandAreas, DEMO, S, T, run, world } = g, PRICE = CONFIG.jumpGates; ck(Object.keys(PRICE).join() === ALL.join(), 'prices for ' + Object.keys(PRICE));
const still = () => { run(() => world().fadeDir <= 0 && !world().fade, 8); world().card = null; }, gate = () => world().byId.jump_gate, tile = v => Math.floor(v / T);
const press = f => { DEMO.paint(); const r = O._rects().find(f); if (!r) return false; O.tap(r.x + r.w / 2, r.y + r.h / 2, S); O.release(); return true; };
// Walks to the gate as a tap on it would, and reads its card.
const card = () => { const w = world(), e = gate(); w.dlg = null; w.play = null; w.hail = null; O._order(w, S, O._actionFor(w, S, e.x, e.y, e)); run(() => world().dlg, 40); return ck(w.dlg && w.dlg.name === 'Jump gate', w.key + ': the gate does not answer') ? w.dlg : { rows: [], text: '' }; };
S.gates = {};
// The dock hand speaks of it on one landing, and never again. (The page itself has landed once before, when he says who he is.)
const hail = () => { O.land(S, 'mira'); still(); let l = ''; run(() => (l = (world().hail || {}).text || ''), 12); return l; }, said = [hail(), hail(), hail()].map(l => /jump gate/i.test(l)); ck(said.join() === 'true,false,false', 'the dock hand speaks of the gate: ' + said);
for (const key of ALL) {
  O.land(S, key); still(); const w = world(), e = gate(), { plan } = w.room, L = LandAreas.WORLDS[key].areas.home, s = L.start; if (!ck(e && w.E.includes(e), key + ' has no gate')) continue;
  const [x, y] = e.door, at = [x, y - 1], way = (a, b) => O._findPath(w, ...a, ...b), long = (q, a) => q.reduce(([n, u, v], p) => [n + Math.hypot(p.x - u, p.y - v), p.x, p.y], [0, (a[0] + 0.5) * T, (a[1] + 0.5) * T])[0] / T, q = way([s.x, s.y], [x, y]);
  ck(q && long(q, [s.x, s.y]) < 45, key + ': ' + (q ? long(q, [s.x, s.y]).toFixed(0) + ' tiles from the pad' : 'no way to the gate')); ck(!plan.solid(...at) || plan.shapes(...at), key + ': the ring is shut');
  for (const [n, d] of Object.entries(L.ways)) ck(way([x, y], d.out), key + ': no way from the gate to ' + n); for (const b of w.E.filter(q => q.kind === 'bldg' && q.door)) ck(way([x, y], b.door), key + ': no way to ' + b.id);
  for (let v = at[1] - 2; v <= at[1] + 2; v++) for (let u = x - 3; u <= x + 3; u++) { ck(!w.farmable[v * plan.w + u], key + ': a bed beside the gate'); ck(!w.plots.some(p => u >= p.r[0] && u <= p.r[2] && v >= p.r[1] && v <= p.r[3]), key + ': it stands on land for sale'); }
  for (let u = x - 1; u <= x + 1; u++) ck(!['dirt', 'stone', 'water'].includes(plan.ground(u, at[1])), key + ': it stands on the way');
  S.credits = PRICE[key] - 1; let d = card(); ck(d.rows[0] && d.rows[0].label.includes(PRICE[key].toLocaleString('en-US') + ' gold'), key + ': the price is not on the card'); press(r => r.mode === 'gateFix'); ck(!S.gates[key] && S.credits === PRICE[key] - 1, key + ': fixed without the gold');
  w.dlg = null; S.credits = PRICE[key] + 7; card(); ck(press(r => r.mode === 'gateFix') && S.gates[key] === 1 && S.credits === 7, key + ': not fixed for its price'); ck([...plan.placed.values()].some(t => t.id === 'jump_gate_lit'), key + ': it does not light up'); run(() => !w.play, 8); ck(way([x, y + 1], at), key + ': one cannot walk into the ring');
  d = card(); ck(d.rows.length === 5 && d.rows.filter(r => r.acts.length).length === ALL.indexOf(key), key + ': the card offers ' + d.rows.filter(r => r.acts.length).map(r => r.k)); if (key === 'mira') ck(/second gate/.test(d.text), 'alone, it does not say that a second one is needed'); ck(S.credits === 7, key + ': paid twice');
}
const jump = to => { const from = world().key; card(); if (!ck(press(r => r.mode === 'gateJump' && r.row.k === to), from + ' has no button to ' + to)) return; run(() => world().key === to, 20); const w = world(), p = w.player; if (!ck(w.key === to, from + ' does not lead to ' + to)) return; still(); const [x, y] = gate().door; ck(tile(p.x) === x && tile(p.y) === y && S.onPlanet && S.currentPlanetName === to, 'from ' + from + ' he does not stand before the gate of ' + to); ck(S.credits === 7, 'a jump cost gold'); };
for (const key of ALL) { const to = ALL[(ALL.indexOf(key) + 1) % 6]; if (world().key !== key) jump(key); jump(to); jump(key); }
for (const [what, held, free] of [['a tow', { tows: [{}] }, { tows: [] }], ['a freighter', { contracts: [{ status: 'active', type: 'escort' }] }, { contracts: [{ status: 'complete', type: 'escort' }] }], ['a station under attack', { contracts: [{ status: 'active', type: 'defense' }] }, { contracts: [] }], ['a wing', { tutorWing: {} }, { tutorWing: null }]]) {
  Object.assign(S, held); const w = world(), d = card(); ck(/stays shut/.test(d.text), what + ': the card does not say why'); press(r => r.mode === 'gateJump'); run(() => world() !== w, 3); ck(world() === w, what + ' went through'); Object.assign(S, free); ck(/Where to/.test(card().text), what + ': it does not open again');
}
console.log(fails.length ? fails.map(f => 'FAIL  ' + f).join('\n') + '\nGATES TEST FAILED' : 'GATES TEST ALL GREEN'); process.exitCode = fails.length ? 1 : 0;
