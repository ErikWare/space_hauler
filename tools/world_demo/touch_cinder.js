// Cinder played in the game itself with real taps on a phone's screen, from the title: LOAD GAME, the slot, LAND. The hands are those of touch_mira.js.
//   PLAYWRIGHT=<module> node tools/world_demo/touch_cinder.js [folder for pictures] [act ...]     0 = all finished. An act takes about a minute.
// `full` is a save in which the build before the turn had opened everything on Cinder (old_cinder.json, made by check_caves.js --old).
const { play } = require('./touch.js'), CAVES = require('./touch_caves.js'), M = require('./touch_mira.js'), { SAVES: { NEW, HALF, FULL }, saveOf, slot, first, button, get, to, walk, rich, into, out, close } = M, OLD = require('./old_cinder.json').cinder;
const WAS = g => get(g, () => { const { sv } = OVERWORLD._world(), top = OVERWORLD._world().top; return JSON.stringify([(top || OVERWORLD._world()).sv.quests, sv.flags, sv.inv, sv.gone, sv.house, sv.crops]); });
// Over the plates: a tap for the next piece of the way whenever one can be walked.
const over = async (g, list) => { for (const at of list) { const there = () => get(g, ([x, y]) => { const p = OVERWORLD._world().player; return Math.hypot(p.x / 48 - x - 0.5, p.y / 48 - y - 0.5) < 1.2; }, at); for (let n = 0; n < 40 && !await there(); n++) { await g.go(at, there); await g.p.waitForTimeout(300); } if (!g.say(await there(), 'did not get to ' + at)) return; } };
const PLAY = {
  farm: g => M.plough(g, [65, 76]),
  async quest(g) {   // the first of Cinder's three: a greeting, the asking, the giving
    await get(g, () => { OVERWORLD._world().sv.inv.pepper = 5; }); const sable = async () => { g.say(await to(g, 'sable', () => get(g, () => (OVERWORLD._world().dlg || {}).name === 'Sable')), 'Sable was not reached'); await g.shot('sable'); await g.answer(0); }; for (let n = 0; n < 3; n++) await sable(); g.say(await get(g, () => OVERWORLD._world().sv.quests.c_grain) === 2, 'the quest is not done: ' + await get(g, () => JSON.stringify(OVERWORLD._world().sv.quests)));
  },
  sleep: g => M.night(g, 'Cinder'),
  async job(g) { await walk(g, 'road'); await g.shot('road'); await walk(g, 'town'); await g.shot('town'); await into(g, 'hall'); await g.shot('hall'); await M.board(g); await out(g); await g.shot('street'); },
  async rooms(g) { await walk(g, 'town'); for (const id of ['h6', 'guild', 'cantina']) await CAVES.inside(g, id); },
  async finds(g) { const t = Date.now(); await g.get('f_home_45_101'); console.log('  first find ' + ((Date.now() - t) / 1000).toFixed(0) + ' s after the landing'); await g.shot('chest'); await CAVES.cave(g, 'cinder'); },
  async tubes(g) {   // over the plates to the stone at the far end, and back; the chest beside the vent is for the night
    await walk(g, 'kilns'); await g.shot('kilns'); await g.go('lm_cinder_kiln', async () => await g.flag('lm_cinder_kiln') === 2); g.say(await g.flag('lm_cinder_kiln') === 2, 'the kiln did not pay'); await g.shot('kiln'); await close(g).catch(() => 0);
    await g.go([18, 16], async () => await g.area() === 'tubes'); g.say(await g.area() === 'tubes', 'no way into the tubes'); await g.calm(); await g.shot('inside'); await over(g, [[8, 19]]); await g.shot('plates'); await over(g, [[8, 13], [14, 11], [20, 11]]); await g.shot('middle'); await over(g, [[19, 8], [19, 4]]); await g.get('relic_2', 'relic_relic_2'); await g.shot('stone');
    await over(g, [[19, 4], [19, 8], [20, 12]]); await get(g, () => { OVERWORLD._world().sv.time = 21; }); await g.p.waitForTimeout(1200); await g.shot('vent'); await g.get('x_cinder_tubes_0'); await g.shot('chest'); await over(g, [[20, 11], [14, 11], [8, 13], [8, 19], [7, 24]]); await g.leave('kilns'); await g.shot('out');
  },
  async ruin(g) { await walk(g, 'wood'); await g.shot('wood'); await CAVES.ruin(g, 'cinder'); },
  async freighter(g) { await get(g, () => { OVERWORLD._world().sv.quests.q_core_cinder = 1; }); await walk(g, 'shore'); await g.shot('shore'); await CAVES.freighter(g, 'cinder', 'shore'); },
  async vault(g) { await get(g, () => { const { sv, def } = OVERWORLD._world(); for (const q in def.quests) sv.quests[q] = 2; }); await walk(g, 'shore'); await CAVES.vault(g, 'cinder', 'shore'); },
  deed: g => M.claim(g, 'flow', 'The Cooled Flow', [12, 0]),
  async kept(g) {   // the full save of the build before: everything as it was, and all of it still there after a day
    const now = JSON.parse(await WAS(g)), was = [OLD.quests, OLD.flags, OLD.inv, OLD.gone, OLD.house, OLD.crops]; for (const i of [0, 1, 2, 3]) for (const k in was[i]) g.say(JSON.stringify((now[i] || {})[k]) === JSON.stringify(was[i][k]), 'the old save had ' + k + ' ' + JSON.stringify(was[i][k]) + ', now ' + JSON.stringify((now[i] || {})[k])); await g.shot('landed'); await M.night(g, 'Cinder');
  },
};
const START = { farm: NEW, finds: NEW, quest: HALF, job: HALF, rooms: HALF, tubes: HALF, freighter: HALF, ruin: HALF, sleep: NEW, vault: HALF, deed: FULL, kept: FULL }, saved = act => { const s = saveOf(START[act]); if (act !== 'kept') return s; const o = typeof s === 'string' ? JSON.parse(s) : s, at = o.overworld || o.state.overworld; at.cinder = OLD; return o; };
play(PLAY, act => ['game.html', slot, saved(act), first('Cinder')], process.argv.slice(3)).catch(e => { console.error(e); process.exit(1); });
