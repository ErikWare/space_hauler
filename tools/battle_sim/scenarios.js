// The battles, as data. ship, tier (of every item), ilvl, guns, systems, drones [[tier, class]], danger (of the place and the enemies), enemies.
// lead: tier of the squad's leader. at: from the player. Pilots and numbers wanted: SCENARIO_CHECKS below.
const SCENARIOS = (() => {
  const foe = (faction, danger, count, lead, at = [600, 0], more) => ({ faction, danger, count, lead, at, ...more });
  const ships = (faction, danger, list, at = [600, 0]) => ({ faction, danger, at, ships: list.split(', ').flatMap(w => { const n = parseInt(w) || 1; return Array(n).fill(w.replace(/^\d+ /, '')); }) });
  return {
    // Even fights: the enemy has gear of the player's own kind, and a little more of everything than guns alone can beat.
    early: { note: 'starter ship, plain gear, 6 pirates', ship: 'vulture', tier: 'normal', danger: 2, guns: ['laser'], systems: ['shield_regen_module', 'combat_hardener', 'emp_bomb'], enemies: [ships('pirate', 2, '4 fighter rare, fighter normal, webber normal')] },
    middle: { note: 'freighter in rare gear, 8 pirates', ship: 'atlas', tier: 'rare', ilvl: 5, danger: 4, guns: ['laser', 'cannon'], systems: ['shield_regen_module', 'armor_repair_module', 'combat_hardener', 'overload_pulse', 'energy_neut'], enemies: [ships('pirate', 4, '3 fighter elite, 4 fighter rare, webber rare')] },
    late: { note: 'destroyer in unique gear, 11 Nox', ship: 'vex_executor', tier: 'unique', ilvl: 12, danger: 7, guns: ['laser', 'cannon', 'cannon', 'missile'], systems: ['shield_regen_module', 'armor_repair_module', 'combat_hardener', 'overload_pulse', 'emp_bomb'], enemies: [ships('nox', 7, '8 fighter elite, bomber rare, bomber rare, webber rare')] },
    // The user, 2026-12-30: "the player would get stuck with 10 of them following and couldn't escape". A pack of the starting map and a second one that joins in.
    stuck: { pilots: ['flee', 'stick', 'managed'], note: 'starter ship, early sector, ten behind it, 4000 u from the berth', ship: 'vulture', tier: 'normal', danger: 2, home: 4000, limit: 180, guns: ['laser'], systems: ['shield_regen_module', 'burn_drive', 'stasis_web'], enemies: [foe('vex', 2, 6, 'rare', [300, 0], { kind: 'tackle' }), foe('pirate', 2, 4, 'rare', [-250, 200], { kind: 'swarm' })] },
  };
})();
globalThis.SCENARIOS = SCENARIOS;
// run.js --check: forty battles each, [least, most]. won, away, died are shares; fuel is a share of the tank.
globalThis.SCENARIO_CHECKS = [
  ...['early', 'middle', 'late'].flatMap(sc => [   // module and power management decides an even fight
    { sc, pilot: 'none', want: { won: [0.2, 0.7], fuel: [0.08, 0.35] } }, { sc, pilot: 'all', want: { won: [0, 0.65], fuel: [0.9, 1.15] } }, { sc, pilot: 'managed', want: { won: [0.8, 1], fuel: [0.15, 0.4], secs: [40, 100] } }]),
  { sc: 'stuck', pilot: 'flee', want: { away: [0, 0.75] } },   // the user's case, as it is before SH-93
];
