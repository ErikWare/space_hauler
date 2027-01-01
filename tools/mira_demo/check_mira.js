// The stations of the demo page, checked: node tools/mira_demo/check_mira.js [station ids; without one all of them, three at a time]   (0 = all green)
// In every hall: the way from the screen to the floor and back, a cube on a tile, who is drawn over whom round every large thing,
// and everything by a tap on its picture. Every doorway lies opposite its other side on the plan of the station and is walked
// through by a tap and with the stick, without coming back by itself. Nothing in the data is missing, every place and person
// answers, and every walk from the ship takes 8 seconds at most. Taps and doorways are tried from the farthest and the nearest view too, and no view shows what lies past a hall. Plays the page's own code with the real clock steps, without drawing.
const fs = require('fs'), path = require('path'), vm = require('vm'), { spawn } = require('child_process');
const asked = process.argv.slice(2).filter(a => /^\d+$/.test(a)); if (asked.length !== 1) return all();
const HERE = __dirname, MOST = 8, page = fs.readFileSync(path.join(HERE, 'mira_demo.html'), 'utf8');
const fails = [], ck = (c, m) => { if (!c) fails.push(m); };
ck(!/<script[^>]+src=|<link|https?:\/\/[^\s"'<>)]+\.(js|css|png|woff)/.test(page), 'the page asks for nothing from outside');

const noop = () => {}, ctx2d = () => new Proxy({}, { get: (o, k) => k in o ? o[k] : k === 'measureText' ? s => ({ width: s.length * 7 }) : k === 'getTransform' ? () => ({ a: 2, d: 2, e: 0, f: 0 }) : k.startsWith('create') ? () => ({ addColorStop: noop }) : noop, set: (o, k, v) => (o[k] = v, true) });
const canvas = () => ({ width: 780, height: 1688, style: {}, getContext: k => k === '2d' ? ctx2d() : null, addEventListener: noop, getBoundingClientRect: () => ({ width: 390, height: 844 }) });
const box = { console, performance, URLSearchParams, setTimeout, Image: class {}, innerWidth: 390, innerHeight: 844, devicePixelRatio: 2, location: { search: '?station=' + asked[0] }, getComputedStyle: () => ({}), addEventListener: noop, requestAnimationFrame: noop, document: { createElement: canvas, getElementById: canvas, addEventListener: noop } };
box.window = box.globalThis = box; vm.createContext(box);
const scripts = [...page.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).filter(s => !s.startsWith('/* vendor/')), last = scripts.length - 1;
scripts[last] = 'RoomRig.available = () => true; HallRig.prepareStep = () => 0; HallRig.room = () => null;' + scripts[last];   // the page, without a graphics card
vm.runInContext(scripts.join('\n;\n') + '\n;globalThis.OUT = { WALK, OVERWORLD, HallRig, HallView, RoomRig, CharRig, RESIDENTS, STATION, S, DEMO, input, CONFIG };', box, { timeout: 60000 });
const { WALK, OVERWORLD, HallRig, HallView, RoomRig, CharRig, RESIDENTS, STATION, S, DEMO, input, CONFIG } = box.OUT, { parts, places } = STATION, T = 48, DT = 1 / 60, VIEWS = [1, 0.75, 1.15], V = HallView.turned;
console.log('── ' + STATION.name); const world = () => OVERWORLD._world(), run = (until, most = 30) => { let t = 0; while (t < most && !until()) { DEMO.step(DT); t += DT; } return t; }, still = () => run(() => !world().fadeDir && !WALK.busy(), 5);
const enter = (part, what) => { OVERWORLD.release(); input.ax = input.ay = 0; WALK.enter(S, part, what); still(); }, planOf = id => RoomRig.plan(WALK.roomOf(id));
const stand = (x, y) => { const w = world(); w.player.x = w.room.x + x * T; w.player.y = w.room.y + y * T; w.player.path = null; };   // in tiles
const pixel = p => { const c = OVERWORLD._cam(); return [(p.x - c.x) * c.z + 195, (p.y - c.y) * c.z + 422]; }, inRoom = p => ({ x: p.x + world().room.x, y: p.y + world().room.y });   // of the picture, on a screen of 390 x 844
const far = (b, p) => Math.max(b.x0 - p.x, p.x - b.x1, b.y0 - p.y, p.y - b.y1), rad = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

// ── the data ──
for (const id in parts) {
  const R = parts[id], plan = planOf(id), on = id + ': ';
  for (const list of ['things', 'hung']) for (const [what] of R[list]) ck(HallRig.PIECES[what], on + 'no piece ' + what);
  for (const t of R.things) { const act = t[3] && t[3].act; if (act && act !== 'talk') ck(places[act], on + 'no place ' + act); if (act) ck(plan.uses.some(u => u.act === act), on + act + ' has no free tile to use it from'); }
  for (const f of R.folk) { const who = f.id ? RESIDENTS[f.id] : f; ck(who && who.name && CharRig.LOOKS[who.look], on + (f.id || f.look) + ' has a name and a look'); ck(who && who.lines && who.lines.length, on + (who && who.name) + ' has something to say'); ck(!f.offers || places[f.offers], on + 'no place ' + f.offers); for (const [x, y] of [...(f.at ? [f.at] : []), ...(f.rounds || [])]) ck(!plan.solid(x, y), on + (f.id || f.name) + ' stands in something at ' + x + ',' + y); }
}
const folk = Object.values(parts).flatMap(p => p.folk), named = folk.filter(f => f.id).map(f => f.id);
ck(new Set(named).size === named.length && Object.values(RESIDENTS).filter(r => r.station === +asked[0]).every(r => named.includes(r.key)) && ['station', 'main'].every(job => folk.filter(f => f.job === job).length === 1), 'everybody who lives here is there once, and one foreman: ' + named);
ck(Object.keys(places).every(act => WALK.targets().some(t => t.act === act) || folk.some(f => f.offers === act)), 'every place stands somewhere, or somebody takes one there');
ck(folk.some(f => f.keeper && f.id) && parts[STATION.start].ship, 'there is a barkeep, and the ship hangs where one starts');

// ── one plan: no hall over another, and doorways face each other across a short way ──
const doors = Object.keys(parts).flatMap(id => planOf(id).doors.map(d => ({ from: id, d }))), size = id => [parts[id].map[0].length, parts[id].map.length], onPlan = (id, d) => [parts[id].at[0] + d.mid.x - d.out[0] * 0.5, parts[id].at[1] + d.mid.y - d.out[1] * 0.5];
for (const a in parts) for (const b in parts) if (a < b) { const [ax, ay] = parts[a].at, [aw, ah] = size(a), [bx, by] = parts[b].at, [bw, bh] = size(b); ck(ax + aw < bx || bx + bw < ax || ay + ah < by || by + bh < ay, a + ' and ' + b + ' lie over each other'); }
for (const { from, d } of doors) {
  const back = planOf(d.to).doors.find(q => q.to === from); ck(back, from + ' to ' + d.to + ': no doorway back'); if (!back) continue; const [x, y] = onPlan(from, d), [X, Y] = onPlan(d.to, back), way = (X - x) * d.out[0] + (Y - y) * d.out[1], off = Math.abs((X - x) * d.out[1] + (Y - y) * d.out[0]);
  ck(d.out[0] === -back.out[0] && d.out[1] === -back.out[1] && off < 0.01, from + ' to ' + d.to + ': the two doorways do not face each other'); ck(way >= 2 && way <= 9, from + ' to ' + d.to + ': ' + way + ' tiles between them');
}

// ── every hall ──
let spots = 0, off = 0, taps = 0, longest = 0, round = 0, large = 0;
for (const id in parts) {
  const R = parts[id], plan = planOf(id), on = id + ': ', reach = R.start; enter(id);
  // one projection, there and back
  for (let y = 0; y <= plan.h * T - 1; y += 7) for (let x = 0; x <= plan.w * T - 1; x += 7) { const p = plan.see(x, y), q = plan.spot(p.x, p.y), r = plan.see(q.x, q.y); off = Math.max(off, Math.hypot(r.x - p.x, r.y - p.y)); if (plan.rise(q.x / T, q.y / T) <= plan.rise(x / T, y / T) + 0.01) off = Math.max(off, Math.hypot(q.x - x, q.y - y)); spots++; }   // but for the bit of stairs the level beside them hides
  for (let x = 5; x < 390; x += 35) for (let y = 5; y < 844; y += 35) { const q = OVERWORLD._spot(x, y); if (plan.way(Math.floor((q.x - world().room.x) / T), Math.floor((q.y - world().room.y) / T))) continue; const [X, Y] = pixel(OVERWORLD.drawnAt(q)); off = Math.max(off, Math.hypot(X - x, Y - y)); }
  // a cube on a tile, by the camera that draws things, against the tile as walking and tapping know it
  for (const [tx, ty] of [[0, 0], [plan.w - 1, 0], [0, plan.h - 1], [plan.w - 1, plan.h - 1], [reach.x, reach.y]]) {
    const up = plan.rise(tx + 0.5, ty + 0.5), c = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([a, b]) => [(tx + a) * T, (ty + b) * T]), tile = c.map(p => V.to(...p, up)), foot = c.map(p => V.px(V.place(...p, up))), top = c.map(p => V.px(V.place(...p, up + HallView.U))), way = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; for (const q of [foot, top]) ck(Math.abs(Math.sin(way(q[i], q[j]) - way(tile[i], tile[j]))) < 1e-6, on + 'cube on ' + tx + ',' + ty + ': edge ' + i + ' runs along the tile'); ck(Math.hypot(foot[i].x - tile[i].x, foot[i].y - tile[i].y) < 1e-6, on + 'and stands on it'); ck(Math.abs(foot[i].x - top[i].x) < 1e-6 && top[i].y < foot[i].y, on + 'its uprights are upright'); }
    ck(Math.abs((tile[1].x - tile[3].x) / (tile[2].y - tile[0].y) - 2) < 1e-6, on + 'a tile is twice as wide as high');
  }
  // from the farthest view to the nearest: wherever one stands nothing past the hall is seen, a finger finds the floor it is on, and what is set stays
  for (const [d, want] of [[-1, 0.75], [1, 1.15]]) {
    enter(id); for (let i = 0; i < 9; i++) { input.zoomEdge = d; run(() => false, 0.1); } run(() => false, 1); const c = OVERWORLD._cam(), w = world(); ck(S.hallZoom === want && !S.landZoom && Math.abs(c.z - plan.zoom * want) < 1e-6, on + 'as far as ' + want + ': ' + S.hallZoom + ', ' + c.z);
    for (const [x, y] of [[0.5, 0.5], [plan.w - 0.5, 0.5], [0.5, plan.h - 0.5], [plan.w - 0.5, plan.h - 0.5]]) { stand(x, y); run(() => false, 2); const { x0, x1, y0, y1 } = plan.sight, X = c.x - w.room.x, Y = c.y - w.room.y, a = 195 / c.z, b = CONFIG.H / 2 / c.z; ck(X - a > x0 - 1 && X + a < x1 + 1 && Y - b > y0 - (want > 1 ? 48 / c.z : 0) - 1 && Y + b < y1 + 1, on + 'nothing past the hall is seen from ' + x + ',' + y + ' at ' + want); const q = OVERWORLD._spot(195, 300), [u, v] = pixel(OVERWORLD.drawnAt(q)); ck(Math.hypot(u - 195, v - 300) < 0.5 || plan.way(Math.floor((q.x - w.room.x) / T), Math.floor((q.y - w.room.y) / T)), on + 'a finger finds its floor at ' + want); }
  }
  // everyone and everything, by one tap on its picture from the hall's start, from every view
  const names = [...world().npcs.filter(n => !n.keeper).map(n => n.id), ...world().E.filter(e => e.kind === 'thing' && !e.way).map(e => e.id)];
  for (const zoom of VIEWS) for (const name of names) { S.hallZoom = zoom; enter(id); const e = world().E.find(q => q.id === name), at = OVERWORLD.drawnAt(e), b = plan.boxes[e.i], mid = e.kind === 'npc' ? { x: at.x, y: at.y - 34 } : inRoom(V.to(b.x1 - 20, b.y1 - 20, plan.rise((b.x0 + b.x1) / 2 / T, (b.y0 + b.y1) / 2 / T) + 0.6)), place = places[e.act]; OVERWORLD._tapAt(...pixel(mid), S); const t = run(() => !!world().dlg, 14), d = world().dlg, who = e.counter ? world().npcs.find(n => n.keeper).id : e.id; taps++; longest = Math.max(longest, t);
    ck(d && (place ? d.name === place.name.toUpperCase() : d.npc && d.npc.id === who), on + 'a tap on ' + (e.name || name) + ' at ' + zoom + ' gets there and opens it: ' + (d ? d.name : 'nothing')); OVERWORLD.hush(); } S.hallZoom = 1;
  { enter(id); const n = world().npcs.find(n => n.keeper), at = n && OVERWORLD.drawnAt(n); if (n) { OVERWORLD._tapAt(...pixel({ x: at.x, y: at.y - 40 }), S); run(() => !!world().dlg, 14); ck(world().dlg, on + 'a tap on ' + n.name + ' reaches over the counter'); OVERWORLD.hush(); taps++; } }
  R.things.forEach(([what, x, y, o], i) => { if (o && o.act || HallRig.PIECES[what].open) return; enter(id); const b = plan.boxes[i], w = world(); OVERWORLD._tapAt(...pixel(inRoom(V.to((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, plan.rise((b.x0 + b.x1) / 2 / T, (b.y0 + b.y1) / 2 / T)))), S); const other = w.player.act && w.player.act.ent; const t = run(() => !w.player.path && !w.player.act, 14); taps++; longest = Math.max(longest, t); ck(other || far(b, { x: w.player.x - w.room.x, y: w.player.y - w.room.y }) < T * 2, on + 'a tap on ' + what + ' at ' + x + ',' + y + ' walks up to it, or to what stands before it'); OVERWORLD.hush(); });
  // who is drawn over whom: the rule the picture uses against the real shapes, by rays to the viewer
  const A = HallRig.assemble(WALK.roomOf(id)), m = A.k.done(), pos = m.pos, idx = m.idx, eye = V.eye; ck(A.lights.length <= 16 && A.solid > 1000, on + 'builds, with 16 lamps at most (' + A.lights.length + ')');
  const ray = (o, d, ranges) => { for (const [from, to] of ranges) for (let i = from; i < to; i += 3) { const [a, b, c] = [0, 1, 2].map(j => idx[i + j] * 3), e = [0, 1, 2].map(k => pos[b + k] - pos[a + k]), f = [0, 1, 2].map(k => pos[c + k] - pos[a + k]), h = [d[1] * f[2] - d[2] * f[1], d[2] * f[0] - d[0] * f[2], d[0] * f[1] - d[1] * f[0]], det = e[0] * h[0] + e[1] * h[1] + e[2] * h[2]; if (Math.abs(det) < 1e-9) continue; const s = [0, 1, 2].map(k => o[k] - pos[a + k]), u = (s[0] * h[0] + s[1] * h[1] + s[2] * h[2]) / det; if (u < 0 || u > 1) continue; const q = [s[1] * e[2] - s[2] * e[1], s[2] * e[0] - s[0] * e[2], s[0] * e[1] - s[1] * e[0]], v = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) / det; if (v < 0 || u + v > 1) continue; if ((f[0] * q[0] + f[1] * q[1] + f[2] * q[2]) / det > 1e-4) return true; } return false; };
  const around = (what, list, X, Y, up) => { ck(list.length, on + what + ' has parts'); large++; for (const x of X) for (const y of Y) { if (x === X[1] && y === Y[1] && !up.in) continue; round++; for (const q of list) { const hidden = HallRig.hides(q.foot, x, y); for (const h of [0.15, 0.45, 0.75]) { const o = V.place(x, y, plan.rise(x / T, y / T) + h); if (hidden) ck(!ray(o, eye.map(v => -v), q.ranges), on + what + ' ' + (q.part || '') + ' lies behind who stands at ' + (x / T).toFixed(1) + ',' + (y / T).toFixed(1) + ', and must not cover them'); else ck(!ray(o, eye, q.ranges), on + what + ' ' + (q.part || '') + ' stands before who is at ' + (x / T).toFixed(1) + ',' + (y / T).toFixed(1) + ', and must cover them'); } } } };
  R.things.forEach(([what], i) => { const b = plan.boxes[i], P = HallRig.PIECES[what]; if (Math.max(b.x1 - b.x0, b.y1 - b.y0) <= T || P.open || P.flat) return; around(what, A.things.filter(q => q.id === what && q.foot.x0 > b.x0 - 24 && q.foot.x1 < b.x1 + 24 && q.foot.y0 > b.y0 - 24 && q.foot.y1 < b.y1 + 24), [b.x0 - 17, (b.x0 + b.x1) / 2, b.x1 + 17], [b.y0 - 17, (b.y0 + b.y1) / 2, b.y1 + 17], {}); });
  if (plan.keeper) { const [what] = R.things.find(t => HallRig.PIECES[t[0]].keeper), k = plan.stand, all = A.things.filter(q => q.id === what), before = all.filter(q => HallRig.hides(q.foot, k.x, k.y)); ck(before.length && before.length < all.length, on + 'whoever keeps the ' + what + ' stands between its counter and its shelf'); }
}
ck(off < 0.5, 'screen to floor and back: ' + off.toFixed(3) + ' px'); ck(CharRig.create(CharRig.LOOKS.hero, { view: V.body }).view.pitch === V.pitch, 'people are seen from the same height');
console.log('there and back: ' + spots + ' spots, at most ' + off.toFixed(4) + ' px; taps: ' + taps + ', the longest way ' + longest.toFixed(1) + ' s; order: ' + round + ' spots round ' + large + ' large things');

