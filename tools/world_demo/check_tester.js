// The tester view by real touch, 390x844: title, TESTER, a world, on one's feet within 5 s, a walk, a door, a talk, one tap back to the list; a new game and a full
// farm. Nothing of the browser's storage is touched, with a save there (new game) and without one (full farm). Then the store build: no entry, no address.
//   PLAYWRIGHT=<module> node tools/world_demo/check_tester.js [folder for pictures] [world ... | store]     0 = all well. Two worlds take about a minute.
const { play } = require('./touch.js'), fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '../..'), ALL = ['mira', 'vesper', 'cinder', 'dusk', 'sorn', 'selene'], [, , , ...only] = process.argv, SAVE = JSON.stringify(JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/saves/2026-12-29-65d78e1.json'))).save);
const PLAY = {}, FULL = {};
// Runs in the page before the game. Once, in the first page: the player's things. On a tester page every use of the storage is counted, reading too.
const before = save => {
  if (!sessionStorage.getItem('set')) { sessionStorage.setItem('set', '1'); if (save) for (const [k, v] of Object.entries({ space_hauler_save_1: save, space_hauler_saves_meta: '{"1":{"faction":"vex","credits":77}}', space_hauler_save: 'old, not to be moved', sh_thrustPower: '0.4', sh_tapFly: '0' })) localStorage.setItem(k, v); }
  if (!/tester|qa_land/.test(location.search)) return; window.touched = []; for (const f of ['getItem', 'setItem', 'removeItem', 'clear']) { const old = Storage.prototype[f]; Storage.prototype[f] = function (...a) { if (this === localStorage) touched.push(f + ' ' + a[0]); return old.apply(this, a); }; }
};
const kept = p => p.evaluate(() => JSON.stringify(Object.entries(localStorage).sort())), list = p => p.waitForSelector('#testerPage [data-world]', { timeout: 15000 });
// A tap on a row of the list, until the hero stands there; the seconds it took.
const pick = async (p, world, how) => {
  const t = Date.now(); await p.locator('[data-world="' + world + '"]').getByText(how === 'full' ? 'Full farm' : 'New game').tap(); await p.waitForURL(/qa_land/);
  await p.waitForFunction(() => typeof OVERWORLD !== 'undefined' && OVERWORLD._world() && there() && !OVERWORLD._world().fade, null, { timeout: 30000, polling: 20 }); return (Date.now() - t) / 1000;
};
for (const world of ALL) for (const how of ['new', 'full']) {
  const place = world + '-' + how; FULL[place] = how === 'full'; let was, secs, bad = [];
  const first = async p => {
    p.on('console', m => { if (m.type() === 'error') bad.push(m.text()); }); await p.locator('#titleTester').waitFor({ timeout: 20000 }); was = await kept(p); await p.locator('#titleTester').tap(); await list(p); if (process.argv[2] && place === 'mira-new') await p.screenshot({ path: path.join(process.argv[2], 'list.png') });
    secs = await pick(p, world, how);
  };
  const job = async g => {
    const { p, say } = g, get = (f, a) => p.evaluate(f, a), untouched = async when => { const l = await get(() => window.touched); say(l && !l.length, when + ': the storage was used: ' + l); say(await kept(p) === was, when + ': the storage is not as it was'); };
    console.log('  ' + place.padEnd(12) + secs.toFixed(1) + ' s to stand on ' + world); say(secs < 5, 'only on its feet after ' + secs + ' s'); say(await get(w => GAME.state.onPlanet && OVERWORLD._world().key === w, world), 'not on ' + world); await g.shot('landed');
    const farm = await get(() => { const { sv } = OVERWORLD._world(), own = Object.values(sv.areas).find(a => a.claimed) || {}; return { day: sv.day, house: sv.house, barn: sv.barn.length, crops: Object.keys(sv.crops).length, plots: Object.keys(sv.plots).length, money: GAME.state.credits, wood: sv.inv.wood | 0, stations: (own.stations || []).length, built: (own.built || []).map(q => q[0]).sort().join(), beds: Object.keys(own.beds || {}).length }; });
    if (how === 'full') say(farm.day === 12 && farm.house === 3 && farm.barn === 4 && farm.crops > 80 && farm.plots === 3 && farm.money >= 60000 && farm.wood >= 60 && farm.stations === 2 && ['barn', 'collector', 'cottage'].every(k => farm.built.includes(k)) && farm.beds > 0, 'not a full farm: ' + JSON.stringify(farm)); else say(farm.day === 1 && farm.house === 1 && !farm.barn && farm.crops === 3 && !farm.plots, 'not a new game: ' + JSON.stringify(farm));
    // a walk and a door
    const at = await get(() => { const { x, y } = OVERWORLD._world().player; return [x, y]; }), room = () => get(() => !!OVERWORLD._world().room.b), close = async () => { for (let i = 0; i < 4 && await g.asked(); i++) { const x = await get(() => { const r = OVERWORLD._rects().find(r => r.id === 'close'); return r && [(r.x + r.w / 2) * innerWidth / CONFIG.W, (r.y + r.h / 2) * innerHeight / CONFIG.H]; }); if (x) await g.tap(x); else await g.answer(await get(() => { const { choices } = OVERWORLD._world().dlg || {}; return choices ? choices.length - 1 : 0; })); await p.waitForTimeout(200); } };
    for (let i = 0; i < 4 && !await room(); i++) { await g.go('farmhouse', async () => await room() || await g.asked()); await close(); } say(await room(), 'the door of the house did not open'); await p.waitForFunction(() => there(), null, { timeout: 20000 }); say(await get(([x, y]) => Math.hypot(OVERWORLD._world().player.x - x, OVERWORLD._world().player.y - y) > 48, at), 'the hero did not walk'); await g.shot('inside');
    for (let i = 0; i < 3 && await room(); i++) { await g.go('door_out', async () => !await room()); await close(); } say(!await room(), 'no way out of the house'); await p.waitForFunction(() => there(), null, { timeout: 20000 });
    // a talk, with whoever is nearest
    const talks = () => get(() => { const { dlg, npcs } = OVERWORLD._world(); return !!dlg && npcs.some(n => n.name === dlg.name || n.def.name === dlg.name); });
    for (let i = 0; i < 5 && !await talks(); i++) { await close(); const id = await get(() => { const { npcs, player: q } = OVERWORLD._world(); return (npcs.filter(n => !n.in).sort((a, b) => Math.hypot(a.x - q.x, a.y - q.y) - Math.hypot(b.x - q.x, b.y - q.y))[0] || {}).id; }); if (!id) break; await g.go(id, talks); } say(await talks(), 'nobody to talk to'); await g.shot('talk'); await close();
    // the land of one's own, drawn with all that stands on it, its doors and ways in reach; the button back is looked for there
    if (how === 'full') {
      const lost = await get(() => { const w = OVERWORLD._world(), id = Object.keys(w.sv.areas).find(k => w.sv.areas[k].claimed), d = w.areas.L.areas[id]; OVERWORLD._goArea(id, ...Object.values(d.ways)[0].out); const q = OVERWORLD._world(), N = LandBuild.survey(q.tract, q.room.plan, q.sv.day), on = ([x, y]) => N.reach[y * d.w + x], barn = N.things.find(t => t.id === 'barn'); OVERWORLD._goArea(id, barn.door[0], barn.door[1] + 1); return [...Object.values(d.ways).filter(v => !on(v.out)).map(v => 'the way to ' + v.to), ...N.things.filter(t => (t.site != null || ['barn', 'cottage'].includes(t.id)) && !on(t.door)).map(t => t.id || t.piece)]; });
      say(!lost.length, 'out of reach on the land of one\'s own: ' + lost); await p.waitForFunction(() => there(), null, { timeout: 20000 }).catch(() => say(false, 'the land of one\'s own was not drawn')); await g.shot('own-land');
    }
    // saved, hidden, and a night: only ever in the page's own store
    say(await get(() => GAME.saveGame()), 'the tester run was not saved'); await get(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); delete document.hidden; OVERWORLD._newDay(OVERWORLD._world(), true); GAME.setThrustPower(0.7); GAME.toggleTapFly(); GAME.toggleTapFly(); }); await untouched('on the world');
    // on Mira up into the ship as well: the launch leads to the list, and the same choice starts fresh
    if (world === 'mira') { await get(() => { setTimeout(() => OVERWORLD.launch(GAME.state), 0); }); await p.waitForURL(u => !/qa_land/.test(u.href)); await list(p); await untouched('after the launch'); await pick(p, world, how); say(await get(() => OVERWORLD._world().sv.day) === (how === 'full' ? 12 : 1), 'the second time did not start fresh'); }
    // back by one tap
    const back = await get(() => { const r = OVERWORLD._rects().find(r => r.id === 'back'); return r && { w: r.w, h: r.h, clear: !OVERWORLD._rects().some(q => q !== r && q.x < r.x + r.w && q.x + q.w > r.x && q.y < r.y + r.h && q.y + q.h > r.y), at: [(r.x + r.w / 2) * innerWidth / CONFIG.W, (r.y + r.h / 2) * innerHeight / CONFIG.H] }; });
    if (say(back, 'no button back')) { say(back.clear && back.w >= 44 && back.h >= 44, 'the button back is small or in the way: ' + JSON.stringify(back)); await g.tap(back.at); await list(p).catch(() => say(false, 'one tap did not lead back to the list')); await untouched('back at the list'); }
    await p.getByText('BACK').last().tap(); await p.waitForURL(u => !/tester/.test(u.href)); await p.locator('#titleTester').waitFor({ timeout: 15000 }); say(how === 'full' ? await p.locator('#titleLoad').isDisabled() : true, 'the title offers a save that is not the player\'s'); say(await kept(p) === was, 'the title changed the storage'); say(!bad.length, 'console errors: ' + bad.slice(0, 3).join(' | '));
  };
  PLAY[place] = job; PLAY[place].first = first;
}
const pages = only.filter(k => k !== 'store'), names = only.length && !pages.length ? [] : (pages.length ? pages : ALL).flatMap(w => [w + '-new', w + '-full']);
if (names.length) play(PLAY, place => ['game.html?v=check', before, FULL[place] ? '' : SAVE, PLAY[place].first], names, 5).catch(e => { console.error(e); process.exit(1); }); else store();

