// The battles, as data. ship, tier (of every item), ilvl, guns, systems, drones [[tier, class]], danger (of the place and the enemies), enemies.
// lead: tier of the squad's leader. at: from the player. Pilots and numbers wanted: SCENARIO_CHECKS below.
const SCENARIOS = (() => {
  const foe = (faction, danger, count, lead, at = [600, 0], more) => ({ faction, danger, count, lead, at, ...more });
  return {
    early: { note: 'starter ship as given, 2 pirates', ship: 'vulture', tier: 'normal', danger: 2, guns: ['laser'], systems: ['shield_regen_module', 'burn_drive', 'stasis_web'], enemies: [foe('pirate', 2, 2, 'rare')] },
    middle: { note: 'freighter in rare gear, 3 pirates', ship: 'atlas', tier: 'rare', ilvl: 5, danger: 4, guns: ['laser', 'cannon'], systems: ['shield_regen_module', 'armor_repair_module', 'combat_hardener', 'overload_pulse', 'stasis_web'], enemies: [foe('pirate', 4, 3, 'elite')] },
    late: { note: 'destroyer in unique gear, 5 Nox', ship: 'vex_executor', tier: 'unique', ilvl: 12, danger: 7, guns: ['laser', 'cannon', 'cannon', 'missile'], systems: ['shield_regen_module', 'armor_repair_module', 'combat_hardener', 'overload_pulse', 'target_painter'], enemies: [foe('nox', 7, 5, 'elite')] },
    // The user, 2026-12-30: "the player would get stuck with 10 of them following and couldn't escape". A pack of the starting map and a second one that joins in.
    stuck: { pilots: ['flee', 'stick', 'managed'], note: 'starter ship, early sector, ten behind it, 4000 u from the berth', ship: 'vulture', tier: 'normal', danger: 2, home: 4000, limit: 180, guns: ['laser'], systems: ['shield_regen_module', 'burn_drive', 'stasis_web'], enemies: [foe('vex', 2, 6, 'rare', [300, 0], { kind: 'tackle' }), foe('pirate', 2, 4, 'rare', [-250, 200], { kind: 'swarm' })] },
  };
})();
globalThis.SCENARIOS = SCENARIOS;
// run.js --check: forty battles each, [least, most]. won, away, died are shares; fuel is a share of the tank.
globalThis.SCENARIO_CHECKS = [
  { sc: 'early', pilot: 'none', want: { won: [0.9, 1], fuel: [0.25, 0.55] } },
  { sc: 'early', pilot: 'all', want: { won: [0, 0.35], fuel: [0.9, 1.1] } },
  { sc: 'middle', pilot: 'managed', want: { won: [0.65, 1], fuel: [0.25, 0.65] } },
  { sc: 'stuck', pilot: 'flee', want: { away: [0, 0.1] } },   // the user's case, as it is before SH-93
];
