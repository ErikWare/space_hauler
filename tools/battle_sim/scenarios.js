// The battles, as data. ship, tier (of every item), ilvl, guns, systems, drones [[tier, class]], danger (of the place and the enemies), enemies.
// lead: tier of the squad's leader. at: from the player. Pilots and numbers wanted: SCENARIO_CHECKS below.
const SCENARIOS = (() => {
  const foe = (faction, danger, count, lead, at = [600, 0], more) => ({ faction, danger, count, lead, at, ...more });
  const ships = (faction, danger, list, at = [600, 0]) => ({ faction, danger, at, ships: list.split(', ').flatMap(w => { const n = parseInt(w) || 1; return Array(n).fill(w.replace(/^\d+ /, '')); }) });
  // Ships and gear as in the even fights, for whole sectors.
  const fits = {
    starter: { ship: 'vulture', tier: 'normal', guns: ['laser'], systems: ['shield_regen_module', 'combat_hardener', 'emp_bomb'] },
    freighter: { ship: 'atlas', tier: 'rare', ilvl: 5, guns: ['laser', 'cannon'], systems: ['shield_regen_module', 'armor_repair_module', 'combat_hardener', 'overload_pulse', 'energy_neut'] },
    destroyer: { ship: 'vex_executor', tier: 'unique', ilvl: 12, guns: ['laser', 'cannon', 'cannon', 'missile'], systems: ['shield_regen_module', 'armor_repair_module', 'combat_hardener', 'overload_pulse', 'emp_bomb'] },
  };
  // Whole sectors (sectors.js), each five ways.
  const ways = {}, sector = (name, fit, kind) => {
    for (const [way, o] of Object.entries({ head: { plan: ['main'] }, cut: { plan: ['main'], cut: true }, outer: { plan: ['outer', 'main'], lure: true }, lure: { plan: ['main'], lure: true }, feint: { plan: ['main'], feint: 0 } }))
      ways[name + '_' + way] = SECTORS.scene({ sector: true, note: name + ' ' + way, ...fits[fit], kind, ...o });
  };
  sector('open', 'starter', 'OPEN'); sector('held', 'starter', 'HELD'); sector('strong', 'freighter', 'STRONGHOLD'); sector('citadel', 'destroyer', 'CITADEL');
  // Every hull in the gear of the danger it is sold at, at every kind of sector, head on and outer places first: run.js hulls, table in backlog/v1.1.0-sectors.md.
  const GUNS = ['laser', 'cannon', 'cannon', 'missile'], small = fits.starter.systems, large = [...fits.freighter.systems, 'emp_bomb', 'stasis_web', 'burn_drive'];
  const gear = { early: { tier: 'normal' }, rare: { tier: 'rare', ilvl: 5 }, unique: { tier: 'unique', ilvl: 8 }, top: { tier: 'unique', ilvl: 12 } }, sold = { vulture: 'early', krag_ironclad: 'rare', atlas: 'rare', vex_lance: 'rare', krag_warbarge: 'rare', nox_veil: 'rare', aegis: 'unique', vex_saber: 'unique', krag_dreadnought: 'top', nox_umbra: 'top', vex_executor: 'top', nox_eclipse: 'top' };
  for (const [ship, g] of Object.entries(sold)) for (const { name: kind } of CONFIG.sector.kinds) for (const [way, plan] of [['head', ['main']], ['outer', ['outer', 'main']]])
    ways['hull ' + ship + ' ' + kind + ' ' + way] = SECTORS.scene({ sector: true, hulls: true, note: ship + ', ' + g + ' gear, ' + kind + ' ' + way, ship, ...gear[g], guns: GUNS, systems: CONFIG.hulls[ship].systemSlots > 3 ? large : small, kind, plan, lure: way === 'outer' });
  // A ship far too weak that turns back, and one that shoots at the platform and lets the guards be.
  ways.citadel_turn = SECTORS.scene({ sector: true, note: 'a freighter at a citadel turns back at the first hit', ...fits.freighter, kind: 'CITADEL', plan: ['main'], pilots: ['turn'], limit: 240 });
  for (const [name, fit, kind] of [['strong', 'freighter', 'STRONGHOLD'], ['citadel', 'destroyer', 'CITADEL']]) ways[name + '_siege'] = SECTORS.scene({ sector: true, note: 'the platform of the main outpost shot down among its guards', ...fits[fit], kind, plan: ['main'], pilots: ['siege'], limit: 300 });
  // Armed heavy body sites with their guards (sites.js). new: what a new game starts with, nothing bought.
  const sites = {}; for (const danger of [2, 3]) sites['site' + danger] = SITES.scene({ note: 'an armed site of danger ' + danger + ' with its guards, the ship of a new game', ship: 'vulture', tier: 'normal', guns: ['laser'], systems: ['shield_regen_module', 'burn_drive'], danger });
  for (const danger of [2, 3]) sites['site' + danger + ' bare'] = { ...sites['site' + danger], ...SITES.scene({ ...sites['site' + danger], bare: true }) };
  // Sites without guns, their guards alone.
  for (const danger of [1, 2, 3, 4]) sites['calm' + danger] = SITES.scene({ note: 'a site without guns of danger ' + danger + ', the ship of a new game', ship: 'vulture', tier: 'normal', guns: ['laser'], systems: ['shield_regen_module', 'burn_drive'], danger, calm: true });
  // A fortress (danger 7 and 8): the destroyer it is made for, and the one two classes below it in the same gear.
  for (const danger of [7, 8]) { sites['fort' + danger] = SITES.scene({ note: 'a fortress of danger ' + danger + ', the largest destroyer', ...fits.destroyer, danger, pilots: ['careful'], limit: 600 }); sites['fort' + danger + ' small'] = SITES.scene({ note: 'a fortress of danger ' + danger + ', a destroyer two classes smaller in the same gear', ship: 'vex_lance', tier: 'unique', ilvl: 12, guns: ['laser', 'cannon'], systems: ['shield_regen_module', 'armor_repair_module', 'emp_bomb'], danger, pilots: ['careful'], limit: 600 }); }
  const even = {
    // Even fights: the enemy has gear of the player's own kind, and a little more of everything than guns alone can beat.
    early: { note: 'starter ship, plain gear, 5 pirates', ship: 'vulture', tier: 'normal', danger: 3, guns: ['laser'], systems: ['shield_regen_module', 'combat_hardener', 'emp_bomb'], enemies: [ships('pirate', 3, '4 fighter rare, webber normal')] },
    middle: { note: 'freighter in rare gear, 8 pirates', ship: 'atlas', tier: 'rare', ilvl: 5, danger: 5, guns: ['laser', 'cannon'], systems: ['shield_regen_module', 'armor_repair_module', 'combat_hardener', 'overload_pulse', 'energy_neut'], enemies: [ships('pirate', 5, '3 fighter elite, 4 fighter rare, webber rare')] },
    late: { note: 'destroyer in unique gear, a Nox gunship with 10 ships and 3 more that join in', ship: 'vex_executor', tier: 'unique', ilvl: 12, danger: 7, guns: ['laser', 'cannon', 'cannon', 'missile'], systems: ['shield_regen_module', 'armor_repair_module', 'combat_hardener', 'overload_pulse', 'emp_bomb'], enemies: [ships('nox', 7, 'officer elite, 7 fighter elite, 2 bomber rare, webber rare'), ships('nox', 7, '3 fighter elite', [700, 500])] },
  };
  // Named finds (CONFIG.loot.named): fights one step too hard, the same gear with and without their knacks; and the ship that only shoots, in the best gear there is, where it loses today.
  const finds = {}, trial = (name, sc, pilots) => { for (const [with_, o] of [['', {}], [' named', { knack: true }]]) finds['finds ' + name + with_] = { ...sc, ...o, finds: true, pilots }; };
  for (const [name, add] of [['early', ships('pirate', 3, '4 fighter rare', [500, 300])], ['middle', ships('pirate', 5, '6 fighter elite', [500, 300])], ['late', ships('nox', 7, '9 fighter elite', [600, -400])]]) trial(name, { ...even[name], enemies: [...even[name].enemies, add] }, ['none', 'all', 'managed']);
  for (const [name, fit, kind] of [['held', 'starter', 'HELD'], ['strong', 'freighter', 'STRONGHOLD'], ['citadel', 'destroyer', 'CITADEL']]) trial(name, SECTORS.scene({ note: name + ', idle, elite gear', ...fits[fit], tier: 'elite', kind, plan: ['main'], limit: 600 }), ['idle']);
  return {
    ...even,
    // The user, 2026-12-30: "the player would get stuck with 10 of them following and couldn't escape". A pack of the starting map and a second one that joins in.
    stuck: { pilots: ['flee', 'stick', 'managed'], note: 'starter ship, early sector, ten behind it, 4000 u from the berth', ship: 'vulture', tier: 'normal', danger: 2, home: 4000, limit: 180, guns: ['laser'], systems: ['shield_regen_module', 'burn_drive', 'stasis_web'], enemies: [foe('vex', 2, 6, 'rare', [300, 0], { kind: 'tackle' }), foe('pirate', 2, 4, 'rare', [-250, 200], { kind: 'swarm' })] },
    ...sites, ...ways, ...finds, ...SPAWNS.scenes,
  };
})();
globalThis.SCENARIOS = SCENARIOS;
// run.js --check: forty battles each or `runs`, [least, most]. won, away, died are shares; fuel is a share of the tank.
globalThis.SCENARIO_CHECKS = [
  ...['early', 'middle', 'late'].flatMap(sc => [   // module and power management decides an even fight
    { sc, pilot: 'none', want: { won: [0.2, 0.8], fuel: [0.08, 0.35] } }, { sc, pilot: 'all', want: { won: [0, 0.75], fuel: [0.75, 1.15] } }, { sc, pilot: 'managed', want: { won: [0.8, 1], fuel: [0.15, 0.4], secs: [40, 100] } }]),
  { sc: 'stuck', pilot: 'flee', want: { safe: [0.95, 1] } },   // the user's case; 1 % before SH-92, 35 % before SH-93
  ...['d1 story ambush', 'd2 pack + patrol', 'd3 outpost + ambush', 'd3 pack + pack + faction battle'].flatMap(sc => ['careful', 'flee'].map(pilot => ({ sc, pilot, want: { safe: [0.95, 1] } }))),   // all ways and dangers: run.js spawns
  ...[2, 3].flatMap(d => [{ sc: 'site' + d, pilot: 'careful', want: { won: [d === 2 ? 0.75 : 0.4, 1], safe: [0.95, 1], fuel: [0.35, 0.85] } }, { sc: 'site' + d, pilot: 'leave', want: { safe: [0.95, 1] } }]),   // 200 fights each: 95 and 56 % won, all got away
  ...[2, 3].flatMap(d => [{ sc: 'calm' + d, pilot: 'careful', want: { won: [0.85, 1], safe: [0.95, 1], fuel: [0.2, 0.6] } }, { sc: 'calm' + d, pilot: 'leave', want: { safe: [0.95, 1] } }]),   // 200 fights each: 100 and 99 % won, all got away
  // A fortress is lost by a ship two classes too small and won by the one that fits in most fights, never unhurt: 100 fights each, 80 and 71 % won, by the small one none.
  ...[7, 8].flatMap(d => [{ sc: 'fort' + d, pilot: 'careful', want: { won: [0.5, 0.93], fuel: [0.3, 0.7], secs: [120, 260], hurt: [1, 1] } }, { sc: 'fort' + d + ' small', pilot: 'careful', want: { won: [0, 0.05] } }]),
  // The plan decides: a stronghold falls to the ship that fits when its outer places go first, and not head on (all numbers: backlog/v1.1.0-sectors.md).
  { sc: 'strong_head', pilot: 'raid', runs: 20, want: { won: [0, 0.3] } }, { sc: 'strong_outer', pilot: 'raid', runs: 20, want: { won: [0.7, 1] } }, { sc: 'citadel_turn', pilot: 'turn', runs: 100, want: { safe: [0.93, 1] } },
  // A held sector falls to the bare ship of a new game that comes back, and not to one that only shoots: 300 runs each, 83 and 14 % won.
  { sc: 'held_head', pilot: 'raid', runs: 20, want: { won: [0.6, 1] } }, { sc: 'held_head', pilot: 'idle', want: { won: [0, 0.35] } },
];
