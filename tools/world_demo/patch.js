// patch.js — 40 x 40 tiles of Mira as backlog/v1.1.0-worlds-angle.md lays it out: tiles 46 to 85 across and 44 to 83 down of her map.
// The pad, the home field with its house and barn and the plot south of it lie where they lie in every save.
const MIRA_PATCH = {
  world: 'mira', seed: 5, w: 40, h: 40, top: 1.25, rim: 9, sight: [2, 1, 38, 38],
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
  stairs: [[19, 6, 21, 8]],
  streams: [[1.25, [2, 17.2], [7, 18.6], [13, 17.7], [20.5, 18.4], [27, 19.2], [33, 21.6], [41, 22.4], [50, 21]]],
  paths: [
    ['dirt', 3.1, [9.2, 31.2], [11.4, 31.2]], ['dirt', 0.8, [12, 30], [13.4, 28], [13.4, 23.6], [15.4, 22], [18.4, 21.7], [20.5, 21.2]], ['dirt', 0.8, [20.5, 21.4], [24.6, 23.2], [26, 26], [26.4, 30.6]], ['dirt', 0.7, [26.4, 29.4], [30.5, 29], [34, 30.6], [41, 31], [50, 30]], ['dirt', 0.65, [12.6, 31.2], [18, 31.4], [26.4, 30.8]], ['dirt', 0.6, [20.5, 3.6], [23, 4.4], [25.6, 4.6]],
    ['stone', 1.25, [20.5, 21], [20.5, 9]], ['stone', 2.7, [17.4, 12.6], [24, 12.6]], ['stone', 0.7, [20.5, 6], [20.5, 3.2]], ['stone', 0.7, [15, 12.4], [18, 12.6]], ['stone', 0.7, [24, 12.6], [25.4, 10.4]],
  ],
  start: { x: 13, y: 30 }, crops: ['carrot', 'grain', 'tomato'],
  things: [
    // the bluff: the hall closes the view up the stairs, the windmill shows from the pad
    ['house_3', 20, 3, { act: 'hall' }], ['windmill', 26, 3, { act: 'mill' }], ['lamp', 17, 4], ['bush', 23, 3], ['stock', 24, 4, { kind: 1 }],
    // the square
    ['house_2', 14, 12, { turn: 1, act: 'inn' }], ['house_1', 25, 9, { act: 'smith' }], ['well', 21, 13, { act: 'well' }], ['oak', 27, 13, { kind: 0 }], ['bench', 27, 15], ['lamp', 17, 9], ['lamp', 24, 15], ['stock', 17, 11, { kind: 2 }], ['stock', 23, 10, { kind: 0 }], ['bush', 16, 15, { kind: 2 }], ['sign', 18, 22],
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
    [-9, -9, 48, -1, 0.6, ['pine', 'pine', 'oak']], [-9, 0, -1, 48, 0.55, ['pine', 'oak', 'oak', 'bush']], [40, 0, 48, 48, 0.55, ['pine', 'oak', 'oak', 'birch', 'bush'], 0.4], [0, 40, 39, 48, 0.5, ['oak', 'pine', 'bush']],
    [0, 0, 39, 1, 0.62, ['pine', 'pine', 'oak']], [0, 2, 8, 16, 0.42, ['pine', 'oak', 'bush', 'boulder'], 1], [9, 2, 16, 4, 0.34, ['oak', 'birch', 'bush'], 1], [28, 2, 39, 4, 0.5, ['pine', 'oak', 'bush'], 1],
    [31, 6, 39, 18, 0.36, ['oak', 'oak', 'birch', 'pine', 'bush'], 1], [27, 6, 30, 10, 0.2, ['birch', 'bush'], 1], [5, 11, 12, 16, 0.22, ['birch', 'bush', 'boulder']], [0, 20, 5, 39, 0.4, ['oak', 'pine', 'birch', 'bush']], [6, 20, 11, 23, 0.25, ['birch', 'bush']], [33, 36, 39, 39, 0.45, ['oak', 'pine', 'bush']], [24, 33, 39, 35, 0.16, ['bush', 'boulder', 'wild'], 1], [24, 36, 32, 39, 0.24, ['bush', 'birch', 'oak'], 1], [6, 36, 23, 39, 0.3, ['bush', 'boulder']],
    [0, 16, 48, 24, 0.5, ['reeds']], [0, 5, 39, 39, 0.055, ['wild'], 0.3], [15, 24, 22, 29, 0, ['wild']],
  ],
};
// The people of the patch, and what they are at.
const MIRA_FOLK = [
  { id: 'mara', name: 'Mara', sub: 'farmer', look: 'mira_farmer', at: [24, 25], turn: 2.6, lines: ['The beds are dry on top. Take the can to them.', 'That land south of the path is for sale. Good earth.'], rounds: [[24, 25, null, 2.6], [26, 29, null, 0.3], [24, 27, null, 3.1]] },
  { id: 'bram', name: 'Bram', sub: 'smith', look: 'mira_mechanic', at: [26, 11], turn: 1.6, lines: ['The forge is up the lane. Mind the sparks.', 'Stone from the bluff is the best there is.'] },
  { id: 'odo', name: 'Odo', sub: 'elder', look: 'mira_elder', at: [19, 14], turn: 0.4, lines: ['The mill was here before the town.', 'Follow the brook up and you find where it springs from the rock.'] },
  { id: 'pia', name: 'Pia', sub: 'baker', look: 'mira_cook', at: [18, 11], turn: 0.6, lines: ['Bread at noon, if the wind turns the mill.', 'Grain, please. As much as you can grow.'] },
  { id: 'tam', name: 'Tam', sub: 'child', look: 'mira_kid', at: [24, 13], turn: 1, lines: ['I can jump over the brook. Nearly.', 'Is that your ship?'], rounds: [[24, 13, null, 1], [20, 10, null, 2], [18, 14, null, 0]] },
  { id: 'juno', name: 'Juno', sub: 'dock hand', look: 'mira_docker', at: [12, 34], turn: -2, lines: ['She is fuelled. Say when.', 'Pad is swept, engines are cold.'] },
];
// The home field as the visit finds it: [x, y, crop, days grown, watered].
const MIRA_BEDS = [...[15, 16, 17, 18, 19, 20].flatMap(x => [[x, 25, 'grain', 9, 0], [x, 26, 'tomato', x < 18 ? 9 : 3, 0]]), ...[15, 16, 17, 18].map(x => [x, 27, 'carrot', x < 17 ? 9 : 1.6, x === 18]), ...[19, 20].map(x => [x, 27, null])];
