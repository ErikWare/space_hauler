#!/usr/bin/env node
// The same battles in the page, in the game's own frames and time, beside the numbers of run.js:
//   node tools/battle_sim/browser.js early,middle [pilot=managed] [runs=24] [pages=8]
// Needs game.html built (python3 build.py) and Playwright. Serves the folder itself on a free port; takes the battles done after 150 s, ends within 3 minutes.
const http = require('http'), fs = require('fs'), path = require('path'), { execFileSync } = require('child_process'), ROOT = path.join(__dirname, '..', '..');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright-core'), opt = Object.fromEntries(process.argv.slice(3).map(a => a.split('='))), runs = +(opt.runs || 24), pages = +(opt.pages || 8), pilot = opt.pilot || 'managed', names = (process.argv[2] || 'early').split(',');
setTimeout(() => { console.error('out of time'); process.exit(2); }, 175000).unref();
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.json': 'application/json' };
const server = http.createServer((q, a) => { const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0])); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { a.writeHead(404); return a.end(); } a.writeHead(200, { 'Content-Type': TYPE[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(a); });

const spread = v => { const n = v.length, m = v.reduce((a, b) => a + b, 0) / n; return { m, e: Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(1, n - 1) / n) }; };   // mean, and its standard error
const MEASURES = { won: r => +(r.end === 'won'), seconds: r => r.t, 'damage taken': r => r.taken[0] + r.taken[1] + r.taken[2], 'fuel used %': r => 100 * r.fuel, travelled: r => r.far };

server.listen(0, '127.0.0.1', async () => {
  const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'], executablePath: process.env.CHROME || undefined }), todo = names.flatMap(sc => Array.from({ length: runs }, (_, seed) => ({ sc, seed }))), got = Object.fromEntries(names.map(n => [n, []])), errors = [];
  const over = new Promise(r => setTimeout(r, 150000)); let frames = 0, slow = 0;
  await Promise.race([over, Promise.all(Array.from({ length: pages }, async (_, k) => {
    const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 })).newPage(); p.on('pageerror', e => errors.push(e.message)); await p.goto('http://127.0.0.1:' + server.address().port + '/game.html'); await p.waitForFunction('typeof ART !== "undefined" && ART.ready', null, { timeout: 60000 });
    for (const f of ['sectors', 'sites', 'spawns', 'scenarios', 'pilots', 'fight']) await p.addScriptTag({ path: path.join(__dirname, f + '.js') });
    await p.evaluate(() => { let run = null; const real = GAME.update; GAME.update = function (dt) { if (run) { run.frames = (run.frames || 0) + 1; if (dt >= 0.0499) run.slow = (run.slow || 0) + 1; } if (!run) return real.call(this, dt); FIGHT.before(run, dt); real.call(this, dt); FIGHT.after(run, dt); if (run.end) { const f = run.tell; const r = FIGHT.result(run); r.frames = run.frames; r.slow = run.slow || 0; run = null; f(r); } }; globalThis.PLAY = (sc, pilot, seed) => new Promise(ok => { const r = FIGHT.start(SCENARIOS[sc], pilot, seed); r.tell = ok; run = r; }); });
    for (let j; (j = todo.shift());) { const r = await p.evaluate(([sc, pl, seed]) => PLAY(sc, pl, seed), [j.sc, pilot, j.seed]).catch(() => null); if (!r) return; got[j.sc].push(r); frames += r.frames; slow += r.slow; }
  }))]);
  console.log(Object.values(got).reduce((n, v) => n + v.length, 0) + ' battles in the page, ' + (frames / Object.values(got).flat().reduce((v, r) => v + r.t, 0)).toFixed(0) + ' frames a second of game time, ' + (100 * slow / frames).toFixed(1) + '% of them at the longest step');
  await b.close(); const file = path.join(require('os').tmpdir(), 'battle_sim_' + process.pid + '.json');
  for (const sc of names) { if (!got[sc].length) { console.log(sc + ': none finished'); continue; } execFileSync('node', [path.join(__dirname, 'run.js'), sc, 'pilots=' + pilot, 'runs=200', 'json=' + file]); const sim = JSON.parse(fs.readFileSync(file))[0].runs; console.log(sc + ' / ' + pilot + '   page (' + got[sc].length + ')      simulator (200)   apart, in standard errors');
    for (const [k, f] of Object.entries(MEASURES)) { const x = spread(got[sc].map(f)), y = spread(sim.map(f)); console.log('  ' + k.padEnd(14), (x.m.toFixed(2) + ' ±' + x.e.toFixed(2)).padEnd(18), (y.m.toFixed(2) + ' ±' + y.e.toFixed(2)).padEnd(18), ((x.m - y.m) / (Math.hypot(x.e, y.e) || 1)).toFixed(1)); } }
  fs.unlinkSync(file); if (errors.length) console.log('errors:', [...new Set(errors)].slice(0, 5)); server.close(); process.exit(errors.length ? 1 : 0);
});
