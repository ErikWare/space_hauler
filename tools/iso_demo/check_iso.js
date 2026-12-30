// The cantina at the new angle, checked: node tools/iso_demo/check_iso.js   (0 = all green)
// The way from the screen to the floor and back, a cube on a tile, every person and thing by a tap, who is drawn over whom
// round every large thing, and walking where the stick points. Plays the page's own code, without drawing.
const fs = require('fs'), path = require('path'), vm = require('vm');
const page = fs.readFileSync(path.join(__dirname, 'iso_demo.html'), 'utf8'), fails = [], ck = (c, m) => { if (!c) fails.push(m); };
ck(!/<script[^>]+src=|<link|https?:\/\/[^\s"'<>)]+\.(js|css|png|woff)/.test(page), 'the page asks for nothing from outside');
ck(/<title>Cantina test<\/title>\s*<meta name="claude:search" content="[^".]+\. [^"]+\.">/.test(page), 'title and description');

const noop = () => {}, ctx2d = () => new Proxy({}, { get: (o, k) => k in o ? o[k] : k === 'measureText' ? s => ({ width: s.length * 7 }) : k === 'getTransform' ? () => ({ a: 2, d: 2, e: 0, f: 0 }) : k.startsWith('create') ? () => ({ addColorStop: noop }) : noop, set: (o, k, v) => (o[k] = v, true) });
const canvas = () => ({ width: 780, height: 1688, style: {}, getContext: k => k === '2d' ? ctx2d() : null, addEventListener: noop, getBoundingClientRect: () => ({ width: 390, height: 844 }) });
const box = { console, performance, URLSearchParams, setTimeout, Image: class {}, innerWidth: 390, innerHeight: 844, devicePixelRatio: 2, location: { search: '' }, getComputedStyle: () => ({}), addEventListener: noop, requestAnimationFrame: noop, document: { createElement: canvas, getElementById: canvas, addEventListener: noop } };
box.window = box.globalThis = box; vm.createContext(box);
const scripts = [...page.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).filter(s => !s.startsWith('/* vendor/')), last = scripts.length - 1;
scripts[last] = 'RoomRig.available = () => true; HallRig.prepareStep = () => 0; HallRig.room = () => null;' + scripts[last];   // the page, without a graphics card
vm.runInContext(scripts.join('\n;\n') + '\n;globalThis.OUT = { WALK, OVERWORLD, HallRig, HallView, HallLight, RoomRig, CharRig, TWO, S, DEMO, input };', box, { timeout: 60000 });
const { WALK, OVERWORLD, HallRig, HallView, RoomRig, CharRig, TWO, S, DEMO, input } = box.OUT, T = 48, DT = 1 / 60, ID = WALK.roomOf('new'), plan = RoomRig.plan(ID), V = plan.view, R = TWO.parts.new;
const world = () => OVERWORLD._world(), run = (until, most = 30) => { let t = 0; while (t < most && !until()) { DEMO.step(DT); t += DT; } return t; }, still = () => run(() => !world().fadeDir && !WALK.busy(), 5);
const enter = (part = 'new', at) => { OVERWORLD.release(); input.ax = input.ay = 0; WALK.enter(S, part, at); still(); };
const pixel = p => { const c = OVERWORLD._cam(); return [(p.x - c.x) * c.z + 195, (p.y - c.y) * c.z + 422]; };   // of the picture, on a screen of 390 x 844

// ── one projection, there and back ──
{ let worst = 0, off = 0, n = 0; enter(); for (let y = 0; y <= plan.h * T - 1; y += 7) for (let x = 0; x <= plan.w * T - 1; x += 7) { const p = plan.see(x, y), q = plan.spot(p.x, p.y), r = plan.see(q.x, q.y); worst = Math.max(worst, Math.hypot(r.x - p.x, r.y - p.y)); if (plan.rise(q.x / T, q.y / T) <= plan.rise(x / T, y / T) + 0.01) off = Math.max(off, Math.hypot(q.x - x, q.y - y)); n++; }   // but for the bit of stairs the level beside them hides
  ck(worst < 0.5 && off < 0.5, 'screen to floor and back: ' + worst.toFixed(3) + ' px on the screen, ' + off.toFixed(3) + ' px on the floor');
  const w = world(); let tap = 0; for (let x = 5; x < 390; x += 35) for (let y = 5; y < 844; y += 35) { const q = OVERWORLD._spot(x, y), [X, Y] = pixel(OVERWORLD.drawnAt(q)); tap = Math.max(tap, Math.hypot(X - x, Y - y)); } ck(tap < 0.5, 'a tap and back through the camera: ' + tap.toFixed(3) + ' px'); console.log('there and back: ' + n + ' spots, at most ' + Math.max(worst, tap).toFixed(4) + ' px'); }
// ── a cube on a tile, by the camera that draws things, against the tile as walking and tapping know it ──
for (const [tx, ty] of [[2, 10], [12, 13], [15, 4], [2, 2]]) {
  const up = plan.rise(tx + 0.5, ty + 0.5), c = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([a, b]) => [(tx + a) * T, (ty + b) * T]), tile = c.map(p => V.to(...p, up)), foot = c.map(p => V.px(V.place(...p, up))), top = c.map(p => V.px(V.place(...p, up + HallView.U))), way = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; for (const q of [foot, top]) ck(Math.abs(Math.sin(way(q[i], q[j]) - way(tile[i], tile[j]))) < 1e-6, 'cube on ' + tx + ',' + ty + ': edge ' + i + ' runs along the tile'); ck(Math.hypot(foot[i].x - tile[i].x, foot[i].y - tile[i].y) < 1e-6, 'and stands on it'); ck(Math.abs(foot[i].x - top[i].x) < 1e-6 && top[i].y < foot[i].y, 'its uprights are upright'); }
  ck(Math.abs((tile[1].x - tile[3].x) / (tile[2].y - tile[0].y) - 2) < 1e-6, 'a tile is twice as wide as high');
}
ck(CharRig.create(CharRig.LOOKS.hero, { view: V.body }).view.pitch === V.pitch && CharRig.create(CharRig.LOOKS.hero, { view: V.body }).view.tilt === 0, 'people are seen from the same height, their feet on the same floor');
{ const F = RoomRig.plan(WALK.roomOf('old')); ck(F.view === HallView.front && F.see(100, 200).x === 100 && F.see(100, 200).y === 200, 'the old angle is as it was'); }

