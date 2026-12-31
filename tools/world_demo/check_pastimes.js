// One thing more to do at every landmark (LANDS.pastimes, game/land_marks.js), checked: node tools/world_demo/check_pastimes.js [world...]   (0 = all green)
// Every landmark of every world has its row, no two of a world alike; each is played by the page's own code from the talk to its end: done within a
// minute, paid once and no more than a find, the hero back where he was with his feet and his hands free, and it can be done again. Without drawing.
const { load } = require('./areas_page.js'), fails = [], ck = (c, m) => { if (!c && fails.length < 30) fails.push(m); return c; }, KINDS = ['climb', 'light', 'play', 'call', 'pass', 'swing', 'leave', 'look'], MOST = 120, all = process.argv.slice(2); let n = 0, longest = 0, dearest = 0;
for (const key of all.length ? all : ['mira', 'cinder', 'sorn', 'dusk', 'vesper', 'selene']) {
  const g = load({}, '', key), { OVERWORLD: O, LandAreas, T } = g, L = LandAreas.WORLDS[key], { world, run, S, input } = g; run(() => !world().fadeDir, 5);
  const marks = Object.entries(L.areas).flatMap(([a, d]) => (d.kept || []).filter(k => k[0].startsWith('lm_')).map(k => [a, ...k])), rows = L.pastimes || {}, kinds = Object.values(rows).map(r => r.do);
  ck(marks.length === 4, key + ' has ' + marks.length + ' landmarks'); ck(new Set(kinds).size === kinds.length, key + ': two alike: ' + kinds); for (const id in rows) ck(marks.some(m => m[1] === id), id + ' is no landmark');
  for (const [area, id, x, y] of marks) {
    const row = rows[id]; if (!ck(row, id + ' has nothing to do')) continue; n++; ck(KINDS.includes(row.do), id + ': ' + row.do); for (const k of ['ask', 'verb', 'done', 'gives']) ck(row[k], id + ' without ' + k);
    const worth = Object.entries(row.gives).reduce((a, [k, v]) => { ck(k === 'credits' || O.SEEDS[k] || O.GOODS[k], id + ' gives ' + k); return a + v * (k === 'credits' ? 1 : O.SEEDS[k] ? O.SEEDS[k].cost : O.GOODS[k].sell); }, 0); dearest = Math.max(dearest, worth); ck(worth > 0 && worth <= MOST, id + ' gives the worth of ' + worth);
    O._goArea(area, x, y + 1); run(() => !world().fadeDir, 5); const w = world(), p = w.player, e = w.byId[id], { sv } = w, free = () => !p.off && (!w.play || w.play.free); w.card = null;
    const purse = () => JSON.stringify([S.credits, sv.inv, S.seedBag]), talk = () => { w.dlg = null; O._doAction(w, S, { type: 'landmark', ent: e }); return (w.dlg ? w.dlg.choices : []).find(c => c[0] === row.ask); };
    if (!ck(talk() && sv.flags[id] === 2, id + ': the first visit does not ask')) continue;
    const play = () => { const c = talk(); w.dlg = null; const from = [p.x, p.y], was = sv.flags['did_' + id]; if (was) sv.flags['did_' + id] = -1; let t = 0, held = true; c[1](); run(() => { t += 1 / 60; if (w.play && !w.play.free && !w.play.off) held = held && Math.hypot(p.x - from[0], p.y - from[1]) < 1; if (Math.floor(t * 60) % 42 === 0 && w.play && !w.play.free && !(sv.flags['did_' + id] > 0)) input.dock = true; return sv.flags['did_' + id] > 0; }, 60);
      ck(sv.flags['did_' + id] === sv.day, id + ' was not done'); ck(held, id + ': he wandered off'); longest = Math.max(longest, t); run(() => false, 0.5); if (w.play && !w.play.free) g.LandMarks.stop(w.play); run(() => free() && !w.play, 12); ck(free() && !w.play, id + ' does not end'); if (row.do !== 'pass') ck(Math.hypot(p.x - from[0], p.y - from[1]) < 1, id + ' left him elsewhere'); };
    const a = purse(); play(); const b = purse(); ck(a !== b, id + ' gave nothing'); play(); ck(purse() === b, id + ' paid twice');
    const q = O._findPath(w, Math.floor(p.x / T), Math.floor(p.y / T), ...Object.values(L.areas[area].ways)[0].out); ck(q && q.length, id + ': no way on from there');
    if (q) { const at = [p.x, p.y]; p.path = q; run(() => false, 1.5); ck(world() !== w || Math.hypot(p.x - at[0], p.y - at[1]) > T, id + ': he does not walk on'); p.path = null; }
  }
}
console.log(n + ' landmarks, each with one thing more to do; the longest took ' + longest.toFixed(1) + ' s, the dearest gift is worth ' + dearest);
console.log(fails.length ? fails.map(f => 'FAIL  ' + f).join('\n') + '\nPASTIMES TEST FAILED' : 'PASTIMES TEST ALL GREEN'); process.exitCode = fails.length ? 1 : 0;
