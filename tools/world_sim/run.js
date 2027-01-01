#!/usr/bin/env node
// The world builder's economy, played by numbers:  node tools/world_sim/run.js
// Three players (only flies, only farms, half and half) buy what pays back soonest, and what the next stage asks for. Exit 1 if a rule at the end is broken.
// game.js: the game's own numbers, read from its source; what can be built is src/content/buildings.js. Here: what a person does with them.
const ORCHARD = require('../../src/content/orchard.js'), G = require('./game.js'), { LAND } = G, THINGS = Object.fromEntries(Object.entries(G.THINGS).filter(([, t]) => t.draw));   // what takes no power earns nothing

const ASSUME = {
  hands: 0.5,        // of the time on the beds and in the wood the hero really works; the rest goes on drawing strokes, changing tools, looking
  night: 20,         // s: to the bed, asleep, back to the field
  trade: 45,         // s: to the Guild, sell, buy seeds, back; once a harvest
  refill: 4,         // s: to the well and back
  away: 20,          // s: to one of the old farms and back, a day it needs you
  cave: 15,          // s more for each ore or crystal: they lie in caves and come back after 30 nights
  step: 2,           // s: from one tree or rock to the next
  visit: 75,         // s: empty the stores of an area nobody lives in, once an hour (they hold that much)
  landing: 60,       // s: a flyer comes down and leaves again for that, once an hour
  desk: 90,          // s a job: take it, hand it in, sell the finds, dock and leave
  search: 60,        // s a job: find the spot, hold it, turn round
  sold: 0.75,        // of the finds; the rest is fitted, or left behind
  pick: 1.6,         // s: from one fruit tree to the next, 2 tiles on, and shake it (estimate: not in the game yet)
  area: 1600,        // tiles in a wild area, as the patch of SH-62; its trees and rocks as thick as in Mira's wilds today
};
// The ships a flyer goes through: the danger up to which it takes jobs, seconds a fight, jobs lost, prices from the game.
const SHIPS = [{ hull: 'vulture', danger: 3, fight: 300, lost: 0.25 }, { hull: 'krag_ironclad', danger: 4, fight: 200, lost: 0.15 }, { hull: 'krag_warbarge', danger: 5, fight: 150, lost: 0.1 }];
const PLAYERS = [{ id: 'flies', fly: 1 }, { id: 'half', fly: 0.5 }, { id: 'farms', fly: 0 }];
const STAGES = [
  { name: 'claimed', wants: { deed: 1 } }, { name: 'full farm', wants: { field: 5, barn: 2 } }, { name: 'village', wants: { cottage: 3, shop: 1, workshop: 1 } },
  { name: 'town', wants: { townhouse: 2, market: 1, inn: 1 } }, { name: 'city', wants: { landmark: 1, villa: 1, inn: 3, market: 2, townhouse: 4 } },
];
const PATIENCE = 3, END = 24;   // hours: what pays back within that is bought before what the next stage asks for; and so long a game is played

const avg = (a, f) => a.reduce((n, x) => n + f(x), 0) / (a.length || 1), mid = ([a, b]) => (a + b) / 2, sum = a => a.reduce((n, x) => n + x, 0);
const N = (s, k) => sum(s.areas.map(a => a.n[k] || 0));   // so many of a thing in all areas
const used = a => sum(Object.keys(a.n).map(k => a.n[k] * THINGS[k].draw));

