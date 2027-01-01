// The game's own numbers, read from its running source; what overworld.js keeps to itself is handed out here, in memory only.
const fs = require('fs'), vm = require('vm'), read = fs.readFileSync;
const INNER = ['NODES', 'ANIMALS', 'ANIMAL_PRICE', 'STALLS', 'LEVELS', 'CAN_HOLDS', 'LUCK', 'feedOf', 'WORK_GAP', 'HOUR', 'DAY_START', 'BEDTIME', 'MORNINGS', 'BEDS', 'PIECES'];
fs.readFileSync = (p, o) => {
  const t = read(p, o); if (!String(p).endsWith('overworld.js')) return t;
  const at = /\n  return \{\n    T, G, SEEDS,/; if (!at.test(t)) throw new Error('overworld.js hands out its parts in another way: mend tools/world_sim/game.js');
  return t.replace(at, m => m.replace('{', '{ _inner: { ' + INNER.join(', ') + ' },'));
};
require('../battle_sim/load.js')(); fs.readFileSync = read;
const dice = seed => { let a = seed; return () => (a = a * 16807 % 2147483647) / 2147483647; };

// Runs where the game's names are.
module.exports = vm.runInThisContext(`(dice => {
  const O = OVERWORLD, I = O._inner, T = O.T, luck = Math.random; Math.random = dice(7); GAME.init(); GAME.update(1 / 60); setSeed(5);

  // Jobs as the stations offer them (stars: how many of each on the board): pay, way there and back, danger, whether there is a fight.
  const s = GAME.state, jobs = [], bands = {}, FIGHTS = ['defeat', 'blackbox', 'rescue', 'bounty', 'assault', 'relic'];
  for (const st of ForgeWorld.getStations()) for (let k = 0; k < 40; k++) for (const q of GAME.generateStationQuests(st, s)) {
    const spot = (type, id) => type === 'outpost' ? s.outposts.find(o => o.id === id) : GAME.siteById(id), cell = r => { const R = GAME.regionGet(r); return R.center || R; };
    const stops = q.tiers ? q.tiers.map(t => spot(t.type, t.refId)) : [q.outpostId ? spot('outpost', q.outpostId) : q.siteId ? spot('site', q.siteId) : cell(q.regionId)];
    if (stops.some(p => !p || !isFinite(p.x))) continue; bands[q.difficulty] = (bands[q.difficulty] | 0) + 1;
    const way = [st.pos, ...stops, st.pos]; jobs.push({ pay: q.reward, danger: GAME._questDanger(q), way: way.slice(1).reduce((n, p, i) => n + Math.hypot(p.x - way[i].x, p.y - way[i].y), 0), fight: FIGHTS.includes(q.action) ? 1 : 0 });
  }
  // What a squad leaves behind, a ship: bounty, and its finds at the price a station gives.
  const spoils = {}; for (let d = 1; d <= 9; d++) { let n = 0, bounty = 0, finds = 0; for (let k = 0; k < 150; k++) { const g = ForgeFaction.generateGroup('pirate', { x: 0, y: 0 }, { rng: rnd, followerCount: CONFIG.spawn.ships[d - 1] - 1, danger: d }); for (const a of [g.leader, ...g.followers]) { n++; const l = GAME.shipLoot(applyDangerToShip(a, d)); bounty += l.gold; for (const f of l.finds) finds += 0.7 * ForgeItemSystem.getItemValue(f); } } spoils[d] = { ships: CONFIG.spawn.ships[d - 1], bounty: bounty / n, finds: finds / n }; }
  // Units a second and fuel a unit, flown straight on for 20 s.
  Object.assign(s, { titleOpen: false, tutorialDone: true, tutorialActive: false, newRun: false, docked: false, mode: 'constant', tapFly: false, thrustPower: 0.75, x: 9000, y: 9000 }); const x0 = s.x, f0 = s.fuel;
  for (let k = 0; k < 1200; k++) { input.ax = 1; input.ay = 0; s.invuln = 9; GAME.update(1 / 60); } input.ax = 0; const flight = { speed: (s.x - x0) / 20, gold: (f0 - s.fuel) / (s.x - x0) / CONFIG.fuelPerCredit };

  // The hero at work: seconds a bed, or a fruit tree, takes, at each level of the tools.
  const hand = {}, st = { onPlanet: false, credits: 0, planetCargo: {}, hp: {}, fuel: 1, fuelMax: 9, seedBag: { carrot: 999 } }, beds = {};
  for (const l of [1, 2, 3]) {
    Object.assign(st, { onPlanet: false, overworld: {}, tools: { hoe: l, can: l, axe: l, pick: l } }); O.land(st, 'mira'); const w = O._world(), sv = w.sv, W = O.size()[0], p = w.player, [fx, fy] = w.farm, field = [], out = hand[l] = {}; sv.crops = {}; p.x = (fx + 0.5) * T; p.y = (fy + 0.5) * T;
    for (let y = 0; y < 6; y++) for (let x = 0; x < 8; x++) field.push((fy + y) * W + fx + (y % 2 ? 7 - x : x)); for (const i of field) w.ground[i] = O.G.SOIL;
    const go = (a, done) => { p.path = O._findPath(w, Math.floor(p.x / T), Math.floor(p.y / T), a.goal.tx, a.goal.ty, p.x, p.y); p.act = a; p.wpT = 0; p.wpD = null; let n = 0; while (!done() && n < 900) { O.tick(1 / 60, st); n++; } if (n > 899) throw new Error('the hero got stuck at ' + a.type); return n / 60; };
    const todo = { plant: i => !sv.crops[i], water: i => !sv.crops[i].wet, harvest: i => !!sv.crops[i] };
    for (const type of ['plant', 'water', 'harvest']) { if (type === 'harvest') for (const i of field) sv.crops[i].prog = 9; let t = 0; for (const i of field) { if (!todo[type](i)) continue; sv.can = 20; t += go({ type, i, dir: [1, 0], sp: 'carrot', x: (i % W + 0.5) * T, y: ((i / W | 0) + 0.5) * T, goal: { tx: i % W, ty: i / W | 0 }, range: T * 1.3 }, () => !todo[type](i)); } out[type] = t / field.length; }
    // Grown fruit trees in three rows of four, picked one after the other.
    for (const i of field) { delete sv.crops[i]; if (!sv.tilled.includes(i)) sv.tilled.push(i); } sv.trees = {}; for (const y of [1, 3, 5]) for (let x = 0; x < 8; x += 2) sv.trees[(fy + y) * W + fx + (y === 3 ? 6 - x : x)] = { id: 'sky_plum', prog: 5, wet: 0 }; O._rebuild(w); p.x = (fx + 0.5) * T; p.y = (fy + 0.5) * T; let t = 0; const trees = [1, 3, 5].flatMap(y => [0, 2, 4, 6].map(x => (fy + y) * W + fx + (y === 3 ? 6 - x : x)));
    for (const i of trees) { const e = w.byId['tree_' + i], a = O._actionFor(w, st, e.x, e.y + 4); if (!a || a.type !== 'fruit') throw new Error('no fruit to pick at ' + i); t += go(a, () => sv.trees[i].prog < 5); } out.pick = t / trees.length; sv.trees = {}; O._rebuild(w);
  }
  // Land that can be bought: a step of ground at the fence, and the homesteads with the beds each has once it is mended.
  { const plots = w => w.plots.map(p => [p.id, p.kind === 'homestead' ? 2 : 1]); st.onPlanet = false; st.overworld = {}; O.land(st, 'mira'); const all = plots(O._world()), w0 = O._world(), info = w0.plots.map(p => ({ id: p.id, homestead: p.kind === 'homestead', gold: p.price, ...(p.repair || {}) })), sum = w => w.farmable.reduce((n, v) => n + (v ? 1 : 0), 0); beds.home = sum(w0);
    beds.plots = info.map(p => { st.onPlanet = false; st.overworld = { mira: { ...JSON.parse(JSON.stringify(w0.sv)), plots: { [p.id]: p.homestead ? 2 : 1 } } }; O.land(st, 'mira'); return { ...p, beds: sum(O._world()) - beds.home }; }).filter(p => p.beds > 0); beds.plots.unshift({ id: 'ground', gold: CONFIG.homeGround.gold[0], beds: CONFIG.homeGround.beds }); }
  { st.onPlanet = false; st.overworld = {}; O.land(st, 'mira'); } const w = O._world(), [W, H] = O.size(), wild = k => w.E.filter(e => e.kind === 'node' && e.node === k).length / (W * H);
  Math.random = luck;
  return { ...I, ...BUILDINGS, bands: QUESTS.rewards, daylight: (I.BEDTIME - I.DAY_START) * I.HOUR, jobs, stars: bands, spoils, flight, hand, beds, wild: { tree: wild('tree'), rock: wild('rock') }, SEEDS: O.SEEDS, GOODS: O.GOODS, RECIPES: O.RECIPES, CROPS: O.WORLD_DEFS.mira.crops, EXPORT: O.EXPORT_MULT, HULLS: CONFIG.hulls, STEPS: CONFIG.homeGround };
})`)(dice);
