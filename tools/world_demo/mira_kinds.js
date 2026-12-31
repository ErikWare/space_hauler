// Every kind of thing that stands on today's Mira, read from the game itself (game.html, landed on without drawing), and the piece of
// land_pieces.js that is its model on open land:   node tools/world_demo/mira_kinds.js          1 = a kind has no model
// kinds() plays her fresh, half built and finished: every house level, project, deed, wreck and find, and each place underground.
// SH-68 lays Mira out from MODELS; the sheet and check_pieces.js use the same table.
const fs = require('fs'), path = require('path'), vm = require('vm');
const GAME = path.join(__dirname, '..', '..', 'game.html');

// kind -> what it looks like: any of these [piece, kind]; or, for what is worked at, one after another until nothing blocks the way; or who
// draws it, where it moves or is a room of its own.
const any = (piece, ...kinds) => ({ any: (kinds.length ? kinds : [0]).map(k => [piece, k]) }), stages = (...l) => ({ stages: l }), live = who => ({ live: who });
const rock = n => stages(['boulder', n], ['boulder_cut', n], ['boulder_cut', n + 3], ['chips', 0]), ore = n => stages(['ore', n], ['ore_cut', n], ['ore_cut', n + 2], ['ore_cut', n + 4], ['chips', 1]);
const RUBBLE = stages(['rubble', 0], ['rubble', 1], ['chips', 1]), OUT = any('sill'), VAULT = live('LandmarkRig, the vault\'s own room'), tree = (...l) => ({ any: l, stages: [l[0], ['felled', 0]] });
const MODELS = {
  'animal:figure': live('CharRig'), 'npc:figure': live('CharRig'), 'player:figure': live('CharRig'), 'ship:launch': live('ShipRig, the piece ship'),
  'bldg:mira_house_1': any('house_1'), 'bldg:mira_house_2': any('house_2'), 'bldg:mira_house_3': any('house_3'), 'bldg:mira_barn': any('barn'), 'bldg:city_hall': any('hall'), 'bldg:traders_guild': any('guild'), 'bldg:cantina': any('cantina'), 'bldg:blacksmith': any('forge'),
  'bldg:town_house': any('cottage_1'), 'bldg:town_house_b': any('cottage_2'), 'bldg:town_house_c': any('cottage_3'), 'bldg:mira_stall': any('stall'), 'bldg:craftbench': any('workbench'), 'prop:ruin_hut': any('ruin'), 'site:ruin_hut': any('ruin'),
  'landmark:mira_windmill': any('windmill'), 'landmark:mira_relay': any('relay'), 'landmark:mira_ring': any('ring'), 'landmark:mira_oak': any('great_oak'),
  'door:cave_mouth': any('mouth'), 'door:hatch': any('hatch'), 'door:door': any('old_hall'), 'door sealed:cave_mouth': stages(['vault', 0], ['vault', 1]), 'door out:cave_mouth': OUT, 'door out:hatch': OUT, 'door out:door': OUT, 'door out:': VAULT, 'ring:': VAULT,
  'node:rock_a': rock(0), 'node:rock_b': rock(1), 'node:rock_mossy': rock(2), 'node:rock_a/ore': ore(0), 'node:rock_b/ore': ore(1), 'node:rock_mossy/ore': ore(0), 'node:rock_a/rubble': RUBBLE, 'node:rock_b/rubble': RUBBLE, 'node:rock_mossy/rubble': RUBBLE,
  'node:crystal': stages(['crystals', 0], ['crystals_cut', 0], ['crystals_cut', 2], ['chips', 1]), 'node:berry_bush': stages(['bush', 1], ['bush', 0]), 'node:berry_bramble': stages(['bramble', 1], ['bramble', 0]),
  'node:tree_oak_a': tree(['oak', 0], ['oak', 1]), 'node:tree_oak_b': tree(['oak', 2]), 'node:tree_birch': tree(['birch', 0], ['birch', 1]), 'node:tree_pine': tree(['pine', 0], ['pine', 1]), 'deco:tree_oak_a': any('oak', 0, 1), 'deco:tree_oak_b': any('oak', 2), 'deco:tree_birch': any('birch', 0, 1), 'deco:tree_pine': any('pine', 0, 1),
  'site:wreck_ship': any('hauler'), 'site:wreck_pod': any('pod'), 'site:wreck_truck': any('wrecked_truck'), 'site:ruin_tower': any('fallen_relay'), 'site:cache': any('capsule'), 'prop:wreck': any('old_wreck'),
  'prop:tractor': any('tractor'), 'prop:rover': any('rover'), 'prop:pickup': any('pickup'), 'prop:van': any('van'),
  'well:mira_well': any('well'), 'well:well': any('well'), 'prop:well': any('dry_well'), 'prop:bale': any('hay'), 'prop:bench': any('bench'), 'prop:crates': any('stock', 0, 1, 2), 'prop:fence_h': any('fence'), 'prop:fence_h_b': any('fence'), 'fencev:fence_v': any('fence'), 'prop:gate': any('gate'), 'prop:railing': any('parapet', 0, 1),
  'prop:flowers': any('flowers'), 'prop:lamp': any('lamp'), 'prop:scarecrow': any('scarecrow'), 'prop:trough': any('trough'), 'sign:signpost': any('sign'),
  'chest:chest': stages(['chest', 0], ['chest', 1]), 'chest:chest_open': any('chest', 1), 'relic:shrine': any('glyph'), 'shrine:shrine': any('records'), 'pickup:core': any('core'), 'deco:lantern': any('torch'), 'deco:freighter_light': any('deck_light'),
  'deco:bush_round': any('bush', 0), 'deco:flower_pink': any('wild', 2), 'deco:flower_white': any('wild', 0), 'deco:grass_tuft_a': any('sedge', 0), 'deco:grass_tuft_b': any('sedge', 1), 'deco:pebble_cluster': any('pebbles'), 'deco:reed_clump': any('reeds', 0, 1), 'deco:stone_mossy': any('mossy'), 'deco:stump_small': any('stump'),
  'bed:sprinkler': any('sprinkler'), 'bed:lantern': any('lantern'), 'bed:dome': any('dome', 0, 1, 2, 3),
};
for (const sp of ['carrot', 'grain', 'tomato']) MODELS['crop:' + sp] = stages(...[0, 1, 2].map(t => ['crop_' + sp, t]));
// The sheets of sheet.js: piece, or piece:kind,kind. A house of the patch leads each for the size.
const SHEETS = {
  buildings: ['house_1', 'hall', 'guild', 'cantina', 'forge', 'cottage_1', 'cottage_2', 'cottage_3', 'relay', 'ruin'],
  town: ['house_1', 'stall', 'workbench', 'bench', 'lamp', 'lantern', 'sprinkler', 'sign', 'flowers', 'stock', 'well', 'dry_well', 'gate', 'fence', 'parapet', 'scarecrow', 'hay', 'trough', 'tractor', 'rover', 'pickup', 'van'],
  land: ['house_1', 'ring', 'great_oak', 'windmill', 'hauler', 'pod', 'wrecked_truck', 'fallen_relay', 'capsule', 'old_wreck', 'glyph', 'mossy', 'pebbles', 'stump', 'felled', 'bush', 'bramble'],
  below: ['house_1', 'mouth', 'hatch', 'old_hall', 'vault', 'records', 'core', 'deck_light', 'torch', 'sill', 'chest', 'rubble'],
  work: ['house_1', 'boulder', 'boulder_cut', 'ore', 'ore_cut', 'crystals', 'crystals_cut', 'chips', 'crop_carrot', 'crop_grain', 'crop_tomato', 'way_shrine', 'way_shrine_lit'],
};