// ── walking: where the stick points on the screen, and at one speed over the floor whatever the way ──
{ let worst = 0, slow = 1e9, fast = 0; for (let i = 0; i < 16; i++) { const a = i / 16 * 2 * Math.PI; enter(STATION.start); stand(parts[STATION.start].start.x, parts[STATION.start].start.y); const w = world(), p = w.player; w.npcs.forEach(n => { n.rounds = null; n.path = null; }); w.solid.fill(0); input.ax = Math.cos(a); input.ay = Math.sin(a); for (let k = 0; k < 40; k++) DEMO.step(DT); const s0 = OVERWORLD.drawnAt(p), x0 = p.x, y0 = p.y; for (let k = 0; k < 20; k++) DEMO.step(DT); const s1 = OVERWORLD.drawnAt(p), v = Math.hypot(p.x - x0, p.y - y0) * 3; worst = Math.max(worst, Math.abs(Math.sin(Math.atan2(s1.y - s0.y, s1.x - s0.x) - a))); slow = Math.min(slow, v); fast = Math.max(fast, v); }
  ck(worst < 0.02, 'the stick points where one goes'); ck(fast - slow < 1.5 && Math.abs(fast - 150) < 2, 'one speed every way: ' + slow.toFixed(1) + ' to ' + fast.toFixed(1)); console.log('walking: 16 ways, ' + slow.toFixed(1) + ' to ' + fast.toFixed(1) + ' px/s, off by ' + (worst * 57.3).toFixed(2) + ' degrees at most');
  enter(STATION.start); OVERWORLD.tap(200, 500, S); OVERWORLD.drag(60, 0); const p = world().player, a = OVERWORLD.drawnAt(p); for (let k = 0; k < 20; k++) DEMO.step(DT); const b = OVERWORLD.drawnAt(p); OVERWORLD.release(); ck(b.x > a.x + 15 && Math.abs(b.y - a.y) < 3, 'a drag to the right walks to the right'); }

