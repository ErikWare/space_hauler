#!/usr/bin/env node
// Headless checks for the landmarks: node tools/landmark_demo/check_landmarks.js
const path = require('path'), root = path.join(__dirname, '../..'), B = require(path.join(root, 'src/game/bldg_rig.js')), L = require(path.join(root, 'src/game/landmark_rig.js')), all = Object.values(L.DEFS), HERO = 68;
let bad = 0; const ck = (ok, m) => { console.log((ok ? 'ok   ' : 'FAIL ') + m); if (!ok) bad++; };
ck(L.picture('mira_oak', 2) === null, 'no DOM: no picture, no throw');
for (const w in B.WORLDS) ck(L.of(w).length === 4 && new Set(L.of(w).map(d => d.region)).size === 4, w + ': four landmarks in four regions');
ck(new Set(all.map(d => d.region)).size === 24 && new Set(all.map(d => d.name)).size === 24, '24 different regions and names');
for (const d of all) {
  const s = B.sculpt(d), again = B.sculpt(d), top = s.top * B.UNIT / HERO; ck(s.pos.every(Number.isFinite) && s.pos.every((v, i) => v === again.pos[i]), d.id + ': clean mesh, the same every time, ' + s.idx.length / 3 + ' triangles');
  ck(top >= 3, d.id + ': ' + top.toFixed(1) + ' heroes tall'); ck(d.approach.y === d.fh && d.approach.x >= 0 && d.approach.x < d.fw && (d.open || []).every(c => c >= 0 && c < d.fw) && !!d.about, d.id + ': ' + d.fw + ' x ' + d.fh + ' footprint, approach tile in front of it');
}
process.exit(bad ? 1 : 0);
