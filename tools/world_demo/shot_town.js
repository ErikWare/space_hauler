// Pictures of the town of a world at the phone's size: CHROME=<path> PLAYWRIGHT=<module> node tools/world_demo/shot_town.js <folder> <world> [x,y,zoom ...]
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright'), path = require('path'), fs = require('fs'), town = require('./world_town.js'), [, , out, world, ...at] = process.argv;
(async () => {
  const kill = setTimeout(() => { console.log('TIMEOUT'); process.exit(2); }, 100000), b = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 }); fs.mkdirSync(out, { recursive: true });
  p.on('pageerror', e => console.log('ERROR', e.message)); await p.goto('file://' + path.join(__dirname, 'areas_demo.html')); await p.waitForFunction(() => window.DEMO && OVERWORLD._world() && OVERWORLD._world().room.pics.r && !OVERWORLD._world().fadeDir, null, { timeout: 60000 });
  for (const spot of at.length ? at : ['32,27,0.6', '46,29,0.6']) {
    const [x, y, zoom] = spot.split(',').map(Number); await p.evaluate(([make, world, x, y, zoom]) => { S.landZoom = zoom; const id = world === 'mira' ? 'town' : (0, eval)('(' + make + ')')(world); OVERWORLD._goArea(id, x, y); OVERWORLD._world().card = null; }, [town.toString(), world, x, y, zoom]); await p.waitForTimeout(6000);
    const f = path.join(out, world + '_town_' + spot.replace(/,/g, '_') + '.png'); await p.screenshot({ path: f }); console.log(f);
  }
  await b.close(); clearTimeout(kill);
})().catch(e => { console.error(e); process.exit(1); });