const PRICE = id => G.RECIPES.find(r => r.id === id).sell;
// What friends give, all of them at their dearest (GIVES in neighbours.js): the trader's prices, the smith's, beds watered at one landing a day, a Fertilizer, seeds and a find on some mornings.
// A swapped order, the leader's jobs, a hot cup and what is shown on the map are left out, as orders and story pay are.
const NOBODY = { sell: 1, seed: 1, forge: 1, beds: 0, seeds: 0, fert: 0, finds: 0 }, GIFTS = { ...NOBODY, forge: 0.8, beds: G.BEDS, seeds: 2, fert: G.MORNINGS, finds: G.MORNINGS }, ALL = { ...GIFTS, sell: 1.3, seed: 0.7 };   // GIFTS: all but the trader's prices, which are older than the gifts
let HELP = NOBODY;
const dayOf = t => t.n * t.sell / t.every;   // what a grown tree gives, gold a day
// ── what people earn themselves, gold an hour ──
// flat: as it was before SH-116, when every job paid 1,400 to 3,200 whatever its danger.
function flying(ship, flat) {
  const S = SHIPS[ship], jobs = G.jobs.filter(j => j.danger <= S.danger).map(j => flat ? { ...j, pay: j.pay * 2300 / mid(G.bands[j.danger]) } : j), one = j => { const q = G.spoils[j.danger]; return j.pay * (1 - S.lost) - j.way * G.flight.gold + j.fight * q.ships * (q.bounty + q.finds * ASSUME.sold); };
  const secs = j => ASSUME.desk + ASSUME.search + j.way / G.flight.speed + j.fight * S.fight;
  return { hour: 3600 * avg(jobs, one) / avg(jobs, secs), job: avg(jobs, one), mins: avg(jobs, secs) / 60 };
}
// Hours a flyer who only saves up needs to the second ship, and what he earns in ten hours, buying each ship as soon as he can.
function career(flat) {
  let left = 10, all = 0, first = 0; SHIPS.forEach((S, i) => { const next = SHIPS[i + 1], hour = flying(i, flat).hour, t = Math.min(left, next ? G.HULLS[next.hull].cost.credits / hour : left); if (!i) first = t; left -= t; all += t * hour; }); return { first, all };
}
// One harvest after the other on every bed by hand, nights slept through; the crop that pays best. dry: beds without a sprinkler or irrigation.
// field: { beds, dry, trees: [[row of ORCHARD.TREES, how many], ...] } in place of the land of s; trees are grown, and picked on their day.
function handwork(s, field = {}) {
  const L = s.tools, h = G.hand[L], far = s.plots.filter(p => p.homestead), { beds = G.beds.home + sum(s.plots.map(p => p.beds)), dry = Math.max(0, beds - s.home.sprinkler * 8 - HELP.beds), trees = [] } = field, fruit = sum(trees.map(([t, n]) => n * dayOf(t))), picks = sum(trees.map(([t, n]) => n / t.every)), sells = HELP.sell;
  return Math.max(...G.CROPS.map(k => { const c = G.SEEDS[k], work = beds * (h.plant + h.harvest) + dry * c.days * (h.water + ASSUME.refill / G.CAN_HOLDS[L - 1]) + c.days * picks * ASSUME.pick;
    // A day lasts until the bed takes you; what the beds leave of it goes on trees or rocks, sold as planks or bricks: what pays more. There are enough of both on Mira (1,140 and 369, back in 3 and 4 nights).
    const busy = work / ASSUME.hands + ASSUME.trade + far.length * ASSUME.away * (c.days + 1), idle = Math.max(0, c.days * G.daylight - busy);
    const a = c.days * (HELP.seeds * c.cost * HELP.seed + HELP.fert * c.n * c.sell / c.days + HELP.finds * (2 * Math.max(PRICE('plank'), PRICE('brick')) / 2 + G.GOODS.ore.sell) * sells);   // a Fertilizer: a crop a day sooner
    return 3600 * (a + c.days * fruit * sells + beds * ((c.n + 1 + G.LUCK) * c.sell * sells - c.cost * HELP.seed) + sells * idle * Math.max(PRICE('plank') / unitSecs('wood', L), PRICE('brick') / unitSecs('stone', L)) / 2) / (busy + idle + c.days * ASSUME.night); }));
}
const nodeSecs = (node, L) => (Math.max(1, G.NODES[node].hits - L + 1) * G.WORK_GAP + ASSUME.step) / ASSUME.hands;
const unitSecs = (k, L) => { const node = { wood: 'tree', stone: 'rock', ore: 'ore', crystal: 'crystal' }[k]; return nodeSecs(node, L) / mid(G.NODES[node].n) + (k === 'ore' || k === 'crystal' ? ASSUME.cave : 0); };

// ── what an area works, gold a day of work ──
const CROP = G.CROPS.map(k => { const c = G.SEEDS[k]; return { k, day: LAND.field * (c.n * c.sell - c.cost) / c.days, gross: LAND.field * c.n * c.sell / c.days, more: LAND.field * c.sell / c.days }; }).sort((a, b) => b.day - a.day)[0];
const DISH = G.RECIPES.filter(r => r.home === 'mira' && r.id.startsWith('stew')).map(r => r.sell / sum(Object.keys(r.need).map(k => r.need[k] * G.SEEDS[k].sell)))[0];
const PET = G.GOODS[G.ANIMALS.mira.good].sell - G.SEEDS[G.feedOf('mira')[0]].sell, CUT = LAND.makes.wood / 2 * PRICE('plank') + LAND.makes.stone / 2 * PRICE('brick');
function works(s) {
  const n = k => N(s, k), fields = Math.min(n('irrigation'), n('collector')), homes = 2 * n('cottage') + 6 * n('townhouse'); let hands = homes; const manned = k => { const m = Math.min(n(k), Math.floor(hands / THINGS[k].staff)); hands -= m * THINGS[k].staff; return m; };
  const market = manned('market'), inn = manned('inn'), shop = manned('shop'), workshop = manned('workshop'), v = LAND.guests;
  const sold = Math.min(fields, market * LAND.sells), cooked = Math.min(fields - sold, shop * LAND.cooks), guests = Math.min(inn * v.inn, v.wild + v.work * (shop + workshop + market) + v.villa * n('villa') + v.landmark * n('landmark'));
  const by = { fields: fields * CROP.day, dung: Math.min(fields, n('barn') * LAND.dung) * CROP.more, animals: n('barn') * G.STALLS * PET, kitchen: cooked * CROP.gross * (DISH - 1), market: sold * CROP.gross * (G.EXPORT - 1), guests: guests * v.pay, rent: homes * LAND.rent };
  return { by, gold: sum(Object.values(by)), workshop };
}
const DAYS = 60 / LAND.workDay;   // days of work in an hour of play
// Everything an hour. mats: what the workshops' wood and stone are worth, in time not spent in the wood, or sold as planks and bricks.
function income(s, p) {
  const lone = s.areas.filter(a => (a.n.collector || a.n.barn) && !a.n.cottage && !a.n.townhouse).length, idle = (lone * ASSUME.visit + (lone ? p.fly * ASSUME.landing : 0)) / 3600;
  const own = (p.fly * flying(s.ship).hour + (1 - p.fly) * handwork(s)) * Math.max(0, 1 - idle), w = works(s), mats = w.workshop * DAYS * Math.max(CUT, sum(['wood', 'stone'].map(k => LAND.makes[k] * unitSecs(k, s.tools))) * own / 3600);
  return { own, land: w.gold * DAYS, day: w.gold, by: w.by, total: own + w.gold * DAYS, worth: own + w.gold * DAYS + mats, workshop: w.workshop };
}

