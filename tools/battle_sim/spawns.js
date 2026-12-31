// Every way enemies come into the game, called through the game's own functions at a place of the wanted danger, and what CONFIG.spawn allows there.
// SPAWNS.ways: name -> (s, at) puts one of them on the map near `at`. A new way gets a line here.
const SPAWNS = (() => {
  const near = (list, at) => list.slice().sort((a, b) => Math.hypot(a.x - at.x, a.y - at.y) - Math.hypot(b.x - at.x, b.y - at.y))[0], st = at => near(ForgeWorld.getStations().map(q => ({ id: q.id, x: q.pos.x, y: q.pos.y })), at).id;
  let all = null;   // the map's own outposts and sites, before the stage is cleared
  const like = (list, at) => ({ ...list.find(o => o.dangerLevel === getDangerLevel(at.x, at.y)), id: 'sim', x: at.x, y: at.y, streamed: false, provoked: false, _ships: [] });
  const outpost = at => { const o = like(all.outposts, at); o.owner = o.faction; o.guardRecs = o.guardRecs.map(() => ({ frac: 1, alive: true, at: 0 })); return o; };
  const enc = type => (s, at) => GAME.triggerEncounter({ id: 1, type, x: at.x, y: at.y, vx: 0, vy: 0, data: {} }, s);
  // The ships of a combat contract, its station put where the player is.
  const contract = (how, c) => (s, at) => { const C = ForgeWorld.getStations().find(q => q.id === st(at)), was = C.pos; C.pos = { x: at.x, y: at.y }; try { GAME[how]({ id: 1, stationId: C.id, seed: (rnd() * 1e9) | 0, ...c }); } finally { C.pos = was; } };
  const bounty = difficulty => contract('_sendContractSquad', { type: 'bounty', difficulty, targetFaction: 'vex', targetName: 'Bounty' });
  const quest = n => ({ id: 9000 + n, wpIndex: n, boosts: {} });
  const ways = {
    pack: (s, at) => { const q = { k: (rnd() * 1e6) | 0, x: at.x, y: at.y, faction: ['vex', 'krag', 'nox'][(rnd() * 3) | 0], lost: {}, ships: [] }; GAME._fillSquad(q); },
    ambush: enc('pirate_ambush'), 'faction battle': enc('faction_battle'), distress: enc('distress_signal'),
    patrol: (s, at) => GAME.spawnFactionPatrol(outpost(at), s),
    outpost: (s, at) => GAME._streamGuardsIn(outpost(at)),
    site: (s, at) => GAME._streamSiteGuardsIn(like(all.sites, at)),
    base: (s, at) => GAME.spawnBasePatrol({ id: 'base_sim', x: at.x, y: at.y, faction: 'nox', _ships: [], lost: [] }),
    'bounty 1': bounty(1), 'bounty 2': bounty(2), 'bounty 3': bounty(3),
    'station raid': contract('_spawnDefenseWave', { type: 'defense', difficulty: 1, raidWave: 0, raidNeeded: 3 }),
    'navy response': s => GAME._spawnPiracyResponse(s, 3),
    'survey skirmish': (s, at) => GAME._spawnMarkSkirmish(quest(1), { x: at.x, y: at.y }),
    'story ambush': s => GAME._spawnNoWinAmbush(quest(2)),
  };
  // For each way and early danger one battle, and pairs that meet. The starter ship fights, and flies when it goes badly.
  const base = { ship: 'vulture', tier: 'normal', guns: ['laser'], systems: ['shield_regen_module', 'combat_hardener', 'burn_drive'], pilots: ['careful', 'flee'], spawns: true, limit: 240 }, scenes = {};
  for (const danger of [1, 2, 3]) for (const pair of [...Object.keys(ways).map(w => [w]), ['pack', 'patrol'], ['outpost', 'ambush'], ['pack', 'pack', 'faction battle']])
    scenes['d' + danger + ' ' + pair.join(' + ')] = { ...base, danger, place: s => { all = { outposts: s.outposts, sites: s.sites }; return FIGHT.spot(danger); }, spawn: (s, at) => { pair.forEach((w, i) => ways[w](s, { x: at.x + 500 - 900 * i, y: at.y + 250 * i })); for (const a of s.aliens) if (a.state === 'IDLE' && !a._warpIn) ForgeFaction.activateGroup(a, s.aliens); } };
  // Every squad the game can send, held against CONFIG.spawn; and what was killed stays away: over a flight, over a reload, not for ever.
  function check(say) {
    const T = ['normal', 'rare', 'unique', 'elite'], C = ['fighter', 'raider', 'gunship', 'carrier'], S = () => CONFIG.spawn, bad = {}; let squads = 0;
    const row = (what, ships, d, loose) => {
      if (!ships.length) return; squads++; const i = d - 1, of = (...r) => ships.filter(a => r.includes(a.packRole)).length, no = t => bad[what + ' at danger ' + d + ': ' + t] = 1;
      if (!loose && ships.length > S().ships[i]) no(ships.length + ' ships'); if (of('webber', 'neuter', 'emp', 'tackle') > S().tricks[i]) no('web, neuter, EMP'); if (of('bomber', 'torpedo') > S().siege[i]) no('siege');
      for (const a of ships) { if (T.indexOf(a.tier) > T.indexOf(a.isLeader ? S().lead[i] : S().crew[i])) no('tier ' + a.tier); if (C.indexOf(a.shipClass) > C.indexOf(S().hull[i])) no('class ' + a.shipClass); }
    };
    const danger = a => a._dangerLevel || a._genDanger, groups = list => Object.values(list.reduce((m, a) => ((m[a.groupId] = m[a.groupId] || []).push(a), m), {}));
    GAME.init(); setSeed(5); let s = GAME.state; all = { outposts: s.outposts, sites: s.sites };
    for (const g of groups(s.aliens)) row('the map\'s packs', g, danger(g[0]));
    for (const o of s.outposts) { s.aliens = []; GAME._streamGuardsIn(o); for (const g of groups(s.aliens)) row('outpost', g, GAME.guardDanger(o)); GAME._streamGuardsOut(o); }
    for (const t of s.sites) { s.aliens = []; GAME._streamSiteGuardsIn(t); row('site', s.aliens, t.dangerLevel, true); GAME._streamSiteGuardsOut(t); }
    for (let d = 1; d <= 9; d++) for (const [w, put] of Object.entries(ways)) { const at = FIGHT.spot(d); if (!at || !all.outposts.some(o => o.dangerLevel === d)) continue; for (let n = 0; n < 20; n++) { s.aliens = []; s.patrols = []; s.x = at.x; s.y = at.y; put(s, at); for (const g of groups(s.aliens)) row(w, g, danger(g[0]), w === 'site' || w === 'story ambush'); } }
    say(!Object.keys(bad).length, squads + ' squads of ' + (Object.keys(ways).length + 1) + ' kinds within the table' + (Object.keys(bad).length ? ': ' + Object.keys(bad).slice(0, 6).join('; ') : ''));

    GAME.init(); s = GAME.state; const step = (x, y, n = 30) => { s.x = x; s.y = y; s.vx = s.vy = 0; s.invuln = 9; for (let i = 0; i < n; i++) GAME.update(1 / 30); }, kill = a => { a.hp.hull = 0; };
    Object.assign(s, { titleOpen: false, tutorialDone: true, docked: false }); ENCOUNTERS.maxActive = 0; PATROLS.maxActiveFaction = 0;
    const o = s.outposts.find(o => o.dangerLevel === 4 && o.owner !== 'player'), q = s.squads.find(q => getDangerLevel(q.x, q.y) >= 3), b = s.enemyBases[0], full = q.ships.length, far = [o.x + 9000, o.y];
    const alive = (o, q, b) => [o._ships.filter(a => a.hp.hull > 0).length, GAME.state.aliens.filter(a => q.ships.includes(a)).length, b._ships.length + b.lost.length];
    b.spawnTimer = 0.01; step(o.x + 3000, o.y); const n = o._ships.length; o._ships.slice(0, 2).forEach(kill); q.ships.slice(0, 2).forEach(kill); b._ships.slice(0, 2).forEach(kill); step(o.x + 3000, o.y); step(...far); step(o.x + 3000, o.y);
    const there = alive(o, q, b), saved = JSON.parse(JSON.stringify(GAME.serializeGame())), lost = b.lost.length; GAME.init(); GAME.applySaveData(saved); s = GAME.state; Object.assign(s, { titleOpen: false, docked: false });
    const o2 = GAME.outpostById(o.id), q2 = s.squads[q.k], b2 = s.enemyBases[0]; step(o.x + 3000, o.y); const again = alive(o2, q2, b2);
    say(there[0] === n - 2 && there[1] === full - 2 && lost === 2, 'killed ships are missing when the player comes back (outpost ' + there[0] + ' of ' + n + ', pack ' + there[1] + ' of ' + full + ', base ' + lost + ' lost)');
    say(again[0] === n - 2 && again[1] === full - 2 && b2.lost.length === 2, 'and after a reload (' + again.join(', ') + ')');
    step(...far); s.t += CONFIG.home.outpost.dead + 5; step(...far); step(o.x + 3000, o.y); say(o2._ships.length === n && alive(o2, q2, b2)[1] === full && !b2.lost.length, 'after ' + CONFIG.home.outpost.dead / 60 + ' minutes of play they are replaced');

    // Half an hour through a cleared sector, from place to place: no enemy wakes, comes or shoots. The same flight before it was cleared, a sixth of it, must meet some.
    const flight = (clear, t) => {
      GAME.init(); setSeed(3); s = GAME.state; Object.assign(s, { titleOpen: false, tutorialDone: true, docked: false, rocks: [], fields: [], obstacles: [] }); const has = q => s.squads.filter(k => GAME.sectorAt(k.x, k.y) === q).length;
      const q = s.sectors.reduce((m, q) => has(q) > has(m) ? q : m), met = new Set(); let leg = 0; s.x = q.main.x + 300; s.y = q.main.y; if (clear) for (const o of q.places) GAME.captureOutpost(o);
      for (let i = 0; i < t * 30; i++) { const p = q.places[leg % q.places.length], dx = p.x + 300 - s.x, dy = p.y - s.y, d = Math.hypot(dx, dy); if (d < 100) leg++; else { s.x += dx / d * 30; s.y += dy / d * 30; } s.vx = s.vy = 0; s.fuel = s.fuelMax; s.dead = false; s.hp.hull = s.hp.hullMax; GAME.update(1 / 30); if (i % 10 === 0) for (const a of s.aliens) if (a.state !== 'IDLE' && a.hp.hull > 0 && GAME.sectorAt(a.x, a.y) === q) met.add(a); }
      return [met.size, q, leg];
    };
    { const [calm, q, legs] = flight(true, 1800), [wild] = flight(false, 300); say(!calm && wild > 5, 'cleared, ' + q.id + ' (' + q.kind.name + ', with a pack of the map) sends ' + calm + ' enemies in 30 minutes and ' + legs + ' flights from place to place; before that ' + wild + ' in five'); }

    // Every kind of home: woken, led away faster than they fly, out of sight. They follow to the limit, stop shooting, and are back at their posts.
    for (const kind of Object.keys(CONFIG.home)) {
      GAME.init(); setSeed(11); s = GAME.state; Object.assign(s, { titleOpen: false, tutorialDone: true, docked: false, obstacles: [], npcTraders: [], rocks: [], fields: [], junk: [] });
      const o = s.outposts.find(o => o.dangerLevel === 4 && o.owner === o.faction), t = s.sites.find(t => t.fight && t.fight.parts.length > 2), q = s.squads.find(q => getDangerLevel(q.x, q.y) === 3), b = s.enemyBases[0], h = s.outposts.find(o => o.dangerLevel === 3 && GAME.helpersOf(o).length === 4), at = { squad: q, patrol: o, outpost: o, base: b, site: t, help: h }[kind];
      if (kind === 'patrol') { GAME.spawnFactionPatrol(o, s); o.guardRecs.forEach(r => { r.alive = false; r.at = 0; }); } if (kind === 'base') GAME.spawnBasePatrol(b);
      if (kind === 'help') { s.x = h.x + 9000; s.y = h.y; h.guardRecs.forEach(r => { r.alive = false; r.at = 0; }); GAME._callHelp(h); s.help.forEach(({ ship }, i) => { ship.x = h.x - 600; ship.y = h.y + i * 60; }); }   // their way there left out
      if (kind !== 'site') s.sites = []; if (kind === 'site' || kind === 'base' || kind === 'squad') s.outposts = [];   // no guns but theirs
      const mine = () => s.aliens.filter(a => kind === 'squad' ? q.ships.includes(a) : a.home && a.home.kind === kind && a.hp.hull > 0 && (kind !== 'site' || a._siteId === t.id)); let far = 0, late = 0, calm = 0;
      step(at.x + (at.r || 200) + 500, at.y, 2); const pack = mine(); ForgeFaction.activateGroup(pack[0], s.aliens);
      for (let i = 0; i < 30 * 120; i++) {
        const was = s.hp.shield + s.hp.armor + s.hp.hull; step(Math.min(at.x + 6000, at.x + (at.r || 200) + 500 + i * 6), at.y, 1); s.fuel = s.fuelMax; for (const p of s.patrols) p.t = 99;
        for (const a of pack) if (a.home.kind === kind) far = Math.max(far, Math.hypot(a.x - a.home.x, a.y - a.home.y) / CONFIG.home[kind].limit); calm = pack.every(a => a.state === 'HOME' || a.state === 'IDLE') ? calm + 1 : 0; if (calm > 60 && s.hp.shield + s.hp.armor + s.hp.hull < was - 1) late++; s.hp.shield = s.hp.shieldMax; s.hp.armor = s.hp.armorMax; s.hp.hull = s.hp.hullMax;
      }
      const home = pack.filter(a => kind === 'help' ? !s.help.some(h => h.ship === a) : a.state === 'IDLE' && Math.hypot(a.x - a.home.x, a.y - a.home.y) < CONFIG.homePost + 60).length;   // helpers: back at their own places
      say(pack.length > 0 && far > 0.6 && far <= 1 && !late && home === pack.length, kind + ': drawn out to ' + far.toFixed(2) + ' of its limit, ' + home + ' of ' + pack.length + ' home again' + (late ? ', ' + late + ' hits after they broke off' : ''));
    }
  }
  return { ways, scenes, check };
})();
globalThis.SPAWNS = SPAWNS;
