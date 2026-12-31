/*=== HARNESS:CONTENT:INTERIORS ==============================================*/
// The rooms inside buildings. Data only; game/inside_rig.js makes the room from the building itself (walls, roof, windows, door,
// chimney, colours, size) and takes from here what kind of place it is. A new building needs a row, no code.
//   building   a key of BldgRig.DEFS: whose inside it is. Another building of the same use may be named when the room is made
//   floor      [how it is laid: boards, tiles, slabs, earth, plates; its colours]
//   stands     [piece, where, options]: always there. Pieces: game/inside_pieces.js; options.act: what it is used for
//              where: fire (under the chimney), back, side, wall (either of the two tall walls), heart (the middle), mid, near (along the low edges)
//   some       [least, most, [piece, where], ...]: so many of these, by chance
//   rug        a piece that lies on the floor, if there is room for it
//   hung       [least, most, piece, ...]: on the walls, beside one lamp
//   curtains   1: at the windows · stripes: the awning, inside and out · front: props of BldgRig that stand before the building
//   folk       who is there: { id, name, look, lines, keeper: 1 (behind the counter) }
//   air        [colour of the light that fills the room, how strong], where it is not the common one
const INTERIORS = {
  farmhouse: {
    name: 'Small farmhouse', building: 'mira_house_1', floor: ['boards', 0xb98550, 0xa87443, 0xc59460], curtains: 1, rug: 'rug',
    stands: [['hearth', 'fire'], ['bed', 'wall', { act: 'bed' }], ['chest', 'wall', { act: 'chest' }], ['table', 'mid']],
    some: [4, 6, ['stool', 'mid'], ['shelf', 'wall'], ['wash', 'wall'], ['logs', 'wall'], ['potplant', 'wall'], ['basket', 'near'], ['cat', 'near'], ['barrels', 'wall'], ['chair', 'mid'], ['sacks', 'near']],
    hung: [2, 3, 'picture', 'herbs', 'pans', 'coats', 'garland'],
  },
  manor: {
    name: 'Big farmhouse', building: 'mira_house_3', floor: ['boards', 0x9c6a3e, 0x8b5c34, 0xaa7646], curtains: 1, rug: 'rug',
    stands: [['hearth', 'fire'], ['stairs', 'back'], ['bigbed', 'wall', { act: 'bed' }], ['chest', 'wall', { act: 'chest' }], ['table', 'mid'], ['armchair', 'side']],
    some: [5, 6, ['dresser', 'wall'], ['wardrobe', 'wall'], ['shelf', 'wall'], ['stove', 'wall'], ['round', 'mid'], ['chair', 'mid'], ['chair', 'mid'], ['potplant', 'wall'], ['cat', 'near'], ['basket', 'near'], ['stool', 'mid']],
    hung: [3, 4, 'picture', 'picture', 'clock', 'pans', 'garland', 'herbs'],
  },
  barn: {
    name: 'Barn', building: 'mira_barn', floor: ['earth', 0x8a6440, 0xd9b45c],
    stands: [['stall', 'back', { name: 'Stall', act: 'stall' }], ['stall', 'wall', { act: 'stall' }], ['nests', 'wall', { act: 'nests' }], ['trough', 'near']],
    some: [4, 5, ['bales', 'wall'], ['bales', 'near'], ['feed', 'wall'], ['churns', 'wall'], ['sacks', 'near'], ['crates', 'near'], ['barrels', 'wall'], ['basket', 'near']],
    hung: [2, 3, 'forks', 'tack', 'ladder', 'tack'],
  },
  shop: {
    name: 'Shop', building: 'mira_house_2', floor: ['tiles', 0xc8764a, 0xe2c394], stripes: [0xd8672f, 0xf4e3bd], front: [['awning', 0.77, 1.3, 0.05, 0.78, 0.3], ['awning', -0.77, 1.3, 0.05, 0.78, 0.3], ['crate', -0.92, 0.2, 0.26], ['crate', 1.18, 0.16, 0.24]],
    stands: [['counter', 'back', { act: 'talk' }], ['goods', 'wall'], ['greens', 'near'], ['goods', 'wall'], ['crates', 'near']],
    some: [3, 5, ['greens', 'near'], ['sacks', 'near'], ['barrels', 'wall'], ['basket', 'near'], ['crates', 'wall'], ['shelf', 'wall'], ['potplant', 'wall'], ['barrels', 'near'], ['cat', 'near']],
    hung: [1, 3, 'herbs', 'garland', 'pans', 'clock'],
    folk: [{ id: 'shopkeeper', name: 'Wenna', look: 'mira_trader', keeper: 1, turn: Math.PI / 2, lines: ['Everything here grew within a day’s walk.', 'Bring me what you grow. I pay before noon.', 'Mind the cat. She thinks it is her shop.'] }],
  },
  forge: {
    name: 'Forge', building: 'cinder_forge', floor: ['slabs', 0x5a5054, 0x4c4448, 0x676062], air: [[0.50, 0.40, 0.38], 0.75],
    stands: [['forge', 'fire', { act: 'forge' }], ['anvil', 'heart', { act: 'anvil' }], ['quench', 'wall'], ['coal', 'wall'], ['workbench', 'wall']],
    some: [3, 5, ['rack', 'wall'], ['ingots', 'near'], ['grind', 'near'], ['bellows', 'wall'], ['barrels', 'near'], ['crates', 'near'], ['rack', 'wall'], ['ingots', 'wall']],
    hung: [3, 4, 'tools', 'chains', 'shields', 'tools', 'chains'],
  },
  cottage: {
    name: 'Snowed-in cottage', building: 'dusk_cottage', floor: ['boards', 0x7c5436, 0x6d4a30, 0x8a6040], curtains: 1, rug: 'fur',
    stands: [['hearth', 'fire'], ['bed', 'wall', { act: 'bed' }], ['armchair', 'wall'], ['logs', 'wall'], ['round', 'mid'], ['chest', 'wall', { act: 'chest' }]],
    some: [3, 5, ['shelf', 'wall'], ['stool', 'mid'], ['stool', 'near'], ['logs', 'near'], ['basket', 'near'], ['barrels', 'wall'], ['cat', 'near'], ['wash', 'wall'], ['sacks', 'near']],
    hung: [2, 3, 'skis', 'wreath', 'antlers', 'garland', 'coats'],
  },
  // The three met by chance that have a room (content/wayside.js); their acts are answered there.
  inn: {
    name: 'Wayside inn', building: 'way_inn', floor: ['boards', 0xa8733f, 0x976536, 0xb88049], curtains: 1, stripes: [0x4f7f86, 0xf4e3bd], rug: 'rug',
    stands: [['hearth', 'fire'], ['counter', 'back', { act: 'talk' }], ['bed', 'wall', { act: 'rest' }], ['round', 'mid']],
    some: [2, 4, ['stool', 'mid'], ['stool', 'near'], ['barrels', 'wall'], ['cat', 'near'], ['basket', 'near'], ['shelf', 'wall'], ['potplant', 'wall'], ['chair', 'mid']],
    hung: [2, 3, 'pans', 'clock', 'picture', 'garland', 'herbs'],
  },
  hut: {
    name: 'Hermit’s hut', building: 'way_hut', floor: ['boards', 0x8a6a48, 0x7a5c3c, 0x977552], rug: 'fur',
    stands: [['hearth', 'fire'], ['bed', 'wall', { act: 'rest' }], ['shelf', 'wall', { act: 'read' }], ['round', 'mid']],
    some: [3, 5, ['shelf', 'wall'], ['stool', 'mid'], ['potplant', 'wall'], ['logs', 'near'], ['basket', 'near'], ['potplant', 'near'], ['wash', 'wall']],
    hung: [2, 3, 'herbs', 'garland', 'herbs', 'picture'],
  },
  mill: {
    name: 'Old mill', building: 'way_mill', floor: ['boards', 0x94714a, 0x84623e, 0xa27e54],
    stands: [['millstone', 'heart', { act: 'grind' }], ['cat', 'near', { act: 'pet' }], ['sacks', 'wall']],
    some: [3, 5, ['sacks', 'near'], ['sacks', 'wall'], ['barrels', 'wall'], ['crates', 'wall'], ['basket', 'near'], ['feed', 'wall'], ['barrels', 'near']],
    hung: [1, 2, 'ladder', 'forks', 'tack'],
  },
  dome: {
    name: 'Base dome', building: 'selene_dome', floor: ['plates', 0x98a3a2, 0x879493, 0xa9b2ae], air: [[0.58, 0.58, 0.62], 0.62],
    stands: [['planter', 'wall', { act: 'planter' }], ['console', 'wall', { act: 'console' }], ['pod', 'wall', { act: 'bed' }], ['suit', 'wall'], ['round', 'mid']],
    some: [2, 4, ['tanks', 'near'], ['scope', 'near'], ['crates', 'near'], ['stool', 'mid'], ['locker', 'wall'], ['planter', 'wall'], ['stool', 'near'], ['potplant', 'near']],
    hung: [0, 0],
  },
};
if (typeof module !== 'undefined' && module.exports) module.exports = INTERIORS;
