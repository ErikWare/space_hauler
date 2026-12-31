// Mira's town as it would stand on another world, for the captures and the measuring: the same places, with what grows there. Runs in the
// page of areas: MIRA_AREAS and OVERWORLD are its own. No layout of the game: those of the other worlds are made for themselves.
module.exports = world => {
  const HOUSE = { hall: 'hall', guild: 'guild', cantina: 'cantina', h6: 'forge', town_stall: 'stall' };
  const OWN = {
    dusk: { oak: 'pine', birch: 'frost_oak', fern: 'frost_bush', reeds: 'sedge' },
    cinder: { oak: 'ember_tree', birch: 'thorn', pine: 'char_spire', reeds: 'sedge' },
    sorn: { oak: 'palm', birch: 'acacia', pine: 'joshua' },
    vesper: { oak: 'jungle', birch: 'crystal_tree', pine: 'jungle' },
    selene: { oak: 'lichen', birch: 'bone_tree', pine: 'moon_crystal', reeds: 'sedge' },
  }[world], swap = id => OWN[id] || id, T = MIRA_AREAS.areas.town, id = 'town_' + world, extra = { dusk: [['great_lantern', 33, 33], ['spire', 21, 33], ['ice_rock', 42, 31], ['spire', 45, 33]], cinder: [['kiln', 33, 33], ['columns', 42, 31], ['obsidian', 44, 32], ['fire_rock', 21, 33], ['fire_cactus', 45, 33]], sorn: [['great_valve', 33, 33], ['cactus', 42, 31], ['banded', 44, 32], ['scrap', 21, 33], ['prickly', 45, 33]], vesper: [['great_tree', 33, 33], ['tree_fern', 42, 31], ['mossrock', 44, 32], ['gemrock', 21, 33], ['glowbush', 45, 33]], selene: [['glass_dome', 34, 33], ['orbs', 42, 31], ['moonrock', 44, 32], ['meteor', 21, 33], ['bell_jar', 45, 33]] }[world];
  const w = OVERWORLD._world(); (w.top || w).areas.L.areas[id] = { ...T, id, world, at: [2000, 2000], ways: {}, kept: [], things: [...T.kept.filter(([name, , , o]) => HOUSE[name] || o && o.piece).map(([name, x, y, o]) => [o && o.piece || HOUSE[name], x, y, o]), ...T.things.map(([p, ...r]) => [swap(p), ...r]), ...extra], woods: T.woods.map(([a, b, c, d, q, l, ...r]) => [a, b, c, d, q, l.map(swap), ...r]) };
  return id;
};