// ── buying ──
const empty = () => ({ t: 0, spent: 0, areas: [], tools: 1, ship: 0, plots: [], home: { sprinkler: 0 }, stock: { wood: 0, stone: 0 } });
const copy = s => JSON.parse(JSON.stringify(s)), add = (c, d) => { for (const k in d) if (typeof d[k] === 'number') c[k] = (c[k] || 0) + d[k]; };
const priceOf = k => (({ gold, wood, stone, ore, crystal }) => ({ gold, wood, stone, ore, crystal }))(THINGS[k]);
// Clearing a third of an area for a station: its trees and rocks give wood and stone, and cost time.
const third = node => ASSUME.area * G.wild[node] / LAND.sites;
function claim(s, cost) { add(cost, LAND.deed(s.areas.length)); s.areas.push({ st: 0, n: {} }); }
function station(s, a, cost) { add(cost, LAND.station(a.st)); a.st++; for (const [node, k] of [['tree', 'wood'], ['rock', 'stone']]) { cost.secs = (cost.secs || 0) + third(node) * nodeSecs(node, s.tools); s.stock[k] += third(node) * mid(G.NODES[node].n); } }
// Puts a thing where there is power for it, building stations and claiming areas as needed. false: no area is left.
function put(s, k, cost) {
  const t = THINGS[k], room = a => LAND.sites * LAND.power - used(a) >= t.draw && (a.n[k] || 0) < (t.most || Infinity); let a = s.areas.find(room);
  if (!a) { if (s.areas.length >= LAND.areas) return false; claim(s, cost); a = s.areas[s.areas.length - 1]; }
  while (a.st * LAND.power - used(a) < t.draw) station(s, a, cost);
  a.n[k] = (a.n[k] || 0) + 1; add(cost, priceOf(k)); return true;
}
const many = (k, n) => Array(n).fill(k), field = ['irrigation', 'collector'], land = list => (s, c) => list.every(k => put(s, k, c));
const OFFERS = {
  field: land(field), barn: land(['barn']), cottage: land(['cottage']), kitchen: land(['shop', 'cottage']), workshop: land(['workshop', 'cottage']), market: land(['market', ...many('cottage', 2)]), 'market and town house': land(['market', 'townhouse']),
  'market and fields': land(['market', 'townhouse', ...field, ...field]), 'kitchen and fields': land(['shop', 'cottage', ...field, ...field]), inn: land(['inn', ...many('cottage', 2)]), 'inn and town house': land(['inn', 'townhouse']), villa: land(['villa']), 'villa and inn': land(['villa', 'inn', 'cottage', 'cottage']), landmark: land(['landmark']), 'landmark and inns': land(['landmark', 'inn', 'inn', 'townhouse']),
  ship: (s, c, p) => p.fly > 0 && s.ship < SHIPS.length - 1 && (add(c, { gold: G.HULLS[SHIPS[++s.ship].hull].cost.credits }), true),
  tools: (s, c) => s.tools < 3 && (s.tools++, add(c, { gold: 3 * G.LEVELS[s.tools].credits * HELP.forge, ore: 3 * G.LEVELS[s.tools].ore, crystal: 3 * G.LEVELS[s.tools].crystal }), true),   // can, axe, pick
  plot: (s, c) => { const q = G.beds.plots[s.plots.length]; if (!q) return false; s.plots.push(q); add(c, { gold: q.gold, wood: (q.wood || 0) + 2 * (q.plank || 0), stone: (q.stone || 0) + 2 * (q.brick || 0) }); return true; },
  sprinkler: (s, c) => (s.home.sprinkler + 1) * THINGS.sprinkler.draw <= LAND.home && (s.home.sprinkler++, add(c, priceOf('sprinkler')), true),
};
// Hours until it is there: hands for wood, stone and clearing, during which only the land earns; then gold.
function offer(s, p, name, make) {
  const n = copy(s), cost = {}; if (!make(n, cost, p)) return null; let secs = cost.secs || 0;
  for (const k of ['wood', 'stone', 'ore', 'crystal']) { const need = cost[k] || 0, have = n.stock[k] || 0; n.stock[k] = Math.max(0, have - need); secs += Math.max(0, need - have) * unitSecs(k, s.tools); }
  const i = income(s, p), wait = secs / 3600 + Math.max(0, cost.gold - i.land * secs / 3600) / i.total, gain = income(n, p).worth - i.worth;
  return { name, n, cost, wait, secs, gain, back: gain > 1 ? (cost.gold + secs / 3600 * i.own) / gain : Infinity };
}
const has = (s, k) => k === 'deed' ? s.areas.length : k === 'field' ? Math.min(N(s, 'irrigation'), N(s, 'collector')) : N(s, k), done = (s, g) => Object.keys(g.wants).every(k => has(s, k) >= g.wants[k]);

