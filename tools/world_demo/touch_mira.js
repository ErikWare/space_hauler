// Mira played in the game itself with real taps on a phone's screen, from the title: LOAD GAME, the slot, LAND.
//   PLAYWRIGHT=<module> node tools/world_demo/touch_mira.js [folder for pictures] [act ...]     0 = all finished. An act takes about a minute.
// Every act starts from a save of tests/saves. What only takes patience is given, and said so here: a walk to Mira through space (the ship is put
// beside it), days that pass, and what a purchase costs.
const { play } = require('./touch.js'), CAVES = require('./touch_caves.js'), fs = require('fs'), path = require('path');
const NEW = '2026-12-30-69ae39e', HALF = '2026-09-09-d9f9b92', FULL = '2026-12-29-65d78e1', saveOf = f => JSON.parse(fs.readFileSync(path.join(__dirname, '../../tests/saves', f + '.json'))).save;
const land = async (p, name = 'Mira') => {
  await p.evaluate(name => { const s = GAME.state, m = s.planets.find(q => q.name === name); s.docked = false; s.x = m.x + m.r * 1.6; s.y = m.y; s.vx = s.vy = 0; }, name); await p.waitForFunction(key => GAME.state.nearLandKey === key && GAME.landButton(), name.toLowerCase(), { timeout: 15000 }); await p.waitForTimeout(500);
  const at = await p.evaluate(() => { const b = GAME.landButton(), F = document.getElementById('game').getBoundingClientRect(); return [F.x + (b.x + b.w / 2) * F.width / CONFIG.W, F.y + (b.y + b.h / 2) * F.height / CONFIG.H]; }); await p.touchscreen.tap(...at); await p.waitForFunction(() => GAME.state.onPlanet, null, { timeout: 8000 });
};
const first = name => async p => { await p.locator('#titleLoad').tap({ timeout: 20000 }); await p.locator('[data-slot="1"]').tap(); await p.waitForTimeout(400); const skip = p.getByText('SKIP', { exact: true }); if (await skip.isVisible()) await skip.tap(); await land(p, name); };
const button = async (g, want) => { const at = await g.p.evaluate(want => { const r = OVERWORLD._rects().filter(r => Object.keys(want).every(k => r[k] === want[k])).pop(); return r && [(r.x + r.w / 2) * innerWidth / CONFIG.W, (r.y + r.h / 2) * innerHeight / CONFIG.H]; }, want); if (!g.say(at, 'no button ' + JSON.stringify(want))) return; await g.tap(at); await g.p.waitForTimeout(300); };
const get = (g, f, a) => g.p.evaluate(f, a);
// To somebody or something; a list, a house or a stall that opens because a tap on the way met it is closed, or left, again.
const to = async (g, id, done) => { for (let i = 0; i < 9; i++) { if (await g.go(id, async () => await g.asked() || await inRoom(g) || await done())) { if (await done()) return true; await away(g); } else await g.p.waitForTimeout(3000); } return done(); };
const away = async g => { if (await g.asked()) await close(g); if (await inRoom(g)) await out(g); };
const close = async g => { if (await g.p.evaluate(() => OVERWORLD._rects().some(r => r.id === 'close'))) await button(g, { id: 'close' }); else await g.answer(await g.p.evaluate(() => { const { choices } = OVERWORLD._world().dlg || {}; return choices ? choices.length - 1 : 0; })); };
// On foot from one area into the next, through every way between.
const walk = async (g, id) => { for (let i = 0; i < 9; i++) {
  const here = await g.area(); if (here === id) break; const q = await get(g, id => { const { L } = topAreas(), here = OVERWORLD._world().room.area, from = { [here]: null }, todo = [here]; for (const a of todo) for (const k in L.areas[a].ways) { const { to } = L.areas[a].ways[k]; if (!(to in from) && L.areas[to]) { from[to] = [a, k]; todo.push(to); } } let at = id; while (from[at] && from[at][0] !== here) at = from[at][0]; const { at: [x0, y0, x1, y1], to } = L.areas[here].ways[from[at][1]]; return { at: [(x0 + x1) >> 1, (y0 + y1) >> 1], to }; }, id);
  for (let k = 0; k < 12 && await g.area() === here; k++) { await g.go(q.at, async () => await g.area() !== here || await g.asked()); await away(g); await g.p.waitForFunction(here => OVERWORLD._world().room.area !== here, here, { timeout: 4000 }).catch(() => 0); } if (!g.say(await g.area() === q.to, 'did not get from ' + here + ' to ' + q.to)) return; await g.calm();
} };
const rich = g => get(g, () => { const s = GAME.state, { sv } = OVERWORLD._world(); s.credits = 60000; Object.assign(sv.inv, { wood: 60, stone: 60, ore: 20, crystal: 20 }); });
const inRoom = g => get(g, () => !!OVERWORLD._world().room.b), thing = (g, act) => get(g, act => (OVERWORLD._world().E.find(e => e.kind === 'thing' && e.act === act) || {}).id, act), come = async g => { await g.p.waitForFunction(() => there() && !OVERWORLD._world().fade, null, { timeout: 20000 }); await g.calm(); };
const into = async (g, id) => { g.say(await to(g, id, () => inRoom(g)), 'no way into ' + id); await come(g); }, out = async g => { g.say(await g.go('door_out', async () => !await inRoom(g)), 'no way out'); await come(g); };
// One bed after another with the tool in hand, until every one of them is as `done` wants it.
const beds = async (g, tool, list, done) => { await button(g, { id: 'tool', tool }); for (const [x, y] of list) { const ok = () => g.p.evaluate(([x, y, f]) => { const { sv, plan } = OVERWORLD._world(), i = y * plan.size[0] + x; return new Function('sv', 'i', 'return ' + f)(sv, i); }, [x, y, done]); g.say(await g.go([x, y], ok) && await ok(), tool + ' did nothing at ' + [x, y]); } };

