// A patch of Mira at the new angle, checked: node tools/world_demo/check_world.js   (0 = all green)
// The way from the screen to the ground and back, every person and thing by a tap, who is drawn over whom round every large thing,
// walking where the stick points, and the field worked by tap and by a row. Plays the page's own code, without drawing.
const fs = require('fs'), path = require('path'), vm = require('vm');
const page = fs.readFileSync(path.join(__dirname, 'world_demo.html'), 'utf8'), fails = [], ck = (c, m) => { if (!c) fails.push(m); };
ck(!/<script[^>]+src=|<link|https?:\/\/[^\s"'<>)]+\.(js|css|png|woff)/.test(page), 'the page asks for nothing from outside');
ck(/<title>Mira world test<\/title>\s*<meta name="claude:search" content="[^".]+\. [^".]+\.">/.test(page), 'title and description');

const noop = () => {}, ctx2d = () => new Proxy({}, { get: (o, k) => k in o ? o[k] : k === 'measureText' ? s => ({ width: s.length * 7 }) : k === 'getTransform' ? () => ({ a: 2, d: 2, e: 0, f: 0 }) : k.startsWith('create') ? () => ({ addColorStop: noop }) : noop, set: (o, k, v) => (o[k] = v, true) });
const canvas = () => ({ width: 780, height: 1688, style: {}, getContext: k => k === '2d' ? ctx2d() : null, addEventListener: noop, getBoundingClientRect: () => ({ width: 390, height: 844 }) });
const box = { console, performance, URLSearchParams, setTimeout, Image: class {}, innerWidth: 390, innerHeight: 844, devicePixelRatio: 2, location: { search: '' }, getComputedStyle: () => ({}), addEventListener: noop, requestAnimationFrame: noop, document: { createElement: canvas, getElementById: canvas, addEventListener: noop } };
box.window = box.globalThis = box; vm.createContext(box);
const scripts = [...page.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).filter(s => !s.startsWith('/* vendor/')), last = scripts.length - 1;
scripts[last] = 'RoomRig.available = () => true; LandRig.prepareStep = () => 0; LandRig.ready = () => null;' + scripts[last];   // the page, without a graphics card
vm.runInContext(scripts.join('\n;\n') + '\n;globalThis.OUT = { OVERWORLD, HallRig, LandRig, HallView, BldgRig, CharRig, MIRA_PATCH, MIRA_FOLK, MIRA_BEDS, S, DEMO, input };', box, { timeout: 60000 });
const { OVERWORLD, HallRig, LandRig, HallView, BldgRig, CharRig, MIRA_PATCH, MIRA_FOLK, MIRA_BEDS, S, DEMO, input } = box.OUT, T = 48, DT = 1 / 60;
const world = () => OVERWORLD._world(), run = (until, most = 30) => { let t = 0; while (t < most && !until()) { DEMO.step(DT); t += DT; } return t; };
function enter(at) { OVERWORLD.release(); input.ax = input.ay = 0; OVERWORLD.visit(S, DEMO.HOST); const w = world(); if (at) { w.player.x = w.room.x + (at[0] + 0.5) * T; w.player.y = w.room.y + (at[1] + 0.5) * T; } run(() => !world().fadeDir, 5); for (let i = 0; i < 90; i++) DEMO.step(DT); return world(); }
const pixel = p => { const c = OVERWORLD._cam(); return [(p.x - c.x) * c.z + 195, (p.y - c.y) * c.z + 422]; };   // of the picture, on a screen of 390 x 844
const plan = LandRig.plan(MIRA_PATCH), V = plan.view, room = enter().room, over = (tx, ty, h = 0) => { const p = V.to(tx * T, ty * T, h); return pixel({ x: p.x + room.x, y: p.y + room.y }); };

// ── one projection, there and back ──
{ let worst = 0, off = 0, n = 0, tap = 0; for (let y = 1; y < plan.h * T; y += 11) for (let x = 1; x < plan.w * T; x += 11) { if (plan.ground(Math.floor(x / T), Math.floor(y / T)) === 'cliff') continue; const p = plan.see(x, y), q = plan.spot(p.x, p.y), r = plan.see(q.x, q.y); worst = Math.max(worst, Math.hypot(r.x - p.x, r.y - p.y)); if (plan.rise(q.x / T, q.y / T) <= plan.rise(x / T, y / T) + 0.01) off = Math.max(off, Math.hypot(q.x - x, q.y - y)); n++; }
  ck(worst < 0.5 && off < 0.5, 'screen to ground and back: ' + worst.toFixed(3) + ' px on the screen, ' + off.toFixed(3) + ' px on the ground');
  for (let x = 5; x < 390; x += 20) for (let y = 5; y < 844; y += 20) { const q = OVERWORLD._spot(x, y), u = (q.x - room.x) / T, v = (q.y - room.y) / T, [X, Y] = pixel(OVERWORLD.drawnAt(q)), rock = plan.upper(Math.floor(u), Math.floor(v)) && Math.abs(Y - y) > 40; if (rock || u < 0 || v < 0 || u >= plan.w || v >= plan.h) continue; tap = Math.max(tap, Math.hypot(X - x, Y - y)); } ck(tap < 0.5, 'a tap and back through the camera: ' + tap.toFixed(3) + ' px'); console.log('there and back: ' + n + ' spots, at most ' + Math.max(worst, tap).toFixed(4) + ' px'); }
ck(CharRig.create(CharRig.LOOKS.hero, { view: V.body }).view.pitch === V.pitch, 'people are seen from the same height');
for (let y = 0; y < plan.h; y++) for (let x = 0; x < plan.w; x++) if (!plan.upper(x, y) && plan.rise(x + 0.5, y + 0.5) === 0) ck(!plan.upper(x + 1, y) && !plan.upper(x, y + 1), 'high ground in front of low ground at ' + x + ',' + y);

// ── the data ──
for (const f of MIRA_FOLK) for (const [x, y] of [f.at, ...(f.rounds || [])]) ck(!plan.solid(x, y), f.id + ' stands in something at ' + x + ',' + y);
for (const t of plan.things) if (t.o.act) ck(!plan.solid(...t.door), t.id + ': its front is blocked at ' + t.door);
for (const [x, y] of MIRA_BEDS) ck(plan.ground(x, y) === 'field', 'a bed off the field at ' + x + ',' + y);
{ const seen = new Map(); for (const t of plan.things) for (let y = t.y0; y < t.y1; y++) for (let x = t.x0; x < t.x1; x++) { const k = x + ',' + y; ck(!seen.has(k), t.id + ' and ' + seen.get(k) + ' both on ' + k); seen.set(k, t.id); } }
{ const w = enter(), X = w.room.x / T, Y = w.room.y / T; let shut = 0, open = 0; for (let y = 0; y < plan.h; y++) for (let x = 0; x < plan.w; x++) if (['stone', 'dirt', 'field'].includes(plan.ground(x, y)) && !plan.solid(x, y)) { open++; if (!OVERWORLD._findPath(w, Math.floor(w.player.x / T), Math.floor(w.player.y / T), x + X, y + Y)) shut++; } ck(!shut, shut + ' of ' + open + ' tiles of ways and field cannot be reached'); }

// ── everyone and everything, by one tap on its picture ──
let taps = 0, longest = 0;
for (const { id } of world().E.filter(e => e.kind === 'npc' || e.kind === 'thing' || e.kind === 'well')) {
  const from = world().E.find(e => e.id === id), i = from.i, near = i == null ? null : plan.things[i].door, at0 = near || MIRA_FOLK.find(f => f.id === id).at; let ok = false, t = 0;
  for (const [dx, dy] of [[0, 5], [-4, 1], [4, 1], [3, -3], [0, 2]]) {   // from a few steps away
    const s = [at0[0] + dx, at0[1] + dy]; if (plan.solid(...s)) continue; const w = enter(s), e = w.byId[id], b = plan.boxes[i], at = OVERWORLD.drawnAt(e), p = i == null ? pixel({ x: at.x, y: at.y - 34 }) : over((b.x1 - 14) / T, (b.y1 - 14) / T, b.lift + Math.min(0.5, b.high * 0.6)); if (p[0] < 5 || p[0] > 385 || p[1] < 95 || p[1] > 765) continue;
    if (e.kind === 'well') w.sv.can = 0; OVERWORLD._tapAt(...p, S); t = run(() => !!world().dlg || (e.kind === 'well' && w.sv.can > 0), 14); const d = world().dlg; ok = e.kind === 'well' ? w.sv.can > 0 : !!d && (d.npc ? d.npc.id === id : d.name === e.name); OVERWORLD.hush(); break;
  } taps++; longest = Math.max(longest, t); ck(ok, 'a tap on ' + from.name + ' (' + id + ') gets there and opens it');
}
for (const [x, y] of [[13, 24], [20, 22], [20, 7], [20, 5], [18, 25], [28, 29]]) { const w = enter([[2, 0], [-2, 0], [-2, 1], [0, 3], [1, 2]].map(([a, b]) => [x + a, y + b]).find(q => !plan.solid(...q))), p = over(x + 0.5, y + 0.5, plan.rise(x + 0.5, y + 0.5)); if (plan.ground(x, y) === 'field') continue; OVERWORLD._tapAt(...p, S); run(() => !w.player.path, 14); taps++; ck(Math.hypot((w.player.x - w.room.x) / T - x - 0.5, (w.player.y - w.room.y) / T - y - 0.5) < 0.4, 'a tap on the ground at ' + x + ',' + y + ' walks there'); }
console.log('taps: ' + taps + ', the longest way ' + longest.toFixed(1) + ' s');

// ── who is drawn over whom: the rule the picture uses against the real shapes, by rays to the viewer ──
{ let spots = 0, large = 0, wrong = 0, met = 0; const done = new Set();
  const ray = (m, o, d) => { const { pos, idx } = m; for (let i = 0; i < m.solid; i += 3) { const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3, e0 = pos[b] - pos[a], e1 = pos[b + 1] - pos[a + 1], e2 = pos[b + 2] - pos[a + 2], f0 = pos[c] - pos[a], f1 = pos[c + 1] - pos[a + 1], f2 = pos[c + 2] - pos[a + 2], h0 = d[1] * f2 - d[2] * f1, h1 = d[2] * f0 - d[0] * f2, h2 = d[0] * f1 - d[1] * f0, det = e0 * h0 + e1 * h1 + e2 * h2; if (Math.abs(det) < 1e-9) continue; const s0 = o[0] - pos[a], s1 = o[1] - pos[a + 1], s2 = o[2] - pos[a + 2], u = (s0 * h0 + s1 * h1 + s2 * h2) / det; if (u < 0 || u > 1) continue; const q0 = s1 * e2 - s2 * e1, q1 = s2 * e0 - s0 * e2, q2 = s0 * e1 - s1 * e0, v = (d[0] * q0 + d[1] * q1 + d[2] * q2) / det; if (v < 0 || u + v > 1) continue; if ((f0 * q0 + f1 * q1 + f2 * q2) / det > 0.03) return true; } return false; };
  for (const t of plan.things) { const key = t.id + t.many + t.q; if (t.id === 'ship' || done.has(key) || t.box.high < 0.7) continue; done.add(key); large++;
    const m = BldgRig.sculpt(LandRig.modelOf(t.id, t.many, 'mira'), LandRig.VIEWS[t.q]), b = t.box, g = 17, X = [b.x0 - g, (b.x0 + b.x1) / 2, b.x1 + g], Y = [b.y0 - g, (b.y0 + b.y1) / 2, b.y1 + g], eye = LandRig.VIEWS[t.q].eye;
    for (const x of X) for (const y of Y) { if (x === X[1] && y === Y[1]) continue; spots++; const hidden = HallRig.hides(b, x, y); for (const h of [0.15, 0.45, 0.75]) { const o = LandRig.turn([(x - t.at.x) / HallView.UNIT, h, (y - t.at.y) / HallView.UNIT], t.q); if (ray(m, o, hidden ? eye.map(v => -v) : eye)) { wrong++; fails.push(t.id + (hidden ? ' lies behind' : ' covers') + ' who stands at ' + ((x - b.x0) / T).toFixed(1) + ',' + ((y - b.y0) / T).toFixed(1) + ' of it, ' + h + ' up'); } } if (hidden && ray(m, LandRig.turn([(x - t.at.x) / HallView.UNIT, 0.45, (y - t.at.y) / HallView.UNIT], t.q), eye)) met++; } }
  ck(met > large / 2, 'the rays meet the things at all'); console.log('order: ' + spots + ' spots round ' + large + ' large things, ' + met + ' of them hidden');
  // and the things among themselves: whatever lies nearer is laid later
  const at = (t) => { const p = V.to(t.at.x, t.at.y, t.box.lift); return { foot: t.box, at: { x: p.x - 90, y: p.y - 200, w: 180, h: 220 }, t }; }, list = LandRig.sorted(plan.things.map(at)), pos = new Map(list.map((q, i) => [q.t, i])); let bad = 0; for (const a of plan.things) for (const b of plan.things) if (a !== b && Math.abs(a.x0 - b.x0) + Math.abs(a.y0 - b.y0) < 7 && a.box.x1 <= b.box.x0 && a.box.y1 <= b.box.y0 && pos.get(a) > pos.get(b)) bad++; ck(!bad, bad + ' things in the wrong order'); }

// ── walking: where the stick points on the screen, and at one speed over the ground whatever the way ──
{ let worst = 0, slow = 1e9, fast = 0; for (let i = 0; i < 16; i++) { const a = i / 16 * 2 * Math.PI, w = enter([20, 12]), p = w.player; w.npcs.forEach(n => { n.rounds = null; n.path = null; }); w.solid.fill(0); input.ax = Math.cos(a); input.ay = Math.sin(a); for (let k = 0; k < 40; k++) DEMO.step(DT); const s0 = V.to(p.x, p.y), x0 = p.x, y0 = p.y; for (let k = 0; k < 40; k++) DEMO.step(DT); const s1 = V.to(p.x, p.y), v = Math.hypot(p.x - x0, p.y - y0) / 40 / DT, way = Math.atan2(s1.y - s0.y, s1.x - s0.x); worst = Math.max(worst, Math.abs(Math.sin(way - a))); slow = Math.min(slow, v); fast = Math.max(fast, v); }
  ck(worst < 0.02, 'the stick points where one goes'); ck(fast - slow < 1.5, 'one speed every way: ' + slow.toFixed(1) + ' to ' + fast.toFixed(1)); console.log('walking: 16 ways, ' + slow.toFixed(1) + ' to ' + fast.toFixed(1) + ' px/s, off by ' + (worst * 57.3).toFixed(2) + ' degrees at most');
  enter([20, 12]); OVERWORLD.tap(200, 500, S); OVERWORLD.drag(60, 0); const p = world().player, a = OVERWORLD.drawnAt(p); for (let k = 0; k < 20; k++) DEMO.step(DT); const b = OVERWORLD.drawnAt(p); OVERWORLD.release(); ck(b.x > a.x + 15 && Math.abs(b.y - a.y) < 3, 'a drag to the right walks to the right'); }

// ── the field: each tool on the very tile tapped, and a row by a drag along it ──
{ const tool = id => { const x = { hand: 40, hoe: 100, seeds: 200, can: 340 }[id]; DEMO.paint(); OVERWORLD._tapAt(x, 844 - 48, S); }, dug = w => { const X = w.room.x / T, Y = w.room.y / T, W = plan.w + 2; return { soil: (x, y) => w.sv.tilled.includes((y + Y) * W + x + X), crop: (x, y) => w.sv.crops[(y + Y) * W + x + X], n: () => w.sv.tilled.length }; }, tapTile = (x, y) => OVERWORLD._tapAt(...over(x + 0.5, y + 0.5), S), idle = w => run(() => !w.player.path && !w.player.act && !w.player.swing && !w.player.queue, 20);
  const row = (w, cells) => { const px = cells.map(([x, y]) => over(x + 0.5, y + 0.5)); OVERWORLD.tap(...px[0], S); for (const p of px) for (let k = 0; k < 4; k++) { OVERWORLD.drag(p[0] - px[0][0], p[1] - px[0][1]); DEMO.step(DT); } OVERWORLD.release(); idle(w); };
  let w = enter([17, 28]), d = dug(w), n = d.n(); tool('hoe'); for (const [x, y] of [[19, 28], [22, 26], [15, 29]]) { tapTile(x, y); idle(w); n++; ck(d.soil(x, y) && d.n() === n, 'the hoe digs just the bed tapped, ' + x + ',' + y); }
  tapTile(20, 27); idle(w); const line = [16, 17, 18, 19, 20, 21].map(x => [x, 28]); row(w, [[20, 27], ...line.slice().reverse()]); ck(line.every(([x, y]) => d.soil(x, y)), 'a drag along the diamond digs the row: ' + line.filter(([x, y]) => d.soil(x, y)).length + ' of 6'); ck([16, 17, 18].every(x => !d.soil(x, 29)), 'and no bed beside it');
  tool('seeds'); tapTile(19, 28); idle(w); ck(d.crop(19, 28) && d.crop(19, 28).sp === 'carrot', 'seeds go into the bed tapped');
  w = enter([17, 28]); d = dug(w); tool('can'); tapTile(20, 26); idle(w); ck(d.crop(20, 26).wet && !d.crop(19, 26).wet && !d.crop(20, 25).wet, 'the can waters just the bed tapped'); row(w, [[18, 26], [19, 26]]); ck(d.crop(19, 26).wet && d.crop(18, 26).wet, 'a drag waters the row');
  tool('hand'); tapTile(17, 25); idle(w); ck(!d.crop(17, 25) && d.crop(16, 25), 'a ripe bed is picked by hand'); console.log('field: hoe, seeds, can and hand on the right beds, rows by a drag'); }
console.log(fails.length ? fails.map(f => 'FAIL  ' + f).join('\n') + '\nWORLD TEST FAILED (' + fails.length + ')' : 'WORLD TEST ALL GREEN'); process.exit(fails.length ? 1 : 0);
