// A world with land of its own played in the game itself with real taps on a phone's screen, from the title: LOAD GAME, the slot, LAND.
//   PLAYWRIGHT=<module> node tools/world_demo/touch_land.js [folder for pictures] [mira|sorn|dusk|cinder|vesper|selene] [act ...]     0 = all finished. An act takes about a
// minute: ask for two or three at a time. Every act starts from a save of tests/saves. What only takes patience is given, and said so here: a walk to
// the planet through space (the ship is put beside it), days that pass, what a person asks for and what a purchase costs.
const { play } = require('./touch.js'), CAVES = require('./touch_caves.js'), fs = require('fs'), path = require('path');
const NEW = '2026-12-30-69ae39e', HALF = '2026-09-09-d9f9b92', FULL = '2026-12-29-65d78e1', KEY = process.argv[3] || 'mira', saveOf = f => JSON.parse(fs.readFileSync(path.join(__dirname, '../../tests/saves', f + '.json'))).save;
// Where things are done there. giver, quest: the first of the three; finds: the first chest, the pod; deed: her land beside home, the name on its sign, the way into the wilds
const PLACE = {
  mira: { giver: ['mara', 'Mara', 'q_carrots'], finds: ['f_home_58_87', 's_58_90'], ruin: 'wood', vault: 'lake', wreck: 'lake', deed: ['north', 'North Wood · for sale', [34, 0], 'wild_0_0'] },
  dusk: { giver: ['ingrid', 'Ingrid', 'd_grain'], finds: ['f_home_75_125', 's_117_113'], ruin: 'still', vault: 'pines', wreck: 'still', deed: ['moor', 'The moor · for sale', [34, 0], 'wild_0_0'] },
  sorn: { giver: ['nadia', 'Nadia', 's_tomato'], finds: ['f_home_100_92', 's_88_94'], ruin: 'mesas', vault: 'flats', wreck: 'dunes', deed: ['shelf', 'Acacia Shelf · for sale', [32, 0], 'wild_0_0'] },
  cinder: { giver: ['sable', 'Sable', 'c_grain'], finds: ['f_home_45_101', 's_35_86'], ruin: 'wood', vault: 'shore', wreck: 'shore', deed: ['flow', 'The Cooled Flow · for sale', [12, 0], 'wild_0_0'] },
  vesper: { giver: ['tamsin', 'Tamsin', 'v_berry'], finds: ['f_home_56_103', 's_49_88'], ruin: 'grove', vault: 'listen', wreck: 'caps', deed: ['terrace', 'Fern Terrace · for sale', [32, 0], 'wild_0_0'] },
  selene: { giver: ['okoro', 'Okoro', 'l_carrot'], finds: ['f_home_112_62', 's_50_35'], ruin: 'grove', vault: 'landing', wreck: 'landing', deed: ['flat', 'The Small Crater · for sale', [34, 0], 'wild_0_0'] },
}[KEY];
const land = async p => {
  await p.evaluate(k => { const s = GAME.state, m = s.planets.find(q => q.name.toLowerCase() === k) || s.planets.flatMap(q => q.moons || []).find(q => q.landKey === k); s.docked = false; s.x = m.x + m.r * 1.6; s.y = m.y; s.vx = s.vy = 0; }, KEY); await p.waitForFunction(k => GAME.state.nearLandKey === k && GAME.landButton(), KEY, { timeout: 15000 }); await p.waitForTimeout(500);
  const at = await p.evaluate(() => { const b = GAME.landButton(), F = document.getElementById('game').getBoundingClientRect(); return [F.x + (b.x + b.w / 2) * F.width / CONFIG.W, F.y + (b.y + b.h / 2) * F.height / CONFIG.H]; }); await p.touchscreen.tap(...at); await p.waitForFunction(() => GAME.state.onPlanet, null, { timeout: 8000 });
};
const first = async p => { await p.locator('#titleLoad').tap({ timeout: 20000 }); await p.locator('[data-slot="1"]').tap(); await p.waitForTimeout(400); const skip = p.getByText('SKIP', { exact: true }); if (await skip.isVisible()) await skip.tap(); await land(p); };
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
const into = async (g, id) => { g.say(await to(g, id, () => get(g, id => (OVERWORLD._world().room.b || {}).id === id, id)), 'no way into ' + id); await come(g); }, out = async g => { g.say(await g.go('door_out', async () => !await inRoom(g)), 'no way out'); await come(g); };
// One bed after another with the tool in hand, until every one of them is as `done` wants it.
const beds = async (g, tool, list, done) => { await button(g, { id: 'tool', tool }); for (const [x, y] of list) { const ok = () => g.p.evaluate(([x, y, f]) => { const { sv, plan } = OVERWORLD._world(), i = y * plan.size[0] + x; return new Function('sv', 'i', 'return ' + f)(sv, i); }, [x, y, done]); g.say(await g.go([x, y], ok) && await ok(), tool + ' did nothing at ' + [x, y]); } };