function play(p) {
  let s = empty(), stage = 0; const log = [], marks = [{ name: 'wild', t: 0, i: income(s, p), s }], bought = new Set(), areas = [];
  while (s.t < END) {
    const next = STAGES[stage]; let best = Object.entries(OFFERS).map(([k, f]) => offer(s, p, k, f)).filter(o => o && o.back <= PATIENCE).sort((a, b) => a.back - b.back)[0];
    // The first claim before anything else; then what pays back soon; then what the stage still wants.
    if (next && !(stage && best)) {
      const k = Object.keys(next.wants).find(k => has(s, k) < next.wants[k]);
      best = offer(s, p, k, k === 'deed' ? (n, c) => { claim(n, c); return true; } : OFFERS[k] || ((n, c) => put(n, k, c)));
      if (!best) break;
    }
    if (!best) best = Object.entries(OFFERS).map(([k, f]) => offer(s, p, k, f)).filter(o => o && o.cost.gold > 0).sort((a, b) => a.back - b.back)[0]; if (!best) break;
    const made = income(s, p); best.n.t = s.t + best.wait; best.n.spent = s.spent + best.cost.gold; for (const k of ['wood', 'stone']) best.n.stock[k] += made.workshop * LAND.makes[k] * DAYS * best.wait;
    const was = s; s = best.n; log.push({ t: s.t, ...best, n: undefined }); for (const k in THINGS) if (N(s, k) > N(was, k) || (s.home[k] || 0) > (was.home[k] || 0)) bought.add(k);
    if (s.areas.length > was.areas.length) areas.push(s.t);
    while (STAGES[stage] && done(s, STAGES[stage])) marks.push({ name: STAGES[stage++].name, t: s.t, i: income(s, p), s: copy(s) });
  }
  return { p, log, marks, bought, areas, s };
}

