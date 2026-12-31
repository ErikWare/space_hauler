// Rooms inside buildings, checked: node tools/inside_demo/check_inside.js   (0 = all green)
// Two hundred seeds of every kind of room, both ways round: nothing in the same place, nothing walled off, everything in use within
// reach, no tall thing before a window. The windows and the door of each building counted on its own model outside and compared with
// the room's. Into every room and out again by tap, by stick and by drag, and no bouncing back. The halls of Mira Station as they were.
// Plays the page's own code, without drawing.
const fs = require('fs'), path = require('path'), vm = require('vm'), crypto = require('crypto');
const page = fs.readFileSync(path.join(__dirname, 'inside_demo.html'), 'utf8'), fails = [], ck = (c, m) => { if (!c) fails.push(m); };
ck(!/<script[^>]+src=|<link|https?:\/\/[^\s"'<>)]+\.(js|css|png|woff)/.test(page), 'the page asks for nothing from outside'); ck(!/\/Users\/|file:\/\//.test(page), 'no path of a computer in the page');
ck(/<title>Mira rooms test<\/title>\s*<meta name="claude:search" content="[^".]+\. [^".]+\.">/.test(page), 'title and description');

const noop = () => {}, ctx2d = () => new Proxy({}, { get: (o, k) => k in o ? o[k] : k === 'measureText' ? s => ({ width: s.length * 7 }) : k === 'getTransform' ? () => ({ a: 2, d: 2, e: 0, f: 0 }) : k.startsWith('create') ? () => ({ addColorStop: noop }) : noop, set: (o, k, v) => (o[k] = v, true) });
const canvas = () => ({ width: 780, height: 1688, style: {}, getContext: k => k === '2d' ? ctx2d() : null, addEventListener: noop, getBoundingClientRect: () => ({ width: 390, height: 844 }) });
const box = { console, performance, URLSearchParams, setTimeout, Image: class {}, innerWidth: 390, innerHeight: 844, devicePixelRatio: 2, location: { search: '' }, getComputedStyle: () => ({}), addEventListener: noop, requestAnimationFrame: noop, document: { createElement: canvas, getElementById: canvas, addEventListener: noop } };
box.window = box.globalThis = box; vm.createContext(box);
const scripts = [...page.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).filter(s => !s.startsWith('/* vendor/')), last = scripts.length - 1;
scripts[last] = 'RoomRig.available = () => true; LandRig.prepareStep = HallRig.prepareStep = () => 0; LandRig.ready = HallRig.room = () => null;' + scripts[last];   // the page, without a graphics card
vm.runInContext(scripts.join('\n;\n') + '\n;globalThis.OUT = { OVERWORLD, HallRig, RoomRig, LandRig, BldgRig, InsideRig, InsidePieces, INTERIORS, MIRA_STATION, VILLAGE, DEMO, input, S };', box, { timeout: 60000 });
const { OVERWORLD, HallRig, RoomRig, LandRig, BldgRig, InsideRig, InsidePieces, INTERIORS, MIRA_STATION, DEMO, input, S } = box.OUT, { WALK } = DEMO, T = 48, DT = 1 / 60, OUT = { s: [0, 1], e: [1, 0] };

// ── two hundred seeds of each ──
for (const kind of InsideRig.KINDS) {
  const looks = new Set(), row = INTERIORS[kind]; let least = 99, most = 0;
  for (let n = 0; n < 200; n++) for (const turn of [0, 1]) {
    const R = InsideRig.room(kind, { seed: n, turn }), at = kind + ' ' + n + (turn ? ' turned' : '') + ': '; RoomRig.add('try', R); const P = RoomRig.plan('try'), { w, h } = P, held = new Map(), d = P.doors[0], floor = (x, y) => R.map[y] && R.map[y][x] === '.', inside = d.tiles.map(([x, y]) => [x - d.out[0], y - d.out[1]]);
    let stands = 0; R.things.forEach(([name, x0, y0, o], i) => { const D = InsidePieces.PIECES[name], [a, b] = o.turn ? [D.size[1], D.size[0]] : D.size; if (!D.open) stands++; for (let y = y0; y < y0 + b; y++) for (let x = x0; x < x0 + a; x++) { ck(floor(x, y), at + name + ' stands off the floor'); if (D.open) continue; ck(!held.has(x + ',' + y), at + name + ' and ' + held.get(x + ',' + y) + ' in one place'); held.set(x + ',' + y, name); } });
    const free = (x, y) => floor(x, y) && !held.has(x + ',' + y), seen = new Set(), todo = inside.filter(q => free(...q)); ck(todo.length === inside.length, at + 'something stands in the doorway'); for (const q of todo) seen.add(q + ''); for (const [x, y] of todo) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const q = [x + a, y + b]; if (free(...q) && !seen.has(q + '')) { seen.add(q + ''); todo.push(q); } }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (free(x, y)) ck(seen.has(x + ',' + y), at + 'nobody gets to ' + x + ',' + y);
    const acts = [...new Set(R.things.map(t => t[3].act).filter(Boolean))]; ck(acts.length >= 1, at + 'nothing to use'); for (const [name, , , o] of R.things) if (o.act) ck(P.uses.some(u => u.act === o.act && seen.has(u.x + ',' + u.y)), at + name + ' cannot be used');
    for (const [name] of row.stands) ck(R.things.some(t => t[0] === name), at + 'no ' + name); least = Math.min(least, stands); most = Math.max(most, stands); if (!turn) looks.add(JSON.stringify(R.things.map(t => t.slice(0, 3))));
    for (const q of R.openings) if (q.seen && q.side !== 'front' && !q.row) {   // the flank that stands behind, whole
      const wall = turn ? 'n' : 'w'; if (q.side !== (turn ? 'right' : 'left')) continue; const L = turn ? w : h, m = turn ? L / 2 + q.x / HallRig.U : L / 2 - q.x / HallRig.U; R.things.forEach(([name, x0, y0, o]) => { const D = InsidePieces.PIECES[name]; if (D.flat) return; const [a, b] = o.turn ? [D.size[1], D.size[0]] : D.size, near = wall === 'n' ? y0 === 0 && x0 < m + q.w / 2 && x0 + a > m - q.w / 2 : x0 === 0 && y0 < m + q.w / 2 && y0 + b > m - q.w / 2; ck(!near || (D.high || 1) <= q.y - q.h / 2 + 0.01, at + name + ' stands before the window'); });
      for (const [name, along, side] of R.hung) ck(side !== wall || Math.abs(along - m) > 1.1, at + name + ' hangs over the window');
    }
  }
  ck(looks.size > 120, kind + ': only ' + looks.size + ' rooms from 200 seeds'); ck(least >= 6 && most <= 13, kind + ': ' + least + ' to ' + most + ' pieces'); console.log(kind + ': ' + looks.size + ' different rooms of 200, ' + least + ' to ' + most + ' pieces');
}

// ── what the building shows outside, the room has inside ──
// The panes on the building's own model: patches of glass, those that touch put together. flat: thin along x, so it looks to the side.
function panes(def, view, side) {
  const m = BldgRig.sculpt(def, view), up = new Int32Array(m.pos.length / 3).map((_, i) => i), top = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, glass = i => Math.round(m.mat[i * 4 + 1] / 16) === 6, out = new Map(); for (let i = 0; i < m.idx.length; i += 3) if (glass(m.idx[i])) { up[top(m.idx[i])] = top(m.idx[i + 1]); up[top(m.idx[i + 1])] = top(m.idx[i + 2]); }
  for (let i = 0; i < up.length; i++) if (glass(i)) { const k = top(i), q = out.get(k) || out.set(k, { lo: [9, 9, 9], hi: [-9, -9, -9] }).get(k); for (let a = 0; a < 3; a++) { q.lo[a] = Math.min(q.lo[a], m.pos[i * 3 + a]); q.hi[a] = Math.max(q.hi[a], m.pos[i * 3 + a]); } }
  let all = [...out.values()]; for (let pass = 0; pass < 3; pass++) all = all.reduce((l, q) => { const m = l.find(p => [0, 1, 2].every(a => q.lo[a] < p.hi[a] + 0.02 && q.hi[a] > p.lo[a] - 0.02)); if (!m) return [...l, q]; for (let a = 0; a < 3; a++) { m.lo[a] = Math.min(m.lo[a], q.lo[a]); m.hi[a] = Math.max(m.hi[a], q.hi[a]); } return l; }, []);
  return all.map(q => ({ x: (q.lo[0] + q.hi[0]) / 2, y: (q.lo[1] + q.hi[1]) / 2, flat: q.hi[0] - q.lo[0] < (q.hi[2] - q.lo[2]) / 2 }));
}
{ let n = 0; for (const [kind, building] of [...InsideRig.KINDS.map(k => [k]), ['farmhouse', 'mira_house_2'], ['farmhouse', 'mira_house_3']]) for (const turn of [0, 1]) {
  const id = building || INTERIORS[kind].building, def = BldgRig.DEFS[id], R = InsideRig.room(kind, { turn, building }), name = id + (turn ? ' turned' : '') + ': ', all = panes(InsideRig.outside(kind, { turn, building }).model, LandRig.VIEWS[turn]), front = def.blocks[0].wall === 'dome' ? all : all.filter(q => !q.flat), side = all.filter(q => !front.includes(q)), show = turn ? 'left' : 'right';
  const mine = R.openings.filter(q => q.side === 'front'), flank = R.openings.filter(q => q.side === show), other = R.openings.filter(q => q.side !== 'front' && q.side !== show); n += all.length;
  ck(mine.length === front.length, name + front.length + ' windows in front, ' + mine.length + ' in the room'); ck(flank.length === side.length && other.length === side.length, name + side.length + ' windows in the flank, ' + flank.length + ' and ' + other.length + ' in the room');
  ck(R.doors.length === 1 && R.doors[0].side === (turn ? 'e' : 's'), name + 'the door looks where it does outside'); if (def.blocks[0].wall === 'dome') continue;
  const dx = (def.door.x || 0), W = (turn ? RoomRig.add('try', R) || RoomRig.plan('try').h : (RoomRig.add('try', R), RoomRig.plan('try').w)), P = RoomRig.plan('try'), door = turn ? (W / 2 - P.doors[0].mid.y) * HallRig.U : (P.doors[0].mid.x - W / 2) * HallRig.U;
  for (const [word, k] of [['left', -1], ['right', 1]]) { const out = front.filter(q => (q.x - dx) * k > 0.15).length, inn = mine.filter(q => (q.x - door) * k > 0.15).length; ck(out === inn, name + out + ' windows ' + word + ' of the door outside, ' + inn + ' inside'); }
} console.log(n + ' panes counted on the buildings'); }

// ── in and out ──
const world = () => OVERWORLD._world(), run = (until, most = 12) => { let t = 0; while (t < most && !until()) { DEMO.step(DT); t += DT; } return t; }, rest = s => run(() => false, s), pixel = p => { const c = OVERWORLD._cam(); return [(p.x - c.x) * c.z + box.CONFIG_W / 2, (p.y - c.y) * c.z + box.CONFIG_H / 2]; };
[box.CONFIG_W, box.CONFIG_H] = vm.runInContext('[CONFIG.W, CONFIG.H]', box);
const put = (x, y) => { const w = world(); w.player.x = w.room.x + x * T; w.player.y = w.room.y + y * T; w.player.path = w.player.act = null; rest(1.2); }, still = () => { OVERWORLD.release(); input.ax = input.ay = 0; run(() => !world().fadeDir && !WALK.busy(), 5); };
// Where a push on the stick points for a way on the floor.
const stick = ([x, y]) => { const a = x - y, b = (x + y) * 0.5, l = Math.hypot(a, b); let best = null; for (let i = 0; i < 64; i++) { const c = Math.cos(i / 32 * Math.PI), s = Math.sin(i / 32 * Math.PI), [u, v] = world().room.plan.view.steer(c, s), k = (u * x + v * y) / (Math.hypot(u, v) || 1); if (!best || k > best[0]) best = [k, c, s]; } return best.slice(1); };
const HOW = {
  tap(e) { const [x, y] = pixel(OVERWORLD.drawnAt({ x: e.x, y: e.y })); OVERWORLD.tap(x, y - 14, S); OVERWORLD.release(); },
  stick(e, way) { [input.ax, input.ay] = stick(way); },
  drag(e, way) { const [x, y] = stick(way); OVERWORLD.tap(195, 500, S); OVERWORLD.drag(x * 60, y * 60); },
};
const ZOOM = { tap: 0.6, stick: 1, drag: 1.25 };                       // how close the square is seen; the rooms take no notice
let trips = 0; for (const [part, , x, y, turn] of DEMO.HOUSES) for (const how in HOW) {
  const say = part + ' by ' + how + ': '; S.landZoom = ZOOM[how]; still(); if (WALK.part() !== 'square') { WALK.jump({ part: 'square' }); still(); } const into = turn ? [-1, 0] : [0, -1]; put(x + 0.5 - into[0] * 3, y + 0.5 - into[1] * 3);
  HOW[how](world().E.find(e => e.act === part), into); let t = run(() => WALK.part() === part); ck(WALK.part() === part, say + 'no way in'); if (WALK.part() !== part) continue; ck(OVERWORLD._cam().z === world().room.plan.zoom, say + 'the room is seen from ' + OVERWORLD._cam().z);
  const w = world(), d = w.room.plan.doors[0], p = w.player, off = () => [((p.x - w.room.x) / T - d.mid.x) * -d.out[0] + ((p.y - w.room.y) / T - d.mid.y) * -d.out[1], Math.cos(p.heading) * -d.out[0] + Math.sin(p.heading) * -d.out[1]]; ck(off()[0] < 1 && off()[1] > 0.9, say + 'one does not stand in the door, looking in');
  rest(1.5); ck(WALK.part() === part, say + 'thrown out again'); still(); rest(1); ck(WALK.part() === part && !w.room.plan.solid(Math.floor((p.x - w.room.x) / T), Math.floor((p.y - w.room.y) / T)), say + 'inside, but not on its floor');
  put(d.mid.x - d.out[0] * 1.6, d.mid.y - d.out[1] * 1.6); HOW[how](world().E.find(e => e.way), d.out); run(() => WALK.part() === 'square'); ck(WALK.part() === 'square', say + 'no way out'); if (WALK.part() !== 'square') continue;
  rest(1.5); ck(WALK.part() === 'square', say + 'drawn in again'); still(); rest(1.5); const q = world(), at = [(q.player.x - q.room.x) / T - x - 0.5, (q.player.y - q.room.y) / T - y - 0.5], front = -(at[0] * into[0] + at[1] * into[1]); ck(WALK.part() === 'square' && front > 0.5 && (how !== 'tap' || (front < 2.2 && Math.abs(at[0] * into[1] - at[1] * into[0]) < 0.6)), say + 'one does not come out before the house: ' + at.map(v => v.toFixed(1))); trips++;
}
console.log(trips + ' times in and out');
// Along the front of a house, past its door: nobody is taken in.
for (const [part, , x, y, turn] of DEMO.HOUSES) { still(); if (WALK.part() !== 'square') { WALK.jump({ part: 'square' }); still(); } const along = turn ? [0, 1] : [1, 0]; put(x + 0.5 + (turn ? 0.95 : -2), y + 0.5 + (turn ? -2 : 0.95)); [input.ax, input.ay] = stick(along); rest(1.6); ck(WALK.part() === 'square', 'whoever walks past ' + part + ' is taken in'); }

// ── everything in use, and other rooms ──
let used = 0; for (const [part] of DEMO.HOUSES) for (let n = 0; n < 4; n++) {
  still(); if (WALK.part() !== part) { WALK.goTo({ part }); run(() => WALK.part() === part, 30); still(); rest(1); } if (n) { const was = JSON.stringify(HallRig.ROOMS[WALK.roomOf(part)].things); DEMO.another(); rest(0.6); still(); ck(WALK.part() === part && JSON.stringify(HallRig.ROOMS[WALK.roomOf(part)].things) !== was, part + ': "Another one" changes nothing'); rest(0.5); ck(WALK.part() === part, part + ': the new room throws one out'); }
  const things = world().E.filter(e => e.kind === 'thing' && !e.way); ck(things.length > 0, part + ' has nothing to use'); for (const e of things) { rest(0.3); HOW.tap(e); run(() => !!world().dlg, 8); if (!world().dlg) OVERWORLD.order(e), run(() => !!world().dlg, 8); ck(!!world().dlg && world().dlg.text.length > 10, part + ': ' + e.name + ' does not answer'); ck(WALK.hush(), 'and lets go again'); used++; }
}
console.log(used + ' things used');

// ── a little at a time ──
// What a kit works out later, with pauses, is point for point what it makes at once; no pause is far from the next.
{ const { kit, M, planks, rocks } = BldgRig.parts, wood = M(0x9c6b3f, 'wood'), glass = M(0x88aacc, 'glass'), make = k => { k.at([1, 0, 2], () => { for (let i = 0; i < 40; i++) k.box(wood, [k.jit(1), i, 0], [1, 0.2, 0.3], 0.02, [0, k.jit(0.1), 0], 2); }, [0, 0.4, 0]); k.lathe(glass, [0, 1, 0], [[0, 0], [0.2, 0], [0.1, 0.4], [0, 0.4]]); k.tube(wood, [[0, 0, 0], [1, k.rnd(), 0], [2, 0, 1]], 0.1, { sq: 1 }); k.blob(M((p, u) => u > 0.5 ? 0xff0000 : 0x00ff00), [0, 0, 0], [1, 1, 1], { n: 0.1 }); k.plate(wood, [[0, 0], [1, 0], [1, 1]], 0, 0.1); planks(k, wood, 0, 1, 0, () => 1, 0, 0.05, 0.1); rocks(k, glass, 0, 2, 0, 0.2, 0.2, 0.3); };
  const a = kit(5), b = kit(5, null, true); make(a); make(b); ck(!b.pos.length, 'a kit for later has points at once'); let from = 0, most = 0, n = 0; for (const _ of b.settling()) { most = Math.max(most, b.pos.length - from); from = b.pos.length; n++; } ck(n > 3 && most < 9000, 'a kit for later rests ' + n + ' times, ' + most + ' numbers at the most'); for (const q of ['pos', 'nrm', 'col', 'mat', 'loc', 'idx']) ck(a[q].length > 0 && JSON.stringify(a[q]) === JSON.stringify(b[q]), 'made later, a kit has another ' + q); }

// ── the halls ──
// What the halls of Mira Station are made of, point by point. Changed on purpose? Then this number changes with them.
{ const sum = crypto.createHash('sha1'); for (const id in MIRA_STATION.parts) { const part = MIRA_STATION.parts[id]; RoomRig.add('walk_' + id, { ...part, doors: part.doors.map(d => ({ ...d, sign: MIRA_STATION.parts[d.to].name.toUpperCase() })) }); HallRig.flies('vulture'); const A = HallRig.assemble('walk_' + id), m = A.k.done(); for (const k of ['pos', 'nrm', 'col', 'mat', 'loc', 'idx']) sum.update(Buffer.from(m[k].buffer, m[k].byteOffset, m[k].byteLength)); sum.update(JSON.stringify([A.view, A.lights, A.solid])); } const got = sum.digest('hex').slice(0, 16); console.log('halls: ' + got); ck(got === '33edbd6cc8e9dfca', 'the halls of Mira Station are no longer what they were: ' + got); }

if (fails.length) { console.log(fails.length + ' failures'); for (const f of [...new Set(fails)].slice(0, 40)) console.log('FAIL: ' + f); process.exit(1); }
console.log('ALL GREEN');
