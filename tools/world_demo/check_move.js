// What a world offers today and where it is in the new land, checked: node tools/world_demo/check_move.js [world] [--list]   (0 = all green)
// Lands on the straight map and on the areas with the same saves. Every building, door, wreck, stone, landmark, plot, animal and person of today has a
// place, in reach on foot from the pad through the ways; nothing of a save is changed by the move; what falls from the sky lands where one can walk to.
// --list prints each thing with its two places. Saves: every file of tests/saves with that world, and a full one made here.
const fs = require('fs'), path = require('path'), { load } = require('./areas_page.js'), copy = o => JSON.parse(JSON.stringify(o)), args = process.argv.slice(2), key = args.find(a => !a.startsWith('-')) || 'mira', list = args.includes('--list');
const g = load(), { OVERWORLD: O, LandAreas, LandCaves, S, run, world, T } = g, WAS = LandAreas.WORLDS[key], fails = [], ck = (c, m) => { if (!c && fails.length < 60) fails.push(m); return c; };
const land = (sv, turned) => { const s = { ...copy({ ...S, overworld: {} }), overworld: sv ? { [key]: copy(sv) } : {} }; LandAreas.WORLDS[key] = turned ? WAS : undefined; try { O.land(s, key); } finally { LandAreas.WORLDS[key] = WAS; } run(() => !world().fadeDir, 5); return [world(), s]; };

// ── a save with everything in it ──
const [first] = land(), full = copy(first.sv); {
  Object.assign(full, { day: 12, house: 3, town: { lamps: 4, stall: 6, road: 9 }, inv: { ...full.inv, wood: 9, stone: 7 } }); for (const pl of first.plots) full.plots[pl.id] = pl.kind === 'homestead' ? 2 : 1; for (const q in first.def.quests) full.quests[q] = 2; for (const n of first.npcs) full.friend[n.id] = 9;
  first.E.filter(e => e.kind === 'node').forEach((e, n) => { if (n % 7 === 0) full.gone[e.id] = 9 + n % 30; }); full.barn = [0, 1, 2, 3].map(i => ({ name: 'A' + i, fed: 12, due: 1, ready: 0, love: 3 })); const [w] = land(full, false); let n = 0; for (let i = 0; i < w.farmable.length; i++) if (w.farmable[i] && !w.solid[i] && n++ % 3) { full.tilled.push(i); if (n % 2) full.crops[i] = { sp: w.def.crops[n % 3], prog: n % 4, wet: n & 1 }; } full.sprinklers = Object.fromEntries(full.tilled.filter((i, k) => !full.crops[i] && k % 5 === 0).map(i => [i, 1]));
}
const saves = [['full', full], ...fs.readdirSync(path.join(__dirname, '../../tests/saves')).filter(f => f.endsWith('.json')).map(f => { const o = JSON.parse(fs.readFileSync(path.join(__dirname, '../../tests/saves', f))).save, s = typeof o === 'string' ? JSON.parse(o) : o, ow = s.overworld || (s.state && s.state.overworld) || {}; return [f, ow[key]]; }).filter(q => q[1])];
{ const old = path.join(__dirname, 'old_' + key + '.json'); if (fs.existsSync(old)) saves.push(['old_' + key + '.json', JSON.parse(fs.readFileSync(old))[key]]); }   // check_caves.js --old

// ── nothing of a save is lost ──
const bare = o => { const v = copy(o); delete v.lay; delete v.areas; delete v.seen; delete v.time; return JSON.stringify(v); }, seenOf = o => [...(o.seen || '')].reduce((n, c) => n + (parseInt(c, 16).toString(2).match(/1/g) || []).length, 0);
for (const [name, sv] of saves) { const [, a] = land(sv, false), [w, b] = land(sv, true), before = a.overworld[key], after = b.overworld[key]; ck(w.areas, name + ' opens on the new land'); ck(bare(before) === bare(after), name + ': the move changed the save'); ck(seenOf(after) >= seenOf(before), name + ': the map knows less'); const [, c] = land(after, true); ck(bare(c.overworld[key]) === bare(after), name + ': saved and loaded again it is another'); }

