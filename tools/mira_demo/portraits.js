// Close pictures of the residents' models, for the talk card: node tools/mira_demo/portraits.js [out folder] [keys, or all locals]
// Writes <key>.png, 864 x 1152 in 160 colours, as sprites/intro/ holds them. Needs mira_demo.html (build_demo.py), Playwright and ImageMagick.
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process'), { chromium } = require(process.env.PLAYWRIGHT || 'playwright-core');
const out = path.resolve(process.argv[2] || path.join(__dirname, '../../sprites/intro')), keys = (process.argv[3] || '').split(',').filter(Boolean);
setTimeout(() => { console.error('out of time'); process.exit(2); }, 170000).unref();
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] }), p = await b.newPage(); p.on('pageerror', e => console.log('ERROR', e.message));
  await p.goto('file://' + path.join(__dirname, 'mira_demo.html')); await p.evaluate(() => { DEMO.held = true; });
  for (const key of keys.length ? keys : await p.evaluate(() => RESIDENT_TABLE.filter(r => r.role === 'local').map(r => r.key))) {
    const url = await p.evaluate(key => {
      const R = RESIDENTS[key], W = 864, H = 1152, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), sum = [...key].reduce((n, l) => n + l.charCodeAt(0), 0), left = sum % 2;
      g.fillStyle = '#2c2430'; g.fillRect(0, 0, W, H); if (left) { g.translate(W, 0); g.scale(-1, 1); } const x = 120 + sum % 5 * 60; g.fillStyle = R.color; g.globalAlpha = 0.85; g.beginPath(); g.moveTo(-10, 210 - x * 0.4); g.lineTo(-10, -10); g.lineTo(210, -10); g.lineTo(W + 10, 700); g.lineTo(W + 10, 910 - x * 0.2); g.fill(); g.globalAlpha = 1; g.fillStyle = 'rgba(12,8,14,.7)'; g.fillRect(x, 0, 4, H); g.setTransform(1, 0, 0, 1, 0, 0);
      const h = CharRig.LOOKS[R.look].build === 'slim' ? 1800 : 1560, m = CharRig.create(CharRig.LOOKS[R.look], { height: h, detail: 1.4, view: 0.1 }); m.setHeading(Math.PI / 2 + (left ? 0.38 : -0.38)); for (let i = 0; i < 90; i++) m.advance(1 / 30, 0, 0); CharRig.render([m], 1);
      m.draw(g, W / 2, 610 + m.F.J.head[1] * m.unit); const fade = g.createLinearGradient(0, 820, 0, H); fade.addColorStop(0, 'rgba(26,12,28,0)'); fade.addColorStop(1, 'rgba(26,12,28,.78)'); g.fillStyle = fade; g.fillRect(0, 0, W, H); m.dispose && m.dispose(); CharRig.keep([]);
      return c.toDataURL('image/png');
    }, key);
    const file = path.join(out, key + '.png'); fs.writeFileSync(file, Buffer.from(url.split(',')[1], 'base64')); execFileSync('magick', [file, '-dither', 'None', '-colors', '160', 'PNG8:' + file]); console.log(file, fs.statSync(file).size >> 10, 'KB');
  }
  await b.close(); process.exit(0);
})();