// Built aside, so game.html stays as it is.
async function store() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'store-')), fails = [], say = (c, m) => { if (!c) fails.push(m); }, make = (name, on) => { const f = path.join(dir, name); execFileSync('python3', ['-c', 'import sys, build; build.OUT = sys.argv[1]; build.build(store=sys.argv[2] == "1")', f, on ? '1' : '0'], { cwd: ROOT, stdio: 'ignore' }); return fs.readFileSync(f, 'utf8'); };
  const shop = make('store.html', true), test = make('test.html', false); say(!/tester|qa_land/i.test(shop), 'the store build still says ' + (shop.match(/.{30}(tester|qa_land).{30}/i) || [])[0]); say(/titleTester/.test(test) && test === fs.readFileSync(path.join(ROOT, 'game.html'), 'utf8'), 'game.html is not the build with the tester view');
  const { chromium } = require(process.env.PLAYWRIGHT || 'playwright'), b = await chromium.launch({ executablePath: process.env.CHROME || undefined }), p = await b.newPage(), kill = setTimeout(() => { console.log('TIMEOUT'); process.exit(2); }, 60000);
  await p.route('http://game.test/**', r => r.request().url().includes('/game.html') ? r.fulfill({ contentType: 'text/html', body: shop }) : r.fulfill({ status: 404, body: '' })); p.on('pageerror', e => fails.push(e.message));
  for (const q of ['', '?tester', '?tester&qa_land=mira&farm=full', '?qa_land=mira']) { await p.goto('http://game.test/game.html' + q); await p.waitForTimeout(1500); say(await p.evaluate(() => GAME.state.titleOpen && !GAME.state.onPlanet && !OVERWORLD._world() && !document.getElementById('testerPage') && !/tester/i.test(document.body.innerText) && document.getElementById('titleNew').offsetHeight > 0), 'a store build opened something else than the title at "' + q + '"'); }
  await b.close(); clearTimeout(kill); console.log(fails.length ? fails.map(f => 'FAIL  ' + f).join('\n') : 'store build: no entry, no address'); process.exit(fails.length ? 1 : 0);
}
