// What ten seeded areas in a row weigh: CHROME=<path> PLAYWRIGHT=<module> node tools/world_demo/measure_wilds.js [areas]
// 390x844 at 2x, at zoom 1 and 0.6. In each area the hero comes in by one way, walks to its middle and out by the way north; noted are the most
// the pictures of the land weighed meanwhile, and what the page holds after a clean-up. It must not grow with the distance. Run it alone.
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright'), http = require('http'), fs = require('fs'), path = require('path'), AREAS = +process.argv[2] || 10;
(async () => {
  const kill = setTimeout(() => { console.log('TIMEOUT'); process.exit(2); }, 280000), srv = http.createServer((q, r) => fs.readFile(path.join(__dirname, path.basename(q.url.split('?')[0])), (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': 'text/html' }); r.end(d); })); await new Promise(r => srv.listen(0, '127.0.0.1', r)); let bad = 0;
  const b = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
  for (const zoom of [1, 0.6]) {
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true }), p = await c.newPage(); p.on('pageerror', e => { bad++; console.log('ERROR', e.message); }); await p.goto('http://127.0.0.1:' + srv.address().port + '/areas_demo.html');
    await p.waitForFunction(() => window.DEMO && OVERWORLD._world() && OVERWORLD._world().room.pics.r && !OVERWORLD._world().fadeDir, null, { timeout: 60000 }); const cdp = await c.newCDPSession(p), rows = [];
    await p.evaluate(zoom => { S.landZoom = zoom; const paint = DEMO.paint; window.most = 0; DEMO.paint = () => { paint.call(DEMO); most = Math.max(most, LandRig.bytes() / 1048576); }; OVERWORLD._goArea('road', 36, 6); }, zoom);
    for (let n = 0; n <= AREAS; n++) {
      const row = await p.evaluate(async () => {
        const calm = async f => { for (let t = performance.now(); performance.now() - t < 12000 && !f();) await new Promise(r => setTimeout(r, 40)); }, there = () => { const w = OVERWORLD._world(); return w.room.pics.r && !w.fadeDir && !w.sculpt; }, w = OVERWORLD._world(), { def } = w.room.plan, id = w.room.area, { player: q } = w;
        await calm(there); window.most = 0; w.card = w.dlg = null; q.wpD = null; const go = (x, y) => { q.wpD = null; q.wpT = 0; q.path = OVERWORLD._findPath(w, Math.floor(q.x / 48), Math.floor(q.y / 48), x, y); };
        if (id !== 'road') { go(def.start.x, def.start.y); await calm(() => !q.path); } const [a, b_] = def.ways.north.at; go(a + 1, 3); await calm(() => !q.path); await new Promise(r => setTimeout(r, 900)); go(a + 1, b_); await calm(() => OVERWORLD._world() !== w && there()); const top = w.top;
        return { name: def.name, moved: OVERWORLD._world() !== w, mb: window.most, worlds: top.areas.worlds.size, charts: Object.values(top.areas.maps).filter(m => m.chart || m.mask).length };
      });
      await cdp.send('HeapProfiler.collectGarbage'); const { usedSize } = await cdp.send('Runtime.getHeapUsage'); rows.push({ ...row, heap: usedSize / 1048576 }); if (!row.moved) { bad++; console.log('did not get on from ' + row.name); break; }
    }
    console.log('zoom ' + zoom + '\n' + rows.map(r => r.name.padEnd(18) + 'pictures ' + r.mb.toFixed(1) + ' MB   heap ' + r.heap.toFixed(1) + ' MB   areas held ' + r.worlds + ', charts ' + r.charts).join('\n')); await c.close();
  }
  await b.close(); srv.close(); clearTimeout(kill); process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error(e); process.exit(1); });