// Three free beds nearest to a tile: dug, sown, watered, and what is ripe in them brought in.
const plough = async (g, near) => {
  await g.shot('landed'); const free = await get(g, ([X, Y]) => { const w = OVERWORLD._world(), [W] = w.plan.size, out = []; for (let i = 0; i < w.farmable.length; i++) if (w.farmable[i] && !w.solid[i] && !w.sv.tilled.includes(i)) out.push([i % W, (i / W) | 0]); return out.sort((a, b) => Math.hypot(a[0] - X, a[1] - Y) - Math.hypot(b[0] - X, b[1] - Y)).slice(0, 3); }, near);
  await beds(g, 'hoe', free, 'sv.tilled.includes(i)'); await beds(g, 'seeds', free, '!!sv.crops[i]'); await beds(g, 'can', free, '(sv.crops[i] || {}).wet > 0'); await g.shot('watered'); await button(g, { id: 'tool', tool: 'hand' });
  await get(g, () => { const { sv } = OVERWORLD._world(); for (const k in sv.crops) Object.assign(sv.crops[k], { prog: 9, wet: 1 }); }); const had = await get(g, () => OVERWORLD._world().sv.stats.crops | 0); for (const b of free) await g.go(b, () => g.p.evaluate(([x, y]) => { const w = OVERWORLD._world(); return !w.sv.crops[y * w.plan.size[0] + x]; }, b)); g.say(await get(g, () => Object.keys(OVERWORLD._world().sv.inv).length) > 0, 'nothing harvested'); await g.shot('harvest');
};
// A night in one's own bed, up into space and down again: nothing is lost.
const night = async (g, name) => {
  const day = () => get(g, () => OVERWORLD._world().sv.day), was = await day(); await get(g, () => { OVERWORLD._world().sv.time = 20.4; }); await into(g, 'farmhouse'); await g.shot('room'); g.say(await g.go(await thing(g, 'rest'), g.asked), 'no bed'); await g.shot('bed'); await g.answer(0); await g.p.waitForFunction(d => OVERWORLD._world().sv.day > d && there(), was, { timeout: 15000 }); await g.p.waitForTimeout(1200); await g.shot('morning');
  if (await inRoom(g)) await out(g); await g.shot('outside'); const kept = await get(g, () => { const { sv } = OVERWORLD._world(); return JSON.stringify([sv.day, sv.house, sv.crops, sv.gone, sv.inv, sv.quests, sv.flags, sv.tilled]); });
  g.say(await to(g, 'ship', () => get(g, () => !!(OVERWORLD._world().dlg || {}).ship)), 'the ship was not reached'); await g.shot('ship'); await button(g, { mode: 'launch' }); await g.p.waitForFunction(() => !GAME.state.onPlanet, null, { timeout: 10000 }); await g.p.waitForTimeout(800); await g.shot('space'); await land(g.p, name); await g.p.waitForFunction(() => there(), null, { timeout: 20000 }); await g.calm();
  g.say(await get(g, () => { const { sv } = OVERWORLD._world(); return JSON.stringify([sv.day, sv.house, sv.crops, sv.gone, sv.inv, sv.quests, sv.flags, sv.tilled]); }) === kept, 'the land is not as it was left'); await g.shot('again');
};
// One of the jobs on the board of the Town Hall, whose room one is in: what it asks for is given.
const board = async g => {
  const open = async () => g.say(await g.go(await thing(g, 'read'), g.asked), 'no board'); await open(); await g.shot('board'); await close(g); await get(g, () => { const { sv } = OVERWORLD._world(); for (const o of sv.orders) sv.inv[o.k] = Math.max(sv.inv[o.k] | 0, o.n); }); const was = await get(g, () => GAME.state.credits); await open(); await button(g, { id: 'tab', tab: 'orders' }); await button(g, { mode: 'deliver' }); await g.shot('paid'); g.say(await get(g, () => GAME.state.credits) > was, 'the job did not pay'); await close(g);
};
// Land for sale, id: its deed, a power station, a thing of the farm; and by the way `out` into the wilds behind it.
const claim = async (g, id, name, out) => {
  await rich(g); await walk(g, id); await g.shot(id); await get(g, id => { const w = OVERWORLD._world(), m = topAreas().maps[id]; m.seen.fill(1); w.seenN = m.seenN = m.seen.length; }, id);
  const sign = await get(g, () => OVERWORLD._world().E.find(e => e.deed).id); g.say(await to(g, sign, async () => await get(g, () => (OVERWORLD._world().dlg || {}).name) === name + ' · for sale'), 'the sign was not reached'); await g.shot('sign'); await g.answer(0); g.say(await get(g, id => !!OVERWORLD._world().sv.areas[id].claimed, id), 'the deed was not bought'); await g.shot('mine');
  const { x, y } = await get(g, () => { const w = OVERWORLD._world(); return w.tract.def.sites.map((q, n) => ({ n, x: q.at[0], y: q.at[1] })).find(q => q.n === 2); }); const rubble = () => get(g, () => { const w = OVERWORLD._world(), q = w.tract.bare.sites[2], l = w.E.filter(e => e.kind === 'node' && !w.sv.gone[e.id] && e.tx >= q.x0 - 1 && e.tx <= q.x1 && e.ty >= q.y0 - 1 && e.ty <= q.y1); return l.length && l.map(e => e.id).find(id => reach(w.byId[id])); });
  for (let n = 0; n < 30; n++) { const id = await rubble(); if (!id) break; if (!await g.go(id, () => g.p.evaluate(id => { const w = OVERWORLD._world(); return !w.byId[id] || !!w.sv.gone[id]; }, id))) break; } await g.shot('cleared');
  await button(g, { text: 'Build' }); await g.shot('build'); const pick = async (tab, i) => { const tabs = await get(g, () => OVERWORLD._rects().filter(r => r.text && r.h === 44).map(r => r.text)); await button(g, { text: tabs.find(t => t === tab) || tab }); await get(g, i => { window._row = OVERWORLD._rects().filter(r => !r.text && r.run && !r.id && r.h > 30 && r.w > 300)[i]; }, i); const at = await get(g, () => { const r = window._row; return [(r.x + r.w / 2) * innerWidth / CONFIG.W, (r.y + r.h / 2) * innerHeight / CONFIG.H]; }); await g.tap(at); await g.p.waitForTimeout(500); };
  await pick('Power', 2); await g.shot('station'); await button(g, { text: 'Place' }); await pick('Farm', 0); const built = () => get(g, id => { const { stations = [], built = [] } = OVERWORLD._world().sv.areas[id]; return [stations.length, built.length].join(); }, id);
  for (const at of [[195, 330], [150, 260], [250, 380], [120, 420], [300, 300]]) { await g.tap(at); await g.p.waitForTimeout(300); await button(g, { text: 'Place' }); if (await built() !== '1,0') break; } g.say(await built() === '1,1', 'a station and a thing were to be built: ' + await built()); await g.shot('built'); await button(g, { text: 'Done' }); await g.shot('done');
  await g.go(out, async () => await g.area() === 'wild_0_0'); g.say(await g.area() === 'wild_0_0', 'did not come into the wilds'); await g.calm(); await g.shot('wild');
};

