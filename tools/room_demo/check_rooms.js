#!/usr/bin/env node
// Headless checks for the rooms: node tools/room_demo/check_rooms.js
// Tiles (nothing overlaps, everything usable is reachable) and clean meshes in all six worlds.
const path = require('path'), fs = require('fs'), vm = require('vm'), root = path.join(__dirname, '../..');
for (const f of ['vendor/three.bundle.js', 'game/char_rig.js', 'game/bldg_rig.js', 'game/room_rig.js']) vm.runInThisContext(fs.readFileSync(path.join(root, 'src', f), 'utf8'));
const R = vm.runInThisContext('RoomRig'), C = vm.runInThisContext('CharRig');
let bad = 0; const ck = (ok, m) => { console.log((ok ? 'ok   ' : 'FAIL ') + m); if (!ok) bad++; };
ck(R.available() === false && R.room('house1', 'mira', 2) === null, 'no DOM: not available, no throw');
for (const id in R.ROOMS) {
  const p = R.plan(id), D = R.ROOMS[id], own = {}; let clash = 0, out = 0;
  for (const [n, x, y] of D.things) { const [w, h] = R.PIECES[n].size; if (x < 0 || y < 0 || x + w > p.w || y + h > p.h) out++; for (let b = y; b < y + h; b++) for (let a = x * 2; a < (x + w) * 2; a++) { const k = a + ',' + b; if (own[k]) clash++; own[k] = 1; } }
  const seen = new Set([p.start.x + ',' + p.start.y]), open = [[p.start.x, p.start.y]]; while (open.length) { const [x, y] = open.pop(); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = (x + a) + ',' + (y + b); if (!p.solid(x + a, y + b) && !seen.has(k)) { seen.add(k); open.push([x + a, y + b]); } } }
  const far = p.uses.filter(u => !seen.has(u.x + ',' + u.y)), things = D.things.map((t, i) => i).filter(i => R.PIECES[D.things[i][0]].use && !p.uses.some(u => u.thing === i));
  const lost = Array.from({ length: p.w * p.h }, (_, i) => [i % p.w, i / p.w | 0]).filter(([x, y]) => !p.solid(x, y) && !seen.has(x + ',' + y)); if (clash || out || lost.length) console.log('     clash ' + clash + ', outside ' + out + ', cut off ' + JSON.stringify(lost));
  ck(!clash && !out && !p.solid(p.start.x, p.start.y) && seen.has(p.door.x + ',' + p.door.y) && !lost.length, id + ': ' + p.w + ' x ' + p.h + ' tiles, no overlap, every free tile and the door reachable'); ck(!far.length && !things.length && p.uses.length > 0, id + ': all ' + p.uses.length + ' use tiles reachable, none missing');
  if (D.things.some(t => t[0] === 'counter')) ck(p.keeper && p.solid(p.keeper.x, p.keeper.y) && p.uses.some(u => u.act === 'talk' && u.x === p.keeper.x && u.y === p.keeper.y + 2), id + ': keeper behind the counter, a tile to talk from in front');
}
for (const w of R.WORLDS) { let pieces = 0, verts = 0, wrong = 0; const done = new Set(); for (const id in R.ROOMS) for (const [key, make] of R.jobs(id, w)) { if (done.has(key)) continue; done.add(key); const d = C.clay.sculpt(make().parts, 1); pieces++; verts += d.pos.length / 3; if (!d.idx.length || !d.pos.every(Number.isFinite)) { wrong++; console.log('     ' + key); } } ck(!wrong, w + ': ' + pieces + ' clean meshes, ' + verts + ' points'); }
process.exit(bad ? 1 : 0);
