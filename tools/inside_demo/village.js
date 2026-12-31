// The test ground: six buildings of Mira and a dome of Selene round a square, their open doors towards it, and what is said to whoever uses what is in them.
// A part must not have the name of something that is used.
// [part, kind of INTERIORS, x, y of the door's tile, turn]
const HOUSES = [
  ['farmhouse', 'farmhouse', 8, 5, 0], ['shop', 'shop', 13, 5, 0], ['manor', 'manor', 18, 5, 0], ['barn', 'barn', 24, 5, 0],
  ['cottage', 'cottage', 5, 9, 1], ['smithy', 'forge', 5, 14, 1], ['dome', 'dome', 5, 19, 1],
];
for (const [part, kind, , , turn] of HOUSES) LandPieces.PIECES['in_' + part] = InsideRig.outside(kind, { turn });
const VILLAGE = {
  id: 'village', world: 'mira', seed: 5, w: 28, h: 25, rim: 9, top: 0, sight: [2, 1, 28, 25], stairs: [], streams: [], start: { x: 10, y: 10 },
  rows: Array.from({ length: 25 }, () => '.'.repeat(28)),
  paths: [['stone', 1.5, [7, 7.6], [26, 7.6]], ['stone', 1.5, [7.6, 7], [7.6, 22]], ['stone', 2.4, [10.5, 10.5], [11.5, 11.5]], ['dirt', 0.8, [12, 12], [18, 16], [22, 23]]],
  things: [
    ...HOUSES.map(([part, , x, y, turn]) => ['in_' + part, x, y, { turn, act: part }]),
    ['well', 12, 11], ['bench', 14, 10], ['bench', 10, 14, { turn: 1 }], ['lamp', 11, 7], ['lamp', 21, 7], ['lamp', 7, 12], ['lamp', 7, 17], ['oak', 16, 13, { kind: 0 }], ['stock', 26, 8, { kind: 0 }], ['bush', 11, 5], ['bush', 16, 5], ['bush', 3, 22],
  ],
  woods: [[-8, -8, 36, 0, 0.4, ['pine', 'oak', 'birch', 'bush']], [-8, 1, 0, 34, 0.4, ['pine', 'oak', 'bush']], [12, 13, 27, 24, 0.13, ['birch', 'oak', 'bush', 'boulder', 'fern'], 0.6], [29, 1, 36, 34, 0.35, ['oak', 'pine', 'bush']], [1, 26, 28, 34, 0.35, ['oak', 'birch', 'bush']], [1, 5, 28, 25, 0.16, ['wild', 'sedge', 'fern'], 0.3]],
};
const SAID = {
  rest: ['Bed', 'The quilt is warm from the sun. In the game a night passes here.'], store: ['Chest', 'Blankets, a compass, a jar of seeds. In the game your things wait here.'], cook: ['Hearth', 'A pot hums over the fire. In the game you cook here.'], rings: ['Ring shelf', 'Six empty places. In the game the rings of the six worlds stand here.'],
  home: ['Table', 'Somebody has left a cup and half a loaf.'], stall: ['Stall', 'Fresh straw, and a trough full of hay. In the game one of your animals sleeps here.'],
  smelt: ['Forge', 'The fire is white in the middle. In the game ore becomes bars here.'], forge: ['Anvil', 'A hot bar, and the tongs beside it. In the game tools are made better here.'],
  planter: ['Planter', 'Lettuce under a lamp. It is the greenest thing for a hundred miles.'], console: ['Console', 'Air good, water good, one light blinks and nobody knows why.'],
  talk: ['Desk', 'Orders on a nail, and nobody about. In the game the smith sits here.'],
};
