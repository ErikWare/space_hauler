// What land of one's own costs: CHROME=<path> PLAYWRIGHT=<module> node tools/world_demo/measure_build.js <area|wilds|things|town|caves|worlds|mira> [runs] [mira,dusk,...]
// 390x844 at 2x, four times slowed, median of the runs. area: patch, home, the wild area and the full one, standing and walking, at zoom 1 and
// 0.6. wilds: the patch and home against three seeded areas (src/game/land_wilds.js). things: many of one kind on cleared land against the cleared land alone, for the draws in src/content/buildings.js. town: the square of the town
// and the forge, against the same square in an older page, BEFORE=<path of its areas_demo.html>. worlds: Mira's square against the same
// square in the pieces of the other worlds (world_town.js). caves: the patch against the falls, the digging, a cave that was generated and the
// vault. mira: where one walks most in every area of hers. Run it alone.
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright'), http = require('http'), fs = require('fs'), path = require('path'), fill = require('./full_area.js'), dress = require('./world_town.js'), [, , what = 'area', runs = 3, only = 'mira,dusk,cinder,sorn,vesper,selene'] = process.argv;
const NONE = { things: {}, small: 0, beds: 0 }, bare = { ...NONE, clear: 1 }, zooms = [1, 0.6], mid = l => l.slice().sort((a, b) => a - b)[l.length >> 1];
const AREA = [['patch', 'world_demo.html', null, null, null], ['home', 'areas_demo.html', null, 'home', [48, 22]], ['wild', 'areas_demo.html', null, 'north', [22, 30]], ['full', 'areas_demo.html', {}, 'north', [28, 27]]].flatMap(q => zooms.filter(z => z === 1 || q[0] !== 'patch').map(z => [...q.slice(0, 5), z]));
const WILD = [['patch', 'world_demo.html', null, null, null], ['home', 'areas_demo.html', null, 'home', [48, 22]], ...['wild_0_0', 'wild_0_1', 'wild_0_4'].map(id => [id, 'areas_demo.html', null, id, null])].flatMap(q => zooms.filter(z => z === 1 || q[0] !== 'patch').map(z => [...q, z]));
const THING = [['cleared', bare], ['cottage', { ...bare, things: { cottage: 6 } }], ['collector', { ...bare, things: { collector: 6 } }], ['barn', { ...bare, things: { barn: 3 } }], ['beds', { ...bare, beds: 153 }], ['sprinkler', { ...bare, beds: 153, things: { sprinkler: 20 } }], ['small', { ...bare, small: 80 }]].map(([n, f]) => [n, 'areas_demo.html', f, 'north', [28, 27], 0.6]);
const TOWN = [['before', 'before.html', null, 'town', [32, 31]], ['square', 'areas_demo.html', null, 'town', [32, 31]], ['forge', 'areas_demo.html', null, 'town', [40, 38]]].flatMap(q => zooms.map(z => [...q, z]));
const CAVE = [['patch', 'world_demo.html', null, null, null], ['falls', 'areas_demo.html', null, 'falls', [31, 11]], ['digging', 'areas_demo.html', null, 'digging', [10, 15]], ['cave', 'areas_demo.html', null, 'door_cave1', [10, 9]], ['vault', 'areas_demo.html', null, 'door_cave2', [7, 13]]];
const MIRA = [['pad', 'home', [59, 75]], ['bridge', 'home', [84, 61]], ['road', 'road', [30, 54]], ['square', 'town', [32, 31]], ['falls', 'falls', [20, 28]], ['lake', 'lake', [32, 20]], ['wood', 'wood', [23, 22]], ['north', 'north', [22, 26]]].map(([n, id, at]) => [n, 'areas_demo.html', null, id, at]);
const WORLD = only.split(',').flatMap(w => zooms.map(z => [w, 'areas_demo.html', null, w === 'mira' ? 'town' : 'town_' + w, [32, 31], z, w]));
(async () => {
  const kill = setTimeout(() => { console.log('TIMEOUT'); process.exit(2); }, 700000), srv = http.createServer((q, r) => fs.readFile(q.url === '/before.html' ? process.env.BEFORE : path.join(__dirname, path.basename(q.url.split('?')[0])), (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': 'text/html' }); r.end(d); })); await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const b = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }), out = {};
  for (let r = 0; r < runs; r++) for (const [name, page, want, area, at, zoom = 1, world = 'mira'] of { area: AREA, wilds: WILD, things: THING, town: TOWN, caves: CAVE, worlds: WORLD, mira: MIRA }[what]) {
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true }), p = await c.newPage(); p.on('pageerror', e => console.log('ERROR', name, e.message)); await p.goto('http://127.0.0.1:' + srv.address().port + '/' + page);
    await p.waitForFunction(() => window.DEMO && OVERWORLD._world() && OVERWORLD._world().room.pics.r && !OVERWORLD._world().fadeDir, null, { timeout: 60000 });
    if (area) { const has = await p.evaluate(([area, at, zoom, want, fill, dress, world]) => { S.landZoom = zoom; if (world !== 'mira') (0, eval)('(' + dress + ')')(world); if (!at) { const { x, y } = MIRA_AREAS.seeded(area).start; at = [x, y]; } if (area !== 'home') OVERWORLD._goArea(area, ...at); let has = null; if (want) { const G = { OVERWORLD, LandBuild, BUILDINGS, MIRA_AREAS }; has = (0, eval)('(' + fill + ')')(G, want); OVERWORLD._goArea('road', 20, 14); OVERWORLD._goArea(area, ...at); } OVERWORLD._world().card = null; return has; }, [area, at, zoom, want, fill.toString(), dress.toString(), world]); if (!r && has) console.log(name, JSON.stringify(has)); }
    await p.waitForTimeout(4000); const cdp = await c.newCDPSession(p); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    for (const how of what === 'things' ? ['standing'] : ['standing', 'walking']) {
      const q = await p.evaluate(async how => {
        const paint = DEMO.paint, step = DEMO.step, slow = []; let work = 0, t0 = 0, mb = 0, n = 0, dir = 0, at = 0; const done = () => { DEMO.paint = paint; DEMO.step = step; };
        const start = performance.now(); DEMO.step = dt => { const now = performance.now(); if (how === 'walking' && now - at > 1500) { at = now; const k = [[195, 300], [300, 420], [195, 560], [90, 420]][dir++ % 4]; OVERWORLD.tap(...k, S); OVERWORLD.release(); const w = OVERWORLD._world(); w.dlg = null; } const a = performance.now(); step.call(DEMO, dt); t0 = performance.now() - a; if (now - start > 1500) { work += t0; n++; } };
        DEMO.paint = () => { const a = performance.now(); paint.call(DEMO); const ms = performance.now() - a; if (a - start > 1500) { work += ms; slow.push(ms + t0); mb = Math.max(mb, LandRig.bytes() / 1048576); } };
        await new Promise(r => setTimeout(r, 7500)); done(); slow.sort((a, b) => a - b); return { busy: work / 60, p95: slow[Math.floor(slow.length * 0.95)], mb, a: slow.reduce((a, b) => a + b, 0) / slow.length, fps: slow.length / 6 }; }, how);
      const key = [name, zoom, how].join(' '); (out[key] = out[key] || []).push(q);
    }
    await c.close();
  }
  for (const [k, l] of Object.entries(out)) { const m = f => mid(l.map(q => q[f])); console.log(k.padEnd(24), 'busy', m('busy').toFixed(1).padStart(5) + ' %   mean', m('a').toFixed(2), 'ms   95 %', m('p95').toFixed(1), 'ms  ', m('mb').toFixed(1), 'MB  ', m('fps').toFixed(0) + '/s', '  runs', l.map(q => q.busy.toFixed(1)).join(' ')); }
  await b.close(); srv.close(); clearTimeout(kill);
})().catch(e => { console.error(e); process.exit(1); });