// ── the data ──
for (const [what] of R.things) ck(HallRig.PIECES[what], 'no piece ' + what);
for (const f of R.folk) for (const [x, y] of [...(f.at ? [f.at] : []), ...(f.rounds || [])]) ck(!plan.solid(x, y), f.id || f.name + ' stands in something at ' + x + ',' + y);
ck(R.folk.length === TWO.parts.old.folk.length && R.folk.every((f, i) => (f.id || f.name) === (TWO.parts.old.folk[i].id || TWO.parts.old.folk[i].name)), 'the same people in both');
const A = HallRig.assemble(ID); ck(A.lights.length <= 16, 'at most 16 lamps');

// ── everyone and everything, by one tap on its picture from the start ──
let taps = 0, longest = 0; const far = (b, p) => Math.max(b.x0 - p.x, p.x - b.x1, b.y0 - p.y, p.y - b.y1);
enter(); const names = [...world().npcs.filter(n => !n.keeper).map(n => n.id), ...world().E.filter(e => e.kind === 'thing').map(e => e.id)];
for (const id of names) { enter(); const e = world().E.find(q => q.id === id), at = OVERWORLD.drawnAt(e), b = plan.boxes[e.i], mid = e.kind === 'npc' ? { x: at.x, y: at.y - 34 } : (q => ({ x: q.x + world().room.x, y: q.y + world().room.y }))(b.open ? V.to(b.turn ? b.x0 : (b.x0 + b.x1) / 2, b.turn ? (b.y0 + b.y1) / 2 : b.y0, 0.7) : V.to(b.x1 - 20, b.y1 - 20, 0.6)); OVERWORLD._tapAt(...pixel(mid), S); const t = run(() => !!world().dlg, 14), d = world().dlg, who = e.counter ? 'mira_hobb' : e.id; taps++; longest = Math.max(longest, t);
  ck(d && (d.npc ? d.npc.id === who : d.name === e.name.toUpperCase()), 'a tap on ' + e.name + ' (' + id + ') gets there and opens it: ' + (d ? d.name : 'nothing')); OVERWORLD.hush(); }
{ enter(); const n = world().npcs.find(n => n.keeper), at = OVERWORLD.drawnAt(n); OVERWORLD._tapAt(...pixel({ x: at.x, y: at.y - 40 }), S); run(() => !!world().dlg, 14); ck(world().dlg && world().dlg.npc === n, 'a tap on the barkeep reaches him over the bar'); OVERWORLD.hush(); taps++; }
R.things.forEach(([what, x, y, o], i) => { if (o && o.act || HallRig.PIECES[what].open) return; enter(); const b = plan.boxes[i], w = world(), up = plan.rise((b.x0 + b.x1) / 2 / T, (b.y0 + b.y1) / 2 / T), p = V.to((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, up); OVERWORLD._tapAt(...pixel({ x: p.x + w.room.x, y: p.y + w.room.y }), S); const t = run(() => !w.player.path && !w.player.act, 14); taps++; longest = Math.max(longest, t); ck(far(b, { x: w.player.x - w.room.x, y: w.player.y - w.room.y }) < T, 'a tap on ' + what + ' at ' + x + ',' + y + ' walks up to it'); });
console.log('taps: ' + taps + ', the longest way ' + longest.toFixed(1) + ' s');

// ── who is drawn over whom: the rule the picture uses against the real shapes, by rays to the viewer ──
{ const m = A.k.done(), pos = m.pos, idx = m.idx, U = HallView.UNIT, eye = V.eye; let spots = 0, large = 0;
  const ray = (o, d, ranges) => { for (const [from, to] of ranges) for (let i = from; i < to; i += 3) { const [a, b, c] = [0, 1, 2].map(j => idx[i + j] * 3), e = [0, 1, 2].map(k => pos[b + k] - pos[a + k]), f = [0, 1, 2].map(k => pos[c + k] - pos[a + k]), h = [d[1] * f[2] - d[2] * f[1], d[2] * f[0] - d[0] * f[2], d[0] * f[1] - d[1] * f[0]], det = e[0] * h[0] + e[1] * h[1] + e[2] * h[2]; if (Math.abs(det) < 1e-9) continue; const s = [0, 1, 2].map(k => o[k] - pos[a + k]), u = (s[0] * h[0] + s[1] * h[1] + s[2] * h[2]) / det; if (u < 0 || u > 1) continue; const q = [s[1] * e[2] - s[2] * e[1], s[2] * e[0] - s[0] * e[2], s[0] * e[1] - s[1] * e[0]], v = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) / det; if (v < 0 || u + v > 1) continue; if ((f[0] * q[0] + f[1] * q[1] + f[2] * q[2]) / det > 1e-4) return true; } return false; };
  const all = A.things.map((q, i) => ({ ...q, i })); R.things.forEach(([what], i) => { const b = plan.boxes[i]; if (Math.max(b.x1 - b.x0, b.y1 - b.y0) <= T || HallRig.PIECES[what].open) return; large++;
    const parts = all.filter(q => q.id === what && q.foot.x0 > b.x0 - 24 && q.foot.x1 < b.x1 + 24 && q.foot.y0 > b.y0 - 24 && q.foot.y1 < b.y1 + 24), g = 17, X = [b.x0 - g, (b.x0 + b.x1) / 2, b.x1 + g], Y = [b.y0 - g, (b.y0 + b.y1) / 2, b.y1 + g]; ck(parts.length, what + ' has parts');
    for (const x of X) for (const y of Y) { if (x === X[1] && y === Y[1]) continue; spots++; for (const q of parts) { const up = plan.rise((b.x0 + b.x1) / 2 / T, (b.y0 + b.y1) / 2 / T), hidden = HallRig.hides(q.foot, x, y); for (const h of [0.15, 0.45, 0.75]) { const o = V.place(x, y, up + h); if (hidden) ck(!ray(o, eye.map(v => -v), q.ranges), what + ' lies behind who stands at ' + (x / T).toFixed(1) + ',' + (y / T).toFixed(1) + ', and must not cover them'); else ck(!ray(o, eye, q.ranges), what + ' stands before who is at ' + (x / T).toFixed(1) + ',' + (y / T).toFixed(1) + ', and must cover them'); } } }
  });
  { const k = plan.stand, before = all.filter(q => q.id === 'bar' && HallRig.hides(q.foot, k.x, k.y)); ck(before.length >= 2 && before.length < all.filter(q => q.id === 'bar').length, 'the barkeep stands between the counter and the shelf'); }
  console.log('order: ' + spots + ' spots round ' + large + ' large things'); }

