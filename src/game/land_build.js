// land_build.js — an area of land and what a player has done to it: claimed, cleared, powered, built. Pure rules: no DOM, no world state,
// no prices paid here. What can be built is content/buildings.js; overworld.js asks, pays and draws.
//
//   the record, sv.areas[id], on top of what land_areas.js keeps there; a tile is y * w + x
//     v         the number of this shape; mend() brings older ones up to it
//     claimed   1 once the deed is bought
//     felled, broken    [tile, ...]: trees and rocks that are gone for good
//     stations  [n, ...]: which of def.sites have theirs, in the order they were built
//     built     [[thing, x, y, turn, more], ...]: x, y as in the things of land_rig.js; more: the day a seedling was set, the animals of a barn
//     beds      { crop, or '-' for none: 'tile and state in base 36, ...' }
//     store     { crop: how many }: what the collectors brought to the barn
//   the def of land that can be claimed also has
//     deed      where its sign stands: the tile of a thing with find { kind: 'sign', deed: 1 }
//     saplings  [piece, piece, piece]: what a seedling grows into there, where it is no oak, birch or pine
//     sites     [{ piece, name, at: [x, y], turn }, ...]: where a power station can stand
//
//   open(def, rec, days)   the land at work, a tract: { def, rec, mw, mh, tilled, crops, sprinklers, lanterns, domes, wild, gone, version }; the fields
//                        read like a farm of today's save. days(crop): nights it takes, undefined if there is no such crop
//   keep(t)              writes the fields back into the record
//   rows(t, day)         all that stands there: [{ key, id, row, site, piece, x, y, turn, tree }]
//   survey(t, plan, day)      what each tile is and what can be reached, worked out again only after a change
//   fits(t, plan, day, what, x, y, turn, hero)   { why: null or a sentence, tiles, thing }; what: a thing, or a number, the station of that site
//   lacks(t, what)       what is missing before money: a sentence, or null
//   put, hold, take      builds; says why something must stay, or null; tears down and returns what comes back
//   gather(t, yields)    the collectors at dawn: yields(crop) or 0 if it is not ripe
const LandBuild = (() => {
  'use strict';
  const { THINGS, LAND } = BUILDINGS, { PIECES } = LandPieces, SHAPE = 1, NEAR = [[1, 0], [-1, 0], [0, 1], [0, -1]], ROUND = [...NEAR, [1, 1], [-1, 1], [1, -1], [-1, -1]], TREES = ['oak', 'birch', 'pine'];
  const FREE = 0, GROUND = 1, NODE = 2, THING = 3, SITE = 4, KEPT = 5, BED = 6;   // what a tile is
  const list = v => Array.isArray(v) ? v : [], tiles = v => [...new Set(list(v).filter(i => Number.isInteger(i) && i >= 0))], isObj = o => !!o && typeof o === 'object' && !Array.isArray(o), plural = (n, k) => n + ' ' + k + (n === 1 ? '' : 's');

  // ── the record ──────────────────────────────────────────────────────────
  // An older or a damaged record gets every part it lacks; what it has and nobody knows here stays in it.
  function mend(rec) {
    if (!rec.claimed) return; rec.claimed = 1; for (const k of ['felled', 'broken', 'stations']) rec[k] = tiles(rec[k]);
    rec.built = list(rec.built).filter(q => Array.isArray(q) && typeof q[0] === 'string' && Number.isInteger(q[1]) && Number.isInteger(q[2])).map(([id, x, y, turn, more]) => [id, x, y, turn ? 1 : 0, ...(more == null ? [] : [more])]);
    for (const k of ['beds', 'store']) if (!isObj(rec[k])) rec[k] = {}; for (const k in rec.store) if (!(rec.store[k] > 0)) delete rec.store[k]; rec.v = SHAPE;
  }
  // A bed in one number: its tile, how far the crop is in half days, wet, sip, dry, and over + 1.
  const HALF = 64, STATE = 64;
  function open(def, rec, days) {
    const t = { def, rec, mw: def.w, mh: def.h, tilled: [], crops: {}, sprinklers: {}, lanterns: {}, domes: {}, wild: !!def.sites, gone: new Set([...list(rec.felled), ...list(rec.broken)]), version: 0 }, size = def.w * def.h;
    for (const [sp, row] of Object.entries(rec.claimed ? rec.beds : {})) for (const word of String(row).split(' ')) {
      const n = parseInt(word, 36), i = Math.floor(n / HALF / STATE); if (!(i >= 0 && i < size) || t.tilled.includes(i)) continue; t.tilled.push(i); if (sp === '-' || !days(sp)) continue;
      const s = n % STATE, c = t.crops[i] = { sp, prog: Math.floor(n / STATE) % HALF / 2, wet: s & 1 }; if (s & 2) c.sip = 1; if (s & 4) c.dry = 1; if (s >> 3) c.over = (s >> 3) - 1;
    }
    changed(t); return t;
  }
  function keep(t) {
    if (!t.rec.claimed) return; const out = {};
    for (const i of t.tilled) { const c = t.crops[i], n = c ? Math.min(HALF - 1, Math.round(c.prog * 2)) * STATE + (c.wet ? 1 : 0) + (c.sip ? 2 : 0) + (c.dry ? 4 : 0) + (c.over == null ? 0 : c.over + 1 << 3) : 0, k = c ? c.sp : '-'; (out[k] = out[k] || []).push((i * HALF * STATE + n).toString(36)); }
    t.rec.beds = Object.fromEntries(Object.entries(out).map(([k, l]) => [k, l.join(' ')]));
  }
  function changed(t) { t.version++; t.sprinklers = {}; for (const [id, x, y] of list(t.rec.built)) if (THINGS[id] && THINGS[id].waters) t.sprinklers[y * t.mw + x] = 1; }
  function claim(t, rec) { t.rec = rec; Object.assign(rec, { claimed: 1, seed: t.def.seed }); mend(rec); changed(t); }

  // ── what stands there ───────────────────────────────────────────────────
  const known = t => list(t.rec.built).filter(q => THINGS[q[0]] && THINGS[q[0]].piece), grown = (q, day) => THINGS[q[0]].grows && day - (q[4] | 0) >= THINGS[q[0]].grows;
  function rows(t, day) {
    const out = known(t).map(q => { const [id, x, y, turn] = q, tree = grown(q, day); return { key: x + '_' + y, id, row: q, piece: tree ? (t.def.saplings || TREES)[(x * 7 + y * 13) % 3] : THINGS[id].piece, x, y, turn, tree }; });
    for (const n of list(t.rec.stations)) { const s = (t.def.sites || [])[n]; if (s) out.push({ key: 'station_' + n, site: n, piece: s.piece, x: s.at[0], y: s.at[1], turn: s.turn || 0 }); } return out;
  }
  const each = (t, q, f) => { for (let y = q.y0; y < q.y1; y++) for (let x = q.x0; x < q.x1; x++) if (x >= 0 && y >= 0 && x < t.mw && y < t.mh) f(y * t.mw + x); }, tilesOf = (t, q) => { const out = []; each(t, q, i => out.push(i)); return out; };
  const hasDoor = q => !!q.P.model || q.P.door, inside = (t, x, y) => x >= 0 && y >= 0 && x < t.mw && y < t.mh;
  // The land as it was made, once for a plan: the same for as long as it stands.
  function bare(t, plan) {
    if (t.bare && t.bare.plan === plan) return t.bare; const size = t.mw * t.mh, kind = new Uint8Array(size), shut = new Uint8Array(size), keep = (x, y) => { if (inside(t, x, y)) kind[y * t.mw + x] = KEPT; };
    for (let y = 0; y < t.mh; y++) for (let x = 0; x < t.mw; x++) { const i = y * t.mw + x; shut[i] = +!plan.bare(x, y); kind[i] = shut[i] || !['grass', 'field'].includes(plan.ground(x, y)) ? GROUND : FREE; }
    for (const { at: [x0, y0, x1, y1], out: [x, y] } of Object.values(t.def.ways || {})) { for (let v = y0 - 1; v <= y1 + 1; v++) for (let u = x0 - 1; u <= x1 + 1; u++) keep(u, v); keep(x, y); }
    const sites = (t.def.sites || []).map(s => plan.thing(s.piece, ...s.at, { turn: s.turn }, 0)); for (const q of sites) { each(t, q, i => { kind[i] = SITE; }); keep(...q.door); }
    const signs = plan.finds.filter(q => q.o.find.kind !== 'node'); for (const q of signs) { each(t, q, i => { kind[i] = THING; shut[i] = 1; }); for (const [a, b] of NEAR) keep(q.x0 + a, q.y0 + b); }
    return t.bare = { plan, kind, shut, sites, signs, nodes: plan.finds.filter(q => q.o.find.kind === 'node') };
  }
  // kind: what each tile is · shut: nobody walks there · reach: what one can walk to from the way in; the sites count as built, so nothing leans on them ·
  // must: [name, tiles of which one has to be in reach]
  function survey(t, plan, day) {
    if (t.now && t.now.plan === plan && t.now.version === t.version && t.now.day === day && t.now.beds === t.tilled.length) return t.now; const B = bare(t, plan), kind = B.kind.slice(), shut = B.shut.slice(), must = [], round = (x, y) => ROUND.map(([a, b]) => [x + a, y + b]).filter(q => inside(t, ...q)).map(([u, v]) => v * t.mw + u), nodes = B.nodes.filter(q => !t.gone.has(q.y0 * t.mw + q.x0));
    const ways = Object.values(t.def.ways || {}).map(k => k.out[1] * t.mw + k.out[0]), things = rows(t, day).map(r => ({ ...r, ...plan.thing(r.piece, r.x, r.y, { turn: r.turn }, 0), id: r.id })); for (const i of ways) must.push(['the way out', [i]]);
    for (const q of nodes) { const i = q.y0 * t.mw + q.x0; if (kind[i] !== SITE) kind[i] = NODE; shut[i] = 1; must.push(['a ' + q.o.find.name.toLowerCase(), round(q.x0, q.y0)]); }
    for (const i of t.tilled) { kind[i] = BED; must.push(['a bed', [i]]); }
    for (const q of things) { each(t, q, i => { kind[i] = THING; if (!q.P.walk) shut[i] = 1; }); if (q.tree) must.push(['a tree', round(q.x, q.y)]); if (!hasDoor(q)) continue; const [x, y] = q.door, i = y * t.mw + x; if (kind[i] === FREE) kind[i] = KEPT; must.push(['the door of ' + nameOf(t, q), [i]]); }
    B.sites.forEach((q, n) => { each(t, q, i => { shut[i] = 1; }); if (!t.rec.stations || !t.rec.stations.includes(n)) must.push(['the site for a station', [q.door[1] * t.mw + q.door[0]]]); }); for (const q of B.signs) must.push(['the sign', round(q.x0, q.y0)]);
    return t.now = { plan, version: t.version, day, beds: t.tilled.length, kind, shut, must, nodes, things, ways, reach: flood(t, shut, ways[0]) };
  }
  function flood(t, shut, from) { const seen = new Uint8Array(shut.length), q = [from]; seen[from] = 1; for (const i of q) { const x = i % t.mw, y = (i / t.mw) | 0; for (const [a, b] of NEAR) { const j = i + b * t.mw + a; if (inside(t, x + a, y + b) && !seen[j] && !shut[j]) { seen[j] = 1; q.push(j); } } } return seen; }
  const nameOf = (t, r) => r.site != null ? t.def.sites[r.site].name.toLowerCase() : 'the ' + THINGS[r.id].name.split(',')[0].toLowerCase();

  // ── building ────────────────────────────────────────────────────────────
  const power = t => ({ have: list(t.rec.stations).length * LAND.power, used: known(t).reduce((n, q) => n + THINGS[q[0]].draw, 0) }), small = t => known(t).filter(q => THINGS[q[0]].small).length;
  const price = (t, what) => { const { gold = 0, wood = 0, stone = 0, ore = 0, crystal = 0 } = typeof what === 'number' ? LAND.station(list(t.rec.stations).length) : THINGS[what]; return { gold, wood, stone, ore, crystal }; };
  function lacks(t, what) {
    if (typeof what === 'number') return null; const { draw, most, digs, small: tiny, name } = THINGS[what], { have, used } = power(t), more = used + draw - have;
    if (more > 0) return 'needs ' + more + ' more power: ' + (list(t.rec.stations).length < (t.def.sites || []).length ? 'build a station or tear something down' : 'tear something down');
    if (tiny && small(t) >= LAND.small) return LAND.small + ' small things are all this land takes: tear one down first'; const n = digs ? t.tilled.length : known(t).filter(q => q[0] === what).length; return most && n >= most ? (digs ? most + ' beds are' : name.split(',')[0] + ': ' + most + (most > 1 ? ' are' : ' is')) + ' all this land takes' : null;
  }
  const WHY = { [GROUND]: 'Only open grass will do', [NODE]: 'Clear the trees and rocks here first', [THING]: 'Something stands here already', [SITE]: 'This ground is kept for a power station', [KEPT]: 'The way to a door must stay free', [BED]: 'There are beds here' };
  function fits(t, plan, day, what, x, y, turn, hero) {
    const N = survey(t, plan, day), at = (u, v) => v * t.mw + u;
    if (typeof what === 'number') { const q = bare(t, plan).sites[what], left = N.nodes.filter(k => k.x0 >= q.x0 && k.x0 < q.x1 && k.y0 >= q.y0 && k.y0 < q.y1 || k.x0 === q.door[0] && k.y0 === q.door[1]), n = k => left.filter(q => (q.o.find.node === 'tree') === k).length; return { thing: q, tiles: tilesOf(t, q), why: list(t.rec.stations).includes(what) ? 'The station stands here already' : left.length ? 'Clear the site first: ' + [n(true) && plural(n(true), 'tree'), n(false) && plural(n(false), 'rock')].filter(Boolean).join(' and ') + ' to go' : null }; }
    const D = THINGS[what]; if (D.digs) { const r = (D.digs - 1) / 2, all = tilesOf(t, { x0: x - r, x1: x + r + 1, y0: y - r, y1: y + r + 1 }), free = all.filter(i => N.kind[i] === FREE && N.reach[i]).slice(0, Math.max(0, D.most - t.tilled.length)); return { tiles: free.length ? free : all, why: free.length ? null : WHY[N.kind[at(x, y)]] || WHY[GROUND] }; }
    const q = plan.thing(D.piece, x, y, { turn }, 0), all = tilesOf(t, q), whole = (q.x1 - q.x0) * (q.y1 - q.y0) === all.length, bad = all.find(i => N.kind[i] !== FREE && !(D.waters && N.kind[i] === BED)), out = why => ({ thing: q, tiles: all, why });
    if (!whole) return out('Past the edge of your land'); if (bad != null) return out(WHY[N.kind[bad]]); if (D.waters && all.some(i => t.crops[i])) return out('Something grows on this bed'); const front = hasDoor(q) ? at(...q.door) : null; if (front != null && (!inside(t, ...q.door) || N.shut[front])) return out('The door needs a free tile before it'); if (front != null && N.kind[front] === BED) return out('The door would open onto a bed');
    if (all.every(i => !N.reach[i])) return out('Nobody could walk there'); if (q.P.walk) return out(null);
    const shut = N.shut.slice(); for (const i of all) shut[i] = 1; const now = flood(t, shut, N.ways[0]), own = new Set(all), h = hero && at(...hero), need = [...N.must.filter(([n, l]) => !(D.waters && n === 'a bed' && own.has(l[0]))), ...(front != null ? [['its own door', [front]]] : []), ...(hero && !own.has(h) ? [['you', N.shut[h] ? ROUND.map(([a, b]) => h + b * t.mw + a) : [h]]] : [])];
    const lost = need.find(([, l]) => l.some(i => N.reach[i]) && !l.some(i => now[i])); return out(lost ? 'This would wall off ' + lost[0] : null);
  }
  // Puts it there; the caller has asked fits() and lacks() and has paid.
  function put(t, plan, day, what, x, y, turn, more) {
    if (typeof what === 'number') t.rec.stations.push(what); else if (THINGS[what].digs) { t.tilled.push(...fits(t, plan, day, what, x, y, turn).tiles); keep(t); } else t.rec.built.push([what, x, y, turn ? 1 : 0, ...(more == null ? [] : [more])]); changed(t);
  }
  function hold(t, r) { const { have, used } = power(t); const over = used - have + LAND.power; return r.site != null && over > 0 ? over + ' of its power ' + (over === 1 ? 'is' : 'are') + ' in use: tear down what needs it first' : null; }
  // What tearing down gives: a station as much of the last one's price, whichever goes; a barn's store when no other barn is left to hold it.
  function worth(t, r) { if (r.beds) return {}; const p = r.site != null ? LAND.station(t.rec.stations.length - 1) : price(t, r.id); return Object.fromEntries(Object.entries(p).map(([k, n]) => [k, Math.floor(n * LAND.back[k])]).filter(([, n]) => n)); }
  function take(t, r) {
    const back = worth(t, r); let store = null; if (r.beds) { for (const i of r.beds) delete t.crops[i]; t.tilled = t.tilled.filter(i => !r.beds.includes(i)); keep(t); } else if (r.site != null) t.rec.stations = t.rec.stations.filter(n => n !== r.site);
    else { t.rec.built.splice(t.rec.built.indexOf(r.row), 1); if (THINGS[r.id].stores && !stored(t)) { store = t.rec.store; t.rec.store = {}; } } changed(t); return { back, store };
  }
  // A tree or a rock goes for good; a tree somebody planted leaves its place.
  function fell(t, node, x, y) { const own = t.rec.built.findIndex(q => q[1] === x && q[2] === y && THINGS[q[0]] && THINGS[q[0]].grows), i = y * t.mw + x; if (own >= 0) t.rec.built.splice(own, 1); else { t.gone.add(i); t.rec[node === 'tree' ? 'felled' : 'broken'].push(i); } changed(t); }
  const stored = t => known(t).some(q => THINGS[q[0]].stores);
  function gather(t, yields) {
    if (!stored(t)) return 0; let all = 0; for (const [id, x, y] of known(t)) { const D = THINGS[id]; if (!D.gathers) continue; let left = D.gathers;
      for (const k of Object.keys(t.crops)) { const n = left && Math.abs(k % t.mw - x) <= D.reach && Math.abs(((k / t.mw) | 0) - y) <= D.reach && yields(t.crops[k]); if (!n) continue; t.rec.store[t.crops[k].sp] = (t.rec.store[t.crops[k].sp] | 0) + n; delete t.crops[k]; left--; all += n; } } return all;
  }
  return { mend, open, keep, claim, rows, survey, fits, lacks, power, price, small, put, hold, worth, take, fell, gather, nameOf, stored, FREE, BED };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = LandBuild;
