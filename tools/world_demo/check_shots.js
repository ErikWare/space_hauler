// The first minute as a row of pictures, checked: node tools/world_demo/check_shots.js [world]   (0 = all green)
// At every stop of `shots` in the world's row of LANDS the thing named there lies on a phone's screen as the game itself frames it, clear of the
// bars above and below and of the small map, and no more than a third of what is seen of it is hidden behind something else or behind the land.
// A row is [area, x, y of the hero, a thing, what it is to the player]; a thing is an id of the world, a piece of the land, or 'fall'.
<<<<<<< HEAD
const { load } = require('./areas_page.js'), { OVERWORLD, LandAreas, HallView, S, run, world, W, H, T } = load(), fails = [], [key = 'mira'] = process.argv.slice(2), V = HallView.turned, U = HallView.UNIT, { shots } = LandAreas.WORLDS[key];
const BAR = [46, 90], SEEN = 0.5, HIDDEN = 1 / 3;   // px above and below that belong to the bars; how much of a thing must be on the screen; how much of that may be hidden
=======
const { load } = require('./areas_page.js'), { OVERWORLD, LandAreas, HallView, run, world, W, H, T } = load(), fails = [], [key = 'mira'] = process.argv.slice(2), V = HallView.turned, U = HallView.UNIT, { shots } = LandAreas.WORLDS[key];
const BAR = [46, 90], MAP = [W - 108, 142], SEEN = 0.5, HIDDEN = 1 / 3, LOST = 4;   // px above and below that belong to the bars, and the corner of the small map; how much of a thing must be on the screen; how much of that may be hidden; tiles of the ways one thing may hide
>>>>>>> main

// What stands in the way of a look, in units of the scene: boxes and round crowns.
function blocks(plan) {
  const all = [...plan.things, ...plan.placed.values(), ...plan.finds]; return all.filter(t => !t.P.walk).map(t => ({ t, a: [t.box.x0 / U, t.box.lift, t.box.y0 / U], b: [t.box.x1 / U, t.box.lift + t.box.high, t.box.y1 / U], open: !!t.P.open, crown: t.P.crown && [(t.x0 + t.x1) / 2 * T / U, t.box.lift + t.P.crown[0], (t.y0 + t.y1) / 2 * T / U, t.P.crown[1]] }));
}
const hitBox = (p, q) => { let lo = 0.05, hi = 1e9; for (let k = 0; k < 3; k++) { const d = V.eye[k], u = (q.a[k] - p[k]) / d, v = (q.b[k] - p[k]) / d; lo = Math.max(lo, Math.min(u, v)); hi = Math.min(hi, Math.max(u, v)); } return hi > lo; };
const hitBall = (p, [x, y, z, r]) => { const c = [x - p[0], y - p[1], z - p[2]], t = c[0] * V.eye[0] + c[1] * V.eye[1] + c[2] * V.eye[2]; return t > 0 && c[0] ** 2 + c[1] ** 2 + c[2] ** 2 - t * t < r * r; };
const hitLand = (p, plan) => { for (let s = 0.3; s < 12; s += 0.3) { const x = (p[0] + V.eye[0] * s) * U / T, y = (p[2] + V.eye[2] * s) * U / T; if (plan.rise(x, y) > p[1] + V.eye[1] * s + 0.02) return true; } return false; };

