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
    ck(s.jets.length > 0 && s.hurt.length > 0 && (d.mounts ? !s.muz.length && (!d.cls || d.mounts.length === 3) : d.unarmed ? !s.muz.length : s.muz.length > 0), what + s.jets.length + ' engines, ' + s.muz.length + ' muzzles, ' + s.hurt.length + ' damage spots');
  }
}
// fitted modules: meshes of their own, chosen by the game's loadout
for (const id in Rig.FITTINGS) { const f = Rig.FITTINGS[id], s = Rig.sculpt(id), t = s.idx.length / 3; ck(s.pos.every(Number.isFinite) && t < 1500, 'fitting ' + id + ': clean mesh, ' + t + ' triangles'); ck(!f.muz === !['laser', 'cannon', 'missile'].includes(f.kind || id) && !f.tip === !['repair', 'remote'].includes(id), 'fitting ' + id + ': weapons have a muzzle, helpers a beam tip'); }
const load = [{ type: 'weapon', name: 'Light Laser' }, { type: 'weapon', name: 'Drone Cannon' }, { type: 'weapon', name: 'x', srcItem: { weapon: { type: 'missile' } } }, { type: 'repair' }, { type: 'remote' }, { type: 'utility' }, undefined].map(Rig.fitting);
ck(load.join() === 'laser,cannon,missile,repair,remote,utility,', 'loadout to parts: ' + load);
// the player's hulls: a mount for each gun slot, every gun of the catalog on every mount, shots from its muzzle
{ const { hulls } = require('vm').runInNewContext(fs.readFileSync(path.join(root, 'src/core/config.js'), 'utf8') + ';CONFIG'), { bases } = require(path.join(root, 'src/content/catalog.js'));
  const guns = Object.keys(bases).filter(b => bases[b].weapon).map(b => ({ base: b, weapon: bases[b].weapon })), flown = Object.keys(hulls).filter(h => !hulls[h].npc); let heavy = 0;
  ck(guns.length === 9 && new Set(guns.map(Rig.fitting)).size === 9, 'every gun of the catalog has a look of its own: ' + guns.map(Rig.fitting));
  for (const w of guns) {                                              // the muzzles are where the barrels end
    const F = Rig.FITTINGS[Rig.fitting(w)], m = Rig.sculpt(Rig.fitting(w)); heavy = Math.max(heavy, m.idx.length / 3); let off = 0;
    for (const q of F.muz) { let front = -9; for (let i = 0; i < m.pos.length; i += 3) if (Math.hypot(m.pos[i + 1] - q[1], m.pos[i + 2] - q[2]) < 0.1) front = Math.max(front, m.pos[i]); off = Math.max(off, Math.abs(front - q[0])); }
    ck((F.kind || Rig.fitting(w)) === w.weapon.type && off < 0.06, w.base + ': fires as a ' + w.weapon.type + ', its muzzle ' + off.toFixed(3) + ' from the end of the barrel');
  }
  ck(flown.length === 12, 'twelve hulls to fly');
  for (const id of flown) {
    const d = Rig.SHIPS[id], s = Rig.sculpt(id), n = d.mounts.length, W = 16 * 9; ck(n === hulls[id].weaponSlots, id + ': ' + n + ' mounts for ' + hulls[id].weaponSlots + ' gun slots');
    ck(s.idx.length / 3 + n * heavy < 14000, id + ': with the heaviest guns at most ' + (s.idx.length / 3 + n * heavy) + ' triangles in flight');
    let deep = 0; for (const [x, y, z, k] of d.mounts) { let top = -9; for (let i = 0; i < s.pos.length; i += 3) if (Math.hypot(s.pos[i] - x, s.pos[i + 2] - z) < 0.115 * k) top = Math.max(top, s.pos[i + 1]); deep = Math.max(deep, Math.abs(top - y)); }
    ck(deep < 0.05, id + ': an empty mount is a ring on the hull, ' + deep.toFixed(3) + ' off at most');
    const bare = Rig.create(id, { width: W }); bare.fit([]); bare.fire('laser'); bare.fire(null, 0); ck(!bare.fits.length && !bare.shot, id + ': bare mounts fire nothing');
    let worst = 0, shots = 0, alone = true; for (const w of guns) for (let slot = 0; slot < n; slot++) {
      const c = Rig.create(id, { width: W, auto: false }), kit = Array(n).fill(null); kit[slot] = w; c.fit(kit); if (c.fits.length !== 1 || c.fits[0].i !== slot || c.fits[0].id !== Rig.fitting(w)) alone = false;
      const [x, y, z, k] = d.mounts[slot], F = Rig.FITTINGS[Rig.fitting(w)];
      for (let turn = 0; turn < 16; turn++) for (const bank of [-0.5, 0, 0.5]) {
        c.heading = turn * Math.PI / 8; c.bank = bank; c.nose = 0.06; c.fire(null, slot); const from = c.points('gun', slot); shots++; if (from.length !== 1) alone = false;
        const near = Math.min(...F.muz.map(q => { const X = x + k * q[0], Y = y + k * q[1], Z = z + k * q[2], y1 = Y * Math.cos(bank) - Z * Math.sin(bank), z1 = Y * Math.sin(bank) + Z * Math.cos(bank), x2 = X * Math.cos(c.nose) - y1 * Math.sin(c.nose), up = X * Math.sin(c.nose) + y1 * Math.cos(c.nose), h = c.heading; return Math.hypot(from[0].x - (x2 * Math.cos(h) - z1 * Math.sin(h)) * W / 2, from[0].y - (x2 * Math.sin(h) + z1 * Math.cos(h) - 0.32 * up) * W / 2); })); worst = Math.max(worst, near);
      }
    }
    ck(alone && worst < 2, id + ': 9 guns on ' + n + ' mounts, ' + shots + ' shots at 16 headings and 3 banks start ' + worst.toFixed(3) + ' px from the muzzle at most');
    const all = Rig.create(id, { width: W, auto: false }); all.fit(guns); const last = n - 1; all.fire(null, last); all.advance(0.01); ck(all.fits.length === n && all.fits.every(f => f.age < 1 === (f.i === last)), id + ': only the gun that fires flashes');
  } }