// ── walking: where the stick points on the screen, and at one speed over the floor whatever the way ──
{ let worst = 0, slow = 1e9, fast = 0; for (let i = 0; i < 16; i++) { const a = i / 16 * 2 * Math.PI, open = { x: 14.5, y: 12.1, turn: 0 }; enter('new', open); const w = world(), p = w.player; w.npcs.forEach(n => { n.rounds = null; n.path = null; }); w.solid.fill(0); input.ax = Math.cos(a); input.ay = Math.sin(a); for (let k = 0; k < 40; k++) DEMO.step(DT); const s0 = OVERWORLD.drawnAt(p), x0 = p.x, y0 = p.y; for (let k = 0; k < 20; k++) DEMO.step(DT); const s1 = OVERWORLD.drawnAt(p), v = Math.hypot(p.x - x0, p.y - y0) * 3; input.ax = input.ay = 0; worst = Math.max(worst, Math.abs(Math.sin(Math.atan2(s1.y - s0.y, s1.x - s0.x) - a))); slow = Math.min(slow, v); fast = Math.max(fast, v); }
  ck(worst < 0.02, 'the stick points where one goes'); ck(fast - slow < 1.5 && Math.abs(fast - 150) < 2, 'one speed every way: ' + slow.toFixed(1) + ' to ' + fast.toFixed(1)); console.log('walking: 16 ways, ' + slow.toFixed(1) + ' to ' + fast.toFixed(1) + ' px/s, off by ' + (worst * 57.3).toFixed(2) + ' degrees at most');
  enter(); OVERWORLD.tap(200, 500, S); OVERWORLD.drag(60, 0); const p = world().player, a = OVERWORLD.drawnAt(p); for (let k = 0; k < 20; k++) DEMO.step(DT); const b = OVERWORLD.drawnAt(p); OVERWORLD.release(); ck(b.x > a.x + 15 && Math.abs(b.y - a.y) < 3, 'a drag to the right walks to the right'); }
