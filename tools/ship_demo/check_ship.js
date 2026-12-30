#!/usr/bin/env node
// Headless checks for the ship models: node tools/ship_demo/check_ship.js
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '../..');
global.CharRig = require(path.join(root, 'src/game/char_rig.js'));
const Rig = require(path.join(root, 'src/game/ship_rig.js'));
let bad = 0; const ck = (ok, m) => { console.log((ok ? 'ok   ' : 'FAIL ') + m); if (!ok) bad++; };
const BUDGET = { false: 12000, true: 26000 };                        // triangles: in flight, close up
const s0 = Rig.create('vulture', { width: 80 }); s0.fire('laser'); s0.hit(1); s0.advance(0.016);
ck(Rig.available() === false && Rig.render([s0], 2) === false && !s0.draw(null, 0, 0), 'no DOM: not available, draws nothing, no throw');
for (const id in Rig.SHIPS) {
  const d = Rig.SHIPS[id], old = d.cls ? 'drone_t' + d.tier : /^npc_/.test(id) ? id : 'ship_' + id, png = fs.readFileSync(path.join(root, 'sprites/space/' + old + '.png')), ratio = png.readUInt32BE(20) / png.readUInt32BE(16);
  ck(Math.abs(d.aspect - ratio) < 0.01, id + ': frame has the shape of the old picture');
  for (const close of [false, true]) {
    const s = Rig.sculpt(id, close), again = Rig.sculpt(id, close), n = s.pos.length / 3, t = s.idx.length / 3, what = id + (close ? ' close' : '') + ': ';
    ck(s.pos.every(Number.isFinite) && s.cell.every(Number.isFinite) && s.idx.every(i => i < n) && t <= BUDGET[close], what + 'clean mesh, ' + n + ' points, ' + t + ' triangles');
    ck(s.pos.every((v, i) => v === again.pos[i]) && s.lit.every((v, i) => v === again.lit[i]), what + 'same ship every time');
    ck(s.lo[0] >= -1 && s.hi[0] <= 1 && Math.max(-s.lo[2], s.hi[2]) <= ratio * 1.01, what + 'hull inside the old frame');
    let wrong = 0; for (let i = 0; i < s.idx.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map(k => s.idx[i + k] * 3), e = [0, 1, 2].map(k => s.pos[b + k] - s.pos[a + k]), f = [0, 1, 2].map(k => s.pos[c + k] - s.pos[a + k]);
      const face = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]; if (face[0] * s.nrm[a] + face[1] * s.nrm[a + 1] + face[2] * s.nrm[a + 2] < -1e-7) wrong++;
    }
    ck(wrong / t < 0.01, what + 'faces point outward (' + wrong + ' of ' + t + ' do not)');
    ck(s.jets.length > 0 && s.hurt.length > 0 && (d.mounts ? d.mounts.length === 3 && !s.muz.length : d.unarmed ? !s.muz.length : s.muz.length > 0), what + s.jets.length + ' engines, ' + s.muz.length + ' muzzles, ' + s.hurt.length + ' damage spots');
  }
}
// fitted modules: meshes of their own, chosen by the game's loadout
for (const id in Rig.FITTINGS) { const f = Rig.FITTINGS[id], s = Rig.sculpt(id), t = s.idx.length / 3; ck(s.pos.every(Number.isFinite) && t < 1500, 'fitting ' + id + ': clean mesh, ' + t + ' triangles'); ck(!f.muz === !['laser', 'cannon', 'missile'].includes(id) && !f.tip === !['repair', 'remote'].includes(id), 'fitting ' + id + ': weapons have a muzzle, helpers a beam tip'); }
const load = [{ type: 'weapon', name: 'Light Laser' }, { type: 'weapon', name: 'Drone Cannon' }, { type: 'weapon', name: 'x', srcItem: { weapon: { type: 'missile' } } }, { type: 'repair' }, { type: 'remote' }, { type: 'utility' }, undefined].map(Rig.fitting);
ck(load.join() === 'laser,cannon,missile,repair,remote,utility,', 'loadout to parts: ' + load);
const d9 = Object.values(Rig.SHIPS).filter(d => d.cls); ck(d9.length === 9 && new Set(d9.map(d => d.cls + d.tier)).size === 9, 'nine drones: three classes in three tiers');
process.exit(bad ? 1 : 0);
