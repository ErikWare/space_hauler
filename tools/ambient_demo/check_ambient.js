#!/usr/bin/env node
// Headless checks for the ambient layer: node --expose-gc tools/ambient_demo/check_ambient.js (without the flag the memory check is skipped)
const path = require('path'), A = require(path.join(__dirname, '../../src/game/ambient.js'));
let bad = 0; const ck = (ok, m) => { console.log((ok ? 'ok   ' : 'FAIL ') + m); if (!ok) bad++; };
// A canvas that only listens: every number must be finite, alpha within 0 .. 1; keeps a list of what was drawn when asked.
function paper() {
  const p = { n: 0, wrong: 0, big: 0, log: null, depth: 0, _a: 1, _s: 1, stack: [] }; const see = (name, a) => { p.n++; for (const v of a) if (typeof v === 'number' && !Number.isFinite(v)) p.wrong++; if (p.log) p.log.push(name + [...a].map(v => typeof v === 'number' ? v.toFixed(3) : '')); };
  for (const k of ['beginPath', 'moveTo', 'lineTo', 'quadraticCurveTo', 'bezierCurveTo', 'fill', 'stroke', 'translate', 'rotate', 'drawImage']) p[k] = (...a) => see(k, a);
  p.scale = (...a) => { see('scale', a); p._s *= Math.max(...a.map(Math.abs)); }; p.arc = (...a) => { see('arc', a); p.big = Math.max(p.big, a[2] * p._s); }; p.ellipse = (...a) => { see('ellipse', a); p.big = Math.max(p.big, a[2] * p._s, a[3] * p._s); };
  p.save = () => p.stack.push([p._s, p._a]); p.restore = () => { if (!p.stack.length) p.wrong++; else [p._s, p._a] = p.stack.pop(); }; Object.defineProperty(p, 'globalAlpha', { get: () => p._a, set: v => { if (!(v >= 0 && v <= 1.0001)) p.wrong++; p._a = v; } }); return p;
}
const T = A.TILE, ground = (x, y) => x > 1 && x < 5 && y > 11 && y < 14 ? 'bed' : x === 6 ? 'dust' : x < 1 ? 'wet' : (x * 7 + y * 3) % 23 === 0 ? 'solid' : 'soft', lamps = [{ x: 250, y: 300, h: 46 }];
const hero = { x: 200, y: 420, dir: 0 }, folk = [hero, { x: 330, y: 200, dir: 1.6 }], run = (l, n, night, each) => { for (let i = 0; i < n; i++) { hero.x = 200 + 120 * Math.sin(i / 200); hero.y = 420 + 160 * Math.cos(i / 260); if (i % 24 === 0) l.foot(hero.x, hero.y, i / 50, i % 48 ? 1 : -1); l.step(1 / 60, 0, 0, 390, 844, folk, night); if (each) each(l); } }, all = (l, g) => { l.below(g); l.above(g); l.glow(g); };
for (const w in A.WORLDS) {
  const mk = (seed, o) => A.start(w, { seed, ground, lamps, still: false, ...o }), a = mk(5), b = mk(5), c = mk(6), one = l => { const g = paper(); g.log = []; run(l, 1, 0); all(l, g); return g.log.join(); }; ck(one(a) === one(b) && a.state() === b.state() && one(mk(5)) !== one(c), w + ': the same seed gives the same start, another seed another');
  const g = paper(); let over = 0, face = 0, n = 0; run(a, 7200, 0.0, l => { all(l, g); for (const f of l.flyers) if (f.k > 0.3) { n++; if (ground(Math.floor(f.x / T), Math.floor(f.y / T)) === 'bed') over++; if (folk.some(p => Math.abs(f.x - p.x) < 12 && f.y - 27 > p.y - 68 && f.y - 27 < p.y)) face++; } }); run(a, 3600, 1, l => all(l, g)); a.weather = 'rain'; run(a, 1200, 0.5, l => all(l, g));
  ck(!g.wrong && !g.stack.length, w + ': 200 s by day, night and rain, ' + Math.round(g.n / 12000) + ' canvas calls a frame, every number sane'); if (n) ck(over / n < 0.06 && face / n < 0.03, w + ': flyers over a bed ' + (100 * over / n).toFixed(1) + '% of the time, before a person ' + (100 * face / n).toFixed(1) + '%');
  const up = paper(); run(b, 2400, 0, l => l.above(up)); ck(up.big <= 9, w + ': largest shape above people ' + up.big.toFixed(1) + ' px in radius');
  const s = mk(5, { still: true }), look = () => { const q = paper(); q.log = []; all(s, q); return q.log.join(); }; folk[0] = { x: -900, y: 0 }; s.step(1 / 60, 0, 0, 390, 844, folk, 0); const v0 = look(); for (let i = 0; i < 300; i++) s.step(1 / 60, 0, 0, 390, 844, folk, 0); ck(v0 === look() && !s.flyers.length && !s.birds.length && !s.lizards.length, w + ': with reduced motion nothing moves'); folk[0] = hero;
  if (typeof gc === 'function') { const q = mk(5), h = { beginPath() {}, moveTo() {}, lineTo() {}, quadraticCurveTo() {}, bezierCurveTo() {}, fill() {}, stroke() {}, translate() {}, rotate() {}, scale() {}, arc() {}, ellipse() {}, save() {}, restore() {}, drawImage() {} }; run(q, 3000, 0.3, l => all(l, h)); gc(); const m0 = process.memoryUsage().heapUsed; run(q, 20000, 0.3, l => all(l, h)); gc(); const kb = (process.memoryUsage().heapUsed - m0) / 1024; ck(kb < 60, w + ': memory after 20000 more frames ' + (kb < 0 ? '' : '+') + kb.toFixed(0) + ' KB'); }
}
process.exit(bad ? 1 : 0);
