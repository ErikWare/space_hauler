#!/usr/bin/env node
// Runs the stress battle in a browser and prints its numbers: node tools/stress/run_stress.js [name=value ...]
//   page=http://127.0.0.1:8151/game.html   more pages, with commas: they take turns, so other work on this computer hits all alike
//   size=phone|desk   cpu=1|4 (times slower)   art=new|old   level=n   secs=6   runs=3   craft=40   shot=<file.png>   minutes=0 (watch memory instead)
// Serve the folder first (python3 -m http.server). Playwright: PLAYWRIGHT=<folder of playwright-core>. Ends itself within 3 minutes,
// or, with minutes, after them.
const opt = Object.fromEntries(process.argv.slice(2).map(a => [a.slice(0, a.indexOf('=')), a.slice(a.indexOf('=') + 1)]));
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright-core');
const SIZE = { phone: [390, 844], desk: [1280, 800] }[opt.size || 'desk'], cpu = +(opt.cpu || 1), secs = +(opt.secs || 6), runs = +(opt.runs || 3), minutes = +(opt.minutes || 0);
const pages = (opt.page || 'http://127.0.0.1:8151/game.html').split(','), mid = a => a.slice().sort((x, y) => x - y)[a.length >> 1], wait = ms => new Promise(r => setTimeout(r, ms));
setTimeout(() => { console.error('out of time'); process.exit(2); }, minutes ? minutes * 60000 + 60000 : 175000).unref();
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-precise-memory-info', '--mute-audio'], executablePath: process.env.CHROME || undefined }), all = pages.map(() => []), errors = [];
  const open = async url => {
    const p = await (await b.newContext({ viewport: { width: SIZE[0], height: SIZE[1] }, deviceScaleFactor: 2 })).newPage(); p.on('pageerror', e => errors.push(e.message)); p.on('console', m => m.type() === 'error' && errors.push(m.text()));
    await p.goto(url + '?qa_stress=1&art=' + (opt.art || 'new') + (opt.level ? '&level=' + opt.level : '') + '&craft=' + (opt.craft || 40) + (opt.panel === '0' ? '&panel=0' : '')); await p.waitForFunction('globalThis.STRESS && STRESS.stats().craft > 0', null, { timeout: 30000 }); await wait(9000);   // meshes are built in the first seconds
    const c = await p.context().newCDPSession(p); if (cpu > 1) await c.send('Emulation.setCPUThrottlingRate', { rate: cpu }); return { p, c };
  };
  if (minutes) {
    const { p, c } = await open(pages[0]); console.log('minute  heap MB after GC  meshes MB  geometries  textures  level  cpu median  kb');
    for (let m = 0; m <= minutes; m++) { await c.send('HeapProfiler.collectGarbage'); const s = await p.evaluate('STRESS.stats()'); console.log([m, s.heapMB, (s.rig.mesh / 1048576).toFixed(1), s.geometries, s.textures, s.level, s.cpu.median, s.kb].join('  ')); await p.evaluate('STRESS.reset()'); if (m < minutes) await wait(60000); }
  } else for (let r = 0; r < runs; r++) for (let i = 0; i < pages.length; i++) {
    const { p } = await open(pages[i]); await p.evaluate('STRESS.reset()'); await wait(secs * 1000); const s = await p.evaluate('STRESS.stats()'); s.whole = await p.evaluate('(async () => { const v = []; for (let i = 0; i < 40; i++) { await new Promise(requestAnimationFrame); v.push(GAME.took.draw + STRESS.drain()); } return v.sort((a, b) => a - b)[20]; })()'); all[i].push(s);
    if (opt.shot) await p.screenshot({ path: opt.shot.replace('.png', (pages.length > 1 ? '-' + i : '') + '.png') }); await p.context().close();
  }
  pages.forEach((u, i) => { const v = all[i]; if (!v.length) return; const m = f => { const a = v.map(f).filter(x => x !== null && x !== undefined); return a.length ? mid(a).toFixed(2) : '-'; };
    console.log(u.replace(/.*\//, ''), opt.size || 'desk', cpu + 'x', v[0].art, 'craft', v[0].craft, 'fired/hit/beams', v[0].busy.join('/'), 'level', v.map(s => s.level).join('/'), '| logic', m(s => s.logic.median), '| draw', m(s => s.draw.median), '| cpu', m(s => s.cpu.median), 'p95', m(s => s.cpu.p95), 'worst', m(s => s.cpu.worst), '| gpu', m(s => s.gpu && s.gpu.median), 'whole', m(s => s.whole), '| KB', m(s => s.kb), '| calls', m(s => s.calls.median), '| gap', m(s => s.gap.median), 'p95', m(s => s.gap.p95), 'worst', m(s => s.gap.worst)); });
  if (errors.length) console.log('errors:', [...new Set(errors)].slice(0, 5)); await b.close(); process.exit(errors.length ? 1 : 0);
})();