for (const [to, ax, ay] of [['hangar', -1, -0.5], ['market', 1, -0.5]]) { enter('new', to); input.ax = ax; input.ay = ay; run(() => !!world().dlg, 3); ck(world().dlg && world().dlg.name === 'TO THE ' + to.toUpperCase(), 'walking against the ' + to + ' door says where it leads'); OVERWORLD.hush(); }

// ── the button: the same spot, there and back ──
for (const [part, x, y] of [['new', 2, 10], ['new', 8, 11], ['new', 13, 4], ['new', 15, 11], ['new', 5, 2], ['old', 2, 12], ['old', 8, 9]]) { enter(part, { x, y, turn: 1 }); DEMO.swap(); run(() => WALK.part() !== part, 3); still(); const q = DEMO.spotNow(), other = WALK.part(); ck(other !== part && !RoomRig.plan(WALK.roomOf(other)).solid(Math.round(q.x), Math.round(q.y)), part + ' ' + x + ',' + y + ': a free spot in the other hall'); DEMO.swap(); run(() => WALK.part() === part, 3); still(); const r = DEMO.spotNow(); ck(Math.hypot(r.x - x, r.y - y) < 0.05, part + ' ' + x + ',' + y + ': and back to the same spot (' + r.x.toFixed(2) + ',' + r.y.toFixed(2) + ')'); }
console.log(fails.length ? fails.map(f => 'FAIL  ' + f).join('\n') + '\nCANTINA TEST FAILED (' + fails.length + ')' : 'CANTINA TEST ALL GREEN'); process.exit(fails.length ? 1 : 0);