const mark = async (g, id) => { await g.go(id, async () => await g.flag(id) === 2); g.say(await g.flag(id) === 2, id + ' did not pay'); await g.shot(id); await away(g); };
const stand = async (g, [x, y]) => { const near = () => get(g, ([x, y]) => { const w = OVERWORLD._world(), { player: p } = w; return !w.room.b && Math.hypot(p.x / 48 - x - 0.5, p.y / 48 - y - 0.5) < 1.5; }, [x, y]); for (let i = 0; i < 9 && !await near(); i++) { await g.go([x, y], async () => await near() || await g.asked() || await inRoom(g)); await away(g); } g.say(await near(), 'did not get to ' + [x, y]); };
// Over smooth ice to somebody or something: worked out from stop to stop, then tapped, one slide after the other.
const slide = async (g, id) => { for (let n = 0; n < 60; n++) {
  const q = await get(g, id => { const w = OVERWORLD._world(), { plan } = w.room, { w: W, h: H } = plan, e = w.byId[id], t = v => Math.floor(v / 48), ice = k => plan.ground(k % W, k / W | 0) === 'ice', free = (x, y) => x >= 0 && y >= 0 && x < W && y < H && !w.solid[y * W + x], from = t(w.player.y) * W + t(w.player.x), was = new Map([[from, null]]), l = [from];
    const goal = Array.isArray(id) ? k => k === id[1] * W + id[0] : k => { const b = e.box, x = (k % W + 0.5) * 48, y = ((k / W | 0) + 0.5) * 48; return x > b.x0 - 60 && x < b.x1 + 60 && y > b.y0 - 60 && y < b.y1 + 60; };
    for (const k of l) { if (goal(k)) { const way = []; for (let q = k; was.get(q); q = was.get(q)[0]) way.unshift([...was.get(q), q]); const i = way.findIndex(q => q[2]); if (i < 0) return { there: 1 }; const [a, d] = way[i]; return { stand: [a % W, a / W | 0], tap: [a % W + d[0], (a / W | 0) + d[1]], walk: i }; }
      for (const d of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { let x = k % W, y = k / W | 0; if (!free(x + d[0], y + d[1])) continue; x += d[0]; y += d[1]; const on = ice(y * W + x); while (ice(y * W + x) && free(x + d[0], y + d[1])) { x += d[0]; y += d[1]; } const n = y * W + x; if (!was.has(n)) { was.set(n, [k, d, on]); l.push(n); } } } return null; }, id);
  if (!g.say(q, 'no way over the ice to ' + id)) return; if (q.there) return; if (process.env.LOG) console.log('  slide', JSON.stringify(q)); if (q.walk) await g.go(q.stand, () => get(g, ([x, y]) => { const { player: p } = OVERWORLD._world(); return Math.floor(p.x / 48) === x && Math.floor(p.y / 48) === y; }, q.stand)); const s = await g.where(q.tap); if (s) await g.tap(s.at); await g.calm(); await away(g); } g.say(false, 'never came to ' + id); };

// For who notices: said(kind) what the dock hand calls over, again(change) up into space and down with something changed, hears(id, kind) what somebody says of it. Their jobs and rules are behind them, given.
const watch = async g => {
  await get(g, () => { const { sv, def } = OVERWORLD._world(); for (const q in def.quests) sv.quests[q] = 2; sv.flags.rule_told = 1; sv.news = []; });
  const place = ['mira', 'cinder', 'sorn', 'dusk', 'vesper', 'selene'].filter(k => k !== KEY), said = async (kind, name = kind || 'calm') => { const t0 = Date.now(); await g.p.waitForFunction(() => (OVERWORLD._world().hail || {}).text, null, { timeout: 15000, polling: 50 }).catch(() => 0); const text = await get(g, () => (OVERWORLD._world().hail || {}).text), secs = (Date.now() - t0) / 1000, R = await get(g, k => NEIGHBOURS.WORLDS[k].dock, KEY);
    const heads = (kind ? R.news[kind] : [...R.greet, R.first]).map(l => l.split('{')[0]); g.say(text && heads.some(l => text.replace(/^An /, 'A ').startsWith(l)), (kind || 'nothing new') + ': the dock hand said ' + text); g.say(secs < 8, (kind || 'nothing new') + ': only after ' + secs + ' s'); console.log('  ' + (kind || 'nothing new').padEnd(12) + secs.toFixed(1) + ' s  ' + text); await g.shot(name); };
  const again = async change => { await g.p.waitForFunction(() => !OVERWORLD._world().hail, null, { timeout: 12000 }); g.say(await to(g, 'ship', () => get(g, () => !!(OVERWORLD._world().dlg || {}).ship)), 'the ship was not reached'); await g.p.waitForTimeout(500); await button(g, { mode: 'launch' }); await g.p.waitForFunction(() => !GAME.state.onPlanet, null, { timeout: 10000 }); await g.p.waitForTimeout(500); await get(g, change, place[1]); await land(g.p); };
  const hears = async (id, kind) => { const name = await get(g, id => OVERWORLD._world().def.folk.find(f => f.id === id).name, id); g.say(await to(g, id, () => get(g, n => (OVERWORLD._world().dlg || {}).name === n, name)), name + ' was not reached'); const text = await get(g, () => OVERWORLD._world().dlg.text); await g.p.waitForTimeout(1500); await g.shot(id + '-' + kind); const L = await get(g, ([k, id, kind]) => NEIGHBOURS.WORLDS[k][NEIGHBOURS.PLACES[OVERWORLD._world().def.folk.findIndex(f => f.id === id)]].news[kind], [KEY, id, kind]); g.say(L.some(l => text.startsWith(l.split('{')[0])), name + ' on ' + kind + ': ' + text); console.log('  ' + name + ': ' + text); await g.answer(9); };
  return { said, again, hears };
};

// A keepsake: given in a talk (what comes before it is given here); offered at the chest, set up and seen in the house. slot: whose, as NEIGHBOURS.PLACES counts.
const given = async (g, slot) => {
  const who = await get(g, slot => { const { sv, def } = OVERWORLD._world(), f = def.folk[slot]; for (const q in def.quests) sv.quests[q] = 2; sv.flags.rule_told = 1; sv.friend[f.id] = 34; sv.told[f.id] = ['lost', 'hurt', 'away', 'ship:atlas', 'gift']; sv.bond[f.id] = { up: 3, ans: 0, day: 0 }; sv.news = []; return [f.id, f.name]; }, slot); await g.p.waitForFunction(() => !OVERWORLD._world().hail, null, { timeout: 12000 });
  g.say(await to(g, who[0], () => get(g, n => (OVERWORLD._world().dlg || {}).name === n, who[1])), who[1] + ' was not reached'); await g.p.waitForTimeout(2500); console.log('  ' + who[1] + ': ' + await get(g, () => (OVERWORLD._world().dlg || {}).text)); await g.shot('given-by-' + who[0]); await g.answer(9); g.say(await get(g, id => OVERWORLD._world().sv.bond[id].up === 4, who[0]), 'no keepsake');
};
const setUp = async (g, slot) => {
  const [thing_, tab] = await get(g, ([k, slot]) => { const id = FURNISHING.KEEPSAKES[k][NEIGHBOURS.PLACES[slot]]; return [id, FURNISHING.THINGS[id].kind]; }, [KEY, slot]); await into(g, 'farmhouse'); g.say(await g.go(await thing(g, 'store'), g.asked), 'no chest'); await g.p.waitForTimeout(400); await button(g, { mode: 'h_open' }); await g.p.waitForTimeout(700); await button(g, { id: 'tab', tab }); await g.p.waitForTimeout(400); g.say(await get(g, id => OVERWORLD._rects().some(r => r.mode === 'h_place' && r.row && r.row.id === id), thing_), thing_ + ' is not offered at the chest'); await g.shot('list-' + thing_);
  const placed = () => get(g, id => Object.values(OVERWORLD._world().sv.home ? OVERWORLD._world().sv.home.at : {}).some(q => q[0] === id), thing_), tap = async mode => { const at = await get(g, ([mode, id]) => { const r = OVERWORLD._rects().find(r => r.mode === mode && r.row && (!id || r.row.id === id)); return r && [(r.x + r.w / 2) * innerWidth / CONFIG.W, (r.y + r.h / 2) * innerHeight / CONFIG.H]; }, [mode, mode === 'h_place' && thing_]); if (at) await g.tap(at); await g.p.waitForTimeout(500); };
  await tap('h_place'); if (!await placed()) { await tap('h_take'); await tap('h_place'); } g.say(await placed(), thing_ + ' was not placed'); await button(g, { mode: 'h_done' }); await g.p.waitForFunction(() => { const w = OVERWORLD._world(); return w.room.pics.r && !w.sculpt; }, null, { timeout: 20000 }); await g.p.waitForTimeout(3500); g.say(await get(g, id => { const { things, hung } = RoomRig.ROOMS[OVERWORLD._world().room.plan.id]; return JSON.stringify([things, hung]).includes('"' + id + '"'); }, thing_), thing_ + ' is not in the room'); await g.shot('at-home-' + thing_); console.log('  ' + thing_ + ' stands in the house'); await out(g);
};

const PLAY = {
  async farm(g) {   // a farm day
    await g.shot('landed'); const free = await get(g, () => { const w = OVERWORLD._world(), [W] = w.plan.size, domes = Object.keys(w.sv.domes || {}), out = []; for (let i = 0; i < w.farmable.length; i++) if (w.farmable[i] && !w.solid[i] && (domes.length ? !w.sv.crops[i] && domes.some(d => Math.abs(d % W - i % W) < 2 && Math.abs((d / W | 0) - (i / W | 0)) < 2) : !w.sv.tilled.includes(i))) out.push([i % W, (i / W) | 0]); const { x, y } = w.room.plan.def.start; return out.sort((a, b) => Math.hypot(a[0] - x, a[1] - y) - Math.hypot(b[0] - x, b[1] - y)).slice(0, 3); });
    await beds(g, 'hoe', free, 'sv.tilled.includes(i)'); await beds(g, 'seeds', free, '!!sv.crops[i]'); await beds(g, 'can', free, '(sv.crops[i] || {}).wet > 0'); await g.shot('watered'); await button(g, { id: 'tool', tool: 'hand' });
    await get(g, () => { const { sv } = OVERWORLD._world(); for (const k in sv.crops) Object.assign(sv.crops[k], { prog: 9, wet: 1 }); }); const had = await get(g, () => OVERWORLD._world().sv.stats.crops | 0); for (const b of free) await g.go(b, () => g.p.evaluate(([x, y]) => { const w = OVERWORLD._world(); return !w.sv.crops[y * w.plan.size[0] + x]; }, b)); g.say(await get(g, () => Object.keys(OVERWORLD._world().sv.inv).length) > 0, 'nothing harvested'); await g.shot('harvest');
  },
  async quest(g) {   // the first of the three
    const [id, name, quest] = PLACE.giver, talk = async () => { g.say(await to(g, id, () => g.p.evaluate(n => { const { dlg } = OVERWORLD._world(); return !!dlg && dlg.name === n; }, name)), name + ' was not reached'); await g.shot(id); await g.answer(0); }, state = () => get(g, q => OVERWORLD._world().sv.quests[q], quest);
    await talk(); await get(g, q => { const { sv, def } = OVERWORLD._world(), { need } = def.quests[q]; for (const k in need) sv.inv[k] = Math.max(sv.inv[k] | 0, need[k]); }, quest); for (let i = 0; i < 3 && await state() !== 2; i++) await talk(); g.say(await state() === 2, 'the quest is not done: ' + await state()); await g.shot('done');
  },
  async sleep(g) {   // a night in one's own bed, up into space and down again: nothing is lost
    const day = () => get(g, () => OVERWORLD._world().sv.day), was = await day(); await get(g, () => { OVERWORLD._world().sv.time = 20.4; }); await into(g, 'farmhouse'); await g.shot('room'); g.say(await g.go(await thing(g, 'rest'), g.asked), 'no bed'); await g.shot('bed'); await g.answer(0); await g.p.waitForFunction(d => OVERWORLD._world().sv.day > d && there(), was, { timeout: 15000 }); await g.p.waitForTimeout(1200); await g.shot('morning');
    if (await inRoom(g)) await out(g); await g.shot('outside'); const kept = await get(g, () => { const { sv } = OVERWORLD._world(); return JSON.stringify([sv.day, sv.house, sv.crops, sv.gone, sv.inv, sv.quests, sv.flags, sv.tilled]); });
    g.say(await to(g, 'ship', () => get(g, () => !!(OVERWORLD._world().dlg || {}).ship)), 'the ship was not reached'); await g.shot('ship'); await button(g, { mode: 'launch' }); await g.p.waitForFunction(() => !GAME.state.onPlanet, null, { timeout: 10000 }); await g.p.waitForTimeout(800); await g.shot('space'); await land(g.p); await g.p.waitForFunction(() => there(), null, { timeout: 20000 }); await g.calm();
    g.say(await get(g, () => { const { sv } = OVERWORLD._world(); return JSON.stringify([sv.day, sv.house, sv.crops, sv.gone, sv.inv, sv.quests, sv.flags, sv.tilled]); }) === kept, 'the land is not as it was left'); await g.shot('again');
  },
  // Somebody saw you come in: a calm landing, a hard flight, a full hold, a long absence. What the dock hand calls over, without a tap, and how long after the landing; then the farmer, in a talk; on Mira the trader too.
  async noticed(g) { const { said, again, hears } = await watch(g);
    await again(() => 0); await said(''); await again(() => { const { hp } = GAME.state; hp.hull = hp.hullMax * 0.3; hp.armor = 0; }); await said('hurt'); await hears(PLACE.giver[0], 'hurt');
    await again(() => { GAME.state.clock0 += 1300; }); await said('away');
    await again(() => { const { overworld } = GAME.state; for (const k in overworld) overworld[k].time = 21; }); await said('', 'night');
    await again(k => { const c = Object.keys(OVERWORLD.SEEDS).find(c => OVERWORLD.SEEDS[c].home === k); GAME.state.planetCargo = { [c]: 40 }; }); await said('cargo'); if (KEY === 'mira') { await walk(g, 'town'); await into(g, 'guild'); g.say(await g.go(await thing(g, 'talk'), g.asked), 'no counter'); const text = await get(g, () => OVERWORLD._world().dlg.text); await g.p.waitForTimeout(1500); await g.shot('tessa'); console.log('  Tessa: ' + text); g.say(/pay double|still smiling/.test(text), 'Tessa on the hold: ' + text); }
  },
  // Friends of all kinds, given: the polished ship and a hot cup, the farmer's second heart, her question and a crop of another world for her, the dock hand's keepsake, the Friends tab; on Mira the smith's price and one order swapped.
  async friends(g) {
    const [id, name] = PLACE.giver, gift = await get(g, k => { const s = GAME.state, { sv, def } = OVERWORLD._world(), pts = [15, 6, 32, 5, 2, 16, 34, 9, 0], told = [['harvest', 'cargo:' + Object.keys(OVERWORLD.SEEDS).find(c => OVERWORLD.SEEDS[c].home !== k)], ['hurt'], ['cargo:' + def.crops[0], 'gift'], ['order'], [], ['deep:5', 'away'], ['ship:atlas', 'lost', 'hurt', 'away', 'cargo:' + def.crops[0]], ['harvest'], []];
      def.folk.forEach((f, i) => { sv.friend[f.id] = pts[i]; sv.told[f.id] = told[i]; if (f.gift) sv.flags['gift_' + f.id] = 1; }); for (const q in def.quests) sv.quests[q] = 2; sv.bond = { [def.folk[0].id]: { up: 1 }, [def.folk[1].id]: { up: 1 }, [def.folk[3].id]: { up: 1 }, [def.folk[2].id]: { up: 3, ans: 0, day: 0 } }; sv.flags.rule_told = 1; sv.gifted = {}; for (const c in sv.crops) Object.assign(sv.crops[c], { wet: 0, prog: 0 });
      const far = Object.keys(OVERWORLD.SEEDS).find(c => OVERWORLD.SEEDS[c].home !== k); s.planetCargo = { [far]: 6 }; return far; }, KEY);
    const lift = async () => { await g.p.waitForFunction(() => !OVERWORLD._world().hail, null, { timeout: 12000 }); g.say(await to(g, 'ship', () => get(g, () => !!(OVERWORLD._world().dlg || {}).ship)), 'the ship was not reached'); await g.p.waitForTimeout(500); await button(g, { mode: 'launch' }); await g.p.waitForFunction(() => !GAME.state.onPlanet, null, { timeout: 10000 }); await g.p.waitForTimeout(500); await land(g.p); };
    await lift(); await g.p.waitForFunction(() => (OVERWORLD._world().hail || {}).text, null, { timeout: 15000 }); g.say(await get(g, () => { const { sv } = OVERWORLD._world(); return sv.flags.fed === sv.day; }), 'no hot cup'); await g.shot('landed'); await g.p.waitForFunction(() => !OVERWORLD._world().hail, null, { timeout: 12000 }); await g.p.waitForFunction(() => Math.abs(OVERWORLD._world().dayT % 1.7 - 0.3) < 0.08, null, { polling: 'raf' }); await g.shot('polished');
    const reach = async (id, name) => { g.say(await to(g, id, () => get(g, n => (OVERWORLD._world().dlg || {}).name === n, name)), name + ' was not reached'); await g.p.waitForTimeout(2500); }, text = () => get(g, () => (OVERWORLD._world().dlg || {}).text), through = async () => { for (let i = 0; i < 9 && await get(g, () => !!(OVERWORLD._world().dlg || {}).lines); i++) { await g.p.touchscreen.tap(195, 300); await g.p.waitForTimeout(900); } };
    const no = async () => { if (await g.asked()) await close(g); }, choose = async i => { await button(g, { id: 'choice', i }); await g.p.waitForTimeout(2500); };
    const dock = await get(g, () => { const f = OVERWORLD._world().def.folk[6]; return [f.id, f.name]; }); await reach(...dock); for (let i = 0; i < 3 && !(await get(g, k => (OVERWORLD._world().sv.bond[OVERWORLD._world().def.folk[6].id] || {}).up === 4)); i++) { console.log('  ' + dock[1] + ': ' + await text()); await g.shot('dock'); await through(); await no(); await g.p.waitForTimeout(600); await reach(...dock); } console.log('  ' + dock[1] + ': ' + await text()); await g.shot('keepsake'); await through(); await no();
    g.say(await get(g, () => (OVERWORLD._world().sv.bond[OVERWORLD._world().def.folk[6].id] || {}).up === 4), 'no keepsake'); await reach(id, name); console.log('  ' + name + ': ' + await text()); await g.shot('second-heart'); await through(); await g.p.waitForTimeout(1500); await g.shot('gift'); const was = await get(g, k => GAME.state.planetCargo[k], gift); const n = await get(g, k => ((OVERWORLD._world().dlg || {}).choices || []).findIndex(c => c[0].includes(OVERWORLD.SEEDS[k].name)), gift); if (g.say(n >= 0, 'nothing to give')) { await choose(n); await g.shot('thanks'); console.log('  ' + name + ': ' + await text()); g.say(await get(g, k => GAME.state.planetCargo[k], gift) === was - 1, 'the gift was not given'); } await through(); await g.p.waitForTimeout(500);
    await reach(id, name); await g.shot('question'); g.say(await get(g, () => { const { dlg } = OVERWORLD._world(); return dlg.text === NEIGHBOURS.ASKS.farmer.ask; }), 'no question: ' + await text()); await choose(1); await g.shot('answer'); await through(); await g.p.waitForTimeout(500);
    await button(g, { id: 'journal' }); await button(g, { id: 'jtab', i: 1 }); await g.p.waitForTimeout(400); await g.shot('tab'); await button(g, { id: 'jclose' });
    if (KEY !== 'mira') return; await walk(g, 'town'); await into(g, 'hall'); const orders = () => get(g, () => JSON.stringify(OVERWORLD._world().sv.orders)); g.say(await g.go(await thing(g, 'read'), g.asked), 'no board'); await g.p.waitForTimeout(500); await button(g, { id: 'tab', tab: 'orders' }); await g.p.waitForTimeout(400); await g.shot('board'); const old = await orders(); await button(g, { mode: 'choose' }); await g.p.waitForTimeout(400); await g.shot('swap'); await button(g, { mode: 'swap' }); await g.p.waitForTimeout(700); await g.shot('swapped'); g.say(await orders() !== old, 'no order was swapped'); await close(g); await out(g);
  },
  // A long absence, noticed by three: the dock hand, the farmer and somebody in town.
  async missed(g) { const { said, again, hears } = await watch(g); await again(() => { GAME.state.clock0 += 1300; }); await said('away'); await hears(PLACE.giver[0], 'away');
    await walk(g, 'town'); await get(g, () => { OVERWORLD._world().sv.time = 10; }); await g.p.waitForTimeout(1500); const second = await get(g, k => { const w = OVERWORLD._world(), p = w.player, l = w.npcs.filter(n => !n.in && n.def.slot > 0 && n.def.slot !== 6 && NEIGHBOURS.WORLDS[k][NEIGHBOURS.PLACES[n.def.slot]].news.away).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y)); return l[0] && l[0].def.id; }, KEY); if (g.say(second, 'nobody about in town')) await hears(second, 'away');
  },
  // Like family: what the dock hand and the farmer give is taken home, set up out of the chest and seen.
  async keepsake(g) { for (const slot of [6, 0]) { await given(g, slot); await setUp(g, slot); } },
  async job(g) {   // one of the board in the Town Hall
    await walk(g, 'town'); await g.shot('town'); await into(g, 'hall'); await g.shot('hall'); const board = async () => g.say(await g.go(await thing(g, 'read'), g.asked), 'no board'); await board(); await g.shot('board'); await close(g); await get(g, () => { const { sv } = OVERWORLD._world(); for (const o of sv.orders) sv.inv[o.k] = Math.max(sv.inv[o.k] | 0, o.n); }); const was = await get(g, () => GAME.state.credits); await board(); await button(g, { id: 'tab', tab: 'orders' }); await button(g, { mode: 'deliver' }); await g.shot('paid'); g.say(await get(g, () => GAME.state.credits) > was, 'the job did not pay'); await close(g); await out(g); await g.shot('square');
  },
  async finds(g) {   // what lies nearest to the pad, the first of it within five minutes
    const [chest, pod] = PLACE.finds, t = Date.now(), near = async id => stand(g, await get(g, id => { const e = OVERWORLD._world().byId[id]; return [e.tx, e.ty + 1]; }, id)); await near(chest); await g.get(chest); console.log('  first find ' + ((Date.now() - t) / 1000).toFixed(0) + ' s after the landing'); await g.shot('chest'); await g.go(pod, g.asked); await g.shot('pod'); await close(g); await near('door_cave1'); await CAVES.cave(g, KEY);
  },
  async ruin(g) { await walk(g, PLACE.ruin); await g.shot(PLACE.ruin); await CAVES.ruin(g, KEY, PLACE.ruin); },
  async wreck(g) { await get(g, k => { const { sv, def } = OVERWORLD._world(); for (const q in def.quests) sv.quests[q] = q === 'q_core_' + k ? 1 : 2; }, KEY); await walk(g, PLACE.wreck); await CAVES.freighter(g, KEY, PLACE.wreck); },
  async vault(g) { await get(g, () => { const { sv, def } = OVERWORLD._world(); for (const q in def.quests) sv.quests[q] = 2; }); await walk(g, PLACE.vault); await g.shot(PLACE.vault); await CAVES.vault(g, KEY, PLACE.vault); },
  async deed(g) {   // the land beside home: its deed, a power station, a barn; and into the wilds behind it
    const [own, title, edge, wild] = PLACE.deed; await rich(g); await walk(g, own); await g.shot(own); await get(g, own => { const w = OVERWORLD._world(), m = topAreas().maps[own]; m.seen.fill(1); w.seenN = m.seenN = m.seen.length; }, own);
    const sign = await get(g, () => OVERWORLD._world().E.find(e => e.deed).id); g.say(await to(g, sign, () => get(g, t => (OVERWORLD._world().dlg || {}).name === t, title)), 'the sign was not reached'); await g.shot('sign'); await g.answer(0); g.say(await get(g, own => !!OVERWORLD._world().sv.areas[own].claimed, own), 'the deed was not bought'); await g.shot('mine');
    const { x, y } = await get(g, () => { const w = OVERWORLD._world(); return w.tract.def.sites.map((q, n) => ({ n, x: q.at[0], y: q.at[1] })).find(q => q.n === 2); }); const rubble = () => get(g, () => { const w = OVERWORLD._world(), q = w.tract.bare.sites[2], l = w.E.filter(e => e.kind === 'node' && !w.sv.gone[e.id] && e.tx >= q.x0 - 1 && e.tx <= q.x1 && e.ty >= q.y0 - 1 && e.ty <= q.y1); return l.length && l.map(e => e.id).find(id => reach(w.byId[id])); });
    for (let n = 0; n < 30; n++) { const id = await rubble(); if (!id) break; if (!await g.go(id, () => g.p.evaluate(id => { const w = OVERWORLD._world(); return !w.byId[id] || !!w.sv.gone[id]; }, id))) break; } await g.shot('cleared');
    await button(g, { text: 'Build' }); await g.shot('build'); const pick = async (tab, i) => { const tabs = await get(g, () => OVERWORLD._rects().filter(r => r.text && r.h === 44).map(r => r.text)); await button(g, { text: tabs.find(t => t === tab) || tab }); await get(g, i => { window._row = OVERWORLD._rects().filter(r => !r.text && r.run && !r.id && r.h > 30 && r.w > 300)[i]; }, i); const at = await get(g, () => { const r = window._row; return [(r.x + r.w / 2) * innerWidth / CONFIG.W, (r.y + r.h / 2) * innerHeight / CONFIG.H]; }); await g.tap(at); await g.p.waitForTimeout(500); };
    await pick('Power', 2); await g.shot('station'); await button(g, { text: 'Place' }); await pick('Farm', 0); const built = () => get(g, own => { const { stations = [], built = [] } = OVERWORLD._world().sv.areas[own]; return [stations.length, built.length].join(); }, own);
    for (const at of [[195, 330], [150, 260], [250, 380], [120, 420], [300, 300]]) { await g.tap(at); await g.p.waitForTimeout(300); await button(g, { text: 'Place' }); if (await built() !== '1,0') break; } g.say(await built() === '1,1', 'a station and a thing were to be built: ' + await built()); await g.shot('built'); await button(g, { text: 'Done' }); await g.shot('done');
    await g.go(edge, async () => await g.area() === wild); g.say(await g.area() === wild, 'did not come into the wilds'); await g.calm(); await g.shot('wild');
  },
};
// What only one world has.
// What stands out there, and the thing to do at each.
const marks = async (g, list) => { for (const [area, id] of list) { await walk(g, area); await mark(g, id); } };
// A way that is not always there: a tap for the next piece of it whenever it can be walked.
const over = async (g, list) => { for (const at of list) { const near = () => get(g, ([x, y]) => { const p = OVERWORLD._world().player; return Math.hypot(p.x / 48 - x - 0.5, p.y / 48 - y - 0.5) < 1.2; }, at); for (let n = 0; n < 40 && !await near(); n++) { await g.go(at, near); await g.p.waitForTimeout(300); } if (!g.say(await near(), 'did not get to ' + at)) return; } };
const OWN = {
  mira: {
    async falls(g) { await walk(g, 'falls'); await g.shot('falls'); await CAVES.falls(g); },
    async digging(g) { await walk(g, 'falls'); await CAVES.digging(g); await walk(g, 'home'); await g.shot('home'); },
  },
  dusk: {
    async under(g) {   // the hall under the ice: from stone to stone to the far shore, its chest and its glyph stone, and back out
      await walk(g, 'falls'); await g.shot('falls'); await walk(g, 'under'); await g.shot('inside'); await slide(g, 'x_dusk_under_0'); await g.get('x_dusk_under_0'); await g.shot('chest'); await g.get('relic_5', 'relic_relic_5'); await slide(g, 'x_dusk_under_1'); await g.get('x_dusk_under_1'); await g.shot('second'); await slide(g, [7, 21]); await walk(g, 'falls'); await g.shot('out');
    },
    async lake(g) {   // over the frozen lake: the chest on its island, and the coil
      await walk(g, 'still'); await g.shot('still'); await slide(g, 'f_still_36_22'); await g.get('f_still_36_22'); await g.shot('island'); await slide(g, [31, 31]); await mark(g, 'lm_dusk_coil');
    },
    async trails(g) {   // a light that somebody has to wake, on the shore and at the bell; each shows the way to a chest
      await walk(g, 'shore'); await stand(g, [57, 13]); await g.p.waitForTimeout(4000); await g.shot('lit'); await g.get('f_shore_77_28'); await g.shot('camp'); await walk(g, 'pines'); await mark(g, 'lm_dusk_bell'); await g.p.waitForTimeout(3500); await g.shot('bell'); await g.get('f_pines_18_40'); await g.shot('end');
    },
    async marks(g) { for (const [area, id] of [['town', 'lm_dusk_lantern'], ['falls', 'lm_dusk_falls']]) { await walk(g, area); await mark(g, id); } await walk(g, 'town'); await stand(g, [42, 35]); await g.p.waitForTimeout(2500); await g.shot('over-the-water'); },
  },
  sorn: {
    async hold(g) {   // the buried ship: in through the hull, sand dug out of her doors, the chest, the lost thing in the bow
      await walk(g, 'dunes'); await g.shot('dunes'); await walk(g, 'hold'); await g.shot('inside'); await g.get('x_sorn_hold_0'); await g.shot('chest'); await g.get('relic_6', 'relic_relic_6'); await g.shot('bow'); await g.get('x_sorn_hold_1'); await walk(g, 'dunes'); await g.shot('out');
    },
    marks: g => marks(g, [['dunes', 'lm_sorn_ship'], ['flats', 'lm_sorn_bones'], ['flats', 'lm_sorn_arch']]),
    valve: g => marks(g, [['mesas', 'lm_sorn_valve']]),
    async town(g) { await walk(g, 'town'); await g.get('f_town_slab'); await g.shot('slab'); await g.get('relic_4', 'relic_relic_4'); await g.shot('outlook'); },
  },
  vesper: {
    async tree(g) {   // up inside the living tree: roots, heart, crown, the lost thing under the knot, out into the nest, its chest, and down again
      await walk(g, 'path'); await g.shot('path'); await walk(g, 'roots'); await g.p.waitForTimeout(2500); await g.shot('sings'); await walk(g, 'heart'); await g.p.waitForTimeout(2500); await g.shot('heart'); await walk(g, 'crown'); await g.shot('crown'); await g.get('relic_7', 'relic_relic_7'); await walk(g, 'path'); await g.shot('nest'); await g.get('f_path_nest'); await g.shot('chest');
      g.say(await g.go([60, 35], g.asked), 'nobody is asked at the stair'); await g.shot('down'); await g.answer(0); await g.p.waitForFunction(() => OVERWORLD._world().room.area === 'crown' && there(), null, { timeout: 20000 });
    },
    marks: g => marks(g, [['grove', 'lm_vesper_choir'], ['grove', 'lm_vesper_steps'], ['caps', 'lm_vesper_caps'], ['listen', 'lm_vesper_listener']]),
    async hidden(g) { await walk(g, 'grove'); await g.get('f_grove_glade'); await g.shot('glade'); await walk(g, 'caps'); await g.get('f_caps_islet'); await g.shot('islet'); },
    async town(g) { await walk(g, 'town'); await g.get('relic_0', 'relic_relic_0'); await g.shot('over-the-falls'); },
  },
  cinder: {
    async tubes(g) {   // over the plates to the stone at the far end, the chest beside the vent once it is night, and out
      await walk(g, 'kilns'); await marks(g, [['kilns', 'lm_cinder_kiln']]); await g.go([18, 16], async () => await g.area() === 'tubes'); g.say(await g.area() === 'tubes', 'no way into the tubes'); await g.calm(); await g.shot('inside');
      await over(g, [[8, 19]]); await g.shot('plates'); await over(g, [[8, 13], [14, 11], [20, 11]]); await g.shot('middle'); await over(g, [[19, 8], [19, 4]]); await g.get('relic_2', 'relic_relic_2'); await g.shot('stone');
      await over(g, [[19, 4], [19, 8], [20, 12]]); await get(g, () => { OVERWORLD._world().sv.time = 21; }); await g.p.waitForTimeout(1200); await g.shot('vent'); await g.get('x_cinder_tubes_0'); await g.shot('chest'); await over(g, [[20, 11], [14, 11], [8, 13], [8, 19], [7, 24]]); await g.leave('kilns'); await g.shot('out');
    },
    marks: g => marks(g, [['wood', 'lm_cinder_statue'], ['shore', 'lm_cinder_organ'], ['shore', 'lm_cinder_peak']]),
    async rooms(g) { await walk(g, 'town'); for (const id of ['h6', 'guild', 'cantina']) await CAVES.inside(g, id); },
  },
  selene: {
    async footings(g) {   // a plate for every hall, the door at the end, its chest and its stone, and back out
      await over(g, [[36, 43]]); await g.shot('door'); await g.go([34, 39], async () => await g.area() === 'footings'); g.say(await g.area() === 'footings', 'no way into the footings'); await g.calm(); await g.shot('inside');
      await over(g, [[15, 25]]); await g.shot('awake'); await over(g, [[15, 19], [6, 7]]); await g.shot('west'); await over(g, [[23, 7]]); await g.shot('east'); await over(g, [[15, 19], [15, 7]]); await g.shot('end'); await g.get('relic_6', 'relic_relic_6'); await g.get('x_selene_footings_0'); await g.shot('chest'); await over(g, [[14, 27]]); await g.leave('home'); await g.shot('out');
    },
    marks: g => marks(g, [['basin', 'lm_selene_ear'], ['landing', 'lm_selene_rocket'], ['landing', 'lm_selene_eye']]),
    wall: g => marks(g, [['grove', 'lm_selene_wall']]),
    async rooms(g) { await walk(g, 'road'); await CAVES.inside(g, 'h4'); await walk(g, 'town'); await CAVES.inside(g, 'h6'); },
    async rooms2(g) { await walk(g, 'town'); for (const id of ['guild', 'cantina']) await CAVES.inside(g, id); },
  },
}[KEY], OLD = { cinder: 1, dusk: 1, vesper: 1, selene: 1 }[KEY] && require('./old_' + KEY + '.json')[KEY];
// One thing more to do at a landmark, from the walk there to its end: every ring on it is tapped, or the picture once it is done.
PLAY.pastime = async g => {
  const [area, id] = { mira: ['town', 'lm_mira_windmill'], cinder: ['kilns', 'lm_cinder_kiln'], sorn: ['mesas', 'lm_sorn_valve'], dusk: ['town', 'lm_dusk_lantern'], vesper: ['caps', 'lm_vesper_caps'], selene: ['grove', 'lm_selene_wall'] }[KEY], did = () => g.flag('did_' + id), playing = () => get(g, () => { const q = OVERWORLD._world().play; return !!q && !q.free; });
  await walk(g, area); await g.go(id, async () => await g.asked() || await g.flag(id) === 2); await g.p.waitForTimeout(400); await away(g); const own = await get(g, () => JSON.stringify([GAME.state.credits, OVERWORLD._world().sv.inv, GAME.state.seedBag])); await g.p.waitForTimeout(3000); await g.shot('before'); await g.go(id, g.asked); await g.p.waitForTimeout(2500); await g.shot('asks'); await button(g, { id: 'choice', i: 0 }); if (!g.say(await playing(), id + ' does not begin')) return;
  for (let i = 0; i < 12 && !await did(); i++) { const at = await get(g, i => { const w = OVERWORLD._world(), q = w.play, cam = OVERWORLD._cam(), l = q.row.lamps || q.row.notes; if (!l) return null; const [x, y] = l[i % l.length]; return [(CONFIG.W / 2 + (q.at.x + x - cam.x) * cam.z) * innerWidth / CONFIG.W, (CONFIG.H / 2 + (q.at.y + y - cam.y) * cam.z) * innerHeight / CONFIG.H]; }, i); if (at) await g.tap(at); await g.p.waitForTimeout(700); if (i === 1) await g.shot('during'); }
  g.say(await did() > 0, id + ' was not done'); await g.p.waitForTimeout(1500); await g.shot('done'); g.say(own !== await get(g, () => JSON.stringify([GAME.state.credits, OVERWORLD._world().sv.inv, GAME.state.seedBag])), id + ' gave nothing');
  await g.tap([60, 700]); await g.p.waitForFunction(() => !OVERWORLD._world().play && !OVERWORLD._world().player.off, null, { timeout: 12000 }).catch(() => g.say(false, id + ' does not end')); await g.calm(); await g.shot('after');
};
if (OLD) PLAY.kept = async g => {   // a save in which the build before had all of this world opened: everything as it was, and still there after a night and a flight
  const now = await get(g, () => { const w = OVERWORLD._world(), { sv } = w.top || w; return [sv.quests, sv.flags, sv.inv, sv.gone, sv.crops, sv.plots]; }), was = [OLD.quests, OLD.flags, OLD.inv, OLD.gone, OLD.crops, OLD.plots]; was.forEach((o, i) => { for (const k in o) g.say(JSON.stringify(now[i][k]) === JSON.stringify(o[k]), 'the old save had ' + k + ' ' + JSON.stringify(o[k]) + ', now ' + JSON.stringify(now[i][k])); }); await g.shot('landed'); await PLAY.sleep(g);
};
Object.assign(PLAY, OWN); const SAVES = { ...Object.fromEntries(Object.keys(PLAY).map(k => [k, FULL])), farm: NEW, finds: NEW, quest: KEY === 'mira' ? HALF : NEW, ...(KEY === 'mira' ? { job: HALF, falls: HALF } : KEY === 'dusk' ? { job: HALF, sleep: HALF, vault: HALF } : {}) };
const slot = s => { window.topAreas = () => (w => (w.top || w).areas)(OVERWORLD._world()); if (!localStorage.getItem('space_hauler_save_1')) localStorage.setItem('space_hauler_save_1', JSON.stringify(s)); };
const saved = act => { const s = saveOf(SAVES[act]); if (act === 'kept') s.overworld[KEY] = OLD; return s; };
play(PLAY, act => ['game.html', slot, saved(act), first], process.argv.slice(4)).catch(e => { console.error(e); process.exit(1); });
