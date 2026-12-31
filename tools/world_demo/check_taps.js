// What a finger beside, beyond or on something large means, in the pictures as they are: PLAYWRIGHT=<module> node tools/world_demo/check_taps.js [world ...]
// 0 = all green. Round every landmark and every house of every area a finger is set down at spots 24 px apart. Where nothing of it is drawn within a finger's width it
// must not mean it; on it, it means it, or what stands before it. Then two walks by finger: under Sorn's Windgate past its stones, on Dusk past Oskar's roof.
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright'), http = require('http'), fs = require('fs'), path = require('path'), only = process.argv.slice(2), fails = [], say = (c, m) => { if (!c) fails.push(m); };
const page = fs.readFileSync(path.join(__dirname, 'areas_demo.html')), srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(page); });
(async () => {
  const kill = setTimeout(() => { console.log('TIMEOUT', fails); process.exit(2); }, 170000); await new Promise(r => srv.listen(0, '127.0.0.1', r)); const b = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
  const there = p => p.waitForFunction(() => { const w = window.OVERWORLD && OVERWORLD._world(); return w && w.room.pics.r && !w.fadeDir; }, null, { timeout: 60000 });
  for (const key of only.length ? only : ['mira', 'cinder', 'sorn', 'dusk', 'vesper', 'selene']) {
    const p = await b.newPage({ viewport: { width: 390, height: 844 } }); p.on('pageerror', e => fails.push(key + ': ' + e.message)); await p.goto('http://127.0.0.1:' + srv.address().port + '/?world=' + key); await there(p); const sum = { things: 0, off: 0, on: 0, box: 0, under: 0 };
    for (const area of await p.evaluate(k => Object.keys(LandAreas.WORLDS[k].areas), key)) {
      await p.evaluate(([k, a]) => { const q = Object.values(LandAreas.WORLDS[k].areas[a].ways)[0]; OVERWORLD._goArea(a, ...(q ? q.out : [5, 5])); }, [key, area]); await p.waitForTimeout(700); await there(p);
      const got = await p.evaluate(() => {
        const w = OVERWORLD._world(), q = w.room, { plan } = q, { view } = plan, me = w.player, T = 48, out = { things: 0, off: 0, on: 0, box: 0, bad: [] }, was = [me.x, me.y], round = [[0, 0], [7, 0], [-7, 0], [0, 7], [0, -7], [17, 0], [-17, 0], [0, 17], [0, -17], [13, 13], [-13, 13], [13, -13], [-13, -13]];
        const pick = (X, Y) => { const g = plan.spot(X, Y); return OVERWORLD._pick(w, g.x + q.x, g.y + q.y, { x: X + q.x, y: Y + q.y }); };
        for (const e of w.E) {
          if (!e.box || e.box.high < 1.5 || !(e.kind === 'landmark' || e.kind === 'bldg' && e.use)) continue; const t = [...plan.things, ...plan.placed.values()].find(t => t.box === e.box); if (!t) { out.bad.push(e.id + ' stands nowhere'); continue; } out.things++;
          const pic = BldgRig.picture(LandPieces.modelOf(t.id, t.many, w.key), 1, LandRig.VIEWS[t.q]), g = pic.day.getContext('2d'), all = g.getImageData(0, 0, pic.day.width, pic.day.height).data, o = view.to(t.at.x, t.at.y, t.box.lift), alpha = (X, Y) => { const u = Math.floor((X - o.x - pic.box.x) * pic.day.width / pic.box.w), v = Math.floor((Y - o.y - pic.box.y) * pic.day.height / pic.box.h); return u < 0 || v < 0 || u >= pic.day.width || v >= pic.day.height ? 0 : all[(v * pic.day.width + u) * 4 + 3]; };
          const c = [[e.box.x0, e.box.y0], [e.box.x1, e.box.y0], [e.box.x0, e.box.y1], [e.box.x1, e.box.y1]].flatMap(([x, y]) => [0, e.box.high].map(h => view.to(x, y, (e.box.lift || 0) + h))), xs = c.map(p => p.x), ys = c.map(p => p.y); me.x = was[0]; me.y = was[1];
          for (let Y = Math.min(...ys); Y < Math.max(...ys); Y += 24) for (let X = Math.min(...xs); X < Math.max(...xs); X += 24) { const drawn = round.map(([a, b]) => alpha(X + a, Y + b)), it = pick(X, Y) === e; if (drawn.every(v => v < 20)) { out.off++; if (it) out.bad.push(e.id + ' is meant beside it at ' + [X, Y].map(Math.round)); } if (drawn.every(v => v > 200)) { out.on++; if (it) out.box++; } }
          if (!e.open) continue; me.x = (e.tx + 0.5) * T; me.y = (e.ty + 0.5) * T; let n = 0;   // standing under what one walks through: whatever land is seen through it or over it is walked to
          for (let y = e.ty - 14; y < e.ty - 1; y++) for (let x = e.tx - 6; x < e.tx + 14; x++) { if (x < 0 || y < 0 || x >= plan.w || y >= plan.h || w.solid[y * plan.w + x]) continue; const s = plan.see((x + 0.5) * T, (y + 0.5) * T), f = view.to((e.tx + 0.5) * T, (e.ty + 1) * T, t.box.lift); if (f.y - s.y < 2 * BldgRig.UNIT * view.up[1]) continue; n++; if (pick(s.x, s.y) === e) out.bad.push(e.id + ' holds back a walk to ' + [x, y]); } out.under = (out.under || 0) + n;
        } me.x = was[0]; me.y = was[1]; return out; });
      for (const k in sum) sum[k] += got[k] || 0; got.bad.slice(0, 3).forEach(m => fails.push(key + ' ' + area + ': ' + m)); 
    }
    console.log(key + ': ' + sum.things + ' large things, ' + sum.off + ' spots beside them, ' + sum.on + ' on them, ' + sum.box + ' of those mean them, ' + sum.under + ' walks from under an arch'); say(sum.box > sum.on * 0.6, key + ': a finger on something large does not mean it'); 
    // the two walks that went wrong, by a real tap
    for (const [area, id, from] of { sorn: [['flats', 'lm_sorn_arch', [33, 34]]], dusk: [['home', 'h3', [109, 84]]] }[key] || []) {
      await p.evaluate(([a, q]) => OVERWORLD._goArea(a, ...q), [area, from]); await p.waitForTimeout(900); await there(p); await p.waitForTimeout(900); const { to, at } = await p.evaluate(id => {   // the farthest land on the screen for which the box alone would have meant the thing itself
        const w = OVERWORLD._world(), c = OVERWORLD._cam(), e = w.byId[id], { r, plan } = { ...w.room, ...w.room.pics }, { paints } = r, { open } = e, me = w.player, tile = v => Math.floor(v / 48); w.card = null; const seen = []; r.paints = () => true; e.open = null;
        for (let Y = 170; Y < 640; Y += 10) for (let X = 30; X < 320; X += 10) { const g = OVERWORLD._spot(X * CONFIG.W / innerWidth, Y * CONFIG.H / innerHeight), x = tile(g.x), y = tile(g.y); if (y > e.ty || w.solid[y * plan.w + x] !== 0 || OVERWORLD._pick(w, g.x, g.y) !== e) continue; const way = OVERWORLD._findPath(w, tile(me.x), tile(me.y), x, y), end = way && way[way.length - 1]; if (end && tile(end.x) === x && tile(end.y) === y) seen.push([Math.hypot(x - e.tx, y - e.ty), [x, y], [X, Y], g]); }
        r.paints = paints; e.open = open; const free = seen.filter(q => OVERWORLD._pick(w, q[3].x, q[3].y) !== e).sort((a, b) => b[0] - a[0])[0]; return free ? { to: free[1], at: free[2] } : {}; }, id);
      if (!to) { say(false, key + ': no land beyond ' + id); continue; }
      await p.mouse.click(...at); await p.waitForTimeout(600); await p.waitForFunction(() => !OVERWORLD._world().player.path, null, { timeout: 15000 }).catch(() => 0); const end = await p.evaluate(() => { const { player: q, dlg, room } = OVERWORLD._world(); return [q.x / 48 - 0.5, q.y / 48 - 0.5, !!dlg || !!room.b]; }); say(!end[2] && Math.hypot(end[0] - to[0], end[1] - to[1]) < 1.6, key + ': a tap past ' + id + ' at ' + at.map(Math.round) + ' led to ' + end); console.log(key + ': past ' + id + ' to ' + end.slice(0, 2).map(v => v.toFixed(1)));
    } await p.close();
  }
  await b.close(); srv.close(); clearTimeout(kill); console.log(fails.length ? fails.map(f => 'FAIL  ' + f).join('\n') + '\nTAPS TEST FAILED' : 'TAPS TEST ALL GREEN'); process.exitCode = fails.length ? 1 : 0;
})().catch(e => { console.error(e); process.exit(1); });
