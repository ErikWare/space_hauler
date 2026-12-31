// Everything one can build, on every world, checked: node tools/world_demo/check_built.js [world ...]   (0 = all green)
// On each world's land of one's own the three stations and one of every thing the build screen offers are set down, turned both ways, by the page's own
// code, and the model of each is made as it is drawn there, with what turns on it. One that cannot be made stops the whole area from being drawn.
const { load } = require('./areas_page.js'), fails = [], ck = (c, m) => { if (!c) fails.push(m); return c; }, all = process.argv.slice(2); let n = 0;
for (const key of all.length ? all : ['mira', 'cinder', 'sorn', 'dusk', 'vesper', 'selene']) for (const turned of [0, 1]) {
  const g = load({}, '', key), { OVERWORLD: O, LandAreas, LandBuild, LandPieces, LandRig, BldgRig, BUILDINGS, world, run } = g, L = LandAreas.WORLDS[key], land = L.wilds.from.area; run(() => !world().fadeDir, 5);
  O._goArea(land, ...Object.values(L.areas[land].ways).find(q => q.to === 'home').out); run(() => !world().fadeDir, 5); const w = world(), t = w.tract, { plan } = w.room, day = w.sv.day, hero = [Math.floor(w.player.x / g.T), Math.floor(w.player.y / g.T)], want = [];
  LandBuild.claim(t, w.sv.areas[land] = w.sv.areas[land] || {}); for (const q of LandBuild.survey(t, plan, day).nodes) LandBuild.fell(t, q.o.find.node, q.x0, q.y0);
  t.def.sites.forEach((s, i) => { LandBuild.put(t, plan, day, i, 0, 0, 0); want.push([s.name, s.piece]); });
  for (const [id, D] of Object.entries(BUILDINGS.THINGS)) { if (!D.tab || !D.piece) continue; const lacks = LandBuild.lacks(t, id); if (!ck(!lacks, key + ': ' + D.name + ' ' + lacks)) continue; let at = null; for (let y = 0; y < t.mh && !at; y++) for (let x = 0; x < t.mw && !at; x++) if (!LandBuild.fits(t, plan, day, id, x, y, turned, hero).why) at = [x, y]; if (!ck(at, key + ': no place for ' + D.name)) continue; LandBuild.put(t, plan, day, id, ...at, turned, D.herd ? [] : undefined); want.push([D.name, D.piece]); }
  const stands = [...LandBuild.rows(t, day), ...LandBuild.rows(t, day + 99).filter(r => r.tree)]; for (const [name, piece] of want) ck(stands.some(r => r.piece === piece), key + ': ' + name + ' is not in the land');
  for (const q of stands) {
    const made = plan.thing(q.piece, q.x, q.y, { turn: q.turn }), name = q.piece, def = LandPieces.modelOf(q.piece, made.kind || 0, key), m = typeof def === 'string' ? BldgRig.DEFS[def] : def; n++;
    try { for (const d of [m, ...(m.turn ? [{ ...m, id: m.id + '_turn', draw: m.turn.draw }] : [])]) { const s = BldgRig.sculpt(d, LandRig.VIEWS[made.turn || 0]); ck(s.solid > 0 && s.pos.every(Number.isFinite) && s.rect.every(Number.isFinite), key + ': ' + name + ' is no clean model'); } } catch (e) { ck(false, key + ': ' + name + ' cannot be drawn: ' + e.message); }
  }
}
console.log(n + ' things built and drawn'); console.log(fails.length ? fails.map(f => 'FAIL  ' + f).join('\n') + '\nBUILT TEST FAILED' : 'BUILT TEST ALL GREEN'); process.exitCode = fails.length ? 1 : 0;
