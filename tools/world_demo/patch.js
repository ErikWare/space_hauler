// patch.js — 40 x 40 tiles of Mira as backlog/v1.1.0-worlds-angle.md lays it out: tiles 46 to 85 across and 44 to 83 down of her map.
// The pad, the home field with its house and barn and the plot south of it lie where they lie in every save.
const MIRA_PATCH = {
  id: 'patch', world: 'mira', seed: 5, w: 40, h: 40, top: 1.7, rim: 16, sight: [-12, -16, 44, 43], outlook: [16.5, 7, 1.9, 0.72, 300],
  rows: [
    '^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^',
    '^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^',
    '^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^',
    '^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^',
    '^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^',
    '^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^',
    '^^^^^^^^^^^^^^^^^^^.....................',
    '^^^^^^^^^^^^^^^^^^^.....................',
    '^^^^^^^^^^^^^^^^^^^.....................',
    '^^^^^^^^^...............................',
    '^^^^^^^^................................',
    '^^^^^^..................................',
    '^^^^^^..................................',
    '^^^^^...................................',
    '^^^^^...................................',
    '^^^^^...................................',
    '^^^^...............===..................',
    '^^^^...............===..................',
    '^^^^...............===..................',
    '^^^................===..................',
    '^^^................===..................',
    '^^......................................',
    '^^......................................',
    '^.......................................',
    '^..............ffffffff.................',
    '...............ffffffff.................',
    '...............ffffffff.................',
    '...............ffffffff.................',
    '...............ffffffff.................',
    '...............ffffffff.................',
    '........................................',
    '........................................',
    '...............ffffffff.................',
    '...............ffffffff.................',
    '...............ffffffff.................',
    '...............ffffffff.................',
    '...............ffffffff.................',
    '...............ffffffff.................',
    '........................................',
    '........................................',
  ],
  stairs: [[19, 5, 21, 8]],
  // the mountains: a near ridge in ledges, and higher ones behind it, paler
  peaks: [[5, -4.5, 3.2, 6], [10.5, -6, 3.7, 5.5], [18.5, -5, 3, 5.5], [25, -6, 4.2, 6.5], [33, -4.5, 3, 6], [41, -6, 3.6, 7], [-5, 5, 3.2, 6], [-6, 13, 3.6, 6], [-5, 20, 2.6, 5], [-8, -8, 6.5, 10], [0, -12, 6, 9], [15, -12, 6.5, 10], [30, -12, 7, 10], [46, -12, 6, 9], [-12, 9, 6, 9], [-12, 20, 5, 8]],
  // the brook comes down the mountain, crosses the bluff and falls into its pool beside the town
  falls: [[13, 15, 9, 0, 1.7], [13.2, 14.8, -1.2, 1.7, 4]],
  streams: [[1, [14, -7], [14, 9.4]], [1.9, [14, 10.5], [14, 10.9]], [1.15, [13.6, 11], [12.8, 14], [13.8, 16.6], [16.5, 17.9], [20.5, 18.4], [27, 19.2], [33, 21.6], [41, 22.4], [57, 21]]],
  paths: [
    ['dirt', 3.1, [9.2, 31.2], [11.4, 31.2]], ['dirt', 0.8, [12, 30], [13.4, 28], [13.4, 23.6], [15.4, 22], [18.4, 21.7], [20.5, 21.2]], ['dirt', 0.8, [20.5, 21.4], [24.6, 23.2], [26, 26], [26.4, 30.6]], ['dirt', 0.7, [26.4, 29.4], [30.5, 29], [34, 30.6], [41, 31], [57, 30]], ['dirt', 0.65, [12.6, 31.2], [18, 31.4], [26.4, 30.8]], ['dirt', 0.6, [20.5, 3.6], [23, 4.4], [25.6, 4.6]], ['dirt', 0.55, [20, 4], [17.4, 5.6]],
    ['dirt', 0.6, [13.4, 23.6], [11.4, 21.6], [9.4, 19], [8.7, 16.4], [9.8, 13], [11, 10.6]],
    ['stone', 1.25, [20.5, 21], [20.5, 9]], ['stone', 2.7, [18.8, 12.6], [24, 12.6]], ['stone', 0.7, [20.5, 6], [20.5, 3.2]], ['stone', 0.7, [24, 13.2], [30, 12.6], [33.5, 12.6]], ['stone', 0.7, [24, 12.6], [25.4, 10.4]],
  ],
  start: { x: 13, y: 30 }, crops: ['carrot', 'grain', 'tomato'],
  things: [
    // the bluff: the hall closes the view up the stairs; a stone that gives light, and a bench over the falls
    ['house_3', 20, 3, { act: 'hall' }], ['windmill', 26, 3, { act: 'mill' }], ['lamp', 17, 4], ['bush', 23, 3], ['stock', 24, 4, { kind: 1 }], ['glyph', 17, 5, { find: { kind: 'relic', name: 'Glyph Stone' } }], ['bench', 16, 7, { turn: 1, act: 'view' }],
    // the square
    ['house_2', 33, 11, { act: 'inn' }], ['house_1', 25, 9, { act: 'smith' }], ['well', 21, 13, { act: 'well' }], ['oak', 35, 15, { kind: 0 }], ['bench', 25, 15], ['lamp', 17, 9], ['lamp', 24, 15], ['stock', 27, 10, { kind: 2 }], ['stock', 23, 10, { kind: 0 }], ['bush', 17, 15, { kind: 2 }], ['sign', 18, 22],
    // the forest past the brook: a camp and what was left there; the way into the hill, beside the falls
    ['camp', 7, 15, { act: 'camp' }], ['chest', 6, 17, { turn: 1, find: { kind: 'chest', name: 'Chest' } }], ['stump', 10, 17], ['bush', 11, 14, { kind: 1, find: { kind: 'node', node: 'berry', name: 'Berry bush' } }], ['boulder', 9, 11, { kind: 2, find: { kind: 'node', node: 'rock', name: 'Rock' } }], ['mouth', 10, 9, { act: 'cave' }], ['boulder', 17, 10, { kind: 0 }],
    // the bridge
    ['parapet', 18, 20, { turn: 1, kind: 0 }], ['parapet', 22, 20, { turn: 1, kind: 1 }], ['lamp', 22, 22],
    // home: the house looks over its field, the barn stands by the pen
    ['house_1', 12, 26, { turn: 1, act: 'home' }], ['barn', 30, 27, { act: 'barn' }], ['hay', 33, 27], ['stock', 28, 28, { kind: 0 }], ['trough', 35, 27],
    ...[14, 15, 16, 17, 20, 21, 22, 23].map(x => ['fence', x, 30]), ...[14, 15, 16, 17, 18, 19, 20, 21, 22, 23].map(x => ['fence', x, 23]), ...[24, 27, 28, 29].map(y => ['fence', 23, y]), ...[24, 27, 28, 29].map(y => ['fence', 14, y]),
    ...[32, 33, 34, 35, 36, 37].flatMap(x => [['fence', x, 24], ['fence', x, 29]]), ...[25, 26, 27, 28].map(y => ['fence', 37, y]), ['fence', 32, 28], ['fence', 32, 25],
    // the pad, and the land that is for sale
    ['ship', 10, 32, { hull: 'vulture', width: 300, heading: -0.5, act: 'ship' }], ['stock', 12, 28, { kind: 0 }], ['lamp', 6, 28], ['stock', 6, 30, { kind: 1 }], ['sign', 18, 32, { act: 'plot' }], ['boulder', 21, 35], ['boulder', 16, 36],
  ],
  woods: [
    // the mountains' ledges, and the woods round the land
    [-15, -15, 55, 0, 0.42, ['pine', 'pine', 'pine', 'bush', 'oak']], [-15, 1, -1, 23, 0.42, ['pine', 'pine', 'bush']], [-15, 24, -1, 55, 0.5, ['pine', 'oak', 'oak', 'bush']], [40, 1, 55, 55, 0.5, ['pine', 'oak', 'oak', 'birch', 'bush'], 0.4], [0, 41, 39, 55, 0.45, ['oak', 'pine', 'bush']],
    [0, 1, 11, 7, 0.4, ['pine', 'oak', 'bush', 'fern'], 0.5], [0, 8, 5, 16, 0.42, ['pine', 'oak', 'bush', 'boulder', 'fern'], 0.5], [16, 1, 18, 3, 0.3, ['birch', 'bush'], 0.6], [28, 1, 39, 4, 0.5, ['pine', 'oak', 'bush'], 1],
    // past the brook: trees round a clearing
    [3, 10, 8, 13, 0.5, ['oak', 'pine', 'birch', 'fern'], 0.7], [3, 14, 5, 19, 0.6, ['oak', 'pine', 'birch', 'fern'], 0.5], [3, 20, 9, 23, 0.34, ['oak', 'birch', 'bush', 'fern'], 0.7], [6, 13, 12, 19, 0.36, ['wild', 'sedge', 'fern', 'wild'], 0.2],
    [31, 6, 39, 18, 0.36, ['oak', 'oak', 'birch', 'pine', 'bush', 'fern'], 1], [27, 6, 30, 9, 0.2, ['birch', 'bush'], 1], [0, 24, 5, 39, 0.4, ['oak', 'pine', 'birch', 'bush', 'fern']],
    [33, 36, 39, 39, 0.45, ['oak', 'pine', 'bush']], [24, 33, 39, 35, 0.16, ['bush', 'boulder', 'wild'], 1], [24, 36, 32, 39, 0.24, ['bush', 'birch', 'oak'], 1], [6, 36, 23, 39, 0.3, ['bush', 'boulder', 'fern']],
    [0, 10, 55, 24, 0.5, ['reeds']], [11, 9, 17, 18, 0.34, ['fern', 'sedge', 'wild'], 0.1], [0, 5, 39, 39, 0.13, ['wild', 'sedge', 'fern', 'sedge'], 0.3], [15, 24, 22, 29, 0, ['wild']],
  ],
};
// The cave behind the falls: today's rules (a corridor stopped up with ore, the chest in the room farthest in), at the new angle.
const MIRA_CAVE = {
  id: 'cave', world: 'mira', earth: 'mira_cave', cave: 1, top: 0, seed: 9, w: 28, h: 25, rim: 4, sight: [1, 1, 27, 25], stairs: [], paths: [],
  rows: [
    '############################', '############################', '################......######', '###############........#####', '##############.........#####', '##############..........####', '###############........#####', '################......######', '#################...########', '#################..#########',
    '################...#########', '#######....####....#########', '######...........==...######', '#####............==....#####', '#####............==.....####', '######...........==.....####', '#######................#####', '########...#####....########', '########..##################', '######.....#################',
    '#####.......################', '#####.......################', '######.....#################', '#######..###################', '############################',
  ],
  streams: [[1, [25, 13], [19, 14.4], [12, 13.6], [3, 14.6]]], start: { x: 7.5, y: 21 },
  things: [
    ['sill', 7, 23, { act: 'out' }], ['torch', 5, 20], ['stock', 10, 20, { kind: 1 }], ['fang', 10, 21, { kind: 0 }], ['ore', 6, 19, { kind: 0, find: { kind: 'node', node: 'ore', name: 'Ore' } }],
    ['fang', 7, 12, { kind: 1 }], ['fang', 22, 16, { kind: 0 }], ['fang', 12, 16, { kind: 1 }], ['ore', 8, 11, { kind: 0, find: { kind: 'node', node: 'ore', name: 'Ore' } }], ['ore', 21, 12, { kind: 1, find: { kind: 'node', node: 'ore', name: 'Ore' } }],
    ['crystals', 7, 16, { kind: 0, find: { kind: 'node', node: 'crystal', name: 'Crystal' } }], ['crystals', 23, 14, { kind: 1, find: { kind: 'node', node: 'crystal', name: 'Crystal' } }], ['torch', 15, 11],
    ['ore', 17, 9, { kind: 0, find: { kind: 'node', node: 'ore', name: 'Ore' } }], ['ore', 18, 9, { kind: 1, find: { kind: 'node', node: 'ore', name: 'Ore' } }],
    ['chest', 18, 3, { find: { kind: 'chest', name: 'Chest' } }], ['glyph', 21, 4, { find: { kind: 'relic', name: 'Glyph Stone' } }], ['crystals', 16, 3, { kind: 1, find: { kind: 'node', node: 'crystal', name: 'Crystal' } }], ['crystals', 15, 5, { kind: 0, find: { kind: 'node', node: 'crystal', name: 'Crystal' } }], ['fang', 22, 6, { kind: 1 }],
  ],
  woods: [[4, 10, 24, 17, 0.16, ['glowcap']], [5, 2, 24, 23, 0.07, ['glowcap']]],
};
// The people of the patch, and what they are at.
const MIRA_FOLK = [
  { id: 'mara', name: 'Mara', sub: 'farmer', look: 'mira_farmer', at: [24, 25], turn: 2.6, lines: ['The beds are dry on top. Take the can to them.', 'That land south of the path is for sale. Good earth.'], rounds: [[24, 25, null, 2.6], [26, 29, null, 0.3], [24, 27, null, 3.1]] },
  { id: 'bram', name: 'Bram', sub: 'smith', look: 'mira_mechanic', at: [26, 11], turn: 1.6, lines: ['The forge is up the lane. Mind the sparks.', 'Stone from the bluff is the best there is.'] },
  { id: 'odo', name: 'Odo', sub: 'elder', look: 'mira_elder', at: [19, 14], turn: 0.4, lines: ['The mill was here before the town.', 'There is an old digging behind the falls. Take the forest path, past the brook.'] },
  { id: 'pia', name: 'Pia', sub: 'baker', look: 'mira_cook', at: [18, 11], turn: 0.6, lines: ['Bread at noon, if the wind turns the mill.', 'Grain, please. As much as you can grow.'] },
  { id: 'tam', name: 'Tam', sub: 'child', look: 'mira_kid', at: [24, 13], turn: 1, lines: ['I can jump over the brook. Nearly.', 'Is that your ship?'], rounds: [[24, 13, null, 1], [20, 10, null, 2], [18, 14, null, 0]] },
  { id: 'juno', name: 'Juno', sub: 'dock hand', look: 'mira_docker', at: [12, 34], turn: -2, lines: ['She is fuelled. Say when.', 'Pad is swept, engines are cold.'] },
];
// The home field as the visit finds it: [x, y, crop, days grown, watered].
const MIRA_BEDS = [...[15, 16, 17, 18, 19, 20].flatMap(x => [[x, 25, 'grain', 9, 0], [x, 26, 'tomato', x < 18 ? 9 : 3, 0]]), ...[15, 16, 17, 18].map(x => [x, 27, 'carrot', x < 17 ? 9 : 1.6, x === 18]), ...[19, 20].map(x => [x, 27, null])];
