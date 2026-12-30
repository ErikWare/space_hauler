#!/usr/bin/env node
// Headless checks for the station models: node tools/station_demo/check_station.js
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '../..'), src = f => fs.readFileSync(path.join(root, 'src/game', f), 'utf8');
global.CharRig = require(path.join(root, 'src/game/char_rig.js')); global.ShipRig = require(path.join(root, 'src/game/ship_rig.js'));
const ships = Object.keys(ShipRig.SHIPS).join(), Rig = require(path.join(root, 'src/game/station_rig.js'));
let bad = 0; const ck = (ok, m) => { console.log((ok ? 'ok   ' : 'FAIL ') + m); if (!ok) bad++; };
const BUDGET = { false: 48000, true: 100000 }, WIDTH = { station: 560, outpost: 170, alien: 144 }, DOCK = { station: 160, outpost: 110, alien: 999 };   // triangles far and close; rendering.js, outposts.js, enemy_bases.js; CONFIG.dockR, outpostDockR
ck(Object.keys(ShipRig.SHIPS).join() === ships, 'the ship table lists ships only');
const s0 = Rig.create('station_vex'); s0.fire(1); s0.hit(1); s0.capture(0x22cccc); s0.advance(0.016); s0.destroy(); for (let i = 0; i < 300; i++) s0.advance(0.016);
ck(Rig.available() === false && Rig.render([s0], 2) === false && s0.draw(null, 0, 0) === false, 'no DOM: not available, draws nothing, no throw');
ck(s0.burnt === 1 && s0.lamp.power < 0.01 && s0.owner === 0x22cccc, 'destroyed: burnt out, lamps dead'); const turned = s0.turn[0]; s0.advance(1); ck(s0.turn[0] === turned, 'destroyed: the ring has stopped');
const s1 = Rig.create('outpost_krag'); s1.aim = 2; for (let i = 0; i < 90; i++) s1.advance(0.016); ck(s1.turrets.length === 2 && s1.turrets.every(t => Math.abs(Math.sin(t.a - 2)) < 0.02), 'turrets come round to the target'); s1.power = 0; for (let i = 0; i < 90; i++) s1.advance(0.016); ck(s1.turrets.every(t => Math.abs(Math.sin(t.a - 2)) > 0.1), 'defences down: turrets drop the target');
for (const file of ['ship_rig.js']) { const text = src(file), mine = src('station_rig.js'), a = mine.indexOf('  const HEAD = `'), b = mine.indexOf('  // end of the copy'); ck(a > 0 && b > a && text.includes(mine.slice(a, b).trimEnd()), 'copied shader text is still the ships\' (until SH-28 shares it)'); }
for (const id in Rig.STATIONS) {
  const d = Rig.STATIONS[id], kind = id.split('_')[0], codes = new Set(), mats = { ...ShipRig.FAMILIES[d.family].mats, ...d.mats };
  for (const parts of [d.parts, ...d.groups.map(g => g.parts)]) for (const [, o] of parts) { const m = mats[o.lamp || o.m]; if (m && m[1] === 'glow') codes.add(Math.round(m[2] * 10)); }
  ck(d.width === WIDTH[kind], id + ': as wide as the game draws it'); ck(d.groups.some(g => g.spin || g.sway) || d.groups.some(g => g.aim), id + ': has moving parts');
  ck((kind === 'alien' ? ['vein', 'eye'] : ['window', 'beacon', 'dock', 'owner', 'alarm']).every(k => codes.has(Rig.LAMP[k])), id + ': has its lamps'); const spot = Math.hypot(d.dock[0], (d.dock[2] - 0.32 * d.dock[1]) / 0.82) * d.width / 2; ck(spot < DOCK[kind], id + ': landing place inside the docking range (' + spot.toFixed(0) + ')');   // 0.32 SHEAR, 0.82 CONFIG.pitch
  for (const close of [false, true]) {
    const t0 = Date.now(), all = Rig.sculpt(id, close), ms = Date.now() - t0, again = Rig.sculpt(id, close), what = id + (close ? ' close' : '') + ': ', tris = all.reduce((s, m) => s + m.idx.length / 3, 0);
    ck(all.every(s => s.pos.every(Number.isFinite) && s.cell.every(Number.isFinite) && s.idx.every(i => i < s.pos.length / 3)) && tris <= BUDGET[close], what + 'clean meshes, ' + tris + ' triangles, ' + ms + ' ms');
    ck(all.every((s, k) => s.pos.every((v, i) => v === again[k].pos[i]) && s.lit.every((v, i) => v === again[k].lit[i])), what + 'same station every time');
    const reach = Math.max(...all.map((s, k) => { const g = k ? d.groups[k - 1] : {}; return Math.max(...[g.at || [0, 0, 0], ...g.copies || []].map(p => { let r = 0; for (let i = 0; i < s.pos.length; i += 3) r = Math.max(r, g.spin ? Math.hypot(p[0], p[2]) + Math.hypot(s.pos[i], s.pos[i + 2]) : g.aim ? 0 : Math.max(Math.abs(s.pos[i]), Math.abs(s.pos[i + 2]))); return r; })); })); ck(reach <= 1.03 && reach > 0.85, what + 'fills its width and stays in it (' + reach.toFixed(2) + ')');
    let wrong = 0; for (const s of all) for (let i = 0; i < s.idx.length; i += 3) { const [a, b, c] = [0, 1, 2].map(k => s.idx[i + k] * 3), e = [0, 1, 2].map(k => s.pos[b + k] - s.pos[a + k]), f = [0, 1, 2].map(k => s.pos[c + k] - s.pos[a + k]), face = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]; if (face[0] * s.nrm[a] + face[1] * s.nrm[a + 1] + face[2] * s.nrm[a + 2] < -1e-7) wrong++; }
    ck(wrong / tris < 0.01, what + 'faces point outward (' + wrong + ' do not)'); ck(all[0].hurt.filter(h => h[0] < 5).length === 5, what + 'five places where damage shows');
  }
}
process.exit(bad ? 1 : 0);