const PLAY = {
  farm: g => plough(g, [59, 72]),   // a farm day
  async quest(g) {   // the first of Mira's three
    const mara = async () => { g.say(await to(g, 'mara', () => g.p.evaluate(() => { const { dlg } = OVERWORLD._world(); return !!dlg && dlg.name === 'Mara'; })), 'Mara was not reached'); await g.shot('mara'); await g.answer(0); }; await mara(); await mara(); g.say(await get(g, () => OVERWORLD._world().sv.quests.q_carrots) === 2, 'the quest is not done: ' + await get(g, () => JSON.stringify(OVERWORLD._world().sv.quests)));
  },
  sleep: g => night(g, 'Mira'),   // a night in one's own bed, up into space and down again: nothing is lost
  async job(g) { await walk(g, 'town'); await g.shot('town'); await into(g, 'hall'); await g.shot('hall'); await board(g); await out(g); await g.shot('square'); },   // one of the board in the Town Hall
  async finds(g) {   // what lies nearest to the pad, the first of it within five minutes
    const t = Date.now(); await g.get('f_home_58_87'); console.log('  first find ' + ((Date.now() - t) / 1000).toFixed(0) + ' s after the landing'); await g.shot('chest'); await g.go('s_58_90', g.asked); await g.shot('pod'); await close(g); await CAVES.cave(g);
  },
  async falls(g) { await walk(g, 'falls'); await g.shot('falls'); await CAVES.falls(g); },
  async digging(g) { await walk(g, 'falls'); await CAVES.digging(g); await walk(g, 'home'); await g.shot('home'); },
  async ruin(g) { await walk(g, 'wood'); await g.shot('wood'); await CAVES.ruin(g); },
  async vault(g) { await get(g, () => { const { sv, def } = OVERWORLD._world(); for (const q in def.quests) sv.quests[q] = 2; }); await walk(g, 'lake'); await g.shot('lake'); await CAVES.vault(g); },
  deed: g => claim(g, 'north', 'North Wood', [34, 0]),   // the wood beside home: its deed, a power station, a barn; and into the wilds behind it
};
const SAVES = { farm: NEW, sleep: FULL, quest: HALF, job: HALF, finds: NEW, falls: HALF, digging: FULL, ruin: FULL, vault: FULL, deed: FULL };
const slot = s => { window.topAreas = () => (w => (w.top || w).areas)(OVERWORLD._world()); if (!localStorage.getItem('space_hauler_save_1')) localStorage.setItem('space_hauler_save_1', JSON.stringify(s)); };
module.exports = { SAVES: { NEW, HALF, FULL }, saveOf, slot, first, land, button, get, to, away, close, walk, rich, inRoom, thing, come, into, out, beds, board, claim, night, plough }; if (require.main === module) play(PLAY, act => ['game.html', slot, saveOf(SAVES[act]), first('Mira')], process.argv.slice(3)).catch(e => { console.error(e); process.exit(1); });