function kinds() {
  const box = { console, performance, setTimeout, __HARNESS_HEADLESS__: true }; box.globalThis = box; vm.createContext(box);
  vm.runInContext(fs.readFileSync(GAME, 'utf8').match(/<script>([\s\S]*?)<\/script>/)[1] + '\n;globalThis.OUT = { OVERWORLD, BldgRig, LandPieces };', box, { timeout: 60000 });
  const { OVERWORLD: O, LandPieces } = box.OUT, seen = {}, W = 150, bed = (x, y) => y * W + x;
  const note = (kind, e, at) => { const k = seen[kind] = seen[kind] || { kind, name: e.name || '', n: 0, tiles: [e.fw || 1, e.fh || 1], solid: !!e.solid, at }; k.n++; };
  // what its picture shows: the last part of the picture's name, or its model
  const look = e => (e.model && (e.model.id || e.model)) || (e.key ? e.key.replace(/^(way|scat|veh|site|dng|prop|node|bldg|folk)_(mira_)?/, '') : e.use || '');
  const list = (w, at) => { for (const e of w.E) note(e.kind + (e.exit ? ' out' : e.sealed ? ' sealed' : '') + ':' + (['npc', 'player', 'animal'].includes(e.kind) ? 'figure' : look(e) + (e.node === 'rubble' || e.node === 'ore' ? '/' + e.node : '')), e, at); };
  const land = (at, save) => { const S = { onPlanet: false, credits: 1e5, seedBag: {}, planetCargo: {}, hp: { shield: 1, shieldMax: 5, armor: 1, armorMax: 5, hull: 1, hullMax: 5 }, fuel: 1, fuelMax: 9, overworld: save ? { mira: save } : undefined }; O.land(S, 'mira'); const w = O._world(); list(w, at); return w; };
  let w = land('a fresh Mira'); const wide = w.plots.map(p => p.id);
  for (const e of w.E.filter(e => e.ikind)) { w.sv.quests.q_core_mira = 1; list(O._buildInterior(w, e), 'inside: ' + e.name); }
  const events = ['wreck_pod', 'cache', 'wreck_ship', 'wreck_truck'].map((type, i) => ({ id: 'ev_1_' + i, type, tx: 20 + i * 5, ty: 40, until: 99 }));
  for (const [house, deed] of [[2, 1], [3, 2]]) {
    w = land('house level ' + house + ', homesteads ' + (deed === 1 ? 'bought' : 'repaired') + ', projects done', { day: 9, mw: W, mh: 120, ox: 47, oy: 38, house, town: { lamps: 1, stall: 1, road: 1 }, plots: Object.fromEntries(wide.map(id => [id, /homestead/.test(id) ? deed : 1])), events: events.slice(), flags: { seeded: true, x_mira_door_cave1_0: 1 }, barn: [{ name: 'Clover' }], tilled: [], sprinklers: { [bed(65, 72)]: 1 }, lanterns: { [bed(66, 72)]: 1 }, domes: { [bed(63, 70)]: 1 } });
    for (const e of w.E.filter(e => e.ikind && e.ikind !== 'vault')) list(O._buildInterior(w, e), 'inside: ' + e.name);
    for (const [piece, at] of [['sprinkler', 'sprinklers'], ['lantern', 'lanterns'], ['dome', 'domes']]) if (Object.keys(w.sv[at]).length) note('bed:' + piece, { name: piece }, 'among the beds');
  }
  for (const sp of O.WORLD_DEFS.mira.crops) note('crop:' + sp, { name: O.SEEDS[sp].name }, 'on the beds');
  return { list: Object.values(seen).sort((a, b) => a.kind < b.kind ? -1 : 1), PIECES: LandPieces.PIECES, GROWS: LandPieces.GROWS };
}
module.exports = { MODELS, SHEETS, kinds };

if (require.main === module) {
  const { list, PIECES, GROWS } = kinds(), there = ([id]) => PIECES[id] || id.startsWith('crop_') && GROWS[id.slice(5)], tell = l => { const by = {}; for (const [id, k] of l) (by[id] = by[id] || []).push(k); return Object.entries(by).map(([id, k]) => id + ((PIECES[id] || {}).many || id.startsWith('crop_') ? ' ' + k.join() : '')).join(' > '); };
  let none = 0; for (const { kind, n, tiles, name } of list) { const m = MODELS[kind], l = m && [...(m.any || []), ...(m.stages || [])], ok = m && (m.live || l.every(there)); if (!ok) none++; console.log([kind.padEnd(24), String(n).padStart(5), tiles.join('x'), (name || '-').slice(0, 18).padEnd(18), ok ? m.live || tell(m.stages && !m.any ? m.stages : l) : 'MISSING' + (m ? ': ' + [...new Set(l.filter(q => !there(q)).map(q => q[0]))].join(', ') : '')].join('  ')); }
  console.log(list.length + ' kinds, ' + none + ' without a model'); process.exit(none ? 1 : 0);
}
