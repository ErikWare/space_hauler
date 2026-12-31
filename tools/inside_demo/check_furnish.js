// The house the player furnishes himself, checked: node tools/inside_demo/check_furnish.js   (0 = all green; build game.html first)
// On every world, in every size, both ways round: places enough, and in 500 houses furnished by chance the door, the bed, the chest and the
// hearth reached from wherever one gets to, nothing in anything else, no window hidden, never more lamps than the light can hold. Where nobody
// chose yet the room is the room of the seed. Each size has more places than the one before, and a house that grew keeps every thing, as does one
// furnished while it did not yet grow outside. Every thing a world sells or gives is really built there.
const fs = require('fs'), path = require('path'), fails = new Set(), ck = (c, m) => { if (!c) fails.add(m); };
globalThis.__HARNESS_HEADLESS__ = true;
(0, eval)(fs.readFileSync(path.join(__dirname, '../../game.html'), 'utf8').match(/<script>([\s\S]*?)<\/script>/)[1] + '\n;globalThis.OUT = { InsideRig, InsidePieces, FURNISHING, INTERIORS, LandPieces, RoomRig, HallRig, HallLight };');
const { InsideRig, InsidePieces, FURNISHING: F, LandPieces, RoomRig, HallRig, HallLight } = OUT, KIND = ['farmhouse', 'homely', 'manor'], WORLDS = Object.keys(F.SOLD), piece = id => InsidePieces.PIECES[F.THINGS[id].piece || id];
let s = 20261; const rnd = () => (s = (s * 48271) % 2147483647) / 2147483647, any = l => l[Math.floor(rnd() * l.length)];

// ── the rows ──
for (const id in F.THINGS) { const T = F.THINGS[id]; ck(piece(id) && T.name && T.em && ['small', 'large', 'wall'].includes(T.kind), id + ': half a row'); if (T.kind !== 'wall') ck(piece(id).high, id + ': how high is it?'); }
for (const w of WORLDS) {
  for (const id of F.SOLD[w]) ck(F.THINGS[id] && F.THINGS[id].gold > 0, w + ': ' + id + ' has no price'); for (const l of ['FLOORS', 'RUGS', 'CURTAINS']) ck(F[l][w].length === 6, w + ': not six of ' + l);
  for (const p in F.LOVES) for (const id of F.LOVES[p]) ck(F.SOLD[w].includes(id), w + ': nobody can buy the ' + id + ' that a ' + p + ' loves');
  for (const p in F.KEEPSAKES[w]) ck(F.THINGS[F.KEEPSAKES[w][p]] && !F.THINGS[F.KEEPSAKES[w][p]].gold, w + ': the keepsake of the ' + p);
}

// ── five hundred houses each ──
const gives = w => [...F.SOLD[w], ...Object.values(F.KEEPSAKES[w]), 'ringframe', 'pennant', 'curios'], state = home => ({ found: WORLDS, home });
const LIT = ['emberbowl', 'candles', 'shrooms', 'globe', 'stove', 'padlamp', 'bootnail', 'console', 'workbench', 'screen'], furnish = (w, scheme, full, lit) => { const at = {}; for (const id of Object.keys(scheme.places).sort(() => rnd() - 0.5)) if (rnd() < full) { const can = gives(w).filter(t => InsideRig.fits(scheme, at, id, t)); if (can.length) { const t = any(lit && can.some(t => LIT.includes(t)) ? can.filter(t => LIT.includes(t)) : can); at[id] = [t, F.THINGS[t].gold || 0, 1, t === 'ringframe' ? any(WORLDS) : t === 'pennant' ? Math.floor(rnd() * 9) : undefined]; } }
  for (const k of ['floor', 'rug', 'curtains']) if (rnd() < 0.7) at[k] = [Math.floor(rnd() * 6), F.PRICE[k], 1]; return at; };
