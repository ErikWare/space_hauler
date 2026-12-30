#!/usr/bin/env node
// Headless checks for the building models: node tools/bldg_demo/check_bldg.js
const path = require('path'), root = path.join(__dirname, '../..'), Rig = require(path.join(root, 'src/game/bldg_rig.js')), CP = Math.cos(27 * Math.PI / 180);
let bad = 0; const ck = (ok, m) => { console.log((ok ? 'ok   ' : 'FAIL ') + m); if (!ok) bad++; };
ck(Rig.available() === false && Rig.picture('mira_well') === null, 'no DOM: not available, no picture, no throw');
for (const id in Rig.DEFS) {
  const d = Rig.DEFS[id], s = Rig.sculpt(d), again = Rig.sculpt(d);
  ck(s.pos.every(Number.isFinite) && s.rect.every(Number.isFinite), id + ': clean mesh, ' + s.pos.length / 3 + ' points, ' + s.idx.length / 3 + ' triangles');
  ck(s.pos.every((v, i) => v === again.pos[i]), id + ': same picture every time');
  if (d.door) { const h = (d.door.h || 1.22) * CP * Rig.UNIT / 68; ck(h >= 1.1 && h <= 1.3, id + ': door is ' + h.toFixed(2) + ' hero heights'); }
  const L = -(d.left + 0.5) * Rig.TILE, R = L + d.fw * Rig.TILE; for (const b of d.blocks) { const x = (b.x || 0) * Rig.UNIT, w = b.w * Rig.UNIT / 2; ck(x - w > L - 8 && x + w < R + 8, id + ': walls stay inside the ' + d.fw + ' x ' + d.fh + ' footprint'); }
}
process.exit(bad ? 1 : 0);
