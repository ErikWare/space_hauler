#!/usr/bin/env node
// Headless checks for the character rig: node tools/rig_demo/check_rig.js
// Loads without a DOM, then measures how far a planted foot moves on the map (px at 68 px tall).
const path = require('path'), fs = require('fs'), vm = require('vm'), root = path.join(__dirname, '../..');
vm.runInThisContext(fs.readFileSync(path.join(root, 'src/vendor/three.bundle.js'), 'utf8'));
const Rig = require(path.join(root, 'src/game/char_rig.js'));
let bad = 0; const ck = (ok, m) => { console.log((ok ? 'ok   ' : 'FAIL ') + m); if (!ok) bad++; };
ck(Rig.available() === false, 'no DOM: not available, no throw');
ck(Rig.render([Rig.create(Rig.LOOKS.hero)], 1) === false, 'no DOM: render reports false');
{ const all = Rig.SETS.flatMap(s => [...'abcdefghi'].map(k => Rig.look(s, k))); ck(all.length === 54 && all.every((l, i) => l && l === Rig.look(l.set, i % 9) && Rig.LOOKS[l.id] === l) && new Set(all).size === 54 && !Rig.look('mira', 'j') && !Rig.look('nowhere', 'a'), '54 townsfolk, one per world and slot'); }
for (const id in Rig.LOOKS) {                                     // a raised tool stays clear of a wide brim, hood or helmet
  // half a pixel is allowed: bent over a strike, the butt of the handle grazes under the chin of a hood
  const L = Rig.LOOKS[id]; if (!L.hat || !['straw', 'brim', 'hood', 'helmet', 'dome'].includes(L.hat.s)) continue; const gaps = {};
  for (const n of ['hoe', 'chop', 'mine', 'water', 'pick', 'carry']) { const c = Rig.create(L); c.setAction(n); gaps[n] = 9; for (let i = 0; i < 300; i++) { c.advance(1 / 60, 0, 0); gaps[n] = Math.min(gaps[n], Rig.brimGap(c)); } }
  ck(Object.values(gaps).every(g => g * 68 > -0.5), id + ': tool to hat, px at 68 tall: ' + Object.entries(gaps).map(([n, g]) => n + ' ' + (g * 68).toFixed(1)).join(', '));
}

function drift(look, moveAt, secs) {                              // moveAt(t) -> [heading, px/s]
  const c = Rig.create(look, { height: 68 }), dt = 1 / 60, hold = [{}, {}], out = { max: 0, sum: 0, n: 0, steps: 0 }; let x = 0, y = 0; c.setHeading(moveAt(0)[0], true);
  for (let t = 0; t < secs; t += dt) {
    const [a, v] = moveAt(t), dx = Math.cos(a) * v * dt, dy = Math.sin(a) * v * dt; x += dx; y += dy; c.setHeading(a); c.advance(dt, dx, dy);
    c.feet.forEach((f, i) => {
      const heel = f.pitch < -1e-6, key = heel ? 'heel' : 'ball'; if (!f.planted) { hold[i] = {}; return; }
      const p = c.footPoint(i, heel), w = { x: x + p.x, y: y + p.y }; if (!hold[i][key]) { hold[i][key] = w; out.steps++; return; }
      const d = Math.hypot(w.x - hold[i][key].x, w.y - hold[i][key].y); out.max = Math.max(out.max, d); out.sum += d; out.n++;
    });
    if (c.m.some(Number.isNaN)) throw new Error('NaN in pose');
  }
  out.mean = out.sum / out.n; return out;
}
const D8 = [0, 1, 2, 3, 4, 5, 6, 7].map(i => i * Math.PI / 4), f2 = v => v.toFixed(2);
for (const id in Rig.LOOKS) {
  let worst = { max: 0 }, mean = 0, n = 0; for (const v of id === 'hero' ? [40, 62, 100, 150] : [40, 62]) for (const a of D8) { const r = drift(Rig.LOOKS[id], () => [a, v], 4); mean += r.mean; n++; if (r.max > worst.max) worst = Object.assign(r, { a, v }); }
  ck(worst.max < 0.5, id + ': planted foot drift, 8 headings: worst ' + f2(worst.max) + ' px' + (worst.v ? ' (' + worst.v + ' px/s, ' + Math.round(worst.a * 57.3) + ' deg)' : '') + ', mean ' + f2(mean / n) + ' px');
}
const turn = drift(Rig.LOOKS.hero, t => [t * 1.4, 110], 10), stop = drift(Rig.LOOKS.hero, t => [Math.floor(t / 1.6) * 1.9, t % 1.6 < 0.9 ? 150 : 0], 16), back = drift(Rig.LOOKS.hero, t => [Math.floor(t / 1.2) % 2 * Math.PI, 150], 12);
ck(turn.max < 1.5, 'hero running a circle: worst ' + f2(turn.max) + ' px, mean ' + f2(turn.mean) + ' px'); ck(stop.max < 2.5, 'hero start, stop, sharp turn: worst ' + f2(stop.max) + ' px, mean ' + f2(stop.mean) + ' px');
ck(back.max < 6, 'hero reversing at full run (legs cannot reach, a foot gives): worst ' + f2(back.max) + ' px, mean ' + f2(back.mean) + ' px');
{ const c = Rig.create(Rig.LOOKS.hero); let hits = {}; c.onHit = n => { hits[n] = (hits[n] || 0) + 1; }; for (const n of Rig.CLIPS) { c.setAction(n); for (let i = 0; i < 300; i++) c.advance(1 / 60, 0, 0); } ck(['hoe', 'chop', 'mine', 'pick'].every(n => hits[n] >= 2), 'work clips report their hits ' + JSON.stringify(hits)); }
process.exit(bad ? 1 : 0);
