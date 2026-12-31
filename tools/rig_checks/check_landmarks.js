#!/usr/bin/env node
// Headless checks for the landmarks: node tools/rig_checks/check_landmarks.js
const path = require('path'), root = path.join(__dirname, '../..'), B = require(path.join(root, 'src/game/bldg_rig.js')), L = require(path.join(root, 'src/game/landmark_rig.js')), all = Object.values(L.DEFS), HERO = 68;
let bad = 0; const ck = (ok, m) => { console.log((ok ? 'ok   ' : 'FAIL ') + m); if (!ok) bad++; };
ck(L.picture('mira_oak', 2) === null, 'no DOM: no picture, no throw');
for (const w in B.WORLDS) ck(L.of(w).length === 4 && new Set(L.of(w).map(d => d.region)).size === 4, w + ': four landmarks in four regions');
ck(new Set(all.map(d => d.region)).size === 24 && new Set(all.map(d => d.name)).size === 24, '24 different regions and names');
for (const d of all) {
  const s = B.sculpt(d), again = B.sculpt(d), top = Math.max(s.top, d.turn ? d.turn.at[1] + B.sculpt({ ...d, id: d.id + '_turn', draw: d.turn.draw }).top : 0) * B.UNIT / HERO;   // with what turns on it
  ck(s.pos.every(Number.isFinite) && s.pos.every((v, i) => v === again.pos[i]), d.id + ': clean mesh, the same every time, ' + s.idx.length / 3 + ' triangles');
  ck(top >= 3, d.id + ': ' + top.toFixed(1) + ' heroes tall'); ck(d.approach.y === d.fh && d.approach.x >= 0 && d.approach.x < d.fw && (d.open || []).every(c => c >= 0 && c < d.fw) && !!d.about, d.id + ': ' + d.fw + ' x ' + d.fh + ' footprint, approach tile in front of it');
}
for (const w of L.SETS) {
  const ids = L.vaultParts(w), ok = ids.map(id => B.sculpt(L.VAULT[id])).every(s => s.idx.length && s.pos.every(Number.isFinite)); ck(ok && !!L.RELIC[w].name, w + ': vault of ' + ids.length + ' clean pieces, relic ' + L.RELIC[w].name);
}
ck(!L.ringHit(0, 0, 78) && L.ringHit(0, 172, 0) && !L.ringHit(Math.PI / 2, 172, 0) && L.ringHit(Math.PI, 0, 78) && !L.ringHit(0, 0, 0), 'the ring blocks where its stones are and lets through at its gap');
for (const w of L.SETS) {
  const s = L.doorParts(w).map(id => B.sculpt(L.VAULT[id])), face = s[0], half = L.DOOR.fw * 24 / B.UNIT; let lo = 9, hi = -9; for (let i = 0; i < face.pos.length - 12; i += 3) { lo = Math.min(lo, face.pos[i]); hi = Math.max(hi, face.pos[i]); }   // the last four corners are the ground
  ck(s.every(q => q.idx.length && q.pos.every(Number.isFinite)) && lo > -half - 0.17 && hi < half + 0.17, w + ': door of ' + s.length + ' clean pieces, ' + ((hi - lo) * B.UNIT / 48).toFixed(2) + ' tiles wide on ' + L.DOOR.fw);
}
ck(L.door('mira', 2) === null, 'no DOM: no door, no throw');
process.exit(bad ? 1 : 0);
