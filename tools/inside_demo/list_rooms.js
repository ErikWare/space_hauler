// Every building of a world that can be entered or used on its straight land, and everything one does there, played on the game itself
// (game.html, landed on without drawing, the layouts of turned land taken out):   node tools/inside_demo/list_rooms.js [world ...]
// uses(world) goes to each building's door at noon, 19:00, 22:00 and 23:30, in, uses every thing in it, and gives
//   { building: { name, uses: { what is done: menu it opens }, folk: { hour: [names] }, inside: 1 when it has a room, model: the world's own building or null } }
// It is the measure of the rooms at the turned camera: check_rooms.js holds them against it.
const fs = require('fs'), path = require('path'), vm = require('vm'), HOURS = [12, 19, 22, 23.5];
const MODEL = { farmhouse: 'mira_house_1', barn: 'mira_barn', guild: 'mira_guild', hall: 'mira_hall', cantina: 'mira_cantina', h6: 'mira_forge', h1: 'mira_cottage_1', h2: 'mira_cottage_2', h3: 'mira_cottage_3', h4: 'mira_cottage_1', h5: 'mira_cottage_2', homestead: 'mira_house_1' };

function game(file = path.join(__dirname, '..', '..', 'game.html')) {
  const box = { console, performance, setTimeout, __HARNESS_HEADLESS__: true }; box.globalThis = box; vm.createContext(box);
  vm.runInContext('{ let n = 7; Math.random = () => (n = (n * 1103515245 + 12345) & 0x7fffffff) / 0x80000000; }', box);
  vm.runInContext(fs.readFileSync(file, 'utf8').match(/<script>([\s\S]*?)<\/script>/)[1] + '\n;RoomRig.available = () => true; for (const k in LandAreas.WORLDS) delete LandAreas.WORLDS[k]; globalThis.OUT = { OVERWORLD, BldgRig };', box, { timeout: 60000 }); return box.OUT;
}
// What a menu is: whose it is, what can be chosen and bought in it. Prices and names are in it, so a menu that changed shows.
const plain = s => String(s).replace(/\s+/g, ' ').trim();
const menuOf = w => w.dlg ? { name: plain(w.dlg.name), tabs: (w.dlg.tabs || []).map(t => plain(t[1] || t)), choices: (w.dlg.choices || []).map(c => plain(c[0])), rows: (w.dlg.rows || []).map(r => [plain(r.label), ...(r.acts || []).map(a => plain(a[1]))].join(' | ')), text: plain(w.dlg.text || '').slice(0, 80) } : w.journal ? { name: 'journal, page ' + w.journal.tab } : null;
const brief = m => !m ? 'nothing' : m.name + (m.rows && m.rows.length ? ': ' + m.rows.length + ' rows' : m.choices && m.choices.length ? ': ' + m.choices.join(', ') : '');
let all; const folkOf = world => (all = all || game().OVERWORLD).WORLD_DEFS[world].folk;
const save = (world, more) => ({ onPlanet: false, credits: 5000, seedBag: { carrot: 3 }, planetCargo: {}, hp: { shield: 1, shieldMax: 5, armor: 1, armorMax: 5, hull: 1, hullMax: 5 }, fuel: 1, fuelMax: 9, overworld: { [world]: { day: 9, time: 12, flags: { seeded: true, welcomed: 1 }, bond: Object.fromEntries(folkOf(world).map(f => [f.id, { up: 4 }])),   // all have said what they give
    plots: { homestead1: 2 }, barn: [{ name: 'Clover', fed: 0, due: 0, ready: 1, love: 6 }], orders: [['crop', 'carrot', 4], ['haul', 'glowfruit', 5], ['cook', 'stew_' + world, 2]].map(([kind, k, n]) => ({ kind, who: 'The mill', k, n, pay: 100, until: 14 })), ...more } } });
const settled = (O, S, most = 8) => { const w0 = O._world(); for (let t = 0; t < most; t += 0.05) { O.tick(0.05, S); if (t > 0.2 && !O._world().fadeDir) break; } return O._world() !== w0; };

function uses(world, { OVERWORLD: O, BldgRig } = game()) {
  const out = {}, own = id => { const base = BldgRig.DEFS[id]; return base.world === world ? id : Object.keys(BldgRig.DEFS).find(k => BldgRig.DEFS[k].world === world && BldgRig.DEFS[k].as === id) || null; };
  for (const time of HOURS) {
    const list = (() => { const S = save(world, { time }); O.land(S, world); return O._world().E.filter(e => e.kind === 'bldg' && e.use && e.use !== 'craft').map(e => e.id); })();
    for (const id of list) {
      const S = save(world, { time }); O.land(S, world); const top = O._world(); top.dlg = top.card = null; if (id === 'h3' || id === 'cantina') { const dock = top.npcs.find(n => n.def.slot === 6), t = top.sv.time; for (let n = 0; n < 4000 && (top.hail || (t >= 18.5 || t < 6.5) && !dock.in); n++) { O.tick(0.05, S); top.sv.time = t; } }   // the dock hand comes to the pad for whoever lands, then goes home, or to the cantina before 8 pm
      const e = top.byId[id], q = out[id] = out[id] || { name: e.name, uses: {}, folk: {}, model: MODEL[id] ? own(MODEL[id]) : id.startsWith('hh_') ? own(MODEL.homestead) : null };
      const use = (w, e, as) => { w.dlg = w.journal = null; for (const n of w.npcs) n.later = 1; O._doAction(w, S, { type: 'use', ent: e }); const m = menuOf(O._world()); w.dlg = w.journal = null; if (!(as in q.uses) || time === 19) q.uses[as] = m; };
      O._doAction(top, S, { type: 'use', ent: e }); if (top.fadeDir > 0 && settled(O, S) && O._world().room) { const w = O._world(); q.inside = 1; q.folk[time] = w.npcs.map(n => n.name); for (const t of w.E.filter(t => t.kind === 'thing')) use(w, t, t.counter ? 'counter' : t.act); if (w.npcs.length) q.uses.talk = { name: 'each by name' }; }
      else { top.dlg = null; top.fade = top.fadeDir = 0; use(top, e, 'at the door'); q.folk[time] = top.npcs.filter(n => n.in === id).map(n => n.name); }
    }
  }
  return out;
}
module.exports = { HOURS, game, uses, menuOf, brief, save, settled };

if (require.main === module) {
  const G = game(), all = Object.keys(G.OVERWORLD.PLANS); let none = 0;
  for (const world of process.argv[2] ? process.argv.slice(2) : all) {
    const list = uses(world, G), l = Object.entries(list); console.log('\n== ' + world + ': ' + l.length + ' buildings, ' + l.filter(([, q]) => q.inside).length + ' with a room, ' + l.filter(([, q]) => q.model).length + ' with a model of this world');
    for (const [id, q] of l) { console.log('  ' + id.padEnd(20) + (q.name + (q.inside ? '' : ' (no room)')).padEnd(32) + (q.model || '-')); for (const [k, m] of Object.entries(q.uses)) { console.log('      ' + k.padEnd(12) + brief(m)); if (!m) none++; } const f = Object.entries(q.folk).filter(([, l]) => l.length).map(([h, l]) => (h | 0) + (h % 1 ? ':30 ' : ':00 ') + l.join(', ')); if (f.length) console.log('      people      ' + f.join(' · ')); }
  }
  console.log('\n' + none + ' things that do nothing'); process.exit(none ? 1 : 0);
}
