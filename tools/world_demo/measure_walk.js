// Whether walking stutters: CHROME=<path> PLAYWRIGHT=<module> node tools/world_demo/measure_walk.js <world> [why]
// From home to the town by the shortest way and twice through it, 390x844 at 2x, four times slowed: every frame whose script takes more than 16 ms (f: in the
// short dark between two areas, d: something is drawn), 95 % of the frames drawn and of those between, and for each area when the next one on the way was laid
// out and when all of it was ready, in s after coming in. why: also what the time of each such frame went to; the profile itself costs a little.
// GAME=<page>: another build, to compare with. Run it alone; about a minute and a half, as the whole way is walked. All worlds: one after the other.
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright'), http = require('http'), os = require('os'), fs = require('fs'), path = require('path'), [, , world = 'mira', why] = process.argv, ROOT = path.join(__dirname, '../..'), LIMIT = 16;
(async () => {
  const kill = setTimeout(() => { console.log('TIMEOUT'); process.exit(2); }, 170000), srv = http.createServer((q, r) => { const u = q.url.split('?')[0], own = u === '/game.html' && process.env.GAME, f = own || path.join(ROOT, u); if (!own && !f.startsWith(ROOT + path.sep)) return r.writeHead(403), r.end(); fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': u.endsWith('.html') ? 'text/html' : 'application/octet-stream' }); r.end(d); }); }); await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const b = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }), p = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true })).newPage(), cdp = await p.context().newCDPSession(p); p.on('pageerror', e => { console.log('ERROR', e.message); process.exitCode = 1; });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 }); await p.goto('http://127.0.0.1:' + srv.address().port + '/game.html?qa_land=' + world); await p.waitForFunction(() => { const w = OVERWORLD._world(); return w && w.room.pics.r && !w.fadeDir; }, null, { timeout: 60000 }); await p.waitForTimeout(1500);
  if (why) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 500 }); await cdp.send('Profiler.start'); }
  const { t0, all, legs, over } = await p.evaluate(async () => {
    const T = 48, step = GAME.update, draw = GAME.draw, all = [], legs = [], t0 = performance.now(), L = OVERWORLD._world().areas.L; let n = 0, over = false, leg = null, cur = null; (function MARK() { while (performance.now() - t0 < 8); })();   // where the profile's clock stands
    GAME.draw = g => { const a = performance.now(); draw.call(GAME, g); if (cur) { cur.drawn = 1; cur.ms += performance.now() - a; } };
    GAME.update = dt => {
      const w = OVERWORLD._world(), me = w.player, area = w.room.area, x = Math.floor(me.x / T), y = Math.floor(me.y / T), now = performance.now(), { ways } = w.room.plan.def, N = (w.top || w).areas.next, on = area !== 'town' && ways[LandAreas.way(L, area, 'town')]; w.dlg = null;
      const go = (u, v) => { const q = OVERWORLD._findPath(w, x, y, u, v); if (q && q.length) { me.path = q; me.pi = 0; } };
      if (!leg || leg.area !== area) legs.push(leg = { area, came: now }); if (on && N && N.id === on.to && N.plan && LandRig.ready(N.plan)) { leg.laid = leg.laid || now; if (N.ready && N.soon) leg.ready = leg.ready || now; } else leg.laid = leg.ready = 0; if (w.fadeDir > 0) leg.left = leg.left || now;
      if (!me.path && !w.fadeDir) { if (on) go(Math.floor((on.at[0] + on.at[2] + 1) / 2), Math.floor((on.at[1] + on.at[3] + 1) / 2)); else { const ends = Object.values(ways).filter(q => !q.asks).map(q => q.out); while (!me.path && n < ends.length * 2) { const e = ends[++n % ends.length]; if (Math.hypot(e[0] - x, e[1] - y) >= 3) go(...e); } if (!me.path) over = true; } }
      if (cur) all.push(cur); const a = performance.now(); step.call(GAME, dt); cur = { at: a, ms: performance.now() - a, drawn: 0, area, fade: w.fadeDir };
    };
    await new Promise(r => { const k = setInterval(() => { if (over || performance.now() - t0 > 85000) { clearInterval(k); r(); } }, 50); }); GAME.update = step; GAME.draw = draw; return { t0, all, legs, over };
  });
  const p95 = on => { const l = all.filter(f => !f.fade && f.drawn === on).map(f => f.ms).sort((a, b) => a - b); return l[Math.floor(l.length * 0.95)].toFixed(1); }, bad = all.filter(f => f.ms > LIMIT), name = f => f.ms.toFixed(0) + (f.fade ? 'f' : '') + (f.drawn ? 'd' : '') + '@' + f.area;
  console.log(world.padEnd(7), '95 % drawn', p95(1), 'ms   between', p95(0), '  over', LIMIT + ' ms:', bad.length, 'of', all.length, '  worst', Math.max(...all.map(f => f.ms)).toFixed(0), '  load', os.loadavg()[0].toFixed(1), over ? '' : '  (town not walked to the end)'); if (bad.length) console.log('  ', bad.map(name).join(' '));
  for (const l of legs) if (l.area !== 'town') console.log('  ', l.area.padEnd(8), ...['laid', 'ready', 'left'].map(k => k + ' ' + (l[k] ? ((l[k] - l.came) / 1000).toFixed(1) : '-') + '  '));
  if (why) {
    const { profile: { nodes, samples, timeDeltas, startTime } } = await cdp.send('Profiler.stop'), by = new Map(nodes.map(n => [n.id, n.callFrame])), up = {}; for (const n of nodes) for (const q of n.children || []) up[q] = n.id; let t = startTime / 1000, off = 0; const at = samples.map((id, i) => { t += timeDeltas[i] / 1000; if (!off && by.get(id).functionName === 'MARK') off = t - t0; return t; });
    for (const f of bad) { const sum = {}; samples.forEach((id, i) => { if (at[i] < f.at + off || at[i] > f.at + f.ms + off + 1) return; const l = []; for (let k = id; k && l.length < 7; k = up[k]) l.unshift(by.get(k).functionName + ':' + (by.get(k).lineNumber + 1)); const key = l.join(' > '); sum[key] = (sum[key] || 0) + timeDeltas[i] / 1000; }); console.log(name(f), ((f.at - t0) / 1000).toFixed(1) + ' s'); for (const [k, v] of Object.entries(sum).sort((a, b) => b[1] - a[1]).slice(0, 3)) console.log('   ' + v.toFixed(1), k); }
  }
  await b.close(); srv.close(); clearTimeout(kill);
})().catch(e => { console.error(e); process.exit(1); });