// ── everything of today has a place ──
const MUST = new Set(['bldg', 'door', 'site', 'landmark', 'relic', 'ship', 'chest', 'npc', 'animal']), named = e => MUST.has(e.kind) || /^(town_|hh_|plot_)/.test(e.id || ''), [today] = land(full, false), at = e => [e.tx != null ? e.tx : Math.floor(e.x / T), e.ty != null ? e.ty : Math.floor(e.y / T)];
const old = today.E.filter(e => e.id && named(e)).map(e => ({ id: e.id, kind: e.kind, name: e.name || e.key || '', at: at(e) })), nodesWere = today.E.filter(e => e.kind === 'node').length, plots = JSON.stringify(today.plots.map(q => [q.id, q.r])), [top] = land(full, true), A = top.areas, now = new Map(), rows = [];
for (const [id, l] of [[A.L.home, top.E], ...Object.entries(A.away), ...[...new Set((A.folk || []).map(n => n.area))].map(a => [a, A.folk.filter(n => n.area === a)])]) for (const e of l) if (e.id) now.set(e.id, [id, ...at(e)]);
for (const e of old) { const q = now.get(e.id); if (ck(q, e.kind + ' ' + e.id + ' ' + e.name + ' (' + e.at + ') has no place in the new land')) rows.push([e.kind, e.id, e.name, e.at.join(), q[0], q.slice(1).join()]); }
ck(JSON.stringify(top.plots.map(q => [q.id, q.r])) === plots, 'the plots lie where they lay'); if (list) for (const r of rows.sort((a, b) => (a[0] + a[4]).localeCompare(b[0] + b[4]))) console.log(r[0].padEnd(9), r[1].padEnd(24), r[2].padEnd(22), r[3].padStart(8), '->', r[4].padEnd(8), r[5]);

// ── and is in reach, from the pad on ──
const NEXT = [[1, 0], [-1, 0], [0, 1], [0, -1]], BEDS = new Set(), count = { area: 0, things: 0, nodes: 0, far: 0, shut: 0 }, made = Object.keys(A.L.areas).filter(id => !A.L.areas[id].ikind), hero = [Math.floor(top.player.x / T), Math.floor(top.player.y / T)];
const todo = [[A.L.home, hero]], done = new Set(), known = {}, enter = (id, from) => { O._goArea(id, ...from); run(() => false, 0.1); const w = world(), { plan } = w.room, { w: W, h: H, def } = plan, seen = known[id] = known[id] || new Uint8Array(W * H), q = [from[1] * W + from[0]]; seen[q[0]] = 1; ck(!w.solid[q[0]], id + ': one arrives in something');
  for (const i of q) for (const [a, b] of NEXT) { const x = i % W + a, y = ((i / W) | 0) + b, j = y * W + x; if (x >= 0 && y >= 0 && x < W && y < H && !seen[j] && !w.solid[j]) { seen[j] = 1; q.push(j); } } return { w, plan, W, H, def, seen }; };
