// The trees of each world as pictures, and once what 40 of them cost a frame:  CHROME=<path> PLAYWRIGHT=<module> node tools/orchard_demo/shoot.js <folder> [world ...] [cost]
// <world>_sheet.png: the three kinds in five states beside two trees of the land and the hero; <world>_orchard.png: the orchard on a phone, 390 by 844. Build the page first (build_demo.py).
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright'), http = require('http'), fs = require('fs'), path = require('path'), [, , out, ...args] = process.argv, cost = args.includes('cost'), named = args.filter(a => a !== 'cost'), worlds = named.length || cost ? named : ['mira', 'dusk', 'cinder', 'sorn', 'vesper', 'selene'];
(async () => {
  const kill = setTimeout(() => { console.log('TIMEOUT'); process.exit(2); }, 110000), srv = http.createServer((q, r) => fs.readFile(path.join(__dirname, 'orchard_demo.html'), (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': 'text/html' }); r.end(d); })); await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const b = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }), ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 }), p = await ctx.newPage(); let bad = 0; p.on('pageerror', e => { bad++; console.log('ERROR', e.message); }); fs.mkdirSync(out, { recursive: true });
  const open = async w => { await p.goto('http://127.0.0.1:' + srv.address().port + '/?world=' + w); await p.waitForFunction(() => window.DEMO && OVERWORLD._world() && OVERWORLD._world().room.pics.r, null, { timeout: 60000 }); await p.waitForTimeout(1500); };
  for (const w of worlds) {
    await open(w); await p.evaluate(() => { document.querySelector('nav').style.display = 'none'; DEMO.at({ x: 18, y: 24, turn: 0.8 }); }); await p.waitForFunction(() => OVERWORLD._world().room.pics.r, null, { timeout: 30000 }); await p.waitForTimeout(1500); await p.screenshot({ path: path.join(out, w + '_orchard.png') });
    const url = await p.evaluate(w => {
      const Z = 1.5, V = HallView.turned, T = 48, c = document.createElement('canvas'), g = c.getContext('2d'), W = 1180, kinds = ROWS.map(use => ORCHARD.TREES.find(t => t.world === w && t.use === use)).filter(Boolean); c.width = W * Z; c.height = (kinds.length * 236 + 20) * Z; g.setTransform(Z, 0, 0, Z, 0, 0); g.fillStyle = '#' + LandRig.GROUNDS[w].grass[0].toString(16).padStart(6, '0'); g.fillRect(0, 0, W, 900);
      const hero = CharRig.LOOKS && OVERWORLD._world().player; kinds.forEach((t, j) => { const y = j * 236 + 180; [...OrchardRig.STATES.map(s => OrchardRig.pieceOf(t.id, s)), WILD[w][j % 2]].forEach((id, i) => { const x = 110 + i * 190, pic = LandRig.picture(id, 0, 0, w, Z); g.fillStyle = 'rgba(90,60,45,.5)'; g.beginPath(); for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const q = V.to(u * T, v * T); g.lineTo(x + q.x, y + q.y); } if (i < 5) g.fill(); pic.drawShade(g, x, y); pic.draw(g, x, y); g.fillStyle = 'rgba(30,40,80,.6)'; g.fillRect(x + 66, y - 59, 5, 59); }); g.fillStyle = '#fff'; g.font = '14px sans-serif'; g.fillText(t.name + ' · ' + t.use, 12, j * 236 + 24); });
      return c.toDataURL('image/png');
    }, w);
    fs.writeFileSync(path.join(out, w + '_sheet.png'), Buffer.from(url.split(',')[1], 'base64')); console.log(path.join(out, w + '_sheet.png'));
  }
  // A picture of the orchard against the same ground without a tree, in turns, at 4 times slower; standing in its middle, every square painted.
  if (cost) {
    await open('mira'); const cdp = await ctx.newCDPSession(p); const at = { x: 14, y: 25, turn: 0.8 }, res = { bare: [], trees: [] };
    for (const k of ['bare', 'trees', 'bare', 'trees']) { await p.evaluate(([k, at]) => { DEMO.held = false; k === 'bare' ? DEMO.bare(at) : DEMO.at(at); }, [k, at]); await p.waitForFunction(() => OVERWORLD._world().room.pics.r, null, { timeout: 30000 }); await p.waitForTimeout(1500); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 }); res[k].push(await p.evaluate(() => { DEMO.held = true; const l = []; for (let i = 0; i < 200; i++) { input.ax = Math.sin(i / 25); DEMO.step(1 / 60); const t = performance.now(); DEMO.paint(); l.push(performance.now() - t); } input.ax = 0; l.sort((a, b) => a - b); return { mid: +l[100].toFixed(2), slow: +l[190].toFixed(2), MB: Math.round(LandRig.bytes() / 1048576) }; })); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 }); }
    console.log(JSON.stringify(res));
  }
  await b.close(); srv.close(); clearTimeout(kill); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