// ── the tables ──
const k0 = v => Math.round(v).toLocaleString('en-US'), h = v => v.toFixed(1), row = (...c) => console.log(c.map((x, i) => i ? String(x).padStart(11) : String(x).padEnd(30)).join(' ')), title = t => console.log('\n' + t);
const runs = PLAYERS.map(play), [fly, half, farm] = runs, claimed = r => r.marks[1].t;
title('Assumptions'); console.log(JSON.stringify(ASSUME).replace(/[{}"]/g, '').replace(/,/g, '  '));
console.log('A day of work: ' + LAND.workDay + ' min of play; stores hold ' + LAND.store + ' days = ' + LAND.store * LAND.workDay + ' min. Crop of the machines: ' + CROP.k + '. No luck, no rain; friends only where it says so; orders, finds in the wild and story pay are left out.');
console.log('Jobs offered by the ten stations, by stars: ' + JSON.stringify(G.stars) + '. Seconds a bed: planting ' + G.hand[1].plant.toFixed(2) + ', watering ' + G.hand[1].water.toFixed(2) + ', harvest ' + G.hand[1].harvest.toFixed(2) + ', measured in the game.');
row('A ship', 'price', 'danger', 'min a job', 'gold a job', 'an hour'); SHIPS.forEach((S, i) => { const f = flying(i); row(S.hull, k0((G.HULLS[S.hull].cost || {}).credits || 0), 'to ' + S.danger, h(f.mins), k0(f.job), k0(f.hour)); });
row('By hand on the farm', 'beds', 'tools', 'an hour'); { const s = empty(); for (const [n, t] of [[0, 1], [1, 1], [2, 2], [4, 3]]) { s.plots = G.beds.plots.slice(0, n); s.tools = t; row('', G.beds.home + sum(s.plots.map(q => q.beds)), t, k0(handwork(s))); } }
// One large field at home: ground bought in steps, worked by hand, without and with sprinklers over every bed.
const big = [], postGold = k => G.PIECES[k].cost.credits, perBed = k => postGold(k) / ((2 * G.PIECES[k].reach + 1) ** 2 - 1); title('One large field at home, by hand, gold an hour'); row('beds', 'tools', 'the step', 'no sprinkler', 'small ones', 'their gold', 'large ones', 'their gold', 'back in h');
{ const at = (n, t, n_ = 0) => handwork({ ...empty(), tools: t }, { beds: n - n_, dry: n_ ? 0 : n }), posts = (n, k) => Math.ceil(n / (2 * G.PIECES[k].reach + 1) ** 2);
  [0, ...G.STEPS.gold].forEach((gold, i) => { const n = G.beds.home + i * G.STEPS.beds, t = Math.min(3, 1 + i), few = posts(n, 'sprinkler'), wide = posts(n, 'sprinkler_big'), small = at(n, t, few), less = n - G.STEPS.beds, before = i && at(less, t, posts(less, 'sprinkler')), q = { n, hour: at(n, t), small, large: at(n, t, wide), few: few * postGold('sprinkler'), wide: wide * postGold('sprinkler_big'), back: i && gold / (small - before) }; big.push(q); row(n, t, k0(gold), k0(q.hour), k0(small), k0(q.few), k0(q.large), k0(q.wide), i ? h(q.back) : ''); }); }   // back: with small sprinklers over old and new beds
title('Income at each stage (gold an hour of play = own work + land; a day of work; the stores when full; the workshops\' wood and stone not counted)'); row('', 'own work', 'land', 'together', 'a day away', '3 days away');
for (const r of runs) for (const m of r.marks) row(r.p.id + ', ' + m.name, k0(m.i.own), k0(m.i.land), k0(m.i.total), k0(m.i.day), k0(m.i.day * LAND.store));
title('Hours of play from the first claim, gold spent since then, areas'); row('', ...PLAYERS.flatMap(p => [p.id, 'gold', 'areas']));
STAGES.forEach((g, i) => row(g.name, ...runs.flatMap(r => { const m = r.marks[i + 1]; return m ? [h(m.t - claimed(r)), k0(m.s.spent), m.s.areas.length] : ['never', '', '']; }))); row('(the deed itself, from nothing)', ...runs.flatMap(r => [h(claimed(r)), '', '']));
title('Areas owned after so many hours'); row('', ...[1, 2, 4, 6, 8, 12, 16, 20, 24].map(t => t + ' h')); for (const r of runs) row(r.p.id, ...[1, 2, 4, 6, 8, 12, 16, 20, 24].map(t => r.areas.filter(a => a <= t).length));
if (process.argv.includes('log')) for (const r of runs) { title('What ' + r.p.id + ' buys'); for (const b of r.log) row(b.name, h(b.t), k0(b.cost.gold), 'wait ' + b.wait.toFixed(2), 'back ' + h(b.back)); }

// What each thing is worth: a land without slack, and the same without one of it. Every settler has work, every guest a bed.
title('What a thing earns: a whole land with everything in it, and the same with one of it less'); row('', 'draw', 'gold', 'wood', 'stone', 'a day', 'a day/power', 'back in h');
const whole = Object.assign(empty(), { tools: 2, ship: 1, plots: G.beds.plots, home: { sprinkler: 1 }, areas: [{ irrigation: 5, collector: 5, barn: 2 }, { irrigation: 4, collector: 4, barn: 1, shop: 1, cottage: 1 }, { townhouse: 3, market: 1, inn: 1, workshop: 1 }, { landmark: 1, inn: 2 }, { villa: 1, inn: 1 }].map(n => ({ st: 3, n })) }), less = {};
for (const k in THINGS) {
  const s = copy(whole), c = priceOf(k), a = s.areas.find(a => a.n[k]), i = income(whole, PLAYERS[1]), secs = ['wood', 'stone', 'ore', 'crystal'].reduce((n, m) => n + (c[m] || 0) * unitSecs(m, 2), 0); if (a) a.n[k]--; else s.home[k]--;
  const gain = (i.worth - income(s, PLAYERS[1]).worth) / DAYS; less[k] = { gain, per: gain / THINGS[k].draw, back: (c.gold + secs / 3600 * i.own) / (gain * DAYS) };
  row(THINGS[k].name, THINGS[k].draw, k0(c.gold), k0(c.wood || 0), k0(c.stone || 0), k0(gain), h(less[k].per), h(less[k].back));
}
// Whole areas of one kind, 60 power, gold a day.
title('Areas of 60 power, each alone'); const plan = (name, n) => { const s = empty(); s.areas = [{ st: 3, n }]; const day = works(s).gold; row(name, 'power ' + used(s.areas[0]), k0(day)); return day; };
const alone = [plan('7 fields', { irrigation: 7, collector: 7 }), plan('6 barns', { barn: 6 }), plan('20 cottages', { cottage: 20 }), plan('6 shops, 6 cottages', { shop: 6, cottage: 6 }), plan('3 markets, 2 town houses', { market: 3, townhouse: 2 }), plan('3 inns, 2 town houses', { inn: 3, townhouse: 2 }), plan('landmark, inn, 2 town houses', { landmark: 1, inn: 1, townhouse: 2 })];
const mixes = [plan('5 fields, 2 barns', { irrigation: 5, collector: 5, barn: 2 }), plan('4 fields, barn, shop, 4 cottages', { irrigation: 4, collector: 4, barn: 1, shop: 1, cottage: 4 }), plan('4 fields, market, 4 cottages', { irrigation: 4, collector: 4, market: 1, cottage: 4 })];

// Lands of five areas: does trade beside farms stand up to farms alone?
title('Five areas'); const farms = { irrigation: 5, collector: 5, barn: 2 }, lands = (name, list) => { const s = empty(); s.areas = list.map(n => ({ st: 3, n })); const day = works(s).gold; row(name, 'power ' + sum(s.areas.map(used)), k0(day)); return day; };
const five = lands('5 farms', Array(5).fill(farms)), trade = lands('4 farms, 1 town of trade', [...Array(4).fill(farms), { market: 2, shop: 1, townhouse: 2, cottage: 2 }]);

// How much hangs on the guesses: the flyer's hours over the farmer's, first claim to each stage.
title('If the guesses are off: a flyer\'s income for one of a farmer\'s before the first claim, then his hours for one of the farmer\'s, first claim to each stage'); row('', 'income', ...STAGES.slice(1).map(g => g.name));
const over = (name, change) => { const keep = { ...ASSUME }, fights = SHIPS.map(S => S.fight); change(); const [a, b] = [PLAYERS[0], PLAYERS[2]].map(play); Object.assign(ASSUME, keep); SHIPS.forEach((S, i) => { S.fight = fights[i]; }); row(name, (a.marks[0].i.total / b.marks[0].i.total).toFixed(2), ...STAGES.slice(1).map((g, i) => a.marks[i + 2] && b.marks[i + 2] ? ((a.marks[i + 2].t - claimed(a)) / (b.marks[i + 2].t - claimed(b))).toFixed(2) : 'never')); };
const pace = f => () => { ASSUME.desk *= f; ASSUME.search *= f; SHIPS.forEach(S => { S.fight *= f; }); };
over('as assumed', () => {}); over('jobs take a quarter longer', pace(1.25)); over('jobs take a quarter less', pace(0.75)); over('hands work 40 % of the time', () => { ASSUME.hands = 0.4; }); over('hands work 60 % of the time', () => { ASSUME.hands = 0.6; }); over('all finds are sold', () => { ASSUME.sold = 1; });

// ── the orchard ──
// A tree beside the 4 beds it takes, and a whole field of each. bedDay: the best crop of that world by hand, gold a bed and day, its seed paid.
const TOOLS = { ...empty(), tools: 3 }, BEDS = 336, bedDay = world => Math.max(...Object.values(G.SEEDS).filter(c => c.home === world).map(c => ((c.n + 1 + G.LUCK) * c.sell - c.cost) / c.days)), TREES = ORCHARD.TREES, beside = t => dayOf(t) / 4 / bedDay(t.world), flies = Math.max(...SHIPS.map((S, i) => flying(i).hour));
title('Fruit trees: gold a day, against the 4 beds they take; the sapling is back so many days after the first fruit'); row('', 'sapling', 'first fruit', 'every', 'a harvest', 'a day', 'of 4 beds', 'back in'); for (const t of TREES) row(t.name + ', ' + t.world + ', ' + t.use, k0(t.sapling), t.days + ' d', t.every + ' d', k0(t.n * t.sell), k0(dayOf(t)), beside(t).toFixed(2), h(t.sapling / dayOf(t)) + ' d');
title('An orchard beside beds, by hand, best tools, gold an hour with the wood cut in what is left of the day (Mira; best ship ' + k0(flies) + ')'); row('', 'trees only', 'their beds', 'beds to ' + BEDS, 'and watered');
const mira = TREES.filter(t => t.world === 'mira'), of = (list, n) => list.map(t => [t, n / list.length]), full = ORCHARD.most, hands = (trees, beds, dry) => handwork(TOOLS, { beds, dry, trees });
for (const [name, list, n] of [['no tree', mira, 0], ...mira.map(t => [full + ' ' + t.name, [t], full]), [full + ' trees, of each a third', mira, full], ['40 trees, of each a third', mira, 40], [BEDS / 4 + ' trees, of each a third', mira, BEDS / 4]]) row(name, k0(hands(of(list, n), 0, 0)), k0(hands([], 4 * n, 4 * n)), k0(hands(of(list, n), BEDS - 4 * n, BEDS - 4 * n)), k0(hands(of(list, n), BEDS - 4 * n, 0)));
const dearest = TREES.reduce((a, t) => dayOf(t) > dayOf(a) ? t : a), whole_ = hands([[dearest, full]], 0, 0);

// ── the rules ──
const befriended = help => { HELP = help; const l = PLAYERS.map(play); HELP = NOBODY; return l; }, helped = befriended(GIFTS), slower = (l, i) => (l[0].marks[i + 2].t - claimed(l[0])) / (l[2].marks[i + 2].t - claimed(l[2]));
for (const [name, l] of [['every friend\'s gifts, without the trader\'s prices', helped], ['every friend there is, the trader\'s prices with them', befriended(ALL)]]) { title('With ' + name + ': own work an hour, hours from the first claim to each stage'); l.forEach((r, i) => row(r.p.id, k0(r.marks[0].i.own), 'was ' + k0(runs[i].marks[0].i.own), ...r.marks.slice(2).map(m => h(m.t - claimed(r))))); row('a flyer\'s hours for one', '', '', ...STAGES.slice(1).map((g, i) => slower(l, i).toFixed(2))); }
title('Checks'); let bad = 0; const ck = (ok, t) => { console.log((ok ? 'GREEN  ' : 'FAIL   ') + t); if (!ok) bad++; };
for (const r of runs) { ck(r.marks.length === STAGES.length + 1, r.p.id + ': reaches every stage'); const w = r.log.reduce((a, b) => b.wait > a.wait ? b : a); ck(w.wait <= 3, r.p.id + ': never waits more than 3 h for the next thing (longest ' + h(w.wait) + ' h, ' + w.name + ')'); ck(r.s.t >= END, r.p.id + ': has something to buy for ' + END + ' h (' + r.areas.length + ' of ' + LAND.areas + ' areas)'); }
for (const [i, r] of helped.entries()) { ck(r.marks.length === STAGES.length + 1 && r.s.t >= END, r.p.id + ', with friends\' gifts: reaches every stage and has something to buy for ' + END + ' h'); const a = r.marks[0].i.own / runs[i].marks[0].i.own; ck(a >= 1 && a <= 1.15, r.p.id + ': the gifts make own work worth ' + a.toFixed(2) + ' times as much, never more than 1.15'); }
STAGES.slice(1).forEach((g, i) => { const q = slower(helped, i); ck(q <= 1.5 && q >= 1 / 1.5, 'with friends\' gifts, to ' + g.name + ': flying takes ' + q.toFixed(2) + ' times as long as farming'); });
STAGES.forEach((g, i) => { const a = fly.marks[i + 1], b = farm.marks[i + 1]; if (!a || !b) return; const q = (a.t - fly.marks[i].t) / (b.t - farm.marks[i].t), e = fly.marks[i].i.total / farm.marks[i].i.total; ck(q <= 1.5 && q >= 1 / 1.5, 'to ' + g.name + ': flying takes ' + q.toFixed(2) + ' times as long as farming (income before it: ' + e.toFixed(2) + ' times)'); ck(e <= 1.5 && e >= 1 / 1.5, 'before ' + g.name + ': flying and farming earn within 1.5 of each other'); });
// Every order of up to 7 steps of building and tearing down in one area: nobody ends with more than he began, whatever stands.
{ let worst = 0; const kinds = ['station', ...Object.keys(THINGS)], back = (c, b) => ({ gold: Math.floor((c.gold || 0) * b.gold), wood: (c.wood || 0) * b.wood, stone: (c.stone || 0) * b.stone, ore: c.ore || 0, crystal: c.crystal || 0 });
  const go = (a, purse, depth) => { worst = Math.max(worst, ...Object.values(purse)); if (!depth) return; const pay = (c, sign) => { const q = { ...purse }; for (const k in q) q[k] += sign * (c[k] || 0); return q; };
    for (const k of kinds) { if (k === 'station') { if (a.st < LAND.sites) go({ ...a, st: a.st + 1 }, pay(LAND.station(a.st), -1), depth - 1); if (a.st && (a.st - 1) * LAND.power >= used(a)) go({ ...a, st: a.st - 1 }, pay(back(LAND.station(a.st - 1), LAND.back), 1), depth - 1); continue; }
      const n = a.n[k] || 0; if (a.st * LAND.power - used(a) >= THINGS[k].draw) go({ ...a, n: { ...a.n, [k]: n + 1 } }, pay(priceOf(k), -1), depth - 1); if (n) go({ ...a, n: { ...a.n, [k]: n - 1 } }, pay(back(priceOf(k), LAND.back), 1), depth - 1); } };
  go({ st: 0, n: {} }, { gold: 0, wood: 0, stone: 0, ore: 0, crystal: 0 }, 6); ck(worst <= 0, 'building and tearing down never makes gold or materials (every order of 6 steps)');
  ck(G.STALLS * G.ANIMAL_PRICE < THINGS.barn.gold, 'a barn costs more than its animals alone'); }
ck(G.CROPS.every(k => G.SEEDS[k].cost < G.SEEDS[k].n * G.SEEDS[k].sell), 'every crop pays for its seed'); ck(!Object.values(THINGS).some(t => t.gold != null && !(t.gold > 0)), 'nothing is free');
{ const now = career(), was = career(true), late = now.first / was.first, sum10 = now.all / was.all; ck(late <= 1.2, 'the first better ship comes at most a fifth later than with one pay for all jobs (' + now.first.toFixed(2) + ' h, was ' + was.first.toFixed(2) + ')'); ck(Math.abs(sum10 - 1) <= 0.15, 'ten hours of jobs bring what they did, give or take 15 % (' + k0(now.all) + ', was ' + k0(was.all) + ')');
  const by = Object.keys(G.bands).map(d => mid(G.bands[d])); ck(by.every((m, i) => !i || m > by[i - 1]), 'a more dangerous job pays more'); }
{ const top = big[big.length - 1], best = flying(SHIPS.length - 1).hour, whole = sum(G.STEPS.gold) + top.few, ship = G.HULLS[SHIPS[SHIPS.length - 1].hull].cost.credits; ck(top.n === G.STEPS.most, 'the steps lead to ' + G.STEPS.most + ' beds');
  ck(top.hour <= best, top.n + ' beds by hand earn no more than flying the best ship (' + k0(top.hour) + ' against ' + k0(best) + ')'); ck(whole >= ship, 'all of it under sprinklers costs no less than that ship (' + k0(whole) + ' against ' + k0(ship) + ')'); ck(top.large <= 1.5 * best, 'and earns no more than half as much again as it (' + (top.large / best).toFixed(2) + ' times)');
  ck(big.slice(1).every((b, i) => b.back > 0 && b.back <= 8 && (!i || b.back > big[i].back)), 'every step pays back later than the one before, the last within 8 h (' + h(top.back) + ')'); ck(perBed('sprinkler_big') > perBed('sprinkler') && top.large > top.small, 'a large sprinkler costs more for each bed than a small one, and leaves more beds to sow'); }
// every world has its three, every field is there, no id or fruit twice; then what the plan asks of the numbers
{ const WORLDS = ['mira', 'dusk', 'cinder', 'sorn', 'vesper', 'selene'], AIM = { early: [1.25, 5, 2], steady: [1.5, 8, 3], rare: [1.8, 14, 5] }, whole = v => Number.isInteger(v) && v > 0, colour = v => Number.isInteger(v) && v >= 0 && v <= 0xffffff;
  ck(TREES.length === 18 && WORLDS.every(w => TREES.filter(t => t.world === w).map(t => t.use).join() === 'early,steady,rare'), 'every world has an early, a steady and a rare fruit tree');
  const lacks = TREES.filter(({ id, name, fruit, line, sapling, days, every, n, sell, thirsty, look: L }) => !(id && name && line && fruit.length === 3 && fruit.every(Boolean) && [sapling, days, every, n, sell, L.fruit.n].every(whole) && typeof thirsty === 'boolean' && L.crown && L.tall > 0 && L.wide > 0 && L.fruit.r > 0 && L.fruit.shape && L.leaf.length === 3 && [...L.leaf, L.bark, L.bloom, L.fruit.c, L.fruit.c2].every(colour)));
  ck(!lacks.length, 'every field of every fruit tree is there' + lacks.map(t => ', not: ' + t.id).join('')); const fruits = TREES.map(t => t.fruit[0]), others = Object.keys(G.GOODS).filter(k => !G.GOODS[k].fruit); ck(new Set(TREES.map(t => t.id)).size === 18 && new Set([...fruits, ...Object.keys(G.SEEDS), ...others]).size === 18 + Object.keys(G.SEEDS).length + others.length, 'no fruit tree and no fruit has the name of another good');
  ck(WORLDS.every(w => new Set(TREES.filter(t => t.world === w).map(t => t.look.crown)).size === 3), 'the three of a world have three outlines');
  for (const use in AIM) { const l = TREES.filter(t => t.use === use), q = l.map(beside), [aim, days, every] = AIM[use]; ck(l.every(t => t.days === days && t.every === every) && q.every(v => Math.abs(v / aim - 1) <= 0.15), use + ' fruit trees give about ' + aim + ' times their 4 beds (' + Math.min(...q).toFixed(2) + ' to ' + Math.max(...q).toFixed(2) + ')'); }
  ck(whole_ <= flies, 'a whole orchard by hand, ' + full + ' of the dearest tree, earns no more than the best ship (' + k0(whole_) + ' against ' + k0(flies) + ')'); }
const all = new Set(runs.flatMap(r => [...r.bought])); ck(Object.keys(THINGS).every(k => all.has(k)), 'every thing is bought by somebody' + Object.keys(THINGS).filter(k => !all.has(k)).map(k => ', not: ' + k).join(''));
for (const k in less) { const most = THINGS[k].luxury ? 40 : 10; ck(less[k].back > 0 && less[k].back <= most, THINGS[k].name + ' is worth its power: back within ' + most + ' h (' + h(less[k].back) + ')'); }
{ const most = Math.max(...alone), best = Math.max(...mixes); ck(best >= most, 'no area of one kind alone beats a mixed one (' + k0(most) + ' against ' + k0(best) + ')'); ck(trade > five && trade < 1.5 * five, 'a town beside farms earns more than farms alone, and not half as much again (' + k0(trade) + ' against ' + k0(five) + ')'); }
console.log(bad ? 'WORLD SIM FAILED (' + bad + ')' : 'WORLD SIM GREEN'); process.exit(bad ? 1 : 0);
