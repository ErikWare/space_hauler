// Mira Station's demo, checked: node tools/mira_demo/check_mira.js   (0 = all green)
// Every door leads both ways, every place and person can be reached and answers, nothing in the data is missing, and every
// walk from the ship takes 8 seconds at most. Plays the page's own code with the real clock steps, without drawing.
const fs = require('fs'), path = require('path'), vm = require('vm');
const HERE = __dirname, MOST = 8, page = fs.readFileSync(path.join(HERE, 'mira_demo.html'), 'utf8');
const fails = [], ck = (c, m) => { if (!c) fails.push(m); };
ck(!/<script[^>]+src=|<link|https?:\/\/[^\s"'<>)]+\.(js|css|png|woff)/.test(page), 'the page asks for nothing from outside');

const noop = () => {}, ctx2d = () => new Proxy({}, { get: (o, k) => k in o ? o[k] : k === 'measureText' ? s => ({ width: s.length * 7 }) : k === 'getTransform' ? () => ({ a: 2, d: 2, e: 0, f: 0 }) : k.startsWith('create') ? () => ({ addColorStop: noop }) : noop, set: (o, k, v) => (o[k] = v, true) });
const canvas = () => ({ width: 780, height: 1688, style: {}, getContext: k => k === '2d' ? ctx2d() : null, addEventListener: noop, getBoundingClientRect: () => ({ width: 390, height: 844 }) });
const box = { console, performance, URLSearchParams, setTimeout, Image: class {}, innerWidth: 390, innerHeight: 844, devicePixelRatio: 2, location: { search: '' }, getComputedStyle: () => ({}), addEventListener: noop, requestAnimationFrame: noop, document: { createElement: canvas, getElementById: canvas, addEventListener: noop } };
box.window = box.globalThis = box; vm.createContext(box);
const scripts = [...page.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).filter(s => !s.startsWith('/* vendor/')), last = scripts.length - 1;
scripts[last] = 'RoomRig.available = () => true; HallRig.prepareStep = () => 0; HallRig.room = () => null;' + scripts[last];   // the page, without a graphics card
vm.runInContext(scripts.join('\n;\n') + '\n;globalThis.OUT = { WALK, OVERWORLD, HallRig, RoomRig, CharRig, PEOPLE, MIRA_STATION, S, DEMO };', box, { timeout: 60000 });
const { WALK, OVERWORLD, HallRig, RoomRig, CharRig, PEOPLE, MIRA_STATION, S, DEMO } = box.OUT, { parts, places } = MIRA_STATION, DT = 1 / 60;
const world = () => OVERWORLD._world(), run = (until, most = 30) => { let t = 0; while (t < most && !until()) { DEMO.step(DT); t += DT; } return t; }, still = () => run(() => !world().fadeDir && !WALK.busy(), 5);

// ── the data ──
for (const id in parts) {
  const R = parts[id], plan = RoomRig.plan(WALK.roomOf(id)), on = id + ': ';
  for (const list of ['things', 'hung', 'front']) for (const [what] of R[list] || []) ck(HallRig.PIECES[what], on + 'no piece ' + what);
  for (const t of R.things) { const act = t[3] && t[3].act; if (act && act !== 'talk') ck(parts[act] || places[act], on + 'no place or part ' + act); if (act) ck(plan.uses.some(u => u.act === act), on + act + ' has no free tile to use it from'); }
  for (const f of R.folk) { const who = f.id ? PEOPLE[f.id] : f; ck(who && who.name && CharRig.LOOKS[who.look], on + (f.id || f.look) + ' has a name and a look'); ck(who && who.lines && who.lines.length, on + (who && who.name) + ' has something to say'); for (const [x, y] of [...(f.at ? [f.at] : []), ...(f.rounds || [])]) ck(!plan.solid(x, y), on + (f.id || f.name) + ' stands in something at ' + x + ',' + y); }
  const a = HallRig.assemble(WALK.roomOf(id)); ck(a.lights.length <= 16 && a.solid > 1000, on + 'builds, with 16 lamps at most');
}
ck(['fixer_brek', 'mira_hobb', 'mira_tolva', 'mira_jory', 'krag_voss'].every(id => WALK.targets().some(t => t.id === id)), 'the five named people are there');
ck(Object.keys(places).every(act => WALK.targets().some(t => t.act === act)), 'every place stands somewhere');

// ── the doors, both ways, by a tap and by walking on ──
const doors = id => parts[id].things.map(t => t[3] && t[3].act).filter(a => parts[a]);
for (const from in parts) for (const to of doors(from)) {
  ck(doors(to).includes(from), 'the door ' + from + ' to ' + to + ' leads back');
  WALK.enter(S, from); still(); OVERWORLD.order(world().E.find(e => e.act === to)); run(() => WALK.part() === to, 15); still(); ck(WALK.part() === to, from + ' to ' + to + ': the door opens');
  const near = world().E.find(e => e.act === from), p = world().player; ck(near && Math.hypot(near.x - p.x, near.y - p.y) < 130, from + ' to ' + to + ': one comes out beside the door back');
  vm.runInContext('input.ay = -1', box); run(() => WALK.part() === from, 4); vm.runInContext('input.ay = 0', box); still(); ck(WALK.part() === from, to + ' to ' + from + ': walking on leads back');
}

// ── every walk from the ship ──
const rows = []; for (const t of WALK.targets()) {
  WALK.enter(S, MIRA_STATION.start); still(); ck(WALK.goTo(t), 'there is a way to ' + t.name); const there = () => t.kind === 'part' ? WALK.part() === t.part && !world().fadeDir : !!world().dlg;
  const secs = run(there, 30), d = world().dlg; ck(there(), t.name + ' can be reached'); if (t.kind !== 'part' && d) ck(t.id ? d.npc && d.npc.id === t.id : d.name === t.name.toUpperCase(), t.name + ' is the one who answers'); ck(secs <= MOST, t.name + ' takes ' + secs.toFixed(1) + ' s'); rows.push([t.name, parts[t.part].name, secs]);
  OVERWORLD.hush(); WALK.jump(t); run(() => !WALK.busy() && !world().fadeDir, 3); const e = t.act ? world().E.find(e => e.act === t.act) : t.id ? world().npcs.find(n => n.id === t.id) : null, p = world().player; ck(WALK.part() === t.part && (!e || Math.hypot(e.x - p.x, e.y - p.y) < 48 * 3.6), t.name + ': the list puts one beside it');
}
if (process.argv.includes('--table')) for (const [n, part, s] of rows) console.log('| ' + n + ' | ' + part + ' | ' + s.toFixed(1) + ' |');
console.log('walks from the ship: ' + rows.length + ', longest ' + Math.max(...rows.map(r => r[2])).toFixed(1) + ' s');
console.log(fails.length ? fails.map(f => 'FAIL  ' + f).join('\n') + '\nMIRA DEMO FAILED (' + fails.length + ')' : 'MIRA DEMO ALL GREEN'); process.exit(fails.length ? 1 : 0);
