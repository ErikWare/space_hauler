// The people who notice (content/neighbours.js), played in the built game without a screen:  node tools/world_demo/check_neighbours.js     exit 1 names what is wrong
globalThis.__HARNESS_HEADLESS__ = true; const fs = require('fs'), path = require('path'), html = fs.readFileSync(path.join(__dirname, '../../game.html'), 'utf8'); (0, eval)(html.match(/<script>([\s\S]*?)<\/script>/)[1] + ';globalThis.N = NEIGHBOURS; globalThis.ORCHARD = ORCHARD; globalThis.ICONS = [ITEM_ICON_GLYPH, ITEM_ICON_LABEL]; globalThis.CONFIG = CONFIG;');
const fails = [], ck = (c, m) => { if (!c) fails.push(m); }, O = OVERWORLD, copy = o => JSON.parse(JSON.stringify(o)), KEYS = Object.keys(O.WORLD_DEFS), { PLACES, WORLDS, SHARED } = N; Math.random = (a => () => (a = a * 16807 % 2147483647) / 2147483647)(7);

// ── the lines ──
const rows = []; for (const [k, places] of Object.entries(WORLDS)) for (const [place, R] of Object.entries(places)) { ck(PLACES.includes(place), k + ': no place in life ' + place); for (const kind in R.news || {}) for (const l of R.news[kind]) rows.push([k, place, kind, l]); for (const l of [...(R.greet || []), ...(R.late || []), ...(R.first ? [R.first] : []), ...(R.now || []).map(q => q[2])]) rows.push([k, place, '', l]); }
for (const [k, place, kind, l] of rows) {
  ck(!/where (have|were) you|your fault|should have|too late|careful|forgot|repair bill|\bfee\b/i.test(l), k + ' ' + place + ': blames or asks: ' + l); ck(l.length <= (place === 'dock' ? 88 : 110), k + ' ' + place + ': too long (' + l.length + '): ' + l); ck(!/—/.test(l), 'a dash: ' + l);
  for (const [, word] of l.matchAll(/\{(\w+)\}/g)) ck(word === 'v' ? /\{v\}/.test(SHARED[kind]) : ['goods', 'Goods', 'from'].includes(word) && kind === 'cargo', k + ' ' + place + ': no word for {' + word + '} in ' + l);
}
ck(new Set(rows.map(q => q[3])).size === rows.length, 'a line stands there twice');
for (const k of KEYS) { const D = (WORLDS[k] || {}).dock; ck(D && D.first && D.greet.length > 2 && D.late.length > 1 && Object.keys(D.news).length === 8, k + ': the dock hand has too little to say'); }
for (const k of KEYS) for (const p of PLACES) { const { news = {} } = WORLDS[k][p] || {}, n = p === 'dock' ? 3 : 2; ck(Object.keys(news).length === 8 && Object.keys(news).every(q => SHARED[q] && news[q].length === n), k + ' ' + p + ': eight things, ' + n + ' lines each'); }
// Nobody says what somebody else says, and every line fits its box: four rows of 280 px in the card beside a face, three in the bubble (drawSaid makes it as narrow as it can), no last row of a single word. Widths of Helvetica, a thousandth of its size each, from the space on.
const WIDE = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584], wrap = (text, size, max) => { const out = []; let line = ''; for (const word of text.split(' ')) { const l = line ? line + ' ' + word : word; if ([...l].reduce((n, c) => n + (WIDE[c.charCodeAt(0) - 32] || 556), 0) * size / 1000 > max) { out.push(line); line = word; } else line = l; } return [...out, line]; };
const inBubble = text => { let wide = 224; const n = wrap(text, 14, wide).length; while (wrap(text, 14, wide - 12).length === n) wide -= 12; return wrap(text, 14, wide); };
{
  const said = Object.entries(WORLDS).flatMap(([k, P]) => Object.entries(P).flatMap(([p, R]) => [...Object.values(R.news || {}).flat().map(l => [k, p, l, p === 'dock']), ...[...(R.greet || []), ...(R.late || []), ...(R.first ? [R.first] : [])].map(l => [k, p, l, true]), ...[...(R.gives || []), ...(R.story || []).flat(), ...(R.keepsake || []).slice(1), ...(R.now || []).map(q => q[2])].map(l => [k, p, l, false])]));
  for (const [k, p, l, bubble] of said) { ck(html.split(l.replace(/'/g, "\\'")).length === 2, k + ' ' + p + ': stands in the game twice: ' + l); const text = l.replace(/\{v\}|\{goods\}|\{Goods\}|\{from\}/g, q => q === '{v}' ? 'Dusk Station' : q === '{from}' ? 'Vesper' : 'Snow turnips'), rows = bubble ? inBubble(text) : wrap(text, 13, 280); ck(rows.length <= (bubble ? 3 : 4), k + ' ' + p + ': ' + rows.length + ' rows: ' + l); if (!l.includes('{') && k !== 'mira') ck(rows.length === 1 || rows[rows.length - 1].includes(' '), k + ' ' + p + ': one word alone in the last row: ' + l); }
}
for (const k in WORLDS) for (const [p, R] of Object.entries(WORLDS[k])) for (const [n, job] of R.now || []) ck(O.WORLD_DEFS[k].quests[job] && O.WORLD_DEFS[k].folk[PLACES.indexOf(p)].chat[n], k + ' ' + p + ': no such job or line');

// ── the fruit of content/orchard.js: a good, two icons and the words of everybody who likes it, for each of the 18 ──
{
  const { TREES, GOODS } = ORCHARD, [GLYPH, LABEL] = ICONS, KINDS = ['early', 'steady', 'rare', 'away'], marks = new Set(), lines = Object.entries(N.FRUIT).flatMap(([p, F]) => { ck(PLACES.includes(p) && Object.keys(F).join() === KINDS.join(), 'fruit, ' + p + ': a line for each of ' + KINDS); return Object.values(F); });
  ck(TREES.length === 18 && Object.keys(GOODS).length === 18 && lines.length > 0 && new Set(lines).size === lines.length, 'eighteen fruits, and no line about them twice');
  for (const l of lines) ck(/\{[Gg]oods\}/.test(l) && !/—|where (have|were) you|too late|careful|forgot/i.test(l) && html.split(l.replace(/'/g, "\\'")).length === 2, 'fruit: ' + l);
  for (const t of TREES) {
    const id = t.fruit[0], g = GOODS[id]; ck(g && g.name === t.name && g.plural && g.em && g.sell === t.sell && g.home === t.world && g.onePrice === true && g.afterPick === true && !O.SEEDS[id], id + ': its good');
    for (const k of [id, t.id]) { ck(GLYPH[k] && LABEL[k] && !/undefined|NaN/.test(GLYPH[k]) && !marks.has(GLYPH[k]), k + ': no icon of its own'); marks.add(GLYPH[k]); }
    for (const [p, F] of Object.entries(N.FRUIT)) for (const kind of [g.fruit, 'away']) { const text = F[kind].replace(/\{goods\}/g, g.plural.toLowerCase()).replace(/\{Goods\}/g, g.plural[0] + g.plural.slice(1).toLowerCase()).replace(/\{from\}/g, O.WORLD_DEFS[g.home].name); ck(!/[{}]|undefined/.test(text) && wrap(text, 13, 280).length <= 4, id + ', ' + p + ': ' + text); }
  }
}

// ── the game ──
const S = () => { GAME.init(); const s = GAME.state; Object.assign(s, { onPlanet: false, docked: false }); return s; }, w = () => O._world(), run = (s, secs) => { for (let i = 0; i < secs * 20; i++) O.tick(0.05, s); };
// Lands and stands still until the dock hand has spoken. The words, and after how many seconds.
const land = (s, k = 'mira') => { O.land(s, k); let t = 0; for (; t < 12 && !(w().hail || {}).text; t += 0.05) O.tick(0.05, s); const h = w().hail; ck(h && h.text && t < 8, k + ': nothing was called over within 8 s'); return h ? h.text : ''; };
const lift = s => { run(s, 6); s.t += 0.001; w().dlg = null; w().launching = true; w().fadeDir = 1; for (let i = 0; i < 40 && s.onPlanet; i++) O.tick(0.05, s); ck(!s.onPlanet, 'the ship did not lift off'); };
// Everything somebody says when spoken to, until the talk is over; choices are declined.
const talk = (s, slot) => { const n = w().npcs.find(n => n.def.slot === slot), out = []; O._doAction(w(), s, { type: 'talk', ent: n }); for (let i = 0; i < 30 && w().dlg; i++) { const d = w().dlg; if (d.choices) { w().dlg = null; const c = d.choices[d.choices.length - 1][1]; if (c) c(); } else { out.push(...d.lines); w().dlg = null; if (d.then) d.then(); } } return out; };
const says = (k, place, kind, text) => { const l = (WORLDS[k][place].news || {})[kind] || []; return l.some(t => new RegExp('^' + t.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{\w+\}/g, '.+') + '$').test(text.replace(/\b([Aa])n (?=[AEIOU])/g, '$1 '))); };
const none = (s, text, k = 'mira') => ck(WORLDS[k].dock.greet.includes(text), k + ': nothing new, yet: ' + text), done = s => { for (const q in w().def.quests) w().sv.quests[q] = 2; w().sv.flags.rule_told = 1; w().sv.flags['gift_' + w().def.folk[7].id] = 1; };
const HEALTH = s => { s.hp.hull = s.hp.hullMax * 0.4; s.hp.armor = s.hp.armorMax * 0.3; };

for (const k of KEYS) {
  const s = S(); ck(land(s, k) === WORLDS[k].dock.first, k + ': the first landing has a line of its own'); done(s); lift(s); land(s, k); run(s, 7); ck(!w().hail, k + ': the line stays for ever'); lift(s); none(s, land(s, k), k); lift(s);
  const away = Object.keys(O.SEEDS).find(c => O.SEEDS[c].home !== k), kinds = {
    hurt: () => HEALTH(s), lost: () => { GAME.onShipDestroyed(); }, ship: () => { s.ships.push({ ...copy(s.ships[0]), id: 77, hullKey: 'atlas' }); s.activeShipId = 77; }, cargo: () => { s.planetCargo[away] = 40; }, away: () => { s.t += 1201; },
    sector: () => { s.sectors[0].paid = true; }, deep: () => { s.maxDangerReached++; }, station: () => { ForgeWorld.getStations().find(q => !q.discovered).discovered = true; } };
  for (const kind in kinds) { kinds[kind](); s.onPlanet = false; const text = land(s, k); ck(says(k, 'dock', kind, text), k + ', ' + kind + ': ' + text); ck(!/[{}]|undefined|null/.test(text), 'a gap in: ' + text); lift(s); none(s, land(s, k), k); ck(!talk(s, 6).some(t => says(k, 'dock', kind, t)), k + ', ' + kind + ': said twice'); lift(s); }
  ck(s.hp.hull === s.hp.hullMax, k + ': she is mended at once'); const { last, news, told } = s.overworld[k]; ck(JSON.stringify({ last, news, told }).length < 1100, k + ': ' + JSON.stringify({ last, news, told }).length + ' characters in the save');
}

{ const s = S(), said = new Set(); land(s); lift(s); for (let i = 0; i < 3; i++) { HEALTH(s); said.add(land(s)); lift(s); } ck(said.size === 3 && [...said].every(t => says('mira', 'dock', 'hurt', t)), 'three hard flights, three lines: ' + [...said]); }
for (const k of KEYS) { // everybody hears of everything they care about, once each, a thing a talk; the second time it happens they have other words
  const s = S(); land(s, k); done(s); const { sv } = w(), abroad = Object.keys(O.SEEDS).find(c => O.SEEDS[c].home !== k), rings = KEYS.filter(q => q !== k); lift(s); const heard = PLACES.map(() => new Map());
  const things = [() => HEALTH(s), () => GAME.onShipDestroyed(), () => { s.ships[0].hullKey = ['atlas', 'nox_eclipse'][+(s.ships[0].hullKey === 'atlas')]; }, () => { s.planetCargo[abroad] = (s.planetCargo[abroad] | 0) + 9; }, () => { s.t += 1300; }, () => { s.sectors.find(q => !q.paid).paid = true; }, () => { s.maxDangerReached++; }, () => { ForgeWorld.getStations().find(q => !q.discovered).discovered = true; }, () => { s.level++; }, () => { s.capturedOutpostCount++; }];
  const here = [() => { sv.stats.orders = (sv.stats.orders | 0) + 1; }, () => { sv.stats.harvest = 9; }, () => { sv.house++; }, () => { sv.barn.push({ name: ['Clover', 'Moss'][sv.barn.length], fed: 0, due: 0, ready: 0, love: 0 }); }, () => { sv.town[sv.town.lamps ? 'stall' : 'lamps'] = sv.day; }, () => { const q = rings.shift(); s.overworld[q] = { flags: { ['relic_ring_' + q]: 1 } }; }];
  for (let turn = 0; turn < 2; turn++) for (const f of [...things, ...here]) { const inside = here.includes(f); if (!inside) { f(); s.onPlanet = false; land(s, k); } else { land(s, k); f(); lift(s); land(s, k); } run(s, 7);
    PLACES.forEach((p, slot) => { for (let n = 0; n < 5; n++) for (const t of talk(s, slot)) for (const kind in WORLDS[k][p].news) if (says(k, p, kind, t)) { const m = heard[slot]; ck(!m.has(t), k + ' ' + p + ' said it twice: ' + t); m.set(t, kind); } }); lift(s); }
  PLACES.forEach((p, slot) => { const got = new Set(heard[slot].values()); for (const kind in WORLDS[k][p].news) if (slot !== 6 && kind !== 'job') ck(got.has(kind), k + ' ' + p + ' never spoke of ' + kind); });
  const twice = [...heard[0].values()].filter(k => k === 'hurt').length; ck(twice === 2, k + ': the farmer has two lines for a hard flight, heard ' + twice);
}

{ // the other jobs: whoever it was done for does not hear of it from themselves; small talk that a job has made untrue
  const s = S(); land(s); done(s); const { sv } = w(), Q = Object.keys(w().def.quests); for (const q of Q) sv.quests[q] = 0; lift(s); land(s); const small = slot => { const out = new Set(); for (let i = 0; i < 9; i++) talk(s, slot).forEach(t => out.add(t)); return [...out].join(' / '); };
  sv.quests.q_carrots = 2; sv.quests.q_stone = 2; sv.quests.q_wood = 1; ck(/Bridge creaks/.test(small(8)), 'the bridge creaks before Holt has his wood'); sv.quests.q_wood = 2; ck(!/Bridge creaks/.test(small(8)) && /does not creak/.test(small(8)), 'and does not after'); sv.quests.q_core_mira = 2; lift(s); land(s);
  ck(talk(s, 8).some(t => /Tessa|Mayor Holt/.test(t)), 'Juno has heard whom it was done for'); sv.quests.q_stone = 0; lift(s); land(s); talk(s, 8); sv.quests.q_stone = 2; lift(s); land(s); ck(!talk(s, 1).some(t => /Bram/.test(t)), 'Bram talks of himself'); ck(!talk(s, 1).some(t => /Forge is cold/.test(t)), 'his forge is warm');
}

// ── nothing gets less, however long one stays away ──
for (const [mins, lost] of [[1], [20], [400], [400, true]]) for (const k of KEYS) {
  const s = S(); land(s, k); const { sv } = w(), D = w().def; D.folk.forEach((f, i) => { sv.friend[f.id] = 4 + i * 4; }); Object.assign(sv.inv, { [D.crops[0]]: 7, wood: 5 }); sv.orders = [{ kind: 'crop', who: 'x', k: D.crops[0], n: 5, pay: 50, until: sv.day + 3 }]; s.planetCargo.wood = 3; s.seedBag[D.crops[1]] = 4; run(s, 7); lift(s);
  const see = () => copy([sv.friend, sv.inv, sv.orders, sv.crops, sv.tilled, sv.barn, sv.chest, sv.day, sv.time, s.planetCargo, s.seedBag, sv.quests, sv.plots]), was = see(), gold = s.credits; s.t += mins * 60; if (lost) GAME.onShipDestroyed(); const text = land(s, k), now = see(); now[8] = was[8] = 0;
  ck(Object.keys(was[0]).every(id => now[0][id] >= was[0][id]), k + ': a friend less'); now[0] = was[0];
  ck(JSON.stringify(now) === JSON.stringify(was), k + ', ' + mins + ' min' + (lost ? ' and a lost ship' : '') + ': something has changed'); ck(says(k, 'dock', lost ? 'lost' : 'away', text) === (lost || mins >= 20), k + ', ' + mins + ' min: ' + text); ck(s.credits === gold - (lost ? Math.min(gold, CONFIG.defeatPenalty) : 0), k + ': the money');
}
{ // a save, back and forth, and one with rubbish in it
  const s = S(); land(s); HEALTH(s); s.onPlanet = false; land(s); talk(s, 0); lift(s); GAME.onShipDestroyed(); const data = copy(GAME.serializeGame()); GAME.init(); GAME.applySaveData(data); const q = GAME.state; ck(q.shipsLost === 1, 'the lost ships are saved'); ck(JSON.stringify(q.overworld.mira.told) === JSON.stringify(s.overworld.mira.told), 'what was shared is saved'); q.onPlanet = false; ck(says('mira', 'dock', 'lost', land(q)), 'and the loss is still news after loading'); lift(q);
  for (const bad of [{ last: 3 }, { last: {} }, { last: { t: 'x' } }, { news: {} }, { news: [null, 4, { k: 'nothing' }, {}] }, { told: [] }, { told: { mara: 5 } }]) { Object.assign(q.overworld.mira, bad); land(q); talk(q, 0); lift(q); }
}
console.log(fails.length ? fails.slice(0, 40).map(f => 'FAIL  ' + f).join('\n') + '\n' + fails.length + ' wrong' : 'GREEN  ' + rows.length + ' lines, six worlds, ' + PLACES.length + ' people each'); process.exit(fails.length ? 1 : 0);