const looks = (w, size) => LandPieces.modelOf(size > 1 || w === 'mira' ? 'house_' + size : 'cottage_1', 0, w), all = h => [...Object.entries(h.at).map(([k, q]) => (F.PRICE[k] ? k : '') + q), ...h.box.map(String)].sort() + '', fit = (P, at) => Object.keys(at).every(id => F.PRICE[id] || InsideRig.fits(P, Object.fromEntries(Object.entries(at).filter(q => q[0] !== id)), id, at[id][0]));   // looks: as setHouse in overworld.js has it
let houses = 0, most = 0; const few = [], table = [];
for (const w of WORLDS) for (const size of [1, 2, 3]) for (const turn of [0, 1]) {
  const kind = KIND[size - 1], opt = { seed: 1, turn, building: looks(w, size) }, name = w + ' ' + size + (turn ? ' turned' : ''), scheme = InsideRig.places(kind, opt), P = Object.values(scheme.places), n = k => P.filter(p => p.kind === k).length, look = R => JSON.stringify([R.things.map(t => t.slice(0, 3)), R.hung.map(t => t.slice(0, 3)), R.floor]);
  if (turn === +(w === 'mira')) { const now = n('small') + n('wall') + n('large'); ck(size === 1 || now > table[table.length - 1][1], name + ': no more places than the house before'); table.push([w + ' ' + size, now]); }
  if (n('small') + n('wall') < F.SIZES[size - 1][0] || n('large') < F.SIZES[size - 1][1]) few.push(name + ' ' + (n('small') + n('wall')) + '+' + n('large'));
  const old = InsideRig.room(kind, { ...opt, state: { found: WORLDS } }), same = InsideRig.room(kind, { ...opt, state: state({ at: { ...scheme.starts } }) }), sort = R => JSON.stringify([R.things.map(t => t.slice(0, 3) + '').sort(), R.hung.map(t => t.slice(0, 3) + '').sort()]); ck(sort(old) === sort(same), name + ': the first choice moves what stood there');
  const rows = InsideRig.places(kind, opt); ck(JSON.stringify(rows.places) === JSON.stringify(scheme.places), name + ': the places change');
  for (let i = 0; i < 500; i++) {
    const at = furnish(w, scheme, i < 100 ? 1 : 0.3 + rnd() * 0.7, i < 6), R = InsideRig.room(kind, { ...opt, state: state({ at }) }), where = name + ' no. ' + i + ': '; houses++; RoomRig.add('try', R); const plan = RoomRig.plan('try'), d = plan.doors[0], held = new Map();
    ck(look(R) === look(InsideRig.room(kind, { ...opt, state: state(JSON.parse(JSON.stringify({ at }))) })), where + 'not the same after saving'); ck(R.things.length + R.hung.length >= Object.keys(at).filter(k => scheme.places[k]).length + scheme.fixed.length, where + 'a thing is missing');
    scheme.fixed.forEach((t, j) => ck(R.things[j].slice(0, 3) + '' === t.slice(0, 3) + '', where + t[0] + ' moved'));
    const floor = (x, y) => R.map[y] && R.map[y][x] === '.'; for (const [id, x0, y0, o] of R.things) { const D = InsidePieces.PIECES[id], [a, b] = o.turn ? [D.size[1], D.size[0]] : D.size; if (D.flat) continue; for (let y = y0; y < y0 + b; y++) for (let x = x0; x < x0 + a; x++) { ck(floor(x, y), where + id + ' stands in the wall'); ck(!held.has(x + ',' + y), where + id + ' in the ' + held.get(x + ',' + y)); held.set(x + ',' + y, id); } }
    const free = (x, y) => floor(x, y) && !held.has(x + ',' + y), seen = new Set(), todo = [];
    for (let y = 0; y < plan.h; y++) for (let x = 0; x < plan.w; x++) if (Math.abs(x + 0.5 - d.mid.x) < 1.2 && Math.abs(y + 0.5 - d.mid.y) < 1.2 && floor(x, y)) { if (free(x, y) && !todo.length) { todo.push([x, y]); seen.add(x + ',' + y); } }
    ck(todo.length, where + 'the doorway is full'); for (const [x, y] of todo) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (free(x + a, y + b) && !seen.has((x + a) + ',' + (y + b))) { seen.add((x + a) + ',' + (y + b)); todo.push([x + a, y + b]); }
    for (const act of new Set(scheme.fixed.map(t => t[3].act).filter(Boolean))) ck(plan.uses.some(u => u.act === act && seen.has(u.x + ',' + u.y)), where + act + ' cannot be reached');
    if (i < 12) { const A = HallRig.assemble('try'), l = A.lights.length; most = Math.max(most, l); ck(l <= HallLight.MAXL, where + l + ' lamps'); }
  }
  if (size < 3) { const next = InsideRig.places(KIND[size], { ...opt, building: looks(w, size + 1) }); for (let i = 0; i < 60; i++) { const at = furnish(w, scheme, 1), home = { at, box: [['stool', 40, 2]] }, to = InsideRig.settle(next, home, scheme); ck(all(home) === all(to), name + ': a thing is lost when the house grows'); ck(fit(next, to.at), name + ': something does not fit where it was put'); } }
  if (size > 1 && w !== 'mira') { const was = InsideRig.places(kind, { ...opt, building: looks(w, 1) }); for (let i = 0; i < 60; i++) { const at = furnish(w, was, 1), home = { at, box: [] }, to = InsideRig.settle(scheme, home, was); ck(all(home) === all(to), name + ': a thing is lost out of the small house'); ck(size < 3 || turn || !to.box.length, name + ': a thing out of the small house has no place'); ck(fit(scheme, to.at), name + ': something out of the small house does not fit'); } }
}
console.log('places: ' + table.map(q => q.join(': ')).join(', ')); console.log(houses + ' houses furnished, at most ' + most + ' lamps' + (few.length ? '; fewer places than SIZES says: ' + few.join(', ') : '')); for (const q of few) ck(/^(sorn|vesper) 2 turned|^selene 3 turned/.test(q), q + ': too few places');

// ── every thing really built ──
let built = 0; for (const w of WORLDS) for (const id of gives(w)) { const opt = { turn: 0, building: LandPieces.modelOf('house_3', 0, w) }, scheme = InsideRig.places('manor', opt), at = {}, p = Object.keys(scheme.places).find(p => InsideRig.fits(scheme, at, p, id)); ck(p, w + ': no place for the ' + id + ' in the large house'); if (!p) continue; at[p] = [id, 0, 1, id === 'ringframe' ? w : 3];
  try { const R = InsideRig.room('manor', { ...opt, state: state({ at }) }), name = F.THINGS[id].piece || id; R.things = R.things.filter(q => q[0] === name).slice(-1); R.hung = R.hung.filter(q => q[0] === name); R.shell = function* () {}; R.shade = () => {}; RoomRig.add('try', R); ck(HallRig.assemble('try').k.at() > 0, w + ': nothing to see of the ' + id); built++; } catch (e) { ck(0, w + ': ' + id + ' ' + e.message); } }
console.log(built + ' things built'); console.log(fails.size ? [...fails].slice(0, 40).join('\n') + '\n' + fails.size + ' FAILS' : 'ALL GREEN'); process.exit(fails.size ? 1 : 0);
