/*=== HARNESS:CONTENT:INTERIORS ==============================================*/
// The rooms inside buildings. Data only; game/inside_rig.js makes the room from the building itself (walls, roof, windows, door,
// chimney, colours, size) and takes from here what kind of place it is. A new building needs a row, no code.
//   building   a key of BldgRig.DEFS: whose inside it is. Another building of the same use may be named when the room is made
//   floor      [how it is laid: boards, tiles, slabs, earth, plates; its colours]
//   stands     [piece, where, options]: always there. Pieces: game/inside_pieces.js; options.act: what it is used for
//              where: fire (under the chimney), back, side, wall (either of the two tall walls), row (along the back from its corner), heart (the middle), mid, near (along the low edges)
//   some       [least, most, [piece, where], ...]: so many of these, by chance
//   rug        a piece that lies on the floor, if there is room for it
//   hung       [least, most, piece, ...]: on the walls, beside one lamp
//   curtains   1: at the windows · stripes: the awning, inside and out · front: props of BldgRig that stand before the building
//   size       of the player's own house, 1 to 3: how much can be put there (content/furnishing.js)
//   folk       who is there: { id, name, look, lines, keeper: 1 (behind the counter) }
//   air        [colour of the light that fills the room, how strong], where it is not the common one
//   worlds     { world: what is otherwise in this row where the building is that world's }. What holds for all rooms of a world: ROOMS_OF
const INTERIORS = {
  // ── a town: which building is which of these says TOWN_ROOMS, what each act does game/overworld.js ──
  farmhouse: {
    name: 'Small farmhouse', size: 1, building: 'mira_house_1', floor: ['boards', 0xb98550, 0xa87443, 0xc59460], curtains: 1, rug: 'rug',
    stands: [['hearth', 'fire', { act: 'cook' }], ['bed', 'wall', { act: 'rest' }], ['chest', 'wall', { act: 'store' }], ['rings', 'wall', { act: 'rings' }], ['round', 'mid']],
    some: [3, 5, ['stool', 'mid'], ['shelf', 'wall'], ['wash', 'wall'], ['logs', 'wall'], ['potplant', 'wall'], ['basket', 'near'], ['cat', 'near'], ['barrels', 'wall'], ['chair', 'mid'], ['sacks', 'near']],
    hung: [2, 3, 'picture', 'herbs', 'pans', 'coats', 'garland'],
  },
  homely: {
    name: 'Farmhouse', size: 2, building: 'mira_house_2', floor: ['boards', 0xa9713f, 0x98622f, 0xb67f4b], curtains: 1, rug: 'rug',
    stands: [['hearth', 'fire'], ['stove', 'wall', { act: 'cook' }], ['bed', 'wall', { act: 'rest' }], ['bigchest', 'wall', { act: 'store' }], ['rings', 'wall', { act: 'rings' }], ['table', 'mid']],
    some: [3, 5, ['chair', 'mid'], ['armchair', 'wall'], ['shelf', 'wall'], ['wash', 'wall'], ['potplant', 'wall'], ['cat', 'near'], ['basket', 'near'], ['stool', 'near'], ['logs', 'near'], ['potplant', 'near']],
    hung: [3, 4, 'picture', 'pans', 'clock', 'garland', 'herbs', 'coats'],
  },
  manor: {
    name: 'Large farmhouse', size: 3, building: 'mira_house_3', floor: ['boards', 0x9a633a, 0x8a552f, 0xa97043], curtains: 1, rug: 'rug',
    stands: [['hearth', 'fire'], ['stove', 'wall', { act: 'cook' }], ['bigbed', 'wall', { act: 'rest' }], ['bigchest', 'wall', { act: 'store' }], ['rings', 'wall', { act: 'rings' }], ['armchair', 'wall'], ['table', 'mid']],
    some: [4, 6, ['wardrobe', 'wall'], ['shelf', 'wall'], ['round', 'mid'], ['chair', 'mid'], ['chair', 'mid'], ['potplant', 'wall'], ['cat', 'near'], ['basket', 'near'], ['stool', 'mid'], ['potplant', 'near'], ['wash', 'wall']],
    hung: [3, 4, 'picture', 'picture', 'clock', 'pans', 'garland', 'herbs'],
  },
  homestead: {
    name: 'Homestead', building: 'mira_house_1', floor: ['boards', 0xa98058, 0x9a714a, 0xb58d64], curtains: 1, rug: 'fur',
    stands: [['hearth', 'fire'], ['bed', 'wall', { act: 'rest' }], ['round', 'mid'], ['logs', 'wall']],
    some: [3, 5, ['stool', 'mid'], ['shelf', 'wall'], ['wash', 'wall'], ['barrels', 'wall'], ['sacks', 'near'], ['crates', 'near'], ['basket', 'near'], ['potplant', 'near'], ['chair', 'mid']],
    hung: [2, 3, 'tools', 'herbs', 'coats', 'forks', 'garland'],
  },
  barn: {
    name: 'Barn', building: 'mira_barn', floor: ['earth', 0x8a6440, 0xd9b45c],
    stands: [['pen', 'row', { act: 'stall', n: 0 }], ['pen', 'row', { act: 'stall', n: 1 }], ['pen', 'row', { act: 'stall', n: 2 }], ['pen', 'row', { act: 'stall', n: 3 }], ['feed', 'wall', { act: 'stall' }], ['trough', 'near']],
    some: [2, 4, ['nests', 'wall'], ['bales', 'wall'], ['bales', 'near'], ['churns', 'wall'], ['churns', 'near'], ['sacks', 'near'], ['crates', 'near'], ['barrels', 'wall'], ['barrels', 'near'], ['basket', 'near'], ['sacks', 'wall']],
    hung: [2, 3, 'forks', 'tack', 'ladder', 'tack'],
  },
  guild: {
    name: 'Traders Guild', building: 'mira_guild', floor: ['tiles', 0xc8764a, 0xe2c394], stripes: [0xd8672f, 0xf4e3bd],
    stands: [['counter', 'back', { act: 'talk' }], ['chest', 'wall', { act: 'store' }], ['goods', 'wall'], ['greens', 'near'], ['crates', 'near']],
    some: [2, 4, ['greens', 'near'], ['sacks', 'near'], ['barrels', 'wall'], ['basket', 'near'], ['crates', 'wall'], ['shelf', 'wall'], ['potplant', 'wall'], ['barrels', 'near'], ['cat', 'near']],
    hung: [1, 3, 'herbs', 'garland', 'notices', 'clock'],
  },
  hall: {
    name: 'Town Hall', building: 'mira_hall', floor: ['slabs', 0xc9b48f, 0xbba681, 0xd6c3a0], rug: 'rug',
    stands: [['desk', 'back', { act: 'talk' }], ['records', 'wall', { act: 'read' }], ['plans', 'heart', { act: 'plan' }], ['bench', 'near'], ['bench', 'near']],
    some: [4, 6, ['records', 'wall'], ['potplant', 'wall'], ['potplant', 'wall'], ['potplant', 'near'], ['bench', 'wall'], ['shelf', 'wall'], ['armchair', 'wall'], ['round', 'near'], ['stool', 'near'], ['cat', 'near'], ['chair', 'near']],
    hung: [4, 5, 'banner', 'notices', 'banner', 'clock', 'picture'],
  },
  cantina: {
    name: 'Cantina', building: 'mira_cantina', floor: ['boards', 0x9c5f3a, 0x8c5230, 0xab6d45], air: [[0.66, 0.55, 0.48], 0.95], curtains: 1,
    stands: [['hearth', 'fire', { act: 'cook' }], ['bar', 'back', { act: 'talk' }], ['round', 'mid'], ['round', 'mid'], ['round', 'near']],
    some: [1, 3, ['barrels', 'wall'], ['barrels', 'near'], ['potplant', 'wall'], ['cat', 'near'], ['basket', 'near'], ['crates', 'wall'], ['stool', 'near'], ['logs', 'wall'], ['potplant', 'near'], ['stool', 'mid']],
    hung: [2, 4, 'pans', 'garland', 'garland', 'picture', 'clock', 'herbs'],
    worlds: { selene: { stands: [['bar', 'back', { act: 'talk' }], ['stove', 'wall', { act: 'cook' }], ['round', 'mid'], ['round', 'mid'], ['round', 'near']] } },   // no chimney says where
  },
  forge: {
    name: 'Forge', building: 'mira_forge', floor: ['slabs', 0x8d8178, 0x80756c, 0x998c82], air: [[0.56, 0.47, 0.43], 0.85],
    stands: [['forge', 'fire', { act: 'smelt' }], ['anvil', 'heart', { act: 'forge' }], ['desk', 'wall', { act: 'talk' }], ['quench', 'wall'], ['coal', 'wall']],
    some: [2, 4, ['workbench', 'wall'], ['rack', 'wall'], ['ingots', 'near'], ['grind', 'near'], ['bellows', 'wall'], ['barrels', 'near'], ['crates', 'near'], ['ingots', 'wall']],
    hung: [2, 4, 'tools', 'chains', 'shields', 'tools', 'chains'],
    worlds: { cinder: { air: [[0.50, 0.40, 0.38], 0.75] } },
  },
  cottage: {
    name: 'Cottage', building: 'mira_cottage_1', floor: ['boards', 0xb07c4a, 0xa16e3e, 0xbd8a58], curtains: 1, rug: 'rug',
    stands: [['hearth', 'fire'], ['bed', 'wall'], ['round', 'mid', { act: 'home' }]],
    some: [4, 6, ['armchair', 'wall'], ['shelf', 'wall'], ['stool', 'mid'], ['chair', 'mid'], ['chest', 'wall'], ['logs', 'near'], ['basket', 'near'], ['barrels', 'wall'], ['cat', 'near'], ['wash', 'wall'], ['potplant', 'wall'], ['potplant', 'near'], ['dresser', 'wall']],
    hung: [2, 4, 'picture', 'herbs', 'garland', 'coats', 'pans', 'clock'],
  },
  shared: {
    name: 'Cottage for two', building: 'mira_cottage_2', floor: ['boards', 0x9f7044, 0x906238, 0xad7e52], curtains: 1, rug: 'rug',
    stands: [['hearth', 'fire'], ['bed', 'wall'], ['bed', 'wall'], ['round', 'mid', { act: 'home' }]],
    some: [3, 5, ['shelf', 'wall'], ['stool', 'mid'], ['chair', 'mid'], ['chest', 'wall'], ['logs', 'near'], ['basket', 'near'], ['cat', 'near'], ['wash', 'wall'], ['potplant', 'near'], ['stool', 'near']],
    hung: [2, 3, 'picture', 'herbs', 'garland', 'coats', 'pans'],
  },
  shop: {
    name: 'Shop', building: 'mira_house_2', floor: ['tiles', 0xc8764a, 0xe2c394], stripes: [0xd8672f, 0xf4e3bd], front: [['awning', 0.77, 1.3, 0.05, 0.78, 0.3], ['awning', -0.77, 1.3, 0.05, 0.78, 0.3], ['crate', -0.92, 0.2, 0.26], ['crate', 1.18, 0.16, 0.24]],
    stands: [['counter', 'back', { act: 'talk' }], ['goods', 'wall'], ['greens', 'near'], ['goods', 'wall'], ['crates', 'near']],
    some: [3, 5, ['greens', 'near'], ['sacks', 'near'], ['barrels', 'wall'], ['basket', 'near'], ['crates', 'wall'], ['shelf', 'wall'], ['potplant', 'wall'], ['barrels', 'near'], ['cat', 'near']],
    hung: [1, 3, 'herbs', 'garland', 'pans', 'clock'],
    folk: [{ id: 'shopkeeper', name: 'Wenna', look: 'mira_trader', keeper: 1, turn: Math.PI / 2, lines: ['Everything here grew within a day’s walk.', 'Bring me what you grow. I pay before noon.', 'Mind the cat. She thinks it is her shop.'] }],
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
    stands: [['planter', 'wall', { act: 'planter' }], ['console', 'wall', { act: 'console' }], ['pod', 'wall', { act: 'rest' }], ['suit', 'wall'], ['round', 'mid']],
    some: [2, 4, ['tanks', 'near'], ['scope', 'near'], ['crates', 'near'], ['stool', 'mid'], ['locker', 'wall'], ['planter', 'wall'], ['stool', 'near'], ['potplant', 'near']],
    hung: [0, 0],
  },
};
// What is otherwise in every room of a world, of the rows above:
//   floors   { boards, tiles, slabs, earth: how it is laid there instead, and its colours }
//   swap     { piece: the piece that stands there instead }, hung: the same for what hangs on the walls
//   stripes, curtains and, for a row without its own, air: as in a row, for all of them
const ROOMS_OF = {
  dusk: {
    floors: { boards: ['boards', 0x7c5436, 0x6d4a30, 0x8a6040], tiles: ['boards', 0x8a5c3a, 0x7a5032, 0x986845], slabs: ['slabs', 0x7d8391, 0x707684, 0x8c92a0] },
    swap: { rug: 'fur' }, hung: { herbs: 'skis', picture: 'antlers', garland: 'wreath' }, stripes: [0x3f7084, 0xe9eef2],
  },
  cinder: {
    floors: { boards: ['slabs', 0x5a5054, 0x4c4448, 0x676062], tiles: ['tiles', 0x4a4449, 0x7a4a34], slabs: ['slabs', 0x5a5054, 0x4c4448, 0x676062], earth: ['earth', 0x4a4142, 0xa88a4e] },
    swap: { potplant: 'crates', logs: 'coal', greens: 'crates' }, hung: { herbs: 'chains', garland: 'shields', pans: 'tools' }, stripes: [0xb5502e, 0x4a434a],
  },
  sorn: {
    floors: { boards: ['tiles', 0xc27a4a, 0xd49460], tiles: ['tiles', 0xc9824e, 0x4f9088], slabs: ['slabs', 0xd2aa7c, 0xc49a6c, 0xdeb98c], earth: ['earth', 0xc79a66, 0xe0bd74] },
    swap: { logs: 'basket' }, hung: { coats: 'garland' }, stripes: [0x4f9088, 0xf4e3bd],
  },
  vesper: {
    floors: { boards: ['boards', 0x8f5a35, 0x7f4e2d, 0x9f6840], tiles: ['boards', 0x9a6439, 0x8a5832, 0xaa7244], slabs: ['slabs', 0x4c5a5e, 0x414e52, 0x58686c], earth: ['earth', 0x4f4a34, 0x8fa04e] },
    swap: { logs: 'potplant', barrels: 'potplant' }, hung: { coats: 'herbs', picture: 'herbs' }, stripes: [0x3f9a4a, 0xeaf0dc],
  },
  selene: {
    floors: { boards: ['tiles', 0xb9c0c0, 0xcfd4d2], tiles: ['tiles', 0xc4cac9, 0x86b99a], slabs: ['slabs', 0xb3bab9, 0xa6aead, 0xc0c6c4], earth: ['tiles', 0x9aa3a4, 0xaab2b2] },
    swap: { hearth: 'stove', bed: 'pod', logs: 'tanks', barrels: 'tanks', sacks: 'crates', wardrobe: 'locker', basket: 'crates', wash: 'suit', bales: 'crates' }, hung: { garland: 'notices', herbs: 'clock', coats: 'banner', forks: 'tools', ladder: 'tools' }, air: [[0.6, 0.61, 0.65], 0.75], stripes: [0xe9833a, 0xf2f0ea], curtains: 0,
  },
};
// Which room is behind which door of a town, and the number its chance starts from: by the building's name in game/overworld.js, for the
// player's house one for each size; `bed`: any other house of one's own. A world that is otherwise in a door says so in a row of its own.
const TOWN_ROOMS = {
  every: {
    farmhouse: [['farmhouse', 1], ['homely', 1], ['manor', 1]], barn: [['barn', 1]], guild: [['guild', 1]], hall: [['hall', 1]], cantina: [['cantina', 2]], h6: [['forge', 1]],
    h1: [['cottage', 1]], h2: [['shared', 2]], h3: [['cottage', 3]], h4: [['cottage', 4]], h5: [['cottage', 5]], bed: [['homestead', 1]],
  },
  sorn: { cantina: [['cantina', 14]] }, vesper: { cantina: [['cantina', 23]] }, selene: { cantina: [['cantina', 22]] },   // where the evening's six find a seat
};
if (typeof module !== 'undefined' && module.exports) module.exports = INTERIORS;