const d9 = Object.values(Rig.SHIPS).filter(d => d.cls); ck(d9.length === 9 && new Set(d9.map(d => d.cls + d.tier)).size === 9, 'nine drones: three classes in three tiers');

// towing: the game's loads go in, only a picture comes out
const pen = () => { const at = []; return new Proxy({ at }, { get: (o, k) => k === 'at' ? at : k === 'createRadialGradient' || k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : k in o ? o[k] : (x, y) => { if (k === 'moveTo' || k === 'arc' || k === 'lineTo') at.push([k, x, y]); }, set: () => true }); };
const PLAYER = ['vulture', 'atlas', 'aegis', 'krag_ironclad', 'krag_warbarge', 'krag_dreadnought', 'vex_lance', 'vex_saber', 'vex_executor', 'nox_veil', 'nox_umbra', 'nox_eclipse'];
for (const id of PLAYER) {
  const d = Rig.SHIPS[id], s = Rig.sculpt(id, true); let top = -9; if (d.tow) for (let i = 0; i < s.pos.length; i += 3) if (Math.hypot(s.pos[i] - d.tow[0], s.pos[i + 2] - d.tow[2]) < 0.045) top = Math.max(top, s.pos[i + 1]);
  ck(d.tow && Math.abs(top - d.tow[1]) < 0.05, id + ': tow point on the deck, ' + (d.tow && (d.tow[1] - top).toFixed(3)) + ' over it');
  let off = 0, moved = 0, seen = 0; for (let k = 0; k < 8; k++) for (const bank of [-0.5, 0, 0.5]) {
    const c = Rig.create(id, { width: 100, heading: k * Math.PI / 4 }), loads = [{ key: 'rock', x: -70, y: 12, r: 20, leash: 72 }, { key: 'crate', x: -150, y: 40, r: 10, leash: 98 }], was = JSON.stringify(loads);
    for (let i = 0; i < 60; i++) { c.towing(loads); c.advance(1 / 60); } if (JSON.stringify(loads) !== was || c.x !== undefined) moved++; c.bank = bank; const g = pen(); c.drawLines(g, 500, 300); const [x, y, z] = d.tow, y1 = y * Math.cos(bank) - z * Math.sin(bank), z1 = y * Math.sin(bank) + z * Math.cos(bank), x2 = x * Math.cos(c.nose) - y1 * Math.sin(c.nose), up = x * Math.sin(c.nose) + y1 * Math.cos(c.nose), h = c.heading;
    const want = [(x2 * Math.cos(h) - z1 * Math.sin(h)) * 50, (x2 * Math.sin(h) + z1 * Math.cos(h) - 0.32 * up) * 50], first = g.at.find(p => p[0] === 'moveTo'); if (first) seen++; off = Math.max(off, first ? Math.hypot(first[1] - want[0], first[2] - want[1]) : 99);
  }
  ck(off < 0.01 && seen === 24 && !moved, id + ': line starts at the tow point at 8 headings and 3 banks, loads untouched');
}
{ const c = Rig.create('vulture', { width: 80, thrust: 1 }), free = Rig.create('vulture', { width: 80, thrust: 1 }), run = (l, t) => { for (let i = 0; i < t * 60; i++) { c.towing(l); c.advance(1 / 60); free.advance(1 / 60); } }, A = { key: 'a', x: -70, y: 0, r: 20, leash: 68 }, B = { key: 'b', x: -140, y: 0, r: 10, leash: 98 };
  run([A], 2); const one = c.weight; run([A, B], 2); const two = c.weight; ck(one > 0.3 && two > one && c.nose > free.nose + 0.04, 'weight: ' + one.toFixed(2) + ' with a rock, ' + two.toFixed(2) + ' with a crate behind it, nose up');
  run([B], 0.1); ck(c.lines.length === 2 && c.lines[0].key === 'b' && c.lines[1].gone > 0, 'dropping the first load keeps the second and reels one line in'); run([], 3); ck(!c.lines.length && c.weight < 0.01, 'all let go: no line, no weight'); c.towing([]); const g = pen(); c.drawLines(g, 0, 0); ck(!g.at.length, 'nothing drawn without a load'); }
