/*=== HARNESS:CONTENT:FURNISHING =============================================*/
// What the player's own house can be furnished with, one house on each world. Data only: game/inside_rig.js knows the places and draws,
// game/overworld.js sells and takes back. Nothing here is of any use but to be looked at, and taking a thing away gives back all it cost.
//   SIZES      for each size of the house: [places for small things and what hangs on the walls, places for large ones]
//   THINGS     { id: { name, em, kind, gold, plank, piece } }. kind: small, large, wall. piece: in game/inside_pieces.js, the id if nothing is said.
//              Without gold it is not for sale: it was earned, or stood there from the first day
//   SOLD       what the list of a world offers, in that order
//   FLOORS     six for each world: [name, how it is laid, its colours], as `floor` in content/interiors.js
//   RUGS       six for each world: [name, piece, its colours]
//   CURTAINS   six for each world: [name, its colours: one to a window by turns]
//   COLOURS    of front door and roof: [name, colour]. ALSO: colours of a world's own buildings that go with the roof, where a roof is flat or none
//   KEEPSAKES  { world: { place in life (NEIGHBOURS.PLACES): the thing they give } }
//   LOVES      { place in life: [two things they love to see in a house] }: both are to be had on every world
// How it is kept, sv.home: { at: { place: [thing, gold paid, a number that only grows, of], floor, rug, curtains, door, roof: [which, gold paid, number] },
//   box: [[thing, gold paid, number, of], ...]: his, and standing nowhere }. of: the world of a ring, the sector of a pennant. Absent: nothing was chosen yet
const FURNISHING = (() => {
  const wood = (a, b, c) => ['boards', a, b, c], tiles = (a, b) => ['tiles', a, b], slabs = (a, b, c) => ['slabs', a, b, c];
  const small = (name, em, gold, more) => ({ name, em, kind: 'small', gold, ...more }), large = (name, em, gold, plank, more) => ({ name, em, kind: 'large', gold, plank, ...more }), wall = (name, em, gold, more) => ({ name, em, kind: 'wall', gold, ...more });
  const COMMON = ['stool', 'chair', 'potplant', 'basket', 'cat', 'armchair', 'shelf', 'stove', 'wardrobe', 'dresser', 'scope', 'picture', 'clock'];
  return {
    SIZES: [[6, 2], [9, 3], [12, 5]],
    PRICE: { floor: 150, rug: 150, curtains: 150, door: 200, roof: 200 },
    THINGS: {
      stool: small('Stool', '🪑', 40), chair: small('Chair', '🪑', 60), potplant: small('Plant', '🪴', 60), basket: small('Basket', '🧺', 40), cat: small('Cat', '🐈', 120), wash: small('Washstand', '🫧', 80), barrels: small('Barrels', '🛢', 60), logs: small('Firewood', '🪵', 40),
      sacks: small('Sacks', '🌾', 40), crates: small('Crates', '📦', 40), coal: small('Coal', '⚫', 40), tanks: small('Air tanks', '🧪', 60), round: small('Little table', '☕', 100), ingots: small('Ingots', '🧱', 90), emberbowl: small('Ember bowl', '🔥', 110), sled: small('Sled', '🛷', 100), candles: small('Candles', '🕯', 90),
      jars: small('Tall jars', '🏺', 80), shrooms: small('Glow caps', '🍄', 90), fern: small('Fern', '🌿', 70), globe: small('Star globe', '🌐', 120), bell: small('Bell jar', '🔔', 100),
      armchair: large('Armchair', '🛋', 400, 4), shelf: large('Shelves', '📚', 300, 6), stove: large('Stove', '♨️', 600, 4), wardrobe: large('Wardrobe', '🚪', 500, 8), dresser: large('Dresser', '🗄', 700, 10, { piece: 'cupboard' }), scope: large('Telescope', '🔭', 900, 4),
      workbench: large('Workbench', '🛠', 450, 8), rack: large('Tool rack', '⚒', 400, 5), divan: large('Divan', '🛋', 650, 6), planter: large('Planter', '🌱', 600, 5), console: large('Console', '🖥', 800, 4), suit: large('Suit stand', '🧑‍🚀', 500, 4), locker: large('Locker', '🗄', 350, 4),
      picture: wall('Picture', '🖼', 80), clock: wall('Clock', '🕰', 120), herbs: wall('Herbs', '🌿', 40), garland: wall('Garland', '🎏', 50), pans: wall('Pans', '🍳', 70), coats: wall('Coats', '🧥', 60), antlers: wall('Antlers', '🦌', 110), skis: wall('Skis', '🎿', 90), wreath: wall('Wreath', '🎄', 50),
      tools: wall('Tools', '🔨', 60), chains: wall('Chains', '⛓', 50), shields: wall('Shield', '🛡', 110), weave: wall('Woven cloth', '🧶', 110), tilework: wall('Star of tiles', '✴️', 120), vines: wall('Hanging vines', '🍃', 60), screen: wall('Screen', '📺', 120), pipes: wall('Pipes', '🔧', 50), notices: wall('Notes', '📌', 40), banner: wall('Banner', '🚩', 80),
      // earned
      ringframe: { name: 'Ring in a frame', em: '💍', kind: 'wall' }, pennant: { name: 'Pennant', em: '🚩', kind: 'wall' }, curios: { name: 'Curio shelf', em: '🐚', kind: 'large' },
      bolt: { name: 'Scorched bolt', em: '🔩', kind: 'wall' }, quilt: { name: 'Mara’s quilt', em: '🧵', kind: 'wall' }, rose: { name: 'Iron rose', em: '🌹', kind: 'wall' }, coin: { name: 'Tessa’s first coin', em: '🪙', kind: 'wall' }, townkey: { name: 'Old key to the town', em: '🗝', kind: 'wall' }, drawing: { name: 'Pip’s drawing', em: '🖍', kind: 'wall' },
      wensclock: { name: 'Wen’s clock', em: '🕰', kind: 'wall' }, flower: { name: 'Pressed flower', em: '🌸', kind: 'wall' }, spoon: { name: 'Juno’s spoon', em: '🥄', kind: 'wall' }, bootnail: { name: 'Glass boot nail', em: '💧', kind: 'small' }, sandjar: { name: 'Jar of first sand', em: '🫙', kind: 'small' }, padlamp: { name: 'First pad lamp', em: '🏮', kind: 'small' }, braid: { name: 'Braided vine', em: '🌿', kind: 'wall' }, footprint: { name: 'Footprint in glass', em: '👣', kind: 'small' },
    },
    SOLD: {
      mira: [...COMMON, 'round', 'barrels', 'logs', 'wash', 'herbs', 'garland', 'pans', 'coats'], dusk: [...COMMON, 'sled', 'candles', 'logs', 'round', 'antlers', 'skis', 'wreath', 'coats'], cinder: [...COMMON, 'emberbowl', 'ingots', 'coal', 'workbench', 'rack', 'shields', 'tools', 'chains'],
      sorn: [...COMMON, 'jars', 'round', 'sacks', 'divan', 'weave', 'tilework', 'garland', 'pans'], vesper: [...COMMON, 'shrooms', 'fern', 'round', 'wash', 'planter', 'vines', 'herbs', 'garland'], selene: [...COMMON, 'globe', 'bell', 'tanks', 'planter', 'console', 'suit', 'locker', 'screen', 'pipes', 'notices', 'banner'],
    },
    FLOORS: {
      mira: [['Honey boards', ...wood(0xc99a5c, 0xb98a4e, 0xd6a96c)], ['Dark oak', ...wood(0x7a5236, 0x6b472e, 0x895f41)], ['Red tiles', ...tiles(0xc8764a, 0xe2c394)], ['Blue tiles', ...tiles(0x4f8f8a, 0xe9dcb8)], ['Field stone', ...slabs(0xc9b48f, 0xbba681, 0xd6c3a0)], ['Painted white', ...wood(0xe6dcc6, 0xd9ceb6, 0xefe7d4)]],
      dusk: [['Pine boards', ...wood(0xa87a4e, 0x986c43, 0xb8895b)], ['Smoked oak', ...wood(0x5a4336, 0x4d392e, 0x684f41)], ['Slate', ...slabs(0x6b7284, 0x5f6677, 0x788093)], ['Frost tiles', ...tiles(0xb9c9da, 0x7f95ad)], ['Birch', ...wood(0xd9c9ae, 0xcbb99c, 0xe5d7bf)], ['Berry red', ...wood(0x8c4a42, 0x7d4039, 0x9b564d)]],
      cinder: [['Basalt', ...slabs(0x4a4346, 0x3e383b, 0x575053)], ['Copper plates', ...tiles(0xa5623c, 0x8a4f31)], ['Burnt wood', ...wood(0x5c4034, 0x4e352b, 0x6b4c3e)], ['Red brick', ...slabs(0x94503a, 0x844532, 0xa35c44)], ['Ash and ember', ...tiles(0x57504f, 0xb06038)], ['Pale pumice', ...slabs(0xa79c94, 0x998e86, 0xb5aaa2)]],
      sorn: [['Terracotta', ...tiles(0xc9744a, 0xb96740)], ['Sea glaze', ...tiles(0x4f9088, 0xe9d9ae)], ['Sandstone', ...slabs(0xd8b487, 0xcaa577, 0xe4c398)], ['Palm wood', ...wood(0xb08458, 0xa0764c, 0xc09467)], ['Sun yellow', ...tiles(0xe0aa4a, 0xf0dcb0)], ['White clay', ...slabs(0xeadfc8, 0xdfd2b8, 0xf2e9d6)]],
      vesper: [['River wood', ...wood(0xa86f43, 0x986139, 0xb87e50)], ['Deep root', ...wood(0x5e4230, 0x513828, 0x6d4e3a)], ['Moss stone', ...slabs(0x5f7a58, 0x536c4d, 0x6d8965)], ['Lily tiles', ...tiles(0xdfe6d0, 0x6fa07a)], ['Night slate', ...slabs(0x3f4d55, 0x36434a, 0x4b5a63)], ['Orchid', ...tiles(0xb9708c, 0xecd3d2)]],
      selene: [['Moon white', ...tiles(0xdfe2df, 0xcfd4d2)], ['Orange line', ...tiles(0xdfe2df, 0xe8935a)], ['Garden green', ...tiles(0x86b99a, 0xd8dfd8)], ['Regolith', ...slabs(0x9a9ca4, 0x8d9098, 0xa8aab1)], ['Earth blue', ...tiles(0x5f86a8, 0xd5dde2)], ['Printed wood', ...wood(0xb98f64, 0xaa8158, 0xc79d72)]],
    },
    RUGS: {
      mira: [['Poppy', 'rug', 0xc4513b, 0xf6e4c2, 0x4b8d90], ['Pond', 'rug', 0x4b8d90, 0xf0e2c0, 0xd98a3f], ['Meadow', 'rug', 0x6d8f4c, 0xf3e6c4, 0xc4513b], ['Harvest', 'rug', 0xd9a441, 0xf8ecd0, 0x8c4a34], ['Plum', 'rug', 0x8a4a68, 0xf0dcc8, 0xd9a441], ['Straw mat', 'mat', 0xd9bb7c, 0xb98f4e]],
      dusk: [['White fur', 'fur', 0xf3ede0], ['Brown fur', 'fur', 0xa07650], ['Grey fur', 'fur', 0x8d8a8c], ['Winter blue', 'rug', 0x4a71a6, 0xeef3fa, 0xc4564a], ['Red knit', 'rug', 0xb0463e, 0xf2e8dc, 0x4a71a6], ['Pine', 'rug', 0x3f6d56, 0xeee6d2, 0xc4564a]],
      cinder: [['Ember', 'rug', 0xb6432b, 0xf3b868, 0x3b3236], ['Ash', 'rug', 0x5b4a52, 0xc9b9ac, 0xb6432b], ['Furnace gold', 'rug', 0xd08a34, 0x3b3236, 0xf0c878], ['Rust', 'rug', 0x8c4a34, 0xe6c4a0, 0x4a434b], ['Black fur', 'fur', 0x4a4244], ['Rope mat', 'mat', 0xb99a68, 0x6e5a44]],
      sorn: [['Sea', 'rug', 0x2f8d8c, 0xf6dc9c, 0xc4562f], ['Spice', 'rug', 0xc4562f, 0xf6dc9c, 0x2f8d8c], ['Saffron', 'rug', 0xe0a02e, 0xfbeccb, 0x9c3f33], ['Night dune', 'rug', 0x4a4a7a, 0xf0dcae, 0xe0a02e], ['Rose', 'rug', 0xc8707a, 0xfae6cc, 0x2f8d8c], ['Palm mat', 'mat', 0xcfb878, 0x94803e]],
      vesper: [['Blossom', 'rug', 0xe0597c, 0xf6dfb0, 0x3f9a6a], ['Leaf', 'rug', 0x3f9a6a, 0xf2ecc4, 0xe0597c], ['Lagoon', 'rug', 0x2f8a96, 0xdff0dc, 0xf0a24a], ['Violet', 'rug', 0x7d5aa8, 0xefe0ee, 0x4fc3b0], ['Moss', 'mat', 0x6fae45, 0x4b8038], ['Reed mat', 'mat', 0xc4b070, 0x8a7a3e]],
      selene: [['Mint', 'rug', 0x6fb98a, 0xf7f4ea, 0xf0944a], ['Orange', 'rug', 0xf0944a, 0xf7f4ea, 0x5f86a8], ['Earth', 'rug', 0x4a7aa8, 0xf2f4f0, 0x6fb98a], ['Graphite', 'rug', 0x565e66, 0xd8dcda, 0xf0944a], ['Cloud', 'fur', 0xf4f2ec], ['Grip mat', 'mat', 0x9aa3a6, 0x6b7577]],
    },
    CURTAINS: {
      mira: [['Poppy', 0xc4513b], ['Pond', 0x4b8d90], ['Cream', 0xf3e4c4], ['Meadow', 0x7f9a50], ['Sunflower', 0xe0a83c], ['Red and cream', 0xc4513b, 0xf3e4c4]], dusk: [['Winter blue', 0x4a71a6], ['Berry', 0xa8433e], ['Snow', 0xf0f3f7], ['Pine', 0x3f6d56], ['Plum', 0x6b4a72], ['Blue and snow', 0x4a71a6, 0xf0f3f7]],
      cinder: [['Ember', 0xb6432b], ['Soot', 0x4a4044], ['Furnace gold', 0xd08a34], ['Rust', 0x8c4a34], ['Pale ash', 0xc9b9ac], ['Ember and gold', 0xb6432b, 0xd08a34]], sorn: [['Sea', 0x2f8d8c], ['Spice', 0xc4562f], ['Saffron', 0xe0a02e], ['Sand', 0xf2dcae], ['Rose', 0xc8707a], ['Sea and sand', 0x2f8d8c, 0xf2dcae]],
      vesper: [['Blossom', 0xe0597c], ['Leaf', 0x3f9a6a], ['Lagoon', 0x2f8a96], ['Violet', 0x7d5aa8], ['Petal white', 0xf4ead8], ['Leaf and blossom', 0x3f9a6a, 0xe0597c]], selene: [['Mint', 0x6fb98a], ['Orange', 0xf0944a], ['Earth blue', 0x4a7aa8], ['White', 0xf4f2ec], ['Graphite', 0x565e66], ['Mint and white', 0x6fb98a, 0xf4f2ec]],
    },
    COLOURS: [['Poppy red', 0xb8433a], ['Pumpkin', 0xdb7a36], ['Sunflower', 0xe0ac3c], ['Leaf green', 0x5f8f4a], ['Pond', 0x3f8680], ['Evening blue', 0x44619a], ['Plum', 0x7d4a72], ['Cream', 0xeadcc0]],
    ALSO: { sorn: [0x4fa39a, 0xd8672f, 0x4f9088], selene: [0x86c79a] },
    KEEPSAKES: {
      mira: { dock: 'bolt', farmer: 'quilt', smith: 'rose', trader: 'coin', leader: 'townkey', child: 'drawing', elder: 'wensclock', grower: 'flower', wanderer: 'spoon' }, cinder: { dock: 'bootnail' }, sorn: { dock: 'sandjar' }, dusk: { dock: 'padlamp' }, vesper: { dock: 'braid' }, selene: { dock: 'footprint' },
    },
    LOVES: { farmer: ['basket', 'potplant'], smith: ['stove', 'chair'], trader: ['dresser', 'picture'], leader: ['clock', 'shelf'], child: ['cat', 'scope'], elder: ['armchair', 'clock'], dock: ['stove', 'stool'], grower: ['potplant', 'picture'], wanderer: ['armchair', 'cat'] },
  };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = FURNISHING;