// ── every doorway of every hall, by a tap on it, with the stick and with a finger that is never lifted ──
let ways = 0; for (const { from, d } of doors) {
  const on = from + ' to ' + d.to, back = () => planOf(d.to).doors.find(q => q.to === from), spot = (q, n) => [q.mid.x - q.out[0] * (0.5 + n), q.mid.y - q.out[1] * (0.5 + n)], o = V.to(0, 0), q = V.to(d.out[0], d.out[1]), L = Math.hypot(q.x - o.x, q.y - o.y), dir = [(q.x - o.x) / L, (q.y - o.y) / L];
  const arrived = how => {
    ck(WALK.part() === d.to, on + ': ' + how + ' leads through'); if (WALK.part() !== d.to) return; const w = world(), b = back(), into = Math.atan2(-b.out[1], -b.out[0]), deep = () => { const p = world().player, x = (p.x - w.room.x) / T, y = (p.y - w.room.y) / T; return (x - spot(b, 0)[0]) * -b.out[0] + (y - spot(b, 0)[1]) * -b.out[1]; };
    ck(rad(w.player.heading, into) < 0.3, on + ': ' + how + ', one faces into the hall'); return { w, deep, into }; };
  const calm = (how, a) => { run(() => false, 3); ck(WALK.part() === d.to, on + ': ' + how + ', and one stays there'); ck(a.deep() > 0.5, on + ': ' + how + ', one stands in the hall, not in its doorway (' + a.deep().toFixed(1) + ')'); ck(!world().dlg, on + ': ' + how + ', and nothing asks'); };
  for (const zoom of VIEWS) { S.hallZoom = zoom; enter(from); stand(...spot(d, 2.2)); for (let k = 0; k < 90; k++) DEMO.step(DT); const b = d.box, e = world().E.find(e => e.way && e.act === d.to), p = d.near ? V.to(b.x1 - 20, b.y1 - 20, 0) : V.to((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, 0.8); ck(!!e, on + ': no doorway'); OVERWORLD._tapAt(...pixel(inRoom(p)), S); run(() => WALK.part() === d.to, 6); const a = arrived('a tap at ' + zoom); if (a) calm('a tap at ' + zoom, a); } S.hallZoom = 1;
  { enter(from); stand(...spot(d, 2)); input.ax = dir[0]; input.ay = dir[1]; run(() => WALK.part() === d.to, 4); const a = arrived('the stick'); run(() => false, 1); if (a) ck(a.deep() > 1.5 && WALK.part() === d.to, on + ': the stick held on walks on into the hall (' + a.deep().toFixed(1) + ')'); input.ax = input.ay = 0; if (a) calm('the stick', a); }
  { enter(from); stand(...spot(d, 2)); OVERWORLD.tap(195, 500, S); OVERWORLD.drag(dir[0] * 60, dir[1] * 60); run(() => WALK.part() === d.to, 4); const a = arrived('a drag'); run(() => false, 1); if (a) ck(a.deep() > 1.5 && WALK.part() === d.to, on + ': the finger goes on steering'); OVERWORLD.release(); if (a) calm('a drag', a); }
  { enter(from); stand(...spot(d, 2)); input.ax = dir[0]; input.ay = dir[1]; run(() => WALK.part() === d.to, 4); input.ax = input.ay = 0; run(() => world().player.path == null && !world().fadeDir, 4); input.ax = -dir[0]; input.ay = -dir[1]; run(() => WALK.part() === from, 5); input.ax = input.ay = 0; ck(WALK.part() === from, on + ': turning round leads back'); }
  ways += 3 + VIEWS.length;
}
console.log('doorways: ' + doors.length + ', walked through ' + ways + ' times');

// ── every walk from the ship ──
const rows = []; for (const t of WALK.targets()) {
  enter(STATION.start); ck(WALK.goTo(t), 'there is a way to ' + t.name); const there = () => t.kind === 'part' ? WALK.part() === t.part && !world().fadeDir : !!world().dlg;
  const secs = run(there, 30), d = world().dlg; ck(there(), t.name + ' can be reached'); if (t.kind !== 'part' && d) ck(t.id ? d.npc && d.npc.id === t.id : d.name === t.name.toUpperCase(), t.name + ' is the one who answers'); ck(secs <= MOST, t.name + ' takes ' + secs.toFixed(1) + ' s'); rows.push([t.name, parts[t.part].name, secs]);
  OVERWORLD.hush(); WALK.jump(t); run(() => !WALK.busy() && !world().fadeDir, 3); const e = t.act ? world().E.find(e => e.act === t.act) : t.id ? world().npcs.find(n => n.id === t.id) : null, p = world().player; ck(WALK.part() === t.part && (!e || Math.hypot(e.x - p.x, e.y - p.y) < 48 * 3.6), t.name + ': the list puts one beside it');
}
if (process.argv.includes('--table')) for (const [n, part, s] of rows) console.log('| ' + n + ' | ' + part + ' | ' + s.toFixed(1) + ' |');
console.log('walks from the ship: ' + rows.length + ', longest ' + Math.max(...rows.map(r => r[2])).toFixed(1) + ' s');
console.log(fails.length ? fails.map(f => 'FAIL  ' + f).join('\n') + '\nFAILED (' + fails.length + ')' : 'ALL GREEN'); process.exit(fails.length ? 1 : 0);

async function all() {
  const ids = asked.length ? asked : Object.keys(vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../../src/content/station_halls.js'), 'utf8').replace(/: \w+/g, ': 1') + ';STATION_HALLS')); let bad = 0;
  await Promise.all([0, 1, 2].map(async () => { for (let id; (id = ids.shift());) await new Promise(done => { const p = spawn(process.execPath, [__filename, id, ...process.argv.slice(2).filter(a => a.startsWith('--'))]); let out = ''; p.stdout.on('data', d => out += d); p.stderr.on('data', d => out += d); p.on('close', code => { if (code) bad++; console.log(out.trimEnd()); done(); }); }); }));
  console.log(bad ? bad + ' STATIONS FAILED' : 'EVERY STATION GREEN'); process.exit(bad ? 1 : 0);
}
