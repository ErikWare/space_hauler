// Mira in three bare areas, checked; check_world.js runs it too: node tools/world_demo/check_areas.js   (0 = all green)
// Every way there and back, every door, person and thing in reach on foot, and the walk from the pad to the town by one tap on the map.
// Plays the page's own code, without drawing.
const fs = require('fs'), path = require('path'), vm = require('vm');
const page = fs.readFileSync(path.join(__dirname, 'areas_demo.html'), 'utf8'), fails = [], ck = (c, m) => { if (!c) fails.push(m); };
ck(!/<script[^>]+src=|<link|https?:\/\/[^\s"'<>)]+\.(js|css|png|woff)/.test(page), 'the page asks for nothing from outside');
ck(/<title>Mira areas test<\/title>\s*<meta name="claude:search" content="[^"]+\.">/.test(page), 'title and description');
const noop = () => {}, ctx2d = () => new Proxy({}, { get: (o, k) => k in o ? o[k] : k === 'measureText' ? s => ({ width: s.length * 7 }) : k === 'getTransform' ? () => ({ a: 2, d: 2, e: 0, f: 0 }) : k === 'createImageData' ? (a, b) => ({ data: new Uint8ClampedArray(a * b * 4) }) : k.startsWith('create') ? () => ({ addColorStop: noop }) : noop, set: (o, k, v) => (o[k] = v, true) });
const canvas = () => ({ width: 780, height: 1688, style: {}, getContext: k => k === '2d' ? ctx2d() : null, addEventListener: noop, getBoundingClientRect: () => ({ width: 390, height: 844 }) });
const box = { console, performance, URLSearchParams, setTimeout, Image: class {}, innerWidth: 390, innerHeight: 844, devicePixelRatio: 2, location: { search: '' }, getComputedStyle: () => ({}), addEventListener: noop, requestAnimationFrame: noop, document: { createElement: canvas, getElementById: canvas, addEventListener: noop } };
box.window = box.globalThis = box; vm.createContext(box);
const scripts = [...page.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).filter(s => !s.startsWith('/* vendor/')), last = scripts.length - 1;
scripts[last] = 'RoomRig.available = () => true; LandRig.prepareStep = () => 0; LandRig.ready = () => null;' + scripts[last];   // the page, without a graphics card
vm.runInContext(scripts.join('\n;\n') + '\n;globalThis.OUT = { OVERWORLD, LandRig, LandAreas, MIRA_AREAS, S, DEMO, input };', box, { timeout: 60000 });
const { OVERWORLD, MIRA_AREAS, S, DEMO, input } = box.OUT, T = 48, DT = 1 / 60, A = MIRA_AREAS.areas, world = () => OVERWORLD._world(), run = (until, most = 30) => { let t = 0; while (t < most && !until()) { DEMO.step(DT); t += DT; } return t; }, area = () => world().room.area;
run(() => !world().fadeDir, 5);

// ── the data, and what can be reached on foot ──
for (const id in A) for (const k in A[id].ways) { const { to, into, at } = A[id].ways[k], back = A[to] && A[to].ways[into]; ck(back && back.to === id && back.into === k, id + '.' + k + ' has its other end'); ck(at[0] >= 0 && at[1] >= 0 && at[2] < A[id].w && at[3] < A[id].h, id + '.' + k + ' lies on the map'); }
for (const id in A) {
  OVERWORLD._goArea(id, ...(id === 'home' ? [59, 75] : Object.values(A[id].ways)[0].out)); run(() => false, 0.2); const w = world(), [px, py] = [Math.floor(w.player.x / T), Math.floor(w.player.y / T)], reach = (x, y) => { const q = OVERWORLD._findPath(w, px, py, x, y); if (!q) return false; const e = q[q.length - 1] || w.player; return Math.hypot(e.x / T - x - 0.5, e.y / T - y - 0.5) < 1.6; };
  for (const k in A[id].ways) { const { at, out } = A[id].ways[k]; for (let y = at[1]; y <= at[3]; y++) for (let x = at[0]; x <= at[2]; x++) ck(!w.room.plan.solid(x, y), id + '.' + k + ' is blocked at ' + x + ',' + y); ck(!w.room.plan.solid(...out) && reach(...out), id + '.' + k + ' cannot be reached'); }
  for (const e of w.E) if (e.kind === 'bldg' && !e.pen && e.door) ck(reach(...e.door), id + ': the door of ' + e.id + ' at ' + e.door); for (const n of w.npcs) ck(reach(Math.floor(n.x / T), Math.floor(n.y / T)), id + ': ' + n.id + ' stands out of reach');
}

// ── by one tap from the pad to the town and back ──
{ OVERWORLD._goArea('home', 59, 75); OVERWORLD._trip(S, 'town', 32, 27); const seen = []; let t = run(() => { if (seen[seen.length - 1] !== area()) seen.push(area()); return area() === 'town' && !world().player.path && !world().fadeDir; }, 90); ck(seen.join() === 'home,road,town' && Math.hypot(world().player.x / T - 32.5, world().player.y / T - 27.5) < 1, 'to the town by one tap: ' + seen); ck(t >= 45 && t <= 60, 'the town lies ' + t.toFixed(1) + ' s from the pad'); console.log('pad to town ' + t.toFixed(1) + ' s');
  OVERWORLD._trip(S, 'home', 59, 75); t = run(() => area() === 'home' && !world().player.path && !world().fadeDir, 90); ck(area() === 'home' && Math.hypot(world().player.x / T - 59.5, world().player.y / T - 75.5) < 1, 'and home again'); }

console.log(fails.length ? fails.slice(0, 30).map(f => 'FAIL  ' + f).join('\n') + '\nAREAS TEST FAILED' : 'AREAS TEST ALL GREEN'); if (fails.length) process.exitCode = 1;