// beams: pictures from one sheet, so a stand-in page is needed here
{ const { document: page } = global, at = []; let depth = 0; const ctx = new Proxy({}, { get: (o, k) => k === 'save' ? () => depth++ : k === 'restore' ? () => depth-- : k === 'translate' || k === 'drawImage' || k === 'stroke' ? (...a) => at.push([k, ...a]) : /^create/.test(k) ? () => ({ addColorStop() {} }) : () => {}, set: () => true });
  global.document = { createElement: () => ({ getContext: () => ctx }) };
  for (const type of ['repair', 'shield', 'both']) {
    const c = Rig.create('drone_repair_t1', { width: 28.8, loadout: ['remote', 'repair'], auto: false }), run = n => { for (let i = 0; i < n; i++) c.advance(1 / 60); }, draw = () => { at.length = 0; c.drawBeam(ctx, 500, 300); return at.length; }; c.beam = { type, x: 90, y: 20, r: 30, key: 'a' }; run(30); draw();
    for (const id of type === 'both' ? ['repair', 'remote'] : [type === 'repair' ? 'repair' : 'remote']) { const f = c.fits.find(f => f.id === id), t = Rig.FITTINGS[id].tip; draw(); ck(at.some(q => q[0] === 'translate' && Math.abs(q[1] - 500 - (t[0] + f.at[0]) * 14.4) < 0.01 && Math.abs(q[2] - 300 - (t[2] + f.at[2] - 0.32 * (t[1] + f.at[1])) * 14.4) < 0.01), type + ' beam: leaves from its own fitting, ' + id); }
    const cuts = at.filter(q => q[0] === 'drawImage'), sheet = cuts[0][1]; ck(cuts.length > 4 && cuts.length < 14 && cuts.every(q => q[1] === sheet && q.slice(2).every(Number.isFinite) && q[2] >= 0 && q[3] >= 0 && q[2] + q[4] <= sheet.width && q[3] + q[5] <= sheet.height) && !at.some(q => q[0] === 'stroke') && !depth, type + ' beam: ' + cuts.length + ' cuts from the one sheet, no path stroked');
    for (const far of [5, 40, 900, 3000]) { c.beam = { type, x: far, y: 0, r: 30, key: 'a' }; draw(); ck(at.filter(q => q[0] === 'drawImage').every(q => q.slice(2).every(Number.isFinite) && q[2] + q[4] <= sheet.width && q[4] > 0), type + ' beam ' + far + ' px long stays on the sheet'); }
    c.beam = { type, x: -60, y: 0, r: 30, key: 'b' }; run(1); ck(c.beamOn < 0.2, type + ' beam: a new friend starts a new beam'); run(30); c.beam = null; run(30); ck(!draw(), type + ' beam: ends with the target');
  }
  global.document = page; }
// what a frame may cost: detail goes down under load, comes back, and does not swing
{ const log = [], run = (secs, cpu, gap, flying = true) => { let most = 0, turns = 0, was = Rig.level(); for (let t = 0; t < secs * 1000; t += gap) { const c = typeof cpu === 'function' ? cpu() : cpu; Rig.pace(c, gap, flying); const l = Rig.level(); if (l !== was) { turns++; was = l; } most = Math.max(most, l); } log.push(most); return { most, turns, end: was }; };
  let q = run(20, 7, 16.7); ck(!q.turns, 'pace: 7 ms a frame keeps full detail'); let n = 0; q = run(20, () => ++n % 10 ? 5 : 30, 16.7); ck(!q.turns, 'pace: one long frame in ten changes nothing');
  q = run(4, 14, 16.7); ck(q.end === 5 && q.turns === 5, 'pace: heavy load goes down five steps, one at a time'); q = run(3, 3, 16.7); ck(q.end === 5, 'pace: three quiet seconds change nothing yet'); q = run(40, 3, 16.7); ck(q.end === 0 && q.turns === 5, 'pace: quiet again, all detail back');
  q = run(120, () => Rig.level() ? 5 : 9, 16.7); ck(q.turns <= 14 && q.most === 1, 'pace: a load that fits one step down is tried again ever more rarely, ' + q.turns + ' changes in two minutes'); run(200, 3, 16.7);
  q = run(5, 3, 30); ck(q.end === 5, 'pace: late frames with little work, the GPU is full: down'); q = run(60, 3, 30); ck(q.end === 0, 'pace: no step helped, so the screen itself is slow: back to full detail');
  q = run(20, 20, 400); ck(!q.turns, 'pace: a page that slept is no load'); q = run(5, 20, 16.7, false); ck(!q.turns, 'pace: no ships drawn, no change'); Rig.level(3); q = run(20, 1, 16.7); ck(q.end === 3 && Rig.level(null) === 0, 'pace: a held step stays'); }
process.exit(bad ? 1 : 0);
