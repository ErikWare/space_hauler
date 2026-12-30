#!/usr/bin/env node
// Headless checks for the animal rig: node tools/animal_demo/check_animals.js
// Planted-foot drift on the map, room in the atlas cell and the grazing mouth, in px at a 68 px hero.
const path = require('path'), fs = require('fs'), vm = require('vm'), root = path.join(__dirname, '../..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
vm.runInThisContext(read('src/vendor/three.bundle.js')); vm.runInThisContext(read('src/game/char_rig.js'));
const Rig = require(path.join(root, 'src/game/animal_rig.js')), CR = vm.runInThisContext('CharRig'), dt = 1 / 60, U = 68 / 0.97, D8 = [0, 1, 2, 3, 4, 5, 6, 7].map(i => i * Math.PI / 4), f2 = v => v.toFixed(2);
let bad = 0; const ck = (ok, m) => { console.log((ok ? 'ok   ' : 'FAIL ') + m); if (!ok) bad++; };
ck(Rig.available() === false && CR.render([Rig.create('mira')], 1) === false, 'no DOM: not available, no throw'); ck(Math.abs(Rig.DEPTH - CR.DEPTH) < 1e-9, 'same ground pitch as char_rig');
function drift(id, moveAt, secs, act) {                            // moveAt(t) -> [heading, px/s]
  const c = Rig.create(id), hold = []; let x = 0, y = 0, worst = 0, steps = 0; c.setHeading(moveAt(0)[0], true);
  for (let t = 0; t < secs; t += dt) {
    const [a, v] = moveAt(t), dx = Math.cos(a) * v * dt, dy = Math.sin(a) * v * dt; x += dx; y += dy; c.setHeading(a); if (act) c.setAction(act(t)); c.advance(dt, dx, dy);
    if (c.m.some(Number.isNaN)) throw new Error('NaN in pose');
    c.feet.forEach((f, i) => { if (!f.planted || c.air > 0) { hold[i] = null; return; } const p = c.footPoint(i), w = [x + p.x, y + p.y]; if (!hold[i]) { hold[i] = w; steps++; return; } worst = Math.max(worst, Math.hypot(w[0] - hold[i][0], w[1] - hold[i][1])); });
  }
  return { worst, steps };
}
// Highest, lowest and widest drawn point over all headings and clips; CharRig's cell is 1.62 wide with 0.32 below the foot point.
function room(id) {
  const s = Rig.sculpt(id), n = s.pos.length / 3, J = Rig.BONES.map(b => s.J[b]), e = { side: 0, up: 0, down: 0 };
  for (const act of [null, 'walk', 'trot', 'graze', 'happy']) for (const a of D8) {
    const c = Rig.create(id), v = act === 'walk' ? 45 : act === 'trot' ? 130 : 0; c.setHeading(a, true); c.setAction(act);
    for (let i = 0; i < 150; i++) { c.advance(dt, Math.cos(a) * v * dt, Math.sin(a) * v * dt); if (i < 30 || i % 7) continue;
      for (let q = 0; q < n; q += 5) { const w = [0, 0, 0]; for (let b = 0; b < 4; b++) { const k = s.sw[q * 4 + b] / 255; if (!k) continue; const o = s.si[q * 4 + b], M = c.m, x = s.pos[q * 3] - J[o][0], y = s.pos[q * 3 + 1] - J[o][1], z = s.pos[q * 3 + 2] - J[o][2]; for (let r = 0; r < 3; r++) w[r] += k * (M[o * 16 + r] * x + M[o * 16 + 4 + r] * y + M[o * 16 + 8 + r] * z + M[o * 16 + 12 + r]); }
        const p = c.screen(w); e.side = Math.max(e.side, Math.abs(p.x) / U); e.up = Math.max(e.up, -p.y / U); e.down = Math.max(e.down, p.y / U); } } }
  return e;
}
for (const id in Rig.SPECIES) {
  const s = Rig.sculpt(id), again = Rig.sculpt(id); ck(s.pos.every((v, i) => v === again.pos[i] && Number.isFinite(v)), id + ': clean mesh, ' + s.pos.length / 3 + ' points, ' + s.idx.length / 3 + ' triangles');
  let w = 0, n = 0, low = 0; for (const v of [20, 45, 80, 130]) for (const a of D8) { const r = drift(id, () => [a, v], 4); w = Math.max(w, r.worst); low = Math.max(low, r.steps < 8 ? 1 : 0); n += r.steps; }
  ck(w < 0.5 && !low, id + ': planted feet, 8 headings, 20 to 130 px/s: worst drift ' + f2(w) + ' px over ' + n + ' steps');
  const turn = drift(id, t => [t * 1.4, 45], 10), stop = drift(id, t => [Math.floor(t / 1.6) * 1.9, t % 1.6 < 0.9 ? 60 : 0], 16), clips = drift(id, () => [0.6, 0], 12, t => ['graze', 'happy', null][Math.floor(t / 2) % 3]), spin = drift(id, t => [t * 2, 0], 6), back = drift(id, t => [Math.floor(t / 1.2) % 2 * Math.PI, 60], 12);
  ck(turn.worst < 1.5 && stop.worst < 1.5 && clips.worst < 0.5 && spin.worst < 1.5 && back.worst < 4, id + ': worst drift: circle ' + f2(turn.worst) + ', start and stop ' + f2(stop.worst) + ', graze and happy ' + f2(clips.worst) + ', turning on the spot ' + f2(spin.worst) + ', reversing ' + f2(back.worst) + ' px');
  let g = [9, -9]; for (const a of D8) { const c = Rig.create(id); c.setHeading(a, true); c.setAction('graze'); for (let i = 0; i < 120; i++) { c.advance(dt, 0, 0); if (i > 40) g = [Math.min(g[0], c.muzzle * U), Math.max(g[1], c.muzzle * U)]; } } ck(g[0] > -2 && g[1] < 5, id + ': grazing mouth ' + f2(g[0]) + ' to ' + f2(g[1]) + ' px above the ground, 8 headings');
  // no clip change may make the body jump: largest move in one frame, clips changed every 2 s
  const c = Rig.create(id), M = Rig.BONES.indexOf('head') * 16; let last = null, jump = 0; c.setHeading(0.6, true);
  for (let i = 0; i < 2400; i++) { const act = [null, 'graze', 'happy', 'graze', null, 'walk', 'graze', 'trot', 'happy', 'walk'][Math.floor(i / 120) % 10], v = act === 'walk' ? 45 : act === 'trot' ? 120 : 0; c.setAction(act); c.advance(dt, Math.cos(0.6) * v * dt, Math.sin(0.6) * v * dt); const p = c.screen([c.m[M + 12], c.m[M + 13], c.m[M + 14]]); if (last) jump = Math.max(jump, Math.hypot(p.x - last.x, p.y - last.y)); last = p; }
  ck(jump < 7, id + ': clips blend: head moves at most ' + f2(jump) + ' px in one frame');
  const e = room(id); ck(e.side < 0.8 && e.down < 0.31 && e.up < 1.29, id + ': fits the atlas cell: side ' + f2(e.side) + ' of 0.81, down ' + f2(e.down) + ' of 0.32, up ' + f2(e.up) + ' of 1.30');
}
process.exit(bad ? 1 : 0);