function look([area, x, y, name, what]) {
  OVERWORLD._goArea(area, x, y); run(() => false, 1.2); const w = world(), { plan } = w.room, all = blocks(plan), cam = OVERWORLD._cam(), hero = [Math.floor(w.player.x / T), Math.floor(w.player.y / T)], who = what + ' (' + name + ') from ' + area + ' ' + x + ',' + y;
  if (Math.hypot(hero[0] - x, hero[1] - y) > 1.5 || plan.solid(x, y)) fails.push(who + ': nobody can stand there');
  let box, own = null; const e = w.E.find(q => q.id === name || q.key === name || q.kind === name); if (name === 'fall') { const f = plan.falls[0]; box = { x0: f.x0 * T, x1: f.x1 * T, y0: f.y * T - 2, y1: f.y * T, lift: Math.max(0, f.low), high: f.high - Math.max(0, f.low) }; }
  else { const near = t => Math.hypot((t.x0 + t.x1) / 2 - x, (t.y0 + t.y1) / 2 - y), q = e && e.box ? { box: e.box } : [...plan.things, ...plan.placed.values(), ...plan.finds].filter(t => t.id === name).sort((a, b) => near(a) - near(b))[0]; if (!q) return fails.push(who + ': there is no such thing'); box = q.box; own = box; }
  const pts = [], N = 6, lift = box.lift || 0; for (let i = 0; i <= N; i++) for (let j = 1; j <= N; j++) { const f = i / N, h = lift + box.high * j / N; pts.push([box.x0 + (box.x1 - box.x0) * f, box.y1 + 1, h], [box.x1 + 1, box.y0 + (box.y1 - box.y0) * f, h]); }   // its two sides that face the viewer
  let on = 0, hid = 0; const by = {}; for (const [a, b, h] of pts) { const s = V.to(a, b, h), sx = (s.x - cam.x) * cam.z + W / 2, sy = (s.y - cam.y) * cam.z + H / 2; if (sx < 0 || sx > W || sy < BAR[0] || sy > H - BAR[1] || sx > MAP[0] && sy < MAP[1]) continue; on++; const p = V.place(a, b, h), q = all.find(q => q.t.box !== own && !q.open && (hitBox(p, q) || q.crown && hitBall(p, q.crown))), land = !q && hitLand(p, plan); if (q || land) { hid++; const n = q ? q.t.id + ' ' + q.t.x0 + ',' + q.t.y0 : 'the land'; by[n] = (by[n] || 0) + 1; } }
  const seen = on / pts.length, covered = on ? hid / on : 1; console.log((area + ' ' + x + ',' + y).padEnd(13), what.padEnd(16), Math.round(seen * 100) + ' % on the screen,', Math.round(covered * 100) + ' % of it hidden', JSON.stringify(by));
  if (seen < SEEN) fails.push(who + ': only ' + Math.round(seen * 100) + ' % on the screen'); if (covered > HIDDEN) fails.push(who + ': ' + Math.round(covered * 100) + ' % hidden');
}
<<<<<<< HEAD
if (key !== 'mira') { S.overworld = {}; OVERWORLD.land(S, key); } run(() => !world().fadeDir, 5); for (const row in shots) { console.log(row); if (shots[row].length !== 5) fails.push(row + ' has not five stops'); shots[row].forEach(look); }
=======
run(() => !world().fadeDir, 5); for (const row in shots) { console.log(row); if (shots[row].length !== 5) fails.push(row + ' has not five stops'); shots[row].forEach(look); }
// ── nobody is lost on a way ──
// Tiles of the ways on which a building or the like hides whoever walks there, knees to head; crowns, which the woods keep off by themselves, are only counted.
console.log('ways, by what hides them'); for (const [id, d] of Object.entries(LandAreas.WORLDS[key].areas)) { if (d.cave || !d.paths.length) continue; OVERWORLD._goArea(id, ...Object.values(d.ways)[0].out); run(() => false, 0.3); const { plan } = world().room, all = blocks(plan), by = {}; let crowns = 0, tiles = 0;
  for (let y = 1; y < d.h - 1; y++) for (let x = 1; x < d.w - 1; x++) { if (!['dirt', 'stone'].includes(plan.ground(x, y)) || plan.solid(x, y) || world().solid[y * d.w + x]) continue; tiles++; const at = h => V.place((x + 0.5) * T, (y + 0.5) * T, plan.rise(x + 0.5, y + 0.5) + h), low = at(0.35), top = at(1.1), q = all.find(q => !q.open && hitBox(low, q) && hitBox(top, q)); if (q) { const n = q.t.key || q.t.id; by[n] = (by[n] || 0) + 1; } else if (hitLand(low, plan) && hitLand(top, plan)) by['the land'] = (by['the land'] || 0) + 1; else if (all.some(q => q.crown && hitBall(top, q.crown) && hitBall(low, q.crown))) crowns++; }
  console.log(id.padEnd(9) + tiles + ' tiles, crowns ' + crowns, JSON.stringify(by)); for (const n in by) if (by[n] > LOST) fails.push(id + ': ' + n + ' hides ' + by[n] + ' tiles of the ways'); }

>>>>>>> main
console.log(fails.length ? fails.map(f => 'FAIL  ' + f).join('\n') + '\nSHOTS TEST FAILED' : 'SHOTS TEST ALL GREEN'); if (fails.length) process.exitCode = 1;
