#!/usr/bin/env node
// Headless checks for the farm props: node tools/rig_checks/check_farm.js
const path = require('path'), root = path.join(__dirname, '../..'), B = require(path.join(root, 'src/game/bldg_rig.js')), F = require(path.join(root, 'src/game/farm_rig.js')), U = B.UNIT;
let bad = 0; const ck = (ok, m) => { console.log((ok ? 'ok   ' : 'FAIL ') + m); if (!ok) bad++; };
ck(F.picture('farm_sprinkler', 2) === null && F.kit('mira', 2) === null && F.icon('hoe', 1, 2) === null, 'no DOM: no picture, no throw');
const box = id => { const r = B.sculpt(F.DEFS[id]).rect; return [r[0] * U, -(r[1] + r[3]) * U, (r[0] + r[2]) * U, -r[1] * U]; };   // px round the anchor: left, top, right, bottom
for (const id in F.DEFS) { const s = B.sculpt(F.DEFS[id]), t = B.sculpt(F.DEFS[id]); if (!(s.idx.length && s.pos.every(Number.isFinite) && s.pos.every((v, i) => v === t.pos[i]))) ck(false, id + ': clean mesh, the same every time'); }
ck(true, Object.keys(F.DEFS).length + ' meshes built twice');
for (const w in F.BEDS) for (const n of F.BEDS[w]) for (const v of ['a', 'b']) {
  const b = box('farm_' + n + '_' + v); ck(b[0] > -32 && b[2] < 32 && b[1] > -62 && b[3] < 6, w + ' ' + n + ' ' + v + ': keeps to its bed, ' + b.map(Math.round));
  if (F.FRONT.includes(n)) { const f = box('farm_' + n + '_front_' + v); ck(f[1] > -29, w + ' ' + n + ' ' + v + ': front piece ends ' + Math.round(-f[1]) + ' px up, under the mark (30 to 46)'); }
}
for (const w in B.WORLDS) { const p = F.parts(w); ck(p.length >= 9 && p.every(id => F.DEFS[id]), w + ': ' + p.length + ' pictures to build'); }
const d = box('farm_dome_front'), P = F.PIECES.dome; ck(d[0] > -76 && d[2] < 76 && d[3] < 6 && P.sort.back === -144 && P.fw === 3 && P.fh === 3, 'dome stands on its 3 x 3 beds, ' + d.map(Math.round));
ck(F.icons.length === 12 && F.TOOLS.every(t => [1, 2, 3].every(l => F.icons.includes('farm_' + t + '_' + l))), 'four tools at three levels');
process.exit(bad ? 1 : 0);