// First everywhere one can get to, a part of an area that is only reached through a cave as well; then what stands there.
while (todo.length) { const [id, from] = todo.pop(), d = A.L.areas[id]; if (known[id] && known[id][from[1] * d.w + from[0]]) continue; const { def, seen, W } = enter(id, from); for (const k in def.ways || {}) { const { out, to, into } = def.ways[k], next = A.L.areas[to]; if (next && seen[out[1] * W + out[0]]) todo.push([to, next.ways[into].out]); } }
for (const id in known) {
  const d = A.L.areas[id]; if (d.ikind) continue; done.add(id); const { w, plan, W, H, def, seen } = enter(id, id === A.L.home ? hero : Object.values(d.ways).map(q => q.out).find(q => known[id][q[1] * d.w + q[0]])); count.area++;   // underground: check_caves.js
  const by = (x, y) => [[0, 0], ...NEXT, [1, 1], [-1, 1], [1, -1], [-1, -1]].some(([a, b]) => x + a >= 0 && y + b >= 0 && x + a < W && y + b < H && seen[(y + b) * W + x + a]), beside = e => { const b = e.box; if (!b) return by(...at(e)); for (let y = Math.floor(b.y0 / T); y * T < b.y1; y++) for (let x = Math.floor(b.x0 / T); x * T < b.x1; x++) if (NEXT.some(([a, c]) => x + a >= 0 && y + c >= 0 && x + a < W && y + c < H && seen[(y + c) * W + x + a])) return true; return false; };
  for (const e of w.E) { if (w.sv.gone[e.id] || e.kind === 'deco' || e.kind === 'player' || !e.id || e.pen && e.kind !== 'animal') continue; if (e.kind === 'node') { count.nodes++; if (!beside(e)) { count.far++; if (e.look) ck(false, id + ': ' + e.id + ' is out of reach'); } continue; }
    const door = e.kind === 'landmark' ? e.door || [e.tx, e.ty + 1] : e.kind === 'bldg' && e.door, use = ['bldg', 'door', 'site', 'landmark', 'relic', 'ship', 'chest', 'npc', 'well', 'sign'].includes(e.kind); if (!use) continue; count.things++; ck(door ? seen[door[1] * W + door[0]] : beside(e), id + ': ' + e.kind + ' ' + e.id + ' at ' + at(e) + ' is out of reach'); }
  for (const n of w.npcs) for (const s of n.def.spots) ck(by(...s), id + ': ' + n.id + ' has a place out of reach: ' + s);
  if (w.top === undefined && !w.top) for (const i of w.sv.tilled) if (w === top && !BEDS.has(i)) { BEDS.add(i); ck(by(i % W, (i / W) | 0), 'a bed is out of reach at ' + [i % W, (i / W) | 0]); }
  let patch = 0; const left = new Uint8Array(W * H); for (let i = 0; i < W * H; i++) { if (seen[i] || w.solid[i] || left[i] || plan.upper(i % W, (i / W) | 0)) continue; const l = [i];   // on top of a cliff without stairs nobody is meant to be
    left[i] = 1; for (const k of l) for (const [a, b] of NEXT) { const x = k % W + a, y = ((k / W) | 0) + b, j = y * W + x; if (x >= 0 && y >= 0 && x < W && y < H && !left[j] && !seen[j] && !w.solid[j]) { left[j] = 1; l.push(j); } } count.shut += l.length; if (l.length > patch) { patch = l.length; if (l.length > 24) console.log(id + ': ' + l.length + ' tiles shut in at ' + [i % W, (i / W) | 0]); } }
  for (const k in def.ways || {}) { const { out } = def.ways[k]; ck(seen[out[1] * W + out[0]], id + ': the way ' + k + ' is out of reach'); }
}
ck(made.every(id => done.has(id)), 'areas nobody can walk to: ' + made.filter(id => !done.has(id)));

// ── what comes down from the sky ──
{ const [w] = land(full, true); let events = 0, bad = 0; for (let d = 0; d < 80; d++) { O._newDay(w, true); w.card = null; const { plan } = w.room; for (const ev of w.sv.events) { const e = w.byId[ev.id]; events++; const p = O._findPath(w, ...hero, ev.tx, ev.ty), end = p && (p[p.length - 1] || w.player); if (!e || !w.E.includes(e) || !plan.placed.has(ev.id) || !p || Math.hypot(end.x / T - ev.tx - 0.5, end.y / T - ev.ty - 0.5) > 3) { bad++; if (bad < 4) console.log('out of reach: ' + ev.type + ' at ' + [ev.tx, ev.ty]); } } } ck(events > 40 && !bad, bad + ' of ' + events + ' wrecks from the sky are out of reach'); }

console.log(saves.length + ' saves, ' + old.length + ' things of today, ' + count.area + ' areas, ' + count.things + ' things to use, ' + count.nodes + ' trees and rocks (' + nodesWere + ' today; ' + count.far + ' out of reach), ' + count.shut + ' tiles of low ground shut in');
console.log(fails.length ? fails.map(f => 'FAIL  ' + f).join('\n') + '\nMOVE TEST FAILED' : 'MOVE TEST ALL GREEN'); if (fails.length) process.exitCode = 1;
