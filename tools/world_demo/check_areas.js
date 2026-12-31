// The made areas of a world, checked; check_world.js runs it too: node tools/world_demo/check_areas.js [world]   (0 = all green)
// Every way there and back, every door, person and thing in reach on foot, and the walk from the pad to the town by one tap on the map.
// Plays the page's own code, without drawing.
const { page, load } = require('./areas_page.js'), fails = [], ck = (c, m) => { if (!c) fails.push(m); };
ck(!/<script[^>]+src=|<link|https?:\/\/[^\s"'<>)]+\.(js|css|png|woff)/.test(page), 'the page asks for nothing from outside');
ck(/<title>Mira areas test<\/title>\s*<meta name="claude:search" content="[^"]+\.">/.test(page), 'title and description');
const [key = 'mira'] = process.argv.slice(2), SQUARE = { mira: [32, 32], dusk: [30, 12], cinder: [33, 27], vesper: [47, 30], selene: [32, 28], sorn: [32, 37] }[key];   // where one stands in the middle of its town
const { OVERWORLD, LandAreas, S, run, world, T } = load({}, '', key), L = LandAreas.WORLDS[key], A = L.areas, { x: X0, y: Y0 } = A.home.start, area = () => world().room.area;
run(() => !world().fadeDir, 5);

// ── the data, and what can be reached on foot ──
// a part of open land that only the cave below it leads up to: check_move.js floods through the cave, the world's own check climbs it
const up = (id, k) => { const { asks, to } = A[id].ways[k]; return asks && !A[id].cave && A[to] && A[to].cave; };
for (const id in A) for (const k in A[id].ways) { const { to, into, at } = A[id].ways[k], next = A[to] || L.seeded(to), back = next && next.ways[into]; ck(back && back.to === id && back.into === k, id + '.' + k + ' has its other end'); ck(at[0] >= 0 && at[1] >= 0 && at[2] < A[id].w && at[3] < A[id].h, id + '.' + k + ' lies on the map'); }
for (const id in A) {
  OVERWORLD._goArea(id, ...(id === 'home' ? [X0, Y0] : Object.values(A[id].ways)[0].out)); run(() => false, 0.2); const w = world(), [px, py] = [Math.floor(w.player.x / T), Math.floor(w.player.y / T)], reach = (x, y) => { const q = OVERWORLD._findPath(w, px, py, x, y); if (!q) return false; const e = q[q.length - 1] || w.player; return Math.hypot(e.x / T - x - 0.5, e.y / T - y - 0.5) < 1.6; };
  for (const k in A[id].ways) { const { at, out } = A[id].ways[k]; for (let y = at[1]; y <= at[3]; y++) for (let x = at[0]; x <= at[2]; x++) ck(!w.room.plan.solid(x, y), id + '.' + k + ' is blocked at ' + x + ',' + y); ck(!w.room.plan.solid(...out) && (reach(...out) || up(id, k)), id + '.' + k + ' cannot be reached'); }
  for (const e of w.E) if (e.kind === 'bldg' && !e.pen && e.door) ck(reach(...e.door), id + ': the door of ' + e.id + ' at ' + e.door); for (const n of w.npcs) ck(reach(Math.floor(n.x / T), Math.floor(n.y / T)), id + ': ' + n.id + ' stands out of reach');
}

// ── by one tap from the pad to the town and back ──
{ OVERWORLD._goArea('town', ...SQUARE); run(() => false, 0.5); OVERWORLD._goArea('home', X0, Y0); OVERWORLD._trip(S, 'town', ...SQUARE); const seen = []; let t = run(() => { if (seen[seen.length - 1] !== area()) seen.push(area()); return area() === 'town' && !world().player.path && !world().fadeDir; }, 90); ck(seen.length === 3 && seen[2] === 'town' && Math.hypot(world().player.x / T - SQUARE[0] - 0.5, world().player.y / T - SQUARE[1] - 0.5) < 1, 'to the town by one tap: ' + seen); ck(t >= 45 && t <= 60, 'the town lies ' + t.toFixed(1) + ' s from the pad'); console.log('pad to town ' + t.toFixed(1) + ' s');
  OVERWORLD._trip(S, 'home', X0, Y0); t = run(() => area() === 'home' && !world().player.path && !world().fadeDir, 90); ck(area() === 'home' && Math.hypot(world().player.x / T - X0 - 0.5, world().player.y / T - Y0 - 0.5) < 1, 'and home again'); }

console.log(fails.length ? fails.slice(0, 30).map(f => 'FAIL  ' + f).join('\n') + '\nAREAS TEST FAILED' : 'AREAS TEST ALL GREEN'); if (fails.length) process.exitCode = 1;
