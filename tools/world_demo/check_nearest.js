// What the hero could turn to, checked: node tools/world_demo/check_nearest.js [world ...]   (0 = all green)
// nearest() looks only at what is close by (closeBy); here the same question is asked of every thing of the area, one after the other as it used to be, and
// both have to name the same: from every other tile of every area of every world, and after things went, came and changed places.
const { load } = require('./areas_page.js'), fails = [], ck = (c, m) => { if (!c && fails.length < 30) fails.push(m); return c; }, all = process.argv.slice(2), KINDS = ['npc', 'node', 'site', 'well', 'sign', 'ship', 'door', 'chest', 'shrine', 'pickup', 'relic', 'landmark', 'ring', 'animal', 'thing', 'gate']; let n = 0, found = 0; const took = [0, 0];
for (const key of all.length ? all : ['mira', 'cinder', 'sorn', 'dusk', 'vesper', 'selene']) {
  const g = load({}, '', key), { OVERWORLD: O, LandAreas, T, S, world, run } = g, L = LandAreas.WORLDS[key]; run(() => !world().fadeDir, 5);
  const same = where => { const w = world(), { E } = w, p = w.player; const old = Object.create(w); old.close = { E, n: E.length, last: E[E.length - 1], at: Math.floor(p.x / (6 * T)) + ',' + Math.floor(p.y / (6 * T)), list: E.filter(e => KINDS.includes(e.kind) || e.kind === 'bldg' && e.use) };
    const t0 = performance.now(), a = O._nearest(old, S), t1 = performance.now(), b = O._nearest(w, S), t2 = performance.now(); took[0] += t1 - t0; took[1] += t2 - t1; n++; if (a) found++; ck(a === b, key + ' ' + where + ' at ' + [p.x / T, p.y / T].map(v => v.toFixed(1)) + ': ' + (a && a.id) + ', now ' + (b && b.id)); };
  for (const id in L.areas) {
    const q = Object.values(L.areas[id].ways)[0]; O._goArea(id, ...(q ? q.out : [5, 5])); run(() => !world().fadeDir, 5); const w = world(), p = w.player, { w: W, h: H } = w.room.plan, was = [p.x, p.y];
    const round = where => { for (let y = 0; y < H; y += 2) for (let x = (y / 2) % 2; x < W; x += 2) { p.x = (x + 0.5) * T; p.y = (y + 0.3) * T; same(id + where); } }; round('');
    const nodes = w.E.filter(e => e.kind === 'node'); nodes.slice(0, 5).forEach(e => { w.E.splice(w.E.indexOf(e), 1); p.x = e.x + 20; p.y = e.y; same(id + ', one gone'); w.E.push(e); same(id + ', and back'); }); if (nodes[6]) { const { sv } = w; sv.gone[nodes[6].id] = sv.day; p.x = nodes[6].x; p.y = nodes[6].y; same(id + ', felled'); delete sv.gone[nodes[6].id]; }
    [p.x, p.y] = was; p.path = [{ x: p.x + 6 * T, y: p.y - 6 * T }]; run(() => { same(id + ', walking'); return false; }, 4); p.path = null; if (world() !== w) run(() => !world().fadeDir, 5);
  }
}
console.log(n + ' places asked, something near at ' + found + '; looking at everything took ' + (took[0] / n * 1000).toFixed(1) + ' µs, now ' + (took[1] / n * 1000).toFixed(1) + ' µs'); console.log(fails.length ? fails.map(f => 'FAIL  ' + f).join('\n') + '\nNEAREST TEST FAILED' : 'NEAREST TEST ALL GREEN'); process.exitCode = fails.length ? 1 : 0;
